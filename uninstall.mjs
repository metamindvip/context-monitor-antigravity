#!/usr/bin/env node
// Clean self-contained cross-platform uninstaller for Context Monitor (Windows, macOS, Linux).
// Works both from a repo checkout and directly from an installed copy (auto-detects its own install dir).
// Usage: node uninstall.mjs [--target <path>] [--ide-ext-dir <path>] [--skip-ide] [--remove-data] [--keep-prefs] [--dry-run]

import { createHash } from 'node:crypto';
import {
  closeSync,
  copyFileSync,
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
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN_ID = 'context-monitor';
const INSTALL_MANIFEST_FILE = '.install-manifest.json';
const LEGACY_STATE_DIR_NAME = '.state';
const RESERVED_OWNERSHIP_FILES = new Set(['plugin.json', INSTALL_MANIFEST_FILE, 'uninstall.mjs']);
const KNOWN_STATE_ENTRIES = new Set(['prefs.json', 'active.json', 'sessions.json', 'guard-history.json', 'conv', '.locks']);
const IDE_EXT_PUBLISHER = 'context-monitor';
const IDE_EXT_NAME = 'antigravity-context-monitor';
const IDE_EXT_ID = `${IDE_EXT_PUBLISHER}.${IDE_EXT_NAME}`;
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 150 };
const __scriptDir = dirname(fileURLToPath(import.meta.url));

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function sha256File(filePath) {
  return sha256Buffer(readFileSync(filePath));
}

function isSameOrNestedPath(aPath, bPath) {
  const a = normPathCmp(aPath);
  const b = normPathCmp(bPath);
  if (a === b) return true;
  const aPrefix = a === '/' ? '/' : `${a}/`;
  const bPrefix = b === '/' ? '/' : `${b}/`;
  return a.startsWith(bPrefix) || b.startsWith(aPrefix);
}

function sleepSyncMs(ms) {
  try {
    const sab = new SharedArrayBuffer(4);
    Atomics.wait(new Int32Array(sab), 0, 0, ms);
  } catch {
    // ignore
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

function resolveCanonicalPath(targetPath) {
  const abs = resolve(targetPath);
  const direct = tryRealpath(abs);
  if (direct) return direct;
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
  if (dirname(abs) === abs || dirname(canon) === canon) return true;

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
      join(h, '.gemini', 'antigravity'),
      join(h, '.gemini', 'antigravity', 'plugin_data'),
      join(h, '.antigravity-ide'),
      join(h, '.antigravity-ide', 'extensions'),
    ];
    for (const c of candidates) {
      forbiddenNorms.add(normPathCmp(c));
      const rc = tryRealpath(c);
      if (rc) forbiddenNorms.add(normPathCmp(rc));
    }
  }
  const sysTmp = tmpdir();
  if (sysTmp) {
    forbiddenNorms.add(normPathCmp(sysTmp));
    const rTmp = tryRealpath(sysTmp);
    if (rTmp) forbiddenNorms.add(normPathCmp(rTmp));
  }
  for (const tn of targetNorms) {
    if (forbiddenNorms.has(tn)) return true;
  }
  return false;
}

function readOwnedPluginManifest(dirPath) {
  try {
    const p = join(dirPath, 'plugin.json');
    const lst = lstatSync(p);
    if (!lst.isFile()) return null;
    const raw = JSON.parse(readFileSync(p, 'utf8'));
    return raw && typeof raw === 'object' && raw.name === PLUGIN_ID ? raw : null;
  } catch {
    return null;
  }
}

function readInstallManifestOwned(dirPath) {
  try {
    const p = join(dirPath, INSTALL_MANIFEST_FILE);
    const lst = lstatSync(p);
    if (!lst.isFile()) return null;
    const raw = JSON.parse(readFileSync(p, 'utf8'));
    return raw && typeof raw === 'object' && raw.pluginId === PLUGIN_ID ? raw : null;
  } catch {
    return null;
  }
}

