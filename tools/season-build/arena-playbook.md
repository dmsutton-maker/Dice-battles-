# Building one season-pass battlefield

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

For somebody who has never opened this repo. It covers ONE battlefield (an
"arena" with `pass: true`): floor, walls, corner pieces, jail, retreat,
props, lighting, a "life" file, two hazards, the shop picture, the blurb and
its tests, to the standard of Gingerbread Village, Twinkle Market, Sun
Temple, Moon Garden and Dino Valley.

Everything here was checked against the code on 11 Dec 2026 (v1.190.0). Every
command in section 4 was run on that code and its output is quoted.

- Repo: `/home/user/Dice-battles-`
- The plan for each unbuilt battlefield (ids, colours, props, life, hazards,
  messages, blurbs): `docs/seasons-3-to-8.md`. Build to it. Where this
  playbook says the plan cannot be met as written (section 7), say so in
  your hand-off rather than quietly dropping it.
- The best worked example: commit `618f06d` (two battlefields in one
  commit). `git show 618f06d -- src/arena/marketLife.tsx` and so on.
- Helper scripts written for this playbook (none are in the repo):
  `SCRATCH=/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/seasons`

---

## 1. What a battlefield is, in five minutes

**Every battlefield is the same tray.** The physics (walls, floor, the bump,
the hole) is identical on all 25. A battlefield is looks only. If your work
could change how dice bounce, it is wrong, and a test says so.

**The camera decides everything.** It looks almost straight down from
`(0, 19.5, 5.8)` with a 17 degree tilt (`src/demo/cameraFit.ts`). So what a
player sees of your board is its TOP: silhouettes from above, the floor,
and a thin margin round the tray. Measured through the real camera:

| Where | World coordinates |
| --- | --- |
| Playable floor | x −2.3 to 2.3, z −4.6 to 4.6 (y is up, +z is toward the player) |
| Wall outer faces | x ±2.8, z ±5.1. Wall top is y 1.4. Wall top centre line x ±2.55, z ±4.85 |
| Jail pen | behind the far wall, z −5.1 to −6.7, floor at y 1.15, prisoners at z −5.9, x −1.8 to 1.8 |
| Retreat | pads at z 6.4 (x ±0.95, ±1.85, ±2.75); posts at (±3.3, 5.35); pool at (−3.3, 7.9) radius 1.1; crates at (3.3, 7.9) and (0, 8.0) |
| Side strips | between the wall (2.8) and the edge of an iPhone 15's frame: the ground is visible to x ±3.66 at z 5.55, ±3.98 at z 0, ±4.27 at z −5.1, ±4.49 at z −9. A head 0.7 high is cut off 0.13 sooner. An iPhone SE shows about 0.8 more each side. |
| Far band | the ground behind the jail, z −6.7 to about −10.4. Measured from the middle of the screen to its top edge, z −8.7 is already 84% of the way, z −9 is 86%, z −9.4 is 90% and z −10.4 is the edge. A point 1.4 high at z −9 is at 96%; a point 2.5 high there is off the top. In a battle the title and score band sits over the last stretch (the jail tests keep everything below 86%). |

Consequences, each of which has gone wrong here before:

- There is **no "distance"**. "A tall lighthouse at the far end" cannot be a
  tall thing far away: behind the board is directly ABOVE the board on
  screen, and tall things there are cropped by the top edge. Big landmarks
  are drawn small, or flat on the ground in the far band (the Twinkle
  Market's skating pond), or as the corner pieces on the wall.
- Anything on the near corners must be low and small. A dome there reads as
  an umbrella over the player's pads.
- The floor is the largest thing on screen. It has to carry the place.

**What is data and what is code.** `src/arena/ThemedArena.tsx` is one
renderer for all 21 themed boards. It reads a theme (colours, prop list,
hazard names, lighting) from `src/arena/themeData.ts` and switches on the
theme's `structure` (what the walls are built of, one per board) to pick the
bespoke pieces:

| Piece | Chosen by | Lives in |
| --- | --- | --- |
| Colours, prop positions, hazard words, lighting, name | theme id | `themeData.ts` (data) |
| Floor and ground picture | `structure` | a painter function in `groundTexture.ts` |
| Wall crest and far corner pieces | `structure` | `storeBoards.tsx` (`StoreCrest`, `StoreCorner`) |
| Retreat shelter (the thing on the two posts) | `structure` | `RetreatShelter` in `ThemedArena.tsx` |
| Props standing round the tray | `PropKind` | `Prop` in `ThemedArena.tsx` |
| Things that move | `structure` | your own `<name>Life.tsx`, mounted by `BoardScenery` in `boardKits.tsx` |
| Jail | **arena id** (not structure) | a design in `jails.tsx`, named in `jailKinds.ts` |
| Bump and pit | `MoundKind`, `PitKind` named in the theme's `look` | builders in `hazardShapes.ts` |
| Shop / inventory picture | arena id | `assets/arenas/<id>.png`, drawn by `make-themed-art.py`, wired in `arenaArt.ts` |
| Blurb | arena id | `src/game/itemBlurbs.ts` |

You never touch a screen, the physics, `menuScenes.ts`, split screen or the
inventory: they read the registry. `menuScenes.ts` places the home-screen
dice on the tray, and the tray is the same on every board, so there is
nothing to register; you only LOOK at the result (section 4, `menu=pair`).
Split screen draws the whole board twice, which is one more reason for the
cost rules in section 3.

---

## 2. Before you write anything: choose ten names

All of these must be new. Check with `grep -rn "'<name>'" src tests`.

| Name | Example (Twinkle Market) | Must be unique among |
| --- | --- | --- |
| arena id | `twinklemarket` (from the plan) | `ThemedArenaId`. Lower case, no separators. Must NOT equal a field name of `ArenaTheme` (`structure meadow hill mountain cloud floor wall tower jail retreat sky props look lighting`): the picture generator finds your theme by searching for `\n  <id>: {` and a field name would match the type first. |
| display name / short | `Twinkle Market` / `Market` | plan |
| structure | `stringLights` | `ArenaStructure`. A test fails if two boards share one. Name it after what the wall is built of. |
| jail kind | `marketStall` | `JailKind`. No two boards share a jail. |
| mound kind | `parcelPile` | `MoundKind`. No two boards share one. **Seaside Fair's "sandcastle" clashes with the beach's existing `sandcastle` kind: use a new kind name and a different drawing.** |
| pit kind | `skatingPond` | `PitKind`, same rule |
| new prop kinds | `stall`, `parcels`, `yuleTree` | `PropKind`. Reuse existing kinds where the plan says "already a prop" (`lantern`, `stoneLantern`, `balloon`, `hayBale`, `banner`, `pine`, `rock`, `flowers`, `bush`, `pebbles`, `crate` ...). |
| life file / component | `marketLife.tsx` / `MarketLife` | plan gives the file name |
| own board file | `src/arena/<id>Board.tsx` | new, see step 6 |
| own test file | `tests/<id>.test.ts` | new |

Words a player reads (the display name, blurb, `words.pit`, `words.mound`,
`words.sink`) come from the plan. Check them against section 3.9 before
typing them in.

---

## 3. The checklist

**SHARED** means other builders add to the same file. **OWN** means the file
is yours alone. Rules for a shared file, because two builders will be in it
at once:

- Re-read the file immediately before each edit. Make one small edit per
  registration, anchored on the text quoted below. Never rewrite, reformat
  or reorder a shared file, and never overwrite it whole.
- Add at the END of a list or record, or above a line that says
  `New members go ABOVE this comment`. Those comments were put there for
  exactly this.
- Keep everything bespoke in your OWN files and leave one import or one
  `case` line in the shared file wherever the table below says that is
  possible.
- If you share a checkout with other builders: `npx tsc --noEmit`, the
  preview bundle and the test files see their half-finished work too. An
  error that names somebody else's id or file is theirs; wait and re-run,
  do not fix it.

**Do the whole list once as a skeleton** (every registration plus the
smallest body that compiles: a painter that mixes its two colours, a jail
that is only its platform, a mound that is only the dome, an empty life
component), get `tsc` green and a picture of a bare tray under your id, and
THEN deepen one piece at a time, looking at a picture after each. A union
member with no entry in its record breaks `tsc` for everybody in the
checkout, so the skeleton pass should take minutes, not hours.

TypeScript does half the checking for you: `PAINTERS`, `DESIGNS`, `MOUNDS`,
`PITS`, `ARENA_JAILS`, `ARENA_ART`, `ARENA_BLURBS`, `ARENA_THEMES` and
`THEMED_ARENA_META` are all `Record<...>` over the unions, so after steps
1 to 3 `tsc` lists every one you have not filled. Five things it does NOT
catch are marked **SILENT** below.

### Step 1. `src/arena/themeData.ts` (SHARED, data, about 55 lines)

The theme must stay in this file, inline: three tests and the picture
generator parse this file's TEXT (`structure:` lines, the `\n  <id>: {`
block, the `<id>: { name:` line).

