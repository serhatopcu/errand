#!/usr/bin/env bash
# Builds the public bridge download: host, install/uninstall and the server setup (remote-setup.sh + remote/).
# Everything in it is free to use. Upload both files to aientegre.com:
#   store/errand-bridge.tar.gz  ->  https://aientegre.com/errand/errand-bridge.tar.gz
#   store/get-errand.sh         ->  https://aientegre.com/errand/install
#   store/get-errand.ps1        ->  https://aientegre.com/errand/install.ps1   (Windows)
set -euo pipefail
cd "$(dirname "$0")/.."
VER=$(node -p "require('./extension/manifest.json').version")
TMP=$(mktemp -d)
mkdir -p "$TMP/errand/host" "$TMP/errand/remote"
cp remote/remote-mcp.js "$TMP/errand/remote/"
cp host/host.js host/mcp.js host/cc-sessions.js host/system-prompt.md "$TMP/errand/host/"
cp install.sh uninstall.sh install.ps1 uninstall.ps1 remote-setup.sh LICENSE TRADEMARKS.md "$TMP/errand/"
# The notice under the names AI coding assistants read on their own when they work in this folder.
for n in NOTICE.md AGENTS.md CLAUDE.md; do cp store/bridge-NOTICE.md "$TMP/errand/$n"; done
echo "$VER" > "$TMP/errand/VERSION"
find "$TMP" -name .DS_Store -delete
OUT="$PWD/store/errand-bridge.tar.gz"
rm -f "$OUT"
(cd "$TMP" && COPYFILE_DISABLE=1 tar -czf "$OUT" errand)
rm -rf "$TMP"
echo "$OUT ($VER)"
tar -tzf "$OUT"
