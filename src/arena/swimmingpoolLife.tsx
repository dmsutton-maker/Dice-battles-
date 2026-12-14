import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, cyl, fuse, paintByFace, rod, useBuilt, type Part } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { BUTTER, CREAM, Fused, MINT, PoolBasins } from './swimmingpoolBoard';
import {
  ADRIFT, driftAt, FLOW, glintAt, GLINTS_EACH, GROUND, kickAt, LANE, PADDLING, POOL, POOL_LONG, POOL_WIDE, rideAt, SLIDE_CORNER, slideAt, SPLASH_AT,
  strokeAt, swimAt, SWIMMER, SWIMMERS,
} from './swimmingpoolPlace';
import { createPoolWaterMaterial, POOL_WATER } from './swimmingpoolWater';
import { LIVE } from './water';

/**
 * The Swimming Pool's life (coin shop, built 14 Dec 2026): the water,
 * and who is in it.
 *
 * A lap pool lies in the strip each side of the board: clear moving
 * water (the pool's own, swimmingpoolWater.ts: the tiled bottom and
 * its lane lines seen through it, deep toward the middle, a fine net
 * of sun on the bottom), a
 * lane rope floating down it. Two swimmers do lengths in the left-hand
 * pool and one in the right, each up one side of the lane and back
 * down the other at one steady speed, arms going over, a kick of
 * white water behind the feet and a wake spreading from it. A child
 * comes down the spiral slide on the far right corner, arms up, and
 * lands in the pool with a splash; a little later another one does.
 * A swim ring drifts about the near end of the right-hand pool, and
 * the sun glints on both, the glints carried along with the water's
 * own pattern. (The lifeguard's head and the parasols' fringes move
 * too: they are part of the pieces they belong to,
 * swimmingpoolBoard.tsx.)
 *
 * All of it on timers: scenery is told nothing about the game. Nothing
 * is over the tray; everything here is outside the walls.
 *
 * Moved on scenery ticks that allocate nothing (sceneryClock.ts).
 */

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const WHERE = { x: 0, z: 0, heading: 0 };
const PI = Math.PI;

/** How high the water lies. */
export const WATER_Y = GROUND + POOL.waterY;
export { POOL_WATER };

/**
 * One piece of the pool's own water, lying flat: `size` across and
 * along. On the scene's one clock while it is mounted (LIVE), and
 * freed afterwards.
 */
function PoolWater({
  size,
  position,
  lanes,
  round = false,
}: {
  size: [number, number];
  position: [number, number, number];
  lanes?: [number, number];
  round?: boolean;
}) {
  const material = useMemo(
    () => createPoolWaterMaterial(POOL_WATER, size, { lanes, round, flow: round ? 0.04 : FLOW }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [size[0], size[1], lanes?.[0], lanes?.[1], round],
  );
  useEffect(() => {
    LIVE.add(material);
    return () => {
      LIVE.delete(material);
      material.dispose();
    };
  }, [material]);
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} material={material}>
      {round ? <circleGeometry args={[size[0] / 2, 40]} /> : <planeGeometry args={[size[0], size[1]]} />}
    </mesh>
  );
}

/* ── the swimmers ─────────────────────────────────────────────────── */

/** Where a swimmer's arms turn, from the middle of the back: how far forward and how far out each shoulder is, and how long an arm. */
export const SHOULDER = { z: 0.1, x: 0.095, y: 0.015, arm: 0.17 } as const;

/**
 * A swimmer lying in the water face down, head toward +z, the
 * waterline through the origin: a cap, a back in a swimsuit, two legs
 * trailing a little under the water. Seen from above, which is how a
 * swimmer always is from a diving board.
 */
