// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * KITE: the level 12 Gold die of the season "Wind & Wings"
 * (docs/seasons-3-to-8.md, built 13 Dec 2026).
 *
 * KITES UP IN A BLUE SKY. The die is a breezy sky, deeper on the side
 * away from the sun, with white clouds drifting over every edge. On
 * every side fly two diamond kites, each whole, in opposite corners:
 * four panels of cloth in teal, coral and kite-paper white, two crossed
 * sticks, a dark edge, and from its foot a ribbon tail tied with two
 * bows that goes on round the color to the next corner. The three
 * ribbons that stream off the die as it rolls (diceKite.ts) are those
 * tails let go.
 *
 * WHY A SKY. The plan asked for a kite-paper white die made of pastel
 * diamond panels. Built that way twice on 13 Dec 2026, it read at the
 * size of a die on a phone as a pale patchwork with bunting on it,
 * beside Gingerbread and Moon it had no color of its own, and its
 * kites, folded over the edges, showed any one side only a triangle.
 * A diamond with a tail is a kite the moment there is sky behind it.
 * The panels the plan asked for are the kites' own.
 *
 * LIGHT IS PAINTED IN, because a die is unlit: the sky is deeper away
 * from the sun and mottled; each cloud is lit on top with a blue-grey
 * shade beneath; each kite is lighter on one half than the other and
 * drawn tight over its sticks; and kites, tails and bows throw a
 * shadow.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. The sky is 59 or more from
 * the nearest face (Purple; it is further still from Blue, which is
 * far darker and stronger). The nearest any color comes to a face is
 * the kites' coral, 33 from Red and further from Orange; teal is 51
 * from Green (ΔLab). Every color sits in a patch of plain kite paper
 * inside a dark ring. tests/diceKite.test.ts reads every hex written
 * here.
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
/** The sky: the skin's `body`. */
const SKY_MID = rgb('#74b4e2');
/** The sky on the side of the die away from the sun, and in the hollows of its mottle. */
const SKY_HIGH = rgb('#4f98d8');
/** The sky toward the sun. */
const SKY_LOW = rgb('#8fc8f0');
/** The underside of a cloud. */
const CLOUD_SHADE = rgb('#b9cfe6');
/** Kite paper: the patch each color sits in. */
const PAPER = rgb('#f2eee4');
/** The same paper in shade: the far side of a tail's ribbon. */
const PAPER_SHADE = rgb('#d9d2c0');
/** The sticks, the edge of a kite, the outline of the tail and the ring round each color: a dark slate blue, not black. */
const SEAM = rgb('#2c3a55');
/** Paper with the sun on it: the white panel of a kite, the face of a ribbon, the top of a cloud. */
const THREAD = rgb('#fffdf6');

/**
 * The cloths a kite is cut from, by number: 0 teal, 1 coral, 2 a
 * lighter sky (only the kite on the shelf card wears it: on the die it
 * would be lost against the sky), 3 paper. Teal and coral are the
 * colors of two of the ribbons diceKite.ts flies.
 */
const KITE_TEAL = rgb('#3fa298');
const KITE_CORAL = rgb('#e8806e');
const KITE_SKY = rgb('#a9d6f5');
const KITE_CLOTH: readonly Rgb[] = [KITE_TEAL, KITE_CORAL, KITE_SKY, THREAD];

/** A kite: half its width, and how far from where its sticks cross to its nose and to its foot. Texels. */
export const KITE_WIDE = 8.6;
export const KITE_UP = 9;
export const KITE_DOWN = 15.5;
/**
 * Where a kite's sticks cross, from the middle of its side: this far
 * along the edge it flies up to, and this far toward that edge. And
 * which way its nose points, in radians from along that edge: nearly
 * straight at it, leaning a little, as a kite in the wind does.
 */
