import * as THREE from 'three';

/*
  Where things are at the Treehouse (a coin-shop battlefield, built 14
  Dec 2026), written down once so the board's own pieces
  (treehouseBoard.tsx), its life (treehouseLife.tsx) and its tests
  (tests/treehouse.test.ts) cannot disagree about it.

  The camera looks almost straight down, so the strips beside the walls
  are narrow: an iPhone 15 shows the ground to x 3.98 at the middle of
  the board and only 3.66 at the near end, and anything lifted off the
  ground is cut off sooner still. Everything that moves is kept well
  inside that, and nothing that moves is ever over the tray.

  Scenery is told nothing about the game, so everything here is a
  function of the clock: the squirrel's run, the bucket's haul, the
  bluebird's flight and the swing.
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

const ease = (s: number) => {
  const k = s < 0 ? 0 : s > 1 ? 1 : s;
  return k * k * (3 - 2 * k);
};

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/* ── the squirrel ─────────────────────────────────────────────────── */

/**
 * The squirrel's bough: a thick limb of the oak lying along the right
 * of the deck, its top `y` above the tray's zero. The squirrel sits at
 * the near end, runs to the far end where its basket of acorns is,
 * sits there, and runs back.
 */
export const SQUIRREL = {
  // Set in and low, and its near end kept back from the player's end of the strip, where a phone shows least:
  // the review of 14 Dec 2026 found it at 93% of the way to an iPhone 15's edge.
  x: 3.24,
  zNear: -0.2,
  zFar: -3.85,
  y: 0.3,
  /** Nose to the end of its tail, and across, before nothing is scaled: what the tests measure. */
  length: 1.04,
  width: 0.36,
  height: 0.76,
  /** How much bigger than it was modelled it is drawn. */
  scale: 1.2,
  /** One whole there-and-back, in seconds. */
  period: 26,
  /** Sitting at the near end until this, */
  leave: 2.5,
  /** arriving at the far end at this, */
  arrive: 9.5,
  /** setting off back at this, */
  back: 14.5,
  /** and home at this. */
  home: 21.5,
  /** How long it takes to turn round before it sets off. */
  turn: 0.9,
} as const;

/** How far along its bough the squirrel is: 0 at the near end, 1 at the far end. */
export function squirrelAlong(t: number): number {
  const p = ((t % SQUIRREL.period) + SQUIRREL.period) % SQUIRREL.period;
  if (p < SQUIRREL.leave) return 0;
  if (p < SQUIRREL.arrive) return ease((p - SQUIRREL.leave) / (SQUIRREL.arrive - SQUIRREL.leave));
  if (p < SQUIRREL.back) return 1;
  if (p < SQUIRREL.home) return 1 - ease((p - SQUIRREL.back) / (SQUIRREL.home - SQUIRREL.back));
  return 0;
}

/** Where it is along the bough, in the world's z. */
export function squirrelZ(t: number): number {
  return SQUIRREL.zNear + (SQUIRREL.zFar - SQUIRREL.zNear) * squirrelAlong(t);
}

/**
 * Which way it faces (rotation.y for a thing built nose toward +z). It
 * runs nose first, and turns round on the spot at the end of each sit,
 * just before it sets off.
 */
export function squirrelHeading(t: number): number {
  const p = ((t % SQUIRREL.period) + SQUIRREL.period) % SQUIRREL.period;
  // It arrived at the near end heading +z (0) and leaves heading -z (pi).
  if (p < SQUIRREL.leave) return Math.PI * ease((p - (SQUIRREL.leave - SQUIRREL.turn)) / SQUIRREL.turn);
  if (p < SQUIRREL.back - SQUIRREL.turn) return Math.PI;
  if (p < SQUIRREL.back) return Math.PI * (1 + ease((p - (SQUIRREL.back - SQUIRREL.turn)) / SQUIRREL.turn));
  return 0;
}

