import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { LIGHT, MazeGrounds, NEW, sunHatParts, TUB_BALL } from './hedgemazeBoard';
import {
  butterflyAt, butterflyHeading, BUTTERFLIES, clippingAt, CLIPPINGS, FAR_KID, FAR_WALK, farKidAt, GARDENER, GROUND, jit, KID_SCALE, lookBack, MEET_AT,
  NEAR_KID, NEAR_WALK, nearKidAt, PART_AT, RABBIT, rabbitHeading, rabbitHop, rabbitOut, rabbitSitUp, rabbitSize, rabbitTuck, rabbitX, rabbitZ, ROUND, snipAt, TOPIARY,
  turned, walking, waveSwing, waveUp, wingFold,
} from './hedgemazePlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Hedge Maze's life (coin shop, built 14 Dec 2026): two children,
 * a gardener, a rabbit and butterflies, and the maze they are in.
 *
 * In the left-hand corridor a child in a sun hat sets out from the far
 * end and a child in a striped shirt from the player's end; each comes
 * up against the same hedge, from its own side, at the same moment:
 * a dead end. They wave to each other over it, and each turns and walks
 * back the way it came. In the right-hand corridor the gardener stands
 * at a tub and clips the ball of box in it: four snips of the shears,
 * a step back to look, and again, the clippings falling. A rabbit
 * slips out from under the board's near hedge, hops along the gravel
 * across the front, sits up to look about, hops back and slips under
 * the hedge again: it is never there, or gone, out in the open.
 * Nobody who walks touches a hedge, as the game's camera sees them
 * (hedgemazePlace.ts says where each turns round, and why). Butterflies
 * keep to the roses along the outside of the walls and over the gate
 * arch. (The fountain's water is with the fountain, in
 * hedgemazeBoard.tsx.)
 *
 * All of it on a timer: scenery is told nothing about the game.
 *
 * Built to be read from above: a child is a hat or a head of hair, two
 * shoulders and two arms; the gardener is a wide straw hat with the
 * shears held out in front of it; the rabbit is a brown back, two long
 * ears and a white tail. Moved on scenery ticks that allocate nothing
 * (sceneryClock.ts).
 */

const PI = Math.PI;

