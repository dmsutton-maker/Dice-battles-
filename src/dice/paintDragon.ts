// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * DRAGON: the level 20 FREE die of the season "Shield & Scale"
 * (docs/seasons-3-to-8.md, built 13 Dec 2026).
 *
 * A DRAGON'S HIDE, ON A DIE. The shell is deep emerald, covered in big
 * overlapping scales, three to a side, laid the way roof tiles are:
 * every scale lies over the roots of the two below it. Each scale is
 * painted as a raised thing, because the dice are unlit and a flat
 * scallop is wallpaper: a dark seam where it tucks under the scale
 * above, a shadow thrown on it by that scale, a keel down its middle
 * that catches the light, and a pale lip round its tip.
 *
 * THE SCALES ARE LAID ON THE DIE, NOT ON ITS SIDES. They run in rows
 * round the four sides as one belt, twelve to a row, so a scale that
 * sits on an edge is one scale seen from both sides of it; and the
 * rows carry straight on over the top and bottom edges onto the two
 * caps, where they close in toward the middle as rings. On the
 * diagonals of a cap the rings turn a corner, and there the scales
 * meet as mirror images of each other, the way the tiles of a hipped
 * roof meet along its ridge.
 *
 * The hide is not one green. Every scale has its own colour, somewhere
 * between emerald and teal, drifting slowly across the die, so the
 * still picture already has the sheen the plan asks for. What makes it
 * SHIFT as the die turns is dragonGlow.ts, on the GPU: it asks
 * `dragonScaleAt` below which scale every texel belongs to, the same
 * function the paint draws them from, so the light cannot sit beside
 * the scale.
 *
 * NOTHING HERE HAS AN UP. The scales flow from the middle of one cap
 * to the middle of the other, and a hide is a hide any way round. The
 * one place a die has an up is its shelf card: see paintDragonCard.
 *
 * THE COLOURS KEEP CLEAR OF THE STICKERS. The shell is far darker than
 * the Green face, its lights lean to teal and to a pale mint, and the
 * rim round each sticker is nearly black, so a Green sticker sits in a
 * dark ring on a dark hide and cannot be lost in it.
 * tests/diceDragon.test.ts reads every hex written in this file.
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
type Noise = PaintKit['cubeNoise'];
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
const dot3 = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Colours parsed once: the painter runs 4,096 times a side.
/** The shell, as diceSkins.ts gives it: deep emerald. */
const BODY = rgb('#1f4a3a');
/** The seam between scales, and the shadow one throws on the next. */
const SEAM = rgb('#0a1c17');
/** A scale in the shade of its own curve, emerald and teal. */
const EMERALD_DARK = rgb('#143a2b');
const TEAL_DARK = rgb('#103843');
/** A scale in the light. */
const EMERALD = rgb('#1f6548');
const TEAL = rgb('#175e6b');
/** The keel and the tip of a scale, where the light catches it. */
const EMERALD_LIT = rgb('#4fb487');
const TEAL_LIT = rgb('#45b0b6');
/** The pale lip round the tip of every scale. */
const LIP = rgb('#b4ecd0');
/** The rim round each sticker: nearly black, with a thin bronze lip. */
const RIM = rgb('#08130f');
const RIM_LIP = rgb('#8a7446');
/** The plates of the ridge down the dragon's back: old ivory, its shaded flank, and the bright crest. */
const PLATE = rgb('#dccf9f');
const PLATE_SHADE = rgb('#9c8450');
const PLATE_CREST = rgb('#f6efd2');

// ── Where the scales are ────────────────────────────────────────────

/** Scales to a side, across. Three: under three motifs a side read as a thing, more read as a texture. */
export const DRAGON_ACROSS = 3;
/** A scale's width, and the step from one row to the next, in texels. */
const WIDE = SIZE / DRAGON_ACROSS;
const ROW = SIZE / 6;
/** Where the rows sit: no row's roots lie along an edge of the die. */
const ROW0 = ROW / 2;
/** How long a scale is from its root to its tip: it reaches over two rows and a little more. */
const LONG = ROW * 2.3;
/** Half a scale's width at its root: a hair over half the step, so two neighbours close up. */
const HALF_WIDE = (WIDE / 2) * 1.05;
/** The shape of a scale: how square its shoulders are, and how blunt its tip. */
const SHOULDER = 1.7;
const TIP = 2.3;

