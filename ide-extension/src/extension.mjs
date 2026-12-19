// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import './init-env.mjs';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import * as vscode from 'vscode';
import {
  analyzeConversation,
  canonicalizePathForMatch,
  formatExactInt,
  formatPct,
  formatTokens,
  getCompactContinueCmd,
  isValidConvId,
  listRecentConversations,
  loadPrefs,
  resetGuardCycle,
  resolveLanguage,
  sanitizeAnalysisOutput,
  savePrefs,
  setPendingCompactContinue,
  t,
} from '../../plugin/lib/analyzer.mjs';
import {
  RELEASES_PAGE_URL,
  applyUpdateNow,
  checkForUpdatesNow,
  dismissUpdateVersion,
  getCachedUpdateStatus,
  maybeRefreshUpdateCheckInBackground,
} from '../../plugin/lib/updater.mjs';

const VIEW_ID = 'contextMonitor.panelView';
const STATUS_POLL_FOCUSED_MS = 2500;
const STATUS_POLL_UNFOCUSED_MS = 10_000;
const RECENT_MATCH_LIMIT = 50;
const ALLOWED_EXTERNAL_URLS = new Map([
  ['https://metamind.vip', 'https://metamind.vip'],
  ['https://t.me/metamindvip', 'https://t.me/metamindvip'],
  [RELEASES_PAGE_URL, RELEASES_PAGE_URL],
]);

function getThemeMode() {
  const kind = vscode.window.activeColorTheme?.kind;
  return kind === vscode.ColorThemeKind.Light || kind === vscode.ColorThemeKind.HighContrastLight
    ? 'light'
    : 'dark';
}

function getHostContextObj() {
  return {
    theme: getThemeMode(),
    locale: vscode.env.language || 'en',
  };
}

