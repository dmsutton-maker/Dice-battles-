import { cardWith, cover, dot3, fbm, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats } from './shopPaintKitC';
import { box, disc, gingham, laid, lit, shadowed } from './shopPaintKitD';

/**
 * PANCAKES, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * A STACK OF PANCAKES ON A BLUE CHECKED CLOTH. The shell is a
 * blueberry-blue gingham tablecloth. In two corners of every side is
 * a stack of three golden pancakes, whole and flat on that side, seen
 * from a little above: the round browned top of the top cake, a
 * square pat of butter on it, dark maple syrup pooled round the
 * butter and running down the front, and the pale rims of the three
 * cakes below it. In the other two corners is a spoon of whipped
 * cream with three blueberries on it.
 *
 * (The first Pancakes had the stack drawn flat from the side, three
 * cakes tapering to the corner of the dice: turned 45 degrees and four
 * texels thick, they were a bundle of sticks on a phone. A round top
 * is round whichever way it is turned, so the stack is now seen from
 * above the plate, short and wide, and the shelf card is the same
 * stack twice the size. The second was seen from too low: its top was
 * a third as tall as it was wide, browned, with syrup over most of
 * it, and on a phone it was a small brown oval that could have been
 * a cookie. The review the day it was built raised the eye: the top
 * is now half as tall as it is wide and GOLDEN, the rims are a
 * narrow band under it, the syrup is a dark pool round a pat of
 * butter half as big again, and three runs over the lip.)
 *
 * NOT CHICKEN & WAFFLES. That dice is golden all over, a waffle's
 * grid with drumsticks on it. This one is BLUE, and its gold is only
 * the round cakes, with no grid anywhere.
 *
 * THE BLUE FACE. The cloth is a dusty blueberry, 54 ΔLab from the
 * nearest face (Purple) and far duller than the Blue sticker, and
 * every sticker sits in a white ring like the rim of a plate.
 * tests/shopDiceD.test.ts reads every hex written here and measures
 * every texel painted.
 *
 * LIGHT IS PAINTED IN: the top is browned in the middle and pale at
 * its rim, every rim below it is lit above and shaded where it sits
 * on the next, the syrup shines, the butter has a lit top and a
 * shaded side, and the berries are balls with a bloom on them.
 */

const CLOTH = rgb('#4a5a94');
const CLOTH_PALE = rgb('#6f82c0');
const CLOTH_DEEP = rgb('#34427a');
const SHADOW = rgb('#1c2450');
const CAKE = rgb('#eec47c');
const CAKE_LIT = rgb('#fae2ae');
const CAKE_TOP = rgb('#b9722a');
const CAKE_BROWN = rgb('#e6a852');
const CAKE_SHADE = rgb('#96601f');
const INK = rgb('#3d2008');
const SYRUP = rgb('#6e2c0c');
const SYRUP_LIT = rgb('#cf8236');
const BUTTER = rgb('#fff1a8');
const BUTTER_LIT = rgb('#fffbe4');
const BUTTER_SHADE = rgb('#d9b85a');
const WHIP = rgb('#fffaf0');
const WHIP_SHADE = rgb('#c2cbe6');
const BERRY = rgb('#262a66');
const BERRY_LIT = rgb('#8490da');
const BERRY_INK = rgb('#0f1130');
/** The plate under the stack on the shelf card. */
const PLATE = rgb('#f4f6fb');
const PLATE_SHADE = rgb('#aab4d6');

/** How far in from the middle of its side, along both axes, a stack sits. */
export const PANCAKES_SEAT = 22.05;
/** A cake as it looks from a little above: half its width, and half the height its round top looks from there. */
export const PANCAKES_CAKE: readonly [number, number] = [10.3, 5.2];
/** How many cakes are in the stack, and how tall the rim of each is, in texels. */
export const PANCAKES_HIGH = 3;
export const PANCAKES_RIM = 1.6;
/** The pat of butter: across, up from the middle of the top, half its width and half its height. */
export const PANCAKES_BUTTER: readonly [number, number, number, number] = [-0.4, 0.5, 3.0, 1.9];
/** Runs of syrup down the front of the stack: where across, and how far down the rims each comes, in texels. */
export const PANCAKES_DRIPS: readonly (readonly [number, number])[] = [[-5.6, 3.6], [1.0, 2.3], [6.0, 3.0]];
/** How far in the spoon of cream sits, and its blueberries: across, up, and radius. */
export const PANCAKES_CREAM_SEAT = 23;
export const PANCAKES_BERRIES: readonly (readonly [number, number, number])[] = [[-3.3, -1.5, 3.3], [3.3, -1.5, 3.3], [0, 2.9, 3.1]];

