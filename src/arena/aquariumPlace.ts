import { TUNING } from '../game/tuning';

/*
  Where things are at the Aquarium (a coin-shop battlefield, built
  14 Dec 2026), written down once so the board's own pieces
  (aquariumBoard.tsx), its life (aquariumLife.tsx) and its tests
  (tests/aquarium.test.ts) cannot disagree about it.

  The board is the visitors' floor of a walk-through aquarium hall and
  its four walls are tanks. The camera looks almost straight down, so a
  tank is seen two ways at once: its glass front (the wall's inner
  face, a strip of lit water with sand and coral along the bottom of
  it) and its open top (the top of the wall, where you look down into
  the water between two brushed rails). The fish are therefore on the
  TOPS of the walls, lying in the water the way fish do in a pond seen
  from a bridge, and the bigger animals cross the far wall's glass,
  which is the one face a phone shows whole.
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;
/** The middle line of a long wall's top, and of an end wall's. */
export const WALL_X = halfW + wallThickness / 2;
export const WALL_Z = halfD + wallThickness / 2;
/** How high the walls are: the tanks' rims. */
export const RIM_Y = wallHeight;

/**
 * The open top of a tank: how wide the water is between the two rails,
 * and how high above the wall's own top the tank's bed, the fish and
 * the water lie. The rails stand higher than all three.
 */
export const TANK = {
  rail: 0.055,
  railHeight: 0.085,
  water: wallThickness - 2 * 0.055,
  bedY: wallHeight + 0.012,
  fishY: wallHeight + 0.034,
  waterY: wallHeight + 0.05,
  /** Each wall is a row of tanks this long, a brace across the top between one and the next. */
  module: innerWidth / 4,
} as const;

/* ── the fish on the wall tops ────────────────────────────────────── */

/** A fish before scaling: how long it is nose to tail, and how deep, lying on its side in the water. */
export const FISH = { length: 0.3, depth: 0.13 } as const;

/**
 * A school: which tank it is in (0 the left-hand wall, 1 the right, 2
 * the near wall), how many fish, what color and how big they are, how
 * long a lap of the tank takes and how far round it the school starts.
 */
export interface School {
  wall: 0 | 1 | 2;
  count: number;
  color: string;
  size: number;
  lap: number;
  start: number;
}

/*
  Colors: a butter yellow, a white, a pale rose, a silver-blue and a
  soft mint: all a long way paler than the face colors they are nearest,
  and none of them is on the floor the dice land on.
*/
export const SCHOOLS: readonly School[] = [
  { wall: 0, count: 5, color: '#f6e08a', size: 1.0, lap: 52, start: 0.02 },
  { wall: 0, count: 4, color: '#f4f8fb', size: 0.86, lap: 44, start: 0.37 },
  { wall: 0, count: 5, color: '#f5b8b0', size: 0.92, lap: 60, start: 0.68 },
  { wall: 1, count: 5, color: '#f4f8fb', size: 0.9, lap: 48, start: 0.12 },
  { wall: 1, count: 4, color: '#f6e08a', size: 1.05, lap: 58, start: 0.45 },
  { wall: 1, count: 5, color: '#a9e6d4', size: 0.88, lap: 50, start: 0.8 },
  { wall: 2, count: 4, color: '#f5b8b0', size: 0.95, lap: 40, start: 0.3 },
  { wall: 2, count: 3, color: '#f4f8fb', size: 0.82, lap: 46, start: 0.78 },
];

export const FISH_COUNT = SCHOOLS.reduce((n, s) => n + s.count, 0);

/** How far each way a school swims along its tank, and how far either side of the tank's middle line. */
export const SWIM = {
  long: halfD - 0.42,
  short: halfW - 0.42,
  across: 0.085,
} as const;

/**
 * Where fish `k` of school `s` is at `t` seconds: `out` is filled with
 * x, z and the way it is heading (radians about y; 0 is toward the
 * player). A school laps its tank on a long thin loop, down one side
 * of the water and back up the other, at one steady speed all the way
 * round, so each fish keeps its own length of water behind the one in
 * front. (The loop was an ellipse swum like a pendulum at first: the
 * fish slowed to nothing at each end of the tank and the whole school
 * piled up there into one pale lump.) Allocates nothing.
 */
