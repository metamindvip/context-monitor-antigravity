---
name: context-monitor-audit
description: Structured 20-point technical, UX, security, concurrency, and per-window isolation audit procedure for Context Monitor Widget. Use before major releases or when investigating subtle bugs.
---

# Context Monitor Audit Checklist

Use this checklist for independent reviews (single-agent or `/swarm` multi-role audit across backend, UI, and red-team roles).

## A. Backend, Parser & State Concurrency (`plugin/lib/analyzer.mjs`, `hooks/`, `server/`)
1. **Live Swarm & Subagent Ground Truth:** Reads `.system_generated/swarm/members.json` (excluding `coordinator`) and `.system_generated/subagents/*.json`, overlays JSON tool outputs (`conversation_id || conversationId`), handles `post_message` + `swarm_wait`, immune to terminal stdout echoes.
2. **Windows Atomic State:** `.state/conv/<convId>.json` per-conversation isolation; `writeJsonAtomic` retries `EPERM/EBUSY` + always unlinks `.tmp` in `finally`; `savePrefs()` throws instead of wiping corrupt `prefs.json`.
3. **Pure-Read Polls:** `analyzeConversation()` performs ZERO disk writes (`.state/` mtimes/sizes unchanged after polling).
4. **Performance & Scale:** `preferCompactTranscriptPath()` prefers `transcript.jsonl`; `quickReadTranscriptHeader()` uses O(1) head/tail reads cached by `(mtimeMs, size)`; `BRAIN_DIRS` cached; `usageFileCache` 600-LRU; `envCache` 16-LRU normalized lowercase; warm `analyzeConversation < 50ms`; hook fast-path `< 30ms` (`includeEnv: false`).
5. **Model & Ceiling Accuracy:** Gemini 4 family = `512K`, `gpt-4.1` = `1M`, `gpt-5` = `400K`, `-1m`/`-2m` suffixes, dates stripped before effort qualifiers, adaptive ceiling requires `> contextWindow * 1.18`.
6. **Breakdown, Cache Drop & Zero-Ctx:** Cache miss preserves Messages/Tools/Rules (`lastDeltaTokens = Math.max(0, deltaTokens)`); 8% buffer omitted at custom limits & bar clamped to `<= 100%`; `ctxTok === 0` turns ignored; Cache Drop requires actual prefix shrink (`< 0.85x`) and suppresses expected Orchestrator handoffs.
7. **Per-Conversation Isolation:** `guard.history` strictly filtered by `resolvedConvId` (`[]` when unbound); `listRecentConversations()` excludes child subagent/swarm workers; `saveAsDefault` never resets unrelated conversations' guards; `app_get_context_state` and `app_update_prefs` extract `_meta.conversationId`.
8. **Hook Safety:** `readStdin()` has timeout; child subagent/swarm workers exempt from `pause_at_limit`/`auto_compact`; `invocationNum === 0` never blocked; breach bar throttled to once per user turn; backticks escaped.
9. **MCP Security & Payload Hygiene:** `transcriptPath` constrained to `BRAIN_DIRS`; `conversationId` matches `CONV_ID_RE` (no prototype keys); `targetLimit` validated `32_000..2_097_152`; all handlers wrapped in `try/catch`; `skills`/`agents` `path` stripped from `structuredContent`.

## B. UI, Security & Accessibility (`plugin/ui-src/`, `plugin/scripts/build-ui.mjs`)
10. **Smooth Polling:** Payload fingerprint skips no-op renders; interaction guard defers renders during focus on `select`/`input`/`textarea`, pointer down, or active text selection; scroll positions preserved.
11. **No Poll/Switch Races:** Monotonic `reqEpoch` discards stale poll responses; `queuedPoll` handles concurrent clicks; `updatePrefs()` targets `boundConvId` when locked.
12. **Lifecycle Isolation:** Auto-binding waits for `bootComplete` + `caps?.message`; `ontoolresult` authoritative; 250ms fallback suppressed during `ontoolinput`; `ontoolcancelled` handled; throttled to 8s unfocused.
13. **Controls & Error States:** `squadFilter` resets on conversation switch + falls back when tab hidden; `2 Tr` (`2097152`) + arbitrary custom `targetLimit` supported; `updatePrefs()` returns `boolean` with real error toast; retryable error view if initial load fails.
14. **Themes & Narrow Layout:** Full WCAG-AA Light & Dark theme (`[data-theme="light"]` + `prefers-color-scheme: light`); zero overflow at `260–360px`; `.squad-list` capped with internal scroll (`max-height: 280px`).
15. **Honest UX & Security:** No misleading compaction or quota labels; sticky `#toast-host` never hides guard banners; friendly `!hasData` empty state; `fmtClock` guards `Invalid Date`; hex color regex, status allowlist, `'` escaped in `esc()`, `0` `sendMessage`, `build-ui.mjs` escapes `</script` and asserts count === 1.

## C. Automated Verification Command
Always execute:
```bash
node tests/verify-all.mjs
```
and confirm `0` failures + `node scripts/diff-with-live.mjs` parity check.
