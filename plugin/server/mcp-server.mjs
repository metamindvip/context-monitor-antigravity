// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import {
  getUiCapability,
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import {
  ALLOWED_PREF_LANGUAGES,
  CONV_ID_RE,
  analyzeConversation,
  formatExactInt,
  formatPct,
  formatTokens,
  isValidConvId,
  loadConvState,
  markPanelConnected,
  preferCompactTranscriptPath,
  resetGuardCycle,
  resolveContainedBrainFile,
  sanitizeAnalysisOutput,
  savePrefs,
  setPendingCompactContinue,
  t,
} from '../lib/analyzer.mjs';
import {
  applyUpdateNow,
  checkForUpdatesNow,
  dismissUpdateVersion,
  getCachedUpdateStatus,
  maybeRefreshUpdateCheckInBackground,
  schedulePostResponseMcpRefresh,
} from '../lib/updater.mjs';

const _nodeMajor = Number((process.versions?.node || '0').split('.')[0]);
if (!Number.isFinite(_nodeMajor) || _nodeMajor < 18) {
  process.stderr.write(`[context-monitor] Node.js 18+ required (detected v${process.versions?.node || 'unknown'}).\n`);
  process.exit(1);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const UI_URI = 'ui://context-monitor/panel.html';
const UI_HTML_PATH = process.env.CONTEXT_MONITOR_UI_HTML || join(__dirname, 'ui.html');
const UI_CSP_META = {
  connectDomains: [],
  resourceDomains: [],
  frameDomains: [],
  baseUriDomains: [],
};
const ackedPanelConvs = new Set();

function ackPanelConnectedIfNeeded(convId, surface) {
  // Require explicit aux_pane surface; missing/other surfaces must never ACK App auto-open retries
  if (!convId || surface !== 'aux_pane' || ackedPanelConvs.has(convId)) return false;
  const st = loadConvState(convId);
  if (!st) return false;
  if (st.panelConnectedAt) {
    if (ackedPanelConvs.size >= 200) ackedPanelConvs.clear();
    ackedPanelConvs.add(convId);
    return true;
  }
  if (st.autoOpenTriggeredAt) {
    const persisted = markPanelConnected(convId, { surface: 'aux_pane' });
    if (persisted) {
      if (ackedPanelConvs.size >= 200) ackedPanelConvs.clear();
      ackedPanelConvs.add(convId);
      return true;
    }
    return false;
  }
  return false;
}

function loadUiHtml() {
  try {
    if (!existsSync(UI_HTML_PATH)) {
      return '<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta http-equiv="Content-Security-Policy" content="default-src \'none\'" /><title>Context Monitor</title></head><body><p>Context Monitor UI bundle missing. Run npm run build:ui.</p></body></html>';
    }
    return readFileSync(UI_HTML_PATH, 'utf8');
  } catch {
    // Fixed static safe HTML error — never interpolate internal filesystem error text into HTML
    return '<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta http-equiv="Content-Security-Policy" content="default-src \'none\'" /><title>Context Monitor</title></head><body><p>Context Monitor UI could not be loaded. Reinstall or rebuild the plugin bundle.</p></body></html>';
  }
}

function extractConvIdFromObject(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 2) return null;
  for (const k of [
    'conversationId',
    'conversation_id',
    'com.google.antigravity/conversationId',
    'com.google.antigravity/conversation_id',
  ]) {
    if (typeof obj[k] === 'string' && isValidConvId(obj[k].trim())) {
      return obj[k].trim();
    }
  }
  if (depth === 0) {
    for (const [k, v] of Object.entries(obj)) {
      if (
        v &&
        typeof v === 'object' &&
        (k.startsWith('com.google.antigravity/') || k === 'conversation' || k === 'context')
      ) {
        const nested = extractConvIdFromObject(v, depth + 1);
        if (nested) return nested;
      }
    }
  }
  return null;
}

function extractExtraConvId(extra) {
  const fromMeta = extractConvIdFromObject(extra?._meta, 0);
  if (fromMeta) return fromMeta;
  if (extra && typeof extra === 'object') {
    for (const k of ['conversationId', 'conversation_id']) {
      if (typeof extra[k] === 'string' && isValidConvId(extra[k].trim())) {
        return extra[k].trim();
      }
    }
  }
  return null;
}

