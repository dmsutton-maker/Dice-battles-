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
  stops beside the excavator and is given two buckets of earth; it
  drives on round the near end and up the right-hand side; it stops
  with its tail over the tipping grate, lifts its bed and lets the load
  go down the grate; and it drives on round the far end, behind the
  site office, to the excavator again. While the truck is away the
  excavator does not stand idle: it moves earth from the heap in front
  of it to the heap behind it, one bucket at a time. A worker by the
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
 * The haul road: a rounded rectangle round the tray. `half` is how far
 * out the middle of the lane is each side, `far` and `near` where it
 * crosses beyond the site office and in front of the near wall, `r`
 * the bend at each corner, `wide` the width of the beaten earth.
 */
export const ROAD = { half: 3.2, far: -7.75, near: 5.6, r: 0.7, wide: 0.42 } as const;

const SX = 2 * (ROAD.half - ROAD.r);
const SZ = ROAD.near - ROAD.far - 2 * ROAD.r;
const QUARTER = (Math.PI / 2) * ROAD.r;
/** How long the road is, all the way round. */
export const ROAD_LENGTH = 2 * SX + 2 * SZ + 4 * QUARTER;

/**
 * Where the road is `d` units along it, written into `out` as [x, z],
 * and which way it is going there (the angle a thing built nose toward
 * +z is turned by). It starts on the right-hand side at the near end
 * and goes away from the player, across the far end to the left, back
 * down the left-hand side and across the near end. Allocates nothing.
 */
export function roadAt(d: number, out: [number, number]): number {
  let s = wrap(d, ROAD_LENGTH);
  const { half, far, near, r } = ROAD;
  if (s < SZ) { out[0] = half; out[1] = near - r - s; return Math.PI; }
  s -= SZ;
  if (s < QUARTER) { const a = s / r; out[0] = half - r + Math.cos(a) * r; out[1] = far + r - Math.sin(a) * r; return Math.PI + a; }
  s -= QUARTER;
  if (s < SX) { out[0] = half - r - s; out[1] = far; return -Math.PI / 2; }
  s -= SX;
  if (s < QUARTER) { const a = s / r; out[0] = -half + r - Math.sin(a) * r; out[1] = far + r - Math.cos(a) * r; return -Math.PI / 2 + a; }
  s -= QUARTER;
  if (s < SZ) { out[0] = -half; out[1] = far + r + s; return 0; }
  s -= SZ;
  if (s < QUARTER) { const a = s / r; out[0] = -half + r - Math.cos(a) * r; out[1] = near - r + Math.sin(a) * r; return a; }
  s -= QUARTER;
  if (s < SX) { out[0] = -half + r + s; out[1] = near; return Math.PI / 2; }
  s -= SX;
  const a = s / r;
  out[0] = half - r + Math.sin(a) * r;
  out[1] = near - r + Math.cos(a) * r;
  return Math.PI / 2 + a;
}

/* ── the dump truck ───────────────────────────────────────────────── */

/** The truck: how long, how wide, how high its cab is, how long its bed is and how high the bed's floor and sides are. */
export const TRUCK = { long: 0.72, wide: 0.32, cab: 0.3, bed: 0.44, floor: 0.13, side: 0.1 } as const;

/** Where the truck stands to be loaded (left-hand side) and to tip (right-hand side): the z of its middle. */
export const LOAD_Z = -4.5;
export const TIP_Z = -4.3;
/** How far along the road those two places are. */
export const TIP_D = ROAD.near - ROAD.r - TIP_Z;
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
 * forward of the middle), and how far behind the middle its tail goes.
 */
export const DIGGER = { x: -3.68, z: -4.5, boom: 0.42, stick: 0.3, hingeY: 0.3, hingeZ: 0.08, tail: 0.2 } as const;
/** The heap it digs from, toward the player, and the heap it tips on while the truck is away, beyond it: [z, how wide across, how high]. */
export const HEAP_FROM = { z: DIGGER.z + 0.74, r: 0.29, high: 0.24 } as const;
export const HEAP_TO = { z: DIGGER.z - 0.66, r: 0.25, high: 0.2 } as const;

/** One bucket: dig, lift, swing, tip, swing back. Twelve to a lap, so the last two are the truck's. */
export const SCOOP_SECONDS = 7.5;
export const SCOOPS = LAP_SECONDS / SCOOP_SECONDS;
/** The seconds into a bucket at which each thing happens. */
export const SCOOP = { dug: 1.7, lifted: 2.5, swung: 4.0, tipped: 4.9, back: 5.3, home: 6.9 } as const;

