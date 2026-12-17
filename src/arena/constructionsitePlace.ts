/*
  Where things are at the Construction Site (a coin-shop battlefield,
  built 14 Dec 2026), and when they move, written down once so the
  board's own pieces (constructionsiteBoard.tsx), its life
  (constructionsiteLife.tsx) and its tests
  (tests/constructionsite.test.ts) cannot disagree about it.

  The tray is a freshly poured foundation slab with the plan of the
  house chalked on it. The camera looks almost straight down, so the
  strips beside the walls are narrow: an iPhone 15 shows the ground to
  x 3.98 at the middle of the board and only 3.66 at the near end, and
  the wall's own top hides it out to about x 3.0. What is left of each
  strip is the HAUL ROAD, one lane wide, that goes right round the tray,
  and a dump truck goes round it for ever, one way, at one speed.

  One lap of the truck is the board's clock. On the left the truck
  stops beside the excavator and is given two buckets of earth, dug
  out of the trench at the excavator's feet; it drives on round the
  near end and up the right-hand side; it stops with its tail over the
  tipping grate, lifts its bed and lets the load go down the grate;
  and it drives on round the far end, behind the site office, to the
  excavator again. While the truck is away the excavator does not
  stand idle: it moves its stockpile, five buckets from the heap in
  front of it to the heap behind, and then the same five back again.
  Each heap is as big as the earth that is in it, so the one sinks as
  the other grows, a bucket at a time, and a lap ends as it began. A worker by the
  road holds a paddle up as the truck comes and waves it on. The crane
  on one far corner slews slowly to and fro with a bundle of planks on
  its hook, and the mixer's drum on the other turns.
*/

/** Deterministic 0..1 from a number and a channel. Never the random function: the site is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 5.3391) * 43758.5453;
  return s - Math.floor(s);
}

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

export const ease = (k: number) => {
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const wrap = (t: number, len: number) => {
  const s = t % len;
  return s < 0 ? s + len : s;
};

/* ── the haul road ────────────────────────────────────────────────── */

/**
 * The haul road, one lane right round the tray. `half` is how far out
 * the middle of the lane is down each side, `far` and `near` where it
 * crosses beyond the site office and in front of the near wall, `r`
 * the bend at each far corner, `wide` the width of the beaten earth.
 *
 * At the near corners there is a GATE: the only way round is between
 * the corner of the wall and the retreat's post, a gap two fifths of a
 * unit wide. So the lane comes in against the wall there (`gate.x`),
 * turns the corner on a tight bend (`gate.r` about `gate.z`), and
 * eases back out to `half` by `eased`.
 */
export const ROAD = {
  half: 3.28,
  far: -7.75,
  near: 5.72,
  r: 0.7,
  wide: 0.42,
  gate: { x: 3.02, z: 5.2, r: 0.52 },
  eased: 3.9,
} as const;

const TABLE = 2048;
/** The road as points an equal step apart, x then z, built once: the truck only ever looks its place up. */
const ROAD_POINTS = new Float32Array((TABLE + 1) * 2);

/** How long the road is, all the way round. */
export const ROAD_LENGTH = (() => {
  const { half, far, near, r, gate, eased } = ROAD;
  const raw: number[] = [];
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.01));
    for (let i = 0; i < n; i++) raw.push(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n);
  };
  const arc = (cx: number, cz: number, rad: number, from: number, to: number) => {
    const n = Math.max(2, Math.ceil((Math.abs(to - from) * rad) / 0.01));
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / n;
      raw.push(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad);
    }
  };
  /** Out from the gate to the lane, or back in: `side` is which side of the board, `out` whether it is going out. */
  const bend = (side: number, out: boolean) => {
    const n = 140;
    for (let i = 0; i < n; i++) {
      const k = out ? i / n : 1 - i / n;
      const z = gate.z - (gate.z - eased) * k;
      const e = k * k * (3 - 2 * k);
      raw.push(side * (gate.x + (half - gate.x) * e), z);
    }
  };
  // Up the right-hand side, away from the player; round the far end; back down the left.
  line(half, eased, half, far + r);
  arc(half - r, far + r, r, 0, -Math.PI / 2);
  line(half - r, far, -half + r, far);
  arc(-half + r, far + r, r, -Math.PI / 2, -Math.PI);
  line(-half, far + r, -half, eased);
  // In to the left-hand gate, round the corner of the wall, across the front, round the other corner and out.
  bend(-1, false);
  arc(-gate.x + gate.r, gate.z, gate.r, Math.PI, Math.PI / 2);
  line(-gate.x + gate.r, near, gate.x - gate.r, near);
  arc(gate.x - gate.r, gate.z, gate.r, Math.PI / 2, 0);
  bend(1, true);
  raw.push(half, eased);
  const count = raw.length / 2;
  const along = new Float64Array(count);
  for (let i = 1; i < count; i++) along[i] = along[i - 1] + Math.hypot(raw[i * 2] - raw[i * 2 - 2], raw[i * 2 + 1] - raw[i * 2 - 1]);
  const total = along[count - 1];
  let j = 0;
  for (let i = 0; i <= TABLE; i++) {
    const d = (i / TABLE) * total;
    while (j < count - 2 && along[j + 1] < d) j++;
    const k = along[j + 1] > along[j] ? (d - along[j]) / (along[j + 1] - along[j]) : 0;
    ROAD_POINTS[i * 2] = raw[j * 2] + (raw[j * 2 + 2] - raw[j * 2]) * k;
    ROAD_POINTS[i * 2 + 1] = raw[j * 2 + 1] + (raw[j * 2 + 3] - raw[j * 2 + 1]) * k;
  }
  return total;
})();

