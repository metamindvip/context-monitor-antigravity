---
name: context-monitor-dev
description: Standard end-to-end development, build, verification, and safe live deployment workflow for Context Monitor Widget. Use for any feature addition, bug fix, UI polish, or release.
---

# Context Monitor Development & Deployment SOP

Follow this exact procedure for every feature, bug fix, or refactor in this repository:

## Step 1 — Ground Yourself Before Editing
- Check `docs/ARCHITECTURE.md` and `docs/PLATFORM_BOUNDARIES.md` to confirm the feature does not cross an Antigravity App boundary or reintroduce a retired anti-pattern.
- Check `docs/DATA_CONTRACTS.md` before changing any field returned by `analyzeConversation()` or any MCP tool schema.

## Step 2 — Edit Cleanly Inside `plugin/`
- Backend / parser / state / Squad & Swarm / Orchestrator: `plugin/lib/analyzer.mjs`
- Lifecycle hooks / inline status bar / threshold guard: `plugin/hooks/track-context.mjs`
- MCP server tools / validation / `/context` markdown summary: `plugin/server/mcp-server.mjs`
- Side Panel UI logic: `plugin/ui-src/app.ts`
- Side Panel HTML & Light/Dark responsive CSS: `plugin/ui-src/template.html`
- UI bundler: `plugin/scripts/build-ui.mjs`

If releasing a version bump, update `"version"` consistently in:
1. `plugin/plugin.json`
2. `plugin/package.json`
3. `plugin/server/mcp-server.mjs`
4. `plugin/ui-src/app.ts`
5. `ide-extension/package.json`
And update `docs/CHANGELOG.md` (and `docs/ARCHITECTURE.md` / `docs/DATA_CONTRACTS.md` if contracts changed).

## Step 3 — Build & Run Automated Verification
```bash
cd plugin && npm run build
cd .. && node tests/verify-all.mjs
```
- If you added a new feature or fixed a bug, add a matching regression test to `tests/verify-all.mjs` before deploying.
- Confirm 0 failures, `0` `sendMessage` occurrences in `plugin/ui-src/app.ts`, and exactly `1` `</script` tag in `plugin/server/ui.html`.

## Step 4 — Diff & Deploy Safely to Live Antigravity
```bash
node scripts/diff-with-live.mjs
node scripts/deploy-to-antigravity.mjs
```
What `deploy-to-antigravity.mjs` guarantees:
- Re-runs syntax checks before touching live files.
- Syncs ONLY plugin code, assets, manifest, and built `server/ui.html` to `%USERPROFILE%\.gemini\config\plugins\context-monitor\`.
- Preserves live shared state (`~/.gemini/config/context-monitor-state/`) and any legacy `.state/` files untouched.
- Automatically calls `RefreshMcpServers` on `context-monitor_cm` when a loopback `ANTIGRAVITY_LS_ADDRESS` and `ANTIGRAVITY_CSRF_TOKEN` are available.

## Step 5 — Live Smoke Test & User Handoff
1. Call `call_mcp_tool` on `context-monitor_cm` / `open_context_monitor` with the current `conversationId` to confirm the live refreshed server responds cleanly.
2. Reply concisely in Vietnamese with clickable `file:///` links, summarizing what changed and verified.
3. Remind the user to **close (`×`) and reopen** the **Context Monitor** Side Panel tab (or run `/context`) so the cached webview loads the newly built `ui.html`.
