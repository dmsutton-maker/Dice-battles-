import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  ball, box, cone, cyl, CREAM, FOREST, fuse, GOLD, lance, MAROON, NAVY, rod, shield, STEEL, striped, useBuilt,
  type Blazon, type Part,
} from './joustBoard';
import { HERALD, KNIGHT_LANE_X, KNIGHT_SCALE, KNIGHT_Z_FAR, KNIGHT_Z_NEAR } from './joustPlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Jousting Field's life, Season 4 of the pass, Shield & Scale
 * (built 13 Dec 2026): two knights on hobby horses and a herald.
 *
 * The knights are children's-party knights: each wears his horse, a
 * striped cloth round the waist with a stuffed horse's head on a stick
 * in front and a tail behind, and carries a painted lance and a
 * shield. One trots up and down each strip beside the fence, outside
 * everything that stands there. They set off from opposite ends, so
 * they pass each other with the fence between them, which is a joust;
 * at each end a knight turns his horse about and waves his lance over
 * his head. The herald stands beyond the far right corner in a
 * quartered tabard and lifts a long brass trumpet for a fanfare every
 * so often.
 *
 * The crowd in the viewing stand and every pennant on the ground are
 * drawn with the things they belong to (joustBoard.tsx) and move on the
 * same clock.
 *
 * Built to be read from above: the striped oval of the horse cloth, the
 * horse's head poking out in front of it, the plume on the helm and the
 * long banded lance. Each figure is two draw calls. Moved on a scenery
 * tick that allocates nothing (sceneryClock.ts), and never over the
 * tray.
 */

/** One trip up the strip and back, in seconds: sixteen each way and four to turn at each end. */
export const RIDE_SECONDS = 40;
const RIDE = 0.4;
const TURN = 0.1;

const ease = (x: number) => x * x * (3 - 2 * x);

/** Where a knight is along his strip at `u` of the way through his trip (0..1): z. */
export function rideZ(u: number): number {
  const v = ((u % 1) + 1) % 1;
  if (v < RIDE) return KNIGHT_Z_NEAR + (KNIGHT_Z_FAR - KNIGHT_Z_NEAR) * ease(v / RIDE);
  if (v < RIDE + TURN) return KNIGHT_Z_FAR;
  if (v < RIDE * 2 + TURN) return KNIGHT_Z_FAR + (KNIGHT_Z_NEAR - KNIGHT_Z_FAR) * ease((v - RIDE - TURN) / RIDE);
  return KNIGHT_Z_NEAR;
}

/** Which way he faces, in radians about +y (0 is toward the player). He turns about at each end. */
export function rideHeading(u: number): number {
  const v = ((u % 1) + 1) % 1;
  if (v < RIDE) return Math.PI;
  if (v < RIDE + TURN) return Math.PI + Math.PI * ease((v - RIDE) / TURN);
  if (v < RIDE * 2 + TURN) return 0;
  return Math.PI * ease((v - RIDE * 2 - TURN) / TURN);
}

/** How far his lance is up over his head, 0..1: only while he turns. */
export function rideWave(u: number): number {
  const v = ((u % 1) + 1) % 1;
  if (v >= RIDE && v < RIDE + TURN) return Math.sin(((v - RIDE) / TURN) * Math.PI);
  if (v >= RIDE * 2 + TURN) return Math.sin(((v - RIDE * 2 - TURN) / TURN) * Math.PI);
  return 0;
}

export function JoustLife() {
  return (
    <group>
      <Knight x={KNIGHT_LANE_X} offset={0} a={NAVY} b={CREAM} plume={GOLD} horse="#a8703e" mane="#3a2a1e" blaze="#f4ecd8" blazon="quarter" />
      <Knight x={-KNIGHT_LANE_X} offset={0.5} a={MAROON} b={CREAM} plume={FOREST} horse="#ece6d8" mane="#4a4248" blazon="fess" />
      <Herald />
    </group>
  );
}

