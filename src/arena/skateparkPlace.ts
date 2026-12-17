/*
  Where things are at the Skate Park (a coin-shop battlefield, built 14
  Dec 2026), and when they move, written down once so the board's own
  pieces (skateparkBoard.tsx), its life (skateparkLife.tsx) and its
  tests (tests/skatepark.test.ts) cannot disagree about it.

  The board is the park's smooth concrete floor. The camera looks almost
  straight down, so the strips beside the walls are narrow: an iPhone 15
  shows the ground to x 3.98 at the middle of the board and only 3.66 at
  the near end, and the wall's own top hides the ground out to about
  x 3.04: what can be seen of a strip, kept inside 93 parts in a
  hundred of the frame (review, 14 Dec 2026), is half a unit wide.
  Everything that stands in one is small, stands on one line down it, and is drawn to be read from above: a
  skater is a helmet, two shoulders, two arms held out and a board.

  Everybody who rides goes at a pace of their own, and nobody at one
  speed (David, 15 Dec 2026: "The skaters should be each of different
  speeds and go faster and slower depending on where they are on their
  equipment"). The kid on the mini ramp is quickest through the flat
  and slows to a stall at the top of each curve, the way a swing does;
  the kid at the ledge rides in fast and the rail's drag slows the
  slide; the kid on the scooter surges after every push and eases until
  the next. Each run is written down once as a table (`paceTable`) when
  this file loads, and read on the tick.

  And everybody rides ON what they ride (David, the same day: "The
  skaters will overlap with the equipment they are riding on"): the
  ramp skater's four wheels are on the ramp's curve wherever the board
  is (`rampRide`), and the ledge skater's board is clear of the ledge
  until it is over it, then down on the rail (`grindHeight`).
*/

/** Deterministic 0..1 from a number and a channel. Never the random function: the park is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/** The line down the middle of each strip that things stand on. */
export const STRIP_X = 3.26;

const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
export const ease = (k: number) => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};

/* ── how big people are ───────────────────────────────────────────── */

/** A kid before scaling: how wide across the held-out arms, how long the board, how tall to the top of the helmet. */
export const KID = { span: 0.48, board: 0.4, height: 0.5 } as const;
/** How big the kids are drawn: a strip shows a phone under a unit of ground, so they are bigger than the benches would make them. */
export const KID_SCALE = 2.0;
/**
 * A skateboard before scaling, as skateparkBoard.tsx's `boardParts`
 * draws it right way up: how far each axle is from its middle, how big
 * a wheel is and how far out to the side its middle, how high the
 * underside of the deck is from the ground, half the deck's length
 * (round ends and all) and half its width.
 */
export const BOARD = { axle: 0.13, wheel: 0.024, wheelOut: 0.058, wheelWide: 0.013, under: 0.043, half: 0.2, wide: 0.05 } as const;

/* ── pace: how fast a rider goes depends on where they are ────────── */

/** How many equal steps of time a run one way is written down in. */
export const PACE_STEPS = 256;
const PACE_FINE = 4096;

/**
 * A run one way, written down once: given how fast the rider goes at
 * each place along it (`speedAt`, place 0..1, in any unit, never 0),
 * how far along (0..1) they are after each of PACE_STEPS equal steps of
 * time. Built when this file loads; a tick only reads it.
 */
export function paceTable(speedAt: (place: number) => number): Float32Array {
  const table = new Float32Array(PACE_STEPS + 1);
  let total = 0;
  for (let i = 0; i < PACE_FINE; i++) total += 1 / speedAt((i + 0.5) / PACE_FINE);
  let spent = 0;
  let i = 0;
  for (let j = 1; j < PACE_STEPS; j++) {
    const want = (j / PACE_STEPS) * total;
    while (i < PACE_FINE) {
      const dt = 1 / speedAt((i + 0.5) / PACE_FINE);
      if (spent + dt >= want) {
        table[j] = (i + (want - spent) / dt) / PACE_FINE;
        break;
      }
      spent += dt;
      i++;
    }
  }
  table[PACE_STEPS] = 1;
  return table;
}
/** How far along a written-down run (0..1) the rider is `k` (0..1) of the way through its time. */
export function paceAt(table: Float32Array, k: number): number {
  const c = clamp01(k) * PACE_STEPS;
  const i = Math.min(PACE_STEPS - 1, Math.floor(c));
  return table[i] + (table[i + 1] - table[i]) * (c - i);
}
/** How far through a there-and-back of `seconds` the clock is at `t`, 0..1: the run out is the first half, and `t` 0 is half way through it. */
function lap(t: number, seconds: number): number {
  const f = (t / seconds + 0.25) % 1;
  return f < 0 ? f + 1 : f;
}
/**
 * There and back, -1..1, once every `seconds`, at the pace written in
 * `table`: out toward +1, and back toward -1 at the same pace turned
 * round (what was met first on the way out is met first on the way
 * back).
 */
