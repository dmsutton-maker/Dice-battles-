import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RETREAT_POOL, RETREAT_POOL_RADIUS } from '../game/stations';
import { TUNING } from '../game/tuning';
import { Instanced, Placement } from './Instanced';
import { jit, lotusPads, PAD_Y, POND_SURFACE } from './lotusPlace';
import { cachedTexture } from './textureCache';
import { LIVE } from './water';
import type { ArenaTheme } from './themeData';

/*
  Lotus Pond's own pieces, Season 6 of the pass, Bamboo & Blossom
  (built 11 Dec 2026): the red-lacquer rail round the deck, the pagoda on
  each far corner, the moon gates on the retreat's two posts, the paper
  lanterns on their mooring posts, the stone lanterns on their rocks, the
  lotus on its pads, the willow, and the landing at the near end. The koi,
  the frogs, the dragonflies and the lantern light are the life's
  (lotusLife.tsx).

  The camera looks almost straight down, so everything is drawn for that
  first. A rail seen from above is a red bar with a gold line down it and
  a gold bud on a round post every metre or so; a pagoda is a stack of
  roofs, each a square of tiles with its corners turned up; a lotus is a
  rosette of pink petals round a yellow heart on a ring of green pads.

  Nothing is on a grid. The posts are set out by hand and the two long
  rails do not match; every pad, petal and strand has its own size; the
  lanterns hang at different heights.

  What repeats is one instanced mesh; what stands still is fused into one
  geometry with its colours on the vertices. Placed from a hash of where
  it stands, never Math.random, so the board is the same every round.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;

export type V3 = [number, number, number];

/** Lacquer: the rail's own red, a shade lighter than the wall it stands on, and the red of the pagodas. */
const LACQUER = ['#a63c37', '#b0433c', '#9c3631'];
const GOLD = ['#d8ac52', '#e2b95e', '#cfa04a'];
const WOOD = ['#6a4a3a', '#5e4032', '#76543f'];
const STONE = ['#b3b2a4', '#a4a496', '#c2bfae', '#9a9a8e'];
const MOSS = ['#6f9a52', '#5f8a48', '#7fa85a'];
const TILE = ['#46526a', '#3c485e', '#525f76', '#4a566e'];
const PAD = ['#5c9a4e', '#6aa858', '#4f8a46', '#74b05e', '#5aa05a'];
const PETAL = ['#f6bfd0', '#f2a8be', '#fad0dc', '#eb98b2'];

/* ── building ─────────────────────────────────────────────────────── */

/** One solid piece of something that stands still. */
export interface Part {
  g: THREE.BufferGeometry;
  p?: V3;
  r?: V3;
  s?: V3 | number;
  /** Its colour; left out for a shape that has painted its own vertices. */
  c?: string;
  /** Faceted: every face gets its own normal. */
  flat?: boolean;
}

/**
 * Bakes a list of parts into ONE geometry with a colour on every vertex,
 * for a material with `vertexColors`. The parts' own geometries are used
 * up and freed here; whoever calls this frees what it returns (useBuilt
 * does).
 */
