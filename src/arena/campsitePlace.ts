import * as THREE from 'three';

/*
  Where things are at the Campsite (a coin-shop battlefield, built 14 Dec
  2026), written down once so the board's own pieces (campsiteBoard.tsx),
  its life (campsiteLife.tsx) and its tests (tests/campsite.test.ts)
  cannot disagree about it.

  The camera looks almost straight down, so what a player sees outside
  the fence is two narrow strips of forest floor, the ground either
  side of the camper van, and a band beyond it. The lake is in that
  band: it comes in behind the van and round into a bay on the right.
  The left of the van is dry land, where the owl's stump is.

  Nothing here walks a lap of the board, so the strips keep their
  things: what moves keeps to a small place of its own (the raccoon up
  and down under the picnic table, the canoe out on the water), and
  every one of them is on a timer, because scenery is told nothing
  about the game. The owl is the one thing that goes over the board:
  now and then it flies from one perch to another, high and fast
  (David, 15 Dec 2026).
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/* ── the lake ─────────────────────────────────────────────────────── */

/**
 * The water's edge: at this x, everything beyond this z (further from
 * the player) is lake. Behind the van it lies straight across; on the
 * right it comes toward the player into a bay beside the van, and on
 * the left it falls away behind a point of dry land. The same sum is
 * written in the lake's shader (campsiteBoard.tsx), and a test holds
 * the two together.
 */
export function shoreZ(x: number): number {
  return -7.0 + 1.1 * smooth(1.5, 3.3, x) - 2.6 * (1 - smooth(-3.3, -1.7, x)) + 0.1 * Math.sin(x * 2.1 + 0.4) + 0.06 * Math.sin(x * 5.3 + 1.0);
}

/** How wide the band of sand along the water's edge is. */
export const SAND = 0.55;

/* ── the canoe on the lake ────────────────────────────────────────── */

/** The canoe's round: out along the near lane toward the bay, round, and back along the far one behind the van. */
export const PADDLE = {
  /** The two ends of the round, where it turns. */
  xLeft: -1.2,
  xRight: 3.25,
  /** The middle line, and how far each lane is from it. */
  z: -7.95,
  r: 0.3,
  /** One round, in seconds. */
  seconds: 64,
} as const;

/** The canoe, before it is scaled: how long, how wide, how tall with the paddler in it. */
export const CANOE = { length: 0.98, width: 0.3, height: 0.42 } as const;

const PADDLE_STRAIGHT = PADDLE.xRight - PADDLE.xLeft;
export const PADDLE_LENGTH = 2 * PADDLE_STRAIGHT + 2 * Math.PI * PADDLE.r;

/**
 * Where the canoe is at `u` of its round (0..1), and the heading: the
 * yaw a thing whose bow is its own +z needs to point along the way it
 * is going.
 */
export function canoeAt(u: number, out: THREE.Vector3): number {
  const { xLeft, xRight, z, r } = PADDLE;
  const half = Math.PI * r;
  let d = (((u % 1) + 1) % 1) * PADDLE_LENGTH;
  // The near lane, toward +x.
  if (d < PADDLE_STRAIGHT) { out.set(xLeft + d, 0, z + r); return Math.PI / 2; }
  d -= PADDLE_STRAIGHT;
  if (d < half) { const a = d / r; out.set(xRight + Math.sin(a) * r, 0, z + Math.cos(a) * r); return Math.PI / 2 + a; }
  d -= half;
  // The far lane, toward -x.
  if (d < PADDLE_STRAIGHT) { out.set(xRight - d, 0, z - r); return -Math.PI / 2; }
  d -= PADDLE_STRAIGHT;
  const a = d / r;
  out.set(xLeft - Math.sin(a) * r, 0, z - Math.cos(a) * r);
  return -Math.PI / 2 + a;
}

/* ── the raccoon under the picnic table ───────────────────────────── */

/**
 * The raccoon's round: a long narrow loop up and down the left strip,
 * most of it under the picnic table. It comes out from under the near
 * end of the table nose first, trots up to the cooler, stops and
 * sniffs at it, turns and goes back under; a while later it comes out
 * of the far end, turns under the pine and goes back in.
 */
export const RACCOON = {
  /** The middle of the loop, and how far each lane is from it. */
  x: -3.3,
  r: 0.15,
  /** The middles of the two turns. */
  zFar: -3.9,
  zNear: -1.5,
  /** One round and one stop at the cooler, in seconds. */
  moving: 24,
  sniffing: 7,
} as const;

/** The raccoon as built: its length from nose to the tip of its tail, and how wide and tall it is. */
export const RACCOON_SIZE = { length: 1.03, width: 0.3, height: 0.32, nose: 0.45 } as const;

const RACCOON_STRAIGHT = RACCOON.zNear - RACCOON.zFar;
export const RACCOON_LENGTH = 2 * RACCOON_STRAIGHT + 2 * Math.PI * RACCOON.r;
/** Where on the round it stops: at the end of the lane that goes toward the player, facing the cooler. */
export const RACCOON_STOP = RACCOON_STRAIGHT / RACCOON_LENGTH;
const RACCOON_CYCLE = RACCOON.moving + RACCOON.sniffing;

