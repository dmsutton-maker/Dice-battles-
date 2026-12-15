import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { BIRD, BUCKET, GROUND, HOUSE, jit, SQUIRREL, SWING, swingAngle, swingTwist, TABLE } from './treehousePlace';
import { ARENA_THEMES } from './themeData';
import type { ArenaTheme } from './themeData';

/*
  The Treehouse's own pieces (coin shop, built 14 Dec 2026): the railing
  of mismatched painted planks round the deck with its rope hand rail,
  the crown of the oak outside it (boughs, and leaves in clumps over
  them), the lookout hut on one far corner and the crow's nest on the
  other, the bird table on each of the retreat's posts, and what hangs
  and stands in the tree: a tire swing, nests, bird houses, a basket of
  acorns and the rope bridge. The squirrel, the bucket, the bluebird and
  the falling leaves are the life's (treehouseLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a leaf is a lobed blade lying nearly flat, a nest is a
  ring with eggs in it, a bird house is its roof, a swing is a tire.

  Everything that stands still is fused into one geometry per piece with
  its colours on the vertices, so a piece is one draw call; the leaves
  of the crown are ONE instanced mesh and the bulbs of the string lights
  another. Placed from a hash of where it stands, never Math.random, so
  the board is the same every round.

  Colours: honey and bark browns, hemp, leaf greens a good deal darker
  and yellower than the Green face, and the children's paint: a dusty
  teal, a barn red browner than the Red face, butter, cream, sage and a
  faded sky blue. No lettering anywhere.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_X = halfW + wallThickness;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const T = wallThickness;

export const WOODS = ['#b98a54', '#a87a48', '#c79a62', '#9c6f40'] as const;
export const BARK = '#6e4d32';
export const BARK_LIT = '#8a6645';
export const HEMP = '#d9c48f';
export const TEAL = '#5a8f8a';
export const BARN = '#b5564a';
export const BUTTER = '#e2bd5a';
export const CREAM = '#efe3c2';
export const SAGE = '#8fae7a';
export const SKY = '#8fb4d4';
export const PAINTS = [TEAL, CREAM, BARN, BUTTER, SAGE, SKY] as const;
/** The greens of the oak's leaves, darkest first; the last is a new leaf. */
export const LEAVES = ['#2f6b34', '#3f8038', '#4f9440', '#69a84a', '#86b552', '#b3c058'] as const;
const TIN = '#b9c0c9';
const BRASS = '#c9a24a';

const tmpColor = new THREE.Color();
const tmpColor2 = new THREE.Color();
/** A colour a shade lighter or darker, by a hash: no two boards are quite alike. */
export function tone(hex: string, seed: number, spread = 0.07): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}
/** One colour part of the way to another. */
function blend(a: string, b: string, t: number): string {
  return `#${tmpColor.set(a).lerp(tmpColor2.set(b), t).getHexString()}`;
}
const wood = (seed: number) => tone(WOODS[Math.floor(jit(seed, 5) * WOODS.length)], seed, 0.05);
const paint = (seed: number) => tone(PAINTS[Math.floor(jit(seed, 7) * PAINTS.length)], seed, 0.05);

