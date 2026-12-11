# Dice playbook: building one season-pass die

> **Added 11 Dec 2026, from the first items built with this playbook.**
> Until somebody wires the new seasons into `SEASONS`, these tests fail
> for every new id and are to be LEFT failing, whoever's id they name:
> `seasonRotation` "every season has two new dice and two new
> battlefields" (it stops at "... is pass-only but on no season"),
> `seasonPass` "the pass has the wrong number of dice" and "the Fire and
> Ice dice cannot be bought or climbed to", and `inventory` "the
> battlefields run up in price too" and "the dice run up in price". A
> failure that goes away once the id is on a season is not yours to fix.
> Also: `one-art.py` used to stop with "substring not found" for a new
> battlefield; that is fixed, use it as section 5 says.

For somebody who has never seen this codebase. Follow it top to bottom and
you will have one new die to the standard of Gingerbread and Snow Globe:
a pattern that flows over all six sides, something that happens while it
rolls, something that happens where it lands, a shelf card, its words, its
tests, and pictures to show David.

Everything marked PROVEN was run on 11 Dec 2026 against the repo at
`9c39734` (v1.190.0). The checklist in section 3 was proven by building a
throwaway die with it in a private copy of the repo: typecheck clean, every
dice suite green except the two that wait for the season calendar (3D).

- Repo: `/home/user/Dice-battles-`
- This folder (`$S` below):
  `/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/seasons`
- Spec for each die: `/home/user/Dice-battles-/docs/seasons-3-to-8.md`. It
  is the brief. This playbook is how to build to it.
- Read `AGENTS.md` first. Three of its rules bite here: dice faces are
  colors and nothing may crowd them; every dice-feel number lives in
  `src/game/tuning.ts`; no new native package (a die is JavaScript and
  three.js, so it ships over the air).

## 0. The ten dice, and a suggested way to build each

The plan's wording decides. The technique column is a suggestion; the
techniques are explained in section 1.

| Die (`id`) | Season | Shell `body` | Nearest face, ΔLab (PROVEN) | Rolling / landing in the plan | Suggested technique | Particle kinds |
| --- | --- | --- | --- | --- | --- | --- |
| Thunder `thunder` | Rumble & Rain | `#2e3448` | 77 | lightning along the forks / one flash on every fork, cloud puff | shell shader along painted forks (like `circuitPulse.ts`) with a landing flare (like `neonLanded`); puff from existing `Kind.Smoke` | 30-34 |
| Raindrop `raindrop` | Rumble & Rain | `#5f8fa8` | 73 | spray of drops / ripple ring on the floor, two drops bounce | particles (`Kind.Drop` exists); the ring is a floor decal of your own | 35-39 |
| Knight `knight` | Shield & Scale | `#7d8794` | 72 | steel flashes / gold spark, the band shines once round | painted light in the shell; band shine is a shell shader with a one-shot lap; spark from `Kind.Mote` or a new kind | 40-44 |
| Dragon `dragon` | Shield & Scale | `#1f4a3a` | 68 | two smoke wisps / smoke ring, scales shimmer corner to corner | `Kind.Smoke` particles; shimmer is a shell shader with a one-shot sweep | 45-49 |
| Kite `kite` | Wind & Wings | `#f2eee4` | 71 | three ribbon tails / ribbons settle, a gust on the floor | trail laid by distance (see `diceMoon.ts`), new kinds for the three ribbon colors, or a few textured quads | 50-54 |
| Butterfly `butterfly` | Wind & Wings | `#3a2a4a` | 69 | wing dust / two butterflies lift off and fade | dust from particles; the butterflies need a SHAPE, so two textured quads per die (section 1, technique 3) | 55-59 |
| Bamboo `bamboo` | Bamboo & Blossom | `#8a9a4a` | 44 | leaves spin off / "tok", ring of leaves | leaves need a shape: textured quads; the sound is David's decision, not yours (section 9) | 60-64 |
| Lotus `lotus` | Bamboo & Blossom | `#f4e0e4` | 76 | petals drift / a lotus blooms on the floor and fades | petals as a new pale-pink kind; the bloom is a floor decal with a painted flower | 65-69 |
| Big Top `circus` | Big Top & Boardwalk | `#f4ece0` | 71 | pastel confetti / confetti pop | three new pastel kinds; dots are fine for confetti | 70-74 |
| Carousel `carousel` | Big Top & Boardwalk | `#5a3a5a` | 63 | bulbs chase round / all bulbs light and twinkle | shell shader, dots along a ring (the Circuit pulse with `on` only at the bulbs), flare on landing | 75-79 |

All ten shells clear the 28 bar (section 4, rule 1). Three things in the
plan that will trip you:

- **Knight "uses the polished `sheen` finish".** There is no `finish`
  field on a skin; a finish IS a pattern, and no two dice may share a
  pattern id (`tests/currency.test.ts`, "no two dice skins are the same
  picture"; only `plain`, `satin` and `sheen` are exempt, for dice told
  apart by color alone). Knight needs its own painter that paints its own
  sweep of light. The helper the metals use (`sweepOfLight`, `seamAt` in
  `patterns.ts`) is not exported; see 3A step 1.
- **Knight's blurb says "armour".** Player text is American since v1.188.0:
  write "Shining armor with a golden crest."
- **Particle kinds are numbered by season so two builders cannot collide**
  (`src/dice/particles.ts`, comment above `Crumb: 20`). The plan's first
  die of a season (level 12) takes the lower five numbers, its second
  (level 20) the upper five, as in the table.

## 1. How a die works

Ten minutes of model, because every rule below follows from it.

**The die on the board** is `src/dice/DieMesh.tsx`: one rounded box, six
materials (one per side), and six colored circles, the STICKERS, floating a
hair above the middle of each side. The stickers are the game. A roll is
read by matching two sticker colors, so nothing you draw may hide one or
be mistaken for one. A sticker covers the middle disc of every side, radius
`STICKER_FRACTION` (0.33) of the side: whatever you paint there, nobody sees.

**The dice are unlit.** Every pixel of the shell is exactly the color you
paint (`MeshBasicMaterial`, `toneMapped: false`), because two dice under
real lights once rendered as two different whites on a phone. So a shell
gets no highlight or shadow from the scene: light, depth and shine have to
be PAINTED IN. A flat fill with a few lines on it reads as a sticker book,
which is the "looks AI" complaint (section 7).

**The shell is painted in code**, pixel by pixel, 64 x 64 texels a side,
because React Native has no canvas. A painter is a function
`(x, y) => [r, g, b]` of a position on the "sheet": the four sides are
four squares of one strip (x 0..255, y 0..63) and the top and bottom are
the strip carried on over each of their edges. You almost never work in
sheet coordinates. The first line of every modern painter is

```ts
const P = sheetToCube(x, y);   // the point ON THE CUBE, -32..32 on each axis
```

and everything after is a function of `P`, the point in space. That is the
whole trick to continuity: a line, a noise, a motif that is a function of
the point in space is the same on both sides of an edge, because an edge
is one set of points. A function of "which face am I on and where on it"
breaks at every edge unless you make it mirror-symmetric.

