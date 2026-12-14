/*
  Where things are in the Hedge Maze (a coin-shop battlefield, built 14
  Dec 2026), and when they move, written down once so the board's own
  pieces (hedgemazeBoard.tsx), its life (hedgemazeLife.tsx) and its
  tests (tests/hedgemaze.test.ts) cannot disagree about it.

  The board is the paved court at the heart of the maze. The camera
  looks almost straight down, so the strips beside the walls are narrow:
  an iPhone 15 shows the ground to x 4.0 at the middle of the board and
  only 3.68 at the near end, and the wall's own top hides the ground out
  to about x 3.04. Each strip is one corridor of the maze: gravel, the
  board's own hedge on one side and the next hedge of the maze on the
  other. Everything that stands or walks in one is on one line down it,
  and whoever walks does it in the far half, where a strip is widest.

  Nothing here uses the random function: the maze is the same every
  round.
*/

/** Deterministic 0..1 from a number and a channel. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/** The line down the middle of each corridor that things stand and walk on. */
export const STRIP_X = 3.26;

const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
export const ease = (k: number) => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};

/* ── the maze outside the walls ───────────────────────────────────── */

/** How high the maze's hedges stand above the gravel, and how wide a hedge is. */
export const HEDGE_HIGH = 0.5;
export const HEDGE_WIDE = 0.6;
/** Where the hedge on the far side of each corridor begins. */
export const OUTER_X = 3.72;

/** One clipped hedge of the maze, as the ground it stands on: x from, x to, z from, z to. */
export type HedgeRun = readonly [number, number, number, number];

/** The hedge across the left-hand corridor: the dead end the two children walk into, one from each side. */
export const DEAD_END: HedgeRun = [-OUTER_X, -2.86, -1.14, -0.7];
/**
 * Every hedge that stands right across a corridor beside the board, the
 * children's among them: the dead ends, which are what tells a maze from
 * a garden with a path round it. Each is clear of whatever stands in its
 * corridor and of whoever walks there, and the left-hand corridor's are
 * not where the right-hand one's are.
 */
export const DEAD_ENDS: readonly HedgeRun[] = [
  DEAD_END,
  [-OUTER_X, -2.86, 2.28, 2.7],
  [2.86, OUTER_X, -4.72, -4.3],
  [2.86, OUTER_X, -0.38, 0.04],
  [2.86, OUTER_X, 2.0, 2.42],
];

/**
 * Every hedge of the maze that a phone can see, the widest phone
 * included. The two corridors beside the board run on beyond the far
 * wall; each has an opening in its outer hedge, and beyond that hedge is
 * the next corridor and the next hedge. Beyond the gazebo a hedge runs
 * across with the gate arch standing before the gap in it, and by the
 * player's end two short rows stand beyond the pads.
 */
export const HEDGES: readonly HedgeRun[] = (() => {
  const runs: HedgeRun[] = [...DEAD_ENDS];
  const O = OUTER_X;
  const W = HEDGE_WIDE;
  // The outer hedge of each corridor, with its openings: the left one's are not where the right one's are.
  const outer: Record<number, [number, number][]> = {
    // (Every stretch of a corridor between two dead ends has an opening of its own: nobody is walled in.)
    [-1]: [[-10.7, -9.75], [-8.55, -3.75], [-2.85, 0.95], [1.85, 3.62], [4.5, 6.3]],
    [1]: [[-10.7, -9.75], [-8.55, -5.9], [-5.0, -1.75], [-0.85, 0.3], [1.1, 4.4], [5.3, 9.2]],
  };
  for (const side of [-1, 1]) {
    for (const [z0, z1] of outer[side]) runs.push(side < 0 ? [-O - W, -O, z0, z1] : [O, O + W, z0, z1]);
    // The hedge beyond the next corridor, and two hedges across that corridor.
    const far = O + W + 0.62;
    runs.push(side < 0 ? [-far - W, -far, -10.7, 9.2] : [far, far + W, -10.7, 9.2]);
    for (const z of side < 0 ? [-6.4, 0.2] : [-3.2, 2.2]) runs.push(side < 0 ? [-far, -O - W, z, z + 0.45] : [O + W, far, z, z + 0.45]);
    // Behind the alcove in the far corner, where a tub stands.
    runs.push(side < 0 ? [-far, -O - W + 0.02, -9.75, -9.3] : [O + W - 0.02, far, -9.75, -9.3]);
  }
  // Beyond the gazebo: a hedge across, a gap in the middle of it where the gate arch stands, and one more behind.
  runs.push([-2.9, -0.62, -9.85, -9.35], [0.62, 2.9, -9.85, -9.35], [-2.2, 2.2, -10.75, -10.3]);
  // By the player's end, beyond the pads: two short rows and a return.
  runs.push([-1.72, -0.55, 7.32, 7.8], [0.62, 2.62, 7.32, 7.8], [2.14, 2.62, 7.8, 8.9], [-1.9, 1.4, 8.5, 9.0]);
  return runs;
})();

