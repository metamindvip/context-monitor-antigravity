# Architecture — Context Monitor Widget (`v3.4.2`)

This document describes the complete end-to-end architecture of **Context Monitor** (`v3.4.2`) by **Meta Mind** for **Google Antigravity App, Antigravity IDE, and Antigravity CLI** (Windows, macOS, and Linux).

---

## 1. High-level system topology

Context Monitor runs across **4 unified surfaces** sharing the exact same analytics core (`plugin/lib/analyzer.mjs`), 15-language dictionary (`plugin/lib/i18n.mjs`), single-file UI (`ui.html`), and persistent state directory (`PLUGIN_DATA` or `~/.gemini/config/context-monitor-state/`):
1. **Interactive Side Panel & Global Sidebar MCP App (`server/mcp-server.bundle.mjs` + `server/ui.html`, server key `cm` → `context-monitor_cm`)** — live visual dashboard rendered inside Antigravity App's native webview pane via `@modelcontextprotocol/ext-apps` with SEP-1865 capability gating and strict CSP.
2. **Native Antigravity IDE Extension (`ide-extension/dist/extension.cjs` + `ui.html` / `.vsix`)** — always-on zero-token Status Bar + Sidebar Webview (`extensionKind: ["ui"]`, Restricted Mode supported, URI-aware Remote SSH/WSL matching).
3. **Lifecycle Hooks (`hooks/track-context.mjs`)** — zero-token inline chat status bar, App-only Turn-1 auto-open + minimized-window recovery, and per-conversation threshold guidance / one-shot pause guard.
4. **Zero-Dependency Terminal CLI (`cli.mjs`) & `/context` Skill (`skills/context/SKILL.md`)** — live terminal watcher (`--watch`, `--oneline`, `--list`, `--json`) and `/context` slash command.

```mermaid
flowchart TB
  subgraph Host["Google Antigravity App (1..N Open Windows)"]
    W1["Chat Window A\n(e.g. Project Alpha)"]
    W2["Chat Window B\n(e.g. Project Beta)"]
    SP1["Side Panel A\n(ui.html · locked boundConvId A)"]
    SP2["Side Panel B\n(ui.html · locked boundConvId B)"]
  end

  subgraph Brain["Antigravity Read-Only Brain Logs"]
    TR["brain/<convId>/.system_generated/logs/transcript.jsonl"]
    SW["brain/<convId>/.system_generated/swarm/members.json"]
    SA["brain/<convId>/.system_generated/subagents/*.json"]
    CFG["~/.gemini/config/config.json (read-only)"]
  end

  subgraph Plugin["Context Monitor Plugin (v3.4.2)"]
    MCP["server/mcp-server.bundle.mjs\n(Long-lived stdio MCP Server · key: cm)"]
    HK["hooks/track-context.mjs\n(Short-lived Lifecycle Hook)"]
    AN["lib/analyzer.mjs\n(Incremental Parser + Locked State)"]
    ST["PLUGIN_DATA or\n~/.gemini/config/context-monitor-state/\n- prefs.json\n- active.json\n- guard-history.json\n- conv/<convId>.json"]
  end

  W1 & W2 -- "SessionStart / PreInvocation\nPostInvocation / Stop" --> HK
  SP1 & SP2 <-- "MCP Apps JSON-RPC\n(2s focused / 8s unfocused)" --> MCP
  HK --> AN
  MCP --> AN
  AN -- "Read-only (O(1) head/tail + LRU)" --> TR & SW & SA & CFG
  HK -- "Atomic per-conv write" --> ST
  MCP -- "savePrefs / resetGuard only" --> ST
```

---

## 2. Core design pillars

### 2.1 Strict pure-read analytics (`analyzeConversation`)
- `analyzeConversation()` is strictly read-only: 2-second UI polls never mutate the state directory (`$PLUGIN_DATA` or `~/.gemini/config/context-monitor-state/`) on disk.
- Guard cycle recovery (`isGuardCycleActive`) is evaluated purely in memory by checking whether `cycleKey` changed (new `CHECKPOINT` or changed `targetLimit`) or `currentContextTokens < limit * 0.85`.
- Disk writes happen ONLY in:
  - `hooks/track-context.mjs` (`recordHookEvent`, `markInlineBarShown`, `setGuardPaused`, `setGuardSoftGuided`) -> per-conversation `<STATE_DIR>/conv/<convId>.json`
  - Explicit user UI actions (`app_update_prefs` -> `<STATE_DIR>/prefs.json` + bidirectional mirror to `~/.gemini/config/context-monitor-state/prefs.json` when running under `PLUGIN_DATA`; `app_reset_guard` -> `<STATE_DIR>/conv/<convId>.json`).

