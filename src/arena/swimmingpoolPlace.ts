import { CORNER_TOWERS, RETREAT_POOL, RETREAT_POOL_RADIUS } from '../game/stations';
import { TUNING } from '../game/tuning';

/*
  Where things are at the Swimming Pool (a coin-shop battlefield, built
  14 Dec 2026), written down once so the board's own pieces
  (swimmingpoolBoard.tsx), its life (swimmingpoolLife.tsx) and its
  tests (tests/swimmingpool.test.ts) cannot disagree about it.

  The board is a tiled basin with a coping round its top, and the water
  is all around it: a lap pool lies in the strip each side, from beside
  the cabanas to short of the player's pads. Swimmers do lengths in
  them, keeping to the right of their lane as swimmers do, so each one
  goes up one side of a long thin loop and back down the other. A
  spiral slide on the far right corner lets a child out into the
  right-hand pool; a lifeguard watches the left-hand one from a chair
  on the far left corner.
*/

/** Deterministic 0..1 from a number and a channel. Never the random function: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
export const HALF_W = innerWidth / 2;
export const HALF_D = innerDepth / 2;
/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;
/** The middle line of a long wall's top, and of an end wall's. */
export const WALL_X = HALF_W + wallThickness / 2;
export const WALL_Z = HALF_D + wallThickness / 2;
/** How high the walls are. */
export const RIM_Y = wallHeight;
/** The outside faces of the walls. */
export const OUT_X = HALF_W + wallThickness;
export const OUT_Z = HALF_D + wallThickness;

/* ── the two lap pools ────────────────────────────────────────────── */

/**
 * A lap pool, on the right; the left one is its mirror image. `inner`
 * and `outer` are the water's edges across the strip, `far` and `near`
 * its ends. The kerb round it is `kerb` wide and stands `kerbTop`
 * above the paving; the tiled bottom and the water lie `bottomY` and
 * `waterY` above the paving.
 */
export const POOL = {
  inner: OUT_X + 0.18,
  outer: 4.62,
  far: -5.5,
  near: 3.4,
  kerb: 0.16,
  kerbTop: 0.085,
  bottomY: 0.012,
  waterY: 0.05,
} as const;
export const POOL_WIDE = POOL.outer - POOL.inner;
export const POOL_LONG = POOL.near - POOL.far;
/** The way the water's own pattern drifts (water.tsx's `flow`), toward the far end, in units a second. */
export const FLOW = 0.1;

/** The paddling pool by the pads (every battlefield has a pond there, ThemedArena.tsx): where it is, how big, and how high this board's own water lies on it. */
export const PADDLING = { x: RETREAT_POOL[0], z: RETREAT_POOL[1], r: RETREAT_POOL_RADIUS, y: 0.2 } as const;

/**
 * The lane the swimmers use: its middle at each end, and how far either
 * side of that they keep there (`half`). Going away from the player a
 * swimmer keeps a straight line on the side nearer the board; coming
 * back they swing wide of it, furthest (`pass` from the lane's middle)
 * half way down the pool, which is where two swimmers half a loop
 * apart always meet. The lane rope floats beyond all of it.
 */
export const LANE = { x: 3.33, half: 0.14, pass: 0.31, rope: 3.93 } as const;
/** How fast a swimmer goes, in units a second: every one the same, so nobody ever catches anybody up. */
export const SWIM_SPEED = 0.3;

/**
 * A swimmer: which pool (-1 the left, 1 the right), the two ends of
 * the lengths they swim, how far round their loop they start (0..1),
 * how wide of the lane's middle they come back down it (LANE.pass
 * where somebody is coming the other way, LANE.half where nobody is),
 * and what they wear.
 */
export interface Swimmer {
  side: -1 | 1;
  far: number;
  near: number;
  start: number;
  pass: number;
  cap: string;
  suit: string;
  skin: string;
}