export function thereAndBack(table: Float32Array, t: number, seconds: number): number {
  const f = lap(t, seconds);
  return f < 0.5 ? paceAt(table, f * 2) * 2 - 1 : 1 - paceAt(table, (f - 0.5) * 2) * 2;
}
/** Which way a there-and-back is going at `t`: 1 on the way out, -1 on the way back. */
export function goingAt(t: number, seconds: number): number {
  return lap(t, seconds) < 0.5 ? 1 : -1;
}
/**
 * The slowing into a turn and the pulling away from it, 0..1, `d` from
 * the end of a run and over `room` of ground: the speed a thing has
 * that slows steadily to a stop and starts again as steadily, so the
 * turn itself takes a moment and no longer. Never quite 0: a run is
 * written down by how long each place takes.
 */
export function turnPace(d: number, room: number): number {
  return Math.sqrt(0.004 + 0.996 * clamp01(d / room));
}

/* ── the mini ramp, and the skater on it ──────────────────────────── */

/**
 * The mini ramp in the left-hand strip, a little half pipe lying along
 * the strip: where its middle is, how wide, how long the flat bottom is
 * each way from the middle, the radius of the curve at each end, how
 * high the two decks are and how long. (The curve was half a unit in
 * radius until 15 Dec 2026, tighter than the board on it is long: a
 * board cannot sit on a curve like that, and did not.)
 */
export const RAMP = { x: -STRIP_X, z: -2.55, width: 0.6, flat: 0.3, radius: 1.0, deck: 0.4, deckLength: 0.3 } as const;
/** How far along from the middle the curve meets the deck. */
export const RAMP_LIP = RAMP.flat + Math.sqrt(RAMP.radius * RAMP.radius - (RAMP.radius - RAMP.deck) ** 2);
/** Half the whole length of the ramp. */
export const RAMP_HALF = RAMP_LIP + RAMP.deckLength;
/** How far above its own measure the ramp's plywood is drawn, and how far above that a wheel rolls: over the paint and the seams. */
export const RAMP_SKIN = 0.012;
export const RAMP_ROLL = 0.006;
/** The steel coping along each lip: how far above the deck its middle is, and how thick. */
export const COPING = { up: 0.024, r: 0.036 } as const;

/** How high the ramp's riding surface is `s` along from its middle. */
export function rampHeight(s: number): number {
  const a = Math.abs(s);
  if (a <= RAMP.flat) return 0;
  if (a >= RAMP_LIP) return RAMP.deck;
  const d = a - RAMP.flat;
  return RAMP.radius - Math.sqrt(RAMP.radius * RAMP.radius - d * d);
}
/** How steeply it climbs there, as an angle: 0 on the flat, toward upright at the lip. Signed like `s`. */
export function rampPitch(s: number): number {
  const a = Math.abs(s);
  if (a <= RAMP.flat || a >= RAMP_LIP) return 0;
  const d = a - RAMP.flat;
  return (s < 0 ? -1 : 1) * Math.atan2(d, Math.sqrt(RAMP.radius * RAMP.radius - d * d));
}

const WHEEL = BOARD.wheel * KID_SCALE;
const WHEELBASE = BOARD.axle * 2 * KID_SCALE;
/** How high the middle of a wheel is when the wheel stands on the ramp `s` along: the ramp's own curve, a wheel's radius in from it. */
function axleHeight(s: number): number {
  const d = Math.abs(s) - RAMP.flat;
  if (d <= 0) return WHEEL;
  const r = RAMP.radius - WHEEL;
  return RAMP.radius - Math.sqrt(Math.max(0, r * r - d * d));
}
/** Where a board on the ramp is: filled in by `rampRide`, and read straight away. One object, so a tick makes none. */
export const RIDE = { z: 0, y: 0, pitch: 0 };
/**
 * A board on the ramp with the middle of its two axles `c` along from
 * the ramp's middle: where the board's own origin (the middle of it, at
 * the foot of its wheels) is, along and up, and how far it is tipped.
 * Both axles' wheels stand on the ramp, on the flat or the curve or one
 * on each, so the board bridges the hollow and is never in the wood.
 */
