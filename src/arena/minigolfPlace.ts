/*
  Where things are at the Mini Golf course (a coin-shop battlefield,
  built 14 Dec 2026), written down once so the board's own pieces
  (minigolfBoard.tsx), its life (minigolfLife.tsx) and its tests
  (tests/minigolf.test.ts) cannot disagree about it.

  The board itself is one hole of a crazy-golf course. The camera looks
  almost straight down, so the strips beside the walls are narrow: an
  iPhone 15 shows the ground to x 3.98 at the middle of the board and
  only 3.66 at the near end, and the wall's own top hides it out to
  about x 3.0. Each strip is therefore the NEXT hole of the course: a
  thin fairway of felt in a brick kerb running the length of the wall,
  with a golfer standing beside its tee at the far end, where a phone
  shows room for somebody to stand: side-on to the putt, on the paving
  just outside the kerb. The golfer putts on a timer; the
  ball rolls down the fairway toward the player. On the left it goes
  through a hollow log and drops into the cup; on the right it runs in
  under a big toy frog and out of its mouth, which opens for it, and
  drops into the cup beyond.
*/

/** Deterministic 0..1 from a number and a channel. Never Math.random: the board is the same every round. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 9.4142) * 43758.5453;
  return s - Math.floor(s);
}

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
export const GROUND = -0.12;

/** The fairway in each strip: its middle line at x plus and minus `x`, from the tee to its near end. */
export const FAIRWAY = {
  x: 3.3,
  halfWidth: 0.23,
  /** The far end, behind the tee. */
  zFar: -4.5,
  /** How wide the brick kerb round it is. */
  kerb: 0.055,
} as const;

/** Where the ball is struck from. */
export const TEE_Z = -3.5;
/** The cup on each hole, and where its fairway stops beyond it: the left-hand hole is the long one. */
export const HOLES = {
  left: { cupZ: 2.2, zNear: 2.75 },
  right: { cupZ: 1.15, zNear: 1.7 },
} as const;
export const holeOf = (side: number) => (side < 0 ? HOLES.left : HOLES.right);
/** The hollow log on the left-hand hole: the ball goes in one end and comes out of the other. */
export const LOG = {
  z: -1.0,
  length: 1.0,
  radius: 0.21,
  /** How thick its wall of wood is, and how far above the felt its middle line lies: it is bedded a little into the fairway, so the ball rolls in along the felt. */
  wall: 0.04,
  axis: 0.11,
} as const;
/**
 * The frog on the right-hand hole: where it sits and how big it is. It
 * faces the player. The ball runs in under its tail and out of its
 * mouth, which opens to let it out.
 */
export const FROG = { z: -0.85, width: 0.6, length: 0.84, height: 0.36 } as const;

/** A golf ball out on the course: a toy one, big enough to follow on a phone. */
export const BALL_R = 0.075;

/** The two golfers: which side, what they wear, and how far into the turn each starts. */
export const GOLFERS: readonly { side: -1 | 1; shirt: string; hat: string; trousers: string; skin: string; ball: string; offset: number }[] = [
  { side: -1, shirt: '#e8806a', hat: '#f3e2b0', trousers: '#3d5a80', skin: '#e9bf9a', ball: '#fbf8ee', offset: 0 },
  { side: 1, shirt: '#7f9be0', hat: '#f6f2e6', trousers: '#6b4a3a', skin: '#b98560', ball: '#f6d76a', offset: 6.5 },
];

/**
 * A golfer before scaling, facing the ball: how wide across the
 * shoulders (which lie ALONG the putt), how far in front of the feet
 * the ball's line is, how far the toes are in front of the ankles and
 * the heels and seat behind them, and how tall.
 */
export const GOLFER = { width: 0.36, stand: 0.205, toe: 0.05, back: 0.07, height: 0.66 } as const;
/**
 * How big a golfer is drawn: 34 points across the shoulders on a phone,
 * a little under twice the size the rest of the course would make
 * them, which is what fits a strip a unit wide with the golfer standing
 * BESIDE the ball (David, 15 Dec 2026: "that's not how you hit a golf
 * ball"). It was 2.0 while they stood astride the line.
 */
export const GOLFER_SCALE = 1.9;
/**
 * The putter, before scaling: a thin shaft and a small flat blade. The
 * blade is `blade` long (toe to heel, across the putt), `face` thick
 * (along the putt) and `tall` high.
 */
export const PUTTER = { blade: 0.09, face: 0.03, tall: 0.032, shaft: 0.011 } as const;
/**
 * Where a golfer stands: side-on, on the paving outside the kerb, the
 * toes at the kerb and the ball's line `stand` in front of the feet.
 * This far out from the middle of the board on the golfer's own side.
 */
export const GOLFER_X = FAIRWAY.x + GOLFER.stand * GOLFER_SCALE;
/**
 * ...and this far down the board: the putter hangs straight down from
 * the shoulders at address, its face a hair behind the ball.
 */
export const GOLFER_Z = TEE_Z - BALL_R - (PUTTER.face / 2) * GOLFER_SCALE - 0.004;

/** One turn of a hole, in seconds: address the ball, putt, watch it roll, cheer, set down another. */
export const TURN_SECONDS = 13;
/** When in the turn the putter meets the ball, and how long the ball takes to reach the end. */
export const STRIKE = 3.0;
export const ROLL_SECONDS = 4.2;
/** When the next ball is set down on the tee. */
export const RESET = 11.2;

const wrap = (t: number, offset: number) => {
  const s = (t + offset) % TURN_SECONDS;
  return s < 0 ? s + TURN_SECONDS : s;
};

/** Where golfer `i` is in the turn at `t` seconds. */
export function turnAt(t: number, i: number): number {
  return wrap(t, GOLFERS[i].offset);
}