/** True while it is running. */
export function squirrelRuns(t: number): boolean {
  const p = ((t % SQUIRREL.period) + SQUIRREL.period) % SQUIRREL.period;
  return (p >= SQUIRREL.leave && p < SQUIRREL.arrive) || (p >= SQUIRREL.back && p < SQUIRREL.home);
}

/* ── the bucket ───────────────────────────────────────────────────── */

/**
 * The bucket on its haul line: a beam stands out from the top of the
 * left railing with a pulley at its end, and from the pulley a line
 * slopes down along the side of the deck to a stake on a bough. The
 * bucket rides the line on a little wheel, hauled up to the pulley and
 * let down again.
 *
 * It was first hauled straight up and down, and from a camera that
 * looks almost straight down that hardly moved on the screen (the
 * review of 14 Dec 2026). Sloped, it travels a length of the strip that
 * anybody can see.
 */
export const BUCKET = {
  x: -3.24,
  /** Where along the wall it is at the bottom of its travel and at the top. */
  zLow: -1.55,
  zHigh: -3.0,
  /** The height of the bucket's foot at the bottom of its travel and at the top. */
  low: 0.08,
  high: 0.55,
  /** How far above the bucket's foot the line is: the bucket, its handle and the hanger from its wheel. */
  hang: 1.05,
  /** Where the pulley is along the wall, and the stake the line comes down to. */
  zPulley: -3.25,
  zStake: -0.95,
  radius: 0.33,
  height: 0.44,
  period: 20,
} as const;

/** How far up the bucket is, 0 at the bottom and 1 at the top: up, a wait, down, a wait. */
export function bucketUp(t: number): number {
  const p = ((t % BUCKET.period) + BUCKET.period) % BUCKET.period;
  if (p < 2) return 0;
  if (p < 8) return ease((p - 2) / 6);
  if (p < 12) return 1;
  if (p < 18) return 1 - ease((p - 12) / 6);
  return 0;
}

/** The height of the bucket's foot. */
export function bucketY(t: number): number {
  return BUCKET.low + (BUCKET.high - BUCKET.low) * bucketUp(t);
}

/** Where along the wall the bucket is. */
export function bucketZ(t: number): number {
  return BUCKET.zLow + (BUCKET.zHigh - BUCKET.zLow) * bucketUp(t);
}

/** How high the haul line is at a place along the wall: straight, and `hang` above the bucket's foot wherever the bucket is. */
export function lineY(z: number): number {
  return BUCKET.low + BUCKET.hang + ((BUCKET.high - BUCKET.low) * (z - BUCKET.zLow)) / (BUCKET.zHigh - BUCKET.zLow);
}

/* ── the bluebird ─────────────────────────────────────────────────── */

/**
 * The bluebird: it sits on the roof of one bird house beyond the cubby,
 * flies across to the other in a shallow arc over the cubby's roof, sits there, and flies
 * back. Its two perches are the two bird houses the theme places
 * (themeData.ts, the props at z BIRD.z); a test keeps them together.
 */
export const BIRD = {
  xLeft: -3.1,
  xRight: 3.1,
  z: -7.9,
  /** The ridge of a bird house's roof. */
  perch: 1.2,
  /** How much higher it is in the middle of a flight: a shallow arc, because higher here is nearer the title. */
  arc: 0.25,
  /** How far away from the cubby the flight bows. */
  bow: 0,
  wingspan: 1.0,
  length: 0.6,
  /** How much bigger than it was modelled it is drawn. */
  scale: 1.3,
  period: 28,
  /** Sitting on the left until this, across by this, sitting until this, back by this. */
  leave: 3,
  arrive: 10,
  back: 17,
  home: 24,
} as const;

