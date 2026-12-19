// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import './zod-jitless';
import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import {
  SUPPORTED_LANGUAGES,
  formatClock,
  formatDurationShort,
  formatElapsed,
  formatExactInt,
  formatPct,
  formatRelativeTime,
  formatTokens,
  getCompactContinueCmd,
  getLangMeta,
  isValidPrefLanguage,
  normalizeLocaleToLang,
  resolveLanguage,
  t,
} from '../lib/i18n.mjs';

interface BreakdownItem {
  key: string;
  label: string;
  color: string;
  tokens: number;
  percent: number;
  inBar: boolean;
  exact: boolean;
}

interface TurnStep {
  stepIndex: number;
  createdAt: string;
  model: string;
  inputTokens: number;
  cacheReadTokens: number;
  contextTokens: number;
  outputTokens: number;
  toolCalls: number;
  toolNames: string[];
}

interface CheckpointItem {
  stepIndex: number;
  createdAt: string;
  beforeTokens: number;
  afterTokens: number | null;
  summaryTokens: number;
  implicit?: boolean;
  kind?: 'checkpoint' | 'implicit_drop';
}

interface RecentConv {
  conversationId: string;
  title: string;
  workspaceName: string;
  mtimeMs: number;
  lastContext: number;
}

interface GuardHistoryItem {
  at: string;
  conversationId: string;
  workspaceName: string;
  tokens: number;
  limit: number;
  action: string;
}

interface UsageSlice {
  name: string;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  activeTokens: number;
  turns: number;
  percent: number;
}

interface RollingWindowBucket {
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  activeTokens: number;
  totalProcessedTokens: number;
  turns: number;
  conversations: number;
  nextDecayMs: number;
  byProject?: UsageSlice[];
  byModel?: UsageSlice[];
}

interface TopStepItem {
  stepIndex: number;
  causeStepIndex: number;
  deltaTokens: number;
  contextAfter: number;
  percentOfLimit: number;
  label: string;
  createdAt: string;
}

interface ForecastState {
  sampleSteps: number;
  avgDeltaPerStep: number;
  stepsToTarget: number | null;
  stepsToModelLimit: number | null;
}

interface CacheHealthState {
  totalCacheReadTokens: number;
  totalFreshInputTokens: number;
  sessionAvgHitRate: number;
  dropCount: number;
  latestDropActive: boolean;
  lastDrop: {
    stepIndex: number;
    createdAt: string;
    prevHitRate: number;
    curHitRate: number;
    freshSpikeTokens: number;
    reasonCode?: string;
    reason: string;
  } | null;
}

type SquadStatus = 'working' | 'waiting' | 'done' | 'killed';

interface SquadMember {
  id: string;
  kind: 'subagent' | 'swarm';
  name: string;
  role: string;
  typeName: string;
  taskSummary: string;
  workspaceMode: string;
  status: SquadStatus;
  statusLabel: string;
  currentActivity: string;
  model: string;
  steps: number;
  toolCalls: number;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  activeTokens: number;
  totalProcessedTokens: number;
  currentContextTokens: number;
  contextWindow: number;
  contextPercent: number;
  durationMs: number;
  lastUpdatedAt: string;
}

interface SquadState {
  mode: 'none' | 'subagents' | 'swarm' | 'mixed';
  swarmTitle: string;
  totalCount: number;
  activeCount: number;
  waitingCount: number;
  doneCount: number;
  killedCount: number;
  totalActiveTokens: number;
  totalCacheReadTokens: number;
  totalProcessedTokens: number;
  totalSteps: number;
  members: SquadMember[];
}

interface SessionStats {
  durationMs: number;
  combinedActiveTokens: number;
  mainActiveTokens: number;
}

interface ModelMeta {
  id: string;
  displayName: string;
  shortName?: string;
  effort?: string;
  contextWindow: number;
  isOrchestrator?: boolean;
}

interface OrchestratorState {
  active: boolean;
  mode: 'composite' | 'multi_model';
  settingsLabel?: string;
  planner: ModelMeta;
  executor: ModelMeta | null;
  extraModels?: Array<ModelMeta & { steps: number }>;
  activeRole: 'planner' | 'executor' | 'specialist' | 'orchestrator';
  activeModelId: string;
  plannerSteps: number;
  executorSteps: number;
  handoffs: number;
  subagentCalls?: number;
  sharedContextWindow: number;
  displayName: string;
}

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  dismissed: boolean;
  dismissedVersion?: string | null;
  justUpdatedTo: string | null;
  note: string;
  releaseUrl: string;
  checkedAtMs: number;
  installOrigin: string;
  canSelfUpdate: boolean;
  autoCheckEnabled: boolean;
  fallbackCommand: string;
}

interface ContextPayload {
  ok: boolean;
  minimal?: boolean;
  bindingSource?: 'explicit' | 'fallback';
  updateInfo?: UpdateInfo;
  hasData: boolean;
  language?: string;
  hostName?: string;
  conversationId: string | null;
  title: string;
  workspacePaths?: string[];
  workspaceName: string;
  workspaceParent?: string;
  model: ModelMeta;
  orchestrator?: OrchestratorState | null;
  prefs: {
    targetLimit: number | null;
    thresholdAction: 'auto_compact' | 'pause_at_limit' | 'warn_only';
    inlineBarMode: 'turn' | 'step' | 'off';
    autoOpenOnNewChat?: boolean;
    autoCheckUpdates?: boolean | null;
    language?: string;
    hostLocale?: string;
    resolvedLanguage?: string;
    isCustomForConversation?: boolean;
  };
  rollingUsage: {
    last5h: RollingWindowBucket;
    last7d: RollingWindowBucket;
    computedAt: string;
  } | null;
  forecast?: ForecastState;
  topSteps?: TopStepItem[];
  cacheHealth?: CacheHealthState;
  squad?: SquadState;
  sessionStats?: SessionStats;
  guard: {
    thresholdExceeded: boolean;
    awaitingPostCheckpoint?: boolean;
    cycleKey: string;
    activePause: {
      cycleKey: string;
      pausedAt?: number;
      pausedAtIso?: string;
      pausedTokens?: number;
      softGuidedAt?: number;
      softGuidedAtIso?: string;
      softGuidedTokens?: number;
      limit: number;
    } | null;
    history: GuardHistoryItem[];
  };
  checkpoints: CheckpointItem[];
  exact: {
    currentContextTokens: number;
    lastInputTokens: number;
    lastCacheReadTokens: number;
    lastOutputTokens: number;
    cumulativeOutputTokens: number;
    cacheHitRate: number;
    effectiveLimit: number;
    usedPercent: number;
    modelUsedPercent: number;
    overLimit: boolean;
    awaitingPostCheckpoint?: boolean;
    currentCycleHasMeasurement?: boolean;
    preCheckpointTokens?: number | null;
    userTurns: number;
    plannerTurns: number;
    toolCalls: number;
  };
  breakdown: BreakdownItem[];
  turnHistory: TurnStep[];
  env: {
    rules: Array<{ name: string; path: string; source: string; tokens: number; truncated: boolean }>;
    rulesTotalTokens: number;
    rulesBudget: number;
    skills: Array<{ name: string; source: string; metaTokens: number }>;
    agents: Array<{ name: string; source: string; metaTokens: number }>;
    mcpServers: Array<{ name: string; source: string; eager: boolean }>;
    enabledPluginsCount: number;
  };
  recentConversations: RecentConv[];
  updatedAt: string;
}

const COMPACT_STOP_CMD = '/compact';
const FOLLOW_LATEST_SENTINEL = '__FOLLOW_LATEST__';
const VALID_CONV_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const POLL_FOCUSED_MS = 2000;
const POLL_UNFOCUSED_MS = 8000;
const SAFE_HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
const VALID_SQUAD_STATUSES = new Set<SquadStatus>(['working', 'waiting', 'done', 'killed']);
const GLOBAL_ONLY_PREF_KEYS = new Set(['autoOpenOnNewChat', 'autoCheckUpdates', 'language', 'hostLocale']);
const IS_MAC = /mac|iphone|ipad/i.test(
  (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    '',
);
const COPY_KEY = IS_MAC ? '⌘C' : 'Ctrl+C';
const PASTE_KEY = IS_MAC ? '⌘V' : 'Ctrl+V';

interface VsCodeApi {
  postMessage(msg: unknown): void;
}
declare const acquireVsCodeApi: (() => VsCodeApi) | undefined;
declare const __BRAND_LOGO_DARK__: string;
declare const __BRAND_LOGO_LIGHT__: string;

const BRAND_LOGO_DARK = typeof __BRAND_LOGO_DARK__ === 'string' ? __BRAND_LOGO_DARK__ : '';
const BRAND_LOGO_LIGHT = typeof __BRAND_LOGO_LIGHT__ === 'string' ? __BRAND_LOGO_LIGHT__ : '';
const BRAND_LOGO_HTML =
  BRAND_LOGO_DARK && BRAND_LOGO_LIGHT
    ? `<span class="brand-logo" title="Meta Mind">` +
      `<img class="brand-logo-dark" src="${BRAND_LOGO_DARK}" alt="Meta Mind" draggable="false" decoding="async" />` +
      `<img class="brand-logo-light" src="${BRAND_LOGO_LIGHT}" alt="Meta Mind" draggable="false" decoding="async" />` +
      `</span><span class="brand-sep" aria-hidden="true"></span>`
    : '';

interface HostClient {
  ontoolinput?: (params: { arguments?: Record<string, unknown> }) => void;
  ontoolresult?: (result: unknown) => void;
  ontoolcancelled?: (params: { reason?: string }) => void;
  onhostcontextchanged?: (ctx: Record<string, unknown>) => void;
  connect(): Promise<void>;
  getHostContext(): Record<string, unknown> | undefined;
  getHostCapabilities(): Record<string, unknown> | undefined;
  callServerTool(req: { name: string; arguments?: Record<string, unknown> }): Promise<unknown>;
  copyText?(text: string): Promise<boolean>;
  openLink?(req: { url: string }): Promise<unknown>;
}

const vscodeApi: VsCodeApi | null =
  typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;

function createVsCodeHostClient(api: VsCodeApi): HostClient {
  let hostCtx: Record<string, unknown> = {};
  let reqSeq = 0;
  let connected = false;
  let resolveInitWait: (() => void) | null = null;
  let initTimer: ReturnType<typeof setTimeout> | null = null;
  const pendingCalls = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  const pendingCopies = new Map<
    number,
    { resolve: (ok: boolean) => void; timer: ReturnType<typeof setTimeout> }
  >();

  const settleInit = () => {
    if (initTimer) {
      clearTimeout(initTimer);
      initTimer = null;
    }
    if (resolveInitWait) {
      const fn = resolveInitWait;
      resolveInitWait = null;
      fn();
    }
  };

  const client: HostClient = {
    async connect() {
      if (connected) return;
      connected = true;
      window.addEventListener('message', (ev: MessageEvent) => {
        const msg = ev.data as Record<string, unknown> | null;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'cm:hostContext' && msg.hostContext && typeof msg.hostContext === 'object') {
          hostCtx = { ...hostCtx, ...(msg.hostContext as Record<string, unknown>) };
          client.onhostcontextchanged?.(hostCtx);
          return;
        }
        if (msg.type === 'cm:init') {
          if (msg.hostContext && typeof msg.hostContext === 'object') {
            hostCtx = { ...hostCtx, ...(msg.hostContext as Record<string, unknown>) };
            client.onhostcontextchanged?.(hostCtx);
          }
          settleInit();
          if (msg.initialResult && !latestData) {
            const initial = msg.initialResult;
            setTimeout(() => {
              if (!latestData) client.ontoolresult?.(initial);
            }, 0);
          }
          return;
        }
        if (msg.type === 'cm:requestRefresh') {
          if (bootComplete) {
            void pollOnce({ force: true, userInitiated: true });
          }
          return;
        }
        if (msg.type === 'cm:pushState' && msg.result) {
          const sc = (msg.result as { structuredContent?: ContextPayload })?.structuredContent;
          if (!followLatest && boundConvId && sc?.conversationId && sc.conversationId !== boundConvId) {
            return;
          }
          client.ontoolresult?.(msg.result);
          return;
        }
        if (msg.type === 'cm:copyResponse' && typeof msg.id === 'number') {
          const entry = pendingCopies.get(msg.id);
          if (entry) {
            clearTimeout(entry.timer);
            pendingCopies.delete(msg.id);
            entry.resolve(Boolean(msg.ok));
          }
          return;
        }
        if (msg.type === 'cm:toolResponse' && typeof msg.id === 'number') {
          const entry = pendingCalls.get(msg.id);
          if (entry) {
            clearTimeout(entry.timer);
            pendingCalls.delete(msg.id);
            if (msg.error) entry.reject(new Error(String(msg.error)));
            else entry.resolve(msg.result);
          }
        }
      });

      await new Promise<void>((resolveReady) => {
        resolveInitWait = resolveReady;
        initTimer = setTimeout(() => {
          settleInit();
        }, 1200);
        api.postMessage({ type: 'cm:ready' });
      });
    },
    getHostContext() {
      return hostCtx;
    },
    getHostCapabilities() {
      // IDE sidebar tracks the latest conversation in the open IDE workspace unless user pins one
      return { message: false, serverTools: true };
    },
    callServerTool(req) {
      return new Promise((resolveCall, rejectCall) => {
        const id = ++reqSeq;
        const timer = setTimeout(() => {
          pendingCalls.delete(id);
          rejectCall(new Error(`IDE bridge timeout for ${req.name}`));
        }, 8000);
        pendingCalls.set(id, { resolve: resolveCall, reject: rejectCall, timer });
        api.postMessage({
          type: 'cm:toolCall',
          id,
          name: req.name,
          arguments: req.arguments || {},
        });
      });
    },
    copyText(text: string) {
      return new Promise<boolean>((resolveCopy) => {
        const id = ++reqSeq;
        const timer = setTimeout(() => {
          pendingCopies.delete(id);
          resolveCopy(false);
        }, 1500);
        pendingCopies.set(id, { resolve: resolveCopy, timer });
        try {
          api.postMessage({ type: 'cm:copy', id, text });
        } catch {
          clearTimeout(timer);
          pendingCopies.delete(id);
          resolveCopy(false);
        }
      });
    },
    async openLink(req: { url: string }) {
      if (req?.url === 'https://metamind.vip' || req?.url === 'https://t.me/metamindvip') {
        try {
          api.postMessage({ type: 'cm:openExternal', url: req.url });
        } catch {
          // ignore
        }
      }
      return {};
    },
  };
  return client;
}

const app: HostClient = vscodeApi
  ? createVsCodeHostClient(vscodeApi)
  : (new App({ name: 'Context Monitor', version: '3.6.0' }, {}) as unknown as HostClient);

let latestData: ContextPayload | null = null;
// Per-window isolation:
// - In Side Panel (aux_pane, hasConversationSurface=true): locks onto ONE conversationId so background tasks in other windows never hijack this tab.
// - In Global sidebar view (hasConversationSurface=false): follows latest active conversation unless user picks a specific one.
let bootComplete = false;
let appConnected = false;
let hasConversationSurface = false;
let boundConvId: string | null = null;
let explicitToolInputConvId: string | null = null;
let followLatest = false;
let explicitFollowAll = false;
let unboundAuxPane = false;
let lastRenderedConvId: string | null = null;

// Language state (default 'auto' -> syncs with Antigravity hostContext.locale -> fallback 'en')
let hostLocale = '';
let hostLocaleSyncedValue = '';
let activeLang = 'en';
let langMenuOpen = false;

// Request coordination & polling state
type PollOutcome = 'ok' | 'queued' | 'dropped' | 'error';

let reqEpoch = 0;
let pollBusy = false;
let queuedPoll = false;
let queuedPollForce = false;
let queuedPollNotifyRefresh = false;
let toolInputInFlight = false;
let fallbackPollTimer: ReturnType<typeof setTimeout> | null = null;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let lastPollCompletedAt = 0;
let deferredToolResult: ContextPayload | null = null;
let intervalsStarted = false;

