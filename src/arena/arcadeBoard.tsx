import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import {
  CLAW, CLAW_HOME, CLAW_SPOTS, clawDown, clawGrip, clawOut, clawSpot, GROUND, HEAP_OUT, HOCKEY, jit, lampAt, LAMPS, PLAYED, rollerAt, rollerSize, SCREEN_KINDS, SNACKS, SPRITE, spriteAt, SPRITES,
  TICKETS_AT,
} from './arcadePlace';
import { useSceneryTick } from './sceneryClock';
import { ARENA_THEMES } from './themeData';
import type { ArenaTheme, PropPlacement } from './themeData';

/*
  The Arcade's own pieces (coin shop, built 14 Dec 2026): the rows of
  game cabinets that are its walls, each seen from above as a deck of
  buttons, a lit screen leaned back and a lit marquee with lamps along
  it, with a pinball table lying among them here and there and, in the
  middle of each long wall, a lane that balls are rolled up into rings; the claw
  machine on one far corner, full of soft toys, its claw going out and
  down and back, and the gumball machine on the other; the big buttons
  on the near posts; the joystick and the cup of tokens on the
  retreat's posts; and what stands about in the aisles: an air-hockey
  table, stools, a change machine, a ticket machine, a cabinet somebody
  is playing, pinball tables and the snack counter with its popcorn.
  The kids, the puck, the tickets and the popcorn are the life's
  (arcadeLife.tsx).

  Every machine here is made up. Nothing depicts or resembles a game,
  a character or a maker that exists, and there is no lettering and no
  number anywhere: a screen shows blocks, dots and simple shapes, a
  marquee shows three shapes in a row, a ticket has a diamond on it.

  The camera looks almost straight down, so everything is designed from
  above first. Everything that stands still is fused into one geometry
  per piece with its colors on the vertices, so a piece is one draw
  call; what is lit (screens, marquees, lamps) is a second one in a
  material nothing shades. Placed from a hash of where it stands, never
  the random function, so the arcade is the same every round.

  Colors: a few muted cabinet colors (ink blue, deep teal, mulberry,
  ochre, graphite), dark decks, and trims and lights in pink, aqua,
  amber and lilac, all paler or duller than the six face colors.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const T = wallThickness;
const PI = Math.PI;

/** The cabinets' own colors. */
export const CABINETS = ['#2f406a', '#2a5a60', '#6a3556', '#7a5c2e', '#3b414c'] as const;
/** The trim along a cabinet's edges, and the color of its marquee. */
export const TRIMS = ['#e58fbe', '#6fd0c8', '#e9bb62', '#b6a4e4'] as const;
export const PINK = '#e58fbe';
export const AQUA = '#6fd0c8';
export const AMBER = '#e9bb62';
export const LILAC = '#b6a4e4';
export const INK = '#15171c';
export const DECK = '#23272f';
export const CHROME = '#aab4be';
export const STEEL = '#7d8894';
export const GOLD = '#d9aa3c';
export const TICKET = '#e3bf78';
export const CREAM = '#e9dfc6';
/** Soft toys and gumballs: all pale, none a face color. */
export const SOFT = ['#f0a8c6', '#8fd3cc', '#f1d48c', '#b9a8e2', '#ece6d6', '#f0a680'] as const;

/** What a screen of each kind is drawn in: the dark of the tube, a dim tone for what stands still, and three bright ones. */
export const SCREEN_LOOKS: Record<(typeof SCREEN_KINDS)[number], { bg: string; dim: string; hues: readonly [string, string, string] }> = {
  bars: { bg: '#161a3e', dim: '#2b3370', hues: ['#7fe6dc', '#f4c964', '#f08cc0'] },
  bounce: { bg: '#0f2e36', dim: '#1f4d58', hues: ['#ffe08a', '#f08cc0', '#7fe6dc'] },
  road: { bg: '#1b1730', dim: '#3d385e', hues: ['#f4c964', '#e9e4f5', '#e9e4f5'] },
  drift: { bg: '#101630', dim: '#29325e', hues: ['#e9e4f5', '#7fe6dc', '#f08cc0'] },
  ring: { bg: '#2a1436', dim: '#51306a', hues: ['#7fe6dc', '#f4c964', '#f08cc0'] },
  stair: { bg: '#12281f', dim: '#2c6048', hues: ['#f08cc0', '#f4c964', '#7fe6dc'] },
};

const tmpColor = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two cabinets are quite alike. */
export function tone(hex: string, seed: number, spread = 0.06): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}
/** A color darkened to `k` of itself. */
export function dark(hex: string, k: number): string {
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

function Fused({ geo, rough = 0.7 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}
/** What gives its own light: a screen, a marquee, a lamp. Nothing shades it. */
function Lit({ geo }: { geo: THREE.BufferGeometry }) {
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Which side of the board a piece has been put on, read from the group it is mounted in. */
function useLeft(): [React.RefObject<THREE.Group | null>, boolean | null] {
  const ref = useRef<THREE.Group | null>(null);
  const [left, setLeft] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return [ref, left];
}

/* ── flat pieces ──────────────────────────────────────────────────── */

/**
 * The one face of a thin piece that is ever seen. The camera is
 * overhead and the cabinets carry some hundreds of thin things (a
 * shape on a screen, a stripe of side art, a coin slot), so each is one
 * flat face and not a six-sided box. `lid` lies face up, `w` along x
 * and `d` along z; `card` and `coin` stand upright facing along z.
 */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
const card = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
const coin = (r: number, n: number) => new THREE.CircleGeometry(r, n);
function disc(r: number, c: string, p: V3, n = 12): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
function flatRing(inner: number, outer: number, n: number, from = 0, arc = PI * 2): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, n, 1, from, arc);
  g.rotateX(-PI / 2);
  return g;
}

/** Moves a list of parts as one: turned about the upright by `yaw`, then set down at `at`. */
function moved(parts: Part[], at: V3, yaw = 0, scale = 1): Part {
  const g = fuse(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  if (yaw) g.rotateY(yaw);
  g.translate(at[0], at[1], at[2]);
  return { g };
}

/**
 * A flat panel anywhere, at any lean: where its middle is, which way
 * is across it and which way is up it, and what is drawn on it. This is
 * what a screen and a marquee are.
 */
export interface Panel {
  c: V3;
  u: V3;
  v: V3;
  n: V3;
  w: number;
  h: number;
}
function panel(c: V3, u: V3, toTop: V3, w: number): Panel {
  const h = Math.hypot(toTop[0], toTop[1], toTop[2]);
  const v: V3 = [toTop[0] / h, toTop[1] / h, toTop[2] / h];
  let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  return { c, u, v, n, w, h };
}
/** A point on a panel: `su` across it (-0.5..0.5 of its width), `sv` up it (0..1), `lift` off its face. */
function onPanel(p: Panel, su: number, sv: number, lift = 0): V3 {
  const a = su * p.w;
  const b = (sv - 0.5) * p.h;
  return [p.c[0] + p.u[0] * a + p.v[0] * b + p.n[0] * lift, p.c[1] + p.u[1] * a + p.v[1] * b + p.n[1] * lift, p.c[2] + p.u[2] * a + p.v[2] * b + p.n[2] * lift];
}
/** A triangle through three points, facing whichever way it is looked at. */
function tri3(a: V3, b: V3, c: V3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3));
  g.computeVertexNormals();
  return g;
}
/**
 * The measure things drawn on a panel are sized by: about the lesser of
 * its width and its height, so that a square is a square, and the same
 * size, on a squat screen and a tall one alike.
 */
export const unitOf = (p: Panel) => Math.min(p.w, p.h * 1.5);
/** A rectangle drawn on a panel: its middle, how wide and how tall it is in units, and how far it is turned. */
function onRect(p: Panel, su: number, sv: number, w: number, h: number, c: string, lift = 0.002, turn = 0): Part {
  const hw = (w * unitOf(p)) / 2;
  const hh = (h * unitOf(p)) / 2;
  const m = onPanel(p, su, sv, lift);
  const ca = Math.cos(turn);
  const sa = Math.sin(turn);
  const at = (x: number, y: number): V3 => {
    const a = x * ca - y * sa;
    const b = x * sa + y * ca;
    return [m[0] + p.u[0] * a + p.v[0] * b, m[1] + p.u[1] * a + p.v[1] * b, m[2] + p.u[2] * a + p.v[2] * b];
  };
  const g = new THREE.BufferGeometry();
  const [p0, p1, p2, p3] = [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...p0, ...p1, ...p2, ...p0, ...p2, ...p3]), 3));
  g.computeVertexNormals();
  return { g, c };
}
/** A triangle drawn on a panel, pointing up it unless turned. */
function onTri(p: Panel, su: number, sv: number, size: number, c: string, lift = 0.002, turn = 0): Part {
  const m = onPanel(p, su, sv, lift);
  const r = size * unitOf(p);
  const at = (k: number): V3 => {
    const a = Math.sin(turn + (k * PI * 2) / 3) * r;
    const b = Math.cos(turn + (k * PI * 2) / 3) * r;
    return [m[0] + p.u[0] * a + p.v[0] * b, m[1] + p.u[1] * a + p.v[1] * b, m[2] + p.u[2] * a + p.v[2] * b];
  };
  return { g: tri3(at(0), at(1), at(2)), c };
}
/** The whole of a panel, in one color. */
const onAll = (p: Panel, c: string, lift = 0, grow = 0): Part => onRect(p, 0, 0.5, (p.w + grow) / unitOf(p), (p.h + grow) / unitOf(p), c, lift);
/** A band right across a panel, or right up it: `part` of its width or height long, `thick` units thick. */
const onBar = (p: Panel, su: number, sv: number, part: number, thick: number, c: string, upright = false): Part =>
  upright ? onRect(p, su, sv, thick, (part * p.h) / unitOf(p), c) : onRect(p, su, sv, (part * p.w) / unitOf(p), thick, c);

/* ── what is on a screen and a marquee ────────────────────────────── */

/**
 * What stands still on a screen of each kind (what moves is drawn over
 * it, spriteAt in arcadePlace.ts). `k` is how tall the panel is as a
 * part of its width, so that what is drawn keeps its shape on a squat
 * screen and a tall one alike.
 */
export function screenParts(p: Panel, kind: number, seed: number): Part[] {
  const look = SCREEN_LOOKS[SCREEN_KINDS[kind]];
  const [, b, c] = look.hues;
  const parts: Part[] = [onAll(p, look.bg)];
  // A square of side `s` units, `su` across the screen and `sv` up it.
  const sq = (su: number, sv: number, s: number, hue: string, turn = 0) => parts.push(onRect(p, su, sv, s, s, hue, 0.002, turn));
  switch (SCREEN_KINDS[kind]) {
    case 'bars':
      // Five columns: the three that move have a dim shaft to move in, the two between stand at their own height.
      for (let i = -1; i <= 1; i++) parts.push(onBar(p, i * 0.26, 0.48, 0.76, 0.16, look.dim, true));
      [-0.13, 0.13].forEach((su, i) => {
        const tall = 0.3 + jit(seed, i) * 0.3;
        parts.push(onBar(p, su, 0.1 + tall / 2, tall, 0.09, i ? c : b, true));
      });
      parts.push(onBar(p, 0, 0.06, 0.92, 0.05, b));
      break;
    case 'bounce':
      // A frame, and three squares for the dot to bounce about among.
      for (const s of [-1, 1]) {
        parts.push(onBar(p, s * 0.47, 0.5, 0.94, 0.035, look.dim, true));
        parts.push(onBar(p, 0, 0.5 + s * 0.45, 0.96, 0.035, look.dim));
      }
      sq(-0.22, 0.3, 0.13, b);
      sq(0.2, 0.64, 0.13, c);
      sq(-0.05, 0.76, 0.1, b, PI / 4);
      break;
    case 'road': {
      // The road, narrowing as it goes away; a line where it meets the sky; blocks along its edges.
      const fl = onPanel(p, -0.05, 0.84, 0.002);
      const fr = onPanel(p, 0.05, 0.84, 0.002);
      const nl = onPanel(p, -0.42, 0.04, 0.002);
      const nr = onPanel(p, 0.42, 0.04, 0.002);
      parts.push({ g: tri3(nl, nr, fr), c: look.dim });
      parts.push({ g: tri3(nl, fr, fl), c: look.dim });
      parts.push(onBar(p, 0, 0.88, 0.96, 0.045, '#7fe6dc'));
      sq(-0.36, 0.4, 0.1, c);
      sq(0.36, 0.4, 0.1, c);
      sq(-0.2, 0.68, 0.06, c);
      sq(0.2, 0.68, 0.06, c);
      break;
    }
    case 'drift':
      // A hollow square in the middle for the dots to drift past, and small dim dots that never move.
      // (It was a triangle at the foot until the review of 14 Dec 2026: a pointed thing at the bottom
      // with dots coming down at it reads as a shooting game, and no screen here is a game that exists.)
      for (const s of [-1, 1]) {
        parts.push(onRect(p, (s * 0.13 * unitOf(p)) / p.w, 0.5, 0.035, 0.295, '#f4c964'));
        parts.push(onRect(p, 0, 0.5 + (s * 0.13 * unitOf(p)) / p.h, 0.295, 0.035, '#f4c964'));
      }
      for (let i = 0; i < 6; i++) sq((jit(seed, i + 10) - 0.5) * 0.84, 0.3 + jit(seed, i + 20) * 0.62, 0.04, look.dim);
      break;
    case 'ring':
      // Eight places in a ring, and a diamond in the middle of them.
      for (let i = 0; i < 8; i++) sq(Math.cos((i * PI) / 4) * 0.3, 0.5 + Math.sin((i * PI) / 4) * 0.3, 0.14, look.dim);
      sq(0, 0.5, 0.15, b, PI / 4);
      break;
    case 'stair':
    default:
      // A stair of five steps going up to the right, and the ground it stands on.
      for (let i = 0; i < 5; i++) {
        const tall = 0.11 + i * 0.13;
        parts.push(onRect(p, -0.34 + i * 0.17, 0.03 + tall / 2, (0.16 * p.w) / unitOf(p), (tall * p.h) / unitOf(p), look.dim));
      }
      parts.push(onBar(p, 0, 0.04, 0.94, 0.04, c));
      break;
  }
  return parts;
}

