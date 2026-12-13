// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * CIRCUS (the Big Top dice): the level 12 Gold die of the season
 * "Big Top & Boardwalk" (docs/seasons-3-to-8.md, built 13 Dec 2026).
 *
 * THE DIE IS A BIG TOP. A circus tent is striped cloth running down
 * from a peak, so the die has two peaks, on two opposite corners, each
 * capped with a gold knob, and six broad stripes of deep raspberry, with
 * six of tent cream between them, fan out from one peak, sweep round
 * the die and gather again at the other. A stripe is a wedge between
 * two planes through the line that joins the peaks, so it is a
 * function of the point in space: it turns every edge as one stripe.
 * The six are set so that a raspberry stripe runs down each of the three
 * edges that leave a peak, turns the corner at its end and crosses the
 * next side from corner to corner to the other peak: every corner of
 * the die is raspberry or a gold knob, which is where the room is. On the
 * raspberry sit twelve big gold stars: one in the far corner of every side,
 * and one folded over each edge that leaves a peak, half on each side
 * of it. Round every sticker is the tent's valance, a gold band with a
 * scalloped fringe, on a plate of plain cream. (It was a ring of gold
 * rope at first; rope, with the navy the stripes then were, is a sailor, not a circus.)
 *
 * LIGHT IS PAINTED IN, because a die is unlit. Each stripe is a panel
 * of canvas that fills like a sail: full and light along its middle, a
 * little toward one side, falling away to shade at the seams where it
 * is sewn to the next, with a dark stitch along each seam. The canvas
 * has a weave and is weathered. Each star is cut like a medal, every
 * arm light on one side of its ridge and dark on the other, and throws
 * a shadow on the cloth; the knobs and the rope are lit from one side.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS, AND SAY CIRCUS. The plan asked
 * for deep navy stripes, because red and cream would read as the Red
 * face and as Candy Cane. Built in navy, the die read at phone size as
 * stars and stripes, or a sailor: navy, cream and gold stars is a flag,
 * not a tent (review, 13 Dec 2026). So the stripes are a deep
 * RASPBERRY: the pink-red of a fairground tent, which is what a big top
 * is in every picture book, and not a red. It is 44 from the nearest
 * face (Red) and 53 from Purple, where a shell needs 28; beside Candy
 * Cane it is fat pink fans with stars against thin dark-red diagonals.
 * The gold is an antique gold, 39 from Yellow and 44 from Orange at its
 * nearest (ΔLab). tests/diceCircus.test.ts reads every hex written
 * here, and every texel painted.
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
type Vec = readonly number[];
const SIZE = 64;
const HALF = SIZE / 2;
const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
};
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const dot3 = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Octaves of the kit's noise, centered on zero. Periods in texels. */
const fbm = (noise: PaintKit['cubeNoise'], P: Vec, periods: Vec, weights: Vec) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colors parsed once: a painter runs 4,096 times a side.
/** Tent cream, the shell: the plan's color. Its lit middle and its shade at a seam. */
const CREAM = rgb('#f4ece0');
const CREAM_LIT = rgb('#fff9ee');
const CREAM_SHADE = rgb('#c2b296');
/** The raspberry stripe, a fairground pink-red well off the Red face: its lit middle and its shade at a seam. */
const BERRY = rgb('#a01e64');
const BERRY_LIT = rgb('#c84088');
const BERRY_SHADE = rgb('#5a1036');
/** The stitching along a seam, and the shadow under a star. */
const STITCH = rgb('#5a4a2a');
/** Antique gold, for the stars, the knobs and the rope: lit, itself, and in shade. Never the Yellow of a face. */
const GOLD_LIT = rgb('#f0d98a');
const GOLD = rgb('#c9a13a');
const GOLD_SHADE = rgb('#8a6a1e');

/** How many stripes of each color go round the die. Six: one raspberry for each corner that is not a peak. */
export const CIRCUS_STRIPES = 6;
/** How big a star is, tip to middle, in texels (a side is 64), and how deep its notches are cut. */
export const CIRCUS_STAR = 8;
const STAR_WAIST = 0.47;
/** How far the gold knob on a peak reaches down the tent, in texels. */
export const CIRCUS_KNOB = 10;
/** The scallops of the fringe round each sticker: how many, and how far they hang, in texels. */
const SCALLOPS = 20;
const FRINGE = 2.9;

// The line through the two peaks, and two directions square to it to measure the way round by.
const R3 = Math.sqrt(3);
const AXIS: Vec = [1 / R3, 1 / R3, 1 / R3];
const E1: Vec = [1 / Math.SQRT2, -1 / Math.SQRT2, 0];
const E2: Vec = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)];
/** The stripes are turned this far round, which puts the middle of a raspberry stripe on every corner that is not a peak. */
const TURN = Math.PI / 4;

