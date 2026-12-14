import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { huddleSeats, seg } from './shopPaintKitC';
import { laid, shadowed } from './shopPaintKitD';
import { clover } from './shopPaintKitF';

/**
 * LUCKY CLOVER, the St. Patrick's Day dice (14 Dec 2026). A holiday
 * dice: sold only while St. Patrick's Day is on (`event: 'stpatrick'`).
 *
 * FOUR-LEAF CLOVERS, GREEN AND GOLD. The shell is emerald felt with a
 * little gold dust on it. In two corners of every side is a four-leaf
 * clover in fresh spring green, four heart-shaped leaves with a pale
 * vein down each, whole and flat on its side. In the other two is the
 * same clover as a lucky charm of gold, an eighth of a turn round
 * from the green one so the two are never the same way up.
 *
 * NO HORSESHOE. The first build had a golden horseshoe in the gold
 * corners. A corner of a side is as wide as it is long, so a
 * horseshoe there can only be a short round one, and on a phone it
 * was a gold hook: a handle on the sticker's ring with its open end
 * one way, a letter C with it the other (the review of 14 Dec 2026
 * drew it three ways). A clover reads at that size, and it is the
 * dice's name.
 *
 * THE COLORS KEEP OFF THE STICKERS, GREEN ABOVE ALL. The shell is much
 * darker and bluer than the Green face (53 ΔLab from it), and a
 * leaf is a yellower, paler green with a dark line round it, 22 from
 * the face. The Green sticker itself sits in a ring of antique gold,
 * never touching a leaf. The gold is an amber well clear of Yellow
 * and Orange. tests/shopDiceF.test.ts reads every hex and measures
 * every texel.
 *
 * LIGHT IS PAINTED IN: each leaf is two rounded halves, the lit one
 * paler, darker where the four meet; and every clover throws a shadow
 * on the felt.
 */

const FELT = rgb('#0c664a');
const FELT_LIT = rgb('#178262');
const FELT_DEEP = rgb('#064334');
const SHADOW = rgb('#032419');
const LEAF = rgb('#8fd45a');
const LEAF_LIT = rgb('#c8f09a');
const LEAF_SHADE = rgb('#4f9a34');
const INK = rgb('#032419');
const GOLD = rgb('#e0aa3c');
const GOLD_LIT = rgb('#fbe3a0');
const GOLD_SHADE = rgb('#9a6a18');
const GOLD_INK = rgb('#4a2f08');

/** How far in from the middle of its side, along both axes, a clover's or a horseshoe's seat is. */
export const CLOVER_SEAT = 22.4;
/** A clover: how far its middle is from its seat toward the corner of the dice, and a leaf's size (point to notch). */
export const CLOVER_LEAF: readonly [number, number] = [1.4, 7.5];
/** A gold clover: how far its middle is from its seat toward the corner of the dice, a leaf's size, and how far round from the green one it is turned. */
export const CLOVER_CHARM: readonly [number, number, number] = [0.6, 7.3, Math.PI / 4];

/** What of a clover covers a point in its seat's frame: the edge of its leaves (negative inside), and which leaf. */
export function cloverAt(lx: number, ly: number, scale = 1): { edge: number; leaf: number } {
  const part = clover(lx / scale, ly / scale + CLOVER_LEAF[0], CLOVER_LEAF[1]);
  return { edge: part.edge * scale, leaf: part.leaf };
}

/** The paints of a clover: its leaf, lit and shaded, and the line round it. Green, and gold. */
const PAINTS: readonly (readonly [Rgb, Rgb, Rgb, Rgb])[] = [[LEAF, LEAF_LIT, LEAF_SHADE, INK], [GOLD, GOLD_LIT, GOLD_SHADE, GOLD_INK]];

/** What of a gold clover covers a point in its seat's frame: the edge of its leaves (negative inside), and which leaf. */
export function charmAt(lx: number, ly: number): { edge: number; leaf: number } {
  const [up, size, turn] = CLOVER_CHARM;
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  const y = ly + up;
  return clover(lx * c - y * n, lx * n + y * c, size);
}

