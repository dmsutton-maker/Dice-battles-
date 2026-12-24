import * as THREE from 'three';
import type { ArenaStructure } from './themeData';

/**
 * The surface each battlefield is made of — the tray floor the dice roll
 * on, and the ground around it.
 *
 * ── WHY THIS EXISTS ────────────────────────────────────────────────
 *
 * David, 26 Aug 2026, looking at three of the new arenas on his phone:
 * "every new map, not just these, look either unfinished, off centered,
 * or only half done."
 *
 * He was right, and measuring the camera said why. The board is framed
 * almost straight down (see cameraFit.ts) and the visible world is a
 * narrow box: x from -3.9 to 3.9, z from -10.5 to 7.8. The tray itself
 * fills x ±2.8, z ±5.1 of that. So what a player actually SEES is the
 * tray, the jail behind it, the retreat in front, and about one world
 * unit of ground down each side.
 *
 * Everything the sixteen themed arenas had been dressing themselves with
 * — every prop at |x| 7 to 10, every hill at |x| 12, the mountains at
 * z -19, the clouds, the sun, the stars, the moon — was outside that box
 * and had never been on screen at all. And the one thing that WAS on
 * screen, the floor, was the same eight-by-eight stone grid in every
 * arena, because the renderer passed `floor.a` to the flagstone painter
 * and ignored `floor.b` entirely. A tray of grey grid in a wash of flat
 * colour is exactly what "unfinished" looks like.
 *
 * So the surface does the work now. It is the largest thing in frame by
 * a distance, there is one painter per battlefield, and no two share.
 */

const SIZE = 128;

/**
 * Painter units per world unit.
 *
 * The painters were written against a 128-unit square standing in for
 * 6.4 world units, and every feature size in them is tuned to that.
 * Changing this number resizes every feature on every floor at once.
 */
const UNITS_PER_WORLD = SIZE / 6.4;

/**
 * Texels per painter unit on the tray floor.
 *
 * The tray is the largest thing on screen at about 54 screen pixels to
 * the world unit. The painters are written at 20 units to the world
 * unit, so at a density of one each texel was covering nearly three
 * screen pixels and the floor looked soft — Marc, 28 Aug 2026: "the
 * floor is too blurry."
 *
 * Two is 40 texels to the world unit, so a texel is about 1.35 screen
 * pixels and the softness is mostly gone. It was one until now for a
 * reason that has since expired: at the time the heaviest floor took
 * 226ms to paint and anything above one pushed it past a quarter of a
 * second, which is a stall a player sees the first time an arena opens.
 * `noise` got 6.8x faster in v1.62.2, so the same floor is 37ms and four
 * times the pixels is 147ms — still comfortably inside the ceiling.
 *
 * Not three, which measures 339ms and blows it, and not two and a half,
 * which fits here at 227ms but leaves nothing for a slower phone and
 * holds 11.7MB of texture that is deliberately never freed. Two costs
 * 7.5MB across all sixteen.
 */
const TRAY_DENSITY = 2;

type Rgb = [number, number, number];

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};

const shade = (c: Rgb, f: number): Rgb => [c[0] * f, c[1] * f, c[2] * f];

/**
 * A definitely-lighter version of a colour.
 *
 * Some effects only work in one direction — a caustic is light, a crack
 * is dark — and the accent a theme hands over is whatever suited its
 * scenery. Three surfaces came out as flat washes on the first pass
 * because their accent happened to sit within a few per cent of their
 * base: the glade's stepping stones were moss-green on moss, and the
 * reef's caustics were darker than the water they fell on.
 */
const lift = (c: Rgb, t: number): Rgb => mix(c, [255, 255, 255], t);

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic hash. Math.random is deliberately NOT used here — the
 * flagstone painter this replaces did use it, so a floor was a different
 * floor on every launch and no test could ever pin one.
 */
function hash(ix: number, iy: number): number {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Value noise that wraps at `period`, so the tile has no seam.
 *
 * Written flat, and it is worth saying why, because the obvious tidy
 * version is the slow one. This is the hottest function in the file by a
 * long way — a floor calls it millions of times — and as it stood it
 * allocated a `wrap` closure and an `h` closure on every single call,
 * then called `h` SIX times for four corners, so `h(x0, y0)` and
 * `h(x0, y0 + 1)` each hashed twice over. Twelve wraps and six hashes
 * for four distinct values.
 *
 * Now: four wraps, four hashes, no closures. Same four corners, same
 * arithmetic, same order of operations — every floor comes out
 * bit-identical, which a test checks by comparing all sixteen against
 * the pixels they had before.
 *
 * The tempting further step is to precompute the hashes into a table,
 * since `noise` only ever hashes lattice points. It does NOT work here:
 * `hash` is a fract-of-a-sine over its arguments, not a lookup, and the
 * painters pass FRACTIONAL periods (`SIZE / 3` is 42.667), so the
 * wrapped coordinates it hashes are a continuum rather than a grid. A
 * table quietly repaints five of the sixteen floors. It was tried.
 */
function noise(x: number, y: number, period: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ax = ((x0 % period) + period) % period;
  const bx = (((x0 + 1) % period) + period) % period;
  const ay = ((y0 % period) + period) % period;
  const by = (((y0 + 1) % period) + period) % period;
  const p00 = hash(ax, ay);
  const p10 = hash(bx, ay);
  const p01 = hash(ax, by);
  const p11 = hash(bx, by);
  const top = p00 + (p10 - p00) * sx;
  const bot = p01 + (p11 - p01) * sx;
  return top + (bot - top) * sy;
}

const fbm = (x: number, y: number, p: number): number =>
  noise(x / 8, y / 8, p / 8) * 0.6 + noise(x / 4, y / 4, p / 4) * 0.4;

/** Distance to the nearest edge of a `cell`-sized grid square. */
const gridEdge = (x: number, y: number, cell: number): number => {
  const ix = ((x % cell) + cell) % cell;
  const iy = ((y % cell) + cell) % cell;
  return Math.min(ix, cell - ix, iy, cell - iy);
};

/*
  What a painter can say about a texel besides its colour.

  October 2026, the board redesign (docs/board-redesign.md): a floor has
  to read by its RELIEF as well as its pattern — sled tracks pressed into
  snow, ripples standing up out of sand, lava glowing in the seams of
  basalt. Colour alone cannot do the last of those at all under a night
  rig, and only does the first two from one angle.

  So a painter may also set a height (`h`, 0 to 1, becomes a bump map the
  real lights rake across) and a glow (`g` with its colour, becomes an
  emissive map that shines whatever the lighting). Both are filled in the
  SAME pass as the colour, because a second pass would double the cost of
  the most expensive thing an arena does when it opens.

  Module-level and mutated rather than returned, on purpose: the painter
  is called a hundred thousand times per floor, and an object per call is
  a hundred thousand objects for the collector.
*/
const SIDE = { h: 0.5, g: 0, gr: 0, gg: 0, gb: 0 };

/** A glow of strength `g` in colour `c`, for this texel. */
function glowAt(g: number, c: Rgb): void {
  if (g <= SIDE.g) return;
  SIDE.g = g;
  SIDE.gr = c[0];
  SIDE.gg = c[1];
  SIDE.gb = c[2];
}

/**
 * The key light, as the painters see it.
 *
 * The rig's key sits at (4, 12, 6): off to +x, and toward the player in
 * +z. Row 0 of a painted picture is the NEAR end of the tray (the plane is
 * laid with v running away from the camera), so in painter space the
 * light arrives from +x and from -y. Baked shading that disagreed with the
 * bump map's real lighting would make every bump read as a dent.
 */
const LX = 0.55;
const LY = -0.835;

/*
  A jittered Voronoi — the cut slabs of the cavern, the fractures in the
  frozen lake — with the nine sites around the current cell remembered
  between calls.

  A picture is painted a row at a time, so consecutive texels nearly
  always share a cell, and recomputing eighteen hashes for the same nine
  sites at every texel was most of the cost of those two floors: the
  cracked ice took 282ms to paint, over the 260ms ceiling a player would
  see as a stall. The answer is identical either way — same sites, same
  order, same ties — only the hashing is skipped. `tag` names the caller,
  so two painters can never be handed each other's sites.
*/
const VORO = {
  gx: Number.NaN,
  gy: Number.NaN,
  tag: -1,
  sx: new Float64Array(9),
  sy: new Float64Array(9),
  d1: 0,
  d2: 0,
  cx: 0,
  cy: 0,
  cq: 0,
  cr: 0,
};

function voronoi(
  x: number,
  y: number,
  cell: number,
  lo: number,
  span: number,
  tag: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): void {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  if (gx !== VORO.gx || gy !== VORO.gy || tag !== VORO.tag) {
    let k = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++, k++) {
        const q = gx + ox;
        const r = gy + oy;
        VORO.sx[k] = (q + lo + hash(q + ax, r + ay) * span) * cell;
        VORO.sy[k] = (r + lo + hash(q + bx, r + by) * span) * cell;
      }
    }
    VORO.gx = gx;
    VORO.gy = gy;
    VORO.tag = tag;
  }
  let d1 = 1e9;
  let d2 = 1e9;
  let best = 0;
  for (let k = 0; k < 9; k++) {
    const dx = x - VORO.sx[k];
    const dy = y - VORO.sy[k];
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < d1) {
      d2 = d1;
      d1 = d;
      best = k;
    } else if (d < d2) {
      d2 = d;
    }
  }
  VORO.d1 = d1;
  VORO.d2 = d2;
  VORO.cx = VORO.sx[best];
  VORO.cy = VORO.sy[best];
  VORO.cq = gx + (best % 3) - 1;
  VORO.cr = gy + Math.floor(best / 3) - 1;
}

/** The three colours a surface painter is given. */
export interface SurfacePaint {
  /** The main tone. */
  a: string;
  /** The second tone — always used; the old floor threw this away. */
  b: string;
  /** A small amount of something else: moss, rust, embers, straw. */
  accent: string;
}

/**
 * `tray` says which surface is being painted: the board the dice roll on,
 * or the ground around it.
 *
 * Most painters ignore it — the same rock makes both. The Crystal Cavern
 * does not: its floor is now a bed of cut facets (Marc picked it off the
 * design canvas), and painting the ground the same way turned the entire
 * screen into crystal with no board to be seen in the middle of it.
 * Scenery has to stay quieter than the thing it surrounds.
 */
type SurfacePainter = (
  x: number,
  y: number,
  p: { a: Rgb; b: Rgb; accent: Rgb },
  tray: boolean,
) => Rgb;

/**
 * The tray picture in painter units, and the band of it under the walls.
 *
 * The floor plane runs under the walls (floorW is innerWidth plus two
 * wall thicknesses), so the PLAYABLE board is the picture less RIM all
 * round. A painter that wants its pattern to line up with the tray's
 * own edges — chocolate segments, deck planks, ploughed rows — lays it
 * over that inner rectangle. The same hard-coding the snow pond and the
 * reef already used.
 */
const TRAY_W = 112;
const TRAY_H = 204;
const RIM = 10;

/**
 * Which way the key light falls across a painted floor.
 *
 * The scene's key light sits at +x and toward the player (+z), and
 * painter y runs AWAY from the player, so in painter units the light
 * comes from +x and -y. A painted bevel or ridge lit on that side
 * agrees with the real shadows the dice cast, instead of fighting them.
 */
const LIGHT_X = 0.7071;
const LIGHT_Y = -0.7071;

/** Signed distance to a rounded rectangle, half-size hx by hy. */
function roundRect(px: number, py: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(px) - (hx - r);
  const qy = Math.abs(py) - (hy - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Candy Meadow's ground: pink frosting with sprinkles scattered on it. */
function frosting(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }): Rgb {
  let c = mix(p.a, p.b, smoothstep(0.25, 0.8, fbm(x * 0.7, y * 0.7, SIZE)));
  // Soft piped swirls in the icing, lit on one side.
  const swirl = Math.sin(fbm(x * 1.3 + 20, y * 1.3, SIZE) * 14);
  c = swirl > 0 ? mix(c, lift(c, 0.2), swirl * 0.25) : mix(c, shade(c, 0.93), -swirl * 0.25);
  const SPRINKLE: Rgb[] = [
    [255, 250, 245], [140, 224, 192], [255, 226, 120],
    [190, 160, 240], [255, 150, 140], [130, 196, 240],
  ];
  // An 8-unit lattice divides the 128-unit tile, so the sprinkles wrap.
  const cell = 8;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const h = hash(col * 3 + 1, row * 5 + 2);
  if (h > 0.6) {
    const lx = x - col * cell - cell / 2 - (hash(col + 4, row) - 0.5) * 3;
    const ly = y - row * cell - cell / 2 - (hash(col, row + 4) - 0.5) * 3;
    const a = hash(col + 7, row + 3) * Math.PI;
    const u = lx * Math.cos(a) + ly * Math.sin(a);
    const v = -lx * Math.sin(a) + ly * Math.cos(a);
    if (Math.abs(v) < 0.6 && Math.abs(u) < 1.8) {
      const s = SPRINKLE[Math.floor(hash(col + 1, row + 9) * 6) % 6];
      c = v * LIGHT_Y < 0 ? lift(s, 0.15) : shade(s, 0.88);
    }
  }
  return c;
}

/** Sunny Farm's ground: a mown meadow with daisies and buttercups. */
function meadow(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }): Rgb {
  let c = mix(p.a, p.b, smoothstep(0.3, 0.75, fbm(x * 0.6, y * 0.6, SIZE)));
  // Mower stripes, 32 units wide so four fit the tile exactly.
  const stripe = Math.sin((x * Math.PI * 2) / 32);
  c = mix(c, lift(c, 0.08), smoothstep(-0.2, 0.4, stripe) * 0.6);
  // Blades: noise at 1.5x, wrapping at 1.5x the tile.
  const blade = noise(x * 1.5, y * 1.5, SIZE * 1.5);
  c = mix(c, shade(c, 0.86), smoothstep(0.55, 0.9, blade) * 0.45);
  const cell = 16;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const h = hash(col + 21, row + 3);
  if (h > 0.62) {
    const lx = x - col * cell - cell / 2 - (hash(col + 2, row + 5) - 0.5) * 9;
    const ly = y - row * cell - cell / 2 - (hash(col + 5, row + 2) - 0.5) * 9;
    const d = Math.hypot(lx, ly);
    if (h > 0.85) {
      if (d < 0.6) c = [242, 196, 64];
      else if (d < 1.7 && Math.cos(Math.atan2(ly, lx) * 8) > -0.3) c = [250, 248, 240];
    } else if (d < 1.0) {
      c = lx - ly > 0.3 ? [252, 222, 96] : [232, 192, 56];
    }
  }
  return c;
}

/** Pirate Cove's quay: weathered boards running across, gaps between. */
function quay(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }): Rgb {
  const W = 16;
  const row = Math.floor(y / W);
  const inY = y - row * W;
  const along = x + hash(row, 3) * 64;
  const seg = Math.floor(along / 64);
  const inX = along - seg * 64;
  const grey: Rgb = [150, 144, 134];
  // `seg & 1`: the tile is two board lengths long, so a board that runs
  // off one edge carries on at the other in the same tone.
  let c = mix(mix(p.a, p.b, hash(row + 5, (seg & 1) + 1)), grey, 0.5);
  const grain = noise(x / 8, y / 2, 16);
  c = mix(c, shade(c, 0.84), smoothstep(0.5, 0.85, grain) * 0.6);
  if (inY > W - 2) c = lift(c, 0.08);
  else if (inY < 2) c = shade(c, 0.9);
  if (inY < 1.1 || inX < 0.8) return mix(c, [38, 32, 28], 0.85);
  for (const nx of [3, 61]) {
    for (const ny of [4, 12]) {
      if (Math.hypot(inX - nx, inY - ny) < 0.8) c = [70, 64, 60];
    }
  }
  return c;
}

/**
 * Rooftop City's ground: the city at night, far below the roof.
 *
 * Blocks of 32 units — four to the tile, so it wraps — with streets
 * between them, street lamps and the odd car's lights in the streets,
 * and in each block a few roofs, a park now and then, and lit skylights.
 * All of it small, because it is a long way down; the scale is what
 * puts the roof up in the air.
 */
function cityBelow(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }): Rgb {
  const BLK = 32;
  const ST = 5;
  const bx = Math.floor(x / BLK);
  const by = Math.floor(y / BLK);
  const ix = x - bx * BLK;
  const iy = y - by * BLK;
  if (ix < ST || iy < ST) {
    let c: Rgb = [30, 33, 50];
    // Street lamps along both kerbs, every eight units, and their pools.
    const along = ix < ST ? iy : ix;
    const across = ix < ST ? ix : iy;
    const lamp = Math.hypot(((along % 8) + 8) % 8 - 4, Math.min(across, ST - across) - 0.4);
    c = mix(c, [255, 190, 100], smoothstep(3.2, 0.2, lamp) * 0.62);
    if (lamp < 0.5) c = [255, 230, 170];
    /*
      Traffic, 19 Oct 2026: streaks rather than dots. Headlights run one
      way down the middle of the street and tail lights the other, each a
      short trail, which from this height is what moving traffic looks
      like and what says the city below is awake.
    */
    const lane = Math.floor(along / 6);
    const ch = hash(lane + bx * 7, by * 5 + (ix < ST ? 1 : 2));
    const inLane = ((along % 6) + 6) % 6;
    if (ch > 0.62 && inLane > 0.6 && inLane < 4.6 && Math.abs(across - (ch > 0.81 ? 1.7 : 3.3)) < 0.75) {
      const fade = ch > 0.81 ? smoothstep(0.6, 2.4, inLane) : smoothstep(4.6, 2.8, inLane);
      c = mix(c, ch > 0.81 ? [255, 118, 104] : [252, 246, 222], 0.35 + fade * 0.65);
    }
    return c;
  }
  // Inside the block: four lots, an alley between them.
  const lx = ix - ST;
  const ly = iy - ST;
  const span = BLK - ST;
  const qx = lx < span / 2 ? 0 : 1;
  const qy = ly < span / 2 ? 0 : 1;
  const ux = lx - qx * (span / 2);
  const uy = ly - qy * (span / 2);
  const lot = hash(bx * 4 + qx + 3, by * 4 + qy + 7);
  if (ux < 0.8 || uy < 0.8) return [30, 32, 44];
  const half = span / 2;
  if (lot < 0.16) {
    // A park: dark grass and round tree tops.
    let c: Rgb = [40, 66, 56];
    const tr = Math.hypot(((ux % 4) + 4) % 4 - 2, ((uy % 4) + 4) % 4 - 2);
    if (tr < 1.4 && hash(Math.floor(ux / 4) + bx, Math.floor(uy / 4) + by) > 0.4) c = [58, 92, 70];
    return c;
  }
  let c = shade(mix(p.a, p.b, lot), 0.42 + lot * 0.32);
  // The roof's own parapet, lit on the light side.
  const re = Math.min(ux - 0.8, half - ux, uy - 0.8, half - uy);
  if (re < 0.9) c = ux > half - 0.9 || uy < 1.7 ? lift(c, 0.2) : shade(c, 0.7);
  // A lit skylight, or a dark plant box, on some roofs — and on most, a
  // second: a stair-head hut with its light on, or a tank's dark disc.
  const fx = hash(bx * 9 + qx, by * 9 + qy);
  if (Math.abs(ux - half * (0.3 + fx * 0.4)) < 1.4 && Math.abs(uy - half * (0.6 - fx * 0.3)) < 1.0) {
    c = fx > 0.5 ? [255, 214, 140] : shade(c, 0.6);
  }
  const gx = hash(bx * 3 + qx + 11, by * 3 + qy + 5);
  if (gx > 0.3 && Math.hypot(ux - half * (0.72 - gx * 0.3), uy - half * (0.3 + gx * 0.35)) < 1.1) {
    c = gx > 0.65 ? [232, 196, 130] : shade(c, 0.5);
  }
  return c;
}

/** Toy Room's ground: honey floorboards running up the room. */
function floorboards(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }): Rgb {
  const W = 16;
  const col = Math.floor(x / W);
  const inX = x - col * W;
  const along = y + hash(col, 11) * 64;
  const seg = Math.floor(along / 64);
  const inY = along - seg * 64;
  let c = mix(p.a, p.b, 0.15 + hash(col + 3, (seg & 1) + 5) * 0.7);
  // Grain along the board; both scales divide the tile so it wraps.
  const grain = noise(x / 2, y / 8, 16);
  c = mix(c, shade(c, 0.86), smoothstep(0.5, 0.88, grain) * 0.55);
  c = mix(c, lift(c, 0.1), smoothstep(0.35, 0.1, grain) * 0.4);
  if (inX > W - 1.8) c = lift(c, 0.06);
  if (inX < 0.8 || inY < 0.8) return shade(c, 0.6);
  return c;
}

/**
 * Glow Glade's ground outside the wall: dusk moss, stepping stones in
 * their own contact shadows, and spores glowing in two colours. Moved
 * out of the painter unchanged when the TRAY became dark moss (18 Oct
 * 2026); the surround was already right, so its pixels are untouched.
 */
function gladeGround(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }): Rgb {
  const blob = fbm(x * 0.55, y * 0.55, SIZE);
  let c = mix(p.a, p.b, smoothstep(0.28, 0.72, blob));
  // Damp hollows, cooled toward the dusk sky rather than just darker.
  c = mix(c, [16, 46, 50], smoothstep(0.35, 0.05, blob) * 0.65);
  c = mix(c, lift(p.b, 0.35), smoothstep(0.7, 0.95, blob) * 0.55);
  // A second, finer patchwork so the green is not one flat field.
  c = mix(c, p.accent, smoothstep(0.55, 0.85, fbm(x * 1.6 + 31, y * 1.6, SIZE)) * 0.35);
  // The fibre of the moss itself, at the scale of a leaf.
  // Displaced by `blob`, which is already in hand, rather than by a
  // second fbm — that was eight more hash lookups on every texel of
  // the floor for a wobble nobody can see.
  const fibre = noise(x * 1.1, y * 1.1 + blob * 3, SIZE);
  c = mix(c, shade(c, 0.84), smoothstep(0.45, 0.85, fibre) * 0.5);
  c = mix(c, lift(c, 0.15), smoothstep(0.4, 0.08, fibre) * 0.35);

  const cell = 32;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const jx = (hash(col, row) - 0.5) * 11;
  const jy = (hash(col + 5, row + 9) - 0.5) * 11;
  const radius = hash(col + 8, row + 6) > 0.52 ? 4 + hash(col + 2, row + 3) * 3 : -99;
  const sx = (((x % cell) + cell) % cell) - cell / 2 - jx;
  const sy = (((y % cell) + cell) % cell) - cell / 2 - jy;
  /*
    Lumpy, not round. The wobble is noise on the RADIUS rather than on
    the position, so a stone keeps one outline instead of being blurred
    into the moss the way adding noise to the distance did.
  */
  const wobble = (noise(sx * 0.55 + col * 7, sy * 0.55 + row * 7, SIZE) - 0.5) * 1.5;
  const stone = Math.hypot(sx, sy) - wobble;
  /*
    Mid grey, and deliberately no lighter: the key light doubles what
    it lands on at the near end of the ground, and the first grey
    tried here — [156, 158, 148] — came back off the renderer as a
    white cloud, which is the exact "pale blob" the stones were moved
    outside the wall to stop being.
  */
  const rock: Rgb = [112, 115, 104];
  /*
    The contact shadow first: a dark ellipse pushed down and right of
    the stone, so a crescent of it stays visible past the lit body and
    the stone sits ON the moss instead of floating over it. The first
    version's shadow was concentric and half this strength, and the
    render showed exactly none of it.
  */
  const shadowD = Math.hypot(sx - 1.6, (sy - 2.6) * 0.82) - wobble;
  c = mix(c, [12, 30, 28], smoothstep(radius + 4.2, radius - 0.8, shadowD) * 0.6);
  const body = mix(rock, p.accent, 0.22);
  c = mix(c, body, smoothstep(radius + 0.9, radius - 0.4, stone) * 0.96);
  // Lit from the upper left, with grey mottle in the rock.
  const lit = -(sx + sy) / Math.max(1, radius);
  const on = smoothstep(radius + 0.4, radius - 1, stone);
  c = mix(c, lift(rock, 0.35), on * Math.max(0, lit) * 0.6);
  c = mix(c, shade(rock, 0.68), on * Math.max(0, -lit) * 0.55);
  c = mix(c, shade(rock, 0.78), on * smoothstep(0.5, 0.85, noise(x * 1.7, y * 1.7, SIZE)) * 0.65);

  /*
    The glow. Spores in two colours — cyan and yellow-green, the same
    pair the toadstool props wear — and two sizes, each drawn as three
    alpha steps of halo around a hot centre, so every one reads as a
    LIGHT rather than as a lit pixel.
  */
  const SPORE: Rgb[] = [
    [126, 240, 224],
    [214, 244, 130],
  ];
  for (let k = 0; k < 2; k++) {
    // Both lattices divide SIZE, so the tile keeps its seamless wrap.
    const gcell = k === 0 ? 32 : 16;
    const oz = k * 7 + 5;
    const gc = Math.floor((x + oz) / gcell);
    const gr = Math.floor((y + oz) / gcell);
    const h = hash(gc + k * 31, gr + k * 17);
    if (h < (k === 0 ? 0.5 : 0.6)) continue;
    const gx = (((x + oz) % gcell) + gcell) % gcell - gcell / 2
      - (hash(gc + 2, gr + 4) - 0.5) * gcell * 0.36;
    const gy = (((y + oz) % gcell) + gcell) % gcell - gcell / 2
      - (hash(gc + 6, gr + 8) - 0.5) * gcell * 0.36;
    const d = Math.hypot(gx, gy);
    const glow = SPORE[Math.floor(h * 100) % 2];
    const core = k === 0 ? 1.7 : 1;
    c = mix(c, glow, smoothstep(core * 4.6, core * 1.7, d) * 0.16);
    c = mix(c, glow, smoothstep(core * 2.6, core * 0.9, d) * 0.4);
    c = mix(c, glow, smoothstep(core * 1.4, core * 0.4, d) * 0.8);
    c = mix(c, lift(glow, 0.55), smoothstep(core * 0.7, 0.1, d) * 0.95);
  }
  return c;
}

/**
 * Coral Reef's ground outside the wall: a living reef of coral heads on
 * rippled sand under a caustic web. This was the whole coral painter
 * until 18 Oct 2026, when the tray became open sea-floor sand and the
 * coral moved up onto the walls; it is kept exactly, with `tray` pinned
 * false, so the surround is the reef it always was.
 */
function reefGround(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }): Rgb {
  const tray = false;
  const wob = fbm(x, y, SIZE);
  // Rippled sand, unmistakably PALER than the water tones — the first
  // pass painted "sand" as a second teal and the heads floated on it.
  const sand: Rgb = [216, 202, 168];
  const rip = Math.sin(y * 0.85 + x * 0.15 + wob * 5) * 0.5 + 0.5;
  // The board is SAND with water over it, not water with a hint of
  // sand. At 0.34 the tray still came out teal and six dice landed on
  // a surface the same value as themselves.
  let c = mix(mix(p.a, p.b, 0.5), sand, (tray ? 0.55 : 0.2) + rip * 0.3);
  c = mix(c, shade(p.b, 0.9), smoothstep(0.5, 0.06, rip) * 0.4);
  /*
    How likely a lattice cell is to skip its head. On the ground it is
    the old flat 0.38; on the tray it climbs toward ~0.93 away from the
    walls, so the middle of the board is open sand. 112 x 204 is the
    tray picture in painter units — floorW 5.6 by floorD 10.2 world at
    UNITS_PER_WORLD — the same hardcoding the snow pond uses.
  */
  // Both surfaces were re-tuned after the 6 Sep 2026 art pass called
  // this the worst arena of the sixteen — and it is the one that costs
  // 2400 coins. On the TRAY the base skip went 0.38 -> 0.66 and the
  // ramp starts almost at the wall, so heads are a thin fringe on the
  // rim and everything else is open sand: six dice used to land in
  // coral the same size and colour as themselves. On the GROUND the
  // skip went 0.38 -> 0.72, because at 0.38 through four lattices the
  // surround was a solid carpet of blobs that read as mould.
  const skip = tray
    ? 0.72 + smoothstep(4, 40, Math.min(x, 112 - x, y, 204 - y)) * 0.28
    : 0.8;
  // Coral heads, each its own colour. The 32-cell lattice (double the
  // rest, and the one size that wraps at 128 exactly) only grows in
  // the open ground outside the tray.
  const REEF: Rgb[] = [
    [232, 122, 92], [232, 108, 158], [240, 186, 92],
    [150, 214, 168], [186, 132, 216], [244, 158, 120],
  ];
  const lump = (wob - 0.5) * 3.2;
  // Two lattices outside instead of four, and only the two largest
  // head sizes inside the walls.
  for (let k = tray ? 2 : 0; k < (tray ? 4 : 2); k++) {
    const cell = k === 0 ? 32 : 25 - k * 4;
    const ox = k * 9;
    const row = Math.floor((y + ox) / cell);
    const col = Math.floor((x + ox * 2) / cell);
    const h = hash(col + k * 23, row + k * 11);
    if (h < skip) continue;
    const cx = (((x + ox * 2) % cell) + cell) % cell - cell / 2 + (h - 0.5) * 5;
    const cy = (((y + ox) % cell) + cell) % cell - cell / 2 + (hash(col + 3, row) - 0.5) * 5;
    const rad = (cell * 0.3) * (0.6 + h * 0.7);
    const d = Math.hypot(cx, cy) + lump;
    if (d > rad + 4.5) continue;
    if (d > rad) {
      // Contact shadow under the lower-right of the head, so it sits
      // ON the sand instead of hovering over it.
      const lr = (cx + cy) / (d || 1);
      if (lr > 0.1) c = mix(c, shade(c, 0.5), smoothstep(rad + 4.5, rad, d) * lr * 0.6);
      continue;
    }
    // The colour is its OWN hash — the first pass derived it from `h`,
    // the same number the skip threshold cuts, so every head that
    // survived a high threshold was the same salmon, and the first two
    // palette entries were never drawn at all.
    const head = REEF[Math.floor(hash(col + 19, row + k * 7) * REEF.length * 0.999)];
    // 0.55, not 0.9: coral seen THROUGH water, rather than stickers
    // laid on top of it. At full strength the surround read as static.
    c = mix(c, head, 0.55);
    // Interior structure, keyed on the head's own lattice hash: half
    // are brain corals with concentric ridges, half are knobbly
    // polyp mounds.
    if (hash(col * 7 + k, row * 5 + 1) > 0.5) {
      const ridge = Math.sin(d * 2.4 + h * 6);
      c = mix(c, shade(head, 0.68), smoothstep(0.1, 0.9, ridge) * 0.5);
      c = mix(c, lift(head, 0.3), smoothstep(-0.1, -0.9, ridge) * 0.4);
    } else {
      const pol = noise(x / 1.6 + k * 13, y / 1.6 + k * 7, SIZE / 1.6);
      c = mix(c, lift(head, 0.42), smoothstep(0.58, 0.85, pol) * 0.6);
      c = mix(c, shade(head, 0.7), smoothstep(0.42, 0.16, pol) * 0.5);
    }
    // Lit on the upper left, shaded to the lower right.
    c = mix(c, lift(head, 0.45), Math.max(0, -(cx + cy) / rad) * 0.4);
    c = mix(c, shade(head, 0.72), Math.max(0, (cx + cy) / rad) * 0.4);
  }
  /*
    The caustic web, applied over sand and coral alike. Thin connected
    filaments — the ridges where a noise field crosses its middle —
    pushed toward near-white, instead of the old broad 0.55-strength
    lift of the same teal, which was invisible under the heads (the
    trap named at `lift`). Strongest on the tray, where the open sand
    gives it somewhere to be seen.
  */
  const web =
    1 - Math.abs(noise(x / 9 + 31, y / 9 + 57, SIZE / 9) +
      (noise(x / 4.5 + 71, y / 4.5 + 13, SIZE / 4.5) - 0.5) * 0.35 - 0.5) * 2;
  // A few thin glints, not white spaghetti: the ramp narrowed and the
  // tray strength came down from 0.7 to 0.22. The web used to be laid
  // over the whole board at full strength, on top of the coral.
  return mix(c, lift(p.b, 0.85), smoothstep(0.9, 0.99, web) * (tray ? 0.22 : 0.5));
}

/**
 * One painter per battlefield, keyed by what the place is built of.
 *
 * Keyed on the structure rather than on the arena id because the two are
 * already one to one (themeData.ts) and because it keeps the pairing
 * honest: a basalt-walled arena stands on cooled lava, a ship's hull
 * stands on deck planks.
 */
/**
 * Dino Valley's floor: packed red earth with two trackways of
 * three-toed dinosaur footprints pressed into it, a big one walking up
 * the board and a little one crossing it. Each print is a heel pad and
 * three toes, sunk: the wall that faces the key light lit, the far one
 * in shade. Outside the tray, a jungle floor of leaves.
 */
function dinoPrint(lx: number, ly: number, size: number): number {
  // Toes point +y (away from the player). Returns depth 0..1.
  const heel = Math.hypot(lx / (size * 0.75), (ly + size * 0.15) / (size * 0.65));
  let d = heel < 1 ? 1 - heel : 0;
  for (const a of [-0.5, 0, 0.5]) {
    const u = lx * Math.cos(a) - ly * Math.sin(a);
    const v = lx * Math.sin(a) + ly * Math.cos(a);
    const toe = Math.hypot(u / (size * 0.28), (v - size * 1.15) / (size * 0.85));
    if (toe < 1) d = Math.max(d, 1 - toe);
  }
  return d;
}

function dinoEarth(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    let c = mix(p.a, p.b, smoothstep(0.3, 0.75, fbm(x * 0.6, y * 0.6, SIZE)));
    const cell = 10;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 13, row + 29);
    if (h > 0.45) {
      const lx = x - col * cell - cell / 2;
      const ly = y - row * cell - cell / 2;
      const a = h * Math.PI * 2;
      const u = lx * Math.cos(a) + ly * Math.sin(a);
      const v = -lx * Math.sin(a) + ly * Math.cos(a);
      if (Math.abs(v) < 1.6 - Math.abs(u) * 0.35 && Math.abs(u) < 4.2) {
        c = mix(c, h > 0.8 ? [62, 104, 40] : [96, 140, 58], 0.7);
      }
    }
    return c;
  }
  let c = mix(p.a, p.b, smoothstep(0.3, 0.8, fbm(x * 0.5, y * 0.5, SIZE)));
  const crumb = noise(x * 0.9, y * 0.9, SIZE);
  c = mix(c, shade(c, 0.9), smoothstep(0.6, 0.85, crumb) * 0.5);
  // Dried cracks.
  const crack = Math.abs(fbm(x * 0.8 + 31, y * 0.8 + 7, SIZE) - 0.5);
  c = mix(c, shade(c, 0.78), smoothstep(0.018, 0.004, crack) * 0.6);
  // The big trackway: steps up the middle, left, right, left.
  let depth = 0;
  let lit = 0;
  const STEP = 30;
  const k = Math.round((y - 22) / STEP);
  for (let j = k - 1; j <= k + 1; j++) {
    const py = 22 + j * STEP;
    if (py < RIM + 6 || py > TRAY_H - RIM - 6) continue;
    const px = TRAY_W / 2 + (j % 2 === 0 ? -9 : 9) + Math.sin(j * 1.7) * 2;
    const d = dinoPrint(x - px, y - py, 6.5);
    if (d > depth) {
      depth = d;
      lit = (x - px) * LIGHT_X + (y - py) * LIGHT_Y;
    }
  }
  // The little one, crossing on a diagonal near the far end.
  for (let j = 0; j < 6; j++) {
    const px = RIM + 14 + j * 14;
    const py = TRAY_H - RIM - 40 + j * 4 + (j % 2 === 0 ? -3 : 3);
    const lx = x - px;
    const ly = y - py;
    // Rotate so its toes point along +x.
    const d = dinoPrint(-ly, lx, 3);
    if (d > depth) {
      depth = d;
      lit = lx * LIGHT_X + ly * LIGHT_Y;
    }
  }
  if (depth > 0) {
    const sunk = shade(c, 0.72);
    c = mix(c, sunk, smoothstep(0, 0.35, depth));
    // The rim: lit on the side away from the light, which is the wall facing it.
    c = mix(c, lift(c, 0.18), smoothstep(0.25, 0, depth) * smoothstep(0, -3, lit) * 0.8);
  }
  return c;
}

/**
 * The Sun Temple's floor (season 2 of the pass, 21 Oct 2026):
 * flagstones of cut sandstone with a great sun carved into the middle
 * of the board — a disc, a ring round it and twelve rays — cut into the
 * stone so the key light rakes it. Outside the tray, dry ground: sand
 * and scorched grass, pebbles, and marigold petals blown off the altar.
 */
function templeStone(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const blob = fbm(x * 0.7, y * 0.7, SIZE);
    let c = mix(p.a, p.b, smoothstep(0.3, 0.75, blob));
    // Scorched grass in patches, blades at the scale of a finger.
    const grass = noise(x * 1.3, y * 1.3 + blob * 2, SIZE);
    c = mix(c, shade(mix(p.b, p.accent, 0.3), 0.95), smoothstep(0.5, 0.85, grass) * 0.4);
    c = mix(c, lift(p.a, 0.2), smoothstep(0.4, 0.1, grass) * 0.25);
    SIDE.h = 0.5 + (blob - 0.5) * 0.25;
    // Pebbles and petals on a jittered lattice, lit on the side toward
    // the light and in shade on the other.
    const cell = 12;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 7, row + 3);
    if (h > 0.55) {
      const lx = x - col * cell - cell / 2 - (hash(col, row + 1) - 0.5) * 5;
      const ly = y - row * cell - cell / 2 - (hash(col + 4, row) - 0.5) * 5;
      const petal = h > 0.86;
      const r = petal ? 1.6 : 1.3 + h * 1.5;
      const d = Math.hypot(lx * (petal ? 1.4 : 1), ly);
      if (d < r) {
        const body: Rgb = petal ? (h > 0.93 ? [240, 178, 64] : [224, 122, 42]) : mix(p.accent, [255, 255, 255], 0.35);
        const on = smoothstep(r, r - 0.6, d);
        c = mix(c, body, on * 0.9);
        const lit = (lx * LIGHT_X + ly * LIGHT_Y) / r;
        c = mix(c, lift(body, 0.3), on * Math.max(0, -lit) * 0.5);
        c = mix(c, shade(body, 0.7), on * Math.max(0, lit) * 0.4);
        if (!petal) SIDE.h = 0.5 + smoothstep(r, r - 0.8, d) * 0.3;
      }
    }
    return c;
  }
  // Flagstones of cut sandstone, each its own tone, grooves between.
  const cell = 28;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const tone = hash(col + 3, row + 11);
  let c = mix(p.a, p.b, 0.2 + tone * 0.55);
  c = mix(c, lift(p.a, 0.2), smoothstep(0.55, 0.85, fbm(x * 0.9 + col * 3, y * 0.9 + row * 5, SIZE)) * 0.4);
  const e = gridEdge(x, y, cell);
  const groove = smoothstep(1.7, 0.4, e);
  c = mix(c, shade(p.b, 0.7), groove * 0.7);
  let h = 0.55 - groove * 0.3;
  // The sun carved into the middle of the board.
  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const r = Math.hypot(dx, dy);
  if (r < 40) {
    const ang = Math.atan2(dy, dx);
    // Where this point is within its twelfth of the circle: 0 at the
    // middle of a ray, 1 halfway to the next.
    const slice = Math.abs(((((ang * 12) / (Math.PI * 2)) % 1) + 1) % 1 - 0.5) * 2;
    // A ray narrows from the ring out to its tip.
    const width = 0.55 * (1 - smoothstep(18, 36, r));
    const ray = smoothstep(width + 0.08, width - 0.06, slice) * smoothstep(17.5, 19, r) * smoothstep(37, 35, r);
    const disc = smoothstep(13.5, 12.5, r);
    const ring = smoothstep(1.4, 0.4, Math.abs(r - 15.5));
    const carved = Math.max(ray, ring, smoothstep(12.5, 13.5, r) * smoothstep(14.5, 13.5, r));
    // Carved stone: deeper and darker in the cuts, the disc gilded.
    c = mix(c, mix(shade(c, 0.62), p.accent, 0.2), carved * 0.9);
    c = mix(c, mix(p.accent, [240, 178, 64], 0.5), disc * 0.75);
    h -= carved * 0.3;
    h += disc * 0.08;
    // The lit edge of every cut, so it reads as relief even unlit.
    const toward = (dx * LIGHT_X + dy * LIGHT_Y) / Math.max(1, r);
    c = mix(c, lift(c, 0.25), carved * Math.max(0, -toward) * 0.5);
  }
  SIDE.h = h;
  return c;
}

/** The Moon Garden's stepping stones, wandering up the board: x, y in painter units, and radius. */
const STEPPING_STONES: readonly (readonly [number, number, number])[] = [
  [44, 24, 8], [62, 46, 7], [48, 70, 8.5], [66, 94, 7], [52, 118, 8], [68, 142, 7.5], [50, 166, 8], [64, 186, 6.5],
];

/**
 * The Moon Garden's floor: raked gravel, the rake lines running up the
 * board and circling the stepping stones that wander across it, with
 * cherry petals fallen on the gravel. Outside the tray, moss at night
 * with moonflowers open in it — five pale petals round a gold heart —
 * glowing (the glow map), so the garden is lit by its own flowers under
 * the night rig.
 */
function moonGarden(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const blob = fbm(x * 0.6, y * 0.6, SIZE);
    let c = mix(p.a, p.b, smoothstep(0.3, 0.75, blob));
    c = mix(c, shade(p.b, 0.75), smoothstep(0.35, 0.05, blob) * 0.6);
    const fibre = noise(x * 1.2, y * 1.2 + blob * 2, SIZE);
    c = mix(c, shade(c, 0.85), smoothstep(0.5, 0.85, fibre) * 0.45);
    c = mix(c, lift(c, 0.12), smoothstep(0.4, 0.1, fibre) * 0.3);
    SIDE.h = 0.5 + (blob - 0.5) * 0.3;
    const cell = 16;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 17, row + 5);
    // A flower in about a third of the cells, smaller and softer than
    // the first try, which read as snow from the game's camera.
    if (h > 0.76) {
      const cx = col * cell + cell / 2 + (hash(col + 2, row + 9) - 0.5) * 8;
      const cy = row * cell + cell / 2 + (hash(col + 6, row + 3) - 0.5) * 8;
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const petal = 1.6 + 0.8 * Math.cos(a * 5 + h * 9);
      const flower = smoothstep(petal + 0.6, petal - 0.3, d);
      const bloom: Rgb = h > 0.86 ? [232, 226, 250] : [214, 208, 240];
      const halo = smoothstep(petal + 3.5, petal, d);
      c = mix(c, [120, 140, 210], halo * 0.25);
      c = mix(c, bloom, flower * 0.9);
      c = mix(c, [255, 230, 150], smoothstep(0.8, 0.15, d));
      glowAt(flower * 0.45 + halo * 0.15, bloom);
    }
    return c;
  }
  // Gravel: fine, pale, grey-blue.
  let c = mix(p.a, p.b, 0.4 + 0.25 * noise(x * 1.6, y * 1.6, SIZE));
  c = mix(c, hash(x, y) > 0.5 ? lift(p.a, 0.15) : shade(p.b, 0.92), 0.12);
  // The nearest stepping stone, and the rake lines: up the board, and
  // circling every stone.
  let best = 1e9;
  let bx = 0;
  let by = 0;
  let br = 0;
  for (const [sx, sy, sr] of STEPPING_STONES) {
    const d = Math.hypot(x - sx, y - sy) - sr;
    if (d < best) {
      best = d;
      bx = sx;
      by = sy;
      br = sr;
    }
  }
  const dStone = Math.hypot(x - bx, y - by);
  const around = smoothstep(br + 14, br + 4, dStone);
  const line = Math.sin(x * 1.6) * (1 - around) + Math.sin(dStone * 1.6) * around;
  const ridge = smoothstep(-0.2, 0.7, line);
  c = mix(c, lift(c, 0.14), ridge * 0.5);
  c = mix(c, shade(c, 0.86), (1 - ridge) * 0.4);
  let h = 0.5 + (ridge - 0.5) * 0.18;
  // The stone itself: a grey-blue slab, lumpy, lit on the side toward
  // the light, with its shadow on the gravel beyond it.
  const wobble = (noise((x - bx) * 0.5 + bx, (y - by) * 0.5 + by, SIZE) - 0.5) * 2.2;
  const edge = best + wobble;
  if (edge < 3) {
    const stone: Rgb = shade(mix(p.b, p.accent, 0.35), 0.8);
    const on = smoothstep(1.2, 0.2, edge);
    const lit = ((x - bx) * LIGHT_X + (y - by) * LIGHT_Y) / Math.max(1, br);
    c = mix(c, shade(c, 0.78), smoothstep(3, 0.4, edge) * (1 - on) * Math.max(0, lit) * 0.7);
    c = mix(c, stone, on * 0.95);
    c = mix(c, lift(stone, 0.3), on * Math.max(0, -lit) * 0.5);
    c = mix(c, shade(stone, 0.72), on * Math.max(0, lit) * 0.45);
    c = mix(c, shade(stone, 0.85), on * smoothstep(0.5, 0.85, noise(x * 1.5 + 9, y * 1.5, SIZE)) * 0.5);
    h = Math.max(h, 0.5 + on * 0.25);
  }
  // Petals fallen on the gravel: pale pink, each lying its own way.
  const cell = 14;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const h2 = hash(col + 23, row + 31);
  if (h2 > 0.72) {
    const lx = x - col * cell - cell / 2 - (hash(col + 1, row) - 0.5) * 6;
    const ly = y - row * cell - cell / 2 - (hash(col, row + 2) - 0.5) * 6;
    const a = h2 * 9;
    const u = lx * Math.cos(a) + ly * Math.sin(a);
    const v = -lx * Math.sin(a) + ly * Math.cos(a);
    const d = Math.hypot(u / 2.2, v / 1.4);
    const on = smoothstep(1, 0.7, d);
    c = mix(c, h2 > 0.9 ? [246, 201, 216] : [240, 228, 240], on * 0.9);
    c = mix(c, [255, 255, 255], smoothstep(1, 0.6, Math.hypot((u - 0.5) / 2.2, (v - 0.3) / 1.4)) * on * 0.25);
  }
  SIDE.h = h;
  return c;
}

/**
 * The Gingerbread Village's floor (Sugar & Snow, 8 Nov 2026): one big
 * biscuit, baked brown with a floury bloom and a darker bake at the
 * edges, white royal icing piped round the playable board in a chain
 * of loops, with icing dots and sugar sprinkles scattered on the
 * biscuit. The icing stands proud of the biscuit, so the bump map
 * rakes it. Outside the tray: snow, with the footprints of whoever
 * walked round the village and a few sprinkles blown off the board.
 */
function icedBiscuit(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Snow: soft drifts, a blue shade in the hollows, sparkle on the crests.
    const drift = fbm(x * 0.6, y * 0.6, SIZE);
    let c = mix(p.a, p.b, smoothstep(0.25, 0.75, 1 - drift));
    c = mix(c, lift(p.a, 0.5), smoothstep(0.62, 0.9, drift) * 0.6);
    if (hash(x, y) > 0.985) c = lift(c, 0.6);
    SIDE.h = 0.5 + (drift - 0.5) * 0.3;
    // Footprints in pairs, pressed into the snow.
    const cell = 18;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 31, row + 7);
    if (h > 0.7) {
      const a = h * 6;
      const cx = col * cell + cell / 2;
      const cy = row * cell + cell / 2;
      for (const side of [-1, 1]) {
        const fx = cx + Math.cos(a + Math.PI / 2) * 2.2 * side + Math.cos(a) * side * 2.5;
        const fy = cy + Math.sin(a + Math.PI / 2) * 2.2 * side + Math.sin(a) * side * 2.5;
        const u = (x - fx) * Math.cos(a) + (y - fy) * Math.sin(a);
        const v = -(x - fx) * Math.sin(a) + (y - fy) * Math.cos(a);
        const d = Math.hypot(u / 2.6, v / 1.5);
        const on = smoothstep(1, 0.75, d);
        c = mix(c, shade(mix(p.a, p.b, 0.7), 0.9), on * 0.7);
        SIDE.h = Math.min(SIDE.h, 0.5 - on * 0.3);
      }
    } else if (h < 0.08) {
      // A sprinkle blown off the board.
      const d = Math.hypot((x - col * cell - cell / 2) / 2.2, (y - row * cell - cell / 2) / 1.1);
      const on = smoothstep(1, 0.7, d);
      const tint: Rgb = h < 0.027 ? [242, 164, 198] : h < 0.054 ? [166, 227, 204] : [245, 223, 150];
      c = mix(c, tint, on * 0.9);
    }
    return c;
  }
  // The biscuit: brown with a floury bloom and a fine crumb grain.
  const bloom = fbm(x * 0.8, y * 0.8, SIZE);
  let c = mix(p.a, p.b, smoothstep(0.25, 0.75, bloom));
  c = mix(c, lift(p.a, 0.18), smoothstep(0.6, 0.9, bloom) * 0.35);
  c = mix(c, shade(p.b, 0.9), smoothstep(0.55, 0.85, noise(x * 1.7, y * 1.7, SIZE)) * 0.3);
  // Darker where the bake caught, toward the edges of the tray.
  const inner = roundRect(x - TRAY_W / 2, y - TRAY_H / 2, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 6);
  c = mix(c, shade(p.b, 0.78), smoothstep(-8, 2, inner) * 0.55);
  let h = 0.5 + (bloom - 0.5) * 0.08;
  // The icing loops round the board: a chain of half-circles standing
  // on a line, just inside the walls.
  const lineD = Math.abs(inner + 6.5);
  const loopPitch = 9;
  // Position along the perimeter, so the loops are spaced evenly.
  const along =
    Math.abs(x - TRAY_W / 2) > TRAY_W / 2 - RIM - 9 ? y : x;
  const k = Math.floor(along / loopPitch);
  const lc = k * loopPitch + loopPitch / 2;
  const loop = Math.abs(Math.hypot((along - lc) / 1.0, (inner + 6.5) / 1.0) - 3.4);
  const loopOn = smoothstep(1.4, 0.5, loop) * smoothstep(-8.8, -7.5, inner) * (inner + 6.5 < 0 ? 1 : 0);
  const icing = Math.max(smoothstep(1.4, 0.5, lineD), loopOn);
  // Icing dots and sprinkles over the board itself.
  const cell = 16;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const hh = hash(col + 13, row + 29);
  let dots = 0;
  let sprinkleTint: Rgb | null = null;
  if (inner < -14) {
    const cx = col * cell + cell / 2 + (hash(col + 1, row) - 0.5) * 7;
    const cy = row * cell + cell / 2 + (hash(col, row + 3) - 0.5) * 7;
    if (hh > 0.62) {
      dots = smoothstep(2.0, 1.1, Math.hypot(x - cx, y - cy));
    } else if (hh < 0.3) {
      const a = hh * 20;
      const u = (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a);
      const v = -(x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
      const on = smoothstep(1, 0.7, Math.hypot(u / 2.4, v / 1.1));
      if (on > 0) sprinkleTint = hh < 0.1 ? [242, 164, 198] : hh < 0.2 ? [166, 227, 204] : [245, 223, 150];
      if (sprinkleTint) c = mix(c, sprinkleTint, on * 0.9);
    }
  }
  const white = Math.max(icing, dots);
  // The icing's shadow on the side away from the light, so it stands proud.
  const shadowD = Math.abs(inner + 6.5 - 1.3);
  c = mix(c, shade(p.b, 0.7), smoothstep(1.4, 0.6, shadowD) * (1 - icing) * 0.35 * smoothstep(-8.8, -7.5, inner));
  c = mix(c, [255, 248, 240], white * 0.96);
  h += white * 0.3;
  SIDE.h = h;
  return c;
}

/**
 * The Twinkle Market's floor: warm brick paving laid in a woven pattern
 * (David's pick of four trials on 9 Nov 2026: "I like the brick one"),
 * snow lying in the joints and frosting some bricks, a few sparkles
 * where the frost catches the lights, and warm lamplight falling on the
 * paving near the long walls. Outside the tray: trampled snow at night
 * with footprints, and warm pools of lamplight (the glow map) along the
 * strips where the lanterns and stalls stand. Until 9 Nov the tray was
 * grey cobbles under frost.
 */
function marketBrick(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const drift = fbm(x * 0.6, y * 0.6, SIZE);
    let c = mix(p.b, p.a, smoothstep(0.3, 0.75, drift));
    c = mix(c, lift(p.a, 0.25), smoothstep(0.65, 0.9, drift) * 0.5);
    SIDE.h = 0.5 + (drift - 0.5) * 0.25;
    // Footprints everywhere: a market square at night is trodden.
    const cell = 14;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 41, row + 17);
    if (h > 0.74) {
      const a = h * 7;
      const cx = col * cell + cell / 2 + (hash(col + 2, row) - 0.5) * 5;
      const cy = row * cell + cell / 2 + (hash(col, row + 5) - 0.5) * 5;
      const u = (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a);
      const v = -(x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
      const on = smoothstep(1, 0.7, Math.hypot(u / 2.6, v / 1.4));
      c = mix(c, shade(p.b, 0.82), on * 0.7);
      SIDE.h = Math.min(SIDE.h, 0.5 - on * 0.3);
    }
    // Lamplight: warm pools on a wide lattice, which fall roughly where
    // the lanterns stand along the strips.
    const lamp = 44;
    const lx = Math.floor(x / lamp);
    const ly = Math.floor(y / lamp);
    const lh = hash(lx + 3, ly + 9);
    if (lh > 0.45) {
      const d = Math.hypot(x - lx * lamp - lamp / 2 - (lh - 0.5) * 10, y - ly * lamp - lamp / 2 - (hash(lx, ly + 1) - 0.5) * 10);
      const pool = smoothstep(11, 1, d);
      c = mix(c, [255, 214, 150], pool * 0.35);
      glowAt(pool * 0.3, [255, 200, 120]);
    }
    return c;
  }
  // Bricks laid in a woven pattern, turned forty-five degrees: blocks of
  // two bricks, the run alternating across and along from block to block.
  const W = 4;
  const u = (x + y) * Math.SQRT1_2;
  const v = (x - y) * Math.SQRT1_2;
  const block = 2 * W;
  const bi = Math.floor(u / block);
  const bj = Math.floor(v / block);
  const across = (bi + bj) % 2 === 0;
  const along = across ? u : v;
  const cross = across ? v : u;
  const brickIdx = Math.floor(cross / W);
  const jointAcross = Math.min(((cross % W) + W) % W, W - (((cross % W) + W) % W));
  const jointAlong = Math.min(((along % block) + block) % block, block - (((along % block) + block) % block));
  const joint = Math.min(jointAcross, jointAlong);
  const tone = hash(bi * 3 + brickIdx, bj * 7 + 1);
  // The theme's two floor tones: the darker brick and the lighter.
  let c: Rgb = mix(p.b, p.a, tone);
  c = mix(c, shade(p.b, 0.85), smoothstep(0.55, 0.9, noise(x / 3, y / 3, SIZE / 3)) * 0.35);
  const inJoint = smoothstep(0.9, 0.4, joint);
  c = mix(c, shade(p.b, 0.68), inJoint);
  let h = 0.52 - inJoint * 0.08;
  // Snow lying in the joints and frosting some bricks.
  const frost = fbm(x * 0.8 + 17, y * 0.8 + 5, SIZE);
  c = mix(c, [232, 238, 246], inJoint * smoothstep(0.35, 0.65, frost) * 0.8);
  const cap = smoothstep(0.55, 0.8, frost) * (1 - inJoint);
  c = mix(c, [236, 241, 249], cap * 0.8);
  h += cap * 0.03;
  if (hash(x, y) > 0.992 && cap > 0.3) c = [255, 255, 255];
  // Lamplight on the paving near the long walls.
  const edge = Math.min(x, TRAY_W - x);
  const lamp = smoothstep(24, 0, edge) * (0.6 + 0.4 * Math.sin(y / 11));
  c = mix(c, [255, 214, 150], lamp * 0.3);
  glowAt(lamp * 0.2, [255, 200, 120]);
  SIDE.h = h;
  return c;
}

/**
 * The Butterfly House's floor (Wind & Wings, built 11 Dec 2026; repainted
 * 13 Dec 2026): a Victorian glasshouse floor of terracotta quarry tiles.
 * Eight-sided tiles, seven across and fifteen along, in a quiet chequer
 * of two rosy clays, with a small cream square let in at every corner
 * where four of them meet; a course of long, darker tiles laid round the
 * edge inside a cream line; dark joints; and in the middle a rosette, an
 * eight-pointed star in the same two clays inside a cream ring. Every
 * tile is one even tone. The first floor had the light of the roof
 * panes painted across it in three big pale oblongs, green in the
 * joints and petals blown about, and its clay sat near the Orange face:
 * it read as faded and blotchy, so all of that is gone and the clay is
 * deeper and rosier. Outside the tray: a soft carpet of low green
 * planting with small daisies in it.
 */
function glasshouseTile(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Low green planting: soft cushions, darker between them.
    const blob = fbm(x * 0.5, y * 0.5, SIZE / 2);
    let c = mix(p.b, p.a, smoothstep(0.28, 0.72, blob));
    const tuft = noise(x, y, SIZE);
    c = mix(c, shade(p.b, 0.86), smoothstep(0.55, 0.9, tuft) * 0.4);
    c = mix(c, lift(p.a, 0.16), smoothstep(0.42, 0.1, tuft) * 0.4);
    SIDE.h = 0.5 + (blob - 0.5) * 0.22 - smoothstep(0.55, 0.9, tuft) * 0.05;
    // Daisies in about a quarter of the cells, and now and then a pink one.
    const cell = 16;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 53, row + 19);
    if (h > 0.74) {
      const dx = x - col * cell - cell / 2 - (hash(col + 4, row + 1) - 0.5) * 9;
      const dy = y - row * cell - cell / 2 - (hash(col + 8, row + 6) - 0.5) * 9;
      const d = Math.hypot(dx, dy);
      const petal = 1.25 + 0.55 * Math.cos(Math.atan2(dy, dx) * 6 + h * 11);
      const on = smoothstep(petal + 0.5, petal - 0.3, d);
      c = mix(c, h > 0.93 ? [240, 176, 200] : p.accent, on * 0.9);
      c = mix(c, [236, 196, 92], smoothstep(0.75, 0.2, d));
    }
    return c;
  }
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // Negative inside the playable board, 0 at the foot of the walls.
  const inner = Math.max(Math.abs(x - TRAY_W / 2) - HX, Math.abs(y - TRAY_H / 2) - HY);
  const P = 11.5;
  const BORDER = P / 2;
  const cream: Rgb = mix(p.accent, p.a, 0.3);
  let c: Rgb;
  let joint: number;
  // The rosette, in the middle of the middle tile.
  const mx = x - TRAY_W / 2;
  const my = y - TRAY_H / 2;
  const mr = Math.hypot(mx, my);
  const ROSE = 16;
  if (inner > -BORDER) {
    // The edge course: long tiles laid end to end along each wall, a
    // good step darker than the field.
    const side = Math.abs(x - TRAY_W / 2) - HX > Math.abs(y - TRAY_H / 2) - HY;
    const along = side ? y - RIM : x - RIM;
    const k = Math.floor(along / P);
    const la = along - k * P;
    const tone = hash(k + 71, side ? (x > TRAY_W / 2 ? 5 : 9) : y > TRAY_H / 2 ? 15 : 19);
    c = shade(mix(p.b, p.a, tone * 0.35), 0.86);
    joint = Math.min(la, P - la, -inner + 0.2, Math.abs(inner + BORDER) + 0.2);
  } else if (mr < ROSE + 0.9) {
    if (mr > ROSE - 0.9) {
      // The cream ring round it, a joint on either side.
      c = cream;
      joint = Math.min(mr - (ROSE - 0.9), ROSE + 0.9 - mr);
    } else {
      // An eight-pointed star in the two clays on a plain disc: four
      // long points along and across the board, four short between
      // them, each split down its middle into a light half and a dark.
      c = mix(p.b, p.a, 0.45);
      joint = ROSE - 0.9 - mr;
      for (let pass = 0; pass < 2; pass++) {
        // The short points first, so the long ones lie over them.
        const turn = pass === 0 ? Math.PI / 4 : 0;
        const L = pass === 0 ? 9.2 : 13.4;
        const W = pass === 0 ? 3.1 : 3.7;
        const a = Math.atan2(my, mx) - turn;
        const q = Math.round(a / (Math.PI / 2));
        const d = a - q * (Math.PI / 2);
        const u = mr * Math.cos(d);
        const v = mr * Math.sin(d);
        const edge = W * (1 - u / L) - Math.abs(v);
        if (edge > 0) {
          c = v > 0 === ((q & 1) === 0) ? lift(p.a, 0.1) : shade(p.b, 0.84);
          joint = Math.min(edge, Math.abs(v));
        } else {
          joint = Math.min(joint, -edge);
        }
      }
      if (mr < 1.7) {
        c = cream;
        joint = 1.7 - mr;
      } else {
        joint = Math.min(joint, mr - 1.7);
      }
    }
  } else {
    // The field: eight-sided tiles with a small square at each corner.
    const fx = x - RIM - BORDER;
    const fy = y - RIM - BORDER;
    const ti = Math.floor(fx / P);
    const tj = Math.floor(fy / P);
    const lx = fx - ti * P - P / 2;
    const ly = fy - tj * P - P / 2;
    const ex = P / 2 - Math.abs(lx);
    const ey = P / 2 - Math.abs(ly);
    const corner = ex + ey;
    const DOT = 3.3;
    if (corner < DOT) {
      // Which corner of the lattice this is, so each little square has one tone.
      const ci = ti + (lx > 0 ? 1 : 0);
      const cj = tj + (ly > 0 ? 1 : 0);
      c = mix(cream, p.a, hash(ci + 7, cj + 91) * 0.12);
      joint = (DOT - corner) * Math.SQRT1_2;
    } else {
      // A quiet chequer of the two clays, each tile its own firing.
      const fired = hash(ti + 3, tj + 47);
      c = mix(p.b, p.a, ((ti + tj) & 1 ? 0.3 : 0.7) + (fired - 0.5) * 0.3);
      joint = Math.min(ex, ey, (corner - DOT) * Math.SQRT1_2);
    }
    joint = Math.min(joint, -inner - BORDER + 0.2, mr - ROSE - 0.9);
  }
  // The clay's own grain, kept faint, and each tile a shade deeper
  // toward its joints, as a pressed tile is.
  const mottle = fbm(x * 0.9 + 11, y * 0.9 + 3, SIZE);
  c = mix(c, shade(c, 0.93), smoothstep(0.5, 0.85, mottle) * 0.5);
  c = mix(c, shade(c, 0.9), smoothstep(2, 0.7, joint) * 0.5);
  const inJoint = smoothstep(0.75, 0.3, joint);
  // The pale line between the edge course and the field.
  const line = smoothstep(0.9, 0.4, Math.abs(inner + BORDER));
  c = mix(c, mix(shade(p.b, 0.6), cream, line), inJoint);
  SIDE.h = 0.53 - inJoint * 0.1;
  return c;
}

/**
 * Lighthouse Point's floor (Rumble & Rain, built 11 Dec 2026; repainted
 * 13 Dec 2026 after David saw it: "the water and the arena floor are not
 * good"). A pier deck of warm, oiled timber: planks laid across the
 * board, butt joints staggered from row to row, a pair of nails at each
 * cut end, every plank close to its neighbours in tone so that the deck
 * reads as one floor and not as stripes. A navy line with a cream one
 * inside it is painted round the edge, and in the middle a compass rose
 * in navy and cream, a brick-red diamond marking north, which points at
 * the sea. The rose is old paint, worn into the planks by years of
 * boots: thin rings, the wood showing through, quiet enough that a die
 * lying on it is what the eye finds (David, 13 Dec 2026: "tone down the
 * compass"; the repaint before this one had it fresh and sharp, and it
 * shouted). The first deck was pale,
 * bleached in patches and darker at one end, and its rose was worn to a
 * grey smudge: ivory dice had nothing to stand out from, and the eye had
 * nothing to settle on. Outside the tray: the top of the point, green
 * turf in soft patches with darker tufts, and sea thrift and daisies in
 * small clumps.
 */
function pierDeck(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Turf: two greens in soft patches, a little combed by the wind.
    const patch = noise(x / 16, y / 16, 8) * 0.6 + noise(x / 8, y / 8, 16) * 0.4;
    const comb = noise(x / 2, y / 8, 16);
    let c = mix(p.b, p.a, smoothstep(0.32, 0.68, patch));
    c = mix(c, lift(p.a, 0.2), smoothstep(0.62, 0.92, comb) * 0.22);
    let h = 0.5 + (comb - 0.5) * 0.1;
    // Tufts: a darker tussock in about half of the 8-unit cells, lit on
    // the side that faces the light.
    const tx = Math.floor(x / 8);
    const ty = Math.floor(y / 8);
    const tw = ((tx % 16) + 16) % 16;
    const th = ((ty % 16) + 16) % 16;
    if (hash(tw + 51, th + 17) > 0.5) {
      const ux = x - (tx + 0.3 + 0.4 * hash(tw + 3, th + 29)) * 8;
      const uy = y - (ty + 0.3 + 0.4 * hash(tw + 13, th + 7)) * 8;
      const size = 1.5 + hash(tw + 5, th + 61) * 1.1;
      const d = Math.hypot(ux, uy * 1.25) / size;
      const on = smoothstep(1, 0.55, d);
      const lit = (ux * LIGHT_X + uy * LIGHT_Y) / size;
      c = mix(c, shade(p.b, 0.74), on * 0.55);
      c = mix(c, lift(p.a, 0.3), on * smoothstep(0.1, 0.8, lit) * 0.45);
      h += on * 0.06;
    }
    // Flowers: a clump in one 16-unit cell in three, pink thrift or
    // white daisies, five or six heads to a clump.
    const fx = Math.floor(x / 16);
    const fy = Math.floor(y / 16);
    const fw = ((fx % 8) + 8) % 8;
    const fh = ((fy % 8) + 8) % 8;
    const pick = hash(fw + 71, fh + 43);
    if (pick > 0.72) {
      const cx = (fx + 0.32 + 0.36 * hash(fw + 23, fh + 5)) * 16;
      const cy = (fy + 0.32 + 0.36 * hash(fw + 2, fh + 37)) * 16;
      const tint: Rgb = pick > 0.86 ? [233, 150, 178] : [248, 246, 236];
      for (let i = 0; i < 6; i++) {
        const hx = cx + (hash(fw * 7 + i, fh + 3) - 0.5) * 8;
        const hy = cy + (hash(fw + 9, fh * 5 + i) - 0.5) * 8;
        const d = Math.hypot(x - hx, y - hy);
        c = mix(c, tint, smoothstep(1.0, 0.5, d) * 0.9);
        if (pick <= 0.86) c = mix(c, [236, 196, 84], smoothstep(0.45, 0.2, d));
      }
    }
    // The accent keeps a say in the shadows between the patches.
    c = mix(c, p.accent, smoothstep(0.4, 0.15, patch) * 0.06);
    SIDE.h = h;
    return c;
  }

  // Planks across the deck. Each row cuts its planks at its own places.
  const PH = 6.8;
  const row = Math.floor(y / PH);
  const v = y - row * PH;
  const len = 38 + hash(row, 3) * 24;
  const start = x + hash(row, 11) * len + (row % 2) * len * 0.5;
  const k = Math.floor(start / len);
  const u = start - k * len;
  const id = hash(row * 7 + k, row * 3 - k * 5);

  // Close in tone, plank to plank: a deck, not a barcode.
  let c: Rgb = mix(p.a, p.b, 0.2 + 0.6 * id);
  let h = 0.52;

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 3);
  const navy: Rgb = mix(p.accent, [38, 58, 96], 0.3);
  const cream: Rgb = [238, 230, 208];
  // Paint sits a little differently on each plank, never patchy.
  const coat = 0.8 + 0.14 * id;
  // The border is a shade softer than fresh paint. The rose in the
  // middle is walked on all day and is worn well into the wood.
  const edge = coat * 0.82;
  const worn = coat * 0.55;

  // The painted border: a navy band, and a thin cream line inside it.
  const band = smoothstep(-8.6, -8.1, inner) - smoothstep(-5.9, -5.4, inner);
  const pin = smoothstep(-10.9, -10.5, inner) - smoothstep(-10.0, -9.6, inner);
  c = mix(c, navy, band * edge);
  c = mix(c, cream, pin * edge * 0.9);

  // The compass rose. North is +y, the sea end.
  const r = Math.hypot(dx, dy);
  if (r < 37) {
    const a = Math.atan2(dx, dy); // 0 at north, growing clockwise
    const q = Math.PI / 2;
    let dark = 0;
    let pale = 0;
    // Two four-pointed stars: the cardinal one, and a shorter one between.
    for (let s = 0; s < 2; s++) {
      const turn = s === 0 ? 0 : Math.PI / 4;
      const t = (((a - turn) % q) + q) % q;
      const fold = t < q / 2 ? t : q - t;
      const tip = s === 0 ? 27.5 : 17.5;
      const waist = s === 0 ? 6.2 : 5.0;
      // The edge from the tip to the waist, at 45 degrees to the tip's axis.
      const px = r * Math.cos(fold);
      const py = r * Math.sin(fold);
      const ex = waist * Math.SQRT1_2 - tip;
      const ey = waist * Math.SQRT1_2;
      const side = (ex * py - ey * (px - tip)) / Math.hypot(ex, ey);
      const inside = smoothstep(-0.3, 0.3, side);
      if (inside > 0 && (s === 0 || dark + pale < 0.5)) {
        if (t < q / 2 === (s === 0)) dark = Math.max(dark, inside);
        else pale = Math.max(pale, inside);
      }
    }
    const star = Math.max(dark, pale);
    // Two rings behind the star: a navy one outside, a cream one within.
    const ringOut = smoothstep(0.85, 0.45, Math.abs(r - 30.2)) * (1 - star);
    const ringIn = smoothstep(0.6, 0.25, Math.abs(r - 22.2)) * (1 - star);
    c = mix(c, navy, Math.max(dark, ringOut) * worn);
    c = mix(c, cream, Math.max(pale, ringIn * 0.9) * worn * 0.9);
    // A thin navy line round the cream halves, so they hold their shape on pale wood.
    c = mix(c, navy, pale * (1 - smoothstep(0.55, 0.95, pale)) * 0.4);
    // North: a brick-red diamond beyond the ring. The lighthouse's brick, not the Red face.
    const nd = Math.abs(dx) / 2.6 + Math.abs(dy - 34) / 3.6;
    c = mix(c, [158, 78, 62], smoothstep(1.05, 0.9, nd) * worn);
    // And the boss in the middle.
    c = mix(c, cream, smoothstep(3.4, 3.0, r) * worn);
    c = mix(c, [158, 78, 62], smoothstep(2.1, 1.7, r) * worn);
  }

  // Grain, running the length of the plank, through wood and paint alike.
  const grain = noise(x * 0.14 + id * 37, y * 1.6 + id * 11, 64);
  c = shade(c, 0.95 + grain * 0.1);
  // A knot in about one plank in five.
  if (hash(k + 3, row + 41) > 0.8) {
    const ku = len * (0.2 + 0.6 * hash(k + 8, row + 2));
    const kv = PH * (0.38 + 0.24 * hash(k + 1, row + 9));
    const d = Math.hypot((u - ku) / 1.5, (v - kv) / 0.95);
    c = mix(c, shade(c, 0.72), smoothstep(1, 0.45, d) * 0.5);
  }

  // Nails: a pair at each cut end.
  const endD = Math.min(u - 1.5, len - 1.5 - u);
  const across = Math.min(Math.abs(v - PH * 0.27), Math.abs(v - PH * 0.73));
  const nail = Math.hypot(endD, across);
  if (nail < 0.7) {
    c = mix(c, shade(p.b, 0.55), smoothstep(0.62, 0.3, nail) * 0.7);
    h -= smoothstep(0.62, 0.3, nail) * 0.05;
  }

  // The gaps between planks, and the cut ends.
  const gap = smoothstep(0.5, 0.16, Math.min(v, PH - v));
  const cut = smoothstep(0.42, 0.14, Math.min(u, len - u));
  const seam = Math.max(gap, cut);
  // The arris toward the light is bright, the one away from it in shade.
  c = mix(c, lift(c, 0.2), (smoothstep(0.4, 0.85, v) - smoothstep(0.85, 1.5, v)) * 0.4);
  c = mix(c, shade(c, 0.86), (smoothstep(PH - 1.5, PH - 0.85, v) - smoothstep(PH - 0.85, PH - 0.4, v)) * 0.35);
  c = mix(c, shade(p.b, 0.42), seam * 0.92);
  h -= seam * 0.3;
  h += Math.sin((v / PH) * Math.PI) * 0.03;

  // A soft shadow along the foot of the walls.
  c = mix(c, shade(c, 0.8), smoothstep(-5, -0.5, inner) * 0.45);

  SIDE.h = h;
  return c;
}

/**
 * Where the rain lies on Rainforest Falls' flagstones: the middle of each
 * puddle in painter units, half its length and half its width, how it is
 * turned, and how many raindrops have just landed in it. Set out by
 * hand, no two alike; the biggest is in the corner by the waterfall.
 */
const RAIN_PUDDLES: readonly (readonly [number, number, number, number, number, number])[] = [
  [29, 171, 11.5, 6.2, 0.45, 2],
  [80, 150, 6.6, 4.2, -0.35, 1],
  [20, 112, 4.8, 8.2, 0.2, 1],
  [73, 97, 9.0, 4.6, 0.85, 2],
  [89, 55, 5.0, 7.0, -0.55, 1],
  [36, 36, 8.4, 4.2, 0.12, 1],
];

/** Leaves the rain has brought down onto the paving: x, y, length, turn. */
const FALLEN_LEAVES: readonly (readonly [number, number, number, number])[] = [
  [17, 149, 8.6, 0.7],
  [57, 181, 7.2, 2.3],
  [93, 121, 7.8, -0.5],
  [63, 26, 7.0, 1.4],
  [15, 62, 8.0, -1.0],
];

/** The round stone with the spiral cut into it: its middle, and how big it is. */
const SPIRAL_STONE: readonly [number, number, number] = [44, 76, 11.5];

/**
 * What lies on the forest floor outside the tray, set out by hand in the
 * 128-unit tile (no two alike, none near an edge, so none is cut by the
 * wrap): ferns, as their middle, how far their longest frond reaches and
 * how the rosette is turned; leaves, as their middle, length, turn and
 * which of four tones they went; twigs, as their middle, length and turn.
 */
const FLOOR_FERNS: readonly (readonly [number, number, number, number])[] = [
  [21, 31, 12.5, 0.3],
  [99, 19, 13.5, 1.7],
  [61, 66, 10.5, 2.6],
  [111, 88, 12, 0.9],
  [29, 109, 13.5, 2.1],
  [78, 118, 10, 3.9],
  [46, 14, 9, 5.2],
];
const FLOOR_LEAVES: readonly (readonly [number, number, number, number, number])[] = [
  [8, 62, 8.4, 0.5, 0],
  [40, 48, 6.8, 2.2, 1],
  [86, 44, 9.0, -0.8, 2],
  [67, 96, 7.4, 1.4, 3],
  [118, 60, 7.8, 2.9, 1],
  [14, 88, 6.6, -1.9, 3],
  [52, 124, 8.2, 0.2, 0],
  [101, 112, 7.0, -0.4, 2],
  [35, 79, 6.2, 3.4, 2],
  [90, 8, 7.4, 1.0, 1],
  [73, 33, 6.0, -2.4, 0],
  [124, 120, 6.6, 0.8, 3],
];
const FLOOR_TWIGS: readonly (readonly [number, number, number, number])[] = [
  [18, 14, 14, 0.4],
  [74, 52, 17, -0.5],
  [104, 74, 12, 1.1],
  [50, 100, 15, 2.6],
  [7, 120, 11, -1.2],
  [118, 30, 13, 2.0],
  [86, 102, 10, 0.1],
];
/** The four tones a fallen leaf goes: russet, ochre, rust and a leaf still half green. */
const LEAF_TONES: readonly Rgb[] = [
  [168, 104, 56],
  [196, 158, 70],
  [148, 86, 50],
  [128, 138, 60],
];

/**
 * Rainforest Falls' floor (Rumble & Rain, built 11 Dec 2026): a paved
 * clearing in the rain. Flagstones of no two shapes, split along their
 * natural edges and laid as they came, round one dressed stone with an
 * old spiral cut into it; moss in every joint, thick along the walls and
 * thickest in the far left corner, which is the one by the waterfall and
 * never dries; the middle, where feet go, worn clean. Rain lies in the
 * hollows, with rings spreading where drops have just landed, and a few
 * yellowed leaves have come down with it. Outside the tray: the forest
 * floor, moss and leaf litter with rain standing in it here and there.
 */
function mossFlags(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Moss in a deep blue-green, the theme's two greens and a bright new
    // growth, trodden litter in it, ferns and leaves lying where they fell,
    // and the sun coming through in patches. A lawn is one green; this is not.
    const patch = noise(x / 16, y / 16, 8) * 0.6 + noise(x / 8, y / 8, 16) * 0.4;
    const deep: Rgb = mix(shade(p.b, 0.62), [24, 64, 56], 0.3);
    const fresh: Rgb = mix(lift(p.a, 0.05), [148, 180, 82], 0.34);
    let c = mix(deep, mix(p.b, p.a, 0.55), smoothstep(0.18, 0.5, patch));
    c = mix(c, fresh, smoothstep(0.52, 0.84, patch));
    const tuft = noise(x / 2, y / 2, 64);
    c = shade(c, 0.86 + tuft * 0.26);
    const litter = smoothstep(0.56, 0.78, noise(x / 4 + 9, y / 4 + 2, 32) * 0.6 + tuft * 0.4);
    c = mix(c, [118, 96, 54], litter * 0.5);
    let h = 0.5 + (tuft - 0.5) * 0.12 + litter * 0.02;
    // Twigs the wind has brought down: a thin stick, lit along the side toward the sun.
    for (const [tx, ty, len, turn] of FLOOR_TWIGS) {
      if (Math.abs(x - tx) > len * 0.55 || Math.abs(y - ty) > len * 0.55) continue;
      const along = (x - tx) * Math.cos(turn) + (y - ty) * Math.sin(turn);
      if (Math.abs(along) > len * 0.5) continue;
      const across = -(x - tx) * Math.sin(turn) + (y - ty) * Math.cos(turn);
      const wid = 0.78 - (Math.abs(along) / len) * 0.5;
      const body = smoothstep(wid, wid - 0.5, Math.abs(across));
      if (body <= 0) continue;
      c = mix(c, mix([88, 64, 40], [138, 110, 68], smoothstep(-wid, wid, across)), body * 0.92);
      h += body * 0.05;
    }
    // Ferns lying on the moss: a rosette of fronds, each tapering to a point
    // with a pale rib and a saw edge, the tips lighter than the roots.
    for (const [fx, fy, size, turn] of FLOOR_FERNS) {
      const dx = x - fx;
      const dy = y - fy;
      if (dx * dx + dy * dy > size * size) continue;
      for (let k = 0; k < 9; k++) {
        const a = turn + (k / 9) * 6.2832 + (hash(fx + k, fy) - 0.5) * 0.35;
        const len = size * (0.68 + hash(k * 3 + fx, fy + 5) * 0.32);
        const along = dx * Math.cos(a) + dy * Math.sin(a);
        if (along < 0.4 || along > len) continue;
        const across = -dx * Math.sin(a) + dy * Math.cos(a);
        const u = along / len;
        const saw = 0.62 + 0.38 * Math.abs(Math.sin(along * 1.9 + k));
        const half = len * 0.2 * Math.pow(1 - u, 0.75) * Math.min(1, u * 8) * saw;
        const body = smoothstep(half, half - 0.7, Math.abs(across));
        if (body <= 0) continue;
        const lit = across * (-LX * Math.sin(a) + LY * Math.cos(a)) > 0 ? 1 : 0;
        const leaf: Rgb = mix([30, 88, 50], [92, 152, 64], u * 0.55 + lit * 0.25 + hash(k + fx, fy) * 0.15);
        c = mix(c, leaf, body * 0.95);
        c = mix(c, [176, 208, 112], smoothstep(0.42, 0.1, Math.abs(across)) * body * 0.5);
        h += body * 0.07 * (1 - u * 0.5);
      }
    }
    // Fallen leaves, each a pointed blade with a rib and a stalk, lying on the moss.
    for (const [lx0, ly0, len, turn, tone] of FLOOR_LEAVES) {
      if (Math.abs(x - lx0) > len * 0.6 || Math.abs(y - ly0) > len * 0.6) continue;
      const along = (x - lx0) * Math.cos(turn) + (y - ly0) * Math.sin(turn);
      const t = along / len;
      if (t < -0.58 || t > 0.5) continue;
      const across = -(x - lx0) * Math.sin(turn) + (y - ly0) * Math.cos(turn);
      const base = LEAF_TONES[tone];
      if (t < -0.42) {
        c = mix(c, shade(base, 0.6), smoothstep(0.32, 0.1, Math.abs(across)) * 0.8);
        continue;
      }
      const u = (t + 0.42) / 0.92;
      const half = len * 0.6 * Math.pow(u, 0.55) * Math.pow(1 - u, 0.9);
      const body = smoothstep(half, half - 0.6, Math.abs(across));
      if (body <= 0) continue;
      c = mix(c, shade(base, 0.94 + (across / (half || 1)) * 0.12), body * 0.92);
      c = mix(c, shade(base, 0.62), body * smoothstep(0.32, 0.1, Math.abs(across)) * 0.7);
      h += body * 0.04;
    }
    // Sun through the canopy: wide soft patches, and inside them small bright coins.
    const sun = smoothstep(0.52, 0.78, noise(x / 32 + 2, y / 32 + 5, 4) * 0.7 + patch * 0.3);
    c = mix(c, lift(mix(c, [236, 238, 150], 0.5), 0.05), sun * 0.5);
    const coin = smoothstep(0.64, 0.78, noise(x / 8 + 4, y / 8 + 1, 16)) * sun;
    c = mix(c, lift(mix(c, [244, 246, 170], 0.55), 0.1), coin * 0.45);
    // Rain standing in the hollows: three long pools to the tile, none round.
    const gx = Math.floor(x / 64);
    const gy = Math.floor(y / 64);
    const wx = ((gx % 2) + 2) % 2;
    const wy = ((gy % 2) + 2) % 2;
    if (wx + wy !== 2) {
      const cx = (gx + 0.3 + hash(wx + 5, wy + 3) * 0.4) * 64;
      const cy = (gy + 0.3 + hash(wx + 8, wy + 13) * 0.4) * 64;
      if (Math.abs(x - cx) < 12 && Math.abs(y - cy) < 12) {
        const turn = hash(wx + 2, wy + 29) * 3.1;
        const lx = (x - cx) * Math.cos(turn) + (y - cy) * Math.sin(turn);
        const ly = -(x - cx) * Math.sin(turn) + (y - cy) * Math.cos(turn);
        const d =
          Math.hypot(lx / (6 + hash(wx + 1, wy + 7) * 3.5), ly / (2.6 + hash(wx + 9, wy + 4) * 1.6)) +
          (noise(x / 4 + 5, y / 4 + 7, 32) - 0.5) * 0.7;
        const water = smoothstep(1.0, 0.84, d);
        const sky: Rgb = lift(p.accent, 0.34);
        c = mix(c, shade(c, 0.78), smoothstep(1.5, 1.0, d) * 0.6 * (1 - water));
        c = mix(c, mix(shade(c, 0.8), sky, 0.62), water);
        const ring = Math.hypot(x - cx - 1.6, y - cy + 0.7);
        c = mix(c, lift(sky, 0.6), water * smoothstep(0.4, 0.1, Math.abs(ring - 1.6)) * 0.7);
        h = h * (1 - water) + 0.44 * water;
      }
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  // Negative inside the board, zero at the foot of the walls.
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 3);
  const drift = fbm(x * 0.8 + 17, y * 0.8 + 3, SIZE);
  // How near the waterfall: the far left corner is the wet one.
  const spray = smoothstep(120, 22, Math.hypot(x - 8, y - 196) + (drift - 0.5) * 36);
  // How mossy: along every wall, and further in on the wet side.
  const mossy = Math.max(smoothstep(-25 - spray * 12, -1.5, inner + (drift - 0.5) * 20), spray * 0.55);

  // The dressed round stone takes the place of whatever flags would have lain there.
  const sx = x - SPIRAL_STONE[0];
  const sy = y - SPIRAL_STONE[1];
  const sr = Math.hypot(sx, sy);
  const round = sr < SPIRAL_STONE[2] + 1.4;
  let id: number;
  let edge: number;
  let cx: number;
  let cy: number;
  let c: Rgb;
  if (round) {
    id = 0.9;
    edge = (SPIRAL_STONE[2] + 1.4 - sr) * 2;
    cx = SPIRAL_STONE[0];
    cy = SPIRAL_STONE[1];
    c = mix(lift(p.a, 0.2), [170, 172, 152], 0.45);
  } else {
    voronoi(x, y, 18, 0.12, 0.76, 61, 3, 17, 29, 5);
    id = hash(VORO.cq * 3 + 1, VORO.cr * 7 + 2);
    // Never nearer a joint than the round stone's own rim is.
    edge = Math.min(VORO.d2 - VORO.d1, (sr - SPIRAL_STONE[2] - 1.4) * 2);
    cx = VORO.cx;
    cy = VORO.cy;
    // One of the two greens of the plan, or, one in five, a paler, greyer slab.
    c = mix(p.a, p.b, smoothstep(0.15, 0.85, hash(VORO.cq * 5 + 9, VORO.cr * 2 + 4)));
    if (id > 0.8) c = mix(lift(p.a, 0.18), [166, 170, 150], 0.42);
    else if (id < 0.1) c = shade(p.b, 0.92);
  }
  // The grain of the stone.
  const mottle = noise(x * 0.42 + id * 40, y * 0.42 + id * 11, 256);
  c = shade(c, 0.94 + mottle * 0.12);
  let h = 0.56 + (mottle - 0.5) * 0.03;

  if (round) {
    // The spiral: two turns and a half, worn shallow.
    const turns = (sr - 1.2) / 3.6 - Math.atan2(sy, sx) / (Math.PI * 2);
    const groove = smoothstep(0.16, 0.05, Math.abs(turns - Math.round(turns))) * smoothstep(9.6, 8.6, sr) * smoothstep(0.7, 1.5, sr);
    c = mix(c, shade(p.b, 0.6), groove * 0.55);
    h -= groove * 0.08;
  }

  // The arris toward the light is bright, the one away from it in shade.
  const rim = smoothstep(4.2, 1.2, edge);
  const away = Math.hypot(x - cx, y - cy) || 1;
  const facing = ((x - cx) * LX + (y - cy) * LY) / away;
  c = mix(c, lift(c, 0.22), rim * Math.max(0, facing) * 0.5);
  c = mix(c, shade(c, 0.8), rim * Math.max(0, -facing) * 0.55);
  h -= rim * 0.05;

  // Moss: cushions growing in over the stones where it is wet enough, and
  // in the joints. The worn middle has dark wet earth in its joints instead.
  const width = 0.75 + mossy * 1.5;
  const joint = smoothstep(width + 0.7, width * 0.45, edge);
  const reach = mossy > 0.04 ? 5.6 * mossy * smoothstep(0.42, 0.7, drift) : 0;
  if (joint > 0 || edge < reach + 0.4) {
    const fuzz = noise(x * 0.9 + 4, y * 0.9 + 9, 128);
    const moss: Rgb = shade(mix(p.accent, p.b, 0.2 + fuzz * 0.22), 0.88 + noise(x * 2.3, y * 2.3, 256) * 0.24);
    const cushion = reach > 0 ? smoothstep(reach + 0.3, reach - 0.9, edge + (fuzz - 0.5) * 2.4) : 0;
    c = mix(c, moss, cushion * 0.9);
    h += cushion * 0.06;
    c = mix(c, mix(shade(p.b, 0.5), moss, 0.25 + mossy * 0.75), joint * 0.94);
    h = h * (1 - joint) + (0.38 + mossy * 0.2 + fuzz * 0.05) * joint;
  }

  // Sun through the leaves, in a few soft patches; and the wet side a shade darker.
  const sun = smoothstep(0.5, 0.76, noise(x / 26 + 3.3, y / 26 + 1.7, 16) * 0.75 + drift * 0.25);
  c = mix(c, lift(mix(c, [236, 232, 160], 0.22), 0.07), sun * 0.42);
  c = shade(c, 1 - spray * 0.09);

  // Leaves the rain has brought down: a pointed blade, a rib, a stalk.
  for (const [lx0, ly0, len, turn] of FALLEN_LEAVES) {
    if (Math.abs(x - lx0) > len * 0.6 || Math.abs(y - ly0) > len * 0.6) continue;
    const along = (x - lx0) * Math.cos(turn) + (y - ly0) * Math.sin(turn);
    const across = -(x - lx0) * Math.sin(turn) + (y - ly0) * Math.cos(turn);
    const t = along / len;
    if (t < -0.58 || t > 0.5) continue;
    const tone: Rgb = hash(lx0, ly0) > 0.5 ? [176, 156, 84] : [150, 140, 76];
    if (t < -0.42) {
      c = mix(c, shade(tone, 0.6), smoothstep(0.34, 0.12, Math.abs(across)) * 0.8);
      continue;
    }
    // Widest a third of the way from the stalk, drawn out to a point.
    const u = (t + 0.42) / 0.92;
    const half = len * 0.62 * Math.pow(u, 0.55) * Math.pow(1 - u, 0.9);
    const body = smoothstep(half, half - 0.6, Math.abs(across));
    if (body <= 0) continue;
    // A shadow under its edge away from the light, so it lies ON the stone.
    c = mix(c, shade(tone, 0.94 + (across / (half || 1)) * 0.1), body * 0.9);
    c = mix(c, shade(tone, 0.64), body * smoothstep(0.34, 0.1, Math.abs(across)) * 0.75);
    h += body * 0.035;
  }

  // The rain, lying in the hollows across stones and joints alike.
  for (const [px, py, rx, ry, turn, drops] of RAIN_PUDDLES) {
    if (Math.abs(x - px) > 15 || Math.abs(y - py) > 15) continue;
    const lx = (x - px) * Math.cos(turn) + (y - py) * Math.sin(turn);
    const ly = -(x - px) * Math.sin(turn) + (y - py) * Math.cos(turn);
    const wob = (noise(x / 2.5 + px, y / 2.5 + py, 64) - 0.5) * 0.3 + (noise(x / 7 + py, y / 7 + px, 32) - 0.5) * 0.44;
    const d = Math.hypot(lx / rx, ly / ry) + wob;
    if (d > 1.5) continue;
    const water = smoothstep(1.0, 0.9, d);
    // A wet margin where the pool has just been, then the sky lying in it:
    // a film over the paving, which still shows through it.
    c = mix(c, shade(c, 0.76), smoothstep(1.45, 1.0, d) * 0.6 * (1 - water));
    // Not as pale as a die's white body, which has to read when it comes to rest on one.
    const sky: Rgb = mix([184, 210, 202], p.accent, 0.1);
    const deep = smoothstep(0.95, 0.2, d);
    c = mix(c, mix(shade(c, 0.82), sky, 0.34 + deep * 0.3), water);
    // Its edge toward the light catches it; the edge away from it is a dark line.
    const side = (lx * (LX * Math.cos(turn) + LY * Math.sin(turn)) + ly * (-LX * Math.sin(turn) + LY * Math.cos(turn))) / (Math.hypot(lx, ly) || 1);
    const lip = smoothstep(0.8, 0.94, d) * water;
    c = mix(c, [226, 240, 234], lip * Math.max(0, side) * 0.6);
    c = mix(c, shade(c, 0.7), lip * Math.max(0, -side) * 0.45);
    // Where a drop has just landed: two rings going out, and the dimple.
    for (let k = 0; k < drops; k++) {
      const off = k === 0 ? -0.34 : 0.4;
      const r = Math.hypot(x - px - rx * off * Math.cos(turn), y - py - rx * off * Math.sin(turn));
      const big = k === 0 ? 3.1 : 2.2;
      const ring =
        smoothstep(0.34, 0.08, Math.abs(r - big)) * 0.55 +
        smoothstep(0.3, 0.06, Math.abs(r - big * 0.55)) * 0.85 +
        smoothstep(0.5, 0.1, r);
      c = mix(c, [228, 241, 235], Math.min(1, ring) * water * 0.8);
    }
    h = h * (1 - water) + 0.47 * water;
  }

  SIDE.h = h;
  return c;
}

/** A bamboo leaf lying flat, its length along u: 0..1, soft at the edge. `half` is half its length. */
function bambooLeaf(u: number, v: number, half: number): number {
  const t = u / half;
  if (t <= -1 || t >= 1) return 0;
  // A lance: widest a third of the way from the stalk, drawn out to a point.
  const w = 0.82 * (1 - t * t) * (1 - 0.4 * t);
  return smoothstep(w + 0.18, w - 0.22, Math.abs(v));
}

/** How far apart the rake's lines are on Panda Grove's gravel, in painter units. */
const PANDA_RAKE = 4;

/**
 * What stands in Panda Grove's gravel: x, y, the radius of the thing
 * itself, and how many rings the rake drew round it. The first is the
 * island of moss in the middle; the other two are single stepping
 * stones, set on a diagonal through it.
 */
const PANDA_ISLANDS: readonly (readonly [number, number, number, number])[] = [
  [56, 102, 11, 4],
  [43.5, 50, 5.4, 3],
  [68.5, 154, 5.4, 3],
];

/** The three flat stones on the island: offset from its middle, half width, half height, turn. */
const PANDA_ROCKS: readonly (readonly [number, number, number, number, number])[] = [
  [-2.4, -1.6, 4.6, 3.3, 0.35],
  [4.2, 3.4, 2.7, 2.1, -0.5],
  [-3.6, 4.8, 1.9, 1.5, 0.9],
];

/**
 * Panda Grove's floor (Bamboo & Blossom; repainted 13 Dec 2026, when the
 * first one, pale sand close to the ivory of the dice with leaves and
 * paw prints scattered on it, was found washed out): a dry garden. Warm
 * grey gravel, deep enough in tone for a white die to stand out on it,
 * raked in clean straight lines down the court; in the middle an island
 * of dark moss inside a ring of pale kerb with three flat stones on it,
 * and a stepping stone toward each end, each with the rake's rings drawn
 * round it. Two lines of the rake follow the edge, inside a split-bamboo
 * edging and a course of dark slate at the foot of the fence. Nothing is
 * scattered on it. Outside the tray: the floor of the grove, deep green
 * with cushions of brighter moss, the shadows of bamboo leaves lying on
 * it, and a path of flat stepping stones.
 */
function pandaGravel(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // The ground is painted one texel to the unit, so everything here is
    // broad and soft-edged: anything finer comes out as blocks.
    // The grove floor: deep green, a little deeper in broad drifts.
    const drift = fbm(x * 0.375 + 4, y * 0.375 + 9, 48);
    let c = mix(p.a, p.b, smoothstep(0.3, 0.7, drift));
    let h = 0.5;
    // Cushions of moss: brighter, rounded, lit on the side toward the sun.
    const m = fbm(x * 0.5 + 21, y * 0.5 + 2, 64);
    const mLit = fbm((x + LX * 2.5) * 0.5 + 21, (y + LY * 2.5) * 0.5 + 2, 64);
    const moss = smoothstep(0.48, 0.66, m);
    const mossGreen: Rgb = mix(lift(p.a, 0.16), [140, 166, 92], 0.3);
    c = mix(c, mossGreen, moss * 0.42);
    c = mix(c, lift(mossGreen, 0.12), moss * smoothstep(0.0, 0.05, m - mLit) * 0.35);
    c = mix(c, shade(p.b, 0.84), smoothstep(0.0, 0.05, mLit - m) * smoothstep(0.42, 0.52, m) * (1 - moss) * 0.4);
    h += moss * 0.08;

    // The shadows of bamboo overhead: fans of five long leaves, here and there.
    let shadow = 0;
    const cell = 32;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const wc = ((col % 4) + 4) % 4;
    const wr = ((row % 4) + 4) % 4;
    const sh = hash(wc + 31, wr + 17);
    if (sh > 0.45) {
      const lx = x - (col + 0.5) * cell - (hash(wc + 3, wr + 1) - 0.5) * 8;
      const ly = y - (row + 0.5) * cell - (hash(wc + 8, wr + 5) - 0.5) * 8;
      for (let k = -2; k <= 2; k++) {
        const a = sh * 19 + k * 0.44;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        // Each leaf starts at the stalk and runs out from it.
        shadow = Math.max(shadow, bambooLeaf((lx * ca + ly * sa - (8 - Math.abs(k))) / 2, (-lx * sa + ly * ca) / 2, 3.6 - Math.abs(k) * 0.5));
      }
    }
    c = mix(c, shade(mix(c, p.b, 0.5), 0.72), shadow * 0.42);

    // The path: broad flat stones a stride apart, wandering as it goes.
    const STRIDE = SIZE / 6;
    const j = Math.round((y - STRIDE / 2) / STRIDE);
    const sy = j * STRIDE + STRIDE / 2;
    const jj = ((j % 6) + 6) % 6;
    const sx = 64 + 20 * Math.sin((sy / SIZE) * Math.PI * 2) + (hash(jj + 3, 41) - 0.5) * 5;
    let lx = (((x - sx) % SIZE) + SIZE) % SIZE;
    if (lx > SIZE / 2) lx -= SIZE;
    const ly = y - sy;
    const turn = hash(jj + 9, 5) * 3;
    const su = lx * Math.cos(turn) + ly * Math.sin(turn);
    const sv = -lx * Math.sin(turn) + ly * Math.cos(turn);
    const d = Math.hypot(su / 7.4, sv / (5.6 + hash(jj, 13)));
    if (d < 1.5) {
      // It sits a little into the moss: a dark line round it, wider on the side away from the sun.
      const away = -(lx * LX + ly * LY) / (Math.hypot(lx, ly) || 1);
      c = mix(c, shade(p.b, 0.58), smoothstep(1.34 + Math.max(0, away) * 0.14, 1.0, d) * 0.7);
      const on = smoothstep(1.08, 0.86, d);
      let stone: Rgb = mix([146, 148, 136], [128, 132, 122], hash(jj + 2, 23));
      stone = mix(stone, lift(stone, 0.16), smoothstep(0.5, 1.0, d) * Math.max(0, -away) * 0.8);
      stone = mix(stone, shade(stone, 0.8), smoothstep(0.5, 1.0, d) * Math.max(0, away) * 0.7);
      // The leaves' shadows cross it too.
      stone = mix(stone, shade(stone, 0.74), shadow * 0.5);
      c = mix(c, stone, on);
      h = h * (1 - on) + 0.6 * on;
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  // Negative inside the playable board, 0 at the foot of the fence.
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 2);

  // Gravel: one even warm grey, with only a fine grain in it.
  const grain = hash(Math.floor(x * 2), Math.floor(y * 2));
  let c = mix(p.a, p.b, 0.16 + (noise(x * 1.7 + 11, y * 1.7 + 3, SIZE) - 0.5) * 0.2);
  c = mix(c, grain > 0.5 ? lift(p.a, 0.12) : p.b, Math.abs(grain - 0.5) * 0.2);

  // The rake. `s` counts across its lines, a groove every PANDA_RAKE:
  // straight down the court, in rings round whatever stands in it, and
  // twice round the edge. `gx, gy` is the way s grows, for the light.
  const FRAME = -6.4;
  let s = x - TRAY_W / 2;
  let gx = 1;
  let gy = 0;
  let seam = 9;
  let island = -1;
  let islandD = 0;
  if (inner > FRAME - PANDA_RAKE * 2.5) {
    s = FRAME - inner;
    const mostlyX = TRAY_W / 2 - RIM - Math.abs(dx) < TRAY_H / 2 - RIM - Math.abs(dy);
    gx = mostlyX ? -Math.sign(dx) : 0;
    gy = mostlyX ? 0 : -Math.sign(dy);
    seam = Math.abs(inner - (FRAME - PANDA_RAKE * 2.5));
  } else {
    seam = Math.abs(inner - (FRAME - PANDA_RAKE * 2.5));
    for (let k = 0; k < PANDA_ISLANDS.length; k++) {
      const [ix, iy, r0, rings] = PANDA_ISLANDS[k];
      const d = Math.hypot(x - ix, y - iy);
      const reach = r0 + (rings + 0.5) * PANDA_RAKE;
      seam = Math.min(seam, Math.abs(d - reach));
      if (d < reach) {
        s = d - r0;
        gx = (x - ix) / (d || 1);
        gy = (y - iy) / (d || 1);
        island = k;
        islandD = d;
      }
    }
  }
  // Each groove a clean dark line with a soft shoulder; the ridge between is the gravel itself.
  const wave = Math.cos((s / PANDA_RAKE) * Math.PI * 2);
  // The lines stop a hair short of where one set meets another.
  const groove = smoothstep(0.42, 0.86, wave) * smoothstep(0.2, 0.7, seam);
  const toLight = gx * LIGHT_X + gy * LIGHT_Y;
  const slope = Math.sin((s / PANDA_RAKE) * Math.PI * 2) * smoothstep(0.1, 0.6, wave);
  c = mix(c, shade(p.b, 0.9), groove * 0.64);
  c = mix(c, lift(p.a, 0.2), Math.max(0, slope * toLight) * 0.5);
  c = mix(c, lift(p.a, 0.12), smoothstep(-0.2, -0.9, wave) * 0.22);
  let h = 0.5 - wave * 0.09;

  if (island >= 0) {
    const [ix, iy, r0] = PANDA_ISLANDS[island];
    const lx = x - ix;
    const ly = y - iy;
    const away = -(lx * LIGHT_X + ly * LIGHT_Y) / (islandD || 1);
    if (island === 0) {
      // The island: a ring of pale kerb stones, dark moss inside it, three flat stones on the moss.
      const kerb = smoothstep(r0 + 0.25, r0 - 0.05, islandD) * smoothstep(r0 - 2.1, r0 - 1.8, islandD);
      const inside = smoothstep(r0 - 1.75, r0 - 2.05, islandD);
      c = mix(c, shade(p.b, 0.62), smoothstep(r0 + 1.1, r0 + 0.1, islandD) * (0.35 + Math.max(0, away) * 0.5));
      const cut = smoothstep(0.42, 0.3, Math.abs(((Math.atan2(ly, lx) / (Math.PI * 2)) * 18 + 18.5) % 1 - 0.5) * 2 * 0.5);
      let kerbStone: Rgb = mix([176, 172, 158], p.accent, 0.12);
      kerbStone = mix(kerbStone, lift(kerbStone, 0.14), Math.max(0, -away) * 0.8);
      kerbStone = mix(kerbStone, shade(kerbStone, 0.82), Math.max(0, away) * 0.8);
      c = mix(c, mix(shade(kerbStone, 0.5), kerbStone, cut), kerb);
      const tuft = fbm(x * 1.1 + 7, y * 1.1 + 13, SIZE);
      let mossC: Rgb = mix([70, 92, 54], [96, 118, 64], smoothstep(0.38, 0.62, tuft));
      mossC = mix(mossC, shade(mossC, 0.72), smoothstep(r0 - 4, r0 - 1.9, islandD) * Math.max(0, -away) * 0.8);
      c = mix(c, mossC, inside);
      h = h * (1 - kerb - inside) + 0.62 * kerb + (0.56 + (tuft - 0.5) * 0.12) * inside;
      for (const [ox, oy, rx, ry, turn] of PANDA_ROCKS) {
        const qx = lx - ox;
        const qy = ly - oy;
        const u = qx * Math.cos(turn) + qy * Math.sin(turn);
        const v = -qx * Math.sin(turn) + qy * Math.cos(turn);
        const d = Math.hypot(u / rx, v / ry) + (noise(x * 0.6 + 3, y * 0.6 + 5, SIZE) - 0.5) * 0.14;
        if (d > 1.5) continue;
        const rockAway = -(qx * LIGHT_X + qy * LIGHT_Y) / (Math.hypot(qx, qy) || 1);
        c = mix(c, shade(mossC, 0.5), smoothstep(1.3 + Math.max(0, rockAway) * 0.16, 1.02, d) * 0.8);
        const on = smoothstep(1.03, 0.94, d);
        let rock: Rgb = [142, 142, 134];
        rock = mix(rock, shade(rock, 0.88), smoothstep(0.42, 0.7, noise(x * 0.5 + 12, y * 0.5 + 1, SIZE)) * 0.6);
        rock = mix(rock, lift(rock, 0.22), smoothstep(0.62, 1.0, d) * Math.max(0, -rockAway) * 0.85);
        rock = mix(rock, shade(rock, 0.74), smoothstep(0.62, 1.0, d) * Math.max(0, rockAway) * 0.75);
        c = mix(c, rock, on);
        h = h * (1 - on) + 0.66 * on;
      }
    } else {
      // A stepping stone: one flat slab, not quite round, set flush in the gravel.
      const wob = (noise(x * 0.45 + island * 7, y * 0.45 + 2, SIZE) - 0.5) * 0.9;
      const d = islandD + wob;
      c = mix(c, shade(p.b, 0.6), smoothstep(r0 + 1.0 + Math.max(0, away) * 0.5, r0, d) * 0.7);
      const on = smoothstep(r0 + 0.05, r0 - 0.4, d);
      let stone: Rgb = island === 1 ? [138, 140, 132] : [146, 144, 134];
      stone = mix(stone, shade(stone, 0.88), smoothstep(0.42, 0.7, noise(x * 0.5 + 12, y * 0.5 + 1, SIZE)) * 0.6);
      stone = mix(stone, lift(stone, 0.22), smoothstep(r0 - 2, r0, d) * Math.max(0, -away) * 0.85);
      stone = mix(stone, shade(stone, 0.74), smoothstep(r0 - 2, r0, d) * Math.max(0, away) * 0.75);
      c = mix(c, stone, on);
      h = h * (1 - on) + 0.64 * on;
    }
  }

  // The edge: split bamboo laid along the gravel, then a course of dark slate to the fence.
  const edging = smoothstep(FRAME + 0.15, FRAME + 0.45, inner);
  if (edging > 0) {
    const mostlyX = TRAY_W / 2 - RIM - Math.abs(dx) < TRAY_H / 2 - RIM - Math.abs(dy);
    const run = mostlyX ? y : x;
    const cane = smoothstep(-4.75, -5.0, inner);
    // The cane: round, so light along its middle; a dark knot every so often.
    const across = (inner - FRAME - 0.3) / (-4.9 - FRAME - 0.3);
    let bamboo: Rgb = mix(shade(p.accent, 0.62), p.accent, smoothstep(0, 0.45, across) * smoothstep(1, 0.6, across));
    bamboo = mix(bamboo, shade(p.accent, 0.5), smoothstep(0.5, 0.2, Math.abs((((run + 3) % 11.5) + 11.5) % 11.5 - 5.75)));
    // The slate: long slabs, each a shade of its own, thin dark joints.
    const slab = Math.floor((run - RIM) / 11.5);
    const joint = Math.abs((((run - RIM) % 11.5) + 11.5) % 11.5 - 5.75);
    const tone = hash(slab + 5, mostlyX ? (dx > 0 ? 3 : 7) : dy > 0 ? 11 : 13);
    let slate: Rgb = mix([72, 78, 80], [88, 92, 92], tone);
    slate = mix(slate, lift(slate, 0.08), smoothstep(0.4, 0.75, noise(x * 0.4 + 1, y * 0.4 + 8, SIZE)) * 0.6);
    slate = mix(slate, [44, 48, 50], smoothstep(5.2, 5.55, joint) * 0.9);
    slate = mix(slate, [44, 48, 50], smoothstep(-4.3, -4.7, inner) * 0.8);
    c = mix(c, mix(slate, bamboo, cane), edging);
    h = h * (1 - edging) + (cane > 0.5 ? 0.6 : 0.52 - smoothstep(5.2, 5.55, joint) * 0.06) * edging;
  }
  // The fence's shade along the foot of it.
  c = mix(c, shade(c, 0.8), smoothstep(-3.0, 0, inner) * 0.5);

  SIDE.h = h;
  return c;
}

/**
 * The widths of the six boards down Lotus Pond's deck, in painter units
 * (they add up to the 92 between the walls): sawn by hand, no two the
 * same. Where each starts is worked out from these.
 */
const DECK_WIDTHS: readonly number[] = [14.6, 15.9, 15.2, 15.6, 14.8, 15.9];
/** Where the petals have come down on the deck: x, y, which way it points, how long. */
const DECK_PETALS: readonly (readonly [number, number, number, number])[] = [
  [31, 151, 0.7, 2.6],
  [35.5, 148, 2.2, 2.2],
  [78, 118, -0.5, 2.5],
  [64, 61, 1.5, 2.4],
  [24, 44, 2.7, 2.3],
  [88, 168, 0.1, 2.5],
  [91, 29, -1.1, 2.2],
  [51, 99, 1.9, 2.0],
];
/**
 * Lotus Pond's floor (Bamboo & Blossom, built 11 Dec 2026): a wooden
 * deck out over a pond. Six wide boards run the length of it, each cut
 * to its own length and pinned at both ends; a band of boards laid
 * across closes each end. The wood is oiled a warm teak, dark and damp
 * along the rails, and a few pink petals have dropped on it. Outside the tray: the bed of the pond, broad and soft,
 * for the water that lies over it.
 */
function lotusDeck(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    /*
      The BED of the pond, not its surface: the water itself is a sheet
      of moving water lying over this (PondBackdrop, lotuspondBoard.tsx),
      and the lily pads, the koi and the rings are real things on and
      under it. So this is only broad and soft: two teals in slow
      patches, deep pools between them, a paler bar of sand here and
      there. Nothing small, nothing with an edge: the ground picture is
      too coarse to draw one cleanly.
    */
    const slow = noise(x / 32, y / 32, 4) * 0.65 + noise(x / 16 + 3, y / 16 + 7, 8) * 0.35;
    let c = mix(shade(p.a, 0.86), p.b, smoothstep(0.3, 0.75, slow));
    const deep = noise(x / 32 + 9, y / 32 + 5, 4);
    c = mix(c, shade(p.a, 0.6), smoothstep(0.52, 0.22, deep) * 0.5);
    const sand = noise(x / 16 + 21, y / 32 + 13, 8);
    c = mix(c, lift(p.b, 0.22), smoothstep(0.66, 0.9, sand) * 0.3);
    SIDE.h = 0.5;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  // The two end bands run across the deck; the field between them runs along it.
  const END = 9;
  const FIELD0 = RIM + END;
  const FIELD1 = TRAY_H - RIM - END;
  let c: Rgb;
  let id: number;
  let u: number; // across the board, 0 at its left edge
  let w: number; // its width
  let v: number; // along the board, 0 at its cut end
  let len: number;
  let seam: number; // 0 mid-board, 1 on the joint
  let pegs = 0;
  if (y >= FIELD0 && y < FIELD1) {
    let edge = RIM;
    let b = 0;
    for (; b < DECK_WIDTHS.length - 1 && x >= edge + DECK_WIDTHS[b]; b++) edge += DECK_WIDTHS[b];
    w = DECK_WIDTHS[b];
    u = x - edge;
    len = 58 + hash(b, 3) * 46;
    const along = y - FIELD0 + hash(b, 11) * len;
    const k = Math.floor(along / len);
    v = along - k * len;
    id = hash(b * 7 + k, b * 3 - k * 5 + 2);
    const sideGap = smoothstep(0.7, 0.18, Math.min(u, w - u));
    const endGap = smoothstep(0.62, 0.15, Math.min(v, len - v));
    seam = Math.max(sideGap, endGap);
    // Two pegs near each cut end, one at either side of the board.
    const pv = Math.min(v - 3.2, len - 3.2 - v);
    const pu = Math.min(Math.abs(u - 3.4), Math.abs(u - (w - 3.4)));
    pegs = hash(k + 5, b + 31) > 0.12 ? smoothstep(1.25, 0.85, Math.hypot(pv, pu)) : 0;
    // Where the boards run into the end bands the joint is a seam too.
    c = mix(p.a, p.b, smoothstep(0.1, 0.9, id));
    // Grain runs the length of the board.
    const grain = noise(u * 1.15 + id * 41, y * 0.09, 512);
    const fine = noise(u * 3.1 + id * 13, y * 0.4, 512);
    c = shade(c, 0.94 + grain * 0.1 + (fine - 0.5) * 0.05);
    // A knot, now and then.
    if (hash(b + 41, k + 7) > 0.8) {
      const ku = w * (0.3 + 0.4 * hash(b + 8, k + 2));
      const kv = len * (0.25 + 0.5 * hash(b + 1, k + 9));
      const d = Math.hypot((u - ku) / 1.1, (v - kv) / 1.9);
      c = mix(c, shade(p.b, 0.66), smoothstep(1, 0.4, d) * 0.5);
      c = mix(c, shade(p.b, 0.8), (smoothstep(1.7, 1.2, d) - smoothstep(1.2, 0.8, d)) * 0.3);
    }
    // The arris toward the light is bright, the other in shade.
    c = mix(c, lift(c, 0.18), (smoothstep(w - 1.8, w - 0.8, u) - smoothstep(w - 0.8, w - 0.3, u)) * 0.5);
    c = mix(c, shade(c, 0.86), (smoothstep(1.4, 0.6, u) - smoothstep(0.6, 0.3, u)) * 0.4);
  } else {
    // An end band: two boards laid across.
    const near = y < FIELD0;
    const q = near ? y - RIM : y - FIELD1;
    const bd = Math.floor(q / (END / 2));
    w = END / 2;
    u = q - bd * w;
    len = 52 + hash(bd + (near ? 0 : 5), 17) * 30;
    const along = x - RIM + hash(bd + (near ? 0 : 5), 23) * len;
    const k = Math.floor(along / len);
    v = along - k * len;
    id = hash(bd * 5 + k + (near ? 0 : 9), 41 + k);
    c = mix(p.a, p.b, smoothstep(0.1, 0.9, id));
    const grain = noise(x * 0.09 + id * 29, u * 1.3 + id * 7, 512);
    c = shade(c, 0.94 + grain * 0.1);
    seam = Math.max(smoothstep(0.7, 0.18, Math.min(u, w - u)), smoothstep(0.62, 0.15, Math.min(v, len - v)));
    // The joint between the band and the field.
    const join = smoothstep(0.7, 0.18, near ? FIELD0 - y : y - FIELD1);
    seam = Math.max(seam, join);
    const pv = Math.min(v - 3.2, len - 3.2 - v);
    pegs = hash(k + 3, bd + 77) > 0.3 ? smoothstep(1.15, 0.8, Math.hypot(pv, u - w / 2)) : 0;
    c = mix(c, lift(c, 0.15), (smoothstep(w - 1.3, w - 0.6, u) - smoothstep(w - 0.6, w - 0.2, u)) * 0.4);
  }
  let h = 0.52;

  // Oiled wood, not bare: every board is warmed toward teak, some more than others, so the deck is a rich
  // brown under the dice and the boards differ. (It was paler, and "worn pale down the middle": gone, 13 Dec 2026.)
  c = mix(c, [146, 94, 56], 0.2 + 0.2 * id);
  // Dark and damp along the rails, evenly: a soft shadow, no blotches.
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 3);
  const damp = smoothstep(-7, -0.5, inner);
  c = mix(c, mix(shade(c, 0.78), [92, 96, 74], 0.14), damp * 0.5);

  // The pegs: a dark plug with a pale ring, sunk a little.
  if (pegs > 0) {
    c = mix(c, shade(p.b, 0.6), pegs * 0.8);
    h -= pegs * 0.05;
  }

  // Petals that have come down from the lotus.
  for (let i = 0; i < DECK_PETALS.length; i++) {
    const [px, py, turn, plen] = DECK_PETALS[i];
    const ddx = x - px;
    const ddy = y - py;
    if (Math.abs(ddx) < 4 && Math.abs(ddy) < 4) {
      const cu = ddx * Math.cos(turn) + ddy * Math.sin(turn);
      const cv = -ddx * Math.sin(turn) + ddy * Math.cos(turn);
      const on = smoothstep(1, 0.7, Math.hypot(cu / plen, cv / (plen * 0.46)));
      if (on > 0) {
        const tip = smoothstep(0.1, 0.9, (cu / plen + 1) / 2);
        c = mix(c, mix([240, 200, 208], [226, 160, 178], tip), on * 0.88);
        c = mix(c, [248, 224, 228], on * smoothstep(0.14, 0.02, Math.abs(cv)) * 0.5);
        h += on * 0.025;
      }
    }
  }

  // The seams between the boards, in shade.
  c = mix(c, shade(p.b, 0.42), seam * 0.9);
  h -= seam * 0.3;
  h += Math.sin(Math.min(1, u / Math.max(w, 1)) * Math.PI) * 0.03;
  SIDE.h = h;
  return c;
}

/**
 * The Jousting Field's floor (Shield & Scale, built 11 Dec 2026,
 * repainted for the third time 13 Dec 2026): a kept tournament ground
 * seen from above, drawn cleanly. A short, even lawn in one mid green,
 * mown in squares that differ by a few parts in a hundred; a thin
 * painted line round it; the tilt down the middle as a low rail with a
 * bar across each end, cream with a thin navy edge like the fence; a
 * lane of raked sand either side of it, straight-edged, with a darker
 * trodden margin and a neat trail of horseshoe prints, up one lane and
 * down the other; and a quartered roundel where the riders meet.
 * Outside the tray: quiet meadow grass.
 *
 * (The first floor was mown in bands across the board: pale and
 * stripy. The second drew everything with soft noise and was a blur.
 * The third cut everything along tufts of turf: the grass read as
 * camouflage and the tracks as spilled dirt with torn edges. So this
 * one has no tufts at all: every shape is a ruled one with a clean,
 * slightly soft edge, and the grass is texture, not pattern.)
 *
 * The six face colours and the dice's own faces have to read on this,
 * so the lawn is darker and a good deal less saturated than the Green
 * face, the sand is a mid tan well below ivory, and the only strong
 * colours are the fence's own navy and cream, in thin shapes.
 */
function joustTurf(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Meadow grass, quieter than the board: one green that leans to the other across whole
    // paces of ground, a fine tufted grain, a few darker clumps of clover. Every scale
    // divides the 128-unit tile, so it wraps.
    const lie = noise(x / 32, y / 32, 4);
    const grain = noise(x / 2, y / 2, SIZE / 2);
    const speck = noise(x, y, SIZE);
    let c = mix(p.a, p.b, 0.25 + smoothstep(0.25, 0.75, lie) * 0.5);
    c = shade(c, 0.95 + grain * 0.07 + speck * 0.05);
    const clover = smoothstep(0.7, 0.78, noise(x / 8 + 5, y / 8 + 2, SIZE / 8)) * smoothstep(0.35, 0.6, grain);
    c = mix(c, shade(p.b, 0.86), clover * 0.5);
    c = mix(c, p.accent, smoothstep(0.8, 0.95, speck) * smoothstep(0.55, 0.8, lie) * 0.3);
    SIDE.h = 0.5 + (grain - 0.5) * 0.1 + (speck - 0.5) * 0.06 - clover * 0.03;
    return c;
  }

  const CX = TRAY_W / 2;
  const dx = x - CX;
  const dy = y - TRAY_H / 2;
  // Negative inside the playable board, 0 at the foot of the fence.
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 2);
  const CREAM = p.accent;
  const NAVY: Rgb = [47, 61, 107];

  // The lawn, mown in squares: six across the board and twelve along it, so the tilt runs
  // down a join. One square is cut toward the stand and the next away from it, which is all
  // the difference there is between them: a few parts in a hundred, soft at the join.
  const CELL = (TRAY_W - RIM * 2) / 6;
  const sq = (t: number) => Math.max(-1, Math.min(1, Math.sin(Math.PI * t) * 9));
  const mow = sq((x - RIM) / CELL) * sq((y - RIM) / CELL);
  const lightCut: Rgb = mix(shade(p.a, 0.76), [62, 138, 56], 0.55);
  const darkCut: Rgb = mix(shade(p.b, 0.75), [54, 126, 52], 0.55);
  let c = mix(darkCut, lightCut, 0.5 + mow * 0.42);
  // Short blades, lying the way the mower went; too fine to be anything but grass on a phone.
  const blade = noise(x * 2.3 + 17, y * 0.62 + 5, 512);
  const fleck = noise(x * 1.1 + 40, y * 1.1 + 70, 512);
  const drift = noise(x / 30 + 3, y / 30 + 8, 64);
  c = shade(c, 0.925 + blade * 0.05 + fleck * 0.025 + (drift - 0.5) * 0.03);
  let h = 0.5 + (blade - 0.5) * 0.035 + mow * 0.004;

  // A thin painted line round the ground, a pace in from the fence.
  const border = smoothstep(0.62, 0.3, Math.abs(inner + 6.4));
  c = mix(c, CREAM, border * 0.8);

  // The two lanes the horses run, one either side of the tilt: raked sand, straight-edged,
  // with a darker trodden margin just inside the edge and the grass worn short just outside.
  const LANE = 19;
  const leftLane = dx < 0;
  const laneX = leftLane ? CX - LANE : CX + LANE;
  const laneD = roundRect(x - laneX, dy, 7, 70, 2.4);
  if (laneD < 2.4) {
    c = mix(c, mix(shade(c, 0.86), [104, 124, 62], 0.3), smoothstep(2.2, 0.2, laneD) * 0.55);
    if (laneD < 0.4) {
      const rake = Math.sin((x - laneX) * 3.6);
      const grit = noise(x * 1.7 + 9, y * 1.7 + 3, 512) * 0.6 + hash(Math.floor(x * 2) + 7, Math.floor(y * 2) + 3) * 0.4;
      const lie = noise(x / 9 + 21, y / 16 + 4, 64);
      let sand: Rgb = mix([196, 168, 124], [184, 154, 110], lie);
      sand = shade(sand, 0.97 + rake * 0.011 + grit * 0.06);
      const margin = smoothstep(-1.75, -1.25, laneD);
      sand = mix(sand, [146, 116, 82], margin * 0.72);
      let hs = 0.47 + rake * 0.006 + (grit - 0.5) * 0.012;

      // Horseshoe prints, up the right lane and down the left, near hoof and off hoof by turns.
      const STEP = 8.75;
      const along = y - (TRAY_H / 2 - 70);
      const row = Math.floor(along / STEP);
      const u = x - laneX - (row % 2 === 0 ? 1.9 : -1.9);
      const v = (along - (row + 0.5) * STEP) * (leftLane ? -1 : 1);
      // A shoe: a ring a little longer than it is wide, open at the heel.
      const rr = Math.hypot(u, v * 0.86);
      const shoe = smoothstep(2.3, 2.05, rr) * smoothstep(1.2, 1.45, rr) * smoothstep(-1.5, -1.05, v);
      const lip = smoothstep(2.75, 2.5, rr) * smoothstep(2.05, 2.3, rr) * smoothstep(-1.5, -1.05, v);
      const lit = Math.max(0, -(u * LIGHT_X + v * (leftLane ? -1 : 1) * LIGHT_Y)) / 2.4;
      sand = mix(sand, [118, 92, 64], shoe * 0.9);
      sand = mix(sand, [222, 198, 156], lip * Math.min(1, lit) * 0.5);
      hs -= shoe * 0.1;

      const on = smoothstep(0.3, -0.3, laneD);
      c = mix(c, sand, on);
      h = h + (hs - h) * on;
    }
  }

  // The tilt: a low rail down the middle with a bar across each end, painted as the fence
  // is, cream with a thin navy edge. One shape, so the bars join the rail cleanly.
  const tiltAt = (px: number, py: number) =>
    Math.min(roundRect(px, py, 2.75, 80, 0.7), roundRect(px, Math.abs(py) - 77.25, 30, 2.75, 0.7));
  const tilt = tiltAt(dx, dy);
  if (tilt < 3) {
    // Its shadow, on the side away from the sun.
    const cast = smoothstep(0.5, -0.5, tiltAt(dx + 0.95, dy - 0.95));
    c = mix(c, shade(c, 0.74), cast * 0.6);
    c = mix(c, NAVY, smoothstep(0.28, -0.28, tilt));
    const top = smoothstep(-0.52, -1.0, tilt);
    c = mix(c, CREAM, top);
    h += smoothstep(0.3, -0.5, tilt) * 0.07;
  }

  // Where the riders meet: a shield on the rail inside a painted ring, in the fence's two
  // colours. Navy with a cream cross, its point toward the player.
  const rd = Math.hypot(dx, dy);
  if (rd < 11.5) {
    const ringD = Math.abs(rd - 10);
    c = mix(c, NAVY, smoothstep(1.2, 0.75, ringD));
    c = mix(c, CREAM, smoothstep(0.62, 0.3, ringD));
    const t = dy + 1;
    const bow = t > 0 ? 1 : 1 - (t / 7.4) * (t / 7.4);
    const sf = Math.min(6.5 * bow - Math.abs(dx), 5.5 - t); // above 0 inside the shield
    if (sf > -0.4) {
      const cross = Math.max(smoothstep(1.0, 0.65, Math.abs(dx)), smoothstep(1.0, 0.65, Math.abs(t - 1.6)));
      let paint: Rgb = mix(NAVY, CREAM, smoothstep(0.3, 0.6, sf));
      paint = mix(paint, mix(NAVY, CREAM, cross), smoothstep(0.85, 1.15, sf));
      const on = smoothstep(-0.28, 0.28, sf);
      c = mix(c, paint, on);
      h = h + (0.5 - h) * on;
    }
  }

  // The fence's shadow along the foot of the wall.
  c = mix(c, shade(c, 0.9), smoothstep(-8, -2, inner) * 0.45);
  c = mix(c, shade(c, 0.8), smoothstep(-3, 0, inner) * 0.55);
  SIDE.h = h;
  return c;
}

/**
 * Gold the dragon has let roll on to Dragon's Peak's floor, in painter
 * units: [x, y, radius, which way its glint lies]. All of it within a
 * pace of a wall, most of it in the far left corner, the one its neck
 * lies along; none out where the dice come to rest.
 */
const PEAK_COINS: readonly (readonly [number, number, number, number])[] = [
  [14.6, 187.5, 1.5, 0.4], [18.4, 190.2, 1.3, 2.1], [13.6, 182.4, 1.25, 1.2], [22.6, 188.6, 1.35, 3.0],
  [15.8, 177.2, 1.2, 0.9], [27.4, 190.6, 1.2, 1.7], [13.4, 168.6, 1.2, 2.6],
];

/** The gold of those coins. Not one of the theme's three colours: the third is the pale stone of the wall. */
const PEAK_GOLD: Rgb = [236, 190, 72];

/** Where the dragon once dragged its claws across the slate: [x, y, length, turn]. Three grooves each. */
const PEAK_SCRATCHES: readonly (readonly [number, number, number, number])[] = [
  [71, 128, 21, 1.02],
  [33, 58, 15, 2.3],
];

/**
 * Dragon's Peak's floor (Shield & Scale, built 13 Dec 2026): a ledge of
 * dark slate high on a mountain. Big plates of it, split along their
 * natural faces, each one clean face tipped its own way and about half
 * of them cleft once more along a straight line (the first floor had
 * layers in patches inside every plate, and read as blotches; reviewed
 * 13 Dec 2026), fine cracks where plate meets plate and not a joint
 * that anybody laid, mica glinting in it. The dragon's claws have gone
 * across it twice, three grooves side by side, and gold has rolled off
 * its hoard into the far left corner, with one or two further along the
 * foot of the walls. Outside the tray: the bare rock of the mountain,
 * paler and warmer in the low sun, creased, with scree and lichen.
 */
function slateLedge(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Bare rock, weathered to grit: one even tone with a fine grain, and
    // only the faintest lie of the land in it. What tells it is rock is
    // what lies on it: a split here and there, and tufts of mountain grass.
    const lay = noise(x / 32, y / 32, 4);
    const grit = noise(x * 1.1, y * 1.1, 128);
    const grain = noise(x / 3, y / 3, 64);
    let c = mix(p.b, p.a, 0.5 + (lay - 0.5) * 0.36);
    c = shade(c, 0.93 + grain * 0.09 + grit * 0.06);
    let h = 0.5 + (grain - 0.5) * 0.08 + (grit - 0.5) * 0.05;
    // The ledge is bedrock, split into great slabs: four across the tile,
    // wrapped with it. Each slab is a hair lighter or darker than the next
    // and tips its own way; the splits between are thin and dark, with the
    // lip that faces the sun catching it.
    {
      const cell = 32;
      const wx0 = x + (noise(x / 8 + 2.3, y / 8 + 6.1, 16) - 0.5) * 5;
      const wy0 = y + (noise(x / 8 + 9.7, y / 8 + 1.4, 16) - 0.5) * 5;
      const gx = Math.floor(wx0 / cell);
      const gy = Math.floor(wy0 / cell);
      let d1 = 1e9;
      let d2 = 1e9;
      let sx = 0;
      let sy = 0;
      let tone = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const q = gx + ox;
          const r = gy + oy;
          const wq = ((q % 4) + 4) % 4;
          const wr = ((r % 4) + 4) % 4;
          const px = (q + 0.18 + hash(wq + 41, wr + 13) * 0.64) * cell;
          const py = (r + 0.18 + hash(wq + 7, wr + 29) * 0.64) * cell;
          const d = Math.hypot(wx0 - px, wy0 - py);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            sx = px;
            sy = py;
            tone = hash(wq * 3 + 5, wr * 7 + 11);
          } else if (d < d2) {
            d2 = d;
          }
        }
      }
      const edge = d2 - d1;
      c = shade(c, 0.955 + tone * 0.09);
      // Tipped: the half of the slab toward the sun a touch warmer, the half away a touch cooler.
      const lean = ((wx0 - sx) * LX + (wy0 - sy) * LY) / cell;
      c = mix(c, lean > 0 ? lift(mix(c, p.accent, 0.25), 0.03) : mix(c, [112, 104, 140], 0.2), Math.min(1, Math.abs(lean) * 2.2) * 0.5);
      h += lean * 0.1;
      const away = Math.hypot(wx0 - sx, wy0 - sy) || 1;
      const facing = ((wx0 - sx) * LX + (wy0 - sy) * LY) / away;
      const lip = smoothstep(2.6, 0.8, edge);
      c = mix(c, lift(mix(c, p.accent, 0.3), 0.1), lip * Math.max(0, facing) * 0.55);
      c = mix(c, shade(c, 0.82), lip * Math.max(0, -facing) * 0.5);
      const split = smoothstep(0.9, 0.25, edge);
      c = mix(c, shade(p.b, 0.58), split * 0.85);
      h -= split * 0.14;
    }
    // No stones painted here. This picture is about a texel to the unit, and
    // a painted stone came out as a dark smudge; the loose rock on the ledge
    // is real, and set out by HoardWall (dragonpeakBoard.tsx).
    // Mountain grass: a tuft where a slow noise allows one, short blades fanned from a root.
    const tcell = 16;
    const tx = Math.floor(x / tcell);
    const ty = Math.floor(y / tcell);
    const twx = ((tx % 8) + 8) % 8;
    const twy = ((ty % 8) + 8) % 8;
    if (hash(twx * 7 + 3, twy * 11 + 5) > 0.72) {
      const rx = (tx + 0.3 + hash(twx + 13, twy + 1) * 0.4) * tcell;
      const ry = (ty + 0.3 + hash(twx + 4, twy + 19) * 0.4) * tcell;
      const ddx = x - rx;
      const ddy = y - ry;
      if (ddx * ddx + ddy * ddy < 20) {
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * 6.2832 + hash(twx + k, twy) * 0.6;
          const len = 2.4 + hash(twx + k * 3, twy + 2) * 1.6;
          const along = ddx * Math.cos(a) + ddy * Math.sin(a);
          if (along < 0 || along > len) continue;
          const across = -ddx * Math.sin(a) + ddy * Math.cos(a);
          const half = 0.55 * (1 - along / len) + 0.12;
          const blade = smoothstep(half, half * 0.3, Math.abs(across));
          if (blade <= 0) continue;
          c = mix(c, mix([104, 122, 78], [168, 174, 112], along / len), blade * 0.9);
          h += blade * 0.05;
        }
        // An edelweiss beside every other tuft: a white star, a yellow middle.
        if (hash(twx + 31, twy + 7) > 0.5) {
          const ex = ddx - 2.6;
          const ey = ddy + 1.8;
          const er = Math.hypot(ex, ey);
          const star = 1.15 + 0.45 * Math.cos(Math.atan2(ey, ex) * 6);
          c = mix(c, [246, 243, 230], smoothstep(star, star - 0.5, er));
          c = mix(c, [232, 196, 74], smoothstep(0.6, 0.25, er));
        }
      }
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  // Negative inside the board, zero at the foot of the walls.
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 3);

  // The plates. A little warp first, so no crack is ruled.
  const wob = (noise(x / 9 + 1.7, y / 9 + 4.2, 256) - 0.5) * 3.2;
  const wob2 = (noise(x / 9 + 8.1, y / 9 + 0.6, 256) - 0.5) * 3.2;
  voronoi(x + wob, y + wob2, 27, 0.14, 0.72, 73, 7, 19, 31, 3);
  const id = hash(VORO.cq * 3 + 5, VORO.cr * 7 + 1);
  const edge = VORO.d2 - VORO.d1;
  const cx = VORO.cx;
  const cy = VORO.cy;
  // The plan's two slates, plate by plate; one in six is a bluer bed and one in six a warmer.
  let c = mix(p.a, p.b, smoothstep(0.1, 0.9, hash(VORO.cq * 5 + 9, VORO.cr * 2 + 4)));
  // Slate is a blue-grey stone: cooler than the plan's two tones alone, which the low sun turns brown.
  c = mix(c, [74, 82, 104], 0.3);
  // No two plates quite the same depth of grey.
  c = shade(c, 0.93 + hash(VORO.cq * 13 + 2, VORO.cr * 11 + 6) * 0.16);
  if (id > 0.8) c = mix(c, [70, 84, 112], 0.4);
  else if (id < 0.16) c = mix(c, [104, 92, 108], 0.35);

  // Each plate is one clean cleft face, tipped a hair its own way: the
  // side toward the sun a touch lighter, evenly, from one edge to the
  // other. No patches inside a plate: a floor of blotches is not slate.
  const rx = x - cx;
  const ry = y - cy;
  const tip = Math.max(-0.6, Math.min(0.6, (rx * LX + ry * LY) / 27));
  c = shade(c, 1 + tip * 0.11);
  let h = 0.5 + tip * 0.07;
  // About half the plates have split once more, along one straight line:
  // the far side of it stands a layer proud, and the step shows as one
  // thin line, bright if it faces the sun and dark if it does not.
  if (hash(VORO.cq * 17 + 1, VORO.cr * 5 + 9) > 0.48) {
    const fa = hash(VORO.cq * 11 + 3, VORO.cr * 13 + 7) * Math.PI;
    const s = rx * Math.cos(fa) + ry * Math.sin(fa) - (hash(VORO.cq * 7 + 2, VORO.cr * 3 + 8) - 0.5) * 9;
    const up = smoothstep(-1.1, 1.1, s);
    c = shade(c, 0.97 + up * 0.065);
    h += (up - 0.5) * 0.06;
    const line = smoothstep(1.3, 0.25, Math.abs(s));
    const toSun = -(Math.cos(fa) * LX + Math.sin(fa) * LY);
    c = toSun > 0 ? mix(c, lift(mix(c, p.accent, 0.3), 0.07), line * 0.4 * Math.min(1, toSun * 2)) : mix(c, shade(c, 0.8), line * 0.4 * Math.min(1, -toSun * 2));
  }

  // The grain of the slate: very fine, and only just there.
  const grain = fbm(x * 0.5 + id * 40, y * 0.5 + id * 11, 256);
  c = shade(c, 0.975 + grain * 0.05);
  h += (grain - 0.5) * 0.02;

  // The cracks between plates: the arris toward the sun bright, the one away from it dark.
  const rim = smoothstep(3.4, 0.9, edge);
  const away = Math.hypot(x - cx, y - cy) || 1;
  const facing = ((x - cx) * LX + (y - cy) * LY) / away;
  c = mix(c, lift(mix(c, [255, 206, 150], 0.3), 0.1), rim * Math.max(0, facing) * 0.5);
  c = mix(c, shade(c, 0.78), rim * Math.max(0, -facing) * 0.5);
  const crack = smoothstep(1.15, 0.3, edge);
  c = mix(c, shade(p.b, 0.46), crack * 0.92);
  h = h * (1 - crack) + 0.3 * crack;

  // Mica: pin-points that catch the light.
  const fx = Math.floor(x * 1.6);
  const fy = Math.floor(y * 1.6);
  if (hash(fx + 3, fy + 11) > 0.992) {
    const d = Math.hypot(x * 1.6 - fx - 0.5, y * 1.6 - fy - 0.5);
    c = mix(c, [214, 206, 220], smoothstep(0.5, 0.15, d) * 0.5 * (1 - crack));
  }

  // Claw marks: three grooves side by side, the outer two shorter, each tapering at both ends.
  for (const [sx, sy, len, turn] of PEAK_SCRATCHES) {
    if (Math.abs(x - sx) > len * 0.6 || Math.abs(y - sy) > len * 0.6) continue;
    const along = (x - sx) * Math.cos(turn) + (y - sy) * Math.sin(turn);
    const across = -(x - sx) * Math.sin(turn) + (y - sy) * Math.cos(turn);
    for (let k = -1; k <= 1; k++) {
      const half = len * (k === 0 ? 0.5 : 0.4);
      const t = (along - k * 1.4) / half;
      if (t < -1 || t > 1) continue;
      const bow = across - k * 2.5 - (1 - t * t) * 1.2;
      const wide = 0.62 * Math.sqrt(1 - t * t);
      const groove = smoothstep(wide, wide * 0.3, Math.abs(bow));
      if (groove <= 0) continue;
      // The side of the groove that faces the sun is pale fresh stone, the other in shade.
      const lit = bow * (-LX * Math.sin(turn) + LY * Math.cos(turn)) > 0 ? 1 : 0;
      c = mix(c, lit ? mix(p.a, p.accent, 0.5) : shade(p.b, 0.6), groove * 0.75);
      h -= groove * 0.07;
    }
  }

  // The shade of the rock wall along its foot.
  c = mix(c, shade(c, 0.8), smoothstep(-4.2, 0, inner) * 0.55);

  // Gold: each coin with its shadow under the side away from the sun, a
  // darker rim, a raised middle and one glint.
  for (const [gx, gy, r, turn] of PEAK_COINS) {
    if (Math.abs(x - gx) > r + 1.2 || Math.abs(y - gy) > r + 1.2) continue;
    const d = Math.hypot(x - gx, y - gy);
    const shadow = Math.hypot(x - gx + LX * 0.55, y - gy + LY * 0.55);
    const body = smoothstep(r, r - 0.45, d);
    c = mix(c, shade(c, 0.55), smoothstep(r + 0.5, r - 0.2, shadow) * 0.7 * (1 - body));
    if (body <= 0) continue;
    const face = ((x - gx) * LX + (y - gy) * LY) / r;
    let gold: Rgb = shade(PEAK_GOLD, 0.94 + face * 0.2);
    gold = mix(gold, shade(PEAK_GOLD, 0.66), smoothstep(r - 0.75, r - 0.25, d) * 0.8);
    gold = mix(gold, shade(PEAK_GOLD, 0.8), smoothstep(0.34, 0.1, Math.abs(d - r * 0.52)) * 0.5);
    const glint = Math.hypot(x - gx - Math.cos(turn) * r * 0.3, y - gy - Math.sin(turn) * r * 0.3);
    gold = mix(gold, [255, 240, 190], smoothstep(r * 0.34, r * 0.1, glint) * 0.8);
    c = mix(c, gold, body);
    h = h * (1 - body) + (0.62 + (1 - d / r) * 0.04) * body;
  }

  SIDE.h = h;
  return c;
}

/** Kite Hill: the wind blows up the board and a little to the right. In painter units, a unit vector. */
const HILL_WIND_X = 0.26;
const HILL_WIND_Y = 0.966;

/** Stones that have come off Kite Hill's wall and lie in the grass at its foot: [x, y, half-length, half-width, turn]. */
const HILL_STONES: readonly (readonly [number, number, number, number, number])[] = [
  [15.2, 31.5, 2.5, 1.6, 0.5], [18.6, 28.2, 1.5, 1.1, 2.1], [97.4, 118.4, 2.3, 1.5, 1.3],
  [95.6, 179.2, 2.6, 1.7, 2.7], [91.8, 182.6, 1.4, 1.0, 0.4], [14.6, 151.0, 2.0, 1.4, 1.9],
];

/**
 * The kite mown into Kite Hill's grass: how far a point is OUTSIDE the
 * mown part (negative inside it). A diamond with its cross a third of
 * the way down, the two spars left standing as lines of long grass, and
 * a tail curling away toward the player with three bows on it.
 */
function mownKite(x: number, y: number): number {
  const ax = Math.abs(x - 56);
  // The diamond: top (56, 178), sides (20 and 92, 142), bottom (56, 78).
  const diamond = Math.max((ax * 36 + (y - 178) * 36) / 50.91, ((ax - 36) * 64 - (y - 142) * 36) / 73.43);
  // The spars, standing: a strip of long grass down the middle and one across.
  const spar = Math.min(ax, Math.abs(y - 142)) - 1.3;
  let d = Math.max(diamond, -spar);
  if (y < 82 && y > 12) {
    // The tail: a line that swings from side to side as it comes down the board.
    const tailX = (yy: number) => 56 + 9 * Math.sin((78 - yy) * 0.14);
    const slope = 1.26 * Math.cos((78 - y) * 0.14);
    // It stops short of the near wall.
    const stop = y < 22 ? 22 - y : 0;
    d = Math.min(d, Math.abs(x - tailX(y)) / Math.sqrt(1 + slope * slope) - 2.3 + stop);
    // Three bows tied on it, one at each turn of the swing: two triangles point to point, and the knot between.
    for (let k = 0; k < 3; k++) {
      const by = 66.8 - k * 22.44;
      const u = Math.abs(x - tailX(by));
      const v = Math.abs(y - by);
      d = Math.min(d, Math.max(v - u * 0.66, u - 10), Math.hypot(u, v) - 2.8);
    }
  }
  return d;
}

/**
 * Kite Hill's floor (Wind & Wings, built 13 Dec 2026): the top of a
 * grassy hill. Long spring grass, combed one way by the wind so that
 * every tuft shows its pale tips on the same side, thick with daisies
 * in drifts; and mown into it, short and
 * light, a great kite: a diamond in four panels cut at two heights, its
 * spars left standing as lines of long grass, and its tail curling down
 * the board toward the player with three bows tied on it. Every edge is
 * a hard one, the edge of the long grass where the mower stopped. A few
 * stones have come off the wall and lie at its foot. Outside the tray:
 * the meadow the hill is covered in, deeper and longer, in clumps, with
 * daisies, buttercups and clover.
 *
 * The six face colours and the dice's own faces have to read on this:
 * the grass is close greens, the daisies are small and white, and the
 * mown kite is one soft step lighter than the grass round it.
 */
function hillGrass(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Every scale here divides the 128-unit tile, so the meadow wraps.
    const lie = noise(x / 32 + 1, y / 32 + 2, 4);
    const clump = noise(x / 8 + 3, y / 8 + 9, 16) * 0.65 + noise(x / 4 + 3, y / 4 + 9, 32) * 0.35;
    const blade = noise(x + 5, y / 4 + 1, 32);
    const speck = noise(x * 2, y * 2, 256);
    let c = shade(mix(p.a, p.b, 0.15 + smoothstep(0.3, 0.7, lie) * 0.7), 0.94);
    // Clumps of longer grass, hard-edged, pale on the side the wind lays them; the dark between.
    const tall = smoothstep(0.55, 0.6, clump + (blade - 0.5) * 0.16);
    const low = smoothstep(0.44, 0.39, clump + (blade - 0.5) * 0.16);
    const lee = noise((x + HILL_WIND_X * 2.4) / 8 + 3, (y + HILL_WIND_Y * 2.4) / 8 + 9, 16) * 0.65 + noise((x + HILL_WIND_X * 2.4) / 4 + 3, (y + HILL_WIND_Y * 2.4) / 4 + 9, 32) * 0.35 - clump;
    c = mix(c, mix(c, [120, 176, 84], 0.5), tall * (0.5 + Math.max(-0.3, Math.min(0.4, -lee * 5))));
    c = mix(c, shade(c, 0.84), low * 0.7);
    c = shade(c, 0.965 + blade * 0.05 + speck * 0.02);
    c = mix(c, shade(c, 0.88), smoothstep(0.36, 0.28, blade) * 0.4);
    c = mix(c, lift(c, 0.1), smoothstep(0.66, 0.74, blade) * tall * 0.6);
    // Clover: dark round leaves in patches, where the grass is low.
    const clover = smoothstep(0.62, 0.66, noise(x / 8 + 7, y / 8 + 4, 16)) * smoothstep(0.5, 0.64, noise(x / 1.6, y / 1.6, 80));
    c = mix(c, [66, 122, 62], clover * (1 - tall) * 0.7);
    let h = 0.5 + tall * 0.07 - low * 0.05 + (blade - 0.5) * 0.06;
    // Flowers a long way off, in drifts: no more than a pale fleck each at this scale (the
    // daisies and dandelions anybody can count are solid ones, kitehillBoard.tsx).
    const gx = Math.floor(x / 8);
    const gy = Math.floor(y / 8);
    const kx = ((gx % 16) + 16) % 16;
    const ky = ((gy % 16) + 16) % 16;
    const pick = hash(kx * 3 + 11, ky * 7 + 5);
    const drift = noise(x / 16 + 6, y / 16 + 3, 8);
    if (pick < 0.05 + smoothstep(0.45, 0.75, drift) * 0.55) {
      const fx = (gx + 0.3 + hash(kx + 31, ky + 17) * 0.4) * 8;
      const fy = (gy + 0.3 + hash(kx + 53, ky + 29) * 0.4) * 8;
      const r = Math.hypot(x - fx, y - fy);
      const fleck = smoothstep(2.1, 0.7, r);
      c = mix(c, hash(kx + 71, ky + 43) < 0.75 ? [214, 232, 190] : [206, 204, 112], fleck * 0.26);
      h += fleck * 0.04;
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  // Negative inside the playable board, 0 at the foot of the wall.
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 2);

  // The grass grows in tufts, and everything here is cut along them.
  voronoi(x, y, 3.4, 0.16, 0.68, 97, 13, 41, 7, 59);
  const cx = VORO.cx;
  const cy = VORO.cy;
  const seam = VORO.d2 - VORO.d1; // 0 on the line between two tufts
  const pick = hash(VORO.cq * 3 + 2, VORO.cr * 5 + 1);
  const pick2 = hash(VORO.cq * 7 + 3, VORO.cr * 3 + 8);
  // Where this texel is along the wind and across it; the blades all lie that way, give or take.
  const lean = (pick2 - 0.5) * 0.5;
  const wx = HILL_WIND_X * Math.cos(lean) - HILL_WIND_Y * Math.sin(lean);
  const wy = HILL_WIND_X * Math.sin(lean) + HILL_WIND_Y * Math.cos(lean);
  const along = x * wx + y * wy;
  const across = x * wy - y * wx;
  // Broad and soft: anything finer than a texel or two turns to grit when the floor is drawn big.
  const blade = noise(across * 0.5 + pick * 40 + 80, along / 5 + pick2 * 40 + 80, 256);
  // The far side of each tuft, where the wind lays the blades over and their pale backs show.
  const lee = ((x - cx) * wx + (y - cy) * wy) / 3.4;
  const sun = ((x - cx) * LIGHT_X + (y - cy) * LIGHT_Y) / 3.4;

  // The mown kite: its edge is the edge of the blades that hang over it.
  // A clean cut: the edge wavers by a blade's width and no more, so the kite's outline is a crisp one.
  const fray = (noise(across * 0.55 + 9, along / 3.4 + 4, 256) - 0.5) * 0.45;
  const kite = mownKite(x, y) + fray;
  const mown = kite < 0 && inner < -4.5;

  let c: Rgb;
  let h: number;
  if (mown) {
    // Short grass, cut at two heights by the panel: fine, even, a little speckled, the mower's
    // clippings lying pale in it.
    const high = (x < TRAY_W / 2) !== (y < 142) && y > 80;
    const fine = noise(x * 1.7 + 3, y * 1.7 + 8, 256);
    let turf = high ? shade(p.b, 0.9) : lift(p.a, 0.06);
    turf = mix(turf, high ? [112, 170, 78] : [150, 204, 104], 0.3);
    turf = shade(turf, 0.98 + fine * 0.04 + Math.max(-0.012, Math.min(0.015, sun * 0.03)));
    turf = mix(turf, shade(turf, 0.94), smoothstep(0.42, 0.1, seam) * 0.2);
    turf = mix(turf, lift(turf, 0.12), smoothstep(0.74, 0.86, blade) * 0.3);
    // The long grass leans over the cut edge, and its shadow lies on the short.
    turf = mix(turf, shade(turf, 0.8), smoothstep(-1.5, -0.1, kite) * 0.55);
    c = turf;
    h = 0.44 + (fine - 0.5) * 0.02;
  } else {
    // Long grass, a tuft at a time: the two greens and a deeper one, pale along the lee
    // side, dark where it meets the next, its blades showing.
    const drift = noise(x / 30 + 4, y / 30 + 9, 64);
    // (Reviewed 13 Dec 2026: the tufts are kept QUIET. Drawn at full strength they made a
    // cobbled, gritty floor, the "mush" David turned down on another board; what he took was
    // a clean lawn with crisp shapes on it. So this is one even, deep green with only a
    // breath of the tufts and the wind in it, and the kite and the daisies are the shapes.)
    let turf = mix(shade(p.b, 0.66), shade(p.a, 0.72), 0.3 + drift * 0.3 + pick * 0.05);
    turf = mix(turf, [48, 116, 50], 0.42);
    turf = shade(turf, 1 + Math.max(-0.02, Math.min(0.02, sun * 0.04)));
    turf = mix(turf, mix(turf, p.a, 0.42), smoothstep(0.05, 0.5, lee) * 0.16);
    turf = mix(turf, lift(turf, 0.1), smoothstep(0.56, 0.72, blade) * 0.3);
    turf = mix(turf, shade(turf, 0.86), smoothstep(0.42, 0.28, blade) * 0.3);
    turf = mix(turf, shade(turf, 0.9), smoothstep(0.5, 0.05, seam) * 0.14);
    c = turf;
    h = 0.52 + smoothstep(0.1, 1.2, seam) * 0.02 + (blade - 0.5) * 0.03 + Math.max(0, lee) * 0.012;

    // Daisies, one to a cell of six units, thick in drifts and thin between; never in the cut.
    const gx = Math.floor(x / 6);
    const gy = Math.floor(y / 6);
    const fpick = hash(gx * 3 + 19, gy * 7 + 23);
    const fdrift = noise(x / 19 + 2, y / 19 + 7, 64);
    if (fpick < 0.1 + smoothstep(0.42, 0.72, fdrift) * 0.72) {
      const fx = (gx + 0.3 + hash(gx + 37, gy + 13) * 0.4) * 6;
      const fy = (gy + 0.3 + hash(gx + 59, gy + 31) * 0.4) * 6;
      const size = 1.35 + hash(gx + 5, gy + 97) * 0.5;
      const r = Math.hypot(x - fx, y - fy);
      // The whole flower stands clear of the mown edge and of the wall.
      if (r < size + 0.6 && mownKite(fx, fy) > size + 1.6 && Math.abs(fx - 56) < 42 && fy > 14 && fy < 190) {
        const turn = Math.atan2(y - fy, x - fx);
        // Daisies only: the dandelion clocks that used to be painted among them were grey smudges at this size.
        const petal = size * (0.74 + 0.26 * Math.cos(turn * 8 + fpick * 20));
        c = mix(c, shade(c, 0.74), smoothstep(size + 0.5, size - 0.3, Math.hypot(x - fx - 0.45, y - fy + 0.45)) * 0.55);
        c = mix(c, [246, 244, 234], smoothstep(petal + 0.16, petal - 0.16, r));
        c = mix(c, [232, 196, 76], smoothstep(size * 0.36, size * 0.24, r));
        h += smoothstep(petal + 0.2, petal - 0.2, r) * 0.1;
      }
    }
  }

  // Stones off the wall, lying in the grass at its foot: pale on top, lit on the sunny side.
  for (let i = 0; i < HILL_STONES.length; i++) {
    const s = HILL_STONES[i];
    const ox = x - s[0];
    const oy = y - s[1];
    if (Math.abs(ox) > 4 || Math.abs(oy) > 4) continue;
    const u = ox * Math.cos(s[4]) + oy * Math.sin(s[4]);
    const v = -ox * Math.sin(s[4]) + oy * Math.cos(s[4]);
    const e = Math.pow(Math.pow(Math.abs(u) / s[2], 2.6) + Math.pow(Math.abs(v) / s[3], 2.6), 1 / 2.6);
    c = mix(c, shade(c, 0.66), smoothstep(1.5, 0.9, Math.pow(Math.pow(Math.abs(u + 0.5) / s[2], 2.6) + Math.pow(Math.abs(v - 0.5) / s[3], 2.6), 1 / 2.6)) * 0.6);
    const lit = (ox * LIGHT_X + oy * LIGHT_Y) / s[2];
    const stone = shade(mix(p.accent, [150, 146, 134], 0.35 + 0.3 * hash(i, 7)), 0.94 + lit * 0.12 + noise(x * 1.4, y * 1.4, 256) * 0.08);
    const on = smoothstep(1.04, 0.92, e);
    c = mix(c, stone, on);
    c = mix(c, [150, 166, 96], on * smoothstep(0.55, 0.7, noise(x / 1.3 + i * 9, y / 1.3, 256)) * 0.5);
    h = h * (1 - on) + (0.62 + (1 - e) * 0.06) * on;
  }

  // Longer, darker grass and the wall's shadow along its foot.
  c = mix(c, shade(c, 0.9), smoothstep(-9, -2, inner) * 0.5);
  c = mix(c, shade(c, 0.78), smoothstep(-3.2, 0, inner) * 0.55);
  SIDE.h = h;
  return c;
}

/** Signed distance to a five-pointed star of radius `r`, one point toward +y; `rf` is how deep its notches are cut. */
function bigtopStar(px: number, py: number, r: number, rf: number): number {
  const k1x = 0.809016994375;
  const k1y = -0.587785252292;
  let x = Math.abs(px);
  let y = py;
  let d = 2 * Math.max(k1x * x + k1y * y, 0);
  x -= d * k1x;
  y -= d * k1y;
  d = 2 * Math.max(-k1x * x + k1y * y, 0);
  x -= d * -k1x;
  y -= d * k1y;
  x = Math.abs(x);
  y -= r;
  const bax = rf * -k1y;
  const bay = rf * k1x - 1;
  const h = Math.max(0, Math.min(r, (x * bax + y * bay) / (bax * bax + bay * bay)));
  const s = y * bax - x * bay;
  return Math.hypot(x - bax * h, y - bay * h) * (s > 0 ? 1 : s < 0 ? -1 : 0);
}

/**
 * The Big Top's floor (Big Top & Boardwalk, built 13 Dec 2026): the
 * circus ring seen from above, drawn cleanly. Fresh sawdust in one even
 * tan, raked smooth; three rings painted on it down the length of the
 * board, a three-ring circus, each a cream band between two thin navy
 * lines; the sawdust inside a ring a shade lighter than the sawdust
 * round it; a navy star with a gold edge in the middle ring and the
 * outline of a smaller one in each end ring; a thin navy line round
 * the whole floor a pace in from the kerb, and a small gold star in
 * each corner.
 *
 * Every shape is a ruled one with a clean, slightly soft edge, and the
 * sawdust is texture, not pattern: a fine grain and the odd shaving,
 * nothing that drifts or blotches. The six face colours and the dice's
 * own ivory have to read on it, so the tan is a good deal darker than
 * ivory and far duller than the Yellow face, and the only strong
 * colours are the kerb's own navy and cream, in thin shapes.
 *
 * Outside the tray: the tent's carpet, a deep plum woven in big
 * diamonds of two close tones, a gold thread between them and a small
 * gold star in the middle of every other one.
 */
function ringSawdust(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Diamonds: 32 units from point to point, so the 128-unit tile holds four each way and wraps.
    const u = (x + y) / 32;
    const v = (x - y) / 32;
    const iu = Math.floor(u);
    const iv = Math.floor(v);
    const fu = u - iu - 0.5;
    const fv = v - iv - 0.5;
    const odd = (((iu + iv) % 2) + 2) % 2 === 1;
    // The pile: a fine weave, the same everywhere, lying one way in one diamond and the other way in the next.
    const weave = Math.sin((odd ? x + y : x - y) * 1.9) * 0.5 + 0.5;
    const nap = noise(x * 1.3 + 3, y * 1.3 + 9, SIZE);
    let c = odd ? p.b : p.a;
    c = shade(c, 0.955 + weave * 0.045 + nap * 0.04);
    // The gold thread between the diamonds, with a darker line either side of it where the pile is cut.
    const edge = (0.5 - Math.max(Math.abs(fu), Math.abs(fv))) * 32 * 0.7071;
    c = mix(c, shade(p.b, 0.78), smoothstep(1.9, 0.9, edge) * 0.6);
    c = mix(c, mix(p.accent, p.a, 0.5), smoothstep(0.7, 0.3, edge) * 0.9);
    // A star woven into the middle of every other diamond, and a small stud in the others.
    const sx = (fu + fv) * 16;
    const sy = (fu - fv) * 16;
    let h = 0.5 + (weave - 0.5) * 0.05 + smoothstep(1.0, 0.4, edge) * 0.05;
    if (odd) {
      const sd = bigtopStar(sx, sy, 3.9, 0.45);
      c = mix(c, shade(p.b, 0.74), smoothstep(1.2, 0.5, sd) * 0.5);
      c = mix(c, mix(p.accent, p.a, 0.38), smoothstep(0.35, -0.35, sd));
      h += smoothstep(0.4, -0.4, sd) * 0.05;
    } else {
      const rd = Math.hypot(sx, sy);
      c = mix(c, shade(p.a, 0.76), smoothstep(2.2, 1.6, rd) * 0.5);
      c = mix(c, mix(p.accent, p.a, 0.5), smoothstep(1.4, 0.9, rd));
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  // Negative inside the playable board, 0 at the foot of the kerb.
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 2);
  const CREAM = p.accent;
  const NAVY: Rgb = [34, 48, 90];
  // Paler than the kerb's gold: on the deepened sawdust the darker gold was lost.
  const GOLD: Rgb = [222, 180, 88];

  // The three rings: where they are, how big, and how wide the painted band is.
  const END = 62;
  const ringY = dy < -37.3 ? -END : dy > 37.3 ? END : 0;
  const middle = ringY === 0;
  const R = middle ? 33 : 21;
  const BAND = middle ? 2.5 : 1.9;
  const rd = Math.hypot(dx, dy - ringY);

  // Sawdust: one tan inside a ring, a shade deeper round it. Richer than the plan's two colours as written,
  // which are nearly the dice's own ivory under the spotlights.
  // Deepened again in review (13 Dec 2026): measured in the home-screen picture the first tan stood only 37
  // from an ivory die in Lab; this one stands 45 or more, and is a warmer, fuller colour for it.
  const inside: Rgb = mix(shade(p.a, 0.7), [176, 124, 54], 0.5);
  const outside: Rgb = mix(shade(p.b, 0.66), [158, 108, 46], 0.5);
  let c = mix(inside, outside, smoothstep(R - 0.4, R + 0.4, rd));
  // A fine grain, and a shaving here and there: a short pale fleck, lying any way.
  const grain = noise(x * 2.7 + 11, y * 2.7 + 5, 512);
  const fine = hash(Math.floor(x * 2) + 3, Math.floor(y * 2) + 8);
  const sx = Math.floor(x / 2.5);
  const sy = Math.floor(y / 2.5);
  const lay = hash(sx + 31, sy + 17) * Math.PI;
  const px = x - (sx + 0.3 + hash(sx + 5, sy + 2) * 0.4) * 2.5;
  const py = y - (sy + 0.3 + hash(sx + 9, sy + 4) * 0.4) * 2.5;
  const along = px * Math.cos(lay) + py * Math.sin(lay);
  const across = -px * Math.sin(lay) + py * Math.cos(lay);
  const shaving = hash(sx + 1, sy + 7) > 0.62 ? smoothstep(0.75, 0.45, Math.abs(along)) * smoothstep(0.24, 0.1, Math.abs(across)) : 0;
  // Raked: the faintest rings round the middle of whichever ring this is. Outside the rings it is left plain:
  // raked along the board it was a floor of thin stripes.
  const rake = rd < R ? Math.sin(rd * 2.4) : 0;
  c = shade(c, 0.972 + grain * 0.036 + fine * 0.014 + rake * 0.007);
  c = mix(c, lift(c, 0.22), shaving * 0.5);
  let h = 0.5 + (grain - 0.5) * 0.03 + rake * 0.006 + shaving * 0.02;

  // A thin navy line round the floor, a pace in from the kerb.
  c = mix(c, NAVY, smoothstep(0.62, 0.3, Math.abs(inner + 4)) * 0.9);

  // The painted rings: a cream band between two thin navy lines.
  const ring = Math.abs(rd - R);
  if (ring < BAND + 1) {
    c = mix(c, NAVY, smoothstep(BAND + 0.3, BAND - 0.25, ring));
    c = mix(c, CREAM, smoothstep(BAND - 0.55, BAND - 1.05, ring) * 0.96);
    h += smoothstep(BAND + 0.3, BAND - 0.4, ring) * 0.035;
  }

  // The stars: a navy one edged in gold in the middle ring, the outline of a smaller one in each end ring,
  // each with one point toward the far end; and a thin gold line round the middle one.
  if (middle) {
    const sd = bigtopStar(dx, dy, 13, 0.46);
    if (sd < 1.6) {
      c = mix(c, GOLD, smoothstep(1.25, 0.75, sd));
      c = mix(c, NAVY, smoothstep(0.3, -0.25, sd));
    }
    c = mix(c, GOLD, smoothstep(0.6, 0.25, Math.abs(rd - 20.5)) * 0.85);
  } else {
    const sd = bigtopStar(dx, dy - ringY, 8.5, 0.46);
    c = mix(c, NAVY, smoothstep(0.75, 0.35, Math.abs(sd + 0.4)) * 0.92);
  }
  // A small gold star in each corner, inside the line.
  const cx = Math.abs(dx) - (TRAY_W / 2 - RIM - 9.5);
  const cy = Math.abs(dy) - (TRAY_H / 2 - RIM - 9.5);
  if (Math.abs(cx) < 5 && Math.abs(cy) < 5) {
    const sd = bigtopStar(cx * (dx < 0 ? -1 : 1), cy * (dy < 0 ? -1 : 1), 3.6, 0.46);
    c = mix(c, GOLD, smoothstep(0.3, -0.25, sd));
  }

  // The kerb's shadow along its foot.
  c = mix(c, shade(c, 0.8), smoothstep(-3.0, 0, inner) * 0.5);
  SIDE.h = h;
  return c;
}
/**
 * The Seaside Fair's floor (Big Top & Boardwalk, built 13 Dec 2026): a
 * games court painted on the pier. The boards are laid in herringbone
 * and painted a sea teal, two close tones by the way a board runs, with
 * a dark seam between every pair and the grain showing through the
 * paint. On them, in thin cream lines: a border a pace in from the
 * railing with a quarter fan in each corner, a big beach ball in the
 * middle (its ring, six curved seams and a cap), and a starfish toward
 * each end. The panels of the ball are told apart by tone only, so the
 * floor stays one calm teal under the dice; a thin coral line runs
 * inside the border and round the ball.
 *
 * The plan's floor is the pale pier boards. Those are nearly the dice's
 * own ivory, so they are the deck outside the railing instead, and this
 * teal is a good deal darker than the dice and far duller than the
 * Green and Blue faces.
 *
 * Outside the tray: the pier's deck, sun-bleached planks laid across
 * it in the plan's two colours, butt joints staggered, two nail heads
 * at every board end.
 */
function pierCourt(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Planks across the pier: 6.4 units wide, twenty to the tile; lengths of 64, staggered row by row.
    const W = 6.4;
    const row = Math.floor(y / W);
    const fy = y / W - row;
    const r = ((row % 20) + 20) % 20;
    const off = Math.floor(hash(r + 3, 71) * 8) * 8;
    const lx = (((x + off) % 64) + 64) % 64;
    const board = Math.floor((x + off - lx) / 64 + 0.5);
    const id = hash(r * 7 + 1, (((board % 2) + 2) % 2) * 13 + 5);
    let c = mix(p.a, p.b, id);
    // Grain along the board, and a slow change of tone along its length.
    const grain = noise(x * 0.25 + r * 3.1, y * 2.5, 32);
    const streak = noise(x * 0.0625 + r * 5.3, y * 0.3125 + 9, 8);
    c = shade(c, 0.955 + grain * 0.05 + streak * 0.045);
    // The seam between boards, and the butt joint at each end.
    const seam = Math.min(fy, 1 - fy) * W;
    const butt = Math.min(lx, 64 - lx);
    const gap = Math.max(smoothstep(0.55, 0.15, seam), smoothstep(0.45, 0.12, butt));
    c = mix(c, shade(p.b, 0.56), gap * 0.85);
    // The lit edge of each board, just inside the seam on the side the sun is on.
    c = mix(c, lift(c, 0.2), smoothstep(1.3, 0.7, fy * W) * (1 - gap) * 0.35);
    // Two nail heads at each end of a board.
    const nx = Math.min(Math.abs(lx - 2.6), Math.abs(lx - 61.4));
    const ny = Math.min(Math.abs(fy * W - 1.7), Math.abs(fy * W - 4.7));
    const nail = smoothstep(0.62, 0.3, Math.hypot(nx, ny));
    c = mix(c, shade(p.b, 0.48), nail * 0.8);
    SIDE.h = 0.5 - gap * 0.2 + (grain - 0.5) * 0.03 - nail * 0.05;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  // Negative inside the playable board, 0 at the foot of the railing.
  const inner = roundRect(dx, dy, TRAY_W / 2 - RIM, TRAY_H / 2 - RIM, 2);

  // Herringbone: boards 5.5 units wide and four times as long, laid on the diagonal.
  const W = 5.5;
  const N = 4;
  const u = (dx + dy) * 0.70710678 / W + 400;
  const v = (dx - dy) * 0.70710678 / W + 400;
  const iu = Math.floor(u);
  const iv = Math.floor(v);
  const m = (((iu - iv) % (N * 2)) + N * 2) % (N * 2);
  let along: number;
  let across: number;
  let id: number;
  const lying = m < N;
  if (lying) {
    along = (u - (iu - m)) / N;
    across = v - iv;
    id = hash(iu - m, iv);
  } else {
    const k = N * 2 - 1 - m;
    along = (v - (iv - k)) / N;
    across = u - iu;
    id = hash(iu + 57, iv - k + 31);
  }
  let c = lying ? p.a : p.b;
  // No two boards took the paint quite alike; the grain runs along each.
  const gx = lying ? u : v;
  const gy = lying ? v : u;
  const grain = noise(gx * 1.3 + id * 40, gy * 9 + id * 17, 512);
  const fine = noise(gx * 4 + 7, gy * 22 + 3, 512);
  c = shade(c, 0.95 + id * 0.07 + (grain - 0.5) * 0.05 + (fine - 0.5) * 0.025);
  // The seams: a dark line between boards, a paler lip on the lit side of it.
  const seamAcross = Math.min(across, 1 - across) * W;
  const seamAlong = Math.min(along, 1 - along) * W * N;
  const seam = Math.min(seamAcross, seamAlong);
  const gap = smoothstep(0.5, 0.16, seam);
  let h = 0.5 + (grain - 0.5) * 0.025 - gap * 0.16;

  // The paint: cream lines, a coral accent, and panels told apart by tone alone.
  const CREAM: Rgb = shade(p.accent, 0.9);
  const CORAL: Rgb = [214, 132, 118];
  let line = 0;
  let accent = 0;
  let panel = 0;

  // The border, and a thin coral line inside it.
  line = Math.max(line, smoothstep(1.25, 0.75, Math.abs(inner + 6)));
  accent = Math.max(accent, smoothstep(0.7, 0.35, Math.abs(inner + 9.6)));

  // (The first build also painted a quarter fan in each corner. With the border, the ball and the two
  // starfish that was five kinds of cream line on one floor, and the corners are where dice pile up:
  // the fans were taken out so the court is calm.)

  // The beach ball: a ring, six seams that curl a little as they run out, and a cap.
  {
    const rr = Math.hypot(dx, dy);
    const R = 27;
    if (rr < R + 4) {
      line = Math.max(line, smoothstep(1.25, 0.75, Math.abs(rr - R)));
      accent = Math.max(accent, smoothstep(0.7, 0.35, Math.abs(rr - (R + 2.9))));
      if (rr < R) {
        const a = Math.atan2(dy, dx) + rr * 0.022 + 0.3;
        const t = (a / (Math.PI * 2)) * 6;
        const cell = t - Math.floor(t);
        const k = ((Math.floor(t) % 6) + 6) % 6;
        if (rr > 5.2) {
          const d = Math.min(cell, 1 - cell) * ((Math.PI * 2) / 6) * rr;
          line = Math.max(line, smoothstep(1.0, 0.55, d));
          panel = k % 2 === 0 ? 0.6 : -0.4;
        } else {
          panel = 0.6;
        }
        line = Math.max(line, smoothstep(1.0, 0.55, Math.abs(rr - 5.2)));
        accent = Math.max(accent, smoothstep(1.5, 1.1, rr));
      }
    }
  }

  // A starfish toward each end, one arm pointing down the board.
  {
    const sy = dy - (dy < 0 ? -60 : 60);
    const rr = Math.hypot(dx, sy);
    if (rr < 15) {
      const a = Math.atan2(dx, sy * (dy < 0 ? -1 : 1));
      const arm = 0.5 + 0.5 * Math.cos(a * 5);
      const edge = 3.6 + 8.4 * arm * arm * arm;
      const d = rr - edge;
      line = Math.max(line, smoothstep(0.95, 0.5, Math.abs(d) * (0.45 + 0.55 * arm)));
      if (d < 0) panel = 0.55;
      accent = Math.max(accent, smoothstep(0.9, 0.55, rr));
    }
  }

  // Panels: the same paint a shade lighter or deeper. Lines: cream, a coat proud of the boards, thinned
  // at every seam where the brush skipped.
  c = panel > 0 ? mix(c, lift(c, 0.3), panel * 0.42) : shade(c, 1 + panel * 0.2);
  c = mix(c, shade(c, 0.6), gap * 0.9);
  const worn = 0.86 + 0.14 * fine;
  c = mix(c, CORAL, accent * 0.85 * worn * (1 - gap * 0.55));
  c = mix(c, CREAM, line * 0.94 * worn * (1 - gap * 0.55));
  h += line * 0.03;

  // The railing's shadow along its foot.
  c = mix(c, shade(c, 0.78), smoothstep(-3.2, 0, inner) * 0.5);
  SIDE.h = h;
  return c;
}

/**
 * The Speedway's floor (coin shop, built 14 Dec 2026): the start
 * straight of a toy race track, seen from above. Smooth slate tarmac in
 * one even tone; a rumble strip of coral and white blocks all the way
 * round it, wider in the corners, where the track's edge is rounded; a
 * thin white line a pace inside that; a chequered finish line across
 * the middle; a start grid painted toward the line from each end (open
 * boxes in two staggered columns), and a broken white line down the
 * middle between them.
 *
 * Every shape is ruled, with a clean, slightly soft edge, and the
 * tarmac is texture, not pattern: a fine even grain. It is a good deal
 * darker than the dice's ivory and has almost no colour of its own, so
 * all six face colours read on it; the only strong colour is the
 * kerb's coral, and that is under the walls' feet.
 *
 * Outside the tray: the infield's grass, mown in big squares of two
 * close greens, the blades lying one way in one square and the other
 * way in the next.
 */
function speedwayTarmac(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Squares 32 units across: the 128-unit tile holds four each way and wraps.
    const iu = Math.floor(x / 32);
    const iv = Math.floor(y / 32);
    const odd = (((iu + iv) % 2) + 2) % 2 === 1;
    const fu = x / 32 - iu - 0.5;
    const fv = y / 32 - iv - 0.5;
    // The mower's passes: soft bands four units wide, along the square's own way, and the blades themselves.
    const across = odd ? x : y;
    const along = odd ? y : x;
    const pass = Math.sin((across / 4) * Math.PI * 2) * 0.5 + 0.5;
    const blade = hash(Math.floor(across * 2.5) + 11, Math.floor(along / 2.5) + 5);
    const nap = noise(x * 1.5 + 3, y * 1.5 + 9, SIZE * 1.5);
    let c = odd ? p.b : p.a;
    c = shade(c, 0.95 + pass * 0.05 + blade * 0.04 + nap * 0.035);
    // Where one square meets the next the mower turned: a slightly deeper line.
    const edge = (0.5 - Math.max(Math.abs(fu), Math.abs(fv))) * 32;
    c = mix(c, shade(p.b, 0.86), smoothstep(1.1, 0.3, edge) * 0.45);
    SIDE.h = 0.5 + (pass - 0.5) * 0.04 + (blade - 0.5) * 0.03;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  // The track's edge: the playable board with its corners rounded. Negative inside.
  const CORNER = 9;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  const inner = roundRect(dx, dy, HX, HY, CORNER);
  const WHITE = p.accent;
  // The kerb's paint is a salmon, paler and pinker than the coral of the tires: this is the one colour on
  // the floor a dice lies beside, and the tires' coral is only 27 from the Red face in Lab. This is 41 and 49
  // from Red and Orange.
  const CORAL: Rgb = [232, 143, 123];
  // The grid and the middle line are old paint, worn greyer than the edge line and the finish line: twelve
  // bright boxes the size of a dice were the busiest thing on the board, and the colour of a dice.
  const WORN = 0.7;

  // Tarmac: one tone, a fine even grain in it.
  const grain = noise(x * 2.3 + 11, y * 2.3 + 5, 512);
  const fine = hash(Math.floor(x * 2) + 3, Math.floor(y * 2) + 8);
  let c = shade(p.a, 0.965 + grain * 0.045 + fine * 0.025);
  let h = 0.5 + (grain - 0.5) * 0.03 + (fine - 0.5) * 0.012;

  // The finish line: two rows of squares right across, a thin white line either side of it.
  const SQ = (HX * 2) / 20;
  if (ay < SQ + 1.6 && inner < -8.2) {
    const col = Math.floor((dx + HX) / SQ);
    const row = dy < 0 ? 0 : 1;
    const light = (col + row) % 2 === 0;
    const cx = (dx + HX) / SQ - col - 0.5;
    const cy = ay / SQ - 0.5;
    const inSquare = smoothstep(0.5, 0.46, Math.max(Math.abs(cx), Math.abs(cy)));
    const band = smoothstep(SQ + 0.15, SQ - 0.15, ay);
    const dark = shade(p.b, 0.72);
    c = mix(c, light ? mix(dark, WHITE, 0.25 + 0.67 * inSquare) : dark, band);
    c = mix(c, WHITE, smoothstep(0.55, 0.25, Math.abs(ay - SQ - 0.75)) * 0.94);
    h += band * (light ? 0.03 : 0.012);
  }

  // The start grid: open boxes, their closed end toward the line, in two staggered columns; turned round for the far half.
  const side = dy < 0 ? -dx : dx;
  const column = side < 0 ? -15 : 15;
  const first = side < 0 ? 21 : 31;
  const k = Math.floor((ay - first + 6) / 20);
  if (k >= 0 && k < 3) {
    const d0 = first + k * 20;
    const u = Math.abs(side - column);
    const v = ay - d0;
    const bar = smoothstep(0.85, 0.5, Math.abs(v)) * smoothstep(9.3, 9.0, u);
    const leg = smoothstep(0.85, 0.5, Math.abs(u - 8.4)) * smoothstep(-0.6, -0.3, v) * smoothstep(7.6, 7.2, v);
    const line = Math.max(bar, leg);
    c = mix(c, WHITE, line * WORN);
    h += line * 0.03;
  }
  // The broken line down the middle, between the boxes and well short of the finish line.
  if (ax < 1.4 && ay > 13 && ay < 80) {
    const dash = ((ay - 13) % 12) / 12;
    const line = smoothstep(0.75, 0.42, ax) * smoothstep(0.0, 0.03, dash) * smoothstep(0.55, 0.52, dash);
    c = mix(c, WHITE, line * (WORN - 0.12));
    h += line * 0.025;
  }

  // The thin white line along the track's edge.
  const edgeLine = smoothstep(0.7, 0.36, Math.abs(inner + 8.6));
  c = mix(c, WHITE, edgeLine * 0.93);
  h += edgeLine * 0.03;

  // The rumble strip: coral and white blocks by turns, counted round the track from the middle of each side.
  if (inner > -6.2) {
    const kx = ax - (HX - CORNER);
    const ky = ay - (HY - CORNER);
    const ARC = 9;
    let s: number;
    if (ky <= 0) s = ay;
    else if (kx <= 0) s = HY - CORNER + ARC + (HX - CORNER - ax);
    else s = HY - CORNER + (Math.atan2(ky, kx) / (Math.PI / 2)) * ARC;
    const LEN = 6;
    const t = (s + LEN / 2) / LEN;
    const block = Math.floor(t);
    const f = t - block;
    // A dark seam between one block and the next, and each block a little domed: it is a rumble strip.
    const seam = smoothstep(0.045, 0.0, Math.min(f, 1 - f));
    const kerb = smoothstep(-5.6, -5.2, inner);
    let paint = block % 2 === 0 ? CORAL : WHITE;
    paint = shade(paint, 0.955 + grain * 0.05 + Math.sin(f * Math.PI) * 0.04);
    paint = mix(paint, shade(paint, 0.72), seam * 0.6);
    // A dark line where the strip meets the tarmac.
    c = mix(c, shade(p.b, 0.7), smoothstep(-6.2, -5.7, inner) * 0.7);
    c = mix(c, paint, kerb);
    h += kerb * (0.05 + Math.sin(f * Math.PI) * 0.05 - seam * 0.05);
    // Under the walls themselves: the darker tarmac the barriers stand on.
    const under = smoothstep(0.3, 0.9, inner);
    c = mix(c, shade(p.b, 0.93 + grain * 0.06), under);
    h = h * (1 - under) + 0.5 * under;
  }

  // The barrier's shadow along its foot.
  c = mix(c, shade(c, 0.8), smoothstep(-3.0, 0, inner) * (1 - smoothstep(0.3, 0.9, inner)) * 0.45);
  SIDE.h = h;
  return c;
}

/**
 * The Treehouse's floor (coin shop, built 14 Dec 2026): the deck of a
 * clubhouse built round the trunk of a big oak. Honey boards laid ring
 * inside ring, each ring running along the wall it is nearest and
 * mitred where two meet, so the joints make one clean line from every
 * corner in to the middle; no other deck in the game is laid that way
 * (the Lighthouse's planks go straight across under a navy border, the
 * Lotus Pond's teak runs the length of the board, the Seaside Fair's
 * is herringbone under paint). A band of forest-green paint goes round
 * the edge with a rope laid along the inside of it, and the club's
 * badge is painted in the middle in cream and the same green: an acorn
 * (its cup green, its nut a paler stain of the wood with a cream line
 * round it) in a double ring, with one oak leaf toward each end.
 *
 * The boards differ from one another only a little and only in value,
 * every seam is a thin ruled line, and the wood is a deep honey: a
 * good deal darker than the dice's ivory, browner and duller than the
 * Orange and Yellow faces. The green is far darker than the Green face.
 *
 * Outside the tray there is no ground at all: it is the crown of the
 * oak from above. Leaves lie in three layers, each leaf a pointed blade
 * with a midrib and a lit and a shaded half, the lower layers darker
 * and bluer, with the dark of the tree showing between them and a soft
 * dapple of sun over the lot.
 */
function clubDeck(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const sun = noise(x / 20 + 3, y / 20 + 7, SIZE / 20);
    const deep = noise(x / 5 + 1, y / 5 + 4, SIZE / 5);
    // The dark of the tree, down between the leaves.
    let c: Rgb = shade(p.b, 0.34 + deep * 0.14);
    let h = 0.3;
    const CELL = 8;
    const N = SIZE / CELL;
    for (let layer = 0; layer < 3; layer++) {
      // Each layer's grid is slid over from the one below, so the leaves do not line up.
      const ox = x + layer * 2.9 + 1.3;
      const oy = y + layer * 4.7 + 2.1;
      const ix = Math.floor(ox / CELL);
      const iy = Math.floor(oy / CELL);
      const keep = layer === 0 ? 0.04 : layer === 1 ? 0.14 : 0.36;
      for (let gy = -1; gy <= 1; gy++) {
        for (let gx = -1; gx <= 1; gx++) {
          const cx = ix + gx;
          const cy = iy + gy;
          const wx = ((cx % N) + N) % N;
          const wy = ((cy % N) + N) % N;
          const id = hash(wx + layer * 37 + 5, wy + layer * 19 + 11);
          if (id < keep) continue;
          const px = ox - (cx + 0.5 + (hash(wx + 71, wy + layer * 7 + 3) - 0.5) * 0.7) * CELL;
          const py = oy - (cy + 0.5 + (hash(wx + layer * 13 + 9, wy + 53) - 0.5) * 0.7) * CELL;
          const half = 4.5 + hash(wx + 23, wy + layer * 5 + 61) * 1.5;
          if (Math.abs(px) > half + 1.6 || Math.abs(py) > half + 1.6) continue;
          const turn = hash(wx + layer * 3 + 41, wy + 29) * Math.PI * 2;
          const cs = Math.cos(turn);
          const sn = Math.sin(turn);
          const u = (px * cs + py * sn) / half;
          const v = -px * sn + py * cs;
          if (u < -1.3 || u > 1.3) continue;
          // A pointed blade, fatter toward its stalk.
          const wide = half * 0.46 * (1 - u * u) * (1 - 0.22 * u);
          const out = Math.abs(v) - Math.max(wide, 0);
          const inU = Math.abs(u) < 1 ? 1 : 0;
          // What it shades: everything under it, for a finger's width round it.
          const halo = smoothstep(1.5, 0, out + (1 - inU) * 3);
          c = shade(c, 1 - halo * 0.42);
          if (out > 0.25 || !inU) continue;
          const on = smoothstep(0.25, -0.15, out);
          // Its own green: the lower the layer the darker and bluer; one in six on top is a yellower new leaf.
          const tone = hash(wx + 7, wy + layer * 29 + 2);
          let leaf: Rgb = layer === 0 ? mix(p.b, p.a, 0.15 + tone * 0.4) : layer === 1 ? mix(p.b, p.a, 0.5 + tone * 0.5) : mix(p.a, p.accent, 0.12 + tone * 0.5);
          if (layer === 2 && tone > 0.84) leaf = mix(p.accent, [196, 204, 96], 0.5);
          if (layer === 0) leaf = mix(leaf, [30, 74, 66], 0.25);
          // The half that faces the light is brighter than the other, and the midrib is a pale line.
          const facing = -sn * LIGHT_X + cs * LIGHT_Y;
          const lit = (v > 0 ? facing : -facing) * 0.11;
          const rib = smoothstep(0.34, 0.1, Math.abs(v)) * smoothstep(1, 0.8, Math.abs(u));
          const veins = smoothstep(0.75, 1, Math.abs(Math.sin((u * 3.2 - Math.abs(v) / half * 2.4) * Math.PI))) * 0.05;
          leaf = shade(leaf, 0.93 + lit + 0.1 * sun - veins - smoothstep(-0.6, 0.2, out) * 0.16);
          leaf = mix(leaf, lift(leaf, 0.3), rib * 0.55);
          c = mix(c, leaf, on);
          h = h * (1 - on) + (0.42 + layer * 0.12 + rib * 0.05 + lit * 0.4) * on;
        }
      }
    }
    // The dapple: where the sun gets through, everything is a little warmer and brighter.
    c = mix(shade(c, 0.9), mix(c, [236, 226, 140], 0.1), smoothstep(0.35, 0.75, sun));
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  const inner = roundRect(dx, dy, HX, HY, 2.5);
  const GREEN: Rgb = [44, 88, 60];
  const CREAM = p.accent;

  // The boards: ring inside ring. `e` is how far in from the wall; a board runs along `s`.
  const ex = HX - ax;
  const ey = HY - ay;
  const along = ex < ey;
  const e = along ? ex : ey;
  const PW = HX / 8;
  const ring = Math.floor(e / PW);
  const v = e - ring * PW;
  const side = along ? (dx < 0 ? 0 : 1) : dy < 0 ? 2 : 3;
  const s = along ? dy : dx;
  // Each ring cuts its boards at its own places.
  const len = 34 + hash(ring + 3, side * 7 + 1) * 18;
  const start = s + 400 + hash(ring * 5 + 11, side + 2) * len;
  const k = Math.floor(start / len);
  const u = start - k * len;
  const id = hash(ring * 7 + k * 13 + side * 3, ring * 3 - k * 5 + side * 17);
  let c: Rgb = mix(p.a, p.b, 0.22 + 0.56 * id);
  let h = 0.52;

  // Grain, running the length of the board, and a knot in one board in six.
  const gu = along ? y : x;
  const gv = along ? x : y;
  const grain = noise(gu * 0.13 + id * 37, gv * 1.7 + id * 11 + side * 5, 64);
  const fine = noise(gu * 0.5 + id * 9, gv * 4.1 + 3, 64);
  let wood = 0.95 + grain * 0.085 + fine * 0.025;
  if (hash(k + 3 + side, ring + 41) > 0.84) {
    const ku = len * (0.2 + 0.6 * hash(k + 8, ring + 2 + side));
    const kv = PW * (0.36 + 0.28 * hash(k + 1, ring + 9));
    const d = Math.hypot((u - ku) / 1.5, (v - kv) / 0.9);
    wood -= smoothstep(1, 0.4, d) * 0.16;
  }

  // The paint. It sits a little differently on each board, never patchy.
  const coat = 0.84 + 0.12 * id;
  // The band round the edge, and the club's badge in the middle.
  const band = smoothstep(-6.5, -6.1, inner) - smoothstep(-2.6, -2.2, inner);
  c = mix(c, GREEN, band * coat);
  const r = Math.hypot(dx, dy);
  let paint = band * 0.4;
  if (r < 25) {
    // Two rings.
    const ringOut = smoothstep(1.0, 0.6, Math.abs(r - 22.4));
    const ringIn = smoothstep(0.5, 0.2, Math.abs(r - 19.6));
    c = mix(c, GREEN, ringOut * coat);
    c = mix(c, CREAM, ringIn * coat * 0.92);
    // The acorn: its cup toward the far end, its point toward the player.
    const nutD = Math.hypot(dx / 6.9, (dy + 3.4) / 9.6);
    const tip = Math.hypot(dx, dy + 12.9) < 1.1 ? 1 : 0;
    const nut = Math.max(smoothstep(1.03, 0.97, nutD) * (dy < 3 ? 1 : 0), tip);
    const cupD = Math.hypot(dx / 8.5, (dy - 2.2) / 6.6);
    const cup = smoothstep(1.03, 0.97, cupD) * smoothstep(1.5, 1.9, dy);
    const stem = smoothstep(1.15, 0.8, Math.abs(dx - (dy - 8.4) * 0.22)) * smoothstep(8.0, 8.4, dy) * smoothstep(12.6, 12.2, dy);
    // The cup is cut in scales: a lattice of fine cream lines.
    const lattice = Math.min(Math.abs(((dx + dy) / 2.3 % 1 + 1) % 1 - 0.5), Math.abs(((dx - dy) / 2.3 % 1 + 1) % 1 - 0.5));
    // A soft shine down the nut's left shoulder, in the wood's own colour.
    const shine = smoothstep(1, 0.3, Math.hypot((dx + 2.9) / 1.2, (dy + 2.4) / 4.6));
    // The nut is a stain, not a coat of cream: a paler honey than the boards, so a dice lying on it still reads.
    c = mix(c, mix(lift(p.a, 0.12), CREAM, 0.2), nut * coat);
    c = mix(c, CREAM, nut * shine * 0.5);
    c = mix(c, GREEN, Math.max(cup, stem) * coat);
    c = mix(c, CREAM, cup * smoothstep(0.1, 0.03, lattice) * smoothstep(0.98, 0.9, cupD) * 0.62);
    // A thin green line round the nut, so it holds its shape on the wood.
    c = mix(c, CREAM, smoothstep(0.075, 0.035, Math.abs(nutD - 0.955)) * (dy < 2.4 ? 1 : 0) * coat * 0.9);
    paint = Math.max(paint, ringOut * 0.4, nut, cup);
  }
  // An oak leaf toward each end, its stalk toward the badge: lobed, with a midrib left in bare wood.
  const ly = ay - 54;
  if (Math.abs(ly) < 16 && ax < 11) {
    // Tipped a little, the far one one way and the near one the other.
    const far = dy > 0 ? 1 : -1;
    const lx = dx * 0.966 + far * ly * 0.259;
    const lt = (ly * 0.966 - far * dx * 0.259 + 10) / 23;
    if (lt > 0 && lt < 1) {
      const lobes = 0.74 + 0.26 * Math.cos(lt * Math.PI * 7);
      const wide = 6.6 * Math.pow(Math.sin(Math.PI * Math.pow(lt, 0.8)), 0.7) * lobes + 0.5;
      const leaf = smoothstep(0.25, -0.2, Math.abs(lx) - wide);
      const rib = smoothstep(0.55, 0.3, Math.abs(lx)) * smoothstep(0.96, 0.9, lt);
      const vein = smoothstep(0.4, 0.2, Math.abs(((lt * 3.5 - Math.abs(lx) * 0.075) % 1 + 1) % 1 - 0.5) * 2.6) * smoothstep(wide, wide - 1.4, Math.abs(lx));
      c = mix(c, GREEN, leaf * (1 - rib) * (1 - vein * 0.55) * coat);
      paint = Math.max(paint, leaf * 0.5);
    } else if (lt > -0.17 && lt <= 0) {
      // Its stalk.
      c = mix(c, GREEN, smoothstep(0.55, 0.3, Math.abs(lx)) * coat);
    }
  }
  c = shade(c, wood);
  h += paint * 0.02;

  // The seams: a thin dark line between one ring and the next, a finer one where two boards butt, and the mitres.
  const seam = Math.min(v, PW - v);
  const line = smoothstep(0.34, 0.1, seam);
  const butt = smoothstep(0.26, 0.08, Math.min(u, len - u));
  const mitre = smoothstep(0.3, 0.1, Math.abs(ex - ey) * 0.7071) * (Math.min(ex, ey) < HX ? 1 : 0);
  const gap = Math.max(line, butt * 0.8, mitre);
  c = mix(c, shade(p.b, 0.5), gap * 0.72);
  // The edge of each board that faces the light is a hair brighter.
  c = shade(c, 1 + smoothstep(0.9, 0.4, seam) * (1 - line) * 0.035);
  h -= gap * 0.2;
  // Nails: a pair at every butt end.
  const endD = Math.min(u - 1.4, len - 1.4 - u);
  const across = Math.min(Math.abs(v - PW * 0.27), Math.abs(v - PW * 0.73));
  const nail = smoothstep(0.42, 0.22, Math.hypot(endD, across));
  c = mix(c, shade(p.b, 0.55), nail * 0.5);

  // The rope, laid along the inner edge of the band: pale hemp, twisted, a shadow under it.
  const rd = inner + 8.1;
  const ropeS = inner > -HX ? (ex < ey ? dy * (dx < 0 ? 1 : -1) : dx * (dy < 0 ? -1 : 1)) : 0;
  const lay = Math.sin((ropeS + rd * 0.9) * 2.6);
  const rope = smoothstep(0.95, 0.7, Math.abs(rd));
  c = mix(c, shade(c, 0.68), smoothstep(1.7, 0.9, Math.abs(rd + 0.35)) * (1 - rope) * 0.6);
  const hemp: Rgb = shade([222, 202, 150], 0.86 + 0.14 * (lay * 0.5 + 0.5) - 0.1 * Math.abs(rd) + 0.05 * (rd < 0 ? 1 : -1));
  c = mix(c, hemp, rope);
  c = mix(c, shade(hemp, 0.7), rope * smoothstep(0.75, 1, -lay) * 0.5);
  h += rope * (0.1 + 0.04 * lay) * (1 - Math.abs(rd) * 0.6);

  // Under the railing: its dark sill; and the railing's shadow along its foot.
  const under = smoothstep(0.2, 0.8, inner);
  c = mix(c, shade(p.b, 0.62 + grain * 0.08), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.78), smoothstep(-2.6, 0, inner) * (1 - under) * 0.5);
  SIDE.h = h;
  return c;
}

/**
 * The Campsite's floor (coin shop, built 14 Dec 2026): the camp blanket,
 * spread on the ground. A dark woven plaid, forest green crossed with
 * navy the way a Black Watch blanket is, so that where a green band
 * crosses a green band it is green, navy on navy is navy and the rest
 * is the two woven together; one thin cream thread down the middle of
 * every green band and one of old gold down every navy one. A hem all
 * the way round with a cream blanket stitch along it, a fringe of
 * cream tassels at each end, and a round navy patch sewn in the
 * middle with a pine tree on it and two stars.
 *
 * It is a dark, quiet cloth: the two colours of the plaid are close in
 * value, the threads through it are a pencil line, and nothing in the
 * field is paler than mid grey, so ivory dice and all six face colours
 * stand off it. The green is far darker and duller than the Green
 * face and the navy far darker than the Blue one. (The Tartan dice are
 * claret with ink lines; this has no red in it at all.)
 *
 * Outside the tray: the forest floor at dusk. Moss in two close
 * greens, and lying on it sprays of dry pine needles, flat stones lit
 * on the side that faces the light, rosettes of clover and the odd
 * pine cone, each in its own square so that none is cut by another.
 */
function campBlanket(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  const CREAM: Rgb = [236, 224, 196];
  if (!tray) {
    // Big soft shapes only: the ground is painted far more coarsely than the board, and anything small on it
    // is a smudge. What is small and crisp out here is built, not painted (campsiteBoard.tsx, floorParts).
    const broad = fbm(x, y, SIZE);
    const drift = noise(x / 16 + 7, y / 16 + 2, SIZE / 16);
    const fine = noise(x / 2 + 5, y / 2 + 3, SIZE / 2);
    const grain = hash(Math.floor(x * 1.5) + 7, Math.floor(y * 1.5) + 13);
    // Moss, and where the needles have drifted under the pines a carpet of them, warm and brown.
    // Soft edged and never the whole way to brown: at a harder edge and full strength the carpet read as
    // patches of mud from the game's camera (review, 14 Dec 2026).
    const carpet = smoothstep(0.44, 0.8, broad * 0.5 + drift * 0.5) * 0.55;
    let c = mix(p.a, p.b, carpet);
    // Cushions of paler moss in the green, eight units or so across, soft edged.
    const CELL = 16;
    const N = SIZE / CELL;
    const ix = ((Math.floor(x / CELL) % N) + N) % N;
    const iy = ((Math.floor(y / CELL) % N) + N) % N;
    const lx = x - Math.floor(x / CELL) * CELL - (8 + (hash(ix + 31, iy + 7) - 0.5) * 6);
    const ly = y - Math.floor(y / CELL) * CELL - (8 + (hash(ix + 5, iy + 43) - 0.5) * 6);
    const size = 3.2 + hash(ix + 19, iy + 29) * 1.8;
    const cushion = hash(ix * 3 + 11, iy * 5 + 17) < 0.55 ? smoothstep(size, size * 0.45, Math.hypot(lx, ly * 1.25)) : 0;
    c = mix(c, lift(mix(p.a, [104, 158, 110], 0.55), 0.04), cushion * (1 - carpet) * 0.6);
    // The needles lie every way: a fine streak in the carpet, in the accent the theme gives.
    const streak = hash(Math.floor((x + y) * 0.9) + 3, Math.floor((x - y) * 0.35) + 11);
    c = mix(c, p.accent, carpet * streak * 0.22);
    c = shade(c, 0.94 + fine * 0.09 + grain * 0.03);
    SIDE.h = 0.5 + (fine - 0.5) * 0.05 + cushion * (1 - carpet) * 0.05;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  /** How far in from the foot of the long walls and of the end walls. */
  const ex = HX - ax;
  const ey = HY - ay;
  const wool = noise(x * 1.7 + 3, y * 1.7 + 9, 512);
  const nub = hash(Math.floor(x * 2) + 5, Math.floor(y * 2) + 2);

  // The ground the blanket lies on, which shows under the walls, along the sides and between the tassels.
  const earth = shade(mix(shade(p.a, 0.5), [78, 60, 44], 0.55), 0.9 + wool * 0.16);
  /** Where the cloth itself stops: a finger short of the long walls, and well short of the end walls, where the fringe is. */
  const SIDE_GAP = 1.3;
  const END_GAP = 5.4;
  const cloth = Math.min(ex - SIDE_GAP, ey - END_GAP);

  let c: Rgb = earth;
  let h = 0.44 + (wool - 0.5) * 0.04;

  // The fringe at each end: a knot at the hem and a tassel hanging out from it, every unit and a half.
  if (ey < END_GAP + 0.4 && ey > 0.4 && ex > SIDE_GAP + 0.3) {
    const PITCH = 1.6;
    const k = Math.floor((dx + HX) / PITCH);
    const f = (dx + HX) / PITCH - k - 0.5;
    const len = 3.5 + hash(k + 3, dy < 0 ? 17 : 41) * 0.9;
    const out = END_GAP - ey;
    const sway = (hash(k + 11, dy < 0 ? 5 : 9) - 0.5) * 0.16 * out;
    const strand = smoothstep(0.31, 0.2, Math.abs(f * PITCH - sway) / PITCH) * smoothstep(len, len - 0.5, out) * smoothstep(-0.4, 0.0, out);
    const tone = 0.86 + hash(k + 29, 3) * 0.14 - (out / len) * 0.06;
    c = mix(c, shade(c, 0.62), smoothstep(0.42, 0.25, Math.abs(f * PITCH - sway - 0.22) / PITCH) * smoothstep(len, len - 0.5, out) * smoothstep(-0.2, 0.2, out) * 0.5);
    c = mix(c, shade(CREAM, tone), strand);
    h += strand * 0.05;
  }

  if (cloth > 0) {
    // The plaid. A sett of twenty-six units: a wide green band, a narrow navy, a narrow green, a wide navy.
    const SETT = 26;
    const band = (t: number): number => {
      const s = ((t % SETT) + SETT) % SETT;
      // 1 is green, 0 is navy; each edge a third of a unit soft, which is one thread.
      return smoothstep(0, 0.35, s) * smoothstep(9.35, 9, s) + smoothstep(13, 13.35, s) * smoothstep(17.35, 17, s);
    };
    const pin = (t: number, at: number, w: number): number => {
      const s = ((t % SETT) + SETT) % SETT;
      return smoothstep(w, w * 0.45, Math.abs(s - at));
    };
    // Counted from the middle of the board both ways, so the cloth is the same at both sides and both ends.
    const tu = ax + 4.5;
    const tv = ay + 4.5;
    const gu = band(tu);
    const gv = band(tv);
    const NAVY = mix(p.b, p.a, 0.1);
    const GREEN = p.a;
    const GOLD: Rgb = [176, 142, 78];
    const warp = mix(NAVY, GREEN, gu);
    const weft = mix(NAVY, GREEN, gv);
    // Twill: the warp shows, then the weft, along a diagonal three units from rib to rib.
    const rib = Math.sin(((x + y) / 3) * Math.PI * 2);
    c = mix(warp, weft, 0.5 + rib * 0.16);
    // The fine threads: one of cream down the middle of every green band and one of old gold down every navy
    // one. Where two cross they are no brighter than either: a pencil line, never a dot.
    const cream = Math.max(pin(tu, 4.5, 0.5), pin(tv, 4.5, 0.5));
    c = mix(c, GOLD, Math.max(pin(tu, 21.5, 0.45), pin(tv, 21.5, 0.45)) * 0.36 * (1 - cream));
    c = mix(c, CREAM, cream * 0.17);
    c = shade(c, 0.95 + wool * 0.07 + nub * 0.025);
    h = 0.52 + rib * 0.012 + (wool - 0.5) * 0.02;

    // The hem: a plain green border three units wide, and the blanket stitch along it in cream, a line and its teeth.
    const HEM = 3.4;
    if (cloth < HEM + 0.4) {
      const hem = smoothstep(HEM + 0.2, HEM - 0.15, cloth);
      c = mix(c, shade(mix(p.a, p.b, 0.25), (0.8 + wool * 0.08) * (1 + rib * 0.03)), hem);
      // Which edge this is the hem of, and how far along it.
      const sideEdge = ex - SIDE_GAP < ey - END_GAP;
      const along = sideEdge ? dy : dx;
      const TOOTH = 2.3;
      const f = along / TOOTH - Math.floor(along / TOOTH) - 0.5;
      const line = smoothstep(0.52, 0.24, Math.abs(cloth - 2.25));
      const tooth = smoothstep(0.2, 0.11, Math.abs(f)) * smoothstep(2.4, 2.2, cloth) * smoothstep(0.1, 0.3, cloth);
      const stitch = Math.max(line, tooth);
      c = mix(c, shade(CREAM, 0.93 + nub * 0.07), stitch * 0.92);
      h += stitch * 0.035;
      // The turned edge of the cloth: a darker line at the very edge, where it rounds over.
      c = mix(c, shade(c, 0.7), smoothstep(0.32, 0.05, cloth) * 0.55);
      // And a thin dark line where the hem is sewn down on to the plaid.
      c = mix(c, shade(c, 0.72), smoothstep(0.3, 0.1, Math.abs(cloth - HEM)) * 0.5);
    }

    // The patch in the middle: a navy disc sewn on, a ring of cream running stitch inside its edge.
    const r = Math.hypot(dx, dy);
    const PATCH = 17.5;
    if (r < PATCH + 1.6) {
      const disc = smoothstep(PATCH, PATCH - 0.35, r);
      c = mix(c, shade(c, 0.68), smoothstep(PATCH + 1.5, PATCH, r) * (1 - disc) * 0.6);
      const field = shade(p.b, (0.74 + wool * 0.07) * (1 + rib * 0.035));
      c = mix(c, field, disc);
      h += disc * 0.03;
      const border = smoothstep(0.5, 0.25, Math.abs(r - (PATCH - 0.55)));
      c = mix(c, shade(CREAM, 0.95), border * 0.9);
      const angle = Math.atan2(dy, dx);
      const dash = angle / (Math.PI * 2) * 30;
      const run = smoothstep(0.36, 0.18, Math.abs(r - (PATCH - 2.6))) * smoothstep(0.34, 0.26, Math.abs(dash - Math.floor(dash) - 0.5));
      c = mix(c, shade(CREAM, 0.92), run * 0.88);
      h += Math.max(border, run) * 0.03;

      // The pine tree: three tiers, each wider than the one above, on a short trunk. Its top is toward the far end.
      let tree = 0;
      let tierShade = 0;
      const tiers: [number, number, number][] = [[-7.5, 1.5, 8.6], [-2.2, 6.2, 6.6], [3, 11.4, 4.6]];
      for (const [base, apex, half] of tiers) {
        if (dy < base - 0.4 || dy > apex + 0.4) continue;
        const w = (half * (apex - dy)) / (apex - base);
        const inside = Math.min(smoothstep(-0.05, 0.4, w - ax), smoothstep(-0.2, 0.2, dy - base));
        if (inside > tree) {
          tree = inside;
          tierShade = (dy - base) / (apex - base);
        }
      }
      const trunk = smoothstep(1.5, 1.15, ax) * smoothstep(-11.3, -10.9, dy) * smoothstep(-7.2, -7.6, dy);
      const sage = mix(CREAM, p.a, 0.2);
      // Each tier is a little deeper toward its foot, where the one above lies over it.
      c = mix(c, shade(sage, 0.84 + tierShade * 0.14 + nub * 0.04), tree * 0.95);
      c = mix(c, shade([186, 150, 104], 0.92 + nub * 0.06), trunk * (1 - tree) * 0.95);
      // Two stars beside it: four points each.
      const star = (sx: number, sy: number, size: number): number => {
        const u = Math.abs(dx - sx);
        const v = Math.abs(dy - sy);
        return smoothstep(size, size - 0.35, Math.min(u * 3.2 + v, u + v * 3.2));
      };
      const stars = Math.max(star(-10.4, 6.4, 2.6), star(10.2, -1.2, 2.1));
      c = mix(c, shade(CREAM, 0.96), stars * 0.92);
      h += Math.max(tree, trunk, stars) * 0.025;
    }
  }

  // Under the walls themselves, and their shadow along the foot.
  const inner = Math.max(-ex, -ey);
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(earth, 0.8), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.78), smoothstep(-2.8, 0, inner) * (1 - under) * 0.45);
  SIDE.h = h;
  return c;
}

/**
 * Mini Golf's floor (coin shop, built 14 Dec 2026): one hole's putting
 * green, seen from above. Smooth deep-green felt in one even tone; a
 * crisp kerb of cream brick all the way round it; inside a thin inlaid
 * line, a panel of big diamonds in a second, closer green (three across
 * and six down, like the pattern on a golfer's sweater), a thin line of
 * stitching through the middle of each; a dark rubber tee mat at the
 * near end; a worn dotted putting line curving from the tee to a
 * painted target ring at the far end.
 *
 * It is felt and brick, tidy and man-made: nothing is mown, nothing
 * grows. The Jousting Field's turf is a brighter grass with sand lanes
 * down it and Kite Hill's lawn is yellower with a kite mown into it;
 * this is darker and bluer than either, a long way darker and duller
 * than the Green face, and far from the dice's ivory. Every shape is
 * ruled with a clean, slightly soft edge and the paint on it is worn
 * to a pale green, not white.
 *
 * Outside the tray: crazy paving. Flat stones of buff and sand, every
 * one its own shape and shade, fitted together with moss in the joints.
 */
function puttingFelt(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // A jittered Voronoi that wraps: ten cells each way across the 128-unit tile.
    const CELL = 12.8;
    const N = SIZE / CELL;
    const gx = Math.floor(x / CELL);
    const gy = Math.floor(y / CELL);
    let d1 = 1e9;
    let d2 = 1e9;
    let id = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const q = gx + ox;
        const r = gy + oy;
        const wq = ((q % N) + N) % N;
        const wr = ((r % N) + N) % N;
        const sx = (q + 0.18 + hash(wq + 3, wr + 71) * 0.64) * CELL;
        const sy = (r + 0.18 + hash(wq + 37, wr + 11) * 0.64) * CELL;
        const d = Math.hypot(x - sx, y - sy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = wq * 17 + wr * 5;
        } else if (d < d2) d2 = d;
      }
    }
    const edge = d2 - d1;
    const tone = hash(id + 1, id * 3 + 7);
    const grain = noise(x * 1.7 + 5, y * 1.7 + 9, SIZE * 1.7);
    // The stone: buff or sand, a fine grain in it. Close tones: it is a floor to stand things on.
    let c = mix(p.a, p.b, tone * 0.75);
    c = shade(c, 0.97 + grain * 0.04);
    // The joint: a soft line of sandy earth, moss in some of it. Soft, because the ground is drawn coarse.
    const joint = smoothstep(2.6, 0.7, edge);
    const moss = smoothstep(0.4, 0.65, noise(x * 0.3 + 2, y * 0.3 + 6, SIZE * 0.3));
    c = mix(c, mix(shade(p.b, 0.72), p.accent, 0.25 + 0.4 * moss), joint * 0.85);
    SIDE.h = 0.5 + 0.07 * smoothstep(0.9, 2.8, edge) + (grain - 0.5) * 0.02;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The green's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 3);
  // Paint on felt wears to a pale green: never white, and never bright.
  const PAINT = mix(p.a, p.accent, 0.62);

  // Felt: one tone, the finest nap in it.
  const nap = noise(x * 2.1 + 7, y * 2.1 + 3, 512);
  const fine = hash(Math.floor(x * 2) + 5, Math.floor(y * 2) + 13);
  let c = shade(p.a, 0.972 + nap * 0.04 + fine * 0.016);
  let h = 0.5 + (nap - 0.5) * 0.02;

  // The panel of diamonds, and the thin inlaid line round it.
  const PX = 34.5;
  const PY = 80;
  const panel = Math.max(ax - PX, ay - PY);
  if (panel < 1.5) {
    const DW = 23;
    const DH = (PY * 2) / 6;
    const u = dx / DW + 0.5;
    const v = dy / DH;
    const a = u + v;
    const b = u - v;
    const ia = Math.floor(a);
    const ib = Math.floor(b);
    const fa = a - ia;
    const fb = b - ib;
    const odd = (((ia + ib) % 2) + 2) % 2 === 1;
    // How far from the diamond's edge, in board units.
    const SCALE = (DW * DH) / Math.hypot(DW, DH);
    const e = Math.min(fa, 1 - fa, fb, 1 - fb) * SCALE;
    const inPanel = smoothstep(0.25, -0.25, panel);
    const second = shade(p.b, 0.975 + nap * 0.04 + fine * 0.016);
    const crisp = smoothstep(0.0, 0.45, e);
    if (odd) c = mix(c, second, inPanel * (0.5 + 0.5 * crisp));
    else c = mix(c, second, inPanel * 0.5 * (1 - crisp));
    // The stitching: a dashed line through the middle of every diamond, both ways. The dashes are counted
    // out from where the two lines cross, so every crossing is the same clean gap.
    const DASH = 2.9;
    const da = (Math.abs(fb - 0.5) * SCALE) / DASH;
    const db = (Math.abs(fa - 0.5) * SCALE) / DASH;
    const dashA = smoothstep(0.3, 0.38, da - Math.floor(da)) * smoothstep(0.92, 0.84, da - Math.floor(da));
    const dashB = smoothstep(0.3, 0.38, db - Math.floor(db)) * smoothstep(0.92, 0.84, db - Math.floor(db));
    const stitchA = smoothstep(0.55, 0.25, Math.abs(fa - 0.5) * SCALE) * dashA;
    const stitchB = smoothstep(0.55, 0.25, Math.abs(fb - 0.5) * SCALE) * dashB;
    const stitch = Math.max(stitchA, stitchB) * inPanel * smoothstep(1.2, 2.2, -panel);
    c = mix(c, PAINT, stitch * 0.3);
    // The inlaid line.
    const line = smoothstep(0.75, 0.4, Math.abs(panel));
    c = mix(c, PAINT, line * 0.62);
    h += line * 0.02;
  }

  // The tee mat, at the near end: dark ribbed rubber with a pale edge and three tee marks.
  const TEE_Y = -71.5;
  const mat = roundRect(dx, dy - TEE_Y, 13, 6.5, 2);
  if (mat < 1) {
    const rib = 0.5 + 0.5 * Math.sin((dy - TEE_Y) * 2.6);
    const rubber: Rgb = [38 + rib * 7, 52 + rib * 8, 47 + rib * 7];
    const on = smoothstep(0.25, -0.25, mat);
    c = mix(c, rubber, on);
    c = mix(c, PAINT, smoothstep(0.55, 0.25, Math.abs(mat + 1.1)) * 0.5);
    for (const tx of [-7, 0, 7]) {
      c = mix(c, PAINT, smoothstep(1.05, 0.7, Math.hypot(dx - tx, dy - TEE_Y)) * 0.7);
    }
    h += on * (0.03 + (rib - 0.5) * 0.02);
  }

  // The putting line: dots, curving out to the right and back to the target.
  const FROM = TEE_Y + 10;
  const TARGET_Y = 68;
  const STEP = 6.2;
  const k = Math.round((dy - FROM) / STEP);
  const dotY = FROM + k * STEP;
  if (dotY >= FROM - 0.1 && dotY <= TARGET_Y - 8) {
    const dotX = 12 * Math.sin((Math.PI * (dotY - FROM)) / (TARGET_Y - FROM));
    const dot = smoothstep(1.45, 0.95, Math.hypot(dx - dotX, dy - dotY));
    c = mix(c, PAINT, dot * 0.56);
    h += dot * 0.015;
  }

  // The target: a painted ring, a darker green inside it, a dot in the middle.
  const tr = Math.hypot(dx, dy - TARGET_Y);
  if (tr < 7.5) {
    c = mix(c, shade(p.b, 0.8), smoothstep(5.0, 4.6, tr) * 0.85);
    const ring = smoothstep(0.65, 0.32, Math.abs(tr - 5.3));
    c = mix(c, PAINT, ring * 0.66);
    c = mix(c, PAINT, smoothstep(1.0, 0.65, tr) * 0.6);
    h += ring * 0.02;
  }

  // The kerb: cream bricks laid end on, a joint between each and the next, a dark line where it meets the felt.
  if (inner > -7) {
    const endWall = HY - ay < HX - ax;
    const s = endWall ? dx : dy;
    const LEN = 7.6;
    const t = s / LEN + 0.5;
    const block = Math.floor(t);
    const f = t - block;
    const seam = smoothstep(0.07, 0.02, Math.min(f, 1 - f));
    const kerb = smoothstep(-4.3, -3.9, inner);
    let brick = shade(p.accent, 0.86 + hash(block + (endWall ? 91 : 7), dx * dy > 0 ? 3 : 5) * 0.07 + nap * 0.03);
    brick = mix(brick, shade(p.accent, 0.62), seam * 0.75);
    // The dark line along the felt's edge.
    c = mix(c, shade(p.b, 0.62), smoothstep(-5.2, -4.6, inner) * 0.8);
    c = mix(c, brick, kerb);
    h += kerb * (0.07 - seam * 0.06);
    // Under the walls themselves: the brick they stand on.
    const under = smoothstep(0.3, 0.9, inner);
    c = mix(c, shade(p.accent, 0.7), under);
    h = h * (1 - under) + 0.5 * under;
  }

  // The kerb's shadow along its foot.
  c = mix(c, shade(c, 0.8), smoothstep(-3.0, 0, inner) * (1 - smoothstep(0.3, 0.9, inner)) * 0.4);
  SIDE.h = h;
  return c;
}

/**
 * The Aquarium's floor (coin shop, built 14 Dec 2026): the visitors'
 * floor of a walk-through aquarium hall, seen from above with the
 * lights low. Square tiles of deep teal stone, seven across and
 * fifteen down, close in tone, each a hair proud of a dark joint; a
 * border of darker stone round them inside a thin inlaid line of pale
 * steel; over all of it the rippled light the tanks throw, a soft net
 * of pale lines, and a paler spill of the same light along the foot
 * of every wall, where the glass is. In the middle a round inlay: a
 * compass whose points are steel and whose ring is eight fish
 * swimming nose to tail, the four at the compass's own points bigger.
 *
 * Dark, rich and even: the whole field is within a few steps of one
 * teal, far duller and greener than the Blue face and a long way from
 * the dice's ivory. The net of light is thin and low and never white.
 * It also glows a little (EXTRAS), which is what makes it light and
 * not paint.
 *
 * Outside the tray: the hall's carpet. Dark blue, woven with a quiet
 * pattern of bubbles, a big ring and a small one by turns.
 */
function aquariumTile(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Wraps every 128 units: the lattice is 32, and the drift is noise at the tile's own period.
    const drift = fbm(x, y, SIZE);
    const weave = hash(Math.floor(x * 1.5) + 3, Math.floor(y * 1.5) + 9);
    let c = mix(p.a, p.b, 0.25 + smoothstep(0.3, 0.7, drift) * 0.5);
    c = shade(c, 0.975 + weave * 0.05);
    const CELL = 32;
    const cx = (((x % CELL) + CELL) % CELL) - CELL / 2;
    const cy = (((y % CELL) + CELL) % CELL) - CELL / 2;
    const ox = ((((x + CELL / 2) % CELL) + CELL) % CELL) - CELL / 2;
    const oy = ((((y + CELL / 2) % CELL) + CELL) % CELL) - CELL / 2;
    const big = smoothstep(1.9, 0.5, Math.abs(Math.hypot(cx, cy) - 8.5));
    const small = smoothstep(1.7, 0.5, Math.abs(Math.hypot(ox, oy) - 4.5));
    const glint = smoothstep(1.6, 0.6, Math.hypot(cx - 4.5, cy + 4.5)) + smoothstep(1.3, 0.5, Math.hypot(ox - 2.4, oy + 2.4));
    c = mix(c, p.accent, Math.max(big, small) * 0.12 + glint * 0.1);
    SIDE.h = 0.5 + Math.max(big, small) * 0.03 + (weave - 0.5) * 0.02;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The floor's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 2);
  // Inlaid steel, worn: a pale blue-grey, never white.
  const INLAY = mix(p.a, p.accent, 0.7);
  const LIGHT: Rgb = [96, 208, 222];

  const nap = noise(x * 1.3 + 5, y * 1.3 + 9, 512);
  const fine = hash(Math.floor(x * 2) + 5, Math.floor(y * 2) + 13);
  let c: Rgb;
  let h = 0.5;

  // The field of tiles, inside the border.
  const BORDER = 5.75;
  const TILE = 11.5;
  const field = Math.max(Math.abs(dx) - (HX - BORDER), Math.abs(dy) - (HY - BORDER));
  const r = Math.hypot(dx, dy);
  const ROUND = 29.5;
  if (field < 0 && r > ROUND) {
    const tx = (dx + HX - BORDER) / TILE;
    const ty = (dy + HY - BORDER) / TILE;
    const ix = Math.floor(tx);
    const iy = Math.floor(ty);
    const fx = tx - ix;
    const fy = ty - iy;
    const tone = hash(ix + 11, iy + 47);
    const odd = (ix + iy) & 1;
    c = mix(p.a, p.b, 0.14 + odd * 0.24 + tone * 0.2);
    c = shade(c, 0.972 + nap * 0.045 + fine * 0.014);
    // The joint, and the tile's eased edge: the side toward the light catches it, the other is in shade.
    const e = Math.min(fx, 1 - fx, fy, 1 - fy) * TILE;
    const lip = (d: number) => smoothstep(1.35, 0.7, d * TILE) * smoothstep(0.25, 0.6, d * TILE);
    c = mix(c, lift(c, 0.5), Math.max(lip(1 - fx), lip(fy)) * 0.12);
    c = mix(c, shade(c, 0.6), Math.max(lip(fx), lip(1 - fy)) * 0.16);
    c = mix(c, shade(p.b, 0.6), smoothstep(0.55, 0.2, e) * 0.9);
    h = 0.5 + 0.06 * smoothstep(0.2, 1.1, e) + (nap - 0.5) * 0.015;
  } else {
    // The border, and the round slab the compass is let into: one darker stone, honed.
    c = shade(mix(p.a, p.b, 0.82), 0.965 + nap * 0.05 + fine * 0.014);
    h = 0.53 + (nap - 0.5) * 0.015;
  }
  // The inlaid line between the border and the tiles.
  if (r > ROUND) {
    const line = smoothstep(0.75, 0.35, Math.abs(field));
    c = mix(c, INLAY, line * 0.6);
    h += line * 0.02;
  }

  // The compass.
  if (r < ROUND + 2) {
    // Its edge: a joint where the tiles are cut round it, then a steel ring.
    c = mix(c, shade(p.b, 0.6), smoothstep(0.5, 0.15, Math.abs(r - ROUND)) * 0.9);
    let inlay = smoothstep(0.7, 0.3, Math.abs(r - (ROUND - 2.2)));
    inlay = Math.max(inlay, smoothstep(0.5, 0.2, Math.abs(r - 14.6)));
    // The ring of fish: eight, nose to tail, swimming the way the sun goes.
    const ang = Math.atan2(dy, dx);
    const sector = Math.round(ang / (Math.PI / 4));
    const a0 = sector * (Math.PI / 4);
    const radial = dx * Math.cos(a0) + dy * Math.sin(a0);
    const along = -dx * Math.sin(a0) + dy * Math.cos(a0);
    const major = (((sector % 2) + 2) % 2) === 0;
    const A = major ? 4.9 : 3.9;
    const B = major ? 2.5 : 1.95;
    // Bent a little to the ring it swims on.
    const v = radial - 20.9 + (along * along) / 44;
    const body = (Math.hypot(along / A, v / B) - 1) * B;
    const tailU = -along - A * 0.78;
    const tail = Math.max(Math.abs(v) - tailU * 0.95, tailU - A * 0.72, -tailU);
    let fish = Math.max(smoothstep(0.3, -0.3, body), smoothstep(0.3, -0.3, tail));
    // An eye, and the line of a gill.
    fish *= 1 - smoothstep(0.75, 0.4, Math.hypot(along - A * 0.52, v + B * 0.22)) * 0.9;
    fish *= 1 - smoothstep(0.35, 0.12, Math.abs(Math.hypot(along + A * 0.5, v) - A * 0.72)) * (along > 0 && body < 0 ? 0.7 : 0);
    inlay = Math.max(inlay, fish);
    // The compass rose: four long points and four short ones between, each split light and dark down its middle.
    let rose = 0;
    let dark = 0;
    if (r < 14) {
      const px = Math.abs(dx);
      const py = Math.abs(dy);
      const qx = Math.abs(dx + dy) * 0.7071;
      const qy = Math.abs(dx - dy) * 0.7071;
      const long1 = smoothstep(0.3, -0.3, Math.min(py - 2.5 * (1 - px / 12.6), px - 2.5 * (1 - py / 12.6)));
      const short1 = smoothstep(0.3, -0.3, Math.min(qy - 1.9 * (1 - qx / 8.2), qx - 1.9 * (1 - qy / 8.2)));
      rose = Math.max(long1, short1 * (1 - long1));
      // The shaded half of each point: the side away from the light.
      dark = long1 > 0.5 ? (dx * dy > 0 ? 1 : 0) : (dx + dy) * (dx - dy) > 0 ? 1 : 0;
    }
    c = mix(c, INLAY, inlay * 0.62);
    c = mix(c, mix(INLAY, p.b, dark * 0.45), rose * 0.8);
    c = mix(c, lift(INLAY, 0.2), smoothstep(1.9, 1.5, r) * 0.9);
    h += Math.max(inlay, rose) * 0.02;
  }

  // The light the tanks throw: a net of thin pale lines, and a spill of it along the foot of the walls.
  const n1 = noise(x * 0.085 + 3.1, y * 0.085 + 7.7, 512);
  const n2 = noise(x * 0.13 + 21.4, y * 0.13 + 4.2, 512);
  const r1 = 1 - Math.abs(n1 * 2 - 1);
  const r2 = 1 - Math.abs(n2 * 2 - 1);
  const net = Math.max(Math.pow(r1, 9), Math.pow(r2, 11) * 0.75);
  const near = smoothstep(-34, -3, inner);
  const spill = smoothstep(-15, -0.5, inner);
  const lightOn = net * (0.55 + 0.45 * near);
  c = mix(c, LIGHT, lightOn * 0.2 + spill * spill * 0.2);
  glowAt(lightOn * 0.2 + spill * spill * 0.14, LIGHT);

  // Under the walls themselves: the dark steel they stand on.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.b, 0.6), under);
  h = h * (1 - under) + 0.5 * under;
  SIDE.h = h;
  return c;
}

/**
 * The Bakery's floor (coin shop, built 14 Dec 2026): the baker's work
 * counter, seen from above. A butcher block of dark walnut laid end
 * grain up: small square blocks in straight rows, faintly chequered,
 * each its own close shade with the rings of its own piece of tree in it and a hair of a
 * glue line round it, so the top is rich and even from across the room
 * and made of something from close to. A juice groove is routed round
 * it a hand in from the edge. Let into the middle is a round pastry
 * board of dark slate in a ring of brass, a wheat ear etched on it, and
 * flour has drifted against the foot of the walls: a low dusting, a
 * step paler than the wood and no more, so a dice lying in it is as
 * plain as one lying in the middle.
 *
 * It is not the Treehouse's deck (long honey boards laid ring inside
 * ring), the Gingerbread Village's iced biscuit or the Candy Meadow's
 * sweets: it is darker than all three, square where they are long or
 * round, and the only floor with a stone let into it.
 *
 * Outside the tray: the shop's floor, checkered tiles in cream and a
 * muted sage, a line of grout between.
 */
function butcherBlock(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Tiles 16 units square: eight each way across the tile that repeats.
    const CELL = 16;
    const N = SIZE / CELL;
    const tx = Math.floor(x / CELL);
    const ty = Math.floor(y / CELL);
    const wx = ((tx % N) + N) % N;
    const wy = ((ty % N) + N) % N;
    const odd = (wx + wy) % 2 === 1;
    const tone = hash(wx * 7 + 3, wy * 13 + 5);
    const fleck = noise(x * 1.9 + 3, y * 1.9 + 8, SIZE * 1.9);
    const cloud = noise(x * 0.23 + 4, y * 0.23 + 1, SIZE * 0.23);
    // Close tones: it is a floor to stand things on. The fleck is the glaze, the cloud is years of mopping.
    let c = shade(odd ? p.b : p.a, 0.955 + tone * 0.05 + fleck * 0.03 + cloud * 0.03);
    const edge = gridEdge(x, y, CELL);
    const grout = smoothstep(1.5, 0.45, edge);
    c = mix(c, shade(p.accent, 0.96 + fleck * 0.06), grout * 0.8);
    SIDE.h = 0.5 + 0.06 * smoothstep(0.4, 1.7, edge) + (fleck - 0.5) * 0.015;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The counter's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 2);

  // The blocks: sixteen across and thirty-two down, square, in straight rows. Every other one was turned a
  // quarter before it was glued, the way a block is made, so the top is very faintly chequered: that, and
  // the rings, are what make it a butcher block and not a brick floor.
  const B = (HX * 2) / 16;
  const row = Math.floor((dy + HY) / B);
  const u = (dx + HX) / B;
  const col = Math.floor(u);
  const fx = u - col;
  const fy = (dy + HY) / B - row;
  const id1 = hash(col * 3 + 11, row * 7 + 5);
  const id2 = hash(col * 5 + 29, row * 3 + 17);
  const id3 = hash(col + 71, row + 43);
  // The rings: every block was cut from somewhere else in the plank, so the heart they curve about is
  // off to one side of it, a different side each time.
  const cx = (id2 - 0.5) * 3.4;
  const cy = (id3 - 0.5) * 3.4;
  const rr = Math.hypot(fx - 0.5 - cx, fy - 0.5 - cy);
  const ring = 0.5 + 0.5 * Math.sin(rr * (9 + id1 * 5) * Math.PI);
  const pore = hash(Math.floor(x * 2.5) + 7, Math.floor(y * 2.5) + 3);
  const turned = (((row + col) % 2) + 2) % 2;
  // Faintly: at 0.27 the top read as a chessboard from a phone's distance (review, 14 Dec 2026).
  let c = mix(p.b, p.a, 0.25 + id1 * 0.44 + turned * 0.09);
  c = shade(c, 0.915 + ring * 0.14 + pore * 0.03);
  // The glue line: a hair of dark round every block.
  const seam = Math.min(fx, 1 - fx, fy, 1 - fy) * B;
  const line = smoothstep(0.34, 0.1, seam);
  c = mix(c, shade(p.b, 0.7), line * 0.4);
  let h = 0.5 + (ring - 0.5) * 0.012 - line * 0.02;

  // Flour, swept to the edge: a thin even dusting in the margin between the juice groove and the walls,
  // all the way round, a little fuller in the four corners. Nothing inside the groove: drifts and wisps
  // out on the wood read as pale smudges on a phone, not as flour (review, 14 Dec 2026).
  const FLOUR: Rgb = [240, 233, 220];
  if (inner > -5.4) {
    const drift = fbm(x * 2.6 + 31, y * 2.6 + 7, 4096);
    const corner = smoothstep(16, 4, Math.min(HX - Math.abs(dx), 60)) * smoothstep(16, 4, Math.min(HY - Math.abs(dy), 60));
    // Sifted: a fine grain in it, so it is powder and not paint.
    const speck = noise(x * 1.1 + 41, y * 1.1 + 17, 4096);
    const margin = smoothstep(-5.0, -3.6, inner);
    const dust = margin * (0.62 + 0.14 * drift + 0.24 * corner) * (0.82 + speck * 0.18);
    // It lies in the glue lines a little more than on the blocks.
    c = mix(c, FLOUR, dust * 0.42 + dust * line * 0.08);
    h += dust * 0.012;
  }

  // The juice groove: routed round the counter a hand in from its edge.
  const groove = smoothstep(0.95, 0.4, Math.abs(inner + 5.2));
  c = mix(c, shade(p.b, 0.5), groove * 0.72);
  // Its far lip catches the light.
  c = mix(c, lift(p.a, 0.16), smoothstep(0.5, 0.15, Math.abs(inner + 6.35)) * 0.3);
  h -= groove * 0.06;

  // The pastry board: a round of slate let into the middle, a ring of brass round it.
  const R = 25;
  const r = Math.hypot(dx, dy);
  if (r < R + 3) {
    const cleft = fbm(x * 1.6 + 13, y * 1.6 + 41, 4096);
    const grit = hash(Math.floor(x * 3) + 19, Math.floor(y * 3) + 23);
    // Slate: a blue grey, a slow cloud in it and the finest grit, darker in long soft clefts.
    let slate: Rgb = [70 + cleft * 12 + grit * 4, 79 + cleft * 12 + grit * 4, 90 + cleft * 13 + grit * 4];
    const vein = smoothstep(0.045, 0.0, Math.abs(noise(x * 0.09 + 3, y * 0.21 + 5, 4096) - 0.5));
    slate = mix(slate, shade(slate, 0.84), vein * 0.5);
    const ETCH: Rgb = [176, 178, 172];
    // A thin etched line inside the brass.
    let etch = smoothstep(0.5, 0.2, Math.abs(r - (R - 3.6))) * 0.5;
    // The wheat ear: a stalk up the middle, six pairs of grains leaning out from it and one at the tip,
    // a whisker from each of the top ones. Its tip is toward the far end of the board.
    const K = 1.22;
    const wx = dx / K;
    const wy = (dy - 1) / K;
    const stalk = smoothstep(0.5, 0.22, Math.abs(wx - 0.9 * Math.sin(wy * 0.11))) * smoothstep(-17.5, -16, wy) * smoothstep(9.5, 8, wy);
    etch = Math.max(etch, stalk * 0.8);
    let grain = 0;
    for (let k = 0; k < 6; k++) {
      const gy = -6.5 + k * 3.3;
      const reachOut = 2.9 - k * 0.1;
      for (const s of [-1, 1]) {
        // Each grain is an ellipse, leaning out and up.
        const ex = wx - s * reachOut;
        const ey = wy - gy - 1.2;
        const along = ex * s * 0.5 + ey * 0.866;
        const across = ex * s * 0.866 - ey * 0.5;
        grain = Math.max(grain, smoothstep(1.12, 0.82, Math.hypot(along / 2.5, across / 1.25)));
        if (k >= 3) {
          // The whisker: a hair from the grain's tip, on out and up.
          const wa = along - 2.4;
          grain = Math.max(grain, smoothstep(0.3, 0.1, Math.abs(across)) * smoothstep(0, 0.4, wa) * smoothstep(4.6, 3.4, wa) * 0.6);
        }
      }
    }
    grain = Math.max(grain, smoothstep(1.12, 0.82, Math.hypot(wx / 1.25, (wy - 15.4) / 2.6)));
    etch = Math.max(etch, grain * 0.85);
    slate = mix(slate, ETCH, etch * 0.7);
    const on = smoothstep(R + 0.2, R - 0.2, r);
    c = mix(c, slate, on);
    h = h * (1 - on) + (0.47 + (cleft - 0.5) * 0.03 - etch * 0.02) * on;
    // The brass: a narrow ring, rubbed dull, a brighter line along the side the light comes from.
    const band = smoothstep(1.05, 0.7, Math.abs(r - R));
    const lit = 0.5 + 0.5 * ((dx * LIGHT_X + dy * LIGHT_Y) / (r + 1e-6));
    const BRASS: Rgb = [168 + lit * 34, 132 + lit * 30, 70 + lit * 22];
    c = mix(c, BRASS, band * 0.92);
    h += band * 0.05;
    // The wood is a shade darker right against the ring, where the board was let in.
    c = mix(c, shade(c, 0.8), smoothstep(R + 2.6, R + 1.0, r) * (1 - smoothstep(R + 0.4, R - 0.1, r)) * 0.5);
  }

  // Under the walls themselves, and the walls' shadow along their foot.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.b, 0.62), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.8), smoothstep(-2.6, 0, inner) * (1 - under) * 0.36);
  SIDE.h = h;
  return c;
}

/**
 * The Train Station's floor (coin shop, built 14 Dec 2026): the
 * station's platform, seen from above. Slate blue paving bricks laid
 * in a herringbone, each its own close shade with a hair of a joint
 * round it, so the platform is rich and even from across the room and
 * made of something from close to. Just inside the edge runs the band
 * a platform has to tell your feet where the edge is: dull gold, set
 * with rows of round studs, a pale stone kerb between it and the wall.
 * Let into the middle is a round of darker slate in a ring of brass
 * with a little steam engine on it in brass, seen from the side, the
 * way a railway company puts its engine on everything it owns. No
 * lettering and no numerals.
 *
 * It is not the Speedway's tarmac (darker, greyer, one tone and painted
 * with white lines) or the Aquarium's tiles (square, teal, lit from the
 * tanks): it is the only floor laid in a herringbone.
 *
 * Outside the tray: the grass of the verge, mown, with clover in it.
 */
function platformBrick(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Grass: two close greens in soft patches, the mower's lines very faint across it, clover and a fine blade grain.
    // (Every scale here divides the 128-unit tile a whole number of times, so the grass repeats without a seam.)
    const patch = fbm(x * 0.25 + 3, y * 0.25 + 9, SIZE * 0.25);
    const blade = noise(x * 2.25 + 1, y * 2.25 + 5, SIZE * 2.25);
    const swath = 0.5 + 0.5 * Math.sin((y / 32) * Math.PI * 2);
    let c = mix(p.b, p.a, 0.2 + patch * 0.6);
    c = shade(c, 0.95 + blade * 0.07 + swath * 0.03);
    const clover = smoothstep(0.71, 0.8, noise(x * 0.375 + 11, y * 0.375 + 2, SIZE * 0.375));
    c = mix(c, p.accent, clover * 0.3);
    SIDE.h = 0.5 + (blade - 0.5) * 0.04;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The platform's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 1.5);

  // The herringbone: bricks two squares long, laid by turns along and across, each pair a step on from the last.
  const CELL = 3.8;
  const gx = (dx + 200) / CELL;
  const gy = (dy + 200) / CELL;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const d = (((ix + iy) % 4) + 4) % 4;
  // Which brick this square is half of: where the brick starts, and whether it lies along or across.
  const along = d < 2;
  const bx = along ? (d === 0 ? ix : ix - 1) : ix;
  const by = along ? iy : d === 2 ? iy : iy - 1;
  const fx = (gx - bx) / (along ? 2 : 1);
  const fy = (gy - by) / (along ? 1 : 2);
  const id1 = hash(bx * 7 + 3, by * 13 + (along ? 5 : 91));
  const id2 = hash(bx * 5 + 31, by * 3 + (along ? 17 : 47));
  // How far from the brick's own edge, in painter units.
  const ex = Math.min(fx, 1 - fx) * CELL * (along ? 2 : 1);
  const ey = Math.min(fy, 1 - fy) * CELL * (along ? 1 : 2);
  const seam = Math.min(ex, ey);
  const grain = noise(x * 1.7 + 5, y * 1.7 + 9, 4096);
  const fleck = hash(Math.floor(x * 2.2) + 3, Math.floor(y * 2.2) + 7);
  // Close shades of the one slate blue: a brick is never far from its neighbor, and the two ways of laying are one tone.
  let c = mix(p.b, p.a, 0.28 + id1 * 0.5);
  c = shade(c, 0.955 + grain * 0.07 + fleck * 0.025);
  // One brick in seven was fired a little greyer.
  c = mix(c, [96, 104, 120], smoothstep(0.86, 0.9, id2) * 0.3);
  // The joint: a hair of dark round every brick, and the brick's lit edge beside it.
  const joint = smoothstep(0.55, 0.16, seam);
  c = mix(c, shade(p.b, 0.66), joint * 0.55);
  const lit = (along ? (fy > 0.5 ? 1 : 0) : 0) + (!along ? (fx > 0.5 ? 1 : 0) : 0);
  c = mix(c, lift(p.a, 0.2), smoothstep(1.3, 0.6, seam) * (1 - joint) * 0.1 * (lit ? 1 : 0.3));
  let h = 0.5 + 0.05 * smoothstep(0.15, 0.9, seam) + (grain - 0.5) * 0.012;

  // The engine in the middle: a round of darker slate in a ring of brass, a steam engine on it in brass.
  const R = 24;
  const r = Math.hypot(dx, dy);
  if (r < R + 3) {
    const cloud = fbm(x * 1.4 + 13, y * 1.4 + 41, 4096);
    let slate: Rgb = shade(p.b, 0.6 + cloud * 0.12);
    // A second, fine ring inside the first.
    let brass = smoothstep(0.42, 0.18, Math.abs(r - (R - 2.6))) * 0.8;
    // The engine, seen from the side, its chimney toward the right and its wheels toward the player.
    const ux = dx / 1.02;
    const uy = (dy + 1.5) / 1.02;
    const boxAt = (x0: number, y0: number, x1: number, y1: number) => smoothstep(0.22, -0.22, Math.max(x0 - ux, ux - x1, y0 - uy, uy - y1));
    const discAt = (cx: number, cy: number, rad: number) => smoothstep(0.22, -0.22, Math.hypot(ux - cx, uy - cy) - rad);
    let eng = 0;
    // The boiler and the smokebox.
    eng = Math.max(eng, boxAt(-8, -1.4, 9.2, 4.6));
    eng = Math.max(eng, boxAt(9.2, -1.9, 11.6, 5.1));
    // The cab and its roof.
    eng = Math.max(eng, boxAt(-14, -1.4, -8, 8.2));
    eng = Math.max(eng, boxAt(-15.2, 8.2, -6.8, 9.6));
    // The chimney and its cap; the dome.
    eng = Math.max(eng, boxAt(6.6, 4.6, 9.2, 9.4));
    eng = Math.max(eng, boxAt(5.7, 9.4, 10.1, 10.8));
    eng = Math.max(eng, discAt(0.6, 4.6, 2.5) * smoothstep(4.2, 4.8, uy + 0.5));
    // The running board, and the cowcatcher in front.
    eng = Math.max(eng, boxAt(-14.6, -3.0, 13.2, -1.4));
    eng = Math.max(eng, smoothstep(0.22, -0.22, Math.max(11.6 - ux, ux - (11.6 + (-3.0 - uy) * 0.62 + 0.6), uy + 3.0, -8.6 - uy)));
    // The wheels: two big, one small, each with its hub left dark.
    for (const [wx, wy, wr] of [[-9.6, -5.3, 3.3], [-1.6, -5.3, 3.3], [6.6, -6.2, 2.4]] as const) {
      const wheel = discAt(wx, wy, wr) * (1 - discAt(wx, wy, wr * 0.34));
      // The slate shows in a ring between the wheel and the running board, so each wheel is its own round.
      eng = eng * (1 - discAt(wx, wy, wr + 0.6)) + wheel;
    }
    // The cab's window, cut out.
    eng *= 1 - boxAt(-12.7, 3.3, -9.6, 6.4);
    // The rail it stands on, and three puffs of steam going back over it.
    eng = Math.max(eng, boxAt(-17.5, -9.9, 17.5, -9.0));
    eng = Math.max(eng, discAt(6.4, 13.4, 1.5), discAt(2.6, 15.3, 2.0), discAt(-2.4, 16.4, 2.5));
    brass = Math.max(brass, eng);
    const sheen = 0.5 + 0.5 * noise(x * 0.5 + 3, y * 0.5 + 8, 4096);
    const BRASS: Rgb = [184 + sheen * 22, 150 + sheen * 20, 84 + sheen * 14];
    slate = mix(slate, BRASS, brass * 0.94);
    const on = smoothstep(R + 0.2, R - 0.2, r);
    c = mix(c, slate, on);
    h = h * (1 - on) + (0.5 + brass * 0.04 + (cloud - 0.5) * 0.02) * on;
    // The brass ring: rubbed dull, brighter along the side the light comes from.
    const ring = smoothstep(1.0, 0.65, Math.abs(r - R));
    const sun = 0.5 + 0.5 * ((dx * LIGHT_X + dy * LIGHT_Y) / (r + 1e-6));
    c = mix(c, [170 + sun * 36, 136 + sun * 32, 74 + sun * 22], ring * 0.94);
    h += ring * 0.05;
    // The bricks are a shade darker right against the ring, where they were cut to it.
    c = mix(c, shade(c, 0.8), smoothstep(R + 2.4, R + 1.0, r) * (1 - smoothstep(R + 0.4, R - 0.1, r)) * 0.45);
  }

  // The edge: a kerb of pale stone against the wall, then the band of studs, dull gold.
  if (inner > -8.2) {
    const GOLD: Rgb = [178, 148, 86];
    const bandIn = smoothstep(-7.9, -7.5, inner) * smoothstep(-3.5, -3.9, inner);
    // The studs: rows of round ones, lit on the side the light comes from, a shadow on the other.
    const sx = (dx + 200) / 1.42;
    const sy = (dy + 200) / 1.42;
    const cxs = sx - Math.floor(sx) - 0.5;
    const cys = sy - Math.floor(sy) - 0.5;
    const stud = smoothstep(0.34, 0.24, Math.hypot(cxs, cys));
    const side = (cxs * LIGHT_X + cys * LIGHT_Y) * 2.2;
    let gold: Rgb = shade(GOLD, 0.9 + grain * 0.08);
    gold = mix(gold, shade(GOLD, 1.12 + side * 0.35), stud);
    c = mix(c, gold, bandIn);
    h = h * (1 - bandIn) + (0.5 + stud * 0.07) * bandIn;
    // A dark line either side of the band, where it is let into the bricks.
    c = mix(c, shade(p.b, 0.6), Math.max(smoothstep(0.35, 0.1, Math.abs(inner + 7.7)), smoothstep(0.35, 0.1, Math.abs(inner + 3.7))) * 0.7);
    // The kerb: long pale stones, a joint every so often.
    const kerb = smoothstep(-3.5, -3.2, inner);
    const run = Math.abs(dx) > Math.abs(dy) * (HX / HY) ? dy : dx;
    const kj = smoothstep(0.3, 0.1, Math.abs(((run + 300) % 11.5) - 5.75));
    let stone: Rgb = shade(p.accent, 0.86 + grain * 0.07);
    stone = mix(stone, shade(p.accent, 0.6), kj * 0.6);
    c = mix(c, stone, kerb);
    h = h * (1 - kerb) + (0.52 - kj * 0.04) * kerb;
  }

  // Under the walls themselves, and the walls' shadow along their foot.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.b, 0.62), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.8), smoothstep(-2.4, 0, inner) * (1 - under) * 0.34);
  SIDE.h = h;
  return c;
}

/**
 * The Skate Park's trowel sweeps: for each 26-unit cell of the floor
 * (and one beyond it every way), where the middle of its fan of arcs is
 * and where in its ripple it starts. A table, filled once: these were
 * three hashes a cell, four cells a texel, and the floor took four
 * fifths of the time a floor is allowed (review, 14 Dec 2026).
 */
const SKATE_SWEEP_CELL = 26;
const SKATE_SWEEP_W = Math.ceil(TRAY_W / SKATE_SWEEP_CELL) + 3;
const SKATE_SWEEP_H = Math.ceil(TRAY_H / SKATE_SWEEP_CELL) + 3;
const SKATE_SWEEPS = (() => {
  const out = new Float64Array(SKATE_SWEEP_W * SKATE_SWEEP_H * 3);
  for (let cy = 0; cy < SKATE_SWEEP_H; cy++) {
    for (let cx = 0; cx < SKATE_SWEEP_W; cx++) {
      const kx = cx + 39;
      const ky = cy + 39;
      const k = (cy * SKATE_SWEEP_W + cx) * 3;
      out[k] = (cx - 1 + 0.5 + (hash(kx + 3, ky + 7) - 0.5) * 0.5) * SKATE_SWEEP_CELL;
      out[k + 1] = (cy - 1 + 0.5 + (hash(kx + 11, ky + 5) - 0.5) * 0.5) * SKATE_SWEEP_CELL;
      out[k + 2] = hash(kx + 17, ky + 19) * 6.283;
    }
  }
  return out;
})();

/** Where the Skate Park's paths lie on the ground's tile, and half how wide each is. */
const SKATE_PATH = { x: 64, y: 17, halfX: 14, halfY: 9 } as const;

/**
 * The Skate Park's floor (coin shop, built 14 Dec 2026): the smooth
 * poured concrete of the park's bowl, seen from above. Tinted a deep
 * plum grey, floated with a trowel so that faint fans of arcs lie
 * across it, a fine grit in it, and saw-cut expansion joints dividing
 * it into nine slabs (none down the middle). Painted on it, the way a
 * park paints its flow line: one slow S the length of the floor, a
 * band of seafoam with a thin coral line riding beside it and a pale
 * pinstripe the other side; in the middle a round emblem, a skateboard
 * wheel drawn as a burst of eight wedges in a pale ring; and in two of
 * the open corners a faded star and a faded ring. The paint is worn
 * thin where it has been ridden over. Along the foot of every wall the
 * floor lightens where it turns up into the quarter pipes, a seam
 * between each ramp panel. No lettering and no numerals.
 *
 * It was first poured blue grey with two flow lines crossing three
 * times; the review of 14 Dec 2026 found the pair read as a ribbon of
 * stripes and the blue grey as a third of the Speedway's tarmac and
 * the Train Station's bricks, so it is one line now and plum.
 *
 * It is not the Crystal Cavern's floor either (darker, cracked into
 * plates, lit from its seams): it is the only floor that is one smooth
 * pour, and the only one with a curve painted on it.
 *
 * Outside the tray: mown grass with daisies in it, and paths of pale
 * concrete slabs, one down each side of the board and one across the
 * front of it.
 */
function pouredConcrete(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const ux = ((x % SIZE) + SIZE) % SIZE;
    const uy = ((y % SIZE) + SIZE) % SIZE;
    // The grass: mown in soft diagonal bands, tufted, a daisy here and there.
    const tuft = fbm(ux * 0.25 + 11, uy * 0.25 + 3, 32);
    const blade = hash(Math.floor(ux * 2) + 3, Math.floor(uy * 2) + 17);
    const mow = 0.5 + 0.5 * Math.sin((ux + uy) * ((Math.PI * 2) / 32));
    let c = mix(p.b, p.a, 0.28 + 0.5 * tuft + 0.12 * mow);
    c = shade(c, 0.95 + blade * 0.08);
    let h = 0.5 + (tuft - 0.5) * 0.06 + (blade - 0.5) * 0.03;
    const cellX = Math.floor(ux / 8);
    const cellY = Math.floor(uy / 8);
    if (hash(cellX * 7 + 1, cellY * 13 + 2) < 0.11) {
      const fx = cellX * 8 + 2 + hash(cellX + 31, cellY + 7) * 4;
      const fy = cellY * 8 + 2 + hash(cellX + 5, cellY + 43) * 4;
      const d = Math.hypot(ux - fx, uy - fy);
      c = mix(c, [246, 242, 226], smoothstep(0.8, 0.45, d) * 0.85);
      c = mix(c, [226, 188, 96], smoothstep(0.34, 0.16, d));
    }
    // The paths: one down the tile's PATH_X (it comes out down each side of the board) and one across at PATH_Y
    // (across the front, between the near wall and the pads). Slabs 16 units square, a joint between.
    const PATH_X = SKATE_PATH.x;
    const PATH_Y = SKATE_PATH.y;
    const offX = Math.min(Math.abs(ux - PATH_X), SIZE - Math.abs(ux - PATH_X));
    const offY = Math.min(Math.abs(uy - PATH_Y), SIZE - Math.abs(uy - PATH_Y));
    const path = Math.min(offX - SKATE_PATH.halfX, offY - SKATE_PATH.halfY);
    if (path < 2) {
      const slab = hash(Math.floor(ux / 16) * 5 + 9, Math.floor(uy / 16) * 3 + 4);
      const fleck = noise(ux * 2 + 1, uy * 2 + 7, SIZE * 2);
      let pc = shade(p.accent, 0.94 + slab * 0.05 + (fleck - 0.5) * 0.05);
      const edge = gridEdge(ux, uy, 16);
      const joint = smoothstep(1.0, 0.35, edge);
      pc = mix(pc, shade(p.accent, 0.74), joint * 0.7);
      const on = smoothstep(0.9, 0.1, path);
      c = mix(c, pc, on);
      // The grass is a shade darker right against the slabs, where the mower does not reach.
      c = mix(c, shade(p.b, 0.8), smoothstep(1.6, 0.6, Math.abs(path - 1.0)) * 0.4);
      h = h * (1 - on) + (0.53 - joint * 0.05 + (fleck - 0.5) * 0.01) * on;
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The floor's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 2);

  // The concrete. A slow cloud in it, kept low so the floor is even; a fine grit; and the trowel's sweeps:
  // fans of arcs, each about wherever the finisher knelt, fading into the next.
  const cloud = fbm(x * 0.05 + 7, y * 0.05 + 3, 4096);
  const grit = hash(Math.floor(x * 3) + 5, Math.floor(y * 3) + 11);
  const fine = noise(x * 1.4 + 2, y * 1.4 + 9, 4096);
  const CELL = SKATE_SWEEP_CELL;
  // The four sweeps whose middles lie round this point: each fades out before the next one over could be nearer.
  const gx = Math.floor(x / CELL - 0.5);
  const gy = Math.floor(y / CELL - 0.5);
  let sweep = 0;
  let weight = 0;
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= 1; i++) {
      // Where the finisher knelt for this sweep, and where in its ripple it starts: looked up, not worked out
      // again for every texel (SKATE_SWEEPS below).
      const cx = gx + i + 1;
      const cy = gy + j + 1;
      const k = (cx >= 0 && cx < SKATE_SWEEP_W && cy >= 0 && cy < SKATE_SWEEP_H ? cy * SKATE_SWEEP_W + cx : 0) * 3;
      const ddx = x - SKATE_SWEEPS[k];
      const ddy = y - SKATE_SWEEPS[k + 1];
      const d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d >= CELL * 0.85) continue;
      const w = smoothstep(CELL * 0.85, CELL * 0.2, d);
      sweep += w * w * Math.sin(d * 1.05 + SKATE_SWEEPS[k + 2]);
      weight += w * w;
    }
  }
  sweep = weight > 0.02 ? sweep / weight : sweep * 50;
  let c = mix(p.b, p.a, 0.4 + cloud * 0.3 + sweep * 0.06);
  c = shade(c, 0.965 + grit * 0.04 + fine * 0.03);
  const bare = c;
  let h = 0.5 + sweep * 0.012 + (grit - 0.5) * 0.008;

  // The paint: worn, thinnest in patches where everybody rides.
  const wear = 0.84 + 0.16 * noise(x * 0.9 + 5, y * 0.9 + 1, 4096) - 0.28 * smoothstep(0.62, 0.8, noise(x * 0.16 + 9, y * 0.16 + 4, 4096));
  const CORAL: Rgb = [208, 130, 112];
  const SEA: Rgb = [110, 180, 166];
  const PALE = lift(p.accent, 0.1);
  // One flow line the length of the floor, a single slow S through the wheel in the middle (review, 14 Dec
  // 2026: two lines crossing three times were a ribbon of stripes, and the floor was theirs and not the
  // concrete's). A band of seafoam, a thin coral line riding beside it and a pale pinstripe the other side.
  const K = Math.PI / HY;
  // Wide enough that it crosses the long joints at a slant and never runs along one.
  const AMP = 30;
  const wave = AMP * Math.sin(dy * K);
  const run = Math.sqrt(1 + (AMP * K * Math.cos(dy * K)) ** 2);
  const off = (dx - wave) / run;
  let painted = 0;
  if (off > -6 && off < 7) {
    const band = smoothstep(2.1, 1.65, Math.abs(off)) * wear * 0.74;
    const rider = smoothstep(0.85, 0.5, Math.abs(off - 4.3)) * wear * 0.7;
    const pin = smoothstep(0.5, 0.24, Math.abs(off + 3.7)) * wear * 0.5;
    c = mix(c, SEA, band);
    c = mix(c, CORAL, rider);
    c = mix(c, PALE, pin);
    painted = Math.max(band, rider, pin);
  }
  // And what a park paints in the open corners of a floor, faded: a star one side of the line and a ring the other.
  {
    const sx = dx - 30;
    const sy = dy + 66;
    const sr = Math.hypot(sx, sy);
    if (sr < 7.5) {
      const turn = Math.atan2(sx, sy) / (Math.PI * 2) * 5 + 0.5;
      const k = Math.abs(turn - Math.floor(turn) - 0.5) * 2;
      const star = smoothstep(0.35, -0.1, sr - 7 * (0.44 + 0.56 * (1 - k) ** 1.7)) * wear * 0.62;
      c = mix(c, PALE, star);
      painted = Math.max(painted, star);
    }
    const rr = Math.hypot(dx + 30, dy - 66);
    if (rr < 8) {
      const ring = smoothstep(1.3, 0.9, Math.abs(rr - 5.6)) * wear * 0.6;
      const dot = smoothstep(2.1, 1.7, rr) * wear * 0.6;
      c = mix(c, CORAL, ring);
      c = mix(c, PALE, dot);
      painted = Math.max(painted, ring, dot);
    }
  }

  // The emblem in the middle: a skateboard wheel, drawn as a burst of eight wedges in a pale ring round a pale hub.
  const R = 20;
  const r = Math.hypot(dx, dy);
  if (r < R + 3) {
    const disc = smoothstep(R + 2.2, R + 1.4, r);
    c = mix(c, bare, disc);
    painted *= 1 - disc;
    const ring = smoothstep(0.45, 0.0, Math.abs(r - (R - 1.4)) - 1.3) * wear * 0.9;
    c = mix(c, PALE, ring);
    const turn = (Math.atan2(dy, dx) / (Math.PI * 2) + 0.5) * 16 + 0.5;
    const wedge = Math.floor(turn);
    const across = turn - wedge;
    // How far, along the arc, this point is from the side of its wedge.
    const side = Math.min(across, 1 - across) * ((Math.PI * 2) / 16) * r;
    const ray = wedge % 2 === 0 ? smoothstep(0.2, 0.65, side) * smoothstep(6.2, 6.9, r) * smoothstep(R - 4.0, R - 4.7, r) * wear * 0.88 : 0;
    c = mix(c, wedge % 4 === 0 ? CORAL : SEA, ray);
    const hub = smoothstep(4.7, 4.2, r) * wear * 0.9;
    c = mix(c, PALE, hub);
    c = mix(c, shade(p.b, 0.8), smoothstep(0.42, 0.14, Math.abs(r - 2.5)) * 0.7);
    painted = Math.max(painted, ring, ray, hub);
  }
  h += painted * 0.012;

  // The expansion joints: two along the floor and two across it, sawn after the pour, the paint gone from their lips.
  const cut = Math.min(Math.abs(Math.abs(dx) - HX / 2), Math.abs(Math.abs(dy) - HY / 2));
  const joint = smoothstep(0.6, 0.18, cut);
  c = mix(c, shade(p.b, 0.58), joint * 0.78);
  c = mix(c, lift(p.a, 0.14), smoothstep(0.5, 0.15, Math.abs(cut - 1.05)) * 0.16);
  h -= joint * 0.05;

  // Where the floor turns up into the quarter pipes: it lightens toward the wall, a line where the flat
  // ends and the curve begins, a fainter one half way up it, and a seam between each ramp panel.
  const turnUp = smoothstep(-8.6, -1.0, inner);
  c = mix(c, lift(p.a, 0.34), turnUp * 0.36);
  c = mix(c, shade(p.b, 0.6), smoothstep(0.5, 0.16, Math.abs(inner + 8.6)) * 0.55);
  c = mix(c, shade(p.b, 0.75), smoothstep(0.4, 0.14, Math.abs(inner + 4.4)) * 0.22);
  if (inner > -8.6) {
    const along = HX - Math.abs(dx) < HY - Math.abs(dy) ? dy + HY : dx + HX;
    const panel = Math.abs((along % 23) - 11.5);
    c = mix(c, shade(p.b, 0.7), smoothstep(11.05, 11.35, panel) * 0.4);
  }
  h += turnUp * 0.035;

  // Under the walls themselves, and the walls' shadow along their foot.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.b, 0.62), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.84), smoothstep(-2.2, 0, inner) * (1 - under) * 0.3);
  SIDE.h = h;
  return c;
}

/**
 * The Bowling Alley's floor (coin shop, built 14 Dec 2026): the
 * approach floor of a retro family bowling alley, seen from above. A
 * deep wine carpet of the kind every alley had, a fine pile in it, set
 * all over with small shapes in muted teal, mustard and rose: a
 * boomerang, a four-pointed star, a little triangle, a ring with a dot
 * in it, a squiggle, one to a square of an even grid and each turned
 * its own way, with pale flecks of confetti between. The pattern is
 * the same weight everywhere, so the floor is rich and even from across
 * the room and a pattern from close to. A plain band is bound round
 * the edge inside two thin lines. Let into the middle is a round of
 * polished lane wood, maple boards laid the way the lanes run, in a
 * ring of walnut between two lines of brass, and inlaid in it a pin
 * standing and a ball beside it. No lettering and no numerals.
 *
 * It is not the Toy Blocks' play mat (pale, plain, stitched) or any
 * of the blue grey floors (the Speedway's tarmac, the Train Station's
 * brick, the Skate Park's concrete): it is the only wine floor (it was
 * plum until the review of 14 Dec 2026, which found it too like the
 * Skate Park's plum gray at a glance) and the only one with solid
 * shapes scattered on it.
 *
 * Outside the tray: the alley's own carpet, a deep teal, quieter, a
 * small mustard diamond and a small dark cross turn about on a grid.
 */
function cosmicCarpet(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // A grid 16 units square: eight each way across the tile that repeats.
    const CELL = 16;
    const N = SIZE / CELL;
    const tx = Math.floor(x / CELL);
    const ty = Math.floor(y / CELL);
    const wx = ((tx % N) + N) % N;
    const wy = ((ty % N) + N) % N;
    const fx = x - tx * CELL - CELL / 2;
    const fy = y - ty * CELL - CELL / 2;
    const pile = noise(x * 2.1 + 5, y * 2.1 + 9, SIZE * 2.1);
    const twill = 0.5 + 0.5 * Math.sin((x + y) * (Math.PI / 2));
    let c = mix(p.a, p.b, 0.3 + pile * 0.4 + twill * 0.12);
    c = shade(c, 0.97 + noise(x * 0.25 + 3, y * 0.25 + 1, SIZE * 0.25) * 0.05);
    let h = 0.5 + (pile - 0.5) * 0.03;
    if ((wx + wy) % 2 === 0) {
      // A diamond, in outline.
      const d = Math.abs(fx) + Math.abs(fy);
      const line = smoothstep(0.55, 0.25, Math.abs(d - 3.1));
      c = mix(c, shade(p.accent, 0.9 + pile * 0.12), line * 0.4);
      h -= line * 0.012;
    } else {
      // A little cross, darker than the carpet.
      const arm = Math.min(Math.abs(fx), Math.abs(fy));
      const reach = Math.max(Math.abs(fx), Math.abs(fy));
      const cross = smoothstep(0.55, 0.25, arm) * smoothstep(2.3, 1.9, reach);
      c = mix(c, shade(p.b, 0.66), cross * 0.45);
      h -= cross * 0.012;
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The carpet's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 2);

  // The pile: a fine grain, and the faint twill of the weave under it. Close tones: it is a floor to roll dice on.
  const pile = noise(x * 2.3 + 11, y * 2.3 + 3, 4096);
  const tuft = hash(Math.floor(x * 2) + 5, Math.floor(y * 2) + 13);
  const twill = 0.5 + 0.5 * Math.sin((x - y) * (Math.PI / 1.5));
  let c = mix(p.a, p.b, 0.16 + pile * 0.34 + twill * 0.1 + tuft * 0.08);
  let h = 0.5 + (pile - 0.5) * 0.035 + (tuft - 0.5) * 0.01;

  const TEAL: Rgb = [58, 138, 136];
  const MUSTARD: Rgb = [186, 150, 66];
  // A dusty rose, paler than a coral: on a wine carpet a coral is too near the Red face.
  const CORAL: Rgb = [210, 142, 128];
  const R = 26;
  const r = Math.hypot(dx, dy);
  // How much of the pattern there is here: all of it out on the carpet, none in the bound edge or under the wood.
  const field = smoothstep(-7.2, -8.4, inner) * smoothstep(R + 1.6, R + 3.2, r);

  if (field > 0) {
    // Confetti: a pale fleck in about one in three of a fine grid's squares, each off to one side of its square.
    const F = 3.83;
    const gx = Math.floor((dx + HX) / F);
    const gy = Math.floor((dy + HY) / F);
    if (hash(gx * 5 + 1, gy * 3 + 7) < 0.3) {
      const ox = (gx + 0.3 + hash(gx + 31, gy + 17) * 0.4) * F - HX;
      const oy = (gy + 0.3 + hash(gx + 9, gy + 53) * 0.4) * F - HY;
      const fleck = smoothstep(0.62, 0.3, Math.hypot(dx - ox, dy - oy)) * field;
      c = mix(c, lift(p.a, 0.3), fleck * 0.6);
    }
    // The shapes: one to a square, eight squares across and sixteen down, three colors going round so that
    // no two the same are side by side, each turned its own way and set a little off the middle of its square.
    const G = (HX * 2) / 8;
    const col = Math.floor((dx + HX) / G);
    const row = Math.floor((dy + HY) / G);
    const k1 = hash(col * 7 + 3, row * 13 + 5);
    const k2 = hash(col * 3 + 41, row * 5 + 23);
    const k3 = hash(col + 67, row + 29);
    const mx = (col + 0.5 + (k1 - 0.5) * 0.3) * G - HX;
    const my = (row + 0.5 + (k2 - 0.5) * 0.3) * G - HY;
    const turn = k3 * Math.PI * 2;
    const ca = Math.cos(turn);
    const sa = Math.sin(turn);
    const u = (dx - mx) * ca + (dy - my) * sa;
    const v = -(dx - mx) * sa + (dy - my) * ca;
    const kind = (((col * 2 + row * 3) % 5) + 5) % 5;
    // How far outside the shape this point is: negative inside it.
    let d: number;
    if (kind === 0) {
      // A boomerang: two arms from an elbow, each thinning to its tip.
      const au = Math.abs(u);
      const t = Math.max(0, Math.min(1, (au * 0.8 + (v + 1.2) * 0.6) / 4.2));
      d = Math.hypot(au - t * 3.36, v + 1.2 - t * 2.52) - (1.05 - t * 0.6);
    } else if (kind === 1) {
      // A star of four points, the long ones up and down.
      d = (Math.sqrt(Math.abs(u) / 2.3) + Math.sqrt(Math.abs(v) / 3.5) - 1) * 1.6;
    } else if (kind === 2) {
      // A little triangle.
      d = Math.max(Math.abs(u) * 0.866 + v * 0.5, -v) - 1.5;
    } else if (kind === 3) {
      // A ring with a dot in it.
      const rr = Math.hypot(u, v);
      d = Math.min(Math.abs(rr - 2.4) - 0.42, rr - 0.75);
    } else {
      // A squiggle.
      d = Math.max(Math.abs(v - Math.sin(u * 1.25) * 1.05) - 0.5, Math.abs(u) - 3.5);
    }
    const hue = [TEAL, MUSTARD, CORAL][(((col + row * 2) % 3) + 3) % 3];
    const on = smoothstep(0.3, -0.3, d) * field;
    // Woven in, not painted on: the pile shows through it, and it lies a hair lower than the carpet round it.
    c = mix(c, shade(hue, 0.86 + pile * 0.2), on * 0.74);
    c = mix(c, shade(p.b, 0.7), smoothstep(0.9, 0.3, Math.abs(d - 0.45)) * (1 - on) * field * 0.22);
    h -= on * 0.014;
  }

  // The bound edge: a plain band between two thin lines, mustard inside and teal outside.
  const band = smoothstep(-7.6, -6.6, inner);
  c = mix(c, shade(p.b, 0.9 + pile * 0.12), band * 0.55);
  c = mix(c, shade(MUSTARD, 0.92), smoothstep(0.42, 0.18, Math.abs(inner + 7.1)) * 0.8);
  c = mix(c, shade(TEAL, 0.95), smoothstep(0.34, 0.14, Math.abs(inner + 5.6)) * 0.7);

  // The round of lane wood in the middle.
  if (r < R + 2) {
    const BW = 2.05;
    const board = Math.floor((dx + 60) / BW);
    const bx = (dx + 60) / BW - board;
    const id = hash(board * 7 + 3, 11);
    // Each board broken into lengths, the breaks staggered.
    const along = (dy + 60 + id * 40) / 17;
    const piece = Math.floor(along);
    const pid = hash(board * 3 + 5, piece * 7 + 1);
    const grain = noise(x * 2.6 + board * 7.1, y * 0.2 + 3, 4096);
    let wood = shade(p.accent, 0.87 + pid * 0.14 + grain * 0.07);
    const joint = Math.max(smoothstep(0.1, 0.03, Math.min(bx, 1 - bx)), smoothstep(0.012, 0.004, Math.min(along - piece, 1 - (along - piece))));
    wood = mix(wood, shade(p.accent, 0.62), joint * 0.6);
    // Polished: the lamps lie on it in one long soft band.
    wood = lift(wood, 0.1 * smoothstep(7, 0, Math.abs(dx * 0.6 + dy * 0.8 + 6)));
    let hw = 0.5 - joint * 0.012;

    const INK: Rgb = [70, 44, 34];
    // The pin: its outline is a pin's, foot to crown, the crown toward the far end of the board.
    const pu = dx + 5.2;
    const pv = (dy + 9.5) / 19.5;
    if (pv > -0.05 && pv < 1.05) {
      // How wide a pin is at each height, as on the lathe (bowlingalleyBoard.tsx, PIN_PROFILE).
      const PW = [0.105, 0.175, 0.2, 0.185, 0.12, 0.083, 0.08, 0.115, 0.11, 0.0];
      const PH = [0, 0.14, 0.3, 0.44, 0.6, 0.68, 0.76, 0.86, 0.94, 1];
      let half = 0;
      for (let i = 0; i < 9; i++) {
        if (pv >= PH[i] && pv <= PH[i + 1]) {
          const t = (pv - PH[i]) / (PH[i + 1] - PH[i]);
          half = PW[i] + (PW[i + 1] - PW[i]) * t * t * (3 - 2 * t);
        }
      }
      // The crown is round.
      if (pv > 0.94) half = 0.11 * Math.sqrt(Math.max(0, 1 - ((pv - 0.94) / 0.06) ** 2));
      const dPin = pv < 0 || pv > 1 ? 1 : Math.abs(pu) - half * 19.5;
      const inPin = smoothstep(0.25, -0.25, dPin);
      const neck = pv > 0.6 && pv < 0.76 && (pv < 0.665 || pv > 0.695) ? 1 : 0;
      const holly: Rgb = neck ? [184, 92, 80] : [236, 226, 204];
      wood = mix(wood, shade(holly, 0.94 + grain * 0.08), inPin);
      wood = mix(wood, INK, smoothstep(0.5, 0.15, Math.abs(dPin)) * 0.85);
      hw -= smoothstep(0.5, 0.15, Math.abs(dPin)) * 0.02;
    }
    // The ball beside it: teal, a paler swirl through it, its three holes.
    const qx = dx - 6.4;
    const qy = dy + 3.6;
    const rb = Math.hypot(qx, qy);
    const BR = 6.6;
    if (rb < BR + 1) {
      const swirl = Math.sin(qx * 0.75 + Math.sin(qy * 0.6 + 1.3) * 1.7 + qy * 0.4);
      let ballC: Rgb = mix([44, 118, 122], [96, 168, 164], smoothstep(0.35, 0.8, swirl));
      const hole = Math.min(Math.hypot(qx + 1.1, qy - 2.5), Math.hypot(qx - 1.3, qy - 2.5), Math.hypot(qx - 0.1, qy - 0.2) * 0.9);
      ballC = mix(ballC, [28, 30, 44], smoothstep(1.0, 0.7, hole));
      // A glint, on the side the light comes from.
      ballC = lift(ballC, 0.4 * smoothstep(1.6, 0.4, Math.hypot(qx - 2.7, qy - 1.2 - 2.2)));
      wood = mix(wood, ballC, smoothstep(BR + 0.25, BR - 0.25, rb));
      wood = mix(wood, INK, smoothstep(0.5, 0.15, Math.abs(rb - BR)) * 0.85);
      hw -= smoothstep(0.5, 0.15, Math.abs(rb - BR)) * 0.02;
    }

    // The walnut ring round the wood, a line of brass along each side of it.
    const ring = smoothstep(R - 3.3, R - 2.9, r);
    const walnut = shade([104, 66, 44], 0.9 + grain * 0.16 + pid * 0.06);
    wood = mix(wood, walnut, ring);
    const lit = 0.5 + 0.5 * ((dx * LIGHT_X + dy * LIGHT_Y) / (r + 1e-6));
    const BRASS: Rgb = [170 + lit * 34, 134 + lit * 30, 72 + lit * 22];
    const lines = Math.max(smoothstep(0.55, 0.3, Math.abs(r - (R - 3.1))), smoothstep(0.6, 0.35, Math.abs(r - (R - 0.45))));
    wood = mix(wood, BRASS, lines * 0.92);
    hw += lines * 0.04;

    const on = smoothstep(R + 0.2, R - 0.2, r);
    c = mix(c, wood, on);
    h = h * (1 - on) + hw * on;
    // The carpet is a shade darker right against the wood, where it is tucked under the brass.
    c = mix(c, shade(c, 0.78), smoothstep(R + 2.4, R + 0.8, r) * (1 - on) * 0.55);
  }

  // Under the walls themselves, and the walls' shadow along their foot.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.b, 0.6), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.8), smoothstep(-2.6, 0, inner) * (1 - under) * 0.34);
  SIDE.h = h;
  return c;
}

/**
 * The Arcade's floor (coin shop, built 14 Dec 2026): the carpet in the
 * middle of a retro game arcade, seen from above. A charcoal carpet
 * with a little green in it, a fine pile, and drawn all over it in
 * thin lines, as if in light, the small shapes an arcade carpet has:
 * a zigzag, a triangle in outline, three dashes, half a ring, each
 * turned its own way, in a muted aqua, amber and pink, the rows set
 * half a step along from one another like bricks so that no line of
 * them runs straight up the board. The pattern is the same weight
 * everywhere: dark and even from across the room. A row of little
 * floor lamps is let into it all the way round the edge. In the
 * middle is a round plate of dark metal with a ring of floor lamps
 * round it and, inlaid in it, a stick seen from above (a ball on a
 * round foot) with eight arrows pointing out from it, one for each
 * way a stick goes. No lettering and no numerals.
 *
 * It is not the Bowling Alley's carpet (plum, with solid shapes one to
 * a square) or any of the blue grey floors: it is the darkest floor in
 * the game, the only one drawn in line, and the only one with lamps
 * let into it.
 *
 * Outside the tray: the aisles' carpet, a deep ink blue, with wavy
 * ribbons running the length of it in dim aqua and pink and a small
 * amber diamond between them.
 */
function arcadeCarpet(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  const AQUA: Rgb = [70, 168, 160];
  const AMBER: Rgb = [206, 156, 70];
  const PINK: Rgb = [198, 92, 146];
  if (!tray) {
    // Ribbons 16 units apart, eight across the tile that repeats; each waves twice in the tile's length.
    const CELL = 16;
    const N = SIZE / CELL;
    const pile = noise(x * 2.1 + 5, y * 2.1 + 9, SIZE * 2.1);
    const cloud = noise(x * 0.25 + 3, y * 0.25 + 1, SIZE * 0.25);
    const twill = 0.5 + 0.5 * Math.sin((x - y) * (Math.PI / 2));
    let c = mix(p.b, p.a, 0.25 + pile * 0.45 + twill * 0.1);
    c = shade(c, 0.96 + cloud * 0.07);
    let h = 0.5 + (pile - 0.5) * 0.03;
    // The nearest ribbon: the one in this column, or the one in the next if that has waved over this way.
    let best = 99;
    let which = 0;
    const tx = Math.floor(x / CELL);
    for (let k = -1; k <= 1; k++) {
      const col = (((tx + k) % N) + N) % N;
      const mid = (tx + k + 0.5) * CELL + 3.4 * Math.sin((y * Math.PI * 4) / SIZE + col * 2.4);
      const d = Math.abs(x - mid);
      if (d < best) {
        best = d;
        which = col;
      }
    }
    const hue = which % 2 ? PINK : AQUA;
    const line = smoothstep(0.95, 0.4, best);
    c = mix(c, shade(hue, 0.8 + pile * 0.2), line * 0.24);
    c = mix(c, hue, smoothstep(3.2, 0.6, best) * (1 - line) * 0.04);
    h -= line * 0.012;
    // A diamond between the ribbons, every 16 units along, the rows half a step apart.
    const gx = Math.round(x / CELL);
    const wx = ((gx % N) + N) % N;
    const fy = y + (wx % 2) * (CELL / 2);
    const dia = Math.abs(x - gx * CELL) + Math.abs(fy - Math.floor(fy / CELL) * CELL - CELL / 2);
    const dot = smoothstep(1.5, 0.9, dia);
    c = mix(c, shade(p.accent, 0.9 + pile * 0.14), dot * 0.34);
    SIDE.h = h - dot * 0.01;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The carpet's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 2);

  // The pile: a fine grain and the tufts of it. Close tones: it is a floor to roll dice on.
  const pile = noise(x * 2.3 + 11, y * 2.3 + 3, 4096);
  const tuft = hash(Math.floor(x * 2) + 5, Math.floor(y * 2) + 13);
  const cloud = noise(x * 0.07 + 2, y * 0.07 + 6, 4096);
  let c = mix(p.b, p.a, 0.2 + pile * 0.44 + tuft * 0.12 + cloud * 0.12);
  let h = 0.5 + (pile - 0.5) * 0.035 + (tuft - 0.5) * 0.01;

  const R = 25;
  const r = Math.hypot(dx, dy);
  // How much of the pattern there is here: all of it out on the carpet, none along the edge or under the plate.
  const field = smoothstep(-7.4, -8.6, inner) * smoothstep(R + 1.4, R + 3.0, r);

  if (field > 0) {
    // The shapes: one to a place, nine places across and eighteen rows down, every other row set half a place
    // along. Each is turned its own way and set a little off the middle of its place.
    const G = (HX * 2) / 9;
    const row = Math.floor((dy + HY) / G);
    const sx = dx + HX + (((row % 2) + 2) % 2) * (G / 2);
    const col = Math.floor(sx / G);
    const k1 = hash(col * 7 + 3, row * 13 + 5);
    const k2 = hash(col * 3 + 41, row * 5 + 23);
    const k3 = hash(col + 67, row + 29);
    const mx = (col + 0.5 + (k1 - 0.5) * 0.24) * G;
    const my = (row + 0.5 + (k2 - 0.5) * 0.24) * G - HY;
    const turn = k3 * Math.PI * 2;
    const ca = Math.cos(turn);
    const sa = Math.sin(turn);
    const u = (sx - mx) * ca + (dy - my) * sa;
    const v = -(sx - mx) * sa + (dy - my) * ca;
    const kind = (((col * 3 + row * 2) % 4) + 4) % 4;
    // How far from the middle of the line this point is.
    let d: number;
    if (kind === 0) {
      // A zigzag of three teeth.
      const f = u / 2.3 + 0.25;
      const saw = Math.abs(f - Math.floor(f) - 0.5) * 4 - 1;
      d = Math.max(Math.abs(v - saw * 1.15) * 0.75, Math.abs(u) - 3.5);
    } else if (kind === 1) {
      // A triangle, in outline.
      d = Math.abs(Math.max(Math.abs(u) * 0.866 + v * 0.5, -v) - 1.85);
    } else if (kind === 2) {
      // Three dashes side by side, the middle one longer.
      const lane = Math.max(-1, Math.min(1, Math.round(v / 1.75)));
      d = Math.max(Math.abs(v - lane * 1.75), Math.abs(u) - (lane === 0 ? 3.2 : 2.0));
    } else {
      // Half a ring.
      d = Math.max(Math.abs(Math.hypot(u, v) - 2.5), -v - 0.2);
    }
    const hue = [AQUA, AMBER, PINK][(((col + row * 2) % 3) + 3) % 3];
    const line = smoothstep(0.62, 0.3, d) * field;
    // Drawn in light: the line itself, and a faint bloom of its color on the pile round it.
    c = mix(c, hue, smoothstep(2.0, 0.5, d) * (1 - line) * field * 0.1);
    c = mix(c, shade(hue, 0.88 + pile * 0.16), line * 0.82);
    h -= line * 0.012;
    glowAt(line * 0.2, hue);
  }

  // The edge: a plain band, and little floor lamps let into it all the way round, a hand apart, in three colors turn about.
  const band = smoothstep(-7.4, -6.6, inner);
  c = mix(c, shade(p.b, 0.86 + pile * 0.14), band * 0.6);
  c = mix(c, shade(p.accent, 0.9), smoothstep(0.34, 0.14, Math.abs(inner + 7.0)) * 0.7);
  if (inner > -5.6 && inner < -2.4) {
    const S = 4.6;
    // Along whichever side of the board this point is nearest.
    const alongX = HY - Math.abs(dy) < HX - Math.abs(dx);
    const along = alongX ? dx : dy;
    const n = Math.round(along / S);
    const reach = alongX ? HX : HY;
    if (Math.abs(n * S) < reach - 3.4) {
      const dl = Math.hypot(along - n * S, inner + 4.0);
      const hue = [AMBER, PINK, AQUA][(((n + (alongX ? 1 : 0)) % 3) + 3) % 3];
      const lamp = smoothstep(0.95, 0.6, dl);
      c = mix(c, shade(p.b, 0.55), smoothstep(1.5, 1.1, dl) * (1 - lamp) * 0.8);
      c = mix(c, lift(hue, 0.25 * smoothstep(0.7, 0.1, Math.hypot(along - n * S - 0.25, inner + 4.25))), lamp);
      h += lamp * 0.03;
      glowAt(lamp * 0.45, hue);
    }
  }

  // The plate in the middle.
  if (r < R + 2) {
    const grit = hash(Math.floor(x * 3) + 19, Math.floor(y * 3) + 23);
    const ang = Math.atan2(dy, dx);
    // Brushed round and round: fine rings in it.
    const brush = noise(r * 3.1 + 7, ang * 5 + 3, 4096);
    let plate: Rgb = [50 + brush * 12 + grit * 4, 62 + brush * 12 + grit * 4, 68 + brush * 13 + grit * 4];
    let hp = 0.5;
    const lit = 0.5 + 0.5 * ((dx * LIGHT_X + dy * LIGHT_Y) / (r + 1e-6));
    const STEEL: Rgb = [128 + lit * 50, 138 + lit * 50, 148 + lit * 50];

    // The eight arrows: the four up, down and across are amber and longer, the four between are aqua.
    const SECT = Math.PI / 4;
    const idx = Math.round(ang / SECT);
    const a8 = ang - idx * SECT;
    const ax = r * Math.cos(a8);
    const ay = Math.abs(r * Math.sin(a8));
    const main = (((idx % 2) + 2) % 2) === 0;
    const tip = main ? 16.6 : 14.6;
    const neck = tip - (main ? 4.6 : 3.8);
    const head = ax > neck && ax < tip ? ((tip - ax) / (tip - neck)) * (main ? 3.1 : 2.5) - ay : -1;
    const shaft = ax > 8.6 && ax <= neck + 0.2 ? (main ? 1.05 : 0.8) - ay : -1;
    const arrow = Math.max(head, shaft);
    const on = smoothstep(-0.2, 0.25, arrow);
    plate = mix(plate, shade(main ? AMBER : AQUA, 0.9 + brush * 0.14), on * 0.94);
    plate = mix(plate, [26, 32, 36], smoothstep(0.55, 0.2, Math.abs(arrow + 0.2)) * (1 - on) * 0.7);
    hp += on * 0.02;

    // The stick: a round foot with a steel ring, and the ball on top of it, lit from the light's side.
    if (r < 7.6) {
      const foot = smoothstep(7.4, 6.9, r);
      plate = mix(plate, [24, 28, 32], foot);
      plate = mix(plate, STEEL, smoothstep(0.5, 0.2, Math.abs(r - 6.5)) * 0.9);
      // The ball stands off to the light's side of its foot, as a stick leaned over does from above.
      const bx = dx - 0.8;
      const by = dy + 0.9;
      const rb = Math.hypot(bx, by);
      const BR = 4.1;
      // Its shadow on the foot.
      plate = mix(plate, [10, 12, 14], smoothstep(BR + 1.2, BR - 0.6, Math.hypot(bx + 1.1, by - 1.2)) * 0.7);
      const round = Math.sqrt(Math.max(0, 1 - (rb / BR) * (rb / BR)));
      let ballC: Rgb = shade(PINK, 0.62 + 0.5 * round);
      ballC = lift(ballC, 0.55 * smoothstep(1.5, 0.3, Math.hypot(bx - 1.3, by + 1.4)));
      const onBall = smoothstep(BR + 0.2, BR - 0.2, rb);
      plate = mix(plate, ballC, onBall);
      plate = mix(plate, [60, 22, 44], smoothstep(0.45, 0.15, Math.abs(rb - BR)) * 0.7);
      hp += onBall * 0.05 * round;
    }

    // The band the lamps are set in, a line of steel along each side of it, and the lamps.
    const ringBand = smoothstep(18.6, 19.1, r);
    plate = mix(plate, [26, 31, 34], ringBand);
    const lines = Math.max(smoothstep(0.5, 0.25, Math.abs(r - 18.9)), smoothstep(0.55, 0.3, Math.abs(r - (R - 0.5))));
    plate = mix(plate, STEEL, lines * 0.9);
    hp += lines * 0.035;
    const LAMPS = 16;
    const li = Math.round((ang / (Math.PI * 2)) * LAMPS);
    const la = (li / LAMPS) * Math.PI * 2;
    const dl = Math.hypot(dx - Math.cos(la) * 21.7, dy - Math.sin(la) * 21.7);
    const lamp = smoothstep(1.55, 1.2, dl);
    const WARM: Rgb = [255, 226, 160];
    plate = mix(plate, [14, 16, 18], smoothstep(2.1, 1.7, dl) * (1 - lamp) * 0.8);
    plate = mix(plate, lift(shade(WARM, 0.9), 0.5 * smoothstep(1.0, 0.2, Math.hypot(dx - Math.cos(la) * 21.7 - 0.35, dy - Math.sin(la) * 21.7 + 0.35))), lamp);
    hp += lamp * 0.03;

    const onPlate = smoothstep(R + 0.2, R - 0.2, r);
    c = mix(c, plate, onPlate);
    h = h * (1 - onPlate) + hp * onPlate;
    if (onPlate > 0.5) glowAt(lamp * 0.5, WARM);
    // The carpet is a shade darker right against the plate, where it is tucked under the steel.
    c = mix(c, shade(c, 0.74), smoothstep(R + 2.2, R + 0.6, r) * (1 - onPlate) * 0.55);
  }

  // Under the walls themselves, and the walls' shadow along their foot.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.b, 0.6), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.8), smoothstep(-2.4, 0, inner) * (1 - under) * 0.34);
  SIDE.h = h;
  return c;
}

/** The Hedge Maze's labyrinth: how big the mosaic in the middle is, how wide one course of setts, and how many rings the labyrinth has. */
const MAZE_PAVING = { medallion: 15.4, course: 4.4, rings: 6 } as const;

/**
 * The Hedge Maze's floor (coin shop, built 14 Dec 2026): the paved
 * court at the heart of the maze, seen from above. Small setts of
 * terracotta laid in rings about the middle of the court, each its own
 * close shade with a hair of a joint round it and one in ten fired
 * ochre; and drawn on them in lines of paler ochre setts a walking
 * labyrinth: six rings, each with one gap in it and one bar across
 * the path, so that there is a way to walk from the opening toward the
 * player round and round to the middle. In the middle is a mosaic: a
 * compass sun of sixteen rays, eight long and eight short, gold and
 * buff on deep brown, each long ray in a light half and a dark half,
 * a round of verdigris at its heart and a band of small blocks round
 * it. Beyond the labyrinth the same rings of setts run on, a hair
 * deeper, to a border of ochre setts laid straight along the foot of
 * the hedges. No lettering and no numerals.
 *
 * It is not the Twinkle Market's brick (straight courses, snow in the
 * joints) or the Bakery's walnut (square blocks, darker and browner):
 * it is the only floor laid in rings.
 *
 * Outside the tray: the maze's paths, raked gravel the color of
 * biscuit with the rake's lines in it, leaves from the hedges and
 * petals from the roses lying about.
 */
function labyrinthPaving(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const ux = ((x % SIZE) + SIZE) % SIZE;
    const uy = ((y % SIZE) + SIZE) % SIZE;
    // Gravel: soft patches of two close biscuits, a fine speckle of stones, a paler and a darker pebble here and there.
    // (Every scale divides the 128-unit tile a whole number of times, so the gravel repeats without a seam.)
    const patch = fbm(ux * 0.5 + 7, uy * 0.5 + 3, SIZE * 0.5);
    const grit = hash(Math.floor(ux * 2) + 3, Math.floor(uy * 2) + 11);
    const pebble = hash(Math.floor(ux * 0.75) + 31, Math.floor(uy * 0.75) + 5);
    let c = mix(p.b, p.a, 0.2 + patch * 0.6);
    c = shade(c, 0.93 + grit * 0.12);
    c = mix(c, lift(p.a, 0.3), smoothstep(0.9, 0.96, pebble) * 0.5);
    c = mix(c, shade(p.b, 0.72), smoothstep(0.1, 0.04, pebble) * 0.5);
    // The rake: fine lines along each path, swung a little, lit on one side.
    const rake = Math.sin(((ux + Math.sin((uy / 64) * Math.PI * 2) * 3) / 4) * Math.PI * 2);
    c = shade(c, 1 + rake * 0.028);
    let h = 0.5 + (grit - 0.5) * 0.07 + rake * 0.025;
    // Leaves and petals: one to a 16-unit square at most, in a little under half of them.
    const cx = Math.floor(ux / 16);
    const cy = Math.floor(uy / 16);
    const pick = hash(cx * 7 + 1, cy * 13 + 2);
    if (pick < 0.46) {
      const fx = cx * 16 + 3 + hash(cx + 31, cy + 7) * 10;
      const fy = cy * 16 + 3 + hash(cx + 5, cy + 43) * 10;
      const turn = hash(cx + 17, cy + 29) * Math.PI;
      const px = (ux - fx) * Math.cos(turn) + (uy - fy) * Math.sin(turn);
      const py = -(ux - fx) * Math.sin(turn) + (uy - fy) * Math.cos(turn);
      const petal = pick < 0.24;
      const d = Math.hypot(px / (petal ? 1.05 : 1.7), py / (petal ? 0.8 : 0.62));
      const on = smoothstep(1.0, 0.7, d);
      const leaf: Rgb = pick < 0.36 ? [86, 128, 76] : [124, 150, 84];
      c = mix(c, petal ? (pick < 0.12 ? p.accent : [240, 226, 196]) : leaf, on * 0.92);
      // A dark hair under one side of it, so that it lies ON the gravel.
      c = mix(c, shade(p.b, 0.7), smoothstep(1.35, 1.0, d) * (1 - on) * 0.35);
      h += on * 0.04;
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The court's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 1.5);
  const r = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const TAU = Math.PI * 2;
  const grain = noise(x * 1.7 + 5, y * 1.7 + 9, 4096);
  const OCHRE: Rgb = [176, 130, 68];
  const GOLD: Rgb = [206, 162, 86];
  const BUFF: Rgb = [202, 176, 126];
  const R0 = MAZE_PAVING.medallion;
  const W = MAZE_PAVING.course;
  const RINGS = MAZE_PAVING.rings;
  const RL = R0 + RINGS * W;
  let c: Rgb;
  let h: number;

  if (r >= R0) {
    // The setts: laid in rings, each ring cut into as many as fit, no two rings' joints in line.
    const q = (r - R0) / W;
    const ring = Math.floor(q);
    const fr = q - ring;
    const rmid = R0 + (ring + 0.5) * W;
    const n = Math.max(10, Math.round((TAU * rmid) / 5.6));
    const u = (ang / TAU + 0.5 + hash(ring * 7 + 1, 3)) * n;
    const iu = Math.floor(u);
    const fu = u - iu;
    const cell = ((iu % n) + n) % n;
    const id1 = hash(cell * 13 + ring * 57 + 3, ring * 31 + 7);
    const id2 = hash(cell * 5 + ring * 11 + 41, ring * 17 + 23);
    const seam = Math.min(Math.min(fu, 1 - fu) * ((TAU * r) / n), Math.min(fr, 1 - fr) * W);
    // Close shades of the one terracotta; one sett in ten fired ochre.
    c = mix(p.b, p.a, 0.18 + id1 * 0.62);
    c = mix(c, OCHRE, smoothstep(0.88, 0.91, id2) * 0.3);
    if (r > RL) c = mix(c, p.b, 0.08);
    c = shade(c, 0.955 + grain * 0.07);
    const joint = smoothstep(0.62, 0.2, seam);
    c = mix(c, shade(p.b, 0.58), joint * 0.62);
    h = 0.5 + 0.05 * smoothstep(0.15, 1.0, seam) + (grain - 0.5) * 0.012;

    // The labyrinth, in lines of paler setts along the joints between the rings.
    if (r < RL + 1.4) {
      const k = Math.round((r - R0) / W);
      const off = Math.abs(r - (R0 + k * W));
      const outer = k === RINGS;
      let line = k >= 1 && k <= RINGS ? smoothstep(outer ? 0.95 : 0.66, outer ? 0.65 : 0.36, off) : 0;
      if (line > 0) {
        // One gap in every ring: each a quarter turn on from the last, and the outermost toward the player.
        const axis = outer ? -Math.PI / 2 : (k % 4) * (Math.PI / 2) + Math.PI / 4;
        let da = ang - axis;
        da -= Math.round(da / TAU) * TAU;
        // (Wide enough to be seen from the game's camera: a ring with no way through it that shows is a stripe, not a labyrinth.)
        line *= smoothstep(outer ? 5.2 : 4.3, outer ? 6.0 : 5.1, Math.abs(da) * r);
      }
      if (ring >= 1 && ring < RINGS) {
        // One bar across every path, half a turn round from where it is entered.
        const axis = ((ring + 2) % 4) * (Math.PI / 2) + Math.PI / 4;
        let da = ang - axis;
        da -= Math.round(da / TAU) * TAU;
        line = Math.max(line, smoothstep(0.66, 0.36, Math.abs(da) * r));
      }
      if (line > 0) {
        // The line is itself small setts: a joint across it every unit and a half.
        const along = ang * r;
        const tick = smoothstep(0.3, 0.12, Math.abs((((along / 1.6) % 1) + 1) % 1 - 0.5) * 1.6);
        let lc = mix(OCHRE, BUFF, 0.1 + id1 * 0.25);
        lc = shade(lc, 0.95 + grain * 0.07);
        lc = mix(lc, shade(OCHRE, 0.62), tick * 0.45);
        c = mix(c, lc, line * 0.7);
        h = h * (1 - line) + (0.53 - tick * 0.03) * line;
      }
    }
  } else {
    // The mosaic: small square tesserae, each its own shade, a hair of grout between.
    const T = 1.55;
    const tx = (dx + 200) / T;
    const ty = (dy + 200) / T;
    const tid = hash(Math.floor(tx) * 3 + 7, Math.floor(ty) * 5 + 11);
    const grout = smoothstep(0.16, 0.05, Math.min(tx - Math.floor(tx), 1 - (tx - Math.floor(tx)), ty - Math.floor(ty), 1 - (ty - Math.floor(ty))));
    const field: Rgb = shade(p.b, 0.6 + tid * 0.1);
    c = field;
    // A fine gold circle behind the rays.
    c = mix(c, shade(GOLD, 0.82), smoothstep(0.42, 0.18, Math.abs(r - 11.3)) * 0.8);
    // The rays: sixteen, long and short by turns, each a spear from the heart outward.
    const sector = ang / (Math.PI / 8);
    const kray = Math.round(sector);
    const long = ((kray % 2) + 2) % 2 === 0;
    const da = (sector - kray) * (Math.PI / 8);
    const RIN = 3.4;
    const reach = long ? 13.3 : 9.0;
    const half = (long ? 2.6 : 1.85) * (1 - (r - RIN) / (reach - RIN));
    const ray = r > RIN - 0.2 ? smoothstep(0.24, -0.24, Math.abs(da) * r - half) : 0;
    if (ray > 0) {
      // Each ray in a light half and a dark half, the way a compass rose is cut.
      const light = da * (long ? 1 : -1) > 0;
      const rc: Rgb = long ? (light ? GOLD : shade(OCHRE, 0.86)) : light ? BUFF : shade(BUFF, 0.78);
      c = mix(c, shade(rc, 0.93 + tid * 0.1), ray);
    }
    // The heart: a round of verdigris in a gold ring, a gold stud in the middle of it.
    if (r < RIN + 0.3) {
      const heart = smoothstep(RIN + 0.2, RIN - 0.2, r);
      let hc: Rgb = r > 2.5 ? shade(GOLD, 0.92 + tid * 0.1) : [72 + tid * 14, 124 + tid * 12, 118 + tid * 12];
      hc = mix(hc, GOLD, smoothstep(1.15, 0.8, r));
      c = mix(c, hc, heart);
    }
    // The band round it: small blocks, ochre and brown by turns, a gold line either side.
    if (r > R0 - 1.9) {
      const band = smoothstep(R0 - 1.75, R0 - 1.45, r);
      const block = Math.floor((ang / TAU + 0.5) * 40) % 2 === 0;
      let bc: Rgb = block ? shade(OCHRE, 0.94 + tid * 0.08) : shade(p.b, 0.74 + tid * 0.08);
      const edge = Math.max(smoothstep(0.32, 0.12, Math.abs(r - (R0 - 1.55))), smoothstep(0.32, 0.12, Math.abs(r - (R0 - 0.2))));
      bc = mix(bc, GOLD, edge);
      c = mix(c, bc, band);
    }
    c = shade(c, 0.97 + grain * 0.05);
    c = mix(c, shade(p.b, 0.46), grout * 0.42);
    h = 0.51 - grout * 0.03 + (grain - 0.5) * 0.008;
    // The mosaic's edge, where the setts were cut to it.
    c = mix(c, shade(p.b, 0.5), smoothstep(0.5, 0.15, R0 - r) * 0.7);
  }

  // The border along the foot of the hedges: two courses of ochre setts laid straight, a dark line inside them.
  if (inner > -6.6) {
    const on = smoothstep(-6.2, -5.9, inner);
    const run = Math.abs(dx) / HX > Math.abs(dy) / HY ? dy : dx;
    const course = inner > -3.0 ? 1 : 0;
    const su = (run + 300 + course * 2.6) / 5.2;
    const sid = hash(Math.floor(su) * 11 + course * 5 + 3, course * 7 + 19 + (Math.abs(dx) / HX > Math.abs(dy) / HY ? 2 : 0));
    const seamB = Math.min(Math.min(su - Math.floor(su), 1 - (su - Math.floor(su))) * 5.2, Math.abs(inner + 3.0), Math.abs(inner));
    let bc = mix(shade(OCHRE, 0.8), mix(OCHRE, p.a, 0.35), 0.2 + sid * 0.7);
    bc = shade(bc, 0.95 + grain * 0.07);
    bc = mix(bc, shade(p.b, 0.58), smoothstep(0.6, 0.2, seamB) * 0.62);
    c = mix(c, bc, on);
    h = h * (1 - on) + (0.5 + 0.05 * smoothstep(0.15, 1.0, seamB)) * on;
    c = mix(c, shade(p.b, 0.5), smoothstep(0.5, 0.18, Math.abs(inner + 6.1)) * 0.75);
  }

  // Under the hedges themselves (the stone of their plinth), and the hedges' shadow along their foot.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.accent, 0.7), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.78), smoothstep(-2.6, 0, inner) * (1 - under) * 0.36);
  SIDE.h = h;
  return c;
}

/**
 * The marks skates have left on the Ice Rink's floor: families of rings,
 * each about a point of its own (where it is in painter units, how far
 * apart its rings lie, and a number of its own), of which every ring is
 * only drawn for a part of its way round. Big rings about points well
 * off the board are the long shallow curves of somebody going by; small
 * ones about points on it are turns and spins.
 */
const RINK_ARCS: readonly number[] = [
  -70, 46, 11, 1,
  182, 96, 13, 2,
  50, -92, 12, 3,
  34, 300, 11, 4,
  150, 232, 14, 5,
  -52, 176, 13, 6,
  230, -30, 15, 9,
  -110, 250, 16, 10,
  24, 58, 7, 7,
  84, 150, 6.5, 8,
  70, 40, 5.5, 11,
  30, 164, 6, 12,
];
/** How many rings out a family of marks is looked up for: far enough for the furthest corner of the floor. */
const RINK_RINGS = 64;
/**
 * Where each ring of each family lies in its own band, and over how
 * much of its way round it is drawn: looked up, not worked out again
 * for every texel.
 */
const RINK_RING_AT: Float32Array = (() => {
  const out = new Float32Array((RINK_ARCS.length / 4) * RINK_RINGS);
  for (let f = 0; f < RINK_ARCS.length / 4; f++) {
    const seed = RINK_ARCS[f * 4 + 3];
    for (let ring = 0; ring < RINK_RINGS; ring++) out[f * RINK_RINGS + ring] = 0.2 + 0.6 * hash(ring * 11 + seed, seed * 7 + 3);
  }
  return out;
})();
/** Where the Ice Rink's painted lines lie, in painter units from the middle of the floor. */
const RINK_LINES = { circle: 17, zone: 40, dot: 64, spot: 2.5, ring: 7.5, flake: 11.5 } as const;

/**
 * The Ice Rink's floor (coin shop, built 14 Dec 2026): the ice of a
 * rink at night, seen from above, under strings of colored lamps. The
 * owner turns down pale floors and the game has three snowy boards
 * already, so this is evening ice under a darkened hall: a deep indigo
 * navy at the player's end going to a cold ice blue at the far end (the
 * review of 14 Dec 2026 took it off a blue violet going to teal: the
 * violet end sat too near the Blue and Purple faces and the teal end
 * was the Aquarium's floor), one smooth even gradient with the lamps' color lying in it
 * along the boards (rose down one side, seafoam down the other) as a
 * gradient and never as a pool of light. Cut into it, the marks of
 * skates: fine pale arcs, long shallow ones where somebody went by and
 * tight ones where somebody turned. Under the ice, the rink's painted
 * lines, thin and muted: a seafoam circle in the middle with a pale
 * snowflake in it, a rose line across either side of the circle, a
 * thinner seafoam line across each half, and a rose spot in a seafoam
 * ring toward each end. A little shaved snow lies along the foot of
 * the boards. No lettering and no numerals.
 *
 * It is not Snowy Hollow's snow, Frozen Lights' pale lake or the
 * Aquarium's teal tile (a grid, lit from above with ripples; this is bluer and has no grid), nor the
 * Train Station's slate blue brick: it is the only floor that is a
 * gradient from one hue to another, and the only one scored with arcs.
 *
 * Outside the tray: rubber matting, the kind a rink lays where people
 * walk in skates. Dark mulberry tiles sixteen units square with a joint
 * between, studded all over, flecked with rose and seafoam and gold.
 */
function nightIce(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const ux = ((x % SIZE) + SIZE) % SIZE;
    const uy = ((y % SIZE) + SIZE) % SIZE;
    const tile = hash(Math.floor(ux / 16) * 5 + 3, Math.floor(uy / 16) * 7 + 1);
    const grain = noise(ux * 2 + 1, uy * 2 + 7, SIZE * 2);
    const cloud = fbm(ux * 0.5 + 5, uy * 0.5 + 9, SIZE / 2);
    let c = mix(p.b, p.a, 0.34 + grain * 0.22 + tile * 0.14 + cloud * 0.2);
    // The studs: one every two units, lit on the side toward the light.
    const sx = (((ux % 2) + 2) % 2) - 1;
    const sy = (((uy % 2) + 2) % 2) - 1;
    const sr = Math.hypot(sx, sy);
    const stud = smoothstep(0.72, 0.42, sr);
    c = mix(c, lift(p.a, 0.1), stud * (0.16 + 0.3 * smoothstep(-0.5, 0.5, sx * LIGHT_X + sy * LIGHT_Y)));
    let h = 0.5 + stud * 0.03 + (grain - 0.5) * 0.01;
    // The flecks in the rubber: one square in four of a grid four units across has one, rose or seafoam or gold.
    const fxi = Math.floor(ux / 4);
    const fyi = Math.floor(uy / 4);
    const pick = hash(fxi * 3 + 11, fyi * 5 + 2);
    if (pick < 0.15) {
      const fx = fxi * 4 + 1 + hash(fxi + 7, fyi + 3) * 2;
      const fy = fyi * 4 + 1 + hash(fxi + 19, fyi + 23) * 2;
      const fleck = smoothstep(0.62, 0.3, Math.hypot(ux - fx, uy - fy));
      const tint: Rgb = pick < 0.05 ? [168, 104, 132] : pick < 0.1 ? [104, 160, 152] : p.accent;
      c = mix(c, tint, fleck * 0.5);
    }
    // The joint between one tile and the next, its far lip catching the light.
    const edge = gridEdge(ux, uy, 16);
    const joint = smoothstep(0.7, 0.22, edge);
    c = mix(c, shade(p.b, 0.62), joint * 0.7);
    c = mix(c, lift(p.a, 0.1), smoothstep(0.5, 0.15, Math.abs(edge - 1.15)) * 0.16);
    h -= joint * 0.06;
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The floor's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 3);
  const r = Math.hypot(dx, dy);

  // The ice: indigo navy at the player's end, ice blue at the far end, leaning a little across, and a slow breath of
  // cloud in it kept low so that the floor is even. Indigo where the two meet, so the middle is not a mud of both.
  const cloud = noise(x * 0.011 + 3, y * 0.011 + 7, 4096);
  const along = 0.5 + (dy / HY) * 0.46 + (dx / HX) * 0.1 + (cloud - 0.5) * 0.12;
  const k = smoothstep(0.04, 0.96, along);
  let c = mix(p.a, p.b, k);
  const INDIGO: Rgb = [36, 64, 132];
  c = mix(c, INDIGO, (1 - Math.abs(k - 0.5) * 2) * 0.42);
  // The lamps' color lying in the ice: rose down the left-hand boards and seafoam down the right, each fading
  // evenly into the floor over a quarter of its width. A gradient, never a disc.
  const fromLeft = smoothstep(30, 0, dx + HX);
  const fromRight = smoothstep(30, 0, HX - dx);
  c = mix(c, [112, 60, 128], fromLeft * fromLeft * 0.24);
  c = mix(c, [40, 132, 142], fromRight * fromRight * 0.3);
  // The grain of the ice: a fine frost, and the faint bands a resurfacer leaves, lap beside lap down the rink.
  const frost = hash(Math.floor(x * 2) + 5, Math.floor(y * 2) + 11);
  const lap = 0.5 + 0.5 * Math.sin((dx / HX) * Math.PI * 5 + cloud * 1.2);
  c = shade(c, 0.975 + frost * 0.035 + lap * 0.025);
  let h = 0.5 + (frost - 0.5) * 0.006;

  // The painted lines, under the ice: thin, muted, their edges soft.
  const ROSE: Rgb = [184, 100, 136];
  const SEA: Rgb = [92, 178, 166];
  const PALE = mix(p.accent, c, 0.12);
  const L = RINK_LINES;
  // The rose line across the middle, stopping at the circle; a seafoam line across each half.
  const centre = smoothstep(1.5, 0.9, Math.abs(dy)) * smoothstep(L.circle + 0.5, L.circle + 2, r);
  c = mix(c, ROSE, centre * 0.66);
  const zone = smoothstep(1.2, 0.7, Math.abs(Math.abs(dy) - L.zone));
  c = mix(c, SEA, zone * 0.5);
  // The circle in the middle.
  const circle = smoothstep(1.35, 0.75, Math.abs(r - L.circle));
  c = mix(c, SEA, circle * 0.7);
  // A rose spot in a seafoam ring toward each end.
  const er = Math.hypot(dx, Math.abs(dy) - L.dot);
  if (er < L.ring + 2) {
    c = mix(c, SEA, smoothstep(0.95, 0.5, Math.abs(er - L.ring)) * 0.6);
    c = mix(c, ROSE, smoothstep(L.spot + 0.4, L.spot - 0.3, er) * 0.75);
  }
  // The snowflake in the circle: six arms, two pairs of barbs on each, a hexagon round the middle of it.
  if (r < L.flake + 1.5) {
    const sixth = Math.PI / 3;
    let a = Math.atan2(dx, dy);
    a -= Math.round(a / sixth) * sixth;
    const u = r * Math.cos(a);
    const v = Math.abs(r * Math.sin(a));
    let flake = smoothstep(1.0, 0.5, v) * smoothstep(L.flake + 0.5, L.flake - 0.3, u);
    for (const at of [0.46, 0.74]) {
      // A barb: a short stroke leaving the arm at sixty degrees.
      const bu = u - L.flake * at;
      const t = Math.max(0, Math.min(L.flake * (at < 0.5 ? 0.3 : 0.2), bu * 0.5 + v * 0.866));
      const d = Math.hypot(bu - t * 0.5, v - t * 0.866);
      flake = Math.max(flake, smoothstep(0.85, 0.4, d));
    }
    // The hexagon: a line a fixed way out along the fold, which bends it round the six arms.
    flake = Math.max(flake, smoothstep(0.75, 0.35, Math.abs(u - 3.4)) * smoothstep(2.4, 1.6, v));
    c = mix(c, PALE, flake * 0.8);
  }

  // The marks of the skates, cut over everything: every ring of every family for a part of its way round.
  let mark = 0;
  for (let i = 0; i < RINK_ARCS.length; i += 4) {
    const ex = x - RINK_ARCS[i];
    const ey = y - RINK_ARCS[i + 1];
    const gap = RINK_ARCS[i + 2];
    const seed = RINK_ARCS[i + 3];
    const d = Math.sqrt(ex * ex + ey * ey);
    const ring = Math.floor(d / gap);
    if (ring >= RINK_RINGS) continue;
    // No two rings of a family lie the same way apart: each is shifted in its own band by a number of its own.
    const off = Math.abs(d - (ring + RINK_RING_AT[(i >> 2) * RINK_RINGS + ring]) * gap);
    if (off > 0.95) continue;
    const span = 0.3 + hash(ring * 3 + seed, 9 + seed * 5) * (gap < 10 ? 1.9 : 0.75);
    let da = Math.atan2(ey, ex) - (hash(ring * 7 + seed * 31, seed * 13 + 5) * 6.2832 - 3.1416);
    da -= Math.round(da / 6.2832) * 6.2832;
    const half = span / 2;
    if (Math.abs(da) > half) continue;
    const width = 0.16 + hash(ring + seed * 3, 77) * 0.2;
    const cut = smoothstep(width + 0.4, width * 0.4, off) * smoothstep(half, half * 0.5, Math.abs(da)) * (0.4 + 0.6 * hash(ring * 5 + seed, 41));
    if (cut > mark) mark = cut;
  }
  c = mix(c, [176, 198, 236], mark * 0.23);
  h -= mark * 0.03;

  // Shaved snow along the foot of the boards, thin and broken.
  if (inner > -3.2) {
    const drift = smoothstep(-3.2, -0.4, inner) * (0.35 + 0.65 * noise(x * 0.5 + 2, y * 0.5 + 5, 4096));
    c = mix(c, [150, 172, 212], drift * 0.42);
    h += drift * 0.03;
  }

  // Under the boards themselves, and the boards' shadow along their foot.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.b, 0.5), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.8), smoothstep(-2.4, 0, inner) * (1 - under) * 0.3);
  SIDE.h = h;
  return c;
}

/**
 * The Swimming Pool's floor (coin shop, built 14 Dec 2026): the tiled
 * bottom of a pool basin, seen from above. Small square mosaic tiles,
 * forty across the board, every one its own shade between a deep
 * cobalt and navy, a dark joint between them. Round the edge a band of
 * paler blue with a wave running along it, laid in the same small
 * tiles so that the wave goes in steps as a mosaic's does, and a thin
 * pale line inside it. In the middle a round medallion: a sun with
 * twelve rays, ochre and a dull coral by turns.
 *
 * Every shape is decided at the middle of a tile, so a tile is one
 * color all over: that is what makes it a mosaic and not a print.
 * Dark, rich and even: the field keeps within a few steps of one
 * blue, a long way darker than the Blue face and than the dice's
 * ivory; the sun is muted, far duller than the Yellow face.
 *
 * Outside the tray: the pool deck. Square pavers of warm sandstone
 * with their corners cut off and a small diamond of terracotta let in
 * where four of them meet. Repeats every 128 units without a seam.
 */
function poolMosaic(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // Half a paver along, so that the picture's own edge runs through the middle of a paver and not down a joint.
    x += 8;
    y += 8;
    const CELL = 16;
    const gx = Math.floor(x / CELL);
    const gy = Math.floor(y / CELL);
    const fx = x - gx * CELL;
    const fy = y - gy * CELL;
    const ex = Math.min(fx, CELL - fx);
    const ey = Math.min(fy, CELL - fy);
    const corner = ex + ey;
    const DOT = 2.5;
    const grain = noise(x, y, SIZE) * 0.6 + noise(x * 0.5 + 9, y * 0.5 + 4, SIZE / 2) * 0.4;
    const speck = hash(Math.floor(x * 2) + 5, Math.floor(y * 2) + 11);
    let c: Rgb;
    let joint: number;
    let h: number;
    if (corner < DOT) {
      // The terracotta diamond where four pavers meet.
      const kx = ((Math.round(x / CELL) % 8) + 8) % 8;
      const ky = ((Math.round(y / CELL) % 8) + 8) % 8;
      c = mix(p.accent, shade(p.accent, 0.8), hash(kx + 41, ky + 5) * 0.6);
      joint = (DOT - corner) * 0.7071;
      h = 0.5;
    } else {
      const tone = hash((((gx % 8) + 8) % 8) + 3, (((gy % 8) + 8) % 8) + 17);
      c = mix(p.a, p.b, 0.1 + tone * 0.62 + (grain - 0.5) * 0.3);
      joint = Math.min(ex, ey, (corner - DOT) * 0.7071);
      // A paver's eased edge: lit on the side toward the sun, shaded on the other.
      const lit = Math.max(smoothstep(1.5, 0.5, CELL - fx) * (fx > CELL / 2 ? 1 : 0), smoothstep(1.5, 0.5, fy) * (fy < CELL / 2 ? 1 : 0));
      const dim = Math.max(smoothstep(1.5, 0.5, fx) * (fx < CELL / 2 ? 1 : 0), smoothstep(1.5, 0.5, CELL - fy) * (fy > CELL / 2 ? 1 : 0));
      c = mix(c, lift(c, 0.4), lit * 0.14);
      c = mix(c, shade(c, 0.72), dim * 0.14);
      h = 0.52;
    }
    c = shade(c, 0.975 + speck * 0.05);
    const gap = smoothstep(0.55, 0.2, joint);
    c = mix(c, shade(p.b, 0.62), gap * 0.85);
    SIDE.h = h - gap * 0.06 + (grain - 0.5) * 0.02;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  const inner = roundRect(dx, dy, HX, HY, 1);
  // The tile this texel is on, and that tile's own middle: every shape is decided there.
  const T = (HX * 2) / 40;
  const tx = (dx + HX) / T;
  const ty = (dy + HY) / T;
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  const fx = tx - ix;
  const fy = ty - iy;
  const qx = (ix + 0.5) * T - HX;
  const qy = (iy + 0.5) * T - HY;
  const tone = hash(ix + 7, iy + 31);
  const rare = hash(ix + 91, iy + 13);

  const WAVE: Rgb = [38, 100, 168];
  const PALE: Rgb = [90, 156, 196];
  const OCHRE: Rgb = [190, 150, 66];
  const CORAL: Rgb = [196, 108, 88];
  const NAVY = shade(p.b, 0.78);

  // How many rows of tiles in from the wall this tile is, and how far along the wall.
  const sideways = Math.abs(qx) - HX > Math.abs(qy) - HY;
  const row = Math.floor(-Math.max(Math.abs(qx) - HX, Math.abs(qy) - HY) / T);
  const along = (sideways ? qy : qx) / T;

  let c: Rgb = mix(p.a, p.b, 0.3 + tone * 0.32);
  // Here and there a tile of a brighter blue, as a mosaic has.
  if (rare > 0.93) c = mix(c, WAVE, 0.34);
  if (row === 0) {
    c = mix(NAVY, p.b, tone * 0.5);
  } else if (row <= 5) {
    // The band of waves: a paler blue, the wave itself paler still, stepping from tile to tile.
    c = mix(WAVE, shade(WAVE, 0.84), tone * 0.6);
    const crest = 3 + 1.45 * Math.sin((along / 8) * Math.PI * 2);
    if (Math.abs(row - crest) < 0.8) c = mix(PALE, lift(PALE, 0.16), tone * 0.5);
  } else if (row === 6) {
    c = mix(NAVY, p.b, tone * 0.5);
  } else if (row === 7) {
    c = mix(PALE, WAVE, 0.35 + tone * 0.3);
  }

  // The medallion in the middle: a sun.
  const r = Math.hypot(qx, qy) / T;
  if (r < 14.2) {
    if (r > 13.2) {
      c = mix(NAVY, p.b, tone * 0.5);
    } else if (r > 12.1) {
      c = mix(PALE, WAVE, 0.3 + tone * 0.3);
    } else {
      c = mix(mix(p.a, WAVE, 0.3), p.a, tone * 0.7);
      if (r < 4.6) {
        c = mix(OCHRE, lift(OCHRE, 0.22), tone * 0.7);
      } else if (r > 5.4 && r < 11.2) {
        const ang = Math.atan2(qy, qx);
        const sector = Math.round(ang / (Math.PI / 6));
        const off = Math.abs(ang - sector * (Math.PI / 6)) * r;
        if (off < 1.35 * (1 - (r - 5.4) / 6.2) + 0.2) {
          const hue = (((sector % 2) + 2) % 2) === 0 ? OCHRE : CORAL;
          c = mix(hue, shade(hue, 0.84), tone * 0.7);
        }
      }
    }
  }

  // The tile's eased edge, lit on the side toward the sun, and the joint round it.
  const e = Math.min(fx, 1 - fx, fy, 1 - fy) * T;
  const lit = Math.max(smoothstep(0.24, 0.1, 1 - fx), smoothstep(0.24, 0.1, fy));
  const dim = Math.max(smoothstep(0.24, 0.1, fx), smoothstep(0.24, 0.1, 1 - fy));
  c = mix(c, lift(c, 0.5), lit * 0.13);
  c = mix(c, shade(c, 0.6), dim * 0.14);
  const gap = smoothstep(0.42, 0.14, e);
  c = mix(c, shade(p.b, 0.5), gap * 0.88);
  let h = 0.5 + 0.05 * (1 - gap) + (tone - 0.5) * 0.012;

  // The walls' shadow along their foot, and the dark they stand on.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(c, 0.8), smoothstep(-2.4, 0, inner) * (1 - under) * 0.3);
  c = mix(c, shade(p.b, 0.5), under);
  h = h * (1 - under) + 0.5 * under;
  SIDE.h = h;
  return c;
}

/*
  The plan chalked on the Construction Site's slab, in the painter's own
  units about the middle of the board (x across, y toward the far end).
  Written once, here, so the painter only measures against it.

  PLAN_WALLS are the walls of the house, each drawn as two fine lines a
  wall's thickness apart: [x0, y0, x1, y1]. PLAN_LINES are single lines:
  the leaf of each door, the sills of the windows, the treads of the
  stair, and the dimension lines with the short slash at each end of
  them (never a figure). PLAN_ARCS are the swings of the doors:
  [cx, cy, r, from, to] in radians.
*/
const PLAN_WALLS: readonly (readonly number[])[] = [
  // The outside of the house, with the front door's opening in the near wall.
  [-34, -74, -7, -74], [7, -74, 34, -74], [34, -74, 34, 74], [34, 74, -34, 74], [-34, 74, -34, -74],
  // The near rooms: one wall across, a door in it, and a wall between the two of them.
  [-34, -32, 8, -32], [20, -32, 34, -32], [10, -74, 10, -60], [10, -48, 10, -32],
  // The far rooms the same.
  [-34, 36, -22, 36], [-10, 36, 34, 36], [-6, 36, -6, 50], [-6, 62, -6, 74],
];
const PLAN_LINES: readonly (readonly number[])[] = [
  // Door leaves, standing open.
  [-7, -74, -7, -60], [20, -32, 20, -20], [10, -48, 22, -48], [-22, 36, -22, 48], [-6, 50, 6, 50],
  // Window sills: a third line down the middle of the wall.
  [34, -60, 34, -44], [34, 4, 34, 22], [-34, -8, -34, 10], [-34, 48, -34, 62], [12, 74, 26, 74], [-26, -74, -16, -74],
  // The stair in the far left room: six treads and the line of the string.
  [-33, 44, -24, 44], [-33, 48, -24, 48], [-33, 52, -24, 52], [-33, 56, -24, 56], [-33, 60, -24, 60], [-33, 64, -24, 64], [-24, 42, -24, 66],
  // Dimension lines: down the left (the two end rooms; the middle is left clear), across the far end and across the near end, a slash at each end of each run.
  [-40.5, -74, -40.5, -32], [-40.5, 36, -40.5, 74],
  [-42.2, -75.7, -38.8, -72.3], [-42.2, -33.7, -38.8, -30.3], [-42.2, 34.3, -38.8, 37.7], [-42.2, 72.3, -38.8, 75.7],
  [-34, 83, 34, 83], [-35.7, 81.3, -32.3, 84.7], [-7.7, 81.3, -4.3, 84.7], [32.3, 81.3, 35.7, 84.7],
  [-34, -83, 22, -83], [-35.7, -84.7, -32.3, -81.3], [8.3, -84.7, 11.7, -81.3], [20.3, -84.7, 23.7, -81.3],
  // The short lines that carry each dimension out from the wall.
  [-37, -74, -43, -74], [-37, 74, -43, 74], [-37, -32, -43, -32], [-37, 36, -43, 36],
  [-34, 77, -34, 86], [34, 77, 34, 86], [-6, 77, -6, 86], [-34, -77, -34, -86], [10, -77, 10, -86], [22, -80, 22, -86],
];
const PLAN_ARCS: readonly (readonly number[])[] = [
  [-7, -74, 14, 0, Math.PI / 2],
  [20, -32, 12, Math.PI / 2, Math.PI],
  [10, -48, 12, -Math.PI / 2, 0],
  [-22, 36, 12, 0, Math.PI / 2],
  [-6, 50, 12, 0, Math.PI / 2],
];
/** Where the steel mesh still shows through: [middle x, middle y, half width, half height]. */
const PLAN_MESH: readonly (readonly number[])[] = [
  [-40, 85.5, 6.5, 7],
  [40, -85.5, 6.5, 7],
  [41, 2, 5.5, 13],
];

/*
  Two tables worked out once from the lists above, so that painting a
  texel looks only at what is near it. PLAN_NEAR says, for each square
  of a coarse grid over the board, which walls, lines and arcs pass
  within a line's width of it (walls first, then lines, then arcs, each
  as its place in its own list). TROWEL is where the finisher knelt for
  each sweep of the trowel: x, y and where its ridges begin.
*/
const PLAN_CELL = 8;
const PLAN_COLS = 12;
const PLAN_ROWS = 24;
const PLAN_NEAR: readonly (readonly number[])[] = (() => {
  const cells: number[][] = [];
  for (let j = 0; j < PLAN_ROWS; j++) {
    for (let i = 0; i < PLAN_COLS; i++) {
      const x0 = i * PLAN_CELL - 48;
      const y0 = j * PLAN_CELL - 96;
      const list: number[] = [];
      const touches = (lox: number, loy: number, hix: number, hiy: number) => lox <= x0 + PLAN_CELL && hix >= x0 && loy <= y0 + PLAN_CELL && hiy >= y0;
      PLAN_WALLS.forEach((w, k) => {
        if (touches(Math.min(w[0], w[2]) - 2.6, Math.min(w[1], w[3]) - 2.6, Math.max(w[0], w[2]) + 2.6, Math.max(w[1], w[3]) + 2.6)) list.push(k);
      });
      PLAN_LINES.forEach((w, k) => {
        if (touches(Math.min(w[0], w[2]) - 1.4, Math.min(w[1], w[3]) - 1.4, Math.max(w[0], w[2]) + 1.4, Math.max(w[1], w[3]) + 1.4)) list.push(100 + k);
      });
      PLAN_ARCS.forEach((a, k) => {
        if (touches(a[0] - a[2] - 1.8, a[1] - a[2] - 1.8, a[0] + a[2] + 1.8, a[1] + a[2] + 1.8)) list.push(200 + k);
      });
      cells.push(list);
    }
  }
  return cells;
})();
const TROWEL_CELL = 27;
const TROWEL_COLS = 7;
const TROWEL_ROWS = 11;
const TROWEL: Float32Array = (() => {
  const t = new Float32Array(TROWEL_COLS * TROWEL_ROWS * 3);
  for (let j = 0; j < TROWEL_ROWS; j++) {
    for (let i = 0; i < TROWEL_COLS; i++) {
      const k = (j * TROWEL_COLS + i) * 3;
      t[k] = (i - 1 + 0.5 + (hash(i + 3, j + 71) - 0.5) * 0.8) * TROWEL_CELL - 56;
      t[k + 1] = (j - 1 + 0.5 + (hash(i + 41, j + 5) - 0.5) * 0.8) * TROWEL_CELL - 102;
      t[k + 2] = hash(i, j) * 6.28;
    }
  }
  return t;
})();

/** How far (x, y) is from the line from (x0, y0) to (x1, y1). */
function toSegment(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const k = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - x0 - vx * k, y - y0 - vy * k);
}

/**
 * The Construction Site's floor (coin shop, built 14 Dec 2026): a
 * foundation slab, poured that morning. Deep graphite green concrete,
 * the sweeps of a steel trowel just showing in it as a faint sheen and
 * a fine speckle of aggregate through it. Chalked on it in fine blue
 * line is the plan of the house that will stand here: the walls as two
 * lines a wall apart, a door standing open in each with the quarter
 * round of its swing, window sills, a stair, and dimension lines with a
 * slash at each end of every run and nothing written on them. In three
 * places along the edges the pour has not been finished and the steel
 * mesh shows, rust brown over the blinding. At the middle is the
 * surveyor's mark, painted in ochre: a ring, a compass rose of eight
 * points with the north point the longest, and the datum nail in the
 * middle of it. The ochre is duller and browner than the Yellow face.
 * No lettering and no numerals.
 *
 * It is not the Speedway's tarmac (blue black, painted with a racing
 * line and grid boxes) or the Arcade's carpet (charcoal, drawn all over
 * in three neon colors): it is the only green slab, and the only floor
 * that is a drawing of a house.
 *
 * Outside the tray: compacted earth, the print of a tire's tread
 * pressed into it here and there on an even grid, and small stones.
 */
function siteSlab(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    // A grid 32 units square: four each way across the tile that repeats.
    const CELL = 32;
    const N = SIZE / CELL;
    const tx = Math.floor(x / CELL);
    const ty = Math.floor(y / CELL);
    const wx = ((tx % N) + N) % N;
    const wy = ((ty % N) + N) % N;
    const fx = x - tx * CELL - CELL / 2;
    const fy = y - ty * CELL - CELL / 2;
    const clod = fbm(x * 1.6 + 7, y * 1.6 + 3, SIZE * 1.6);
    const grit = noise(x * 2.4 + 1, y * 2.4 + 9, SIZE * 2.4);
    let c = mix(p.a, p.b, 0.22 + clod * 0.5 + grit * 0.14);
    let h = 0.5 + (clod - 0.5) * 0.05 + (grit - 0.5) * 0.02;
    if ((wx + wy) % 2 === 0) {
      // A length of tread: bars leaning in from each side to the middle, the way a tire prints them.
      const along = wy % 2 === 0;
      const u = along ? fx : fy;
      const v = along ? fy : fx;
      const inPrint = smoothstep(4.6, 3.6, Math.abs(u)) * smoothstep(11.5, 9.5, Math.abs(v));
      const bar = v + Math.abs(u) * 0.8;
      const k = bar / 3.2 - Math.floor(bar / 3.2);
      const groove = smoothstep(0.08, 0.2, k) * smoothstep(0.6, 0.48, k) * smoothstep(0.35, 0.8, Math.abs(u));
      c = mix(c, shade(p.b, 0.74), inPrint * groove * 0.5);
      h -= inPrint * groove * 0.03;
    } else {
      // Three small stones, each lit on the side the light comes from.
      const k = hash(wx * 7 + 3, wy * 5 + 11);
      for (let i = 0; i < 3; i++) {
        const sx = (hash(wx + i * 13, wy * 3 + 1) - 0.5) * 18;
        const sy = (hash(wx * 5 + 2, wy + i * 17) - 0.5) * 18;
        const r = 1.1 + ((k * 7 + i * 0.37) % 1) * 0.9;
        const d = Math.hypot(fx - sx, fy - sy);
        const on = smoothstep(r, r - 0.5, d);
        const lit = 0.5 + 0.5 * (((fx - sx) * LIGHT_X + (fy - sy) * LIGHT_Y) / (d + 1e-6));
        c = mix(c, shade(p.accent, 0.84 + lit * 0.26), on * 0.85);
        c = mix(c, shade(p.b, 0.7), smoothstep(r + 1.0, r, Math.hypot(fx - sx + 0.6, fy - sy - 0.6)) * (1 - on) * 0.35);
        h += on * 0.04;
      }
    }
    SIDE.h = h;
    return c;
  }

  const dx = x - TRAY_W / 2;
  const dy = y - TRAY_H / 2;
  const HX = TRAY_W / 2 - RIM;
  const HY = TRAY_H / 2 - RIM;
  // The slab's edge: the playable board. Negative inside.
  const inner = roundRect(dx, dy, HX, HY, 1.5);

  // The concrete: close tones, darker and lighter in slow clouds, a fine speckle of aggregate.
  const cloud = fbm(x * 0.9 + 3, y * 0.9 + 17, 4096);
  const grain = noise(x * 2.6 + 11, y * 2.6 + 5, 4096);
  const speck = hash(Math.floor(x * 2) + 3, Math.floor(y * 2) + 29);
  // The trowel: every sweep an arc about wherever the finisher knelt, a fan of fine ridges.
  const ti = Math.max(1, Math.min(TROWEL_COLS - 2, Math.floor((dx + 56) / TROWEL_CELL) + 1));
  const tj = Math.max(1, Math.min(TROWEL_ROWS - 2, Math.floor((dy + 102) / TROWEL_CELL) + 1));
  let near = 1e9;
  let ring = 0;
  for (let j = tj - 1; j <= tj + 1; j++) {
    for (let i = ti - 1; i <= ti + 1; i++) {
      const k = (j * TROWEL_COLS + i) * 3;
      const ex = dx - TROWEL[k];
      const ey = dy - TROWEL[k + 1];
      const d = ex * ex + ey * ey;
      if (d < near) {
        near = d;
        ring = TROWEL[k + 2];
      }
    }
  }
  ring += Math.sqrt(near) * 0.62;
  const sweep = 0.5 + 0.5 * Math.sin(ring);
  let c = mix(p.a, p.b, 0.2 + cloud * 0.42 + grain * 0.12 + sweep * 0.1);
  c = mix(c, lift(p.a, 0.2), smoothstep(0.93, 1, speck) * 0.3);
  c = mix(c, shade(p.b, 0.8), smoothstep(0.07, 0, speck) * 0.3);
  let h = 0.5 + (sweep - 0.5) * 0.014 + (grain - 0.5) * 0.012;

  // Where the mesh shows: the blinding under it, the bars both ways, the board that stops the pour.
  let mesh = 0;
  for (const m of PLAN_MESH) {
    const e = Math.max(Math.abs(dx - m[0]) - m[2], Math.abs(dy - m[1]) - m[3]);
    if (e > 1.6) continue;
    const inside = smoothstep(0.25, -0.25, e);
    const BAR = 3.4;
    const bx = Math.abs(((dx - m[0]) / BAR) - Math.round((dx - m[0]) / BAR)) * BAR;
    const by = Math.abs(((dy - m[1]) / BAR) - Math.round((dy - m[1]) / BAR)) * BAR;
    const bar = Math.max(smoothstep(0.36, 0.14, bx), smoothstep(0.36, 0.14, by));
    // The blinding is a dark gray grit and the bars a thin rust over it, so that the patch is steel mesh in a hole in the
    // pour. (It was a warm brown under broad bars, and at phone size a square of that is a terracotta tile.)
    const blinding = shade([88, 84, 76], 0.72 + grain * 0.22 + speck * 0.1);
    let patch = mix(blinding, shade(blinding, 0.62), smoothstep(1.2, 0.4, Math.min(bx + 0.5, by + 0.5)) * 0.6);
    patch = mix(patch, shade([150, 86, 54], 0.85 + grain * 0.25), bar);
    c = mix(c, patch, inside);
    // The stop board: a line of timber round the patch, and its shadow inside.
    const board = smoothstep(0.75, 0.35, Math.abs(e - 0.6));
    c = mix(c, shade([150, 116, 74], 0.84 + grain * 0.18), board * 0.9);
    c = mix(c, shade(c, 0.7), smoothstep(-1.8, -0.2, e) * inside * 0.3);
    h = h * (1 - inside) + (0.44 + bar * 0.05) * inside + board * 0.03;
    mesh = Math.max(mesh, smoothstep(2.2, 0.8, e));
  }

  // The plan, in chalk.
  if (inner < -1.5 && mesh < 1) {
    let dLine = 1e9;
    const ci = Math.max(0, Math.min(PLAN_COLS - 1, Math.floor((dx + 48) / PLAN_CELL)));
    const cj = Math.max(0, Math.min(PLAN_ROWS - 1, Math.floor((dy + 96) / PLAN_CELL)));
    for (const k of PLAN_NEAR[cj * PLAN_COLS + ci]) {
      if (k < 100) {
        // A wall: two lines, a wall apart.
        const w = PLAN_WALLS[k];
        dLine = Math.min(dLine, Math.abs(toSegment(dx, dy, w[0], w[1], w[2], w[3]) - 1.25));
      } else if (k < 200) {
        const w = PLAN_LINES[k - 100];
        dLine = Math.min(dLine, toSegment(dx, dy, w[0], w[1], w[2], w[3]));
      } else {
        const a = PLAN_ARCS[k - 200];
        const ux = dx - a[0];
        const uy = dy - a[1];
        const r = Math.hypot(ux, uy);
        if (Math.abs(r - a[2]) > 1.5) continue;
        const ang = Math.atan2(uy, ux);
        if (ang < a[3] - 0.02 || ang > a[4] + 0.02) continue;
        // A swing is drawn lighter than a wall: a dashed quarter round.
        const dash = Math.sin(ang * a[2] * 0.9) > -0.35 ? 0 : 0.5;
        dLine = Math.min(dLine, Math.abs(r - a[2]) + dash);
      }
    }
    if (dLine < 1.2) {
      // Chalk: a soft line, broken a little by the grain of the slab it was drawn on.
      const chalk = smoothstep(0.78, 0.22, dLine) * (0.62 + 0.38 * smoothstep(0.2, 0.7, grain + speck * 0.3)) * (1 - mesh);
      c = mix(c, [138, 180, 208], chalk * 0.46);
    }
  }

  // The surveyor's mark, painted on the slab in ochre.
  const r = Math.hypot(dx, dy);
  const R = 19.5;
  if (r < R + 5) {
    const OCHRE: Rgb = [176, 128, 50];
    const DEEP: Rgb = [124, 88, 40];
    const paint = 0.86 + grain * 0.2;
    // The ring, a finer one inside it, and the cross hairs that run out past the ring.
    let on = Math.max(smoothstep(1.05, 0.55, Math.abs(r - R)), smoothstep(0.5, 0.2, Math.abs(r - (R - 3.2))) * 0.8);
    const hair = Math.min(Math.abs(dx), Math.abs(dy));
    on = Math.max(on, smoothstep(0.45, 0.15, hair) * smoothstep(R + 4.6, R + 3.8, r) * smoothstep(R + 0.6, R + 1.2, r));
    let mark = shade(OCHRE, paint);
    // The rose: four long points and four short ones between. Each is a kite, one half of it deeper than the other.
    const ang = Math.atan2(dy, dx);
    for (let k = 0; k < 2; k++) {
      // Along each point's own axis `u`, across it `v`.
      const turn = k === 0 ? 0 : Math.PI / 4;
      const a = ((((ang - turn) % (Math.PI / 2)) + Math.PI * 2.5 + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4;
      const u = r * Math.cos(a);
      const v = r * Math.sin(a);
      // North, toward the far end, is the long one.
      const north = k === 0 && dy > Math.abs(dx);
      const long = k === 0 ? (north ? R - 1.2 : R - 5.2) : R - 9.5;
      const wide = k === 0 ? 3.1 : 2.1;
      const edge = Math.abs(v) - wide * (1 - u / long);
      if (u > 0 && u < long) {
        const inPoint = smoothstep(0.3, -0.3, edge);
        if (inPoint > on * 0.999) mark = shade(v > 0 ? OCHRE : DEEP, paint * (north ? 1.04 : 1));
        on = Math.max(on, inPoint);
      }
    }
    c = mix(c, mark, on * 0.9);
    // The datum nail: a steel round with a cross cut in it, standing a hair proud.
    const nail = smoothstep(1.9, 1.5, r);
    const lit = 0.5 + 0.5 * ((dx * LIGHT_X + dy * LIGHT_Y) / (r + 1e-6));
    c = mix(c, [150 + lit * 40, 156 + lit * 40, 160 + lit * 40], nail);
    c = mix(c, [52, 56, 60], nail * smoothstep(0.35, 0.15, hair));
    c = mix(c, shade(c, 0.6), smoothstep(2.9, 2.0, r) * (1 - nail) * 0.5);
    h += nail * 0.05;
  }

  // Under the walls themselves, and the walls' shadow along their foot.
  const under = smoothstep(0.3, 0.9, inner);
  c = mix(c, shade(p.b, 0.55), under);
  h = h * (1 - under) + 0.5 * under;
  c = mix(c, shade(c, 0.8), smoothstep(-2.6, 0, inner) * (1 - under) * 0.34);
  SIDE.h = h;
  return c;
}

/**
 * The Sunken Galleon's floor (Reef & Deep, built 24 Dec 2026): the main
 * deck of a wreck, six planks across and running the length of the tray,
 * each a different weathered tone with butt joints staggered from plank
 * to plank, nail heads at the joints, green algae growing in patches,
 * pale barnacle crusts, and a soft net of caustic light from the water
 * above. Outside the tray: rippled sand with the odd shell.
 */
function wreckDeck(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const drift = fbm(x * 0.5, y * 0.5, SIZE);
    // Ripples: whole numbers of waves across the 128 units, so the ground tiles.
    const rip = Math.sin(((8 * x + 3 * y) / SIZE + drift * 2.2) * Math.PI * 2);
    let c = mix(p.b, p.a, smoothstep(0.3, 0.75, drift));
    c = mix(c, lift(p.a, 0.2), smoothstep(0.4, 1, rip) * 0.4);
    c = mix(c, shade(p.b, 0.82), smoothstep(-0.4, -1, rip) * 0.4);
    SIDE.h = 0.5 + rip * 0.05;
    const cell = 16;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 5, row + 9);
    if (h > 0.82) {
      const cx = col * cell + cell / 2 + (hash(col + 2, row) - 0.5) * 6;
      const cy = row * cell + cell / 2 + (hash(col, row + 5) - 0.5) * 6;
      const on = smoothstep(1.8, 0.9, Math.hypot(x - cx, (y - cy) * 1.3));
      c = mix(c, p.accent, on * 0.8);
    }
    return c;
  }
  const px = x - RIM;
  const planks = 6;
  const pw = (TRAY_W - 2 * RIM) / planks;
  const idx = Math.min(planks - 1, Math.max(0, Math.floor(px / pw)));
  const across = px / pw - idx;
  const seam = Math.min(across, 1 - across) * pw;
  const len = 46;
  const off = hash(idx * 3 + 1, 7) * len;
  const jy = (((y + off) % len) + len) % len;
  const joint = Math.min(jy, len - jy);
  const tone = hash(idx * 5 + 3, Math.floor((y + off) / len) + 11);
  let c: Rgb = mix(p.b, p.a, 0.2 + tone * 0.7);
  const grain = noise(px * 1.4, y * 0.1, SIZE);
  c = mix(c, shade(p.b, 0.8), smoothstep(0.45, 0.8, grain) * 0.4);
  const gap = Math.min(smoothstep(0.9, 0.3, seam), 1) ;
  const jgap = smoothstep(0.8, 0.2, joint) * smoothstep(pw * 0.5, pw * 0.3, Math.abs(across - 0.5) * pw);
  c = mix(c, shade(p.b, 0.5), Math.max(gap, jgap));
  // Nail heads either side of every joint.
  for (const nx of [0.28, 0.72]) {
    const nd = Math.hypot((across - nx) * pw, joint - 2.2);
    c = mix(c, [58, 52, 48], smoothstep(0.9, 0.4, nd) * 0.85);
  }
  // Algae, in patches.
  const alg = fbm(x * 0.33 + 9, y * 0.33 + 4, SIZE);
  c = mix(c, [74, 128, 96], smoothstep(0.5, 0.76, alg) * 0.55);
  // Barnacle crust: a few pale specks, in clumps.
  const bk = hash(Math.floor(x * 1.1), Math.floor(y * 1.1));
  if (bk > 0.988 && smoothstep(0.35, 0.7, noise(x * 0.2, y * 0.2, SIZE)) > 0.3) c = mix(c, [214, 218, 200], 0.9);
  // Caustics: bright threads where two slow waves cross.
  const w = Math.sin(x * 0.31 + 2.0 * Math.sin(y * 0.17)) * Math.sin(y * 0.27 + 2.2 * Math.sin(x * 0.13));
  c = mix(c, [186, 232, 224], smoothstep(0.82, 1, Math.abs(w)) * 0.2);
  // Damper and greener under the walls.
  const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, [58, 104, 84], smoothstep(8, 0, edge) * 0.35);
  SIDE.h = 0.5 - Math.max(gap, jgap) * 0.07 + (grain - 0.5) * 0.02;
  return c;
}

/**
 * The Kelp Forest's floor (Reef & Deep, built 24 Dec 2026): a clearing
 * of rippled sand among the kelp, small pebbles scattered over it with a
 * starfish or two, long soft bands of green-gold light slanting across
 * it from the water above, and a stain of weed under the rocks. Outside
 * the tray: green-blue sea floor with the soft shadow of kelp on it.
 */
function kelpBed(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const drift = fbm(x * 0.45, y * 0.45, SIZE);
    const blot = fbm(x * 0.8 + 12, y * 0.8 + 3, SIZE);
    let c = mix(p.b, p.a, smoothstep(0.3, 0.75, drift));
    c = mix(c, shade(p.b, 0.7), smoothstep(0.55, 0.8, blot) * 0.55);
    c = mix(c, lift(p.accent, 0.1), smoothstep(0.78, 0.95, drift) * 0.35);
    SIDE.h = 0.5 + (drift - 0.5) * 0.2;
    return c;
  }
  const drift = fbm(x * 0.5, y * 0.5, SIZE);
  // Ripples running across the tray, bent by the noise.
  const rip = Math.sin((x * 0.42 + drift * 4.5 + y * 0.12) * 1.0);
  let c: Rgb = mix(p.b, p.a, 0.55 + drift * 0.45);
  c = mix(c, lift(p.a, 0.18), smoothstep(0.35, 1, rip) * 0.5);
  c = mix(c, shade(p.b, 0.85), smoothstep(-0.35, -1, rip) * 0.45);
  // Pebbles: a round, lit on the key's side, on a loose grid.
  const cell = 9;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const hv = hash(col + 11, row + 3);
  if (hv > 0.55) {
    const cx = col * cell + cell / 2 + (hash(col, row + 7) - 0.5) * 4;
    const cy = row * cell + cell / 2 + (hash(col + 5, row) - 0.5) * 4;
    const r = 1.2 + hv * 1.6;
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy * 1.2);
    const lit = 0.5 + 0.5 * (-dx * LX - dy * LY) / Math.max(1e-3, r);
    const stone = mix(shade(p.b, 0.7), lift(p.a, 0.15), Math.max(0, Math.min(1, lit)));
    c = mix(c, stone, smoothstep(r, r - 0.5, d) * 0.9);
    SIDE.h = Math.max(SIDE.h, 0.5 + smoothstep(r, 0, d) * 0.08);
  }
  // A few starfish: five soft points.
  const sk = hash(Math.floor(x / 40) + 3, Math.floor(y / 40) + 8);
  if (sk > 0.55) {
    const sx = Math.floor(x / 40) * 40 + 20 + (sk - 0.5) * 20;
    const sy = Math.floor(y / 40) * 40 + 20 + (hash(Math.floor(x / 40), Math.floor(y / 40) + 3) - 0.5) * 20;
    const ang = Math.atan2(y - sy, x - sx) + sk * 6;
    const arm = 1.6 + 2.6 * Math.pow(Math.abs(Math.cos(ang * 2.5)), 2.5);
    c = mix(c, [226, 128, 76], smoothstep(arm, arm - 0.6, Math.hypot(x - sx, y - sy)) * 0.8);
  }
  // Slanting bands of light.
  const band = Math.sin((x * 0.5 - y * 0.18) * 0.7 + drift * 2);
  c = mix(c, [236, 240, 188], smoothstep(0.55, 1, band) * 0.18);
  // Weed stain under the walls.
  const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, [74, 120, 70], smoothstep(7, 0, edge) * 0.4);
  SIDE.h = Math.max(SIDE.h * 0 + 0.5 + rip * 0.03, SIDE.h);
  return c;
}

/**
 * The Clock Tower's floor (Tick & Doodle, built 24 Dec 2026): long oak
 * boards laid the length of the tray with dark seams, a brass rivet at
 * each end of every board, a worn shine along the middle, and a slow
 * warm light across it. Outside the tray: slabs of dark stone in a grid
 * that tiles across the 128 units, with a cog worn into some of them.
 */
function clockFloor(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const cell = 32;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const hv = hash(col + 3, row + 7);
    const grain = fbm(x * 0.5, y * 0.5, SIZE);
    let c = mix(shade(p.b, 0.75), p.b, 0.3 + hv * 0.5);
    c = mix(c, lift(p.b, 0.12), smoothstep(0.5, 0.8, grain) * 0.4);
    const ex = Math.min(x - col * cell, (col + 1) * cell - x);
    const ey = Math.min(y - row * cell, (row + 1) * cell - y);
    const seam = smoothstep(1.4, 0.4, Math.min(ex, ey));
    c = mix(c, shade(p.b, 0.4), seam * 0.8);
    // A cog worn into a few slabs.
    if (hv > 0.7) {
      const cx = col * cell + cell / 2;
      const cy = row * cell + cell / 2;
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const rim = 9 + 1.6 * smoothstep(-0.2, 0.2, Math.cos(ang * 8));
      c = mix(c, lift(p.accent, 0.0), smoothstep(rim, rim - 0.8, r) * smoothstep(5.5, 6.3, r) * 0.45);
    }
    SIDE.h = 0.5 - seam * 0.08;
    return c;
  }
  const px = x - RIM;
  const planks = 5;
  const pw = (TRAY_W - 2 * RIM) / planks;
  const idx = Math.min(planks - 1, Math.max(0, Math.floor(px / pw)));
  const across = px / pw - idx;
  const seam = Math.min(across, 1 - across) * pw;
  const len = 64;
  const off = hash(idx * 3 + 1, 5) * len;
  const jy = (((y + off) % len) + len) % len;
  const joint = Math.min(jy, len - jy);
  const tone = hash(idx * 5 + 3, Math.floor((y + off) / len) + 11);
  let c: Rgb = mix(p.b, p.a, 0.25 + tone * 0.65);
  const grain = noise(px * 0.8, y * 0.07, SIZE);
  c = mix(c, shade(p.b, 0.75), smoothstep(0.45, 0.8, grain) * 0.45);
  // A worn shine down the middle of every board.
  c = mix(c, lift(p.a, 0.18), smoothstep(0.45, 0.0, Math.abs(across - 0.5)) * 0.25);
  const gap = smoothstep(1.0, 0.3, seam);
  const jgap = smoothstep(0.9, 0.2, joint) * smoothstep(pw * 0.5, pw * 0.3, Math.abs(across - 0.5) * pw);
  c = mix(c, shade(p.b, 0.4), Math.max(gap, jgap));
  // Brass rivets at both sides of every joint.
  for (const nx of [0.25, 0.75]) {
    const nd = Math.hypot((across - nx) * pw, joint - 2.4);
    c = mix(c, [214, 178, 96], smoothstep(1.1, 0.5, nd) * 0.9);
  }
  // Warm light sliding across, and a darker edge under the walls.
  const lamp = Math.sin((x * 0.5 + y * 0.12) * 0.5);
  c = mix(c, [255, 214, 140], smoothstep(0.6, 1, lamp) * 0.12);
  const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, shade(p.b, 0.55), smoothstep(7, 0, edge) * 0.4);
  SIDE.h = 0.5 - Math.max(gap, jgap) * 0.07 + (grain - 0.5) * 0.02;
  return c;
}

/**
 * Crayon Valley's floor (Tick & Doodle, built 24 Dec 2026): a sheet of
 * cream drawing paper with the soft grain of paper, strokes of pale
 * crayon hatched across it in patches (green, pink, blue), a little
 * drawn flower here and there, and a faint fold down the middle.
 * Outside the tray: a field of green crayon, dense diagonal strokes
 * whose period is a whole number of repeats across the 128 units so the
 * ground tiles, with flecks of yellow.
 */
function drawnPaper(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const drift = fbm(x * 0.5, y * 0.5, SIZE);
    const hatch = Math.sin(((16 * (x + y)) / SIZE + drift * 0.6) * Math.PI * 2);
    let c: Rgb = mix([108, 176, 84], [134, 204, 100], smoothstep(0.3, 0.75, drift));
    c = mix(c, [74, 148, 72], smoothstep(0.3, 1, hatch) * 0.5);
    c = mix(c, [168, 220, 120], smoothstep(-0.3, -1, hatch) * 0.35);
    const fk = hash(Math.floor(x / 3), Math.floor(y / 3));
    if (fk > 0.97) c = mix(c, [250, 222, 90], 0.85);
    SIDE.h = 0.5 + hatch * 0.04;
    return c;
  }
  const grain = noise(x * 1.2, y * 1.2, SIZE);
  let c: Rgb = mix([226, 208, 160], [244, 232, 190], 0.4 + grain * 0.5);
  // Patches of pale crayon hatching: green, pink, blue, by region.
  const reg = fbm(x * 0.12 + 7, y * 0.12 + 13, SIZE);
  const hat = Math.sin((x * 0.9 + y * 0.6) * 0.8);
  const kind = hash(Math.floor(x / 48), Math.floor(y / 48) + 4);
  const tint: Rgb = kind > 0.66 ? [150, 212, 130] : kind > 0.33 ? [240, 168, 196] : [150, 196, 236];
  c = mix(c, tint, smoothstep(0.45, 0.62, reg) * smoothstep(0.0, 0.8, hat) * 0.85);
  // A drawn flower: a ring of petals and a yellow middle, on a loose grid.
  const cell = 44;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  if (hash(col + 9, row + 2) > 0.7) {
    const cx = col * cell + cell / 2 + (hash(col, row + 3) - 0.5) * 14;
    const cy = row * cell + cell / 2 + (hash(col + 1, row) - 0.5) * 14;
    const dx = x - cx;
    const dy = y - cy;
    const r = Math.hypot(dx, dy);
    const pet = 3.6 + 1.6 * Math.cos(Math.atan2(dy, dx) * 5);
    c = mix(c, [232, 122, 170], smoothstep(pet, pet - 0.8, r) * 0.8);
    c = mix(c, [250, 214, 80], smoothstep(2.0, 1.2, r));
  }
  // A faint fold down the middle, and a darker edge under the fence.
  const fold = Math.abs(x - TRAY_W / 2);
  c = mix(c, shade(p.b, 0.9), smoothstep(1.6, 0.2, fold) * 0.35);
  const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, shade(p.b, 0.8), smoothstep(7, 0, edge) * 0.3);
  SIDE.h = 0.5 + (grain - 0.5) * 0.03;
  return c;
}

/**
 * The Pumpkin Patch's floor (Harvest & Haunt, built 24 Dec 2026): dark
 * tilled soil ploughed in rows the length of the tray, a ridge and a
 * furrow every few units, crumbs of earth, fallen leaves in orange and
 * red, and the odd small pumpkin. Outside the tray: dry gold grass with
 * leaves lying in it.
 */
function furrowSoil(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const drift = fbm(x * 0.5, y * 0.5, SIZE);
    const blade = Math.sin(((12 * x + 5 * y) / SIZE + drift * 1.2) * Math.PI * 2);
    let c: Rgb = mix([170, 140, 70], [200, 170, 90], smoothstep(0.3, 0.75, drift));
    c = mix(c, [140, 112, 54], smoothstep(0.3, 1, blade) * 0.4);
    const cell = 16;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 3, row + 8);
    if (h > 0.78) {
      const cx = col * cell + cell / 2 + (hash(col + 2, row) - 0.5) * 8;
      const cy = row * cell + cell / 2 + (hash(col, row + 5) - 0.5) * 8;
      const on = smoothstep(2.6, 1.4, Math.hypot(x - cx, (y - cy) * 1.5));
      c = mix(c, h > 0.9 ? [200, 56, 30] : [232, 135, 42], on * 0.9);
    }
    SIDE.h = 0.5 + blade * 0.03;
    return c;
  }
  const px = x - RIM;
  // Rows: whole numbers of ridges across the tray.
  const ridge = Math.sin((px / (TRAY_W - 2 * RIM)) * Math.PI * 2 * 7);
  const grain = fbm(x * 0.6, y * 0.6, SIZE);
  let c: Rgb = mix(p.b, p.a, 0.35 + 0.35 * ridge + grain * 0.35);
  c = mix(c, lift(p.a, 0.12), smoothstep(0.5, 1, ridge) * 0.35);
  c = mix(c, shade(p.b, 0.7), smoothstep(-0.4, -1, ridge) * 0.4);
  // Crumbs of earth.
  const ck = hash(Math.floor(x * 1.3), Math.floor(y * 1.3));
  if (ck > 0.93) c = mix(c, shade(p.b, 0.6), 0.5);
  // Fallen leaves: a small oval on a loose grid, orange, red or gold.
  const cell = 26;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const lh = hash(col + 7, row + 1);
  if (lh > 0.62) {
    const cx = col * cell + cell / 2 + (hash(col, row + 9) - 0.5) * 12;
    const cy = row * cell + cell / 2 + (hash(col + 4, row) - 0.5) * 12;
    const a = lh * 6.28;
    const dx = (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a);
    const dy = -(x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
    const on = smoothstep(1.0, 0.6, Math.hypot(dx / 3.6, dy / 1.9));
    const leaf: Rgb = lh > 0.88 ? [196, 56, 30] : lh > 0.75 ? [232, 160, 42] : [232, 135, 42];
    c = mix(c, leaf, on * 0.9);
  }
  // A few small pumpkins.
  if (hash(Math.floor(x / 52) + 2, Math.floor(y / 52) + 6) > 0.8) {
    const cx = Math.floor(x / 52) * 52 + 26;
    const cy = Math.floor(y / 52) * 52 + 26;
    const r = Math.hypot((x - cx) * 1.0, (y - cy) * 1.15);
    c = mix(c, [232, 135, 42], smoothstep(4.6, 3.6, r));
    c = mix(c, [90, 122, 58], smoothstep(1.2, 0.6, Math.hypot(x - cx, y - cy + 3.6)));
  }
  const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, shade(p.b, 0.6), smoothstep(7, 0, edge) * 0.35);
  SIDE.h = 0.5 + ridge * 0.05 + (grain - 0.5) * 0.02;
  return c;
}

/**
 * The Haunted Manor's floor (Harvest & Haunt, built 24 Dec 2026): big
 * squares of dark and plum marble laid like a chessboard, a pale vein
 * through the marble, a thin grout line, and a warm glow pooling
 * under the candles. Outside the tray: dark purple flagstones with a
 * little moss, and a faint star carved into some of them.
 */
function manorTiles(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const cell = 32;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const hv = hash(col + 5, row + 2);
    const grain = fbm(x * 0.5, y * 0.5, SIZE);
    let c = mix(shade(p.b, 0.9), p.a, 0.2 + hv * 0.35);
    c = mix(c, [74, 110, 76], smoothstep(0.55, 0.8, grain) * 0.35);
    const ex = Math.min(x - col * cell, (col + 1) * cell - x);
    const ey = Math.min(y - row * cell, (row + 1) * cell - y);
    const seam = smoothstep(1.4, 0.4, Math.min(ex, ey));
    c = mix(c, shade(p.b, 0.5), seam * 0.8);
    if (hv > 0.75) {
      const dx = x - (col * cell + cell / 2);
      const dy = y - (row * cell + cell / 2);
      const ang = Math.atan2(dy, dx);
      const rr = Math.hypot(dx, dy);
      const star = 7 + 3 * Math.cos(ang * 5);
      c = mix(c, lift(p.a, 0.2), smoothstep(0.8, 0.0, Math.abs(rr - star)) * 0.4);
    }
    SIDE.h = 0.5 - seam * 0.08;
    return c;
  }
  const cell = 32;
  const col = Math.floor((x - RIM) / cell);
  const row = Math.floor((y - RIM) / cell);
  const dark = (col + row) % 2 === 0;
  const hv = hash(col + 9, row + 4);
  const base: Rgb = dark ? shade(p.b, 0.9) : p.a;
  let c: Rgb = mix(base, lift(base, 0.1), hv * 0.5);
  // A pale vein through the marble.
  const vein = Math.abs(Math.sin(((x + y * 0.7) * 0.11) + fbm(x * 0.2, y * 0.2, SIZE) * 5));
  c = mix(c, dark ? lift(p.a, 0.1) : lift(p.a, 0.35), smoothstep(0.1, 0.0, vein) * 0.4);
  const ex = Math.min((x - RIM) - col * cell, (col + 1) * cell - (x - RIM));
  const ey = Math.min((y - RIM) - row * cell, (row + 1) * cell - (y - RIM));
  const seam = smoothstep(1.2, 0.3, Math.min(ex, ey));
  c = mix(c, [24, 18, 34], seam * 0.8);
  // A warm pool of candle light that slides down the hall.
  const glow = Math.sin((y * 0.05) + Math.sin(x * 0.07) * 1.2);
  c = mix(c, [255, 214, 140], smoothstep(0.7, 1, glow) * 0.14);
  const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, [24, 18, 34], smoothstep(7, 0, edge) * 0.35);
  SIDE.h = 0.5 - seam * 0.06;
  return c;
}

/**
 * The Gold Mine's floor (Frontier & Fortune, built 24 Dec 2026): packed
 * earth with a pair of iron rails running the length of the tray on
 * wooden sleepers, small flecks of gold in the dirt, pebbles, and a
 * warm lantern glow sliding down it. Outside the tray: dark broken rock
 * with cracks and a few gold flecks.
 */
function mineFloor(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const drift = fbm(x * 0.5, y * 0.5, SIZE);
    const crack = fbm(x * 0.2 + 5, y * 0.2 + 9, SIZE);
    let c: Rgb = mix(shade(p.b, 0.85), p.b, smoothstep(0.3, 0.75, drift));
    c = mix(c, shade(p.b, 0.5), smoothstep(0.08, 0.0, Math.abs(crack - 0.5)) * 0.8);
    c = mix(c, lift(p.a, 0.0), smoothstep(0.7, 0.9, drift) * 0.25);
    if (hash(Math.floor(x * 1.1), Math.floor(y * 1.1)) > 0.998) c = mix(c, [240, 200, 70], 0.9);
    SIDE.h = 0.5 + (drift - 0.5) * 0.12;
    return c;
  }
  const grain = fbm(x * 0.6, y * 0.6, SIZE);
  let c: Rgb = mix(p.b, p.a, 0.3 + grain * 0.55);
  // Pebbles on a loose grid.
  const cell = 11;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const hv = hash(col + 4, row + 6);
  if (hv > 0.6) {
    const cx = col * cell + cell / 2 + (hash(col, row + 2) - 0.5) * 5;
    const cy = row * cell + cell / 2 + (hash(col + 3, row) - 0.5) * 5;
    const r = 1.1 + hv * 1.4;
    const d = Math.hypot(x - cx, (y - cy) * 1.2);
    c = mix(c, shade(p.b, 0.6), smoothstep(r, r - 0.5, d) * 0.7);
  }
  // Two rails with sleepers across them, down the length of the tray.
  const rails = [TRAY_W * 0.34, TRAY_W * 0.66];
  const nearRail = Math.min(Math.abs(x - rails[0]), Math.abs(x - rails[1]));
  const between = x > rails[0] - 9 && x < rails[1] + 9;
  const slp = ((y % 14) + 14) % 14;
  if (between) c = mix(c, [104, 74, 44], smoothstep(2.6, 1.6, Math.abs(slp - 7)) * 0.9);
  c = mix(c, [90, 92, 102], smoothstep(1.7, 0.9, nearRail) * 0.95);
  c = mix(c, [150, 152, 164], smoothstep(0.7, 0.2, nearRail) * 0.7);
  // Gold flecks.
  if (hash(Math.floor(x * 1.3), Math.floor(y * 1.3)) > 0.997) c = mix(c, [240, 200, 70], 0.9);
  // A warm lantern glow sliding down the tunnel, and a darker edge under the walls.
  const glow = Math.sin((y * 0.06) + Math.sin(x * 0.05) * 1.1);
  c = mix(c, [255, 214, 140], smoothstep(0.65, 1, glow) * 0.15);
  const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, shade(p.b, 0.55), smoothstep(7, 0, edge) * 0.4);
  SIDE.h = 0.5 + (grain - 0.5) * 0.03 - smoothstep(1.7, 0.9, nearRail) * -0.04;
  return c;
}

/**
 * Frontier Town's floor (Frontier & Fortune, built 24 Dec 2026): a
 * street of packed pale dust with two wagon ruts down it, hoof prints
 * in the dust, scatterings of pebbles and tufts of dry grass. Outside
 * the tray: drifts of sand with ripples whose period is a whole number
 * of repeats across the 128 units, so the ground tiles.
 */
function townStreet(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  if (!tray) {
    const drift = fbm(x * 0.5, y * 0.5, SIZE);
    const rip = Math.sin(((10 * x + 4 * y) / SIZE + drift * 1.6) * Math.PI * 2);
    let c: Rgb = mix(p.b, p.a, smoothstep(0.25, 0.75, drift));
    c = mix(c, lift(p.a, 0.12), smoothstep(0.4, 1, rip) * 0.35);
    c = mix(c, shade(p.b, 0.85), smoothstep(-0.4, -1, rip) * 0.35);
    SIDE.h = 0.5 + rip * 0.05;
    return c;
  }
  const grain = fbm(x * 0.6, y * 0.6, SIZE);
  let c: Rgb = mix(p.b, p.a, 0.5 + grain * 0.45);
  // Two wagon ruts down the length of the street.
  const ruts = [TRAY_W * 0.32, TRAY_W * 0.68];
  const nearRut = Math.min(Math.abs(x - ruts[0]), Math.abs(x - ruts[1]));
  const wob = Math.sin(y * 0.06) * 1.2;
  const rut = smoothstep(4.0, 1.5, Math.abs(nearRut + wob));
  c = mix(c, shade(p.b, 0.78), rut * 0.55);
  // Hoof prints: a pair of small crescents on a loose grid.
  const cell = 30;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  const hv = hash(col + 6, row + 3);
  if (hv > 0.72) {
    const cx = col * cell + cell / 2 + (hash(col, row + 1) - 0.5) * 8;
    const cy = row * cell + cell / 2 + (hash(col + 2, row) - 0.5) * 8;
    for (const dx of [-3.2, 3.2]) {
      const d = Math.hypot(x - (cx + dx), (y - cy) * 0.8);
      const ring = smoothstep(0.8, 0.2, Math.abs(d - 2.3)) * (y - cy < 1.2 ? 1 : 0);
      c = mix(c, shade(p.b, 0.6), ring * 0.7);
    }
  }
  // Pebbles.
  const pk = hash(Math.floor(x * 1.2), Math.floor(y * 1.2));
  if (pk > 0.975) c = mix(c, shade(p.b, 0.55), 0.8);
  // Tufts of dry grass: a few short strokes together.
  const tk = hash(Math.floor(x / 36) + 1, Math.floor(y / 36) + 9);
  if (tk > 0.8) {
    const tx = Math.floor(x / 36) * 36 + 18;
    const ty = Math.floor(y / 36) * 36 + 18;
    const a = Math.atan2(y - ty, x - tx);
    const r = Math.hypot(x - tx, y - ty);
    c = mix(c, [190, 170, 90], smoothstep(0.25, 0.05, Math.abs(Math.sin(a * 5))) * smoothstep(4.5, 1.0, r) * 0.9);
  }
  const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, shade(p.b, 0.7), smoothstep(7, 0, edge) * 0.3);
  SIDE.h = 0.5 - rut * 0.05 + (grain - 0.5) * 0.02;
  return c;
}

/**
 * The Fireside Lodge's floor (Fireside & Flurry, built 24 Dec 2026):
 * wide wooden planks with nail heads and grain, and a woven rug down
 * the middle of the tray with a cream fringe at each end and stripes
 * across it. Outside the tray: darker boards, with a soft glow from
 * the fire sliding over them.
 */
function lodgeFloor(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  const plank = 16;
  const row = Math.floor(y / plank);
  const within = y - row * plank;
  const tone = hash(row + 3, 5);
  const grain = fbm(x * 0.125 + row * 7, y * 1.125, SIZE);
  let c: Rgb = mix(shade(p.b, 0.82 + tone * 0.2), shade(p.a, 0.85 + tone * 0.15), 0.35 + grain * 0.5);
  c = mix(c, shade(p.b, 0.45), smoothstep(1.0, 0.0, within) * 0.8);
  // Nail heads near the ends of each plank.
  const nx = ((x + hash(row, 9) * 40) % 64 + 64) % 64;
  if (Math.abs(nx - 4) < 1.2 && Math.abs(within - 3) < 1.2) c = mix(c, [60, 44, 34], 0.8);
  if (!tray) {
    c = shade(c, 0.78);
    const glow = Math.sin(x * 0.0491 + Math.sin(y * 0.0491) * 1.3);
    c = mix(c, [255, 176, 96], smoothstep(0.6, 1, glow) * 0.12);
    SIDE.h = 0.5 + (grain - 0.5) * 0.05;
    return c;
  }
  // The rug, down the middle of the tray.
  const l = TRAY_W * 0.22;
  const r = TRAY_W * 0.78;
  if (x > l - 6 && x < r + 6) {
    const edge = Math.min(x - l, r - x);
    const band = Math.floor((y + 6) / 12) % 4;
    const cols: Rgb[] = [[176, 66, 52], [232, 220, 200], [60, 90, 110], [214, 164, 76]];
    let rc: Rgb = cols[band];
    const weave = (Math.floor(x / 2) + Math.floor(y / 2)) % 2;
    rc = shade(rc, 0.92 + weave * 0.1 + (fbm(x * 0.8, y * 0.8, SIZE) - 0.5) * 0.15);
    // A border stripe inside the rug's edge.
    if (edge > 4 && edge < 7) rc = [232, 220, 200];
    if (edge >= 0) c = rc;
    else if (edge > -5) c = mix(c, [232, 220, 200], 0.85 * smoothstep(-5, -1, edge) * (((Math.floor(y) % 3) === 0) ? 1 : 0.3));
  }
  const rim = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, shade(p.b, 0.55), smoothstep(7, 0, rim) * 0.35);
  SIDE.h = 0.5 + (grain - 0.5) * 0.03;
  return c;
}

/**
 * The Ski Slope's floor (Fireside & Flurry, built 24 Dec 2026): fresh
 * snow, pale blue in the hollows, with two pairs of ski tracks curving
 * down the length of the tray, sparkles where the sun catches it and a
 * little blue shade under the fence. Outside the tray: deeper drifts
 * whose ripples go a whole number of times round the 128 units, so the
 * ground tiles.
 */
function slopeSnow(x: number, y: number, p: { a: Rgb; b: Rgb; accent: Rgb }, tray: boolean): Rgb {
  const drift = fbm(x * 0.5, y * 0.5, SIZE);
  if (!tray) {
    let c: Rgb = mix(p.b, p.a, 0.35 + drift * 0.6);
    c = mix(c, shade(p.b, 0.9), smoothstep(0.4, 0.0, Math.abs(Math.sin(y * 0.0491 * 2 + Math.sin(x * 0.0491) * 2)) - 0.0) * 0.12);
    if (hash(Math.floor(x * 1.1), Math.floor(y * 1.1)) > 0.99) c = mix(c, [255, 255, 255], 0.9);
    SIDE.h = 0.5 + (drift - 0.5) * 0.1;
    return c;
  }
  let c: Rgb = mix(p.b, p.a, 0.55 + drift * 0.45);
  // Two pairs of ski tracks curving down the tray.
  const mid = TRAY_W * 0.5;
  const sway = Math.sin(y * 0.045) * TRAY_W * 0.1;
  for (const off of [-0.22, 0.22]) {
    const cx = mid + off * TRAY_W + sway * (off > 0 ? 1 : -1);
    for (const gap of [-3, 3]) {
      const d = Math.abs(x - (cx + gap));
      c = mix(c, shade(p.b, 0.82), smoothstep(1.3, 0.5, d) * 0.85);
    }
  }
  // A few sparkles where the sun catches the snow.
  if (hash(Math.floor(x * 1.3), Math.floor(y * 1.3)) > 0.988) c = mix(c, [255, 255, 255], 0.95);
  const rim = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
  c = mix(c, [150, 180, 220], smoothstep(8, 0, rim) * 0.3);
  SIDE.h = 0.5 + (drift - 0.5) * 0.03;
  return c;
}

const PAINTERS: Record<ArenaStructure, SurfacePainter> = {
  // Fireside & Flurry (24 Dec 2026): the Ski Slope.
  slopeFence: slopeSnow,
  // Fireside & Flurry (24 Dec 2026): the Fireside Lodge.
  logWall: lodgeFloor,
  // Frontier & Fortune (24 Dec 2026): Frontier Town.
  hitchRail: townStreet,
  // Frontier & Fortune (24 Dec 2026): the Gold Mine.
  mineBeams: mineFloor,
  // Harvest & Haunt (24 Dec 2026): the Haunted Manor.
  manorStone: manorTiles,
  // Harvest & Haunt (24 Dec 2026): the Pumpkin Patch.
  railFence: furrowSoil,
  // Tick & Doodle (24 Dec 2026): Crayon Valley.
  paperFence: drawnPaper,
  // Tick & Doodle (24 Dec 2026): the Clock Tower.
  gearWall: clockFloor,
  // Reef & Deep (24 Dec 2026): the Kelp Forest.
  kelpRocks: kelpBed,
  // Reef & Deep (24 Dec 2026): the Sunken Galleon.
  barnacleHull: wreckDeck,
  // Coin shop (14 Dec 2026): the Construction Site.
  blockFormwork: siteSlab,
  // Coin shop (14 Dec 2026): the Swimming Pool.
  poolCoping: poolMosaic,
  // Coin shop (14 Dec 2026): the Ice Rink.
  dasherBoard: nightIce,
  // Coin shop (14 Dec 2026): the Hedge Maze.
  boxHedge: labyrinthPaving,
  // Coin shop (14 Dec 2026): the Arcade.
  cabinetRow: arcadeCarpet,
  // Coin shop (14 Dec 2026): the Bowling Alley.
  laneWood: cosmicCarpet,
  // Coin shop (14 Dec 2026): the Skate Park.
  quarterPipe: pouredConcrete,
  // Coin shop (14 Dec 2026): the Train Station.
  paintedIron: platformBrick,
  // Coin shop (14 Dec 2026): the Bakery.
  glassCase: butcherBlock,
  // Coin shop (14 Dec 2026): the Aquarium.
  tankGlass: aquariumTile,
  // Coin shop (14 Dec 2026): Mini Golf.
  brickKerb: puttingFelt,
  // Coin shop (14 Dec 2026): the Campsite.
  logFence: campBlanket,
  // Coin shop (14 Dec 2026): the Treehouse.
  plankRailing: clubDeck,
  // Coin shop (14 Dec 2026): the Speedway.
  tireBarrier: speedwayTarmac,
  // Big Top & Boardwalk (13 Dec 2026): the Seaside Fair.
  pierRail: pierCourt,
  // Big Top & Boardwalk (13 Dec 2026): the Big Top.
  ringKerb: ringSawdust,
  // Wind & Wings (13 Dec 2026): Kite Hill.
  dryStone: hillGrass,
  // Shield & Scale (13 Dec 2026): Dragon's Peak.
  hoardRock: slateLedge,
  // Shield & Scale (11 Dec 2026): the Jousting Field.
  listsFence: joustTurf,
  // Bamboo & Blossom (11 Dec 2026): Lotus Pond.
  lacquerRail: lotusDeck,
  // Bamboo & Blossom (11 Dec 2026): Panda Grove.
  bambooFence: pandaGravel,
  // Rumble & Rain (11 Dec 2026): Rainforest Falls.
  mossLogs: mossFlags,
  // Sugar & Snow (8 Nov 2026).
  icedBiscuit,
  stringLights: marketBrick,
  // Rumble & Rain (11 Dec 2026): Lighthouse Point.
  whitewash: pierDeck,
  // Wind & Wings (11 Dec 2026): the Butterfly House.
  ironGlass: glasshouseTile,
  fernRock: dinoEarth,
  // Season 2 of the pass (21 Oct 2026).
  sunstone: templeStone,
  lanternWall: moonGarden,
  /*
    Snowy Hollow: fresh snow with sled tracks in it.

    The drift lobes and the blue in the shadows are from the 31 Aug 2026
    skin review, which scored the old floor 5 and 4 for reading as
    plaster: blue shadow is the single strongest cue that white stuff is
    snow, so the cold tones are the painter's own and the fence's timber
    stays on the fence.

    What the October 2026 redesign adds is something PRESSED INTO it.
    Two sled runs curve down the board (one more crosses the ground
    outside), each a pair of runner grooves with a ploughed lip, the
    groove wall that faces the key light lit and the other in shade. A
    white floor nothing has touched was the plaster fault; a floor a sled
    has crossed is a snowfield. The grooves are a few texels wide and
    blue-grey, not dark — a die sits on them without being lost in them.

    The swept ice puddle painted at the far end is gone: the pit on this
    board IS a frozen pond, and two ponds read as one pond and a mistake.
  */
  snowFence: (x, y, p, tray) => {
    const shadow: Rgb = [186, 201, 222]; // #bac9de — snow-shadow blue
    const glint: Rgb = [236, 251, 255]; // ice glint, a breath of cyan

    // The tray is the swept, packed board; outside lies deep drift.
    const depth = tray ? 0.6 : 1;
    let c = lift(p.a, tray ? 0.3 : 0.15);

    // Wind-scoured lobes, elongated down the board.
    const scour = fbm(x + y * 0.3, y * 2.2, SIZE);
    c = mix(c, p.b, smoothstep(0.3, 0.78, scour) * depth);

    // Broad soft drift shadows at two scales, tinted cold.
    const big = noise(x / 30 + 7, y / 30 + 3, SIZE / 30);
    const mid = noise(x / 12 + 61, y / 12 + 23, SIZE / 12);
    c = mix(c, shadow, smoothstep(0.35, 0.88, big) * depth * 0.85);
    c = mix(c, mix(p.b, shadow, 0.6), smoothstep(0.5, 0.92, mid) * depth * 0.55);
    // The hollows are the shadowed parts, so they are the LOW parts.
    let h = 0.55 - (big - 0.5) * 0.35 + (scour - 0.5) * 0.15;

    // The sled runs. On the ground the curve makes whole waves per tile,
    // so the track joins itself at the repeat.
    const runs = tray ? 2 : 1;
    for (let k = 0; k < runs; k++) {
      let cx: number;
      let slope: number;
      if (!tray) {
        const a = (y * Math.PI * 2) / SIZE;
        cx = 40 + 14 * Math.sin(a);
        slope = ((14 * Math.PI * 2) / SIZE) * Math.cos(a);
      } else if (k === 0) {
        cx = 46 + 22 * Math.sin(y * 0.026 + 0.7);
        slope = 22 * 0.026 * Math.cos(y * 0.026 + 0.7);
      } else {
        cx = 70 + 18 * Math.sin(y * 0.019 + 3.4);
        slope = 18 * 0.019 * Math.cos(y * 0.019 + 3.4);
      }
      // Distance across the track, not across the picture: on a bend
      // the horizontal distance overstates it and the groove fattens.
      const across = 1 / Math.sqrt(1 + slope * slope);
      for (let side = -1; side <= 1; side += 2) {
        const dx = (x - cx - side * 4.5) * across;
        const d = Math.abs(dx);
        if (d > 3) continue;
        const groove = smoothstep(1.4, 0.25, d);
        const lip = smoothstep(2.9, 1.5, d) * (1 - groove);
        // The groove wall on the -x side faces the light; the other is
        // in its own shadow.
        c = mix(c, mix(p.b, shadow, 0.75), groove * (dx > 0 ? 0.7 : 0.3));
        c = mix(c, [252, 254, 255], lip * 0.55);
        h += lip * 0.12 - groove * 0.35;
      }
    }

    // Ice sparkle — a glint is LIGHT, always brighter than the field.
    if (hash(x, y) > 0.988) c = mix(c, glint, 0.8);
    // ...and a rarer, fatter glint that survives arm's length.
    if (hash(Math.floor(x) + 13, Math.floor(y) + 57) > 0.9965) c = mix(c, [255, 255, 255], 0.9);
    SIDE.h = h;
    return c;
  },

  /*
    Desert Dunes: rippled sand, and the ripples stand UP.

    The old ripple was a sine between the two sand tones — a stripe, the
    same light on both faces of every ridge, which at the game camera is
    corduroy rather than sand. Wind ripples are lopsided: a long gentle
    back and a short steep lee face. Here the steep face turns AWAY from
    the key light, so each ripple is a broad lit back with a thin shadow
    behind it — gentle enough for dice to sit on, unmistakably combed by
    wind. Six waves across and eight down per 128-unit tile, so the ground
    outside still joins at its repeat.

    Outside the walls the dunes themselves are drawn: a broad swell lit on
    the face that turns to the sun and shaded on the one that turns away,
    found by asking whether the sand rises or falls a step toward the
    light. That is what makes the ground a dune field and not a beach.
  */
  adobe: (x, y, p, tray) => {
    const swellAt = (sx: number, sy: number) =>
      noise(sx / 32, sy / 32, SIZE / 32) * 0.65 + noise(sx / 16 + 5, sy / 16 + 9, SIZE / 16) * 0.35;
    const swell = swellAt(x, y);
    let c = mix(p.a, p.b, smoothstep(0.25, 0.8, swell) * (tray ? 0.55 : 0.85));

    if (!tray) {
      // Falls toward the light: faces it.
      const facing = (swell - swellAt(x + LX * 3, y + LY * 3)) * 14;
      c = facing > 0
        ? mix(c, lift(c, 0.2), Math.min(1, facing))
        : mix(c, shade(p.b, 0.8), Math.min(0.85, -facing));
    }

    const phase = ((x * 6 - y * 8) / SIZE + fbm(x, y, SIZE) * 0.55) * (tray ? 1.3 : 1);
    const f = phase - Math.floor(phase);
    const k = tray ? 0.6 : 1;
    // 0 to 0.8 is the back, falling toward the light; the rest is the lee.
    const lee = smoothstep(0.78, 0.83, f) * (1 - smoothstep(0.97, 1, f));
    c = mix(c, lift(c, 0.1), (1 - lee) * 0.55 * k);
    c = mix(c, shade(c, 0.8), lee * 0.8 * k);
    const ridge = f < 0.8 ? 1 - f / 0.8 : (f - 0.8) / 0.2;

    // A pebble now and then, and a darker grain of mica.
    if (hash(x * 3, y * 3) > 0.994) c = mix(c, p.accent, 0.5);
    if (hash(x * 2 + 17, y * 2 + 5) > 0.996) c = shade(c, 0.82);
    SIDE.h = 0.45 + (swell - 0.5) * 0.5 + ridge * 0.16;
    return c;
  },

  /*
    Volcano Rim: black basalt with lava glowing in its seams.

    Basalt cools into COLUMNS, and a floor of column tops seen from above
    is a field of rough hexagons — the most recognisable rock pattern
    there is, and the one thing the old floor (warped plates in a plum
    wash) was not. So the board is hexagonal plates on an offset lattice,
    jittered just enough not to be a tile, each with a bevel that the key
    light catches on one side. Some of the seams between them run hot:
    those carry lava in the colour picture AND in the glow map, so they
    shine under the night rig the way an open crack actually would, and
    the renderer breathes their brightness.

    Kept thin and kept to a minority of seams. A floor of orange lines is
    a floor an orange die disappears into.
  */
  basalt: (x, y, p, tray) => {
    const LAVA: Rgb = [255, 112, 38];
    const CORE: Rgb = [255, 204, 96];
    const crust: Rgb = [30, 20, 22];
    if (!tray) {
      // Outside: rough rock with lava rivers, the old cooled-crust seams
      // widened into channels and set glowing.
      const warp = fbm(x, y, SIZE) * 11 + noise(x / 4, y / 4, SIZE / 4) * 5;
      const warp2 = fbm(x + 37, y + 19, SIZE) * 13;
      const seam = Math.abs(
        Math.sin((x + warp) * ((Math.PI * 2 * 3) / SIZE)) +
          Math.sin((y - warp2) * ((Math.PI * 2 * 2) / SIZE)),
      );
      // Darker than the theme's meadow and hill, and less red: those two
      // also paint the shelf picture, which wants them warm.
      let g = shade(mix(mix(p.a, p.b, fbm(x * 0.6, y * 0.6, SIZE)), [70, 64, 66], 0.35), 0.82);
      g = mix(g, shade(g, 0.72), smoothstep(0.55, 0.2, seam) * 0.45);
      if (hash(x * 1.7, y * 1.7) > 0.97) g = shade(g, 0.78);
      // Only some stretches of crack are still open, and those thinly:
      // the first pass lit every one of them a texel wide and the ground
      // became a map of orange rivers louder than the board.
      const open = smoothstep(0.45, 0.62, noise(x / 32 + 9, y / 32 + 4, SIZE / 32));
      const river = smoothstep(0.09, 0.02, seam) * open;
      g = mix(g, [96, 34, 22], smoothstep(0.22, 0.06, seam) * 0.5);
      g = mix(g, mix(LAVA, CORE, smoothstep(0.04, 0.01, seam)), river);
      glowAt(river * 0.8, mix(LAVA, CORE, smoothstep(0.05, 0.01, seam)));
      SIDE.h = 0.6 - river * 0.4 - smoothstep(0.5, 0.2, seam) * 0.15;
      return g;
    }

    const C = 22;
    const RH = C * 0.866;
    const gr = Math.floor(y / RH);
    let d1 = 1e9;
    let d2 = 1e9;
    let cx = 0;
    let cy = 0;
    let cq = 0;
    let cr = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const r = gr + oy;
      const off = r & 1 ? C / 2 : 0;
      const gq = Math.floor((x - off) / C);
      for (let ox = -1; ox <= 1; ox++) {
        const q = gq + ox;
        const jx = (q + 0.5 + (hash(q, r) - 0.5) * 0.32) * C + off;
        const jy = (r + 0.5 + (hash(q + 41, r + 17) - 0.5) * 0.32) * RH;
        const dx = x - jx;
        const dy = y - jy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          cx = jx;
          cy = jy;
          cq = q;
          cr = r;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    const edge = d2 - d1;
    let c = mix(p.a, p.b, hash(cq + 2, cr + 6));
    // Vesicles — the gas bubbles frozen into the rock — and its grain.
    c = mix(c, shade(c, 0.86), noise(x / 2 + cq * 7, y / 2 + cr * 3, SIZE / 2) * 0.5);
    if (hash(Math.floor(x * 1.4), Math.floor(y * 1.4)) > 0.982) c = shade(c, 0.72);
    // The bevel: each column top is rounded off at its rim, and the rim
    // that faces the light catches it.
    const bevel = 1 - smoothstep(0, 3.4, edge);
    const toward = ((x - cx) * LX + (y - cy) * LY) / Math.max(1, d1);
    c = toward > 0 ? mix(c, lift(c, 0.32), bevel * toward) : shade(c, 1 + bevel * toward * 0.38);
    // The seam itself, and whether it is still hot.
    const seam = smoothstep(1.5, 0.35, edge);
    c = mix(c, crust, seam * 0.8);
    const hot = smoothstep(0.56, 0.7, noise(x / 30 + 13, y / 30 + 5, SIZE / 30));
    const lava = smoothstep(1.1, 0.2, edge) * hot;
    const lavaColour = mix(LAVA, CORE, smoothstep(0.6, 0.1, edge));
    c = mix(c, lavaColour, lava * 0.92);
    glowAt(lava, lavaColour);
    SIDE.h = 0.75 - bevel * 0.3 - seam * 0.35;
    return c;
  },

  /*
    Autumn Woods: a carpet of fallen leaves, reds and ambers.

    The first floor drew small dark dashes (grit); the next drew leaves
    and then thinned them on the board, because a red die on a red carpet
    had to be hunted for. Both lessons hold. What the October 2026
    redesign adds is RELIEF: every leaf casts a soft shadow down and away
    from the key light, and is folded along its midrib with one half lit
    and one in shade, so the floor reads as leaves LYING on earth rather
    than printed onto it. Outside the walls there are maples among the
    ovals, because a maple is the leaf everybody draws.

    On the board the leaves are plain ovals, muted almost half way toward
    the earth and covering well under half of it — a red die is still the
    reddest thing in sight. Outside the walls it is a full carpet.
  */
  logPile: (x, y, p, tray) => {
    const LEAF: Rgb[] = [
      [192, 78, 40], [214, 138, 46], [168, 56, 40], [226, 170, 70], [150, 92, 46],
    ];
    let c = mix(p.a, shade(p.a, 0.84), fbm(x, y, SIZE));
    let h = 0.4;
    const cell = 13;
    const passes = tray ? 2 : 3;

    // One leaf's coverage, 0 to 1, at leaf-local (u, v).
    const cover = (u: number, v: number, maple: boolean, size: number): number => {
      if (maple) {
        const rr = Math.sqrt(u * u + v * v) / size;
        if (rr > 5) return 0;
        // Pointed lobes, not round ones: a round-lobed outline is a
        // flower, and the first render was a meadow of daisies.
        const f = (Math.atan2(v, u) / (Math.PI * 2)) * 5 + 0.5;
        const tri = 1 - Math.abs((f - Math.floor(f)) * 2 - 1);
        const lobe = 4.6 * (0.42 + 0.58 * tri * tri);
        return smoothstep(0.6, -0.4, rr - lobe);
      }
      const t = Math.abs(u) / (5.4 * size);
      if (t > 1) return 0;
      return smoothstep(0.6, -0.4, Math.abs(v) - 2.6 * size * (1 - t * t));
    };

    for (let pass = 0; pass < passes; pass++) {
      const ox = pass * 7 + 3;
      const oy = pass * 5 + 1;
      const row = Math.floor((y + oy) / cell);
      const rowOff = row & 1 ? cell / 2 : 0;
      const col = Math.floor((x + ox + rowOff) / cell);
      const hh = hash(col + pass * 31, row + pass * 17);
      if (hh < (tray ? 0.55 : 0.18)) continue;
      const lx = ((((x + ox + rowOff) % cell) + cell) % cell) - cell / 2 + (hh - 0.5) * 4;
      const ly = ((((y + oy) % cell) + cell) % cell) - cell / 2 + (hash(col + 7, row + pass) - 0.5) * 4;
      const a = hh * 17.3;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const size = 0.8 + hash(col + 5, row + 3) * 0.4;
      // Maples only outside: on the board every leaf is a plain oval, the
      // quietest shape there is under a die.
      const maple = !tray && hash(col + 23, row + 29) > 0.62;
      // The shadow is the same leaf, cast away from the light.
      const qx = lx + LX * 1.9;
      const qy = ly + LY * 1.9;
      const shadowCover = cover(qx * ca + qy * sa, -qx * sa + qy * ca, maple, size);
      c = mix(c, shade(c, 0.6), shadowCover * 0.5);
      const u = lx * ca + ly * sa;
      const v = -lx * sa + ly * ca;
      const m = cover(u, v, maple, size);
      if (m <= 0) continue;
      let leaf = LEAF[Math.floor(hash(col + 11, row + 2) * LEAF.length) % LEAF.length];
      if (tray) leaf = mix(leaf, p.b, 0.45);
      // Folded along the midrib: the half that tilts toward the light
      // is lit, the other is in shade.
      const half = (v > 0 ? 1 : -1) * (sa * LX - ca * LY);
      leaf = half > 0 ? mix(leaf, lift(leaf, 0.2), half * 0.7) : shade(leaf, 1 + half * 0.22);
      if (maple ? Math.sqrt(u * u + v * v) < 0.9 : Math.abs(v) < 0.45) leaf = shade(leaf, 0.82);
      c = mix(c, leaf, m);
      h = Math.max(h, 0.45 + m * (0.3 + pass * 0.1));
    }
    SIDE.h = h;
    return c;
  },

  /*
    Frozen Lights: cracked lake ice with the aurora in it.

    The board is no longer snow cut into blocks — that was a polar
    STATION's floor, and Frozen Lights is not a station any more. It is a
    frozen lake: pale ice with clear patches where you can see down into
    it, a web of white fracture lines (not a full grid of them — some
    plates have fused, so a noise field decides which seams show), air
    bubbles, and the green and magenta of the lights overhead lying faint
    across the surface. The brightest of the green also goes into the
    glow map, so the reflection keeps shining under the night rig.

    Outside the walls is still the snowfield with the lights swept across
    it, unchanged in intent: quiet under the dice, stronger around them.
  */
  iceBlocks: (x, y, p, tray) => {
    const cold: Rgb = [213, 234, 240]; // #d5eaf0 — snow under a night sky
    const TAU = Math.PI * 2;
    const warp = fbm(x + 53, y + 17, SIZE);
    const green = Math.sin(((2 * x + y) / SIZE) * TAU + warp * 2.2);
    const magenta = Math.sin(((2 * x - y) / SIZE) * TAU + 4.4 + warp * 1.8);

    if (!tray) {
      const cyan = Math.sin(((x + 2 * y) / SIZE) * TAU + 2.1 + warp * 2.8);
      const cell = 32;
      const edge = gridEdge(x, y, cell);
      const bx = Math.floor(x / cell);
      const by = Math.floor(y / cell);
      const block = hash(bx, by);
      let c = mix(mix(p.a, p.b, 0.3 + hash(bx + 7, by + 3) * 0.7), cold, 0.04 + block * 0.22);
      const drift = fbm(x + y * 0.3, y * 2.2, SIZE);
      c = mix(c, lift(cold, 0.6), smoothstep(0.4, 0.8, drift) * 0.3);
      const joint = smoothstep(2.4, 0.5, edge);
      c = mix(c, shade(mix(p.b, cold, 0.3), 0.82), joint * 0.6);
      c = mix(c, lift(cold, 0.5), smoothstep(6, 2.8, edge) * (1 - joint) * drift * 0.5);
      c = mix(c, [59, 226, 148], (smoothstep(0.0, 0.85, green) * 0.42 + smoothstep(0.7, 0.98, green) * 0.18) * 1.4);
      c = mix(c, [96, 208, 236], (smoothstep(0.05, 0.9, cyan) * 0.32 + smoothstep(0.72, 0.98, cyan) * 0.14) * 1.4);
      c = mix(c, [224, 134, 220], smoothstep(0.3, 0.95, magenta) * 0.24 * 1.4);
      glowAt(smoothstep(0.6, 0.98, green) * 0.55, [70, 236, 160]);
      if (hash(x, y) > 0.993) c = lift(c, 0.85);
      SIDE.h = 0.6 - joint * 0.3 + drift * 0.2;
      return c;
    }

    const deep: Rgb = [64, 122, 164];
    let c = mix(p.a, p.b, smoothstep(0.3, 0.75, noise(x / 16, y / 16, SIZE / 16)));
    // Clear patches, where the eye goes down into the ice.
    const clear = noise(x / 32 + 40, y / 32 + 9, SIZE / 32);
    c = mix(c, deep, smoothstep(0.5, 0.82, clear) * 0.5);
    // Frost feathering across the surface.
    c = mix(c, lift(c, 0.35), smoothstep(0.6, 0.85, noise(x / 3 + 13, y / 9, SIZE / 3)) * 0.25);

    // The fracture web: a jittered Voronoi, of which only some seams show.
    voronoi(x, y, 34, 0.15, 0.7, 1, 3, 9, 51, 27);
    // Wobbled by the curtain warp already in hand, so a fracture is not
    // a ruled line.
    const edge = VORO.d2 - VORO.d1 + (warp - 0.5) * 0.9;
    const live = smoothstep(0.22, 0.42, noise(x / 22 + 3, y / 22 + 7, SIZE / 22));
    const crack = smoothstep(0.95, 0.15, edge) * live;
    const bruise = smoothstep(2.6, 0.9, edge) * (1 - crack) * live;
    c = mix(c, shade(mix(c, deep, 0.5), 0.88), bruise * 0.55);
    c = mix(c, lift(c, 0.9), crack * 0.9);

    // The lights, lying faint on the ice.
    c = mix(c, [86, 226, 168], smoothstep(0.25, 0.95, green) * 0.1);
    c = mix(c, [214, 140, 226], smoothstep(0.5, 0.97, magenta) * 0.12);
    glowAt(smoothstep(0.8, 0.99, green) * 0.22, [70, 236, 160]);

    // Air bubbles caught in the freeze.
    if (hash(x * 2.3, y * 2.3) > 0.9965) c = lift(c, 0.6);
    SIDE.h = 0.62 - crack * 0.38 - bruise * 0.1;
    return c;
  },

  /*
    Crystal Cavern: dark rock with glowing crystal veins.

    Marc's cut slabs stay — "I want the cut slabs", 28 Aug 2026, picked
    from floors rendered through this very painter — at the same thirty
    painter units. What changed in October 2026 is where the crystal is.
    It used to be a quarter of the slab FACES, sunk into the rock so a
    purple die would not vanish on one. Now the faces are dark cave rock
    and the crystal is in the SEAMS between them: violet and ice-blue
    veins that glow (they go into the glow map too, so they shine in the
    dark the way the spec's "glowing crystal veins" means), with a bright
    arris along each. A die sits on rock; the light runs round it.

    Outside the walls the rock is quieter and the veins rarer — scenery
    stays quieter than the board.
  */
  stalagmite: (x, y, p, tray) => {
    const VEIN: Rgb[] = [
      [201, 138, 255], [127, 212, 232], [220, 174, 255],
    ];
    if (!tray) {
      let g = mix(p.a, p.b, smoothstep(0.2, 0.8, fbm(x * 0.6, y * 0.6, SIZE)));
      g = mix(g, shade(p.a, 0.62), smoothstep(0.5, 0.9, fbm(x * 0.35, y * 0.35, SIZE)) * 0.5);
      const vein = Math.abs(fbm(x * 0.5 + 17, y * 0.5, SIZE) - 0.5);
      const veinColour = VEIN[Math.floor(noise(x / 32, y / 32, SIZE / 32) * 2.999)];
      const lit = smoothstep(0.03, 0.006, vein);
      g = mix(g, veinColour, lit * 0.3);
      glowAt(lit * 0.25, veinColour);
      const chunk = hash(Math.floor(x / 16), Math.floor(y / 16));
      if (chunk > 0.86) {
        const bx = (((x % 16) + 16) % 16) - 8;
        const by = (((y % 16) + 16) % 16) - 8;
        const geode = smoothstep(4, 1.2, Math.hypot(bx, by));
        g = mix(g, lift(veinColour, 0.3), geode * 0.5);
        glowAt(geode * 0.4, veinColour);
      }
      SIDE.h = 0.55 - lit * 0.3 + noise(x / 3, y / 3, SIZE / 3) * 0.2;
      return mix(g, shade(g, 0.9), noise(x / 3, y / 3, SIZE / 3) * 0.4);
    }

    // Marc's cut slabs: a jittered Voronoi at thirty painter units.
    const CELL = 30;
    voronoi(x, y, CELL, 0.2, 0.6, 2, 0, 0, 41, 17);
    const { d1, d2, cx, cy, cq, cr } = VORO;
    const base = mix(p.a, p.b, hash(cq + 2, cr + 6) * 0.8);
    // Each slab a plane at its own angle to the key light.
    const tilt = ((x - cx) * LX + (y - cy) * LY) / CELL;
    let c = shade(base, 0.9 + Math.max(-0.12, Math.min(0.14, tilt * 0.35)));
    c = mix(c, shade(base, 0.8), noise(x / 4 + cq * 9, y / 4 + cr * 5, SIZE / 4) * 0.4);
    // Mineral speckle, a few grains of it catching the light.
    if (hash(x * 1.9, y * 1.9) > 0.9975) c = lift(c, 0.4);

    const edge = d2 - d1;
    const veinColour = VEIN[Math.floor(noise(x / 40 + 3, y / 40 + 11, SIZE / 40) * 2.999)];
    // Every seam carries crystal; how brightly it burns wanders.
    const burn = 0.2 + 0.8 * smoothstep(0.35, 0.75, noise(x / 18 + 5, y / 18 + 2, SIZE / 18));
    const vein = smoothstep(1.5, 0.3, edge);
    c = mix(c, shade(base, 0.45), smoothstep(3.2, 1.6, edge) * 0.5);
    c = mix(c, mix(veinColour, [255, 255, 255], smoothstep(0.5, 0.05, edge) * 0.4), vein * (0.35 + burn * 0.45));
    glowAt(vein * burn * 0.7, veinColour);
    SIDE.h = 0.7 - smoothstep(3.2, 0.4, edge) * 0.5;
    return c;
  },

  /*
    Sky Kingdom: a cloud floor with gilded paving stones.

    It used to be the castle floor of the one castle in the set — marble
    tiles under merlons. Sky Kingdom is not a castle any more (it stands
    behind a gold balustrade on clouds), so the floor is the courtyard of
    a palace in the air: big pale paving slabs laid in courses, every
    joint picked out in GOLD with a lit and a shaded side so the gilding
    reads as inlay rather than as a drawn line, and cloud welling up over
    the edges from the walls — white puffs with blue-grey undersides, the
    shaded side being whichever side faces away from the sun. The middle
    stays clear paving, because that is where the dice land.

    Outside: open sky and cumulus as before, and through the gaps in the
    cloud the patchwork fields a long way below, hazed blue with height.
    That haze is what puts the board in the air.
  */
  cloudBalustrade: (x, y, p, tray) => {
    const GOLD: Rgb = [206, 156, 60];
    const BELLY: Rgb = [172, 192, 220];
    if (!tray) {
      const fieldAt = (sx: number, sy: number) =>
        noise(sx / 32, sy / 32, SIZE / 32) * 0.7 + noise(sx / 16 + 37, sy / 16 + 11, SIZE / 16) * 0.3;
      const field = fieldAt(x, y);
      let c = mix(p.b, p.a, noise(x / 16 + 7, y / 16 + 3, SIZE / 16) * 0.8);
      // The ground far below, where the cloud is thinnest: field squares
      // with hedges between them, hazed most of the way to sky blue.
      const open = smoothstep(0.44, 0.3, field);
      if (open > 0) {
        const FIELDS: Rgb[] = [[118, 168, 92], [168, 182, 96], [98, 146, 84], [196, 176, 110]];
        const plot = FIELDS[Math.floor(hash(Math.floor(x / 16), Math.floor(y / 16)) * 3.999)];
        let land = gridEdge(x, y, 16) < 0.9 ? shade(plot, 0.7) : plot;
        land = mix(land, p.b, 0.55);
        c = mix(c, land, open * 0.85);
      }
      const body = smoothstep(0.52, 0.66, field);
      const core = smoothstep(0.64, 0.82, field);
      c = mix(c, lift(p.a, 0.8), body * 0.92);
      c = mix(c, [255, 255, 255], core);
      // The side away from the sun: the cloud thickens toward the light.
      const away = smoothstep(0.005, 0.08, fieldAt(x + LX * 6, y + LY * 6) - field);
      c = mix(c, p.accent, body * away * 0.6);
      SIDE.h = 0.3 + body * 0.5 + core * 0.2;
      return c;
    }

    const cell = 26;
    const row = Math.floor(y / cell);
    const off = row & 1 ? cell / 2 : 0;
    const col = Math.floor((x + off) / cell);
    const lx = (((x + off) % cell) + cell) % cell;
    const ly = ((y % cell) + cell) % cell;
    const edge = Math.min(lx, cell - lx, ly, cell - ly);
    const hh = hash(col, row);
    let c = mix(p.a, p.b, 0.08 + hh * 0.62);
    const vein = Math.abs(Math.sin(x * 0.3 + y * 0.11 + noise(x / 8, y / 8, SIZE / 8) * 9 + hh * 19));
    c = mix(c, shade(p.b, 0.85), smoothstep(0.18, 0.03, vein) * 0.4);
    // The slab's bevel: the edges that face +x and -y face the light.
    if (edge < 2.4 && edge >= 1.1) {
      const lit = lx > cell - 2.4 || ly < 2.4;
      c = lit ? lift(c, 0.25) : shade(c, 0.9);
    }
    // The gilded joint, lit along one side of it.
    const joint = smoothstep(1.5, 0.7, edge);
    const gilt = lx > cell / 2 || ly < cell / 2 ? lift(GOLD, 0.3) : shade(GOLD, 0.82);
    c = mix(c, gilt, joint);

    // Cloud welling up over the paving from the walls.
    const fromWall = Math.min(x - 10, 102 - x, y - 10, 194 - y);
    // The cloud thins out toward the middle, which is clear paving by
    // design — so past that point the field is not asked at all, which
    // was a third of this floor's cost.
    const reach = smoothstep(24, 12, fromWall);
    const cloudAt = (sx: number, sy: number) =>
      fbm(sx * 0.8 + 11, sy * 0.8 + 3, SIZE) * reach + smoothstep(13, -2, fromWall) * 0.5;
    const cl = reach > 0 ? cloudAt(x, y) : 0;
    const body = smoothstep(0.7, 0.84, cl);
    if (body > 0) {
      const core = smoothstep(0.78, 0.98, cl);
      c = mix(c, lift(p.a, 0.75), body * 0.92);
      c = mix(c, [255, 255, 255], core * 0.9);
      const away = smoothstep(0.0, 0.1, cloudAt(x + LX * 5, y + LY * 5) - cl);
      c = mix(c, BELLY, body * away * 0.55);
    }
    SIDE.h = Math.max(0.6 - joint * 0.35, 0.45 + body * 0.55);
    return c;
  },

  /*
    Moon Base: grey regolith, bootprints and small craters.

    The craters used to be concentric — a dark bowl in a lit ring — which
    is how a crater looks lit from directly overhead and from no other
    angle. Lit from the side, as the key light is, the inner wall nearest
    the light is in shade and the far one catches it, and the rim does the
    opposite. That asymmetry is the whole difference between a crater and
    a grey ring, so every crater is shaded against the light now.

    And a trail of bootprints crosses the board, tread lines and all, from
    the near end to the far: somebody walked out here. Outside the walls
    the craters are bigger and a rover has driven past, its two treads
    printing chevrons in the dust.
  */
  airlock: (x, y, p, tray) => {
    let c = mix(p.a, p.b, fbm(x, y, SIZE));
    // Darker maria, where old lava flooded the dust.
    c = mix(c, shade(p.b, 0.86), smoothstep(0.5, 0.8, fbm(x * 0.4 + 9, y * 0.4, SIZE)) * 0.5);
    let h = 0.55;
    for (let k = 0; k < 3; k++) {
      const cell = tray ? [37, 23, 13][k] : [64, 32, 16][k];
      const radius = tray ? [9, 5.5, 3][k] : [13, 7, 3.5][k];
      const row = Math.floor((y + k * 11) / cell);
      const col = Math.floor((x + k * 7) / cell);
      const hh = hash(col + k * 29, row + k * 13);
      if (hh < 0.4) continue;
      const cx = ((((x + k * 7) % cell) + cell) % cell) - cell / 2 + (hh - 0.5) * cell * 0.3;
      const cy = ((((y + k * 11) % cell) + cell) % cell) - cell / 2 + (hash(col, row + 5) - 0.5) * cell * 0.3;
      const r = radius * (0.6 + hh * 0.6);
      const d = Math.hypot(cx, cy) + (noise(x / 2, y / 2, SIZE / 2) - 0.5) * 1.2;
      if (d > r * 1.35) continue;
      const toward = (cx * LX + cy * LY) / Math.max(0.5, d);
      if (d < r) {
        const wall = smoothstep(r * 0.25, r, d);
        c = mix(c, shade(c, 0.86), smoothstep(r, r * 0.4, d) * 0.4);
        c = toward > 0
          ? mix(c, shade(p.b, 0.62), wall * toward * 0.75)
          : mix(c, lift(p.a, 0.35), wall * -toward * 0.55);
        h = Math.min(h, 0.55 - (1 - d / r) * 0.4);
      } else {
        const rim = smoothstep(r * 1.35, r, d);
        c = toward > 0 ? mix(c, lift(p.a, 0.3), rim * toward * 0.6) : mix(c, shade(c, 0.82), rim * -toward * 0.5);
        h = Math.max(h, 0.55 + rim * 0.2);
      }
    }

    if (tray) {
      // The bootprints: a meandering walk, a print every eleven units,
      // left and right of the line in turn.
      const step = Math.floor(y / 11);
      const yc = step * 11 + 5.5;
      const px = 56 + 26 * Math.sin(yc * 0.024 + 0.5) + (step & 1 ? 3 : -3);
      const dx = x - px;
      const dy = y - yc;
      if (Math.abs(dx) < 2.6 && Math.abs(dy) < 3.6) {
        const q = (dx / 1.7) ** 4 + (dy / 2.8) ** 4;
        const print = smoothstep(1.2, 0.8, q);
        if (print > 0) {
          const tread = Math.sin(dy * 3.4) > 0.2 ? 0.86 : 1;
          c = mix(c, shade(c, 0.74 * tread), print * 0.7);
          // The wall of the print on the light's side is in its shade.
          const side = (dx * LX + dy * LY) / 3;
          c = side < 0 ? mix(c, lift(c, 0.25), print * (1 - print) * 3 * -side) : c;
          h = Math.min(h, 0.55 - print * 0.25);
        }
      }
    } else {
      // A rover's tracks: two tread bands, chevrons pressed into them.
      const a = (y * Math.PI * 2) / SIZE;
      const tx = 88 + 8 * Math.sin(a);
      for (let side = -1; side <= 1; side += 2) {
        const dx = x - tx - side * 5;
        if (Math.abs(dx) > 2) continue;
        const band = smoothstep(2, 1.4, Math.abs(dx));
        const chevron = Math.sin((y + Math.abs(dx) * 1.2) * 1.3) > 0.25;
        c = mix(c, shade(c, chevron ? 0.72 : 0.86), band * 0.7);
        h = Math.min(h, 0.55 - band * 0.2);
      }
    }
    // The dust itself, fine and even.
    c = mix(c, hash(x, y) > 0.5 ? lift(p.b, 0.25) : shade(p.a, 0.9), 0.06);
    SIDE.h = h;
    return c;
  },

  /*
    ── THE EIGHT STORE BOARDS ──────────────────────────────────────────

    Redrawn on 18 Oct 2026 (docs/board-redesign.md): "make each board
    look totally different ... and board matches its name." Every one of
    these used to be a two-tone pattern — beige ripples, pink tiles, a
    green lawn — and most of what told them apart was the tint. Each now
    paints the actual material the board is named after, with RELIEF:
    the key light comes from +x and the near end of the board (painter
    +x and -y, see LIGHT_X), so a ridge, a bevel or a cushion is lit on
    that side and shaded on the other, and the floor reads as a surface
    rather than as a print.

    Two rules they all keep, because the dice have to stay findable:
    the detail under the middle of the board is LOW CONTRAST (the
    louder pieces — shells, spores, the road print — keep near the
    edges or stay small), and nothing on a tray is die-sized and
    die-coloured.
  */

  // Treasure Beach: sand with shells and a trail of footprints.
  driftwood: (x, y, p, tray) => {
    /*
      Wind ripples whose period divides the 128-unit ground tile on both
      axes (the x term is a whole number of waves too), so the ground
      copies join without a seam. Quieter on the board than off it.
    */
    const TAU = Math.PI * 2;
    const phase = ((y + x * 0.25) / 128) * TAU * 20 + fbm(x, y, SIZE) * 4;
    const crest = Math.cos(phase);
    const amp = tray ? 0.8 : 1;
    let c = mix(p.a, p.b, 0.25 + 0.4 * smoothstep(0.25, 0.85, fbm(x * 0.45 + 11, y * 0.45 + 5, SIZE)));
    c = crest > 0
      ? mix(c, lift(c, 0.2), crest * 0.4 * amp)
      : mix(c, shade(c, 0.86), -crest * 0.45 * amp);
    const grain = hash(x * 1.7, y * 1.3);
    if (grain > 0.72) c = lift(c, 0.05);
    else if (grain < 0.22) c = shade(c, 0.95);

    if (tray) {
      /*
        Somebody walked up the beach before the battle. Bare-foot prints
        wandering from the retreat end to the jail, pressed in: dark
        inside, with a lit lip on the side away from the light. Kept
        faint — it is a story on the sand, not a road under the dice.
      */
      const path = (yy: number) => 46 + 22 * Math.sin(yy / 47) + 8 * Math.sin(yy / 19);
      if (y > 12 && y < 192 && Math.abs(x - path(y)) < 9) {
        const k = Math.round((y - 6) / 14);
        const cy = 6 + k * 14;
        const side = k % 2 === 0 ? -1 : 1;
        const cx = path(cy) + side * 3.4;
        const dx = (x - cx) * side;
        const dy = y - cy;
        const sole = (dx / (dy < -1 ? 1.6 : 2.0)) ** 2 + ((dy + 0.4) / 3.6) ** 2;
        let toe = 9;
        for (let t = 0; t < 4; t++) {
          toe = Math.min(toe, Math.hypot(dx - (-1.3 + t * 0.85), dy - (4.6 - Math.abs(t - 1) * 0.35)) / 0.62);
        }
        const inPrint = Math.min(sole, toe * toe);
        if (inPrint < 1.25) {
          const press = smoothstep(1.2, 0.75, inPrint);
          c = mix(c, shade(p.b, 0.9), press * 0.55);
          // The lip: lit on the side facing away from the light.
          const lip = smoothstep(1.25, 1.0, inPrint) * smoothstep(0.7, 1.0, inPrint);
          if ((x - cx) - (y - cy) < 0) c = mix(c, lift(c, 0.25), lip * 0.5);
        }
      }
    }

    // Shells, one lattice cell in a few. Mostly scallops, some
    // periwinkles, a pebble now and then — each with a contact shadow
    // falling away from the light, so they lie ON the sand.
    const cell = 16;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const h = hash(col + 3, row + 7);
    if (h > (tray ? 0.8 : 0.7)) {
      const lx = x - col * cell - cell / 2 - (hash(col + 9, row) - 0.5) * 8;
      const ly = y - row * cell - cell / 2 - (hash(col, row + 9) - 0.5) * 8;
      const kind = hash(col + 11, row + 5);
      const a = hash(col + 2, row + 13) * TAU;
      const u = lx * Math.cos(a) + ly * Math.sin(a);
      const v = -lx * Math.sin(a) + ly * Math.cos(a);
      const SHELL: Rgb[] = [[244, 212, 192], [248, 238, 222], [226, 204, 220], [238, 190, 164]];
      const tint = SHELL[Math.floor(hash(col + 5, row + 3) * 4) % 4];
      const R = 2.4 + hash(col + 7, row + 1) * 1.2;
      const shadowD = Math.hypot(lx + 0.7, ly - 0.8);
      if (kind < 0.55) {
        // A scallop: a fan of ribs with two little ears at the hinge.
        const r = Math.hypot(u, v + R * 0.35);
        const inFan = v > -R * 0.35 && r < R;
        const ear = v < -R * 0.2 && v > -R * 0.55 && Math.abs(u) < R * 0.45;
        if (inFan || ear) {
          const rib = Math.sin(Math.atan2(u, v + R * 0.35) * 11);
          c = mix(tint, shade(tint, 0.8), smoothstep(0.2, 1, rib) * 0.5);
          c = mix(c, lift(c, 0.25), Math.max(0, lx - ly) / (R * 2));
        } else if (shadowD < R * 0.95) {
          c = shade(c, 0.9);
        }
      } else if (kind < 0.85) {
        // A periwinkle: a small spiral, amber-brown.
        const r = Math.hypot(lx, ly);
        if (r < 1.7) {
          const coil = Math.sin(Math.atan2(ly, lx) + r * 3.4);
          c = mix([196, 150, 112], [150, 108, 78], smoothstep(-0.2, 0.8, coil) * 0.7);
          if (lx - ly > 0.7) c = lift(c, 0.3);
        } else if (shadowD < 1.8) {
          c = shade(c, 0.9);
        }
      } else {
        const r = Math.hypot(u / 1.3, v);
        if (r < 1.3) c = mix([176, 166, 150], [204, 196, 182], Math.max(0, (lx - ly) / 2.6 + 0.4));
        else if (shadowD < 1.5) c = shade(c, 0.9);
      }
    }
    return c;
  },

  // Candy Meadow: a bar of chocolate, segments moulded and bevelled,
  // inside a meadow of pink frosting and sprinkles.
  gingerbread: (x, y, p, tray) => {
    if (!tray) return frosting(x, y, p);
    /*
      Square segments laid over the PLAYABLE board (the picture runs on
      under the walls, a wall's thickness all round), four across and
      eight down, so the bar's own edges line up with the tray's. Each
      segment is raised: a moulded channel, then a bevel lit on the two
      sides facing the light and shaded on the other two, then a flat
      top with a soft sheen across it. That bevel is the whole trick —
      flat squares in two browns read as tiles, which is what this board
      was ("pink bathroom tiles"); bevelled ones read as chocolate.
    */
    const cs = (TRAY_W - RIM * 2) / 4;
    const gx = x - RIM;
    const gy = y - RIM;
    const col = Math.floor(gx / cs);
    const row = Math.floor(gy / cs);
    const u = gx - col * cs;
    const v = gy - row * cs;
    const toL = u;
    const toR = cs - u;
    const toB = v;
    const toT = cs - v;
    const d = Math.min(toL, toR, toB, toT);
    let base = mix(p.a, p.b, 0.08 + hash(col + 5, row + 9) * 0.2);
    const groove = 1.2;
    const bevel = 4.4;
    if (d < groove) return shade(p.b, 0.6 + (d / groove) * 0.14);
    if (d < bevel) {
      // Light from +x and the near end: the right and bottom bevels face it.
      const lit = d === toR ? 0.85 : d === toB ? 0.7 : d === toL ? -0.8 : -0.65;
      const fade = 1 - ((d - groove) / (bevel - groove)) * 0.25;
      return lit > 0 ? lift(base, 0.17 * lit * fade) : shade(base, 1 + 0.22 * lit * fade);
    }
    // The flat top: a sheen running corner to corner, and the faint step
    // of the mould's inner border.
    const diag = u / cs - v / cs;
    base = mix(base, lift(base, 0.13), smoothstep(0.32, 0.02, Math.abs(diag + 0.15)) * 0.7);
    if (d > bevel + 2.4 && d < bevel + 3.3) base = shade(base, 0.94);
    else if (d >= bevel + 3.3 && d < bevel + 4.0) base = lift(base, 0.04);
    return mix(base, shade(base, 0.95), noise(x / 2.5, y / 2.5, SIZE / 2.5) * 0.45);
  },

  /*
    Glow Glade: DARK moss in cushions, with spores glowing in it.

    The lawn this replaces was light green on purpose — the 31 Aug 2026
    review found the green die hard to find on the old mid-green — and
    the brief now asks for dark moss. Dark is the safer side of that
    argument: the die is a saturated #33cc6b and the moss is a deep
    blue-green two value steps under it, so the die stands OFF the floor
    by lightness as well as by hue, and the ivory bodies of every die
    read brightest of all on it.
  */
  mossStone: (x, y, p, tray) => {
    if (!tray) return gladeGround(x, y, p);
    /*
      Cushions of moss as a HEIGHT field — two scales of noise — shaded
      by its own slope against the light. The first pass cut the floor
      into Voronoi cells with dark joints and it read as crazy paving;
      moss has no joints, it humps and dips, so the hollows are simply
      the low ground going dark.
    */
    const hgt = (u: number, v: number) =>
      noise(u / 7, v / 7, SIZE) * 0.65 + noise(u / 2.6 + 17, v / 2.6 + 9, SIZE) * 0.35;
    const h0 = hgt(x, y);
    const slope = -((hgt(x + 0.8, y) - h0) * LIGHT_X + (hgt(x, y + 0.8) - h0) * LIGHT_Y) / 0.8;
    let c = mix(p.b, p.a, smoothstep(0.25, 0.75, h0));
    c = slope > 0
      ? mix(c, lift(c, 0.2), Math.min(1, slope * 5))
      : mix(c, shade(c, 0.84), Math.min(1, -slope * 5));
    c = mix(c, shade(p.b, 0.7), smoothstep(0.32, 0.18, h0) * 0.5);
    // The fibre of the moss, at leaf scale.
    const f = noise(x * 1.4, y * 1.4, SIZE);
    c = mix(c, shade(c, 0.85), smoothstep(0.5, 0.9, f) * 0.45);
    c = mix(c, lift(c, 0.12), smoothstep(0.4, 0.1, f) * 0.3);
    /*
      The spores: small, sparse, each a hot point in a soft halo. Few
      enough that a die never lands on a field of them — the glade's
      big lights are on the walls and in the air (storeBoards.tsx), and
      the floor only has to say it glows too.
    */
    const SPORE: Rgb[] = [[126, 240, 224], [214, 244, 130]];
    const sc = 18;
    const sx = Math.floor((x + 5) / sc);
    const sy = Math.floor((y + 3) / sc);
    const sh = hash(sx + 17, sy + 29);
    if (sh > 0.72) {
      const lx = x + 5 - sx * sc - sc / 2 - (hash(sx + 2, sy + 4) - 0.5) * 9;
      const ly = y + 3 - sy * sc - sc / 2 - (hash(sx + 6, sy + 8) - 0.5) * 9;
      const dd = Math.hypot(lx, ly);
      const glow = SPORE[sh > 0.86 ? 1 : 0];
      c = mix(c, glow, smoothstep(3.2, 0.9, dd) * 0.22);
      c = mix(c, lift(glow, 0.5), smoothstep(1.0, 0.25, dd) * 0.9);
    }
    return c;
  },

  /*
    Pirate Cove: a ship's DECK, and a quay outside it.

    Seven planks across the playable width, running the length of the
    board, each butted end to end at its own stagger. What makes it a
    deck rather than a floor is the work in it: tarred seams between the
    planks, iron nail heads in pairs at every butt and at mid-plank,
    grain and the odd knot, and a bevel on each plank — lit along the
    edge that faces the light. The ground outside is the quay the ship
    is tied up to (the sea itself is drawn in storeBoards.tsx).
  */
  shipHull: (x, y, p, tray) => {
    if (!tray) return quay(x, y, p);
    const W = (TRAY_W - RIM * 2) / 7;
    const gx = x - RIM;
    const plank = Math.floor(gx / W);
    const inX = gx - plank * W;
    const LEN = 68;
    const along = y + hash(plank + 3, 7) * LEN;
    const seg = Math.floor(along / LEN);
    const inY = along - seg * LEN;
    let c = mix(p.a, p.b, 0.1 + hash(plank * 7 + 1, seg * 3 + 2) * 0.55);
    const streak = noise(x * 1.5 + plank * 13, y / 9, SIZE);
    c = mix(c, shade(c, 0.86), smoothstep(0.45, 0.85, streak) * 0.6);
    c = mix(c, lift(c, 0.08), smoothstep(0.4, 0.1, streak) * 0.5);
    // A knot in some planks.
    if (hash(plank * 5 + 2, seg * 11 + 4) > 0.55) {
      const kx = W * (0.3 + 0.4 * hash(plank + 8, seg + 1));
      const ky = LEN * (0.2 + 0.6 * hash(plank + 1, seg + 8));
      const kd = Math.hypot(inX - kx, (inY - ky) / 2.2);
      if (kd < 3) c = mix(c, shade(p.b, 0.7), smoothstep(3, 0.5, kd) * (0.35 + 0.25 * Math.sin(kd * 5)));
    }
    // The bevel: lit along the plank's +x edge, shaded along its -x edge.
    if (inX > W - 2.2) c = lift(c, 0.09 * (1 - (W - inX) / 2.2));
    else if (inX < 2) c = shade(c, 0.9 + inX * 0.05);
    const TAR: Rgb = [44, 31, 22];
    if (inX < 0.75 || inX > W - 0.45) return mix(c, TAR, 0.85);
    if (inY < 0.8) return mix(c, TAR, 0.75);
    // Nail heads: iron, with a glint on the side the light comes from.
    for (const ny of [2.4, LEN - 2.0]) {
      for (const nx of [W * 0.27, W * 0.73]) {
        const dx = inX - nx;
        const dy = inY - ny;
        const nd = dx * dx + dy * dy;
        if (nd < 1.0) {
          c = mix([62, 56, 52], [150, 146, 140], smoothstep(-0.2, 0.9, dx - dy) * 0.8);
        } else if (nd < 1.6 && dx - dy < 0) {
          c = shade(c, 0.85);
        }
      }
    }
    return c;
  },

  // Sunny Farm: ploughed rows of brown earth, straw in the furrows and
  // the first shoots on the ridges; a mown meadow outside the fence.
  picket: (x, y, p, tray) => {
    if (!tray) return meadow(x, y, p);
    /*
      Eight rows across the playable width, running the length of the
      board, each a soft ridge. The relief is the point: the face of a
      ridge turned to the light is lit and the other side is in shade,
      which is what makes rows read as PLOUGHED rather than as stripes —
      and keeps them gentle enough that a die on a ridge and a die in a
      furrow look the same.
    */
    const ROWW = (TRAY_W - RIM * 2) / 8;
    const wob = (fbm(x * 0.5, y * 0.5, SIZE) - 0.5) * 3;
    const s = (x - RIM + wob) / ROWW;
    const t = s - Math.floor(s);
    const ridge = Math.sin(Math.PI * t);
    const slope = Math.cos(Math.PI * t);
    let c = mix(p.b, p.a, 0.2 + ridge * 0.65);
    c = slope < 0 ? mix(c, lift(c, 0.14), -slope * 0.55) : mix(c, shade(c, 0.86), slope * 0.55);
    const crumb = noise(x * 0.9, y * 0.9, SIZE);
    c = mix(c, shade(c, 0.88), smoothstep(0.55, 0.85, crumb) * 0.5);
    c = mix(c, lift(c, 0.08), smoothstep(0.4, 0.12, crumb) * 0.4);
    const rowIdx = Math.floor(s);
    if (ridge < 0.5) {
      // Straw lying along the furrow.
      const fx = (t < 0.5 ? t : t - 1) * ROWW;
      const sc = 6;
      const k = Math.floor(y / sc);
      const sh = hash(rowIdx * 7 + 3, k * 3 + 1);
      if (sh > 0.62) {
        const off = (sh - 0.8) * 6;
        const slant = (hash(rowIdx + 1, k + 7) - 0.5) * 0.5;
        const dy = y - (k + 0.5) * sc;
        if (Math.abs(fx - off - dy * slant) < 0.45 && Math.abs(dy) < 2.6) {
          c = mix(c, [226, 196, 118], 0.75);
        }
      }
    } else {
      // A shoot on the ridge now and then: two little leaves.
      const sc = 13;
      const k = Math.floor((y + rowIdx * 5) / sc);
      if (hash(rowIdx * 3 + 9, k * 7 + 2) > 0.7) {
        const lx = (t - 0.5) * ROWW;
        const ly = y + rowIdx * 5 - (k + 0.5) * sc;
        const leaf =
          Math.min(Math.hypot((lx - 0.9) / 1.1, (ly - 0.4) / 0.55), Math.hypot((lx + 0.9) / 1.1, (ly - 0.4) / 0.55));
        if (leaf < 1) c = mix([112, 158, 70], [150, 196, 96], Math.max(0, lx - ly) * 0.4 + 0.3);
      }
    }
    return c;
  },

  /*
    Coral Reef: the sea floor, pale sand ridged by the current, with a
    faint web of light on it. The coral lives on the walls now
    (storeBoards.tsx) instead of in a ring on the floor, and the moving
    caustics are drawn over the top; this painter only has to be a
    believable bed of sand. The ground outside is the reef as it was.
  */
  coralRim: (x, y, p, tray) => {
    if (!tray) return reefGround(x, y, p);
    // Current ripples: a sharp lit crest and a long shaded lee, which is
    // the shape sand under moving water actually takes.
    const phase = y * 0.5 + x * 0.1 + fbm(x, y, SIZE) * 2.6;
    const wave = Math.sin(phase);
    const crest = Math.cos(phase);
    let c = mix(p.a, p.b, 0.12 + 0.3 * smoothstep(0.3, 0.8, fbm(x * 0.4 + 31, y * 0.4 + 7, SIZE)));
    c = crest > 0
      ? mix(c, lift(c, 0.26), smoothstep(0.2, 1, crest) * smoothstep(-0.2, 0.6, wave) * 0.7)
      : mix(c, shade(c, 0.84), -crest * 0.5);
    const web =
      1 - Math.abs(noise(x / 9 + 31, y / 9 + 57, SIZE / 9) +
        (noise(x / 4.5 + 71, y / 4.5 + 13, SIZE / 4.5) - 0.5) * 0.35 - 0.5) * 2;
    c = mix(c, lift(c, 0.55), smoothstep(0.88, 0.99, web) * 0.2);
    // Silt and pebbles gathered against the foot of the reef wall.
    const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
    if (edge < 14) {
      c = mix(c, shade(p.b, 0.85), (1 - Math.max(0, edge) / 14) * 0.35);
      const pc = 6;
      const px = Math.floor(x / pc);
      const py = Math.floor(y / pc);
      if (hash(px + 13, py + 31) > 0.72) {
        const dd = Math.hypot(x - (px + 0.5) * pc, y - (py + 0.5) * pc);
        if (dd < 1.3) c = mix([150, 140, 160], [196, 186, 204], Math.max(0, x - y - (px - py) * pc) * 0.3 + 0.3);
      }
    }
    // A sand dollar, here and there.
    const dc = 26;
    const dx0 = Math.floor(x / dc);
    const dy0 = Math.floor(y / dc);
    if (hash(dx0 + 5, dy0 + 19) > 0.8) {
      const lx = x - (dx0 + 0.5) * dc;
      const ly = y - (dy0 + 0.5) * dc;
      const r = Math.hypot(lx, ly);
      if (r < 2.4) {
        const petal = Math.cos(Math.atan2(ly, lx) * 5);
        c = mix([236, 226, 204], [200, 188, 164], smoothstep(0.6, 1, petal) * smoothstep(0.6, 1.6, r) * 0.7);
      }
    }
    return c;
  },

  /*
    Rooftop City: a flat roof of tarred felt in rolls, with gravel
    ballast, crack sealant and two drains — and, outside the parapet,
    NOT more roof: the city at night, a long way down. The roof used to
    stand on the same grey felt as itself; from a height the street grid
    is what says you are on top of a building.
  */
  parapet: (x, y, p, tray) => {
    if (!tray) return cityBelow(x, y, p);
    const roll = 30;
    const inY = (((y - RIM) % roll) + roll) % roll;
    let c = mix(p.a, p.b, 0.2 + fbm(x * 0.5, y * 0.5, SIZE) * 0.55);
    // A lap seam: the shadowed step, then the lit edge of the sheet over it.
    if (inY < 0.8) c = shade(c, 0.8);
    else if (inY < 2.2) c = lift(c, 0.07);
    /*
      19 Oct 2026: the sealant used to wander over the whole roof and
      read as scribble. Now it is a few short runs where the felt has
      split, and the roof has what a roof has at night — two puddles
      holding the sky, and a painted safety line a step in from the
      parapet, the one warm colour on the tar.
    */
    const iso = Math.abs(fbm(x * 0.6 + 70, y * 0.6 + 20, SIZE) - 0.5);
    const split = smoothstep(0.58, 0.7, fbm(x * 0.18 + 31, y * 0.18 + 9, SIZE));
    c = mix(c, shade(p.b, 0.55), smoothstep(0.009, 0.003, iso) * 0.5 * split);
    c = mix(c, lift(c, 0.1), smoothstep(0.6, 0.8, fbm(x * 0.3 + 5, y * 0.3 + 50, SIZE)) * 0.5);
    const g = hash(x * 2.3, y * 1.9);
    if (g > 0.86) c = mix(c, lift(p.a, 0.32), 0.32);
    else if (g < 0.1) c = shade(c, 0.86);
    const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
    if (edge > 3.2 && edge < 4.6) {
      const worn = smoothstep(0.35, 0.7, fbm(x * 0.9 + 3, y * 0.9 + 77, SIZE));
      c = mix(c, [214, 174, 66], 0.62 * worn);
    }
    for (const [px, py, rx, ry] of [[84, 168, 10, 6], [40, 108, 7.5, 4.6]] as const) {
      const d = Math.hypot((x - px) / rx, (y - py) / ry);
      if (d < 1.15) {
        const sky = mix([88, 104, 150], [128, 146, 192], smoothstep(1, 0, d) * (0.5 + noise(x * 0.9, y * 0.9, SIZE) * 0.5));
        c = mix(c, sky, smoothstep(1.15, 0.9, d) * 0.72);
      }
    }
    for (const [dx0, dy0] of [[30, 152], [82, 50]] as const) {
      const dx = x - dx0;
      const dy = y - dy0;
      const d = Math.hypot(dx, dy);
      if (d > 9) continue;
      if (d < 3.6) {
        c = [44, 46, 56];
        if (Math.abs(dx) < 0.45 || Math.abs(dy) < 0.45 || Math.abs(d - 2.2) < 0.35) c = [126, 130, 142];
      } else if (d < 4.8) {
        c = mix([128, 132, 144], [178, 182, 194], smoothstep(-3, 3, dx - dy));
      } else {
        // The ring of grime where water stands round a drain.
        c = mix(c, shade(c, 0.86), smoothstep(9, 5, d) * 0.6);
      }
    }
    return c;
  },

  // Toy Room: a soft playmat with a road printed round it, on a floor of
  // honey floorboards.
  blocks: (x, y, p, tray) => {
    if (!tray) return floorboards(x, y, p);
    let c = mix(p.a, p.b, smoothstep(0.3, 0.8, fbm(x * 0.35, y * 0.35, SIZE)) * 0.35);
    // The pile of the carpet: two fine scales, low contrast.
    const pile = noise(x * 1.6, y * 1.6, SIZE) * 0.6 + hash(x * 3.1, y * 2.7) * 0.4;
    c = mix(shade(c, 0.93), lift(c, 0.06), pile);
    const edge = Math.min(x - RIM, TRAY_W - RIM - x, y - RIM, TRAY_H - RIM - y);
    if (edge < 5) {
      // The bound edge of the mat, with a running stitch along it.
      c = mix(c, shade(p.b, 0.78), 0.75);
      if (edge > 2 && edge < 2.9 && (x + y) % 4 < 2) c = lift(c, 0.4);
      return c;
    }
    /*
      A printed road loop, round the outside of the mat so the middle —
      where the dice land — is plain pile. Printed, so it is a tint on the
      carpet rather than a slab of grey, with dashes down the middle and
      a zebra crossing on one side.
    */
    const cx = TRAY_W / 2;
    const cy = TRAY_H / 2;
    const sd = roundRect(x - cx, y - cy, 33, 78, 18);
    if (Math.abs(sd) < 5.4) {
      const ink = 0.62;
      let road = mix(c, [118, 124, 134], ink);
      if (Math.abs(sd) > 4.6) road = mix(road, [238, 236, 226], 0.55);
      const vertical = Math.abs(x - cx) * 78 > Math.abs(y - cy) * 33;
      const along = vertical ? y : x;
      if (Math.abs(sd) < 0.6 && (((along % 9) + 9) % 9) < 4.5) road = mix(road, [244, 238, 210], 0.7);
      if (x < cx && Math.abs(y - cy) < 7 && Math.abs(sd) < 4.4 && (((y % 3) + 3) % 3) < 1.5) {
        road = mix(road, [240, 238, 230], 0.65);
      }
      return road;
    }
    // Printed trees in the four corners inside the loop.
    for (const [tx, ty] of [[cx - 17, cy - 58], [cx + 17, cy - 58], [cx - 17, cy + 58], [cx + 17, cy + 58]] as const) {
      const d = Math.hypot(x - tx, y - ty);
      if (d < 5.2) {
        c = mix(c, d < 1.2 ? [150, 108, 72] : [96, 160, 104], 0.5);
        if (d > 3.8) c = shade(c, 0.9);
      }
    }
    return c;
  },
};

/**
 * Paint a surface.
 *
 * `wUnits` x `hUnits` is the picture in the painters' OWN coordinates,
 * where 20 units is one world unit — the density they were written at
 * and the one every feature size in them is tuned to (a 26-unit crystal
 * lattice, a 16-unit flagstone). `density` then decides how many real
 * texels each of those units gets, so the picture can be drawn finer
 * without a single painter changing what it draws.
 */
/**
 * Which surfaces also paint a height and a glow, and so carry a bump map
 * and an emissive map beside their colour (see SIDE). Only these; every
 * other painter is drawn exactly as it was, at exactly its old cost.
 */
const EXTRAS: Partial<Record<ArenaStructure, { bump: boolean; glow: boolean }>> = {
  // Coin shop (14 Dec 2026): the Construction Site's slab is troweled smooth, the steel mesh lies a hand lower where the pour stops, and the datum nail stands a hair proud; nothing glows.
  blockFormwork: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Swimming Pool's mosaic tiles stand a hair proud of their joints, and so do the pavers outside; nothing glows.
  poolCoping: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Ice Rink's ice is scored by skates and has shaved snow along the foot of the boards; the matting outside is studded, a joint between its tiles; nothing glows.
  dasherBoard: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Hedge Maze's setts stand a hair proud of their joints and the mosaic lies flat among them; the gravel outside is raked; nothing glows.
  boxHedge: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Arcade's carpet has a pile, its lines are woven a hair lower, its floor lamps stand a hair proud and are lamps, and the lines are drawn as if in light: it glows, faintly.
  cabinetRow: { bump: true, glow: true },
  // Coin shop (14 Dec 2026): the Bowling Alley's carpet has a pile, its shapes are woven a hair lower, and the round of lane wood has a joint between every board and brass round it; nothing glows.
  laneWood: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Skate Park's floor is sawn into slabs, its paint stands a coat proud and it turns up at the foot of the walls; the slabs of the paths outside have joints between; nothing glows.
  quarterPipe: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Train Station's bricks stand a hair proud of their joints, the band at the platform's edge is studded and the engine in the middle is brass let in; nothing glows.
  paintedIron: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Bakery's counter has a glue line round every block, a groove routed round it and a brass ring let into it; the tiles outside have grout between; nothing glows.
  glassCase: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Aquarium's tiles stand a hair proud of their joints, and the rippled light the tanks throw on them is light: it glows.
  tankGlass: { bump: true, glow: true },
  // Coin shop (14 Dec 2026): Mini Golf's brick kerb stands proud of the felt with a joint between every brick; the paving outside is stones with joints between; nothing glows.
  brickKerb: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Campsite's blanket has a stitched hem, a fringe and a patch sewn on; the stones outside stand up off the moss; nothing glows.
  logFence: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Treehouse's boards have a seam between every ring and a rope laid on them; the leaves outside lie in layers; nothing glows.
  plankRailing: { bump: true, glow: false },
  // Coin shop (14 Dec 2026): the Speedway's rumble strip stands proud of the tarmac and its paint a coat proud; nothing glows.
  tireBarrier: { bump: true, glow: false },
  // Big Top & Boardwalk (13 Dec 2026): the Seaside Fair's herringbone has a seam between every board; nothing glows.
  pierRail: { bump: true, glow: false },
  // Big Top & Boardwalk (13 Dec 2026): the Big Top's painted rings stand a coat of paint proud of the sawdust; nothing glows.
  ringKerb: { bump: true, glow: false },
  dryStone: { bump: true, glow: false },
  // Shield & Scale (13 Dec 2026): Dragon's Peak's slate is cleft in plates with cracks between; nothing glows.
  hoardRock: { bump: true, glow: false },
  // Shield & Scale (11 Dec 2026): the Jousting Field's divots and chalk are relief; nothing glows.
  listsFence: { bump: true, glow: false },
  snowFence: { bump: true, glow: false },
  adobe: { bump: true, glow: false },
  basalt: { bump: true, glow: true },
  logPile: { bump: true, glow: false },
  iceBlocks: { bump: true, glow: true },
  stalagmite: { bump: true, glow: true },
  cloudBalustrade: { bump: true, glow: false },
  airlock: { bump: true, glow: false },
  // Season 2 (21 Oct 2026): the carved sun is relief; the moonflowers glow.
  sunstone: { bump: true, glow: false },
  lanternWall: { bump: true, glow: true },
  // Sugar & Snow (8 Nov 2026): the icing stands proud; the lamplight glows.
  icedBiscuit: { bump: true, glow: false },
  stringLights: { bump: true, glow: true },
  // Rumble & Rain (11 Dec 2026): Lighthouse Point's planks have gaps and nail heads; nothing glows.
  whitewash: { bump: true, glow: false },
  // Rumble & Rain (11 Dec 2026): Rainforest Falls' flagstones stand proud of their mossy joints; nothing glows.
  mossLogs: { bump: true, glow: false },
  // Wind & Wings (11 Dec 2026): the Butterfly House's tiles have joints; nothing glows.
  ironGlass: { bump: true, glow: false },
  // Bamboo & Blossom (11 Dec 2026): Panda Grove's rake lines and flat stones are relief; nothing glows.
  bambooFence: { bump: true, glow: false },
  // Bamboo & Blossom (11 Dec 2026): Lotus Pond's boards have gaps and pegs, its water has rings; nothing glows.
  lacquerRail: { bump: true, glow: false },
  slopeFence: { bump: true, glow: false },
  logWall: { bump: true, glow: false },
  hitchRail: { bump: true, glow: false },
  mineBeams: { bump: true, glow: false },
  manorStone: { bump: true, glow: false },
  railFence: { bump: true, glow: false },
  paperFence: { bump: true, glow: false },
  gearWall: { bump: true, glow: false },
  kelpRocks: { bump: true, glow: false },
  barnacleHull: { bump: true, glow: false },
};

/** A picture as a texture, filtered the way every surface here is. */
function surfaceTexture(data: Uint8Array, w: number, h: number, srgb: boolean): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, w, h);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const byte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/**
 * A picture being painted a few rows at a time.
 *
 * David, 21 Oct 2026: "I want the arenas to load much faster when you
 * click on them to view them." A floor is 224 x 408 texels and takes 35
 * to 360ms to paint on a desktop — a second on a phone — and painting it
 * in one go is what the tap used to wait for. Painted in rows between
 * frames (textureCache.ts, paintInBackground), the same picture costs
 * the same in all but blocks nothing; the board shows a quick low-detail
 * floor meanwhile and swaps the finished one in. `step` paints up to
 * `rows` more rows and says whether the picture is done; the bytes are
 * exactly what `build` produces in one go.
 */
export interface SurfaceJob {
  readonly texture: THREE.DataTexture;
  /** How many rows there are to paint. */
  readonly rows: number;
  step(rows: number): boolean;
}

function startBuild(
  structure: ArenaStructure,
  paint: SurfacePaint,
  wUnits: number,
  hUnits: number,
  density: number,
  tray: boolean,
): SurfaceJob {
  const painter = PAINTERS[structure];
  const p = { a: rgb(paint.a), b: rgb(paint.b), accent: rgb(paint.accent) };
  const w = Math.round(wUnits * density);
  const h = Math.round(hUnits * density);
  const data = new Uint8Array(w * h * 4);
  /*
    The height and glow are kept at one texel per painter unit — half the
    colour's resolution on the tray. A bump that soft still rakes, and a
    glow is SUPPOSED to be soft; at full size the pair would add three
    quarters of a megabyte to every glowing floor for nothing visible.
  */
  const extra = EXTRAS[structure];
  const step = Math.max(1, Math.round(density));
  const ew = Math.ceil(w / step);
  const eh = Math.ceil(h / step);
  const bump = extra?.bump ? new Uint8Array(ew * eh * 4) : null;
  const glow = extra?.glow ? new Uint8Array(ew * eh * 4) : null;
  const texture = surfaceTexture(data, w, h, true);
  /*
    Carried on the colour texture rather than returned beside it, so the
    one cache entry (textureCache.ts) holds all three and they cannot be
    painted from different colours or evicted separately.
  */
  texture.userData.bump = bump ? surfaceTexture(bump, ew, eh, false) : null;
  texture.userData.glow = glow ? surfaceTexture(glow, ew, eh, true) : null;
  let y = 0;
  const paintRow = () => {
    for (let x = 0; x < w; x++) {
      SIDE.h = 0.5;
      SIDE.g = 0;
      const c = painter(x / density, y / density, p, tray);
      const i = (y * w + x) * 4;
      data[i] = byte(c[0]);
      data[i + 1] = byte(c[1]);
      data[i + 2] = byte(c[2]);
      data[i + 3] = 255;
      if ((bump || glow) && x % step === 0 && y % step === 0) {
        const j = ((y / step) * ew + x / step) * 4;
        if (bump) {
          const v = byte(SIDE.h * 255);
          bump[j] = v;
          bump[j + 1] = v;
          bump[j + 2] = v;
          bump[j + 3] = 255;
        }
        if (glow) {
          glow[j] = byte(SIDE.gr * SIDE.g);
          glow[j + 1] = byte(SIDE.gg * SIDE.g);
          glow[j + 2] = byte(SIDE.gb * SIDE.g);
          glow[j + 3] = 255;
        }
      }
    }
  };
  return {
    texture,
    rows: h,
    step(rows: number): boolean {
      const end = Math.min(h, y + rows);
      for (; y < end; y++) paintRow();
      if (y < h) return false;
      // Painted after the texture was made: tell the GPU to read it again.
      texture.needsUpdate = true;
      for (const m of [texture.userData.bump, texture.userData.glow]) if (m) m.needsUpdate = true;
      return true;
    },
  };
}

/**
 * The stand-in's resolution, as a fraction of the real one: a quarter
 * the texels each way, a sixteenth of the work, soft but the right
 * colours. On screen for well under a second.
 */
export const QUICK_DENSITY = 0.25;

/** The relief and glow painted alongside a surface, where it has them. */
export function surfaceExtras(t: THREE.Texture): {
  bump: THREE.DataTexture | null;
  glow: THREE.DataTexture | null;
} {
  return { bump: t.userData.bump ?? null, glow: t.userData.glow ?? null };
}

/** Both of a surface's maps, laid down the way its colour is. */
function matchExtras(t: THREE.DataTexture): void {
  for (const m of [t.userData.bump, t.userData.glow] as (THREE.DataTexture | null)[]) {
    if (!m) continue;
    m.wrapS = t.wrapS;
    m.wrapT = t.wrapT;
    m.repeat.copy(t.repeat);
    m.anisotropy = t.anisotropy;
  }
}

/** The tray floor: what the dice roll on. */
export function createTraySurface(
  structure: ArenaStructure,
  paint: SurfacePaint,
  world: [number, number],
  density = TRAY_DENSITY,
): THREE.DataTexture {
  const job = startTraySurface(structure, paint, world, density);
  job.step(job.rows);
  return job.texture;
}

/** The tray floor, to be painted in rows — see SurfaceJob. */
export function startTraySurface(
  structure: ArenaStructure,
  paint: SurfacePaint,
  world: [number, number],
  density = TRAY_DENSITY,
): SurfaceJob {
  /*
    ONE PICTURE, the shape of the tray.

    Marc, 27 Aug 2026: "make the floor of every arena one continuous
    picture and design because you can see the line in the middle where
    it's cut."

    There was a line, and this is where it came from. The floor was a
    square 128x128 picture laid down with `repeat` set to the tray's size
    over 6.4 world units — [0.875, 1.594]. Across the tray that is less
    than one copy, so nothing shows; DOWN it the picture runs out at 1.0
    and starts again from the top, and the join is a hard horizontal cut
    about six-tenths of the way along the floor. Every arena had it, in
    the same place, right where the dice land.

    A square picture cannot cover a 5.6 x 10.2 tray without either
    repeating or being stretched out of shape. So it is not square any
    more: the painter is asked for a picture of the tray's own
    proportions and it is laid down once, at repeat [1, 1]. No join, and
    nothing stretched, because the texels stay square in world space.
  */
  const job = startBuild(
    structure,
    paint,
    world[0] * UNITS_PER_WORLD,
    world[1] * UNITS_PER_WORLD,
    density,
    true,
  );
  const t = job.texture;
  // It covers the floor exactly once, so there is nothing to wrap, and
  // clamping stops the filter reaching round to the opposite edge.
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(1, 1);
  /*
    The camera looks down the tray at a 17-degree tilt (cameraFit.ts), so
    the far half of the floor is squashed hard in one direction and not
    the other. That is exactly the case ordinary mipmapping handles
    badly: it picks one level for both axes, so the far end blurs along
    its length to avoid aliasing across it. Anisotropic filtering samples
    the two axes separately and is the fix. Eight is a request, not a
    promise — three.js clamps it to whatever the device can do.
  */
  t.anisotropy = 8;
  matchExtras(t);
  return job;
}

/** The ground outside the tray, out to the edge of the frame. */
export function createGroundSurface(
  structure: ArenaStructure,
  paint: SurfacePaint,
  repeat: number,
  density = 1,
): THREE.DataTexture {
  const job = startGroundSurface(structure, paint, repeat, density);
  job.step(job.rows);
  return job.texture;
}

/** The ground, to be painted in rows — see SurfaceJob. */
export function startGroundSurface(
  structure: ArenaStructure,
  paint: SurfacePaint,
  repeat: number,
  density = 1,
): SurfaceJob {
  /*
    The ground still tiles, and that is right. It reaches 26 world units
    where the tray reaches ten, it is mostly behind scenery, and one
    picture that size would be either enormous to paint or blurred to
    nothing. Its painters wrap at SIZE, so its joins really are seamless
    — which is what the tray's could never be at repeat 1.594.
  */
  const job = startBuild(structure, paint, SIZE, SIZE, density, false);
  const t = job.texture;
  t.repeat.set(repeat, repeat);
  matchExtras(t);
  return job;
}

/** Test-only: the painters, so a suite can measure what they produce. */
export function surfacePixels(
  structure: ArenaStructure,
  paint: SurfacePaint,
  tray = true,
): number[] {
  const painter = PAINTERS[structure];
  const p = { a: rgb(paint.a), b: rgb(paint.b), accent: rgb(paint.accent) };
  const out: number[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const c = painter(x, y, p, tray);
      out.push(
        Math.max(0, Math.min(255, Math.round(c[0]))),
        Math.max(0, Math.min(255, Math.round(c[1]))),
        Math.max(0, Math.min(255, Math.round(c[2]))),
      );
    }
  }
  return out;
}

