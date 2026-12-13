#!/usr/bin/env node
// Zero-npm cross-platform installer for Context Monitor (Windows, macOS, Linux).
// Usage: node install.mjs [--target <path>] [--ide-ext-dir <path>] [--skip-ide] [--dry-run] [--skip-refresh]

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LEGAL_FILES,
  MCP_FULL_SERVER_NAME,
  createStagedPluginDir,
  detectAntigravityIdeExtDir,
  installIdeExtension,
  parseCliFlags,
  prevalidateIdeExtensionInstall,
  prevalidatePluginSourceFiles,
  refreshAntigravityMcpServer,
  safeRmSync,
  swapStagedPluginDir,
  validatePluginInstallTarget,
  verifyStagedPluginBundle,
} from './scripts/ide-extension-installer.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC_PLUGIN = join(__dirname, 'plugin');

const parsed = parseCliFlags(process.argv.slice(2), {
  valueFlags: ['--target', '--ide-ext-dir'],
  boolFlags: ['--dry-run', '--skip-refresh', '--skip-ide'],
  scriptName: 'install',
});

if (!parsed.ok) {
  console.error(parsed.error);
  console.error('Usage: node install.mjs [--target <path>] [--ide-ext-dir <path>] [--skip-ide] [--dry-run] [--skip-refresh]');
  process.exit(1);
}

if (parsed.flags['--help']) {
  console.log('Usage: node install.mjs [--target <path>] [--ide-ext-dir <path>] [--skip-ide] [--dry-run] [--skip-refresh]');
  process.exit(0);
}

const dryRun = parsed.flags['--dry-run'];
const skipRefresh = parsed.flags['--skip-refresh'];
const skipIde = parsed.flags['--skip-ide'];
const customTarget = parsed.values['--target'] ? resolve(parsed.values['--target']) : null;
const customIdeExtDir = parsed.values['--ide-ext-dir'] ? resolve(parsed.values['--ide-ext-dir']) : null;
const rawTargetDir = customTarget || join(homedir(), '.gemini', 'config', 'plugins', 'context-monitor');
const IDE_EXT_DIR = skipIde ? null : customIdeExtDir || (customTarget ? null : detectAntigravityIdeExtDir());

const nodeMajor = Number((process.versions.node || '0').split('.')[0]);
if (!Number.isFinite(nodeMajor) || nodeMajor < 18) {
  console.error(`[install] Node.js 18+ is required (detected v${process.versions.node}).`);
  process.exit(1);
}

const srcPrecheck = prevalidatePluginSourceFiles(SRC_PLUGIN);
if (!srcPrecheck.ok) {
  console.error(`[install] ERROR: ${srcPrecheck.error}`);
  console.error('[install] If running from a dev checkout without build outputs, run: cd plugin && npm ci && npm run build');
  process.exit(1);
}

// Strict target ownership validation (applied equally to --dry-run and real install)
const targetCheck = validatePluginInstallTarget(rawTargetDir);
if (!targetCheck.ok) {
  console.error(`[install] ERROR: ${targetCheck.error}`);
  process.exit(1);
}
const TARGET_DIR = targetCheck.targetDir;

// Prevalidate IDE extension payload & extensions.json BEFORE staging or mutating App files
let idePrecheck = null;
if (IDE_EXT_DIR) {
  idePrecheck = prevalidateIdeExtensionInstall(__dirname, IDE_EXT_DIR);
  if (!idePrecheck.ok) {
    console.error(`[install] ERROR: Antigravity IDE extension prevalidation failed: ${idePrecheck.error}`);
    process.exit(1);
  }
}

const manifest = JSON.parse(readFileSync(join(SRC_PLUGIN, 'plugin.json'), 'utf8'));
console.log(`[install] Context Monitor v${manifest.version} — Meta Mind (by David Pham · https://metamind.vip)`);
console.log(`[install] License  : PolyForm Noncommercial 1.0.0 (free personal/non-commercial use)`);
console.log(`[install] Platform : ${process.platform} (${process.arch}) · Node v${process.versions.node}`);
console.log(`[install] Source   : ${SRC_PLUGIN}`);
console.log(`[install] Target   : ${TARGET_DIR} (${targetCheck.mode})`);