// UI state
let transientNotice: { kind: 'ok' | 'warn' | 'danger'; text: string; ts: number } | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let lastToastFp = '';
let copiedBtnId: string | null = null;
let copiedBtnTimer: ReturnType<typeof setTimeout> | null = null;
let cmdPreviewKind: 'continue' | 'stop' = 'continue';
let usageBreakdownTab: '7d' | '5h' = '7d';
let squadFilter: 'all' | 'working' | 'done' | 'killed' = 'all';
let squadCollapsedByUser = false;
let lastEnabledInlineMode: 'turn' | 'step' = 'turn';
const openAccordions = new Set<string>();
let cachedRecentConversations: RecentConv[] = [];
let recentFetchInFlight = false;

// Diffing & interaction guards
let lastRenderFp = '';
let updateBusy: 'checking' | 'applying' | null = null;
let updateApplyFailed = false;
let localUpdateOverride: UpdateInfo | null = null;
let isPointerDown = false;
let pendingRenderData: ContextPayload | null = null;
let interactionGuardsInstalled = false;

function tr(key: string, params?: Record<string, unknown> | null): string {
  return t(activeLang, key, params || null);
}

function fmtTok(n: number): string {
  return formatTokens(n, activeLang);
}

function fmtExact(n: number): string {
  return formatExactInt(n, activeLang);
}

function fmtPct(p: number): string {
  return formatPct(p, activeLang);
}

function fmtDurShort(ms: number): string {
  return formatDurationShort(ms, activeLang);
}

function fmtElap(ms: number): string {
  return formatElapsed(ms, activeLang);
}

function fmtRelTime(iso: string): string {
  return formatRelativeTime(iso, activeLang);
}

function fmtClk(iso: string): string {
  return formatClock(iso, activeLang);
}

function getCompactPreviewCmd(): string {
  return cmdPreviewKind === 'stop' ? COMPACT_STOP_CMD : getCompactContinueCmd();
}

function getCopyBtnDefaultLabel(id: string): string {
  if (id === 'btn-copy-report') return tr('copyReport');
  if (id === 'btn-copy-continue') return tr('btnCopyContinue');
  if (id === 'btn-copy-stop') return tr('btnCopyStop');
  return '';
}

function syncActiveLanguageFromData(data: ContextPayload | null) {
  const prefLang = data?.prefs?.language || 'auto';
  const effectiveHostLocale = hostLocale || data?.prefs?.hostLocale || '';
  const next = resolveLanguage(prefLang, effectiveHostLocale);
  if (next !== activeLang) {
    activeLang = next;
    document.documentElement.lang = activeLang;
  }
}

function maybeSyncHostLocaleToServer(data: ContextPayload) {
  if (!bootComplete || !hostLocale) return;
  const savedHostLocale = data.prefs?.hostLocale || '';
  if (hostLocale === savedHostLocale || hostLocale === hostLocaleSyncedValue) return;
  hostLocaleSyncedValue = hostLocale;
  const targetConvId =
    (followLatest ? data.conversationId : boundConvId || data.conversationId) || null;
  void app
    .callServerTool({
      name: 'app_update_prefs',
      arguments: {
        hostLocale,
        ...(targetConvId ? { conversationId: targetConvId } : {}),
        saveAsDefault: false,
      },
    })
    .catch(() => {
      // Non-critical background sync; ignore failure
    });
}

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeColor(color: unknown, fallback = 'var(--accent)'): string {
  if (typeof color === 'string') {
    const trimmed = color.trim();
    if (SAFE_HEX_RE.test(trimmed)) return trimmed;
  }
  return fallback;
}

function safeSquadStatus(status: unknown): SquadStatus {
  if (typeof status === 'string' && VALID_SQUAD_STATUSES.has(status as SquadStatus)) {
    return status as SquadStatus;
  }
  return 'waiting';
}

function clampPct(value: number, min = 0, max = 100): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function fmtWorkspaceMode(mode: string): string {
  if (mode === 'share') return tr('wsModeShare');
  if (mode === 'branch') return tr('wsModeBranch');
  return mode;
}

function execCommandCopySync(text: string): boolean {
  let ta: HTMLTextAreaElement | null = null;
  const prevActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  try {
    ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.width = '1px';
    ta.style.height = '1px';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (ta && ta.parentNode) {
      ta.parentNode.removeChild(ta);
    }
    if (prevActive && prevActive.isConnected) {
      try {
        prevActive.focus({ preventScroll: true });
      } catch {
        // ignore focus restore failure
      }
    }
  }
}

async function copyTextReliable(text: string): Promise<boolean> {
  if (vscodeApi && app.copyText) {
    try {
      const ok = await app.copyText(text);
      if (ok) return true;
    } catch {
      // fall through
    }
  }
  // Run synchronous execCommand first while transient user activation is guaranteed live in sandboxed iframes.
  if (execCommandCopySync(text)) {
    return true;
  }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback failed too
  }
  return false;
}

function renderToast() {
  const host = document.getElementById('toast-host');
  if (!host) return;
  const fp = transientNotice
    ? `${transientNotice.kind}|${transientNotice.text}|${transientNotice.ts}|${activeLang}`
    : '';
  if (fp === lastToastFp) return;
  lastToastFp = fp;

  if (!transientNotice) {
    host.innerHTML = '';
    return;
  }

  host.innerHTML = `
    <div class="toast-bar ${transientNotice.kind}" role="status">
      <span class="toast-text">${esc(transientNotice.text)}</span>
      <button type="button" class="toast-close" id="btn-toast-close" aria-label="${esc(tr('toastCloseAria'))}">×</button>
    </div>
  `;
  document.getElementById('btn-toast-close')?.addEventListener('click', () => {
    clearTransientNotice();
  });
}

function showToast(kind: 'ok' | 'warn' | 'danger', text: string, durationMs?: number) {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  transientNotice = { kind, text, ts: Date.now() };
  renderToast();
  const ttl = durationMs ?? (kind === 'ok' ? 5000 : 7500);
  toastTimer = setTimeout(() => {
    toastTimer = null;
    transientNotice = null;
    renderToast();
  }, ttl);
}

function clearTransientNotice() {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (!transientNotice) return;
  transientNotice = null;
  renderToast();
}

function syncCopiedButtonUi(btnId: string | null) {
  for (const id of ['btn-copy-report', 'btn-copy-continue', 'btn-copy-stop']) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (btnId === id) {
      el.textContent = tr('btnCopied');
      el.classList.add('is-copied');
    } else {
      el.textContent = getCopyBtnDefaultLabel(id);
      el.classList.remove('is-copied');
    }
  }
}

function flashCopiedButton(btnId: string) {
  if (copiedBtnTimer) {
    clearTimeout(copiedBtnTimer);
    copiedBtnTimer = null;
  }
  copiedBtnId = btnId;
  syncCopiedButtonUi(btnId);
  copiedBtnTimer = setTimeout(() => {
    copiedBtnTimer = null;
    copiedBtnId = null;
    syncCopiedButtonUi(null);
  }, 2000);
}

function hasNonEmptySelection(): boolean {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
    if (
      typeof active.selectionStart === 'number' &&
      typeof active.selectionEnd === 'number' &&
      active.selectionEnd > active.selectionStart
    ) {
      return true;
    }
  }
  const sel = window.getSelection?.();
  return Boolean(sel && !sel.isCollapsed && sel.toString().length > 0);
}

function isUserInteracting(): boolean {
  if (isPointerDown || langMenuOpen) return true;
  // In iframes, document.activeElement persists after user clicks back into the chat input;
  // only defer DOM updates for focused controls/selection while this panel actually holds focus.
  if (!document.hasFocus()) return false;
  const active = document.activeElement;
  if (active && active.matches('select, input, textarea')) return true;
  if (hasNonEmptySelection()) return true;
  return false;
}

function flushPendingRender() {
  if (!pendingRenderData || isUserInteracting()) return;
  const data = pendingRenderData;
  pendingRenderData = null;
  render(data);
}

function syncLangMenuDom() {
  const btn = document.getElementById('btn-lang-picker');
  const menu = document.getElementById('lang-menu');
  if (btn) {
    btn.setAttribute('aria-expanded', langMenuOpen ? 'true' : 'false');
  }
  if (menu) {
    menu.classList.toggle('is-open', langMenuOpen);
    if (langMenuOpen) menu.removeAttribute('hidden');
    else menu.setAttribute('hidden', '');
  }
}

function getLangMenuItems(): HTMLButtonElement[] {
  const menu = document.getElementById('lang-menu');
  if (!menu) return [];
  return Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-lang-choice]'));
}

function focusLangOption(targetIdx?: number) {
  const items = getLangMenuItems();
  if (items.length === 0) return;
  let idx = typeof targetIdx === 'number' ? targetIdx : items.findIndex((el) => el.getAttribute('aria-selected') === 'true');
  if (idx < 0 || idx >= items.length) idx = 0;
  items.forEach((el, i) => {
    el.tabIndex = i === idx ? 0 : -1;
  });
  items[idx].focus({ preventScroll: false });
}

function closeLangMenuIfOpen(restoreFocus = false) {
  if (!langMenuOpen) return;
  langMenuOpen = false;
  syncLangMenuDom();
  if (restoreFocus) {
    document.getElementById('btn-lang-picker')?.focus({ preventScroll: true });
  }
  flushPendingRender();
}

function initInteractionGuards() {
  if (interactionGuardsInstalled) return;
  interactionGuardsInstalled = true;

  document.addEventListener(
    'pointerdown',
    (ev) => {
      isPointerDown = true;
      if (langMenuOpen) {
        const target = ev.target as HTMLElement | null;
        if (!target || !target.closest('.lang-picker')) {
          langMenuOpen = false;
          syncLangMenuDom();
        }
      }
    },
    true,
  );
  document.addEventListener(
    'pointerup',
    () => {
      isPointerDown = false;
      setTimeout(() => flushPendingRender(), 0);
    },
    true,
  );
  document.addEventListener(
    'pointercancel',
    () => {
      isPointerDown = false;
      setTimeout(() => flushPendingRender(), 0);
    },
    true,
  );
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && langMenuOpen) {
      ev.preventDefault();
      closeLangMenuIfOpen(true);
    }
  });
  window.addEventListener('blur', () => {
    isPointerDown = false;
    if (langMenuOpen) {
      langMenuOpen = false;
      syncLangMenuDom();
    }
    flushPendingRender();
  });
  document.addEventListener(
    'focusout',
    () => {
      setTimeout(() => flushPendingRender(), 0);
    },
    true,
  );
  document.addEventListener(
    'change',
    () => {
      setTimeout(() => flushPendingRender(), 0);
    },
    true,
  );
  document.addEventListener('selectionchange', () => {
    if (!hasNonEmptySelection()) {
      flushPendingRender();
    }
  });
}

function computeRootFingerprint(data: ContextPayload): string {
  const normalized = {
    ...data,
    updatedAt: '',
    rollingUsage: data.rollingUsage
      ? {
          last5h: {
            ...data.rollingUsage.last5h,
            nextDecayMs: fmtDurShort(data.rollingUsage.last5h.nextDecayMs),
          },
          last7d: {
            ...data.rollingUsage.last7d,
            nextDecayMs: fmtDurShort(data.rollingUsage.last7d.nextDecayMs),
          },
        }
      : null,
    sessionStats: data.sessionStats
      ? {
          ...data.sessionStats,
          durationMs: fmtElap(data.sessionStats.durationMs),
        }
      : undefined,
    squad: data.squad
      ? {
          ...data.squad,
          members: data.squad.members.map((m) => ({
            ...m,
            durationMs: fmtElap(m.durationMs),
            lastUpdatedAt: '',
          })),
        }
      : undefined,
    recentConversations: (data.recentConversations || []).map((c) => ({
      conversationId: c.conversationId,
      title: c.title,
      workspaceName: c.workspaceName,
      lastContext: c.lastContext,
    })),
  };

  const localUiState = {
    squadFilter,
    squadCollapsedByUser,
    usageBreakdownTab,
    cmdPreviewKind,
    followLatest,
    explicitFollowAll,
    unboundAuxPane,
    boundConvId,
    activeLang,
    hostLocale,
    updateBusy,
    updateApplyFailed,
    localUpdateOverride,
  };

  return JSON.stringify([normalized, localUiState]);
}

function buildLangPickerHtml(data: ContextPayload): string {
  const prefLang = isValidPrefLanguage(data.prefs?.language) ? data.prefs.language! : 'auto';
  const isAuto = prefLang === 'auto';
  const curMeta = getLangMeta(activeLang);
  const autoDetectedMeta = getLangMeta(normalizeLocaleToLang(hostLocale || data.prefs?.hostLocale || ''));

  const menuHtml = `
      <div class="lang-menu ${langMenuOpen ? 'is-open' : ''}" id="lang-menu" role="listbox" aria-label="${esc(tr('langPickerTip'))}" ${langMenuOpen ? '' : 'hidden'}>
        <button type="button" class="lang-item ${isAuto ? 'is-selected' : ''}" data-lang-choice="auto" role="option" aria-selected="${isAuto ? 'true' : 'false'}" tabindex="${isAuto ? '0' : '-1'}">
          <span class="lang-item-name">${esc(tr('langAutoLabel'))}</span>
          <span class="lang-item-right">
            ${isAuto ? '<span class="lang-check">✓</span>' : ''}
            <span class="lang-code-pill">${esc(tr('langAutoShort'))} · ${esc(autoDetectedMeta.badge)}</span>
          </span>
        </button>
        <div class="lang-divider"></div>
        ${SUPPORTED_LANGUAGES.map((l) => {
          const sel = !isAuto && prefLang === l.code;
          return `
            <button type="button" class="lang-item ${sel ? 'is-selected' : ''}" data-lang-choice="${esc(l.code)}" role="option" aria-selected="${sel ? 'true' : 'false'}" tabindex="${sel ? '0' : '-1'}">
              <span class="lang-item-name">${esc(l.nativeName)}</span>
              <span class="lang-item-right">
                ${sel ? '<span class="lang-check">✓</span>' : ''}
                <span class="lang-code-pill">${esc(l.badge)}</span>
              </span>
            </button>`;
        }).join('')}
      </div>
    `;

  return `
    <div class="lang-picker">
      <button type="button" class="lang-btn" id="btn-lang-picker" aria-haspopup="listbox" aria-expanded="${langMenuOpen ? 'true' : 'false'}" title="${esc(tr('langPickerTip'))}">
        <span>${esc(curMeta.badge)}</span>
        <span class="lang-caret">▾</span>
      </button>
      ${menuHtml}
    </div>
  `;
}

function buildQuickReportText(data: ContextPayload): string {
  const ex = data.exact;
  const modelWinText =
    data.model.contextWindow > 0 ? tr('reportWindow', { max: fmtTok(data.model.contextWindow) }) : '';
  const lines = [
    `Context Monitor — ${data.workspaceName} (${data.conversationId || tr('reportNoChat')})`,
    `- Model: ${data.model.displayName}${modelWinText}`,
  ];
  if (data.hasData) {
    lines.push(
      tr('reportCtx', {
        cur: fmtExact(ex.currentContextTokens),
        limit: fmtExact(ex.effectiveLimit),
        pct: fmtPct(ex.usedPercent),
        modPct: fmtPct(ex.modelUsedPercent),
      }),
      tr('reportCache', {
        hit: fmtPct(ex.cacheHitRate),
        cache: fmtTok(ex.lastCacheReadTokens),
        in: fmtTok(ex.lastInputTokens),
        out: fmtTok(ex.cumulativeOutputTokens),
      }),
    );
  } else {
    lines.push(tr('reportNoTurns'));
  }
  if (data.forecast && data.forecast.sampleSteps >= 2 && data.forecast.avgDeltaPerStep > 0) {
    lines.push(
      tr('reportForecast', {
        rate: fmtTok(data.forecast.avgDeltaPerStep),
        toTarget: data.forecast.stepsToTarget ?? '?',
        toModel: data.forecast.stepsToModelLimit ?? '?',
      }),
    );
  }
  if (data.topSteps && data.topSteps.length > 0) {
    const t0 = data.topSteps[0];
    lines.push(
      tr('reportTopStep', {
        step: t0.causeStepIndex,
        label: t0.label,
        delta: fmtTok(t0.deltaTokens),
      }),
    );
  }
  if (data.squad && data.squad.mode !== 'none') {
    const sq = data.squad;
    const kind =
      sq.mode === 'swarm' ? 'Swarm' : sq.mode === 'mixed' ? 'Swarm & Subagent' : 'Subagent';
    lines.push(
      tr('reportSquad', {
        kind,
        total: sq.totalCount,
        active: sq.activeCount,
        done: sq.doneCount,
        wait: sq.waitingCount,
        killed: sq.killedCount,
        tok: fmtTok(sq.totalActiveTokens),
      }),
    );
    for (const m of sq.members.slice(0, 8)) {
      const memberMetric =
        m.currentContextTokens > 0 && m.contextWindow > 0
          ? tr('sqCtxMetric', {
              cur: fmtTok(m.currentContextTokens),
              max: fmtTok(m.contextWindow),
              pct: fmtPct(m.contextPercent),
            })
          : m.activeTokens > 0
            ? tr('sqActiveMetric', { val: fmtTok(m.activeTokens) })
            : tr('sqNoTokens');
      lines.push(
        tr('reportSquadMember', {
          status: m.statusLabel,
          role: m.role,
          model: m.model,
          steps: m.steps,
          metric: memberMetric,
        }),
      );
    }
  }
  if (data.rollingUsage) {
    lines.push(
      tr('reportRolling', {
        h5: fmtTok(data.rollingUsage.last5h.activeTokens),
        d7: fmtTok(data.rollingUsage.last7d.activeTokens),
      }),
    );
  }
  return lines.join('\n');
}

