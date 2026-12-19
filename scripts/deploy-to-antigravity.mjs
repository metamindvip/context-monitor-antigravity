import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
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
} from './ide-extension-installer.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const DEV_PLUGIN = resolve(__dirname, '..', 'plugin');

const parsed = parseCliFlags(process.argv.slice(2), {
  valueFlags: ['--target', '--ide-ext-dir'],
  boolFlags: ['--skip-build', '--dry-run', '--skip-refresh', '--skip-ide'],
  scriptName: 'deploy',
});

if (!parsed.ok) {
  console.error(parsed.error);
  console.error('Usage: node scripts/deploy-to-antigravity.mjs [--target <path>] [--ide-ext-dir <path>] [--skip-build] [--skip-refresh] [--skip-ide] [--dry-run]');
  process.exit(1);
}
if (parsed.flags['--help']) {
  console.log('Usage: node scripts/deploy-to-antigravity.mjs [--target <path>] [--ide-ext-dir <path>] [--skip-build] [--skip-refresh] [--skip-ide] [--dry-run]');
  process.exit(0);
}

const skipBuild = parsed.flags['--skip-build'];
const dryRun = parsed.flags['--dry-run'];
const skipRefresh = parsed.flags['--skip-refresh'];
const skipIde = parsed.flags['--skip-ide'];
const customTarget = parsed.values['--target'] ? resolve(parsed.values['--target']) : null;
const customIdeExtDir = parsed.values['--ide-ext-dir'] ? resolve(parsed.values['--ide-ext-dir']) : null;
const rawLivePlugin = customTarget || join(homedir(), '.gemini', 'config', 'plugins', 'context-monitor');
const ideExtDir = skipIde ? null : customIdeExtDir || (customTarget ? null : detectAntigravityIdeExtDir());

function runOrFail(cmd, args, cwd, label) {
  const res = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && cmd === 'npm' });
  if (res.status !== 0) {
    console.error(`\n[deploy] FAILED at: ${label} (exit=${res.status})`);
    process.exit(res.status || 1);
  }
}

console.log(`[deploy] Dev  -> ${DEV_PLUGIN}`);
console.log(`[deploy] Live -> ${rawLivePlugin}`);

// Validate target ownership & IDE registry BEFORE doing any build or writes (applies equally to --dry-run)
const targetCheck = validatePluginInstallTarget(rawLivePlugin);
if (!targetCheck.ok) {
  console.error(`[deploy] ERROR: ${targetCheck.error}`);
  process.exit(1);
}
const LIVE_PLUGIN = targetCheck.targetDir;

let idePrecheck = null;
if (ideExtDir) {
  idePrecheck = prevalidateIdeExtensionInstall(REPO_ROOT, ideExtDir, {
    allowMissingDist: !skipBuild && !dryRun,
  });
  if (!idePrecheck.ok) {
    console.error(`[deploy] ERROR: Antigravity IDE extension prevalidation failed: ${idePrecheck.error}`);
    process.exit(1);
  }
}

if (skipBuild || dryRun) {
  const srcPrecheck = prevalidatePluginSourceFiles(DEV_PLUGIN);
  if (!srcPrecheck.ok) {
    console.error(`[deploy] ERROR: ${srcPrecheck.error}`);
    console.error('[deploy] Rebuild first (omit --skip-build or run: cd plugin && npm run build) before deploying.');
    process.exit(1);
  }
}

const SYNC_FILES = ['plugin.json', 'package.json', 'package-lock.json', 'mcp_config.json', 'hooks.json', 'cli.mjs', 'README.md'];
const SYNC_DIRS = ['assets', 'bin', 'hooks', 'lib', 'scripts', 'server', 'skills', 'ui-src'];
const OBSOLETE_DIRS = ['sidecars', 'rules', 'agents'];

// Handle --dry-run strictly BEFORE any build or write so checkout & target stay 100% untouched!
if (dryRun) {
  console.log(`\n[deploy] --dry-run: Target validated (${targetCheck.mode}). Zero builds or disk writes executed.`);
  console.log(`[deploy] --dry-run: Would syntax-check modules${skipBuild ? ' (skip-build)' : ' and build UI, server bundle, THIRD_PARTY_NOTICES, and IDE VSIX'}.`);
  console.log('[deploy] --dry-run: Would stage files into a sibling temporary folder before atomic swap:', SYNC_FILES.join(', '));
  console.log('[deploy] --dry-run: Would copy legal files:', LEGAL_FILES.join(', '));
  console.log('[deploy] --dry-run: Would cleanly replace dirs:', SYNC_DIRS.join(', '));
  console.log('[deploy] --dry-run: Would omit obsolete dirs if present:', OBSOLETE_DIRS.join(', '));
  console.log(`[deploy] --dry-run: Would copy uninstall.mjs and configure installed Node launcher (${process.platform === 'win32' ? process.execPath : 'bin/run-node.sh'}).`);
  console.log('[deploy] --dry-run: Preserves live .state/, shared state, and node_modules/ untouched.');
  if (ideExtDir && idePrecheck) {
    console.log(`[deploy] --dry-run: Would stage & sync Antigravity IDE extension v${idePrecheck.version} -> ${idePrecheck.targetFolder}`);
  } else {
    console.log('[deploy] --dry-run: Antigravity IDE sync skipped or not detected.');
  }
  process.exit(0);
}