const ROOT_FILES = ['plugin.json', 'package.json', 'mcp_config.json', 'hooks.json', 'cli.mjs', 'README.md'];
const RUNTIME_DIRS = ['assets', 'bin', 'hooks', 'lib', 'skills'];
const SERVER_FILES = ['mcp-server.bundle.mjs', 'mcp-server.mjs', 'ui.html'];

if (dryRun) {
  console.log(`[install] --dry-run: Target validated (${targetCheck.mode}).`);
  console.log('[install] --dry-run: Would stage & verify runtime plugin files in a temporary sibling folder before atomically replacing target (removing legacy sidecars/rules/agents/node_modules on upgrade while preserving state).');
  console.log(`[install] --dry-run: Would copy legal files (${LEGAL_FILES.join(', ')}), self-contained uninstall.mjs, and configure Node launcher (${process.platform === 'win32' ? process.execPath : 'bin/run-node.sh'}).`);
  if (IDE_EXT_DIR && idePrecheck) {
    console.log(`[install] --dry-run: Would stage & install Antigravity IDE extension v${idePrecheck.version} into ${idePrecheck.targetFolder}`);
  }
  process.exit(0);
}

// 1. Stage App plugin files cleanly into a sibling temporary directory (zero mutation to TARGET_DIR yet)
const stageRes = createStagedPluginDir(TARGET_DIR, {
  srcPluginDir: SRC_PLUGIN,
  repoRoot: __dirname,
  rootFiles: ROOT_FILES,
  runtimeDirs: RUNTIME_DIRS,
  serverFiles: SERVER_FILES,
  version: manifest.version,
  includeUninstall: true,
});
if (!stageRes.ok) {
  console.error(`[install] ERROR: Failed to stage plugin files: ${stageRes.error}`);
  process.exit(1);
}
const STAGE_DIR = stageRes.stageDir;

// 2. Unified pre-swap staging verification: required non-empty files, JS syntax, live stdio MCP
//    initialize + tools/list contract (text=1, UI=5) + resources/list & resources/read UI parity.
const stageVerify = await verifyStagedPluginBundle(STAGE_DIR, {
  expectedVersion: manifest.version,
  requireUninstall: true,
});
if (!stageVerify.ok) {
  safeRmSync(STAGE_DIR);
  console.error(`[install] Staged verification failed (${stageVerify.stage}) — existing installation preserved: ${stageVerify.error}`);
  process.exit(1);
}
console.log(
  `[install] Verified staged zero-dependency MCP server (text=${stageVerify.textToolCount} tool, MCP Apps UI=${stageVerify.uiToolCount} tools, UI resource=${stageVerify.uiHtmlBytes} bytes OK).`,
);

// 3. Atomically swap verified stage into TARGET_DIR (keeping backup until IDE step also succeeds)
const swapRes = swapStagedPluginDir(STAGE_DIR, TARGET_DIR, {
  mode: targetCheck.mode,
  copyPreserveDirs: ['.state'],
});
if (!swapRes.ok) {
  console.error(`[install] ERROR: Failed to commit installation to ${TARGET_DIR}: ${swapRes.error}`);
  if (swapRes.rollback && !swapRes.rollback.ok) {
    console.error(
      `[install] RECOVERY STATE: target=${TARGET_DIR} (exists=${swapRes.rollback.targetExists})` +
        `${swapRes.rollback.backupDir ? `, backup=${swapRes.rollback.backupDir}` : ''}` +
        `${swapRes.rollback.stageDir ? `, stage=${swapRes.rollback.stageDir}` : ''}`,
    );
  }
  process.exit(1);
}

