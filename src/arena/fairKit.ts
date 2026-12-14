import type React from 'react';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/*
  The building kit the two Big Top & Boardwalk battlefields share (13 Dec
  2026): the Big Top (bigtopBoard.tsx, circusLife.tsx) and the Seaside
  Fair (seasidefairBoard.tsx, fairLife.tsx). It was written inside the
  Big Top's own file and moved here unchanged, so that neither board
  imports the other.

  Everything that stands still on those boards is a list of parts fused
  into ONE geometry with its colours on the vertices, so a piece is one
  draw call. Nothing here knows about either board: no colours, no
  places, no clock.
*/

export type V3 = [number, number, number];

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
    quat.setFromEuler(euler.set(...(r ?? [0, 0, 0])));
    if (typeof s === 'number') scale.setScalar(s);
    else scale.set(...(s ?? [1, 1, 1]));
    g.applyMatrix4(matrix.compose(pos, quat, scale));
    let out = g;
    if (g.index) {
      out = g.toNonIndexed();
      g.dispose();
    }
    if (flat || !out.getAttribute('normal')) out.computeVertexNormals();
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
export const cyl = (top: number, bottom: number, h: number, n = 10) => new THREE.CylinderGeometry(top, bottom, h, n);
export const cone = (r: number, h: number, n = 8) => new THREE.ConeGeometry(r, h, n);
export const ball = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
/** A ring lying flat on the origin's level. */
export const hoop = (r: number, tube: number, n = 24, m = 6) => {
  const g = new THREE.TorusGeometry(r, tube, m, n);
  g.rotateX(Math.PI / 2);
  return g;
};

/** Paints every triangle of a geometry by where its middle is. Returns a non-indexed copy; the original is freed. */
export function paintByFace(g: THREE.BufferGeometry, pick: (x: number, y: number, z: number) => string): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  const pos = out.getAttribute('position');
  const hue = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    c.set(pick(x, y, z));
    for (let k = 0; k < 3; k++) c.toArray(hue, (i + k) * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(hue, 3));
  return out;
}

const AIM = new THREE.Vector3();
const AIM_UP = new THREE.Vector3(0, 1, 0);
const AIM_Q = new THREE.Quaternion();
const AIM_E = new THREE.Euler();

/** A round bar from one point to another: a leg, a rope, a spoke. Used while building, never in a tick. */
export function rod(from: V3, to: V3, r0: number, c: string, r1 = r0, n = 6): Part {
  AIM.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = AIM.length() || 1e-6;
  AIM_Q.setFromUnitVectors(AIM_UP, AIM.divideScalar(len));
  AIM_E.setFromQuaternion(AIM_Q);
  return {
    g: new THREE.CylinderGeometry(r1, r0, len, n),
    p: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    r: [AIM_E.x, AIM_E.y, AIM_E.z],
    c,
  };
}