/**
 * How much of each part of a stack covers a point, in its own frame (x
 * across, y up the stack): its edge in texels (negative inside), the
 * edge of its round top, how far down the rims a point is (in cakes: 0
 * at the lip of the top, PANCAKES_HIGH at the bottom), and the edges of
 * the syrup and of the butter.
 */
export function pancakesAt(lx: number, ly: number, scale = 1): { edge: number; top: number; down: number; syrup: number; butter: number } {
  const x = lx / scale;
  const y = ly / scale;
  const [rx, ry] = PANCAKES_CAKE;
  const tall = PANCAKES_HIGH * PANCAKES_RIM;
  const top = oval(x, y - tall / 2, rx, ry);
  const edge = Math.min(top, oval(x, y + tall / 2, rx, ry), Math.max(Math.abs(x) - rx, Math.abs(y) - tall / 2));
  // The near lip of the top: the rims hang from it, so they curve as it does.
  const lip = tall / 2 - ry * Math.sqrt(Math.max(0, 1 - (x * x) / (rx * rx)));
  const down = (lip - y) / PANCAKES_RIM;
  const [bx, by, bw, bh] = PANCAKES_BUTTER;
  const butter = box(x - bx, y - tall / 2 - by, bw, bh, 0.6);
  // The syrup: a pool on the top round the butter, and runs over the lip and down the front, each ending in a round drop.
  const a = Math.atan2((y - tall / 2 - by) * 2.2, x - bx);
  let syrup = Math.max(oval(x - bx, y - tall / 2 - by + 0.2, 6.3 + 0.6 * Math.cos(a * 5 + 1), 3.3 + 0.3 * Math.cos(a * 5 + 1)), top + 0.9);
  for (const [dx, long] of PANCAKES_DRIPS) {
    const end = lip - long;
    syrup = Math.min(syrup, Math.max(Math.abs(x - dx) - 1.15, y - tall / 2 - by + 2.4, end - y), disc(x - dx, y - end, 1.55));
  }
  syrup = Math.max(syrup, edge + 0.4);
  return { edge: edge * scale, top: top * scale, down, syrup: syrup * scale, butter: butter * scale };
}

