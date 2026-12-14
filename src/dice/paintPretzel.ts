import { cardWith, cover, dot3, fbm, hash3, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { huddleSeats } from './shopPaintKitC';
import { Rope, ruled, shadowed } from './shopPaintKitD';

/**
 * PRETZEL, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * A SHEET OF BAKERY PAPER WITH PRETZELS ON IT. The shell is the pale
 * tan paper a baker wraps things in, ruled in thin lines. In two
 * corners of every side lies a soft pretzel, whole and flat on that
 * side: one rope of glossy brown dough tied the way a pretzel is, two
 * loops by the ring round the sticker, the two ends crossed and
 * pressed onto the bottom of the loop, and the bottom of the loop
 * toward the corner of the dice. That is a heart-shaped pretzel, and it
 * is heart-shaped because the room beside a sticker is: a triangle
 * with its point at the corner. Coarse white salt is stuck along the
 * rope. There is one in EVERY corner of every side: the review the
 * day it was built tried two a side, and the dice was a bare paper
 * cube with brown brackets on it. What the review did change is the
 * dough: at two texels the rope was wire, and with the paper's ruled
 * lines beside it the four knots of a side read as a lattice, so the
 * rope is now FAT (soft pretzels are), its dark outline is thinner
 * than its shine, and the ruling is fainter.
 *
 * NOT THE COOKIE, NOT THE GINGERBREAD. Both of those are brown all
 * over. This is pale paper with dark knots on it: the brown is the
 * pretzels alone, and there is nothing on it but salt.
 *
 * LIGHT IS PAINTED IN: the rope is round (lit along one side, dark
 * along the other, a wet shine down its middle), one strand throws a
 * shadow on the other where they cross, every grain of salt has a
 * shaded side, and each pretzel throws a shadow on the paper.
 */

const PAPER = rgb('#e9d3a4');
const PAPER_LIT = rgb('#f6e8c8');
const PAPER_SHADE = rgb('#c4a56c');
const PAPER_LINE = rgb('#5f7fa6');
const SHADOW = rgb('#7a5a34');
const CRUST = rgb('#9a4f1c');
const CRUST_LIT = rgb('#c9792f');
const CRUST_DEEP = rgb('#5a290e');
const GLOSS = rgb('#f3cd95');
const INK = rgb('#34170a');
const SALT = rgb('#fffdf6');
const SALT_SHADE = rgb('#bfb39c');
/** The plate the pretzel on the shelf card lies on. */
const PLATE = rgb('#fbf4e2');
const PLATE_SHADE = rgb('#dccfae');

/** How far in from the middle of its side, along both axes, a pretzel sits. */
export const PRETZEL_SEAT = 21.55;
/** Half the thickness of the rope of dough, in texels. */
export const PRETZEL_ROPE = 2.3;
/**
 * The knot, as the points the middle of the rope runs through, in the
 * pretzel's own frame: x across, y toward the middle of the side. One
 * end, up through the crossing, round the left loop, down round the
 * bottom, up round the right loop, back through the crossing to the
 * other end.
 */
export const PRETZEL_KNOT: readonly (readonly [number, number])[] = [
  [5.0, -6.3], [2.6, -3.4], [0, -0.5], [-3.3, 2.6], [-7.2, 4.8], [-10.8, 3.6], [-11.5, 0.9], [-8.1, -3.2], [-4.9, -6.3], [-2.7, -8.6],
  [0, -9.5],
  [2.7, -8.6], [4.9, -6.3], [8.1, -3.2], [11.5, 0.9], [10.8, 3.6], [7.2, 4.8], [3.3, 2.6], [0, -0.5], [-2.6, -3.4], [-5.0, -6.3],
];
const ROPE = new Rope(PRETZEL_KNOT);
const HALF_WAY = ROPE.pieces / 2;
/** Where along the rope a grain of salt is stuck, 0..1. */
export const PRETZEL_SALT: readonly number[] = [0.14, 0.3, 0.5, 0.7, 0.86];
const GRAINS = PRETZEL_SALT.map((t, i) => {
  const [x, y] = ROPE.at(t);
  return [x + (hash3(i, 3, 7) - 0.5) * 1.1, y + (hash3(i, 9, 2) - 0.5) * 1.1] as const;
});

/**
 * What of a pretzel covers a point, in its own frame: how far outside
 * the dough it is (negative inside), how far from the middle of each
 * of the two halves of the rope, and how much of a grain of salt.
 * Exported so the shelf card draws the same pretzel, bigger, and the
 * test can measure it.
 */
export function pretzelAt(lx: number, ly: number, scale = 1): { edge: number; first: ReturnType<Rope['near']>; second: ReturnType<Rope['near']>; salt: number; saltLit: number } {
  const x = lx / scale;
  const y = ly / scale;
  const first = ROPE.near(x, y, 0, HALF_WAY);
  const second = ROPE.near(x, y, HALF_WAY, ROPE.pieces);
  let salt = 0;
  let saltLit = 0;
  for (const [gx, gy] of GRAINS) {
    const d = Math.max(Math.abs(x - gx), Math.abs(y - gy));
    if (d < 1.3) {
      salt = Math.max(salt, smoothstep(0.95 + 0.35 / scale, 0.95 - 0.35 / scale, d));
      saltLit = (y - gy - (x - gx)) / 1.6;
    }
  }
  return { edge: (Math.min(first.d, second.d) - PRETZEL_ROPE) * scale, first, second, salt, saltLit };
}

/** One half of the rope, round and glossy, laid over what is there. */
function strand(px: Rgb, x: number, y: number, hit: ReturnType<Rope['near']>, scale: number): Rgb {
  const across = hit.d / PRETZEL_ROPE;
  if (across > 1.3) return px;
  // Which side of the rope the point is on, toward the light or away from it.
  const side = ((y - hit.y) - (x - hit.x)) / (PRETZEL_ROPE * 1.4);
  let dough = side > 0 ? mix(CRUST, CRUST_LIT, side * 1.25) : mix(CRUST, CRUST_DEEP, -side * 1.1);
  // The wet shine an egg wash leaves: a bright line a little toward the light.
  dough = mix(dough, GLOSS, smoothstep(0.35, 0.8, side) * smoothstep(0.95, 0.6, across) * 0.6);
  dough = mix(dough, INK, smoothstep(0.76, 1.0, across) * 0.8);
  return mix(px, dough, cover((hit.d - PRETZEL_ROPE) * scale));
}

/** A pretzel laid over what is there. */
function drawPretzel(px: Rgb, lx: number, ly: number, scale: number, shade: Rgb): Rgb {
  if (Math.hypot(lx, ly + 2 * scale) > 18 * scale) return px;
  const part = pretzelAt(lx, ly, scale);
  const x = lx / scale;
  const y = ly / scale;
  let out = shadowed(px, shade, part.edge, 2.4 * scale, 0.5);
  out = strand(out, x, y, part.first, scale);
  // The second half lies over the first where they cross, and darkens it there.
  if (part.first.d < PRETZEL_ROPE) out = mix(out, CRUST_DEEP, smoothstep(PRETZEL_ROPE + 1.7, PRETZEL_ROPE + 0.1, part.second.d) * 0.75);
  out = strand(out, x, y, part.second, scale);
  if (part.edge < 0) out = mix(out, part.saltLit > 0 ? SALT : mix(SALT, SALT_SHADE, 0.75), part.salt);
  return out;
}

export function makePretzelPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const pretzels = new kit.StickerSheet([...huddleSeats(kit.FACE_FRAMES, true, PRETZEL_SEAT, 18), ...huddleSeats(kit.FACE_FRAMES, false, PRETZEL_SEAT, 18)]);
  const ring = { plate: CRUST_DEEP, band: CRUST_DEEP, lit: CRUST, shade: INK, width: 0.13, shadow: 0.4 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];

    // The paper: soft and a little creased, ruled in thin lines.
    const soft = fbm(kit.cubeNoise, P, [32, 14, 6], [1, 0.6, 0.35]);
    let px: Rgb = soft > 0 ? mix(PAPER, PAPER_LIT, soft * 1.5) : mix(PAPER, PAPER_SHADE, -soft * 1.3);
    px = mix(px, PAPER_LINE, ruled(P, 8, 0.45) * 0.36);

    for (const hit of pretzels.hits(P)) px = drawPretzel(px, hit.lx, hit.ly, 1, SHADOW);

    return ringed(px, dot3(P, F.u), dot3(P, F.v), radius, ring);
  };
}

/** The shelf card: one pretzel on a pale plate, loops up. */
export function pretzelCard(shell: Painter): Painter {
  const scale = 1.38;
  return cardWith(shell, (x, y, under) => {
    const px = mix(PLATE, PLATE_SHADE, smoothstep(-16, 20, x + y) * 0.85);
    // The card's rows run downward: the loops are up the picture, which is -y here.
    return mix(under, drawPretzel(px, x, -(y - 2.6), scale, SHADOW), inRoundel(x, y));
  });
}
