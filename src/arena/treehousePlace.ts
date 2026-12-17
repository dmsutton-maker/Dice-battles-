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
  bluebird's flight, the four little birds' outings and the swing.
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
  /** How many bounds it makes from one end of the bough to the other, and how high each is. */
  bounds: 8,
  hop: 0.075,
  /** How far it rocks nose to tail in a bound (radians), and how much it stretches out and gathers up. */
  rock: 0.13,
  stretch: 0.09,
  /** How far back of upright its back is while it sits (radians). */
  sit: 0.12,
  /** How far down behind it the tail streams at a run (radians), how much it waves, and how long it takes to follow the body (seconds). */
  tailDown: 0.72,
  tailWave: 0.16,
  tailLag: 0.32,
  /** How high the little hop is as it turns round. */
  turnHop: 0.035,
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

/**
 * How much it is running, 0 (sitting) to 1 (flat out): it gathers as it
 * sets off and settles as it pulls up, with its speed, so nothing about
 * the way it moves switches on or off (David, 15 Dec 2026: "make the
 * squirrel's animation more fluid").
 */
export function squirrelGo(t: number): number {
  const p = ((t % SQUIRREL.period) + SQUIRREL.period) % SQUIRREL.period;
  let k = 0;
  if (p >= SQUIRREL.leave && p < SQUIRREL.arrive) k = (p - SQUIRREL.leave) / (SQUIRREL.arrive - SQUIRREL.leave);
  else if (p >= SQUIRREL.back && p < SQUIRREL.home) k = (p - SQUIRREL.back) / (SQUIRREL.home - SQUIRREL.back);
  // Its speed along the bough is 6k(1-k) of the run's mean: flat out from a fifth of the way to four fifths.
  return ease(k * (1 - k) * 6.5);
}

/**
 * Where it is in its stride, in radians: one bound is pi. It is counted
 * off the DISTANCE it has run and not off the clock, so its feet keep
 * pace with the bough: slow bounds as it sets off, quick ones in the
 * middle, and none at all while it sits.
 */
export function squirrelStride(t: number): number {
  return squirrelAlong(t) * SQUIRREL.bounds * Math.PI;
}

/** How far off the bough it is: the arc of each bound, and a small hop as it turns round. Never a jump. */
export function squirrelLift(t: number): number {
  const s = Math.sin(squirrelStride(t));
  const p = ((t % SQUIRREL.period) + SQUIRREL.period) % SQUIRREL.period;
  let turning = 0;
  if (p >= SQUIRREL.leave - SQUIRREL.turn && p < SQUIRREL.leave) turning = (p - (SQUIRREL.leave - SQUIRREL.turn)) / SQUIRREL.turn;
  else if (p >= SQUIRREL.back - SQUIRREL.turn && p < SQUIRREL.back) turning = (p - (SQUIRREL.back - SQUIRREL.turn)) / SQUIRREL.turn;
  const hop = Math.sin(turning * Math.PI);
  return SQUIRREL.hop * s * s * squirrelGo(t) + SQUIRREL.turnHop * hop * hop;
}

/** How its back is tipped (rotation.x, nose toward +z): sat back on its haunches at rest, rocking nose down and up through each bound at a run. */
export function squirrelPitch(t: number): number {
  const go = squirrelGo(t);
  return -SQUIRREL.sit * (1 - go) + SQUIRREL.rock * Math.sin(squirrelStride(t) * 2 - 0.5) * go;
}

/** How much longer than it is at rest it is drawn: stretched out in the air, gathered up as it lands. 1 while it sits. */
export function squirrelReach(t: number): number {
  return 1 + SQUIRREL.stretch * Math.sin(squirrelStride(t) * 2 - Math.PI / 2 + 0.6) * squirrelGo(t);
}

/**
 * How the tail is held (rotation.x about where it leaves the body): up
 * over its back and flicking now and then while it sits, streaming out
 * behind at a run with a wave that runs a little after the body's own
 * rocking. It FOLLOWS the body: it comes down after the squirrel has
 * set off and stands up again after it has stopped.
 */
