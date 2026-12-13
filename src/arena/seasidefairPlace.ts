/*
  Where things stand at the Seaside Fair (Big Top & Boardwalk, built
  13 Dec 2026), written down once so the board's own pieces
  (seasidefairBoard.tsx), its life (fairLife.tsx) and its tests
  (tests/seasidefair.test.ts) cannot disagree about it.

  The board is a pier. The deck runs out from the shore (off the bottom
  of the screen) past both sides of the tray and the jail, and ends in a
  round platform. Either side of its far end a round deck of its own
  carries a ride. Everything else is sea.

  The camera looks almost straight down, so the strips beside the walls
  are narrow: an iPhone 15 shows the ground to x 3.98 at the middle of
  the board and only 3.66 at the near end. The walkers use the whole of
  what shows of the deck, so what stands in the strips is thin and
  stands against the wall, and the bulky things (deckchairs, the
  candyfloss stall) are on the round platform at the far end.
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 91.345 + k * 47.853 + 2.7183) * 43758.5453;
  return s - Math.floor(s);
}

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/* ── the pier ─────────────────────────────────────────────────────── */

/** Half the width of the deck beside the tray. */
export const DECK_HALF = 3.6;
/** Where the deck stops, but for the round platform. */
export const DECK_END = -7.5;
/** The round platform at the very end of the pier: x, z, radius. */
export const ROUND_END = [0, -7.6, 1.65] as const;
/** The two round decks the rides stand on, built out from the far corners of the pier: x, z, radius. */
export const RIDE_DECKS = [[-3.1, -7.1, 1.0], [3.1, -7.1, 1.0]] as const;

const boxDistance = (px: number, pz: number, cx: number, cz: number, hx: number, hz: number): number => {
  const qx = Math.abs(px - cx) - hx;
  const qz = Math.abs(pz - cz) - hz;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
};

/**
 * How far a spot is from the pier: positive over the sea, negative on
 * the deck. The sea's shader works out the same sum (fairLife.tsx);
 * change the two together.
 */
export function seaDistance(x: number, z: number): number {
  const deck = boxDistance(x, z, 0, DECK_END + 20, DECK_HALF, 20);
  let d = Math.min(deck, Math.hypot(x - ROUND_END[0], z - ROUND_END[1]) - ROUND_END[2]);
  for (const [cx, cz, r] of RIDE_DECKS) d = Math.min(d, Math.hypot(x - cx, z - cz) - r);
  return d;
}

/* ── the rides ────────────────────────────────────────────────────── */

/**
 * The Ferris wheel, on its round deck beyond the far left corner. It is
 * tipped back: from a camera overhead an upright wheel is one thin
 * line. `tilt` is how far back from upright, `hub` how high its axle is.
 * Small enough to stand a clear margin inside a phone's frame: the first
 * one touched the left edge, and a wheel cut by the frame is half a wheel.
 */
export const WHEEL = { x: RIDE_DECKS[0][0] + 0.04, z: RIDE_DECKS[0][1] - 0.05, hub: 0.98, radius: 0.6, tilt: 1.0, cars: 8, /** Seconds for one turn. */ turn: 44 } as const;

/**
 * The carousel, on its round deck beyond the far right corner. Four
 * gallopers, not six: at this size six were a ring of crumbs, and four
 * can each be big enough to be a horse.
 */
export const CAROUSEL = { x: RIDE_DECKS[1][0] - 0.04, z: RIDE_DECKS[1][1], deck: 0.84, ring: 0.63, horses: 4, /** Seconds for one turn. */ turn: 26 } as const;

/* ── the walk ─────────────────────────────────────────────────────── */

/** How big a walker is drawn: a figure a hand high is a dot from this camera. */
export const WALKER_SCALE = 1.45;
/** How far a walker's swinging arm reaches from the middle of them, at that size. */
export const WALKER_REACH = 0.2 * WALKER_SCALE;
export const WALKERS = 7;
/** Seconds for one of them to walk the whole way. */
export const WALK_SECONDS = 92;

