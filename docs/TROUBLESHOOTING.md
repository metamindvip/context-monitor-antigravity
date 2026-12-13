# Troubleshooting guide

Common setup and runtime checks for **Context Monitor** across **Windows, macOS, Linux, Antigravity App, Antigravity IDE, and Terminal CLI**.

---

## 1. Side Panel still shows an older version after updating
- Antigravity caches the loaded HTML while a Side Panel tab stays open.
- **Fix:** Close the **Context Monitor** Side Panel tab (`×`), then type `/context` (or click `+` → **Context Monitor**) to load the refreshed `ui.html`.

## 2. macOS: MCP server or hooks fail to start (`node: command not found`)
- macOS desktop apps launched from Finder, Dock, or Spotlight inherit a minimal `PATH` (`/usr/bin:/bin:/usr/sbin:/sbin`) that excludes Homebrew, `nvm`, `fnm`, `volta`, `mise`, and `asdf`.
- **Fix:** Install via `node install.mjs` rather than copying raw files manually. The installer creates `~/.gemini/config/plugins/context-monitor/bin/run-node.sh` and patches the installed `mcp_config.json` and `hooks.json` so Antigravity locates your Node.js 18+ binary reliably.

## 3. Antigravity IDE: Status Bar or Sidebar icon does not appear after install
- **Fix 1:** Reload the Antigravity IDE window (`Ctrl+Shift+P` on Windows/Linux, `Cmd+Shift+P` on macOS → **Developer: Reload Window**).
- **Fix 2:** If the bottom Status Bar is hidden, enable **View → Appearance → Status Bar**.
- **Fix 3 (manual `.vsix`):** In Antigravity IDE, open **Extensions → `...` → Install from VSIX...** and select `ide-extension/dist/context-monitor-ide.vsix`. *(Antigravity IDE `1.107.0` CLI `--install-extension` has an upstream `antigravityAnalytics` crash; `install.mjs` installs unpacked and updates `extensions.json` atomically to avoid it.)*

## 4. New chat did not auto-open Context Monitor when the window was minimized
- Antigravity skips auto-opening `aux_pane` while the window is minimized to the taskbar or Dock.
- **Automatic recovery:** Context Monitor tracks whether the Side Panel actually connected (`panelConnectedAt`) on Antigravity App (`aux_pane`). If it stayed disconnected, it retries automatically with backoff (`30s → 60s → 2m → 4m → 8m`, capped at 6 in-turn attempts / 8 total user-turn attempts) and stops permanently once mounted.
- If a very short 1-turn reply completed while minimized or all 8 retry attempts were exhausted before you restored the window, reopen manually via `/context` or `+` → **Context Monitor**.

## 5. Clean uninstall and optional data removal
Default uninstall removes installed plugin code while preserving saved local state — including migrating any legacy `.state/` files inside the plugin folder to your resolved state directory with SHA-256 verification before removal (aborting non-zero and preserving original files if a conflict, copy error, or file lock occurs):

- **GitHub or local checkout install (`node install.mjs`):** Run the self-contained uninstaller inside your plugin folder (works even after deleting the checkout):
  - **macOS / Linux (Bash):** `node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"`
  - **Windows (PowerShell):** `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"`
  - Add `--dry-run` to run the exact same ownership, custom-target scope, resolved-state, and legacy `.state/` conflict checks without modifying any files.
  - Add `--remove-data` to delete **only the single resolved plugin-owned state directory** (`CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` → `~/.gemini/config/context-monitor-state/`) plus any legacy `.state/` inside the removed plugin folder. If a separate host/shared mirror also exists on the profile, the command prints its path and leaves it untouched.
  - Add `--keep-prefs` to save a JSON- and SHA-256-verified backup of `prefs.json` to `~/.gemini/config/context-monitor-prefs.backup.json` (or beside the custom override/target) before deletion (aborts without deleting if backup fails).
  - Custom `--target` / `--ide-ext-dir` uninstalls affect only their own installation and refuse `--remove-data` unless `CONTEXT_MONITOR_STATE_DIR` resolves to a dedicated directory outside profile shared/host state.
- **Marketplace install (`agy plugin`):** Run `agy plugin uninstall context-monitor` (or remove via **Customizations > Installed**). To delete saved data optionally, remove only `~/.gemini/antigravity/plugin_data/context-monitor/` and `~/.gemini/config/context-monitor-state/` (never the parent `plugin_data/` directory).
- **Standalone IDE `.vsix`:** Uninstall in the IDE Extensions view. To delete saved data optionally, remove `~/.gemini/config/context-monitor-state/` (and `~/.gemini/antigravity/plugin_data/context-monitor/` if you also used Marketplace / `agy`).

## 6. Still stuck?
Run `node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline` (or `node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline` in PowerShell) to verify local transcript reading, check `node -v` (requires `>= 18` for runtime, `>= 20` for source builds), and open a GitHub Issue using the Bug Report form or email **<contact@metamind.vip>**.