/** A four-leaf clover laid over what is there: `x`, `y` about its middle, its edge and which leaf, how big a leaf is, and which paints. */
function drawLeaves(px: Rgb, x: number, y: number, part: { edge: number; leaf: number }, size: number, scale: number, paint: number): Rgb {
  if (part.edge > 4 * scale) return px;
  const out = shadowed(px, SHADOW, part.edge, 3.2 * scale, 0.6);
  if (part.edge > 0.6) return out;
  const [flat, pale, dark, ink] = PAINTS[paint];
  // In the leaf's own frame: its point at the middle, its vein straight up it.
  const [ax, ay] = part.leaf === 0 ? [x, y] : part.leaf === 1 ? [-y, x] : part.leaf === 2 ? [-x, -y] : [y, -x];
  // Light from the upper left of the clover: each leaf has a paler half and a darker one, either side of its vein.
  const toward = (y - x) / (size * 1.5);
  let leaf = toward > 0 ? mix(flat, pale, toward * 0.85) : mix(flat, dark, -toward * 0.8);
  leaf = mix(leaf, ax * (part.leaf === 1 || part.leaf === 2 ? -1 : 1) > 0 ? dark : pale, 0.22);
  leaf = mix(leaf, pale, smoothstep(0.85, 0.3, Math.abs(ax)) * smoothstep(0.6, 2, ay) * smoothstep(size * 0.95, size * 0.7, ay) * 0.85);
  // Where the four leaves meet they are darker.
  leaf = mix(leaf, dark, smoothstep(2.6, 0.4, Math.hypot(x, y)) * 0.7);
  return laid(out, leaf, ink, part.edge, 1.0 * scale);
}

/** A green four-leaf clover laid over what is there. */
function drawClover(px: Rgb, lx: number, ly: number, scale: number): Rgb {
  if (Math.hypot(lx, ly) > 16 * scale) return px;
  return drawLeaves(px, lx / scale, ly / scale + CLOVER_LEAF[0], cloverAt(lx, ly, scale), CLOVER_LEAF[1], scale, 0);
}

/** A gold one, turned an eighth of a turn. */
function drawCharm(px: Rgb, lx: number, ly: number): Rgb {
  if (Math.hypot(lx, ly) > 16) return px;
  const [up, size, turn] = CLOVER_CHARM;
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  const y = ly + up;
  return drawLeaves(px, lx * c - y * n, lx * n + y * c, charmAt(lx, ly), size, 1, 1);
}

export function makeLuckyCloverPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const clovers = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, true, CLOVER_SEAT, 15));
  const charms = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, false, CLOVER_SEAT, 15));
  const dust = new SeedField(9, 0.85, (x, y, z) => Math.abs((Math.sin(x * 2.3 + y * 7.1 + z * 4.9) * 431.7) % 1) > 0.45);
  const ring = { plate: FELT_DEEP, band: GOLD, lit: GOLD_LIT, shade: GOLD_SHADE, width: 0.13, shadow: 0.5 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The felt: deep emerald, with the soft uneven nap of cloth.
    const soft = fbm(kit.cubeNoise, P, [30, 14, 6], [1, 0.6, 0.35]);
    const nap = kit.cubeNoise([P[0] * 2.7 + 3, P[1] * 2.7 + 9, P[2] * 2.7 + 5], 4) - 0.5;
    let px: Rgb = soft > 0 ? mix(FELT, FELT_LIT, soft * 1.5) : mix(FELT, FELT_DEEP, -soft * 1.4);
    px = nap > 0 ? mix(px, FELT_LIT, nap * 0.35) : mix(px, FELT_DEEP, -nap * 0.35);
    // Gold dust: a few small specks, away from the corners.
    if (Math.hypot(Math.abs(u) - CLOVER_SEAT, Math.abs(v) - CLOVER_SEAT) > 11.5) {
      const near = dust.nearest(P);
      px = mix(px, near.h > 0.5 ? GOLD : GOLD_LIT, cover(near.d1 - 0.85) * 0.85);
    }

    for (const hit of charms.hits(P)) px = drawCharm(px, hit.lx, hit.ly);
    for (const hit of clovers.hits(P)) px = drawClover(px, hit.lx, hit.ly, 1);

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one big four-leaf clover on the felt, with its stalk. */
export function luckyCloverCard(shell: Painter): Painter {
  const scale = 2.15;
  return cardWith(shell, (x, y, under) => {
    let px = mix(FELT_LIT, FELT_DEEP, smoothstep(-4, 22, Math.hypot(x, y)) * 0.85);
    // The stalk, which the dice has no room for: out from under the leaves, down and to the right, with a bend in it.
    const stalk = Math.min(seg(x, y, -1, -2, 9.5, 12.5), seg(x, y, 9.5, 12.5, 12.2, 18.6)) - 1.5;
    px = laid(px, LEAF_SHADE, INK, stalk, 0.9);
    // The card's rows run downward: up the picture is -y here.
    return mix(under, drawClover(px, x + 1, -(y + 2.2) - CLOVER_LEAF[0] * scale, scale), inRoundel(x, y));
  });
}
