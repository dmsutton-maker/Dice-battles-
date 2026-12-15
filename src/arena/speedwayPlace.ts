import * as THREE from 'three';
import { ROUND } from './roundClock';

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
  /**
   * The side straights, at x plus and minus this. Moved out a finger
   * from 3.15 on 15 Dec 2026: the barrier's top hides the ground out to
   * x 3.03, and two cars side by side need the 0.45 between that and
   * the track's outer edge.
   */
  half: 3.19,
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

const SX = 2 * (TRACK.half - TRACK.r);
const SZ = TRACK.zNear - TRACK.zFar - 2 * TRACK.r;
const Q = (Math.PI / 2) * TRACK.r;

/** How long the middle line of the track is. */
export const TRACK_LENGTH = 2 * SX + 2 * SZ + 4 * Q;
const L = TRACK_LENGTH;

/** Where each piece of the lap begins, as a distance along the middle line from the start of the right-hand straight. */
export const LAP = {
  right: 0,
  farRight: SZ,
  back: SZ + Q,
  farLeft: SZ + Q + SX,
  left: SZ + 2 * Q + SX,
  nearLeft: 2 * SZ + 2 * Q + SX,
  front: 2 * SZ + 3 * Q + SX,
  nearRight: 2 * SZ + 3 * Q + 2 * SX,
} as const;
const CORNERS: readonly number[] = [LAP.farRight, LAP.farLeft, LAP.nearLeft, LAP.nearRight];

/** How much smaller the cars are than the toy they were first built as (speedwayLife.tsx, carParts). */
export const CAR_SCALE = 0.55;
/**
 * A car: how long, how wide and how tall. Small enough that two fit
 * side by side on the tarmac a phone shows, with a gap between them
 * (David, 15 Dec 2026: "Make the cars smaller so two can fit side by
 * side like on the grid spots on bottom").
 */
export const CAR = { length: 0.84 * CAR_SCALE, width: 0.364 * CAR_SCALE, height: 0.3 * CAR_SCALE } as const;

/**
 * The cars and what each is painted. Bold and well away from the six
 * face colours; no two alike. Which one wins, and which box each starts
 * from, is drawn afresh for every race (raceWinner, below).
 */
export const CARS: readonly { body: string; trim: string; helmet: string }[] = [
  // Navy, not coral: a coral car beside a coral kerb and coral tires was the one nobody could find.
  { body: '#27375e', trim: '#f6f3ea', helmet: '#e2725b' },
  { body: '#2f9c95', trim: '#f6f3ea', helmet: '#f2c94c' },
  { body: '#f2c94c', trim: '#27375e', helmet: '#e2725b' },
  { body: '#6f7fd6', trim: '#f6f3ea', helmet: '#f6f3ea' },
];
const N = 4;

/**
 * THE RACE (David, 15 Dec 2026): "make the cars move much faster ...
 * Make them actually race and for the start lights to actually work to
 * start the race. Start the race 15 seconds after the round starts ...
 * The race winner should be chosen randomly and the race should last 1
 * minute and 30 seconds."
 *
 * One show, timed from the start of the round:
 *
 *   0 to 15 s     the cars stand in their grid boxes on the front
 *                 straight. For the last five seconds the red lamps on
 *                 the gantry come on one a second.
 *   15 s          the lamps turn green and the cars go.
 *   15 to 105 s   the race: `laps` laps for the winner. The cars run in
 *                 a line and pass one another on the long straights,
 *                 pulling out, drawing level and going by, so the order
 *                 keeps changing; they brake for the corners and pick
 *                 up out of them.
 *   105 s         the winner's nose reaches the line, the marshal
 *                 waving the chequered flag over it. The winner took
 *                 the lead on the last lap.
 *   105 to 125 s  they slow, roll one more lap and draw up in the grid
 *                 boxes in the order they finished, the winner in
 *                 front. The lamps glow in the winner's colours.
 *   125 to 150 s  they stand there. A battle is over at 150 s. Where
 *                 there is no round (the home screen, a preview) the
 *                 whole show starts again, from the order they stand in.
 *
 * Every number of it is here.
 */
