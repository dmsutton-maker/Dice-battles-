import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, hoop, rod, useBuilt, type Part } from './fairKit';
import { aidParts, BLADE, CREAM, hatParts, helmetParts, lampSpots, MUSTARD, PLUM, ROSE, SEAFOAM, SKY } from './icerinkBoard';
import {
  AID, CHILD_SCALE, GROUND, LAMP_SETS, lapAt, LOOP, loopAt, NEAR_SWING, nearCornerAt, PUFF_RISE, puffAt, PUFFS, puffSize, scarfAt, SKATER_SCALE, SKATERS, spinAt, strideAt, twinkleAt, URN,
  type SkaterKind,
} from './icerinkPlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Ice Rink's life (coin shop, built 14 Dec 2026): four skaters on
 * the public loop round the rink, the strings of lamps, and the steam
 * off the hot-chocolate urn.
 *
 * The skaters go round a quarter of a lap apart and all at the one
 * pace, so the spacing between them never changes: a skater in a plum
 * coat with a long scarf out behind; a child in a helmet pushing a
 * skating aid; a skater in rose who turns a slow steady spin, arms out,
 * while gliding on round with the rest; and one in a mustard coat with
 * hands clasped behind. Each leans from one skate to the other as the
 * stride goes, and each scarf ripples. Behind the skate rental they are
 * out of sight for a moment.
 *
 * The lamps along the outside of the wall tops twinkle in three sets,
 * each swelling and fading in its own time, never off and never a
 * flash. Four puffs of steam swell out of the urn on the hut's counter
 * one after another, drift up and away from the board and thin to
 * nothing.
 *
 * All of it on a timer: scenery is told nothing about the game.
 *
 * Built to be read from above: a skater is a bobble hat, two shoulders,
 * two arms with mittens, a scarf, and the pale blades of two skates.
 * Moved on scenery ticks that allocate nothing (sceneryClock.ts).
 */

const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
const CX = innerWidth / 2 + wallThickness / 2;
const CZ = innerDepth / 2 + wallThickness / 2;
const PI = Math.PI;