/* ── walking to and fro ───────────────────────────────────────────── */

/**
 * One walk out and back, as a fraction 0..1 of the way out: wait at
 * home until `leave`, walk out at a steady pace for `walk` seconds,
 * stand there until `back`, walk home at the same pace and wait for the
 * round to end. The pace is steady: the first and last tenth of a walk
 * are eased so nobody starts or stops in a frame.
 */
export function outAndBack(t: number, round: number, leave: number, walk: number, back: number): number {
  const u = ((t % round) + round) % round;
  if (u <= leave) return 0;
  if (u < leave + walk) return steady((u - leave) / walk);
  if (u <= back) return 1;
  if (u < back + walk) return 1 - steady((u - back) / walk);
  return 0;
}
/** 0..1 at a steady pace, eased over the first and last tenth. */
export function steady(k: number): number {
  const c = clamp01(k);
  const E = 0.1;
  // A straight run with a parabola into and out of it: the middle is (1 - E) of the time at one speed.
  const v = 1 / (1 - E);
  if (c < E) return (v * c * c) / (2 * E);
  if (c > 1 - E) return 1 - (v * (1 - c) * (1 - c)) / (2 * E);
  return v * (c - E / 2);
}
/** Whether a walker is on the move at `t`, 0..1: 1 in the middle of a walk, 0 standing. */
export function walking(t: number, round: number, leave: number, walk: number, back: number): number {
  const u = ((t % round) + round) % round;
  const k = u > leave && u < leave + walk ? (u - leave) / walk : u > back && u < back + walk ? (u - back) / walk : -1;
  if (k < 0) return 0;
  return ease(Math.min(k, 1 - k) / 0.1);
}
/**
 * Which way a walker faces, 0 (the way out) to 1 (the way home): it
 * turns round once it has stood at the far end a while, and turns back
 * while it waits at home.
 */
export function turned(t: number, round: number, leave: number, walk: number, back: number): number {
  const u = ((t % round) + round) % round;
  const TURN = 1.0;
  void walk;
  if (u >= leave && u < back) return ease((u - (back - TURN)) / TURN);
  // On the way home, or at home: it faces home until the last second before it sets out again.
  const until = (leave - u + round) % round;
  return ease(until / TURN);
}

/** How long one round of the children's walk is, in seconds. */
export const ROUND = 24;
/** How fast a child walks, in units a second. */
export const PACE = 0.4;
/** How big the children are drawn, and what one measures before scaling: across the shoulders, and to the top of the head. */
export const KID_SCALE = 1.7;
export const KID = { span: 0.24, height: 0.5 } as const;

/**
 * The two children in the left-hand corridor. One sets out from the far
 * end and one from the player's end; each comes up against the same
 * hedge from its own side at the same moment, they wave to each other
 * over it, and each turns and walks back the way it came.
 */
export const FAR_KID = { x: -STRIP_X, home: -4.75, end: DEAD_END[2] - 0.34 } as const;
export const NEAR_KID = { x: -STRIP_X, home: 1.8, end: DEAD_END[3] + 0.34 } as const;
/** When the two of them have both arrived, and when they both turn to go. */
export const MEET_AT = 8.2;
export const PART_AT = 12.4;
const walkOf = (kid: { home: number; end: number }) => Math.abs(kid.end - kid.home) / PACE;
export const FAR_WALK = walkOf(FAR_KID);
export const NEAR_WALK = walkOf(NEAR_KID);

/** Where along the corridor a child is at `t`. */
export function farKidAt(t: number): number {
  return FAR_KID.home + (FAR_KID.end - FAR_KID.home) * outAndBack(t, ROUND, MEET_AT - FAR_WALK, FAR_WALK, PART_AT);
}
export function nearKidAt(t: number): number {
  return NEAR_KID.home + (NEAR_KID.end - NEAR_KID.home) * outAndBack(t, ROUND, MEET_AT - NEAR_WALK, NEAR_WALK, PART_AT);
}
/** How far a child's waving arm is up at `t`, 0..1: up while the two of them stand at the hedge, down before they turn. */
export function waveUp(t: number): number {
  const u = ((t % ROUND) + ROUND) % ROUND;
  return ease((u - MEET_AT - 0.2) / 0.5) * (1 - ease((u - (PART_AT - 1.6)) / 0.5));
}
/** The swing of a raised arm, -1..1. */
export function waveSwing(t: number): number {
  return Math.sin(t * 5.4);
}

