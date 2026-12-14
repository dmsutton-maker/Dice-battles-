import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { fringeAt, GROUND, jit, LANE, POOL, POOL_LONG, POOL_WIDE, SLIDE, slideAt, watchAt } from './swimmingpoolPlace';
import type { ArenaTheme } from './themeData';

/*
  The Swimming Pool's own pieces (coin shop, built 14 Dec 2026): the
  walls, which are a pool's walls (aqua tile with waves along it, a
  coping of warm sandstone with a row of small tiles let into its
  inner edge and a mosaic rosette in the slabs nothing lies on, a
  candy-striped lane rope laid along the coping's outer edge, chrome
  ladders, and what swimmers leave lying about, a rubber duck among
  it); the lifeguard's chair on one far corner and the spiral slide
  on the other; a lifebuoy and a kickboard on the retreat's posts; the
  two lap pools' basins, kerbs and lane ropes; and what stands on the
  paving: sun loungers, parasols, a towel rack, a shower and palms in
  tubs. What moves is the life's (swimmingpoolLife.tsx), but for the
  lifeguard's head and the parasols' fringes, which belong to their
  pieces.

  The camera looks almost straight down, so everything is designed from
  above first: a lifebuoy is a striped ring, a kickboard a round-nosed
  slab, a lounger a striped cushion with its head end raised, a palm a
  rosette of fronds, the slide a snail's shell of flume.

  Everything that stands still is fused into one geometry per piece
  with its colors on the vertices, so a piece is one draw call. Thin
  things (a stripe, a tile's wave, a rung on a wall) are one flat face
  each, never a box. Placed from a hash of where it stands, never the
  random function, so the pool is the same every round.

  Colors: warm sandstone, aqua tile, navy, chrome, and the muted coral,
  mint, butter and sky of pool toys; every one is duller than the
  dice's face color nearest it, and nothing is plain white. No
  lettering and no numbers anywhere.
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

export const CREAM = '#d9cdb0';
export const CREAM_DEEP = '#c4b694';
/** The coping and the kerbs: warm sandstone, a long way from white, and lighter than the paving it lies on. */
export const STONE = '#cfb484';
export const STONE_DEEP = '#b3945f';
/** The ochre of the floor's mosaic sun, for the rosettes let into the coping. */
export const OCHRE = '#c79a42';
export const CORAL = '#da7e6a';
export const MINT = '#5fb0a4';
export const BUTTER = '#e3c05c';
export const SKY = '#7fb8d8';
export const TILE = '#3f93b8';
export const TILE_DEEP = '#2f7aa2';
export const TILE_PALE = '#8cc8dc';
export const NAVY = '#1f3a82';
export const CHROME = '#c2cad4';
export const TERRACOTTA = '#b8674e';
export const LEAF = '#3f8f55';
export const LEAF_PALE = '#5aa868';
/** What pool toys come in. */
export const TOYS = [CORAL, MINT, BUTTER, SKY] as const;

const tmpColor = new THREE.Color();
const tmpColor2 = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two slabs of the coping are quite alike. */
export function tone(hex: string, seed: number, spread = 0.05): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}
/** One of a list, by a whole number that may be below zero: the list goes round. */
function pick<T>(list: readonly T[], n: number): T {
  const k = Math.floor(n) % list.length;
  return list[k < 0 ? k + list.length : k];
}
/** A color part of the way to another. */
function blend(a: string, b: string, k: number): string {
  tmpColor.set(a).lerp(tmpColor2.set(b), k);
  return `#${tmpColor.getHexString()}`;
}

export function Fused({ geo, rough = 0.6, metal = 0 }: { geo: THREE.BufferGeometry; rough?: number; metal?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} metalness={metal} side={THREE.DoubleSide} />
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

/** One flat face lying face up, `w` along x and `d` along z: a stripe, a line, a tile. */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
/** One flat face standing upright, facing along z. */
const card = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 12): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
/** Moves a list of parts as one: turned about the upright by `yaw`, then set down at `at`. */
function moved(parts: Part[], at: V3, yaw = 0, scale = 1): Part {
  const g = fuse(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  if (yaw) g.rotateY(yaw);
  g.translate(at[0], at[1], at[2]);
  return { g };
}

/* ── what swimmers leave lying about ──────────────────────────────── */

/** How big a lifebuoy is: to the middle of its ring, and how fat the ring. */
export const BUOY = { r: 0.125, tube: 0.048 } as const;

/**
 * A lifebuoy lying flat on the origin: a fat ring, cream, with four
 * bands of coral round it. From overhead: a striped ring, which is all
 * anybody needs to know it.
 */
export function lifebuoyParts(r: number = BUOY.r, tube: number = BUOY.tube, band: string = CORAL, around = 16, across = 6): Part[] {
  const ring = new THREE.TorusGeometry(r, tube, across, around);
  ring.rotateX(PI / 2);
  const g = paintByFace(ring, (x, _y, z) => {
    // A band on each of the four sides, the cream between them at the corners.
    const a = ((Math.atan2(z, x) + PI * 2 + PI / 4) % (PI / 2)) / (PI / 2);
    return a > 0.27 && a < 0.73 ? band : CREAM;
  });
  return [{ g, p: [0, tube, 0] }];
}

/** A kickboard lying flat on the origin, its round nose toward -z: a slab of foam with a paler stripe across it. */
export function kickboardParts(color: string, long = 0.4, wide = 0.27): Part[] {
  const body = long - wide / 2;
  return [
    { g: box(wide, 0.03, body), p: [0, 0.015, wide / 4], c: color },
    { g: cyl(wide / 2, wide / 2, 0.03, 10), p: [0, 0.015, wide / 4 - body / 2], c: color },
    { g: lid(wide * 0.72, 0.045), p: [0, 0.032, wide / 4 + body * 0.16], c: blend(color, '#fff6e0', 0.55) },
    { g: lid(wide * 0.5, 0.03), p: [0, 0.032, wide / 4 + body * 0.36], c: blend(color, '#fff6e0', 0.55) },
  ];
}

/** A pool noodle lying along x on the origin, `long` long. */
export function noodleParts(color: string, long: number, bend = 0): Part[] {
  const half = long / 2;
  return [
    rod([-half, 0.036, bend], [0, 0.036, -bend], 0.036, color, 0.036, 6),
    rod([0, 0.036, -bend], [half, 0.036, bend], 0.036, color, 0.036, 6),
  ];
}

/** A towel folded flat on the origin, `w` along x and `d` along z, stripes of cream across it. */
export function towelParts(color: string, w = 0.3, d = 0.22): Part[] {
  const parts: Part[] = [{ g: box(w, 0.03, d), p: [0, 0.015, 0], c: color }];
  for (const k of [-0.3, 0, 0.3]) parts.push({ g: lid(w * 0.13, d), p: [k * w, 0.032, 0], c: CREAM });
  return parts;
}

/** A pair of flip-flops on the origin, toes toward -z, kicked off a little apart. */
export function flipFlopParts(color: string, size = 1): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    const sole = new THREE.CircleGeometry(0.5, 8);
    sole.rotateX(-PI / 2);
    sole.scale(0.085 * size, 1, 0.19 * size);
    sole.rotateY(s * 0.12);
    parts.push({ g: sole, p: [s * 0.06 * size, 0.006, s * 0.012 * size], c: color });
    // The strap: a V from the toe post back to each side.
    for (const e of [-1, 1]) {
      const strap = lid(0.012 * size, 0.085 * size);
      strap.rotateY(e * 0.5 + s * 0.12);
      parts.push({ g: strap, p: [s * 0.06 * size + e * 0.018 * size, 0.009, s * 0.012 * size - 0.02 * size], c: CREAM });
    }
  }
  return parts;
}