export const RACE = {
  /** How long the cars wait on the grid before the lamps go green. */
  gridSeconds: 15,
  /** How long the race is, from green to the winner at the line. */
  raceSeconds: 90,
  /** How long they take to slow down, roll round once more and draw up on the grid. */
  coolSeconds: 20,
  /** How long they then stand on the grid. */
  holdSeconds: 25,
  /** How many laps the winner does in the race. */
  laps: 10,
  /** How quickly they get away from a standing start: the time to two thirds of full pace. */
  launchSeconds: 1.2,
  /** How fast a corner is taken, as a share of the pace on a straight. */
  cornerPace: 0.72,
  /** How far before a corner the braking starts, and how far after it full pace is back. */
  brake: 1.0,
  accel: 0.6,
  /** Nose to nose between one car and the next in the line, on a straight. It closes up in the corners with the pace. */
  gap: 0.9,
  /** Where the line is painted across the front straight (x of its near edge; the cars come from -x) and how wide it is. */
  lineX: 1.3,
  lineWidth: 0.18,
  /** How far behind the line the nose of the car on pole stands. */
  poleBack: 0.08,
  /** The two columns of the grid: how far either side of the middle of the track. The boxes are staggered, left, right, left, right. */
  gridLane: 0.135,
  /** How far inside the middle of the track the cars cut each corner. */
  apex: -0.06,
  /** Side by side on a straight: the car being passed moves in this far and the one passing moves out this far. */
  inside: -0.052,
  outside: 0.197,
  /** A pass is only made where a phone shows the whole width of the track: on the side straights, further up than this z. */
  passZ: 3.5,
  /** How long each red lamp takes to come on, and how long the green stays. */
  lampSeconds: 1,
  greenSeconds: 3,
  /** The chequered flag: brought out this long before the winner arrives and waved until this long after. */
  flagBefore: 3.5,
  flagAfter: 5,
  /** The lamps glow in the winner's colours for this long after the finish. */
  glowSeconds: 9,
} as const;

/** The whole show, in seconds: as long as a battle (BATTLE_TIME_MS in tuning.ts; the test holds them together). */
export const SHOW_SECONDS = RACE.gridSeconds + RACE.raceSeconds + RACE.coolSeconds + RACE.holdSeconds;
/** How many chances to pass there are in a race: the two long straights of every lap. */
export const SEGMENTS = RACE.laps * 2;

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** How much of a corner there is at `dm` (a distance round the lap): 1 in one, falling to 0 `before` ahead of it and `after` beyond it. */
function nearCorner(dm: number, before: number, after: number): number {
  let most = 0;
  for (let i = 0; i < CORNERS.length; i++) {
    let e = CORNERS[i] - dm;
    if (e > L / 2) e -= L;
    else if (e < -L / 2) e += L;
    let k = 0;
    if (e >= 0) k = e < before ? 1 - smooth(e / before) : 0;
    else if (-e <= Q) k = 1;
    else k = -e - Q < after ? 1 - smooth((-e - Q) / after) : 0;
    if (k > most) most = k;
  }
  return most;
}

/** The pace at a place on the lap, as a share of the pace on a straight: slower into and through the corners. */
export function paceAt(dm: number): number {
  return 1 - (1 - RACE.cornerPace) * nearCorner(dm, RACE.brake, RACE.accel);
}

/** How far inside the middle of the track the racing line is at a place on the lap: it cuts the corners. */
export function lineAt(dm: number): number {
  return RACE.apex * nearCorner(dm, 0.8, 0.8);
}

