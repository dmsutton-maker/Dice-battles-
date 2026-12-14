import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { glowAt, GROUND, HOT_LOAVES, jit, OVEN, RACK, STOOL, TABLE } from './bakeryPlace';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';

/*
  The Bakery's own pieces (coin shop, built 14 Dec 2026): the glass
  display cases that are its walls, with their trays of bread and
  pastries under the glass and a brass rail along the top; the brick
  oven on one far corner, its mouth glowing, and the tiered cake stand
  on the other; the bread board and the plate of cookies on the
  retreat's posts; and what stands about the shop: flour sacks, the
  kneading table, the cooling rack, the cat's stool, a chalkboard with
  loaves drawn on it, a shelf of jars, the counter with its bell, a
  basket of baguettes, rolling pins. The baker, the dough, the steam
  and the cat are the life's (bakeryLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a display case is its glass top and the trays under it,
  a cake stand is three plates one inside another, a basket of
  baguettes is a ring with loaves fanned out of it.

  Everything that stands still is fused into one geometry per piece
  with its colors on the vertices, so a piece is one draw call. Placed
  from a hash of where it stands, never the random function, so the
  shop is the same every round.

  Colors: crust browns and golds (browner and duller than the Orange
  and Yellow faces), cream, a muted shopfront teal (far darker and
  greyer than the Green and Blue faces), brass, brick terracotta, and
  pale icings. No lettering and no numbers anywhere: the chalkboard
  has loaves drawn on it and nothing else.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const PI = Math.PI;

export const CASE = '#4f7f78';
export const CASE_DEEP = '#3b625d';
export const CREAM = '#f3ead6';
export const BRASS = '#c9a24e';
export const CRUST = '#c98a48';
export const CRUST_DARK = '#9a5f2c';
export const BLOOM = '#f0d9a6';
export const GOLDEN = '#dba652';
export const BRICK = '#b5694c';
export const MORTAR = '#d9c9ae';
export const WHITE = '#fbf8f0';
export const STEEL = '#c3c9cf';
export const WOOD = '#a87a4c';
export const MAPLE = '#d9b88a';
export const WICKER = '#c49a5e';
export const FLOUR = '#f6f0e2';
export const SACK = '#e6dac0';
const INK = '#2b2622';
/** Icings and sweet things: all pale or dull, none a face color. */
export const ICINGS = ['#f4d3cf', '#f6efe0', '#6b4332', '#cfe3d2', '#f3e2a8'];
const JAMS = ['#a9454a', '#c9953c', '#7a3550', '#e8dcc0', '#8f5a30', '#9fae6a'];

const tmpColor = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two loaves are quite alike. */
export function tone(hex: string, seed: number, spread = 0.06): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

function Fused({ geo, rough = 0.75 }: { geo: THREE.BufferGeometry; rough?: number }) {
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

/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 16): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}

/**
 * The one face of a thin piece that is ever seen. The camera is overhead
 * and the cases hold some six hundred thin things (a slash on a loaf,
 * the icing on a doughnut, a loaf painted on a case front), so each is
 * one flat face and not a six-sided box or a capped drum: the walls are
 * a third fewer triangles for a picture that is the same to the pixel.
 * `lid` lies face up, `w` along x and `d` along z; `card` and `coin`
 * stand upright facing along z.
 */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
const card = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
const coin = (r: number, n: number) => new THREE.CircleGeometry(r, n);
function flatRing(inner: number, outer: number, n: number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, n, 1);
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

/* ── bread and pastries ───────────────────────────────────────────── */

/** A baguette lying along x on the origin: a long loaf with pale slashes across its top. */
export function baguette(length: number, seed: number, r = 0.045): Part[] {
  const crust = tone(jit(seed, 1) > 0.5 ? CRUST : GOLDEN, seed, 0.07);
  const parts: Part[] = [
    { g: cyl(r, r, length - r * 2, 6), p: [0, r, 0], r: [0, 0, PI / 2], c: crust },
    { g: ball(r, 6, 4), p: [-(length / 2 - r), r, 0], c: crust },
    { g: ball(r, 6, 4), p: [length / 2 - r, r, 0], c: crust },
  ];
  const n = Math.max(3, Math.round(length / 0.15));
  for (let i = 0; i < n; i++) {
    parts.push({ g: lid(0.02, r * 1.5), p: [((i + 0.5) / n - 0.5) * (length - r * 2.4), r * 1.96 + 0.006, 0], r: [0, 0.75, 0], c: BLOOM });
  }
  return parts;
}

/** A round loaf on the origin: a dome of crust, a cross cut in its top that has opened pale in the oven, a dusting of flour. */
export function boule(r: number, seed: number): Part[] {
  const crust = tone(jit(seed, 2) > 0.6 ? CRUST_DARK : CRUST, seed, 0.07);
  const turn = jit(seed, 4) * PI;
  return [
    { g: ball(0.5, 9, 5), p: [0, r * 0.5, 0], s: [r * 2, r * 1.1, r * 2], c: crust },
    { g: lid(r * 1.3, r * 0.2), p: [0, r * 1.04 + 0.007, 0], r: [0, turn, 0], c: BLOOM },
    { g: lid(r * 0.2, r * 1.3), p: [0, r * 1.04 + 0.007, 0], r: [0, turn, 0], c: BLOOM },
    { g: ball(0.5, 5, 3), p: [r * 0.25, r * 0.82, -r * 0.3], s: [r * 0.8, r * 0.5, r * 0.7], c: '#e3c79a' },
  ];
}

/** A croissant lying on the origin: a fat crescent, darker where it is rolled. */
export function croissant(seed: number, size = 1): Part[] {
  const g = new THREE.TorusGeometry(0.07 * size, 0.036 * size, 4, 6, PI * 1.1);
  g.rotateX(-PI / 2);
  const parts: Part[] = [{ g, p: [0, 0.03 * size, 0], s: [1, 0.85, 1], c: tone(GOLDEN, seed, 0.06) }];
  for (let i = 0; i < 2; i++) {
    const a = 0.75 + i * (PI * 1.1 - 1.5);
    parts.push({ g: lid(0.085 * size, 0.014 * size), p: [Math.cos(a) * 0.07 * size, 0.062 * size + 0.006, -Math.sin(a) * 0.07 * size], r: [0, a, 0], c: CRUST_DARK });
  }
  return parts;
}

/** A ring doughnut lying on the origin, iced. */
export function doughnut(seed: number): Part[] {
  return [
    { g: hoop(0.058, 0.036, 8, 3), p: [0, 0.034, 0], s: [1, 0.85, 1], c: tone(GOLDEN, seed, 0.05) },
    { g: flatRing(0.03, 0.086, 8), p: [0, 0.068, 0], c: ICINGS[Math.floor(jit(seed, 5) * 3)] },
  ];
}

/** A little tart: a fluted case of pastry, jam in it. */
export function tart(seed: number): Part[] {
  return [
    { g: cyl(0.085, 0.07, 0.04, 8), p: [0, 0.02, 0], c: tone('#d9b070', seed, 0.05) },
    disc(0.064, JAMS[Math.floor(jit(seed, 6) * 3)], [0, 0.047, 0], 8),
  ];
}

/** A pretzel: a ring with its two arms crossed over the middle. */
export function pretzel(seed: number): Part[] {
  const c = tone('#8f5a30', seed, 0.06);
  return [
    { g: hoop(0.07, 0.022, 8, 3), p: [0, 0.022, 0], s: [1.15, 1, 0.9], c },
    rod([-0.04, 0.03, 0.06], [0.04, 0.035, -0.03], 0.02, c, 0.02, 4),
    rod([0.04, 0.03, 0.06], [-0.04, 0.04, -0.03], 0.02, c, 0.02, 4),
    { g: lid(0.014, 0.014), p: [0.05, 0.051, 0.01], c: WHITE },
    { g: lid(0.014, 0.014), p: [0.0, 0.056, -0.06], c: WHITE },
  ];
}

