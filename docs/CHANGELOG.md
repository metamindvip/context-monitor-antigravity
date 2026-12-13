# Changelog — Context Monitor for Google Antigravity

All notable changes to **Context Monitor** by **David Pham (Meta Mind)** are documented here.  
*(Canonical root changelog: [../CHANGELOG.md](../CHANGELOG.md).)*

---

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
- **Marketplace Strict Validator & Third-Party Legal Compliance (`P0-02`, `P0-03`, `P3-06`):** Shortened MCP server key from `context_monitor` to `cm` (`context-monitor_cm`, prefix `23` chars → `agy 1.5.25 plugin validate --strict plugin` exits `0` with `0` warnings). Added automated `scripts/generate-third-party-notices.mjs` extracting verbatim licenses/copyrights for all 9 bundled packages from `esbuild` metafiles (`Anthropic, PBC` MIT, `ext-apps` MIT/Apache-2.0 transition, `fast-uri` BSD-3-Clause, `zod-to-json-schema` ISC, `ajv*`/`zod` MIT) and shipping `LICENSE`, `NOTICE`, `TRADEMARK.md`, and `THIRD_PARTY_NOTICES.md` into `plugin/`, App install, IDE unpacked, and `.vsix`. Made `build-ui.mjs` gracefully fall back to a neutral brand header when fork maintainers delete `meta-mind-*.png`.
- **Installer, Uninstaller & IDE Upgrade Hardening (`P0-01`, `P1-07`, `P1-08`, `P1-11`, `P2-07`, `P2-10`, `P2-12`, `P3-07`):** Refused non-empty foreign target dirs in both `--dry-run` and real runs; made installed `uninstall.mjs` auto-detect its own install dir; required verified read-back backup before deleting on `--keep-prefs` and non-zero exit on `EBUSY`/failed removals; enforced loopback-only (`127.0.0.1`/`::1`/`localhost`) no-redirect MCP refresh; verified exact `publisher`+`name` in IDE folder `package.json` before cleanup; staged new IDE versions with rollback + locked `extensions.json` updates; upgraded `bin/run-node.sh` to validate Node 18+ prioritizing verified captured runtime first and shipped it inside `plugin/bin/`; fixed `deploy --dry-run` to exit before any build; added `--check` mode + install-manifest verification to `diff-with-live.mjs`.
- **Guard, Role Classification, Concurrency & Containment Hardening (`P1-01`..`P1-06`, `P1-09`, `P2-02`..`P2-06`, `P2-11`, `P3-02`):** Prioritized parent-child ground-truth metadata across all brain dirs ahead of `USER_INPUT` and removed user-prompt child poisoning; prevented post-checkpoint guard misfire while awaiting the first positive planner of the new cycle; added cross-process `withStateLock()` across `prefs.json`, `guard-history.json`, `active.json`, and `conv/<id>.json`; enforced unified final-file `realpathSync` brain containment with real filesystem case-sensitivity probing across every read path; minimized model-visible `open_context_monitor` payload & stripped `workspacePath` from auto-open hook; removed raw `lastUserInput` persistence & unified origin-only MCP URL redaction across MCP/IDE/CLI; added SEP-1865 MCP Apps capability gating hiding/rejecting mutation tools on text-only clients; unified persistent state dir (`PLUGIN_DATA` / `~/.gemini/config/context-monitor-state/`) with v3.4.0 read fallback; gated App auto-open retries strictly to App `aux_pane` (skipping IDE/CLI) and durable `markPanelConnected`; implemented whitespace-tolerant JSONL fast-scanners, model-switch vs explicit/inferred checkpoint separation, true incremental append-only transcript parsing, and prototype-safe `Object.create(null)` maps.
- **IDE, VSIX, UI Narrow Layout & CLI Polish (`P1-10`, `P2-01`, `P2-08`, `P2-09`, `P2-13`, `P3-01`, `P3-03`..`P3-05`):** Preserved Remote SSH/WSL URI identity and required strictly single-candidate basename fallback in IDE; fixed OPC XSD `[Content_Types].xml` extension attributes in `.vsix`; added explicit `_meta.ui.csp` empty allowlists, SHA-256 standalone HTML CSP, and static error HTML; eliminated `220px` overflow/menu clipping and added full WAI-ARIA listbox keyboard navigation; fixed `cli --list` workspace name + terminal control-char sanitization; localized IDE tooltip & CLI labels across all 15 languages; fixed CI clean-checkout order + fail-fast RPC helper + parent-env test isolation; updated all docs and removed author-machine internal IDs.

