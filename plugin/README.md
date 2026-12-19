# Context Monitor — Meta Mind (`v3.6.0`)

**Author:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip>)  
**License:** [PolyForm Noncommercial License 1.0.0](LICENSE) — see [Copyright and attribution notice](NOTICE), [Trademark guidelines](TRADEMARK.md), and [Third-party open-source notices](THIRD_PARTY_NOTICES.md) bundled in this directory (free for personal, educational, research, and other noncommercial use, modification, and redistribution under the license terms; commercial use requires written permission).

Real-time, **15-language**, **zero-`npm`**, **local-only** context window and token telemetry plugin for **Google Antigravity App**, **Antigravity IDE**, and **Antigravity CLI** across Windows, macOS, and Linux.

---

## Requirements

- **Prebuilt zero-`npm` runtime:** **Node.js 18+** (`node -v`).
  - **Lifecycle hooks (`hooks.json`):** Ships dual-OS zero-chmod Node 18+ launchers (`bin/run-node.cmd` for Windows + `bin/run-node.sh` for macOS/Linux) so hooks resolve Node 18+ even when desktop apps launch with a minimal `PATH` (Homebrew, `nvm`, `fnm`, `volta`, `mise`, `asdf`, `Program Files`, Scoop, Chocolatey).
  - **MCP Server (`mcp_config.json`):** Marketplace installs execute `"command": "node"` (requiring Node 18+ on `PATH`). Checkout installs via `node install.mjs` pin the installed `mcp_config.json` to `process.execPath` (Windows) or `/bin/sh ${PLUGIN_ROOT}/bin/run-node.sh` (macOS/Linux).
- **Contributor source builds (`npm ci && npm run build`):** **Node.js 20+** (required by `@modelcontextprotocol/ext-apps@1.7.5`, which declares `engines.node >= 20`).

## Included components

1. **Interactive Side Panel and Global Sidebar MCP App (`server/mcp-server.bundle.mjs` + `server/ui.html`, MCP server key `cm` → `context-monitor_cm`):**
   - Self-contained single-file SEP-1865 MCP App with strict CSP (`_meta.ui.csp` empty allowlists + build-time SHA-256 inline script hash + Zod `jitless: true`).
   - **15 languages** (`Auto` synced to Antigravity UI locale with English fallback; `K / M / B` internationally and `N / Tr / Tỷ` in Vietnamese) via a keyboard-accessible WAI-ARIA language picker.
   - Exact live context gauge (`input_tokens + cache_read_tokens`), exact-sum category breakdown, prompt cache hit rate and drop diagnostics, burn-rate ETA forecast, Top Token-Heavy Steps, rolling 5h/7d local usage (by Project and Model), Environment Inspector (Rules, Skills, Agents, MCP Servers), and live `/swarm` + Subagent Command Center.
   - Per-window and per-conversation isolation (`Single-chat isolated`), unbound manual `+` fallback protection, and SEP-1865 capability gating (text-only CLI clients receive read-only `open_context_monitor` only).
   - 1-click **Copy `/compact & continue`** (copies exact `/compact` without trailing space so Antigravity opens its native `compact` slash-command chip immediately, and arms a 15-minute one-shot `Stop` hook continuation after `CHECKPOINT`).
2. **Lifecycle hook (`hooks/track-context.mjs` + `hooks.json`):**
   - Handles `SessionStart`, `PreInvocation`, `PostInvocation`, and `Stop` with cross-process locking (`withStateLock`).
   - Turn-1 Auto-Open with minimized-window recovery (Antigravity App `aux_pane` only; up to 8 backoff retries; stops permanently once mounted).
   - Optional zero-token inline chat status bars (`per turn` / `per step` / `off`) and non-locking threshold guidance (never terminates `invocationNum === 0` or child subagents/`/swarm` workers).
3. **`/context` skill (`skills/context/SKILL.md`):**
   - Run `/context` in any chat to open or refresh the Side Panel and display a concise localized telemetry summary.
4. **Terminal CLI (`cli.mjs`):**
   - Run `node cli.mjs --watch`, `node cli.mjs --oneline --lang en`, `node cli.mjs --list`, or `node cli.mjs --json` with zero extra AI tokens.

## Privacy and local-only guarantee

- **Zero telemetry, zero analytics, zero outbound internet requests.**
- Reads only local Antigravity transcripts under `~/.gemini/antigravity*/brain/` (validated via final-file `realpathSync` containment) and local workspace customization metadata.
- Model-visible `open_context_monitor` enforces a strict 10-key numeric allowlist (omitting chat titles, raw user prompts, local paths, hostnames, MCP commands/URLs, and other conversations).

## Uninstall and optional data removal

Default uninstall removes installed plugin code while preserving saved local state (and migrating any legacy `.state/` data inside the plugin directory with SHA-256 verification before removal):

- **Google Antigravity Marketplace / `agy plugin`:**
  1. Uninstall from **Customizations > Installed** or run `agy plugin uninstall context-monitor`.
  2. *(Optional)* Delete only Context Monitor's plugin-owned state directories: `~/.gemini/antigravity/plugin_data/context-monitor/` and `~/.gemini/config/context-monitor-state/` (never delete the parent `plugin_data/` directory).
- **GitHub / checkout installer (`node install.mjs`):**
  - Run the bundled self-contained uninstaller (works even after deleting the source checkout):
    - macOS / Linux (Bash): `node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"`
    - Windows (PowerShell): `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"`
  - Add `--dry-run` to preview the exact ownership, custom-target scope, resolved-state, and legacy `.state/` checks without modifying files.
  - Add `--remove-data` to delete **only the single resolved plugin-owned state directory** (`CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` → `~/.gemini/config/context-monitor-state/`) plus any legacy `.state/` inside the removed plugin folder (any separate host/shared mirror copy remains untouched and is printed by the command). Add `--keep-prefs` to save and SHA-256 verify `prefs.json` before deleting.
  - Custom `--target` / `--ide-ext-dir` targets refuse `--remove-data` unless `CONTEXT_MONITOR_STATE_DIR` points to a dedicated directory whose resolved real path does not overlap profile shared or host plugin-data state.
- **Standalone Antigravity IDE `.vsix`:**
  1. Uninstall **Context Monitor — Meta Mind** from the IDE Extensions panel.
  2. *(Optional)* Delete `~/.gemini/config/context-monitor-state/` (and `~/.gemini/antigravity/plugin_data/context-monitor/` if you also used Marketplace / `agy`).