### 2.2 Per-window and per-conversation isolation
Multiple Antigravity windows (e.g. Project Alpha running `/swarm`, Project Beta chatting normally) stay completely isolated at every layer:
1. **Disk State Isolation:** Volatile hook state lives in `<STATE_DIR>/conv/<convId>.json` (`$PLUGIN_DATA/conv/` for Marketplace or `~/.gemini/config/context-monitor-state/conv/` for GitHub/IDE/CLI, validated by `CONV_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/`, pruned to 60 most recent). Concurrent hooks from 5 open windows never contend on a single file.
2. **Preferences Isolation & Cross-Surface Sync:** `<STATE_DIR>/prefs.json` stores `{ defaults, perConversation, updatedAtMs }`. Editing threshold/action/inline-bar in Window A writes only `perConversation[convA]`. Saving global defaults (`saveAsDefault: true`) updates `defaults` and `convA` without resetting unrelated windows' guard cycles. When `PLUGIN_DATA` is active (Marketplace), `loadPrefs()` compares `updatedAtMs`/`mtimeMs` between `$PLUGIN_DATA/prefs.json` and `~/.gemini/config/context-monitor-state/prefs.json` and `savePrefs()` mirrors to the shared state dir so Standalone IDE and CLI stay bidirectionally synchronized.
3. **Side Panel Binding Isolation:**
   - `app.ts` gates auto-binding on `bootComplete` (after reading `caps?.message`).
   - In Side Panel (`hasConversationSurface === true`), `boundConvId` locks strictly onto the window's `conversationId` (`🔒 Độc lập phiên này`).
   - `ontoolresult` is authoritative; `app_get_context_state` and `app_update_prefs` both call `extractExtraConvId(extra)` on the MCP server to eliminate cross-window fallback races.
   - Global Sidebar view (`hasConversationSurface === false`) follows the latest active **non-child** user conversation unless the user selects a specific chat.
4. **Squad & Guard History Isolation:**
   - `squad` parses ONLY `resolvedConvId`'s own `swarm/members.json`, `subagents/*.json`, and transcript.
   - `guard.history` is strictly filtered to `resolvedConvId` (`[]` when unbound).
   - `listRecentConversations()` filters out child subagent/swarm worker UUIDs so background workers never pollute `#select-conv` or hijack `followLatest`.

### 2.3 Windows atomic persistence (`writeJsonAtomic` and `readJsonSafe`)
Windows raises transient `EPERM`/`EBUSY` on `renameSync` when two processes overlap (antivirus, hooks, MCP server):
- `writeJsonAtomic()` writes to `${filePath}.${pid}.${Date.now()}.${++nonce}.tmp`, retries `renameSync` up to **5×** with synchronous short backoff (`Atomics.wait` on a `SharedArrayBuffer`), **ALWAYS unlinks `tmpPath` in `finally`** on failure, and **NEVER falls back to truncating the target in-place**.
- `readJsonSafe()` strips UTF-8 BOM (`\uFEFF`) and retries up to **3×** on `EBUSY`/`EPERM`/`SyntaxError`.
- `savePrefs()` uses a strict read check: if an existing `prefs.json` fails to parse, it **throws an error instead of overwriting** user preferences with empty defaults.

---

## 3. Data analysis pipeline (`plugin/lib/analyzer.mjs`)

