#!/usr/bin/env bash
# Errand bridge installer, served at https://aientegre.com/errand/install
#   curl -fsSL https://aientegre.com/errand/install | bash
# Downloads the bridge (including the Errand Pro server setup) to ~/.errand/app and registers it with
# Chrome-based browsers. Safe to re-run; it updates the bridge in place.
set -euo pipefail

main() {
  local url="${ERRAND_BRIDGE_URL:-https://aientegre.com/errand/errand-bridge.tar.gz}"
  local dest="$HOME/.errand/app"
  case "$(uname -s)" in Darwin|Linux) ;; *) echo "Errand supports macOS and Linux."; exit 1 ;; esac
  command -v curl >/dev/null || { echo "ERROR: curl not found."; exit 1; }
  command -v node >/dev/null || { echo "ERROR: Node.js 18+ is required: https://nodejs.org"; exit 1; }
  command -v claude >/dev/null || { echo "ERROR: Claude Code is required: https://claude.com/claude-code (then run 'claude' once to log in)."; exit 1; }

  tmp="$(mktemp -d)"
  trap 'rm -rf "${tmp:-}"' EXIT
  echo "Downloading the Errand bridge…"
  curl -fsSL "$url" -o "$tmp/bridge.tar.gz"
  mkdir -p "$tmp/x"
  tar -xzf "$tmp/bridge.tar.gz" -C "$tmp/x"
  [ -f "$tmp/x/errand/host/host.js" ] || { echo "ERROR: the download looks wrong; nothing was changed."; exit 1; }

  mkdir -p "$HOME/.errand"
  chmod 700 "$HOME/.errand"
  rm -rf "$dest.old"
  [ -d "$dest" ] && mv "$dest" "$dest.old"
  mv "$tmp/x/errand" "$dest"
  rm -rf "$dest.old"
  echo "Bridge $(cat "$dest/VERSION") in $dest"
  "$dest/install.sh"
}

main "$@"