function Fused({ geo, rough = 0.8 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}

/* ── the skaters ──────────────────────────────────────────────────── */

/** What one skater wears. */
export interface Kit {
  coat: string;
  hat: string;
  band: string;
  scarf: string;
  stripe: string;
  mitten: string;
  legs: string;
  skin: string;
}
export const KITS: Record<SkaterKind, Kit> = {
  glider: { coat: '#7a5c9c', hat: ROSE, band: CREAM, scarf: MUSTARD, stripe: CREAM, mitten: ROSE, legs: '#3c3a52', skin: '#e2b48c' },
  learner: { coat: SEAFOAM, hat: MUSTARD, band: CREAM, scarf: ROSE, stripe: CREAM, mitten: PLUM, legs: '#4a4a66', skin: '#f0c8a0' },
  spinner: { coat: '#c76a8c', hat: SKY, band: CREAM, scarf: SEAFOAM, stripe: CREAM, mitten: CREAM, legs: '#3c3a52', skin: '#a8754f' },
  stroller: { coat: '#c99a45', hat: PLUM, band: SEAFOAM, scarf: SKY, stripe: CREAM, mitten: SEAFOAM, legs: '#45425c', skin: '#8d5a3c' },
};
/** Where a scarf hangs from: the back of the neck. And how long each of its two halves is. */
export const NECK = { y: 0.405, z: -0.055 } as const;
export const SCARF_PART = 0.17;

/** One skate on the origin, toe toward +z: a dark boot, a pale cuff, and the blade showing in front of it and behind. */
function skate(x: number, z: number, yaw: number, boot: string): Part {
  const g = fuse([
    { g: box(0.05, 0.05, 0.12), p: [0, 0.045, 0], c: boot },
    { g: ball(0.03, 6, 4), p: [0, 0.045, 0.06], s: [0.85, 0.8, 1], c: boot },
    { g: lid(0.018, 0.19), p: [0, 0.012, 0.005], c: BLADE },
    { g: box(0.012, 0.02, 0.17), p: [0, 0.01, 0.005], c: BLADE },
  ]);
  g.rotateY(yaw);
  g.translate(x, 0, z);
  return { g };
}

/**
 * A skater standing on the origin and facing +z, in the pose their
 * kind skates in: two skates with their blades, legs, a coat with a
 * skirt to it, shoulders, two arms with mittens, a scarf round the
 * neck, a head and a bobble hat (the child has a helmet), which with
 * the shoulders and the arms is most of what the camera sees. (The
 * scarf's tail is its own piece: it ripples.)
 */
export function skaterParts(kind: SkaterKind): Part[] {
  const kit = KITS[kind];
  const parts: Part[] = [];
  const boot = kind === 'spinner' ? '#f0e6d6' : '#34303e';
  // The skates and the legs. A glide: one skate ahead and one out behind; the spinner has one leg lifted out behind.
  const feet: [number, number, number, number][] =
    kind === 'spinner' ? [[-0.035, 0.0, 0, 0]] : kind === 'learner' ? [[-0.06, 0.0, 0.25, 0], [0.06, 0.0, -0.25, 0]] : [[-0.055, 0.06, 0.15, 0], [0.065, -0.09, -0.45, 0]];
  for (const [x, z, yaw] of feet) {
    parts.push(skate(x, z, yaw, boot));
    parts.push(rod([x, 0.06, z], [x * 0.7, 0.24, 0], 0.03, kit.legs, 0.04, 6));
  }
  if (kind === 'spinner') {
    // The free leg, held out behind and a little to the side, its skate in the air.
    parts.push(rod([0.035, 0.24, -0.02], [0.08, 0.2, -0.26], 0.036, kit.legs, 0.028, 6));
    const up = fuse([skate(0, 0, 0, boot)]);
    up.rotateX(-0.25);
    up.translate(0.085, 0.15, -0.3);
    parts.push({ g: up });
  }
  // The coat: its skirt, the body, the shoulders.
  parts.push({ g: cyl(0.075, 0.105, 0.14, 9), p: [0, 0.25, 0], c: kit.coat });
  parts.push({ g: cyl(0.07, 0.078, 0.1, 9), p: [0, 0.34, 0], c: kit.coat });
  parts.push({ g: ball(0.5, 10, 6), p: [0, 0.375, 0], s: [0.25, 0.09, 0.14], c: kit.coat });
  // The arms and the mittens.
  for (const s of [-1, 1]) {
    const shoulder: [number, number, number] = [s * 0.1, 0.375, 0];
    let elbow: [number, number, number];
    let hand: [number, number, number];
    if (kind === 'spinner') {
      elbow = [s * 0.15, 0.38, 0.01];
      hand = [s * 0.2, 0.39, 0.0];
    } else if (kind === 'stroller') {
      elbow = [s * 0.13, 0.31, -0.04];
      hand = [s * 0.035, 0.27, -0.1];
    } else if (kind === 'learner') {
      elbow = [s * 0.12, 0.33, 0.1];
      hand = [s * 0.085, AID.height - 0.004, AID.ahead - 0.004];
    } else {
      elbow = [s * 0.14, 0.32, s * 0.03];
      hand = [s * 0.15, 0.27, s * 0.09];
    }
    parts.push(rod(shoulder, elbow, 0.034, kit.coat, 0.03, 6));
    parts.push(rod(elbow, hand, 0.03, kit.coat, 0.026, 6));
    parts.push({ g: ball(0.036, 7, 5), p: hand, c: kit.mitten });
  }
  // The scarf round the neck, the head, and what is on it.
  parts.push({ g: hoop(0.052, 0.024, 10, 5), p: [0, NECK.y, 0], c: kit.scarf });
  parts.push({ g: ball(0.055, 9, 7), p: [0, 0.445, 0.006], c: kit.skin });
  if (kind === 'learner') parts.push({ g: fuse(helmetParts(kit.hat, 0.07)), p: [0, 0.44, 0] });
  else parts.push({ g: fuse(hatParts(kit.hat, kit.band, 0.058)), p: [0, 0.44, 0] });
  return parts;
}

/** One half of a scarf's tail, hanging from the origin and lying out toward -z: a strip of knitting, striped across; `end` gives it its fringe. */
export function scarfTailParts(kit: Kit, end: boolean): Part[] {
  const L = SCARF_PART;
  const parts: Part[] = [{ g: box(0.058, 0.014, L + 0.01), p: [0, 0, -L / 2], c: kit.scarf }];
  for (let i = 0; i < 2; i++) parts.push({ g: lid(0.058, 0.03), p: [0, 0.008, -L * (0.3 + i * 0.42)], c: kit.stripe });
  if (end) for (let i = 0; i < 3; i++) parts.push({ g: lid(0.012, 0.035), p: [(i - 1) * 0.02, 0.002, -L - 0.02], c: kit.stripe });
  return parts;
}

const P = new THREE.Vector3();

/** How far a skater leans from skate to skate, in radians, and how far they drift across the loop with each stride. */
export const LEAN = 0.11;
export const DRIFT = 0.05;

/**
 * One skater on the loop: round and round at the loop's one pace,
 * leaning from skate to skate, the scarf rippling out behind. The
 * spinner turns steadily while gliding on; the child keeps both skates
 * down behind the aid and does not lean.
 */
function Skater({ index }: { index: number }) {
  const kind = SKATERS[index];
  const kit = KITS[kind];
  const ref = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const tailA = useRef<THREE.Group | null>(null);
  const tailB = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => {
    const parts = skaterParts(kind);
    // The aid goes with the child, as one piece: its runners on the ice, its bar in the child's mittens.
    if (kind === 'learner') {
      const aid = fuse(aidParts(ROSE, AID.width, AID.length, AID.height));
      aid.translate(0, 0, AID.ahead);
      parts.push({ g: aid });
    }
    return fuse(parts);
  }, [kind]);
  const geoA = useBuilt(() => fuse(scarfTailParts(kit, false)), [kind]);
  const geoB = useBuilt(() => fuse(scarfTailParts(kit, true)), [kind]);
  const scale = SKATER_SCALE * (kind === 'learner' ? CHILD_SCALE : 1);
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const stride = kind === 'learner' ? 0 : strideAt(t, index);
      // Between the boards' corner post and the shelter's post there is no room to weave: out a little, and straight.
      const tight = nearCornerAt(lapAt(t, index));
      const heading = loopAt(lapAt(t, index), P, stride * DRIFT * (1 - tight) + NEAR_SWING * tight);
      g.position.set(P.x, GROUND + LOOP.lift, P.z);
      g.rotation.y = heading + (kind === 'spinner' ? spinAt(t) : stride * 0.08);
      if (body.current) body.current.rotation.z = kind === 'spinner' ? 0 : -stride * LEAN;
      if (tailA.current) tailA.current.rotation.y = scarfAt(t, index, 0);
      if (tailB.current) tailB.current.rotation.y = scarfAt(t, index, 1);
    },
    [index, kind],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref} scale={scale}>
      <group ref={body}>
        <Fused geo={geo} rough={0.85} />
        <group ref={tailA} position={[0, NECK.y, NECK.z]} rotation={[0.28, 0, 0]}>
          <Fused geo={geoA} rough={0.95} />
          <group ref={tailB} position={[0, 0, -SCARF_PART]}>
            <Fused geo={geoB} rough={0.95} />
          </group>
        </group>
      </group>
    </group>
  );
}

