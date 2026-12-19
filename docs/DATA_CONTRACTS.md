# Data contracts and schemas — Context Monitor (`v3.6.0`)

Authoritative specification of all internal payloads, MCP interfaces, hook protocols, and persistent state files.

---

## 1. `analyzeConversation(options)` contract (`plugin/lib/analyzer.mjs`)

### Input options
```js
analyzeConversation({
  conversationId = null,     // Optional UUID (validated against CONV_ID_RE)
  transcriptPath = null,     // Optional path (final file constrained inside BRAIN_DIRS)
  workspacePaths = null,     // Optional string[] override
  includeRollingUsage = true,// false in hooks for fast-path speed
  includeEnv = true,         // false in hooks (skips SKILL.md reads)
  includeRecent = true,      // false on model/idle polls; true on-demand when opening chat switcher
})
```

### Return payload (`ContextPayload`)
```ts
{
  ok: true,
  hasData: boolean,                // true if >=1 PLANNER_RESPONSE exists
  hostName: string,
  conversationId: string | null,
  title: string,
  transcriptPath?: string,
  workspacePaths: string[],
  workspaceName: string,
  workspaceParent: string,

  model: {
    id: string,
    displayName: string,           // Pretty name or "Orchestrator (...)"
    shortName: string,
    effort: string,                // e.g. "XHigh", "High", "Thinking"
    contextWindow: number,         // Stabilized shared window if Orchestrator
    isOrchestrator: boolean,
    isCompositeOrchestrator?: boolean
  },

  orchestrator: null | {
    active: true,
    mode: 'composite' | 'multi_model',
    settingsLabel: string,
    planner: ModelMeta,
    executor: ModelMeta | null,
    extraModels: Array<ModelMeta & { steps: number }>,
    activeRole: 'planner' | 'executor' | 'specialist' | 'orchestrator',
    activeModelId: string,
    plannerSteps: number,
    executorSteps: number,
    handoffs: number,
    subagentCalls: number,
    sharedContextWindow: number,
    displayName: string
  },

  prefs: {
    targetLimit: number | null,    // null = auto (model max), or 32_000..2_097_152
    thresholdAction: 'auto_compact' | 'pause_at_limit' | 'warn_only',
    inlineBarMode: 'turn' | 'step' | 'off',
    autoOpenOnNewChat: boolean,    // global: true = auto-open side panel on Turn 1 of every new root chat
    isCustomForConversation: boolean
  },

  rollingUsage: null | {
    last5h: RollingWindowBucket,   // includes byProject[] & byModel[] (top 5 + Khác)
    last7d: RollingWindowBucket,
    computedAt: string             // ISO timestamp
  },

  forecast: {
    sampleSteps: number,
    avgDeltaPerStep: number,
    stepsToTarget: number | null,
    stepsToModelLimit: number | null
  },

  topSteps: Array<{
    stepIndex: number,
    causeStepIndex: number,
    deltaTokens: number,
    contextAfter: number,
    percentOfLimit: number,
    label: string,
    createdAt: string
  }>,

  cacheHealth: {
    totalCacheReadTokens: number,
    totalFreshInputTokens: number,
    sessionAvgHitRate: number,
    dropCount: number,
    latestDropActive: boolean,
    lastDrop: null | {
      stepIndex: number,
      createdAt: string,
      prevHitRate: number,
      curHitRate: number,
      freshSpikeTokens: number,
      reason: string
    }
  },

  squad: {
    mode: 'none' | 'subagents' | 'swarm' | 'mixed',
    swarmTitle: string,
    totalCount: number,
    activeCount: number,
    waitingCount: number,
    doneCount: number,
    killedCount: number,
    totalActiveTokens: number,
    totalCacheReadTokens: number,
    totalProcessedTokens: number,
    totalSteps: number,
    members: Array<{
      id: string,
      kind: 'subagent' | 'swarm',
      name: string,
      role: string,
      typeName: string,
      taskSummary: string,
      workspaceMode: string,
      status: 'working' | 'waiting' | 'done' | 'killed',
      statusLabel: string,
      currentActivity: string,
      model: string,
      steps: number,
      toolCalls: number,
      inputTokens: number,
      cacheReadTokens: number,
      outputTokens: number,
      activeTokens: number,
      totalProcessedTokens: number,
      currentContextTokens: number,
      contextWindow: number,
      contextPercent: number,
      durationMs: number,
      lastUpdatedAt: string
    }>
  },

  sessionStats: {
    durationMs: number,
    combinedActiveTokens: number,  // Main (fresh in + out) + Squad activeTokens
    mainActiveTokens: number
  },

  guard: {
    thresholdExceeded: boolean,    // false while awaitingPostCheckpoint is true
    cycleKey: string,              // "cp:<lastExplicitCheckpointStepIndex>:lim:<targetLimit>"
    activePause: null | {
      cycleKey: string,
      limit: number,
      pausedAt?: number,
      pausedAtIso?: string,
      pausedTokens?: number,
      softGuidedAt?: number,
      softGuidedAtIso?: string,
      softGuidedTokens?: number
    },
    history: GuardHistoryItem[]    // Strictly filtered to resolvedConvId ([] when unbound)
  },

  checkpoints: Array<{
    stepIndex: number,
    createdAt: string,
    beforeTokens: number,
    afterTokens: number | null,
    summaryTokens: number,
    kind: 'checkpoint' | 'implicit_drop',
    implicit?: boolean
  }>,

  modelSwitches?: Array<{
    stepIndex: number,
    createdAt: string,
    fromModel: string,
    toModel: string,
    beforeTokens: number,
    afterTokens: number
  }>,

  exact: {
    currentContextTokens: number,
    lastInputTokens: number,
    lastCacheReadTokens: number,
    lastOutputTokens: number,
    cumulativeOutputTokens: number,
    cacheHitRate: number,
    effectiveLimit: number,
    usedPercent: number,
    modelUsedPercent: number,
    overLimit: boolean,
    awaitingPostCheckpoint: boolean,
    currentCycleHasMeasurement: boolean,
    preCheckpointTokens: number | null,
    userTurns: number,
    plannerTurns: number,
    toolCalls: number,
    mcpToolCalls: number,
    sysToolCalls: number
  },

  breakdown: Array<{
    key: 'messages'|'mcp'|'sys_tools'|'checkpoint'|'sys_prompt'|'skills'|'agents'|'rules'|'last_delta'|'buffer'|'free',
    label: string,
    color: string,                 // Validated hex (#RRGGBB)
    tokens: number,
    percent: number,
    inBar: boolean,
    exact: boolean
  }>,

  turnHistory: TurnStep[],         // Last 20 planner steps
  env: { rules, rulesTotalTokens, rulesBudget, skills, agents, mcpServers, enabledPluginsCount },
  recentConversations: RecentConv[], // Top 15 real user chats (child workers excluded!)
  updatedAt: string
}
```