/** Where the raccoon is at `u` of its round (0..1), and its heading (nose is its own +z). */
export function raccoonAt(u: number, out: THREE.Vector3): number {
  const { x, r, zFar, zNear } = RACCOON;
  const half = Math.PI * r;
  let d = (((u % 1) + 1) % 1) * RACCOON_LENGTH;
  // The outer lane, toward the player.
  if (d < RACCOON_STRAIGHT) { out.set(x - r, 0, zFar + d); return 0; }
  d -= RACCOON_STRAIGHT;
  if (d < half) { const a = d / r; out.set(x - Math.cos(a) * r, 0, zNear + Math.sin(a) * r); return a; }
  d -= half;
  // The inner lane, away again.
  if (d < RACCOON_STRAIGHT) { out.set(x + r, 0, zNear - d); return Math.PI; }
  d -= RACCOON_STRAIGHT;
  const a = d / r;
  out.set(x + Math.cos(a) * r, 0, zFar - Math.sin(a) * r);
  return Math.PI + a;
}

/** How far round its loop the raccoon is at `t` seconds: it stops at the cooler for a while each round. */
export function raccoonLap(t: number): number {
  const s = ((t % RACCOON_CYCLE) + RACCOON_CYCLE) % RACCOON_CYCLE;
  const reach = RACCOON_STOP * RACCOON.moving;
  if (s < reach) return s / RACCOON.moving;
  if (s < reach + RACCOON.sniffing) return RACCOON_STOP;
  return (s - RACCOON.sniffing) / RACCOON.moving;
}

/** How much it is sniffing at `t` seconds, 0..1: eased in and out, so it never jumps. */
export function raccoonSniff(t: number): number {
  const s = ((t % RACCOON_CYCLE) + RACCOON_CYCLE) % RACCOON_CYCLE;
  const from = RACCOON_STOP * RACCOON.moving;
  return smooth(from, from + 0.8, s) * (1 - smooth(from + RACCOON.sniffing - 0.8, from + RACCOON.sniffing, s));
}

/* ── the raccoon's raid on the picnic table ───────────────────────── */

/** The picnic table (themeData puts it here; a test holds the two together): its middle, how long and wide its top is, how high the top is, and where the bench on the outer side is. */
export const TABLE = { x: -3.3, z: -2.55, length: 1.3, width: 0.56, top: GROUND + 0.5175, benchX: -3.7, benchTop: GROUND + 0.3175 } as const;

/** Supper on the table: hot dogs in buns, side by side on a board in the middle of it. How many, how long and wide one is, and how far apart they lie. */
export const FOOD = { count: 3, length: 0.27, width: 0.11, gap: 0.128, z: TABLE.z + 0.27, y: TABLE.top + 0.022 } as const;
/** Which hot dog goes on the first raid, the second and the third: the middle one, then the outer one, then the one by the fence. */
const FOOD_ORDER: readonly number[] = [1, 0, 2];
/** Where hot dog `i` lies on its board, across the table. */
export const foodX = (i: number): number => TABLE.x + (i - 1) * FOOD.gap;

/**
 * The raid. Most of the time the raccoon trots its round; after every
 * `rounds` of them it does this instead, starting from where a round
 * starts (the far end of the table, facing it): it steps up to the end
 * of the table, looks, crouches and jumps onto it, stretches out and
 * takes a hot dog off the board in its mouth, turns, jumps down over
 * the bench and scurries off the side of the screen with it. It is
 * gone for `away` seconds, then trots back in with nothing and takes
 * up its round again.
 */
export const RAID = {
  /** How many ordinary rounds it trots between raids. */
  rounds: 2,
  /** Where it stands to jump, and where it lands on the table. */
  fromZ: -3.72,
  onZ: -2.92,
  /** How far it stretches forward to reach the board, and how far it sidles away from the fence to turn round. */
  reach: 0.07,
  turnX: -3.46,
  /** Where it lands on the ground beyond the bench, and where it is off the screen altogether. */
  downX: -4.22,
  goneX: -6.6,
  /** The line it comes back in along, and the quarter turn that puts it back on its round. */
  backZ: RACCOON.zFar - RACCOON.r,
  /** The seconds of each part, in order. */
  step: 1.3,
  look: 0.6,
  crouch: 0.45,
  jump: 0.7,
  land: 0.3,
  stretch: 0.55,
  lift: 0.6,
  turn: 0.65,
  crouch2: 0.35,
  jump2: 0.6,
  scurry: 1.1,
  away: 20,
  back: 4.6,
  /** How far into its time away the table is laid again, when it has just taken the last one. */
  restock: 12,
  /** How high it jumps over the straight line from where it leaves to where it lands. */
  arc: 0.38,
} as const;

/** When each part of the raid ends, in seconds from its start. */
const R_STEP = RAID.step;
const R_LOOK = R_STEP + RAID.look;
const R_CROUCH = R_LOOK + RAID.crouch;
const R_JUMP = R_CROUCH + RAID.jump;
const R_LAND = R_JUMP + RAID.land;
/** The moment its mouth closes on the hot dog: from here that one is off the board. */
export const RAID_GRAB = R_LAND + RAID.stretch;
const R_LIFT = RAID_GRAB + RAID.lift;
const R_TURN = R_LIFT + RAID.turn;
const R_CROUCH2 = R_TURN + RAID.crouch2;
const R_JUMP2 = R_CROUCH2 + RAID.jump2;
/** When it is off the screen, and when it starts back. */
export const RAID_GONE = R_JUMP2 + RAID.scurry;
export const RAID_BACK = RAID_GONE + RAID.away;
/** How long a whole raid takes, and how long it is from one raid to the next. */
export const RAID_SECONDS = RAID_BACK + RAID.back;
export const RACCOON_ROUNDS_SECONDS = RAID.rounds * RACCOON_CYCLE;
export const RACCOON_PERIOD = RACCOON_ROUNDS_SECONDS + RAID_SECONDS;