/*
  Two in the left-hand pool, half a loop apart, so they pass in the
  middle of every length; one in the right-hand pool, which keeps its
  far end for the slide and its near end for the swim ring. Caps and
  suits in the pool's own muted colors, none of them a face color.
*/
export const SWIMMERS: readonly Swimmer[] = [
  { side: -1, far: -4.75, near: 2.2, start: 0.0, pass: LANE.pass, cap: '#da7e6a', suit: '#2f6a8a', skin: '#e0b48c' },
  { side: -1, far: -4.75, near: 2.2, start: 0.5, pass: LANE.pass, cap: '#e3c05c', suit: '#5a4a7a', skin: '#b98660' },
  { side: 1, far: -3.2, near: 1.2, start: 0.3, pass: LANE.half, cap: '#ece2ca', suit: '#b0564a', skin: '#d9a57c' },
];

/**
 * How big a swimmer is drawn, and what one measures before that: how
 * long (nose of the reaching hand to the toes), how wide across the
 * back, how far out from the middle of the back the outside of an arm
 * is (`reach`), and how far behind the middle of the back the hips and
 * the feet are.
 */
export const SWIMMER = { scale: 1.7, length: 0.56, width: 0.17, reach: 0.117, hips: 0.11, feet: 0.3 } as const;
/** The least water two swimmers leave between their arms as they pass. */
export const PASS_GAP = 0.03;

/*
  A swimmer's loop, laid out once as points an equal step apart, so
  that a swimmer only ever looks their place up and goes round at one
  steady speed whatever the shape is: [across the lane from its middle
  (away from the board is +), along it from the middle of the length
  (toward the player is +)].
*/
const LOOP_STEPS = 1024;
function layLoop(s: Swimmer): { points: Float32Array; length: number } {
  const r = LANE.half;
  const h = (s.near - s.far) / 2 - r;
  const raw: number[] = [];
  const fine = 0.004;
  // Away from the player, straight, on the side of the lane nearer the board.
  for (let i = 0, n = Math.ceil((2 * h) / fine); i < n; i++) raw.push(-r, h - (2 * h * i) / n);
  // Round at the far wall.
  for (let i = 0, n = Math.ceil((Math.PI * r) / fine); i < n; i++) {
    const a = (Math.PI * i) / n;
    raw.push(-r * Math.cos(a), -h - r * Math.sin(a));
  }
  // Back toward the player, swinging wide of whoever is coming the other way: widest half way, and straight again at each end.
  for (let i = 0, n = Math.ceil((2 * h) / fine); i < n; i++) {
    const along = -h + (2 * h * i) / n;
    const c = Math.cos((Math.PI * along) / (2 * h));
    raw.push(r + (s.pass - r) * c * c, along);
  }
  // Round at the near wall.
  for (let i = 0, n = Math.ceil((Math.PI * r) / fine); i < n; i++) {
    const a = (Math.PI * i) / n;
    raw.push(r * Math.cos(a), h + r * Math.sin(a));
  }
  raw.push(-r, h);
  const count = raw.length / 2;
  const gone = new Float64Array(count);
  for (let i = 1; i < count; i++) gone[i] = gone[i - 1] + Math.hypot(raw[i * 2] - raw[i * 2 - 2], raw[i * 2 + 1] - raw[i * 2 - 1]);
  const length = gone[count - 1];
  const points = new Float32Array((LOOP_STEPS + 1) * 2);
  let j = 0;
  for (let i = 0; i <= LOOP_STEPS; i++) {
    const d = (i / LOOP_STEPS) * length;
    while (j < count - 2 && gone[j + 1] < d) j++;
    const k = gone[j + 1] > gone[j] ? (d - gone[j]) / (gone[j + 1] - gone[j]) : 0;
    points[i * 2] = raw[j * 2] + (raw[j * 2 + 2] - raw[j * 2]) * k;
    points[i * 2 + 1] = raw[j * 2 + 1] + (raw[j * 2 + 3] - raw[j * 2 + 1]) * k;
  }
  return { points, length };
}
const LOOPS = SWIMMERS.map(layLoop);

/** How long a swimmer's loop is: two lengths and the two turns. */
export function loopLength(s: Swimmer): number {
  return LOOPS[SWIMMERS.indexOf(s)].length;
}

/** How far round the loop (in units) a swimmer has got when they come out of the turn at the far wall; they come out of the near one at 0. */
export function farTurnEnds(i: number): number {
  const s = SWIMMERS[i];
  return s.near - s.far - 2 * LANE.half + Math.PI * LANE.half;
}

/**
 * Where swimmer `i` is at `t` seconds: `out` is filled with x, z and
 * the way they are heading (radians about y; 0 is toward the player).
 * Up one side of the lane and back down the other, a half turn at each
 * wall, all of it at one steady speed. Allocates nothing.
 */