/** A marquee: a band of the cabinet's trim color with three shapes on it in a row, a different three on every cabinet. Shapes, never letters. */
export function marqueeParts(p: Panel, trim: string, seed: number): Part[] {
  const parts: Part[] = [onAll(p, trim)];
  const ink = dark(trim, 0.34);
  // A marquee is a squat band: a unit is one and a half times its height.
  const s = 0.42;
  for (let i = -1; i <= 1; i++) {
    const what = Math.floor(jit(seed + i * 3.7, 5) * 4);
    const su = i * 0.24;
    if (what === 0) parts.push(onRect(p, su, 0.5, s, s, ink, 0.002, PI / 4));
    else if (what === 1) parts.push(onTri(p, su, 0.42, s * 0.62, ink));
    else if (what === 2) parts.push(onRect(p, su, 0.5, s * 1.5, s * 0.5, ink));
    else parts.push(onRect(p, su, 0.5, s * 0.85, s * 0.85, ink));
  }
  for (const side of [-1, 1]) parts.push(onRect(p, side * 0.44, 0.5, 0.1, s, ink));
  return parts;
}

/* ── the rows of cabinets ─────────────────────────────────────────── */

/**
 * The four walls, along the middle of the wall top. The long walls own
 * the corners; the short ones fill between the long walls' inner faces.
 * `n` points out of the tray, `t` along the wall.
 */
interface Run {
  id: number;
  ax: number;
  az: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  len: number;
  long: boolean;
}

const RUNS: Run[] = [
  { id: 0, ax: -CX, az: -OUT_Z, tx: 0, tz: 1, nx: -1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 1, ax: CX, az: -OUT_Z, tx: 0, tz: 1, nx: 1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 2, ax: -halfW, az: -CZ, tx: 1, tz: 0, nx: 0, nz: -1, len: innerWidth, long: false },
  { id: 3, ax: -halfW, az: CZ, tx: 1, tz: 0, nx: 0, nz: 1, len: innerWidth, long: false },
];

const on = (run: Run, s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];
const yawOf = (run: Run) => Math.atan2(-run.tz, run.tx);

/** How many machines a long wall and a short wall have. */
export const BAYS_LONG = 10;
export const BAYS_SHORT = 5;
/** How wide a cabinet is, of the bay it stands in: there is a dark gap between one and the next. */
export const CABINET_GAP = 0.08;

/** The shape of a cabinet seen from the side, measured out from the middle of the wall top (`o`, negative toward the board) and up from it. */
export const SHAPE = {
  /** The deck of buttons: its inner edge is the wall's inner face. */
  deckOut: -0.12,
  deckTop: 0.125,
  /** The screen, leaned back from the back of the deck. */
  screenFoot: 0.14,
  screenOut: 0.118,
  screenTop: 0.315,
  /** The marquee, leaned back above it. */
  marqueeFoot: 0.325,
  marqueeOut: 0.208,
  marqueeTop: 0.378,
} as const;

/** Where the rolling lane is on a long wall (it takes two places, side by side), how long it is and how many rings it ends in. */
export const ROLLER = { first: 4, length: ((OUT_Z * 2 - T * 2) / BAYS_LONG) * 2 - CABINET_GAP, rings: 3 } as const;

/** What stands in each bay of a wall: a cabinet with a game of some kind on it, a pinball table, or half of the rolling lane. */
export interface Bay {
  run: number;
  k: number;
  mid: number;
  len: number;
  what: 'cabinet' | 'pinball' | 'roller';
  /** Which of SCREEN_KINDS its game is. */
  kind: number;
  /** Which of CABINETS and TRIMS it is painted in. */
  cab: number;
  trim: number;
  seed: number;
}

/**
 * Every machine round the board. The two long walls are set out alike,
 * counted from the far end, so the board is the same on both sides:
 * six cabinets, two pinball tables and, in the middle, the rolling
 * lane. The far wall is five cabinets facing the player and the near
 * wall has a pinball table in the middle of it. No two cabinets side
 * by side show the same game.
 */
export function baysOf(run: Run): Bay[] {
  const from = run.long ? T : 0;
  const to = run.len - from;
  const n = run.long ? BAYS_LONG : BAYS_SHORT;
  const len = (to - from) / n;
  let cabinets = 0;
  return Array.from({ length: n }, (_v, k) => {
    const row = run.long ? 0 : run.id;
    const what: Bay['what'] = run.long
      ? k === 2 || k === 7 ? 'pinball' : k === ROLLER.first || k === ROLLER.first + 1 ? 'roller' : 'cabinet'
      : run.id === 3 && k === 2 ? 'pinball' : 'cabinet';
    // The games go round in turn, counted cabinet by cabinet, so that no two side by side are the same.
    const kind = (cabinets * 5 + row * 2 + (run.long ? 0 : 1)) % SCREEN_KINDS.length;
    if (what === 'cabinet') cabinets++;
    return {
      run: run.id,
      k,
      mid: from + (k + 0.5) * len,
      len,
      what,
      kind,
      cab: (k * 3 + row) % CABINETS.length,
      trim: (k + row * 2 + Math.floor(k / 4)) % TRIMS.length,
      seed: row * 100 + k * 7.3,
    };
  });
}
export const ALL_BAYS: Bay[] = RUNS.flatMap((run) => baysOf(run));

/** The screen of the cabinet in a bay, and its marquee, as panels in the world. */
export function screenOf(bay: Bay): Panel {
  const run = RUNS[bay.run];
  const w = bay.len - CABINET_GAP - 0.1;
  const mid = (SHAPE.deckOut + SHAPE.screenOut) / 2;
  const c = on(run, bay.mid, mid, WH + (SHAPE.screenFoot + SHAPE.screenTop) / 2);
  const rise = SHAPE.screenTop - SHAPE.screenFoot;
  const out = SHAPE.screenOut - SHAPE.deckOut;
  return panel(c, [run.tx, 0, run.tz], [run.nx * out, rise, run.nz * out], w);
}
export function marqueeOf(bay: Bay): Panel {
  const run = RUNS[bay.run];
  const w = bay.len - CABINET_GAP - 0.06;
  const mid = (SHAPE.screenOut + 0.006 + SHAPE.marqueeOut) / 2;
  const c = on(run, bay.mid, mid, WH + (SHAPE.marqueeFoot + SHAPE.marqueeTop) / 2);
  const rise = SHAPE.marqueeTop - SHAPE.marqueeFoot;
  const out = SHAPE.marqueeOut - (SHAPE.screenOut + 0.006);
  return panel(c, [run.tx, 0, run.tz], [run.nx * out, rise, run.nz * out], w);
}
/** Where the lamps along a cabinet's marquee are. */
export function lampsOf(bay: Bay): V3[] {
  const run = RUNS[bay.run];
  const w = bay.len - CABINET_GAP - 0.16;
  return Array.from({ length: LAMPS }, (_v, i) => on(run, bay.mid + ((i + 0.5) / LAMPS - 0.5) * w, (SHAPE.marqueeOut + T / 2) / 2, WH + SHAPE.marqueeTop + 0.004));
}

/**
 * The playfield of a pinball table, lying along x on the origin with
 * its back box at the -x end: `len` long and `wid` wide. `solid` is
 * what the lamps light and `lit` is what lights itself (the caps of
 * the bumpers, the inserts, the back glass).
 */
export function pinballParts(len: number, wid: number, cab: string, trim: string, seed: number): { solid: Part[]; lit: Part[] } {
  const solid: Part[] = [];
  const lit: Part[] = [];
  const BOX = 0.16;
  const fieldLen = len - BOX - 0.03;
  const fx = -len / 2 + BOX + fieldLen / 2;
  const top = 0.1;
  solid.push({ g: box(len, top, wid), p: [0, top / 2, 0], c: cab });
  // The playfield, and the lanes painted on it.
  solid.push({ g: lid(fieldLen - 0.03, wid - 0.07), p: [fx, top + 0.002, 0], c: '#1f4a52' });
  solid.push({ g: flatRing(0.1, 0.125, 10, 0, PI), p: [fx - fieldLen * 0.16, top + 0.004, 0], r: [0, PI / 2, 0], c: dark(trim, 0.8) });
  solid.push({ g: lid(fieldLen * 0.5, 0.012), p: [fx + fieldLen * 0.1, top + 0.004, -wid * 0.18], r: [0, 0.2, 0], c: dark(trim, 0.7) });
  // The rails along its two sides and across its foot.
  for (const s of [-1, 1]) solid.push({ g: box(fieldLen, 0.03, 0.026), p: [fx, top + 0.015, s * (wid / 2 - 0.022)], c: STEEL });
  solid.push({ g: box(0.026, 0.03, wid - 0.02), p: [len / 2 - 0.016, top + 0.015, 0], c: STEEL });
  // Three bumpers, their caps lit.
  const caps = [trim, AMBER, AQUA];
  [[-0.2, 0.0], [-0.06, 0.09], [-0.06, -0.09]].forEach(([dx, dz], i) => {
    const x = fx + dx * (fieldLen / 0.6);
    const z = dz * (wid / 0.42);
    solid.push({ g: cyl(0.04, 0.045, 0.03, 8), p: [x, top + 0.015, z], c: INK });
    lit.push(disc(0.031, caps[i], [x, top + 0.0315, z], 8));
    solid.push(disc(0.012, INK, [x, top + 0.033, z], 6));
  });
  // The slingshots: two lit triangles above the flippers.
  for (const s of [-1, 1]) {
    const x = fx + fieldLen * 0.22;
    lit.push({ g: tri3([x - 0.05, top + 0.006, s * wid * 0.3], [x + 0.06, top + 0.006, s * wid * 0.3], [x + 0.06, top + 0.006, s * wid * 0.16]), c: s < 0 ? AMBER : PINK });
    // The flippers.
    solid.push({ g: box(0.085, 0.014, 0.024), p: [x + 0.12, top + 0.012, s * wid * 0.13], r: [0, s * 0.5, 0], c: CREAM });
    solid.push(disc(0.014, PINK, [x + 0.085, top + 0.02, s * wid * 0.185], 6));
  }
  // Inserts down the middle, lit, and the ball.
  for (let i = 0; i < 3; i++) lit.push(disc(0.014, i === 1 ? AMBER : AQUA, [fx + (i - 0.2) * 0.06, top + 0.006, (jit(seed, i) - 0.5) * 0.03], 6));
  solid.push({ g: ball(0.017, 7, 5), p: [fx + fieldLen * 0.02 + jit(seed, 7) * 0.05, top + 0.02, wid * 0.22], c: '#d4dbe2' });
  // The plunger, out of the foot of the table at one side.
  solid.push({ g: cyl(0.008, 0.008, 0.05, 5), p: [len / 2 + 0.02, top + 0.012, wid / 2 - 0.05], r: [0, 0, PI / 2], c: CHROME });
  solid.push({ g: ball(0.016, 6, 4), p: [len / 2 + 0.05, top + 0.012, wid / 2 - 0.05], c: INK });
  // The back box, and its glass leaned back so the camera overhead reads it.
  const bx = -len / 2 + BOX / 2;
  solid.push({ g: box(BOX, 0.3, wid - 0.02), p: [bx, 0.15, 0], c: tone(cab, seed, 0.05) });
  solid.push({ g: box(BOX + 0.02, 0.014, wid), p: [bx - 0.004, 0.3, 0], c: dark(cab, 0.7) });
  const glass = panel([bx + BOX / 2 + 0.03, 0.215, 0], [0, 0, 1], [-0.085, 0.16, 0], wid - 0.08);
  solid.push(onAll(glass, INK, -0.002, 0.03));
  lit.push(onAll(glass, dark(trim, 0.5)));
  lit.push(onRect(glass, -0.26, 0.5, 0.34, 0.34, AMBER, 0.002, PI / 4));
  lit.push(onTri(glass, 0.02, 0.42, 0.26, AQUA));
  lit.push(onRect(glass, 0.28, 0.5, 0.3, 0.3, PINK));
  return { solid, lit };
}