---

## 2. MCP server interface (`plugin/server/mcp-server.mjs` → bundled `mcp-server.bundle.mjs`)

- **Server identity:** `name: 'context-monitor'`, `version: '3.6.0'`, MCP server key `'cm'` (namespaced server: `context-monitor_cm`, tool prefix `mcp_context-monitor_cm_` = 23 chars, passes `agy plugin validate --strict`), transport: `StdioServerTransport`.
- **UI Resource:** `ui://context-monitor/panel.html` (`RESOURCE_MIME_TYPE`, `_meta.ui: { prefersBorder: false, csp: { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] } }`), reads `plugin/server/ui.html` (or `process.env.CONTEXT_MONITOR_UI_HTML`). On read failure returns a fixed static HTML error page (no `err.message` interpolation).
- **SEP-1865 Capability Gating:** Inspects `getUiCapability(server.server.getClientCapabilities())`. Text-only clients (e.g. Antigravity CLI) see ONLY read-only `open_context_monitor` in `tools/list`, and calls to `app_get_context_state`, `app_update_prefs`, or `app_reset_guard` are rejected with `isError: true`.

| Tool Name | Visibility | Input Validation | Behavior |
|---|---|---|---|
| `open_context_monitor` | Model + App (`aux_pane` + `global` entrypoints) | `conversationId?` (`CONV_ID_RE`), `transcriptPath?` (validated on final resolved file inside `BRAIN_DIRS`), `workspacePath?`, `silent?` (bool) | Returns a strict 10-key allowlist via `sanitizeAnalysisOutput(data, { surface: 'model' })`: `ok`, `minimal: true`, `hasData`, `language`, `conversationId`, `workspaceName`, `model: { displayName, contextWindow }`, numeric `exact` counters, integer `counts`, `updatedAt`. Omits `title`, `turnHistory`, `topSteps`, `squad`, `env`, `prefs`, `guard`, `hostName`, local paths, and `recentConversations`. App UI detects `minimal: true` and immediately hydrates via `app_get_context_state`. |
| `app_get_context_state` | App-only (`visibility: ['app']`, requires MCP Apps capability) | `conversationId?` (nullable, `CONV_ID_RE`), `surface?` (`aux_pane` \| `global` \| `ide_sidebar`), `includeRecent?` (bool, default `false`) | Records durable one-shot `panelConnectedAt` ONLY when `surface === 'aux_pane'`. Returns pure-read `sanitizeAnalysisOutput(data, { surface: 'app' })` (`recentConversations` populated only when `includeRecent: true`). |
| `app_update_prefs` | App-only (requires MCP Apps capability) | `targetLimit?` (`null` or `32_000..2_097_152`), `thresholdAction?`, `inlineBarMode?`, `autoOpenOnNewChat?` (bool, global), `language?` (`auto` + 15 codes), `hostLocale?`, `conversationId?`, `saveAsDefault?` | Saves prefs under cross-process lock (`withStateLock('prefs')`) with prototype-safe maps (`Object.create(null)` + `Object.hasOwn`). Rejects `__proto__`/`constructor`/`prototype`. |
| `app_reset_guard` | App-only (requires MCP Apps capability) | `conversationId` (required `CONV_ID_RE`) | Clears one-shot `guardCycle` under cross-process lock in `conv/<convId>.json`, returns updated sanitized `structuredContent`. |
| `app_set_compact_continue` | App-only (requires MCP Apps capability) | `conversationId` (required `CONV_ID_RE`), `armed` (bool), `language?` | Arms or disarms one-shot 15-minute `pendingCompactContinue` flag consumed by `Stop` hook right after native `CHECKPOINT`. |
| `app_manage_update` | App-only (requires MCP Apps capability) | `action` (`status` \| `check` \| `apply` \| `dismiss`), `version?`, `language?` | Checks GitHub release metadata (`raw.githubusercontent.com`), dismisses a version notice, or runs verified user-confirmed 1-click update on GitHub-installed copies (refused on Marketplace/dev installs). |