function normalizeRemoteUriIdentity(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]*)(\/[^?#]*)?/.exec(trimmed);
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  if (scheme === 'file') return null;
  let authority = (m[2] || '').toLowerCase();
  let pathPart = m[3] || '/';
  try {
    authority = decodeURIComponent(authority).toLowerCase();
  } catch {
    // keep raw authority
  }
  try {
    pathPart = decodeURIComponent(pathPart);
  } catch {
    // keep raw path
  }
  pathPart = pathPart.normalize('NFC').replace(/\\/g, '/').replace(/\/+$/, '') || '/';
  return {
    scheme,
    authority,
    path: pathPart,
    uriKey: `${scheme}://${authority}${pathPart}`,
  };
}

export function buildWorkspaceDescriptors(folders = vscode.workspace.workspaceFolders || []) {
  const out = [];
  for (const f of folders || []) {
    const uri = f?.uri;
    if (!uri) continue;
    const scheme = String(uri.scheme || 'file').toLowerCase();
    const authority = String(uri.authority || '').toLowerCase();
    const fsPath = typeof uri.fsPath === 'string' ? uri.fsPath : '';
    const rawPath = typeof uri.path === 'string' && uri.path ? uri.path : fsPath;
    const isRemote = scheme !== 'file';

    if (isRemote) {
      const uriStr = typeof uri.toString === 'function' ? uri.toString(true) : `${scheme}://${authority}${rawPath}`;
      const norm = normalizeRemoteUriIdentity(uriStr) || {
        scheme,
        authority,
        path: String(rawPath || '/').normalize('NFC').replace(/\\/g, '/').replace(/\/+$/, '') || '/',
        uriKey: `${scheme}://${authority}${String(rawPath || '/').normalize('NFC').replace(/\\/g, '/').replace(/\/+$/, '') || '/'}`,
      };
      out.push({
        isRemote: true,
        scheme: norm.scheme,
        authority: norm.authority,
        uriKey: norm.uriKey,
        fsPath: norm.path,
        canonLocalPath: '',
        displayPath: norm.uriKey,
      });
    } else if (fsPath) {
      out.push({
        isRemote: false,
        scheme: 'file',
        authority: '',
        uriKey: `file://${canonicalizePathForMatch(fsPath)}`,
        fsPath,
        canonLocalPath: canonicalizePathForMatch(fsPath),
        displayPath: fsPath,
      });
    }
  }
  return out;
}

function getWorkspaceDescriptors() {
  return buildWorkspaceDescriptors(vscode.workspace.workspaceFolders || []);
}

function getWorkspaceLocalFallbackPaths(descriptors) {
  return (descriptors || []).filter((d) => !d.isRemote && d.fsPath).map((d) => d.fsPath);
}

function safeBasenameLower(p) {
  if (!p || typeof p !== 'string') return '';
  const cleaned = p.replace(/[\\/]+$/, '');
  const base = basename(cleaned || p);
  return base ? base.normalize('NFC').toLowerCase() : '';
}

function collectConvPaths(conv) {
  const out = [];
  if (Array.isArray(conv?.workspacePaths)) {
    for (const p of conv.workspacePaths) {
      if (typeof p === 'string' && p.trim()) out.push(p.trim());
    }
  }
  if (typeof conv?.cwd === 'string' && conv.cwd.trim()) {
    out.push(conv.cwd.trim());
  }
  return out;
}

function isRemoteUriString(p) {
  return typeof p === 'string' && /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(p.trim()) && !/^file:\/\//i.test(p.trim());
}

export function matchWorkspaceConversation(recentConversations, wsDescriptors) {
  if (!Array.isArray(wsDescriptors) || wsDescriptors.length === 0) return null;
  if (!Array.isArray(recentConversations) || recentConversations.length === 0) return null;

  const remoteKeys = new Set(wsDescriptors.filter((d) => d.isRemote).map((d) => d.uriKey));
  const localCanonSet = new Set(wsDescriptors.filter((d) => !d.isRemote && d.canonLocalPath).map((d) => d.canonLocalPath));
  const localBaseSet = new Set(wsDescriptors.filter((d) => !d.isRemote && d.fsPath).map((d) => safeBasenameLower(d.fsPath)).filter(Boolean));

  // Pass 1A: Exact remote URI (scheme + authority + path) match — never conflates two remote hosts with same fsPath
  if (remoteKeys.size > 0) {
    for (const c of recentConversations) {
      for (const cp of collectConvPaths(c)) {
        const remoteNorm = normalizeRemoteUriIdentity(cp);
        if (remoteNorm && remoteKeys.has(remoteNorm.uriKey)) {
          return c.conversationId;
        }
      }
    }
  }

  // Pass 1B: Exact canonical local path match (ignoring remote-URI conversation paths)
  if (localCanonSet.size > 0) {
    for (const c of recentConversations) {
      for (const cp of collectConvPaths(c)) {
        if (isRemoteUriString(cp)) continue;
        const canon = canonicalizePathForMatch(cp);
        if (canon && localCanonSet.has(canon)) {
          return c.conversationId;
        }
      }
    }
  }

  // If ONLY remote workspace(s) are open and no transcript carried matching scheme+authority+path,
  // refuse to guess by basename — show unlinked state so user can explicitly choose a chat.
  if (localCanonSet.size === 0) {
    return null;
  }

  // Pass 2: Strictly UNAMBIGUOUS basename / inferredProject fallback (ONLY when exactly 1 candidate matches!)
  const candidates = [];
  for (const c of recentConversations) {
    const convPaths = collectConvPaths(c);
    const hasFullPath = convPaths.some((p) => /[\\/]/.test(p) || isRemoteUriString(p));
    if (hasFullPath) continue;

    const names = [...convPaths];
    if (typeof c.inferredProject === 'string' && c.inferredProject.trim()) {
      names.push(c.inferredProject.trim());
    }
    if (names.some((n) => localBaseSet.has(safeBasenameLower(n)))) {
      candidates.push(c.conversationId);
    }
  }
  return candidates.length === 1 ? candidates[0] : null;
}

function resolveBestConversationId(explicitConvId = null, wsDescriptors = null) {
  if (isValidConvId(explicitConvId)) return explicitConvId;
  const activeWs = Array.isArray(wsDescriptors) ? wsDescriptors : getWorkspaceDescriptors();
  if (activeWs.length === 0) return null;

  const recent = listRecentConversations(RECENT_MATCH_LIMIT);
  return matchWorkspaceConversation(recent.conversations, activeWs);
}

function isConversationInWorkspace(convId, wsDescriptors) {
  if (!isValidConvId(convId) || !Array.isArray(wsDescriptors) || wsDescriptors.length === 0) return false;
  const recent = listRecentConversations(RECENT_MATCH_LIMIT);
  const conv = (recent.conversations || []).find((c) => c.conversationId === convId);
  if (!conv) return false;

  const remoteKeys = new Set(wsDescriptors.filter((d) => d.isRemote).map((d) => d.uriKey));
  const localCanonSet = new Set(wsDescriptors.filter((d) => !d.isRemote && d.canonLocalPath).map((d) => d.canonLocalPath));
  const convPaths = collectConvPaths(conv);

  for (const cp of convPaths) {
    const remoteNorm = normalizeRemoteUriIdentity(cp);
    if (remoteNorm) {
      if (remoteKeys.has(remoteNorm.uriKey)) return true;
      continue;
    }
    const canon = canonicalizePathForMatch(cp);
    if (canon && localCanonSet.has(canon)) return true;
  }

  if (localCanonSet.size === 0) return false;
  const hasFullPath = convPaths.some((p) => /[\\/]/.test(p) || isRemoteUriString(p));
  if (hasFullPath) return false;

  const localBaseSet = new Set(wsDescriptors.filter((d) => !d.isRemote && d.fsPath).map((d) => safeBasenameLower(d.fsPath)).filter(Boolean));
  if (typeof conv.inferredProject === 'string' && conv.inferredProject.trim()) {
    return localBaseSet.has(safeBasenameLower(conv.inferredProject.trim()));
  }
  return false;
}

function escapeMarkdownAndIcons(str) {
  return String(str ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/([\\`*_{}[\]()#+\-.!~|<>])/g, '\\$1')
    .replace(/\$\(/g, '\\$(');
}

function appendSafeText(md, str) {
  const clean = String(str ?? '').replace(/[\r\n]+/g, ' ');
  if (typeof md.appendText === 'function') {
    md.appendText(clean);
  } else {
    md.appendMarkdown(escapeMarkdownAndIcons(clean));
  }
}

export function buildWebviewHtml(extensionPath, webview = null) {
  const htmlPath = join(extensionPath, 'dist', 'ui.html');
  if (!existsSync(htmlPath)) {
    return '<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta http-equiv="Content-Security-Policy" content="default-src \'none\'" /><title>Context Monitor</title></head><body><p>Context Monitor IDE UI bundle missing.</p></body></html>';
  }
  const nonce = randomBytes(16).toString('hex');
  const cspSource = webview?.cspSource ? `${webview.cspSource} ` : '';
  const cspMeta =
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ` +
    `style-src ${cspSource}'unsafe-inline'; script-src 'nonce-${nonce}'; img-src data: blob:; font-src data: blob:; base-uri 'none'; form-action 'none';" />`;

  const theme = getThemeMode();
  let html = readFileSync(htmlPath, 'utf8');
  // Replace standalone hash-CSP meta with strict per-render IDE nonce CSP (avoid conflicting duplicate CSP metas)
  html = html.replace(/<meta\s+http-equiv=["']Content-Security-Policy["'][^>]*>\s*/gi, '');
  html = html.replace(/<html(\s[^>]*)?>/i, (m, attrs = '') => {
    if (/data-theme=/i.test(attrs)) return m;
    return `<html${attrs} data-theme="${theme}">`;
  });
  html = html.replace('<head>', `<head>\n  ${cspMeta}`);
  html = html.replace('<script type="module">', `<script type="module" nonce="${nonce}">`);
  return html;
}

function validateOptionalConvId(raw) {
  if (raw === undefined || raw === null) return { valid: true, value: null };
  if (typeof raw !== 'string') return { valid: false, value: null };
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, value: null };
  if (!isValidConvId(trimmed)) return { valid: false, value: null };
  return { valid: true, value: trimmed };
}

class ContextMonitorViewProvider {
  constructor(context, { onRollingUsage, onRequestStatusPoll } = {}) {
    this._context = context;
    this._onRollingUsage = onRollingUsage || null;
    this._onRequestStatusPoll = onRequestStatusPoll || null;
    this._view = null;
    this._viewDisposables = [];
  }

  _disposeViewListeners() {
    while (this._viewDisposables.length > 0) {
      const d = this._viewDisposables.pop();
      try {
        if (d && typeof d.dispose === 'function') d.dispose();
      } catch {
        // ignore disposable cleanup error
      }
    }
  }

  dispose() {
    this._disposeViewListeners();
    this._view = null;
  }

  _postMsg(view, payload) {
    if (!view || !view.webview || typeof view.webview.postMessage !== 'function') return;
    try {
      Promise.resolve(view.webview.postMessage(payload)).catch(() => {});
    } catch {
      // ignore postMessage error on disposed view
    }
  }

  resolveWebviewView(webviewView) {
    this._disposeViewListeners();
    this._view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [],
    };
    webviewView.webview.html = buildWebviewHtml(this._context.extensionPath, webviewView.webview);

    const msgDisp = webviewView.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'cm:ready') {
        const hostContext = getHostContextObj();
        // Immediately sync host theme & locale before reading transcripts
        this._postMsg(webviewView, {
          type: 'cm:hostContext',
          hostContext,
        });
        try {
          // Fast-path initial paint (<10ms); app.ts hydrates 7d/env immediately after first paint
          const data = this._loadState(null, {
            includeRollingUsage: false,
            includeEnv: false,
            includeRecent: false,
          });
          this._postMsg(webviewView, {
            type: 'cm:init',
            hostContext,
            initialResult: { structuredContent: sanitizeAnalysisOutput(data, { surface: 'ide' }), isError: false },
          });
        } catch (err) {
          this._postMsg(webviewView, {
            type: 'cm:init',
            hostContext,
            initialResult: {
              isError: true,
              structuredContent: { ok: false, error: err?.message || String(err) },
            },
          });
        }
        return;
      }

      if (msg.type === 'cm:copy' && typeof msg.text === 'string') {
        let ok = false;
        try {
          await vscode.env.clipboard.writeText(msg.text);
          ok = true;
        } catch {
          ok = false;
        }
        if (typeof msg.id === 'number') {
          this._postMsg(webviewView, {
            type: 'cm:copyResponse',
            id: msg.id,
            ok,
          });
        }
        return;
      }

      const allowedExternalUrl =
        msg.type === 'cm:openExternal' && typeof msg.url === 'string'
          ? ALLOWED_EXTERNAL_URLS.get(msg.url)
          : null;
      if (allowedExternalUrl) {
        try {
          await vscode.env.openExternal(vscode.Uri.parse(allowedExternalUrl));
        } catch {
          // ignore external open failure
        }
        return;
      }

      if (msg.type === 'cm:toolCall' && typeof msg.id === 'number') {
        try {
          const result = await this._handleToolCall(msg.name, msg.arguments || {});
          this._postMsg(webviewView, {
            type: 'cm:toolResponse',
            id: msg.id,
            result,
          });
        } catch (err) {
          this._postMsg(webviewView, {
            type: 'cm:toolResponse',
            id: msg.id,
            error: err?.message || String(err),
          });
        }
      }
    });

    const disposeDisp = webviewView.onDidDispose(() => {
      if (this._view === webviewView) {
        this._view = null;
        this._disposeViewListeners();
      }
    });

    if (msgDisp) this._viewDisposables.push(msgDisp);
    if (disposeDisp) this._viewDisposables.push(disposeDisp);
  }

  postHostContext() {
    if (!this._view) return;
    this._postMsg(this._view, {
      type: 'cm:hostContext',
      hostContext: getHostContextObj(),
    });
  }

  pushRefresh() {
    this._onRequestStatusPoll?.();
    if (this._view) {
      this._postMsg(this._view, { type: 'cm:requestRefresh' });
    }
  }

  _loadState(
    explicitConvId = null,
    { followAll = false, includeRollingUsage = true, includeEnv = true, includeRecent = false } = {},
  ) {
    const wsDescriptors = getWorkspaceDescriptors();
    const localFallbackWs = getWorkspaceLocalFallbackPaths(wsDescriptors);

    // Mode 1: Explicit "Auto-follow all projects"
    if (followAll && !isValidConvId(explicitConvId)) {
      const prefs = loadPrefs(null);
      const lang = resolveLanguage(prefs.language, vscode.env.language || prefs.hostLocale || '');
      return analyzeConversation({
        conversationId: null,
        fallbackWorkspacePaths: null,
        strictEmptyWhenUnmatched: false,
        includeRollingUsage,
        includeEnv,
        includeRecent,
        language: lang,
      });
    }

    // Mode 2: Explicit pinned conversation
    if (isValidConvId(explicitConvId)) {
      const inCurrentWs = isConversationInWorkspace(explicitConvId, wsDescriptors);
      const prefs = loadPrefs(explicitConvId);
      const lang = resolveLanguage(prefs.language, vscode.env.language || prefs.hostLocale || '');
      return analyzeConversation({
        conversationId: explicitConvId,
        fallbackWorkspacePaths: inCurrentWs && localFallbackWs.length > 0 ? localFallbackWs : null,
        strictEmptyWhenUnmatched: false,
        includeRollingUsage,
        includeEnv,
        includeRecent,
        language: lang,
      });
    }

    // Mode 3: Default IDE workspace tracking (URI-aware for Remote SSH/WSL + unambiguous local fallback)
    const matchedConvId = wsDescriptors.length > 0 ? resolveBestConversationId(null, wsDescriptors) : null;
    const isUnmatched = wsDescriptors.length > 0 && !matchedConvId;
    const prefs = loadPrefs(matchedConvId);
    const lang = resolveLanguage(prefs.language, vscode.env.language || prefs.hostLocale || '');
    const data = analyzeConversation({
      conversationId: matchedConvId,
      fallbackWorkspacePaths: localFallbackWs.length > 0 ? localFallbackWs : null,
      strictEmptyWhenUnmatched: isUnmatched,
      includeRollingUsage,
      includeEnv,
      // When workspace is unmatched (e.g. ambiguous basename or Remote host without authority in transcript),
      // expose recent list so the user can pick a conversation explicitly right away.
      includeRecent: includeRecent || isUnmatched,
      language: lang,
    });
    if (isUnmatched && wsDescriptors.length > 0 && wsDescriptors[0].isRemote) {
      data.workspaceName = `${basename(wsDescriptors[0].fsPath) || wsDescriptors[0].fsPath} (${wsDescriptors[0].authority || wsDescriptors[0].scheme})`;
    }
    return data;
  }

  async _handleToolCall(name, args) {
    if (name === 'app_get_context_state') {
      const cidCheck = validateOptionalConvId(args?.conversationId);
      if (!cidCheck.valid) {
        return { isError: true, structuredContent: { ok: false, error: 'Invalid conversationId' } };
      }
      const followAll = args?.followAll === true;
      const includeRecent = args?.includeRecent === true;
      const data = this._loadState(cidCheck.value, { followAll, includeRecent });
      if (data?.rollingUsage) {
        this._onRollingUsage?.(data.rollingUsage);
      }
      maybeRefreshUpdateCheckInBackground({ prefs: data.prefs });
      const updateInfo = getCachedUpdateStatus({
        lang: data.language || 'en',
        prefs: data.prefs,
      });
      return {
        structuredContent: {
          ...sanitizeAnalysisOutput(data, { surface: 'ide' }),
          updateInfo,
        },
        isError: false,
      };
    }

    if (name === 'app_update_prefs') {
      const cidCheck = validateOptionalConvId(args?.conversationId);
      if (!cidCheck.valid) {
        return { isError: true, structuredContent: { ok: false, error: 'Invalid conversationId' } };
      }
      const convId = cidCheck.value;
      savePrefs(
        {
          ...('targetLimit' in args ? { targetLimit: args.targetLimit } : {}),
          ...('thresholdAction' in args ? { thresholdAction: args.thresholdAction } : {}),
          ...('inlineBarMode' in args ? { inlineBarMode: args.inlineBarMode } : {}),
          ...(typeof args?.autoOpenOnNewChat === 'boolean' ? { autoOpenOnNewChat: args.autoOpenOnNewChat } : {}),
          ...(typeof args?.autoCheckUpdates === 'boolean' || args?.autoCheckUpdates === null
            ? { autoCheckUpdates: args.autoCheckUpdates }
            : {}),
          ...(typeof args?.language === 'string' ? { language: args.language } : {}),
          ...(typeof args?.hostLocale === 'string' ? { hostLocale: args.hostLocale } : {}),
        },
        {
          conversationId: convId,
          saveAsDefault: Boolean(args?.saveAsDefault),
        },
      );
      const data = this._loadState(convId);
      if (data?.rollingUsage) {
        this._onRollingUsage?.(data.rollingUsage);
      }
      this._onRequestStatusPoll?.();
      const updateInfo = getCachedUpdateStatus({
        lang: data.language || 'en',
        prefs: data.prefs,
      });
      return {
        structuredContent: {
          ...sanitizeAnalysisOutput(data, { surface: 'ide' }),
          updateInfo,
        },
        isError: false,
      };
    }

    if (name === 'app_reset_guard') {
      const convId = typeof args?.conversationId === 'string' ? args.conversationId.trim() : '';
      if (!isValidConvId(convId)) {
        return { isError: true, structuredContent: { ok: false, error: 'Invalid conversationId' } };
      }
      resetGuardCycle(convId);
      const data = this._loadState(convId);
      if (data?.rollingUsage) {
        this._onRollingUsage?.(data.rollingUsage);
      }
      this._onRequestStatusPoll?.();
      return { structuredContent: sanitizeAnalysisOutput(data, { surface: 'ide' }), isError: false };
    }

    if (name === 'app_set_compact_continue') {
      const convId = typeof args?.conversationId === 'string' ? args.conversationId.trim() : '';
      if (!isValidConvId(convId)) {
        return { isError: true, structuredContent: { ok: false, error: 'Invalid conversationId' } };
      }
      const armed = Boolean(args?.armed);
      const res = setPendingCompactContinue(convId, {
        armed,
        language: typeof args?.language === 'string' ? args.language : 'en',
      });
      return {
        structuredContent: { ok: Boolean(res.ok), armed: Boolean(res.armed), expiresAt: res.expiresAt },
        isError: !res.ok,
      };
    }

    if (name === 'app_manage_update') {
      const lang = typeof args?.language === 'string' ? args.language : resolveLanguage(loadPrefs(null).language, vscode.env.language || '');
      if (args?.action === 'status') {
        return { structuredContent: { ok: true, status: getCachedUpdateStatus({ lang }) }, isError: false };
      }
      if (args?.action === 'dismiss') {
        const ok = dismissUpdateVersion(args?.version || '');
        return { structuredContent: { ok, status: getCachedUpdateStatus({ lang }) }, isError: false };
      }
      if (args?.action === 'check') {
        const res = await checkForUpdatesNow({ lang, force: false });
        return { structuredContent: res, isError: false };
      }
      if (args?.action === 'apply') {
        const res = await applyUpdateNow({ lang, skipRefresh: false });
        return { structuredContent: res, isError: false };
      }
      return { isError: true, structuredContent: { ok: false, error: 'Unsupported update action' } };
    }

    return { isError: true, structuredContent: { ok: false, error: `Unknown tool: ${name}` } };
  }
}

export function activate(context) {
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = 'contextMonitor.openPanel';
  statusBar.text = '$(pulse) Context';
  statusBar.tooltip = 'Context Monitor — click to open panel';
  statusBar.show();

  let cachedRollingUsage = null;

  const updateStatusBar = (data) => {
    if (!data || !data.ok) return;
    if (data.rollingUsage) {
      cachedRollingUsage = data.rollingUsage;
    }
    const lang = data.language || resolveLanguage(data.prefs?.language, vscode.env.language || '');
    const ex = data.exact;

    if (!data.hasData) {
      statusBar.text = '$(pulse) Context: 0%';
      statusBar.backgroundColor = undefined;
      statusBar.tooltip = `Context Monitor (${data.workspaceName}) — ${t(lang, 'ctxWaitingFirst')}`;
      return;
    }

    const pctText = formatPct(ex.usedPercent, lang);
    const curText = formatTokens(ex.currentContextTokens, lang);
    const limText = formatTokens(ex.effectiveLimit, lang);
    const icon = ex.usedPercent >= 95 || ex.overLimit ? '$(warning)' : '$(pulse)';
    statusBar.text = `${icon} ${pctText} · ${curText}/${limText}`;

    if (ex.usedPercent >= 95 || ex.overLimit) {
      statusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
    } else if (ex.usedPercent >= 75) {
      statusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    } else {
      statusBar.backgroundColor = undefined;
    }

    const md = new vscode.MarkdownString(undefined, true);
    md.isTrusted = false;
    md.appendMarkdown('**Context Monitor** — ');
    appendSafeText(md, data.workspaceName);
    md.appendMarkdown(`\n\n- **${t(lang, 'lblModel')}:** `);
    appendSafeText(md, data.model?.displayName || '');
    md.appendMarkdown('\n');
    md.appendMarkdown(
      `- **${t(lang, 'ctxUsed')}:** ${formatExactInt(ex.currentContextTokens, lang)} / ${formatExactInt(ex.effectiveLimit, lang)} (${pctText})\n`,
    );
    md.appendMarkdown(
      `- **${t(lang, 'lblCache')}:** ${formatPct(ex.cacheHitRate, lang)} · **${t(lang, 'lblOut')}:** ${formatTokens(ex.cumulativeOutputTokens, lang)}\n`,
    );
    const rolling = data.rollingUsage || cachedRollingUsage;
    if (rolling?.last5h && rolling?.last7d) {
      md.appendMarkdown(
        `- **${t(lang, 'usage5hPill')} / ${t(lang, 'usage7dPill')}:** ${formatTokens(rolling.last5h.activeTokens, lang)} / ${formatTokens(rolling.last7d.activeTokens, lang)}\n`,
      );
    }
    const upd = getCachedUpdateStatus({ lang, prefs: data.prefs });
    if (upd.updateAvailable && !upd.dismissed && upd.latestVersion) {
      md.appendMarkdown(`\n✨ **${t(lang, 'updateBannerTitle', { latest: upd.latestVersion })}** (${t(lang, 'updateBannerCurrent', { current: upd.currentVersion })})\n`);
    }
    statusBar.tooltip = md;
  };

  let lastStatusData = null;

  const pollStatus = () => {
    try {
      const wsDescriptors = getWorkspaceDescriptors();
      const localFallbackWs = getWorkspaceLocalFallbackPaths(wsDescriptors);
      const convId = wsDescriptors.length > 0 ? resolveBestConversationId(null, wsDescriptors) : null;
      const isUnmatched = wsDescriptors.length > 0 && !convId;
      const prefs = loadPrefs(convId);
      const lang = resolveLanguage(prefs.language, vscode.env.language || prefs.hostLocale || '');
      const data = analyzeConversation({
        conversationId: convId,
        fallbackWorkspacePaths: localFallbackWs.length > 0 ? localFallbackWs : null,
        strictEmptyWhenUnmatched: isUnmatched,
        includeRollingUsage: false,
        includeEnv: false,
        includeRecent: false,
        language: lang,
      });
      if (isUnmatched && wsDescriptors.length > 0 && wsDescriptors[0].isRemote) {
        data.workspaceName = `${basename(wsDescriptors[0].fsPath) || wsDescriptors[0].fsPath} (${wsDescriptors[0].authority || wsDescriptors[0].scheme})`;
      }
      lastStatusData = data;
      updateStatusBar(data);
    } catch {
      // keep previous status bar text on transient read error
    }
  };

  const provider = new ContextMonitorViewProvider(context, {
    onRollingUsage: (rolling) => {
      if (!rolling) return;
      cachedRollingUsage = rolling;
      if (lastStatusData) updateStatusBar(lastStatusData);
    },
    onRequestStatusPoll: pollStatus,
  });

  let timer = null;
  let disposed = false;
  const scheduleStatusPoll = () => {
    if (disposed) return;
    if (timer) clearTimeout(timer);
    const delay = vscode.window.state?.focused ? STATUS_POLL_FOCUSED_MS : STATUS_POLL_UNFOCUSED_MS;
    timer = setTimeout(() => {
      timer = null;
      if (disposed) return;
      pollStatus();
      scheduleStatusPoll();
    }, delay);
  };

  pollStatus();
  scheduleStatusPoll();

  context.subscriptions.push(
    statusBar,
    {
      dispose: () => {
        disposed = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        provider.dispose();
      },
    },
    vscode.window.registerWebviewViewProvider(VIEW_ID, provider, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.window.onDidChangeActiveColorTheme(() => {
      provider.postHostContext();
    }),
    vscode.window.onDidChangeWindowState((st) => {
      if (disposed) return;
      if (st?.focused) provider.pushRefresh();
      scheduleStatusPoll();
    }),
    vscode.commands.registerCommand('contextMonitor.openPanel', async () => {
      try {
        await vscode.commands.executeCommand('workbench.view.extension.context-monitor-sidebar');
      } catch {
        // ignore if view container command is unavailable
      }
      provider.pushRefresh();
    }),
    vscode.commands.registerCommand('contextMonitor.refresh', () => {
      provider.pushRefresh();
    }),
    vscode.commands.registerCommand('contextMonitor.copyCompact', async () => {
      try {
        const wsDescriptors = getWorkspaceDescriptors();
        const convId = wsDescriptors.length > 0 ? resolveBestConversationId(null, wsDescriptors) : null;
        const prefs = loadPrefs(convId);
        const lang = resolveLanguage(prefs.language, vscode.env.language || prefs.hostLocale || '');
        const cmd = getCompactContinueCmd();
        const isMac = process.platform === 'darwin';
        await vscode.env.clipboard.writeText(cmd);
        let armed = false;
        if (convId) {
          const armRes = setPendingCompactContinue(convId, { armed: true, language: lang });
          armed = Boolean(armRes?.ok && armRes?.armed);
        }
        vscode.window.showInformationMessage(
          armed
            ? t(lang, 'toastCopiedContinueArmed', {
                copyKey: isMac ? '⌘C' : 'Ctrl+C',
                pasteKey: isMac ? '⌘V' : 'Ctrl+V',
              })
            : t(lang, 'toastCopiedCmd', {
                label: '/compact',
                copyKey: isMac ? '⌘C' : 'Ctrl+C',
                pasteKey: isMac ? '⌘V' : 'Ctrl+V',
              }),
        );
      } catch (err) {
        vscode.window.showErrorMessage?.(`Context Monitor: Could not copy /compact (${err?.message || err}).`);
      }
    }),
  );

  if (typeof vscode.workspace.onDidChangeWorkspaceFolders === 'function') {
    context.subscriptions.push(
      vscode.workspace.onDidChangeWorkspaceFolders(() => {
        if (!disposed) provider.pushRefresh();
      }),
    );
  }
}

export function deactivate() {
  // clean shutdown handled via subscriptions
}