function Fused({ geo, rough = 0.8 }: { geo: THREE.BufferGeometry; rough?: number }) {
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

/* ── an oak leaf ──────────────────────────────────────────────────── */

/** The outline of an oak leaf down one side: how far along (stalk -0.5, tip 0.5) and how wide. Lobes, and the bays between. */
const LOBES: readonly (readonly [number, number])[] = [
  [-0.36, 0.1], [-0.25, 0.2], [-0.15, 0.12], [-0.03, 0.27], [0.08, 0.15], [0.2, 0.25], [0.3, 0.12], [0.39, 0.16],
];

/**
 * One oak leaf, a unit long, lying along +z with its stalk at the
 * origin's -0.5 and folded a little along its midrib, so that its two
 * halves catch the light differently and the rib reads as a line.
 * `tint` paints it; the rib is left a shade paler than the edge.
 */
export function leafGeometry(tint = '#ffffff'): THREE.BufferGeometry {
  const pos: number[] = [];
  const hue: number[] = [];
  const base = new THREE.Color(tint);
  const FOLD = 0.34;
  const put = (x: number, z: number, edge: boolean) => {
    pos.push(x, Math.abs(x) * FOLD, z);
    const k = edge ? 0.8 : 1.06;
    hue.push(base.r * k, base.g * k, base.b * k);
  };
  for (const side of [-1, 1]) {
    const rib: [number, number][] = [[-0.5, 0], ...LOBES.map(([z]) => [z, 0] as [number, number]), [0.5, 0]];
    const edge: [number, number][] = [[-0.5, 0], ...LOBES.map(([z, w]) => [z, w * side] as [number, number]), [0.5, 0]];
    for (let i = 0; i + 1 < rib.length; i++) {
      const quad: [number, number, boolean][] = [
        [rib[i][1], rib[i][0], false],
        [edge[i][1], edge[i][0], true],
        [edge[i + 1][1], edge[i + 1][0], true],
        [rib[i + 1][1], rib[i + 1][0], false],
      ];
      // Wound so that both halves face up.
      const order = side < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const k of order) put(quad[k][0], quad[k][1], quad[k][2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hue), 3));
  g.computeVertexNormals();
  return g;
}

/** A sprig: a twig with a few oak leaves along it, growing from `from` toward `to`. */
function sprig(from: V3, to: V3, seed: number, leaves = 4, size = 0.3, tipLeaf = true): Part[] {
  const parts: Part[] = [rod(from, to, 0.016, BARK, 0.01, 5)];
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const yaw = Math.atan2(dx, dz);
  for (let i = 0; i < leaves; i++) {
    const k = (i + 1) / leaves;
    const side = i === leaves - 1 && tipLeaf ? 0 : i % 2 === 0 ? 1 : -1;
    const turn = yaw + side * (0.75 + jit(seed, i) * 0.4);
    const s = size * (0.85 + jit(seed, i + 10) * 0.35);
    const at: V3 = [from[0] + dx * k, from[1] + (to[1] - from[1]) * k + 0.012, from[2] + dz * k];
    parts.push({
      g: leafGeometry(LEAVES[1 + Math.floor(jit(seed, i + 20) * 4)]),
      p: [at[0] + Math.sin(turn) * s * 0.5, at[1] + 0.01, at[2] + Math.cos(turn) * s * 0.5],
      r: [0.12 + jit(seed, i + 30) * 0.2, turn, (jit(seed, i + 40) - 0.5) * 0.4],
      s,
    });
  }
  return parts;
}

/* ── the railing ──────────────────────────────────────────────────── */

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

/** How far apart the posts of the rope rail stand, and how tall they are. */
const POST_GAP = 1.16;
const POST_H = 0.3;

/**
 * The railing: planks of every length the children could find, nailed
 * upright side by side on both faces of the wall (more of them bare
 * wood than painted on the side the dice are, so the board stays calm),
 * two battens across them, and a cap of short boards laid crossways
 * along the top, their outer ends all different. Along the outer edge
 * of the cap a rope hand rail sags from post to post, and between the
 * posts sprigs of the oak have grown in over the rail.
 *
 * The planks on the inner faces stand under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function railingParts(): Part[] {
  const parts: Part[] = [];
  for (const run of RUNS) {
    const yaw = Math.atan2(-run.tz, run.tx);
    const from = run.long ? T : 0;
    const to = run.len - from;
    // The cap: short boards laid across the wall, a hair's gap between each and the next.
    const nCap = Math.round((to - from) / 0.235);
    const cw = (to - from) / nCap;
    for (let k = 0; k < nCap; k++) {
      const q = run.id * 100 + k * 7.3;
      const out = 0.03 + jit(q, 1) * 0.085;
      const th = 0.042 + jit(q, 2) * 0.014;
      // One board in five is painted, and its paint is worn half back to the wood: the cap frames the calm
      // deck and must not be busier than the dice on it (it was two in five, at full strength).
      const painted = jit(q, 4) > 0.8;
      parts.push({
        g: box(cw - 0.014, th, T + 0.004 + out),
        p: on(run, from + (k + 0.5) * cw, (out - 0.004) / 2, WH + th / 2),
        r: [0, yaw + (jit(q, 6) - 0.5) * 0.035, 0],
        c: painted ? blend(paint(q), WOODS[2], 0.45) : wood(q),
      });
    }
    // The planks, upright, on both faces.
    const nPlank = Math.round((to - from) / 0.33);
    const pw = (to - from) / nPlank;
    for (let k = 0; k < nPlank; k++) {
      for (const face of [-1, 1]) {
        const q = run.id * 200 + k * 5.1 + face * 31;
        const inside = face < 0;
        const painted = jit(q, 4) > (inside ? 0.7 : 0.5);
        const hue = painted ? (inside ? blend(paint(q), WOODS[1], 0.3) : paint(q)) : wood(q);
        parts.push({ g: box(pw - 0.012, WH - 0.01, 0.008), p: on(run, from + (k + 0.5) * pw, face * (T / 2 + 0.002), WH / 2), r: [0, yaw, 0], c: hue });
      }
    }
    // Two battens across them on each face.
    for (const face of [-1, 1]) {
      for (const y of [0.34, 1.04]) {
        parts.push({ g: box(to - from, 0.075, 0.012), p: on(run, (from + to) / 2, face * (T / 2 + 0.004), y), r: [0, yaw, 0], c: tone(WOODS[3], run.id + y, 0.04) });
      }
    }
    // The rope rail: a post every stride along the outer edge of the cap, a ball on each, the rope sagging between.
    const a = run.long ? T + 0.12 : 0.16;
    const b = run.len - a;
    const nPost = Math.max(2, Math.round((b - a) / POST_GAP) + 1);
    const o = T / 2 - 0.075;
    const top = WH + 0.05 + POST_H;
    for (let k = 0; k < nPost; k++) {
      const s = a + ((b - a) * k) / (nPost - 1);
      const q = run.id * 300 + k;
      parts.push({ g: box(0.075, POST_H, 0.075), p: on(run, s, o, WH + 0.05 + POST_H / 2), r: [0, yaw, 0], c: wood(q) });
      parts.push({ g: ball(0.05, 8, 6), p: on(run, s, o, top + 0.03), c: tone(PAINTS[(k + run.id) % PAINTS.length], q, 0.03) });
      if (k + 1 < nPost) {
        const s1 = a + ((b - a) * (k + 1)) / (nPost - 1);
        const SEG = 5;
        for (let i = 0; i < SEG; i++) {
          const u0 = i / SEG;
          const u1 = (i + 1) / SEG;
          const sag = (u: number) => top - 0.03 - 0.11 * (1 - (2 * u - 1) * (2 * u - 1));
          parts.push(rod(on(run, s + (s1 - s) * u0, o, sag(u0)), on(run, s + (s1 - s) * u1, o, sag(u1)), 0.02, HEMP, 0.02, 5));
        }
        // A knot where the rope is tied off at each post.
        parts.push({ g: ball(0.032, 6, 5), p: on(run, s + 0.04, o, top - 0.04), c: '#c2ac78' });
        // The oak, grown in over the rail between every other pair of posts: from outside, up and over the outer edge.
        if ((k + run.id) % 2 === 0) {
          const mid = (s + s1) / 2 + (jit(q, 8) - 0.5) * 0.3;
          const lean = (jit(q, 9) - 0.5) * 0.5;
          // No leaf at its tip: the tip points in at the deck, and nothing of the railing's hangs over the deck.
          parts.push(...sprig(on(run, mid - lean, T / 2 + 0.34, WH - 0.12), on(run, mid + lean, 0.1, WH + 0.14), q, 4, 0.27, false));
        }
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On each: a coil of rope, lying flat,
  // because these are right under the camera.
  for (const side of [-1, 1]) {
    const y = WH + 0.27;
    // Its top boarded over: four short boards and a dark edge.
    const px = side * OUT_X;
    parts.push({ g: box(0.8, 0.03, 0.8), p: [px, WH + 0.25, OUT_Z], c: WOODS[3] });
    for (let i = 0; i < 4; i++) parts.push({ g: box(0.182, 0.02, 0.76), p: [px + (i - 1.5) * 0.19, WH + 0.262, OUT_Z], c: wood(i * 3 + side + 30) });
    for (let i = 0; i < 3; i++) parts.push({ g: hoop(0.24 - i * 0.075, 0.038, 20, 6), p: [px, y + 0.038, OUT_Z], c: tone(HEMP, i + side, 0.06) });
    parts.push(rod([px + 0.24, y + 0.038, OUT_Z], [px + 0.33, y + 0.02, OUT_Z + 0.3], 0.03, HEMP, 0.03, 5));
  }
  return parts;
}

/* ── the oak's crown, outside the railing ─────────────────────────── */

/** The boughs: from, to, how thick at each end. They run out from under the deck. */
const BOUGHS: readonly (readonly [V3, V3, number, number])[] = [
  // The squirrel's bough, along the right of the deck: its top is at SQUIRREL.y.
  [[SQUIRREL.x - 0.02, SQUIRREL.y - 0.15, 1.35], [SQUIRREL.x, SQUIRREL.y - 0.13, -5.5], 0.16, 0.13],
  [[SQUIRREL.x, SQUIRREL.y - 0.13, -5.5], [3.9, 0.2, -7.0], 0.13, 0.08],
  [[SQUIRREL.x, 0.2, -2.2], [4.5, 0.1, -3.1], 0.07, 0.035],
  [[SQUIRREL.x, 0.2, 0.2], [4.4, 0.08, 0.9], 0.07, 0.035],
  [[2.9, 0.0, 3.4], [4.6, 0.12, 5.3], 0.12, 0.05],
  // The left: one from under the hoist, one toward the far corner, one near.
  [[-2.9, 0.02, -0.6], [-4.7, 0.16, -2.2], 0.14, 0.06],
  [[-3.6, 0.08, -1.25], [-3.9, 0.12, 0.2], 0.06, 0.03],
  [[-2.9, 0.0, -5.0], [-4.8, 0.14, -6.9], 0.13, 0.05],
  [[-2.9, 0.0, 2.6], [-4.5, 0.12, 4.9], 0.12, 0.05],
  // Beyond the cubby.
  [[-1.7, 0.0, -6.9], [-2.6, 0.14, -10.3], 0.14, 0.07],
  [[-2.05, 0.06, -8.2], [-3.6, 0.1, -9.2], 0.07, 0.035],
  [[1.3, 0.0, -6.9], [1.6, 0.12, -10.4], 0.13, 0.07],
  [[1.42, 0.05, -8.3], [3.2, 0.1, -9.5], 0.07, 0.035],
];

/** The boughs themselves: bark, paler along the top where the sun is, a sawn stub here and there. */
export function boughParts(): Part[] {
  const parts: Part[] = [];
  BOUGHS.forEach(([a, b, r0, r1], i) => {
    parts.push(rod(a, b, r0, tone(BARK, i, 0.06), r1, 8));
    // The lit top of it: a narrower strip of paler bark laid along it.
    parts.push(rod([a[0], a[1] + r0 * 0.62, a[2]], [b[0], b[1] + r1 * 0.62, b[2]], r0 * 0.6, tone(BARK_LIT, i + 9, 0.05), r1 * 0.6, 6));
    parts.push({ g: ball(r0 * 1.02, 8, 6), p: a, c: tone(BARK, i, 0.06) });
  });
  // A sawn stub on the squirrel's bough: the pale ring of a cut branch.
  parts.push({ g: cyl(0.085, 0.1, 0.16, 10), p: [SQUIRREL.x + 0.14, SQUIRREL.y - 0.06, 1.0], r: [0, 0, -1.0], c: BARK });
  parts.push({ g: cyl(0.07, 0.07, 0.012, 10), p: [SQUIRREL.x + 0.21, SQUIRREL.y - 0.015, 1.0], r: [0, 0, -1.0], c: '#d9bb86' });
  // The sawn end of the bough itself, toward the player: the rings of the wood.
  parts.push({ g: cyl(0.15, 0.15, 0.012, 14), p: [SQUIRREL.x - 0.02, SQUIRREL.y - 0.15, 1.356], r: [Math.PI / 2, 0, 0], c: '#d9bb86' });
  parts.push({ g: cyl(0.085, 0.085, 0.014, 12), p: [SQUIRREL.x - 0.02, SQUIRREL.y - 0.15, 1.357], r: [Math.PI / 2, 0, 0], c: '#c09c66' });
  return parts;
}

/** How near a point is to a bough, on the ground plan. */
function nearBough(x: number, z: number): number {
  let best = 99;
  for (const [a, b] of BOUGHS) {
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a[0] - dx * k, z - a[2] - dz * k));
  }
  return best;
}

