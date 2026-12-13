# Context Monitor for Antigravity IDE

![Context Monitor icon](media/icon.svg)

Monitor your active Google Antigravity context window, prompt cache hit rate, token burn forecast, and 5-hour or 7-day local usage directly from the Antigravity IDE status bar and sidebar.

## Features

- **Always-on status bar indicator:** Displays live context percentage and token count for the active workspace conversation.
- **Interactive sidebar panel:** Renders the same 15-language Context Monitor dashboard used in Antigravity App, with Dark and Light themes and per-render nonce Content Security Policy (`script-src 'nonce-...'`).
- **Workspace isolation:** Automatically binds to the active IDE workspace and keeps each conversation's settings separate.
- **Zero-telemetry local reads:** Reads only local Antigravity transcripts under `~/.gemini/antigravity*/brain/` and local workspace configuration files. Makes zero outbound network requests.
- **Shared local preferences:** Synchronizes preferences in `~/.gemini/config/context-monitor-state/prefs.json` so settings match Antigravity App and the Terminal CLI.

## Prerequisites

- **Antigravity IDE** (VS Code engine `^1.90.0`).
- Local Antigravity session transcripts in `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/`, or `~/.gemini/antigravity-cli/brain/`.

## Install from VSIX

1. Open Antigravity IDE.
2. Open the **Extensions** view, select **`...` > Install from VSIX...**, and choose `context-monitor-ide.vsix`.
3. Open the Command Palette (`Ctrl+Shift+P` on Windows/Linux or `Cmd+Shift+P` on macOS) and run **Developer: Reload Window**.

**Expected result:** The **Context Monitor** icon appears in the Activity Bar and the live token gauge appears in the bottom status bar.

## Uninstall and optional data removal

1. Open the **Extensions** view in Antigravity IDE.
2. Select **Context Monitor — Meta Mind** and click **Uninstall**.
3. Reload the window to finish removing the extension.

Uninstalling the extension preserves your saved preferences and local session state.

To also delete Context Monitor's plugin-owned shared state directory (optional), remove `~/.gemini/config/context-monitor-state/` (if you also installed the Antigravity App plugin via Marketplace or `agy plugin`, a separate host copy may still exist at `~/.gemini/antigravity/plugin_data/context-monitor/` — delete only that plugin folder if you want both copies gone, never the parent `plugin_data/` directory):

- **macOS / Linux (Bash):**
  ```bash
  rm -rf "$HOME/.gemini/config/context-monitor-state"
  ```
- **Windows (PowerShell):**
  ```powershell
  Remove-Item -Recurse -Force "$HOME\.gemini\config\context-monitor-state"
  ```

## Privacy and platform boundaries

- Context Monitor makes zero outbound internet requests and collects zero telemetry.
- Official Google AI account quota percentages (`% Weekly` or `% 5h` plan limits) are not exposed by Antigravity APIs; Context Monitor aggregates only local session token totals on your device.
- Native `/compact` checkpoints cannot be triggered programmatically from a webview; clicking **Copy `/compact & continue`** copies `/compact` to your clipboard for native execution in chat.

## License and notices

- **Author:** David Pham — Meta Mind (<https://metamind.vip> · <contact@metamind.vip>)
- **Software license:** [PolyForm Noncommercial License 1.0.0](LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`) — free for personal, educational, research, and other noncommercial use, modification, and redistribution under the license terms. Commercial use requires separate written permission.
- **Copyright and attribution summary:** [Copyright and attribution notice](NOTICE)
- **Brand usage rules:** [Trademark guidelines](TRADEMARK.md)
- **Bundled third-party open-source licenses:** [Third-party open-source notices](THIRD_PARTY_NOTICES.md)

Independent community project by Meta Mind; not affiliated with, endorsed by, or sponsored by Google LLC. Google and Google Antigravity are trademarks of Google LLC.