1a. `ArenaStructure`: add one line above the marker that follows
`| 'stringLights' // twinkle market: ...`:

```ts
  | 'stringLights' // twinkle market: low snowy stone strung with warm bulbs between posts
  | 'yourStructure' // your board: what the wall is built of           <-- add
  // New members go ABOVE this comment, one per line, so six seasons can
```

1b. `ThemedArenaId`: add `| 'yourid'` on its own line above the marker
after `| 'gingerbread' | 'twinklemarket'`.

1c. `PropKind`, only if you add props: one line with your kinds, above the
marker after `| 'stoneLantern'  // a stone garden lantern, its window lit`.

1d. `ARENA_THEMES`: add your entry after the Twinkle Market's, i.e. after

```ts
    lighting: night('#4a5a90', '#202640', '#ffe6c0'),
  },
```

and before the `};` that precedes `* Registry metadata for each themed arena`.
The whole of the Twinkle Market's entry, as the model:

```ts
  twinklemarket: {
    /* a comment saying what the place is and who asked for it */
    structure: 'stringLights',
    meadow: '#aeb8cc', hill: '#95a0b8', mountain: '#6e7a96', cloud: null,
    floor: { a: '#a66e54', b: '#8a4e3e' },
    wall: { color: '#3f4656', cap: '#9aa3b8' },
    tower: { body: '#7a5a3c', roof: '#d9c9a8' },
    jail: { platform: '#5a6274', bars: '#6b4a30' },
    retreat: { padA: '#d9dee8', padB: '#bfc7d6', post: '#4a3a2e', canopy: '#ffe2a8', pool: '#6a8fb8' },
    sky: { sun: null, stars: true, body: null },
    props: [
      { kind: 'stall', x: -3.05, z: -4.6, scale: 0.7, color: '#b84a5c' },
      { kind: 'stall', x: -3.05, z: -2.1, scale: 0.75, color: '#3a8a8f' },
      { kind: 'parcels', x: -3.05, z: 0.4, scale: 0.9 },
      { kind: 'lantern', x: -3.05, z: 2.8, scale: 0.9, color: '#ffe2a8' },
      { kind: 'stall', x: 3.05, z: -4.6, scale: 0.72, color: '#b84a5c' },
      { kind: 'parcels', x: 3.05, z: -2.1, scale: 0.9 },
      { kind: 'stall', x: 3.05, z: 0.4, scale: 0.75, color: '#3a8a8f' },
      { kind: 'lantern', x: 3.05, z: 2.8, scale: 0.9, color: '#ffe2a8' },
      { kind: 'pine', x: -2.5, z: -8.8, scale: 0.5 },
      { kind: 'yuleTree', x: 0.1, z: -9.0, scale: 1.0 },
      { kind: 'pine', x: 2.5, z: -8.8, scale: 0.46 },
      { kind: 'parcels', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'lantern', x: 3.95, z: -9.15, scale: 0.9, color: '#ffe2a8' },
    ],
    look: look(
      { kind: 'parcelPile', color: '#e8edf5', roughness: 0.9, metalness: 0 },
      { kind: 'skatingPond', water: true, depths: '#1a2c4a', surface: '#5a86b8', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#e8f2ff', border: { kind: 'stone', color: '#dfe6f0' } },
      'skating pond', 'parcel pile', 'Whoosh! A die slid into the skating pond!',
    ),
    lighting: night('#4a5a90', '#202640', '#ffe6c0'),
  },
```

What each field does:

- `structure:` must be written exactly as `    structure: 'x',` (four
  spaces, one line): a test counts those lines.
- `meadow`, `hill`, `mountain` are the three colours the GROUND painter
  gets (a, b, accent). `floor.a`, `floor.b` and `wall.cap` are the three the
  TRAY painter gets. `mountain: null` makes the ground's accent `wall.cap`.
  `meadow` and `hill` are also what the shop picture's ground is filled
  with, and a test looks for those exact colours in the PNG.
- `wall.color` is the plain box wall; `tower.body` / `tower.roof` are handed
  to your corner piece; `jail.platform` / `jail.bars` to your jail design;
  `retreat.*` paints the pads, posts, shelter and pool.
- `sky` is not drawn in 3D (the camera cannot see it). Fill it in honestly;
  it documents the place.
- `props`: 13 is the usual number. The positions above are the safe
  template: four against each long wall at x ±3.05 (z −4.6, −2.1, 0.4,
  2.8), three in the far band (z −8.8 to −9.0), one in each far corner
  (±3.95, −9.15). Section 4.2 lists the tests on them.
- `look(mound, pit, pitWord, moundWord, sinkMessage)`. `water: true` only
  for a real-water pit (step 8).
- `lighting`: `DAY` (null, the shared midday rig), `night(skyTint,
  groundTint, keyColour)`, or a literal `{ hemisphere, key, fill }` as the
  Sun Temple and Gingerbread Village have. A night board is lit by COLOUR,
  not by darkness: keep hemisphere about 0.95 and key 2.2 or more.

1e. `THEMED_ARENA_META`: add after
`twinklemarket: { name: 'Twinkle Market', short: 'Market', skyColor: '#1a2448', pass: true },`

```ts
  // Season N of the pass, <Season name> (built <date>): won on the pass only.
  yourid: { name: 'Your Board', short: 'Short', skyColor: '#rrggbb', pass: true },
```

`pass: true` and nothing else (no `tier`, no `price`, no `paid`).
`skyColor` is the plan's sky colour: it is the letterbox behind the canvas
and the sky of the shop picture.

That is the whole registration. `src/arena/arenas.tsx` builds the `ARENAS`
registry and the `ArenaId` type from these two records
(`themedEntries()`), and `src/game/loadout.ts` derives `PASS_ARENAS` and the
inventory order from the meta, so you edit neither.

### Step 2. `src/arena/obstacleLooks.ts` (SHARED, two lines)

Add your kinds above each marker, after
`| 'sugarDrift' | 'parcelPile'` and after `| 'cocoaPond' | 'skatingPond'`:

```ts
  // <Season> (<date>): <one phrase each>.
  | 'yourMound'
```

### Step 3. `src/arena/jailKinds.ts` (SHARED, two lines)

`JailKind`: above the marker after
`| 'marketStall'   // twinkle market: a stall with a striped awning, wooden bars, a lantern swinging`.
`ARENA_JAILS`: after `twinklemarket: 'marketStall',`:

```ts
  yourid: 'yourJail',
```

### Step 4. `src/arena/groundTexture.ts` (SHARED, about 90 lines plus 2)

The helpers a painter needs (`mix`, `shade`, `lift`, `smoothstep`, `hash`,
`noise`, `fbm`, `gridEdge`, `voronoi`, `roundRect`, `SIDE`, `glowAt`,
`TRAY_W`, `TRAY_H`, `RIM`, `SIZE`) are private to this file, so the painter
has to live in it. Keep it one self-contained function.

4a. Write `function yourPainter(x, y, p, tray): Rgb` immediately above
`const PAINTERS: Record<ArenaStructure, SurfacePainter> = {`. Model:
`marketBrick` (lines 1100 to 1171) or `icedBiscuit` (1002 to 1089).

```ts
function marketBrick(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // the ground outside: quieter than the board, must tile every 128 units
    ...
    return c;
  }
  // the tray floor: one picture 112 x 204 units, never repeated
  ...
  SIDE.h = h;          // height 0..1 for the bump map (0.5 is flat)
  glowAt(lamp * 0.2, [255, 200, 120]);   // only if the floor glows
  return c;
}
```

