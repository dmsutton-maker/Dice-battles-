import { RETREAT_POOL, RETREAT_POOL_RADIUS } from '../game/stations';
import { TUNING } from '../game/tuning';

/*
  Where things are at the Swimming Pool (a coin-shop battlefield, built
  14 Dec 2026), written down once so the board's own pieces
  (swimmingpoolBoard.tsx), its life (swimmingpoolLife.tsx) and its
  tests (tests/swimmingpool.test.ts) cannot disagree about it.

  The board is a tiled basin with a coping round its top, and the water
  is all around it: a lap pool lies in the strip each side, from beside
  the cabanas to short of the player's pads. Swimmers do lengths in
  them, keeping to the right of their lane as swimmers do, so each one
  goes up one side of a long thin loop and back down the other. A
  spiral slide on the far right corner lets a child out into the
  right-hand pool; a lifeguard watches the left-hand one from a chair
  on the far left corner.
*/

/** Deterministic 0..1 from a number and a channel. Never the random function: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
export const HALF_W = innerWidth / 2;
export const HALF_D = innerDepth / 2;
/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;
/** The middle line of a long wall's top, and of an end wall's. */
export const WALL_X = HALF_W + wallThickness / 2;
export const WALL_Z = HALF_D + wallThickness / 2;
/** How high the walls are. */
export const RIM_Y = wallHeight;
/** The outside faces of the walls. */
export const OUT_X = HALF_W + wallThickness;
export const OUT_Z = HALF_D + wallThickness;

/* ── the two lap pools ────────────────────────────────────────────── */

/**
 * A lap pool, on the right; the left one is its mirror image. `inner`
 * and `outer` are the water's edges across the strip, `far` and `near`
 * its ends. The kerb round it is `kerb` wide and stands `kerbTop`
 * above the paving; the tiled bottom and the water lie `bottomY` and
 * `waterY` above the paving.
 */
export const POOL = {
  inner: OUT_X + 0.18,
  outer: 4.62,
  far: -5.5,
  near: 3.4,
  kerb: 0.16,
  kerbTop: 0.085,
  bottomY: 0.012,
  waterY: 0.05,
} as const;
export const POOL_WIDE = POOL.outer - POOL.inner;
export const POOL_LONG = POOL.near - POOL.far;
/** The way the water's own pattern drifts (water.tsx's `flow`), toward the far end, in units a second. */
export const FLOW = 0.1;

/** The paddling pool by the pads (every battlefield has a pond there, ThemedArena.tsx): where it is, how big, and how high this board's own water lies on it. */
export const PADDLING = { x: RETREAT_POOL[0], z: RETREAT_POOL[1], r: RETREAT_POOL_RADIUS, y: 0.2 } as const;

/** The lane the swimmers use: its middle, and how far either side of it they keep. The lane rope floats beyond it. */
export const LANE = { x: 3.3, half: 0.125, rope: 3.76 } as const;
/** How fast a swimmer goes, in units a second: every one the same, so nobody ever catches anybody up. */
export const SWIM_SPEED = 0.3;

/**
 * A swimmer: which pool (-1 the left, 1 the right), the two ends of
 * the lengths they swim, how far round their loop they start (0..1),
 * and what they wear.
 */
export interface Swimmer {
  side: -1 | 1;
  far: number;
  near: number;
  start: number;
  cap: string;
  suit: string;
  skin: string;
}

/*
  Two in the left-hand pool, half a loop apart, so they pass in the
  middle of every length; one in the right-hand pool, which keeps its
  far end for the slide and its near end for the swim ring. Caps and
  suits in the pool's own muted colors, none of them a face color.
*/
export const SWIMMERS: readonly Swimmer[] = [
  { side: -1, far: -4.75, near: 2.2, start: 0.0, cap: '#da7e6a', suit: '#2f6a8a', skin: '#e0b48c' },
  { side: -1, far: -4.75, near: 2.2, start: 0.5, cap: '#e3c05c', suit: '#5a4a7a', skin: '#b98660' },
  { side: 1, far: -3.2, near: 1.2, start: 0.3, cap: '#ece2ca', suit: '#b0564a', skin: '#d9a57c' },
];