/* ── the lamps ────────────────────────────────────────────────────── */

const M = new THREE.Matrix4();
const C = new THREE.Color();
/** The colors of the lamps, in turn along a string: warm white, rose, seafoam, gold. */
export const LAMP_HUES = ['#ffe9b8', '#ff9fc0', '#9ff0de', '#ffd27a'] as const;
/** How big a lamp is. */
export const LAMP_R = 0.056;

/**
 * One of the three sets of lamps: every third lamp along the strings,
 * drawn in one call, each its own color, and the whole set swelling
 * and fading together by its material's brightness.
 */
function LampSet({ set }: { set: number }) {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const mat = useRef<THREE.MeshBasicMaterial | null>(null);
  const spots = useMemo(() => lampSpots().filter((l) => l.set === set), [set]);
  const tick = useMemo(
    () => (t: number) => {
      if (mat.current) mat.current.color.setScalar(twinkleAt(t, set));
    },
    [set],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      spots.forEach((l, i) => {
        mesh.setMatrixAt(i, M.makeTranslation(l.p[0], l.p[1], l.p[2]));
        mesh.setColorAt(i, C.set(LAMP_HUES[l.hue]));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [spots, tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} frustumCulled={false}>
      <sphereGeometry args={[LAMP_R, 6, 4]} />
      <meshBasicMaterial ref={mat} color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

/* ── the steam ────────────────────────────────────────────────────── */

const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3();

/**
 * The steam over the urn: each puff swells out of nothing, drifts up
 * and away from the board, and thins to nothing again, one after
 * another. One instanced mesh; nothing appears or goes in a frame.
 */
function Steam() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < PUFFS; i++) {
        const k = puffAt(t, i);
        V.set(-CX + URN.x - k * 0.16 + Math.sin(k * 5 + i * 2) * 0.03, URN.top + 0.07 + k * PUFF_RISE, -CZ + URN.z - k * 0.12);
        S.setScalar(Math.max(puffSize(k) * (0.07 + k * 0.07), 0.0001));
        mesh.setMatrixAt(i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, PUFFS]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#dfe7f2" transparent opacity={0.62} depthWrite={false} />
    </instancedMesh>
  );
}

export function IcerinkLife() {
  return (
    <group>
      {SKATERS.map((kind, i) => (
        <Skater key={kind} index={i} />
      ))}
      {Array.from({ length: LAMP_SETS }, (_v, k) => (
        <LampSet key={k} set={k} />
      ))}
      <Steam />
    </group>
  );
}