/** The planks of the porch the retreat's pads lie on: where it starts and ends. */
export const PORCH = { x: 3.42, z0: OUT_Z + 0.02, z1: 6.98 } as const;

/**
 * Where no leaf is put, and how high a clump may stand at a place.
 * Returns 0 for "none here". The leaves keep off the deck, the cubby,
 * the porch, the pool and the crates, off whatever stands in the tree
 * (`keep`: x, z and a radius for each), and low along the squirrel's
 * bough so that it runs in the open.
 */
function leafRoom(x: number, z: number, keep: readonly (readonly [number, number, number])[]): number {
  if (Math.abs(x) < OUT_X + 0.14 && Math.abs(z) < OUT_Z + 0.14) return 0;
  if (Math.abs(x) < 2.62 && z < -OUT_Z && z > -6.95) return 0;
  if (Math.abs(x) < PORCH.x + 0.12 && z > OUT_Z && z < PORCH.z1 + 0.12) return 0;
  if (Math.hypot(x + 3.3, z - 7.9) < 1.5) return 0;
  if (Math.hypot(x - 3.3, z - 7.9) < 0.75 || Math.hypot(x, z - 8.0) < 0.75) return 0;
  for (const [kx, kz, kr] of keep) if (Math.hypot(x - kx, z - kz) < kr) return 0;
  if (Math.abs(x - SQUIRREL.x) < 0.42 && z < 1.5 && z > -5.6) return 0;
  // The bucket's lane: the whole length of its haul line, pulley to stake.
  if (Math.abs(x - BUCKET.x) < BUCKET.radius + 0.2 && z > BUCKET.zPulley - 0.3 && z < BUCKET.zStake + 0.15) return 0;
  // Low beside the walls, so that nothing leans in over the cap; higher further out.
  return z > OUT_Z ? 0.2 : 0.5;
}

export interface CrownLeaf {
  p: V3;
  r: V3;
  s: number;
  c: string;
}

/**
 * The leaves of the crown: clumps, each a rosette of five to seven oak
 * leaves growing out from one twig end, its leaves drooping at their
 * tips, the clumps at every height from the dark of the tree up to
 * about half a wall, lighter the higher they are. A clump is always
 * within reach of a bough or of the tree under the deck.
 */
export function crownLeaves(keep: readonly (readonly [number, number, number])[] = []): CrownLeaf[] {
  const out: CrownLeaf[] = [];
  const STEP = 0.74;
  let n = 0;
  for (let gz = -10.9; gz <= 9.4; gz += STEP) {
    for (let gx = -4.9; gx <= 4.9; gx += STEP) {
      n++;
      const x = gx + (jit(n, 1) - 0.5) * STEP * 0.8;
      const z = gz + (jit(n, 2) - 0.5) * STEP * 0.8;
      const room = leafRoom(x, z, keep);
      if (room === 0 || jit(n, 3) < 0.16) continue;
      // Higher near a bough (the leaves grow on its twigs), lower in the gaps between.
      const reach = Math.max(0, 1 - nearBough(x, z) / 1.3);
      const height = (0.15 + 0.85 * jit(n, 4)) * (0.35 + 0.65 * reach) * room;
      const y = GROUND + 0.1 + height;
      const count = 5 + Math.floor(jit(n, 5) * 3);
      const turn0 = jit(n, 6) * 6.283;
      // Its green: by how high it is, and a little by chance.
      const level = Math.min(LEAVES.length - 2, Math.floor((height / 0.5) * 3 + jit(n, 7) * 1.6));
      for (let i = 0; i < count; i++) {
        const q = n * 13 + i;
        const turn = turn0 + (i / count) * 6.283 + (jit(q, 8) - 0.5) * 0.5;
        const s = 0.44 + jit(q, 9) * 0.2;
        const droop = 0.1 + jit(q, 10) * 0.28;
        // The stalk is at the clump's middle; the leaf's own middle is half its length out, and a little lower.
        const cx = x + Math.sin(turn) * s * 0.5;
        const cz = z + Math.cos(turn) * s * 0.5;
        if (leafRoom(cx + Math.sin(turn) * s * 0.5, cz + Math.cos(turn) * s * 0.5, keep) === 0) continue;
        const fresh = jit(q, 11) > 0.93 ? LEAVES.length - 1 : Math.max(0, Math.min(LEAVES.length - 2, level + (jit(q, 12) > 0.7 ? 1 : 0)));
        out.push({
          p: [cx, y - Math.sin(droop) * s * 0.5 + i * 0.004, cz],
          r: [droop, turn, (jit(q, 13) - 0.5) * 0.5],
          s,
          c: tone(LEAVES[fresh], q, 0.08),
        });
      }
    }
  }
  return out;
}

