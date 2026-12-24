import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { useBuilt } from './fairKit';
import { useSceneryTick } from './sceneryClock';

/**
 * The Observatory's life (an event battlefield, built 24 Dec 2026): three
 * shooting stars that cross the strip beyond the far wall one after
 * another, each a bright head with a long fading tail, and a few stars
 * set in the floor round the dome that swell and fade in turn.
 *
 * Nothing crosses the tray, and the game does not know any of it is
 * there: it runs on a scenery tick that allocates nothing
 * (sceneryClock.ts), and everything is fixed in place or on a fixed path.
 */

const DUMMY = new THREE.Object3D();
const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
const CX = innerWidth / 2 + wallThickness / 2;
const CZ = innerDepth / 2 + wallThickness / 2;
void CX;
void CZ;

/** The shooting stars: each crosses the far strip once a period, offset from the others. */
const SHOOTERS = [
  { z: -9.0, period: 7, offset: 0.0 },
  { z: -9.0, period: 9, offset: 3.1 },
  { z: -8.8, period: 11, offset: 6.2 },
];
const SWEEP = 3.5;

/** The stars that twinkle, in the strip beside the near side and the far corners. */
const TWINKLES: { x: number; z: number; size: number; phase: number }[] = [
  { x: -3.5, z: 5.55, size: 0.22, phase: 0.0 },
  { x: -3.5, z: 2.0, size: 0.18, phase: 1.4 },
  { x: -3.5, z: -2.0, size: 0.2, phase: 2.8 },
  { x: 3.5, z: 5.55, size: 0.2, phase: 4.1 },
  { x: 3.5, z: 1.0, size: 0.18, phase: 5.3 },
  { x: 3.5, z: -3.0, size: 0.22, phase: 0.9 },
  { x: -1.4, z: 5.55, size: 0.16, phase: 3.3 },
  { x: 1.4, z: 5.55, size: 0.16, phase: 2.0 },
];

function starGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.5 : 0.11;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

function Shooters() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  // A streak: a flat wedge, thin at the tail and wide at the head, lying along +x.
  const geo = useBuilt(() => {
    const g = new THREE.BufferGeometry();
    const v = new Float32Array([0, 0, 0, 1, 0, -0.5, 1, 0, 0.5]);
    g.setAttribute('position', new THREE.BufferAttribute(v, 3));
    g.setIndex([0, 2, 1]);
    g.computeVertexNormals();
    return g;
  });
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < SHOOTERS.length; i++) {
        const s = SHOOTERS[i];
        // A pass lasts one and a half seconds of its period, the rest of it nothing shows.
        const f = (((t + s.offset) % s.period) + s.period) % s.period / 1.5;
        const on = f < 1;
        const head = -SWEEP + f * SWEEP * 2;
        const len = on ? 0.9 * Math.sin(f * Math.PI) : 0.0001;
        DUMMY.position.set(head - len, -0.1, s.z);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.set(len, 1, 0.1 * (on ? 1 : 0.0001));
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
    <instancedMesh ref={mesh} args={[geo, undefined, SHOOTERS.length]} frustumCulled={false}>
      <meshBasicMaterial color="#fff6d8" side={THREE.DoubleSide} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
}

function Twinkles() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(starGeometry);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < TWINKLES.length; i++) {
        const g = TWINKLES[i];
        const k = 0.5 + 0.5 * Math.sin(t * 1.5 + g.phase);
        DUMMY.position.set(g.x, -0.09, g.z);
        DUMMY.rotation.set(0, t * 0.3 + i, 0);
        const size = g.size * (0.35 + 0.65 * k);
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
    <instancedMesh ref={mesh} args={[geo, undefined, TWINKLES.length]} frustumCulled={false}>
      <meshBasicMaterial color="#fff0b8" transparent opacity={0.95} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
}

/** The Observatory's life: the shooting stars and the twinkling stars. */
export function ObservatoryLife() {
  return (
    <group>
      <Shooters />
      <Twinkles />
    </group>
  );
}
