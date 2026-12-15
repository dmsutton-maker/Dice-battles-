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
  apart (David, 15 Dec 2026: the pins should fall "in different
  directions", the kid should "walk back to pick it up", "make the
  balls move faster"). The kid walks to the line swinging the ball and
  lays it on the boards; it is at the pins in a little over a second,
  skidding straight and then hooking in to its line; the hit spreads
  back through the triangle, each pin thrown its own way, and the ball
  goes on under the hood. Turn by turn it is a strike or a few pins
  left standing, by a hash of the turn's number. The kid cheers (two
  hops for a strike, a small one otherwise), turns round and walks
  back up the approach to the ball return while the sweep clears the
  deck and ten new pins are set; the ball comes up the return and
  rolls along its rack; the kid bends, picks it up, turns to the lane
  and lines up. Nothing in a turn appears or goes at once: the ball is
  one ball the whole way round, in the hand, on the lane, on the rack,
  or hidden under the hood and the floor.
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

/** How far apart the middle of the ball and the middle of a pin are when they touch. */
export const REACH = BALL_R + PIN.r;

/** One turn of a lane, in seconds; the right-hand lane is half a turn behind the left. */
export const TURN_SECONDS = 15;
/** The seconds into the turn at which each thing happens. */
export const WHEN = {
  /** The kid, lined up at the back of the approach with the ball, walks to the line and lets it go there. */
  release: 1.7,
  /** It meets the head pin. */
  hit: 2.9,
  /** The kid hops from here. */
  hop: 3.25,
  hopEnd: 4.85,
  /** The sweep bar comes out from under the hood, over the pins... */
  sweepOut: 4.6,
  /** ...is let down in front of them... */
  sweepDown: 5.8,
  /** ...draws them back under the hood... */
  sweepBack: 6.2,
  sweepHome: 7.8,
  /** ...and ten new pins are set. */
  setFrom: 8.1,
  setTo: 9.3,
  /** The kid turns round at the line... */
  turnBack: 5.3,
  /** ...walks back up the approach... */
  walkBack: 6.1,
  /** ...is at the ball return, and turns to face it. */
  atRack: 8.3,
  faceRack: 8.9,
  /** The ball comes up out of the ball return... */
  rise: 8.4,
  /** ...is on the rack... */
  onRack: 9.3,
  /** ...and has rolled to the end of it. */
  rest: 10.8,
  /** The kid bends and reaches for it... */
  reach: 11.0,
  /** ...has a hand on it, and lifts it from here... */
  pick: 11.7,
  /** ...stands up with it, turns to the lane... */
  lifted: 12.4,
  /** ...and is lined up, the ball held in front, until the turn comes round. */
  faceLane: 13.2,
} as const;

/** How far into its turn a lane is at `t` seconds: `side` is -1 for the left-hand lane, 1 for the right. */
export function turnAt(t: number, side: number): number {
  return turn(t + (side > 0 ? TURN_SECONDS / 2 : 0), TURN_SECONDS);
}
/** Which turn a lane is on at `t` seconds, counted from the clock's zero. */
export function turnNumber(t: number, side: number): number {
  return Math.floor((t + (side > 0 ? TURN_SECONDS / 2 : 0)) / TURN_SECONDS);
}

/* ── how a ball goes: the plays ───────────────────────────────────── */

/**
 * The ways a ball can go in among the pins. `x` is where it crosses
 * the head pin's row, from the middle of the lane; `carry` is how far
 * out to each side of its line the pins go over, its own reach and
 * what the pins it throws take with them. A pin further out than that
 * is left standing for the sweep: so what is left is always what was
 * furthest from the ball, the corner pins of a ball up the middle, the
 * far side of a ball that came in wide.
 */