/**
 * The rolling lane, lying along x on the origin with its rings at the
 * -x end: a long lane of pale wood between two dark rails that a ball
 * is rolled up, a hump at the top of it, and beyond the hump a board
 * leaned back toward the player with three rings on it, one inside
 * the next, a lit dish in each for the ball to drop into; a row of
 * lamps along the top of the board, and at the player's end a trough
 * of balls waiting. A made-up game: rings, and nothing written on
 * them.
 */
export function rollerParts(len: number, wid: number, cab: string, trim: string): { solid: Part[]; lit: Part[] } {
  const solid: Part[] = [];
  const lit: Part[] = [];
  const top = 0.1;
  const WOOD = '#b08a58';
  solid.push({ g: box(len, top, wid), p: [0, top / 2, 0], c: cab });
  // The lane: boards running the length of it, a joint between each and the next.
  const laneLen = len * 0.56;
  const laneX = len / 2 - 0.05 - laneLen / 2;
  const laneWid = wid * 0.5;
  solid.push({ g: lid(laneLen, laneWid), p: [laneX, top + 0.003, 0], c: WOOD });
  for (let i = -1; i <= 1; i++) solid.push({ g: lid(laneLen, 0.006), p: [laneX, top + 0.004, i * (laneWid / 4)], c: '#8f6c40' });
  for (const s of [-1, 1]) {
    solid.push({ g: box(laneLen + 0.04, 0.035, 0.03), p: [laneX, top + 0.017, s * (laneWid / 2 + 0.015)], c: DECK });
    solid.push({ g: lid(laneLen, 0.008), p: [laneX, top + 0.036, s * (laneWid / 2 + 0.015)], c: trim });
  }
  // The hump at the top of the lane that sends the ball up.
  solid.push({ g: cyl(0.03, 0.03, laneWid, 7), p: [laneX - laneLen / 2, top - 0.006, 0], r: [PI / 2, 0, 0], c: '#c49c68' });
  // The board the rings are on, leaned back so that it faces the player and the camera overhead.
  const boardLen = len - laneLen - 0.16;
  const bx = -len / 2 + 0.07 + boardLen / 2;
  const board = panel([bx, top + 0.09, 0], [0, 0, 1], [-boardLen, 0.15, 0], wid - 0.07);
  solid.push(onAll(board, dark(cab, 0.5), 0, 0.02));
  // Three rings, one inside the next, and the dish in each.
  const R = unitOf(board);
  const rings: [number, number, string][] = [[0.42, 0.42, AQUA], [0.5, 0.27, AMBER], [0.585, 0.13, PINK]];
  rings.forEach(([sv, size, hue], i) => {
    const at = onPanel(board, 0, sv, 0.012 + i * 0.012);
    const tilt = Math.atan2(0.15, boardLen);
    solid.push({ g: hoop((size * R) / 2, 0.011, 16, 4), p: at, r: [0, 0, -tilt], c: CREAM });
    const dish = new THREE.CircleGeometry((size * R) / 2 - 0.008, 14);
    dish.rotateX(-PI / 2);
    lit.push({ g: dish, p: [at[0], at[1] - 0.004, at[2]], r: [0, 0, -tilt], c: dark(hue, i === 2 ? 1 : 0.5 + i * 0.16) });
  });
  // A pocket in each top corner of the board.
  for (const s of [-1, 1]) {
    const at = onPanel(board, s * 0.36, 0.84, 0.006);
    solid.push({ g: hoop(0.032, 0.008, 10, 4), p: at, c: CREAM });
    lit.push(disc(0.026, LILAC, [at[0], at[1] - 0.002, at[2]], 8));
  }
  // The sides of the board, the back of it, and the lamps along the top of the back.
  const backX = -len / 2 + 0.035;
  for (const s of [-1, 1]) solid.push({ g: box(boardLen + 0.05, 0.2, 0.03), p: [bx - 0.01, top + 0.1, s * (wid / 2 - 0.015)], c: tone(cab, s, 0.05) });
  solid.push({ g: box(0.07, 0.27, wid), p: [backX, top + 0.135, 0], c: dark(cab, 0.82) });
  for (let i = 0; i < 4; i++) lit.push(disc(0.017, i % 2 ? '#ffe9b0' : trim, [backX, top + 0.272, ((i + 0.5) / 4 - 0.5) * (wid - 0.08)], 6));
  // The trough of balls at the player's end, along one side.
  const tx = len / 2 - 0.14;
  solid.push({ g: box(0.24, 0.03, 0.07), p: [tx, top + 0.015, -(wid / 2 - 0.045)], c: DECK });
  for (let i = 0; i < 3; i++) solid.push({ g: ball(0.026, 7, 5), p: [tx - 0.07 + i * 0.062, top + 0.052, -(wid / 2 - 0.045)], c: i === 1 ? '#a87c4a' : '#bd9460' });
  return { solid, lit };
}

/** What a cabinet's player has under their hands, on the origin of its deck: a stick and three buttons, or a wheel, or one big button. */
function deckParts(kind: number, w: number, trim: string, seed: number): Part[] {
  const parts: Part[] = [];
  const hue = (i: number) => [PINK, AQUA, AMBER, CREAM][(Math.floor(jit(seed, 9) * 4) + i) % 4];
  if (SCREEN_KINDS[kind] === 'road') {
    // A wheel, seen from above: a rim, three spokes, a hub.
    parts.push({ g: hoop(0.046, 0.011, 12, 4), p: [0, 0.02, 0], c: INK });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2 + 0.5;
      parts.push({ g: lid(0.046, 0.013), p: [Math.cos(a) * 0.023, 0.021, Math.sin(a) * 0.023], r: [0, -a, 0], c: CHROME });
    }
    parts.push(disc(0.016, trim, [0, 0.024, 0], 7));
    parts.push({ g: cyl(0.024, 0.028, 0.014, 7), p: [w * 0.3, 0.007, 0], c: hue(0) });
    parts.push({ g: cyl(0.024, 0.028, 0.014, 7), p: [-w * 0.3, 0.007, 0], c: hue(1) });
    return parts;
  }
  if (SCREEN_KINDS[kind] === 'ring') {
    // One big button in a ring, and a small one each side.
    parts.push(disc(0.05, INK, [0, 0.002, 0], 10));
    parts.push({ g: cyl(0.036, 0.042, 0.02, 9), p: [0, 0.01, 0], c: trim });
    for (const s of [-1, 1]) parts.push({ g: cyl(0.022, 0.026, 0.014, 7), p: [s * w * 0.28, 0.007, 0], c: hue(s + 1) });
    return parts;
  }
  // A stick with a ball on it, on a round plate, and three buttons in a bow.
  const sx = -w * 0.25;
  parts.push(disc(0.04, INK, [sx, 0.002, 0], 9));
  parts.push({ g: cyl(0.008, 0.008, 0.05, 5), p: [sx + 0.006, 0.026, -0.004], r: [0.1, 0, -0.12], c: CHROME });
  parts.push({ g: ball(0.027, 7, 5), p: [sx + 0.012, 0.062, -0.008], c: hue(3) });
  for (let i = 0; i < 3; i++) {
    parts.push({ g: cyl(0.023, 0.027, 0.014, 7), p: [w * 0.06 + i * 0.085, 0.007, (i === 1 ? -0.014 : 0.012)], c: hue(i) });
  }
  return parts;
}

/**
 * The rows of cabinets: what is solid, and what is lit. Seen from
 * above, which is how they are seen, a cabinet is three bands from the
 * board outward: a dark deck with a stick and buttons on it, a screen
 * leaned back with its game on it, and a marquee leaned back above
 * that with lamps along its top; a cheek of the cabinet's own color
 * each side with a line of trim along it. On the faces a player can
 * see (the far wall's and the two long walls' inner faces) is the
 * cabinet's front: a kick plate, a coin door with one lit slot, and
 * shapes painted on it.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top.
 */