function resolveEffectiveUpdateInfo(data: ContextPayload): UpdateInfo | null {
  if (localUpdateOverride) return localUpdateOverride;
  return data.updateInfo || null;
}

function buildUpdateBannerHtml(data: ContextPayload): string {
  const upd = resolveEffectiveUpdateInfo(data);
  if (!upd) return '';

  if (upd.justUpdatedTo) {
    const doneHint = vscodeApi ? tr('updateBannerDoneIdeHint') : tr('updateBannerDoneHint');
    return `
      <div class="update-banner done" id="update-banner" role="status">
        <div class="update-banner-head">
          <span class="update-banner-title">✅ ${esc(tr('updateBannerDoneTitle', { version: upd.justUpdatedTo }))}</span>
        </div>
        <div class="update-banner-note">${esc(doneHint)}</div>
      </div>
    `;
  }

  if (!upd.updateAvailable || upd.dismissed || !upd.latestVersion) return '';

  const isApplying = updateBusy === 'applying';
  const showApplyBtn = upd.canSelfUpdate;
  const showCopyBtn = !upd.canSelfUpdate || updateApplyFailed;

  return `
    <div class="update-banner" id="update-banner" role="status">
      <div class="update-banner-head">
        <span class="update-banner-title">✨ ${esc(tr('updateBannerTitle', { latest: upd.latestVersion }))}</span>
        <span class="update-banner-ver">${esc(tr('updateBannerCurrent', { current: upd.currentVersion }))}</span>
      </div>
      ${upd.note ? `<div class="update-banner-note">${esc(upd.note)}</div>` : ''}
      <div class="update-banner-actions">
        ${
          showApplyBtn
            ? `<button type="button" class="btn-update-primary" id="btn-update-now" ${isApplying ? 'disabled' : ''}>${esc(isApplying ? tr('updateBtnUpdating') : tr('updateBtnNow'))}</button>`
            : ''
        }
        ${
          showCopyBtn
            ? `<button type="button" class="btn-ghost" id="btn-update-copy-cmd" title="${esc(upd.fallbackCommand)}">${esc(tr('updateBtnCopyCmd'))}</button>`
            : ''
        }
        <button type="button" class="btn-ghost" id="btn-update-notes">${esc(tr('updateBtnNotes'))}</button>
        <button type="button" class="btn-ghost" id="btn-update-dismiss" ${isApplying ? 'disabled' : ''}>${esc(tr('updateBtnDismiss'))}</button>
      </div>
    </div>
  `;
}

function buildStatusBannerHtml(data: ContextPayload): string {
  const g = data.guard;
  const limit = data.prefs.targetLimit;
  if (!limit || !data.hasData) return '';

  if (g.activePause?.pausedAt) {
    return `<div class="status-banner danger">${tr('bannerPaused', {
      limit: esc(fmtTok(limit)),
      time: esc(fmtClk(g.activePause.pausedAtIso || '')),
      tokens: esc(fmtTok(g.activePause.pausedTokens || 0)),
    })}</div>`;
  }

  if (g.activePause?.softGuidedAt && data.prefs.thresholdAction === 'auto_compact') {
    return `<div class="status-banner warn">${tr('bannerSoftGuided', {
      time: esc(fmtClk(g.activePause.softGuidedAtIso || '')),
      tokens: esc(fmtTok(g.activePause.softGuidedTokens || 0)),
      limit: esc(fmtTok(limit)),
    })}</div>`;
  }

  if (g.thresholdExceeded) {
    if (data.prefs.thresholdAction === 'auto_compact') {
      return `<div class="status-banner warn">${tr('bannerExceededSoft', {
        limit: esc(fmtTok(limit)),
        cur: esc(fmtTok(data.exact.currentContextTokens)),
      })}</div>`;
    }
    if (data.prefs.thresholdAction === 'pause_at_limit') {
      return `<div class="status-banner warn">${tr('bannerExceededPause', {
        limit: esc(fmtTok(limit)),
        cur: esc(fmtTok(data.exact.currentContextTokens)),
      })}</div>`;
    }
    return `<div class="status-banner warn">${tr('bannerExceededWarn', {
      limit: esc(fmtTok(limit)),
      cur: esc(fmtTok(data.exact.currentContextTokens)),
    })}</div>`;
  }

  return '';
}

const ICO_LOCK =
  '<svg class="inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const ICO_GAUGE =
  '<svg class="inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9 2h6"/></svg>';
const ICO_LAYERS =
  '<svg class="inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 12 10 5 10-5"/><path d="m2 17 10 5 10-5"/></svg>';
const ICO_SQUAD =
  '<svg class="inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9.5" r="2.5"/><path d="M17.5 14.5a4.5 4.5 0 0 1 4 4.5"/></svg>';
const ICO_CHAT =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
const ICO_ALERT =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';

function stripLeadingEmoji(s: string): string {
  return s.replace(/^(?:🔒|⏱️?|⚡|🤖|🐝)\s*/u, '');
}

function buildOrchestratorHtml(data: ContextPayload): string {
  const orch = data.orchestrator;
  if (!orch || !orch.active) return '';
  const orchTitleClean = stripLeadingEmoji(tr('orchTitle'));

  if (orch.mode === 'composite' || !orch.executor) {
    const subLabel =
      orch.subagentCalls && orch.subagentCalls > 0
        ? tr('orchSubTasks', { n: orch.subagentCalls })
        : tr('orchCompositeSub');
    return `
      <div class="orch-card" title="${esc(tr('orchCompositeTitle'))}">
        <div class="orch-head">
          <span class="orch-head-left">${ICO_LAYERS}<span>${esc(orchTitleClean)}</span></span>
          <span class="orch-head-sub">${esc(tr('orchTurnsCap', { turns: orch.plannerSteps, limit: fmtTok(orch.sharedContextWindow) }))}</span>
        </div>
        <div class="orch-row is-active">
          <span class="orch-role"><span class="orch-dot on"></span>${esc(tr('orchRoleCoord'))}</span>
          <span class="orch-model" title="${esc(orch.planner.id)}">${esc(orch.planner.shortName || orch.planner.displayName)}</span>
          <span class="orch-steps">${esc(tr('turnsShort', { n: orch.plannerSteps }))}</span>
        </div>
        <div class="orch-row" title="${esc(tr('modelIdTip', { id: orch.planner.id }))}">
          <span class="orch-role"><span class="orch-dot"></span>${esc(tr('orchRoleExec'))}</span>
          <span class="orch-model" style="font-weight:400;color:var(--text-secondary);">${esc(subLabel)}</span>
          <span class="orch-steps">${esc(orch.subagentCalls && orch.subagentCalls > 0 ? tr('orchSubShort', { n: orch.subagentCalls }) : tr('orchAuto'))}</span>
        </div>
      </div>
    `;
  }

  const extraRows = (orch.extraModels || [])
    .map((m) => {
      const isAct = orch.activeModelId === m.id;
      return `
        <div class="orch-row ${isAct ? 'is-active' : ''}">
          <span class="orch-role"><span class="orch-dot ${isAct ? 'on' : ''}"></span>${esc(tr('orchRoleAux'))}</span>
          <span class="orch-model" title="${esc(m.id)} (${esc(tr('modelWindowTip', { limit: fmtTok(m.contextWindow) }))})">${esc(m.displayName)}</span>
          <span class="orch-steps">${esc(tr('turnsShort', { n: m.steps }))}</span>
        </div>`;
    })
    .join('');

  return `
    <div class="orch-card" title="${esc(tr('orchMultiTitle'))}">
      <div class="orch-head">
        <span class="orch-head-left">${ICO_LAYERS}<span>${esc(orchTitleClean)}</span></span>
        <span class="orch-head-sub">${esc(tr('orchHandoffsCap', { handoffs: orch.handoffs, limit: fmtTok(orch.sharedContextWindow) }))}</span>
      </div>
      <div class="orch-row ${orch.activeRole === 'planner' ? 'is-active' : ''}">
        <span class="orch-role"><span class="orch-dot ${orch.activeRole === 'planner' ? 'on' : ''}"></span>${esc(tr('orchRolePlanner'))}</span>
        <span class="orch-model" title="${esc(orch.planner.id)} (${esc(tr('modelWindowTip', { limit: fmtTok(orch.planner.contextWindow) }))})">${esc(orch.planner.displayName)}</span>
        <span class="orch-steps">${esc(tr('turnsShort', { n: orch.plannerSteps }))}</span>
      </div>
      <div class="orch-row ${orch.activeRole === 'executor' ? 'is-active' : ''}">
        <span class="orch-role"><span class="orch-dot ${orch.activeRole === 'executor' ? 'on' : ''}"></span>${esc(tr('orchRoleExecutor'))}</span>
        <span class="orch-model" title="${esc(orch.executor.id)} (${esc(tr('modelWindowTip', { limit: fmtTok(orch.executor.contextWindow) }))})">${esc(orch.executor.displayName)}</span>
        <span class="orch-steps">${esc(tr('turnsShort', { n: orch.executorSteps }))}</span>
      </div>
      ${extraRows}
    </div>
  `;
}

function renderMiniSliceRows(slices: UsageSlice[] | undefined, fillClass = ''): string {
  if (!slices || slices.length === 0) {
    return `<div class="acc-item" style="opacity:.75">${esc(tr('usageNoData'))}</div>`;
  }
  return slices
    .map((s) => {
      const w = clampPct(s.percent, 2, 100);
      const tip = tr('sliceTip', {
        name: s.name,
        active: fmtExact(s.activeTokens),
        pct: fmtPct(s.percent),
        in: fmtExact(s.inputTokens),
        out: fmtExact(s.outputTokens),
        cache: fmtExact(s.cacheReadTokens),
        turns: s.turns,
      });
      return `
        <div class="mini-bar-row" title="${esc(tip)}">
          <div class="mini-bar-meta">
            <div class="mini-bar-label">${esc(s.name)}</div>
            <div class="mini-bar-track"><div class="mini-bar-fill ${fillClass}" style="width:${w}%"></div></div>
          </div>
          <span class="mini-bar-val">${esc(fmtTok(s.activeTokens))}</span>
          <span class="mini-bar-pct">${esc(fmtPct(s.percent))}</span>
        </div>`;
    })
    .join('');
}

function buildRollingUsageHtml(data: ContextPayload): string {
  const ru = data.rollingUsage;
  if (!ru) return '';
  const h5 = ru.last5h;
  const d7 = ru.last7d;

  const decay5h = h5.nextDecayMs > 0 ? tr('usageDecay', { time: fmtDurShort(h5.nextDecayMs) }) : '';
  const decay7d = d7.nextDecayMs > 0 ? tr('usageDecay', { time: fmtDurShort(d7.nextDecayMs) }) : '';

  const tip5h = `${tr('usageTipHeader5h')}\n${tr('usageTipLines', {
    in: fmtExact(h5.inputTokens),
    out: fmtExact(h5.outputTokens),
    cache: fmtExact(h5.cacheReadTokens),
    total: fmtExact(h5.totalProcessedTokens),
    turns: h5.turns,
    convs: h5.conversations,
  })}`;
  const tip7d = `${tr('usageTipHeader7d')}\n${tr('usageTipLines', {
    in: fmtExact(d7.inputTokens),
    out: fmtExact(d7.outputTokens),
    cache: fmtExact(d7.cacheReadTokens),
    total: fmtExact(d7.totalProcessedTokens),
    turns: d7.turns,
    convs: d7.conversations,
  })}`;

  const activeBucket = usageBreakdownTab === '5h' ? h5 : d7;
  const hasBreakdown =
    (d7.byProject && d7.byProject.length > 0) || (h5.byProject && h5.byProject.length > 0);
  const breakdownAccHtml = hasBreakdown
    ? `
      <details class="acc usage-acc" data-acc="usage-breakdown" ${openAccordions.has('usage-breakdown') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('usageBreakdownTitle'))}</span></span>
          <span class="acc-count">${esc(usageBreakdownTab === '5h' ? tr('usage5hPill') : tr('usage7dPill'))}</span>
        </summary>
        <div style="padding: 4px 2px 2px;">
          <div class="usage-tabs">
            <button type="button" class="tab-btn ${usageBreakdownTab === '7d' ? 'active' : ''}" data-usage-tab="7d">${esc(tr('usage7dPill'))}</button>
            <button type="button" class="tab-btn ${usageBreakdownTab === '5h' ? 'active' : ''}" data-usage-tab="5h">${esc(tr('usage5hPill'))}</button>
          </div>
          <div class="mini-subhead">${esc(tr('usageByProject'))}</div>
          ${renderMiniSliceRows(activeBucket.byProject, '')}
          <div class="mini-subhead">${esc(tr('usageByModel'))}</div>
          ${renderMiniSliceRows(activeBucket.byModel, 'model')}
        </div>
      </details>
    `
    : '';

  return `
    <div class="usage-card">
      <div class="usage-card-head">
        <span>${esc(tr('usageTitle'))}</span>
        <span class="usage-card-sub">${esc(tr('usageSub'))}</span>
      </div>
      <div class="usage-row" title="${esc(tip7d)}">
        <div class="usage-row-top">
          <div class="usage-title">${esc(tr('usage7dTitle'))}</div>
          <div class="usage-right">
            <span class="usage-val">${esc(fmtTok(d7.activeTokens))}</span>
            <span class="window-pill week" title="${esc(tr('usage7dPillTip'))}">${esc(tr('usage7dPill'))}</span>
          </div>
        </div>
        <div class="usage-meta">${esc(tr('usageMeta7d', { in: fmtTok(d7.inputTokens), out: fmtTok(d7.outputTokens), cache: fmtTok(d7.cacheReadTokens), convs: d7.conversations, decay: decay7d }))}</div>
      </div>
      <div class="usage-row" title="${esc(tip5h)}">
        <div class="usage-row-top">
          <div class="usage-title">${esc(tr('usage5hTitle'))}</div>
          <div class="usage-right">
            <span class="usage-val">${esc(fmtTok(h5.activeTokens))}</span>
            <span class="window-pill hour" title="${esc(tr('usage5hPillTip'))}">${esc(tr('usage5hPill'))}</span>
          </div>
        </div>
        <div class="usage-meta">${esc(tr('usageMeta5h', { in: fmtTok(h5.inputTokens), out: fmtTok(h5.outputTokens), cache: fmtTok(h5.cacheReadTokens), turns: h5.turns, decay: decay5h }))}</div>
      </div>
      ${breakdownAccHtml}
      <div class="usage-foot">${esc(tr('usageFooter'))}</div>
    </div>
  `;
}