function Fused({ geo, rough = 0.85 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the children ─────────────────────────────────────────────────── */

/** What one child wears. */
export interface Outfit {
  top: string;
  bottom: string;
  skin: string;
  hair: string;
  hat: boolean;
  dress: boolean;
}
export const OUTFITS: Record<'far' | 'near', Outfit> = {
  far: { top: '#6f8fb8', bottom: '#6f8fb8', skin: '#e6bd96', hair: '#6a4a30', hat: true, dress: true },
  near: { top: '#c9705c', bottom: '#44536b', skin: '#a9764f', hair: '#33261d', hat: false, dress: false },
};
/** Where a child's arm hangs from, and a leg, measured from the ground it stands on. */
export const SHOULDER = { x: 0.105, y: 0.355 } as const;
export const HIP = { x: 0.045, y: 0.2 } as const;
/** How far a leg and an arm swing in a stride, in radians, and how far up a waving arm goes. */
export const STRIDE = 0.55;
export const WAVE_LIFT = 2.5;

/**
 * A child standing on the origin and facing +z, without its arms and
 * legs: a body (a dress, or a shirt over shorts), a round head, and on
 * it a sun hat with a ribbon or a head of dark hair. With the shoulders
 * and the arms, the head is most of what the camera sees.
 */
export function kidBodyParts(o: Outfit): Part[] {
  const parts: Part[] = [];
  if (o.dress) parts.push({ g: cyl(0.06, 0.12, 0.2, 10), p: [0, 0.25, 0], c: o.bottom });
  else {
    parts.push({ g: ball(0.5, 10, 6), p: [0, 0.215, 0], s: [0.19, 0.1, 0.14], c: o.bottom });
    parts.push({ g: cyl(0.068, 0.078, 0.13, 10), p: [0, 0.29, 0], c: o.top });
    // Two pale stripes round the shirt.
    for (const y of [0.27, 0.315]) parts.push({ g: cyl(0.076, 0.079, 0.016, 10), p: [0, y, 0], c: '#f0e2cc' });
  }
  parts.push({ g: ball(0.5, 12, 7), p: [0, 0.36, 0], s: [0.25, 0.085, 0.14], c: o.top });
  parts.push({ g: ball(0.062, 10, 8), p: [0, 0.435, 0.006], c: o.skin });
  if (o.hat) parts.push({ g: fuse(sunHatParts(0.118)), p: [0, 0.462, 0], r: [0, PI / 2, 0] });
  else {
    parts.push({ g: new THREE.SphereGeometry(0.066, 10, 5, 0, PI * 2, 0, PI * 0.56), p: [0, 0.44, -0.004], c: o.hair });
    // A tuft that stands up at the crown.
    parts.push({ g: ball(0.022, 6, 4), p: [0.01, 0.5, -0.02], c: o.hair });
  }
  return parts;
}
/** An arm, measured from the shoulder it hangs from: a sleeve, a bare forearm and a hand. */
export function kidArmParts(o: Outfit): Part[] {
  return [
    rod([0, 0, 0], [0.012, -0.07, 0.006], 0.03, o.top, 0.027, 6),
    rod([0.012, -0.07, 0.006], [0.016, -0.14, 0.02], 0.024, o.skin, 0.022, 6),
    { g: ball(0.028, 7, 5), p: [0.016, -0.155, 0.024], c: o.skin },
  ];
}
/** A leg, measured from the hip: bare, a sock and a shoe. */
export function kidLegParts(o: Outfit): Part[] {
  return [
    rod([0, 0, 0], [0, -0.15, 0], 0.03, o.skin, 0.026, 6),
    { g: cyl(0.028, 0.028, 0.03, 6), p: [0, -0.15, 0], c: '#f0e8d8' },
    { g: box(0.055, 0.034, 0.1), p: [0, -0.183, 0.018], c: o.dress ? '#8a5a44' : '#3f4650' },
  ];
}

/**
 * One of the two children in the left-hand corridor: walks out along it
 * to the hedge across it, stands and waves over the hedge to the other,
 * turns and walks home, and turns again there.
 */
function Kid({ which }: { which: 'far' | 'near' }) {
  const far = which === 'far';
  const outfit = OUTFITS[which];
  const ref = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const armL = useRef<THREE.Group | null>(null);
  const armR = useRef<THREE.Group | null>(null);
  const legL = useRef<THREE.Group | null>(null);
  const legR = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(kidBodyParts(outfit)), [which]);
  const armGeo = useBuilt(() => fuse(kidArmParts(outfit)), [which]);
  const legGeo = useBuilt(() => fuse(kidLegParts(outfit)), [which]);
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const walk = far ? FAR_WALK : NEAR_WALK;
      const leave = MEET_AT - walk;
      const z = far ? farKidAt(t) : nearKidAt(t);
      const gait = walking(t, ROUND, leave, walk, PART_AT);
      const step = Math.sin(t * 7.2 + (far ? 0 : 1.3));
      g.position.set(far ? FAR_KID.x : NEAR_KID.x, GROUND + Math.abs(step) * 0.012 * gait, z);
      // The far child's way out is toward the player; the near child's is away.
      g.rotation.y = (far ? 0 : PI) + PI * turned(t, ROUND, leave, walk, PART_AT);
      const swing = step * STRIDE * gait;
      if (legL.current) legL.current.rotation.x = swing;
      if (legR.current) legR.current.rotation.x = -swing;
      if (armL.current) armL.current.rotation.x = -swing * 0.8;
      const up = waveUp(t);
      if (armR.current) {
        armR.current.rotation.x = swing * 0.8 * (1 - up);
        armR.current.rotation.z = up * (WAVE_LIFT + 0.3 * waveSwing(t + (far ? 0 : 0.4)));
      }
      // Up on its toes a little while it waves.
      if (body.current) body.current.position.y = up * 0.012;
    },
    [far],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref} scale={KID_SCALE}>
      <group ref={body}>
        <Fused geo={bodyGeo} />
        <group ref={armL} position={[-SHOULDER.x, SHOULDER.y, 0]} scale={[-1, 1, 1]}>
          <Fused geo={armGeo} />
        </group>
        <group ref={armR} position={[SHOULDER.x, SHOULDER.y, 0]}>
          <Fused geo={armGeo} />
        </group>
      </group>
      <group ref={legL} position={[-HIP.x, HIP.y, 0]}>
        <Fused geo={legGeo} />
      </group>
      <group ref={legR} position={[HIP.x, HIP.y, 0]}>
        <Fused geo={legGeo} />
      </group>
    </group>
  );
}

