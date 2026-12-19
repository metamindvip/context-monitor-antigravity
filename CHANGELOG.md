# Changelog — Context Monitor for Google Antigravity

All notable changes to **Context Monitor** by **David Pham (Meta Mind)** are documented here.  
*(Also mirrored at [docs/CHANGELOG.md](docs/CHANGELOG.md).)*

---

## `v3.6.0` (2026-12-20) — Multilingual Update Notifications (15 Languages + EN Fallback) & Verified 1-Click Updater
Added privacy-respecting update notifications and verified 1-click upgrades for GitHub installations across Antigravity App, Antigravity IDE, and Terminal CLI:
- **Zero-Dependency Update Engine (`plugin/lib/updater.mjs` + `release-notes.json`):** Performs a lightweight, read-only daily check (max once per 24h, 3.5s timeout, zero telemetry/IDs/cookies) against `raw.githubusercontent.com`, strictly enforcing an HTTPS GitHub host allowlist, redirect validation, response size caps, and automatic origin gating (enabled by default on GitHub installs; **automatically disabled on Marketplace installs** and toggleable OFF in Settings for 100% offline mode).
- **15-Language Update Banner & Guaranteed English Fallback (`plugin/lib/i18n.mjs`, `plugin/ui-src/app.ts`):** Displays update notifications, localized release highlights, action buttons, and completion messages in the user's exact active language across all 15 supported packs, automatically falling back to English (`en`) whenever a locale or note is unavailable.
- **Verified 1-Click Update + Fallback CLI (`app_manage_update`, `plugin/cli.mjs --check-update` / `--update`):** Clicking **Update now** downloads the tagged release `.tar.gz`, unpacks it via a pure-Node Zip-Slip/symlink/bomb-safe POSIX/PAX extractor, verifies `plugin.json` name and exact version match, executes the atomic staged installer (`install.mjs` with full App + IDE sync and rollback), schedules a post-response loopback `RefreshMcpServers` reload, and displays a localized success banner instructing the user to close (`×`) and reopen the panel tab. If network/firewall blocks auto-update, a 1-click **Copy command** fallback is surfaced immediately.

## `v3.5.1` (2026-12-19) — Reliable Auto-Open Recovery for Auto-Rotated, Background & Minimized Sessions
Fixed a root-cause reliability failure where Antigravity sessions spawned automatically in the background (e.g., Auto-Rotate / Conversations API) or minimized during Turn 1 failed to recover their Context Monitor Side Panel once focused:
- **Explicit Retry Prompt Override (`hooks/track-context.mjs`):** Replaced the duplicate Turn-1 instruction on auto-open retries with a distinct `[Context Monitor Auto-Open RETRY #N]` directive explaining that the Side Panel has not mounted yet and must be called again in the current tool batch even though Turn 1 ran earlier (fixing 0% model compliance on retries caused by contradictory `"VERY FIRST tool call batch ... ONCE"` wording).
- **Non-Contradictory Silent Open Response (`server/mcp-server.mjs`):** Updated `open_context_monitor({ silent: true })` text acknowledgement to state accurately that panel opening was requested silently and to honor later retry hooks if the tab was unfocused when Turn 1 ran.
- **Background-Task Wakeup Separation & Faster Auto-Rotate Recovery (`hooks/track-context.mjs`, `lib/analyzer.mjs`):** Tracked per-conversation `autoOpenInTurnRetries`, `autoOpenUserTurnRetries`, `autoOpenLastUserTurns`, and salted non-reversible `autoOpenLastInputHash` so background-task wakeups (`invNum === 0` with unchanged `userTurns` and input) route through progressive in-turn backoff (`12s → 25s → 45s → 90s → 180s → 360s → 600s`, 7 retries over ~22 min) instead of burning the independent real user-turn retry budget (4 retries). Stops permanently the moment `aux_pane` mounts once (`panelConnectedAt`), preserving manual close (`×`).

