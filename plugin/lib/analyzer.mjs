// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir, hostname } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_PREF_LANGUAGES,
  SUPPORTED_LANGUAGES,
  formatExactInt as i18nFormatExactInt,
  formatPct,
  formatTokens,
  getCompactContinueCmd,
  getCompactContinueInstruction,
  getLangMeta,
  isValidPrefLanguage,
  normalizeLocaleToLang,
  resolveLanguage,
  t,
} from './i18n.mjs';

export {
  ALLOWED_PREF_LANGUAGES,
  SUPPORTED_LANGUAGES,
  formatPct,
  formatTokens,
  getCompactContinueCmd,
  getCompactContinueInstruction,
  getLangMeta,
  isValidPrefLanguage,
  normalizeLocaleToLang,
  resolveLanguage,
  t,
};

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = existsSync(join(__dirname, 'plugin.json'))
  ? __dirname
  : resolve(__dirname, '..');

const GEMINI_DIR = join(homedir(), '.gemini');
const CONFIG_DIR = join(GEMINI_DIR, 'config');
export const SHARED_STATE_DIR = join(CONFIG_DIR, 'context-monitor-state');
export const LEGACY_PLUGIN_STATE_DIR = join(PLUGIN_ROOT, '.state');
export const LEGACY_DEFAULT_PLUGIN_STATE_DIR = join(CONFIG_DIR, 'plugins', 'context-monitor', '.state');

function normalizeValidEnvDir(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('${')) return '';
  return resolve(trimmed);
}

const ENV_OVERRIDE_STATE_DIR = normalizeValidEnvDir(process.env.CONTEXT_MONITOR_STATE_DIR);
const HOST_PLUGIN_DATA_DIR = normalizeValidEnvDir(process.env.PLUGIN_DATA || process.env.ANTIGRAVITY_PLUGIN_DATA);

export const STATE_DIR = ENV_OVERRIDE_STATE_DIR || HOST_PLUGIN_DATA_DIR || SHARED_STATE_DIR;
export const STATE_DIR_SOURCE = ENV_OVERRIDE_STATE_DIR
  ? 'env_override'
  : HOST_PLUGIN_DATA_DIR
    ? 'plugin_data'
    : 'shared_config';
export const CONV_STATE_DIR = join(STATE_DIR, 'conv');
export const ACTIVE_SESSION_FILE = join(STATE_DIR, 'active.json');
export const SESSIONS_FILE = join(STATE_DIR, 'sessions.json');
export const PREFS_FILE = join(STATE_DIR, 'prefs.json');
export const GUARD_HISTORY_FILE = join(STATE_DIR, 'guard-history.json');

// Read-only fallback locations for seamless upgrade from v3.4.0 (.state inside plugin dir)
// or standalone IDE -> App/Marketplace transitions. Strictly disabled when CONTEXT_MONITOR_STATE_DIR is overridden.
const LEGACY_STATE_READ_DIRS = ENV_OVERRIDE_STATE_DIR
  ? []
  : Array.from(
      new Set([SHARED_STATE_DIR, LEGACY_PLUGIN_STATE_DIR, LEGACY_DEFAULT_PLUGIN_STATE_DIR]),
    ).filter((d) => d !== STATE_DIR);

export const BRAIN_DIRS = [
  join(GEMINI_DIR, 'antigravity', 'brain'),
  join(GEMINI_DIR, 'antigravity-ide', 'brain'),
  join(GEMINI_DIR, 'antigravity-cli', 'brain'),
];

export const CONV_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isValidConvId(id) {
  return typeof id === 'string' && CONV_ID_RE.test(id) && !FORBIDDEN_KEYS.has(id);
}

function scanTopLevelJsonType(line) {
  if (typeof line !== 'string') return '';
  const n = line.length;
  let i = 0;
  while (i < n && line.charCodeAt(i) <= 32) i++;
  if (i >= n || line.charCodeAt(i) !== 123 /* { */) return '';
  let depth = 0;
  let inStr = false;
  let escaped = false;
  let expectKeyAtDepth1 = false;

  for (; i < n; i++) {
    const ch = line.charCodeAt(i);
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === 92 /* \ */) {
        escaped = true;
      } else if (ch === 34 /* " */) {
        inStr = false;
      }
      continue;
    }
    if (ch === 123 /* { */) {
      depth++;
      if (depth === 1) expectKeyAtDepth1 = true;
      continue;
    }
    if (ch === 125 /* } */) {
      depth--;
      if (depth <= 0) return '';
      continue;
    }
    if (ch === 91 /* [ */) {
      depth++;
      continue;
    }
    if (ch === 93 /* ] */) {
      depth--;
      continue;
    }
    if (depth === 1 && ch === 44 /* , */) {
      expectKeyAtDepth1 = true;
      continue;
    }
    if (ch === 34 /* " */) {
      if (depth === 1 && expectKeyAtDepth1) {
        expectKeyAtDepth1 = false;
        const start = i + 1;
        let j = start;
        let hasEsc = false;
        while (j < n) {
          const c = line.charCodeAt(j);
          if (c === 92 /* \ */) {
            hasEsc = true;
            j += 2;
            continue;
          }
          if (c === 34 /* " */) break;
          j++;
        }
        if (j >= n) return '';
        const key = hasEsc ? '' : line.slice(start, j);
        i = j;
        if (key === 'type') {
          let k = j + 1;
          while (k < n && line.charCodeAt(k) <= 32) k++;
          if (k < n && line.charCodeAt(k) === 58 /* : */) {
            k++;
            while (k < n && line.charCodeAt(k) <= 32) k++;
            if (k < n && line.charCodeAt(k) === 34 /* " */) {
              const vStart = k + 1;
              let vEnd = vStart;
              while (vEnd < n) {
                const vc = line.charCodeAt(vEnd);
                if (vc === 92 /* \ */) {
                  vEnd += 2;
                  continue;
                }
                if (vc === 34 /* " */) {
                  return line.slice(vStart, vEnd);
                }
                vEnd++;
              }
            }
          }
          return '';
        }
      } else {
        inStr = true;
      }
    }
  }
  return '';
}

export function detectJsonlEventType(line) {
  if (typeof line !== 'string' || !line.includes('"type"')) return '';
  const trimmed = line.trim();
  if (!trimmed.startsWith('{')) return '';
  if (trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed);
      return typeof obj?.type === 'string' ? obj.type : '';
    } catch {
      // fall through to depth-aware top-level scanner for truncated/malformed tail
    }
  }
  return scanTopLevelJsonType(trimmed);
}

const rootCaseSensitivityCache = new Map();

function probeRootCaseInsensitive(realRootDir) {
  if (!realRootDir) return process.platform === 'win32';
  if (rootCaseSensitivityCache.has(realRootDir)) {
    return rootCaseSensitivityCache.get(realRootDir);
  }
  let result = process.platform === 'win32';
  try {
    if (existsSync(realRootDir)) {
      const base = basename(realRootDir);
      const parent = dirname(realRootDir);
      const idx = base.search(/[A-Za-z]/);
      if (idx >= 0) {
        const ch = base[idx];
        const flippedCh = ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase();
        const flippedPath = join(parent, base.slice(0, idx) + flippedCh + base.slice(idx + 1));
        if (existsSync(flippedPath)) {
          const st1 = statSync(realRootDir, { bigint: true });
          const st2 = statSync(flippedPath, { bigint: true });
          result = st1.dev === st2.dev && st1.ino === st2.ino;
        } else {
          result = false;
        }
      }
    }
  } catch {
    result = process.platform === 'win32';
  }
  rootCaseSensitivityCache.set(realRootDir, result);
  return result;
}

function realpathSafe(p) {
  try {
    return typeof realpathSync.native === 'function' ? realpathSync.native(p) : realpathSync(p);
  } catch {
    return null;
  }
}

function canonicalizePathWithExistingAncestor(targetPath) {
  const resolved = resolve(targetPath);
  const direct = realpathSafe(resolved);
  if (direct) return direct;
  const tailParts = [];
  let cur = resolved;
  while (true) {
    const parent = dirname(cur);
    if (parent === cur) return resolved;
    tailParts.unshift(basename(cur));
    cur = parent;
    const realAncestor = realpathSafe(cur);
    if (realAncestor) {
      return join(realAncestor, ...tailParts);
    }
  }
}

function isCanonicalPathUnderRoot(canonicalTarget, canonicalRoot, { allowExactRoot = false } = {}) {
  const caseInsensitive = probeRootCaseInsensitive(canonicalRoot);
  let normTarget = canonicalTarget.normalize('NFC').replace(/\\/g, '/');
  let normRoot = canonicalRoot.normalize('NFC').replace(/\\/g, '/').replace(/\/+$/, '');
  if (caseInsensitive) {
    normTarget = normTarget.toLowerCase();
    normRoot = normRoot.toLowerCase();
  }
  if (allowExactRoot && normTarget === normRoot) return true;
  return normTarget.startsWith(`${normRoot}/`);
}