const SZ = ROAD.eased - ROAD.far - ROAD.r;
const SX = 2 * (ROAD.half - ROAD.r);
const QUARTER = (Math.PI / 2) * ROAD.r;

/**
 * Where the road is `d` units along it, written into `out` as [x, z],
 * and which way it is going there (the angle a thing built nose toward
 * +z is turned by). It starts on the right-hand side where the lane
 * has come out from the gate and goes away from the player, across
 * the far end to the left, back down the left-hand side, through the
 * left-hand gate, across the near end and through the right-hand gate.
 * Allocates nothing.
 */
export function roadAt(d: number, out: [number, number]): number {
  const f = (wrap(d, ROAD_LENGTH) / ROAD_LENGTH) * TABLE;
  const i = Math.min(TABLE - 1, Math.floor(f));
  const k = f - i;
  const x0 = ROAD_POINTS[i * 2];
  const z0 = ROAD_POINTS[i * 2 + 1];
  const x1 = ROAD_POINTS[i * 2 + 2];
  const z1 = ROAD_POINTS[i * 2 + 3];
  out[0] = x0 + (x1 - x0) * k;
  out[1] = z0 + (z1 - z0) * k;
  // The way it is going, from a little behind to a little ahead, so that the heading does not step from point to point.
  const a = (i + TABLE - 3) % TABLE;
  const b = (i + 4) % TABLE;
  return Math.atan2(ROAD_POINTS[b * 2] - ROAD_POINTS[a * 2], ROAD_POINTS[b * 2 + 1] - ROAD_POINTS[a * 2 + 1]);
}

/* ── the dump truck ───────────────────────────────────────────────── */

/** The truck: how long, how wide, how high its cab is, how long its bed is and how high the bed's floor and sides are. */
export const TRUCK = { long: 0.66, wide: 0.31, cab: 0.3, bed: 0.4, floor: 0.13, side: 0.1 } as const;

/** Where the truck stands to be loaded (left-hand side) and to tip (right-hand side): the z of its middle. */
export const LOAD_Z = -4.5;
export const TIP_Z = -4.3;
/** How far along the road those two places are. */
export const TIP_D = ROAD.eased - TIP_Z;
export const LOAD_D = SZ + QUARTER + SX + QUARTER + (LOAD_Z - (ROAD.far + ROAD.r));

/** One lap of the truck, in seconds, and how long it stands at each stop. */
export const LAP_SECONDS = 90;
export const LOAD_SECONDS = 15;
export const TIP_SECONDS = 9;
/** How long it takes to pull away and to pull up. */
export const RAMP_SECONDS = 1.4;
/** The two runs: loaded, from the excavator round the near end to the grate; and empty, on round the far end. */
const RUN_FULL = TIP_D + ROAD_LENGTH - LOAD_D;
const RUN_EMPTY = LOAD_D - TIP_D;
/** How fast the truck goes when it is going: one speed, the whole way round. */
export const TRUCK_SPEED = ROAD_LENGTH / (LAP_SECONDS - LOAD_SECONDS - TIP_SECONDS - 2 * RAMP_SECONDS);
const T_FULL = RUN_FULL / TRUCK_SPEED + RAMP_SECONDS;
const T_EMPTY = RUN_EMPTY / TRUCK_SPEED + RAMP_SECONDS;