export function fishAt(t: number, s: number, k: number, out: { x: number; z: number; heading: number }): void {
  const school = SCHOOLS[s];
  const side = (jit(s * 17 + k, 2) - 0.5) * 0.05;
  // The loop: two straights `2 * h` long, joined by a half turn of radius `r` at each end.
  const reach = school.wall === 2 ? SWIM.short : SWIM.long;
  const r = SWIM.across * 0.75 + side * 0.4;
  const h = reach - r;
  const lap = 4 * h + 2 * Math.PI * r;
  // Each fish a length behind the last (measured on the middle fish's loop, so they keep station), and a little to one side.
  const u = t / school.lap + school.start - k * 0.019 + (jit(s * 17 + k, 1) - 0.5) * 0.006;
  let d = (u - Math.floor(u)) * lap;
  let along: number;
  let across: number;
  let goAlong: number;
  let goAcross: number;
  if (d < 2 * h) {
    along = h - d;
    across = r;
    goAlong = -1;
    goAcross = 0;
  } else if ((d -= 2 * h) < Math.PI * r) {
    const a = d / r;
    along = -h - r * Math.sin(a);
    across = r * Math.cos(a);
    goAlong = -Math.cos(a);
    goAcross = -Math.sin(a);
  } else if ((d -= Math.PI * r) < 2 * h) {
    along = -h + d;
    across = -r;
    goAlong = 1;
    goAcross = 0;
  } else {
    const a = (d - 2 * h) / r;
    along = h + r * Math.sin(a);
    across = -r * Math.cos(a);
    goAlong = Math.cos(a);
    goAcross = Math.sin(a);
  }
  across += side;
  // A slow wag of the tail on top of the way it is going.
  const wag = Math.sin(t * 2.1 + s * 1.7 + k * 2.3) * 0.16;
  if (school.wall === 2) {
    out.x = along;
    out.z = WALL_Z + across;
    out.heading = Math.atan2(goAlong, goAcross) + wag;
  } else {
    out.x = (school.wall === 0 ? -WALL_X : WALL_X) + across;
    out.z = along;
    out.heading = Math.atan2(goAcross, goAlong) + wag;
  }
}

/* ── the ray on the far wall's top ────────────────────────────────── */

/** The ray in the far tank, seen from above: how wide across its wings, and how long a lap takes. */
export const RAY = { span: 0.3, lap: 34 } as const;

/** Where the ray is at `t`: it glides the length of the far tank and back on a thin loop. */
export function rayAt(t: number, out: { x: number; z: number; heading: number }): void {
  const a = (t / RAY.lap) * Math.PI * 2 + 1.1;
  out.x = Math.cos(a) * (SWIM.short - 0.1);
  out.z = -WALL_Z + Math.sin(a) * 0.035;
  out.heading = Math.atan2(-Math.sin(a) * (SWIM.short - 0.1), Math.cos(a) * 0.035);
}

/* ── the sea turtle behind the far wall's glass ───────────────────── */

/**
 * The sea turtle crosses the far tank, behind the glass of the far
 * wall's inner face: a flat figure lying on the glass, drawn from
 * above the way a turtle is always drawn, which is how one looks from
 * the side of a tank as it banks away. `u` is across the wall and `v`
 * up it, measured from the middle of the wall's foot.
 */
export const TURTLE = {
  /** Nose to tail, and across the front flippers, before `scale`. */
  length: 0.5,
  span: 0.52,
  scale: 1.25,
  /** How far it swims either side of the middle, how high the middle of its path is, and how far up and down it goes. */
  reach: 1.55,
  height: 0.76,
  rise: 0.11,
  /** One crossing there and back, in seconds. */
  lap: 44,
  /** How far it stands off the wall the dice bounce off: a few millimetres, like a sticker. */
  proud: 0.007,
} as const;

/** Where the turtle is at `t`, and which way it is facing in the plane of the glass (radians; 0 is toward +u). A figure of eight laid on its side. */
export function turtleAt(t: number, out: { u: number; v: number; facing: number }): void {
  const a = (t / TURTLE.lap) * Math.PI * 2;
  out.u = Math.sin(a) * TURTLE.reach;
  out.v = TURTLE.height + Math.sin(a * 2) * TURTLE.rise;
  out.facing = Math.atan2(Math.cos(a * 2) * 2 * TURTLE.rise, Math.cos(a) * TURTLE.reach);
}

