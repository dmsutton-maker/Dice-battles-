import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats, huddleSeats } from './shopPaintKitC';
import { disc, laid, shadowed, wedge } from './shopPaintKitD';

/**
 * TACO, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * TACOS ON DEEP TEAL. In two corners of every side is a taco, whole
 * and flat on that side: a crisp golden shell folded in half, its
 * round fold toward the corner of the dice and its open top along the
 * ring round the sticker, stuffed with a frill of lettuce, chunks of
 * tomato and shreds of cheese. In the other two corners is a tortilla
 * chip, a golden triangle, tipped a little as if dropped there.
 *
 * THE ORANGE, YELLOW AND RED FACES. A taco is the color of three
 * stickers, so the shell of the DICE is none of them: a deep teal, 74
 * ΔLab from the nearest face. The taco's shell is a dull corn gold (40
 * from Orange), the cheese is an amber (30 from Yellow), and the
 * tomato a coral, lighter and pinker than the Red face. Every sticker
 * sits in a cream ring. tests/shopDiceD.test.ts reads every hex
 * written here and measures every texel painted.
 *
 * LIGHT IS PAINTED IN: the shell is lit along its top and browned
 * toward its fold, with toasted blisters and a shaded rim; the lettuce
 * has a dark underside; each thing throws a shadow on the teal.
 */

const TEAL = rgb('#12606a');
const TEAL_LIT = rgb('#1d8791');
const TEAL_DEEP = rgb('#0b444c');
const SHADOW = rgb('#062a30');
const SHELL = rgb('#e0aa52');
const SHELL_LIT = rgb('#f7d98f');
const SHELL_SHADE = rgb('#b27628');
const TOAST = rgb('#8c561c');
const INK = rgb('#4a2a0c');
const LETTUCE = rgb('#95d04e');
const LETTUCE_DEEP = rgb('#4d8a2b');
const TOMATO = rgb('#f47058');
const CHEESE = rgb('#f5b83d');
const MEAT = rgb('#6a3a1c');
const CREAM = rgb('#f8eed6');

/** How far in from the middle of its side, along both axes, the middle of a taco's open top sits. */
export const TACO_SEAT = 19.9;
/** The radius of the folded shell: it is half a disc, so a taco is twice this across. */
export const TACO_SHELL = 11.6;
/** How far the near side of the shell dips in the middle of its open top, showing the filling. */
export const TACO_DIP = 2.3;
/** How far in a tortilla chip sits, and how far from its middle to the middle of one of its sides. */
export const TACO_CHIP_SEAT = 23.2;
export const TACO_CHIP = 4.6;
/** Chunks of tomato and shreds of cheese in the filling: across, and up from the top of the shell. */
export const TACO_TOMATO: readonly (readonly [number, number])[] = [[-7.4, 1.4], [-0.4, 0.3], [6.6, 1.3]];
export const TACO_CHEESE: readonly (readonly [number, number])[] = [[-4.0, 1.0], [3.1, 1.0], [9.8, 2.2], [-10.4, 2.0]];

/** How high the frill of lettuce stands above the top of the shell at a place across it. */
const frill = (x: number): number => 2.2 + 0.85 * Math.cos(x * 1.45) + 0.013 * x * x;

/**
 * How much of each part of a taco covers a point, in its own frame (x
 * across, y up out of the open top; the fold is down): the edges of
 * the shell and of the filling, in texels (negative inside).
 */
export function tacoAt(lx: number, ly: number, scale = 1): { edge: number; shell: number; filling: number; tomato: number; cheese: number } {
  const x = lx / scale;
  const y = ly / scale;
  // The near side of the fold dips in the middle, so the filling shows in the open top.
  const shell = Math.max(Math.hypot(x, y) - TACO_SHELL, y - 0.35 + TACO_DIP * (1 - (x * x) / (TACO_SHELL * TACO_SHELL)));
  const filling = Math.max(Math.abs(x) - TACO_SHELL - 0.5, y - frill(x), -y - TACO_DIP - 0.6) * 0.8;
  let tomato = 9;
  for (const [tx, ty] of TACO_TOMATO) tomato = Math.min(tomato, disc(x - tx, y - ty, 1.55));
  let cheese = 9;
  for (const [cx, cy] of TACO_CHEESE) cheese = Math.min(cheese, Math.max(Math.abs((x - cx) * 0.8 + (y - cy) * 0.6) - 1.5, Math.abs((x - cx) * 0.6 - (y - cy) * 0.8) - 0.55));
  return { edge: Math.min(shell, filling) * scale, shell: shell * scale, filling: filling * scale, tomato: tomato * scale, cheese: cheese * scale };
}

