// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * KNIGHT: the level 12 Gold die of the season "Shield & Scale"
 * (docs/seasons-3-to-8.md, built 13 Dec 2026).
 *
 * A SUIT OF ARMOR, ON A DIE. The shell is polished steel, made the way
 * the shoulder of a suit of armor is made: curved plates laid one over
 * the next like roof tiles, from two opposite corners of the die down
 * to its waist. Every plate has a bright lip where it ends, a shadow
 * under that lip on the plate below, a narrow streak of light along
 * its back (narrow is what says POLISHED; a wide one is satin), and a
 * row of rivets. Round the waist, where the two sets of plates meet,
 * runs a belt of antique gold with raised rims, and where the belt
 * crosses each side it carries a golden fleur-de-lis, the crest: one a
 * side, in the corner of the side, where there is the most room, and
 * as big as the corner allows, because a die on a phone is the size of
 * a fingertip.
 *
 * ALL OF IT IS DRAWN ON THE DIE AND NOT ON ITS SIDES. The plates and
 * the belt are rings round the die's long diagonal (the line from one
 * corner through the middle to the corner opposite), so each one turns
 * every edge it meets as one line. The belt is the curve the seam of
 * a tennis ball follows, swung out toward a corner of each side so it
 * never runs under a color sticker.
 *
 * THE LIGHT IS PAINTED. The dice are drawn unlit, so a plate that is
 * to look raised needs its own lit lip and its own shadow, and all of
 * them agree on where the light is: one direction in space.
 *
 * NOTHING HERE HAS AN UP. A die comes to rest on any side; the crest
 * points into its corner whichever way the side lies. The one place a
 * die has an up is its shelf card: see paintKnightCard.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. Steel is grey and nowhere
 * near a face. The gold is a dark ANTIQUE gold, well short of Yellow
 * and of Orange (the nearest any color here comes to a face is ΔLab
 * 41; the bar is 12). tests/diceKnight.test.ts reads every hex written
 * in this file.
 *
 * What makes the steel flash while a die rolls and the belt shine once
 * round where it lands is knightGlow.ts, which lights the shell on the
 * GPU. It asks `knightGoldAt` below where the gold is, the same
 * function the paint draws it from, so the shine cannot sit beside the
 * belt.
 */

/** The tools of patterns.ts a painter in its own file is handed. */
export interface PaintKit {
  /** A sheet position to the point on the cube, -32..32 on each axis. */
  sheetToCube: typeof sheetToCube;
  /** Which side a cube point is on, in three.js face order. */
  cubeFace: typeof cubeFace;
  /** Each side's normal and its u and v axes. */
  FACE_FRAMES: typeof FACE_FRAMES;
  /** Value noise of the point in space: seamless over every edge. */
  cubeNoise: typeof cubeNoise;
  StickerSheet: typeof StickerSheet;
  scatterStickers: typeof scatterStickers;
  STICKER_FRACTION: number;
}

type Rgb = [number, number, number];
type V3 = readonly [number, number, number];
const SIZE = 64;
const H = SIZE / 2;
const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** A clamped blend. Unrounded: the painter rounds once, at the end. */
const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const bump = (x: number, width: number) => Math.exp(-(x * x) / (width * width));

// Colors parsed ONCE: the painter runs 4,096 times a side.
/** Brushed steel, the shell color the plan gives. */
const BODY = rgb('#7d8794');
/** Steel in the light, and the glint on a lip or a rivet. */
const LIGHT = rgb('#dfe6ee');
const HOT = rgb('#f7fafc');
/** Steel turned from the light, and the dark under a lip. */
const SHADE = rgb('#4c5560');
const DEEP = rgb('#23282f');
/** The plan's antique gold; the same in the light, turned from it, and the dark line round it. */
const GOLD = rgb('#b08a3a');
const GOLD_LIGHT = rgb('#e2c377');
const GOLD_HOT = rgb('#f4e3ae');
const GOLD_SHADE = rgb('#6e5320');
const BRONZE = rgb('#3d2c10');
/**
 * The plate at the waist, under the belt: steel blued nearly black, as
 * the ground of a decorated suit was, so the gold on it is gold on
 * dark and is seen. The same in the light, and turned from it.
 */
