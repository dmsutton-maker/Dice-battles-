import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TUNING } from '../game/tuning';
import { Instanced, Placement } from './Instanced';
import { jit } from './lotusPlace';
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
/** The pond lies a little below the tray's own zero (ThemedArena.tsx). */
export const WATER = -0.12;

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
function tone(g: THREE.BufferGeometry, pick: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) colors.fill(pick(pos.getX(i), pos.getY(i), pos.getZ(i)), i * 3, i * 3 + 3);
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
  const lanterns = useMemo(() => {
    const out: { p: V3; yaw: number }[] = [];
    for (const [w, i] of HANGING) {
      const run = RUNS[w];
      const at = on(run, POSTS[w][i], wallThickness / 2 + 0.2, WH + 0.34);
      out.push({ p: at, yaw: Math.atan2(run.nx, run.nz) });
    }
    return out;
  }, []);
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
      {lanterns.map((l, i) => (
        <group key={i} position={l.p} rotation={[0, l.yaw, 0]}>
          <HangingLantern size={0.9 + jit(i, 5) * 0.25} />
        </group>
      ))}
    </group>
  );
}

/** A small paper lantern on a cord: ribbed, a gold cap and foot, a tassel. */
function HangingLantern({ size = 1 }: { size?: number }) {
  const body = useBuilt(() => paperLanternGeometry(0.085, 0.1));
  return (
    <group scale={size}>
      <mesh position={[0, -0.13, 0]} geometry={body}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <mesh position={[0, -0.015, 0]}>
        <cylinderGeometry args={[0.005, 0.005, 0.03, 4]} />
        <meshStandardMaterial color="#d8ac52" />
      </mesh>
      <mesh position={[0, -0.235, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.07, 4]} />
        <meshStandardMaterial color="#d8ac52" />
      </mesh>
      <mesh position={[0, -0.28, 0]} scale={[1, 1.5, 1]}>
        <sphereGeometry args={[0.014, 6, 5]} />
        <meshStandardMaterial color="#d8ac52" />
      </mesh>
    </group>
  );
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
 * A square hipped roof, its eaves turned up at the corners: rings of
 * tiles from the eave to the ridge, each a shade lighter than the one
 * below it, with the four hips picked out in a paler line. Sitting on
 * y 0, its middle on the axis.
 */
export function pagodaRoof(half: number, height: number, lift: number, courses: number, tile: string, hip: string): THREE.BufferGeometry {
  const base = new THREE.Color(tile);
  const lite = new THREE.Color(hip);
  const ring = (t: number): V3[] => {
    const k = 1 - t;
    const h = half * k;
    const y = height * Math.pow(t, 1.15);
    const l = lift * (1 - t);
    // Corners first, then the middle of each edge, in order round.
    return [
      [-h, y + l, -h], [0, y, -h], [h, y + l, -h], [h, y, 0],
      [h, y + l, h], [0, y, h], [-h, y + l, h], [-h, y, 0],
    ];
  };
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const tri = (a: V3, b: V3, d: V3, m: number, corner: boolean) => {
    for (const v of [a, b, d]) pos.push(...v);
    c.copy(base).multiplyScalar(m);
    if (corner) c.lerp(lite, 0.35);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  for (let k = 0; k < courses; k++) {
    const lo = ring(k / courses);
    const hi = ring((k + 1) / courses);
    const m = 0.82 + (k / courses) * 0.34 + (k % 2) * 0.05;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      // Wound so the face that looks up is the front.
      tri(lo[i], hi[i], lo[j], m, i % 2 === 0);
      tri(lo[j], hi[i], hi[j], m, i % 2 === 0);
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
  const roof1 = useBuilt(() => pagodaRoof(0.5, 0.2, 0.1, 3, theme.tower.roof, '#9aa6bc'), [theme.tower.roof]);
  const roof2 = useBuilt(() => pagodaRoof(0.36, 0.19, 0.085, 3, theme.tower.roof, '#9aa6bc'), [theme.tower.roof]);
  const under1 = useBuilt(() => soffit(0.5, 0.1));
  const under2 = useBuilt(() => soffit(0.36, 0.085));
  const body = useBuilt(
    () =>
      fuse([
        // The plinth, and the lower storey: four red pillars round a lacquered core, a gold band under the eave.
        { g: box(0.62, 0.1, 0.62), p: [0, 0.05, 0], c: theme.wall.cap },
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
    [theme.tower.body, theme.wall.cap],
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
        <meshStandardMaterial vertexColors roughness={0.55} flatShading />
      </mesh>
      <mesh geometry={under2} position={[0, 1.04, 0]}>
        <meshStandardMaterial color="#4a3228" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={roof2} position={[0, 1.04, 0]}>
        <meshStandardMaterial vertexColors roughness={0.55} flatShading />
      </mesh>
    </group>
  );
}

/* ── the rest, in the next pass ───────────────────────────────────── */

export function PaperLantern({ seed = 0 }: { seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.5, 0]}>
      <sphereGeometry args={[0.2, 10, 8]} />
      <meshBasicMaterial color="#e8603c" />
    </mesh>
  );
}
export function LotusBloom({ seed = 0 }: { seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.3, 12]} />
      <meshStandardMaterial color="#5f9a52" />
    </mesh>
  );
}
export function RockLantern({ seed = 0 }: { seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.3, 0]}>
      <boxGeometry args={[0.3, 0.6, 0.3]} />
      <meshStandardMaterial color="#9a9a8c" />
    </mesh>
  );
}
export function WillowTree({ seed = 0 }: { seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.5, 0]}>
      <sphereGeometry args={[0.6, 10, 8]} />
      <meshStandardMaterial color="#8aa860" />
    </mesh>
  );
}
export function MoonGateShelter({ theme }: { theme: ArenaTheme }) {
  return (
    <mesh position={[0, 1.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.3, 0.05, 6, 16]} />
      <meshStandardMaterial color={theme.retreat.canopy} />
    </mesh>
  );
}
export function PondBackdrop() {
  return null;
}
void MOSS;
void STONE;
void TILE;
void PAD;
void PETAL;
void WOOD;
void tone;
void innerDepth;
void rod;