function isSourceCheckoutPluginDir(dirPath) {
  try {
    const abs = resolve(dirPath);
    const parent = dirname(abs);
    if (parent !== abs) {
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
    const hasDevSources =
      existsSync(join(abs, 'ui-src', 'app.ts')) && existsSync(join(abs, 'scripts', 'build-ui.mjs'));
    const hasInstallMarkers =
      Boolean(readInstallManifestOwned(abs)) || existsSync(join(abs, 'uninstall.mjs'));
    return hasDevSources && !hasInstallMarkers;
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

function isDefaultIdeExtDirPath(ideDir, homeDir = homedir()) {
  if (!ideDir) return false;
  const canon = resolveCanonicalPath(ideDir);
  const normTargets = new Set([normPathCmp(ideDir), normPathCmp(canon)]);
  const candidates = [join(homeDir, '.antigravity-ide', 'extensions')];
  const realHome = tryRealpath(homeDir);
  if (realHome) candidates.push(join(realHome, '.antigravity-ide', 'extensions'));
  for (const c of candidates) {
    if (normTargets.has(normPathCmp(c))) return true;
    const rc = tryRealpath(c);
    if (rc && normTargets.has(normPathCmp(rc))) return true;
  }
  return false;
}

function normalizeValidEnvDir(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('${')) return '';
  return resolve(trimmed);
}

// Mirrors plugin/lib/analyzer.mjs runtime state precedence exactly:
// 1) CONTEXT_MONITOR_STATE_DIR  2) PLUGIN_DATA / ANTIGRAVITY_PLUGIN_DATA  3) ~/.gemini/config/context-monitor-state
function resolveRuntimeStateDir(homeDir = homedir(), env = process.env) {
  const sharedStateDir = join(homeDir, '.gemini', 'config', 'context-monitor-state');
  const defaultPluginDataDir = join(homeDir, '.gemini', 'antigravity', 'plugin_data', PLUGIN_ID);
  const envOverride = normalizeValidEnvDir(env.CONTEXT_MONITOR_STATE_DIR);
  if (envOverride) {
    return { stateDir: envOverride, source: 'env_override', sharedStateDir, defaultPluginDataDir };
  }
  const hostPluginData = normalizeValidEnvDir(env.PLUGIN_DATA || env.ANTIGRAVITY_PLUGIN_DATA);
  if (hostPluginData) {
    return { stateDir: hostPluginData, source: 'plugin_data', sharedStateDir, defaultPluginDataDir };
  }
  return { stateDir: sharedStateDir, source: 'shared_config', sharedStateDir, defaultPluginDataDir };
}

function isKnownDefaultStatePath(realDir, homeDir = homedir()) {
  const normDir = normPathCmp(realDir);
  const homes = [homeDir];
  const realHome = tryRealpath(homeDir);
  if (realHome && normPathCmp(realHome) !== normPathCmp(homeDir)) homes.push(realHome);
  for (const h of homes) {
    for (const cand of [
      join(h, '.gemini', 'config', 'context-monitor-state'),
      join(h, '.gemini', 'antigravity', 'plugin_data', PLUGIN_ID),
    ]) {
      if (normPathCmp(cand) === normDir) return true;
      const rc = tryRealpath(cand);
      if (rc && normPathCmp(rc) === normDir) return true;
    }
  }
  return false;
}

function getProfileStatePaths(homeDir = homedir(), env = process.env) {
  const results = [];
  const seen = new Set();
  const addPath = (p) => {
    if (!p) return;
    for (const variant of [resolve(p), resolveCanonicalPath(p)]) {
      const n = normPathCmp(variant);
      if (!seen.has(n)) {
        seen.add(n);
        results.push(variant);
      }
    }
  };
  const homes = [homeDir];
  const realHome = tryRealpath(homeDir);
  if (realHome && normPathCmp(realHome) !== normPathCmp(homeDir)) homes.push(realHome);
  for (const h of homes) {
    addPath(join(h, '.gemini', 'config', 'context-monitor-state'));
    addPath(join(h, '.gemini', 'antigravity', 'plugin_data', PLUGIN_ID));
  }
  const envPluginData = normalizeValidEnvDir(env?.PLUGIN_DATA);
  const envAgyPluginData = normalizeValidEnvDir(env?.ANTIGRAVITY_PLUGIN_DATA);
  if (envPluginData) addPath(envPluginData);
  if (envAgyPluginData) addPath(envAgyPluginData);
  return results;
}

function isProfileSharedOrHostStatePath(candidatePath, homeDir = homedir(), env = process.env) {
  if (!candidatePath || typeof candidatePath !== 'string' || !candidatePath.trim()) return false;
  const variants = [resolve(candidatePath), resolveCanonicalPath(candidatePath)];
  const profilePaths = getProfileStatePaths(homeDir, env);
  for (const v of variants) {
    for (const p of profilePaths) {
      if (isSameOrNestedPath(v, p)) return true;
    }
  }
  return false;
}

function findOtherExistingProfileMirrors(removedStateDir, homeDir = homedir(), env = process.env) {
  const removedCanon = resolveCanonicalPath(removedStateDir);
  const candidates = [
    join(homeDir, '.gemini', 'config', 'context-monitor-state'),
    join(homeDir, '.gemini', 'antigravity', 'plugin_data', PLUGIN_ID),
  ];
  const envPluginData = normalizeValidEnvDir(env?.PLUGIN_DATA);
  const envAgyPluginData = normalizeValidEnvDir(env?.ANTIGRAVITY_PLUGIN_DATA);
  if (envPluginData) candidates.push(envPluginData);
  if (envAgyPluginData) candidates.push(envAgyPluginData);

  const others = [];
  const seen = new Set();
  for (const cand of candidates) {
    const canon = resolveCanonicalPath(cand);
    if (isSameOrNestedPath(canon, removedCanon)) continue;
    const norm = normPathCmp(canon);
    if (seen.has(norm)) continue;
    seen.add(norm);
    try {
      const lst = lstatSync(cand);
      if (lst.isDirectory() && !lst.isSymbolicLink()) {
        others.push(canon);
      }
    } catch {
      // ignore missing mirror
    }
  }
  return others;
}

function hasSymlinkInPathFromBase(baseDir, targetPath) {
  const absBase = resolve(baseDir);
  const absTarget = resolve(targetPath);
  const rel = absTarget.slice(absBase.length).replace(/^[\\/]+/, '');
  const parts = rel ? rel.split(/[\\/]+/).filter(Boolean) : [];
  let cur = absBase;
  try {
    const baseLst = lstatSync(cur);
    if (baseLst.isSymbolicLink()) return cur;
  } catch {
    // base does not exist yet
  }
  for (const part of parts) {
    cur = join(cur, part);
    try {
      const st = lstatSync(cur);
      if (st.isSymbolicLink()) return cur;
    } catch {
      break;
    }
  }
  return null;
}

function collectLegacyStateFiles(legacyStateDir) {
  let rootLst;
  try {
    rootLst = lstatSync(legacyStateDir);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { ok: true, exists: false, files: [] };
    }
    return { ok: false, exists: true, files: [], error: `Cannot inspect legacy .state directory ${legacyStateDir}: ${err?.message || err}` };
  }
  if (rootLst.isSymbolicLink()) {
    return { ok: false, exists: true, files: [], error: `Refusing symlink legacy .state path: ${legacyStateDir}` };
  }
  if (!rootLst.isDirectory()) {
    return { ok: false, exists: true, files: [], error: `Refusing non-directory legacy .state path: ${legacyStateDir}` };
  }

  const files = [];
  const walk = (curDir, relPrefix) => {
    let entries;
    try {
      entries = readdirSync(curDir);
    } catch (err) {
      return `Cannot read legacy .state directory ${curDir}: ${err?.message || err}`;
    }
    entries.sort();
    for (const name of entries) {
      if (relPrefix === '' && name === '.locks') continue;
      if (/\.(tmp|lock)$/i.test(name)) continue;
      const full = join(curDir, name);
      const relPath = relPrefix ? `${relPrefix}/${name}` : name;
      let lst;
      try {
        lst = lstatSync(full);
      } catch (err) {
        return `Cannot inspect legacy state entry ${full}: ${err?.message || err}`;
      }
      if (lst.isSymbolicLink()) {
        return `Refusing symlink inside legacy .state directory: ${full}`;
      }
      if (lst.isDirectory()) {
        const subErr = walk(full, relPath);
        if (subErr) return subErr;
      } else if (lst.isFile()) {
        try {
          const buf = readFileSync(full);
          files.push({
            relPath,
            srcPath: full,
            sha256: sha256Buffer(buf),
            size: buf.length,
          });
        } catch (err) {
          return `Cannot read legacy state file ${full}: ${err?.code ? `${err.code}: ${err.message}` : err?.message || err}`;
        }
      } else {
        return `Refusing unsupported file type inside legacy .state directory: ${full}`;
      }
    }
    return null;
  };

  const walkErr = walk(legacyStateDir, '');
  if (walkErr) {
    return { ok: false, exists: true, files: [], error: walkErr };
  }
  return { ok: true, exists: true, files };
}

function planLegacyStateMigration(targetDir, destStateDir, { homeDir = homedir() } = {}) {
  const legacyStateDir = join(targetDir, LEGACY_STATE_DIR_NAME);
  const collected = collectLegacyStateFiles(legacyStateDir);
  if (!collected.ok) {
    return {
      ok: false,
      needed: true,
      hasConflicts: false,
      legacyStateDir,
      destStateDir,
      toCopy: [],
      identical: [],
      conflicts: [],
      error: collected.error,
    };
  }
  if (!collected.exists || collected.files.length === 0) {
    return {
      ok: true,
      needed: false,
      hasConflicts: false,
      legacyStateDir,
      destStateDir,
      toCopy: [],
      identical: [],
      conflicts: [],
    };
  }

  const absDest = resolve(destStateDir);
  const canonDest = resolveCanonicalPath(absDest);
  if (isProtectedBasePath(absDest, homeDir) || isProtectedBasePath(canonDest, homeDir)) {
    return {
      ok: false,
      needed: true,
      hasConflicts: false,
      legacyStateDir,
      destStateDir: absDest,
      toCopy: [],
      identical: [],
      conflicts: [],
      error: `Refusing to preserve legacy .state/ into protected directory: ${absDest}`,
    };
  }
  if (isSameOrNestedPath(canonDest, resolveCanonicalPath(targetDir))) {
    return {
      ok: false,
      needed: true,
      hasConflicts: false,
      legacyStateDir,
      destStateDir: canonDest,
      toCopy: [],
      identical: [],
      conflicts: [],
      error: `Cannot preserve legacy .state/ inside target directory being removed (${canonDest}).`,
    };
  }
  try {
    const dstLst = lstatSync(absDest);
    if (dstLst.isSymbolicLink() || !dstLst.isDirectory()) {
      return {
        ok: false,
        needed: true,
        hasConflicts: false,
        legacyStateDir,
        destStateDir: absDest,
        toCopy: [],
        identical: [],
        conflicts: [],
        error: `Refusing non-directory or symlink destination for legacy .state/ preservation: ${absDest}`,
      };
    }
  } catch (err) {
    if (!err || err.code !== 'ENOENT') {
      return {
        ok: false,
        needed: true,
        hasConflicts: false,
        legacyStateDir,
        destStateDir: absDest,
        toCopy: [],
        identical: [],
        conflicts: [],
        error: `Cannot inspect destination state directory ${absDest}: ${err?.message || err}`,
      };
    }
  }

  const toCopy = [];
  const identical = [];
  const conflicts = [];
  for (const item of collected.files) {
    const destPath = join(canonDest, ...item.relPath.split('/'));
    const symInPath = hasSymlinkInPathFromBase(canonDest, destPath);
    if (symInPath) {
      return {
        ok: false,
        needed: true,
        hasConflicts: false,
        legacyStateDir,
        destStateDir: canonDest,
        toCopy,
        identical,
        conflicts,
        error: `Refusing symlink along legacy state preservation path: ${symInPath}`,
      };
    }
    let dstEntry = null;
    try {
      dstEntry = lstatSync(destPath);
    } catch (err) {
      if (!err || err.code !== 'ENOENT') {
        return {
          ok: false,
          needed: true,
          hasConflicts: false,
          legacyStateDir,
          destStateDir: canonDest,
          toCopy,
          identical,
          conflicts,
          error: `Cannot inspect destination state file ${destPath}: ${err?.message || err}`,
        };
      }
    }
    if (!dstEntry) {
      toCopy.push({ ...item, destPath });
    } else if (!dstEntry.isFile()) {
      conflicts.push({ ...item, destPath, destSha: null, reason: 'existing non-file entry at destination' });
    } else {
      let destSha;
      try {
        destSha = sha256File(destPath);
      } catch (err) {
        return {
          ok: false,
          needed: true,
          hasConflicts: false,
          legacyStateDir,
          destStateDir: canonDest,
          toCopy,
          identical,
          conflicts,
          error: `Cannot read existing destination state file ${destPath}: ${err?.message || err}`,
        };
      }
      if (destSha === item.sha256) {
        identical.push({ ...item, destPath });
      } else {
        conflicts.push({ ...item, destPath, destSha, reason: 'destination file differs from legacy .state/ file' });
      }
    }
  }

  if (conflicts.length > 0) {
    const conflictSummary = conflicts
      .map((c) => `${c.relPath} (legacy=${c.srcPath} vs destination=${c.destPath})`)
      .join('; ');
    return {
      ok: false,
      needed: true,
      hasConflicts: true,
      legacyStateDir,
      destStateDir: canonDest,
      toCopy,
      identical,
      conflicts,
      error:
        `Legacy .state/ preservation conflict detected for ${conflicts.length} file(s): ${conflictSummary}. ` +
        'Uninstall aborted before removing any plugin code or legacy data so neither copy is overwritten or lost. ' +
        'Compare/merge the conflicting files and retry, or pass --remove-data (optionally with --keep-prefs) if you intentionally want to discard legacy .state/ data.',
    };
  }

  return {
    ok: true,
    needed: true,
    hasConflicts: false,
    legacyStateDir,
    destStateDir: canonDest,
    toCopy,
    identical,
    conflicts: [],
  };
}

function executeLegacyStateMigration(plan) {
  const copiedFiles = [];
  if (!plan || !plan.needed) return { ok: true, copiedFiles };

  for (const item of plan.toCopy) {
    let tmpPath = null;
    let committed = false;
    try {
      mkdirSync(dirname(item.destPath), { recursive: true });
      if (existsSync(item.destPath)) {
        const existingSha = sha256File(item.destPath);
        if (existingSha !== item.sha256) {
          throw new Error(`Destination file appeared concurrently with different content: ${item.destPath}`);
        }
        continue;
      }
      const srcBuf = readFileSync(item.srcPath);
      if (sha256Buffer(srcBuf) !== item.sha256) {
        throw new Error(`Source file changed during migration: ${item.srcPath}`);
      }
      tmpPath = `${item.destPath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
      writeFileSync(tmpPath, srcBuf);
      let lastErr = null;
      for (let i = 0; i < 5; i++) {
        try {
          renameSync(tmpPath, item.destPath);
          lastErr = null;
          committed = true;
          break;
        } catch (err) {
          lastErr = err;
          if (i < 4) sleepSyncMs(40 * (i + 1));
        }
      }
      if (lastErr) throw lastErr;
      const verifiedSha = sha256File(item.destPath);
      if (verifiedSha !== item.sha256) {
        throw new Error(`SHA-256 read-back mismatch at destination ${item.destPath}`);
      }
      copiedFiles.push(item.destPath);
    } catch (err) {
      if (!committed && tmpPath && existsSync(tmpPath)) {
        try {
          unlinkSync(tmpPath);
        } catch {
          // ignore
        }
      }
      return {
        ok: false,
        copiedFiles,
        failedFile: item.relPath,
        error: `Failed to preserve legacy state file ${item.relPath} (${item.srcPath} -> ${item.destPath}): ${err?.code ? `${err.code}: ${err.message}` : err?.message || err}`,
      };
    }
  }

  // Final full verification pass before any deletion of source .state/ is allowed
  for (const item of [...plan.toCopy, ...plan.identical]) {
    try {
      if (!existsSync(item.destPath)) {
        return {
          ok: false,
          copiedFiles,
          failedFile: item.relPath,
          error: `Post-copy verification failed: preserved file missing at ${item.destPath}`,
        };
      }
      const verifiedSha = sha256File(item.destPath);
      if (verifiedSha !== item.sha256) {
        return {
          ok: false,
          copiedFiles,
          failedFile: item.relPath,
          error: `Post-copy verification failed: SHA-256 mismatch at ${item.destPath}`,
        };
      }
    } catch (err) {
      return {
        ok: false,
        copiedFiles,
        failedFile: item.relPath,
        error: `Post-copy verification failed for ${item.destPath}: ${err?.message || err}`,
      };
    }
  }

  return { ok: true, copiedFiles };
}

function verifyOwnedStateDirForRemoval(stateDir, { homeDir = homedir(), source = 'shared_config' } = {}) {
  if (!stateDir || typeof stateDir !== 'string' || !stateDir.trim()) {
    return { ok: false, exists: false, error: 'State directory path is empty.' };
  }
  const absState = resolve(stateDir);
  const canonState = resolveCanonicalPath(absState);
  if (isProtectedBasePath(absState, homeDir) || isProtectedBasePath(canonState, homeDir)) {
    return { ok: false, exists: true, error: `Refusing to remove protected base directory as state: ${absState}` };
  }
  let lst = null;
  try {
    lst = lstatSync(absState);
  } catch {
    return { ok: true, exists: false, stateDir: canonState };
  }
  if (lst.isSymbolicLink()) {
    return { ok: false, exists: true, error: `Refusing to remove symlink state path: ${absState}` };
  }
  if (!lst.isDirectory()) {
    return { ok: false, exists: true, error: `Refusing to remove non-directory state path: ${absState}` };
  }
  let realState;
  try {
    realState = realpathSync(absState);
  } catch (err) {
    return {
      ok: false,
      exists: true,
      error: `Cannot resolve real path for state directory ${absState}: ${err?.message || err}`,
    };
  }
  if (isProtectedBasePath(realState, homeDir)) {
    return { ok: false, exists: true, error: `Refusing to remove protected base directory as state: ${realState}` };
  }
  if (existsSync(join(realState, 'plugin.json')) || existsSync(join(realState, 'install.mjs'))) {
    return {
      ok: false,
      exists: true,
      error: `Refusing to remove ${realState} as state: directory contains plugin/installer files.`,
    };
  }
  if (source !== 'shared_config' && !isKnownDefaultStatePath(realState, homeDir)) {
    let entries = [];
    try {
      entries = readdirSync(realState);
    } catch (err) {
      return { ok: false, exists: true, error: `Cannot inspect state directory ${realState}: ${err?.message || err}` };
    }
    const unexpected = entries.filter((name) => !KNOWN_STATE_ENTRIES.has(name) && !/\.(tmp|lock)$/i.test(name));
    if (unexpected.length > 0) {
      return {
        ok: false,
        exists: true,
        error:
          `Refusing to delete custom state directory ${realState}: contains non-Context-Monitor entries (${unexpected.slice(0, 5).join(', ')}). ` +
          'Remove those files manually or point CONTEXT_MONITOR_STATE_DIR to a dedicated Context Monitor state directory.',
      };
    }
  }
  return { ok: true, exists: true, stateDir: realState };
}

function verifyPluginOwnedDir(targetDir, homeDir = homedir()) {
  const absTarget = resolve(targetDir);
  const canonTarget = resolveCanonicalPath(absTarget);
  if (isProtectedBasePath(absTarget, homeDir) || isProtectedBasePath(canonTarget, homeDir)) {
    return { ok: false, exists: true, error: `Refusing to remove protected base directory: ${absTarget}` };
  }
  let lst = null;
  try {
    lst = lstatSync(absTarget);
  } catch {
    return { ok: true, exists: false, targetDir: canonTarget };
  }
  if (lst.isSymbolicLink()) {
    return { ok: false, exists: true, error: `Refusing to remove symlink path: ${absTarget}` };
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
  if (isSourceCheckoutPluginDir(realTarget)) {
    return {
      ok: false,
      exists: true,
      error: `Refusing to remove source repository checkout directory (${realTarget}): this is a development source tree, not an installed Context Monitor plugin.`,
    };
  }
  const owned = readOwnedPluginManifest(realTarget);
  if (!owned) {
    return {
      ok: false,
      exists: true,
      error: `Refusing to remove ${realTarget}: directory does not contain a valid Context Monitor plugin.json (name="${PLUGIN_ID}").`,
    };
  }
  const installManifest = readInstallManifestOwned(realTarget);
  const isLegacyDefault = isDefaultPluginInstallPath(realTarget, homeDir);
  const hasSelfUninstaller =
    existsSync(join(realTarget, 'uninstall.mjs')) && !existsSync(join(realTarget, 'install.mjs'));
  const hasLegacyState = existsSync(join(realTarget, '.state'));
  if (!installManifest && !isLegacyDefault && !hasSelfUninstaller && !hasLegacyState) {
    return {
      ok: false,
      exists: true,
      error:
        `Refusing to remove ${realTarget}: directory contains product manifest plugin.json but lacks installation ownership proof (${INSTALL_MANIFEST_FILE}). ` +
        'Staging/unpack directories are not treated as installed Context Monitor targets.',
    };
  }
  return {
    ok: true,
    exists: true,
    targetDir: realTarget,
    version: owned.version || 'unknown',
    ownership: installManifest ? 'install-manifest' : 'legacy-install',
  };
}

function removeEntryBottomUp(entryPath, errors) {
  let lst;
  try {
    lst = lstatSync(entryPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    errors.push(`${entryPath}: ${err?.code || err?.message || err}`);
    return;
  }
  if (lst.isSymbolicLink() || !lst.isDirectory()) {
    let lastErr = null;
    for (let i = 0; i < 4; i++) {
      try {
        unlinkSync(entryPath);
        lastErr = null;
        break;
      } catch (err) {
        if (err && err.code === 'ENOENT') {
          lastErr = null;
          break;
        }
        lastErr = err;
        if (i < 3) sleepSyncMs(60 * (i + 1));
      }
    }
    if (lastErr) {
      errors.push(`${entryPath}: ${lastErr?.code ? `${lastErr.code}: ${lastErr.message}` : lastErr?.message || lastErr}`);
    }
    return;
  }

  let children = [];
  try {
    children = readdirSync(entryPath);
  } catch (err) {
    errors.push(`${entryPath}: ${err?.code ? `${err.code}: ${err.message}` : err?.message || err}`);
    return;
  }
  const prevErrCount = errors.length;
  for (const name of children) {
    removeEntryBottomUp(join(entryPath, name), errors);
  }
  if (errors.length === prevErrCount) {
    let lastErr = null;
    for (let i = 0; i < 4; i++) {
      try {
        rmdirSync(entryPath);
        lastErr = null;
        break;
      } catch (err) {
        if (err && err.code === 'ENOENT') {
          lastErr = null;
          break;
        }
        lastErr = err;
        if (i < 3) sleepSyncMs(60 * (i + 1));
      }
    }
    if (lastErr) {
      errors.push(`${entryPath}: ${lastErr?.code ? `${lastErr.code}: ${lastErr.message}` : lastErr?.message || lastErr}`);
    }
  }
}

// Lock-resilient uninstall (P1-08 / GH-01):
// 1) Remove all non-reserved, non-state code entries first while preserving plugin.json, .install-manifest.json,
//    uninstall.mjs, and .state/ if any locked code file blocks deletion so retry after unlock still passes ownership verification.
// 2) Only once code entries are removed, remove .state/ (which was already SHA-256 verified at destination on default uninstall).
// 3) Only once zero other entries remain, move CWD out and atomically rename the directory to a sibling
//    temp path before deleting the reserved ownership files (catches directory-level CWD locks too).
function removeOwnedPluginDirSafe(targetDir) {
  let entries;
  try {
    entries = readdirSync(targetDir);
  } catch (err) {
    if (err && err.code === 'ENOENT') return { ok: true, removed: false };
    return { ok: false, removed: false, error: err?.code ? `${err.code}: ${err.message}` : err?.message || String(err) };
  }

  const errors = [];
  let hasLegacyStateEntry = false;
  for (const name of entries) {
    if (RESERVED_OWNERSHIP_FILES.has(name)) continue;
    if (name === LEGACY_STATE_DIR_NAME) {
      hasLegacyStateEntry = true;
      continue;
    }
    removeEntryBottomUp(join(targetDir, name), errors);
  }

  if (errors.length > 0) {
    return {
      ok: false,
      removed: false,
      error: `Locked or non-removable entries prevented full removal (ownership manifests${hasLegacyStateEntry ? ' and .state/' : ''} preserved for retry): ${errors.join('; ')}`,
    };
  }

  if (hasLegacyStateEntry) {
    removeEntryBottomUp(join(targetDir, LEGACY_STATE_DIR_NAME), errors);
    if (errors.length > 0) {
      return {
        ok: false,
        removed: false,
        error: `Locked or non-removable legacy .state/ entries prevented full removal (ownership manifests preserved for retry): ${errors.join('; ')}`,
      };
    }
  }

  // Move CWD out of targetDir before renaming/removing it to avoid self-EBUSY on Windows
  try {
    const cwdNorm = normPathCmp(process.cwd());
    const targetNorm = normPathCmp(targetDir);
    if (cwdNorm === targetNorm || cwdNorm.startsWith(`${targetNorm}/`)) {
      process.chdir(homedir());
    }
  } catch {
    // ignore chdir failure
  }

  const parentDir = dirname(targetDir);
  const removingDir = join(
    parentDir,
    `.cm-removing-${basename(targetDir)}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  );
  let renamed = false;
  let renameErr = null;
  for (let i = 0; i < 4; i++) {
    try {
      renameSync(targetDir, removingDir);
      renamed = true;
      renameErr = null;
      break;
    } catch (err) {
      renameErr = err;
      if (i < 3) sleepSyncMs(60 * (i + 1));
    }
  }

  if (!renamed) {
    return {
      ok: false,
      removed: false,
      error:
        `Could not acquire exclusive directory move for ${targetDir} ` +
        `(${renameErr?.code ? `${renameErr.code}: ${renameErr.message}` : renameErr?.message || renameErr}); ` +
        'ownership manifests preserved for retry.',
    };
  }

  const rmRes = safeRmSync(removingDir);
  if (!rmRes.ok) {
    // Restore original directory name if removing the staged dir failed
    try {
      if (existsSync(removingDir) && !existsSync(targetDir)) {
        renameSync(removingDir, targetDir);
      }
    } catch {
      // ignore
    }
    return rmRes;
  }
  return { ok: true, removed: true };
}

function safeRmSync(targetPath) {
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
    return { ok: true, removed: true };
  } catch (err) {
    return {
      ok: false,
      removed: false,
      error: err?.code ? `${err.code}: ${err.message}` : err?.message || String(err),
    };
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

function updateIdeRegistryOcc(registryPath, lockPath, transformFn, { maxAttempts = 5 } = {}) {
  return withFileLock(lockPath, () => {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const beforeVer = snapshotFileVersion(registryPath);
      if (!beforeVer.exists) return { updated: false };
      let parsed;
      try {
        parsed = JSON.parse(beforeVer.raw);
      } catch {
        return { updated: false, warning: `extensions.json at ${registryPath} is invalid JSON; left untouched.` };
      }
      if (!Array.isArray(parsed)) {
        return { updated: false, warning: `extensions.json at ${registryPath} is not a JSON array; left untouched.` };
      }

      const res = transformFn(parsed);
      if (!res || !res.changed) return { updated: false };

      const dir = resolve(registryPath, '..');
      mkdirSync(dir, { recursive: true });
      const tmpPath = `${registryPath}.${process.pid}.${Date.now()}.${attempt}.${Math.random().toString(36).slice(2, 7)}.tmp`;
      const payload = JSON.stringify(res.nextEntries);
      let committed = false;
      try {
        writeFileSync(tmpPath, payload, 'utf8');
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
        return { updated: true };
      } finally {
        if (!committed && existsSync(tmpPath)) {
          try {
            unlinkSync(tmpPath);
          } catch {
            // ignore
          }
        }
      }
    }
    throw new Error(
      'extensions.json was concurrently modified by another process during uninstall; aborted to avoid clobbering external changes.',
    );
  });
}

function isMatchingIdeExtensionFolder(dirPath) {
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
      pkg.publisher.toLowerCase() === IDE_EXT_PUBLISHER.toLowerCase() &&
      pkg.name.toLowerCase() === IDE_EXT_NAME.toLowerCase()
    );
  } catch {
    return false;
  }
}

