# Context Monitor Widget — Antigravity (`v3.6.0`) — Meta Mind

This repository is the **clean, isolated development workspace** for the **Context Monitor** global plugin for **Google Antigravity** (Windows, macOS, and Linux).

When opening a new chat in this workspace, read this file first — it gives you the exact architecture, workflow, safety rules, and documentation map so you understand 100% of the project immediately.

---

## 1. User Context & Communication Style
- **Language:** Always respond to the user in clear, natural **Vietnamese** (`vi-VN`).
- **Audience:** The user is an AI enthusiast who builds with prompts on **Antigravity App (GUI)** (not a career software programmer). Keep explanations concise, honest, jargon-free, and UI labels crystal clear in Vietnamese.
- **Strict Honesty:** Never overclaim or label features misleadingly (see [docs/PLATFORM_BOUNDARIES.md](docs/PLATFORM_BOUNDARIES.md)).

---

## 2. Two-Location Safe Development Model

| Role | Path | Purpose |
|---|---|---|
| **Dev Source (EDIT HERE)** | `<repo>/plugin/` | Clean editable copy of the plugin. Always edit, build, and test here first! |
| **Live Installed Plugin** | `~/.gemini/config/plugins/context-monitor/` | Where Antigravity loads the MCP server (`context-monitor_cm`), Lifecycle Hooks, and `/context` slash command across ALL workspaces on this PC. |

**NEVER directly delete or overwrite live state files** (`$PLUGIN_DATA` / `~/.gemini/config/context-monitor-state/` / legacy `.state/`: `prefs.json`, `conv/*.json`, `active.json`, `guard-history.json`) and **NEVER hand-edit `~/.gemini/config/config.json`**.

### Standard Change Workflow (3 Commands)
1. **Edit & Build UI + Server Bundle** inside `plugin/`:
   ```bash
   cd plugin && npm run build
   ```
2. **Run Full Automated Verification Suite** (includes simulated macOS & zero-`npm` bundle tests):
   ```bash
   node tests/verify-all.mjs
   ```
3. **Preview Diff & Deploy Safely to Live Antigravity + Refresh MCP Server**:
   ```bash
   node scripts/diff-with-live.mjs
   node scripts/deploy-to-antigravity.mjs
   ```
4. **Live Smoke Check:** Call `open_context_monitor` via `call_mcp_tool` on `context-monitor_cm`, then remind the user to **close (`×`) and reopen** the Context Monitor Side Panel tab (or run `/context`) so Antigravity loads the updated `server/ui.html`.

---

## 3. Codebase Map (`plugin/`)

