import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';

/**
 * PATCHWORK, a coin-shop die (David, 14 Dec 2026: "Make another 10 dice
 * and 4 arenas for the shop").
 *
 * THE DIE IS A QUILT. Space is cut into cubes a third of a side
 * across, and every cube the die's surface passes through is one patch
 * of fabric. The cubes are set half a patch off the die's edges, so no
 * seam ever falls ON an edge: a patch on an edge is folded over it,
 * half on each side, and a patch on a corner wraps all three sides.
 * That is what makes it one quilt pulled over a cube and not six
 * squares of quilt. Six fabrics, each with its own print (dots,
 * gingham, sprigs, ticking, check, cross-hatch); no two patches that
 * share a seam are the same fabric. Every patch is stuffed: light in
 * its middle, falling to a dark seam, with a row of pale running
 * stitches just inside each seam. Round every sticker is a round patch
 * of cream calico, sewn on with the same stitch.
 *
 * IT IS NOT TARTAN OR DENIM. Tartan is one dark plaid, Denim one blue
 * twill. This is many soft colors in fat stuffed squares.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. Scrap fabrics are exactly
 * where a face color sneaks in, so each is an off-shade: dusty rose not
 * red, mustard not yellow, sage not green, cornflower not blue, teal,
 * and cream. tests/shopDiceB.test.ts reads every hex written here, and
 * every texel painted.
 */

/** One fabric: its cloth, the color of its print, and which print. */
interface Fabric { cloth: Rgb; print: Rgb; kind: 'dots' | 'gingham' | 'sprigs' | 'ticking' | 'check' | 'hatch' }
// Colors parsed once: a painter runs 4,096 times a side.
const FABRICS: readonly Fabric[] = [
  { cloth: rgb('#cf6078'), print: rgb('#fbeee6'), kind: 'dots' },
  { cloth: rgb('#c48a22'), print: rgb('#f6e3b0'), kind: 'gingham' },
  { cloth: rgb('#6a9a62'), print: rgb('#f4f0dc'), kind: 'sprigs' },
  { cloth: rgb('#4a72b8'), print: rgb('#e6eefa'), kind: 'ticking' },
  { cloth: rgb('#f1e6cf'), print: rgb('#c9707e'), kind: 'check' },
  { cloth: rgb('#1f747c'), print: rgb('#8fc8c4'), kind: 'hatch' },
];
/** The shade a patch falls to at its seam, the seam itself, and the thread. */
const SEAM_SHADE = rgb('#4a3a3a');
const SEAM = rgb('#2e2424');
const THREAD = rgb('#fff7e6');
const THREAD_DARK = rgb('#7a5a4a');
/** The calico patch round a sticker. */
const CALICO = rgb('#f6ecd6');
const CALICO_SHADE = rgb('#c9b490');

/**
 * How much of its print's color a printed texel takes. At 0.68 the pale prints bleached every fabric and the quilt
 * was a pastel blur on a phone; at this the cloth keeps its color and the print is a pattern on it.
 */
const PRINT = 0.46;
/** How wide a patch is, in texels: a third of a side. */
export const PATCH = SIZE / 3;

/** Which cube of space a point is in: the patch it belongs to. Set half a patch off the die's edges. */
export function patchworkCell(P: Vec): [number, number, number] {
  return [Math.floor(P[0] / PATCH), Math.floor(P[1] / PATCH), Math.floor(P[2] / PATCH)];
}

/**
 * Which fabric a patch is cut from. Two patches that share a seam are
 * a step apart on one axis, and this changes by 1, 2 or 3 in six for
 * such a step, so they never match; a pinch of the patch's own number
 * is NOT added, because that would break exactly that promise.
 */
