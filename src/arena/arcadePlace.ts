/*
  Where things are at the Arcade (a coin-shop battlefield, built 14 Dec
  2026), and when they move, written down once so the board's own
  pieces (arcadeBoard.tsx), its life (arcadeLife.tsx) and its tests
  (tests/arcade.test.ts) cannot disagree about it.

  The board is the middle of the arcade's floor and its walls are rows
  of game cabinets. The camera looks almost straight down, so the
  aisles beside the walls are narrow: an iPhone 15 shows the carpet to
  x 3.98 at the middle of the board and only 3.66 at the near end.
  Everything that stands in an aisle is therefore small, stands on one
  line down the middle of it, and is drawn to be read from above: a
  kid is a cap, two shoulders and two arms out over the buttons; an
  air-hockey table is a pale rink with a puck on it.

  Everything that moves is on a timer and is a plain function of the
  time: nothing is told about the game, and nothing uses the random
  function, so the arcade is the same every round.
*/

/** Deterministic 0..1 from a number and a channel. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

/** The carpet outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/** The line down the middle of each aisle that things stand on. */
export const STRIP_X = 3.3;

const ease = (k: number) => {
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return c * c * (3 - 2 * c);
};
const turn = (t: number, len: number) => {
  const s = t % len;
  return s < 0 ? s + len : s;
};
/** A triangle wave, -1..1, one whole swing a unit: steady speed, a sharp turn at each end like a puck off a rail. */
export function tri(k: number): number {
  const f = k - Math.floor(k);
  return f < 0.5 ? f * 4 - 1 : 3 - f * 4;
}

/* ── the screens ──────────────────────────────────────────────────── */

/**
 * What is on a cabinet's screen. All six are made up for this arcade
 * and are shapes only: columns of blocks that rise and fall, a dot
 * bouncing about among three squares, a road with a block going from
 * side to side on it, dots drifting down past a hollow square, a square
 * going round a ring of squares, and a square hopping up a stair.
 */
export const SCREEN_KINDS = ['bars', 'bounce', 'road', 'drift', 'ring', 'stair'] as const;
export type ScreenKind = (typeof SCREEN_KINDS)[number];
/** How many things move on each screen. */
export const SPRITES = 3;
/** How often a screen takes a step, in seconds: slow, and a step at a time, the way an old machine draws. */
export const STEP_SECONDS = 0.45;

/**
 * Where one moving thing on a screen is, written here so that a tick
 * makes nothing: `u` across the screen (-0.5..0.5), `v` up it (0..1),
 * `s` how big it is as a part of the screen's width, `hue` which of the
 * screen's colors it is in.
 */
export const SPRITE = { u: 0, v: 0, s: 0, hue: 0 };

/** Sprite `i` of a screen of kind `kind` at `t` seconds; `seed` sets one cabinet apart from the next. Writes SPRITE. */
export function spriteAt(kind: number, i: number, t: number, seed: number): void {
  const step = Math.floor(t / STEP_SECONDS + jit(seed, 1) * 40);
  const o = SPRITE;
  o.hue = i;
  switch (SCREEN_KINDS[kind]) {
    case 'bars': {
      // The cap of each of three columns: up and down a step at a time, each at its own pace.
      const tall = 2 + Math.round(2.5 + 2.5 * tri((step * (0.11 + i * 0.027)) + jit(seed + i, 2)));
      o.u = (i - 1) * 0.26;
      o.v = 0.1 + tall * 0.105;
      o.s = 0.16;
      return;
    }
    case 'bounce': {
      // One dot bouncing off the edges, and the two places it has just been, each smaller.
      const k = step - i;
      o.u = tri(k * 0.085 + jit(seed, 3)) * 0.38;
      o.v = 0.5 + tri(k * 0.061 + jit(seed, 4)) * 0.36;
      o.s = 0.13 - i * 0.035;
      o.hue = 0;
      return;
    }
    case 'road': {
      if (i === 0) {
        // The block on the road, from side to side.
        o.u = tri(step * 0.05 + jit(seed, 5)) * 0.2;
        o.v = 0.2;
        o.s = 0.17;
      } else {
        // Two dashes of the middle line coming down the road, growing as they come.
        const k = turn(step * 0.125 + (i - 1) * 0.5, 1);
        o.u = 0;
        o.v = 0.84 - k * 0.5;
        o.s = 0.05 + k * 0.06;
      }
      return;
    }
    case 'drift': {
      // Three dots drifting down, each in its own column.
      const k = turn(step * (0.07 + i * 0.013) + jit(seed + i, 6), 1);
      o.u = (jit(seed + i * 7, 7) - 0.5) * 0.7;
      o.v = 0.92 - k * 0.62;
      o.s = 0.09;
      return;
    }
    case 'ring': {
      // A square going round a ring of eight places; the two behind it are its tail.
      const a = ((((step - i) % 8) + 8) % 8) * (Math.PI / 4);
      o.u = Math.cos(a) * 0.3;
      o.v = 0.5 + Math.sin(a) * 0.3;
      o.s = 0.14 - i * 0.035;
      o.hue = 0;
      return;
    }
    case 'stair':
    default: {
      if (i === 0) {
        // A square hopping up a stair of five steps, a step at a time, and starting again at the foot.
        const k = ((step % 6) + 6) % 6;
        const on = Math.min(k, 4);
        o.u = -0.34 + on * 0.17;
        o.v = 0.24 + on * 0.13;
        o.s = 0.13;
      } else {
        // Two things to reach at the top: they blink by turns, by size.
        o.u = 0.34;
        o.v = 0.86 - (i - 1) * 0.2;
        o.s = ((step + i) & 1) === 0 ? 0.09 : 0.06;
      }
      return;
    }
  }
}