/**
 * Everything about the raccoon at one moment, written by `raccoonPose`
 * into this one record (nothing is made per frame): where it is, which
 * way it points, how far its nose is tipped down, how much it is
 * crouched (0..1) or stretched out in a jump (0..1), how much it is
 * sniffing, how far its tail is curled round, whether it is off the
 * screen, and which hot dog is in its mouth (-1 for none).
 */
export const RACCOON_POSE = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, crouch: 0, leap: 0, sniff: 0, curl: 0, trot: 0, away: false, carrying: -1, raiding: false };

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const hill = (k: number) => 4 * k * (1 - k);

/** Which raid is under way or was last finished at `t` seconds (0, 1, 2, …), or -1 before the first. */
export function raidNumber(t: number): number {
  const n = Math.floor(t / RACCOON_PERIOD);
  return t - n * RACCOON_PERIOD >= RACCOON_ROUNDS_SECONDS ? n : n - 1;
}

/** How far into a raid `t` seconds is, or -1 while the raccoon is on its ordinary round. */
export function raidTime(t: number): number {
  const s = ((t % RACCOON_PERIOD) + RACCOON_PERIOD) % RACCOON_PERIOD;
  return s >= RACCOON_ROUNDS_SECONDS ? s - RACCOON_ROUNDS_SECONDS : -1;
}

/** Which hot dog raid `n` takes. */
export function raidFood(n: number): number {
  return FOOD_ORDER[((n % FOOD.count) + FOOD.count) % FOOD.count];
}

/**
 * Whether hot dog `i` is lying on the board at `t` seconds. One goes
 * on each raid, at the moment the raccoon's mouth closes on it, and it
 * stays gone. When the last one has gone the table is laid again, all
 * three at once, while the raccoon is away off the screen.
 */
export function foodOnTable(i: number, t: number): boolean {
  if (t < 0) return true;
  const n = Math.floor(t / RACCOON_PERIOD);
  const q = raidTime(t);
  // How many have gone since the table was last laid, counting this raid's once it has been taken.
  const inBlock = ((n % FOOD.count) + FOOD.count) % FOOD.count;
  if (inBlock === FOOD.count - 1 && q >= RAID_GONE + RAID.restock) return true;
  const taken = inBlock + (q >= RAID_GRAB ? 1 : 0);
  for (let k = 0; k < taken; k++) if (FOOD_ORDER[k] === i) return false;
  return true;
}

