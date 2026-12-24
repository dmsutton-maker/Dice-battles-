import React, { useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import type { Part, V3 } from './fairKit';

/*
  What the event battlefields (24 Dec 2026) share: the walls' four runs,
  a hash that is the same every round, a shade-by-hash color, the fused
  mesh component, which side of the board a piece is on, and two flat
  faces. Written inside the Treasure Vault's own file and moved here so
  that no board imports another's.
*/

export const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
export const halfW = innerWidth / 2;
export const halfD = innerDepth / 2;
export const CX = halfW + wallThickness / 2;
export const CZ = halfD + wallThickness / 2;
export const OUT_Z = halfD + wallThickness;
export const WH = wallHeight;
export const PI = Math.PI;

/** A number from 0 to 1 that is always the same for the same n and k. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 5.3391) * 43758.5453;
  return s - Math.floor(s);
}

const tmp = new THREE.Color();
/** A color a shade lighter or darker, by a hash. */
export function tone(hex: string, seed: number, spread = 0.07): string {
  tmp.set(hex).multiplyScalar(1 + (jit(seed, 3) - 0.5) * 2 * spread);
  return `#${tmp.getHexString()}`;
}

export function Fused({ geo, rough = 0.5, metal = 0.35 }: { geo: THREE.BufferGeometry; rough?: number; metal?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} metalness={metal} side={THREE.DoubleSide} />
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

/** A flat face lying face up, `w` along x and `d` along z. */
export function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
/** A flat disc lying face up. */
export function disc(r: number, c: string, p: V3, n = 12): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
export interface Run {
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

export const RUNS: Run[] = [
  { id: 0, ax: -CX, az: -OUT_Z, tx: 0, tz: 1, nx: -1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 1, ax: CX, az: -OUT_Z, tx: 0, tz: 1, nx: 1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 2, ax: -halfW, az: -CZ, tx: 1, tz: 0, nx: 0, nz: -1, len: innerWidth, long: false },
  { id: 3, ax: -halfW, az: CZ, tx: 1, tz: 0, nx: 0, nz: 1, len: innerWidth, long: false },
];

export const on = (run: Run, s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];
export const yawOf = (run: Run) => Math.atan2(-run.tz, run.tx);

