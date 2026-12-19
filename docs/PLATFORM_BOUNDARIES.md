# Platform boundaries and lessons learned

Read this document **before** proposing new features or debugging Antigravity App behaviors. Every item below was empirically verified so future changes do not repeat already-solved dead ends.

---

## 1. Proven Antigravity App boundaries

### Boundary A: Native `CHECKPOINT` compaction cannot be triggered programmatically
- **Empirically tested & proven:**
  1. `app.sendMessage('/compact ...')` from an MCP App webview sends literal text `<USER_REQUEST>/compact ...</USER_REQUEST>` to the LLM instead of running Antigravity's native compactor.
  2. `language_server.exe agentapi send-message --as-user <id> "/compact"` from a Sidecar also sends literal text to the LLM instead of running native compaction.
  3. Antigravity Hooks can only inject `systemMessage`/`errorMessage` steps or return `terminationBehavior: 'terminate'` — there is no hook action to trigger `CHECKPOINT`.
- **When native `CHECKPOINT` actually runs:**
  - User manually types/pastes `/compact` in the Antigravity App composer and presses Enter, OR
  - Context hits the model's native limit (~512K for Gemini 4).
  - (Only Antigravity CLI `agy` has `AGY_CLI_AUTO_COMPACT_OVERRIDE`, not Antigravity App.)
- **Rule:** NEVER reintroduce `app.sendMessage('/compact')`, NEVER reintroduce `sidecars/auto-compactor`, and NEVER label `auto_compact` as if it performs native compaction. Keep 1-click Copy `/compact` + honest labels!

### Boundary B: Google AI account quota (`Weekly limit %` / `5h limit %`) is private
- Antigravity App does not expose a documented public API, hook, or config file for official Google account quota percentages.
- **Rule:** NEVER probe undocumented local/host endpoints or private binaries to fetch account quota. Show honest local 5h/7d token consumption aggregated from `transcript.jsonl` with an explicit note pointing the user to Antigravity's native Usage indicator.

### Boundary C: `hooks.json` does not substitute `${PLUGIN_ROOT}`
- Confirmed in `~/.gemini/antigravity/builtin/skills/agy-customizations/docs/hooks.md`:
  - `mcp_config.json` supports `${PLUGIN_ROOT}` (`"${PLUGIN_ROOT}/server/mcp-server.mjs"`).
  - `hooks.json` executes relative to plugin root (`"command": "node hooks/track-context.mjs"`). Do NOT blindly replace `hooks.json` with `${PLUGIN_ROOT}` without checking updated docs.

### Boundary D: Side Panel webview caching
- While a Side Panel tab stays open, Antigravity caches the loaded `ui.html`.
- After deploying a UI update and calling `RefreshMcpServers`, the user must **close (`×`) and reopen** the Context Monitor tab (or type `/context`) to load the updated `ui.html`.

### Boundary E: `config.json` and other workspaces
- **NEVER hand-edit `~/.gemini/config/config.json`** — Antigravity manages plugin registration automatically.
- **NEVER modify other user project workspaces** when developing or testing this widget.

### Boundary F: Hook `systemMessage.metadata` drop bug (`ScrubInternalFields`)
- **Empirically verified on synthetic/local hook traces (`conv-demo-001`, `conv-demo-002`, `conv-demo-003`):** In Antigravity builds affected by the `utils.ScrubInternalFields` reflection bug (`panic: type mismatch: cannot convert string to message`), returning a non-empty `metadata` map (such as `metadata: { user_markdown: "..." }`) inside a hook's `injectSteps[].systemMessage` causes the Go hook runner to silently drop the **entire** `injectSteps` array so the model never receives the message.
- **Rule:** NEVER attach `metadata` to any model-directed `systemMessage` in `hooks/track-context.mjs` (such as Turn-1 Auto-Open or `auto_compact` soft guidance). Always return pure `{ systemMessage: { systemMessage: "..." } }` without `metadata`.

### Boundary G: Antigravity IDE `1.107.0` CLI `--install-extension` DI crash
- **Empirically verified on Antigravity IDE `2.8.0` / VS Code `1.107.0`:** Running `antigravity-ide --install-extension <vsix>` (or `--list-extensions`) in headless CLI mode aborts with `[createInstance] extensionManagementService depends on antigravityAnalytics which is NOT registered` followed by `FATAL ERROR: v8::ToLocalChecked Empty MaybeLocal`.
- **Rule:** Do NOT rely on `antigravity-ide --install-extension` for automated installation. `scripts/ide-extension-installer.mjs` installs the unpacked extension cleanly into `~/.antigravity-ide/extensions/context-monitor.antigravity-context-monitor-<version>/` and atomically updates `extensions.json` (preserving all existing extensions, never overwriting an unreadable registry). We also continue building `ide-extension/dist/context-monitor-ide.vsix` so users can optionally install via Antigravity IDE GUI (**Extensions → `...` → Install from VSIX...**).

