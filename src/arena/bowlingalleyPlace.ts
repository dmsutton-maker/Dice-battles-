/*
  Where things are at the Bowling Alley (a coin-shop battlefield, built
  14 Dec 2026), and when they move, written down once so the board's
  own pieces (bowlingalleyBoard.tsx), its life (bowlingalleyLife.tsx)
  and its tests (tests/bowlingalley.test.ts) cannot disagree about it.

  The tray is the approach floor of a retro family bowling alley. The
  camera looks almost straight down, so the strips beside the walls are
  narrow: an iPhone 15 shows the floor to x 3.98 at the middle of the
  board and only 3.66 at the near end, and the wall's own top hides it
  out to about x 3.0. What is left of each strip is one more LANE, the
  next one over: boards, a gutter each side, ten pins at the far end
  under the pinsetter's hood and a kid bowling at the near end of it.

  Each lane plays one turn again and again, the two lanes half a turn
  apart: the kid swings and lets go, the ball rolls down the lane at a
  steady walk, the pins tip over, the ball goes on under the hood, the
  kid hops twice, the sweep bar comes out over the pins and draws them
  back under the hood, ten new pins are set, and the ball comes up out
  of the ball return beside the kid, rolls along its rack and waits to
  be picked up. Nothing in a turn appears or goes at once: the ball is
  one ball the whole way round, hidden only while it is under the hood
  or under the floor.
*/

/** Deterministic 0..1 from a number and a channel. Never the random function: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

/** The alley's floor outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

const ease = (k: number) => {
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const turn = (t: number, len: number) => {
  const s = t % len;
  return s < 0 ? s + len : s;
};

/* ── a lane ───────────────────────────────────────────────────────── */

/**
 * One of the two outer lanes, measured on the right-hand side (the
 * left is its mirror image). `x` is the middle of the boards and
 * `half` half their width; a gutter `gutter` wide lies each side.
 * Along z: the approach from `approach` to the foul line at `foul`,
 * the boards to the end of the pin deck at `deck`, and the pinsetter's
 * hood from `hood` to `hoodEnd`, `hoodTop` high. `top` is how far the
 * boards stand above the alley's floor.
 */
export const LANE = {
  x: 3.28,
  half: 0.215,
  gutter: 0.036,
  approach: 2.55,
  foul: 0.95,
  deck: -4.26,
  hood: -4.3,
  hoodEnd: -5.12,
  hoodTop: 0.46,
  top: 0.035,
} as const;

/** How big a ball is, and a pin: its widest, and how tall it stands. */
export const BALL_R = 0.11;
export const PIN = { r: 0.042, tall: 0.21 } as const;
/** The head pin's spot on the deck, and how far apart pins stand across the lane and row from row. */
export const HEAD_PIN_Z = -3.76;
export const PIN_PITCH = { across: 0.114, along: 0.106 } as const;

/** Where each of the ten pins stands, measured from the middle of the lane: the head pin first, then row by row. */
export const PIN_SPOTS: readonly (readonly [number, number, number])[] = (() => {
  const out: [number, number, number][] = [];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i <= row; i++) out.push([(i - row / 2) * PIN_PITCH.across, HEAD_PIN_Z - row * PIN_PITCH.along, row]);
  }
  return out;
})();

/** One turn of a lane, in seconds; the right-hand lane is half a turn behind the left. */
export const TURN_SECONDS = 18;
/** The seconds into the turn at which each thing happens. */
export const WHEN = {
  /** The ball leaves the hand at the foul line. */
  release: 1.0,
  /** It meets the head pin. */
  hit: 5.2,
  /** The kid hops, twice, from here. */
  hop: 5.9,
  hopEnd: 7.5,
  /** The sweep bar comes out from under the hood, over the pins... */
  sweepOut: 7.4,
  /** ...is let down in front of them... */
  sweepDown: 8.6,
  /** ...draws them back under the hood... */
  sweepBack: 9.0,
  sweepHome: 10.6,
  /** ...and ten new pins are set. */
  setFrom: 10.9,
  setTo: 12.1,
  /** The ball comes up out of the ball return... */
  rise: 11.4,
  /** ...is on the rack... */
  onRack: 12.6,
  /** ...has rolled to the end of it... */
  rest: 14.6,
  /** ...and is picked up again. */
  pick: 17.0,
} as const;