export function swimAt(t: number, i: number, out: { x: number; z: number; heading: number }): void {
  const s = SWIMMERS[i];
  const loop = LOOPS[i];
  const u = (t * SWIM_SPEED) / loop.length + s.start;
  const f = (u - Math.floor(u)) * LOOP_STEPS;
  const n = Math.min(LOOP_STEPS - 1, Math.floor(f));
  const k = f - n;
  const p = loop.points;
  const across = p[n * 2] + (p[n * 2 + 2] - p[n * 2]) * k;
  const along = p[n * 2 + 1] + (p[n * 2 + 3] - p[n * 2 + 1]) * k;
  out.x = s.side * (LANE.x + across);
  out.z = (s.near + s.far) / 2 + along;
  // The way they are going, from a little behind to a little ahead, so that the heading does not step from point to point.
  const a = (n + LOOP_STEPS - 2) % LOOP_STEPS;
  const b = (n + 3) % LOOP_STEPS;
  // Between the two, the nearer to `b` the further through the step they are.
  const a1 = (a + 1) % LOOP_STEPS;
  const b1 = (b + 1) % LOOP_STEPS;
  const goAcross = p[b * 2] + (p[b1 * 2] - p[b * 2]) * k - (p[a * 2] + (p[a1 * 2] - p[a * 2]) * k);
  const goAlong = p[b * 2 + 1] + (p[b1 * 2 + 1] - p[b * 2 + 1]) * k - (p[a * 2 + 1] + (p[a1 * 2 + 1] - p[a * 2 + 1]) * k);
  out.heading = Math.atan2(s.side * goAcross, goAlong);
}

/** How fast the arms go round, in radians a second, and how far apart in their stroke one swimmer is from the next. */
export const STROKE = { rate: 3.1, apart: 2.1 } as const;

/** How far round its stroke a swimmer's arms are at `t` (radians): one arm reaches as the other pulls. */
export function strokeAt(t: number, i: number): number {
  return t * STROKE.rate + i * STROKE.apart;
}

/**
 * The flutter kick: how many times a second each leg goes up and down,
 * how far it swings from the hip either way (radians), and how far
 * apart in their kick one swimmer is from the next.
 */
export const KICK = { hz: 2.4, swing: 0.36, apart: 1.7 } as const;

/** How far round its kick a swimmer is at `t` (radians): the legs go opposite ways, a whole kick every 2 pi. */
export function kickPhase(t: number, i: number): number {
  return t * KICK.hz * Math.PI * 2 + i * KICK.apart;
}

/** How far leg `leg` (0 the left, 1 the right) of swimmer `i` is swung up from the hip at `t`, in radians: one up as the other is down, and never still. */
export function legAt(t: number, i: number, leg: number): number {
  return (leg ? -1 : 1) * KICK.swing * Math.sin(kickPhase(t, i));
}

/*
  The white water a swimmer leaves. Every bit of it is born at one
  moment in one place and STAYS in that place while it spreads and
  fades; the swimmer goes on without it. Three kinds:

  - a splash where a foot comes up, two to a kick, one foot and then
    the other, so the kick is what makes them;
  - a ring where a hand goes in ahead of the shoulder, one to each
    half of the stroke, so a line of them is left down each side;
  - a bigger push of white water at the wall, as the swimmer comes out
    of a turn.

  Each swimmer has FOAM.each of them to show, in a fixed order: the
  kicks, the hands, the wall.
*/
export const FOAM = {
  kicks: 6,
  hands: 2,
  each: 9,
  /** How long a splash from a foot lasts, how big it is born, how big it has spread when it goes, and how bright it is at first (0..1). */
  kick: { seconds: 1.1, from: 0.028, to: 0.085, bright: 0.5 },
  /** The same for the ring a hand leaves. */
  hand: { seconds: 1.4, from: 0.03, to: 0.11, bright: 0.3 },
  /** The same for the push off the wall. */
  wall: { seconds: 1.3, from: 0.08, to: 0.26, bright: 0.6 },
  /** How far either side of the swimmer's middle line a foot comes up, before the swimmer's scale. */
  footOut: 0.05,
  /** How far ahead of the middle of the back, and how far out, a hand goes in, before the swimmer's scale. */
  handAhead: 0.27,
  handOut: 0.09,
} as const;