export function cabinetParts(): { solid: Part[]; lit: Part[] } {
  const solid: Part[] = [];
  const lit: Part[] = [];
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const mid = (from + to) / 2;
    const L = to - from;
    // The floor the machines stand on: the dark between one and the next.
    solid.push({ g: lid(L, T - 0.004), p: on(run, mid, 0, WH + 0.004), r: [0, yaw, 0], c: INK });
    for (const bay of baysOf(run)) {
      const W = bay.len - CABINET_GAP;
      const cab = tone(CABINETS[bay.cab], bay.seed, 0.05);
      const trim = TRIMS[bay.trim];
      const P = (u: number, o: number, y: number): V3 => on(run, bay.mid + u, o, WH + y);
      if (bay.what === 'roller') {
        // The rolling lane takes this place and the next: its rings at the far end, facing the player.
        if (bay.k === ROLLER.first) {
          const lane = rollerParts(ROLLER.length, T - 0.05, cab, trim);
          const at = on(run, bay.mid + bay.len / 2, 0, WH + 0.004);
          solid.push(moved(lane.solid, at, yaw));
          lit.push(moved(lane.lit, at, yaw));
        }
        continue;
      }
      if (bay.what === 'pinball') {
        // A pinball table lying along the wall, its back box at the far end (the left end, on the near wall) so that its glass faces the player.
        const table = pinballParts(W, T - 0.05, cab, trim, bay.seed);
        solid.push(moved(table.solid, P(0, 0, 0.004), yaw));
        lit.push(moved(table.lit, P(0, 0, 0.004), yaw));
        continue;
      }
      // The body under the deck, and the cheeks each side of the screen with their trim.
      solid.push({ g: box(W, SHAPE.deckTop - 0.01, T - 0.006), p: P(0, 0, (SHAPE.deckTop - 0.01) / 2), r: [0, yaw, 0], c: cab });
      for (const s of [-1, 1]) {
        const depth = T / 2 - SHAPE.deckOut;
        solid.push({ g: box(0.03, SHAPE.marqueeTop - 0.02, depth), p: P(s * (W / 2 - 0.015), SHAPE.deckOut + depth / 2, (SHAPE.marqueeTop - 0.02) / 2), r: [0, yaw, 0], c: tone(cab, bay.seed + s, 0.04) });
        solid.push({ g: lid(0.012, depth), p: P(s * (W / 2 - 0.006), SHAPE.deckOut + depth / 2, SHAPE.marqueeTop - 0.017), r: [0, yaw, 0], c: trim });
      }
      // The back of the hood, behind the marquee.
      const hood = T / 2 - SHAPE.marqueeOut;
      solid.push({ g: box(W, SHAPE.marqueeTop, hood), p: P(0, SHAPE.marqueeOut + hood / 2, SHAPE.marqueeTop / 2), r: [0, yaw, 0], c: dark(cab, 0.82) });
      // The deck: a dark panel with a line of trim along its inner edge, and what is played with.
      solid.push({ g: lid(W - 0.06, SHAPE.deckOut + T / 2 - 0.008), p: P(0, (SHAPE.deckOut - T / 2) / 2, SHAPE.deckTop), r: [0, yaw, 0], c: DECK });
      solid.push({ g: lid(W - 0.06, 0.012), p: P(0, -T / 2 + 0.012, SHAPE.deckTop + 0.001), r: [0, yaw, 0], c: trim });
      solid.push(moved(deckParts(bay.kind, W, trim, bay.seed), P(0, (SHAPE.deckOut - T / 2) / 2 + 0.004, SHAPE.deckTop + 0.001), yaw));
      // The screen in its dark bezel, and the marquee.
      const screen = screenOf(bay);
      solid.push(onAll(screen, INK, -0.003, 0.045));
      lit.push(...screenParts(screen, bay.kind, bay.seed));
      const marquee = marqueeOf(bay);
      solid.push(onAll(marquee, dark(cab, 0.6), -0.003, 0.02));
      lit.push(...marqueeParts(marquee, trim, bay.seed));
    }

    for (const face of [-1, 1]) {
      const inner = face < 0;
      // Which faces a player ever sees: the inner faces of the far wall and of the two long walls.
      const seen = inner && run.id !== 3;
      const proud = (d: number) => face * (T / 2 + d);
      if (!seen) {
        // The backs of the machines: plain, with a dark foot.
        solid.push({ g: card(L, WH - 0.02), p: on(run, mid, proud(0.003), WH / 2), r: [0, yaw, 0], c: '#2c313b' });
        solid.push({ g: card(L, 0.14), p: on(run, mid, proud(0.005), 0.07), r: [0, yaw, 0], c: INK });
        continue;
      }
      // A coin stands facing along z; on a long wall it is turned to face across the board.
      const flatOn: V3 = run.long ? [0, PI / 2, 0] : [0, 0, 0];
      solid.push({ g: card(L, WH - 0.02), p: on(run, mid, proud(0.003), WH / 2), r: [0, yaw, 0], c: INK });
      for (const bay of baysOf(run)) {
        const W = bay.len - CABINET_GAP;
        const cab = tone(CABINETS[bay.cab], bay.seed, 0.05);
        const trim = TRIMS[bay.trim];
        const F = (u: number, y: number, d: number): V3 => on(run, bay.mid + u, proud(d), y);
        if (bay.what !== 'cabinet') {
          // The side of a pinball table or of the rolling lane: its body up under the wall's top, two steel legs, the dark under it.
          solid.push({ g: card(W, 0.42), p: F(0, WH - 0.22, 0.005), r: [0, yaw, 0], c: cab });
          solid.push({ g: card(W * 0.7, 0.05), p: F(0, WH - 0.2, 0.007), r: [0, yaw, 0.12], c: trim });
          solid.push({ g: card(W * 0.5, 0.03), p: F(0, WH - 0.3, 0.007), r: [0, yaw, 0.12], c: dark(trim, 0.7) });
          for (const s of [-1, 1]) solid.push({ g: card(0.04, WH - 0.44), p: F(s * (W / 2 - 0.06), (WH - 0.44) / 2, 0.006), r: [0, yaw, 0], c: STEEL });
          continue;
        }
        // The front of the cabinet: its own color, a kick plate along the foot, a line of trim under the deck.
        solid.push({ g: card(W, WH - 0.03), p: F(0, WH / 2, 0.005), r: [0, yaw, 0], c: cab });
        solid.push({ g: card(W, 0.13), p: F(0, 0.065, 0.007), r: [0, yaw, 0], c: INK });
        solid.push({ g: card(W, 0.03), p: F(0, WH - 0.05, 0.007), r: [0, yaw, 0], c: trim });
        // The coin door: one lit slot at one side of it, tall and thin, and the dark flap the change comes
        // back through low at the other. (Three lit slots in a row over a dark bar made a little face of
        // every door, the review of 14 Dec 2026; one slot, off to a side, is a slot.)
        solid.push({ g: card(W * 0.42, 0.34), p: F(0, 0.4, 0.007), r: [0, yaw, 0], c: dark(cab, 0.62) });
        lit.push({ g: card(0.034, 0.13), p: F(-W * 0.11, 0.45, 0.009), r: [0, yaw, 0], c: AMBER });
        solid.push({ g: card(W * 0.15, 0.085), p: F(W * 0.09, 0.31, 0.009), r: [0, yaw, 0], c: dark(cab, 0.42) });
        // The art: shapes, a different set on each.
        const art = Math.floor(jit(bay.seed, 11) * 3);
        if (art === 0) {
          for (let i = 0; i < 2; i++) solid.push({ g: card(W * 1.1, 0.07), p: F(0, 0.86 + i * 0.17, 0.007), r: [0, yaw, 0.38], c: i ? trim : dark(trim, 0.72) });
        } else if (art === 1) {
          for (let i = 0; i < 3; i++) solid.push({ g: coin(0.09 - i * 0.012, 10), p: F((i - 1) * W * 0.28, 0.88 + i * 0.11, 0.007), r: flatOn, c: i === 1 ? dark(trim, 0.72) : trim });
        } else {
          solid.push({ g: coin(0.17, 3), p: F(-W * 0.12, 0.9, 0.007), r: flatOn, c: trim });
          solid.push({ g: card(W * 0.34, 0.05), p: F(W * 0.22, 1.08, 0.007), r: [0, yaw, -0.5], c: dark(trim, 0.72) });
          solid.push({ g: card(W * 0.34, 0.05), p: F(W * 0.22, 0.82, 0.007), r: [0, yaw, 0.5], c: dark(trim, 0.72) });
        }
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On the flat top of each, right under the
  // camera, one big arcade button seen from above: a dark ring, a chrome collar, a round cap with the light on it.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    const at = (dx: number, y: number, dz: number): V3 => [side * CX + dx, top + y, CZ + dz];
    const cap = side < 0 ? PINK : AMBER;
    solid.push({ g: cyl(0.3, 0.32, 0.03, 20), p: at(0, 0.015, 0), c: INK });
    solid.push({ g: hoop(0.235, 0.022, 20, 5), p: at(0, 0.036, 0), c: CHROME });
    solid.push({ g: cyl(0.19, 0.215, 0.05, 18), p: at(0, 0.055, 0), c: dark(cap, 0.86) });
    solid.push({ g: new THREE.SphereGeometry(0.19, 16, 5, 0, PI * 2, 0, PI / 2), p: at(0, 0.08, 0), s: [1, 0.22, 1], c: cap });
    solid.push(disc(0.045, '#f6e6ee', at(0.06, 0.119, -0.07), 8));
  }
  return { solid, lit };
}

/**
 * The line let into the carpet round the whole arcade for people to
 * follow: two thin bands side by side, pink outside and aqua inside,
 * down the middle of each aisle, across the front between the wall and
 * the pads, and across the back beyond the prize counter. Drawn flat
 * on the carpet in plain color; it is not a light.
 */
export const STRIPE = { x: 3.3, near: 5.6, far: -7.42, corner: 0.5, y: 0.008 } as const;
export function stripeGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [];
  // The middle line of the loop: a rounded rectangle.
  const pts: [number, number][] = [];
  const corners: [number, number, number][] = [
    [STRIPE.x - STRIPE.corner, STRIPE.near - STRIPE.corner, 0],
    [STRIPE.x - STRIPE.corner, STRIPE.far + STRIPE.corner, -PI / 2],
    [-STRIPE.x + STRIPE.corner, STRIPE.far + STRIPE.corner, -PI],
    [-STRIPE.x + STRIPE.corner, STRIPE.near - STRIPE.corner, -PI * 1.5],
  ];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= 8; i++) {
      // From pointing toward the player, round to pointing outward, and so on round the loop.
      const a = a0 + PI / 2 - (i / 8) * (PI / 2);
      pts.push([cx + Math.cos(a) * STRIPE.corner, cz + Math.sin(a) * STRIPE.corner]);
    }
  }
  const n = pts.length;
  const band = (offset: number, half: number, c: string, y: number) => {
    const edge = (i: number, side: number): V3 => {
      const a = pts[(i - 1 + n) % n];
      const b = pts[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = (b[1] - a[1]) / len;
      const nz = -(b[0] - a[0]) / len;
      const p = pts[i % n];
      return [p[0] + nx * (offset + side * half), GROUND + y, p[1] + nz * (offset + side * half)];
    };
    for (let i = 0; i < n; i++) {
      parts.push({ g: tri3(edge(i, -1), edge(i, 1), edge(i + 1, 1)), c });
      parts.push({ g: tri3(edge(i, -1), edge(i + 1, 1), edge(i + 1, -1)), c });
    }
  };
  band(0, 0.062, '#161a20', STRIPE.y - 0.002);
  band(0.026, 0.017, '#d970a8', STRIPE.y);
  band(-0.026, 0.017, '#4fb8b2', STRIPE.y);
  return fuse(parts);
}

const M = new THREE.Matrix4();
const VX = new THREE.Vector3();
const VY = new THREE.Vector3();
const VZ = new THREE.Vector3();
const C = new THREE.Color();
const LAMP_DIM = new THREE.Color('#6b5a3a');
const LAMP_BRIGHT = new THREE.Color('#ffe9b0');

/**
 * What moves on a set of screens: SPRITES little squares to a screen,
 * one instanced mesh, stepped along by spriteAt (arcadePlace.ts) a step
 * at a time. `panels` says where each screen is, `kinds` what game is
 * on it and `seeds` which cabinet it is.
 */
export function ScreenSprites({ panels, kinds, seeds }: { panels: Panel[]; kinds: number[]; seeds: number[] }) {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const count = panels.length * SPRITES;
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let s = 0; s < panels.length; s++) {
        const p = panels[s];
        for (let i = 0; i < SPRITES; i++) {
          spriteAt(kinds[s], i, t, seeds[s]);
          const size = SPRITE.s * Math.min(p.w, p.h * 1.5);
          const a = SPRITE.u * p.w;
          const b = (SPRITE.v - 0.5) * p.h;
          VX.set(p.u[0] * size, p.u[1] * size, p.u[2] * size);
          VY.set(p.v[0] * size, p.v[1] * size, p.v[2] * size);
          VZ.set(p.n[0], p.n[1], p.n[2]);
          M.makeBasis(VX, VY, VZ);
          M.setPosition(p.c[0] + p.u[0] * a + p.v[0] * b + p.n[0] * 0.004, p.c[1] + p.u[1] * a + p.v[1] * b + p.n[1] * 0.004, p.c[2] + p.u[2] * a + p.v[2] * b + p.n[2] * 0.004);
          mesh.setMatrixAt(s * SPRITES + i, M);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [panels, kinds, seeds],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      for (let s = 0; s < panels.length; s++) {
        for (let i = 0; i < SPRITES; i++) {
          spriteAt(kinds[s], i, 0, seeds[s]);
          mesh.setColorAt(s * SPRITES + i, C.set(SCREEN_LOOKS[SCREEN_KINDS[kinds[s]]].hues[SPRITE.hue]));
        }
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick, panels, kinds, seeds]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/** The lamps along every marquee: one instanced mesh of small discs, a soft wave of light running along the rows. */
function MarqueeLamps({ spots }: { spots: V3[] }) {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => {
    const g = new THREE.CircleGeometry(0.017, 6);
    g.rotateX(-PI / 2);
    return g;
  });
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < spots.length; i++) mesh.setColorAt(i, C.copy(LAMP_DIM).lerp(LAMP_BRIGHT, lampAt(t, i)));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    [spots],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      spots.forEach((p, i) => mesh.setMatrixAt(i, M.makeTranslation(p[0], p[1], p[2])));
      mesh.instanceMatrix.needsUpdate = true;
    }
    tick(0);
  }, [tick, spots]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} geometry={geo} frustumCulled={false}>
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

const RV = new THREE.Vector3();
const RS = new THREE.Vector3();
const RQ = new THREE.Quaternion();

/**
 * The balls on the two rolling lanes: one to a lane, rolled up it at a
 * steady pace, over the hump and into the rings, and the next a while
 * after. One instanced mesh; a ball swells into the hand and is gone
 * as it drops into a ring, so nothing appears or goes in a frame.
 */
