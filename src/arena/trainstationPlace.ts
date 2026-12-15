import * as THREE from 'three';

/*
  Where things are at the Train Station (a coin-shop battlefield, built
  14 Dec 2026), and when they move, written down once so the board's own
  pieces (trainstationBoard.tsx), its life (trainstationLife.tsx) and its
  tests (tests/trainstation.test.ts) cannot disagree about it.

  The tray is the station's platform. The camera looks almost straight
  down, so the strips beside the walls are narrow: an iPhone 15 shows
  the ground to x 3.98 at the middle of the board and only 3.66 at the
  near end, and the wall's own top hides it out to about x 3.0. What is
  left is one lane, and on this board the lane IS the railway: a single
  line on sleepers and ballast all the way round the tray. A little
  steam train goes round it, slows into the station in front of the
  player, stands there a while and pulls out again. Behind the ticket
  office (the jail) it is out of sight for a moment.

  So nothing stands in the strips. What stands still is on the grass
  outside the line (and only in the far half, where a phone shows
  enough grass to stand on), in the band beyond the ticket office, or
  on the walls.
*/

/** Deterministic 0..1 from a number and a channel. Never the random function: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

const ease = (k: number) => {
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return c * c * (3 - 2 * c);
};

const turn = (t: number, len: number) => {
  const s = t % len;
  return s < 0 ? s + len : s;
};

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/* ── the line ─────────────────────────────────────────────────────── */

/** The middle of the line: a rounded rectangle round the tray (boardLife.tsx, track). */
export const TRACK = {
  /** The side straights, at x plus and minus this. */
  half: 3.15,
  /** The back straight, behind the ticket office. */
  zFar: -7.5,
  /** The front straight, between the near wall and the pads: the station stop. */
  zNear: 5.53,
  /** The corners. */
  r: 0.75,
  /** Half the width of the bed of ballast. */
  halfWidth: 0.27,
  /** Half the distance between the two rails. */
  gauge: 0.115,
  /** How far apart the sleepers lie. */
  sleeper: 0.19,
} as const;

/** How long the middle line of the track is. */
export const TRACK_LENGTH =
  2 * (2 * (TRACK.half - TRACK.r)) + 2 * (TRACK.zNear - TRACK.zFar - 2 * TRACK.r) + 2 * Math.PI * TRACK.r;

/**
 * A point on the line, `u` of the way round (0..1), `offset` out from
 * its middle. Returns the heading (the yaw a thing whose nose is +z
 * needs to face along it). Starts at the near end of the right-hand
 * straight and goes toward the far end, then across the back, up the
 * left toward the player and across the front. The same sum as
 * boardLife's `track`, kept here so the line that is DRAWN and the line
 * that is DRIVEN are one sum.
 */
export function trackAt(u: number, out: THREE.Vector3, offset = 0): number {
  const { half, zFar, zNear, r } = TRACK;
  const sx = 2 * (half - r);
  const sz = zNear - zFar - 2 * r;
  const q = (Math.PI / 2) * r;
  let d = (((u % 1) + 1) % 1) * TRACK_LENGTH;
  const R = r + offset;
  // Right side, toward the far end.
  if (d < sz) { out.set(half + offset, 0, zNear - r - d); return Math.PI; }
  d -= sz;
  if (d < q) { const a = d / r; out.set(half - r + Math.cos(a) * R, 0, zFar + r - Math.sin(a) * R); return Math.PI + a; }
  d -= q;
  // The back, toward -x.
  if (d < sx) { out.set(half - r - d, 0, zFar - offset); return -Math.PI / 2; }
  d -= sx;
  if (d < q) { const a = d / r; out.set(-half + r - Math.sin(a) * R, 0, zFar + r - Math.cos(a) * R); return -Math.PI / 2 + a; }
  d -= q;
  // Left side, toward the player.
  if (d < sz) { out.set(-half - offset, 0, zFar + r + d); return 0; }
  d -= sz;
  if (d < q) { const a = d / r; out.set(-half + r - Math.cos(a) * R, 0, zNear - r + Math.sin(a) * R); return a; }
  d -= q;
  // The front, toward +x.
  if (d < sx) { out.set(-half + r + d, 0, zNear + offset); return Math.PI / 2; }
  d -= sx;
  const a = d / r;
  out.set(half - r + Math.sin(a) * R, 0, zNear - r + Math.cos(a) * R);
  return Math.PI / 2 + a;
}

