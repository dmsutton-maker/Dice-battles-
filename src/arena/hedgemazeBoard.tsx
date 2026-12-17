import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RETREAT_POOL } from '../game/stations';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { dropAt, dropHigh, dropOut, DROPS, FOUNTAIN, GROUND, HEDGE_HIGH, HEDGES, jit, OUTER_X, RABBIT, STREAMS } from './hedgemazePlace';
import type { HedgeRun } from './hedgemazePlace';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';
import { WaterSurface } from './water';

/*
  The Hedge Maze's own pieces (coin shop, built 14 Dec 2026): the clipped
  box hedges that are its walls, rounded along the top with the lighter
  new growth showing there, a stone plinth along the foot of the faces
  that look onto the board, roses climbing them in cream and blush, and
  one piece of topiary to every stretch of the top: a ball, a spiral, a
  cone, a tiered tree, an urn or a mound of roses. A topiary peacock
  stands on one far corner, its tail fanned, and a stone urn fountain on
  the other, its water spilling into a basin of moving water. A sun hat
  and a trug of cut roses lie on the retreat's posts. Outside is more
  maze: the hedges of the next corridors (hedgemazePlace.ts says where),
  a gate arch grown over with roses, benches, a wheelbarrow of
  clippings, stone urns, tubs of roses and a bird bath. The children,
  the gardener, the rabbit and the butterflies are the life's
  (hedgemazeLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a hedge is its rounded top; a topiary spiral is a swirl;
  a rose is a pale round with a darker heart.

  Everything that stands still is fused into one geometry per piece with
  its colors on the vertices, so a piece is one draw call, and every thin
  thing (a rose, a leaf panel, a block of the plinth) is one flat face
  and not a box. Placed from a hash of where it stands, never the random
  function, so the garden is the same every round.

  Colors: four greens of box hedge, all darker and duller than the Green
  face; warm stone; terracotta; roses in cream and blush, neither of
  them a face color. No lettering and no numbers anywhere: the sundial
  has plain ticks.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const PI = Math.PI;

/** The greens of clipped box, from the shade inside it to the new growth on top. */
export const DEEP = '#1e4029';
export const DARK = '#285231';
export const MID = '#32643a';
export const LIGHT = '#447a41';
export const NEW = '#679a4c';
export const GREENS = [DEEP, DARK, MID, LIGHT, NEW];
/** The greens of the topiary: yew, cooler and deeper than the box it stands on, so that a piece shows against the hedge under it. */
export const YEW = ['#173a2e', '#1f4a39', '#2a5e46', '#3f7d58'] as const;
/** The tip of a piece of topiary, where the sun is on it: the one light green among the yews, so that a cone, a spiral and a tiered tree each have a middle to be told by from overhead. */
export const YEW_TIP = '#5a9a6c';
export const STONE = '#b3a688';
export const STONE_DARK = '#8b8068';
export const STONE_LIGHT = '#c9bd9f';
export const TERRACOTTA = '#b0623c';
export const TERRACOTTA_LIGHT = '#c57a50';
/** The roses: cream and blush, a deeper heart to each. Neither is a face color. */
export const CREAM = '#efe0c0';
export const BLUSH = '#e4ada2';
export const ROSE_HEART = '#c98378';
export const CREAM_HEART = '#d9bd84';
export const ROSE_LEAF = '#4d7d43';
export const IRON = '#3b4843';
export const WOOD = '#a07c55';
export const WOOD_DARK = '#73563a';
export const STRAW = '#d9c283';
const SOIL = '#5a4634';
const WATER = '#9ccfd6';

const tmpColor = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two stones are quite alike. */
export function tone(hex: string, seed: number, spread = 0.05): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

function Fused({ geo, rough = 0.9 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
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

/* ── flat faces ───────────────────────────────────────────────────── */

/** The one face of a thin piece that is ever seen: `lid` lies face up, `w` along x and `d` along z; `card` stands upright facing along z. */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
const card = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 12): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
function flatRing(inner: number, outer: number, n: number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, n, 1);
  g.rotateX(-PI / 2);
  return g;
}
/** Moves a list of parts as one: scaled, turned about the upright by `yaw`, then set down at `at`. */
function moved(parts: Part[], at: V3, yaw = 0, scale = 1): Part {
  const g = fuse(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  if (yaw) g.rotateY(yaw);
  g.translate(at[0], at[1], at[2]);
  return { g };
}

/* ── leaves ───────────────────────────────────────────────────────── */

/**
 * Paints a shape as clipped box: every facet its own green, the shade
 * of the hedge low down and the lighter new growth toward `crown` (the
 * height its top is at). `span` is how far below the crown the new
 * growth reaches.
 */
export function leafy(g: THREE.BufferGeometry, seed: number, crown: number, span: number, yew = false): THREE.BufferGeometry {
  const [deep, dark, mid, light, fresh] = yew ? [YEW[0], YEW[0], YEW[1], YEW[2], YEW[3]] : GREENS;
  return paintByFace(g, (x, y, z) => {
    const k = jit(Math.round(x * 61) + Math.round(y * 37) * 7 + Math.round(z * 53) * 13 + seed, 2);
    const up = 1 - (crown - y) / span;
    if (up > 0.55) return k > 0.62 ? fresh : k > 0.2 ? light : mid;
    if (up > 0.1) return k > 0.72 ? light : k > 0.3 ? mid : dark;
    return k > 0.7 ? mid : k > 0.3 ? dark : deep;
  });
}

/**
 * The rounded top of a clipped hedge, `len` along x and `width` across
 * z, rising `rise` in the middle: lumpy the way box is however well it
 * is clipped, every facet its own green and the new growth along the
 * crown. Its two long edges lie exactly on the hedge's own edges.
 */
export function hedgeTop(len: number, width: number, rise: number, seed: number, step = 0.11, across = 8): THREE.BufferGeometry {
  const n = Math.max(2, Math.round(len / step));
  const pos: number[] = [];
  const hue: number[] = [];
  const at = (i: number, j: number): V3 => {
    const u = i / n;
    const v = j / across;
    const arch = Math.sin(v * PI) ** 0.7;
    // Rounded off at each end, and lumpy between: never at its edges, which stay on the wall.
    const end = Math.min(1, Math.min(u, 1 - u) * (len / 0.16));
    const inside = j > 0 && j < across && i > 0 && i < n ? 1 : 0;
    const lump = (jit(i * 17 + j * 131 + seed, 4) - 0.5) * 0.03 * inside;
    return [(u - 0.5) * len + (jit(i * 7 + j * 3 + seed, 5) - 0.5) * step * 0.4 * inside, rise * arch * (0.55 + 0.45 * Math.sqrt(end)) + lump, (v - 0.5) * width];
  };
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < across; j++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const d = at(i, j + 1);
      const e = at(i + 1, j + 1);
      for (const tri of [[a, d, e], [a, e, b]] as const) {
        const y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const k = jit(i * 29 + j * 71 + seed + (tri[1] === d ? 0 : 500), 6);
        const up = y / rise;
        c.set(up > 0.72 ? (k > 0.55 ? NEW : k > 0.18 ? LIGHT : MID) : up > 0.4 ? (k > 0.7 ? LIGHT : k > 0.25 ? MID : DARK) : k > 0.65 ? MID : k > 0.25 ? DARK : DEEP);
        for (const v of tri) {
          pos.push(v[0], v[1], v[2]);
          hue.push(c.r, c.g, c.b);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(hue, 3));
  g.computeVertexNormals();
  return g;
}

/** An upright panel of clipped leaves, `w` wide and `h` high, facing along z: cells of green, darker toward its foot. */
export function leafPanel(w: number, h: number, cell: number, rows: number, seed: number, lift = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w / cell)), rows);
  // Leaves are not graph paper: every corner inside the panel is pushed about in the panel's own plane, so no two facets are one shape.
  // (The panel's edges stay where they are, and it stays flat: nothing comes off the wall.)
  const at = g.getAttribute('position');
  const cw = w / Math.max(1, Math.round(w / cell));
  const ch = h / rows;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const y = at.getY(i);
    if (Math.abs(x) > w / 2 - 1e-6 || Math.abs(y) > h / 2 - 1e-6) continue;
    at.setXY(i, x + (jit(i * 3 + seed, 11) - 0.5) * cw * 0.8, y + (jit(i * 5 + seed, 12) - 0.5) * ch * 0.8);
  }
  return paintByFace(g, (x, y) => {
    const k = jit(Math.round(x * 41) + Math.round(y * 59) * 11 + seed, 7);
    const up = (y + h / 2) / h + lift;
    if (up > 0.82) return k > 0.5 ? LIGHT : MID;
    if (up > 0.4) return k > 0.74 ? LIGHT : k > 0.36 ? MID : DARK;
    return k > 0.6 ? DARK : DEEP;
  });
}