const KITE_AT: readonly number[] = [22.8, 22.5];
const KITE_TIP = 1.5;
const TIP_COS = Math.cos(KITE_TIP);
const TIP_SIN = Math.sin(KITE_TIP);
/** Its foot, where the tail is tied. */
const FOOT: readonly number[] = [KITE_AT[0] - KITE_DOWN * TIP_COS, KITE_AT[1] - KITE_DOWN * TIP_SIN];
/** Half the width of a tail's ribbon, with its dark edges. */
const TAIL_HALF = 2.1;
/** A tail runs on from the foot round the color, at this distance from the side's middle: between its ring and the edge. */
const TAIL_ROUND = Math.hypot(FOOT[0], FOOT[1]);
const TAIL_FROM = Math.atan2(FOOT[1], FOOT[0]);
/** How long a tail is, and how far along it its bows are tied. */
const TAIL_LONG = 32;
const BOWS_AT: readonly number[] = [10.5, 23];
/** The tail swings out from the foot to run this far from the side's middle, clear of the ring. */
const TAIL_OUT = 27.6;
/** From the knot to either end of a bow, and half its width there and at the knot. */
const BOW_LONG = 4.4;
const BOW_WIDE = 3.3;
const BOW_KNOT = 0.8;
/** Which way the shadows fall on a side, in texels along a kite's edge and toward it. */
const FALL: readonly number[] = [1.3, -1.5];
/** Where the sun is, in space. */
const SUN: readonly number[] = [-0.48, 0.74, 0.47];

/**
 * THE TWELVE KITES, two on every side, in opposite corners. Each lies
 * WHOLE on its side: its nose up against one edge, close to the corner,
 * its foot beside the color, and its tail going on round the color to
 * the next corner. The second kite of a side is the first turned half
 * way round, so every corner of a side has a kite or the bows of a
 * tail in it.
 *
 * WHY WHOLE, AND WHY THERE. The ring round each color leaves a side
 * only its four corners and a thin band beside each edge, and the
 * rounding of the die takes the outermost of that. A kite folded over
 * an edge (the first build) is bigger, but any one side shows half of
 * it, a triangle, and triangles read as bunting. One lying along an
 * edge (tried in review) hides its long foot in the band the rounding
 * takes. Standing in the corner, nose to the edge, a kite is 17 texels
 * wide and 24 long, all of it on one side: a diamond with crossed
 * sticks from wherever it is seen.
 *
 * `kiteSpine(axis)` says which of a side's two pairs of edges its kites
 * fly up to, for the two sides whose normal is `axis`: x sides the
 * edges along y, y sides those along z, z sides those along x. So of
 * the two sides that share an edge exactly one has a kite's nose at it.
 */
export const kiteSpine = (axis: number): number => (axis + 1) % 3;
/** Which way round the kites of each side fly: so the six sides are not one picture. */
const KITE_WAY: readonly number[] = [1, -1, -1, 1, 1, -1];

/** How far inside a bow a point is, in texels: positive inside, and the more the deeper. */
function insideBow(along: number, across: number, long: number, wide: number): number {
  const s = Math.abs(along);
  return Math.min(BOW_KNOT + ((wide - BOW_KNOT) * s) / long - Math.abs(across), long - s);
}

/** How far inside a kite a point of its own frame is: under 1 inside, 1 on its edge. Nose toward +y. */
const kiteReach = (lx: number, ly: number) => Math.abs(lx) / KITE_WIDE + (ly > 0 ? ly / KITE_UP : -ly / KITE_DOWN);

/**
 * Where a point of a side is against a kite's tail: texels along it
 * from the foot, and across it. `s` runs along the kite's edge (its
 * nose toward +s) and `t` toward that edge, from the side's middle.
 */