function parseCliFlags(argv) {
  const valueSet = new Set(['--target', '--ide-ext-dir']);
  const boolSet = new Set(['--dry-run', '--keep-prefs', '--skip-ide', '--remove-data']);
  const values = { '--target': null, '--ide-ext-dir': null };
  const flags = { '--dry-run': false, '--keep-prefs': false, '--skip-ide': false, '--remove-data': false, '--help': false };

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
        if (boolSet.has(key)) return { ok: false, error: `[uninstall] Flag ${key} does not take a value.` };
        if (!valueSet.has(key)) return { ok: false, error: `[uninstall] Unknown option: ${key}` };
        if (!val || !val.trim() || val.startsWith('--')) {
          return { ok: false, error: `[uninstall] Missing or invalid value for ${key}.` };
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
          return { ok: false, error: `[uninstall] Missing value for ${raw}.` };
        }
        values[raw] = next;
        i += 1;
        continue;
      }
      return { ok: false, error: `[uninstall] Unknown option: ${raw}` };
    }
    return { ok: false, error: `[uninstall] Unexpected positional argument: ${raw}` };
  }

  return { ok: true, flags, values };
}

function hasIdeBinaryOnPath() {
  const rawPath = process.env.PATH || process.env.Path || '';
  if (!rawPath) return false;
  const delim = process.platform === 'win32' ? ';' : ':';
  const names = process.platform === 'win32'
    ? ['antigravity-ide.exe', 'antigravity-ide.cmd', 'antigravity-ide.bat', 'antigravity-ide', 'agy-ide.exe', 'agy-ide.cmd', 'agy-ide.bat', 'agy-ide']
    : ['antigravity-ide', 'agy-ide'];
  for (const dir of rawPath.split(delim)) {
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

function detectAntigravityIdeExtDir(homeDir = homedir()) {
  const dataDir = join(homeDir, '.antigravity-ide');
  const extDir = join(dataDir, 'extensions');
  if (existsSync(extDir) || existsSync(dataDir)) return extDir;

  const appCandidates = [];
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || '';
    const appData = process.env.APPDATA || '';
    const progFiles = process.env.ProgramFiles || '';
    if (localApp) appCandidates.push(join(localApp, 'Programs', 'Antigravity IDE', 'Antigravity IDE.exe'));
    if (progFiles) appCandidates.push(join(progFiles, 'Antigravity IDE', 'Antigravity IDE.exe'));
    if (appData) appCandidates.push(join(appData, 'Antigravity IDE'));
  } else if (process.platform === 'darwin') {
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
  if (hasIdeBinaryOnPath()) return extDir;
  return null;
}

function uninstallIdeExtension(ideExtDir, { dryRun = false } = {}) {
  try {
    if (!ideExtDir) {
      return { ok: true, removedFolders: 0, remainingFolders: [], registryUpdated: false };
    }
    let dirStat = null;
    try {
      dirStat = lstatSync(ideExtDir);
    } catch {
      return { ok: true, removedFolders: 0, remainingFolders: [], registryUpdated: false };
    }
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      return {
        ok: false,
        removedFolders: 0,
        remainingFolders: [],
        registryUpdated: false,
        error: `Refusing non-directory or symlink IDE extensions path: ${ideExtDir}`,
      };
    }

    const matchingDirs = [];
    for (const entry of readdirSync(ideExtDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const cand = join(ideExtDir, entry.name);
      if (isMatchingIdeExtensionFolder(cand)) {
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
      const lockPath = join(ideExtDir, '.extensions.json.lock');
      const occRes = updateIdeRegistryOcc(registryPath, lockPath, (parsed) => {
        const filtered = parsed.filter(
          (item) => String(item?.identifier?.id || '').toLowerCase() !== IDE_EXT_ID.toLowerCase(),
        );
        return { changed: filtered.length !== parsed.length, nextEntries: filtered };
      });
      registryUpdated = Boolean(occRes.updated);
      if (occRes.warning) warnings.push(occRes.warning);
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

function backupPrefsVerified(prefsSrc, backupFile) {
  const tmpBackup = `${backupFile}.${process.pid}.${Date.now()}.tmp`;
  try {
    const originalBuf = readFileSync(prefsSrc);
    const originalRaw = originalBuf.toString('utf8');
    const originalParsed = JSON.parse(originalRaw); // verify source JSON valid before proceeding
    if (!originalParsed || typeof originalParsed !== 'object' || Array.isArray(originalParsed)) {
      throw new Error('Source prefs.json is not a JSON object');
    }
    const originalSha = sha256Buffer(originalBuf);
    const backupDir = dirname(backupFile);
    mkdirSync(backupDir, { recursive: true });
    copyFileSync(prefsSrc, tmpBackup);
    let renameErr = null;
    for (let i = 0; i < 5; i++) {
      try {
        renameSync(tmpBackup, backupFile);
        renameErr = null;
        break;
      } catch (err) {
        renameErr = err;
        if (i < 4) sleepSyncMs(40 * (i + 1));
      }
    }
    if (renameErr) throw renameErr;
    const verifiedBuf = readFileSync(backupFile);
    const verifiedRaw = verifiedBuf.toString('utf8');
    const verifiedParsed = JSON.parse(verifiedRaw);
    if (sha256Buffer(verifiedBuf) !== originalSha || JSON.stringify(verifiedParsed) !== JSON.stringify(originalParsed)) {
      throw new Error('Backup SHA-256 / JSON read-back mismatch');
    }
    return { ok: true, backupFile, sha256: originalSha };
  } catch (err) {
    try {
      if (existsSync(tmpBackup)) unlinkSync(tmpBackup);
    } catch {
      // ignore
    }
    return { ok: false, error: err?.message || String(err) };
  }
}

const USAGE =
  'Usage: node uninstall.mjs [--target <path>] [--ide-ext-dir <path>] [--skip-ide] [--remove-data] [--keep-prefs] [--dry-run]';

const parsed = parseCliFlags(process.argv.slice(2));
if (!parsed.ok) {
  console.error(parsed.error);
  console.error(USAGE);
  process.exit(1);
}

if (parsed.flags['--help']) {
  console.log(USAGE);
  console.log('');
  console.log('Behavior:');
  console.log('  Default uninstall   Removes installed Context Monitor App/IDE code; preserves external local state and migrates legacy .state/ files (with SHA-256 verification) before removal.');
  console.log('  --remove-data       Deletes ONLY the single resolved plugin-owned state directory for the targeted installation (plus legacy .state/ inside the removed plugin folder).');
  console.log('  --keep-prefs        Saves and verifies (JSON + SHA-256) a backup of prefs.json before removing files or state.');
  console.log('  --target <path>     Uninstall a specific App plugin installation directory only.');
  console.log('  --ide-ext-dir <dir> Uninstall Context Monitor from a specific Antigravity IDE extensions directory only.');
  console.log('  --skip-ide          Skip Antigravity IDE extension removal.');
  console.log('  --dry-run           Run the exact same validation, scope, and conflict checks and print planned actions without modifying any files.');
  process.exit(0);
}

const dryRun = parsed.flags['--dry-run'];
const keepPrefs = parsed.flags['--keep-prefs'];
const skipIde = parsed.flags['--skip-ide'];
const removeData = parsed.flags['--remove-data'];
const customTarget = parsed.values['--target'] ? resolve(parsed.values['--target']) : null;
const customIdeExtDir = parsed.values['--ide-ext-dir'] ? resolve(parsed.values['--ide-ext-dir']) : null;

if (customIdeExtDir && skipIde) {
  console.error('[uninstall] ERROR: Cannot combine --ide-ext-dir with --skip-ide.');
  process.exit(1);
}

function pickNewestPrefsFile(candidates) {
  const seen = new Set();
  let bestPath = null;
  let bestStamp = -1;
  const unreadablePaths = [];
  for (const cand of candidates) {
    if (!cand || typeof cand !== 'string') continue;
    const norm = normPathCmp(cand);
    if (seen.has(norm)) continue;
    seen.add(norm);
    let lst;
    try {
      lst = lstatSync(cand);
    } catch {
      continue;
    }
    if (!lst.isFile()) continue;
    try {
      const parsed = JSON.parse(readFileSync(cand, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        unreadablePaths.push(cand);
        continue;
      }
      const explicit = Number(parsed.updatedAtMs);
      const stamp = Number.isFinite(explicit) && explicit > 0 ? explicit : statSync(cand).mtimeMs;
      if (stamp > bestStamp) {
        bestStamp = stamp;
        bestPath = cand;
      }
    } catch {
      unreadablePaths.push(cand);
    }
  }
  return { bestPath, unreadablePaths };
}

const activeHome = homedir();
const defaultPluginDir = join(activeHome, '.gemini', 'config', 'plugins', PLUGIN_ID);
// If invoked from an installed copy (contains Context Monitor plugin.json and is not a repo checkout),
// default to uninstalling the exact installed directory containing this script.
const isSelfInstalledCopy =
  Boolean(readOwnedPluginManifest(__scriptDir)) &&
  !isSourceCheckoutPluginDir(__scriptDir) &&
  !existsSync(join(__scriptDir, 'install.mjs'));

// Custom IDE-only invocation from repo checkout (--ide-ext-dir without --target) MUST affect ONLY that IDE dir.
const isIdeOnlyInvocation = Boolean(customIdeExtDir) && !customTarget && !isSelfInstalledCopy;
const hasAppTarget = !isIdeOnlyInvocation;
const rawTargetDir = hasAppTarget
  ? customTarget || (isSelfInstalledCopy ? __scriptDir : defaultPluginDir)
  : null;

// Strict ownership verification BEFORE --dry-run OR deletion (resolves canonical realpath)
let ownerCheck = { ok: true, exists: false, targetDir: null, version: 'unknown' };
if (hasAppTarget) {
  ownerCheck = verifyPluginOwnedDir(rawTargetDir, activeHome);
  if (!ownerCheck.ok) {
    console.log(`[uninstall] Target: ${rawTargetDir}`);
    console.error(`[uninstall] ERROR: ${ownerCheck.error}`);
    process.exit(1);
  }
}
const TARGET_DIR = ownerCheck.targetDir;
const isDefaultAppTarget = Boolean(hasAppTarget && TARGET_DIR && isDefaultPluginInstallPath(TARGET_DIR, activeHome));

const IDE_EXT_DIR = skipIde
  ? null
  : customIdeExtDir || (isDefaultAppTarget ? detectAntigravityIdeExtDir(activeHome) : null);
const isDefaultIdeTarget = Boolean(IDE_EXT_DIR && isDefaultIdeExtDirPath(IDE_EXT_DIR, activeHome));

// Custom targets affect ONLY their own installation (never the active profile's shared or host plugin-data state).
const hasCustomAppTarget = Boolean(hasAppTarget && !isDefaultAppTarget);
const hasCustomIdeTarget = Boolean(IDE_EXT_DIR && !isDefaultIdeTarget);
const isCustomTargetRun = hasCustomAppTarget || hasCustomIdeTarget;

// Resolve runtime state dir identically to plugin/lib/analyzer.mjs
const stateInfo = resolveRuntimeStateDir(activeHome, process.env);
const rawEnvOverride = normalizeValidEnvDir(process.env.CONTEXT_MONITOR_STATE_DIR);
const envOverrideHitsProfile = Boolean(
  rawEnvOverride && isProfileSharedOrHostStatePath(rawEnvOverride, activeHome, process.env),
);
const dedicatedCustomStateDir =
  isCustomTargetRun && rawEnvOverride && !envOverrideHitsProfile ? rawEnvOverride : null;

// Determine optional state deletion scope strictly BEFORE --dry-run OR any mutation:
// - Default uninstall (without --remove-data) ALWAYS preserves external state directories and migrates legacy .state/.
// - With --remove-data:
//   * Custom App/IDE targets MUST specify a dedicated CONTEXT_MONITOR_STATE_DIR whose resolved real path
//     does NOT overlap the active profile's shared state or host plugin-data directories (even if inherited).
//   * Default profile targets delete ONLY the single resolved state directory (CONTEXT_MONITOR_STATE_DIR ->
//     PLUGIN_DATA/ANTIGRAVITY_PLUGIN_DATA -> ~/.gemini/config/context-monitor-state).
let stateCheck = { ok: true, exists: false, stateDir: null };
let shouldRemoveStateDir = false;
let otherProfileMirrors = [];
if (removeData) {
  if (isCustomTargetRun) {
    if (!rawEnvOverride) {
      console.error(
        '[uninstall] ERROR: Refusing --remove-data on a custom target without CONTEXT_MONITOR_STATE_DIR. ' +
          'Custom App/IDE targets do not own the active profile state directory ' +
          `(${stateInfo.stateDir}). Set CONTEXT_MONITOR_STATE_DIR=<dedicated-path> to delete a dedicated custom state directory.`,
      );
      process.exit(1);
    }
    if (envOverrideHitsProfile) {
      const resolvedOverride = resolveCanonicalPath(rawEnvOverride);
      console.error(
        `[uninstall] ERROR: Refusing --remove-data on a custom target because resolved CONTEXT_MONITOR_STATE_DIR (${resolvedOverride}) ` +
          'points to or overlaps the active profile shared state or host plugin-data directory. ' +
          'Custom App/IDE targets may only delete a dedicated state directory outside profile shared/host state.',
      );
      process.exit(1);
    }
    shouldRemoveStateDir = true;
    stateCheck = verifyOwnedStateDirForRemoval(rawEnvOverride, {
      homeDir: activeHome,
      source: 'env_override',
    });
  } else if (isDefaultAppTarget || isDefaultIdeTarget) {
    shouldRemoveStateDir = true;
    stateCheck = verifyOwnedStateDirForRemoval(stateInfo.stateDir, {
      homeDir: activeHome,
      source: stateInfo.source,
    });
  } else {
    console.error('[uninstall] ERROR: Refusing --remove-data without a valid default or dedicated custom state target.');
    process.exit(1);
  }
  if (!stateCheck.ok) {
    console.error(`[uninstall] ERROR: ${stateCheck.error}`);
    process.exit(1);
  }
  if (!isCustomTargetRun && stateCheck.stateDir) {
    otherProfileMirrors = findOtherExistingProfileMirrors(stateCheck.stateDir, activeHome, process.env);
  }
}

// Plan legacy .state/ preservation on default uninstall (!removeData) BEFORE --dry-run OR any code removal.
// Applies the exact same conflict/safety rules to both --dry-run and real uninstall!
let legacyMigrationPlan = {
  ok: true,
  needed: false,
  hasConflicts: false,
  legacyStateDir: null,
  destStateDir: null,
  toCopy: [],
  identical: [],
  conflicts: [],
};
if (!removeData && hasAppTarget && ownerCheck.exists) {
  const legacyDestDir = !isCustomTargetRun
    ? stateInfo.stateDir
    : dedicatedCustomStateDir || join(dirname(TARGET_DIR), `${basename(TARGET_DIR)}.state-preserved`);
  legacyMigrationPlan = planLegacyStateMigration(TARGET_DIR, legacyDestDir, { homeDir: activeHome });
  if (!legacyMigrationPlan.ok) {
    console.log(`[uninstall] Target: ${TARGET_DIR}`);
    console.error(`[uninstall] ERROR: ${legacyMigrationPlan.error}`);
    process.exit(1);
  }
}

if (hasAppTarget) {
  console.log(`[uninstall] Target: ${TARGET_DIR}`);
} else if (IDE_EXT_DIR) {
  console.log(`[uninstall] Target (IDE only): ${IDE_EXT_DIR}`);
}

// Resolve prefs.json backup source & destination strictly within the active installation scope.
// Custom targets NEVER read or write the real user profile's ~/.gemini/config/ files.
const prefsCandidates = [];
if (isCustomTargetRun) {
  if (dedicatedCustomStateDir) {
    prefsCandidates.push(join(dedicatedCustomStateDir, 'prefs.json'));
  }
} else if (stateInfo.source === 'env_override') {
  prefsCandidates.push(join(stateInfo.stateDir, 'prefs.json'));
} else {
  prefsCandidates.push(join(stateInfo.stateDir, 'prefs.json'));
  prefsCandidates.push(join(stateInfo.defaultPluginDataDir, 'prefs.json'));
  prefsCandidates.push(join(stateInfo.sharedStateDir, 'prefs.json'));
}
if (hasAppTarget && ownerCheck.exists) {
  prefsCandidates.push(join(TARGET_DIR, LEGACY_STATE_DIR_NAME, 'prefs.json'));
}
const { bestPath: activePrefsSrc, unreadablePaths: unreadablePrefsPaths } = pickNewestPrefsFile(prefsCandidates);

if (keepPrefs && !activePrefsSrc && unreadablePrefsPaths.length > 0) {
  console.error(
    `[uninstall] ERROR: --keep-prefs found unreadable or invalid prefs.json in scope (${unreadablePrefsPaths.join(', ')}). ` +
      'Aborting uninstall so original files remain untouched.',
  );
  process.exit(1);
}

const backupFile = isCustomTargetRun
  ? dedicatedCustomStateDir
    ? join(dirname(resolveCanonicalPath(dedicatedCustomStateDir)), 'context-monitor-prefs.backup.json')
    : join(dirname(TARGET_DIR || IDE_EXT_DIR), 'context-monitor-prefs.backup.json')
  : stateInfo.source === 'env_override'
    ? join(dirname(resolveCanonicalPath(stateInfo.stateDir)), 'context-monitor-prefs.backup.json')
    : join(activeHome, '.gemini', 'config', 'context-monitor-prefs.backup.json');

// Prevalidate IDE extensions directory BEFORE --dry-run OR any mutation so invalid IDE targets fail fast
let idePrecheck = null;
if (IDE_EXT_DIR) {
  idePrecheck = uninstallIdeExtension(IDE_EXT_DIR, { dryRun: true });
  if (!idePrecheck.ok) {
    console.error(`[uninstall] ERROR: IDE check failed (${idePrecheck.error}).`);
    process.exit(1);
  }
}

if (dryRun) {
  if (hasAppTarget) {
    if (ownerCheck.exists) {
      console.log(
        `[uninstall] --dry-run: Verified Context Monitor v${ownerCheck.version} at ${TARGET_DIR}. Would remove it${keepPrefs && activePrefsSrc ? ` (after verified backup of ${activePrefsSrc} -> ${backupFile})` : ''}.`,
      );
      if (legacyMigrationPlan.needed) {
        console.log(
          `[uninstall] --dry-run: Would preserve legacy .state/ data to ${legacyMigrationPlan.destStateDir} ` +
            `(${legacyMigrationPlan.toCopy.length} file(s) to copy + SHA-256 verify, ${legacyMigrationPlan.identical.length} already identical) before removing ${TARGET_DIR}.`,
        );
      }
    } else {
      console.log('[uninstall] --dry-run: Context Monitor plugin not found at target path.');
    }
  }
  if (IDE_EXT_DIR && idePrecheck) {
    console.log(
      `[uninstall] --dry-run: Would remove ${idePrecheck.removedFolders} verified Antigravity IDE extension folder(s) from ${IDE_EXT_DIR}.`,
    );
  }
  if (shouldRemoveStateDir) {
    if (stateCheck.exists) {
      console.log(
        `[uninstall] --dry-run: Would remove ONLY the resolved owned state directory ${stateCheck.stateDir} (source=${stateInfo.source}).`,
      );
    } else {
      console.log(
        `[uninstall] --dry-run: Resolved owned state directory not found (${stateCheck.stateDir}, source=${stateInfo.source}).`,
      );
    }
    for (const mirror of otherProfileMirrors) {
      console.log(
        `[uninstall] --dry-run: Note — another profile state copy would remain untouched: ${mirror}`,
      );
    }
  } else if (!isCustomTargetRun && existsSync(stateInfo.stateDir)) {
    console.log(
      `[uninstall] --dry-run: Would preserve local state directory ${stateInfo.stateDir} (pass --remove-data to delete it).`,
    );
  } else if (isCustomTargetRun) {
    console.log('[uninstall] --dry-run: Custom target isolation active — profile shared and host plugin-data state directories would remain untouched.');
  }
  process.exit(0);
}

// 1. If --keep-prefs is requested, perform & verify backup BEFORE deleting or migrating ANYTHING!
if (keepPrefs && activePrefsSrc) {
  const bkRes = backupPrefsVerified(activePrefsSrc, backupFile);
  if (!bkRes.ok) {
    console.error(
      `[uninstall] ERROR: Failed to back up prefs.json (${bkRes.error}). Aborting uninstall so original preferences at ${activePrefsSrc} remain untouched.`,
    );
    process.exit(1);
  }
  console.log(`[uninstall] Backed up and verified preferences at ${backupFile}`);
} else if (keepPrefs) {
  console.log('[uninstall] --keep-prefs: No readable prefs.json found in targeted installation scope.');
}

// 2. On default uninstall (!removeData), migrate & SHA-256 verify legacy .state/ BEFORE removing TARGET_DIR!
if (!removeData && legacyMigrationPlan.needed) {
  const migRes = executeLegacyStateMigration(legacyMigrationPlan);
  if (!migRes.ok) {
    console.error(
      `[uninstall] ERROR: ${migRes.error}. Aborting uninstall so original legacy .state/ at ${legacyMigrationPlan.legacyStateDir} and plugin installation remain untouched.`,
    );
    if (migRes.copiedFiles.length > 0) {
      console.error(`[uninstall] Partial destination copies written before failure:\n  - ${migRes.copiedFiles.join('\n  - ')}`);
    }
    process.exit(1);
  }
  console.log(
    `[uninstall] Preserved and SHA-256 verified legacy .state/ data -> ${legacyMigrationPlan.destStateDir} ` +
      `(${legacyMigrationPlan.toCopy.length} copied, ${legacyMigrationPlan.identical.length} already identical).`,
  );
}

let hadFailure = false;
const remainingPaths = [];

// 3. Remove owned plugin directory (lock-resilient: removes code first, then .state/, preserving ownership manifests on failure)
if (hasAppTarget) {
  if (ownerCheck.exists) {
    const rmRes = removeOwnedPluginDirSafe(TARGET_DIR);
    if (rmRes.ok) {
      console.log('[uninstall] Removed Context Monitor plugin cleanly (config.json untouched).');
    } else {
      hadFailure = true;
      remainingPaths.push(TARGET_DIR);
      console.error(
        `[uninstall] ERROR: Could not fully remove ${TARGET_DIR} (${rmRes.error}) — close any process locking files in this folder and re-run uninstall.`,
      );
    }
  } else {
    console.log('[uninstall] Context Monitor plugin not found at target path.');
  }
}

// 4. Remove verified Antigravity IDE extension folders & locked extensions.json entry
if (IDE_EXT_DIR) {
  const ideRes = uninstallIdeExtension(IDE_EXT_DIR, { dryRun: false });
  if (!ideRes.ok) {
    hadFailure = true;
    if (Array.isArray(ideRes.remainingFolders)) remainingPaths.push(...ideRes.remainingFolders);
    console.error(`[uninstall] ERROR: Antigravity IDE extension cleanup failed (${ideRes.error}).`);
  } else {
    if (ideRes.removedFolders > 0 || ideRes.registryUpdated) {
      console.log(
        `[uninstall] Removed Antigravity IDE extension cleanly (${ideRes.removedFolders} folder(s), registryUpdated=${ideRes.registryUpdated}).`,
      );
    }
    if (ideRes.warning) {
      console.warn(`[uninstall] Warning: ${ideRes.warning}`);
    }
  }
}

// 5. Optional data removal (--remove-data): delete ONLY the single verified resolved state directory once code removal succeeded
if (shouldRemoveStateDir) {
  if (hadFailure) {
    console.warn(
      `[uninstall] Deferred state directory removal (${stateCheck.stateDir}) until locked installation files are closed and uninstall is retried.`,
    );
  } else if (stateCheck.exists) {
    const rmState = safeRmSync(stateCheck.stateDir);
    if (rmState.ok) {
      console.log(`[uninstall] Removed ONLY the resolved owned state directory cleanly (${stateCheck.stateDir}, source=${stateInfo.source}).`);
      for (const mirror of otherProfileMirrors) {
        console.log(`[uninstall] Note: Another profile state copy remains untouched: ${mirror}`);
      }
    } else {
      hadFailure = true;
      remainingPaths.push(stateCheck.stateDir);
      console.error(`[uninstall] ERROR: Could not fully remove owned state directory ${stateCheck.stateDir} (${rmState.error}).`);
    }
  } else {
    console.log(`[uninstall] Resolved owned state directory not found (${stateCheck.stateDir}).`);
    for (const mirror of otherProfileMirrors) {
      console.log(`[uninstall] Note: Another profile state copy remains untouched: ${mirror}`);
    }
  }
} else if (!isCustomTargetRun && existsSync(stateInfo.stateDir)) {
  console.log(
    `[uninstall] Preserved local state directory (${stateInfo.stateDir}). Pass --remove-data to delete it.`,
  );
}

if (hadFailure) {
  console.error(`[uninstall] FAILED: Remaining path(s) could not be removed:\n  - ${remainingPaths.join('\n  - ')}`);
  process.exit(1);
}