/** The four sides in the order the belt of scales runs round them: outward normal, and the way the belt runs. */
const BELT: readonly { n: readonly number[]; t: readonly number[] }[] = [
  { n: [0, 0, 1], t: [1, 0, 0] },
  { n: [1, 0, 0], t: [0, 0, -1] },
  { n: [0, 0, -1], t: [-1, 0, 0] },
  { n: [-1, 0, 0], t: [0, 0, 1] },
];

/**
 * What the paint and the light both need to know about one texel: the
 * scale it is on, where on that scale, and where that scale is on the
 * die. One object, written over at every call: this runs for every
 * texel of every side, and again for the light's map.
 */
export interface DragonScale {
  /** False in the few texels no scale covers (there should be none). */
  on: boolean;
  /** How far inside the scale's edge, in texels. */
  edge: number;
  /** Along the scale: 0 at its root, 1 at its tip. */
  along: number;
  /** Across the scale: 0 on its keel, 1 at its edge. */
  across: number;
  /** How deep in the shadow of the scales lying over it, 0 to 1. */
  shade: number;
  /** Which scale: its row, and its place in the row (0..11 round the belt). */
  row: number;
  column: number;
  /** Where the middle of the scale is on the die, -32..32 on each axis. */
  x: number;
  y: number;
  z: number;
}
const SCALE: DragonScale = { on: false, edge: 0, along: 0, across: 0, shade: 0, row: 0, column: 0, x: 0, y: 0, z: 0 };

/**
 * The scale at a point on the die.
 *
 * The point is read as a place on the BELT: `a` is how far round the
 * four sides it is (0..256), and `s` how far up from the middle of the
 * die, carried on over the top edge onto the cap (32..64 at its
 * middle) and over the bottom edge the same way. Both are the same
 * number on each side of every edge of the belt, and of the edges
 * between the belt and the caps, so a scale that hangs over an edge is
 * one scale. On a cap's diagonals `a` turns round and comes back,
 * which mirrors the scales there.
 */
