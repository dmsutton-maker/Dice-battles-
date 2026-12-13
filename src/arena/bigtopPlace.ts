/*
  Where things stand under the Big Top (Big Top & Boardwalk, built 13 Dec
  2026), written down once so the board's own pieces (bigtopBoard.tsx),
  its life (circusLife.tsx) and its tests (tests/bigtop.test.ts) cannot
  disagree about it.

  The camera looks almost straight down, so the strips beside the walls
  are narrow: an iPhone 15 shows the ground to x 3.98 at the middle of
  the board and only 3.66 at the near end, and anything lifted off the
  ground is cut off sooner than that (a point 1.5 up is lost at about
  x 3.67 at the middle of the board). So the acrobat swings and the
  juggler stands at x 3.4 to 3.5 and in the far half of the strips, the
  ball walker crosses the front between the near wall and the pads,
  and the ringmaster stands beside the jail. What stands in the strips
  stands against the kerb and is narrow.
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
}

/** The trapeze: where its mast stands (against the left kerb), where the bar hangs from, and how it swings. */
export const TRAPEZE = {
  /** The mast, against the kerb. */
  mastX: -3.02,
  /** The middle of the swing, over the strip. */
  x: -3.32,
  z: -2.7,
  /** How high the ropes are hung, and how long they are. */
  top: 1.7,
  rope: 0.8,
  /** How far it swings either way, in radians, and how many radians a second the swing runs at. */
  reach: 0.8,
  rate: 1.0,
} as const;
/** The size the acrobat is drawn at. */
export const ACROBAT_SCALE = 1.5;
/** How far along the strip the bar itself travels either way at the end of a swing. */
export const TRAPEZE_SWEEP = Math.sin(TRAPEZE.reach) * TRAPEZE.rope;

/** The juggler, on the right strip, facing the ring. */
export const JUGGLER = { x: 3.5, z: -2.55 } as const;
export const JUGGLER_SCALE = 1.75;

/** The ringmaster, beyond the far right corner beside the jail. */
export const RINGMASTER = { x: 3.3, z: -7.5 } as const;
export const RINGMASTER_SCALE = 1.7;
/** One turn of his act in seconds: he stands, then sweeps off his hat and bows. */
export const BOW_SECONDS = 9;

/** The ball walker's way across the front, between the near wall and the pads. */
export const RIDE = { z: 5.56, half: 2.3 } as const;
export const RIDER_SCALE = 1.3;
/** One trip across and back, in seconds. */
export const RIDE_SECONDS = 36;

/** The pools of spotlight on the tent floor: where each one's middle roams (x, z) and how big it is. Never on the tray. */
export const SPOTS: readonly { x: number; z: number; ax: number; az: number; rate: number; phase: number; r: number }[] = [
  { x: -3.75, z: -1.2, ax: 0.18, az: 3.0, rate: 0.19, phase: 0.4, r: 0.85 },
  { x: 3.75, z: -0.6, ax: 0.18, az: 3.2, rate: 0.16, phase: 2.6, r: 0.85 },
  { x: 0, z: -8.2, ax: 3.1, az: 0.3, rate: 0.14, phase: 1.3, r: 0.95 },
];

/** The points the life reaches, for the test that holds them inside both phone frames: x, z and the height. */
export const LANE_POINTS: readonly (readonly [number, number])[] = [
  [TRAPEZE.x, TRAPEZE.z - TRAPEZE_SWEEP],
  [TRAPEZE.x, TRAPEZE.z + TRAPEZE_SWEEP],
  [JUGGLER.x, JUGGLER.z],
  [RINGMASTER.x, RINGMASTER.z],
  [RIDE.half, RIDE.z],
  [-RIDE.half, RIDE.z],
];
