import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TUNING } from '../game/tuning';
import { Instanced, Placement } from './Instanced';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import type { ArenaTheme } from './themeData';
import { FALLS, jit } from './rainforestPlace';

/*
  Rainforest Falls' own pieces, Season 3 of the pass, Rumble & Rain
  (built 11 Dec 2026): the log wall, the stumps on the far corners, the
  waterfall, the plants that stand round the tray and the stilt hut on
  the retreat's two posts. The pond, the rain, the frogs, the toucan,
  the butterflies and the mist are the life's (rainforestLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a fern is a star of fronds, a big leaf is its whole blade
  with the rib down it, a log is its length with moss along the top, the
  waterfall is the stream on top of the rock, the white of it coming
  over, and the pool it lands in.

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
  /** Faceted, for rock: every face gets its own normal. */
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
export const ball = (r: number, w = 9, h = 6) => new THREE.SphereGeometry(r, w, h);

/** A bent rod through the given points: a stem, a vine, a root. */
export function rod(points: V3[], r: number, seg = 10, sides = 5): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, seg, r, sides, false);
}

/**
 * A boulder: a twenty-sided lump with every corner pulled in or pushed
 * out by its own fixed amount, so no two are alike and none is a ball.
 * Corners shared by several faces move together, so it does not tear.
 */
export function boulder(seed: number, rough = 0.22): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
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
 * A cushion of moss: three or four soft lumps run together, so that from
 * above it has an edge of its own and is not a disc.
 */
export function mossCushion(parts: Part[], x: number, y: number, z: number, size: number, seed: number): void {
  const n = 3 + Math.floor(jit(seed, 1) * 2.2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + jit(seed, 2) * 6;
    const out = i === 0 ? 0 : size * (0.42 + jit(seed + i, 3) * 0.3);
    const big = size * (i === 0 ? 0.78 : 0.42 + jit(seed + i, 4) * 0.25);
    parts.push({
      g: ball(1, 9, 5),
      p: [x + Math.cos(a) * out, y - (i === 0 ? 0 : big * 0.12), z + Math.sin(a) * out],
      s: [big, big * (0.34 + jit(seed + i, 5) * 0.14), big * (0.8 + jit(seed + i, 6) * 0.3)],
      r: [0, a, 0],
      c: MOSS[Math.floor(jit(seed + i, 7) * MOSS.length)],
    });
  }
}

/** What a leaf blade looks like: see `blade`. */
export interface BladeShape {
  /** From the stalk to the tip, and across at its widest. */
  len: number;
  width: number;
  /** The outline: for 0..1 along the leaf, how much of the half width it has there. */
  outline: (t: number) => number;
  /** How steeply it leaves the stalk, and how far the tip hangs below that line. */
  rise?: number;
  droop?: number;
  /** How far the edges lift above the rib: a leaf is a shallow gutter. */
  fold?: number;
  /** A wave along the edge. */
  ripple?: number;
  n?: number;
  rib: string;
  edge: string;
  /** Toward the tip the edge turns this colour, if given. */
  tip?: string;
}

/**
 * A leaf blade growing along +x from the origin, its face up: a rib down
 * the middle, the two halves lifting away from it, the whole thing
 * arching over and hanging at the tip. Painted on its vertices: pale
 * along the rib, the leaf's own green at the edge.
 */
export function blade(s: BladeShape): THREE.BufferGeometry {
  const n = s.n ?? 6;
  const rise = s.rise ?? 0.45;
  const droop = s.droop ?? 0.5;
  const fold = s.fold ?? 0.22;
  const rib = new THREE.Color(s.rib);
  const edge = new THREE.Color(s.edge);
  const tip = new THREE.Color(s.tip ?? s.edge);
  const tint = new THREE.Color();
  const pts: number[] = [];
  const cols: number[] = [];
  const uvs: number[] = [];
  const at = (t: number, side: number): V3 => {
    const w = (s.width / 2) * s.outline(t) * Math.abs(side);
    const wave = s.ripple ? Math.sin(t * 17 + side * 2) * s.ripple * w : 0;
    return [
      s.len * t * (Math.cos(rise) - droop * 0.18 * t * t),
      s.len * (Math.sin(rise) * t - droop * t * t) + fold * w + wave,
      side * w,
    ];
  };
  // Across the leaf: the rib, the edge of the rib, and the edge of the blade.
  const push = (t: number, side: number, vein: number) => {
    pts.push(...at(t, side));
    if (side === 0) tint.copy(rib);
    else tint.copy(edge).lerp(tip, t * t * Math.abs(side)).multiplyScalar(vein);
    cols.push(tint.r, tint.g, tint.b);
    uvs.push(t, 0.5 + side * 0.5);
  };
  const quad = (a: number, b: number, s0: number, s1: number, vein: number) => {
    // Wound so the face that looks up is the front, on both halves.
    if (s1 > 0) {
      push(a, s0, vein); push(a, s1, vein); push(b, s1, vein);
      push(a, s0, vein); push(b, s1, vein); push(b, s0, vein);
    } else {
      push(a, s0, vein); push(b, s1, vein); push(a, s1, vein);
      push(a, s0, vein); push(b, s0, vein); push(b, s1, vein);
    }
  };
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    // The side veins: every other strip across is a shade lighter.
    const vein = i % 2 ? 1.08 : 0.94;
    for (const side of [-1, 1]) {
      quad(a, b, 0, side * 0.12, 1.12);
      quad(a, b, side * 0.12, side, vein);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cols), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  g.computeVertexNormals();
  return g;
}

/** A broad leaf that comes to a point: an elephant's ear. */
export const EAR = (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.58)), 0.8);
/** A long strap with a blunt end: a banana leaf, a palm leaflet. */
export const STRAP = (t: number) => Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.97 + 0.03)), 0.34);
/** A narrow blade drawn out to a point. */
export const LANCE = (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.9);

/**
 * A fern frond growing along +x: a rib arching up and over, and a row
 * of leaflets down each side of it, longest a third of the way out.
 */