function RollerBalls() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const lanes = useMemo(() => {
    const bays = [0, 1].map((id) => baysOf(RUNS[id])[ROLLER.first]);
    return bays.map((bay) => {
      const run = RUNS[bay.run];
      const mid = bay.mid + bay.len / 2;
      const len = ROLLER.length;
      return { from: on(run, mid + len / 2 - 0.1, 0, WH + 0.135), to: on(run, mid - len * 0.2, 0, WH + 0.2) };
    });
  }, []);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < 2; i++) {
        const lane = lanes[i];
        const k = rollerAt(t, i);
        // Level along the lane, then up over the hump onto the board for the last part of the way.
        const lift = Math.max(0, (k - 0.72) / 0.28);
        RV.set(lane.from[0] + (lane.to[0] - lane.from[0]) * k, lane.from[1] + (lane.to[1] - lane.from[1]) * lift, lane.from[2] + (lane.to[2] - lane.from[2]) * k);
        RS.setScalar(Math.max(rollerSize(t, i), 0.0001));
        mesh.setMatrixAt(i, M.compose(RV, RQ, RS));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [lanes],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 2]} frustumCulled={false}>
      <sphereGeometry args={[0.03, 10, 7]} />
      <meshStandardMaterial color="#c79a62" roughness={0.5} />
    </instancedMesh>
  );
}

/**
 * The rows of cabinets: their solid parts in one draw call, what is lit in a second, what moves on the screens in a third, the lamps in a fourth and the
 * line on the carpet in a fifth. Everything that stands still in the aisles rides along: its solid parts are one more draw call, and its lights are in the
 * cabinets' own lit geometry.
 */
export function CabinetRows() {
  const solid = useBuilt(() => {
    const parts = cabinetParts();
    for (const part of parts.lit) part.g.dispose();
    return fuse(parts.solid);
  });
  const lit = useBuilt(() => {
    const parts = cabinetParts();
    const aisles = aisleParts();
    for (const part of [...parts.solid, ...aisles.solid]) part.g.dispose();
    return fuse([...parts.lit, ...aisles.lit]);
  });
  const stock = useBuilt(() => {
    const aisles = aisleParts();
    for (const part of aisles.lit) part.g.dispose();
    return fuse(aisles.solid);
  });
  const stripe = useBuilt(() => stripeGeometry());
  const played = useMemo(() => ALL_BAYS.filter((bay) => bay.what === 'cabinet'), []);
  const panels = useMemo(() => played.map((bay) => screenOf(bay)), [played]);
  const kinds = useMemo(() => played.map((bay) => bay.kind), [played]);
  const seeds = useMemo(() => played.map((bay) => bay.seed), [played]);
  const lamps = useMemo(() => played.flatMap((bay) => lampsOf(bay)), [played]);
  return (
    <group>
      <Fused geo={solid} rough={0.62} />
      <Fused geo={stock} rough={0.52} />
      <Lit geo={lit} />
      <ScreenSprites panels={panels} kinds={kinds} seeds={seeds} />
      <MarqueeLamps spots={lamps} />
      <RollerBalls />
      <mesh geometry={stripe}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the row under a machine: a pier in a cabinet's color with shapes on the two faces a player sees, a dark slab on it. Its top is at WH + 0.07. */
function pierParts(cab: string, trim: string): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: cab },
    { g: box(0.632, 0.13, 0.632), p: [0, 0.065, 0], c: INK },
    { g: box(0.634, 0.04, 0.634), p: [0, WH - 0.1, 0], c: trim },
    { g: box(0.44, 0.5, 0.636), p: [0, 0.62, 0], c: dark(cab, 0.7) },
    { g: box(0.636, 0.5, 0.44), p: [0, 0.62, 0], c: dark(cab, 0.7) },
    { g: box(0.68, 0.07, 0.68), p: [0, WH + 0.035, 0], c: '#20242b' },
  ];
}

/**
 * A soft toy sitting on the origin, drawn to be read from above: a
 * round body, a round head with two round ears, two dark eyes on the
 * top of it and a pale muzzle. No toy that exists: a round thing with
 * ears.
 */
export function plushParts(color: string, size: number, seed: number): Part[] {
  const lean = (jit(seed, 1) - 0.5) * 0.5;
  const parts: Part[] = [
    { g: ball(0.5, 8, 6), p: [0, 0.4 * size, 0], s: [size, size * 0.85, size], c: color },
    { g: ball(0.5, 8, 6), p: [0, 0.95 * size, 0.1 * size], s: [size * 0.8, size * 0.7, size * 0.8], r: [lean, 0, 0], c: color },
    { g: ball(0.5, 6, 4), p: [0, 1.02 * size, 0.43 * size], s: [size * 0.36, size * 0.26, size * 0.3], c: '#f6efe2' },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: ball(0.5, 6, 4), p: [s * 0.34 * size, 1.24 * size, -0.02 * size], s: [size * 0.32, size * 0.3, size * 0.18], c: dark(color, 0.84) });
    parts.push(disc(0.055 * size, '#2a2630', [s * 0.17 * size, 1.31 * size, 0.24 * size], 5));
  }
  return parts;
}

/** How big the glass box of the claw machine is, and how high its rails are above the corner's slab. */
export const CRANE = { half: 0.29, bed: 0.16, rail: 0.7, roof: 0.76 } as const;

/** The claw machine: everything of it that stands still but its glass. */
export function craneParts(): Part[] {
  const base = WH + 0.07;
  const H = CRANE.half;
  const parts: Part[] = [...pierParts(CABINETS[2], TRIMS[1])];
  // The bed the toys lie on, and the chute at the near left corner of it with its dark mouth.
  parts.push({ g: box(H * 2 + 0.04, CRANE.bed, H * 2 + 0.04), p: [0, base + CRANE.bed / 2, 0], c: '#2a5a60' });
  parts.push({ g: lid(H * 2 - 0.02, H * 2 - 0.02), p: [0, base + CRANE.bed + 0.002, 0], c: '#d7c9e6' });
  parts.push({ g: box(0.2, 0.09, 0.2), p: [-H + 0.11, base + CRANE.bed + 0.045, H - 0.11], c: '#3b414c' });
  parts.push({ g: lid(0.15, 0.15), p: [-H + 0.11, base + CRANE.bed + 0.092, H - 0.11], c: INK });
  // The toys: a heap of them, biggest at the back, none where the chute is.
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      if (row === 3 && col === 0) continue;
      const q = row * 4 + col;
      const x = -H + 0.085 + col * 0.137 + (jit(q, 2) - 0.5) * 0.04;
      const z = -H + 0.085 + row * 0.137 + (jit(q, 3) - 0.5) * 0.04;
      const size = 0.105 + jit(q, 4) * 0.03 - row * 0.006;
      parts.push(moved(plushParts(SOFT[(q * 2 + row) % SOFT.length], size, q), [x, base + CRANE.bed - 0.01 + jit(q, 5) * 0.03, z], (jit(q, 6) - 0.5) * 1.6));
    }
  }
  // The four posts and the frame of the roof, in the trim of the row.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push({ g: box(0.034, CRANE.roof, 0.034), p: [sx * H, base + CRANE.roof / 2, sz * H], c: '#6a3556' });
    parts.push({ g: box(0.034, 0.034, H * 2), p: [sx * H, base + CRANE.roof, 0], c: '#7d4368' });
    parts.push({ g: box(H * 2, 0.034, 0.034), p: [0, base + CRANE.roof, sx * H], c: '#7d4368' });
    // The two rails the claw's beam runs on.
    parts.push(rod([sx * (H - 0.03), base + CRANE.rail, -H], [sx * (H - 0.03), base + CRANE.rail, H], 0.012, CHROME, 0.012, 5));
  }
  // The shelf at the front with the stick and the button that work it.
  parts.push({ g: box(0.36, 0.05, 0.1), p: [0.06, base + CRANE.bed - 0.03, H + 0.06], c: DECK });
  parts.push({ g: cyl(0.008, 0.008, 0.06, 5), p: [0.0, base + CRANE.bed + 0.02, H + 0.06], c: CHROME });
  parts.push({ g: ball(0.028, 7, 5), p: [0.0, base + CRANE.bed + 0.06, H + 0.06], c: AMBER });
  parts.push({ g: cyl(0.026, 0.03, 0.016, 8), p: [0.14, base + CRANE.bed + 0.003, H + 0.06], c: PINK });
  // The flap the prize comes out of, under the chute.
  parts.push({ g: box(0.19, 0.1, 0.012), p: [-H + 0.11, base + 0.07, H + 0.022], c: INK });
  return parts;
}

/** What is lit on the claw machine: a band of lamps along the back of its roof. */
function craneLitParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [];
  for (let i = 0; i < 6; i++) parts.push(disc(0.02, i % 2 ? '#ffe9b0' : PINK, [-0.24 + i * 0.096, base + CRANE.roof + 0.019, -CRANE.half], 6));
  return parts;
}

/** The claw's hub and the cable it hangs by, measured from the hub: the cable goes up from it. */
function clawHubParts(): Part[] {
  return [
    { g: cyl(0.03, 0.04, 0.03, 8), p: [0, 0, 0], c: CHROME },
    { g: cyl(0.016, 0.016, 0.03, 6), p: [0, 0.03, 0], c: STEEL },
    disc(0.018, AMBER, [0, 0.047, 0], 6),
  ];
}
/** One finger of the claw, hinged at the hub and reaching out along +x: an arm out and a tip turned down. */
function clawFingerParts(): Part[] {
  return [
    rod([0.02, 0, 0], [0.1, -0.03, 0], 0.011, CHROME, 0.009, 5),
    rod([0.1, -0.03, 0], [0.085, -0.1, 0], 0.009, '#d4dbe2', 0.006, 5),
  ];
}

/** How far a finger swings in when the claw shuts, in radians. */
export const FINGER_SWING = 0.75;

/**
 * The claw machine, on the far left corner: a glass box on a pier in
 * a cabinet's colors, a heap of soft toys in it, the chute at one
 * corner, and the claw hanging from a beam that runs on two rails
 * under the roof. The claw goes out over a toy, lets itself down,
 * shuts, comes up again with nothing, as claws do, and goes back to
 * wait over the chute.
 */
