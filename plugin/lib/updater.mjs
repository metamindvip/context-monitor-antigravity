// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Zero-dependency GitHub update checker & verified 1-click updater for Context Monitor (Node 18+, Win/macOS/Linux).
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, normalize, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  PLUGIN_ROOT,
  STATE_DIR,
  loadPrefs,
  readJsonSafe,
  withStateLock,
  writeJsonAtomic,
} from './analyzer.mjs';
import { SUPPORTED_LANG_CODES, normalizeLocaleToLang, resolveLanguage } from './i18n.mjs';

export const GITHUB_OWNER = 'metamindvip';
export const GITHUB_REPO = 'context-monitor-antigravity';
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
export const RELEASE_NOTES_RAW_URL = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/release-notes.json`;
export const PLUGIN_MANIFEST_RAW_URL = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/plugin/plugin.json`;

export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MANUAL_CHECK_COOLDOWN_MS = 10_000; // 10s anti-spam cooldown on manual checks
const METADATA_TIMEOUT_MS = 3_500;
const ARCHIVE_TIMEOUT_MS = 45_000;
const MAX_METADATA_BYTES = 64 * 1024; // 64 KiB
const MAX_ARCHIVE_BYTES = 25 * 1024 * 1024; // 25 MiB
const MAX_UNPACKED_BYTES = 50 * 1024 * 1024; // 50 MiB tar-bomb guard
const MAX_UNPACKED_FILES = 600;
const MAX_REDIRECTS = 3;

const ALLOWED_HTTPS_HOSTS = new Set([
  'raw.githubusercontent.com',
  'api.github.com',
  'github.com',
  'codeload.github.com',
  'objects.githubusercontent.com',
]);

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;
const UPDATE_STATE_FILE = join(STATE_DIR, 'update-check.json');

let inFlightBgCheck = null;
let inFlightApply = null;
let lastManualCheckAtMs = 0;