const FOAM_AT = { x: 0, z: 0, heading: 0 };

/** One piece of foam: where it lies, how big across (its radius), and how bright (0 none). */
export interface Foam {
  x: number;
  z: number;
  size: number;
  bright: number;
}

function foamOut(out: Foam, age: number, look: { seconds: number; from: number; to: number; bright: number }): void {
  const k = age / look.seconds;
  if (k < 0 || k >= 1) {
    out.size = 0;
    out.bright = 0;
    return;
  }
  // It spreads fast and then slowly, and fades as it goes; it does not snap on, either.
  out.size = look.from + (look.to - look.from) * (1 - (1 - k) * (1 - k));
  out.bright = look.bright * (1 - k) * Math.sqrt(1 - k) * Math.min(1, age / 0.06);
}

/**
 * Piece `j` (0..FOAM.each - 1) of swimmer `i`'s foam at `t`. Where it
 * lies is where the swimmer's foot, or hand, or the wall WAS at the
 * moment it was made: it does not follow the swimmer. Allocates
 * nothing.
 */
export function foamAt(t: number, i: number, j: number, out: Foam): void {
  const scale = SWIMMER.scale;
  if (j < FOAM.kicks) {
    // A foot comes up at every half kick: the left at a quarter of the way round, the right at three quarters.
    const count = Math.floor(kickPhase(t, i) / Math.PI - 0.5);
    // This slot's splash is the newest one whose number, counted in sixes, is `j`.
    const m = count - ((((count - j) % FOAM.kicks) + FOAM.kicks) % FOAM.kicks);
    const born = ((m + 0.5) * Math.PI - i * KICK.apart) / (KICK.hz * Math.PI * 2);
    swimAt(born, i, FOAM_AT);
    const out0 = (((m % 2) + 2) % 2 ? 1 : -1) * FOAM.footOut * scale;
    const back = SWIMMER.feet * scale;
    out.x = FOAM_AT.x - Math.sin(FOAM_AT.heading) * back + Math.cos(FOAM_AT.heading) * out0;
    out.z = FOAM_AT.z - Math.cos(FOAM_AT.heading) * back - Math.sin(FOAM_AT.heading) * out0;
    foamOut(out, t - born, FOAM.kick);
  } else if (j < FOAM.kicks + FOAM.hands) {
    // A hand goes in at every half stroke: the right at 0, the left half way round.
    const count = Math.floor(strokeAt(t, i) / Math.PI);
    const slot = j - FOAM.kicks;
    const m = count - ((((count - slot) % FOAM.hands) + FOAM.hands) % FOAM.hands);
    const born = (m * Math.PI - i * STROKE.apart) / STROKE.rate;
    swimAt(born, i, FOAM_AT);
    const out0 = (((m % 2) + 2) % 2 ? -1 : 1) * FOAM.handOut * scale;
    const ahead = FOAM.handAhead * scale;
    out.x = FOAM_AT.x + Math.sin(FOAM_AT.heading) * ahead + Math.cos(FOAM_AT.heading) * out0;
    out.z = FOAM_AT.z + Math.cos(FOAM_AT.heading) * ahead - Math.sin(FOAM_AT.heading) * out0;
    foamOut(out, t - born, FOAM.hand);
  } else {
    // The wall: how long since they came out of the last turn, and where their feet were then.
    const s = SWIMMERS[i];
    const lap = LOOPS[i].length;
    const u = (t * SWIM_SPEED) / lap + s.start;
    const d = (u - Math.floor(u)) * lap;
    const far = farTurnEnds(i);
    const since = (d >= far ? d - far : d) / SWIM_SPEED;
    swimAt(t - since, i, FOAM_AT);
    const back = SWIMMER.feet * scale;
    out.x = FOAM_AT.x - Math.sin(FOAM_AT.heading) * back;
    out.z = FOAM_AT.z - Math.cos(FOAM_AT.heading) * back;
    foamOut(out, since, FOAM.wall);
  }
}

/* ── the water slide ──────────────────────────────────────────────── */