/** How big a swimmer is drawn, and how long and how wide one is before that (nose of the reaching hand to the toes; shoulder to shoulder). */
export const SWIMMER = { scale: 1.7, length: 0.56, width: 0.17 } as const;

/** How long a swimmer's loop is: two lengths and the two turns. */
export function loopLength(s: Swimmer): number {
  const h = (s.near - s.far) / 2 - LANE.half;
  return 4 * h + 2 * Math.PI * LANE.half;
}

/**
 * Where swimmer `i` is at `t` seconds: `out` is filled with x, z and
 * the way they are heading (radians about y; 0 is toward the player).
 * Up one side of the lane and back down the other, a half turn at each
 * wall, all of it at one steady speed. Allocates nothing.
 */
export function swimAt(t: number, i: number, out: { x: number; z: number; heading: number }): void {
  const s = SWIMMERS[i];
  const r = LANE.half;
  const h = (s.near - s.far) / 2 - r;
  const mid = (s.near + s.far) / 2;
  const lap = 4 * h + 2 * Math.PI * r;
  const u = (t * SWIM_SPEED) / lap + s.start;
  let d = (u - Math.floor(u)) * lap;
  // `along` is toward the player, `across` away from the board.
  let along: number;
  let across: number;
  let goAlong: number;
  let goAcross: number;
  if (d < 2 * h) {
    // Away from the player, on the side of the lane nearer the board.
    along = h - d;
    across = -r;
    goAlong = -1;
    goAcross = 0;
  } else if ((d -= 2 * h) < Math.PI * r) {
    const a = d / r;
    along = -h - r * Math.sin(a);
    across = -r * Math.cos(a);
    goAlong = -Math.cos(a);
    goAcross = Math.sin(a);
  } else if ((d -= Math.PI * r) < 2 * h) {
    along = -h + d;
    across = r;
    goAlong = 1;
    goAcross = 0;
  } else {
    const a = (d - 2 * h) / r;
    along = h + r * Math.sin(a);
    across = r * Math.cos(a);
    goAlong = Math.cos(a);
    goAcross = -Math.sin(a);
  }
  out.x = s.side * (LANE.x + across);
  out.z = mid + along;
  out.heading = Math.atan2(s.side * goAcross, goAlong);
}

/** How far round its stroke a swimmer's arms are at `t` (radians): one arm reaches as the other pulls. */
export function strokeAt(t: number, i: number): number {
  return t * 3.1 + i * 2.1;
}

/** How hard the feet are kicking at `t`, 0..1: the white water behind a swimmer swells and sinks with it, and never goes. */
export function kickAt(t: number, i: number): number {
  return 0.72 + 0.28 * Math.sin(t * 9.5 + i * 1.7);
}

/* ── the water slide ──────────────────────────────────────────────── */

/**
 * The slide, on the far right corner, measured from the corner's own
 * foot (the middle of the corner of the wall, on the tray's floor
 * level). A flume winds down round a post, wider with every turn, so
 * that from overhead it is a spiral like a snail's shell; where it
 * comes round to the front it straightens and runs out over the kerb
 * into the right-hand pool.
 */
export const SLIDE = {
  /** The post the flume winds round, set outward and back so that nothing of the flume is over the tray. */
  hubX: 0.3,
  hubZ: -0.14,
  /** How far out the flume is at its top and at the bottom of the spiral. */
  rTop: 0.2,
  rFoot: 0.47,
  /** How many turns, and how high the flume's bed is at the top and at the bottom of the spiral. */
  turns: 1.25,
  yTop: wallHeight + 0.07 + 1.0,
  yFoot: wallHeight + 0.07 + 0.14,
  /** Where the chute lets out: how far beyond the corner, and how high above the water. */
  outX: 1.04,
  outY: GROUND + POOL.waterY + 0.1,
  /** Half the width of the flume. */
  half: 0.105,
} as const;