/*
  The cars are placed by "pace distance": how far a car would have gone
  had the whole lap been straight. A car that is 0.9 of pace distance
  behind another is 0.9 behind on a straight and 0.65 behind in a
  corner, where both are slower: the line closes up into a corner and
  opens out of it, the way a line of cars does, and nobody runs into
  the back of anybody. The two tables turn one into the other, and are
  built once.
*/
const STEPS = 4096;
/** Pace distance at each of STEPS + 1 even steps of real distance round one lap. */
const PACE_AT = new Float64Array(STEPS + 1);
for (let i = 0; i < STEPS; i++) PACE_AT[i + 1] = PACE_AT[i] + L / STEPS / paceAt(((i + 0.5) / STEPS) * L);
/** One lap, in pace distance. */
export const PACE_LAP = PACE_AT[STEPS];
/** Real distance at each of STEPS + 1 even steps of pace distance round one lap. */
const DIST_AT = new Float64Array(STEPS + 1);
{
  let j = 0;
  for (let i = 0; i <= STEPS; i++) {
    const u = (i / STEPS) * PACE_LAP;
    while (j < STEPS - 1 && PACE_AT[j + 1] < u) j++;
    DIST_AT[i] = ((j + (u - PACE_AT[j]) / (PACE_AT[j + 1] - PACE_AT[j])) / STEPS) * L;
  }
  DIST_AT[STEPS] = L;
}
/** Pace distance from the real distance round the lap (0 to one lap). */
function paceOf(dm: number): number {
  const f = (dm / L) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(f));
  return PACE_AT[i] + (PACE_AT[i + 1] - PACE_AT[i]) * (f - i);
}
/** Real distance from pace distance; both count on through lap after lap, and back before the first. */
function distOf(u: number): number {
  const n = Math.floor(u / PACE_LAP);
  const f = ((u - n * PACE_LAP) / PACE_LAP) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(f));
  return n * L + DIST_AT[i] + (DIST_AT[i + 1] - DIST_AT[i]) * (f - i);
}

/** How far round the lap a point of the front straight is, from its x. */
const frontAt = (x: number) => LAP.front + (x + TRACK.half - TRACK.r);
/** Where the middle of the car in grid box `k` stands (x on the front straight): box 0 is pole. */
export const gridX = (k: number) => RACE.lineX - RACE.poleBack - CAR.length / 2 - k * RACE.gap;
/** Which column of the grid box `k` is in, as an offset from the middle of the track: pole is on the player's side. */
export const gridLane = (k: number) => (k % 2 === 0 ? RACE.gridLane : -RACE.gridLane);

/*
  The leader's place, in pace distance, counted from the start of the
  right-hand straight on the first lap (so the grid is at less than
  nought: it is on the front straight of the lap before).
*/
/** The car on pole, standing on the grid. */
const LEAD_GRID = paceOf(frontAt(gridX(0))) - PACE_LAP;
/** The winner's nose on the line at the end of the last lap. */
const LEAD_FINISH = (RACE.laps - 1) * PACE_LAP + paceOf(frontAt(RACE.lineX - CAR.length / 2));
/** The winner back in the pole box, one more lap on. */
const LEAD_HOME = LEAD_GRID + (RACE.laps + 1) * PACE_LAP;
/** The pace on a straight in the race, in units a second: what makes the winner's laps come out at exactly `raceSeconds`. */
export const RACE_PACE =
  (LEAD_FINISH - LEAD_GRID) / (RACE.raceSeconds - RACE.launchSeconds * (1 - Math.exp(-RACE.raceSeconds / RACE.launchSeconds)));
/** How sharply they slow after the flag, and how gently they draw up: powers in the slowing-down lap's pace. */
const COOL_P = 6;
const COOL_M = 10;
/** The pace they roll the slowing-down lap at, in units a second: what brings them to the grid in exactly `coolSeconds`. */
export const COOL_PACE =
  ((LEAD_HOME - LEAD_FINISH) / RACE.coolSeconds - RACE_PACE / (COOL_P + 1)) / (1 - 1 / (COOL_P + 1) - 1 / (COOL_M + 1));