export function dragonScaleAt(P: readonly number[]): DragonScale {
  const ax = Math.abs(P[0]);
  const az = Math.abs(P[2]);
  const k = az >= ax ? (P[2] >= 0 ? 0 : 2) : P[0] >= 0 ? 1 : 3;
  const side = BELT[k];
  const here = P[0] * side.t[0] + P[2] * side.t[2];
  const a = k * SIZE + H + here;
  const cap = H - Math.max(ax, az);
  const s = cap > 0 ? (P[1] >= 0 ? H + cap : -H - cap) : P[1];

  const out = SCALE;
  out.on = false;
  out.shade = 0;
  // The lowest row whose roots are at or above the point, and the two
  // above it: the highest lies on top, so it is asked first.
  const lowest = Math.ceil((s - ROW0) / ROW);
  for (let j = lowest + 2; j >= lowest; j--) {
    const root = ROW0 + j * ROW;
    const dy = root - s;
    const shift = (j & 1) === 0 ? 0 : WIDE / 2;
    const i = Math.round((a - shift) / WIDE);
    const dx = a - (i * WIDE + shift);
    const across = Math.pow(Math.abs(dx) / HALF_WIDE, SHOULDER);
    const along = dy / LONG;
    const f = 1 - Math.pow(along, TIP) - across;
    // How far inside the edge (outside it, under nought): the shape's
    // own measure over how fast that measure changes.
    const gx = (SHOULDER / HALF_WIDE) * Math.pow(Math.abs(dx) / HALF_WIDE, SHOULDER - 1);
    const gy = (TIP / LONG) * Math.pow(along, TIP - 1);
    const edge = f / Math.max(0.03, Math.hypot(gx, gy));
    if (f <= 0) {
      // Not on this one. If it is close by, it throws its shadow here.
      out.shade = Math.max(out.shade, smoothstep(-4.5, 0, edge));
      continue;
    }
    out.on = true;
    out.edge = edge;
    out.along = along;
    out.across = Math.abs(dx) / (HALF_WIDE * Math.pow(Math.max(0, 1 - Math.pow(along, TIP)), 1 / SHOULDER) + 1e-6);
    out.row = j;
    out.column = ((i % (DRAGON_ACROSS * 4)) + DRAGON_ACROSS * 4) % (DRAGON_ACROSS * 4);
    // The middle of the scale, as a point on the die. On the belt it
    // is folded round the sides, so both sides of an edge agree. On a
    // cap it is read in the frame of the side the texel belongs to,
    // and its mirror image across the cap's diagonal is given equal
    // weight, so the two halves of a scale that sits on the diagonal
    // agree as well.
    const mid = root - LONG * 0.55;
    const at = i * WIDE + shift;
    if (Math.abs(mid) <= H) {
      const round = ((at % (SIZE * 4)) + SIZE * 4) % (SIZE * 4);
      const kk = Math.min(3, Math.floor(round / SIZE));
      const b = BELT[kk];
      const run = round - kk * SIZE - H;
      out.x = b.n[0] * H + b.t[0] * run;
      out.y = mid;
      out.z = b.n[2] * H + b.t[2] * run;
    } else {
      const depth = Math.min(H, Math.abs(mid) - H);
      const run = Math.max(-H, Math.min(H, at - k * SIZE - H));
      const px = side.n[0] * (H - depth) + side.t[0] * run;
      const pz = side.n[2] * (H - depth) + side.t[2] * run;
      // Its mirror image in the nearer diagonal of the cap.
      const same = px * pz >= 0;
      out.x = (px + (same ? pz : -pz)) / 2;
      out.y = mid > 0 ? H : -H;
      out.z = (pz + (same ? px : -px)) / 2;
    }
    return out;
  }
  return out;
}

/**
 * How teal a scale is, 0 (emerald) to 1 (teal): a slow drift across the
 * die with every scale a little off its neighbours. Read at the middle
 * of the scale, so a scale is one colour. dragonGlow.ts starts the
 * moving sheen from the same number.
 */
export function dragonTeal(scale: DragonScale, noise: Noise): number {
  const Q = [scale.x + 53, scale.y + 17, scale.z + 29];
  const drift = noise(Q, 44);
  const own = noise([Q[0] * 1.7 + 9, Q[1] * 1.7 + 3, Q[2] * 1.7 + 41], 13);
  return smoothstep(0.3, 0.86, drift * 0.68 + own * 0.32);
}

/**
 * How far a scale is from one corner of the die to the opposite one, 0
 * to 1: what the ripple of a landing runs along (dragonGlow.ts).
 */
export function dragonCorner(scale: DragonScale): number {
  return Math.max(0, Math.min(1, 0.5 + (scale.x + scale.y + scale.z) / (6 * H)));
}

/**
 * How much of the light a texel of a scale takes, 0 to 1: all of it on
 * the keel and toward the tip, none in the seam or in the shadow of the
 * scale above. The paint lights a scale by it, and so does the sheen.
 */
export function dragonLight(scale: DragonScale): number {
  if (!scale.on) return 0;
  const dome = 1 - scale.across * scale.across;
  const out = smoothstep(0.12, 0.8, scale.along);
  return Math.max(0, dome * (0.3 + 0.7 * out) * (1 - scale.shade * 0.85) * smoothstep(0.2, 1.8, scale.edge));
}

// ── The ridge down its back ─────────────────────────────────────────

/** Plates along each of the two edges the ridge runs down, and along each cap from corner to corner. */
const EDGE_PLATES = 3;
const CAP_PLATES = 4;
/** Half the width of a plate at its widest, in texels: it has to pass between the rim of a sticker and the edge. */
const PLATE_HALF = 5.6;
/** How far from the crest a plate is looked for at all. */
export const RIDGE_REACH = PLATE_HALF + 3;
const DIAGONAL = Math.SQRT2 * H;