/** How far round the line (as a distance) the left-hand straight begins, and the front straight. */
const LEFT_FROM = (TRACK.zNear - TRACK.zFar - 2 * TRACK.r) + 2 * ((Math.PI / 2) * TRACK.r) + 2 * (TRACK.half - TRACK.r);
const FRONT_FROM = LEFT_FROM + (TRACK.zNear - TRACK.zFar - 2 * TRACK.r) + (Math.PI / 2) * TRACK.r;

/** How far up the board the road crosses the line on the left, and the gate in the platform's fence stands on both sides. */
const CROSSING_Z = -3.62;

/* ── the train ────────────────────────────────────────────────────── */

/** The engine before it is scaled: how long, how wide, how tall to the top of its chimney. */
export const ENGINE = { length: 0.74, width: 0.34, height: 0.42, chimneyZ: 0.235, chimneyTop: 0.42 } as const;
/** A carriage: how long, how wide, how tall. */
export const CARRIAGE = { length: 0.54, width: 0.32, height: 0.3 } as const;
/** The gap between one vehicle and the next, where the coupling is. */
export const COUPLING = 0.07;

/**
 * What the engine pulls, in order: a coach, an open wagon with the
 * luggage in it, and the guard's van. Each is painted its own color,
 * and none of them is a color a dice face has: a carriage is about the
 * size of a dice.
 */
export const CARRIAGES: readonly { kind: 'coach' | 'wagon' | 'van'; body: string; roof: string }[] = [
  { kind: 'coach', body: '#93394a', roof: '#b9586a' },
  { kind: 'wagon', body: '#5b7fa6', roof: '#86a6cc' },
  { kind: 'van', body: '#c9973f', roof: '#e2b862' },
];
/** What the engine is painted: its boiler, and the cream of its cab roof. */
export const ENGINE_PAINT = { body: '#2a8a64', roof: '#f6eed6', brass: '#d6ac4c', black: '#2a2c30', beam: '#b8503c' } as const;

/** How many vehicles there are, the engine counted. */
export const VEHICLES = 1 + CARRIAGES.length;
/** From buffer to buffer. */
export const TRAIN_LENGTH = ENGINE.length + CARRIAGES.length * (COUPLING + CARRIAGE.length);

/** How long vehicle `i` is (0 is the engine). */
export const vehicleLength = (i: number) => (i === 0 ? ENGINE.length : CARRIAGE.length);
/** How far behind the middle of the engine the middle of vehicle `i` is, along the line. */
export function vehicleBehind(i: number): number {
  if (i === 0) return 0;
  return ENGINE.length / 2 + COUPLING + CARRIAGE.length / 2 + (i - 1) * (CARRIAGE.length + COUPLING);
}
/** How far apart a vehicle's two sets of wheels are, as a part of its length: it is steered by both. */
export const WHEELBASE = 0.62;

/**
 * One lap in seconds: it stands at the station, pulls away, runs up the
 * right-hand side, slows into the halt and stands there, pulls away
 * again, runs round behind the ticket office and down the left, and
 * slows into the station again. (Two stops since 15 Dec 2026, when
 * David asked for people getting on and off "at each station".)
 */
export const LAP_SECONDS = 60;
/** How long it stands at the station, and at the halt. */
export const DWELL_SECONDS = 8;
export const HALT_SECONDS = 6;
/** How long it takes to get up to its pace, and to slow from it. */
export const RAMP_SECONDS = 5;
/** Its pace once it is away, in units a second: two stops a lap, and a start and a slowing for each. */
export const PACE = TRACK_LENGTH / (LAP_SECONDS - DWELL_SECONDS - HALT_SECONDS - 2 * RAMP_SECONDS);

/**
 * Where the middle of the engine stands when the train is in the
 * station: on the front straight, with the whole train centered in
 * front of the player.
 */
export const STOP = { x: TRAIN_LENGTH / 2 - ENGINE.length / 2, z: TRACK.zNear } as const;
const STOP_AT = FRONT_FROM + (STOP.x + TRACK.half - TRACK.r);