/**
 * The slide, on the far right corner, measured from the place the
 * corner's piece is stood (SLIDE_CORNER, on the tray's floor level). A flume winds down round a post, wider with every turn, so
 * that from overhead it is a spiral like a snail's shell; where it
 * comes round to the front it straightens and runs out over the kerb
 * into the right-hand pool.
 */
export const SLIDE = {
  /** The post the flume winds round, set outward and back so that nothing of the flume is over the tray. */
  hubX: 0.3,
  hubZ: -0.14,
  /** How far out the flume is at its top and at the bottom of the spiral. */
  rTop: 0.2,
  rFoot: 0.47,
  /** How many turns, and how high the flume's bed is at the top and at the bottom of the spiral. */
  turns: 1.25,
  yTop: wallHeight + 0.07 + 1.0,
  yFoot: wallHeight + 0.07 + 0.14,
  /** Where the chute lets out: how far beyond the corner, and how high above the water. */
  outX: 0.84,
  outY: GROUND + POOL.waterY + 0.1,
  /** Half the width of the flume. */
  half: 0.105,
} as const;

/** The spiral's length and the chute's, worked out once. */
const SPIRAL_STEPS = 48;
const spiralPoint = (k: number, out: { x: number; y: number; z: number }) => {
  // The flume comes round to the front of the post (toward the player) heading outward.
  const a = Math.PI / 2 + (1 - k) * SLIDE.turns * Math.PI * 2;
  const r = SLIDE.rTop + (SLIDE.rFoot - SLIDE.rTop) * k;
  out.x = SLIDE.hubX + Math.cos(a) * r;
  out.z = SLIDE.hubZ + Math.sin(a) * r;
  out.y = SLIDE.yTop + (SLIDE.yFoot - SLIDE.yTop) * k;
};
const SP = { x: 0, y: 0, z: 0 };
const SPIRAL_LENGTH = (() => {
  let total = 0;
  spiralPoint(0, SP);
  let px = SP.x;
  let py = SP.y;
  let pz = SP.z;
  for (let i = 1; i <= SPIRAL_STEPS; i++) {
    spiralPoint(i / SPIRAL_STEPS, SP);
    total += Math.hypot(SP.x - px, SP.y - py, SP.z - pz);
    px = SP.x;
    py = SP.y;
    pz = SP.z;
  }
  return total;
})();
const CHUTE_FROM = { x: SLIDE.hubX, y: SLIDE.yFoot, z: SLIDE.hubZ + SLIDE.rFoot };
const CHUTE_LENGTH = Math.hypot(SLIDE.outX - CHUTE_FROM.x, SLIDE.outY - CHUTE_FROM.y);
export const SLIDE_LENGTH = SPIRAL_LENGTH + CHUTE_LENGTH;
/** How far along the whole slide (0..1) the spiral ends and the chute begins. */
export const SLIDE_BEND = SPIRAL_LENGTH / SLIDE_LENGTH;

/**
 * A point on the slide's bed, `u` of the way down it (0 the top, 1
 * the mouth), from the corner's own foot: x, y, z and the way the
 * flume is heading there in plan (radians about y; 0 toward the
 * player). Allocates nothing.
 */
export function slideAt(u: number, out: { x: number; y: number; z: number; heading: number }): void {
  const c = u < 0 ? 0 : u > 1 ? 1 : u;
  if (c < SLIDE_BEND) {
    const k = c / SLIDE_BEND;
    spiralPoint(k, SP);
    out.x = SP.x;
    out.y = SP.y;
    out.z = SP.z;
    const a = Math.PI / 2 + (1 - k) * SLIDE.turns * Math.PI * 2;
    // Going round the way the angle falls.
    out.heading = Math.atan2(Math.sin(a), -Math.cos(a));
  } else {
    const k = (c - SLIDE_BEND) / (1 - SLIDE_BEND);
    out.x = CHUTE_FROM.x + (SLIDE.outX - CHUTE_FROM.x) * k;
    out.y = CHUTE_FROM.y + (SLIDE.outY - CHUTE_FROM.y) * k;
    out.z = CHUTE_FROM.z;
    out.heading = Math.PI / 2;
  }
}