function Knight({ x, offset, a, b, plume, horse, mane, blaze, blazon }: {
  x: number;
  offset: number;
  a: string;
  b: string;
  plume: string;
  horse: string;
  mane: string;
  /** A white stripe down the horse's face, on a dark horse. */
  blaze?: string;
  blazon: Blazon;
}) {
  const body = useBuilt(() => {
    const cloth = striped(0.14, 0.215, 0.25, 6, a, b);
    const parts: Part[] = [
      // The horse he wears: a striped cloth round his waist, longer than it is wide, a brass hem.
      { g: cloth, p: [0, 0.29, 0.02], s: [0.88, 1, 1.5] },
      { g: cyl(0.14, 0.14, 0.02, 12), p: [0, 0.41, 0.02], s: [0.88, 1, 1.5], c: a },
      { g: new THREE.TorusGeometry(0.215, 0.012, 5, 18), p: [0, 0.17, 0.02], r: [Math.PI / 2, 0, 0], s: [0.88, 1.5, 1], c: GOLD },
      // His own two legs under it, and his boots.
      rod([-0.06, 0.3, 0], [-0.065, 0.03, 0], 0.03, '#6f7884'),
      rod([0.06, 0.3, 0], [0.065, 0.03, 0], 0.03, '#6f7884'),
      { g: box(0.06, 0.04, 0.11), p: [-0.065, 0.02, 0.02], c: '#3a3340' },
      { g: box(0.06, 0.04, 0.11), p: [0.065, 0.02, 0.02], c: '#3a3340' },
      /*
        The horse's neck and head on the front of it: stuffed, and big for
        the size of him, because from above the head IS the horse. A dark
        mane all the way down the top of the neck, a forelock, two ears,
        eyes on top, a pale muzzle, a brass bridle and the reins back to
        his hands. (The first head was a slim one on a slim neck, and on a
        white horse it was a goose.)
      */
      rod([0, 0.34, 0.25], [0, 0.63, 0.46], 0.075, horse, 0.06, 8),
      { g: ball(0.088, 10, 8), p: [0, 0.655, 0.57], r: [0.55, 0, 0], s: [0.95, 0.9, 1.85], c: horse },
      { g: ball(0.058, 8, 6), p: [0, 0.585, 0.7], s: [0.95, 0.8, 1], c: '#d9b9a0' },
      { g: cone(0.03, 0.1, 5), p: [-0.047, 0.775, 0.485], r: [-0.2, 0, 0.25], c: horse },
      { g: cone(0.03, 0.1, 5), p: [0.047, 0.775, 0.485], r: [-0.2, 0, -0.25], c: horse },
      { g: box(0.052, 0.07, 0.36), p: [0, 0.645, 0.35], r: [-0.95, 0, 0], c: mane },
      { g: ball(0.042, 6, 5), p: [0, 0.755, 0.535], s: [0.9, 0.8, 1.6], c: mane },
      { g: ball(0.017, 6, 5), p: [-0.07, 0.695, 0.6], c: '#1e1a1a' },
      { g: ball(0.017, 6, 5), p: [0.07, 0.695, 0.6], c: '#1e1a1a' },
      { g: new THREE.TorusGeometry(0.064, 0.01, 5, 12), p: [0, 0.615, 0.665], r: [0.55, 0, 0], c: GOLD },
      rod([-0.055, 0.62, 0.65], [-0.17, 0.5, 0.07], 0.008, '#6b4a2a', 0.008, 4),
      rod([0.055, 0.62, 0.65], [0.13, 0.55, 0.08], 0.008, '#6b4a2a', 0.008, 4),
      // The tail behind.
      { g: ball(0.05, 8, 6), p: [0, 0.3, -0.36], r: [-0.6, 0, 0], s: [0.6, 0.6, 2], c: mane },
      // The knight: a surcoat with a band across it, steel shoulders, his reins hand.
      { g: cyl(0.082, 0.1, 0.23, 10), p: [0, 0.525, 0], c: a },
      { g: cyl(0.092, 0.097, 0.05, 10), p: [0, 0.53, 0], c: b },
      { g: ball(0.052, 8, 6), p: [-0.105, 0.63, 0], c: STEEL },
      { g: ball(0.052, 8, 6), p: [0.105, 0.63, 0], c: STEEL },
      rod([-0.11, 0.61, 0], [-0.17, 0.5, 0.07], 0.028, STEEL),
      // The helm: a steel barrel with a rounded top, a slit to see through, a brass band and a plume.
      { g: cyl(0.068, 0.074, 0.115, 10), p: [0, 0.715, 0], c: STEEL },
      { g: ball(0.068, 10, 6), p: [0, 0.772, 0], s: [1, 0.62, 1], c: STEEL },
      { g: cyl(0.071, 0.072, 0.016, 10), p: [0, 0.762, 0], c: GOLD },
      { g: box(0.085, 0.014, 0.02), p: [0, 0.725, 0.066], c: '#20242c' },
      { g: ball(0.036, 8, 6), p: [0, 0.83, -0.01], s: [0.75, 1.3, 1], c: plume },
      { g: ball(0.036, 8, 6), p: [0, 0.855, -0.06], r: [-0.6, 0, 0], s: [0.7, 1.2, 1.5], c: plume },
      { g: ball(0.03, 8, 6), p: [0, 0.84, -0.125], r: [-1.1, 0, 0], s: [0.65, 1, 1.6], c: plume },
    ];
    // His shield on his left arm, its face turned up and out.
    if (blaze) parts.push({ g: ball(0.03, 6, 5), p: [0, 0.715, 0.615], r: [0.55, 0, 0], s: [0.75, 0.35, 2.4], c: blaze });
    const sh = shield(blazon, a, b);
    sh.scale(0.25, 0.25, 0.25);
    sh.rotateX(-0.75);
    sh.rotateY(-Math.PI / 2 + 0.25);
    parts.push({ g: sh, p: [-0.2, 0.5, 0.06] });
    return fuse(parts);
  }, [a, b, plume, horse, mane, blaze, blazon]);

  const arm = useBuilt(
    () =>
      fuse([
        rod([-0.02, 0.03, 0], [0.03, -0.06, 0.1], 0.028, STEEL),
        { g: ball(0.034, 8, 6), p: [0.03, -0.06, 0.1], c: '#6f7884' },
        ...lance([0.04, -0.06, -0.28], [0.04, -0.06, 0.92], a, b, 0.02),
      ]),
    [a, b],
  );

  const group = useRef<THREE.Group | null>(null);
  const rock = useRef<THREE.Group | null>(null);
  const hand = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = group.current;
      if (!g) return;
      const u = t / RIDE_SECONDS + offset;
      const wave = rideWave(u);
      const trot = t * 6.2 + offset * 9;
      g.position.set(x, 0, rideZ(u));
      g.rotation.y = rideHeading(u);
      const r = rock.current;
      if (r) {
        // A hobby horse canters: up and down, and rocking nose to tail. He stands in the stirrups to wave.
        r.position.y = Math.abs(Math.sin(trot)) * 0.045 * (1 - wave * 0.6) + wave * 0.03;
        r.rotation.x = Math.sin(trot * 2) * 0.07 * (1 - wave) - wave * 0.16;
      }
      const h = hand.current;
      if (h) {
        // The lance is carried couched, its head up; at each end it goes up over his head and waves.
        h.rotation.x = -0.42 - wave * 0.85 + Math.sin(trot) * 0.03;
        h.rotation.z = wave * 0.3 * Math.sin(t * 5.1 + offset * 7);
      }
    },
    [x, offset],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={group} scale={KNIGHT_SCALE}>
      <group ref={rock}>
        <mesh geometry={body}>
          <meshStandardMaterial vertexColors roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={hand} geometry={arm} position={[0.125, 0.6, 0]}>
          <meshStandardMaterial vertexColors roughness={0.55} />
        </mesh>
      </group>
    </group>
  );
}

