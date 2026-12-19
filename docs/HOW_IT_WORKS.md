# How Context Monitor works — technical and multilingual guide (`v3.5.1`)

**English** | [Tiếng Việt](vi/HUONG_DAN_CHI_TIET.md)

This guide explains how Context Monitor reads data, computes token metrics, isolates concurrent windows, localizes across 15 languages, coordinates `/compact & continue`, and enforces security and privacy boundaries inside Google Antigravity.

---

## 1. End-to-end telemetry pipeline

Context Monitor never intercepts LLM network traffic and never calls external APIs. Instead, it acts as a **pure read-only local observer** of the structured logs Google Antigravity already writes to your disk:

1. **Transcript Discovery & Containment (`plugin/lib/analyzer.mjs`):**
   - Inspects only Antigravity's three brain roots:
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Always prefers compact `transcript.jsonl` over `transcript_full.jsonl` (2–3× smaller).
   - Every candidate path is validated on the **final resolved file** using `fs.realpathSync()` containment with real filesystem case-sensitivity checking; symlinks or Windows junctions pointing outside those brain roots are rejected.
2. **Incremental Byte-Offset Parsing (`parseTranscriptCached`):**
   - Each parsed transcript is cached by `(mtimeMs, size, ino)` plus `committedTailBuf` and `midBuf` fingerprints.
   - When Antigravity appends new turns to a long conversation, the parser seeks directly to the last committed newline byte offset and decodes **only the newly appended bytes** (typically `~4–6 ms` even on an 8.6 MB / 14,000-line log). If a file is truncated or rewritten in-place, the cache detects the mismatch and performs a clean full parse.
3. **Exact Context Occupancy Formula:**
   - Finds the most recent `PLANNER_RESPONSE` step with positive context (`input_tokens + cache_read_tokens > 0`; transient `0`-token errored/in-flight steps are ignored so the gauge never flickers to `0`).
   - Exact active context window usage:
     - `currentContextTokens = lastInputTokens + lastCacheReadTokens`
     - `cacheHitRate = (lastCacheReadTokens / currentContextTokens) * 100`
     - `usedPercent = (currentContextTokens / effectiveLimit) * 100`