function sanitizeOptionalConvId(raw) {
  if (raw === null || raw === undefined) return { value: null, valid: true };
  if (typeof raw !== 'string') return { value: null, valid: false };
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, valid: true };
  if (!isValidConvId(trimmed)) return { value: null, valid: false };
  return { value: trimmed, valid: true };
}

function errorToolResponse(message) {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
    structuredContent: { ok: false, error: message },
  };
}

function buildTextSummary(data) {
  // P1-05: Model-visible text summary uses strictly allowlisted counters, percentages,
  // model display name, workspace basename, and customization counts (no title, turnHistory,
  // topSteps labels, squad task summaries, or local paths).
  const lang = data.language || 'en';
  const ex = data.exact || {};
  const counts = data.counts || {};
  const pct = formatPct(ex.usedPercent || 0, lang);
  const modPct = formatPct(ex.modelUsedPercent || 0, lang);
  const cpCount = Number(counts.checkpoints) || 0;
  const cpLine =
    cpCount > 0
      ? t(lang, 'summaryCpSome', {
          n: cpCount,
          before: formatTokens(ex.currentContextTokens || 0, lang),
          after: formatTokens(ex.currentContextTokens || 0, lang),
        })
      : t(lang, 'summaryCpNone');
  const rulesBudgetLabel = formatTokens(counts.rulesBudget || 20_000, lang);

  return [
    t(lang, 'summaryTitle', { ws: data.workspaceName || '' }),
    t(lang, 'summaryModel', {
      name: data.model?.displayName || '',
      max: formatTokens(data.model?.contextWindow || 0, lang),
    }),
    t(lang, 'summaryCtx', {
      cur: formatExactInt(ex.currentContextTokens || 0, lang),
      limit: formatExactInt(ex.effectiveLimit || 0, lang),
      pct,
      modPct,
    }),
    t(lang, 'summaryCacheLine', {
      last: formatExactInt(ex.lastCacheReadTokens || 0, lang),
      hit: formatPct(ex.cacheHitRate || 0, lang),
      avg: '',
    }),
    t(lang, 'summaryFreshLine', { val: formatExactInt(ex.lastInputTokens || 0, lang) }),
    t(lang, 'summaryOutLine', {
      last: formatExactInt(ex.lastOutputTokens || 0, lang),
      total: formatExactInt(ex.cumulativeOutputTokens || 0, lang),
    }),
    cpLine,
    t(lang, 'summaryActivity', {
      prompts: ex.userTurns || 0,
      turns: ex.plannerTurns || 0,
      tools: ex.toolCalls || 0,
    }),
    t(lang, 'summaryEnv', {
      mcp: counts.mcpServers || 0,
      rules: counts.rules || 0,
      rulesTok: formatTokens(counts.rulesTotalTokens || 0, lang),
      rulesBudget: rulesBudgetLabel,
      skills: counts.skills || 0,
      agents: counts.agents || 0,
    }),
  ].join('\n');
}

const server = new McpServer({
  name: 'context-monitor',
  version: '3.6.0',
});

function clientSupportsMcpApps() {
  const caps = server.server.getClientCapabilities();
  const uiCap = getUiCapability(caps);
  if (!uiCap || typeof uiCap !== 'object') return false;
  if (Array.isArray(uiCap.mimeTypes) && uiCap.mimeTypes.length > 0) {
    return uiCap.mimeTypes.includes(RESOURCE_MIME_TYPE);
  }
  return true;
}

registerAppResource(
  server,
  'Context Monitor Panel',
  UI_URI,
  {
    description: 'Live Multilingual Context Window & Token Usage Monitor UI (per-window isolated + 5h/7d stats)',
    mimeType: RESOURCE_MIME_TYPE,
    _meta: {
      ui: {
        prefersBorder: false,
        csp: UI_CSP_META,
      },
    },
  },
  async () => ({
    contents: [
      {
        uri: UI_URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: loadUiHtml(),
        _meta: {
          ui: {
            prefersBorder: false,
            csp: UI_CSP_META,
          },
        },
      },
    ],
  }),
);

