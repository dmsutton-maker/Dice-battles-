/*
  Where things are at the Bakery (a coin-shop battlefield, built 14 Dec
  2026), and when they move, written down once so the board's own
  pieces (bakeryBoard.tsx), its life (bakeryLife.tsx) and its tests
  (tests/bakery.test.ts) cannot disagree about it.

  The board is the baker's work counter. The camera looks almost
  straight down, so the strips beside the walls are narrow: an iPhone 15
  shows the shop floor to x 3.98 at the middle of the board and only
  3.66 at the near end, and the wall's own top hides it out to about
  x 3.0. Everything that stands in a strip is therefore small, stands
  on one line down the middle of it, and is drawn to be read from
  above: the baker is a white hat, two shoulders and two arms out over
  a floured table; the cat is a curl on a cushion.
*/

/** Deterministic 0..1 from a number and a channel. Never the random function: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

/** The shop floor outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/** The line down the middle of each strip that things stand on. */
export const STRIP_X = 3.32;

const ease = (k: number) => {
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return c * c * (3 - 2 * c);
};

/* ── the baker ────────────────────────────────────────────────────── */

/**
 * A baker before scaling: how wide across the shoulders, how far the
 * hands reach in front, how far the heels are behind, how tall to the
 * top of the hat.
 */
export const BAKER = { width: 0.36, reach: 0.33, back: 0.13, height: 0.78 } as const;
/**
 * How big the baker is drawn. A strip shows a phone under a unit of
 * floor, so the baker is twice the size the rest of the shop would
 * make them: forty points across the shoulders.
 */
export const BAKER_SCALE = 2.0;
/** Where the baker stands, in the left-hand strip, facing the player; the table is in front. */
export const BAKER_AT = { x: -STRIP_X, z: -3.05 } as const;
/** The kneading table: where its middle is, how wide, how long (toward the player) and how high its top. */
export const TABLE = { x: -STRIP_X, z: -2.02, width: 0.72, length: 0.96, top: 0.56 } as const;
/** Where the dough lies on the table. */
export const DOUGH = { x: -STRIP_X, z: -2.3, r: 0.17 } as const;

/** One turn of kneading, in seconds: four slow pushes, a pause, a pinch of flour thrown, a pause. */
export const KNEAD_SECONDS = 12;
/** How long one push takes, out and back. */
export const PUSH_SECONDS = 1.9;
export const PUSHES = 4;
/** When in the turn the flour is thrown, and how long its puff hangs. */
export const DUST_AT = 8.6;
export const DUST_SECONDS = 2.4;

const turn = (t: number, len: number) => {
  const s = t % len;
  return s < 0 ? s + len : s;
};

/**
 * How far the baker's arms are pushed out over the dough at `t`
 * seconds, 0 (drawn back) to 1 (right out, leaning on it). Four pushes
 * a turn, each eased out and back, and still for the rest of it.
 */
export function pushAt(t: number): number {
  const s = turn(t, KNEAD_SECONDS);
  if (s >= PUSHES * PUSH_SECONDS) return 0;
  const k = (s % PUSH_SECONDS) / PUSH_SECONDS;
  // Out in the first 45 parts in a hundred, back in the rest: a push is quicker than the pull.
  return k < 0.45 ? ease(k / 0.45) : 1 - ease((k - 0.45) / 0.55);
}

/** How far one hand is lifted to throw flour at `t`, 0..1: up, a flick, down. */
export function throwAt(t: number): number {
  const s = turn(t, KNEAD_SECONDS) - (DUST_AT - 0.7);
  if (s <= 0 || s >= 1.9) return 0;
  return ease(s / 0.7) * (1 - ease((s - 0.9) / 1.0));
}

/** How big the puff of flour over the table is at `t`, 0..1: it swells quickly and thins away slowly. */
export function dustAt(t: number): number {
  const s = turn(t, KNEAD_SECONDS) - DUST_AT;
  if (s <= 0 || s >= DUST_SECONDS) return 0;
  return ease(s / 0.5) * (1 - ease((s - 0.6) / (DUST_SECONDS - 0.6)));
}

/* ── the cooling rack and its steam ───────────────────────────────── */

