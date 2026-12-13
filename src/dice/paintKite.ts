// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * KITE: the level 12 Gold die of the season "Wind & Wings"
 * (docs/seasons-3-to-8.md, built 13 Dec 2026).
 *
 * EVERY SIDE IS A DIAMOND KITE. A diamond kite is four cloth panels
 * sewn along two crossed sticks, and a square held by one corner is a
 * diamond: so each side of the die is one kite, its two sticks the
 * side's diagonals, crossing under the color, and its four panels teal,
 * coral, sky and kite-paper white, one of each. A panel does not stop
 * at the edge of its side. It carries on over the edge in the same
 * cloth, so the twelve panels of the die are twelve diamonds, each
 * folded over one edge, and no side is colored the way another is.
 *
 * THE TAIL goes round the whole die once: a pale ribbon that sets out
 * from the middle of an edge, swings out toward a corner, comes back to
 * the middle of the next edge, and so over all six sides, with a bow
 * tied in it twice a side. A row of bows on a ribbon is what says KITE
 * from across a room; the three ribbons that stream off the die as it
 * rolls (diceKite.ts) are the same tail let go.
 *
 * LIGHT IS PAINTED IN, because a die is unlit: every panel is darker
 * toward the sticks it is stretched over and fuller in the middle,
 * where the wind fills it; the cloth has its weave; one side of the die
 * is toward the sun; and the tail and its bows throw a shadow.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. The panels are pastel and
 * greyed: coral is 38 from the Red face and further from Orange, teal
 * 51 from Green, sky 69 from Purple and further from Blue (ΔLab). A
 * dark ring circles every sticker. tests/diceKite.test.ts reads every
 * hex written here.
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
/** Octaves of the kit's noise, centered on zero. Periods in texels. */
const fbm = (noise: PaintKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colors parsed once: a painter runs 4,096 times a side.
/** Kite paper: the skin's `body`, and the fourth panel of every kite. */
const PAPER = rgb('#f2eee4');
/** The same paper where it is drawn tight over a stick. */
const PAPER_SHADE = rgb('#d9d2c0');
const TEAL = rgb('#58b3aa');
const CORAL = rgb('#ee8d7c');
const SKY = rgb('#86c1ea');
/** The sticks, the stitching, the outline of the tail and the ring round each color: a dark slate blue, not black. */
const SEAM = rgb('#2c3a55');
/** Thread and the face of the ribbon: the paper with the sun on it. */
const THREAD = rgb('#fffdf6');
/** The sky on the shelf card, behind the little kite. */
const CARD_SKY = rgb('#74b4e2');

/** The four cloths, in the order `kitePanel` numbers them. */
export const KITE_PANELS: readonly Rgb[] = [TEAL, CORAL, SKY, PAPER];
/** A bow is tied in one of the three colored cloths, never the paper. */
const BOW_CLOTHS: readonly Rgb[] = [TEAL, CORAL, SKY];

/**
 * Which cloth a point of the cube is in: 0 teal, 1 coral, 2 sky, 3 paper.
 *
 * A side is cut into four triangles by its diagonals, and each triangle
 * belongs to the EDGE it stands on, so the triangle on the far side of
 * that edge is the same cloth. The twelve edges are dealt out three to
 * a cloth, each three being one edge along x, one along y and one along
 * z that never share a side: so every side has one panel of each cloth.
 */
export function kitePanel(P: readonly number[]): number {
  const ax = Math.abs(P[0]);
  const ay = Math.abs(P[1]);
  const az = Math.abs(P[2]);
  // The edge runs along the axis the point is LEAST far out on.
  const e = ax <= ay && ax <= az ? 0 : ay <= az ? 1 : 2;
  const sx = P[0] < 0 ? -1 : 1;
  const sy = P[1] < 0 ? -1 : 1;
  const sz = P[2] < 0 ? -1 : 1;
  let a: number;
  let b: number;
  if (e === 0) {
    a = sy;
    b = sz;
  } else if (e === 1) {
    a = -sx * sz;
    b = -sz;
  } else {
    a = -sy;
    b = sx * sy;
  }
  return (a > 0 ? 0 : 1) + (b > 0 ? 0 : 2);
}

/** How far a point is from the nearer stick of its side (a diagonal), in texels, and how far along it from the middle. */
function stick(P: readonly number[]): [number, number] {
  const ax = Math.abs(P[0]);
  const ay = Math.abs(P[1]);
  const az = Math.abs(P[2]);
  const hi = Math.max(ax, ay, az);
  const lo = Math.min(ax, ay, az);
  const mid = ax + ay + az - hi - lo;
  return [(mid - lo) / Math.SQRT2, (mid + lo) / Math.SQRT2];
}

/** A kite: half its width, and how far from where its sticks cross to its nose and to its foot. Texels. */
const KITE_WIDE = 9.4;
const KITE_UP = 11.5;
const KITE_DOWN = 17.5;
/** How far along its edge from the corner a kite's sticks cross. */
const KITE_IN = 10.2;
/** Half the width of a tail's ribbon, with its dark edges. */
const TAIL_HALF = 2.1;
/** A tail runs round the color on the side its kite's foot is on, at this distance from that side's middle. */
const TAIL_ROUND = 28.4;
/** How long a tail is, and how far along it its two bows are tied. */
const TAIL_LONG = 23.5;
const BOWS_AT: readonly number[] = [7.2, 17.4];
/** From the knot to either end of a bow, and half its width there and at the knot. */
const BOW_LONG = 4.7;
const BOW_WIDE = 3.7;
const BOW_KNOT = 0.8;
/** Which way the shadows fall, in space: one direction for the whole die. */
const SHADOW: readonly number[] = [1.1, -1.5, 0.9];
/** Where the sun is, in space. */
const SUN: readonly number[] = [-0.48, 0.74, 0.47];

/**
 * THE EIGHT KITES, one at every corner of the die: the corner it is at
 * (x, y, z, each 1 or -1), the axis of the edge it is folded over, and
 * the axis of the side its nose is on (its foot and tail are on the
 * other side of that edge). Dealt out so that every side has a nose
 * and a tail on it, no side has more than two bare corners, and no two
 * tails run along the same edge of the same side.
 */
const KITES: readonly (readonly number[])[] = [
  [1, 1, 1, 0, 1],
  [1, 1, -1, 0, 1],
  [1, -1, 1, 1, 0],
  [1, -1, -1, 1, 2],
  [-1, 1, 1, 0, 2],
  [-1, 1, -1, 1, 0],
  [-1, -1, 1, 0, 2],
  [-1, -1, -1, 2, 1],
];

/** How far inside a bow a point is, in texels: positive inside, and the more the deeper. */
function insideBow(along: number, across: number, long: number, wide: number): number {
  const s = Math.abs(along);
  return Math.min(BOW_KNOT + ((wide - BOW_KNOT) * s) / long - Math.abs(across), long - s);
}

/** How far inside a kite a point of its own frame is: under 1 inside, 1 on its edge. Nose toward +y. */
const kiteReach = (lx: number, ly: number) => Math.abs(lx) / KITE_WIDE + (ly > 0 ? ly / KITE_UP : -ly / KITE_DOWN);

/** One kite stuck on the die: the sticker patterns.ts folds over edges. `h` is which side of it the corner is, 1 or -1. */
interface KiteSticker {
  face: number;
  u: number;
  v: number;
  rot: number;
  reach: number;
  h: number;
  kind: number;
}

/**
 * Where each kite is. Its sticks cross ON an edge of the die, a little
 * way in from the corner, where the two colors either side leave the
 * most room: the cross stick lies along the edge, the nose is on one
 * side and the foot on the other, so the kite is folded over the edge
 * along its own stick, the way a kite is made.
 */
function kiteStickers(kit: PaintKit): KiteSticker[] {
  return KITES.map((k, kind) => {
    const corner = [k[0], k[1], k[2]];
    const e = k[3];
    const a = k[4];
    const b = 3 - e - a;
    const face = a * 2 + (corner[a] < 0 ? 1 : 0);
    const F = kit.FACE_FRAMES[face];
    // The crossing of its sticks, in space: on the edge, in from the corner.
    const C = [corner[0] * HALF, corner[1] * HALF, corner[2] * HALF];
    C[e] = corner[e] * (HALF - KITE_IN);
    // The way over the edge onto the side its foot is on, in this side's u and v.
    const gu = corner[b] * F.u[b];
    const gv = corner[b] * F.v[b];
    return {
      face,
      u: C[0] * F.u[0] + C[1] * F.u[1] + C[2] * F.u[2],
      v: C[0] * F.v[0] + C[1] * F.v[1] + C[2] * F.v[2],
      rot: Math.atan2(gu, -gv),
      reach: 42,
      h: Math.sign(corner[e] * F.u[e] * -gv + corner[e] * F.v[e] * gu),
      kind,
    };
  });
}

/** Where a point of a kite's frame is against its tail: texels along it from the foot, and across it. */
function tailAt(lx: number, ly: number, cornerSide: number, out: number[]): void {
  // From the middle of the side the foot is on: toward the kite's corner is +x, toward its edge +y.
  const rx = (lx + cornerSide * (HALF - KITE_IN)) * cornerSide;
  const ry = ly + HALF;
  const from = Math.atan2(HALF - KITE_DOWN, HALF - KITE_IN);
  out[0] = (from - Math.atan2(ry, rx)) * TAIL_ROUND;
  // A lazy wave, so it is a ribbon in the wind and not a ruled arc.
  out[1] = Math.hypot(rx, ry) - TAIL_ROUND + Math.sin(out[0] * 0.55) * 0.9 * Math.min(1, out[0] / 5);
}

/** Each kite's four panels, clockwise from the left of its nose: no two kites the same. */
const KITE_CLOTHS: readonly (readonly number[])[] = [
  [0, 1, 2, 3], [1, 2, 0, 3], [2, 0, 3, 1], [1, 3, 2, 0], [0, 2, 1, 3], [2, 1, 3, 0], [1, 0, 3, 2], [2, 3, 1, 0],
];

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeKitePainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const stickers = kiteStickers(kit);
  const kites = new kit.StickerSheet(stickers);
  // The fall of the shadow, turned into each kite's own frame.
  const falls = stickers.map((s) => {
    const F = kit.FACE_FRAMES[s.face];
    const su = SHADOW[0] * F.u[0] + SHADOW[1] * F.u[1] + SHADOW[2] * F.u[2];
    const sv = SHADOW[0] * F.v[0] + SHADOW[1] * F.v[1] + SHADOW[2] * F.v[2];
    const c = Math.cos(s.rot);
    const n = Math.sin(s.rot);
    return [su * c + sv * n, -su * n + sv * c];
  });
  const tail = [0, 0];
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2];
    const v = P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2];

    /*
      THE CLOTH the die is made of: kite paper, cut in the same diamond
      panels a kite is, each washed with one of the three colors or
      left plain, sewn along a seam down every diagonal. Pale, so the
      kites flying on it are what is seen first. Each panel carries on
      over the edge it stands on, so the die is twelve diamonds, each
      folded over one edge. Toward its seams a panel is drawn tight and
      a shade darker; in the middle the wind fills it. The weave shows
      as a fine check, and no panel is one flat color.
    */
    const panel = kitePanel(P);
    const [off, alongStick] = stick(P);
    const cloth = panel === 3 ? PAPER : mix(PAPER, KITE_PANELS[panel], WASH);
    const tight = panel === 3 ? PAPER_SHADE : mix(cloth, SEAM, 0.16);
    let px = mix(tight, cloth, smoothstep(0.5, 12, off));
    px = mix(px, THREAD, smoothstep(8, 20, off) * 0.4);
    const sun = (P[0] * SUN[0] + P[1] * SUN[1] + P[2] * SUN[2]) / HALF;
    px = mix(px, THREAD, Math.max(0, sun) * 0.16);
    px = mix(px, SEAM, Math.max(0, -sun) * 0.1);
    const mottle = fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.35]);
    px = mix(px, mottle > 0 ? THREAD : SEAM, Math.abs(mottle) * 0.13);
    // The weave: a thread every four texels each way, the same threads on both sides of an edge.
    const weave = (Math.abs(u) % 4 > 1 && Math.abs(u) % 4 < 2) || (Math.abs(v) % 4 > 1 && Math.abs(v) % 4 < 2) ? 1 : 0;
    px = mix(px, SEAM, weave * 0.045);
    // The seam: a dark line of stitching down the diagonal, a stitch and a gap, and a pale hem each side of it.
    px = mix(px, THREAD, smoothstep(3.6, 2.4, off) * 0.35);
    const stitch = Math.abs((alongStick % 4) - 2) < 1.2 ? 1 : 0.25;
    px = mix(px, SEAM, smoothstep(1.5, 0.5, off) * stitch * 0.7);

    /*
      THE KITES. Under each, its shadow, so it stands off the cloth;
      then its tail, the ribbon with its dark edges and the two bows
      tied in it; then the kite itself over the tail's root.
    */
    const hits = kites.hits(P);
    for (let i = hits.length - 1; i >= 0; i--) {
      const { s, lx, ly } = hits[i];
      const fall = falls[s.kind];
      tailAt(lx - fall[0], ly - fall[1], s.h, tail);
      px = mix(px, SEAM, tailCover(tail[0], tail[1], 0.8) * 0.3);
      px = mix(px, SEAM, smoothstep(1.1, 0.9, kiteReach(lx - fall[0] * 1.3, ly - fall[1] * 1.3)) * 0.32);
      tailAt(lx, ly, s.h, tail);
      px = tailOver(px, tail[0], tail[1], s.kind);
      px = kiteOver(px, lx, ly, s.kind, 1);
    }

    // Last: the color sits in a plain paper patch, in a dark ring.
    const d = Math.hypot(u, v);
    const r = kit.STICKER_FRACTION * SIZE;
    px = mix(px, PAPER, smoothstep(r * 1.1, r * 1.04, d));
    return mix(px, SEAM, smoothstep(r * 1.19, r * 1.13, d) * smoothstep(r * 1.0, r * 1.06, d));
  };
}