/** Where the raccoon is and what it is doing at `t` seconds: writes RACCOON_POSE and returns it. */
export function raccoonPose(t: number): typeof RACCOON_POSE {
  const o = RACCOON_POSE;
  o.pitch = 0; o.crouch = 0; o.leap = 0; o.sniff = 0; o.curl = 0; o.trot = 1; o.away = false; o.carrying = -1; o.raiding = false;
  const q = raidTime(t);
  if (q < 0) {
    // Its ordinary round.
    o.heading = raccoonAt(raccoonLap(t), SCRATCH);
    o.sniff = raccoonSniff(t);
    o.trot = 1 - o.sniff;
    o.x = SCRATCH.x; o.y = GROUND; o.z = SCRATCH.z;
    return o;
  }
  o.raiding = true;
  const food = raidFood(raidNumber(t));
  const aim = Math.atan2(foodX(food) - TABLE.x, FOOD.z - FOOD.length / 2 - (RAID.onZ + RAID.reach));
  const x0 = RACCOON.x - RACCOON.r;
  o.x = TABLE.x; o.y = TABLE.top; o.z = RAID.onZ; o.heading = 0;
  if (q < R_STEP) {
    // From the start of its round, a few steps across to the middle of the table's end.
    const k = smooth(0, R_STEP, q);
    o.x = lerp(x0, TABLE.x, k); o.y = GROUND; o.z = lerp(RACCOON.zFar, RAID.fromZ, k);
    o.heading = 0.75 * hill(k);
  } else if (q < R_LOOK) {
    // It looks up at the table.
    o.y = GROUND; o.z = RAID.fromZ; o.trot = 0;
    o.sniff = hill((q - R_STEP) / RAID.look);
    o.pitch = -0.2 * o.sniff;
  } else if (q < R_CROUCH) {
    o.y = GROUND; o.z = RAID.fromZ; o.trot = 0;
    o.crouch = smooth(R_LOOK, R_CROUCH - 0.05, q);
  } else if (q < R_JUMP) {
    // Up onto the end of the table: out long, nose up, then down onto its front paws.
    const k = (q - R_CROUCH) / RAID.jump;
    o.z = lerp(RAID.fromZ, RAID.onZ, k);
    o.y = lerp(GROUND, TABLE.top, k) + RAID.arc * hill(k);
    o.leap = hill(k); o.trot = 0;
    o.pitch = -0.55 * (1 - k) * (1 - k) + 0.3 * k * k * (1 - k) * 4;
    o.crouch = Math.max(0, 1 - k * 5);
  } else if (q < R_LAND) {
    o.trot = 0;
    o.crouch = 0.6 * (1 - (q - R_JUMP) / RAID.land);
  } else if (q < RAID_GRAB) {
    // It turns its nose to the one it wants, stretches out and dips its head to it.
    const k = smooth(R_LAND, RAID_GRAB, q);
    o.trot = 0; o.z = RAID.onZ + RAID.reach * k; o.heading = aim * k; o.pitch = 0.3 * k; o.sniff = 0.5 * hill(k);
  } else if (q < R_LIFT) {
    // Its head comes up with the hot dog across its mouth.
    const k = smooth(RAID_GRAB, R_LIFT, q);
    o.trot = 0; o.z = RAID.onZ + RAID.reach * (1 - k); o.heading = aim * (1 - k); o.pitch = 0.3 - 0.45 * hill(Math.min(1, k * 1.2)) - 0.3 * k;
    o.carrying = food;
  } else if (q < R_TURN) {
    // Round to face the open side, sidling away from the fence so that its tail stays off it.
    const k = smooth(R_LIFT, R_TURN, q);
    o.x = lerp(TABLE.x, RAID.turnX, k); o.heading = -(Math.PI / 2) * k; o.curl = k; o.carrying = food;
  } else if (q < R_CROUCH2) {
    o.x = RAID.turnX; o.heading = -Math.PI / 2; o.trot = 0; o.curl = 1; o.carrying = food;
    o.crouch = smooth(R_TURN, R_CROUCH2 - 0.05, q);
  } else if (q < R_JUMP2) {
    // Down over the bench.
    const k = (q - R_CROUCH2) / RAID.jump2;
    o.x = lerp(RAID.turnX, RAID.downX, k); o.heading = -Math.PI / 2; o.trot = 0; o.carrying = food;
    o.y = lerp(TABLE.top, GROUND, k) + RAID.arc * 0.8 * hill(k);
    o.leap = hill(k); o.curl = 1 - k;
    o.pitch = -0.3 * (1 - k) + 0.5 * k * (1 - k) * 4 * k;
    o.crouch = Math.max(0, 1 - k * 5);
  } else if (q < RAID_GONE) {
    // And away, flat out.
    const k = (q - R_JUMP2) / RAID.scurry;
    o.x = lerp(RAID.downX, RAID.goneX, k); o.y = GROUND; o.heading = -Math.PI / 2; o.trot = 2.2; o.carrying = food;
    o.leap = 0.35 * Math.min(1, k * 5);
  } else if (q < RAID_BACK) {
    o.x = RAID.goneX; o.y = GROUND; o.z = RAID.backZ; o.heading = Math.PI / 2; o.away = true;
  } else {
    // Back in at a trot, with nothing, and round onto the start of its round.
    const r = RACCOON.r;
    const straight = x0 - r - RAID.goneX;
    const d = ((q - RAID_BACK) / RAID.back) * (straight + (Math.PI / 2) * r);
    o.y = GROUND;
    if (d < straight) { o.x = RAID.goneX + d; o.z = RAID.backZ; o.heading = Math.PI / 2; }
    else {
      const a = (d - straight) / r;
      o.x = x0 - r + Math.sin(a) * r; o.z = RACCOON.zFar - Math.cos(a) * r; o.heading = Math.PI / 2 - a;
    }
    o.trot = 1.5;
  }
  return o;
}

const SCRATCH = new THREE.Vector3();

/* ── the owl on its stump ─────────────────────────────────────────── */

/** The owl: where its stump stands, how high the top of the stump is, and how big the owl is drawn. */
export const OWL = { x: -3.4, z: -6.35, perch: 0.66, scale: 1.2, width: 0.58, height: 0.78 } as const;
/** One turn of its act, in seconds. */
export const OWL_SECONDS = 14;
/** How far it turns its head either way, in radians. */
export const OWL_TURN = 1.15;

const OWL_KEYS: readonly (readonly [number, number])[] = [
  [0, 0], [2.6, 0], [3.8, -1], [6.4, -1], [8.4, 1], [11.0, 1], [12.6, 0], [OWL_SECONDS, 0],
];

/** Which way the owl's head is turned at `t` seconds, -1..1: it looks ahead, slowly to one side, to the other, and ahead again. */
export function owlTurn(t: number): number {
  const s = ((t % OWL_SECONDS) + OWL_SECONDS) % OWL_SECONDS;
  for (let i = 0; i + 1 < OWL_KEYS.length; i++) {
    const a = OWL_KEYS[i];
    const b = OWL_KEYS[i + 1];
    if (s <= b[0]) return a[1] + (b[1] - a[1]) * smooth(a[0], b[0], s);
  }
  return 0;
}

/** How far its eyes are shut at `t` seconds, 0..1: a slow blink every few seconds. */
export function owlBlink(t: number): number {
  const s = ((t % 5.5) + 5.5) % 5.5;
  return smooth(4.4, 4.7, s) * (1 - smooth(5.0, 5.3, s));
}

/* ── the owl's flights ────────────────────────────────────────────── */

