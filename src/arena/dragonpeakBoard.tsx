import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TUNING } from '../game/tuning';
import { Instanced, Placement } from './Instanced';
import { cachedTexture } from './textureCache';
import type { ArenaTheme } from './themeData';
import { ARENA_THEMES } from './themeData';
import { HEAD, HEAD_HALF, HOARD, jit, SPINE, TAIL, TAIL_SWISH } from './dragonPlace';

/*
  Dragon's Peak's own pieces, Season 4 of the pass, Shield & Scale
  (built 13 Dec 2026): the wall of rough rock with gold wedged in its
  cracks, the stone spires on the far corners, the heaps of gold, the
  chest, the crystals and the rocks that stand round the tray, and the
  cave mouth on the retreat's two posts. The dragon, its smoke, the
  birds and the glints on the gold are the life's (dragonLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a heap of gold is a disc of coins lying every way up, a
  chest is its open mouth full of them, a crystal is a star of six-sided
  points, a spire is its point and the side of it the sun is on.

  Each piece is one or two draw calls. What stands still is fused into
  one geometry with its colours on the vertices; what repeats is one
  instanced mesh. Everything is placed from a hash of where it stands,
  never Math.random, so the board is the same every round.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_X = halfW + wallThickness;
const OUT_Z = halfD + wallThickness;

export type V3 = [number, number, number];

/* ── building ─────────────────────────────────────────────────────── */

/** One solid piece of something that stands still. */
export interface Part {
  g: THREE.BufferGeometry;
  p?: V3;
  r?: V3;
  s?: V3 | number;
  /** Its colour; left out for a shape that has painted its own vertices. */
  c?: string;
  /** Faceted, for rock and crystal: every face gets its own normal. */
  flat?: boolean;
  order?: THREE.EulerOrder;
}

/**
 * Bakes a list of parts into ONE geometry with a colour on every vertex,
 * for a material with `vertexColors`. The parts' own geometries are used
 * up and freed here; whoever calls this frees what it returns (useFused
 * does).
 */
export function fuse(parts: Part[]): THREE.BufferGeometry {
  const color = new THREE.Color();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const baked = parts.map(({ g, p, r, s, c, flat, order }) => {
    pos.set(...(p ?? [0, 0, 0]));
    const [rx, ry, rz] = r ?? [0, 0, 0];
    quat.setFromEuler(euler.set(rx, ry, rz, order ?? 'XYZ'));
    if (typeof s === 'number') scale.setScalar(s);
    else scale.set(...(s ?? [1, 1, 1]));
    g.applyMatrix4(matrix.compose(pos, quat, scale));
    // Polyhedra have no index and tubes do; one or the other, for the merge.
    let out = g;
    if (g.index) {
      out = g.toNonIndexed();
      g.dispose();
    }
    if (flat) out.computeVertexNormals();
    if (!out.getAttribute('uv')) {
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
    }
    if (c !== undefined) {
      color.set(c);
      const hue = new Float32Array(out.getAttribute('position').count * 3);
      for (let i = 0; i < hue.length; i += 3) color.toArray(hue, i);
      out.setAttribute('color', new THREE.BufferAttribute(hue, 3));
    }
    return out;
  });
  const merged = mergeGeometries(baked, false);
  for (const g of baked) g.dispose();
  return merged;
}

/** A geometry built by hand for as long as its component is mounted, and freed with it. */
export function useFused(build: () => THREE.BufferGeometry, deps: React.DependencyList): THREE.BufferGeometry {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(build, deps);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (top: number, bottom: number, h: number, n: number) => new THREE.CylinderGeometry(top, bottom, h, n);
export const ball = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);

/** A bent rod through the given points: a neck, a rope, a hook. */
export function rod(points: V3[], r: number, seg = 10, sides = 6): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, seg, r, sides, false);
}

/**
 * A lump of rock about one unit across: a twenty-sided solid with every
 * corner pulled in or pushed out by its own fixed amount, so no two are
 * alike and none is a ball. `detail` 0 is a sharp-cornered chunk, 1 a
 * weathered boulder. Corners shared by several faces move together, so
 * it does not tear.
 */
export function rock(seed: number, detail = 0, rough = 0.3): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = Math.round(v.x * 50) * 7.31 + Math.round(v.y * 50) * 3.17 + Math.round(v.z * 50) * 11.9;
    v.multiplyScalar(1 - rough * jit(seed + key, 3));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** The stone of the mountain, in the low sun: mauve greys, none the floor's dark slate. */
export const STONE = ['#8d7f8a', '#7d7080', '#9a8a92', '#84768a', '#a3939a'];
/** Gold, from old and dull to new and bright. */
export const GOLD = ['#f0c445', '#ffd95e', '#e0ae38', '#ffe27a', '#d6a232'];
/** Quartz: pale, a little blue in the body and nearly white at the points. */
export const QUARTZ = { body: '#bfe3ee', deep: '#8fc6da', tip: '#f0fbff' } as const;

/** A coin lying on something: where, which way up it is tipped, which gold. */
export function coin(parts: Part[], x: number, y: number, z: number, seed: number, r = 0.055, tip = 0.5): void {
  parts.push({
    g: cyl(r, r, 0.014, 10),
    p: [x, y, z],
    r: [(jit(seed, 1) - 0.5) * 2 * tip, jit(seed, 2) * 6.28, (jit(seed, 3) - 0.5) * 2 * tip],
    order: 'YXZ',
    c: GOLD[Math.floor(jit(seed, 4) * GOLD.length)],
  });
}

/** A goblet: a bowl on a stem on a foot, with the dark of its inside showing from above. */
export function goblet(parts: Part[], at: V3, turn: V3, size = 1): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
    new THREE.Vector3(size, size, size),
  );
  const add = (g: THREE.BufferGeometry, y: number, c: string) => {
    g.translate(0, y, 0);
    g.applyMatrix4(m);
    parts.push({ g, c });
  };
  add(cyl(0.05, 0.062, 0.016, 10), 0.008, '#d39f34');
  add(cyl(0.013, 0.016, 0.075, 6), 0.05, '#e2b23c');
  add(ball(0.02, 8, 6), 0.062, '#f2c84a');
  add(cyl(0.072, 0.03, 0.1, 12), 0.135, '#f2c84a');
  add(cyl(0.076, 0.076, 0.012, 12), 0.188, '#ffd968');
  add(cyl(0.06, 0.06, 0.004, 12), 0.193, '#7a4e18');
}

/**
 * A mound of gold coins about the origin: the dull heap underneath, the
 * coins on it in rings from the foot to the top, each tipped its own
 * way, and more spilled flat round its foot.
 */