/** How much of a point a tail covers, ribbon and bows together, `fat` texels fatter than it is drawn: for its shadow. */
function tailCover(along: number, across: number, fat: number): number {
  if (along < -1 || along > TAIL_LONG + 1) return 0;
  let cover = smoothstep(TAIL_HALF + fat, TAIL_HALF + fat - 1, Math.abs(across)) * smoothstep(TAIL_LONG + 0.5, TAIL_LONG - 0.5, along);
  for (const at of BOWS_AT) cover = Math.max(cover, smoothstep(-fat, 0.4, insideBow(along - at, across, BOW_LONG, BOW_WIDE)));
  return cover;
}

/** A kite's tail painted over `px`: a pale ribbon with dark edges, lit along one side, a cut end, and its two bows. */
function tailOver(px: Rgb, along: number, across: number, kind: number): Rgb {
  if (along < -1 || along > TAIL_LONG + 1) return px;
  const there = smoothstep(TAIL_LONG + 0.5, TAIL_LONG - 0.5, along) * smoothstep(-1, 0, along);
  const wide = Math.abs(across);
  let out = mix(px, SEAM, smoothstep(TAIL_HALF + 0.5, TAIL_HALF - 0.4, wide) * there);
  out = mix(out, mix(THREAD, PAPER_SHADE, smoothstep(-0.8, 0.8, across)), smoothstep(TAIL_HALF - 0.4, TAIL_HALF - 1.2, wide) * there);
  for (let n = 0; n < BOWS_AT.length; n++) {
    const deep = insideBow(along - BOWS_AT[n], across, BOW_LONG, BOW_WIDE);
    if (deep > -0.8) out = bowOver(out, deep, along - BOWS_AT[n], across, BOW_CLOTHS[(kind + n) % 3]);
  }
  return out;
}