/**
 * Where the owl perches: its stump, the ridge of the tent on the far
 * left corner, the big cut log on the near right corner, the top of
 * the dome tent on the far right corner and the cut log on the near
 * left corner. [x, how high its feet are, z, which way it sits facing].
 * None is over the tray, and none is in front of the van.
 */
export const OWL_PERCHES: readonly (readonly [number, number, number, number])[] = [
  [OWL.x, OWL.perch, OWL.z, 0],
  [-2.55, 2.0, -4.95, 0.2],
  [2.58, 1.69, 4.97, -0.4],
  [2.55, 1.87, -4.85, -0.2],
  [-2.58, 1.69, 4.97, 0.4],
];
/**
 * A flight goes from a perch on one of these lists to a perch on the
 * other (the far end of the board, and the near end), so it never
 * takes off and lands in the same place, never hops from the stump to
 * the tent beside it, and never flies along in front of the van.
 */
const PERCHES_EVEN: readonly number[] = [0, 1, 3];
const PERCHES_ODD: readonly number[] = [2, 4];

/**
 * The four corners of the sky it flies round, over the fence: far
 * left, far right, near right, near left. As high as this the owl is
 * drawn out over the fence and the ground beyond it, not over the
 * blanket, all the way round; it is over the blanket only when it cuts
 * across.
 */
export const OWL_SKY: readonly (readonly [number, number])[] = [[-2.3, -2.8], [2.3, -2.8], [2.0, 3.4], [-2.0, 3.4]];
/** Which corner of the sky each perch is under. */
const PERCH_SKY: readonly number[] = [0, 0, 2, 1, 3];

/** The owl's flying: how high, how fast, how often, and how long it takes to spread its wings and to fold them. */
export const OWL_FLIGHT = {
  high: 3.0,
  /** Its speed in the middle of a flight, in units a second. */
  speed: 3.3,
  /** How much of a flight is spent gathering speed, and as much again losing it. */
  ease: 0.2,
  /** The first flight starts this many seconds in, and there is one every so many after that. */
  // (Timed so that a flight and one of the raccoon's raids are not on at once: they are both worth watching.)
  first: 24,
  every: 50,
  /** Seconds on the perch turning and spreading its wings before it goes, and folding them after it lands. */
  spread: 0.9,
  fold: 0.7,
  /** How far forward it tips to fly, in radians, and how far it leans into a turn at most. */
  pitch: 1.15,
  bank: 0.6,
  /** Wing beats a second, and half its span with its wings out (before OWL.scale). */
  beats: 2.6,
  halfSpan: 0.88,
  /** How far its wings are out while it is still on the perch (it has a fence post or a tent beside it), and how big it is drawn in the air beside how big it sits: it is further off, up there. */
  perched: 0.45,
  /** How far before a corner of the sky it starts to turn, and as far again after it: a wide, easy curve inside the corner. */
  corner: 2.6,
  size: 0.8,
} as const;

/** Which perch the owl is on after `n` flights. A hash of the flight number, so that it varies and every phone agrees. */
export function owlPerch(n: number): number {
  if (n <= 0) return 0;
  const list = n % 2 === 0 ? PERCHES_EVEN : PERCHES_ODD;
  return list[Math.min(list.length - 1, Math.floor(jit(n, 11) * list.length))];
}

/** The way a flight goes: 0 round the fence, 1 across the board, 2 the straight way (which, from one corner to the opposite one, is across the board too). */
export function owlRoute(n: number): number {
  const h = jit(n, 12);
  return h < 0.42 ? 0 : h < 0.8 ? 1 : 2;
}

/**
 * The way out of each perch and into it: a point up and in toward the
 * board from it, which every flight from or to that perch goes
 * through, so that the owl has room for its wings (a perch is at the
 * edge of what a phone shows).
 */
export const OWL_GATES: readonly (readonly [number, number, number])[] = [
  [-2.75, 2.7, -4.3],
  [-2.4, 2.8, -3.7],
  [1.85, 2.7, 4.25],
  [2.4, 2.8, -3.7],
  [-1.85, 2.7, 4.25],
];
/** How far above its feet the middle of the owl's body is, sitting. */
const OWL_BODY = 0.3;

/** The points of the flight being worked out: [x, y, z] six times over, and how many are in use. Written and read in place, never made anew. */
const PTS = new Float64Array(18);
const LENS = new Float64Array(5);
let ptCount = 0;
let ptTotal = 0;
let ptFlight = -1;

function setPt(i: number, x: number, y: number, z: number) {
  PTS[i * 3] = x; PTS[i * 3 + 1] = y; PTS[i * 3 + 2] = z;
}