export function squirrelTailAngle(t: number): number {
  const late = t - SQUIRREL.tailLag;
  const go = squirrelGo(late);
  const flick = 0.12 * Math.sin(t * 2.3) * Math.max(0, Math.sin(t * 0.7));
  return flick * (1 - go) + (-SQUIRREL.tailDown + SQUIRREL.tailWave * Math.sin(squirrelStride(late) * 2 - 0.5)) * go;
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

/* ── the little birds ─────────────────────────────────────────────── */

/**
 * A bird house's box, so the board that builds it and the bird that
 * lands on its perch agree: how wide and tall the box is, how far its
 * roof rises, how far the perch peg sticks out under the door and how
 * far up the box it is.
 */
export const HOUSE = { width: 0.36, height: 0.3, rise: 0.17, peg: 0.11, pegUp: 0.28 } as const;

/**
 * Where a mother bird sits on the rim of the nest the theme places at
 * (x, z): the board used to build her there (`o` 1). `o` -1 is the
 * other side of the rim, and a little past it is a twig a caller sits on.
 */
function nestRim(x: number, z: number, scale: number, o = 1): readonly [number, number, number] {
  const seed = x * 13 + z * 7;
  return [x + Math.sin(seed) * 0.2 * scale * o, 0.6 * scale, z + Math.cos(seed) * 0.2 * scale * o];
}
/** Which way she faces there: out over the rim. */
const nestTurn = (x: number, z: number) => x * 13 + z * 7 + Math.PI;

/** How far the bird house at (x, z) is turned on its post (treehouseBoard.tsx turns it by the same sum). */
export const houseTurn = (x: number, z: number) => (jit(x * 13 + z * 7, 1) - 0.5) * 0.5;
/** The middle of the perch peg of the bird house at (x, z). */
function housePeg(x: number, z: number): readonly [number, number, number] {
  const a = houseTurn(x, z);
  const out = HOUSE.width / 2 + HOUSE.peg * 0.62;
  return [x + Math.sin(a) * out, BIRD.perch - HOUSE.rise - HOUSE.height + HOUSE.height * HOUSE.pegUp + 0.012, z + Math.cos(a) * out];
}

/** The retreat's posts (stations.ts) and how the bird table is carried in from each (treehouseBoard.tsx). */
export const TABLE = { postX: 3.3, postZ: 5.35, inward: 0.34, fore: 0.22, top: 1.39 } as const;
/**
 * The coil of rope lying on each near corner post of the railing
 * (treehouseBoard.tsx, railingParts): where a bird stands on it, on the
 * turns of rope that lie outside the railing. The coil is the highest
 * thing at the near end and hides half the bird table beside it from
 * this camera, so it is where the two near birds are seen best.
 */
export const COIL = { x: 2.82, y: 1.4 + 0.27 + 0.076, z: 5.12 } as const;

/**
 * The four little brown birds (David, 15 Dec 2026: "make the bird in
 * the bottom right fly around sometimes, and also the bird in the
 * bottom left, and just every bird on the map"). The board used to
 * build each of them into the thing it sat on; now each sits there,
 * looks about and hops, and twice in every `period` flies off to
 * another perch and, later, home again:
 *
 *   0  the robin of the bird table on the left post (bottom left): it
 *      sits on the coil of rope beside the table, and flies up the
 *      strip to the rim of the acorn basket and back;
 *   1  the mother on the nest by the right-hand wall (bottom right), to
 *      the coil of rope on the right-hand corner post and back;
 *   2  the mother on the nest beyond the cubby, to the perch of the red
 *      bird house and back;
 *   3  the mother on the nest in the far left corner, to call at the
 *      other nest and back.
 *
 * Every flight keeps outside the railing: the strips are narrow and the
 * deck is where the dice are. Each bird has its own sixth of the period
 * to leave in and another to come home in, and the moment within it is
 * drawn from the number of the period, so no two are ever in the air
 * together and no two rounds of the clock are alike.
 */
export const SMALL_BIRDS = {
  count: 4,
  /** One whole round of all four, and how many slots it is cut into: a bird leaves in its own and comes home four later. */
  period: 48,
  slots: 8,
  /** How long into its slot a bird waits at the least, and how much longer it may dawdle. */
  wait: 0.5,
  dawdle: 2.3,
  /** How much bigger than it was modelled a bird is drawn, and how far its wings reach tip to tip in flight. */
  scale: 1.3,
  wingspan: 0.52,
  /** Wingbeats: how fast (radians a second) and how far up and down (radians). */
  beat: 15,
  flap: 0.6,
  /** How much of a flight is the take-off (wings opening, turning onto its way) and the landing (flaring, folding). */
  takeOff: 0.16,
  landing: 0.18,
} as const;

/** One bird: where it lives and which way it faces there, where it flies to, how high the flight arcs, how far it bows sideways, how long it takes. */
export const SMALL_BIRD: readonly {
  home: readonly [number, number, number];
  homeTurn: number;
  away: readonly [number, number, number];
  awayTurn: number;
  arc: number;
  bow: number;
  /** True when it bows to one side going and the other coming home (a loop); false when it bows the same way both times, in toward the board, because the strip it flies along is too narrow for a loop. */
  loop: boolean;
  seconds: number;
}[] = [
  {
    home: [-COIL.x, COIL.y, COIL.z],
    homeTurn: 0.7,
    away: [-3.36 + 0.25, 0.5, 3.5 + 0.06],
    awayTurn: 0.9,
    arc: 0.22,
    bow: 0.08,
    loop: false,
    seconds: 2.0,
  },
  {
    home: nestRim(3.32, 3.4, 0.9),
    homeTurn: nestTurn(3.32, 3.4),
    away: [COIL.x, COIL.y, COIL.z],
    awayTurn: -0.6,
    arc: 0.06,
    bow: 0.08,
    loop: false,
    seconds: 2.4,
  },
  {
    home: nestRim(-1.3, -8.95, 1),
    homeTurn: nestTurn(-1.3, -8.95),
    away: housePeg(1.4, -8.95),
    awayTurn: houseTurn(1.4, -8.95) + Math.PI,
    arc: 0.1,
    bow: 0.14,
    loop: true,
    seconds: 2.7,
  },
  {
    // On the side of her nest nearer the board: the far side is 96% of the way to the edge of an iPhone 15.
    home: nestRim(-3.95, -9.15, 1, -1),
    homeTurn: nestTurn(-3.95, -9.15) + Math.PI,
    away: nestRim(-1.3, -8.95, 1, -1.15),
    awayTurn: nestTurn(-1.3, -8.95) + Math.PI,
    arc: 0.12,
    bow: 0.12,
    loop: true,
    seconds: 2.8,
  },
];

const period = (t: number) => ((t % SMALL_BIRDS.period) + SMALL_BIRDS.period) % SMALL_BIRDS.period;

/** When in the period bird `k` leaves home and when it sets off back, this time round. */
export function smallBirdLeaves(k: number, t: number): number {
  const round = Math.floor(t / SMALL_BIRDS.period);
  return (k * SMALL_BIRDS.period) / SMALL_BIRDS.slots + SMALL_BIRDS.wait + jit(round * 8 + k, 31) * SMALL_BIRDS.dawdle;
}
export function smallBirdReturns(k: number, t: number): number {
  const round = Math.floor(t / SMALL_BIRDS.period);
  return ((k + 4) * SMALL_BIRDS.period) / SMALL_BIRDS.slots + SMALL_BIRDS.wait + jit(round * 8 + k, 32) * SMALL_BIRDS.dawdle;
}

/**
 * How far bird `k` is from home toward its other perch, 0..1, and
 * whether it is flying: positive on the way out, negative on the way
 * home, 0 while it sits. Written into LEG, which nothing else keeps.
 */
const LEG = { along: 0, way: 0, flown: 0, calm: 0 };
function leg(k: number, t: number): void {
  const p = period(t);
  const out = smallBirdLeaves(k, t);
  const back = smallBirdReturns(k, t);
  const secs = SMALL_BIRD[k].seconds;
  LEG.way = 0;
  LEG.flown = 0;
  // How settled it is, 0..1: it does not hop in the half second after it lands or before it goes.
  const since = p < out ? 1 : p < back ? p - (out + secs) : p - (back + secs);
  const until = p < out ? out - p : p < back ? back - p : 1;
  LEG.calm = ease(Math.min(since, until) / 0.5);
  if (p < out) LEG.along = 0;
  else if (p < out + secs) {
    LEG.flown = (p - out) / secs;
    LEG.along = ease(LEG.flown);
    LEG.way = 1;
  } else if (p < back) LEG.along = 1;
  else if (p < back + secs) {
    LEG.flown = (p - back) / secs;
    LEG.along = 1 - ease(LEG.flown);
    LEG.way = -1;
  } else LEG.along = 0;
}

/** True while bird `k` is in the air. */
export function smallBirdFlies(k: number, t: number): boolean {
  leg(k, t);
  return LEG.way !== 0;
}

/**
 * How far open bird `k`'s wings are, 0 (folded, sitting) to 1: they
 * open as it springs off and fold as it settles.
 */
export function smallBirdWings(k: number, t: number): number {
  leg(k, t);
  if (LEG.way === 0) return 0;
  return ease(LEG.flown / SMALL_BIRDS.takeOff) * ease((1 - LEG.flown) / SMALL_BIRDS.landing);
}

/** Where bird `k` is when it is `u` of the way from home to its other perch, flying `way` (1 out, -1 home): out and home bow to opposite sides, so the two make a loop. */
export function smallBirdPoint(k: number, u: number, way: number, out: THREE.Vector3): THREE.Vector3 {
  const b = SMALL_BIRD[k];
  const lift = Math.sin(u * Math.PI);
  const dx = b.away[0] - b.home[0];
  const dz = b.away[2] - b.home[2];
  const d = Math.hypot(dx, dz);
  // Sideways is toward the player for the birds beyond the cubby (where higher up the screen is the title), and across the strip for the two beside the walls.
  const side = (b.bow * (b.loop ? way : 1) * lift) / d;
  return out.set(
    b.home[0] + dx * u - dz * side,
    b.home[1] + (b.away[1] - b.home[1]) * u + b.arc * lift,
    b.home[2] + dz * u + dx * side,
  );
}

const turnTo = (from: number, to: number, k: number) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
};