/* ── the gardener ─────────────────────────────────────────────────── */

/** The gardener stands in the right-hand corridor and clips the topiary in the tub beyond. */
export const TOPIARY = { x: STRIP_X, z: -3.3 } as const;
export const GARDENER = { x: STRIP_X, z: -2.5, scale: 1.75 } as const;
/**
 * How far open the shears are at `t`, 0 (shut) to 1: four snips, then
 * the gardener stands back to look for a moment, every seven seconds.
 */
export const SNIP_ROUND = 7;
export function snipAt(t: number): number {
  const u = ((t % SNIP_ROUND) + SNIP_ROUND) % SNIP_ROUND;
  if (u > 4.4) return 0.35 * ease((u - 4.4) / 0.4) * (1 - ease((u - 6.4) / 0.5));
  return 0.5 - 0.5 * Math.cos((u / 1.1) * Math.PI * 2);
}
/** How far the gardener is leaned back to look at the work, 0..1. */
export function lookBack(t: number): number {
  const u = ((t % SNIP_ROUND) + SNIP_ROUND) % SNIP_ROUND;
  return ease((u - 4.5) / 0.6) * (1 - ease((u - 6.2) / 0.6));
}
/** The clippings that fall from the shears: how many, and how far through its fall clipping `i` is at `t`, 0..1. */
export const CLIPPINGS = 4;
export function clippingAt(t: number, i: number): number {
  const k = (t / 2.2 + i / CLIPPINGS) % 1;
  return k < 0 ? k + 1 : k;
}

/* ── the rabbit ───────────────────────────────────────────────────── */

/**
 * The rabbit comes out from under the board's near hedge onto the
 * gravel across the front, hops along it, sits up to look, and hops
 * back in where it came out.
 */
export const RABBIT = { burrowX: 1.15, burrowZ: 5.2, laneZ: 5.6, farX: -0.85, hops: 6, round: 17, scale: 1.5 } as const;
/** How far along its outing the rabbit is at `t`, 0 (in the hedge) to 1 (sitting up at the far end of its run). */
export function rabbitOut(t: number): number {
  // Out for 5 seconds, sits for 3.4, back for 5, away for the rest.
  return outAndBack(t - 1.5, RABBIT.round, 0, 5, 8.4);
}
/** Where the rabbit is `k` of the way out: [x, z]. The first hop is out from under the hedge, the rest are along the gravel. */
export function rabbitX(k: number): number {
  const along = clamp01((k - 1 / RABBIT.hops) / (1 - 1 / RABBIT.hops));
  return RABBIT.burrowX + (RABBIT.farX - RABBIT.burrowX) * along;
}
export function rabbitZ(k: number): number {
  return RABBIT.burrowZ + (RABBIT.laneZ - RABBIT.burrowZ) * ease(k * RABBIT.hops);
}
/**
 * Which way the rabbit faces at `t`, as a turn about the upright (0 is
 * toward the player): out of the hedge toward the player, then along the
 * gravel; round through facing the player while it sits; back along the
 * gravel, and round to face the hedge for the last hop in.
 */
export function rabbitHeading(t: number): number {
  const u = (((t - 1.5) % RABBIT.round) + RABBIT.round) % RABBIT.round;
  const hop = rabbitOut(t) * RABBIT.hops;
  const along = RABBIT.farX < RABBIT.burrowX ? -Math.PI / 2 : Math.PI / 2;
  if (u < 5) return along * ease((hop - 0.6) / 0.6);
  if (u < 8.4) return along - 2 * along * ease((u - 5.6) / 2.4);
  return -along + (Math.PI + along) * ease((1.2 - hop) / 0.6);
}
/** How high off the ground it is `k` of the way out: one arc a hop. */
export function rabbitHop(k: number): number {
  if (k <= 0 || k >= 1) return 0;
  return Math.abs(Math.sin(k * RABBIT.hops * Math.PI)) * 0.13;
}
/** How big it is drawn `k` of the way out: it grows out of the hedge over its first half hop, and never appears in a frame. */
export function rabbitSize(k: number): number {
  return ease((k * RABBIT.hops) / 0.5);
}
/** How far up it is sitting at `t`, 0..1: up on its haunches while it looks about. */
export function rabbitSitUp(t: number): number {
  const u = (((t - 1.5) % RABBIT.round) + RABBIT.round) % RABBIT.round;
  return ease((u - 5.2) / 0.5) * (1 - ease((u - 7.8) / 0.5));
}