All 6 handlers are wrapped in `try/catch` and return structured MCP error responses (`isError: true`) on validation or I/O failures without crashing the stdio server.

---

## 3. Lifecycle hook contract (`plugin/hooks/track-context.mjs`)

- **Registered events (`plugin/hooks.json`):** `SessionStart`, `PreInvocation`, `PostInvocation`, `Stop` (dual-OS zero-chmod launcher invoking `bin/run-node.cmd` on Windows `cmd /c` and `sh bin/run-node.sh` on Unix `sh -c`, `timeout: 10`; installed GitHub copies are further pinned per-OS by `install.mjs`).
- **Stdin:** JSON hook payload read with a **3-second safety timeout**.
- **Authoritative Role Classification:** Uses Antigravity `v2.38.0+` / `v2.42.0` hook `rootConversationId` first for O(1) child subagent/workflow detection (and Turn-1 root-chat confirmation before transcript flush), followed by parent metadata across all brain dirs (even when child transcript starts with `USER_INPUT` or active window changed), then `SYSTEM_MESSAGE` markers (never raw user prompts), then `USER_INPUT`; fails safe (no `terminate`, no `active.json` hijack) when role is ambiguous.
- **Host Surface Gating:** Turn-1 Auto-Open & minimized-window retry run ONLY on Antigravity App (`aux_pane`), skipping `antigravity-ide/` (uses native IDE sidebar) and `antigravity-cli/` (text-only).
- **Post-Checkpoint Safety:** After an explicit `CHECKPOINT` event with no positive planner measurement in the new cycle yet, `guard.thresholdExceeded` stays `false` until the first positive planner of the new cycle arrives.
- **Stdout:** Always valid JSON terminated by `\n`:
  - `{}` — no-op (always returned for `SessionStart`, `Stop`, child subagent/swarm conversations, or ambiguous/empty payloads).
  - `{ injectSteps: [{ systemMessage: { systemMessage: '[Context Monitor Auto-Open] ...' } }] }` (Turn 1) or `[Context Monitor Auto-Open RETRY #N] ...` (unmounted recovery) — triggers `context-monitor_cm` / `open_context_monitor({ conversationId, silent: true })` with NO `workspacePath` and NO `metadata`.
  - `{ injectSteps: [{ systemMessage: { systemMessage: '', metadata: { user_markdown } } }] }` — zero-token inline status bar (`PostInvocation` / `PreInvocation`).
  - `{ injectSteps: [{ systemMessage: { systemMessage: '...' } }] }` — soft guidance in `auto_compact` mode (never terminates; omits `metadata`).
  - `{ injectSteps: [{ errorMessage: { userMessage } }], terminationBehavior: 'terminate' }` — one-shot pause in `pause_at_limit` mode (ONLY when verified parent, `invocationNum >= 1`, `!awaitingPostCheckpoint`, strictly once per explicit checkpoint cycle).

