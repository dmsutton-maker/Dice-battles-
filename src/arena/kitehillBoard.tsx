import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TUNING } from '../game/tuning';
import { Instanced, Placement } from './Instanced';
import { jit, WIND_X, WIND_Z } from './kitehillPlace';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import type { ArenaTheme } from './themeData';

/*
  Kite Hill's own pieces, Season 5 of the pass, Wind & Wings (built
  13 Dec 2026): the dry-stone wall, the little windmill on each far
  corner, the big windmill, the oak, the wind socks, the picnic rugs,
  the dandelions and the sapling on the retreat's two posts. The
  children, their kites, the seeds, the rippling grass and the cloud
  shadows are the life's (kiteLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: the wall is its row of cope stones set on edge, a
  windmill is its four sails (leaned well back, so that they face the
  camera and are not seen edge on), the oak is its crown, a wind sock is
  its striped sleeve streaming flat, a picnic is what is laid out on the
  rug.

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
  c: string;
  /** Faceted, for stone: every face gets its own normal. */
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
    let out = g;
    if (g.index) {
      out = g.toNonIndexed();
      g.dispose();
    }
    if (flat) out.computeVertexNormals();
    if (!out.getAttribute('uv')) {
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
    }
    color.set(c);
    const hue = new Float32Array(out.getAttribute('position').count * 3);
    for (let i = 0; i < hue.length; i += 3) color.toArray(hue, i);
    out.setAttribute('color', new THREE.BufferAttribute(hue, 3));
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
export const ball = (r: number, w = 9, h = 6) => new THREE.SphereGeometry(r, w, h);

/** A bent rod through the given points: a bough, a rope, a stalk. */
export function rod(points: V3[], r: number, seg = 8, sides = 5): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, seg, r, sides, false);
}

/**
 * A lump: a twenty-sided ball (eighty with `detail` 1) with every corner
 * pulled in or pushed out by its own fixed amount, so no two are alike
 * and none is a ball. A field stone, or with detail a mass of leaves.
 */
export function lump(seed: number, rough = 0.2, detail = 0): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = Math.round(v.x * 50) * 7.31 + Math.round(v.y * 50) * 3.17 + Math.round(v.z * 50) * 11.9;
    v.multiplyScalar(1 - rough * jit(seed + key, 3));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/**
 * A block of stone as it comes out of a field: a box with each of its
 * eight corners knocked a little out of true, faceted. One of these is
 * every stone of the wall, stretched and turned.
 */
function fieldStone(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = Math.sign(v.x) * 1 + Math.sign(v.y) * 3 + Math.sign(v.z) * 9;
    pos.setXYZ(
      i,
      v.x * (1 - 0.3 * jit(key, 1)),
      v.y * (1 - 0.34 * jit(key, 2)),
      v.z * (1 - 0.22 * jit(key, 3)),
    );
  }
  g.computeVertexNormals();
  return g;
}

/** A small picture painted from a function, built once for the app's life (textureCache.ts). */
export function texture(key: string, w: number, h: number, paint: (x: number, y: number) => [number, number, number, number]): THREE.Texture {
  return cachedTexture(`kitehill:${key}`, () => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = paint(x, y);
        const i = (y * w + x) * 4;
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
        data[i + 3] = c[3];
      }
    }
    const t = new THREE.DataTexture(data, w, h);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });
}

/* ── colours ──────────────────────────────────────────────────────── */

/** Field stone: greys that lean warm, a pale one, a dark one. */
export const STONE = ['#a39e90', '#8f8a7e', '#b4ae9e', '#7d786e', '#9a9484', '#c4bdaa', '#aaa392'];
/** Stone with lichen on it, and stone with moss. */
const LICHEN = ['#b8b678', '#c9c48a'];
const MOSSY = ['#7f9a5a', '#8faa66'];
export const GRASS = ['#5fa048', '#74b456', '#4f8f40', '#88c064'];
export const LEAF = ['#4f8f3e', '#3f7d36', '#62a24a', '#75b358'];
const WOOD = '#8a6a48';
const WOOD_DARK = '#6a5038';
const CREAM = '#f6ecd2';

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

/**
 * The faces of the wall: courses of flat field stones laid dry, no two
 * the same length, a dark joint between, the odd one with lichen on it.
 * It wraps from side to side.
 */
function wallTexture(): THREE.Texture {
  const W = 256;
  const H = 128;
  // Seven courses, thicker at the foot.
  const BEDS = [0, 22, 42, 60, 77, 93, 107, 128];
  const stones = STONE.map((h) => {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as [number, number, number];
  });
  return texture('wall', W, H, (x, y) => {
    let c = 0;
    while (y >= BEDS[c + 1]) c++;
    const n = 4 + ((c * 5 + 2) % 3);
    // Which stone of this course: the joints are at jittered places and the last wraps on to the first.
    const at = (k: number) => ((k + (jit(c * 17 + ((k % n) + n) % n, 5) - 0.5) * 0.56) / n) * W;
    let k = Math.floor((x / W) * n);
    if (x < at(k)) k -= 1;
    else if (x >= at(k + 1)) k += 1;
    const left = x - at(k);
    const right = at(k + 1) - x;
    const top = BEDS[c + 1] - y;
    const bottom = y - BEDS[c];
    const id = c * 31 + (((k % n) + n) % n);
    const base = stones[Math.floor(jit(id, 1) * stones.length)];
    const grain = jit(Math.floor(x / 2) * 3.1 + id, Math.floor(y / 2) * 1.7);
    let f = 0.9 + jit(id, 2) * 0.16 + (grain - 0.5) * 0.1;
    // The joint: dark, and the stone's top edge catches the light.
    const edge = Math.min(left, right, top, bottom);
    if (edge < 1.6) f *= 0.5 + edge * 0.2;
    else if (top < 4 && top >= 1.6) f *= 1.08;
    else if (bottom < 3.5) f *= 0.9;
    let r = base[0] * f;
    let g = base[1] * f;
    let b = base[2] * f;
    // Lichen on one stone in six: a pale yellow-green bloom, thickest in the middle of it.
    if (jit(id, 7) < 0.17) {
      const mx = (x - (at(k) + at(k + 1)) / 2) / ((at(k + 1) - at(k)) * 0.42);
      const my = (y - (BEDS[c] + BEDS[c + 1]) / 2) / ((BEDS[c + 1] - BEDS[c]) * 0.42);
      const bloom = Math.max(0, 1 - Math.hypot(mx, my)) * (0.5 + 0.3 * grain);
      r = r * (1 - bloom) + 190 * bloom;
      g = g * (1 - bloom) + 188 * bloom;
      b = b * (1 - bloom) + 128 * bloom;
    }
    return [Math.min(255, r), Math.min(255, g), Math.min(255, b), 255];
  });
}

