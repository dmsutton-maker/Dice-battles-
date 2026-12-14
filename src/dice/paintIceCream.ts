import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats, huddleSeats, seg } from './shopPaintKitC';
import { disc, laid, lit, shadowed } from './shopPaintKitD';

/**
 * ICE CREAM, a coin-shop dice (14 Dec 2026, the second shop round, and
 * the showpiece of its five: it alone does something, diceIceCream.ts).
 *
 * NEAPOLITAN IN A CONE, ON PARLOR BLUE. In two corners of every side
 * is an ice cream cone, whole and flat on that side: a wafer cone
 * with its point at the corner of the dice, and three scoops on it
 * side by side along the ring round the sticker, strawberry, vanilla
 * and chocolate, with a cherry on the vanilla. In the other two
 * corners is a pair of cherries on their stalks. The shell is the
 * pale blue of an ice cream parlor's awning, in broad soft stripes,
 * and every sticker sits in a ring of wafer.
 *
 * THE COLORS KEEP OFF THE STICKERS. The shell is a pale sky, lighter
 * and grayer than the Blue face by a long way; the strawberry is a
 * pale pink, nothing like Red or Purple; and a cherry is a deep
 * crimson, darker than the Red sticker (21 ΔLab from it) and never
 * beside it.
 * tests/shopDiceD.test.ts reads every hex written here and measures
 * every texel painted.
 *
 * LIGHT IS PAINTED IN: every scoop is a ball, lit on one side and
 * shaded on the other, with a ruffle where the scoop cut it; the cone
 * is crossed with the wafer's grid and darker down one side; a cherry
 * has a shine; and each thing throws a shadow on the blue.
 */

const SKY = rgb('#9fd4f2');
const SKY_PALE = rgb('#c3e6fa');
const SKY_SHADE = rgb('#79b6dc');
const SHADOW = rgb('#3f7fa8');
const CONE = rgb('#d99a4e');
const CONE_LIT = rgb('#f2c886');
const CONE_LINE = rgb('#a5672a');
const INK = rgb('#5a3214');
const PINK = rgb('#f7a3bd');
const PINK_LIT = rgb('#ffd6e2');
const PINK_SHADE = rgb('#d6708f');
const VANILLA = rgb('#fff3d6');
const VANILLA_LIT = rgb('#fffdf4');
const VANILLA_SHADE = rgb('#dfc594');
const CHOC = rgb('#7a4a2c');
const CHOC_LIT = rgb('#ad7850');
const CHOC_SHADE = rgb('#4c2a17');
const CHERRY = rgb('#98102c');
const CHERRY_LIT = rgb('#e8a0b0');
const CHERRY_DEEP = rgb('#650a1b');
const STALK = rgb('#4c7a2a');
const SPARK = rgb('#fffdf8');

/** How far in from the middle of its side, along both axes, the middle of the cone's rim sits. */
export const ICECREAM_SEAT = 23.4;
/** The cone: half the width of its rim, and how far below the rim its point is. */
export const ICECREAM_CONE: readonly [number, number] = [7.8, 10.3];
/** The three scoops, the two at the back first: across, up from the rim, and radius. */
export const ICECREAM_SCOOPS: readonly (readonly [number, number, number])[] = [[-8.1, 4.1, 5.2], [8.1, 4.1, 5.2], [0, 2.7, 5.5]];
/** The cherry on the vanilla: up from the rim, and its radius. */
export const ICECREAM_CHERRY: readonly [number, number] = [6.1, 1.9];
/** How far in a pair of cherries sits; each cherry's distance across, height and radius; and where the stalks join. */
export const ICECREAM_PAIR_SEAT = 22.9;
export const ICECREAM_PAIR: readonly [number, number, number] = [5.2, -2.6, 4.8];
export const ICECREAM_JOIN: readonly [number, number] = [0.6, 8.6];

const FLAVORS: readonly (readonly [Rgb, Rgb, Rgb])[] = [[PINK, PINK_LIT, PINK_SHADE], [CHOC, CHOC_LIT, CHOC_SHADE], [VANILLA, VANILLA_LIT, VANILLA_SHADE]];

