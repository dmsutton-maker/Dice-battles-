import * as THREE from 'three';

/*
  Where things are at the Speedway (a coin-shop battlefield, built 14 Dec
  2026), written down once so the board's own pieces (speedwayBoard.tsx),
  its life (speedwayLife.tsx) and its tests (tests/speedway.test.ts)
  cannot disagree about it.

  The camera looks almost straight down, so the strips beside the walls
  are narrow: an iPhone 15 shows the ground to x 3.98 at the middle of
  the board and only 3.66 at the near end, and the wall's own top hides
  it out to about x 3.0. What is left is one lane, and on this board the
  lane IS the race track: a ribbon of pale tarmac all the way round the
  tray with a coral and white kerb along its outer edge. The cars lap
  it. Behind the pit garage (the jail) they are out of sight for a
  moment, which is what a pit garage is for.

  So nothing stands in the strips. What stands still is outside the
  track on the grass (and only in the far half, where a phone shows
  enough grass to stand on), in the band beyond the garage, or on the
  walls.
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

/** The middle of the track: a rounded rectangle round the tray (boardLife.tsx, track). */
export const TRACK = {
  /** The side straights, at x plus and minus this. */
  half: 3.15,
  /** The back straight, behind the pit garage. */
  zFar: -7.5,
  /** The front straight, between the near wall and the pads. */
  zNear: 5.53,
  /** The corners. */
  r: 0.6,
  /** Half the width of the tarmac. */
  halfWidth: 0.3,
  /** How wide the kerb along its outer edge is. */
  kerb: 0.09,
} as const;

/** How long the middle line of the track is. */
export const TRACK_LENGTH =
  2 * (2 * (TRACK.half - TRACK.r)) + 2 * (TRACK.zNear - TRACK.zFar - 2 * TRACK.r) + 2 * Math.PI * TRACK.r;

/** One lap, in seconds. */
export const LAP_SECONDS = 34;

/** A car, before it is scaled: how long, how wide and how tall. */
export const CAR = { length: 0.84, width: 0.364, height: 0.3 } as const;

/**
 * The line the cars take: a finger inside the middle of the track, the
 * way a racing driver hugs the inside. It is what keeps the whole of a
 * car 7% of the way in from the edge of an iPhone 15's frame at the two
 * near corners, where the strip is narrowest. A car cannot be made any
 * wider than it is: between the barrier's top, which hides the ground
 * out to x 3.0, and that margin, the strip at the near end shows 0.4.
 */
export const CAR_LINE = -0.04;

/** The cars: where on the lap each starts (0..1) and what it is painted. Never level, so they never touch. */
export const CARS: readonly { at: number; body: string; trim: string; helmet: string }[] = [
  // Navy, not coral: a coral car beside a coral kerb and coral tires was the one nobody could find.
  { at: 0.02, body: '#27375e', trim: '#f6f3ea', helmet: '#e2725b' },
  { at: 0.25, body: '#2f9c95', trim: '#f6f3ea', helmet: '#f2c94c' },
  { at: 0.53, body: '#f2c94c', trim: '#27375e', helmet: '#e2725b' },
  { at: 0.77, body: '#6f7fd6', trim: '#f6f3ea', helmet: '#f6f3ea' },
];

/** Where car `i` is on the lap at `t` seconds, 0..1. They all go the same way at the same pace. */
export function lapAt(t: number, i: number): number {
  const u = CARS[i].at + t / LAP_SECONDS;
  return u - Math.floor(u);
}

/**
 * The same rounded rectangle as boardLife's `track`, kept here so the
 * track that is DRAWN and the track that is DRIVEN are one sum. Returns
 * the heading (the yaw a thing whose nose is +z needs to face along it).
 * Starts half way down the right-hand straight and goes toward the far
 * end, then across the back, up the left and across the front.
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

/** How high the roof of the timing tower is, where the marshal stands. */
export const TOWER_DECK = 2.1;
/** The marshal, on the roof of the timing tower on the far right corner of the wall. */
export const MARSHAL = { x: 2.55, y: TOWER_DECK, z: -4.85 } as const;
export const MARSHAL_SCALE = 1.4;
/** One turn of his act in seconds: he holds the flag still, then waves it. */
export const WAVE_SECONDS = 8;

/** How far the flag is swung at `t` seconds, -1..1; 0 while he holds it still. */
export function waveAt(t: number): number {
  const s = ((t % WAVE_SECONDS) + WAVE_SECONDS) % WAVE_SECONDS;
  if (s < 2.5) return 0;
  const k = (s - 2.5) / (WAVE_SECONDS - 2.5);
  // Eased in and out, so there is never a jump between the still flag and the waved one.
  return Math.sin(k * Math.PI) * Math.sin((s - 2.5) * 2.6);
}

/** The start lights on the gantry: how many lamps, and how long one turn of the sequence takes. */
export const LAMPS = 5;
export const LIGHTS_SECONDS = 10;

/** How many of the start lamps are lit at `t` seconds: they come on one at a time, stay on, then all go out. */
export function lampsAt(t: number): number {
  const s = ((t % LIGHTS_SECONDS) + LIGHTS_SECONDS) % LIGHTS_SECONDS;
  if (s < LAMPS) return Math.floor(s) + 1;
  return s < LAMPS + 3 ? LAMPS : 0;
}

/** Whether the lamps have all turned to "go" at `t` seconds. */
export function lampsGo(t: number): boolean {
  const s = ((t % LIGHTS_SECONDS) + LIGHTS_SECONDS) % LIGHTS_SECONDS;
  return s >= LAMPS && s < LAMPS + 3;
}

/** The points the life reaches, for the test that holds them inside both phone frames: x and z of the track's outer edge. */
export const LANE_POINTS: readonly (readonly [number, number])[] = [
  [TRACK.half + CAR_LINE + CAR.width / 2, TRACK.zNear - TRACK.r],
  [-TRACK.half - CAR_LINE - CAR.width / 2, TRACK.zNear - TRACK.r],
  [TRACK.half + CAR_LINE + CAR.width / 2, 0],
  [-TRACK.half - CAR_LINE - CAR.width / 2, 0],
  [TRACK.half + CAR_LINE + CAR.width / 2, TRACK.zFar + TRACK.r],
  [-TRACK.half - CAR_LINE - CAR.width / 2, TRACK.zFar + TRACK.r],
  [TRACK.half - TRACK.r, TRACK.zNear + CAR_LINE + CAR.width / 2],
  [-TRACK.half + TRACK.r, TRACK.zNear + CAR_LINE + CAR.width / 2],
];