What you need to know:

- Units: 20 painter units are one world unit. The tray picture is
  `TRAY_W` 112 by `TRAY_H` 204 and includes the 10 units (`RIM`) under each
  wall, so the playable board is x 10 to 102, y 10 to 194. **y = 0 is the
  NEAR wall** (the player's end) and y grows toward the jail.
  `roundRect(x - TRAY_W / 2, y - TRAY_H / 2, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, r)`
  is the signed distance to the board's edge (negative inside).
- The ground (`tray === false`) is a 128-unit square that TILES. Use
  `fbm(x * k, y * k, SIZE)` and `noise(.., period)` so it wraps, and prefer
  feature cells that divide 128 (16, 32, 64).
- The painter is called at three resolutions (a quarter, one, two texels
  per unit) with FRACTIONAL x and y. It must be a pure function of
  (x, y): no `Math.random`, nothing remembered between calls. A test
  paints every floor in rows and in one go and compares the bytes.
- Use BOTH `p.a` and `p.b` for real (a test swaps `b` for magenta and
  expects more than 5% of the picture to change), and paint at least 8
  distinct tone steps (a flat wash fails).
- The key light comes from +x and from −y in painter space (`LX`, `LY`,
  `LIGHT_X`, `LIGHT_Y`). Light the side of a ridge that faces it, or every
  bump reads as a dent.
- Gentle: ivory dice with colour stickers and six bright prisoners have to
  read on this. Relief by VALUE in a narrow band, no saturated colour near
  a face colour, nothing as busy at die size as the dice themselves.
- Speed: under 260 ms for the tray on the test machine; the slowest shipped
  is 153 ms. `floor-fingerprint.ts` (section 5) prints yours.

4b. Register it: first lines inside `PAINTERS`, after `stringLights: marketBrick,`:

```ts
  // <Season> (<date>).
  yourStructure: yourPainter,
```

4c. **SILENT** `EXTRAS`: without this line your `SIDE.h` and `glowAt` are
thrown away and the floor is flat. Add after
`stringLights: { bump: true, glow: true },`:

```ts
  yourStructure: { bump: true, glow: false },
```

`glow: true` only if the floor really emits light (lava, lamplight,
moonflowers); it costs a second map.

(`BOARD_KITS` in `boardKits.tsx`, which gives the eight trophy-ladder boards
a far haze, a stronger relief and a breathing glow, has no entry for any
pass board. Leave it alone: your relief is drawn at scale 1.)

### Step 5. `tests/arenaShape.test.ts` (SHARED, one line)

The `FINGERPRINT` table pins every floor's pixels. With your structure
missing, the test "nothing has quietly repainted a floor" throws a
TypeError for everyone. After the floor has been LOOKED AT in a render, get
the two numbers (section 5, command C) and add after
`stringLights: [1437153515, 1271768654], // brick, 9 Nov 2026`:

```ts
      // <Board>, pinned <date> after it was looked at in the arena preview: <what the floor is>.
      yourStructure: [floorNumber, groundNumber],
```

Any later change to the painter, or to `floor.a/b`, `wall.cap`, `meadow`,
`hill`, `mountain`, changes the numbers: re-run and re-pin on purpose.

### Step 6. Your own board file: props, shelter (OWN), and the wall

Create `src/arena/<id>Board.tsx` and put your prop components and your
retreat shelter in it. The precedent is `sceneryProps.tsx` (props imported
by `ThemedArena.tsx`) and `IceShelter` / `SkyShelter` (shelters imported
from `boardKits.tsx`).

```tsx
import React from 'react';
import type { ArenaTheme } from './themeData';

/** The Twinkle Market's stall: a wooden counter under a striped awning ... */
export function Stall({ color = '#3a8a8f' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.62, 0]}>
        <boxGeometry args={[1.1, 0.08, 0.9]} />
        <meshStandardMaterial color="#7a5a3c" roughness={0.85} />
      </mesh>
      ...
    </group>
  );
}

export function MarketShelter({ theme }: { theme: ArenaTheme }) { ... }
```

A prop is drawn at the origin, standing on y 0, about 1 unit across before
the placement's `scale`. Lit things (windows, lamps, bulbs) use
`meshBasicMaterial` so they shine under a night rig. Nothing in this file
may be wider than 2.8 (twice the wall height) in any `args`: the test only
scans `ThemedArena.tsx` and `boardKits.tsx` for that, so in your own file
it is on you ("what is this giant blob", section 6).

Then four small edits in `src/arena/ThemedArena.tsx` (SHARED):

6a. Import, after `import { Campfire, Crate, Duel, Signpost } from './sceneryProps';`:

```ts
import { MarketShelter, Parcels, Stall, YuleTree } from './twinklemarketBoard';
```

6b. One `case` per new prop kind in `function Prop`, after
`case 'yuleTree': return <YuleTree />;`. The string `case '<kind>':` must
appear in `ThemedArena.tsx` or the prop is **SILENT**ly not drawn (a test
looks for it).

```ts
      case 'stall': return <Stall color={p.color} />;
```

6c. Retreat shelter: in `function RetreatShelter`, add your case
immediately above the line `    case 'blocks':` that is followed by
`    default:` and `// A pinwheel, four coloured vanes.`:

```ts
    case 'stringLights':
      return <MarketShelter theme={theme} />;
```

The shelter is drawn on each of the two posts at (±3.3, 5.35), the post top
being y 1.4. These are the two things nearest the camera: keep them flat
and under about 0.9 across ("a sun seen from above, not a parasol").

6d. Crest and corners: add `case 'yourStructure':` labels in BOTH
`function ThemedCrest` (after `case 'stringLights':`, before the `default:`
that returns `<StoreCrest theme={theme} />`) and `function ThemedCorners`
(same, before `<StoreCorner theme={theme} />`). A test checks both strings
exist there.

**The wall itself.** Today its helpers (`RUNS`, `spots`, `Inst`,
`Instanced`, `lying`, `Berm`, `painted`, `glowTexture`, `h1`, `useLive`) are
private to `src/arena/storeBoards.tsx`, so, like every board before you:

6e. `src/arena/storeBoards.tsx` (SHARED, about 150 lines plus 2): write
`function YourWall()` and `function YourCorner({ theme })` immediately above
`/* ── what ThemedArena asks for ──`, then one line in each switch:

```ts
    // in StoreCrest, after:  case 'stringLights': return <LightsWall />;
    case 'yourStructure': return <YourWall />;
    // in StoreCorner, after: case 'stringLights': return <MarketCorner theme={theme} />;
    case 'yourStructure': return <YourCorner theme={theme} />;
```

**SILENT**: forget the `StoreCrest` line and the board draws a bare box
wall with no error anywhere. The audit (section 5, command E) catches it.

(If whoever coordinates the build first adds `export` to those ten helpers
in `storeBoards.tsx`, a purely mechanical change, put the wall and corner in
your own `<id>Board.tsx` instead and return them straight from the two
`case`s in `ThemedArena.tsx`, as the eight `boardKits.tsx` boards do. Ask;
do not make that change yourself while others are editing the file.)

How a wall is built (model: `LightsWall`, `BiscuitWall`):

```tsx
function BiscuitWall() {
  const { slabs, drops } = useMemo(() => {
    const slabs: Inst[] = [];
    const drops: Inst[] = [];
    for (const run of RUNS) {                         // the four walls
      for (const s of spots(run, 0.42, 0.02)) {       // evenly spaced along each
        slabs.push({ p: [s.x, wallHeight + 0.07, s.z], r: [0, run.yaw, 0], s: [0.4, 0.14, 0.46],
                     c: GINGER[Math.floor(h1(s.seed) * GINGER.length)] });
      }
      ...
    }
    return { slabs, drops };
  }, []);
  return (
    <group>
      <Instanced items={slabs}>                       {/* ONE draw call */}
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </Instanced>
      <Berm color="#fff8f0" radius={0.17} squash={0.45} roughness={0.55} />
      ...
    </group>
  );
}
```

- Every repeated piece is an instanced mesh built once in a `useMemo`.
- The crest goes round ALL FOUR walls, the two long ones alike. Loop over
  `RUNS`; never hand-place one wall.
- Pieces stand on or outside the wall. Anything facing the board stands
  proud of the inner face by a centimetre, not a die's width.
- The corner piece is drawn at the two FAR corners only (the near pair is a
  plain capped post, by David's rule), inside
  `<group position={[0, wallHeight, 0]}>`, about 0.7 to 0.9 across and up
  to about 1.3 tall.
- A texture: `painted('key', w, h, (x, y) => [r, g, b, a])` (cached for the
  app's life). Never `new THREE.DataTexture` in a bare `useMemo`.
- Optional: something flat round the whole board (sea, a pond) goes in
  `StoreBackdrop` (`CoveBackdrop` is the model: a `WaterSurface` at
  y −0.1). Flat only. Nothing that rises behind the jail.

### Step 7. `src/arena/jails.tsx` (SHARED, about 55 lines)

Add your design as the last entry of `DESIGNS`, i.e. immediately before the
`};` that precedes `/* ── the component ──`. Model: `marketStall` or
`biscuitPen` (lines 1376 to 1481).

```ts
  marketStall: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },   // p.platform / p.bars are the theme's jail colours
      wood: { color: p.bars, rough: 0.85 },
      paper: { color: '#ffe2a8', unlit: true },
      ...
    }),
    build(k) {
      platform(k);                                    // always first
      k.box('wood', [4.75, 0.08, 0.5], [0, 0.55, -0.7]);
      for (const s of [-1, 1]) k.cyl('wood', 0.06, 0.07, 1.3, 8, [s * 2.3, 0.65, -0.84]);
      k.in('lantern', [0, 1.06, 0.3]);                // a part that moves: its own layer and pivot
      k.cyl('paper', 0.09, 0.09, 0.2, 10, [0, -0.21, 0]);
      k.in('base');
    },
    tick(t, live) {                                   // optional idle life; allocate nothing
      const l = live.layers.lantern;
      if (l) l.rotation.z = 0.08 * Math.sin(t * 1.3);
    },
  },
```

Pen-local coordinates: the origin is the pen floor under the middle of the
prisoner row; y 0 is their feet; +z is toward the board (the tray's far
wall is at z +0.8); the back of the pen is z −0.8; the platform is 4.9 wide.
Rules, all measured vertex by vertex (section 4.4):

- Prisoners stand at x −1.8, −1.08, −0.36, 0.36, 1.08, 1.8, z 0. No vertex
  above the floor within 0.3 of any of those columns, at any height (a
  rescue lifts a figure straight up).
- Tall pieces go at the BACK (z < −0.4) and stay under about 1.4 there, lower
  the further back. The limit is the title band: measured from the middle
  of the screen to its top, the tallest shipped jail reaches 0.859 against
  a limit of 0.86. There is no headroom left to borrow.
- Bars and posts at the sides sit at x ±2.3. The front (z > 0.3) stays open
  and low.
- Everything is merged per material per layer: at most 12 draw calls
  (materials times layers) and 8,000 vertices, more than 200 vertices, and
  not the same material set and vertex count as another jail.

### Step 8. `src/arena/hazardShapes.ts` (SHARED, two blocks of about 40 lines)

8a. Mound: add as the last entry of `MOUNDS`, i.e. before the `};` that
precedes `/** A lamp that blinks, on the shared clock. */`. Model
`parcelPile` / `sugarDrift` (lines 875 to 945).

```ts
  parcelPile: (kit, look) => {
    const rand = rng(191);                                        // a fixed seed of your own
    const snow = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#b4c2d8', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.06));
    kit.mesh(snow, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);   // the dome itself
    const boxes = domeSpots(192, 7, 0.3, 0.7).map(({ p, n, rand: r }) => ({ position: p, up: n, ... }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.6 }), boxes);     // one draw call
    kit.mesh(new THREE.BoxGeometry(0.26, 0.2, 0.26), kit.std('#b84a5c'), [0, MOUND_TOP + 0.08, 0],
      { flags: { crown: true } });                                                             // on the very top
  },
```

The bump is a physics sphere, radius 1.05, buried 0.58: a dome 0.47 high
with a radius of about 0.88 where it meets the floor. Start from `domeGeometry` so the drawing
fills it. Anything not flagged `crown` is pushed down inside the sphere
automatically. A `crown` piece must be within 0.45 of the middle or more
than 0.45 above the top (a flag on a pole), where no die reaches.

8b. Pit: add as the last entry of `PITS`, before the `};` that precedes
`export function buildPit`. Model `skatingPond` / `cocoaPond` (lines 1865
to 1928). The hole is a 2.0 square; `H` is 1.0. You draw only what stands
ROUND it (`cutStone`, `lumps`, `ringSpots`, `frame`, `stripedFrame`,
`lilyPads` are the helpers). Nothing over the opening between y 0.06 and
0.3; pieces flagged `float` (lily pads, marshmallows) may lie up to 0.16.

8c. What fills the hole. Exactly one of:

- **Real water** (rock pool, plunge pool, trough, lily pool, stream, koi
  pond): add your kind to `WATER_PITS` above
  `// New water pits go ABOVE this comment, one line per season.` AND put
  `water: true` in the theme's pit. The list is what draws moving water
  in the hole; the flag is what makes the retreat pool move too. The flag
  without the list fails `water › the moat draws water as moving water`;
  the list without the flag is caught only by your own test.
- **An existing shader**: one line in `SHADER_PITS`, after the `cocoaPond`
  line, reusing a mode from `pitShader.ts` (`stars chasm skyGap crater lava
  quicksand mud chocolate whirlpool ice skylight cargo toyBox tar well`):

  ```ts
  cocoaPond: { mode: 'chocolate', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  ```
- **A new shader mode** (a pit of coins, a trap door, a rabbit hole, if no
  existing mode will do): a new entry in `PIT_MODES`, a branch in the GLSL
  and a `DEPTHS` entry in `src/arena/pitShader.ts` (SHARED; the Sun
  Temple's `well`, 23 lines in commit `51e27d3`, is the model). Try an
  existing mode with your colours first and look at it.

A pit that is none of the three has no surface and fails
`a shader pit covers exactly the hole`.

Everything is built through `kit.std`, `kit.basic`, `kit.shader`,
`kit.mesh`, `kit.scatter` so that `dispose()` frees it. A material or
geometry made outside the kit leaks and fails a test. At most 25 draw calls
for each hazard (a water pit counts 2 extra).

### Step 9. The life: `src/arena/<name>Life.tsx` (OWN, 120 to 330 lines)

Model: `marketLife.tsx` (figures on a route, a pond in the far band, an
instanced chase of lights, snow), `gingerbreadLife.tsx` (a train on the
shared `track`), `templeLife.tsx` (a procession).

```tsx
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { track } from './boardLife';
import { useSceneryTick } from './sceneryClock';

const P = new THREE.Vector3();          // module-level scratch: a tick allocates NOTHING

function Shopper({ offset }: { offset: number }) {
  const body = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {              // t is seconds
      const g = body.current;
      if (!g) return;
      const heading = track(t * 0.02 + offset, 3.3, -9.25, 5.55, 0.6, P);
      g.position.set(P.x, 0, P.z);
      g.rotation.set(0, heading, 0);
    },
    [offset],
  );
  useSceneryTick(tick);                 // the one clock; never useFrame
  useLayoutEffect(() => tick(0), [tick]);   // in place from the first frame
  return <group ref={body}>...</group>;
}
```

Mount it with two lines in `src/arena/boardKits.tsx` (SHARED). **SILENT**
if forgotten (the board is simply still):

```ts
import { MarketLife } from './marketLife';                       // yours goes after this line
...
      {theme.structure === 'stringLights' && <MarketLife />}     // yours goes after this line, inside BoardScenery's <group>
```

The rules, and why:

- **Never `useFrame`, never import `@react-three/fiber`.** Arena files are
  loaded by the node test suite and by the browser preview, where the
  native renderer cannot load. `useSceneryTick(tick)` registers the tick
  with the scene's one clock (`WaterClock`).
- **A tick allocates nothing**: no `new`, no array or object literals, no
  closures made per call. It runs every drawn frame on a phone.
- **`useLayoutEffect(() => tick(0), [tick])`** for everything a tick places,
  or it sits at the origin (a white ball in the middle of the board) until
  the first tick; and with the board at rest there may never be one.
- **Many of a thing is one instanced mesh** with `frustumCulled={false}`
  (snowflakes, sleepers, bulbs), matrices written in the tick.
- **Never `Math.random`**: use a hash of the index (`jit` in the models), so
  the board is the same every round and a render can be compared.
- **Textures through `cachedTexture('yourid:name', () => ...)`** from
  `./textureCache`, in the same function that builds them. The scene is
  remounted every round and three.js frees GPU memory only on `dispose()`:
  this exact mistake shipped on the Twinkle Market.
- **The board does not draw all the time.** `DiceDemoScreen` sets the
  canvas `frameloop` to `'always'` only while dice roll or a prisoner is
  mid-leap (`rolling`, `boardBusy`) and in an item preview; to `'demand'`
  between rolls in a battle and behind the home screen (the home screen IS
  your board since 8 Dec 2026), when `WaterClock idle` asks for a frame
  every 50 ms (20 a second); and to `'never'` behind every other tab and
  the result cards. So life must look right frozen on any frame, must not need
  60 frames a second (no strobing, no one-frame flashes), and must be slow:
  a lap of the board takes about half a minute.
- **Nothing ever crosses or hangs over the tray**, and nothing that could be
  taken for a die goes near it. Things that fly keep above the side walls
  or beyond the ends.
- **The lane.** "The strips beside the walls stay clear" means: props stand
  against the wall (x ±3.0 to ±3.1) or in the far band (z ≤ −8.7) or the
  far corners (|x| ≥ 3.9, z ≤ −9), and whatever moves uses the lane outside
  them. The lanes in use: walkers at x ±3.3 (`templeLife`), a train at
  ±3.72; across the front at z 5.55 (between the near wall at 5.1 and the
  pads at 6.4); across the back at z −7.5 (between the jail and the far
  props) or −9.25 to −9.4. `track(u, half, zFar, zNear, r, out)` from
  `boardLife.tsx` is that rounded rectangle and returns the heading.
  On an iPhone 15 a head at the near end is off screen past x ±3.5: check
  section 1's table and your own test (step 12).
- **Walkers go round the props, not through them.** If figures walk the
  x ±3.3 lane and your props stand at ±3.05 with any width, build the route
  from the theme's own prop list as `marketPath.ts` does (in your own
  `<id>Path.ts`), and test it as `tests/sugarSnow.test.ts` does.
- **Scenery gets no game state.** `ArenaProps` carries the pad colours and
  nothing else. "The crowd bobs when a die lands", "opens one eye when a die
  lands near it", "bows when a round is won" cannot be wired to the dice
  from a life file. Put them on a slow timed cycle and say so in your
  hand-off.
- Shared pieces you may reuse: `Snowfall` (`snowfall.tsx`: anything small
  drifting down, in the strips and far band only, `color` and `speed`),
  `track` and `loop` (`boardLife.tsx`), `WaterSurface` (`water.tsx`),
  `Fireflies` via `StoreBackdrop`.

### Step 10. The shop picture (PNG is OWN; the generator is SHARED)

`assets/arenas/make-themed-art.py` draws a 348 by 348 scene and saves it at
174 by 174 RGBA (3x for the 58 pt the Inventory shows it at). Sky, ground and
hills come from YOUR theme in `themeData.ts`; you draw only the landmark.

10a. In `assets/arenas/make-themed-art.py`: add `'yourid',` to `IDS` above
`# New battlefields go ABOVE this comment, one line per season.`; write
`def g_yourid(d, c):` immediately above `GLYPHS = {` (model
`g_twinklemarket`, 45 lines of `d.rectangle`, `d.polygon`, `d.ellipse`); add
`'yourid': g_yourid,` as the last entry of `GLYPHS`.

10b. Draw ONE bold landmark plus small decoration, in the board's own
colours. Judge it at 58 pixels: anything finer than about three chunky
shapes disappears. Ground starts at y 200 of 348.

10c. Do NOT run `make-themed-art.py` itself: it repaints every battlefield's
PNG and writes into the repo. Use `one-art.py` (section 5, command F), first
into a scratch folder to look, then into `assets/arenas/`.

10d. `src/arena/arenaArt.ts` (SHARED, one line), after the Twinkle Market's.
Add it only once the PNG exists, or everyone's preview bundle stops
building:

```ts
  yourid: require('../../assets/arenas/yourid.png'),
```

### Step 11. `src/game/itemBlurbs.ts` (SHARED, one line)

In `ARENA_BLURBS`, after `twinklemarket: 'A night market of lights and skaters.',`:

```ts
  yourid: 'The plan\'s blurb.',
```

### Step 12. Your tests: `tests/<id>.test.ts` (OWN) and `tests/run.ts` (SHARED, one line)

Copy `$SCRATCH/arena-test-template.ts` to `tests/<id>.test.ts` and fill in the
`WHAT` block at the top (id, structure, jail, mound, pit, words, blurb, life
file, lane points). It checks: pass-only and on no shelf; its own
structure, jail, bump and pit; the exact sink message; the blurb and its
length; the strips clear of props; the life mounted in `BoardScenery`; the
life on the shared clock with no frame loop, timers or `Math.random` of its
own; textures cached; the lane off the tray and inside both phone frames.
Add tests for anything bespoke (a route round props, a floor feature that
must line up with something).

Register it in `tests/run.ts` after `await import('./sugarSnow.test');`:

```ts
  await import('./yourid.test');
```

### Not yours: the wiring

Leave these to whoever wires the season once all four of its items exist.
Touching them per item causes conflicts and half-states:

- `src/game/seasonPass.ts` `SEASONS` (a season needs exactly two dice and two
  battlefields at levels 6, 12, 20, 30).
- `CHANGELOG.md`, `src/game/version.ts`, `src/game/news.ts` (a post needs a
  yes from David or Marc first), `STATE.md`, `docs/seasons-3-to-8.md`, the
  `changes` table, `eas update`.

Until `SEASONS` names your board, ONE test fails and is expected to:
`tests/seasonRotation.test.ts`, "every season has two new dice and two new
battlefields", with `<id> is pass-only but on no season`. Do not "fix" it by
removing `pass: true` or by adding a half season.

---

## 4. The rules, each with what checks it

`A` = automatic (test file › test name). `M` = manual: nobody checks it but
you and whoever looks at the picture.

### 4.1 Identity

| Rule | Why | Check |
| --- | --- | --- |
| `pass: true`, no `tier`, `price` or `paid` | season items are won on the pass and nowhere else | A: your own test; `seasonRotation › every season has two new dice...` |
| One `structure` per board, never `battlement` or `station` | "you just used the same like 4 different templates" (David) | A: `arenaShape › every one of the sixteen is built of something different` |
| `case '<structure>':` in `ThemedCrest`, `ThemedCorners` AND `RetreatShelter` | a structure with no branch silently becomes the toy bricks | A: `arenaShape › the renderer actually draws every structure...`, `› the retreat shelter is chosen per battlefield` |
| Every prop kind you place has `case '<kind>':` in `ThemedArena.tsx` | a typo'd kind draws nothing, with no error | A: `arenaShape › every kind of prop a theme places...` |
| A jail of its own, by arena id | the jail is the score; "never the shared black railing again" | A: `arenaShape › every board in the registry has a jail, and no two share one`, `› every jail is drawn, and no two are drawn alike` |
| A bump and a pit of its own kind | "make sure each trap matches its board name" | A: `hazards › every arena names what its bump and its pit are` |
| Nothing about the structure reaches the tray walls | or picking a board picks a difficulty | A: `arenaShape › nothing about the structure reaches the tray...`, `arena › dressing a hazard never changes the difficulty` |

### 4.2 Props (themeData)

| Rule | Check |
| --- | --- |
| Outside the tray: \|x\| > 2.8 or \|z\| > 5.1 | A: `arenaShape › no prop stands inside the tray or on a figure` |
| More than 1.3 from every jail slot (z −5.9, x −1.8 to 1.8) and retreat slot (z 6.4, x ±0.95 to ±2.75) | A: `arenaShape › the decorations do not stand where a figure stands` |
| Its foot on screen on an iPhone 15 and an iPhone SE | A: `arenaShape › every prop in every theme is on screen` |
| At least 3 with x < −2.9, 3 with x > 2.9, 2 with z < −8 | A: `arenaShape › the props are spread around the board...` |
| In a strip only against the wall (x ±3.0 to ±3.1), else far band (z ≤ −8.7) or far corner (\|x\| ≥ 3.9, z ≤ −9) | A: your own test (the life needs the lane) |
| Not in the middle of the back, behind the pen's platform (it is 1.15 high and hides what is there) | M: look at the game-camera picture |
| No solid wider than 2.8; nothing but props behind the jail; never a "horizon" | A for `ThemedArena.tsx` and `boardKits.tsx` (`arenaShape › nothing looms over the board`); M in your own files |

### 4.3 Floor

| Rule | Check |
| --- | --- |
| One picture the shape of the tray, laid once, clamped | A: `arenaShape › the floor is not cut in half` (four tests; automatic if you use the painter table) |
| At least 8 tone steps; `floor.b` really used; more than 0.1 from every other floor's colour histogram | A: `arenaShape › every battlefield has its own surface` (three tests) |
| Pixels pinned | A: `arenaShape › nothing has quietly repainted a floor` (step 5) |
| Painted in rows equals painted in one go, byte for byte; the quarter-size stand-in is the same shape | A: `arenaSpeed › every board, floor and ground, byte for byte...` |
| Painted by the menu's warm-up under the keys the board asks for | A: `warmup › a pause paints nothing, and every board opens from the cache afterwards` (automatic) |
| Under 260 ms | M for yours (the test times only the reef): `floor-fingerprint.ts` |
| Dice and all six face colours read on it; relief agrees with the light | M: `menu=pair&skin=classic`, `mode=classic&prisoners=1` pictures |

The six face colours, for reference: Red `#cc2533`, Blue `#043fe0`, Green
`#33cc6b`, Yellow `#ffe521`, Purple `#cc79fc`, Orange `#fc8403`. Nothing
tests a BOARD against them (the distance test is for dice), but the plan
picks muted colours everywhere for this reason ("brown stripes, not red, to
stay clear of the Red face"). Do not put a saturated face colour on the
floor, the pads' surroundings or anything die-sized.

### 4.4 Jail

| Rule | Check |
| --- | --- |
| No vertex above the floor within 0.3 of a prisoner's column | A: `arenaShape › no jail stands where a prisoner stands, or rises from` |
| Highest point at most 0.86 of the way from the middle of the screen to its top, on three phone shapes | A: `arenaShape › no jail climbs into the band the title sits in` |
| At most 12 draw calls, 8,000 vertices; more than 200 vertices | A: `arenaShape › a jail is a handful of draw calls`, `› every jail is drawn...` |
| Nothing in front of a figure hides it | M: `prisoners=1` picture from the game camera. The vertex test cannot see a wide roof whose corners miss the columns. |

### 4.5 Hazards

| Rule | Check |
| --- | --- |
| Nothing a die can touch sticks out of the physics sphere; `crown` pieces within 0.45 of the middle or 0.45 above the top | A: `hazards › nothing on a bump a die can touch sticks out of the sphere` |
| The drawing fills the dome (top within 0.16, foot at least 0.72 out) | A: `hazards › every bump still LOOKS like the bump` |
| Nothing over the hole between 0.06 and 0.3 high (0.16 for `float`) | A: `hazards › nothing hangs over the hole where a die falls in` |
| A non-water pit has exactly one shader surface; a water pit has none | A: `hazards › a shader pit covers exactly the hole` |
| `water: true` on the theme if and only if the kind is in `WATER_PITS` | A: `water › the moat draws water as moving water`; your own test |
| At most 25 draw calls each; everything freed; animated shaders on the shared clock | A: `hazards › they cost little and clean up after themselves` (three tests) |
| No pure primary (`#ff0000 #00ff00 #0000ff #ffff00`) in the `look` | A: `hazards › no board paints a trap in a pure primary` |
| `words.mound` and `words.pit` do not start with a vowel; the Medium hint ("A <mound> in a new spot every battle...") must not contain the pit word | A: `hazards › every arena has words...`, `arena › the words follow the picture` |
| The sink message is the plan's, word for word | A: your own test |

### 4.6 Memory and cost

| Rule | Check |
| --- | --- |
| Any `new THREE.DataTexture(` in a `.tsx` is inside a function that calls `cachedTexture(` or `.dispose(` | A: `memory › every DataTexture a component builds is cached app-wide or disposed on unmount` |
| JSX geometry and materials are freed by React; anything built by hand (`new THREE.*Geometry`, `new THREE.ShaderMaterial`) is disposed in an effect cleanup, and a shader in `LIVE` is deleted from it first (`useLive` in `storeBoards.tsx`) | A for water and scenery ticks (`memory › water surfaces leave the live set...`); M for yours |
| No frame loop, timer or random of the life's own | A: your own test |
| A tick allocates nothing | M: read it |
| Repeated pieces instanced; no per-piece meshes in the hundreds | M (jails and hazards are counted; walls and life are not) |
| The board rests between rolls and stops behind the solid tabs | A: `water › and the battery` (do not touch `DiceDemoScreen`'s `frameloop`) |

### 4.7 The shop picture

| Rule | Check |
| --- | --- |
| 174 by 174 RGBA PNG, drawn by the generator from the theme's own `meadow`, `hill` and sky | M: `one-art.py` prints the size. The automatic tests (`tutorial › the battlefield pictures`) only list the first twenty boards. |
| Mean brightness at least 0.42, at most 45% of it below a third brightness | M: `one-art.py` prints both |
| Not mistakable for another board at 58 pt | M: look at the sheet |
| About 9 to 27 KB like the others. `downloadSize.test.ts` budgets only sound; there is no picture budget, so this is judgement. | M |

### 4.8 Looking right (all manual)

- The wall crest goes round all four walls and the long walls match:
  `arena-audit.sh` (section 5, command E).
- With the colour turned off you can still tell which board it is (the
  board-redesign rule, `docs/board-redesign.md`).
- Night boards are lit, not dark.
- Nothing essential beyond z −9: it is the last sliver under the top edge,
  where the title and score band sits in a battle.

### 4.9 Words and taste

| Rule | Check |
| --- | --- |
| Blurb at most 44 characters (`BLURB_MAX`), no emoji | A: `itemBlurbs › every battlefield has one, and it is short` |
| No emoji anywhere under `src/`, comments included | A: `noEmoji › no screen has an emoji written into it` |
| American spelling and short plain sentences in everything a player reads (name, blurb, hazard words, sink message): "color", "around" not "round", no long dashes, contractions | M. Code comments in this repo are British; leave them. Example: the plan's "A biscuit village" shipped as "A gingerbread village with a sweet train." |
| Family first, ages 5 to grandparents: nothing scary, no loud bangs, nothing tied to one religion, no real animals in cages, no bats | M (the plan says where each applies) |
| No new die or arena for a cup; season items only | AGENTS.md |

---

## 5. Commands, all proven on 11 Dec 2026

Set these once. `USER_TAG` keeps your preview bundle apart from another
builder's.

```sh
SCRATCH=/tmp/claude-0/-home-user-Dice-battles-/e5070910-a4c9-5052-b188-05edc16ca70e/scratchpad/seasons
export USER_TAG=yourid
cd /home/user/Dice-battles-
```

**A. Typecheck** (17 seconds, prints nothing when clean):

```sh
npx tsc --noEmit
```

**B. Just the relevant tests** (do not run `npm test` or `tests/run.ts` while
others are building). `run-tests.ts` imports the named files from `tests/`
and calls `runAll()`:

```sh
npx tsx $SCRATCH/run-tests.ts arenaShape hazards arena water memory itemBlurbs arenaSpeed warmup noEmoji yourid
```

Proven: `arenaShape hazards sugarSnow season2 memory` gave
`98 passed, 0 failed (30.6s)`; `arena arenaSpeed water warmup itemBlurbs
noEmoji inventory currency seasonRotation seasonPass tutorial
productPreview` gave `187 passed, 0 failed (38.2s)`. Run that second list
once before you hand off; expect the one `seasonRotation` failure described
above and no other.

To try your test file before moving it into `tests/` (absolute path, and
the repo's modules on the path):

```sh
NODE_PATH=/home/user/Dice-battles-/node_modules npx tsx $SCRATCH/run-tests.ts /abs/path/to/yourid.test.ts
```

**C. The floor's fingerprint and paint time** (step 5):

```sh
npx tsx $SCRATCH/floor-fingerprint.ts twinklemarket
#      stringLights: [1437153515, 1271768654],   // twinklemarket
#      (floor paints in 130ms, ground in 15ms; ...)
```

That is the pinned value in the test today, so the script agrees with it.

**D. A picture.** `arena-shot.sh <tag> <query> <id>...` bundles the game's
real arena components for a browser into `$SCRATCH/arena-work-$USER_TAG/`
(nothing is written in the repo), draws each id at 393 by 852 through the
game's own camera, and writes
`$SCRATCH/proof/arena-<id>-<tag>.png`. About 30 seconds with the build, 15
with `BUILD=0` (only when no source changed since the last build).

```sh
# the board as the game frames it
$SCRATCH/arena-shot.sh game "" yourid
# hazards, prisoners in the jail, the six pad colours, life run to 6 seconds
$SCRATCH/arena-shot.sh full "hazards=1&prisoners=1&mode=classic&t=6" yourid
# straight down: does the crest go all the way round?
BUILD=0 $SCRATCH/arena-shot.sh top "top=1&hazards=1" yourid
# a second angle: cam=px,py,pz,tx,ty,tz,fov (position, look-at point, lens)
BUILD=0 $SCRATCH/arena-shot.sh side "hazards=1&prisoners=1&mode=classic&t=6&cam=6.5,6,9,0,0.6,-0.5,50" yourid
# close on the bump (the preview puts it at x -1.2, z 1.6) and the pit (x 1.1, z -1.2)
BUILD=0 $SCRATCH/arena-shot.sh mound "hazards=1&cam=-1.2,2.4,4.6,-1.2,0.35,1.6,50" yourid
BUILD=0 $SCRATCH/arena-shot.sh pit "hazards=1&cam=1.1,3.2,2.2,1.1,0.1,-1.2,50" yourid
# close on the jail, twice the pixels
BUILD=0 SCALE=2 $SCRATCH/arena-shot.sh jail "prisoners=1&mode=classic&cam=0,5.5,3.5,0,0.6,-6.3,60" yourid
# the home screen: its camera, two dice set out on your floor
BUILD=0 $SCRATCH/arena-shot.sh menu "menu=pair&skin=classic&hazards=1" yourid
```

Query words (all from `tools/arena-preview/entry.tsx`): `hazards=1`,
`prisoners=1`, `mode=classic|colorwar|skirmish|ultimate` (paints the pads),
`t=<seconds>` (runs every scenery tick to that moment, so take two or three
values to see where the life goes), `top=1`, `cam=...`,
`menu=pair|stack|tipped|apart|diamonds` with `skin=<die id>` and `seed=<n>`.

What the preview is NOT: no HUD, no dice (except `menu=`), no physics, and
no running clock. Water and pit shaders show their first frame; scenery
ticks run once, to `t`. Jail idle life uses the real clock.

Two things the repo's own `tools/arena-preview/shoot.js` gets wrong, which
`arena-shot.sh` fixes and you should know about if you use the repo tool:
it writes `bundle.js` inside the repo, where two builders overwrite each
other; and it takes the shot before the real floor has been painted, so a
heavy floor comes out as blurry blocks (the board opens on a quarter-size
stand-in and swaps the real floor in a moment later). `arena-shot.sh` waits
3 seconds (`SETTLE=<ms>` to change it). If your floor still looks blocky,
raise `SETTLE` before you blame the painter.

If the page throws, the script prints `PAGE THROW:` or `PAGE ERROR:` lines
and exits 1. The usual causes: a syntax error anywhere in the registry
(yours or another builder's), or an `arenaArt.ts` line whose PNG does not
exist yet (the build then fails with "Could not resolve").

**E. The wall audit** (after D, same `USER_TAG`): measures, from a top-down
render, that each wall carries decoration and matches the one opposite.

```sh
$SCRATCH/arena-audit.sh yourid
# ✓ twinklemarket left 235  right 240  near 218  far 232
# ✓ gingerbread left 147  right 158  near 131  far 130
```

A bare wall reads under 18. Long walls must match to 0.75, the ends to 0.45.
Known: the shipped Moon Garden fails the ends check (near 80, far 242)
because of its torii gate, so an ends mismatch is a reason to look at the
top-down picture, not an automatic defect. A long-wall mismatch always is.

**F. The shop picture** (step 10), one board only:

```sh
python3 $SCRATCH/one-art.py yourid $SCRATCH/proof      # look first: proof/yourid.png and proof/yourid-sheet.png (4x and 58 pt)
python3 $SCRATCH/one-art.py yourid                      # then write assets/arenas/yourid.png
```

Proven: for `twinklemarket` it printed
`174x174  brightness 0.54 (want >= 0.42)  9% in shadow (want <= 45%)` and
the file was byte-identical to the shipped `assets/arenas/twinklemarket.png`.

**Not to be run while building:** `npm test`, `npx tsx tests/run.ts`,
`npx expo export`, `eas`, `python3 assets/arenas/make-themed-art.py`, and
`npm uninstall react-dom` (the preview needs it; the coordinator removes
`react-dom`, `react-native-web` before any `eas update`, see
`tools/arena-preview/README.md`).

### The proof pictures

All in `$SCRATCH/proof/`, all looked at:

| File | Shows |
| --- | --- |
| `arena-twinklemarket-game.png` | the game camera: brick floor with snow in the joints, string lights on all four walls, stalls, the tree and pond in the far band, shoppers in the strips |
| `arena-twinklemarket-full.png` | the same with the parcel pile and skating pond on the floor, six prisoners under the stall awning, six coloured pads, life at 6 seconds |
| `arena-twinklemarket-top.png` | straight down: the crest unbroken round the tray |
| `arena-twinklemarket-side.png` | a low three-quarter view (`cam=`): the wall's height, bulbs on posts, the hazards in relief |
| `arena-twinklemarket-mound.png`, `-pit.png` | each hazard close up |
| `arena-twinklemarket-jail.png` | the jail close up at 2x, prisoners visible under the awning |
| `arena-twinklemarket-menu.png` | the home-screen camera with two Snow Globe dice on the floor |
| `arena-gingerbread-game.png`, `-full.png` | a second board, a daylight one, with a shader pit (the cocoa pond) |
| `twinklemarket.png`, `twinklemarket-sheet.png` | the shop picture from `one-art.py`, and the same at 4x beside 58 pt |

---

## 6. What went wrong before

From `CHANGELOG.md`, the test comments and the commits after `618f06d`. Each
of these shipped, or nearly did.

**Scenery nobody could see.** Two hundred props at \|x\| 7 to 10, hills,
mountains, clouds, a sun and stars, all outside the camera on every phone.
David: "every new map ... look either unfinished, off centered, or only half
done." Then a "horizon bank" sphere that filled the top third of the
screen: "what is this giant blob". Avoid: section 1's table; nothing big,
nothing behind the board; look at the game-camera picture, not a nice
angle.

**Everything the same building.** "You just used the same like 4 different
templates for the arenas now, make them all unique"; "not every arena needs
to have the same castle toppers on the bottom corners"; "don't just make
different color castles". Avoid: your own wall silhouette, corner piece,
shelter, jail, bump and pit, all recognisable from above with the colour
off.

**Walls decorated on half their length.** Marc: "you didn't put the orange
rocks around the entire wall, just on half of it." Pieces were also buried
under a slab, laid crossways, or the colour of the wall behind them. Avoid:
loop over `RUNS`, then run the audit and look at `top=1`.

**Umbrellas.** David: "get rid of the umbrellas at the bottom of the arenas
where it's unnecessary." Avoid: flat, small retreat shelters; the near
corners are posts and stay posts.

**Too dark.** David: "a lot of these new maps are way too dark and you can't
really tell what it is." Avoid: night is a colour of light, not a lack of
it; use `night(...)` or brighter; lit windows and lamps in
`meshBasicMaterial`; a floor glow map.

**A blurry or cut floor.** Marc: "the floor is too blurry"; "you can see the
line in the middle where it's cut". Both are fixed in the machinery; you
only reintroduce them by bypassing `createTraySurface`.

**Life that looks wrong.**
- "The people in twinkle market walk through the surrounding objects so
  make them go around them" (David, the day it shipped). Fixed with
  `marketPath.ts`, and the two props nearest the camera had to become thin
  lantern posts because a detour round a stall left an iPhone 15's frame.
- The Sun Temple's priests were cut in half at the right-hand edge on the
  first render: the lane was too wide for the near end.
- "I still think the shark looks terrible and it looks like it's floating
  upside down and I don't see any shark teeth." Flat discs seen from above
  read as nothing. Creatures need a silhouette from ABOVE, eyes on top, and
  the bright things on top (hats, headdresses, a sun disc).
- Dino Valley's dinosaurs were rebuilt "so a child knows each one at a
  glance"; the Sun Temple's two ibises became one phoenix. If a five-year-old
  cannot name it from the game camera, it is not done.
- A sword fight placed behind the jail platform "was rendering for nobody".
- "Take away the fighting people" (Volcano Rim). Do not add duels to a new
  board.

**"Less AI, more 3D."** David, December 2026: "Make the chest look more 3d
and less AI"; "I don't want anything to look like it was made by AI". The
first chest was "a brown box, two yellow stripes and a question mark, which
is what every generated 'mystery box' looks like". For a board that means:
solid pieces with real construction (planks with joints, slabs with caps,
posts that hold something up, things that sag, lean and overlap), small
irregularities from a seeded hash rather than perfect rows, materials that
differ in roughness, and one or two specific, observed details (a pair of
skates left on the bank, a candy cane leaning on the kerb) instead of a
scatter of generic shapes. No gradients-and-sparkles shorthand.

**Things David did not recognise.** "Completely delete the bauble dice
because i have no idea what that even is." If the thing needs its name read
out to be understood, redraw it. He also picks from trials: the Market's
floor was chosen from four rendered floors ("I like the brick one"). When a
big piece could go two ways, render both and show them.

**The GPU texture leak** (commits `35f5938`, `760786e`). The Market's
string-light glow was a `DataTexture` in a bare `useMemo`; the scene
remounts every battle; one GPU texture leaked per battle. Avoid:
`cachedTexture` (section 4.6).

**A white ball in the middle of the board.** An instanced mesh whose
matrices are first written by a tick draws every copy at the origin until
then. Avoid: `useLayoutEffect(() => tick(0), [tick])`.

**A stale or wrong shop picture.** The generator once painted Sky Kingdom in
Snowy Hollow's colours (it matched the `sky:` field of the type before the
`sky` theme), and three pictures were stale after a repaint. Avoid: an id
that is not a field name; re-run `one-art.py` after any change to `meadow`,
`hill` or the sky colour.

**News the players should not see.** "Don't put back end updates that are
just for us in the news." You write no news post.

---

## 7. Where the plan and the game disagree

Read your board's section of `docs/seasons-3-to-8.md` against these, and put
what you did about each in your hand-off.

- **Tall things "at the far end"** (a tall lighthouse with a sweeping beam,
  a waterfall pouring down, a castle on the hill, a big Ferris wheel, tent
  poles going up into the dark, a dragon curled round the far end). The far
  band is two units of ground at the top edge of the screen, partly under
  the scoreboard, and anything over about 1.4 high there is cropped. Options
  that have worked: make the far CORNER pieces the landmark (they are on the
  wall and fully in frame); lay the feature flat in the far band (the
  skating pond); put it in a side strip, small. The Market's tree at
  (0.1, −9.0) is 3.3 tall and its top is off screen; that was accepted, but
  do not rely on a cropped piece to carry the board.
- **Life that reacts to the dice or the round** (the crowd bobbing when a
  die lands, the dragon opening an eye, the ringmaster bowing). Scenery has
  no game state. Use a slow timed cycle.
- **Light that changes** (a warm pulse as the beam passes, lanterns glowing
  brighter as the light fades, cloud shadows, spotlights). The rig is three
  fixed lights per board. Do it with moving additive glow sprites or an
  emissive that breathes, never by adding lights from a life file.
- **Lightning** must be soft and slow enough to survive 20 frames a second,
  with no sound ("without a loud bang, because some of the players are
  five").
- **Things flying or swinging "overhead"** (trapeze acrobats, kites, gulls,
  butterflies everywhere) must not pass over the tray: keep them over the
  strips and the far band, as the phoenix and pterodactyls do.
- **Seaside Fair's mound** is "the sandcastle, which is already a prop": the
  `sandcastle` mound kind belongs to Treasure Beach. New kind, new drawing.
- **New sounds** are mentioned only for dice. A battlefield adds none.

---

## 8. How big is "done"

Lines added per battlefield, from commits `618f06d` (two boards) and
`51e27d3` (two boards):

| Part | File | Lines |
| --- | --- | --- |
| Theme entry, meta, unions | `themeData.ts` | 50 to 60 |
| Floor and ground painter | `groundTexture.ts` | 80 to 100 |
| Wall crest and corner piece | `storeBoards.tsx` | 130 to 160 |
| Props (two or three new kinds) and retreat shelter | own board file | 100 to 150 (a prop is 20 to 60) |
| Jail | `jails.tsx` | 50 to 60 |
| Bump and pit | `hazardShapes.ts` | 70 to 80 (plus about 25 in `pitShader.ts` for a new mode) |
| Life | own life file | 120 to 330 (`templeLife` 122, `gardenLife` 138, `marketLife` 268 plus `marketPath` 151, `gingerbreadLife` 299, `dinoLife` 325) |
| Shop picture glyph | `make-themed-art.py` | 30 to 45, and a 9 to 27 KB PNG |
| One-line registrations | 8 files | about 15 |
| Tests | own test file | 120 to 200 |
| **Total** | | **about 800 to 1,200** |

The level-30 board of a season is the showpiece: expect the top of those
ranges, especially for the life.

**Done means all of:**

1. `npx tsc --noEmit` prints nothing.
2. Command B passes for `arenaShape hazards arena water memory itemBlurbs
   arenaSpeed warmup noEmoji <yourid>`; the long second list passes except
   the one expected `seasonRotation` failure.
3. `arena-audit.sh <yourid>` passes, or its ends mismatch is explained by a
   picture.
4. `floor-fingerprint.ts` prints the numbers you pinned and a floor time
   under 260 ms.
5. These pictures exist in `$SCRATCH/proof/` and you have looked at every
   one: `game`, `full` at two different `t`, `top`, `side`, `mound`, `pit`,
   `jail` with prisoners, `menu`, and the shop picture's sheet.
6. From the `game` picture alone, someone who has not read the plan can say
   what the place is, name the jail, the bump, the pit and at least two
   things that are moving.
7. A hand-off note: the ten names you chose; every shared file you touched
   and what you added; anything in the plan you could not build as written
   (section 7) and what you did instead; anything you would show David as a
   choice.

---

## 9. Gaps a builder should know about

- **Nothing can run the real game here.** The preview draws the real
  components in a browser with software rendering. It cannot show the HUD
  over the board, dice rolling on your floor, frame rate on a phone, or a
  Metro bundle problem. The coordinator runs the Metro bundle check and the
  full suite once at the end.
- **No test measures a whole board's draw calls or frame time.** Jails and
  hazards are counted; walls, props and life are not. Split screen draws
  the board twice. Instance what repeats and keep the life to a few dozen
  meshes.
- **The picture tests do not cover new boards** (their id list stops at the
  first twenty). Brightness and distinctness of your shop picture are
  checked only by `one-art.py`'s printout and your eyes.
- **`audit.js` thresholds were tuned on the first sixteen boards**; treat a
  failure as "look", not "wrong", except a long-wall mismatch.
- **Shared-checkout noise.** While other builders are mid-step, `tsc`, the
  bundle, `arenaShape` (structure counts, the fingerprint table) and
  `hazards` (unique kinds) can fail on their ids. Judge your work by the
  failures that name yours.
- **`pass: true` with no season** fails `seasonRotation` until the season is
  wired, and `inventory › tester mode shows everything it unlocks...`
  assumes every season starts by June 2027; both are the wiring step's to
  settle, not yours.
