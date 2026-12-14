import * as THREE from 'three';

/*
  Where things are at the Ice Rink (a coin-shop battlefield, built 14 Dec
  2026), and when they move, written down once so the board's own pieces
  (icerinkBoard.tsx), its life (icerinkLife.tsx) and its tests
  (tests/icerink.test.ts) cannot disagree about it.

  The tray is the rink itself, at night under colored lamps. The camera
  looks almost straight down, so the strips beside the walls are narrow:
  an iPhone 15 shows the ground to x 3.98 at the middle of the board and
  only 3.66 at the near end, and the wall's own top hides it out to
  about x 3.04. What is left is one lane, and on this board the lane IS
  ice: a public skating loop all the way round the rink, a ribbon of
  paler ice between two low banks of shaved snow. Four skaters go round
  it, a quarter of a lap apart and all at the one pace, so the spacing
  never changes. Behind the skate rental (the jail) they are out of
  sight for a moment.

  So nothing stands in the strips. What stands still is on the rubber
  matting outside the loop (and only in the far half, where a phone
  shows enough of it to stand on), in the band beyond the rental booth,
  or on the walls.
*/

/** Deterministic 0..1 from a number and a channel. Never the random function: the rink is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
export const ease = (k: number) => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/* ── the skating loop ─────────────────────────────────────────────── */

/** The middle of the loop: a rounded rectangle round the tray (boardLife.tsx, track). */
export const LOOP = {
  /** The side straights, at x plus and minus this. */
  half: 3.12,
  /** The back straight, behind the skate rental. */
  zFar: -7.5,
  /** The front straight, between the near wall and the pads. */
  zNear: 5.55,
  /** The corners. */
  r: 0.77,
  /** Half the width of the ribbon of ice. */
  halfWidth: 0.4,
  /** How high the ice lies above the matting: a finger. */
  lift: 0.014,
} as const;

/** How long the middle line of the loop is. */
export const LOOP_LENGTH = 2 * (2 * (LOOP.half - LOOP.r)) + 2 * (LOOP.zNear - LOOP.zFar - 2 * LOOP.r) + 2 * Math.PI * LOOP.r;

/**
 * A point on the loop, `u` of the way round (0..1), `offset` out from
 * its middle. Returns the heading (the yaw a thing whose nose is +z
 * needs to face along it). Starts at the near end of the right-hand
 * straight and goes toward the far end, then across the back, up the
 * left toward the player and across the front. The same sum as
 * boardLife's `track`, kept here so the ice that is DRAWN and the line
 * that is SKATED are one sum.
 */