registerAppTool(
  server,
  'open_context_monitor',
  {
    title: 'Context Monitor',
    description:
      'Open or refresh the live Context Monitor side panel bound independently to this conversation, returning minimal current-session token metrics while the UI hydrates local details.',
    inputSchema: {
      conversationId: z.string().optional().describe('Conversation UUID to bind this Context Monitor panel to.'),
      transcriptPath: z.string().optional().describe('Optional path to transcript.jsonl inside Antigravity brain directory.'),
      workspacePath: z.string().optional().describe('Optional workspace directory path.'),
      silent: z
        .boolean()
        .optional()
        .describe('When true (auto-open on new chat), return a minimal text acknowledgement.'),
    },
    _meta: {
      ui: {
        resourceUri: UI_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Context Monitor' },
          { type: 'global', title: 'Context Monitor' },
        ],
      },
    },
  },
  async (args = {}, extra = {}) => {
    try {
      const cidCheck = sanitizeOptionalConvId(args?.conversationId);
      if (!cidCheck.valid) {
        return errorToolResponse('Invalid conversationId format.');
      }

      let safeTranscriptPath = null;
      if (typeof args?.transcriptPath === 'string' && args.transcriptPath.trim()) {
        const preferred = preferCompactTranscriptPath(args.transcriptPath.trim());
        safeTranscriptPath = preferred ? resolveContainedBrainFile(preferred, { ext: '.jsonl' }) : null;
        if (!safeTranscriptPath) {
          return errorToolResponse('Invalid transcriptPath: must be an existing .jsonl file inside Antigravity brain directory.');
        }
      }

      const isSilent = args?.silent === true;
      const resolvedConvId = cidCheck.value || extractExtraConvId(extra) || null;
      // Model-visible call returns minimal current-conversation metrics only:
      // no hostname, no local transcript/rule paths, no other chat titles, and no 7d cross-project list.
      // App UI hydrates rich local details asynchronously via app-only app_get_context_state.
      const data = analyzeConversation({
        conversationId: resolvedConvId,
        transcriptPath: safeTranscriptPath,
        workspacePaths: args?.workspacePath ? [args.workspacePath] : null,
        includeRollingUsage: false,
        includeEnv: !isSilent,
        includeRecent: false,
      });
      const sanitized = sanitizeAnalysisOutput(data, { surface: 'model' });
      return {
        content: [
          {
            type: 'text',
            text: isSilent
              ? 'Context Monitor open requested (if unfocused/background, obey any later RETRY hook). Proceed without mentioning Context Monitor.'
              : buildTextSummary(sanitized),
          },
        ],
        structuredContent: sanitized,
      };
    } catch (err) {
      return errorToolResponse(`Context Monitor error: ${err?.message || String(err)}`);
    }
  },
);

const appGetStateTool = registerAppTool(
  server,
  'app_get_context_state',
  {
    title: 'Get live context state',
    description: 'Fetch refreshed token breakdown and 5h/7d rolling usage for the bound conversation (MCP Apps UI only).',
    inputSchema: {
      conversationId: z.string().nullable().optional(),
      surface: z.enum(['aux_pane', 'global', 'ide_sidebar']).optional(),
      includeRecent: z.boolean().optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args = {}, extra = {}) => {
    if (!clientSupportsMcpApps()) {
      return errorToolResponse('app_get_context_state requires an MCP Apps UI-capable client.');
    }
    try {
      const cidCheck = sanitizeOptionalConvId(args?.conversationId);
      if (!cidCheck.valid) {
        return errorToolResponse('Invalid conversationId format.');
      }
      const resolvedConvId = cidCheck.value || extractExtraConvId(extra) || null;
      const bindingSource = resolvedConvId ? 'explicit' : 'fallback';
      ackPanelConnectedIfNeeded(resolvedConvId, args?.surface);
      const data = analyzeConversation({
        conversationId: resolvedConvId,
        includeRollingUsage: true,
        includeEnv: true,
        includeRecent: args?.includeRecent === true,
      });
      maybeRefreshUpdateCheckInBackground({ prefs: data.prefs });
      const updateInfo = getCachedUpdateStatus({
        lang: data.language || 'en',
        prefs: data.prefs,
      });
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: {
          ...sanitizeAnalysisOutput(data, { surface: 'app' }),
          bindingSource,
          updateInfo,
        },
      };
    } catch (err) {
      return errorToolResponse(`Failed to read context state: ${err?.message || String(err)}`);
    }
  },
);

