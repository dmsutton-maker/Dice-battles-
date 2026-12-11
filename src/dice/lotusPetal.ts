/**
 * ONE LOTUS PETAL, AND THE SEED POD IT OPENS AROUND.
 *
 * The Lotus dice (season "Bamboo & Blossom") draw the same petal four
 * times over: layered round the corners of the shell (paintLotus.ts),
 * layered again in the middle of the shelf card, on the petals that
 * drift off a rolling die, and on the flower that blooms on the floor
 * where one lands (diceLotus.ts). All four ask this file, so they are
 * one petal: one outline, one white heel shading to blush and to a rose
 * tip, the same fine veins and the same deep rose edge.
 *
 * Pure arithmetic and no imports: the effect may read this file and
 * still reach nothing but looks (tests/fire.test.ts).
 *
 * The petal's own frame: where it joins the flower is the origin, its
 * tip is at (0, 1), and ONE UNIT IS THE LENGTH OF THE PETAL. It is
 * blunt at the heel, widest a little over a third of the way up and
 * drawn out to a point, as a lotus petal is.
 */

type Rgb = readonly [number, number, number];

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/*
  Every colour here is more than 28 ΔLab from every face; the rose of
  the tip is the nearest to Red, and is pinker, paler and lighter than
  it. tests/diceLotus.test.ts reads them.
*/
/** The heel of a petal, where it comes out of the flower: nearly white. */
export const PETAL_WHITE = rgb('#fffafa');
/** The middle of a petal. */
export const PETAL_BLUSH = rgb('#f8cddb');
/** The tip, and the edge of a petal. */
export const PETAL_ROSE = rgb('#e888a8');
/** The side of a petal turned from the light: a cooler pink, so the cup of it shows. */
export const PETAL_SHADE = rgb('#e2a6bf');
/** The fine veins, and the deep rose line along the edge. */
export const PETAL_VEIN = rgb('#e08aa9');
export const PETAL_EDGE = rgb('#c4577f');
/** The seed pod: gold, its lit side and its shaded side, and the little dark seed pits. */
export const POD_GOLD = rgb('#e2a43f');
export const POD_LIGHT = rgb('#f6d47e');
export const POD_SHADE = rgb('#b9772a');
export const POD_PIT = rgb('#8d5a22');

/** Half the width of a petal at its widest, as a share of its length. */
export const PETAL_HALF_WIDTH = 0.27;

/** Half the width of a petal a share `t` of the way from heel to tip. */
export function petalHalfWidth(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  // Blunt at the heel, widest at 0.37, drawn out to a point.
  return (PETAL_HALF_WIDTH * Math.pow(t, 0.55) * Math.pow(1 - t, 0.95)) / 0.3725;
}

/**
 * How much of the petal covers a point of its own frame, with no colour:
 * for the shadow it throws on whatever it lies on. `soft` is half a
 * texel, in petal lengths.
 */
export function petalCover(x: number, y: number, soft: number): number {
  if (y < -soft || y > 1 + soft) return 0;
  const w = petalHalfWidth(clamp01(y));
  const dx = Math.abs(x);
  if (dx > w + soft) return 0;
  return smoothstep(-soft, soft, w - dx) * smoothstep(-soft, soft, Math.min(y, 1 - y) * 3);
}

/**
 * The petal at a point of its own frame. Mixes its colour into `out`
 * (r, g, b, 0..255) over whatever is there and returns how much of the
 * point it covers, 0..1. `lit` is -1..+1: +1 when the light is all on
 * its +x half, -1 when it is all on the other, 0 when it comes along the
 * petal. A lotus petal is cupped, so the two halves of it catch the light
 * differently, and that is what makes it a petal and not a pink sliver.
 * `detail` is 0..1: how much of the veins, the rib and the shine to
 * paint (the middle of a side lies under a sticker, where there is
 * nothing to see and nothing may be drawn). `warm` is 0..1: how much
 * further up the petal its pink has come.
 */
