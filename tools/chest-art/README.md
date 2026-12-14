# The free chest's pictures

The chest at the top of the Shop (`src/demo/DailyChest.tsx`) is a real 3D
model, built here and drawn to six pictures in `assets/chest/`:
`chest-0` (shut), `chest-1` to `chest-4` (the lid going up, the last one
open and full of gold) and `chest-empty` (open, after it has been emptied).

David, 9 Dec 2026: "Make the chest look more 3d and less AI." The first
chest was a flat drawing made of Views. This one is made the way the
battlefields are, from solid pieces under light: planked wood painted in
`entry.ts`, a barrel lid that swings on a hinge at the back edge, brass
straps, corner caps and rivets, a lock plate with a keyhole, and a heap of
coins inside with a light in it.

All six are drawn from ONE fixed view, so the game can step through them
and the box does not move while the lid does.

```sh
# CHROME_PATH=/path/to/chrome  # only if Playwright's own Chromium is not wanted
npm i --no-save playwright@1.49.0   # if it is not already about
npx esbuild tools/chest-art/entry.ts --bundle --outfile=tools/chest-art/bundle.js
node tools/chest-art/shoot.js /tmp          # six 720px PNGs, clear background
# then down to the 480px the game ships:
python3 - <<'PY'
from PIL import Image
for n in ['chest-0', 'chest-1', 'chest-2', 'chest-3', 'chest-4', 'chest-empty']:
    Image.open(f'/tmp/{n}.png').convert('RGBA').resize((480, 480), Image.LANCZOS) \
        .save(f'assets/chest/{n}.png', optimize=True)
PY
```

Plain three.js, no React, so nothing has to be installed and taken out
again the way the other preview tools need (`react-dom` makes Expo think
the game has a web build). `shoot.js` also prints where the mouth of the
chest is in the picture; if the camera in `entry.ts` moves, copy that into
`CHEST_MOUTH` in `src/ui/ChestArt.tsx`, and look at `CHEST_BODY` too, or
the coins come out of the wrong place.

The pictures are full-colour PNGs, about 100 KB each. Cutting them to 256
colours makes them a fifth of the size and puts rings in the shadow and
inside the lid, so they are not cut.

## The three Mystery Boxes

`boxes.ts` builds the Wood, Silver and Gold boxes the Shop sells
(`src/demo/MysteryBoxes.tsx`, 14 Dec 2026) the same way, under the
chest's own light, one picture each in `assets/boxes/`:

```sh
npx esbuild tools/chest-art/boxes.ts --bundle --outfile=tools/chest-art/boxes-bundle.js
node tools/chest-art/shoot-boxes.js /tmp     # six 720px PNGs, clear background
python3 - <<'PY'
from PIL import Image
for n in ['wooden', 'silver', 'golden']:
    for lid in ['', '-open']:
        Image.open(f'/tmp/box-{n}{lid}.png').convert('RGBA').resize((360, 360), Image.LANCZOS) \
            .save(f'assets/boxes/box-{n}{lid}.png', optimize=True)
PY
```

Each box is drawn twice from the one view: shut, and (`&lid=open`,
`box-<name>-open.png`) with its lid popped up off the rim and a light
inside. The game shows the second over the first at the moment a box
opens (David, 14 Dec 2026: "they should have an opening animation"), so
the two must line up; the shut pictures came out byte for byte the same
when the lid was made its own group. If the camera moves, look at
`BOX_BODY` and `BOX_MOUTH` in `src/ui/BoxArt.tsx`: the glow sits on the
first and the light comes out of the second.

Nothing here reflects anything, so the "metal" is mostly paint: a high
`metalness` with no surroundings to mirror renders as dark grey.