/** The six faces of the wall anybody can see, as one geometry: [middle, which way it faces, how long]. */
function wallFaces(): THREE.BufferGeometry {
  const REPEAT = 2.3; // world units of wall to one turn of the picture
  const faces: { p: V3; yaw: number; len: number; h: number; y: number }[] = [
    // Inside, the two long walls and the far one.
    { p: [-halfW + 0.008, 0, 0], yaw: Math.PI / 2, len: innerDepth, h: wallHeight + 0.05, y: (wallHeight - 0.05) / 2 },
    { p: [halfW - 0.008, 0, 0], yaw: -Math.PI / 2, len: innerDepth, h: wallHeight + 0.05, y: (wallHeight - 0.05) / 2 },
    { p: [0, 0, -halfD + 0.008], yaw: 0, len: innerWidth, h: wallHeight + 0.05, y: (wallHeight - 0.05) / 2 },
    // Outside, the two long walls and the near one.
    { p: [-OUT_X - 0.008, 0, 0], yaw: -Math.PI / 2, len: OUT_Z * 2, h: wallHeight + 0.12, y: (wallHeight - 0.12) / 2 },
    { p: [OUT_X + 0.008, 0, 0], yaw: Math.PI / 2, len: OUT_Z * 2, h: wallHeight + 0.12, y: (wallHeight - 0.12) / 2 },
    { p: [0, 0, OUT_Z + 0.008], yaw: 0, len: OUT_X * 2, h: wallHeight + 0.12, y: (wallHeight - 0.12) / 2 },
  ];
  const planes = faces.map(({ p, yaw, len, h, y }, i) => {
    const g = new THREE.PlaneGeometry(len, h);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (len / REPEAT) + i * 0.37, uv.getY(k));
    g.rotateY(yaw);
    g.translate(p[0], y, p[2]);
    return g;
  });
  const merged = mergeGeometries(planes, false);
  for (const g of planes) g.dispose();
  return merged;
}

/**
 * Kite Hill's wall: a dry-stone wall. Flat field stones laid in courses
 * without mortar (the faces, painted), a course of wide flat through
 * stones along the top, and on that the copes: a row of flat stones set
 * on edge across the wall, tall and short by turns, every one leaning
 * its own way, which from above is the whole look of such a wall. Lichen
 * on some and moss on a few; grass and thrift growing out of the top
 * here and there; stones that have come off lying in the grass at its
 * foot with the long grass grown up round them; and a little cairn on
 * each near corner post. Every stone is one instanced draw; the faces
 * are one mesh; the grass one draw, the flowers one and the cairns one.
 */