/** A cupcake: a paper case, a swirl of icing, something on top. */
export function cupcake(seed: number, size = 1): Part[] {
  const ice = ICINGS[Math.floor(jit(seed, 7) * ICINGS.length)];
  return [
    { g: cyl(0.04 * size, 0.03 * size, 0.045 * size, 10), p: [0, 0.0225 * size, 0], c: jit(seed, 8) > 0.5 ? '#e9d9b8' : '#d9b99a' },
    { g: ball(0.042 * size, 9, 7), p: [0, 0.052 * size, 0], s: [1, 0.75, 1], c: ice },
    { g: ball(0.024 * size, 7, 5), p: [0, 0.078 * size, 0], c: ice },
    { g: ball(0.011 * size, 5, 4), p: [0, 0.1 * size, 0], c: ice === ICINGS[2] ? CREAM : '#b8324a' },
  ];
}

/** A cookie lying flat, chips in it. */
function cookie(seed: number): Part[] {
  const parts: Part[] = [{ g: cyl(0.062, 0.066, 0.016, 12), p: [0, 0.008, 0], c: tone('#cf9a5c', seed, 0.06) }];
  for (let i = 0; i < 4; i++) {
    const a = jit(seed, i + 10) * 6.283;
    parts.push({ g: ball(0.011, 5, 4), p: [Math.cos(a) * 0.035, 0.018, Math.sin(a) * 0.035], c: '#5a3826' });
  }
  return parts;
}

/* ── the glass cases ──────────────────────────────────────────────── */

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

/** How many bays of glass a long wall and a short wall have. */
export const BAYS_LONG = 10;
export const BAYS_SHORT = 5;
/** What is on the trays, bay by bay. */
export const TRAY_KINDS = ['baguettes', 'boules', 'croissants', 'doughnuts', 'tarts', 'pretzels'] as const;
/** How high above the wall's own top the glass lies, and the brass rail. */
const GLASS_Y = 0.2;
const RAIL_Y = 0.34;

/** Where each bay of a wall is: its middle along the wall, and how long it is. */
function baysOf(run: Run): { mid: number; len: number; k: number }[] {
  const from = run.long ? wallThickness : 0;
  const to = run.len - from;
  const n = run.long ? BAYS_LONG : BAYS_SHORT;
  const len = (to - from) / n;
  return Array.from({ length: n }, (_v, k) => ({ mid: from + (k + 0.5) * len, len, k }));
}

/** What one tray holds: a few of one thing, set out the way a baker sets them out, each turned a little. */
function trayParts(kind: (typeof TRAY_KINDS)[number], len: number, seed: number): Part[] {
  const parts: Part[] = [];
  const W = wallThickness - 0.16;
  const put = (piece: Part[], x: number, z: number, yaw: number) => parts.push(moved(piece, [x, 0, z], yaw));
  switch (kind) {
    case 'baguettes':
      for (let i = 0; i < 3; i++) put(baguette(len - 0.2 - jit(seed, i) * 0.08, seed + i, 0.043), (jit(seed, i + 3) - 0.5) * 0.04, (i - 1) * (W / 3.1), (jit(seed, i + 6) - 0.5) * 0.06);
      break;
    case 'boules':
      for (let i = 0; i < 3; i++) put(boule(0.115 + jit(seed, i) * 0.012, seed + i), (i - 1) * (len / 3.25), (jit(seed, i + 3) - 0.5) * 0.06, 0);
      break;
    case 'croissants':
      for (let i = 0; i < 6; i++) put(croissant(seed + i), ((i % 3) - 1) * (len / 3.3), (i < 3 ? -1 : 1) * 0.085, (i < 3 ? 0 : PI) + (jit(seed, i) - 0.5) * 0.5);
      break;
    case 'doughnuts':
      for (let i = 0; i < 6; i++) put(doughnut(seed + i * 3), ((i % 3) - 1) * (len / 3.5), (i < 3 ? -1 : 1) * 0.095, 0);
      break;
    case 'tarts':
      for (let i = 0; i < 6; i++) put(tart(seed + i * 5), ((i % 3) - 1) * (len / 3.5), (i < 3 ? -1 : 1) * 0.095, 0);
      break;
    case 'pretzels':
    default:
      for (let i = 0; i < 6; i++) put(pretzel(seed + i * 7), ((i % 3) - 1) * (len / 3.4), (i < 3 ? -1 : 1) * 0.093, (jit(seed, i) - 0.5) * 0.4);
      break;
  }
  return parts;
}