export function rampRide(c: number): typeof RIDE {
  let lo = 0;
  let hi = WHEELBASE / 2;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    const dy = axleHeight(c + m) - axleHeight(c - m);
    if (4 * m * m + dy * dy < WHEELBASE * WHEELBASE) lo = m;
    else hi = m;
  }
  const front = axleHeight(c + lo);
  const back = axleHeight(c - lo);
  const pitch = Math.atan2(front - back, 2 * lo);
  RIDE.pitch = pitch;
  RIDE.z = c + WHEEL * Math.sin(pitch);
  RIDE.y = (front + back) / 2 - WHEEL * Math.cos(pitch);
  return RIDE;
}

/** The skater on the mini ramp rolls from one curve to the other and back, never turning round, once in this many seconds. */
export const RAMP_SECONDS = 5.6;
/** How far round each curve, in radians from the flat, the leading wheels get: well short of the coping, so nobody ever leaves the ramp. */
export const RAMP_TOP = 0.7;
/** How far from the ramp's middle the middle of the board gets, then. */
export const RAMP_REACH =
  RAMP.flat +
  ((RAMP.radius - WHEEL) *
    (Math.sin(RAMP_TOP) + Math.sin(RAMP_TOP - 2 * Math.asin(WHEELBASE / (2 * (RAMP.radius - WHEEL)))))) /
    2;
/** How much of the speed through the flat is left at the top of a curve: the stall, a moment of nearly standing still. */
export const RAMP_STALL = 0.05;
const RAMP_TOP_Y = rampRide(RAMP_REACH).y;
/**
 * How fast the ramp skater goes with the board's middle `c` along, 1
 * through the flat: speed from height, as a swing or a marble in a
 * bowl has it. Whatever height the board has gained it has paid for in
 * speed, and gets back on the way down.
 */
export function rampSpeed(c: number): number {
  const up = Math.min(1, Math.max(0, rampRide(c).y / RAMP_TOP_Y));
  return Math.sqrt(RAMP_STALL * RAMP_STALL + (1 - RAMP_STALL * RAMP_STALL) * (1 - up));
}
const RAMP_PACE = paceTable((p) => rampSpeed(RAMP_REACH * (p * 2 - 1)));
/** Where along the ramp the middle of the skater's board is at `t`, from the ramp's middle. */
export function rampAt(t: number): number {
  return RAMP_REACH * thereAndBack(RAMP_PACE, t, RAMP_SECONDS);
}

/* ── the grind ledge, and the skater on it ────────────────────────── */

/**
 * The grind ledge in the right-hand strip: a long low block of concrete
 * with a steel rail along its top. Where its middle is, how long and
 * wide the block, how high its top, how high the rail's top.
 */
export const LEDGE = { x: STRIP_X, z: -1.95, length: 2.3, width: 0.34, top: 0.16, rail: 0.25 } as const;
/** The rail itself: how thick, how far below `LEDGE.rail` its middle runs, how far short of each end of the block it stops. */
export const RAIL = { r: 0.022, down: 0.02, inset: 0.04 } as const;
/** The skater rides from beyond one end of the ledge to beyond the other and back, once in this many seconds. */
export const GRIND_SECONDS = 10.3;
/** How far each way from the ledge's middle the skater goes. */
export const GRIND_REACH = LEDGE.length / 2 + 0.76;
/**
 * The hop on (and, the other way, the hop off): how far short of the
 * ledge's end the board leaves the ground, how far onto the ledge it
 * comes down on the rail, how much higher than a straight climb the
 * top of the hop is, and over how much of the hop the climb is made.
 * The board is higher than the ledge before any of it is over the
 * ledge, and turned across before it is down on the rail.
 */
export const HOP = { out: 0.6, in: 0.3, over: 0.1, climb: 0.3 } as const;
/** How high the foot of the board's wheels is rolling on the ground: on the ledge's slab. */
export const ROLL_Y = 0.006;
/** And sliding the rail: the underside of the deck on the top of the rail, a pair of wheels hanging either side of it. */
export const SLIDE_Y = LEDGE.rail - RAIL.down + RAIL.r - BOARD.under * KID_SCALE + 0.003;

/** How far through the hop on the skater is `s` along from the ledge's middle: 0 rolling on the ground, 1 down on the rail. */
export function hopAt(s: number): number {
  return clamp01((LEDGE.length / 2 + HOP.out - Math.abs(s)) / (HOP.out + HOP.in));
}
/** How far the board is turned across the rail there, 0..1: turned in the air, in the first half of the hop on. */
export function turnedAcross(s: number): number {
  return ease(hopAt(s) / 0.5);
}
/**
 * How high the foot of the grinding skater's board is `s` along: on
 * the ground, up in a small hop over the end of the ledge, down on the
 * rail, along it, and a small hop off again. A hop is never higher
 * than a hand above the rail: nobody falls.
 */