/* ── the marquee lamps ────────────────────────────────────────────── */

/** How many lamps run along the front of each cabinet's marquee. */
export const LAMPS = 4;
/**
 * How bright marquee lamp `i` (counted round the whole board) is at
 * `t`, 0..1: a soft wave that runs along the row, about one lamp in
 * four lit. It swells and fades; nothing flashes.
 */
export function lampAt(t: number, i: number): number {
  const k = 0.5 + 0.5 * Math.sin(t * 1.7 - i * (Math.PI / 2));
  return k * k;
}

/* ── the rolling lanes ────────────────────────────────────────────── */

/** One go on a rolling lane, in seconds: a ball rolls up the lane to the rings, drops into one, and the next is a while coming. */
export const ROLLER_SECONDS = 11;
/** How long the ball takes to roll the length of the lane, at one steady pace. */
export const ROLL_SECONDS = 4.6;
/**
 * How far up lane `lane` (0 on the left wall, 1 on the right) the ball
 * is at `t`, 0 (in the player's hand) to 1 (at the rings). It rolls up
 * at a steady pace; while it is out of sight in the ring it is carried
 * back to the start, so that nothing jumps.
 */
export function rollerAt(t: number, lane: number): number {
  const s = turn(t + lane * ROLLER_SECONDS * 0.45, ROLLER_SECONDS);
  if (s < ROLL_SECONDS) return s / ROLL_SECONDS;
  if (s < ROLL_SECONDS + 1) return 1;
  return 1 - ease((s - ROLL_SECONDS - 1) / (ROLLER_SECONDS - ROLL_SECONDS - 1.4));
}
/** How big the ball is drawn at `t`, 0..1: it swells into the hand, rolls whole, and is gone as it drops into the ring. */
export function rollerSize(t: number, lane: number): number {
  const s = turn(t + lane * ROLLER_SECONDS * 0.45, ROLLER_SECONDS);
  return ease(s / 0.5) * (1 - ease((s - ROLL_SECONDS) / 0.6));
}

/* ── the claw ─────────────────────────────────────────────────────── */

/**
 * The claw machine on the far left corner, measured from the middle
 * of the corner of the wall: how far each way the claw travels under
 * its rails, how high it hangs, and how far it lets itself down.
 */
export const CLAW = { reach: 0.17, top: 0.56, drop: 0.24 } as const;
/** One go of the claw, in seconds: out to a toy, down, a grab, up, back to the chute, open. */
export const CLAW_SECONDS = 20;
/** The places it goes to, one a go, turn about (parts of its reach, -1..1). */
export const CLAW_SPOTS: readonly (readonly [number, number])[] = [
  [0.7, -0.6],
  [-0.5, -0.75],
  [0.2, 0.55],
  [0.85, 0.3],
];
/** Where the claw waits between goes: over the prize chute, at the near left. */
export const CLAW_HOME: readonly [number, number] = [-0.85, 0.85];