/** How far the herald's trumpet is raised, 0..1: a fanfare of four seconds, every thirteen. */
export function fanfare(t: number): number {
  const u = ((t % 13) + 13) % 13;
  if (u > 4.4) return 0;
  return ease(Math.min(1, u / 0.7)) * ease(Math.min(1, (4.4 - u) / 0.7));
}

/**
 * The herald: hose of two colours, a tabard quartered navy and cream
 * with a brass belt, a soft cap with a feather, and a long trumpet with
 * a little banner hung from it. He stands beyond the far right corner
 * of the ground and faces the middle of it.
 */
function Herald() {
  const body = useBuilt(() =>
    fuse([
      rod([-0.05, 0.27, 0], [-0.055, 0.03, 0], 0.034, NAVY),
      rod([0.05, 0.27, 0], [0.055, 0.03, 0], 0.034, CREAM),
      { g: box(0.065, 0.04, 0.13), p: [-0.055, 0.02, 0.025], c: '#5b432e' },
      { g: box(0.065, 0.04, 0.13), p: [0.055, 0.02, 0.025], c: '#5b432e' },
      { g: striped(0.13, 0.165, 0.15, 2, NAVY, CREAM, false), p: [0, 0.325, 0], r: [0, Math.PI / 2, 0] },
      { g: striped(0.1, 0.13, 0.15, 2, CREAM, NAVY, false), p: [0, 0.475, 0], r: [0, Math.PI / 2, 0] },
      { g: new THREE.TorusGeometry(0.132, 0.012, 5, 16), p: [0, 0.4, 0], r: [Math.PI / 2, 0, 0], c: GOLD },
      { g: ball(0.07, 10, 8), p: [0, 0.625, 0], c: '#e8c4a0' },
      // The cap, pulled to one side, and its feather.
      { g: ball(0.078, 10, 6), p: [0.012, 0.685, -0.01], s: [1.2, 0.42, 1.15], c: MAROON },
      { g: cone(0.018, 0.17, 5), p: [0.07, 0.75, -0.05], r: [-0.7, 0, -0.5], c: CREAM },
    ]),
  );
  const horn = useBuilt(() => {
    const flag = fuse([
      { g: box(0.012, 0.24, 0.22), p: [0, -0.13, 0.27], c: NAVY },
      { g: box(0.014, 0.1, 0.1), p: [0, -0.13, 0.27], r: [Math.PI / 4, 0, 0], c: GOLD },
      { g: box(0.014, 0.03, 0.22), p: [0, -0.02, 0.27], c: GOLD },
    ]);
    flag.rotateZ(1.0);
    return fuse([
      rod([0, 0, 0.02], [0, 0, 0.5], 0.011, GOLD),
      { g: cyl(0.075, 0.013, 0.15, 12), p: [0, 0, 0.56], r: [Math.PI / 2, 0, 0], c: GOLD },
      { g: new THREE.TorusGeometry(0.075, 0.008, 5, 14), p: [0, 0, 0.635], c: '#e6c460' },
      { g: flag },
      // Both hands on it.
      rod([-0.1, -0.07, -0.06], [-0.01, -0.01, 0.16], 0.026, NAVY),
      rod([0.1, -0.07, -0.06], [0.01, -0.01, 0.26], 0.026, CREAM),
    ]);
  });
  const group = useRef<THREE.Group | null>(null);
  const hand = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const up = fanfare(t);
      const g = group.current;
      if (g) {
        g.rotation.x = -up * 0.12;
        g.position.y = up * 0.03 * Math.abs(Math.sin(t * 4.2));
      }
      const h = hand.current;
      if (h) h.rotation.x = 0.5 - up * 1.0 + up * 0.04 * Math.sin(t * 9);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[HERALD.x, 0, HERALD.z]} rotation={[0, Math.atan2(-HERALD.x * 0.6, 3.2), 0]} scale={1.4}>
      <group ref={group}>
        <mesh geometry={body}>
          <meshStandardMaterial vertexColors roughness={0.75} />
        </mesh>
        <mesh ref={hand} geometry={horn} position={[0, 0.6, 0.07]}>
          <meshStandardMaterial vertexColors roughness={0.4} metalness={0.25} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