/* ── the walls ────────────────────────────────────────────────────── */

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
/** The turn that carries a piece's own +z to point out of the tray on this wall. */
const outOf = (run: Run) => Math.atan2(run.nx, run.nz);

/** How thick the coping is: the top of the walls is this much above the wall's own top. */
export const COPING = 0.05;
const TOP = WH + COPING;
/** The lane rope laid along the coping: how far in from the wall's outer face its middle is, how big a float is and how far apart. */
export const ROPE = { inset: 0.068, r: 0.043, long: 0.1, pitch: 0.118 } as const;
/** Where along a long wall, from its far end, the two ladders are, and how far apart a ladder's rails. */
export const LADDERS: readonly number[] = [2.75, 7.1];
export const LADDER = { apart: 0.3, r: 0.16, tube: 0.018 } as const;
/** How far up the wall's inner face the row of waves is, and how big a wave. */
export const WAVES = { y: WH - 0.42, r: 0.2, pitch: 0.46 } as const;

/** A flat fan standing on a wall's inner face: half a disc, round side up, `d` proud of the wall. */
function waveOn(run: Run, s: number, y: number, r: number, d: number, steps = 6): THREE.BufferGeometry {
  const pts: number[] = [];
  const at = (a: number) => on(run, s + Math.cos(a) * r, -(T / 2 + d), y + Math.sin(a) * r);
  const mid = on(run, s, -(T / 2 + d), y);
  for (let i = 0; i < steps; i++) {
    pts.push(...mid, ...at((i / steps) * PI), ...at(((i + 1) / steps) * PI));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pts.length / 3) * 2), 2));
  const normal = new Float32Array(pts.length);
  for (let i = 0; i < normal.length; i += 3) {
    normal[i] = -run.nx;
    normal[i + 2] = -run.nz;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return g;
}

/** A pool ladder's two rails, on the origin with the tray toward -z: each an arch of chrome tube over the coping's inner edge. */
function ladderRailParts(): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    const arch = new THREE.TorusGeometry(LADDER.r, LADDER.tube, 5, 10, PI);
    arch.rotateY(PI / 2);
    parts.push({ g: arch, p: [(s * LADDER.apart) / 2, 0, -T / 2 + LADDER.r + 0.014], c: CHROME });
    parts.push({ g: cyl(0.03, 0.034, 0.014, 8), p: [(s * LADDER.apart) / 2, 0.007, -T / 2 + LADDER.r * 2 + 0.014], c: CHROME });
  }
  return parts;
}

/**
 * The walls: what is solid. All four are topped with a coping of warm
 * sandstone slabs, tiles let into it (trimParts), a candy-striped
 * lane rope laid along its outer edge.
 * On the coping, one thing to a slab or so: lifebuoys, kickboards,
 * pool noodles, folded towels, flip-flops; two chrome ladders
 * on each long wall, one on the near wall. The faces a player sees
 * (the far wall's and the two long walls' inner faces) are tiled:
 * aqua, a navy band along the foot, a row of waves, a pale line under
 * the coping, and the ladders' rails and rungs going down them.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function wallParts(): Part[] {
  // The right-hand wall is the left-hand one seen in a mirror, built as the left and turned over, so the two cannot differ.
  return [{ g: fuse(runParts(RUNS[0], true)) }, { g: mirrored(fuse(runParts(RUNS[0], false))) }, ...runParts(RUNS[2], true), ...runParts(RUNS[3], true)];
}

/** A fused piece seen in a mirror standing on the board's middle line: left for right, its faces turned to face out again. */
function mirrored(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name);
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  // Turned over, every triangle winds the other way: swap two of its corners back.
  for (const name of ['position', 'normal', 'color', 'uv']) {
    const a = g.getAttribute(name);
    if (!a) continue;
    const size = a.itemSize;
    const arr = a.array as Float32Array;
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < size; k++) {
        const t = arr[(i + 1) * size + k];
        arr[(i + 1) * size + k] = arr[(i + 2) * size + k];
        arr[(i + 2) * size + k] = t;
      }
    }
  }
  return g;
}

/** The tiles let into the coping: how big one of the waterline row is, how far in from the inner face its middle is, and how big a rosette's tile is. */
export const TRIM = { tile: 0.068, pitch: 0.078, inset: 0.052, rosette: 0.062 } as const;
/** Where along a long wall, the far wall and the near wall a rosette is let into the coping: the slabs nothing lies on. */
export const ROSETTES: readonly (readonly number[])[] = [
  [0.78, 2.22, 3.25, 6.78, 7.58, 8.48],
  [1.02, 3.58],
  [0.26, 4.36],
];
/** Where along a long wall the rubber duck sits. */
export const DUCK_AT = 4.25;

/** A rubber duck on the origin, looking toward +z: butter yellow, a coral bill. From above: a round body, a round head, a bill. */
export function duckParts(): Part[] {
  return [
    { g: ball(0.5, 9, 6), p: [0, 0.051, -0.01], s: [0.13, 0.1, 0.16], c: BUTTER },
    { g: ball(0.5, 6, 4), p: [0, 0.07, -0.1], s: [0.05, 0.05, 0.07], c: '#d4ae4a' },
    { g: ball(0.047, 8, 6), p: [0, 0.118, 0.05], c: BUTTER },
    { g: box(0.04, 0.016, 0.045), p: [0, 0.11, 0.105], c: CORAL },
    { g: ball(0.01, 4, 3), p: [-0.03, 0.135, 0.075], c: '#2a2f3a' },
    { g: ball(0.01, 4, 3), p: [0.03, 0.135, 0.075], c: '#2a2f3a' },
  ];
}