/** The porch the retreat's pads lie on: a landing of short boards outside the near railing, a board's width between the joists showing at its edge. */
export function porchParts(): Part[] {
  const parts: Part[] = [];
  const n = 19;
  const w = (PORCH.x * 2) / n;
  for (let i = 0; i < n; i++) {
    const far = jit(i, 61) * 0.05;
    const near = jit(i, 62) * 0.1;
    const z0 = PORCH.z0 - far * 0;
    const z1 = PORCH.z1 - near;
    parts.push({ g: box(w - 0.016, 0.05, z1 - z0), p: [-PORCH.x + (i + 0.5) * w, -0.027, (z0 + z1) / 2], c: wood(i * 3.7 + 400) });
  }
  // Two joists under it, their ends showing.
  for (const z of [PORCH.z0 + 0.5, PORCH.z1 - 0.35]) parts.push({ g: box(PORCH.x * 2 + 0.16, 0.06, 0.1), p: [0, -0.075, z], c: WOODS[3] });
  return parts;
}

/** Where the bulbs of the string lights hang: a string along the outside of the near railing, sagging between three hooks. */
export function bulbSpots(): { p: V3; c: string }[] {
  const out: { p: V3; c: string }[] = [];
  const hues = ['#ffe08a', '#ffb878', '#fff2c4', '#a8e0c4', '#ffc4b0'];
  const z = OUT_Z + STRING_OUT;
  const N = 21;
  for (let i = 0; i < N; i++) {
    const x = -2.42 + (4.84 * i) / (N - 1);
    out.push({ p: [x, stringY(x) - 0.05, z], c: hues[i % hues.length] });
  }
  return out;
}
/** How far outside the near railing the string of lights hangs. */
const STRING_OUT = 0.13;
/** How high the string of lights is at x: two swags, hooked at each end and in the middle. */
function stringY(x: number): number {
  const u = (Math.abs(x) / 2.5) * 2 - 1;
  return WH + 0.1 - 0.26 * (1 - u * u);
}

/**
 * The railing, the crown of the oak round it, the porch, and the string
 * of lights. The leaves are one instanced mesh, each tinted its own
 * green; the bulbs are another, unlit so that they shine.
 */