// 1. Syntax check all runtime JS modules
for (const rel of ['lib/i18n.mjs', 'lib/analyzer.mjs', 'lib/updater.mjs', 'hooks/track-context.mjs', 'cli.mjs', 'server/mcp-server.mjs', 'scripts/build-ui.mjs', 'scripts/build-server.mjs']) {
  runOrFail(process.execPath, ['--check', join(DEV_PLUGIN, rel)], DEV_PLUGIN, `node --check ${rel}`);
}
for (const repoRel of [
  'scripts/ide-extension-installer.mjs',
  'scripts/generate-third-party-notices.mjs',
  'install.mjs',
  'uninstall.mjs',
  'ide-extension/src/init-env.mjs',
  'ide-extension/src/extension.mjs',
]) {
  const full = join(REPO_ROOT, repoRel);
  if (existsSync(full)) {
    runOrFail(process.execPath, ['--check', full], REPO_ROOT, `node --check ${repoRel}`);
  }
}

// 2. Build UI, Zero-npm Server, Third-Party Notices & Antigravity IDE Extension bundles (--skip-build skips ONLY this build step)
if (!skipBuild) {
  runOrFail(process.execPath, [join(DEV_PLUGIN, 'scripts', 'build-ui.mjs')], DEV_PLUGIN, 'build-ui.mjs');
  runOrFail(process.execPath, [join(DEV_PLUGIN, 'scripts', 'build-server.mjs')], DEV_PLUGIN, 'build-server.mjs');
  const noticesScript = join(REPO_ROOT, 'scripts', 'generate-third-party-notices.mjs');
  if (existsSync(noticesScript)) {
    runOrFail(process.execPath, [noticesScript], REPO_ROOT, 'generate-third-party-notices.mjs');
  }
  const ideBuildScript = resolve(__dirname, '..', 'ide-extension', 'scripts', 'build-ide.mjs');
  if (existsSync(ideBuildScript)) {
    runOrFail(process.execPath, [ideBuildScript], REPO_ROOT, 'build-ide.mjs');
  }
  if (ideExtDir) {
    idePrecheck = prevalidateIdeExtensionInstall(REPO_ROOT, ideExtDir, { allowMissingDist: false });
    if (!idePrecheck.ok) {
      console.error(`[deploy] ERROR: Built Antigravity IDE extension validation failed: ${idePrecheck.error}`);
      process.exit(1);
    }
  }
}

const srcPostBuildCheck = prevalidatePluginSourceFiles(DEV_PLUGIN);
if (!srcPostBuildCheck.ok) {
  console.error(`[deploy] ERROR: ${srcPostBuildCheck.error}`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(DEV_PLUGIN, 'plugin.json'), 'utf8'));

// 3. Stage full plugin tree into sibling temporary directory and run the EXACT same staging verification as install.mjs BEFORE swapping!
const stageRes = createStagedPluginDir(LIVE_PLUGIN, {
  srcPluginDir: DEV_PLUGIN,
  repoRoot: REPO_ROOT,
  rootFiles: SYNC_FILES,
  runtimeDirs: SYNC_DIRS,
  serverFiles: [],
  version: manifest.version,
  includeUninstall: true,
});
if (!stageRes.ok) {
  console.error(`[deploy] ERROR: Failed to stage plugin files: ${stageRes.error}`);
  process.exit(1);
}
const STAGE_DIR = stageRes.stageDir;

const stageVerify = await verifyStagedPluginBundle(STAGE_DIR, {
  expectedVersion: manifest.version,
  requireUninstall: true,
});
if (!stageVerify.ok) {
  safeRmSync(STAGE_DIR);
  console.error(`[deploy] ERROR: Staged verification failed (${stageVerify.stage}) — existing live installation preserved: ${stageVerify.error}`);
  process.exit(1);
}
console.log(
  `[deploy] Verified staged zero-dependency MCP server (text=${stageVerify.textToolCount} tool, MCP Apps UI=${stageVerify.uiToolCount} tools, UI resource=${stageVerify.uiHtmlBytes} bytes OK).`,
);

