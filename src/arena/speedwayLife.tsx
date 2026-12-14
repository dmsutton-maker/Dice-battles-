import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { chequer, CORAL, NAVY, RUBBER, STEEL, WHITE } from './speedwayBoard';
import { CARS, lapAt, MARSHAL, MARSHAL_SCALE, trackAt, waveAt } from './speedwayPlace';

/**
 * The Speedway's life (coin shop, built 14 Dec 2026): four little race
 * cars and the marshal.
 *
 * The cars lap the ribbon of track that runs round the outside of the
 * tray (speedwayBoard.tsx draws it; speedwayPlace.ts is the one sum both
 * use), nose first, all the same way and at the same steady pace, a lap
 * in about half a minute. Each is painted its own colour: coral, teal,
 * butter and periwinkle, with a stripe over the top and a helmet in the
 * cockpit; no numbers. Behind the pit garage they are out of sight for
 * a moment. They never touch: they are spaced round the lap and nobody
 * overtakes.
 *
 * The marshal stands on the roof of the timing tower on the far right
 * corner in white overalls and a coral cap, holding the chequered flag
 * out over the track; every few seconds he waves it. On a timer:
 * scenery is told nothing about the game. The flag sweeps over the
 * strip outside the wall and never over the tray.
 *
 * Built to be read from above: a car is a long rounded body between
 * four fat wheels with a wing at each end; the marshal is a cap, two
 * shoulders and a flag. Each car is one draw call and the marshal two.
 * Moved on a scenery tick that allocates nothing (sceneryClock.ts).
 */

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
const GROUND = -0.12;

const P = new THREE.Vector3();

function Fused({ geo, rough = 0.5 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the cars ─────────────────────────────────────────────────────── */

/**
 * A toy race car standing on the origin, its nose toward +z: 0.8 long
 * and 0.36 wide over the wheels (speedwayPlace.ts, CAR).
 */
export function carParts(body: string, trim: string, helmet: string): Part[] {
  const parts: Part[] = [];
  const WHEEL = 0.078;
  // Four fat wheels, a hub cap on the outside of each.
  for (const sx of [-1, 1]) {
    for (const z of [0.235, -0.245]) {
      parts.push({ g: cyl(WHEEL, WHEEL, 0.088, 14), p: [sx * 0.137, WHEEL, z], r: [0, 0, Math.PI / 2], c: RUBBER });
      parts.push({ g: cyl(WHEEL * 0.8, WHEEL * 0.8, 0.089, 14), p: [sx * 0.137, WHEEL, z], r: [0, 0, Math.PI / 2], c: '#4a515e' });
      parts.push({ g: cyl(0.034, 0.034, 0.09, 10), p: [sx * 0.137, WHEEL, z], r: [0, 0, Math.PI / 2], c: trim });
    }
  }
  // The axles.
  for (const z of [0.235, -0.245]) parts.push({ g: cyl(0.014, 0.014, 0.26, 6), p: [0, WHEEL, z], r: [0, 0, Math.PI / 2], c: STEEL });
  // The body: a long rounded hull, a nose, and a belly between the wheels.
  parts.push({ g: ball(0.5, 16, 10), p: [0, 0.125, -0.03], s: [0.235, 0.2, 0.62], c: body });
  parts.push({ g: ball(0.5, 14, 8), p: [0, 0.105, 0.24], s: [0.12, 0.13, 0.34], c: body });
  parts.push({ g: ball(0.5, 14, 8), p: [0, 0.1, -0.005], s: [0.3, 0.14, 0.27], c: body });
  // A stripe over the top of it, nose to tail.
  parts.push({ g: ball(0.5, 12, 10), p: [0, 0.128, -0.03], s: [0.06, 0.2, 0.62], c: trim });
  parts.push({ g: ball(0.5, 10, 8), p: [0, 0.108, 0.24], s: [0.05, 0.13, 0.34], c: trim });
  // The front wing and its end plates.
  parts.push({ g: box(0.34, 0.022, 0.085), p: [0, 0.055, 0.358], c: trim });
  for (const s of [-1, 1]) parts.push({ g: box(0.022, 0.06, 0.1), p: [s * 0.16, 0.065, 0.355], c: body });
  // The rear wing, up on two struts.
  parts.push({ g: box(0.34, 0.024, 0.11), p: [0, 0.235, -0.345], c: trim });
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.02, 0.13, 0.07), p: [s * 0.07, 0.17, -0.335], c: body });
    parts.push({ g: box(0.022, 0.07, 0.13), p: [s * 0.165, 0.225, -0.345], c: body });
  }
  // The cockpit, and the driver's helmet looking out of it, a dark visor across the front.
  parts.push({ g: ball(0.5, 12, 8), p: [0, 0.2, -0.05], s: [0.13, 0.07, 0.2], c: '#262a34' });
  parts.push({ g: ball(0.052, 12, 9), p: [0, 0.252, -0.06], c: helmet });
  parts.push({ g: box(0.07, 0.022, 0.03), p: [0, 0.258, -0.018], c: '#1e222a' });
  return parts;
}