export function fuse(parts: Part[]): THREE.BufferGeometry {
  const color = new THREE.Color();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const baked = parts.map(({ g, p, r, s, c, flat }) => {
    pos.set(...(p ?? [0, 0, 0]));
    quat.setFromEuler(euler.set(...(r ?? [0, 0, 0]), 'YXZ'));
    if (typeof s === 'number') scale.setScalar(s);
    else scale.set(...(s ?? [1, 1, 1]));
    g.applyMatrix4(matrix.compose(pos, quat, scale));
    let out = g;
    if (g.index) {
      out = g.toNonIndexed();
      g.dispose();
    }
    if (flat) out.computeVertexNormals();
    const count = out.getAttribute('position').count;
    if (!out.getAttribute('uv')) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    if (c !== undefined || !out.getAttribute('color')) {
      color.set(c ?? '#ffffff');
      const hue = new Float32Array(count * 3);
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
export function useBuilt<T extends THREE.BufferGeometry>(build: () => T, deps: React.DependencyList = []): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(build, deps);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (top: number, bottom: number, h: number, n = 8) => new THREE.CylinderGeometry(top, bottom, h, n);
export const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);

const AIM = new THREE.Vector3();
const AIM_UP = new THREE.Vector3(0, 1, 0);
const AIM_Q = new THREE.Quaternion();
const AIM_E = new THREE.Euler();

/** A round rod from one point to another, as a part. Build-time only. */
export function rod(from: V3, to: V3, r: number, c: string, sides = 6): Part {
  AIM.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = AIM.length() || 1e-6;
  AIM_Q.setFromUnitVectors(AIM_UP, AIM.divideScalar(len));
  AIM_E.setFromQuaternion(AIM_Q, 'YXZ');
  return {
    g: cyl(r, r, len, sides),
    p: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    r: [AIM_E.x, AIM_E.y, AIM_E.z],
    c,
  };
}

/** Where to put a unit-high cylinder so that it runs from one point to another. Build-time only. */
export function strut(from: V3, to: V3, radius: number, color?: string): Placement {
  AIM.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = AIM.length() || 1e-6;
  AIM_Q.setFromUnitVectors(AIM_UP, AIM.divideScalar(len));
  AIM_E.setFromQuaternion(AIM_Q);
  return { position: from, rotation: [AIM_E.x, AIM_E.y, AIM_E.z], scale: [radius, len, radius], color };
}

/** Colours the vertices of a shape by where they are, as a multiplier on whatever colour it has. */
function tone(g: THREE.BufferGeometry, pick: (x: number, y: number, z: number) => number, hex = '#ffffff'): THREE.BufferGeometry {
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(hex);
  for (let i = 0; i < pos.count; i++) {
    const m = pick(pos.getX(i), pos.getY(i), pos.getZ(i));
    colors[i * 3] = Math.min(1, base.r * m);
    colors[i * 3 + 1] = Math.min(1, base.g * m);
    colors[i * 3 + 2] = Math.min(1, base.b * m);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/* ── the rail ─────────────────────────────────────────────────────── */

/**
 * The four walls, along the middle of the wall top. The long walls own
 * the corners and run the full outside length; the short ones fill
 * between the long walls' inner faces. `n` points out of the tray, `t`
 * along the wall.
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

/** A point `s` along a wall, `o` out from the middle of its top, at height `y`. */
const on = (run: Run, s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];

/**
 * Where the posts stand, measured along each wall: set out by hand, so
 * the two long walls are not copies of each other and no two bays are
 * the same length.
 */
const POSTS: readonly (readonly number[])[] = [
  [1.02, 2.46, 3.78, 5.3, 6.62, 8.08, 9.24],
  [1.18, 2.52, 4.04, 5.46, 6.9, 8.2, 9.36],
  [0.78, 2.3, 3.72],
  [0.9, 2.42, 3.66],
];
/** Which posts have a paper lantern hung out over the water: [wall, post]. */
const HANGING: readonly (readonly [number, number])[] = [[0, 1], [0, 4], [0, 6], [1, 0], [1, 3], [1, 5], [2, 1]];

/** The lacquer rail round the deck: how high the top beam lies above the wall top, and its width. */
const RAIL_Y = 0.21;
const RAIL_W = 0.15;

/** The post: a round red shaft with a collar and a gold lotus bud, standing on the wall top. */
function postGeometry(): THREE.BufferGeometry {
  return fuse([
    { g: cyl(0.1, 0.115, 0.04, 10), p: [0, 0.02, 0], c: GOLD[2] },
    { g: cyl(0.07, 0.084, 0.3, 10), p: [0, 0.18, 0], c: LACQUER[0] },
    { g: cyl(0.098, 0.098, 0.03, 10), p: [0, 0.3, 0], c: GOLD[0] },
    { g: ball(0.078, 10, 7), p: [0, 0.36, 0], s: [1, 0.9, 1], c: GOLD[1] },
    { g: new THREE.ConeGeometry(0.058, 0.17, 8), p: [0, 0.49, 0], c: GOLD[0] },
  ]);
}

export function railPlacements() {
  const posts: Placement[] = [];
  const beams: Placement[] = [];
  const inlay: Placement[] = [];
  const lower: Placement[] = [];
  const balusters: Placement[] = [];
  const binding: Placement[] = [];
  const panels: Placement[] = [];
  const bands: Placement[] = [];
  const spikes: Placement[] = [];
  const lying = (run: Run): V3 => [0, Math.atan2(-run.tz, run.tx), 0];

  for (const run of RUNS) {
    const seed = run.id * 100 + 7;
    const stops = [run.long ? 0.04 : -0.1, ...POSTS[run.id], run.long ? run.len - 0.04 : run.len + 0.1];
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = stops[i] + (i === 0 ? 0 : 0.03);
      const b = stops[i + 1] - (i + 2 === stops.length ? 0 : 0.03);
      const len = b - a;
      const q = seed + i * 3.7;
      // The top beam, and a gold line along it. Each bay's beam is a hair higher or lower than the last.
      const up = WH + RAIL_Y + (jit(q, 1) - 0.5) * 0.008;
      beams.push({
        position: on(run, (a + b) / 2, 0, up),
        rotation: lying(run),
        scale: [len, 0.07, RAIL_W],
        color: LACQUER[Math.floor(jit(q, 2) * 3)],
      });
      inlay.push({ position: on(run, (a + b) / 2, 0, up + 0.037), rotation: lying(run), scale: [Math.max(0.05, len - 0.16), 0.006, 0.026] });
      // The lower beam, and the balusters standing between the two.
      lower.push({ position: on(run, (a + b) / 2, 0, WH + 0.06), rotation: lying(run), scale: [len, 0.05, 0.11], color: LACQUER[2] });
      const n = Math.max(2, Math.round(len / 0.17));
      for (let k = 0; k < n; k++) {
        const s = a + ((k + 0.5 + (jit(q + k, 3) - 0.5) * 0.2) * len) / n;
        balusters.push({ position: on(run, s, 0, WH + 0.065 + 0.07), scale: [0.016, 0.14, 0.016], color: GOLD[k % 3] });
      }
      // On the inner face: a panel proud of the wall by a hair, a gold line above it.
      if (len > 0.5) {
        const inner = wallThickness / 2 + 0.006;
        const mid = (a + b) / 2;
        const ps = run.long ? mid : mid;
        panels.push({
          position: on(run, ps, -inner, WH * 0.43),
          rotation: lying(run),
          scale: [Math.max(0.2, len - 0.34), 0.56, 0.012],
          color: i % 3 === 1 ? '#93332f' : '#8a2e2b',
        });
        bands.push({ position: on(run, ps, -inner - 0.004, WH * 0.82), rotation: lying(run), scale: [Math.max(0.2, len - 0.1), 0.026, 0.01] });
      }
    }
    // The gold binding along the inner edge of the wall top, the whole length of it.
    const from = run.long ? 0.0 : -0.0;
    const to = run.len - from;
    binding.push({
      position: on(run, (from + to) / 2, -(wallThickness / 2 - 0.035), WH + 0.006),
      rotation: lying(run),
      scale: [to - from - (run.long ? 0 : 0), 0.012, 0.03],
    });
    // The posts, a hair out of true, each a different height.
    POSTS[run.id].forEach((ps, i) => {
      const q = seed + 50 + i * 5.1;
      posts.push({
        position: on(run, ps, 0, WH),
        rotation: [(jit(q, 1) - 0.5) * 0.03, jit(q, 2) * 6, (jit(q, 3) - 0.5) * 0.03],
        scale: 0.92 + jit(q, 4) * 0.16,
      });
    });
  }
  // The four spikes of nothing: reserved for a future piece.
  void spikes;
  return { posts, beams, inlay, lower, balusters, binding, panels, bands };
}

export function LacquerRail() {
  const post = useBuilt(postGeometry);
  const { posts, beams, inlay, lower, balusters, binding, panels, bands } = useMemo(railPlacements, []);
  // The lanterns hung out over the water: the paper of all seven is one draw call, their gold is another.
  const lanterns = useMemo<Placement[]>(
    () =>
      HANGING.map(([w, i], n) => {
        const run = RUNS[w];
        return { position: on(run, POSTS[w][i], wallThickness / 2 + 0.2, WH + 0.34), rotation: [0, Math.atan2(run.nx, run.nz), 0], scale: 0.9 + jit(n, 5) * 0.25 };
      }),
    [],
  );
  const paper = useBuilt(() => paperLanternGeometry(0.085, 0.1).translate(0, -0.13, 0));
  const trim = useBuilt(hangingTrimGeometry);
  const arms = useMemo<Placement[]>(
    () =>
      HANGING.map(([w, i]) => {
        const run = RUNS[w];
        return strut(on(run, POSTS[w][i], 0, WH + 0.32), on(run, POSTS[w][i], wallThickness / 2 + 0.2, WH + 0.34), 0.016, GOLD[2]);
      }),
    [],
  );
  return (
    <group>
      <Instanced items={posts}>
        <primitive object={post} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.35} metalness={0.1} />
      </Instanced>
      <Instanced items={beams}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </Instanced>
      <Instanced items={lower}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.45} />
      </Instanced>
      <Instanced items={inlay}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#e2b95e" roughness={0.3} metalness={0.4} />
      </Instanced>
      <Instanced items={balusters}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </Instanced>
      <Instanced items={binding}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#e2b95e" roughness={0.3} metalness={0.4} />
      </Instanced>
      <Instanced items={panels}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.45} />
      </Instanced>
      <Instanced items={bands}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#e2b95e" roughness={0.3} metalness={0.4} />
      </Instanced>
      <Instanced items={arms}>
        <cylinderGeometry args={[1, 1, 1, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </Instanced>
      <Instanced items={lanterns}>
        <primitive object={paper} attach="geometry" />
        <meshBasicMaterial vertexColors toneMapped={false} />
      </Instanced>
      <Instanced items={lanterns}>
        <primitive object={trim} attach="geometry" />
        <meshStandardMaterial color="#d8ac52" />
      </Instanced>
    </group>
  );
}

/** The gold of a small hanging lantern: the cord it hangs by, the cord under it and the bob on the end. The paper is paperLanternGeometry, hung 0.13 below. */
function hangingTrimGeometry(): THREE.BufferGeometry {
  return fuse([
    { g: cyl(0.005, 0.005, 0.03, 4), p: [0, -0.015, 0] },
    { g: cyl(0.006, 0.006, 0.07, 4), p: [0, -0.235, 0] },
    { g: ball(0.014, 6, 5), p: [0, -0.28, 0], s: [1, 1.5, 1] },
  ]);
}

/**
 * A paper lantern: ribbed round the middle, flat at the ends, the colour
 * of a lit lamp (a deep orange-red at the ribs, warmer between them).
 * Unlit: it gives light, it does not take it. Centred on the origin.
 */
export function paperLanternGeometry(r: number, h: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const tones: number[] = [];
  const rings = 8;
  for (let i = 0; i <= rings * 2; i++) {
    const t = i / (rings * 2);
    const y = (t - 0.5) * 2 * h;
    const belly = Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.5) * 2, 2) * 0.82));
    const rib = i % 2 === 0 ? 1 : 0.93;
    pts.push(new THREE.Vector2(r * (0.4 + 0.6 * belly) * rib, y));
    tones.push(i % 2 === 0 ? 0.84 : 1.06);
  }
  const g = new THREE.LatheGeometry(pts, 14);
  const count = g.getAttribute('position').count;
  const base = new THREE.Color('#f4743f');
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const m = tones[i % pts.length];
    colors[i * 3] = Math.min(1, base.r * m);
    colors[i * 3 + 1] = Math.min(1, base.g * m * (0.92 + 0.12 * (i % 2)));
    colors[i * 3 + 2] = Math.min(1, base.b * m);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/* ── the pagodas ──────────────────────────────────────────────────── */

