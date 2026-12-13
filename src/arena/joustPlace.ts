/*
  Where things stand on the Jousting Field (Shield & Scale, built 11 Dec
  2026), written down once so the board's own pieces (joustBoard.tsx),
  its life (joustLife.tsx) and its tests (tests/joust.test.ts) cannot
  disagree about it.

  The camera looks almost straight down, so the strips beside the walls
  are narrow: an iPhone 15 shows the ground to x 3.98 at the middle of
  the board and only 3.66 at the near end, and a head is cut off sooner
  than a foot. So the knights ride at x 3.45 and only along the far
  half of each strip (z -5.5 to -0.5), where the frame is wide
  enough to hold a knight, his shield and his lance. What stands in that
  stretch stands against the fence and is narrow (hay bales, a banner on
  a pole: nothing reaches past x 3.25); the tents and the rack of
  lances, which are wider, stand nearer the player, past the end of the
  ride. tests/joust.test.ts holds all of this.
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 91.345 + k * 47.853 + 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/** The lane the knights trot along, outside the props: x, and the ends of their ride (z). */
/** The size a knight is drawn at (joustLife.tsx): as big as the strip and the frame allow. */
export const KNIGHT_SCALE = 1.3;
/** Half a knight's width, shield to lance, at that size. */
export const KNIGHT_HALF = 0.25 * KNIGHT_SCALE;
export const KNIGHT_LANE_X = 3.45;
export const KNIGHT_Z_FAR = -5.5;
export const KNIGHT_Z_NEAR = -0.5;

/** Where the herald stands (right strip, beside the jail) and the castle on its hill (left strip). */
export const HERALD = { x: 3.12, z: -7.55 } as const;
export const CASTLE = { x: -3.1, z: -7.6 } as const;

/** The points the life walks, for the test that holds them inside both phone frames. */
export const LANE_POINTS: readonly (readonly [number, number])[] = [
  [KNIGHT_LANE_X, KNIGHT_Z_NEAR],
  [KNIGHT_LANE_X, KNIGHT_Z_FAR],
  [-KNIGHT_LANE_X, KNIGHT_Z_FAR],
  [-KNIGHT_LANE_X, KNIGHT_Z_NEAR],
  [HERALD.x, HERALD.z],
];