function ClawMachine() {
  const base = WH + 0.07;
  const H = CRANE.half;
  const geo = useBuilt(() => fuse(craneParts()));
  const lit = useBuilt(() => fuse(craneLitParts()));
  const glass = useBuilt(() => {
    const parts: Part[] = [{ g: lid(H * 2, H * 2), p: [0, base + CRANE.roof + 0.018, 0] }];
    for (const s of [-1, 1]) {
      parts.push({ g: card(H * 2, CRANE.roof - CRANE.bed), p: [0, base + (CRANE.roof + CRANE.bed) / 2, s * H] });
      parts.push({ g: card(H * 2, CRANE.roof - CRANE.bed), p: [s * H, base + (CRANE.roof + CRANE.bed) / 2, 0], r: [0, PI / 2, 0] });
    }
    return fuse(parts);
  });
  const streaks = useBuilt(() =>
    fuse([
      { g: lid(0.05, H * 1.7), p: [-0.09, base + CRANE.roof + 0.021, 0], r: [0, 0.6, 0] },
      { g: lid(0.022, H * 1.5), p: [0.03, base + CRANE.roof + 0.021, 0.02], r: [0, 0.6, 0] },
    ]),
  );
  const hubGeo = useBuilt(() => fuse(clawHubParts()));
  const fingerGeo = useBuilt(() => fuse(clawFingerParts()));
  const beamGeo = useBuilt(() => fuse([{ g: box(H * 2 - 0.04, 0.03, 0.04), c: STEEL }, { g: box(H * 2 - 0.04, 0.008, 0.016), p: [0, 0.019, 0], c: AMBER }]));
  const trolleyGeo = useBuilt(() => fuse([{ g: box(0.09, 0.04, 0.09), c: '#3b414c' }, disc(0.03, PINK, [0, 0.021, 0], 8)]));
  const beam = useRef<THREE.Group | null>(null);
  const trolley = useRef<THREE.Group | null>(null);
  const cable = useRef<THREE.Mesh | null>(null);
  const claw = useRef<THREE.Group | null>(null);
  const f0 = useRef<THREE.Group | null>(null);
  const f1 = useRef<THREE.Group | null>(null);
  const f2 = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const spot = CLAW_SPOTS[clawSpot(t)];
      const k = clawOut(t);
      const x = (CLAW_HOME[0] + (spot[0] - CLAW_HOME[0]) * k) * CLAW.reach;
      const z = (CLAW_HOME[1] + (spot[1] - CLAW_HOME[1]) * k) * CLAW.reach;
      const down = clawDown(t) * CLAW.drop;
      if (beam.current) beam.current.position.z = z;
      if (trolley.current) trolley.current.position.x = x;
      if (claw.current) claw.current.position.y = -(CRANE.rail - CLAW.top) - down;
      if (cable.current) {
        const len = CRANE.rail - CLAW.top + down - 0.03;
        cable.current.scale.y = len;
        cable.current.position.y = -len / 2 - 0.01;
      }
      const shut = clawGrip(t) * FINGER_SWING;
      if (f0.current) f0.current.rotation.z = -shut;
      if (f1.current) f1.current.rotation.z = -shut;
      if (f2.current) f2.current.rotation.z = -shut;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.7} />
      <Lit geo={lit} />
      <group ref={beam} position={[0, base + CRANE.rail, 0]}>
        <Fused geo={beamGeo} rough={0.4} />
        <group ref={trolley}>
          <Fused geo={trolleyGeo} rough={0.5} />
          <mesh ref={cable}>
            <cylinderGeometry args={[0.006, 0.006, 1, 5]} />
            <meshStandardMaterial color="#c9d0d8" roughness={0.4} />
          </mesh>
          <group ref={claw}>
            <Fused geo={hubGeo} rough={0.35} />
            <group rotation={[0, 0, 0]}>
              <group ref={f0}>
                <Fused geo={fingerGeo} rough={0.35} />
              </group>
            </group>
            <group rotation={[0, (PI * 2) / 3, 0]}>
              <group ref={f1}>
                <Fused geo={fingerGeo} rough={0.35} />
              </group>
            </group>
            <group rotation={[0, (PI * 4) / 3, 0]}>
              <group ref={f2}>
                <Fused geo={fingerGeo} rough={0.35} />
              </group>
            </group>
          </group>
        </group>
      </group>
      <mesh geometry={glass} renderOrder={2}>
        <meshStandardMaterial color="#cfe6ee" roughness={0.08} transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={streaks} renderOrder={3}>
        <meshBasicMaterial color="#ffffff" transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** How big the gumball machine's globe is, and how high its middle is above the corner's slab. */
export const GLOBE = { r: 0.27, y: 0.5 } as const;

/**
 * The gumball machine, on the far right corner: a round foot of
 * painted metal with the coin wheel and the flap on its front, a
 * chrome collar, and a glass globe full of gumballs with a little lid
 * on top. From overhead: a ring of colored balls round a lid.
 */
export function gumballParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pierParts(CABINETS[3], TRIMS[0])];
  const BODY = '#b05582';
  parts.push({ g: cyl(0.25, 0.27, 0.03, 16), p: [0, base + 0.015, 0], c: '#3b414c' });
  parts.push({ g: cyl(0.17, 0.22, 0.2, 14), p: [0, base + 0.13, 0], c: BODY });
  parts.push({ g: hoop(0.172, 0.018, 16, 5), p: [0, base + 0.24, 0], c: CHROME });
  // The coin wheel and the flap, on the front.
  parts.push({ g: box(0.13, 0.12, 0.02), p: [0, base + 0.14, 0.2], r: [-0.2, 0, 0], c: CHROME });
  parts.push({ g: cyl(0.035, 0.035, 0.03, 8), p: [0, base + 0.15, 0.225], r: [PI / 2 - 0.2, 0, 0], c: '#d4dbe2' });
  parts.push({ g: box(0.07, 0.012, 0.022), p: [0, base + 0.15, 0.242], r: [-0.2, 0, 0.5], c: STEEL });
  parts.push({ g: box(0.1, 0.03, 0.06), p: [0, base + 0.05, 0.25], c: INK });
  // The gumballs: a shell of them against the glass, and a layer across the top.
  const cy = base + GLOBE.y;
  const R = GLOBE.r - 0.045;
  let q = 0;
  for (let ring = 0; ring < 4; ring++) {
    const lat = -0.95 + ring * 0.42;
    const count = Math.max(5, Math.round(Math.cos(lat) * 13));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * PI * 2 + ring * 0.4;
      parts.push({ g: ball(0.04, 6, 4), p: [Math.cos(a) * Math.cos(lat) * R, cy + Math.sin(lat) * R, Math.sin(a) * Math.cos(lat) * R], c: SOFT[(q * 3 + ring) % SOFT.length] });
      q++;
    }
  }
  const level = cy + 0.1;
  for (let ring = 0; ring < 3; ring++) {
    const r = 0.055 + ring * 0.07;
    const count = 4 + ring * 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * PI * 2 + ring * 0.7;
      parts.push({ g: ball(0.04, 6, 4), p: [Math.cos(a) * r, level + jit(q, 1) * 0.02, Math.sin(a) * r], c: SOFT[(q * 5 + 1) % SOFT.length] });
      q++;
    }
  }
  // The lid on top, and its knob.
  parts.push({ g: cyl(0.075, 0.1, 0.035, 12), p: [0, cy + GLOBE.r - 0.005, 0], c: BODY });
  parts.push({ g: ball(0.03, 8, 6), p: [0, cy + GLOBE.r + 0.03, 0], c: CHROME });
  return parts;
}

function GumballMachine() {
  const geo = useBuilt(() => fuse(gumballParts()));
  const base = WH + 0.07;
  return (
    <group>
      <Fused geo={geo} rough={0.5} />
      <mesh position={[0, base + GLOBE.y, 0]} renderOrder={2}>
        <sphereGeometry args={[GLOBE.r, 18, 12]} />
        <meshStandardMaterial color="#d6ecf4" roughness={0.05} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      {/* The light lying on the glass: one soft streak, on the side the lamp is. */}
      <mesh position={[0.11, base + GLOBE.y + GLOBE.r * 0.84, 0.09]} rotation={[-PI / 2, 0, 0.6]} scale={[1, 0.36, 1]} renderOrder={3}>
        <circleGeometry args={[0.085, 10]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.3} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** The far corners: the claw machine on the left, the gumball machine on the right. */
export function ArcadeCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <ClawMachine /> : <GumballMachine />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const POST_IN = 0.36;
const POST_FORE = 0.3;

/** A token lying flat on the origin: a gold round with a raised rim and a diamond struck in the middle of it. A shape, never a number. */
export function tokenParts(r: number, seed: number): Part[] {
  const gold = tone(GOLD, seed, 0.07);
  return [
    { g: cyl(r, r, r * 0.16, 10), p: [0, r * 0.08, 0], c: gold },
    { g: flatRing(r * 0.74, r * 0.9, 10), p: [0, r * 0.165, 0], c: dark(gold, 0.78) },
    { g: lid(r * 0.5, r * 0.5), p: [0, r * 0.165, 0], r: [0, PI / 4 + jit(seed, 2), 0], c: dark(gold, 0.74) },
  ];
}

/** A control panel seen from above, on the left post: a dark round plate, a stick with a ball on it leaned over, three buttons in a bow. */
export function postStickParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.27, 0.27, 0.03, 22), p: [0, 0.015, 0], c: DECK },
    { g: hoop(0.262, 0.012, 22, 4), p: [0, 0.03, 0], c: AQUA },
    disc(0.1, INK, [-0.1, 0.032, 0.02], 12),
    { g: hoop(0.1, 0.008, 14, 4), p: [-0.1, 0.034, 0.02], c: CHROME },
    rod([-0.1, 0.03, 0.02], [-0.07, 0.13, -0.01], 0.014, CHROME, 0.014, 6),
    { g: ball(0.058, 10, 7), p: [-0.066, 0.16, -0.014], c: PINK },
    disc(0.018, '#f6e6ee', [-0.05, 0.215, -0.03], 6),
  ];
  [[0.07, -0.09, AMBER], [0.15, 0.0, AQUA], [0.08, 0.1, CREAM]].forEach(([x, z, c]) => {
    parts.push({ g: cyl(0.04, 0.046, 0.012, 10), p: [x as number, 0.036, z as number], c: INK });
    parts.push({ g: cyl(0.032, 0.036, 0.022, 10), p: [x as number, 0.047, z as number], c: c as string });
  });
  return parts;
}

/** A paper cup of tokens seen from above, on the right post: the cup's rim, tokens heaped in it, three that have got out onto the saucer. */
export function postCupParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.27, 0.22, 0.03, 22), p: [0, 0.015, 0], c: '#3b414c' },
    { g: hoop(0.25, 0.012, 22, 4), p: [0, 0.03, 0], c: PINK },
    { g: cyl(0.15, 0.12, 0.16, 14), p: [-0.03, 0.11, -0.02], c: CREAM },
    { g: hoop(0.15, 0.012, 16, 4), p: [-0.03, 0.19, -0.02], c: '#cfc4a8' },
    { g: hoop(0.142, 0.01, 16, 4), p: [-0.03, 0.1, -0.02], c: AQUA },
    disc(0.14, dark(GOLD, 0.6), [-0.03, 0.17, -0.02], 12),
  ];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2;
    const r = i === 6 ? 0 : 0.075;
    parts.push(moved(tokenParts(0.052, i + 3), [-0.03 + Math.cos(a) * r, 0.175 + (i % 3) * 0.008, -0.02 + Math.sin(a) * r], 0, 1));
  }
  [[0.17, 0.1], [0.2, -0.04], [0.1, 0.19]].forEach(([x, z], i) => parts.push(moved(tokenParts(0.05, i + 20), [x, 0.031, z])));
  return parts;
}

