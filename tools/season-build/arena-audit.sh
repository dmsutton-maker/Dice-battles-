#!/bin/sh
# arena-audit.sh <id> [<id> ...]
# Runs tools/arena-preview/audit.js (does the wall decoration go all the
# way round, and do opposite walls match?) against the bundle in WORK
# rather than the one inside the repo. Run arena-shot.sh first, with the
# same WORK / USER_TAG, so the bundle is current.
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=/home/user/Dice-battles-
WORK=${WORK:-$HERE/arena-work-${USER_TAG:-default}}
[ -f "$WORK/index.html" ] || { echo "no bundle in $WORK: run arena-shot.sh first"; exit 1; }
sed "s#path.resolve(__dirname, 'index.html')#path.resolve(process.env.INDEX)#" \
  "$REPO/tools/arena-preview/audit.js" > "$WORK/audit.js"
grep -q 'process.env.INDEX' "$WORK/audit.js" || { echo "audit.js changed shape; update this script"; exit 1; }
INDEX="$WORK/index.html" NODE_PATH=/opt/node-tools/node_modules node "$WORK/audit.js" "$@"