// 4. Auto-install native Antigravity IDE extension BEFORE finalizing App backup (full rollback on failure)
let ideRes = null;
if (IDE_EXT_DIR) {
  ideRes = installIdeExtension(__dirname, IDE_EXT_DIR);
  if (!ideRes.ok) {
    const rb = swapRes.rollback();
    console.error(`[install] ERROR: Antigravity IDE extension install failed (${ideRes.error}).`);
    if (rb.ok && ideRes.rollbackOk !== false) {
      console.error('[install] Rolled back App plugin, IDE extension, and registry cleanly; existing state remains intact.');
    } else {
      if (!rb.ok) {
        console.error(
          `[install] App rollback FAILED (${rb.error}). Recovery state: target=${rb.targetDir} (exists=${rb.targetExists})` +
            `${rb.backupDir ? `, appBackup=${rb.backupDir}` : ''}${rb.stageDir ? `, appStage=${rb.stageDir}` : ''}`,
        );
      } else {
        console.error('[install] App plugin rolled back cleanly.');
      }
      if (ideRes.rollbackOk === false) {
        console.error(
          `[install] IDE rollback FAILED (${ideRes.rollbackError || 'incomplete restore'}). Recovery state: target=${ideRes.targetFolder} (exists=${ideRes.targetExists})` +
            `${ideRes.backupPath ? `, ideBackup=${ideRes.backupPath}` : ''}${ideRes.stagingPath ? `, ideStage=${ideRes.stagingPath}` : ''}`,
        );
      }
    }
    process.exit(1);
  }
}

// 6. Both App and IDE succeeded — remove upgrade backup directory
const bakClean = swapRes.cleanupBackup();
if (!bakClean.ok) {
  console.warn(`[install] Warning: Could not remove upgrade backup folder (${bakClean.error}).`);
}
const swapNote = swapRes.strategy === 'in-place' ? ', swap=in-place-live' : '';
console.log(
  `[install] Installed runtime plugin files cleanly (state preserved; launcher=${stageRes.launcherRes.mode}${swapNote}).`,
);

if (ideRes && ideRes.ok) {
  console.log(
    `[install] Installed native Antigravity IDE extension v${ideRes.version} -> ${ideRes.targetFolder}`,
  );
  if (ideRes.registryUpdated) {
    console.log(`[install] Registered extension atomically in ${ideRes.registryPath} (existing extensions preserved).`);
  }
  if (ideRes.warning) {
    console.log(`[install] Note: ${ideRes.warning}`);
  }
  const reloadShortcut = process.platform === 'darwin' ? 'Cmd+Shift+P' : 'Ctrl+Shift+P';
  console.log(`[install] Antigravity IDE: Reload Window (${reloadShortcut} -> Developer: Reload Window) to activate Status Bar + Sidebar.`);
} else if (!skipIde && !customTarget) {
  console.log('[install] Antigravity IDE not detected on this computer — installed global Antigravity App/CLI plugin only.');
}

// 7. Auto-refresh live Antigravity MCP server ONLY on trusted loopback endpoint (no redirects)
const lsAddr = process.env.ANTIGRAVITY_LS_ADDRESS;
const csrf = process.env.ANTIGRAVITY_CSRF_TOKEN;
if (!skipRefresh && !customTarget && lsAddr && csrf) {
  const refRes = await refreshAntigravityMcpServer(MCP_FULL_SERVER_NAME, {
    lsAddr,
    csrf,
    timeoutMs: 5000,
  });
  if (refRes.ok) {
    console.log(`[install] Refreshed live Antigravity MCP server ${MCP_FULL_SERVER_NAME}.`);
  } else if (refRes.status) {
    console.log(`[install] RefreshMcpServers returned HTTP ${refRes.status} — Antigravity will pick up the plugin automatically on next turn or restart.`);
  } else {
    console.log(`[install] Could not auto-refresh MCP server (${refRes.error || 'unknown error'}) — reload MCP Servers or restart Antigravity if needed.`);
  }
} else if (!customTarget) {
  console.log('[install] Antigravity discovers ~/.gemini/config/plugins/context-monitor automatically (no config.json edit needed).');
}

console.log('\n[install] SUCCESS! Context Monitor is ready.');
console.log('[install] Next step: Type /context in any Antigravity chat (or open the Context Monitor icon in Antigravity IDE).');
