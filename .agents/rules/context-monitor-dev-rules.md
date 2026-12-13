# Context Monitor Workspace Engineering Rules

These rules ALWAYS apply when working inside this repository:

## 1. Safe Dev-to-Live Separation
- Make all edits inside `plugin/` first — NEVER hack live files directly without keeping `plugin/` in sync.
- Deploy to `~/.gemini/config/plugins/context-monitor/` ONLY via `node scripts/deploy-to-antigravity.mjs` AFTER `npm run build` and `node tests/verify-all.mjs` both pass with exit code `0`.
- NEVER overwrite, clear, or delete live state files (`~/.gemini/config/context-monitor-state/` or legacy `.state/`).
- NEVER hand-edit `~/.gemini/config/config.json`.
- NEVER modify unrelated user project folders.

## 2. Hard Architectural & Financial/Operational Safety Invariants
- **No `sendMessage` in UI:** `plugin/ui-src/app.ts` MUST contain zero calls to `sendMessage` (Antigravity App's `app.sendMessage('/compact')` passes raw text to the LLM instead of running native compaction).
- **No `sidecars/` compactor:** Do not reintroduce sidecar auto-compactors.
- **No user-prompt lockouts:** `hooks/track-context.mjs` MUST NEVER terminate on `invocationNum === 0` (explicit user prompt) and MUST ALWAYS exempt child subagents and `/swarm` workers (`isChildConversation()`) from `pause_at_limit` / `auto_compact` termination.
- **Pure-read analytics:** `analyzeConversation()` MUST remain 100% read-only (zero disk writes during 2-second UI polls).
- **Windows atomic state safety:** All `.state/` writes must go through `writeJsonAtomic` (unique nonce, bounded `renameSync` retry, guaranteed `unlinkSync(tmpPath)` in `finally`, never truncate target in-place); `savePrefs()` must abort/throw rather than wipe an unparseable existing `prefs.json`.
- **Per-window & per-conversation isolation:** Never share mutable hook state in one global file across open windows; keep `.state/conv/<convId>.json`, filter `guard.history` strictly by `resolvedConvId`, exclude child worker IDs from `listRecentConversations()`, and preserve `reqEpoch` + `bootComplete` guards in `app.ts`.
- **Security hygiene:** Validate `conversationId` (`CONV_ID_RE`), constrain `transcriptPath` inside `BRAIN_DIRS`, escape `'`/`"`/`<`/`>`/`&` in `esc()`, validate hex colors & status allowlists before HTML interpolation, and escape `</script` in `scripts/build-ui.mjs`.

## 3. Version Synchronization
Whenever releasing a new version, update ALL 5 places identically:
1. `plugin/plugin.json` (`"version"`)
2. `plugin/package.json` (`"version"`)
3. `plugin/server/mcp-server.mjs` (`new McpServer({ version })`)
4. `plugin/ui-src/app.ts` (`new App({ version })`)
5. `ide-extension/package.json` (`"version"`)
And log the changes in `docs/CHANGELOG.md`.

## 4. Windows PowerShell 5.1 & Encoding Hygiene
- Shell is Windows PowerShell 5.1: do not use `&&`/`||` chaining (use `;` + `$LASTEXITCODE` check).
- Always write UTF-8 **without BOM** (`write_file` / Node `'utf8'` — never PowerShell `Set-Content -Encoding UTF8` on JSON files).
- Do not pass Vietnamese UTF-8 inline inside `node -e "..."` via PowerShell; run `.mjs` script files instead.

## 5. UX & Honesty Standards
- Keep all user-facing labels in clear, natural Vietnamese suitable for a non-programmer.
- Never imply the plugin can invoke native `CHECKPOINT` compaction below the model limit or read Google AI's private account `% Weekly / 5h limit`.
- Preserve WCAG-AA contrast in both Dark and Light themes (`[data-theme="light"]`), narrow Side Panel (`260–360px`) responsiveness, and interaction-guarded DOM diffing in `app.ts`.