/** How far the claw has gone from its home to this go's toy at `t`, 0..1. */
export function clawOut(t: number): number {
  const s = turn(t, CLAW_SECONDS);
  if (s < 4.5) return ease(s / 4.5);
  if (s < 12) return 1;
  if (s < 16.5) return 1 - ease((s - 12) / 4.5);
  return 0;
}
/** Which of the spots this go is for. */
export function clawSpot(t: number): number {
  const n = Math.floor(t / CLAW_SECONDS) % CLAW_SPOTS.length;
  return n < 0 ? n + CLAW_SPOTS.length : n;
}
/** How far down the claw has let itself at `t`, 0..1. */
export function clawDown(t: number): number {
  const s = turn(t, CLAW_SECONDS);
  if (s < 4.8 || s > 11.8) return 0;
  if (s < 7.2) return ease((s - 4.8) / 2.4);
  if (s < 9.2) return 1;
  return 1 - ease((s - 9.2) / 2.6);
}
/** How far shut the claw's three fingers are at `t`, 0 (open) to 1. */
export function clawGrip(t: number): number {
  const s = turn(t, CLAW_SECONDS);
  if (s < 7.3) return 0;
  if (s < 9.1) return ease((s - 7.3) / 1.8);
  if (s < 16.8) return 1;
  if (s < 18.8) return 1 - ease((s - 16.8) / 2.0);
  return 0;
}

/* ── the air hockey ───────────────────────────────────────────────── */

/**
 * The air-hockey table in the left-hand aisle: where its middle is,
 * how wide, how long (toward the player), how high its top, and how
 * big the puck.
 */
export const HOCKEY = { x: -STRIP_X, z: -2.75, width: 0.6, length: 1.16, top: 0.44, puck: 0.045 } as const;
/** How far a mallet stands in from its end of the table. */
export const MALLET_IN = 0.11;
/** How big round a mallet's foot is. */
export const MALLET_R = 0.066;
/** How far the puck's middle goes from the table's, each way: it stops short of the rails and the mallets by its own size. */
export const PUCK_REACH = { x: HOCKEY.width / 2 - 0.044 - HOCKEY.puck, z: HOCKEY.length / 2 - MALLET_IN - MALLET_R - 0.004 - HOCKEY.puck } as const;
/**
 * Where the puck is at `t`, measured from the middle of the table. It
 * slides at one steady speed and comes off the rails at the angle it
 * met them, and it is turned back by a mallet at each end.
 */
export function puckX(t: number): number {
  return tri(t * 0.173 + 0.1) * PUCK_REACH.x;
}
export function puckZ(t: number): number {
  return tri(t * 0.094) * PUCK_REACH.z;
}
/** Where a mallet is across the table at `t`: it follows the puck, a little behind it, and never leaves its own end. */
export function malletX(t: number, end: number): number {
  return puckX(t - 0.25 - 0.1 * end) * 0.8;
}

/* ── the kids ─────────────────────────────────────────────────────── */

/** A kid before scaling: how wide across the shoulders, how far the hands reach in front, how far the heels are behind, how tall to the top of the cap. */
export const KID = { width: 0.3, reach: 0.21, back: 0.09, height: 0.5 } as const;
/** How big a kid is drawn. An aisle shows a phone under a unit of carpet, so a kid is bigger than the machines would make them. */
export const KID_SCALE = 1.6;
/** The kid at the air hockey stands at the near end of the table, facing up it. */
export const HOCKEY_KID = { x: HOCKEY.x, z: HOCKEY.z + HOCKEY.length / 2 + 0.2 } as const;

/** The cabinet somebody is playing, in the right-hand aisle: where it stands, how wide and deep and how high its buttons are. */
export const PLAYED = { x: STRIP_X, z: -3.05, width: 0.56, depth: 0.5, deck: 0.47 } as const;
/** The kid playing it stands in front of it (toward the player), facing it. */
export const PLAY_KID = { x: PLAYED.x, z: PLAYED.z + PLAYED.depth / 2 + 0.25 } as const;

/** One turn of the kid's play, in seconds: a burst of tapping, a waggle of the stick, a breath. */
export const PLAY_SECONDS = 7;
/**
 * How far down the kid's tapping hand is at `t`, 0 (lifted) to 1 (on
 * the button). `which` is 0 or 1: the hand goes from one button to the
 * other. Three taps a second while a burst lasts, then still.
 */
export function tapAt(t: number, which: number): number {
  const s = turn(t, PLAY_SECONDS);
  if (s > 4.2) return 0.15;
  const beat = s * 2.6 + which * 0.5;
  const k = beat - Math.floor(beat);
  return 0.15 + 0.85 * Math.sin(Math.min(1, k * 1.6) * Math.PI) ** 2 * (Math.floor(beat) % 2 === which ? 1 : 0.25);
}
/** How far the stick is pushed at `t`, -1..1: side to side while the burst lasts, then let go. */
export function stickAt(t: number): number {
  const s = turn(t, PLAY_SECONDS);
  const live = ease(s / 0.4) * (1 - ease((s - 4.2) / 0.6));
  return Math.sin(s * 3.1) * live;
}

/* ── the tickets ──────────────────────────────────────────────────── */