/** A taco laid over what is there. `blister` is a noise for the toasted spots. */
function drawTaco(px: Rgb, lx: number, ly: number, scale: number, blister: number, shade: Rgb): Rgb {
  const part = tacoAt(lx, ly, scale);
  if (part.edge > 4 * scale) return px;
  let out = shadowed(px, shade, part.edge, 3.4 * scale, 0.65);
  if (part.edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale;
  // The filling first: the shell is in front of it.
  const dip = 0.35 - TACO_DIP * (1 - (x * x) / (TACO_SHELL * TACO_SHELL));
  let salad = mix(LETTUCE, LETTUCE_DEEP, smoothstep(1.8, 0.3, y - dip) * 0.7 + smoothstep(-0.9, 0, part.filling / scale) * 0.4);
  salad = mix(salad, MEAT, smoothstep(1.1, 0.3, y - dip) * 0.9);
  salad = mix(salad, CHEESE, cover(part.cheese));
  salad = mix(salad, TOMATO, cover(part.tomato));
  out = mix(out, salad, cover(part.filling));
  // The shell: corn gold, lit along its open top, browner toward the fold, blistered where it toasted.
  const r = Math.hypot(x, y) / TACO_SHELL;
  let corn = mix(SHELL, SHELL_LIT, smoothstep(-4.5, -0.4, y) * 0.8 * (1 - Math.abs(x) / 16));
  corn = mix(corn, SHELL_SHADE, smoothstep(0.55, 1, r) * 0.75);
  corn = mix(corn, TOAST, smoothstep(0.16, 0.34, blister) * 0.7);
  // The lip of the fold: a pale line along the open top.
  corn = mix(corn, SHELL_LIT, smoothstep(1.3, 0.3, Math.abs(y - dip + 1.2)) * 0.5);
  return laid(out, corn, INK, part.shell, 1.0 * scale);
}

/** A tortilla chip laid over what is there. */
function drawChip(px: Rgb, lx: number, ly: number, blister: number): Rgb {
  const edge = wedge(lx, ly, TACO_CHIP, 1.3);
  if (edge > 4) return px;
  const out = shadowed(px, SHADOW, edge, 3, 0.6);
  let corn = mix(SHELL, SHELL_LIT, smoothstep(-3, 4, ly - lx) * 0.7);
  corn = mix(corn, TOAST, smoothstep(0.14, 0.32, blister) * 0.75);
  return laid(out, corn, INK, edge, 0.9);
}

export function makeTacoPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const tacos = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, true, TACO_SEAT, 18));
  // A chip, tipped: the same way round on every side.
  const chips = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, false, TACO_CHIP_SEAT, 12).map((s) => ({ ...s, rot: s.rot + 0.42 })));
  const ring = { plate: CREAM, band: CREAM, lit: SHELL_LIT, shade: SHADOW, width: 0.12, shadow: 0.45 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];

    // The shell of the dice: deep teal, rolling, with a faint weave like a woven cloth.
    const soft = fbm(kit.cubeNoise, P, [30, 14, 6], [1, 0.6, 0.3]);
    let px: Rgb = soft > 0 ? mix(TEAL, TEAL_LIT, soft * 1.5) : mix(TEAL, TEAL_DEEP, -soft * 1.4);
    const weave = Math.sin((P[0] + P[1] + P[2]) * 0.9) * Math.sin((P[0] - P[1] + P[2] * 0.5) * 0.9);
    px = mix(px, TEAL_LIT, Math.max(0, weave) * 0.16);

    const blister = kit.cubeNoise([P[0] * 2.4 + 7, P[1] * 2.4 + 1, P[2] * 2.4 + 4], 5) - 0.5;
    for (const hit of chips.hits(P)) px = drawChip(px, hit.lx, hit.ly, blister);
    for (const hit of tacos.hits(P)) px = drawTaco(px, hit.lx, hit.ly, 1, blister, SHADOW);

    return ringed(px, dot3(P, F.u), dot3(P, F.v), radius, ring);
  };
}

/** The shelf card: one taco on a plate, open top up. */
export function tacoCard(shell: Painter): Painter {
  const scale = 1.5;
  return cardWith(shell, (x, y, under) => {
    const px = mix(TEAL_LIT, TEAL_DEEP, smoothstep(-18, 20, x * 0.5 + y) * 0.9);
    // The card's rows run downward: the open top is up the picture, which is -y here.
    return mix(under, drawTaco(px, x, -(y + 5.5), scale, Math.sin(x * 1.7) * Math.sin(y * 2.1 + 1) * 0.3, SHADOW), inRoundel(x, y));
  });
}