export function DryStoneWall() {
  const { stones, tufts, blooms } = useMemo(() => {
    const stones: Placement[] = [];
    const tufts: Placement[] = [];
    const blooms: Placement[] = [];
    const grey = (seed: number): string => {
      const k = jit(seed, 11);
      if (k < 0.08) return LICHEN[Math.floor(jit(seed, 12) * LICHEN.length)];
      if (k < 0.125) return MOSSY[Math.floor(jit(seed, 12) * MOSSY.length)];
      return STONE[Math.floor(jit(seed, 13) * STONE.length)];
    };
    const tuft = (x: number, y: number, z: number, size: number, seed: number) => {
      for (let b = 0; b < 3; b++) {
        tufts.push({
          position: [x + (jit(seed, b) - 0.5) * 0.07, y + size * 0.42, z + (jit(seed, b + 5) - 0.5) * 0.07],
          rotation: [(jit(seed, b + 9) - 0.5) * 0.9 + WIND_Z * 0.3, jit(seed, b + 13) * 6, (jit(seed, b + 17) - 0.5) * 0.9 - WIND_X * 0.3],
          scale: [size * 0.2, size, size * 0.2],
          color: GRASS[Math.floor(jit(seed, b + 21) * GRASS.length)],
        });
      }
    };
    for (const run of RUNS) {
      // The through stones: one flat course, a hand wider than the wall, stone after stone.
      let s = 0;
      let i = 0;
      while (s < run.len) {
        const seed = run.id * 1000 + i;
        const long = Math.min(0.42 + jit(seed, 1) * 0.5, run.len - s);
        const m = s + long / 2;
        stones.push({
          position: [run.ax + run.tx * m, wallHeight + 0.03, run.az + run.tz * m],
          rotation: [0, run.yaw + (jit(seed, 2) - 0.5) * 0.05, 0],
          scale: [long - 0.02, 0.085, wallThickness + 0.07 + jit(seed, 3) * 0.06],
          color: grey(seed + 300),
        });
        s += long;
        i++;
      }
      // The copes, on edge across the wall. The long walls stop short of the corners, which are
      // the windmills' at the far end and the posts' at the near.
      const from = run.id < 2 ? 0.5 : 0.03;
      const to = run.id < 2 ? run.len - 0.47 : run.len - 0.03;
      s = from;
      i = 0;
      while (s < to - 0.08) {
        const seed = run.id * 1000 + 500 + i;
        const thick = 0.085 + jit(seed, 1) * 0.085;
        // Lower along the far wall, so that the figures in the jail behind it show from the knee up.
        const tall = ((i % 2 ? 0.2 : 0.29) + jit(seed, 2) * 0.09) * (run.id === 2 ? 0.6 : 1);
        const m = s + thick / 2;
        const off = (jit(seed, 4) - 0.5) * 0.05;
        const x = run.ax + run.tx * m + run.nx * off;
        const z = run.az + run.tz * m + run.nz * off;
        stones.push({
          position: [x, wallHeight + 0.06 + tall / 2, z],
          rotation: [0, run.yaw + (jit(seed, 5) - 0.5) * 0.16, (jit(seed, 6) - 0.5) * 0.3],
          order: 'YXZ',
          scale: [thick, tall, wallThickness - 0.02 + jit(seed, 7) * 0.1],
          color: grey(seed),
        });
        // Something growing out of the top, between two copes.
        const grows = jit(seed, 8);
        if (grows < 0.07) tuft(x + run.nx * 0.16, wallHeight + 0.12, z + run.nz * 0.16, 0.2, seed);
        else if (grows < 0.115) {
          // Thrift: a cushion of small pink heads.
          for (let b = 0; b < 4; b++) {
            blooms.push({
              position: [x + run.nx * 0.17 + (jit(seed, b + 30) - 0.5) * 0.11, wallHeight + 0.16 + jit(seed, b + 34) * 0.05, z + run.nz * 0.17 + (jit(seed, b + 38) - 0.5) * 0.11],
              scale: 0.034 + jit(seed, b + 42) * 0.012,
              color: b % 2 ? '#eaa6c0' : '#f3c2d4',
            });
          }
          tuft(x + run.nx * 0.17, wallHeight + 0.07, z + run.nz * 0.17, 0.1, seed + 7);
        }
        s += thick + 0.012 + jit(seed, 3) * 0.02;
        i++;
      }
      // At the foot, outside: stones that have come off, and the long grass nobody can mow.
      const outer = wallThickness / 2;
      for (let m = 0.25; m < run.len - 0.2; m += 0.24) {
        const seed = run.id * 1000 + 800 + Math.round(m * 10);
        const x = run.ax + run.tx * m + run.nx * (outer + 0.07 + jit(seed, 1) * 0.1);
        const z = run.az + run.tz * m + run.nz * (outer + 0.07 + jit(seed, 1) * 0.1);
        if (run.id === 2) continue; // the jail stands against the far wall
        if (jit(seed, 2) < 0.28) {
          const size = 0.09 + jit(seed, 3) * 0.1;
          stones.push({
            position: [x + run.nx * 0.07, -0.12 + size * 0.42, z + run.nz * 0.07],
            rotation: [(jit(seed, 4) - 0.5) * 0.5, jit(seed, 5) * 6, (jit(seed, 6) - 0.5) * 0.5],
            scale: [size * 1.5, size * 0.9, size * 1.1],
            color: grey(seed + 50),
          });
        } else if (jit(seed, 2) < 0.86) {
          tuft(x, -0.12, z, 0.2 + jit(seed, 7) * 0.12, seed);
          if (jit(seed, 8) < 0.3) blooms.push({ position: [x + 0.06, 0.1 + jit(seed, 9) * 0.08, z + 0.04], scale: [0.05, 0.02, 0.05], color: '#f8f6ec' });
        }
      }
    }
    return { stones, tufts, blooms };
  }, []);
  const faces = useFused(wallFaces, []);
  const stone = useFused(fieldStone, []);
  const map = useMemo(wallTexture, []);
  // A cairn on each near corner post (a square cap 0.75 across, which ThemedArena draws for
  // every board): five rounded stones piled, the biggest nearly the width of the cap, low.
  const cairns = useFused(() => {
    const parts: Part[] = [];
    const top = wallHeight + 0.25;
    for (const sx of [-1, 1]) {
      const pile: [number, number, number, number, number][] = [
        [0, 0.07, 0, 0.33, 0.11], [-0.2, 0.05, 0.2, 0.15, 0.08], [0.21, 0.05, -0.19, 0.14, 0.08], [0.03, 0.2, -0.02, 0.21, 0.09], [0.0, 0.31, 0.02, 0.12, 0.07],
      ];
      pile.forEach(([x, y, z, r, h], k) => {
        parts.push({ g: lump(k * 9 + (sx > 0 ? 50 : 20), 0.24), p: [sx * OUT_X + x * sx, top + y, OUT_Z + z], r: [0, k * 1.3 + sx, 0], s: [r, h, r * 0.88], c: STONE[(k * 2 + (sx > 0 ? 1 : 0)) % STONE.length], flat: true });
      });
      // Grass in the corners of the cap that the pile leaves bare.
      for (const [gx, gz] of [[-0.28, -0.27], [0.29, 0.27], [0.28, -0.3], [-0.27, 0.3]]) {
        for (let b = 0; b < 3; b++) parts.push({ g: new THREE.ConeGeometry(0.03, 0.15, 4), p: [sx * OUT_X + gx + (b - 1) * 0.04, top + 0.06, OUT_Z + gz + (b % 2) * 0.04], r: [(b - 1) * 0.3, b, (b - 1) * 0.3], c: GRASS[(b + (gx > 0 ? 1 : 0)) % GRASS.length] });
      }
    }
    return fuse(parts);
  }, []);
  return (
    <group>
      <mesh geometry={faces}>
        <meshStandardMaterial map={map} roughness={0.95} />
      </mesh>
      <mesh geometry={cairns}>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <Instanced items={stones}>
        <primitive object={stone} attach="geometry" />
        <meshStandardMaterial color="#ffffff" roughness={0.95} flatShading />
      </Instanced>
      <Instanced items={tufts}>
        <coneGeometry args={[1, 1, 4]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </Instanced>
      <Instanced items={blooms}>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </Instanced>
    </group>
  );
}

/* ── windmills ────────────────────────────────────────────────────── */

/**
 * How far back a windmill's sails lean. A real mill's lean a hand's
 * width; these lean most of the way over, as a toy windmill's would,
 * because the camera is overhead and four sails seen edge on are a
 * stick.
 */
const SAIL_LEAN = 0.92;

/** The four sails, about the middle of the hub: a stock, a cloth and its bars, four times round. */
function sailsGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const spin = (k: number, x: number, y: number): V3 => {
    const a = (k * Math.PI) / 2;
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0];
  };
  for (let k = 0; k < 4; k++) {
    const r: V3 = [0, 0, (k * Math.PI) / 2];
    const at = (x: number, y: number, z = 0): V3 => {
      const p = spin(k, x, y);
      return [p[0], p[1], z];
    };
    // The stock, and the cloth laced to one side of it.
    parts.push({ g: box(0.034, 0.5, 0.026), p: at(0, 0.26), r, c: WOOD_DARK });
    parts.push({ g: box(0.15, 0.36, 0.012), p: at(0.092, 0.31, -0.004), r, c: CREAM });
    // The sail bars across it and the hem down its far edge.
    for (const y of [0.14, 0.255, 0.37, 0.485]) parts.push({ g: box(0.165, 0.016, 0.02), p: at(0.088, y, 0.004), r, c: WOOD_DARK });
    parts.push({ g: box(0.014, 0.36, 0.02), p: at(0.168, 0.31, 0.004), r, c: WOOD_DARK });
  }
  parts.push({ g: cyl(0.05, 0.05, 0.07, 8), r: [Math.PI / 2, 0, 0], c: '#4a3c30' });
  parts.push({ g: ball(0.036, 8, 6), p: [0, 0, 0.04], c: '#d8b65a' });
  return fuse(parts);
}

