import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useBuilt } from './fairKit';
import { useSceneryTick } from './sceneryClock';

/**
 * The Disco Hall's life (an event battlefield, built 24 Dec 2026): a row
 * of equaliser bars along the near edge, rising and falling to a beat of
 * their own, and a string of colored lights chasing round the floor
 * outside the walls, each one brightening as the chase comes by.
 *
 * Nothing crosses the tray, and the game does not know any of it is
 * there: it runs on a scenery tick that allocates nothing
 * (sceneryClock.ts), the bars and lights are fixed in place and only
 * change size.
 */

const DUMMY = new THREE.Object3D();
const LANE = { half: 3.5, far: -9.0, near: 5.55 };
const COLORS = ['#ff4fb0', '#34d3ff', '#ffd23c', '#7dff7a', '#a46bff'].map((c) => new THREE.Color(c));

/** The equaliser: nine bars along the near edge. */
const BARS = 9;
const BAR_W = 0.2;
const BAR_X0 = -1.7;
const BAR_STEP = 0.4;
const BAR_Z = 5.55;

/** The chase: lights round the lane, at even spacing. */
const LIGHT_POS: { x: number; z: number }[] = [];
(function build() {
  const w = LANE.half * 2;
  const d = LANE.near - LANE.far;
  const total = 2 * (w + d);
  const N = 40;
  for (let i = 0; i < N; i++) {
    let s = (i / N) * total;
    if (s < w) LIGHT_POS.push({ x: -LANE.half + s, z: LANE.far });
    else if ((s -= w) < d) LIGHT_POS.push({ x: LANE.half, z: LANE.far + s });
    else if ((s -= d) < w) LIGHT_POS.push({ x: LANE.half - s, z: LANE.near });
    else { s -= w; LIGHT_POS.push({ x: -LANE.half, z: LANE.near - s }); }
  }
})();

function Equaliser() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    return g;
  });
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < BARS; i++) {
        const beat = 0.5 + 0.5 * Math.sin(t * (2.1 + i * 0.37) + i * 1.7);
        const h = 0.06 + 0.3 * beat * beat;
        DUMMY.position.set(BAR_X0 + i * BAR_STEP, -0.12, BAR_Z);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.set(BAR_W, h, BAR_W);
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
    if (m) for (let i = 0; i < BARS; i++) m.setColorAt(i, COLORS[i % COLORS.length]);
    if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={mesh} args={[geo, undefined, BARS]} frustumCulled={false}>
      <meshBasicMaterial color="#ffffff" />
    </instancedMesh>
  );
}

function Chase() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => new THREE.CylinderGeometry(1, 1, 1, 10));
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      const n = LIGHT_POS.length;
      const head = (t * 6) % n;
      for (let i = 0; i < n; i++) {
        const g = LIGHT_POS[i];
        // How far behind the head of the chase this light is, in lights.
        const behind = (head - i + n) % n;
        const k = Math.max(0, 1 - behind / 7);
        DUMMY.position.set(g.x, -0.1, g.z);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.set(0.08 + 0.07 * k, 0.02, 0.08 + 0.07 * k);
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
    if (m) for (let i = 0; i < LIGHT_POS.length; i++) m.setColorAt(i, COLORS[i % COLORS.length]);
    if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={mesh} args={[geo, undefined, LIGHT_POS.length]} frustumCulled={false}>
      <meshBasicMaterial color="#ffffff" />
    </instancedMesh>
  );
}

/** The Disco Hall's life: the equaliser and the chase. */
export function DiscohallLife() {
  return (
    <group>
      <Equaliser />
      <Chase />
    </group>
  );
}