export function patchworkFabric(cell: readonly number[]): number {
  return (((cell[0] + 2 * cell[1] + 3 * cell[2]) % 6) + 6) % 6;
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makePatchworkPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const ring = kit.STICKER_FRACTION * SIZE;
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const cell = patchworkCell(P);
    const fabric = FABRICS[patchworkFabric(cell)];
    // Where in its patch the point is, -1..1 on each axis, and how far from the nearest seam, in texels.
    const lx = P[0] / PATCH - cell[0] - 0.5;
    const ly = P[1] / PATCH - cell[1] - 0.5;
    const lz = P[2] / PATCH - cell[2] - 0.5;
    const sx = (0.5 - Math.abs(lx)) * PATCH;
    const sy = (0.5 - Math.abs(ly)) * PATCH;
    const sz = (0.5 - Math.abs(lz)) * PATCH;
    const seam = Math.min(sx, sy, sz);

    // The print. Every one is a pattern in space, so it folds over an edge with its patch.
    const weave = (kit.cubeNoise([P[0] * 4 + 1, P[1] * 4 + 7, P[2] * 4 + 3], 3) - 0.5) * 2;
    const worn = fbm(kit.cubeNoise, [P[0] + 9, P[1] + 21, P[2] + 5], [30, 13], [1, 0.5]);
    let ink = 0;
    const q = (a: number, w: number) => Math.abs(a / w - Math.round(a / w)) * w;
    if (fabric.kind === 'dots') {
      ink = smoothstep(2.2, 1.4, Math.hypot(q(P[0], SIZE / 12), q(P[1], SIZE / 12), q(P[2], SIZE / 12)));
    } else if (fabric.kind === 'gingham') {
      const bar = (a: number) => (Math.floor((a + 0.5) / (SIZE / 24)) & 1 ? 0.5 : 0);
      ink = bar(P[0]) + bar(P[1]) + bar(P[2]);
    } else if (fabric.kind === 'sprigs') {
      // A little four-petal flower on every other lattice point.
      const d = Math.hypot(q(P[0], 8), q(P[1], 8), q(P[2], 8));
      const petal = Math.min(Math.hypot(q(P[0], 8) - 1.6, q(P[1], 8), q(P[2], 8)), Math.hypot(q(P[0], 8), q(P[1], 8) - 1.6, q(P[2], 8)), Math.hypot(q(P[0], 8), q(P[1], 8), q(P[2], 8) - 1.6));
      ink = Math.max(smoothstep(1.5, 0.8, petal), smoothstep(1.1, 0.5, d));
    } else if (fabric.kind === 'ticking') {
      const t = (P[0] + P[1] + P[2]) / 3.2;
      ink = smoothstep(0.22, 0.32, Math.abs(t - Math.floor(t) - 0.5));
    } else if (fabric.kind === 'check') {
      const line = (a: number) => smoothstep(0.75, 0.35, q(a, 4));
      ink = Math.min(1, (line(P[0]) + line(P[1]) + line(P[2]) - 1) * 0.8);
    } else {
      const a = (P[0] + P[1] + P[2]) / 2.6;
      const b = (P[0] - P[1] + P[2] * 0.5) / 2.6;
      ink = 0.5 * smoothstep(0.3, 0.42, Math.abs(a - Math.floor(a) - 0.5)) + 0.5 * smoothstep(0.3, 0.42, Math.abs(b - Math.floor(b) - 0.5));
    }
    let px = mix(fabric.cloth, fabric.print, Math.max(0, ink) * PRINT);
    px = mix(px, SEAM_SHADE, Math.max(0, weave) * 0.1 + Math.max(0, -worn) * 0.14);

    // Stuffed: light in the middle of the patch toward one side, falling to shade at the seams.
    const puff = smoothstep(0, 8, seam);
    const lean = (ly - lx - lz) * 0.9;
    px = mix(px, THREAD, puff * smoothstep(-0.1, 0.7, lean) * 0.2);
    px = mix(px, SEAM_SHADE, (1 - puff) * 0.55 + puff * smoothstep(0.1, 0.7, -lean) * 0.25);
    // The running stitch: a row of pale dashes just inside every seam, darker thread on the cream cloth.
    const thread = fabric.kind === 'check' ? THREAD_DARK : THREAD;
    const dash = (a: number) => (Math.abs(a / 5.3 - Math.round(a / 5.3)) < 0.31 ? 1 : 0);
    const row = (s: number) => smoothstep(1.6, 2.1, s) * smoothstep(3.7, 3.2, s);
    let stitch = 0;
    if (sx < 4) stitch = Math.max(stitch, row(sx) * dash(P[1] + P[2]) * (sy > 2.6 && sz > 2.6 ? 1 : 0));
    if (sy < 4) stitch = Math.max(stitch, row(sy) * dash(P[0] + P[2]) * (sx > 2.6 && sz > 2.6 ? 1 : 0));
    if (sz < 4) stitch = Math.max(stitch, row(sz) * dash(P[0] + P[1]) * (sx > 2.6 && sy > 2.6 ? 1 : 0));
    px = mix(px, thread, stitch * 0.92);
    // The seam: a dark line where two patches are sewn together.
    px = mix(px, SEAM, smoothstep(1.1, 0.2, seam) * 0.9);

    // LAST: the round patch of cream calico the sticker sits on, sewn down with a ring of stitches.
    const d = Math.hypot(u, v);
    const edge = ring * 1.14;
    if (d < edge + 2.4) {
      px = mix(px, SEAM, smoothstep(edge + 2.4, edge, d) * smoothstep(ring * 0.9, ring, d) * 0.45);
      let calico = mix(CALICO, CALICO_SHADE, smoothstep(edge - 3, edge, d) * 0.5 + Math.max(0, weave) * 0.12 + Math.max(0, -worn) * 0.15);
      const way = Math.atan2(v, u);
      const sewn = Math.abs((way * 14) / Math.PI - Math.round((way * 14) / Math.PI)) < 0.3 ? 1 : 0;
      calico = mix(calico, THREAD_DARK, sewn * smoothstep(edge - 2.5, edge - 2.1, d) * smoothstep(edge - 0.9, edge - 1.3, d) * 0.9);
      // A ring of it, not a disc: under the sticker the quilt carries on, which is what the shelf card shows.
      px = mix(px, calico, smoothstep(edge + 0.5, edge - 0.5, d) * smoothstep(ring * 0.93, ring * 0.98, d));
    }
    return px;
  };
}