### Boundary H: Antigravity host skips `aux_pane` auto-open while backgrounded, unfocused, or minimized
- **Empirically verified:** When a new chat starts while unfocused — either because it was spawned automatically in the background (e.g., Auto-Rotate / Conversations API) or because the user minimized/switched away from the Antigravity window before Turn 1 finished — `PreInvocation` fires and `open_context_monitor` completes cleanly, yet Antigravity's host auto-open policy skips opening the `aux_pane` Side Panel while that conversation tab is not visibly focused (and Antigravity fires no plugin hook on tab focus or window restore while idle).
- **Mitigation (`v3.5.1` hardened):** `mcp-server.mjs` records a one-shot `panelConnectedAt` handshake in `conv/<id>.json` the first time the real Side Panel (`surface === 'aux_pane'` explicitly) connects via `app_get_context_state` (zero extra disk writes on subsequent 2s polls; cached only after durable locked write succeeds). While `panelConnectedAt` remains unset, `hooks/track-context.mjs` (on Antigravity App `aux_pane` sessions only — skipping Antigravity IDE and CLI!) injects a distinct **`[Context Monitor Auto-Open RETRY #N]`** directive (explicitly overriding the Turn-1 call; paired with honest non-contradictory silent tool text from `open_context_monitor`):
  - **In-turn & background-wakeup backoff:** `12s → 25s → 45s → 90s → 180s → 360s → 600s` (7 retries covering ~22 minutes, so switching into an auto-rotated tab recovers within ~12–25s on the next tool step).
  - **Independent real user-turn retries:** Up to 4 additional retries reserved strictly for genuine new user prompts (verified via `userTurns` progression or salted `convId`-scoped SHA-256 input hash, so background-task `invNum === 0` wakeups never burn user-turn retries).
  - Stops **permanently** after the first successful mount so manual closes (`×`) are always respected. **Important:** If a 1-turn background chat finishes (`Stop`) completely before the user clicks into it, Antigravity fires no hook while idle — opening the panel while idle requires clicking the `↗` icon on `open_context_monitor`, running `/context`, using `+ → Context Monitor`, or sending any follow-up message (which triggers the user-turn retry automatically).

### Boundary I: Single-command `mcp_config.json` schema on minimal-`PATH` hosts
- **Empirically verified (`agy 1.5.25 plugin validate --strict`):**
  - Antigravity runs `hooks.json` via `cmd /c` (Windows) and `sh -c` (Unix), so `plugin/hooks.json` uses a dual-OS zero-chmod launcher (`bin/run-node.cmd` on Windows + `sh bin/run-node.sh` on Unix) that finds Node 18+ even when `PATH` excludes Node.
  - Antigravity's `mcp_config.json` schema has only a single cross-OS `command` executed directly without a shell, and `agy plugin validate --strict` rejects `${PLUGIN_ROOT}` in `"command"`. Consequently, the Marketplace source `plugin/mcp_config.json` keeps `"command": "node"` (matching official Node-based Antigravity plugins), while `install.mjs` / `deploy-to-antigravity.mjs` patch installed `mcp_config.json` per-OS (`process.execPath` on Windows; `/bin/sh ${PLUGIN_ROOT}/bin/run-node.sh` on macOS/Linux).

### Boundary J: Antigravity `/compact` requires slash-command chip activation
- **Empirically verified on live Antigravity App (89 real `/compact` transcript turns + controlled live paste tests):**
  - Antigravity's chat composer ONLY executes native `CHECKPOINT` compaction when `/compact` is activated as a structured slash-command chip from the blue `compact` popup (which Antigravity's serializer happens to write into `transcript.jsonl` as `"/compact "`).
  - Pasting raw literal `"/compact "` (WITH a trailing space) places the caret after the space so the blue `compact` popup **never opens**, and submitting it sends plain text without triggering compaction (even though the resulting `transcript.jsonl` line is byte-for-byte identical to a real compaction).
  - Pasting `/compact <instruction>` (single space) leaves the caret at the end of `<instruction>` so the popup never opens (`0 / 25` compacted).
  - Pasting `<instruction> /compact` opens the slash-command popup at the end, **yet submitting it still does NOT execute native `CHECKPOINT`** (`0 / 2` compacted; Antigravity requires `/compact` to be the leading command).
  - Pasting exact `"/compact"` (8 chars, no trailing space) immediately opens the blue `compact` popup → Enter selects the chip → Enter submits → triggers native `CHECKPOINT` reliably (both when idle and when queued mid-turn).