function PostThing({ left, post }: { left: boolean; post: string }) {
  const geo = useBuilt(() => {
    const thing = fuse(left ? postStickParts() : postCupParts());
    const dx = left ? POST_IN : -POST_IN;
    thing.scale(0.9, 0.9, 0.9);
    thing.translate(dx, 1.3, POST_FORE);
    return fuse([
      { g: thing },
      rod([0, 1.18, 0], [dx, 1.3, POST_FORE], 0.03, CHROME, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: CHROME },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.5} />;
}

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: on the left a stick
 * and three buttons on a round plate, on the right a cup of tokens.
 * Carried on a bracket in toward the board, because the posts stand at
 * the very edge of what a phone shows.
 */
export function ArcadeShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostThing left={left} post={theme.retreat.post} />}</group>;
}

/* ── what stands about in the aisles ──────────────────────────────── */

/*
  Everything that stands still in the aisles is drawn TOGETHER, not
  piece by piece (the review of 14 Dec 2026: sixteen pieces were
  twenty-six draw calls, and the board cost 140 against 112 to 115 for
  the boards built beside it). What the lamps light is one geometry of
  its own (AisleStock, below) and what lights itself goes into the
  cabinets' own lit geometry, so the sixteen are one draw call.

  The theme still says where each stands (themeData.ts) and
  ThemedArena.tsx still mounts a component for each, so that a piece
  moved in the theme moves here; but the components below (AirHockey,
  ArcadeStools, ChangeMachine, TicketMachine, PlayCabinet, PinballTable)
  draw nothing themselves, and SnackCounter only its glass.
*/

/** The number that sets one piece apart from the next: the same one ThemedArena.tsx hands every prop. */
export const propSeed = (p: { x: number; z: number }) => p.x * 13 + p.z * 7;

/** What one piece that stands about is made of, on its own origin: what the lamps light, and what lights itself. */
export function standingParts(p: PropPlacement): { solid: Part[]; lit: Part[] } | null {
  const seed = propSeed(p);
  switch (p.kind) {
    case 'airHockey': return { solid: airHockeyParts(), lit: [] };
    case 'arcadeStools': return { solid: stoolsParts(seed), lit: [] };
    case 'changeMachine': return changeMachineParts(seed);
    case 'ticketMachine': return ticketMachineParts(seed);
    // The cabinet in the aisle is the one somebody is at; the pinball table beyond the prize counter lies across.
    case 'playCabinet': return playCabinetParts(seed, p.z > -8);
    case 'pinballTable': return pinballTableParts(seed, p.z < -8);
    case 'snackCounter': return { solid: snackCounterParts(seed), lit: [] };
    default: return null;
  }
}

/**
 * Every piece that stands about, where the theme puts it. A prop is
 * mounted on the tray's own zero and the carpet is a hand lower, so
 * each is stood on the carpet first, then scaled and set down exactly
 * as ThemedArena.tsx's own group would have done it.
 */
export function aisleParts(): { solid: Part[]; lit: Part[] } {
  const solid: Part[] = [];
  const lit: Part[] = [];
  const place = (parts: Part[], p: PropPlacement): Part => {
    const g = fuse(parts);
    const k = p.scale ?? 1;
    g.translate(0, GROUND, 0);
    g.scale(k, k, k);
    g.translate(p.x, 0, p.z);
    return { g };
  };
  for (const p of ARENA_THEMES.arcade.props) {
    const parts = standingParts(p);
    if (!parts) continue;
    solid.push(place(parts.solid, p));
    if (parts.lit.length) lit.push(place(parts.lit, p));
  }
  return { solid, lit };
}

/** The screen and the marquee of a cabinet standing on the origin and facing +z: `w` wide, `d` deep, its deck at `deck`. */
export function standScreen(w: number, d: number, deck: number): Panel {
  return panel([0, deck + 0.21, -0.02], [1, 0, 0], [0, 0.34, -0.2], w - 0.12);
}
function standMarquee(w: number, d: number, deck: number): Panel {
  return panel([0, deck + 0.435, -0.155], [1, 0, 0], [0, 0.07, -0.07], w - 0.08);
}

/**
 * A cabinet standing by itself on the origin, its screen toward +z:
 * two cheeks with a line of trim along each, a kick plate and a coin
 * door on the front, the deck of buttons, the screen leaned back and
 * the marquee over it.
 */
export function standCabinetParts(w: number, d: number, deck: number, cab: string, trim: string, kind: number, seed: number): { solid: Part[]; lit: Part[] } {
  const solid: Part[] = [];
  const lit: Part[] = [];
  const top = deck + 0.5;
  // The body: up to the deck at the front, up to the top at the back.
  solid.push({ g: box(w, deck - 0.02, d), p: [0, (deck - 0.02) / 2, 0], c: cab });
  solid.push({ g: box(w, top, 0.05), p: [0, top / 2, -d / 2 + 0.025], c: dark(cab, 0.85) });
  solid.push({ g: box(w, 0.03, 0.075), p: [0, top - 0.015, -d / 2 + 0.0375], c: dark(cab, 0.85) });
  for (const s of [-1, 1]) {
    solid.push({ g: box(0.035, top, d * 0.64), p: [s * (w / 2 - 0.0175), top / 2, -d * 0.18], c: tone(cab, seed + s, 0.04) });
    solid.push({ g: lid(0.014, d * 0.64), p: [s * (w / 2 - 0.007), top + 0.002, -d * 0.18], c: trim });
    solid.push({ g: card(0.014, top - deck), p: [s * (w / 2 - 0.007), (top + deck) / 2, d * 0.14 + 0.002], c: trim });
  }
  // The front: a kick plate, the coin door with its one lit slot at one side (two side by side were a pair of eyes), a stripe of art.
  solid.push({ g: card(w, 0.1), p: [0, 0.05, d / 2 + 0.003], c: INK });
  solid.push({ g: card(w * 0.4, 0.2), p: [0, 0.25, d / 2 + 0.003], c: dark(cab, 0.6) });
  lit.push({ g: card(0.03, 0.09), p: [-0.055, 0.27, d / 2 + 0.005], c: AMBER });
  solid.push({ g: card(0.07, 0.045), p: [0.045, 0.2, d / 2 + 0.005], c: dark(cab, 0.4) });
  solid.push({ g: card(w, 0.025), p: [0, deck - 0.05, d / 2 + 0.003], c: trim });
  // The deck, leaned a little toward the player.
  solid.push({ g: box(w - 0.07, 0.02, d * 0.42), p: [0, deck, d * 0.28], r: [0.1, 0, 0], c: DECK });
  solid.push(moved(deckParts(kind, w, trim, seed), [0, deck + 0.008, d * 0.28]));
  // The screen in its bezel, the marquee, the top.
  const screen = standScreen(w, d, deck);
  solid.push(onAll(screen, INK, -0.004, 0.05));
  lit.push(...screenParts(screen, kind, seed));
  const marquee = standMarquee(w, d, deck);
  solid.push(onAll(marquee, dark(cab, 0.6), -0.004, 0.02));
  lit.push(...marqueeParts(marquee, trim, seed));
  for (let i = 0; i < 4; i++) lit.push(disc(0.017, '#ffe9b0', [((i + 0.5) / 4 - 0.5) * (w - 0.16), top + 0.003, -d * 0.36], 6));
  return { solid, lit };
}

/** The game on the cabinet somebody is playing: the dot that bounces about. */
export const PLAYED_KIND = 1;
/** Which cabinet the played one is, for the hash that sets one cabinet apart from the next. */
export const PLAYED_SEED = 41;

/**
 * A cabinet standing in an aisle or beyond the prize counter, its
 * screen toward the player. `played` is the one in the right-hand
 * aisle that somebody is at: what moves on its screen is the life's
 * (arcadeLife.tsx).
 */
export function playCabinetParts(seed: number, played: boolean): { solid: Part[]; lit: Part[] } {
  const pick = Math.floor(jit(seed, 1) * 1000);
  const kind = played ? PLAYED_KIND : pick % SCREEN_KINDS.length;
  return standCabinetParts(PLAYED.width, PLAYED.depth, PLAYED.deck, CABINETS[pick % CABINETS.length], TRIMS[(pick >> 2) % TRIMS.length], kind, played ? PLAYED_SEED : seed);
}
export function PlayCabinet(_at: { seed: number; played?: boolean }) {
  return null;
}

/**
 * The air-hockey table: a pale rink with a line across the middle, a
 * ring round the middle of that and a half ring in front of each goal,
 * dark rails with chrome corners, a slot for a goal at each end, four
 * legs. The puck and the mallets are the life's.
 */
export function airHockeyParts(): Part[] {
  const { width: W, length: L, top: H } = HOCKEY;
  const RINK = '#6f8ea6';
  const parts: Part[] = [
    { g: box(W, 0.14, L), p: [0, H - 0.08, 0], c: CABINETS[0] },
    { g: lid(W - 0.07, L - 0.07), p: [0, H - 0.006, 0], c: RINK },
    { g: lid(W - 0.07, 0.016), p: [0, H - 0.004, 0], c: '#c66a9a' },
    { g: flatRing(0.085, 0.1, 14), p: [0, H - 0.004, 0], c: '#c66a9a' },
  ];
  // Dots where the air comes up: a grid of them, a hair darker than the rink.
  for (let i = -2; i <= 2; i++) for (let j = -4; j <= 4; j++) if (j !== 0) parts.push({ g: lid(0.012, 0.012), p: [i * 0.1, H - 0.005, j * 0.115], c: '#5f7d95' });
  for (const s of [-1, 1]) {
    // The rails along the sides, the ends with their goals, the corners.
    parts.push({ g: box(0.04, 0.05, L), p: [s * (W / 2 - 0.02), H + 0.012, 0], c: '#232a44' });
    parts.push({ g: lid(0.012, L - 0.08), p: [s * (W / 2 - 0.02), H + 0.038, 0], c: AQUA });
    for (const e of [-1, 1]) parts.push({ g: box(W / 2 - 0.1, 0.05, 0.04), p: [e * (W / 4 + 0.05), H + 0.012, s * (L / 2 - 0.02)], c: '#232a44' });
    parts.push({ g: lid(0.2, 0.034), p: [0, H - 0.002, s * (L / 2 - 0.02)], c: INK });
    parts.push({ g: flatRing(0.1, 0.113, 10, 0, PI), p: [0, H - 0.004, s * (L / 2 - 0.045)], r: [0, s < 0 ? PI : 0, 0], c: '#4f9fa8' });
    for (const e of [-1, 1]) {
      parts.push({ g: cyl(0.03, 0.03, 0.056, 8), p: [s * (W / 2 - 0.02), H + 0.014, e * (L / 2 - 0.02)], c: CHROME });
      parts.push({ g: box(0.06, H - 0.15, 0.06), p: [s * (W / 2 - 0.07), (H - 0.15) / 2, e * (L / 2 - 0.1)], c: '#20242b' });
    }
  }
  // A stripe of trim along each side of the body.
  for (const s of [-1, 1]) parts.push({ g: box(0.004, 0.03, L - 0.2), p: [s * (W / 2 + 0.001), H - 0.08, 0], c: PINK });
  return parts;
}
export function AirHockey() {
  return null;
}

/** A stool seen from above: a chrome foot, a round padded seat with a button in the middle and a line of piping round it. */
export function stoolParts(color: string, seed: number): Part[] {
  const H = 0.36;
  return [
    { g: cyl(0.13, 0.15, 0.02, 12), p: [0, 0.01, 0], c: STEEL },
    { g: cyl(0.022, 0.026, H - 0.07, 6), p: [0, (H - 0.07) / 2, 0], c: CHROME },
    { g: hoop(0.1, 0.008, 12, 4), p: [0, 0.13, 0], c: CHROME },
    { g: cyl(0.15, 0.14, 0.06, 14), p: [0, H - 0.04, 0], c: tone(color, seed, 0.05) },
    { g: new THREE.SphereGeometry(0.145, 12, 4, 0, PI * 2, 0, PI / 2), p: [0, H - 0.012, 0], s: [1, 0.2, 1], c: tone(color, seed, 0.05) },
    { g: hoop(0.148, 0.009, 14, 4), p: [0, H - 0.012, 0], c: dark(color, 0.7) },
    disc(0.02, dark(color, 0.6), [0, H + 0.019, 0], 6),
  ];
}

/** Stools: two of them, not quite in a line, and what somebody put down between them: a paper cup with a lid and a straw, and a token that got away. */
export function stoolsParts(seed: number): Part[] {
  return [
    moved(stoolParts('#b05582', seed), [0.02, 0, -0.2], jit(seed, 1)),
    moved(stoolParts('#3f8f96', seed + 3), [-0.04, 0, 0.2], jit(seed, 2)),
    { g: cyl(0.045, 0.035, 0.1, 8), p: [0.19, 0.05, 0.02], c: CREAM },
    { g: cyl(0.048, 0.048, 0.012, 8), p: [0.19, 0.104, 0.02], c: '#cfc4a8' },
    rod([0.19, 0.1, 0.02], [0.215, 0.18, 0.0], 0.006, PINK, 0.006, 4),
    moved(tokenParts(0.04, seed), [-0.2, 0.002, 0.0]),
  ];
}
export function ArcadeStools(_at: { seed: number }) {
  return null;
}

/**
 * The change machine: a steel box, its front leaned back. On the front
 * a lit window with a coin and an arrow drawn in it, a slot, and a
 * tray at the foot with the tokens it has just dropped; on top, a
 * stack of rolls of tokens somebody left.
 */
export function changeMachineParts(seed: number): { solid: Part[]; lit: Part[] } {
  const W = 0.5;
  const D = 0.34;
  const H = 0.74;
  const solid: Part[] = [
    { g: box(W, H, D), p: [0, H / 2, -0.06], c: '#55607a' },
    { g: box(W + 0.02, 0.03, D + 0.02), p: [0, H, -0.06], c: '#3b4458' },
    { g: box(W + 0.01, 0.1, D + 0.01), p: [0, 0.05, -0.06], c: INK },
  ];
  // The front, leaned back from the foot.
  const front = panel([0, 0.42, D / 2 - 0.06 + 0.07], [1, 0, 0], [0, 0.5, -0.22], W - 0.04);
  solid.push(onAll(front, '#6a7690', -0.002, 0.02));
  const lit: Part[] = [];
  // The window: a coin, an arrow, a coin.
  lit.push(onRect(front, 0, 0.74, 0.74, 0.3, '#17304a'));
  lit.push(onRect(front, -0.22, 0.74, 0.16, 0.16, AMBER, 0.004, PI / 4));
  lit.push(onRect(front, 0, 0.74, 0.16, 0.035, AQUA, 0.004));
  lit.push(onTri(front, 0.085, 0.74, 0.06, AQUA, 0.004, PI / 2));
  lit.push(onRect(front, 0.24, 0.74, 0.1, 0.1, AMBER, 0.004, PI / 4));
  // The slot the notes go in, and its lamp.
  solid.push(onRect(front, -0.14, 0.42, 0.34, 0.06, INK));
  lit.push(onRect(front, 0.22, 0.42, 0.07, 0.07, '#8fe0b8', 0.003));
  // The tray at the foot, tokens in it.
  solid.push({ g: box(0.3, 0.05, 0.14), p: [0, 0.16, D / 2 + 0.06], c: '#3b4458' });
  solid.push({ g: lid(0.26, 0.1), p: [0, 0.187, D / 2 + 0.06], c: INK });
  for (let i = 0; i < 4; i++) solid.push(moved(tokenParts(0.036, seed + i), [-0.08 + i * 0.055 + (jit(seed, i) - 0.5) * 0.02, 0.188 + (i % 2) * 0.008, D / 2 + 0.05 + (jit(seed, i + 5) - 0.5) * 0.03]));
  // Rolls of tokens left on top: three paper rolls, a gold end to each.
  for (let i = 0; i < 3; i++) {
    const z = -0.16 + i * 0.07;
    solid.push({ g: cyl(0.03, 0.03, 0.2, 8), p: [0.06 + (jit(seed, i + 9) - 0.5) * 0.03, H + 0.045, z], r: [0, 0, PI / 2], c: i % 2 ? '#d8cdb4' : '#b9c6c4' });
    solid.push({ g: cyl(0.031, 0.031, 0.02, 8), p: [0.17 + (jit(seed, i + 9) - 0.5) * 0.03, H + 0.045, z], r: [0, 0, PI / 2], c: GOLD });
  }
  solid.push(moved(tokenParts(0.036, seed + 30), [-0.15, H + 0.016, 0.02]));
  return { solid, lit };
}
export function ChangeMachine(_at: { seed: number }) {
  return null;
}

/** A ticket lying along z on the origin: a card with a notch nipped out of each end and a diamond in the middle. A shape, never a number. */
export function ticketParts(len: number, wid: number): Part[] {
  return [
    { g: lid(wid, len - 0.006), p: [0, 0, 0], c: TICKET },
    { g: lid(wid * 0.34, wid * 0.34), p: [0, 0.001, 0], r: [0, PI / 4, 0], c: '#a8763a' },
    { g: lid(wid * 0.8, 0.006), p: [0, 0.001, len * 0.36], c: '#b98a48' },
    { g: lid(wid * 0.8, 0.006), p: [0, 0.001, -len * 0.36], c: '#b98a48' },
  ];
}

/**
 * The ticket machine: a low ochre box with a sloped top, on the top a
 * big round button in a ring and a lit window of shapes, a slot in its
 * front that the tickets come out of, and on the carpet in front of
 * it the heap they have folded themselves into. The strip coming out
 * is the life's.
 */
export function ticketMachineParts(seed: number): { solid: Part[]; lit: Part[] } {
  const W = 0.46;
  const D = 0.4;
  const H = TICKETS_AT.slot + 0.14;
  const solid: Part[] = [
    { g: box(W, H, D), p: [0, H / 2, 0], c: CABINETS[3] },
    { g: box(W + 0.01, 0.09, D + 0.01), p: [0, 0.045, 0], c: INK },
    // The slot, a dark mouth with a steel lip, and the trim above it.
    { g: box(0.16, 0.035, 0.02), p: [0, TICKETS_AT.slot, D / 2 + 0.004], c: INK },
    { g: box(0.19, 0.012, 0.03), p: [0, TICKETS_AT.slot + 0.024, D / 2 + 0.008], c: CHROME },
    { g: card(W, 0.03), p: [0, H - 0.05, D / 2 + 0.002], c: AMBER },
  ];
  const top = panel([0, H + 0.05, -0.02], [1, 0, 0], [0, 0.1, -D + 0.06], W - 0.03);
  solid.push(onAll(top, '#5a4424', -0.002, 0.03));
  // The big button, in its ring.
  const b = onPanel(top, -0.22, 0.42, 0.004);
  solid.push({ g: cyl(0.075, 0.082, 0.02, 12), p: b, r: [-0.28, 0, 0], c: INK });
  solid.push({ g: cyl(0.055, 0.062, 0.04, 12), p: [b[0], b[1] + 0.02, b[2]], r: [-0.28, 0, 0], c: '#c9608f' });
  const lit: Part[] = [];
  lit.push(onRect(top, 0.2, 0.5, 0.4, 0.46, '#2a1436'));
  lit.push(onRect(top, 0.1, 0.5, 0.09, 0.09, AMBER, 0.004, PI / 4));
  lit.push(onRect(top, 0.22, 0.5, 0.09, 0.09, AQUA, 0.004));
  lit.push(onTri(top, 0.33, 0.46, 0.055, PINK, 0.004));
  // The heap on the carpet: tickets folded back and forth on one another, each a little askew.
  const far = TICKETS_AT.front + HEAP_OUT;
  for (let i = 0; i < 9; i++) {
    const turn = (i % 2 ? 1 : -1) * (0.5 + jit(seed, i) * 0.5) + PI / 2;
    solid.push(moved(ticketParts(0.085, 0.055), [(jit(seed, i + 10) - 0.5) * 0.09, 0.004 + i * 0.0045, far + (jit(seed, i + 20) - 0.5) * 0.07], turn));
  }
  return { solid, lit };
}
export function TicketMachine(_at: { seed: number }) {
  return null;
}

/** A pinball table on its four legs, its back box at the far end: `across` turns it to lie across the back of the arcade. */
export function pinballTableParts(seed: number, across: boolean): { solid: Part[]; lit: Part[] } {
  const pick = Math.floor(jit(seed, 2) * 1000);
  const table = pinballParts(1.0, 0.52, CABINETS[pick % CABINETS.length], TRIMS[(pick >> 3) % TRIMS.length], seed);
  const H = 0.42;
  // The table is built lying along x with its back box at -x: stood here with the back box away from the player.
  const yaw = across ? 0 : -PI / 2;
  const legs: Part[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(rod([sx * 0.44, 0, sz * 0.22], [sx * 0.42, H, sz * 0.2], 0.018, CHROME, 0.018, 5));
  return {
    solid: [moved(table.solid, [0, H, 0], yaw), moved(legs, [0, 0, 0], yaw)],
    lit: [moved(table.lit, [0, H, 0], yaw)],
  };
}
export function PinballTable(_at: { seed: number; across?: boolean }) {
  return null;
}

/** A box of popcorn seen from above: a square carton in stripes with popcorn heaped out of the top of it. */
export function popcornBoxParts(seed: number): Part[] {
  const parts: Part[] = [{ g: box(0.11, 0.15, 0.11), p: [0, 0.075, 0], c: CREAM }];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.022, 0.15, 0.112), p: [s * 0.03, 0.075, 0], c: '#c9608f' });
    parts.push({ g: box(0.112, 0.15, 0.022), p: [0, 0.075, s * 0.03], c: '#c9608f' });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + jit(seed, i);
    const r = i === 0 ? 0 : 0.034;
    parts.push({ g: ball(0.028, 5, 4), p: [Math.cos(a) * r, 0.158 + jit(seed, i + 6) * 0.018, Math.sin(a) * r], c: i % 3 === 0 ? '#f6ecc8' : '#ecdca2' });
  }
  return parts;
}

