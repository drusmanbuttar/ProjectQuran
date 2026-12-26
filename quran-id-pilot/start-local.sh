#!/bin/bash
set +x
set -eu
cd "$(dirname "$0")"
if ! [ -t 0 ]; then echo "Use a private interactive Terminal window." >&2; exit 1; fi
node --input-type=module -e 'import "openid-client"; if (+process.versions.node.split(".")[0] < 24) process.exit(1)' || { echo "Install Node 24 and run npm ci --ignore-scripts first."; exit 1; }
echo "Pocket Quran pre-live only. Both inputs are hidden. Ctrl+C stops the pilot."
IFS= read -rs -p 'Pre-live client ID: ' POCKET_PRELIVE_ID
printf '\n'
IFS= read -rs -p 'Pre-live client secret: ' POCKET_PRELIVE_SECRET
printf '\n'
[[ -n "$POCKET_PRELIVE_ID" && -n "$POCKET_PRELIVE_SECRET" ]] || exit 1
export POCKET_PRELIVE_ID POCKET_PRELIVE_SECRET POCKET_PILOT=prelive
exec node server.mjs