/* ── roses ────────────────────────────────────────────────────────── */

/**
 * One rose seen from in front of it, on the origin and facing along z:
 * a round of petals, a deeper ring inside it and a heart. `flat` lays it
 * face up. Three flat faces.
 */
export function roseParts(r: number, blush: boolean, at: V3, tilt: V3 = [0, 0, 0], flat = false): Part[] {
  const petal = blush ? BLUSH : CREAM;
  const heart = blush ? ROSE_HEART : CREAM_HEART;
  const make = (rad: number, n: number, lift: number): THREE.BufferGeometry => {
    const g = new THREE.CircleGeometry(rad, n);
    g.translate(0, 0, lift);
    if (flat) g.rotateX(-PI / 2);
    return g;
  };
  return [
    { g: make(r, 7, 0), p: at, r: tilt, c: petal },
    { g: make(r * 0.56, 6, 0.003), p: at, r: tilt, c: heart },
    { g: make(r * 0.24, 5, 0.006), p: at, r: tilt, c: blush ? '#f0cdc2' : '#ecdcb4' },
  ];
}
/** A rose leaf: one small pointed face, facing along z or lying flat. */
function leafPart(r: number, at: V3, turn: number, flat: boolean, c = ROSE_LEAF): Part {
  const g = new THREE.CircleGeometry(r, 4);
  g.scale(1, 0.55, 1);
  g.rotateZ(turn);
  if (flat) g.rotateX(-PI / 2);
  return { g, p: at, c };
}

/* ── the hedges that are the walls ────────────────────────────────── */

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

/** How many stretches a long wall and a short wall are set out in: one piece of topiary to each. */
export const BAYS_LONG = 10;
export const BAYS_SHORT = 5;
/** How high the hedge's rounded top rises above the wall's own top, and how high the plinth along its foot is. */
export const TOP_RISE = 0.15;
export const PLINTH_HIGH = 0.26;

export type Topiary = 'ball' | 'spiral' | 'cone' | 'tiers' | 'urn' | 'roses' | 'lowBall';
/**
 * What stands on each stretch of a wall. The two long walls are set out
 * alike, counted from the far end. The far wall's are all low: in two
 * of the game's modes captured figures are stood along it.
 */
export const LONG_TOPS: readonly Topiary[] = ['roses', 'ball', 'spiral', 'urn', 'cone', 'tiers', 'roses', 'ball', 'spiral', 'cone'];
export const FAR_TOPS: readonly Topiary[] = ['lowBall', 'roses', 'urn', 'roses', 'lowBall'];
export const NEAR_TOPS: readonly Topiary[] = ['spiral', 'roses', 'ball', 'roses', 'cone'];
/** How high each piece stands above the hedge's top. */
export const TOPIARY_HIGH: Record<Topiary, number> = { ball: 0.44, spiral: 0.56, cone: 0.56, tiers: 0.58, urn: 0.3, roses: 0.14, lowBall: 0.26 };

/** Where each stretch of a wall is: its middle along the wall, and how long it is. */
function baysOf(run: Run): { mid: number; len: number; k: number }[] {
  const from = run.long ? wallThickness : 0;
  const to = run.len - from;
  const n = run.long ? BAYS_LONG : BAYS_SHORT;
  const len = (to - from) / n;
  return Array.from({ length: n }, (_v, k) => ({ mid: from + (k + 0.5) * len, len, k }));
}

/** The shade a piece of topiary throws on the hedge it stands on: one dark round, so that the piece has a foot. */
const SHADE = '#14301d';
const shadeUnder = (r: number): Part => disc(r, SHADE, [0, 0.052, 0], 14);

/** A clipped ball of yew on a short stem, standing on the origin. */
function ballParts(r: number, seed: number): Part[] {
  return [
    shadeUnder(r * 1.12),
    { g: cyl(r * 0.2, r * 0.26, r * 0.5, 6), p: [0, r * 0.25, 0], c: WOOD_DARK },
    { g: leafy(new THREE.IcosahedronGeometry(r, 1), seed, r, r * 1.5, true), p: [0, r * 1.1, 0], s: [1, 0.94, 1] },
  ];
}
/**
 * A topiary spiral: a ribbon of yew wound up round a stem, wide at the
 * foot and coming to a tuft at the top. From above it is a swirl.
 */
function spiralParts(h: number, seed: number): Part[] {
  const parts: Part[] = [shadeUnder(0.235), { g: cyl(0.018, 0.03, h, 5), p: [0, h / 2, 0], c: WOOD_DARK }];
  const N = 13;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    const a = k * PI * 4.4 + seed;
    const out = 0.15 * (1 - k * 0.8);
    const size = 0.085 * (1 - k * 0.45);
    // Lighter as it winds up, a dark turn between two light ones: from overhead the swirl is a pinwheel with a bright middle.
    const green = k > 0.8 ? YEW_TIP : k > 0.4 ? YEW[3] : YEW[2];
    parts.push({ g: new THREE.IcosahedronGeometry(size, 0), p: [Math.cos(a) * out, 0.06 + k * (h - 0.1), Math.sin(a) * out], s: [1.25, 0.8, 1.25], r: [0, -a, 0], c: i % 3 === 1 && k < 0.8 ? YEW[0] : green, flat: true });
  }
  return parts;
}
/**
 * A clipped pyramid of yew with a ball on its point: four flat sides,
 * so that from overhead it is a square with a cross on it and each side
 * takes the light its own way. (It was a round cone until the review of
 * 14 Dec 2026, and a round cone seen from above is one more dark round.)
 */