export function frond(len: number, rise: number, droop: number, a: string, b: string, pairs = 9): THREE.BufferGeometry {
  const pts: number[] = [];
  const cols: number[] = [];
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  const tint = new THREE.Color();
  const spine = (t: number): V3 => [len * t * (Math.cos(rise) - 0.12 * t * t), len * (Math.sin(rise) * t - droop * t * t), 0];
  const tri = (p: V3, q: V3, r: V3, k: number) => {
    pts.push(...p, ...q, ...r);
    tint.copy(ca).lerp(cb, k);
    for (let i = 0; i < 3; i++) cols.push(tint.r, tint.g, tint.b);
  };
  for (let i = 0; i < pairs; i++) {
    const t = 0.12 + (0.88 * i) / pairs;
    const t2 = t + 0.6 / pairs;
    const root = spine(t);
    const next = spine(Math.min(1, t2));
    // Longest a third of the way along, none at the tip.
    const reach = len * 0.34 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8);
    for (const side of [-1, 1]) {
      const out: V3 = [root[0] + reach * 0.45, root[1] - reach * 0.12, side * reach];
      if (side === 1) tri(root, out, next, (i % 2) * 0.6);
      else tri(root, next, out, (i % 2) * 0.6);
    }
  }
  // The rib itself, a thin sliver so the frond has a line down it.
  for (let i = 0; i < 6; i++) {
    const p = spine(i / 6);
    const q = spine((i + 1) / 6);
    const w = len * 0.022 * (1 - i / 7);
    tri([p[0], p[1] + 0.004, -w], [q[0], q[1] + 0.004, w], [q[0], q[1] + 0.004, -w], 1);
    tri([p[0], p[1] + 0.004, -w], [p[0], p[1] + 0.004, w], [q[0], q[1] + 0.004, w], 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cols), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pts.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

export const BARK = ['#8a6c4a', '#7a5e40', '#9a7b54', '#84684e'];
const END_GRAIN = '#d2b182';
export const MOSS = ['#5f8a3c', '#739a44', '#4f7a36', '#86a94f'];
export const LEAF = ['#3f8f46', '#2f7a40', '#55a04c', '#2a6a3c'];
export const RIB = '#a9d27e';
export const STONE = ['#6f756a', '#5c6258', '#7c8276', '#8a8f80'];
/** The rock of the waterfall: the same stone, wet through, so the white water has dark to fall against. */
const WET_STONE = ['#585e58', '#4a504c', '#646a62', '#70766c'];

/* ── textures ─────────────────────────────────────────────────────── */

/** A small picture painted from a function, built once for the app's life (textureCache.ts). */
export function texture(key: string, w: number, h: number, paint: (x: number, y: number) => [number, number, number, number]): THREE.Texture {
  return cachedTexture(`rainforest:${key}`, () => {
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

/** Smooth noise that wraps at `px` by `py` cells. */
function wrapNoise(x: number, y: number, px: number, py: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const h = (ix: number, iy: number) => jit(((ix % px) + px) % px + seed * 7.7, ((iy % py) + py) % py + seed);
  const top = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
  const bot = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
  return top + (bot - top) * sy;
}

/**
 * Bark, for the logs along the wall top: grey-white, to be tinted by
 * each log's own colour. Furrows run the length of the log (the
 * texture's v), deep and close, with a plate broken across them here
 * and there.
 */
function barkTexture(): THREE.Texture {
  return texture('bark', 128, 32, (x, y) => {
    // x runs round the log and y along it, so a furrow is a streak in y.
    const fine = wrapNoise(x / 2, y / 16, 64, 2, 1);
    const broad = wrapNoise(x / 8, y / 8, 16, 4, 2);
    const v = (158 + broad * 62 + fine * 34) * (fine < 0.26 ? 0.66 : 1);
    return [v, v, v, 255];
  });
}

/**
 * The face of a wall of stacked logs, four courses high, as this camera
 * sees the far wall: each course round (light along its shoulder, dark
 * in the hollow under it), the logs in a course butted end to end at
 * places of their own, furrowed along their length, and green at the
 * foot where the wet is. One picture is 3.2 world units of wall.
 */
function logFaceTexture(): THREE.Texture {
  const W = 256;
  const H = 128;
  const bark = BARK.map((hex) => new THREE.Color(hex).convertLinearToSRGB());
  const moss = new THREE.Color(MOSS[2]).convertLinearToSRGB();
  return texture('logface', W, H, (x, y) => {
    const course = Math.min(3, Math.floor((y / H) * 4));
    const v = (y / H) * 4 - course;
    // Each course cuts its logs at its own places.
    const len = 70 + jit(course, 5) * 60;
    const along = (x + jit(course, 9) * W) % W;
    const k = Math.floor(along / len);
    const u = along - k * len;
    const tone = bark[Math.floor(jit(course * 7 + k, 2) * bark.length)];
    // Round: brightest on the shoulder that faces up, black in the hollow
    // where one log sits on the next.
    const lit = 0.3 + 0.86 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.62))), 0.55) * (0.62 + 0.38 * v);
    const hollow = v < 0.09 || v > 0.965 ? 0.45 : 1;
    // Furrows along the log: long thin streaks, a few of them deep.
    const streak = wrapNoise(x / 32, y / 1.6 + course * 13, 8, 80, 4);
    const furrow = (streak < 0.3 ? 0.2 : 0) + wrapNoise(x / 16, y / 2.5, 16, 51, 5) * 0.1;
    const butt = Math.min(u, len - u) < 1.3 ? 0.5 : Math.min(u, len - u) < 3 ? 1.12 : 1;
    const shade = Math.max(0, lit - furrow) * hollow * butt;
    let r = tone.r * 255 * shade;
    let g = tone.g * 255 * shade;
    let b = tone.b * 255 * shade;
    // Moss: along the foot of the wall, and in patches on the shoulders above.
    const patch = wrapNoise(x / 16, y / 8, 16, 16, 6) * 0.7 + wrapNoise(x / 4, y / 4, 64, 32, 7) * 0.3;
    const foot = course === 0 ? (1 - v) * 1.7 - 0.5 + patch * 0.7 : 0;
    const shoulder = v > 0.5 && v < 0.96 ? (patch - 0.6) * 4 : 0;
    const m = Math.max(0, Math.min(0.9, Math.max(foot, shoulder)));
    const mossLit = 0.55 + shade * 0.55 + (wrapNoise(x / 2, y / 2, 128, 64, 8) - 0.5) * 0.25;
    r += (moss.r * 255 * mossLit - r) * m;
    g += (moss.g * 255 * mossLit - g) * m;
    b += (moss.b * 255 * mossLit - b) * m;
    return [Math.max(0, Math.min(255, r)), Math.max(0, Math.min(255, g)), Math.max(0, Math.min(255, b)), 255];
  });
}