/** How strongly the panels of the cloth are washed with their color: the kites on it are full strength. */
const WASH = 0.38;

/** A bow painted over `px`: its dark edge, its two wings (one toward the sun), a crease down each, and the knot. */
function bowOver(px: Rgb, deep: number, along: number, across: number, cloth: Rgb): Rgb {
  let wing = mix(cloth, THREAD, along > 0 ? 0.24 : 0);
  wing = mix(wing, SEAM, along > 0 ? 0 : 0.16);
  wing = mix(wing, SEAM, smoothstep(0.9, 0.2, Math.abs(across)) * smoothstep(1, 3, Math.abs(along)) * 0.3);
  let out = mix(px, SEAM, smoothstep(-0.8, 0.1, deep));
  out = mix(out, wing, smoothstep(0.4, 1.2, deep));
  return mix(out, SEAM, smoothstep(2.0, 1.1, Math.hypot(along, across)));
}

/**
 * One diamond kite painted over `px`, in its own frame (nose toward
 * +y): a dark edge, four panels of cloth, the half toward the sun
 * lighter and the other darker, each panel fuller in its middle, and
 * the two crossed sticks. `size` scales it (the shelf card draws one
 * bigger).
 */
function kiteOver(px: Rgb, lx: number, ly: number, kind: number, size: number): Rgb {
  const x = lx / size;
  const y = ly / size;
  const reach = kiteReach(x, y);
  const edge = 1.3 / (size * KITE_WIDE);
  if (reach > 1 + edge) return px;
  const cloths = KITE_CLOTHS[kind % KITE_CLOTHS.length];
  const cloth = KITE_PANELS[cloths[x < 0 ? (y > 0 ? 0 : 3) : y > 0 ? 1 : 2]];
  const sticks = Math.min(Math.abs(x), Math.abs(y)) * size;
  let panel = mix(cloth, THREAD, x < 0 ? 0.2 : 0);
  panel = mix(panel, SEAM, x < 0 ? 0.02 : 0.16);
  // Drawn tight over the sticks and round the edge; full in the middle of each panel.
  panel = mix(panel, SEAM, (smoothstep(2.6, 0.6, sticks) + smoothstep(0.72, 1, reach)) * 0.16);
  let out = mix(px, SEAM, smoothstep(1 + edge, 1 + edge * 0.4, reach));
  out = mix(out, panel, smoothstep(1 - edge * 0.2, 1 - edge * 0.9, reach));
  return mix(out, SEAM, smoothstep(1.05, 0.35, sticks) * smoothstep(1, 1 - edge, reach));
}