// 4. Atomically swap staged plugin into LIVE_PLUGIN while preserving .state/ and node_modules/
const swapRes = swapStagedPluginDir(STAGE_DIR, LIVE_PLUGIN, {
  mode: targetCheck.mode,
  copyPreserveDirs: ['.state'],
  movePreserveDirs: ['node_modules'],
});
if (!swapRes.ok) {
  console.error(`[deploy] ERROR: Failed to commit staged deploy to ${LIVE_PLUGIN}: ${swapRes.error}`);
  if (swapRes.rollback && !swapRes.rollback.ok) {
    console.error(
      `[deploy] RECOVERY STATE: target=${LIVE_PLUGIN} (exists=${swapRes.rollback.targetExists})` +
        `${swapRes.rollback.backupDir ? `, backup=${swapRes.rollback.backupDir}` : ''}` +
        `${swapRes.rollback.stageDir ? `, stage=${swapRes.rollback.stageDir}` : ''}`,
    );
  }
  process.exit(1);
}

// 5. Sync native Antigravity IDE extension BEFORE cleaning up App upgrade backup (rollback App on IDE failure)
let ideRes = null;
if (ideExtDir) {
  ideRes = installIdeExtension(REPO_ROOT, ideExtDir, { dryRun: false });
  if (!ideRes.ok) {
    const rb = swapRes.rollback();
    console.error(`[deploy] ERROR: Antigravity IDE extension sync failed: ${ideRes.error}`);
    if (rb.ok && ideRes.rollbackOk !== false) {
      console.error('[deploy] Rolled back App plugin, IDE extension, and registry cleanly; existing live state remains intact.');
    } else {
      if (!rb.ok) {
        console.error(
          `[deploy] App rollback FAILED (${rb.error}). Recovery state: target=${rb.targetDir} (exists=${rb.targetExists})` +
            `${rb.backupDir ? `, appBackup=${rb.backupDir}` : ''}${rb.stageDir ? `, appStage=${rb.stageDir}` : ''}`,
        );
      } else {
        console.error('[deploy] App plugin rolled back cleanly.');
      }
      if (ideRes.rollbackOk === false) {
        console.error(
          `[deploy] IDE rollback FAILED (${ideRes.rollbackError || 'incomplete restore'}). Recovery state: target=${ideRes.targetFolder} (exists=${ideRes.targetExists})` +
            `${ideRes.backupPath ? `, ideBackup=${ideRes.backupPath}` : ''}${ideRes.stagingPath ? `, ideStage=${ideRes.stagingPath}` : ''}`,
        );
      }
    }
    process.exit(1);
  }
}

const bakClean = swapRes.cleanupBackup();
if (!bakClean.ok) {
  console.warn(`[deploy] Warning: Could not remove upgrade backup folder (${bakClean.error}).`);
}
const swapNote = swapRes.strategy === 'in-place' ? ', swap=in-place-live' : '';
console.log(
  `[deploy] Synced plugin code & built UI cleanly (.state/ and node_modules/ preserved; launcher=${stageRes.launcherRes.mode}${swapNote}).`,
);

if (ideRes && ideRes.ok) {
  console.log(
    `[deploy] Synced native Antigravity IDE extension v${ideRes.version} -> ${ideRes.targetFolder} (registryUpdated=${ideRes.registryUpdated}).`,
  );
  if (ideRes.warning) {
    console.warn(`[deploy] Note: ${ideRes.warning}`);
  }
}

// 6. Auto-refresh live Antigravity MCP server ONLY on trusted loopback endpoint
const lsAddr = process.env.ANTIGRAVITY_LS_ADDRESS;
const csrf = process.env.ANTIGRAVITY_CSRF_TOKEN;
if (!skipRefresh && !customTarget && lsAddr && csrf) {
  const refRes = await refreshAntigravityMcpServer(MCP_FULL_SERVER_NAME, {
    lsAddr,
    csrf,
    timeoutMs: 5000,
  });
  if (refRes.ok) {
    console.log(`[deploy] Live MCP server ${MCP_FULL_SERVER_NAME} refreshed successfully.`);
  } else if (refRes.status) {
    console.warn(`[deploy] RefreshMcpServers returned HTTP ${refRes.status}.`);
  } else {
    console.warn(`[deploy] Could not refresh MCP server automatically: ${refRes.error || 'unknown error'}`);
  }
} else if (!customTarget) {
  console.log('[deploy] Note: ANTIGRAVITY_LS_ADDRESS not set in this shell — restart or refresh MCP in Antigravity App to reload.');
}