/**
 * What is let into a wall's coping, flat in the stone: a row of small
 * tiles along the inner edge, as a pool has at its waterline (navy,
 * aqua and pale by turns, every one its own shade), and on the slabs
 * nothing lies on, a rosette of nine tiles, an ochre one in the
 * middle as the floor's sun is.
 */
function trimParts(run: Run, from: number, to: number, parts: Part[]): void {
  const yaw = yawOf(run);
  const y = TOP + 0.0015;
  const L = to - from;
  const count = Math.floor((L - 0.02) / TRIM.pitch);
  const o = -(T / 2) + TRIM.inset;
  const hues = [NAVY, TILE, TILE_PALE, TILE] as const;
  for (let i = 0; i < count; i++) {
    const s = (from + to) / 2 + (i - (count - 1) / 2) * TRIM.pitch;
    parts.push({ g: lid(TRIM.tile, TRIM.tile), p: on(run, s, o, y), r: [0, yaw, 0], c: tone(hues[i % 4], run.id * 7 + i * 1.3, 0.07) });
  }
  const R = TRIM.rosette;
  for (const s of ROSETTES[run.long ? 0 : run.id === 2 ? 1 : 2]) {
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const c = a === 0 && b === 0 ? OCHRE : a === 0 || b === 0 ? NAVY : TILE;
        parts.push({ g: lid(R - 0.008, R - 0.008), p: on(run, s + a * R, 0.03 + b * R, y), r: [0, yaw, 0], c: tone(c, s * 11 + a * 3 + b, 0.06) });
      }
    }
  }
}

/** One wall: its coping, its rope, what lies on it, and its inner face. `first` picks which of two sets of colors a long wall's things are in. */
function runParts(run: Run, first: boolean): Part[] {
  const parts: Part[] = [];
  {
    const yaw = yawOf(run);
    const out = outOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const mid = (from + to) / 2;
    const L = to - from;
    const set = (s: number, o: number, pieces: Part[], spin = 0, scale = 1) => parts.push(moved(pieces, on(run, s, o, TOP), out + spin, scale));

    // The coping: slabs of warm sandstone, each its own shade, a joint between them, a hair proud of the inner face.
    const slabs = Math.round(L / 0.62);
    const slab = L / slabs;
    for (let i = 0; i < slabs; i++) {
      parts.push({ g: box(slab - 0.014, COPING, T + 0.02), p: on(run, from + (i + 0.5) * slab, 0.006, WH + COPING / 2), r: [0, yaw, 0], c: tone(STONE, run.id * 31 + i * 1.7, 0.075) });
    }
    trimParts(run, from, to, parts);
    // The lane rope along the outer edge: a cord, and floats on it, three coral and three cream by turns.
    const ropeO = T / 2 - ROPE.inset;
    parts.push({ g: lid(L - 0.04, 0.02), p: on(run, mid, ropeO, TOP + ROPE.r), r: [0, yaw, 0], c: '#3f5f86' });
    const floats = Math.floor((L - 0.08) / ROPE.pitch);
    for (let i = 0; i < floats; i++) {
      const s = mid + (i - (floats - 1) / 2) * ROPE.pitch;
      const float = new THREE.CylinderGeometry(ROPE.r, ROPE.r, ROPE.long, 6, 1, true);
      parts.push({ g: float, p: on(run, s, ropeO, TOP + ROPE.r), r: [0, yaw, PI / 2], c: Math.floor(i / 3) % 2 ? tone(CREAM, i, 0.03) : CORAL });
    }

    // What lies on the coping. `o` is across the wall: the rope has the outer edge, so things keep toward the tray.
    const o = -0.055;
    if (run.long) {
      // Mirror images of each other, the two long walls: the same things at the same places, mint on one where the other has sky.
      const side = 1;
      set(1.22, o + 0.01, kickboardParts(first ? MINT : SKY), side * 0.12 + PI / 2);
      set(1.7, o + 0.02, kickboardParts(BUTTER), side * -0.1 - PI / 2);
      for (const s of LADDERS) set(s, 0, ladderRailParts());
      set(3.75, -0.035, lifebuoyParts());
      set(DUCK_AT, 0.01, duckParts(), first ? 0.5 : -0.5);
      set(4.75, o, towelParts(CORAL, 0.3, 0.22), side * 0.12 + PI / 2);
      set(5.2, o + 0.01, flipFlopParts(first ? SKY : MINT, 1.15), side * 0.5 + PI);
      // Three pool noodles laid side by side along the wall.
      [0, 1, 2].forEach((k) => {
        const hue = pick(TOYS, k);
        parts.push(moved(noodleParts(hue, 0.86 + k * 0.07, 0.012 * (k - 1)), on(run, 6.05 + (k - 1) * 0.05, o - 0.085 + k * 0.085, TOP), yaw));
      });
      set(8.05, -0.035, lifebuoyParts());
      set(8.92, o + 0.01, kickboardParts(first ? SKY : MINT), side * -0.12 + PI / 2);
      set(9.4, o, flipFlopParts(BUTTER, 1.1), side * 0.4 + PI);
    } else if (run.id === 2) {
      // The far wall: lifebuoys toward its ends, kickboards and a roll of towels between.
      set(0.62, o, lifebuoyParts());
      set(L - 0.62, o, lifebuoyParts(BUOY.r, BUOY.tube, MINT));
      set(1.42, o + 0.01, kickboardParts(CORAL), 0.12 + PI / 2);
      set(L - 1.42, o + 0.01, kickboardParts(BUTTER), -0.12 - PI / 2);
      [-1, 0, 1].forEach((k) => {
        const roll = cyl(0.062, 0.062, 0.3, 8);
        parts.push({ g: roll, p: on(run, mid + k * 0.34, o, TOP + 0.062), r: [PI / 2, 0, 0], c: pick(TOYS, k + 1) });
        parts.push({ g: new THREE.CylinderGeometry(0.064, 0.064, 0.05, 8, 1, true), p: on(run, mid + k * 0.34, o, TOP + 0.062), r: [PI / 2, 0, 0], c: CREAM });
      });
    } else {
      // The near wall, low: a ladder in the middle, noodles one side, a towel and flip-flops the other.
      set(mid, 0, ladderRailParts());
      [0, 1].forEach((k) => parts.push(moved(noodleParts(pick(TOYS, k + 1), 0.8, 0.01), on(run, 0.95, o - 0.05 + k * 0.09, TOP), yaw)));
      set(1.75, o, flipFlopParts(CORAL, 1.1), 0.3 + PI);
      set(L - 1.0, o, towelParts(BUTTER, 0.32, 0.22), 0.1);
      set(L - 0.5, o, flipFlopParts(MINT, 1.15), -0.4);
      set(L - 1.7, o + 0.01, kickboardParts(MINT), 0.12 + PI / 2);
    }

    // The faces a player ever sees: the inner faces of the far wall and of the two long walls.
    if (run.id === 3) return parts;
    const proud = (d: number) => -(T / 2 + d);
    const flatOn: V3 = [0, yaw, 0];
    // Aqua tile, a navy band along the foot, a pale line under the coping.
    parts.push({ g: card(L, WH - 0.01), p: on(run, mid, proud(0.002), WH / 2), r: flatOn, c: TILE });
    parts.push({ g: card(L, 0.2), p: on(run, mid, proud(0.0045), 0.1), r: flatOn, c: NAVY });
    parts.push({ g: card(L, 0.03), p: on(run, mid, proud(0.006), 0.215), r: flatOn, c: TILE_PALE });
    parts.push({ g: card(L, 0.07), p: on(run, mid, proud(0.0045), WH - 0.045), r: flatOn, c: TILE_PALE });
    // The waves: a row of navy rounds, and on the far wall, which a phone shows whole, two more rows behind them.
    const rows: [number, number, string, number][] =
      run.id === 2
        ? [
            [WAVES.y - 0.36, 0.5, TILE_DEEP, 0.003],
            [WAVES.y - 0.18, 0, TILE_PALE, 0.0045],
            [WAVES.y, 0.5, NAVY, 0.006],
          ]
        : [[WAVES.y, 0.5, NAVY, 0.006]];
    for (const [y, shift, hue, d] of rows) {
      const count = Math.floor(L / WAVES.pitch);
      const r = run.id === 2 ? WAVES.r * 1.12 : WAVES.r;
      for (let i = 0; i < count; i++) {
        const s = mid + (i - (count - 1) / 2 + (shift ? 0 : 0.5)) * WAVES.pitch;
        if (s - r < from || s + r > to) continue;
        parts.push({ g: waveOn(run, s, y, r, d), c: hue });
      }
    }
    // The ladders going down the wall: two rails and four rungs, flat on the tile.
    if (run.long) {
      for (const s of LADDERS) {
        for (const e of [-1, 1]) parts.push({ g: card(0.03, WH - 0.2), p: on(run, s + (e * LADDER.apart) / 2, proud(0.008), WH / 2 + 0.1), r: flatOn, c: CHROME });
        for (let k = 0; k < 4; k++) parts.push({ g: card(LADDER.apart, 0.04), p: on(run, s, proud(0.0085), 0.32 + k * 0.28), r: flatOn, c: '#dfe5ea' });
      }
    }
  }
  return parts;
}

