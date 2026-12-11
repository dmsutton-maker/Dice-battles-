/*
  Where things stand on the Jousting Field (Shield & Scale, built 11 Dec
  2026), written down once so the board's own pieces (joustBoard.tsx),
  its life (joustLife.tsx) and its tests (tests/joust.test.ts) cannot
  disagree about it.

  The camera looks almost straight down, so the strips beside the walls
  are narrow: an iPhone 15 shows the ground to x 3.98 at the middle of
  the board and only 3.66 at the near end. Everything that stands there
  stands against the wall (x 3.0 to 3.1) and is no wider than 0.62, so
  its far edge is at 3.4; the knights ride outside it.
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 91.345 + k * 47.853 + 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/** The lane the knights trot along, outside the props: x, and the ends of their ride (z). */
export const KNIGHT_LANE_X = 3.6;
export const KNIGHT_Z_FAR = -6.3;
export const KNIGHT_Z_NEAR = 1.7;

/** Where the herald stands (right strip, beside the jail) and the castle on its hill (left strip). */
export const HERALD = { x: 3.12, z: -7.55 } as const;
export const CASTLE = { x: -3.12, z: -7.5 } as const;

/** The points the life walks, for the test that holds them inside both phone frames. */
export const LANE_POINTS: readonly (readonly [number, number])[] = [
  [KNIGHT_LANE_X, KNIGHT_Z_NEAR],
  [KNIGHT_LANE_X, KNIGHT_Z_FAR],
  [-KNIGHT_LANE_X, KNIGHT_Z_FAR],
  [-KNIGHT_LANE_X, KNIGHT_Z_NEAR],
  [HERALD.x, HERALD.z],
];
