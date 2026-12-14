/**
 * ONE BAMBOO LEAF.
 *
 * The Bamboo dice (season "Bamboo & Blossom") draw the same leaf three
 * times over: lying across the canes on the shell (paintBamboo.ts), in
 * the middle of the shelf card, and on the leaves that spin off a
 * rolling die and settle round it where it stops (diceBamboo.ts). All
 * three ask this file, so they are one leaf: one outline, the same two
 * greens either side of a pale rib.
 *
 * Pure arithmetic and no imports: the effect may read this file and
 * still reach nothing but looks (tests/fire.test.ts).
 *
 * The leaf's own frame: where it joins its twig is the origin, its tip
 * is at (0, 1), and ONE UNIT IS THE LENGTH OF THE LEAF. It is slim and
 * widest about a third of the way along, as a bamboo leaf is, with a
 * rounded heel and a long point.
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
  A leaf green that is nobody's face colour: yellower and far less vivid
  than the Green face, and nowhere near as bright as the Yellow one.
  Every colour here is more than 28 ΔLab from every face;
  tests/diceBamboo.test.ts reads them.
*/
/** The half of the blade the light is on, and the half that is turned away. */
const LEAF_LIT = rgb('#7cb342');
const LEAF_SHADE = rgb('#3f7a2a');
/** The pale rib down the middle. */
const LEAF_RIB = rgb('#c4dd84');
/** The point of the leaf, a little yellowed. */
const LEAF_TIP = rgb('#b9c95a');
/** The dark line round the blade, and the twig it grows from. */
export const LEAF_EDGE: readonly [number, number, number] = rgb('#27501c');

/** Half the width of the blade at its widest, as a share of its length. */
export const LEAF_HALF_WIDTH = 0.125;
/** How far the stalk runs back past the heel of the blade. */
export const LEAF_STALK = 0.1;

/** Half the width of the blade a share `t` of the way from heel to tip. */
export function leafHalfWidth(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  // Rounded at the heel, widest at 0.37, drawn out to a point.
  return (LEAF_HALF_WIDTH * Math.sqrt(t) * Math.pow(1 - t, 0.85)) / 0.4106;
}

/** How far the rib is bowed to one side at `t`: nothing at either end. */
const bow = (bend: number, t: number) => bend * 4 * t * (1 - t);

/**
 * How much of the leaf covers a point of its own frame, with no colour:
 * for the shadow it throws on whatever it lies on. `soft` is half a
 * texel, in leaf lengths. `bend` bows the leaf sideways, as a share of
 * its length.
 */
export function leafCover(x: number, y: number, soft: number, bend = 0): number {
  if (y < -LEAF_STALK - soft || y > 1 + soft) return 0;
  const t = clamp01(y);
  const dx = Math.abs(x - bow(bend, t));
  if (dx > LEAF_HALF_WIDTH + soft) return 0;
  const blade = y > 0 ? smoothstep(-soft, soft, leafHalfWidth(t) - dx) : 0;
  const stalk = y < 0.06 ? smoothstep(0.016 + soft, 0.016 - soft, dx) * smoothstep(-LEAF_STALK - soft, -LEAF_STALK + soft, y) : 0;
  return Math.max(blade, stalk);
}

/**
 * The leaf at a point of its own frame. Mixes its colour into `out`
 * (r, g, b, 0..255) over whatever is there and returns how much of the
 * point it covers, 0..1. `lit` is +1 when the light is on its +x half
 * and -1 when it is on the other: the two halves of a leaf fold up from
 * the rib a little, so one catches the light and one does not, and that
 * is what makes it a leaf and not a green sliver.
 */