/** Where a texel is on the ridge: how far off its crest, and how far along the plate it is on (0 its root, 1 its point). */
export interface DragonRidge {
  off: number;
  along: number;
  /** How far inside the plate's edge, in texels; under nought, outside it. */
  edge: number;
}
const RIDGE: DragonRidge = { off: 0, along: 0, edge: 0 };

/**
 * The ridge of plates down the dragon's back, at a point on the die,
 * or null where the point is nowhere near it.
 *
 * The ridge is ONE LINE ROUND THE DIE: down one upright edge, across
 * the bottom from that corner to the opposite one, up the opposite
 * upright edge and back across the top. Along an edge the crest IS the
 * edge, so each plate is folded over it and is one plate from both
 * sides; across a cap the crest is the diagonal, so the plate is the
 * same on both sides of that. Every plate is a thorn that comes
 * to a point at both ends, and one ends and the next begins at every
 * corner the line turns, where three sides meet and nothing wide could
 * be the same from all three. The middle of each cap is under the
 * sticker.
 */
export function dragonRidgeAt(P: readonly number[]): DragonRidge | null {
  const ax = Math.abs(P[0]);
  const az = Math.abs(P[2]);
  let off: number;
  let run: number;
  if (Math.abs(P[1]) >= Math.max(ax, az)) {
    off = Math.abs(P[0] - P[2]) / Math.SQRT2;
    if (off > RIDGE_REACH) return null;
    const c = (P[0] + P[2]) / Math.SQRT2;
    run = ((P[1] > 0 ? c + DIAGONAL : DIAGONAL - c) / (2 * DIAGONAL)) * CAP_PLATES;
  } else {
    // The upright edge at (32, y, 32) runs down; the one at (-32, y, -32) runs up.
    const near = P[0] + P[2] >= 0;
    off = near ? 2 * H - P[0] - P[2] : 2 * H + P[0] + P[2];
    if (off > RIDGE_REACH) return null;
    run = ((near ? H - P[1] : H + P[1]) / SIZE) * EDGE_PLATES;
  }
  const along = Math.max(0, Math.min(1, run - Math.floor(Math.min(run, CAP_PLATES - 1e-6))));
  // A thorn: it swells quickly from its root to its widest, a fifth
  // of the way along, and tapers from there to a sharp point.
  const wide = PLATE_HALF * Math.pow(Math.min(1, along / 0.2), 0.6) * Math.pow(1 - Math.max(0, along - 0.2) / 0.8, 1.15);
  RIDGE.off = off;
  RIDGE.along = along;
  RIDGE.edge = (wide - off) * 0.92;
  return RIDGE;
}