/* ── the butterflies ──────────────────────────────────────────────── */

/**
 * Where each butterfly keeps to: over the roses along the outside of a
 * long wall, over the far corners and over the rose arch. [x, y, z] of
 * the middle of its round, never over the board.
 */
export const BUTTERFLIES: readonly (readonly [number, number, number])[] = [
  [-2.86, 1.86, -3.4],
  [-2.9, 1.8, -0.4],
  [2.9, 1.84, -1.6],
  [2.86, 1.8, 1.3],
  [-1.3, 1.78, -5.02],
  [0.5, 1.2, -8.75],
];
/** How far a butterfly strays from the middle of its round. */
export const FLUTTER = { x: 0.2, y: 0.09, z: 0.34 } as const;
/** Where butterfly `i` is at `t`, written into `out` as [x, y, z]: a slow figure of eight, each on its own time. */
export function butterflyAt(t: number, i: number, out: { x: number; y: number; z: number }): void {
  const c = BUTTERFLIES[i];
  const a = t * (0.42 + jit(i, 1) * 0.16) + i * 1.7;
  out.x = c[0] + Math.sin(a * 2) * FLUTTER.x * 0.5 + Math.sin(a * 0.37 + i) * FLUTTER.x * 0.5;
  out.y = c[1] + Math.sin(a * 3.1 + i) * FLUTTER.y;
  out.z = c[2] + Math.sin(a) * FLUTTER.z;
}
/** Which way it is heading, as a turn about the upright. */
export function butterflyHeading(t: number, i: number): number {
  const a = t * (0.42 + jit(i, 1) * 0.16) + i * 1.7;
  return Math.atan2(Math.cos(a * 2) * FLUTTER.x, Math.cos(a) * FLUTTER.z);
}
/** How far its wings are folded up at `t`, 0 (flat) to 1 (shut over its back). */
export function wingFold(t: number, i: number): number {
  return 0.5 + 0.5 * Math.sin(t * 9 + i * 2.1);
}

/* ── the fountain ─────────────────────────────────────────────────── */

/**
 * The urn fountain on the far right corner, measured from the middle of
 * the corner of the wall: how wide its basin, how high the basin's water
 * and the urn's lip are above the wall's top.
 */
export const FOUNTAIN = { basin: 0.35, water: 0.2, lip: 0.62, urn: 0.13 } as const;
/** The water that spills from the urn: how many streams, how many drops in each, how long a drop takes to fall. */
export const STREAMS = 6;
export const DROPS = 4;
export const DROP_SECONDS = 1.1;
/** How far through its fall drop `j` of a stream is at `t`, 0..1. No two are in step. */
export function dropAt(t: number, stream: number, j: number): number {
  const k = (t / DROP_SECONDS + j / DROPS + stream * 0.137) % 1;
  return k < 0 ? k + 1 : k;
}
/** How far out from the urn's middle a drop is `k` of the way down, and how high above the basin's water. */
export function dropOut(k: number): number {
  return FOUNTAIN.urn + 0.12 * k;
}
export function dropHigh(k: number): number {
  return (FOUNTAIN.lip - FOUNTAIN.water) * (1 - k * k) + 0.04 * Math.sin(k * Math.PI);
}

/* ── where the life reaches ───────────────────────────────────────── */

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: each with how high the thing there stands.
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  // The two children at each end of their walks, by their outside shoulders.
  [FAR_KID.x - (KID.span / 2) * KID_SCALE, FAR_KID.home, KID.height * KID_SCALE],
  [FAR_KID.x - (KID.span / 2) * KID_SCALE, FAR_KID.end, KID.height * KID_SCALE],
  [NEAR_KID.x - (KID.span / 2) * KID_SCALE, NEAR_KID.end, KID.height * KID_SCALE],
  [NEAR_KID.x - (KID.span / 2) * KID_SCALE, NEAR_KID.home, KID.height * KID_SCALE],
  // The gardener, by the outside shoulder and the brim of the hat.
  [GARDENER.x + 0.16 * GARDENER.scale, GARDENER.z, 0.52 * GARDENER.scale],
  // The rabbit at each end of its run.
  [RABBIT.burrowX, RABBIT.burrowZ, 0.2 * RABBIT.scale],
  [RABBIT.farX - 0.1, RABBIT.laneZ + 0.1, 0.3 * RABBIT.scale],
];