function buildForecastHtml(data: ContextPayload): string {
  const f = data.forecast;
  const ex = data.exact;
  if (!data.hasData || !f || f.sampleSteps < 2 || f.avgDeltaPerStep <= 0) return '';

  const hasCustomTarget = Boolean(
    data.prefs.targetLimit && data.prefs.targetLimit < data.model.contextWindow,
  );
  let rightText = '';
  let warn = false;

  if (ex.overLimit) {
    warn = true;
    rightText =
      f.stepsToModelLimit !== null && f.stepsToModelLimit > 0
        ? tr('forecastOverMore', { n: f.stepsToModelLimit, max: fmtTok(data.model.contextWindow) })
        : tr('forecastOverSoon', { max: fmtTok(data.model.contextWindow) });
  } else if (hasCustomTarget && f.stepsToTarget !== null) {
    warn = f.stepsToTarget <= 5;
    rightText =
      tr('forecastToTarget', { n: f.stepsToTarget, limit: fmtTok(ex.effectiveLimit) }) +
      (f.stepsToModelLimit !== null ? tr('forecastToCompactSuffix', { n: f.stepsToModelLimit }) : '');
  } else if (f.stepsToModelLimit !== null) {
    warn = f.stepsToModelLimit <= 5;
    rightText = tr('forecastToModel', { n: f.stepsToModelLimit, max: fmtTok(data.model.contextWindow) });
  }

  const rateText = stripLeadingEmoji(tr('forecastRate', { rate: fmtTok(f.avgDeltaPerStep) }));
  return `
    <div class="forecast-strip ${warn ? 'warn' : ''}" title="${esc(tr('forecastTip', { n: f.sampleSteps, rate: fmtExact(f.avgDeltaPerStep) }))}">
      <span class="forecast-left">${ICO_GAUGE}<span>${esc(rateText)}</span></span>
      <span>${esc(rightText)}</span>
    </div>
  `;
}

function buildSquadHtml(data: ContextPayload): string {
  const sq = data.squad;
  if (!sq || sq.mode === 'none') return '';

  const isSwarm = sq.mode === 'swarm' || sq.mode === 'mixed';
  const titleText =
    sq.mode === 'swarm'
      ? `Swarm${sq.swarmTitle ? ` · ${sq.swarmTitle}` : ''}`
      : sq.mode === 'mixed'
        ? `Swarm & Subagents${sq.swarmTitle ? ` · ${sq.swarmTitle}` : ''}`
        : stripLeadingEmoji(tr('squadSubagentTitle'));

  const pills = [
    sq.activeCount > 0 ? `<span class="sq-pill working">${esc(tr('sqPillWorking', { n: sq.activeCount }))}</span>` : '',
    sq.waitingCount > 0 ? `<span class="sq-pill waiting">${esc(tr('sqPillWaiting', { n: sq.waitingCount }))}</span>` : '',
    sq.doneCount > 0 ? `<span class="sq-pill done">${esc(tr('sqPillDone', { n: sq.doneCount }))}</span>` : '',
    sq.killedCount > 0 ? `<span class="sq-pill killed">${esc(tr('sqPillKilled', { n: sq.killedCount }))}</span>` : '',
  ]
    .filter(Boolean)
    .join('');

  if (sq.totalCount === 0) {
    return `
      <div class="squad-section is-swarm">
        <div class="squad-static-head">
          <span class="squad-title">${ICO_SQUAD}<span>${esc(titleText)}</span></span>
          <span class="sq-pill working">${esc(tr('squadActivePill'))}</span>
        </div>
        <div class="squad-totals" style="margin-bottom:0;">${esc(tr('squadSwarmEmpty'))}</div>
      </div>
    `;
  }

  const showFilterBar = sq.totalCount > 3;
  const availableFilters = new Set<'all' | 'working' | 'done' | 'killed'>(['all']);
  if (showFilterBar) {
    availableFilters.add('working');
    availableFilters.add('done');
    if (sq.killedCount > 0) availableFilters.add('killed');
  }
  const effectiveFilter = availableFilters.has(squadFilter) ? squadFilter : 'all';
  if (effectiveFilter !== squadFilter) {
    squadFilter = 'all';
  }

  const filteredMembers = sq.members.filter((m) => {
    const st = safeSquadStatus(m.status);
    if (effectiveFilter === 'working') return st === 'working';
    if (effectiveFilter === 'done') return st === 'done' || st === 'waiting';
    if (effectiveFilter === 'killed') return st === 'killed';
    return true;
  });

  const filterBarHtml = showFilterBar
    ? `
      <div class="usage-tabs" style="margin-bottom:7px;">
        <button type="button" class="tab-btn ${effectiveFilter === 'all' ? 'active' : ''}" data-squad-filter="all">${esc(tr('sqFilterAll', { n: sq.totalCount }))}</button>
        <button type="button" class="tab-btn ${effectiveFilter === 'working' ? 'active' : ''}" data-squad-filter="working">${esc(tr('sqFilterWorking', { n: sq.activeCount }))}</button>
        <button type="button" class="tab-btn ${effectiveFilter === 'done' ? 'active' : ''}" data-squad-filter="done">${esc(tr('sqFilterDone', { n: sq.doneCount + sq.waitingCount }))}</button>
        ${sq.killedCount > 0 ? `<button type="button" class="tab-btn ${effectiveFilter === 'killed' ? 'active' : ''}" data-squad-filter="killed">${esc(tr('sqFilterKilled', { n: sq.killedCount }))}</button>` : ''}
      </div>
    `
    : '';

  const membersHtml = filteredMembers.length
    ? filteredMembers
        .map((m) => {
          const st = safeSquadStatus(m.status);
          const ctxPct = clampPct(m.contextPercent, 0, 100);
          const ctxClass = ctxPct >= 90 ? 'danger' : ctxPct >= 75 ? 'warn' : '';
          const wsBadge =
            m.workspaceMode && m.workspaceMode !== 'inherit'
              ? `<span class="badge">${esc(fmtWorkspaceMode(m.workspaceMode))}</span>`
              : '';
          const kindBadge =
            sq.mode === 'mixed'
              ? `<span class="badge">${m.kind === 'swarm' ? 'Swarm' : 'Sub'}</span>`
              : '';
          const elapsedStr = m.durationMs > 0 ? ` · ${fmtElap(m.durationMs)}` : '';
          const rightMetric =
            m.currentContextTokens > 0 && m.contextWindow > 0
              ? tr('sqCtxMetric', {
                  cur: fmtTok(m.currentContextTokens),
                  max: fmtTok(m.contextWindow),
                  pct: fmtPct(ctxPct),
                })
              : m.activeTokens > 0
                ? tr('sqActiveMetric', { val: fmtTok(m.activeTokens) })
                : tr('sqNoTokens');
          const ctxBar =
            m.currentContextTokens > 0 && m.contextWindow > 0
              ? `<div class="sq-ctx-bar"><div class="sq-ctx-fill ${ctxClass}" style="width:${clampPct(ctxPct, 2, 100)}%"></div></div>`
              : '';
          const tip = tr('sqMemberTip', {
            role: m.role,
            type: m.typeName ? ` (${m.typeName})` : '',
            status: m.statusLabel,
            model: m.model,
            taskLine: m.taskSummary ? tr('sqMemberTaskLine', { val: m.taskSummary }) : '',
            actLine: m.currentActivity ? tr('sqMemberActLine', { val: m.currentActivity }) : '',
            in: fmtExact(m.inputTokens),
            out: fmtExact(m.outputTokens),
            cache: fmtExact(m.cacheReadTokens),
            steps: m.steps,
            tools: m.toolCalls,
            id: m.id,
          });

          return `
            <div class="squad-member ${st}" title="${esc(tip)}">
              <div class="sq-top">
                <span class="sq-name-wrap">
                  <span class="sq-dot ${st}"></span>
                  <span class="sq-name">${esc(m.role)}</span>
                  ${kindBadge}${wsBadge}
                </span>
                <span class="sq-pill ${st}">${esc(m.statusLabel)}</span>
              </div>
              ${m.taskSummary ? `<div class="sq-task">${esc(tr('sqRolePrefix'))}${esc(m.taskSummary)}</div>` : ''}
              <div class="sq-activity">${st === 'working' ? '▸ ' : '• '}${esc(m.currentActivity || m.statusLabel)}</div>
              <div class="sq-foot">
                <span>${esc(m.model)} · ${esc(tr('turnsShort', { n: m.steps }))}${esc(elapsedStr)}</span>
                <span>${esc(rightMetric)}</span>
              </div>
              ${ctxBar}
            </div>
          `;
        })
        .join('')
    : `<div class="acc-item" style="opacity:.75;padding:4px 0;">${esc(tr('sqFilterEmpty'))}</div>`;

  const combinedTotal = data.sessionStats?.combinedActiveTokens || 0;
  const combinedTip = tr('sqCombinedTip', {
    ws: data.workspaceName,
    count: sq.totalCount,
    child: fmtExact(sq.totalActiveTokens),
    cache: fmtExact(sq.totalCacheReadTokens),
    team: fmtExact(combinedTotal),
  });

  return `
    <details class="squad-section ${sq.activeCount > 0 ? 'has-working' : ''} ${isSwarm ? 'is-swarm' : ''}" id="squad-details" ${squadCollapsedByUser ? '' : 'open'}>
      <summary class="squad-summary-btn" title="${esc(tr('sqSummaryTip'))}">
        <span class="squad-title"><span class="chev">▸</span>${ICO_SQUAD}<span>${esc(titleText)}</span></span>
        <span class="squad-pills">${pills}</span>
      </summary>
      <div class="squad-totals" title="${esc(combinedTip)}">
        <span>${esc(tr('sqTotalsLeft', { count: sq.totalCount, steps: sq.totalSteps }))}</span>
        <span>${tr('sqTotalsRight', { child: esc(fmtTok(sq.totalActiveTokens)), team: esc(fmtTok(combinedTotal)) })}</span>
      </div>
      ${filterBarHtml}
      <div class="squad-list">${membersHtml}</div>
    </details>
  `;
}

function buildCacheDropHtml(data: ContextPayload): string {
  const ch = data.cacheHealth;
  if (!data.hasData || !ch || !ch.latestDropActive || !ch.lastDrop) return '';
  const d = ch.lastDrop;
  const reasonText = d.reasonCode ? tr(`cacheReason.${d.reasonCode}`) : d.reason;
  return `
    <div class="cache-drop-pill" title="${esc(tr('cacheDropTip', { step: d.stepIndex }))}">
      ${tr('cacheDropTitle', {
        prev: esc(fmtPct(d.prevHitRate)),
        cur: esc(fmtPct(d.curHitRate)),
        spike: esc(fmtTok(d.freshSpikeTokens)),
        reason: esc(reasonText),
      })}
    </div>
  `;
}

function renderErrorState(message: string, retryBoot = false) {
  const root = document.getElementById('root');
  if (!root) return;
  lastRenderFp = '';
  root.innerHTML = `
    <div class="empty-state error-state">
      <div class="empty-icon">${ICO_ALERT}</div>
      <div class="empty-title">${esc(tr('errTitle'))}</div>
      <div class="empty-desc">${esc(message)}</div>
      <button type="button" class="btn-compact primary" id="btn-retry-init">${esc(tr('errRetryBtn'))}</button>
    </div>
  `;
  document.getElementById('btn-retry-init')?.addEventListener('click', () => {
    const r = document.getElementById('root');
    if (r) r.innerHTML = `<div class="empty-state">${esc(tr('loadingRetry'))}</div>`;
    if (retryBoot && !appConnected) {
      startBoot();
    } else {
      void pollOnce({ force: true, userInitiated: true });
    }
  });
}