/**
 * Where the middle of the coach stands at the halt. The platform is the
 * wall top, a good way above the rails, and the camera is over the
 * near end of the board, so the gate in the fence (at CROSSING_Z, the
 * gap the right-hand wall has opposite the road's side gate) is DRAWN
 * further up the screen than the ground beside it: this is the place on
 * the line that a phone draws beside that gate. A test projects both.
 */
export const HALT_DOOR = -4.27;
/**
 * The halt: where the middle of the engine stands at the second stop,
 * on the right-hand straight, with the middle of the coach at the gate
 * in the platform's fence as a phone draws it.
 */
export const HALT = { x: TRACK.half, z: HALT_DOOR - (ENGINE.length / 2 + COUPLING + CARRIAGE.length / 2) } as const;
/** The right-hand straight is where the line starts, so the halt is this far round it. */
const HALT_AT = TRACK.zNear - TRACK.r - HALT.z;
/** How far it is from the station to the halt, and how long each run takes: a start, a steady pace, a slowing. */
export const TO_HALT = TRACK_LENGTH - STOP_AT + HALT_AT;
const RUN_1 = TO_HALT / PACE + RAMP_SECONDS;
const RUN_2 = (TRACK_LENGTH - TO_HALT) / PACE + RAMP_SECONDS;
/** How many seconds after stopping at the station it stops at the halt. */
export const HALT_FROM = DWELL_SECONDS + RUN_1;

/** How far it has gone `s` seconds into a run of `dist` from one stop to the next: its speed eases up from nothing and eases back down to nothing. */
function runGone(s: number, dist: number): number {
  const ramp = PACE * RAMP_SECONDS;
  const whole = dist / PACE + RAMP_SECONDS;
  if (s < RAMP_SECONDS) {
    const k = s / RAMP_SECONDS;
    return ramp * (k * k * k - (k * k * k * k) / 2);
  }
  if (s < whole - RAMP_SECONDS) return ramp / 2 + PACE * (s - RAMP_SECONDS);
  const k = Math.max(0, (whole - s) / RAMP_SECONDS);
  return dist - ramp * (k * k * k - (k * k * k * k) / 2);
}

/** How fast it is going `s` seconds into a run of `dist`, 0..1. */
function runPace(s: number, dist: number): number {
  const whole = dist / PACE + RAMP_SECONDS;
  if (s < RAMP_SECONDS) return ease(s / RAMP_SECONDS);
  if (s < whole - RAMP_SECONDS) return 1;
  return ease((whole - s) / RAMP_SECONDS);
}

/**
 * How far the train has gone since it last stood at the station, `s`
 * seconds after it stopped there. It stands, runs to the halt, stands
 * there, and runs on round: it never jumps.
 */
export function goneAt(s: number): number {
  if (s < DWELL_SECONDS) return 0;
  if (s < HALT_FROM) return runGone(s - DWELL_SECONDS, TO_HALT);
  if (s < HALT_FROM + HALT_SECONDS) return TO_HALT;
  return TO_HALT + runGone(s - HALT_FROM - HALT_SECONDS, TRACK_LENGTH - TO_HALT);
}

/**
 * The first frame: the train is half way up the left-hand straight on
 * its way to the station, where the player can see it at once, with
 * the crossing gate down behind it.
 */
const FIRST_Z = -1.4;
const FIRST_GONE = TRACK_LENGTH - (STOP_AT - (LEFT_FROM + (FIRST_Z - (TRACK.zFar + TRACK.r))));
export const FIRST_SECONDS = HALT_FROM + HALT_SECONDS + RAMP_SECONDS + (FIRST_GONE - TO_HALT - (PACE * RAMP_SECONDS) / 2) / PACE;

/** How many seconds it is since the train last stopped at the station, at `t`. */
export function sinceStop(t: number): number {
  return turn(t + FIRST_SECONDS, LAP_SECONDS);
}

/** Where the middle of the engine is on the line at `t` seconds, as a distance round it from the start of the line. */
export function headAt(t: number): number {
  const d = STOP_AT + goneAt(sinceStop(t));
  return d >= TRACK_LENGTH ? d - TRACK_LENGTH : d;
}

/** How fast the train is going at `t`, 0 (standing) to 1 (its full pace). */
export function paceAt(t: number): number {
  const s = sinceStop(t);
  if (s < DWELL_SECONDS) return 0;
  if (s < HALT_FROM) return runPace(s - DWELL_SECONDS, TO_HALT);
  if (s < HALT_FROM + HALT_SECONDS) return 0;
  return runPace(s - HALT_FROM - HALT_SECONDS, TRACK_LENGTH - TO_HALT);
}