export function petalAt(x: number, y: number, soft: number, lit: number, out: number[], detail = 1, warm = 0): number {
  if (y < -soft || y > 1 + soft) return 0;
  const t = clamp01(y);
  const w = petalHalfWidth(t);
  const dx = Math.abs(x);
  if (dx > w + soft) return 0;
  const cover = smoothstep(-soft, soft, w - dx) * smoothstep(-soft, soft, Math.min(y, 1 - y) * 3);
  if (cover <= 0) return 0;

  // Across the petal, -1 to +1, and how near its edge.
  const c = Math.max(-1, Math.min(1, x / Math.max(w, 1e-6)));
  const edge = Math.abs(c);
  // White at the heel, blush in the middle, rose at the tip.
  let r = PETAL_WHITE[0];
  let g = PETAL_WHITE[1];
  let b = PETAL_WHITE[2];
  // `warm` (0..1) carries the colour further up the petal: a bud is pinker than a bloom.
  const tc = clamp01(t + warm * 0.3);
  const blush = smoothstep(0.45, 1.0, tc);
  r += (PETAL_BLUSH[0] - r) * blush;
  g += (PETAL_BLUSH[1] - g) * blush;
  b += (PETAL_BLUSH[2] - b) * blush;
  const rose = smoothstep(0.82, 1.0, tc) * 0.75;
  r += (PETAL_ROSE[0] - r) * rose;
  g += (PETAL_ROSE[1] - g) * rose;
  b += (PETAL_ROSE[2] - b) * rose;
  // The edge of a petal blushes first: pink creeps in from the rim.
  const rim = smoothstep(0.6, 1, edge) * 0.5 * (0.3 + 0.7 * blush);
  r += (PETAL_ROSE[0] - r) * rim;
  g += (PETAL_ROSE[1] - g) * rim;
  b += (PETAL_ROSE[2] - b) * rim;

  // The cup: the half toward the light is open and bright, the half away is turned down into shade.
  const side = clamp01(0.5 + c * lit * 0.85);
  const shaded = smoothstep(0.62, 0.05, side) * (0.2 + 0.5 * edge) * (0.4 + 0.6 * detail);
  r += (PETAL_SHADE[0] - r) * shaded;
  g += (PETAL_SHADE[1] - g) * shaded;
  b += (PETAL_SHADE[2] - b) * shaded;
  // The shine along the lit half, a little off the middle, broken toward the heel and the tip.
  const shine = Math.exp(-((c * lit - 0.42) * (c * lit - 0.42)) / 0.05) * smoothstep(0.08, 0.3, t) * smoothstep(0.95, 0.6, t);
  const shineK = shine * 0.55 * Math.abs(lit) * detail;
  r += (255 - r) * shineK;
  g += (252 - g) * shineK;
  b += (252 - b) * shineK;

  // The fine veins, running up the petal and drawing in toward its tip.
  if (detail > 0) {
    let vein = 0;
    for (const v of [-0.5, 0, 0.5]) {
      const d = Math.abs(c - v) * w;
      vein = Math.max(vein, smoothstep(soft * 1.6, soft * 0.2, d) * (v === 0 ? 1 : 0.55));
    }
    vein *= smoothstep(0.06, 0.22, t) * smoothstep(0.92, 0.62, t) * (v0(edge)) * 0.5 * detail;
    r += (PETAL_VEIN[0] - r) * vein;
    g += (PETAL_VEIN[1] - g) * vein;
    b += (PETAL_VEIN[2] - b) * vein;
  }
  // The deep rose line along the edge, which is what lifts a white petal off a pale floor.
  const line = smoothstep(w - soft * 3.4, w - soft * 0.6, dx) * smoothstep(0.02, 0.1, t) * 1.0 * (0.15 + 0.85 * detail);
  r += (PETAL_EDGE[0] - r) * line;
  g += (PETAL_EDGE[1] - g) * line;
  b += (PETAL_EDGE[2] - b) * line;

  out[0] += (r - out[0]) * cover;
  out[1] += (g - out[1]) * cover;
  out[2] += (b - out[2]) * cover;
  return cover;
}
/** Veins fade out before the edge, where the rim line takes over. */
const v0 = (edge: number) => smoothstep(1, 0.8, edge);

/**
 * The seed pod at a point of its own frame (one unit is its radius): a
 * gold dome lit from the top left, ringed with a deeper gold, and pitted
 * with seed holes. Mixes into `out` and returns the cover, 0..1.
 */
export function podAt(x: number, y: number, soft: number, out: number[]): number {
  const d = Math.hypot(x, y);
  if (d > 1 + soft) return 0;
  const cover = smoothstep(1 + soft, 1 - soft, d);
  // A dome: bright toward the light, falling into its own shade.
  const lean = clamp01(0.5 - (x * -0.55 + y * 0.8) * 0.5 * (1 - 0.25 * d));
  let r = POD_LIGHT[0] + (POD_GOLD[0] - POD_LIGHT[0]) * smoothstep(0.1, 0.55, lean);
  let g = POD_LIGHT[1] + (POD_GOLD[1] - POD_LIGHT[1]) * smoothstep(0.1, 0.55, lean);
  let b = POD_LIGHT[2] + (POD_GOLD[2] - POD_LIGHT[2]) * smoothstep(0.1, 0.55, lean);
  const dark = smoothstep(0.5, 0.95, lean) * 0.8;
  r += (POD_SHADE[0] - r) * dark;
  g += (POD_SHADE[1] - g) * dark;
  b += (POD_SHADE[2] - b) * dark;
  // The seed holes: a ring of six round the middle and one in it.
  let pit = smoothstep(0.17 + soft, 0.12, Math.hypot(x, y));
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + 0.5;
    pit = Math.max(pit, smoothstep(0.15 + soft, 0.1, Math.hypot(x - Math.cos(a) * 0.55, y - Math.sin(a) * 0.55)));
  }
  r += (POD_PIT[0] - r) * pit * 0.85;
  g += (POD_PIT[1] - g) * pit * 0.85;
  b += (POD_PIT[2] - b) * pit * 0.85;
  // The rim, so it reads as a disc on the corner and not a soft gold patch.
  const rim = smoothstep(0.82, 1, d) * 0.7;
  r += (POD_SHADE[0] - r) * rim;
  g += (POD_SHADE[1] - g) * rim;
  b += (POD_SHADE[2] - b) * rim;
  out[0] += (r - out[0]) * cover;
  out[1] += (g - out[1]) * cover;
  out[2] += (b - out[2]) * cover;
  return cover;
}