/** The mill itself, standing on y 0: a round white tower, a wooden gallery round it, a russet cap, the tail pole behind. */
function millGeometry(body: string, roof: string): THREE.BufferGeometry {
  const parts: Part[] = [];
  parts.push({ g: cyl(0.2, 0.31, 0.8, 12), p: [0, 0.4, 0], c: body });
  // Tarred boards round the foot, and the gallery half way up on its brackets.
  parts.push({ g: cyl(0.312, 0.325, 0.12, 12), p: [0, 0.06, 0], c: '#6f675c' });
  parts.push({ g: cyl(0.35, 0.35, 0.028, 14), p: [0, 0.4, 0], c: WOOD });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    parts.push({ g: box(0.016, 0.09, 0.016), p: [Math.cos(a) * 0.335, 0.455, Math.sin(a) * 0.335], c: WOOD_DARK });
  }
  parts.push({ g: new THREE.TorusGeometry(0.335, 0.012, 4, 14), p: [0, 0.5, 0], r: [Math.PI / 2, 0, 0], c: WOOD_DARK });
  // The door, round-headed, and two windows up the front.
  parts.push({ g: box(0.1, 0.2, 0.03), p: [0, 0.2, 0.285], r: [-0.14, 0, 0], c: '#5f8a8a' });
  parts.push({ g: cyl(0.05, 0.05, 0.03, 10), p: [0, 0.3, 0.272], r: [Math.PI / 2 - 0.14, 0, 0], c: '#5f8a8a' });
  parts.push({ g: box(0.05, 0.07, 0.02), p: [0.02, 0.62, 0.228], r: [-0.14, 0, 0], c: '#3f4a55' });
  parts.push({ g: box(0.045, 0.06, 0.02), p: [-0.19, 0.6, 0.12], r: [-0.14, -1.0, 0], c: '#3f4a55' });
  // The cap: a russet dome a little wider than the tower's head, a ball on top.
  parts.push({ g: new THREE.SphereGeometry(0.245, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), p: [0, 0.79, 0], s: [1, 0.86, 1.08], c: roof });
  parts.push({ g: cyl(0.25, 0.25, 0.03, 12), p: [0, 0.8, 0], s: [1, 1, 1.08], c: '#7d4636' });
  parts.push({ g: ball(0.034, 8, 6), p: [0, 1.02, 0], c: '#d8b65a' });
  // The tail pole, down the back of it to a little wheel, which is how the miller turns the cap.
  parts.push({ g: box(0.026, 0.026, 0.62), p: [0, 0.6, -0.4], r: [-0.62, 0, 0], c: WOOD_DARK });
  parts.push({ g: cyl(0.07, 0.07, 0.02, 10), p: [0, 0.4, -0.66], r: [0, 0, Math.PI / 2], c: WOOD });
  return fuse(parts);
}

/**
 * A windmill whose sails turn. `size` is how big (1 is the corner
 * one), `out` which way it is turned a little, so that the two on the
 * corners do not stand like soldiers.
 */
function Mill({ body, roof, size, out, phase }: { body: string; roof: string; size: number; out: number; phase: number }) {
  const mill = useFused(() => millGeometry(body, roof), [body, roof]);
  const sails = useFused(sailsGeometry, []);
  const wheel = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      // One turn in about fourteen seconds: slow enough to be watched at twenty frames a second.
      if (wheel.current) wheel.current.rotation.z = -(t * 0.45 + phase);
    },
    [phase],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group scale={size} rotation={[0, out * 0.3, 0]}>
      <mesh geometry={mill}>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      {/* The windshaft comes out of the front of the cap, leaning back with the sails. */}
      <group position={[0, 0.9, 0.2]} rotation={[-SAIL_LEAN, 0, 0]}>
        <mesh position={[0, 0, -0.08]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.022, 0.022, 0.16, 6]} />
          <meshStandardMaterial color="#4a3c30" roughness={0.8} />
        </mesh>
        <group ref={wheel} scale={1.06}>
          <mesh geometry={sails}>
            <meshStandardMaterial vertexColors roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/**
 * The far corners: a little windmill on each, on a round drum of the
 * wall's own stone that comes up from the ground. ThemedArena draws one
 * corner piece inside a group at each far corner and does not say which
 * it is, so this reads its parent's position once it is mounted.
 */
