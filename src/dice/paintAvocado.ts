import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { disc, laid, leanSeats, lit, pear, shadowed } from './shopPaintKitD';

/**
 * AVOCADO, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * AVOCADOS ON PALE LIME. In two corners of every side is half an
 * avocado, cut side up: a dark skin round it, green flesh that pales
 * to butter yellow toward the middle, and the round brown stone in
 * its fat end. In the other two corners is a whole one, dark and
 * pebbled. Each lies whole and flat on its side with its fat end in
 * the corner of the dice and its narrow end along the edge beside the
 * sticker, and the four of a side go round the sticker like a
 * pinwheel: that is the longest a thing can be in the room a side has
 * (about 27 texels of its 64).
 *
 * THE GREEN FACE. The shell is a pale YELLOW lime, far lighter and
 * yellower than the Green sticker (42 ΔLab from it, where a shell
 * needs 28), and every sticker sits in a ring the color of the dark
 * skin, so Green never touches the shell. The flesh greens are yellow
 * greens too. tests/shopDiceD.test.ts reads every hex written here
 * and measures every texel painted.
 *
 * LIGHT IS PAINTED IN: the stone is a ball with a shine and a shadow
 * in its hollow, the flesh is deeper toward the skin, the whole fruit
 * is pebbled with a soft highlight along it, and each throws a shadow
 * on the shell.
 */

const LIME = rgb('#cfe38a');
const LIME_LIT = rgb('#e4f1b2');
const LIME_SHADE = rgb('#b3cb6a');
const SHADOW = rgb('#6f8440');
const SKIN = rgb('#2c3a18');
const SKIN_LIT = rgb('#5f7a34');
const SKIN_SHINE = rgb('#93a85c');
const SKIN_DEEP = rgb('#182209');
const FLESH_RIM = rgb('#a3c94e');
const FLESH = rgb('#dbe57e');
const FLESH_MID = rgb('#f6f1b4');
const STONE = rgb('#8a4a22');
const STONE_LIT = rgb('#cf9358');
const STONE_DEEP = rgb('#4a240e');
const SPARK = rgb('#fff6e0');
/** The board the avocado on the shelf card lies on. */
const BOARD = rgb('#f3ead2');
const BOARD_SHADE = rgb('#d6c49c');

/** How far in from the middle of its side, along both axes, the fat end of an avocado sits. */
export const AVOCADO_SEAT = 22.6;
/** How far round from the line out to the corner its narrow end points, in radians: along the edge, and a little outward. */
export const AVOCADO_LEAN = 2.03;
/** Its shape: how far from the middle of the fat end to the middle of the narrow one, and the radius of each. */
export const AVOCADO_SHAPE: readonly [number, number, number] = [14.6, 8.1, 3.7];
/** The stone: how far up from the middle of the fat end, and its radius. */
export const AVOCADO_STONE: readonly [number, number] = [0.4, 4.3];

/**
 * How much of each part of an avocado covers a point, in its own frame
 * (x across, y from the fat end toward the narrow one): its edge in
 * texels (negative inside), and the stone's.
 */
export function avocadoAt(lx: number, ly: number, scale = 1): { edge: number; stone: number } {
  const x = lx / scale;
  const y = ly / scale;
  return { edge: pear(x, y, AVOCADO_SHAPE[0], AVOCADO_SHAPE[1], AVOCADO_SHAPE[2]) * scale, stone: disc(x, y - AVOCADO_STONE[0], AVOCADO_STONE[1]) * scale };
}

