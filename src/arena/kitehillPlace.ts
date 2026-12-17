/*
  Where things are on Kite Hill (Season 5 of the pass, Wind & Wings;
  built 13 Dec 2026), and how the kites fly: plain numbers and plain
  functions, with no three.js and no React in them, so that the pieces
  (kitehillBoard.tsx), the life (kiteLife.tsx) and the tests all read
  the same places from one file.

  The camera looks almost straight down (docs in cameraFit.ts), so:

  - the wind blows UP the screen and a little to the right, which is
    world -z and +x. Everything that shows the wind agrees with that:
    the wind socks, the kites' noses, the dandelion seeds, the way the
    long grass is combed on the floor (HILL_WIND in groundTexture.ts);
  - a child stands in a side strip, outside whatever stands against the
    wall, and the kite flies downwind of the child, over the wall and
    the strip. Never over the tray: a kite's whole span stays outside
    the inner face of the wall;
  - a kite's tail trails back down the screen toward the child, since a
    tail hanging straight down would be seen end on and be a dot.
*/

/** A fixed scatter in 0..1 from a seed and a second number: the same board every round. */
export const jit = (seed: number, k: number): number => {
  const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** The way the wind blows over the ground, a unit vector (x, z). */
export const WIND_X = 0.26;
export const WIND_Z = -0.966;

/** The inner face of a long wall. Nothing that flies comes inside it. */
export const TRAY_EDGE_X = 2.3;

export type KiteShape = 'diamond' | 'delta' | 'box' | 'butterfly' | 'star' | 'hexagon';

export interface Flyer {
  /** -1 the left strip, 1 the right. */
  side: -1 | 1;
  /** Where the child stands. */
  x: number;
  z: number;
  shape: KiteShape;
  /** The kite's two cloth colours and the child's hat and jumper. None is a face colour. */
  a: string;
  b: string;
  hat: string;
  top: string;
  /** How fast this kite goes round its figure of eight, and where in it it starts. */
  rate: number;
  phase: number;
}

/** How far downwind of the child the middle of a kite's flight is, and how high. */
export const KITE_DOWNWIND = 1.15;
export const KITE_HEIGHT = 2.3;
/** How far up and down the wall a kite goes from the middle of its figure of eight. */
export const KITE_SWING = 0.45;
/** Where over the wall and the strip the kites fly: this far out from the middle of the board. */
export const KITE_X = 2.76;
/** The biggest any kite is across, nose to tail or tip to tip. A test holds every kite's whole span outside the tray. */
export const KITE_SPAN = 0.76;

/**
 * Six children and their six kites, no two the same shape. The two
 * nearest the player stand closer in, because an iPhone 15 shows less
 * ground to the side down there (the frame is narrowest at the near
 * end). Each stands where nothing stands against the wall beside it
 * (themeData.ts has the props). A kite flies over z from (z - 1.6) to
 * (z - 0.7), and from overhead it LOOKS about 0.65 further up the board
 * than that, because it is high; the children on one side stand 2.6
 * apart, so no kite is ever drawn over the next child's hat.
 */
export const FLYERS: readonly Flyer[] = [
  { side: -1, x: -3.05, z: 3.0, shape: 'diamond', a: '#f08c78', b: '#fbf0d2', hat: '#f2dc96', top: '#5f8fb8', rate: 0.52, phase: 0.4 },
  { side: -1, x: -3.12, z: 0.4, shape: 'butterfly', a: '#e9879c', b: '#f6d778', hat: '#f3a08c', top: '#f4efe2', rate: 0.44, phase: 2.6 },
  { side: -1, x: -3.12, z: -2.2, shape: 'box', a: '#a4b4ea', b: '#fbf0d2', hat: '#8fc9c2', top: '#e8b25a', rate: 0.38, phase: 4.3 },
  { side: 1, x: 3.05, z: 2.9, shape: 'delta', a: '#44b4ac', b: '#fbf0d2', hat: '#e8b25a', top: '#d98a9a', rate: 0.48, phase: 1.5 },
  { side: 1, x: 3.12, z: 0.3, shape: 'star', a: '#58c2a0', b: '#fbf7e6', hat: '#c9b8e0', top: '#6aa87a', rate: 0.41, phase: 5.2 },
  { side: 1, x: 3.12, z: -2.3, shape: 'hexagon', a: '#3f6fa8', b: '#fbf0d2', hat: '#fbf0d2', top: '#f08c78', rate: 0.5, phase: 3.3 },
];

/** A kite's place and attitude at one moment. Filled in, never made: a tick allocates nothing. */
export interface KitePose {
  x: number;
  y: number;
  z: number;
  /** How far it is leaning into its swoop, seen from above: a turn about the kite's own face. */
  lean: number;
  /** How far its nose is lifted off the flat. */
  pitch: number;
}

/**
 * Where kite `i` is at `t` seconds: a slow figure of eight, lying along
 * the wall, a dip on each loop of it. It leans the way it is going.
 */
export function kiteAt(i: number, t: number, out: KitePose): KitePose {
  const f = FLYERS[i];
  const u = t * f.rate + f.phase;
  const along = Math.sin(u);
  const dip = Math.sin(2 * u + 0.6);
  out.x = f.side * (KITE_X + 0.04 * Math.sin(u * 1.31 + f.phase));
  out.y = KITE_HEIGHT + 0.2 * dip + 0.06 * Math.sin(u * 0.37 + 1);
  out.z = f.z - KITE_DOWNWIND + KITE_SWING * along;
  out.lean = -f.side * 0.12 + 0.5 * Math.cos(u) + 0.12 * Math.sin(u * 2.3);
  out.pitch = 0.36 + 0.1 * dip;
  return out;
}

/** A child's hands: where the string comes down to. */
export const HAND_HEIGHT = 0.62;
export const HAND_REACH = 0.2;

/** The big windmill beside the jail and the oak across from it: the `hillWindmill` and `oakTree` props stand exactly here. */
export const MILL = { x: -3.1, z: -7.9 } as const;
export const OAK = { x: 3.1, z: -7.4 } as const;

/* ── the meadow round the board ───────────────────────────────────── */

/** Somewhere a tuft or a flower may not grow: a disc, or (with `hz`) a box. */
interface Keep {
  x: number;
  z: number;
  r?: number;
  hx?: number;
  hz?: number;
}

/** What already stands on the ground round the board: the tray, the jail, the pads, the pool and crates, the props, the children. */
const KEEP: readonly Keep[] = [
  { x: 0, z: 0, hx: 2.92, hz: 5.22 },
  { x: 0, z: -5.95, hx: 2.6, hz: 0.95 },
  { x: 0, z: 6.4, hx: 3.25, hz: 0.5 },
  { x: -3.3, z: 7.9, r: 1.5 },
  { x: 3.3, z: 7.9, r: 0.75 },
  { x: 0, z: 8.0, r: 0.75 },
  { x: -3.3, z: 5.35, r: 0.3 },
  { x: 3.3, z: 5.35, r: 0.3 },
  { x: MILL.x, z: MILL.z, r: 0.75 },
  { x: OAK.x, z: OAK.z, r: 0.5 },
  { x: -3.05, z: 4.75, r: 0.2 },
  { x: -3.32, z: 2.45, r: 0.5 },
  { x: -3.05, z: -0.9, r: 0.32 },
  { x: -3.06, z: -3.4, r: 0.36 },
  { x: 3.05, z: 4.75, r: 0.2 },
  { x: 3.32, z: 2.35, r: 0.5 },
  { x: 3.06, z: -0.9, r: 0.36 },
  { x: 3.06, z: -3.5, r: 0.36 },
  { x: -0.9, z: -8.9, r: 0.42 },
  { x: 0.9, z: -8.85, r: 0.65 },
  { x: 3.95, z: -9.15, r: 0.4 },
  ...FLYERS.map((f) => ({ x: f.x, z: f.z, r: 0.3 })),
];

function clear(x: number, z: number, margin: number): boolean {
  for (const k of KEEP) {
    if (k.r !== undefined) {
      if (Math.hypot(x - k.x, z - k.z) < k.r + margin) return false;
    } else if (Math.abs(x - k.x) < (k.hx ?? 0) + margin && Math.abs(z - k.z) < (k.hz ?? 0) + margin) {
      return false;
    }
  }
  return true;
}

/**
 * How many tufts of long grass stand round the board. There were 260, which crowded the strips the kites and
 * children have to be read in and cost 260 matrices a tick; 150 still ripples (reviewed 13 Dec 2026).
 */
export const TUFTS = 150;

export interface Spot {
  x: number;
  z: number;
  /** 0..1, this spot's own number: its size, its colour, where in the wave it is. */
  k: number;
}

/**
 * `count` spots on the ground round the board that an iPhone can see,
 * none on anything that stands there. The same spots every time.
 */
export function meadowSpots(count: number, seed: number, margin: number): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; out.length < count && i < count * 12; i++) {
    const x = (jit(seed, i * 3 + 1) - 0.5) * 9.2;
    const z = -10.3 + jit(seed, i * 3 + 2) * 19;
    // The frame is a wedge: wider at the far end than the near (cameraFit.ts).
    const edge = 4.05 - (z - 0) * 0.055;
    if (Math.abs(x) > edge) continue;
    if (!clear(x, z, margin)) continue;
    out.push({ x, z, k: jit(seed, i * 3 + 3) });
  }
  return out;
}