/* ── the gardener ─────────────────────────────────────────────────── */

const APRON = '#5f7f5a';
const SHIRT = '#4f6f80';
const GLOVE = '#c79a5a';
const STEEL = '#cfd6d8';
/** Where the shears' pivot is, measured from where the gardener stands, facing +z: out in front, at the height of the ball of box. */
export const SHEARS = { y: 0.36, z: 0.3, blade: 0.2, open: 0.55 } as const;

/**
 * The gardener standing on the origin and facing +z: boots, trousers, a
 * green apron over a cream shirt, both arms held out in front to the
 * shears, gloves, and a wide straw hat that is most of what the camera
 * sees. (The shears are their own pieces: they open and shut.)
 */
export function gardenerParts(): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.06, 0.04, 0.12), p: [s * 0.05, 0.02, 0.015], c: '#4a3a2c' });
    parts.push(rod([s * 0.05, 0.04, 0], [s * 0.045, 0.23, 0], 0.036, '#6b6250', 0.04, 6));
    // An arm: the sleeve out from the shoulder, the forearm in to the shears, the glove on the handle.
    parts.push(rod([s * 0.115, 0.375, 0.01], [s * 0.1, 0.33, 0.12], 0.034, SHIRT, 0.03, 6));
    parts.push(rod([s * 0.1, 0.33, 0.12], [s * 0.05, SHEARS.y + 0.005, SHEARS.z - 0.09], 0.028, SHIRT, 0.026, 6));
    parts.push({ g: ball(0.032, 7, 5), p: [s * 0.045, SHEARS.y + 0.004, SHEARS.z - 0.075], c: GLOVE });
  }
  parts.push({ g: cyl(0.075, 0.085, 0.17, 10), p: [0, 0.3, 0], c: SHIRT });
  parts.push({ g: box(0.13, 0.19, 0.02), p: [0, 0.27, 0.078], c: APRON });
  parts.push({ g: ball(0.5, 12, 7), p: [0, 0.385, 0], s: [0.27, 0.09, 0.15], c: SHIRT });
  // The apron's two straps over the shoulders.
  for (const s of [-1, 1]) parts.push({ g: box(0.026, 0.012, 0.15), p: [s * 0.05, 0.432, 0.0], c: APRON });
  parts.push({ g: ball(0.064, 10, 8), p: [0, 0.46, 0.01], c: '#d9a880' });
  parts.push({ g: fuse(sunHatParts(0.15)), p: [0, 0.49, 0], r: [0, -PI / 2, 0] });
  return parts;
}
/** One half of the shears, measured from the pivot and pointing along +z: a long steel blade, and a wooden handle back toward the hand. */
export function shearParts(): Part[] {
  return [
    { g: box(0.028, 0.008, SHEARS.blade), p: [0.008, 0, SHEARS.blade / 2], c: STEEL },
    { g: box(0.014, 0.01, 0.045), p: [0.004, 0, SHEARS.blade - 0.01], r: [0, 0.25, 0], c: '#e3e8ea' },
    rod([0, 0, 0], [0.03, 0, -0.085], 0.012, '#8a6a48', 0.012, 4),
  ];
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const WINGS = { x: 0, y: 0, z: 0 };

/** The gardener, clipping the ball of box in the tub: four snips, a step back to look, and again; the clippings fall. */
function Gardener() {
  const ref = useRef<THREE.Group | null>(null);
  const bladeL = useRef<THREE.Group | null>(null);
  const bladeR = useRef<THREE.Group | null>(null);
  const bits = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => fuse(gardenerParts()));
  const shear = useBuilt(() => fuse(shearParts()));
  const bit = useBuilt(() => {
    const g = new THREE.CircleGeometry(0.03, 4);
    g.rotateX(-PI / 2);
    return g;
  });
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const back = lookBack(t);
      // Facing the tub, which is toward the far end. Stood back half a step, and leaned back, to look.
      g.position.set(GARDENER.x, GROUND, GARDENER.z + back * 0.1);
      g.rotation.set(back * 0.1, PI, 0);
      const open = snipAt(t) * SHEARS.open;
      if (bladeL.current) bladeL.current.rotation.y = open;
      if (bladeR.current) bladeR.current.rotation.y = -open;
      const mesh = bits.current;
      if (!mesh) return;
      for (let i = 0; i < CLIPPINGS; i++) {
        const k = clippingAt(t, i);
        const side = jit(i, 1) - 0.5;
        // From the ball of box down to the gravel, drifting a little to one side, turning as it falls.
        V.set(TOPIARY.x + side * 0.3, GROUND + TUB_BALL.y * (1 - k * k) + 0.02, TOPIARY.z + TUB_BALL.r + 0.04 + k * 0.12);
        Q.setFromEuler(E.set(k * 5 + i, k * 3, 0));
        S.setScalar(Math.max(0.0001, Math.sin(Math.min(1, k * 1.2) * PI) * (1 - back)));
        mesh.setMatrixAt(i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = bits.current;
    if (mesh) {
      for (let i = 0; i < CLIPPINGS; i++) mesh.setColorAt(i, BIT_HUES[i % BIT_HUES.length]);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <group>
      <group ref={ref} scale={GARDENER.scale}>
        <Fused geo={geo} />
        <group ref={bladeL} position={[0, SHEARS.y, SHEARS.z]}>
          <Fused geo={shear} rough={0.4} />
        </group>
        <group ref={bladeR} position={[0, SHEARS.y - 0.006, SHEARS.z]} scale={[-1, 1, 1]}>
          <Fused geo={shear} rough={0.4} />
        </group>
      </group>
      <instancedMesh ref={bits} args={[undefined, undefined, CLIPPINGS]} geometry={bit} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.9} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}
const BIT_HUES = [new THREE.Color(NEW), new THREE.Color(LIGHT)];

/* ── the rabbit ───────────────────────────────────────────────────── */

const FUR = '#7a5c44';
const FUR_DARK = '#5f4634';
const FUR_PALE = '#efe6d2';

/** A rabbit on the origin and facing +z, without its ears: a round back, haunches, a white tail, a head with a pale nose and two dark eyes on top. */
export function rabbitBodyParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.5, 10, 7), p: [0, 0.075, -0.02], s: [0.15, 0.14, 0.24], c: FUR },
    { g: ball(0.5, 9, 6), p: [0, 0.08, -0.09], s: [0.17, 0.15, 0.16], c: FUR_DARK },
    { g: ball(0.036, 7, 5), p: [0, 0.085, -0.17], c: FUR_PALE },
    { g: ball(0.5, 9, 7), p: [0, 0.125, 0.1], s: [0.11, 0.1, 0.13], c: FUR },
    { g: ball(0.5, 6, 4), p: [0, 0.105, 0.155], s: [0.06, 0.045, 0.05], c: FUR_PALE },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: ball(0.012, 5, 4), p: [s * 0.038, 0.155, 0.125], c: '#2a2420' });
    parts.push({ g: ball(0.5, 6, 4), p: [s * 0.055, 0.02, 0.07], s: [0.045, 0.035, 0.08], c: FUR_PALE });
  }
  return parts;
}
/** One ear, measured from where it joins the head, standing up and a little back: brown outside, pale inside. */
export function rabbitEarParts(): Part[] {
  return [
    { g: ball(0.5, 7, 5), p: [0, 0.07, -0.012], s: [0.042, 0.16, 0.03], c: FUR_DARK },
    { g: ball(0.5, 6, 4), p: [0, 0.07, -0.003], s: [0.022, 0.12, 0.02], c: '#e2bfae' },
  ];
}