The tools `src/dice/patterns.ts` exports for this: `sheetToCube`,
`cubeFace(P)` (which side), `FACE_FRAMES[f]` (that side's normal `n` and
its `u`, `v` axes, so `dot3(P, F.u)`, `dot3(P, F.v)` are the texel
coordinates from the side's center, -32..32), `cubeNoise(P, period)`
(value noise in 3D: seamless everywhere), `StickerSheet` +
`scatterStickers(seed, perFace, reach, gap, clear, cornerClear, kinds)`
(flat motifs stuck on the die that may hang over an edge and come out
whole; each hit gives you `lx, ly` in the motif's own frame),
`unfoldOnto`, `segDist`, `STICKER_FRACTION`. A painter in its own file is
handed them as a `kit` (3A step 1); anything exported can go in the kit.

**The shelf card** (Store, Inventory, pass tile) is the die's front side
(+Z) as a 64 x 64 PNG, built by `src/dice/preview.ts`. Two traps: the card
shows no sticker, so the ring you paint round the sticker is "a ring round
nothing" on the card, and the effect is not on the card at all. So every
die with an effect has a small CARD PAINTER that draws something in the
middle of the card (`paintGingerbread`: an iced snowflake;
`paintSnowGlobe`: a cottage). Second trap: the card is the side with its
rows upside down (row 0 is the bottom of a side on the die and the top of
a picture). Anything with an up and a down comes out inverted on the card
(the shipped Snow Globe card has this fault in its corners). Prefer motifs
with no up, or give the card its own sampler (`CARD_SAMPLERS`).

**The effect** is a class implementing `DieEffect`
(`src/dice/dieEffect.ts`). `DiceScene` builds one while the skin is on the
table (or in its preview) and talks to it through six calls:

```ts
thrown(dice)            // both dice have just left the hand
update(dt, time, dice, pointScale)   // every frame: where each die is, its
                        // velocity, its quaternion, and `moving`
sank(i, x, z)           // die i has just gone under in the pit at (x, z)
fishedOut(i)            // die i is back on the board
heldAt(i)               // return null (only the Ice dice hold a picture)
dispose()               // free everything you built
```

It draws into `this.group`. It has no body in the physics world and may
not import anything that does: a skin that could change a roll would be a
skin you could buy to win. "Landed" and "came to rest" are not told to you;
you notice them with `Touchdown` from `src/dice/groundMarks.ts`
(`check(i, d)` returns `'landed'`, `'rested'` or `null`; a bounce high
enough counts as another landing, so bursts take a strength: 1 for
`'landed'`, 0.5 for `'rested'`, as Gingerbread does).

**Four techniques. Pick by what the thing IS.**

1. **Sprites from the particle pool** (`ParticlePool`, `particles.ts`):
   anything that flies off as specks, puffs, sparks, drops or smoke. A
   fixed pool, nothing allocated after construction, one draw call. Every
   particle is ONE SOFT ROUND DOT; its color over its life is a branch in
   the pool's `update` keyed on its `Kind`. It cannot draw a shape. Right
   for crumbs, snow, sugar, smoke, spray, confetti, dust. Wrong for a
   butterfly, a leaf, a ribbon: as dots they will not read, and a die
   David cannot name gets deleted (Bauble, section 7). Reuse an existing
   kind when its look fits (`Smoke`, `Steam`, `Mist`, `Glint`, `Drop`,
   `Mote`, `Flash`, `Halo`, `Stardust`, `Spark`, `Shard`, `Crumb`,
   `Sugar`, `Flake`): then `particles.ts` is not touched at all.
2. **A flat thing on the floor**: a disc or square lying at y about 0.02
   with a painted `DataTexture`, faded by its material's opacity. The Sun
   and Moon's pool of light (`diceSun.ts`, `glowGeometry` /
   `glowTexture` / `glowMaterials`), the scorch and frost marks
   (`groundMarks.ts`). Right for a ripple ring, a flower that blooms on
   the floor, a gust mark. Never a real light: a point light changes the
   light count every material in the scene is compiled for and recompiles
   the whole battlefield mid-frame. Never over the pit (`overMoat`).
3. **A few textured quads of your own** in the effect: a fixed handful of
   `Mesh`es sharing one geometry and one painted texture, moved in
   `update`. This is technique 2 stood up in the air, and it is how to
   draw a thing with a shape (two butterflies, a dozen leaves). Build
   them all in the constructor, hide the idle ones, dispose all of it.
4. **A shell that moves** (`circuitPulse.ts`, `neonGlow.ts`,
   `fishSwim.ts`, `oceanFlow.ts`): when the die's own surface should
   change, such as light running along painted lines. Repainting a side
   every frame would cost more than the rest of the board together, so
   the side is painted ONCE, a second DATA texture per side says for each
   texel "how far along which line, and how much on it", and a few lines
   of shader added with `onBeforeCompile` light the texels whose "how far
   along" matches a clock uniform.
   - `circuitPulse.ts`: many separate wires, each with its own phase; the
     map is along / phase / kind / on. Use for forks and for dots.
   - `neonGlow.ts`: closed tubes round the whole die, plus breath,
     flicker, color drift and a FLARE the effect triggers the moment a
     die lands (`diceNeon.ts` calls `neonLanded()`). Use for a band that
     shines once round, or "everything lights at once".
   - `fishSwim.ts`: separate see-through layers slid over a painted
     background. Use only for things that travel across the die.
   - `oceanFlow.ts`: the whole surface recolored on the GPU from wave
     maps. The most work; avoid unless the whole shell must flow.
   A moving shell costs three more shared-file edits (3C) and its own
   test file. Do it only where the plan asks for the SHELL to change.

**Where else the die shows up.** Split screen (`TwoPlayerScreen.tsx`)
passes only `dieBodyColor`: both players get a plain die in your `body`
color, no pattern, no effect. Nothing to build, but `body` alone must be a
good, clear color. The item preview draws your die on the real board with
its effect, after painting its pictures in slices
(`src/dice/previewLoad.ts`); nothing to build unless the shell moves (3C).
During a battle, any die with an effect keeps the board drawing between
rolls (`burning` in `DiceDemoScreen.tsx`), which costs battery: keep what
a die does at rest small.

**In the pit.** `sank` fires when a die dips under. The convention every
effect follows: a small farewell (Gingerbread: ten crumbs floating off;
Snow Globe: nine bubbles), then NOTHING is shed until `fishedOut` or the
next `thrown`. Keep the farewell neutral: on other boards the pit is lava,
tar, a rabbit hole or a trap door, not water. Spawn it at
`WATER_Y + 0.02`.

## 2. Sharing the repo with other builders

Other builders are editing the same checkout. Most of a die is your own
new files; a dozen lines go into files everybody touches. The danger is
not a lost edit, it is a shared file left broken for five minutes: every
other builder's typecheck and tests fail on YOUR half-typed painter.

1. **Own files first, shared lines last.** Write the painter, the effect
   and the test as new files. Add the shared lines in one short sitting
   when the own files compile, then typecheck at once.
2. **Never `Write` a shared file whole, never reformat one.** Use small
   `Edit`s. Read the file immediately before each. If the edit is refused
   because the file changed, read again and retry.
3. **Insert ABOVE a line that will not move.** Each anchor in 3B is one
   stable, unique line (all checked unique on 11 Dec). Two builders
   inserting above the same anchor both succeed.
4. **Your own work folder for bundles**: `USER_TAG=<your id>` on every
   `dice-shot.sh` call. Never build into `tools/die-preview/bundle.js`;
   it is one file for everybody.
5. **Do not touch**: `src/game/version.ts`, `CHANGELOG.md`, `STATE.md`,
   `src/game/news.ts`, `src/game/seasonPass.ts`, `app.json`,
   `tools/die-preview/entry.tsx`. They belong to the step that wires the
   seasons and ships (3D).
6. **If your typecheck shows errors in a file you never touched**, another
   builder is mid-edit. Wait a minute and run it again before you look for
   a cause of your own.

**The safest way to work, PROVEN:** build in a private copy and port at
the end. It is 16 MB and takes seconds:

```sh
MINE=$S/dice-copy-<your id>
mkdir -p $MINE/tools $MINE/hq && cd /home/user/Dice-battles- && \
cp -r src tests assets docs modules plugins App.tsx index.ts app.json package.json \
      tsconfig.json CHANGELOG.md AGENTS.md STATE.md eas.json metro.config.js README.md $MINE/ && \
cp -r tools/die-preview tools/share-card $MINE/tools/ && cp -r hq/src $MINE/hq/ && \
ln -s /home/user/Dice-battles-/node_modules $MINE/node_modules && \
ln -s /home/user/Dice-battles-/hq/node_modules $MINE/hq/node_modules
```

Then every command in section 5 works on the copy with `REPO=$MINE` in
front (and `cd $MINE` for `tsc`). PROVEN for the typecheck, the suites of
5 (b) and every picture; other suites read folders the copy does not
have. When the die is right, copy your own files into the real repo, make
the shared edits of 3B there, and run section 5 once more against the
real repo.

## 3. The build, step by step

`<id>` is the skin id from the plan (`thunder`); `<Name>` is the same in
PascalCase (`Thunder`). Use the id for the skin, the pattern, the effect
and the tuning block: one word everywhere, as `gingerbread` and
`snowglobe` do.

Working templates, the files of the throwaway die that proved this list,
are in `$S/dice-templates/` (`paintTrial.ts`, `diceTrial.ts`,
`trialGlow.ts`, `diceTrial.test.ts`). They are deliberately ugly; they are
there for their SHAPE.

### 3A. Your own files (nobody else touches these)

**Step 1. The painter: `src/dice/paint<Name>.ts` (new).** About 90 to 130
lines. Exports `make<Name>Painter(kit)`, which returns the painter
`(x, y) => [r, g, b]`, and `paint<Name>Card(card: number[]): void`.

Real examples to read first, in `src/dice/patterns.ts`: `gingerbread:`
(line 3286, 66 lines: a line that is a function of the point in space,
stickers for swirls, dots and sprinkles, a piped ring round each sticker)
and `snowglobe:` (line 3352, 73 lines: fixed scenes in the four corners of
every side, a sheen, a brass ring); `sunburst:` and `moonlit:` above them
for one big motif on a corner of the cube. Card painters:
`paintGingerbread` (line 527) and `paintSnowGlobe` (line 566) in
`src/dice/preview.ts`.

Those painters live inside `patterns.ts`, 5,039 lines that all ten
builders would otherwise be in at once. Yours lives in its own file and
is HANDED the tools of `patterns.ts` it needs, as a `kit`, on the one
line that registers it (3B step 2). It imports only TYPES from
`patterns.ts`, which vanish when compiled, so the two files never load
each other and nothing about load order can go wrong. PROVEN: the
template paints byte for byte what the same painter painted from inside.

The file starts like this (copy `$S/dice-templates/paintTrial.ts`):

```ts
// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface PaintKit {
  sheetToCube: typeof sheetToCube;      // sheet position -> point on the cube, -32..32
  cubeFace: typeof cubeFace;            // which side a cube point is on
  FACE_FRAMES: typeof FACE_FRAMES;      // each side's normal and u, v axes
  cubeNoise: typeof cubeNoise;          // noise of the point in space: seamless
  StickerSheet: typeof StickerSheet;
  scatterStickers: typeof scatterStickers;
  STICKER_FRACTION: number;
}

type Rgb = [number, number, number];
const SIZE = 64;
const rgb = (hex: string): Rgb => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a: Rgb, b: Rgb, t: number): Rgb => { /* clamped blend, rounded: see the template */ };
const smoothstep = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const dot3 = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Octaves of the kit's noise, centered on zero. Periods in texels. */
const fbm = (noise: PaintKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => { /* see the template */ };

// Colors parsed ONCE: the painter runs 4,096 times a side.
const BODY = rgb('#2e3448');

export function make<Name>Painter(kit: PaintKit): (x: number, y: number) => Rgb {
  // Sticker sheets are built here, once, when the painter is made.
  const puffs = new kit.StickerSheet(kit.scatterStickers(71, 3, 7, 13, 2, 7));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    let px = BODY;
    // ... everything a function of P ...
    // LAST: the ring round the sticker, so its edge reads whatever lies round it.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const r = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(r * 1.3, r * 1.12, d) * 0.8);
  };
}
```

Two consequences of the own file:

- **Your colors are not seen by the game's color test**, which reads only
  `patterns.ts`. Your own test file holds the same rule (step 3).
- **The private helpers of `patterns.ts` are not in the kit**
  (`sweepOfLight`, `seamAt`, `cubeSpeck`, `SEAM_E1`, `hashCell`). Write
  the few lines you need, as the header does for `rgb`, `mix`,
  `smoothstep`, `fbm`. If you truly need `sweepOfLight` / `seamAt`
  (Knight's polished steel), use the traditional place instead: put the
  painter INSIDE `patterns.ts` as a member of `COLOR_PAINTERS`, directly
  above the anchor line `  slate: (x, y) => {`, with its sticker sheets
  as `const`s above the line
  `const FISH_BUBBLES = new StickerSheet(scatterStickers(37, 3, 2.2, 7, 1));`.
  The game's own color test then covers it, but you are editing the
  busiest shared file: write the painter in a scratch file first and
  paste it in whole.

What the painter must do (each is a test in section 4):

- Fill every side: all six sides must carry the design, not five.
- Keep the design OFF the middle disc and ON the corners and edges.
- Be a function of `P` so it flows over every edge and both diagonals of
  the top and bottom.
- Paint its own light: a lit side and a shaded side to every raised thing,
  a mottle in every flat field (`fbm` at periods 32/16/8), a soft shadow
  beside every line (Gingerbread's `shadowZig`).
- End with a ring round the sticker in a color far from all six faces.
- Use only hex colors more than 12 ΔLab from every face (`face-distance`
  in section 5), and start from `body` so the two agree.
- Have no up and no down, or look right on its side: a die comes to rest
  on any of its six sides, so a cottage is sideways half the time.

The card painter takes the 64 x 64 card as a flat RGB array and paints
over its middle. About 25 lines; copy `paintGingerbread`'s loop.

**Step 2. The effect: `src/dice/dice<Name>.ts` (new).** 150 to 250 lines.
Copy `src/dice/diceGingerbread.ts` (156 lines, particles only) or
`src/dice/diceSun.ts` (233 lines, particles plus a floor disc with its own
geometry, texture and materials) and change what it spawns. Keep, word for
word, the three paragraphs of its header that state the rules: LOOKS ONLY,
NEVER OVER THE TOP FACE AT REST, pure JavaScript.

- Imports allowed, and no others: `three`, `../game/tuning`,
  `../game/obstacles`, `./dieEffect` (types), `./groundMarks`,
  `./particles`, and your own `./<name>Glow` if you have one.
  `tests/fire.test.ts` reads your import lines.
- Every number comes from `TUNING.<id>`.
- The pool: `new ParticlePool(T.particles)`, `points.renderOrder = 11`,
  floor discs `renderOrder = 9`.
- At rest, anything you spawn is born OUTSIDE the die's silhouette
  (`HALF * 1.1` or more from its center) and below its top, moving
  outward, with no random sideways push bigger than the outward lean.
- In `sank`: set a `sunk` flag, spawn the small farewell, and make every
  spawner check the flag. Clear it in `fishedOut` and `thrown`.
- `heldAt()` returns `null`.
- `dispose()` frees the pool and every geometry, texture and material you
  built. Name the fields so the memory test can see them:
  `this.<x>Geometry`, `this.<x>Texture`, `this.<x>Materials`.

`spawn(kind, x, y, z, vx, vy, vz, life, sizeFrom, sizeTo, lift, drag)`:
`lift` is acceleration up (gravity is about -7 to -9 for a crumb, +0.2 for
a puff that hangs), sizes are world units (a die is 0.9 across; a crumb is
0.05, a puff 0.12 to 0.3).

**Step 3. The test: `tests/dice<Name>.test.ts` (new).** About 180 lines.
Copy `$S/dice-templates/diceTrial.test.ts` (PROVEN, 7 tests) and rename.
One file per die, so the two dice of a season never share a test file. It
holds: the skin is a pass die with your effect and is not for sale; no
color in your painter file is within 12 ΔLab of a face; the card has
something in its middle; something comes off a rolling die and nothing off
one at rest from a standing start; a burst where it lands and NOTHING over
the top face once it rests; quiet in the pit and alive again on the next
throw; the pool never grows. Add one test for the thing that makes your
design yours, the way `tests/sugarSnow.test.ts` checks that the icing is
on both sides of every edge and that every corner of every side has a
cottage or a tree.

### 3B. Shared files: one or two lines each

Each entry: file, the anchor (insert directly ABOVE it), the real lines
Gingerbread or Snow Globe has there today, and what you add.

1. **`src/game/diceSkins.ts`** SHARED. Two edits.
   - The effect type, one line (the only single line every builder edits):
     `  effect?: 'fire' | 'ice' | 'neon' | 'sun' | 'moon' | 'ocean' | 'gingerbread' | 'snowglobe';`
     Add ` | '<id>'` before the semicolon. (If whoever runs the build first
     changes this line to `effect?: DieEffectId;` with
     `import type { DieEffectId } from '../dice/dieEffect';`, nobody has to
     edit it again. PROVEN to typecheck and pass.)
   - The skin. Anchor: the comment opening `  /*` whose next line is
     `    WON, NEVER BOUGHT.` Insert above that `  /*`. Today's example:

     ```ts
       {
         id: 'snowglobe',
         name: 'Snow Globe',
         body: '#cfe6f6',
         pattern: 'snowglobe',
         pass: true,
         effect: 'snowglobe',
       },
     ```

     No `ink` (a color painter mixes its own paint), no `price`, no
     `unlock`. `pass: true` is what keeps it off the shelf and the ladder
     and out of every new player's hands. Put a comment above it in the
     style of the others: what it is, who asked, the date, why the color.
2. **`src/dice/patterns.ts`** SHARED. Four one-line edits.
   - Import. Anchor: `export type { Rgb } from './goldfish';`
     Add above: `import { make<Name>Painter } from './paint<Name>';`
   - `PatternId`. The file has the comment
     `  // New members go ABOVE this comment, one per line, so six seasons can`
     twice. The FIRST is this one (it sits just above `const SIZE = 64;`).
     Today, above it: `  | 'gingerbread'` / `  | 'snowglobe'`.
     Add above the comment: `  | '<id>'`
   - `ColorPatternId`. The SECOND such comment (just above
     `type MaskPatternId = ...`). Add above it: `  | '<id>'`
   - The painter table. Anchor: `  slate: (x, y) => {`
     Add above, exactly this (it is the kit):
     `  <id>: make<Name>Painter({ sheetToCube, cubeFace, FACE_FRAMES, cubeNoise, StickerSheet, scatterStickers, STICKER_FRACTION }),`
3. **`src/dice/dieEffect.ts`** SHARED. Three one-line edits.
   - Import: add `import { Dice<Name> } from './dice<Name>';` as the last
     import (above the blank line before ` * A dice skin that DOES something`).
   - `DieEffectId`. Anchor: `  // New members go ABOVE this comment, one per line, so six seasons can`
     Today: `  | 'gingerbread' | 'snowglobe'`. Add above the comment: `  | '<id>'`
   - `createDieEffect`. Anchor:
     `  return id === 'ice' ? new DiceIce(dice, moat) : new DiceFire(dice, moat);`
     Today: `  if (id === 'snowglobe') return new DiceSnowGlobe(dice);`
     Add above the anchor: `  if (id === '<id>') return new Dice<Name>(dice);`
4. **`src/dice/preview.ts`** SHARED. Two one-line edits.
   - Import: add `import { paint<Name>Card } from './paint<Name>';` as the
     last import (above the blank line before
     ` * A picture of a dice skin for the Store and the Inventory.`).
     (The three constants at the very bottom of this file, `GLASS_GLEAM`
     and two more, are left over from the deleted Bauble card. Leave them.)
   - Anchor: the `      }` directly above
     `      cache.set(skin.id, encodePng(rgb, size, size));`
     Today: `        if (skin.effect === 'snowglobe') paintSnowGlobe(rgb);`
     Add as the last line inside that block:
     `        if (skin.effect === '<id>') paint<Name>Card(rgb);`
5. **`src/game/tuning.ts`** SHARED, and it MUST be here (AGENTS.md: no
   dice-feel numbers in components). Anchor: the `  /**` whose next line is
   `   * The target spot (src/game/targetSpot.ts), TestFlight only for now.`
   Today's example, in full:

   ```ts
     /**
      * The Snow Globe dice (diceSnowGlobe.ts), 9 Nov 2026: snow swirling
      * round the glass while a die tumbles, a flurry that rises and
      * settles where one lands, a few flakes drifting down the sides of
      * one at rest, and bubbles off the glass in the moat. Looks only.
      */
     snowglobe: {
       particles: 480,
       /** Flakes a second swirling round a tumbling die. */
       swirlRate: 48,
       /** How far out from the die's centre the swirl reaches, in die halves. */
       swirlReach: 1.45,
       /** Flakes in the flurry where a die lands. */
       flurryCount: 26,
       /** Flakes a second settling down the sides of a die at rest. */
       settleRate: 3,
       /** Bubbles off the glass when a die goes under. */
       bubbles: 9,
     },
   ```

   Add your `<id>: { ... },` block above the anchor, every number with a
   one-line comment saying what it is in words.
6. **`src/game/itemBlurbs.ts`** SHARED. Anchor: `  amethyst: 'A deep purple gem.',`
   Today: `  snowglobe: 'A snow globe village, shaken every roll.',`
   Add above the anchor: `  <id>: '<the plan's blurb>',` (44 characters at
   most, American spelling, no emoji, no long dash).
7. **`src/game/rewardInfo.ts`** SHARED. The sentence on the pass tile.
   Anchor: the line `: 'A new look for your dice.';` Today, above it:

   ```ts
                       : effect === 'snowglobe'
                         ? 'Glass dice with a village inside and snow swirling around.'
   ```

   Add two lines of the same shape above the anchor. One short sentence
   that says what the dice DO, in the voice of the others ("Dice that burn
   as they roll.").
8. **`tests/fire.test.ts`** SHARED. Three small edits.
   - Anchor: `      // Season dice with effects go ABOVE this comment, one line per season.`
     Add above: `      '<id>:<id>',`
   - Anchor: the line `    ]);` (the only one in the file; it closes the
     `allowed` set). Add above: `      './dice<Name>',` (and
     `      './<name>Glow',` if your effect imports one).
   - The list of files, one line beginning `    for (const file of ['diceFire', `
     Replace exactly `['diceFire', ` with `['diceFire', 'dice<Name>', `.
     (Inserting right after the first entry is the one place in a
     one-line list that stays put when others insert too.)
9. **`tests/memory.test.ts`** SHARED. One line beginning
   `    for (const name of ['diceFire', `. Same move: replace `['diceFire', `
   with `['diceFire', 'dice<Name>', `.
10. **`tests/run.ts`** SHARED. Anchor: `  await import('./downloadSize.test');`
    Add above: `  await import('./dice<Name>.test');`
11. **`src/dice/particles.ts`** SHARED, ONLY IF you need a new kind.
    - Anchor: `  // Add each season's kinds ABOVE this comment.`
      Today: `  Crumb: 20,` / `  Sugar: 21,` / `  Flake: 22,`. Add yours from
      your range in section 0, with a comment line naming the die.
    - Its look. Anchor: `      } else if (k === Kind.Shard) {`
      Today's example:

      ```ts
            } else if (k === Kind.Sugar) {
              // Icing sugar: a soft white puff that covers, barely shining.
              r = 1; g = 0.98; b = 0.95;
              a = Math.min(1, t / 0.08) * Math.pow(1 - t, 1.4) * 0.8;
              glow = 0.15;
      ```

      `t` runs 0 to 1 over the particle's life; `glow` 0 covers what is
      behind it (smoke, sugar, crumbs), 0.9 is nearly all light (sparks,
      stardust). On a pale floor an all-light particle washes out to
      white and vanishes (the Fire dice's first render), so a thing that
      must show on the castle's flagstones is mostly covering.
    - Optional, each a one-expression edit others may also make, so skip
      unless you need it: the `wanders` list (a sideways drift for smoke
      and snow) and the kill-at-the-floor list beside `Kind.Crumb`.
    - Not needed: `PARTICLE_KIND` at the bottom. Tests use `Kind.<X>`.

### 3C. Only if the shell moves (technique 4)

Your own new file `src/dice/<name>Glow.ts`, about 100 to 250 lines: copy
`$S/dice-templates/trialGlow.ts` (95 lines, PROVEN: a light running along
a painted line with a landing flare) or `src/dice/circuitPulse.ts` (263).
It exports the tick, the "landed" trigger, the map texture, the map JOB
for the warm-up, and the six materials. The map must be read from the
SAME function your painter draws its lines from, or the light sits beside
the line: export it from `paint<Name>.ts` taking the noise as an argument
(`<name>LineAt(P, noise)`, as `trialForkAt` does), and call it from the
glow file with `cubeNoise` imported from `./patterns` (the glow file may
import `patterns.ts` freely; nothing imports it back). Every side shares
one shader program: keep `customProgramCacheKey`. The tick allocates
nothing. Then:

1. **`src/dice/DieMesh.tsx`** SHARED. Import above
   `import { useSceneryTick } from '../arena/sceneryClock';`; the material
   above `    return createDieFaceTextures(pattern, bodyColor, patternInk ?? bodyColor).map(`
   as `    if (pattern === '<id>') return glowing<Name>Materials(shade, bodyColor);`;
   and the tick: replace exactly `  useSceneryTick(pattern === ` with
   `  useSceneryTick(pattern === '<id>' ? <NAME>_TICK : pattern === `.
2. **`src/dice/warmPreviews.ts`** SHARED. Import above
   `import type { DiceSkin } from '../game/diceSkins';`. In
   `equippedDieKeys`, above `  // The Ocean die's table picture is its two maps alone; see dieJobs.`:
   ``  if (skin.pattern === '<id>') keys.push(...faces.map((f) => `die:<id>-glow:${f}`));``
   In `dieJobs`, above the `  if (skin.pattern === 'ocean') {` whose next
   line is `    jobs.push(...present(faces.map(oceanSwellJob)), ...`:
   `  if (skin.pattern === '<id>') jobs.push(...present(faces.map(<name>GlowJob)));`
   Why: without the job, the map is painted in the frame the die first
   appears, which is the one-second freeze `previewLoad.ts` exists to
   prevent.
3. Your effect calls `<name>Landed()` on `'landed'`, and
   `tests/fire.test.ts`'s allowed set gets `'./<name>Glow'` (3B step 8).
4. A test file for the map, modeled on `tests/circuitPulse.test.ts` (124
   lines): the map agrees on both sides of an edge; the pure functions of
   the clock do what they say.

### 3D. What you cannot finish alone, and must not try to

A pass die has to be on a season, and a season has to have all four of
its items. Until the season is in `SEASONS` (`src/game/seasonPass.ts`),
exactly two tests fail for a finished die, and that is correct (PROVEN):

- `seasonRotation` "every season has two new dice and two new
  battlefields...": `<Name> is pass-only but on no season`
- `seasonPass` "the Fire and Ice dice cannot be bought or climbed to":
  `the pass has the wrong number of dice`

Do not "fix" either by adding a half season, dropping `pass: true`, or
editing the tests. Report your die as done-pending-wiring. The wiring step
adds the season entry (levels 6 Gold arena, 12 Gold die, 20 FREE die, 30
Gold arena; `number` counts months since the season before; a name of 24
characters or fewer), bumps `GAME_VERSION` (kept shelf pictures and die
textures are keyed on it: `src/dice/shelfStore.ts`,
`src/dice/keptTextures.ts`; publish without the bump and players see last
version's pictures), writes CHANGELOG, marks the plan doc, and asks David
or Marc before any News post.

## 4. The rules, and the test that holds each

Run the tests in section 5. "auto" means the suite walks every skin, so
your die is checked the moment it is registered.

| # | Rule | Why | Held by |
| --- | --- | --- | --- |
| 1 | `body` is MORE THAN 28 ΔLab from all six faces (Red `#cc2533`, Blue `#043fe0`, Green `#33cc6b`, Yellow `#ffe521`, Purple `#cc79fc`, Orange `#fc8403`). Measured as plain distance in CIE Lab (D65), not CIEDE2000. | The shell surrounds the stickers; a shell near a face color swallows that face. | `screen` "no dice colour swallows a face colour" (auto) |
| 2 | Every other hex the painter mixes is MORE THAN 12 from all six. | Detail has edges, so the bar is lower, but 8.7 from Purple once shipped and hid a face. | `screen` "no painted colour could be mistaken for a face sticker" for painters inside `patterns.ts`; YOUR test file for a painter in its own file |
| 3 | The design crosses all twelve edges with no seam: the step across an edge is under 2x the step between neighboring texels inside a side. | David: "Make sure EVERY DICE has a continuous pattern that flows on every side of it." No exemptions. | `continuity` "across every edge, EVERY design changes no more than it does inside a face" (auto) |
| 4 | And across both diagonals of the top and bottom (under 3x). | The caps are painted as four triangles; a design drawn from the strip instead of the point in space kinks there. | `continuity` "the top and bottom carry the design over their diagonals too" (auto) |
| 5 | Every side carries the design: each side has over 60% of the light-and-dark range, the non-background share and the color count of the shelf picture. | Fish once had goldfish on two sides of six. One sun, one fork, one band through the die will miss sides. | `textures` "every side of every die carries the design" (auto) |
| 6 | The six sides are not all the same picture. | "The same design copied and pasted to every side." | `textures` "a die is continuous, whether or not its sides differ" (auto) |
| 7 | Not flat: at least 18 levels between darkest and lightest. | A flat cube shipped four times. | `textures` "no pattern comes out as a flat square" (auto) |
| 8 | The design is around the sticker, not under it: detail inside the middle disc is at most 1.35x the detail outside plus 12, and outside detail is over 4. | David: "the design is in the center, which doesn't make sense because the colors are in the center." | `preview` "no skin puts more of its design under the sticker than around it", "every patterned skin still has a design to see at all" (auto) |
| 9 | Its own pattern id, shared with no other die. | Two dice with one pattern are one picture in two tints. | `currency` "no two dice skins are the same picture" (auto) |
| 10 | `pass: true`, no `price`, no `unlock`; exactly one way to get it. | "No price and no unlock" already means FREE to everyone. | `screen` "every dice skin is obtainable exactly one way" (auto), your test file |
| 11 | A blurb of 44 characters or fewer, no emoji. | It sits under the name in the preview. | `itemBlurbs` (auto) |
| 12 | The skin's effect is listed, and the effect's files import nothing but the allowed list. | A skin that reached physics could be bought to win. | `fire` "only the Fire, Ice, ... dice have an effect", "the effects are looks only" |
| 13 | At rest, nothing the effect draws is over the die: no live particle within 0.9 of half a die of its center line and higher than its middle. | The face on top IS the roll and the camera looks almost straight down. | your test file, "nothing over the top face once it rests" |
| 14 | The pool is a fixed size from `tuning.ts` and never grows. | It runs every frame on a phone. | your test file, "the pool never grows" |
| 15 | `dispose()` exists and frees every `this.<x>Geometry`, `this.<x>Texture`, `this.<x>Materials` the effect builds with `new THREE.`. | The scene is remounted every battle; three.js frees GPU memory only on `dispose()`. The Twinkle Market leaked a texture a battle this way. | `memory` "every die effect frees its geometry, materials and textures" |
| 16 | Painting every die twice adds nothing to the texture cache. | A cache key that changes between calls is a leak. | `memory` "the painted texture cache is bounded" (auto) |
| 17 | In a `.tsx` component, a `DataTexture` goes through `cachedTexture(...)` or is disposed on unmount. | The same leak. A die should not need a component at all. | `memory` "every DataTexture a component builds..." |
| 18 | The card of a die with an effect is 64 x 64 and shows something in the middle. | Fire's card was "a black die with a red line on it". | `preview` "a skin with an effect keeps the 64-pixel card...", your test file |
| 19 | No emoji anywhere, data included. | David: "I DONT WANT ANY EMOJIS IN THE GAME!" | `noEmoji`, `currency` "no skin carries an emoji at all" (auto) |
| 20 | Paints in slices without holding the thread, and its pictures open in the preview without painting on the render path. | "It all has to be lightning fast." | `fastStart`, `previewLoad`, `warmup` (auto; a moving shell needs 3C step 2) |

Rules no test holds. They are yours, and a reviewer's:

- **It reads as the thing it is named, at phone size.** Section 6.
- **Effect colors keep off the six faces too.** No test measures a
  particle. The plan says so die by die: Thunder's lightning is white-blue
  `#d8e8ff`, "not yellow, so it never reads as the Yellow face".
- **Player text is short, American, plain.** v1.188.0 rewrote every
  sentence: "armor" not "armour", "around" not "round", "gingerbread" not
  "biscuit", contractions, one thought, no long dash.
- **Family first, five to grandparents.** Nothing scary: the dragon is
  sleepy and puffs smoke, not fire; lightning has no bang; no strobe (the
  Neon flicker dips to 58%, "never off, never a strobe: the game is for
  five-year-olds"). Nothing tied to one religion.
- **Frame cost.** No allocation in `update` or in a tick (reuse one
  `THREE.Vector3` like `this.spot`); one pool per effect (Fire has two and
  is the exception); budgets today are 360 to 520 particles for both dice
  together; no real lights; one shader program per moving shell.
- **Paint time.** Six sides in node: most pass dice 70 to 400 ms
  (Gingerbread 159, Snow Globe 200, Moon 219, Fire 392); Pizza, the
  slowest the game ships, 938. Stay under 400. Parse hex colors once, not
  per texel; do not supersample the whole side.

## 5. Commands (all PROVEN)

`S` is this folder. Run from the repo root unless it says otherwise.

```sh
S=/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/seasons
cd /home/user/Dice-battles-
```

**(a) Typecheck** (16 s, prints nothing when clean):

```sh
npx tsc --noEmit
```

**(b) Tests, without the whole suite.** Your own file, 2 seconds:

```sh
npx tsx $S/dice-tool/run-tests.ts dice<Name>
# proven on what exists:  npx tsx $S/dice-tool/run-tests.ts sugarSnow fire   -> 32 passed, 0 failed
```

Every suite a die can break, about 2.5 minutes. THE ORDER MATTERS: it is
`tests/run.ts`'s order, and `fastStart` measures painting from a cold
cache, so it fails with a `toFixed` error if a painting suite runs before
it:

```sh
npx tsx $S/dice-tool/run-tests.ts screen currency tournament fire season2 sugarSnow \
  retiredDice fastStart previewLoad inventory neonGlow effects seasonPass noEmoji \
  itemPreview itemPreviewContrast preview textures continuity achievements purchases \
  warmup starterPack rewardInfo itemBlurbs circuitPulse seasonRotation productPreview \
  memory dice<Name>
```

PROVEN on the repo as it stands (without the last name): 504 passed, 0
failed, 2 min 44 s. Expected for a finished die before its season is
wired: everything passes except the two tests named in 3D. Do not run
`npx tsx tests/run.ts` (the whole suite) or `expo export` while others
are building; the wiring step runs both once.

**(c) Pictures.** One script, any skin id, nothing written inside the repo:

```sh
USER_TAG=<your id> sh $S/dice-shot.sh all <id>          # 45 s: the six pictures below
USER_TAG=<your id> sh $S/dice-shot.sh sheet <id>         # 2 s, no browser: use this while painting
USER_TAG=<your id> BUILD=0 ARENA=moongarden sh $S/dice-shot.sh land <id>   # the effect on a DARK floor
USER_TAG=<your id> BUILD=0 CAM=game sh $S/dice-shot.sh land <id>           # the effect at phone size
USER_TAG=<your id> BUILD=0 sh $S/dice-shot.sh sink <id>                    # what it throws off going under
USER_TAG=<your id> sh $S/dice-shot.sh table <id> gingerbread moon          # beside dice that shipped
```

Pictures land in `$S/proof/dice/` (`OUT_DIR=` to change). `BUILD=0` reuses
the last bundle: only when no source changed since. `REPO=<a copy>` points
every tool at a private copy. `sh $S/dice-shot.sh` alone prints the usage.

| Picture | What it is | Made by |
| --- | --- | --- |
| `die-<id>-sheet.png` | the shelf card, then the six sides unfolded as a cross, bare and with stickers | the game's own `shellPreviewUri` and `dieFacePixels` |
| `die-<id>-close.png` | the real `DieMesh` in a browser, three-quarter view | the repo's `tools/die-preview/entry.tsx`, bundled to your work folder |
| `die-<id>-table.png`, `die-<id>-phone.png` | the game's camera over a board at iPhone 15 pixels; the dice cut out at real size | the same |
| `die-<id>-roll.png` | two dice in the air, two thirds through a throw, with the effect | `$S/dice-tool/effect-entry.tsx`: the real `DieMesh` and the real `createDieEffect`, fed frame by frame what `DiceScene` feeds them |
| `die-<id>-land.png` | a tenth of a second after touching down | the same |
| `die-<id>-rest.png` | a second and a half after coming to rest, flat, a color up | the same |

Two more tools:

```sh
npx tsx $S/dice-tool/face-distance.ts '#2e3448' '#d8e8ff'   # nearest face and ΔLab, for any colors
npx tsx $S/dice-tool/paint-time.ts <id> gingerbread pizza    # ms to paint six sides and the card
```

The repo's own quick tools also work for any id and need no browser:
`npx tsx tools/die-preview/shot-face.ts <dir> <id>` (the card, 64 px),
`npx tsx tools/die-preview/shot-net.ts <out.png> <id>` (six sides in a
row), `npx tsx tools/die-preview/audit.ts` (blank sides of every die).

**Effects and the repo's own tools.** No tool in the repo can picture a
landing: `tools/die-preview` draws no effect at all, and
`tools/store-shots` (a shot with `fx: true`) runs one in flight only, from
the App Store's camera. `roll`, `land`, `rest` and `sink` come from
`$S/dice-tool/effect-entry.tsx`, written for this playbook and kept in
this folder, not in the repo. This folder is a scratchpad and a reboot can
clear it; without it the nearest check of an effect is its own tests
(3A step 3) and a phone.

**What the tools cannot show.** No physics: the throw is a fixed arc, not
a real tumble, and the dice never collide. No water is drawn under `sink`.
`close` and `table` hold a moving shell at clock zero (its tick is not run
there); `roll`, `land` and `rest` run every registered tick each frame, so
use those, with `T=<seconds>` to choose the moment. No sound. And a
browser on a desktop says nothing about frame rate on a phone: the only
checks of cost are the pool size, the paint time, and reading your own
`update` for allocations.

**Proof pictures made with these commands, and looked at:**

- `$S/proof/dice/die-gingerbread-sheet.png`, `die-snowglobe-sheet.png`:
  card top left; the cross shows Gingerbread's icing running unbroken
  across the strip and up onto the top, and Snow Globe's cottage or tree
  in every corner of every side. With stickers on, the design sits around
  each color. (Snow Globe's card shows its corner scenes upside down: the
  card fault described in section 1.)
- `die-gingerbread+snowglobe-close.png`: both real dice, three sides each,
  bevel and inset stickers.
- `die-gingerbread+snowglobe+moon-table.png` and `...-phone.png`: three
  pass dice at the size a player sees them. Gingerbread reads as iced
  gingerbread; Snow Globe's village is specks at this size.
- `die-gingerbread-roll.png`, `-land.png`, `-rest.png`, `-sink.png`,
  `-land-game.png`: crumbs in the air; the white puff of sugar round the
  feet and crumbs bouncing off; nothing at rest; crumbs on the "water".
- `die-snowglobe-roll.png`, `-roll-moongarden.png`, `-land.png`,
  `-rest.png`: the swirl is nearly invisible on the pale castle floor and
  shows on the dark Moon Garden; at rest both top faces are clear.
- `example-FAILING-design-sheet.png`: the throwaway die. One fork through
  the die: two sides have nothing on them (rule 5 failed it, at 27%), and
  on the others the fork runs under the sticker. What NOT to hand in.

## 6. Looking at the pictures

Look at every one yourself before anybody else does. The tests cannot see
a picture; three rounds of work once shipped without anyone looking.

`sheet`:
- Can you say what the die is from the bare cross alone? From the card?
- Do lines and motifs carry across each join of the strip, and from the
  first square up onto the top and down onto the bottom?
- With stickers on: is the interesting part still visible on every side?
- Is anything with an up and a down upside down on the card?
- Is any side emptier than the others?

`close`:
- Does the design turn the three visible edges and the corner unbroken?
- Does the ring round each sticker read, and is the sticker's edge clean?
- Does it look like a material with light on it, or a flat color with
  line art? If flat, add mottle, a lit and a shaded side, a soft shadow.

`phone` (the one that matters most):
- Cover the name. What is it? If the honest answer is "a gray die", the
  motifs are too small or too low in contrast. Fewer and bigger.
- Put it beside Gingerbread and Moon. Is it as rich as they are?
- Are all the visible stickers instantly readable against the shell?

`roll`, `land`, `rest`, on `castle` (pale) AND `moongarden` (dark):
- Can you see the effect on both floors? White on pale flagstones and
  additive light on a pale floor both vanish.
- `land`: is the burst round the FEET of the die, not over it?
- `rest`: are both top faces completely clear? Is whatever lingers small?
- `CAM=game`: at the size of a real die on a phone, is there anything to
  see at all? Sprites of 0.03 to 0.05 are close to nothing there.

## 7. What went wrong before

Each is from `CHANGELOG.md` or the code's own comments. Do not repeat one.

1. **Bauble, deleted the day it shipped** (v1.172.0 to v1.175.0, 8 Nov). Pine-green
   glass, two crossing bands of gold glitter, etched snowflakes. David:
   "completely delete the bauble dice because i have no idea what that
   even is". Abstract decoration does not read as an object. Its
   replacement put PICTURES of the thing where there is room: "put the
   houses and trees on the design at the corners of the dice where
   there's the most room". Corners first; a named thing, drawn.
2. **The design under the sticker** (26 Aug). "A lot of the dice are
   messed up because the design is in the center, which doesn't make
   sense because the colors are in the center." Eleven of forty-three
   skins. The Football's laces had ten times as much ink under the
   sticker as outside it.
3. **One picture stamped on each side** (18 and 21 Oct). "Make all the
   dice have a continuous flowing design instead of the same design
   copied and pasted to every side", then "Make sure EVERY DICE has a
   continuous pattern that flows on every side of it."
4. **Blank sides** (11 Sep). "A lot of skins don't have any of the designs
   on some of their sides." Gold's shine was on two sides of six and the
   shelf picture looked perfect. Look at the sheet, never only the card.
5. **Motifs too small to read**: the Supporter die's sixteen paper boats
   "read as yellow smudges at die size" and became one compass rose; the
   first Golf Ball was "a GREY, KNOBBLY cube". Under three motifs across a
   side is the Leopard's rule.
6. **Flat and cartoonish; "looks AI"**. Cookie "was a flat tan with round
   dark dots"; Pizza "read as a cracker with stickers on it"; six ball
   dice were retired after four redesigns (Marc: "none of them look
   good"). David, 9 and 10 Dec: "Make the chest look more 3d and less
   AI", "I don't want anything to look like it was made by AI". On an
   unlit die the cure is painted light: a lit and a shaded side to every
   raised thing, uneven bake or grain in every field, a shadow under
   every line, an edge to every disc ("so it reads as a sun on the corner
   rather than a soft bright patch").
7. **A shell in a face's colors.** Fire is red, orange and yellow, three
   of the six faces, so each sticker sits in a dark ring. Ruby's first
   lift landed 19 ΔLab from Red and the suite refused it. Bee's yellow
   bands were 15.9 from Yellow and became amber. Sun is amber, not orange.
   Measure before you fall in love with a color.
8. **The card that did not show the die.** Fire: "the picture of it ...
   just shows a black die with a red line on it, it doesn't show fire."
   The effect is not on the card unless the card painter puts it there.
   Sun's card had "a dark disc" in the middle, Gingerbread's "a ring
   round nothing".
9. **The effect over the roll.** The Fire dice's first render had a flame
   sitting on the top sticker. A day later the suite caught one flame in
   forty-five drifting back over the top face, because a random sideways
   push was bigger than the outward lean (v1.101.1). At rest: born
   outside the silhouette, leaning out, no random push inward.
10. **The effect that vanished on a pale floor.** Fire started two-thirds
    additive, as on its dark preview page, "and on the castle's pale floor
    that washed them out to white". Mostly covering, a little additive.
11. **The effect that froze between rolls.** The board stops drawing when
    the dice are still; flames hung in mid-air until a battle with an
    effect die was made to keep drawing. That is handled for you now, and
    it is why a die at rest should do little.
12. **Too slow to see.** "The fish on the fish dice move too slow. Hard
    to see they are moving." A crossing went from fifteen seconds to four
    and a half. Motion nobody notices is not there.
13. **Pixelated edges.** Marc: "make the neon dice less pixelated". A thin
    bright line on a dark shell at 64 texels needs soft edges: ramp with
    `smoothstep` over a texel or two, never a hard `if`.
14. **A GPU texture leaked every battle** (35f5938, 9 Nov): a 16 x 16
    `DataTexture` built in a bare `useMemo` in a Twinkle Market component.
    Hence rules 15 to 17.
15. **Shipping a News post nobody approved** (8 Nov). Not a builder's job
    at all: leave `news.ts` alone.

## 8. How big is "done"

Lines, from the dice that shipped (current files; Sugar & Snow's commits
618f06d and 080afee).

| Part | Gingerbread | Snow Globe | Sun / Moon | Notes |
| --- | --- | --- | --- | --- |
| Painter | 66 + 3 lines of sticker sheets | 73 + 22 (the corner scenes) | 79 / 73 | half of it is comment: say what it is and why each color |
| Card painter | 38 | 41 | 42 / 31 | with its constants and comment |
| Effect file | 156 | 175 | 233 / 250 | Fire 431 and Ice 346 are the big ones (marks, a frozen pond); Bauble was 282 |
| Tuning block | 15 | 19 | 17 / 19 | 3 to 6 numbers, each with a comment |
| Skin entry | 18 | 16 | with comment | 8 lines of entry, the rest is why |
| Particle kinds | 2 kinds, about 12 lines | 1 kind, 6 lines | 2 / 2 | none if you reuse |
| Tests | about 120 a die (`sugarSnow.test.ts` is 437 for two dice and two boards) | | `season2.test.ts` 224 | the template is 180 |
| Blurb, reward line, registrations | about 14 lines over 9 shared files | | | section 3B |
| Moving shell, if any | | | | `circuitPulse.ts` 263 + test 124; `neonGlow.ts` 250 + test 291; the template 95 |

So a particle die is about 450 to 600 new lines, of which under 20 are in
shared files; a die with a moving shell about 800 to 1,000. If yours is
far under, it is probably thin in the painter (no painted light, one
motif) or in the tests. If the effect file is far over 250, you are
probably building something the plan did not ask for.

Done means: section 5 (a) clean; your test file green; the long test
command green but for the two wiring tests; the six pictures made,
looked at against section 6, and their paths reported; no file in 2.5
touched.

## 9. Gaps and decisions that are not yours

- **Sounds.** The plan lists the Bamboo "tok" and a circus drum-roll under
  "What to decide before building". They would be the first sounds made
  for one die, an effect file may not import audio (rule 12), and every
  sound counts against a 6.8 MB budget (`tests/downloadSize.test.ts`).
  Build the die silent and say so.
- **The season calendar.** Five seasons are planned for four free months
  before Sun & Moon in June. Which month each takes is David's call and
  the wiring step's work (3D).
- **View-dependent shine** (Dragon's "shift between emerald and teal as
  the die turns", Knight's "catches the light in flashes"). The dice are
  unlit `MeshBasicMaterial`s with no normals in the shader, and no shipped
  die changes with the viewing angle. The proven route is a shell shader
  on the board clock (it only runs while the board draws, so it moves as
  the die tumbles) plus a one-shot sweep on landing. A true view-angle
  effect is new ground: say so if you try it, and picture it at several
  `T`.
- **The Metro bundle.** `npx expo export --platform ios --output-dir /tmp/export-test`
  was not run for this playbook (it was off limits while it was written).
  The own-file painter was proven in node and in the browser bundle and
  has no import cycle, so there is no reason for Metro to differ, but
  AGENTS.md is right that module loading is only proven in a real bundle:
  the wiring step must run the bundle check once a die is registered.
  `react-dom` and `react-native-web` are in `node_modules` for the
  picture tools; they must come out before any `eas update`
  (`tools/arena-preview/README.md`).
- **A phone.** Nothing here runs on one. Frame rate and the look on a real
  screen are checked when the build reaches TestFlight.