const BLUED = rgb('#3a4254');
const BLUED_LIGHT = rgb('#8794ac');
const BLUED_SHADE = rgb('#1f2531');
/** The collar round each color sticker: gunmetal, far from every face. */
const COLLAR = rgb('#2b3038');
/** The field of the shelf card's shield. */
const FIELD = rgb('#28303f');

const INV2 = 1 / Math.sqrt(2);
const INV3 = 1 / Math.sqrt(3);
const INV6 = 1 / Math.sqrt(6);
/** A plane across the long diagonal slopes this much along a side: turns its value into texels across the side. */
const SLOPE = Math.sqrt(2 / 3);

/**
 * How far the belt swings out of the flat hexagon round the die's
 * waist, toward a corner of each side. Flat, it would cross each side
 * 22.6 texels from the middle, under the sticker; at 0.095 it is 27.5
 * out along the side's diagonal, its inner rim tucked behind the
 * sticker's collar, which leaves the whole corner outside it for the
 * crest.
 */
const SWING = 0.095;
/** Half the belt's width, in texels across the side. */
export const BELT_HALF = 3.8;
/**
 * Where the plates end, in texels from the belt across a side: the lip
 * of each plate, counted from the waist toward a corner of the die.
 * Past the last is the cap plate on the corner itself.
 */
export const KNIGHT_LIPS: readonly number[] = [15.5, 27, 38.5, 50];
const LIPS = KNIGHT_LIPS;
/** Where the light is: one direction in space, for every lip, rivet, rim and petal. */
const SUN: V3 = (() => {
  const v = [-0.5, 0.75, 0.45];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();

/** Where a point of the die is against the belt and the plates. */
export interface KnightBelt {
  /** The belt's own measure: nought on its middle line, rising toward the +++ corner. */
  g: number;
  /** Texels from the belt's middle line, across the side the point is on. */
  off: number;
  /** Texels from the belt for the plates: the same measure on both sides of every edge. */
  q: number;
  /** Where round the die's long diagonal the point is, -PI..PI. */
  phi: number;
}

/**
 * The belt and the plates at a point of the die. The tennis-ball seam
 * of patterns.ts (seamAt), written out here because that one is not
 * exported: a plane across the long diagonal, swung three times up and
 * three times down as it goes round.
 */
export function knightBeltAt(P: readonly number[]): KnightBelt {
  const a = (P[0] - P[1]) * INV2;
  const b = (P[0] + P[1] - 2 * P[2]) * INV6;
  const h = (P[0] + P[1] + P[2]) * INV3;
  const r2 = Math.max(1e-6, a * a + b * b);
  // f = r sin(3 phi), written in a and b so its slope comes easily.
  const num = 3 * a * a * b - b * b * b;
  const fa = ((6 * a * b * r2 - num * 2 * a) / (r2 * r2)) * SWING;
  const fb = (((3 * a * a - 3 * b * b) * r2 - num * 2 * b) / (r2 * r2)) * SWING;
  const g = h + (SWING * num) / r2;
  // The slope of g along the side the point is on: the side's own axis dropped.
  const ax = Math.abs(P[0]);
  const ay = Math.abs(P[1]);
  const az = Math.abs(P[2]);
  const gx = ax >= ay && ax >= az ? 0 : INV3 + fa * INV2 + fb * INV6;
  const gy = ay > ax && ay >= az ? 0 : INV3 - fa * INV2 + fb * INV6;
  const gz = az > ax && az > ay ? 0 : INV3 - 2 * fb * INV6;
  return { g, off: g / Math.max(1e-6, Math.hypot(gx, gy, gz)), q: g / SLOPE, phi: Math.atan2(b, a) };
}

/** Which side a point is on, 0..5 as +X -X +Y -Y +Z -Z: the axis it is furthest along. */
function sideOf(P: readonly number[]): number {
  const ax = Math.abs(P[0]);
  const ay = Math.abs(P[1]);
  const az = Math.abs(P[2]);
  if (ax >= ay && ax >= az) return P[0] >= 0 ? 0 : 1;
  if (ay >= az) return P[1] >= 0 ? 2 : 3;
  return P[2] >= 0 ? 4 : 5;
}

/** One side as the crest sees it. */
interface Side {
  /** Its outward normal. */
  n: V3;
  /** Along the side toward the corner the belt cuts across: the way the crest points. */
  up: V3;
  /** Across the crest. */
  across: V3;
  /** The light, as it falls along this side. */
  sun: V3;
}
const SIDES: readonly Side[] = [0, 1, 2, 3, 4, 5].map((f) => {
  const axis = f >> 1;
  const s = f % 2 === 0 ? 1 : -1;
  const n = [0, 0, 0];
  n[axis] = s;
  // The belt cuts the corner where the other two axes run AGAINST this side's own.
  const up = [-s * INV2, -s * INV2, -s * INV2];
  up[axis] = 0;
  const across = [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]];
  const sun = [0, 1, 2].map((i) => (i === axis ? 0 : SUN[i]));
  const l = Math.hypot(sun[0], sun[1], sun[2]);
  return { n: n as unknown as V3, up: up as unknown as V3, across: across as unknown as V3, sun: [sun[0] / l, sun[1] / l, sun[2] / l] as const };
});

/** How far out along a side's diagonal the crest's middle sits, in texels from the middle of the side. */
const CREST_OUT = 29.9;
/**
 * The crest's size: 1 is sixteen texels from foot to tip. At 1.02 its
 * tie lies on the belt, its three petals fill the corner outside the
 * belt, and its feet are behind the sticker's collar.
 */
const CREST_SCALE = 1.02;

/** How much fatter than drawn the crest's strokes are on the die, in texels. */
const CREST_BOLD = 0.55;

/** How far a point is from the piece of line a-b. */
function toSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const ex = bx - ax;
  const ey = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
  return Math.hypot(x - ax - ex * t, y - ay - ey * t);
}