/** The ticket machine in the left-hand aisle: where it stands, how high its slot is, and how far out of its front the slot is. */
export const TICKETS_AT = { x: -3.24, z: 1.85, slot: 0.4, front: 0.2 } as const;
/** How many tickets are out of the slot at once, how long each is, and how long one takes to come out by its own length. */
export const TICKETS = 9;
export const TICKET_LENGTH = 0.085;
export const TICKET_SECONDS = 1.6;
/**
 * How far along the strip ticket `i` is at `t`, in ticket lengths from
 * the slot: the strip comes out at one steady pace, a ticket's length
 * every TICKET_SECONDS, for ever.
 */
export function ticketAt(t: number, i: number): number {
  return i + turn(t / TICKET_SECONDS, 1);
}
/**
 * Where a point `d` along the strip is, measured from the slot: how
 * far out from the machine's front, and how far below the slot. It
 * comes out level, curls down to the carpet and lies along it.
 */
export function ticketOut(d: number): number {
  return d < 0.16 ? d : d < 0.5 ? 0.16 + (d - 0.16) * 0.42 : 0.303 + (d - 0.5);
}
export function ticketFall(d: number): number {
  const drop = TICKETS_AT.slot - 0.012;
  return d < 0.16 ? 0 : d < 0.5 ? ease((d - 0.16) / 0.34) * drop : drop;
}
/** How big a ticket is drawn `d` along the strip, 0..1: whole, and thinning to nothing over the last of it, where it joins the heap. */
export function ticketSize(d: number): number {
  const end = TICKETS * TICKET_LENGTH;
  return 1 - ease((d - (end - 0.2)) / 0.2);
}

/** How far out from the machine's front the heap of tickets on the carpet is: where the strip ends. */
export const HEAP_OUT = ticketOut(TICKETS * TICKET_LENGTH) - 0.03;

/* ── the popcorn ──────────────────────────────────────────────────── */

/** The snack counter in the right-hand aisle, and the kettle of its popcorn machine, measured from the counter's middle. */
export const SNACKS = { x: 3.24, z: 1.45, kettleX: -0.02, kettleZ: -0.14, kettleY: 0.86 } as const;
/** How many kernels are in the air at once, and how long one takes to hop out of the kettle and land. */
export const POPS = 5;
export const POP_SECONDS = 2.6;
/** How far through its hop kernel `i` is at `t`, 0..1. No two start together. */
export function popAt(t: number, i: number): number {
  return turn(t / POP_SECONDS + i / POPS + jit(i, 3) * 0.08, 1);
}
/** How high above the kettle a kernel is `k` of the way through its hop. */
export function popHeight(k: number): number {
  return 4 * k * (1 - k) * 0.2 - k * 0.14;
}
/** How big a kernel is `k` of the way through: nothing, quickly whole, and gone as it lands. Never appears or goes at once. */
export function popSize(k: number): number {
  return ease(k / 0.15) * (1 - ease((k - 0.8) / 0.2));
}

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: the outside of each kid, of the air-hockey table, of
 * the played cabinet, of the ticket machine and its strip, and of the
 * snack counter, each with how high the thing there stands.
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [
  [HOCKEY.x - HOCKEY.width / 2 - 0.04, HOCKEY.z - HOCKEY.length / 2, HOCKEY.top + 0.08],
  [HOCKEY.x - HOCKEY.width / 2 - 0.04, HOCKEY.z + HOCKEY.length / 2, HOCKEY.top + 0.08],
  [HOCKEY_KID.x - (KID.width / 2) * KID_SCALE, HOCKEY_KID.z, KID.height * KID_SCALE],
  [HOCKEY_KID.x, HOCKEY_KID.z + KID.back * KID_SCALE, KID.height * KID_SCALE],
  [PLAYED.x + PLAYED.width / 2, PLAYED.z - PLAYED.depth / 2, 1.0],
  [PLAY_KID.x + (KID.width / 2) * KID_SCALE, PLAY_KID.z, KID.height * KID_SCALE],
  [PLAY_KID.x, PLAY_KID.z + KID.back * KID_SCALE, KID.height * KID_SCALE],
  [TICKETS_AT.x - 0.235, TICKETS_AT.z, 0.56],
  [TICKETS_AT.x - 0.06, TICKETS_AT.z + TICKETS_AT.front + ticketOut(TICKETS * TICKET_LENGTH), 0.02],
  [SNACKS.x + 0.3, SNACKS.z, 0.5],
  [SNACKS.x + SNACKS.kettleX + 0.22, SNACKS.z + SNACKS.kettleZ, 1.02],
  // The two things nearest the player, one in each aisle: the stools and the change machine.
  [-STRIP_X - 0.18, 3.4, 0.27],
  [3.2 + 0.19, 3.3, 0.56],
];