/**
 * A heart's edge, in heart-heights from it (negative inside): the
 * point at the bottom is (0, 0) and the top of the lobes is about 1,
 * y UP. Inigo Quilez's exact heart.
 */
function heart(x: number, y: number): number {
  const px = Math.abs(x);
  if (y + px > 1) return Math.hypot(px - 0.25, y - 0.75) - Math.SQRT2 / 4;
  const m = 0.5 * Math.max(px + y, 0);
  return Math.sqrt(Math.min(px * px + (y - 1) * (y - 1), (px - m) * (px - m) + (y - m) * (y - m))) * Math.sign(px - y);
}

/** How tall the heart on the shelf card is, in texels, and how far below the card's middle its point is. */
const HEART = 25;
const HEART_FOOT = 13.2;

/**
 * The shelf card: a quilted heart, the thing a patchwork quilt has in
 * its middle. Cream calico with the sewn ring round it, and on it a
 * heart pieced from four of the die's own fabrics with their prints,
 * stuffed, with a dark seam where the pieces meet and a running stitch
 * just inside its edge and just outside it. `draw`'s y runs DOWN the
 * picture, so the heart is the right way up.
 */
export function patchworkCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    let px = mix(CALICO, CALICO_SHADE, smoothstep(-18, 24, x + y) * 0.55);
    const hx = x / HEART;
    const hy = (HEART_FOOT - y) / HEART;
    const edge = heart(hx, hy) * HEART;
    // Its shadow on the calico, and the row of stitches that sews it down.
    px = mix(px, CALICO_SHADE, cover(heart((x - 1) / HEART, (HEART_FOOT + 1.4 - y) / HEART) * HEART - 1, 1.6) * 0.8);
    const way = Math.atan2(y - 1.5, x);
    const dashed = Math.abs((way * 11) / Math.PI - Math.round((way * 11) / Math.PI)) < 0.3 ? 1 : 0;
    px = mix(px, THREAD_DARK, dashed * smoothstep(0.75, 0.3, Math.abs(edge - 2.2)) * 0.85);
    if (edge < 1) {
      // Four pieces: the seams cross a little above the middle of the heart.
      const sx = x;
      const sy = y - 0.6;
      const piece = FABRICS[sx < 0 ? (sy < 0 ? 0 : 5) : sy < 0 ? 3 : 1];
      let ink = 0;
      const q = (a: number, w: number) => Math.abs(a / w - Math.round(a / w)) * w;
      if (piece.kind === 'dots') ink = smoothstep(1.7, 1, Math.hypot(q(x + 1.5, 5), q(y, 5)));
      else if (piece.kind === 'gingham') ink = (Math.floor((x + 40) / 2.4) & 1 ? 0.5 : 0) + (Math.floor((y + 40) / 2.4) & 1 ? 0.5 : 0);
      else if (piece.kind === 'ticking') ink = smoothstep(0.2, 0.32, Math.abs((x + y) / 3.4 - Math.floor((x + y) / 3.4) - 0.5));
      else ink = 0.5 * smoothstep(0.3, 0.42, Math.abs((x + y) / 2.8 - Math.floor((x + y) / 2.8) - 0.5)) + 0.5 * smoothstep(0.3, 0.42, Math.abs((x - y) / 2.8 - Math.floor((x - y) / 2.8) - 0.5));
      let cloth = mix(piece.cloth, piece.print, ink * PRINT);
      // Stuffed: light toward the upper left of each piece, dark toward the seams and the edge.
      const seam = Math.min(Math.abs(sx), Math.abs(sy), -edge);
      cloth = mix(cloth, THREAD, smoothstep(1.5, 6, seam) * smoothstep(6, -12, x + y) * 0.3);
      cloth = mix(cloth, SEAM_SHADE, smoothstep(4.5, 0.5, seam) * 0.5 + smoothstep(-4, 14, x + y) * 0.18);
      cloth = mix(cloth, piece.kind === 'check' ? THREAD_DARK : THREAD, dashed * smoothstep(0.7, 0.3, Math.abs(edge + 2.3)) * 0.9);
      cloth = mix(cloth, SEAM, smoothstep(0.9, 0.25, Math.min(Math.abs(sx), Math.abs(sy))) * 0.9);
      cloth = mix(cloth, SEAM, smoothstep(-0.9, 0, edge) * 0.7);
      px = mix(px, cloth, cover(edge));
    }
    return mix(under, px, inRoundel(x, y));
  });
}