/**
 * How much of each part of a cone covers a point, in its own frame (x
 * across, y up from the rim of the cone; its point is down): the edges
 * of the cone, of the nearest scoop in front, and of the cherry, in
 * texels (negative inside), and which scoop that is.
 */
export function iceCreamAt(lx: number, ly: number, scale = 1): { edge: number; cone: number; scoop: number; which: number; cherry: number } {
  const x = lx / scale;
  const y = ly / scale;
  const [rim, deep] = ICECREAM_CONE;
  // The cone: a triangle, point down, with a rounded rim.
  const slope = Math.hypot(deep, rim);
  const cone = Math.max((Math.abs(x) * deep - (y + deep) * rim) / slope, y - 0.8);
  let scoop = 99;
  let which = -1;
  ICECREAM_SCOOPS.forEach(([sx, sy, r], i) => {
    // A ball, with a ruffle along its lower edge where the scoop cut it.
    const e = disc(x - sx, y - sy, r + (y < sy ? 0.45 * Math.cos((x - sx) * 2.3) * smoothstep(0, -r * 0.6, y - sy) : 0));
    // The one in front is asked last, and wins wherever it covers.
    if (e < 0.5) { which = i; scoop = e; } else if (which < 0) scoop = Math.min(scoop, e);
  });
  const cherry = disc(x, y - ICECREAM_CHERRY[0], ICECREAM_CHERRY[1]);
  return { edge: Math.min(cone, scoop) * scale, cone: cone * scale, scoop: scoop * scale, which, cherry: cherry * scale };
}

/** A cherry: a deep red ball with a shine. `x, y` from its middle. */
function cherryBall(x: number, y: number, r: number): Rgb {
  const light = lit(x, y, r);
  const ball = light > 0 ? mix(CHERRY, CHERRY_LIT, light * 0.4) : mix(CHERRY, CHERRY_DEEP, -light * 0.9);
  return mix(ball, SPARK, smoothstep(r * 0.34, r * 0.12, Math.hypot(x + r * 0.36, y - r * 0.36)) * 0.9);
}