/** How many seconds it is since the train last stopped at the halt, at `t`. */
export function sinceHalt(t: number): number {
  return turn(sinceStop(t) - HALT_FROM, LAP_SECONDS);
}

/* ── the steam ────────────────────────────────────────────────────── */

/** Puffs from the chimney: how many are in the air, how long one lasts, how high it rises. */
export const PUFFS = 7;
export const PUFF_SECONDS = 3.0;
export const PUFF_RISE = 0.34;
/** How old puff `i` is at `t`, 0 (just out of the chimney) to 1 (gone). No two leave together. */
export function puffAt(t: number, i: number): number {
  return turn(t / PUFF_SECONDS + i / PUFFS, 1);
}
/** How big a puff is `k` of the way through its life, 0..1: it swells out of the chimney and thins away. Never appears or goes at once. */
export function puffSize(k: number): number {
  return ease(k / 0.22) * (1 - ease((k - 0.4) / 0.6));
}

/* ── the level crossing ───────────────────────────────────────────── */

/**
 * The level crossing: a little road from the edge of the picture to the
 * station's side gate, across the left-hand line. `x` is where the gate
 * post stands, outside the line.
 */
export const CROSSING = { z: CROSSING_Z, roadHalf: 0.36, postX: -(TRACK.half + TRACK.halfWidth + 0.2), arm: 0.74 } as const;
const CROSSING_AT = LEFT_FROM + (CROSSING.z - (TRACK.zFar + TRACK.r));
/** How far off the engine is when the gate starts down, and by when it is right down. */
export const GATE_WARN = 3.4;
export const GATE_SHUT = 1.9;
/** How long after the guard's van has gone by the gate waits, and how far on the train is by the time it is right up. */
export const GATE_WAIT = 0.45;
export const GATE_OPEN = 1.7;

/** How far down the crossing gate is at `t`, 0 (straight up) to 1 (down across the road). */
export function gateAt(t: number): number {
  let ahead = CROSSING_AT - headAt(t);
  if (ahead < 0) ahead += TRACK_LENGTH;
  // Coming: down in good time before the engine is there.
  if (ahead < GATE_WARN) return ease((GATE_WARN - ahead) / (GATE_WARN - GATE_SHUT));
  // Going by, and gone: it stays down until the last buffer is clear, then goes up.
  const past = TRACK_LENGTH - ahead - (TRAIN_LENGTH - ENGINE.length / 2) - GATE_WAIT;
  if (past < GATE_OPEN) return 1 - ease(past / GATE_OPEN);
  return 0;
}

/** How bright warning lamp `i` (0 or 1) of the crossing is at `t`, 0..1: they take turns while the gate is down, slowly, and are dark when it is up. */
export function crossingLampAt(t: number, i: number): number {
  return gateAt(t) * (0.5 + 0.5 * Math.sin(t * 3.6 + i * Math.PI));
}

/* ── the signal ───────────────────────────────────────────────────── */

/** How far the semaphore's arm is raised when the line is clear, in radians. */
export const SIGNAL_RAISE = 0.85;
/** How long before the train leaves the arm goes up, and how long after it has left the arm drops. */
export const SIGNAL_BEFORE = 2.6;
export const SIGNAL_AFTER = 9;

/** How far the semaphore is raised at `t`, 0 (level: stop) to 1 (up: the line is clear). */
export function signalAt(t: number): number {
  const s = sinceStop(t);
  const up = ease((s - (DWELL_SECONDS - SIGNAL_BEFORE)) / 1.3);
  const down = ease((s - (DWELL_SECONDS + SIGNAL_AFTER)) / 1.3);
  return up - down;
}

/* ── the station master ───────────────────────────────────────────── */

/** The top of the fence's coping on the wall, where the station master stands. */
export const WALL_TOP = 1.4 + 0.05;
/** The station master, on the near wall's coping, looking out at the train. */
export const MASTER = { x: 0.46, y: WALL_TOP, z: 4.85 } as const;
export const MASTER_SCALE = 1.4;
/** How long before the train leaves he raises the flag, and how long after. */
export const FLAG_BEFORE = 3.6;
export const FLAG_AFTER = 2.2;