| File | Responsibility |
|---|---|
| `plugin/lib/analyzer.mjs` | Core pure-read analytics engine (`analyzeConversation`), transcript parser, universal future-proof model formatter, Orchestrator detector, ground-truth `/swarm` + Subagent reader, 5h/7d rolling usage aggregator, Top Token Eaters, Forecast, Cache Drop detector, Windows-safe atomic state store. |
| `plugin/hooks/track-context.mjs` | Fast-path (`~3-4 ms` JS) lifecycle hook for `SessionStart`, `PreInvocation`, `PostInvocation`, `Stop` — records per-conversation state, renders zero-token inline status bars, applies soft guidance or one-shot `pause_at_limit` guard (exempting child subagents/swarm workers and `invocationNum === 0`). |
| `plugin/server/mcp-server.mjs` | Stdio MCP server (`context_monitor`) exposing `open_context_monitor`, `app_get_context_state`, `app_update_prefs`, `app_reset_guard`, and UI resource `ui://context-monitor/panel.html`. |
| `plugin/ui-src/app.ts` | TypeScript MCP App client: fingerprint diffing, interaction guard (no dropdown snap-shut), monotonic `reqEpoch` race guard, per-window `boundConvId` isolation, Squad/Swarm live board, 5h/7d breakdown tabs, sticky toast, Copy `/compact` & Copy report. |
| `plugin/ui-src/template.html` | HTML shell & WCAG-AA Light/Dark CSS theme + responsive narrow Side Panel (`260-360px`) styles. |
| `plugin/scripts/build-ui.mjs` | Bundles `ui-src/app.ts` via `esbuild` into single-file `plugin/server/ui.html` (escapes `</script`, asserts placeholder & exact 1 closing script tag). |
| `plugin/skills/context/SKILL.md` | Slash command `/context` skill definition installed with the plugin. |
| `plugin/lib/i18n.mjs` | Zero-dependency 15-language dictionary (`EN`, `VI`, `ID`, `DE`, `ES`, `FR`, `IT`, `PL`, `PT`, `HI`, `TH`, `JA`, `ZH-CN`, `ZH-TW`, `KO`), locale normalization, and `K/M/B` vs `N/Tr/Tỷ` formatters. |
| `plugin/lib/updater.mjs` | Zero-dependency GitHub release checker (24h cached, read-only, Marketplace-safe) + pure-Node Zip-Slip/symlink-safe `.tar.gz` verified 1-click updater + loopback MCP reload helper. |
| `plugin/cli.mjs` | Zero-dependency cross-platform Terminal CLI (`--watch`, `--oneline`, `--list`, `--json`, `--lang`) sharing 100% of `analyzer.mjs` & `i18n.mjs`. |
| `ide-extension/` | Native Antigravity IDE extension (`extension.cjs`, `.vsix`, always-on Status Bar + Sidebar Webview sharing `ui.html` & unified state `prefs.json`). |
| `plugin/plugin.json`, `package.json`, `mcp_config.json`, `hooks.json` | Plugin manifest, npm deps, MCP server config, hook bindings. |

---

## 4. Essential Documentation & Workspace Skills
- **Full Technical Architecture & Diagrams:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Exact Data Contracts & Schemas:** [docs/DATA_CONTRACTS.md](docs/DATA_CONTRACTS.md)
- **Platform Boundaries & Solved Anti-Patterns (READ BEFORE DESIGNING NEW FEATURES!):** [docs/PLATFORM_BOUNDARIES.md](docs/PLATFORM_BOUNDARIES.md)
- **Version History (`v1.0.0` → `v3.6.0`):** [docs/CHANGELOG.md](docs/CHANGELOG.md)
- **Troubleshooting & Marketplace Readiness:** [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md), [docs/MARKETPLACE_READINESS.md](docs/MARKETPLACE_READINESS.md)
- **Workspace Rules (auto-loaded):** [.agents/rules/context-monitor-dev-rules.md](.agents/rules/context-monitor-dev-rules.md)
- **Project Skills:**
  - `context-monitor-dev` (`.agents/skills/context-monitor-dev/SKILL.md`) — Standard feature/bugfix build → test → deploy SOP.
  - `context-monitor-audit` (`.agents/skills/context-monitor-audit/SKILL.md`) — 20-point regression & adversarial audit checklist.

---

## 5. Non-Negotiable Invariants (Quick Reminder)
1. **Sync version across ALL 5 files** on every release: `plugin/plugin.json`, `plugin/package.json`, `plugin/server/mcp-server.mjs`, `plugin/ui-src/app.ts`, `ide-extension/package.json`.
2. **Zero `sendMessage` in `ui-src/app.ts`** — `app.sendMessage('/compact')` does NOT trigger native compaction; never reintroduce it.
3. **Never reintroduce `sidecars/auto-compactor`** — `agentapi` cannot trigger native `/compact` either.
4. **Never block `invocationNum === 0`** (user's own prompt) and **never terminate child subagents / swarm workers** in `track-context.mjs`.
5. **`analyzeConversation()` must remain 100% pure read-only** — zero disk writes on 2s polls.
6. **Per-window & per-conversation isolation** — each open chat window has independent panel binding, independent `prefs.json` overrides, independent `conv/<convId>.json` in the unified state dir, independent `squad` roster, and strictly filtered `guard.history`.
7. **Never touch other user workspaces** except read-only transcript inspection when explicitly verifying.