/** The walls, in one draw call. */
export function PoolWalls() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.5} />;
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the wall under each far corner's piece: tiled like the walls, a cream slab on top. Its top is at WH + 0.07. */
function pier(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: TILE },
    { g: box(0.632, 0.2, 0.632), p: [0, 0.1, 0], c: NAVY },
    { g: box(0.634, 0.07, 0.634), p: [0, WH - 0.045, 0], c: TILE_PALE },
    { g: box(0.7, 0.07, 0.7), p: [0, WH + 0.035, 0], c: STONE_DEEP },
  ];
}
const BASE = WH + 0.07;

/** Where the lifeguard's chair stands on its corner (set outward, so its shade is not over the cabanas), and where the lifeguard's neck is. */
export const CHAIR = { x: -0.08, z: -0.02, seat: 0.56, shadeX: -0.2, shadeZ: -0.22, shadeY: 1.12, shadeR: 0.31 } as const;
export const NECK: V3 = [CHAIR.x, BASE + CHAIR.seat + 0.3, CHAIR.z - 0.04];

/**
 * The lifeguard's chair, on the far left corner: a tall chair of
 * cream-painted wood on four splayed legs, rungs up the front, and
 * the lifeguard sitting in it in a coral shirt, knees toward the
 * player. Behind and outward of it a sun shade on a pole, coral and
 * cream by turns. The head is not here: it turns (guardHeadParts).
 */
export function chairParts(): Part[] {
  const parts: Part[] = [...pier()];
  const wood = CREAM;
  const { x, z, seat } = CHAIR;
  const y = BASE + seat;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push(rod([x + sx * 0.21, BASE, z + sz * 0.2], [x + sx * 0.14, y, z + sz * 0.12], 0.022, wood, 0.02, 5));
    // The arm of the chair.
    parts.push({ g: box(0.03, 0.025, 0.28), p: [x + sx * 0.16, y + 0.13, z], c: wood });
    parts.push({ g: box(0.025, 0.12, 0.025), p: [x + sx * 0.16, y + 0.065, z + 0.12], c: wood });
  }
  // The rungs up the front, the seat, the foot rest and the back.
  for (const k of [0.3, 0.62]) parts.push(rod([x - 0.21 + 0.07 * k, BASE + seat * k, z + 0.2 - 0.08 * k], [x + 0.21 - 0.07 * k, BASE + seat * k, z + 0.2 - 0.08 * k], 0.016, wood, 0.016, 5));
  parts.push({ g: box(0.34, 0.03, 0.3), p: [x, y, z], c: wood });
  parts.push({ g: box(0.3, 0.025, 0.09), p: [x, y - 0.24, z + 0.22], c: wood });
  parts.push({ g: box(0.34, 0.28, 0.025), p: [x, y + 0.15, z - 0.14], c: wood });
  // The lifeguard: knees toward the player, a coral shirt, hands on the arms of the chair.
  const skin = '#d9a57c';
  for (const s of [-1, 1]) {
    parts.push(rod([x + s * 0.06, y + 0.05, z - 0.02], [x + s * 0.065, y + 0.05, z + 0.17], 0.036, '#2f5f86', 0.034, 6));
    parts.push(rod([x + s * 0.065, y + 0.05, z + 0.17], [x + s * 0.065, y - 0.2, z + 0.22], 0.03, skin, 0.026, 6));
    parts.push(rod([x + s * 0.11, y + 0.27, z - 0.04], [x + s * 0.16, y + 0.15, z + 0.08], 0.028, skin, 0.024, 5));
  }
  parts.push({ g: ball(0.5, 9, 6), p: [x, y + 0.17, z - 0.05], s: [0.24, 0.27, 0.15], c: CORAL });
  // The shade: a pole up from behind the chair, and eight panels on it.
  parts.push(rod([x - 0.06, y, z - 0.16], [CHAIR.shadeX, BASE + CHAIR.shadeY, CHAIR.shadeZ], 0.016, CHROME, 0.016, 5));
  const shade = paintByFace(new THREE.ConeGeometry(CHAIR.shadeR, 0.11, 8, 1, true), (px, _y, pz) =>
    Math.floor(((Math.atan2(pz, px) + PI * 2) % (PI * 2)) / (PI / 4)) % 2 ? CREAM : CORAL,
  );
  parts.push({ g: shade, p: [CHAIR.shadeX, BASE + CHAIR.shadeY + 0.03, CHAIR.shadeZ], r: [0.12, 0, -0.1] });
  parts.push({ g: ball(0.028, 6, 4), p: [CHAIR.shadeX, BASE + CHAIR.shadeY + 0.1, CHAIR.shadeZ], c: BUTTER });
  return parts;
}