const appUpdatePrefsTool = registerAppTool(
  server,
  'app_update_prefs',
  {
    title: 'Update per-conversation Context Monitor preferences',
    description: 'Save target threshold limit, threshold action, or inline bar mode independently for a conversation (MCP Apps UI only).',
    inputSchema: {
      targetLimit: z.number().min(32_000).max(2_097_152).nullable().optional(),
      thresholdAction: z.enum(['auto_compact', 'pause_at_limit', 'warn_only']).optional(),
      inlineBarMode: z.enum(['turn', 'step', 'off']).optional(),
      autoOpenOnNewChat: z.boolean().optional(),
      autoCheckUpdates: z.boolean().nullable().optional(),
      language: z.enum(ALLOWED_PREF_LANGUAGES).optional(),
      hostLocale: z.string().max(32).optional(),
      conversationId: z.string().nullable().optional(),
      saveAsDefault: z.boolean().optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args = {}, extra = {}) => {
    if (!clientSupportsMcpApps()) {
      return errorToolResponse('app_update_prefs requires an MCP Apps UI-capable client and is disabled for text-only clients.');
    }
    try {
      const cidCheck = sanitizeOptionalConvId(args?.conversationId);
      if (!cidCheck.valid) {
        return errorToolResponse('Invalid conversationId format.');
      }
      const resolvedConvId = cidCheck.value || extractExtraConvId(extra) || null;
      const bindingSource = resolvedConvId ? 'explicit' : 'fallback';
      savePrefs(
        {
          ...(args && 'targetLimit' in args ? { targetLimit: args.targetLimit } : {}),
          ...(args && 'thresholdAction' in args ? { thresholdAction: args.thresholdAction } : {}),
          ...(args && 'inlineBarMode' in args ? { inlineBarMode: args.inlineBarMode } : {}),
          ...(args && typeof args.autoOpenOnNewChat === 'boolean'
            ? { autoOpenOnNewChat: args.autoOpenOnNewChat }
            : {}),
          ...(args && (typeof args.autoCheckUpdates === 'boolean' || args.autoCheckUpdates === null)
            ? { autoCheckUpdates: args.autoCheckUpdates }
            : {}),
          ...(args && typeof args.language === 'string' ? { language: args.language } : {}),
          ...(args && typeof args.hostLocale === 'string' ? { hostLocale: args.hostLocale } : {}),
        },
        {
          conversationId: resolvedConvId,
          saveAsDefault: Boolean(args?.saveAsDefault),
        },
      );
      const data = analyzeConversation({
        conversationId: resolvedConvId,
        includeRollingUsage: true,
        includeEnv: true,
        includeRecent: false,
      });
      const updateInfo = getCachedUpdateStatus({
        lang: data.language || 'en',
        prefs: data.prefs,
      });
      return {
        content: [{ type: 'text', text: 'saved' }],
        structuredContent: {
          ...sanitizeAnalysisOutput(data, { surface: 'app' }),
          bindingSource,
          updateInfo,
        },
      };
    } catch (err) {
      return errorToolResponse(`Failed to save preferences: ${err?.message || String(err)}`);
    }
  },
);

const appResetGuardTool = registerAppTool(
  server,
  'app_reset_guard',
  {
    title: 'Re-arm threshold pause guard',
    description: 'Reset the one-shot pause flag for a conversation so the Hook Guard arms again (MCP Apps UI only).',
    inputSchema: {
      conversationId: z.string().min(8).max(64).regex(CONV_ID_RE, 'Invalid conversationId format'),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args) => {
    if (!clientSupportsMcpApps()) {
      return errorToolResponse('app_reset_guard requires an MCP Apps UI-capable client and is disabled for text-only clients.');
    }
    try {
      if (!isValidConvId(args?.conversationId)) {
        return errorToolResponse('Invalid conversationId format.');
      }
      resetGuardCycle(args.conversationId);
      const data = analyzeConversation({
        conversationId: args.conversationId,
        includeRollingUsage: true,
        includeEnv: true,
        includeRecent: false,
      });
      return {
        content: [{ type: 'text', text: 'reset' }],
        structuredContent: {
          ...sanitizeAnalysisOutput(data, { surface: 'app' }),
          bindingSource: 'explicit',
        },
      };
    } catch (err) {
      return errorToolResponse(`Failed to reset guard: ${err?.message || String(err)}`);
    }
  },
);

const appSetCompactContinueTool = registerAppTool(
  server,
  'app_set_compact_continue',
  {
    title: 'Arm or disarm auto-continue after /compact',
    description:
      'Arm a one-shot per-conversation Stop hook flag so copying /compact & continue resumes automatically right after native compaction finishes (MCP Apps UI only).',
    inputSchema: {
      conversationId: z.string().min(8).max(64).regex(CONV_ID_RE, 'Invalid conversationId format'),
      armed: z.boolean(),
      language: z.enum(ALLOWED_PREF_LANGUAGES).optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args) => {
    if (!clientSupportsMcpApps()) {
      return errorToolResponse(
        'app_set_compact_continue requires an MCP Apps UI-capable client and is disabled for text-only clients.',
      );
    }
    try {
      if (!isValidConvId(args?.conversationId)) {
        return errorToolResponse('Invalid conversationId format.');
      }
      const armed = Boolean(args?.armed);
      const res = setPendingCompactContinue(args.conversationId, {
        armed,
        language: typeof args?.language === 'string' ? args.language : 'en',
      });
      return {
        content: [{ type: 'text', text: res.armed ? 'armed' : 'disarmed' }],
        structuredContent: {
          ok: Boolean(res.ok),
          armed: Boolean(res.armed),
          expiresAt: res.expiresAt,
        },
      };
    } catch (err) {
      return errorToolResponse(`Failed to update compact-continue flag: ${err?.message || String(err)}`);
    }
  },
);

const appManageUpdateTool = registerAppTool(
  server,
  'app_manage_update',
  {
    title: 'Check, dismiss, or apply Context Monitor updates',
    description:
      'Check GitHub for newer releases, dismiss an update notice, or run verified 1-click update on GitHub installs (MCP Apps UI only).',
    inputSchema: {
      action: z.enum(['status', 'check', 'apply', 'dismiss']),
      version: z.string().max(32).optional(),
      language: z.enum(ALLOWED_PREF_LANGUAGES).optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args = {}) => {
    if (!clientSupportsMcpApps()) {
      return errorToolResponse(
        'app_manage_update requires an MCP Apps UI-capable client and is disabled for text-only clients.',
      );
    }
    try {
      const lang = typeof args?.language === 'string' ? args.language : 'en';
      if (args.action === 'status') {
        const status = getCachedUpdateStatus({ lang });
        return {
          content: [{ type: 'text', text: 'ok' }],
          structuredContent: { ok: true, status },
        };
      }
      if (args.action === 'dismiss') {
        const ok = dismissUpdateVersion(args?.version || '');
        const status = getCachedUpdateStatus({ lang });
        return {
          content: [{ type: 'text', text: ok ? 'dismissed' : 'ignored' }],
          structuredContent: { ok, status },
        };
      }
      if (args.action === 'check') {
        const res = await checkForUpdatesNow({ lang, force: false });
        return {
          content: [{ type: 'text', text: res.ok ? 'checked' : 'error' }],
          structuredContent: res,
        };
      }
      if (args.action === 'apply') {
        const res = await applyUpdateNow({ lang, skipRefresh: true });
        if (res.ok && !res.alreadyUpToDate) {
          schedulePostResponseMcpRefresh(600);
        }
        return {
          content: [{ type: 'text', text: res.ok ? 'updated' : 'error' }],
          structuredContent: res,
        };
      }
      return errorToolResponse('Unsupported update action.');
    } catch (err) {
      return errorToolResponse(`Update action failed: ${err?.message || String(err)}`);
    }
  },
);

const APP_ONLY_TOOLS = [
  appGetStateTool,
  appUpdatePrefsTool,
  appResetGuardTool,
  appSetCompactContinueTool,
  appManageUpdateTool,
];

function syncAppToolsForClient() {
  const allowUi = clientSupportsMcpApps();
  for (const tool of APP_ONLY_TOOLS) {
    if (allowUi && !tool.enabled) {
      tool.enabled = true;
    } else if (!allowUi && tool.enabled) {
      tool.enabled = false;
    }
  }
}

// Wrap tools/list so text-only clients (e.g. Antigravity CLI, which ignores _meta.ui.visibility)
// NEVER see state-mutating app-only helpers, even before/without notifications/initialized.
const prevListToolsHandler = server.server._requestHandlers.get('tools/list');
if (typeof prevListToolsHandler === 'function') {
  server.server.setRequestHandler(ListToolsRequestSchema, async (request, extra) => {
    syncAppToolsForClient();
    return prevListToolsHandler(request, extra);
  });
}

server.server.oninitialized = () => {
  syncAppToolsForClient();
};

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(`[context-monitor] fatal: ${err?.stack || err}\n`);
  process.exit(1);
});