---

## 4. Unified persistent state layout

Resolved consistently across App, Marketplace, CLI, and IDE in priority order: `CONTEXT_MONITOR_STATE_DIR` → host `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` (with bidirectional `prefs.json` sync against `~/.gemini/config/context-monitor-state/prefs.json` using monotonic `updatedAtMs`) → `~/.gemini/config/context-monitor-state/` (with read-only fallback from legacy `v3.4.0` `~/.gemini/config/plugins/context-monitor/.state/` and SHA-256-verified preservation during default uninstall):

| File | Scope | Contents |
|---|---|---|
| `prefs.json` | Global + Per-chat map | `{ defaults: PrefBlock, perConversation: { [convId]: PrefBlock } }` (cross-process locked, LRU cap 60) |
| `active.json` | Global pointer | `{ activeConversationId, updatedAtMs }` (cross-process locked, updated only by verified non-child user chats) |
| `conv/<convId>.json` | Per-chat metadata | Structural hook metadata, `autoOpen*`, `panelConnectedAt`, `guardCycle`, `lastInlineBarKey` (NO raw `lastUserInput` stored; LRU cap 60) |
| `guard-history.json` | Guard log | Last 40 threshold guard events (cross-process locked; filtered by `conversationId` on read) |
| `.locks/*.lock` | Transient locks | Exclusive inter-process lock files removed automatically after each write |

---

## 5. Antigravity host files read (read-only)

1. `<brain>/<convId>/.system_generated/logs/transcript.jsonl` (preferred) / `transcript_full.jsonl` (fallback)
2. `<brain>/<convId>/.system_generated/swarm/members.json` (authoritative `/swarm` roster)
3. `<brain>/<convId>/.system_generated/subagents/*.json` (authoritative subagent metadata)
4. `%USERPROFILE%\.gemini\config\config.json` (disabled plugin list — read-only, NEVER modified)
5. Rules / Skills / Agents / MCP config files across `~/.gemini/`, enabled plugins, and active workspace `.agents/` / `.agent/`