export function goldMound(parts: Part[], R: number, high: number, seed: number, size = 1): void {
  const dome = (r: number) => high * Math.sqrt(Math.max(0, 1 - (r / R) * (r / R)));
  parts.push({ g: ball(1, 16, 8), p: [0, 0, 0], s: [R, high, R * 0.94], c: '#b88a2c' });
  let n = 0;
  const step = 0.066 * size;
  for (let r = R * 0.96; r > 0.01; r -= step) {
    const count = Math.max(1, Math.round((r * 6.28) / (0.1 * size)));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.28 + jit(seed + r * 31, 1) * 3 + (jit(seed + n, 2) - 0.5) * 0.3;
      const rr = r + (jit(seed + n, 3) - 0.5) * 0.05 * size;
      coin(parts, Math.cos(a) * rr, dome(rr) + 0.012, Math.sin(a) * rr * 0.94, seed + n * 3.7, (0.052 + jit(seed + n, 5) * 0.012) * size, 0.75);
      n++;
    }
  }
  const spilled = Math.round(9 * (R / 0.4));
  for (let i = 0; i < spilled; i++) {
    const a = jit(seed + i, 11) * 6.28;
    const rr = R + 0.05 + jit(seed + i, 12) * 0.16;
    coin(parts, Math.cos(a) * rr * 0.9, 0.009, Math.sin(a) * rr, seed + 40 + i, 0.052 * size, 0.05);
  }
}

/* ── the wall ─────────────────────────────────────────────────────── */

interface Run {
  id: number;
  ax: number;
  az: number;
  nx: number;
  nz: number;
  tx: number;
  tz: number;
  len: number;
  /** Yaw that turns a piece's local +x to lie along the run. */
  yaw: number;
}

/**
 * The four walls, along the middle of the wall top. 0 and 1 are the
 * long walls, left and right, and own the corners; 2 is the far wall the
 * jail stands behind and 3 the near one. `n` points OUT of the tray.
 */
const RUNS: Run[] = ([
  [0, -CX, -OUT_Z, -CX, OUT_Z, -1, 0],
  [1, CX, -OUT_Z, CX, OUT_Z, 1, 0],
  [2, -halfW, -CZ, halfW, -CZ, 0, -1],
  [3, -halfW, CZ, halfW, CZ, 0, 1],
] as const).map(([id, ax, az, bx, bz, nx, nz]) => {
  const len = Math.hypot(bx - ax, bz - az);
  const tx = (bx - ax) / len;
  const tz = (bz - az) / len;
  return { id, ax, az, nx, nz, tx, tz, len, yaw: Math.atan2(-tz, tx) };
});

/** The painted face of the wall: beds of rock with cracks between, a coin wedged in a crack here and there. */
function faceTexture(): THREE.Texture {
  const W = 128;
  const H = 64;
  return cachedTexture('dragonpeak:wall-face', () => {
    const data = new Uint8Array(W * H * 4);
    const hashAt = (ix: number, iy: number) => {
      const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    // Coins in the cracks: [x, y, radius].
    const coins: [number, number, number][] = [[14, 22, 4.2], [47, 41, 3.6], [71, 18, 4], [101, 36, 4.4], [118, 50, 3.4], [33, 54, 3.2], [86, 55, 3.6]];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // Blocks of no two sizes: jittered cells, wrapped along the wall.
        let d1 = 1e9;
        let d2 = 1e9;
        let id = 0;
        const gx = Math.floor(x / 21.34);
        const gy = Math.floor(y / 16);
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const q = gx + ox;
            const r = gy + oy;
            const wq = ((q % 6) + 6) % 6;
            const sx = (q + 0.15 + hashAt(wq + 3, r + 7) * 0.7) * 21.34;
            const sy = (r + 0.2 + hashAt(wq + 11, r + 2) * 0.6) * 16;
            const d = Math.hypot(x - sx, (y - sy) * 1.25);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              id = hashAt(wq * 3 + 1, r * 5 + 9);
            } else if (d < d2) d2 = d;
          }
        }
        const edge = d2 - d1;
        const tone = 0.82 + id * 0.3;
        let r = 126 * tone;
        let g = 112 * tone;
        let b = 124 * tone;
        // The top of each block catches the sun, its foot is in shade.
        const speck = hashAt(x * 3 + 1, y * 7 + 5);
        const k = 0.94 + speck * 0.12;
        r *= k;
        g *= k;
        b *= k;
        const crack = Math.max(0, 1 - edge / 2.2);
        r = r * (1 - crack * 0.62);
        g = g * (1 - crack * 0.64);
        b = b * (1 - crack * 0.56);
        for (const [cx, cy, cr] of coins) {
          const d = Math.hypot(x - cx, (y - cy) * 1.6);
          if (d < cr) {
            const lit = 0.86 + ((cy - y) / cr) * 0.2;
            const rim = d > cr - 1.1 ? 0.72 : 1;
            r = 232 * lit * rim;
            g = 184 * lit * rim;
            b = 64 * lit * rim;
          }
        }
        // Darker toward the floor, where the wall's own shade lies.
        const fall = 0.78 + (y / H) * 0.3;
        const i = (y * W + x) * 4;
        data[i] = Math.min(255, r * fall);
        data[i + 1] = Math.min(255, g * fall);
        data[i + 2] = Math.min(255, b * fall);
        data[i + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, W, H);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });
}

/** The four inside faces of the wall as one mesh, a centimetre proud, the picture repeated along each. */
function faceGeometry(): THREE.BufferGeometry {
  const panels: THREE.BufferGeometry[] = [];
  const add = (len: number, x: number, z: number, yaw: number, shift: number) => {
    const g = new THREE.PlaneGeometry(len, wallHeight);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 2.9) + shift);
    g.rotateY(yaw);
    g.translate(x, wallHeight / 2, z);
    panels.push(g);
  };
  add(innerDepth, -halfW + 0.008, 0, Math.PI / 2, 0);
  add(innerDepth, halfW - 0.008, 0, -Math.PI / 2, 0.37);
  add(innerWidth, 0, -halfD + 0.008, 0, 0.61);
  add(innerWidth, 0, halfD - 0.008, Math.PI, 0.18);
  const merged = mergeGeometries(panels, false);
  for (const g of panels) g.dispose();
  return merged;
}

