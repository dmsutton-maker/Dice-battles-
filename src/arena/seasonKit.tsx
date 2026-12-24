import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { track } from './boardLife';
import { ball, box, cone, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { useSceneryTick } from './sceneryClock';

/*
  What the 2027 season boards (Reef & Deep onward, built 24 Dec 2026)
  share, so that each board's own file is about what the place IS and
  not about the plumbing: the four wall runs and evenly spaced spots on
  them, a fused-geometry mesh, which side of the board a piece was put
  on, and `Drifters`, the little life every one of these boards has:
  things going round the lane outside the walls, or rising out of it,
  on the scenery clock, each one a single instance of one draw call.

  Placed from a hash, never the random function, so a board is the same
  every round. A tick allocates nothing.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
export const WH = wallHeight;
export const halfW = innerWidth / 2;
export const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
export const PI = Math.PI;

/** Deterministic 0..1 from a number and a second number. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 5.3391) * 43758.5453;
  return s - Math.floor(s);
}

const tmp = new THREE.Color();
const tmp2 = new THREE.Color();
/** A colour made a little lighter or darker, by a hash of `seed`. */
export function tone(hex: string, seed: number, spread = 0.07): string {
  tmp.set(hex).multiplyScalar(1 + (jit(seed, 3) - 0.5) * 2 * spread);
  return `#${tmp.getHexString()}`;
}
/** A colour part of the way to another. */
export function blend(a: string, b: string, k: number): string {
  tmp.set(a).lerp(tmp2.set(b), k);
  return `#${tmp.getHexString()}`;
}

/** One wall: where it starts, which way it runs and which way is out of the tray. */
export interface Run {
  id: number;
  ax: number;
  az: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  len: number;
  /** Rotation about y that lays a piece's local x along the run. */
  yaw: number;
  long: boolean;
}

export const RUNS: Run[] = [
  { id: 0, ax: -CX, az: -OUT_Z, tx: 0, tz: 1, nx: -1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 1, ax: CX, az: -OUT_Z, tx: 0, tz: 1, nx: 1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 2, ax: -halfW, az: -CZ, tx: 1, tz: 0, nx: 0, nz: -1, len: innerWidth, long: false },
  { id: 3, ax: -halfW, az: CZ, tx: 1, tz: 0, nx: 0, nz: 1, len: innerWidth, long: false },
].map((r) => ({ ...r, yaw: Math.atan2(-r.tz, r.tx) }));

export interface Spot {
  x: number;
  z: number;
  /** Index along the run, the same on the wall opposite. */
  k: number;
  seed: number;
  run: Run;
  /** Out of the tray, so a piece can be set a little outside or inside the middle of the wall top. */
  at: (out: number, y: number) => V3;
}

/** Evenly spaced spots along every run, `pitch` apart. Opposite walls get the same count. */
export function wallSpots(pitch: number, inset = 0.02): Spot[] {
  const out: Spot[] = [];
  for (const run of RUNS) {
    const span = run.len - inset * 2;
    const n = Math.max(1, Math.round(span / pitch));
    for (let k = 0; k < n; k++) {
      const s = inset + ((k + 0.5) * span) / n;
      const x = run.ax + run.tx * s;
      const z = run.az + run.tz * s;
      out.push({ x, z, k, seed: run.id * 1000 + k * 7.13, run, at: (o, y) => [x + run.nx * o, y, z + run.nz * o] });
    }
  }
  return out;
}

export function Fused({ geo, rough = 0.75, metal = 0 }: { geo: THREE.BufferGeometry; rough?: number; metal?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} metalness={metal} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Lit things: no light needed, so a lamp or a window shines on a dark board. */
export function FusedLit({ geo }: { geo: THREE.BufferGeometry }) {
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Which side of the board a piece has been put on, read from the group it is mounted in. */
export function useLeft(): [React.RefObject<THREE.Group | null>, boolean | null] {
  const ref = useRef<THREE.Group | null>(null);
  const [left, setLeft] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return [ref, left];
}

export { ball, box, cone, cyl, fuse, hoop, rod, useBuilt };

/** A prop made of fused parts, drawn at the origin, turned by `rotate`. */
export function Piece({ parts, rough = 0.85, metal = 0, rotate = 0, lit = false }: { parts: () => Part[]; rough?: number; metal?: number; rotate?: number; lit?: boolean }) {
  const geo = useBuilt(() => fuse(parts()), []);
  return <group rotation={[0, rotate, 0]}>{lit ? <FusedLit geo={geo} /> : <Fused geo={geo} rough={rough} metal={metal} />}</group>;
}
export type { Part, V3 };

/* ── the shared life ──────────────────────────────────────────────── */

export type DrifterShape = 'fish' | 'bubble' | 'bird' | 'leaf' | 'spark' | 'ghost' | 'flake' | 'moth' | 'cog' | 'dust';

/** One small thing, drawn once, pointing along +x, about 0.2 long. */
function shapeParts(shape: DrifterShape): Part[] {
  switch (shape) {
    case 'fish':
      return [
        { g: ball(0.075, 8, 6), s: [1.7, 0.8, 0.5], p: [0, 0, 0], c: '#ffffff' },
        { g: cone(0.06, 0.1, 4), r: [0, 0, PI / 2], s: [1, 1, 0.3], p: [-0.14, 0, 0], c: '#ffffff' },
        { g: cone(0.03, 0.06, 4), s: [1, 1, 0.3], p: [0, 0.06, 0], c: '#ffffff' },
      ];
    case 'bird':
      return [
        { g: ball(0.05, 8, 6), s: [1.5, 0.8, 0.8], c: '#ffffff' },
        { g: box(0.07, 0.01, 0.17), p: [0, 0.01, 0.08], r: [0.3, 0, 0], c: '#ffffff' },
        { g: box(0.07, 0.01, 0.17), p: [0, 0.01, -0.08], r: [-0.3, 0, 0], c: '#ffffff' },
        { g: cone(0.025, 0.05, 4), r: [0, 0, -PI / 2], p: [0.09, 0, 0], c: '#ffffff' },
      ];
    case 'moth':
      return [
        { g: ball(0.03, 6, 5), s: [1.6, 1, 1], c: '#ffffff' },
        { g: box(0.1, 0.008, 0.12), p: [0, 0.01, 0.07], r: [0.4, 0, 0], c: '#ffffff' },
        { g: box(0.1, 0.008, 0.12), p: [0, 0.01, -0.07], r: [-0.4, 0, 0], c: '#ffffff' },
      ];
    case 'leaf':
      return [{ g: ball(0.07, 6, 4), s: [1.4, 0.18, 0.8], c: '#ffffff' }];
    case 'ghost':
      return [
        { g: ball(0.09, 8, 6), p: [0, 0.03, 0], c: '#ffffff' },
        { g: cone(0.09, 0.16, 8), p: [0, -0.07, 0], r: [PI, 0, 0], c: '#ffffff' },
      ];
    case 'cog':
      return [
        { g: cyl(0.07, 0.07, 0.02, 8), c: '#ffffff' },
        ...[0, 1, 2, 3, 4, 5].map((k): Part => ({ g: box(0.035, 0.02, 0.03), p: [Math.cos((k * PI) / 3) * 0.08, 0, Math.sin((k * PI) / 3) * 0.08], r: [0, -(k * PI) / 3, 0], c: '#ffffff' })),
      ];
    case 'flake':
      return [
        { g: box(0.12, 0.012, 0.012), c: '#ffffff' },
        { g: box(0.12, 0.012, 0.012), r: [0, PI / 3, 0], c: '#ffffff' },
        { g: box(0.12, 0.012, 0.012), r: [0, -PI / 3, 0], c: '#ffffff' },
      ];
    case 'spark':
      return [{ g: ball(0.035, 6, 4), c: '#ffffff' }];
    case 'dust':
      return [{ g: ball(0.028, 5, 4), c: '#ffffff' }];
    case 'bubble':
    default:
      return [{ g: ball(0.05, 8, 6), c: '#ffffff' }];
  }
}

export interface DrifterSpec {
  shape: DrifterShape;
  count: number;
  /** Colours dealt out to the instances in turn. */
  colors: string[];
  /** Instances shine without light (sparks, lamps, ghosts). */
  lit?: boolean;
  opacity?: number;
  /** Size of one instance. */
  size: number;
  /** `lap`: goes round the lane (laps a second). `rise`: comes up out of the lane and starts again. */
  mode: 'lap' | 'rise';
  speed: number;
  /** The lane: x is the half width of the rounded rectangle, zFar and zNear its ends. */
  lane: { half: number; zFar: number; zNear: number; r: number };
  /** Height above the floor (lap), or the height it rises through (rise). */
  y: number;
  bob?: number;
  /** Sideways wobble as it rises. */
  sway?: number;
  /** Spin about y, turns a second (rise mode and `spin`). */
  spin?: number;
  /** Which way a lapping thing's x axis faces relative to its heading. */
  facing?: number;
}

const SCRATCH = new THREE.Object3D();
const P = new THREE.Vector3();

/**
 * Many small things in one draw call going round the lane or rising out
 * of it. They stay in the lane outside the walls and never cross the
 * tray (lane.half is set by the board and checked by its test).
 */
export function Drifters({ spec }: { spec: DrifterSpec }) {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const geo = useMemo(() => fuse(shapeParts(spec.shape)), [spec.shape]);
  useEffect(() => () => geo.dispose(), [geo]);
  const colors = useMemo(() => {
    const a = new Float32Array(spec.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < spec.count; i++) {
      c.set(spec.colors[i % spec.colors.length]);
      a[i * 3] = c.r;
      a[i * 3 + 1] = c.g;
      a[i * 3 + 2] = c.b;
    }
    return a;
  }, [spec.count, spec.colors]);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      const { lane } = spec;
      for (let i = 0; i < spec.count; i++) {
        const o = jit(i, 1);
        const q = jit(i, 2);
        if (spec.mode === 'lap') {
          const heading = track(t * spec.speed + i / spec.count + o * 0.02, lane.half + (q - 0.5) * 0.3, lane.zFar, lane.zNear, lane.r, P);
          SCRATCH.position.set(P.x, spec.y + Math.sin(t * 1.3 + i * 2.1) * (spec.bob ?? 0), P.z);
          SCRATCH.rotation.set(0, heading + (spec.facing ?? 0) + Math.sin(t * 0.9 + i) * 0.15, 0);
        } else {
          const rise = (t * spec.speed + o) % 1;
          // Start from a point on the lane, fixed for this instance.
          track(q, lane.half, lane.zFar, lane.zNear, lane.r, P);
          SCRATCH.position.set(P.x + Math.sin(t * 1.1 + i * 3.7) * (spec.sway ?? 0.1), rise * spec.y, P.z);
          SCRATCH.rotation.set(0, (t * (spec.spin ?? 0) + o) * PI * 2, 0);
        }
        const fade = spec.mode === 'rise' ? Math.min(1, ((t * spec.speed + o) % 1) * 6) * Math.min(1, (1 - ((t * spec.speed + o) % 1)) * 4) : 1;
        SCRATCH.scale.setScalar(spec.size * (0.75 + q * 0.5) * (0.3 + 0.7 * fade));
        SCRATCH.updateMatrix();
        m.setMatrixAt(i, SCRATCH.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [spec],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    tick(0);
    mesh.current?.computeBoundingSphere();
  }, [tick]);
  return (
    <instancedMesh ref={mesh} args={[geo, undefined, spec.count]} frustumCulled={false}>
      {spec.lit ? (
        <meshBasicMaterial vertexColors transparent={spec.opacity !== undefined} opacity={spec.opacity ?? 1} depthWrite={spec.opacity === undefined} />
      ) : (
        <meshStandardMaterial vertexColors roughness={0.6} transparent={spec.opacity !== undefined} opacity={spec.opacity ?? 1} />
      )}
      <instancedBufferAttribute attach="instanceColor" args={[colors, 3]} />
    </instancedMesh>
  );
}