function Car({ index }: { index: number }) {
  const ref = useRef<THREE.Group | null>(null);
  const { body, trim, helmet } = CARS[index];
  const geo = useBuilt(() => fuse(carParts(body, trim, helmet)), [body, trim, helmet]);
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const heading = trackAt(lapAt(t, index), P);
      // A toy on a track: it rocks a little on its wheels as it goes.
      g.position.set(P.x, GROUND + 0.016 + 0.004 * Math.sin(t * 5 + index * 2), P.z);
      g.rotation.set(0, heading, 0.02 * Math.sin(t * 2.3 + index));
    },
    [index],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref}>
      <Fused geo={geo} rough={0.4} />
    </group>
  );
}

/* ── the marshal ──────────────────────────────────────────────────── */

const SKIN = '#e9bf9a';
/** Where his flag hand is, from his feet, before he is scaled; his own +z is the way he faces. */
export const FLAG_HAND = { x: 0.1, y: 0.42, z: 0.16 } as const;
/** How far the end of the flag is from his hand. */
export const FLAG_REACH = 0.4;
/** How far the flag is swung either way, in radians. */
export const FLAG_SWEEP = 0.8;

/** The marshal, standing on the origin and facing +z: white overalls, a coral sash and cap, one arm out with the flag. */
function marshalParts(): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: cyl(0.036, 0.04, 0.2, 8), p: [s * 0.045, 0.1, 0], c: NAVY });
    parts.push({ g: box(0.06, 0.03, 0.1), p: [s * 0.045, 0.015, 0.02], c: '#2a2e38' });
  }
  parts.push({ g: cyl(0.075, 0.09, 0.24, 12), p: [0, 0.31, 0], c: WHITE });
  parts.push({ g: cyl(0.092, 0.092, 0.035, 12), p: [0, 0.22, 0], c: CORAL });
  // His shoulders, wide, because the camera is overhead: they are most of him.
  parts.push({ g: ball(0.5, 12, 8), p: [0, 0.41, 0], s: [0.25, 0.09, 0.13], c: WHITE });
  parts.push({ g: box(0.045, 0.012, 0.14), p: [-0.04, 0.458, 0], r: [0, 0, 0], c: CORAL });
  // The arm that rests, and the arm that holds the flag out.
  parts.push(rod([-0.11, 0.4, 0], [-0.13, 0.22, 0.03], 0.03, WHITE, 0.026, 7));
  parts.push({ g: ball(0.03, 8, 6), p: [-0.13, 0.2, 0.03], c: SKIN });
  parts.push(rod([0.11, 0.41, 0], [FLAG_HAND.x, FLAG_HAND.y, FLAG_HAND.z], 0.03, WHITE, 0.026, 7));
  parts.push({ g: ball(0.032, 8, 6), p: [FLAG_HAND.x, FLAG_HAND.y, FLAG_HAND.z], c: SKIN });
  // The head, and a cap with its peak forward.
  parts.push({ g: ball(0.062, 12, 9), p: [0, 0.5, 0], c: SKIN });
  parts.push({ g: ball(0.066, 12, 9), p: [0, 0.515, -0.004], s: [1, 0.72, 1], c: CORAL });
  parts.push({ g: cyl(0.05, 0.05, 0.012, 10), p: [0, 0.515, 0.06], s: [1, 1, 0.9], c: CORAL });
  parts.push({ g: ball(0.014, 6, 5), p: [0, 0.565, -0.004], c: WHITE });
  return parts;
}

/** The flag, measured from his hand: a short stick out ahead of him and the chequered cloth beside it, lying nearly flat. */
function flagParts(): Part[] {
  const cloth = chequer(0.3, 0.3, 5, 5, WHITE, '#262a34');
  return [
    rod([0, 0, -0.04], [0, 0.03, FLAG_REACH], 0.012, '#d8c8a0', 0.01, 6),
    { g: ball(0.018, 6, 5), p: [0, 0.03, FLAG_REACH], c: '#d8c8a0' },
    { g: cloth, p: [0.155, 0.022, FLAG_REACH - 0.15], r: [0, 0, 0.12] },
  ];
}

function Marshal() {
  const flag = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const body = useBuilt(() => fuse(marshalParts()));
  const cloth = useBuilt(() => fuse(flagParts()));
  const tick = useMemo(
    () => (t: number) => {
      const w = waveAt(t);
      if (flag.current) flag.current.rotation.set(0.1 * Math.abs(w), w * FLAG_SWEEP, 0);
      // He turns a little with it.
      if (bodyRef.current) bodyRef.current.rotation.y = w * 0.25;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  // His own +z is turned to the world's +x: he faces out over the track, away from the tray.
  return (
    <group position={[MARSHAL.x, MARSHAL.y, MARSHAL.z]} rotation={[0, Math.PI / 2, 0]} scale={MARSHAL_SCALE}>
      <group ref={bodyRef}>
        <Fused geo={body} rough={0.7} />
        <group ref={flag} position={[FLAG_HAND.x, FLAG_HAND.y, FLAG_HAND.z]}>
          <Fused geo={cloth} rough={0.8} />
        </group>
      </group>
    </group>
  );
}

export function SpeedwayLife() {
  return (
    <group>
      {CARS.map((_car, i) => (
        <Car key={i} index={i} />
      ))}
      <Marshal />
    </group>
  );
}