/** The seconds into a lap at which the truck pulls up at the grate, leaves it, and pulls up at the excavator. The lap begins as it leaves the excavator. */
export const WHEN = { tip: T_FULL, tipEnd: T_FULL + TIP_SECONDS, load: T_FULL + TIP_SECONDS + T_EMPTY } as const;

/** How far a run of `run` units has got `s` seconds into it: pulling away, one steady speed, pulling up. */
function runAt(s: number, run: number, T: number): number {
  const v = TRUCK_SPEED;
  const a = RAMP_SECONDS;
  if (s <= 0) return 0;
  if (s >= T) return run;
  if (s < a) return (v * s * s) / (2 * a);
  if (s > T - a) return run - (v * (T - s) * (T - s)) / (2 * a);
  return v * (s - a / 2);
}

/** How far along the road the truck is at `t` seconds. */
export function truckAt(t: number): number {
  const s = wrap(t, LAP_SECONDS);
  if (s < WHEN.tip) return LOAD_D + runAt(s, RUN_FULL, T_FULL);
  if (s < WHEN.tipEnd) return TIP_D + ROAD_LENGTH;
  if (s < WHEN.load) return TIP_D + ROAD_LENGTH + runAt(s - WHEN.tipEnd, RUN_EMPTY, T_EMPTY);
  return LOAD_D + ROAD_LENGTH;
}

/** How far the bed is lifted at `t`, 0..1: up as it stands over the grate, held, and down again before it leaves. */
export function bedAt(t: number): number {
  const s = wrap(t, LAP_SECONDS) - WHEN.tip;
  if (s <= 0.6 || s >= TIP_SECONDS - 0.4) return 0;
  return ease((s - 0.6) / 2.2) * (1 - ease((s - (TIP_SECONDS - 2.6)) / 2.2));
}
/** How far up the bed is lifted when it is right up, in radians. */
export const BED_LIFT = 0.82;

/* ── the excavator ────────────────────────────────────────────────── */

/**
 * The excavator: where the middle of its turntable is, how long its
 * boom and its stick are, where the boom hinges (up from the ground,
 * forward of the middle, and `armX` to one side of it), and how far
 * behind the middle its tail goes.
 */
export const DIGGER = { x: -3.705, z: -4.5, scale: 1.15, boom: 0.6, stick: 0.44, hingeY: 0.3, hingeZ: 0.08, armX: 0.07, tail: 0.2 } as const;
/*
  (The review, 14 Dec 2026: the strip is too narrow for the excavator to
  be any wider than it is, so what makes it THE digger from overhead is
  its arm. The boom and the stick are half as long again as they were
  built, and stouter, and the bucket is wider: the arm now reaches a
  unit along the strip toward the player. The heaps stand further off
  to suit, and the ways the arm is held below were worked out again for
  the new lengths.)
*/
/**
 * The two heaps of the excavator's stockpile, one toward the player
 * and one beyond it: where each is (z), and how wide across (r) and
 * how high it is when ALL the earth is on it. They are never both
 * that big: what is in the one is not in the other (heapAt).
 */
export const HEAP_FROM = { z: DIGGER.z + 0.9 * DIGGER.scale, r: 0.3, high: 0.25 } as const;
export const HEAP_TO = { z: DIGGER.z - 0.82 * DIGGER.scale, r: 0.3, high: 0.24 } as const;
/**
 * How much earth there is to move, in buckets: a heap is never below
 * `least` nor above `most`, and what is moved over and back in a lap
 * is the difference. `thin` and `low` are how wide and how high a heap
 * of `least` is drawn, as parts of one of `most`.
 */
export const HEAPS = { most: 6, least: 1, thin: 0.52, low: 0.4 } as const;
/** How many buckets are moved from the near heap to the far one, and then back, in a lap. */
export const SHUTTLE = HEAPS.most - HEAPS.least;
/**
 * The trench at the excavator's feet, between its tracks and the near
 * heap: what the truck's two buckets are dug out of. It is the one
 * place earth comes from, as the grate is the one place it goes, so
 * the heaps neither run out nor pile up however long the site runs.
 */