function coneParts(h: number, seed: number): Part[] {
  const side = paintByFace(new THREE.ConeGeometry(0.24, h - 0.08, 4, 3, true), (x, y, z) => {
    const k = jit(Math.round(x * 61) + Math.round(y * 37) * 7 + Math.round(z * 53) * 13 + seed, 2);
    const up = y / (h - 0.08) + 0.5;
    return up > 0.6 ? (k > 0.5 ? YEW_TIP : YEW[3]) : up > 0.3 ? (k > 0.6 ? YEW[3] : YEW[2]) : k > 0.6 ? YEW[2] : YEW[1];
  });
  return [
    { g: lid(0.36, 0.36), p: [0, 0.052, 0], r: [0, PI / 4, 0], c: SHADE },
    { g: side, p: [0, (h - 0.08) / 2, 0], flat: true },
    { g: new THREE.IcosahedronGeometry(0.055, 0), p: [0, h - 0.06, 0], c: YEW_TIP, flat: true },
  ];
}
/** A tiered tree: three rounds of yew on one stem, each smaller than the one under it. */
function tiersParts(h: number, seed: number): Part[] {
  const parts: Part[] = [shadeUnder(0.235), { g: cyl(0.02, 0.03, h - 0.06, 5), p: [0, (h - 0.06) / 2, 0], c: WOOD_DARK }];
  const tiers: [number, number, number][] = [[0.2, 0.12, 1], [0.15, 0.31, 0], [0.1, 0.47, 0]];
  // Each round its own green, the lowest the darkest: from overhead three rings, one inside the other, and a bright middle.
  const greens: [string, string][] = [[YEW[0], YEW[1]], [YEW[2], YEW[3]], [YEW[3], YEW_TIP]];
  tiers.forEach(([r, y, detail], i) => {
    const round = paintByFace(new THREE.IcosahedronGeometry(r, detail), (px, py, pz) =>
      greens[i][jit(Math.round(px * 61) + Math.round(py * 37) * 7 + Math.round(pz * 53) * 13 + seed + i * 9, 2) > 0.5 ? 1 : 0]);
    parts.push({ g: round, p: [0, y * (h / 0.58), 0], s: [1, 0.6, 1], flat: true });
  });
  return parts;
}
/** A stone urn on a square foot, roses spilling out of it. */
function urnParts(h: number, seed: number): Part[] {
  const parts: Part[] = [
    { g: box(0.2, 0.05, 0.2), p: [0, 0.025, 0], c: STONE },
    { g: cyl(0.045, 0.07, h * 0.3, 8), p: [0, 0.05 + h * 0.15, 0], c: STONE_DARK },
    { g: cyl(0.14, 0.06, h * 0.42, 10), p: [0, 0.05 + h * 0.5, 0], c: STONE },
    { g: flatRing(0.1, 0.15, 12), p: [0, 0.052 + h * 0.71, 0], c: STONE_LIGHT },
    { g: new THREE.IcosahedronGeometry(0.11, 0), p: [0, 0.05 + h * 0.72, 0], s: [1, 0.55, 1], c: MID, flat: true },
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + seed;
    const out = i === 0 ? 0 : 0.075;
    parts.push(...roseParts(0.05, (i + Math.round(seed)) % 2 === 0, [Math.cos(a) * out, 0.05 + h * 0.72 + 0.07 - out * 0.3, Math.sin(a) * out], [0, 0, 0], true));
  }
  return parts;
}
/** A mound of climbing rose come up over the top of the hedge: leaves, and roses in cream and blush lying open to the sky. */
function roseMoundParts(len: number, seed: number): Part[] {
  const bush = (r: number, k: number) =>
    paintByFace(new THREE.IcosahedronGeometry(r, 1), (x, y, z) => {
      const pick = jit(Math.round(x * 71) + Math.round(y * 43) * 5 + Math.round(z * 59) * 11 + seed + k, 2);
      return pick > 0.66 ? '#5c8a4c' : pick > 0.3 ? ROSE_LEAF : '#3f6c3a';
    });
  const parts: Part[] = [
    { g: bush(0.15, 1), p: [-len * 0.17, 0.035, 0.01], s: [1.6, 0.5, 1.2] },
    { g: bush(0.14, 2), p: [len * 0.17, 0.035, -0.02], s: [1.6, 0.5, 1.25], r: [0, 0.7, 0] },
  ];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const s = ((i + 0.5) / N - 0.5) * len * 0.82;
    const o = (jit(seed + i, 1) - 0.5) * 0.3;
    const r = 0.05 + jit(seed + i, 2) * 0.028;
    const y = 0.1 - Math.abs(o) * 0.12;
    parts.push(...roseParts(r, (i + Math.round(seed)) % 3 !== 0, [s, y, o], [0, jit(seed + i, 3) * 3, 0], true));
    parts.push(leafPart(0.05, [s + 0.06, y - 0.012, o + 0.05], jit(seed + i, 4) * 3, true));
  }
  return parts;
}

/** One piece of topiary, standing on the origin. */
export function topiaryParts(kind: Topiary, seed: number, len = 0.9): Part[] {
  switch (kind) {
    case 'ball':
      return ballParts(0.21, seed);
    case 'lowBall':
      return [shadeUnder(0.22), { g: leafy(new THREE.IcosahedronGeometry(0.19, 1), seed, 0.1, 0.24, true), p: [0, 0.07, 0], s: [1, 0.72, 1] }];
    case 'spiral':
      return spiralParts(TOPIARY_HIGH.spiral, seed);
    case 'cone':
      return coneParts(TOPIARY_HIGH.cone, seed);
    case 'tiers':
      return tiersParts(TOPIARY_HIGH.tiers, seed);
    case 'urn':
      return urnParts(TOPIARY_HIGH.urn - 0.08, seed);
    case 'roses':
    default:
      return roseMoundParts(len, seed);
  }
}

/** How many roses climb the far hedge's face, plant by plant. */
export const CLIMBERS = 5;

/**
 * The hedges. Seen from above, which is how they are seen, each wall is
 * a clipped box hedge: a rounded, lumpy top in four greens with the
 * lighter new growth along its crown, one piece of topiary on every
 * stretch of it, and roses trailing along its outside edge. The faces a
 * player can see (the far wall's and the two long walls') are clipped
 * leaves over a plinth of stone blocks, and roses climb the far one.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top.
 */