/**
 * The way the walkers go: out from under the Ferris wheel's ticket
 * awning, down the left strip, round the near left corner inside the
 * ice-cream kiosk's post, across the front between the near wall and the
 * pads, and up the right strip to the carousel's awning. One way only:
 * the strips are too narrow for two files to pass.
 */
const WAYPOINTS: readonly (readonly [number, number])[] = [
  [-3.36, -5.05], [-3.36, -4.3], [-3.36, -2.0], [-3.34, 1.0], [-3.28, 3.2], [-3.16, 4.5], [-2.96, 5.3], [-2.4, 5.64],
  [0, 5.66],
  [2.4, 5.64], [2.96, 5.3], [3.16, 4.5], [3.28, 3.2], [3.34, 1.0], [3.36, -2.0], [3.36, -4.3], [3.36, -5.05],
];

/** The two awnings the walk starts and ends under. */
export const BOOTHS: readonly (readonly [number, number])[] = [WAYPOINTS[0], WAYPOINTS[WAYPOINTS.length - 1]];

const SAMPLES = 240;
/** The walk as evenly spaced points: x, z, heading, three numbers each. Built once. */
const WALK = (() => {
  // A Catmull-Rom curve through the waypoints, sampled finely, then re-sampled by distance.
  const fine: [number, number][] = [];
  const n = WAYPOINTS.length;
  const at = (i: number) => WAYPOINTS[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      fine.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  fine.push([at(n - 1)[0], at(n - 1)[1]]);
  const run: number[] = [0];
  for (let i = 1; i < fine.length; i++) run.push(run[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = run[run.length - 1];
  const out = new Float32Array((SAMPLES + 1) * 3);
  let j = 0;
  for (let s = 0; s <= SAMPLES; s++) {
    const d = (s / SAMPLES) * total;
    while (j < run.length - 2 && run[j + 1] < d) j++;
    const span = run[j + 1] - run[j] || 1;
    const t = (d - run[j]) / span;
    const x = fine[j][0] + (fine[j + 1][0] - fine[j][0]) * t;
    const z = fine[j][1] + (fine[j + 1][1] - fine[j][1]) * t;
    out[s * 3] = x;
    out[s * 3 + 1] = z;
    out[s * 3 + 2] = Math.atan2(fine[j + 1][0] - fine[j][0], fine[j + 1][1] - fine[j][1]);
  }
  return { points: out, length: total };
})();

export const WALK_LENGTH = WALK.length;

/** Scratch for walkAt: x, z, heading. */
export interface WalkSpot {
  x: number;
  z: number;
  heading: number;
}

/** Where the walk is at `u` (0 at the Ferris wheel's awning, 1 at the carousel's). Allocates nothing. */
export function walkAt(u: number, out: WalkSpot): WalkSpot {
  const f = Math.max(0, Math.min(1, u)) * SAMPLES;
  const i = Math.min(SAMPLES - 1, Math.floor(f));
  const t = f - i;
  const p = WALK.points;
  out.x = p[i * 3] + (p[i * 3 + 3] - p[i * 3]) * t;
  out.z = p[i * 3 + 1] + (p[i * 3 + 4] - p[i * 3 + 1]) * t;
  let dh = p[i * 3 + 5] - p[i * 3 + 2];
  if (dh > Math.PI) dh -= Math.PI * 2;
  if (dh < -Math.PI) dh += Math.PI * 2;
  out.heading = p[i * 3 + 2] + dh * t;
  return out;
}

/** How far along the walk walker `i` is at `t` seconds, 0 to 1. */
export function walkerU(t: number, i: number): number {
  const u = t / WALK_SECONDS + i / WALKERS + (jit(i, 5) - 0.5) * 0.05;
  return u - Math.floor(u);
}

/* ── the gulls ────────────────────────────────────────────────────── */

/**
 * The gulls: each glides round a slow oval of its own, over the sea or
 * along a strip, never over the tray. x, z of the oval's middle, its
 * half-width and half-length, how high, seconds a lap.
 */
export const GULLS: readonly { x: number; z: number; rx: number; rz: number; y: number; lap: number }[] = [
  { x: -2.3, z: -8.75, rx: 1.0, rz: 0.42, y: 1.5, lap: 31 },
  { x: 2.5, z: -8.6, rx: 0.9, rz: 0.4, y: 1.35, lap: 37 },
  { x: -3.42, z: -1.6, rx: 0.1, rz: 2.2, y: 1.95, lap: 43 },
  { x: 3.42, z: 0.4, rx: 0.1, rz: 2.4, y: 1.9, lap: 47 },
];
/** How far a gull's wing tip reaches from its middle. */
export const GULL_REACH = 0.42;

/** Where gull `i` is at `t`: x, y, z written into `out`, its heading returned. */
export function gullAt(t: number, i: number, out: { x: number; y: number; z: number }): number {
  const g = GULLS[i];
  const a = (t / g.lap) * Math.PI * 2 * (i % 2 ? -1 : 1) + i * 1.9;
  out.x = g.x + Math.cos(a) * g.rx;
  out.z = g.z + Math.sin(a) * g.rz;
  out.y = g.y + 0.07 * Math.sin(t * 0.6 + i * 2.1);
  const dir = i % 2 ? -1 : 1;
  return Math.atan2(-Math.sin(a) * g.rx * dir, Math.cos(a) * g.rz * dir);
}

/** How far apart the piles stand down the sides of the pier, and how far outside its edge. */
export const PILE_STEP = 0.9;
export const PILE_OUT = 0.1;
/** The round decks stand on a ring of piles: this many to the full circle, for the end platform and for a ride's deck. */
export const END_PILES = 12;
export const RIDE_PILES = 10;

/**
 * Where the pier's piles stand in the water, a hand outside its edge:
 * down both sides and round the three round decks. The sea's shader
 * works out the same places (fairLife.tsx); change the two together.
 */
export function pileSpots(): [number, number][] {
  const out: [number, number][] = [];
  const keep = (x: number, z: number) => {
    if (seaDistance(x, z) > 0.03) out.push([x, z]);
  };
  for (let k = -12; k < 12; k++) {
    const z = k * PILE_STEP + PILE_STEP / 2 - 0.3;
    if (z > 9.5 || z < DECK_END) continue;
    for (const s of [-1, 1]) keep(s * (DECK_HALF + PILE_OUT), z);
  }
  const ring = (cx: number, cz: number, r: number, n: number) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      keep(cx + Math.sin(a) * (r + PILE_OUT), cz - Math.cos(a) * (r + PILE_OUT));
    }
  };
  ring(ROUND_END[0], ROUND_END[1], ROUND_END[2], END_PILES);
  for (const [cx, cz, r] of RIDE_DECKS) ring(cx, cz, r, RIDE_PILES);
  return out;
}

/** Points along every edge of the pier, a pace apart, with the way the edge runs there: x, z, heading. For the kerb. */
export function edgeSpots(step = 0.3): [number, number, number][] {
  const out: [number, number, number][] = [];
  const keep = (x: number, z: number, heading: number) => {
    if (seaDistance(x, z) > -0.02) out.push([x, z, heading]);
  };
  for (let z = DECK_END + step / 2; z < 9.6; z += step) for (const s of [-1, 1]) keep(s * DECK_HALF, z, 0);
  for (let x = -DECK_HALF + step / 2; x < DECK_HALF; x += step) keep(x, DECK_END, Math.PI / 2);
  const ring = (cx: number, cz: number, r: number) => {
    const n = Math.round((Math.PI * 2 * r) / step);
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * Math.PI * 2;
      keep(cx + Math.sin(a) * r, cz - Math.cos(a) * r, Math.PI / 2 - a);
    }
  };
  ring(ROUND_END[0], ROUND_END[1], ROUND_END[2]);
  for (const [cx, cz, r] of RIDE_DECKS) ring(cx, cz, r);
  return out;
}