/** The spiral's length and the chute's, worked out once. */
const SPIRAL_STEPS = 48;
const spiralPoint = (k: number, out: { x: number; y: number; z: number }) => {
  // The flume comes round to the front of the post (toward the player) heading outward.
  const a = Math.PI / 2 + (1 - k) * SLIDE.turns * Math.PI * 2;
  const r = SLIDE.rTop + (SLIDE.rFoot - SLIDE.rTop) * k;
  out.x = SLIDE.hubX + Math.cos(a) * r;
  out.z = SLIDE.hubZ + Math.sin(a) * r;
  out.y = SLIDE.yTop + (SLIDE.yFoot - SLIDE.yTop) * k;
};
const SP = { x: 0, y: 0, z: 0 };
const SPIRAL_LENGTH = (() => {
  let total = 0;
  spiralPoint(0, SP);
  let px = SP.x;
  let py = SP.y;
  let pz = SP.z;
  for (let i = 1; i <= SPIRAL_STEPS; i++) {
    spiralPoint(i / SPIRAL_STEPS, SP);
    total += Math.hypot(SP.x - px, SP.y - py, SP.z - pz);
    px = SP.x;
    py = SP.y;
    pz = SP.z;
  }
  return total;
})();
const CHUTE_FROM = { x: SLIDE.hubX, y: SLIDE.yFoot, z: SLIDE.hubZ + SLIDE.rFoot };
const CHUTE_LENGTH = Math.hypot(SLIDE.outX - CHUTE_FROM.x, SLIDE.outY - CHUTE_FROM.y);
export const SLIDE_LENGTH = SPIRAL_LENGTH + CHUTE_LENGTH;
/** How far along the whole slide (0..1) the spiral ends and the chute begins. */
export const SLIDE_BEND = SPIRAL_LENGTH / SLIDE_LENGTH;

/**
 * A point on the slide's bed, `u` of the way down it (0 the top, 1
 * the mouth), from the corner's own foot: x, y, z and the way the
 * flume is heading there in plan (radians about y; 0 toward the
 * player). Allocates nothing.
 */
export function slideAt(u: number, out: { x: number; y: number; z: number; heading: number }): void {
  const c = u < 0 ? 0 : u > 1 ? 1 : u;
  if (c < SLIDE_BEND) {
    const k = c / SLIDE_BEND;
    spiralPoint(k, SP);
    out.x = SP.x;
    out.y = SP.y;
    out.z = SP.z;
    const a = Math.PI / 2 + (1 - k) * SLIDE.turns * Math.PI * 2;
    // Going round the way the angle falls.
    out.heading = Math.atan2(Math.sin(a), -Math.cos(a));
  } else {
    const k = (c - SLIDE_BEND) / (1 - SLIDE_BEND);
    out.x = CHUTE_FROM.x + (SLIDE.outX - CHUTE_FROM.x) * k;
    out.y = CHUTE_FROM.y + (SLIDE.outY - CHUTE_FROM.y) * k;
    out.z = CHUTE_FROM.z;
    out.heading = Math.PI / 2;
  }
}

/** Where the far right corner's foot is, and so where the slide lets out into the pool. */
export const SLIDE_CORNER = { x: WALL_X, z: -WALL_Z } as const;
export const SPLASH_AT = { x: SLIDE_CORNER.x + SLIDE.outX + 0.08, z: SLIDE_CORNER.z + SLIDE.hubZ + SLIDE.rFoot } as const;

/** One go on the slide, in seconds: the ride down, the splash, and the wait for the next child. */
export const RIDE = { seconds: 15, down: 0.46, splash: 0.2 } as const;

/**
 * The child on the slide at `t`: how far down it they are (0..1), how
 * big they are drawn (0 when nobody is on it: a child grows out of
 * nothing at the top in half a second and is gone under the water at
 * the mouth), and how far the splash has spread (0 none, rising to 1,
 * then nothing again).
 */