/**
 * The display cases: what is solid. Each wall is a row of glass cases.
 * Seen from above, which is how they are seen, a case is a tray lined
 * with cream paper and set out with one thing (baguettes, round
 * loaves, croissants, iced doughnuts, tarts, pretzels, bay by bay),
 * a frame of painted wood round it, a brass bar between it and the
 * next, and a brass hand rail on little posts along its inner edge.
 * On the faces a player can see (the far wall's and the two long
 * walls' inner faces) the case has a glass front: a dark inside, two
 * glass shelves, loaves standing on them, a painted kick board with a
 * brass strip along the foot.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function caseParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const mid = (from + to) / 2;
    const L = to - from;
    const bays = baysOf(run);
    // The case's floor on the wall top, and the painted frame round it: a rail along each edge.
    parts.push({ g: box(L, 0.02, T - 0.06), p: on(run, mid, 0, WH + 0.01), r: [0, yaw, 0], c: '#e9dcc0' });
    for (const o of [-(T / 2) + 0.03, T / 2 - 0.03]) {
      parts.push({ g: box(L, GLASS_Y + 0.02, 0.06), p: on(run, mid, o, WH + (GLASS_Y + 0.02) / 2), r: [0, yaw, 0], c: tone(CASE, run.id + o, 0.03) });
      parts.push({ g: box(L, 0.012, 0.03), p: on(run, mid, o, WH + GLASS_Y + 0.026), r: [0, yaw, 0], c: CREAM });
    }
    for (const bay of bays) {
      const q = run.id * 100 + bay.k * 7.3;
      // The tray: paper with a fold of a darker cream round its edge, and what is set out on it.
      const [tx, ty, tz] = on(run, bay.mid, 0, WH + 0.02);
      parts.push({ g: lid(bay.len - 0.07, T - 0.15), p: [tx, ty + 0.012, tz], r: [0, yaw, 0], c: tone('#f6efdc', q, 0.025) });
      // The two long walls are set out alike, counted from the far end; the two ends each have their own run.
      const kind = TRAY_KINDS[(bay.k * 5 + (run.long ? 0 : run.id + 1)) % TRAY_KINDS.length];
      parts.push(moved(trayParts(kind, bay.len - 0.07, q), [tx, ty + 0.012, tz], yaw));
      // A little brass ticket stand at the corner of each tray, blank: this shop writes nothing down.
      parts.push({ g: box(0.05, 0.035, 0.008), p: on(run, bay.mid - bay.len / 2 + 0.09, -(T / 2) + 0.085, WH + 0.05), r: [-0.5, yaw, 0], c: CREAM });
      // The brass bar between this case and the next.
      if (bay.k > 0) parts.push({ g: box(0.03, 0.03, T - 0.1), p: on(run, bay.mid - bay.len / 2, 0, WH + GLASS_Y + 0.012), r: [0, yaw, 0], c: BRASS });
      // The hand rail's post.
      if (bay.k > 0) parts.push({ g: cyl(0.013, 0.016, RAIL_Y - GLASS_Y, 6), p: on(run, bay.mid - bay.len / 2, -(T / 2) + 0.032, WH + (RAIL_Y + GLASS_Y) / 2 + 0.02), c: BRASS });
    }
    // The hand rail: brass, along the inner edge of the top, a ball on each end of it.
    const a = on(run, from + 0.06, -(T / 2) + 0.032, WH + RAIL_Y + 0.02);
    const b = on(run, to - 0.06, -(T / 2) + 0.032, WH + RAIL_Y + 0.02);
    parts.push(rod(a, b, 0.02, BRASS, 0.02, 7));
    for (const end of [a, b]) {
      parts.push({ g: ball(0.034, 8, 6), p: end, c: '#d9b660' });
      parts.push({ g: cyl(0.015, 0.018, RAIL_Y - GLASS_Y, 6), p: [end[0], WH + (RAIL_Y + GLASS_Y) / 2 + 0.02, end[2]], c: BRASS });
    }

    for (const face of [-1, 1]) {
      const o = face * (T / 2 + 0.002);
      const inner = face < 0;
      // Which faces a player ever sees: the inner faces of the far wall and of the two long walls.
      const seen = inner && run.id !== 3;
      if (!seen) {
        parts.push({ g: box(L, WH - 0.02, 0.004), p: on(run, mid, o, WH / 2), r: [0, yaw, 0], c: tone(CASE, run.id * 9 + face, 0.03) });
        continue;
      }
      // Everything on a seen face is a card or a coin (see `lid`), set where the front of a thin box
      // would be: `proud(d)` is d out from the wall the dice bounce off, never a centimetre.
      const proud = (d: number) => face * (T / 2 + d);
      parts.push({ g: card(L, WH - 0.02), p: on(run, mid, proud(0.004), WH / 2), r: [0, yaw, 0], c: '#dccdae' });
      // A coin stands facing along z; on a long wall it is turned to face across the board.
      const flatOn: V3 = run.long ? [0, PI / 2, 0] : [0, 0, 0];
      // The kick board with its brass strip, the painted rail along the top, and an upright between bays.
      parts.push({ g: card(L, 0.24), p: on(run, mid, proud(0.0085), 0.13), r: [0, yaw, 0], c: CASE });
      parts.push({ g: card(L, 0.022), p: on(run, mid, proud(0.009), 0.255), r: [0, yaw, 0], c: BRASS });
      parts.push({ g: card(L, 0.1), p: on(run, mid, proud(0.0085), WH - 0.06), r: [0, yaw, 0], c: CASE });
      const SHELVES = [0.275, 0.62, 0.96];
      for (const y of SHELVES.slice(1)) parts.push({ g: card(L, 0.02), p: on(run, mid, proud(0.008), y - 0.012), r: [0, yaw, 0], c: '#9fbcb6' });
      for (const bay of bays) {
        if (bay.k > 0) parts.push({ g: card(0.045, WH - 0.36), p: on(run, bay.mid - bay.len / 2, proud(0.009), (WH - 0.11 + 0.25) / 2), r: [0, yaw, 0], c: CASE });
        SHELVES.forEach((y, row) => {
          const q = run.id * 1000 + bay.k * 37 + row * 3.1;
          const pick = jit(q, 1);
          if (pick < 0.4) {
            // Round loaves, side by side.
            const count = run.long ? 2 : 3;
            for (let i = 0; i < count; i++) {
              const s = bay.mid + (i - (count - 1) / 2) * (bay.len / (count + 0.4));
              parts.push({ g: coin(0.095, 12), p: on(run, s, proud(0.008), y + 0.07), r: flatOn, s: [1, 0.72, 1], c: tone(i % 2 ? CRUST : CRUST_DARK, q + i, 0.06) });
            }
          } else if (pick < 0.75) {
            // Long loaves, lying.
            for (let i = 0; i < 2; i++) {
              parts.push({ g: card(bay.len - 0.2, 0.075), p: on(run, bay.mid, proud(0.008), y + 0.045 + i * 0.09), r: [0, yaw, 0], c: tone(i ? GOLDEN : CRUST, q + i, 0.06) });
              for (let j = 0; j < 3; j++) parts.push({ g: card(0.02, 0.05), p: on(run, bay.mid + (j - 1) * ((bay.len - 0.3) / 3), proud(0.0085), y + 0.045 + i * 0.09), r: [0, yaw, 0], c: BLOOM });
            }
          } else {
            // Small things in a row: buns and iced cakes.
            const count = run.long ? 3 : 4;
            for (let i = 0; i < count; i++) {
              const s = bay.mid + (i - (count - 1) / 2) * (bay.len / (count + 0.6));
              parts.push({ g: coin(0.06, 10), p: on(run, s, proud(0.008), y + 0.055), r: flatOn, c: i % 2 ? ICINGS[Math.floor(jit(q, i + 4) * 3)] : tone(GOLDEN, q + i, 0.05) });
            }
          }
        });
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On the flat top of each, right under
  // the camera, a pie on a paper doily: its crust, its filling, a lattice of pastry across it.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    const at = (dx: number, y: number, dz: number): V3 => [side * CX + dx, top + y, CZ + dz];
    parts.push({ g: cyl(0.3, 0.3, 0.008, 20), p: at(0, 0.006, 0), c: WHITE });
    parts.push({ g: cyl(0.25, 0.23, 0.04, 20), p: at(0, 0.03, 0), c: '#cf9a5c' });
    parts.push({ g: cyl(0.2, 0.2, 0.01, 18), p: at(0, 0.052, 0), c: side < 0 ? '#8f3f4a' : '#b9772f' });
    for (let i = -1; i <= 1; i++) {
      parts.push({ g: box(0.4 - Math.abs(i) * 0.07, 0.012, 0.036), p: at(0, 0.062, i * 0.115), r: [0, PI / 4, 0], c: '#e3b878' });
      parts.push({ g: box(0.036, 0.012, 0.4 - Math.abs(i) * 0.07), p: at(i * 0.115, 0.066, 0), r: [0, PI / 4, 0], c: '#dcae6c' });
    }
    parts.push({ g: hoop(0.24, 0.022, 20, 6), p: at(0, 0.052, 0), c: '#d9a868' });
  }
  return parts;
}

/** The panes of glass over the trays, one to a bay, as flat rectangles; and the streaks of light that lie on them. */
export function glassParts(): { panes: Part[]; streaks: Part[] } {
  const panes: Part[] = [];
  const streaks: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    for (const bay of baysOf(run)) {
      const at = on(run, bay.mid, 0, WH + GLASS_Y + 0.004);
      panes.push({ g: box(bay.len - 0.03, 0.006, T - 0.12), p: at, r: [0, yaw, 0], c: '#d2ecea' });
      // Two streaks across each pane, both the same way whatever wall it is on: the light comes from one window.
      const q = run.id * 50 + bay.k;
      for (let i = 0; i < 2; i++) {
        const along = (jit(q, i) - 0.5) * (bay.len - 0.45) + (i ? 0.12 : -0.12);
        const p = on(run, bay.mid + along, 0, WH + GLASS_Y + 0.009);
        streaks.push({ g: box(i ? 0.022 : 0.05, 0.002, T - 0.2), p, r: [0, 0.6, 0], c: WHITE });
      }
    }
  }
  return { panes, streaks };
}