/** How much flatter the rabbit lies as it goes under the hedge, and how far back its ears are laid, in radians. */
export const TUCK_FLAT = 0.3;
export const EARS_BACK = 0.85;
/** Where an ear joins the head, measured from where the rabbit sits. */
export const EAR_AT = { x: 0.03, y: 0.165, z: 0.075 } as const;

/** The rabbit: out from under the near hedge, along the gravel in hops, up on its haunches to look about, and back under the hedge it came from. */
function Rabbit() {
  const ref = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const earL = useRef<THREE.Group | null>(null);
  const earR = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(rabbitBodyParts()));
  const earGeo = useBuilt(() => fuse(rabbitEarParts()));
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const k = rabbitOut(t);
      g.position.set(rabbitX(k), GROUND + rabbitHop(k), rabbitZ(k));
      g.rotation.y = rabbitHeading(t);
      g.scale.setScalar(Math.max(0.0001, RABBIT.scale * rabbitSize(t)));
      const up = rabbitSitUp(t);
      // Going under the hedge, and coming out from under it: flat to the ground, its ears laid back.
      const tuck = rabbitTuck(k);
      if (body.current) {
        // Sitting up: the whole of it tipped back onto its haunches. In a hop: stretched out a little.
        body.current.rotation.x = -up * 0.75 + (rabbitHop(k) / 0.13) * 0.16;
        body.current.scale.y = 1 - TUCK_FLAT * tuck;
      }
      const twitch = up * 0.22 * Math.sin(t * 6.1);
      if (earL.current) earL.current.rotation.set(-0.5 + up * 0.35 - EARS_BACK * tuck, 0, 0.22 + twitch);
      if (earR.current) earR.current.rotation.set(-0.5 + up * 0.35 - EARS_BACK * tuck, 0, -0.22 + twitch * 0.6);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref}>
      <group ref={body}>
        <Fused geo={bodyGeo} rough={0.95} />
        <group ref={earL} position={[-EAR_AT.x, EAR_AT.y, EAR_AT.z]}>
          <Fused geo={earGeo} rough={0.95} />
        </group>
        <group ref={earR} position={[EAR_AT.x, EAR_AT.y, EAR_AT.z]}>
          <Fused geo={earGeo} rough={0.95} />
        </group>
      </group>
    </group>
  );
}