/**
 * Dragon's Peak's wall: rough rock piled round the ledge. Along the top
 * of all four walls, chunks of it of no two sizes, sharp-cornered, none
 * quite in line, with small stones in the gaps; against the outside of
 * the two long walls and the near one, bigger boulders banked up, so the
 * wall is a rocky bank and not a box. Gold coins are wedged in the
 * cracks between the rocks, on edge and at every tilt, and lie on a rock
 * here and there (half as many as at first, when the wall was a row of
 * yellow dots), and a point of quartz has grown in a gap now and then.
 * The inside faces are painted rock, a centimetre proud. A flat rock sits
 * on each near corner post. Rocks, boulders, stones, coins and quartz are
 * one instanced draw each, and the four faces one mesh.
 */
export function HoardWall() {
  const { chunks, boulders, stones, coins, quartz } = useMemo(() => {
    const chunks: Placement[] = [];
    const boulders: Placement[] = [];
    const stones: Placement[] = [];
    const coins: Placement[] = [];
    const quartz: Placement[] = [];
    const tone = (seed: number, k: number) => STONE[Math.floor(jit(seed, k) * STONE.length)];
    const props = ARENA_THEMES.dragonpeak.props;
    for (const run of RUNS) {
      const at = (s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];
      // The long walls stop short of the near corner posts, which have a rock of their own.
      const from = 0.04;
      const to = run.id < 2 ? run.len - 0.3 : run.len - 0.04;
      let s = from;
      let k = 0;
      while (s < to - 0.05) {
        const seed = run.id * 100 + k * 7.13;
        let len = 0.36 + jit(seed, 1) * 0.42;
        if (to - s - len < 0.3) len = to - s;
        const high = 0.17 + jit(seed, 2) * 0.17;
        const mid = s + len / 2;
        const off = 0.035 + (jit(seed, 3) - 0.5) * 0.03;
        // The top course: one chunk the width of the wall, never over the inside face.
        chunks.push({
          position: at(mid, off, wallHeight + high * 0.28),
          rotation: [(jit(seed, 5) - 0.5) * 0.3, run.yaw + (jit(seed, 4) - 0.5) * 0.1, (jit(seed, 6) - 0.5) * 0.3],
          scale: [len * 0.6, high, 0.27],
          color: tone(seed, 7),
        });
        // In the gap after it: a small stone, and gold.
        const gap = s + len;
        if (gap < to - 0.1) {
          stones.push({
            position: at(gap, 0.12 + (jit(seed, 8) - 0.5) * 0.1, wallHeight + 0.05),
            rotation: [jit(seed, 9) * 3, jit(seed, 10) * 6, 0],
            scale: 0.07 + jit(seed, 11) * 0.05,
            color: tone(seed, 12),
          });
          if (jit(seed, 13) < 0.3) {
            // A coin on edge in the crack, turned across the wall so its face shows from above when it leans.
            coins.push({
              position: at(gap, -0.08 + (jit(seed, 14) - 0.5) * 0.12, wallHeight + 0.075),
              rotation: [0.55 + jit(seed, 15) * 0.7, run.yaw + (jit(seed, 16) - 0.5) * 1.2, 0],
              order: 'YXZ',
              scale: 0.9 + jit(seed, 17) * 0.35,
              color: GOLD[Math.floor(jit(seed, 18) * GOLD.length)],
            });
          }
          if (jit(seed, 19) < 0.1) {
            coins.push({
              position: at(gap + 0.03, 0.14, wallHeight + 0.11),
              rotation: [0.9 + jit(seed, 20) * 0.5, run.yaw + 1.3 + jit(seed, 21), 0],
              order: 'YXZ',
              scale: 0.8 + jit(seed, 22) * 0.3,
              color: GOLD[Math.floor(jit(seed, 23) * GOLD.length)],
            });
          }
          if (jit(seed, 24) < 0.15) {
            quartz.push({
              position: at(gap, 0.17, wallHeight + 0.1),
              rotation: [(jit(seed, 25) - 0.5) * 0.7, jit(seed, 26) * 6, (jit(seed, 27) - 0.5) * 0.7],
              scale: [0.035, 0.11 + jit(seed, 28) * 0.07, 0.035],
            });
          }
        }
        // A coin lying on top of a big flat rock, now and then.
        if (len > 0.6 && jit(seed, 29) < 0.3) {
          coins.push({
            position: at(mid + (jit(seed, 30) - 0.5) * 0.2, off + (jit(seed, 31) - 0.5) * 0.14, wallHeight + high * 1.0 - 0.01),
            rotation: [(jit(seed, 32) - 0.5) * 0.35, jit(seed, 33) * 6, (jit(seed, 34) - 0.5) * 0.35],
            order: 'YXZ',
            scale: 1,
            color: GOLD[Math.floor(jit(seed, 35) * GOLD.length)],
          });
        }
        s += len + 0.015 + jit(seed, 36) * 0.03;
        k++;
      }
      // The bank against the outside: the long walls and the near one. Behind
      // the far wall is the jail's own slab.
      if (run.id !== 2) {
        const near = run.id === 3;
        let b = near ? 0.2 : 0.5;
        const end = near ? run.len - 0.2 : run.len - 0.9;
        let j = 0;
        while (b < end) {
          const seed = run.id * 300 + j * 5.77;
          const size = 0.17 + jit(seed, 1) * 0.11;
          const up = near ? 0.3 + jit(seed, 2) * 0.4 : 0.35 + jit(seed, 2) * 0.75;
          // Nothing banked up where a prop stands against the wall, or where the dragon's chin and its gold are.
          const spot = at(b + size * 0.6, 0, 0);
          const taken =
            !near &&
            (props.some((q) => Math.sign(q.x) === Math.sign(spot[0]) && Math.abs(q.z - spot[2]) < 0.5 * (q.scale ?? 1) + 0.12) ||
              (spot[0] < 0 && Math.abs(spot[2] - HOARD.z) < HOARD.r + 0.5));
          if (taken) {
            b += 0.3;
            j++;
            continue;
          }
          boulders.push({
            position: at(b + size * 0.6, wallThickness / 2 + 0.0 + jit(seed, 3) * 0.04, up),
            rotation: [jit(seed, 4) * 3, jit(seed, 5) * 6, jit(seed, 6) * 3],
            scale: [size * 1.15, size * (0.9 + jit(seed, 7) * 0.5), size * 0.8],
            color: tone(seed, 8),
          });
          // A smaller one at its foot, and sometimes a coin dropped beside it.
          if (jit(seed, 9) < 0.7) {
            stones.push({
              position: at(b + size * 1.3, wallThickness / 2 + 0.14 + jit(seed, 10) * 0.08, 0.07),
              rotation: [jit(seed, 11) * 3, jit(seed, 12) * 6, 0],
              scale: 0.09 + jit(seed, 13) * 0.07,
              color: tone(seed, 14),
            });
          }
          if (jit(seed, 15) < 0.2) {
            coins.push({
              position: at(b + size * 0.3, wallThickness / 2 + 0.2 + jit(seed, 16) * 0.06, 0.012),
              rotation: [0, jit(seed, 17) * 6, 0],
              scale: 1,
              color: GOLD[Math.floor(jit(seed, 18) * GOLD.length)],
            });
          }
          b += size * 1.5 + 0.1 + jit(seed, 19) * 0.25;
          j++;
        }
      }
    }
    // A flat rock over each near corner post, a coin or two on it.
    for (const side of [-1, 1]) {
      const seed = 900 + side;
      chunks.push({ position: [side * OUT_X, wallHeight + 0.27, OUT_Z], rotation: [0.05 * side, 0.5 + side * 0.3, 0.04], scale: [0.5, 0.2, 0.47], color: STONE[side > 0 ? 0 : 3] });
      stones.push({ position: [side * (OUT_X + 0.16), wallHeight + 0.44, OUT_Z - 0.14], rotation: [1, 2, 0], scale: 0.1, color: STONE[2] });
      for (let i = 0; i < 2; i++) {
        coins.push({
          position: [side * OUT_X + (jit(seed, i) - 0.5) * 0.36, wallHeight + 0.455, OUT_Z + (jit(seed, i + 5) - 0.3) * 0.3],
          rotation: [(jit(seed, i + 9) - 0.5) * 0.3, jit(seed, i + 12) * 6, 0],
          order: 'YXZ',
          scale: 1.05,
          color: GOLD[i],
        });
      }
    }
    // Loose rock on the ledge all round the board: stones of every size where nothing
    // else is, a few of them in twos and threes, and a shard of quartz among them now
    // and then. Real stones with a lit side each: the ground was bare paving without
    // them. They ride in the same two draws as the wall's own stones and quartz.
    const free = (x: number, z: number, room: number): boolean => {
      if (Math.abs(x) < OUT_X + 0.34 + room && Math.abs(z) < OUT_Z + 0.34 + room) return false; // the wall and its bank
      if (Math.abs(x) < 2.9 + room && z < -OUT_Z && z > -7.0 - room) return false; // the jail
      if (z > 5.75 - room && z < 7.05 + room && Math.abs(x) < 3.35 + room) return false; // the pads
      if (Math.hypot(Math.abs(x) - 3.3, z - 5.35) < 0.5 + room) return false; // the cave mouths
      if (Math.hypot(x + 3.3, z - 7.9) < 1.35 + room) return false; // the pool
      if (Math.hypot(x - 3.3, z - 7.9) < 0.75 + room || Math.hypot(x, z - 8.0) < 0.75 + room) return false; // the crates
      if (props.some((q) => Math.hypot(x - q.x, z - q.z) < 0.62 * (q.scale ?? 1) + room)) return false;
      if (Math.hypot(x - HOARD.x, z - HOARD.z) < HOARD.r + 0.12 + room) return false;
      if (SPINE.some(([sx, sz, , w]) => Math.hypot(x - sx, z - sz) < w + 0.3 + room)) return false;
      if (TAIL.some(([tx, tz, r]) => Math.hypot(x - tx, z - tz) < r + TAIL_SWISH.reach + 0.35 + room)) return false;
      return true;
    };
    for (let i = 0; i < 520; i++) {
      const seed = 4000 + i * 3.37;
      const x = (jit(seed, 1) - 0.5) * 9.2;
      const z = -10.2 + jit(seed, 2) * 19.4;
      const size = 0.06 + jit(seed, 3) * jit(seed, 4) * 0.19;
      if (!free(x, z, size)) continue;
      stones.push({ position: [x, size * 0.5, z], rotation: [jit(seed, 5) * 3, jit(seed, 6) * 6, jit(seed, 7) * 0.6], scale: [size * 1.2, size * 0.85, size], color: tone(seed, 8) });
      // A smaller one leaning on it, more often than not.
      if (jit(seed, 9) < 0.6) {
        const a = jit(seed, 10) * 6.28;
        const d = size * 1.25;
        if (free(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.03)) {
          stones.push({ position: [x + Math.cos(a) * d, size * 0.3, z + Math.sin(a) * d], rotation: [jit(seed, 11) * 3, jit(seed, 12) * 6, 0], scale: size * 0.55, color: tone(seed, 13) });
        }
      }
      if (jit(seed, 14) < 0.16) {
        const a = jit(seed, 15) * 6.28;
        quartz.push({
          position: [x + Math.cos(a) * size * 1.2, 0.09, z + Math.sin(a) * size * 1.2],
          rotation: [(jit(seed, 16) - 0.5) * 0.9, jit(seed, 17) * 6, (jit(seed, 18) - 0.5) * 0.9],
          scale: [0.04, 0.13 + jit(seed, 19) * 0.08, 0.04],
        });
      }
    }
    // The dragon's chin lies on the left wall: nothing on top of the wall under it.
    const clear = (q: Placement) => {
      const [x, y, z] = q.position as V3;
      return !(x < -OUT_X + wallThickness + 0.1 && y > wallHeight - 0.05 && Math.abs(x - HEAD.x) < HEAD_HALF && z > HEAD.z - 0.34 * HEAD.scale && z < HEAD.z + 0.9 * HEAD.scale);
    };
    return { chunks: chunks.filter(clear), boulders, stones: stones.filter(clear), coins: coins.filter(clear), quartz: quartz.filter(clear) };
  }, []);
  const chunkGeo = useFused(() => rock(11, 0, 0.28), []);
  const boulderGeo = useFused(() => rock(23, 1, 0.26), []);
  const stoneGeo = useFused(() => rock(37, 0, 0.34), []);
  const faces = useFused(faceGeometry, []);
  const map = faceTexture();
  return (
    <group>
      <mesh geometry={faces}>
        <meshStandardMaterial map={map} roughness={0.95} />
      </mesh>
      <Instanced items={chunks}>
        <primitive object={chunkGeo} attach="geometry" />
        <meshStandardMaterial color="#ffffff" roughness={0.95} flatShading />
      </Instanced>
      <Instanced items={boulders}>
        <primitive object={boulderGeo} attach="geometry" />
        <meshStandardMaterial color="#ffffff" roughness={0.95} flatShading />
      </Instanced>
      <Instanced items={stones}>
        <primitive object={stoneGeo} attach="geometry" />
        <meshStandardMaterial color="#ffffff" roughness={0.95} flatShading />
      </Instanced>
      <Instanced items={coins}>
        <cylinderGeometry args={[0.062, 0.062, 0.016, 10]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} metalness={0.25} emissive="#6a4c08" emissiveIntensity={0.22} />
      </Instanced>
      <Instanced items={quartz}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color={QUARTZ.body} roughness={0.2} emissive="#4aa0b8" emissiveIntensity={0.3} flatShading />
      </Instanced>
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/**
 * A far corner: stone spires. One tall needle of rock with two lesser
 * ones leaning away from it, standing on a footing of boulders that
 * covers the corner of the wall; a ledge part way up the tall one with
 * a little stack of coins somebody (somebody green) has left on it, and
 * a point of quartz at its foot. The left one is the taller. ThemedArena
 * draws one corner piece inside a group at each far corner and does not
 * say which it is, so this reads its parent's position once it is
 * mounted.
 */
export function SpireCorner({ theme }: { theme: ArenaTheme }) {
  const ref = useRef<THREE.Group>(null);
  const [left, setLeft] = React.useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return <group ref={ref}>{left !== null && <Spires theme={theme} left={left} />}</group>;
}

function Spires({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const stone = theme.tower.body;
  // Which way is out of the tray from this corner, along x.
  const out = left ? -1 : 1;
  const geo = useFused(() => {
    const parts: Part[] = [];
    const seed = left ? 41 : 67;
    const top = wallHeight;
    const dark = '#6f6272';
    const pale = '#b3a4aa';
    // The piece is drawn at the OUTSIDE corner of the wall; the wall's own
    // corner is the half pace in from there, and that is where the spires stand.
    const ox = -out * 0.24;
    const oz = 0.24;
    // The footing: boulders over the corner of the wall, and down its outside.
    for (const [x, z, y, sz, c] of [
      [0, 0, 0.1, 0.4, stone], [0.3 * out, -0.26, -0.35, 0.34, dark], [0.36 * out, 0.2, -0.75, 0.3, pale],
      [-0.1 * out, -0.36, -0.6, 0.3, stone], [0.1 * out, 0.3, 0.02, 0.2, pale],
    ] as const) {
      parts.push({ g: rock(seed + x * 9 + z * 5, 0, 0.25), p: [ox + x, top + y, oz + z], r: [x * 3, z * 7, 0.3], s: [sz, sz * 0.75, sz], c, flat: true });
    }
    // The spires: [x, z, height, girth, lean out, lean back]. Six-sided, in
    // three lengths, each thinner than the last and turned a little on it.
    const spires: [number, number, number, number, number, number][] = left
      ? [[0.0, 0.0, 1.3, 0.3, 0.05, -0.05], [0.3 * out, -0.2, 0.8, 0.21, 0.24, -0.14], [-0.02 * out, -0.36, 0.56, 0.17, -0.05, -0.3]]
      : [[0.0, -0.02, 1.1, 0.3, 0.07, -0.05], [0.3 * out, 0.12, 0.72, 0.21, 0.26, 0.1], [0.1 * out, -0.36, 0.52, 0.17, 0.05, -0.3]];
    spires.forEach(([x, z, h, girth, leanOut, leanBack], i) => {
      // One needle, six-sided, blunt at the very top, and a shoulder low down where a piece has split away.
      const c = [stone, pale, dark][i % 3];
      parts.push({
        g: cyl(girth * 0.1, girth, h, 6),
        p: [ox + x + leanOut * out * h * 0.5, top + 0.1 + h / 2, oz + z + leanBack * h * 0.5],
        r: [leanBack, i * 0.7, -leanOut * out],
        c,
        flat: true,
      });
      parts.push({
        g: cyl(girth * 0.5, girth * 0.78, h * 0.3, 5),
        p: [ox + x + out * girth * 0.5, top + 0.1 + h * 0.15, oz + z + girth * 0.3],
        r: [0.12, 1.1 + i, -0.16 * out],
        c: i === 0 ? '#c9b7b4' : pale,
        flat: true,
      });
    });
    // A ledge on the board's side of the tall one, and its coins: a stack of five and one fallen off.
    const lx = ox - out * 0.02;
    const lz = oz + 0.3;
    parts.push({ g: rock(seed + 3, 0, 0.2), p: [lx, top + 0.3, lz], s: [0.17, 0.05, 0.14], c: pale, flat: true });
    for (let i = 0; i < 5; i++) {
      parts.push({ g: cyl(0.055, 0.055, 0.016, 10), p: [lx + (jit(seed, i) - 0.5) * 0.014, top + 0.355 + i * 0.017, lz + 0.01 + (jit(seed, i + 9) - 0.5) * 0.014], c: GOLD[i % GOLD.length] });
    }
    coin(parts, lx + 0.1 * out, top + 0.36, lz + 0.03, seed + 20, 0.055, 0.25);
    // Quartz at the foot, on the outside: two points.
    for (const [qx, qz, qh, lean] of [[0.42 * out, -0.04, 0.34, 0.35], [0.36 * out, -0.16, 0.24, 0.6]] as const) {
      const m = new THREE.Matrix4().makeTranslation(ox + qx, top - 0.1, oz + qz).multiply(new THREE.Matrix4().makeRotationZ(-lean * out));
      const shaft = cyl(0.05, 0.056, qh, 6);
      shaft.translate(0, qh / 2, 0);
      shaft.applyMatrix4(m);
      const tip = new THREE.ConeGeometry(0.05, 0.1, 6);
      tip.translate(0, qh + 0.05, 0);
      tip.applyMatrix4(m);
      parts.push({ g: shaft, c: QUARTZ.body, flat: true }, { g: tip, c: QUARTZ.tip, flat: true });
    }
    return fuse(parts);
  }, [stone, left, out]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.9} flatShading />
    </mesh>
  );
}

/* ── the retreat's shelter ────────────────────────────────────────── */

/**
 * The retreat's shelter: a cave mouth, on each post. A hump of rock no
 * wider than a pace, an arch of fitted stones round a dark opening that
 * faces the pads, and a lantern hung from an iron hook over it, lit.
 * Low, so that from above it is a rock with a light in front of it and
 * not an umbrella.
 */
export function CaveMouth({ theme }: { theme: ArenaTheme }) {
  const stone = theme.retreat.canopy;
  // Drawn on each post alike; this reads which post it is on once it is
  // mounted, and sits a hand's width toward the board from it, because a
  // phone as narrow as this board cuts off what stands on the post's far side.
  const ref = useRef<THREE.Group>(null);
  const [side, setSide] = React.useState(0);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setSide(parent && parent.position.x < 0 ? -1 : 1);
  }, []);
  const geo = useFused(() => {
    const parts: Part[] = [];
    const y0 = 1.34;
    // The hump, in three lumps run together.
    parts.push({ g: rock(5, 1, 0.22), p: [0, y0 + 0.15, -0.04], s: [0.34, 0.26, 0.32], c: stone, flat: true });
    parts.push({ g: rock(9, 0, 0.25), p: [-0.2, y0 + 0.1, 0.1], r: [0.2, 1, 0], s: [0.17, 0.15, 0.18], c: STONE[0], flat: true });
    parts.push({ g: rock(13, 0, 0.25), p: [0.21, y0 + 0.08, 0.06], r: [0.4, 2, 0.1], s: [0.16, 0.14, 0.18], c: STONE[3], flat: true });
    // The dark of the cave, and the arch round it: seven stones, the keystone the biggest.
    parts.push({ g: ball(1, 12, 8), p: [0, y0 + 0.1, 0.22], s: [0.16, 0.19, 0.12], c: '#1d1722' });
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI;
      const big = i === 3 ? 1.3 : 1;
      parts.push({
        g: box(0.08 * big, 0.066 * big, 0.08),
        p: [Math.cos(a) * 0.185, y0 + 0.08 + Math.sin(a) * 0.215, 0.28 - Math.sin(a) * 0.05],
        r: [-0.3 * Math.sin(a), 0, a - Math.PI / 2],
        c: i % 2 ? STONE[4] : STONE[2],
        flat: true,
      });
    }
    // The hook and the lantern's iron: a cap, four bars, a foot.
    parts.push({ g: rod([[0, y0 + 0.38, 0.18], [0, y0 + 0.45, 0.3], [0, y0 + 0.42, 0.41], [0, y0 + 0.36, 0.42]], 0.012, 8, 5), c: '#3a3038' });
    parts.push({ g: new THREE.ConeGeometry(0.055, 0.04, 4), p: [0, y0 + 0.345, 0.42], r: [0, Math.PI / 4, 0], c: '#3a3038' });
    parts.push({ g: box(0.085, 0.012, 0.085), p: [0, y0 + 0.23, 0.42], c: '#3a3038' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: box(0.01, 0.1, 0.01), p: [sx * 0.036, y0 + 0.28, 0.42 + sz * 0.036], c: '#3a3038' });
    // A tuft of mountain grass on the hump, and a coin somebody dropped.
    for (let i = 0; i < 5; i++) parts.push({ g: new THREE.ConeGeometry(0.014, 0.12, 4), p: [-0.12 + i * 0.02, y0 + 0.38, -0.12 + (i % 2) * 0.03], r: [(i - 2) * 0.16, 0, (i - 2) * 0.22], c: i % 2 ? '#9aa66a' : '#7f9058' });
    coin(parts, 0.17, y0 + 0.24, 0.12, 71, 0.05, 0.3);
    return fuse(parts);
  }, [stone]);
  return (
    <group ref={ref}>
      {side !== 0 && (
        <group position={[-side * 0.2, 0, 0]}>
          <mesh geometry={geo}>
            <meshStandardMaterial vertexColors roughness={0.9} />
          </mesh>
          {/* The lantern's light: unlit, so it shines whatever the sun is doing. */}
          <mesh position={[0, 1.62, 0.42]}>
            <boxGeometry args={[0.066, 0.09, 0.066]} />
            <meshBasicMaterial color="#ffd98a" toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* ── what stands round the tray ───────────────────────────────────── */

/** Gold and what lies on it share a material: a soft shine, and a warmth of its own so it never goes dull in the shade. */
export function GoldMaterial() {
  return <meshStandardMaterial vertexColors roughness={0.38} metalness={0.2} emissive="#6a4c08" emissiveIntensity={0.22} />;
}

/**
 * A heap of gold coins and goblets: a low mound of coins lying every
 * way up, more of them spilled round its foot, one goblet standing in
 * the top of it and one on its side lower down, a string of pearls
 * trailing off it and a jewel or two. No two heaps are the same.
 */
export function CoinHeap({ seed = 0 }: { seed?: number }) {
  const geo = useFused(() => {
    const parts: Part[] = [];
    const R = 0.4;
    const high = 0.25;
    const dome = (r: number) => high * Math.sqrt(Math.max(0, 1 - (r / R) * (r / R)));
    goldMound(parts, R, high, seed);
    // The goblets.
    goblet(parts, [(jit(seed, 20) - 0.5) * 0.12, dome(0.08) - 0.03, (jit(seed, 21) - 0.5) * 0.12], [0.22, jit(seed, 22) * 6, -0.16], 1.25);
    const ga = jit(seed, 23) * 6.28;
    goblet(parts, [Math.cos(ga) * 0.27, dome(0.27) + 0.05, Math.sin(ga) * 0.25], [Math.PI / 2 - 0.2, 0, ga + 1.2], 1.05);
    // Pearls, trailing down the side and out on to the rock.
    const pa = ga + 2.4;
    for (let i = 0; i < 9; i++) {
      const rr = 0.16 + i * 0.045;
      const a = pa + Math.sin(i * 0.9) * 0.22;
      parts.push({ g: ball(0.02, 7, 5), p: [Math.cos(a) * rr, Math.max(dome(rr), 0) + 0.024, Math.sin(a) * rr * 0.94], c: '#f6f0e6' });
    }
    // Two jewels, small.
    for (let i = 0; i < 2; i++) {
      const a = pa + 1.6 + i * 1.5;
      parts.push({ g: new THREE.OctahedronGeometry(0.04, 0), p: [Math.cos(a) * 0.2, dome(0.2) + 0.03, Math.sin(a) * 0.19], r: [0.4, i, 0.3], c: i ? '#5ac8d8' : '#d05a78', flat: true });
    }
    return fuse(parts);
  }, [seed]);
  return (
    <mesh geometry={geo}>
      <GoldMaterial />
    </mesh>
  );
}

/**
 * The treasure chest: oak boards under iron straps, its lid thrown back
 * against the wall, so full that the coins stand in a heap above the
 * rim. A goblet is stuck in the heap, a string of pearls hangs over the
 * front board, and coins have gone over the side. A rope handle at each
 * end and a lock plate on the front, the padlock off and lying beside
 * it. `side` is which side of the board it stands on: the lid goes
 * toward the wall.
 */
export function HoardChest({ side = 1 }: { side?: number }) {
  const { wood, gold } = useMemo(() => {
    const w: Part[] = [];
    const g: Part[] = [];
    const oak = ['#8a5e36', '#7b522e', '#96683c'];
    const iron = '#3f3a44';
    // It lies along the wall: narrow across x, long along z. Front is away from the wall.
    const hx = 0.24;
    const hz = 0.36;
    const high = 0.34;
    const f = side;
    // The base, and the four sides, three boards each with a gap you can see.
    w.push({ g: box(hx * 2, 0.03, hz * 2), p: [0, 0.015, 0], c: oak[1] });
    for (let i = 0; i < 3; i++) {
      const y = 0.03 + (i + 0.5) * ((high - 0.03) / 3);
      const hgt = (high - 0.03) / 3 - 0.008;
      for (const sx of [-1, 1]) w.push({ g: box(0.03, hgt, hz * 2 - 0.005 * i), p: [sx * (hx - 0.015), y, 0], c: oak[(i + (sx > 0 ? 1 : 0)) % 3] });
      for (const sz of [-1, 1]) w.push({ g: box(hx * 2 - 0.062, hgt, 0.03), p: [0, y, sz * (hz - 0.015)], c: oak[(i + (sz > 0 ? 2 : 0)) % 3] });
    }
    // Iron: a strap up each side at a third and two thirds, corner plates, a rim along the top edge.
    for (const z of [-hz * 0.45, hz * 0.45]) {
      for (const sx of [-1, 1]) w.push({ g: box(0.012, high, 0.06), p: [sx * (hx + 0.002), high / 2, z], c: iron });
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) w.push({ g: box(0.045, high + 0.01, 0.045), p: [sx * (hx - 0.012), high / 2, sz * (hz - 0.012)], c: iron });
      w.push({ g: box(0.034, 0.012, hz * 2), p: [sx * (hx - 0.015), high + 0.006, 0], c: iron });
    }
    for (const sz of [-1, 1]) w.push({ g: box(hx * 2, 0.012, 0.034), p: [0, high + 0.006, sz * (hz - 0.015)], c: iron });
    // The lock plate on the front, and the padlock off, on the rock.
    w.push({ g: box(0.014, 0.1, 0.09), p: [f * (hx + 0.006), high * 0.62, 0], c: iron });
    w.push({ g: ball(0.012, 6, 5), p: [f * (hx + 0.016), high * 0.58, 0], c: '#15121a' });
    w.push({ g: box(0.07, 0.022, 0.085), p: [f * (hx + 0.2), 0.011, 0.12], r: [0, 0.5, 0], c: iron });
    w.push({ g: new THREE.TorusGeometry(0.028, 0.008, 5, 10, Math.PI * 1.3), p: [f * (hx + 0.2) + 0.03, 0.012, 0.075], r: [Math.PI / 2, 0, 0.6], c: iron });
    // A rope handle at each end.
    for (const sz of [-1, 1]) {
      w.push({ g: new THREE.TorusGeometry(0.06, 0.012, 5, 10, Math.PI), p: [0, high * 0.6, sz * (hz + 0.004)], r: [Math.PI + sz * 0.5, 0, 0], c: '#c8b07a' });
    }
    // The lid: a barrel top of five staves, thrown right back and leaning on the wall, its inside toward the sky.
    const lid = new THREE.Matrix4().compose(
      new THREE.Vector3(-f * hx, high, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, f * 1.95)),
      new THREE.Vector3(1, 1, 1),
    );
    const onLid = (geo: THREE.BufferGeometry, p: V3, r: V3, c: string) => {
      geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1)));
      geo.applyMatrix4(lid);
      w.push({ g: geo, c });
    };
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) / 5) * Math.PI;
      // In the lid's own frame the hinge is at x 0 and the lid reaches to x 2hx.
      onLid(box(0.155, 0.03, hz * 2), [f * (hx - Math.cos(a) * hx), Math.sin(a) * 0.15, 0], [0, 0, f * (Math.PI / 2 - a)], oak[i % 3]);
    }
    for (const z of [-hz * 0.45, hz * 0.45]) {
      for (let i = 0; i < 5; i++) {
        const a = ((i + 0.5) / 5) * Math.PI;
        onLid(box(0.16, 0.012, 0.06), [f * (hx - Math.cos(a) * hx), Math.sin(a) * 0.15 + 0.02, z], [0, 0, f * (Math.PI / 2 - a)], iron);
      }
    }
    for (const sz of [-1, 1]) onLid(cyl(0.15, 0.15, 0.03, 10, ).scale(hx / 0.15, 1, 1), [f * hx, 0, sz * (hz - 0.015)], [Math.PI / 2, 0, 0], oak[1]);

    // The gold in it: a heap standing above the rim, coins over it, some gone over the side.
    g.push({ g: ball(1, 14, 7), p: [0, high - 0.04, 0], s: [hx - 0.035, 0.15, hz - 0.035], c: '#b88a2c' });
    let n = 0;
    for (let ix = -2; ix <= 2; ix++) {
      for (let iz = -3; iz <= 3; iz++) {
        const x = ix * 0.085 + (jit(n, 1) - 0.5) * 0.04;
        const z = iz * 0.095 + (jit(n, 2) - 0.5) * 0.04;
        const up = 0.15 * Math.sqrt(Math.max(0, 1 - (x / (hx - 0.03)) ** 2 - (z / (hz - 0.03)) ** 2));
        coin(g, x, high - 0.03 + up, z, 500 + n * 1.9, 0.05, 0.7);
        n++;
      }
    }
    for (let i = 0; i < 7; i++) {
      coin(g, f * (hx + 0.07 + jit(i, 7) * 0.2), 0.009, -0.3 + i * 0.1 + (jit(i, 8) - 0.5) * 0.06, 600 + i, 0.05, 0.05);
    }
    coin(g, f * (hx + 0.01), high + 0.03, -0.14, 620, 0.05, 0.9);
    goblet(g, [-f * 0.05, high + 0.04, 0.16], [0.3, 0.4, f * 0.35], 1.2);
    // Pearls over the front board, hanging.
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      g.push({ g: ball(0.019, 7, 5), p: [f * (hx - 0.12 + Math.min(t, 0.45) * 0.3 + (t > 0.45 ? 0.012 : 0)), t > 0.45 ? high + 0.02 - (t - 0.45) * 0.34 : high + 0.075 - t * 0.1, -0.02 + Math.sin(t * 3) * 0.04], c: '#f6f0e6' });
    }
    g.push({ g: new THREE.OctahedronGeometry(0.042, 0), p: [0.04, high + 0.11, -0.22], r: [0.3, 0.6, 0.2], c: '#5ac8d8', flat: true });
    return { wood: w, gold: g };
  }, [side]);
  const woodGeo = useFused(() => fuse(wood), [wood]);
  const goldGeo = useFused(() => fuse(gold), [gold]);
  return (
    <group>
      <mesh geometry={woodGeo}>
        <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={goldGeo}>
        <GoldMaterial />
      </mesh>
    </group>
  );
}