export function swimmerBodyParts(cap: string, suit: string, skin: string): Part[] {
  return [
    // The back and shoulders, the suit across the hips, the legs.
    { g: ball(0.5, 10, 6), p: [0, 0.008, 0.03], s: [SWIMMER.width, 0.085, 0.27], c: skin },
    { g: ball(0.5, 9, 5), p: [0, 0.014, -0.06], s: [0.155, 0.08, 0.14], c: suit },
    { g: ball(0.5, 8, 4), p: [0, 0.03, 0.07], s: [0.12, 0.05, 0.1], c: suit },
    rod([-0.04, 0.0, -0.11], [-0.05, -0.02, -0.3], 0.032, skin, 0.02, 6),
    rod([0.04, 0.0, -0.11], [0.05, -0.02, -0.3], 0.032, skin, 0.02, 6),
    // The head in its cap, the strap of the goggles across the back of it.
    { g: ball(0.062, 9, 6), p: [0, 0.03, 0.175], c: cap },
    { g: cyl(0.064, 0.064, 0.012, 9), p: [0, 0.034, 0.19], r: [PI / 2, 0, 0], c: '#3a4658' },
  ];
}

/** Both arms as one piece, turning about the line through the shoulders: one reaches forward as the other trails back. */
export function swimmerArmParts(skin: string): Part[] {
  return [
    rod([SHOULDER.x, 0, 0], [SHOULDER.x + 0.01, 0, SHOULDER.arm], 0.03, skin, 0.022, 6),
    { g: ball(0.027, 6, 4), p: [SHOULDER.x + 0.01, 0, SHOULDER.arm], c: skin },
    rod([-SHOULDER.x, 0, 0], [-SHOULDER.x - 0.01, 0, -SHOULDER.arm], 0.03, skin, 0.022, 6),
    { g: ball(0.027, 6, 4), p: [-SHOULDER.x - 0.01, 0, -SHOULDER.arm], c: skin },
  ];
}

/** How far behind the middle of the back the feet are, and how long the wake behind them is. */
export const FEET = 0.3;
export const WAKE = 0.5;

/**
 * The white water behind a swimmer, lying on the surface, about the
 * feet on the origin: a churn of rounds where the feet kick, and a
 * wake opening out behind in two arms.
 */
export function foamParts(): Part[] {
  const parts: Part[] = [];
  const round = (r: number, x: number, z: number, y: number, c: string) => {
    const g = new THREE.CircleGeometry(r, 8);
    g.rotateX(-PI / 2);
    parts.push({ g, p: [x, y, z], c });
  };
  round(0.07, 0, 0, 0.004, '#f2fbfd');
  round(0.05, -0.06, -0.05, 0.003, '#e2f5f8');
  round(0.05, 0.06, -0.04, 0.003, '#e2f5f8');
  round(0.035, 0.01, -0.11, 0.003, '#e2f5f8');
  round(0.028, -0.05, 0.06, 0.003, '#f2fbfd');
  round(0.028, 0.05, 0.07, 0.003, '#f2fbfd');
  // The two arms of the wake: long thin wedges opening out behind.
  for (const s of [-1, 1]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([s * 0.03, 0.002, -0.04, s * 0.2, 0.002, -WAKE, s * 0.12, 0.002, -WAKE * 0.94]), 3),
    );
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    parts.push({ g, c: '#d6f0f5' });
  }
  return parts;
}