/** A petal with a point at each end: how far outside it (x, y) is, for one running from y0 up to y1. */
function leaf(x: number, y: number, y0: number, y1: number, wide: number, lean: number): number {
  const s = (y - y0) / (y1 - y0);
  if (s <= 0) return Math.hypot(x, y - y0);
  if (s >= 1) return Math.hypot(x, y - y1);
  // Fattest a little below the middle, drawn in to a point at the tip.
  const w = wide * Math.pow(4 * s * (1 - s), 0.7) * (1 + lean * (0.5 - s));
  return Math.abs(x) - w;
}

/**
 * A FLEUR-DE-LIS, as how far outside it a point is (under nought:
 * inside), in its own frame: `y` up toward its tip, `x` across, about
 * sixteen units from foot to tip and as many across. The middle petal
 * is a spear standing straight; the two side petals rise beside it,
 * with a gap between, and curl over and out, each ending in a bud; a
 * band ties the three; below the band each has a short foot. Drawn from pieces with soft joins rather than
 * a bitmap, so it can be asked for at any size.
 */
export function fleurAt(x: number, y: number): number {
  const ox = Math.abs(x);
  // The middle petal, a spear, and its foot below the tie.
  let d = leaf(x, y, -1.4, 8.7, 1.55, 0.5);
  d = Math.min(d, leaf(x, y, -7.4, -2.6, 1.3, -0.4));
  // A side petal: a stem that rises from the tie leaning out, then
  // curls over and down on the outside, thinning, and ends in a bud.
  d = Math.min(d, toSegment(ox, y, 2.3, -1.5, 4.1, 3.0) - 0.85);
  const px = ox - 6.0;
  const py = y - 2.8;
  const turn = Math.atan2(py, px);
  // From straight in (PI) over the top to down and out (-0.9).
  if (turn > -0.9) d = Math.min(d, Math.abs(Math.hypot(px, py) - 1.9) - (0.6 + 0.36 * Math.min(1, (turn + 0.9) / 2.4)));
  d = Math.min(d, Math.hypot(ox - 7.25, y - 1.3) - 1.2);
  // Its foot, splayed out below the tie.
  d = Math.min(d, toSegment(ox, y, 1.5, -3.2, 4.4, -6.0) - 0.95);
  d = Math.min(d, Math.hypot(ox - 4.6, y + 6.2) - 1.25);
  // The tie.
  d = Math.min(d, Math.max(ox - 3.5, Math.abs(y + 2.3) - 0.95));
  return d;
}