/** The lifeguard's head, on the neck at the origin: a straw sun hat with a coral band, seen from above, and a nose under its brim toward +z. */
export function guardHeadParts(): Part[] {
  return [
    { g: ball(0.07, 9, 6), p: [0, 0.06, 0], c: '#d9a57c' },
    { g: cyl(0.135, 0.145, 0.016, 12), p: [0, 0.11, 0.01], c: '#d8b872' },
    { g: cyl(0.074, 0.082, 0.05, 10), p: [0, 0.14, 0.005], c: '#e3c888' },
    { g: cyl(0.084, 0.086, 0.018, 10), p: [0, 0.126, 0.005], c: CORAL },
    { g: box(0.035, 0.012, 0.05), p: [0, 0.119, 0.11], c: CORAL },
  ];
}

function LifeguardChair() {
  const geo = useBuilt(() => fuse(chairParts()));
  const headGeo = useBuilt(() => fuse(guardHeadParts()));
  const head = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (head.current) head.current.rotation.y = watchAt(t);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.7} />
      <group ref={head} position={NECK}>
        <Fused geo={headGeo} rough={0.8} />
      </group>
    </group>
  );
}

/** How many steps the flume is laid in along its length, and across it. */
const FLUME = { along: 60, across: 6 } as const;
const AT = { x: 0, y: 0, z: 0, heading: 0 };

/**
 * The flume: a half pipe swept down the slide's own line
 * (swimmingpoolPlace.ts), butter yellow, with water running down the
 * middle of it. One strip of faces.
 */
export function flumeGeometry(): THREE.BufferGeometry {
  const rows: THREE.Vector3[][] = [];
  for (let i = 0; i <= FLUME.along; i++) {
    slideAt(i / FLUME.along, AT);
    const lx = Math.cos(AT.heading);
    const lz = -Math.sin(AT.heading);
    const row: THREE.Vector3[] = [];
    for (let j = 0; j <= FLUME.across; j++) {
      const a = (j / FLUME.across - 0.5) * 2.7;
      row.push(new THREE.Vector3(AT.x + lx * Math.sin(a) * SLIDE.half, AT.y + (1 - Math.cos(a)) * SLIDE.half, AT.z + lz * Math.sin(a) * SLIDE.half));
    }
    rows.push(row);
  }
  const pos: number[] = [];
  const hue: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < FLUME.along; i++) {
    for (let j = 0; j < FLUME.across; j++) {
      const a = rows[i][j];
      const b = rows[i][j + 1];
      const d = rows[i + 1][j];
      const e = rows[i + 1][j + 1];
      for (const v of [a, d, b, b, d, e]) pos.push(v.x, v.y, v.z);
      // Water down the middle two strips, a streak of it paler every so often; the flume itself either side.
      const wet = j === 2 || j === 3;
      c.set(wet ? ((i + j) % 5 === 0 ? '#e6f6f8' : '#9fd6e2') : j === 0 || j === FLUME.across - 1 ? '#c9a548' : BUTTER);
      for (let k = 0; k < 6; k++) hue.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hue), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/**
 * The water slide, on the far right corner: a coral post with a round
 * platform at its top and a rail round that, the flume winding down
 * round it and out over the kerb into the pool, arms from the post
 * holding the flume up, and a prop under the chute.
 */
export function slideParts(): Part[] {
  const parts: Part[] = [...pier()];
  const { hubX, hubZ } = SLIDE;
  parts.push({ g: cyl(0.055, 0.07, SLIDE.yTop - BASE + 0.02, 8), p: [hubX, (SLIDE.yTop + BASE) / 2, hubZ], c: CORAL });
  parts.push({ g: cyl(0.1, 0.12, 0.03, 10), p: [hubX, BASE + 0.015, hubZ], c: CREAM });
  // The platform at the top, cream, and the rail round it but for where the flume leaves.
  parts.push({ g: cyl(SLIDE.rTop, SLIDE.rTop, 0.025, 12), p: [hubX, SLIDE.yTop + 0.03, hubZ], c: CREAM });
  const rail = new THREE.TorusGeometry(SLIDE.rTop - 0.01, 0.015, 4, 12, PI * 1.4);
  rail.rotateX(PI / 2);
  rail.rotateY(-PI * 0.2);
  parts.push({ g: rail, p: [hubX, SLIDE.yTop + 0.15, hubZ], c: CORAL });
  for (let i = 0; i < 4; i++) {
    const a = PI * 0.2 + (i / 3) * PI * 1.4;
    parts.push({ g: cyl(0.01, 0.01, 0.12, 4), p: [hubX + Math.cos(a) * (SLIDE.rTop - 0.01), SLIDE.yTop + 0.09, hubZ - Math.sin(a) * (SLIDE.rTop - 0.01)], c: CORAL });
  }
  // An arm out from the post to the flume every third of a turn.
  for (let i = 1; i <= 4; i++) {
    slideAt((i / 4.4) * 0.62, AT);
    parts.push(rod([hubX, AT.y - 0.02, hubZ], [AT.x, AT.y - 0.005, AT.z], 0.012, CORAL, 0.012, 4));
  }
  // The prop under the chute, standing on the paving beyond the wall.
  slideAt(0.82, AT);
  parts.push(rod([AT.x, GROUND, AT.z], [AT.x, AT.y - 0.01, AT.z], 0.016, CORAL, 0.016, 5));
  parts.push({ g: flumeGeometry() });
  return parts;
}

function WaterSlide() {
  const geo = useBuilt(() => fuse(slideParts()));
  return <Fused geo={geo} rough={0.4} />;
}

/** The far corners: the lifeguard's chair on the left, the water slide on the right. */
export function PoolCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <LifeguardChair /> : <WaterSlide />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const SHELF_IN = 0.36;
const SHELF_FORE = 0.3;

/** On the left post: a lifebuoy lying on a round cream tray. */
export function buoyTrayParts(): Part[] {
  return [{ g: cyl(0.27, 0.27, 0.024, 20), p: [0, 0.012, 0], c: STONE_DEEP }, moved(lifebuoyParts(0.17, 0.062, CORAL, 20, 7), [0, 0.024, 0])];
}

/** On the right post: a kickboard on the same tray, a pair of flip-flops beside it. */
export function boardTrayParts(): Part[] {
  return [
    { g: cyl(0.27, 0.27, 0.024, 20), p: [0, 0.012, 0], c: STONE_DEEP },
    moved(kickboardParts(MINT, 0.42, 0.28), [-0.03, 0.024, 0.02], 0.25),
    moved(flipFlopParts(CORAL, 0.9), [0.15, 0.024, 0.1], -0.3),
  ];
}

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: on the left a lifebuoy,
 * on the right a kickboard and a pair of flip-flops. Carried on a bracket in
 * toward the board, because the posts stand at the very edge of what a
 * phone shows.
 */
export function PoolShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const dx = left ? SHELF_IN : -SHELF_IN;
  const geo = useBuilt(() => {
    const piece = fuse(left ? buoyTrayParts() : boardTrayParts());
    piece.translate(dx, 1.3, SHELF_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, SHELF_FORE], 0.03, CHROME, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: CHROME },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.5} />;
}