/** How steeply the flume goes down round the post, and down the chute, in radians below level. */
const SPIRAL_PITCH = Math.atan2(SLIDE.yTop - SLIDE.yFoot, Math.sqrt(Math.max(1e-6, SPIRAL_LENGTH * SPIRAL_LENGTH - (SLIDE.yTop - SLIDE.yFoot) ** 2)));
const CHUTE_PITCH = Math.atan2(CHUTE_FROM.y - SLIDE.outY, SLIDE.outX - CHUTE_FROM.x);
/** How far either side of the bend (in parts of the whole slide) a rider's tilt goes over from the one to the other. */
const BEND_EASE = 0.05;

/**
 * How steeply the slide's bed goes down `u` of the way along it, in
 * radians below level: what somebody sitting in the flume is tipped
 * forward by. It eases from the spiral's slope to the chute's about
 * the bend, where the flume itself kinks.
 */
export function slidePitch(u: number): number {
  const k = (u - (SLIDE_BEND - BEND_EASE)) / (2 * BEND_EASE);
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return SPIRAL_PITCH + (CHUTE_PITCH - SPIRAL_PITCH) * c * c * (3 - 2 * c);
}

/*
  Where the far right corner's piece is stood, and so where everything
  measured along the slide is in the world. It is the place
  ThemedArena.tsx mounts the corner's piece (CORNER_TOWERS), and not
  the middle of the wall: the child used to be put on the slide from
  the middle of the wall, a quarter of a unit across and a quarter
  along from the flume that was drawn (David, 14 Dec 2026: "the kid
  going down the slide is off the slide").
*/
export const SLIDE_CORNER = { x: CORNER_TOWERS[1].x, z: CORNER_TOWERS[1].z } as const;
/** How wide the splash grows from, and by. */
export const SPLASH = { from: 0.1, grow: 0.17 } as const;
/** The middle of the splash: in the water just beyond the mouth of the chute. */
export const SPLASH_AT = { x: SLIDE_CORNER.x + SLIDE.outX + 0.04, z: SLIDE_CORNER.z + SLIDE.hubZ + SLIDE.rFoot } as const;

/**
 * One go on the slide, in seconds: the ride down, the splash, and the
 * wait for the next child. `push` is how fast the child sets off, as a
 * part of their speed over the whole ride (they are going as much
 * faster than that at the mouth).
 */
export const RIDE = { seconds: 15, down: 0.46, splash: 0.2, push: 0.4 } as const;

/**
 * The child on the slide at `t`: how far down it they are (0..1), how
 * big they are drawn (0 when nobody is on it: a child grows out of
 * nothing at the top in half a second and is gone under the water at
 * the mouth), and how far the splash has spread (0 none, rising to 1,
 * then nothing again). They set off slowly and go faster all the way.
 */
export function rideAt(t: number, out: { u: number; size: number; splash: number }): void {
  const s = (((t / RIDE.seconds) % 1) + 1) % 1;
  if (s < RIDE.down) {
    const k = s / RIDE.down;
    out.u = k * (RIDE.push + (1 - RIDE.push) * k);
    out.size = Math.min(1, k * 14, (1 - k) * 30);
    out.splash = 0;
  } else if (s < RIDE.down + RIDE.splash) {
    out.u = 1;
    out.size = 0;
    out.splash = (s - RIDE.down) / RIDE.splash;
  } else {
    out.u = 0;
    out.size = 0;
    out.splash = 0;
  }
}

const RODE = { u: 0, size: 0, splash: 0 };
const BED = { x: 0, y: 0, z: 0, heading: 0 };
/** How far above the flume's bed the child's own origin rides: they sit in the trough. */
export const RIDER_SITS = 0.01;

/** The child on the slide, in the world. */
export interface Rider {
  x: number;
  y: number;
  z: number;
  /** Which way they face (radians about y), and how far they are tipped forward. */
  heading: number;
  pitch: number;
  /** How big they are drawn, 0..1, and how far the splash has spread, 0..1. */
  size: number;
  splash: number;
}

/**
 * Where the child is at `t`, in the world: on the flume's own line
 * (slideAt, the same line flumeGeometry is swept along) from where the
 * corner's piece is stood, facing down it and tipped to its slope.
 * Allocates nothing.
 */
export function riderAt(t: number, out: Rider): void {
  rideAt(t, RODE);
  slideAt(RODE.u, BED);
  out.x = SLIDE_CORNER.x + BED.x;
  out.y = BED.y + RIDER_SITS;
  out.z = SLIDE_CORNER.z + BED.z;
  out.heading = BED.heading;
  out.pitch = slidePitch(RODE.u);
  out.size = RODE.size;
  out.splash = RODE.splash;
}