const ease = (k: number) => {
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return c * c * (3 - 2 * c);
};

/** A putt, in seconds either side of the strike: drawn back slowly, a breath at the top, through the ball and as far beyond it, held, let down. */
export const PUTT = { backFrom: 1.65, backTo: 0.62, through: 0.5, held: 1.35, down: 2.35 } as const;

/**
 * How far the putter is swung at `s` seconds into the turn, -1 (all the
 * way back) to 1 (followed through toward the cup, as far as it went
 * back: a pendulum); 0 at address. It passes 0 going forward exactly at
 * STRIKE, which is when the ball leaves, and never jumps.
 */
export function swingAt(s: number): number {
  const d = s - STRIKE;
  if (d < -PUTT.backFrom) return 0;
  // Back, slowly.
  if (d < -PUTT.backTo) return -ease((d + PUTT.backFrom) / (PUTT.backFrom - PUTT.backTo));
  // A breath at the top.
  if (d < -PUTT.through) return -1;
  // Through the ball: the same time and the same distance either side of it.
  if (d < PUTT.through) return -1 + 2 * ease((d + PUTT.through) / (2 * PUTT.through));
  // Held, then let down.
  if (d < PUTT.held) return 1;
  return 1 - ease((d - PUTT.held) / (PUTT.down - PUTT.held));
}

/** How far down the fairway the ball is at `s` seconds into the turn, 0 (on the tee) to 1 (gone in). It slows as it goes. */
export function rollAt(s: number): number {
  if (s < STRIKE) return 0;
  const k = (s - STRIKE) / ROLL_SECONDS;
  if (k >= 1) return 1;
  return 1 - (1 - k) * (1 - k);
}

/** How much of the ball there is to see at `s`: 1 on the tee and rolling, shrinking to nothing as it drops in, growing back as the next is set down. */
export function ballShown(s: number): number {
  const gone = STRIKE + ROLL_SECONDS;
  if (s < gone) return 1;
  if (s < gone + 0.3) return 1 - (s - gone) / 0.3;
  if (s < RESET) return 0;
  return ease((s - RESET) / 0.6);
}

/** How high the golfer is off the ground at `s`: two little hops when the ball goes in. */
export function hopAt(s: number): number {
  const from = STRIKE + ROLL_SECONDS + 0.2;
  const k = (s - from) / 1.6;
  if (k <= 0 || k >= 1) return 0;
  return Math.abs(Math.sin(k * Math.PI * 2)) * 0.1;
}

/** How far the putter is lifted in the air to cheer at `s`, 0..1. */
export function cheerAt(s: number): number {
  const from = STRIKE + ROLL_SECONDS + 0.1;
  if (s < from || s > from + 2.6) return 0;
  return ease((s - from) / 0.4) * (1 - ease((s - from - 1.9) / 0.7));
}

/** The world z the ball is at when it has rolled `u` of the way, on hole `side`. */
export function ballZ(u: number, side: -1 | 1): number {
  return TEE_Z + (holeOf(side).cupZ - TEE_Z) * u;
}

/**
 * How wide the frog's mouth is open at `t` seconds, 0..1. It opens as
 * the ball on its hole runs in under its tail, stays open while the
 * ball rolls out over its tongue, and shuts when the ball is clear; and
 * it yawns once more later in the turn. On a timer: scenery is told
 * nothing about the game.
 */
export function mouthAt(t: number): number {
  const s = turnAt(t, 1);
  const z = ballZ(rollAt(s), 1);
  const forBall = s < STRIKE ? 0 : ease((z - (FROG.z - 1.9)) / 1.5) * (1 - ease((z - (FROG.z + 0.95)) / 0.6));
  const yawn = ease((s - 9.4) / 1.0) * (1 - ease((s - 11.2) / 0.9)) * 0.8;
  return Math.max(forBall, yawn, 0);
}

/** One turn of the windmill's sails, in seconds: slow enough to be sails at twenty frames a second. */
export const SAIL_SECONDS = 9;
/** The windmill on the far left corner: where the hub of its sails is from the corner of the wall, how long a sail is, and how far the wheel is tipped back to face the camera. */
export const MILL = { hubX: -0.34, hubY: 2.04, hubZ: 0.38, sail: 0.46, tilt: 1.1 } as const;

/** The fountain in the pond beyond the kiosk: how high its jet is at `t`, 0..1; it rises and falls. */
export function fountainAt(t: number): number {
  return 0.72 + 0.28 * Math.sin(t * 1.1);
}
/** The pond beyond the kiosk, on the right, and the castle hole on the left. */
export const POND = { x: 3.3, z: -8.25, r: 0.78 } as const;
export const CASTLE = { x: -3.3, z: -8.3 } as const;

/**
 * The points the life reaches, for the test that holds them inside both
 * phone frames: the outside of each golfer (heels and both shoulders),
 * and the ball at both ends of each fairway.
 */
const HEEL_X = GOLFER_X + GOLFER.back * GOLFER_SCALE;
const SHOULDER_DZ = (GOLFER.width / 2) * GOLFER_SCALE;
export const LANE_POINTS: readonly (readonly [number, number])[] = [
  [HEEL_X, GOLFER_Z - SHOULDER_DZ],
  [-HEEL_X, GOLFER_Z - SHOULDER_DZ],
  [HEEL_X, GOLFER_Z + SHOULDER_DZ],
  [-HEEL_X, GOLFER_Z + SHOULDER_DZ],
  [FAIRWAY.x + BALL_R, TEE_Z],
  [-FAIRWAY.x - BALL_R, TEE_Z],
  [FAIRWAY.x + BALL_R, HOLES.right.cupZ],
  [-FAIRWAY.x - BALL_R, HOLES.left.cupZ],
];