function render(data: ContextPayload, opts: { force?: boolean; restoreFocusId?: string } = {}) {
  syncActiveLanguageFromData(data);
  maybeSyncHostLocaleToServer(data);

  // Detect conversation switch & reset per-conversation UI filters cleanly
  if (lastRenderedConvId !== null && data.conversationId !== lastRenderedConvId) {
    squadFilter = 'all';
    squadCollapsedByUser = false;
    clearTransientNotice();
  }
  lastRenderedConvId = data.conversationId;

  // Auto-bind Side Panel independently ONLY when conversation identity is authoritative
  // (never falsely lock onto a global fallback guess from "+" entrypoint launches with {}).
  if (bootComplete && hasConversationSurface && !boundConvId && data.conversationId) {
    if (data.bindingSource === 'fallback') {
      followLatest = true;
      unboundAuxPane = true;
    } else if (!followLatest) {
      boundConvId = data.conversationId;
      unboundAuxPane = false;
    }
  }

  // Remember preferred active inline bar mode ('step' vs 'turn') so toggling off/on never downgrades 'step'
  if (data.prefs.inlineBarMode === 'step' || data.prefs.inlineBarMode === 'turn') {
    lastEnabledInlineMode = data.prefs.inlineBarMode;
  }

  // Always keep sticky toast host synced without disturbing #root
  renderToast();

  // Defer background DOM updates while the user is interacting with controls or selecting text
  if (!opts.force && isUserInteracting()) {
    pendingRenderData = data;
    latestData = data;
    const relEl = document.getElementById('rel-time');
    if (relEl) relEl.textContent = fmtRelTime(data.updatedAt);
    return;
  }

  if (opts.force) {
    pendingRenderData = null;
  }

  latestData = data;
  const root = document.getElementById('root');
  if (!root) return;

  // Skip full innerHTML wipe when payload fingerprint + local UI state are unchanged
  const nextFp = computeRootFingerprint(data);
  if (!opts.force && nextFp === lastRenderFp && root.childElementCount > 0) {
    const relEl = document.getElementById('rel-time');
    if (relEl) relEl.textContent = fmtRelTime(data.updatedAt);
    return;
  }
  lastRenderFp = nextFp;

  // Preserve viewport, scrollable squad list positions, and active focus across renders (P2-13)
  const savedScrollY = window.scrollY;
  const prevSquadScrollTop = document.querySelector<HTMLElement>('.squad-list')?.scrollTop ?? 0;
  const prevActiveEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const savedFocusId =
    opts.restoreFocusId ||
    (prevActiveEl && root.contains(prevActiveEl) && prevActiveEl.id ? prevActiveEl.id : '');

  const ex = data.exact;
  const hasData = Boolean(data.hasData);
  const hasConv = Boolean(data.conversationId);
  const disabledAttr = hasConv ? '' : 'disabled';
  const noConvTitle = hasConv ? '' : ` title="${esc(tr('noConvTitle'))}"`;

  const pctClass = ex.usedPercent >= 95 ? 'danger' : ex.usedPercent >= 75 ? 'warn' : '';
  const limitOptions: Array<{ value: string; label: string }> = [
    { value: '', label: tr('limitAuto', { max: fmtTok(data.model.contextWindow) }) },
    { value: '128000', label: fmtTok(128_000) },
    { value: '200000', label: fmtTok(200_000) },
    { value: '300000', label: fmtTok(300_000) },
    { value: '400000', label: fmtTok(400_000) },
    { value: '512000', label: fmtTok(512_000) },
    { value: '1048576', label: activeLang === 'vi' ? '1 Tr' : '1M' },
    { value: '2097152', label: activeLang === 'vi' ? '2 Tr' : '2M' },
  ];
  const currentLimitVal = data.prefs.targetLimit ? String(data.prefs.targetLimit) : '';
  if (currentLimitVal && !limitOptions.some((o) => o.value === currentLimitVal)) {
    limitOptions.push({
      value: currentLimitVal,
      label: tr('limitCustom', { val: fmtTok(data.prefs.targetLimit!) }),
    });
  }

  const actionOptions = [
    { value: 'auto_compact', label: tr('actAutoCompact') },
    { value: 'pause_at_limit', label: tr('actPause') },
    { value: 'warn_only', label: tr('actWarn') },
  ];

  const actionHintMap: Record<string, string> = {
    auto_compact: tr('hintAutoCompact', { limit: esc(fmtTok(ex.effectiveLimit)) }),
    pause_at_limit: tr('hintPause', { limit: esc(fmtTok(ex.effectiveLimit)) }),
    warn_only: tr('hintWarn', { limit: esc(fmtTok(ex.effectiveLimit)) }),
  };

  const scopeHintHtml = hasConv
    ? actionHintMap[data.prefs.thresholdAction] || actionHintMap.auto_compact
    : esc(tr('hintNoConv'));

  const barDenom = Math.max(1, ex.effectiveLimit, ex.currentContextTokens);
  const activeSegs = data.breakdown.filter((b) => b.inBar && b.key !== 'buffer' && b.tokens > 0);
  const remainingRoom = Math.max(0, ex.effectiveLimit - ex.currentContextTokens);
  const bufferSeg = data.breakdown.find((b) => b.key === 'buffer');
  const clampedBufferTok =
    !ex.overLimit && bufferSeg ? Math.min(bufferSeg.tokens, remainingRoom) : 0;

  const localizedBkLabel = (b: BreakdownItem) => {
    const key = `bk.${b.key}`;
    const mapped = tr(key);
    return mapped === key ? b.label : mapped;
  };

  const barSegmentsHtml = [
    ...activeSegs.map((b) => {
      const w = clampPct((b.tokens / barDenom) * 100, 0.4, 100);
      const label = localizedBkLabel(b);
      return `<div class="bar-seg" style="width:${w.toFixed(3)}%;background:${safeColor(b.color)};" title="${esc(label)}: ${esc(fmtExact(b.tokens))} tokens (${esc(fmtPct(b.percent))})"></div>`;
    }),
    ...(clampedBufferTok > 0 && bufferSeg
      ? [
          `<div class="bar-seg is-buffer" style="width:${clampPct((clampedBufferTok / barDenom) * 100, 0.4, 100).toFixed(3)}%;" title="${esc(localizedBkLabel(bufferSeg))}: ${esc(fmtExact(bufferSeg.tokens))} tokens"></div>`,
        ]
      : []),
  ].join('');

  const mainRows = data.breakdown.filter((b) => !['buffer', 'free'].includes(b.key));
  const tailRows = data.breakdown.filter((b) => ['buffer', 'free'].includes(b.key));

  const renderBkRow = (b: BreakdownItem, muted = false) => {
    const label = localizedBkLabel(b);
    const tag = b.exact ? tr('bkTagExact') : tr('bkTagEst');
    const swatchHtml =
      b.key === 'free'
        ? '<span class="swatch swatch-free"></span>'
        : b.key === 'buffer'
          ? '<span class="swatch swatch-buffer"></span>'
          : `<span class="swatch" style="background:${safeColor(b.color)};"></span>`;
    return `
      <div class="bk-row" title="${esc(label)} — ${esc(fmtExact(b.tokens))} tokens (${esc(tag)})">
        ${swatchHtml}
        <span class="bk-name ${muted ? 'muted' : ''}">${esc(label)}</span>
        <span class="bk-tok">${esc(fmtTok(b.tokens))}</span>
        <span class="bk-pct ${muted ? 'muted' : ''}">${esc(fmtPct(b.percent))}</span>
      </div>`;
  };

  const breakdownHtml =
    mainRows.length > 0 || tailRows.length > 0
      ? `
        <div class="breakdown-list">
          ${mainRows.map((b) => renderBkRow(b, false)).join('')}
          ${mainRows.length > 0 && tailRows.length > 0 ? '<div class="divider-thin"></div>' : ''}
          ${tailRows.map((b) => renderBkRow(b, true)).join('')}
        </div>
      `
      : '';

  const mcpItemsHtml = data.env.mcpServers.length
    ? data.env.mcpServers
        .map(
          (m) => `
          <div class="acc-item">
            <span class="acc-item-name" title="${esc(m.name)} (${esc(m.source)})">${esc(m.name)}</span>
            <span class="badge">${esc(m.eager ? tr('mcpEager') : tr('mcpLazy'))}</span>
          </div>`,
        )
        .join('')
    : `<div class="acc-item">${esc(tr('accMcpEmpty'))}</div>`;

  const rulesBudget = data.env.rulesBudget > 0 ? data.env.rulesBudget : 20000;
  const rulesItemsHtml = data.env.rules.length
    ? data.env.rules
        .map(
          (r) => `
          <div class="acc-item" title="${esc(r.path)}">
            <span class="acc-item-name">${esc(r.name)} <span style="opacity:.7">(${esc(r.source)})</span></span>
            <span class="badge">${esc(fmtTok(r.tokens))}${r.truncated ? esc(tr('rulesTruncated')) : ''}</span>
          </div>`,
        )
        .join('')
    : `<div class="acc-item">${esc(tr('accRulesEmpty'))}</div>`;

  const skillsItemsHtml = data.env.skills.length
    ? data.env.skills
        .slice(0, 25)
        .map(
          (s) => `
          <div class="acc-item">
            <span class="acc-item-name">${esc(s.name)}</span>
            <span class="badge">${esc(s.source)}</span>
          </div>`,
        )
        .join('') +
      (data.env.skills.length > 25
        ? `<div class="acc-item" style="opacity:.75">${esc(tr('skillsMore', { n: data.env.skills.length - 25 }))}</div>`
        : '')
    : `<div class="acc-item">${esc(tr('accSkillsEmpty'))}</div>`;

  const agentsItemsHtml = data.env.agents.length
    ? data.env.agents
        .map(
          (a) => `
          <div class="acc-item">
            <span class="acc-item-name">${esc(a.name)}</span>
            <span class="badge">${esc(a.source)}</span>
          </div>`,
        )
        .join('')
    : `<div class="acc-item">${esc(tr('accAgentsEmpty'))}</div>`;

  const topSteps = data.topSteps || [];
  const maxTopDelta = topSteps.length > 0 ? Math.max(1, topSteps[0].deltaTokens) : 1;
  const topStepsHtml = topSteps.length
    ? topSteps
        .map((ts) => {
          const w = clampPct((ts.deltaTokens / maxTopDelta) * 100, 4, 100);
          const isHot = ts.percentOfLimit >= 8;
          const tip = tr('topStepTip', {
            cause: ts.causeStepIndex,
            step: ts.stepIndex,
            delta: fmtExact(ts.deltaTokens),
            pct: fmtPct(ts.percentOfLimit),
            after: fmtExact(ts.contextAfter),
            label: ts.label,
          });
          return `
            <div class="top-step-row" title="${esc(tip)}">
              <div class="top-step-head">
                <span class="top-step-label"><strong>#${Number(ts.causeStepIndex) || 0}</strong> ${esc(ts.label)}</span>
                <span class="badge ${isHot ? 'warn' : 'exact'}">+${esc(fmtTok(ts.deltaTokens))}</span>
              </div>
              <div class="mini-bar-track"><div class="mini-bar-fill ${isHot ? 'hot' : ''}" style="width:${w}%"></div></div>
            </div>`;
        })
        .join('')
    : `<div class="acc-item">${esc(tr('accTopEmpty'))}</div>`;

  const turnHistoryHtml = data.turnHistory.length
    ? data.turnHistory
        .slice(-12)
        .map((tStep) => {
          const w = clampPct(
            (tStep.contextTokens / Math.max(1, data.model.contextWindow)) * 100,
            2,
            100,
          );
          const toolsLabel = tStep.toolNames.length ? ` · ${tStep.toolNames.join(', ')}` : '';
          const modelLabel = tStep.model ? ` · ${tStep.model}` : '';
          const tip = tr('turnTip', {
            step: tStep.stepIndex,
            model: modelLabel,
            ctx: fmtExact(tStep.contextTokens),
            in: fmtExact(tStep.inputTokens),
            cache: fmtExact(tStep.cacheReadTokens),
            out: fmtExact(tStep.outputTokens),
            tools: toolsLabel,
          });
          return `
            <div class="turn-row" title="${esc(tip)}">
              <span>#${Number(tStep.stepIndex) || 0}</span>
              <div class="turn-bar-bg"><div class="turn-bar-fill" style="width:${w}%"></div></div>
              <span style="text-align:right;font-variant-numeric:tabular-nums;">${esc(fmtTok(tStep.contextTokens))}</span>
            </div>`;
        })
        .join('')
    : `<div class="acc-item">${esc(tr('accTurnsEmpty'))}</div>`;

  const cpItemsHtml = data.checkpoints.length
    ? data.checkpoints
        .slice()
        .reverse()
        .map((cp) => {
          const isInferred = Boolean(cp.implicit || cp.kind === 'implicit_drop');
          const tipText = isInferred
            ? tr('cpInferredTip', { step: cp.stepIndex, at: cp.createdAt })
            : tr('cpTip', { step: cp.stepIndex, at: cp.createdAt, sum: fmtTok(cp.summaryTokens) });
          const badgeClass = isInferred ? 'warn' : 'ok';
          const badgeLabel = isInferred ? tr('cpInferredBadge') : 'Checkpoint';
          return `
          <div class="acc-item" title="${esc(tipText)}">
            <span class="acc-item-name">${esc(fmtClk(cp.createdAt))} · ${esc(fmtTok(cp.beforeTokens))} → ${esc(cp.afterTokens ? fmtTok(cp.afterTokens) : '?')}</span>
            <span class="badge ${badgeClass}">${esc(badgeLabel)}</span>
          </div>`;
        })
        .join('')
    : `<div class="acc-item">${esc(tr('accCpEmpty'))}</div>`;

  const guardHist = (data.guard?.history || []).filter(
    (h) => !data.conversationId || h.conversationId === data.conversationId,
  );
  const guardHistHtml = guardHist.length
    ? guardHist
        .map(
          (h) => `
          <div class="acc-item">
            <span class="acc-item-name">${esc(fmtClk(h.at))} · ${esc(fmtTok(h.tokens))}/${esc(fmtTok(h.limit))}</span>
            <span class="badge ${h.action === 'paused_at_limit' ? 'warn' : 'ok'}">${esc(h.action === 'paused_at_limit' ? tr('guardPaused') : tr('guardGuided'))}</span>
          </div>`,
        )
        .join('')
    : `<div class="acc-item">${esc(tr('accGuardEmpty'))}</div>`;

  // Preserve on-demand loaded recentConversations across lightweight background polls
  if (Array.isArray(data.recentConversations) && data.recentConversations.length > 0) {
    cachedRecentConversations = data.recentConversations.slice();
  }
  const convList = [
    ...(data.recentConversations && data.recentConversations.length > 0
      ? data.recentConversations
      : cachedRecentConversations),
  ];
  if (data.conversationId && !convList.some((c) => c.conversationId === data.conversationId)) {
    convList.unshift({
      conversationId: data.conversationId,
      title: data.title,
      workspaceName: data.workspaceName,
      mtimeMs: Date.now(),
      lastContext: ex.currentContextTokens,
    });
  }

  const isGlobalFollow = vscodeApi ? followLatest && explicitFollowAll : followLatest;
  const selectedDropdownVal = isGlobalFollow
    ? FOLLOW_LATEST_SENTINEL
    : boundConvId || data.conversationId || '';
  const ideEmptyOpt =
    vscodeApi && !isGlobalFollow && !selectedDropdownVal
      ? `<option value="" selected disabled>${esc(data.workspaceName ? `${data.workspaceName} — ${tr('pillUnbound')}` : tr('pillUnbound'))}</option>`
      : '';
  const convOptions = [
    ...(ideEmptyOpt ? [ideEmptyOpt] : []),
    ...convList.map((c) => {
      const ws = c.workspaceName ? `[${c.workspaceName}] ` : '';
      const tok = c.lastContext ? ` (${fmtTok(c.lastContext)})` : '';
      const sel = selectedDropdownVal === c.conversationId ? 'selected' : '';
      return `<option value="${esc(c.conversationId)}" ${sel}>${esc(ws + c.title + tok)}</option>`;
    }),
    `<option value="${FOLLOW_LATEST_SENTINEL}" ${isGlobalFollow ? 'selected' : ''}>${esc(tr('followLatestOpt'))}</option>`,
  ].join('');

  const inlineEnabled = data.prefs.inlineBarMode !== 'off';
  const inlineModeSub =
    data.prefs.inlineBarMode === 'step' ? tr('inlineModeStep') : tr('inlineModeTurn');
  const autoOpenEnabled = data.prefs.autoOpenOnNewChat !== false;
  const autoOpenSub = autoOpenEnabled ? tr('autoOpenOn') : tr('autoOpenOff');
  const appOnlyNote = vscodeApi ? tr('appOnlyNote') : '';
  const appOnlyBadgeHtml = appOnlyNote
    ? `<span class="badge" title="${esc(appOnlyNote)}">${esc(appOnlyNote)}</span>`
    : '';
  const inlineBarTipText = appOnlyNote ? `${tr('inlineBarTip')} (${appOnlyNote})` : tr('inlineBarTip');
  const inlineToggleTipText = hasConv
    ? appOnlyNote
      ? `${tr('inlineToggleTip')} (${appOnlyNote})`
      : tr('inlineToggleTip')
    : tr('inlineToggleDisabledTip');
  const autoOpenTipText = appOnlyNote ? `${tr('autoOpenTip')} (${appOnlyNote})` : tr('autoOpenTip');
  const autoOpenToggleTipText = appOnlyNote
    ? `${tr('autoOpenToggleTip')} (${appOnlyNote})`
    : tr('autoOpenToggleTip');
  const explicitCps = data.checkpoints.filter((cp) => !cp.implicit && cp.kind !== 'implicit_drop');
  const lastCp = explicitCps[explicitCps.length - 1];
  const cpBadgeText = lastCp
    ? tr('cpCompacted', {
        n: explicitCps.length,
        before: fmtTok(lastCp.beforeTokens),
        after: lastCp.afterTokens ? fmtTok(lastCp.afterTokens) : '?',
      })
    : tr('cpNone');
  const bannerHtml = buildStatusBannerHtml(data);
  const updateBannerHtml = buildUpdateBannerHtml(data);
  const effectiveUpdate = resolveEffectiveUpdateInfo(data);
  const autoCheckUpdatesEnabled =
    effectiveUpdate !== null
      ? Boolean(effectiveUpdate.autoCheckEnabled)
      : data.prefs?.autoCheckUpdates !== false;
  const orchestratorHtml = buildOrchestratorHtml(data);
  const rollingUsageHtml = buildRollingUsageHtml(data);
  const forecastHtml = buildForecastHtml(data);
  const cacheDropHtml = buildCacheDropHtml(data);
  const squadHtml = buildSquadHtml(data);
  const langPickerHtml = buildLangPickerHtml(data);
  const sessionElapsed = data.sessionStats?.durationMs
    ? ` · ${fmtElap(data.sessionStats.durationMs)}`
    : '';
  const ch = data.cacheHealth;
  const lastDropTipPart = ch?.lastDrop
    ? tr('kpiCacheTipLastDrop', {
        step: ch.lastDrop.stepIndex,
        prev: fmtPct(ch.lastDrop.prevHitRate),
        cur: fmtPct(ch.lastDrop.curHitRate),
        reason: ch.lastDrop.reasonCode ? tr(`cacheReason.${ch.lastDrop.reasonCode}`) : ch.lastDrop.reason,
      })
    : '';
  const cacheCardTip = ch
    ? tr('kpiCacheTipFull', {
        last: fmtExact(ex.lastCacheReadTokens),
        total: fmtExact(ch.totalCacheReadTokens),
        avg: fmtPct(ch.sessionAvgHitRate),
        drops: ch.dropCount,
        lastDrop: lastDropTipPart,
      })
    : tr('kpiCacheTipDefault');
  const modelTooltip = data.orchestrator?.active
    ? data.orchestrator.executor
      ? `Orchestrator\n- Planner: ${data.orchestrator.planner.displayName} (${data.orchestrator.planner.id})\n- Executor: ${data.orchestrator.executor.displayName} (${data.orchestrator.executor.id})\n- ${tr('modelWindowTip', { limit: `${fmtExact(data.model.contextWindow)} tokens` })}`
      : `Orchestrator\n- ${data.orchestrator.displayName}\n- Engine: ${data.orchestrator.planner.id}\n- ${tr('modelWindowTip', { limit: `${fmtExact(data.model.contextWindow)} tokens` })}`
    : `${data.model.displayName} (${data.model.id}) — ${tr('modelWindowTip', { limit: `${fmtExact(data.model.contextWindow)} tokens` })}`;
  const lockPill = isGlobalFollow
    ? `<span class="badge warn" title="${esc(tr('pillGlobalTip'))}">${esc(tr('pillGlobal'))}</span>`
    : hasConv
      ? `<span class="badge ok" title="${esc(tr('pillLockedTip'))}">${ICO_LOCK}<span>${esc(stripLeadingEmoji(tr('pillLocked')))}</span></span>`
      : `<span class="badge" title="${esc(tr('pillUnboundTip'))}">${esc(tr('pillUnbound'))}</span>`;

  const cacheBadgeHtml = hasData
    ? `<span class="badge exact" title="${esc(tr('cacheBadgeTip'))}">Cache ${esc(fmtPct(ex.cacheHitRate))}</span>`
    : '';

  const awaitingCpBadgeHtml = ex.awaitingPostCheckpoint
    ? `<span class="badge warn" title="${esc(tr('cpAwaitingHint'))}">${esc(tr('cpAwaitingBadge'))}</span>`
    : '';

  const contextBodyHtml = hasData
    ? `
      <div class="ctx-head">
        <span class="ctx-pct ${pctClass}">${esc(ex.overLimit ? tr('ctxOverLimit') : tr('ctxUsed'))} ${esc(fmtPct(ex.usedPercent))}</span>
        <span class="ctx-ratio" title="${esc(tr('ctxExactTip', { cur: fmtExact(ex.currentContextTokens), limit: fmtExact(ex.effectiveLimit) }))}">${esc(fmtTok(ex.currentContextTokens))} / ${esc(fmtTok(ex.effectiveLimit))}</span>
      </div>
      ${awaitingCpBadgeHtml ? `<div style="margin-bottom:6px;">${awaitingCpBadgeHtml}</div>` : ''}

      <div class="ctx-subhead">
        <span>${esc(tr('ctxModelWindow', { cur: fmtTok(ex.currentContextTokens), max: fmtTok(data.model.contextWindow), pct: fmtPct(ex.modelUsedPercent) }))}</span>
        <span>${esc(cpBadgeText)}</span>
      </div>

      <div class="bar-track" title="${esc(tr('ctxTotalTip', { cur: fmtExact(ex.currentContextTokens) }))}">
        ${barSegmentsHtml}
      </div>

      ${forecastHtml}
    `
    : `
      <div class="empty-card">
        <div class="empty-icon">${ICO_CHAT}</div>
        <div class="empty-title">${esc(tr('emptyTitle'))}</div>
        <div class="empty-desc">${esc(tr('emptyDesc'))}</div>
      </div>
    `;

  const cacheAvgLabel =
    ch && ch.totalCacheReadTokens > 0
      ? tr('kpiCacheAvg', { pct: fmtPct(ch.sessionAvgHitRate) }).replace(/^\s*·\s*/, '')
      : '';
  const cacheSubHtml = cacheAvgLabel
    ? `<div class="kpi-sub kpi-sub-cache"><span class="kpi-sub-item">${esc(fmtPct(ex.cacheHitRate))}</span> <span class="kpi-sub-item">${esc(cacheAvgLabel)}</span></div>`
    : `<div class="kpi-sub">${esc(fmtPct(ex.cacheHitRate))}${esc(tr('kpiCacheHitSuffix'))}</div>`;

  const kpiAndBreakdownHtml = hasData
    ? `
      ${cacheDropHtml}

      <div class="kpi-grid">
        <div class="kpi-card" title="${esc(tr('kpiNewInputTip'))}">
          <div class="kpi-label">${esc(tr('kpiNewInput'))}</div>
          <div class="kpi-val">${esc(fmtTok(ex.lastInputTokens))}</div>
          <div class="kpi-sub">${esc(fmtExact(ex.lastInputTokens))}</div>
        </div>
        <div class="kpi-card" title="${esc(cacheCardTip)}">
          <div class="kpi-label">${esc(tr('kpiCacheRead'))}</div>
          <div class="kpi-val">${esc(fmtTok(ex.lastCacheReadTokens))}</div>
          ${cacheSubHtml}
        </div>
        <div class="kpi-card" title="${esc(tr('kpiOutputTip'))}">
          <div class="kpi-label">${esc(tr('kpiOutput'))}</div>
          <div class="kpi-val">${esc(fmtTok(ex.cumulativeOutputTokens))}</div>
          <div class="kpi-sub">${esc(tr('kpiOutputLast', { val: fmtTok(ex.lastOutputTokens) }))}</div>
        </div>
      </div>

      ${breakdownHtml}
    `
    : '';

  const scopeBadgeText = !hasConv
    ? tr('scopeUnbound')
    : data.prefs.isCustomForConversation
      ? tr('scopeCustom')
      : tr('scopeDefault');

  const cmdPreviewVal = getCompactPreviewCmd();

  root.innerHTML = `
    <div class="section">
      <div class="section-header">
        <div class="header-left">
          ${BRAND_LOGO_HTML}
          <span class="section-title">${esc(tr('envTitle'))}</span>
        </div>
        <div class="header-badges">
          ${lockPill}
          <span class="live-pill"><span class="live-dot"></span>${esc(tr('live'))}</span>
          ${langPickerHtml}
        </div>
      </div>

      ${updateBannerHtml}

      <div class="env-row">
        <div class="env-left">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/></svg>
          <span class="env-label">${esc(tr('thisComputer'))}${data.hostName ? ` <span class="env-sub">· ${esc(data.hostName)}</span>` : ''}</span>
        </div>
        <div class="env-right">
          <button type="button" class="btn-ghost" id="btn-copy-report" title="${esc(tr('copyReportTip'))}">${esc(tr('copyReport'))}</button>
          <button type="button" class="btn-ghost" id="btn-refresh" title="${esc(tr('refreshTip'))}">${esc(tr('refresh'))}</button>
        </div>
      </div>

      <div class="env-row" title="${esc((data.workspacePaths || []).join(', '))}">
        <div class="env-left">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>
          <span class="env-label">${esc(data.workspaceName)} ${data.workspaceParent ? `<span class="env-sub">· ${esc(data.workspaceParent)}</span>` : ''}</span>
        </div>
      </div>

      <div class="env-row" title="${esc(modelTooltip)}">
        <div class="env-left">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
          <span class="env-label">${esc(data.model.displayName)}</span>
        </div>
        <div class="env-right">
          ${cacheBadgeHtml}
        </div>
      </div>

      ${orchestratorHtml}

      ${rollingUsageHtml}

      <div class="env-row">
        <div class="env-left">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <span class="env-label" title="${esc(inlineBarTipText)}">${esc(tr('inlineBarLabel'))} <span class="env-sub">${esc(inlineModeSub)}</span></span>
        </div>
        <div class="env-right">
          ${appOnlyBadgeHtml}
          <label class="switch" title="${esc(inlineToggleTipText)}">
            <input type="checkbox" id="toggle-inline" ${inlineEnabled ? 'checked' : ''} ${disabledAttr} />
            <span class="slider"></span>
          </label>
        </div>
      </div>

      <div class="env-row">
        <div class="env-left">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>
          <span class="env-label" title="${esc(autoOpenTipText)}">${esc(tr('autoOpenLabel'))} <span class="env-sub">${esc(autoOpenSub)}</span></span>
        </div>
        <div class="env-right">
          ${appOnlyBadgeHtml}
          <label class="switch" title="${esc(autoOpenToggleTipText)}">
            <input type="checkbox" id="toggle-auto-open" ${autoOpenEnabled ? 'checked' : ''} />
            <span class="slider"></span>
          </label>
        </div>
      </div>

      <div class="env-row">
        <div class="env-left">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
          <span class="env-label" title="${esc(tr('updateAutoCheckTip'))}">${esc(tr('updateAutoCheckLabel'))} <span class="env-sub">${esc(tr('updateAutoCheckSub'))}</span></span>
        </div>
        <div class="env-right">
          <button type="button" class="btn-ghost" id="btn-check-update" ${updateBusy ? 'disabled' : ''} title="${esc(tr('updateCheckNowTip'))}">${esc(updateBusy === 'checking' ? '...' : tr('updateCheckNowBtn'))}</button>
          <label class="switch" title="${esc(tr('updateAutoCheckTip'))}">
            <input type="checkbox" id="toggle-auto-update" ${autoCheckUpdatesEnabled ? 'checked' : ''} />
            <span class="slider"></span>
          </label>
        </div>
      </div>

      <select id="select-conv" class="select-native select-full" aria-label="${esc(tr('selectConvAria'))}" title="${esc(tr('selectConvTip'))}">
        ${convOptions}
      </select>
      ${
        unboundAuxPane && hasConversationSurface && isGlobalFollow
          ? `<p class="hint-text" id="unbound-aux-hint">${esc(tr('unboundAuxHint'))}</p>`
          : ''
      }
    </div>

    ${squadHtml}

    <div class="section">
      <div class="section-header">
        <span class="section-title">${esc(tr('ctxSectionTitle'))}</span>
        ${hasData ? `<span class="env-sub">${esc(tr('ctxStatsLine', { prompts: ex.userTurns, turns: ex.plannerTurns, tools: ex.toolCalls, elapsed: sessionElapsed }))}</span>` : `<span class="env-sub">${esc(tr('ctxWaitingFirst'))}</span>`}
      </div>

      ${bannerHtml}

      ${contextBodyHtml}

      <div class="compact-row">
        <span class="compact-label">${esc(tr('limitLabel'))}</span>
        <select id="select-limit" class="select-native" aria-label="${esc(tr('limitAria'))}" ${disabledAttr}${noConvTitle}>
          ${limitOptions.map((o) => `<option value="${esc(o.value)}" ${o.value === currentLimitVal ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>
      </div>

      <div class="compact-row">
        <span class="compact-label">${esc(tr('actionLabel'))}</span>
        <select id="select-action" class="select-native" aria-label="${esc(tr('actionAria'))}" ${disabledAttr}${noConvTitle}>
          ${actionOptions.map((o) => `<option value="${esc(o.value)}" ${o.value === data.prefs.thresholdAction ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>
      </div>

      <div class="scope-row">
        <span class="scope-status">${esc(scopeBadgeText)}</span>
        <button type="button" class="btn-link" id="btn-save-default" ${disabledAttr} title="${esc(hasConv ? tr('btnSaveDefaultTip') : tr('btnSaveDefaultDisabledTip'))}">${esc(tr('btnSaveDefault'))}</button>
      </div>

      <p class="hint-text">${scopeHintHtml}</p>

      ${kpiAndBreakdownHtml}

      <div class="btn-row">
        <button type="button" class="btn-compact primary" id="btn-copy-continue" title="${esc(tr('btnCopyContinueTip'))}">${esc(tr('btnCopyContinue'))}</button>
        <button type="button" class="btn-compact" id="btn-copy-stop" title="${esc(tr('btnCopyStopTip'))}">${esc(tr('btnCopyStop'))}</button>
      </div>
      <input type="text" readonly class="cmd-copy-box" id="cmd-copy-box" value="${esc(cmdPreviewVal)}" aria-label="${esc(tr('cmdBoxAria'))}" title="${esc(tr('cmdBoxTip', { copyKey: COPY_KEY, pasteKey: PASTE_KEY }))}" />
      ${
        data.guard.activePause?.pausedAt && data.conversationId
          ? `<button type="button" class="btn-ghost" id="btn-rearm-guard" style="margin-top:6px;width:100%;">${esc(tr('btnRearmGuard'))}</button>`
          : ''
      }
    </div>

    <div class="section">
      <details class="acc" data-acc="top-steps" ${openAccordions.has('top-steps') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('accTopSteps'))}</span></span>
          <span class="acc-count">${esc(topSteps.length > 0 ? tr('accTopPeak', { val: fmtTok(topSteps[0].deltaTokens) }) : '0')}</span>
        </summary>
        <div class="acc-body">${topStepsHtml}</div>
      </details>

      <details class="acc" data-acc="mcp" ${openAccordions.has('mcp') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('accMcp'))}</span></span>
          <span class="acc-count">${Number(data.env.mcpServers.length) || 0}</span>
        </summary>
        <div class="acc-body">${mcpItemsHtml}</div>
      </details>

      <details class="acc" data-acc="rules" ${openAccordions.has('rules') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('accRules'))}</span></span>
          <span class="acc-count">${Number(data.env.rules.length) || 0} (${esc(fmtTok(data.env.rulesTotalTokens))} / ${esc(fmtTok(rulesBudget))})</span>
        </summary>
        <div class="acc-body">${rulesItemsHtml}</div>
      </details>

      <details class="acc" data-acc="skills" ${openAccordions.has('skills') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('accSkills'))}</span></span>
          <span class="acc-count">${Number(data.env.skills.length) || 0}</span>
        </summary>
        <div class="acc-body">${skillsItemsHtml}</div>
      </details>

      <details class="acc" data-acc="agents" ${openAccordions.has('agents') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('accAgents'))}</span></span>
          <span class="acc-count">${Number(data.env.agents.length) || 0}</span>
        </summary>
        <div class="acc-body">${agentsItemsHtml}</div>
      </details>

      <details class="acc" data-acc="checkpoints" ${openAccordions.has('checkpoints') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('accCheckpoints'))}</span></span>
          <span class="acc-count">${Number(data.checkpoints.length) || 0}</span>
        </summary>
        <div class="acc-body">${cpItemsHtml}</div>
      </details>

      <details class="acc" data-acc="turns" ${openAccordions.has('turns') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('accTurns'))}</span></span>
          <span class="acc-count">${Number(ex.plannerTurns) || 0}</span>
        </summary>
        <div class="acc-body">${turnHistoryHtml}</div>
      </details>

      <details class="acc" data-acc="guard-history" ${openAccordions.has('guard-history') ? 'open' : ''}>
        <summary>
          <span class="acc-left"><span class="chev">▸</span><span class="acc-title">${esc(tr('accGuard'))}</span></span>
          <span class="acc-count">${Number(guardHist.length) || 0}</span>
        </summary>
        <div class="acc-body">${guardHistHtml}</div>
      </details>
    </div>

    <div class="footer">
      ${tr('footerLine1', { rel: `<span id="rel-time">${esc(fmtRelTime(data.updatedAt))}</span>` })}<br/>
      ${vscodeApi ? tr('ideFooterHint') : tr('footerLine2')}
      <div class="footer-brand" title="Copyright © 2026 David Pham — Meta Mind (https://t.me/metamindvip | contact@metamind.vip) · PolyForm Noncommercial 1.0.0">
        <span>© 2026 <button type="button" class="footer-brand-link" id="btn-brand-telegram" title="Telegram · https://t.me/metamindvip"><strong>Meta Mind</strong></button> · David Pham</span>
        <span aria-hidden="true">·</span>
        <button type="button" class="footer-brand-link" id="btn-brand-site" title="https://metamind.vip">metamind.vip</button>
        <span aria-hidden="true">·</span>
        <button type="button" class="footer-brand-link" id="btn-brand-email" title="Copy contact@metamind.vip">contact@metamind.vip</button>
        <span aria-hidden="true">·</span>
        <span>v${esc(effectiveUpdate?.currentVersion || '3.6.0')}</span>
        <span aria-hidden="true">·</span>
        <span>Non-Commercial</span>
      </div>
    </div>
  `;

  // Restore scroll positions & copied button state if active
  if (savedScrollY > 0) {
    window.scrollTo(0, savedScrollY);
  }
  const newSquadList = document.querySelector<HTMLElement>('.squad-list');
  if (newSquadList && prevSquadScrollTop > 0) {
    newSquadList.scrollTop = prevSquadScrollTop;
  }
  if (copiedBtnId) {
    syncCopiedButtonUi(copiedBtnId);
  }

  document.getElementById('btn-brand-telegram')?.addEventListener('click', () => {
    void app.openLink?.({ url: 'https://t.me/metamindvip' }).catch(() => {});
  });

  document.getElementById('btn-brand-site')?.addEventListener('click', () => {
    void app.openLink?.({ url: 'https://metamind.vip' }).catch(() => {});
  });

  document.getElementById('btn-brand-email')?.addEventListener('click', async () => {
    const ok = await copyTextReliable('contact@metamind.vip');
    if (ok) {
      showToast('ok', 'contact@metamind.vip ✓', 2200);
    }
  });

  // Bind Language Picker events (toggle in place + full WAI-ARIA listbox keyboard navigation)
  const langBtn = document.getElementById('btn-lang-picker');
  const langMenuEl = document.getElementById('lang-menu');
  const openLangMenuWithFocus = (focusIdx?: number) => {
    langMenuOpen = true;
    syncLangMenuDom();
    focusLangOption(focusIdx);
  };

  langBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (langMenuOpen) {
      closeLangMenuIfOpen(true);
    } else {
      openLangMenuWithFocus();
    }
  });

  langBtn?.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      ev.stopPropagation();
      openLangMenuWithFocus();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      ev.stopPropagation();
      const items = getLangMenuItems();
      openLangMenuWithFocus(Math.max(0, items.length - 1));
    }
  });

  langMenuEl?.addEventListener('keydown', (ev) => {
    const items = getLangMenuItems();
    if (items.length === 0) return;
    const curIdx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      ev.stopPropagation();
      focusLangOption(curIdx >= 0 ? (curIdx + 1) % items.length : 0);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      ev.stopPropagation();
      focusLangOption(curIdx >= 0 ? (curIdx - 1 + items.length) % items.length : items.length - 1);
    } else if (ev.key === 'Home') {
      ev.preventDefault();
      ev.stopPropagation();
      focusLangOption(0);
    } else if (ev.key === 'End') {
      ev.preventDefault();
      ev.stopPropagation();
      focusLangOption(items.length - 1);
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      closeLangMenuIfOpen(true);
    } else if (ev.key === 'Tab') {
      closeLangMenuIfOpen(false);
    } else if (ev.key === 'Enter' || ev.key === ' ') {
      if (curIdx >= 0) {
        ev.preventDefault();
        ev.stopPropagation();
        items[curIdx].click();
      }
    }
  });

  root.querySelectorAll<HTMLButtonElement>('[data-lang-choice]').forEach((btn) => {
    btn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const chosen = btn.dataset.langChoice || 'auto';
      if (!isValidPrefLanguage(chosen)) return;
      closeLangMenuIfOpen(true);
      const prevLang = activeLang;
      const nextResolved = resolveLanguage(chosen, hostLocale || latestData?.prefs?.hostLocale || '');
      localUpdateOverride = null;
      const ok = await updatePrefs(
        {
          language: chosen,
          ...(hostLocale ? { hostLocale } : {}),
        },
        false,
        { restoreFocusId: 'btn-lang-picker' },
      );
      if (ok) {
        activeLang = nextResolved;
        document.documentElement.lang = activeLang;
        const meta = getLangMeta(nextResolved);
        showToast(
          'ok',
          chosen === 'auto'
            ? tr('langAutoToast', { lang: `${meta.nativeName} (${meta.badge})` })
            : tr('langUpdatedToast', { lang: `${meta.nativeName} (${meta.badge})` }),
          3200,
        );
      } else {
        activeLang = prevLang;
        document.documentElement.lang = activeLang;
      }
      // Guarantee keyboard focus never falls back to BODY after async preference re-render (P2-13)
      const activeAfter = document.activeElement;
      if (
        !activeAfter ||
        activeAfter === document.body ||
        activeAfter === document.documentElement ||
        !root.contains(activeAfter)
      ) {
        document.getElementById('btn-lang-picker')?.focus({ preventScroll: true });
      }
    });
  });

  // Bind DOM listeners
  root.querySelectorAll<HTMLDetailsElement>('details.acc').forEach((el) => {
    el.addEventListener('toggle', () => {
      const id = el.dataset.acc || '';
      if (el.open) openAccordions.add(id);
      else openAccordions.delete(id);
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-usage-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.usageTab === '5h' ? '5h' : '7d';
      if (tab !== usageBreakdownTab) {
        usageBreakdownTab = tab;
        if (latestData) render(latestData, { force: true });
      }
    });
  });

  document.getElementById('squad-details')?.addEventListener('toggle', (ev) => {
    squadCollapsedByUser = !(ev.target as HTMLDetailsElement).open;
    if (latestData) {
      lastRenderFp = computeRootFingerprint(latestData);
    }
  });

  root.querySelectorAll<HTMLButtonElement>('[data-squad-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.squadFilter;
      if (f === 'all' || f === 'working' || f === 'done' || f === 'killed') {
        if (f !== squadFilter) {
          squadFilter = f;
          if (latestData) render(latestData, { force: true });
        }
      }
    });
  });

  document.getElementById('btn-copy-report')?.addEventListener('click', async () => {
    if (!latestData) return;
    const text = buildQuickReportText(latestData);
    const ok = await copyTextReliable(text);
    if (ok) {
      flashCopiedButton('btn-copy-report');
      showToast('ok', tr('toastCopiedReport'));
    } else {
      showToast('warn', tr('toastCopyFail'));
    }
  });

  document.getElementById('btn-refresh')?.addEventListener('click', () => {
    void pollOnce({ force: true, userInitiated: true, notifyRefresh: true });
  });

  const loadRecentOnDemand = async () => {
    if (recentFetchInFlight) return;
    recentFetchInFlight = true;
    try {
      const reqConvId = followLatest ? null : boundConvId;
      const reqFollowAll = Boolean(vscodeApi && followLatest && explicitFollowAll);
      const res = await app.callServerTool({
        name: 'app_get_context_state',
        arguments: {
          surface: vscodeApi ? 'ide_sidebar' : hasConversationSurface ? 'aux_pane' : 'global',
          includeRecent: true,
          ...(reqConvId ? { conversationId: reqConvId } : reqFollowAll ? { followAll: true } : {}),
        },
      });
      const sc = (res as { structuredContent?: ContextPayload; isError?: boolean })?.structuredContent;
      if (sc && sc.ok && Array.isArray(sc.recentConversations) && sc.recentConversations.length > 0) {
        cachedRecentConversations = sc.recentConversations.slice();
        const selectEl = document.getElementById('select-conv') as HTMLSelectElement | null;
        if (selectEl) {
          const curVal = selectEl.value;
          const items = [...cachedRecentConversations];
          if (sc.conversationId && !items.some((c) => c.conversationId === sc.conversationId)) {
            items.unshift({
              conversationId: sc.conversationId,
              title: sc.title,
              workspaceName: sc.workspaceName,
              mtimeMs: Date.now(),
              lastContext: sc.exact.currentContextTokens,
            });
          }
          const optionsHtml = [
            ...items.map((c) => {
              const ws = c.workspaceName ? `[${c.workspaceName}] ` : '';
              const tok = c.lastContext ? ` (${fmtTok(c.lastContext)})` : '';
              const sel = curVal === c.conversationId ? 'selected' : '';
              return `<option value="${esc(c.conversationId)}" ${sel}>${esc(ws + c.title + tok)}</option>`;
            }),
            `<option value="${FOLLOW_LATEST_SENTINEL}" ${curVal === FOLLOW_LATEST_SENTINEL ? 'selected' : ''}>${esc(tr('followLatestOpt'))}</option>`,
          ].join('');
          selectEl.innerHTML = optionsHtml;
          if (curVal) selectEl.value = curVal;
        }
      }
    } catch {
      // ignore transient switcher load error
    } finally {
      recentFetchInFlight = false;
    }
  };

  const convSelectEl = document.getElementById('select-conv');
  convSelectEl?.addEventListener('pointerdown', () => {
    void loadRecentOnDemand();
  });
  convSelectEl?.addEventListener('focus', () => {
    void loadRecentOnDemand();
  });
  convSelectEl?.addEventListener('change', (ev) => {
    const val = (ev.target as HTMLSelectElement).value;
    reqEpoch++;
    squadFilter = 'all';
    squadCollapsedByUser = false;
    clearTransientNotice();
    if (val === FOLLOW_LATEST_SENTINEL) {
      followLatest = true;
      explicitFollowAll = true;
      unboundAuxPane = false;
      boundConvId = null;
    } else {
      followLatest = false;
      explicitFollowAll = false;
      unboundAuxPane = false;
      boundConvId = val || null;
    }
    void pollOnce({ force: true, userInitiated: true });
  });

  document.getElementById('select-limit')?.addEventListener('change', async (ev) => {
    const val = (ev.target as HTMLSelectElement).value;
    const targetLimit = val ? Number(val) : null;
    const ok = await updatePrefs({ targetLimit }, false);
    if (ok) {
      showToast(
        'ok',
        targetLimit ? tr('toastLimitSet', { limit: fmtTok(targetLimit) }) : tr('toastLimitAuto'),
        3200,
      );
    }
  });

  document.getElementById('select-action')?.addEventListener('change', async (ev) => {
    const val = (ev.target as HTMLSelectElement).value;
    const ok = await updatePrefs({ thresholdAction: val }, false);
    if (ok) {
      showToast('ok', tr('toastActionSaved'), 3200);
    }
  });

  document.getElementById('toggle-inline')?.addEventListener('change', async (ev) => {
    const checked = (ev.target as HTMLInputElement).checked;
    const nextMode = checked ? lastEnabledInlineMode : 'off';
    const ok = await updatePrefs({ inlineBarMode: nextMode }, false);
    if (ok) {
      showToast('ok', checked ? tr('toastInlineOn') : tr('toastInlineOff'), 3000);
    }
  });

  document.getElementById('toggle-auto-open')?.addEventListener('change', async (ev) => {
    const checked = (ev.target as HTMLInputElement).checked;
    const ok = await updatePrefs({ autoOpenOnNewChat: checked }, false);
    if (ok) {
      showToast('ok', checked ? tr('toastAutoOpenOn') : tr('toastAutoOpenOff'), 3600);
    }
  });

  document.getElementById('toggle-auto-update')?.addEventListener('change', async (ev) => {
    const checked = (ev.target as HTMLInputElement).checked;
    localUpdateOverride = null;
    const ok = await updatePrefs({ autoCheckUpdates: checked }, false);
    if (ok) {
      showToast('ok', checked ? tr('toastUpdateAutoOn') : tr('toastUpdateAutoOff'), 3600);
    }
  });

  document.getElementById('btn-check-update')?.addEventListener('click', async () => {
    if (updateBusy) return;
    updateBusy = 'checking';
    updateApplyFailed = false;
    if (latestData) render(latestData, { force: true });
    try {
      const res = await app.callServerTool({
        name: 'app_manage_update',
        arguments: { action: 'check', language: activeLang },
      });
      const sc = (res as { structuredContent?: { ok?: boolean; status?: UpdateInfo } })?.structuredContent;
      if (sc?.status) {
        localUpdateOverride = sc.status;
      }
      if (sc?.ok && sc.status) {
        if (sc.status.updateAvailable && sc.status.latestVersion) {
          // Unhide if user clicked Check manually and found a newer version
          localUpdateOverride = { ...sc.status, dismissed: false };
          showToast('ok', tr('toastUpdateFound', { latest: sc.status.latestVersion }), 5000);
        } else {
          showToast('ok', tr('toastUpdateUpToDate', { version: sc.status.currentVersion }), 4000);
        }
      } else {
        showToast('warn', tr('toastUpdateCheckFail'), 5000);
      }
    } catch {
      showToast('warn', tr('toastUpdateCheckFail'), 5000);
    } finally {
      updateBusy = null;
      if (latestData) render(latestData, { force: true });
    }
  });

  document.getElementById('btn-update-now')?.addEventListener('click', async () => {
    if (updateBusy) return;
    updateBusy = 'applying';
    updateApplyFailed = false;
    if (latestData) render(latestData, { force: true });
    try {
      const res = await app.callServerTool({
        name: 'app_manage_update',
        arguments: { action: 'apply', language: activeLang },
      });
      const sc = (res as {
        structuredContent?: {
          ok?: boolean;
          alreadyUpToDate?: boolean;
          updatedTo?: string;
          status?: UpdateInfo;
        };
      })?.structuredContent;
      if (sc?.status) {
        localUpdateOverride = sc.status;
      }
      if (sc?.ok) {
        if (sc.alreadyUpToDate) {
          showToast('ok', tr('toastUpdateUpToDate', { version: sc.updatedTo || sc.status?.currentVersion || '' }), 4000);
        } else {
          const ver = sc.updatedTo || sc.status?.justUpdatedTo || sc.status?.latestVersion || '';
          showToast('ok', vscodeApi ? tr('toastUpdateDoneIde', { version: ver }) : tr('toastUpdateDone', { version: ver }), 9000);
        }
      } else {
        updateApplyFailed = true;
        showToast('danger', tr('toastUpdateFail'), 7000);
      }
    } catch {
      updateApplyFailed = true;
      showToast('danger', tr('toastUpdateFail'), 7000);
    } finally {
      updateBusy = null;
      if (latestData) render(latestData, { force: true });
    }
  });

  document.getElementById('btn-update-copy-cmd')?.addEventListener('click', async () => {
    const upd = latestData ? resolveEffectiveUpdateInfo(latestData) : null;
    const cmd = upd?.fallbackCommand || 'node ~/.gemini/config/plugins/context-monitor/cli.mjs --update';
    const ok = await copyTextReliable(cmd);
    if (ok) {
      showToast('ok', tr('toastUpdateCmdCopied'), 5000);
    } else {
      showToast('warn', tr('toastCopyFail'), 4000);
    }
  });

  document.getElementById('btn-update-notes')?.addEventListener('click', () => {
    const upd = latestData ? resolveEffectiveUpdateInfo(latestData) : null;
    const url = upd?.releaseUrl || 'https://github.com/metamindvip/context-monitor-antigravity/releases';
    void app.openLink?.({ url }).catch(() => {});
  });

  document.getElementById('btn-update-dismiss')?.addEventListener('click', async () => {
    const upd = latestData ? resolveEffectiveUpdateInfo(latestData) : null;
    const ver = upd?.latestVersion || '';
    if (!ver) return;
    if (upd) {
      localUpdateOverride = { ...upd, dismissed: true, dismissedVersion: ver };
      if (latestData) render(latestData, { force: true });
    }
    try {
      const res = await app.callServerTool({
        name: 'app_manage_update',
        arguments: { action: 'dismiss', version: ver, language: activeLang },
      });
      const sc = (res as { structuredContent?: { status?: UpdateInfo } })?.structuredContent;
      if (sc?.status) {
        localUpdateOverride = sc.status;
      }
    } catch {
      // keep locally hidden in current session
    }
  });

  document.getElementById('btn-save-default')?.addEventListener('click', async () => {
    if (!latestData || !latestData.conversationId) return;
    const ok = await updatePrefs(
      {
        targetLimit: latestData.prefs.targetLimit,
        thresholdAction: latestData.prefs.thresholdAction,
        inlineBarMode: latestData.prefs.inlineBarMode,
      },
      true,
    );
    if (ok) {
      showToast('ok', tr('toastSavedDefault'));
    }
  });

  const handleCopy = async (kind: 'continue' | 'stop', btnId: string) => {
    cmdPreviewKind = kind;
    const cmd = getCompactPreviewCmd();
    // Copy exact "/compact" (8 chars, NO trailing space so pasting opens Antigravity's blue /compact popup immediately)
    // FIRST while browser transient user activation is guaranteed live
    const ok = await copyTextReliable(cmd);
    const targetConvId =
      (followLatest ? latestData?.conversationId : boundConvId || latestData?.conversationId) || null;
    let armedContinue = false;
    if (targetConvId) {
      try {
        const res = await app.callServerTool({
          name: 'app_set_compact_continue',
          arguments: {
            conversationId: targetConvId,
            armed: kind === 'continue',
            ...(kind === 'continue' ? { language: activeLang } : {}),
          },
        });
        const sc = res?.structuredContent as { ok?: boolean; armed?: boolean } | undefined;
        armedContinue = Boolean(!res?.isError && sc?.ok && sc?.armed);
      } catch {
        armedContinue = false;
      }
    }
    if (ok) {
      flashCopiedButton(btnId);
      if (kind === 'continue' && armedContinue) {
        showToast('ok', tr('toastCopiedContinueArmed', { copyKey: COPY_KEY, pasteKey: PASTE_KEY }));
      } else {
        showToast('ok', tr('toastCopiedCmd', { label: '/compact', copyKey: COPY_KEY, pasteKey: PASTE_KEY }));
      }
    } else {
      showToast('warn', tr('toastCopyCmdFallback', { copyKey: COPY_KEY, pasteKey: PASTE_KEY }));
    }
    const box = document.getElementById('cmd-copy-box') as HTMLInputElement | null;
    if (box) {
      box.value = cmd;
      if (!ok) {
        box.focus({ preventScroll: true });
        box.select();
      }
      if (latestData) {
        lastRenderFp = computeRootFingerprint(latestData);
      }
    } else if (latestData) {
      render(latestData, { force: true });
    }
  };

  document.getElementById('btn-copy-continue')?.addEventListener('click', () => {
    void handleCopy('continue', 'btn-copy-continue');
  });

  document.getElementById('btn-copy-stop')?.addEventListener('click', () => {
    void handleCopy('stop', 'btn-copy-stop');
  });

  document.getElementById('cmd-copy-box')?.addEventListener('click', (ev) => {
    (ev.target as HTMLInputElement).select();
  });

  document.getElementById('btn-rearm-guard')?.addEventListener('click', async () => {
    const convId = followLatest
      ? latestData?.conversationId
      : boundConvId || latestData?.conversationId;
    if (!convId) return;
    reqEpoch++;
    const myEpoch = reqEpoch;
    try {
      const res = await app.callServerTool({
        name: 'app_reset_guard',
        arguments: { conversationId: convId },
      });
      const sc = (res as { structuredContent?: ContextPayload; isError?: boolean })
        ?.structuredContent;
      const isErr = Boolean((res as { isError?: boolean })?.isError);
      if (!isErr && sc && sc.ok) {
        showToast('ok', tr('toastRearmed'));
        if (myEpoch === reqEpoch) {
          render(sc, { force: true });
        }
      } else {
        showToast('danger', tr('toastRearmFail'));
        if (myEpoch === reqEpoch && latestData) {
          lastRenderFp = '';
          render(latestData, { force: true });
        }
      }
    } catch {
      showToast('danger', tr('toastRearmErr'));
      if (myEpoch === reqEpoch && latestData) {
        lastRenderFp = '';
        render(latestData, { force: true });
      }
    }
  });
  // Restore keyboard focus onto the previously focused control after DOM replacement (P2-13)
  if (savedFocusId) {
    const focusEl = document.getElementById(savedFocusId);
    if (
      focusEl &&
      focusEl instanceof HTMLElement &&
      !(focusEl as HTMLButtonElement).disabled &&
      focusEl.offsetParent !== null
    ) {
      focusEl.focus({ preventScroll: true });
    }
  }
}