function Swimmer({ index }: { index: number }) {
  const who = SWIMMERS[index];
  const root = useRef<THREE.Group | null>(null);
  const arms = useRef<THREE.Group | null>(null);
  const foam = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(swimmerBodyParts(who.cap, who.suit, who.skin)), [index]);
  const armGeo = useBuilt(() => fuse(swimmerArmParts(who.skin)), [index]);
  const foamGeo = useBuilt(() => fuse(foamParts()));
  const tick = useMemo(
    () => (t: number) => {
      const g = root.current;
      if (!g) return;
      swimAt(t, index, WHERE);
      const stroke = strokeAt(t, index);
      g.position.set(WHERE.x, WATER_Y + 0.012, WHERE.z);
      // A swimmer rolls a little from side to side with the stroke.
      g.rotation.set(0, WHERE.heading, Math.sin(stroke) * 0.16, 'YXZ');
      if (arms.current) arms.current.rotation.x = stroke;
      if (foam.current) {
        const kick = kickAt(t, index);
        foam.current.scale.set(0.75 + kick * 0.3, 1, 0.85 + kick * 0.15);
      }
    },
    [index],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={root} scale={SWIMMER.scale}>
      <Fused geo={bodyGeo} rough={0.55} />
      <group ref={arms} position={[0, SHOULDER.y, SHOULDER.z]}>
        <Fused geo={armGeo} rough={0.55} />
      </group>
      <group ref={foam} position={[0, -0.006, -FEET]}>
        <mesh geometry={foamGeo}>
          <meshBasicMaterial vertexColors toneMapped={false} transparent opacity={0.88} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/* ── the child on the slide ───────────────────────────────────────── */

/** How big the child on the slide is drawn. */
export const RIDER_SCALE = 1.05;

/**
 * The child, sitting on the origin and going toward +z feet first:
 * legs out in front, a mint swimsuit, both arms straight up, a round
 * head of dark hair. From above: a head with two hands either side of
 * it and two feet in front.
 */
export function riderParts(): Part[] {
  const skin = '#e0b48c';
  return [
    { g: ball(0.5, 9, 6), p: [0, 0.07, -0.02], s: [0.13, 0.15, 0.11], c: MINT },
    rod([-0.035, 0.035, 0.02], [-0.04, 0.03, 0.17], 0.028, skin, 0.022, 6),
    rod([0.035, 0.035, 0.02], [0.04, 0.03, 0.17], 0.028, skin, 0.022, 6),
    rod([-0.065, 0.12, -0.02], [-0.11, 0.25, 0.0], 0.022, skin, 0.02, 5),
    rod([0.065, 0.12, -0.02], [0.11, 0.25, 0.0], 0.022, skin, 0.02, 5),
    { g: ball(0.024, 6, 4), p: [-0.11, 0.255, 0.0], c: skin },
    { g: ball(0.024, 6, 4), p: [0.11, 0.255, 0.0], c: skin },
    { g: ball(0.058, 9, 6), p: [0, 0.2, -0.02], c: skin },
    { g: ball(0.5, 9, 5), p: [0, 0.215, -0.03], s: [0.125, 0.1, 0.125], c: '#5a3f2e' },
  ];
}

/** The splash, lying on the water about the origin, one unit across before it is grown: a ring of white water and a crown of drops round it. */
export function splashParts(): Part[] {
  const parts: Part[] = [];
  const ring = new THREE.RingGeometry(0.62, 1, 18);
  ring.rotateX(-PI / 2);
  parts.push({ g: ring, c: '#f2fbfd' });
  const inner = new THREE.RingGeometry(0.2, 0.36, 12);
  inner.rotateX(-PI / 2);
  parts.push({ g: inner, p: [0, 0.001, 0], c: '#e2f5f8' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + 0.3;
    const drop = new THREE.CircleGeometry(0.11, 6);
    drop.rotateX(-PI / 2);
    parts.push({ g: drop, p: [Math.cos(a) * 1.22, 0.001, Math.sin(a) * 1.22], c: '#f2fbfd' });
  }
  return parts;
}

/** How wide the splash grows. */
export const SPLASH_R = 0.21;

const RIDE = { u: 0, size: 0, splash: 0 };
const SLID = { x: 0, y: 0, z: 0, heading: 0 };

function SlideRider() {
  const rider = useRef<THREE.Group | null>(null);
  const splash = useRef<THREE.Mesh | null>(null);
  const water = useRef<THREE.MeshBasicMaterial | null>(null);
  const riderGeo = useBuilt(() => fuse(riderParts()));
  const splashGeo = useBuilt(() => fuse(splashParts()));
  const tick = useMemo(
    () => (t: number) => {
      rideAt(t, RIDE);
      const g = rider.current;
      if (g) {
        slideAt(RIDE.u, SLID);
        g.position.set(SLIDE_CORNER.x + SLID.x, SLID.y + 0.01, SLIDE_CORNER.z + SLID.z);
        g.rotation.y = SLID.heading;
        g.scale.setScalar(Math.max(RIDE.size, 0.001) * RIDER_SCALE);
      }
      const s = splash.current;
      if (s) {
        // It spreads fast and then slowly, and fades as it goes.
        const spread = 1 - (1 - RIDE.splash) ** 2;
        s.scale.setScalar(RIDE.splash > 0 ? 0.12 + spread * SPLASH_R : 0.001);
        if (water.current) water.current.opacity = RIDE.splash > 0 ? Math.min(1, (1 - RIDE.splash) * 1.6) : 0;
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <group ref={rider}>
        <Fused geo={riderGeo} rough={0.6} />
      </group>
      <mesh ref={splash} geometry={splashGeo} position={[SPLASH_AT.x, WATER_Y + 0.008, SPLASH_AT.z]}>
        <meshBasicMaterial ref={water} vertexColors toneMapped={false} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ── the swim ring adrift ─────────────────────────────────────────── */

/** The swim ring, lying flat about the origin: butter and cream in eight bands. */
export function driftRingGeometry(): THREE.BufferGeometry {
  const ring = new THREE.TorusGeometry(ADRIFT.radius, ADRIFT.tube, 7, 20);
  ring.rotateX(PI / 2);
  return paintByFace(ring, (x, _y, z) => (Math.floor(((Math.atan2(z, x) + PI * 2) % (PI * 2)) / (PI / 4)) % 2 ? CREAM : BUTTER));
}

const DRIFT = { x: 0, z: 0, spin: 0, bob: 0 };

function DriftRing() {
  const ref = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => driftRingGeometry());
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      driftAt(t, DRIFT);
      g.position.set(DRIFT.x, WATER_Y + ADRIFT.tube * 0.55 + DRIFT.bob, DRIFT.z);
      g.rotation.y = DRIFT.spin;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref}>
      <Fused geo={geo} rough={0.4} />
    </group>
  );
}

/* ── the sun on the water ─────────────────────────────────────────── */

/** A glint: a four-pointed star lying on the water, one unit from point to point. */
export function glintGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    const r = i % 2 ? 0.14 : 0.5;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 1);
  g.rotateX(-PI / 2);
  return g;
}

/** How big a glint is at its biggest. */
export const GLINT_SIZE = 0.15;
const GLINT = { x: 0, z: 0, size: 0 };
const GLINTS = GLINTS_EACH * 2;

function Glints() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => glintGeometry());
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      Q.identity();
      for (let i = 0; i < GLINTS; i++) {
        glintAt(t, i, GLINT);
        V.set(GLINT.x, WATER_Y + 0.006, GLINT.z);
        S.setScalar(Math.max(GLINT.size, 0.001) * GLINT_SIZE * (0.7 + 0.3 * ((i * 7) % 3)));
        mesh.setMatrixAt(i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, GLINTS]} geometry={geo} frustumCulled={false}>
      <meshBasicMaterial color="#fafdf6" toneMapped={false} transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

export function SwimmingpoolLife() {
  const cz = (POOL.far + POOL.near) / 2;
  return (
    <group>
      <PoolBasins />
      {[-1, 1].map((side) => {
        // The lane lines on the bottom, measured across the pool from its middle: under the swimmers' lane, and under the one beyond the rope.
        const cx = (side * (POOL.inner + POOL.outer)) / 2;
        const a = side * LANE.x - cx;
        const b = side * (LANE.rope * 2 - LANE.x) - cx;
        return <PoolWater key={side} size={[POOL_WIDE, POOL_LONG]} lanes={[a, b]} position={[cx, WATER_Y, cz]} />;
      })}
      {/* The paddling pool by the pads: the same clear water, laid over the pond every battlefield has there. */}
      <PoolWater round size={[PADDLING.r * 2, PADDLING.r * 2]} position={[PADDLING.x, PADDLING.y, PADDLING.z]} />
      {SWIMMERS.map((_s, i) => (
        <Swimmer key={i} index={i} />
      ))}
      <SlideRider />
      <DriftRing />
      <Glints />
    </group>
  );
}