export function PlankRailing() {
  const keep = useMemo(() => propRoom(), []);
  const geo = useBuilt(() => {
    const parts: Part[] = [...railingParts(), ...boughParts(), ...porchParts()];
    // The flex of the string lights.
    const z = OUT_Z + STRING_OUT;
    for (let i = 0; i < 20; i++) {
      const x0 = -2.5 + i * 0.25;
      parts.push(rod([x0, stringY(x0), z], [x0 + 0.25, stringY(x0 + 0.25), z], 0.008, '#4a4038', 0.008, 4));
    }
    return fuse(parts);
  });
  const leaves = useMemo(() => crownLeaves(keep), [keep]);
  const leafGeo = useBuilt(() => leafGeometry());
  const bulbs = useMemo(() => bulbSpots(), []);
  const leafRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const tint = new THREE.Color();
    const mesh = leafRef.current;
    if (mesh) {
      leaves.forEach((leaf, i) => {
        e.set(leaf.r[0], leaf.r[1], leaf.r[2], 'YXZ');
        mesh.setMatrixAt(i, m.compose(p.set(leaf.p[0], leaf.p[1], leaf.p[2]), q.setFromEuler(e), s.setScalar(leaf.s)));
        mesh.setColorAt(i, tint.set(leaf.c));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    const lamps = bulbRef.current;
    if (lamps) {
      bulbs.forEach((bulb, i) => {
        lamps.setMatrixAt(i, m.compose(p.set(bulb.p[0], bulb.p[1], bulb.p[2]), q.identity(), s.set(1, 1.25, 1)));
        lamps.setColorAt(i, tint.set(bulb.c));
      });
      lamps.instanceMatrix.needsUpdate = true;
      if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
    }
  }, [leaves, bulbs]);
  return (
    <group>
      <Fused geo={geo} rough={0.85} />
      <instancedMesh ref={leafRef} args={[leafGeo, undefined, leaves.length]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.75} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={bulbRef} args={[undefined, undefined, bulbs.length]} frustumCulled={false}>
        <sphereGeometry args={[0.062, 8, 6]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** The room each thing standing in the tree is given among the leaves: where it is, and how far round it is kept clear. */
export function propRoom(): [number, number, number][] {
  return ARENA_THEMES.treehouse.props.map((p) => [p.x, p.z, p.kind === 'ropeBridge' ? 0.95 : p.kind === 'tireSwing' ? 0.7 : 0.52]);
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the railing itself: a stout post of planks with a board cap. Its top is at WH + 0.05. */
function cornerBlock(): Part[] {
  const parts: Part[] = [{ g: box(0.6, WH, 0.6), p: [0, WH / 2, 0], c: WOODS[1] }];
  for (let i = 0; i < 2; i++) {
    for (const s of [-1, 1]) {
      const x = (i - 0.5) * 0.3;
      parts.push({ g: box(0.29, WH - 0.01, 0.01), p: [x, WH / 2, s * 0.305], c: wood(i * 7 + s * 3 + 50) });
      parts.push({ g: box(0.01, WH - 0.01, 0.29), p: [s * 0.305, WH / 2, x], c: wood(i * 5 + s * 11 + 60) });
    }
  }
  parts.push({ g: box(0.68, 0.05, 0.68), p: [0, WH + 0.025, 0], c: WOODS[3] });
  return parts;
}

/**
 * The lookout hut, on the far left corner: a little cabin of planks on
 * the corner post, a dark window with a sill facing the player, and a
 * pitched roof of teal shingles laid in rows with a ridge board; from
 * above it is the roof, its two slopes lit differently. A flag flies
 * from a pole at its back: a butter pennant with a barn-red edge, blown
 * toward the player and tipped up, so that it is a pennant from
 * overhead and not a line.
 */
function LookoutHut({ roof }: { roof: string }) {
  const geo = useBuilt(() => {
    const base = WH + 0.05;
    const W = 0.62;
    const H = 0.36;
    const parts: Part[] = [...cornerBlock()];
    // The cabin: four plank walls, a painted door-colour plank at each corner.
    parts.push({ g: box(W, H, W), p: [0, base + H / 2, 0], c: WOODS[0] });
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * (W / 4);
      parts.push({ g: box(W / 4 - 0.01, H, 0.01), p: [x, base + H / 2, W / 2 + 0.004], c: i === 1 || i === 2 ? wood(i + 70) : paint(i + 71) });
    }
    // The window, its sill and a flower pot on it.
    parts.push({ g: box(0.22, 0.17, 0.012), p: [0, base + H * 0.58, W / 2 + 0.012], c: '#3a2c22' });
    parts.push({ g: box(0.28, 0.025, 0.06), p: [0, base + H * 0.3, W / 2 + 0.03], c: CREAM });
    // The roof: two slopes of shingles, rows of them, and the ridge.
    const RISE = 0.26;
    const half = W / 2 + 0.08;
    const slope = Math.hypot(half, RISE);
    const pitch = Math.atan2(RISE, half);
    for (const s of [-1, 1]) {
      const ROWS = 4;
      for (let r = 0; r < ROWS; r++) {
        const k = (r + 0.5) / ROWS;
        parts.push({
          g: box(slope / ROWS + 0.02, 0.03, W + 0.2),
          p: [s * half * (1 - k), base + H + RISE * k + 0.012 + r * 0.004, 0],
          r: [0, 0, s * pitch],
          c: tone(roof, r * 3 + s, 0.09),
        });
      }
    }
    parts.push({ g: box(0.06, 0.05, W + 0.24), p: [0, base + H + RISE + 0.03, 0], c: CREAM });
    // The gable ends, filled in.
    for (const s of [-1, 1]) {
      const g = new THREE.Shape();
      g.moveTo(-W / 2, 0);
      g.lineTo(W / 2, 0);
      g.lineTo(0, RISE * 0.86);
      parts.push({ g: new THREE.ShapeGeometry(g), p: [0, base + H, s * (W / 2 + 0.002)], c: WOODS[2] });
    }
    // The flag, at the back.
    const poleTop = base + H + RISE + 0.5;
    parts.push(rod([0, base + H + RISE, -0.26], [0, poleTop, -0.26], 0.016, CREAM, 0.013, 6));
    parts.push({ g: ball(0.03, 8, 6), p: [0, poleTop + 0.02, -0.26], c: BRASS });
    const flag = new THREE.Shape();
    flag.moveTo(0, 0);
    flag.lineTo(0.3, 0);
    flag.lineTo(0.15, -0.44);
    const edge = new THREE.Shape();
    edge.moveTo(-0.03, 0.03);
    edge.lineTo(0.33, 0.03);
    edge.lineTo(0.15, -0.5);
    for (const [shape, hue, lift] of [[edge, BARN, 0], [flag, BUTTER, 0.006]] as const) {
      const g = new THREE.ShapeGeometry(shape);
      g.translate(-0.15, 0, lift);
      g.rotateX(-1.05);
      parts.push({ g, p: [0, poleTop - 0.03, -0.25], c: hue });
    }
    return fuse(parts);
  }, [roof]);
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * The crow's nest, on the far right corner: half a barrel on a short
 * mast, staves and two hoops, a plank floor in it, and a brass
 * telescope on a stand looking out over the tree away from the deck. A
 * barn-red pennant on a pole at its back.
 */
function CrowsNest() {
  const geo = useBuilt(() => {
    const base = WH + 0.05;
    const R = 0.36;
    const H = 0.3;
    const y0 = base + 0.2;
    const parts: Part[] = [...cornerBlock()];
    parts.push({ g: cyl(0.1, 0.12, 0.2, 10), p: [0, base + 0.1, 0], c: WOODS[3] });
    // The floor, in boards.
    parts.push({ g: cyl(R - 0.02, R - 0.06, 0.04, 20), p: [0, y0 + 0.02, 0], c: WOODS[2] });
    for (let i = -2; i <= 2; i++) parts.push({ g: box(0.012, 0.006, Math.sqrt(Math.max(0.01, (R - 0.05) ** 2 - (i * 0.13) ** 2)) * 2), p: [i * 0.13, y0 + 0.043, 0], c: WOODS[3] });
    // The staves, and the hoops round them.
    const N = 16;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const q = i * 3.3 + 80;
      parts.push({ g: box(0.135, H + jit(q, 1) * 0.03, 0.03), p: [Math.sin(a) * R, y0 + H / 2, Math.cos(a) * R], r: [0, a, 0], c: jit(q, 2) > 0.75 ? paint(q) : wood(q) });
    }
    for (const y of [y0 + 0.07, y0 + H - 0.06]) parts.push({ g: hoop(R + 0.018, 0.016, 24, 5), p: [0, y, 0], c: '#6b6f78' });
    // The telescope: brass, in three draws, on a short stand, looking out to the right and away.
    const from: V3 = [0.0, y0 + 0.3, 0.02];
    const aim: V3 = [0.56, y0 + 0.44, -0.3];
    const at = (k: number): V3 => [from[0] + (aim[0] - from[0]) * k, from[1] + (aim[1] - from[1]) * k, from[2] + (aim[2] - from[2]) * k];
    parts.push(rod([0, y0 + 0.04, 0.02], at(0.3), 0.022, WOODS[3], 0.018, 6));
    parts.push(rod(at(0), at(0.42), 0.034, BRASS, 0.04, 8));
    parts.push(rod(at(0.4), at(0.75), 0.044, '#b08a3a', 0.05, 8));
    parts.push(rod(at(0.73), at(1), 0.054, BRASS, 0.062, 8));
    parts.push(rod(at(0.985), at(1.005), 0.05, '#bfe4ee', 0.05, 8));
    // The pennant.
    const top = y0 + H + 0.42;
    parts.push(rod([-0.2, y0 + 0.04, -0.2], [-0.2, top, -0.2], 0.016, CREAM, 0.013, 6));
    parts.push({ g: ball(0.03, 8, 6), p: [-0.2, top + 0.02, -0.2], c: BRASS });
    const flag = new THREE.Shape();
    flag.moveTo(0, 0);
    flag.lineTo(0.26, 0);
    flag.lineTo(0.13, -0.42);
    const g = new THREE.ShapeGeometry(flag);
    g.translate(-0.13, 0, 0);
    g.rotateX(-1.05);
    parts.push({ g, p: [-0.2, top - 0.03, -0.19], c: BARN });
    return fuse(parts);
  });
  return <Fused geo={geo} rough={0.7} />;
}

/** The far corners: the lookout hut on the left, the crow's nest on the right. */
export function TreehouseCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && (left ? <LookoutHut roof={theme.tower.roof} /> : <CrowsNest />)}</group>;
}

/* ── the bird table on the retreat's posts ────────────────────────── */

/** How far in toward the board, and toward the player, the table is set from its post, and its size. */
const TABLE_IN = TABLE.inward;
const TABLE_FORE = TABLE.fore;

/** A little bird sitting on the origin, its beak toward +z: a round body, a head, a beak, a tail, two folded wings. */
export function birdParts(body: string, breast: string, at: V3 = [0, 0, 0], turn = 0, size = 1): Part[] {
  const g = fuse([
    { g: ball(0.5, 12, 8), p: [0, 0.075, -0.01], s: [0.15, 0.13, 0.2], c: body },
    { g: ball(0.5, 10, 7), p: [0, 0.062, 0.03], s: [0.12, 0.1, 0.15], c: breast },
    { g: ball(0.058, 10, 8), p: [0, 0.14, 0.085], c: body },
    { g: cone(0.02, 0.055, 6), p: [0, 0.135, 0.16], r: [Math.PI / 2, 0, 0], c: '#e0a03c' },
    { g: box(0.07, 0.012, 0.13), p: [0, 0.085, -0.15], r: [0.25, 0, 0], c: body },
    { g: ball(0.5, 8, 6), p: [-0.062, 0.09, -0.03], s: [0.05, 0.08, 0.16], c: blend(body, '#20304a', 0.3) },
    { g: ball(0.5, 8, 6), p: [0.062, 0.09, -0.03], s: [0.05, 0.08, 0.16], c: blend(body, '#20304a', 0.3) },
    { g: ball(0.012, 6, 5), p: [-0.035, 0.16, 0.115], c: '#1c1a1a' },
    { g: ball(0.012, 6, 5), p: [0.035, 0.16, 0.115], c: '#1c1a1a' },
  ]);
  return [{ g, p: at, r: [0, turn, 0], s: size }];
}

/**
 * A bird table on each of the retreat's two posts: these two are the
 * things nearest the camera, so each is a flat tray seen from straight
 * above and nothing taller. A square board with a rim, seed scattered
 * on it (the robin that comes to the one on the left is the life's: treehouseLife.tsx), and on the right three acorns
 * somebody has left out for the squirrel.
 */
export function BirdTable({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <Table rim={theme.retreat.canopy} left={left} />}</group>;
}

function Table({ rim, left }: { rim: string; left: boolean }) {
  const geo = useBuilt(() => {
    const S = 0.56;
    const parts: Part[] = [{ g: box(S, 0.03, S), p: [0, 0.015, 0], c: WOODS[2] }];
    for (const s of [-1, 1]) {
      parts.push({ g: box(S + 0.04, 0.05, 0.04), p: [0, 0.035, s * S / 2], c: rim });
      parts.push({ g: box(0.04, 0.05, S + 0.04), p: [s * S / 2, 0.035, 0], c: rim });
    }
    for (let i = 0; i < 26; i++) {
      parts.push({ g: ball(0.014, 5, 4), p: [(jit(i, 91) - 0.5) * 0.44, 0.036, (jit(i, 92) - 0.5) * 0.44], c: jit(i, 93) > 0.5 ? '#e8d49a' : '#6b4a2c' });
    }
    // The robin that fed at the left-hand one is the life's now: it sits on the coil of rope beside the table, where
    // it can be seen, and flies (treehouseLife.tsx, SmallBirds).
    if (!left) {
      for (const [x, z, a] of [[-0.08, 0.02, 0.3], [0.09, -0.07, 1.9], [0.04, 0.12, 4.0]] as const) parts.push(...acornParts([x, 0.05, z], a, 1.25));
    }
    const table = fuse(parts);
    // The retreat's posts stand at the very edge of what a phone shows, and anything lifted this high is
    // pushed further out still. So the table is small, and is carried on a bracket in toward the board.
    const dx = left ? TABLE_IN : -TABLE_IN;
    table.translate(dx, 1.36, TABLE_FORE);
    return fuse([{ g: table }, rod([0, 1.2, 0], [dx, 1.36, TABLE_FORE], 0.03, WOODS[3], 0.03, 6), { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: rim }]);
  }, [rim, left]);
  return <Fused geo={geo} rough={0.8} />;
}

/* ── what hangs and stands in the tree ────────────────────────────── */

/** An acorn lying on its side: the nut, and its cup, darker and knobbly. */
export function acornParts(at: V3, turn: number, size = 1): Part[] {
  const g = fuse([
    { g: ball(0.5, 9, 7), p: [0, 0, 0.012], s: [0.075, 0.075, 0.105], c: '#c08a4a' },
    { g: ball(0.5, 9, 6), p: [0, 0, -0.028], s: [0.086, 0.086, 0.06], c: '#7a5632' },
    { g: cyl(0.008, 0.01, 0.03, 5), p: [0, 0, -0.066], r: [Math.PI / 2, 0, 0], c: '#5c3f24' },
  ]);
  return [{ g, p: at, r: [0, turn, 0], s: size }];
}

/**
 * A nest in a fork of the tree: a ring of woven twigs, some sticking
 * out, down in the middle, three pale eggs in it, a few leaves under it,
 * and the mother sitting on the rim (she is the life's: treehouseLife.tsx).
 */
export function BirdNest({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const R = 0.24;
    const y = 0.5;
    const parts: Part[] = [
      // The fork it sits in.
      rod([0.05, GROUND, 0.1], [0, y - 0.06, 0], 0.07, BARK, 0.06, 7),
      rod([0, y - 0.1, 0], [-0.3, y + 0.1, -0.2], 0.045, BARK, 0.03, 6),
      rod([0, y - 0.1, 0], [0.32, y + 0.08, 0.14], 0.045, BARK, 0.03, 6),
      { g: cyl(R - 0.03, R - 0.1, 0.07, 14), p: [0, y, 0], c: '#6b4c30' },
      { g: hoop(R, 0.06, 20, 7), p: [0, y + 0.05, 0], c: '#a07a4c' },
      { g: hoop(R - 0.045, 0.045, 18, 6), p: [0, y + 0.085, 0], c: '#b58e5c' },
    ];
    // Twigs woven round it, their ends sticking out.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283 + jit(seed, i) * 0.5;
      const b = a + 0.9 + jit(seed, i + 20) * 0.6;
      const r0 = R - 0.02 + jit(seed, i + 40) * 0.05;
      const r1 = R + 0.05 + jit(seed, i + 60) * 0.1;
      parts.push(rod([Math.sin(a) * r0, y + 0.09, Math.cos(a) * r0], [Math.sin(b) * r1, y + 0.07 + jit(seed, i + 80) * 0.07, Math.cos(b) * r1], 0.012, i % 3 === 0 ? '#d2b684' : '#8a6645', 0.008, 4));
    }
    // The eggs: pale duck-egg, speckled by being three slightly different shades.
    for (const [x, z, hue] of [[-0.06, 0.03, '#cfe6e0'], [0.06, 0.05, '#dcefe6'], [0.0, -0.07, '#c4dfdc']] as const) {
      parts.push({ g: ball(0.5, 10, 8), p: [x, y + 0.085, z], s: [0.1, 0.1, 0.13], r: [0, jit(seed, x * 9) * 3, 0], c: hue });
    }
    // The mother who sits on the rim is the life's now: she flies (treehouseLife.tsx, SmallBirds; treehousePlace.ts has where).
    parts.push(...sprig([0.2, y - 0.1, 0.1], [0.5, y - 0.02, 0.36], seed + 3, 3, 0.34));
    parts.push(...sprig([-0.2, y - 0.1, -0.1], [-0.46, y - 0.02, -0.4], seed + 5, 3, 0.34));
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.9} />;
}

/**
 * A bird house on a post: a painted box with a round door and a perch,
 * under a pitched roof of two boards in another colour. From above it
 * is the roof. The two beyond the cubby are the bluebird's perches
 * (treehousePlace.ts, BIRD).
 */
export function BirdHouse({ color = BARN, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const top = BIRD.perch;
    const RISE = HOUSE.rise;
    const W = HOUSE.width;
    const H = HOUSE.height;
    const y0 = top - RISE - H;
    const roof = color;
    const walls = CREAM;
    const parts: Part[] = [
      { g: cyl(0.035, 0.045, y0 - GROUND, 7), p: [0, (y0 + GROUND) / 2, 0], c: WOODS[3] },
      { g: box(W + 0.08, 0.03, W + 0.08), p: [0, y0 - 0.015, 0], c: WOODS[2] },
      { g: box(W, H, W), p: [0, y0 + H / 2, 0], c: walls },
      { g: cyl(0.06, 0.06, 0.012, 12), p: [0, y0 + H * 0.6, W / 2 + 0.002], r: [Math.PI / 2, 0, 0], c: '#33261c' },
      rod([0, y0 + H * HOUSE.pegUp, W / 2], [0, y0 + H * HOUSE.pegUp, W / 2 + HOUSE.peg], 0.012, WOODS[2], 0.012, 5),
    ];
    const half = W / 2 + 0.07;
    const slope = Math.hypot(half, RISE);
    const pitch = Math.atan2(RISE, half);
    for (const s of [-1, 1]) {
      parts.push({ g: box(slope + 0.02, 0.028, W + 0.16), p: [s * half * 0.5, y0 + H + RISE * 0.5 + 0.012, 0], r: [0, 0, s * pitch], c: tone(roof, seed + s, 0.05) });
      const g = new THREE.Shape();
      g.moveTo(-W / 2, 0);
      g.lineTo(W / 2, 0);
      g.lineTo(0, RISE * 0.85);
      parts.push({ g: new THREE.ShapeGeometry(g), p: [0, y0 + H, s * (W / 2 + 0.002)], c: walls });
    }
    parts.push({ g: box(0.045, 0.03, W + 0.18), p: [0, top - 0.008, 0], c: blend(roof, '#6b4c30', 0.35) });
    parts.push(...sprig([0.1, y0 - 0.3, -0.1], [0.42, y0 - 0.12, -0.34], seed + 2, 3, 0.32));
    const g = fuse(parts);
    // treehousePlace.ts (houseTurn) does this same sum for the bird that lands on the perch.
    g.rotateY((jit(seed, 1) - 0.5) * 0.5);
    return g;
  }, [color, seed]);
  return <Fused geo={geo} rough={0.75} />;
}