/** A cone of three scoops laid over what is there. */
function drawCone(px: Rgb, lx: number, ly: number, scale: number, shade: Rgb): Rgb {
  const part = iceCreamAt(lx, ly, scale);
  if (part.edge > 4 * scale) return px;
  let out = shadowed(px, shade, part.edge, 3.4 * scale, 0.6);
  if (part.edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale;
  // The wafer: its grid of two sets of lines, lighter down one side, and a pale band at the rim.
  const grid = Math.min(Math.abs(((x + y * 0.75 + 40) % 3.3) - 1.65), Math.abs(((x - y * 0.75 + 40) % 3.3) - 1.65));
  let wafer = mix(CONE, CONE_LIT, smoothstep(3, -4, x) * 0.7);
  wafer = mix(wafer, CONE_LINE, smoothstep(1.0, 1.5, grid) * 0.8);
  wafer = mix(wafer, CONE_LIT, smoothstep(-2.2, -0.6, y) * 0.6);
  out = laid(out, wafer, INK, part.cone, 0.95 * scale);
  if (part.which >= 0) {
    const [sx, sy, r] = ICECREAM_SCOOPS[part.which];
    const [flavor, pale, deepShade] = FLAVORS[part.which];
    const light = lit(x - sx, y - sy, r);
    let ball = light > 0 ? mix(flavor, pale, light * 0.9) : mix(flavor, deepShade, -light * 0.75);
    // A soft shine toward the light.
    ball = mix(ball, pale, smoothstep(r * 0.42, r * 0.12, Math.hypot(x - sx + r * 0.38, y - sy - r * 0.38)) * 0.7);
    out = laid(out, ball, deepShade, part.scoop, 0.85 * scale);
  }
  return mix(out, cherryBall(x, y - ICECREAM_CHERRY[0], ICECREAM_CHERRY[1]), cover(part.cherry));
}

/** How much of a pair of cherries covers a point, in its own frame (x across, y up to where the stalks join). */
export function cherriesAt(lx: number, ly: number, scale = 1): { edge: number; fruit: number; side: number; stalk: number } {
  const x = lx / scale;
  const y = ly / scale;
  const [across, up, r] = ICECREAM_PAIR;
  const side = x < 0 ? -1 : 1;
  const fruit = disc(Math.abs(x) - across, y - up, r);
  // A stalk from the top of each cherry, bowed, up to where they join.
  const bow = (sign: number) => {
    const fx = sign * (across - 0.6);
    const fy = up + r - 0.8;
    const mx = (fx + ICECREAM_JOIN[0]) / 2 - sign * 0.5;
    const my = (fy + ICECREAM_JOIN[1]) / 2 + 0.6;
    return Math.min(seg(x, y, fx, fy, mx, my), seg(x, y, mx, my, ICECREAM_JOIN[0], ICECREAM_JOIN[1])) - 0.75;
  };
  const stalk = Math.min(bow(-1), bow(1));
  return { edge: Math.min(fruit, stalk) * scale, fruit: fruit * scale, side, stalk: stalk * scale };
}

/** A pair of cherries laid over what is there. */
function drawCherries(px: Rgb, lx: number, ly: number, scale: number, shade: Rgb): Rgb {
  const part = cherriesAt(lx, ly, scale);
  if (part.edge > 4 * scale) return px;
  let out = shadowed(px, shade, part.edge, 3.2 * scale, 0.6);
  out = mix(out, STALK, cover(part.stalk));
  const [across, up, r] = ICECREAM_PAIR;
  return laid(out, cherryBall(lx / scale - part.side * across, ly / scale - up, r), CHERRY_DEEP, part.fruit, 0.85 * scale);
}

export function makeIceCreamPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const cones = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, true, ICECREAM_SEAT, 18));
  const pairs = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, false, ICECREAM_PAIR_SEAT, 16));
  const ring = { plate: CONE, band: CONE, lit: CONE_LIT, shade: CONE_LINE, width: 0.15, shadow: 0.4 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The shell: parlor blue in broad soft stripes that run round the dice, like an awning.
    const soft = fbm(kit.cubeNoise, P, [30, 14, 6], [1, 0.6, 0.3]);
    const stripe = Math.sin((P[0] + P[1] + P[2]) * 0.2);
    let px: Rgb = mix(SKY, SKY_PALE, smoothstep(-0.25, 0.25, stripe) * 0.75);
    px = soft > 0 ? mix(px, SKY_PALE, soft * 0.9) : mix(px, SKY_SHADE, -soft * 1.1);

    for (const hit of pairs.hits(P)) px = drawCherries(px, hit.lx, hit.ly, 1, SHADOW);
    for (const hit of cones.hits(P)) px = drawCone(px, hit.lx, hit.ly, 1, SHADOW);

    // The ring of wafer round the sticker, crossed with its grid.
    px = ringed(px, u, v, radius, ring);
    const d = Math.hypot(u, v);
    if (d > radius * 1.03 && d < radius * 1.16) {
      const turn = Math.atan2(v, u) * 14;
      px = mix(px, CONE_LINE, smoothstep(0.75, 0.95, Math.abs(Math.sin(turn))) * 0.55);
    }
    return px;
  };
}

/** The shelf card: one cone of three scoops, with a cherry and its stalk on top. */
export function iceCreamCard(shell: Painter): Painter {
  const scale = 1.36;
  return cardWith(shell, (x, y, under) => {
    let px = mix(SKY_PALE, SKY, smoothstep(-18, 18, x * 0.4 + y) * 0.9);
    // The card's rows run downward: the scoops are up the picture, which is -y here.
    const lx = x;
    const ly = -(y - 5.6);
    // The cherry's stalk, which the dice has no room for.
    const top = (ICECREAM_CHERRY[0] + ICECREAM_CHERRY[1] - 0.4) * scale;
    px = mix(px, STALK, cover(Math.min(seg(lx, ly, 0, top, 1.6, top + 3.2), seg(lx, ly, 1.6, top + 3.2, 4.4, top + 5)) - 0.8));
    return mix(under, drawCone(px, lx, ly, scale, SHADOW), inRoundel(x, y));
  });
}