/* ── the swim ring adrift ─────────────────────────────────────────── */

/** The swim ring adrift at the near end of the right-hand pool: where it idles about, how far it wanders, and how big it is. */
export const ADRIFT = { x: 3.3, z: 2.3, wanderX: 0.07, wanderZ: 0.3, radius: 0.15, tube: 0.055 } as const;

/** Where the ring is at `t`, and how far it has turned. A slow wander, never still and never quick. */
export function driftAt(t: number, out: { x: number; z: number; spin: number; bob: number }): void {
  out.x = ADRIFT.x + Math.sin(t * 0.13 + 0.4) * ADRIFT.wanderX;
  out.z = ADRIFT.z + Math.sin(t * 0.085 + 1.9) * ADRIFT.wanderZ;
  out.spin = t * 0.11;
  out.bob = Math.sin(t * 1.3) * 0.006;
}

/* ── the sun on the water ─────────────────────────────────────────── */

/** Glints of sun on the two pools: how many on each, and how long one takes to swell and go. */
export const GLINTS_EACH = 16;
export const GLINT_SECONDS = 4.2;

/**
 * Glint `i` at `t`: where it is and how big (0..1). Each one drifts
 * toward the far end with the water's own pattern (FLOW), swelling
 * from nothing and going back to nothing; when it has gone it comes
 * up somewhere else. They keep to the part of the pool a phone shows.
 */
export function glintAt(t: number, i: number, out: { x: number; z: number; size: number }): void {
  const side = i < GLINTS_EACH ? -1 : 1;
  const phase = t / GLINT_SECONDS + jit(i, 1);
  const turn = Math.floor(phase);
  const k = phase - turn;
  const across = POOL.inner + 0.12 + jit(i * 7 + turn * 13, 2) * 0.86;
  const along = POOL.far + 0.62 + jit(i * 5 + turn * 11, 3) * (POOL_LONG - 0.9);
  out.x = side * across;
  out.z = along - k * GLINT_SECONDS * FLOW;
  out.size = Math.sin(k * Math.PI) ** 2;
}

/* ── the lifeguard ────────────────────────────────────────────────── */

/** How far the lifeguard's head is turned at `t` (radians): a slow look up the pool and down it. */
export function watchAt(t: number): number {
  return Math.sin(t * 0.32) * 0.75;
}

/** How far a parasol's fringe is swung at `t` (radians about the pole), by a seed of its own. */
export function fringeAt(t: number, seed: number): number {
  return Math.sin(t * 1.1 + seed) * 0.07 + Math.sin(t * 2.3 + seed * 1.7) * 0.025;
}

/**
 * The points the life reaches, for the test that holds them inside
 * both phone frames: the outer shoulder of a swimmer at each end of
 * each loop, the swim ring at its widest wander, and the splash.
 * [x, z, how high].
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  ...SWIMMERS.flatMap((s) => {
    const shoulder = (SWIMMER.width / 2) * SWIMMER.scale;
    const x = s.side * (LANE.x + LANE.half + shoulder);
    const points: [number, number, number][] = [
      [x, s.far, 0.1],
      [x, s.near, 0.1],
    ];
    // And down the side they come back on, where they swing wide to pass.
    const h = (s.near - s.far) / 2 - LANE.half;
    for (let k = -4; k <= 4; k++) {
      const along = (k / 4) * h;
      const c = Math.cos((Math.PI * along) / (2 * h));
      points.push([s.side * (LANE.x + LANE.half + (s.pass - LANE.half) * c * c + shoulder), (s.near + s.far) / 2 + along, 0.1]);
    }
    return points;
  }),
  [ADRIFT.x + ADRIFT.wanderX + ADRIFT.radius + ADRIFT.tube, ADRIFT.z + ADRIFT.wanderZ, 0.1],
  [ADRIFT.x + ADRIFT.wanderX + ADRIFT.radius + ADRIFT.tube, ADRIFT.z - ADRIFT.wanderZ, 0.1],
  [SPLASH_AT.x + SPLASH.from + SPLASH.grow, SPLASH_AT.z, 0.1],
];
