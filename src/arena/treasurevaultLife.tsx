import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { track } from './boardLife';
import { fuse, useBuilt } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { Fused, jit, trolleyParts } from './treasurevaultBoard';

/**
 * The Treasure Vault's life (an event battlefield, built 24 Dec 2026): a
 * bullion cart going slowly round the strong room outside the walls, and
 * the glints that wink over the gold bars and the crown on the two far
 * corners.
 *
 * The cart is the bank trolley with its stack of bars, taken round the
 * outer lane at one pace, a lap in about a minute and a half. The glints
 * are flat four-point stars that swell and fade in turn, each on its own
 * beat, over the corners only: nothing crosses the tray.
 *
 * All of it on a timer: scenery is told nothing about the game. Moved on
 * a scenery tick that allocates nothing (sceneryClock.ts).
 */

const P = new THREE.Vector3();
const DUMMY = new THREE.Object3D();
const LANE = { half: 3.5, far: -9.0, near: 5.55, round: 0.6 } as const;
const LAP = 90;

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const CX = innerWidth / 2 + wallThickness / 2;
const CZ = innerDepth / 2 + wallThickness / 2;
const TOP = wallHeight + 0.07;

/** Where the glints are: over the bar stack on the left far corner, over the crown on the right. */
const GLINTS: { x: number; y: number; z: number; size: number; phase: number }[] = [
  { x: -CX + 0.06, y: TOP + 0.4, z: -CZ + 0.05, size: 0.3, phase: 0.0 },
  { x: -CX - 0.12, y: TOP + 0.3, z: -CZ - 0.1, size: 0.2, phase: 2.1 },
  { x: -CX + 0.16, y: TOP + 0.36, z: -CZ + 0.14, size: 0.16, phase: 4.2 },
  { x: CX + 0.02, y: TOP + 0.5, z: -CZ - 0.02, size: 0.3, phase: 1.1 },
  { x: CX + 0.16, y: TOP + 0.4, z: -CZ + 0.1, size: 0.18, phase: 3.3 },
  { x: CX - 0.14, y: TOP + 0.44, z: -CZ - 0.12, size: 0.16, phase: 5.2 },
];

/** A four-point star lying flat, tall arms and short waist. */
function starGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.5 : 0.1;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

function Cart() {
  const root = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => fuse(trolleyParts(true)));
  const tick = useMemo(
    () => (t: number) => {
      const g = root.current;
      if (!g) return;
      const heading = track(t / LAP, LANE.half, LANE.far, LANE.near, LANE.round, P);
      // The cart is built with its length along x and is pushed from the -x end.
      g.position.set(P.x, -0.12, P.z);
      g.rotation.set(0, -heading + Math.PI, 0);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={root} scale={[0.8, 0.8, 0.8]}>
      <Fused geo={geo} rough={0.45} metal={0.45} />
    </group>
  );
}

function Glints() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(starGeometry);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < GLINTS.length; i++) {
        const g = GLINTS[i];
        const beat = Math.sin(t * 1.3 + g.phase);
        const k = beat > 0 ? beat * beat * beat : 0;
        const size = g.size * (0.05 + k);
        DUMMY.position.set(g.x, g.y, g.z);
        DUMMY.rotation.set(0, t * 0.4 + i, 0);
        DUMMY.scale.set(size, 1, size);
        DUMMY.updateMatrix();
        m.setMatrixAt(i, DUMMY.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={mesh} args={[geo, undefined, GLINTS.length]} frustumCulled={false}>
      <meshBasicMaterial color="#fff6d0" transparent opacity={0.95} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
}

/** The Treasure Vault's life: the bullion cart and the glints. */
export function TreasurevaultLife() {
  void jit;
  return (
    <group>
      <Cart />
      <Glints />
    </group>
  );
}