/**
 * A basket of acorns: wicker, round, two handles, heaped full, a few
 * spilled beside it. The squirrel's bough ends at the one on the right.
 */
export function AcornBasket({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const R = 0.27;
    const y = 0.3;
    const parts: Part[] = [
      // What it stands on: a board across a fork.
      rod([0, GROUND, 0], [0, y - 0.03, 0], 0.07, BARK, 0.06, 7),
      { g: box(0.7, 0.04, 0.6), p: [0, y - 0.02, 0], r: [0, 0.2, 0], c: wood(seed) },
      { g: cyl(R, R - 0.06, 0.22, 16), p: [0, y + 0.11, 0], c: '#c9a467' },
    ];
    for (const yy of [0.05, 0.11, 0.17]) parts.push({ g: hoop(R - 0.03 + yy * 0.3, 0.018, 20, 5), p: [0, y + yy, 0], c: '#a9824a' });
    parts.push({ g: hoop(R + 0.008, 0.03, 20, 6), p: [0, y + 0.22, 0], c: '#dcbb80' });
    for (const s of [-1, 1]) {
      const g = new THREE.TorusGeometry(0.08, 0.016, 5, 10, Math.PI);
      parts.push({ g, p: [s * (R + 0.02), y + 0.21, 0], r: [-Math.PI / 2 + 0.5, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2], c: '#a9824a' });
    }
    // The heap.
    parts.push({ g: ball(0.5, 12, 6), p: [0, y + 0.2, 0], s: [R * 1.7, 0.16, R * 1.7], c: '#8a6238' });
    for (let i = 0; i < 15; i++) {
      const a = jit(seed, i) * 6.283;
      const d = Math.sqrt(jit(seed, i + 20)) * (R - 0.06);
      parts.push(...acornParts([Math.sin(a) * d, y + 0.27 - d * 0.22, Math.cos(a) * d], jit(seed, i + 40) * 6.283, 1.25));
    }
    for (const [x, z] of [[0.36, 0.14], [0.3, -0.2], [-0.34, 0.2]] as const) parts.push(...acornParts([x, y + 0.045, z], jit(seed, x * 7) * 6, 1.25));
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.85} />;
}