export const TRENCH = { z: DIGGER.z + 0.54 * DIGGER.scale, wide: 0.3, long: 0.2 } as const;

/** One bucket: dig, lift, swing, tip, swing back. Twelve to a lap, so the last two are the truck's. */
export const SCOOP_SECONDS = 7.5;
export const SCOOPS = LAP_SECONDS / SCOOP_SECONDS;
/** The seconds into a bucket at which each thing happens. */
export const SCOOP = { dug: 1.7, lifted: 2.5, swung: 4.0, tipped: 4.9, back: 5.1, home: 6.7 } as const;
/** When, in a bucket, the earth is bitten out of what is dug (`bite`, for `biting` seconds), when it leaves the bucket (`pour`, for `pouring`), and how long it is in the air. */
export const EARTH_MOVES = { bite: 0.7, biting: 0.9, pour: SCOOP.swung + 0.25, pouring: 0.5, fall: 0.22 } as const;

/** Whether the bucket being filled at `t` is for the truck: the truck has pulled up and will still be there when it is tipped. */
export function forTruck(t: number): boolean {
  const s = wrap(t, LAP_SECONDS);
  const from = Math.floor(s / SCOOP_SECONDS) * SCOOP_SECONDS;
  return from + 0.01 >= WHEN.load;
}

/** What a bucket is dug out of and tipped on: 0 the near heap to the far one, 1 the far heap back to the near one, 2 the trench to the truck. */
export function scoopKind(k: number): 0 | 1 | 2 {
  const n = ((k % SCOOPS) + SCOOPS) % SCOOPS;
  return n < SHUTTLE ? 0 : n < SHUTTLE * 2 ? 1 : 2;
}

/**
 * The ways the arm is held, each as [boom raised, stick folded, bucket
 * curled]: reaching into what it digs (the near heap, the far heap,
 * the trench at its feet), the bucket drawn through it, tucked in to
 * carry, and held out over what it tips on (the far heap, the near
 * heap, the truck), the bucket's hinge a little short of the middle of
 * it so that what pours off the bucket's lip lands on the middle.
 */
const DIG: readonly (readonly number[])[] = [[0.38, 1.32, 0.5], [0.5, 1.5, 0.5], [0.3, 2.2, 0.5]];
const DUG: readonly (readonly number[])[] = [[0.45, 1.5, 1.45], [0.57, 1.68, 1.45], [0.4, 2.36, 1.45]];
const CARRY: readonly number[] = [1.35, 2.75, 1.45];
const OVER: readonly (readonly number[])[] = [[1.0, 1.77, 1.45], [0.9, 1.56, 1.45], [1.3, 2.57, 1.45]];
/** Which way the house is turned to dig, and to tip, for each kind of bucket: 0 is facing the player, a quarter turn is facing the road. */
const DIG_TURN: readonly number[] = [0, Math.PI, 0];
const TIP_TURN: readonly number[] = [Math.PI, 0, Math.PI / 2];
/** How far the bucket is uncurled to tip. */
const TIPPED = -0.25;

/**
 * How the excavator stands at `t`, written into `out` as [how far its
 * house is turned from facing the player (it turns toward the road),
 * how far the boom is raised, how far the stick is folded under it, how
 * far the bucket is curled, how full the bucket is 0..1]. Angles in
 * radians. Allocates nothing.
 */