async function pollOnce(
  opts: { force?: boolean; userInitiated?: boolean; notifyRefresh?: boolean } = {},
): Promise<PollOutcome> {
  if (pollBusy) {
    if (opts.userInitiated) {
      queuedPoll = true;
      if (opts.force) queuedPollForce = true;
      if (opts.notifyRefresh) queuedPollNotifyRefresh = true;
    }
    return 'queued';
  }

  pollBusy = true;
  const epochAtStart = reqEpoch;
  const expectedFollowLatest = followLatest;
  const reqConvId = expectedFollowLatest ? null : boundConvId;
  const reqFollowAll = Boolean(vscodeApi && expectedFollowLatest && explicitFollowAll);
  const pollArgs: Record<string, unknown> = {
    surface: vscodeApi ? 'ide_sidebar' : hasConversationSurface ? 'aux_pane' : 'global',
  };
  if (reqConvId) {
    pollArgs.conversationId = reqConvId;
  } else {
    if (reqFollowAll) {
      pollArgs.followAll = true;
    }
    if (hasConversationSurface && cachedRecentConversations.length === 0) {
      pollArgs.includeRecent = true;
    }
  }
  let outcome: PollOutcome = 'error';

  try {
    const res = await app.callServerTool({
      name: 'app_get_context_state',
      arguments: pollArgs,
    });
    const isErr = Boolean((res as { isError?: boolean })?.isError);
    const sc = (res as { structuredContent?: ContextPayload })?.structuredContent;

    // Drop stale poll responses if user switched conversation, mutated prefs, or received authoritative toolresult
    if (epochAtStart !== reqEpoch) {
      return 'dropped';
    }
    if (!expectedFollowLatest && boundConvId && sc?.conversationId && sc.conversationId !== boundConvId) {
      return 'dropped';
    }

    if (!isErr && sc && sc.ok) {
      outcome = 'ok';
      lastPollCompletedAt = Date.now();
      render(sc, { force: Boolean(opts.force) });
      if (opts.notifyRefresh) {
        showToast('ok', tr('toastRefreshed'), 2500);
      }
    } else if (!latestData) {
      renderErrorState(tr('errInvalidServer'));
    } else if (opts.notifyRefresh) {
      showToast('warn', tr('toastRefreshFail'));
    }
  } catch (err) {
    if (epochAtStart === reqEpoch) {
      if (!latestData) {
        renderErrorState(
          tr('errReadPrefix', { msg: err instanceof Error ? err.message : String(err) }),
        );
      } else if (opts.notifyRefresh) {
        showToast('warn', tr('toastRefreshFail'));
      }
    }
  } finally {
    pollBusy = false;
    if (queuedPoll) {
      const nextForce = queuedPollForce;
      const nextNotify = queuedPollNotifyRefresh;
      queuedPoll = false;
      queuedPollForce = false;
      queuedPollNotifyRefresh = false;
      void pollOnce({ force: nextForce, userInitiated: true, notifyRefresh: nextNotify });
    }
  }
  return outcome;
}