/**
 * Crystals: a cluster of quartz grown out of a lump of rock. Six-sided
 * columns with pointed ends, one big one near the middle and the rest
 * leaning out from it every way, so from above it is a star of points.
 * Pale, bluer low down and nearly white at the tips, with a glow of its
 * own in the shade.
 */
export function PeakCrystal({ seed = 0 }: { seed?: number }) {
  const { stone, quartz } = useMemo(() => {
    const st: Part[] = [];
    const q: Part[] = [];
    st.push({ g: rock(seed + 1, 1, 0.25), p: [0, 0.07, 0], s: [0.34, 0.14, 0.3], c: STONE[1], flat: true });
    st.push({ g: rock(seed + 2, 0, 0.3), p: [0.2, 0.05, 0.14], r: [0, 1, 0.3], s: [0.14, 0.09, 0.13], c: STONE[0], flat: true });
    st.push({ g: rock(seed + 3, 0, 0.3), p: [-0.22, 0.05, -0.1], r: [0.3, 2, 0], s: [0.13, 0.08, 0.14], c: STONE[3], flat: true });
    const count = 7;
    for (let i = 0; i < count; i++) {
      const main = i === 0;
      const a = main ? jit(seed, 30) * 6 : ((i - 1) / (count - 1)) * 6.28 + jit(seed + i, 1) * 0.5;
      const lean = main ? 0.12 : 0.42 + jit(seed + i, 2) * 0.42;
      const h = main ? 0.62 : 0.26 + jit(seed + i, 3) * 0.26;
      const r = main ? 0.085 : 0.045 + jit(seed + i, 4) * 0.03;
      const root = main ? 0.02 : 0.1 + jit(seed + i, 5) * 0.05;
      // Each column is drawn about its foot, leaned over, then turned to its place in the star.
      const m = new THREE.Matrix4()
        .makeRotationY(-a)
        .multiply(new THREE.Matrix4().makeTranslation(root, 0.08, 0))
        .multiply(new THREE.Matrix4().makeRotationZ(-lean))
        .multiply(new THREE.Matrix4().makeRotationY(jit(seed + i, 6) * 1.05));
      const shaft = cyl(r, r * 1.08, h, 6);
      shaft.translate(0, h / 2, 0);
      shaft.applyMatrix4(m);
      const low = cyl(r * 1.09, r * 1.12, h * 0.35, 6);
      low.translate(0, h * 0.17, 0);
      low.applyMatrix4(m);
      const tip = new THREE.ConeGeometry(r, r * 1.7, 6);
      tip.translate(0, h + r * 0.85, 0);
      tip.applyMatrix4(m);
      q.push({ g: shaft, c: QUARTZ.body, flat: true }, { g: low, c: QUARTZ.deep, flat: true }, { g: tip, c: QUARTZ.tip, flat: true });
    }
    return { stone: st, quartz: q };
  }, [seed]);
  const stoneGeo = useFused(() => fuse(stone), [stone]);
  const quartzGeo = useFused(() => fuse(quartz), [quartz]);
  return (
    <group>
      <mesh geometry={stoneGeo}>
        <meshStandardMaterial vertexColors roughness={0.95} flatShading />
      </mesh>
      <mesh geometry={quartzGeo}>
        <meshStandardMaterial vertexColors roughness={0.18} emissive="#3f9ab4" emissiveIntensity={0.32} flatShading />
      </mesh>
    </group>
  );
}