/** The display cases: their solid parts in one draw call, the glass over the trays in a second, the light on it in a third. */
export function GlassCases() {
  const geo = useBuilt(() => fuse(caseParts()));
  const glass = useBuilt(() => {
    const { panes, streaks } = glassParts();
    for (const part of streaks) part.g.dispose();
    return fuse(panes);
  });
  const light = useBuilt(() => {
    const { panes, streaks } = glassParts();
    for (const part of panes) part.g.dispose();
    return fuse(streaks);
  });
  return (
    <group>
      <Fused geo={geo} rough={0.7} />
      <mesh geometry={glass} renderOrder={2}>
        <meshStandardMaterial color="#d2ecea" roughness={0.08} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh geometry={light} renderOrder={3}>
        <meshBasicMaterial color="#ffffff" transparent opacity={0.36} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the counter under the oven: a pier of brick, a stone slab on it. Its top is at WH + 0.07. */
function brickPier(): Part[] {
  const parts: Part[] = [{ g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: BRICK }];
  for (let row = 1; row < 10; row++) parts.push({ g: box(0.63, 0.014, 0.63), p: [0, row * 0.14, 0], c: MORTAR });
  for (let row = 0; row < 10; row++) {
    for (let i = 0; i < 3; i++) {
      const x = -0.31 + ((i + (row % 2 ? 0.5 : 0.15)) / 3) * 0.62;
      if (x > 0.3) continue;
      parts.push({ g: box(0.012, 0.126, 0.632), p: [x, row * 0.14 + 0.07, 0], c: MORTAR });
      parts.push({ g: box(0.632, 0.126, 0.012), p: [0, row * 0.14 + 0.07, x], c: MORTAR });
    }
  }
  parts.push({ g: box(0.68, 0.07, 0.68), p: [0, WH + 0.035, 0], c: '#d9cfba' });
  return parts;
}

/** The corner of the cases under the cake stand: painted like the cases, a cream top. */
function casePier(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: CASE },
    { g: box(0.632, 0.022, 0.632), p: [0, 0.255, 0], c: BRASS },
    { g: box(0.5, WH - 0.5, 0.634), p: [0, WH / 2 + 0.1, 0], c: CASE_DEEP },
    { g: box(0.634, WH - 0.5, 0.5), p: [0, WH / 2 + 0.1, 0], c: CASE_DEEP },
    { g: box(0.68, 0.07, 0.68), p: [0, WH + 0.035, 0], c: CREAM },
  ];
}

const GLOW_DIM = new THREE.Color('#e88a34');
const GLOW_BRIGHT = new THREE.Color('#ffd27c');
/** How far the oven's mouth is leaned back, so that the camera overhead looks into it. */
export const MOUTH_TILT = 0.62;
/** The mouth of the oven: half a disc over a low rectangle, in its own upright plane before it is leaned back. */
function mouthShape(r: number, foot: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-r, -foot);
  s.lineTo(r, -foot);
  s.lineTo(r, 0);
  s.absarc(0, 0, r, 0, PI, false);
  s.lineTo(-r, -foot);
  return new THREE.ShapeGeometry(s, 10);
}

/**
 * The brick oven, on the far left corner: a beehive of brick on a brick
 * pier, the courses going round it, an arched mouth toward the player
 * with a ring of pale stones round it and a warm light inside that
 * swells and fades, a loaf in the mouth against the light, and a square
 * chimney behind. The mouth is leaned well back so that from overhead
 * it is an arch of light and not a line.
 */
function BrickOven() {
  const base = WH + 0.07;
  const R = OVEN.r;
  const SQ = 0.9;
  // Where the mouth is: on the front of the dome, leaned back.
  const mouth: V3 = [OVEN.x, base + 0.11, OVEN.z + 0.33];
  const geo = useBuilt(() => {
    const dome = paintByFace(new THREE.SphereGeometry(R, 20, 7, 0, PI * 2, 0, PI / 2), (x, y, z) => {
      const row = Math.floor(Math.asin(Math.min(1, y / R)) / (PI / 2 / 7));
      const colN = Math.floor((Math.atan2(z, x) / (PI * 2) + 0.5) * 10 + (row % 2) * 0.5);
      const k = jit(row * 31 + colN * 7, 2);
      return tone(k > 0.8 ? '#9c563c' : k < 0.2 ? '#c98464' : BRICK, row * 13 + colN, 0.06);
    });
    const parts: Part[] = [...brickPier(), { g: dome, p: [OVEN.x, base, OVEN.z], s: [1, SQ, 1] }];
    // The courses: a line of mortar round the dome between each and the next.
    for (let k = 1; k <= 5; k++) {
      const lat = (k * PI) / 14;
      parts.push({ g: hoop(R * Math.cos(lat) + 0.004, 0.009, 22, 5), p: [OVEN.x, base + R * Math.sin(lat) * SQ, OVEN.z], c: MORTAR });
    }
    parts.push({ g: hoop(R + 0.01, 0.02, 22, 5), p: [OVEN.x, base + 0.012, OVEN.z], c: '#cdbf9f' });
    // The arch: dark, with a ring of pale stones round it, leaned back; and the loaf in it.
    const arch: Part[] = [{ g: mouthShape(0.19, 0.1), c: INK }];
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * PI;
      arch.push({ g: box(0.085, 0.07, 0.03), p: [Math.cos(a) * 0.215, Math.sin(a) * 0.215, 0.006], r: [0, 0, a + PI / 2], c: tone(i % 2 ? '#e6d8bc' : '#d6c6a6', i, 0.03) });
    }
    for (const s of [-1, 1]) arch.push({ g: box(0.07, 0.1, 0.03), p: [s * 0.215, -0.05, 0.006], c: '#dccdb0' });
    arch.push({ g: box(0.52, 0.035, 0.05), p: [0, -0.115, 0.012], c: '#d9cfba' });
    const archGeo = fuse(arch);
    archGeo.rotateX(-MOUTH_TILT);
    parts.push({ g: archGeo, p: mouth });
    // The chimney behind: a square stack of brick, a pale cap, the dark of the flue.
    const cy = (base + 0.2 + OVEN.chimneyTop) / 2;
    parts.push({ g: box(0.17, OVEN.chimneyTop - base - 0.2, 0.17), p: [OVEN.chimneyX, cy, OVEN.chimneyZ], c: '#a85f44' });
    for (let i = 1; i < 4; i++) parts.push({ g: box(0.176, 0.012, 0.176), p: [OVEN.chimneyX, base + 0.3 + i * 0.12, OVEN.chimneyZ], c: MORTAR });
    parts.push({ g: box(0.22, 0.035, 0.22), p: [OVEN.chimneyX, OVEN.chimneyTop - 0.017, OVEN.chimneyZ], c: '#d9cfba' });
    parts.push({ g: box(0.11, 0.006, 0.11), p: [OVEN.chimneyX, OVEN.chimneyTop + 0.002, OVEN.chimneyZ], c: INK });
    return fuse(parts);
  });
  // The light inside, and the loaf against it: their own meshes, because the light is not lit by anything.
  const light = useBuilt(() => {
    const g = mouthShape(0.155, 0.085);
    g.rotateX(-MOUTH_TILT);
    return g;
  });
  const loaf = useBuilt(() => {
    const g = fuse([
      { g: new THREE.CircleGeometry(0.07, 12, 0, PI), p: [0, -0.085, 0], s: [1, 0.7, 1], c: '#8a4f26' },
      { g: box(0.22, 0.014, 0.001), p: [0, -0.088, 0], c: '#6b3d20' },
    ]);
    g.rotateX(-MOUTH_TILT);
    return g;
  });
  const lamp = useRef<THREE.MeshBasicMaterial | null>(null);
  const halo = useRef<THREE.MeshBasicMaterial | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const k = glowAt(t);
      if (lamp.current) lamp.current.color.copy(GLOW_DIM).lerp(GLOW_BRIGHT, k);
      if (halo.current) halo.current.opacity = 0.1 + 0.16 * k;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const out = (d: number): V3 => [mouth[0], mouth[1] + d * Math.sin(MOUTH_TILT), mouth[2] + d * Math.cos(MOUTH_TILT)];
  return (
    <group>
      <Fused geo={geo} rough={0.85} />
      <mesh geometry={light} position={out(0.004)}>
        <meshBasicMaterial ref={lamp} color="#f6b455" toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={loaf} position={out(0.008)}>
        <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {/* The warmth spilling out onto the pier's top: a soft patch of light, never a beam. */}
      <mesh position={[OVEN.x, base + 0.012, OVEN.z + 0.3]} rotation={[-PI / 2, 0, 0]} scale={[1, 0.3, 1]}>
        <circleGeometry args={[0.3, 16]} />
        <meshBasicMaterial ref={halo} color="#ffc56a" transparent opacity={0.2} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * The tiered cake stand, on the far right corner. Three white plates on
 * a brass stem, each smaller than the one under it so that from
 * overhead all three show as rings: cupcakes round the bottom plate,
 * iced buns round the middle one, and a little frosted cake on top
 * with a cherry on it.
 */
export function cakeStandParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...casePier()];
  parts.push({ g: cyl(0.3, 0.3, 0.006, 20), p: [0, base + 0.004, 0], c: WHITE });
  parts.push({ g: cyl(0.07, 0.12, 0.05, 12), p: [0, base + 0.03, 0], c: BRASS });
  parts.push({ g: cyl(0.02, 0.02, 0.6, 8), p: [0, base + 0.32, 0], c: BRASS });
  const tiers: [number, number][] = [[0.29, 0.1], [0.2, 0.34], [0.115, 0.56]];
  tiers.forEach(([r, y], t) => {
    parts.push({ g: cyl(r, r - 0.03, 0.022, 22), p: [0, base + y, 0], c: WHITE });
    parts.push({ g: hoop(r, 0.01, 24, 5), p: [0, base + y + 0.011, 0], c: t === 1 ? '#e9c9c4' : '#e3cf9a' });
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.2;
    parts.push(moved(cupcake(i * 3 + 1, 1.15), [Math.cos(a) * 0.235, base + 0.111, Math.sin(a) * 0.235]));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.5;
    parts.push({ g: ball(0.045, 9, 6), p: [Math.cos(a) * 0.148, base + 0.351 + 0.022, Math.sin(a) * 0.148], s: [1, 0.6, 1], c: ICINGS[(i * 2 + 1) % ICINGS.length] });
    parts.push({ g: ball(0.012, 5, 4), p: [Math.cos(a) * 0.148, base + 0.351 + 0.052, Math.sin(a) * 0.148], c: i % 2 ? CREAM : '#b8324a' });
  }
  // The cake on top: two layers, frosted, piped round the edge, a cherry.
  parts.push({ g: cyl(0.085, 0.085, 0.1, 16), p: [0, base + 0.571 + 0.05, 0], c: '#f6e6de' });
  parts.push({ g: cyl(0.087, 0.087, 0.016, 16), p: [0, base + 0.571 + 0.05, 0], c: '#c98a8a' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    parts.push({ g: ball(0.018, 6, 4), p: [Math.cos(a) * 0.068, base + 0.571 + 0.106, Math.sin(a) * 0.068], c: WHITE });
  }
  parts.push({ g: ball(0.026, 8, 6), p: [0, base + 0.571 + 0.118, 0], c: '#b8324a' });
  return parts;
}

function CakeStand() {
  const geo = useBuilt(() => fuse(cakeStandParts()));
  return <Fused geo={geo} rough={0.55} />;
}

/** The far corners: the brick oven on the left, the cake stand on the right. */
export function BakeryCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <BrickOven /> : <CakeStand />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const BOARD_IN = 0.36;
const BOARD_FORE = 0.3;

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: on the left a round
 * bread board with half a loaf, the slices cut from it fanned out and
 * the bread knife beside them; on the right a plate of cookies.
 * Carried on a bracket in toward the board, because the posts stand at
 * the very edge of what a phone shows.
 */
export function BakeryShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostTreat left={left} post={theme.retreat.post} />}</group>;
}

