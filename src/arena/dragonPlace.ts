import { TUNING } from '../game/tuning';

/*
  Where things are on Dragon's Peak (Shield & Scale, built 13 Dec 2026),
  as plain numbers with no three.js in them, so the board, the life and
  the tests all read the same ones.

  The dragon lies curled round the far end of the board. The camera
  looks almost straight down, and the ground behind the jail is the last
  sliver under the top edge of the screen, so the dragon is laid out to
  be read from above in the two places a phone shows well: its head down
  the LEFT strip, chin on a heap of its gold, and its tail down the
  RIGHT strip. Its shoulder and its haunch fill the two far corners and
  its back runs between them behind the jail.

  x is to the right, z is toward the player, y is up.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
export const OUT_X = innerWidth / 2 + wallThickness;
export const OUT_Z = innerDepth / 2 + wallThickness;
export const WALL_TOP = wallHeight;

/** A fixed scatter in 0..1 from a seed and a channel, so the board is the same every round. */
export function jit(seed: number, k = 0): number {
  const s = Math.sin(seed * 127.1 + k * 311.7 + 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/* ── the dragon ───────────────────────────────────────────────────── */

/** The heap of gold its chin rests on: middle, radius, height. */
export const HOARD = { x: -3.46, z: -1.84, r: 0.62, h: 0.27 } as const;

/** The head: where the back of the skull is, which way the snout points (yaw from +z), how big. */
export const HEAD = { x: -3.48, z: -2.36, y: 0.2, yaw: 0.06, scale: 1.3 } as const;

/**
 * The dragon's spine from the back of its head to the root of its tail,
 * as [x, z, how high the middle of the body is, how thick]: up the left
 * strip, round the far left corner, behind the jail, round the far right
 * corner. Thickest at the shoulder and the haunch.
 */
export const SPINE: readonly (readonly [number, number, number, number])[] = [
  [-3.49, -2.5, 0.38, 0.37],
  [-3.54, -3.2, 0.38, 0.38],
  [-3.62, -4.0, 0.4, 0.4],
  [-3.68, -4.8, 0.43, 0.43],
  [-3.68, -5.6, 0.48, 0.48],
  [-3.58, -6.5, 0.56, 0.58],
  [-3.25, -7.3, 0.64, 0.68],
  [-2.45, -7.95, 0.68, 0.72],
  [-1.3, -8.25, 0.7, 0.74],
  [0, -8.35, 0.72, 0.76],
  [1.3, -8.25, 0.7, 0.74],
  [2.45, -7.95, 0.68, 0.72],
  [3.25, -7.3, 0.64, 0.68],
  [3.6, -6.5, 0.54, 0.58],
];

/**
 * The tail, down the right strip, as [x, z, thickness] where it lies
 * when it is still. The first two do not move; from there on it
 * swishes, more the nearer the tip.
 */
export const TAIL: readonly (readonly [number, number, number])[] = [
  [3.6, -6.5, 0.56],
  [3.66, -6.0, 0.52],
  [3.68, -5.5, 0.47],
  [3.66, -5.0, 0.42],
  [3.62, -4.52, 0.37],
  [3.56, -4.06, 0.325],
  [3.5, -3.62, 0.28],
  [3.45, -3.2, 0.24],
  [3.41, -2.8, 0.205],
  [3.39, -2.42, 0.175],
  [3.38, -2.06, 0.15],
  [3.38, -1.74, 0.13],
];
/** How far the tip goes to either side, and how long one swish there and back takes, in seconds. */
export const TAIL_SWISH = { reach: 0.23, seconds: 7 } as const;
/** How far across x the tail can ever be: for the test that keeps it off the wall and in the frame. */
export const TAIL_X = { min: TAIL[TAIL.length - 1][0] - TAIL_SWISH.reach - 0.26, max: TAIL[TAIL.length - 1][0] + TAIL_SWISH.reach + 0.26 } as const;

/** One breath in and out, in seconds, and how far the flanks swell. */
export const BREATH = { seconds: 5.2, swell: 0.045 } as const;

/**
 * The eye on the board's side opens for a look round and shuts again:
 * every `every` seconds, taking `lift` to open, staying open `open`.
 * (The plan has it open when a die lands near; scenery is told nothing
 * about the dice, so it is on a slow clock.)
 */
export const EYE = { every: 17, lift: 0.7, open: 3.4, phase: 4 } as const;
/** How open the eye is at time t, 0 to 1. */
export function eyeOpen(t: number): number {
  const u = (((t + EYE.phase) % EYE.every) + EYE.every) % EYE.every;
  if (u < EYE.lift) return smooth(u / EYE.lift);
  if (u < EYE.lift + EYE.open) return 1;
  if (u < EYE.lift * 2 + EYE.open) return 1 - smooth((u - EYE.lift - EYE.open) / EYE.lift);
  return 0;
}

/** Smoke rings: how many are in the air at once (one leaves with every breath), how high each gets, how wide it starts and ends. */
export const SMOKE = { rings: 3, rise: 0.95, from: 0.09, to: 0.3 } as const;

/* ── the birds ────────────────────────────────────────────────────── */

/**
 * Small birds, each on a slow oval of its own: [middle x, middle z,
 * half-width, half-length, height, seconds a lap, where on the lap it
 * starts]. Over the strips and the dragon, never over the tray.
 */
export const BIRDS: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [3.46, -5.2, 0.32, 0.5, 1.7, 11, 0],
  [3.42, -5.3, 0.26, 0.62, 1.95, 14, 2.4],
  [-3.34, 1.3, 0.2, 1.0, 1.6, 16, 1.1],
];

/**
 * The outermost points anything that MOVES reaches, as [x, y, z], for
 * the test that keeps the life in a phone's frame: the tail at the end
 * of its swish with the spade on it, the eye that opens, and the two
 * ends of every bird's round.
 */
export const LIFE_REACH: readonly (readonly [number, number, number])[] = [
  [TAIL_X.max, 0.15, TAIL[TAIL.length - 1][1]],
  [TAIL[2][0] + TAIL[2][2], 0.4, TAIL[2][1]],
  [HEAD.x - 0.24 * HEAD.scale, HEAD.y + 0.5 * HEAD.scale, HEAD.z + 0.2 * HEAD.scale],
  ...BIRDS.flatMap((b) => [
    [b[0] + Math.sign(b[0]) * b[2], b[4], b[1] - b[3]] as const,
    [b[0] + Math.sign(b[0]) * b[2], b[4], b[1] + b[3]] as const,
  ]),
];

function smooth(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}