/**
 * Rocks: a boulder and two lesser ones fallen against it, lichen on the
 * big one's shoulder, a tuft of mountain grass in the gap, an edelweiss
 * or two, and one gold coin that rolled this far.
 */
export function PeakRock({ seed = 0 }: { seed?: number }) {
  const turn = jit(seed, 1) * 6.28;
  const geo = useFused(() => {
    const parts: Part[] = [];
    parts.push({ g: rock(seed + 4, 1, 0.26), p: [0, 0.17, 0], r: [0.2, 0.4, 0.1], s: [0.36, 0.3, 0.3], c: STONE[Math.floor(jit(seed, 2) * 3)], flat: true });
    parts.push({ g: rock(seed + 5, 0, 0.3), p: [0.3, 0.09, 0.14], r: [0.5, 1.3, 0], s: [0.2, 0.15, 0.17], c: STONE[3], flat: true });
    parts.push({ g: rock(seed + 6, 0, 0.3), p: [-0.14, 0.07, 0.28], r: [0.1, 2.3, 0.4], s: [0.15, 0.11, 0.13], c: STONE[4], flat: true });
    // Lichen, in flat pale patches on the big one.
    for (const [x, y, z, s] of [[-0.08, 0.4, -0.06, 0.1], [0.06, 0.41, 0.04, 0.07], [-0.2, 0.3, 0.06, 0.06]] as const) {
      parts.push({ g: ball(1, 8, 5), p: [x, y, z], s: [s, 0.022, s * 0.8], c: '#b9b584' });
    }
    // Grass in the gap.
    for (let i = 0; i < 7; i++) {
      parts.push({ g: new THREE.ConeGeometry(0.014, 0.16 + jit(seed + i, 3) * 0.08, 4), p: [0.14 + (jit(seed + i, 4) - 0.5) * 0.08, 0.08, 0.3 + (jit(seed + i, 5) - 0.5) * 0.08], r: [(jit(seed + i, 6) - 0.5) * 0.8, 0, (jit(seed + i, 7) - 0.5) * 0.8], c: i % 2 ? '#9aa66a' : '#7f9058' });
    }
    // Edelweiss: a star of woolly white petals round a yellow middle, flat to the sky.
    for (const [x, z] of [[0.3, 0.34], [0.04, 0.42]] as const) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.28;
        parts.push({ g: ball(1, 6, 4), p: [x + Math.cos(a) * 0.03, 0.05, z + Math.sin(a) * 0.03], r: [0, -a, 0], s: [0.028, 0.008, 0.012], c: '#f4f1e4' });
      }
      parts.push({ g: ball(0.012, 6, 4), p: [x, 0.056, z], c: '#e8c44a' });
      parts.push({ g: cyl(0.005, 0.005, 0.05, 4), p: [x, 0.025, z], c: '#8a9a62' });
    }
    coin(parts, -0.36, 0.01, -0.06, seed + 9, 0.055, 0.05);
    return fuse(parts);
  }, [seed]);
  return (
    <mesh geometry={geo} rotation={[0, turn, 0]}>
      <meshStandardMaterial vertexColors roughness={0.93} />
    </mesh>
  );
}