/** Lays out flight `n`: from its perch, out through that perch's gate, by one or two corners of the sky, in through the next perch's gate and down. */
function layFlight(n: number) {
  if (ptFlight === n) return;
  ptFlight = n;
  const from = owlPerch(n);
  const to = owlPerch(n + 1);
  const a = OWL_PERCHES[from];
  const b = OWL_PERCHES[to];
  const s = PERCH_SKY[from];
  const e = PERCH_SKY[to];
  const route = owlRoute(n);
  const H = OWL_FLIGHT.high;
  setPt(0, a[0], a[1] + OWL_BODY, a[2]);
  setPt(1, OWL_GATES[from][0], OWL_GATES[from][1], OWL_GATES[from][2]);
  let c = 2;
  const across = (e - s + 4) % 4 === 2;
  if (across && route === 0) {
    // To the opposite corner, round the fence: by the corner between, one side or the other.
    const w = OWL_SKY[(s + (jit(n, 13) < 0.5 ? 1 : 3)) % 4];
    setPt(c++, w[0], H, w[1]);
  } else if (across) {
    // Straight across the board, corner to corner, or bowed a little to one side of the middle.
    if (route === 1) setPt(c++, jit(n, 13) < 0.5 ? -0.8 : 0.8, H, 0.2);
  } else if (route === 0) {
    // Up or down one side, round the long way: by both corners on the other side.
    const turn = (e - s + 4) % 4 === 1 ? 3 : 1;
    const w1 = OWL_SKY[(s + turn) % 4];
    const w2 = OWL_SKY[(s + 2) % 4];
    setPt(c++, w1[0], H, w1[1]);
    setPt(c++, w2[0], H, w2[1]);
  } else if (route === 1) {
    // Up or down one side, bowed right out over the board and back.
    setPt(c++, a[0] < 0 ? 1.0 : -1.0, H, 0);
  }
  setPt(c++, OWL_GATES[to][0], OWL_GATES[to][1], OWL_GATES[to][2]);
  setPt(c++, b[0], b[1] + OWL_BODY, b[2]);
  ptCount = c;
  for (let i = 0; i + 1 < c; i++) {
    LENS[i] = Math.hypot(PTS[i * 3 + 3] - PTS[i * 3], PTS[i * 3 + 4] - PTS[i * 3 + 1], PTS[i * 3 + 5] - PTS[i * 3 + 2]);
  }
  // The way itself: straight from point to point, every corner rounded off inside it, so that it never swings out past one.
  wayCount = 0;
  addWay(PTS[0], PTS[1], PTS[2]);
  for (let i = 1; i < c; i++) {
    const p = i * 3;
    if (i === c - 1) { addWay(PTS[p], PTS[p + 1], PTS[p + 2]); break; }
    const cut = Math.min(OWL_FLIGHT.corner, LENS[i - 1] * 0.48, LENS[i] * 0.48);
    const ka = cut / LENS[i - 1];
    const kb = cut / LENS[i];
    const ax = PTS[p] + (PTS[p - 3] - PTS[p]) * ka;
    const ay = PTS[p + 1] + (PTS[p - 2] - PTS[p + 1]) * ka;
    const az = PTS[p + 2] + (PTS[p - 1] - PTS[p + 2]) * ka;
    const bx = PTS[p] + (PTS[p + 3] - PTS[p]) * kb;
    const by = PTS[p + 1] + (PTS[p + 4] - PTS[p + 1]) * kb;
    const bz = PTS[p + 2] + (PTS[p + 5] - PTS[p + 2]) * kb;
    for (let j = 0; j <= CORNER_STEPS; j++) {
      const k = j / CORNER_STEPS;
      const wa = (1 - k) * (1 - k);
      const ww = 2 * k * (1 - k);
      const wb = k * k;
      addWay(wa * ax + ww * PTS[p] + wb * bx, wa * ay + ww * PTS[p + 1] + wb * by, wa * az + ww * PTS[p + 2] + wb * bz);
    }
  }
  ptTotal = WAY[(wayCount - 1) * 4 + 3];
}

/** How many steps a rounded corner is drawn in. */
const CORNER_STEPS = 16;
/** The way of the flight being worked out: [x, y, z, how far along] at each step. */
const WAY = new Float64Array((2 + 4 * (CORNER_STEPS + 1)) * 4);
let wayCount = 0;

function addWay(x: number, y: number, z: number) {
  const i = wayCount * 4;
  WAY[i] = x; WAY[i + 1] = y; WAY[i + 2] = z;
  WAY[i + 3] = wayCount === 0 ? 0 : WAY[i - 1] + Math.hypot(x - WAY[i - 4], y - WAY[i - 3], z - WAY[i - 2]);
  wayCount++;
}

/** How long flight `n` is, along the straight lines between its points. */
export function owlFlightLength(n: number): number {
  layFlight(n);
  return ptTotal;
}

/** How many seconds flight `n` is in the air. */
export function owlFlightSeconds(n: number): number {
  return owlFlightLength(n) / (OWL_FLIGHT.speed * (1 - OWL_FLIGHT.ease));
}

/** Where the owl is `u` of the way along flight `n` (0..1, by distance). */
export function owlOnFlight(n: number, u: number, out: THREE.Vector3): THREE.Vector3 {
  layFlight(n);
  const d = Math.max(0, Math.min(1, u)) * ptTotal;
  let i = 1;
  while (i < wayCount - 1 && WAY[i * 4 + 3] < d) i++;
  const a = (i - 1) * 4;
  const b = i * 4;
  const span = WAY[b + 3] - WAY[a + 3];
  const k = span > 1e-9 ? (d - WAY[a + 3]) / span : 0;
  return out.set(WAY[a] + (WAY[b] - WAY[a]) * k, WAY[a + 1] + (WAY[b + 1] - WAY[a + 1]) * k, WAY[a + 2] + (WAY[b + 2] - WAY[a + 2]) * k);
}