## `v3.5.0` (2026-12-19) — Antigravity `v2.42.0` & `Gemini Helium` Compatibility Upgrade
Full alignment with Google Antigravity App `v2.39.0`–`v2.42.0`, `Gemini Helium` (Dec 18, 2026), Antigravity CLI `v1.5.30`, and Agent Plugins `1.1.0`:
- **`Gemini Helium` Calibrated `512K` Ceiling & `-tiered` Model Normalization:** Fixed `getModelMeta()` so `gemini-helium` / `gemini-helium-{low,medium,high,xhigh}` and human-formatted `"Gemini Helium (...)"` resolve accurately to their official **512K** context window (preventing false 1M / half-percentage gauges), shortened Orchestrator pills to `Helium`, and normalized Antigravity's internal `-tiered` routing suffix (e.g., `gemini-4-hydrogen-tiered-high` → `Gemini 4 Hydrogen (High)`) so 5h/7d "By Model" charts stay unified.
- **Native `rootConversationId` Hook Classification (`App v2.38.0+` / `v2.42.0`, `CLI v1.5.22+`):** Updated `classifyConversationRole()` and `hooks/track-context.mjs` to consume Antigravity's authoritative `rootConversationId` hook field for O(1) child subagent/workflow detection, immediate Turn-1 root-chat confirmation before transcript flush, and `parentConversationId` persistence for accurate 5h/7d parent-project token attribution.
- **Complete Antigravity `2.39.0`–`2.42.0` Customization Discovery Parity:** Extended `scanEnvironment()` to discover global cross-tool skills (`~/.agents/skills/` with precedence under `~/.gemini/config/skills/`), versioned skill packages (`skills/<pkg>/stable|semver/SKILL.md`), global/workspace rule locations (`~/.gemini/config/{GEMINI,AGENTS}.md`, `<ws>/.agents/{GEMINI,AGENTS}.md`, `_agents`/`_agent`), nested custom agents (`agents/<name>/agent.md`), workspace plugins (`<ws>/.agents/plugins/`), `.antigravity-plugin/plugin.json` / `.gemini-plugin/plugin.json`, Agent Plugins `1.0.0`/`1.1.0` portable `mcp.json` (+ `com.google.antigravity/mcp_config.json` overlay), plugin extra `skills` folders (symlink-contained), and paused/`needsReview` plugin status in `config.json`.
- **Windows Two-Slash `file://` Drive URI, Forked Usage & Swarm `2.42.0` Polish:** Fixed `decodeFileUriToPath()` so Windows two-slash drive URIs (`file://C:/...`, `file://c%3A/...`) decode as local drive paths instead of UNC shares; prevented forked conversations (`v2.39.0+`) from double-counting copied parent history in 5h/7d rolling totals; added `swarm` `action: 'model'` support for `name: 'all'` and sharded worker groups; added friendly `run_workflow` and `swarm` causal step labels in Top Token Eaters.