export function MillCorner({ theme }: { theme: ArenaTheme }) {
  const ref = useRef<THREE.Group>(null);
  const [left, setLeft] = React.useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  const drum = useFused(() => {
    const parts: Part[] = [];
    const top = wallHeight + 0.1;
    parts.push({ g: cyl(0.4, 0.45, top + 0.12, 12), p: [0, (top - 0.12) / 2, 0], c: STONE[1], flat: true });
    // A coping of flat stones round the top of it, and a few standing proud down the side.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      parts.push({ g: box(0.27, 0.07, 0.17), p: [Math.cos(a) * 0.36, top + 0.01, Math.sin(a) * 0.36], r: [0, -a + Math.PI / 2 + (jit(i, 1) - 0.5) * 0.2, 0], c: STONE[(i * 3) % STONE.length], flat: true });
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.PI * 0.1 + jit(i, 2) * Math.PI * 2;
      const y = 0.1 + jit(i, 3) * (top - 0.3);
      const r = 0.425 - (y / top) * 0.035;
      parts.push({ g: box(0.2, 0.09, 0.05), p: [Math.cos(a) * r, y, Math.sin(a) * r], r: [0, -a + Math.PI / 2, 0], c: STONE[(i * 5 + 2) % STONE.length], flat: true });
    }
    return fuse(parts);
  }, []);
  return (
    <group ref={ref}>
      {left !== null && (
        <>
          <mesh geometry={drum}>
            <meshStandardMaterial vertexColors roughness={0.95} />
          </mesh>
          <group position={[0, wallHeight + 0.1, 0]}>
            <Mill body={theme.tower.body} roof={theme.tower.roof} size={1} out={left ? -1 : 1} phase={left ? 0 : 0.6} />
          </group>
        </>
      )}
    </group>
  );
}

/**
 * The big windmill, beside the jail: the same mill half as big again, on a
 * low stone footing in a ring of long grass, a path of four flat stones
 * to its door.
 */
export function HillWindmill() {
  const base = useFused(() => {
    const parts: Part[] = [];
    parts.push({ g: cyl(0.54, 0.6, 0.2, 14), p: [0, -0.02, 0], c: STONE[0], flat: true });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      parts.push({ g: box(0.32, 0.08, 0.18), p: [Math.cos(a) * 0.52, 0.09, Math.sin(a) * 0.52], r: [0, -a + Math.PI / 2 + (jit(i, 4) - 0.5) * 0.2, 0], c: STONE[(i * 3 + 1) % STONE.length], flat: true });
    }
    for (let i = 0; i < 4; i++) {
      parts.push({ g: cyl(0.11, 0.12, 0.04, 7), p: [0.05 + (i % 2) * 0.1, -0.08, 0.72 + i * 0.2], r: [0, i * 1.3, 0], s: [1.2, 1, 0.9], c: STONE[(i * 2 + 5) % STONE.length], flat: true });
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.3;
      const r = 0.64 + jit(i, 5) * 0.1;
      if (Math.abs(a - Math.PI / 2) < 0.35) continue;
      parts.push({ g: new THREE.ConeGeometry(0.035, 0.24, 4), p: [Math.cos(a) * r, 0, Math.sin(a) * r], r: [WIND_Z * 0.3, i, -WIND_X * 0.3], c: GRASS[i % GRASS.length] });
    }
    return fuse(parts);
  }, []);
  return (
    <group>
      <mesh geometry={base}>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <group position={[0, 0.06, 0]}>
        <Mill body="#f1ece0" roof="#a8604a" size={1.5} out={1} phase={1.9} />
      </group>
    </group>
  );
}

/* ── the oak ──────────────────────────────────────────────────────── */

/**
 * The big oak: a short thick trunk with its roots showing, three boughs,
 * and a crown of a dozen masses of leaf, light on top and dark under,
 * no two the same green. A rope swing hangs from the bough that reaches
 * toward the board, and sways.
 */
export function OakTree() {
  const tree = useFused(() => {
    const parts: Part[] = [];
    const bark = '#7a5a3e';
    parts.push({ g: cyl(0.17, 0.26, 0.95, 9), p: [0, 0.4, 0], c: bark });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      parts.push({ g: rod([[Math.cos(a) * 0.14, 0.2, Math.sin(a) * 0.14], [Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3], [Math.cos(a) * 0.46, -0.1, Math.sin(a) * 0.46]], 0.055, 5, 5), c: bark });
    }
    // Boughs: one toward the board (the swing's), one back, one out.
    parts.push({ g: rod([[0, 0.8, 0], [-0.3, 1.0, 0.25], [-0.72, 1.06, 0.5]], 0.06, 6, 5), c: bark });
    parts.push({ g: rod([[0, 0.8, 0], [0.25, 1.05, -0.3], [0.5, 1.2, -0.55]], 0.06, 6, 5), c: bark });
    parts.push({ g: rod([[0, 0.8, 0], [0.35, 1.0, 0.2], [0.62, 1.12, 0.3]], 0.055, 6, 5), c: bark });
    // The crown: a ring of leaf masses, a second smaller ring above, one on top.
    const mass = (x: number, y: number, z: number, r: number, i: number) => {
      parts.push({ g: lump(i * 7 + 3, 0.22, 1), p: [x, y, z], r: [0, i * 1.7, 0], s: [r, r * 0.72, r], c: LEAF[(i * 3 + 1) % LEAF.length] });
      // The sunlit top of it, a paler cap sitting in the mass.
      parts.push({ g: lump(i * 7 + 5, 0.2, 1), p: [x + 0.04, y + r * 0.3, z - 0.03], r: [0, i * 2.3, 0], s: [r * 0.66, r * 0.5, r * 0.66], c: i % 2 ? '#86c064' : '#7ab65c' });
    };
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      const d = 0.56 + jit(i, 6) * 0.12;
      mass(Math.cos(a) * d, 1.22 + jit(i, 7) * 0.14, Math.sin(a) * d, 0.36 + jit(i, 8) * 0.1, i);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.9;
      mass(Math.cos(a) * 0.26, 1.52 + jit(i, 9) * 0.1, Math.sin(a) * 0.26, 0.36 + jit(i, 10) * 0.08, i + 7);
    }
    mass(0.02, 1.74, 0, 0.34, 11);
    return fuse(parts);
  }, []);
  const swing = useFused(() => {
    const parts: Part[] = [];
    // Hung from (0, 0, 0): two ropes and a board.
    for (const s of [-1, 1]) parts.push({ g: cyl(0.008, 0.008, 0.72, 4), p: [s * 0.09, -0.36, 0], c: '#d8c9a0' });
    parts.push({ g: box(0.26, 0.03, 0.11), p: [0, -0.73, 0], c: '#b8895a' });
    return fuse(parts);
  }, []);
  const rope = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (rope.current) rope.current.rotation.x = 0.34 * Math.sin(t * 1.5);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <mesh geometry={tree}>
        <meshStandardMaterial vertexColors roughness={0.9} flatShading />
      </mesh>
      <group ref={rope} position={[-0.74, 1.04, 0.52]} rotation={[0, 0.5, 0]}>
        <mesh geometry={swing}>
          <meshStandardMaterial vertexColors roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}