- **Permanent Architecture:** Both **`Copy /compact & continue`** and **`Copy /compact`** copy exact `'/compact'` (8 chars, NO trailing space, so pasting immediately opens the `compact` popup without mouse repositioning). Clicking **`Copy /compact & continue`** additionally calls app-only `app_set_compact_continue({ conversationId, armed: true, language })` to arm a 15-minute per-conversation one-shot flag in `conv/<id>.json` (surviving long in-flight turns + 35–90s `CHECKPOINT` generation). Clicking **`Copy /compact`** disarms it. When Antigravity fires the `Stop` hook immediately after `CHECKPOINT` completes (with `explicitCheckpoints > baseline` and `awaitingPostCheckpoint === true`), `hooks/track-context.mjs` atomically consumes the flag and returns `{"decision": "continue", "reason": "<localized instruction>"}` (disarming cleanly on non-compact turns, `USER_CANCELED`/`ERROR`, `continuationActive`, or TTL expiry).

### Boundary K: Manual `+ → Context Monitor` launches with empty `{}` (no `conversationId`)
- **Documented Antigravity MCP Apps behavior (`mcp-app-development`):** Launching an `aux_pane` entrypoint manually from the side pane `+` menu calls `open_context_monitor({})` with empty arguments `{}` (and `hostContext` only exposes theme/styles/locale/timeZone, not the owning conversation UUID).
- **Root Cause of Cross-Chat Mismatch:** Previously, when `open_context_monitor({})` fell back to `active.json` / most recently updated conversation globally (which might belong to a different open project!), `app.ts` blindly locked `boundConvId = sc.conversationId` and displayed `🔒 Single-chat isolated`, permanently freezing that chat's side panel onto the wrong project even after the user's actual chat kept running.
- **Permanent Fix:**
  1. `mcp-server.mjs` inspects both flat and nested `com.google.antigravity/*` `_meta` keys via `extractExtraConvId(extra)` and tags `app_get_context_state` with `bindingSource: 'explicit' | 'fallback'` (preserving the strict 10-key model allowlist on `open_context_monitor`).
  2. `app.ts` only auto-locks `boundConvId` when identity is authoritative (explicit `conversationId` in `ontoolinput` from Turn-1 Auto-Open / `/context`, `hostContext`, or `bindingSource === 'explicit'`).
  3. On a manual `+` fallback (`bindingSource === 'fallback'`), the panel refuses to falsely lock onto a guessed project: it honestly switches to `followLatest` (`Auto-follow latest`), preloads `#select-conv` with all recent chats immediately, and displays a concise localized 1-line `#unbound-aux-hint` prompting the user to pick their chat in `#select-conv` (1 click to lock) or run `/context` in chat.

---

## 2. Historical incidents and root causes