/** The cut end of a log: pale wood, rings, a darker heart, a split. */
function ringsTexture(): THREE.Texture {
  return texture('rings', 48, 48, (x, y) => {
    const dx = x - 22.5;
    const dy = y - 24.5;
    const r = Math.hypot(dx, dy) / 24;
    const ring = 0.5 + 0.5 * Math.sin(r * 30 + wrapNoise(x / 9, y / 9, 6, 6, 8) * 4);
    const heart = Math.max(0, 1 - r * 3.2);
    const split = Math.abs(dy - dx * 0.25) < 0.9 && dx > 0 && r < 0.86 ? 0.6 : 1;
    const v = (0.84 + 0.16 * ring - heart * 0.22) * split;
    // The bark round the outside.
    if (r > 0.9) return [104, 82, 58, 255];
    return [222 * v, 190 * v, 140 * v, 255];
  });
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

/** How far a log's top stands above the top of the wall it is the top course of. */
const LOG_PROUD = 0.2;
/**
 * The sawn log set on each near corner post: nearly as wide as the post's
 * 0.75 square cap (so no bare lime shows round it) and never wider.
 */
export const NEAR_LOG_R = 0.37;

/**
 * Rainforest Falls' wall: big fallen logs laid end to end round the
 * board as the top course of a wall of them. No two the same length or
 * girth and none quite in line; where one stops and the next starts the
 * pale cut ends show. Moss lies along their tops, thickest toward the
 * waterfall's corner; sawn-off branch stubs stand up from them, bracket
 * fungus grows from their outer flanks in twos and threes, and a fern
 * has taken root in a joint here and there. The faces of the wall are
 * the courses underneath, painted (logFaceTexture), a centimetre proud.
 * Logs, cut ends, collars, moss, stubs, fungus and ferns are one
 * instanced draw each, and the eight faces one mesh.
 */
export function LogWall() {
  const { logs, ends, collars, moss, stubs, tops, fungus, sprigs } = useMemo(() => {
    const logs: Placement[] = [];
    const ends: Placement[] = [];
    const collars: Placement[] = [];
    const moss: Placement[] = [];
    const stubs: Placement[] = [];
    const tops: Placement[] = [];
    const fungus: Placement[] = [];
    const sprigs: Placement[] = [];
    for (const run of RUNS) {
      const at = (s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];
      let s = 0.02;
      let k = 0;
      // The far wall is two logs long and the least wet of the four: it is
      // given a little more moss, a stub on each log and a fern in its joint,
      // or it looks unfinished next to the long walls it joins (the audit saw
      // it dip to 7 against 126).
      const far = run.id === 2;
      while (s < run.len - 0.05) {
        const seed = run.id * 100 + k * 7.13;
        let len = 1.35 + jit(seed, 1) * 1.5;
        // Never a stub of a log to finish a wall: the last one takes what is left.
        if (run.len - 0.02 - s - len < 0.95) len = run.len - 0.02 - s;
        const r = 0.225 + jit(seed, 2) * 0.03;
        const off = (jit(seed, 3) - 0.5) * 0.03;
        const skew = (jit(seed, 4) - 0.5) * 0.035;
        const mid = s + len / 2;
        const y = wallHeight + LOG_PROUD - r;
        const tint = BARK[Math.floor(jit(seed, 5) * BARK.length)];
        logs.push({ position: at(mid, off, y), rotation: [0, run.yaw + skew, Math.PI / 2], scale: [r, len - 0.1, r], color: tint });
        // Its two cut ends, turned to face along the wall, and the pale
        // collar at each where the bark has come away from the saw cut:
        // from above an end is a line, and the collar is what shows.
        for (const end of [-1, 1]) {
          ends.push({
            position: at(mid + end * (len / 2 - 0.048), off, y),
            rotation: [0, run.yaw + skew + (end > 0 ? Math.PI / 2 : -Math.PI / 2), jit(seed, 6 + end) * 6],
            order: 'YXZ',
            scale: r * 0.99,
          });
          // Two ends in three: the rest have weathered as dark as the bark.
          if (jit(seed, 35 + end) < 0.66) {
            collars.push({
              position: at(mid + end * (len / 2 - 0.075), off, y),
              rotation: [0, run.yaw + skew, Math.PI / 2],
              scale: [r * 1.012, 0.04 + jit(seed, 31 + end) * 0.05, r * 1.012],
              color: jit(seed, 33 + end) > 0.5 ? '#d2b182' : '#b89668',
            });
          }
        }
        // Moss along the top: cushions of three or four lumps run together,
        // more of them nearer the waterfall.
        const cushions = Math.round(len * 2.3);
        for (let i = 0; i < cushions; i++) {
          const along = s + 0.2 + ((i + jit(seed + i, 7)) / cushions) * (len - 0.4);
          const across = off + (jit(seed + i, 8) - 0.5) * 0.18;
          const p = at(along, across, y + r * 0.9);
          const wet = Math.max(0, 1 - Math.hypot(p[0] + OUT_X, p[2] + OUT_Z) / 8);
          if (jit(seed + i, 9) > 0.4 + wet * 0.55 + (far ? 0.3 : 0)) continue;
          const tone = Math.floor(jit(seed + i, 14) * MOSS.length);
          const lumps = 3 + Math.floor(jit(seed + i, 10) * 2.5);
          for (let m = 0; m < lumps; m++) {
            const big = 0.05 + jit(seed + i * 5 + m, 11) * 0.05;
            const q = at(along + (m - lumps / 2) * 0.07 + (jit(seed + i + m, 12) - 0.5) * 0.04, across + (jit(seed + i * 3 + m, 13) - 0.5) * 0.12, y + r * 0.9);
            moss.push({
              position: q,
              rotation: [0, jit(seed + i + m, 15) * 3, 0],
              scale: [big * 1.25, 0.03 + big * 0.5, big],
              color: MOSS[(tone + (m % 2)) % MOSS.length],
            });
          }
        }
        // A sawn branch stub or two, standing up out of the log.
        const nStubs = far ? 1 + (jit(seed, 16) > 0.5 ? 1 : 0) : jit(seed, 15) > 0.45 ? (jit(seed, 16) > 0.6 ? 2 : 1) : 0;
        for (let i = 0; i < nStubs; i++) {
          const along = s + len * (0.22 + 0.5 * jit(seed + i * 3, 17));
          const o = off + (jit(seed + i, 18) - 0.5) * 0.16;
          const lean: V3 = [(jit(seed + i, 19) - 0.5) * 0.5, 0, (jit(seed + i, 20) - 0.5) * 0.5];
          const high = 0.07 + jit(seed + i, 21) * 0.06;
          const base = at(along, o, y + r * 0.9);
          stubs.push({ position: [base[0], base[1] + high / 2, base[2]], rotation: lean, scale: [0.055, high, 0.055], color: tint });
          tops.push({ position: [base[0] - lean[2] * high * 0.5, base[1] + high + 0.003, base[2] + lean[0] * high * 0.5], rotation: [-Math.PI / 2 + lean[0], 0, lean[2]], scale: 0.052 });
        }
        // Bracket fungus on the outer flank, in a little flight of steps.
        if (jit(seed, 22) > 0.5) {
          const along = s + len * (0.2 + 0.6 * jit(seed, 23));
          const n = 2 + Math.floor(jit(seed, 24) * 2.4);
          for (let i = 0; i < n; i++) {
            const big = 0.07 + jit(seed + i, 25) * 0.035;
            fungus.push({
              position: at(along + i * 0.11 - 0.1, off + r * 0.9 + big * 0.3, y + r * 0.2 - i * 0.045),
              rotation: [0, run.yaw + (jit(seed + i, 26) - 0.5) * 0.5, 0],
              scale: [big * 1.3, 0.02, big],
              color: i % 2 ? '#ead9b2' : '#d9bd8e',
            });
          }
        }
        // A fern in the joint at the far end of this log, now and then.
        if (jit(seed, 27) > (far ? 0.05 : 0.62) && s + len < run.len - 0.4) {
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + jit(seed, 28) * 3;
            sprigs.push({
              position: at(s + len + Math.cos(a) * 0.05, off + Math.sin(a) * 0.07 + 0.06, y + r * 0.7),
              rotation: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9],
              scale: [0.035, 0.2 + jit(seed + i, 29) * 0.1, 0.012],
              color: LEAF[Math.floor(jit(seed + i, 30) * LEAF.length)],
            });
          }
        }
        s += len;
        k++;
      }
    }
    // The two near corners are plain capped posts (ThemedArena draws them
    // for every board): a square cap 0.75 across, in the wall's lime. Each
    // gets the sawn end of an upright log set on it, low and no wider than
    // the post: rings, not a roof. A round log cannot fill a square, so the
    // four corners it leaves bare are grown over with moss, and no lime
    // square shows round it.
    for (const sx of [-1, 1]) {
      const r = NEAR_LOG_R;
      const high = 0.13;
      const y = wallHeight + 0.25;
      logs.push({ position: [sx * OUT_X, y + high / 2, OUT_Z], scale: [r, high, r], color: BARK[sx > 0 ? 1 : 3] });
      collars.push({ position: [sx * OUT_X, y + high - 0.02, OUT_Z], scale: [r * 1.012, 0.04, r * 1.012], color: '#c2a070' });
      ends.push({ position: [sx * OUT_X, y + high + 0.002, OUT_Z], rotation: [-Math.PI / 2, 0, sx * 1.3], scale: r * 0.99 });
      for (let m = 0; m < 3; m++) {
        moss.push({
          position: [sx * (OUT_X + 0.2 - m * 0.05), y + high + 0.01, OUT_Z - 0.16 + m * 0.11 * sx],
          rotation: [0, m, 0],
          scale: [0.08 - m * 0.012, 0.035, 0.065],
          color: MOSS[(m + (sx > 0 ? 1 : 0)) % MOSS.length],
        });
      }
      // The four corners of the cap: a cushion of two lumps in each, run over the edge.
      let k = 0;
      for (const cx of [-1, 1]) {
        for (const cz of [-1, 1]) {
          const seed = 500 + (sx + 1) * 20 + k * 7;
          const bigR = 0.095 + jit(seed, 1) * 0.03;
          const ax = sx * OUT_X + cx * (0.305 + jit(seed, 2) * 0.03);
          const az = OUT_Z + cz * (0.305 + jit(seed, 3) * 0.03);
          const top = y + 0.012;
          moss.push({
            position: [ax, top + 0.01, az],
            rotation: [0, jit(seed, 4) * 3, 0],
            scale: [bigR * 1.25, 0.05 + jit(seed, 5) * 0.02, bigR],
            color: MOSS[Math.floor(jit(seed, 6) * 3)],
          });
          moss.push({
            position: [ax - cx * 0.05, top + 0.035, az - cz * 0.04],
            rotation: [0, jit(seed, 7) * 3, 0],
            scale: [bigR * 0.7, 0.035, bigR * 0.6],
            color: MOSS[1 + Math.floor(jit(seed, 8) * 3)],
          });
          k++;
        }
      }
    }
    return { logs, ends, collars, moss, stubs, tops, fungus, sprigs };
  }, []);

  /*
    The faces: the inside ones, which the dice roll against and this
    camera looks straight at, and the outside ones. A sheet a few
    millimetres proud of the wall; it is paint, not a ledge.
  */
  const faces = useFused(() => {
    const parts: THREE.BufferGeometry[] = [];
    const sheet = (len: number, x: number, z: number, yaw: number, shift: number) => {
      const g = new THREE.PlaneGeometry(len, wallHeight);
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 3.2) + shift);
      g.rotateY(yaw);
      g.translate(x, wallHeight / 2, z);
      parts.push(g);
    };
    const proud = 0.006;
    // Inside: the long walls between the short ones, and the short ones.
    sheet(innerDepth, -halfW + proud, 0, Math.PI / 2, 0.13);
    sheet(innerDepth, halfW - proud, 0, -Math.PI / 2, 0.57);
    sheet(innerWidth, 0, -halfD + proud, 0, 0.31);
    sheet(innerWidth, 0, halfD - proud, Math.PI, 0.82);
    // Outside.
    sheet(OUT_Z * 2, -OUT_X - proud, 0, -Math.PI / 2, 0.44);
    sheet(OUT_Z * 2, OUT_X + proud, 0, Math.PI / 2, 0.08);
    sheet(OUT_X * 2, 0, -OUT_Z - proud, Math.PI, 0.7);
    sheet(OUT_X * 2, 0, OUT_Z + proud, 0, 0.21);
    const merged = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
    return merged;
  }, []);
  const bark = barkTexture();
  const face = logFaceTexture();
  const rings = ringsTexture();
  return (
    <group>
      <mesh geometry={faces}>
        <meshStandardMaterial map={face} roughness={0.95} />
      </mesh>
      <Instanced items={logs}>
        <cylinderGeometry args={[1, 1, 1, 14, 1, true]} />
        <meshStandardMaterial color="#ffffff" map={bark} roughness={0.95} />
      </Instanced>
      <Instanced items={ends}>
        <circleGeometry args={[1, 14]} />
        <meshStandardMaterial map={rings} roughness={0.9} />
      </Instanced>
      <Instanced items={collars}>
        <cylinderGeometry args={[1, 1, 1, 14, 1, true]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </Instanced>
      <Instanced items={moss}>
        <sphereGeometry args={[1, 10, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </Instanced>
      <Instanced items={stubs}>
        <cylinderGeometry args={[0.85, 1, 1, 7]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} />
      </Instanced>
      <Instanced items={tops}>
        <circleGeometry args={[1, 8]} />
        <meshStandardMaterial color={END_GRAIN} roughness={0.9} />
      </Instanced>
      <Instanced items={fungus}>
        <sphereGeometry args={[1, 8, 4, 0, Math.PI]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} side={THREE.DoubleSide} />
      </Instanced>
      <Instanced items={sprigs}>
        <coneGeometry args={[1, 1, 4]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </Instanced>
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/**
 * A far corner: the stump of a big tree that once stood where the two
 * walls meet, its roots still gripping the outside of the corner all the
 * way down, sawn most of the way through and then broken, so one side
 * of the cut is a clean face of rings and the other a stand of
 * splinters. Giant leaves have grown up behind it and hang over it as a
 * roof. The left one is the taller, under three leaves; the right is
 * broader and lower, under two, with a troop of mushrooms on its top.
 * ThemedArena draws one corner piece inside a group at each far corner
 * and does not say which it is, so this reads its parent's position once
 * it is mounted.
 */
export function StumpCorner({ theme }: { theme: ArenaTheme }) {
  const ref = useRef<THREE.Group>(null);
  const [left, setLeft] = React.useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return <group ref={ref}>{left !== null && <Stump theme={theme} left={left} />}</group>;
}

function Stump({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const wood = theme.tower.body;
  const leaf = theme.tower.roof;
  // Which way is out of the tray from this corner, along x.
  const out = left ? -1 : 1;
  const radius = left ? 0.33 : 0.38;
  const high = left ? 0.6 : 0.42;
  const top = wallHeight + high;
  const geo = useFused(() => {
    const parts: Part[] = [];
    const dark = '#5a4630';
    // The bole, wider at the foot, and a collar of bark standing proud of the cut.
    parts.push({ g: cyl(radius, radius * 1.22, high + 0.3, 11), p: [0, top - (high + 0.3) / 2, 0], c: wood });
    parts.push({ g: cyl(radius * 1.03, radius * 1.03, 0.05, 11), p: [0, top - 0.01, 0], c: dark });
    // Roots down the outside of the corner: over the top of the wall and on to the ground.
    // Only ever away from the tray: the two walls and the jail's slab take the
    // other three quarters of the ground round this corner. [which way, how far, how thick].
    const roots: [number, number, number][] = left
      ? [[2.2, 0.5, 0.075], [2.75, 0.95, 0.1], [3.3, 0.8, 0.09], [3.85, 1.05, 0.105], [4.3, 0.7, 0.08]]
      : [[0.94, 0.55, 0.075], [0.39, 0.9, 0.1], [-0.16, 0.78, 0.09], [-0.71, 1.05, 0.105], [-1.16, 0.72, 0.085]];
    for (const [a, reach, r] of roots) {
      const dx = Math.cos(a);
      const dz = -Math.sin(a);
      parts.push({
        g: rod(
          [
            [dx * radius * 0.7, wallHeight + 0.16, dz * radius * 0.7],
            [dx * (radius + 0.14), wallHeight + 0.06, dz * (radius + 0.14)],
            [dx * (radius + 0.3), wallHeight - 0.4, dz * (radius + 0.3)],
            [dx * (radius + 0.42 * reach), 0.35, dz * (radius + 0.42 * reach)],
            [dx * (radius + reach * 0.75), 0.02, dz * (radius + reach * 0.75)],
          ],
          r,
          9,
          6,
        ),
        c: a % 2 > 1 ? wood : dark,
      });
    }
    // The cut face: rings, a darker heart, and the split that ran when it went over.
    const tilt = 0.16;
    parts.push({ g: cyl(radius * 0.94, radius * 0.94, 0.03, 16), p: [0, top + 0.02, 0], r: [tilt, 0, 0], c: END_GRAIN });
    for (const [k, c] of [[0.78, '#b89264'], [0.56, '#c9a676'], [0.34, '#ae885c'], [0.14, '#8f6c46']] as const) {
      // A torus is made standing up; laid down, then tipped with the face.
      parts.push({ g: new THREE.TorusGeometry(radius * k, 0.008, 4, 20), p: [0, top + 0.038, 0], r: [tilt + Math.PI / 2, 0, 0], c });
    }
    parts.push({ g: box(radius * 0.8, 0.012, 0.014), p: [out * radius * 0.42, top + 0.04 - 0.05 * Math.sin(tilt), 0.05], r: [tilt, 0, 0], c: '#7a5a3a' });
    // The hinge: splinters standing along the back of the cut, where it broke.
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.2 + 0.12 * i) + (left ? 0 : 0.25);
      const h = 0.1 + jit(i + (left ? 0 : 9), 1) * 0.2;
      parts.push({
        g: new THREE.ConeGeometry(0.045, h, 4),
        p: [Math.cos(a) * radius * 0.8, top + h / 2, -Math.sin(a) * radius * 0.8],
        r: [(jit(i, 2) - 0.5) * 0.3, i, (jit(i, 3) - 0.5) * 0.3],
        c: i % 2 ? '#c4a070' : '#a8845a',
      });
    }
    // Moss on the weather side, and bracket fungus stepping down the bole.
    for (let i = 0; i < 4; i++) {
      const a = (left ? 2.6 : 0.5) + (i - 1.5) * 0.5;
      mossCushion(parts, Math.cos(a) * radius * 0.96, top - 0.02 - jit(i + 20, 2) * 0.2, -Math.sin(a) * radius * 0.96, 0.13 + jit(i + 20, 1) * 0.06, 60 + i + (left ? 0 : 9));
    }
    for (let i = 0; i < 3; i++) {
      const a = -1.35 - out * 0.35 + i * 0.16 * out;
      parts.push({
        g: new THREE.SphereGeometry(1, 8, 4, 0, Math.PI),
        p: [Math.cos(a) * radius * 1.08, top - 0.14 - i * 0.11, -Math.sin(a) * radius * 1.08],
        r: [0, a + Math.PI / 2, 0],
        s: [0.1 - i * 0.012, 0.022, 0.085 - i * 0.01],
        c: i % 2 ? '#d9bd8e' : '#ead9b2',
      });
    }
    if (!left) {
      // A troop of mushrooms on the right-hand stump: pale stalks, tan caps.
      for (const [x, z, h] of [[0.08, 0.1, 0.12], [-0.04, 0.16, 0.09], [0.17, 0.04, 0.075], [-0.14, 0.06, 0.06]] as const) {
        parts.push({ g: cyl(0.014, 0.018, h, 5), p: [x, top + 0.03 + h / 2, z], c: '#efe6cf' });
        parts.push({ g: ball(1, 8, 5), p: [x, top + 0.03 + h, z], s: [0.05 + h * 0.2, 0.026, 0.05 + h * 0.2], c: h > 0.1 ? '#cfa56e' : '#dcb988' });
      }
    }
    // The roof: giant leaves on stalks from the outer side of the stump,
    // held out over it and over the strip. Each: where its stalk is rooted
    // (x, z), where the blade starts (x, height above the wall, z), which
    // way the blade goes, how long and how wide. None goes over the board,
    // and on the left none goes back over the basin, where it would hide
    // the foot of the waterfall.
    const leaves: [number, number, number, number, number, number, number, number][] = left
      ? [
          [-0.3, -0.18, -0.36, 1.1, -0.05, -1.33, 0.9, 0.56],
          [-0.34, -0.06, -0.4, 0.96, -0.14, -2.5, 0.8, 0.5],
          [-0.26, -0.26, -0.42, 0.84, -0.24, 2.84, 0.6, 0.42],
        ]
      : [
          [0.32, -0.14, 0.36, 1.05, -0.02, -1.77, 0.92, 0.58],
          [0.3, -0.28, 0.42, 0.9, -0.22, 0.39, 0.78, 0.5],
        ];
    leaves.forEach(([bx, bz, hx, up, hz, turn, len, width], i) => {
      const hy = wallHeight + up;
      parts.push({ g: rod([[bx, wallHeight + 0.05, bz], [(bx + hx) / 2 + out * 0.07, wallHeight + up * 0.62, (bz + hz) / 2 - 0.03], [hx, hy, hz]], 0.022, 8, 5), c: '#7fae58' });
      parts.push({
        g: blade({ len, width, outline: EAR, rise: 0.2, droop: 0.4, fold: 0.2, ripple: 0.05, n: 7, rib: RIB, edge: i % 2 ? LEAF[2] : leaf, tip: LEAF[3] }),
        p: [hx, hy, hz],
        r: [0, turn, 0],
      });
    });
    return fuse(parts);
  }, [left, wood, leaf]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the retreat's shelter ────────────────────────────────────────── */

/**
 * The retreat's shelter: a little hut on stilts, on each post. A floor
 * of split bamboo, four legs, a roof of palm leaves laid in three rows
 * each side with a shaggy hem, the ridge poles crossed at each gable,
 * and a ladder down the side toward the pads. Low and under a pace
 * across, so it is a thatched roof seen from above and not an umbrella.
 */
export function StiltHut({ theme }: { theme: ArenaTheme }) {
  const thatch = theme.retreat.canopy;
  const post = theme.retreat.post;
  const geo = useFused(() => {
    const parts: Part[] = [];
    const cane = ['#c8b078', '#b89c62', '#d4bd88'];
    // The floor: canes side by side, their ends uneven.
    for (let i = 0; i < 7; i++) {
      const len = 0.66 + jit(i, 1) * 0.08;
      parts.push({ g: cyl(0.034, 0.034, len, 6), p: [(jit(i, 2) - 0.5) * 0.04, 0.05, -0.2 + i * 0.067], r: [0, 0, Math.PI / 2], c: cane[i % 3] });
    }
    // Four legs, splayed, and the cross rail that ties each pair.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        parts.push({ g: cyl(0.022, 0.026, 0.62, 5), p: [sx * 0.3, -0.25, sz * 0.2], r: [sz * 0.12, 0, -sx * 0.12], c: post });
        parts.push({ g: cyl(0.02, 0.02, 0.36, 5), p: [sx * 0.27, 0.24, sz * 0.19], c: post });
      }
    }
    // The roof: three rows of palm leaves a side, the lowest laid first.
    const pitch = 0.62;
    // Under the leaves, the mat they are tied to: one each side, so no daylight shows through the roof.
    for (const side of [-1, 1]) {
      parts.push({ g: box(0.74, 0.018, 0.37), p: [0, 0.545, side * 0.15], r: [side * pitch, 0, 0], c: '#a08c56' });
    }
    // Each row: where its leaves are tied on, and where their tips reach, out from the ridge.
    const rows: [number, number][] = [[0.11, 0.34], [0.05, 0.26], [0, 0.18]];
    for (const side of [-1, 1]) {
      rows.forEach(([tied, hem], row) => {
        const n = 7 + (row % 2);
        for (let i = 0; i < n; i++) {
          const key = i + row * 7 + side * 3;
          const x = -0.38 + ((i + 0.5 + (jit(key, 3) - 0.5) * 0.5) / n) * 0.76;
          const len = ((hem - tied) / Math.cos(pitch)) * (0.9 + jit(key, 4) * 0.24);
          parts.push({
            g: blade({ len, width: 0.17, outline: LANCE, rise: 0, droop: 0.1, fold: 0.1, n: 3, rib: '#dccb8e', edge: jit(key, 5) > 0.82 ? '#9aa862' : row === 1 ? '#b5a060' : thatch, tip: '#a8935a' }),
            p: [x, 0.675 - tied * Math.tan(pitch) + row * 0.014, side * tied],
            // Pointed out from the ridge, then tipped down the slope.
            r: [0, (-side * Math.PI) / 2 + (jit(key, 6) - 0.5) * 0.3, -pitch],
            order: 'YZX',
          });
        }
      });
    }
    // The ridge, and the poles crossed at each gable.
    parts.push({ g: cyl(0.022, 0.022, 0.86, 5), p: [0, 0.66, 0], r: [0, 0, Math.PI / 2], c: post });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        parts.push({ g: cyl(0.014, 0.014, 0.5, 4), p: [sx * 0.39, 0.5, sz * 0.1], r: [sz * (Math.PI / 2 - pitch + 0.25), 0, 0], c: post });
      }
    }
    // The ladder, down toward the pads.
    for (const sx of [-1, 1]) {
      parts.push({ g: cyl(0.014, 0.014, 0.82, 4), p: [0.16 + sx * 0.07, -0.3, 0.38], r: [-0.42, 0, 0], c: cane[1] });
    }
    for (let i = 0; i < 5; i++) {
      parts.push({ g: cyl(0.011, 0.011, 0.16, 4), p: [0.16, -0.02 - i * 0.14, 0.255 + i * 0.062], r: [0, 0, Math.PI / 2], c: cane[0] });
    }
    return fuse(parts);
  }, [thatch, post]);
  return (
    // Drawn 0.86 as wide as it was designed: the corner post beside it is a
    // 0.75 square, and the hut's near edge is to stop short of it as far as
    // a hut on a post this close can (and the far edge of the thatch is not
    // cut by the frame of a phone, which is as wide as this board is).
    <mesh geometry={geo} position={[0, 1.38, 0]} scale={[0.86, 1, 1]}>
      <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the waterfall ────────────────────────────────────────────────── */

const FALL_VERTEX = `
  attribute float aSteep;
  varying vec2 vUv;
  varying float vSteep;
  void main() {
    vUv = uv;
    vSteep = aSteep;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FALL_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uWater;
  uniform vec3 uFoam;
  varying vec2 vUv;
  varying float vSteep;
  float hash1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), f.x), mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    // vUv.y runs down the water's course, in world units. Falling water
    // runs faster than the stream that feeds it, and is drawn out longer.
    float run = vUv.y - uTime * mix(0.45, 1.5, vSteep);
    float a = vnoise(vec2(vUv.x * mix(7.0, 11.0, vSteep), run * mix(3.0, 1.5, vSteep)));
    float b = vnoise(vec2(vUv.x * 23.0 + 7.0, run * mix(5.0, 2.6, vSteep) + 3.0));
    float white = smoothstep(mix(0.5, 0.3, vSteep), 0.82, a * 0.62 + b * 0.38);
    vec3 col = mix(uWater, uFoam, mix(0.0, 0.34, vSteep) + white * mix(0.6, 0.66, vSteep));
    // Its sides are ragged, and thin enough to see the rock through.
    float side = min(vUv.x, 1.0 - vUv.x);
    float alpha = smoothstep(0.0, 0.07 + 0.07 * b, side) * mix(0.92, 1.0, vSteep);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * The water's course over the rock, from the stream on top to the foot
 * of the second leap: [x, y, z, half width, falling or not]. In the
 * waterfall's own space, z toward the board.
 */
const COURSE: readonly (readonly [number, number, number, number, number])[] = [
  [0.06, FALLS.lip - 0.035, -1.1, 0.22, 0],
  [0.03, FALLS.lip - 0.035, -0.5, 0.3, 0],
  [0.02, FALLS.lip - 0.08, -0.4, 0.33, 1],
  [0.0, FALLS.ledge + 0.06, -0.08, 0.42, 1],
  [0.0, FALLS.ledge + 0.03, -0.02, 0.56, 0],
  [-0.03, FALLS.ledge + 0.03, 0.36, 0.66, 0],
  [-0.03, FALLS.ledge - 0.03, 0.45, 0.68, 1],
  [-0.03, 0.05, FALLS.reach, 0.82, 1],
];

function courseGeometry(): THREE.BufferGeometry {
  const across = 4;
  const pts: number[] = [];
  const uvs: number[] = [];
  const steep: number[] = [];
  const idx: number[] = [];
  let run = 0;
  COURSE.forEach(([x, y, z, half, fall], i) => {
    if (i > 0) run += Math.hypot(y - COURSE[i - 1][1], z - COURSE[i - 1][2]);
    for (let k = 0; k <= across; k++) {
      const u = k / across;
      // A falling sheet stands out from the rock in the middle.
      const bulge = fall ? 0.07 * (1 - (2 * u - 1) * (2 * u - 1)) : 0;
      pts.push(x + (u - 0.5) * 2 * half, y + bulge * 0.3, z + bulge);
      uvs.push(u, run);
      steep.push(fall);
    }
    if (i > 0) {
      const a = (i - 1) * (across + 1);
      const b = i * (across + 1);
      for (let k = 0; k < across; k++) idx.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  g.setAttribute('aSteep', new THREE.BufferAttribute(new Float32Array(steep), 1));
  g.setIndex(idx);
  return g;
}

/**
 * The waterfall, the board's landmark: a stream comes over the top of a
 * mossy rock between two shoulders, leaps to a shelf, gathers there and
 * leaps again, wider, round a stone that splits it, into the basin at
 * the foot (the basin and its white water are the pond's, in
 * rainforestLife.tsx). The rock is a dozen boulders, none alike, moss on
 * every top, ferns in the cracks, a bromeliad on the right shoulder and
 * vines hanging down the face beside the water. Turned a little toward
 * the board, and sloped, so that this camera, which looks down on it,
 * sees the white of both leaps and not just the stream on top.
 */
export function Falls() {
  const rock = useFused(() => {
    const parts: Part[] = [];
    // The boulders: [seed, x, y, z, sx, sy, sz, turn, tone].
    const rocks: [number, number, number, number, number, number, number, number, number][] = [
      // The two shoulders and the back, up to the lip.
      [1, -0.7, 1.02, -0.66, 0.46, 1.12, 0.5, 0.4, 0],
      [2, 0.7, 0.96, -0.7, 0.48, 1.03, 0.47, 1.9, 2],
      [3, 0.02, 0.93, -0.84, 0.6, 1.0, 0.42, 3.1, 1],
      [4, -1.02, 0.56, -0.2, 0.34, 0.62, 0.44, 4.4, 1],
      [5, 1.04, 0.5, -0.26, 0.35, 0.56, 0.4, 5.2, 0],
      // The shelf, and the stones that keep the water on it.
      [6, 0.0, 0.5, 0.02, 0.78, 0.53, 0.5, 0.9, 1],
      [7, -0.76, 0.6, 0.22, 0.32, 0.67, 0.38, 2.2, 2],
      [8, 0.78, 0.52, 0.27, 0.31, 0.58, 0.4, 3.6, 3],
      // The stone that splits the second leap.
      [9, 0.17, FALLS.ledge - 0.02, 0.43, 0.13, 0.18, 0.13, 1.3, 3],
      // The foot: boulders either side of the basin, one in the white water.
      [10, -0.94, 0.24, 0.86, 0.3, 0.3, 0.33, 0.2, 0],
      [11, 0.98, 0.2, 0.82, 0.27, 0.26, 0.3, 4.9, 2],
      [12, -1.34, 0.13, 0.94, 0.2, 0.16, 0.22, 2.7, 1],
      [13, -0.52, 0.07, 1.12, 0.13, 0.1, 0.15, 1.1, 3],
    ];
    for (const [seed, x, y, z, sx, sy, sz, turn, tone] of rocks) {
      parts.push({ g: boulder(seed * 31), p: [x, y, z], r: [0, turn, 0], s: [sx, sy, sz], c: WET_STONE[tone], flat: true });
    }
    // Wet rock behind the water, so the white has something dark to fall
    // against, and the bed of the stream on top. Slabs of the same rock,
    // not boards: nothing here has a straight edge.
    parts.push({ g: boulder(14 * 31, 0.16), p: [0.0, 1.5, -0.36], r: [-0.3, 0.3, 0], s: [0.44, 0.52, 0.14], c: '#454c47', flat: true });
    parts.push({ g: boulder(15 * 31, 0.16), p: [-0.03, 0.5, 0.58], r: [-0.42, 1.2, 0], s: [0.72, 0.56, 0.16], c: '#454c47', flat: true });
    parts.push({ g: boulder(16 * 31, 0.14), p: [0.05, FALLS.lip - 0.1, -0.8], r: [0, 2.0, 0], s: [0.4, 0.07, 0.5], c: '#4c544e', flat: true });
    // Moss on every top: [x, y, z, size, ...].
    const tops: [number, number, number, number, number, number][] = [
      [-0.76, 2.1, -0.7, 0.36, 0.22, 0], [0.78, 1.96, -0.76, 0.36, 0.22, 1],
      [-1.04, 1.16, -0.2, 0.3, 0.25, 2], [1.06, 1.04, -0.26, 0.3, 0.25, 0],
      [-0.78, 1.25, 0.24, 0.27, 0.26, 1], [0.8, 1.08, 0.3, 0.26, 0.26, 3], [-0.94, 0.52, 0.88, 0.25, 0.26, 0],
      [0.98, 0.44, 0.84, 0.22, 0.28, 2], [-1.34, 0.28, 0.94, 0.16, 0.3, 1], [0.17, FALLS.ledge + 0.15, 0.43, 0.1, 0.4, 3],
    ];
    tops.forEach(([x, y, z, size], i) => mossCushion(parts, x, y - size * 0.12, z, size, 40 + i));
    // Ferns in the cracks, hanging out over the drop.
    const ferns: [number, number, number, number, number][] = [
      [-0.5, 1.9, -0.36, 0.5, 0.42], [0.48, 1.82, -0.4, 2.6, 0.38], [-0.64, 1.08, 0.5, 0.9, 0.44],
      [0.66, 0.98, 0.56, 2.2, 0.4], [-1.2, 0.98, 0.1, 1.5, 0.36],
    ];
    ferns.forEach(([x, y, z, turn, len], i) => {
      for (let k = 0; k < 4; k++) {
        parts.push({
          g: frond(len * (0.8 + jit(i * 5 + k, 1) * 0.35), 0.5, 0.75, LEAF[(i + k) % 4], LEAF[(i + k + 2) % 4], 6),
          p: [x, y, z],
          r: [0, turn + (k - 1.5) * 0.62, 0],
        });
      }
    });
    // A bromeliad on the right shoulder: a rosette of stiff leaves, pink at the heart.
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + 0.3;
      parts.push({
        g: blade({ len: 0.3, width: 0.09, outline: LANCE, rise: 0.75, droop: 0.5, fold: 0.3, n: 3, rib: '#9ac878', edge: k % 3 === 0 ? '#3f8a4a' : '#5aa052' }),
        p: [0.86, 2.02, -0.86],
        r: [0, a, 0],
      });
    }
    parts.push({ g: new THREE.ConeGeometry(0.05, 0.14, 6), p: [0.86, 2.1, -0.86], c: '#e88aa0' });
    // Vines down the face, either side of the water.
    const vines: V3[][] = [
      [[-0.42, 2.02, -0.34], [-0.44, 1.6, -0.14], [-0.47, 1.2, -0.04]],
      [[-0.56, 2.04, -0.3], [-0.6, 1.72, -0.12], [-0.58, 1.38, 0.02]],
      [[0.44, 1.94, -0.36], [0.46, 1.5, -0.16], [0.5, 1.26, -0.06]],
      [[0.72, 1.0, 0.62], [0.76, 0.6, 0.8], [0.74, 0.3, 0.9]],
    ];
    vines.forEach((line, i) => {
      parts.push({ g: rod(line, 0.014, 6, 4), c: '#3f7a3a' });
      line.slice(1).forEach(([x, y, z], k) => {
        parts.push({ g: ball(1, 6, 4), p: [x + (k % 2 ? 0.04 : -0.04), y + 0.08, z + 0.02], s: [0.06, 0.018, 0.04], r: [0.5, i + k, 0.3], c: LEAF[(i + k) % 4] });
      });
    });
    return fuse(parts);
  }, []);

  const water = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uWater: { value: new THREE.Color('#8fd2cc') }, uFoam: { value: new THREE.Color('#ffffff') } },
        vertexShader: FALL_VERTEX,
        fragmentShader: FALL_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  const course = useMemo(courseGeometry, []);
  useEffect(
    () => () => {
      water.dispose();
      course.dispose();
    },
    [water, course],
  );
  const tick = useMemo(
    () => (t: number) => {
      water.uniforms.uTime.value = t;
    },
    [water],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group rotation={[0, FALLS.yaw, 0]}>
      <mesh geometry={rock}>
        <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={course} material={water} renderOrder={3} />
    </group>
  );
}

/* ── the plants round the tray ────────────────────────────────────── */

/**
 * A giant fern: a rosette of fronds arching out from one crown, the
 * outer ones long and low, the inner ones younger and more upright, and
 * in the very middle two croziers still curled. It nods a little, slowly,
 * as drops hit it.
 */
export function GiantFern({ seed = 0 }: { seed?: number }) {
  const body = useRef<THREE.Mesh | null>(null);
  const geo = useFused(() => {
    const parts: Part[] = [];
    const n = 9 + Math.floor(jit(seed, 1) * 3);
    const turn = jit(seed, 2) * 6.28;
    for (let i = 0; i < n; i++) {
      // Not evenly round: each frond is a little off its place.
      const a = turn + (i / n) * Math.PI * 2 + (jit(seed + i, 3) - 0.5) * 0.5;
      const inner = i % 3 === 2;
      const len = inner ? 0.42 + jit(seed + i, 4) * 0.12 : 0.66 + jit(seed + i, 4) * 0.26;
      parts.push({
        g: frond(len, inner ? 0.95 : 0.5 + jit(seed + i, 5) * 0.25, inner ? 0.5 : 0.62 + jit(seed + i, 6) * 0.2, LEAF[i % 4], LEAF[(i + 1 + Math.floor(jit(seed + i, 7) * 2)) % 4]),
        p: [Math.cos(a) * 0.03, 0.06, -Math.sin(a) * 0.03],
        r: [(jit(seed + i, 8) - 0.5) * 0.3, a, 0],
      });
    }
    // The crown they grow from, and two fiddleheads.
    parts.push({ g: ball(1, 7, 5), p: [0, 0.05, 0], s: [0.1, 0.08, 0.1], c: '#6a5238' });
    for (const [x, z, a] of [[0.035, 0.02, 0.4], [-0.03, -0.035, 2.8]] as const) {
      parts.push({ g: cyl(0.013, 0.016, 0.24, 5), p: [x, 0.19, z], r: [0.12, 0, 0.1], c: '#8fbf5a' });
      parts.push({ g: new THREE.TorusGeometry(0.04, 0.014, 5, 10, Math.PI * 1.6), p: [x + Math.cos(a) * 0.035, 0.32, z - Math.sin(a) * 0.035], r: [0, a, 0], c: '#8fbf5a' });
    }
    return fuse(parts);
  }, [seed]);
  const tick = useMemo(
    () => (t: number) => {
      const m = body.current;
      if (m) m.rotation.set(0.035 * Math.sin(t * 1.3 + seed), 0, 0.03 * Math.sin(t * 0.9 + seed * 1.7));
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh ref={body} geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
    </mesh>
  );
}

/**
 * Big tropical leaves: an elephant's-ear plant, four or five blades on
 * long stalks from one foot, no two the same size, each held out flat
 * with its tip hanging. One has gone yellow at the edge. Beads of rain
 * sit in the hollow of the biggest, and a snail is on its way up one of
 * the others. `toward` is the side the board is on, so that the biggest
 * leaf is held out over the lane and not into the wall.
 */
export function BigLeaf({ seed = 0, toward = 1 }: { seed?: number; toward?: number }) {
  const geo = useFused(() => {
    const parts: Part[] = [];
    // Each leaf: which way, how long its stalk, how long and wide its blade.
    const away = toward > 0 ? Math.PI : 0;
    const leaves: [number, number, number, number][] = [
      [away + 0.35, 0.52, 0.78, 0.56],
      [away - 0.95, 0.4, 0.62, 0.46],
      [away + 1.5, 0.44, 0.66, 0.44],
      [away - 2.05, 0.3, 0.5, 0.38],
      [away + 2.6, 0.26, 0.42, 0.3],
    ];
    const n = jit(seed, 1) > 0.4 ? 5 : 4;
    leaves.slice(0, n).forEach(([a0, stalk, len, width], i) => {
      const a = a0 + (jit(seed + i, 2) - 0.5) * 0.5;
      const lean = 0.5 + jit(seed + i, 3) * 0.25;
      const hx = Math.cos(a) * stalk * Math.sin(lean);
      const hz = -Math.sin(a) * stalk * Math.sin(lean);
      const hy = stalk * Math.cos(lean) + 0.04;
      parts.push({ g: rod([[Math.cos(a) * 0.03, 0.02, -Math.sin(a) * 0.03], [hx * 0.45, hy * 0.62, hz * 0.45], [hx, hy, hz]], 0.02, 8, 5), c: '#86b45c' });
      const yellow = i === 2 && jit(seed, 4) > 0.3;
      parts.push({
        g: blade({ len, width, outline: EAR, rise: 0.12, droop: 0.3 + jit(seed + i, 5) * 0.2, fold: 0.16, ripple: 0.05, n: 7, rib: RIB, edge: LEAF[(i + Math.floor(jit(seed, 6) * 4)) % 4], tip: yellow ? '#c9b85a' : LEAF[3] }),
        p: [hx, hy, hz],
        r: [(jit(seed + i, 7) - 0.5) * 0.3, a, 0],
      });
      if (i === 0) {
        // Rain beaded along the rib of the biggest.
        for (let k = 0; k < 4; k++) {
          const t = 0.25 + k * 0.14;
          parts.push({ g: ball(0.022 - k * 0.003, 6, 4), p: [hx + Math.cos(a) * len * t * 0.94, hy + len * (0.12 * t - 0.36 * t * t) + 0.016, hz - Math.sin(a) * len * t * 0.94], c: '#e4f6f0' });
        }
      }
      if (i === 1 && jit(seed, 8) > 0.35) {
        // The snail.
        const t = 0.45;
        const sx = hx + Math.cos(a) * len * t;
        const sz = hz - Math.sin(a) * len * t;
        const sy = hy + len * (0.12 * t - 0.36 * t * t) + 0.02;
        parts.push({ g: ball(1, 7, 5), p: [sx, sy, sz], r: [0, a, 0], s: [0.06, 0.016, 0.022], c: '#d9c49a' });
        parts.push({ g: ball(0.034, 8, 6), p: [sx - Math.cos(a) * 0.012, sy + 0.03, sz + Math.sin(a) * 0.012], c: '#a8743c' });
      }
    });
    parts.push({ g: ball(1, 7, 5), p: [0, 0.03, 0], s: [0.11, 0.07, 0.11], c: '#5d8a3e' });
    return fuse(parts);
  }, [seed, toward]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.75} side={THREE.DoubleSide} />
    </mesh>
  );
}

/**
 * Mushrooms on a log: a length of fallen trunk lying along the wall, one
 * end sawn and showing its rings, the other rotted hollow; moss over its
 * back; a troop of mushrooms up one side of it, caps of three sizes; a
 * shelf of bracket fungus at the sawn end; a fern at the hollow one.
 */
export function MushroomLog({ seed = 0 }: { seed?: number }) {
  const turn = (jit(seed, 1) - 0.5) * 0.24;
  const geo = useFused(() => {
    const parts: Part[] = [];
    const len = 1.0;
    const r = 0.15;
    const tone = BARK[Math.floor(jit(seed, 2) * BARK.length)];
    // The trunk lies along z, a little thicker at the sawn end.
    parts.push({ g: cyl(r, r * 0.9, len, 11), p: [0, r * 0.92, 0], r: [Math.PI / 2, 0, 0], c: tone });
    parts.push({ g: cyl(r * 0.92, r * 0.92, 0.012, 11), p: [0, r * 0.92, len / 2 + 0.002], r: [Math.PI / 2, 0, 0], c: END_GRAIN });
    for (const k of [0.68, 0.4]) parts.push({ g: new THREE.TorusGeometry(r * k, 0.006, 4, 14), p: [0, r * 0.92, len / 2 + 0.01], c: '#b08a5c' });
    parts.push({ g: cyl(r * 0.62, r * 0.62, 0.012, 9), p: [0, r * 0.92, -len / 2 - 0.002], r: [Math.PI / 2, 0, 0], c: '#2e2620' });
    // A stub where a branch came off.
    parts.push({ g: cyl(0.045, 0.055, 0.13, 6), p: [-0.11, r * 1.5, -0.12], r: [0.2, 0, 0.8], c: tone });
    // Moss over its back, in lumps.
    for (let i = 0; i < 4; i++) {
      const z = -0.36 + i * 0.22 + (jit(seed + i, 3) - 0.5) * 0.1;
      mossCushion(parts, (jit(seed + i, 5) - 0.7) * 0.1, r * 1.78, z, 0.1 + jit(seed + i, 4) * 0.05, seed + 80 + i);
    }
    // The mushrooms: up the side that faces away from the wall, and along the top.
    const troop: [number, number, number][] = [
      [0.1, -0.3, 0.13], [0.06, -0.19, 0.085], [0.13, -0.1, 0.1], [0.03, 0.02, 0.07],
      [0.12, 0.12, 0.12], [0.07, 0.22, 0.06], [0.14, 0.3, 0.08],
    ];
    troop.forEach(([x, z, h], i) => {
      const y = Math.sqrt(Math.max(0, r * r - x * x)) + r * 0.92;
      parts.push({ g: cyl(0.012, 0.016, h, 5), p: [x, y + h / 2 - 0.01, z], r: [0, 0, -x * 1.5], c: '#f1e9d4' });
      parts.push({ g: ball(1, 9, 5), p: [x + x * h * 0.9, y + h - 0.01, z], s: [0.045 + h * 0.3, 0.03, 0.045 + h * 0.3], c: i % 3 === 0 ? '#c9945a' : i % 3 === 1 ? '#dcb27a' : '#e6c898' });
      parts.push({ g: ball(1, 6, 4), p: [x + x * h * 0.9, y + h + 0.014, z], s: [0.016, 0.01, 0.016], c: '#a8743c' });
    });
    for (let i = 0; i < 3; i++) {
      parts.push({ g: new THREE.SphereGeometry(1, 8, 4, 0, Math.PI), p: [-0.13 - i * 0.004, r * 0.7 + i * 0.07, 0.3 - i * 0.07], r: [0, -Math.PI / 2, 0], s: [0.09 - i * 0.012, 0.02, 0.08 - i * 0.01], c: i % 2 ? '#ead9b2' : '#d9bd8e' });
    }
    // A fern at the hollow end.
    for (let k = 0; k < 5; k++) {
      parts.push({ g: frond(0.3 + jit(seed + k, 6) * 0.12, 0.6, 0.7, LEAF[k % 4], LEAF[(k + 2) % 4], 6), p: [0.02, 0.03, -len / 2 - 0.08], r: [0, 1.57 + (k - 2) * 0.7, 0] });
    }
    return fuse(parts);
  }, [seed]);
  return (
    <mesh geometry={geo} rotation={[0, turn, 0]}>
      <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
    </mesh>
  );
}

/**
 * Hanging vines: a slim crooked sapling with a fork at the top, and from
 * the fork three lianas. Two are slung along the wall either way, like
 * washing lines, sagging, with leaves down them and a flower each; the
 * third hangs free with a curl at its end, and swings. A bromeliad sits
 * in the fork. `toward` is the side the board is on.
 */
export function VinePost({ seed = 0, toward = 1 }: { seed?: number; toward?: number }) {
  const swing = useRef<THREE.Mesh | null>(null);
  const high = 1.62;
  // The top of the sapling leans in over the outside edge of the wall.
  const tx = toward * 0.2;
  const { fixed, free } = useMemo(() => {
    const parts: Part[] = [];
    parts.push({ g: rod([[0, 0, 0], [-toward * 0.05, 0.5, 0.03], [toward * 0.04, 1.1, -0.03], [tx, high, 0]], 0.04, 10, 6), c: BARK[1] });
    parts.push({ g: rod([[tx, high - 0.08, 0], [tx - toward * 0.1, high + 0.14, 0.12]], 0.022, 3, 5), c: BARK[1] });
    parts.push({ g: rod([[tx, high - 0.04, 0], [tx + toward * 0.06, high + 0.1, -0.14]], 0.02, 3, 5), c: BARK[1] });
    // Moss up the weather side of the trunk.
    for (let i = 0; i < 4; i++) parts.push({ g: ball(1, 6, 4), p: [-toward * 0.035, 0.25 + i * 0.3, 0.02], s: [0.035, 0.09, 0.045], c: MOSS[i % 4] });
    // The two slung along the wall: from the fork out to a peg of root on the wall's outer edge.
    for (const dir of [-1, 1]) {
      const reach = dir > 0 ? 0.92 + jit(seed, 2) * 0.25 : 0.74 + jit(seed, 3) * 0.3;
      const end: V3 = [toward * 0.22, wallHeight + 0.24, dir * reach];
      const line: V3[] = [];
      for (let k = 0; k <= 6; k++) {
        const u = k / 6;
        const sag = Math.sin(u * Math.PI) * (0.2 + jit(seed + dir, 4) * 0.1);
        line.push([tx + (end[0] - tx) * u + toward * 0.03 * Math.sin(u * 7), high - 0.05 + (end[1] - high + 0.05) * u - sag, end[2] * u]);
      }
      parts.push({ g: rod(line, 0.016, 14, 4), c: '#5a6b34' });
      line.slice(1, 6).forEach(([x, y, z], k) => {
        const flip = k % 2 ? 1 : -1;
        parts.push({
          g: blade({ len: 0.17, width: 0.11, outline: EAR, rise: 0.1, droop: 0.5, fold: 0.15, n: 3, rib: RIB, edge: LEAF[(k + (dir > 0 ? 1 : 0)) % 4] }),
          p: [x, y, z],
          r: [0, flip * 1.2 + (toward > 0 ? Math.PI : 0), 0],
        });
      });
      // A flower where the vine sags lowest.
      const [fx, fy, fz] = line[3];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        parts.push({ g: ball(1, 6, 4), p: [fx - toward * 0.05 + Math.cos(a) * 0.035, fy + 0.03, fz + Math.sin(a) * 0.035], s: [0.03, 0.01, 0.022], r: [0, -a, 0], c: dir > 0 ? '#f6ecd8' : '#f2c6d6' });
      }
      parts.push({ g: ball(0.017, 6, 4), p: [fx - toward * 0.05, fy + 0.036, fz], c: '#e8c25a' });
    }
    // The bromeliad in the fork.
    for (let k = 0; k < 8; k++) {
      parts.push({
        g: blade({ len: 0.2, width: 0.06, outline: LANCE, rise: 0.8, droop: 0.55, fold: 0.3, n: 3, rib: '#9ac878', edge: k % 3 === 0 ? '#3f8a4a' : '#5aa052' }),
        p: [tx, high + 0.02, 0],
        r: [0, (k / 8) * Math.PI * 2, 0],
      });
    }
    parts.push({ g: new THREE.ConeGeometry(0.03, 0.09, 6), p: [tx, high + 0.07, 0], c: '#e88aa0' });
    // The one that hangs free, drawn from its top so it can swing there.
    const loose: Part[] = [];
    loose.push({ g: rod([[0, 0, 0], [0.01, -0.4, 0.02], [-0.01, -0.8, 0], [0.02, -1.02, 0.03]], 0.014, 9, 4), c: '#5a6b34' });
    loose.push({ g: new THREE.TorusGeometry(0.045, 0.012, 4, 9, Math.PI * 1.5), p: [0.06, -1.04, 0.03], r: [0, 0, 2.2], c: '#6b7d3c' });
    for (let k = 0; k < 4; k++) {
      loose.push({ g: blade({ len: 0.14, width: 0.09, outline: EAR, rise: 0.1, droop: 0.6, fold: 0.15, n: 3, rib: RIB, edge: LEAF[k % 4] }), p: [0, -0.18 - k * 0.2, 0], r: [0, k * 2.2, 0] });
    }
    return { fixed: fuse(parts), free: fuse(loose) };
  }, [seed, toward, tx]);
  useEffect(
    () => () => {
      fixed.dispose();
      free.dispose();
    },
    [fixed, free],
  );
  const tick = useMemo(
    () => (t: number) => {
      const m = swing.current;
      if (m) m.rotation.set(0.1 * Math.sin(t * 0.9 + seed), 0, 0.14 * Math.sin(t * 0.7 + seed * 1.3));
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <mesh geometry={fixed}>
        <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={swing} geometry={free} position={[tx - toward * 0.1, high + 0.12, 0.12]}>
        <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