/**
 * Where the leader of the line is at `s` seconds of the show, in pace
 * distance. Standing until the green, away from rest, at a steady pace
 * through the race, slowing after the flag, and to a stop on the grid.
 * Never backwards and never a jump.
 */
export function leadAt(s: number): number {
  const t = s - RACE.gridSeconds;
  if (t <= 0) return LEAD_GRID;
  if (t <= RACE.raceSeconds) return LEAD_GRID + RACE_PACE * (t - RACE.launchSeconds * (1 - Math.exp(-t / RACE.launchSeconds)));
  const u = (t - RACE.raceSeconds) / RACE.coolSeconds;
  if (u >= 1) return LEAD_HOME;
  const fall = (1 - Math.pow(1 - u, COOL_P + 1)) / (COOL_P + 1);
  return LEAD_FINISH + RACE.coolSeconds * (RACE_PACE * fall + COOL_PACE * (u - fall - Math.pow(u, COOL_M + 1) / (COOL_M + 1)));
}

/* ── who passes whom, and who wins ────────────────────────────────── */

/** A whole number from two: the hash everything that looks like luck comes from. Never Math.random. */
export function mix(a: number, b: number): number {
  let h = (a ^ Math.imul((b + 0x9e3779b9) | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** An order of the four cars from a seed, every order as likely as any other: `out[k]` is the car in place `k`. */
function orderInto(seed: number, out: Int8Array): void {
  for (let i = 0; i < N; i++) out[i] = i;
  for (let i = N - 1; i > 0; i--) {
    const j = mix(seed, i) % (i + 1);
    const keep = out[i];
    out[i] = out[j];
    out[j] = keep;
  }
}

const ORDER = new Int8Array(N);
const WANT = new Int8Array(N);
const START = new Int8Array(N);

/** The order a race with this seed finishes in: `out[0]` wins. */
export function finishOrder(seed: number, out: Int8Array | number[]): void {
  orderInto(seed >>> 0, WANT);
  for (let i = 0; i < N; i++) out[i] = WANT[i];
}

/** Which car wins the race with this seed: any of the four, as likely as each other. */
export function raceWinner(seed: number): number {
  orderInto(seed >>> 0, WANT);
  return WANT[0];
}

/**
 * What can happen on one long straight, and how likely each is, out of
 * eight: nothing (three), second passes the leader (two), third passes
 * second (one), fourth passes third (one), or the front pair and the
 * back pair both change over (one).
 */
const LEAD_PASS = 1;
const MID_PASS = 2;
const BACK_PASS = 3;
const TWO_PASSES = 4;
const DRAW: readonly number[] = [0, 0, 0, LEAD_PASS, LEAD_PASS, MID_PASS, BACK_PASS, TWO_PASSES];

/*
  The race that has been worked out: for each car, which place in the
  line it holds before each of the twenty straights and after the last.
  One race is kept, the one being shown; working out another takes a
  few hundred sums and happens when the round (or, on the home screen,
  the show) changes.
*/
const PLACE = new Int8Array((SEGMENTS + 1) * N);
const TRIES = 6000;
let madeFrom = -1;
let madeFor = -1;

/**
 * Work out the race from the grid order (the order the race with seed
 * `from` finished in) to the order the race with seed `to` is to finish
 * in. Passes are drawn by hash, straight by straight, and a draw is
 * kept only if it ends in the right order with the winner having taken
 * the lead on the last lap: so the winner is drawn first and the race
 * is then one in which that car really does get to the front.
 */
function makeRace(from: number, to: number): void {
  if (from === madeFrom && to === madeFor) return;
  madeFrom = from;
  madeFor = to;
  orderInto(from, START);
  orderInto(to, WANT);
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const stream = mix(to ^ 0x51ed270b, attempt);
    for (let k = 0; k < N; k++) {
      ORDER[k] = START[k];
      PLACE[START[k]] = k;
    }
    let lastLead = -1;
    for (let m = 0; m < SEGMENTS; m++) {
      const kind = DRAW[mix(stream, m) % DRAW.length];
      if (kind === LEAD_PASS || kind === TWO_PASSES) {
        const keep = ORDER[0];
        ORDER[0] = ORDER[1];
        ORDER[1] = keep;
        lastLead = m;
      }
      if (kind === MID_PASS) {
        const keep = ORDER[1];
        ORDER[1] = ORDER[2];
        ORDER[2] = keep;
      }
      if (kind === BACK_PASS || kind === TWO_PASSES) {
        const keep = ORDER[2];
        ORDER[2] = ORDER[3];
        ORDER[3] = keep;
      }
      for (let k = 0; k < N; k++) PLACE[(m + 1) * N + ORDER[k]] = k;
    }
    if (lastLead >= SEGMENTS - 2 && ORDER[0] === WANT[0] && ORDER[1] === WANT[1] && ORDER[2] === WANT[2]) return;
  }
  // Six thousand draws and none fits: it does not happen (the test tries thousands of seeds). A parade in the right order.
  for (let m = 0; m <= SEGMENTS; m++) for (let k = 0; k < N; k++) PLACE[m * N + WANT[k]] = k;
}

/** Which place in the line car `i` holds before straight `m` (0 is the first; SEGMENTS is "at the finish") in the race from `from` to `to`. */
export function placeBefore(from: number, to: number, m: number, i: number): number {
  makeRace(from >>> 0, to >>> 0);
  return PLACE[m * N + i];
}

/** The stretch of each long straight a pass is made on, in pace distance from the start of the lap, and how long it is. */
const PASS = {
  rightFrom: paceOf(LAP.right + (TRACK.zNear - TRACK.r - RACE.passZ)),
  rightTo: paceOf(LAP.farRight - RACE.brake),
  leftFrom: paceOf(LAP.left + RACE.accel),
  leftTo: paceOf(LAP.left + (RACE.passZ - (TRACK.zFar + TRACK.r))),
};
/** Past this point of a lap the passing on the right-hand straight is over and the left's has not begun. */
const PASS_SPLIT = (PASS.rightTo + 2 * RACE.gap + PASS.leftFrom + RACE.gap) / 2;
/** Once the last car is this far up the front straight on the way home, it moves over to its column of the grid. */
const FORM_FROM = RACE.laps * L + LAP.front + 0.1;
const FORM_OVER = 0.75;
/** How far from its box a car has merged into the line after the start. */
const MERGE_FROM = 0.15;
const MERGE_OVER = 1.35;

/** The car that `carAt` last placed: how far it has gone in all, and how far off the middle of the track it is. */
export const PLACED = { dist: 0, side: 0 };

/**
 * Put car `i` where it is when the leader of the line is at `lead`
 * (leadAt), in the race from `from` to `to`. Writes its place into
 * `out` and PLACED.
 */
function carAt(i: number, lead: number, out: THREE.Vector3): void {
  const lap = Math.floor(lead / PACE_LAP);
  let m = SEGMENTS;
  if (lap < 0) m = 0;
  else if (lap < RACE.laps) m = lap * 2 + (lead - lap * PACE_LAP > PASS_SPLIT ? 1 : 0);
  const before = PLACE[m * N + i];
  let place: number = before;
  let side = 0;
  if (m < SEGMENTS) {
    const after = PLACE[(m + 1) * N + i];
    if (after !== before) {
      // One of a pair changing places on this straight: the one behind pulls out, draws level and goes by.
      const k = after < before ? after : before;
      const right = (m & 1) === 0;
      const from = (m >> 1) * PACE_LAP + (right ? PASS.rightFrom : PASS.leftFrom) + (k + 1) * RACE.gap;
      const over = (right ? PASS.rightTo - PASS.rightFrom : PASS.leftTo - PASS.leftFrom) - RACE.gap;
      const w = (lead - from) / over;
      place = before + (after - before) * smooth((w - 0.08) / 0.84);
      side = smooth(w / 0.22) * (1 - smooth((w - 0.78) / 0.22)) * (after < before ? RACE.outside : RACE.inside);
    }
  }
  const dist = distOf(lead - place * RACE.gap);
  const dm = dist - Math.floor(dist / L) * L;
  side += lineAt(dm);
  // On the grid at the start and drawing up on it at the end, the car is in its own column.
  const box = PLACE[i];
  const away = 1 - smooth((dist - distOf(LEAD_GRID - box * RACE.gap) - MERGE_FROM) / MERGE_OVER);
  const home = smooth((dist - FORM_FROM) / FORM_OVER);
  if (away > 0) side += (gridLane(box) - side) * away;
  else if (home > 0) side += (gridLane(PLACE[SEGMENTS * N + i]) - side) * home;
  trackAt(dm / L, out, side);
  PLACED.dist = dist;
  PLACED.side = side;
}

const AHEAD = new THREE.Vector3();
/** How far ahead (in pace distance) a car's heading is measured. */
const LOOK = 0.03;

/**
 * Where car `i` is at `s` seconds of the show, in the race from `from`
 * to `to`: its place goes into `out`, and the yaw that points its nose
 * (+z) the way it is going is returned. PLACED has how far it has gone.
 */
export function raceAt(s: number, from: number, to: number, i: number, out: THREE.Vector3): number {
  makeRace(from >>> 0, to >>> 0);
  const lead = leadAt(s);
  carAt(i, lead + LOOK, AHEAD);
  carAt(i, lead, out);
  return Math.atan2(AHEAD.x - out.x, AHEAD.z - out.z);
}

/* ── which show is on ─────────────────────────────────────────────── */

/** The seed of the home screen's `n`th show. */
export const showSeed = (n: number) => mix(n | 0, 0x5eed1e55);
/** In a round there is one race, and the grid order has to come from somewhere too. */
export const gridSeed = (seed: number) => mix(seed >>> 0, 0x67d1d);

/** What `showNow` last worked out: the second of the show, and the two seeds of the race being shown. */
export const SHOW = { s: 0, from: 0, to: 0 };

/**
 * Which second of which show it is. In a round (roundClock.ts) the show
 * is timed from the start of the round and is that round's own race,
 * the same on both phones in a battle, and it does not come round
 * again. With no round it runs on the scenery clock `t` and starts
 * again every SHOW_SECONDS, each race from the order the last finished
 * in.
 */
export function showNow(t: number): void {
  const read = ROUND.read;
  if (read) {
    const s = read() / 1000;
    SHOW.s = s > 0 ? (s < SHOW_SECONDS ? s : SHOW_SECONDS) : 0;
    SHOW.to = ROUND.seed;
    SHOW.from = gridSeed(ROUND.seed);
    return;
  }
  const n = Math.floor(t / SHOW_SECONDS);
  SHOW.s = t - n * SHOW_SECONDS;
  SHOW.to = showSeed(n);
  SHOW.from = showSeed(n - 1);
}

/* ── the lamps and the flag ───────────────────────────────────────── */

/** How many lamps the gantry has. */
export const LAMPS = 5;

/** How many red lamps are lit at `s` seconds of the show: one more each second for the last five before the green. */
export function lampsAt(s: number): number {
  const left = RACE.gridSeconds - s;
  if (left <= 0 || left > LAMPS * RACE.lampSeconds) return 0;
  return LAMPS - Math.ceil(left / RACE.lampSeconds) + 1;
}

/** Whether the lamps are green at `s` seconds: from the very moment the race starts, for a few seconds. */
export function lampsGo(s: number): boolean {
  return s >= RACE.gridSeconds && s < RACE.gridSeconds + RACE.greenSeconds;
}

/**
 * The winner's moment: -1 when there is none, and otherwise 0 or 1,
 * changing once a second, for which of the two patterns the lamps show
 * (the winner's body colour and its stripe, turn about).
 */
export function lampsGlow(s: number): number {
  const t = s - RACE.gridSeconds - RACE.raceSeconds;
  if (t < 0.25 || t >= RACE.glowSeconds) return -1;
  return Math.floor(t) % 2;
}

/** The start lights: a bar out over the track beyond the line and the marshal's flag, from the top of the near wall. */
export const GANTRY = {
  /** Where along the front straight it stands. */
  x: 2.3,
  /** How high the bar is. */
  y: 1.74,
  /** Where the bar starts (on the wall) and ends (over the track's outer edge). */
  zFrom: 4.78,
  zTo: 5.97,
  /** How wide the bar is. */
  w: 0.24,
  /** The first lamp, the step from one to the next, and how big each is. */
  lampZ: 5.2,
  lampGap: 0.165,
  lamp: 0.064,
} as const;

/**
 * The marshal, on a stand on top of the near wall at the line. The flag is in his right hand, so it is waved just
 * beyond the line: a car is seen to cross the line and then goes under the flag.
 */
export const MARSHAL = { x: 1.3, y: 1.63, z: 4.98 } as const;
export const MARSHAL_SCALE = 1.4;
/** Where the flag is kept while there is nothing to wave it for: along the top of the wall (a yaw, in his own frame). */
export const FLAG_REST = 1.3;
/** Where it is waved about, and how far either way: out over the line. */
export const FLAG_OUT = 0.12;
export const FLAG_SWEEP = 0.55;
/** How fast it is waved, in radians a second. */
export const FLAG_RATE = 5;

/** How far out over the line the flag has been brought at `s` seconds, 0..1. */
export function flagOut(s: number): number {
  const t = s - RACE.gridSeconds - RACE.raceSeconds;
  return smooth((t + RACE.flagBefore) / 1.2) * (1 - smooth((t - RACE.flagAfter) / 1.5));
}

/** How far the flag is swung at `s` seconds, -1..1; 0 while it is kept. */
export function waveAt(s: number): number {
  const out = flagOut(s);
  return out <= 0 ? 0 : out * Math.sin((s - RACE.gridSeconds - RACE.raceSeconds + RACE.flagBefore) * FLAG_RATE);
}

/** The yaw of the flag at `s` seconds, in the marshal's own frame (0 is straight out over the track). */
export function flagYaw(s: number): number {
  const out = flagOut(s);
  return FLAG_REST + (FLAG_OUT - FLAG_REST) * out + waveAt(s) * FLAG_SWEEP;
}

/** How high the roof of the timing tower is. */
export const TOWER_DECK = 2.1;

/** The points the life reaches, for the test that holds them inside both phone frames: x and z of where a car's outer side can be. */
export const LANE_POINTS: readonly (readonly [number, number])[] = [
  [TRACK.half + CAR.width / 2, TRACK.zNear - TRACK.r],
  [-TRACK.half - CAR.width / 2, TRACK.zNear - TRACK.r],
  [TRACK.half + RACE.outside + CAR.width / 2, RACE.passZ],
  [-TRACK.half - RACE.outside - CAR.width / 2, RACE.passZ],
  [TRACK.half + RACE.outside + CAR.width / 2, 0],
  [-TRACK.half - RACE.outside - CAR.width / 2, 0],
  [TRACK.half + RACE.outside + CAR.width / 2, TRACK.zFar + TRACK.r],
  [-TRACK.half - RACE.outside - CAR.width / 2, TRACK.zFar + TRACK.r],
  [TRACK.half - TRACK.r, TRACK.zNear + RACE.gridLane + CAR.width / 2],
  [-TRACK.half + TRACK.r, TRACK.zNear + RACE.gridLane + CAR.width / 2],
];