export function diggerAt(t: number, out: [number, number, number, number, number]): typeof out {
  const lap = wrap(t, LAP_SECONDS);
  const n = Math.min(SCOOPS - 1, Math.floor(lap / SCOOP_SECONDS));
  const s = lap - n * SCOOP_SECONDS;
  const kind = scoopKind(n);
  const next = scoopKind(n + 1);
  const over = OVER[kind];
  let a: readonly number[] = DIG[kind];
  let b: readonly number[] = DUG[kind];
  let k = 0;
  let turn = DIG_TURN[kind];
  let full = 0;
  let curl = -1;
  if (s < SCOOP.dug) { k = ease(s / SCOOP.dug); full = ease((s - EARTH_MOVES.bite) / EARTH_MOVES.biting); }
  else if (s < SCOOP.lifted) { a = DUG[kind]; b = CARRY; k = ease((s - SCOOP.dug) / (SCOOP.lifted - SCOOP.dug)); full = 1; }
  else if (s < SCOOP.swung) {
    // It swings with the arm tucked in and reaches out only as it comes round: half way round the arm is pointing at the
    // wall, and a long arm held out there would go through it.
    const swing = ease((s - SCOOP.lifted) / (SCOOP.swung - SCOOP.lifted));
    a = CARRY; b = over; turn = lerp(DIG_TURN[kind], TIP_TURN[kind], swing); k = swing * swing * swing; full = 1;
  }
  else if (s < SCOOP.tipped) {
    a = over; b = over; turn = TIP_TURN[kind];
    curl = lerp(over[2], TIPPED, ease((s - SCOOP.swung) / (SCOOP.tipped - SCOOP.swung)));
    full = 1 - ease((s - EARTH_MOVES.pour) / EARTH_MOVES.pouring);
  }
  else if (s < SCOOP.back) { a = over; b = over; turn = TIP_TURN[kind]; curl = TIPPED; }
  else if (s < SCOOP.home) {
    // And tucks it in again before it swings round to what it digs next.
    const swing = 1 - ease((s - SCOOP.back) / (SCOOP.home - SCOOP.back));
    a = over; b = CARRY; turn = lerp(DIG_TURN[next], TIP_TURN[kind], swing); k = 1 - swing * swing * swing;
    curl = lerp(TIPPED, CARRY[2], ease((s - SCOOP.back) / 0.8));
  }
  else { a = CARRY; b = DIG[next]; turn = DIG_TURN[next]; k = ease((s - SCOOP.home) / (SCOOP_SECONDS - SCOOP.home)); }
  out[0] = turn;
  out[1] = lerp(a[0], b[0], k);
  out[2] = lerp(a[1], b[1], k);
  out[3] = curl > -1 ? curl : lerp(a[2], b[2], k);
  out[4] = full;
  return out;
}

/**
 * How much earth is on each heap at `t`, in buckets, written into
 * `out` as [the near heap, the far heap]. A heap gives a bucket up as
 * the bucket bites into it and gains one as it is poured on, smoothly
 * both times, so nothing pops; the truck's two buckets are the
 * trench's and leave both alone. Five over and five back: a lap ends
 * as it began, for ever. Allocates nothing.
 */
export function heapAt(t: number, out: [number, number]): typeof out {
  const lap = wrap(t, LAP_SECONDS);
  const n = Math.min(SCOOPS - 1, Math.floor(lap / SCOOP_SECONDS));
  const s = lap - n * SCOOP_SECONDS;
  const kind = scoopKind(n);
  // What had been moved over before this bucket.
  const over = n < SHUTTLE ? n : n < SHUTTLE * 2 ? SHUTTLE * 2 - n : 0;
  const taken = ease((s - EARTH_MOVES.bite) / EARTH_MOVES.biting);
  const landed = ease((s - EARTH_MOVES.pour - EARTH_MOVES.fall) / (EARTH_MOVES.pouring + 0.15));
  let near = HEAPS.most - over;
  let far = HEAPS.least + over;
  if (kind === 0) { near -= taken; far += landed; }
  else if (kind === 1) { far -= taken; near += landed; }
  out[0] = near;
  out[1] = far;
  return out;
}

/**
 * How big a heap with `buckets` of earth on it is drawn, as parts of
 * its full size, written into `out` as [across, high]. Narrower and
 * lower with every bucket taken; never nothing.
 */
export function heapSize(buckets: number, out: [number, number]): typeof out {
  const k = (buckets - HEAPS.least) / (HEAPS.most - HEAPS.least);
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  out[0] = lerp(HEAPS.thin, 1, c);
  out[1] = lerp(HEAPS.low, 1, c);
  return out;
}

/** Where the bucket's hinge is, in the world, for an excavator standing as `d` says (diggerAt's own five numbers): written into `out` as [x, how high above the ground, z]. */
export function bucketAt(d: readonly number[], out: [number, number, number]): typeof out {
  const reach = (DIGGER.hingeZ + Math.cos(d[1]) * DIGGER.boom + Math.cos(d[2] - d[1]) * DIGGER.stick) * DIGGER.scale;
  const side = DIGGER.armX * DIGGER.scale;
  out[0] = DIGGER.x + side * Math.cos(d[0]) + reach * Math.sin(d[0]);
  out[1] = (DIGGER.hingeY + Math.sin(d[1]) * DIGGER.boom - Math.sin(d[2] - d[1]) * DIGGER.stick) * DIGGER.scale;
  out[2] = DIGGER.z - side * Math.sin(d[0]) + reach * Math.cos(d[0]);
  return out;
}

