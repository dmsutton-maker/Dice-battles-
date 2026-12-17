import { cardWith, cover, dot3, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';
import { box, laid } from './shopPaintKitD';
import { crescent, everySeat, flower, heart, star } from './shopPaintKitE';

/**
 * TOY BLOCKS, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * EIGHT WOODEN BLOCKS, STACKED TWO BY TWO BY TWO. The dice is built of
 * them: every side is four blocks with a dark gap between, and every
 * block shows on three sides of the dice, the same block on each. A
 * block is pale maple with its grain, and each of its faces has a
 * painted panel set into it, one color to a block, with a picture cut
 * out of the paint in cream: a star, a heart, a moon or a flower, the
 * four of a side all different. No letters, no numbers, and nothing
 * that snaps together: these are plain wooden nursery blocks.
 *
 * THE COLORS KEEP OFF THE STICKERS. The four paints are the soft
 * primaries of an old toy box, each a long way from the face it
 * might be taken for: a salmon 39 ΔLab from Red (its first mix was 32,
 * and its shade came to 28, the bar for a whole shell, beside a Red
 * sticker: both were moved out), a sage 38 from Green,
 * a butter 39 from Yellow and a dusty blue 59 from anything. Each
 * sticker sits in a ring of turned wood, never against the paint.
 * tests/shopDiceE.test.ts reads every hex written here and measures
 * every texel painted.
 *
 * LIGHT IS PAINTED IN: each block has a rounded edge, light on two
 * sides and dark on the other two, each panel is sunk a little with a
 * shadow along its top, and the wood has grain.
 */

const WOOD = rgb('#e3c08a');
const WOOD_LIT = rgb('#f2d9a8');
const WOOD_DARK = rgb('#b88f55');
const GAP = rgb('#6e4e26');
const CREAM = rgb('#fff6e0');
/** The four paints, and the deep shade of each for the line round a picture and the shadow in a panel. */
const PAINTS: readonly (readonly [Rgb, Rgb])[] = [
  [rgb('#5b8fc7'), rgb('#3f6ea8')],
  [rgb('#e2877a'), rgb('#a2564a')],
  [rgb('#7fae7a'), rgb('#4e7a52')],
  [rgb('#e8c46a'), rgb('#b08a2a')],
];

/** A block's face is half a side: 32 texels. The paint starts this far in from its edges, and its corners are this round. */
export const BLOCKS_MARGIN = 3.6;
export const BLOCKS_ROUND = 1.8;
/** How far in from the middle of its side, along both axes, a picture sits, and how big each of the four is. */
export const BLOCKS_SEAT = 21.7;
export const BLOCKS_PICTURES: readonly [number, number, number, number] = [6.6, 5.9, 5.9, 5.9];

/** Which of the four paints a block is, from where the block is in the stack: no two blocks that touch are the same. */
export function blockPaint(P: Vec): number {
  const bx = P[0] > 0 ? 1 : 0;
  const by = P[1] > 0 ? 1 : 0;
  const bz = P[2] > 0 ? 1 : 0;
  return (bx ^ bz) + 2 * (by ^ bz);
}

/** The edge of one of the four pictures, in its own frame (y up), negative inside: a star, a heart, a moon, a flower with its middle left in the block's paint. */
export function pictureAt(which: number, lx: number, ly: number, scale = 1): number {
  const x = lx / scale;
  const y = ly / scale;
  const r = BLOCKS_PICTURES[which];
  if (which === 0) return star(x, y + 0.2, r, 0.5) * scale;
  if (which === 1) return heart(x, y + 0.6, r) * scale;
  if (which === 2) return crescent(x + r * 0.16, y, r) * scale;
  const f = flower(x, y, r);
  return Math.max(Math.min(f.petals, f.middle - 0.3), -f.middle) * scale;
}

/** The maple of one block: grain that runs through the block, so it is one piece of wood on all three of its sides. */
function maple(kit: PaintKit, P: Vec, block: number): Rgb {
  // Each block was cut from a different part of the plank: its rings are centered somewhere of its own.
  const ox = ((block * 37) % 23) - 11;
  const oy = ((block * 53) % 19) - 9;
  const wobble = kit.cubeNoise([P[0] + block * 9, P[1], P[2] + block * 5], 18) - 0.5;
  const ring = Math.sin(Math.hypot(P[0] * 0.35 - ox, P[1] - oy, P[2] * 0.6 + ox) * 0.95 + wobble * 5);
  const fine = kit.cubeNoise([P[0] * 0.6 + 3, P[1] * 3.2 + 7, P[2] * 3.2 + block], 4) - 0.5;
  const tone = ring * 0.32 + fine * 0.5 + wobble * 0.5;
  return tone > 0 ? mix(WOOD, WOOD_LIT, tone * 1.3) : mix(WOOD, WOOD_DARK, -tone * 1.1);
}

/** Where the light comes from: one corner of the dice, so the same edge of a block is lit on every side it shows on. */
const LIGHT: Vec = [-0.5, 0.8, 0.6];

/**
 * One block's face at a point of a side, before its picture: the wood,
 * its rounded edge, and the painted panel sunk into it. `u, v` are the
 * side's own texels; the block's face runs from the gap down the
 * middle of the side (0) to the edge of the dice (32) each way.
 */
function blockFace(wood: Rgb, paint: readonly [Rgb, Rgb], u: number, v: number, F: { n: Vec; u: Vec; v: Vec }, grain: number): Rgb {
  const su = u > 0 ? 1 : -1;
  const sv = v > 0 ? 1 : -1;
  const qu = Math.abs(u);
  const qv = Math.abs(v);
  // The nearest of the block's four edges, and which way that edge faces: into the gap, or out over the edge of the dice.
  const rims: [number, number][] = [
    [qu, -su * dot3(F.u, LIGHT)],
    [32 - qu, su * dot3(F.u, LIGHT) + dot3(F.n, LIGHT)],
    [qv, -sv * dot3(F.v, LIGHT)],
    [32 - qv, sv * dot3(F.v, LIGHT) + dot3(F.n, LIGHT)],
  ];
  let rim = rims[0];
  for (const r of rims) if (r[0] < rim[0]) rim = r;
  // The rounded edge: light where it faces the light, dark where it does not.
  const bevel = smoothstep(2.8, 0.5, rim[0]);
  let px = rim[1] > 0 ? mix(wood, WOOD_LIT, bevel * 0.75) : mix(wood, WOOD_DARK, bevel * 0.8);
  // The panel: paint, a little uneven, sunk into the wood: a shadow under the wall toward the light, a glint under the other.
  const panel = box(qu - 16, qv - 16, 16 - BLOCKS_MARGIN, 16 - BLOCKS_MARGIN, BLOCKS_ROUND);
  let coat = mix(paint[0], paint[1], Math.max(0, -grain) * 0.45);
  coat = mix(coat, CREAM, Math.max(0, grain) * 0.2);
  const wall = Math.abs(qu - 16) > Math.abs(qv - 16) ? Math.sign(qu - 16) * su * dot3(F.u, LIGHT) : Math.sign(qv - 16) * sv * dot3(F.v, LIGHT);
  const sunk = smoothstep(-2.4, -0.3, panel);
  coat = mix(coat, wall > 0 ? paint[1] : CREAM, sunk * (wall > 0 ? 0.65 : 0.3));
  return mix(px, coat, cover(panel));
}

export function makeToyBlocksPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const pictures = new kit.StickerSheet(everySeat(kit.FACE_FRAMES, BLOCKS_SEAT, 10));
  const ring = { plate: WOOD, band: WOOD_DARK, lit: WOOD_LIT, shade: GAP, width: 0.12, shadow: 0.45 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const which = blockPaint(P);
    const block = (P[0] > 0 ? 1 : 0) + (P[1] > 0 ? 2 : 0) + (P[2] > 0 ? 4 : 0);
    const paint = PAINTS[which];
    const grain = (kit.cubeNoise([P[0] * 1.4 + 5, P[1] * 1.4 + 9, P[2] * 1.4 + 2], 7) - 0.5) * 2;
    let px = blockFace(maple(kit, P, block), paint, u, v, F, grain);

    // The pictures, cut out of the paint in cream, each with a line of the deep paint round it.
    for (const hit of pictures.hits(P)) {
      const edge = pictureAt(hit.s.kind, hit.lx, hit.ly);
      if (edge > 1) continue;
      px = laid(px, mix(CREAM, WOOD_LIT, Math.max(0, -grain) * 0.35), paint[1], edge, 0.9);
    }

    // The gap between two blocks: a dark line down the middle of every side, and across it.
    const gap = Math.min(Math.abs(u), Math.abs(v));
    px = mix(px, GAP, smoothstep(1.5, 0.5, gap) * 0.95);
    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one block, face on, with its star. */
export function toyBlocksCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    let px: Rgb = mix(CREAM, WOOD_LIT, smoothstep(-20, 20, y) * 0.8);
    // Its shadow, then the block: wood, a blue panel, a cream star.
    const blockEdge = box(x, y - 0.5, 15.5, 15.5, 2.4);
    px = mix(px, WOOD_DARK, smoothstep(3.5, 0, box(x - 1.2, y - 2.2, 15.5, 15.5, 2.4)) * 0.6);
    const grain = Math.sin(x * 0.5 + Math.sin(y * 0.35) * 2.2 + y * 1.7);
    let wood = grain > 0 ? mix(WOOD, WOOD_LIT, grain * 0.5) : mix(WOOD, WOOD_DARK, -grain * 0.35);
    wood = mix(wood, x + y < 0 ? WOOD_LIT : WOOD_DARK, smoothstep(-2.6, -0.4, blockEdge) * 0.7);
    px = mix(px, mix(wood, GAP, smoothstep(-0.9, 0, blockEdge) * 0.8), cover(blockEdge));
    const panel = box(x, y - 0.5, 11.6, 11.6, 2);
    let coat = mix(PAINTS[0][0], x + y < 0 ? PAINTS[0][1] : CREAM, smoothstep(-2, -0.2, panel) * (x + y < 0 ? 0.6 : 0.3));
    coat = mix(coat, PAINTS[0][1], smoothstep(-0.3, 0.3, grain) * 0.08);
    px = mix(px, coat, cover(panel));
    // The card's rows run downward: up the star is -y here.
    px = laid(px, CREAM, PAINTS[0][1], star(x, -(y - 1.2), 9.2, 0.5), 1.0);
    return mix(under, px, inRoundel(x, y));
  });
}