/**
 * The snack counter: a teal counter with a pale top, and on it the
 * popcorn machine, a glass box under an open frame with a steel kettle
 * hung in it and popcorn heaped under the kettle, two boxes of popcorn
 * ready to go, and a cup with a straw. The kernels hopping out of the
 * kettle are the life's.
 */
export function snackCounterParts(seed: number): Part[] {
  const TOP = 0.46;
  const parts: Part[] = [
    { g: box(0.54, TOP, 0.84), p: [0, TOP / 2, 0], c: '#2a5a60' },
    { g: box(0.55, 0.09, 0.85), p: [0, 0.045, 0], c: INK },
    { g: box(0.6, 0.035, 0.9), p: [0, TOP + 0.017, 0], c: '#4f6a78' },
    { g: box(0.004, 0.03, 0.7), p: [0.272, TOP - 0.08, 0], c: PINK },
    { g: box(0.004, 0.03, 0.7), p: [-0.272, TOP - 0.08, 0], c: PINK },
  ];
  // The popcorn machine: a tray, four posts, a frame round the top, the heap, the kettle.
  const kx = SNACKS.kettleX;
  const kz = SNACKS.kettleZ;
  const base = TOP + 0.035;
  const S = 0.19;
  parts.push({ g: box(S * 2 + 0.04, 0.05, S * 2 + 0.04), p: [kx, base + 0.025, kz], c: '#b05582' });
  parts.push({ g: lid(S * 2 - 0.02, S * 2 - 0.02), p: [kx, base + 0.052, kz], c: '#3b414c' });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push({ g: box(0.024, 0.44, 0.024), p: [kx + sx * S, base + 0.27, kz + sz * S], c: '#b05582' });
    parts.push({ g: box(0.03, 0.03, S * 2 + 0.03), p: [kx + sx * S, base + 0.49, kz], c: '#c9608f' });
    parts.push({ g: box(S * 2 + 0.03, 0.03, 0.03), p: [kx, base + 0.49, kz + sx * S], c: '#c9608f' });
  }
  // The heap of popcorn in the bottom of it.
  for (let i = 0; i < 26; i++) {
    const a = jit(seed, i) * PI * 2;
    const r = Math.sqrt(jit(seed, i + 30)) * (S - 0.04);
    parts.push({ g: ball(0.036, 5, 4), p: [kx + Math.cos(a) * r, base + 0.07 + (1 - r / S) * 0.07 + jit(seed, i + 60) * 0.02, kz + Math.sin(a) * r], c: i % 4 === 0 ? '#f6ecc8' : i % 4 === 1 ? '#e3cf8c' : '#ecdca2' });
  }
  // The kettle, hung from a bar across the frame, popcorn brimming in it.
  const ky = SNACKS.kettleY - 0.05;
  parts.push({ g: box(S * 2, 0.016, 0.016), p: [kx, base + 0.49, kz], c: CHROME });
  parts.push(rod([kx, ky + 0.04, kz], [kx, base + 0.49, kz], 0.006, CHROME, 0.006, 4));
  parts.push({ g: cyl(0.075, 0.062, 0.08, 10), p: [kx, ky, kz], c: '#c2c9d0' });
  parts.push({ g: hoop(0.075, 0.009, 12, 4), p: [kx, ky + 0.04, kz], c: '#e0e5ea' });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    parts.push({ g: ball(0.026, 5, 4), p: [kx + Math.cos(a) * 0.04, ky + 0.05, kz + Math.sin(a) * 0.04], c: i % 2 ? '#f6ecc8' : '#ecdca2' });
  }
  // On the counter in front: two boxes of popcorn, a cup with a lid and a straw, a few kernels that fell.
  parts.push(moved(popcornBoxParts(seed + 1), [-0.14, base, 0.22], 0.2));
  parts.push(moved(popcornBoxParts(seed + 2), [0.02, base, 0.31], -0.3));
  parts.push({ g: cyl(0.05, 0.04, 0.13, 9), p: [0.18, base + 0.065, 0.24], c: '#3f8f96' });
  parts.push({ g: cyl(0.053, 0.053, 0.012, 9), p: [0.18, base + 0.134, 0.24], c: CREAM });
  parts.push(rod([0.18, base + 0.13, 0.24], [0.21, base + 0.23, 0.22], 0.006, PINK, 0.006, 4));
  for (let i = 0; i < 4; i++) parts.push({ g: ball(0.02, 5, 4), p: [-0.22 + jit(seed, i + 90) * 0.3, base + 0.012, 0.1 + jit(seed, i + 95) * 0.08], c: '#ecdca2' });
  return parts;
}
export function SnackCounter(_at: { seed: number }) {
  const glass = useBuilt(() => {
    const S = 0.19;
    const y = GROUND + 0.46 + 0.035 + 0.27;
    const parts: Part[] = [];
    for (const s of [-1, 1]) {
      parts.push({ g: card(S * 2, 0.42), p: [SNACKS.kettleX, y, SNACKS.kettleZ + s * S] });
      parts.push({ g: card(S * 2, 0.42), p: [SNACKS.kettleX + s * S, y, SNACKS.kettleZ], r: [0, PI / 2, 0] });
    }
    return fuse(parts);
  });
  return (
    <mesh geometry={glass} renderOrder={2}>
      <meshStandardMaterial color="#d6ecf4" roughness={0.08} transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}