/*
  THE PETAL AS A PICTURE, for the petals that drift and the flower that
  blooms (diceLotus.ts): one RGBA sheet with three things on it, row 0
  at the bottom as a texture's is:

    the petal    48 x 84 at the left, heel at the bottom and tip at the
                 top, the whole petal from -0.3 to 0.3 across and from
                 -0.03 to 1.03 along its own frame,
    the seed pod 40 x 40 above and to the right of it, a gold disc,
    the shadow   48 x 48 at the top right, a soft round mark in a deep
                 plum, for the floor under a flower so that a white
                 flower can be seen on a pale floor.

  PAINTED ONCE FOR THE WHOLE RUN OF THE APP, and kept here as plain
  bytes (about 9,000 texels: a few milliseconds), so no warm-up job is
  needed: the first effect built pays it, and every one after wraps the
  same bytes in a texture of its own, which is what it frees.
*/
export const LOTUS_ATLAS = {
  width: 96,
  height: 96,
  petal: { x: 0, y: 0, w: 48, h: 84, half: 0.3, from: -0.03, to: 1.03 },
  pod: { x: 48, y: 0, w: 40, h: 40 },
  shadow: { x: 48, y: 48, w: 48, h: 48 },
} as const;

let atlas: Uint8Array | null = null;
/** How many times the sheet has been painted since the app started: for the tests. */
let atlasesPainted = 0;

/** The deep plum of the shadow under a flower. */
export const SHADOW_PLUM = rgb('#6b2f4d');

/** The sheet, RGBA: painted now if nothing has painted it yet. */
export function lotusAtlas(): Uint8Array {
  if (atlas) return atlas;
  const { width: W, height: H, petal, pod, shadow } = LOTUS_ATLAS;
  const data = new Uint8Array(W * H * 4);
  const px = [0, 0, 0];
  const put = (x: number, y: number, rgbOut: readonly number[], a: number) => {
    const i = (y * W + x) * 4;
    data[i] = Math.round(rgbOut[0]);
    data[i + 1] = Math.round(rgbOut[1]);
    data[i + 2] = Math.round(rgbOut[2]);
    data[i + 3] = Math.round(clamp01(a) * 255);
  };
  // The petal. Outside it the colour is its own edge, so the soft rim blends into that and never into a pale fringe.
  const soft = (petal.half * 2) / petal.w / 2;
  for (let y = 0; y < petal.h; y++) {
    for (let x = 0; x < petal.w; x++) {
      px[0] = PETAL_EDGE[0];
      px[1] = PETAL_EDGE[1];
      px[2] = PETAL_EDGE[2];
      const cover = petalAt(-petal.half + ((x + 0.5) / petal.w) * petal.half * 2, petal.from + ((y + 0.5) / petal.h) * (petal.to - petal.from), soft, -0.7, px, 1, 0);
      put(petal.x + x, petal.y + y, px, cover);
    }
  }
  // The pod: a gold disc a little inside its square.
  for (let y = 0; y < pod.h; y++) {
    for (let x = 0; x < pod.w; x++) {
      px[0] = POD_SHADE[0];
      px[1] = POD_SHADE[1];
      px[2] = POD_SHADE[2];
      const cover = podAt((-1 + ((x + 0.5) / pod.w) * 2) / 0.96, (-1 + ((y + 0.5) / pod.h) * 2) / 0.96, 2 / pod.w, px);
      put(pod.x + x, pod.y + y, px, cover);
    }
  }
  // The shadow: deepest in the middle, gone at the rim, never more than a little over half dark.
  for (let y = 0; y < shadow.h; y++) {
    for (let x = 0; x < shadow.w; x++) {
      const d = Math.hypot((x + 0.5) / shadow.w - 0.5, (y + 0.5) / shadow.h - 0.5) * 2;
      put(shadow.x + x, shadow.y + y, SHADOW_PLUM, Math.pow(clamp01(1 - d), 1.6) * 0.62);
    }
  }
  atlasesPainted++;
  atlas = data;
  return data;
}

/** Test seams: how often the sheet has been painted, and forgetting it. */
export function lotusAtlasesPaintedForTests(): number {
  return atlasesPainted;
}
export function resetLotusAtlasForTests(): void {
  atlas = null;
}