export function breadBoardParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.27, 0.27, 0.03, 22), p: [0, 0.015, 0], c: '#c79a64' },
    { g: hoop(0.2, 0.006, 22, 4), p: [0, 0.031, 0], c: '#a87a4c' },
    { g: box(0.09, 0.03, 0.16), p: [0, 0.015, 0.32], c: '#c79a64' },
    { g: cyl(0.02, 0.02, 0.034, 8), p: [0, 0.015, 0.36], c: INK },
    // Half a loaf, its cut face toward the slices.
    { g: new THREE.SphereGeometry(0.13, 12, 8, 0, PI), p: [-0.06, 0.03, -0.02], r: [0, PI / 2, 0], s: [1, 0.8, 1.25], c: CRUST },
    { g: cyl(0.125, 0.125, 0.006, 12), p: [-0.056, 0.03, -0.02], r: [0, 0, PI / 2], s: [0.8, 1, 1], c: '#f3e3bf' },
  ];
  // Three slices fanned out: pale crumb, a rim of crust.
  for (let i = 0; i < 3; i++) {
    const x = 0.02 + i * 0.065;
    parts.push({ g: cyl(0.1, 0.1, 0.014, 12), p: [x, 0.038 + i * 0.004, 0.0 + i * 0.012], r: [0.0, 0, 0.18], s: [0.86, 1, 1.08], c: CRUST });
    parts.push({ g: cyl(0.082, 0.082, 0.004, 12), p: [x - 0.002, 0.048 + i * 0.004, 0.0 + i * 0.012], r: [0, 0, 0.18], s: [0.86, 1, 1.08], c: '#f3e3bf' });
  }
  // The bread knife: a steel blade, a dark wooden handle.
  parts.push({ g: box(0.03, 0.006, 0.22), p: [0.19, 0.036, -0.06], r: [0, 0.35, 0], c: STEEL });
  parts.push({ g: box(0.034, 0.02, 0.11), p: [0.134, 0.04, 0.094], r: [0, 0.35, 0], c: '#6b4a34' });
  return parts;
}

export function cookiePlateParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.27, 0.2, 0.03, 22), p: [0, 0.015, 0], c: WHITE },
    { g: hoop(0.25, 0.012, 22, 5), p: [0, 0.03, 0], c: '#9fbcb6' },
    { g: cyl(0.2, 0.2, 0.004, 20), p: [0, 0.032, 0], c: '#f3ead6' },
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.3;
    parts.push(moved(cookie(i * 5 + 2), [Math.cos(a) * 0.125, 0.034, Math.sin(a) * 0.125], a, 1.1));
  }
  parts.push(moved(cookie(41), [0.01, 0.05, -0.01], 0.4, 1.15));
  return parts;
}