/** How far outside the crest of its own side a point is, in texels. */
function crestAt(P: readonly number[], S: Side): number {
  const rx = P[0] - (S.n[0] * H + S.up[0] * CREST_OUT);
  const ry = P[1] - (S.n[1] * H + S.up[1] * CREST_OUT);
  const rz = P[2] - (S.n[2] * H + S.up[2] * CREST_OUT);
  const lx = rx * S.across[0] + ry * S.across[1] + rz * S.across[2];
  const ly = rx * S.up[0] + ry * S.up[1] + rz * S.up[2];
  if (Math.abs(lx) > 12 || Math.abs(ly) > 12) return 9;
  // Drawn BOLD: half a texel fatter all round than the fleur of the
  // shelf card, or its thinnest strokes are all outline and no gold.
  return fleurAt(lx / CREST_SCALE, ly / CREST_SCALE) * CREST_SCALE - CREST_BOLD;
}

/** The gold at a point of the die. */
export interface KnightGold {
  /** Texels outside the gold (the belt and the crests together); under nought, inside it. */
  d: number;
  /** Texels outside the belt alone, and outside this side's crest alone. */
  band: number;
  crest: number;
  /** Texels from the belt's middle line. */
  off: number;
  /** Where round the die the point is, -PI..PI: what the shine runs along. */
  phi: number;
}

/**
 * Where the gold is: the belt, and on each side the crest it carries.
 * The paint and the shine on it (knightGlow.ts) are both drawn from
 * this, so they cannot disagree.
 */
export function knightGoldAt(P: readonly number[]): KnightGold {
  const belt = knightBeltAt(P);
  const band = Math.abs(belt.off) - BELT_HALF;
  const crest = crestAt(P, SIDES[sideOf(P)]);
  return { d: Math.min(band, crest), band, crest, off: belt.off, phi: belt.phi };
}

/**
 * How much of a texel the gold itself covers, 0..1: the fill of the
 * belt and of the crest, and not the dark lines drawn round them (the
 * crest's is drawn across the belt).
 */
export function goldCover(gold: KnightGold): number {
  const band = smoothstep(0, -0.7, gold.band) * (1 - smoothstep(1.0, 0.25, gold.crest) * 0.92);
  return Math.max(band, smoothstep(0, -0.7, gold.crest));
}