/** A stack laid over what is there. */
function drawStack(px: Rgb, lx: number, ly: number, scale: number, bake: number, shade: Rgb): Rgb {
  const part = pancakesAt(lx, ly, scale);
  if (part.edge > 4 * scale) return px;
  let out = shadowed(px, shade, part.edge, 3.4 * scale, 0.7);
  if (part.edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale;
  const [rx, ry] = PANCAKES_CAKE;
  let gold: Rgb;
  if (part.top < 0) {
    // The top of the top cake: browned across its middle, patchy the way a griddle leaves it, pale at its rim.
    const from = Math.hypot(x / rx, (y - (PANCAKES_HIGH * PANCAKES_RIM) / 2) / ry);
    gold = mix(CAKE_BROWN, CAKE_TOP, smoothstep(0.1, 0.45, bake) * 0.12);
    gold = mix(gold, CAKE, smoothstep(0.7, 0.9, from));
    gold = mix(gold, CAKE_LIT, smoothstep(0.78, 0.96, from) * smoothstep(2, -6, x) * 0.7);
  } else {
    // A rim: pale gold, lighter toward the light, with a thin browned line where it meets the cake below.
    const f = part.down - Math.floor(part.down);
    gold = mix(CAKE, CAKE_LIT, smoothstep(0.6, 0.1, f) * 0.5 + smoothstep(2, -9, x) * 0.45);
    gold = mix(gold, CAKE_SHADE, smoothstep(4, rx, x) * 0.4);
    gold = mix(gold, CAKE_TOP, smoothstep(0.55, 0.85, f) * (part.down < PANCAKES_HIGH - 0.5 ? 0.9 : 0));
  }
  out = laid(out, gold, INK, part.edge, 0.9 * scale);
  // Syrup: dark and wet, lighter where it is thin, with a line of light down each run.
  if (part.syrup < 0.6) {
    let wet = mix(SYRUP, SYRUP_LIT, smoothstep(-0.9 * scale, -0.1 * scale, part.syrup) * 0.3);
    for (const [dx] of PANCAKES_DRIPS) wet = mix(wet, SYRUP_LIT, smoothstep(0.55, 0.1, Math.abs(x - dx + 0.35)) * (part.top < 0 ? 0 : 0.7));
    out = mix(out, wet, cover(part.syrup));
  }
  // Butter: a pale pat with a lit top and a shaded side.
  const by = y - (PANCAKES_HIGH * PANCAKES_RIM) / 2 - PANCAKES_BUTTER[1];
  let pat = mix(BUTTER, BUTTER_LIT, smoothstep(-0.6, 0.9, by) * 0.9);
  pat = mix(pat, BUTTER_SHADE, smoothstep(-0.5, -1.3, by) * 0.9 + smoothstep(0.8, 2.6, x - PANCAKES_BUTTER[0]) * 0.4);
  return laid(out, pat, CAKE_SHADE, part.butter, 0.5 * scale);
}

/** A spoon of whipped cream with three blueberries on it, laid over what is there. */
function drawCream(px: Rgb, lx: number, ly: number, scale: number, shade: Rgb): Rgb {
  const x = lx / scale;
  const y = ly / scale;
  // The cream: a soft round heap with a scalloped edge.
  const a = Math.atan2(y, x);
  const heap = (Math.hypot(x, y) - 7.1 - 0.75 * Math.cos(a * 6)) * scale;
  let berries = 99;
  let bx = 0;
  let by = 0;
  let br = 1;
  for (const [cx, cy, r] of PANCAKES_BERRIES) {
    const e = disc(x - cx, y - cy, r);
    if (e < berries) { berries = e; bx = x - cx; by = y - cy; br = r; }
  }
  berries *= scale;
  if (heap > 4 * scale) return px;
  let out = shadowed(px, shade, heap, 3.2 * scale, 0.6);
  let whip = mix(WHIP, WHIP_SHADE, smoothstep(-3.2, 0, heap / scale) * 0.75 + smoothstep(2.6 * scale, 0, berries) * 0.6);
  // The swirl a piping bag leaves.
  whip = mix(whip, WHIP_SHADE, smoothstep(0.5, 0.9, Math.cos(a * 3 + Math.hypot(x, y) * 0.9)) * 0.3);
  out = mix(out, whip, cover(heap));
  const light = lit(bx, by, br);
  let berry = light > 0 ? mix(BERRY, BERRY_LIT, light * 0.75) : mix(BERRY, BERRY_INK, -light * 0.8);
  // The little crown a blueberry has, and its bloom.
  berry = mix(berry, BERRY_INK, smoothstep(1.2, 0.5, Math.hypot(bx - 0.5, by + 0.4)) * 0.85);
  berry = mix(berry, BERRY_LIT, smoothstep(1.0, 0.3, Math.hypot(bx + 1.3, by - 1.3)) * 0.9);
  return laid(out, berry, BERRY_INK, berries, 0.75 * scale);
}

export function makePancakesPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const stacks = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, true, PANCAKES_SEAT, 16));
  const creams = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, false, PANCAKES_CREAM_SEAT, 13));
  const ring = { plate: WHIP, band: WHIP, lit: BUTTER_LIT, shade: WHIP_SHADE, width: 0.13, shadow: 0.55 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];

    // The cloth: blue gingham, soft, with the thread showing.
    const soft = fbm(kit.cubeNoise, P, [30, 14], [1, 0.5]);
    const check = gingham(P, 8);
    let px: Rgb = check < 1 ? mix(CLOTH_PALE, CLOTH, check) : mix(CLOTH, CLOTH_DEEP, check - 1);
    px = mix(px, soft > 0 ? CLOTH_PALE : SHADOW, Math.abs(soft) * 0.3);
    const thread = kit.cubeNoise([P[0] * 3 + 2, P[1] * 3 + 6, P[2] * 3 + 9], 3) - 0.5;
    px = mix(px, CLOTH_DEEP, Math.max(0, thread) * 0.3);

    const bake = kit.cubeNoise([P[0] + 5, P[1] + 8, P[2] + 2], 7) - 0.5;
    for (const hit of creams.hits(P)) px = drawCream(px, hit.lx, hit.ly, 1, SHADOW);
    for (const hit of stacks.hits(P)) px = drawStack(px, hit.lx, hit.ly, 1, bake, SHADOW);

    return ringed(px, dot3(P, F.u), dot3(P, F.v), radius, ring);
  };
}

/** The shelf card: the same stack on a plate, twice the size, on the blue cloth. */
export function pancakesCard(shell: Painter): Painter {
  const scale = 1.75;
  return cardWith(shell, (x, y, under) => {
    let px = mix(CLOTH_PALE, CLOTH, smoothstep(-18, 18, x * 0.4 + y) * 0.9);
    // The plate: a pale oval under the stack, with a shaded rim.
    const plate = oval(x, y - 9.5, 20.4, 8.4);
    px = mix(px, SHADOW, cover(plate - 1.6, 1.4) * 0.5);
    px = mix(px, mix(PLATE, PLATE_SHADE, smoothstep(-2.4, 0, plate) * 0.8), cover(plate));
    // The card's rows run downward: the butter is up the picture, which is -y here.
    return mix(under, drawStack(px, x, -(y - 1.2), scale, Math.sin(x * 0.9 + 1) * Math.sin(y * 1.3) * 0.3, PLATE_SHADE), inRoundel(x, y));
  });
}