export function hedgeWallParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const mid = (from + to) / 2;
    const L = to - from;
    const bays = baysOf(run);
    const top = WH + 0.006;
    // The rounded top.
    parts.push({ g: hedgeTop(L, T, TOP_RISE, run.id * 1000 + 7), p: on(run, mid, 0, top), r: [0, yaw, 0] });
    const tops = run.long ? LONG_TOPS : run.id === 2 ? FAR_TOPS : NEAR_TOPS;
    for (const bay of bays) {
      const q = run.id * 100 + bay.k * 7.3;
      const kind = tops[bay.k % tops.length];
      const sink = kind === 'roses' ? TOP_RISE - 0.02 : TOP_RISE - 0.05;
      // (A pyramid is clipped square to its hedge; everything round is turned any way.)
      const turn = yaw + (kind === 'roses' ? 0 : kind === 'cone' ? PI / 4 : jit(q, 4) * 3);
      parts.push(moved(topiaryParts(kind, q, bay.len), on(run, bay.mid + (kind === 'roses' ? 0 : (jit(q, 2) - 0.5) * 0.1), 0, top + sink), turn));
      // Roses trailing along the outside edge between the pieces, a cluster at every joint between two stretches.
      if (bay.k > 0) {
        const s = bay.mid - bay.len / 2;
        for (let i = 0; i < 3; i++) {
          const along = s + (i - 1) * 0.085 + (jit(q + i, 6) - 0.5) * 0.03;
          const off = T / 2 - 0.07 - i * 0.012;
          parts.push(...roseParts(0.046 + jit(q + i, 7) * 0.018, (bay.k + i + run.id) % 2 === 0, on(run, along, off, top + 0.075), [0, jit(q + i, 8) * 3, 0], true));
        }
        parts.push(leafPart(0.05, on(run, s + 0.12, T / 2 - 0.1, top + 0.068), jit(q, 9) * 3, true));
        parts.push(leafPart(0.05, on(run, s - 0.13, T / 2 - 0.09, top + 0.068), jit(q, 10) * 3, true));
      }
    }

    // The faces a player ever sees: the inner faces of the far wall and of the two long walls.
    if (run.id === 3) continue;
    const proud = (d: number) => -(T / 2 + d);
    const face = WH - PLINTH_HIGH;
    // Clipped leaves down to the plinth: fine on the far wall, which the camera looks at; coarser on the long ones, which it looks along.
    parts.push({
      g: run.long ? leafPanel(L, face, 0.3, 4, run.id * 77 + 3) : leafPanel(L, face, 0.15, 7, run.id * 77 + 3),
      p: on(run, mid, proud(0.002), PLINTH_HIGH + face / 2),
      r: [0, yaw, 0],
    });
    // The plinth: blocks of stone, a paler ledge along its top and a line of shade under the ledge.
    const BLOCK = 0.46;
    const blocks = Math.round(L / BLOCK);
    const stone = paintByFace(new THREE.PlaneGeometry(L, PLINTH_HIGH, blocks, 1), (x) => tone(STONE, Math.floor((x + L / 2) / (L / blocks) + 0.001) * 3 + run.id * 31, 0.07));
    parts.push({ g: stone, p: on(run, mid, proud(0.002), PLINTH_HIGH / 2), r: [0, yaw, 0] });
    parts.push({ g: card(L, 0.04), p: on(run, mid, proud(0.004), PLINTH_HIGH - 0.02), r: [0, yaw, 0], c: STONE_LIGHT });
    parts.push({ g: card(L, 0.022), p: on(run, mid, proud(0.004), PLINTH_HIGH - 0.052), r: [0, yaw, 0], c: STONE_DARK });
    for (let i = 1; i < blocks; i++) parts.push({ g: card(0.014, PLINTH_HIGH - 0.06), p: on(run, from + (i * L) / blocks, proud(0.004), (PLINTH_HIGH - 0.06) / 2), r: [0, yaw, 0], c: STONE_DARK });
    // Roses. On the far wall they climb: a stem up from the plinth, leaves and roses along it.
    const facing: V3 = [0, run.long ? (run.nx < 0 ? PI / 2 : -PI / 2) : 0, 0];
    if (!run.long) {
      for (let n = 0; n < CLIMBERS; n++) {
        const q = 900 + n * 13;
        const s0 = ((n + 0.5) / CLIMBERS) * L + (jit(q, 1) - 0.5) * 0.2;
        const blush = n % 2 === 0;
        let s = s0;
        let y = PLINTH_HIGH + 0.02;
        for (let i = 0; i < 7; i++) {
          const ns = s0 + (jit(q + i, 2) - 0.5) * 0.62;
          const ny = PLINTH_HIGH + 0.1 + ((i + 1) / 7) * (face - 0.16);
          // The stem, as one thin face from the last rose to this one.
          const len = Math.hypot(ns - s, ny - y);
          parts.push({ g: card(0.016, len), p: on(run, (s + ns) / 2, proud(0.004), (y + ny) / 2), r: [0, 0, -Math.atan2(ns - s, ny - y)], c: '#3f5a34' });
          s = ns;
          y = ny;
          parts.push(...roseParts(0.062 + jit(q + i, 3) * 0.03, blush ? i % 4 !== 3 : i % 4 === 3, on(run, s, proud(0.004), y), [0, 0, jit(q + i, 4) * 3]));
          parts.push(leafPart(0.055, on(run, s + 0.085, proud(0.005), y - 0.05), 0.6 + jit(q + i, 5), false));
          parts.push(leafPart(0.05, on(run, s - 0.08, proud(0.005), y + 0.035), 2.4 + jit(q + i, 6), false, '#5c8a4c'));
        }
      }
    } else {
      // On the long walls, which the camera looks along: roses in threes high on the face, where they show.
      for (const bay of bays) {
        const q = run.id * 500 + bay.k * 17;
        for (let i = 0; i < 3; i++) {
          const s = bay.mid + (i - 1) * 0.16 + (jit(q + i, 1) - 0.5) * 0.2;
          const y = WH - 0.14 - i * 0.2 - jit(q + i, 2) * 0.08;
          parts.push(...roseParts(0.062, (bay.k + i) % 2 === 0, on(run, s, proud(0.004), y), facing));
        }
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On the flat top of each, right under
  // the camera, a low clipped dome of box in a ring of stone.
  for (const side of [-1, 1]) {
    const y = WH + 0.25;
    parts.push({ g: flatRing(0.2, 0.27, 20), p: [side * CX, y + 0.006, CZ], c: STONE_LIGHT });
    parts.push({ g: leafy(new THREE.IcosahedronGeometry(0.21, 1), side * 40 + 50, 0.12, 0.3), p: [side * CX, y + 0.02, CZ], s: [1, 0.55, 1] });
  }
  return parts;
}

/** The hedges: one draw call. */
export function HedgeWalls() {
  const geo = useBuilt(() => fuse(hedgeWallParts()));
  return <Fused geo={geo} rough={0.95} />;
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the hedge under a corner piece: a pier of clipped box on a stone plinth, a stone slab on it. Its top is at WH + 0.05. */
function pier(seed: number): Part[] {
  const parts: Part[] = [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: DARK },
    { g: box(0.7, 0.05, 0.7), p: [0, WH + 0.025, 0], c: STONE },
    { g: lid(0.6, 0.6), p: [0, WH + 0.051, 0], c: STONE_LIGHT },
  ];
  // The two faces a player sees: toward the player, and toward the board on each side (one of them is hidden by the wall).
  parts.push({ g: leafPanel(0.62, WH - PLINTH_HIGH, 0.16, 6, seed), p: [0, PLINTH_HIGH + (WH - PLINTH_HIGH) / 2, 0.314] });
  parts.push({ g: card(0.64, PLINTH_HIGH), p: [0, PLINTH_HIGH / 2, 0.316], c: STONE });
  parts.push({ g: card(0.64, 0.04), p: [0, PLINTH_HIGH - 0.02, 0.318], c: STONE_LIGHT });
  return parts;
}

/** How far the peacock's tail is leaned back from upright, in radians, and how long its feathers are. */
export const TAIL = { lean: 0.86, reach: 0.44, eyes: 7 } as const;

/**
 * The topiary peacock, on the far left corner: a bird clipped out of
 * box, standing on a clipped drum and facing the player: a round body,
 * a long neck, a small head with a crest of three sprigs and a beak,
 * and behind it its tail, fanned and leaned well back so that the
 * camera overhead looks at the face of it: rings of darker and lighter
 * green, a scalloped edge, and a rose for the eye of every feather.
 */
export function peacockParts(): Part[] {
  const base = WH + 0.05;
  const parts: Part[] = [...pier(11)];
  // The drum it stands on.
  parts.push({ g: leafy(new THREE.CylinderGeometry(0.27, 0.3, 0.13, 12, 1), 5, 0.065, 0.2), p: [0, base + 0.065, 0] });
  parts.push({ g: leafy(new THREE.CircleGeometry(0.27, 12), 9, 0, 1), p: [0, base + 0.131, 0], r: [-PI / 2, 0, 0] });
  const bird: Part[] = [];
  // The tail: a fan of rings, built upright and facing +z, then leaned back.
  const fan: Part[] = [];
  const rings: [number, number, string, string][] = [
    [0.1, 0.2, DARK, DEEP],
    [0.2, 0.3, MID, DARK],
    [0.3, 0.38, LIGHT, MID],
    [0.38, TAIL.reach, MID, LIGHT],
  ];
  rings.forEach(([r0, r1, a, b], i) => {
    fan.push({ g: paintByFace(new THREE.RingGeometry(r0, r1, 14, 1, 0, PI), (x, y) => (jit(Math.round(x * 40) + Math.round(y * 40) * 9 + i, 3) > 0.5 ? a : b)), p: [0, 0, i * 0.001] });
  });
  for (let i = 0; i < TAIL.eyes; i++) {
    const a = ((i + 0.5) / TAIL.eyes) * PI;
    const dir: V3 = [Math.cos(a), Math.sin(a), 0];
    // The scallop at the end of the feather, the shaft of it, and its eye: a blush rose in a cream round.
    fan.push({ g: new THREE.CircleGeometry(0.082, 9), p: [dir[0] * TAIL.reach, dir[1] * TAIL.reach, 0.002], c: i % 2 ? LIGHT : NEW });
    fan.push({ g: card(0.014, TAIL.reach - 0.12), p: [dir[0] * (TAIL.reach / 2 + 0.05), dir[1] * (TAIL.reach / 2 + 0.05), 0.005], r: [0, 0, a - PI / 2], c: DEEP });
    fan.push({ g: new THREE.CircleGeometry(0.06, 9), p: [dir[0] * (TAIL.reach - 0.03), dir[1] * (TAIL.reach - 0.03), 0.007], c: CREAM });
    fan.push({ g: new THREE.CircleGeometry(0.034, 7), p: [dir[0] * (TAIL.reach - 0.03), dir[1] * (TAIL.reach - 0.03), 0.01], c: ROSE_HEART });
  }
  const tail = fuse(fan);
  tail.rotateX(-TAIL.lean);
  tail.translate(0, 0.2, -0.06);
  bird.push({ g: tail });
  // The body, the neck and the head.
  bird.push({ g: leafy(new THREE.IcosahedronGeometry(0.17, 1), 21, 0.1, 0.25, true), p: [0, 0.3, 0.06], s: [0.92, 0.88, 1.3] });
  bird.push({ ...rod([0, 0.37, 0.2], [0, 0.63, 0.31], 0.062, YEW[2], 0.04, 6), flat: true });
  bird.push({ g: new THREE.IcosahedronGeometry(0.07, 1), p: [0, 0.67, 0.33], s: [1, 0.95, 1.15], c: YEW[3], flat: true });
  bird.push({ g: cone(0.026, 0.085, 5), p: [0, 0.665, 0.44], r: [PI / 2, 0, 0], c: '#c9a24a' });
  for (const s of [-1, 1]) bird.push({ g: ball(0.014, 5, 4), p: [s * 0.045, 0.7, 0.37], c: '#1f2a22' });
  for (let i = -1; i <= 1; i++) {
    bird.push(rod([0, 0.72, 0.3], [i * 0.05, 0.84, 0.27], 0.007, DEEP, 0.007, 4));
    bird.push({ g: new THREE.IcosahedronGeometry(0.026, 0), p: [i * 0.05, 0.85, 0.27], c: NEW, flat: true });
  }
  parts.push(moved(bird, [0, base + 0.02, 0.0], 0.3));
  return parts;
}

function Peacock() {
  const geo = useBuilt(() => fuse(peacockParts()));
  return <Fused geo={geo} rough={0.95} />;
}

/**
 * The urn fountain, on the far right corner, without its water: a round
 * stone basin on the pier, a pedestal standing in the middle of it and
 * a wide urn on the pedestal, a rose or two fallen on the basin's rim.
 * (The water in the basin and the water spilling from the urn are their
 * own pieces, below, because they move.)
 */
export function fountainParts(): Part[] {
  const base = WH + 0.05;
  const R = FOUNTAIN.basin;
  const rim = WH + FOUNTAIN.water + 0.03;
  const lip = WH + FOUNTAIN.lip;
  const parts: Part[] = [...pier(23)];
  // The basin: its wall outside, the dark of its inside, its rim.
  parts.push({ g: paintByFace(new THREE.CylinderGeometry(R, R * 0.94, rim - base, 18, 1, true), (x, _y, z) => tone(STONE, Math.round(Math.atan2(z, x) * 3) + 40, 0.06)), p: [0, (base + rim) / 2, 0] });
  parts.push({ g: flatRing(R - 0.06, R, 18), p: [0, rim, 0], c: STONE_LIGHT });
  parts.push({ g: new THREE.CylinderGeometry(R - 0.06, R - 0.06, 0.05, 18, 1, true), p: [0, rim - 0.025, 0], c: STONE_DARK });
  // The pedestal and the urn.
  parts.push({ g: cyl(0.1, 0.12, 0.05, 10), p: [0, WH + FOUNTAIN.water + 0.0, 0], c: STONE_DARK });
  parts.push({ g: cyl(0.045, 0.075, lip - 0.14 - (WH + FOUNTAIN.water), 8), p: [0, (lip - 0.14 + WH + FOUNTAIN.water) / 2, 0], c: STONE });
  parts.push({ g: cyl(FOUNTAIN.urn + 0.02, 0.05, 0.13, 12), p: [0, lip - 0.075, 0], c: STONE });
  parts.push({ g: flatRing(FOUNTAIN.urn - 0.02, FOUNTAIN.urn + 0.025, 14), p: [0, lip - 0.008, 0], c: STONE_LIGHT });
  // The water standing in the urn, brimming, and the bubble of the jet in the middle of it.
  parts.push(disc(FOUNTAIN.urn - 0.02, WATER, [0, lip - 0.012, 0], 14));
  parts.push({ g: ball(0.035, 8, 5), p: [0, lip + 0.0, 0], s: [1, 0.7, 1], c: '#d5edf0' });
  // Two roses fallen on the rim.
  parts.push(...roseParts(0.045, true, [R - 0.03, rim + 0.004, 0.1], [0, 0.4, 0], true));
  parts.push(...roseParts(0.04, false, [-0.12, rim + 0.004, R - 0.035], [0, 1.4, 0], true));
  return parts;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3();

/**
 * The water spilling from the urn: six streams of drops, each drop
 * swelling out of the urn's lip, falling out and down into the basin
 * and thinning away into it. One instanced mesh; nothing appears or
 * goes in a frame.
 */
function Spill() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      Q.identity();
      for (let s = 0; s < STREAMS; s++) {
        const a = (s / STREAMS) * PI * 2 + 0.3;
        for (let j = 0; j < DROPS; j++) {
          const k = dropAt(t, s, j);
          const out = dropOut(k);
          V.set(Math.cos(a) * out, WH + FOUNTAIN.water + dropHigh(k), Math.sin(a) * out);
          const size = Math.max(0.0001, Math.sin(Math.min(1, k * 1.15) * PI) ** 0.6);
          S.set(0.022 * size, 0.034 * size, 0.022 * size);
          mesh.setMatrixAt(s * DROPS + j, M.compose(V, Q, S));
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, STREAMS * DROPS]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 4]} />
      <meshBasicMaterial color="#d3ecf0" />
    </instancedMesh>
  );
}