/* ── wind socks ───────────────────────────────────────────────────── */

/**
 * A wind sock: a striped sleeve on a hoop at the top of a white pole
 * taller than the wall (or the wall hides the one that streams toward
 * it), streaming flat downwind and wagging. Coral and white, not the orange
 * of a real one, which is a die's face.
 */
export function WindSock({ seed = 0 }: { seed?: number }) {
  const pole = useFused(() => {
    const parts: Part[] = [];
    parts.push({ g: cyl(0.028, 0.038, 1.95, 7), p: [0, 0.85, 0], c: '#f4f1e8' });
    parts.push({ g: cyl(0.07, 0.09, 0.06, 8), p: [0, -0.09, 0], c: STONE[1], flat: true });
    parts.push({ g: ball(0.04, 8, 6), p: [0, 1.85, 0], c: '#d8b65a' });
    return fuse(parts);
  }, []);
  const sock = useFused(() => {
    const parts: Part[] = [];
    // Along +x from the pole: the hoop, then six rings of cloth, each a little narrower, drooping, open at the end.
    parts.push({ g: new THREE.TorusGeometry(0.15, 0.014, 5, 12), p: [0.05, 0, 0], r: [0, Math.PI / 2, 0], c: '#5a5560' });
    const LEN = 0.17;
    for (let i = 0; i < 6; i++) {
      const r0 = 0.15 - i * 0.012;
      const r1 = 0.15 - (i + 1) * 0.012;
      const droop = -0.009 * i * i;
      parts.push({
        g: new THREE.CylinderGeometry(r1, r0, LEN, 10, 1, true),
        p: [0.05 + LEN * (i + 0.5), droop - 0.012 * (i + 0.5), 0],
        r: [0, 0, -Math.PI / 2 - 0.024 * (2 * i + 1)],
        c: i % 2 ? '#fbf7ee' : '#ee8a76',
      });
    }
    return fuse(parts);
  }, []);
  const sleeve = useRef<THREE.Group | null>(null);
  // Local +x turned to point down the wind.
  const downwind = Math.atan2(-WIND_Z, WIND_X);
  const tick = useMemo(
    () => (t: number) => {
      const g = sleeve.current;
      if (!g) return;
      g.rotation.y = downwind + 0.2 * Math.sin(t * 1.1 + seed) + 0.07 * Math.sin(t * 2.7 + seed * 2);
      g.rotation.z = 0.05 + 0.07 * Math.sin(t * 1.7 + seed * 3);
    },
    [downwind, seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <mesh geometry={pole}>
        <meshStandardMaterial vertexColors roughness={0.7} />
      </mesh>
      <group ref={sleeve} position={[0, 1.7, 0]}>
        <mesh geometry={sock}>
          <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/* ── picnics ──────────────────────────────────────────────────────── */

/** A checked cloth, cream with one colour: the squares where two stripes cross are the full colour. */
function gingham(key: string, color: [number, number, number]): THREE.Texture {
  return texture(`gingham-${key}`, 32, 32, (x, y) => {
    const sx = Math.floor(x / 4) % 2;
    const sy = Math.floor(y / 4) % 2;
    const k = sx + sy === 2 ? 1 : sx + sy === 1 ? 0.45 : 0;
    const weave = ((x + y) % 2) * 6;
    return [250 + (color[0] - 250) * k - weave, 243 + (color[1] - 243) * k - weave, 226 + (color[2] - 226) * k - weave, 255];
  });
}

/**
 * A picnic: a checked rug laid on the grass, one corner turned back,
 * and what is on it. By the seed it is the hamper, a plate of
 * sandwiches and a flask; or a straw hat somebody has taken off, a cake
 * with a slice out of it and a jug of lemonade. `side` is which way is
 * away from the board along x: the rug is laid a pace out from the
 * wall that way, and a little off square.
 */
export function PicnicRug({ seed = 0, side = 0 }: { seed?: number; side?: number }) {
  const teal = jit(seed, 1) < 0.5;
  const map = useMemo(() => (teal ? gingham('teal', [86, 172, 164]) : gingham('rose', [226, 138, 150])), [teal]);
  const rug = useFused(() => {
    // A sheet with a little lie to it: 0.68 across by 0.98 long, its far right corner folded back.
    const g = new THREE.PlaneGeometry(0.68, 0.98, 6, 8);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let y = 0.012 + 0.012 * Math.sin(x * 9 + seed) * Math.cos(z * 7);
      const fold = x * 0.7 - z * 0.7 - 0.44;
      if (fold > 0) {
        // Mirror what is beyond the fold line back on to the rug, lifted.
        pos.setX(i, x - 2 * fold * 0.7);
        pos.setZ(i, z + 2 * fold * 0.7);
        y = 0.04 + fold * 0.05;
      }
      pos.setY(i, y - 0.1);
    }
    g.computeVertexNormals();
    return g;
  }, [seed]);
  const things = useFused(() => {
    const parts: Part[] = [];
    const y = -0.085;
    if (teal) {
      // The hamper, its lid shut and its handle up; a plate of sandwiches cut in triangles; a flask on its side.
      parts.push({ g: box(0.3, 0.16, 0.2), p: [-0.12, y + 0.08, -0.22], r: [0, 0.3, 0], c: '#c9a468' });
      parts.push({ g: box(0.32, 0.025, 0.22), p: [-0.12, y + 0.17, -0.22], r: [0, 0.3, 0], c: '#b58c50' });
      // The bands of its weave, across the side that faces the player.
      for (let i = 0; i < 4; i++) parts.push({ g: box(0.31, 0.012, 0.012), p: [-0.12 + 0.1 * Math.sin(0.3), y + 0.045 + i * 0.035, -0.22 + 0.1 * Math.cos(0.3)], r: [0, 0.3, 0], c: '#a47a40' });
      parts.push({ g: new THREE.TorusGeometry(0.09, 0.012, 5, 10, Math.PI), p: [-0.12, y + 0.18, -0.22], r: [0, 0.3 + Math.PI / 2, 0], c: '#8a6238' });
      parts.push({ g: cyl(0.11, 0.1, 0.014, 14), p: [0.12, y + 0.012, 0.08], c: '#f8f6ee' });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.4;
        parts.push({ g: new THREE.CylinderGeometry(0.05, 0.05, 0.03, 3), p: [0.12 + Math.cos(a) * 0.045, y + 0.036, 0.08 + Math.sin(a) * 0.045], r: [0, a, 0], c: '#f3e3b8' });
        parts.push({ g: new THREE.CylinderGeometry(0.052, 0.052, 0.008, 3), p: [0.12 + Math.cos(a) * 0.045, y + 0.036, 0.08 + Math.sin(a) * 0.045], r: [0, a, 0], c: '#8fc070' });
      }
      parts.push({ g: cyl(0.035, 0.035, 0.2, 9), p: [-0.14, y + 0.04, 0.24], r: [Math.PI / 2, 0, 1.0], c: '#5f8fb8' });
      parts.push({ g: cyl(0.037, 0.037, 0.04, 9), p: [-0.065, y + 0.04, 0.288], r: [Math.PI / 2, 0, 1.0], c: '#e8e4d8' });
      // Two green apples that have rolled off the plate.
      parts.push({ g: ball(0.036, 8, 6), p: [0.2, y + 0.036, -0.14], c: '#b8cf6a' });
      parts.push({ g: ball(0.034, 8, 6), p: [0.14, y + 0.034, -0.2], c: '#cfdc7c' });
    } else {
      // A straw hat with a ribbon round it; a cake on a stand with a slice out; a jug and two beakers.
      parts.push({ g: cyl(0.16, 0.165, 0.014, 16), p: [-0.1, y + 0.02, -0.2], r: [0.05, 0, 0.04], c: '#ecd590' });
      parts.push({ g: new THREE.SphereGeometry(0.085, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), p: [-0.1, y + 0.024, -0.2], s: [1, 0.75, 1], c: '#f2dc96' });
      parts.push({ g: cyl(0.088, 0.09, 0.022, 14), p: [-0.1, y + 0.036, -0.2], c: '#5fb0a8' });
      parts.push({ g: cyl(0.1, 0.07, 0.03, 14), p: [0.12, y + 0.02, 0.06], c: '#f8f6ee' });
      parts.push({ g: new THREE.CylinderGeometry(0.085, 0.085, 0.06, 16, 1, false, 0.5, Math.PI * 2 - 1.0), p: [0.12, y + 0.065, 0.06], c: '#f6e3b0' });
      parts.push({ g: new THREE.CylinderGeometry(0.087, 0.087, 0.016, 16, 1, false, 0.5, Math.PI * 2 - 1.0), p: [0.12, y + 0.1, 0.06], c: '#fdf8f0' });
      parts.push({ g: ball(0.016, 6, 5), p: [0.12, y + 0.115, 0.03], c: '#d9707e' });
      parts.push({ g: cyl(0.045, 0.05, 0.13, 10), p: [-0.14, y + 0.065, 0.2], c: '#cfe6ee' });
      parts.push({ g: cyl(0.04, 0.045, 0.09, 10), p: [-0.14, y + 0.05, 0.2], c: '#f3e29a' });
      for (const [bx, bz] of [[-0.02, 0.28], [0.06, 0.24]]) parts.push({ g: cyl(0.026, 0.022, 0.055, 8), p: [bx, y + 0.028, bz], c: '#f3e29a' });
    }
    return fuse(parts);
  }, [teal]);
  return (
    <group position={[side * 0.24, 0, 0]} rotation={[0, side * 0.16 + (jit(seed, 2) - 0.5) * 0.3, 0]}>
      <mesh geometry={rug}>
        <meshStandardMaterial map={map} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={things}>
        <meshStandardMaterial vertexColors roughness={0.8} />
      </mesh>
    </group>
  );
}

/* ── dandelions ───────────────────────────────────────────────────── */

/**
 * A clump of dandelions, big enough to be counted from overhead: a
 * rosette of toothed leaves flat on the grass, and standing out of it
 * on pale stalks three or four clocks (balls of white down, a dark seed
 * head showing through the top) and two or three flowers still yellow.
 */
export function Dandelions({ seed = 0 }: { seed?: number }) {
  const geo = useFused(() => {
    const parts: Part[] = [];
    const y0 = -0.1;
    // The rosette: nine leaves lying out from the middle, each a flat blade toothed down its sides.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + jit(seed, i) * 0.4;
      const long = 0.24 + jit(seed, i + 10) * 0.12;
      parts.push({ g: new THREE.ConeGeometry(0.05, long, 3), p: [Math.cos(a) * long * 0.5, y0 + 0.02, Math.sin(a) * long * 0.5], r: [Math.PI / 2 - 0.12, 0, a - Math.PI / 2], order: 'YXZ', s: [1, 1, 0.25], c: i % 2 ? '#4f8f40' : '#5fa048' });
      parts.push({ g: new THREE.ConeGeometry(0.075, long * 0.45, 3), p: [Math.cos(a) * long * 0.62, y0 + 0.022, Math.sin(a) * long * 0.62], r: [Math.PI / 2 - 0.12, 0, a - Math.PI / 2], order: 'YXZ', s: [1, 1, 0.2], c: i % 2 ? '#5fa048' : '#4f8f40' });
    }
    const heads = 6;
    for (let i = 0; i < heads; i++) {
      const a = (i / heads) * Math.PI * 2 + jit(seed, i + 20) * 0.7;
      const d = 0.1 + jit(seed, i + 30) * 0.24;
      const tall = 0.3 + jit(seed, i + 40) * 0.3;
      // Stalks lean with the wind.
      const hx = Math.cos(a) * d + WIND_X * tall * 0.3;
      const hz = Math.sin(a) * d + WIND_Z * tall * 0.3;
      parts.push({ g: rod([[Math.cos(a) * d * 0.4, y0, Math.sin(a) * d * 0.4], [Math.cos(a) * d * 0.8, y0 + tall * 0.55, Math.sin(a) * d * 0.8], [hx, y0 + tall, hz]], 0.011, 4, 4), c: '#a8c878' });
      if (i % 5 < 3) {
        // A clock.
        const r = 0.11 + jit(seed, i + 50) * 0.04;
        parts.push({ g: new THREE.IcosahedronGeometry(r, 1), p: [hx, y0 + tall + r * 0.6, hz], c: i % 2 ? '#fbfbf4' : '#eef0e6', flat: true });
        parts.push({ g: ball(r * 0.34, 6, 5), p: [hx, y0 + tall + r * 1.5, hz], c: '#b9b494' });
      } else {
        // A flower: a flat ruff of petals, a deeper middle.
        parts.push({ g: cyl(0.11, 0.06, 0.035, 11), p: [hx, y0 + tall + 0.012, hz], c: '#ecc94e' });
        parts.push({ g: cyl(0.055, 0.055, 0.042, 9), p: [hx, y0 + tall + 0.018, hz], c: '#d9a83a' });
      }
    }
    return fuse(parts);
  }, [seed]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.9} />
    </mesh>
  );
}