export interface CircusStripe {
  /** A raspberry panel, or a cream one. */
  raspberry: boolean;
  /** Which panel it is, counted round the die: the same number on both sides of every edge. */
  panel: number;
  /** Where across its panel the point is, 0 at one seam and 1 at the next. */
  across: number;
  /** How far the point is from the nearest seam, along the side it is on, in texels. */
  seam: number;
  /** How far the point is from the line through the peaks, in texels. */
  out: number;
}

/**
 * The stripe at a point on the die. A function of the point in space
 * alone (the side it is on is found from the point), so it is one
 * stripe on both sides of an edge.
 */
export function circusStripeAt(P: Vec, n: Vec): CircusStripe {
  const a = dot3(P, E1);
  const b = dot3(P, E2);
  const out = Math.hypot(a, b);
  const round = (Math.atan2(b, a) + TURN) / Math.PI * CIRCUS_STRIPES;
  const panel = Math.floor(round);
  const across = round - panel;
  // The nearest seam is a plane through the peaks. How far off it the point is, measured along this side.
  const at = (Math.round(round) / CIRCUS_STRIPES) * Math.PI - TURN;
  const mx = -Math.sin(at) * E1[0] + Math.cos(at) * E2[0];
  const my = -Math.sin(at) * E1[1] + Math.cos(at) * E2[1];
  const mz = -Math.sin(at) * E1[2] + Math.cos(at) * E2[2];
  const lean = mx * n[0] + my * n[1] + mz * n[2];
  const seam = Math.abs(P[0] * mx + P[1] * my + P[2] * mz) / Math.sqrt(Math.max(0.05, 1 - lean * lean));
  const count = CIRCUS_STRIPES * 2;
  return { raspberry: (((panel % count) + count) % count) % 2 === 0, panel: ((panel % count) + count) % count, across, seam, out };
}

/** How far a point is from the nearer peak of the tent, in texels. */
export function circusPeakReach(P: Vec): number {
  return Math.min(Math.hypot(P[0] - HALF, P[1] - HALF, P[2] - HALF), Math.hypot(P[0] + HALF, P[1] + HALF, P[2] + HALF));
}

/**
 * How deep inside a five-pointed star a point is, in texels (negative
 * outside), and which side of an arm's ridge it is on. The star's first
 * tip points along +x.
 */
export function circusStarAt(x: number, y: number, size: number): { deep: number; lit: boolean; ridge: number } {
  const fifth = (Math.PI * 2) / 5;
  const turn = Math.atan2(y, x);
  // Fold onto one arm: the angle off the nearest tip, signed.
  const off = turn - Math.round(turn / fifth) * fifth;
  const r = Math.hypot(x, y);
  const px = r * Math.cos(Math.abs(off));
  const py = r * Math.sin(Math.abs(off));
  // The edge of the arm runs from the tip to the notch between two tips.
  const nx = size * STAR_WAIST * Math.cos(fifth / 2);
  const ny = size * STAR_WAIST * Math.sin(fifth / 2);
  const ex = nx - size;
  const len = Math.hypot(ex, ny);
  const deep = ((px - size) * ny - py * ex) / len;
  return { deep: -deep, lit: off > 0, ridge: py };
}

export interface CircusStar { face: number; u: number; v: number; rot: number; reach: number; h: number; kind: number }
/** How far in from a corner of a side its star sits, along each edge, in texels. */
const CORNER_STAR_IN = 7.6;
/** How far down an edge from the peak its star sits, in texels: toward the far end, where the stripe is widest. */
const EDGE_STAR_DOWN = 49;

/**
 * Where the twelve stars are. One in the far corner of every side, the
 * corner across from the peak its stripes fan from, where the raspberry
 * stripe that crosses the side is at its widest; and one on each of
 * the six edges that leave a peak, folded over the edge, half on each
 * side. Every star points down its stripe, away from the peak.
 */
export function circusStars(frames: PaintKit['FACE_FRAMES']): CircusStar[] {
  const out: CircusStar[] = [];
  for (let face = 0; face < 6; face++) {
    const F = frames[face];
    // The peak this side's stripes fan from is one of its own corners: where, in the side's own frame.
    const sign = dot3(F.n, AXIS) > 0 ? 1 : -1;
    const pu = sign * (F.u[0] + F.u[1] + F.u[2]);
    const pv = sign * (F.v[0] + F.v[1] + F.v[2]);
    const reach = CIRCUS_STAR + 3;
    // The far corner.
    const at = HALF - CORNER_STAR_IN;
    out.push({ face, u: -pu * at, v: -pv * at, rot: Math.atan2(-pv, -pu), reach, h: 0, kind: 0 });
    // The edge that leaves the peak along this side's u. (The one along its v is the next side's u edge: three
    // sides round each peak, three edges, each taken once.)
    const down = HALF - EDGE_STAR_DOWN;
    if (edgeIsMine(F, sign)) out.push({ face, u: pu * down, v: pv * HALF, rot: Math.atan2(0, -pu), reach, h: 0, kind: 1 });
    else out.push({ face, u: pu * HALF, v: pv * down, rot: Math.atan2(-pv, 0), reach, h: 0, kind: 1 });
  }
  return out;
}