/**
 * The rope bridge to the next tree, off the left of the deck: slats on
 * two ropes, sagging, a hand rope either side on short posts, leaving
 * from the top of the railing and going out of sight over the leaves.
 * It lies along x: its near end is at the origin's +0.78.
 */
export function RopeBridge() {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const X0 = 0.78;
    const X1 = -1.15;
    const W = 0.56;
    const yAt = (x: number) => {
      const u = (X0 - x) / (X0 - X1);
      return WH - 0.02 - 0.5 * Math.sin(Math.min(1, u * 0.78) * Math.PI) * 0.9;
    };
    const N = 15;
    for (let i = 0; i < N; i++) {
      const x = X0 - 0.06 - (i * (X0 - X1 - 0.1)) / (N - 1);
      const q = i * 4.1 + 120;
      parts.push({ g: box(0.105, 0.03, W + (jit(q, 1) - 0.5) * 0.06), p: [x, yAt(x), (jit(q, 2) - 0.5) * 0.03], r: [(jit(q, 3) - 0.5) * 0.12, (jit(q, 4) - 0.5) * 0.1, 0], c: jit(q, 5) > 0.8 ? paint(q) : wood(q) });
    }
    const SEG = 10;
    for (let i = 0; i < SEG; i++) {
      const xa = X0 + ((X1 - X0) * i) / SEG;
      const xb = X0 + ((X1 - X0) * (i + 1)) / SEG;
      for (const s of [-1, 1]) {
        // The ropes the slats are tied to, and the hand ropes above them.
        parts.push(rod([xa, yAt(xa) - 0.015, s * (W / 2 - 0.05)], [xb, yAt(xb) - 0.015, s * (W / 2 - 0.05)], 0.018, HEMP, 0.018, 5));
        parts.push(rod([xa, yAt(xa) + 0.32, s * (W / 2 + 0.03)], [xb, yAt(xb) + 0.32, s * (W / 2 + 0.03)], 0.018, HEMP, 0.018, 5));
      }
      // A tie from the hand rope down to the slats, every other stride.
      if (i % 2 === 1) for (const s of [-1, 1]) parts.push(rod([xa, yAt(xa) + 0.32, s * (W / 2 + 0.03)], [xa, yAt(xa), s * (W / 2 - 0.02)], 0.009, '#c2ac78', 0.009, 4));
    }
    // The two posts it is tied to at the railing.
    for (const s of [-1, 1]) {
      parts.push({ g: box(0.08, 0.4, 0.08), p: [X0 + 0.02, WH + 0.15, s * (W / 2 + 0.03)], c: WOODS[3] });
      parts.push({ g: ball(0.05, 8, 6), p: [X0 + 0.02, WH + 0.38, s * (W / 2 + 0.03)], c: s < 0 ? TEAL : BARN });
    }
    return fuse(parts);
  });
  return <Fused geo={geo} rough={0.85} />;
}

