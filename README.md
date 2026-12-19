# Context Monitor for Google Antigravity (`v3.5.0`) — by Meta Mind

**English** | [Tiếng Việt](README.vi.md) | [简体中文](docs/zh-CN/README.md) | [繁體中文](docs/zh-TW/README.md) | [日本語](docs/ja/README.md) | [한국어](docs/ko/README.md) | [Español](docs/es/README.md) | [Français](docs/fr/README.md) | [Deutsch](docs/de/README.md) | [Português](docs/pt/README.md) | [Italiano](docs/it/README.md) | [Polski](docs/pl/README.md) | [Bahasa Indonesia](docs/id/README.md) | [ไทย](docs/th/README.md) | [हिन्दी](docs/hi/README.md)

[![Version](https://img.shields.io/badge/version-3.5.0-4f8ff7)](#documentation)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](#how-context-monitor-works)
[![Languages](https://img.shields.io/badge/languages-15%20packs%20%2B%20Auto--Sync-9b72f2)](#multilingual-system-15-languages)
[![Platforms](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#install-and-uninstall)
[![Privacy](https://img.shields.io/badge/privacy-local--only%20%C2%B7%20zero%20telemetry-16794b)](PRIVACY.md)
[![License](https://img.shields.io/badge/license-PolyForm--Noncommercial--1.0.0-e87d35)](LICENSE)

> **Author:** David Pham · **Brand:** [Meta Mind](https://metamind.vip) · **Contact:** <contact@metamind.vip> · **License:** [PolyForm Noncommercial License 1.0.0](LICENSE)

A **real-time**, **15-language**, **zero-`npm`**, **local-only** context window, prompt cache, and `/swarm` token telemetry monitor for **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI**, and **Terminal CLI** across Windows, macOS, and Linux.

[Key features](#key-features) · [How it works](#how-context-monitor-works) · [15 languages](#multilingual-system-15-languages) · [Install and uninstall](#install-and-uninstall) · [Terminal CLI](#terminal-cli-mode) · [Platform boundaries and privacy](#platform-boundaries-and-privacy) · [Contribute and build](#contribute-and-build-from-source) · [License](#maintainer-license-and-legal-notices)

---

<p align="center">
  <img src="docs/assets/widget-hero-showcase.png" alt="Context Monitor for Google Antigravity — Full uncropped Side Panel in Dark and Light themes (English)" width="100%" />
</p>
<p align="center">
  <em>Full uncropped 2× Retina views rendered directly from <code>plugin/server/ui.html</code> — inspect full-resolution <a href="docs/assets/widget-full-dark.png">Dark theme screenshot</a> · <a href="docs/assets/widget-full-light.png">Light theme screenshot</a> · <a href="docs/assets/widget-diagnostics-expanded.png">Expanded diagnostics screenshot</a>.</em>
</p>

---

## One unified core across 4 surfaces

Context Monitor ships pre-built, zero-dependency bundles that share a single analytics engine (`lib/analyzer.mjs`), 15-language dictionary (`lib/i18n.mjs`), single-file UI (`ui.html`), and unified local state:

| Surface | What you get | Token cost |
|---|---|---|
| **Antigravity App** | Interactive Side Panel (`aux_pane`) and Global Sidebar MCP App (`context-monitor_cm`), Turn-1 Auto-Open with minimized-window recovery, optional zero-token inline chat status line, `Copy /compact & continue`, and `/context` slash command. | **`0` tokens** on 2s live UI polls and inline status bars |
| **Antigravity IDE** | Native IDE Extension (unpacked and standalone `.vsix`): always-on Status Bar (`64.1% · 328.4K/512K` with warning and danger highlights), localized Sidebar Panel, Remote SSH/WSL URI-aware matching, and Restricted Mode support. | **`0` tokens** |
| **Antigravity CLI (`agy`)** | SEP-1865 capability-gated read-only `open_context_monitor` tool (hides and rejects app-only mutation tools on text-only clients), `/context` skill, and lifecycle hooks. | Minimal 10-key summary only when invoked |
| **Terminal CLI (`cli.mjs`)** | Standalone live dashboard and watcher (`--watch`, `--oneline`, `--list`, `--json`) for PowerShell, Windows Terminal, macOS Terminal/iTerm2, and Linux/tmux. | **`0` tokens** |

---

## Key features

- **Exact real-time token telemetry and incremental byte-offset parser:** Reads `input_tokens`, `cache_read_tokens`, `output_tokens`, and `CHECKPOINT` records directly from Antigravity's local `transcript.jsonl`. Long-lived MCP and IDE processes parse only newly appended delta bytes (`~4.1–6.4 ms` measured on a synthetic 8.6 MB / 14,000-line log).
- **15 languages with automatic locale sync:** Defaults to `Auto` (syncs with Antigravity App or IDE UI language and falls back to **English**) with a keyboard-accessible WAI-ARIA language picker (`EN ▾`). Formats numbers using `K / M / B` internationally and `N / Tr / Tỷ` in Vietnamese.
- **Exact-sum breakdown and checkpoint math:** Displays a multicolor stacked progress bar and exact-sum legend (`Messages`, `MCP Tools`, `System Tools`, `Checkpoint Summary`, `System Prompt`, `Skills`, `Custom Agents`, `Memory / Rules Files`, `Since Last Update`, `8% Compaction Reserve Buffer`, `Free Space`) that resets dynamic pools on `CHECKPOINT`.
- **Live Subagent and `/swarm` Command Center:** Reads `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json`, and child transcripts — showing `Running` / `Waiting` / `Done` / `Stopped` pills, per-agent context bars, active task progress, combined team token totals, and guard exemption so background workers are never terminated by user thresholds.
- **Universal model and Orchestrator detection:** Normalizes model identifiers (`Gemini 4 Neon (XHigh)`, `Gemini Helium (High)`, `Gemini 4 Carbon`, `Gemini 4 Hydrogen`, `GPT-5.4`, `Claude`, and future IDs) with calibrated context ceilings (`512K`, `1M`, `400K`, `200K`), adaptive ceiling expansion (`> 1.18×`), and **Orchestrator** (`Planner → Executor`) handoff tracking.
- **Deep diagnostics suite:** Burn-rate ETA forecast (`~N turns to compact`), **Top Token-Heavy Steps** with causal file or command labels, **Prompt Cache Health** and Cache Drop diagnostics, local **5h / 7d Rolling Usage** (by Project and Model), and **Environment Inspector** (MCP Servers, Rules budget, Skills, Custom Agents, Checkpoints, Turn History, Guard History).
- **Turn-1 Auto-Open with minimized-window recovery:** Silently opens the Side Panel on Turn 1 of each new root chat in Antigravity App (skips IDE, CLI, subagents, `/swarm` workers, and explicit `/context`). If the window was minimized during Turn 1, retries with progressive backoff up to 8 attempts and stops permanently once mounted so manual `×` closes are respected.
- **Smart `Copy /compact & continue` and `Stop` hook:** Copies exact `/compact` (8 characters, **no trailing space**) so pasting opens Antigravity's native blue `compact` slash-command chip (`Enter` → `Enter` triggers native `CHECKPOINT` compaction), while arming a 15-minute one-shot per-conversation `Stop` hook that prompts the agent to continue right after compaction completes.
- **Per-window and per-conversation isolation:** Each open chat window maintains an independent panel lock (`This chat`), per-chat preference overrides, isolated `conv/<id>.json` state, and cross-process file locking (`withStateLock`). Opening manually via `+ → Context Monitor` detects unbound launches (`bindingSource: 'fallback'`) and switches to `Auto-follow latest` instead of locking onto another project's chat.
- **WCAG-AA Dark, Light, and High-Contrast themes:** Syncs with the host theme, preserves `>= 4.5:1` contrast ratios in Dark, Light, High-Contrast, and Forced-Colors modes, includes dual-theme **Meta Mind** branding, and fits narrow `220–360px` Side Panels without horizontal overflow.

---

## How Context Monitor works

Context Monitor operates locally on your machine with strict separation between read-only analytics and minimal host-side persistence. For the full technical specification, see the [Technical and multilingual guide](docs/HOW_IT_WORKS.md), [Architecture overview](docs/ARCHITECTURE.md), and [Data contracts and schemas](docs/DATA_CONTRACTS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Chat Windows & Subagents / Swarm"]
    PANEL["Side Panel / IDE Sidebar / Terminal CLI"]
  end

  subgraph Brain["Local Read-Only Brain & Workspace Files"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json & subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, MCP config"]
  end

  subgraph Plugin["Context Monitor Engine (Local-Only · Zero Telemetry)"]
    AN["lib/analyzer.mjs\n(Pure-Read Incremental Parser + 15-Language i18n)"]
    MCP["server/mcp-server.bundle.mjs\n(SEP-1865 MCP App · Strict CSP · 10-Key Model Allowlist)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["Unified State ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Lifecycle Events" --> HK
  PANEL <-- "JSON-RPC / Webview Bridge (0 AI tokens)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Read-Only (realpathSync Contained)" --> TR & SW & ENV
  HK -- "Locked Atomic Writes" --> ST
  MCP -- "User Prefs / Guard / Compact-Continue Only" --> ST
```

### Step-by-step operational mechanics

1. **Exact context measurement (`PLANNER_RESPONSE`):**
   - Antigravity writes each model turn into a local JSONL transcript under `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/`, or `~/.gemini/antigravity-cli/brain/`. Each candidate file path is verified on the **final resolved file** via `realpathSync` containment inside those three directories (escaping symlinks and junctions are rejected).
   - Active context window occupancy is read directly from the latest non-zero `PLANNER_RESPONSE` step:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` is strictly read-only: 2-second UI polls (8s when unfocused) perform **zero disk writes** and **zero LLM calls**.

2. **Exact-sum breakdown and `CHECKPOINT` cycle awareness:**
   - Static overhead (`Rules` measured 1:1 up to Antigravity's `20K` budget, `Skills`, `Custom Agents`, `System Prompt`, and `MCP` schemas) stays unscaled.
   - Dynamic conversation categories (`Messages`, `MCP Tools`, `System Tools`, `Checkpoint Summary`, and `Since Last Update`) scale proportionally so the active rows sum to `currentContextTokens` to the exact integer.
   - When native `CHECKPOINT` runs, dynamic accumulators reset and `awaitingPostCheckpoint` holds guard alerts until the first positive planner measurement of the new cycle arrives (preventing stale pre-checkpoint spikes from misfiring).

3. **Smart `/compact & continue` compatible with Antigravity's composer:**
   - Antigravity's composer triggers native `CHECKPOINT` compaction only when `/compact` is selected from its native slash-command popup chip (pasting `/compact ` with a trailing space or `/compact <instruction>` sends plain text without compacting).
   - Clicking **`Copy /compact & continue`** copies exact **`/compact`** (8 characters, no trailing space) so pasting immediately opens the blue `compact` popup (`Enter` selects chip → `Enter` compacts), while calling app-only `app_set_compact_continue` to arm a 15-minute one-shot flag in `conv/<id>.json`. When `CHECKPOINT` finishes and Antigravity fires the `Stop` hook, `hooks/track-context.mjs` atomically consumes the flag and returns `{"decision": "continue", "reason": "<localized resume instruction>"}`.

4. **Non-locking threshold guard and child worker safety:**
   - Default mode (`auto_compact`) injects concise soft guidance without locking chat.
   - Optional `pause_at_limit` mode can pause **only** on internal tool loops (`invocationNum >= 1`), strictly once per checkpoint cycle — it **never** blocks `invocationNum === 0` (your own prompt) and **always** exempts child subagents and `/swarm` workers (verified via parent-child metadata across all brain directories before inspecting transcript lines).

5. **Deep diagnostics and Environment Inspector:**
   - All 8 diagnostic drawers remain accessible in one click without cluttering the primary gauge:

<p align="center">
  <img src="docs/assets/widget-diagnostics-expanded.png" alt="Context Monitor — Expanded deep diagnostics and Environment Inspector (English)" width="480" />
</p>

---

## Multilingual system (15 languages)

Context Monitor bundles **15 zero-dependency language packs** inside `plugin/lib/i18n.mjs`, with automatic host-locale synchronization and English fallback:

<p align="center">
  <img src="docs/assets/widget-multilingual-showcase.png" alt="Context Monitor — 15-language picker and live localization in English, Vietnamese, and Japanese" width="100%" />
</p>

### How multilingual auto-sync works

1. **`Auto` mode by default (`language: "auto"`):**
   - Detects the active locale from Antigravity App (`hostContext.locale`) or Antigravity IDE (`vscode.env.language`), normalizes BCP-47 tags (for example, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, `es-MX` → `es`), and falls back to **English (`EN`)** for any unmapped locale.
2. **Instant 1-click manual override (`EN ▾` header picker):**
   - Keyboard-accessible WAI-ARIA `role="listbox"` menu supporting `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, and `Escape` with focus preservation across re-renders (`btn-lang-picker`).
   - Persists globally in `prefs.json` and syncs bidirectionally across **Antigravity App**, **Antigravity IDE**, and **Terminal CLI**.
3. **Cross-surface localization and localized number formatting:**
   - Localizes every surface from the same dictionary: Side Panel UI, IDE Status Bar and Markdown tooltip, zero-token inline chat status line, threshold alerts, `/compact & continue` resume prompt, `/context` summary, **Copy report**, and `cli.mjs --lang <code>`.
   - Formats numbers using **`K / M / B`** with `.` decimals internationally (`328.4K`, `1.48M`, `64.1%`) and **`N / Tr / Tỷ`** with `,` decimals in Vietnamese (`328,4 N`, `1,48 Tr`, `64,1%`).

| Code | Native name | Locale (`Intl`) | Token units | Code | Native name | Locale (`Intl`) | Token units |
|---|---|---|---|---|---|---|---|
| `EN` | English *(default)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## Platform boundaries and privacy

Context Monitor follows Google Antigravity's documented plugin boundaries (see [Platform boundaries and lessons learned](docs/PLATFORM_BOUNDARIES.md) and the [Privacy policy](PRIVACY.md)):

| Capability | Status | Exact technical behavior |
|---|---|---|
| Real-time exact context tokens, cache hits, output, `/swarm`, and subagents | **Supported** | Read directly from Antigravity's local `transcript.jsonl`, `swarm/members.json`, and `subagents/*.json`. |
| Local 5h and 7d rolling token totals (by Project and Model) | **Supported** | Aggregated locally across session transcripts stored on your device. |
| Official Google AI account `% Weekly / 5h Quota` | **Not claimed** | Private to Google; Antigravity provides no public API. Context Monitor never probes undocumented host endpoints — check Google's native **Usage** indicator for account quota percentages. |
| Triggering native `CHECKPOINT` programmatically from a button or hook | **Not possible on App** | Verified on Antigravity App: neither `app.sendMessage('/compact')` nor sidecars trigger native compaction. Instead, **Copy `/compact & continue`** copies exact `/compact` for 2-keystroke native compaction (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) and uses the `Stop` hook to resume afterward. |
| Outbound internet traffic, telemetry, or analytics | **Zero (`0`)** | No remote endpoints; `_meta.ui.csp` declares empty allowlists (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), build-time SHA-256 standalone CSP, and Zod `jitless: true` (`0` CSP violations verified in Chrome). |
| Model-visible privacy minimization (`open_context_monitor`) | **Enforced** | Returns only a strict 10-key numeric allowlist to the LLM — omitting chat titles, raw user prompts, local paths, hostnames, MCP commands/URLs, and other conversations. |
| Editing `~/.gemini/config/config.json` | **Never** | Antigravity discovers `~/.gemini/config/plugins/context-monitor/` automatically; Context Monitor only reads `config.json` to detect disabled plugins. |

---

## Install and uninstall

### Prerequisites

- **End users (prebuilt zero-`npm` runtime):** Google Antigravity and **Node.js 18+** (`node -v`). No `npm install` or build tools are required.
- **Contributors building from source:** **Node.js 20+** (required by `@modelcontextprotocol/ext-apps@1.7.5`, which declares `engines.node >= 20`).

Verify your Node.js version first:

```bash
node -v
```

**Expected result:** Prints `v18.x.x` or newer (for example, `v20.20.2` or `v22.24.0`).

### Option 1 — Install from a cloned repository or extracted archive (recommended)

This procedure works immediately from any local Git clone or downloaded GitHub ZIP/tarball archive, including folders whose paths contain spaces.

1. Open a terminal and change to the extracted or cloned repository directory:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(Optional)* Preview all installation steps without modifying any files:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Run the zero-`npm` installer:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**Expected result:** The installer prevalidates targets and IDE `extensions.json`, stages and verifies the bundle (required non-empty files, JS syntax, live stdio MCP `initialize` + `tools/list` contract for text-only `1` tool and MCP Apps UI `5` tools, plus live `resources/read` parity with staged `server/ui.html`) before swapping into `~/.gemini/config/plugins/context-monitor/`, installs the native **Antigravity IDE** extension if detected (rolling back App, IDE, and registry changes automatically if IDE registration fails), and prints `[install] SUCCESS! Context Monitor is ready.` with exit code `0`.

**Optional flags for `install.mjs`:**
- `--dry-run`: Validate target ownership and IDE `extensions.json` without writing files.
- `--skip-refresh`: Skip the local loopback `RefreshMcpServers` notification.
- `--skip-ide`: Install the Antigravity App/CLI plugin only.
- `--target <path>`: Install into an empty or existing Context Monitor directory.
- `--ide-ext-dir <path>`: Install the IDE extension into a specific extensions directory.

### Option 2 — Install directly from GitHub (one-shot clone and install)

Clone the official repository into a temporary folder, run the zero-`npm` installer, and clean up automatically:

- **macOS / Linux (Bash):**
  ```bash
  REPO_URL="https://github.com/metamindvip/context-monitor-antigravity.git"
  tmp="$(mktemp -d)"
  git clone --depth 1 "$REPO_URL" "$tmp" && node "$tmp/install.mjs"
  status=$?
  rm -rf "$tmp"
  exit $status
  ```
- **Windows (PowerShell):**
  ```powershell
  $RepoUrl = "https://github.com/metamindvip/context-monitor-antigravity.git"
  $tmp = Join-Path $env:TEMP ("ctxmon-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  $exitCode = 1
  try {
    git clone --depth 1 $RepoUrl $tmp
    if ($LASTEXITCODE -eq 0) {
      node (Join-Path $tmp "install.mjs")
      $exitCode = $LASTEXITCODE
    }
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
  exit $exitCode
  ```

### Option 3 — Install with the Antigravity CLI (`agy plugin`) or manual copy

Per the [Google Antigravity Build Plugins guide](https://antigravity.google/docs/build-plugins/), run from the repository root:

```bash
# Validate strictly against Google Antigravity's plugin schema
agy plugin validate --strict ./plugin

# Install the plugin bundle via the official Antigravity CLI
agy plugin install ./plugin

# Verify installation
agy plugin list
```

Alternatively, copy `plugin/` manually to:
- **Global (all workspaces):** `~/.gemini/config/plugins/context-monitor/`
- **Workspace-scoped (single project):** `.agents/plugins/context-monitor/`

*(Direct `agy plugin` and manual copy installs execute `"command": "node"` from `plugin/mcp_config.json`, requiring Node.js 18+ on `PATH`. Lifecycle hooks bundle `bin/run-node.cmd` and `bin/run-node.sh` launchers automatically.)*

### Option 4 — Install the standalone Antigravity IDE `.vsix`

1. In Antigravity IDE, open **Extensions → `...` → Install from VSIX...**.
2. Select `ide-extension/dist/context-monitor-ide.vsix`.
3. Run **Developer: Reload Window** (`Ctrl+Shift+P` on Windows/Linux or `Cmd+Shift+P` on macOS).

### Open Context Monitor after installing

- Type **`/context`** in any Antigravity chat (or click **`+` → Context Monitor** in the Side Panel), or click the **Context Monitor** icon or Status Bar indicator in Antigravity IDE.
- Saved preferences live in your plugin-owned state directory (`~/.gemini/antigravity/plugin_data/context-monitor/` for Marketplace/`agy` installs or `~/.gemini/config/context-monitor-state/` for GitHub App, IDE, and Terminal CLI), with bidirectional `prefs.json` sync between both locations.

### Uninstall and optional data removal

Default uninstall removes installed plugin code while preserving your saved preferences and session data — including legacy `.state/` data stored inside older plugin installations — so reinstalling or keeping another surface (App or IDE) never loses your settings.

#### How state paths and uninstall flags work

Context Monitor resolves its active state directory in the following precedence order:

1. `CONTEXT_MONITOR_STATE_DIR` (when explicitly configured), else
2. Host `PLUGIN_DATA` or `ANTIGRAVITY_PLUGIN_DATA` (typically `~/.gemini/antigravity/plugin_data/context-monitor/` for Marketplace / `agy plugin` installs), else
3. `~/.gemini/config/context-monitor-state/` (shared by GitHub App, Antigravity IDE, and Terminal CLI).

| Flag or mode | Exact tested behavior |
|---|---|
| **Default uninstall** *(no `--remove-data`)* | Removes the installed App plugin and detected default Antigravity IDE extension while **preserving** external state directories. If the installed plugin folder still contains legacy `.state/` files (such as `prefs.json`, `sessions.json`, `active.json`, `guard-history.json`, or `conv/*.json`), the uninstaller copies them into your resolved state directory (or into a sibling `<target>.state-preserved` folder for custom targets without a dedicated override) and verifies every file's SHA-256 hash before removing the plugin folder, so reinstalling reads your preferences and session data back. If a legacy file conflicts with a different file already at the destination, or if a copy, backup, or file-lock error occurs, uninstall exits non-zero, preserves the original `.state/` and files intact, and reports what remains unfinished. |
| **`--dry-run`** | Runs the exact same ownership, custom-target scope, resolved-state, and legacy `.state/` conflict checks as a real uninstall, printing planned actions (and any remaining profile mirror copy) without modifying any files. |
| **`--remove-data`** | Deletes **only the single resolved plugin-owned state directory** for the targeted installation (following the 3-step precedence above), plus any legacy `.state/` inside the removed plugin folder. **Host/shared mirror note:** If you previously used both Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) and GitHub App/IDE/CLI (`~/.gemini/config/context-monitor-state/`), running `--remove-data` in a standard shell deletes `~/.gemini/config/context-monitor-state/` while leaving `~/.gemini/antigravity/plugin_data/context-monitor/` intact (and vice versa when `PLUGIN_DATA` or `ANTIGRAVITY_PLUGIN_DATA` is set). The command prints any untouched mirror path so you can delete it explicitly if you want both copies gone. |
| **`--keep-prefs`** | Copies the newest readable `prefs.json` within the targeted installation's scope to `~/.gemini/config/context-monitor-prefs.backup.json` (or beside the custom override/target for custom installs), verifies both JSON validity and byte-for-byte SHA-256 read-back, and aborts non-zero without deleting anything if backup fails. |
| **Custom targets** (`--target <path>`, `--ide-ext-dir <path>`, or a self-installed custom copy) | Affect **only** their own installation (running `--ide-ext-dir` without `--target` leaves the default App plugin untouched). Passing `--remove-data` on a custom target is **refused** (exits non-zero before removing the installation or touching data) unless `CONTEXT_MONITOR_STATE_DIR` is set to a dedicated directory whose **resolved real path** does not overlap the active profile's shared state (`~/.gemini/config/context-monitor-state/`), host plugin-data (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), protected base directories, symlinks, or foreign files. |

#### GitHub or local checkout install (`node install.mjs`)

`install.mjs` copies a self-contained `uninstall.mjs` into `~/.gemini/config/plugins/context-monitor/`, so you can uninstall even after deleting the source checkout.

1. *(Optional)* Preview all planned actions, legacy `.state/` preservation, and scope checks without modifying files:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. Run a default uninstall (removes App plugin and detected IDE extension; preserves external state and migrates any legacy `.state/` data with SHA-256 verification):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(Optional)* Delete the resolved plugin-owned state directory during uninstall (add `--keep-prefs` to save and SHA-256 verify `prefs.json` before deletion):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - If you also used Marketplace/`agy plugin` and want to remove the remaining host plugin-data copy, delete only `~/.gemini/antigravity/plugin_data/context-monitor/` (never delete the parent `plugin_data/` directory).

**Expected result:** On default uninstall, the command removes `~/.gemini/config/plugins/context-monitor/` (and the detected IDE extension entry), preserves or migrates your local state with SHA-256 verification, and exits with code `0`. If a file is locked or a legacy `.state/` conflict is detected, the command exits non-zero, preserves ownership manifests or original data, and prints the remaining path(s) so you can resolve the issue and retry.

#### Google Antigravity Marketplace or `agy plugin` install

1. Remove the plugin via **Customizations > Installed** or run:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(Optional)* To remove Context Monitor's plugin-owned state copies, delete only these plugin-specific directories (never delete the parent `plugin_data/` directory):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Standalone Antigravity IDE `.vsix` install

1. Uninstall **Context Monitor — Meta Mind** from the IDE Extensions view and reload the window.
2. *(Optional)* To remove saved local state shared by IDE and CLI, delete `~/.gemini/config/context-monitor-state/` (and `~/.gemini/antigravity/plugin_data/context-monitor/` if you also used Marketplace/`agy`).

---

## Terminal CLI mode

Monitor context usage directly inside **PowerShell, Windows Terminal, macOS Terminal/iTerm2, or Linux/tmux** with **0 extra AI tokens**:

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang en
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang vi
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list
  ```

| Flag | Description |
|---|---|
| `--watch`, `-w` | Continuously refresh the live dashboard in place |
| `--interval <1..60>` | Refresh interval in seconds for `--watch` (default: `2`) |
| `--oneline` | Compact single-line summary for shell prompts or `tmux` status bars |
| `--list` | List recent user conversations across workspaces (excludes child workers) |
| `--conv <id>` | Target a specific conversation UUID |
| `--lang <code>` | Override output language (`en`, `vi`, `ja`, `ko`, `de`, `fr`, `es`, `zh-CN`, and more) |
| `--json` | Output a sanitized JSON snapshot (secret-redacted, origin-only MCP metadata) |
| `--no-color` | Disable ANSI colors for piping or logging |

---

## Measured performance characteristics

*(Measured on Windows 11 x64, Node.js v26.5.0, synthetic 8.60 MB / 14,000-line JSONL transcript):*
- **Warm cache hit (unchanged file, long-lived MCP/IDE process):** `~3.5–4.7 ms` (`parseTranscriptCached` skips disk I/O via `(mtimeMs, size, ino)` key).
- **Incremental 1-line append (long-lived MCP/IDE process):** `~4.1–6.4 ms` (reads only appended delta bytes from the last committed newline offset instead of re-reading 8.60 MB).
- **Cold full parse (8.60 MB / 14,000 lines):** `~35–53 ms`.
- **Cold lifecycle hook (`node hooks/track-context.mjs` on 8.60 MB):** median `~150 ms` (`140–162 ms` across 5 cold spawns, including Node.js startup and full transcript parse).

---

## Contribute and build from source

**Prerequisites for contributors:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` declares `engines.node >= 20`) and `npm`.

All runtime artifacts (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) and `THIRD_PARTY_NOTICES.md` are pre-built so end users never run `npm install`.

GitHub Actions CI defines two verification tiers:
- **Zero-`npm` prebuilt runtime smoke check:** `windows-latest`, `macos-latest`, and `ubuntu-latest` on **Node 18, 20, and 22**.
- **Source build, audit, byte-for-byte parity, and full regression suite:** `windows-latest`, `macos-latest`, and `ubuntu-latest` on **Node 20 and 22**.

From the repository root:

```bash
# 1. Install pinned build dependencies and rebuild all runtime bundles + notices (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. Run the full automated regression suite
node tests/verify-all.mjs

# 3. Run the local Node fallback schema & parity validator
node scripts/validate-plugin-fallback.mjs

# 4. Run the official Google Antigravity CLI strict validator (when agy is installed)
agy plugin validate --strict plugin

# 5. Preview diff and deploy safely to your local Antigravity App & IDE
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## Documentation

### English (primary)
- [How Context Monitor works (technical and multilingual guide)](docs/HOW_IT_WORKS.md)
- [Architecture overview](docs/ARCHITECTURE.md)
- [Data contracts and schemas](docs/DATA_CONTRACTS.md)
- [Platform boundaries and lessons learned](docs/PLATFORM_BOUNDARIES.md)
- [Troubleshooting guide](docs/TROUBLESHOOTING.md)
- [Antigravity Marketplace readiness checklist](docs/MARKETPLACE_READINESS.md)
- [GitHub and Marketplace release guide (EN / VI)](docs/GITHUB_RELEASE_GUIDE.md)
- [Release changelog](CHANGELOG.md) ([docs copy](docs/CHANGELOG.md))

### Tiếng Việt (secondary)
- [Giới thiệu và cài đặt nhanh (Tiếng Việt)](README.vi.md)
- [Hướng dẫn sử dụng chi tiết, cơ chế hoạt động và xử lý lỗi](docs/vi/HUONG_DAN_CHI_TIET.md)

### Additional languages (13 native guides)

| Language | Overview and quickstart | Detailed guide, how it works, and troubleshooting |
|---|---|---|
| **简体中文 (Simplified Chinese)** | [简介与快速安装（简体中文）](docs/zh-CN/README.md) | [详细使用指南、工作原理与故障排除](docs/zh-CN/GUIDE.md) |
| **繁體中文 (Traditional Chinese)** | [簡介與快速安裝（繁體中文）](docs/zh-TW/README.md) | [詳細使用指南、運作原理與疑難排解](docs/zh-TW/GUIDE.md) |
| **日本語 (Japanese)** | [概要とクイックインストール（日本語）](docs/ja/README.md) | [詳細ガイド・仕組み・トラブルシューティング](docs/ja/GUIDE.md) |
| **한국어 (Korean)** | [소개 및 빠른 설치 (한국어)](docs/ko/README.md) | [상세 사용 가이드, 작동 원리 및 문제 해결](docs/ko/GUIDE.md) |
| **Español (Spanish)** | [Introducción e instalación rápida (Español)](docs/es/README.md) | [Guía detallada, cómo funciona y solución de problemas](docs/es/GUIDE.md) |
| **Français (French)** | [Présentation et installation rapide (Français)](docs/fr/README.md) | [Guide détaillé, fonctionnement et dépannage](docs/fr/GUIDE.md) |
| **Deutsch (German)** | [Übersicht und Schnellinstallation (Deutsch)](docs/de/README.md) | [Ausführliche Anleitung, Funktionsweise und Fehlerbehebung](docs/de/GUIDE.md) |
| **Português (Brasil)** | [Visão geral e instalação rápida (Português)](docs/pt/README.md) | [Guia detalhado, como funciona e solução de problemas](docs/pt/GUIDE.md) |
| **Italiano (Italian)** | [Panoramica e installazione rapida (Italiano)](docs/it/README.md) | [Guida dettagliata, funzionamento e risoluzione problemi](docs/it/GUIDE.md) |
| **Polski (Polish)** | [Przegląd i szybka instalacja (Polski)](docs/pl/README.md) | [Szczegółowy przewodnik, zasada działania i rozwiązywanie problemów](docs/pl/GUIDE.md) |
| **Bahasa Indonesia** | [Ringkasan dan instalasi cepat (Bahasa Indonesia)](docs/id/README.md) | [Panduan lengkap, cara kerja, dan pemecahan masalah](docs/id/GUIDE.md) |
| **ไทย (Thai)** | [ภาพรวมและการติดตั้งอย่างรวดเร็ว (ภาษาไทย)](docs/th/README.md) | [คู่มือฉบับเต็ม กลไกการทำงาน และการแก้ปัญหา](docs/th/GUIDE.md) |
| **हिन्दी (Hindi)** | [परिचय और त्वरित इंस्टॉलेशन (हिन्दी)](docs/hi/README.md) | [विस्तृत गाइड, कार्यप्रणाली और समस्या निवारण](docs/hi/GUIDE.md) |

---

## Maintainer, license, and legal notices

- **Maintainer and author:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip>)
- **Software license:** [PolyForm Noncommercial License 1.0.0](LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Note that this is a noncommercial source-available license, not an OSI-approved open-source license.

| Use case | Permitted? |
|---|---|
| Personal use, study, research, hobby, and non-profit projects | **Yes — Free** |
| Inspecting source code, submitting bug reports, and opening pull requests | **Yes** *(see [Contributing guidelines](CONTRIBUTING.md))* |
| Noncommercial use, modification, and redistribution with `LICENSE`, `NOTICE`, `TRADEMARK.md`, and `THIRD_PARTY_NOTICES.md` intact | **Yes** *(within the terms of [PolyForm Noncommercial License 1.0.0](LICENSE))* |
| Commercial use, reselling, paid courses/bundles, SaaS, or charging fees | **No** — requires a written commercial license (<contact@metamind.vip>) |
| Using the **Meta Mind** name or logo on forks or unofficial distributions | **No** *(see [Trademark guidelines](TRADEMARK.md))* |

*(Tiếng Việt: Phần mềm được phát hành miễn phí cho mục đích cá nhân, học tập, nghiên cứu, chỉnh sửa và chia sẻ phi thương mại theo đúng điều khoản giấy phép **PolyForm Noncommercial 1.0.0** khi giữ nguyên đầy đủ thông báo bản quyền. Nghiêm cấm kinh doanh, bán lại, đóng gói thu tiền hoặc dùng logo **Meta Mind** cho bản chỉnh sửa khi chưa có văn bản đồng ý từ **David Pham — contact@metamind.vip**.)*

- [Copyright and attribution notice](NOTICE)
- [Third-party open-source notices (verbatim per bundle)](THIRD_PARTY_NOTICES.md)
- [Privacy policy (local-only and plugin–host boundary)](PRIVACY.md)
- [Security policy](SECURITY.md)
- [Trademark guidelines](TRADEMARK.md)
- [Contributing guidelines and inbound license](CONTRIBUTING.md)
- [Code of conduct](CODE_OF_CONDUCT.md)
- [Support guide](SUPPORT.md)
- **Disclaimer:** Independent community project by **Meta Mind**; not affiliated with, endorsed by, or sponsored by Google LLC. Google and Google Antigravity are trademarks of Google LLC.