/** What the water in the fountain's basin is: shallow over pale stone. */
export const BASIN_WATER = { shallow: '#8ecbd2', deep: '#4f97a6', foam: '#eef9fa', opacity: 1 } as const;

function UrnFountain() {
  const geo = useBuilt(() => fuse(fountainParts()));
  const d = (FOUNTAIN.basin - 0.06) * 2;
  return (
    <group>
      <Fused geo={geo} rough={0.85} />
      <WaterSurface look={BASIN_WATER} shape="round" size={[d, d]} flow={[0.07, 0.05]} position={[0, WH + FOUNTAIN.water, 0]} />
      <Spill />
    </group>
  );
}

/** The far corners: the topiary peacock on the left, the urn fountain on the right. */
export function HedgemazeCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <Peacock /> : <UrnFountain />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const POST_IN = 0.36;
const POST_FORE = 0.3;

/** The gardener's sun hat, seen from straight above: a wide straw brim, a round crown, a blush ribbon round it with its two ends. */
export function sunHatParts(r = 0.25): Part[] {
  const parts: Part[] = [
    disc(r, STRAW, [0, 0.012, 0], 20),
    { g: flatRing(r * 0.86, r, 20), p: [0, 0.014, 0], c: '#c9b070' },
    { g: flatRing(r * 0.52, r * 0.6, 18), p: [0, 0.016, 0], c: BLUSH },
    { g: new THREE.SphereGeometry(r * 0.5, 12, 5, 0, PI * 2, 0, PI / 2), p: [0, 0.014, 0], s: [1, 0.62, 1], c: '#e3cf95' },
  ];
  // The weave: a few rings, a shade apart.
  parts.push({ g: flatRing(r * 0.68, r * 0.71, 20), p: [0, 0.015, 0], c: '#c9b070' });
  for (const s of [-1, 1]) parts.push({ g: lid(0.05, 0.13), p: [r * 0.58 + 0.02, 0.017, s * 0.03], r: [0, s * 0.35 + PI / 2, 0], c: BLUSH });
  return parts;
}
/** A trug, the shallow garden basket, seen from straight above: its boards, its handle over the middle, cut roses laid in it and the secateurs beside them. */
export function trugParts(): Part[] {
  const parts: Part[] = [
    { g: box(0.56, 0.03, 0.3), p: [0, 0.015, 0], c: WOOD },
  ];
  for (let i = 0; i < 4; i++) parts.push({ g: lid(0.125, 0.28), p: [-0.2 + i * 0.134, 0.032, 0], c: tone('#b48f66', i * 3, 0.07) });
  for (const s of [-1, 1]) parts.push({ g: lid(0.56, 0.026), p: [0, 0.034, s * 0.15], c: WOOD_DARK });
  parts.push({ g: lid(0.04, 0.34), p: [0.0, 0.07, 0], c: WOOD_DARK });
  // The roses: stems laid side by side, their heads together at one end.
  for (let i = 0; i < 5; i++) {
    const z = -0.09 + i * 0.045;
    parts.push({ g: lid(0.26, 0.012), p: [0.02, 0.04, z], r: [0, (i - 2) * 0.06, 0], c: ROSE_LEAF });
    parts.push(...roseParts(0.042, i % 2 === 0, [-0.15 - (i % 2) * 0.035, 0.05 + i * 0.001, z + (i - 2) * 0.012], [0, i, 0], true));
    parts.push(leafPart(0.04, [0.0 + i * 0.02, 0.043, z + 0.02], i * 1.3, true));
  }
  // The secateurs: two steel blades, two blush handles.
  parts.push({ g: lid(0.1, 0.02), p: [0.2, 0.042, 0.02], r: [0, 0.5, 0], c: '#c9d0d2' });
  parts.push({ g: lid(0.09, 0.018), p: [0.2, 0.043, -0.035], r: [0, -0.4, 0], c: BLUSH });
  parts.push({ g: lid(0.09, 0.018), p: [0.2, 0.043, -0.07], r: [0, -0.1, 0], c: BLUSH });
  return parts;
}

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: the gardener's sun hat
 * on the left, a trug of cut roses on the right. Carried on a bracket
 * in toward the board, because the posts stand at the very edge of what
 * a phone shows.
 */