/**
 * How far from the middle of the board a thing can be and still be
 * whole on a phone, at this height and this far up the board: the
 * frame narrows toward the player and toward the camera. (Measured
 * from fitCamera on an iPhone 15, with a little kept in hand; a test
 * walks every flight against the real camera.)
 */
export function owlRoom(y: number, z: number): number {
  return 3.66 - 0.053 * (z + 6.35) - 0.17 * (y - 1.7);
}

/** How far its wings can be out at (x, y, z) without a tip leaving the frame, 0..1. */
function wingRoom(x: number, y: number, z: number, size: number): number {
  return Math.max(0.2, Math.min(1, (owlRoom(y + 0.3, z) - Math.abs(x)) / (OWL_FLIGHT.halfSpan * OWL.scale * size)));
}

/** Distance covered against time, both 0..1: it gathers speed, holds it, and loses it again. */
function glideEase(x: number): number {
  const r = OWL_FLIGHT.ease;
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x < r) return (x * x) / (2 * r * (1 - r));
  if (x > 1 - r) return 1 - ((1 - x) * (1 - x)) / (2 * r * (1 - r));
  return (x - r / 2) / (1 - r);
}

/**
 * Everything about the owl at one moment, written by `owlPose` into
 * this one record: where the middle of its body is (sitting, that is
 * `sit` above its feet), which way it points, how far it is tipped
 * forward to fly and leaned into a turn, how far its wings are out
 * (0 folded, 1 spread), where they are in their beat (-1..1), whether
 * it is off its perch at all, and how settled it is (1 sitting still,
 * 0 in the air), which is how much it turns its head.
 */
export const OWL_POSE = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, wings: 0, beat: 0, flying: false, sitting: 1, size: 1 };

const OWL_A = new THREE.Vector3();
const OWL_B = new THREE.Vector3();
const headingOf = (dx: number, dz: number) => Math.atan2(dx, dz);
/** The shortest way round from one heading to another. */
const turnTo = (from: number, to: number, k: number) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
};

/** Which flight is under way or was last made at `t` seconds, or -1 before the first. */
export function owlFlightNumber(t: number): number {
  return t < OWL_FLIGHT.first ? -1 : Math.floor((t - OWL_FLIGHT.first) / OWL_FLIGHT.every);
}

/** Where the owl is and what it is doing at `t` seconds: writes OWL_POSE and returns it. */
export function owlPose(t: number): typeof OWL_POSE {
  const o = OWL_POSE;
  const n = owlFlightNumber(t);
  const q = n < 0 ? -1 : t - OWL_FLIGHT.first - n * OWL_FLIGHT.every;
  const air = n < 0 ? 0 : owlFlightSeconds(n);
  o.pitch = 0; o.bank = 0; o.wings = 0; o.beat = 0; o.flying = false; o.sitting = 1; o.size = 1;
  if (n < 0 || q >= OWL_FLIGHT.spread + air + OWL_FLIGHT.fold) {
    // Sitting: on the perch it last came to.
    const perch = OWL_PERCHES[owlPerch(n + 1)];
    o.x = perch[0]; o.y = perch[1]; o.z = perch[2]; o.heading = perch[3];
    return o;
  }
  const from = OWL_PERCHES[owlPerch(n)];
  const to = OWL_PERCHES[owlPerch(n + 1)];
  o.flying = true;
  o.beat = Math.sin(t * OWL_FLIGHT.beats * Math.PI * 2);
  if (q < OWL_FLIGHT.spread) {
    // It turns to where it is going, and its wings come out.
    const k = smooth(0, OWL_FLIGHT.spread, q);
    owlOnFlight(n, 0, OWL_A);
    owlOnFlight(n, 0.01, OWL_B);
    o.x = from[0]; o.y = from[1]; o.z = from[2];
    o.heading = turnTo(from[3], headingOf(OWL_B.x - OWL_A.x, OWL_B.z - OWL_A.z), k);
    o.wings = k * Math.min(OWL_FLIGHT.perched, wingRoom(o.x, o.y, o.z, 1)); o.sitting = 1 - k; o.beat *= k;
    return o;
  }
  if (q >= OWL_FLIGHT.spread + air) {
    // Down: it turns to face the way it sits, and folds its wings.
    const k = smooth(0, OWL_FLIGHT.fold, q - OWL_FLIGHT.spread - air);
    owlOnFlight(n, 0.99, OWL_A);
    owlOnFlight(n, 1, OWL_B);
    o.x = to[0]; o.y = to[1]; o.z = to[2];
    o.heading = turnTo(headingOf(OWL_B.x - OWL_A.x, OWL_B.z - OWL_A.z), to[3], k);
    o.wings = (1 - k) * Math.min(OWL_FLIGHT.perched, wingRoom(o.x, o.y, o.z, 1)); o.sitting = k; o.beat *= 1 - k;
    return o;
  }
  // In the air.
  const x = (q - OWL_FLIGHT.spread) / air;
  const u = glideEase(x);
  // The way it points is the way from a little behind to a little ahead; how it leans is how fast that is changing.
  const du = 0.3 / owlFlightLength(n);
  const u0 = Math.max(0, Math.min(1 - 2 * du, u - du));
  owlOnFlight(n, u0, OWL_A);
  owlOnFlight(n, u0 + du, OWL_B);
  const h0 = headingOf(OWL_B.x - OWL_A.x, OWL_B.z - OWL_A.z);
  owlOnFlight(n, u0 + 2 * du, OWL_A);
  const h1 = headingOf(OWL_A.x - OWL_B.x, OWL_A.z - OWL_B.z);
  owlOnFlight(n, u, OWL_A);
  // Off the perch and onto it, it is upright and beating hard; between, it lies flat, and glides for a breath now and then.
  const up = smooth(0, 0.14, x) * (1 - smooth(0.88, 1, x));
  const lift = OWL_BODY * (1 - up);
  o.x = OWL_A.x; o.y = OWL_A.y - lift; o.z = OWL_A.z;
  // The first and last moments it is still over its perch: there it keeps the heading it turned to.
  o.heading = h0;
  o.pitch = OWL_FLIGHT.pitch * up;
  o.bank = Math.max(-OWL_FLIGHT.bank, Math.min(OWL_FLIGHT.bank, turnTo(0, h1 - h0, 1) * -1.6)) * up;
  const glide = up * smooth(0.3, 0.8, Math.sin(t * 1.7 + n));
  o.sitting = 0; o.size = 1 - (1 - OWL_FLIGHT.size) * up;
  o.wings = Math.min(OWL_FLIGHT.perched + (1 - OWL_FLIGHT.perched) * up, wingRoom(o.x, o.y, o.z, o.size));
  o.beat *= 1 - 0.85 * glide;
  return o;
}