/* ── the retreat's shelter ────────────────────────────────────────── */

/**
 * The retreat's shelter: a young tree, on each post, which is its
 * trunk. Its crown is five low masses of leaf with blossom on them, no
 * wider than a pace and not a dome, so that from above it is a tree
 * and not an umbrella. The crown leans in toward the board and forward
 * toward the pads on one bough: a phone as narrow as this board cuts
 * off what stands over the post itself, and the wall's corner post
 * hides what stands beside it.
 */
export function SaplingShelter({ theme }: { theme: ArenaTheme }) {
  const ref = useRef<THREE.Group>(null);
  const [side, setSide] = React.useState(0);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setSide(parent && parent.position.x < 0 ? -1 : 1);
  }, []);
  const leaf = theme.retreat.canopy;
  const leanOut = side;
  const geo = useFused(() => {
    const parts: Part[] = [];
    const y0 = 1.3;
    const spots: [number, number, number, number][] = [[0, 0.16, 0, 0.25], [-0.24, 0.07, 0.08, 0.2], [0.22, 0.08, 0.1, 0.19], [0.06, 0.06, -0.24, 0.19], [-0.08, 0.05, 0.27, 0.17]];
    spots.forEach(([x, y, z, r], i) => {
      parts.push({ g: lump(i * 5 + 40, 0.22, 1), p: [x, y0 + y, z], r: [0, i * 1.9, 0], s: [r, r * 0.6, r], c: i === 0 ? leaf : LEAF[(i * 3) % LEAF.length], flat: true });
      // Blossom: three or four pale heads on each mass.
      for (let b = 0; b < 4; b++) {
        const a = b * 1.7 + i;
        parts.push({ g: ball(0.03, 6, 5), p: [x + Math.cos(a) * r * 0.5, y0 + y + r * 0.5, z + Math.sin(a) * r * 0.5], c: b % 2 ? '#fbeef2' : '#f3c2d4' });
      }
    });
    // Two boughs from the top of the post into the crown.
    parts.push({ g: rod([[0, 1.3, 0], [-0.12, 1.36, 0.04], [-0.22, 1.38, 0.08]], 0.028, 4, 5), c: theme.retreat.post });
    parts.push({ g: rod([[0, 1.3, 0], [0.12, 1.36, 0.05], [0.2, 1.39, 0.1]], 0.028, 4, 5), c: theme.retreat.post });
    // And the one that carries the crown in from the post, which stands a hand's width further out.
    parts.push({ g: rod([[Math.sign(leanOut) * 0.3, 1.16, -0.37], [Math.sign(leanOut) * 0.17, 1.3, -0.2], [0, 1.36, 0]], 0.034, 5, 5), c: theme.retreat.post });
    return fuse(parts);
  }, [leaf, theme.retreat.post, leanOut]);
  return (
    <group ref={ref}>
      {side !== 0 && (
        <group position={[-side * 0.3, 0, 0.37]}>
          <mesh geometry={geo}>
            <meshStandardMaterial vertexColors roughness={0.9} />
          </mesh>
        </group>
      )}
    </group>
  );
}