/** How far its front flippers are swept back at `t`, -1..1: a slow stroke. */
export function strokeAt(t: number): number {
  return Math.sin(t * 1.5);
}

/* ── bubbles up the far wall's glass ──────────────────────────────── */

/** Streams of bubbles rising behind the far wall's glass: where each starts (across the wall), and how many bubbles in each. */
export const BUBBLE_STREAMS: readonly number[] = [-1.86, -0.42, 1.12, 1.98];
export const BUBBLES_EACH = 4;
export const BUBBLE_SECONDS = 6;
/** The glass of a wall's face: from the top of the plinth to the underside of the top rail. */
export const GLASS = { from: 0.21, to: wallHeight - 0.1 } as const;

/**
 * Bubble `k` of stream `s` at `t`: how far up the glass it is (0..1),
 * how far it has wandered sideways, and how big it is (it swells as it
 * rises, and is nothing at both ends, so none ever pops into being).
 */
export function bubbleAt(t: number, s: number, k: number, out: { rise: number; sway: number; size: number }): void {
  const phase = t / BUBBLE_SECONDS + k / BUBBLES_EACH + jit(s, 4) * 0.7;
  const rise = phase - Math.floor(phase);
  out.rise = rise;
  out.sway = Math.sin(rise * 9 + s * 2.1 + k) * 0.03;
  out.size = Math.min(1, rise * 8, (1 - rise) * 6) * (0.6 + 0.4 * rise);
}

/* ── the far corners ──────────────────────────────────────────────── */

/**
 * The jellyfish tank on the far left corner: a tall glass cylinder
 * standing on the corner of the wall. Measured from the corner's own
 * foot.
 */
export const JELLY_TANK = { radius: 0.3, foot: wallHeight + 0.07, height: 0.96 } as const;
/**
 * The jellies in it: how far out each swims and where round the tank it
 * starts, how big its bell is, its color, and where in the bob it
 * starts. They swim slowly round the tank one after another, lying
 * well over on their sides, because the camera is overhead: upright, a
 * jellyfish seen from above is a plain disc, and three of them in a
 * blue tube were three scoops in a cup. Lying over, each is the shape
 * everybody draws: a dome with its arms trailing behind it.
 */
export const JELLIES: readonly { r: number; a: number; bell: number; color: string; phase: number }[] = [
  { r: 0.125, a: 0.5, bell: 0.11, color: '#ffb9dc', phase: 0 },
  { r: 0.13, a: 2.6, bell: 0.1, color: '#a6e6ff', phase: 2.1 },
  { r: 0.125, a: 4.7, bell: 0.094, color: '#ffe6a6', phase: 4.0 },
];
/** How far over from upright a jelly lies (radians), how long a lap of the tank takes, and how long its longest arm is (in bells). */
export const JELLY_SWIM = { lean: 1.12, lap: 46, arm: 1.6 } as const;

/**
 * Where jelly `i` is at `t`: how high it floats (from the tank's
 * foot), how far its bell is squeezed (0 open, 1 squeezed: it
 * squeezes, rises, opens and sinks), and how far round the tank it has
 * swum (radians).
 */
export function jellyAt(t: number, i: number, out: { y: number; squeeze: number; around: number }): void {
  const j = JELLIES[i];
  const a = t * 0.55 + j.phase;
  // High in the tank, near its open top, where the camera sees them best.
  out.y = JELLY_TANK.height * 0.7 + Math.sin(a) * JELLY_TANK.height * 0.08 + Math.sin(a * 2.3 + 1) * 0.02;
  out.squeeze = 0.5 + 0.5 * Math.sin(t * 1.6 + j.phase * 1.3);
  out.around = j.a + (t / JELLY_SWIM.lap) * Math.PI * 2;
}

/**
 * The porthole tank on the far right corner: a round tank like a big
 * ship's porthole, tipped well back so that from overhead it is a
 * round window and not a line, and set outward so nothing of it is
 * over the tray. Measured from the corner's own foot.
 */
export const PORTHOLE = { hubX: 0.2, hubY: wallHeight + 0.07 + 0.36, hubZ: 0.1, radius: 0.4, tilt: 1.0, lap: 16 } as const;

/* ── the fish bowls on the retreat's posts ────────────────────────── */