/** Half an avocado, cut side up, laid over what is there. */
function drawHalf(px: Rgb, lx: number, ly: number, scale: number, shade: Rgb): Rgb {
  const { edge, stone } = avocadoAt(lx, ly, scale);
  if (edge > 4 * scale) return px;
  let out = shadowed(px, shade, edge, 3 * scale, 0.42);
  if (edge > 0.6) return out;
  // The flesh: green by the skin, butter yellow toward the middle.
  const deep = -edge / scale;
  let flesh = mix(FLESH_RIM, FLESH, smoothstep(1.2, 3.4, deep));
  flesh = mix(flesh, FLESH_MID, smoothstep(3.0, 5.6, deep));
  // The hollow the stone sits in: a shadow under the stone, away from the light.
  flesh = mix(flesh, FLESH_RIM, smoothstep(2.2 * scale, 0, avocadoAt(lx - 0.9 * scale, ly + 0.9 * scale, scale).stone) * 0.75);
  out = laid(out, flesh, SKIN, edge, 1.25 * scale);
  // The stone: a brown ball.
  const sx = lx / scale;
  const sy = ly / scale - AVOCADO_STONE[0];
  const light = lit(sx, sy, AVOCADO_STONE[1]);
  let ball = light > 0 ? mix(STONE, STONE_LIT, light * 0.95) : mix(STONE, STONE_DEEP, -light * 0.9);
  ball = mix(ball, STONE_DEEP, smoothstep(-1.3 * scale, 0, stone) * 0.7);
  ball = mix(ball, SPARK, smoothstep(1.25, 0.45, Math.hypot(sx + 1.5, sy - 1.5)) * 0.85);
  return mix(out, ball, cover(stone));
}

/** A whole avocado, dark and pebbled, laid over what is there. */
function drawWhole(px: Rgb, lx: number, ly: number, scale: number, pebble: number, shade: Rgb): Rgb {
  const { edge } = avocadoAt(lx, ly, scale);
  if (edge > 4 * scale) return px;
  const out = shadowed(px, shade, edge, 3 * scale, 0.42);
  if (edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale;
  // Round: lit along the side toward the light, with a soft shine on the fat end.
  const light = lit(x, y - 3, 9);
  let skin = light > 0 ? mix(SKIN, SKIN_LIT, light * 0.9 + pebble * 1.3) : mix(SKIN, SKIN_DEEP, -light * 0.8 - pebble * 0.9);
  skin = mix(skin, SKIN_SHINE, smoothstep(3.6, 1.0, Math.hypot(x + 2.6, (y - 2.2) * 0.55)) * 0.6);
  // The nub the stalk left, at the narrow end.
  skin = mix(skin, STONE, cover(disc(x, y - AVOCADO_SHAPE[0] - AVOCADO_SHAPE[2] + 0.9, 1.3) * scale));
  return laid(out, skin, SKIN_DEEP, edge, 1.0 * scale);
}

export function makeAvocadoPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const halves = new kit.StickerSheet(leanSeats(kit.FACE_FRAMES, true, AVOCADO_SEAT, AVOCADO_LEAN, 21));
  const wholes = new kit.StickerSheet(leanSeats(kit.FACE_FRAMES, false, AVOCADO_SEAT, AVOCADO_LEAN, 21));
  const ring = { plate: SKIN, band: SKIN, lit: SKIN_LIT, shade: SKIN_DEEP, width: 0.13, shadow: 0.35 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];

    // The shell: pale lime, rolling a little, flecked like the flesh of the fruit.
    const soft = fbm(kit.cubeNoise, P, [30, 13, 6], [1, 0.6, 0.3]);
    let px: Rgb = soft > 0 ? mix(LIME, LIME_LIT, soft * 1.6) : mix(LIME, LIME_SHADE, -soft * 1.5);
    const pebble = kit.cubeNoise([P[0] * 2.6 + 3, P[1] * 2.6 + 9, P[2] * 2.6 + 5], 5) - 0.5;
    px = mix(px, LIME_SHADE, smoothstep(0.2, 0.42, pebble) * 0.5);

    for (const hit of wholes.hits(P)) px = drawWhole(px, hit.lx, hit.ly, 1, pebble, SHADOW);
    for (const hit of halves.hits(P)) px = drawHalf(px, hit.lx, hit.ly, 1, SHADOW);

    return ringed(px, dot3(P, F.u), dot3(P, F.v), radius, ring);
  };
}

/** The shelf card: half an avocado with its stone, on a pale board. */
export function avocadoCard(shell: Painter): Painter {
  const scale = 1.42;
  const c = Math.cos(0.5);
  const s = Math.sin(0.5);
  return cardWith(shell, (x, y, under) => {
    const px = mix(BOARD, BOARD_SHADE, smoothstep(-16, 20, x + y) * 0.85);
    // The card's rows run downward: the narrow end is up the picture and leans a little.
    const ux = x + 2.6;
    const uy = -(y - 6.4);
    return mix(under, drawHalf(px, ux * c - uy * s, ux * s + uy * c, scale, BOARD_SHADE), inRoundel(x, y));
  });
}
