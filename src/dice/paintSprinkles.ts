import { cardWith, cover, DIAGONAL, dot3, fbm, HALF, inRoundel, mix, oval, rgb, ROUND_1, ROUND_2, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';

/**
 * SPRINKLES, a coin-shop die (David, 14 Dec 2026: "Make another 10 dice
 * and 4 arenas for the shop").
 *
 * THE DIE IS THE TOP OF A CUPCAKE. Buttercream is piped on a cupcake as
 * one rope wound round and up to a peak, so the die has two peaks, on
 * two opposite corners, and a rope of aqua buttercream winds round
 * the die from one to the other, turn on turn. A rope is a function of the point in
 * space (how far round the line through the peaks, and how far along
 * it), so it turns every edge as one rope. On the buttercream sit big
 * sprinkles of three shapes: chunky rods, sugar pearls and flat confetti
 * discs. Round every sticker is a ring of piped white icing, the way
 * a cake is edged.
 *
 * IT IS NOT THE DONUT. Donut is flat pink glaze with thin rainbow rods.
 * This is aqua, ridged like piping, and its sprinkles are twice the size
 * and mostly round. The shelf card says it outright: a cupcake.
 *
 * LIGHT IS PAINTED IN, because a die is unlit: each rope is light along
 * its crown and falls to shade in the groove where it lies on the next
 * turn; every sprinkle is lit on one side, shaded on the other, and
 * throws a shadow on the buttercream.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. Sprinkles are exactly where a
 * face color sneaks in, so there is no true red, yellow, orange, green,
 * blue or light purple among them: raspberry pink, amber, grape, navy
 * and white. tests/shopDiceB.test.ts reads every hex written here, and
 * every texel painted.
 */

// Colors parsed once: a painter runs 4,096 times a side.
/** Aqua buttercream: itself (the shell), the crown of a rope, and the groove between two turns. */
const FROST = rgb('#58c4bd');
const FROST_LIT = rgb('#b4ece4');
const FROST_SHADE = rgb('#2f8f8c');
const FROST_DEEP = rgb('#1f6f70');
/** The sprinkles: raspberry, amber, grape, navy, white. Each with the shade it turns on its dark side. */
const SPRINKLES: readonly Rgb[] = [rgb('#e0457b'), rgb('#e8a72e'), rgb('#6a3fb0'), rgb('#2f3f8f'), rgb('#fffaf0'), rgb('#e0457b'), rgb('#fffaf0')];
const SPRINKLE_SHADE = rgb('#3a2a4a');
const GLINT = rgb('#ffffff');
/** The white icing piped round a sticker: lit, and in shade. */
const PEARL = rgb('#fff6ea');
const PEARL_SHADE = rgb('#b9a48e');

/** How many ropes of buttercream wind round the die, and how far along the die a rope climbs in one turn, in texels. */
export const SPRINKLES_ROPES = 2;
export const SPRINKLES_PITCH = 27;
/** How many flutes the star tip leaves round a rope. */
const FLUTES = 5;
/**
 * Sprinkles on each side, and the deal: how far one reaches from its middle, the least gap between two, how far
 * clear of the sticker and of a corner (all texels), and the three shapes in turn. Twelve to a side and BIG, some lying over the piped ring: twelve
 * smaller ones kept clear of it read as a speckle on a phone, and the die was the weakest of its ten at naming itself.
 */
export const SPRINKLES_PER_SIDE = 12;
export const SPRINKLES_DEAL: readonly [number, number, number, number, readonly number[]] = [9.4, 9.2, 3.2, 10, [0, 1, 2, 0, 1, 0, 2, 1, 0, 2, 1, 0]];
/** A rod's half-length and half-thickness, a pearl's radius and a disc's, in texels. */
const ROD: readonly [number, number] = [7.4, 2.8];
const PEARL_R = 4.4;
const DISC_R = 4.9;

/** The deal. Forty were measured by the continuity suite's own measure; big hard-edged sprinkles whose rims happen to lie along an edge score up to 1.6 of a limit of 2, and this deal 0.93. */
export const SPRINKLES_SEED = 551;

/** Where across its rope a point is: 0 in one groove, 0.5 on the crown, 1 in the next groove. */
export function sprinklesRopeAt(P: Vec): number {
  const round = Math.atan2(dot3(P, ROUND_2), dot3(P, ROUND_1)) / (Math.PI * 2);
  const turn = round * SPRINKLES_ROPES + dot3(P, DIAGONAL) / SPRINKLES_PITCH;
  return turn - Math.floor(turn);
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeSprinklesPainter(kit: PaintKit, seed = SPRINKLES_SEED): (x: number, y: number) => Rgb {
  const ring = kit.STICKER_FRACTION * SIZE;
  const sprinkles = new kit.StickerSheet(kit.scatterStickers(seed, SPRINKLES_PER_SIDE, ...SPRINKLES_DEAL));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The piped rope: a fat crown, a deep groove, and the flutes a star tip leaves, twisting along it like a rope.
    const across = sprinklesRopeAt(P);
    const crown = Math.sin(Math.PI * across);
    const soft = fbm(kit.cubeNoise, [P[0] + 11, P[1] + 5, P[2] + 23], [24, 12], [1, 0.5]);
    const along = Math.atan2(dot3(P, ROUND_2), dot3(P, ROUND_1));
    const flute = Math.sin(across * Math.PI * 2 * FLUTES + along * 3);
    let px = mix(FROST, FROST_SHADE, smoothstep(0.95, 0.25, crown) * 0.85 + Math.max(0, -soft) * 0.2);
    px = mix(px, FROST_DEEP, smoothstep(0.42, 0.05, crown) * 0.9);
    // The light falls on the side of the crown toward one groove, as on anything round.
    px = mix(px, FROST_LIT, smoothstep(0.26, 0, Math.abs(across - 0.38)) * 0.95 + Math.max(0, soft) * 0.15);
    px = mix(px, flute > 0 ? FROST_LIT : FROST_SHADE, Math.abs(flute) * 0.2 * smoothstep(0.15, 0.6, crown));
    // The peaks, where the rope ends in a point: a soft light tip.
    const peak = Math.min(Math.hypot(P[0] - HALF, P[1] - HALF, P[2] - HALF), Math.hypot(P[0] + HALF, P[1] + HALF, P[2] + HALF));
    px = mix(px, FROST_LIT, smoothstep(9, 2, peak) * 0.7);

    // A ring of white icing piped round the sticker: round on top, lit from one side, with its shadow on the buttercream.
    const d = Math.hypot(u, v);
    const at = ring * 1.14;
    const thick = 2.1;
    if (d < at + thick + 2) {
      px = mix(px, FROST_DEEP, smoothstep(at + thick + 2, at + thick - 0.3, d) * smoothstep(ring * 0.9, ring, d) * 0.55);
      const over = (d - at) / thick;
      const lit = (v - u) / (d * 1.42 + 0.001);
      let icing = mix(PEARL, PEARL_SHADE, smoothstep(0.2, 1, Math.abs(over)) * 0.55 + smoothstep(-0.1, 0.9, -lit) * 0.5);
      icing = mix(icing, GLINT, smoothstep(0.5, 0, Math.abs(over + 0.25)) * smoothstep(0.1, 0.8, lit) * 0.8);
      px = mix(px, icing, smoothstep(1.12, 0.8, Math.abs(over)));
    }

    // LAST: the sprinkles, over buttercream and icing alike, nearest last so the one on top is whole: shadow first, then the sprinkle.
    const hits = sprinkles.hits(P);
    for (let i = hits.length - 1; i >= 0; i--) {
      const { s, lx, ly } = hits[i];
      const color = SPRINKLES[Math.floor(s.h * SPRINKLES.length) % SPRINKLES.length];
      // How far outside the sprinkle the point is (negative inside), and where across it, -1..1.
      let d: number;
      let side: number;
      let shadow: number;
      if (s.kind === 0) {
        // A chunky rod with round ends.
        const half = ROD[0];
        const thick = ROD[1];
        d = Math.hypot(Math.max(0, Math.abs(lx) - (half - thick)), ly) - thick;
        side = ly / thick;
        shadow = Math.hypot(Math.max(0, Math.abs(lx - 0.5) - (half - thick)), ly - 0.9) - thick;
      } else if (s.kind === 1) {
        // A sugar pearl.
        const r = PEARL_R;
        d = Math.hypot(lx, ly) - r;
        side = (ly - lx) / (r * 1.4);
        shadow = Math.hypot(lx - 0.7, ly - 1.1) - r;
      } else {
        // A flat confetti disc.
        const r = DISC_R;
        d = Math.hypot(lx, ly) - r;
        side = (ly - lx) / (r * 2.4);
        shadow = Math.hypot(lx - 0.4, ly - 0.6) - r;
      }
      px = mix(px, FROST_DEEP, smoothstep(1.1, -0.4, shadow) * 0.7);
      if (d < 0.6) {
        let c = mix(color, GLINT, smoothstep(0.1, -0.8, side) * 0.38);
        c = mix(c, SPRINKLE_SHADE, smoothstep(0.1, 0.95, side) * 0.42);
        if (s.kind === 2) c = mix(c, SPRINKLE_SHADE, smoothstep(-0.9, -0.1, d) * 0.18);
        else c = mix(c, GLINT, smoothstep(0.75, 0.15, Math.hypot((lx + (s.kind === 0 ? 1.6 : 0.8)) / 1.1, (ly + 0.7) / 0.55)) * 0.8);
        px = mix(px, c, smoothstep(0.45, -0.45, d));
      }
    }
    return px;
  };
}

/** The cupcake's paper case on the shelf card, and the plate behind it. */
const CASE = rgb('#e9cfa0');
const CASE_SHADE = rgb('#a9794a');
const PLATE = rgb('#fff3e4');
const PLATE_SHADE = rgb('#e2c4b0');

/** The sprinkles on the card's cupcake, each a short rod: across, down, which color, which way it lies. */
const CARD_SPRINKLES: readonly (readonly [number, number, number, number])[] = [
  [-8, -0.6, 0, 0.5], [-0.5, 1.6, 4, -0.4], [7.5, 0, 1, 1.1], [-4, -8, 2, -0.7], [4.6, -7, 4, 0.3], [1, -13.4, 3, 0.9],
];

/**
 * The shelf card: a cupcake, so nobody has to guess. A pleated paper
 * case, three fat turns of the same aqua buttercream piped to a peak, the
 * same sprinkles, and a raspberry sugar pearl on top. `draw`'s y runs
 * DOWN the picture, so this is the right way up.
 */
export function sprinklesCard(shell: Painter): Painter {
  // The turns of buttercream, bottom to top: across, down, half-width, half-height.
  const turns: readonly (readonly [number, number, number, number])[] = [[0, 0.2, 14.2, 6.4], [0.5, -7.4, 10.4, 5.6], [1, -13.2, 5.4, 3.7]];
  return cardWith(shell, (x, y, under) => {
    let px = mix(PLATE, PLATE_SHADE, smoothstep(-16, 22, x + y) * 0.7);
    // The cupcake's shadow on the plate.
    px = mix(px, CASE_SHADE, cover(oval(x - 1.5, y - 15.2, 11.5, 2.6), 1.6) * 0.5);
    // The case: wider at the top, pleated, lit from the left.
    const wide = 10.6 - ((y - 3) / 12.5) * 3.2;
    const caseEdge = Math.max(Math.abs(x) - wide, 3 - y, y - 15.5);
    const pleat = Math.cos((x / wide) * Math.PI * 4.5);
    let paper = mix(CASE, CASE_SHADE, smoothstep(0.1, -0.9, pleat) * 0.6 + smoothstep(-6, 12, x) * 0.3);
    paper = mix(paper, PLATE, smoothstep(0.5, 1, pleat) * 0.5);
    px = mix(px, paper, cover(caseEdge));
    // The buttercream: each turn lit on its upper left, shaded underneath, with the shadow of the turn above on it.
    for (let i = 0; i < turns.length; i++) {
      const [tx, ty, rx, ry] = turns[i];
      const edge = oval(x - tx, y - ty, rx, ry);
      px = mix(px, FROST_DEEP, cover(oval(x - tx, y - ty - 1.3, rx + 0.6, ry + 0.4), 1.2) * 0.65);
      const up = (y - ty) / ry;
      let cream = mix(FROST, FROST_SHADE, smoothstep(-0.1, 0.95, up) * 0.85);
      cream = mix(cream, FROST_LIT, smoothstep(0.15, -0.8, up + (x - tx) / (rx * 2.2)) * 0.9);
      // The flutes of the star tip, leaning the way the rope was wound.
      cream = mix(cream, FROST_DEEP, smoothstep(0.55, 0.95, Math.sin((x - tx) * 1.15 + (y - ty) * 0.9 + i * 1.7)) * 0.28);
      px = mix(px, cream, cover(edge));
    }
    for (const [sx, sy, c, turn] of CARD_SPRINKLES) {
      const lx = (x - sx) * Math.cos(turn) + (y - sy) * Math.sin(turn);
      const ly = -(x - sx) * Math.sin(turn) + (y - sy) * Math.cos(turn);
      const d = Math.hypot(Math.max(0, Math.abs(lx) - 1.5), ly) - 1.05;
      px = mix(px, FROST_DEEP, cover(Math.hypot(Math.max(0, Math.abs(lx - 0.4) - 1.5), ly - 0.6) - 1.1, 0.7) * 0.5);
      px = mix(px, mix(SPRINKLES[c], GLINT, smoothstep(0.3, -0.8, ly) * 0.5), cover(d));
    }
    // The sugar pearl on the peak.
    const pearl = Math.hypot(x - 1.2, y + 17) - 2.4;
    let ball = mix(SPRINKLES[0], SPRINKLE_SHADE, smoothstep(-1.5, 1, pearl + (x + y + 16) * 0.25) * 0.5);
    ball = mix(ball, GLINT, smoothstep(1.2, 0.2, Math.hypot(x - 0.5, y + 17.8)) * 0.9);
    px = mix(px, ball, cover(pearl));
    return mix(under, px, inRoundel(x, y));
  });
}