// ── The shell ───────────────────────────────────────────────────────

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeDragonPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const rim = kit.STICKER_FRACTION * SIZE;
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const scale = dragonScaleAt(P);
    let px: Rgb = SEAM;
    if (scale.on) {
      const teal = dragonTeal(scale, kit.cubeNoise);
      const dark = mix(EMERALD_DARK, TEAL_DARK, teal);
      const mid = mix(EMERALD, TEAL, teal);
      const lit = mix(EMERALD_LIT, TEAL_LIT, teal);
      const light = dragonLight(scale);
      // The curve of the scale: dark at its shoulders and its root,
      // its own colour over the dome, bright along the keel and
      // toward the tip.
      px = mix(dark, mid, smoothstep(0.02, 0.55, light));
      px = mix(px, lit, smoothstep(0.5, 1, light) * 0.75);
      // The keel: a thin bright line down the middle of the lower
      // half, with its shadow beside it.
      const keel = smoothstep(0.3, 0.5, scale.along) * (1 - scale.shade);
      px = mix(px, lit, smoothstep(0.16, 0.03, scale.across) * keel * 0.55);
      px = mix(px, dark, smoothstep(0.1, 0.2, scale.across) * smoothstep(0.34, 0.2, scale.across) * keel * 0.35);
      // The grain of the hide: an uneven bake, finer than a scale.
      const grain = kit.cubeNoise([P[0] + 3, P[1] + 71, P[2] + 23], 7) * 0.6 + kit.cubeNoise([P[0] + 31, P[1] + 5, P[2] + 61], 3.5) * 0.4;
      px = mix(px, grain > 0.5 ? lit : SEAM, Math.abs(grain - 0.5) * 0.3);
      // The shadow of the scale above, and the seam at the edge.
      px = mix(px, SEAM, scale.shade * 0.7);
      // The pale lip round the tip: just inside the edge, on the half
      // of the scale that shows.
      const lip = smoothstep(0.5, 1.3, scale.edge) * smoothstep(3, 1.6, scale.edge) * smoothstep(0.35, 0.6, scale.along);
      px = mix(px, mix(lit, LIP, 0.6), lip * 0.8 * (1 - scale.shade * 0.7));
      px = mix(px, SEAM, smoothstep(0.9, 0.1, scale.edge) * 0.9);
    }
    // The ridge down its back lies over the scales: its shadow on
    // them first, then the plate, bright along its crest and shaded
    // down its flanks, with a dark line round it.
    const ridge = dragonRidgeAt(P);
    if (ridge) {
      px = mix(px, SEAM, smoothstep(-3, 0, ridge.edge) * 0.75);
      if (ridge.edge > 0) {
        const flank = ridge.off / PLATE_HALF;
        let plate = mix(PLATE, PLATE_SHADE, smoothstep(0.25, 1, flank) * 0.9);
        plate = mix(plate, PLATE_CREST, smoothstep(0.3, 0.05, flank) * 0.8);
        // Darker toward its root, where the plate before it lies over it.
        plate = mix(plate, PLATE_SHADE, smoothstep(0.3, 0, ridge.along) * 0.6);
        plate = mix(plate, SEAM, smoothstep(1, 0.2, ridge.edge) * 0.85);
        px = mix(px, plate, smoothstep(0, 0.6, ridge.edge));
      }
    }
    // LAST: the rim round the sticker, so its edge reads whatever lies
    // round it; and the flat dark under the sticker, which nobody sees
    // on the die and the shelf card paints its dragon on.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    px = mix(px, RIM_LIP, smoothstep(rim * 1.24, rim * 1.17, d) * smoothstep(rim * 1.06, rim * 1.13, d) * 0.85);
    px = mix(px, RIM, smoothstep(rim * 1.13, rim * 1.06, d));
    px = mix(px, BODY, smoothstep(rim * 0.98, rim * 0.9, d) * 0.55);
    return [Math.round(px[0]), Math.round(px[1]), Math.round(px[2])];
  };
}

// ── The shelf card ──────────────────────────────────────────────────

/** The card's dragon: a friendly head, seen from the side. Card pixels from the middle. */
const HEAD = rgb('#5fbf8e');
const HEAD_SHADE = rgb('#2f8560');
const THROAT = rgb('#d8e8b0');
const HORN = rgb('#e8dcb0');
const EYE = rgb('#f6f8ee');
const PUPIL = rgb('#10241c');
const PUFF = rgb('#d3d9dc');
const PUFF_SHADE = rgb('#9aa3a8');

/** How much of a card pixel a disc covers, soft at its edge. */
function disc(x: number, y: number, cx: number, cy: number, r: number): number {
  return smoothstep(r + 0.6, r - 0.6, Math.hypot(x - cx, y - cy));
}

/** How much of a card pixel a rounded stroke covers: from (ax, ay), `ra` thick, to (bx, by), `rb` thick. */
function stroke(x: number, y: number, ax: number, ay: number, bx: number, by: number, ra: number, rb: number): number {
  const ex = bx - ax;
  const ey = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
  const r = ra + (rb - ra) * t;
  return smoothstep(r + 0.6, r - 0.6, Math.hypot(x - ax - ex * t, y - ay - ey * t));
}

/**
 * The shelf card's own touch. The card shows no sticker, so the rim
 * would be a rim round nothing: the middle gets the dragon itself, the
 * storybook one, seen from the side: a long snout with a smile, a wide
 * round eye, two small horns swept back, three plates down its neck, a
 * pale throat, and a puff of smoke rising from its nose. The card is
 * also the one place a die has an up, and it is handed the side with
 * its rows upside down, so it is turned the right way first: the
 * scales hang tip down, as tiles do.
 */