/** The cooling rack in the right-hand strip: where, how wide, how long, how high its wire. */
export const RACK = { x: STRIP_X, z: -2.55, width: 0.7, length: 1.1, top: 0.42 } as const;
/** The loaves on it that are fresh enough to steam, from the rack's middle. */
export const HOT_LOAVES: readonly (readonly [number, number])[] = [
  [-0.15, -0.3],
  [0.13, 0.02],
  [-0.13, 0.34],
];
/** How many wisps rise off each loaf, and how long one takes to rise and thin away. */
export const WISPS = 3;
export const WISP_SECONDS = 5.2;
/** How high a wisp rises above the loaf before it is gone. */
export const WISP_RISE = 0.62;

/** How far through its rise wisp `i` of loaf `j` is at `t`, 0..1. No two start together. */
export function wispAt(t: number, j: number, i: number): number {
  return turn(t / WISP_SECONDS + i / WISPS + j * 0.137, 1);
}
/** How big a wisp is `k` of the way up, 0..1: nothing, swelling, thinning to nothing. Never appears or goes at once. */
export function wispSize(k: number): number {
  return ease(k / 0.3) * (1 - ease((k - 0.45) / 0.55));
}
/** How far to one side a wisp has curled `k` of the way up: it leans one way, then back the other. */
export function wispCurl(k: number, seed: number): number {
  return Math.sin(k * 5.2 + seed * 6.283) * 0.085 * k;
}

/* ── the cat ──────────────────────────────────────────────────────── */

/** The stool in the right-hand strip, and the cat asleep on its cushion. */
export const STOOL = { x: 3.24, z: 1.15, r: 0.3, top: 0.5 } as const;
/** How big the cat is drawn: a curl half a unit across. */
export const CAT_SCALE = 1.3;
/** One turn of the cat's sleep, in seconds. */
export const CAT_SECONDS = 9;

/**
 * How far the tip of the cat's tail is flicked at `t`, -1..1. Still for
 * most of the turn; then two slow flicks, one after the other, and
 * still again.
 */
export function tailAt(t: number): number {
  const s = turn(t, CAT_SECONDS) - 2.2;
  if (s <= 0 || s >= 3.2) return 0;
  // Two whole swings, swelling and dying away.
  return Math.sin((s / 3.2) * Math.PI * 4) * Math.sin((s / 3.2) * Math.PI);
}
/** How far an ear is turned at `t`, 0..1: one twitch a turn, after the tail has settled. */
export function earAt(t: number): number {
  const s = turn(t, CAT_SECONDS) - 6.4;
  if (s <= 0 || s >= 0.9) return 0;
  return Math.sin((s / 0.9) * Math.PI);
}
/** How far the cat's side has risen with its breath at `t`, 0..1. */
export function breathAt(t: number): number {
  return 0.5 + 0.5 * Math.sin(t * 1.5);
}

/* ── the oven ─────────────────────────────────────────────────────── */

/** How bright the oven's mouth is at `t`, 0..1: it breathes, about once every six seconds. Warm, never a flicker. */
export function glowAt(t: number): number {
  return 0.5 + 0.38 * Math.sin(t * 1.05) + 0.12 * Math.sin(t * 2.3 + 1.1);
}
/**
 * The brick oven on the far left corner, measured from the corner of
 * the wall: where its dome's middle is, how big the dome, where the
 * top of its chimney is.
 */
export const OVEN = { x: -0.07, z: -0.1, r: 0.34, chimneyX: -0.22, chimneyZ: -0.3, chimneyTop: 2.23 } as const;
/** Puffs of smoke from the chimney: how many, how long one takes, how high it goes. */
export const PUFFS = 3;
export const PUFF_SECONDS = 7.5;
export const PUFF_RISE = 0.55;
export function puffAt(t: number, i: number): number {
  return turn(t / PUFF_SECONDS + i / PUFFS, 1);
}

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: the outside of the baker, the outside of the table, the
 * rack and the cat, each with how high the thing there stands.
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  [BAKER_AT.x - (BAKER.width / 2) * BAKER_SCALE, BAKER_AT.z, BAKER.height * BAKER_SCALE],
  [BAKER_AT.x, BAKER_AT.z - BAKER.back * BAKER_SCALE, BAKER.height * BAKER_SCALE],
  [TABLE.x - TABLE.width / 2, TABLE.z + TABLE.length / 2, TABLE.top],
  [RACK.x + RACK.width / 2, RACK.z - RACK.length / 2, RACK.top + 0.2 + WISP_RISE],
  [RACK.x + RACK.width / 2, RACK.z + RACK.length / 2, RACK.top + 0.2 + WISP_RISE],
  [STOOL.x + STOOL.r, STOOL.z, STOOL.top + 0.25],
];