/** How far up the station master's flag is at `t`, 0 (held down at his side) to 1 (right up). */
export function flagLiftAt(t: number): number {
  const s = sinceStop(t);
  return ease((s - (DWELL_SECONDS - FLAG_BEFORE)) / 0.9) - ease((s - (DWELL_SECONDS + FLAG_AFTER)) / 1.1);
}
/** How far the raised flag is swung at `t`, -1..1: nothing while it is down. */
export function flagWaveAt(t: number): number {
  return flagLiftAt(t) * Math.sin(t * 2.7);
}

/* ── the passengers ───────────────────────────────────────────────── */

/**
 * People get off and on wherever the train stops (David, 15 Dec 2026:
 * "there should be people boarding and getting off at each station").
 *
 * The platform is the wall top, inside its fence. At each stop there is
 * a gate in the fence where the coach's door comes to rest, and a
 * little waiting shelter on the coping. The ones going wait by the
 * gate: they came out of the shelter in good time before the train.
 * When it has stopped, the ones arriving step out of the coach through
 * the gate and walk along the platform into the shelter (the way out is
 * through it); then the ones waiting walk to the gate and step down
 * into the coach. All of them are back inside the fence, or inside the
 * coach, well before the train moves.
 *
 * A place on the platform is written (a, o): `a` along the wall, `o`
 * out from the middle of the wall top toward the line.
 */
export interface Platform {
  /** Which wall top it is: the near one (a is x, out is +z) or the right-hand one (a is z, out is +x). */
  wall: 'near' | 'right';
  /** Where the gate in the fence is, along the wall. */
  gate: number;
  /** The shelter: its middle, how long it is, and which way along the wall its open end faces (+1 or -1). */
  shelter: number;
  shelterLength: number;
  open: 1 | -1;
  /** The line people walk along the platform; how far out the inside of the standing coach is, and where along the wall its door is (as the ground lies, which is not quite as it is drawn: see HALT_DOOR). */
  lane: number;
  coach: number;
  door: number;
  /** Where each one who is going waits: [a, o], the first to arrive first. */
  spots: readonly (readonly [number, number])[];
  /** How many get off. */
  off: number;
  /** How long the train stands here, and how long after it stops the first of those waiting sets off for the gate, and the gap to the next. */
  dwell: number;
  boardFrom: number;
  boardGap: number;
}

/** The middle of the near wall's top and of the right-hand wall's, and how wide a wall top is. */
export const WALL_MID = { z: 4.85, x: 2.55, width: 0.5 } as const;

export const PLATFORMS: readonly Platform[] = [
  // The station: the near wall, the train standing in front of the player. The coach's middle is at x 0.2.
  {
    wall: 'near', gate: 0.14, shelter: -1.08, shelterLength: 0.34, open: 1, lane: 0.09, coach: 0.64, door: 0.15,
    spots: [[-0.36, -0.14], [-0.58, -0.14], [-0.8, -0.14]], off: 3, dwell: DWELL_SECONDS, boardFrom: 3.4, boardGap: 0.5,
  },
  // The halt: the right-hand wall toward its far end, by the bench and the lamp there. The coach's middle is at the fence's gate.
  {
    wall: 'right', gate: CROSSING_Z + 0.1, shelter: -2.4, shelterLength: 0.38, open: -1, lane: -0.1, coach: 0.56, door: HALT_DOOR + 0.1,
    spots: [[-3.8, -0.12], [-2.92, 0.11]], off: 2, dwell: HALT_SECONDS, boardFrom: 2.2, boardGap: 0.8,
  },
];

/** How fast they walk, how long a step out of or into the coach takes, the gap between one getting off and the next, and how long before the train stops the first of those going comes out to wait. */
export const PEOPLE = {
  pace: 0.7,
  step: 0.7,
  offFrom: 0.5,
  offGap: 0.7,
  arrive: 17,
  arriveGap: 1.6,
  /** How big one is drawn beside the station master's own build, and how far across the shoulders that makes it. */
  scale: 1.0,
  width: 0.25,
  /** How small one is as it goes in under the coach's roof, and how high the coach's floor is above the grass. */
  small: 0.35,
  floor: 0.13,
} as const;

