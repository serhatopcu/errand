#!/usr/bin/env bash
# Builds the zip to upload to the Chrome Web Store: the extension folder without the "key" field
# (the store assigns its own ID). Usage: ./store/build.sh  ->  store/errand-<version>.zip
set -euo pipefail
cd "$(dirname "$0")/.."
VER=$(node -p "require('./extension/manifest.json').version")
TMP=$(mktemp -d)
cp -R extension "$TMP/errand"
node -e "
const f = '$TMP/errand/manifest.json', m = require(f);
delete m.key;
require('fs').writeFileSync(f, JSON.stringify(m, null, 2) + '\n');"
find "$TMP/errand" -name .DS_Store -delete
OUT="$PWD/store/errand-$VER.zip"
rm -f "$OUT"
(cd "$TMP/errand" && zip -qr -X "$OUT" .)
rm -rf "$TMP"
echo "$OUT"