export function HedgeShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const geo = useBuilt(() => {
    const piece = fuse(left ? [disc(0.27, STONE, [0, 0.004, 0], 20), ...sunHatParts()] : trugParts());
    const dx = left ? POST_IN : -POST_IN;
    piece.translate(dx, 1.3, POST_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, POST_FORE], 0.03, IRON, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: STONE },
      { g: ball(0.05, 8, 6), p: [0, 1.46, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.8} />;
}

/* ── the maze outside the walls ───────────────────────────────────── */

/**
 * One hedge of the maze, standing on the ground it is given: a bed of
 * dark earth under it, four clipped faces and a rounded top with the
 * new growth on it. `fine` is false for the hedges only the widest
 * phones show.
 */
export function mazeHedgeParts(run: HedgeRun, seed: number, fine: boolean): Part[] {
  const [x0, x1, z0, z1] = run;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const alongZ = d > w;
  const len = alongZ ? d : w;
  const wide = alongZ ? w : d;
  const rise = 0.09;
  const high = HEDGE_HIGH - rise;
  const parts: Part[] = [{ g: lid(w + 0.1, d + 0.1), p: [cx, 0.004, cz], c: SOIL }];
  parts.push({ g: hedgeTop(len, wide, rise, seed, fine ? 0.15 : 0.4, fine ? 4 : 2), p: [cx, high, cz], r: [0, alongZ ? -PI / 2 : 0, 0] });
  const cell = fine ? 0.24 : 0.5;
  // The faces toward the player and away, and the two toward each side.
  parts.push({ g: leafPanel(w, high, cell, 2, seed + 1, 0.1), p: [cx, high / 2, z1] });
  parts.push({ g: leafPanel(w, high, cell, 2, seed + 2, 0.1), p: [cx, high / 2, z0] });
  parts.push({ g: leafPanel(d, high, cell, 2, seed + 3, 0.1), p: [x0, high / 2, cz], r: [0, PI / 2, 0] });
  parts.push({ g: leafPanel(d, high, cell, 2, seed + 4, 0.1), p: [x1, high / 2, cz], r: [0, PI / 2, 0] });
  return parts;
}

/** Three lily pads and a flower for the round pond by the pads: where each lies from the pond's middle, and how big. */
export const POND_PADS: readonly (readonly [number, number, number])[] = [
  [0.32, -0.42, 0.2],
  [-0.38, -0.2, 0.15],
  [0.05, 0.3, 0.17],
  [0.62, 0.1, 0.11],
];

/**
 * The rabbit's run under the board's near hedge, where the rabbit goes
 * in and comes out (hedgemazePlace.ts): a scrape of bare earth on the
 * gravel at the hedge's foot, darker toward the hedge, and the dark of
 * the gap under the leaves on the hedge's own face. How wide the scrape
 * is, and how far out onto the gravel it comes.
 */
export const RUN_SCRAPE = { wide: 0.5, out: 0.2 } as const;
export function rabbitRunParts(): Part[] {
  const half = (r: number, c: string, y: number): Part => {
    // Half a round, its straight side along the hedge's foot.
    const g = new THREE.CircleGeometry(r, 12, 0, PI);
    g.rotateX(PI / 2);
    return { g, p: [RABBIT.burrowX, y, OUT_Z], s: [1, 1, RUN_SCRAPE.out / (RUN_SCRAPE.wide / 2)], c };
  };
  const gap = new THREE.CircleGeometry(0.17, 10, 0, PI);
  return [
    half(RUN_SCRAPE.wide / 2, SOIL, 0.005),
    half(RUN_SCRAPE.wide / 2 - 0.08, '#3b2d22', 0.007),
    { g: gap, p: [RABBIT.burrowX, 0, OUT_Z + 0.004], s: [1, 0.8, 1], c: '#16261b' },
  ];
}

/** Everything of the maze that stands still outside the walls and is not a prop: its hedges, the rabbit's run, and the lily pads on the pond. */
export function mazeParts(): Part[] {
  const parts: Part[] = [...rabbitRunParts()];
  HEDGES.forEach((run, i) => {
    const fine = Math.min(Math.abs(run[0]), Math.abs(run[1])) < OUTER_X + 0.3;
    parts.push(...mazeHedgeParts(run, i * 37 + 5, fine));
  });
  // The pond: pads with a notch out of each, one in flower.
  POND_PADS.forEach(([x, z, r], i) => {
    const g = new THREE.CircleGeometry(r, 12, i * 1.9, PI * 2 - 0.6);
    g.rotateX(-PI / 2);
    parts.push({ g, p: [RETREAT_POOL[0] + x, 0.2 - GROUND, RETREAT_POOL[1] + z], c: i % 2 ? '#5b9450' : '#4c8446' });
  });
  parts.push(...roseParts(0.06, true, [RETREAT_POOL[0] + POND_PADS[0][0] + 0.03, 0.212 - GROUND, RETREAT_POOL[1] + POND_PADS[0][1]], [0, 0.5, 0], true));
  return parts;
}

/** The maze outside the walls: one draw call. */
export function MazeGrounds() {
  const geo = useBuilt(() => {
    const g = fuse(mazeParts());
    g.translate(0, GROUND, 0);
    return g;
  });
  return <Fused geo={geo} rough={0.95} />;
}

/* ── what stands about the garden ─────────────────────────────────── */

/** Props are mounted on the tray's own zero (ThemedArena.tsx); the ground is a hand lower. This stands a piece on the ground. */
function grounded(parts: Part[]): THREE.BufferGeometry {
  const g = fuse(parts);
  g.translate(0, GROUND, 0);
  return g;
}

/**
 * The gate arch: two posts of dark iron each side, two hoops over the
 * top with rungs between, a low gate of iron bars standing ajar under
 * it, and a rose grown right over it in cream and blush. Faces the
 * player.
 */
export function gateArchParts(): Part[] {
  const parts: Part[] = [];
  const HALF = 0.5;
  const POST = 0.62;
  for (const z of [-0.11, 0.11]) {
    for (const s of [-1, 1]) parts.push({ g: box(0.045, POST, 0.045), p: [s * HALF, POST / 2, z], c: IRON });
    parts.push({ g: new THREE.TorusGeometry(HALF, 0.024, 4, 12, PI), p: [0, POST, z], c: IRON });
  }
  // Rungs over the top, and the rose on them: leaves, then roses.
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * PI;
    const x = Math.cos(a) * HALF;
    const y = POST + Math.sin(a) * HALF;
    parts.push({ g: box(0.02, 0.02, 0.24), p: [x, y, 0], c: IRON });
    parts.push({ g: new THREE.IcosahedronGeometry(0.1, 0), p: [x * 1.03, y + 0.02, (jit(i, 1) - 0.5) * 0.08], s: [1.2, 0.8, 1.5], c: i % 2 ? ROSE_LEAF : '#457540', flat: true });
    for (let j = 0; j < 2; j++) {
      const lean = a - PI / 2;
      parts.push(...roseParts(0.062, (i + j) % 2 === 0, [x * 1.06 + (j - 0.5) * 0.03, y + 0.085 * Math.sin(a) + 0.02, (j - 0.5) * 0.17 + 0.04], [-0.9, 0, lean * 0.6]));
    }
  }
  // The rose's two stems up the posts, and a rose or two on the way.
  for (const s of [-1, 1]) {
    parts.push({ g: new THREE.IcosahedronGeometry(0.09, 0), p: [s * (HALF + 0.02), 0.3, 0.05], s: [0.9, 2.4, 1.1], c: ROSE_LEAF, flat: true });
    parts.push(...roseParts(0.055, s > 0, [s * (HALF + 0.03), 0.42, 0.14], [-0.5, 0, 0]));
    parts.push(...roseParts(0.05, s < 0, [s * (HALF + 0.01), 0.18, 0.14], [-0.5, 0, 0]));
  }
  // The gate: two leaves of bars, one swung open.
  const leaf = (open: number, side: number): Part => {
    const bars: Part[] = [{ g: box(0.44, 0.025, 0.02), p: [0.22, 0.36, 0], c: IRON }, { g: box(0.44, 0.025, 0.02), p: [0.22, 0.08, 0], c: IRON }];
    for (let i = 0; i < 5; i++) bars.push({ g: box(0.02, 0.36 + Math.sin((i / 4) * PI) * 0.07, 0.02), p: [0.04 + i * 0.09, 0.2 + Math.sin((i / 4) * PI) * 0.035, 0], c: IRON });
    const g = fuse(bars);
    if (side < 0) g.scale(-1, 1, 1);
    g.rotateY(open);
    g.translate(-side * (HALF - 0.03), 0, 0.0);
    return { g };
  };
  parts.push(leaf(0.0, 1), leaf(1.0, -1));
  return parts;
}

