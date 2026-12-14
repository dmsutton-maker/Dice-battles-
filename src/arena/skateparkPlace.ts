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

  Everything that moves goes back and forth, and a thing that goes back
  and forth must not dawdle at its ends (review, 14 Dec 2026): `sway`
  below is nearly a straight run each way with a short rounded turn,
  where a plain sine would spend a third of its time at the ends.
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

/** How round the turn at each end of a run is: 0 would be a sine, 1 a zigzag with a corner. */
const SWAY_SHARP = 0.98;
const SWAY_NORM = Math.asin(SWAY_SHARP);

/**
 * Back and forth, -1..1, once every `seconds`: a steady run each way and
 * a short rounded turn at each end. At `t` 0 it is in the middle, going
 * toward +1.
 */
export function sway(t: number, seconds: number): number {
  return Math.asin(SWAY_SHARP * Math.sin((t / seconds) * Math.PI * 2)) / SWAY_NORM;
}
/** Which way a `sway` is going at `t`, -1..1: 1 on the way out, -1 on the way back, easing through 0 in the turn. */
export function swayHeading(t: number, seconds: number): number {
  const c = Math.cos((t / seconds) * Math.PI * 2);
  const k = Math.min(1, Math.abs(c) / 0.34);
  return (c < 0 ? -1 : 1) * k * k * (3 - 2 * k);
}

/* ── the mini ramp, and the skater on it ──────────────────────────── */

/**
 * The mini ramp in the left-hand strip, a little half pipe lying along
 * the strip: where its middle is, how wide, how long the flat bottom is
 * each way from the middle, the radius of the curve at each end, how
 * high the two decks are and how long.
 */
export const RAMP = { x: -STRIP_X, z: -2.55, width: 0.54, flat: 0.42, radius: 0.5, deck: 0.4, deckLength: 0.34 } as const;
/** How far along from the middle the curve meets the deck. */
export const RAMP_LIP = RAMP.flat + Math.sqrt(RAMP.radius * RAMP.radius - (RAMP.radius - RAMP.deck) ** 2);
/** Half the whole length of the ramp. */
export const RAMP_HALF = RAMP_LIP + RAMP.deckLength;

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

/** The skater on the mini ramp rolls from one curve to the other and back, never turning round, once in this many seconds. */
export const RAMP_SECONDS = 5.6;
/** How far up each curve the skater gets: short of the lip, so nobody ever leaves the ramp. */
export const RAMP_REACH = RAMP_LIP - 0.1;
/** Where along the ramp the skater is at `t`, from its middle. */
export function rampAt(t: number): number {
  return RAMP_REACH * sway(t, RAMP_SECONDS);
}

/* ── the grind ledge, and the skater on it ────────────────────────── */

/**
 * The grind ledge in the right-hand strip: a long low block of concrete
 * with a steel rail along its top. Where its middle is, how long and
 * wide the block, how high its top, how high the rail's top.
 */
export const LEDGE = { x: STRIP_X, z: -1.95, length: 2.3, width: 0.34, top: 0.16, rail: 0.25 } as const;
/** The skater rides from beyond one end of the ledge to beyond the other and back, once in this many seconds. */
export const GRIND_SECONDS = 12.5;
/** How far each way from the ledge's middle the skater goes. */
export const GRIND_REACH = LEDGE.length / 2 + 0.62;
/** Over how much ground the hop on, and the hop off, is made. */
export const HOP = 0.36;

/** Where along the strip the grinding skater is at `t`, from the ledge's middle. */
export function grindAt(t: number): number {
  return GRIND_REACH * sway(t, GRIND_SECONDS);
}
/** How far onto the rail the skater is, 0 (rolling on the ground) to 1 (up on the rail), `s` along from the ledge's middle. */
export function onRail(s: number): number {
  return ease((LEDGE.length / 2 - Math.abs(s)) / HOP + 0.5);
}
/**
 * How high the grinding skater's board is `s` along: on the ground, up
 * in a small hop onto the rail, along it, and a small hop down again.
 * A hop is never higher than a hand above the rail: nobody falls.
 */
export function grindHeight(s: number): number {
  const k = onRail(s);
  return k * LEDGE.rail + Math.sin(k * Math.PI) * 0.12;
}

/* ── the scooter, and the dog that watches it ─────────────────────── */

/** The path across the front, between the near wall and the pads: the scooter rides along it and back. */
export const SCOOT = { z: 5.62, reach: 2.2, seconds: 13 } as const;
/** Where across the front the scooter is at `t`. */
export function scootAt(t: number): number {
  return SCOOT.reach * sway(t, SCOOT.seconds);
}
/** How far the scooter rider's pushing foot is swung back at `t`, 0..1: one push every second and a half, none in a turn. */
export function kickAt(t: number): number {
  const going = Math.abs(swayHeading(t, SCOOT.seconds));
  const k = (t / 1.5) % 1;
  return going * Math.sin(Math.min(1, k / 0.6) * Math.PI);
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

/* ── how big people are ───────────────────────────────────────────── */

/** A kid before scaling: how wide across the held-out arms, how long the board, how tall to the top of the helmet. */
export const KID = { span: 0.48, board: 0.4, height: 0.5 } as const;
/** How big the kids are drawn: a strip shows a phone under a unit of ground, so they are bigger than the benches would make them. */
export const KID_SCALE = 2.0;

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: each with how high the thing there stands.
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  // The skater at each end of the mini ramp, and the outside of the ramp.
  [RAMP.x - (KID.span / 2) * KID_SCALE * 0.6, RAMP.z - RAMP_REACH, rampHeight(RAMP_REACH) + KID.height * KID_SCALE],
  [RAMP.x - (KID.span / 2) * KID_SCALE * 0.6, RAMP.z + RAMP_REACH, rampHeight(RAMP_REACH) + KID.height * KID_SCALE],
  [RAMP.x - RAMP.width / 2, RAMP.z + RAMP_HALF, RAMP.deck],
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