| Version | Bug / Incident | Root Cause | Permanent Fix |
|---|---|---|---|
| `v1.1.0` | Auto-spamming literal `/compact` into chat every 3 min | `app.sendMessage('/compact')` did not invoke native compactor | Removed `sendMessage` completely (asserted `=== 0` in tests) |
| `v1.1.0` | Sidecar `spawn EINVAL` crash loop on Windows | `execFile('agentapi.bat')` fails on Node 24 Windows | Removed `sidecars/auto-compactor` permanently |
| `v2.0.0` | Hook Guard hard-locked user's own `"tiếp tục"` prompt | Blocking `PreInvocation` at `invocationNum === 0` | NEVER terminate at `invocationNum === 0`; only `>= 1` and strictly once per cycle |
| `v2.0.0` | Breakdown inflated `Công cụ hệ thống` to 115.7% & shrank `Rules` | Dynamic accumulators didn't reset on `CHECKPOINT` | Reset dynamic pools on `CHECKPOINT`; keep static pools unscaled |
| `v2.1.0` | Opening Context Monitor in 2 windows showed identical chat data | Global `prefs.json` + `followLatest = true` default | Per-window `boundConvId` lock + `prefs.json { defaults, perConversation }` |
| `v2.5.0` | Live `/swarm` workers all showed `killed · 0 steps · 0 tokens` | `swarm("add")` returns snake_case `conversation_id`, and greedy regex matched `"killed":false` | Read ground-truth `swarm/members.json` + `subagents/*.json` + direct JSON parsing + `post_message`/`swarm_wait` detection |
| `v2.5.0` | Orphan `.state/*.tmp` files & multi-window state races | `writeJsonAtomic` didn't unlink `.tmp` on Windows `EPERM` + fallback truncated file + 2s polls wrote `sessions.json` | Per-conv `.state/conv/<id>.json`, 5× `renameSync` retry, guaranteed `unlinkSync` in `finally`, 100% pure-read polls |
| `v2.5.0` | 309ms 2s polls & 231ms cold hooks | Uncached full-file `readFileSync` on 15 `transcript_full.jsonl` + `scanEnvironment()` in hooks | Prefer compact `transcript.jsonl`, O(1) head/tail cached headers, `includeEnv: false` in hooks (`3–4ms` JS!) |
| `v2.5.0` | 2s `root.innerHTML` snapped `<select>` dropdowns shut & lost copy selection | Unconditional DOM wipe every 2s + poll/mutation race | Payload fingerprint diffing + interaction guard + monotonic `reqEpoch` |
| `v2.5.0` | `512,013` tokens falsely doubled `512K` ceiling to `1M` | Adaptive threshold triggered at `observed > contextWindow` (+1 token) | Require `observed > contextWindow * 1.18` + calibrated Gemini 4 `512K` ceiling |
| `v2.5.0` | Child Swarm workers polluted `#select-conv` & hijacked `followLatest` | `listRecentConversations` didn't filter child worker transcripts | Filter child conversations via `detectChildMetaFromLines` + ground-truth parent children |
| `v2.5.0` | `run_command` printing `"Created the following subagent"` triggered phantom subagent | Blind string match on `GENERIC` steps + positional `.shift()` | Strict tool-context & ground-truth `.system_generated/` matching |
| `v3.1.0` | Turn-1 auto-open & soft-compact guidance silently dropped by Antigravity | Non-empty `metadata: { user_markdown }` on `systemMessage` triggered Go `ScrubInternalFields` panic | Removed `metadata` from all model-directed `systemMessage` steps (`v3.1.1`) + fast-path ~2ms `silent: true` open |
| `v3.4.2` | Pasting `Copy /compact & continue` + Enter sent plain text instead of compacting | Leading `/compact <instruction>` (0/25), trailing `<instruction> /compact` (0/2), and raw pasted `"/compact "` with trailing space all suppressed or bypassed the structured `compact` slash-command chip | Copy exact `'/compact'` (no trailing space so the blue `compact` popup opens immediately on paste: Enter selects chip, Enter sends) + arm 15-minute one-shot per-conversation `pendingCompactContinue` via `app_set_compact_continue` so `Stop` hook emits `{"decision":"continue","reason":...}` right after `CHECKPOINT` |
| `v3.4.2` | Closing & reopening Side Panel via `+ → Context Monitor` in Chat B locked onto Chat A (`🔒 Single-chat isolated`) | `+` entrypoint invokes `open_context_monitor({})` without `conversationId`; server fell back to global `active.json` (Chat A) and `app.ts` blindly locked `boundConvId` onto the fallback guess | Tag `app_get_context_state` with `bindingSource: 'explicit' \| 'fallback'`; never hard-lock `boundConvId` on `'fallback'`; auto-follow + preload recent chats + show `#unbound-aux-hint` until user picks chat or runs `/context` |
| `v3.5.1` | Auto-rotated / background-spawned sessions never opened the Side Panel even after switching into the tab (0/29 retry compliance) | Turn-1 `open_context_monitor` completed while the new chat tab was unfocused (host skipped `aux_pane`); `mcp-server.mjs` falsely returned `"side panel opened silently"`, `track-context.mjs` re-injected identical Turn-1 `"VERY FIRST tool call batch ... ONCE"` wording so the model skipped every retry, and background-task `invNum === 0` wakeups burned all `user_turn` retries | Distinct `[Context Monitor Auto-Open RETRY #N]` override wording, honest silent tool response, faster `12s→600s` (7x) in-turn/wakeup backoff, and independent 4x genuine user-turn retries separated via `userTurns` + salted input hash |