/** How fast the ball rolls down the lane, in units a second: one steady speed from the hand to under the hood. */
export const ROLL_SPEED = (LANE.foul - HEAD_PIN_Z - BALL_R) / (WHEN.hit - WHEN.release);
/** Where under the hood the ball has gone out of sight, and when it gets there. */
export const UNDER_HOOD_Z = LANE.hood - 0.42;
export const WHEN_GONE = WHEN.release + (LANE.foul - UNDER_HOOD_Z) / ROLL_SPEED;

/** How far into its turn a lane is at `t` seconds: `side` is -1 for the left-hand lane, 1 for the right. */
export function turnAt(t: number, side: number): number {
  return turn(t + (side > 0 ? TURN_SECONDS / 2 : 0), TURN_SECONDS);
}

/* ── the kid ──────────────────────────────────────────────────────── */

/**
 * A kid before scaling: how wide across the shoulders, how tall to the
 * top of the head, how long the bowling arm is and where it hangs
 * from (measured from the feet; +z is behind the kid, toward the
 * player).
 */
export const KID = { width: 0.2, height: 0.5, arm: 0.2, shoulderX: 0.085, shoulderY: 0.33 } as const;
/** How big the kid is drawn. A strip shows a phone half a unit of floor, so a kid is drawn big for the lane. */
export const KID_SCALE = 2.3;
/** Where the kid stands on the approach, from the middle of the lane: a step behind the foul line, a little to the inside. */
export const KID_AT = { dx: -0.1, z: LANE.foul + 0.44 } as const;

/**
 * How far the bowling arm is swung at `s` seconds into the turn, in
 * radians from hanging straight down: positive is forward, down the
 * lane. It hangs, swings back, comes through and lets go at the foul
 * line, follows through and settles; and it reaches out to the rack
 * to pick the ball up at the end of the turn.
 */
export function armAt(s: number): number {
  if (s < 0.45) return lerp(-0.15, -1.0, ease(s / 0.45));
  if (s < WHEN.release) return lerp(-1.0, 0.95, ease((s - 0.45) / (WHEN.release - 0.45)));
  if (s < 1.6) return lerp(0.95, 1.5, ease((s - WHEN.release) / 0.6));
  if (s < 3.2) return lerp(1.5, 0, ease((s - 1.6) / 1.6));
  if (s < WHEN.pick) return 0;
  return lerp(0, -0.15, ease((s - WHEN.pick) / (TURN_SECONDS - WHEN.pick)));
}

/** How high off the floor the kid is at `s`, before scaling: two little hops after the pins go over, feet down between. */
export const HOP_HIGH = 0.085;
export function hopAt(s: number): number {
  if (s <= WHEN.hop || s >= WHEN.hopEnd) return 0;
  const k = (s - WHEN.hop) / (WHEN.hopEnd - WHEN.hop);
  return HOP_HIGH * Math.abs(Math.sin(k * Math.PI * 2));
}
/** How far both arms are thrown up in the hops at `s`, 0..1. */
export function cheerAt(s: number): number {
  if (s <= WHEN.hop - 0.3 || s >= WHEN.hopEnd + 0.5) return 0;
  return ease((s - (WHEN.hop - 0.3)) / 0.4) * (1 - ease((s - WHEN.hopEnd) / 0.5));
}

/** Where the hand is with the arm swung `a`, from the kid's feet before scaling: [up, back toward the player]. */
export function handAt(a: number): [number, number] {
  return [KID.shoulderY - Math.cos(a) * KID.arm, -Math.sin(a) * KID.arm];
}

/* ── the ball return ──────────────────────────────────────────────── */

/**
 * The ball return on the approach, from the middle of the lane: a
 * little hood the ball comes up out of, and a short rack of two rails
 * it rolls along toward the player. `dx` is how far out from the
 * middle of the lane it stands, `mouth` where the ball comes up,
 * `end` where it comes to rest, `top` how high the rails carry it.
 */
export const RETURN = { dx: 0.2, mouth: LANE.foul + 0.2, end: LANE.foul + 1.1, top: 0.2 } as const;

/* ── the ball ─────────────────────────────────────────────────────── */

