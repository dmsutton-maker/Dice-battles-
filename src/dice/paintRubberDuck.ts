import { cardWith, cover, dot3, fbm, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats } from './shopPaintKitC';
import { disc, laid, lit, shadowed } from './shopPaintKitD';

/**
 * RUBBER DUCK, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * BATH TIME. The shell is bathwater, a pale aqua with slow ripples of
 * light across it. In two corners of every side floats a rubber duck,
 * seen from the side, whole and flat on that side: a round yellow
 * body with its tail turned up, a round head, a flat orange bill, one
 * dark eye. In the other two corners is a cluster of soap bubbles,
 * and each sticker sits in a ring of white porcelain.
 *
 * THE COLORS KEEP OFF THE STICKERS. The water is pale and green-blue,
 * 62 ΔLab from the nearest face and nothing like the Blue one, which
 * is deep and saturated. A duck is yellow and Yellow is a face, so the
 * duck is a warmer, paler yellow 27 from the sticker (a detail needs
 * 12), it has a brown line round it, which a sticker never has, and
 * none comes nearer a sticker than the white ring. Its bill is a
 * coral 23 from Orange. tests/shopDiceE.test.ts reads every hex
 * written here and measures every texel painted.
 *
 * LIGHT IS PAINTED IN: the water has bright ripples and a deeper
 * shade, each duck a lit crown and back, a shaded belly, a wing and a
 * shadow on the water, each bubble a bright rim and a window of light.
 */

const WATER = rgb('#7fd6e0');
const WATER_LIT = rgb('#b8ecf0');
const WATER_DEEP = rgb('#4fb4c8');
const SHADOW = rgb('#2f8ea6');
const DUCK = rgb('#ffdc70');
const DUCK_LIT = rgb('#fff3c4');
const DUCK_SHADE = rgb('#f2b84a');
/** The line round a duck: a warm brown, so yellow reads on aqua and never as a sticker. */
const INK = rgb('#7a4a12');
const BILL = rgb('#f4703a');
const BILL_SHADE = rgb('#c2521f');
const EYE = rgb('#231a14');
const WHITE = rgb('#ffffff');
const FOAM = rgb('#eefbfd');

/** How far in from the middle of its side, along both axes, a duck sits. */
export const DUCK_SEAT = 22;
/** The duck: its body's middle and half-sizes, its head's middle and radius, the middle and half-sizes of its bill, and its eye. */
export const DUCK_BODY: readonly [number, number, number, number] = [1.6, -1.3, 8.2, 4.9];
export const DUCK_HEAD: readonly [number, number, number] = [-1.5, 5.0, 4.2];
export const DUCK_BILL: readonly [number, number, number, number] = [-6.4, 4.1, 3.3, 1.85];
export const DUCK_EYE: readonly [number, number, number] = [-2.5, 5.9, 1.05];
/** How far in a cluster of bubbles sits, and each bubble: across, up, and radius. */
export const DUCK_BUBBLE_SEAT = 22.4;
export const DUCK_BUBBLES: readonly (readonly [number, number, number])[] = [[0.6, 1.8, 5.4], [-6.9, -2.2, 3.0], [6.6, -2.8, 2.5], [-1.6, 9.6, 2.0]];

/**
 * How much of each part of a duck covers a point, in its own frame (x
 * across, y up; it looks to the left): the edges of the whole duck, of
 * its body, head, bill, eye and wing, in texels (negative inside).
 */
