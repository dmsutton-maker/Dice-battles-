import { TUNING } from '../game/tuning';

/*
  Where things are at Rainforest Falls (Rumble & Rain, built 11 Dec
  2026): the waterfall, the lily pond it feeds, the pads the frogs hop
  between, the bough the toucan keeps to and the leaves the butterflies
  sit out the rain under. One file, free of React and three.js, so the
  props (rainforestBoard.tsx), the life (rainforestLife.tsx) and the
  tests all read the same place.

  The lie of the land: the waterfall comes down in two leaps beyond the
  far LEFT corner of the board, into a basin beside the jail. From the
  basin the water runs on as a long lily pond behind the jail and away
  off the right of the picture. The toucan's bough is over the right
  strip. The left strip and the far right have the big plants.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
export const OUT_X = innerWidth / 2 + wallThickness;
export const OUT_Z = innerDepth / 2 + wallThickness;
export const WALL_TOP = wallHeight;

/** A repeatable 0..1 from a seed and a channel. Never random. */
export const jit = (seed: number, k: number): number => {
  const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * The waterfall: where the foot of its rock stands, how it is turned (to
 * face the board and the camera), and the heights of its two leaps. The
 * `falls` prop in themeData.ts stands at exactly (x, z); a test holds the
 * two together.
 */
export const FALLS = {
  x: -3.3,
  z: -8.0,
  yaw: 0.3,
  /** The top of the rock, where the stream comes over. */
  lip: 2.0,
  /** The shelf half way down, where the first leap lands. */
  ledge: 1.05,
  /** How far out from the rock's middle the second leap lands, before the turn. */
  reach: 0.86,
} as const;

/** A point given in the waterfall's own space (x across, z toward the board), in the world. */
export function fallsPoint(lx: number, lz: number): [number, number] {
  const c = Math.cos(FALLS.yaw);
  const s = Math.sin(FALLS.yaw);
  return [FALLS.x + lx * c + lz * s, FALLS.z - lx * s + lz * c];
}

/** Where the second leap lands in the basin: the white water is here. */
export const PLUNGE: readonly [number, number] = fallsPoint(0, FALLS.reach);

/**
 * The lily pond, as ovals whose union is the water: [x, z, half length,
 * half width]. The first is the basin at the foot of the falls, beside
 * the jail's left end; then the pond behind the jail, in two bays; then
 * the narrows; then the stream that takes it off the right of the frame.
 */
export const POND: readonly (readonly [number, number, number, number])[] = [
  [-3.38, -6.62, 0.98, 0.8],
  [-1.75, -7.74, 1.75, 0.6],
  [0.85, -7.98, 1.65, 0.7],
  [2.75, -7.62, 1.05, 0.52],
  [4.2, -7.28, 1.2, 0.3],
];

/** The water's level above the ground it lies in. */
export const POND_Y = 0.03;

/**
 * How far inside the pond's edge a point is, in world units near the
 * edge: positive in the water, negative on the bank. A smooth union, so
 * the ovals run into each other without a crease. The pond's shader does
 * the same sum from the same list.
 */
export function pondDepth(x: number, z: number): number {
  let sum = 0;
  for (const [cx, cz, rx, rz] of POND) {
    const e = (1 - Math.hypot((x - cx) / rx, (z - cz) / rz)) * Math.min(rx, rz);
    sum += Math.exp(e * POND_BLEND);
  }
  return Math.log(sum) / POND_BLEND;
}
/** How sharply the ovals are joined: higher is closer to a plain union. */
export const POND_BLEND = 9;

/**
 * Lily pads: [x, z, radius, turn]. Hand placed: a raft of them in the
 * still water behind the jail, where this camera sees between the vines,
 * a few in the basin out of the falls' way, and a string of them down
 * the narrows.
 */
export const LILY_PADS: readonly (readonly [number, number, number, number])[] = [
  [-3.92, -6.3, 0.2, 0.4],
  [-3.6, -5.98, 0.15, 2.2],
  [-2.78, -6.2, 0.17, 4.0],
  [-2.2, -7.62, 0.21, 1.1],
  [-1.62, -7.9, 0.17, 3.3],
  [-1.12, -7.52, 0.2, 5.2],
  [-0.52, -7.84, 0.16, 0.7],
  [0.18, -7.72, 0.22, 2.9],
  [0.82, -8.12, 0.17, 4.6],
  [1.38, -7.7, 0.2, 1.8],
  [2.02, -7.94, 0.16, 3.9],
  [2.62, -7.6, 0.19, 0.2],
  [3.3, -7.52, 0.15, 5.6],
];

/** Which pads carry a flower, and of which colour. */
export const LILY_BLOOMS: readonly (readonly [number, string])[] = [
  [3, '#f6c8d8'],
  [7, '#fff4e4'],
  [10, '#f6c8d8'],
  [1, '#fff4e4'],
];

/**
 * The frogs: each has a round of pads it hops between, by index into
 * LILY_PADS, and how long it sits on each. No two share a pad.
 */
export const FROGS: readonly { pads: readonly number[]; sit: number; phase: number }[] = [
  { pads: [0, 2, 1], sit: 3.4, phase: 0.6 },
  { pads: [4, 5, 6, 3], sit: 2.9, phase: 1.9 },
  { pads: [8, 9, 11, 12], sit: 3.7, phase: 0.2 },
];
/** How long a hop takes, and how high it goes. */
export const FROG_HOP = { seconds: 0.62, height: 0.34 } as const;

/**
 * The toucan's bough: a broken trunk outside the right wall and the
 * mossy limb that grows from it along the strip, above the top of the
 * wall. [x, y, z] down its middle, far end first.
 */
export const BOUGH: readonly (readonly [number, number, number])[] = [
  [3.72, 0.0, -4.55],
  [3.66, 1.05, -4.45],
  [3.5, 1.62, -3.95],
  [3.36, 1.8, -3.1],
  [3.3, 1.78, -2.1],
  [3.33, 1.68, -1.25],
  [3.42, 1.5, -0.65],
];
/** The stretch of the limb the toucan hops along, as z from and to, and the limb's height there. */
export const PERCH = { from: -3.45, to: -1.5, x: 3.32, y: 1.8, hops: 5 } as const;

/**
 * Where a butterfly sits out the rain, tucked under the edge of a big
 * leaf: [x, y, z]. And the loop each flies when it eases: a middle, how
 * far it wanders along x and z, and how high. All of it outside the
 * tray, over the strips and the far band.
 */
export const BUTTERFLIES: readonly {
  rest: readonly [number, number, number];
  fly: readonly [number, number, number];
  wander: readonly [number, number];
  color: string;
}[] = [
  { rest: [-3.2, 0.42, -3.05], fly: [-3.5, 1.9, -2.2], wander: [0.3, 1.5], color: '#4aa8e8' },
  { rest: [-3.3, 0.36, 1.2], fly: [-3.45, 1.8, 1.9], wander: [0.26, 1.3], color: '#f0a24a' },
  { rest: [3.16, 0.4, 0.95], fly: [3.5, 2.3, 1.6], wander: [0.24, 1.2], color: '#4aa8e8' },
  { rest: [2.5, 0.44, -8.72], fly: [1.2, 1.7, -8.7], wander: [1.8, 0.5], color: '#f4e27a' },
];

/**
 * The rain: how hard it is falling at `t` seconds, 0 to 1. It rains for
 * most of a minute, eases over a few seconds, holds off for a while and
 * comes back. Everything that answers to the rain reads this one clock:
 * the streaks, the rings on the pond, the butterflies.
 */
export const RAIN = { period: 56, eases: 30, gone: 35, back: 50, here: 55 } as const;
export function rainAt(t: number): number {
  const u = ((t % RAIN.period) + RAIN.period) % RAIN.period;
  if (u < RAIN.eases) return 1;
  if (u < RAIN.gone) return 1 - smooth((u - RAIN.eases) / (RAIN.gone - RAIN.eases));
  if (u < RAIN.back) return 0;
  if (u < RAIN.here) return smooth((u - RAIN.back) / (RAIN.here - RAIN.back));
  return 1;
}

function smooth(x: number): number {
  const k = x < 0 ? 0 : x > 1 ? 1 : x;
  return k * k * (3 - 2 * k);
}