/** A whole-number hash, 0..1: the same answer on every phone. */
function hash(n: number): number {
  let h = Math.imul(n | 0, 0x9e3779b1) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
/** Smooth noise along a line: the brush marks, which run along the plates. */
function streak(x: number): number {
  const i = Math.floor(x);
  const t = x - i;
  const k = t * t * (3 - 2 * t);
  return hash(i) + (hash(i + 1) - hash(i)) * k;
}

/** A rivet's dome, in texels. */
export const KNIGHT_RIVET = 2.4;
const RIVET = KNIGHT_RIVET;
/** How far in from a plate's lip its rivets sit. */
const RIVET_IN = 4.6;

/**
 * The point of the die's surface that is `q` texels from the belt
 * (signed: toward one corner or the other) at the angle `phi` round the
 * long diagonal. Found by halving: the further up the diagonal, the
 * further from the belt.
 */
export function knightOnDie(q: number, phi: number): V3 {
  const dx = Math.cos(phi) * INV2 + Math.sin(phi) * INV6;
  const dy = -Math.cos(phi) * INV2 + Math.sin(phi) * INV6;
  const dz = -2 * Math.sin(phi) * INV6;
  const at = (h: number): V3 => {
    let rho = Infinity;
    for (const c of [dx, dy, dz]) {
      if (Math.abs(c) < 1e-9) continue;
      rho = Math.min(rho, (H * Math.sign(c) - h * INV3) / c);
    }
    return [h * INV3 + dx * rho, h * INV3 + dy * rho, h * INV3 + dz * rho];
  };
  let lo = -55;
  let hi = 55;
  for (let n = 0; n < 40; n++) {
    const mid = (lo + hi) / 2;
    if (knightBeltAt(at(mid)).q < q) lo = mid;
    else hi = mid;
  }
  return at((lo + hi) / 2);
}

/**
 * A die's worth of rivets: where each one's middle is, given where the
 * sticker's collar ends (texels from the middle of a side). Worked out
 * once, the first time a painter is made.
 */
export function knightRivets(collar: number): V3[] {
  const out: V3[] = [];
  const keep = (C: V3) => {
    // None under a sticker or its collar, and none on the gold.
    const S = SIDES[sideOf(C)];
    const along = C[0] * S.n[0] + C[1] * S.n[1] + C[2] * S.n[2];
    const fromMiddle = Math.sqrt(Math.max(0, C[0] * C[0] + C[1] * C[1] + C[2] * C[2] - along * along));
    if (fromMiddle < collar + RIVET + 1.2) return;
    if (knightGoldAt(C).d < RIVET + 2.2) return;
    // None on an edge of the die: the edge is rounded off, and half a rivet is a smudge.
    const m = [Math.abs(C[0]), Math.abs(C[1]), Math.abs(C[2])].sort((p, r) => r - p);
    if (m[1] > H - RIVET - 0.8) return;
    // None crowding another: near the two corners the rows close up.
    if (out.some((D) => Math.hypot(C[0] - D[0], C[1] - D[1], C[2] - D[2]) < RIVET * 2 + 0.9)) return;
    out.push(C);
  };
  for (const s of [1, -1]) {
    LIPS.forEach((lip, k) => {
      // Every 15 degrees round the die, each row set half a step from the row below.
      for (let n = 0; n < 24; n++) keep(knightOnDie(s * (lip + RIVET_IN), ((n + (k % 2) * 0.5) / 24) * Math.PI * 2 + 0.06));
    });
  }
  return out;
}

export function makeKnightPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const r0 = kit.STICKER_FRACTION * SIZE;
  /** The collar round a sticker: its dark channel, and the raised lip outside that. */
  const CHANNEL = r0 + 2.6;
  const COLLAR_OUT = r0 + 4.4;
  let rivets: V3[] | null = null;
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const S = SIDES[sideOf(P)];
    const belt = knightBeltAt(P);
    const qa = Math.abs(belt.q);
    rivets ??= knightRivets(COLLAR_OUT);

    // THE STEEL. `v` is how light it is: nought the shell color, +1 full
    // light, -1 full shade.
    // The plate this texel is on: from its own lip (toward the belt) to
    // the lip of the plate above, which lies over it.
    let k = 0;
    while (k < LIPS.length && qa >= LIPS[k]) k++;
    const lipBelow = k === 0 ? BELT_HALF : LIPS[k - 1];
    const lipAbove = k < LIPS.length ? LIPS[k] : 72;
    const fromLip = qa - lipBelow;
    const toNext = lipAbove - qa;
    const t = fromLip / (lipAbove - lipBelow);
    // Where the light is strong on this part of the die: it comes and
    // goes round the diagonal, and a slow noise breaks the pattern.
    const lit = 0.5 + 0.5 * Math.cos(belt.phi * 3 - 0.7 + (kit.cubeNoise(P, 40) - 0.5) * 2.4);
    let v = (lit - 0.5) * 0.26;
    // The plate is a little domed: light on the back of it, falling
    // away toward the plate above.
    v += (0.42 - t) * 0.22;
    // The streak of light along its back: narrow, so it reads as polish.
    v += bump(t - 0.42, 0.11) * (0.2 + 0.62 * lit);
    // Brush marks along the plate, and the unevenness of worked steel.
    const wander = (kit.cubeNoise(P, 22) - 0.5) * 5;
    v += (streak(qa * 2.3 + wander) - 0.5) * 0.11;
    v += (kit.cubeNoise(P, 32) - 0.5) * 0.12 + (kit.cubeNoise(P, 13) - 0.5) * 0.09 + (kit.cubeNoise(P, 6) - 0.5) * 0.06;
    // The shadow the plate above throws on this one, under its lip.
    if (k < LIPS.length) v -= smoothstep(5.2, 0, toNext) * 0.62;
    // This plate's own lip: a bright bevel, and the steel rolling over behind it.
    if (k > 0) {
      v += smoothstep(0, 0.9, fromLip) * smoothstep(2.7, 1.2, fromLip) * 0.95;
      v -= bump(fromLip - 3.3, 1.1) * 0.12;
    }
    // The plate at the waist is blued; every other is bright steel.
    let px = k === 0
      ? (v >= 0 ? mix(BLUED, BLUED_LIGHT, v) : mix(BLUED, BLUED_SHADE, -v * 1.1))
      : (v >= 0 ? mix(BODY, LIGHT, v) : mix(BODY, SHADE, -v * 1.1));
    // The dark line under each lip, where one plate goes under the next.
    if (k < LIPS.length) px = mix(px, DEEP, smoothstep(1.6, 0.2, toNext) * 0.88);

    // THE RIVETS: a dome each, lit on one shoulder, dark round its foot.
    for (let n = 0; n < rivets.length; n++) {
      const C = rivets[n];
      const rx = P[0] - C[0];
      const ry = P[1] - C[1];
      const rz = P[2] - C[2];
      const d2 = rx * rx + ry * ry + rz * rz;
      if (d2 > 22) continue;
      const d = Math.sqrt(d2);
      const toSun = (rx * S.sun[0] + ry * S.sun[1] + rz * S.sun[2]) / RIVET;
      // Its shadow on the plate, thrown away from the light.
      px = mix(px, DEEP, smoothstep(RIVET + 1.5, RIVET - 0.2, d + toSun * 0.9) * 0.5);
      const dome = smoothstep(RIVET + 0.35, RIVET - 0.45, d);
      const face = toSun >= 0 ? mix(BODY, LIGHT, toSun * 1.1) : mix(BODY, SHADE, -toSun * 1.2);
      px = mix(px, face, dome);
      px = mix(px, DEEP, smoothstep(RIVET - 0.7, RIVET + 0.1, d) * dome * 0.55);
      const gx = rx - S.sun[0] * 0.75;
      const gy = ry - S.sun[1] * 0.75;
      const gz = rz - S.sun[2] * 0.75;
      px = mix(px, HOT, smoothstep(0.95, 0.25, Math.sqrt(gx * gx + gy * gy + gz * gz)));
      break;
    }

    // THE GOLD, over the steel: the belt first, and the crest on the belt.
    const gold = knightGoldAt(P);
    if (gold.d < 4.5) {
      // Toward the light from here: is the gold nearer or further? That
      // is which way this part of it faces, and where its shadow falls.
      const sunward = knightGoldAt([P[0] + S.sun[0] * 1.4, P[1] + S.sun[1] * 1.4, P[2] + S.sun[2] * 1.4]);
      // The shadow of the gold on the steel beside it.
      px = mix(px, DEEP, smoothstep(0.6, -0.6, sunward.d) * smoothstep(-0.6, 0.6, gold.d) * 0.6);
      // The metal itself: lighter where the light is strong, and worked.
      const worked = lit * 0.3 + (kit.cubeNoise(P, 9) - 0.5) * 0.3;
      // THE BELT: a dark line round it, raised rims, a channel between
      // them a shade darker, and a row of studs down the channel. It is
      // the darker, older gold of the two, so the crest shows on it.
      px = mix(px, BRONZE, smoothstep(0.9, 0.2, gold.band) * 0.9);
      if (gold.band < 0) {
        const across = Math.abs(gold.off);
        let metal = mix(GOLD, GOLD_LIGHT, worked);
        metal = mix(metal, GOLD_SHADE, smoothstep(2.6, 1.7, across) * 0.5);
        metal = mix(metal, GOLD_LIGHT, smoothstep(1.6, 0.7, across) * smoothstep(0.2, 0.8, Math.cos(gold.phi * 54)) * 0.7);
        const facing = Math.max(-1, Math.min(1, (sunward.band - gold.band) / 1.4));
        const edge = smoothstep(-2.6, -0.8, gold.band);
        metal = facing >= 0 ? mix(metal, GOLD_HOT, facing * edge * 0.9) : mix(metal, GOLD_SHADE, -facing * edge * 0.9);
        px = mix(px, metal, smoothstep(0, -0.7, gold.band));
      }
      // THE CREST: its shadow on whatever is under it, a dark line round
      // it, and bright new gold, lit on one side of every petal.
      if (gold.crest < 3) {
        px = mix(px, BRONZE, smoothstep(0.5, -0.5, sunward.crest) * smoothstep(-0.6, 0.6, gold.crest) * 0.55);
        px = mix(px, BRONZE, smoothstep(1.0, 0.25, gold.crest) * 0.92);
        if (gold.crest < 0) {
          const facing = Math.max(-1, Math.min(1, (sunward.crest - gold.crest) / 1.4));
          let metal = mix(GOLD_LIGHT, GOLD_HOT, 0.25 + worked);
          metal = facing >= 0 ? mix(metal, GOLD_HOT, facing * 0.9) : mix(metal, GOLD, -facing * 0.95);
          px = mix(px, metal, smoothstep(0, -0.7, gold.crest));
        }
      }
    }

    // LAST: the collar round the sticker. A dark channel the color sits
    // in, with a raised steel lip outside it, lit like everything else.
    const u = P[0] - S.n[0] * H;
    const w = P[1] - S.n[1] * H;
    const z = P[2] - S.n[2] * H;
    const d = Math.hypot(u, w, z);
    if (d < COLLAR_OUT + 2) {
      const toSun = d > 0 ? (u * S.sun[0] + w * S.sun[1] + z * S.sun[2]) / d : 0;
      px = mix(px, DEEP, smoothstep(COLLAR_OUT + 1.9, COLLAR_OUT + 0.2, d) * (0.3 - toSun * 0.3));
      const lip = toSun >= 0 ? mix(BODY, LIGHT, toSun * 0.95) : mix(BODY, SHADE, -toSun);
      px = mix(px, lip, smoothstep(COLLAR_OUT + 0.5, COLLAR_OUT - 0.3, d));
      px = mix(px, COLLAR, smoothstep(CHANNEL + 0.5, CHANNEL - 0.3, d));
    }
    return [Math.round(px[0]), Math.round(px[1]), Math.round(px[2])];
  };
}

