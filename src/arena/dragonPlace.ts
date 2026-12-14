import { TUNING } from '../game/tuning';

/*
  Where things are on Dragon's Peak (Shield & Scale, built 13 Dec 2026),
  as plain numbers with no three.js in them, so the board, the life and
  the tests all read the same ones.

  The dragon lies curled round the far end of the board. The camera
  looks almost straight down, and the ground behind the jail is the last
  sliver under the top edge of the screen, so the dragon is laid out to
  be read from above in the two places a phone shows well: its head at
  the LEFT wall and its tail down the RIGHT strip. Its shoulder and its
  haunch fill the two far corners and its back runs between them behind
  the jail.

  Reviewed 13 Dec 2026: the head first lay on the ground in the strip,
  which is 1.1 wide, so it could be no wider than its own neck and was
  45 pixels across on a phone. Now its neck comes up out of the strip
  and its chin rests on TOP of the left wall, watching the board in its
  sleep, with its gold on the ground in front of its nose. Up there it
  is nearer the camera and can be half as big again. It lies along the
  wall and never reaches over the wall's inside face: nothing of it is
  over the tray.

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

/** The heap of gold on the ground in front of its nose: middle, radius, height. */
export const HOARD = { x: -3.46, z: -0.72, r: 0.62, h: 0.27 } as const;

/**
 * The head: where the back of the skull is, which way the snout points
 * (yaw from +z), how big. It rests on the top of the left wall. Before
 * it is scaled the head is 0.41 wide either side of its middle and its
 * snout ends 0.94 in front.
 */
export const HEAD = { x: -2.97, z: -2.8, y: WALL_TOP + 0.05, yaw: 0.03, scale: 1.52 } as const;
/**
 * The ears, in the head's own measure: how far out from the middle each
 * is rooted, how long it is, how far back along the head it is laid
 * (radians from straight out sideways) and how far a flick brings it
 * forward again. Laid well back, so the one on the board's side never
 * reaches out over the tray and the other never leaves the frame.
 */
export const EAR = { root: 0.31, long: 0.29, back: 1.45, flick: 0.25 } as const;
/** How far out from the head's middle an ear ever reaches, in world units. */
export const EAR_REACH = (EAR.root + EAR.long * Math.cos(EAR.back - EAR.flick)) * HEAD.scale;
/** Half the width of the head as it lies. */
export const HEAD_HALF = 0.41 * HEAD.scale;

/**
 * The dragon's spine from the back of its head to the root of its tail,
 * as [x, z, half its height, half its width, how far its underside is
 * off the ground]: down from the head on the wall, along the left
 * strip, round the far left corner, behind the jail, round the far
 * right corner. Thickest at the shoulder and the haunch. The sides keep
 * a hand's width inside an iPhone 15's frame (they touched it before).
 */
export const SPINE: readonly (readonly [number, number, number, number, number])[] = [
  [-3.2, -3.05, 0.36, 0.36, 0.98],
  [-3.3, -3.6, 0.37, 0.37, 0.8],
  [-3.42, -4.2, 0.39, 0.39, 0.46],
  [-3.52, -4.85, 0.43, 0.42, 0.14],
  [-3.55, -5.6, 0.48, 0.47, 0],
  [-3.5, -6.5, 0.56, 0.58, 0],
  [-3.22, -7.3, 0.64, 0.68, 0],
  [-2.45, -7.95, 0.68, 0.72, 0],
  [-1.3, -8.25, 0.7, 0.74, 0],
  [0, -8.35, 0.72, 0.76, 0],
  [1.3, -8.25, 0.7, 0.74, 0],
  [2.45, -7.95, 0.68, 0.72, 0],
  [3.22, -7.3, 0.64, 0.68, 0],
  [3.52, -6.5, 0.54, 0.58, 0],
];

/**
 * The tail, down the right strip, as [x, z, thickness] where it lies
 * when it is still. The first two do not move; from there on it
 * swishes, more the nearer the tip.
 */
export const TAIL: readonly (readonly [number, number, number])[] = [
  [3.52, -6.5, 0.56],
  [3.56, -6.0, 0.52],
  [3.57, -5.5, 0.47],
  [3.56, -5.0, 0.42],
  [3.54, -4.52, 0.37],
  [3.51, -4.06, 0.325],
  [3.48, -3.62, 0.28],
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
/**
 * `drift` is how far along the wall, toward the player, a ring has gone
 * by the time it fades. It is more than three rings are wide together,
 * so they are a trail of separate puffs: when they rose on the spot,
 * each inside the last, they made a bullseye.
 */
export const SMOKE = { rings: 3, rise: 0.7, from: 0.12, to: 0.27, drift: 1.7 } as const;

/* ── the birds ────────────────────────────────────────────────────── */

/**
 * Small birds, each on a slow oval of its own: [middle x, middle z,
 * half-width, half-length, height, seconds a lap, where on the lap it
 * starts]. Over the strips and the dragon, never over the tray.
 */
export const BIRDS: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [3.46, -5.2, 0.32, 0.5, 1.7, 11, 0],
  [3.42, -5.3, 0.26, 0.62, 1.95, 14, 2.4],
  // (This one's round first reached 99.8% of the way to an iPhone 15's edge, wings not counted.)
  [-3.2, 1.2, 0.16, 0.8, 1.5, 16, 1.1],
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
  [HEAD.x - HEAD_HALF, HEAD.y + 0.3 * HEAD.scale, HEAD.z + 0.06 * HEAD.scale],
  [HEAD.x - EAR_REACH, HEAD.y + 0.42 * HEAD.scale, HEAD.z - 0.1 * HEAD.scale],
  // The last smoke ring, as high and as far along as it gets.
  [HEAD.x - SMOKE.to, HEAD.y + 0.52 * HEAD.scale + SMOKE.rise, HEAD.z + 0.86 * HEAD.scale + 0.3 + SMOKE.drift],
  ...BIRDS.flatMap((b) => [
    [b[0] + Math.sign(b[0]) * b[2], b[4], b[1] - b[3]] as const,
    [b[0] + Math.sign(b[0]) * b[2], b[4], b[1] + b[3]] as const,
  ]),
];

function smooth(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}