/** Whether the bucket being filled at `t` is for the truck: the truck has pulled up and will still be there when it is tipped. */
export function forTruck(t: number): boolean {
  const s = wrap(t, LAP_SECONDS);
  const from = Math.floor(s / SCOOP_SECONDS) * SCOOP_SECONDS;
  return from + 0.01 >= WHEN.load;
}

/** The four ways the arm is held, each as [boom raised, stick folded, bucket curled]: reaching into the heap, the bucket drawn through it, carrying, and tipping. */
const DIG: readonly number[] = [0.33, 1.32, 0.5];
const DUG: readonly number[] = [0.4, 1.5, 1.45];
const CARRY: readonly number[] = [1.0, 1.62, 1.45];
const TIP: readonly number[] = [0.98, 1.5, -0.25];

/**
 * How the excavator stands at `t`, written into `out` as [how far its
 * house is turned from facing the player (it turns toward the road),
 * how far the boom is raised, how far the stick is folded under it, how
 * far the bucket is curled, how full the bucket is 0..1]. Angles in
 * radians. Allocates nothing.
 */
export function diggerAt(t: number, out: [number, number, number, number, number]): typeof out {
  const s = wrap(t, SCOOP_SECONDS);
  // A quarter turn to the truck, a half turn to the far heap.
  const swingTo = forTruck(t) ? Math.PI / 2 : Math.PI;
  let a: readonly number[] = DIG;
  let b: readonly number[] = DUG;
  let k = 0;
  let swing = 0;
  let full = 0;
  if (s < SCOOP.dug) { a = DIG; b = DUG; k = ease(s / SCOOP.dug); full = ease((s - 0.7) / 0.9); }
  else if (s < SCOOP.lifted) { a = DUG; b = CARRY; k = ease((s - SCOOP.dug) / (SCOOP.lifted - SCOOP.dug)); full = 1; }
  else if (s < SCOOP.swung) { a = CARRY; b = CARRY; swing = ease((s - SCOOP.lifted) / (SCOOP.swung - SCOOP.lifted)); full = 1; }
  else if (s < SCOOP.tipped) { a = CARRY; b = TIP; k = ease((s - SCOOP.swung) / (SCOOP.tipped - SCOOP.swung)); swing = 1; full = 1 - ease((s - SCOOP.swung - 0.25) / 0.5); }
  else if (s < SCOOP.back) { a = TIP; b = TIP; swing = 1; }
  else if (s < SCOOP.home) { a = TIP; b = CARRY; k = ease((s - SCOOP.back) / 0.8); swing = 1 - ease((s - SCOOP.back) / (SCOOP.home - SCOOP.back)); }
  else { a = CARRY; b = DIG; k = ease((s - SCOOP.home) / (SCOOP_SECONDS - SCOOP.home)); }
  out[0] = swing * swingTo;
  out[1] = lerp(a[0], b[0], k);
  out[2] = lerp(a[1], b[1], k);
  out[3] = lerp(a[2], b[2], k);
  out[4] = full;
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
export const FLAGGER = { x: 3.66, z: -2.75, scale: 1.75 } as const;
/** A worker before scaling: how wide across the shoulders, how tall to the top of the hat. */
export const WORKER = { width: 0.2, height: 0.5, shoulderX: 0.085, shoulderY: 0.33, arm: 0.2 } as const;

/** The seconds into a lap at which the truck passes the worker, on its way up to the grate. */
export const FLAG_PASS = (ROAD.near - ROAD.r - FLAGGER.z + ROAD_LENGTH - LOAD_D) / TRUCK_SPEED + RAMP_SECONDS / 2;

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
export const CRANE = { mast: 0.86, jib: 1.02, counter: 0.36, trolley: 0.74, drop: 0.5 } as const;
/** The jib points between these two ways (radians, 0 is straight out to the left, a quarter turn is straight away from the player) and takes this long to go there and back. */
export const SLEW = { from: -0.12, to: 1.36, seconds: 46 } as const;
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
    [side * (ROAD.half + TRUCK.wide / 2), ROAD.near - ROAD.r, TRUCK.cab],
    [side * (ROAD.half + TRUCK.wide / 2), 0, TRUCK.cab],
    [side * (ROAD.half + TRUCK.wide / 2), ROAD.far + ROAD.r, TRUCK.cab],
    [side * (ROAD.half - ROAD.r), ROAD.near + TRUCK.wide / 2, TRUCK.cab],
    [side * (ROAD.half - ROAD.r), ROAD.far - TRUCK.wide / 2, TRUCK.cab],
  ] as [number, number, number][]),
  [DIGGER.x - DIGGER.tail, DIGGER.z, 0.42],
  [DIGGER.x, DIGGER.z, 0.8],
  [FLAGGER.x + (WORKER.width / 2) * FLAGGER.scale, FLAGGER.z, WORKER.height * FLAGGER.scale],
];