/**
 * Puts bird `k` where it is at `t` and returns which way it faces
 * (rotation.y, beak toward +z). Sitting, it looks about, and gives a
 * hop now and then; flying, it faces along its flight, turning onto it
 * as it takes off and round to where it will sit as it lands.
 */
export function smallBirdAt(k: number, t: number, out: THREE.Vector3): number {
  const b = SMALL_BIRD[k];
  leg(k, t);
  const { along, way, flown, calm } = LEG;
  const look = 0.55 * Math.sin(t * 0.9 + k * 1.7) * Math.sin(t * 0.23 + k);
  if (way === 0) {
    const at = along < 0.5 ? b.home : b.away;
    const hop = Math.max(0, Math.sin(t * 5.1 + k * 2)) * Math.max(0, Math.sin(t * 0.8 + k * 1.3) - 0.55) * 0.09 * calm;
    out.set(at[0], at[1] + hop, at[2]);
    return (along < 0.5 ? b.homeTurn : b.awayTurn) + look;
  }
  smallBirdPoint(k, along - 0.01 * way, way, A);
  smallBirdPoint(k, along + 0.01 * way, way, B);
  const flight = Math.atan2(B.x - A.x, B.z - A.z);
  smallBirdPoint(k, along, way, out);
  const from = (way > 0 ? b.homeTurn : b.awayTurn) + look;
  const to = (way > 0 ? b.awayTurn : b.homeTurn) + look;
  if (flown < SMALL_BIRDS.takeOff) return turnTo(from, flight, ease(flown / SMALL_BIRDS.takeOff));
  if (flown > 1 - SMALL_BIRDS.landing) return turnTo(flight, to, ease((flown - (1 - SMALL_BIRDS.landing)) / SMALL_BIRDS.landing));
  return flight;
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