export function grindHeight(s: number): number {
  const k = hopAt(s);
  const air = Math.sin(k * Math.PI);
  return ROLL_Y + (SLIDE_Y - ROLL_Y) * ease(k / HOP.climb) + HOP.over * air * air;
}
/** How much of the speed the skater rides in with is left by the far end of the rail: steel drags on a sliding board. */
export const GRIND_DRAG = 0.55;
/** Over how much ground the skater gets going from one end of the run, and rolls to a stop at the other. */
export const GRIND_START = 0.32;
export const GRIND_STOP = 0.4;
/**
 * How fast the grinding skater goes `x` along the run, measured the way
 * they are going (the end they set off from is -GRIND_REACH), 1 on the
 * way in: a push off, full speed at the ledge, slower and slower along
 * the rail, then rolling away at what is left to a stop.
 */
export function grindSpeed(x: number): number {
  const drag = 1 - (1 - GRIND_DRAG) * ease((x + LEDGE.length / 2) / LEDGE.length);
  return drag * turnPace(x + GRIND_REACH, GRIND_START) * turnPace(GRIND_REACH - x, GRIND_STOP);
}
const GRIND_PACE = paceTable((p) => grindSpeed(GRIND_REACH * (p * 2 - 1)));
/** Where along the strip the grinding skater is at `t`, from the ledge's middle. */
export function grindAt(t: number): number {
  return GRIND_REACH * thereAndBack(GRIND_PACE, t, GRIND_SECONDS);
}

/* ── the scooter, and the dog that watches it ─────────────────────── */

/**
 * The path across the front, between the near wall and the pads: the
 * scooter rides along it and back. How far each way, how long there
 * and back, how many pushes a crossing, how much of the path at each
 * end is the turn (no pushing in it), how much of the speed just after
 * a push is left just before the next, and how much of the time from
 * one push to the next the foot is shoving back.
 */
export const SCOOT = { z: 5.62, reach: 2.2, seconds: 14.6, pushes: 4, turn: 0.1, glide: 0.5, shove: 0.36 } as const;
/** How far through a push the rider is, 0..1, `p` (0..1) of the way across the way they are going; 0 in a turn. */
export function pushAt(p: number): number {
  if (p <= SCOOT.turn || p >= 1 - SCOOT.turn) return 0;
  const k = ((p - SCOOT.turn) / (1 - 2 * SCOOT.turn)) * SCOOT.pushes;
  return k - Math.floor(k);
}
/** How much of a push's surge the scooter has `q` (0..1) through the push: up fast as the foot shoves back, easing away until the next. */
export function surgeAt(q: number): number {
  return q < SCOOT.shove ? ease(q / SCOOT.shove) : 1 - ease((q - SCOOT.shove) / (1 - SCOOT.shove));
}
/** How fast the scooter goes `p` (0..1) of the way across, 1 at the top of a push. */
export function scootSpeed(p: number): number {
  const room = SCOOT.turn * 0.75;
  return (SCOOT.glide + (1 - SCOOT.glide) * surgeAt(pushAt(p))) * turnPace(p, room) * turnPace(1 - p, room);
}
const SCOOT_PACE = paceTable(scootSpeed);
/** Where across the front the scooter is at `t`. */
export function scootAt(t: number): number {
  return SCOOT.reach * thereAndBack(SCOOT_PACE, t, SCOOT.seconds);
}
/** How far across the scooter is the way it is going at `t`, 0..1. */
function scootPlace(t: number): number {
  return (goingAt(t, SCOOT.seconds) * scootAt(t)) / SCOOT.reach / 2 + 0.5;
}
/**
 * Which way the scooter faces at `t`, -1..1: 1 on the way out, -1 on
 * the way back, coming round through 0 at each end as it slows, stops
 * and sets off again.
 */
export function scootHeading(t: number): number {
  const p = scootPlace(t);
  const k = Math.sqrt(clamp01(Math.min(p, 1 - p) / (SCOOT.turn * 0.75)));
  return goingAt(t, SCOOT.seconds) * Math.sin((k * Math.PI) / 2);
}
/** How far the scooter rider's pushing foot is swung back at `t`, 0..1: back with each push, forward again before the next, still in a turn. */
export function kickAt(t: number): number {
  return Math.sin(Math.min(1, pushAt(scootPlace(t)) / (SCOOT.shove * 2)) * Math.PI);
}

