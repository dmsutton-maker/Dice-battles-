import { TUNING } from '../game/tuning';

/*
  Where things are at Lighthouse Point (Rumble & Rain, built 11 Dec
  2026): the tall light's tower and lamp, and the line where the land
  stops and the sea starts. One file, free of React and three.js, so the
  corner piece (storeBoards.tsx), the life (lighthouseLife.tsx) and the
  tests all read the same place.

  The point is a strip of land a little wider than the tray, running
  from the retreat out to a blunt end a little way behind the jail (far
  enough back that the surf on it shows over the jail's top), with a
  round spur under the tall light. The sea is everything else: a sliver down
  each side of the board and the whole band beyond the far wall.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const OUT_X = innerWidth / 2 + wallThickness;
const OUT_Z = innerDepth / 2 + wallThickness;

/** The tall light's tower, measured from the far left corner of the tray. */
export const POINT_LIGHT = {
  /** How far outside the corner the tower's middle stands, along x and z. */
  dx: 0.28,
  dz: -0.2,
  /** The foot of the tower (the top of its bastion) and the tower's height. */
  footY: wallHeight + 0.06,
  height: 1.46,
} as const;

/** The middle of the lamp, in world coordinates: what the beam turns about. */
export const LAMP: readonly [number, number, number] = [
  -(OUT_X + POINT_LIGHT.dx),
  POINT_LIGHT.footY + POINT_LIGHT.height + 0.22,
  -(OUT_Z - POINT_LIGHT.dz),
];

/** The harbour light's lamp, on the far right corner of the wall. */
export const HARBOUR_LAMP: readonly [number, number, number] = [OUT_X, wallHeight + 0.88, -OUT_Z];

/** Half the width of the point beside the board, and where it ends behind the jail. */
export const POINT_HALF_WIDTH = 3.56;
export const POINT_END_Z = -7.95;

/** The round spur of rock the tall light stands on: [x, z, radius]. */
export const SPUR: readonly [number, number, number] = [LAMP[0] - 0.12, LAMP[2] - 0.1, 1.02];

const smooth = (e0: number, e1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * How far a spot on the ground is from the shore: above zero in the
 * sea, below zero on the land, in world units (near enough; the edge is
 * wobbled so that it is not a ruled line). The sea's shader works the
 * same sum out for every pixel, so this and SEA_COAST_GLSL in
 * lighthouseLife.tsx must be changed together; a test compares the
 * numbers in the two.
 */
export function shoreDistance(x: number, z: number): number {
  // The point: a round-ended strip, widening toward the retreat.
  const half = POINT_HALF_WIDTH + smooth(2.0, 5.2, z) * 1.7;
  const round = 0.7;
  const qx = Math.abs(x) - (half - round);
  const qz = POINT_END_Z + round - z;
  const strip = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - round;
  // The spur the tall light stands on.
  const spur = Math.hypot(x - SPUR[0], z - SPUR[1]) - SPUR[2];
  // A smooth joining of the two, then the wobble of a real shore.
  const k = 0.35;
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (spur - strip)) / k));
  const land = spur + (strip - spur) * h - k * h * (1 - h);
  return land + 0.09 * Math.sin(z * 1.7 + x * 0.6) + 0.06 * Math.sin(x * 3.1 - z * 2.3 + 1.0);
}