/* ── the two lap pools ────────────────────────────────────────────── */

/** How far apart the floats of a pool's lane rope are. */
export const POOL_ROPE = { r: 0.04, long: 0.1, pitch: 0.118 } as const;

/**
 * One lap pool's basin, on side `side` (-1 the left, 1 the right):
 * the kerb of sandstone slabs round the water; the lane rope floating
 * down it, coral and cream; a chrome ladder over the kerb at the near
 * end, and wet footprints leading away from it. The water, and the
 * tiled bottom with its lane lines seen through it, is the life's
 * (swimmingpoolWater.ts).
 */
export function poolParts(side: number): Part[] {
  const parts: Part[] = [];
  const cx = (side * (POOL.inner + POOL.outer)) / 2;
  const cz = (POOL.far + POOL.near) / 2;
  // The bottom (tiles, lane lines, the depth) is drawn by the water itself: swimmingpoolWater.ts.
  // A plain sheet of tile lies under it all the same, for the moment before the water's shader is ready.
  parts.push({ g: lid(POOL_WIDE, POOL_LONG), p: [cx, GROUND + POOL.bottomY, cz], c: '#1f7fa8' });
  // The kerb: slabs of warm sandstone all round.
  const top = GROUND + POOL.kerbTop;
  const k = POOL.kerb;
  const longSlabs = Math.round((POOL_LONG + k * 2) / 0.6);
  const ls = (POOL_LONG + k * 2) / longSlabs;
  for (let i = 0; i < longSlabs; i++) {
    const z = POOL.far - k + (i + 0.5) * ls;
    for (const [x, seed] of [[POOL.inner - k / 2, 1], [POOL.outer + k / 2, 2]] as const) {
      parts.push({ g: box(k, POOL.kerbTop, ls - 0.014), p: [side * x, top - POOL.kerbTop / 2, z], c: tone(STONE, side * 17 + seed * 5 + i * 1.3, 0.075) });
    }
  }
  const shortSlabs = 3;
  const ss = POOL_WIDE / shortSlabs;
  for (let i = 0; i < shortSlabs; i++) {
    for (const [z, seed] of [[POOL.far - k / 2, 3], [POOL.near + k / 2, 4]] as const) {
      parts.push({ g: box(ss - 0.014, POOL.kerbTop, k), p: [side * (POOL.inner + (i + 0.5) * ss), top - POOL.kerbTop / 2, z], c: tone(STONE, side * 17 + seed * 5 + i * 1.3, 0.075) });
    }
  }
  // The lane rope: a cord from end to end, floats along it three coral and three cream by turns.
  const water = GROUND + POOL.waterY;
  parts.push({ g: lid(0.02, POOL_LONG), p: [side * LANE.rope, water + POOL_ROPE.r * 0.6, cz], c: '#3f5f86' });
  const floats = Math.floor((POOL_LONG - 0.1) / POOL_ROPE.pitch);
  for (let i = 0; i < floats; i++) {
    const z = cz + (i - (floats - 1) / 2) * POOL_ROPE.pitch;
    parts.push({
      g: new THREE.CylinderGeometry(POOL_ROPE.r, POOL_ROPE.r, POOL_ROPE.long, 6, 1, true),
      p: [side * LANE.rope, water + POOL_ROPE.r * 0.45, z],
      r: [PI / 2, 0, 0],
      c: Math.floor(i / 3) % 2 ? CREAM : CORAL,
    });
  }
  // The ladder out, over the kerb at the near end.
  for (const e of [-1, 1]) {
    const arch = new THREE.TorusGeometry(0.15, 0.018, 5, 10, PI);
    arch.rotateY(PI / 2);
    parts.push({ g: arch, p: [side * (LANE.x - 0.02) + e * 0.13, top, POOL.near + 0.04], c: CHROME });
  }
  // Wet footprints from the ladder across the paving: somebody has just got out.
  for (let i = 0; i < 5; i++) {
    const print = new THREE.CircleGeometry(0.5, 7);
    print.rotateX(-PI / 2);
    print.scale(0.07, 1, 0.14);
    print.rotateY(side * 0.35);
    parts.push({ g: print, p: [side * (LANE.x + 0.02 + i * 0.05) + (i % 2 ? 0.07 : -0.07), GROUND + 0.004, POOL.near + k + 0.2 + i * 0.2], c: '#8a6f52' });
  }
  return parts;
}

/** Both pools' basins, in one draw call. */
export function PoolBasins() {
  const geo = useBuilt(() => fuse([...poolParts(-1), ...poolParts(1)]));
  return <Fused geo={geo} rough={0.55} />;
}