/**
 * The tire swing: a short bough of the oak overhead, and under it an
 * old tire hung flat on three ropes, a cushion lashed in the middle of
 * it for a seat. It swings gently along the wall and turns a little as
 * it goes, on the scenery clock. Built for the right of the deck, its
 * bough coming in from outside; `out` -1 turns it over for the left.
 */
export function TireSwing({ seed, out = 1 }: { seed: number; out?: number }) {
  const HANG = 1.62;
  const X = -0.2;
  const bough = useBuilt(() =>
    fuse([
      rod([0.95, 0.5, 0.5], [X + 0.05, HANG + 0.02, 0.0], 0.1, BARK, 0.075, 8),
      rod([X + 0.05, HANG + 0.02, 0.0], [-0.62, HANG + 0.06, -0.3], 0.075, BARK, 0.04, 7),
      rod([0.95, 0.56, 0.5], [X + 0.05, HANG + 0.08, 0.0], 0.055, BARK_LIT, 0.04, 6),
      // The lashing where the ropes go over it.
      { g: cyl(0.095, 0.095, 0.07, 10), p: [X, HANG + 0.01, 0], r: [0, 0, Math.PI / 2 - 0.9], c: HEMP },
      ...sprig([-0.55, HANG + 0.06, -0.26], [-0.9, HANG + 0.0, -0.5], seed + 1, 4, 0.34),
      ...sprig([0.5, 1.05, 0.3], [0.62, 1.1, -0.2], seed + 2, 3, 0.32),
    ]),
  );
  const swing = useBuilt(() => {
    const R = SWING.radius;
    const tube = SWING.tube;
    const tire = new THREE.TorusGeometry(R, tube, 9, 26);
    tire.rotateX(Math.PI / 2);
    const parts: Part[] = [
      { g: tire, p: [0, -SWING.drop, 0], c: '#3a3f4a' },
      // The paler side wall, and the tread cut round the shoulder.
      { g: hoop(R, tube * 0.62, 26, 6), p: [0, -SWING.drop + tube * 0.55, 0], c: '#5a6170' },
      { g: cyl(R - tube + 0.02, R - tube + 0.02, 0.05, 20), p: [0, -SWING.drop - 0.02, 0], c: BARN },
      { g: ball(0.5, 12, 6), p: [0, -SWING.drop + 0.02, 0], s: [(R - tube) * 1.9, 0.1, (R - tube) * 1.9], c: BUTTER },
    ];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.283;
      parts.push({ g: box(0.035, 0.02, 0.07), p: [Math.sin(a) * (R + tube * 0.72), -SWING.drop + tube * 0.5, Math.cos(a) * (R + tube * 0.72)], r: [0, a, 0], c: '#2a2e38' });
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283 + 0.5;
      parts.push(rod([Math.sin(a) * R, -SWING.drop + tube, Math.cos(a) * R], [0, -0.06, 0], 0.016, HEMP, 0.016, 5));
    }
    return fuse(parts);
  });
  const ref = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      g.rotation.set(swingAngle(t + seed), swingTwist(t + seed), 0);
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group scale={[out, 1, 1]}>
      <Fused geo={bough} rough={0.9} />
      <group ref={ref} position={[X, HANG, 0]}>
        <Fused geo={swing} rough={0.8} />
      </group>
    </group>
  );
}

/** A tin bucket standing on the origin: tapered, a rolled rim, a bail handle standing up, apples and a bottle in it. */
export function bucketParts(): Part[] {
  const R = BUCKET.radius;
  const H = BUCKET.height;
  const parts: Part[] = [
    { g: new THREE.CylinderGeometry(R, R * 0.78, H, 18, 1, true), p: [0, H / 2, 0], c: TIN },
    { g: cyl(R * 0.78, R * 0.78, 0.02, 18), p: [0, 0.01, 0], c: '#9aa1ab' },
    { g: hoop(R, 0.022, 22, 6), p: [0, H, 0], c: '#d6dbe1' },
    { g: hoop(R * 0.9, 0.012, 22, 5), p: [0, H * 0.55, 0], c: '#9aa1ab' },
    // What is in it: the picnic. Green apples, a pear, a roll, under a checked cloth.
    { g: cyl(R * 0.94, R * 0.9, 0.02, 18), p: [0, H * 0.72, 0], c: CREAM },
  ];
  const picnic: [number, number, string, number][] = [[-0.09, -0.04, '#a9c46a', 0.085], [0.07, -0.08, '#c8d47a', 0.08], [0.02, 0.09, '#d9a25c', 0.09], [-0.1, 0.09, '#a9c46a', 0.07], [0.12, 0.05, BARN, 0.065]];
  for (const [x, z, hue, r] of picnic) parts.push({ g: ball(r, 9, 7), p: [x, H * 0.78 + r * 0.5, z], c: hue });
  // The bail: an arch of wire from ear to ear, standing up, with a wooden grip at the top.
  const arch = new THREE.TorusGeometry(R, 0.014, 5, 16, Math.PI);
  parts.push({ g: arch, p: [0, H, 0], c: '#8a919b' });
  parts.push({ g: cyl(0.026, 0.026, 0.14, 8), p: [0, H + R, 0], r: [0, 0, Math.PI / 2], c: WOODS[2] });
  return parts;
}