function PostTreat({ left, post }: { left: boolean; post: string }) {
  const geo = useBuilt(() => {
    const treat = fuse(left ? breadBoardParts() : cookiePlateParts());
    const dx = left ? BOARD_IN : -BOARD_IN;
    treat.scale(0.9, 0.9, 0.9);
    treat.translate(dx, 1.3, BOARD_FORE);
    return fuse([
      { g: treat },
      rod([0, 1.18, 0], [dx, 1.3, BOARD_FORE], 0.03, BRASS, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: BRASS },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.55} />;
}

/* ── what stands about the shop ───────────────────────────────────── */

/** Props are mounted on the tray's own zero (ThemedArena.tsx); the shop floor is a hand lower. This stands a piece on the floor. */
function grounded(parts: Part[]): THREE.BufferGeometry {
  const g = fuse(parts);
  g.translate(0, GROUND, 0);
  return g;
}

/**
 * A sack of flour standing open on the origin: fat canvas, its top
 * rolled down into a collar, flour heaped in it. `scoop` leaves a
 * wooden scoop standing in the flour. From overhead: a ring of canvas
 * round a white heap.
 */
function openSackParts(seed: number, stripe: string, scoop: boolean): Part[] {
  const canvas = tone(SACK, seed, 0.045);
  const parts: Part[] = [
    { g: ball(0.5, 14, 9), p: [0, 0.2, 0], s: [0.5, 0.44, 0.44], c: canvas },
    { g: cyl(0.2, 0.235, 0.1, 14), p: [0, 0.39, 0], s: [1, 1, 0.9], c: canvas },
    { g: hoop(0.2, 0.038, 16, 6), p: [0, 0.44, 0], s: [1, 0.8, 0.9], c: tone('#d6c8a6', seed, 0.03) },
    { g: hoop(0.247, 0.012, 16, 4), p: [0, 0.26, 0], s: [1, 1, 0.88], c: stripe },
    { g: hoop(0.24, 0.007, 16, 4), p: [0, 0.31, 0], s: [1, 1, 0.88], c: stripe },
    { g: ball(0.5, 12, 7), p: [0, 0.44, 0], s: [0.36, 0.13, 0.32], c: FLOUR },
    { g: ball(0.5, 8, 6), p: [0.03, 0.47, -0.02], s: [0.2, 0.1, 0.18], c: WHITE },
  ];
  if (scoop) {
    parts.push({ g: cyl(0.045, 0.05, 0.12, 10), p: [-0.04, 0.5, 0.04], r: [1.1, 0.6, 0], c: '#b98652' });
    parts.push(rod([-0.01, 0.54, 0.08], [0.07, 0.6, 0.2], 0.016, '#8f6238', 0.016, 6));
  }
  return parts;
}

/**
 * A sack of flour not yet opened, lying flat with its length along x: a
 * canvas pillow sewn shut across each end, the two ears a sewn sack
 * has, and one broad stripe woven across its middle.
 */
function shutSackParts(seed: number, stripe: string): Part[] {
  const canvas = tone(SACK, seed, 0.045);
  const parts: Part[] = [
    { g: ball(0.5, 14, 9), p: [0, 0.095, 0], s: [0.58, 0.19, 0.38], c: canvas },
    { g: ball(0.5, 8, 7), p: [0, 0.097, 0], s: [0.1, 0.193, 0.376], c: stripe },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.03, 0.045, 0.28), p: [s * 0.275, 0.095, 0], c: '#cfc2a4' });
    for (const e of [-1, 1]) parts.push({ g: cone(0.04, 0.09, 4), p: [s * 0.3, 0.1, e * 0.15], r: [0, 0, -s * 1.2], c: '#d9ccae' });
  }
  return parts;
}

/**
 * Sacks of flour: two standing open, flour heaped in them and a scoop
 * in one, a third lying shut in front of them, and flour that has got
 * out onto the floor.
 */
export function FlourSacks({ seed, out = 1 }: { seed: number; out?: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      moved(openSackParts(seed, '#7f96b0', true), [out * 0.06, 0, -0.18], 0.3),
      moved(openSackParts(seed + 5, '#b8706a', false), [-out * 0.1, 0, 0.24], -0.2, 0.86),
      moved(shutSackParts(seed + 9, '#7f96b0'), [out * 0.04, 0, 0.62], out * 0.2, 0.9),
    ];
    parts.push(disc(0.17, FLOUR, [-out * 0.3, 0.006, -0.1], 14));
    parts.push(disc(0.09, FLOUR, [-out * 0.36, 0.007, 0.08], 10));
    parts.push({ g: ball(0.5, 9, 6), p: [-out * 0.3, 0.02, -0.1], s: [0.2, 0.06, 0.18], c: WHITE });
    return grounded(parts);
  }, [seed, out]);
  return <Fused geo={geo} rough={0.9} />;
}

/**
 * The kneading table: a maple top on four legs, floured where the
 * dough is worked, a rolling pin laid down at the near end, a bowl of
 * flour and a scraper. The dough and the baker are the life's.
 */
export function KneadTable() {
  const geo = useBuilt(() => {
    const { width: W, length: L, top: H } = TABLE;
    const parts: Part[] = [{ g: box(W, 0.05, L), p: [0, H - 0.025, 0], c: MAPLE }];
    for (let i = 0; i < 4; i++) parts.push({ g: box(W, 0.004, 0.012), p: [0, H + 0.001, -L / 2 + ((i + 1) / 5) * L], c: '#c2a074' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: box(0.06, H - 0.05, 0.06), p: [sx * (W / 2 - 0.06), (H - 0.05) / 2, sz * (L / 2 - 0.06)], c: '#b89466' });
    parts.push({ g: box(W - 0.12, 0.04, 0.03), p: [0, 0.16, L / 2 - 0.06], c: '#b89466' });
    // Flour, where the dough is worked.
    parts.push(disc(0.3, FLOUR, [0, H + 0.003, -0.24], 16));
    parts.push(disc(0.15, FLOUR, [0.18, H + 0.004, -0.02], 10));
    parts.push(disc(0.12, FLOUR, [-0.2, H + 0.004, 0.0], 10));
    // The rolling pin, laid across the near end.
    parts.push({ g: cyl(0.045, 0.045, 0.32, 10), p: [-0.02, H + 0.045, 0.3], r: [0, 0.12, PI / 2], c: '#b98652' });
    for (const s of [-1, 1]) parts.push({ g: cyl(0.02, 0.02, 0.09, 8), p: [-0.02 + s * 0.203, H + 0.045, 0.3 - s * 0.025], r: [0, 0.12, PI / 2], c: '#8f6238' });
    // A bowl of flour, and the scraper.
    parts.push({ g: cyl(0.1, 0.075, 0.07, 14), p: [0.23, H + 0.035, 0.1], c: '#9fbcb6' });
    parts.push({ g: cyl(0.088, 0.088, 0.008, 14), p: [0.23, H + 0.068, 0.1], c: FLOUR });
    parts.push({ g: box(0.11, 0.008, 0.085), p: [-0.23, H + 0.006, 0.16], r: [0, 0.4, 0], c: STEEL });
    parts.push({ g: box(0.11, 0.022, 0.022), p: [-0.248, H + 0.014, 0.202], r: [0, 0.4, 0], c: '#8f6238' });
    return grounded(parts);
  });
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * The cooling rack: a steel frame on legs with wires across it, three
 * round loaves just out of the oven on it (the steam off them is the
 * life's) and two baguettes along one side.
 */
export function CoolingRack({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const { width: W, length: L, top: H } = RACK;
    const parts: Part[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) parts.push(rod([sx * (W / 2 - 0.03), 0, sz * (L / 2 - 0.03)], [sx * (W / 2 - 0.03), H, sz * (L / 2 - 0.03)], 0.016, '#9aa2aa', 0.016, 6));
      parts.push(rod([sx * (W / 2 - 0.03), H, -L / 2 + 0.03], [sx * (W / 2 - 0.03), H, L / 2 - 0.03], 0.016, STEEL, 0.016, 6));
      parts.push(rod([-W / 2 + 0.03, H, sx * (L / 2 - 0.03)], [W / 2 - 0.03, H, sx * (L / 2 - 0.03)], 0.016, STEEL, 0.016, 6));
    }
    for (let i = 1; i < 12; i++) parts.push({ g: box(W - 0.06, 0.008, 0.012), p: [0, H, -L / 2 + 0.03 + (i / 12) * (L - 0.06)], c: STEEL });
    // The floor under it shows through: a tray of crumbs on the lower rail.
    parts.push({ g: box(W - 0.1, 0.012, L - 0.1), p: [0, 0.14, 0], c: '#8f979f' });
    HOT_LOAVES.forEach(([x, z], i) => parts.push(moved(boule(0.15, seed + i * 3), [x, H + 0.006, z])));
    parts.push(moved(baguette(0.4, seed + 20, 0.044), [0.27, H + 0.006, -0.3], PI / 2 + 0.05));
    parts.push(moved(baguette(0.4, seed + 21, 0.044), [0.27, H + 0.006, 0.34], PI / 2 - 0.06));
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.7} />;
}

/** The stool the cat sleeps on: three splayed legs, a round seat, a fat cushion with a button in the middle. */
export function CatStool() {
  const geo = useBuilt(() => {
    const H = STOOL.top;
    const parts: Part[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2 + 0.5;
      parts.push(rod([Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [Math.cos(a) * 0.17, H - 0.1, Math.sin(a) * 0.17], 0.03, '#8f6238', 0.026, 7));
    }
    parts.push({ g: hoop(0.2, 0.014, 16, 5), p: [0, 0.2, 0], c: '#8f6238' });
    parts.push({ g: cyl(STOOL.r, STOOL.r - 0.02, 0.045, 20), p: [0, H - 0.085, 0], c: WOOD });
    parts.push({ g: cyl(STOOL.r - 0.035, STOOL.r - 0.02, 0.07, 20), p: [0, H - 0.035, 0], c: '#8fa3b5' });
    parts.push({ g: hoop(STOOL.r - 0.028, 0.014, 22, 5), p: [0, H - 0.004, 0], c: '#e9dfc8' });
    parts.push({ g: cyl(STOOL.r - 0.05, STOOL.r - 0.04, 0.012, 20), p: [0, H - 0.002, 0], c: '#9db0c0' });
    return grounded(parts);
  });
  return <Fused geo={geo} rough={0.85} />;
}

/** How far the chalkboard is leaned back from upright: well back, so the camera overhead reads it. */
export const CHALK_LEAN = 0.98;

/** A line of chalk on the board from one point to another, in the board's own upright plane. */
function chalk(a: [number, number], b: [number, number], c: string, w = 0.014): Part {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { g: box(len, w, 0.004), p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.02], r: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], c };
}
/** A chalk outline: an ellipse, or part of one. */
function chalkRing(cx: number, cy: number, rx: number, ry: number, c: string, from = 0, to = PI * 2, turn = 0): Part[] {
  const parts: Part[] = [];
  const n = Math.max(6, Math.round(((to - from) / (PI * 2)) * 18));
  const at = (k: number): [number, number] => {
    const a = from + (k / n) * (to - from);
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    return [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)];
  };
  for (let k = 0; k < n; k++) parts.push(chalk(at(k), at(k + 1), c));
  return parts;
}