/** How far across it is: 0 on the left perch, 1 on the right. */
export function birdAcross(t: number): number {
  const p = ((t % BIRD.period) + BIRD.period) % BIRD.period;
  if (p < BIRD.leave) return 0;
  if (p < BIRD.arrive) return ease((p - BIRD.leave) / (BIRD.arrive - BIRD.leave));
  if (p < BIRD.back) return 1;
  if (p < BIRD.home) return 1 - ease((p - BIRD.back) / (BIRD.home - BIRD.back));
  return 0;
}

/** True while it is in the air. */
export function birdFlies(t: number): boolean {
  const p = ((t % BIRD.period) + BIRD.period) % BIRD.period;
  return (p >= BIRD.leave && p < BIRD.arrive) || (p >= BIRD.back && p < BIRD.home);
}

/** Where the bird is at a point `u` of the way across (0..1). */
export function birdPoint(u: number, out: THREE.Vector3): THREE.Vector3 {
  const lift = Math.sin(u * Math.PI);
  return out.set(BIRD.xLeft + (BIRD.xRight - BIRD.xLeft) * u, BIRD.perch + BIRD.arc * lift, BIRD.z + BIRD.bow * lift);
}

const A = new THREE.Vector3();
const B = new THREE.Vector3();

/**
 * Puts the bird where it is at `t` and returns which way it faces
 * (rotation.y, nose toward +z): along its flight while it flies, and
 * toward the board while it sits.
 */
export function birdAt(t: number, out: THREE.Vector3): number {
  const u = birdAcross(t);
  birdPoint(u, out);
  if (!birdFlies(t)) return 0;
  const p = ((t % BIRD.period) + BIRD.period) % BIRD.period;
  const going = p < BIRD.arrive ? 1 : -1;
  birdPoint(u - 0.01 * going, A);
  birdPoint(u + 0.01 * going, B);
  return Math.atan2(B.x - A.x, B.z - A.z);
}

/* ── the swing ────────────────────────────────────────────────────── */

/** The tire swing: how far it has swung (radians, about the bough it hangs from) and how far it has turned. */
/** `tube` is how thick the tire is; `reach` is its outermost edge from its middle, tread and all. */
export const SWING = { swing: 0.17, drop: 1.25, radius: 0.33, tube: 0.1, reach: 0.44 } as const;
export function swingAngle(t: number): number {
  return SWING.swing * Math.sin(t * 1.15);
}
export function swingTwist(t: number): number {
  return 0.5 * Math.sin(t * 0.37 + 1);
}

/* ── for the tests ────────────────────────────────────────────────── */

/**
 * Where the life is, as [x, y, z] points with half its width, for
 * projecting through the game's camera. The squirrel is measured where
 * it is widest (its haunches, half its height up) and at its ears; the
 * bucket at its rim at both ends of its travel, and its pulley.
 */
export const LANE_POINTS: readonly (readonly [number, number, number, number])[] = [
  [SQUIRREL.x, SQUIRREL.y + SQUIRREL.height / 2, SQUIRREL.zNear + SQUIRREL.length / 2, SQUIRREL.width / 2],
  [SQUIRREL.x, SQUIRREL.y + SQUIRREL.height / 2, SQUIRREL.zFar - SQUIRREL.length / 2, SQUIRREL.width / 2],
  [SQUIRREL.x, SQUIRREL.y + SQUIRREL.height, SQUIRREL.zNear + SQUIRREL.length / 2, SQUIRREL.width / 3],
  [BUCKET.x, BUCKET.low + BUCKET.height, BUCKET.zLow, BUCKET.radius],
  [BUCKET.x, BUCKET.high + BUCKET.height, BUCKET.zHigh, BUCKET.radius],
  [BUCKET.x, lineY(BUCKET.zPulley) + 0.2, BUCKET.zPulley, 0.1],
  [BIRD.xLeft, BIRD.perch, BIRD.z, BIRD.wingspan / 2],
  [BIRD.xRight, BIRD.perch, BIRD.z, BIRD.wingspan / 2],
  [0, BIRD.perch + BIRD.arc, BIRD.z + BIRD.bow, BIRD.wingspan / 2],
];
