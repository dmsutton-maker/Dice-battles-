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
  and down under the picnic table, the canoe out on the water, the owl
  on its stump), and every one of them is on a timer, because scenery is
  told nothing about the game.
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