/** The dirt that falls as a bucket is tipped: how many clods, how big one is, how long apart they leave the bucket, how far to either side they are thrown, and how far out from the bucket's hinge its lip is. */
export const CLODS = { count: 5, size: 0.045, every: 0.09, spread: 0.07, lip: 0.1 } as const;
const CLOD_D: [number, number, number, number, number] = [0, 0, 0, 0, 0];
const CLOD_B: [number, number, number] = [0, 0, 0];
const CLOD_H: [number, number] = [0, 0];
const CLOD_S: [number, number] = [0, 0];

/**
 * Clod `j` of the dirt falling from the bucket at `t`, written into
 * `out` as [x, how high above the ground, z, how big 0..1]. Each one
 * drops out of the bucket as it is uncurled and falls straight down
 * onto what is being tipped on (the heap as high as it is just then,
 * or the truck's bed); it is nothing at all the rest of the time.
 * Which way each is thrown is hashed from its number and the
 * bucket's, never the random function. Allocates nothing.
 */
export function clodAt(t: number, j: number, out: [number, number, number, number]): typeof out {
  const lap = wrap(t, LAP_SECONDS);
  const n = Math.min(SCOOPS - 1, Math.floor(lap / SCOOP_SECONDS));
  const s = lap - n * SCOOP_SECONDS;
  const from = EARTH_MOVES.pour + j * CLODS.every;
  const fall = EARTH_MOVES.fall + 0.1;
  const k = (s - from) / fall;
  out[3] = 0;
  if (k <= 0 || k >= 1) return out;
  // Where the bucket was when this one left it.
  bucketAt(diggerAt(t - (s - from), CLOD_D), CLOD_B);
  const kind = scoopKind(n);
  let floor = TRUCK.floor + 0.04;
  if (kind !== 2) {
    heapAt(t, CLOD_H);
    floor = heapSize(CLOD_H[kind === 0 ? 1 : 0], CLOD_S)[1] * (kind === 0 ? HEAP_TO.high : HEAP_FROM.high) * 0.8;
  }
  const top = CLOD_B[1] - 0.06;
  out[0] = CLOD_B[0] + (jit(j + n * 7, 1) - 0.5) * 2 * CLODS.spread + Math.sin(CLOD_D[0]) * CLODS.lip;
  out[1] = top - (top - floor) * k * k;
  out[2] = CLOD_B[2] + (jit(j + n * 7, 2) - 0.5) * 2 * CLODS.spread + Math.cos(CLOD_D[0]) * CLODS.lip;
  // It comes out small, is whole as it falls, and is gone into the heap.
  out[3] = Math.min(1, k * 5, (1 - k) * 4);
  return out;
}

/** How full the truck's bed is at `t`, 0..1: a bucket at a time as it is loaded, and running out as the bed is lifted. */
export function loadAt(t: number): number {
  const s = wrap(t, LAP_SECONDS);
  if (s >= WHEN.load) {
    const into = s - WHEN.load;
    const first = ease((into - SCOOP.swung - 0.3) / 0.6);
    const second = ease((into - SCOOP_SECONDS - SCOOP.swung - 0.3) / 0.6);
    return 0.5 * first + 0.5 * second;
  }
  if (s < WHEN.tip + 1.6) return 1;
  return 1 - ease((s - WHEN.tip - 1.6) / 3.2);
}

/* ── the grate, the worker and the lamp ───────────────────────────── */

/** The tipping grate in the road on the right-hand side, under the truck's tail: its middle and how wide it is. */
export const GRATE = { x: ROAD.half, z: TIP_Z + TRUCK.long / 2 + 0.06, wide: 0.4 } as const;

/** The worker with the paddle: where they stand, beside the road on the right, and how big they are drawn. */
export const FLAGGER = { x: 3.61, z: -2.95, scale: 1.65 } as const;
/** A worker before scaling: how wide across the shoulders, how tall to the top of the hat. */
export const WORKER = { width: 0.2, height: 0.5, shoulderX: 0.085, shoulderY: 0.33, arm: 0.2 } as const;

/** The seconds into a lap at which the truck passes the worker, on its way up to the grate. */
export const FLAG_PASS = (ROAD.eased - FLAGGER.z + ROAD_LENGTH - LOAD_D) / TRUCK_SPEED + RAMP_SECONDS / 2;

