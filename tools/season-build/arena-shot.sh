#!/bin/sh
# arena-shot.sh <tag> <query> <id> [<id> ...]
#   -> $OUT_DIR/arena-<id>-<tag>.png   (OUT_DIR defaults to the proof folder beside this script)
#
# Bundles the game's REAL arena components for a browser, into a work
# folder of its own (WORK, default: a folder named after $USER_TAG or the
# process id beside this script), and photographs each id at iPhone 15
# size. Nothing is written inside the repo.
#
#   BUILD=0   reuse the last bundle in WORK (only when no source changed)
#   SCALE=2   twice the pixels, for looking closely
#   WORK=...  where the bundle goes; give each builder their own
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=/home/user/Dice-battles-
WORK=${WORK:-$HERE/arena-work-${USER_TAG:-default}}
OUT_DIR=${OUT_DIR:-$HERE/proof}
tag=$1; q=$2; shift 2
mkdir -p "$WORK" "$OUT_DIR"
cd "$REPO" || exit 1
if [ "$BUILD" != "0" ]; then
  npx esbuild tools/arena-preview/entry.tsx --bundle --jsx=automatic \
    --outfile="$WORK/bundle.js" --loader:.tsx=tsx --loader:.png=dataurl \
    --define:process.env.NODE_ENV='"production"' \
    --alias:@react-three/fiber/native=@react-three/fiber --log-level=warning || exit 1
  printf '%s' '<!doctype html><html><head><meta charset="utf-8"></head><body><script src="bundle.js"></script></body></html>' > "$WORK/index.html"
fi
INDEX="$WORK/index.html" OUT_DIR="$OUT_DIR" QUERY="$q" TAG="$tag" \
  NODE_PATH=/opt/node-tools/node_modules node "$HERE/arena-tool/shoot.js" "$@"