/** The dog, sitting in the left-hand strip near the player and watching the scooter. */
export const DOG = { x: -STRIP_X + 0.06, z: 2.3, scale: 1.75 } as const;
/** Which way the dog is looking at `t`, as a turn of its head from straight ahead (toward the player): it follows the scooter. */
export function dogLook(t: number): number {
  return Math.atan2(scootAt(t) - DOG.x, SCOOT.z - DOG.z);
}
/** How far the dog's tail is wagged at `t`, -1..1. */
export function wagAt(t: number): number {
  return Math.sin(t * 5.2) * (0.55 + 0.45 * Math.sin(t * 0.6));
}

/* ── the vert deck: its flag, and the skater waiting on it ────────── */

/**
 * The vert ramp's deck on the far left corner, measured from the middle
 * of the corner of the wall: how high its platform is above the wall's
 * top, where the flag pole stands and how high its top is from the
 * ground, and where the waiting skater stands.
 */
export const VERT = { rise: 0.34, poleX: -0.24, poleZ: -0.24, poleTop: 2.36, kidX: 0.04, kidZ: 0.02 } as const;
/** How far each third of the flag is swung at `t`, in radians: a ripple running out along it. */
export function flagAt(t: number, part: number): number {
  return 0.22 * Math.sin(t * 2.6 - part * 1.1) + 0.08 * Math.sin(t * 4.3 - part * 0.7 + 1.3);
}
/** How far the waiting skater has rocked the board under one foot at `t`, -1..1. */
export function rockAt(t: number): number {
  return Math.sin(t * 1.7) * (0.6 + 0.4 * Math.sin(t * 0.43 + 1));
}
/** How far the board tips at the end of a rock, in radians. */
export const ROCK_TIP = 0.16;
/** How far a board tipped `a` about its middle has to be lifted for its lower wheels to stay on the deck and not in it (before scaling). */
export function rockLift(a: number): number {
  return BOARD.axle * Math.abs(Math.sin(a)) + BOARD.wheel * (1 - Math.cos(a));
}

/* ── the boombox ──────────────────────────────────────────────────── */

/** The boombox in the right-hand strip, on its block. */
export const BOOMBOX = { x: STRIP_X, z: 1.25, top: 0.44 } as const;
/** The drawn notes that drift up from it: how many, how long one takes, how high it goes. */
export const NOTES = 3;
export const NOTE_SECONDS = 4.8;
export const NOTE_RISE = 0.6;
/** How far through its drift note `i` is at `t`, 0..1. No two start together. */
export function noteAt(t: number, i: number): number {
  const k = (t / NOTE_SECONDS + i / NOTES) % 1;
  return k < 0 ? k + 1 : k;
}
/** How big a note is `k` of the way up, 0..1: it swells out of nothing and thins to nothing, never appears or goes at once. */
export function noteSize(k: number): number {
  return ease(k / 0.25) * (1 - ease((k - 0.55) / 0.45));
}

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: each with how high the thing there stands.
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  // The skater at each end of the mini ramp, and the outside of the ramp at each end.
  [RAMP.x - (KID.span / 2) * KID_SCALE * 0.6, RAMP.z - RAMP_REACH, RAMP_TOP_Y + KID.height * KID_SCALE],
  [RAMP.x - (KID.span / 2) * KID_SCALE * 0.6, RAMP.z + RAMP_REACH, RAMP_TOP_Y + KID.height * KID_SCALE],
  [RAMP.x - RAMP.width / 2, RAMP.z + RAMP_HALF, RAMP.deck],
  [RAMP.x - RAMP.width / 2, RAMP.z - RAMP_HALF, RAMP.deck],
  // The grinding skater at each end of the run and on the rail.
  [LEDGE.x + (KID.span / 2) * KID_SCALE * 0.6, LEDGE.z - GRIND_REACH, KID.height * KID_SCALE],
  [LEDGE.x + (KID.span / 2) * KID_SCALE * 0.6, LEDGE.z + GRIND_REACH, KID.height * KID_SCALE],
  [LEDGE.x + (KID.span / 2) * KID_SCALE * 0.6, LEDGE.z, LEDGE.rail + 0.03 + KID.height * KID_SCALE],
  // The scooter at each end of the path across the front.
  [-SCOOT.reach - 0.3, SCOOT.z, KID.height * KID_SCALE],
  [SCOOT.reach + 0.3, SCOOT.z, KID.height * KID_SCALE],
  // The dog, and the notes over the boombox.
  [DOG.x - 0.15 * DOG.scale, DOG.z, 0.3 * DOG.scale],
  [BOOMBOX.x + 0.27, BOOMBOX.z, BOOMBOX.top],
  [BOOMBOX.x + 0.14, BOOMBOX.z, BOOMBOX.top + 0.12 + NOTE_RISE],
];