export function duckAt(lx: number, ly: number, scale = 1): { edge: number; body: number; head: number; bill: number; eye: number; wing: number } {
  const x = lx / scale;
  const y = ly / scale;
  const [bx, by, brx, bry] = DUCK_BODY;
  // The body, and its tail turned up behind.
  const tx = x - (bx + brx - 0.9);
  const ty = y - (by + 2.9);
  const tail = oval(tx * 0.72 + ty * 0.69, -tx * 0.69 + ty * 0.72, 3.0, 1.7);
  const body = Math.min(oval(x - bx, y - by, brx, bry), tail);
  const head = disc(x - DUCK_HEAD[0], y - DUCK_HEAD[1], DUCK_HEAD[2]);
  const bill = oval(x - DUCK_BILL[0], y - DUCK_BILL[1], DUCK_BILL[2], DUCK_BILL[3]);
  const eye = disc(x - DUCK_EYE[0], y - DUCK_EYE[1], DUCK_EYE[2]);
  const wx = x - (bx + 1.6);
  const wy = y - (by + 0.5);
  const wing = oval(wx * 0.97 + wy * 0.24, -wx * 0.24 + wy * 0.97, 4.1, 2.4);
  return { edge: Math.min(body, head, bill) * scale, body: body * scale, head: head * scale, bill: bill * scale, eye: eye * scale, wing: wing * scale };
}