### 3.1 Real token measurement and exact breakdown
- **Source of truth:** `PLANNER_RESPONSE` steps in compact `transcript.jsonl` (always preferred over 2–3× larger `transcript_full.jsonl` via `preferCompactTranscriptPath()`).
- **Active context:** `currentContextTokens = lastNonZeroPlanner.input_tokens + lastNonZeroPlanner.cache_read_tokens`. Zero-context errored/in-flight steps (`ctxTok === 0`) are ignored so context never flashes to `0`.
- **CHECKPOINT awareness:** Native `CHECKPOINT` steps (and implicit >35% drop heuristics above 60K) reset dynamic accumulators (`estUserTokens`, `estAssistantTokens`, `estMcpToolTokens`, `estSysToolTokens`) and increment `cycleIndex`. `CHECKPOINT` output tokens are included in `cumulativeOutputTokens` and 5h/7d rolling totals.
- **Exact-sum breakdown:**
  - `lastDeltaTokens = Math.max(0, lastNonZeroPlanner.deltaTokens)` (capped at `currentContextTokens`) — immune to cache-miss collapse!
  - Static pools (`Rules` capped at `20_000`, `Skills`, `Agents`, `MCP schema`) stay 1:1 with the Environment scan.
  - Dynamic pools scale cleanly so `sum(active breakdown rows) === currentContextTokens` **to the exact integer**.
  - The 8% compaction buffer (`buffer`) is shown ONLY at the native model ceiling (`!prefs.targetLimit`) and clamped in the bar to `Math.min(buffer, remainingRoom)` so the stacked bar never exceeds `100%`.

### 3.2 Ground-truth `/swarm` and subagent live engine (`buildSquadState`)
```mermaid
flowchart LR
  M["swarm/members.json\n(authoritative roster,\nconversation_id, wake_mode,\nkilled, applied_model)"] --> MERGE
  S["subagents/*.json\n(role, state, workspaceUris)"] --> MERGE
  T["Parent transcript.jsonl\n(JSON swarm/subagent calls,\nbriefs, task summaries)"] --> MERGE
  MERGE["Unified Squad Builder\n(deduped by conversationId,\ncoordinator excluded)"] --> CHILD["inspectSubagentTranscriptCached()\n(LRU 64 · real steps, ctx bar,\npost_message / swarm_wait / send_message)"]
  CHILD --> OUT["squad { mode, activeCount,\nwaitingCount, doneCount, killedCount,\nmembers[] }"]
```
- Recognizes `post_message` (`[done]` prefix -> `done`) and `swarm_wait` (-> `waiting`), plus `send_message` / empty `tool_calls` for subagents, plus wakeup resets when a waiting worker receives a new turn.
- Archived old transcripts (>90s–5m idle) never falsely pulse as `working`.
- Immune to terminal stdout echoes (no blind FIFO tool-queue shifting; checks real tool call context and structured JSON keys).

### 3.3 Universal model formatter and Orchestrator detector
- **`getModelMeta(rawModel, observedMaxTokens)`:**
  - Strips any provider path prefix via last `/` (`publishers/google/models/...`, `openai/...`).
  - Strips date suffixes (`-YYYYMMDD`, `-YYYY-MM-DD`, `-preview-MM-DD`) **before** trailing effort qualifiers (`xhigh` → `XHigh`, `high`, `medium`, `low`, `max`, `thinking`, `minimal`).
  - Merges version pairs (`3-1` → `3.1`, `4-6` → `4.6`), handles multi-word names (`gemini-3.5-flash-lite`, `gemini-5-oxygen-ultra-xhigh`), explicit context suffixes (`-1m`, `-2m`), and brand casing (`GPT-5.4`, `DeepSeek`).
  - Empirically calibrated default ceilings: Gemini 4 family (`neon|carbon|hydrogen|argon`) = `512_000`; other Gemini = `1_048_576`; `gpt-4.1` = `1_048_576`; `gpt-5` = `400_000`; Claude / `o[1-9]` = `200_000`.
  - **Adaptive ceiling:** Expands upward ONLY when `observedMaxTokens > contextWindow * 1.18` (prevents minor pre-compaction overshoots like `512,013` from falsely doubling `512K` → `1M`).
- **`detectOrchestratorState()`:**
  - Mode A (`multi_model`): Intra-turn model handoffs (`Planner → Executor`, plus `extraModels` for 3+ tiers) when `settingsHintTurn <= latestHandoffTurn`; clears cleanly if user switches off on a later turn (`settingsHintTurn > latestHandoffTurn`).
  - Mode B (`composite`): Composite model ID containing `orchestrator` (e.g. `gemini-pro-orchestrator-neon`) or active `Orchestrator (...)` settings hint.

