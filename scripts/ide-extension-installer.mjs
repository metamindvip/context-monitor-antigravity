// Cross-platform zero-dependency Antigravity IDE extension, plugin ownership,
// Node>=18 launcher, and loopback-only MCP refresh helper.
// Installs the pre-built unpacked extension directly into ~/.antigravity-ide/extensions/
// with staged swap + locked extensions.json updates, avoiding Antigravity IDE 1.107.0's
// upstream headless CLI DI crash (`antigravityAnalytics is NOT registered`).

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';

export const PLUGIN_ID = 'context-monitor';
export const MCP_SERVER_KEY = 'cm';
export const MCP_FULL_SERVER_NAME = `${PLUGIN_ID}_${MCP_SERVER_KEY}`;
export const IDE_EXT_PUBLISHER = 'context-monitor';
export const IDE_EXT_NAME = 'antigravity-context-monitor';
export const IDE_EXT_ID = `${IDE_EXT_PUBLISHER}.${IDE_EXT_NAME}`;
export const LEGAL_FILES = ['LICENSE', 'NOTICE', 'TRADEMARK.md', 'THIRD_PARTY_NOTICES.md'];
export const INSTALL_MANIFEST_FILE = '.install-manifest.json';
export const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 150 };
export const REQUIRED_RUNTIME_FILES = [
  'plugin.json',
  'package.json',
  'mcp_config.json',
  'hooks.json',
  'hooks/track-context.mjs',
  'cli.mjs',
  'lib/i18n.mjs',
  'lib/analyzer.mjs',
  'lib/updater.mjs',
  'server/mcp-server.bundle.mjs',
  'server/ui.html',
  'skills/context/SKILL.md',
];
export const EXPECTED_TEXT_TOOLS = ['open_context_monitor'];
export const EXPECTED_UI_TOOLS = [
  'app_get_context_state',
  'app_manage_update',
  'app_reset_guard',
  'app_set_compact_continue',
  'app_update_prefs',
  'open_context_monitor',
];
export const EXPECTED_UI_RESOURCE_URI = 'ui://context-monitor/panel.html';

function sleepSyncMs(ms) {
  try {
    const sab = new SharedArrayBuffer(4);
    Atomics.wait(new Int32Array(sab), 0, 0, ms);
  } catch {
    // ignore
  }
}

const PLUGIN_STAGING_SCRATCH_NAME = '.context-monitor-staging';
const IDE_STAGING_SCRATCH_NAME = '.context-monitor-ide-staging';

function cleanupEmptyStagingScratch(dirPath) {
  if (!dirPath) return;
  try {
    const base = basename(dirPath);
    if (base !== PLUGIN_STAGING_SCRATCH_NAME && base !== IDE_STAGING_SCRATCH_NAME) return;
    if (existsSync(dirPath) && readdirSync(dirPath).length === 0) {
      rmdirSync(dirPath);
    }
  } catch {
    // Non-empty or concurrently used by another process — leave intact
  }
}

function resolveStagingScratchDir(watchedParentDir, watchedParentBasename, scratchName) {
  const parentAbs = resolve(watchedParentDir);
  if (basename(parentAbs).toLowerCase() === watchedParentBasename.toLowerCase()) {
    const grandParent = dirname(parentAbs);
    if (grandParent && grandParent !== parentAbs) {
      const scratchDir = join(grandParent, scratchName);
      try {
        mkdirSync(scratchDir, { recursive: true });
        return scratchDir;
      } catch {
        // Fall back to parentAbs if grandParent is read-only
      }
    }
  }
  mkdirSync(parentAbs, { recursive: true });
  return parentAbs;
}

export function safeRmSync(targetPath) {
  if (!targetPath) return { ok: true, removed: false };
  let exists = false;
  try {
    lstatSync(targetPath);
    exists = true;
  } catch {
    exists = false;
  }
  if (!exists) return { ok: true, removed: false };
  try {
    rmSync(targetPath, RM_OPTS);
    if (existsSync(targetPath)) {
      return { ok: false, removed: false, error: 'Target path still exists after rmSync' };
    }
    cleanupEmptyStagingScratch(dirname(targetPath));
    return { ok: true, removed: true };
  } catch (err) {
    return {
      ok: false,
      removed: false,
      error: err?.code ? `${err.code}: ${err.message}` : err?.message || String(err),
    };
  }
}