/**
 * How the worker holds the paddle at `t`, written into `out` as [how
 * far the arm is raised 0..1, how far it is swung to and fro in
 * radians, which face of the paddle shows: 0 the red-brown one (wait),
 * 1 the green one (come on)]. The paddle goes up as the truck comes up
 * the road, turns to green and is waved as it passes, and comes down.
 */
export function flaggerAt(t: number, out: [number, number, number]): typeof out {
  const s = wrap(t, LAP_SECONDS);
  const pass = FLAG_PASS;
  const from = pass - 9;
  const up = ease((s - from) / 1.2) * (1 - ease((s - pass - 4) / 1.5));
  const green = ease((s - (pass - 3.2)) / 0.7);
  out[0] = up;
  out[1] = up * green * 0.5 * Math.sin((s - pass) * 2.4);
  out[2] = green;
  return out;
}

/** How bright a warning lamp is at `t`, 0..1: it breathes, about once every three seconds, and never goes out or flashes. */
export function beaconAt(t: number, phase = 0): number {
  return 0.62 + 0.38 * Math.sin(t * 2.1 + phase);
}

/* ── the crane and the mixer ──────────────────────────────────────── */

/**
 * The tower crane on the far left corner, measured from the top of the
 * wall there: how high its mast stands, how long the jib and the
 * counter jib are, how far along the jib the hook's trolley is, and
 * how far down the hook hangs.
 */
export const CRANE = { mast: 0.86, jib: 1.4, counter: 0.46, trolley: 0.95, drop: 0.5 } as const;
/** The jib points between these two ways (radians, 0 is straight out to the left, a quarter turn is straight away from the player; never straight out, where the tip would leave a phone's frame, and never round over the tray) and takes this long to go there and back. */
export const SLEW = { from: 0.8, to: 1.72, seconds: 46 } as const;
/** Which way the jib points at `t`. Slow at each end of its swing, as a crane is. */
export function slewAt(t: number): number {
  const k = 0.5 - 0.5 * Math.cos((t / SLEW.seconds) * Math.PI * 2);
  return lerp(SLEW.from, SLEW.to, k);
}
/** How far the load on the hook swings at `t`, in radians, along the jib and across it. */
export function swayAt(t: number, out: [number, number]): typeof out {
  out[0] = 0.09 * Math.sin(t * 1.3);
  out[1] = 0.06 * Math.sin(t * 0.9 + 1.1);
  return out;
}

/** How fast the mixer's drum turns, in radians a second. */
export const DRUM_TURN = 0.7;

/* ── what the tests need ──────────────────────────────────────────── */

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: the outside of the truck at the corners of the road and
 * half way down each side, the excavator's tail, the top of its boom,
 * and the worker, each with how high the thing there stands.
 */
export const LIFE_POINTS: readonly (readonly [number, number, number])[] = [
  ...[-1, 1].flatMap((side) => [
    [side * (ROAD.half + TRUCK.wide / 2), ROAD.eased, TRUCK.cab],
    [side * (ROAD.half + TRUCK.wide / 2), 0, TRUCK.cab],
    [side * (ROAD.half + TRUCK.wide / 2), ROAD.far + ROAD.r, TRUCK.cab],
    [side * (ROAD.gate.x + TRUCK.wide / 2), ROAD.gate.z, TRUCK.cab],
    [side * (ROAD.gate.x - ROAD.gate.r), ROAD.near + TRUCK.wide / 2, TRUCK.cab],
    [side * (ROAD.half - ROAD.r), ROAD.far - TRUCK.wide / 2, TRUCK.cab],
  ] as [number, number, number][]),
  [DIGGER.x - DIGGER.tail * DIGGER.scale, DIGGER.z, 0.42 * DIGGER.scale],
  [DIGGER.x, DIGGER.z, 0.92 * DIGGER.scale],
  // The arm reached out into the heap it digs from, and swung right round over the heap it tips on.
  [DIGGER.x - 0.14 * DIGGER.scale, HEAP_FROM.z + HEAP_FROM.r, 0.3],
  [DIGGER.x - 0.14 * DIGGER.scale, HEAP_TO.z - HEAP_TO.r, 0.75 * DIGGER.scale],
  [FLAGGER.x + (WORKER.width / 2) * FLAGGER.scale, FLAGGER.z, WORKER.height * FLAGGER.scale],
];