## `v3.4.2` (2026-12-07) — Re-Audit Closure: Strict Model Boundary, Ownership & Lock-Safe Uninstall, Focus & OCC Hardening
Closed all remaining open/partial findings from the independent `v3.4.1` re-audit, plus `/compact` chip activation and manual `+` unbound fallback hardening:
- **Installer/Uninstaller Ownership Proof & Canonical `realpathSync` (`P0-01`, `P1-08`):** Distinguished installed plugin directories (`.install-manifest.json` or verified legacy install markers) from source repository `plugin/` checkouts and standalone staging copies; applied `resolveCanonicalPath`/`realpathSync` to both raw and canonical paths on protected base checks and returned canonical `targetDir`; rewrote `uninstall.mjs` removal (`removeOwnedPluginDirSafe`) to remove non-reserved entries bottom-up first and atomically rename before deleting `plugin.json`/`.install-manifest.json`/`uninstall.mjs` so Windows locked-file retries after unlock succeed cleanly.
- **Verbatim Legal Notice Parity & CI Artifact Gate (`P0-02`, `P1-10`, `P3-05`):** Fixed `fast-uri` (`Gary Court` + `The Fastify team`), `zod` (`2025 Colin McDonnell`), `@modelcontextprotocol/ext-apps` (`2024-2025`), and `zod-to-json-schema` (`2020, Stefan Terdell`) copyright attributions in `NOTICE` with automated build-time copyright verification in `scripts/generate-third-party-notices.mjs`; added `Report/` to `.gitignore`; added `git diff --exit-code` + clean-tree enforcement in `.github/workflows/ci.yml` after clean rebuild; fixed stale `agy plugin remove` → `agy plugin uninstall` and `.state/` references in docs; removed literal author-machine IDs from `tests/verify-all.mjs`.
- **Strict Model-Visible Boundary, Turn-0 Isolation, Prompt Scrubbing & Parser Hardening (`P1-01`, `P1-04`, `P1-05`, `P1-06`, `P2-04`, `P2-06`, `P2-11`):** Restricted `open_context_monitor` (both normal and `silent: true`) to a strict 10-key allowlist (eliminating `title`/first user prompt, `turnHistory`, `topSteps`, `squad`, `env`, `prefs`, `guard`, `hostName`, paths, and `recentConversations`) with immediate UI hydration via app-only `app_get_context_state`; stopped Turn-0 `ambiguous/transcript_unavailable` hooks from updating `active.json`; scrubbed legacy `lastUserInput` across all state read/write paths including `markPanelConnected`; hardened `preferCompactTranscriptPath` against escaping file symlinks; replaced regex event-type sniffing with depth-1 top-level JSON scanning (`scanTopLevelJsonType`) + `ino` cache keys so nested `metadata.type` never shadows top-level `type`; implemented bidirectional `prefs.json` sync (monotonic `updatedAtMs`) between `PLUGIN_DATA` and `~/.gemini/config/context-monitor-state/` plus newest-prefs selection in `uninstall.mjs --keep-prefs`; strengthened incremental parser validation against same-inode same-size same-head in-place rewrites (`st.size > cached.size`, `committedTailBuf`, `midBuf`).
- **UI Focus Preservation, Zero-Violation CSP, Cross-OS Hook Launcher, IDE OCC & Diff Parity (`P2-07`, `P2-08`, `P2-10`, `P2-13`, `P3-04`, `P3-07`):** Preserved keyboard focus across forced `#root` re-renders (`restoreFocusId: 'btn-lang-picker'`) so Enter-selecting a language never drops focus to `BODY`; enabled Zod v4 `jitless: true` before `@modelcontextprotocol/ext-apps` initialization for `0` CSP eval violation reports in Chrome; added dual-OS zero-chmod hook launcher (`plugin/bin/run-node.cmd` + `plugin/bin/run-node.sh` with `<nul`/`</dev/null` stdin protection) in `plugin/hooks.json`; added Optimistic Concurrency Control (OCC) version verification + retry/rollback on IDE `extensions.json` updates; stripped `ANTIGRAVITY_PLUGIN_DATA` in `tests/verify-all.mjs` and `install.mjs`; hardened `scripts/diff-with-live.mjs` to check exact installed `nodeExecPath` existence and exact `hooks.json`/`bin/run-node.sh` parity.
- **Native `/compact` Chip Activation & Manual `+` Unbound Fallback (`Boundary J`, `Boundary K`):** Both `Copy /compact & continue` and `Copy /compact` copy exact `/compact` (8 characters, no trailing space) so Antigravity immediately pops open its native `compact` slash-command chip; `Copy /compact & continue` arms a 15-minute one-shot per-conversation `Stop` hook continuation (`app_set_compact_continue`) fired right after `CHECKPOINT`. Manual `+ → Context Monitor` launches without `conversationId` report `bindingSource: 'fallback'` and avoid falsely locking onto another chat.
- **UI Contrast & High-Contrast Polish (`UI-01`, `UI-02`, `UI-03`):** Preserved multicolor breakdown bars and swatches under Windows Forced Colors / High Contrast (`forced-color-adjust: none` scoped strictly to segments/swatches), maintained WCAG-AA `>= 4.5:1` contrast on stopped squad cards without card-wide opacity dimming, and ensured KPI cache subtext wraps cleanly without ellipsis clipping on narrow Side Panels.

## `v3.4.1` (2026-12-07) — Full 34-Point Independent Security, Marketplace & Reliability Remediation
Remediated all 34 findings from the independent `v3.4.0` audit (`3 P0`, `11 P1`, `13 P2`, `7 P3`):
- **Marketplace Strict Validator & Third-Party Legal Compliance:** Shortened MCP server key to `cm` (`context-monitor_cm`, prefix `23` chars → `agy plugin validate --strict plugin` exits `0` with `0` warnings). Added automated `scripts/generate-third-party-notices.mjs` extracting verbatim licenses/copyrights for all 9 bundled packages from `esbuild` metafiles and shipping `LICENSE`, `NOTICE`, `TRADEMARK.md`, and `THIRD_PARTY_NOTICES.md` into `plugin/`, App install, IDE unpacked, and `.vsix`.
- **Installer, Uninstaller & IDE Upgrade Hardening:** Refused non-empty foreign target dirs; auto-detected self install dir in `uninstall.mjs`; verified read-back backup on `--keep-prefs`; enforced loopback-only no-redirect MCP refresh; staged IDE upgrades with rollback + locked `extensions.json`; bundled cross-OS Node 18+ launcher `plugin/bin/run-node.sh`.
- **Guard, Role Classification, Concurrency & Containment Hardening:** Ground-truth parent-child detection across all brain dirs ahead of `USER_INPUT`; post-checkpoint awaiting-measurement protection; cross-process `withStateLock()`; unified final-file `realpathSync` containment; strict SEP-1865 capability gating; unified persistent state dir (`PLUGIN_DATA` / `~/.gemini/config/context-monitor-state/`); true incremental append-only transcript parser; prototype-safe `Object.create(null)` maps.
- **IDE, VSIX, UI Narrow Layout & CLI Polish:** Remote SSH/WSL URI preservation; OPC XSD-valid `[Content_Types].xml`; explicit `_meta.ui.csp` empty allowlists + SHA-256 standalone HTML CSP; zero `220px` overflow + full WAI-ARIA listbox navigation; ANSI stripping and 15-language CLI & IDE localization.