/**
 * A square pagoda roof, seen mostly from above: four clean faces that
 * sweep down from the ridge and flatten toward the eave, the eave's
 * corners turned up a little. Courses of tile from eave to ridge, every
 * other one a shade lighter, and a pale line down each of the four hips.
 * Sitting on y 0, its middle on the axis.
 */
export function pagodaRoof(half: number, height: number, lift: number, courses: number, tile: string, hip: string): THREE.BufferGeometry {
  const base = new THREE.Color(tile);
  const lite = new THREE.Color(hip);
  const rows = courses * 2;
  /** The height of the roof `t` of the way in from the eave (0) to the ridge (1), `c` of the way from mid-edge (0) to a corner (1). */
  const at = (t: number, c: number) => height * Math.pow(t, 1.7) + lift * Math.pow(1 - t, 3) * c * c;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const N = 4; // slices from the middle of an edge to its corner
  for (let face = 0; face < 4; face++) {
    const [ux, uz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][face];
    const [vx, vz] = [-uz, ux];
    const corner = (t: number, s: number): V3 => {
      // `s` runs -1 to 1 along the edge; the face narrows to nothing at the ridge.
      const k = 1 - t * 0.94;
      return [(ux + vx * s) * half * k, at(t, Math.abs(s)), (uz + vz * s) * half * k];
    };
    for (let r = 0; r < rows; r++) {
      const [t0, t1] = [r / rows, (r + 1) / rows];
      const m = 0.86 + (r % 2) * 0.16 + (r / rows) * 0.12;
      for (let k = -N; k < N; k++) {
        const [s0, s1] = [k / N, (k + 1) / N];
        const quad = [corner(t0, s0), corner(t0, s1), corner(t1, s1), corner(t1, s0)];
        for (const v of [quad[0], quad[2], quad[1], quad[0], quad[3], quad[2]]) pos.push(...v);
        c.copy(base).multiplyScalar(m);
        // The hip: the last slice before each corner.
        if (k === -N || k === N - 1) c.lerp(lite, 0.75);
        for (let i = 0; i < 6; i++) col.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}

/** A roof's underside: a flat square, its corners turned up with the eave, the colour of dark wood. */
function soffit(half: number, lift: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const p: V3[] = [[-half, lift, -half], [0, 0, -half], [half, lift, -half], [half, 0, 0], [half, lift, half], [0, 0, half], [-half, lift, half], [-half, 0, 0], [0, 0, 0]];
  const pos: number[] = [];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    // Facing down.
    pos.push(...p[8], ...p[j], ...p[i]);
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** One of the two pagodas on the far corners, its left- or right-hand version by where it stands. */
export function PagodaCorner({ theme }: { theme: ArenaTheme }) {
  const ref = useRef<THREE.Group>(null);
  const [left, setLeft] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return <group ref={ref}>{left !== null && <Pagoda theme={theme} left={left} />}</group>;
}

function Pagoda({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const out = left ? -1 : 1;
  const roof1 = useBuilt(() => pagodaRoof(0.5, 0.2, 0.07, 3, theme.tower.roof, '#d8ac52'), [theme.tower.roof]);
  const roof2 = useBuilt(() => pagodaRoof(0.36, 0.19, 0.055, 3, theme.tower.roof, '#d8ac52'), [theme.tower.roof]);
  const under1 = useBuilt(() => soffit(0.5, 0.07));
  const under2 = useBuilt(() => soffit(0.36, 0.055));
  const body = useBuilt(
    () =>
      fuse([
        // The plinth, and the lower storey: four red pillars round a lacquered core, a gold band under the eave.
        { g: box(0.62, 0.1, 0.62), p: [0, 0.05, 0], c: '#cdb27a' },
        { g: box(0.5, 0.03, 0.5), p: [0, 0.115, 0], c: '#9a8a6a' },
        { g: box(0.4, 0.36, 0.4), p: [0, 0.31, 0], c: theme.tower.body },
        { g: box(0.44, 0.03, 0.44), p: [0, 0.495, 0], c: GOLD[0] },
        // The upper storey.
        { g: box(0.3, 0.05, 0.3), p: [0, 0.78, 0], c: '#7a2a28' },
        { g: box(0.24, 0.22, 0.24), p: [0, 0.915, 0], c: theme.tower.body },
        { g: box(0.28, 0.025, 0.28), p: [0, 1.03, 0], c: GOLD[0] },
        // The finial: a pole, three rings, a point.
        { g: cyl(0.018, 0.022, 0.34, 6), p: [0, 1.4, 0], c: GOLD[2] },
        { g: new THREE.TorusGeometry(0.052, 0.014, 5, 10), p: [0, 1.3, 0], r: [Math.PI / 2, 0, 0], c: GOLD[0] },
        { g: new THREE.TorusGeometry(0.042, 0.012, 5, 10), p: [0, 1.38, 0], r: [Math.PI / 2, 0, 0], c: GOLD[1] },
        { g: new THREE.TorusGeometry(0.032, 0.011, 5, 10), p: [0, 1.45, 0], r: [Math.PI / 2, 0, 0], c: GOLD[0] },
        { g: new THREE.ConeGeometry(0.026, 0.1, 6), p: [0, 1.62, 0], c: GOLD[1] },
        // The pillars, at the corners of the lower storey, a little proud.
        ...([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz]): Part => ({ g: cyl(0.032, 0.036, 0.36, 8), p: [sx * 0.2, 0.31, sz * 0.2], c: LACQUER[0] })),
        ...([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz]): Part => ({ g: cyl(0.026, 0.03, 0.22, 8), p: [sx * 0.12, 0.915, sz * 0.12], c: LACQUER[0] })),
      ]),
    [theme.tower.body],
  );
  // The little lit windows in each side of the lower storey, and the tassels hung from the eave corners.
  const lit = useMemo<Placement[]>(() => {
    const items: Placement[] = [];
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      items.push({
        position: [Math.sin(a) * 0.203, 0.32, Math.cos(a) * 0.203],
        rotation: [0, a, 0],
        scale: [0.15, 0.2, 0.01],
      });
      items.push({
        position: [Math.sin(a) * 0.123, 0.92, Math.cos(a) * 0.123],
        rotation: [0, a, 0],
        scale: [0.1, 0.12, 0.01],
      });
    }
    return items;
  }, []);
  return (
    <group position={[-out * 0.25, WH, 0.25]} rotation={[0, left ? 0.12 : -0.18, 0]}>
      <mesh geometry={body}>
        <meshStandardMaterial vertexColors roughness={0.45} />
      </mesh>
      <Instanced items={lit}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffd48a" toneMapped={false} />
      </Instanced>
      <mesh geometry={under1} position={[0, 0.5, 0]}>
        <meshStandardMaterial color="#4a3228" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={roof1} position={[0, 0.5, 0]}>
        <meshStandardMaterial vertexColors roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={under2} position={[0, 1.04, 0]}>
        <meshStandardMaterial color="#4a3228" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={roof2} position={[0, 1.04, 0]}>
        <meshStandardMaterial vertexColors roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ── the lotus ────────────────────────────────────────────────────── */

/** A lily pad lying flat: a round leaf with a notch cut to its middle, paler at the heart than at the rim. */
function padGeometry(r: number, turn: number, heart: string, rim: string): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, 22, turn + 0.22, Math.PI * 2 - 0.44);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const a = new THREE.Color(heart);
  const b = new THREE.Color(rim);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const d = Math.hypot(pos.getX(i), pos.getZ(i)) / r;
    // Every other point of the rim is a shade lighter: the veins, running out from the heart.
    const c = d < 0.5 ? a : i % 2 ? b : b.clone().lerp(a, 0.45);
    c.toArray(colors, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** A petal: a long pointed leaf lying along +z from the origin, cupped a little. */
function petalGeometry(len: number, wide: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 7, 5);
  g.scale(wide / 2, wide * 0.16, len / 2);
  g.translate(0, 0, len / 2);
  return g;
}

/**
 * A lotus plant: three leaves on the water with their shadows under
 * them, an open blossom standing over the big one (two rings of pink
 * petals round a yellow seed head), and a bud on a stalk beside it.
 */
export function LotusBloom({ seed = 0, out = 1 }: { seed?: number; out?: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const pads = lotusPads(seed, out);
    pads.forEach((pad, i) => {
      const tone = PAD[Math.floor(jit(seed + i, 11) * PAD.length)];
      const heart = `#${new THREE.Color(tone).lerp(new THREE.Color('#b9d98a'), 0.45).getHexString()}`;
      // The shadow it lays on the water, down-light of it.
      parts.push({ g: new THREE.CircleGeometry(pad.r * 1.04, 18).rotateX(-Math.PI / 2), p: [pad.x - 0.035, PAD_Y - 0.012, pad.z - 0.03], c: '#1f4d52' });
      parts.push({ g: padGeometry(pad.r, pad.turn, heart, tone), p: [pad.x, PAD_Y + i * 0.002, pad.z] });
    });
    // The blossom, a hand above the big leaf.
    const [bx, bz] = [pads[0].x + (jit(seed, 21) - 0.5) * 0.08, pads[0].z + (jit(seed, 22) - 0.5) * 0.08];
    const by = 0.07;
    const spin = jit(seed, 23) * 6;
    parts.push({ g: cyl(0.014, 0.018, by - PAD_Y, 5), p: [bx, (by + PAD_Y) / 2, bz], c: '#5f8a48' });
    for (let k = 0; k < 9; k++) {
      const a = spin + (k / 9) * Math.PI * 2;
      parts.push({ g: petalGeometry(0.19, 0.085), p: [bx, by, bz], r: [-0.22, a, 0], c: PETAL[k % 2 ? 2 : 0] });
    }
    for (let k = 0; k < 6; k++) {
      const a = spin + 0.35 + (k / 6) * Math.PI * 2;
      parts.push({ g: petalGeometry(0.125, 0.07), p: [bx, by + 0.02, bz], r: [-0.75, a, 0], c: PETAL[k % 2 ? 1 : 3] });
    }
    parts.push({ g: cyl(0.04, 0.03, 0.04, 9), p: [bx, by + 0.045, bz], c: '#f2cf58' });
    parts.push({ g: cyl(0.03, 0.03, 0.006, 9), p: [bx, by + 0.068, bz], c: '#d9a93a' });
    // The bud: a stalk leaning out over the water, a pink point on a green cup.
    const ba = jit(seed, 24) * 6.28;
    const [ux, uz] = [bx + Math.cos(ba) * 0.2, bz + Math.sin(ba) * 0.2];
    parts.push(rod([ux, PAD_Y, uz], [ux + Math.cos(ba) * 0.05, 0.2, uz + Math.sin(ba) * 0.05], 0.011, '#5f8a48', 5));
    parts.push({ g: ball(0.04, 8, 6), p: [ux + Math.cos(ba) * 0.05, 0.22, uz + Math.sin(ba) * 0.05], s: [1, 1.5, 1], c: PETAL[3] });
    parts.push({ g: ball(0.036, 8, 5), p: [ux + Math.cos(ba) * 0.05, 0.19, uz + Math.sin(ba) * 0.05], s: [1, 0.7, 1], c: '#6a9a50' });
    return fuse(parts);
  }, [seed, out]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.6} />
    </mesh>
  );
}

/* ── the lanterns ─────────────────────────────────────────────────── */

/** How high a paper lantern on a mooring post hangs, and how far out from the post, before the prop's scale. */
export const POST_LANTERN = { y: 0.52, z: 0.2 } as const;
/** How high the window of a stone lantern is. */
export const STONE_LANTERN_Y = 0.5;

/**
 * A paper lantern on a mooring post: a weathered post standing out of
 * the water with a rope round it, a short arm, and a big ribbed lantern
 * hung from the arm with a gold cap, a gold foot and a tassel.
 */
export function PaperLantern({ seed = 0 }: { seed?: number }) {
  const lean = (jit(seed, 1) - 0.5) * 0.1;
  const post = useBuilt(() => {
    const { y, z } = POST_LANTERN;
    return fuse([
      { g: cyl(0.05, 0.062, 0.98, 9), p: [0, 0.37, 0], r: [0, 0, lean], c: WOOD[0] },
      { g: cyl(0.056, 0.056, 0.02, 9), p: [0, 0.865, 0], r: [0, 0, lean], c: '#8a6a52' },
      // The rope, three turns of it, and where the water has darkened the foot.
      { g: new THREE.TorusGeometry(0.058, 0.014, 5, 10), p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0], c: '#cdb98a' },
      { g: new THREE.TorusGeometry(0.058, 0.014, 5, 10), p: [0, 0.33, 0], r: [Math.PI / 2 + 0.08, 0, 0], c: '#d8c698' },
      { g: new THREE.TorusGeometry(0.058, 0.014, 5, 10), p: [0, 0.36, 0], r: [Math.PI / 2, 0, 0.06], c: '#c4ae7e' },
      { g: cyl(0.066, 0.07, 0.1, 9), p: [0, -0.02, 0], c: '#3f2c24' },
      // The arm, and the bracket under it.
      rod([0, 0.8, -0.04], [0, 0.82, z + 0.03], 0.02, LACQUER[0], 6),
      rod([0, 0.62, 0.03], [0, 0.8, z * 0.6], 0.012, LACQUER[2], 5),
      // The cord, the cap, the foot and the tassel of the lantern.
      { g: cyl(0.006, 0.006, 0.1, 4), p: [0, y + 0.24, z], c: GOLD[2] },
      { g: cyl(0.07, 0.085, 0.035, 10), p: [0, y + 0.185, z], c: GOLD[0] },
      { g: cyl(0.03, 0.03, 0.02, 8), p: [0, y + 0.21, z], c: GOLD[1] },
      { g: cyl(0.085, 0.07, 0.03, 10), p: [0, y - 0.185, z], c: GOLD[0] },
      { g: cyl(0.008, 0.008, 0.12, 4), p: [0, y - 0.26, z], c: '#c8463a' },
      { g: cyl(0.02, 0.008, 0.07, 6), p: [0, y - 0.34, z], c: '#c8463a' },
    ]);
  }, [lean]);
  const paper = useBuilt(() => paperLanternGeometry(0.17, 0.17));
  return (
    <group>
      <mesh geometry={post}>
        <meshStandardMaterial vertexColors roughness={0.75} />
      </mesh>
      <mesh geometry={paper} position={[0, POST_LANTERN.y, POST_LANTERN.z]}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * A stone lantern on a rock in the water: a mossy boulder, a foot, a
 * short shaft, a table, the lamp house with a lit paper window in each
 * face, a wide six-sided roof with its corners turned up, and a bud on
 * top. Moss on the roof on the side away from the light.
 */
export function RockLantern({ seed = 0 }: { seed?: number }) {
  const stone = useBuilt(() => {
    const tint = STONE[Math.floor(jit(seed, 1) * STONE.length)];
    const dark = STONE[3];
    const roof = new THREE.ConeGeometry(0.25, 0.13, 6);
    tone(roof, (x, y, z) => (y > 0.03 ? 1.12 : 0.9 + (jit(Math.round(x * 40), Math.round(z * 40)) - 0.5) * 0.1), dark);
    return fuse([
      // The boulder, most of it under water, and two smaller stones against it.
      { g: new THREE.IcosahedronGeometry(0.21, 1), p: [0, -0.03, 0], s: [1, 0.55, 0.9], r: [0, seed, 0], c: '#8e9086', flat: true },
      { g: new THREE.IcosahedronGeometry(0.09, 0), p: [0.17, -0.06, 0.1], s: [1, 0.6, 1], c: '#7c8078', flat: true },
      { g: new THREE.IcosahedronGeometry(0.07, 0), p: [-0.16, -0.06, -0.11], s: [1, 0.6, 1], c: '#9a9c90', flat: true },
      { g: ball(0.1, 7, 5), p: [-0.07, 0.045, 0.07], s: [1, 0.3, 0.8], c: MOSS[1] },
      // The lantern.
      { g: cyl(0.1, 0.13, 0.07, 6), p: [0, 0.11, 0], c: dark },
      { g: cyl(0.05, 0.06, 0.22, 8), p: [0, 0.25, 0], c: tint },
      { g: cyl(0.13, 0.09, 0.05, 6), p: [0, 0.385, 0], c: tint },
      { g: cyl(0.085, 0.085, 0.17, 6), p: [0, STONE_LANTERN_Y, 0], c: dark },
      { g: cyl(0.27, 0.27, 0.02, 6), p: [0, 0.59, 0], c: dark },
      { g: roof, p: [0, 0.665, 0] },
      { g: ball(0.045, 8, 6), p: [0, 0.75, 0], s: [1, 1.25, 1], c: tint },
      { g: ball(0.09, 7, 5), p: [-0.1, 0.645, -0.07], s: [1, 0.22, 0.75], c: MOSS[0] },
    ]);
  }, [seed]);
  const lit = useMemo<Placement[]>(() => {
    const items: Placement[] = [];
    for (let k = 0; k < 6; k += 1) {
      const a = (k * Math.PI) / 3 + Math.PI / 6;
      items.push({ position: [Math.sin(a) * 0.076, STONE_LANTERN_Y, Math.cos(a) * 0.076], rotation: [0, a, 0], scale: [0.06, 0.11, 0.008] });
    }
    return items;
  }, []);
  return (
    <group rotation={[0, jit(seed, 2) * 1.2, 0]}>
      <mesh geometry={stone}>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <Instanced items={lit}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffd890" toneMapped={false} />
      </Instanced>
    </group>
  );
}

/* ── the willow ───────────────────────────────────────────────────── */

const WILLOW_TOP = new THREE.Color('#c3dc7c');
const WILLOW_MID = new THREE.Color('#8dbb54');
const WILLOW_LOW = new THREE.Color('#5b943f');
const WILLOW_STEM = new THREE.Color('#8a9648');

/**
 * The willow's leaf: every frond a thin stem with a pair of narrow
 * leaves at each joint, all of it flat pieces in one geometry with its
 * colours on the vertices (drawn double-sided). `limbs` are the boughs
 * the fronds hang from: [x, y, z, which way it runs].
 *
 * A frond leaves its bough, runs outward a hand's width while it rises a
 * little, and then falls almost straight down, the outer ones all the
 * way to the water: that fall is what makes the tree a WEEPING willow
 * and not a bush. The leaf is pale and yellow where the light gets it at
 * the top and deep green low down and underneath.
 */
function willowLeaf(seed: number, limbs: readonly (readonly [number, number, number, number, number])[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const tri = (a: V3, b: V3, d: V3) => {
    pos.push(...a, ...b, ...d);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  const NODES = 8;
  limbs.forEach(([lx, ly, lz, la, outer], li) => {
    const fronds = outer > 0.5 ? 5 : 3;
    for (let f = 0; f < fronds; f++) {
      const q = seed + li * 17.3 + f * 5.9;
      const sa = la + (jit(q, 1) - 0.5) * 1.5;
      const [dx, dz] = [Math.cos(sa), Math.sin(sa)];
      const [px, pz] = [-dz, dx];
      const run = (outer > 0.5 ? 0.26 : 0.12) + jit(q, 2) * 0.26;
      // Where it ends: the outer fronds trail in the water, the inner ones stop short.
      const end = outer > 0.5 ? 0.03 + jit(q, 3) * 0.16 : 0.2 + jit(q, 3) * 0.4;
      const fall = ly - end;
      const curl = (jit(q, 4) - 0.5) * 0.1;
      const tint = 0.9 + jit(q, 5) * 0.2;
      const at = (j: number): V3 => {
        const t = j / NODES;
        const out = run * (1 - Math.pow(1 - t, 2.4));
        const side = curl * Math.sin(t * 3.1);
        return [lx + dx * out + px * side, ly + 0.06 * Math.sin(Math.PI * Math.min(1, t * 3)) - fall * Math.pow(t, 1.5), lz + dz * out + pz * side];
      };
      // A leaf faces outward and up, so it shows from above and from the side the fronds hang on.
      const face = new THREE.Vector3(dx * 0.6, 0.8, dz * 0.6).normalize();
      const dir = new THREE.Vector3();
      const wide = new THREE.Vector3();
      for (let j = 0; j < NODES; j++) {
        const a = at(j);
        const b = at(j + 1);
        // The stem: a thin ribbon from joint to joint.
        c.copy(WILLOW_STEM).multiplyScalar(tint);
        const w = 0.006;
        tri([a[0] - px * w, a[1], a[2] - pz * w], [a[0] + px * w, a[1], a[2] + pz * w], [b[0] + px * w, b[1], b[2] + pz * w]);
        tri([a[0] - px * w, a[1], a[2] - pz * w], [b[0] + px * w, b[1], b[2] + pz * w], [b[0] - px * w, b[1], b[2] - pz * w]);
        // Two leaves at the joint, one to each side, pointing on down the frond.
        for (const s of [-1, 1]) {
          const lq = q + j * 3.3 + s;
          const len = 0.14 + jit(lq, 6) * 0.07;
          dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().multiplyScalar(0.85);
          dir.x += px * s * (0.4 + jit(lq, 7) * 0.3) + dx * 0.15;
          dir.z += pz * s * (0.4 + jit(lq, 7) * 0.3) + dz * 0.15;
          dir.normalize();
          wide.crossVectors(dir, face).normalize().multiplyScalar(0.026 + jit(lq, 8) * 0.012);
          const tip: V3 = [b[0] + dir.x * len, b[1] + dir.y * len, b[2] + dir.z * len];
          const m1: V3 = [b[0] + dir.x * len * 0.42 + wide.x, b[1] + dir.y * len * 0.42 + wide.y, b[2] + dir.z * len * 0.42 + wide.z];
          const m2: V3 = [b[0] + dir.x * len * 0.42 - wide.x, b[1] + dir.y * len * 0.42 - wide.y, b[2] + dir.z * len * 0.42 - wide.z];
          // Pale at the top of the tree, deep green by the water.
          const h = Math.min(1, Math.max(0, b[1] / 1.25));
          if (h > 0.55) c.copy(WILLOW_MID).lerp(WILLOW_TOP, (h - 0.55) / 0.45);
          else c.copy(WILLOW_LOW).lerp(WILLOW_MID, h / 0.55);
          c.multiplyScalar(tint * (0.92 + jit(lq, 9) * 0.16));
          tri(b, m1, tip);
          tri(b, tip, m2);
        }
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  return g;
}

/**
 * The willow at the far corner: a leaning trunk on a little island,
 * forking into boughs that arch up and out, and from every bough fronds
 * of narrow leaf that fall to the water all the way round, so the tree
 * is a green fountain with its trunk and boughs showing through the
 * top. (The first one was sixteen spokes of thick green rod with a ball
 * on top: "a drooping green mop".) One draw call.
 */
export function WillowTree({ seed = 0 }: { seed?: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const bark = ['#6a5240', '#75594a', '#5f4a3a'];
    // The island it stands on, and a root or two.
    parts.push({ g: cyl(0.42, 0.5, 0.1, 12), p: [0, -0.04, 0], c: '#6f8f4e' });
    parts.push({ g: cyl(0.3, 0.4, 0.05, 11), p: [0.03, 0.02, 0.02], c: '#84a85a' });
    parts.push(rod([0, 0.02, 0], [0.2, 0.0, 0.1], 0.045, bark[2], 6));
    parts.push(rod([0, 0.02, 0], [-0.16, 0.0, -0.12], 0.04, bark[2], 6));
    // The trunk, in three leaning lengths, thick at the foot.
    const head: V3 = [0.1, 0.9, 0.06];
    parts.push(rod([0, 0, 0], [0.07, 0.4, -0.02], 0.11, bark[0], 8));
    parts.push(rod([0.07, 0.4, -0.02], [0.02, 0.7, 0.05], 0.09, bark[1], 8));
    parts.push(rod([0.02, 0.7, 0.05], head, 0.075, bark[0], 8));
    // The boughs: each arches up and out, and the fronds hang from along it and from its end.
    const limbs: [number, number, number, number, number][] = [];
    const boughs = 8;
    for (let i = 0; i < boughs; i++) {
      const a = (i / boughs) * Math.PI * 2 + (jit(seed + i, 1) - 0.5) * 0.5;
      const reach = 0.5 + jit(seed + i, 2) * 0.24;
      const rise = 0.26 + jit(seed + i, 3) * 0.12;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const elbow: V3 = [head[0] + cx * reach * 0.55, head[1] + rise, head[2] + cz * reach * 0.55];
      const tip: V3 = [head[0] + cx * reach, head[1] + rise * 0.8, head[2] + cz * reach];
      parts.push(rod(head, elbow, 0.04, bark[i % 3], 6));
      parts.push(rod(elbow, tip, 0.026, bark[(i + 1) % 3], 5));
      for (let k = 0; k < 5; k++) {
        const t = k / 4;
        const from = t < 0.5 ? head : elbow;
        const to = t < 0.5 ? elbow : tip;
        const u = t < 0.5 ? 0.4 + t * 1.2 : (t - 0.5) * 2;
        limbs.push([from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u + 0.02, from[2] + (to[2] - from[2]) * u, a + (jit(seed + i * 7 + k, 4) - 0.5) * 0.9, t > 0.6 ? 1 : 0]);
      }
    }
    // The top of the tree: short fronds from the head itself, every way.
    for (let k = 0; k < 6; k++) limbs.push([head[0], head[1] + 0.3, head[2], (k / 6) * Math.PI * 2 + 0.4, 0]);
    // Under the leaf, the dark of the inside of the tree.
    parts.push({ g: ball(0.3, 9, 6), p: [head[0], head[1] + 0.12, head[2]], s: [1, 0.55, 1], c: '#5a8a3e' });
    parts.push({ g: willowLeaf(seed, limbs), flat: true });
    return fuse(parts);
  }, [seed]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.8} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the moon gates ───────────────────────────────────────────────── */

/**
 * The retreat's moon gate, on each of the two posts: a little plastered
 * garden wall with a round opening clean through it, the opening rimmed
 * in red lacquer and gold studs, a ridge of blue-grey tiles along its
 * top and a red sill at its foot. Tipped back so the round shows from
 * above, and you look THROUGH it at the landing: the first one had a
 * glowing paper disc in the ring, and a red ring round a pale disc is a
 * drum. Small and flat: these are the two things nearest the camera.
 */
export function MoonGateShelter({ theme }: { theme: ArenaTheme }) {
  // Which post this is: the gate is carried on an arm toward the middle, because an iPhone 15 shows nothing this high past the post itself.
  const ref = useRef<THREE.Group>(null);
  const [side, setSide] = useState(0);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setSide(parent && parent.position.x < 0 ? -1 : 1);
  }, []);
  const gate = useBuilt(() => {
    const [w, h, r] = [0.33, 0.3, 0.21];
    const wall = new THREE.Shape();
    wall.moveTo(-w, -h);
    wall.lineTo(w, -h);
    wall.lineTo(w, h);
    wall.lineTo(-w, h);
    wall.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, r, 0, Math.PI * 2, true);
    wall.holes.push(hole);
    const plate = new THREE.ExtrudeGeometry(wall, { depth: 0.05, bevelEnabled: false, curveSegments: 22 });
    plate.translate(0, 0, -0.025);
    const parts: Part[] = [
      { g: plate, c: '#efe1c4' },
      // The rim of the opening, proud of the wall on the side that shows.
      { g: new THREE.TorusGeometry(r + 0.012, 0.034, 8, 28), p: [0, 0, 0.02], c: LACQUER[0] },
      // The sill, and the two red posts the wall stands between.
      { g: box(w * 2 + 0.06, 0.05, 0.1), p: [0, -h - 0.02, 0], c: LACQUER[2] },
      { g: box(0.05, h * 2, 0.08), p: [-w, 0, 0], c: LACQUER[1] },
      { g: box(0.05, h * 2, 0.08), p: [w, 0, 0], c: LACQUER[1] },
      // The ridge of tiles along the top, its ends turned up.
      { g: box(w * 2 + 0.1, 0.045, 0.15), p: [0, h + 0.022, 0], c: TILE[0] },
      { g: box(w * 2 + 0.02, 0.03, 0.06), p: [0, h + 0.058, 0], c: TILE[2] },
      { g: box(0.07, 0.035, 0.15), p: [-w - 0.06, h + 0.04, 0], r: [0, 0, -0.5], c: TILE[1] },
      { g: box(0.07, 0.035, 0.15), p: [w + 0.06, h + 0.04, 0], r: [0, 0, 0.5], c: TILE[1] },
    ];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3;
      parts.push({ g: ball(0.017, 6, 5), p: [Math.cos(a) * (r + 0.012), Math.sin(a) * (r + 0.012), 0.055], c: GOLD[1] });
    }
    return fuse(parts);
  });
  return (
    <group ref={ref}>
      {/* A short bracket from the post to the gate's nearest corner: never under the opening, where it showed as the hand of a clock. */}
      <mesh position={[-side * 0.04, 1.37, 0.06]} rotation={[0, side * 0.6, Math.PI / 2]}>
        <cylinderGeometry args={[0.024, 0.024, 0.2, 6]} />
        <meshStandardMaterial color={theme.retreat.post} roughness={0.7} />
      </mesh>
      <mesh geometry={gate} position={[-side * 0.4, 1.42, 0.36]} rotation={[-1.15, 0, 0]}>
        <meshStandardMaterial vertexColors roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ── the pond round the deck ──────────────────────────────────────── */

/** The landing at the near end: where its far edge is, how far it runs, and how wide. */
const LANDING = { z0: OUT_Z, z1: 9.4, half: 4.7, top: -0.004 } as const;
const BOARDS = ['#8f6f54', '#84654b', '#9a7a5c', '#7b5d45', '#8a6a4e'];

/** How far back the pier the jail stands on reaches, behind the far wall. */
const PIER_Z = 6.92;

/** The band of shadow and lapping light where the water meets the deck: dark against the wood, a pale line a little way out. */
function shoreTexture(): THREE.Texture {
  return cachedTexture('lotuspond:shore2', () => {
    // Across the band (x): the shadow against the wood, then two lines of lapping light. Along it (y, repeating):
    // the lines wander in and out and come and go, so the water's edge is not a ruled outline of the deck.
    const n = 64;
    const m = 128;
    const data = new Uint8Array(n * m * 4);
    for (let y = 0; y < m; y++) {
      const v = (y / m) * Math.PI * 2;
      const drift = 0.05 * Math.sin(v) + 0.025 * Math.sin(v * 3 + 1.3);
      const come = 0.55 + 0.45 * Math.sin(v * 2 + 2.1);
      const go = 0.5 + 0.5 * Math.sin(v * 3 + 0.4);
      for (let x = 0; x < n; x++) {
        const t = x / (n - 1);
        const shadow = Math.pow(Math.max(0, 1 - t * 1.25), 1.6) * 0.72;
        const lap = Math.max(0, 1 - Math.abs(t - 0.46 - drift) / 0.09) * 0.4 * come + Math.max(0, 1 - Math.abs(t - 0.72 + drift) / 0.06) * 0.2 * go;
        const a = Math.max(shadow, lap);
        const k = lap > shadow ? 1 : 0;
        const i = (y * n + x) * 4;
        data[i] = k ? 214 : 16;
        data[i + 1] = k ? 240 : 52;
        data[i + 2] = k ? 232 : 58;
        data[i + 3] = Math.round(a * 255);
      }
    }
    const tex = new THREE.DataTexture(data, n, m);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

/** The shore band's shape: a strip `w` wide along the water's edge, round the deck and the pier the jail stands on, mitred at the corners. */
function shoreGeometry(w: number): THREE.BufferGeometry {
  const PW = 2.47;
  const PZ = PIER_Z;
  const X = halfW + wallThickness;
  const pts: [number, number][] = [[-LANDING.half, OUT_Z], [-X, OUT_Z], [-X, -OUT_Z], [-PW, -OUT_Z], [-PW, -PZ], [PW, -PZ], [PW, -OUT_Z], [X, -OUT_Z], [X, OUT_Z], [LANDING.half, OUT_Z]];
  const normals: [number, number][] = [[0, -1], [-1, 0], [0, -1], [-1, 0], [0, -1], [1, 0], [0, -1], [1, 0], [0, -1]];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let run = 0;
  pts.forEach(([x, z], i) => {
    const a = normals[Math.max(0, i - 1)];
    const b = normals[Math.min(normals.length - 1, i)];
    const [nx, nz] = i === 0 || i === pts.length - 1 ? a : [a[0] + b[0], a[1] + b[1]];
    pos.push(x, 0, z, x + nx * w, 0, z + nz * w);
    // Along the band the picture repeats every three and a bit units of shore.
    if (i > 0) run += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    uv.push(0, run / 3.3, 1, run / 3.3);
    if (i > 0) {
      const k = i * 2;
      // Wound to face UP: wound the other way the whole band is culled and never drawn (it was, until 13 Dec 2026).
      idx.push(k - 2, k, k - 1, k, k + 1, k - 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const POND_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/*
  Still water at dusk, not a stream: broad slow swells of deeper and
  lighter teal that the bed shows through, and the peach of the sky
  lying on it as short bright streaks, in patches, that slide and
  change. No web of light, which is what moving water over a shallow
  bed has and a pond does not.
*/
const POND_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uSky;
  uniform float uOpacity;
  uniform vec2 uSize;
  uniform vec2 uOrigin;
  uniform vec4 uDeck;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * uSize;
    float t = uTime;
    float swell = 0.5 + 0.25 * sin(p.x * 0.9 + t * 0.25 + sin(p.y * 0.6) * 1.3) + 0.25 * sin(p.y * 1.1 - t * 0.2 + p.x * 0.4);
    vec3 color = mix(uDeep, uShallow, smoothstep(0.15, 0.85, swell));

    // DEPTH: the pond is shallow and clear against the deck, where the
    // bed shows through, and goes down into dark green water away from
    // it. Worked out from where this bit of water is in the world.
    vec2 world = vec2((vUv.x - 0.5) * uSize.x + uOrigin.x, (0.5 - vUv.y) * uSize.y + uOrigin.y);
    float away = length(max(abs(world - uDeck.xy) - uDeck.zw, 0.0));
    float deep = smoothstep(0.3, 2.1, away + 0.35 * (swell - 0.5));
    color = mix(color, uDeep * 0.7, deep * 0.6);

    // The sky lying on it: soft broad dashes of peach, in patches, that
    // slide and change. Broad on purpose: thin ones are hairlines at
    // phone size, and hairlines on a flat colour are scribbles.
    vec2 q = p + 0.16 * vec2(sin(p.y * 1.9 + t * 0.5), sin(p.x * 1.3 - t * 0.4));
    float r1 = sin(q.y * 6.5 + sin(q.x * 1.7 + t * 0.3) * 1.6 + t * 0.6);
    float r2 = sin(q.y * 9.5 - q.x * 1.4 + sin(q.x * 2.3 - t * 0.2) * 1.3 - t * 0.45);
    float dash = 0.5 + 0.5 * sin(q.x * 2.3 + q.y * 0.7 + t * 0.2);
    float glint = smoothstep(0.72, 1.0, r1) * 0.5 + smoothstep(0.8, 1.0, r2) * 0.3;
    glint *= smoothstep(0.4, 0.8, swell) * smoothstep(0.3, 0.75, dash);
    color = mix(color, uSky, glint * 0.36);

    gl_FragColor = vec4(color, min(1.0, uOpacity + deep * 0.3 + glint * 0.2));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The pond's water: one sheet lying over the painted bed, see-through, moving on the shared water clock. */
function PondWater({ size, position }: { size: [number, number]; position: V3 }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: POND_VERTEX,
        fragmentShader: POND_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uShallow: { value: new THREE.Color('#4fa69c') },
          uDeep: { value: new THREE.Color('#174f58') },
          uSky: { value: new THREE.Color('#ffd9c2') },
          uOpacity: { value: 0.46 },
          uSize: { value: new THREE.Vector2(size[0], size[1]) },
          // The middle of the sheet in the world (x, z), and the deck with the jail's pier behind it: its middle and its half size.
          uOrigin: { value: new THREE.Vector2(position[0], position[2]) },
          uDeck: { value: new THREE.Vector4(0, (OUT_Z - PIER_Z) / 2, halfW + wallThickness, (OUT_Z + PIER_Z) / 2) },
        },
        transparent: true,
        depthWrite: false,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [size, position[0], position[2]],
  );
  useEffect(() => {
    LIVE.add(material);
    return () => {
      LIVE.delete(material);
      material.dispose();
    };
  }, [material]);
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} material={material} renderOrder={1}>
      <planeGeometry args={size} />
    </mesh>
  );
}

/** Loose leaves on the water round the deck: [x, z, radius]. Set out by hand, clear of the plants and the lantern posts. */
const LOOSE_PADS: readonly (readonly [number, number, number])[] = [
  [-3.5, -4.75, 0.17], [-3.72, -2.9, 0.14], [-3.3, -0.55, 0.12], [-3.62, 1.7, 0.16], [-3.34, 3.95, 0.13], [-3.6, 4.5, 0.1],
  [3.56, -3.2, 0.15], [3.3, -0.9, 0.11], [3.66, 1.25, 0.16], [3.36, 3.7, 0.14], [3.62, 4.45, 0.1],
  [-3.2, -6.2, 0.16], [-3.75, -7.3, 0.2], [3.3, -5.9, 0.15], [3.9, -6.9, 0.19], [3.2, -7.7, 0.12],
  [-1.2, -7.35, 0.13], [0.2, -8.45, 0.17], [1.6, -7.5, 0.12], [-0.6, -9.3, 0.2], [1.9, -9.5, 0.18], [-3.0, -8.2, 0.14], [3.3, -9.6, 0.2],
];

/**
 * Everything round the deck that is not a prop: the water itself, lying
 * over the painted bed so there is depth under it; the band of shadow
 * and lapping light where it meets the wood; loose lily pads; and the
 * landing at the near end, a jetty of weathered boards laid across, on
 * piles, with a bench beside each moon gate.
 */
export function PondBackdrop() {
  const shore = useBuilt(() => shoreGeometry(0.62));
  const shoreMap = shoreTexture();
  const leaf = useBuilt(() => {
    const g = new THREE.CircleGeometry(1, 18, 0.25, Math.PI * 2 - 0.5);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const disc = useBuilt(() => new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2));
  const { leaves, shadows } = useMemo(() => {
    const leaves: Placement[] = [];
    const shadows: Placement[] = [];
    LOOSE_PADS.forEach(([x, z, r], i) => {
      leaves.push({ position: [x, PAD_Y, z], rotation: [0, jit(i, 31) * 6.28, 0], scale: [r, 1, r], color: PAD[i % PAD.length] });
      shadows.push({ position: [x - 0.03, PAD_Y - 0.012, z - 0.026], scale: [r * 1.05, 1, r * 1.05] });
    });
    return { leaves, shadows };
  }, []);
  const { boards, piles, caps } = useMemo(() => {
    const boards: Placement[] = [];
    const piles: Placement[] = [];
    const caps: Placement[] = [];
    // Boards laid across, each row cut in two or three lengths with the joints never in line.
    const deep = 0.31;
    const rows = Math.ceil((LANDING.z1 - LANDING.z0) / deep);
    for (let row = 0; row < rows; row++) {
      const z = LANDING.z0 + (row + 0.5) * deep;
      let x = -LANDING.half;
      for (let k = 0; x < LANDING.half; k++) {
        const len = Math.min(LANDING.half - x, 3.4 + jit(row, k + 41) * 2.6);
        boards.push({
          position: [x + len / 2, LANDING.top - 0.03 - jit(row + k, 43) * 0.004, z],
          scale: [len - 0.022, 0.06, deep - 0.026],
          color: BOARDS[Math.floor(jit(row * 7 + k, 42) * BOARDS.length)],
        });
        x += len;
      }
    }
    // The piles it stands on, their heads above the boards along its far edge.
    for (const x of [-4.05, -3.0, 3.0, 4.05]) {
      piles.push({ position: [x, 0.02, LANDING.z0 + 0.09], scale: [0.075, 0.34, 0.075], color: WOOD[Math.abs(Math.round(x * 3)) % 3] });
      caps.push({ position: [x, 0.2, LANDING.z0 + 0.09], scale: [0.085, 0.022, 0.085] });
    }
    return { boards, piles, caps };
  }, []);
  const bench = useBuilt(() =>
    fuse([
      // Three slats on two trestles, with a low back.
      { g: box(0.66, 0.03, 0.085), p: [0, 0.2, -0.095], c: LACQUER[0] },
      { g: box(0.66, 0.03, 0.085), p: [0, 0.2, 0], c: LACQUER[1] },
      { g: box(0.66, 0.03, 0.085), p: [0, 0.2, 0.095], c: LACQUER[0] },
      { g: box(0.05, 0.19, 0.3), p: [-0.25, 0.095, 0], c: LACQUER[2] },
      { g: box(0.05, 0.19, 0.3), p: [0.25, 0.095, 0], c: LACQUER[2] },
      { g: box(0.7, 0.035, 0.035), p: [0, 0.34, -0.15], c: GOLD[2] },
      { g: box(0.035, 0.34, 0.035), p: [-0.3, 0.17, -0.15], c: LACQUER[2] },
      { g: box(0.035, 0.34, 0.035), p: [0.3, 0.17, -0.15], c: LACQUER[2] },
    ]),
  );
  // What the shared pieces on a wooden jetty lack: a gold plate and a lotus bud on each near corner post, like every
  // post of the rail, and gold hoops round the tub the retreat's pool is. One draw call.
  const trim = useBuilt(() => {
    const parts: Part[] = [];
    const top = WH + 0.25;
    for (const sx of [-1, 1]) {
      parts.push({ g: box(0.47, 0.016, 0.47), p: [sx * CX, top + 0.006, CZ], c: GOLD[2] });
      parts.push({ g: box(0.4, 0.016, 0.4), p: [sx * CX, top + 0.012, CZ], c: LACQUER[1] });
      parts.push({ g: cyl(0.105, 0.12, 0.04, 10), p: [sx * CX, top + 0.035, CZ], c: GOLD[2] });
      parts.push({ g: ball(0.085, 10, 7), p: [sx * CX, top + 0.105, CZ], s: [1, 0.9, 1], c: GOLD[1] });
      parts.push({ g: new THREE.ConeGeometry(0.062, 0.18, 8), p: [sx * CX, top + 0.25, CZ], c: GOLD[0] });
    }
    const [px, pz] = RETREAT_POOL;
    for (const [r, y] of [[RETREAT_POOL_RADIUS + 0.185, 0.182], [RETREAT_POOL_RADIUS + 0.235, 0.04]] as const) {
      parts.push({ g: new THREE.TorusGeometry(r, 0.02, 6, 40), p: [px, y, pz], r: [Math.PI / 2, 0, 0], c: GOLD[0] });
    }
    return fuse(parts);
  });
  const depth = LANDING.z0 + 20;
  const size = useMemo<[number, number]>(() => [22, depth], [depth]);
  return (
    <group>
      <PondWater size={size} position={[0, POND_SURFACE, LANDING.z0 + 0.3 - depth / 2]} />
      <mesh geometry={shore} position={[0, POND_SURFACE + 0.006, 0]} renderOrder={2}>
        <meshBasicMaterial map={shoreMap} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <Instanced items={shadows}>
        <primitive object={disc} attach="geometry" />
        <meshBasicMaterial color="#1f4d52" />
      </Instanced>
      <Instanced items={leaves}>
        <primitive object={leaf} attach="geometry" />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </Instanced>
      <Instanced items={boards}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.85} />
      </Instanced>
      <Instanced items={piles}>
        <cylinderGeometry args={[1, 1.1, 1, 9]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </Instanced>
      <Instanced items={caps}>
        <cylinderGeometry args={[1, 1, 1, 9]} />
        <meshStandardMaterial color="#b89a72" roughness={0.7} />
      </Instanced>
      <mesh geometry={trim}>
        <meshStandardMaterial vertexColors roughness={0.35} metalness={0.2} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={bench} position={[s * 2.1, LANDING.top, OUT_Z + 0.43]} rotation={[0, s * 0.06, 0]}>
          <meshStandardMaterial vertexColors roughness={0.45} />
        </mesh>
      ))}
    </group>
  );
}

/** Where every lamp on the board is, for the light the life lays round them: [x, y, z, size]. */
export function lampSpots(theme: ArenaTheme): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const p of theme.props) {
    const s = p.scale ?? 1;
    if (p.kind === 'paperLantern') out.push([p.x, POST_LANTERN.y * s, p.z + POST_LANTERN.z * s, 1.0 * s]);
    if (p.kind === 'rockLantern') out.push([p.x, STONE_LANTERN_Y * s, p.z, 0.7 * s]);
  }
  for (const [w, i] of HANGING) {
    const [x, y, z] = on(RUNS[w], POSTS[w][i], wallThickness / 2 + 0.2, WH + 0.34);
    out.push([x, y - 0.13, z, 0.55]);
  }
  return out;
}