/* ── fireflies ────────────────────────────────────────────────────── */

export const FIREFLIES = 30;

/**
 * Where each firefly keeps: in the strips beside the fence, on the
 * ground either side of the van and over the point by the pines. Never
 * over the tray, and never near enough to it to be taken for anything
 * on it.
 */
const FLY_ZONES: readonly (readonly [number, number, number, number])[] = [
  // x from, x to, z from, z to
  [-3.55, -3.05, -4.6, 1.6],
  [3.05, 3.55, -4.6, 1.6],
  [-3.6, -2.75, -8.3, -5.4],
  [2.8, 3.7, -5.7, -5.15],
  [-3.35, -3.05, 1.8, 4.4],
  [3.05, 3.35, 1.8, 4.4],
];

/** Where firefly `i` is at `t` seconds: its own spot, and a slow wander about it. */
export function fireflyAt(i: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const zone = FLY_ZONES[i % FLY_ZONES.length];
  const x = zone[0] + jit(i, 1) * (zone[1] - zone[0]);
  const z = zone[2] + jit(i, 2) * (zone[3] - zone[2]);
  const y = 0.3 + jit(i, 3) * 0.75;
  const a = t * (0.25 + jit(i, 4) * 0.2) + jit(i, 5) * 6.28;
  return out.set(x + Math.sin(a) * 0.14, y + Math.sin(a * 1.7 + 1) * 0.08, z + Math.cos(a * 0.8) * 0.16);
}

/** How brightly firefly `i` is lit at `t` seconds, 0..1: on for a breath, off for longer, never in step with its neighbour. */
export function fireflyGlow(i: number, t: number): number {
  const period = 3.6 + jit(i, 6) * 3.2;
  const s = Math.sin((t / period + jit(i, 7)) * Math.PI * 2);
  return s <= 0 ? 0 : s * s;
}

/* ── string lights ────────────────────────────────────────────────── */

/** A string of bulbs: from, to, how far it sags in the middle, and how many bulbs hang on it. */
export interface LightString {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  sag: number;
  bulbs: number;
}

/** How high the pole on each far corner is, where a string is tied. */
export const POLE_TOP = 2.0;

/**
 * The strings: from the pole on the far right corner to the pine on the
 * right and out to the lamp on the jetty, and between the two pines on
 * the point. Every one is outside the fence: none hangs over the tray.
 */
export const STRINGS: readonly LightString[] = [
  { from: [2.98, POLE_TOP, -4.98], to: [3.3, 1.12, -3.75], sag: 0.16, bulbs: 6 },
  { from: [2.98, POLE_TOP, -4.98], to: [3.71, 0.82, -7.0], sag: 0.22, bulbs: 8 },
  { from: [-3.75, 1.25, -8.5], to: [-2.95, 1.05, -8.9], sag: 0.12, bulbs: 5 },
  { from: [-2.98, POLE_TOP, -4.98], to: [-3.3, 1.12, -4.8], sag: 0.05, bulbs: 2 },
];

/** The points the life reaches, for the test that holds them inside both phone frames: [x, z, how tall]. */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  [RACCOON.x - RACCOON.r - RACCOON_SIZE.width / 2, RACCOON.zNear + RACCOON.r + RACCOON_SIZE.nose, RACCOON_SIZE.height],
  [RACCOON.x - RACCOON.r - RACCOON_SIZE.width / 2, RACCOON.zFar, RACCOON_SIZE.height],
  [OWL.x - (OWL.width * OWL.scale) / 2, OWL.z, OWL.perch + OWL.height * OWL.scale],
  [OWL.x + (OWL.width * OWL.scale) / 2, OWL.z, OWL.perch + OWL.height * OWL.scale],
  [PADDLE.xRight + PADDLE.r + CANOE.width / 2, PADDLE.z, CANOE.height],
  [PADDLE.xRight, PADDLE.z - PADDLE.r - CANOE.width / 2, CANOE.height],
];
