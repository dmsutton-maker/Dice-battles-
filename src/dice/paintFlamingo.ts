import { cardWith, dot3, fbm, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { blade, cornerSeats, edgeSeats, seg, within } from './shopPaintKitC';

/**
 * FLAMINGO, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * FLAMINGO PINK, WITH FLAMINGOS. The shell is the pink of the bird, and
 * on every side stand two flamingos, white with coral wings, each on
 * one leg with the other tucked up. A flamingo is tall and thin and a
 * side has room only in its corners and down its edges, so each bird
 * has its body in a corner and stands ALONG an edge, its long leg in
 * the strip beside the color sticker, which is the one place on a die
 * a leg that long fits. In the other two corners of every side is a fan
 * of dark tropical leaves, growing out of the corner over all three
 * sides that meet there.
 *
 * The pink is 45 ΔLab from the Red face and far from the Purple one (a
 * shell needs 28); the leaves are a blue-green 47 from the Green face.
 * Every sticker sits in a white band besides. tests/shopDiceC.test.ts
 * reads every hex written here.
 *
 * LIGHT IS PAINTED IN, because a dice is unlit: the pink rolls from a
 * lit side to a shaded one, each bird has a shaded belly and a shadow
 * on the pink behind it, each leaf a lit half, a dark midrib and a
 * shadow.
 */

const PINK = rgb('#f58aa6');
const PINK_LIT = rgb('#ffb3c6');
const PINK_SHADE = rgb('#e2678c');
/** The line round a bird and its legs: a deep berry, so white reads on pink. */
const BERRY = rgb('#9c2a57');
const WHITE = rgb('#fff6f2');
const WHITE_SHADE = rgb('#ffc9d2');
const CORAL = rgb('#ff8370');
const BEAK = rgb('#2a2024');
const LEAF = rgb('#1f7a5c');
const LEAF_LIT = rgb('#4db38a');
const LEAF_DEEP = rgb('#0f4a3a');
/** The water the flamingo on the shelf card stands in. */
const WATER = rgb('#7fc4e0');
const WATER_LIT = rgb('#e8f6fc');

/** Where a bird's seat is: out toward its edge, and along toward its corner, in texels from the middle of the side. */
export const FLAMINGO_SEAT: readonly [number, number] = [23.6, 14.6];
/** How many times its drawn size a bird is on the die. */
export const FLAMINGO_SCALE = 1.14;
/** The leaves of a fan: the turn of each from the line corner-to-sticker, its length and its width. */
export const FLAMINGO_FAN: readonly (readonly [number, number, number])[] = [[0, 18, 4.3], [0.6, 17, 4.0], [-0.6, 17, 4.0], [1.14, 13, 3.2], [-1.14, 13, 3.2]];

/**
 * How much of each part of a flamingo covers a point, 0..1, in the
 * bird's own frame: x toward the edge it stands by, y up. Its foot is
 * at y = -11.5 and the top of its head at 14; it looks away from the
 * edge. Exported so the shelf card draws the same bird, bigger.
 */
export function flamingoAt(lx: number, ly: number, scale = 1): { white: number; coral: number; dark: number; leg: number; belly: number } {
  const x = lx / scale;
  const y = ly / scale;
  const body = oval(x - 0.3, y - 5.4, 5.5, 3.7);
  const tail = oval((x - 5.2) * 0.9 + (y - 6.6) * 0.42, -(x - 5.2) * 0.42 + (y - 6.6) * 0.9, 2.6, 1.5);
  // The neck: up from the breast, forward, and hooked over at the top.
  const neck = Math.min(seg(x, y, -3.4, 6.6, -3.3, 9.8), seg(x, y, -3.3, 9.8, -4.5, 12.0), seg(x, y, -4.5, 12.0, -6.3, 12.2)) - 1.15;
  const head = Math.hypot(x + 6.5, y - 12.0) - 1.9;
  const beakNear = seg(x, y, -7.6, 11.2, -8.2, 10.0) - 0.95;
  const beakTip = seg(x, y, -8.2, 10.0, -7.7, 8.7) - 0.8;
  const eye = Math.hypot(x + 6.3, y - 12.5) - 0.62;
  const wing = oval((x - 1.1) * 0.96 + (y - 5.3) * 0.26, -(x - 1.1) * 0.26 + (y - 5.3) * 0.96, 3.7, 2.2);
  // One leg straight down, with a knee; the other tucked up under the body, like a 4.
  // Legs two texels thick on the die: at one they were a hairline that came and went as the die turned.
  const stand = Math.min(seg(x, y, 2.1, 2.4, 2.1, -11.0) - 0.88, Math.hypot(x - 2.1, y + 3.8) - 1.3, seg(x, y, 2.1, -11.0, -0.6, -11.3) - 0.9);
  const tuck = Math.min(seg(x, y, 3.6, 2.6, 5.0, -1.4), seg(x, y, 5.0, -1.4, 2.4, -0.6)) - 0.75;
  const white = Math.max(within(body, scale), within(neck, scale), within(head, scale), within(beakNear, scale));
  return {
    white,
    coral: Math.max(within(wing, scale) * within(body, scale), within(tail, scale)),
    dark: Math.max(within(beakTip, scale), within(eye, scale)),
    leg: Math.max(within(stand, scale), within(tuck, scale)) * (1 - within(body, scale)),
    belly: smoothstep(-2.6, 0, body) * smoothstep(7, 3, y) * within(body, scale),
  };
}

/** The same bird's outline: how far outside its white and its legs a point is, for the line and the shadow. */
function flamingoNear(lx: number, ly: number, scale: number): number {
  const x = lx / scale;
  const y = ly / scale;
  return Math.min(
    oval(x - 0.3, y - 5.4, 5.5, 3.7),
    Math.min(seg(x, y, -3.4, 6.6, -3.3, 9.8), seg(x, y, -3.3, 9.8, -4.5, 12.0), seg(x, y, -4.5, 12.0, -6.3, 12.2)) - 1.15,
    Math.hypot(x + 6.5, y - 12.0) - 1.9,
    Math.hypot(x - 5.2, y - 6.6) - 2.0,
  ) * scale;
}

/** A bird laid over what is there. */
function drawFlamingo(px: Rgb, lx: number, ly: number, scale: number, ground: Rgb): Rgb {
  const part = flamingoAt(lx, ly, scale);
  const near = flamingoNear(lx, ly, scale);
  // Its shadow, down and toward the edge, then a berry line round it.
  let out = mix(px, ground, smoothstep(2.4, 0, flamingoNear(lx - 1.1, ly + 1.1, scale)) * 0.5);
  out = mix(out, BERRY, smoothstep(1.35, 0.3, near) * 0.85);
  out = mix(out, BERRY, part.leg);
  out = mix(out, mix(WHITE, WHITE_SHADE, part.belly * 0.75), part.white);
  out = mix(out, CORAL, part.coral * 0.92);
  return mix(out, BEAK, part.dark);
}

export function makeFlamingoPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const birds = new kit.StickerSheet(edgeSeats(kit.FACE_FRAMES, false, FLAMINGO_SEAT[0], FLAMINGO_SEAT[1], 17));
  const fans = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, true, 21.4, 19));
  const ring = { plate: WHITE_SHADE, band: WHITE, lit: rgb('#ffffff'), shade: BERRY, width: 0.1, shadow: 0.45 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The pink: lit from over one shoulder, with a slow mottle and a fine feathery grain.
    const lit = (P[0] * -0.35 + P[1] * 0.75 + P[2] * 0.55) / 51;
    const mottle = fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.3]);
    const grain = kit.cubeNoise([P[0] * 2 + 3, P[1] * 2 + 9, P[2] * 2 + 5], 5) - 0.5;
    const light = lit * 0.5 + mottle * 0.5 + grain * 0.22;
    let px: Rgb = light > 0 ? mix(PINK, PINK_LIT, light * 1.1) : mix(PINK, PINK_SHADE, -light * 1.2);

    // The fans of leaves: each leaf with a midrib, a lit half and a shadow on the pink.
    for (const hit of fans.hits(P)) {
      for (const [turn, len, wide] of FLAMINGO_FAN) {
        const shade = blade(hit.lx - 0.9, hit.ly + 1.1, 0, 15.5, turn, len, wide);
        px = mix(px, PINK_SHADE, smoothstep(1.6, 0, shade.edge) * 0.55);
      }
      for (const [turn, len, wide] of FLAMINGO_FAN) {
        const b = blade(hit.lx, hit.ly, 0, 15.5, turn, len, wide);
        if (b.edge > 0.6) continue;
        let leaf = b.across > 0 ? LEAF_LIT : LEAF;
        // Side veins, slanting to the tip, and a dark midrib and rim.
        leaf = mix(leaf, LEAF_DEEP, smoothstep(0.75, 0.2, Math.abs(((Math.abs(b.across) * 1.1 + b.t * len) % 2.6) - 1.3)) * 0.3);
        leaf = mix(leaf, LEAF_DEEP, smoothstep(0.6, 0.1, Math.abs(b.across)) * 0.8 + smoothstep(-1.0, 0, b.edge) * 0.45);
        px = mix(px, leaf, smoothstep(0.45, -0.45, b.edge));
      }
    }

    // The flamingos.
    for (const hit of birds.hits(P)) px = drawFlamingo(px, hit.lx * hit.s.h, hit.ly, FLAMINGO_SCALE, PINK_SHADE);

    return ringed(px, u, v, radius, ring);
  };
}

/**
 * The shelf card: one whole flamingo standing in blue water, a leaf
 * behind it. The same bird as on the die, bigger.
 */
export function flamingoCard(shell: Painter): Painter {
  const scale = 1.5;
  return cardWith(shell, (x, y, under) => {
    let px = mix(WATER_LIT, WATER, smoothstep(-20, 16, y) * 0.9);
    // Ripples round the foot, and a leaf leaning in from the right.
    px = mix(px, WATER_LIT, smoothstep(0.7, 0.1, Math.abs(oval(x - 1, y - 16.5, 7.5, 1.8))) * 0.8);
    const b = blade(x, -y, 21, -17, -2.45, 27, 6.2);
    let leaf = b.across > 0 ? LEAF_LIT : LEAF;
    leaf = mix(leaf, LEAF_DEEP, smoothstep(0.7, 0.1, Math.abs(b.across)) * 0.8 + smoothstep(-1.2, 0, b.edge) * 0.4);
    px = mix(px, leaf, smoothstep(0.5, -0.5, b.edge));
    // The card's rows run downward: up the bird is -y here. It looks to the left.
    px = drawFlamingo(px, x - 1.5, -(y - 1.5), scale, WATER);
    return mix(under, px, inRoundel(x, y));
  });
}