/** How far in toward the board, and how far toward the player, each bowl is carried from its post. */
export const BOWL = { inward: 0.36, fore: 0.3, radius: 0.25, lap: 11 } as const;

/* ── the hall ─────────────────────────────────────────────────────── */

/**
 * The blue light the tanks throw on the hall's carpet: an even band of
 * it along the foot of each long wall and one beyond the big window,
 * brightest against the tank and gone by the far edge of the band, and
 * fading away toward both of its ends. (It was eleven separate round
 * pools at first, and the carpet looked blotchy with them.) `from` and
 * `to` are the ends of the bright edge (x, z); `reach` is how far the
 * light spills and which way (x, z); `fade` is how much of each end
 * fades out; `strength` scales the light.
 */
export const LIGHT_BANDS: readonly { from: readonly [number, number]; to: readonly [number, number]; reach: readonly [number, number]; fade: number; strength: number }[] = [
  { from: [-2.82, -5.0], to: [-2.82, 5.0], reach: [-1.55, 0], fade: 1.1, strength: 1 },
  { from: [2.82, -5.0], to: [2.82, 5.0], reach: [1.55, 0], fade: 1.1, strength: 1 },
  { from: [-3.3, -7.0], to: [3.3, -7.0], reach: [0, -2.3], fade: 1.3, strength: 0.9 },
];

/** The bubble lamps: a tall tube of lit water with bubbles going up it. How big, and how long a bubble takes. */
export const TUBE = { radius: 0.13, height: 0.95, bubbles: 5, seconds: 4.5 } as const;

/**
 * The visitor: a child who walks along the right-hand tank looking at
 * the fish, stops, points, and walks back. Where the walk runs, how
 * big the child is drawn, and how long there and back takes.
 */
export const VISITOR = { x: 3.32, zFar: -3.3, zNear: -0.7, scale: 1.7, width: 0.3, height: 0.58, lap: 30 } as const;

const ease = (k: number) => {
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return c * c * (3 - 2 * c);
};

/**
 * Where the visitor is at `t`: how far along the walk (0 the far end,
 * 1 the near end), which way they are turned (radians about y: 0 facing the player,
 * a quarter turn less to face the tank, which is how they stand), how
 * far the pointing arm is raised (0..1), and how much they are
 * stepping (0 standing, 1 walking). Walk, stand and point, walk
 * back, stand and point. Nothing jumps.
 */
export function visitorAt(t: number, out: { along: number; turn: number; point: number; step: number }): void {
  const s = (((t / VISITOR.lap) % 1) + 1) % 1;
  // 0..0.34 walk toward the player, ..0.5 stand, ..0.84 walk away, ..1 stand. Standing, the child faces the tank.
  const Q = Math.PI / 2;
  if (s < 0.34) {
    const k = s / 0.34;
    out.along = ease(k);
    out.turn = -Q * (1 - ease(k * 6)) - Q * ease((k - 0.86) / 0.14);
    out.point = 0;
    out.step = ease(k * 8) * (1 - ease((k - 0.875) / 0.125));
  } else if (s < 0.5) {
    const k = (s - 0.34) / 0.16;
    out.along = 1;
    out.turn = -Q;
    out.point = ease(k * 4) * (1 - ease((k - 0.78) / 0.22));
    out.step = 0;
  } else if (s < 0.84) {
    const k = (s - 0.5) / 0.34;
    out.along = 1 - ease(k);
    out.turn = -Q - Q * ease(k * 6) + Q * ease((k - 0.86) / 0.14);
    out.point = 0;
    out.step = ease(k * 8) * (1 - ease((k - 0.875) / 0.125));
  } else {
    const k = (s - 0.84) / 0.16;
    out.along = 0;
    out.turn = -Q;
    out.point = ease(k * 4) * (1 - ease((k - 0.78) / 0.22));
    out.step = 0;
  }
}

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: the ends of the visitor's walk at the child's outer
 * shoulder, and the bubble lamps beyond the far corners.
 */
export const LANE_POINTS: readonly (readonly [number, number])[] = [
  [VISITOR.x + (VISITOR.width / 2) * VISITOR.scale, VISITOR.zFar],
  [VISITOR.x + (VISITOR.width / 2) * VISITOR.scale, VISITOR.zNear],
];