export function GateArch() {
  const geo = useBuilt(() => grounded(gateArchParts()));
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * A garden bench facing +z: slats of weathered teak for a seat and a
 * back, arms, and somebody's things left on it: a sun hat, or a basket
 * with a cloth over it.
 */
export function benchParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.05, 0.22, 0.3), p: [s * 0.38, 0.11, 0], c: WOOD_DARK });
    parts.push({ g: box(0.06, 0.03, 0.32), p: [s * 0.38, 0.34, 0.0], c: WOOD });
    parts.push({ g: box(0.045, 0.14, 0.045), p: [s * 0.38, 0.27, 0.12], c: WOOD_DARK });
  }
  for (let i = 0; i < 3; i++) parts.push({ g: box(0.8, 0.024, 0.08), p: [0, 0.232, -0.09 + i * 0.095], c: tone(WOOD, seed + i, 0.06) });
  for (let i = 0; i < 3; i++) parts.push({ g: box(0.8, 0.06, 0.02), p: [0, 0.3 + i * 0.085, -0.15 - i * 0.03], r: [-0.33, 0, 0], c: tone(WOOD, seed + i + 4, 0.06) });
  if (jit(seed, 1) > 0.5) parts.push(moved(sunHatParts(0.15), [-0.16, 0.245, 0.0], 0.6));
  else {
    parts.push({ g: cyl(0.11, 0.09, 0.09, 10), p: [0.18, 0.29, 0.0], c: '#c2a273' });
    parts.push(disc(0.105, CREAM, [0.18, 0.336, 0], 10));
    parts.push({ g: new THREE.TorusGeometry(0.1, 0.012, 4, 8, PI), p: [0.18, 0.33, 0], c: WOOD_DARK });
  }
  return parts;
}

export function GardenBench({ seed, out = 1, across = false }: { seed: number; out?: number; across?: boolean }) {
  const geo = useBuilt(() => {
    const g = fuse(benchParts(seed));
    // Beside the board a bench faces it; beyond the gazebo it faces the player.
    if (!across) g.rotateY(out * (PI / 2));
    g.translate(0, GROUND, 0);
    return g;
  }, [seed, out, across]);
  return <Fused geo={geo} rough={0.85} />;
}

/**
 * The gardener's wheelbarrow, standing along the corridor with its
 * wheel toward the far end: a sage tray heaped with hedge clippings, a
 * dark wheel, two wooden handles and two legs, a rake laid across it.
 */
