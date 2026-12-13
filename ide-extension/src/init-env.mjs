// Unified persistent state resolver (shared across Antigravity App, Marketplace, CLI, and IDE).
// analyzer.mjs resolves state in strict priority order:
//   1) CONTEXT_MONITOR_STATE_DIR (explicit override)
//   2) PLUGIN_DATA / ANTIGRAVITY_PLUGIN_DATA (host-provided persistent data dir)
//   3) ~/.gemini/config/context-monitor-state (shared cross-surface persistent state)
// with automatic read-only fallback to legacy v3.4.0 ~/.gemini/config/plugins/context-monitor/.state.
// Standalone VSIX-only installs and App+IDE dual installs therefore always share the exact same
// state directory with zero preference loss across standalone -> App -> upgrade transitions.
export {};