/* ── the butterflies ──────────────────────────────────────────────── */

/** How long a butterfly's wing is, and how far up it folds, in radians. */
export const WING = { reach: 0.16, fold: 1.15 } as const;
const WING_HUES = ['#efd683', '#ecb9ab', '#a9c6e6', '#efe4c8', '#e3a9bd', '#efd683'].map((c) => new THREE.Color(c));

/**
 * One wing, lying flat and reaching out along +x from the butterfly's
 * middle: a fore wing and a hind wing, a darker tip, and half of the
 * thin dark body down the hinge. The colors are multiplied by each
 * butterfly's own.
 */
export function wingParts(): Part[] {
  const flat = (g: THREE.BufferGeometry) => {
    g.rotateX(-PI / 2);
    return g;
  };
  const R = WING.reach;
  return [
    { g: flat(new THREE.CircleGeometry(R * 0.62, 7)), p: [R * 0.5, 0, -R * 0.3], s: [1, 1, 0.8], c: '#ffffff' },
    { g: flat(new THREE.CircleGeometry(R * 0.46, 6)), p: [R * 0.38, 0, R * 0.36], c: '#f2f2f2' },
    { g: flat(new THREE.CircleGeometry(R * 0.2, 5)), p: [R * 0.82, 0.001, -R * 0.42], c: '#8a8078' },
    { g: flat(new THREE.PlaneGeometry(R * 0.12, R * 1.25)), p: [R * 0.06, 0.001, 0], c: '#4a4038' },
  ];
}

/**
 * The butterflies: each keeps to its own roses, going round in a slow
 * figure of eight, its two wings opening and shutting. One instanced
 * mesh, two wings to a butterfly.
 */
function Butterflies() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => fuse(wingParts()));
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < BUTTERFLIES.length; i++) {
        butterflyAt(t, i, WINGS);
        const heading = butterflyHeading(t, i);
        const fold = wingFold(t, i) * WING.fold;
        V.set(WINGS.x, WINGS.y, WINGS.z);
        // The right wing lifts about the hinge one way, the left (mirrored) the other.
        Q.setFromEuler(E.set(0, heading, fold, 'YXZ'));
        mesh.setMatrixAt(i * 2, M.compose(V, Q, S.set(1, 1, 1)));
        Q.setFromEuler(E.set(0, heading, -fold, 'YXZ'));
        mesh.setMatrixAt(i * 2 + 1, M.compose(V, Q, S.set(-1, 1, 1)));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      for (let i = 0; i < BUTTERFLIES.length * 2; i++) mesh.setColorAt(i, WING_HUES[Math.floor(i / 2) % WING_HUES.length]);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, BUTTERFLIES.length * 2]} geometry={geo} frustumCulled={false}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

export function HedgemazeLife() {
  return (
    <group>
      <MazeGrounds />
      <Kid which="far" />
      <Kid which="near" />
      <Gardener />
      <Rabbit />
      <Butterflies />
    </group>
  );
}