/**
 * The shelf card's own touch. The card shows no sticker, so the collar
 * would be a collar round nothing: the middle gets the crest, a gold
 * fleur-de-lis on a dark shield boss with a gold rim. The card is the
 * one place a die has an up, and its first row is the top of the
 * picture, so the fleur is drawn tip up here whatever the side under
 * it is doing.
 */
export function paintKnightCard(card: number[]): void {
  const into = (i: number, c: Rgb, t: number) => {
    const k = Math.max(0, Math.min(1, t));
    for (let n = 0; n < 3; n++) card[i + n] = Math.round(card[i + n] + (c[n] - card[i + n]) * k);
  };
  const SCALE = 2.05;
  /** The light on the card comes from the top left, as it does on every other card. */
  const sx = -0.6;
  const sy = 0.8;
  const fleur = (lx: number, ly: number) => fleurAt(lx / SCALE, (ly + 0.5) / SCALE) * SCALE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 3;
      const lx = x + 0.5 - H;
      const ly = H - (y + 0.5);
      const r = Math.hypot(lx, ly);
      if (r > 25) continue;
      const toSun = r > 0 ? (lx * sx + ly * sy) / r : 0;
      // The boss: a dark field, domed, with a gold rim round it.
      into(i, DEEP, smoothstep(24.6, 23.2, r) * 0.9);
      into(i, FIELD, smoothstep(20.6, 19.8, r));
      into(i, SHADE, smoothstep(20, 6, r + toSun * 7) * 0.28);
      const rim = Math.abs(r - 21.6) - 1.5;
      into(i, toSun >= 0 ? mix(GOLD, GOLD_HOT, toSun * 0.9) : mix(GOLD, GOLD_SHADE, -toSun * 0.9), smoothstep(0.4, -0.4, rim));
      // The fleur: its shadow on the field, the dark line round it, and the gold.
      const d = fleur(lx, ly);
      if (d > 4) continue;
      const sunward = fleur(lx + sx * 1.6, ly + sy * 1.6);
      into(i, DEEP, smoothstep(0.8, -0.8, fleur(lx + sx * 2.4, ly + sy * 2.4)) * smoothstep(-0.6, 0.6, d) * 0.7);
      into(i, BRONZE, smoothstep(1.0, 0.1, d) * 0.92);
      const facing = Math.max(-1, Math.min(1, (sunward - d) / 1.6));
      const edge = smoothstep(-3.6, -0.8, d);
      let metal = mix(GOLD, GOLD_LIGHT, 0.35);
      metal = facing >= 0 ? mix(metal, GOLD_HOT, facing * edge) : mix(metal, GOLD_SHADE, -facing * edge * 0.9);
      into(i, metal, smoothstep(-0.2, -1.0, d));
    }
  }
}