/** Everybody: which platform, getting on or off, and which of them in turn. The same people every lap. */
export const PASSENGERS: readonly { platform: number; on: boolean; k: number }[] = PLATFORMS.flatMap((p, platform) => [
  ...p.spots.map((_, k) => ({ platform, on: true, k })),
  ...Array.from({ length: p.off }, (_, k) => ({ platform, on: false, k })),
]);

/** A coat for each of them, none of them a dice face's color, and whether they carry a case. */
export const COATS: readonly string[] = ['#7f93b0', '#b08a66', '#93a878', '#b79ab0', '#d0b67c', '#6f7a8c', '#c08f84', '#84aeb2', '#d8ccb0', '#8f76a0'];
export const HAS_CASE: readonly boolean[] = PASSENGERS.map((_, i) => jit(i, 31) < 0.55 || i % 4 === 0);

/**
 * One passenger at one moment, written by `passengerPose` into this one
 * record: where it stands, which way it faces, how big it is drawn (0
 * is not at all: it is inside the coach or the shelter), and whether it
 * is walking.
 */
export const PASSENGER_POSE = { x: 0, y: 0, z: 0, heading: 0, size: 0, walking: false, a: 0, o: 0 };

/** The way being walked: up to four places [a, o], and how many. */
const WAY = new Float64Array(8);
let wayN = 0;
function via(a: number, o: number) {
  WAY[wayN * 2] = a; WAY[wayN * 2 + 1] = o; wayN++;
}
/** How long the way laid out is. */
function wayLength(): number {
  let L = 0;
  for (let i = 0; i + 1 < wayN; i++) L += Math.hypot(WAY[i * 2 + 2] - WAY[i * 2], WAY[i * 2 + 3] - WAY[i * 2 + 1]);
  return L;
}
/** Puts the pose `d` along the way laid out, facing the way it goes. */
function onWay(d: number, pose: typeof PASSENGER_POSE) {
  let i = 0;
  let rest = Math.max(0, d);
  for (; i + 2 < wayN; i++) {
    const L = Math.hypot(WAY[i * 2 + 2] - WAY[i * 2], WAY[i * 2 + 3] - WAY[i * 2 + 1]);
    if (rest <= L) break;
    rest -= L;
  }
  const da = WAY[i * 2 + 2] - WAY[i * 2];
  const dout = WAY[i * 2 + 3] - WAY[i * 2 + 1];
  const L = Math.hypot(da, dout) || 1;
  const k = Math.min(1, rest / L);
  pose.a = WAY[i * 2] + da * k;
  pose.o = WAY[i * 2 + 1] + dout * k;
  // Kept in the wall's own terms here; passengerPose turns it to the world.
  pose.heading = Math.atan2(da, dout);
}

/** Seconds since the train stopped at platform `p`, at `t`. */
export function sincePlatform(p: number, t: number): number {
  return p === 0 ? sinceStop(t) : sinceHalt(t);
}

/** When the `k`th of those getting off at `p` steps out, and when the `k`th of those waiting sets off for the gate, in seconds after the train stops. */
export const offAt = (k: number) => PEOPLE.offFrom + k * PEOPLE.offGap;
export const onAt = (p: number, k: number) => PLATFORMS[p].boardFrom + k * PLATFORMS[p].boardGap;