function tailAt(s: number, t: number, out: number[]): void {
  let turn = TAIL_FROM - Math.atan2(t, s);
  if (turn < -Math.PI) turn += Math.PI * 2;
  if (turn > Math.PI) turn -= Math.PI * 2;
  out[0] = turn * TAIL_ROUND;
  // A lazy wave, so it is a ribbon in the wind and not a ruled arc.
  const round = TAIL_ROUND + (TAIL_OUT - TAIL_ROUND) * smoothstep(0, 9, out[0]);
  out[0] *= round / TAIL_ROUND;
  out[1] = Math.hypot(s, t) - round + Math.sin(out[0] * 0.5) * 1.0 * Math.min(1, out[0] / 5);
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeKitePainter(kit: PaintKit): (x: number, y: number) => Rgb {
  /*
    Each kite's four panels: left and right of its nose, then right and
    left of its foot, in teal, coral and paper: never more than one
    of paper, which a cloud behind it would swallow. Opposite panels
    match, as on a real diamond kite, and no two kites of a side are the
    same.
  */
  const SETS = [[1, 3, 1, 0], [0, 3, 0, 1], [1, 0, 1, 3], [0, 1, 0, 1], [0, 1, 0, 3], [1, 0, 1, 0]];
  const cloths: number[][] = [];
  for (let f = 0; f < 6; f++) for (let which = 0; which < 2; which++) cloths.push(SETS[(f * 2 + which * 3 + (f >> 1)) % 6]);
  const tail = [0, 0];
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const face = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[face];
    const u = P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2];
    const v = P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2];

    /*
      THE CLOTH the die is made of: kite cloth, cut in the same diamond
      panels a kite is, one teal, one coral, one sky and one left plain
      paper, sewn along a seam down every diagonal. Each panel carries
      on over the edge it stands on, so the die is twelve diamonds, each
      folded over one edge. Toward its seams a panel is drawn tight and
      a shade darker; in the middle the wind fills it. The weave shows
      as a fine check, and no panel is one flat color.
    */
    /*
      THE SKY: deeper on the side of the die away from the sun, paler
      toward it, and never one flat blue. All of it is a function of
      the point in space, so sky and clouds cross every edge unbroken.
    */
    const sun = (P[0] * SUN[0] + P[1] * SUN[1] + P[2] * SUN[2]) / HALF;
    let px = mix(SKY_MID, SKY_HIGH, Math.max(0, -sun) * 0.9);
    px = mix(px, SKY_LOW, Math.max(0, sun) * 0.7);
    const mottle = fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.35]);
    px = mix(px, mottle > 0 ? SKY_LOW : SKY_HIGH, Math.abs(mottle) * 0.35);
    // Clouds: soft white puffs of the noise, lit on top, a blue-grey shade underneath.
    const puff = fbm(kit.cubeNoise, P, [26, 13, 6.5], [1, 0.55, 0.25]);
    const under = fbm(kit.cubeNoise, [P[0] + SUN[0] * 3, P[1] + SUN[1] * 3, P[2] + SUN[2] * 3], [26, 13, 6.5], [1, 0.55, 0.25]);
    const cloud = smoothstep(0.16, 0.3, puff);
    px = mix(px, mix(CLOUD_SHADE, THREAD, smoothstep(-0.06, 0.1, under - puff + 0.04)), cloud * 0.92);

    /*
      THE KITES. Under each, its shadow, so it stands off the cloth;
      then its tail, the ribbon with its dark edges and the bows tied
      in it; then the kite itself over the tail's root.
    */
    const axis = face >> 1;
    const way = KITE_WAY[face];
    const s0 = P[kiteSpine(axis)] * way;
    const t0 = P[(axis + 2) % 3];
    for (let which = 0; which < 2; which++) {
      const s = which === 0 ? s0 : -s0;
      const t = which === 0 ? t0 : -t0;
      // A kite and its tail keep to their own half of the side.
      if (s < -HALF * 0.3) continue;
      const kind = face * 2 + which;
      // The kite's own frame: across it, and along it toward the nose.
      const dx = s - KITE_AT[0];
      const dy = t - KITE_AT[1];
      const ly = dx * TIP_COS + dy * TIP_SIN;
      const lx = -dx * TIP_SIN + dy * TIP_COS;
      tailAt(s - FALL[0], t - FALL[1], tail);
      px = mix(px, SEAM, tailCover(tail[0], tail[1], 0.8) * 0.3);
      const fx = dx - FALL[0] * 1.3;
      const fy = dy - FALL[1] * 1.3;
      px = mix(px, SEAM, smoothstep(1.1, 0.9, kiteReach(-fx * TIP_SIN + fy * TIP_COS, fx * TIP_COS + fy * TIP_SIN)) * 0.34);
      tailAt(s, t, tail);
      px = tailOver(px, tail[0], tail[1], cloths[kind]);
      px = kiteOver(px, lx, ly, cloths[kind], 1);
    }

    // Last: the color sits in a patch of plain kite paper, in a dark ring.
    const d = Math.hypot(u, v);
    const r = kit.STICKER_FRACTION * SIZE;
    px = mix(px, PAPER, smoothstep(r * 1.08, r * 1.03, d));
    return mix(px, SEAM, smoothstep(r * 1.15, r * 1.1, d) * smoothstep(r * 1.0, r * 1.05, d));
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
function tailOver(px: Rgb, along: number, across: number, cloths: readonly number[]): Rgb {
  if (along < -1 || along > TAIL_LONG + 1) return px;
  const there = smoothstep(TAIL_LONG + 0.5, TAIL_LONG - 0.5, along) * smoothstep(-1, 0, along);
  const wide = Math.abs(across);
  let out = mix(px, SEAM, smoothstep(TAIL_HALF + 0.5, TAIL_HALF - 0.4, wide) * there);
  out = mix(out, mix(THREAD, PAPER_SHADE, smoothstep(-0.8, 0.8, across)), smoothstep(TAIL_HALF - 0.4, TAIL_HALF - 1.2, wide) * there);
  for (let n = 0; n < BOWS_AT.length; n++) {
    const deep = insideBow(along - BOWS_AT[n], across, BOW_LONG, BOW_WIDE);
    if (deep > -0.8) out = bowOver(out, deep, along - BOWS_AT[n], across, bowCloth(cloths, n));
  }
  return out;
}