/**
 * The shop's chalkboard: a board in a wooden frame on an easel, leaned
 * well back. Nothing is written on it. Loaves are drawn on it in
 * chalk: a round loaf with three cuts across it, a long loaf with
 * its slashes, and a pretzel.
 */
export function chalkboardParts(): Part[] {
  const W = 0.62;
  const Hh = 0.8;
  const CHALK = '#f2efe6';
  const YELLOW = '#efe0a8';
  const PINK = '#eccac4';
  const face: Part[] = [
    { g: box(W, Hh, 0.03), c: '#35433d' },
    { g: box(W - 0.02, Hh - 0.02, 0.004), p: [0, 0, 0.016], c: '#3c4b44' },
  ];
  for (const s of [-1, 1]) {
    face.push({ g: box(0.045, Hh + 0.05, 0.045), p: [s * (W / 2 + 0.01), 0, 0.004], c: WOOD });
    face.push({ g: box(W + 0.065, 0.045, 0.045), p: [0, s * (Hh / 2 + 0.01), 0.004], c: '#b98652' });
  }
  // The round loaf, top left: its outline, three cuts.
  face.push(...chalkRing(-0.12, 0.2, 0.13, 0.1, CHALK));
  for (let i = -1; i <= 1; i++) face.push(chalk([-0.12 + i * 0.07 - 0.025, 0.17], [-0.12 + i * 0.07 + 0.025, 0.25], YELLOW));
  // The long loaf, across the middle, tipped: two sides, two round ends, four slashes.
  face.push(...chalkRing(0.02, -0.06, 0.24, 0.062, CHALK, 0, PI * 2, 0.35));
  for (let i = 0; i < 4; i++) {
    const k = (i - 1.5) * 0.095;
    const cx = 0.02 + k * Math.cos(0.35);
    const cy = -0.06 + k * Math.sin(0.35);
    face.push(chalk([cx - 0.008, cy - 0.035], [cx + 0.03, cy + 0.035], YELLOW));
  }
  // The pretzel, bottom: a wide ring, its arms crossed over.
  face.push(...chalkRing(-0.06, -0.27, 0.12, 0.085, PINK, 0.35 * PI, 2.65 * PI));
  face.push(chalk([-0.115, -0.2], [0.0, -0.32], PINK));
  face.push(chalk([-0.005, -0.2], [-0.12, -0.32], PINK));
  // Crumbs: a few dots, and a little steam off the round loaf, three short strokes.
  for (const [x, y] of [[0.2, 0.26], [0.23, 0.17], [0.17, 0.12], [0.2, -0.28], [0.15, -0.33]] as const) face.push({ g: box(0.016, 0.016, 0.004), p: [x, y, 0.02], c: CHALK });
  for (let i = -1; i <= 1; i++) face.push(chalk([-0.12 + i * 0.06, 0.32], [-0.105 + i * 0.06, 0.365], CHALK, 0.01));
  const board = fuse(face);
  // Leaned back about its foot.
  board.translate(0, Hh / 2 + 0.06, 0);
  board.rotateX(-CHALK_LEAN);
  const topY = (Hh + 0.06) * Math.cos(CHALK_LEAN);
  const topZ = -(Hh + 0.06) * Math.sin(CHALK_LEAN);
  return [
    { g: board, p: [0, 0.03, 0.3] },
    // The easel's back legs and its foot rail.
    rod([-0.26, 0, -0.52], [-0.24, topY * 0.9, topZ * 0.9 + 0.3], 0.02, WOOD, 0.02, 6),
    rod([0.26, 0, -0.52], [0.24, topY * 0.9, topZ * 0.9 + 0.3], 0.02, WOOD, 0.02, 6),
    { g: box(0.7, 0.04, 0.06), p: [0, 0.03, 0.32], c: '#b98652' },
    // A stub of chalk and a cloth on the rail.
    { g: cyl(0.014, 0.014, 0.07, 6), p: [0.2, 0.062, 0.33], r: [0, 0.3, PI / 2], c: CHALK },
    { g: box(0.12, 0.02, 0.07), p: [-0.2, 0.06, 0.33], r: [0, 0.2, 0], c: '#9fbcb6' },
  ];
}

export function LoafChalkboard() {
  const geo = useBuilt(() => grounded(chalkboardParts()));
  return <Fused geo={geo} rough={0.9} />;
}

/**
 * A shelf of jars: three steps of painted wood, each a jar's height
 * above the one in front so that from overhead every jar shows, and
 * jars along each: jam, honey, sugar, cocoa, a round lid on every one.
 */
export function JarShelf({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const W = 1.0;
    for (let step = 0; step < 3; step++) {
      const h = 0.16 + step * 0.2;
      const z = 0.24 - step * 0.24;
      parts.push({ g: box(W, h, 0.24), p: [0, h / 2, z], c: tone(CREAM, step, 0.02) });
      parts.push({ g: box(W + 0.02, 0.02, 0.25), p: [0, h, z], c: CASE });
      for (let i = 0; i < 5; i++) {
        const q = seed + step * 11 + i * 3;
        const x = (i - 2) * (W / 5.2) + (jit(q, 1) - 0.5) * 0.02;
        const tall = 0.13 + jit(q, 2) * 0.05;
        const r = 0.075;
        const what = JAMS[Math.floor(jit(q, 3) * JAMS.length)];
        parts.push({ g: cyl(r, r, tall, 12), p: [x, h + 0.01 + tall / 2, z], c: what });
        parts.push({ g: cyl(r * 0.92, r, 0.012, 12), p: [x, h + 0.01 + tall + 0.006, z], c: tone(what, q, 0.1) });
        parts.push({ g: cyl(0.048, 0.052, 0.026, 12), p: [x, h + 0.01 + tall + 0.022, z], c: jit(q, 4) > 0.5 ? BRASS : CREAM });
        // A paper label on its front: blank.
        parts.push({ g: box(0.07, 0.05, 0.004), p: [x, h + 0.01 + tall * 0.5, z + r + 0.001], c: '#f6efdc' });
      }
    }
    for (const s of [-1, 1]) parts.push({ g: box(0.03, 0.6, 0.74), p: [s * (W / 2 + 0.015), 0.3, 0], c: CASE });
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.5} />;
}