export function loopAt(u: number, out: THREE.Vector3, offset = 0): number {
  const { half, zFar, zNear, r } = LOOP;
  const sx = 2 * (half - r);
  const sz = zNear - zFar - 2 * r;
  const q = (Math.PI / 2) * r;
  let d = (((u % 1) + 1) % 1) * LOOP_LENGTH;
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

/**
 * Round the two corners at the player's end the loop is at its
 * narrowest: the corner post of the boards stands on its inside and a
 * post of the shelter on its outside, under a hand's breadth each way
 * from the middle line. So through the middle of each of those corners
 * a skater swings this far out from the middle line and stops weaving,
 * and goes between the two instead of through the corner of the boards
 * (the review of 14 Dec 2026). Only through the middle: at either end
 * of the corner a skater is as far out to the side or the front as the
 * phone's frame has room for.
 */
export const NEAR_SWING = 0.075;
/** How much of that swing a skater `u` of the way round has taken up, 0..1: none where a near corner begins, all of it half way round it, none again where it ends. */
export function nearCornerAt(u: number): number {
  const { half, zFar, zNear, r } = LOOP;
  const sx = 2 * (half - r);
  const sz = zNear - zFar - 2 * r;
  const q = (Math.PI / 2) * r;
  const d = (((u % 1) + 1) % 1) * LOOP_LENGTH;
  // The corner on the left starts where the left side ends, and the one on the right where the front does and ends with the lap (loopAt).
  const left = 2 * sz + 2 * q + sx;
  const right = left + q + sx;
  const k = d >= right ? (d - right) / q : d >= left && d < left + q ? (d - left) / q : 0;
  const s = Math.sin(Math.PI * clamp01(k));
  return s * s;
}

/* ── the skaters ──────────────────────────────────────────────────── */

/** Once round the loop takes every skater this many seconds: all at the one pace, so the spacing between them never changes. */
export const LAP_SECONDS = 46;
/**
 * Who is on the loop, in order round it, a quarter of a lap apart: a
 * skater gliding with a long scarf out behind, a child pushing a
 * skating aid, a skater who turns a slow spin while gliding on, and a
 * skater with hands clasped behind.
 */
export const SKATERS = ['glider', 'learner', 'spinner', 'stroller'] as const;
export type SkaterKind = (typeof SKATERS)[number];
/** How far round the loop skater `i` is at `t`, 0..1. */
export function lapAt(t: number, i: number): number {
  const u = (t / LAP_SECONDS + i / SKATERS.length) % 1;
  return u < 0 ? u + 1 : u;
}

/** One stride, a push from one foot and then the other, takes this long. */
export const STRIDE_SECONDS = 2.4;
/** Which foot is pushing at `t`, -1..1, smoothly: the body leans that way and that skate slides out. */
export function strideAt(t: number, i: number): number {
  return Math.sin((t / STRIDE_SECONDS + i * 0.31) * Math.PI * 2);
}
/** The spinner turns all the way round once in this many seconds, steadily, while gliding on round the loop. */
export const SPIN_SECONDS = 7;
/** How far the spinner has turned at `t`, in radians. */
export function spinAt(t: number): number {
  return ((t / SPIN_SECONDS) % 1) * Math.PI * 2;
}
/** How far each half of a scarf is swung out behind at `t`, in radians: a ripple running down it. */
export function scarfAt(t: number, i: number, part: number): number {
  return 0.3 * Math.sin(t * 1.9 + i * 1.7 - part * 1.2) + 0.1 * Math.sin(t * 3.1 + i - part * 0.6);
}

/** A grown skater before scaling: how wide across the arms, how tall to the top of the hat's bobble, how long the scarf trails. */
export const SKATER = { span: 0.34, height: 0.56, scarf: 0.34 } as const;
/** How big the skaters are drawn: a strip shows a phone under a unit of ground, so they are bigger than the benches would make them. */
export const SKATER_SCALE = 1.6;
/** The child is this much of a grown skater. */
export const CHILD_SCALE = 0.8;
/** The skating aid the child pushes: a frame of tubes on two runners. How wide, how long, how tall, and how far ahead of the child its middle is. */
export const AID = { width: 0.3, length: 0.26, height: 0.3, ahead: 0.25 } as const;

/* ── the lamps ────────────────────────────────────────────────────── */

/** The strings of lamps along the outside of the wall tops: how high the posts' tops are above the wall, and how far a string sags between two of them. */
export const LAMPS = { rise: 0.52, sag: 0.16, perSpan: 5, spansLong: 6, spansShort: 3 } as const;
/** The lamps twinkle in three sets, each swelling and fading in its own time: never off, never a flash. */
export const LAMP_SETS = 3;
/** How bright set `k` is at `t`, 0.62..1. */
export function twinkleAt(t: number, k: number): number {
  return 0.81 + 0.19 * Math.sin(t * (0.9 + k * 0.23) + k * 2.1);
}

/* ── the steam ────────────────────────────────────────────────────── */

/** The hot-chocolate urn on the hut's counter, measured from the middle of the far left corner of the wall: where its lid is and how high (from the tray's zero). */
export const URN = { x: -0.17, z: 0.23, top: 2.12 } as const;
/** The puffs of steam over it: how many, how long one takes, how high it goes. */
export const PUFFS = 4;
export const PUFF_SECONDS = 5.2;
export const PUFF_RISE = 0.5;
/** How far through its rise puff `i` is at `t`, 0..1. No two start together. */
export function puffAt(t: number, i: number): number {
  const k = (t / PUFF_SECONDS + i / PUFFS) % 1;
  return k < 0 ? k + 1 : k;
}
/** How big a puff is `k` of the way up, 0..1: it swells out of nothing and thins to nothing, never appears or goes at once. */
export function puffSize(k: number): number {
  return ease(k / 0.3) * (1 - ease((k - 0.5) / 0.5));
}

/* ── where the life reaches ───────────────────────────────────────── */

const P = new THREE.Vector3();
/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: each with how high the thing there stands. A skater
 * every twentieth of the loop, at the outside of their arms, swung out
 * round the near corners as they are.
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = (() => {
  const pts: [number, number, number][] = [];
  for (let i = 0; i < 40; i++) {
    loopAt(i / 40, P, (SKATER.span / 2) * SKATER_SCALE * 0.7 + NEAR_SWING * nearCornerAt(i / 40));
    pts.push([P.x, P.z, SKATER.height * SKATER_SCALE]);
  }
  return pts;
})();