export function leafAt(x: number, y: number, soft: number, lit: number, out: number[], bend = 0): number {
  if (y < -LEAF_STALK - soft || y > 1 + soft) return 0;
  const t = clamp01(y);
  const sx = x - bow(bend, t);
  const dx = Math.abs(sx);
  if (dx > LEAF_HALF_WIDTH + soft) return 0;
  const w = leafHalfWidth(t);
  const blade = y > 0 ? smoothstep(-soft, soft, w - dx) : 0;
  const stalk = y < 0.06 ? smoothstep(0.016 + soft, 0.016 - soft, dx) * smoothstep(-LEAF_STALK - soft, -LEAF_STALK + soft, y) : 0;
  const cover = Math.max(blade, stalk);
  if (cover <= 0) return 0;

  let r: number;
  let g: number;
  let b: number;
  if (blade > 0) {
    // The lit half and the shaded half, meeting at the rib.
    const k = smoothstep(-soft * 1.5, soft * 1.5, sx * lit);
    r = LEAF_SHADE[0] + (LEAF_LIT[0] - LEAF_SHADE[0]) * k;
    g = LEAF_SHADE[1] + (LEAF_LIT[1] - LEAF_SHADE[1]) * k;
    b = LEAF_SHADE[2] + (LEAF_LIT[2] - LEAF_SHADE[2]) * k;
    // Each half curls over toward its edge: a little deeper there.
    const curl = smoothstep(0.35, 1, dx / Math.max(w, 1e-6)) * 0.3;
    r += (LEAF_EDGE[0] - r) * curl;
    g += (LEAF_EDGE[1] - g) * curl;
    b += (LEAF_EDGE[2] - b) * curl;
    // The point, yellowed.
    const tip = smoothstep(0.72, 1, t) * 0.55;
    r += (LEAF_TIP[0] - r) * tip;
    g += (LEAF_TIP[1] - g) * tip;
    b += (LEAF_TIP[2] - b) * tip;
    // The rib: a pale line that thins out toward the point.
    const rib = smoothstep(0.012 + soft, 0.012 - soft * 0.5, dx) * (1 - smoothstep(0.55, 0.95, t)) * 0.7;
    r += (LEAF_RIB[0] - r) * rib;
    g += (LEAF_RIB[1] - g) * rib;
    b += (LEAF_RIB[2] - b) * rib;
    // The dark line round the blade.
    const edge = smoothstep(0.03 + soft, 0.0, w - dx) * 0.75;
    r += (LEAF_EDGE[0] - r) * edge;
    g += (LEAF_EDGE[1] - g) * edge;
    b += (LEAF_EDGE[2] - b) * edge;
  } else {
    r = LEAF_EDGE[0];
    g = LEAF_EDGE[1];
    b = LEAF_EDGE[2];
  }
  out[0] += (r - out[0]) * cover;
  out[1] += (g - out[1]) * cover;
  out[2] += (b - out[2]) * cover;
  return cover;
}

/*
  THE LEAF AS A PICTURE, for the leaves that fly (diceBamboo.ts): the
  whole leaf, heel at the bottom and tip at the top, with how much of
  each texel is leaf in the fourth byte.

  PAINTED ONCE FOR THE WHOLE RUN OF THE APP, and kept here as plain
  bytes. It is 4,480 texels, about a millisecond, so there is no
  warm-up job for it: the first effect built pays it, and every one
  after wraps the same bytes in a texture of its own, so what an effect
  frees when it is thrown away is its own.
*/
export const LEAF_PICTURE = {
  /** Texels across the blade, and from the end of the stalk to past the tip. */
  width: 40,
  height: 112,
  /** What the picture covers of the leaf's own frame: -half..half across, from..to along. */
  half: 0.18,
  from: -0.12,
  to: 1.02,
} as const;

let picture: Uint8Array | null = null;
/** How many times the picture has been painted since the app started: for the tests. */
let picturesPainted = 0;

/** The leaf picture, RGBA, row 0 at the stalk: painted now if nothing has painted it yet. */
export function leafPicture(): Uint8Array {
  if (picture) return picture;
  const { width: w, height: h, half, from, to } = LEAF_PICTURE;
  const data = new Uint8Array(w * h * 4);
  const px = [0, 0, 0];
  const soft = half / w;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Outside the leaf the colour is the leaf's own dark edge, so the
      // soft rim blends into that and never into a pale fringe.
      px[0] = LEAF_EDGE[0];
      px[1] = LEAF_EDGE[1];
      px[2] = LEAF_EDGE[2];
      const cover = leafAt(-half + ((x + 0.5) / w) * half * 2, from + ((y + 0.5) / h) * (to - from), soft, -1, px);
      const i = (y * w + x) * 4;
      data[i] = Math.round(px[0]);
      data[i + 1] = Math.round(px[1]);
      data[i + 2] = Math.round(px[2]);
      data[i + 3] = Math.round(cover * 255);
    }
  }
  picturesPainted++;
  picture = data;
  return data;
}

/** Test seams: how often the picture has been painted, and forgetting it. */
export function leafPicturesPaintedForTests(): number {
  return picturesPainted;
}
export function resetLeafPictureForTests(): void {
  picture = null;
}