export function resolveContainedBrainPath(
  candidatePath,
  {
    ext = '.jsonl',
    requireExists = true,
    expectDir = false,
    brainDirs = BRAIN_DIRS,
  } = {},
) {
  if (typeof candidatePath !== 'string') return null;
  const trimmed = candidatePath.trim();
  if (!trimmed || trimmed.includes('\0')) return null;

  try {
    let canonicalTarget;
    if (requireExists) {
      canonicalTarget = realpathSafe(trimmed);
      if (!canonicalTarget) return null;
      const st = statSync(canonicalTarget);
      if (expectDir ? !st.isDirectory() : !st.isFile()) return null;
    } else {
      canonicalTarget = canonicalizePathWithExistingAncestor(trimmed);
    }

    if (!expectDir && ext) {
      const targetExtCheck = canonicalTarget.toLowerCase();
      const allowedExts = Array.isArray(ext) ? ext : [ext];
      if (!allowedExts.some((e) => targetExtCheck.endsWith(String(e).toLowerCase()))) {
        return null;
      }
    }

    for (const root of brainDirs) {
      const canonicalRoot = realpathSafe(root) || canonicalizePathWithExistingAncestor(root);
      if (isCanonicalPathUnderRoot(canonicalTarget, canonicalRoot, { allowExactRoot: false })) {
        return canonicalTarget;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveContainedBrainDir(dirPath, { brainDirs = BRAIN_DIRS } = {}) {
  return resolveContainedBrainPath(dirPath, {
    ext: null,
    requireExists: true,
    expectDir: true,
    brainDirs,
  });
}

export function resolveContainedBrainFile(filePath, { ext = '.jsonl', brainDirs = BRAIN_DIRS } = {}) {
  return resolveContainedBrainPath(filePath, {
    ext,
    requireExists: true,
    expectDir: false,
    brainDirs,
  });
}

export function canonicalizePathForMatch(p) {
  if (typeof p !== 'string' || !p.trim()) return '';
  let raw = p.trim();
  if (/^file:\/\//i.test(raw)) {
    raw = decodeFileUriToPath(raw);
  }
  let abs = '';
  try {
    abs = realpathSync(raw);
  } catch {
    try {
      abs = resolve(raw);
    } catch {
      abs = raw;
    }
  }
  let norm = abs.normalize('NFC').replace(/\\/g, '/');
  if (norm.length > 1) {
    if (/^[a-zA-Z]:\/+$/.test(norm)) {
      norm = `${norm[0]}:/`;
    } else {
      norm = norm.replace(/\/+$/, '');
      if (!norm) norm = '/';
    }
  }
  if (process.platform === 'win32' || process.platform === 'darwin') {
    norm = norm.toLowerCase();
  }
  return norm;
}

export function extractWorkspaceDisplayName(wsPath, fallback = '') {
  if (typeof wsPath !== 'string' || !wsPath.trim()) return fallback;
  const clean = wsPath.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (!clean) return '/';
  if (/^[a-zA-Z]:$/.test(clean)) return `${clean}/`;
  const idx = clean.lastIndexOf('/');
  const name = idx >= 0 ? clean.slice(idx + 1) : clean;
  return name || clean || fallback;
}

export function formatConversationWorkspaceLabel(conv, fallback = '') {
  if (!conv || typeof conv !== 'object') return fallback;
  if (typeof conv.workspaceName === 'string' && conv.workspaceName.trim()) {
    return conv.workspaceName.trim();
  }
  if (typeof conv.cwd === 'string' && conv.cwd.trim()) {
    return extractWorkspaceDisplayName(conv.cwd, fallback);
  }
  if (Array.isArray(conv.workspacePaths) && conv.workspacePaths.length > 0) {
    const first = conv.workspacePaths.find((p) => typeof p === 'string' && p.trim());
    if (first) return extractWorkspaceDisplayName(first, fallback);
  }
  if (typeof conv.inferredProject === 'string' && conv.inferredProject.trim()) {
    return conv.inferredProject.trim();
  }
  return fallback;
}

function direntIsDirectory(entry, fullPath) {
  if (entry.isDirectory()) return true;
  if (entry.isSymbolicLink()) {
    try {
      return statSync(fullPath).isDirectory();
    } catch {
      return false;
    }
  }
  return false;
}

function direntIsFile(entry, fullPath) {
  if (entry.isFile()) return true;
  if (entry.isSymbolicLink()) {
    try {
      return statSync(fullPath).isFile();
    } catch {
      return false;
    }
  }
  return false;
}

export function isPathInsideBrainDirs(filePath) {
  return Boolean(
    resolveContainedBrainPath(filePath, {
      ext: '.jsonl',
      requireExists: false,
      expectDir: false,
    }),
  );
}

export function preferCompactTranscriptPath(filePath, { enforceContainment = true } = {}) {
  if (!filePath || typeof filePath !== 'string') return null;
  const trimmed = filePath.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  try {
    if (basename(trimmed).toLowerCase() === 'transcript_full.jsonl') {
      const sibling = join(dirname(trimmed), 'transcript.jsonl');
      if (existsSync(sibling)) {
        if (!enforceContainment) {
          candidate = sibling;
        } else {
          const safeSibling = resolveContainedBrainFile(sibling, { ext: '.jsonl' });
          if (safeSibling) return safeSibling;
        }
      }
    }
  } catch {
    // ignore
  }
  if (!enforceContainment) return candidate;
  const safeDirect = resolveContainedBrainFile(candidate, { ext: '.jsonl' });
  if (safeDirect) return safeDirect;
  // If candidate already exists on disk (including a symlink/junction escaping BRAIN_DIRS),
  // NEVER fall back to requireExists: false — reject it strictly!
  try {
    lstatSync(candidate);
    return null;
  } catch {
    // Non-existent path passed before file flush (e.g. brand-new Turn 1 hook):
    // still enforce strict canonical brain containment without allowing escapes.
    return resolveContainedBrainPath(candidate, { ext: '.jsonl', requireExists: false, expectDir: false });
  }
}

export const COMPACT_CONTINUE_CMD = '/compact';
export const COMPACT_STOP_CMD = '/compact';
export const PENDING_COMPACT_CONTINUE_TTL_MS = 15 * 60 * 1000;

const BASE_DEFAULTS = {
  targetLimit: null, // null = auto (model max context window)
  thresholdAction: 'auto_compact', // 'auto_compact' | 'pause_at_limit' | 'warn_only'
  inlineBarMode: 'turn', // 'turn' | 'step' | 'off'
  autoOpenOnNewChat: true, // global: auto-open side panel on Turn 1 of every new root chat
  autoCheckUpdates: null, // global: null = smart default (ON for GitHub install, OFF for Marketplace), or explicit boolean
  language: 'auto', // global: 'auto' (sync Antigravity hostLocale -> fallback 'en') | one of 15 supported codes
  hostLocale: '', // global: last observed hostContext.locale from Antigravity
};

const MS_5H = 5 * 3600 * 1000;
const MS_7D = 7 * 24 * 3600 * 1000;

const envCache = new Map(); // normalized key -> { at, data } (LRU cap 16)
const ENV_CACHE_TTL_MS = 15_000;
const ENV_CACHE_MAX = 16;
const transcriptParseCache = new Map(); // path -> { mtimeMs, size, parsed } (LRU cap 16)
const quickHeaderCache = new Map(); // path -> { mtimeMs, size, data } (LRU cap 100)
const usageFileCache = new Map(); // path -> { mtimeMs, size, data } (LRU cap 600)
const subagentInspectCache = new Map(); // path -> { mtimeMs, size, data } (LRU cap 128)
let brainDirsListCache = { at: 0, entries: [] };
const BRAIN_DIRS_TTL_MS = 8_000;
let rollingUsageCache = { at: 0, lang: '', data: null };
const ROLLING_USAGE_TTL_MS = 10_000;

let atomicWriteSeq = 0;
const SLEEP_SAB = typeof SharedArrayBuffer === 'function' ? new SharedArrayBuffer(4) : null;
const SLEEP_I32 = SLEEP_SAB ? new Int32Array(SLEEP_SAB) : null;

function sleepSyncMs(ms) {
  const dur = Math.max(1, Math.min(250, Math.round(ms)));
  if (SLEEP_I32) {
    try {
      Atomics.wait(SLEEP_I32, 0, 0, dur);
      return;
    } catch {
      // fall through
    }
  }
  const end = Date.now() + dur;
  while (Date.now() < end) {
    // bounded fallback
  }
}

function isRetryableFsErr(err) {
  const code = err && err.code;
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES' || code === 'EAGAIN';
}

function lruGet(map, key) {
  if (!map.has(key)) return undefined;
  const val = map.get(key);
  map.delete(key);
  map.set(key, val);
  return val;
}

function lruSet(map, key, val, maxSize) {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, val);
}

function ensureStateDir() {
  if (!existsSync(STATE_DIR)) {
    mkdirSync(STATE_DIR, { recursive: true });
  }
}

function resolveStateReadFile(relPath) {
  const primary = join(STATE_DIR, relPath);
  if (existsSync(primary)) return primary;
  for (const legacyDir of LEGACY_STATE_READ_DIRS) {
    const candidate = join(legacyDir, relPath);
    if (existsSync(candidate)) return candidate;
  }
  return primary;
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function withDirFileLock(lockDir, lockKey, fn, { timeoutMs = 6000, staleMs = 15000 } = {}) {
  const safeKey = String(lockKey || 'default').replace(/[^a-zA-Z0-9._-]/g, '_');
  const lockPath = join(lockDir, `${safeKey}.lock`);
  const deadline = Date.now() + timeoutMs;
  let acquired = false;
  let lastErr = null;

  mkdirSync(lockDir, { recursive: true });

  while (Date.now() <= deadline) {
    let fd = null;
    try {
      fd = openSync(lockPath, 'wx');
      const token = JSON.stringify({ pid: process.pid, at: Date.now() });
      writeFileSync(fd, token, 'utf8');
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
          let stale = Date.now() - st.mtimeMs > staleMs;
          if (!stale && Date.now() - st.mtimeMs > 1000) {
            try {
              const meta = JSON.parse(readFileSync(lockPath, 'utf8'));
              if (meta && Number.isInteger(meta.pid) && !isPidAlive(meta.pid)) {
                stale = true;
              }
            } catch {
              // lock file may still be half-written; wait
            }
          }
          if (stale) {
            try {
              unlinkSync(lockPath);
              continue;
            } catch {
              // lost stale-cleanup race
            }
          }
        } catch {
          // lock disappeared between EEXIST and statSync
          continue;
        }
        sleepSyncMs(6 + Math.floor(Math.random() * 14));
        continue;
      }
      if (isRetryableFsErr(err)) {
        sleepSyncMs(10 + Math.floor(Math.random() * 15));
        continue;
      }
      throw err;
    }
  }

  if (!acquired) {
    throw lastErr || new Error(`Timed out acquiring state lock: ${safeKey}`);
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

export function withStateLock(lockKey, fn, opts = {}) {
  return withDirFileLock(join(STATE_DIR, '.locks'), lockKey, fn, opts);
}

export function readJsonSafe(filePath, fallback, { throwOnParseError = false } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      if (!existsSync(filePath)) return fallback;
      const raw = readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
      return JSON.parse(raw);
    } catch (err) {
      if (err && err.code === 'ENOENT') return fallback;
      lastErr = err;
      const retryable = isRetryableFsErr(err) || err instanceof SyntaxError;
      if (retryable && attempt < 4) {
        sleepSyncMs(12 * (attempt + 1));
        continue;
      }
      break;
    }
  }
  if (throwOnParseError && lastErr) {
    throw lastErr;
  }
  return fallback;
}

export function writeJsonAtomic(filePath, data, { throwOnError = false } = {}) {
  ensureStateDir();
  const parentDir = dirname(filePath);
  if (!existsSync(parentDir)) {
    mkdirSync(parentDir, { recursive: true });
  }
  const payload = JSON.stringify(data, null, 2);
  const nonce = `${process.pid}.${Date.now()}.${++atomicWriteSeq}.${Math.random().toString(36).slice(2, 8)}`;
  const tmpPath = `${filePath}.${nonce}.tmp`;
  let renamed = false;
  let lastErr = null;
  try {
    writeFileSync(tmpPath, payload, 'utf8');
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        renameSync(tmpPath, filePath);
        renamed = true;
        break;
      } catch (err) {
        lastErr = err;
        if (isRetryableFsErr(err) && attempt < 4) {
          sleepSyncMs(15 * (attempt + 1));
          continue;
        }
        break;
      }
    }
  } catch (err) {
    lastErr = err;
  } finally {
    if (!renamed) {
      try {
        if (existsSync(tmpPath)) unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
    }
  }
  if (!renamed && throwOnError) {
    throw lastErr || new Error(`Atomic write failed for ${basename(filePath)}`);
  }
  return renamed;
}

function normalizePrefBlock(raw, fallback = BASE_DEFAULTS, { includeGlobal = false } = {}) {
  const obj = raw && typeof raw === 'object' ? raw : {};

  let thresholdAction = obj.thresholdAction;
  if (!['auto_compact', 'pause_at_limit', 'warn_only'].includes(thresholdAction)) {
    if (obj.autoCompactMode === 'off') thresholdAction = 'warn_only';
    else if (obj.autoCompactMode === 'pause_only') thresholdAction = 'pause_at_limit';
    else thresholdAction = fallback.thresholdAction;
  }

  let targetLimit = fallback.targetLimit;
  if ('targetLimit' in obj) {
    if (obj.targetLimit === null || obj.targetLimit === undefined || obj.targetLimit === '' || obj.targetLimit === 0) {
      targetLimit = null;
    } else {
      const n = Number(obj.targetLimit);
      if (Number.isFinite(n) && n >= 32_000 && n <= 2_097_152) {
        targetLimit = Math.round(n);
      }
    }
  }

  const inlineBarMode = ['turn', 'step', 'off'].includes(obj.inlineBarMode)
    ? obj.inlineBarMode
    : fallback.inlineBarMode;

  if (includeGlobal) {
    const fallbackAutoOpen =
      typeof fallback.autoOpenOnNewChat === 'boolean'
        ? fallback.autoOpenOnNewChat
        : BASE_DEFAULTS.autoOpenOnNewChat;
    const autoOpenOnNewChat =
      typeof obj.autoOpenOnNewChat === 'boolean' ? obj.autoOpenOnNewChat : fallbackAutoOpen;
    const fallbackAutoUpdate =
      typeof fallback.autoCheckUpdates === 'boolean' || fallback.autoCheckUpdates === null
        ? fallback.autoCheckUpdates
        : BASE_DEFAULTS.autoCheckUpdates;
    const autoCheckUpdates =
      typeof obj.autoCheckUpdates === 'boolean'
        ? obj.autoCheckUpdates
        : obj.autoCheckUpdates === null
          ? null
          : fallbackAutoUpdate;
    const fallbackLang = isValidPrefLanguage(fallback.language) ? fallback.language : BASE_DEFAULTS.language;
    const language = isValidPrefLanguage(obj.language) ? obj.language : fallbackLang;
    const fallbackHostLocale = typeof fallback.hostLocale === 'string' ? fallback.hostLocale : '';
    const hostLocale =
      typeof obj.hostLocale === 'string' && obj.hostLocale.trim().length <= 32
        ? obj.hostLocale.trim()
        : fallbackHostLocale;
    return {
      targetLimit,
      thresholdAction,
      inlineBarMode,
      autoOpenOnNewChat,
      autoCheckUpdates,
      language,
      hostLocale,
    };
  }

  return { targetLimit, thresholdAction, inlineBarMode };
}

function resolvePrefsSourceCandidate({ throwOnPrimaryParseError = false } = {}) {
  if (ENV_OVERRIDE_STATE_DIR) {
    return {
      path: PREFS_FILE,
      data: readJsonSafe(PREFS_FILE, null, { throwOnParseError: throwOnPrimaryParseError && existsSync(PREFS_FILE) }),
    };
  }

  // Cross-surface sync (P2-06): compare primary STATE_DIR/prefs.json with SHARED_STATE_DIR/prefs.json
  // and pick whichever was saved most recently (monotonic updatedAtMs, falling back to mtimeMs; STATE_DIR wins ties).
  // Legacy v3.4.0 .state dirs remain read-only migration fallbacks when neither primary nor shared exists.
  const primaryExists = existsSync(PREFS_FILE);
  const primaryData = primaryExists
    ? readJsonSafe(PREFS_FILE, null, { throwOnParseError: throwOnPrimaryParseError })
    : null;

  const sharedPath = join(SHARED_STATE_DIR, 'prefs.json');
  const sharedDiffers = sharedPath !== PREFS_FILE;
  const sharedExists = sharedDiffers && existsSync(sharedPath);
  const sharedData = sharedExists ? readJsonSafe(sharedPath, null) : null;

  if (primaryData && sharedData) {
    const pTs = Number(primaryData.updatedAtMs) || 0;
    const sTs = Number(sharedData.updatedAtMs) || 0;
    if (sTs > pTs) {
      return { path: sharedPath, data: sharedData };
    }
    if (pTs === 0 && sTs === 0) {
      try {
        if (statSync(sharedPath).mtimeMs > statSync(PREFS_FILE).mtimeMs) {
          return { path: sharedPath, data: sharedData };
        }
      } catch {
        // fall through to primary
      }
    }
    return { path: PREFS_FILE, data: primaryData };
  }
  if (primaryData) return { path: PREFS_FILE, data: primaryData };
  if (sharedData) return { path: sharedPath, data: sharedData };

  for (const legacyDir of LEGACY_STATE_READ_DIRS) {
    if (legacyDir === SHARED_STATE_DIR) continue;
    const candidate = join(legacyDir, 'prefs.json');
    if (existsSync(candidate)) {
      const legacyData = readJsonSafe(candidate, null, { throwOnParseError: throwOnPrimaryParseError });
      if (legacyData && typeof legacyData === 'object') {
        return { path: candidate, data: legacyData };
      }
    }
  }
  return { path: PREFS_FILE, data: null };
}

function mirrorPrefsToSharedIfNeeded(store) {
  if (ENV_OVERRIDE_STATE_DIR) return;
  const sharedPrefs = join(SHARED_STATE_DIR, 'prefs.json');
  if (sharedPrefs === PREFS_FILE) return;
  try {
    withDirFileLock(join(SHARED_STATE_DIR, '.locks'), 'prefs', () => {
      writeJsonAtomic(sharedPrefs, store, { throwOnError: false });
    });
  } catch {
    // Best-effort cross-surface mirror; primary STATE_DIR/prefs.json write already succeeded
  }
}

export function loadPrefsStore({ throwOnParseError = false } = {}) {
  const { data: saved } = resolvePrefsSourceCandidate({ throwOnPrimaryParseError: throwOnParseError });
  const emptyPerConv = Object.create(null);
  if (!saved || typeof saved !== 'object') {
    return { defaults: { ...BASE_DEFAULTS }, perConversation: emptyPerConv, updatedAtMs: 0 };
  }
  const updatedAtMs = Number(saved.updatedAtMs) || 0;
  // Support clean migration from v2.1.0 flat prefs.json
  if (saved.defaults && typeof saved.defaults === 'object') {
    const defaults = normalizePrefBlock(saved.defaults, BASE_DEFAULTS, { includeGlobal: true });
    const perConversation = Object.create(null);
    if (saved.perConversation && typeof saved.perConversation === 'object') {
      for (const [cid, block] of Object.entries(saved.perConversation)) {
        if (isValidConvId(cid) && block && typeof block === 'object') {
          perConversation[cid] = normalizePrefBlock(block, defaults);
        }
      }
    }
    return { defaults, perConversation, updatedAtMs };
  }
  return {
    defaults: normalizePrefBlock(saved, BASE_DEFAULTS, { includeGlobal: true }),
    perConversation: emptyPerConv,
    updatedAtMs,
  };
}

export function loadPrefs(conversationId = null) {
  const store = loadPrefsStore();
  const resolvedLanguage = resolveLanguage(store.defaults.language, store.defaults.hostLocale);
  if (isValidConvId(conversationId) && Object.hasOwn(store.perConversation, conversationId)) {
    return {
      ...store.defaults,
      ...store.perConversation[conversationId],
      autoOpenOnNewChat: store.defaults.autoOpenOnNewChat,
      autoCheckUpdates: store.defaults.autoCheckUpdates,
      language: store.defaults.language,
      hostLocale: store.defaults.hostLocale,
      resolvedLanguage,
      isCustomForConversation: true,
    };
  }
  return {
    ...store.defaults,
    resolvedLanguage,
    isCustomForConversation: false,
  };
}

export function savePrefs(patch, { conversationId = null, saveAsDefault = false } = {}) {
  if (conversationId !== null && conversationId !== undefined && conversationId !== '' && !isValidConvId(conversationId)) {
    throw new Error('Invalid conversationId');
  }
  const validConvId = isValidConvId(conversationId) ? conversationId : null;

  let shouldResetGuard = false;
  let mirroredStore = null;
  const result = withStateLock('prefs', () => {
    const readPath = resolveStateReadFile('prefs.json');
    // Never wipe existing prefs.json on transient read/parse failure
    const store = loadPrefsStore({ throwOnParseError: existsSync(PREFS_FILE) || existsSync(readPath) });
    const nextUpdatedAtMs = Math.max(Date.now(), (Number(store.updatedAtMs) || 0) + 1);
    store.updatedAtMs = nextUpdatedAtMs;

    const hasAutoOpen = Boolean(patch && typeof patch.autoOpenOnNewChat === 'boolean');
    const hasAutoCheckUpdates = Boolean(
      patch && (typeof patch.autoCheckUpdates === 'boolean' || patch.autoCheckUpdates === null),
    );
    const hasLanguage = Boolean(patch && isValidPrefLanguage(patch.language));
    const hasHostLocale = Boolean(
      patch && typeof patch.hostLocale === 'string' && patch.hostLocale.trim().length <= 32,
    );
    const hasGlobalPatch = hasAutoOpen || hasAutoCheckUpdates || hasLanguage || hasHostLocale;
    const hasPerChatPatch = Boolean(
      patch && ('targetLimit' in patch || 'thresholdAction' in patch || 'inlineBarMode' in patch),
    );

    // Global-only update (autoOpenOnNewChat / autoCheckUpdates / language / hostLocale): update store.defaults without touching per-conversation overrides or guard cycles
    if (hasGlobalPatch && !hasPerChatPatch && !saveAsDefault) {
      store.defaults = {
        ...store.defaults,
        ...(hasAutoOpen ? { autoOpenOnNewChat: patch.autoOpenOnNewChat } : {}),
        ...(hasAutoCheckUpdates ? { autoCheckUpdates: patch.autoCheckUpdates } : {}),
        ...(hasLanguage ? { language: patch.language } : {}),
        ...(hasHostLocale ? { hostLocale: patch.hostLocale.trim() } : {}),
      };
      writeJsonAtomic(PREFS_FILE, store, { throwOnError: true });
      mirroredStore = store;
      return loadPrefs(validConvId);
    }

    if (hasGlobalPatch) {
      store.defaults = {
        ...store.defaults,
        ...(hasAutoOpen ? { autoOpenOnNewChat: patch.autoOpenOnNewChat } : {}),
        ...(hasAutoCheckUpdates ? { autoCheckUpdates: patch.autoCheckUpdates } : {}),
        ...(hasLanguage ? { language: patch.language } : {}),
        ...(hasHostLocale ? { hostLocale: patch.hostLocale.trim() } : {}),
      };
    }

    const base =
      validConvId && Object.hasOwn(store.perConversation, validConvId)
        ? store.perConversation[validConvId]
        : store.defaults;

    const mergedRaw = { ...base };
    if (patch && 'targetLimit' in patch) mergedRaw.targetLimit = patch.targetLimit;
    if (patch && 'thresholdAction' in patch) mergedRaw.thresholdAction = patch.thresholdAction;
    if (patch && 'inlineBarMode' in patch) mergedRaw.inlineBarMode = patch.inlineBarMode;

    const normalized = normalizePrefBlock(mergedRaw, store.defaults);
    const resolvedLanguage = resolveLanguage(store.defaults.language, store.defaults.hostLocale);

    if (validConvId && !saveAsDefault) {
      const prev = Object.hasOwn(store.perConversation, validConvId)
        ? store.perConversation[validConvId]
        : store.defaults;
      shouldResetGuard =
        prev.targetLimit !== normalized.targetLimit || prev.thresholdAction !== normalized.thresholdAction;

      // LRU refresh: move updated key to end before enforcing 60-entry cap
      delete store.perConversation[validConvId];
      store.perConversation[validConvId] = normalized;

      const keys = Object.keys(store.perConversation);
      if (keys.length > 60) {
        for (const k of keys.slice(0, keys.length - 60)) {
          delete store.perConversation[k];
        }
      }

      writeJsonAtomic(PREFS_FILE, store, { throwOnError: true });
      mirroredStore = store;
      return {
        ...normalized,
        autoOpenOnNewChat: store.defaults.autoOpenOnNewChat,
        autoCheckUpdates: store.defaults.autoCheckUpdates,
        language: store.defaults.language,
        hostLocale: store.defaults.hostLocale,
        resolvedLanguage,
        isCustomForConversation: true,
      };
    }

    // Saving global defaults (NEVER reset guard cycles of unrelated open conversations!)
    store.defaults = {
      ...normalized,
      autoOpenOnNewChat: store.defaults.autoOpenOnNewChat,
      autoCheckUpdates: store.defaults.autoCheckUpdates,
      language: store.defaults.language,
      hostLocale: store.defaults.hostLocale,
    };
    if (validConvId) {
      delete store.perConversation[validConvId];
      store.perConversation[validConvId] = normalized;
      const keys = Object.keys(store.perConversation);
      if (keys.length > 60) {
        for (const k of keys.slice(0, keys.length - 60)) {
          delete store.perConversation[k];
        }
      }
      shouldResetGuard = true;
    }
    writeJsonAtomic(PREFS_FILE, store, { throwOnError: true });
    mirroredStore = store;
    return {
      ...normalized,
      autoOpenOnNewChat: store.defaults.autoOpenOnNewChat,
      autoCheckUpdates: store.defaults.autoCheckUpdates,
      language: store.defaults.language,
      hostLocale: store.defaults.hostLocale,
      resolvedLanguage,
      isCustomForConversation: Boolean(validConvId),
    };
  });

  if (mirroredStore) {
    mirrorPrefsToSharedIfNeeded(mirroredStore);
  }
  if (validConvId && shouldResetGuard) {
    resetGuardCycle(validConvId);
  }
  return result;
}

function convStatePath(convId) {
  if (!isValidConvId(convId)) return null;
  return join(CONV_STATE_DIR, `${convId}.json`);
}

function pruneConvStateFiles(maxKeep = 60) {
  try {
    if (!existsSync(CONV_STATE_DIR)) return;
    const files = [];
    for (const entry of readdirSync(CONV_STATE_DIR, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const full = join(CONV_STATE_DIR, entry.name);
      try {
        files.push({ full, mtimeMs: statSync(full).mtimeMs });
      } catch {
        // ignore concurrent unlink
      }
    }
    if (files.length <= maxKeep) return;
    files.sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const item of files.slice(maxKeep)) {
      try {
        unlinkSync(item.full);
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

function sanitizeConvStateRecord(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const clean = { ...obj };
  // P1-06: Scrub legacy prompt fields on EVERY read, migration, and write path
  delete clean.lastUserInput;
  delete clean.userPrompt;
  delete clean.rawPrompt;
  return clean;
}

export function loadConvState(convId) {
  if (!isValidConvId(convId)) return null;
  const rel = join('conv', `${convId}.json`);
  const p = resolveStateReadFile(rel);
  if (p && existsSync(p)) {
    const data = readJsonSafe(p, null);
    if (data && typeof data === 'object') return sanitizeConvStateRecord(data);
  }
  const legacyPath = resolveStateReadFile('sessions.json');
  const legacy = readJsonSafe(legacyPath, null);
  const legacySess =
    legacy && legacy.sessions && typeof legacy.sessions === 'object' && Object.hasOwn(legacy.sessions, convId)
      ? legacy.sessions[convId]
      : null;
  return legacySess && typeof legacySess === 'object' ? sanitizeConvStateRecord(legacySess) : null;
}

function saveConvState(convId, stateObj, { throwOnError = false } = {}) {
  const p = convStatePath(convId);
  if (!p) return false;
  const isNew = !existsSync(p);
  const cleanState = sanitizeConvStateRecord(stateObj);
  const ok = writeJsonAtomic(p, cleanState, { throwOnError });
  if (ok && isNew) {
    pruneConvStateFiles(60);
  }
  return ok;
}

function updateConvStateLocked(convId, mutator, { throwOnError = false } = {}) {
  if (!isValidConvId(convId)) return { ok: false, state: null };
  try {
    return withStateLock(`conv-${convId}`, () => {
      const prev = loadConvState(convId);
      const next = mutator(prev ? sanitizeConvStateRecord(prev) : null);
      if (next === null || next === undefined) {
        return { ok: false, skipped: true, state: prev };
      }
      const cleanNext = sanitizeConvStateRecord(next);
      const saved = saveConvState(convId, cleanNext, { throwOnError });
      return { ok: saved, state: saved ? cleanNext : prev };
    });
  } catch (err) {
    if (throwOnError) throw err;
    return { ok: false, state: null, error: err?.message || String(err) };
  }
}

export function loadSessionsState() {
  const sessions = Object.create(null);
  let activeConversationId = null;

  const stateDirsReadOrder = [...LEGACY_STATE_READ_DIRS.slice().reverse(), STATE_DIR];
  for (const dir of stateDirsReadOrder) {
    const legacy = readJsonSafe(join(dir, 'sessions.json'), null);
    if (legacy && typeof legacy === 'object') {
      if (isValidConvId(legacy.activeConversationId)) {
        activeConversationId = legacy.activeConversationId;
      }
      if (legacy.sessions && typeof legacy.sessions === 'object') {
        for (const [cid, sess] of Object.entries(legacy.sessions)) {
          if (isValidConvId(cid) && sess && typeof sess === 'object') {
            sessions[cid] = sanitizeConvStateRecord(sess);
          }
        }
      }
    }
    const convDir = join(dir, 'conv');
    if (existsSync(convDir)) {
      try {
        for (const entry of readdirSync(convDir, { withFileTypes: true })) {
          if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
          const cid = entry.name.slice(0, -5);
          if (!isValidConvId(cid)) continue;
          const data = readJsonSafe(join(convDir, entry.name), null);
          if (data && typeof data === 'object') {
            sessions[cid] = sanitizeConvStateRecord(data);
          }
        }
      } catch {
        // ignore
      }
    }
    const activeDoc = readJsonSafe(join(dir, 'active.json'), null);
    if (activeDoc && isValidConvId(activeDoc.activeConversationId)) {
      activeConversationId = activeDoc.activeConversationId;
    }
  }

  return { activeConversationId, sessions };
}

export function recordHookEvent(payload, { isChild = false, parentConvId = null, allowActiveUpdate = !isChild } = {}) {
  const convId = payload?.conversationId || payload?.sessionId;
  if (!isValidConvId(convId)) return null;
  const safeParentConvId = isChild && isValidConvId(parentConvId) && parentConvId !== convId ? parentConvId : null;

  const res = updateConvStateLocked(convId, (existing) => {
    const prev = existing || {};
    const workspacePaths =
      Array.isArray(payload.workspacePaths) && payload.workspacePaths.length > 0
        ? payload.workspacePaths
        : prev.workspacePaths || (payload.cwd ? [payload.cwd] : []);

    const rawTranscript = payload.transcriptPath || prev.transcriptPath || findTranscriptByConvId(convId) || '';
    const safeTranscript = rawTranscript ? preferCompactTranscriptPath(rawTranscript) || '' : '';

    const updated = {
      ...prev,
      conversationId: convId,
      workspacePaths,
      cwd: payload.cwd || prev.cwd || workspacePaths[0] || '',
      transcriptPath: safeTranscript,
      artifactDirectoryPath: payload.artifactDirectoryPath || prev.artifactDirectoryPath || '',
      modelName:
        payload.modelName && payload.modelName !== 'auto'
          ? payload.modelName
          : prev.modelName || payload.modelName || '',
      lastEvent: payload.hookEventName || prev.lastEvent || '',
      invocationNum: typeof payload.invocationNum === 'number' ? payload.invocationNum : prev.invocationNum,
      ...(isChild ? { isChild: true, isChildVerified: true } : {}),
      ...(safeParentConvId ? { parentConversationId: safeParentConvId } : {}),
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };
    // Never persist raw user prompts into .state/conv/<id>.json (privacy hygiene)
    delete updated.lastUserInput;
    return updated;
  });

  if (!isChild && allowActiveUpdate && res.ok && res.state) {
    try {
      withStateLock('active', () => {
        const curActive = readJsonSafe(ACTIVE_SESSION_FILE, null);
        const now = Date.now();
        if (!curActive || curActive.activeConversationId !== convId || now - (curActive.updatedAtMs || 0) > 15_000) {
          writeJsonAtomic(ACTIVE_SESSION_FILE, {
            activeConversationId: convId,
            updatedAt: res.state.updatedAt,
            updatedAtMs: now,
          });
        }
      });
    } catch {
      // non-fatal active pointer lock error
    }
  }

  return res.state;
}

export function markInlineBarShown(convId, markerKey) {
  if (!isValidConvId(convId)) return false;
  const res = updateConvStateLocked(convId, (existing) => {
    const prev = existing || { conversationId: convId, updatedAtMs: Date.now() };
    if (prev.lastInlineBarKey === markerKey) return null;
    prev.lastInlineBarKey = markerKey;
    return prev;
  });
  return Boolean(res.ok);
}

export function markAutoOpenTriggered(
  convId,
  { reason = 'auto_open_turn1', userTurns = null, inputHash = null } = {},
) {
  if (!isValidConvId(convId)) return false;
  const res = updateConvStateLocked(convId, (existing) => {
    const prev = existing || { conversationId: convId, updatedAtMs: Date.now() };
    const now = Date.now();
    const prevAttempts = Number(prev.autoOpenAttempts) || 0;
    const normalizedReason = String(reason || 'auto_open_turn1');
    prev.autoOpenFirstTriggeredAt = prev.autoOpenFirstTriggeredAt || now;
    prev.autoOpenTriggeredAt = now;
    prev.autoOpenTriggeredAtIso = new Date(now).toISOString();
    prev.autoOpenAttempts = prevAttempts + 1;
    prev.autoOpenReason = normalizedReason;
    if (normalizedReason === 'auto_open_retry_in_turn') {
      const prevInTurn = Number.isFinite(Number(prev.autoOpenInTurnRetries))
        ? Number(prev.autoOpenInTurnRetries)
        : Math.max(0, prevAttempts - 1);
      prev.autoOpenInTurnRetries = prevInTurn + 1;
    } else if (normalizedReason === 'auto_open_retry_user_turn') {
      const prevUserTurn = Number.isFinite(Number(prev.autoOpenUserTurnRetries))
        ? Number(prev.autoOpenUserTurnRetries)
        : 0;
      prev.autoOpenUserTurnRetries = prevUserTurn + 1;
    } else if (normalizedReason === 'auto_open_turn1') {
      prev.autoOpenInTurnRetries = 0;
      prev.autoOpenUserTurnRetries = 0;
    }
    if (Number.isFinite(Number(userTurns)) && Number(userTurns) >= 0) {
      const prevUt = Number.isFinite(Number(prev.autoOpenLastUserTurns))
        ? Number(prev.autoOpenLastUserTurns)
        : 0;
      prev.autoOpenLastUserTurns = Math.max(prevUt, Math.floor(Number(userTurns)));
    }
    if (typeof inputHash === 'string' && /^[a-f0-9]{16}$/.test(inputHash)) {
      prev.autoOpenLastInputHash = inputHash;
    }
    return prev;
  });
  return Boolean(res.ok);
}

export function markPanelConnected(convId, { surface } = {}) {
  if (!isValidConvId(convId)) return false;
  if (surface !== 'aux_pane') return false;
  const res = updateConvStateLocked(convId, (existing) => {
    if (!existing || existing.panelConnectedAt) return null;
    const now = Date.now();
    existing.panelConnectedAt = now;
    existing.panelConnectedAtIso = new Date(now).toISOString();
    existing.panelConnectedSurface = 'aux_pane';
    return existing;
  });
  return Boolean(res.ok);
}

// ---------- Threshold Guard State & History ----------

export function loadGuardHistory() {
  const readPath = resolveStateReadFile('guard-history.json');
  const hist = readJsonSafe(readPath, []);
  return Array.isArray(hist) ? hist : [];
}

export function appendGuardHistory(entry) {
  try {
    return withStateLock('guard-history', () => {
      const hist = loadGuardHistory();
      hist.unshift({
        at: new Date().toISOString(),
        ...entry,
      });
      return writeJsonAtomic(GUARD_HISTORY_FILE, hist.slice(0, 40));
    });
  } catch {
    return false;
  }
}

export function getGuardCycle(convId) {
  if (!isValidConvId(convId)) return null;
  const sess = loadConvState(convId);
  return sess?.guardCycle || null;
}

export function setGuardActionState(convId, { cycleKey, tokens, limit, workspaceName, actionType }) {
  if (!isValidConvId(convId)) return false;
  const res = updateConvStateLocked(convId, (existing) => {
    const sess = existing || { conversationId: convId, updatedAtMs: Date.now() };
    const now = Date.now();
    const prev = sess.guardCycle && sess.guardCycle.cycleKey === cycleKey ? sess.guardCycle : {};
    sess.guardCycle = {
      ...prev,
      cycleKey,
      limit,
      ...(actionType === 'paused_at_limit'
        ? { pausedAt: now, pausedAtIso: new Date(now).toISOString(), pausedTokens: tokens }
        : { softGuidedAt: now, softGuidedAtIso: new Date(now).toISOString(), softGuidedTokens: tokens }),
    };
    delete sess.compactCycle;
    return sess;
  });
  appendGuardHistory({
    conversationId: convId,
    workspaceName: workspaceName || '',
    tokens,
    limit,
    action: actionType,
  });
  return Boolean(res.ok);
}

export function setGuardPaused(convId, opts) {
  return setGuardActionState(convId, { ...opts, actionType: 'paused_at_limit' });
}

export function setGuardSoftGuided(convId, opts) {
  return setGuardActionState(convId, { ...opts, actionType: 'auto_compact_guided' });
}

export function resetGuardCycle(convId) {
  if (!isValidConvId(convId)) return false;
  const res = updateConvStateLocked(convId, (existing) => {
    if (!existing) return null;
    delete existing.guardCycle;
    delete existing.compactCycle;
    return existing;
  });
  return Boolean(res.ok);
}

export function resetAllGuardCycles() {
  const state = loadSessionsState();
  for (const [cid, sess] of Object.entries(state.sessions || {})) {
    if (!isValidConvId(cid) || !sess) continue;
    if (sess.guardCycle || sess.compactCycle) {
      resetGuardCycle(cid);
    }
  }
}

export function setPendingCompactContinue(
  convId,
  { armed = true, language = 'en', ttlMs = PENDING_COMPACT_CONTINUE_TTL_MS, baselineCheckpoints = null, baselineUserTurns = null } = {},
) {
  if (!isValidConvId(convId)) return { ok: false, armed: false, expiresAt: null };
  if (!armed) {
    const res = updateConvStateLocked(convId, (existing) => {
      if (!existing || !existing.pendingCompactContinue) return null;
      delete existing.pendingCompactContinue;
      return existing;
    });
    return { ok: Boolean(res.ok || res.skipped), armed: false, expiresAt: null };
  }

  let baseCps = Number.isFinite(Number(baselineCheckpoints)) && baselineCheckpoints !== null ? Number(baselineCheckpoints) : null;
  let baseTurns = Number.isFinite(Number(baselineUserTurns)) && baselineUserTurns !== null ? Number(baselineUserTurns) : null;
  if (baseCps === null || baseTurns === null) {
    const snap = analyzeConversation({
      conversationId: convId,
      includeRollingUsage: false,
      includeEnv: false,
      includeRecent: false,
    });
    if (baseCps === null) {
      baseCps = (snap.checkpoints || []).filter((c) => !c.implicit).length;
    }
    if (baseTurns === null) {
      baseTurns = Number(snap.exact?.userTurns) || 0;
    }
  }

  const safeLang = resolveLanguage(language, '');
  const safeTtl = Math.max(10_000, Math.min(30 * 60 * 1000, Number(ttlMs) || PENDING_COMPACT_CONTINUE_TTL_MS));
  const now = Date.now();
  const expiresAt = now + safeTtl;

  const res = updateConvStateLocked(convId, (existing) => {
    const sess = existing || { conversationId: convId, updatedAtMs: now };
    sess.pendingCompactContinue = {
      armedAt: now,
      armedAtIso: new Date(now).toISOString(),
      expiresAt,
      baselineCheckpoints: Math.max(0, Math.floor(baseCps)),
      baselineUserTurns: Math.max(0, Math.floor(baseTurns)),
      language: safeLang,
    };
    return sess;
  });
  return { ok: Boolean(res.ok), armed: Boolean(res.ok), expiresAt: res.ok ? expiresAt : null };
}

export function consumePendingCompactContinue(
  convId,
  { outcome = 'consumed', terminationReason = '', checkpointsAfter = null } = {},
) {
  if (!isValidConvId(convId)) return { consumed: false, pending: null };
  let captured = null;
  const res = updateConvStateLocked(convId, (existing) => {
    if (!existing || !existing.pendingCompactContinue || typeof existing.pendingCompactContinue !== 'object') {
      return null;
    }
    captured = { ...existing.pendingCompactContinue };
    delete existing.pendingCompactContinue;
    existing.lastCompactContinue = {
      at: new Date().toISOString(),
      outcome: String(outcome || 'consumed').slice(0, 48),
      terminationReason: String(terminationReason || '').slice(0, 64),
      ...(checkpointsAfter !== null && Number.isFinite(Number(checkpointsAfter))
        ? { checkpointsAfter: Math.max(0, Math.floor(Number(checkpointsAfter))) }
        : {}),
    };
    return existing;
  });
  return { consumed: Boolean(res.ok && captured), pending: res.ok ? captured : null };
}

export function isGuardCycleActive(convId, currentTokens, limit, cycleKey) {
  if (!isValidConvId(convId) || !limit) return null;
  const cycle = getGuardCycle(convId);
  if (!cycle) return null;
  if (cycle.cycleKey !== cycleKey || (currentTokens > 0 && currentTokens < limit * 0.85)) {
    return null;
  }
  return cycle;
}

// Kept for backward compatibility — strictly pure read (no disk writes on poll)
export function syncGuardCycleRecovery(convId, currentTokens, limit, cycleKey) {
  return isGuardCycleActive(convId, currentTokens, limit, cycleKey);
}

// ---------- Brain Discovery, Ground-Truth Swarm/Subagent Readers & Child Detection ----------

function readFileSlice(filePath, offset, length) {
  let fd = null;
  try {
    fd = openSync(filePath, 'r');
    const buf = Buffer.allocUnsafe(length);
    const bytesRead = readSync(fd, buf, 0, length, offset);
    return buf.subarray(0, bytesRead).toString('utf8');
  } catch {
    return '';
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

function decodeFileUriToPath(raw) {
  let s = String(raw || '').trim();
  if (/^file:\/\//i.test(s)) {
    if (/^file:\/\/localhost(?=\/)/i.test(s)) {
      s = s.replace(/^file:\/\/localhost/i, '');
    } else if (/^file:\/\/\//i.test(s)) {
      s = s.replace(/^file:\/\//i, '');
    } else if (/^file:\/\/[a-zA-Z](?::|%3a)(?:[\\/]|$)/i.test(s)) {
      // Windows two-slash drive URI (e.g. file://C:/Users/... or file://c%3A/...) — NOT a UNC network share
      s = s.replace(/^file:\/\//i, '');
    } else {
      // UNC file URI: file://server/share/path -> //server/share/path
      s = `//${s.replace(/^file:\/\//i, '')}`;
    }
    try {
      s = decodeURIComponent(s);
    } catch {
      // ignore malformed percent encoding
    }
    if (/^\/[a-zA-Z]:/.test(s)) s = s.slice(1);
  }
  return s;
}

export function findBrainDirByConvId(convId) {
  if (!isValidConvId(convId)) return null;
  let fallbackDir = null;
  for (const brainRoot of BRAIN_DIRS) {
    const candidate = join(brainRoot, convId);
    const safeDir = resolveContainedBrainDir(candidate);
    if (!safeDir) continue;
    if (existsSync(join(safeDir, '.system_generated'))) return safeDir;
    if (!fallbackDir) fallbackDir = safeDir;
  }
  return fallbackDir;
}

function listBrainTranscriptEntries() {
  const now = Date.now();
  if (brainDirsListCache.at > 0 && now - brainDirsListCache.at < BRAIN_DIRS_TTL_MS) {
    return brainDirsListCache.entries;
  }
  const seen = new Set();
  const entries = [];
  for (const brainRoot of BRAIN_DIRS) {
    if (!existsSync(brainRoot)) continue;
    let dirs = [];
    try {
      dirs = readdirSync(brainRoot, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const d of dirs) {
      const convId = d.name;
      if (seen.has(convId) || !isValidConvId(convId)) continue;
      const safeBrainDir = resolveContainedBrainDir(join(brainRoot, convId));
      if (!safeBrainDir) continue;
      const logsDir = join(safeBrainDir, '.system_generated', 'logs');
      const compactPath = resolveContainedBrainFile(join(logsDir, 'transcript.jsonl'), { ext: '.jsonl' });
      const fullPath = compactPath ? null : resolveContainedBrainFile(join(logsDir, 'transcript_full.jsonl'), { ext: '.jsonl' });
      const tPath = compactPath || fullPath;
      if (!tPath) continue;
      let st;
      try {
        st = statSync(tPath);
      } catch {
        continue;
      }
      seen.add(convId);
      entries.push({
        convId,
        brainRoot,
        brainDir: safeBrainDir,
        transcriptPath: tPath,
        mtimeMs: st.mtimeMs,
        size: st.size,
      });
    }
  }
  brainDirsListCache = { at: now, entries };
  return entries;
}

function readSwarmMembersGroundTruth(convId, brainDirOverride = null) {
  const brainDir = brainDirOverride ? resolveContainedBrainDir(brainDirOverride) : findBrainDirByConvId(convId);
  if (!brainDir) return null;
  const membersFile = resolveContainedBrainFile(join(brainDir, '.system_generated', 'swarm', 'members.json'), {
    ext: '.json',
  });
  if (!membersFile) return null;
  const raw = readJsonSafe(membersFile, null);
  if (!raw || typeof raw !== 'object' || !raw.members || typeof raw.members !== 'object') return null;

  const workers = [];
  for (const [name, m] of Object.entries(raw.members)) {
    if (!m || typeof m !== 'object') continue;
    const cid = String(m.conversation_id || m.conversationId || '');
    const swarmRole = String(m.role || '').toLowerCase();
    // Skip coordinator itself (avoid double counting coordinator as a worker)
    if (swarmRole === 'coordinator' || name === 'coordinator' || (cid && cid === convId)) continue;
    const phase = String(m.phase || m.desired_state || '').toUpperCase();
    const killed = Boolean(m.killed || phase === 'KILLED');
    workers.push({
      name,
      role: name,
      swarmRole: m.role || 'worker',
      conversationId: cid,
      model: String(m.applied_model || m.model || m.desired_model || ''),
      workspaceMode: String(m.workspace_mode || 'inherit'),
      wakeMode: String(m.wake_mode || '').toLowerCase(),
      phase,
      killed,
      waitSince: Number(m.wait_since) || 0,
      lastReadSeq: Number(m.last_read_seq) || 0,
      fromGroundTruth: true,
    });
  }

  return {
    title: typeof raw.title === 'string' ? raw.title : '',
    workers,
  };
}

function readSubagentsGroundTruth(convId, brainDirOverride = null) {
  const brainDir = brainDirOverride ? resolveContainedBrainDir(brainDirOverride) : findBrainDirByConvId(convId);
  if (!brainDir) return [];
  const subDir = resolveContainedBrainDir(join(brainDir, '.system_generated', 'subagents'));
  if (!subDir) return [];
  const items = [];
  try {
    for (const entry of readdirSync(subDir, { withFileTypes: true })) {
      if (!entry.name.endsWith('.json')) continue;
      const subFile = resolveContainedBrainFile(join(subDir, entry.name), { ext: '.json' });
      if (!subFile) continue;
      const raw = readJsonSafe(subFile, null);
      if (!raw || typeof raw !== 'object') continue;
      const cid = String(raw.conversationId || raw.conversation_id || entry.name.slice(0, -5));
      if (!isValidConvId(cid) || cid === convId) continue;
      const desc = raw.subagentDescriptor && typeof raw.subagentDescriptor === 'object' ? raw.subagentDescriptor : {};
      const stateStr = String(raw.state || '').toUpperCase();
      const killed = stateStr.includes('KILLED') || stateStr.includes('DEAD') || stateStr.includes('STOPPED');
      const workspaceUris = Array.isArray(raw.workspaceUris) ? raw.workspaceUris : [];
      items.push({
        conversationId: cid,
        role: String(desc.role || desc.typeName || 'Subagent'),
        typeName: String(desc.typeName || ''),
        state: stateStr,
        killed,
        spawnStepIndex: typeof raw.spawnStepIndex === 'number' ? raw.spawnStepIndex : null,
        workspaceUris,
        fromGroundTruth: true,
      });
    }
  } catch {
    // ignore
  }
  return items;
}

function findParentRegistrationForChild(convId) {
  if (!isValidConvId(convId)) return null;

  const checkParentBrain = (parentId, pBrain) => {
    if (!isValidConvId(parentId) || parentId === convId || !pBrain) return null;
    const subFile = resolveContainedBrainFile(join(pBrain, '.system_generated', 'subagents', `${convId}.json`), {
      ext: '.json',
    });
    if (subFile) return parentId;
    const gtSubs = readSubagentsGroundTruth(parentId, pBrain);
    if (gtSubs.some((s) => s.conversationId === convId)) return parentId;
    const gtSwarm = readSwarmMembersGroundTruth(parentId, pBrain);
    if (gtSwarm && gtSwarm.workers.some((w) => w.conversationId === convId)) return parentId;
    return null;
  };

  // Fast-path 1: check active parent first
  const activeDoc = readJsonSafe(resolveStateReadFile('active.json'), null);
  const activeParent = activeDoc?.activeConversationId;
  if (isValidConvId(activeParent) && activeParent !== convId) {
    const pBrain = findBrainDirByConvId(activeParent);
    const hit = checkParentBrain(activeParent, pBrain);
    if (hit) return hit;
  }

  // Authoritative scan across ALL brain conversation dirs (handles active window switching)
  const visited = new Set([convId]);
  if (activeParent) visited.add(activeParent);
  for (const brainRoot of BRAIN_DIRS) {
    if (!existsSync(brainRoot)) continue;
    let dirs = [];
    try {
      dirs = readdirSync(brainRoot, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const d of dirs) {
      const candidateParent = d.name;
      if (visited.has(candidateParent) || !isValidConvId(candidateParent)) continue;
      visited.add(candidateParent);
      const pBrain = resolveContainedBrainDir(join(brainRoot, candidateParent));
      if (!pBrain) continue;
      const hit = checkParentBrain(candidateParent, pBrain);
      if (hit) return hit;
    }
  }

  return null;
}

function detectChildMetaFromLines(lines) {
  let sawUserInput = false;
  let isChild = false;
  let parentConvId = null;

  const checkSystemText = (text, isRawJson = false) => {
    if (
      text.includes('content=[swarm] ') ||
      text.includes('<swarm_worker>') ||
      (isRawJson && text.includes('\\u003cswarm_worker\\u003e')) ||
      text.includes('Your assignment (recorded on the board as #')
    ) {
      isChild = true;
    }
    const senderMatch = /\[Message\][^\n]*?\bsender=([a-zA-Z0-9_-]{8,64})\b/.exec(text);
    if (senderMatch && senderMatch[1] && !['system', 'user', 'assistant'].includes(senderMatch[1].toLowerCase())) {
      isChild = true;
      if (!parentConvId && isValidConvId(senderMatch[1])) {
        parentConvId = senderMatch[1];
      }
    }
  };

  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      const evType = detectJsonlEventType(trimmed);
      if (evType === 'SYSTEM_MESSAGE') {
        checkSystemText(trimmed, true);
      } else if (evType === 'USER_INPUT') {
        if (!isChild) sawUserInput = true;
        break;
      }
      continue;
    }
    if (obj.type === 'USER_INPUT') {
      if (!isChild) sawUserInput = true;
      break;
    }
    if (obj.type === 'SYSTEM_MESSAGE') {
      const text = typeof obj.content === 'string' ? obj.content : '';
      checkSystemText(text, false);
    }
  }

  return { isChild, parentConvId, sawUserInput };
}

export function classifyConversationRole(convId, transcriptPath = null, { rootConversationId = null } = {}) {
  if (!isValidConvId(convId)) {
    return { role: 'ambiguous', parentConvId: null, reason: 'invalid_conv_id' };
  }

  // Priority 0 (Antigravity App v2.38.0+ / v2.42.0 & CLI v1.5.22+):
  // Hook payload provides authoritative `rootConversationId`. When it differs from `conversationId`,
  // this session is guaranteed to be a child subagent / workflow worker in O(1) without scanning brain dirs.
  const validRootId = isValidConvId(rootConversationId) ? rootConversationId : null;
  if (validRootId && validRootId !== convId) {
    return { role: 'child', parentConvId: validRootId, reason: 'hook_root_conv_id' };
  }

  // Priority 1: Authoritative parent-child registration ALWAYS beats USER_INPUT heuristics
  const registeredParent = findParentRegistrationForChild(convId);
  if (registeredParent) {
    return { role: 'child', parentConvId: registeredParent, reason: 'parent_metadata' };
  }

  const convState = loadConvState(convId);
  if (convState?.isChild === true && convState?.isChildVerified === true) {
    return { role: 'child', parentConvId: convState.parentConversationId || null, reason: 'verified_state' };
  }

  // Priority 2: Verified transcript SYSTEM_MESSAGE markers (never USER_INPUT text!)
  const candidatePath = transcriptPath || convState?.transcriptPath || findTranscriptByConvId(convId);
  const resolvedPath = candidatePath ? preferCompactTranscriptPath(candidatePath) : null;
  const safeFile = resolvedPath ? resolveContainedBrainFile(resolvedPath, { ext: '.jsonl' }) : null;
  if (safeFile) {
    const head = readFileSlice(safeFile, 0, 32_768).replace(/^\uFEFF/, '');
    if (head && head.trim()) {
      const meta = detectChildMetaFromLines(head.split(/\r?\n/));
      if (meta.isChild) {
        return { role: 'child', parentConvId: meta.parentConvId, reason: 'system_message' };
      }
      if (meta.sawUserInput) {
        return { role: 'parent', parentConvId: null, reason: 'user_input' };
      }
      if (validRootId && validRootId === convId) {
        return { role: 'parent', parentConvId: null, reason: 'hook_root_conv_id' };
      }
      return { role: 'ambiguous', parentConvId: null, reason: 'no_user_input_marker' };
    }
  }

  // Turn-1 fast path on Antigravity v2.38.0+ / v2.42.0: transcript may not be flushed yet on invNum=0,
  // but host explicitly confirmed rootConversationId === conversationId (and no parent registration exists).
  if (validRootId && validRootId === convId) {
    return { role: 'parent', parentConvId: null, reason: 'hook_root_conv_id' };
  }

  return { role: 'ambiguous', parentConvId: null, reason: 'transcript_unavailable' };
}

export function isChildConversation(convId, transcriptPath = null) {
  return classifyConversationRole(convId, transcriptPath).role === 'child';
}

// ---------- Rolling 5h & 7d Usage Across ALL Projects on This Machine ----------

function unwrapToolArg(val) {
  if (val === null || val === undefined) return '';
  if (typeof val !== 'string') return String(val);
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      return typeof parsed === 'string' ? parsed : JSON.stringify(parsed);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

function inferProjectFromSinglePath(candidate) {
  if (!candidate) return '';
  const decoded = decodeFileUriToPath(candidate);
  const norm = decoded.replace(/\\/g, '/').replace(/^["'`]+|["'`]+$/g, '').trim();
  const isWin = /^[a-zA-Z]:\//.test(norm);
  const isUnc = !isWin && /^\/\/[^/]+\/[^/]+/.test(norm);
  const isPosix = !isWin && !isUnc && norm.startsWith('/') && !norm.startsWith('//');
  if (!isWin && !isUnc && !isPosix) return '';

  const low = norm.toLowerCase();
  if (
    low.includes('/.gemini/') ||
    low.includes('/appdata/') ||
    low.includes('/windows/') ||
    low.includes('/program files') ||
    low.includes('/programdata/') ||
    low.startsWith('/system/') ||
    low.startsWith('/library/') ||
    low.startsWith('/applications/') ||
    low.startsWith('/private/') ||
    low.startsWith('/usr/') ||
    low.startsWith('/bin/') ||
    low.startsWith('/sbin/') ||
    low.startsWith('/etc/') ||
    low.startsWith('/var/') ||
    low.startsWith('/tmp/') ||
    low.startsWith('/dev/') ||
    low.startsWith('/proc/') ||
    low.startsWith('/sys/')
  ) {
    return '';
  }

  if (isUnc) {
    const uncSub =
      /^\/\/[^/]+\/[^/]+\/(?:Projects|Workspace|Workspaces|Work|Code|Dev|Repos|Repositories|Git|Src)\/([^/]+)/i.exec(
        norm,
      );
    if (uncSub && uncSub[1] && !uncSub[1].startsWith('.')) return uncSub[1];
    const uncDirect = /^\/\/[^/]+\/[^/]+\/([^/]+)/.exec(norm);
    if (uncDirect && uncDirect[1] && !uncDirect[1].startsWith('.') && !uncDirect[1].startsWith('$')) {
      return uncDirect[1];
    }
    return '';
  }

  if (isWin) {
    const oneDriveSub =
      /^[a-zA-Z]:\/Users\/[^/]+\/OneDrive[^/]*\/(?:Desktop|Documents|Projects|Repos|Workspace|Workspaces|Work|Code|src|dev|git)\/([^/]+)/i.exec(
        norm,
      );
    if (oneDriveSub && oneDriveSub[1] && !oneDriveSub[1].startsWith('.')) return oneDriveSub[1];
    const oneDriveDirect = /^[a-zA-Z]:\/Users\/[^/]+\/OneDrive[^/]*\/([^/]+)/i.exec(norm);
    if (
      oneDriveDirect &&
      oneDriveDirect[1] &&
      !oneDriveDirect[1].startsWith('.') &&
      !/^(?:Desktop|Documents|Pictures|Attachments|Personal Vault)$/i.test(oneDriveDirect[1])
    ) {
      return oneDriveDirect[1];
    }
    const userSub =
      /^[a-zA-Z]:\/Users\/[^/]+\/(?:Desktop|Documents|Projects|Repos|Workspace|Workspaces|Work|Code|src|dev|git)\/([^/]+)/i.exec(
        norm,
      );
    if (userSub && userSub[1] && !userSub[1].startsWith('.')) return userSub[1];
    const userDirect = /^[a-zA-Z]:\/Users\/[^/]+\/([^/]+)/i.exec(norm);
    if (userDirect && userDirect[1] && !userDirect[1].startsWith('.') && !/^onedrive/i.test(userDirect[1])) {
      return userDirect[1];
    }
    // Never fall through to driveTop ("Users") for unmatched C:/Users/... paths (dotdirs, OneDrive root, etc.)
    if (/^[a-zA-Z]:\/Users(?:\/|$)/i.test(norm)) return '';

    const driveSub =
      /^[a-zA-Z]:\/(?:Projects|Workspace|Workspaces|Work|Code|Dev|Repos|Repositories|Git|Src)\/([^/]+)/i.exec(norm);
    if (driveSub && driveSub[1] && !driveSub[1].startsWith('.')) return driveSub[1];
    const driveTop = /^[a-zA-Z]:\/([^/]+)/.exec(norm);
    if (driveTop && driveTop[1] && !driveTop[1].startsWith('$') && !driveTop[1].startsWith('.')) return driveTop[1];
    return '';
  }

  // POSIX (macOS & Linux): /Users/<name>/..., /home/<name>/..., /Volumes/<disk>/..., /workspace/<proj>
  if (/^\/(?:Users|home)\/[^/]+\/Library(?:\/|$)/i.test(norm)) return '';
  const posixSub =
    /^\/(?:Users|home)\/[^/]+\/(?:Desktop|Documents|Downloads|Projects|Repos|Repositories|Workspace|Workspaces|Work|Code|Developer|src|dev|git)\/([^/]+)/i.exec(
      norm,
    );
  if (posixSub && posixSub[1] && !posixSub[1].startsWith('.')) return posixSub[1];
  const posixDirect = /^\/(?:Users|home)\/[^/]+\/([^/]+)/i.exec(norm);
  if (
    posixDirect &&
    posixDirect[1] &&
    !posixDirect[1].startsWith('.') &&
    !/^(?:Library|Applications|Movies|Music|Pictures|Public)$/i.test(posixDirect[1])
  ) {
    return posixDirect[1];
  }
  const volSub = /^\/Volumes\/[^/]+\/([^/]+)/i.exec(norm);
  if (volSub && volSub[1] && !volSub[1].startsWith('.')) return volSub[1];
  const wsTop = /^\/(?:workspace|workspaces|projects|srv|opt|mnt\/[^/]+)\/([^/]+)/i.exec(norm);
  if (wsTop && wsTop[1] && !wsTop[1].startsWith('.')) return wsTop[1];
  return '';
}

export function inferProjectFromPath(rawPath) {
  if (!rawPath) return '';
  const str = String(rawPath).trim();
  const direct = inferProjectFromSinglePath(str);
  if (direct) return direct;
  // Scan embedded file:// URIs (Windows, localhost, UNC, macOS/Linux)
  const uriMatch = /file:\/\/[^"'\s<>)}\]]+/i.exec(str);
  if (uriMatch) {
    const p = inferProjectFromSinglePath(uriMatch[0]);
    if (p) return p;
  }
  const winMatches = str.match(/[a-zA-Z]:[\\/][^"'\r\n;|&<>)}\]]+/g);
  if (winMatches) {
    for (const m of winMatches) {
      const p = inferProjectFromSinglePath(m);
      if (p) return p;
    }
  }
  const uncMatches = str.match(/\\\\[^\\/\s"']+\\[^\\/\s"']+\\[^"'\r\n;|&<>)}\]]+/g);
  if (uncMatches) {
    for (const m of uncMatches) {
      const p = inferProjectFromSinglePath(m);
      if (p) return p;
    }
  }
  const posixRe = /(?:^|[\s"'(=:])(\/(?:Users|home|Volumes|workspace|workspaces|projects|opt|mnt)\/[^"'\r\n;|&<>)}\]]+)/g;
  let pm;
  while ((pm = posixRe.exec(str)) !== null) {
    const p = inferProjectFromSinglePath(pm[1]);
    if (p) return p;
  }
  return '';
}

function readUsageEntriesCached(rawTranscriptPath) {
  const transcriptPath = resolveContainedBrainFile(preferCompactTranscriptPath(rawTranscriptPath), { ext: '.jsonl' });
  if (!transcriptPath) {
    return { entries: [], inferredProject: '', lastModel: '', isChild: false, parentConvId: null };
  }
  let st;
  try {
    st = statSync(transcriptPath);
  } catch {
    return { entries: [], inferredProject: '', lastModel: '', isChild: false, parentConvId: null };
  }
  const cached = lruGet(usageFileCache, transcriptPath);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size && cached.ino === st.ino) {
    return cached.data;
  }

  const now = Date.now();
  const retainCutoff = now - (MS_7D + 86_400_000); // keep last ~8d so cache stays lean
  const entries = [];
  const projectVotes = new Map();
  let totalVotes = 0;
  let lastModel = '';
  let isChild = false;
  let isForked = false;
  let parentConvId = null;

  try {
    const raw = readFileSync(transcriptPath, 'utf8').replace(/^\uFEFF/, '');
    const lines = raw.split(/\r?\n/);

    const headMeta = detectChildMetaFromLines(lines);
    isChild = headMeta.isChild;
    parentConvId = headMeta.parentConvId;

    for (const line of lines) {
      if (!isForked && line.includes('SYSTEM_MESSAGE') && /Conversation Forked|Forked from/i.test(line)) {
        try {
          const maybeSys = JSON.parse(line);
          if (maybeSys?.type === 'SYSTEM_MESSAGE' && typeof maybeSys.content === 'string' && /Conversation Forked|Forked from/i.test(maybeSys.content)) {
            isForked = true;
          }
        } catch {
          // ignore
        }
      }
      // P2-04: Prefilter by event token substring (immune to nested metadata.type preceding top-level type)
      if (!line.includes('PLANNER_RESPONSE') && !line.includes('CHECKPOINT')) continue;
      try {
        const o = JSON.parse(line);
        if (o.type !== 'PLANNER_RESPONSE' && o.type !== 'CHECKPOINT') continue;
        if (o.model) lastModel = o.model;
        const ts = Date.parse(o.created_at || '');
        if (Number.isFinite(ts) && ts >= retainCutoff) {
          entries.push({
            ts,
            model: o.model || lastModel || '',
            inTok: Number(o.input_tokens) || 0,
            cacheTok: Number(o.cache_read_tokens) || 0,
            outTok: Number(o.output_tokens) || 0,
          });
        }
        if (o.type === 'PLANNER_RESPONSE' && totalVotes < 25 && Array.isArray(o.tool_calls)) {
          for (const tc of o.tool_calls) {
            for (const val of Object.values(tc.args || {})) {
              const unwrapped = unwrapToolArg(val);
              const proj = inferProjectFromPath(unwrapped);
              if (proj) {
                projectVotes.set(proj, (projectVotes.get(proj) || 0) + 1);
                totalVotes++;
              }
            }
          }
        }
      } catch {
        // ignore truncated line
      }
    }
  } catch {
    // ignore read error
  }

  let inferredProject = '';
  let bestVotes = 0;
  for (const [proj, votes] of projectVotes.entries()) {
    if (votes > bestVotes) {
      bestVotes = votes;
      inferredProject = proj;
    }
  }

  const data = { entries, inferredProject, lastModel, isChild, isForked, parentConvId };
  lruSet(usageFileCache, transcriptPath, { mtimeMs: st.mtimeMs, size: st.size, ino: st.ino, data }, 600);
  return data;
}

function finalizeUsageBreakdown(map, totalActive, maxItems = 5, lang = 'en') {
  const arr = Array.from(map.values()).sort((a, b) => b.activeTokens - a.activeTokens);
  const top = arr.slice(0, maxItems);
  const rest = arr.slice(maxItems);
  if (rest.length > 0) {
    const other = {
      name: t(lang, 'otherCount', { n: rest.length }),
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      activeTokens: 0,
      turns: 0,
    };
    for (const r of rest) {
      other.inputTokens += r.inputTokens;
      other.cacheReadTokens += r.cacheReadTokens;
      other.outputTokens += r.outputTokens;
      other.activeTokens += r.activeTokens;
      other.turns += r.turns;
    }
    top.push(other);
  }
  return top.map((b) => ({
    ...b,
    percent: totalActive > 0 ? Math.round((b.activeTokens / totalActive) * 1000) / 10 : 0,
  }));
}

function addBucket(map, name, inTok, cacheTok, outTok, lang = 'en') {
  const key = name || t(lang, 'other');
  let cur = map.get(key);
  if (!cur) {
    cur = { name: key, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, activeTokens: 0, turns: 0 };
    map.set(key, cur);
  }
  cur.inputTokens += inTok;
  cur.cacheReadTokens += cacheTok;
  cur.outputTokens += outTok;
  cur.activeTokens += inTok + outTok;
  cur.turns++;
}

export function computeRollingUsage(lang = 'en') {
  const now = Date.now();
  if (rollingUsageCache.data && rollingUsageCache.lang === lang && now - rollingUsageCache.at < ROLLING_USAGE_TTL_MS) {
    return rollingUsageCache.data;
  }

  const sessionsState = loadSessionsState();
  const knownProjectByConv = new Map();
  for (const [cid, sess] of Object.entries(sessionsState.sessions || {})) {
    const ws = sess?.workspacePaths?.[0] || sess?.cwd || '';
    if (ws) knownProjectByConv.set(cid, extractWorkspaceDisplayName(ws));
  }

  const last5h = {
    inputTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    activeTokens: 0,
    totalProcessedTokens: 0,
    turns: 0,
    conversations: 0,
    oldestTs: null,
    byProject: [],
    byModel: [],
  };
  const last7d = {
    inputTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    activeTokens: 0,
    totalProcessedTokens: 0,
    turns: 0,
    conversations: 0,
    oldestTs: null,
    byProject: [],
    byModel: [],
  };

  const proj5h = new Map();
  const proj7d = new Map();
  const mod5h = new Map();
  const mod7d = new Map();
  const modelLabelCache = new Map();
  const getShortModelLabel = (rawId) => {
    const k = rawId || 'unknown';
    if (!modelLabelCache.has(k)) {
      modelLabelCache.set(k, getModelMeta(k).displayName);
    }
    return modelLabelCache.get(k);
  };

  const brainEntries = listBrainTranscriptEntries().filter((item) => now - item.mtimeMs <= MS_7D + 120_000);

  // Build parent <-> child map from hook state, swarm/members.json & subagents/*.json for accurate project attribution
  const childToParent = new Map();
  const uriProjectByConv = new Map();
  for (const [cid, sess] of Object.entries(sessionsState.sessions || {})) {
    if (sess?.isChild && isValidConvId(sess.parentConversationId) && sess.parentConversationId !== cid) {
      childToParent.set(cid, sess.parentConversationId);
    }
  }
  for (const item of brainEntries) {
    const gtSwarm = readSwarmMembersGroundTruth(item.convId, item.brainDir);
    if (gtSwarm) {
      for (const w of gtSwarm.workers) {
        if (isValidConvId(w.conversationId) && w.conversationId !== item.convId) {
          childToParent.set(w.conversationId, item.convId);
        }
      }
    }
    const gtSubs = readSubagentsGroundTruth(item.convId, item.brainDir);
    for (const s of gtSubs) {
      if (isValidConvId(s.conversationId) && s.conversationId !== item.convId) {
        childToParent.set(s.conversationId, item.convId);
        if (s.workspaceUris && s.workspaceUris.length > 0 && !uriProjectByConv.has(s.conversationId)) {
          const decoded = decodeFileUriToPath(s.workspaceUris[0]);
          const bName = decoded ? extractWorkspaceDisplayName(decoded) : '';
          if (bName) uriProjectByConv.set(s.conversationId, bName);
        }
      }
    }
  }

  // Pass 1: Read cached usage entries and fill parent links from transcript head metadata
  const fileInfoByConv = new Map();
  for (const item of brainEntries) {
    const fileInfo = readUsageEntriesCached(item.transcriptPath);
    fileInfoByConv.set(item.convId, fileInfo);
    if (fileInfo.parentConvId && !childToParent.has(item.convId) && fileInfo.parentConvId !== item.convId) {
      childToParent.set(item.convId, fileInfo.parentConvId);
    }
  }

  const resolveProjectForConv = (cid, depth = 0) => {
    if (depth > 3) return '';
    const parentId = childToParent.get(cid);
    if (parentId) {
      // Attribute child subagent/swarm worker tokens to parent conversation's project first
      const parentProj = resolveProjectForConv(parentId, depth + 1);
      if (parentProj) return parentProj;
      const uriProj = uriProjectByConv.get(cid);
      if (uriProj) return uriProj;
    }
    if (knownProjectByConv.has(cid)) return knownProjectByConv.get(cid);
    const uriProj = uriProjectByConv.get(cid);
    if (uriProj) return uriProj;
    const fi = fileInfoByConv.get(cid);
    if (fi && fi.inferredProject) return fi.inferredProject;
    return '';
  };

  // Process non-forked conversations first so forked branches (Antigravity v2.39.0+) don't double-count copied parent history
  const orderedBrainEntries = brainEntries.slice().sort((a, b) => {
    const fa = fileInfoByConv.get(a.convId)?.isForked ? 1 : 0;
    const fb = fileInfoByConv.get(b.convId)?.isForked ? 1 : 0;
    if (fa !== fb) return fa - fb;
    return (a.mtimeMs || 0) - (b.mtimeMs || 0);
  });
  const seenTurnKeys = new Set();

  for (const item of orderedBrainEntries) {
    const fileInfo = fileInfoByConv.get(item.convId);
    if (!fileInfo) continue;
    const entries = fileInfo.entries || [];
    const isChild = childToParent.has(item.convId) || Boolean(fileInfo.isChild);
    const isForked = Boolean(fileInfo.isForked);
    const projectName = resolveProjectForConv(item.convId) || t(lang, 'otherProject');

    let hit5h = false;
    let hit7d = false;
    const convTurnKeys = [];

    for (const e of entries) {
      const age = now - e.ts;
      // Allow up to 120s negative skew (local clock slightly behind server UTC)
      if (age < -120_000 || age > MS_7D) continue;
      const sig =
        e.inTok + e.cacheTok + e.outTok > 0
          ? `${e.ts}|${e.model}|${e.inTok}|${e.cacheTok}|${e.outTok}`
          : '';
      if (isForked && sig && seenTurnKeys.has(sig)) continue;
      if (sig) convTurnKeys.push(sig);
      const mLabel = getShortModelLabel(e.model);
      hit7d = true;
      last7d.inputTokens += e.inTok;
      last7d.cacheReadTokens += e.cacheTok;
      last7d.outputTokens += e.outTok;
      last7d.turns++;
      addBucket(proj7d, projectName, e.inTok, e.cacheTok, e.outTok, lang);
      addBucket(mod7d, mLabel, e.inTok, e.cacheTok, e.outTok, lang);
      if (last7d.oldestTs === null || e.ts < last7d.oldestTs) last7d.oldestTs = e.ts;

      if (age <= MS_5H) {
        hit5h = true;
        last5h.inputTokens += e.inTok;
        last5h.cacheReadTokens += e.cacheTok;
        last5h.outputTokens += e.outTok;
        last5h.turns++;
        addBucket(proj5h, projectName, e.inTok, e.cacheTok, e.outTok, lang);
        addBucket(mod5h, mLabel, e.inTok, e.cacheTok, e.outTok, lang);
        if (last5h.oldestTs === null || e.ts < last5h.oldestTs) last5h.oldestTs = e.ts;
      }
    }
    for (const sig of convTurnKeys) seenTurnKeys.add(sig);

    // Do not inflate top-level conversation counts with child subagent/swarm worker dirs
    if (!isChild) {
      if (hit5h) last5h.conversations++;
      if (hit7d) last7d.conversations++;
    }
  }

  last5h.activeTokens = last5h.inputTokens + last5h.outputTokens;
  last5h.totalProcessedTokens = last5h.inputTokens + last5h.cacheReadTokens + last5h.outputTokens;
  last5h.nextDecayMs = last5h.oldestTs ? Math.max(0, last5h.oldestTs + MS_5H - now) : 0;
  last5h.byProject = finalizeUsageBreakdown(proj5h, last5h.activeTokens, 5, lang);
  last5h.byModel = finalizeUsageBreakdown(mod5h, last5h.activeTokens, 5, lang);

  last7d.activeTokens = last7d.inputTokens + last7d.outputTokens;
  last7d.totalProcessedTokens = last7d.inputTokens + last7d.cacheReadTokens + last7d.outputTokens;
  last7d.nextDecayMs = last7d.oldestTs ? Math.max(0, last7d.oldestTs + MS_7D - now) : 0;
  last7d.byProject = finalizeUsageBreakdown(proj7d, last7d.activeTokens, 5, lang);
  last7d.byModel = finalizeUsageBreakdown(mod7d, last7d.activeTokens, 5, lang);

  const data = { last5h, last7d, computedAt: new Date(now).toISOString() };
  rollingUsageCache = { at: now, lang, data };
  return data;
}

// ---------- Universal Future-Proof Model Formatter & Orchestrator Detector ----------

const EFFORT_LABELS = {
  xhigh: 'XHigh',
  extra: 'Extra',
  high: 'High',
  medium: 'Medium',
  med: 'Medium',
  low: 'Low',
  max: 'Max',
  thinking: 'Thinking',
  minimal: 'Minimal',
};

const UPPER_TOKENS = new Set([
  'gpt', 'ai', 'api', 'oss', 'xl', 'xxl', 'llm', 'hq', '1m', '2m',
  'v1', 'v2', 'v3', 'v4', 'r1', 'r2', 'r3', 'o1', 'o3', 'o4', 'o5',
]);
const BRAND_CASE = {
  deepseek: 'DeepSeek',
  openai: 'OpenAI',
  qwen: 'Qwen',
  codestral: 'Codestral',
};
const STANDARD_WINDOWS = [200_000, 400_000, 512_000, 1_048_576, 2_097_152, 4_194_304];

function capitalizeToken(tok) {
  const lower = tok.toLowerCase();
  if (BRAND_CASE[lower]) return BRAND_CASE[lower];
  if (UPPER_TOKENS.has(lower) || /^[orv]\d+(?:\.\d+)?$/i.test(tok)) {
    return tok.toUpperCase();
  }
  if (/^\d+(?:\.\d+)*$/.test(tok)) return tok;
  return tok.charAt(0).toUpperCase() + tok.slice(1).toLowerCase();
}

function formatModelParts(rawParts) {
  const parts = [...rawParts];
  // Merge adjacent integer version segments (e.g. ["3", "1"] -> "3.1", ["5", "5"] -> "5.5"), ignoring zero-padded dates
  const merged = [];
  for (let i = 0; i < parts.length; i++) {
    const cur = parts[i];
    const next = parts[i + 1];
    if (
      /^[1-9]\d?$/.test(cur) &&
      next &&
      /^\d{1,2}$/.test(next) &&
      merged.length > 0 &&
      !/^\d/.test(merged[merged.length - 1])
    ) {
      merged.push(`${cur}.${next}`);
      i++;
    } else {
      merged.push(cur);
    }
  }

  const formattedParts = merged.map(capitalizeToken);
  let baseName = '';
  for (let i = 0; i < formattedParts.length; i++) {
    const tok = formattedParts[i];
    if (i === 1 && formattedParts[0] === 'GPT' && /^\d/.test(tok)) {
      baseName += `-${tok}`;
    } else {
      baseName += (i === 0 ? '' : ' ') + tok;
    }
  }
  return baseName;
}

const MODEL_FAMILY_ROOTS = new Set(['gemini', 'claude', 'gpt', 'deepseek', 'qwen', 'llama', 'grok', 'mistral', 'codestral']);

export function getModelMeta(rawModel, observedMaxTokens = 0) {
  const id = String(rawModel || '').trim();
  if (!id) {
    return {
      id: 'unknown',
      displayName: 'Unknown Model',
      shortName: 'Unknown',
      effort: '',
      contextWindow: 512_000,
      isCompositeOrchestrator: false,
    };
  }

  const lower = id.toLowerCase();

  // Handle already human-formatted labels gracefully (e.g. "Orchestrator (Carbon)", "Gemini Helium (High)", "Gemini 3.5 Flash Lite")
  if (id.includes(' ')) {
    let cw = 512_000;
    if (/\b2m\b/i.test(lower)) cw = 2_097_152;
    else if (/\b1m\b/i.test(lower)) cw = 1_048_576;
    else if (/\b(?:neon|carbon|helium|hydrogen|argon)\b/i.test(lower)) cw = 512_000;
    else if (/\bgpt[-_\s]?4\.1\b/i.test(lower)) cw = 1_048_576;
    else if (/\bgpt[-_\s]?5\b/i.test(lower)) cw = 400_000;
    else if (lower.includes('gemini')) cw = 1_048_576;
    else if (lower.includes('claude') || lower.includes('gpt') || /\bo[1-9]\b/i.test(lower)) cw = 200_000;
    if (observedMaxTokens > cw * 1.18) {
      cw = STANDARD_WINDOWS.find((w) => w >= observedMaxTokens) || Math.ceil(observedMaxTokens / 100_000) * 100_000;
    }
    return {
      id,
      displayName: id,
      shortName: id,
      effort: '',
      contextWindow: cw,
      isCompositeOrchestrator: /\borchestrator\b/i.test(id),
    };
  }

  // Strip provider/publisher prefix via last '/' (handles models/, publishers/google/models/, x-ai/, etc.)
  const slashIdx = id.lastIndexOf('/');
  const cleaned = slashIdx !== -1 ? id.slice(slashIdx + 1) : id;
  const cleanedLower = cleaned.toLowerCase();
  const parts = cleaned.replace(/:/g, '-').split(/[-_]+/).filter(Boolean);

  // Strip build dates BEFORE effort qualifiers (looping so both ...-thinking-20260501 and ...-2026-01-15-high work)
  const efforts = [];
  let stripped = true;
  while (stripped && parts.length > 1) {
    stripped = false;
    const len = parts.length;
    const tail = parts[len - 1];
    const tailLower = tail.toLowerCase();

    // 1) 8-digit YYYYMMDD date (e.g. -20260501)
    if (len > 2 && /^20\d{6}$/.test(tail)) {
      parts.pop();
      stripped = true;
      continue;
    }
    // 2) ISO date YYYY-MM-DD (e.g. -2026-01-15)
    if (
      len > 4 &&
      /^20\d{2}$/.test(parts[len - 3]) &&
      /^(?:0[1-9]|1[0-2])$/.test(parts[len - 2]) &&
      /^(?:0[1-9]|[12]\d|3[01])$/.test(tail)
    ) {
      parts.pop();
      parts.pop();
      parts.pop();
      stripped = true;
      continue;
    }
    // 3) -preview-MM-DD / -exp-MM-DD
    if (
      len > 3 &&
      /^(?:0[1-9]|1[0-2])$/.test(parts[len - 2]) &&
      /^(?:0[1-9]|[12]\d|3[01])$/.test(tail) &&
      /^(?:preview|exp|experimental|beta|rc)$/i.test(parts[len - 3])
    ) {
      parts.pop();
      parts.pop();
      stripped = true;
      continue;
    }
    // 4) Effort / thinking qualifiers (e.g. -xhigh, -thinking-high, :thinking)
    if (EFFORT_LABELS[tailLower]) {
      efforts.unshift(EFFORT_LABELS[tailLower]);
      parts.pop();
      stripped = true;
      continue;
    }
    // 5) Internal Antigravity routing suffix (e.g. gemini-4-hydrogen-tiered-high -> Gemini 4 Hydrogen (High))
    if (len > 2 && tailLower === 'tiered' && parts[0]?.toLowerCase() === 'gemini') {
      parts.pop();
      stripped = true;
    }
  }

  const effortStr = efforts.join(', ');
  const effortSuffix = effortStr ? ` (${effortStr})` : '';

  // Detect composite Orchestrator model IDs (e.g. gemini-pro-orchestrator-neon, claude-opus-6-orchestrator-thinking)
  const orchIdx = parts.findIndex((p) => p.toLowerCase() === 'orchestrator');
  let baseName = '';
  let displayName = '';
  let shortName = '';
  let isCompositeOrchestrator = false;

  if (orchIdx !== -1) {
    isCompositeOrchestrator = true;
    const beforeParts = parts.slice(0, orchIdx);
    const afterParts = parts.slice(orchIdx + 1);
    const beforeName = formatModelParts(beforeParts);
    const afterName = formatModelParts(afterParts);
    const afterIsFamily =
      afterParts.length > 0 &&
      (MODEL_FAMILY_ROOTS.has(afterParts[0].toLowerCase()) || /^o[1-9]\b/i.test(afterParts[0]));

    if (beforeName && afterName && afterIsFamily) {
      displayName = `Orchestrator · ${beforeName} → ${afterName}${effortSuffix}`;
      shortName = `${beforeName} → ${afterName}${effortSuffix}`;
    } else if (beforeName && afterName) {
      displayName = `Orchestrator (${afterName} · ${beforeName})${effortSuffix}`;
      shortName = `${afterName} · ${beforeName}${effortSuffix}`;
    } else {
      const onlyName = beforeName || afterName || 'Auto';
      displayName = `Orchestrator (${onlyName})${effortSuffix}`;
      shortName = `${onlyName}${effortSuffix}`;
    }
  } else {
    baseName = formatModelParts(parts);
    displayName = `${baseName}${effortSuffix}`;

    // Compact shortName for narrow Side Panel Orchestrator pills
    let shortBase = baseName;
    if (/^Gemini\s+(?:4\s+)?(Neon|Carbon|Helium|Hydrogen|Argon)\b/i.test(baseName)) {
      shortBase = baseName.replace(/^Gemini\s+(?:4\s+)?/i, '');
    } else if (/^Gemini\s+4\s+/i.test(baseName)) {
      shortBase = baseName.replace(/^Gemini\s+4\s+/i, '');
    } else if (/^Gemini\s+(\d+(?:\.\d+)?)\s+/i.test(baseName)) {
      shortBase = baseName.replace(/^Gemini\s+(\d+(?:\.\d+)?)\s+/i, 'G$1 ');
    } else if (/^Claude\s+/i.test(baseName)) {
      shortBase = baseName.replace(/^Claude\s+/i, '');
    }
    shortName = `${shortBase}${effortSuffix}`;
  }

  // Future-proof context window lookup + guarded adaptive expansion (>1.18x)
  let contextWindow = 512_000;
  if (/(?:^|[-_:])2m(?:$|[-_:])/.test(cleanedLower)) {
    contextWindow = 2_097_152;
  } else if (/(?:^|[-_:])1m(?:$|[-_:])/.test(cleanedLower)) {
    contextWindow = 1_048_576;
  } else if (/(?:^|[-_])gpt[-_]?4[._-]1(?:$|[-_])/.test(cleanedLower)) {
    contextWindow = 1_048_576;
  } else if (/(?:^|[-_])gpt[-_]?5(?:$|[-_.])/.test(cleanedLower)) {
    contextWindow = 400_000;
  } else if (cleanedLower.includes('claude')) {
    contextWindow = 200_000;
  } else if (/(?:^|[-_])(?:gpt|o[1-9])(?:[-_.]|$)/.test(cleanedLower)) {
    contextWindow = 200_000;
  } else if (
    /gemini[-_]?(?:4[-_]?)?(?:neon|carbon|helium|hydrogen|argon)(?:$|[-_])/.test(cleanedLower) ||
    (cleanedLower.includes('gemini') && /(?:^|[-_])(?:neon|carbon|helium|hydrogen|argon)(?:$|[-_])/.test(cleanedLower))
  ) {
    contextWindow = 512_000;
  } else if (/(?:^|[-_])gemini(?:[-_]|$)/.test(cleanedLower)) {
    contextWindow = 1_048_576;
  }

  // Adaptive ceiling: ONLY trigger when observed tokens genuinely exceed 1.18x heuristic
  // (prevents 512,013–537K pre-checkpoint turns from falsely doubling 512K -> 1M!)
  if (observedMaxTokens > contextWindow * 1.18) {
    contextWindow =
      STANDARD_WINDOWS.find((w) => w >= observedMaxTokens) ||
      Math.ceil(observedMaxTokens / 100_000) * 100_000;
  }

  return {
    id,
    displayName,
    shortName,
    effort: effortStr,
    contextWindow,
    isCompositeOrchestrator,
  };
}

function detectOrchestratorState(plannerSteps, settingsHint, settingsHintTurn, observedMaxTokens) {
  if (!Array.isArray(plannerSteps) || plannerSteps.length === 0) {
    return null;
  }

  const perTurnModels = new Map();
  const modelCounts = new Map();
  const modelMaxTokens = new Map();
  let lastTurnId = 0;
  let subagentCalls = 0;

  for (const st of plannerSteps) {
    const m = st.model || '';
    if (typeof st.subagentCalls === 'number') {
      subagentCalls += st.subagentCalls;
    } else if (Array.isArray(st.toolNames)) {
      for (const tn of st.toolNames) {
        if (tn === 'invoke_subagent') subagentCalls++;
      }
    }
    if (!m) continue;
    modelCounts.set(m, (modelCounts.get(m) || 0) + 1);
    const ctxTok = Number(st.contextTokens) || 0;
    if (ctxTok > (modelMaxTokens.get(m) || 0)) modelMaxTokens.set(m, ctxTok);
    const tid = st.userTurn || 1;
    lastTurnId = tid;
    if (!perTurnModels.has(tid)) perTurnModels.set(tid, []);
    const seq = perTurnModels.get(tid);
    if (seq[seq.length - 1] !== m) seq.push(m);
  }

  const lastStep = plannerSteps[plannerSteps.length - 1];
  const lastModelId = lastStep?.model || '';
  const lastMeta = getModelMeta(lastModelId, modelMaxTokens.get(lastModelId) || observedMaxTokens);

  let latestHandoffTurn = -1;
  let latestHandoffSeq = null;
  let totalHandoffs = 0;

  for (const [tid, seq] of perTurnModels.entries()) {
    if (seq.length >= 2) {
      totalHandoffs += seq.length - 1;
      latestHandoffTurn = tid;
      latestHandoffSeq = seq;
    }
  }

  const settingsSaysOrchestrator = Boolean(settingsHint && /orchestrator/i.test(settingsHint));
  const explicitlySwitchedOff =
    Boolean(settingsHint) &&
    !settingsSaysOrchestrator &&
    settingsHintTurn > latestHandoffTurn &&
    !lastMeta.isCompositeOrchestrator;

  // MODE A: Intra-turn multi-model Orchestrator (Planner A -> Executor B ... logged as distinct model IDs)
  if (latestHandoffSeq && latestHandoffTurn >= 0 && !explicitlySwitchedOff) {
    const seq = latestHandoffSeq;
    const plannerId = seq[0];
    const executorId = seq.find((m) => m !== plannerId);
    if (plannerId && executorId) {
      const uniqueIds = Array.from(new Set(seq));
      const lastStepBelongsToPair = uniqueIds.includes(lastModelId);
      const recentHandoff = lastTurnId - latestHandoffTurn <= 1;

      if (recentHandoff || settingsSaysOrchestrator || lastStepBelongsToPair) {
        const plannerMeta = getModelMeta(plannerId, modelMaxTokens.get(plannerId) || 0);
        const executorMeta = getModelMeta(executorId, modelMaxTokens.get(executorId) || 0);
        const extraMetas = uniqueIds
          .slice(2)
          .map((mid) => ({ ...getModelMeta(mid, modelMaxTokens.get(mid) || 0), steps: modelCounts.get(mid) || 0 }));
        const activeRole =
          lastModelId === executorId ? 'executor' : lastModelId === plannerId ? 'planner' : 'specialist';

        const allMetas = [plannerMeta, executorMeta, ...extraMetas];
        let sharedWindow = Math.min(...allMetas.map((m) => m.contextWindow));
        if (observedMaxTokens > sharedWindow * 1.18) {
          sharedWindow = Math.max(...allMetas.map((m) => m.contextWindow));
        }
        if (observedMaxTokens > sharedWindow * 1.18) {
          sharedWindow =
            STANDARD_WINDOWS.find((w) => w >= observedMaxTokens) ||
            Math.ceil(observedMaxTokens / 100_000) * 100_000;
        }

        return {
          active: true,
          mode: 'multi_model',
          settingsLabel: settingsSaysOrchestrator ? settingsHint : '',
          planner: plannerMeta,
          executor: executorMeta,
          extraModels: extraMetas,
          activeRole,
          activeModelId: lastModelId,
          plannerSteps: modelCounts.get(plannerId) || 0,
          executorSteps: modelCounts.get(executorId) || 0,
          handoffs: totalHandoffs,
          subagentCalls,
          sharedContextWindow: sharedWindow,
          displayName: `Orchestrator · ${plannerMeta.shortName} → ${executorMeta.shortName}${extraMetas.length ? ` (+${extraMetas.length})` : ''}`,
        };
      }
    }
  }

  // MODE B: Composite Orchestrator (single composite model ID like "gemini-pro-orchestrator-neon"
  // OR explicit "Orchestrator (...)" setting active on the current turn)
  if (lastMeta.isCompositeOrchestrator || (settingsSaysOrchestrator && settingsHintTurn >= lastTurnId - 1)) {
    const orchSteps = modelCounts.get(lastModelId) || plannerSteps.length;
    const cleanLabel = settingsSaysOrchestrator ? settingsHint : lastMeta.displayName;
    return {
      active: true,
      mode: 'composite',
      settingsLabel: settingsSaysOrchestrator ? settingsHint : '',
      planner: lastMeta,
      executor: null,
      extraModels: [],
      activeRole: 'orchestrator',
      activeModelId: lastModelId,
      plannerSteps: orchSteps,
      executorSteps: 0,
      handoffs: 0,
      subagentCalls,
      sharedContextWindow: lastMeta.contextWindow,
      displayName: cleanLabel,
    };
  }

  return null;
}

export function estimateTokens(text) {
  if (!text) return 0;
  const bytes = Buffer.byteLength(String(text), 'utf8');
  return Math.ceil(bytes / 3.8);
}

export function formatVNTokens(n) {
  return formatTokens(n, 'vi');
}

export function formatExactInt(n, lang = 'vi') {
  return i18nFormatExactInt(n, lang);
}

export function findTranscriptByConvId(convId) {
  if (!isValidConvId(convId)) return null;
  for (const brainRoot of BRAIN_DIRS) {
    const safeBrainDir = resolveContainedBrainDir(join(brainRoot, convId));
    if (!safeBrainDir) continue;
    const compactPath = resolveContainedBrainFile(
      join(safeBrainDir, '.system_generated', 'logs', 'transcript.jsonl'),
      { ext: '.jsonl' },
    );
    if (compactPath) return compactPath;
    const fullPath = resolveContainedBrainFile(
      join(safeBrainDir, '.system_generated', 'logs', 'transcript_full.jsonl'),
      { ext: '.jsonl' },
    );
    if (fullPath) return fullPath;
  }
  return null;
}

function extractPromptTitle(rawContent) {
  if (!rawContent) return '';
  const text = String(rawContent);
  const m = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i.exec(text);
  const body = (m ? m[1] : text).replace(/\s+/g, ' ').trim();
  return body.length > 72 ? `${body.slice(0, 69)}...` : body;
}

// O(1) header/tail reader cached by (mtimeMs, size): reads only first 32KB + last 128KB
function quickReadTranscriptHeader(rawTranscriptPath) {
  const transcriptPath = resolveContainedBrainFile(preferCompactTranscriptPath(rawTranscriptPath), { ext: '.jsonl' });
  if (!transcriptPath) return { title: '', model: '', lastContext: 0, isChild: false, inferredProject: '' };

  let st;
  try {
    st = statSync(transcriptPath);
  } catch {
    return { title: '', model: '', lastContext: 0, isChild: false, inferredProject: '' };
  }

  const cached = lruGet(quickHeaderCache, transcriptPath);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size && cached.ino === st.ino) {
    return cached.data;
  }

  let title = '';
  let model = '';
  let lastContext = 0;
  let isChild = false;
  const projectVotes = new Map();
  let totalVotes = 0;

  const collectToolProjectVotes = (obj) => {
    if (totalVotes >= 15 || !Array.isArray(obj?.tool_calls)) return;
    for (const tc of obj.tool_calls) {
      for (const val of Object.values(tc.args || {})) {
        const unwrapped = unwrapToolArg(val);
        const proj = inferProjectFromPath(unwrapped);
        if (proj) {
          projectVotes.set(proj, (projectVotes.get(proj) || 0) + 1);
          totalVotes++;
          if (totalVotes >= 15) return;
        }
      }
    }
  };

  const HEAD_BYTES = 32_768;
  const TAIL_BYTES = 131_072;
  let fd = null;

  try {
    fd = openSync(transcriptPath, 'r');
    const fileSize = st.size;

    const parseHeadLines = (text) => {
      const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
      const childMeta = detectChildMetaFromLines(lines);
      if (childMeta.isChild) isChild = true;
      for (const line of lines) {
        if (!line) continue;
        // P2-04: Prefilter by event token substring so nested metadata.type never shadows top-level type
        const maybeUser = !title && line.includes('USER_INPUT');
        const maybePlanner = totalVotes < 15 && line.includes('PLANNER_RESPONSE');
        if (!maybeUser && !maybePlanner) continue;
        try {
          const obj = JSON.parse(line);
          if (!title && obj.type === 'USER_INPUT') {
            title = extractPromptTitle(obj.content);
          } else if (totalVotes < 15 && obj.type === 'PLANNER_RESPONSE') {
            collectToolProjectVotes(obj);
          }
        } catch {
          // partial final line in head slice
        }
        if (title && totalVotes >= 5) break;
      }
    };

    const parseTailLines = (text, dropFirstPartial) => {
      let body = text.replace(/^\uFEFF/, '');
      if (dropFirstPartial) {
        const nl = body.indexOf('\n');
        if (nl !== -1) body = body.slice(nl + 1);
      }
      const lines = body.split(/\r?\n/);
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim();
        if (!line || !line.includes('PLANNER_RESPONSE')) continue;
        try {
          const obj = JSON.parse(line);
          if (obj.type !== 'PLANNER_RESPONSE') continue;
          if (!model && obj.model) model = obj.model;
          const ctx = (Number(obj.input_tokens) || 0) + (Number(obj.cache_read_tokens) || 0);
          if (ctx > 0 && lastContext === 0) {
            lastContext = ctx;
          }
          collectToolProjectVotes(obj);
          if (model && lastContext > 0 && totalVotes >= 5) break;
        } catch {
          // ignore truncated line
        }
      }
    };

    if (fileSize <= HEAD_BYTES + TAIL_BYTES) {
      const buf = Buffer.allocUnsafe(fileSize);
      const n = readSync(fd, buf, 0, fileSize, 0);
      const fullStr = buf.subarray(0, n).toString('utf8');
      parseHeadLines(fullStr);
      parseTailLines(fullStr, false);
    } else {
      const headBuf = Buffer.allocUnsafe(HEAD_BYTES);
      const hn = readSync(fd, headBuf, 0, HEAD_BYTES, 0);
      parseHeadLines(headBuf.subarray(0, hn).toString('utf8'));

      const tailOffset = Math.max(0, fileSize - TAIL_BYTES);
      const tailLen = fileSize - tailOffset;
      const tailBuf = Buffer.allocUnsafe(tailLen);
      const tn = readSync(fd, tailBuf, 0, tailLen, tailOffset);
      parseTailLines(tailBuf.subarray(0, tn).toString('utf8'), tailOffset > 0);
    }
  } catch {
    // ignore read error
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore
      }
    }
  }

  let inferredProject = '';
  let bestVotes = 0;
  for (const [proj, votes] of projectVotes.entries()) {
    if (votes > bestVotes) {
      bestVotes = votes;
      inferredProject = proj;
    }
  }

  const data = { title, model, lastContext, isChild, inferredProject };
  lruSet(quickHeaderCache, transcriptPath, { mtimeMs: st.mtimeMs, size: st.size, ino: st.ino, data }, 100);
  return data;
}

export function listRecentConversations(limit = 15, lang = 'en') {
  const sessionsState = loadSessionsState();
  const byId = new Map();
  const knownChildIds = new Set();

  const collectChildrenOfParent = (parentId) => {
    if (!isValidConvId(parentId)) return;
    const pBrain = findBrainDirByConvId(parentId);
    if (!pBrain) return;
    const gtSwarm = readSwarmMembersGroundTruth(parentId, pBrain);
    if (gtSwarm) {
      for (const w of gtSwarm.workers) {
        if (isValidConvId(w.conversationId) && w.conversationId !== parentId) {
          knownChildIds.add(w.conversationId);
        }
      }
    }
    const gtSubs = readSubagentsGroundTruth(parentId, pBrain);
    for (const s of gtSubs) {
      if (isValidConvId(s.conversationId) && s.conversationId !== parentId) {
        knownChildIds.add(s.conversationId);
      }
    }
  };

  if (sessionsState.activeConversationId) {
    collectChildrenOfParent(sessionsState.activeConversationId);
  }

  for (const [convId, sess] of Object.entries(sessionsState.sessions || {})) {
    if (sess?.isChild && sess?.isChildVerified !== false) knownChildIds.add(convId);
    const safeSessPath = sess.transcriptPath
      ? resolveContainedBrainFile(preferCompactTranscriptPath(sess.transcriptPath), { ext: '.jsonl' })
      : null;
    const rawPath = safeSessPath || findTranscriptByConvId(convId);
    let mtimeMs = sess.updatedAtMs || 0;
    if (rawPath) {
      try {
        mtimeMs = Math.max(mtimeMs, statSync(rawPath).mtimeMs);
      } catch {
        // ignore
      }
    }
    byId.set(convId, {
      conversationId: convId,
      transcriptPath: rawPath || '',
      workspacePaths: sess.workspacePaths || [],
      cwd: sess.cwd || (sess.workspacePaths && sess.workspacePaths[0]) || '',
      modelName: sess.modelName || '',
      title: '',
      lastEvent: sess.lastEvent || '',
      mtimeMs,
      fromHook: true,
      isChild: Boolean(sess?.isChild && sess?.isChildVerified !== false),
    });
  }

  for (const entry of listBrainTranscriptEntries()) {
    const existing = byId.get(entry.convId);
    if (existing) {
      existing.mtimeMs = Math.max(existing.mtimeMs || 0, entry.mtimeMs);
      if (!existing.transcriptPath) existing.transcriptPath = entry.transcriptPath;
    } else {
      byId.set(entry.convId, {
        conversationId: entry.convId,
        transcriptPath: entry.transcriptPath,
        workspacePaths: [],
        cwd: '',
        modelName: '',
        title: '',
        lastEvent: '',
        mtimeMs: entry.mtimeMs,
        fromHook: false,
        isChild: false,
      });
    }
  }

  const allSorted = Array.from(byId.values()).sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0));
  const conversations = [];

  for (const item of allSorted) {
    if (conversations.length >= limit) break;
    if (item.isChild || knownChildIds.has(item.conversationId)) continue;

    const hasExplicitWs =
      Boolean(item.cwd) || (Array.isArray(item.workspacePaths) && item.workspacePaths.length > 0);
    let inferredProject = '';

    if (item.transcriptPath) {
      const info = quickReadTranscriptHeader(item.transcriptPath);
      if (info.isChild) {
        knownChildIds.add(item.conversationId);
        continue;
      }
      if (!item.title && info.title) item.title = info.title;
      if (!item.modelName && info.model) item.modelName = info.model;
      item.lastContext = info.lastContext;
      if (!hasExplicitWs) {
        inferredProject = info.inferredProject || '';
        if (!inferredProject) {
          const usageInfo = readUsageEntriesCached(item.transcriptPath);
          inferredProject = usageInfo.inferredProject || '';
        }
      }
    }
    item.inferredProject = inferredProject;
    if (!item.title) {
      item.title = t(lang, 'sessionShort', { id: item.conversationId.slice(0, 8) });
    }
    // Also mark any ground-truth swarm/subagent children of accepted recent parent chats
    collectChildrenOfParent(item.conversationId);
    conversations.push(item);
  }

  const safeActiveId =
    sessionsState.activeConversationId && !knownChildIds.has(sessionsState.activeConversationId)
      ? sessionsState.activeConversationId
      : conversations[0]?.conversationId || null;

  return {
    activeConversationId: safeActiveId,
    conversations,
  };
}

function getDisabledPluginsSet(cfg) {
  const disabled = new Set();
  const pluginsCfg = cfg && cfg.plugins ? cfg.plugins : {};
  for (const [dir, entry] of Object.entries(pluginsCfg)) {
    if (entry && (entry.enabled === false || entry.needsReview === true || entry.paused === true)) {
      disabled.add(dir);
    }
  }
  return disabled;
}

function listMarkdownFiles(dirPath) {
  if (!existsSync(dirPath)) return [];
  const results = [];
  try {
    for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
      const full = join(dirPath, entry.name);
      if (entry.name.toLowerCase().endsWith('.md') && direntIsFile(entry, full)) {
        results.push(full);
      }
    }
  } catch {
    // ignore
  }
  return results;
}

function parseSemverTuple(name) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(String(name || '').trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), name.includes('-') ? 0 : 1];
}

function resolveVersionedSkillFile(entryDir) {
  const direct = join(entryDir, 'SKILL.md');
  if (existsSync(direct)) return direct;
  // Support Antigravity versioned skill packages: skills/<pkg>/stable/SKILL.md or skills/<pkg>/<semver>/SKILL.md
  const stable = join(entryDir, 'stable', 'SKILL.md');
  if (existsSync(stable)) return stable;
  try {
    let bestFile = null;
    let bestVer = null;
    for (const sub of readdirSync(entryDir, { withFileTypes: true })) {
      const subDir = join(entryDir, sub.name);
      if (!direntIsDirectory(sub, subDir)) continue;
      const ver = parseSemverTuple(sub.name);
      if (!ver) continue;
      const candidate = join(subDir, 'SKILL.md');
      if (!existsSync(candidate)) continue;
      if (
        !bestVer ||
        ver[0] > bestVer[0] ||
        (ver[0] === bestVer[0] && ver[1] > bestVer[1]) ||
        (ver[0] === bestVer[0] && ver[1] === bestVer[1] && ver[2] > bestVer[2]) ||
        (ver[0] === bestVer[0] && ver[1] === bestVer[1] && ver[2] === bestVer[2] && ver[3] > bestVer[3])
      ) {
        bestVer = ver;
        bestFile = candidate;
      }
    }
    return bestFile;
  } catch {
    return null;
  }
}

function collectSkillsInDir(skillsDir, source, out, seenNames = null) {
  if (!existsSync(skillsDir)) return;
  try {
    for (const entry of readdirSync(skillsDir, { withFileTypes: true })) {
      const entryDir = join(skillsDir, entry.name);
      if (!direntIsDirectory(entry, entryDir)) continue;
      const skillFile = resolveVersionedSkillFile(entryDir);
      if (!skillFile) continue;
      try {
        const raw = readFileSync(skillFile, 'utf8');
        let name = entry.name;
        let desc = '';
        const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw);
        if (fm) {
          const nm = /^name:\s*(.+)$/m.exec(fm[1]);
          if (nm) name = nm[1].trim().replace(/^["']|["']$/g, '');
          const dm = /^description:\s*(.+)$/m.exec(fm[1]);
          if (dm) desc = dm[1].trim();
        }
        const dedupKey = seenNames ? name.toLowerCase() : null;
        if (dedupKey && seenNames.has(dedupKey)) continue;
        if (dedupKey) seenNames.add(dedupKey);
        const metaTokens = estimateTokens(`${name} (${skillFile}): ${desc || raw.slice(0, 220)}`);
        out.push({ name, source, path: skillFile, metaTokens });
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

function collectAgentsInDir(agentsDir, source, out, seenNames = null) {
  if (!existsSync(agentsDir)) return;
  try {
    for (const entry of readdirSync(agentsDir, { withFileTypes: true })) {
      const full = join(agentsDir, entry.name);
      let agentName = '';
      let agentFile = '';
      if (entry.name.toLowerCase().endsWith('.md') && direntIsFile(entry, full)) {
        agentName = basename(full, '.md');
        agentFile = full;
      } else if (direntIsDirectory(entry, full)) {
        // Antigravity supports both agents/<name>.md and agents/<name>/agent.md
        const nested = join(full, 'agent.md');
        if (existsSync(nested)) {
          agentName = entry.name;
          agentFile = nested;
        }
      }
      if (!agentFile || !agentName) continue;
      const dedupKey = seenNames ? agentName.toLowerCase() : null;
      if (dedupKey && seenNames.has(dedupKey)) continue;
      if (dedupKey) seenNames.add(dedupKey);
      try {
        const sz = statSync(agentFile).size;
        out.push({ name: agentName, source, path: agentFile, metaTokens: Math.min(250, Math.ceil(sz / 8)) });
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

function sanitizeMcpCommand(raw) {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return '';
  if (/^https?:\/\//i.test(str)) {
    try {
      const u = new URL(str);
      // Origin only — drop pathname, query, hash, and userinfo so webhook/API secrets in paths never leak
      return u.origin;
    } catch {
      return '';
    }
  }
  return '';
}

export function sanitizeAnalysisOutput(data, { surface = 'app' } = {}) {
  if (!data || typeof data !== 'object') return data;
  const isModelSurface = surface === 'model';
  const safeEnv = data.env
    ? {
        ...data.env,
        rules: Array.isArray(data.env.rules)
          ? data.env.rules.map(({ name, scope, tokens, truncated }) => ({
              name,
              scope,
              tokens,
              ...(truncated ? { truncated: true } : {}),
            }))
          : [],
        mcpServers: Array.isArray(data.env.mcpServers)
          ? data.env.mcpServers.map(({ name, source, eager }) => ({ name, source, eager }))
          : [],
        skills: Array.isArray(data.env.skills)
          ? data.env.skills.map(({ name, source, metaTokens }) => ({ name, source, metaTokens }))
          : [],
        agents: Array.isArray(data.env.agents)
          ? data.env.agents.map(({ name, source, metaTokens }) => ({ name, source, metaTokens }))
          : [],
      }
    : undefined;

  if (isModelSurface) {
    // P1-05: Strict allowlist for model-visible tool results matching PRIVACY.md:
    // ONLY numeric counters, limit/percentage, cache hit rate, model display name,
    // workspace display basename, and customization counts (NO title, NO turnHistory,
    // NO topSteps labels, NO squad task summaries, NO env lists, NO host/paths/other chats).
    const ex = data.exact || {};
    const env = data.env || {};
    const explicitCheckpoints = Array.isArray(data.checkpoints)
      ? data.checkpoints.filter((cp) => !cp.implicit).length
      : 0;
    return {
      ok: Boolean(data.ok),
      minimal: true,
      hasData: Boolean(data.hasData),
      language: data.language || 'en',
      conversationId: data.conversationId || null,
      workspaceName: data.workspaceName || '',
      model: {
        displayName: data.model?.displayName || '',
        contextWindow: Number(data.model?.contextWindow) || 0,
      },
      exact: {
        currentContextTokens: Number(ex.currentContextTokens) || 0,
        lastInputTokens: Number(ex.lastInputTokens) || 0,
        lastCacheReadTokens: Number(ex.lastCacheReadTokens) || 0,
        lastOutputTokens: Number(ex.lastOutputTokens) || 0,
        cumulativeOutputTokens: Number(ex.cumulativeOutputTokens) || 0,
        cacheHitRate: Number(ex.cacheHitRate) || 0,
        effectiveLimit: Number(ex.effectiveLimit) || 0,
        usedPercent: Number(ex.usedPercent) || 0,
        modelUsedPercent: Number(ex.modelUsedPercent) || 0,
        overLimit: Boolean(ex.overLimit),
        userTurns: Number(ex.userTurns) || 0,
        plannerTurns: Number(ex.plannerTurns) || 0,
        toolCalls: Number(ex.toolCalls) || 0,
      },
      counts: {
        mcpServers: Array.isArray(env.mcpServers) ? env.mcpServers.length : 0,
        rules: Array.isArray(env.rules) ? env.rules.length : 0,
        rulesTotalTokens: Number(env.rulesTotalTokens) || 0,
        rulesBudget: Number(env.rulesBudget) || 20_000,
        skills: Array.isArray(env.skills) ? env.skills.length : 0,
        agents: Array.isArray(env.agents) ? env.agents.length : 0,
        checkpoints: explicitCheckpoints,
        squadMembers: Number(data.squad?.totalCount) || 0,
      },
      updatedAt: data.updatedAt || '',
    };
  }

  if (surface === 'cli') {
    const out = {
      ...data,
      transcriptPath: data.transcriptPath ? basename(data.transcriptPath) : '',
      ...(safeEnv ? { env: safeEnv } : {}),
    };
    delete out.hostName;
    return out;
  }

  return {
    ...data,
    transcriptPath: data.transcriptPath ? basename(data.transcriptPath) : '',
    ...(safeEnv ? { env: safeEnv } : {}),
  };
}

function collectMcpFromFile(filePath, source, out, overlayFilePath = null) {
  const json = readJsonSafe(filePath, null);
  if (!json || typeof json !== 'object') return;
  const overlayJson = overlayFilePath ? readJsonSafe(overlayFilePath, null) : null;
  const overlayServers =
    overlayJson && typeof overlayJson === 'object' ? overlayJson.mcpServers || overlayJson.servers || {} : {};
  const servers = json.mcpServers || json.servers || {};
  for (const [name, cfg] of Object.entries(servers)) {
    const ov = overlayServers[name] && typeof overlayServers[name] === 'object' ? overlayServers[name] : null;
    if (!cfg || cfg.disabled === true || ov?.disabled === true) continue;
    out.push({
      name: source === 'global' || source === 'workspace' ? name : `${source}_${name}`,
      rawName: name,
      source,
      eager: Boolean(ov?.eager ?? cfg.eager),
      command: sanitizeMcpCommand(cfg.command || cfg.url || cfg.serverUrl || ''),
    });
  }
}

function readPluginManifest(pluginDir) {
  for (const rel of [
    join('.antigravity-plugin', 'plugin.json'),
    join('.gemini-plugin', 'plugin.json'),
    'plugin.json',
  ]) {
    const p = join(pluginDir, rel);
    if (existsSync(p)) {
      const m = readJsonSafe(p, null);
      if (m && typeof m === 'object') return m;
    }
  }
  return null;
}

function isAgentPluginsPortableManifest(manifest) {
  return typeof manifest?.$schema === 'string' && manifest.$schema.includes('agent-plugins.org/schemas/');
}

function normalizeEnvCacheKey(workspacePaths) {
  const normalized = (workspacePaths || [])
    .filter((p) => typeof p === 'string' && p.trim())
    .map((p) => canonicalizePathForMatch(p))
    .filter(Boolean)
    .sort();
  return normalized.join('|');
}

function createEmptyEnv() {
  return {
    rules: [],
    rulesTotalTokens: 0,
    rulesRawTokens: 0,
    rulesBudget: 20_000,
    skills: [],
    skillsMetaTokens: 0,
    agents: [],
    agentsMetaTokens: 0,
    mcpServers: [],
    enabledPluginsCount: 0,
  };
}

export function scanEnvironment(workspacePaths = []) {
  const key = normalizeEnvCacheKey(workspacePaths);
  const cached = lruGet(envCache, key);
  if (cached && Date.now() - cached.at < ENV_CACHE_TTL_MS) {
    return cached.data;
  }

  // Parse config.json ONCE per scanEnvironment call
  const cfg = readJsonSafe(join(CONFIG_DIR, 'config.json'), {});
  const disabledPlugins = getDisabledPluginsSet(cfg);
  const rulesMap = new Map();
  const skills = [];
  const agents = [];
  const mcpServers = [];
  const enabledPlugins = [];

  const addRuleFile = (filePath, source) => {
    const resolved = resolve(filePath);
    const dedupKey =
      process.platform === 'win32' || process.platform === 'darwin' ? resolved.toLowerCase() : resolved;
    if (rulesMap.has(dedupKey) || !existsSync(resolved)) return;
    try {
      const st = statSync(resolved);
      const cappedBytes = Math.min(st.size, 24_000);
      rulesMap.set(dedupKey, {
        name: basename(resolved),
        path: resolved,
        source,
        bytes: st.size,
        tokens: Math.ceil(cappedBytes / 3.8),
        truncated: st.size > 24_000,
      });
    } catch {
      // ignore
    }
  };

  const seenSkillNames = new Set();
  const seenAgentNames = new Set();
  const seenPluginDirs = new Set();

  const collectPluginsInRoot = (pluginsRoot, scopePrefix) => {
    if (!existsSync(pluginsRoot)) return;
    try {
      for (const entry of readdirSync(pluginsRoot, { withFileTypes: true })) {
        const pDir = join(pluginsRoot, entry.name);
        if (!direntIsDirectory(entry, pDir)) continue;
        const pluginKey = `${scopePrefix}:${entry.name.toLowerCase()}`;
        if (seenPluginDirs.has(pluginKey)) continue;
        const manifest = readPluginManifest(pDir);
        if (!manifest) continue;
        const explicitEnabled = cfg?.plugins?.[entry.name]?.enabled;
        if (disabledPlugins.has(entry.name) || (manifest.disabled === true && explicitEnabled !== true)) {
          continue;
        }
        seenPluginDirs.add(pluginKey);
        const pluginSource = `plugin:${entry.name}`;
        enabledPlugins.push(manifest.displayName || manifest.name || entry.name);
        for (const f of listMarkdownFiles(join(pDir, 'rules'))) addRuleFile(f, pluginSource);
        collectSkillsInDir(join(pDir, 'skills'), pluginSource, skills);
        // Native plugin.json optional extra `skills` folders (ignored for Agent Plugins 1.0/1.1 portable schemas)
        if (!isAgentPluginsPortableManifest(manifest) && manifest.skills) {
          const extraSkillDirs = Array.isArray(manifest.skills) ? manifest.skills : [manifest.skills];
          const realPluginRoot = realpathSafe(pDir) || resolve(pDir);
          for (const relSkillDir of extraSkillDirs) {
            if (typeof relSkillDir !== 'string' || !relSkillDir.trim()) continue;
            const candidateExtra = resolve(pDir, relSkillDir.trim());
            const realExtra = realpathSafe(candidateExtra);
            if (realExtra && isCanonicalPathUnderRoot(realExtra, realPluginRoot, { allowExactRoot: false })) {
              collectSkillsInDir(realExtra, pluginSource, skills);
            }
          }
        }
        collectAgentsInDir(join(pDir, 'agents'), pluginSource, agents);
        if (isAgentPluginsPortableManifest(manifest)) {
          collectMcpFromFile(
            join(pDir, 'mcp.json'),
            entry.name,
            mcpServers,
            join(pDir, 'com.google.antigravity', 'mcp_config.json'),
          );
        } else {
          collectMcpFromFile(join(pDir, 'mcp_config.json'), entry.name, mcpServers);
        }
      }
    } catch {
      // ignore
    }
  };

  // Precedence order for deduplicated skills & agents: workspace > ~/.gemini/config > ~/.agents/skills > builtin
  for (const ws of workspacePaths || []) {
    if (!ws || !existsSync(ws)) continue;
    addRuleFile(join(ws, 'GEMINI.md'), 'workspace');
    addRuleFile(join(ws, 'AGENTS.md'), 'workspace');
    for (const sub of ['.agents', '.agent', '_agents', '_agent']) {
      addRuleFile(join(ws, sub, 'GEMINI.md'), 'workspace');
      addRuleFile(join(ws, sub, 'AGENTS.md'), 'workspace');
      for (const f of listMarkdownFiles(join(ws, sub, 'rules'))) addRuleFile(f, 'workspace');
      collectSkillsInDir(join(ws, sub, 'skills'), 'workspace', skills, seenSkillNames);
      collectAgentsInDir(join(ws, sub, 'agents'), 'workspace', agents, seenAgentNames);
      collectMcpFromFile(join(ws, sub, 'mcp_config.json'), 'workspace', mcpServers);
      collectPluginsInRoot(join(ws, sub, 'plugins'), 'workspace');
    }
  }

  addRuleFile(join(GEMINI_DIR, 'GEMINI.md'), 'global');
  addRuleFile(join(GEMINI_DIR, 'AGENTS.md'), 'global');
  addRuleFile(join(CONFIG_DIR, 'GEMINI.md'), 'global');
  addRuleFile(join(CONFIG_DIR, 'AGENTS.md'), 'global');
  for (const f of listMarkdownFiles(join(CONFIG_DIR, 'rules'))) addRuleFile(f, 'global');
  collectSkillsInDir(join(CONFIG_DIR, 'skills'), 'global', skills, seenSkillNames);
  // Antigravity v2.36.0+ cross-tool Agent Skills global folder (~/.agents/skills/, lower priority than ~/.gemini/config/skills/)
  collectSkillsInDir(join(homedir(), '.agents', 'skills'), 'global', skills, seenSkillNames);
  collectAgentsInDir(join(CONFIG_DIR, 'agents'), 'global', agents, seenAgentNames);
  collectMcpFromFile(join(CONFIG_DIR, 'mcp_config.json'), 'global', mcpServers);
  collectSkillsInDir(join(GEMINI_DIR, 'antigravity', 'builtin', 'skills'), 'builtin', skills, seenSkillNames);

  collectPluginsInRoot(join(CONFIG_DIR, 'plugins'), 'global');

  const rules = Array.from(rulesMap.values());
  const data = {
    rules,
    rulesTotalTokens: Math.min(20_000, rules.reduce((s, r) => s + r.tokens, 0)),
    rulesRawTokens: rules.reduce((s, r) => s + r.tokens, 0),
    rulesBudget: 20_000,
    skills,
    skillsMetaTokens: skills.reduce((s, x) => s + x.metaTokens, 0),
    agents,
    agentsMetaTokens: agents.reduce((s, x) => s + x.metaTokens, 0),
    mcpServers,
    enabledPluginsCount: enabledPlugins.length,
  };

  lruSet(envCache, key, { at: Date.now(), data }, ENV_CACHE_MAX);
  return data;
}

function isMcpToolName(name) {
  const n = String(name || '');
  return n === 'call_mcp_tool' || n === 'list_resources' || n === 'read_resource' || n.startsWith('mcp_');
}

const TRIVIAL_STATUS_TOOLS = new Set(['update_focus', 'update_steps']);

function describeToolCallShort(tc) {
  const name = String(tc?.name || 'tool');
  if (TRIVIAL_STATUS_TOOLS.has(name)) return null;
  const args = tc?.args || {};
  const pathRaw = unwrapToolArg(args.Path || args.path || args.file || args.FilePath || '');
  const base = pathRaw ? basename(pathRaw.replace(/\\/g, '/')) : '';
  if (name === 'read_file') return { kind: 'read', target: base };
  if (name === 'edit_file') return { kind: 'edit', target: base };
  if (name === 'write_file') return { kind: 'write', target: base };
  if (name === 'run_command') {
    const summary = unwrapToolArg(args.toolSummary || '');
    const cmd = unwrapToolArg(args.CommandLine || '').replace(/\s+/g, ' ').trim();
    const label = summary || (cmd.length > 28 ? `${cmd.slice(0, 26)}…` : cmd);
    return { kind: 'cmd', target: label };
  }
  if (name === 'call_mcp_tool') {
    const tName = unwrapToolArg(args.ToolName || args.ServerName || '');
    return { kind: 'mcp', target: tName };
  }
  if (name === 'search_web') {
    const q = unwrapToolArg(args.query || '');
    return { kind: 'web', target: q.length > 24 ? `${q.slice(0, 22)}…` : q };
  }
  if (name === 'invoke_subagent') {
    const role = unwrapToolArg(args.Role || args.TypeName || '');
    return { kind: 'subagent', target: role };
  }
  if (name === 'run_workflow') {
    const desc = unwrapToolArg(args.Description || '');
    const sp = unwrapToolArg(args.ScriptPath || '');
    const label = desc ? (desc.length > 28 ? `${desc.slice(0, 26)}…` : desc) : sp ? basename(sp.replace(/\\/g, '/')) : '';
    return { kind: 'raw', name: 'workflow', target: label };
  }
  if (name === 'swarm') {
    const act = unwrapToolArg(args.action || '');
    const targetName = unwrapToolArg(args.name || args.title || '');
    const label = [act, targetName].filter(Boolean).join(' ');
    return { kind: 'raw', name: 'swarm', target: label };
  }
  return { kind: 'raw', name, target: base };
}

function formatCauseDesc(desc, lang = 'en') {
  if (!desc) return '';
  if (typeof desc === 'string') return desc;
  switch (desc.kind) {
    case 'prompt':
      return `${t(lang, 'causePrompt', { text: desc.text })}${desc.hasMedia ? t(lang, 'causePromptMedia') : ''}`;
    case 'read':
      return desc.target ? t(lang, 'toolRead', { target: desc.target }) : t(lang, 'toolReadGeneric');
    case 'edit':
      return desc.target ? t(lang, 'toolEdit', { target: desc.target }) : t(lang, 'toolEditGeneric');
    case 'write':
      return desc.target ? t(lang, 'toolWrite', { target: desc.target }) : t(lang, 'toolWriteGeneric');
    case 'cmd':
      return desc.target ? t(lang, 'toolCmd', { target: desc.target }) : t(lang, 'toolCmdGeneric');
    case 'mcp':
      return desc.target ? t(lang, 'toolMcp', { target: desc.target }) : t(lang, 'toolMcpGeneric');
    case 'web':
      return desc.target ? t(lang, 'toolWeb', { target: desc.target }) : t(lang, 'toolWebGeneric');
    case 'subagent':
      return desc.target ? t(lang, 'toolSub', { target: desc.target }) : t(lang, 'toolSubGeneric');
    case 'raw':
      return desc.target ? `${desc.name} (${desc.target})` : desc.name || 'tool';
    default:
      return '';
  }
}

function summarizePendingCauses(causes, lang = 'en') {
  if (!Array.isArray(causes) || causes.length === 0) return t(lang, 'causeReasoning');
  const unique = [];
  for (const c of causes) {
    const text = formatCauseDesc(c, lang);
    if (text && !unique.includes(text)) unique.push(text);
  }
  if (unique.length === 0) return t(lang, 'causeReasoning');
  if (unique.length <= 2) return unique.join(' · ');
  return `${unique.slice(0, 2).join(' · ')} (+${unique.length - 2})`;
}

function shortenBrief(text, maxLen = 84) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function parseJsonArgArray(val) {
  if (Array.isArray(val)) return val.map((x) => unwrapToolArg(x));
  if (typeof val !== 'string') return [];
  const trimmed = val.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed.map((x) => String(x));
  } catch {
    // ignore
  }
  return [];
}

function extractJsonPayloadFromOutput(contentStr, startChar = '{') {
  if (!contentStr || typeof contentStr !== 'string') return null;
  const endChar = startChar === '[' ? ']' : '}';
  const startIdx = contentStr.indexOf(startChar);
  if (startIdx === -1) return null;

  const tail = contentStr.slice(startIdx).trim();
  try {
    return JSON.parse(tail);
  } catch {
    // Scan balanced JSON block if trailing prose follows the JSON object/array
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIdx; i < contentStr.length; i++) {
    const ch = contentStr[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === startChar) {
      depth++;
    } else if (ch === endChar) {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(contentStr.slice(startIdx, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function stripToolTimestampHeaders(contentStr) {
  return String(contentStr || '').replace(/^(?:(?:Created At|Completed At):[^\n]*\r?\n)+/i, '').trimStart();
}

function inspectSubagentTranscriptCached(rawTranscriptPath) {
  const transcriptPath = resolveContainedBrainFile(preferCompactTranscriptPath(rawTranscriptPath), { ext: '.jsonl' });
  if (!transcriptPath) return null;

  let st;
  try {
    st = statSync(transcriptPath);
  } catch {
    return null;
  }

  const cached = lruGet(subagentInspectCache, transcriptPath);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size && cached.ino === st.ino) {
    return cached.data;
  }

  let steps = 0;
  let toolCalls = 0;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let currentContextTokens = 0;
  let maxObservedContextTokens = 0;
  let lastModelRaw = '';
  let firstStepIso = '';
  let lastStepIso = new Date(st.mtimeMs).toISOString();
  let lastStepType = '';
  let lastToolNames = [];
  let lastActionDesc = null;
  let lastPlannerEndedClean = false;
  let reportedBack = false;
  let postedDone = false;
  let isSwarmWaiting = false;

  try {
    const raw = readFileSync(transcriptPath, 'utf8').replace(/^\uFEFF/, '');
    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let o;
      try {
        o = JSON.parse(trimmed);
      } catch {
        continue;
      }
      if (o.created_at) {
        if (!firstStepIso) firstStepIso = o.created_at;
        lastStepIso = o.created_at;
      }
      lastStepType = o.type || lastStepType;

      if (o.type === 'SYSTEM_MESSAGE' || o.type === 'USER_INPUT') {
        // A new wakeup/prompt after a previous wait or [done] means a new turn started
        if (steps > 0) {
          isSwarmWaiting = false;
          postedDone = false;
        }
      } else if (o.type === 'CHECKPOINT') {
        inputTokens += Number(o.input_tokens) || 0;
        cacheReadTokens += Number(o.cache_read_tokens) || 0;
        outputTokens += Number(o.output_tokens) || 0;
      } else if (o.type === 'PLANNER_RESPONSE') {
        steps++;
        if (o.model) lastModelRaw = o.model;
        const inTok = Number(o.input_tokens) || 0;
        const cacheTok = Number(o.cache_read_tokens) || 0;
        const outTok = Number(o.output_tokens) || 0;
        const ctxTok = inTok + cacheTok;
        inputTokens += inTok;
        cacheReadTokens += cacheTok;
        outputTokens += outTok;
        if (ctxTok > 0) {
          currentContextTokens = ctxTok;
          if (ctxTok > maxObservedContextTokens) maxObservedContextTokens = ctxTok;
        }

        const calls = Array.isArray(o.tool_calls) ? o.tool_calls : [];
        toolCalls += calls.length;
        lastToolNames = calls.map((c) => c.name);
        isSwarmWaiting = lastToolNames.includes('swarm_wait');

        if (calls.length === 0) {
          lastPlannerEndedClean = true;
          lastActionDesc = { actKey: 'sqAct.clean_done' };
        } else {
          lastPlannerEndedClean = false;
          const meaningful = calls.map(describeToolCallShort).filter(Boolean);
          const postCalls = calls.filter((c) => c.name === 'post_message');
          const hasDonePost = postCalls.some((c) => /\[done\]/i.test(unwrapToolArg(c.args?.text || '')));

          if (hasDonePost) {
            postedDone = true;
            reportedBack = true;
            lastActionDesc = { actKey: 'sqAct.posted_done' };
          } else if (lastToolNames.includes('send_message')) {
            reportedBack = true;
            lastActionDesc = { actKey: 'sqAct.reported_back' };
          } else if (postCalls.length > 0 && isSwarmWaiting) {
            lastActionDesc = { actKey: 'sqAct.swarm_post_wait' };
          } else if (postCalls.length > 0) {
            lastActionDesc = { actKey: 'sqAct.swarm_post' };
          } else if (isSwarmWaiting) {
            lastActionDesc = { actKey: 'sqAct.swarm_wait' };
          } else {
            reportedBack = false;
            lastActionDesc =
              meaningful[meaningful.length - 1] || { kind: 'raw', name: calls[calls.length - 1].name, target: '' };
          }
        }
      }
    }
  } catch {
    // ignore read error
  }

  const meta = getModelMeta(lastModelRaw || '', maxObservedContextTokens);
  const activeTokens = inputTokens + outputTokens;
  const totalProcessedTokens = inputTokens + cacheReadTokens + outputTokens;
  const contextPercent =
    meta.contextWindow > 0 ? Math.round((currentContextTokens / meta.contextWindow) * 1000) / 10 : 0;

  const data = {
    steps,
    toolCalls,
    inputTokens,
    cacheReadTokens,
    outputTokens,
    activeTokens,
    totalProcessedTokens,
    currentContextTokens,
    contextWindow: meta.contextWindow,
    contextPercent,
    modelId: lastModelRaw || '',
    model: lastModelRaw ? meta.displayName : '—',
    firstStepIso,
    lastStepIso,
    mtimeMs: st.mtimeMs,
    lastStepType,
    lastToolNames,
    lastActionDesc,
    lastPlannerEndedClean,
    reportedBack,
    postedDone,
    isSwarmWaiting,
  };

  lruSet(subagentInspectCache, transcriptPath, { mtimeMs: st.mtimeMs, size: st.size, ino: st.ino, data }, 128);
  return data;
}

function formatSquadActionDesc(desc, lang = 'en') {
  if (!desc) return '';
  if (desc.actKey) return t(lang, desc.actKey);
  return formatCauseDesc(desc, lang);
}

function buildSquadState(parsed, convId = null, includeLiveDetails = true, lang = 'en') {
  const gtSwarm = includeLiveDetails && convId ? readSwarmMembersGroundTruth(convId) : null;
  const gtSubagents = includeLiveDetails && convId ? readSubagentsGroundTruth(convId) : [];

  // 1) Merge Swarm workers: ground-truth members.json is authoritative; transcript supplies taskSummary & timestamps
  const mergedSwarmMap = new Map();
  for (const w of parsed.swarmWorkers || []) {
    mergedSwarmMap.set(w.name, { ...w, killed: w.status === 'killed', fromGroundTruth: false });
  }
  if (gtSwarm) {
    for (const gw of gtSwarm.workers) {
      const prev = mergedSwarmMap.get(gw.name) || {};
      mergedSwarmMap.set(gw.name, {
        ...prev,
        name: gw.name,
        role: gw.name,
        swarmRole: gw.swarmRole,
        conversationId: gw.conversationId || prev.conversationId || '',
        model: gw.model || prev.model || '',
        workspaceMode: gw.workspaceMode || prev.workspaceMode || 'inherit',
        wakeMode: gw.wakeMode,
        phase: gw.phase,
        killed: gw.killed,
        status: gw.killed ? 'killed' : gw.wakeMode === 'working' ? 'working' : 'waiting',
        taskSummary: prev.taskSummary || '',
        spawnedAt: prev.spawnedAt || '',
        updatedAt: prev.updatedAt || '',
        fromGroundTruth: true,
      });
    }
  }

  const swarmWorkers = Array.from(mergedSwarmMap.values());
  const swarmConvIds = new Set(swarmWorkers.map((w) => w.conversationId).filter(Boolean));
  const swarmNames = new Set(swarmWorkers.map((w) => w.name.toLowerCase()));
  const hasSwarm = Boolean(gtSwarm || parsed.swarmActive || swarmWorkers.length > 0);
  const swarmTitle = gtSwarm?.title || parsed.swarmTitle || '';

  // 2) Merge invoke_subagent members (deduplicating against swarm workers so workers never appear twice!)
  const mergedSubMap = new Map();
  for (const sub of parsed.spawnedSubagents || []) {
    if (sub.conversationId && swarmConvIds.has(sub.conversationId)) continue;
    mergedSubMap.set(sub.conversationId, { ...sub });
  }
  for (const gs of gtSubagents) {
    if (swarmConvIds.has(gs.conversationId)) continue;
    if (hasSwarm) {
      const swRoleMatch = /^Swarm Worker\s*\(([^)]+)\)$/i.exec(gs.role || '');
      if (swRoleMatch && swarmNames.has(swRoleMatch[1].trim().toLowerCase())) continue;
    }
    const prev = mergedSubMap.get(gs.conversationId);
    if (prev) {
      prev.killed = gs.killed || prev.killed;
      if (!prev.role || prev.role === 'Subagent') prev.role = gs.role;
      if (!prev.typeName) prev.typeName = gs.typeName;
    } else {
      mergedSubMap.set(gs.conversationId, {
        conversationId: gs.conversationId,
        role: gs.role || gs.typeName || 'Subagent',
        typeName: gs.typeName || '',
        taskSummary: '',
        workspaceMode: 'inherit',
        requestedModel: '',
        spawnedAt: '',
        killed: gs.killed,
        stateDetail: '',
      });
    }
  }

  const subList = Array.from(mergedSubMap.values());
  const hasSubs = subList.length > 0;

  if (!hasSwarm && !hasSubs) {
    return {
      mode: 'none',
      swarmTitle: '',
      totalCount: 0,
      activeCount: 0,
      waitingCount: 0,
      doneCount: 0,
      killedCount: 0,
      totalActiveTokens: 0,
      totalCacheReadTokens: 0,
      totalProcessedTokens: 0,
      totalSteps: 0,
      members: [],
    };
  }

  const now = Date.now();
  const members = [];

  // Process invoke_subagent members
  for (const sub of subList) {
    const subPath = includeLiveDetails ? findTranscriptByConvId(sub.conversationId) : null;
    const live = subPath && existsSync(subPath) ? inspectSubagentTranscriptCached(subPath) : null;

    const liveAction = formatSquadActionDesc(live?.lastActionDesc, lang);
    let status = 'waiting';
    let statusLabel = t(lang, 'sqStatus.waiting');
    let currentActivity = sub.stateDetail || '';

    if (sub.killed) {
      status = 'killed';
      statusLabel = t(lang, 'sqStatus.killed');
      currentActivity =
        live?.reportedBack || live?.postedDone ? t(lang, 'sqAct.killed_done') : t(lang, 'sqAct.killed_stop');
    } else if (live) {
      const ageSinceWrite = now - live.mtimeMs;
      if (live.reportedBack || live.postedDone || live.lastPlannerEndedClean) {
        status = 'done';
        statusLabel = t(lang, 'sqStatus.done');
        currentActivity = liveAction || t(lang, 'sqAct.done_default');
      } else if (ageSinceWrite <= 90_000) {
        status = 'working';
        statusLabel = t(lang, 'sqStatus.working');
        currentActivity = liveAction || t(lang, 'sqAct.working_default');
      } else if (ageSinceWrite <= 5 * 60 * 1000 && live.lastToolNames.length > 0) {
        status = 'working';
        statusLabel = t(lang, 'sqStatus.working');
        currentActivity = liveAction || t(lang, 'sqAct.working_tool');
      } else {
        status = 'waiting';
        statusLabel = t(lang, 'sqStatus.idle');
        currentActivity = liveAction || t(lang, 'sqAct.idle_default');
      }
    } else {
      const spawnAge = sub.spawnedAt ? now - Date.parse(sub.spawnedAt) : Number.POSITIVE_INFINITY;
      if (Number.isFinite(spawnAge) && spawnAge <= 45_000) {
        status = 'working';
        statusLabel = t(lang, 'sqStatus.starting');
        currentActivity = t(lang, 'sqAct.starting_default');
      } else {
        status = 'waiting';
        statusLabel = t(lang, 'sqStatus.pending');
        currentActivity = sub.stateDetail || t(lang, 'sqAct.pending_default');
      }
    }

    const startMs = Date.parse(live?.firstStepIso || sub.spawnedAt || '');
    const endMs = status === 'working' ? now : Date.parse(live?.lastStepIso || sub.spawnedAt || '');
    const durationMs = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs ? endMs - startMs : 0;

    members.push({
      id: sub.conversationId,
      kind: 'subagent',
      name: sub.role || sub.typeName || 'Subagent',
      role: sub.role || 'Subagent',
      typeName: sub.typeName || '',
      taskSummary: sub.taskSummary || '',
      workspaceMode: sub.workspaceMode || 'inherit',
      status,
      statusLabel,
      currentActivity,
      model:
        live?.modelId
          ? live.model
          : sub.requestedModel
            ? getModelMeta(sub.requestedModel).displayName
            : t(lang, 'modelInherit'),
      steps: live?.steps || 0,
      toolCalls: live?.toolCalls || 0,
      inputTokens: live?.inputTokens || 0,
      cacheReadTokens: live?.cacheReadTokens || 0,
      outputTokens: live?.outputTokens || 0,
      activeTokens: live?.activeTokens || 0,
      totalProcessedTokens: live?.totalProcessedTokens || 0,
      currentContextTokens: live?.currentContextTokens || 0,
      contextWindow: live?.contextWindow || 0,
      contextPercent: live?.contextPercent || 0,
      durationMs,
      lastUpdatedAt: live?.lastStepIso || sub.spawnedAt || '',
    });
  }

  // Process /swarm workers
  const statusLabelMap = {
    working: t(lang, 'sqStatus.working'),
    waiting: t(lang, 'sqStatus.waiting'),
    done: t(lang, 'sqStatus.done'),
    killed: t(lang, 'sqStatus.killed'),
  };

  for (const w of swarmWorkers) {
    const subPath = includeLiveDetails && w.conversationId ? findTranscriptByConvId(w.conversationId) : null;
    const live = subPath && existsSync(subPath) ? inspectSubagentTranscriptCached(subPath) : null;
    const liveAction = formatSquadActionDesc(live?.lastActionDesc, lang);

    let status = 'waiting';
    if (w.killed || w.status === 'killed') {
      status = 'killed';
    } else if (w.fromGroundTruth) {
      if (w.wakeMode === 'working') {
        if (live?.postedDone && live?.isSwarmWaiting) status = 'done';
        else if (live?.isSwarmWaiting) status = 'waiting';
        else status = 'working';
      } else if (live?.postedDone || live?.reportedBack || live?.lastPlannerEndedClean) {
        status = 'done';
      } else {
        status = 'waiting';
      }
    } else {
      status = w.status === 'stopped' ? 'waiting' : w.status || 'waiting';
      if (!['working', 'waiting', 'done', 'killed'].includes(status)) status = 'waiting';
      if (live) {
        const ageSinceWrite = now - live.mtimeMs;
        if (live.postedDone || live.reportedBack || live.lastPlannerEndedClean) {
          status = 'done';
        } else if (live.isSwarmWaiting) {
          status = 'waiting';
        } else if (ageSinceWrite <= 45_000) {
          status = 'working';
        } else if (status === 'working') {
          status = 'waiting';
        }
      }
    }

    let currentActivity = '';
    if (status === 'killed') {
      currentActivity =
        live?.postedDone || live?.reportedBack
          ? t(lang, 'sqAct.killed_swarm_done')
          : t(lang, 'sqAct.killed_swarm');
    } else if (status === 'done') {
      currentActivity = liveAction || t(lang, 'sqAct.posted_done');
    } else if (status === 'waiting') {
      currentActivity = liveAction || t(lang, 'sqAct.swarm_wait');
    } else {
      currentActivity = liveAction || t(lang, 'sqAct.working_swarm');
    }

    const startMs = Date.parse(live?.firstStepIso || w.spawnedAt || '');
    const endMs = status === 'working' ? now : Date.parse(live?.lastStepIso || w.updatedAt || w.spawnedAt || '');
    const durationMs = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs ? endMs - startMs : 0;

    members.push({
      id: w.conversationId || `swarm:${w.name}`,
      kind: 'swarm',
      name: w.name,
      role: w.role || w.name,
      typeName: 'swarm',
      taskSummary: w.taskSummary || '',
      workspaceMode: w.workspaceMode || 'inherit',
      status,
      statusLabel: statusLabelMap[status] || t(lang, 'sqStatus.waiting'),
      currentActivity,
      model: live?.modelId ? live.model : w.model ? getModelMeta(w.model).displayName : t(lang, 'modelFollowCoord'),
      steps: live?.steps || 0,
      toolCalls: live?.toolCalls || 0,
      inputTokens: live?.inputTokens || 0,
      cacheReadTokens: live?.cacheReadTokens || 0,
      outputTokens: live?.outputTokens || 0,
      activeTokens: live?.activeTokens || 0,
      totalProcessedTokens: live?.totalProcessedTokens || 0,
      currentContextTokens: live?.currentContextTokens || 0,
      contextWindow: live?.contextWindow || 0,
      contextPercent: live?.contextPercent || 0,
      durationMs,
      lastUpdatedAt: live?.lastStepIso || w.updatedAt || w.spawnedAt || '',
    });
  }

  // Sort: working -> waiting -> done -> killed, then by activeTokens desc
  const statusRank = { working: 0, waiting: 1, done: 2, killed: 3 };
  members.sort((a, b) => {
    const r = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
    if (r !== 0) return r;
    return b.activeTokens - a.activeTokens;
  });

  let activeCount = 0;
  let waitingCount = 0;
  let doneCount = 0;
  let killedCount = 0;
  let totalActiveTokens = 0;
  let totalCacheReadTokens = 0;
  let totalProcessedTokens = 0;
  let totalSteps = 0;

  for (const m of members) {
    if (m.status === 'working') activeCount++;
    else if (m.status === 'waiting') waitingCount++;
    else if (m.status === 'done') doneCount++;
    else if (m.status === 'killed') killedCount++;
    totalActiveTokens += m.activeTokens;
    totalCacheReadTokens += m.cacheReadTokens;
    totalProcessedTokens += m.totalProcessedTokens;
    totalSteps += m.steps;
  }

  const mode = hasSwarm && hasSubs ? 'mixed' : hasSwarm ? 'swarm' : 'subagents';
  return {
    mode,
    swarmTitle,
    totalCount: members.length,
    activeCount,
    waitingCount,
    doneCount,
    killedCount,
    totalActiveTokens,
    totalCacheReadTokens,
    totalProcessedTokens,
    totalSteps,
    members,
  };
}

function createTranscriptParserState(lastUpdatedIso) {
  return {
    userTurns: 0,
    totalToolCalls: 0,
    mcpToolCalls: 0,
    sysToolCalls: 0,
    cumulativeOutputTokens: 0,
    totalCacheReadTokens: 0,
    totalFreshInputTokens: 0,
    firstUserTitle: '',
    lastModelRaw: '',
    prevPositiveModelRaw: '',
    lastSettingsModelHint: '',
    lastSettingsModelTurn: 0,
    maxObservedContextTokens: 0,
    lastUpdatedIso,
    estUserTokens: 0,
    estAssistantTokens: 0,
    estMcpToolTokens: 0,
    estSysToolTokens: 0,
    estCheckpointSummaryTokens: 0,
    pendingToolTypes: [],
    turnToolCalls: [],
    pendingCauses: [],
    pendingCauseStepIndex: null,
    prevContextTokens: 0,
    prevCycleContextTokens: 0,
    cycleIndex: 0,
    pendingCheckpointIdx: -1,
    awaitingPostCheckpointMeasurement: false,
    lastCheckpointStepIndex: -1,
    lastExplicitCheckpointStepIndex: -1,
    swarmActive: false,
    swarmTitle: '',
    plannerSteps: [],
    checkpoints: [],
    modelSwitches: [],
    spawnedSubagentsMap: new Map(),
    swarmWorkersMap: new Map(),
  };
}

function cloneTranscriptParserState(s) {
  return {
    ...s,
    pendingToolTypes: s.pendingToolTypes.slice(),
    turnToolCalls: s.turnToolCalls.map((c) => ({ ...c })),
    pendingCauses: s.pendingCauses.slice(),
    plannerSteps: s.plannerSteps.slice(),
    checkpoints: s.checkpoints.map((cp) => ({ ...cp })),
    modelSwitches: s.modelSwitches.slice(),
    spawnedSubagentsMap: new Map(Array.from(s.spawnedSubagentsMap.entries(), ([k, v]) => [k, { ...v }])),
    swarmWorkersMap: new Map(Array.from(s.swarmWorkersMap.entries(), ([k, v]) => [k, { ...v }])),
  };
}

function applyTranscriptLine(s, rawLine) {
  const trimmed = rawLine.trim();
  if (!trimmed) return false;
  let step;
  try {
    step = JSON.parse(trimmed);
  } catch {
    return false;
  }

  if (step.created_at) s.lastUpdatedIso = step.created_at;

  if (step.type === 'CHECKPOINT') {
    const cpInTok = Number(step.input_tokens) || 0;
    const cpCacheTok = Number(step.cache_read_tokens) || 0;
    const cpOutTok = Number(step.output_tokens) || 0;
    s.cumulativeOutputTokens += cpOutTok;
    s.totalCacheReadTokens += cpCacheTok;
    s.totalFreshInputTokens += cpInTok;

    const beforeTok = cpCacheTok + cpInTok || s.prevContextTokens;
    const summaryTok = cpOutTok || estimateTokens(step.content || '');
    const cp = {
      stepIndex: step.step_index ?? s.plannerSteps.length,
      createdAt: step.created_at || s.lastUpdatedIso,
      beforeTokens: beforeTok,
      afterTokens: null,
      summaryTokens: summaryTok,
      implicit: false,
      kind: 'checkpoint',
    };
    s.checkpoints.push(cp);
    s.pendingCheckpointIdx = s.checkpoints.length - 1;
    s.awaitingPostCheckpointMeasurement = true;
    s.lastCheckpointStepIndex = cp.stepIndex;
    s.lastExplicitCheckpointStepIndex = cp.stepIndex;
    s.cycleIndex++;
    s.prevCycleContextTokens = 0;

    s.estUserTokens = 0;
    s.estAssistantTokens = 0;
    s.estMcpToolTokens = 0;
    s.estSysToolTokens = 0;
    s.estCheckpointSummaryTokens = summaryTok;
    s.pendingToolTypes = [];
    s.turnToolCalls = [];
    s.pendingCauses = [];
    s.pendingCauseStepIndex = null;
    return true;
  }

  if (step.type === 'USER_INPUT') {
    s.userTurns++;
    const contentStr = typeof step.content === 'string' ? step.content : JSON.stringify(step.content || '');
    const titleSnippet = extractPromptTitle(contentStr);
    if (!s.firstUserTitle) s.firstUserTitle = titleSnippet;
    if (/^\/swarm\b/i.test(titleSnippet)) {
      s.swarmActive = true;
    }
    const setBacktick = /Model Selection`\s+from\s+.*?\s+to\s+`([^`\n<]+)`/i.exec(contentStr);
    const setPlain = !setBacktick
      ? /Model Selection`\s+from\s+.*?\s+to\s+([^\n<]+?)(?:\.(?:\s|$|<)|\n|<|$)/i.exec(contentStr)
      : null;
    const rawHint = (setBacktick?.[1] || setPlain?.[1] || '').replace(/^[`'"]+|[`'"]+$/g, '').trim();
    if (rawHint) {
      s.lastSettingsModelHint = rawHint;
      s.lastSettingsModelTurn = s.userTurns;
    }

    const hasMedia = Array.isArray(step.media) && step.media.length > 0;
    if (titleSnippet) {
      const shortPrompt = titleSnippet.length > 34 ? `${titleSnippet.slice(0, 32)}…` : titleSnippet;
      s.pendingCauses.push({ kind: 'prompt', text: shortPrompt, hasMedia });
      if (s.pendingCauseStepIndex === null) s.pendingCauseStepIndex = step.step_index ?? s.plannerSteps.length;
    }
    s.estUserTokens += estimateTokens(contentStr);
    if (hasMedia) {
      s.estUserTokens += step.media.length * 800;
    }
    s.pendingToolTypes = [];
    s.turnToolCalls = [];
    return true;
  }

  if (step.type === 'PLANNER_RESPONSE') {
    if (step.model) s.lastModelRaw = step.model;
    const inTok = Number(step.input_tokens) || 0;
    const cacheTok = Number(step.cache_read_tokens) || 0;
    const outTok = Number(step.output_tokens) || 0;
    const ctxTok = inTok + cacheTok;
    if (ctxTok > s.maxObservedContextTokens) s.maxObservedContextTokens = ctxTok;
    s.cumulativeOutputTokens += outTok;
    s.totalCacheReadTokens += cacheTok;
    s.totalFreshInputTokens += inTok;

    let deltaTokens = 0;
    let causeDescs = null;
    let causeStepIndex = step.step_index ?? s.plannerSteps.length;

    // Ignore zero-context PLANNER_RESPONSE turns so they never wipe context/checkpoints
    if (ctxTok > 0) {
      const stepModel = step.model || s.lastModelRaw || '';
      if (s.pendingCheckpointIdx >= 0 && s.checkpoints[s.pendingCheckpointIdx]) {
        s.checkpoints[s.pendingCheckpointIdx].afterTokens = ctxTok;
        s.pendingCheckpointIdx = -1;
        s.awaitingPostCheckpointMeasurement = false;
      } else if (s.prevContextTokens > 60_000 && ctxTok < s.prevContextTokens * 0.65) {
        const switchedModel = Boolean(stepModel && s.prevPositiveModelRaw && stepModel !== s.prevPositiveModelRaw);
        if (switchedModel) {
          // Model switch token drop is NOT a CHECKPOINT and MUST NOT create a fake checkpoint badge or re-arm guard
          s.modelSwitches.push({
            stepIndex: step.step_index ?? s.plannerSteps.length,
            createdAt: step.created_at || s.lastUpdatedIso,
            fromModel: s.prevPositiveModelRaw,
            toModel: stepModel,
            beforeTokens: s.prevContextTokens,
            afterTokens: ctxTok,
          });
          s.prevCycleContextTokens = 0;
        } else {
          // Same-model inferred drop (no explicit CHECKPOINT event): label separately and NEVER re-arm terminate guard
          s.estUserTokens = 0;
          s.estAssistantTokens = 0;
          s.estMcpToolTokens = 0;
          s.estSysToolTokens = 0;
          s.estCheckpointSummaryTokens = Math.min(12_000, Math.round(ctxTok * 0.2));
          const implicitIdx = step.step_index ?? s.plannerSteps.length;
          s.lastCheckpointStepIndex = implicitIdx;
          s.cycleIndex++;
          s.prevCycleContextTokens = 0;
          s.checkpoints.push({
            stepIndex: implicitIdx,
            createdAt: step.created_at || s.lastUpdatedIso,
            beforeTokens: s.prevContextTokens,
            afterTokens: ctxTok,
            summaryTokens: s.estCheckpointSummaryTokens,
            implicit: true,
            kind: 'implicit_drop',
          });
        }
      }

      deltaTokens = s.prevCycleContextTokens > 0 ? ctxTok - s.prevCycleContextTokens : 0;
      causeDescs = s.prevCycleContextTokens > 0 ? s.pendingCauses.slice() : null;
      causeStepIndex =
        s.prevCycleContextTokens > 0 && s.pendingCauseStepIndex !== null
          ? s.pendingCauseStepIndex
          : (step.step_index ?? s.plannerSteps.length);

      s.prevContextTokens = ctxTok;
      s.prevCycleContextTokens = ctxTok;
      if (stepModel) s.prevPositiveModelRaw = stepModel;
    }

    const calls = Array.isArray(step.tool_calls) ? step.tool_calls : [];
    s.totalToolCalls += calls.length;
    let stepSubagentCalls = 0;
    s.pendingToolTypes = [];
    s.turnToolCalls = [];
    s.pendingCauses = [];
    s.pendingCauseStepIndex = calls.length > 0 ? (step.step_index ?? s.plannerSteps.length) : null;

    for (const tc of calls) {
      if (tc.name === 'invoke_subagent') stepSubagentCalls++;
      const isMcp = isMcpToolName(tc.name);
      if (isMcp) s.mcpToolCalls++;
      else s.sysToolCalls++;
      s.pendingToolTypes.push(isMcp ? 'mcp' : 'sys');
      s.turnToolCalls.push({
        name: tc.name || '',
        args: tc.args || {},
        createdAt: step.created_at || s.lastUpdatedIso,
        matched: false,
      });
      const causeDesc = describeToolCallShort(tc);
      if (causeDesc) s.pendingCauses.push(causeDesc);

      if (tc.name === 'manage_subagents') {
        const act = unwrapToolArg(tc.args?.Action || '').toLowerCase();
        if (act === 'kill_all') {
          for (const sub of s.spawnedSubagentsMap.values()) {
            sub.killed = true;
          }
        } else if (act === 'kill') {
          const ids = parseJsonArgArray(tc.args?.ConversationIds);
          for (const cid of ids) {
            if (s.spawnedSubagentsMap.has(cid)) {
              s.spawnedSubagentsMap.get(cid).killed = true;
            }
          }
        }
      }

      if (tc.name === 'swarm') {
        s.swarmActive = true;
        const act = unwrapToolArg(tc.args?.action || '').toLowerCase();
        const tsNow = step.created_at || s.lastUpdatedIso;
        if (act === 'title') {
          const titleVal = unwrapToolArg(tc.args?.title || '');
          if (titleVal) s.swarmTitle = titleVal;
        } else if (act === 'add') {
          const baseName = unwrapToolArg(tc.args?.name || 'worker');
          const brief = unwrapToolArg(tc.args?.brief || '');
          const model = unwrapToolArg(tc.args?.model || '');
          const workspaceMode = unwrapToolArg(tc.args?.workspace || 'inherit');
          const tasks = parseJsonArgArray(tc.args?.tasks);
          const countN = Number(unwrapToolArg(tc.args?.n || '')) || 0;
          const targets =
            tasks.length > 0
              ? tasks.map((taskTxt, idx) => ({
                  name: `${baseName}-${idx + 1}`,
                  taskSummary: shortenBrief(taskTxt ? `${taskTxt} — ${brief}` : brief, 92),
                }))
              : countN > 1
                ? Array.from({ length: countN }, (_, idx) => ({
                    name: `${baseName}-${idx + 1}`,
                    taskSummary: shortenBrief(brief, 92),
                  }))
                : [{ name: baseName, taskSummary: shortenBrief(brief, 92) }];

          for (const item of targets) {
            const prev = s.swarmWorkersMap.get(item.name);
            s.swarmWorkersMap.set(item.name, {
              name: item.name,
              role: item.name,
              taskSummary: item.taskSummary,
              model: model || prev?.model || '',
              workspaceMode,
              status: 'working',
              spawnedAt: tsNow,
              updatedAt: tsNow,
              conversationId: prev?.conversationId || '',
            });
          }
        } else if (act === 'model') {
          const wName = unwrapToolArg(tc.args?.name || '');
          const newMod = unwrapToolArg(tc.args?.model || '');
          if (newMod) {
            if (wName === 'all') {
              for (const w of s.swarmWorkersMap.values()) {
                if (w.status !== 'killed') {
                  w.model = newMod;
                  w.updatedAt = tsNow;
                }
              }
            } else if (wName && s.swarmWorkersMap.has(wName)) {
              const w = s.swarmWorkersMap.get(wName);
              w.model = newMod;
              w.updatedAt = tsNow;
            } else if (wName) {
              // Sharded worker group update by base name (e.g. name="worker" -> worker-1, worker-2, ...)
              const prefix = `${wName}-`;
              for (const [k, w] of s.swarmWorkersMap.entries()) {
                if (k.startsWith(prefix) && /^\d+$/.test(k.slice(prefix.length)) && w.status !== 'killed') {
                  w.model = newMod;
                  w.updatedAt = tsNow;
                }
              }
            }
          }
        } else if (act === 'kill') {
          const wName = unwrapToolArg(tc.args?.name || '');
          if (wName && s.swarmWorkersMap.has(wName)) {
            const w = s.swarmWorkersMap.get(wName);
            w.status = 'killed';
            w.updatedAt = tsNow;
          }
        }
      }

      const argTok = estimateTokens(`${tc.name} ${JSON.stringify(tc.args || {})}`);
      if (isMcp) s.estMcpToolTokens += argTok;
      else s.estSysToolTokens += argTok;
    }

    if (step.content) s.estAssistantTokens += estimateTokens(step.content);

    s.plannerSteps.push({
      stepIndex: step.step_index ?? s.plannerSteps.length,
      cycleIndex: s.cycleIndex,
      userTurn: s.userTurns || 1,
      createdAt: step.created_at || '',
      model: step.model || s.lastModelRaw,
      inputTokens: inTok,
      cacheReadTokens: cacheTok,
      contextTokens: ctxTok,
      outputTokens: outTok,
      deltaTokens,
      causeDescs,
      causeStepIndex,
      toolCalls: calls.length,
      subagentCalls: stepSubagentCalls,
      toolNames: calls.map((c) => c.name).slice(0, 5),
    });
    return true;
  }

  if (step.type === 'GENERIC' || step.type === 'INVOKE_SUBAGENT') {
    const contentStr = typeof step.content === 'string' ? step.content : JSON.stringify(step.content || '');
    const tok = estimateTokens(contentStr);
    const kind = s.pendingToolTypes.shift() || 'sys';
    if (kind === 'mcp') s.estMcpToolTokens += tok;
    else s.estSysToolTokens += tok;

    const body = stripToolTimestampHeaders(contentStr);
    const hasInvokeCall = step.type === 'INVOKE_SUBAGENT' || s.turnToolCalls.some((c) => c.name === 'invoke_subagent');
    const hasManageCall = s.turnToolCalls.some((c) => c.name === 'manage_subagents');
    const hasSwarmCall = s.turnToolCalls.some((c) => c.name === 'swarm');

    if (hasInvokeCall && /^Created the following subagent:\s*\r?\n?\s*\{/i.test(body)) {
      const obj = extractJsonPayloadFromOutput(body, '{');
      const cid = obj && (obj.conversationId || obj.conversation_id);
      if (isValidConvId(cid)) {
        const matchedCall = s.turnToolCalls.find((c) => !c.matched && c.name === 'invoke_subagent') || null;
        if (matchedCall) matchedCall.matched = true;
        const role = unwrapToolArg(matchedCall?.args?.Role || matchedCall?.args?.TypeName || 'Subagent');
        const typeName = unwrapToolArg(matchedCall?.args?.TypeName || '');
        const promptBrief = shortenBrief(unwrapToolArg(matchedCall?.args?.Prompt || ''), 92);
        const workspaceMode = unwrapToolArg(matchedCall?.args?.Workspace || 'inherit');
        const requestedModel = unwrapToolArg(matchedCall?.args?.Model || '');
        if (!s.spawnedSubagentsMap.has(cid)) {
          s.spawnedSubagentsMap.set(cid, {
            conversationId: cid,
            role,
            typeName,
            taskSummary: promptBrief,
            workspaceMode,
            requestedModel: requestedModel === 'inherit' ? '' : requestedModel,
            spawnedAt: step.created_at || matchedCall?.createdAt || s.lastUpdatedIso,
            killed: false,
            stateDetail: '',
          });
        }
      }
    } else if (hasManageCall && body.includes('active subagent')) {
      const listed = extractJsonPayloadFromOutput(body, '[');
      if (Array.isArray(listed)) {
        for (const item of listed) {
          const cid = item?.conversationId || item?.conversation_id;
          if (!isValidConvId(cid)) continue;
          const existing = s.spawnedSubagentsMap.get(cid);
          if (existing) {
            if (item.stateDetail) existing.stateDetail = String(item.stateDetail);
            if (item.role && !existing.role) existing.role = String(item.role);
          } else {
            s.spawnedSubagentsMap.set(cid, {
              conversationId: cid,
              role: String(item.role || item.type || 'Subagent'),
              typeName: String(item.type || ''),
              taskSummary: '',
              workspaceMode: 'inherit',
              requestedModel: '',
              spawnedAt: item.lastStepTime || s.lastUpdatedIso,
              killed: false,
              stateDetail: String(item.stateDetail || ''),
            });
          }
        }
      }
    } else if (hasSwarmCall && body.startsWith('{')) {
      const obj = extractJsonPayloadFromOutput(body, '{');
      if (obj && typeof obj === 'object') {
        const tsNow = step.created_at || s.lastUpdatedIso;
        if (obj.status === 'titled' && typeof obj.title === 'string' && obj.title) {
          s.swarmActive = true;
          s.swarmTitle = obj.title;
        } else if (obj.status === 'added') {
          s.swarmActive = true;
          const addedList = Array.isArray(obj.members)
            ? obj.members
            : Array.isArray(obj.workers)
              ? obj.workers
              : obj.name
                ? [obj]
                : [];
          for (const item of addedList) {
            const wName = String(item?.name || '');
            if (!wName || wName === 'coordinator') continue;
            const cid = String(item.conversation_id || item.conversationId || '');
            const mod = String(item.applied_model || item.model || '');
            const existing = s.swarmWorkersMap.get(wName);
            if (existing) {
              if (isValidConvId(cid)) existing.conversationId = cid;
              if (mod) existing.model = mod;
              existing.updatedAt = tsNow;
            } else {
              s.swarmWorkersMap.set(wName, {
                name: wName,
                role: wName,
                taskSummary: '',
                model: mod,
                workspaceMode: String(item.workspace_mode || 'inherit'),
                status: 'working',
                spawnedAt: tsNow,
                updatedAt: tsNow,
                conversationId: isValidConvId(cid) ? cid : '',
              });
            }
          }
        } else if (obj.status === 'killed' && typeof obj.name === 'string') {
          s.swarmActive = true;
          const existing = s.swarmWorkersMap.get(obj.name);
          if (existing) {
            existing.status = 'killed';
            existing.updatedAt = tsNow;
          }
        } else if (Array.isArray(obj.members)) {
          s.swarmActive = true;
          if (typeof obj.title === 'string' && obj.title) s.swarmTitle = obj.title;
          for (const m of obj.members) {
            if (!m || typeof m !== 'object') continue;
            const wName = String(m.name || '');
            const mRole = String(m.role || '').toLowerCase();
            if (!wName || wName === 'coordinator' || mRole === 'coordinator') continue;
            const cid = String(m.conversation_id || m.conversationId || '');
            const mod = String(m.applied_model || m.model || '');
            const stVal =
              m.killed === true || String(m.state || '').toLowerCase() === 'killed'
                ? 'killed'
                : String(m.state || 'waiting').toLowerCase();
            const existing = s.swarmWorkersMap.get(wName);
            if (existing) {
              if (isValidConvId(cid)) existing.conversationId = cid;
              if (mod) existing.model = mod;
              if (existing.status !== 'killed') existing.status = stVal;
              existing.updatedAt = tsNow;
            } else {
              s.swarmWorkersMap.set(wName, {
                name: wName,
                role: wName,
                taskSummary: '',
                model: mod,
                workspaceMode: String(m.workspace_mode || 'inherit'),
                status: stVal,
                spawnedAt: tsNow,
                updatedAt: tsNow,
                conversationId: isValidConvId(cid) ? cid : '',
              });
            }
          }
        }
      }
    }
    return true;
  }

  return true;
}

function finalizeParsedTranscript(s) {
  return {
    userTurns: s.userTurns,
    totalToolCalls: s.totalToolCalls,
    mcpToolCalls: s.mcpToolCalls,
    sysToolCalls: s.sysToolCalls,
    cumulativeOutputTokens: s.cumulativeOutputTokens,
    totalCacheReadTokens: s.totalCacheReadTokens,
    totalFreshInputTokens: s.totalFreshInputTokens,
    firstUserTitle: s.firstUserTitle,
    lastModelRaw: s.lastModelRaw,
    lastSettingsModelHint: s.lastSettingsModelHint,
    lastSettingsModelTurn: s.lastSettingsModelTurn,
    maxObservedContextTokens: s.maxObservedContextTokens,
    lastUpdatedIso: s.lastUpdatedIso,
    estUserTokens: s.estUserTokens,
    estAssistantTokens: s.estAssistantTokens,
    estMcpToolTokens: s.estMcpToolTokens,
    estSysToolTokens: s.estSysToolTokens,
    estCheckpointSummaryTokens: s.estCheckpointSummaryTokens,
    plannerSteps: s.plannerSteps,
    checkpoints: s.checkpoints,
    modelSwitches: s.modelSwitches,
    currentCycleIndex: s.cycleIndex,
    awaitingPostCheckpointMeasurement: s.awaitingPostCheckpointMeasurement,
    lastCheckpointStepIndex: s.lastCheckpointStepIndex,
    lastExplicitCheckpointStepIndex: s.lastExplicitCheckpointStepIndex,
    spawnedSubagents: Array.from(s.spawnedSubagentsMap.values()),
    swarmActive: s.swarmActive,
    swarmTitle: s.swarmTitle,
    swarmWorkers: Array.from(s.swarmWorkersMap.values()),
  };
}

function readSliceBytes(fd, offset, length) {
  if (length <= 0 || offset < 0) return Buffer.alloc(0);
  const buf = Buffer.allocUnsafe(length);
  const n = readSync(fd, buf, 0, length, offset);
  return buf.subarray(0, n);
}

function readHeadBytes(fd, size) {
  return readSliceBytes(fd, 0, Math.min(512, size));
}

function readCommittedTailBytes(fd, committedByteOffset) {
  const len = Math.min(512, committedByteOffset);
  if (len <= 0) return Buffer.alloc(0);
  return readSliceBytes(fd, committedByteOffset - len, len);
}

function readMidBytes(fd, committedByteOffset) {
  if (committedByteOffset <= 1024) return { offset: 0, buf: Buffer.alloc(0) };
  const offset = Math.floor(committedByteOffset / 2);
  const len = Math.min(256, committedByteOffset - offset);
  return { offset, buf: readSliceBytes(fd, offset, len) };
}

function parseTranscriptCached(rawTranscriptPath) {
  const transcriptPath = resolveContainedBrainFile(preferCompactTranscriptPath(rawTranscriptPath), { ext: '.jsonl' });
  if (!transcriptPath) return null;

  let st;
  try {
    st = statSync(transcriptPath);
  } catch {
    return null;
  }

  const cached = lruGet(transcriptParseCache, transcriptPath);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size && cached.ino === st.ino) {
    return cached.parsed;
  }

  let fd = null;
  try {
    fd = openSync(transcriptPath, 'r');
    const headBuf = readHeadBytes(fd, st.size);

    // P2-11: Only reuse incremental parser state when file strictly GREW (st.size > cached.size)
    // AND inode, head (512B), midpoint (256B), and tail of committed region (512B) ALL match.
    // Same-size / smaller-size rewrites with changed mtime ALWAYS fall back to a full re-parse!
    let canIncremental = false;
    if (
      cached &&
      cached.state &&
      cached.committedByteOffset > 0 &&
      st.size > cached.size &&
      st.size >= cached.committedByteOffset &&
      (cached.ino === 0 || st.ino === 0 || cached.ino === st.ino)
    ) {
      const headOk =
        cached.headBuf &&
        headBuf.length >= cached.headBuf.length &&
        headBuf.subarray(0, cached.headBuf.length).equals(cached.headBuf);
      if (headOk) {
        const curTailBuf = readCommittedTailBytes(fd, cached.committedByteOffset);
        const tailOk =
          cached.committedTailBuf &&
          curTailBuf.length === cached.committedTailBuf.length &&
          curTailBuf.equals(cached.committedTailBuf);
        if (tailOk) {
          let midOk = true;
          if (cached.midBuf && cached.midBuf.length > 0) {
            const curMid = readSliceBytes(fd, cached.midOffset, cached.midBuf.length);
            midOk = curMid.length === cached.midBuf.length && curMid.equals(cached.midBuf);
          }
          if (midOk) {
            canIncremental = true;
          }
        }
      }
    }

    const baseState = canIncremental
      ? cached.state
      : createTranscriptParserState(new Date(st.mtimeMs).toISOString());
    const readFrom = canIncremental ? cached.committedByteOffset : 0;
    const readLen = Math.max(0, st.size - readFrom);

    let committedByteOffset = readFrom;
    let trailingLine = '';

    if (readLen > 0) {
      const chunkBuf = Buffer.allocUnsafe(readLen);
      const bytesRead = readSync(fd, chunkBuf, 0, readLen, readFrom);
      const actualBuf = chunkBuf.subarray(0, bytesRead);

      const lastNl = actualBuf.lastIndexOf(0x0a);
      if (lastNl !== -1) {
        let completeText = actualBuf.subarray(0, lastNl + 1).toString('utf8');
        if (readFrom === 0) completeText = completeText.replace(/^\uFEFF/, '');
        for (const line of completeText.split(/\r?\n/)) {
          applyTranscriptLine(baseState, line);
        }
        committedByteOffset = readFrom + lastNl + 1;
        if (lastNl + 1 < actualBuf.length) {
          trailingLine = actualBuf.subarray(lastNl + 1).toString('utf8');
        }
      } else {
        trailingLine = actualBuf.toString('utf8');
        if (readFrom === 0) trailingLine = trailingLine.replace(/^\uFEFF/, '');
      }
    }

    // Parse complete trailing line without newline ephemerally so later appends never double-count or corrupt
    let effectiveState = baseState;
    if (trailingLine && trailingLine.trim()) {
      const eph = cloneTranscriptParserState(baseState);
      if (applyTranscriptLine(eph, trailingLine)) {
        effectiveState = eph;
      }
    }

    const parsed = finalizeParsedTranscript(effectiveState);
    const committedTailBuf = readCommittedTailBytes(fd, committedByteOffset);
    const midSnap = readMidBytes(fd, committedByteOffset);
    lruSet(
      transcriptParseCache,
      transcriptPath,
      {
        mtimeMs: st.mtimeMs,
        size: st.size,
        ino: st.ino,
        headBuf,
        committedTailBuf,
        midOffset: midSnap.offset,
        midBuf: midSnap.buf,
        committedByteOffset,
        state: baseState,
        parsed,
      },
      16,
    );
    return parsed;
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

export function analyzeConversation({
  conversationId = null,
  transcriptPath = null,
  workspacePaths = null,
  fallbackWorkspacePaths = null,
  strictEmptyWhenUnmatched = false,
  includeRollingUsage = true,
  includeEnv = true,
  includeRecent = true,
  language = null,
} = {}) {
  const safeConvId = isValidConvId(conversationId) ? conversationId : null;
  const compactArgPath = transcriptPath
    ? resolveContainedBrainFile(preferCompactTranscriptPath(transcriptPath), { ext: '.jsonl' })
    : null;
  const initialPrefs = loadPrefs(safeConvId);
  const initialLang =
    isValidPrefLanguage(language) && language !== 'auto' ? language : initialPrefs.resolvedLanguage || 'en';
  const needRecentList = includeRecent || (!safeConvId && !compactArgPath);
  const recent = needRecentList
    ? listRecentConversations(15, initialLang)
    : { activeConversationId: safeConvId, conversations: [] };

  let target = null;
  if (safeConvId) {
    target = recent.conversations.find((c) => c.conversationId === safeConvId) || null;
    if (!target) {
      const explicitPath = compactArgPath || findTranscriptByConvId(safeConvId);
      const sess = loadConvState(safeConvId) || null;
      const safeSessPath = sess?.transcriptPath
        ? resolveContainedBrainFile(preferCompactTranscriptPath(sess.transcriptPath), { ext: '.jsonl' })
        : null;
      if (explicitPath || sess) {
        let mtimeMs = sess?.updatedAtMs || 0;
        if (explicitPath) {
          try {
            mtimeMs = Math.max(mtimeMs, statSync(explicitPath).mtimeMs);
          } catch {
            // ignore TOCTOU
          }
        }
        target = {
          conversationId: safeConvId,
          transcriptPath: explicitPath || safeSessPath || '',
          workspacePaths:
            Array.isArray(workspacePaths) && workspacePaths.length > 0
              ? workspacePaths
              : sess?.workspacePaths || [],
          cwd: (Array.isArray(workspacePaths) && workspacePaths[0]) || sess?.cwd || '',
          modelName: sess?.modelName || '',
          title: '',
          mtimeMs,
        };
      }
    }
  }
  if (!target && compactArgPath && existsSync(compactArgPath)) {
    let mtimeMs = 0;
    try {
      mtimeMs = statSync(compactArgPath).mtimeMs;
    } catch {
      // ignore
    }
    target = {
      conversationId: safeConvId || basename(dirname(dirname(dirname(compactArgPath)))),
      transcriptPath: compactArgPath,
      workspacePaths: Array.isArray(workspacePaths) ? workspacePaths : [],
      cwd: (Array.isArray(workspacePaths) && workspacePaths[0]) || '',
      modelName: '',
      title: '',
      mtimeMs,
    };
  }
  if (!target && !safeConvId && !strictEmptyWhenUnmatched) {
    const activeObj = recent.activeConversationId
      ? recent.conversations.find((c) => c.conversationId === recent.activeConversationId)
      : null;
    const newest = recent.conversations[0] || null;
    if (activeObj && newest && Math.abs((activeObj.mtimeMs || 0) - (newest.mtimeMs || 0)) <= 4000) {
      target = activeObj;
    } else {
      target = newest || activeObj;
    }
  }

  const candidateResolved =
    compactArgPath || target?.transcriptPath || (safeConvId ? findTranscriptByConvId(safeConvId) : null);
  const resolvedTranscript = candidateResolved
    ? resolveContainedBrainFile(preferCompactTranscriptPath(candidateResolved), { ext: '.jsonl' })
    : null;
  const resolvedConvId =
    safeConvId ||
    target?.conversationId ||
    (resolvedTranscript ? basename(dirname(dirname(dirname(resolvedTranscript)))) : null);
  const cleanWsArg = Array.isArray(workspacePaths)
    ? workspacePaths.filter((p) => typeof p === 'string' && p.trim())
    : [];
  const cleanFallbackWs = Array.isArray(fallbackWorkspacePaths)
    ? fallbackWorkspacePaths.filter((p) => typeof p === 'string' && p.trim())
    : [];
  const targetWs =
    Array.isArray(target?.workspacePaths) && target.workspacePaths.length > 0
      ? target.workspacePaths.filter((p) => typeof p === 'string' && p.trim())
      : target?.cwd && typeof target.cwd === 'string' && target.cwd.trim()
        ? [target.cwd.trim()]
        : [];
  const resolvedWorkspaces =
    cleanWsArg.length > 0 ? cleanWsArg : targetWs.length > 0 ? targetWs : cleanFallbackWs;

  // Load PER-CONVERSATION independent settings (100% read-only path!)
  const prefs = loadPrefs(resolvedConvId);
  const lang = isValidPrefLanguage(language) && language !== 'auto' ? language : prefs.resolvedLanguage || 'en';
  const env = includeEnv ? scanEnvironment(resolvedWorkspaces) : createEmptyEnv();
  const allGuardHistory = includeEnv || includeRollingUsage ? loadGuardHistory() : [];
  const guardHistory = resolvedConvId
    ? allGuardHistory.filter((h) => h && h.conversationId === resolvedConvId).slice(0, 10)
    : [];
  const rollingUsage = includeRollingUsage ? computeRollingUsage(lang) : null;
  const mappedRecent = includeRecent
    ? recent.conversations.map((c) => ({
        conversationId: c.conversationId,
        title: c.title,
        workspaceName: formatConversationWorkspaceLabel(c, ''),
        mtimeMs: c.mtimeMs,
        lastContext: c.lastContext || 0,
      }))
    : [];

  const emptyResponse = () => {
    const fallbackModel = getModelMeta(target?.modelName || 'gemini-4-neon-xhigh');
    const effectiveLimit = prefs.targetLimit || fallbackModel.contextWindow;
    return {
      ok: true,
      hasData: false,
      language: lang,
      hostName: hostname(),
      conversationId: resolvedConvId,
      title: target?.title || t(lang, 'noSessionData'),
      workspacePaths: resolvedWorkspaces,
      workspaceName: resolvedWorkspaces[0]
        ? extractWorkspaceDisplayName(resolvedWorkspaces[0], t(lang, 'unknownWorkspace'))
        : t(lang, 'unknownWorkspace'),
      workspaceParent: resolvedWorkspaces[0] ? dirname(resolvedWorkspaces[0]) : '',
      model: { ...fallbackModel, isOrchestrator: false },
      orchestrator: null,
      prefs,
      rollingUsage,
      forecast: { sampleSteps: 0, avgDeltaPerStep: 0, stepsToTarget: null, stepsToModelLimit: null },
      topSteps: [],
      cacheHealth: {
        totalCacheReadTokens: 0,
        totalFreshInputTokens: 0,
        sessionAvgHitRate: 0,
        dropCount: 0,
        latestDropActive: false,
        lastDrop: null,
      },
      subagents: { count: 0, totalActiveTokens: 0, totalCacheReadTokens: 0, totalProcessedTokens: 0, totalSteps: 0, items: [] },
      squad: {
        mode: 'none',
        swarmTitle: '',
        totalCount: 0,
        activeCount: 0,
        waitingCount: 0,
        doneCount: 0,
        killedCount: 0,
        totalActiveTokens: 0,
        totalCacheReadTokens: 0,
        totalProcessedTokens: 0,
        totalSteps: 0,
        members: [],
      },
      guard: {
        thresholdExceeded: false,
        awaitingPostCheckpoint: false,
        cycleKey: '',
        activePause: null,
        history: guardHistory,
      },
      checkpoints: [],
      modelSwitches: [],
      exact: {
        currentContextTokens: 0,
        lastInputTokens: 0,
        lastCacheReadTokens: 0,
        lastOutputTokens: 0,
        cumulativeOutputTokens: 0,
        cacheHitRate: 0,
        effectiveLimit,
        usedPercent: 0,
        modelUsedPercent: 0,
        overLimit: false,
        awaitingPostCheckpoint: false,
        currentCycleHasMeasurement: false,
        preCheckpointTokens: null,
        userTurns: 0,
        plannerTurns: 0,
        toolCalls: 0,
        mcpToolCalls: 0,
        sysToolCalls: 0,
      },
      breakdown: [],
      turnHistory: [],
      env,
      recentConversations: mappedRecent,
      updatedAt: new Date().toISOString(),
    };
  };

  if (!resolvedTranscript || !existsSync(resolvedTranscript)) {
    return emptyResponse();
  }

  const parsed = parseTranscriptCached(resolvedTranscript);
  if (!parsed) {
    return emptyResponse();
  }

  const plannerSteps = parsed.plannerSteps;
  const lastPlanner = plannerSteps[plannerSteps.length - 1] || null;
  let lastNonZeroPlanner = null;
  let currentCyclePlanner = null;
  for (let i = plannerSteps.length - 1; i >= 0; i--) {
    if (plannerSteps[i].contextTokens > 0) {
      if (!lastNonZeroPlanner) lastNonZeroPlanner = plannerSteps[i];
      if (!currentCyclePlanner && plannerSteps[i].cycleIndex === parsed.currentCycleIndex) {
        currentCyclePlanner = plannerSteps[i];
        break;
      }
    }
  }
  const activePlanner = currentCyclePlanner || lastNonZeroPlanner || lastPlanner;
  const awaitingPostCheckpoint = Boolean(parsed.awaitingPostCheckpointMeasurement && !currentCyclePlanner);
  const currentCycleHasMeasurement = Boolean(currentCyclePlanner);

  const baseModelMeta = getModelMeta(
    parsed.lastModelRaw || target?.modelName || 'gemini-4-neon-xhigh',
    parsed.maxObservedContextTokens,
  );
  const orchestrator = detectOrchestratorState(
    plannerSteps,
    parsed.lastSettingsModelHint,
    parsed.lastSettingsModelTurn,
    parsed.maxObservedContextTokens,
  );
  const modelMeta = orchestrator
    ? {
        ...baseModelMeta,
        displayName: orchestrator.displayName,
        contextWindow: orchestrator.sharedContextWindow,
        isOrchestrator: true,
      }
    : {
        ...baseModelMeta,
        isOrchestrator: false,
      };
  const effectiveLimit = prefs.targetLimit || modelMeta.contextWindow;

  const currentContextTokens = activePlanner ? activePlanner.contextTokens : 0;
  const lastInputTokens = activePlanner ? activePlanner.inputTokens : 0;
  const lastCacheReadTokens = activePlanner ? activePlanner.cacheReadTokens : 0;
  const lastOutputTokens = activePlanner ? activePlanner.outputTokens : 0;
  const cacheHitRate =
    currentContextTokens > 0 ? Math.round((lastCacheReadTokens / currentContextTokens) * 1000) / 10 : 0;

  const cycleKey = `cp:${parsed.lastExplicitCheckpointStepIndex}:lim:${prefs.targetLimit || 0}`;
  // Pure read-only guard state check (NEVER writes disk during 2s polls)
  const activePause =
    prefs.targetLimit && !awaitingPostCheckpoint
      ? isGuardCycleActive(resolvedConvId, currentContextTokens, prefs.targetLimit, cycleKey)
      : null;
  // Never trigger guard using pre-checkpoint tokens while awaiting first measurement of the new cycle!
  const thresholdExceeded = Boolean(
    !awaitingPostCheckpoint &&
      currentCyclePlanner &&
      prefs.targetLimit &&
      currentCyclePlanner.contextTokens >= prefs.targetLimit,
  );

  // Use actual context delta (never raw lastInputTokens, so cache misses don't collapse Messages/Tools/Rules)
  const lastDeltaTokens =
    activePlanner && plannerSteps.length > 1
      ? Math.min(currentContextTokens, Math.max(0, activePlanner.deltaTokens || 0))
      : 0;
  const basePool = Math.max(0, currentContextTokens - lastDeltaTokens);

  let rulesTok = env.rulesTotalTokens;
  let skillsTok = Math.min(14_000, env.skillsMetaTokens);
  let agentsTok = Math.min(8_000, env.agentsMetaTokens);
  const rawMcpSchema = env.mcpServers.reduce((s, m) => s + (m.eager ? 900 : 120), 0);

  let staticSum = rulesTok + skillsTok + agentsTok + rawMcpSchema;
  if (basePool === 0) {
    rulesTok = skillsTok = agentsTok = 0;
    staticSum = 0;
  } else if (staticSum > basePool * 0.65) {
    const sScale = (basePool * 0.65) / staticSum;
    rulesTok = Math.round(rulesTok * sScale);
    skillsTok = Math.round(skillsTok * sScale);
    agentsTok = Math.round(agentsTok * sScale);
    staticSum = rulesTok + skillsTok + agentsTok + Math.round(rawMcpSchema * sScale);
  }

  const dynamicPool = Math.max(0, basePool - staticSum);
  const rawMessages = parsed.estUserTokens + parsed.estAssistantTokens;
  const rawMcpDyn = parsed.estMcpToolTokens;
  const rawSysTools = parsed.estSysToolTokens;
  const rawCpSummary = parsed.estCheckpointSummaryTokens;
  const rawDynSum = rawMessages + rawMcpDyn + rawSysTools + rawCpSummary;

  let messagesTok = rawMessages;
  let mcpTok = rawMcpDyn + Math.max(0, staticSum - (rulesTok + skillsTok + agentsTok));
  let sysToolsTok = rawSysTools;
  let cpSummaryTok = rawCpSummary;
  let systemPromptTok = 0;

  if (dynamicPool === 0) {
    messagesTok = sysToolsTok = cpSummaryTok = systemPromptTok = 0;
    mcpTok = Math.max(0, basePool - (rulesTok + skillsTok + agentsTok));
  } else if (rawDynSum > dynamicPool * 0.9) {
    const dScale = (dynamicPool * 0.9) / rawDynSum;
    messagesTok = Math.round(rawMessages * dScale);
    const scaledMcpDyn = Math.round(rawMcpDyn * dScale);
    mcpTok = scaledMcpDyn + Math.max(0, staticSum - (rulesTok + skillsTok + agentsTok));
    sysToolsTok = Math.round(rawSysTools * dScale);
    cpSummaryTok = Math.round(rawCpSummary * dScale);
    systemPromptTok = Math.max(
      0,
      basePool - (messagesTok + mcpTok + sysToolsTok + cpSummaryTok + rulesTok + skillsTok + agentsTok),
    );
  } else {
    const overhead = dynamicPool - rawDynSum;
    const extraSysTools = Math.round(overhead * 0.4);
    sysToolsTok += extraSysTools;
    systemPromptTok = Math.max(0, overhead - extraSysTools);
  }

  const overLimit = !awaitingPostCheckpoint && currentContextTokens > effectiveLimit;
  const barDenom = Math.max(1, effectiveLimit, currentContextTokens);
  // Only include native compaction buffer when using model's native window (!prefs.targetLimit),
  // and cap bar segment so stacked bar never overflows 100% between 92%-100%.
  const rawCompactionBufferTok = prefs.targetLimit ? 0 : Math.round(effectiveLimit * 0.08);
  const compactionBufferTok = prefs.targetLimit
    ? 0
    : Math.min(rawCompactionBufferTok, Math.max(0, effectiveLimit - currentContextTokens));
  const freeSpaceTok = Math.max(0, effectiveLimit - currentContextTokens - compactionBufferTok);
  const usedPercent = effectiveLimit > 0 ? Math.round((currentContextTokens / effectiveLimit) * 1000) / 10 : 0;
  const modelUsedPercent =
    modelMeta.contextWindow > 0 ? Math.round((currentContextTokens / modelMeta.contextWindow) * 1000) / 10 : 0;

  const pct = (t) => Math.round((t / barDenom) * 1000) / 10;

  const breakdown = [
    { key: 'messages', label: t(lang, 'bk.messages'), color: '#4f8ff7', tokens: messagesTok, percent: pct(messagesTok), inBar: true, exact: false },
    { key: 'mcp', label: t(lang, 'bk.mcp'), color: '#e87d35', tokens: mcpTok, percent: pct(mcpTok), inBar: true, exact: false },
    { key: 'sys_tools', label: t(lang, 'bk.sys_tools'), color: '#47b881', tokens: sysToolsTok, percent: pct(sysToolsTok), inBar: true, exact: false },
    ...(cpSummaryTok > 0
      ? [{ key: 'checkpoint', label: t(lang, 'bk.checkpoint'), color: '#38bdf8', tokens: cpSummaryTok, percent: pct(cpSummaryTok), inBar: true, exact: false }]
      : []),
    { key: 'sys_prompt', label: t(lang, 'bk.sys_prompt'), color: '#8a8f98', tokens: systemPromptTok, percent: pct(systemPromptTok), inBar: true, exact: false },
    { key: 'skills', label: t(lang, 'bk.skills'), color: '#787d87', tokens: skillsTok, percent: pct(skillsTok), inBar: true, exact: false },
    { key: 'agents', label: t(lang, 'bk.agents'), color: '#6b707a', tokens: agentsTok, percent: pct(agentsTok), inBar: true, exact: false },
    { key: 'rules', label: t(lang, 'bk.rules'), color: '#60656f', tokens: rulesTok, percent: pct(rulesTok), inBar: true, exact: false },
    { key: 'last_delta', label: t(lang, 'bk.last_delta'), color: '#9b72f2', tokens: lastDeltaTokens, percent: pct(lastDeltaTokens), inBar: true, exact: true },
    ...(!prefs.targetLimit
      ? [{ key: 'buffer', label: t(lang, 'bk.buffer'), color: '#4a4e57', tokens: compactionBufferTok, percent: pct(compactionBufferTok), inBar: !overLimit && compactionBufferTok > 0, exact: false }]
      : []),
    { key: 'free', label: t(lang, 'bk.free'), color: '#2a2d34', tokens: freeSpaceTok, percent: pct(freeSpaceTok), inBar: false, exact: false },
  ];

  const wsPrimary = resolvedWorkspaces[0] || '';

  // ---------- Feature 1: Top Token Eaters (heaviest steps since last Checkpoint) ----------
  const cycleStepsWithDelta = plannerSteps.filter(
    (s) => s.cycleIndex === parsed.currentCycleIndex && s.deltaTokens > 0,
  );
  const topSteps = cycleStepsWithDelta
    .slice()
    .sort((a, b) => b.deltaTokens - a.deltaTokens)
    .slice(0, 5)
    .map((s) => ({
      stepIndex: s.stepIndex,
      causeStepIndex: s.causeStepIndex,
      deltaTokens: s.deltaTokens,
      contextAfter: s.contextTokens,
      percentOfLimit: effectiveLimit > 0 ? Math.round((s.deltaTokens / effectiveLimit) * 1000) / 10 : 0,
      label: s.causeDescs ? summarizePendingCauses(s.causeDescs, lang) : t(lang, 'ctxIncrease'),
      createdAt: s.createdAt,
    }));

  // ---------- Feature 2: Burn-Rate & Runway Forecast (median-blended / trimmed to resist spikes) ----------
  const recentDeltas = cycleStepsWithDelta.slice(-10);
  let avgDeltaPerStep = 0;
  if (recentDeltas.length > 0) {
    const sortedDeltas = recentDeltas.map((s) => s.deltaTokens).sort((a, b) => a - b);
    const mid = Math.floor(sortedDeltas.length / 2);
    const median =
      sortedDeltas.length % 2 === 1
        ? sortedDeltas[mid]
        : (sortedDeltas[mid - 1] + sortedDeltas[mid]) / 2;
    let trimmed = sortedDeltas;
    if (sortedDeltas.length >= 6) trimmed = sortedDeltas.slice(1, -1);
    else if (sortedDeltas.length >= 4) trimmed = sortedDeltas.slice(0, -1);
    const trimmedMean = trimmed.reduce((acc, v) => acc + v, 0) / trimmed.length;
    avgDeltaPerStep = Math.round(median * 0.5 + trimmedMean * 0.5);
  }
  const remTarget = Math.max(0, effectiveLimit - currentContextTokens);
  const remModel = Math.max(0, modelMeta.contextWindow - currentContextTokens);
  const forecast = {
    sampleSteps: recentDeltas.length,
    avgDeltaPerStep,
    stepsToTarget: avgDeltaPerStep > 0 ? Math.floor(remTarget / avgDeltaPerStep) : null,
    stepsToModelLimit: avgDeltaPerStep > 0 ? Math.floor(remModel / avgDeltaPerStep) : null,
  };

  // ---------- Feature 4: Cache Health & Cache Drop Detection ----------
  const orchModelSet =
    orchestrator?.active && orchestrator.mode === 'multi_model'
      ? new Set(
          [
            orchestrator.planner?.id,
            orchestrator.executor?.id,
            ...(orchestrator.extraModels || []).map((x) => x.id),
          ].filter(Boolean),
        )
      : null;

  let dropCount = 0;
  let lastDrop = null;
  let prevNonZeroStep = null;
  for (let i = 0; i < plannerSteps.length; i++) {
    const cur = plannerSteps[i];
    if (cur.contextTokens <= 0) continue;
    const prev = prevNonZeroStep;
    prevNonZeroStep = cur;
    if (!prev || prev.cycleIndex !== cur.cycleIndex) continue;
    if (prev.contextTokens < 20_000 || prev.cacheReadTokens < 10_000) continue;

    // Suppress expected Orchestrator planner <-> executor handoffs
    if (
      orchModelSet &&
      cur.model &&
      prev.model &&
      cur.model !== prev.model &&
      orchModelSet.has(prev.model) &&
      orchModelSet.has(cur.model)
    ) {
      continue;
    }

    // Require genuine cached-prefix shrink (never fire when a big new file read keeps 100% of prior cache!)
    if (cur.cacheReadTokens >= prev.cacheReadTokens * 0.85) continue;

    const prevHit = (prev.cacheReadTokens / prev.contextTokens) * 100;
    const curHit = (cur.cacheReadTokens / cur.contextTokens) * 100;
    if (prevHit >= 50 && (prevHit - curHit >= 25 || (curHit < 40 && cur.inputTokens >= 15_000))) {
      dropCount++;
      const tPrev = Date.parse(prev.createdAt || '');
      const tCur = Date.parse(cur.createdAt || '');
      const gapMs = Number.isFinite(tPrev) && Number.isFinite(tCur) ? tCur - tPrev : 0;
      let reasonCode = 'prefix_change';
      if (cur.model && prev.model && cur.model !== prev.model) {
        reasonCode = 'model_change';
      } else if (gapMs >= 180 * 1000) {
        reasonCode = 'idle_ttl';
      }
      lastDrop = {
        stepIndex: cur.stepIndex,
        createdAt: cur.createdAt,
        prevHitRate: Math.round(prevHit * 10) / 10,
        curHitRate: Math.round(curHit * 10) / 10,
        freshSpikeTokens: cur.inputTokens,
        reasonCode,
        reason: t(lang, `cacheReason.${reasonCode}`),
      };
    }
  }
  const totalCacheDenom = parsed.totalCacheReadTokens + parsed.totalFreshInputTokens;
  const sessionAvgHitRate =
    totalCacheDenom > 0 ? Math.round((parsed.totalCacheReadTokens / totalCacheDenom) * 1000) / 10 : 0;
  const cacheHealth = {
    totalCacheReadTokens: parsed.totalCacheReadTokens,
    totalFreshInputTokens: parsed.totalFreshInputTokens,
    sessionAvgHitRate,
    dropCount,
    latestDropActive: Boolean(lastDrop && activePlanner && lastDrop.stepIndex === activePlanner.stepIndex),
    lastDrop,
  };

  // ---------- Feature 5: Unified Subagent & /swarm Live Squad (Strictly Isolated Per Conversation!) ----------
  const squad = buildSquadState(parsed, resolvedConvId, includeRollingUsage || includeEnv, lang);
  const subagents = {
    count: squad.totalCount,
    totalActiveTokens: squad.totalActiveTokens,
    totalCacheReadTokens: squad.totalCacheReadTokens,
    totalProcessedTokens: squad.totalProcessedTokens,
    totalSteps: squad.totalSteps,
    items: squad.members.map((m) => ({
      conversationId: m.id,
      role: m.role,
      typeName: m.typeName,
      model: m.model,
      steps: m.steps,
      inputTokens: m.inputTokens,
      cacheReadTokens: m.cacheReadTokens,
      outputTokens: m.outputTokens,
      activeTokens: m.activeTokens,
      totalProcessedTokens: m.totalProcessedTokens,
    })),
  };

  const firstStepTs = Date.parse(plannerSteps[0]?.createdAt || '');
  const lastStepTs = Date.parse(activePlanner?.createdAt || parsed.lastUpdatedIso || '');
  const sessionDurationMs =
    Number.isFinite(firstStepTs) && Number.isFinite(lastStepTs) && lastStepTs >= firstStepTs
      ? lastStepTs - firstStepTs
      : 0;
  const combinedActiveTokens =
    parsed.totalFreshInputTokens + parsed.cumulativeOutputTokens + squad.totalActiveTokens;

  return {
    ok: true,
    hasData: plannerSteps.length > 0,
    language: lang,
    hostName: hostname(),
    conversationId: resolvedConvId,
    title: parsed.firstUserTitle || target?.title || t(lang, 'sessionShort', { id: (resolvedConvId || '').slice(0, 8) }),
    transcriptPath: resolvedTranscript,
    workspacePaths: resolvedWorkspaces,
    workspaceName: wsPrimary
      ? extractWorkspaceDisplayName(wsPrimary, t(lang, 'noFolderRecorded'))
      : t(lang, 'noFolderRecorded'),
    workspaceParent: wsPrimary ? dirname(wsPrimary) : '',
    model: modelMeta,
    orchestrator,
    prefs,
    rollingUsage,
    forecast,
    topSteps,
    cacheHealth,
    subagents,
    squad,
    sessionStats: {
      durationMs: sessionDurationMs,
      combinedActiveTokens,
      mainActiveTokens: parsed.totalFreshInputTokens + parsed.cumulativeOutputTokens,
    },
    guard: {
      thresholdExceeded,
      awaitingPostCheckpoint,
      cycleKey,
      activePause,
      history: guardHistory,
    },
    checkpoints: parsed.checkpoints,
    modelSwitches: parsed.modelSwitches || [],
    exact: {
      currentContextTokens,
      lastInputTokens,
      lastCacheReadTokens,
      lastOutputTokens,
      cumulativeOutputTokens: parsed.cumulativeOutputTokens,
      cacheHitRate,
      effectiveLimit,
      usedPercent,
      modelUsedPercent,
      overLimit,
      awaitingPostCheckpoint,
      currentCycleHasMeasurement,
      preCheckpointTokens: awaitingPostCheckpoint ? currentContextTokens : null,
      userTurns: parsed.userTurns,
      plannerTurns: plannerSteps.length,
      toolCalls: parsed.totalToolCalls,
      mcpToolCalls: parsed.mcpToolCalls,
      sysToolCalls: parsed.sysToolCalls,
    },
    breakdown,
    turnHistory: plannerSteps.slice(-20),
    env,
    recentConversations: mappedRecent,
    updatedAt: parsed.lastUpdatedIso,
  };
}
