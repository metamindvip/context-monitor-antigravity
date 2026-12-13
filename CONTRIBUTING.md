# Contributing to Context Monitor

Thank you for your interest in improving **Context Monitor** by **David Pham (Meta Mind)**!

## Ways to contribute
- Report bugs or cross-platform (Windows, macOS, Linux, Antigravity App, Antigravity IDE, CLI) edge cases via GitHub Issues.
- Suggest localization improvements for any of the 15 supported languages in `plugin/lib/i18n.mjs`.
- Submit focused pull requests with regression coverage in `tests/verify-all.mjs`.

## Local development workflow

### Prerequisites
- **Node.js 20+** and `npm` for running `npm ci` and rebuilding bundles from source (`@modelcontextprotocol/ext-apps@1.7.5` declares `engines.node >= 20`). The resulting prebuilt zero-`npm` runtime artifacts continue to target **Node.js 18+**.
- Before changing behavior, read the [Architecture overview](docs/ARCHITECTURE.md) and [Platform boundaries and lessons learned](docs/PLATFORM_BOUNDARIES.md) so changes preserve all security, isolation, and Antigravity platform invariants.

### Steps
1. Edit source code inside `plugin/` or `ide-extension/`.
2. Install pinned build dependencies, audit the production lockfile, and rebuild all committed runtime artifacts (`ui.html`, `mcp-server.bundle.mjs`, `THIRD_PARTY_NOTICES.md`, `extension.cjs`, and `.vsix`):
   ```bash
   cd plugin
   npm ci
   npm audit --omit=dev --package-lock-only
   npm run build
   cd ..
   ```
3. Run the full automated regression suite (all suites must pass):
   ```bash
   node tests/verify-all.mjs
   ```
4. Run the local Node fallback validator and, when `agy` is installed, the official Google Antigravity CLI strict validator:
   ```bash
   node scripts/validate-plugin-fallback.mjs
   agy plugin validate --strict plugin
   ```
5. Verify your checkout is clean before opening a pull request:
   - Never commit personal paths, usernames, private transcripts, `.state/`, `Report/`, or `node_modules/`.
   - If bumping a version, synchronize `"version"` across all 5 manifests (`plugin/plugin.json`, `plugin/package.json`, `plugin/server/mcp-server.mjs`, `plugin/ui-src/app.ts`, `ide-extension/package.json`) and document the change in the [Release changelog](CHANGELOG.md) and [docs changelog copy](docs/CHANGELOG.md).

## Contributor license grant (inbound license)
Because Context Monitor is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE) (and David Pham / Meta Mind reserves the right to offer separate commercial licenses), by submitting a pull request, patch, issue snippet, or other contribution to this repository, you agree that:

1. Your contribution is your original work and you have the legal right to submit it.
2. You grant **David Pham (Meta Mind)** a perpetual, worldwide, non-exclusive, irrevocable, royalty-free, transferable, and sublicensable copyright and patent license to use, reproduce, modify, distribute, and relicense your contribution as part of Context Monitor under **PolyForm Noncommercial License 1.0.0** and under any other license (including commercial licenses) chosen by the maintainer.
3. You retain ownership of your contribution and may use it independently elsewhere.

If you have questions about licensing or contributions, contact **<contact@metamind.vip>**.