export function rideAt(t: number, out: { u: number; size: number; splash: number }): void {
  const s = (((t / RIDE.seconds) % 1) + 1) % 1;
  if (s < RIDE.down) {
    const k = s / RIDE.down;
    out.u = k;
    out.size = Math.min(1, k * 14, (1 - k) * 30);
    out.splash = 0;
  } else if (s < RIDE.down + RIDE.splash) {
    out.u = 1;
    out.size = 0;
    out.splash = (s - RIDE.down) / RIDE.splash;
  } else {
    out.u = 0;
    out.size = 0;
    out.splash = 0;
  }
}

/* ── the swim ring adrift ─────────────────────────────────────────── */

/** The swim ring adrift at the near end of the right-hand pool: where it idles about, how far it wanders, and how big it is. */
export const ADRIFT = { x: 3.3, z: 2.3, wanderX: 0.07, wanderZ: 0.3, radius: 0.15, tube: 0.055 } as const;

/** Where the ring is at `t`, and how far it has turned. A slow wander, never still and never quick. */
export function driftAt(t: number, out: { x: number; z: number; spin: number; bob: number }): void {
  out.x = ADRIFT.x + Math.sin(t * 0.13 + 0.4) * ADRIFT.wanderX;
  out.z = ADRIFT.z + Math.sin(t * 0.085 + 1.9) * ADRIFT.wanderZ;
  out.spin = t * 0.11;
  out.bob = Math.sin(t * 1.3) * 0.006;
}

/* ── the sun on the water ─────────────────────────────────────────── */

/** Glints of sun on the two pools: how many on each, and how long one takes to swell and go. */
export const GLINTS_EACH = 16;
export const GLINT_SECONDS = 4.2;

/**
 * Glint `i` at `t`: where it is and how big (0..1). Each one drifts
 * toward the far end with the water's own pattern (FLOW), swelling
 * from nothing and going back to nothing; when it has gone it comes
 * up somewhere else. They keep to the part of the pool a phone shows.
 */
export function glintAt(t: number, i: number, out: { x: number; z: number; size: number }): void {
  const side = i < GLINTS_EACH ? -1 : 1;
  const phase = t / GLINT_SECONDS + jit(i, 1);
  const turn = Math.floor(phase);
  const k = phase - turn;
  const across = POOL.inner + 0.12 + jit(i * 7 + turn * 13, 2) * 0.86;
  const along = POOL.far + 0.62 + jit(i * 5 + turn * 11, 3) * (POOL_LONG - 0.9);
  out.x = side * across;
  out.z = along - k * GLINT_SECONDS * FLOW;
  out.size = Math.sin(k * Math.PI) ** 2;
}

/* ── the lifeguard ────────────────────────────────────────────────── */

/** How far the lifeguard's head is turned at `t` (radians): a slow look up the pool and down it. */
export function watchAt(t: number): number {
  return Math.sin(t * 0.32) * 0.75;
}

/** How far a parasol's fringe is swung at `t` (radians about the pole), by a seed of its own. */
export function fringeAt(t: number, seed: number): number {
  return Math.sin(t * 1.1 + seed) * 0.07 + Math.sin(t * 2.3 + seed * 1.7) * 0.025;
}

/**
 * The points the life reaches, for the test that holds them inside
 * both phone frames: the outer shoulder of a swimmer at each end of
 * each loop, the swim ring at its widest wander, and the splash.
 * [x, z, how high].
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  ...SWIMMERS.flatMap((s) => {
    const x = s.side * (LANE.x + LANE.half + (SWIMMER.width / 2) * SWIMMER.scale);
    return [
      [x, s.far, 0.1],
      [x, s.near, 0.1],
    ] as [number, number, number][];
  }),
  [ADRIFT.x + ADRIFT.wanderX + ADRIFT.radius + ADRIFT.tube, ADRIFT.z + ADRIFT.wanderZ, 0.1],
  [ADRIFT.x + ADRIFT.wanderX + ADRIFT.radius + ADRIFT.tube, ADRIFT.z - ADRIFT.wanderZ, 0.1],
  [SPLASH_AT.x + 0.27, SPLASH_AT.z, 0.1],
];