## `v3.4.0` (2026-12-06) — Native Antigravity IDE Extension (`.vsix`) + Dual-Host App/IDE Architecture
- **Native Antigravity IDE Extension (`ide-extension/`):** Zero-dependency extension (`context-monitor-ide.vsix`) sharing 100% of `lib/analyzer.mjs`, `lib/i18n.mjs`, `ui.html`, and unified state with Antigravity App; always-on zero-token Status Bar + Sidebar Webview.
- **Zero-Dependency Terminal CLI (`plugin/cli.mjs`):** Standalone cross-platform Terminal dashboard & watcher (`--watch`, `--interval`, `--oneline`, `--list`, `--conv`, `--lang`, `--json`, `--no-color`).
- **Meta Mind Brand Identity & PolyForm Noncommercial Legal Pack:** Dual-theme 3× Retina Meta Mind header wordmark + verbatim SPDX `PolyForm-Noncommercial-1.0.0` legal pack.
- **Minimized-Window Auto-Open Recovery Handshake:** One-shot `panelConnectedAt` confirmation + progressive backoff retries on Antigravity App `aux_pane`.

## `v3.3.0` (2026-12-06) — Zero-`npm` GitHub Release, macOS/Linux Support & Cross-OS CI
- Bundled `@modelcontextprotocol/sdk`, `@modelcontextprotocol/ext-apps`, and `zod` into `server/mcp-server.bundle.mjs` for instant zero-`npm` installs across Windows, macOS, and Linux.
- Added pure-Node cross-platform `install.mjs` / `uninstall.mjs`, POSIX path attribution, and 3-OS GitHub Actions CI matrix.

## `v3.2.0` (2026-12-06) — 15-Language i18n, Auto-Sync Locale & Compact Code Picker
- Added 15 complete language packs (`EN`, `VI`, `ID`, `DE`, `ES`, `FR`, `IT`, `PL`, `PT`, `HI`, `TH`, `JA`, `ZH-CN`, `ZH-TW`, `KO`) with `Auto` locale sync, English fallback, header code-pill picker, and localized units (`K/M/B` vs `N/Tr/Tỷ`).

## `v3.1.1` (2026-12-06) — Fix Auto-Open Drop Bug (`ScrubInternalFields`) & 300× Faster Silent Open
- Removed `metadata` from model-directed `systemMessage` hook payloads and introduced fast-path `silent: true` open (~2–5 ms cold) with asynchronous UI hydration.

## `v3.1.0` (2026-12-06) — Auto-Open Side Panel on New Chats (All Projects)
- Added one-shot Turn-1 Auto-Open across all projects (`autoOpenOnNewChat` global toggle) with child subagent/`/swarm` exemption.

## `v3.0.0` (2026-12-06) — Comprehensive `/swarm` Audit & Production Hardening
- Ground-truth `/swarm` & Subagent reader, Windows atomic persistence, 15–50× caching speedup, calibrated model ceilings, smooth fingerprint-diffed UI with interaction guard & Light/Dark WCAG-AA themes.

## `v2.5.0` (2026-12-06) — Live Subagent & `/swarm` Squad Command Center
- Visual Squad/Swarm board with live status pills, child context bars, filters, combined tokens, and 1-click Copy Report.

## `v2.4.0` (2026-12-06) — Deep Diagnostics Suite
- Top token-heavy steps, burn-rate ETA forecast, 5h/7d rolling breakdown by Project & Model, and Cache Drop diagnostics.

## `v2.3.0` (2026-12-06) — Universal Orchestrator & Future-Proof Model Formatter
- Universal Orchestrator detection (composite & intra-turn multi-model handoffs) and universal model name/effort formatter.

## `v2.2.0` (2026-12-06) — Per-Window Isolation & Local 5h/7d Rolling Usage
- Per-window `boundConvId` lock, per-conversation preference overrides, and 5h/7d rolling totals.

## `v2.1.0` (2026-12-06) — Non-Locking Threshold Guard
- Default soft guidance and one-shot `pause_at_limit` restricted strictly to `invocationNum >= 1` (never blocking user prompts).

## `v2.0.0` (2026-12-06) — Exact Checkpoint Math & Anti-Spam Overhaul
- Replaced broken programmatic `/compact` attempts with 1-click Copy `/compact`, exact `CHECKPOINT` accumulator reset, and 1:1 Rules breakdown.

## `v1.0.0` (2026-12-06) — Initial Context Monitor Release
- First working MCP App Side Panel widget, zero-token inline status hook, and `/context` slash command.