/**
 * Of the two edges of a side that leave its peak, which one this side
 * lays its star on, so that the three sides round a peak take the three
 * edges once each: the edge that runs along the axis after the side's
 * own (x for the side facing y, y for z, z for x).
 */
function edgeIsMine(F: { n: Vec; u: Vec }, sign: number): boolean {
  void sign;
  const own = Math.abs(F.n[0]) > 0.5 ? 0 : Math.abs(F.n[1]) > 0.5 ? 1 : 2;
  const next = (own + 2) % 3;
  // True when this side's u runs along that axis: then the edge that runs along it is the one at v = ±HALF.
  return Math.abs(F.u[next]) > 0.5;
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeCircusPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const ring = kit.STICKER_FRACTION * SIZE;
  const BAND_IN = ring * 1.06;
  const BAND_OUT = ring * 1.145;
  const stars = new kit.StickerSheet(circusStars(kit.FACE_FRAMES));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const d = Math.hypot(u, v);

    // The canvas: a weave, and the weather on it. Both of the point in space, so they cross every edge.
    const weather = fbm(kit.cubeNoise, [P[0] + 7, P[1] + 3, P[2] + 19], [32, 16, 8], [1, 0.6, 0.35]);
    const weave = (kit.cubeNoise([P[0] * 3 + 5, P[1] * 3 + 9, P[2] * 3 + 1], 3) - 0.5) * 2;

    // The stripe, as a panel of canvas that fills like a sail: light a little to one side of its middle, shade at its seams.
    const stripe = circusStripeAt(P, F.n);
    const full = Math.sin(Math.PI * Math.min(1, stripe.across * 0.85 + 0.03));
    const edge = smoothstep(0.35, 1.25, stripe.seam);
    // Where the panel meets the next, the two colors are blended over a texel: no stair-stepped seam.
    const near = smoothstep(0, 0.7, stripe.seam);
    const raspberryShare = stripe.raspberry ? 0.5 + 0.5 * near : 0.5 - 0.5 * near;
    const shade = 1 - full;
    let cream = mix(CREAM, CREAM_SHADE, shade * 0.78 + Math.max(0, -weather) * 0.25);
    cream = mix(cream, CREAM_LIT, Math.max(0, full - 0.72) * 2.6 + Math.max(0, weather) * 0.2);
    cream = mix(cream, CREAM_SHADE, Math.max(0, weave) * 0.1);
    let raspberry = mix(BERRY, BERRY_SHADE, shade * 0.75 + Math.max(0, -weather) * 0.3);
    raspberry = mix(raspberry, BERRY_LIT, Math.max(0, full - 0.5) * 1.5 + Math.max(0, weather) * 0.25 + Math.max(0, weave) * 0.08);
    let px = mix(cream, raspberry, raspberryShare);
    // The stitching: a dark thread down each seam, dashed, on the cream side of it.
    const dash = 0.5 + 0.5 * Math.sin(stripe.out * 1.5);
    px = mix(px, STITCH, (1 - edge) * (stripe.raspberry ? 0.15 : 0.3 + 0.25 * dash));

    // The stars: gold, cut like a medal, each with its shadow on the cloth.
    for (const hit of stars.hits(P)) {
      const shadow = circusStarAt(hit.lx - 0.9, hit.ly + 1.3, CIRCUS_STAR + 0.4);
      px = mix(px, BERRY_SHADE, smoothstep(-1.2, 0.6, shadow.deep) * 0.6);
      const star = circusStarAt(hit.lx, hit.ly, CIRCUS_STAR);
      if (star.deep > -0.8) {
        let gold = star.lit ? GOLD_LIT : GOLD;
        gold = mix(gold, star.lit ? GOLD : GOLD_SHADE, smoothstep(1.6, 0.2, star.deep) * 0.75);
        // The ridge down each arm, where the two cuts meet.
        gold = mix(gold, GOLD_LIT, smoothstep(0.7, 0.1, star.ridge) * (star.lit ? 0.5 : 0.35));
        px = mix(px, gold, smoothstep(-0.6, 0.35, star.deep));
      }
    }

    // The knob on each peak: a gold ball, lit from one side, with a dark collar where the cloth gathers under it.
    const reach = circusPeakReach(P);
    if (reach < CIRCUS_KNOB + 4) {
      px = mix(px, BERRY_SHADE, smoothstep(CIRCUS_KNOB + 3.5, CIRCUS_KNOB, reach) * 0.55);
      const lit = (P[0] - P[2]) / SIZE + (P[1] > 0 ? 0.25 : -0.1);
      let ball = mix(GOLD, GOLD_SHADE, smoothstep(CIRCUS_KNOB * 0.45, CIRCUS_KNOB, reach) * 0.8);
      ball = mix(ball, GOLD_LIT, smoothstep(CIRCUS_KNOB * 0.75, 0, reach) * 0.75 + lit * 0.4);
      px = mix(px, ball, smoothstep(CIRCUS_KNOB + 0.5, CIRCUS_KNOB - 0.6, reach));
    }

    // LAST: the valance. A plate of plain cream under and round the sticker, a gold band round that, and hanging
    // from the band a fringe of gold scallops, each rounded and lit from one side, with its shadow on the cloth.
    if (d < BAND_OUT + FRINGE + 1.8) {
      const way = Math.atan2(v, u);
      const flap = Math.abs(Math.cos(way * (SCALLOPS / 2)));
      const hang = BAND_OUT - 0.4 + FRINGE * Math.pow(flap, 0.55);
      px = mix(px, BERRY_SHADE, smoothstep(hang + 1.8, hang, d) * 0.4);
      // Lit from one side of the side, as the knobs are: the light comes from the same way all round the ring.
      const lit = 0.5 + 0.5 * Math.cos(way - 2.3);
      if (d > BAND_OUT - 0.5) {
        let cloth = mix(GOLD, GOLD_LIT, smoothstep(0.35, 1, flap) * (0.35 + 0.5 * lit));
        cloth = mix(cloth, GOLD_SHADE, smoothstep(0.5, 0.05, flap) * 0.8 + smoothstep(hang - 1.3, hang, d) * 0.45);
        px = mix(px, cloth, smoothstep(hang + 0.45, hang - 0.45, d));
      }
      const plate = mix(CREAM, CREAM_SHADE, smoothstep(BAND_IN - 2.2, BAND_IN, d) * 0.45 + Math.max(0, -weather) * 0.12);
      px = mix(px, plate, smoothstep(BAND_IN + 0.5, BAND_IN - 0.5, d));
      const acrossBand = (d - BAND_IN) / (BAND_OUT - BAND_IN);
      let band = mix(GOLD, GOLD_LIT, (1 - Math.abs(acrossBand - 0.4) * 1.6) * (0.3 + 0.6 * lit));
      band = mix(band, GOLD_SHADE, smoothstep(0.6, 1.05, acrossBand) * 0.7 + (1 - lit) * 0.25);
      px = mix(px, band, smoothstep(BAND_IN - 0.5, BAND_IN + 0.4, d) * smoothstep(BAND_OUT + 0.5, BAND_OUT - 0.4, d));
    }
    return px;
  };
}