/** A duck laid over what is there. */
function drawDuck(px: Rgb, lx: number, ly: number, scale: number, shade: Rgb): Rgb {
  const part = duckAt(lx, ly, scale);
  if (part.edge > 4.5 * scale) return px;
  // Its shadow on the water, a little below it.
  let out = shadowed(px, shade, duckAt(lx - 0.5 * scale, ly + 1.2 * scale, scale).edge, 3.4 * scale, 0.6);
  if (part.edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale;
  const line = 0.85 * scale;
  // The bill first, so the head lies over where it joins.
  out = laid(out, mix(BILL, BILL_SHADE, smoothstep(0.2, -0.9, y - DUCK_BILL[1]) * 0.8), INK, part.bill, line);
  // The body: lit along its back, shaded under, with a wing.
  const back = lit(x - DUCK_BODY[0], y - DUCK_BODY[1], DUCK_BODY[3] * 1.4);
  let body = back > 0 ? mix(DUCK, DUCK_LIT, back * 0.9) : mix(DUCK, DUCK_SHADE, -back * 0.7);
  body = mix(body, DUCK_SHADE, cover(part.wing / scale) * 0.4);
  body = mix(body, INK, smoothstep(0.75, 0.2, Math.abs(part.wing / scale)) * smoothstep(1.2, -0.8, y - DUCK_BODY[1] - 0.4) * 0.6);
  out = laid(out, body, INK, part.body, line);
  // The head, a ball with a shine.
  const crown = lit(x - DUCK_HEAD[0], y - DUCK_HEAD[1], DUCK_HEAD[2]);
  const head = crown > 0 ? mix(DUCK, DUCK_LIT, crown * 0.9) : mix(DUCK, DUCK_SHADE, -crown * 0.7);
  // No line where the head sits on the body: the two are one duck.
  const joined = smoothstep(-1.6 * scale, 0, part.body);
  out = mix(out, mix(head, INK, smoothstep(-line - 0.45, -line + 0.45, part.head) * joined), cover(part.head));
  out = mix(out, EYE, cover(part.eye));
  return mix(out, WHITE, smoothstep(0.5, 0.15, Math.hypot(x - DUCK_EYE[0] + 0.35, y - DUCK_EYE[1] - 0.35)) * cover(part.eye));
}

/** The edge of the nearest bubble of a cluster, and which one it is. */
export function bubblesAt(lx: number, ly: number, scale = 1): { edge: number; which: number } {
  let edge = 99;
  let which = 0;
  DUCK_BUBBLES.forEach(([x, y, r], i) => {
    const e = disc(lx / scale - x, ly / scale - y, r);
    if (e < edge) { edge = e; which = i; }
  });
  return { edge: edge * scale, which };
}

/** A cluster of soap bubbles laid over what is there. */
function drawBubbles(px: Rgb, lx: number, ly: number, scale: number): Rgb {
  const part = bubblesAt(lx, ly, scale);
  if (part.edge > 3 * scale) return px;
  let out = shadowed(px, SHADOW, bubblesAt(lx - 0.4 * scale, ly + 0.9 * scale, scale).edge, 2.4 * scale, 0.5);
  if (part.edge > 0.6) return out;
  const [bx, by, r] = DUCK_BUBBLES[part.which];
  const x = lx / scale - bx;
  const y = ly / scale - by;
  // Clear inside, paler toward the light; a bright rim with a dark line outside it; a window of light.
  let bubble = mix(WATER_LIT, FOAM, smoothstep(-0.8, 0.9, lit(x, y, r)) * 0.8);
  bubble = mix(bubble, WHITE, smoothstep(-1.9, -0.7, part.edge / scale) * 0.95);
  bubble = mix(bubble, SHADOW, smoothstep(-0.55, 0.1, part.edge / scale) * 0.85);
  bubble = mix(bubble, WHITE, smoothstep(r * 0.3, r * 0.1, Math.hypot(x + r * 0.36, y - r * 0.36)));
  return mix(out, bubble, cover(part.edge));
}

/** The bathwater at a point of the dice: ripples of light running round it. */
function water(kit: PaintKit, P: readonly number[]): Rgb {
  const soft = fbm(kit.cubeNoise, P, [30, 15, 7], [1, 0.6, 0.3]);
  // Two sets of ripples crossing, bent by the noise, so no two are alike.
  const a = Math.sin((P[0] * 0.9 + P[1] * 0.45 - P[2] * 0.6) * 0.3 + soft * 5);
  const b = Math.sin((P[0] * -0.4 + P[1] * 0.8 + P[2] * 0.75) * 0.36 - soft * 4 + 1.7);
  let px: Rgb = soft > 0 ? mix(WATER, WATER_LIT, soft * 0.8) : mix(WATER, WATER_DEEP, -soft * 1.0);
  px = mix(px, WATER_DEEP, smoothstep(0.1, -0.9, a + b * 0.6) * 0.4);
  return mix(px, FOAM, smoothstep(0.82, 1.0, a) * 0.7 + smoothstep(0.88, 1.0, b) * 0.5);
}

export function makeRubberDuckPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const ducks = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, true, DUCK_SEAT, 17));
  const suds = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, false, DUCK_BUBBLE_SEAT, 15));
  // Small loose bubbles on the water between.
  const loose = new kit.StickerSheet(kit.scatterStickers(151, 3, 2.4, 9, 3.2, 13));
  const ring = { plate: FOAM, band: FOAM, lit: WHITE, shade: SHADOW, width: 0.13, shadow: 0.5 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    let px = water(kit, P);
    for (const hit of loose.hits(P)) {
      const r = 1.1 + hit.s.h * 0.8;
      const d = Math.hypot(hit.lx, hit.ly) - r;
      px = mix(px, SHADOW, smoothstep(1.2, 0.2, d) * 0.4);
      px = mix(px, WHITE, cover(d) * (0.75 + 0.25 * smoothstep(0, -r, d)));
    }
    for (const hit of suds.hits(P)) px = drawBubbles(px, hit.lx, hit.ly, 1);
    // Every duck swims the same way round the dice.
    for (const hit of ducks.hits(P)) px = drawDuck(px, hit.lx * hit.s.h, hit.ly, 1, SHADOW);
    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one duck afloat, with bubbles round it. */
export function rubberDuckCard(shell: Painter): Painter {
  const scale = 1.9;
  return cardWith(shell, (x, y, under) => {
    // The water, paler toward the top, with a ripple under the duck.
    let px = mix(WATER_LIT, WATER, smoothstep(-20, 14, y) * 0.9);
    px = mix(px, WATER_DEEP, smoothstep(6, 20, y) * 0.5);
    px = mix(px, FOAM, smoothstep(0.8, 0.1, Math.abs(oval(x - 1, y - 12.5, 15, 2.6))) * 0.8);
    for (const [bx, by, r] of [[13, -12, 3.2], [-15, -9, 2.2], [16, -3, 1.6]] as const) {
      const d = Math.hypot(x - bx, y - by) - r;
      px = mix(px, WHITE, smoothstep(0.9, 0.1, Math.abs(d + 0.6)) * 0.95);
      px = mix(px, SHADOW, smoothstep(0.6, 0.1, Math.abs(d - 0.3)) * 0.6);
    }
    // The card's rows run downward: up the duck is -y here.
    px = drawDuck(px, x - 1.5, -(y - 3.2), scale, SHADOW);
    return mix(under, px, inRoundel(x, y));
  });
}
