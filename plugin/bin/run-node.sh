#!/bin/sh
# Cross-environment Node.js 18+ launcher for macOS/Linux GUI apps (minimal PATH).
# Priority: 1) verified Node captured at install time -> 2) PATH -> 3) Homebrew/volta/asdf/mise/fnm/nvm -> 4) /usr/bin/node
NODE_BIN=""
INCOMPATIBLE_NODE=""
INCOMPATIBLE_VER=""

try_node() {
  cand="$1"
  if [ -z "$cand" ] || [ ! -x "$cand" ]; then return 1; fi
  ver="$("$cand" -p "process.versions.node" </dev/null 2>/dev/null || true)"
  major="$(printf "%s" "$ver" | cut -d. -f1)"
  case "$major" in
    ""|*[!0-9]*) return 1 ;;
  esac
  if [ "$major" -ge 18 ]; then
    NODE_BIN="$cand"
    return 0
  fi
  if [ -z "$INCOMPATIBLE_NODE" ]; then
    INCOMPATIBLE_NODE="$cand"
    INCOMPATIBLE_VER="$ver"
  fi
  return 1
}

CAPTURED_NODE=''
if [ -n "$CAPTURED_NODE" ]; then
  try_node "$CAPTURED_NODE" || true
fi

if [ -z "$NODE_BIN" ]; then
  PATH_NODE="$(command -v node 2>/dev/null || true)"
  if [ -n "$PATH_NODE" ]; then
    try_node "$PATH_NODE" || true
  fi
fi

if [ -z "$NODE_BIN" ]; then
  for candidate in \
    "/opt/homebrew/bin/node" \
    "/usr/local/bin/node" \
    "$HOME/.volta/bin/node" \
    "$HOME/.asdf/shims/node" \
    "$HOME/.local/share/mise/shims/node" \
    "$HOME/.fnm/current/bin/node"; do
    if try_node "$candidate"; then
      break
    fi
  done
fi

if [ -z "$NODE_BIN" ] && [ -n "$HOME" ] && [ -d "$HOME/.nvm/versions/node" ]; then
  for verdir in $(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sed 's/^v//' | sort -t. -k1,1nr -k2,2nr -k3,3nr 2>/dev/null); do
    if try_node "$HOME/.nvm/versions/node/v$verdir/bin/node"; then break; fi
    if try_node "$HOME/.nvm/versions/node/$verdir/bin/node"; then break; fi
  done
fi

if [ -z "$NODE_BIN" ]; then
  try_node "/usr/bin/node" || true
fi

if [ -z "$NODE_BIN" ]; then
  if [ -n "$INCOMPATIBLE_NODE" ]; then
    echo "[context-monitor] Error: Found Node.js v${INCOMPATIBLE_VER} at ${INCOMPATIBLE_NODE}, but Node.js 18+ is required." >&2
    exit 126
  fi
  echo "[context-monitor] Error: Node.js 18+ not found in PATH or standard install locations." >&2
  exit 127
fi

exec "$NODE_BIN" "$@"