/** Where passenger `i` is and what it is doing at `t` seconds: writes PASSENGER_POSE and returns it. */
export function passengerPose(i: number, t: number): typeof PASSENGER_POSE {
  const pose = PASSENGER_POSE;
  const who = PASSENGERS[i];
  const p = PLATFORMS[who.platform];
  const s = sincePlatform(who.platform, t);
  const door = p.shelter + (p.open * p.shelterLength) / 2;
  const inside = p.shelter - p.open * 0.04;
  let y = WALL_TOP;
  let facingOut = false;
  pose.size = 1; pose.walking = false;
  wayN = 0;
  if (who.on) {
    const spot = p.spots[who.k];
    // The time since this one came out of the shelter to wait.
    const u = turn(s + PEOPLE.arrive - who.k * PEOPLE.arriveGap, LAP_SECONDS);
    const go = onAt(who.platform, who.k) + PEOPLE.arrive - who.k * PEOPLE.arriveGap;
    if (u < go) {
      // Out of the shelter, along the platform to its place, and a step aside to wait there.
      via(inside, p.lane); via(door, p.lane); via(spot[0], p.lane); via(spot[0], spot[1]);
      const d = u * PEOPLE.pace;
      onWay(d, pose);
      if (d >= wayLength()) facingOut = true;
      else pose.walking = true;
    } else {
      // To the gate, and a step down into the coach.
      via(spot[0], spot[1]); via(spot[0], p.lane); via(p.gate, p.lane);
      const L = wayLength();
      const d = (u - go) * PEOPLE.pace;
      onWay(d, pose);
      pose.walking = true;
      if (d >= L) {
        const k = (d - L) / (PEOPLE.pace * PEOPLE.step);
        if (k >= 1) pose.size = 0;
        else {
          const e = ease(k);
          pose.a = p.gate + (p.door - p.gate) * e;
          pose.o = p.lane + (p.coach - p.lane) * e;
          y = WALL_TOP + (GROUND + PEOPLE.floor - WALL_TOP) * e * e;
          pose.size = 1 - (1 - PEOPLE.small) * e * e;
          facingOut = true;
        }
      }
    }
  } else {
    const u = s - offAt(who.k);
    if (u < 0) pose.size = 0;
    else if (u < PEOPLE.step) {
      // Up out of the coach, through the gate.
      const e = ease(1 - u / PEOPLE.step);
      pose.a = p.gate + (p.door - p.gate) * e;
      pose.o = p.lane + (p.coach - p.lane) * e;
      pose.heading = Math.PI;
      y = WALL_TOP + (GROUND + PEOPLE.floor - WALL_TOP) * e * e;
      pose.size = 1 - (1 - PEOPLE.small) * e * e;
      pose.walking = true;
    } else {
      // Along the platform and into the shelter: the way out.
      via(p.gate, p.lane); via(door, p.lane); via(inside, p.lane);
      const d = (u - PEOPLE.step) * PEOPLE.pace;
      onWay(d, pose);
      pose.walking = true;
      if (d >= wayLength()) pose.size = 0;
    }
  }
  if (pose.size === 0) {
    // Not drawn: kept under the shelter's roof, where nothing of it could show.
    pose.a = inside; pose.o = p.lane; pose.walking = false; facingOut = true;
  }
  // From the wall's own terms to the world's. Facing out is facing the line.
  const turnOut = facingOut ? 0 : pose.heading;
  if (p.wall === 'near') {
    pose.x = pose.a; pose.z = WALL_MID.z + pose.o;
    pose.heading = facingOut ? 0 : Math.atan2(Math.sin(turnOut), Math.cos(turnOut));
  } else {
    pose.x = WALL_MID.x + pose.o; pose.z = pose.a;
    pose.heading = facingOut ? Math.PI / 2 : Math.atan2(Math.cos(turnOut), Math.sin(turnOut));
  }
  pose.y = y;
  return pose;
}

/* ── the corners ──────────────────────────────────────────────────── */

/** The semaphore on the signal box, on the far left corner: where its arm is pivoted, from the corner of the wall, and how long the arm is. */
export const SEMAPHORE = { x: -0.42, y: 2.62, z: 0.2, arm: 0.5 } as const;

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: the outside of the train at its widest, round the lap,
 * each with how high the thing there stands.
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  [TRACK.half + ENGINE.width / 2, TRACK.zNear - TRACK.r, ENGINE.height],
  [-TRACK.half - ENGINE.width / 2, TRACK.zNear - TRACK.r, ENGINE.height],
  [TRACK.half + ENGINE.width / 2, 0, ENGINE.height],
  [-TRACK.half - ENGINE.width / 2, 0, ENGINE.height],
  [TRACK.half + ENGINE.width / 2, TRACK.zFar + TRACK.r, ENGINE.height],
  [-TRACK.half - ENGINE.width / 2, TRACK.zFar + TRACK.r, ENGINE.height],
  [TRACK.half - TRACK.r, TRACK.zNear + ENGINE.width / 2, ENGINE.height],
  [-TRACK.half + TRACK.r, TRACK.zNear + ENGINE.width / 2, ENGINE.height],
  [CROSSING.postX, CROSSING.z + CROSSING.roadHalf + 0.1, 0.9],
  [MASTER.x, MASTER.z + 0.5, MASTER.y + 0.75 * MASTER_SCALE],
];