/** The kite on the card: this many times the size of one on the die, and where its sticks cross from the card's middle. */
const CARD_KITE = { size: 0.78, x: -2.5, y: -5 };

/**
 * The shelf card's own touch. The card is the front of the die with no
 * sticker on it, so the ring would circle nothing: inside it goes the
 * die's whole idea, a diamond kite up in a blue sky with its tail and
 * two bows flying out behind it. `card` is 64 x 64 RGB with row 0 at
 * the TOP, as a picture is, so the kite is drawn nose up.
 */
export function paintKiteCard(card: number[]): void {
  const r = 0.33 * SIZE * 1.05;
  const K = CARD_KITE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - HALF;
      const dy = y + 0.5 - HALF;
      const d = Math.hypot(dx, dy);
      if (d > r + 1) continue;
      // The sky: deeper at the top, pale toward the bottom, with one small cloud.
      let px = mix(CARD_SKY, THREAD, smoothstep(-r, r * 1.2, dy) * 0.75);
      const cloud = Math.max(
        smoothstep(5.2, 3.6, Math.hypot((dx - 11) * 0.8, dy + 10)),
        smoothstep(4.2, 2.8, Math.hypot((dx - 15.2) * 0.8, dy + 8.6)),
        smoothstep(3.6, 2.4, Math.hypot((dx - 7) * 0.8, dy + 8.8)),
      );
      px = mix(px, THREAD, cloud * 0.9);

      // The tail: from the kite's foot, out to the right and down, a lazy wave, with two bows.
      const tx = dx - K.x;
      const ty = dy - (K.y + KITE_DOWN * K.size - 1.5);
      const along = tx * 0.6 + ty * 0.8;
      const across = -tx * 0.8 + ty * 0.6 - Math.sin(along * 0.6) * 1.5;
      if (along > -0.5 && along < 14) {
        px = mix(px, SEAM, smoothstep(1.3, 0.5, Math.abs(across)) * smoothstep(14, 13, along));
        for (let k = 0; k < 2; k++) {
          const s = along - (4.4 + k * 5.6);
          const deep = insideBow(s, across, 2.9, 3.1);
          if (deep > -0.8) px = bowOver(px, deep, s, across, k === 0 ? CORAL : TEAL);
        }
      }

      // The kite, nose up (the picture's rows run downward), and its shadow on the sky.
      const kx = dx - K.x;
      const ky = -(dy - K.y);
      px = mix(px, SEAM, smoothstep(1.1, 0.9, kiteReach((kx - 1.8) / K.size, (ky + 2) / K.size)) * 0.25);
      px = kiteOver(px, kx, ky, 0, K.size);

      const i = (y * SIZE + x) * 3;
      const edge = smoothstep(r + 0.6, r - 0.6, d);
      card[i] = Math.round(card[i] + (px[0] - card[i]) * edge);
      card[i + 1] = Math.round(card[i + 1] + (px[1] - card[i + 1]) * edge);
      card[i + 2] = Math.round(card[i + 2] + (px[2] - card[i + 2]) * edge);
    }
  }
}