async function updatePrefs(
  patch: Record<string, unknown>,
  saveAsDefault = false,
  uiOpts: { restoreFocusId?: string } = {},
): Promise<boolean> {
  reqEpoch++;
  const myEpoch = reqEpoch;
  const targetConvId =
    (followLatest ? latestData?.conversationId : boundConvId || latestData?.conversationId) || null;
  const patchKeys = Object.keys(patch);
  const isGlobalOnlyPatch =
    patchKeys.length > 0 && patchKeys.every((k) => GLOBAL_ONLY_PREF_KEYS.has(k));

  if (!saveAsDefault && !isGlobalOnlyPatch && !targetConvId) {
    showToast('warn', tr('toastNoConvSave'));
    if (latestData) {
      lastRenderFp = '';
      render(latestData, { force: true, restoreFocusId: uiOpts.restoreFocusId });
    }
    return false;
  }

  try {
    const res = await app.callServerTool({
      name: 'app_update_prefs',
      arguments: {
        ...patch,
        ...(targetConvId ? { conversationId: targetConvId } : {}),
        saveAsDefault,
      },
    });
    const isErr = Boolean((res as { isError?: boolean })?.isError);
    const sc = (res as { structuredContent?: ContextPayload })?.structuredContent;
    if (!isErr && sc && sc.ok) {
      if (myEpoch === reqEpoch) {
        render(sc, { force: true, restoreFocusId: uiOpts.restoreFocusId });
      }
      return true;
    }
    showToast('danger', tr('toastSaveFail'));
    if (myEpoch === reqEpoch && latestData) {
      lastRenderFp = '';
      render(latestData, { force: true, restoreFocusId: uiOpts.restoreFocusId });
    }
    return false;
  } catch {
    showToast('danger', tr('toastSaveErr'));
    if (myEpoch === reqEpoch && latestData) {
      lastRenderFp = '';
      render(latestData, { force: true, restoreFocusId: uiOpts.restoreFocusId });
    }
    return false;
  }
}