/** The cloth a tail's bow is tied in: its kite's colors in turn, never the plain paper. */
function bowCloth(cloths: readonly number[], n: number): Rgb {
  for (let k = 0; k < 3; k++) {
    const c = cloths[(n + k) % 3 === 2 ? 3 : (n + k) % 3];
    if (c !== 3) return KITE_CLOTH[c];
  }
  return KITE_CORAL;
}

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
function kiteOver(px: Rgb, lx: number, ly: number, cloths: readonly number[], size: number): Rgb {
  const x = lx / size;
  const y = ly / size;
  const reach = kiteReach(x, y);
  const edge = 1.7 / (size * KITE_WIDE);
  if (reach > 1 + edge) return px;
  const cloth = KITE_CLOTH[cloths[x < 0 ? (y > 0 ? 0 : 3) : y > 0 ? 1 : 2]];
  const sticks = Math.min(Math.abs(x), Math.abs(y)) * size;
  let panel = mix(cloth, THREAD, x < 0 ? 0.2 : 0);
  panel = mix(panel, SEAM, x < 0 ? 0.02 : 0.16);
  // Drawn tight over the sticks and round the edge; full in the middle of each panel.
  panel = mix(panel, SEAM, (smoothstep(2.6, 0.6, sticks) + smoothstep(0.72, 1, reach)) * 0.16);
  let out = mix(px, SEAM, smoothstep(1 + edge, 1 + edge * 0.4, reach));
  out = mix(out, panel, smoothstep(1 - edge * 0.2, 1 - edge * 0.9, reach));
  return mix(out, SEAM, smoothstep(1.35, 0.5, sticks) * smoothstep(1, 1 - edge, reach));
}

/** The kite on the card: this many times the size of one on the die, and where its sticks cross from the card's middle. */
const CARD_KITE = { size: 0.76, x: -3, y: -7 };
const CARD_CLOTHS: readonly number[] = [0, 1, 2, 3];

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
      let px = mix(SKY_MID, THREAD, smoothstep(-r, r * 1.2, dy) * 0.75);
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
          if (deep > -0.8) px = bowOver(px, deep, s, across, k === 0 ? KITE_CORAL : KITE_TEAL);
        }
      }

      // The kite, nose up (the picture's rows run downward), and its shadow on the sky.
      const kx = dx - K.x;
      const ky = -(dy - K.y);
      px = mix(px, SEAM, smoothstep(1.1, 0.9, kiteReach((kx - 1.8) / K.size, (ky + 2) / K.size)) * 0.25);
      px = kiteOver(px, kx, ky, CARD_CLOTHS, K.size);

      const i = (y * SIZE + x) * 3;
      const edge = smoothstep(r + 0.6, r - 0.6, d);
      card[i] = Math.round(card[i] + (px[0] - card[i]) * edge);
      card[i + 1] = Math.round(card[i + 1] + (px[1] - card[i + 1]) * edge);
      card[i + 2] = Math.round(card[i + 2] + (px[2] - card[i + 2]) * edge);
    }
  }
}
