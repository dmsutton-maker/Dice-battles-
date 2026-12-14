import { cardWith, cover, dot3, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';

/**
 * CHECKERED FLAG, a coin-shop die (14 Dec 2026; David: "Make another 10
 * dice ... for the shop").
 *
 * THE DIE IS WRAPPED IN A RACE FLAG THAT IS WAVING. Big black and white
 * checks, four to a side, but the cloth is not flat: it ripples, so the
 * lines of the checks bow and sway, and the light runs across the
 * ripples in bands, bright on each crest and gray in each hollow, the
 * way a satin flag shines. That is what tells it from every other
 * check in the game (Tartan is a woven plaid of thin dark bands,
 * Waffles a grid of pits): this one is cloth in the wind.
 *
 * The checks are cut in SPACE, a three-dimensional checkerboard the
 * cube is carved out of, with the cuts a half check in from every
 * edge: so a check that reaches an edge carries on over it and is one
 * whole check folded in two, and the ripples are waves through space
 * that every side cuts the same way. Round each sticker is a chrome
 * wheel rim on a black plate.
 *
 * Every color is 70 ΔLab or more from every face
 * (tests/shopDiceA.test.ts reads every hex written here).
 */

const WHITE = rgb('#f4f5f7');
const WHITE_LIT = rgb('#ffffff');
const WHITE_SHADE = rgb('#aab0bd');
const BLACK = rgb('#16171c');
const BLACK_LIT = rgb('#4a4d58');
const CHROME = rgb('#c9ced6');
const CHROME_SHADE = rgb('#7a8088');

/** How big a check is, in texels: four to a side. */
export const CHECK = 16;
/** How far the ripple pushes the checks about, in texels, and how long a ripple is. */
export const CHECK_SWAY = 3.1;
const RIPPLE = 38;
// The way the ripples run, and the way they push the cloth: both diagonal, so no side is spared.
const RUN: Vec = [0.62, 0.36, -0.7];
const PUSH: Vec = [0.5, -0.7, 0.51];
const RUN2: Vec = [-0.3, 0.8, 0.52];

/** How far through a ripple a point is, in radians. */
export function checkerRipple(P: Vec): number {
  return (dot3(P, RUN) / RIPPLE) * Math.PI * 2 + Math.sin(dot3(P, RUN2) / 23) * 0.9;
}

/**
 * Which color of check a point is on, from -1 (black) to 1 (white),
 * ramped over a texel at every cut so no edge is a staircase.
 */
export function checkerAt(P: Vec): number {
  const phase = checkerRipple(P);
  const sway = Math.cos(phase) * CHECK_SWAY;
  let value = 1;
  for (let i = 0; i < 3; i++) {
    const c = P[i] + PUSH[i] * sway;
    // Positive across one check, negative across the next; the cuts fall a half check in from each edge.
    const wave = Math.sin(((c + CHECK / 2) / CHECK) * Math.PI);
    value *= Math.max(-1, Math.min(1, wave * 6.5));
  }
  return value;
}

export function makeCheckeredPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const ring = { plate: BLACK, band: CHROME, lit: WHITE_LIT, shade: CHROME_SHADE, width: 0.14 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const phase = checkerRipple(P);
    // Where the light falls on the ripple: a crest, a hollow, and a narrow bright streak along each crest.
    const crest = 0.5 + 0.5 * Math.sin(phase + 0.9);
    const streak = Math.pow(Math.max(0, Math.sin(phase + 1.2)), 7);
    const weave = (kit.cubeNoise([P[0] * 3 + 5, P[1] * 3 + 9, P[2] * 3 + 1], 3) - 0.5) * 2;

    let white: Rgb = mix(WHITE, WHITE_SHADE, Math.pow(1 - crest, 1.6) * 0.95 + Math.max(0, weave) * 0.06);
    white = mix(white, WHITE_LIT, streak);
    let black: Rgb = mix(BLACK, BLACK_LIT, Math.pow(crest, 2.2) * 0.55 + Math.max(0, weave) * 0.08);
    black = mix(black, WHITE_SHADE, streak * 0.4);
    const px = mix(black, white, 0.5 + 0.5 * checkerAt(P));
    return ringed(px, dot3(P, F.u), dot3(P, F.v), radius, ring);
  };
}

/**
 * The shelf card: the flag itself on its pole, flying to the right,
 * on a plate the gray of a race track so both colors of check show.
 */
export function checkeredCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    let px = mix(BLACK_LIT, BLACK, smoothstep(-18, 22, x + y) * 0.75);
    // The pole, with a round top.
    const pole = Math.min(Math.max(Math.abs(x + 11.5) - 1, Math.abs(y - 1) - 16), Math.hypot(x + 11.5, y + 15.6) - 1.9);
    px = mix(px, BLACK, cover(pole - 1.2, 1) * 0.6);
    px = mix(px, mix(CHROME, WHITE_LIT, smoothstep(0.6, -0.8, x + 11.9)), cover(pole));
    // The cloth: it ripples away from the pole, more the farther out, and the checks ride the ripple.
    const out = x + 10.5;
    const ripple = Math.sin(out * 0.42 - 0.4);
    const lift = ripple * (0.5 + out * 0.085);
    const top = -14.5 + lift;
    const cloth = Math.max(-out, out - 24.5, top - y, y - top - 15.5);
    px = mix(px, BLACK, cover(Math.max(-out, out - 25, top + 1.4 - y, y - top - 17.2), 1.2) * 0.65);
    const check = Math.sin((out / 6.125) * Math.PI) * Math.sin(((y - top) / 5.17) * Math.PI);
    const crest = 0.5 + 0.5 * Math.cos(out * 0.42 - 0.4);
    const white = mix(WHITE, WHITE_SHADE, (1 - crest) * 0.8);
    const black = mix(BLACK, BLACK_LIT, crest * 0.45);
    px = mix(px, mix(black, white, 0.5 + 0.5 * Math.max(-1, Math.min(1, check * 5))), cover(cloth));
    return mix(under, px, inRoundel(x, y));
  });
}