/**
 * The shop counter: a painted cupboard with a pale stone top, a brass
 * bell on it to ring for the baker, a plate of cookies, and a paper
 * bag with two baguettes standing in it.
 */
export function CounterBell({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: box(1.0, 0.5, 0.52), p: [0, 0.25, 0], c: CASE },
      { g: box(0.42, 0.34, 0.006), p: [-0.25, 0.25, 0.262], c: CASE_DEEP },
      { g: box(0.42, 0.34, 0.006), p: [0.25, 0.25, 0.262], c: CASE_DEEP },
      { g: box(1.01, 0.02, 0.53), p: [0, 0.06, 0], c: BRASS },
      { g: box(1.08, 0.04, 0.6), p: [0, 0.52, 0], c: '#ece6da' },
      // The bell: a dark foot, a brass dome, the button on top.
      { g: cyl(0.105, 0.115, 0.02, 16), p: [0, 0.55, 0.05], c: '#4a3f36' },
      { g: new THREE.SphereGeometry(0.095, 14, 8, 0, PI * 2, 0, PI / 2), p: [0, 0.56, 0.05], s: [1, 0.8, 1], c: BRASS },
      { g: cyl(0.014, 0.014, 0.03, 6), p: [0, 0.645, 0.05], c: '#a8863c' },
      { g: ball(0.024, 8, 6), p: [0, 0.668, 0.05], c: '#e3c26c' },
      { g: ball(0.03, 6, 5), p: [0.03, 0.61, 0.09], s: [1, 0.5, 1], c: '#f3e2a8' },
      // The paper bag, its top folded, two baguettes standing out of it.
      { g: box(0.2, 0.26, 0.14), p: [0.34, 0.67, -0.06], r: [0, 0.2, 0], c: '#c9a97a' },
      { g: box(0.205, 0.03, 0.145), p: [0.34, 0.79, -0.06], r: [0, 0.2, 0], c: '#b8966a' },
      rod([0.31, 0.6, -0.06], [0.27, 1.02, -0.2], 0.042, CRUST, 0.036, 8),
      rod([0.37, 0.6, -0.05], [0.42, 0.98, -0.22], 0.042, GOLDEN, 0.036, 8),
    ];
    // The plate of cookies.
    parts.push({ g: cyl(0.16, 0.12, 0.02, 16), p: [-0.32, 0.55, 0.04], c: WHITE });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + 0.4;
      parts.push(moved(cookie(seed + i), [-0.32 + Math.cos(a) * 0.065, 0.562, 0.04 + Math.sin(a) * 0.065], a));
    }
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.55} />;
}

/**
 * A basket of baguettes: a round wicker basket, a cloth in it, and the
 * loaves standing in it fanned out, so that from overhead it is a ring
 * with loaves leaning out of it all round.
 */
export function BaguetteBasket({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.27, 0.2, 0.36, 16), p: [0, 0.18, 0], c: WICKER },
      { g: hoop(0.27, 0.024, 18, 6), p: [0, 0.36, 0], c: '#a87c44' },
      { g: cyl(0.245, 0.245, 0.01, 16), p: [0, 0.35, 0], c: '#efe5cc' },
    ];
    for (const y of [0.1, 0.2, 0.29]) parts.push({ g: hoop(0.215 + y * 0.17, 0.012, 18, 4), p: [0, y, 0], c: '#a87c44' });
    // The cloth, its corners over the rim.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + 0.6;
      parts.push({ g: cone(0.09, 0.16, 4), p: [Math.cos(a) * 0.27, 0.33, Math.sin(a) * 0.27], r: [PI, a, 0], c: i % 2 ? '#e9c1b9' : '#f6efe0' });
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * PI * 2 + jit(seed, i) * 0.3;
      const lean = 0.16 + jit(seed, i + 10) * 0.12;
      const from: V3 = [Math.cos(a) * 0.07, 0.1, Math.sin(a) * 0.07];
      const to: V3 = [Math.cos(a) * (0.07 + lean), 0.72 + jit(seed, i + 20) * 0.12, Math.sin(a) * (0.07 + lean)];
      parts.push(rod(from, to, 0.05, tone(i % 2 ? CRUST : GOLDEN, seed + i, 0.07), 0.04, 8));
      parts.push({ g: ball(0.04, 8, 6), p: to, c: tone(i % 2 ? CRUST : GOLDEN, seed + i, 0.07) });
      parts.push({ g: ball(0.022, 6, 4), p: [to[0], to[1] + 0.028, to[2]], s: [1, 0.5, 1], c: BLOOM });
    }
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.85} />;
}

/**
 * Rolling pins: three of them, a big one, a middling one and a little
 * one, laid side by side on a low bench with a floured cloth under
 * them, and a wooden spoon.
 */
export function RollingPins({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: box(0.6, 0.05, 0.84), p: [0, 0.26, 0], c: '#8f6238' },
      { g: box(0.5, 0.008, 0.7), p: [0, 0.289, 0], r: [0, 0.06, 0], c: '#f3ead6' },
      { g: box(0.5, 0.009, 0.05), p: [0, 0.29, -0.2], r: [0, 0.06, 0], c: '#9fbcb6' },
      { g: box(0.5, 0.009, 0.05), p: [0, 0.29, 0.22], r: [0, 0.06, 0], c: '#9fbcb6' },
    ];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: box(0.06, 0.24, 0.06), p: [sx * 0.25, 0.12, sz * 0.36], c: '#7a5230' });
    const pins: [number, number, number, string][] = [[-0.24, 0.5, 0.055, '#c79a64'], [0.0, 0.42, 0.047, '#a8663c'], [0.2, 0.34, 0.04, '#e0c292']];
    pins.forEach(([z, len, r, c], i) => {
      const yaw = (jit(seed, i) - 0.5) * 0.24;
      parts.push(moved([
        { g: cyl(r, r, len * 0.62, 10), p: [0, r, 0], r: [0, 0, PI / 2], c },
        { g: cyl(r * 0.42, r * 0.42, len * 0.19, 8), p: [-len * 0.405, r, 0], r: [0, 0, PI / 2], c: '#7a5230' },
        { g: cyl(r * 0.42, r * 0.42, len * 0.19, 8), p: [len * 0.405, r, 0], r: [0, 0, PI / 2], c: '#7a5230' },
        { g: ball(r * 0.5, 6, 5), p: [-len * 0.5, r, 0], c: '#7a5230' },
        { g: ball(r * 0.5, 6, 5), p: [len * 0.5, r, 0], c: '#7a5230' },
      ], [0, 0.293, z], yaw));
    });
    // The wooden spoon, at the near end.
    parts.push(rod([-0.2, 0.3, 0.36], [0.12, 0.3, 0.38], 0.014, '#d9b88a', 0.014, 6));
    parts.push({ g: ball(0.5, 8, 6), p: [0.17, 0.3, 0.383], s: [0.12, 0.03, 0.075], c: '#d9b88a' });
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.8} />;
}