### 3.4 Advanced analytics (`v2.4.0`–`v3.0.0`)
- **Top Token Eaters (`topSteps`):** Top 5 heaviest positive deltas in the current checkpoint cycle with causal attribution (`Đọc <file>`, `Sửa <file>`, `Lệnh: <summary>`, `Prompt: "..."`), skipping trivial UI-only tools (`update_focus`, `update_steps`).
- **Burn-Rate Forecast (`forecast`):** Median-blended trimmed mean over the last up to 8 positive deltas so one large file read doesn't swing ETA wildly.
- **Cache Health (`cacheHealth`):** Requires actual cached-prefix shrink (`cur.cacheReadTokens < prev.cacheReadTokens * 0.85`), suppresses expected Orchestrator planner↔executor switches, uses 180s idle TTL threshold, and tracks cumulative cache tokens saved.
- **5h / 7d Rolling Usage (`computeRollingUsage`):** Aggregates across `BRAIN_DIRS` (preferring compact `transcript.jsonl` with `transcript_full.jsonl` fallback), tolerates `-120s` NTP clock skew, includes `CHECKPOINT` tokens, excludes child worker dirs from `conversations` count while attributing their tokens to their **parent conversation's project**.

---

## 4. Caching and performance architecture

| Cache / Mechanism | Strategy | Cap / TTL | Measured Impact |
|---|---|---|---|
| `preferCompactTranscriptPath` | Uses `transcript.jsonl` over `transcript_full.jsonl` | Always | 2–3× smaller files |
| `quickReadTranscriptHeader` | `openSync`/`readSync` head 16KB + tail 64KB + `(mtimeMs, size)` cache | LRU 100 | **O(1)** on 100MB logs (`5.5 ms` warm) |
| `BRAIN_DIRS` listing cache | Caches directory scan & mtimes | TTL 8s | Avoids 200–1000× `statSync` every 2s |
| `transcriptParseCache` | Full structured parse cached by `(mtimeMs, size)` | LRU 16 | Instant on unchanged polls |
| `usageFileCache` | Stores ONLY last-7d entries per file by `(mtimeMs, size)` | LRU 600 | Zero thrashing even with heavy `/swarm` |
| `subagentInspectCache` | Child transcript telemetry by `(mtimeMs, size)` | LRU 64 | `<1 ms` per unchanged worker |
| `envCache` | Normalized lowercase Windows path keys; single `config.json` read | LRU 16, TTL 15s | Avoids 204 `SKILL.md` re-reads |
| Hook fast-path | `includeEnv: false, includeRollingUsage: false` | Per hook | **`3.3–4.4 ms`** JS (`~93 ms` cold child) |

---

## 5. Smooth Side Panel UI architecture (`plugin/ui-src/`)

```mermaid
sequenceDiagram
  participant User
  participant UI as app.ts (Side Panel Webview)
  participant MCP as mcp-server.mjs

  Note over UI: boot() connects MCP App & reads caps?.message -> bootComplete = true
  MCP-->>UI: ontoolresult (authoritative) -> reqEpoch++, boundConvId locked
  loop Every 2s (focused) / 8s (unfocused)
    UI->>MCP: app_get_context_state({ conversationId: boundConvId })
    MCP-->>UI: structuredContent (pure-read ~16-29ms)
    alt Stale epoch OR mismatched convId
      UI->>UI: Discard response
    else Unchanged payload fingerprint
      UI->>UI: Update #rel-time text only (0 DOM rebuild)
    else User interacting (select/input focus, pointerdown, selection)
      UI->>UI: Queue in pendingRenderData -> flush on blur/change/pointerup
    else Safe to render
      UI->>UI: Save scrollY & .squad-list scrollTop -> render -> restore scroll
    end
  end
  User->>UI: Change limit / action / conversation
  UI->>UI: reqEpoch++ (cancels any in-flight poll)
  UI->>MCP: app_update_prefs({ ..., conversationId })
  MCP-->>UI: Updated state (or error toast + revert on failure)
```

- **Zero DOM thrashing:** Fingerprint comparison skips identical renders; interaction guard prevents `<select>` popups from closing or `#cmd-copy-box` selections from vanishing.
- **Sticky toast (`#toast-host`):** Lives outside `#root`, so Copy/Save/Error notifications are always visible at the top without hiding critical threshold banners.
- **Responsive & Accessible:** Full `[data-theme="light"]` + `prefers-color-scheme: light` WCAG-AA palette, `flex-wrap: wrap` + `@media (max-width: 340px)` narrow-panel stacking, scrollable `.squad-list` (`max-height: 280px`), `:focus-visible` outlines, hex color regex + status allowlist + `esc()` including `'` + `</script` build escaping.
