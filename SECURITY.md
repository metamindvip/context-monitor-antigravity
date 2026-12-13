# Security and privacy policy

**Maintainer:** David Pham — **Meta Mind** (<https://metamind.vip>)
**Security contact:** <contact@metamind.vip>

## Local-only privacy architecture
Context Monitor runs locally on your machine with zero outbound network requests:
- Reads only local Antigravity session transcript logs (`~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/`, `~/.gemini/antigravity-cli/brain/`) and local workspace metadata.
- Stores preferences strictly locally in a unified persistent directory (`CONTEXT_MONITOR_STATE_DIR` → host `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` → `~/.gemini/config/context-monitor-state/`, with read-only upgrade fallback from legacy `v3.4.0` `~/.gemini/config/plugins/context-monitor/.state/`).
- **Zero telemetry, zero analytics, zero cloud sync, and zero outbound network requests** during normal operation.
- Never reads, stores, or transmits your Google account credentials, Gemini API keys, raw user prompt text, or remote MCP server secrets (HTTP(S) MCP URLs are sanitized to **origin-only** — stripping credentials, pathname, query string, and fragment — and raw commands/paths are stripped from model, UI, IDE, and CLI JSON payloads).

## Supported versions
| Version | Supported |
|---|---|
| `3.4.x` | Yes |
| `< 3.4.0` | Please upgrade to the latest release |

## Reporting a vulnerability
Please **do not** report security vulnerabilities through public GitHub issues.

Instead, email **<contact@metamind.vip>** with:
1. A description of the vulnerability and potential impact.
2. Steps to reproduce (operating system, Node.js version, Antigravity App or IDE version).
3. Any suggested fix or patch (optional).

You can expect an initial acknowledgement within **72 hours** and coordinated disclosure once a verified fix is released.