/* ── what stands on the paving ────────────────────────────────────── */

/** A geometry for something standing on the paving outside the tray, which lies a little lower than the tray's own floor. */
function grounded(parts: Part[], yaw = 0): THREE.BufferGeometry {
  const g = fuse(parts);
  if (yaw) g.rotateY(yaw);
  g.translate(0, GROUND, 0);
  return g;
}

/** How long and how wide a sun lounger is before its placement's scale. */
export const LOUNGER = { long: 1.12, wide: 0.46 } as const;

/**
 * A sun lounger, its head toward -z: a frame of cream-painted wood on
 * four short legs, a cushion in the placement's color with cream
 * stripes across it, the head end raised, a pillow at the top of it.
 * By its seed: a straw hat left on it, or a folded towel; flip-flops
 * on the paving beside it.
 */
export function loungerParts(color: string, seed: number): Part[] {
  const parts: Part[] = [];
  const W = LOUNGER.wide;
  const L = LOUNGER.long;
  const seatZ = 0.2;
  const seatL = L * 0.6;
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.035, 0.04, L), p: [s * (W / 2), 0.17, 0], c: CREAM });
    for (const z of [-L / 2 + 0.1, L / 2 - 0.1]) parts.push({ g: box(0.035, 0.17, 0.05), p: [s * (W / 2), 0.085, z], c: CREAM_DEEP });
  }
  // The seat, and the stripes across it.
  parts.push({ g: box(W - 0.04, 0.05, seatL), p: [0, 0.2, seatZ], c: color });
  for (let i = 0; i < 4; i++) parts.push({ g: lid(W - 0.04, 0.05), p: [0, 0.227, seatZ - seatL / 2 + 0.1 + i * 0.165], c: CREAM });
  // The back, raised: it stands up out of the frame toward the head.
  const backL = L * 0.4;
  const tilt = 0.5;
  const back = fuse([
    { g: box(W - 0.04, 0.05, backL), p: [0, 0, -backL / 2], c: color },
    ...[0.1, 0.25].map((k): Part => ({ g: lid(W - 0.04, 0.05), p: [0, 0.027, -k], c: CREAM })),
    { g: cyl(0.055, 0.055, W - 0.12, 8), p: [0, 0.06, -backL + 0.08], r: [0, 0, PI / 2], c: CREAM },
  ]);
  back.rotateX(tilt);
  parts.push({ g: back, p: [0, 0.2, seatZ - seatL / 2] });
  // What has been left: a straw hat, or a towel; flip-flops on the paving.
  if (jit(seed, 1) > 0.5) {
    parts.push({ g: cyl(0.13, 0.14, 0.014, 12), p: [0.02, 0.235, seatZ + 0.12], c: '#d8b872' });
    parts.push({ g: cyl(0.07, 0.078, 0.05, 10), p: [0.02, 0.262, seatZ + 0.12], c: '#e3c888' });
    parts.push({ g: cyl(0.08, 0.082, 0.016, 10), p: [0.02, 0.25, seatZ + 0.12], c: pick(TOYS, seed) });
  } else {
    parts.push(moved(towelParts(pick(TOYS, seed + 1), 0.28, 0.2), [0, 0.225, seatZ + 0.14], 0.15));
  }
  parts.push(moved(flipFlopParts(pick(TOYS, seed + 2), 1.25), [W / 2 + 0.16, 0, 0.26], 0.3));
  return parts;
}

export function SunLounger({ color = CORAL, seed = 0 }: { color?: string; seed?: number }) {
  const geo = useBuilt(() => grounded(loungerParts(color, seed)), [color, seed]);
  return <Fused geo={geo} rough={0.8} />;
}

/** A parasol: how far out its shade reaches, how high it is, and how many panels. */
export const PARASOL = { r: 0.52, high: 0.86, panels: 8, fringe: 16 } as const;

/** A parasol's pole, its foot and its shade, in panels of the placement's color and cream by turns. */
export function parasolParts(color: string): Part[] {
  const shade = paintByFace(new THREE.ConeGeometry(PARASOL.r, 0.17, PARASOL.panels, 1, true), (x, _y, z) =>
    Math.floor(((Math.atan2(z, x) + PI * 2) % (PI * 2)) / ((PI * 2) / PARASOL.panels)) % 2 ? CREAM : color,
  );
  return [
    { g: cyl(0.14, 0.16, 0.05, 10), p: [0, 0.025, 0], c: CREAM_DEEP },
    { g: cyl(0.018, 0.018, PARASOL.high, 6), p: [0, PARASOL.high / 2, 0], c: CHROME },
    { g: shade, p: [0, PARASOL.high + 0.085, 0] },
    { g: ball(0.03, 6, 4), p: [0, PARASOL.high + 0.18, 0], c: BUTTER },
  ];
}

/** A parasol's fringe, about the pole on the origin at the shade's rim: scallops of cloth hanging out and down all the way round. */
export function fringeParts(color: string): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < PARASOL.fringe; i++) {
    const a = ((i + 0.5) / PARASOL.fringe) * PI * 2;
    const flap = new THREE.CircleGeometry(0.105, 5, 0, PI);
    // Lying out from the rim and drooping: its round edge away from the pole.
    flap.rotateX(-PI / 2 - 0.55);
    flap.rotateY(-PI / 2 - a);
    parts.push({ g: flap, p: [Math.cos(a) * (PARASOL.r - 0.012), 0, Math.sin(a) * (PARASOL.r - 0.012)], c: i % 2 ? color : CREAM });
  }
  return parts;
}

export function PoolParasol({ color = CORAL, seed = 0 }: { color?: string; seed?: number }) {
  const geo = useBuilt(() => grounded(parasolParts(color)), [color]);
  const fringeGeo = useBuilt(() => fuse(fringeParts(color)), [color]);
  const fringe = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (fringe.current) fringe.current.rotation.y = fringeAt(t, seed);
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.8} />
      <group ref={fringe} position={[0, GROUND + PARASOL.high + 0.005, 0]}>
        <Fused geo={fringeGeo} rough={0.85} />
      </group>
    </group>
  );
}

/** How many towels hang on the rack. */
export const RACK_TOWELS = 3;

/**
 * A towel rack: two A-shaped ends of cream wood, a rail between their
 * tops, and three towels over the rail, each its own color with a
 * cream stripe, hanging down both sides. A basket of rolled towels
 * beside it.
 */
