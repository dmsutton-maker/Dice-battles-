import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, fuse, useBuilt } from './fairKit';
import type { Part } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { Fused, tone } from './eventKit';

/**
 * The Pillow Fort's life (an event battlefield, built 24 Dec 2026): a cat
 * asleep on a cushion in the near strip in front of the fort, breathing
 * slowly with the tip of its tail flicking now and then, and a string of
 * fairy lights round the outside of the walls whose bulbs glow in turn.
 *
 * Nothing crosses the tray, and the game does not know any of it is
 * there: it runs on a scenery tick that allocates nothing
 * (sceneryClock.ts), and the figures and bulbs are fixed.
 */

const DUMMY = new THREE.Object3D();
const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
const CX = innerWidth / 2 + wallThickness / 2;
const CZ = innerDepth / 2 + wallThickness / 2;
void CX;
void CZ;

/** The fairy lights: round the outside, on the lane the tray stays clear of. */
const BULBS: { x: number; z: number; phase: number }[] = [];
const LANE = { half: 3.5, far: -9.0, near: 5.55 };
(function build() {
  const w = LANE.half * 2;
  const d = LANE.near - LANE.far;
  const total = 2 * (w + d);
  const N = 36;
  for (let i = 0; i < N; i++) {
    let s = (i / N) * total;
    let x: number;
    let z: number;
    if (s < w) { x = -LANE.half + s; z = LANE.far; }
    else if ((s -= w) < d) { x = LANE.half; z = LANE.far + s; }
    else if ((s -= d) < w) { x = LANE.half - s; z = LANE.near; }
    else { s -= w; x = -LANE.half; z = LANE.near - s; }
    BULBS.push({ x, z, phase: i * 0.9 });
  }
})();
const BULB_COLORS = ['#ffd27a', '#ff9db0', '#9fd6ff', '#b8f0a8'].map((c) => new THREE.Color(c));

function catParts(): Part[] {
  const fur = '#c9885a';
  const dark = '#8a5a3a';
  const cream = '#f0e0c8';
  return [
    // The cushion it lies on.
    { g: box(0.72, 0.1, 0.5), p: [0, 0.05, 0], c: '#d99aa8' },
    // The body, a long loaf, and the head tucked in at one end.
    { g: ball(0.17, 12, 8), p: [0, 0.2, 0], s: [1.8, 0.95, 1.15], c: fur },
    { g: ball(0.12, 10, 8), p: [-0.26, 0.21, 0.06], c: tone(fur, 2, 0.04) },
    { g: cone(0.04, 0.09, 6), p: [-0.3, 0.33, 0.02], c: dark },
    { g: cone(0.04, 0.09, 6), p: [-0.22, 0.33, 0.12], c: dark },
    { g: ball(0.045, 8, 6), p: [-0.34, 0.2, 0.12], c: cream },
    // The stripes on its back.
    { g: box(0.03, 0.02, 0.2), p: [-0.05, 0.35, 0], c: dark },
    { g: box(0.03, 0.02, 0.18), p: [0.07, 0.34, 0], c: dark },
    { g: box(0.03, 0.02, 0.16), p: [0.19, 0.31, 0], c: dark },
  ];
}

function tailParts(): Part[] {
  return [
    { g: ball(0.07, 8, 6), p: [0.1, 0, 0], s: [2, 0.6, 0.6], c: '#c9885a' },
    { g: ball(0.05, 8, 6), p: [0.25, 0, 0], c: '#f0e0c8' },
  ];
}

function Cat() {
  const body = useRef<THREE.Group | null>(null);
  const tail = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => fuse(catParts()));
  const tailGeo = useBuilt(() => fuse(tailParts()));
  const tick = useMemo(
    () => (t: number) => {
      const b = body.current;
      const tl = tail.current;
      if (b) {
        const breathe = 1 + 0.045 * Math.sin(t * 1.6);
        b.scale.set(1, breathe, 1);
      }
      if (tl) {
        const flick = Math.max(0, Math.sin(t * 0.9)) ** 5;
        tl.rotation.y = 0.5 * Math.sin(t * 1.4) * flick - 0.4;
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[-1.2, -0.12, 5.45]} rotation={[0, 0.1, 0]}>
      <group ref={body}>
        <Fused geo={geo} rough={0.95} metal={0} />
      </group>
      <group ref={tail} position={[0.28, 0.2, 0.1]}>
        <Fused geo={tailGeo} rough={0.95} metal={0} />
      </group>
    </group>
  );
}

function Lights() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => new THREE.SphereGeometry(0.07, 8, 6));
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < BULBS.length; i++) {
        const g = BULBS[i];
        const k = 0.65 + 0.35 * Math.sin(t * 1.8 + g.phase);
        DUMMY.position.set(g.x, 0.1, g.z);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.setScalar(0.7 + 0.5 * k);
        DUMMY.updateMatrix();
        m.setMatrixAt(i, DUMMY.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (m) for (let i = 0; i < BULBS.length; i++) m.setColorAt(i, BULB_COLORS[i % BULB_COLORS.length]);
    if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={mesh} args={[geo, undefined, BULBS.length]} frustumCulled={false}>
      <meshBasicMaterial color="#ffffff" />
    </instancedMesh>
  );
}

/** The Pillow Fort's life: the sleeping cat and the fairy lights. */
export function PillowfortLife() {
  return (
    <group>
      <Cat />
      <Lights />
    </group>
  );
}
