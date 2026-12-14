import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { huddleSeats, seg } from './shopPaintKitC';
import { disc, laid, shadowed } from './shopPaintKitD';
import { clover } from './shopPaintKitF';

/**
 * LUCKY CLOVER, the St. Patrick's Day dice (14 Dec 2026). A holiday
 * dice: sold only while St. Patrick's Day is on (`event: 'stpatrick'`).
 *
 * A FOUR-LEAF CLOVER AND A LUCKY HORSESHOE. The shell is deep emerald
 * felt with a little gold dust on it. In two corners of every side is
 * a four-leaf clover in fresh spring green, four heart-shaped leaves
 * with a pale vein down each and a short stalk, whole and flat on its
 * side. In the other two is a golden horseshoe, open end toward the
 * sticker (the lucky way up: it holds the luck in), with its row of
 * nail holes.
 *
 * THE COLORS KEEP OFF THE STICKERS, GREEN ABOVE ALL. The shell is much
 * darker and bluer than the Green face (61 ΔLab from it), and a leaf
 * is a yellower, paler green with a dark line round it, 24 from the
 * face. The Green sticker itself sits in a ring of antique gold, never
 * touching a leaf. The gold is an amber well clear of Yellow and
 * Orange. tests/shopDiceF.test.ts reads every hex and measures every
 * texel.
 *
 * LIGHT IS PAINTED IN: each leaf is two rounded halves, the lit one
 * paler; the horseshoe is a round bar of metal, bright along its
 * upper edge and dark under it; and both throw a shadow on the felt.
 */

const FELT = rgb('#0a5a48');
const FELT_LIT = rgb('#14755d');
const FELT_DEEP = rgb('#053a2f');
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
/** A horseshoe: how far the middle of its curve is toward the corner, the radius of the middle of its bar, half the bar's width, and how far its arms run up. */
export const CLOVER_SHOE: readonly [number, number, number, number] = [1.2, 6.3, 1.9, 5.6];

/** What of a clover covers a point in its seat's frame: the edge of its leaves and of its stalk (negative inside), and which leaf. */
export function cloverAt(lx: number, ly: number, scale = 1): { edge: number; leaves: number; stalk: number; leaf: number } {
  const x = lx / scale;
  const y = ly / scale + CLOVER_LEAF[0];
  const part = clover(x, y, CLOVER_LEAF[1]);
  // The stalk: out from the middle between the lower leaf and the right one, with a bend in it.
  const stalk = Math.min(seg(x, y, 0, 0, 3.3, -4.2), seg(x, y, 3.3, -4.2, 4.3, -7.0)) - 0.85;
  return { edge: Math.min(part.edge, stalk) * scale, leaves: part.edge * scale, stalk: stalk * scale, leaf: part.leaf };
}

/** A four-leaf clover laid over what is there. */
function drawClover(px: Rgb, lx: number, ly: number, scale: number): Rgb {
  const part = cloverAt(lx, ly, scale);
  if (part.edge > 4 * scale) return px;
  let out = shadowed(px, SHADOW, part.edge, 3.2 * scale, 0.6);
  if (part.edge > 0.6) return out;
  out = laid(out, LEAF_SHADE, INK, part.stalk, 0.6 * scale);
  const x = lx / scale;
  const y = ly / scale + CLOVER_LEAF[0];
  // In the leaf's own frame: its point at the middle, its vein straight up it.
  const [ax, ay] = part.leaf === 0 ? [x, y] : part.leaf === 1 ? [-y, x] : part.leaf === 2 ? [-x, -y] : [y, -x];
  // Light from the upper left of the clover: each leaf has a paler half and a darker one, either side of its vein.
  const toward = (y - x) / (CLOVER_LEAF[1] * 1.5);
  let leaf = toward > 0 ? mix(LEAF, LEAF_LIT, toward * 0.85) : mix(LEAF, LEAF_SHADE, -toward * 0.8);
  leaf = mix(leaf, ax * (part.leaf === 1 || part.leaf === 2 ? -1 : 1) > 0 ? LEAF_SHADE : LEAF_LIT, 0.22);
  leaf = mix(leaf, LEAF_LIT, smoothstep(0.85, 0.3, Math.abs(ax)) * smoothstep(0.6, 2, ay) * smoothstep(CLOVER_LEAF[1] * 0.95, CLOVER_LEAF[1] * 0.7, ay) * 0.85);
  // Where the four leaves meet they are darker.
  leaf = mix(leaf, LEAF_SHADE, smoothstep(2.6, 0.4, Math.hypot(x, y)) * 0.7);
  return laid(out, leaf, INK, part.leaves, 1.0 * scale);
}

/** What of a horseshoe covers a point in its seat's frame: its edge (negative inside), and how far across its bar the point is, -1..1 from inside the U to outside. */
export function horseshoeAt(lx: number, ly: number, scale = 1): { edge: number; across: number } {
  const x = lx / scale;
  const y = ly / scale + CLOVER_SHOE[0];
  const [, mid, half, arms] = CLOVER_SHOE;
  // A half ring below, and two straight arms up from its ends, their tops rounded.
  const off = y < 0 ? Math.hypot(x, y) - mid : Math.hypot(Math.abs(x) - mid, Math.max(0, y - arms));
  const across = y < 0 ? off / half : (Math.abs(x) - mid) / half;
  return { edge: (Math.abs(off) - half) * scale, across };
}

/** A golden horseshoe laid over what is there. */
function drawHorseshoe(px: Rgb, lx: number, ly: number, scale: number): Rgb {
  const part = horseshoeAt(lx, ly, scale);
  if (part.edge > 4 * scale) return px;
  const out = shadowed(px, SHADOW, part.edge, 3.2 * scale, 0.6);
  if (part.edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale + CLOVER_SHOE[0];
  const [, mid, , arms] = CLOVER_SHOE;
  // A round bar: bright toward the light (upper left), dark away from it.
  const light = Math.max(-1, Math.min(1, (y - x) / 11 + part.across * (x + y < 0 ? 0.5 : -0.5)));
  let metal = light > 0 ? mix(GOLD, GOLD_LIT, light * 0.9) : mix(GOLD, GOLD_SHADE, -light * 0.9);
  // Seven nail holes along the middle of the bar.
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (1.06 + (k / 6) * 0.88);
    const hx = k === 0 ? -mid : k === 6 ? mid : Math.cos(a) * mid;
    const hy = k === 0 || k === 6 ? arms * 0.55 : Math.sin(a) * mid;
    metal = mix(metal, GOLD_INK, cover(disc(x - hx, y - hy, 0.62), 0.4 / scale) * 0.9);
  }
  return laid(out, metal, GOLD_INK, part.edge, 0.85 * scale);
}

export function makeLuckyCloverPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const clovers = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, true, CLOVER_SEAT, 15));
  const shoes = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, false, CLOVER_SEAT, 15));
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

    for (const hit of shoes.hits(P)) px = drawHorseshoe(px, hit.lx, hit.ly, 1);
    for (const hit of clovers.hits(P)) px = drawClover(px, hit.lx, hit.ly, 1);

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one big four-leaf clover on the felt, with its stalk. */
export function luckyCloverCard(shell: Painter): Painter {
  const scale = 2.3;
  return cardWith(shell, (x, y, under) => {
    const px = mix(FELT_LIT, FELT_DEEP, smoothstep(-4, 22, Math.hypot(x, y)) * 0.85);
    // The card's rows run downward: up the picture is -y here.
    return mix(under, drawClover(px, x + 1.2, -(y + 1.6) - CLOVER_LEAF[0] * scale, scale), inRoundel(x, y));
  });
}