export function wheelbarrowParts(): Part[] {
  const TRAY = '#6f978a';
  const parts: Part[] = [
    disc(0.3, '#9c8a68', [0, 0.004, 0.02], 12),
    { g: box(0.34, 0.03, 0.46), p: [0, 0.2, 0], c: '#5c8176' },
    { g: box(0.36, 0.13, 0.03), p: [0, 0.27, -0.23], r: [0.35, 0, 0], c: TRAY },
    { g: box(0.36, 0.13, 0.03), p: [0, 0.27, 0.23], r: [-0.2, 0, 0], c: TRAY },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.03, 0.13, 0.48), p: [s * 0.18, 0.27, 0], r: [0, 0, -s * 0.2], c: TRAY });
    // A handle from under the tray back to the gardener's hands, and a leg.
    parts.push(rod([s * 0.14, 0.17, -0.3], [s * 0.19, 0.3, 0.56], 0.018, WOOD, 0.018, 5));
    parts.push(rod([s * 0.16, 0.18, 0.2], [s * 0.17, 0.0, 0.26], 0.014, IRON, 0.014, 4));
  }
  parts.push({ g: cyl(0.12, 0.12, 0.05, 12), p: [0, 0.12, -0.36], r: [0, 0, PI / 2], c: '#34393a' });
  parts.push({ g: cyl(0.05, 0.05, 0.056, 8), p: [0, 0.12, -0.36], r: [0, 0, PI / 2], c: STONE_LIGHT });
  // The clippings, heaped: three lumps of new green.
  parts.push({ g: leafy(new THREE.IcosahedronGeometry(0.17, 1), 3, 0.08, 0.2), p: [0, 0.31, 0.0], s: [0.95, 0.6, 1.25] });
  parts.push({ g: new THREE.IcosahedronGeometry(0.09, 0), p: [0.06, 0.37, -0.1], c: NEW, flat: true });
  parts.push({ g: new THREE.IcosahedronGeometry(0.08, 0), p: [-0.06, 0.38, 0.09], c: LIGHT, flat: true });
  // The rake, laid across the heap: a long handle and a head of tines.
  parts.push(rod([-0.34, 0.39, 0.3], [0.26, 0.42, -0.14], 0.012, '#c9ab7c', 0.012, 4));
  parts.push({ g: box(0.16, 0.014, 0.03), p: [0.28, 0.42, -0.155], r: [0, 0.94, 0], c: IRON });
  return parts;
}

export function Wheelbarrow() {
  const geo = useBuilt(() => grounded(wheelbarrowParts()));
  return <Fused geo={geo} rough={0.8} />;
}

/** A stone urn on a square plinth, roses and trailing leaves in it. */
export function stoneUrnParts(seed: number): Part[] {
  const parts: Part[] = [
    { g: box(0.3, 0.06, 0.3), p: [0, 0.03, 0], c: STONE_DARK },
    { g: box(0.24, 0.26, 0.24), p: [0, 0.19, 0], c: STONE },
    { g: box(0.3, 0.04, 0.3), p: [0, 0.34, 0], c: STONE_LIGHT },
  ];
  parts.push(moved(urnParts(0.3, seed), [0, 0.36, 0], 0, 1.15));
  return parts;
}

export function StoneUrn({ seed }: { seed: number }) {
  const geo = useBuilt(() => grounded(stoneUrnParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.85} />;
}

/** How high the middle of the clipped ball in the tub is, and how big the ball: the gardener's shears reach for it. */
export const TUB_BALL = { y: 0.62, r: 0.25 } as const;

/**
 * A big terracotta pot with a ball of box clipped in it: the pot, a
 * rolled rim, dark earth, a short stem and the ball, with one tuft of
 * new growth still standing out of it where the shears have not been.
 */
export function topiaryTubParts(seed: number): Part[] {
  return [
    disc(0.27, '#9c8a68', [0.02, 0.004, 0.02], 12),
    { g: cyl(0.21, 0.15, 0.27, 12), p: [0, 0.135, 0], c: TERRACOTTA },
    { g: hoop(0.21, 0.022, 14, 5), p: [0, 0.27, 0], c: TERRACOTTA_LIGHT },
    disc(0.19, SOIL, [0, 0.262, 0], 12),
    { g: cyl(0.022, 0.03, 0.14, 5), p: [0, 0.33, 0], c: WOOD_DARK },
    { g: leafy(new THREE.IcosahedronGeometry(TUB_BALL.r, 1), seed, TUB_BALL.r * 0.5, TUB_BALL.r * 1.4), p: [0, TUB_BALL.y, 0] },
    { g: new THREE.IcosahedronGeometry(0.07, 0), p: [0.13, TUB_BALL.y + 0.17, 0.1], c: NEW, flat: true },
  ];
}

export function TopiaryTub({ seed }: { seed: number }) {
  const geo = useBuilt(() => grounded(topiaryTubParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.9} />;
}

/** A half barrel with a rose bush in it, in full flower: cream and blush roses open to the sky. */
export function roseTubParts(seed: number): Part[] {
  const parts: Part[] = [
    disc(0.27, '#9c8a68', [0.02, 0.004, 0.02], 12),
    { g: paintByFace(new THREE.CylinderGeometry(0.21, 0.18, 0.22, 12, 1), (x, y, z) => (y > 0.1 ? SOIL : tone(WOOD, Math.round(Math.atan2(z, x) * 2) + seed, 0.08))), p: [0, 0.11, 0] },
    { g: hoop(0.208, 0.012, 14, 4), p: [0, 0.17, 0], c: IRON },
    { g: hoop(0.19, 0.012, 14, 4), p: [0, 0.06, 0], c: IRON },
    { g: new THREE.IcosahedronGeometry(0.22, 1), p: [0, 0.36, 0], s: [1, 0.72, 1], c: ROSE_LEAF, flat: true },
    { g: new THREE.IcosahedronGeometry(0.13, 0), p: [0.1, 0.42, -0.08], c: '#457540', flat: true },
  ];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + seed;
    const out = i < 3 ? 0.06 : 0.16;
    parts.push(...roseParts(0.055 + jit(seed + i, 1) * 0.02, i % 2 === 0, [Math.cos(a) * out, 0.535 - out * 0.45, Math.sin(a) * out], [0, a, 0], true));
  }
  return parts;
}

export function RoseTub({ seed }: { seed: number }) {
  const geo = useBuilt(() => grounded(roseTubParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.9} />;
}

/**
 * The bird bath: a round stone foot, a stem, a wide shallow bowl with
 * water in it and two rings going out across the water, and a small
 * blue-grey bird on the rim.
 */
export function birdBathParts(): Part[] {
  const parts: Part[] = [
    disc(0.26, '#9c8a68', [0.02, 0.004, 0.02], 12),
    { g: cyl(0.14, 0.16, 0.05, 10), p: [0, 0.025, 0], c: STONE_DARK },
    { g: cyl(0.05, 0.075, 0.34, 8), p: [0, 0.2, 0], c: STONE },
    { g: cyl(0.23, 0.1, 0.07, 14), p: [0, 0.4, 0], c: STONE },
    { g: flatRing(0.19, 0.23, 16), p: [0, 0.436, 0], c: STONE_LIGHT },
    disc(0.19, WATER, [0, 0.43, 0], 16),
    { g: flatRing(0.1, 0.115, 14), p: [0.02, 0.432, 0.01], c: '#c6e4e8' },
    { g: flatRing(0.045, 0.058, 10), p: [0.02, 0.433, 0.01], c: '#d7eef0' },
  ];
  // The bird, on the rim, looking in.
  const BIRD = '#7f93ad';
  parts.push({ g: ball(0.5, 8, 6), p: [-0.19, 0.475, 0.06], s: [0.075, 0.07, 0.11], r: [0, 1.2, 0], c: BIRD });
  parts.push({ g: ball(0.034, 7, 5), p: [-0.15, 0.51, 0.045], c: '#93a6bd' });
  parts.push({ g: cone(0.012, 0.035, 4), p: [-0.118, 0.508, 0.035], r: [0, 0, -PI / 2], c: '#c9a24a' });
  parts.push({ g: lid(0.09, 0.04), p: [-0.25, 0.49, 0.085], r: [0, 1.2, 0.3], c: '#667a94' });
  return parts;
}

export function BirdBath() {
  const geo = useBuilt(() => grounded(birdBathParts()));
  return <Fused geo={geo} rough={0.8} />;
}
