#!/bin/sh
# dice-shot.sh <view> <id> [<id> ...]
#   -> $OUT_DIR/die-<id>-<view>.png   (OUT_DIR defaults to proof/dice beside this script)
#
# Pictures of a die by its id in src/game/diceSkins.ts, from the game's
# REAL code. Nothing is written inside the repo: the bundles go to a work
# folder of the builder's own.
#
#   sheet   the shelf card, and the six sides unfolded flat, bare and with
#           the colour stickers on (one picture per id; no browser needed)
#   close   the real DieMesh in a browser, three-quarter view, at rest
#           (all ids in one picture; every other die is caught mid-tumble)
#   table   the same under the game's own camera over a battlefield, at
#           the size a player sees a die on an iPhone 15, plus
#           die-<id>-phone.png: the dice cut out of it at real phone pixels
#   roll    the skin's effect, in the air two thirds through a throw
#   land    the effect a tenth of a second after touching down
#   rest    the effect a second and a half after coming to rest
#   sink    the effect a third of a second after die 0 goes under in the moat
#   all     sheet, close, table, roll, land and rest
#
#   WORK=...     where the bundles go; GIVE EACH BUILDER THEIR OWN
#                (default: dice-work-$USER_TAG, or dice-work-default)
#   BUILD=0      reuse the bundles in WORK (only when no source changed)
#   ARENA=castle the battlefield under table/roll/land/rest; castle is pale,
#                moongarden and twinklemarket are dark: look at both
#   CAM=game     roll/land/rest from the game's own camera instead of close up
#   T=2.5        the board clock in seconds, for a shell that moves
#   SYMBOLS=1    colourblind shapes on the stickers (close/table)
#   SCALE=3      device pixels per CSS pixel
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=${REPO:-/home/user/Dice-battles-}
WORK=${WORK:-$HERE/dice-work-${USER_TAG:-default}}
OUT_DIR=${OUT_DIR:-$HERE/proof/dice}
view=$1
[ -n "$view" ] && [ -n "$2" ] || { sed -n '2,33p' "$0"; exit 2; }
shift
mkdir -p "$WORK/die" "$WORK/fx" "$OUT_DIR"
cd "$REPO" || exit 1
HTML='<!doctype html><html><head><meta charset="utf-8"></head><body><script src="bundle.js"></script></body></html>'

sheet() {
  for id in "$@"; do
    REPO="$REPO" npx tsx "$HERE/dice-tool/sheet.ts" "$OUT_DIR/die-$id-sheet.png" "$id" || exit 1
  done
}
build_die() {
  [ "$BUILD" = "0" ] && [ -f "$WORK/die/bundle.js" ] && return
  npx esbuild tools/die-preview/entry.tsx --bundle --jsx=automatic \
    --outfile="$WORK/die/bundle.js" --loader:.tsx=tsx --loader:.png=dataurl \
    --define:process.env.NODE_ENV='"production"' \
    --alias:@react-three/fiber/native=@react-three/fiber --log-level=warning || exit 1
  printf '%s' "$HTML" > "$WORK/die/index.html"
}
build_fx() {
  [ "$BUILD" = "0" ] && [ -f "$WORK/fx/bundle.js" ] && return
  NODE_PATH="$REPO/node_modules" npx esbuild "$HERE/dice-tool/effect-entry.tsx" --bundle --jsx=automatic \
    --outfile="$WORK/fx/bundle.js" --loader:.tsx=tsx --loader:.png=dataurl \
    --define:process.env.NODE_ENV='"production"' \
    --alias:@repo="$REPO/src" \
    --alias:@react-three/fiber/native=@react-three/fiber --log-level=warning || exit 1
  printf '%s' "$HTML" > "$WORK/fx/index.html"
}
shoot() {
  WORK="$WORK" OUT_DIR="$OUT_DIR" NODE_PATH=/opt/node-tools/node_modules node "$HERE/dice-tool/shoot.js" "$@" || exit 1
}

# The first row of dice out of the table picture, pixel for pixel: this
# is how big, and how sharp, a die is in a player's hand.
phone() {
  [ "${SCALE:-3}" = "3" ] || return 0
  joined=$(echo "$@" | tr ' ' '+')
  tag=table; [ "${ARENA:-castle}" != "castle" ] && tag="table-$ARENA"; [ "$SYMBOLS" = "1" ] && tag="$tag-symbols"
  NODE_PATH="$REPO/node_modules" node "$HERE/dice-tool/crop.js" "$OUT_DIR/die-$joined-$tag.png" \
    "$OUT_DIR/die-$joined-phone.png" 240 780 700 280 1 || exit 1
}

case "$view" in
  sheet) sheet "$@" ;;
  close) build_die; shoot close "$@" ;;
  table) build_die; shoot table "$@"; phone "$@" ;;
  roll|land|rest|sink) build_fx; shoot "$view" "$@" ;;
  all)
    sheet "$@"
    build_die; shoot close "$@"; shoot table "$@"; phone "$@"
    build_fx; BUILD=0; shoot roll "$@"; shoot land "$@"; shoot rest "$@" ;;
  *) echo "unknown view: $view"; sed -n '2,33p' "$0"; exit 2 ;;
esac
