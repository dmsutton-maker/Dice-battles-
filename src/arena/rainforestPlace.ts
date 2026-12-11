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
  x: -3.1,
  z: -7.5,
  yaw: 0.25,
  /** The size it is drawn at: the prop's `scale` in themeData.ts. */
  scale: 0.92,
  /** The top of the rock, where the stream comes over (before the scale, like the two below). */
  lip: 2.0,
  /** The shelf half way down, where the first leap lands. */
  ledge: 1.05,
  /** How far out from the rock's middle the second leap lands, before the turn. */
  reach: 0.9,
} as const;

/** A point given in the waterfall's own space (x across, z toward the board), in the world. */
export function fallsPoint(lx: number, lz: number): [number, number] {
  const c = Math.cos(FALLS.yaw) * FALLS.scale;
  const s = Math.sin(FALLS.yaw) * FALLS.scale;
  return [FALLS.x + lx * c + lz * s, FALLS.z - lx * s + lz * c];
}

/** Where the second leap lands in the basin: the white water is here. */
export const PLUNGE: readonly [number, number] = fallsPoint(0, FALLS.reach);

/**
 * The lily pond, as ovals whose union is the water: [x, z, half length,
 * half width]. The first is the basin at the foot of the falls, beside
 * the jail's left end; then the pond behind the jail, in two bays; then
 * the narrows; then the stream that takes it away to the right, which
 * wanders on far past the edge of a phone's frame, because an iPad's
 * frame is half as wide again and two players' frames are wider than
 * that, and a stream that stopped in a rounded end out there would be
 * a pond with a tail.
 */
export const POND: readonly (readonly [number, number, number, number])[] = [
  [-3.2, -6.28, 1.04, 0.84],
  [-1.75, -7.74, 1.75, 0.6],
  [0.85, -7.98, 1.65, 0.7],
  [2.95, -7.55, 1.2, 0.68],
  [4.2, -7.28, 1.2, 0.3],
  [6.3, -7.05, 1.5, 0.26],
  [8.9, -7.3, 1.7, 0.28],
  [11.8, -7.0, 1.8, 0.26],
  [15.0, -7.25, 2.2, 0.28],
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
 * a few in the basin out of the falls' way, and the bay at the jail's
 * right end, where it sees them plainly.
 */
export const LILY_PADS: readonly (readonly [number, number, number, number])[] = [
  // The basin: three in the still water on the side away from the falls.
  [-3.78, -5.98, 0.2, 0.4],
  [-3.22, -5.9, 0.18, 2.2],
  [-3.48, -5.66, 0.17, 4.0],
  // Behind the jail, left to right. Big enough for a frog to sit on with room round it.
  [-1.38, -7.6, 0.23, 1.1],
  [-0.85, -7.9, 0.22, 3.3],
  [-0.35, -7.82, 0.22, 5.2],
  [0.2, -7.86, 0.22, 0.7],
  [0.75, -7.6, 0.22, 2.9],
  [1.25, -8.15, 0.18, 4.6],
  [1.75, -7.75, 0.2, 1.8],
  [2.3, -7.98, 0.18, 3.9],
  // The bay beside the jail's right end, which the camera sees clear of
  // the vines: 11 on its left, 12 out toward the edge of the frame (with
  // the pink flower), and, after the two flowers below, 15 and 16, which
  // make a frog's round with 11.
  [3.0, -7.82, 0.23, 0.2],
  [3.98, -7.28, 0.17, 5.6],
  // Two for flowers, which no frog uses.
  [-2.75, -5.92, 0.16, 1.5],
  [2.05, -7.48, 0.14, 4.2],
  // The rest of the bay's round.
  [3.55, -7.5, 0.22, 2.4],
  [3.15, -7.18, 0.2, 4.4],
];

/** Which pads carry a flower, and of which colour. Never a pad a frog lands on. */
export const LILY_BLOOMS: readonly (readonly [number, string])[] = [
  [7, '#fff4e4'],
  [12, '#f6c8d8'],
  [13, '#f6c8d8'],
  [14, '#fff4e4'],
];

/**
 * The frogs: each has a round of pads it hops between, by index into
 * LILY_PADS, and how long it sits on each. No two share a pad. The
 * first two have the basin and the water behind the jail, where the
 * vines and the stump leaves cover them half the time; the third has the
 * bay, which is where a player actually sees a frog.
 */
export const FROGS: readonly { pads: readonly number[]; sit: number; phase: number }[] = [
  { pads: [0, 1, 2], sit: 3.4, phase: 0.6 },
  { pads: [3, 4, 6, 5], sit: 2.9, phase: 1.9 },
  { pads: [11, 15, 16], sit: 3.7, phase: 0.2 },
];
/** Bigger than life, so that a frog is a frog and not a speck at the top of a phone. */
export const FROG_SCALE = 2.0;
/** How long a hop takes, and how high it goes. */
export const FROG_HOP = { seconds: 0.62, height: 0.34 } as const;

/**
 * The toucan's bough: a broken trunk outside the right wall and the
 * mossy limb that grows from it along the strip, above the top of the
 * wall. [x, y, z] down its middle, far end first.
 */
export const BOUGH: readonly (readonly [number, number, number])[] = [
  [3.52, 0.0, -4.62],
  [3.46, 1.0, -4.5],
  [3.28, 1.55, -4.0],
  [3.12, 1.72, -3.1],
  [3.06, 1.7, -2.1],
  [3.1, 1.62, -1.25],
  [3.2, 1.46, -0.65],
];
/** How thick the limb is: half of it. */
export const LIMB_RADIUS = 0.085;

/** Where the middle of the limb is at `z` along the strip: straight between the points it is bent through. */
function limbAt(z: number, axis: 0 | 1): number {
  for (let i = 1; i + 1 < BOUGH.length; i++) {
    const a = BOUGH[i];
    const b = BOUGH[i + 1];
    if (z <= b[2] || i + 2 === BOUGH.length) {
      const u = Math.min(1, Math.max(0, (z - a[2]) / (b[2] - a[2])));
      return a[axis] + (b[axis] - a[axis]) * u;
    }
  }
  return BOUGH[1][axis];
}
export const limbX = (z: number): number => limbAt(z, 0);
export const limbY = (z: number): number => limbAt(z, 1);

/** The stretch of the limb the toucan hops along, as z from and to, and in how many hops. */
export const PERCH = { from: -3.5, to: -1.55, hops: 5 } as const;
/** The toucan: how long it sits between hops, how long a hop takes and how high it goes, and its size. */
export const TOUCAN = { sits: 1.9, hop: 0.42, height: 0.14, phase: 0.8, scale: 1.25, reach: 0.6 } as const;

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
  { rest: [-3.5, 0.3, -3.2], fly: [-3.3, 1.0, -2.3], wander: [0.14, 1.2], color: '#4aa8e8' },
  { rest: [3.48, 0.3, 0.55], fly: [3.28, 0.95, 0.9], wander: [0.12, 0.8], color: '#fdf3d8' },
  { rest: [1.6, 0.32, -8.9], fly: [0.6, 0.9, -8.25], wander: [1.5, 0.22], color: '#f4e27a' },
  { rest: [-3.4, 0.25, 1.5], fly: [-3.26, 0.9, 2.0], wander: [0.1, 0.8], color: '#4aa8e8' },
];
/** How far a butterfly's wing reaches from its body, for whoever checks it stays in frame. */
export const BUTTERFLY_SPAN = 0.17;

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