/**
 * The shelf card's own picture. The card shows a side with no sticker,
 * so the circus ring would be a ring round nothing: in it goes a raspberry
 * roundel with one big gold star, point up (the picture's rows run
 * downward, so it is drawn here the right way up).
 */
export function paintCircusCard(card: number[]): void {
  const r = 0.33 * SIZE * 1.06 - 0.6;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - HALF;
      const dy = y + 0.5 - HALF;
      const d = Math.hypot(dx, dy);
      if (d > r + 1) continue;
      // The roundel: raspberry, lighter toward the top left where the light is.
      let px = mix(BERRY, BERRY_SHADE, smoothstep(r * 0.3, r, d) * 0.6);
      px = mix(px, BERRY_LIT, smoothstep(r, 0, Math.hypot(dx + 6, dy + 7)) * 0.7);
      // The star, point up, and its shadow.
      const shadow = circusStarAt(-(dy - 1.6), dx - 1.2, 15.4);
      px = mix(px, BERRY_SHADE, smoothstep(-1.4, 0.8, shadow.deep) * 0.65);
      const star = circusStarAt(-dy, dx, 15);
      let gold = star.lit ? GOLD_LIT : GOLD;
      gold = mix(gold, star.lit ? GOLD : GOLD_SHADE, smoothstep(2.4, 0.2, star.deep) * 0.7);
      gold = mix(gold, GOLD_LIT, smoothstep(0.9, 0.1, star.ridge) * 0.5);
      px = mix(px, gold, smoothstep(-0.6, 0.4, star.deep));
      const i = (y * SIZE + x) * 3;
      const edge = smoothstep(r + 0.6, r - 0.6, d);
      card[i] = Math.round(card[i] + (px[0] - card[i]) * edge);
      card[i + 1] = Math.round(card[i + 1] + (px[1] - card[i + 1]) * edge);
      card[i + 2] = Math.round(card[i + 2] + (px[2] - card[i + 2]) * edge);
    }
  }
}