function normPathCmp(p) {
  const r = resolve(p).replace(/\\/g, '/').replace(/\/+$/, '') || '/';
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

function tryRealpath(p) {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
}

export function resolveCanonicalPath(targetPath) {
  const abs = resolve(targetPath);
  const direct = tryRealpath(abs);
  if (direct) return direct;
  // Walk up to the deepest existing ancestor so symlinked parents are resolved even for fresh targets
  const suffixParts = [];
  let cur = abs;
  while (true) {
    const parent = dirname(cur);
    if (parent === cur) return abs;
    suffixParts.unshift(basename(cur));
    cur = parent;
    const realAnc = tryRealpath(cur);
    if (realAnc) {
      return join(realAnc, ...suffixParts);
    }
  }
}

function isProtectedBasePath(targetDir, homeDir = homedir()) {
  const abs = resolve(targetDir);
  const canon = resolveCanonicalPath(abs);
  const targetNorms = new Set([normPathCmp(abs), normPathCmp(canon)]);
  if (dirname(abs) === abs || dirname(canon) === canon) return true; // filesystem root

  const homeVariants = [homeDir];
  const realHome = tryRealpath(homeDir);
  if (realHome && normPathCmp(realHome) !== normPathCmp(homeDir)) {
    homeVariants.push(realHome);
  }

  const forbiddenNorms = new Set();
  for (const h of homeVariants) {
    const candidates = [
      h,
      join(h, '.gemini'),
      join(h, '.gemini', 'config'),
      join(h, '.gemini', 'config', 'plugins'),
      join(h, '.antigravity-ide'),
      join(h, '.antigravity-ide', 'extensions'),
    ];
    for (const c of candidates) {
      forbiddenNorms.add(normPathCmp(c));
      const rc = tryRealpath(c);
      if (rc) forbiddenNorms.add(normPathCmp(rc));
    }
  }
  for (const tn of targetNorms) {
    if (forbiddenNorms.has(tn)) return true;
  }
  return false;
}

export function readOwnedPluginManifest(targetDir) {
  try {
    const manifestPath = join(targetDir, 'plugin.json');
    const lst = lstatSync(manifestPath);
    if (!lst.isFile()) return null;
    const raw = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (raw && typeof raw === 'object' && raw.name === PLUGIN_ID) {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function readInstallManifestOwned(targetDir) {
  try {
    const p = join(targetDir, INSTALL_MANIFEST_FILE);
    const lst = lstatSync(p);
    if (!lst.isFile()) return null;
    const raw = JSON.parse(readFileSync(p, 'utf8'));
    if (raw && typeof raw === 'object' && raw.pluginId === PLUGIN_ID) {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function isSourceCheckoutPluginDir(dirPath) {
  try {
    const abs = resolve(dirPath);
    const parent = dirname(abs);
    if (parent !== abs) {
      // Repository layout: <repo>/install.mjs + <repo>/uninstall.mjs (or scripts/deploy-to-antigravity.mjs) alongside plugin/
      if (existsSync(join(parent, 'install.mjs')) && existsSync(join(parent, 'uninstall.mjs'))) {
        return true;
      }
      if (
        existsSync(join(parent, 'install.mjs')) &&
        existsSync(join(parent, 'scripts', 'deploy-to-antigravity.mjs'))
      ) {
        return true;
      }
    }
    // Dev source tree markers without install ownership files
    const hasDevSources =
      existsSync(join(abs, 'ui-src', 'app.ts')) && existsSync(join(abs, 'scripts', 'build-ui.mjs'));
    const hasInstallMarkers =
      Boolean(readInstallManifestOwned(abs)) || existsSync(join(abs, 'uninstall.mjs'));
    if (hasDevSources && !hasInstallMarkers) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isDefaultPluginInstallPath(realDir, homeDir = homedir()) {
  const normDir = normPathCmp(realDir);
  const candidates = [join(homeDir, '.gemini', 'config', 'plugins', PLUGIN_ID)];
  const realHome = tryRealpath(homeDir);
  if (realHome) candidates.push(join(realHome, '.gemini', 'config', 'plugins', PLUGIN_ID));
  for (const c of candidates) {
    if (normPathCmp(c) === normDir) return true;
    const rc = tryRealpath(c);
    if (rc && normPathCmp(rc) === normDir) return true;
  }
  return false;
}

function verifyInstalledOwnership(realDir, { homeDir = homedir() } = {}) {
  if (isSourceCheckoutPluginDir(realDir)) {
    return {
      ok: false,
      error: `Refusing source repository checkout directory (${realDir}): this is a development source tree, not an installed Context Monitor plugin.`,
    };
  }
  const owned = readOwnedPluginManifest(realDir);
  if (!owned) {
    return {
      ok: false,
      error:
        `Refusing directory that does not belong to Context Monitor (${realDir}): ` +
        `missing valid plugin.json with name="${PLUGIN_ID}".`,
    };
  }
  const installManifest = readInstallManifestOwned(realDir);
  if (installManifest) {
    return { ok: true, ownership: 'install-manifest', manifest: owned, installManifest };
  }
  // Legacy pre-v3.4.1 install compatibility: default install path, self-contained uninstall.mjs, or legacy .state/
  const isLegacyDefault = isDefaultPluginInstallPath(realDir, homeDir);
  const hasSelfUninstaller =
    existsSync(join(realDir, 'uninstall.mjs')) && !existsSync(join(realDir, 'install.mjs'));
  const hasLegacyState = existsSync(join(realDir, '.state'));
  if (isLegacyDefault || hasSelfUninstaller || hasLegacyState) {
    return { ok: true, ownership: 'legacy-install', manifest: owned, installManifest: null };
  }
  return {
    ok: false,
    error:
      `Refusing directory (${realDir}): contains product manifest plugin.json but lacks installation ownership proof (${INSTALL_MANIFEST_FILE}). ` +
      'Staging/unpack directories are not treated as installed Context Monitor targets.',
  };
}

export function validatePluginInstallTarget(targetDir, { homeDir = homedir() } = {}) {
  if (!targetDir || typeof targetDir !== 'string' || !targetDir.trim()) {
    return { ok: false, error: 'Target directory path is empty.' };
  }
  const absTarget = resolve(targetDir);
  const canonTarget = resolveCanonicalPath(absTarget);
  if (isProtectedBasePath(absTarget, homeDir) || isProtectedBasePath(canonTarget, homeDir)) {
    return {
      ok: false,
      error: `Refusing unsafe protected target directory: ${absTarget}`,
    };
  }
  if (isSourceCheckoutPluginDir(absTarget) || isSourceCheckoutPluginDir(canonTarget)) {
    return {
      ok: false,
      error: `Refusing source repository plugin directory: ${canonTarget}`,
    };
  }

  let lst = null;
  try {
    lst = lstatSync(absTarget);
  } catch {
    lst = null;
  }

  if (!lst) {
    return { ok: true, mode: 'fresh', targetDir: canonTarget };
  }

  if (lst.isSymbolicLink()) {
    return {
      ok: false,
      error: `Refusing symlink target directory: ${absTarget}`,
    };
  }

  if (!lst.isDirectory()) {
    return {
      ok: false,
      error: `Target path exists and is not a directory: ${absTarget}`,
    };
  }

  let realTarget;
  try {
    realTarget = realpathSync(absTarget);
  } catch (err) {
    return {
      ok: false,
      error: `Cannot resolve real path for target directory ${absTarget}: ${err?.message || err}`,
    };
  }

  if (isProtectedBasePath(realTarget, homeDir)) {
    return {
      ok: false,
      error: `Refusing unsafe protected target directory: ${realTarget}`,
    };
  }

  const entries = readdirSync(realTarget);
  if (entries.length === 0) {
    return { ok: true, mode: 'fresh', targetDir: realTarget };
  }

  const ownership = verifyInstalledOwnership(realTarget, { homeDir });
  if (!ownership.ok) {
    return {
      ok: false,
      error: `${ownership.error} Choose an empty directory or an existing Context Monitor install.`,
    };
  }

  return {
    ok: true,
    mode: 'upgrade',
    targetDir: realTarget,
    existingVersion: ownership.manifest.version || 'unknown',
    ownership: ownership.ownership,
  };
}

export function verifyPluginOwnedDir(targetDir, { homeDir = homedir() } = {}) {
  if (!targetDir || typeof targetDir !== 'string' || !targetDir.trim()) {
    return { ok: false, error: 'Target directory path is empty.' };
  }
  const absTarget = resolve(targetDir);
  const canonTarget = resolveCanonicalPath(absTarget);
  if (isProtectedBasePath(absTarget, homeDir) || isProtectedBasePath(canonTarget, homeDir)) {
    return { ok: false, error: `Refusing to remove protected base directory: ${absTarget}` };
  }

  let lst = null;
  try {
    lst = lstatSync(absTarget);
  } catch {
    return { ok: true, exists: false, targetDir: canonTarget };
  }

  if (lst.isSymbolicLink()) {
    return { ok: false, exists: true, error: `Refusing to remove symlink target: ${absTarget}` };
  }
  if (!lst.isDirectory()) {
    return { ok: false, exists: true, error: `Refusing to remove non-directory path: ${absTarget}` };
  }

  let realTarget;
  try {
    realTarget = realpathSync(absTarget);
  } catch (err) {
    return {
      ok: false,
      exists: true,
      error: `Cannot resolve real path for target directory ${absTarget}: ${err?.message || err}`,
    };
  }

  if (isProtectedBasePath(realTarget, homeDir)) {
    return { ok: false, exists: true, error: `Refusing to remove protected base directory: ${realTarget}` };
  }

  const ownership = verifyInstalledOwnership(realTarget, { homeDir });
  if (!ownership.ok) {
    return {
      ok: false,
      exists: true,
      error: ownership.error,
    };
  }

  return {
    ok: true,
    exists: true,
    targetDir: realTarget,
    version: ownership.manifest.version || 'unknown',
    ownership: ownership.ownership,
  };
}

export function parseCliFlags(argv, { valueFlags = [], boolFlags = [], scriptName = 'script' } = {}) {
  const valueSet = new Set(valueFlags);
  const boolSet = new Set(boolFlags);
  const values = {};
  const flags = {};
  for (const f of boolFlags) flags[f] = false;
  for (const f of valueFlags) values[f] = null;

  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (raw === '-h' || raw === '--help') {
      flags['--help'] = true;
      continue;
    }

    if (raw.startsWith('--')) {
      const eqIdx = raw.indexOf('=');
      if (eqIdx !== -1) {
        const key = raw.slice(0, eqIdx);
        const val = raw.slice(eqIdx + 1);
        if (boolSet.has(key)) {
          return { ok: false, error: `[${scriptName}] Flag ${key} does not take a value.` };
        }
        if (!valueSet.has(key)) {
          return { ok: false, error: `[${scriptName}] Unknown option: ${key}` };
        }
        if (!val || !val.trim() || val.startsWith('--')) {
          return { ok: false, error: `[${scriptName}] Missing or invalid value for ${key}.` };
        }
        values[key] = val;
        continue;
      }

      if (boolSet.has(raw)) {
        flags[raw] = true;
        continue;
      }

      if (valueSet.has(raw)) {
        const next = argv[i + 1];
        if (next === undefined || !next.trim() || next.startsWith('--')) {
          return { ok: false, error: `[${scriptName}] Missing value for ${raw}.` };
        }
        values[raw] = next;
        i += 1;
        continue;
      }

      return { ok: false, error: `[${scriptName}] Unknown option: ${raw}` };
    }

    return { ok: false, error: `[${scriptName}] Unexpected positional argument: ${raw}` };
  }

  return { ok: true, flags, values };
}

function shSingleQuote(str) {
  return `'${String(str || '').replace(/'/g, "'\\''")}'`;
}

export function buildPosixRunNodeScript(capturedNodePath = '') {
  const quotedCaptured = shSingleQuote(capturedNodePath);
  const lines = [
    '#!/bin/sh',
    '# Cross-environment Node.js 18+ launcher for macOS/Linux GUI apps (minimal PATH).',
    '# Priority: 1) verified Node captured at install time -> 2) PATH -> 3) Homebrew/volta/asdf/mise/fnm/nvm -> 4) /usr/bin/node',
    'NODE_BIN=""',
    'INCOMPATIBLE_NODE=""',
    'INCOMPATIBLE_VER=""',
    '',
    'try_node() {',
    '  cand="$1"',
    '  if [ -z "$cand" ] || [ ! -x "$cand" ]; then return 1; fi',
    '  ver="$("$cand" -p "process.versions.node" </dev/null 2>/dev/null || true)"',
    '  major="${ver%%.*}"',
    '  case "$major" in',
    '    ""|*[!0-9]*) return 1 ;;',
    '  esac',
    '  if [ "$major" -ge 18 ]; then',
    '    NODE_BIN="$cand"',
    '    return 0',
    '  fi',
    '  if [ -z "$INCOMPATIBLE_NODE" ]; then',
    '    INCOMPATIBLE_NODE="$cand"',
    '    INCOMPATIBLE_VER="$ver"',
    '  fi',
    '  return 1',
    '}',
    '',
    `CAPTURED_NODE=${quotedCaptured}`,
    'if [ -n "$CAPTURED_NODE" ]; then',
    '  try_node "$CAPTURED_NODE" || true',
    'fi',
    '',
    'if [ -z "$NODE_BIN" ]; then',
    '  PATH_NODE="$(command -v node 2>/dev/null || true)"',
    '  if [ -n "$PATH_NODE" ]; then',
    '    try_node "$PATH_NODE" || true',
    '  fi',
    'fi',
    '',
    'if [ -z "$NODE_BIN" ]; then',
    '  for candidate in \\',
    '    "/opt/homebrew/bin/node" \\',
    '    "/usr/local/bin/node" \\',
    '    "$HOME/.volta/bin/node" \\',
    '    "$HOME/.asdf/shims/node" \\',
    '    "$HOME/.local/share/mise/shims/node" \\',
    '    "$HOME/.fnm/current/bin/node"; do',
    '    if try_node "$candidate"; then',
    '      break',
    '    fi',
    '  done',
    'fi',
    '',
    'if [ -z "$NODE_BIN" ] && [ -n "$HOME" ] && [ -d "$HOME/.nvm/versions/node" ]; then',
    '  for verdir in $(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sed \'s/^v//\' | sort -t. -k1,1nr -k2,2nr -k3,3nr 2>/dev/null); do',
    '    if try_node "$HOME/.nvm/versions/node/v$verdir/bin/node"; then break; fi',
    '    if try_node "$HOME/.nvm/versions/node/$verdir/bin/node"; then break; fi',
    '  done',
    'fi',
    '',
    'if [ -z "$NODE_BIN" ]; then',
    '  try_node "/usr/bin/node" || true',
    'fi',
    '',
    'if [ -z "$NODE_BIN" ]; then',
    '  if [ -n "$INCOMPATIBLE_NODE" ]; then',
    '    echo "[context-monitor] Error: Found Node.js v${INCOMPATIBLE_VER} at ${INCOMPATIBLE_NODE}, but Node.js 18+ is required." >&2',
    '    exit 126',
    '  fi',
    '  echo "[context-monitor] Error: Node.js 18+ not found in PATH or standard install locations." >&2',
    '  exit 127',
    'fi',
    '',
    'exec "$NODE_BIN" "$@"',
    '',
  ];
  return lines.join('\n');
}

export function configureInstalledNodeLaunchers(
  targetDir,
  { platform = process.platform, nodeExecPath = process.execPath, version = '' } = {},
) {
  const mcpPath = join(targetDir, 'mcp_config.json');
  const hooksPath = join(targetDir, 'hooks.json');
  let mcpPatched = false;
  let hooksPatched = false;
  const transformedFiles = [];

  if (platform !== 'win32') {
    const binDir = join(targetDir, 'bin');
    const wrapperPath = join(binDir, 'run-node.sh');
    mkdirSync(binDir, { recursive: true });
    writeFileSync(wrapperPath, buildPosixRunNodeScript(nodeExecPath), 'utf8');
    try {
      chmodSync(wrapperPath, 0o755);
      const cmdWrapperPath = join(binDir, 'run-node.cmd');
      if (existsSync(cmdWrapperPath)) chmodSync(cmdWrapperPath, 0o755);
    } catch {
      // ignore chmod failures on non-POSIX filesystems during simulated tests
    }
    transformedFiles.push('bin/run-node.sh');

    if (existsSync(mcpPath)) {
      const mcpCfg = JSON.parse(readFileSync(mcpPath, 'utf8'));
      const srv = mcpCfg?.mcpServers?.[MCP_SERVER_KEY] || mcpCfg?.mcpServers?.context_monitor;
      if (srv) {
        srv.command = '/bin/sh';
        srv.args = [
          '${PLUGIN_ROOT}/bin/run-node.sh',
          '${PLUGIN_ROOT}/server/mcp-server.bundle.mjs',
        ];
        writeFileSync(mcpPath, JSON.stringify(mcpCfg, null, 2) + '\n', 'utf8');
        mcpPatched = true;
        transformedFiles.push('mcp_config.json');
      }
    }

    if (existsSync(hooksPath)) {
      const hooksCfg = JSON.parse(readFileSync(hooksPath, 'utf8'));
      const tracker = hooksCfg?.['context-monitor-tracker'];
      if (tracker && typeof tracker === 'object') {
        for (const entries of Object.values(tracker)) {
          if (!Array.isArray(entries)) continue;
          for (const h of entries) {
            if (h && h.type === 'command' && typeof h.command === 'string') {
              h.command = '/bin/sh bin/run-node.sh hooks/track-context.mjs';
              hooksPatched = true;
            }
          }
        }
        writeFileSync(hooksPath, JSON.stringify(hooksCfg, null, 2) + '\n', 'utf8');
        if (hooksPatched) transformedFiles.push('hooks.json');
      }
    }

    writeFileSync(
      join(targetDir, INSTALL_MANIFEST_FILE),
      JSON.stringify(
        {
          pluginId: PLUGIN_ID,
          version: version || readOwnedPluginManifest(targetDir)?.version || '',
          platform,
          launcherMode: 'posix-wrapper',
          serverKey: MCP_SERVER_KEY,
          nodeExecPath: String(nodeExecPath || ''),
          transformedFiles,
          installedAt: new Date().toISOString(),
        },
        null,
        2,
      ) + '\n',
      'utf8',
    );

    return { mode: 'posix-wrapper', wrapperPath, mcpPatched, hooksPatched, transformedFiles };
  }

  // Windows: patch installed mcp_config.json and hooks.json directly to process.execPath
  const safeNodeExe = String(nodeExecPath || 'node').replace(/"/g, '');
  if (existsSync(mcpPath)) {
    const mcpCfg = JSON.parse(readFileSync(mcpPath, 'utf8'));
    const srv = mcpCfg?.mcpServers?.[MCP_SERVER_KEY] || mcpCfg?.mcpServers?.context_monitor;
    if (srv) {
      srv.command = safeNodeExe;
      srv.args = ['${PLUGIN_ROOT}/server/mcp-server.bundle.mjs'];
      writeFileSync(mcpPath, JSON.stringify(mcpCfg, null, 2) + '\n', 'utf8');
      mcpPatched = true;
      transformedFiles.push('mcp_config.json');
    }
  }

  if (existsSync(hooksPath)) {
    const hooksCfg = JSON.parse(readFileSync(hooksPath, 'utf8'));
    const tracker = hooksCfg?.['context-monitor-tracker'];
    if (tracker && typeof tracker === 'object') {
      for (const entries of Object.values(tracker)) {
        if (!Array.isArray(entries)) continue;
        for (const h of entries) {
          if (h && h.type === 'command' && typeof h.command === 'string') {
            h.command = `"${safeNodeExe}" hooks/track-context.mjs`;
            hooksPatched = true;
          }
        }
      }
      writeFileSync(hooksPath, JSON.stringify(hooksCfg, null, 2) + '\n', 'utf8');
      if (hooksPatched) transformedFiles.push('hooks.json');
    }
  }

  writeFileSync(
    join(targetDir, INSTALL_MANIFEST_FILE),
    JSON.stringify(
      {
        pluginId: PLUGIN_ID,
        version: version || readOwnedPluginManifest(targetDir)?.version || '',
        platform,
        launcherMode: 'win32-execpath',
        serverKey: MCP_SERVER_KEY,
        nodeExecPath: safeNodeExe,
        transformedFiles,
        installedAt: new Date().toISOString(),
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );

  return { mode: 'win32-execpath', nodeExecPath: safeNodeExe, mcpPatched, hooksPatched, transformedFiles };
}

function isTrustedLoopbackHostname(hostname) {
  const clean = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  return clean === '127.0.0.1' || clean === 'localhost' || clean === '::1';
}

export function validateLoopbackRefreshUrl(rawAddr) {
  if (typeof rawAddr !== 'string' || !rawAddr.trim()) {
    return { ok: false, error: 'Missing ANTIGRAVITY_LS_ADDRESS' };
  }
  const trimmed = rawAddr.trim();
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed);
  const normalized = (hasScheme ? trimmed : `http://${trimmed}`).replace(/\/+$/, '');
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch (err) {
    return { ok: false, error: `Invalid ANTIGRAVITY_LS_ADDRESS: ${err?.message || err}` };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: `Unsupported URL scheme: ${parsed.protocol}` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Refusing ANTIGRAVITY_LS_ADDRESS containing embedded credentials.' };
  }
  if (!isTrustedLoopbackHostname(parsed.hostname)) {
    return {
      ok: false,
      error: `Refusing non-loopback refresh host "${parsed.hostname}" (CSRF token may only be sent to loopback 127.0.0.1 / ::1 / localhost).`,
    };
  }
  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return { ok: false, error: `Invalid port in ANTIGRAVITY_LS_ADDRESS: ${parsed.port}` };
    }
  }
  return {
    ok: true,
    endpointUrl: `${parsed.origin}/exa.language_server_pb.LanguageServerService/RefreshMcpServers`,
  };
}

export async function refreshAntigravityMcpServer(
  serverName = MCP_FULL_SERVER_NAME,
  {
    lsAddr = process.env.ANTIGRAVITY_LS_ADDRESS,
    csrf = process.env.ANTIGRAVITY_CSRF_TOKEN,
    timeoutMs = 5000,
    fetchImpl = globalThis.fetch,
  } = {},
) {
  const rawAddr = typeof lsAddr === 'string' ? lsAddr.trim() : '';
  if (!rawAddr || !csrf) {
    return { skipped: true, ok: false, reason: 'missing_env' };
  }

  const check = validateLoopbackRefreshUrl(rawAddr);
  if (!check.ok) {
    return { skipped: false, ok: false, blocked: true, error: check.error };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetchImpl(check.endpointUrl, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'x-codeium-csrf-token': csrf,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ serverName }),
      signal: controller.signal,
    });
    if (resp.status >= 300 && resp.status < 400) {
      return {
        skipped: false,
        ok: false,
        blocked: true,
        status: resp.status,
        error: `Refused HTTP ${resp.status} redirect on RefreshMcpServers endpoint`,
      };
    }
    return { skipped: false, ok: Boolean(resp.ok), status: resp.status };
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return {
      skipped: false,
      ok: false,
      error: isAbort ? `Timed out after ${timeoutMs}ms` : err?.message || String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

function withFileLock(lockPath, fn, { timeoutMs = 5000, staleMs = 15000 } = {}) {
  mkdirSync(dirname(lockPath), { recursive: true });
  const deadline = Date.now() + timeoutMs;
  let acquired = false;
  let lastErr = null;
  while (Date.now() <= deadline) {
    let fd = null;
    try {
      fd = openSync(lockPath, 'wx');
      writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }), 'utf8');
      closeSync(fd);
      fd = null;
      acquired = true;
      break;
    } catch (err) {
      if (fd !== null) {
        try {
          closeSync(fd);
        } catch {
          // ignore
        }
      }
      lastErr = err;
      if (err && err.code === 'EEXIST') {
        try {
          const st = statSync(lockPath);
          if (Date.now() - st.mtimeMs > staleMs) {
            try {
              unlinkSync(lockPath);
              continue;
            } catch {
              // lost race
            }
          }
        } catch {
          continue;
        }
        sleepSyncMs(8 + Math.floor(Math.random() * 14));
        continue;
      }
      throw err;
    }
  }
  if (!acquired) {
    throw lastErr || new Error(`Timed out waiting for lock ${basename(lockPath)}`);
  }
  try {
    return fn();
  } finally {
    try {
      unlinkSync(lockPath);
    } catch {
      // ignore
    }
  }
}

function snapshotFileVersion(filePath) {
  try {
    const st = statSync(filePath, { bigint: true });
    const buf = readFileSync(filePath);
    const sha256 = createHash('sha256').update(buf).digest('hex');
    return {
      exists: true,
      size: st.size,
      mtimeNs: st.mtimeNs,
      ino: st.ino,
      sha256,
      raw: buf.toString('utf8'),
    };
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { exists: false, size: 0n, mtimeNs: 0n, ino: 0n, sha256: '', raw: null };
    }
    throw err;
  }
}

function sameFileVersion(a, b) {
  if (a.exists !== b.exists) return false;
  if (!a.exists) return true;
  return a.size === b.size && a.mtimeNs === b.mtimeNs && a.ino === b.ino && a.sha256 === b.sha256;
}

// Optimistic Concurrency Control (OCC) update on extensions.json under file lock:
// Detects external unlocked writers (e.g., Antigravity IDE / VS Code) modifying extensions.json
// between read and rename, re-reads and re-merges instead of silently clobbering their write (P2-10).
function updateIdeRegistryOcc(
  registryPath,
  lockPath,
  transformFn,
  { maxAttempts = 5, beforeCommitHook = null, failOnInvalidJson = true } = {},
) {
  return withFileLock(lockPath, () => {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const beforeVer = snapshotFileVersion(registryPath);
      let entries = [];
      if (beforeVer.exists) {
        let parsed;
        try {
          parsed = JSON.parse(beforeVer.raw);
        } catch (err) {
          if (failOnInvalidJson) throw err;
          return { updated: false, meta: {} };
        }
        if (!Array.isArray(parsed)) {
          if (failOnInvalidJson) {
            throw new Error('extensions.json is not a JSON array; refused to overwrite.');
          }
          return { updated: false, meta: {} };
        }
        entries = parsed;
      }

      const res = transformFn(entries);
      if (!res || !res.changed) {
        return { updated: false, meta: res?.meta || {} };
      }

      const dir = resolve(registryPath, '..');
      mkdirSync(dir, { recursive: true });
      const tmpPath = `${registryPath}.${process.pid}.${Date.now()}.${attempt}.${Math.random().toString(36).slice(2, 7)}.tmp`;
      const payload = JSON.stringify(res.nextEntries);
      let committed = false;
      try {
        writeFileSync(tmpPath, payload, 'utf8');
        if (typeof beforeCommitHook === 'function') {
          beforeCommitHook({ attempt, registryPath, tmpPath });
        }
        // Re-check snapshot right before atomic replace to detect concurrent external writers
        const afterVer = snapshotFileVersion(registryPath);
        if (!sameFileVersion(beforeVer, afterVer)) {
          sleepSyncMs(15 + attempt * 20);
          continue;
        }
        let lastErr = null;
        for (let r = 0; r < 5; r++) {
          try {
            renameSync(tmpPath, registryPath);
            lastErr = null;
            committed = true;
            break;
          } catch (err) {
            lastErr = err;
            if (r < 4) sleepSyncMs(25 * (r + 1));
          }
        }
        if (lastErr) throw lastErr;
        return { updated: true, meta: res.meta || {} };
      } finally {
        if (!committed && existsSync(tmpPath)) {
          try {
            unlinkSync(tmpPath);
          } catch {
            // ignore cleanup failure
          }
        }
      }
    }
    throw new Error(
      'extensions.json was concurrently modified by another process during commit; aborted to avoid clobbering external changes.',
    );
  });
}

export function isMatchingIdeExtensionFolder(
  dirPath,
  expectedPublisher = IDE_EXT_PUBLISHER,
  expectedName = IDE_EXT_NAME,
) {
  try {
    const lst = lstatSync(dirPath);
    if (!lst.isDirectory() || lst.isSymbolicLink()) return false;
    const pkgPath = join(dirPath, 'package.json');
    const pkgLst = lstatSync(pkgPath);
    if (!pkgLst.isFile()) return false;
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    return (
      typeof pkg?.publisher === 'string' &&
      typeof pkg?.name === 'string' &&
      pkg.publisher.toLowerCase() === expectedPublisher.toLowerCase() &&
      pkg.name.toLowerCase() === expectedName.toLowerCase()
    );
  } catch {
    return false;
  }
}

export function toVsCodeFileUriJson(absPath) {
  const normalized = String(absPath).replace(/\\/g, '/');
  const uriPath = /^[A-Za-z]:\//.test(normalized)
    ? '/' + normalized[0].toLowerCase() + normalized.slice(1)
    : normalized.startsWith('/')
      ? normalized
      : '/' + normalized;
  return {
    $mid: 1,
    path: uriPath,
    scheme: 'file',
  };
}

function hasIdeBinaryOnPath(platform = process.platform, env = process.env) {
  const rawPath = env?.PATH || env?.Path || '';
  if (!rawPath) return false;
  const sep = platform === 'win32' ? ';' : ':';
  const names = platform === 'win32'
    ? ['antigravity-ide.exe', 'antigravity-ide.cmd', 'antigravity-ide.bat', 'antigravity-ide', 'agy-ide.exe', 'agy-ide.cmd', 'agy-ide.bat', 'agy-ide']
    : ['antigravity-ide', 'agy-ide'];
  for (const dir of rawPath.split(delimFor(sep))) {
    const trimmed = dir.trim().replace(/^"|"$/g, '');
    if (!trimmed) continue;
    for (const bin of names) {
      const candidate = join(trimmed, bin);
      try {
        if (existsSync(candidate) && statSync(candidate).isFile()) return true;
      } catch {
        // ignore unreadable PATH entry
      }
    }
  }
  return false;
}

function delimFor(s) {
  return s;
}

export function detectAntigravityIdeExtDir(
  homeDir = homedir(),
  { platform = process.platform, env = process.env } = {},
) {
  const dataDir = join(homeDir, '.antigravity-ide');
  const extDir = join(dataDir, 'extensions');
  if (existsSync(extDir) || existsSync(dataDir)) return extDir;

  const appCandidates = [];
  if (platform === 'win32') {
    const localApp = env?.LOCALAPPDATA || '';
    const appData = env?.APPDATA || '';
    const progFiles = env?.ProgramFiles || '';
    if (localApp) appCandidates.push(join(localApp, 'Programs', 'Antigravity IDE', 'Antigravity IDE.exe'));
    if (progFiles) appCandidates.push(join(progFiles, 'Antigravity IDE', 'Antigravity IDE.exe'));
    if (appData) appCandidates.push(join(appData, 'Antigravity IDE'));
  } else if (platform === 'darwin') {
    appCandidates.push(
      '/Applications/Antigravity IDE.app',
      join(homeDir, 'Applications', 'Antigravity IDE.app'),
      join(homeDir, 'Library', 'Application Support', 'Antigravity IDE'),
    );
  } else {
    appCandidates.push(
      '/usr/bin/antigravity-ide',
      '/usr/local/bin/antigravity-ide',
      join(homeDir, '.local', 'bin', 'antigravity-ide'),
      join(homeDir, '.config', 'Antigravity IDE'),
    );
  }
  if (appCandidates.some((c) => c && existsSync(c))) return extDir;
  if (hasIdeBinaryOnPath(platform, env)) return extDir;
  return null;
}

function validateBundledUiHtmlContent(html, label = 'server/ui.html') {
  if (typeof html !== 'string' || html.trim().length === 0) {
    return { ok: false, error: `Required UI bundle is empty: ${label}` };
  }
  if (!/<!doctype\s+html>/i.test(html)) {
    return { ok: false, error: `Invalid UI bundle (missing <!doctype html>): ${label}` };
  }
  if (!html.includes('Content-Security-Policy')) {
    return { ok: false, error: `Invalid UI bundle (missing Content-Security-Policy meta): ${label}` };
  }
  const closeScriptCount = (html.match(/<\/script>/gi) || []).length;
  if (closeScriptCount !== 1) {
    return {
      ok: false,
      error: `Invalid UI bundle (expected exactly 1 </script> closing tag, found ${closeScriptCount}): ${label}`,
    };
  }
  if (
    html.includes('Context Monitor UI bundle missing') ||
    html.includes('Context Monitor UI could not be loaded')
  ) {
    return { ok: false, error: `UI bundle contains fallback error page instead of built UI: ${label}` };
  }
  return { ok: true };
}

export function prevalidatePluginSourceFiles(srcPluginDir, { requiredFiles = REQUIRED_RUNTIME_FILES } = {}) {
  for (const rel of requiredFiles) {
    const full = join(srcPluginDir, rel);
    let lst;
    try {
      lst = lstatSync(full);
    } catch {
      return {
        ok: false,
        missingOrEmpty: rel,
        error: `Missing required pre-built plugin file: plugin/${rel}`,
      };
    }
    if (!lst.isFile()) {
      return {
        ok: false,
        missingOrEmpty: rel,
        error: `Required plugin file is not a regular file: plugin/${rel}`,
      };
    }
    if (lst.size <= 0) {
      return {
        ok: false,
        missingOrEmpty: rel,
        error: `Required plugin file is empty (0 bytes): plugin/${rel}`,
      };
    }
  }
  try {
    const uiHtml = readFileSync(join(srcPluginDir, 'server', 'ui.html'), 'utf8');
    const uiCheck = validateBundledUiHtmlContent(uiHtml, 'plugin/server/ui.html');
    if (!uiCheck.ok) return uiCheck;
  } catch (err) {
    return { ok: false, error: `Cannot read plugin/server/ui.html: ${err?.message || err}` };
  }
  return { ok: true };
}

export function prevalidateIdeExtensionInstall(repoRoot, ideExtDir, { allowMissingDist = false } = {}) {
  try {
    const ideDir = join(repoRoot, 'ide-extension');
    const pkgPath = join(ideDir, 'package.json');
    const required = allowMissingDist
      ? [pkgPath, join(ideDir, 'media', 'icon.svg')]
      : [
          pkgPath,
          join(ideDir, 'dist', 'extension.cjs'),
          join(ideDir, 'dist', 'ui.html'),
          join(ideDir, 'media', 'icon.svg'),
        ];
    for (const f of required) {
      let lst;
      try {
        lst = lstatSync(f);
      } catch {
        return { ok: false, error: `Missing pre-built IDE extension file: ${f}` };
      }
      if (!lst.isFile() || lst.size <= 0) {
        return { ok: false, error: `Invalid or empty (0 bytes) IDE extension file: ${f}` };
      }
    }
    if (!allowMissingDist) {
      const ideUiRaw = readFileSync(join(ideDir, 'dist', 'ui.html'), 'utf8');
      const ideUiCheck = validateBundledUiHtmlContent(ideUiRaw, 'ide-extension/dist/ui.html');
      if (!ideUiCheck.ok) return ideUiCheck;
      const ideChk = spawnSync(process.execPath, ['--check', join(ideDir, 'dist', 'extension.cjs')], { encoding: 'utf8' });
      if (ideChk.status !== 0) {
        return {
          ok: false,
          error: `IDE extension bundle syntax check failed: ${(ideChk.stderr || ideChk.stdout || '').trim() || `exit=${ideChk.status}`}`,
        };
      }
    }
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    const publisher = String(pkg.publisher || IDE_EXT_PUBLISHER);
    const name = String(pkg.name || IDE_EXT_NAME);
    const extId = `${publisher}.${name}`;
    const folderName = `${extId}-${pkg.version}`;
    const targetFolder = join(ideExtDir, folderName);
    const registryPath = join(ideExtDir, 'extensions.json');

    let extDirStat = null;
    try {
      extDirStat = lstatSync(ideExtDir);
    } catch {
      extDirStat = null;
    }
    if (extDirStat) {
      if (extDirStat.isSymbolicLink() || !extDirStat.isDirectory()) {
        return { ok: false, error: `Refusing non-directory or symlink IDE extensions path: ${ideExtDir}` };
      }
      if (existsSync(targetFolder) && !isMatchingIdeExtensionFolder(targetFolder, publisher, name)) {
        return { ok: false, error: `Refusing to overwrite non-matching folder at ${targetFolder}` };
      }
      if (existsSync(registryPath)) {
        let parsed;
        try {
          parsed = JSON.parse(readFileSync(registryPath, 'utf8'));
        } catch (err) {
          return {
            ok: false,
            error: `Corrupt IDE extensions registry at ${registryPath} (${err?.message || err}). Repair extensions.json or pass --skip-ide and retry.`,
          };
        }
        if (!Array.isArray(parsed)) {
          return {
            ok: false,
            error: `Corrupt IDE extensions registry at ${registryPath} (expected JSON array). Repair extensions.json or pass --skip-ide and retry.`,
          };
        }
      }
    }

    return { ok: true, extId, version: pkg.version, targetFolder, registryPath };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

// Unified pre-swap staging verification shared by install.mjs and scripts/deploy-to-antigravity.mjs (GH-03):
// Verifies required non-empty files, JS syntax, live stdio MCP initialize/tools/list contract for both
// text-only and MCP Apps UI clients, and live resources/list + resources/read parity with staged server/ui.html.
export async function verifyStagedPluginBundle(
  stageDir,
  { expectedVersion = '', requireUninstall = true, timeoutMs = 6000 } = {},
) {
  const required = requireUninstall ? [...REQUIRED_RUNTIME_FILES, 'uninstall.mjs'] : [...REQUIRED_RUNTIME_FILES];
  for (const rel of required) {
    const full = join(stageDir, rel);
    let lst;
    try {
      lst = lstatSync(full);
    } catch {
      return { ok: false, stage: 'files', error: `Missing required staged file: ${rel}` };
    }
    if (!lst.isFile()) {
      return { ok: false, stage: 'files', error: `Staged file is not a regular file: ${rel}` };
    }
    if (lst.size <= 0) {
      return { ok: false, stage: 'files', error: `Staged file is empty (0 bytes): ${rel}` };
    }
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(stageDir, 'plugin.json'), 'utf8'));
  } catch (err) {
    return { ok: false, stage: 'manifest', error: `Invalid staged plugin.json: ${err?.message || err}` };
  }
  if (!manifest || manifest.name !== PLUGIN_ID || typeof manifest.version !== 'string' || !manifest.version.trim()) {
    return { ok: false, stage: 'manifest', error: `Invalid plugin identity in staged plugin.json` };
  }
  const targetVersion = expectedVersion || manifest.version;
  if (manifest.version !== targetVersion) {
    return {
      ok: false,
      stage: 'manifest',
      error: `Staged plugin.json version mismatch: got ${manifest.version}, expected ${targetVersion}`,
    };
  }

  let stagedUiHtml = '';
  try {
    stagedUiHtml = readFileSync(join(stageDir, 'server', 'ui.html'), 'utf8');
  } catch (err) {
    return { ok: false, stage: 'ui', error: `Cannot read staged server/ui.html: ${err?.message || err}` };
  }
  const uiCheck = validateBundledUiHtmlContent(stagedUiHtml, 'staged server/ui.html');
  if (!uiCheck.ok) {
    return { ok: false, stage: 'ui', error: uiCheck.error };
  }

  const syntaxTargets = [
    'lib/i18n.mjs',
    'lib/analyzer.mjs',
    'hooks/track-context.mjs',
    'cli.mjs',
    'server/mcp-server.bundle.mjs',
  ];
  if (requireUninstall) syntaxTargets.push('uninstall.mjs');
  for (const rel of syntaxTargets) {
    const chk = spawnSync(process.execPath, ['--check', join(stageDir, rel)], { encoding: 'utf8' });
    if (chk.status !== 0) {
      return {
        ok: false,
        stage: 'syntax',
        error: `Syntax check failed for staged ${rel}: ${(chk.stderr || chk.stdout || '').trim() || `exit=${chk.status}`}`,
      };
    }
  }

  const tempState = join(tmpdir(), `ctxmon-stage-check-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  mkdirSync(tempState, { recursive: true });
  const childEnv = { ...process.env, CONTEXT_MONITOR_STATE_DIR: tempState };
  delete childEnv.NODE_OPTIONS;
  delete childEnv.ANTIGRAVITY_PLUGIN_DATA;
  delete childEnv.PLUGIN_DATA;
  delete childEnv.CONTEXT_MONITOR_UI_HTML;

  async function runMcpSession(capabilities, expectedTools, { verifyUiResource = false } = {}) {
    const bundlePath = join(stageDir, 'server', 'mcp-server.bundle.mjs');
    const child = spawn(process.execPath, [bundlePath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: childEnv,
    });

    let buf = '';
    let stderr = '';
    let exited = false;
    let exitErr = null;
    const pending = new Map();

    const failAll = (err) => {
      if (!exitErr) exitErr = err;
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(err);
      }
      pending.clear();
    };

    child.on('error', (err) => {
      exited = true;
      failAll(new Error(`MCP server spawn error: ${err?.message || err}. stderr=${stderr}`));
    });
    child.on('exit', (code, signal) => {
      exited = true;
      failAll(new Error(`MCP server exited prematurely (code=${code}, signal=${signal}). stderr=${stderr}`));
    });

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (c) => {
      stderr += c;
    });
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id !== undefined && pending.has(msg.id)) {
            const entry = pending.get(msg.id);
            clearTimeout(entry.timer);
            pending.delete(msg.id);
            entry.resolve(msg);
          }
        } catch {
          // ignore non-json stdout line
        }
      }
    });

    const rpc = (id, method, params = {}) =>
      new Promise((res, rej) => {
        if (exited) {
          rej(exitErr || new Error(`MCP server already exited before ${method}. stderr=${stderr}`));
          return;
        }
        const timer = setTimeout(() => {
          pending.delete(id);
          rej(new Error(`Timeout waiting for ${method}. stderr=${stderr}`));
        }, timeoutMs);
        pending.set(id, { resolve: res, reject: rej, timer });
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      });

    try {
      const init = await rpc(1, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities,
        clientInfo: { name: 'context-monitor-stage-verifier', version: targetVersion },
      });
      if (init?.error) {
        throw new Error(`initialize returned JSON-RPC error: ${JSON.stringify(init.error)}`);
      }
      if (!init?.result?.serverInfo || init.result.serverInfo.version !== targetVersion) {
        throw new Error(
          `Unexpected MCP serverInfo.version: got ${init?.result?.serverInfo?.version}, expected ${targetVersion}`,
        );
      }

      const toolsResp = await rpc(2, 'tools/list');
      if (toolsResp?.error) {
        throw new Error(`tools/list returned JSON-RPC error: ${JSON.stringify(toolsResp.error)}`);
      }
      const actualTools = Array.isArray(toolsResp?.result?.tools)
        ? toolsResp.result.tools.map((tool) => tool?.name).filter(Boolean).sort()
        : null;
      const expectedSorted = [...expectedTools].sort();
      if (!actualTools || JSON.stringify(actualTools) !== JSON.stringify(expectedSorted)) {
        throw new Error(
          `MCP tools/list contract mismatch: got [${(actualTools || []).join(', ')}], expected [${expectedSorted.join(', ')}]`,
        );
      }

      if (verifyUiResource) {
        const resList = await rpc(3, 'resources/list');
        if (resList?.error) {
          throw new Error(`resources/list returned JSON-RPC error: ${JSON.stringify(resList.error)}`);
        }
        const uris = Array.isArray(resList?.result?.resources)
          ? resList.result.resources.map((r) => r?.uri).filter(Boolean)
          : [];
        if (!uris.includes(EXPECTED_UI_RESOURCE_URI)) {
          throw new Error(`Expected UI resource ${EXPECTED_UI_RESOURCE_URI} missing from resources/list: [${uris.join(', ')}]`);
        }

        const resRead = await rpc(4, 'resources/read', { uri: EXPECTED_UI_RESOURCE_URI });
        if (resRead?.error) {
          throw new Error(`resources/read(${EXPECTED_UI_RESOURCE_URI}) returned JSON-RPC error: ${JSON.stringify(resRead.error)}`);
        }
        const contents = resRead?.result?.contents;
        const firstText = Array.isArray(contents) && contents.length > 0 ? contents[0]?.text : '';
        const readUiCheck = validateBundledUiHtmlContent(firstText, `resources/read(${EXPECTED_UI_RESOURCE_URI})`);
        if (!readUiCheck.ok) {
          throw new Error(readUiCheck.error);
        }
        if (firstText !== stagedUiHtml) {
          throw new Error(
            `MCP resources/read(${EXPECTED_UI_RESOURCE_URI}) content (${firstText.length} bytes) does not match staged server/ui.html (${stagedUiHtml.length} bytes)`,
          );
        }
      }
    } finally {
      if (!exited) {
        await new Promise((done) => {
          const t = setTimeout(done, 400);
          child.once('exit', () => {
            clearTimeout(t);
            done();
          });
          try {
            child.kill();
          } catch {
            clearTimeout(t);
            done();
          }
        });
      }
    }
  }

  try {
    await runMcpSession({}, EXPECTED_TEXT_TOOLS, { verifyUiResource: false });
    await runMcpSession(
      { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
      EXPECTED_UI_TOOLS,
      { verifyUiResource: true },
    );
    return {
      ok: true,
      version: targetVersion,
      textToolCount: EXPECTED_TEXT_TOOLS.length,
      uiToolCount: EXPECTED_UI_TOOLS.length,
      uiResourceUri: EXPECTED_UI_RESOURCE_URI,
      uiHtmlBytes: Buffer.byteLength(stagedUiHtml, 'utf8'),
    };
  } catch (err) {
    return {
      ok: false,
      stage: 'mcp',
      error: err?.message || String(err),
    };
  } finally {
    safeRmSync(tempState);
  }
}

function renameWithRetries(src, dst, retries = 5) {
  let lastErr = null;
  for (let i = 0; i < retries; i++) {
    try {
      renameSync(src, dst);
      return { ok: true };
    } catch (err) {
      lastErr = err;
      if (i < retries - 1) sleepSyncMs(40 * (i + 1));
    }
  }
  return {
    ok: false,
    code: lastErr?.code || null,
    error: lastErr?.code ? `${lastErr.code}: ${lastErr.message}` : lastErr?.message || String(lastErr),
  };
}

function copyFileWithRetries(src, dst, retries = 4) {
  let lastErr = null;
  for (let i = 0; i < retries; i++) {
    try {
      copyFileSync(src, dst);
      return;
    } catch (err) {
      lastErr = err;
      if ((err?.code === 'EBUSY' || err?.code === 'EPERM' || err?.code === 'EACCES') && i < retries - 1) {
        sleepSyncMs(35 * (i + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function filesHaveIdenticalBytes(pathA, pathB) {
  try {
    const stA = lstatSync(pathA);
    const stB = lstatSync(pathB);
    if (!stA.isFile() || !stB.isFile() || stA.size !== stB.size) return false;
    return Buffer.compare(readFileSync(pathA), readFileSync(pathB)) === 0;
  } catch {
    return false;
  }
}

function copyTreeManaged(srcDir, dstDir, preserveTopNames = new Set()) {
  mkdirSync(dstDir, { recursive: true });
  for (const name of readdirSync(srcDir)) {
    if (preserveTopNames.has(name)) continue;
    const srcPath = join(srcDir, name);
    const dstPath = join(dstDir, name);
    const st = lstatSync(srcPath);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing to copy symbolic link during backup/sync: ${srcPath}`);
    }
    if (st.isDirectory()) {
      copyTreeManaged(srcPath, dstPath);
    } else if (st.isFile()) {
      copyFileWithRetries(srcPath, dstPath, 4);
    } else {
      throw new Error(`Unsupported filesystem entry during backup/sync: ${srcPath}`);
    }
  }
}

function syncDirInPlace(
  srcDir,
  dstDir,
  preserveTopNames = new Set(),
  { onMutate = null, collectErrors = null, skipIdentical = false } = {},
) {
  const recordOrThrow = (label, err) => {
    const msg = `${label}: ${err?.code ? `${err.code}: ${err.message}` : err?.message || String(err)}`;
    if (Array.isArray(collectErrors)) {
      collectErrors.push(msg);
    } else {
      throw new Error(msg);
    }
  };

  let srcEntries;
  try {
    srcEntries = readdirSync(srcDir).filter((name) => !preserveTopNames.has(name));
  } catch (err) {
    recordOrThrow(`read ${srcDir}`, err);
    return;
  }
  const srcEntrySet = new Set(srcEntries);

  for (const name of srcEntries) {
    const srcPath = join(srcDir, name);
    const dstPath = join(dstDir, name);
    try {
      const srcStat = lstatSync(srcPath);
      if (srcStat.isSymbolicLink()) {
        throw new Error(`Refusing to sync symbolic link ${srcPath}`);
      }
      if (srcStat.isDirectory()) {
        let dstStat = null;
        try {
          dstStat = lstatSync(dstPath);
        } catch {
          dstStat = null;
        }
        if (dstStat && !dstStat.isDirectory()) {
          if (typeof onMutate === 'function') onMutate();
          unlinkSync(dstPath);
          mkdirSync(dstPath, { recursive: true });
        } else if (!dstStat) {
          if (typeof onMutate === 'function') onMutate();
          mkdirSync(dstPath, { recursive: true });
        }
        syncDirInPlace(srcPath, dstPath, new Set(), { onMutate, collectErrors, skipIdentical });
      } else if (srcStat.isFile()) {
        if (skipIdentical && filesHaveIdenticalBytes(srcPath, dstPath)) {
          continue;
        }
        let dstStat = null;
        try {
          dstStat = lstatSync(dstPath);
        } catch {
          dstStat = null;
        }
        if (typeof onMutate === 'function') onMutate();
        if (dstStat) {
          if (dstStat.isDirectory()) {
            rmSync(dstPath, RM_OPTS);
          } else if (dstStat.isSymbolicLink()) {
            unlinkSync(dstPath);
          }
        }
        copyFileWithRetries(srcPath, dstPath, 4);
      } else {
        throw new Error(`Unsupported entry type at ${srcPath}`);
      }
    } catch (err) {
      recordOrThrow(`sync ${dstPath}`, err);
    }
  }

  let dstEntries;
  try {
    dstEntries = readdirSync(dstDir);
  } catch (err) {
    recordOrThrow(`list ${dstDir}`, err);
    return;
  }
  for (const name of dstEntries) {
    if (preserveTopNames.has(name) || srcEntrySet.has(name)) continue;
    const stalePath = join(dstDir, name);
    try {
      const staleStat = lstatSync(stalePath);
      if (typeof onMutate === 'function') onMutate();
      if (staleStat.isDirectory() && !staleStat.isSymbolicLink()) {
        const rmRes = safeRmSync(stalePath);
        if (!rmRes.ok) throw new Error(rmRes.error);
      } else {
        unlinkSync(stalePath);
      }
    } catch (err) {
      recordOrThrow(`prune ${stalePath}`, err);
    }
  }
}

// Create a complete staging directory on the same volume as targetDir so
// syntax checks & MCP smoke tests run BEFORE touching any live installation.
// When targetDir lives inside a watched `plugins/` directory, stage outside `plugins/`
// (in `<grandparent>/.context-monitor-staging/`) so Antigravity's plugin watcher never
// discovers or locks the temporary staging tree as a duplicate live plugin.
export function createStagedPluginDir(
  targetDir,
  {
    srcPluginDir,
    repoRoot,
    rootFiles = [],
    runtimeDirs = [],
    serverFiles = [],
    version = '',
    includeUninstall = true,
  },
) {
  const parentDir = dirname(targetDir);
  mkdirSync(parentDir, { recursive: true });
  const stageBaseDir = resolveStagingScratchDir(parentDir, 'plugins', PLUGIN_STAGING_SCRATCH_NAME);
  const nonce = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const stageDir = join(stageBaseDir, `.cm-stage-${basename(targetDir)}-${nonce}`);
  try {
    mkdirSync(stageDir, { recursive: true });
    if (serverFiles.length > 0) {
      mkdirSync(join(stageDir, 'server'), { recursive: true });
    }
    for (const f of rootFiles) {
      const src = join(srcPluginDir, f);
      if (existsSync(src)) copyFileSync(src, join(stageDir, f));
    }
    for (const legalFile of LEGAL_FILES) {
      const src = existsSync(join(srcPluginDir, legalFile))
        ? join(srcPluginDir, legalFile)
        : join(repoRoot, legalFile);
      if (existsSync(src)) copyFileSync(src, join(stageDir, legalFile));
    }
    for (const d of runtimeDirs) {
      const src = join(srcPluginDir, d);
      if (existsSync(src)) cpSync(src, join(stageDir, d), { recursive: true, force: true });
    }
    for (const sf of serverFiles) {
      const src = join(srcPluginDir, 'server', sf);
      if (existsSync(src)) copyFileSync(src, join(stageDir, 'server', sf));
    }
    if (includeUninstall) {
      const uninstallSrc = join(repoRoot, 'uninstall.mjs');
      if (existsSync(uninstallSrc)) {
        copyFileSync(uninstallSrc, join(stageDir, 'uninstall.mjs'));
      }
    }
    const launcherRes = configureInstalledNodeLaunchers(stageDir, { version });
    return { ok: true, stageDir, launcherRes };
  } catch (err) {
    safeRmSync(stageDir);
    return { ok: false, error: err?.code ? `${err.code}: ${err.message}` : err?.message || String(err) };
  }
}

// Atomically swap a verified stageDir into targetDir while preserving existing state/dirs
// and keeping a full rollback backup until downstream steps (such as IDE install) also succeed.
export function swapStagedPluginDir(
  stageDir,
  targetDir,
  { mode = 'fresh', copyPreserveDirs = ['.state'], movePreserveDirs = [] } = {},
) {
  const parentDir = dirname(targetDir);
  const backupBaseDir = resolveStagingScratchDir(parentDir, 'plugins', PLUGIN_STAGING_SCRATCH_NAME);
  const nonce = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const backupDir = join(backupBaseDir, `.cm-backup-${basename(targetDir)}-${nonce}`);
  const preserveSet = new Set([...copyPreserveDirs, ...movePreserveDirs]);
  let targetExisted = false;
  let targetWasEmpty = false;
  let backupCreated = false;
  let swapped = false;
  let inPlaceMode = false;
  let inPlaceMutated = false;
  const movedNames = [];

  const rollback = () => {
    const rollbackErrors = [];
    try {
      if (inPlaceMode) {
        if (inPlaceMutated && backupCreated && existsSync(backupDir)) {
          syncDirInPlace(backupDir, targetDir, preserveSet, {
            collectErrors: rollbackErrors,
            skipIdentical: true,
          });
          if (rollbackErrors.length === 0) {
            swapped = false;
            inPlaceMutated = false;
          }
        }
        if (existsSync(stageDir)) safeRmSync(stageDir);
        if (rollbackErrors.length === 0 && existsSync(backupDir)) {
          const rmBak = safeRmSync(backupDir);
          if (!rmBak.ok) {
            rollbackErrors.push(`cleanup backup ${backupDir}: ${rmBak.error}`);
          } else {
            backupCreated = false;
          }
        }
      } else {
        if (swapped) {
          for (const name of movedNames) {
            const fromNew = join(targetDir, name);
            const toBak = join(backupDir, name);
            if (backupCreated && existsSync(fromNew) && !existsSync(toBak)) {
              const mvBack = renameWithRetries(fromNew, toBak, 3);
              if (!mvBack.ok) rollbackErrors.push(`restore ${name}: ${mvBack.error}`);
            }
          }
          const rmNew = safeRmSync(targetDir);
          if (!rmNew.ok) rollbackErrors.push(`remove failed target: ${rmNew.error}`);
          swapped = false;
        } else {
          for (const name of movedNames) {
            const fromStage = join(stageDir, name);
            const toBak = join(backupDir, name);
            if (backupCreated && existsSync(fromStage) && !existsSync(toBak)) {
              const mvBack = renameWithRetries(fromStage, toBak, 3);
              if (!mvBack.ok) rollbackErrors.push(`restore ${name}: ${mvBack.error}`);
            }
          }
        }
        if (existsSync(stageDir)) safeRmSync(stageDir);
        if (backupCreated && existsSync(backupDir) && !existsSync(targetDir)) {
          const restoreRes = renameWithRetries(backupDir, targetDir, 5);
          if (!restoreRes.ok) {
            rollbackErrors.push(`restore backup ${backupDir} -> ${targetDir}: ${restoreRes.error}`);
          } else {
            backupCreated = false;
            cleanupEmptyStagingScratch(dirname(backupDir));
          }
        } else if (targetWasEmpty && !existsSync(targetDir)) {
          try {
            mkdirSync(targetDir, { recursive: true });
          } catch (e) {
            rollbackErrors.push(`recreate empty target: ${e?.message || e}`);
          }
        }
      }
    } catch (err) {
      rollbackErrors.push(err?.message || String(err));
    }
    return {
      ok: rollbackErrors.length === 0,
      error: rollbackErrors.length > 0 ? rollbackErrors.join('; ') : null,
      targetDir,
      targetExists: existsSync(targetDir),
      backupDir: existsSync(backupDir) ? backupDir : null,
      stageDir: existsSync(stageDir) ? stageDir : null,
    };
  };

  const cleanupBackup = () => {
    if (backupCreated && existsSync(backupDir)) {
      const rmBak = safeRmSync(backupDir);
      backupCreated = false;
      return rmBak;
    }
    return { ok: true, removed: false };
  };

  try {
    if (existsSync(targetDir)) {
      targetExisted = true;
      if (mode === 'fresh') {
        const entries = readdirSync(targetDir);
        if (entries.length === 0) {
          targetWasEmpty = true;
          rmdirSync(targetDir);
        } else {
          throw new Error(`Target directory ${targetDir} is no longer empty.`);
        }
      } else {
        // Move existing working installation aside atomically BEFORE mutating anything
        const mvToBak = renameWithRetries(targetDir, backupDir, 5);
        if (!mvToBak.ok) {
          // On Windows, a running Antigravity MCP server holds a CWD handle on targetDir
          // (blocking root rename with EBUSY/EPERM) while individual JS/HTML files remain writable.
          // Fall back to a full-backup transactional in-place sync preserving .state/ and node_modules/.
          if (process.platform === 'win32' && (mvToBak.code === 'EBUSY' || mvToBak.code === 'EPERM')) {
            inPlaceMode = true;
            try {
              copyTreeManaged(targetDir, backupDir, preserveSet);
            } catch (bakErr) {
              throw new Error(
                `Could not back up active installation in ${targetDir} (${bakErr?.code ? `${bakErr.code}: ${bakErr.message}` : bakErr?.message || bakErr}) after root rename hit ${mvToBak.code}. Close any process locking files in this folder and retry; existing installation was preserved unchanged.`,
              );
            }
            backupCreated = true;
            syncDirInPlace(stageDir, targetDir, preserveSet, {
              onMutate: () => {
                inPlaceMutated = true;
              },
            });
            swapped = true;
            if (existsSync(stageDir)) safeRmSync(stageDir);
            return {
              ok: true,
              strategy: 'in-place',
              targetExisted,
              backupDir: backupCreated ? backupDir : null,
              rollback,
              cleanupBackup,
            };
          }
          throw new Error(
            `Could not acquire exclusive replacement of ${targetDir} (${mvToBak.error}). Close any process locking files in this folder and retry; existing installation was preserved unchanged.`,
          );
        }
        backupCreated = true;

        // Copy small preserved directories (e.g. legacy .state/) so backupDir retains an intact copy for rollback
        for (const name of copyPreserveDirs) {
          const oldPath = join(backupDir, name);
          const newPath = join(stageDir, name);
          if (existsSync(oldPath)) {
            cpSync(oldPath, newPath, { recursive: true, force: true });
          }
        }
        // Move large preserved directories (e.g. node_modules/ during dev deploy) O(1) and track for rollback
        for (const name of movePreserveDirs) {
          const oldPath = join(backupDir, name);
          const newPath = join(stageDir, name);
          if (existsSync(oldPath) && !existsSync(newPath)) {
            const mvRes = renameWithRetries(oldPath, newPath, 4);
            if (!mvRes.ok) {
              throw new Error(`Could not carry over ${name} into staged install (${mvRes.error}).`);
            }
            movedNames.push(name);
          }
        }
      }
    }

    const mvStage = renameWithRetries(stageDir, targetDir, 5);
    if (!mvStage.ok) {
      throw new Error(`Could not commit staged installation to ${targetDir} (${mvStage.error}).`);
    }
    swapped = true;
    cleanupEmptyStagingScratch(dirname(stageDir));

    return {
      ok: true,
      strategy: 'atomic-rename',
      targetExisted,
      backupDir: backupCreated ? backupDir : null,
      rollback,
      cleanupBackup,
    };
  } catch (err) {
    const rb = rollback();
    const baseErr = err?.code ? `${err.code}: ${err.message}` : err?.message || String(err);
    return {
      ok: false,
      error: rb.ok
        ? baseErr
        : `${baseErr} (rollback failed: ${rb.error}; targetExists=${rb.targetExists}${rb.backupDir ? `; backupPath=${rb.backupDir}` : ''}${rb.stageDir ? `; stagePath=${rb.stageDir}` : ''})`,
      rollback: rb,
    };
  }
}

export function installIdeExtension(
  repoRoot,
  ideExtDir,
  { dryRun = false, _beforeRegistryCommit = null } = {},
) {
  let stagingFolder = null;
  let backupFolder = null;
  let swappedTarget = false;
  let targetFolder = null;

  try {
    const precheck = prevalidateIdeExtensionInstall(repoRoot, ideExtDir);
    if (!precheck.ok) {
      return { ok: false, error: precheck.error };
    }
    const ideDir = join(repoRoot, 'ide-extension');
    const pkgPath = join(ideDir, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    const publisher = String(pkg.publisher || IDE_EXT_PUBLISHER);
    const name = String(pkg.name || IDE_EXT_NAME);
    const extId = precheck.extId;
    const folderName = `${extId}-${pkg.version}`;
    targetFolder = precheck.targetFolder;
    const registryPath = precheck.registryPath;

    if (dryRun) {
      return {
        ok: true,
        dryRun: true,
        extId,
        version: pkg.version,
        targetFolder,
        registryPath,
      };
    }

    mkdirSync(ideExtDir, { recursive: true });
    const ideStageBaseDir = resolveStagingScratchDir(ideExtDir, 'extensions', IDE_STAGING_SCRATCH_NAME);

    // 1. Stage the new version completely into a temporary folder OUTSIDE extensions/ BEFORE touching any old version
    const nonce = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    stagingFolder = join(ideStageBaseDir, `.staging-${folderName}-${nonce}`);
    mkdirSync(join(stagingFolder, 'dist'), { recursive: true });
    mkdirSync(join(stagingFolder, 'media'), { recursive: true });

    copyFileSync(pkgPath, join(stagingFolder, 'package.json'));
    copyFileSync(join(ideDir, 'dist', 'extension.cjs'), join(stagingFolder, 'dist', 'extension.cjs'));
    copyFileSync(join(ideDir, 'dist', 'ui.html'), join(stagingFolder, 'dist', 'ui.html'));
    copyFileSync(join(ideDir, 'media', 'icon.svg'), join(stagingFolder, 'media', 'icon.svg'));
    const ideReadmeSrc = existsSync(join(ideDir, 'README.md'))
      ? join(ideDir, 'README.md')
      : join(repoRoot, 'README.md');
    if (existsSync(ideReadmeSrc)) {
      copyFileSync(ideReadmeSrc, join(stagingFolder, 'README.md'));
    }
    for (const legalFile of LEGAL_FILES) {
      const src = join(repoRoot, legalFile);
      if (existsSync(src)) {
        copyFileSync(src, join(stagingFolder, legalFile));
      }
    }

    // 2. Verify staged payload integrity before switching
    for (const rel of ['package.json', 'dist/extension.cjs', 'dist/ui.html', 'media/icon.svg']) {
      if (!existsSync(join(stagingFolder, rel))) {
        throw new Error(`Staged IDE payload incomplete: missing ${rel}`);
      }
    }
    if (!isMatchingIdeExtensionFolder(stagingFolder, publisher, name)) {
      throw new Error('Staged IDE package.json identity verification failed.');
    }

    // 3. Swap staged folder into targetFolder (keeping backup if same-version reinstall)
    if (existsSync(targetFolder)) {
      if (!isMatchingIdeExtensionFolder(targetFolder, publisher, name)) {
        throw new Error(`Refusing to overwrite non-matching folder at ${targetFolder}`);
      }
      backupFolder = join(ideStageBaseDir, `.backup-${folderName}-${nonce}`);
      const mvBak = renameWithRetries(targetFolder, backupFolder, 5);
      if (!mvBak.ok) {
        throw new Error(`Could not back up existing IDE extension folder ${targetFolder} (${mvBak.error})`);
      }
    }
    const mvNew = renameWithRetries(stagingFolder, targetFolder, 5);
    if (!mvNew.ok) {
      throw new Error(`Could not swap staged IDE extension folder into ${targetFolder} (${mvNew.error})`);
    }
    stagingFolder = null;
    swappedTarget = true;
    cleanupEmptyStagingScratch(ideStageBaseDir);

    // 4. Register in extensions.json under exclusive lock + OCC version check (P2-10)
    const registryLockPath = join(ideExtDir, '.extensions.json.lock');
    const occRes = updateIdeRegistryOcc(
      registryPath,
      registryLockPath,
      (entries) => {
        let existedBefore = false;
        const filtered = [];
        for (const item of entries) {
          const id = String(item?.identifier?.id || '').toLowerCase();
          if (id === extId.toLowerCase()) {
            existedBefore = true;
            continue;
          }
          filtered.push(item);
        }

        filtered.push({
          identifier: { id: extId },
          version: pkg.version,
          location: toVsCodeFileUriJson(targetFolder),
          relativeLocation: folderName,
          metadata: {
            isApplicationScoped: true,
            isMachineScoped: false,
            isBuiltin: false,
            installedTimestamp: Date.now(),
            pinned: false,
            source: 'vsix',
            targetPlatform: 'universal',
            updated: existedBefore,
            private: false,
            isPreReleaseVersion: false,
            hasPreReleaseVersion: false,
          },
        });

        return { changed: true, nextEntries: filtered, meta: { existedBefore } };
      },
      { beforeCommitHook: _beforeRegistryCommit, failOnInvalidJson: true },
    );
    const registryUpdated = Boolean(occRes.updated);
    const existedBefore = Boolean(occRes.meta?.existedBefore);

    // 5. ONLY AFTER successful stage + swap + registration, clean up older verified versions & backup
    const warnings = [];
    if (backupFolder && existsSync(backupFolder)) {
      const rmBak = safeRmSync(backupFolder);
      if (!rmBak.ok) warnings.push(`Could not remove backup folder: ${rmBak.error}`);
      backupFolder = null;
    }

    for (const entry of readdirSync(ideExtDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name === folderName) continue;
      if (entry.name.startsWith('.staging-') || entry.name.startsWith('.backup-')) continue;
      const candDir = join(ideExtDir, entry.name);
      // Exact publisher + name verification inside package.json (NEVER delete sibling -tools extensions!)
      if (!isMatchingIdeExtensionFolder(candDir, publisher, name)) continue;
      const rmRes = safeRmSync(candDir);
      if (!rmRes.ok) {
        warnings.push(`Could not fully remove old folder ${entry.name}: ${rmRes.error}`);
      }
    }

    return {
      ok: true,
      extId,
      version: pkg.version,
      targetFolder,
      registryPath,
      registryUpdated,
      updatedExisting: existedBefore,
      warning: warnings.length > 0 ? warnings.join(' ') : null,
    };
  } catch (err) {
    // Rollback on failure so previous working version remains usable!
    const rollbackErrors = [];
    if (stagingFolder && existsSync(stagingFolder)) {
      const rmStg = safeRmSync(stagingFolder);
      if (!rmStg.ok) rollbackErrors.push(`remove IDE staging ${stagingFolder}: ${rmStg.error}`);
    }
    if (swappedTarget && targetFolder && existsSync(targetFolder)) {
      const rmNew = safeRmSync(targetFolder);
      if (!rmNew.ok) rollbackErrors.push(`remove failed IDE target ${targetFolder}: ${rmNew.error}`);
    }
    if (backupFolder && existsSync(backupFolder) && targetFolder && !existsSync(targetFolder)) {
      const restoreRes = renameWithRetries(backupFolder, targetFolder, 5);
      if (!restoreRes.ok) {
        rollbackErrors.push(`restore IDE backup ${backupFolder} -> ${targetFolder}: ${restoreRes.error}`);
      } else {
        cleanupEmptyStagingScratch(dirname(backupFolder));
        backupFolder = null;
      }
    }
    const remainingBackup = backupFolder && existsSync(backupFolder) ? backupFolder : null;
    const remainingStaging = stagingFolder && existsSync(stagingFolder) ? stagingFolder : null;
    return {
      ok: false,
      error: err?.message || String(err),
      rollbackOk: rollbackErrors.length === 0 && !remainingBackup,
      rollbackError: rollbackErrors.length > 0 ? rollbackErrors.join('; ') : null,
      targetFolder,
      targetExists: Boolean(targetFolder && existsSync(targetFolder)),
      backupPath: remainingBackup,
      stagingPath: remainingStaging,
    };
  }
}

export function uninstallIdeExtension(
  ideExtDir,
  { dryRun = false, _beforeRegistryCommit = null } = {},
) {
  try {
    if (!ideExtDir || !existsSync(ideExtDir)) {
      return { ok: true, removedFolders: 0, remainingFolders: [], registryUpdated: false };
    }

    const matchingDirs = [];
    for (const entry of readdirSync(ideExtDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const cand = join(ideExtDir, entry.name);
      if (isMatchingIdeExtensionFolder(cand, IDE_EXT_PUBLISHER, IDE_EXT_NAME)) {
        matchingDirs.push(cand);
      }
    }

    const registryPath = join(ideExtDir, 'extensions.json');
    if (dryRun) {
      return { ok: true, dryRun: true, removedFolders: matchingDirs.length, matchingDirs, registryPath };
    }

    let removedFolders = 0;
    const remainingFolders = [];
    const warnings = [];
    for (const dir of matchingDirs) {
      const rmRes = safeRmSync(dir);
      if (rmRes.ok) {
        removedFolders += 1;
      } else {
        remainingFolders.push(dir);
        warnings.push(`Could not remove ${dir}: ${rmRes.error}`);
      }
    }

    let registryUpdated = false;
    if (existsSync(registryPath) && remainingFolders.length === 0) {
      const registryLockPath = join(ideExtDir, '.extensions.json.lock');
      const occRes = updateIdeRegistryOcc(
        registryPath,
        registryLockPath,
        (entries) => {
          const filtered = entries.filter(
            (item) => String(item?.identifier?.id || '').toLowerCase() !== IDE_EXT_ID.toLowerCase(),
          );
          return { changed: filtered.length !== entries.length, nextEntries: filtered };
        },
        { beforeCommitHook: _beforeRegistryCommit, failOnInvalidJson: false },
      );
      registryUpdated = Boolean(occRes.updated);
    }

    return {
      ok: remainingFolders.length === 0,
      removedFolders,
      remainingFolders,
      registryUpdated,
      warning: warnings.length > 0 ? warnings.join(' ') : null,
      error: remainingFolders.length > 0 ? warnings.join(' ') : null,
    };
  } catch (err) {
    return {
      ok: false,
      removedFolders: 0,
      remainingFolders: [],
      registryUpdated: false,
      error: err?.message || String(err),
    };
  }
}