## `v3.4.0` (2026-12-06) — Native Antigravity IDE Extension (`.vsix`) + Dual-Host App/IDE Architecture
- **Native Antigravity IDE Extension (`ide-extension/`):** Built a zero-dependency VS Code / Antigravity IDE extension (`context-monitor-ide.vsix`) that shares 100% of `lib/analyzer.mjs`, `lib/i18n.mjs` (all 15 languages), `ui.html`, and persistent preferences with Antigravity App.
- **Always-On Zero-Token IDE Status Bar:** Displays live context percentage & token ratio at the bottom right of Antigravity IDE, auto-highlights warning/error backgrounds at ≥75%/≥95%, shows rich Markdown tooltip, and opens the Sidebar Panel on click.
- **Dual-Host UI Bridge in `ui-src/app.ts`:** Auto-detects `acquireVsCodeApi()` inside Antigravity IDE Webviews while keeping `@modelcontextprotocol/ext-apps` untouched in Antigravity App.
- **Pure-Node `.vsix` Packager (`ide-extension/scripts/build-ide.mjs`):** Packages an OPC-compliant `.vsix` archive without requiring `vsce` or external ZIP tools.
- **Unified Cross-OS Auto-Installer & Zero-Dependency Terminal CLI (`plugin/cli.mjs`):** Automatically installs App plugin + IDE extension + Terminal CLI (`--watch`, `--interval`, `--oneline`, `--list`, `--conv`, `--lang`, `--json`, `--no-color`).
- **Meta Mind Brand Identity, PolyForm Noncommercial Legal Pack & Minimized-Window Auto-Open Recovery.**

## `v3.3.0` (2026-12-06) — Zero-`npm` GitHub Release, macOS/Linux Support & Cross-OS CI
- Bundled `@modelcontextprotocol/sdk`, `@modelcontextprotocol/ext-apps`, and `zod` into `server/mcp-server.bundle.mjs` for instant zero-`npm` installs across Windows, macOS, and Linux.
- Added pure-Node cross-platform `install.mjs` / `uninstall.mjs`, POSIX path attribution, simulated macOS tests, and 3-OS GitHub Actions CI.

## `v3.2.0` (2026-12-06) — 15-Language i18n, Auto-Sync Locale & Compact Code Picker
- Added 15 complete language packs (`EN`, `VI`, `ID`, `DE`, `ES`, `FR`, `IT`, `PL`, `PT`, `HI`, `TH`, `JA`, `ZH-CN`, `ZH-TW`, `KO`) with `Auto` locale sync, English fallback, header code-pill picker, and localized token units (`K/M/B` vs `N/Tr/Tỷ`).

## `v3.1.1` (2026-12-06) — Fix Auto-Open Drop Bug (`ScrubInternalFields`) & 300× Faster Silent Open
- Removed `metadata` from model-directed `systemMessage` hook payloads and added fast-path `silent: true` open (~2–5 ms cold) with asynchronous UI hydration.

## `v3.1.0` (2026-12-06) — Auto-Open Side Panel on New Chats (All Projects)
- Added one-shot Turn-1 Auto-Open across all projects (`autoOpenOnNewChat` global toggle) with child subagent/`/swarm` exemption.

## `v3.0.0` (2026-12-06) — Comprehensive `/swarm` Audit & Production Hardening
- Ground-truth `/swarm` & Subagent reader, Windows atomic persistence, 15–50× caching speedup, calibrated model ceilings, smooth fingerprint-diffed UI with interaction guard & Light/Dark WCAG-AA themes.

## `v2.5.0` (2026-12-06) — Live Subagent & `/swarm` Squad Command Center
- Visual Squad/Swarm board with live status pills, child context bars, filters, combined team tokens, and 1-click Copy Report.

## `v2.4.0` (2026-12-06) — Deep Diagnostics Suite
- Top token-heavy steps, burn-rate ETA forecast, 5h/7d rolling breakdown by Project & Model, and Cache Drop diagnostics.

## `v2.3.0` (2026-12-06) — Universal Orchestrator & Future-Proof Model Formatter
- Universal Orchestrator detection and universal multi-word/version/effort/date model formatter.

## `v2.2.0` (2026-12-06) — Per-Window Isolation & Local 5h/7d Rolling Usage
- Per-window `boundConvId` lock, per-conversation preference overrides, and local 5h/7d rolling usage.

## `v2.1.0` (2026-12-06) — Non-Locking Threshold Guard
- Default soft guidance and one-shot `pause_at_limit` restricted strictly to `invocationNum >= 1` (never blocking user prompts).

## `v2.0.0` (2026-12-06) — Exact Checkpoint Math & Anti-Spam Overhaul
- Removed broken programmatic `/compact` attempts; introduced 1-click Copy `/compact`, exact `CHECKPOINT` accumulator reset, and 1:1 Rules breakdown.

## `v1.0.0` (2026-12-06) — Initial Context Monitor Release
- First working MCP App Side Panel widget, zero-token inline status hook, and `/context` slash command.