4. **Exact-Sum Category Breakdown & `CHECKPOINT` Reset:**
   - Static environment overhead (`Rules` measured 1:1 from `GEMINI.md` / `AGENTS.md` / `.agents/rules/` capped at Antigravity's `20K` budget, plus `Skills`, `Custom Agents`, `System Prompt`, and `MCP` schemas) is kept unscaled.
   - Dynamic categories (`Messages`, `MCP Tools`, `System Tools`, `Checkpoint Summary`, and `Since Last Update`) scale smoothly so that the sum of all active breakdown rows equals `currentContextTokens` to the exact integer.
   - When Antigravity writes a native `CHECKPOINT` step (or an inferred `> 35%` drop above `60K`), dynamic accumulators reset cleanly and `cycleIndex` advances. Until the first positive planner measurement of the new cycle arrives, `awaitingPostCheckpoint = true` protects you from stale pre-checkpoint alerts.
   - When using the native model ceiling (`targetLimit === null`), an **8% compaction reserve buffer** is displayed and clamped to `remainingRoom` so the stacked bar never overflows `100%`.

---

## 2. Universal model formatter and Orchestrator detection

Instead of relying on a fragile static list of model IDs, `getModelMeta(rawModel, observedMaxTokens)`:
- Strips any provider path prefix (`publishers/google/models/...`, `openai/...`).
- Strips date suffixes (`-YYYYMMDD`, `-YYYY-MM-DD`, `-preview-MM-DD`) **before** extracting effort qualifiers (`xhigh` → `XHigh`, `high`, `medium`, `low`, `max`, `thinking`, `minimal`).
- Normalizes version numbers (`3-1` → `3.1`, `4-6` → `4.6`) and brand casing (`Gemini`, `Claude`, `GPT`, `DeepSeek`).
- Applies empirically calibrated default windows (`Gemini 4` family `neon/carbon/hydrogen/argon` = `512K`, other Gemini = `1M`, `GPT-4.1` = `1M`, `GPT-5` = `400K`, `Claude` / `o1..o9` = `200K`) with an **adaptive ceiling guard** that expands only when `observedMaxTokens > contextWindow * 1.18` (so minor pre-compaction overshoots like `512,013` never falsely double `512K` to `1M`).
- **Orchestrator Detection (`detectOrchestratorState`):** Detects both composite Orchestrator IDs and intra-turn multi-model handoffs (`Planner → Executor`, plus 3+ specialist models), stabilizing the shared window and counting handoffs/turns accurately.

---

## 3. Live subagent and `/swarm` command center

`buildSquadState()` combines three authoritative local sources inside the active conversation's brain directory:
1. `.system_generated/swarm/members.json` (authoritative `/swarm` roster, `conversation_id`, `wake_mode`, `killed`, `applied_model` — excluding `coordinator`).
2. `.system_generated/subagents/*.json` (authoritative subagent roles, states, and workspace URIs).
3. Structured JSON tool calls in the parent transcript (for task briefs and human-readable summaries).

Each child agent's transcript is inspected via an LRU-64 cache (`inspectSubagentTranscriptCached`) to display:
- Real live status (`Running`, `Waiting`, `Done`, `Stopped`) recognizing `post_message` (`[done]`), `swarm_wait`, `send_message`, and wakeup resets.
- Current action, model, turns, duration, child context window progress bar, and combined team active tokens.
- **Zero-Interference Guard Guarantee:** `classifyConversationRole()` checks parent-child registration across all brain directories **before** inspecting `USER_INPUT`, guaranteeing child subagents and `/swarm` workers are never blocked by user threshold guards and never pollute the conversation switcher.

---

## 4. Turn-1 auto-open, minimized-window recovery, and isolation

### Turn-1 auto-open (Antigravity App only)
- When `Auto-open on new chat` is ON (global default `true`), `hooks/track-context.mjs` fires once on `PreInvocation (invocationNum === 0)` of a brand-new root chat in **Antigravity App** (explicitly skipping Antigravity IDE, Antigravity CLI, child subagents, `/swarm` workers, and explicit `/context` prompts).
- It injects a pure `systemMessage` (with **zero `metadata`** to avoid Antigravity's `ScrubInternalFields` reflection drop bug — Boundary F) instructing the model to call `open_context_monitor({ conversationId, silent: true })` in parallel with its first tool batch.
- Because `silent: true` returns a minimal ~10-key response in `~2–5 ms`, the Side Panel opens instantly and hydrates full diagnostics asynchronously via app-only `app_get_context_state`.

### Minimized-window recovery
- If you minimize the Antigravity window immediately after sending Turn 1, the host skips opening `aux_pane`.
- The first time `ui.html` actually mounts in `surface: 'aux_pane'`, `mcp-server.mjs` records a one-shot `panelConnectedAt` timestamp in `conv/<id>.json`.
- If `panelConnectedAt` remains unset, `hooks/track-context.mjs` retries silently with progressive backoff (`30s → 60s → 2m → 4m → 8m`, capped at 6 in-turn / 8 total user-turn attempts). Once the panel connects once, retries stop permanently so closing the tab (`×`) is always respected.

### Per-window and manual `+` isolation
- Every Side Panel instance locks independently to its own `boundConvId` (`This chat`) and saves per-chat overrides in `prefs.json { defaults, perConversation }`.
- All concurrent writes (`prefs.json`, `active.json`, `guard-history.json`, `conv/<id>.json`) are protected by cross-process file locks (`withStateLock`) and Windows-safe atomic renames (`writeJsonAtomic` with 5× `EPERM/EBUSY` retry and guaranteed `.tmp` cleanup).
- If you reopen the Side Panel manually via `+ → Context Monitor` (which Antigravity invokes with empty arguments `{}`), the server tags `bindingSource: 'fallback'`. Instead of silently locking onto another project's chat, the UI switches to `Auto-follow latest`, preloads recent chats, and shows a 1-line prompt to select your chat or type `/context`.

---

## 5. How `Copy /compact & continue` works

Testing on Antigravity App showed that:
- Pasting `"/compact "` (with a trailing space), `"/compact <instruction>"`, or `"<instruction> /compact"` prevents or bypasses Antigravity's native `compact` slash-command chip (no compaction runs).
- Pasting exact **`/compact`** (8 characters, no trailing space) immediately opens the blue `compact` popup (`Enter` selects chip → `Enter` submits → triggers native `CHECKPOINT` compaction).

Therefore:
1. Clicking **`Copy /compact & continue`** copies exact `/compact` to your clipboard AND calls app-only `app_set_compact_continue({ conversationId, armed: true, language })`, arming a 15-minute one-shot flag in `conv/<id>.json`.
2. Clicking **`Compact /stop`** copies exact `/compact` and disarms any armed continuation.
3. After you press `Ctrl+V` (`⌘V`) → `Enter` → `Enter` and Antigravity completes `CHECKPOINT`, Antigravity fires the `Stop` lifecycle hook.
4. `hooks/track-context.mjs` verifies `explicitCheckpoints > baseline` and `awaitingPostCheckpoint === true`, atomically consumes the one-shot flag, and returns `{"decision": "continue", "reason": "<localized resume instruction>"}` — cleanly resuming your task automatically right after compaction!

---

## 6. Deep dive: 15-language multilingual architecture (`plugin/lib/i18n.mjs`)

The entire localization engine lives in a single zero-dependency ESM module (`plugin/lib/i18n.mjs`) shared identically by:
- Browser UI bundle (`plugin/ui-src/app.ts` → `plugin/server/ui.html`)
- MCP Server & `/context` summary (`plugin/server/mcp-server.mjs`)
- Lifecycle Hooks (`plugin/hooks/track-context.mjs`)
- Native Antigravity IDE Extension (`ide-extension/src/extension.mjs`)
- Terminal CLI (`plugin/cli.mjs`)

### Locale resolution order
1. **Explicit CLI flag** (`cli.mjs --lang <code>`) — CLI only.
2. **Saved user preference** (`prefs.json` → `defaults.language`, if set to one of the 15 explicit language codes).
3. **Auto-Sync (`language: "auto"`):** Reads `hostContext.locale` (Antigravity App) or `vscode.env.language` (Antigravity IDE), strips encoding/modifiers, handles BCP-47 Chinese script/region subtags (`tw`/`hk`/`mo`/`hant` → `zh-TW`; all other `zh*` → `zh-CN`), and matches base language codes (`en`, `vi`, `id`, `de`, `es`, `fr`, `it`, `pl`, `pt`, `hi`, `th`, `ja`, `ko`).
4. **Default Fallback:** **English (`en`)**.

### Localized number and unit formatting
- **Vietnamese (`vi`, `usesVNUnits: true`):** Uses comma decimal separators and Vietnamese magnitude abbreviations (`N` = nghìn / thousand, `Tr` = triệu / million, `Tỷ` = tỷ / billion), e.g., `328,4 N`, `1,48 Tr`, `64,1%`.
- **All other 14 languages (`usesVNUnits: false`):** Uses dot decimals and universal SI-style compact units (`K`, `M`, `B`), e.g., `328.4K`, `1.48M`, `64.1%`, while exact integer tooltips use each language's native `Intl.NumberFormat` locale (`en-US`, `de-DE`, `ja-JP`, `fr-FR`, etc.).

---

## 7. Security, CSP, and unified local state

- **Strict CSP:** `_meta.ui.csp` declares empty allowlists (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`). Standalone `ui.html` embeds a build-time SHA-256 script hash; Antigravity IDE replaces it with a per-render cryptographic nonce (`localResourceRoots: []`). Zod runs with `jitless: true` (`0` `eval` CSP violations in Chrome).
- **SEP-1865 Capability Gating:** Text-only clients (e.g., Antigravity CLI) only see read-only `open_context_monitor` in `tools/list`; app-only tools (`app_get_context_state`, `app_update_prefs`, `app_reset_guard`, `app_set_compact_continue`) are hidden and rejected without MCP Apps UI negotiation.
- **Unified persistent state:** Resolved in priority order: `CONTEXT_MONITOR_STATE_DIR` → host `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` (with monotonic `updatedAtMs` bidirectional `prefs.json` sync to `~/.gemini/config/context-monitor-state/`) → `~/.gemini/config/context-monitor-state/` (with read-only fallback from legacy `v3.4.0` `.state/` and SHA-256-verified preservation during default uninstall).
- **Secret Redaction:** Shared `sanitizeAnalysisOutput()` strips HTTP(S) MCP URLs to origin-only internally and omits URLs and shell commands from surface payloads (MCP, IDE, and `cli.mjs --json`). Raw user prompts (`lastUserInput`) are never persisted.