export function paintDragonCard(card: number[]): void {
  for (let y = 0; y < SIZE / 2; y++) {
    for (let x = 0; x < SIZE * 3; x++) {
      const a = y * SIZE * 3 + x;
      const b = (SIZE - 1 - y) * SIZE * 3 + x;
      const t = card[a];
      card[a] = card[b];
      card[b] = t;
    }
  }
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const x = px + 0.5 - H;
      const y = py + 0.5 - H;
      const from = Math.hypot(x, y);
      if (from > 22.5) continue;
      const i = (py * SIZE + px) * 3;
      let c: Rgb = [card[i], card[i + 1], card[i + 2]];
      // Behind the head: the two horns, swept back, and the plates down the neck.
      c = mix(c, HORN, Math.max(stroke(x, y, -5, -8, -12.5, -13.5, 2, 0.4), stroke(x, y, -1.5, -9, -6.5, -16.5, 1.9, 0.4)));
      c = mix(c, HORN, Math.max(stroke(x, y, -9.5, 1, -14, -1.5, 2, 0.3), stroke(x, y, -11, 7.5, -16, 6.5, 2.1, 0.3), stroke(x, y, -11.5, 14, -16.5, 14.5, 2.1, 0.3)));
      // The neck, coming up from the bottom of the card, with its pale throat down the front.
      const neck = stroke(x, y, -4, -1, -7.5, 19, 6, 7.5);
      c = mix(c, mix(HEAD, HEAD_SHADE, smoothstep(-3, -11, x + y * 0.18) * 0.8), neck);
      c = mix(c, THROAT, stroke(x, y, -0.5, 6.5, -2.5, 19, 2.6, 3.4) * neck);
      c = mix(c, HEAD_SHADE, smoothstep(0.7, 0.2, Math.abs(((y - 7) % 4) + (y < 7 ? 4 : 0) - 2)) * stroke(x, y, -0.5, 6.5, -2.5, 19, 2.6, 3.4) * neck * 0.5);
      // The head: the skull, and the long round snout out to the right.
      const skull = disc(x, y, -1, -4, 7.6);
      const snout = stroke(x, y, 2, -1.5, 11.5, 0.5, 5.4, 4.2);
      const head = Math.max(skull, snout);
      // Lit from above: paler along the top of the head, shaded under the jaw.
      const under = smoothstep(-1, 5.5, y - 0.12 * x);
      c = mix(c, mix(HEAD, HEAD_SHADE, under * 0.75), head);
      // The smile, the nostril and the brow.
      c = mix(c, PUPIL, stroke(x, y, 4.5, 2.6, 13, 2.2, 0.55, 0.55) * head * 0.85);
      c = mix(c, PUPIL, stroke(x, y, 4.5, 2.6, 3.2, 1.2, 0.55, 0.55) * head * 0.85);
      c = mix(c, PUPIL, disc(x, y, 13, -1.6, 0.95) * 0.9);
      // A wide round eye with a glint: a friendly one.
      c = mix(c, EYE, disc(x, y, 1.5, -5, 3.3));
      c = mix(c, PUPIL, disc(x, y, 2.3, -4.7, 1.9));
      c = mix(c, EYE, disc(x, y, 1.5, -5.6, 0.75));
      // A puff of smoke rising from its nose, shaded underneath.
      const puff = Math.max(disc(x, y, 16.2, -4.6, 2), disc(x, y, 17, -9, 2.9), disc(x, y, 13.8, -13.6, 3.6));
      const shade = Math.max(disc(x, y, 16.6, -3.8, 2), disc(x, y, 17.6, -8, 2.9), disc(x, y, 14.6, -12.4, 3.6)) * 0.55;
      c = mix(c, mix(PUFF_SHADE, PUFF, Math.min(1, puff / Math.max(0.01, shade + 0.45))), Math.max(puff, shade) * 0.95 * smoothstep(22.5, 21, from));
      card[i] = Math.round(c[0]);
      card[i + 1] = Math.round(c[1]);
      card[i + 2] = Math.round(c[2]);
    }
  }
}