function clearFallbackTimer() {
  if (fallbackPollTimer) {
    clearTimeout(fallbackPollTimer);
    fallbackPollTimer = null;
  }
}

function scheduleNextPoll() {
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
  const delay = document.hasFocus() ? POLL_FOCUSED_MS : POLL_UNFOCUSED_MS;
  pollTimer = setTimeout(() => {
    pollTimer = null;
    if (document.visibilityState === 'visible' && !toolInputInFlight) {
      void pollOnce();
    }
    scheduleNextPoll();
  }, delay);
}

function extractHostContextConvId(
  obj: Record<string, unknown> | undefined,
  depth = 0,
): string | null {
  if (!obj || typeof obj !== 'object' || depth > 2) return null;
  for (const k of [
    'conversationId',
    'conversation_id',
    'com.google.antigravity/conversationId',
    'com.google.antigravity/conversation_id',
  ]) {
    const val = obj[k];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (VALID_CONV_ID_RE.test(trimmed)) return trimmed;
    }
  }
  if (depth === 0) {
    for (const [k, v] of Object.entries(obj)) {
      if (
        v &&
        typeof v === 'object' &&
        (k.startsWith('com.google.antigravity/') || k === 'conversation' || k === 'context')
      ) {
        const nested = extractHostContextConvId(v as Record<string, unknown>, depth + 1);
        if (nested) return nested;
      }
    }
  }
  return null;
}

function applyHostContext(ctx: Record<string, unknown> | undefined) {
  if (!ctx) return;
  const hostConvId = extractHostContextConvId(ctx);
  if (hostConvId && !boundConvId) {
    boundConvId = hostConvId;
    followLatest = false;
    explicitFollowAll = false;
    unboundAuxPane = false;
  }
  const theme = ctx.theme;
  if (theme === 'dark' || theme === 'light') applyDocumentTheme(theme);
  const styles = ctx.styles as { variables?: Record<string, string>; css?: { fonts?: string } } | undefined;
  if (styles?.variables) applyHostStyleVariables(styles.variables as never);
  if (styles?.css?.fonts) applyHostFonts(styles.css.fonts);
  const rawLocale = ctx.locale;
  if (typeof rawLocale === 'string' && rawLocale.trim()) {
    const cleaned = rawLocale.trim();
    if (cleaned !== hostLocale) {
      hostLocale = cleaned;
      syncActiveLanguageFromData(latestData);
      if (latestData) {
        maybeSyncHostLocaleToServer(latestData);
        if ((latestData.prefs?.language || 'auto') === 'auto') {
          render(latestData, { force: true });
        }
      }
    }
  }
}

// Register MCP App handlers BEFORE app.connect() so no initial notifications are missed
app.ontoolinput = ({ arguments: args }) => {
  toolInputInFlight = true;
  clearFallbackTimer();

  const rawConvId =
    args && typeof args === 'object' ? (args as Record<string, unknown>).conversationId : undefined;
  const incomingConvId = typeof rawConvId === 'string' ? rawConvId.trim() : '';
  if (incomingConvId.length > 0) {
    if (incomingConvId !== boundConvId) {
      reqEpoch++;
      squadFilter = 'all';
      squadCollapsedByUser = false;
      clearTransientNotice();
    }
    explicitToolInputConvId = incomingConvId;
    boundConvId = incomingConvId;
    followLatest = false;
    explicitFollowAll = false;
    unboundAuxPane = false;
  } else {
    // Entrypoint launch (e.g. "+ -> Context Monitor") invokes open_context_monitor({}) without a conversationId
    explicitToolInputConvId = null;
  }

  if (!latestData) {
    const root = document.getElementById('root');
    if (root) root.innerHTML = `<div class="empty-state">${esc(tr('loadingReading'))}</div>`;
  }

  // Safety net only if host never emits toolresult or toolcancelled
  fallbackPollTimer = setTimeout(() => {
    fallbackPollTimer = null;
    if (toolInputInFlight) {
      toolInputInFlight = false;
      if (bootComplete && !latestData) {
        void pollOnce({ force: true });
      }
    }
  }, 4500);
};

app.ontoolresult = (result) => {
  toolInputInFlight = false;
  clearFallbackTimer();

  const sc = (result as { structuredContent?: ContextPayload; isError?: boolean })
    ?.structuredContent;
  const isErr = Boolean((result as { isError?: boolean })?.isError);
  if (!isErr && sc && sc.ok) {
    reqEpoch++;
    if (!bootComplete) {
      // Wait for boot() to read host capabilities before deciding auto-bind vs followLatest
      deferredToolResult = sc;
      return;
    }
    const authoritativeToolResult = Boolean(
      explicitToolInputConvId ||
        sc.bindingSource === 'explicit' ||
        (!sc.minimal && sc.bindingSource !== 'fallback'),
    );
    if (hasConversationSurface && !followLatest && sc.conversationId && authoritativeToolResult) {
      boundConvId = explicitToolInputConvId || sc.conversationId;
      unboundAuxPane = false;
    }
    // P1-05: Model-visible open_context_monitor returns a strict minimal allowlist;
    // immediately hydrate the full dashboard via the app-only app_get_context_state tool.
    if (sc.minimal === true) {
      void pollOnce({ force: true, userInitiated: true });
      return;
    }
    lastPollCompletedAt = Date.now();
    render(sc, { force: true });
    // Silent fast-open intentionally skips heavy 7d/skills scan so the pane opens in ~2ms;
    // hydrate full rolling usage & environment asynchronously right after first paint.
    if (sc.rollingUsage === null) {
      setTimeout(() => {
        if (!toolInputInFlight) {
          void pollOnce();
        }
      }, 60);
    }
  } else if (bootComplete) {
    void pollOnce({ force: true });
  }
};

app.ontoolcancelled = (params) => {
  toolInputInFlight = false;
  clearFallbackTimer();
  const reason = params?.reason ? ` (${params.reason})` : '';
  showToast('warn', tr('toastCancelled', { reason }));
  if (bootComplete && !latestData) {
    void pollOnce({ force: true });
  }
};

app.onhostcontextchanged = (ctx) => {
  applyHostContext(ctx);
};

async function boot() {
  initInteractionGuards();
  if (!appConnected) {
    await app.connect();
    appConnected = true;
  }

  applyHostContext(app.getHostContext());

  const caps = app.getHostCapabilities();
  hasConversationSurface = Boolean((caps as Record<string, unknown> | undefined)?.message);
  // Global full-page sidebar view has no owning conversation -> follow latest by default unless user picked one
  if (!hasConversationSurface && !boundConvId) {
    followLatest = true;
  }
  bootComplete = true;

  if (deferredToolResult) {
    const sc = deferredToolResult;
    deferredToolResult = null;
    const authoritativeToolResult = Boolean(
      explicitToolInputConvId ||
        sc.bindingSource === 'explicit' ||
        (!sc.minimal && sc.bindingSource !== 'fallback'),
    );
    if (hasConversationSurface && !followLatest && sc.conversationId && authoritativeToolResult) {
      boundConvId = explicitToolInputConvId || sc.conversationId;
      unboundAuxPane = false;
    }
    if (sc.minimal === true) {
      void pollOnce({ force: true, userInitiated: true });
    } else {
      lastPollCompletedAt = Date.now();
      render(sc, { force: true });
      if (sc.rollingUsage === null) {
        setTimeout(() => {
          if (!toolInputInFlight) {
            void pollOnce();
          }
        }, 60);
      }
    }
  } else if (!latestData && !toolInputInFlight) {
    clearFallbackTimer();
    fallbackPollTimer = setTimeout(() => {
      fallbackPollTimer = null;
      if (!latestData && !toolInputInFlight) {
        void pollOnce({ force: true });
      }
    }, 250);
  }

  if (!intervalsStarted) {
    intervalsStarted = true;
    scheduleNextPoll();

    window.addEventListener('focus', () => {
      if (
        document.visibilityState === 'visible' &&
        !toolInputInFlight &&
        Date.now() - lastPollCompletedAt >= POLL_FOCUSED_MS
      ) {
        void pollOnce();
      }
      scheduleNextPoll();
    });

    window.addEventListener('blur', () => {
      scheduleNextPoll();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !toolInputInFlight) {
        if (Date.now() - lastPollCompletedAt >= POLL_FOCUSED_MS) {
          void pollOnce();
        }
        scheduleNextPoll();
      }
    });

    setInterval(() => {
      const el = document.getElementById('rel-time');
      if (el && latestData?.updatedAt) {
        el.textContent = fmtRelTime(latestData.updatedAt);
      }
    }, 5000);
  }
}

function startBoot() {
  boot().catch((err) => {
    renderErrorState(
      tr('errBootPrefix', { msg: err instanceof Error ? err.message : String(err) }),
      true,
    );
  });
}

startBoot();