/** Where a lane's ball is at `s` seconds into the turn, written into `out` as [x from the middle of the lane, height of its middle above the alley floor, z]. Allocates nothing. */
export function ballAt(s: number, out: [number, number, number]): [number, number, number] {
  const onLane = LANE.top + BALL_R;
  const onRack = RETURN.top + BALL_R;
  if (s < WHEN.release || s >= WHEN.pick) {
    // In the hand: on the rack's end until it is lifted, then swung.
    const a = armAt(s);
    // The hand, worked out here and not through handAt, which hands back a new pair every time it is asked.
    const hy = KID.shoulderY - Math.cos(a) * KID.arm;
    const hz = -Math.sin(a) * KID.arm;
    const hand = HAND;
    hand[0] = KID_AT.dx + KID.shoulderX * KID_SCALE;
    hand[1] = Math.max(hy * KID_SCALE - BALL_R * 0.4, onLane);
    hand[2] = KID_AT.z + hz * KID_SCALE;
    if (s >= WHEN.pick) {
      // Lifted off the rack into the hand.
      const k = ease((s - WHEN.pick) / (TURN_SECONDS - WHEN.pick - 0.15));
      out[0] = lerp(RETURN.dx, hand[0], k);
      out[1] = lerp(onRack, hand[1], k) + Math.sin(k * Math.PI) * 0.08;
      out[2] = lerp(RETURN.end, hand[2], k);
      return out;
    }
    // Let go low at the foul line: the last of the swing brings it down onto the boards and in to the middle.
    const k = ease((s - 0.45) / (WHEN.release - 0.45));
    out[0] = lerp(hand[0], 0, k * k);
    out[1] = lerp(hand[1], onLane, k * k);
    out[2] = lerp(hand[2], LANE.foul, k * k);
    return out;
  }
  if (s < WHEN_GONE) {
    out[0] = 0;
    out[1] = onLane;
    out[2] = LANE.foul - (s - WHEN.release) * ROLL_SPEED;
    return out;
  }
  if (s < WHEN.rise) {
    // Under the hood, then under the floor: out of sight.
    out[0] = 0;
    out[1] = -BALL_R * 2;
    out[2] = UNDER_HOOD_Z;
    return out;
  }
  if (s < WHEN.onRack) {
    // Up out of the return's hood.
    const k = ease((s - WHEN.rise) / (WHEN.onRack - WHEN.rise));
    out[0] = RETURN.dx;
    out[1] = lerp(-BALL_R, onRack, k);
    out[2] = lerp(RETURN.mouth - 0.12, RETURN.mouth + 0.1, k);
    return out;
  }
  // Along the rack to its end, slowing as it gets there, and waiting.
  const k = Math.min(1, (s - WHEN.onRack) / (WHEN.rest - WHEN.onRack));
  out[0] = RETURN.dx;
  out[1] = onRack;
  out[2] = lerp(RETURN.mouth + 0.1, RETURN.end, 1 - (1 - k) * (1 - k));
  return out;
}
const HAND: [number, number, number] = [0, 0, 0];

/* ── the pins and the sweep ───────────────────────────────────────── */

/** Where the sweep bar is along the lane at `s`: under the hood, out over the pins, and back again drawing them with it. */
export const SWEEP = { home: LANE.hood - 0.32, out: HEAD_PIN_Z + 0.26, high: 0.3, low: 0.07 } as const;
export function sweepZ(s: number): number {
  if (s <= WHEN.sweepOut || s >= WHEN.sweepHome) return SWEEP.home;
  if (s < WHEN.sweepDown) return lerp(SWEEP.home, SWEEP.out, ease((s - WHEN.sweepOut) / (WHEN.sweepDown - WHEN.sweepOut)));
  if (s < WHEN.sweepBack) return SWEEP.out;
  return lerp(SWEEP.out, SWEEP.home, ease((s - WHEN.sweepBack) / (WHEN.sweepHome - WHEN.sweepBack)));
}
/** How high the sweep bar is carried at `s`: high on the way out, let down in front of the pins, low on the way back. */
export function sweepY(s: number): number {
  if (s < WHEN.sweepDown || s >= WHEN.sweepHome) return SWEEP.high;
  return lerp(SWEEP.high, SWEEP.low, ease((s - WHEN.sweepDown) / (WHEN.sweepBack - WHEN.sweepDown)));
}