export function parseSemver(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^v/i, '');
  const m = SEMVER_RE.exec(cleaned);
  if (!m) return null;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  const patch = Number(m[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  return { major, minor, patch, normalized: `${major}.${minor}.${patch}` };
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  return 0;
}

export function getInstalledVersion(rootDir = PLUGIN_ROOT) {
  for (const name of ['plugin.json', 'package.json']) {
    const p = join(rootDir, name);
    if (existsSync(p)) {
      try {
        const parsed = JSON.parse(readFileSync(p, 'utf8'));
        const sv = parseSemver(parsed?.version);
        if (sv) return sv.normalized;
      } catch {
        // try next
      }
    }
  }
  return '0.0.0';
}

function readInstallManifestSafe(dirPath) {
  try {
    const p = join(dirPath, '.install-manifest.json');
    if (!existsSync(p)) return null;
    const data = JSON.parse(readFileSync(p, 'utf8'));
    if (
      data &&
      typeof data === 'object' &&
      data.pluginId === 'context-monitor' &&
      (typeof data.launcherMode === 'string' || typeof data.installedAt === 'string')
    ) {
      return data;
    }
  } catch {
    // ignore
  }
  return null;
}

export function detectInstallContext({ pluginRoot = PLUGIN_ROOT, homeDir = homedir() } = {}) {
  const resolvedRoot = resolve(pluginRoot);
  const defaultAppDir = join(homeDir, '.gemini', 'config', 'plugins', 'context-monitor');
  const currentVersion = getInstalledVersion(resolvedRoot);

  // Case 1: Installed App plugin managed by install.mjs / deploy-to-antigravity.mjs
  const rootManifest = readInstallManifestSafe(resolvedRoot);
  if (rootManifest) {
    const ideExtBase = join(homeDir, '.antigravity-ide', 'extensions');
    return {
      origin: 'github',
      canSelfUpdate: true,
      defaultAutoCheck: true,
      currentVersion,
      targetPluginDir: resolvedRoot,
      ideExtDir: existsSync(ideExtBase) ? ideExtBase : null,
      fallbackCommand: buildFallbackUpdateCommand(resolvedRoot),
    };
  }

  // Case 2: Running inside Antigravity IDE extension folder (~/.antigravity-ide/extensions/context-monitor.antigravity-context-monitor-*)
  const baseLower = basename(resolvedRoot).toLowerCase();
  const isIdeExtFolder = baseLower.startsWith('context-monitor.antigravity-context-monitor-');
  if (isIdeExtFolder) {
    const appManifest = readInstallManifestSafe(defaultAppDir);
    if (appManifest) {
      return {
        origin: 'github',
        canSelfUpdate: true,
        defaultAutoCheck: true,
        currentVersion,
        targetPluginDir: defaultAppDir,
        ideExtDir: dirname(resolvedRoot),
        fallbackCommand: buildFallbackUpdateCommand(defaultAppDir),
      };
    }
    return {
      origin: 'ide_standalone',
      canSelfUpdate: false,
      defaultAutoCheck: true,
      currentVersion,
      targetPluginDir: null,
      ideExtDir: dirname(resolvedRoot),
      fallbackCommand: buildFallbackUpdateCommand(defaultAppDir),
    };
  }

  // Case 3: Local developer git checkout (<repo>/plugin with sibling install.mjs + .git)
  const parentDir = dirname(resolvedRoot);
  if (existsSync(join(parentDir, 'install.mjs')) && existsSync(join(parentDir, '.git'))) {
    return {
      origin: 'dev',
      canSelfUpdate: false,
      defaultAutoCheck: false,
      currentVersion,
      targetPluginDir: null,
      ideExtDir: null,
      fallbackCommand: 'git pull && node install.mjs',
    };
  }

  // Case 4: Marketplace / `agy plugin` managed installation (no .install-manifest.json)
  return {
    origin: 'marketplace',
    canSelfUpdate: false,
    defaultAutoCheck: false,
    currentVersion,
    targetPluginDir: null,
    ideExtDir: null,
    fallbackCommand: 'agy plugin update context-monitor',
  };
}

export function buildFallbackUpdateCommand(pluginDir = '') {
  const dir = String(pluginDir || '').trim();
  if (process.platform === 'win32') {
    const cliPath = dir
      ? join(dir, 'cli.mjs')
      : '%USERPROFILE%\\.gemini\\config\\plugins\\context-monitor\\cli.mjs';
    return `node "${cliPath}" --update`;
  }
  const cliPath = dir ? join(dir, 'cli.mjs') : '~/.gemini/config/plugins/context-monitor/cli.mjs';
  return dir ? `node "${cliPath}" --update` : `node ${cliPath} --update`;
}

export function isAllowedUpdateUrl(rawUrl, { allowLoopbackForTest = false } = {}) {
  try {
    const u = new URL(String(rawUrl || ''));
    const host = u.hostname.toLowerCase();
    if (u.protocol === 'https:') {
      return ALLOWED_HTTPS_HOSTS.has(host);
    }
    if (
      allowLoopbackForTest &&
      u.protocol === 'http:' &&
      (host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function sanitizeReleaseUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    if (
      u.protocol === 'https:' &&
      u.hostname.toLowerCase() === 'github.com' &&
      u.pathname.startsWith(`/${GITHUB_OWNER}/${GITHUB_REPO}`)
    ) {
      return u.href;
    }
  } catch {
    // fall back
  }
  return RELEASES_PAGE_URL;
}

export function sanitizeLocalizedNotes(rawNotes) {
  const out = {};
  if (!rawNotes || typeof rawNotes !== 'object' || Array.isArray(rawNotes)) return out;
  const allowed = new Set(SUPPORTED_LANG_CODES);
  for (const [k, v] of Object.entries(rawNotes)) {
    if (!allowed.has(k) || typeof v !== 'string') continue;
    const clean = v.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 220);
    if (clean) out[k] = clean;
  }
  return out;
}

export function pickLocalizedNote(notesObj, lang = 'en') {
  if (!notesObj || typeof notesObj !== 'object') return '';
  const resolved = resolveLanguage(lang, '');
  if (typeof notesObj[resolved] === 'string' && notesObj[resolved].trim()) {
    return notesObj[resolved].trim();
  }
  const norm = normalizeLocaleToLang(lang);
  if (typeof notesObj[norm] === 'string' && notesObj[norm].trim()) {
    return notesObj[norm].trim();
  }
  if (typeof notesObj.en === 'string' && notesObj.en.trim()) {
    return notesObj.en.trim();
  }
  return '';
}

function fetchUrlBuffer(
  rawUrl,
  { timeoutMs = METADATA_TIMEOUT_MS, maxBytes = MAX_METADATA_BYTES, userAgent = 'context-monitor', allowLoopbackForTest = false } = {},
  redirectCount = 0,
) {
  return new Promise((resolvePromise, rejectPromise) => {
    if (!isAllowedUpdateUrl(rawUrl, { allowLoopbackForTest })) {
      rejectPromise(new Error(`Blocked non-allowlisted update URL: ${rawUrl}`));
      return;
    }
    const parsed = new URL(rawUrl);
    const client = parsed.protocol === 'http:' ? http : https;
    const req = client.get(
      parsed,
      {
        timeout: timeoutMs,
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/json, application/gzip, application/octet-stream, */*',
        },
      },
      (res) => {
        const status = Number(res.statusCode) || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectCount >= MAX_REDIRECTS) {
            rejectPromise(new Error('Too many redirects while fetching update'));
            return;
          }
          let nextUrl = '';
          try {
            nextUrl = new URL(res.headers.location, parsed).href;
          } catch {
            rejectPromise(new Error('Invalid redirect URL'));
            return;
          }
          fetchUrlBuffer(
            nextUrl,
            { timeoutMs, maxBytes, userAgent, allowLoopbackForTest },
            redirectCount + 1,
          ).then(resolvePromise, rejectPromise);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          const err = new Error(`HTTP ${status}`);
          err.statusCode = status;
          rejectPromise(err);
          return;
        }

        const chunks = [];
        let total = 0;
        let settled = false;
        res.on('data', (chunk) => {
          if (settled) return;
          total += chunk.length;
          if (total > maxBytes) {
            settled = true;
            res.destroy();
            rejectPromise(new Error(`Update response exceeded size limit (${maxBytes} bytes)`));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          if (settled) return;
          settled = true;
          resolvePromise(Buffer.concat(chunks));
        });
        res.on('error', (err) => {
          if (settled) return;
          settled = true;
          rejectPromise(err);
        });
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.on('error', (err) => {
      rejectPromise(err);
    });
  });
}

function readUpdateCache() {
  const raw = readJsonSafe(UPDATE_STATE_FILE, null);
  return raw && typeof raw === 'object' ? raw : {};
}

function writeUpdateCache(updaterFn) {
  try {
    return withStateLock('update-check', () => {
      const prev = readUpdateCache();
      const next = updaterFn({ ...prev });
      if (!next) return prev;
      writeJsonAtomic(UPDATE_STATE_FILE, next, { throwOnError: false });
      return next;
    });
  } catch {
    return readUpdateCache();
  }
}

export function getEffectiveAutoCheckUpdates(prefs = null, installCtx = null) {
  const ctx = installCtx || detectInstallContext();
  const p = prefs || loadPrefs(null);
  if (typeof p?.autoCheckUpdates === 'boolean') return p.autoCheckUpdates;
  return ctx.defaultAutoCheck;
}

export function getCachedUpdateStatus({ lang = 'en', prefs = null, installCtx = null } = {}) {
  const ctx = installCtx || detectInstallContext();
  const cache = readUpdateCache();
  const currentVersion = ctx.currentVersion;
  const latestSv = parseSemver(cache.latestVersion);
  const latestVersion = latestSv ? latestSv.normalized : null;
  const updateAvailable = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
  const dismissedVersion = parseSemver(cache.dismissedVersion)?.normalized || null;
  const dismissed = Boolean(updateAvailable && dismissedVersion && dismissedVersion === latestVersion);
  const notes = sanitizeLocalizedNotes(cache.notes);
  const note = pickLocalizedNote(notes, lang);

  // Detect recent self-update whose files are already on disk while the old UI/server is still running
  const lastUpdatedSv = parseSemver(cache.lastUpdatedTo);
  const justUpdatedTo =
    lastUpdatedSv &&
    compareSemver(lastUpdatedSv.normalized, currentVersion) > 0 &&
    Date.now() - (Number(cache.lastUpdatedAtMs) || 0) < 60 * 60 * 1000
      ? lastUpdatedSv.normalized
      : null;

  return {
    currentVersion,
    latestVersion,
    updateAvailable: updateAvailable && !justUpdatedTo,
    dismissed,
    dismissedVersion,
    justUpdatedTo,
    note,
    releaseUrl: sanitizeReleaseUrl(cache.releaseUrl),
    checkedAtMs: Number(cache.checkedAtMs) || 0,
    installOrigin: ctx.origin,
    canSelfUpdate: ctx.canSelfUpdate,
    autoCheckEnabled: getEffectiveAutoCheckUpdates(prefs, ctx),
    fallbackCommand: ctx.fallbackCommand,
  };
}

export function dismissUpdateVersion(version) {
  const sv = parseSemver(version);
  if (!sv) return false;
  writeUpdateCache((prev) => ({
    ...prev,
    dismissedVersion: sv.normalized,
  }));
  return true;
}

export async function fetchLatestReleaseMeta({
  currentVersion = getInstalledVersion(),
  metadataUrl = RELEASE_NOTES_RAW_URL,
  fallbackManifestUrl = PLUGIN_MANIFEST_RAW_URL,
  allowLoopbackForTest = false,
} = {}) {
  const userAgent = `context-monitor/${currentVersion}`;
  let data = null;
  let lastErr = null;

  for (const url of [metadataUrl, fallbackManifestUrl].filter(Boolean)) {
    try {
      const buf = await fetchUrlBuffer(url, {
        timeoutMs: METADATA_TIMEOUT_MS,
        maxBytes: MAX_METADATA_BYTES,
        userAgent,
        allowLoopbackForTest,
      });
      const parsed = JSON.parse(buf.toString('utf8'));
      const ver = parseSemver(parsed?.version || parsed?.tag_name);
      if (ver) {
        data = {
          latestVersion: ver.normalized,
          releaseUrl: sanitizeReleaseUrl(parsed?.url || parsed?.html_url || RELEASES_PAGE_URL),
          notes: sanitizeLocalizedNotes(parsed?.notes),
        };
        break;
      }
    } catch (err) {
      lastErr = err;
    }
  }

  if (!data) {
    throw lastErr || new Error('Could not parse latest version metadata from GitHub');
  }
  return data;
}

export async function checkForUpdatesNow({
  lang = 'en',
  force = false,
  metadataUrl = RELEASE_NOTES_RAW_URL,
  fallbackManifestUrl = PLUGIN_MANIFEST_RAW_URL,
  allowLoopbackForTest = false,
  installCtx = null,
} = {}) {
  const ctx = installCtx || detectInstallContext();
  const now = Date.now();
  if (!force && now - lastManualCheckAtMs < MANUAL_CHECK_COOLDOWN_MS) {
    return { ok: true, cached: true, status: getCachedUpdateStatus({ lang, installCtx: ctx }) };
  }
  lastManualCheckAtMs = now;

  try {
    const meta = await fetchLatestReleaseMeta({
      currentVersion: ctx.currentVersion,
      metadataUrl,
      fallbackManifestUrl,
      allowLoopbackForTest,
    });
    writeUpdateCache((prev) => ({
      ...prev,
      checkedAtMs: Date.now(),
      latestVersion: meta.latestVersion,
      releaseUrl: meta.releaseUrl,
      notes: meta.notes,
      lastError: null,
    }));
    return { ok: true, cached: false, status: getCachedUpdateStatus({ lang, installCtx: ctx }) };
  } catch (err) {
    writeUpdateCache((prev) => ({
      ...prev,
      checkedAtMs: Date.now(),
      lastError: String(err?.message || err).slice(0, 160),
    }));
    return {
      ok: false,
      error: String(err?.message || err).slice(0, 160),
      status: getCachedUpdateStatus({ lang, installCtx: ctx }),
    };
  }
}

export function maybeRefreshUpdateCheckInBackground({ prefs = null, installCtx = null } = {}) {
  if (process.env.CONTEXT_MONITOR_DISABLE_UPDATE_CHECK === '1') return false;
  if (inFlightBgCheck) return false;
  const ctx = installCtx || detectInstallContext();
  if (!getEffectiveAutoCheckUpdates(prefs, ctx)) return false;

  const cache = readUpdateCache();
  const elapsed = Date.now() - (Number(cache.checkedAtMs) || 0);
  if (elapsed < UPDATE_CHECK_INTERVAL_MS) return false;

  inFlightBgCheck = checkForUpdatesNow({ force: true, installCtx: ctx })
    .catch(() => null)
    .finally(() => {
      inFlightBgCheck = null;
    });
  return true;
}

// ---------- Pure-Node Safe POSIX/PAX .tar.gz Extractor (Zip-Slip / Symlink / Bomb Protected) ----------

function readTarString(buf, start, length) {
  let end = start;
  const limit = Math.min(buf.length, start + length);
  while (end < limit && buf[end] !== 0) end++;
  return buf.subarray(start, end).toString('utf8');
}

function readTarOctal(buf, start, length) {
  const raw = readTarString(buf, start, length).trim();
  if (!raw) return 0;
  const val = parseInt(raw, 8);
  return Number.isFinite(val) && val >= 0 ? val : 0;
}

function parsePaxRecords(buf) {
  const out = {};
  const str = buf.toString('utf8');
  let offset = 0;
  while (offset < str.length) {
    const spaceIdx = str.indexOf(' ', offset);
    if (spaceIdx <= offset) break;
    const recLen = Number(str.slice(offset, spaceIdx));
    if (!Number.isFinite(recLen) || recLen <= 0) break;
    const record = str.slice(spaceIdx + 1, offset + recLen).replace(/\n$/, '');
    const eqIdx = record.indexOf('=');
    if (eqIdx > 0) {
      out[record.slice(0, eqIdx)] = record.slice(eqIdx + 1);
    }
    offset += recLen;
  }
  return out;
}

function sanitizeTarRelativePath(rawEntryPath) {
  const raw = String(rawEntryPath || '').replace(/\\/g, '/').trim();
  if (!raw || raw.includes('\0')) return null;
  if (raw.startsWith('/') || /^[a-zA-Z]:/.test(raw)) return null;
  const segments = raw.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.length === 0) return null;
  if (segments.some((s) => s === '..')) return null;
  return segments;
}

export function extractTarGzSafe(gzBuffer, destDir) {
  const tarBuf = gunzipSync(gzBuffer, { maxOutputLength: MAX_UNPACKED_BYTES });
  const canonDest = realpathSync(destDir);
  const canonPrefix = canonDest.endsWith(sep) ? canonDest : `${canonDest}${sep}`;

  let offset = 0;
  let paxNext = null;
  let gnuLongName = null;
  let strippedRoot = null;
  let fileCount = 0;
  let totalWritten = 0;

  while (offset + 512 <= tarBuf.length) {
    const header = tarBuf.subarray(offset, offset + 512);
    offset += 512;

    // Two consecutive zero blocks mark end of archive
    let allZero = true;
    for (let i = 0; i < 512; i++) {
      if (header[i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) break;

    const typeflag = String.fromCharCode(header[156] || 48);
    const headerSize = readTarOctal(header, 124, 12);
    const nameField = readTarString(header, 0, 100);
    const prefixField = readTarString(header, 345, 155);
    const isMetaHeader = typeflag === 'x' || typeflag === 'g' || typeflag === 'L';
    const actualSize =
      !isMetaHeader && paxNext && Number.isFinite(Number(paxNext.size)) && Number(paxNext.size) >= 0
        ? Number(paxNext.size)
        : headerSize;
    const paddedSize = Math.ceil(actualSize / 512) * 512;

    if (offset + actualSize > tarBuf.length) {
      throw new Error('Truncated tar archive');
    }

    const body = tarBuf.subarray(offset, offset + actualSize);
    offset += paddedSize;

    // PAX extended header for next entry
    if (typeflag === 'x') {
      paxNext = parsePaxRecords(body);
      continue;
    }
    // Global PAX header (GitHub archive commit hash comment)
    if (typeflag === 'g') {
      continue;
    }
    // GNU LongLink filename
    if (typeflag === 'L') {
      gnuLongName = body.toString('utf8').replace(/\0+$/, '');
      continue;
    }

    const fullEntryName =
      (paxNext && typeof paxNext.path === 'string' && paxNext.path) ||
      gnuLongName ||
      (prefixField ? `${prefixField}/${nameField}` : nameField);
    paxNext = null;
    gnuLongName = null;

    // Reject symlinks ('2'), hardlinks ('1'), device/FIFO nodes ('3','4','6')
    if (typeflag === '1' || typeflag === '2' || typeflag === '3' || typeflag === '4' || typeflag === '6') {
      throw new Error(`Unsafe tar entry type '${typeflag}' rejected: ${fullEntryName}`);
    }
    if (typeflag !== '0' && typeflag !== '\0' && typeflag !== '5') {
      continue;
    }

    const segs = sanitizeTarRelativePath(fullEntryName);
    if (!segs) {
      throw new Error(`Unsafe tar entry path rejected: ${fullEntryName}`);
    }

    // Strip common single top-level GitHub repo folder (e.g. context-monitor-antigravity-3.6.0/)
    if (strippedRoot === null) {
      strippedRoot = segs[0];
    } else if (segs[0] !== strippedRoot) {
      throw new Error('Tar archive must contain a single top-level root folder');
    }

    const relSegs = segs.slice(1);
    if (relSegs.length === 0) continue;

    const targetPath = resolve(canonDest, normalize(relSegs.join(sep)));
    if (!targetPath.startsWith(canonPrefix)) {
      throw new Error(`Tar path escape rejected: ${fullEntryName}`);
    }

    if (typeflag === '5') {
      mkdirSync(targetPath, { recursive: true });
      continue;
    }

    fileCount++;
    if (fileCount > MAX_UNPACKED_FILES) {
      throw new Error(`Tar archive exceeds max file count (${MAX_UNPACKED_FILES})`);
    }
    totalWritten += actualSize;
    if (totalWritten > MAX_UNPACKED_BYTES) {
      throw new Error(`Tar archive exceeds max unpacked bytes (${MAX_UNPACKED_BYTES})`);
    }

    mkdirSync(dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, body.subarray(0, actualSize));
  }

  return { fileCount, totalWritten };
}

export function buildTagArchiveUrl(version) {
  const sv = parseSemver(version);
  if (!sv) return null;
  return `https://codeload.github.com/${GITHUB_OWNER}/${GITHUB_REPO}/tar.gz/refs/tags/v${sv.normalized}`;
}

export async function applyUpdateNow({
  lang = 'en',
  installCtx = null,
  metadataUrl = RELEASE_NOTES_RAW_URL,
  fallbackManifestUrl = PLUGIN_MANIFEST_RAW_URL,
  archiveUrlOverride = null,
  allowLoopbackForTest = false,
  skipRefresh = true,
} = {}) {
  if (inFlightApply) return inFlightApply;

  inFlightApply = (async () => {
    const ctx = installCtx || detectInstallContext();
    if (!ctx.canSelfUpdate || !ctx.targetPluginDir) {
      return {
        ok: false,
        code: 'UNSUPPORTED_ORIGIN',
        error: `Self-update is disabled for install origin '${ctx.origin}'.`,
        fallbackCommand: ctx.fallbackCommand,
        status: getCachedUpdateStatus({ lang, installCtx: ctx }),
      };
    }

    const checkRes = await checkForUpdatesNow({
      lang,
      force: true,
      metadataUrl,
      fallbackManifestUrl,
      allowLoopbackForTest,
      installCtx: ctx,
    });
    if (!checkRes.ok) {
      return {
        ok: false,
        code: 'CHECK_FAILED',
        error: checkRes.error || 'Failed to check latest version',
        fallbackCommand: ctx.fallbackCommand,
        status: checkRes.status,
      };
    }

    const latestVersion = checkRes.status.latestVersion;
    if (!latestVersion || compareSemver(latestVersion, ctx.currentVersion) <= 0) {
      return {
        ok: true,
        alreadyUpToDate: true,
        updatedFrom: ctx.currentVersion,
        updatedTo: ctx.currentVersion,
        needsReopen: false,
        status: checkRes.status,
      };
    }

    const userAgent = `context-monitor/${ctx.currentVersion}`;
    const candidateArchives = archiveUrlOverride
      ? [archiveUrlOverride]
      : [
          buildTagArchiveUrl(latestVersion),
          `https://codeload.github.com/${GITHUB_OWNER}/${GITHUB_REPO}/tar.gz/refs/heads/main`,
        ].filter(Boolean);

    let archiveBuf = null;
    let downloadErr = null;
    for (const url of candidateArchives) {
      try {
        archiveBuf = await fetchUrlBuffer(url, {
          timeoutMs: ARCHIVE_TIMEOUT_MS,
          maxBytes: MAX_ARCHIVE_BYTES,
          userAgent,
          allowLoopbackForTest,
        });
        break;
      } catch (err) {
        downloadErr = err;
        // Only fall back from tag URL to main branch on HTTP 404
        if (err?.statusCode !== 404) break;
      }
    }

    if (!archiveBuf) {
      return {
        ok: false,
        code: 'DOWNLOAD_FAILED',
        error: String(downloadErr?.message || downloadErr || 'Archive download failed').slice(0, 180),
        fallbackCommand: ctx.fallbackCommand,
        status: getCachedUpdateStatus({ lang, installCtx: ctx }),
      };
    }

    const stageRoot = mkdtempSync(join(tmpdir(), 'cm-update-'));
    try {
      extractTarGzSafe(archiveBuf, stageRoot);

      // Verify unpacked archive integrity & exact expected version before executing installer
      const unpackedManifestPath = join(stageRoot, 'plugin', 'plugin.json');
      const unpackedInstallPath = join(stageRoot, 'install.mjs');
      const unpackedBundlePath = join(stageRoot, 'plugin', 'server', 'mcp-server.bundle.mjs');
      const unpackedUiPath = join(stageRoot, 'plugin', 'server', 'ui.html');

      if (
        !existsSync(unpackedManifestPath) ||
        !existsSync(unpackedInstallPath) ||
        !existsSync(unpackedBundlePath) ||
        !existsSync(unpackedUiPath)
      ) {
        return {
          ok: false,
          code: 'INVALID_ARCHIVE',
          error: 'Downloaded release archive is missing required prebuilt plugin files.',
          fallbackCommand: ctx.fallbackCommand,
          status: getCachedUpdateStatus({ lang, installCtx: ctx }),
        };
      }

      const unpackedManifest = JSON.parse(readFileSync(unpackedManifestPath, 'utf8'));
      const unpackedVer = parseSemver(unpackedManifest?.version)?.normalized;
      if (unpackedManifest?.name !== 'context-monitor' || unpackedVer !== latestVersion) {
        return {
          ok: false,
          code: 'VERSION_MISMATCH',
          error: `Release archive version mismatch (expected ${latestVersion}, got ${unpackedVer || 'unknown'}).`,
          fallbackCommand: ctx.fallbackCommand,
          status: getCachedUpdateStatus({ lang, installCtx: ctx }),
        };
      }

      // Run unpacked install.mjs (reuses full atomic staging, verifyStagedPluginBundle, IDE sync & rollback!)
      const installArgs = [unpackedInstallPath, '--target', ctx.targetPluginDir];
      if (ctx.ideExtDir) {
        installArgs.push('--ide-ext-dir', ctx.ideExtDir);
      } else {
        installArgs.push('--skip-ide');
      }
      if (skipRefresh) {
        installArgs.push('--skip-refresh');
      }

      const res = spawnSync(process.execPath, installArgs, {
        cwd: stageRoot,
        encoding: 'utf8',
        timeout: 60_000,
        windowsHide: true,
      });

      if (res.status !== 0) {
        const detail = (res.stderr || res.stdout || `exit ${res.status}`).trim().slice(0, 240);
        return {
          ok: false,
          code: 'INSTALL_FAILED',
          error: detail,
          fallbackCommand: ctx.fallbackCommand,
          status: getCachedUpdateStatus({ lang, installCtx: ctx }),
        };
      }

      writeUpdateCache((prev) => ({
        ...prev,
        checkedAtMs: Date.now(),
        latestVersion,
        dismissedVersion: null,
        lastError: null,
        lastUpdatedTo: latestVersion,
        lastUpdatedAtMs: Date.now(),
      }));

      return {
        ok: true,
        alreadyUpToDate: false,
        updatedFrom: ctx.currentVersion,
        updatedTo: latestVersion,
        needsReopen: true,
        status: getCachedUpdateStatus({ lang, installCtx: ctx }),
      };
    } catch (err) {
      return {
        ok: false,
        code: 'EXTRACT_FAILED',
        error: String(err?.message || err).slice(0, 180),
        fallbackCommand: ctx.fallbackCommand,
        status: getCachedUpdateStatus({ lang, installCtx: ctx }),
      };
    } finally {
      try {
        rmSync(stageRoot, { recursive: true, force: true });
      } catch {
        // ignore temp cleanup failure
      }
    }
  })().finally(() => {
    inFlightApply = null;
  });

  return inFlightApply;
}

export function schedulePostResponseMcpRefresh(delayMs = 500) {
  const addr = String(process.env.ANTIGRAVITY_LS_ADDRESS || '').trim();
  const csrf = String(process.env.ANTIGRAVITY_CSRF_TOKEN || '').trim();
  if (!addr || !csrf) return false;
  let parsed = null;
  try {
    parsed = new URL(`http://${addr}/exa.language_server_pb.LanguageServerService/RefreshMcpServers`);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1' && host !== '[::1]') {
    return false;
  }

  const timer = setTimeout(() => {
    try {
      const body = JSON.stringify({ serverName: 'context-monitor_cm' });
      const req = http.request(
        parsed,
        {
          method: 'POST',
          timeout: 3_000,
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
            'x-codeium-csrf-token': csrf,
          },
        },
        (res) => {
          res.resume();
        },
      );
      req.on('error', () => {});
      req.write(body);
      req.end();
    } catch {
      // non-fatal
    }
  }, delayMs);
  if (typeof timer.unref === 'function') timer.unref();
  return true;
}