export const PLAYS: readonly { readonly x: number; readonly carry: number }[] = [
  { x: 0.03, carry: 9 },
  { x: 0.1, carry: 0.2 },
  { x: -0.03, carry: 9 },
  { x: 0, carry: 0.16 },
  { x: 0.02, carry: 9 },
  { x: 0.05, carry: 0.2 },
  { x: -0.09, carry: 0.2 },
  { x: -0.02, carry: 9 },
];
/** Turn `j` of round `round`, before the first two of a round are looked at: every play once a round, in an order hashed from the round's number. */
function dealt(round: number, j: number, side: number): number {
  const lane = side > 0 ? 8 : 7;
  const stride = 1 + 2 * Math.floor(jit(round, lane) * (PLAYS.length / 2));
  return (Math.floor(jit(round, lane + 2) * PLAYS.length) + stride * j) % PLAYS.length;
}
/**
 * Which play a lane's turn `n` is. The turns go in rounds of as many
 * turns as there are plays, and a round is every play once, in an
 * order hashed from the round's number: so every phone agrees, a
 * strike comes up as often as not, and no two rounds need be alike.
 * Never the same play twice running: where a round would open with
 * the play the last one closed with, its first two turns change places.
 */
export function playOf(n: number, side: number): number {
  const round = Math.floor(n / PLAYS.length);
  const j = n - round * PLAYS.length;
  if (j < 2 && dealt(round, 0, side) === dealt(round - 1, PLAYS.length - 1, side)) return dealt(round, 1 - j, side);
  return dealt(round, j, side);
}
/** Whether pin `i` goes over in play `play`. */
export function pinFalls(play: number, i: number): boolean {
  return Math.abs(PIN_SPOTS[i][0] - PLAYS[play].x) <= PLAYS[play].carry;
}
/** Whether play `play` is a strike: all ten down. */
export function isStrike(play: number): boolean {
  return STRIKES[play] === 1;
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

/**
 * The ball return on the approach, from the middle of the lane: a
 * little hood the ball comes up out of, and a short rack of two rails
 * it rolls along toward the player. `dx` is how far out from the
 * middle of the lane it stands, `mouth` where the ball comes up,
 * `end` where it comes to rest, `top` how high the rails carry it.
 */
export const RETURN = { dx: 0.2, mouth: LANE.foul + 0.2, end: LANE.foul + 1.1, top: 0.2 } as const;

/** Where the kid stands at the line to let the ball go, from the middle of the lane: toes just behind the foul line, a little to the inside. */
export const KID_AT = { dx: -0.14, z: LANE.foul + 0.22 } as const;
/** Where the kid stands to pick the ball up, facing the rack: beside its end, the bowling arm in line with the ball. The approach starts from here too. */
export const KID_PICK = { dx: -0.14, z: RETURN.end - KID.shoulderX * KID_SCALE } as const;
/** How far below the middle of the hand the middle of a held ball is: it hangs from the fingers, and a hand picking it up is on top of it. */
export const HOLD = BALL_R * 0.9;

/** The walk: how many steps the approach takes and the walk back, how high a step bobs (before scaling), how far the shoulders roll and twist, how far the arms swing. */
export const GAIT = { approachSteps: 4, backSteps: 5, bob: 0.014, roll: 0.07, twist: 0.14, swing: 0.5 } as const;
/**
 * The arm, in radians forward of hanging: holding the ball in front,
 * pushed away, at the top of the backswing (from straight down), at
 * the top of the follow-through, carrying, and the other arm out
 * behind for balance. `inside` is how far in under the body the
 * bowling arm is swung, so that the ball comes down past the ball
 * return's hood and not through it.
 */
export const ARM = { hold: 0.9, push: 1.05, back: -1.05, follow: 1.5, carry: 0.3, balance: -0.55, inside: 0.2 } as const;
/** When in the approach the ball is pushed away, and how long the forward swing and the follow-through take. */
const PUSH_AT = 0.55;
const SWING_SECONDS = 0.42;
const FOLLOW_SECONDS = 0.5;
const SETTLE_SECONDS = 1.3;
/** How far the kid leans when lined up. */
const LEAN_READY = 0.06;
/**
 * How far the kid leans down the lane to let the ball go: as far as
 * puts the ball on the boards with the arm hanging straight down, so
 * that it is laid on the lane and never dropped.
 */
export const LEAN_RELEASE = Math.acos(((BALL_R + HOLD) / KID_SCALE + KID.arm * Math.cos(ARM.inside)) / KID.shoulderY);
/**
 * How far the kid bends to the rack and how far the arm reaches: the
 * one bend and reach that put the hand on top of the ball where it
 * waits. Found once, here, by leaning until the arm is long enough.
 */
export const PICK_POSE: { readonly lean: number; readonly arm: number } = (() => {
  const f = (RETURN.dx - KID_PICK.dx) / KID_SCALE;
  const u = (RETURN.top + BALL_R - LANE.top + HOLD) / KID_SCALE;
  let lean = 0;
  for (; lean < 0.8; lean += 0.0005) {
    if (Math.hypot(f - KID.shoulderY * Math.sin(lean), KID.shoulderY * Math.cos(lean) - u) <= KID.arm) break;
  }
  const world = Math.atan2(f - KID.shoulderY * Math.sin(lean), KID.shoulderY * Math.cos(lean) - u);
  return { lean, arm: world + lean };
})();
/** Where the ball is let go, from the middle of the lane: under the hand, a little beyond the foul line. */
export const RELEASE = {
  x: KID_AT.dx + (KID.shoulderX - KID.arm * Math.sin(ARM.inside)) * KID_SCALE,
  z: KID_AT.z - KID.shoulderY * Math.sin(LEAN_RELEASE) * KID_SCALE,
} as const;

const seg = (s: number, a: number, b: number) => (s <= a ? 0 : s >= b ? 1 : (s - a) / (b - a));

/** How high off the floor the kid hops, before scaling: after a strike, and after a few pins. */
export const HOP_HIGH = 0.085;
export const HOP_SMALL = 0.04;
/** How long the arms take to go up, and to come down. */
const CHEER_SECONDS = 0.45;
/** How far up the arms go in the cheer after a few pins, as a part of the whole cheer. */
export const CHEER_SMALL = 0.45;
/** How high off the floor the kid is at `s`, before scaling: two hops after a strike, feet down between, and one small one after a few pins. */
export function hopAt(s: number, play: number): number {
  if (s <= WHEN.hop || s >= WHEN.hopEnd) return 0;
  const k = (s - WHEN.hop) / (WHEN.hopEnd - WHEN.hop);
  if (STRIKES[play] === 1) return HOP_HIGH * Math.abs(Math.sin(k * Math.PI * 2));
  return k < 0.5 ? HOP_SMALL * Math.sin(k * Math.PI * 2) : 0;
}
/** How far both arms are thrown up at `s`, 0..1: right up and held through the hops for a strike, half up and down again for a few pins. */
export function cheerAt(s: number, play: number): number {
  if (s <= WHEN.hop - 0.3 || s >= WHEN.hopEnd + CHEER_SECONDS) return 0;
  const up = ease((s - (WHEN.hop - 0.3)) / CHEER_SECONDS);
  if (STRIKES[play] === 1) return up * (1 - ease((s - WHEN.hopEnd) / CHEER_SECONDS));
  return CHEER_SMALL * up * (1 - ease((s - WHEN.hop - 0.6) / 0.5));
}

/** How far the kid leans forward at `s`, in radians. */
function leanAt(s: number): number {
  if (s < WHEN.release) return lerp(LEAN_READY, LEAN_RELEASE, ease(seg(s, PUSH_AT, WHEN.release)));
  if (s < WHEN.release + SETTLE_SECONDS) return lerp(LEAN_RELEASE, 0, ease(seg(s, WHEN.release + 0.15, WHEN.release + SETTLE_SECONDS)));
  if (s < WHEN.reach) return 0;
  if (s < WHEN.pick) return lerp(0, PICK_POSE.lean, ease(seg(s, WHEN.reach, WHEN.pick)));
  if (s < WHEN.lifted) return lerp(PICK_POSE.lean, 0, ease(seg(s, WHEN.pick, WHEN.lifted)));
  return lerp(0, LEAN_READY, ease(seg(s, WHEN.faceLane, WHEN.faceLane + 0.6)));
}
/** When the forward swing starts. */
const SWING_FROM = WHEN.release - SWING_SECONDS;
/** How far the bowling arm is swung at `s`, in radians from hanging down the body: positive is forward. The swing only; the walk and the cheer are added by kidAt. */
export function armAt(s: number): number {
  if (s < PUSH_AT) return lerp(ARM.hold, ARM.push, ease(s / PUSH_AT));
  if (s < SWING_FROM) return lerp(ARM.push, ARM.back + leanAt(SWING_FROM), ease(seg(s, PUSH_AT, SWING_FROM)));
  if (s < WHEN.release) {
    // Down and through, quickening: by the line the arm hangs straight down, whatever the lean.
    const k = seg(s, SWING_FROM, WHEN.release);
    return ARM.back * (1 - k * k) + leanAt(s);
  }
  if (s < WHEN.release + FOLLOW_SECONDS) {
    const k = 1 - seg(s, WHEN.release, WHEN.release + FOLLOW_SECONDS);
    return lerp(LEAN_RELEASE, ARM.follow, 1 - k * k);
  }
  if (s < WHEN.release + SETTLE_SECONDS) return lerp(ARM.follow, 0, ease(seg(s, WHEN.release + FOLLOW_SECONDS, WHEN.release + SETTLE_SECONDS)));
  if (s < WHEN.reach) return 0;
  if (s < WHEN.pick) return lerp(0, PICK_POSE.arm, ease(seg(s, WHEN.reach, WHEN.pick)));
  if (s < WHEN.lifted) return lerp(PICK_POSE.arm, ARM.carry, ease(seg(s, WHEN.pick, WHEN.lifted)));
  return lerp(ARM.carry, ARM.hold, ease(seg(s, WHEN.lifted, WHEN.faceLane)));
}
/** The other arm: on the ball with the first while it is held, out behind for balance in the swing. */
function offArmAt(s: number): number {
  if (s < PUSH_AT) return lerp(ARM.hold, ARM.push, ease(s / PUSH_AT));
  if (s < SWING_FROM) return lerp(ARM.push, ARM.balance, ease(seg(s, PUSH_AT, SWING_FROM)));
  if (s < WHEN.release + FOLLOW_SECONDS) return ARM.balance;
  if (s < WHEN.release + SETTLE_SECONDS) return lerp(ARM.balance, 0, ease(seg(s, WHEN.release + FOLLOW_SECONDS, WHEN.release + SETTLE_SECONDS)));
  if (s < WHEN.lifted) return 0;
  return lerp(0, ARM.hold, ease(seg(s, WHEN.lifted, WHEN.faceLane)));
}

/** How far in under the body the bowling arm is at `s`: brought in as the ball is pushed away, out again once it has gone. */
function insideAt(s: number): number {
  if (s < WHEN.release + FOLLOW_SECONDS) return ARM.inside * ease(s / PUSH_AT);
  return ARM.inside * (1 - ease(seg(s, WHEN.release + FOLLOW_SECONDS, WHEN.release + SETTLE_SECONDS)));
}

/** A kid's pose: [x from the middle of the lane, z, how high the feet are (before scaling), which way it faces, how far it leans forward, the bowling arm, the other arm, how far the shoulders roll, how far in under the body the bowling arm is]. */
export type Pose = [number, number, number, number, number, number, number, number, number];
/**
 * The kid at `s` seconds into a turn of play `play`, written into
 * `out`. Facing 0 is down the lane, and it turns the same way round
 * all turn long: right round at the line (pi), a quarter more to face
 * the rack, and the last quarter to face the lane again. It walks to
 * the line swinging the ball, lets it go, watches, cheers, turns
 * round, walks back, turns to the rack, waits for the ball, bends,
 * picks it up, turns to the lane and lines up. Allocates nothing.
 */
export function kidAt(s: number, play: number, out: Pose): Pose {
  let w = 0;
  let step = 0;
  let stride = 0;
  let z: number = KID_PICK.z;
  let x: number = KID_PICK.dx;
  let face = 0;
  if (s < WHEN.release) {
    w = ease(s / WHEN.release);
    step = Math.sin(w * GAIT.approachSteps * Math.PI);
    z = lerp(KID_PICK.z, KID_AT.z, w);
    x = lerp(KID_PICK.dx, KID_AT.dx, w);
  } else if (s < WHEN.walkBack) {
    z = KID_AT.z;
    x = KID_AT.dx;
    face = Math.PI * ease(seg(s, WHEN.turnBack, WHEN.walkBack));
  } else if (s < WHEN.atRack) {
    w = ease(seg(s, WHEN.walkBack, WHEN.atRack));
    step = Math.sin(w * GAIT.backSteps * Math.PI);
    stride = step;
    z = lerp(KID_AT.z, KID_PICK.z, w);
    x = lerp(KID_AT.dx, KID_PICK.dx, w);
    face = Math.PI;
  } else if (s < WHEN.lifted) {
    face = Math.PI * (1 + 0.5 * ease(seg(s, WHEN.atRack, WHEN.faceRack)));
  } else {
    face = Math.PI * (1.5 + 0.5 * ease(seg(s, WHEN.lifted, WHEN.faceLane)));
  }
  const cheer = cheerAt(s, play);
  const a = armAt(s) + stride * GAIT.swing;
  const b = offArmAt(s) - stride * GAIT.swing;
  out[0] = x;
  out[1] = z;
  out[2] = hopAt(s, play) + Math.abs(step) * GAIT.bob;
  out[3] = face + stride * GAIT.twist;
  out[4] = leanAt(s);
  out[5] = a + (CHEER_UP - a) * cheer;
  out[6] = b + (CHEER_UP - b) * cheer;
  out[7] = stride * GAIT.roll;
  out[8] = insideAt(s);
  return out;
}
/** How far the arms go up in a cheer, in radians from hanging down. */
export const CHEER_UP = 2.75;

/**
 * Where the middle of the bowling hand is for a kid posed `p`, written
 * into `out` as [x from the middle of the lane, height above the
 * alley floor, z]: the arm swung from the shoulder and held in under
 * the body, the body leaned from the feet, the whole kid turned. (The
 * roll of the shoulders is left out: there is none while the ball is
 * in the hand.) Allocates nothing.
 */
export function handOf(p: Pose, out: [number, number, number]): [number, number, number] {
  const long = Math.cos(p[8]) * KID.arm;
  const across = KID.shoulderX - Math.sin(p[8]) * KID.arm;
  const y = KID.shoulderY - Math.cos(p[5]) * long;
  const z = -Math.sin(p[5]) * long;
  const cl = Math.cos(p[4]);
  const sl = Math.sin(p[4]);
  const up = y * cl + z * sl;
  const back = -y * sl + z * cl;
  const cf = Math.cos(p[3]);
  const sf = Math.sin(p[3]);
  out[0] = p[0] + (across * cf + back * sf) * KID_SCALE;
  out[1] = LANE.top + (p[2] + up) * KID_SCALE;
  out[2] = p[1] + (-across * sf + back * cf) * KID_SCALE;
  return out;
}

/* ── the ball ─────────────────────────────────────────────────────── */

/** How fast the ball rolls down the lane, in units a second: one steady speed from the hand to under the hood. */
export const ROLL_SPEED = (RELEASE.z - (HEAD_PIN_Z + REACH)) / (WHEN.hit - WHEN.release);
/** Where under the hood the ball has gone out of sight, and when it gets there. */
export const UNDER_HOOD_Z = LANE.hood - 0.42;
export const WHEN_GONE = WHEN.release + (RELEASE.z - UNDER_HOOD_Z) / ROLL_SPEED;
/** How far down the lane the ball skids straight before it starts to hook in to its line, as a part of the way to the pins. */
export const HOOK_FROM = 0.45;
/** Where the ball comes onto the rack out of the return's hood. */
const RACK_FROM = RETURN.mouth + 0.1;
/** How far round the ball has turned by the time it is at the end of the rack: it is held that way up until it is let go. */
const HELD_TURN = (RETURN.end - RACK_FROM) / BALL_R;

const POSE: Pose = [0, 0, 0, 0, 0, 0, 0, 0, 0];
const HAND: [number, number, number] = [0, 0, 0];

/**
 * Where a lane's ball is at `s` seconds into a turn of play `play`,
 * written into `out` as [x from the middle of the lane, height of its
 * middle above the alley floor, z, how far it has turned over]. It is
 * always in one of four places: hanging from the kid's hand, wherever
 * the kid is; rolling on the lane; out of sight under the hood and the
 * floor; or on the return's rack. Allocates nothing.
 */
export function ballAt(s: number, play: number, out: [number, number, number, number]): typeof out {
  const onLane = LANE.top + BALL_R;
  const onRack = RETURN.top + BALL_R;
  if (s < WHEN.release || s >= WHEN.pick) {
    handOf(kidAt(s, play, POSE), HAND);
    out[0] = HAND[0];
    out[1] = HAND[1] - HOLD;
    out[2] = HAND[2];
    out[3] = HELD_TURN;
    return out;
  }
  if (s < WHEN_GONE) {
    // A skid straight off the hand, then a hook in to its line, and straight on through the pins.
    const p = (s - WHEN.release) / (WHEN.hit - WHEN.release);
    out[0] = lerp(RELEASE.x, PLAYS[play].x, ease((p - HOOK_FROM) / (1 - HOOK_FROM)));
    out[1] = onLane;
    out[2] = RELEASE.z - (s - WHEN.release) * ROLL_SPEED;
    out[3] = HELD_TURN - (RELEASE.z - out[2]) / BALL_R;
    return out;
  }
  if (s < WHEN.rise) {
    // Under the hood, then under the floor: out of sight.
    out[0] = PLAYS[play].x;
    out[1] = -BALL_R * 2;
    out[2] = UNDER_HOOD_Z;
    out[3] = 0;
    return out;
  }
  if (s < WHEN.onRack) {
    // Up out of the return's hood.
    const k = ease((s - WHEN.rise) / (WHEN.onRack - WHEN.rise));
    out[0] = RETURN.dx;
    out[1] = lerp(-BALL_R, onRack, k);
    out[2] = lerp(RETURN.mouth - 0.12, RACK_FROM, k);
    out[3] = 0;
    return out;
  }
  // Along the rack to its end, slowing as it gets there, and waiting for the hand.
  const k = Math.min(1, (s - WHEN.onRack) / (WHEN.rest - WHEN.onRack));
  out[0] = RETURN.dx;
  out[1] = onRack;
  out[2] = lerp(RACK_FROM, RETURN.end, 1 - (1 - k) * (1 - k));
  out[3] = (out[2] - RACK_FROM) / BALL_R;
  return out;
}

/* ── the pins and the sweep ───────────────────────────────────────── */

/** Where the sweep bar is along the lane at `s`: under the hood, out over the pins, and back again drawing them with it. */
export const SWEEP = { home: LANE.hood - 0.32, out: HEAD_PIN_Z + 0.26, high: 0.3, low: 0.07, push: 0.05, tip: 0.2 } as const;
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

/**
 * How the pins go: how fast a thrown pin crosses to the next one, how
 * long a pin slides, how long a pin that rocks first rocks for and how
 * far, and how far out the middle of a lying pin's base or the tip of
 * its head may be from the middle of the lane (the boards and both
 * gutters, and no further).
 */
export const PIN_GO = { fly: 1.3, slide: 0.75, wobble: 0.34, rock: 0.1 } as const;
export const PIN_EDGE = LANE.half + LANE.gutter;

const PIN_N = PIN_SPOTS.length;
/** For every play and pin: when it is struck (never, if it is left standing), which way it is thrown, how far it slides, how far it turns as it slides, how long it takes to go over, whether it rocks first. */
const P_HIT = new Float64Array(PLAYS.length * PIN_N);
const P_DIR = new Float64Array(PLAYS.length * PIN_N);
const P_SLIDE = new Float64Array(PLAYS.length * PIN_N);
const P_SPIN = new Float64Array(PLAYS.length * PIN_N);
const P_TIP = new Float64Array(PLAYS.length * PIN_N);
const P_ROCK = new Uint8Array(PLAYS.length * PIN_N);
const STRIKES = new Uint8Array(PLAYS.length);
for (let play = 0; play < PLAYS.length; play++) {
  const line = PLAYS[play].x;
  let down = 0;
  for (let i = 0; i < PIN_N; i++) {
    const n = play * PIN_N + i;
    const h = i + play * 17;
    const px = PIN_SPOTS[i][0];
    const pz = PIN_SPOTS[i][1];
    const dx = px - line;
    if (Math.abs(dx) > PLAYS[play].carry) {
      P_HIT[n] = Infinity;
      continue;
    }
    down++;
    if (Math.abs(dx) < REACH) {
      // The ball itself: struck when the ball's middle is a ball and a pin from it, and thrown from the ball's middle through its own, and a little wider.
      const along = Math.sqrt(REACH * REACH - dx * dx);
      P_HIT[n] = WHEN.hit + (HEAD_PIN_Z + REACH - (pz + along)) / ROLL_SPEED;
      P_DIR[n] = Math.atan2(-along / REACH - 0.4, (dx / REACH) * 1.6 + (jit(h, 1) - 0.5) * 0.5);
    } else {
      // Outside the ball's reach: the pin inside it is thrown out across the row and takes it, a moment later, out and back.
      P_HIT[n] = WHEN.hit + (HEAD_PIN_Z + REACH - pz) / ROLL_SPEED + 0.03 + (Math.abs(dx) - REACH + PIN.r) / PIN_GO.fly;
      P_DIR[n] = Math.atan2(-(0.35 + jit(h, 1) * 0.5), Math.sign(dx) * (0.9 + jit(h, 2) * 0.3));
    }
    P_SLIDE[n] = 0.1 + jit(h, 3) * 0.15;
    P_TIP[n] = 0.34 + jit(h, 4) * 0.12;
    // About one in four turns as it slides, and about one in five behind the head pin rocks before it goes.
    P_SPIN[n] = jit(h, 5) < 0.27 ? (jit(h, 6) < 0.5 ? -1 : 1) * (1.3 + jit(h, 7) * 1.2) : (jit(h, 6) - 0.5) * 0.5;
    P_ROCK[n] = i > 0 && jit(h, 8) < 0.2 ? 1 : 0;
  }
  STRIKES[play] = down === PIN_N ? 1 : 0;
}
/** How near the middle line of a falling or lying pin may come to the middle of a pin left standing: it would have knocked it over. */
export const PIN_CLEAR = PIN.r * 2;
/** How near pin `i` of play `play` comes to any pin that play leaves standing, from the moment it is struck until it lies still. */
export function nearestStanding(play: number, i: number): number {
  const n = play * PIN_N + i;
  let nearest = Infinity;
  for (let k = 0; k <= 24; k++) {
    pinAt(P_HIT[n] + ((P_ROCK[n] ? PIN_GO.wobble : 0) + PIN_GO.slide) * (k / 24), i, play, TRY);
    const lx = Math.cos(TRY[3]) * PIN.tall * Math.sin((Math.abs(TRY[2]) * Math.PI) / 2);
    const lz = Math.sin(TRY[3]) * PIN.tall * Math.sin((Math.abs(TRY[2]) * Math.PI) / 2);
    for (let j = 0; j < PIN_N; j++) {
      if (P_HIT[play * PIN_N + j] !== Infinity) continue;
      const qx = PIN_SPOTS[j][0] - TRY[0];
      const qz = PIN_SPOTS[j][1] - TRY[1];
      const along = lx * lx + lz * lz > 0 ? Math.max(0, Math.min(1, (qx * lx + qz * lz) / (lx * lx + lz * lz))) : 0;
      nearest = Math.min(nearest, Math.hypot(qx - lx * along, qz - lz * along));
    }
  }
  return nearest;
}
const TRY: [number, number, number, number, number] = [0, 0, 0, 0, 0];
// A pin thrown at a pin that is left standing would have taken it down: so beside a standing pin a pin goes
// straighter back, or glances in off it toward the ball's line, and does not slide so far or turn.
for (let play = 0; play < PLAYS.length; play++) {
  if (STRIKES[play] === 1) continue;
  for (let i = 0; i < PIN_N; i++) {
    const n = play * PIN_N + i;
    if (P_HIT[n] === Infinity) continue;
    const first = P_DIR[n];
    const inward = Math.cos(first) >= 0 ? -1 : 1;
    for (let go = 1; go <= 22 && nearestStanding(play, i) < PIN_CLEAR + 0.006; go++) {
      P_SPIN[n] = 0;
      P_SLIDE[n] = Math.max(0.06, P_SLIDE[n] * 0.92);
      P_DIR[n] = (go <= 10 ? first + (-Math.PI / 2 - first) * (go / 10) : -Math.PI / 2 + inward * 0.1 * (go - 10)) + (jit(i + play * 17, 9) - 0.5) * 0.08;
    }
  }
}

/** When pin `i` is struck in play `play`, in seconds into the turn: the head pin first, then the hit spreading back and out. Infinity for a pin left standing. */
export function struckAt(i: number, play: number): number {
  return P_HIT[play * PIN_N + i];
}
/** By when pin `i` lies still in play `play`. */
export function stillAt(i: number, play: number): number {
  const n = play * PIN_N + i;
  return P_HIT[n] + (P_ROCK[n] ? PIN_GO.wobble : 0) + Math.max(P_TIP[n], PIN_GO.slide);
}
/** Whether pin `i` rocks before it goes over in play `play`, and how far it turns as it slides. */
export function pinRocks(i: number, play: number): boolean {
  return P_ROCK[play * PIN_N + i] === 1;
}
export function pinSpin(i: number, play: number): number {
  return P_SPIN[play * PIN_N + i];
}

/**
 * Pin `i` at `s` seconds into a turn of play `play`, written into
 * `out` as [x from the middle of the lane, z, how far it is tipped
 * over (1 is flat; a rocking pin goes a little either way first),
 * which way its head points as an angle about the upright, how big
 * 0..1]. It stands; is struck, by the ball or by the pin beside it,
 * and goes over the way it was thrown, sliding back along the deck
 * and sometimes turning as it slides; lies there; is drawn back under
 * the hood by the sweep; and stands again on its spot, set down small
 * and grown to its size. A pin the ball left standing stands until
 * the sweep's bar reaches it and pushes it over backward. A lying pin
 * is kept whole between the gutters and its base on the deck.
 * Allocates nothing.
 */
export function pinAt(s: number, i: number, play: number, out: [number, number, number, number, number]): typeof out {
  const px = PIN_SPOTS[i][0];
  const pz = PIN_SPOTS[i][1];
  const n = play * PIN_N + i;
  out[0] = px;
  out[1] = pz;
  out[2] = 0;
  out[3] = -Math.PI / 2;
  out[4] = 1;
  if (s >= WHEN.setFrom) {
    out[4] = ease((s - WHEN.setFrom - jit(i, 5) * 0.25) / (WHEN.setTo - WHEN.setFrom - 0.25));
    return out;
  }
  const hit = P_HIT[n];
  if (s < hit) {
    // Left standing: the bar comes to it, and it goes over backward ahead of the bar.
    if (s >= WHEN.sweepBack) {
      const bar = sweepZ(s) - SWEEP.push;
      if (bar < pz) {
        out[1] = bar;
        out[2] = Math.min(1, (pz - bar) / SWEEP.tip);
      }
    }
    return out;
  }
  let since = s - hit;
  if (P_ROCK[n] === 1) {
    if (since < PIN_GO.wobble) {
      out[3] = P_DIR[n];
      out[2] = PIN_GO.rock * Math.sin((since / PIN_GO.wobble) * Math.PI * 2);
      return out;
    }
    since -= PIN_GO.wobble;
  }
  const k = Math.min(1, since / P_TIP[n]);
  const m = 1 - Math.min(1, since / PIN_GO.slide);
  const gone = 1 - m * m;
  const far = P_SLIDE[n] * gone;
  const tip = k * Math.sqrt(k);
  const head = P_DIR[n] + P_SPIN[n] * gone;
  // How far across the lane the tip of its head is from its base, as it lies now.
  const across = Math.cos(head) * PIN.tall * Math.sin((tip * Math.PI) / 2);
  const x = px + Math.cos(P_DIR[n]) * far;
  out[0] = Math.max(-PIN_EDGE + PIN.r - Math.min(0, across), Math.min(PIN_EDGE - PIN.r - Math.max(0, across), x));
  out[1] = Math.max(LANE.deck + PIN.r, pz + Math.sin(P_DIR[n]) * far);
  out[2] = tip;
  out[3] = head;
  // The sweep draws it back: no part of it lies in front of the bar while the bar is down.
  if (s >= WHEN.sweepBack) out[1] = Math.min(out[1], sweepZ(s) - SWEEP.push - Math.max(0, Math.sin(head)) * PIN.tall);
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
  [side * (LANE.x + KID_PICK.dx + (KID.width / 2) * KID_SCALE), KID_PICK.z + (KID.width / 2) * KID_SCALE, KID.height * KID_SCALE + GAIT.bob * KID_SCALE],
  [side * (LANE.x + RETURN.dx + BALL_R), RETURN.end, RETURN.top + BALL_R * 2],
] as [number, number, number][]);