/** When pin `i` is struck: the head pin first, each row a moment after the one in front. */
export function struckAt(i: number): number {
  return WHEN.hit + PIN_SPOTS[i][2] * 0.11 + jit(i, 4) * 0.05;
}
/** How long a pin takes to go over. */
export const TIP_SECONDS = 0.6;

/**
 * Pin `i` at `s` seconds into the turn, written into `out` as
 * [x from the middle of the lane, z, how far it is tipped over 0..1,
 * the way it falls as an angle about the upright, how big 0..1].
 * It stands; is struck and goes over, sliding a little the way it
 * fell; lies there; is drawn back under the hood by the sweep; and
 * stands again on its spot, set down small and grown to its size.
 * Allocates nothing.
 */
export function pinAt(s: number, i: number, out: [number, number, number, number, number]): typeof out {
  const px = PIN_SPOTS[i][0];
  const pz = PIN_SPOTS[i][1];
  // Away from the ball, which comes up the middle: outward and back, each its own way.
  const away = Math.atan2(-(0.75 + jit(i, 1) * 0.5), (px === 0 ? jit(i, 2) - 0.5 : Math.sign(px)) * (0.5 + jit(i, 3)));
  const hit = struckAt(i);
  out[3] = away;
  if (s >= WHEN.setFrom) {
    out[0] = px;
    out[1] = pz;
    out[2] = 0;
    out[4] = ease((s - WHEN.setFrom - jit(i, 5) * 0.25) / (WHEN.setTo - WHEN.setFrom - 0.25));
    return out;
  }
  if (s < hit) {
    out[0] = px;
    out[1] = pz;
    out[2] = 0;
    out[4] = 1;
    return out;
  }
  const k = ease((s - hit) / TIP_SECONDS);
  const slide = (0.05 + jit(i, 6) * 0.07) * k;
  out[0] = Math.max(-LANE.half + PIN.r, Math.min(LANE.half - PIN.r, px + Math.cos(away) * slide));
  out[1] = pz + Math.sin(away) * slide;
  out[2] = k;
  out[4] = 1;
  // The sweep draws it back: nothing lies in front of the bar while the bar is down.
  if (s >= WHEN.sweepBack) out[1] = Math.min(out[1], sweepZ(s) - 0.05);
  return out;
}

/* ── lights ───────────────────────────────────────────────────────── */

/** How many bulbs run along the far wall and along the near one, and along the front of each pinsetter's hood. */
export const BULBS = { far: 15, near: 15, hood: 5 } as const;
/** How long the chase takes to go once along a row, in seconds. Slow: the board draws twenty frames a second at rest. */
export const CHASE_SECONDS = 6;
/** How bright bulb `i` of `n` is at `t`, 0..1: one soft swell going along the row, never a flash. */
export function chaseAt(t: number, i: number, n: number): number {
  const k = turn(t / CHASE_SECONDS - i / n, 1);
  const near = Math.min(k, 1 - k) * 2;
  return 0.22 + 0.78 * ease(1 - near * 1.9);
}

/** How bright the star sign's tubes are at `t`, 0..1: they breathe, about once every seven seconds. */
export function neonAt(t: number): number {
  return 0.72 + 0.2 * Math.sin(t * 0.9) + 0.08 * Math.sin(t * 2.1 + 0.7);
}

/** How fast the mirror ball over the shoe counter turns, in radians a second. */
export const MIRROR_TURN = 0.35;

/* ── what the tests need ──────────────────────────────────────────── */

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: the outside of each lane at its two ends, the outside
 * of the kid, the ball return's rack and the hood, each with how high
 * the thing there stands.
 */
export const LANE_POINTS: readonly (readonly [number, number, number])[] = [-1, 1].flatMap((side) => [
  [side * (LANE.x + LANE.half + LANE.gutter), LANE.approach, LANE.top],
  [side * (LANE.x + LANE.half + LANE.gutter), LANE.foul, LANE.top],
  [side * (LANE.x + LANE.half + LANE.gutter), LANE.hoodEnd, LANE.hoodTop],
  [side * (LANE.x + KID_AT.dx + (KID.width / 2) * KID_SCALE), KID_AT.z, KID.height * KID_SCALE + HOP_HIGH * KID_SCALE],
  [side * (LANE.x + RETURN.dx + BALL_R), RETURN.end, RETURN.top + BALL_R * 2],
] as [number, number, number][]);
