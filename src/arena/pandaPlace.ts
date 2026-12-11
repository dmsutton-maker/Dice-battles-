/*
  Where things are at Panda Grove (Season 6 of the pass, Bamboo &
  Blossom, built 11 Dec 2026): the two pandas' seats, the stream that
  runs down past the far right corner and goes under the court, the
  little bridge over it, and the path the cub tumbles along from one
  panda to the other.

  One file, with no React and no three.js in it, because four things
  have to agree about these places: the props (themeData.ts puts the
  bridge where BRIDGE says), the board's own pieces (pandagroveBoard.tsx
  turns the bridge and lays the stream), the life (pandaLife.tsx) and
  the tests (tests/pandagrove.test.ts), which hold every prop clear of
  the cub's path and the path inside a phone's frame.

  World coordinates: x across the board, z toward the player, the tray's
  walls ending at x ±2.8 and z ±5.1, the jail's platform behind the far
  wall as far as z -6.9 between x ±2.45.
*/

/** A panda's seat: where it sits, which way it faces (0 is toward the player, turning toward +x), and how big it is. */
export interface PandaSeat {
  x: number;
  z: number;
  turn: number;
  size: number;
}

/** The big one, lying back against a rock in the left strip. */
export const BIG_PANDA: PandaSeat = { x: -3.31, z: -0.8, turn: 0.14, size: 1 };
/** The smaller one, sitting up in the right strip, further from the player. */
export const SMALL_PANDA: PandaSeat = { x: 3.34, z: -3.0, turn: -0.5, size: 0.86 };
/** How far from a seat's middle anything else has to keep. */
export const SEAT_CLEAR = 0.62;

/**
 * The bridge: its middle, the turn that lays its length along the cub's
 * path, and its size. `rise` is how high the middle of the deck stands.
 */
export const BRIDGE = { x: 3.1, z: -7.5, yaw: -Math.PI / 4, length: 1.3, width: 0.62, rise: 0.17 } as const;

/**
 * The stream, as the middle of its bed from where it comes into view at
 * the right-hand edge down to where it goes under the jail's platform
 * (and on under the court, where the pit opens over it). It crosses
 * under the bridge square to it.
 */
export const BROOK: readonly (readonly [number, number])[] = [
  [5.3, -9.75], [4.55, -9.05], [3.78, -8.2], [3.1, -7.5], [2.72, -7.02], [2.5, -6.55], [2.3, -6.2],
];
export const BROOK_WIDTH = 0.46;

/**
 * The cub's path, from beside the big panda up the left strip, round
 * behind the jail, over the bridge and down the right strip to the
 * small one. It goes there and back. Outside every prop, and inside an
 * iPhone 15's frame the whole way.
 */
export const CUB_PATH: readonly (readonly [number, number])[] = [
  [-3.62, -2.35], [-3.63, -3.4], [-3.62, -5.0], [-3.5, -6.5], [-3.08, -7.7], [-2.3, -8.32], [-1.2, -8.45],
  [1.3, -8.45], [2.12, -8.32],
  [BRIDGE.x - 0.46, BRIDGE.z - 0.46], [BRIDGE.x, BRIDGE.z], [BRIDGE.x + 0.46, BRIDGE.z + 0.46],
  [3.7, -6.25], [3.66, -5.0], [3.62, -3.85],
];

/** The path as a smooth line: points a few centimetres apart, and how far along each is. */
const LINE = (() => {
  const xs: number[] = [];
  const zs: number[] = [];
  const at: number[] = [];
  const n = CUB_PATH.length;
  const p = (i: number) => CUB_PATH[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const [x0, z0] = p(i - 1);
    const [x1, z1] = p(i);
    const [x2, z2] = p(i + 1);
    const [x3, z3] = p(i + 2);
    const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.06));
    for (let k = i === 0 ? 0 : 1; k <= steps; k++) {
      const t = k / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      // Catmull-Rom through the four points round this stretch.
      const x = 0.5 * (2 * x1 + (x2 - x0) * t + (2 * x0 - 5 * x1 + 4 * x2 - x3) * t2 + (3 * x1 - x0 - 3 * x2 + x3) * t3);
      const z = 0.5 * (2 * z1 + (z2 - z0) * t + (2 * z0 - 5 * z1 + 4 * z2 - z3) * t2 + (3 * z1 - z0 - 3 * z2 + z3) * t3);
      const last = xs.length - 1;
      at.push(last < 0 ? 0 : at[last] + Math.hypot(x - xs[last], z - zs[last]));
      xs.push(x);
      zs.push(z);
    }
  }
  return { xs, zs, at };
})();

/** How long the cub's path is, end to end. */
export const CUB_PATH_LENGTH = LINE.at[LINE.at.length - 1];

/** A place on the cub's path, written into by `cubAt`. */
export interface CubSpot {
  x: number;
  y: number;
  z: number;
  /** Which way the path runs here: the turn about y that points +z along it. */
  heading: number;
}

/**
 * Where the cub is `d` along its path from the big panda's end, and
 * which way the path runs there. Writes into `out` and allocates nothing.
 */
export function cubAt(d: number, out: CubSpot): CubSpot {
  const { xs, zs, at } = LINE;
  const dist = Math.max(0, Math.min(CUB_PATH_LENGTH, d));
  let lo = 0;
  let hi = at.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at[mid] <= dist) lo = mid;
    else hi = mid;
  }
  const span = at[hi] - at[lo] || 1;
  const t = (dist - at[lo]) / span;
  out.x = xs[lo] + (xs[hi] - xs[lo]) * t;
  out.z = zs[lo] + (zs[hi] - zs[lo]) * t;
  out.y = bridgeLift(out.x, out.z);
  out.heading = Math.atan2(xs[hi] - xs[lo], zs[hi] - zs[lo]);
  return out;
}

/** How high the bridge's deck is under a point, 0 anywhere off the bridge. */
export function bridgeLift(x: number, z: number): number {
  const dx = x - BRIDGE.x;
  const dz = z - BRIDGE.z;
  // Along the bridge and across it.
  const along = dx * Math.cos(BRIDGE.yaw) - dz * Math.sin(BRIDGE.yaw);
  const across = dx * Math.sin(BRIDGE.yaw) + dz * Math.cos(BRIDGE.yaw);
  const half = BRIDGE.length / 2;
  if (Math.abs(along) >= half || Math.abs(across) > BRIDGE.width / 2) return 0;
  const u = along / half;
  return 0.03 + BRIDGE.rise * (1 - u * u);
}

/** How far a point is from the nearest part of the cub's path. */
export function distanceToCubPath(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < LINE.xs.length; i++) {
    best = Math.min(best, Math.hypot(x - LINE.xs[i], z - LINE.zs[i]));
  }
  return best;
}

/** A repeatable 0..1 from a seed and a channel. Never random. */
export const jit = (seed: number, k: number): number => {
  const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