export function towelRackParts(seed: number): Part[] {
  const parts: Part[] = [];
  const W = 0.78;
  const H = 0.5;
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) parts.push(rod([s * (W / 2), 0, e * 0.16], [s * (W / 2), H, 0], 0.018, CREAM, 0.018, 5));
  }
  parts.push(rod([-W / 2, H, 0], [W / 2, H, 0], 0.016, CREAM, 0.016, 5));
  for (let i = 0; i < RACK_TOWELS; i++) {
    const x = (i - 1) * 0.24;
    const hue = pick(TOYS, seed + i);
    const long = 0.3 + jit(seed + i, 2) * 0.08;
    for (const e of [-1, 1]) {
      const side = fuse([
        { g: lid(0.2, long), p: [0, 0, long / 2], c: hue },
        { g: lid(0.2, 0.04), p: [0, 0.002, long * 0.7], c: CREAM },
      ]);
      // Hanging from the rail, out and down.
      side.rotateX(e > 0 ? 1.05 : PI - 1.05);
      parts.push({ g: side, p: [x, H + 0.018, 0] });
    }
  }
  // The basket: a round of wicker, rolled towels standing in it.
  const bx = W / 2 + 0.2;
  parts.push({ g: cyl(0.13, 0.11, 0.18, 10), p: [bx, 0.09, 0.02], c: '#b08c5a' });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.4;
    parts.push({ g: cyl(0.045, 0.045, 0.06, 8), p: [bx + Math.cos(a) * 0.055, 0.19, 0.02 + Math.sin(a) * 0.055], c: pick(TOYS, seed + i + 1) });
    parts.push(disc(0.022, CREAM, [bx + Math.cos(a) * 0.055, 0.221, 0.02 + Math.sin(a) * 0.055], 6));
  }
  return parts;
}

export function TowelRack({ seed = 0 }: { seed?: number }) {
  const geo = useBuilt(() => grounded(towelRackParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.85} />;
}

/**
 * The shower: a round tray of pale tile with a drain in the middle of
 * it and a ring of wet round that, a chrome post bent over at the top,
 * a round rose on the end of it, and a tap.
 */
export function showerParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.3, 0.32, 0.03, 16), p: [0, 0.015, 0], c: CREAM_DEEP },
    disc(0.25, TILE_PALE, [0, 0.032, 0], 16),
    disc(0.17, '#6fb4cc', [0.02, 0.034, 0.02], 12),
    disc(0.045, '#5a6470', [0, 0.036, 0], 8),
  ];
  for (const k of [-1, 0, 1]) parts.push({ g: lid(0.07, 0.008), p: [0, 0.038, k * 0.02], c: CHROME });
  // The post, at the back of the tray, and its arm out over the middle.
  const post: V3 = [0, 0, -0.24];
  parts.push(rod(post, [0, 0.86, -0.24], 0.022, CHROME, 0.022, 6));
  parts.push(rod([0, 0.86, -0.24], [0, 0.93, -0.06], 0.02, CHROME, 0.02, 6));
  parts.push({ g: cyl(0.075, 0.05, 0.03, 10), p: [0, 0.92, -0.03], c: CHROME });
  parts.push(disc(0.06, '#8f9aa6', [0, 0.937, -0.03], 10));
  parts.push({ g: box(0.08, 0.025, 0.025), p: [0, 0.5, -0.215], c: CORAL });
  return parts;
}

export function ShowerPost() {
  const geo = useBuilt(() => grounded(showerParts()));
  return <Fused geo={geo} rough={0.4} metal={0.15} />;
}

/** How many fronds a palm has in its outer ring and its inner one, and how far the outer ones reach. */
export const PALM = { outer: 8, inner: 5, reach: 0.5, trunk: 0.46 } as const;

/** One frond, from the origin out along +x: it rises, then droops to its tip, folded a little down its rib. */
function frondGeometry(reach: number, wide: number, rise: number): THREE.BufferGeometry {
  const pts: [number, number, number][] = [
    [0, 0, 0],
    [reach * 0.45, rise, 0],
    [reach, rise * 0.1, 0],
  ];
  const w = [0.3 * wide, wide, 0.04];
  const pos: number[] = [];
  for (let i = 0; i < 2; i++) {
    for (const s of [-1, 1]) {
      const a: V3 = [pts[i][0], pts[i][1], 0];
      const b: V3 = [pts[i + 1][0], pts[i + 1][1], 0];
      const c: V3 = [pts[i + 1][0], pts[i + 1][1] - 0.03, s * w[i + 1]];
      const d: V3 = [pts[i][0], pts[i][1] - 0.03, s * w[i]];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/**
 * A palm in a tub: a terracotta tub with a cream band, a short trunk,
 * and a rosette of fronds, the outer ones long and drooping, the inner
 * ones shorter and paler. From overhead: a green star.
 */
export function palmParts(seed: number): Part[] {
  const parts: Part[] = [
    { g: cyl(0.2, 0.15, 0.26, 10), p: [0, 0.13, 0], c: TERRACOTTA },
    { g: cyl(0.208, 0.2, 0.05, 10), p: [0, 0.235, 0], c: CREAM_DEEP },
    disc(0.18, '#6a4f3a', [0, 0.262, 0], 10),
    { g: cyl(0.04, 0.055, PALM.trunk, 6), p: [0, 0.26 + PALM.trunk / 2, 0], c: '#8a6a48' },
  ];
  const top = 0.26 + PALM.trunk;
  const turn = jit(seed, 1) * PI;
  for (let i = 0; i < PALM.outer; i++) {
    const g = frondGeometry(PALM.reach * (0.9 + jit(seed + i, 2) * 0.2), 0.075, 0.1);
    g.rotateY(turn + (i / PALM.outer) * PI * 2);
    parts.push({ g, p: [0, top, 0], c: i % 2 ? LEAF : blend(LEAF, LEAF_PALE, 0.5) });
  }
  for (let i = 0; i < PALM.inner; i++) {
    const g = frondGeometry(PALM.reach * 0.6, 0.06, 0.16);
    g.rotateY(turn + 0.4 + (i / PALM.inner) * PI * 2);
    parts.push({ g, p: [0, top + 0.02, 0], c: LEAF_PALE });
  }
  parts.push({ g: ball(0.05, 6, 4), p: [0, top + 0.02, 0], c: '#8a6a48' });
  return parts;
}

export function PalmTub({ seed = 0 }: { seed?: number }) {
  const geo = useBuilt(() => grounded(palmParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.85} />;
}
