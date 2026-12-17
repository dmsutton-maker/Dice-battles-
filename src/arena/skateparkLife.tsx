import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, hoop, rod, useBuilt, type Part } from './fairKit';
import { boardParts, CORAL, CREAM, helmetParts, MUSTARD, SEAFOAM, STEEL, STEEL_DARK } from './skateparkBoard';
import {
  BOOMBOX, DOG, dogLook, GRIND_REACH, GRIND_STOP, grindAt, grindHeight, GROUND, hopAt, jit, kickAt, KID_SCALE, LEDGE, NOTE_RISE, noteAt, NOTES, noteSize,
  RAMP, RAMP_REACH, RAMP_ROLL, RAMP_SKIN, rampAt, rampRide, ROCK_TIP, rockAt, rockLift, SCOOT, scootAt, scootHeading, turnedAcross, VERT, wagAt,
} from './skateparkPlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Skate Park's life (coin shop, built 14 Dec 2026): three kids on
 * boards, one on a scooter, a dog and a boombox.
 *
 * In the left-hand strip a kid in a seafoam helmet rolls the mini ramp:
 * up one curve, back through the flat and up the other, all four wheels
 * on the wood the whole way, quick through the flat and all but still
 * at the top of each curve, never turning round and never reaching the
 * lip. In the right-hand strip a kid in a mustard helmet rides fast at
 * the grind ledge, hops the board up over its end and onto the rail,
 * slides along it with the board turned across and slowing, hops down
 * and rolls out, and comes back the same way: every hop is a hand high
 * and every landing is on the wheels. On the vert ramp's deck on the
 * far corner a third kid waits a turn, rocking a board under one foot.
 * Across the front a kid on a scooter pushes along the path and back,
 * surging with each push, and the dog sitting by the cones turns its
 * head to watch, its tail going. Drawn notes drift up from the boombox
 * (there is no sound).
 *
 * Nobody is ever in what they ride, and no two keep the same pace
 * (David, 15 Dec 2026): skateparkPlace.ts says where and how fast.
 *
 * All of it on a timer: scenery is told nothing about the game.
 *
 * Built to be read from above: a kid is a round helmet with a stripe,
 * two shoulders, two arms held out, and a board; the dog is a tan back,
 * a head with two dark ears and a pale muzzle. Moved on scenery ticks
 * that allocate nothing (sceneryClock.ts).
 */

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const CX = innerWidth / 2 + wallThickness / 2;
const CZ = innerDepth / 2 + wallThickness / 2;
const PI = Math.PI;

function Fused({ geo, rough = 0.7 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the kids ─────────────────────────────────────────────────────── */

/** What one kid wears. */
export interface Kit {
  helmet: string;
  shirt: string;
  shorts: string;
  skin: string;
}
export const KITS: Record<'ramp' | 'grind' | 'scoot' | 'wait', Kit> = {
  ramp: { helmet: SEAFOAM, shirt: '#f4efe2', shorts: '#4f6f8f', skin: '#e2b48c' },
  grind: { helmet: MUSTARD, shirt: '#cf7f72', shorts: '#4a5563', skin: '#a8754f' },
  scoot: { helmet: '#8c7fba', shirt: '#86c2b6', shorts: '#55657c', skin: '#f0c8a0' },
  wait: { helmet: CORAL, shirt: '#7f9fc0', shorts: '#e9e2d0', skin: '#8d5a3c' },
};
const PAD = '#f3ead8';
/** How big a kid's helmet is, before scaling: a helmet is most of what the camera overhead sees of a kid, and a kid's helmet is big on them (review, 14 Dec 2026). */
export const HELMET_R = 0.09;
/** How high a board's deck is: where a kid's feet are. */
export const DECK_TOP = 0.06;

/**
 * A kid standing on a board that lies along z, feet apart on it and
 * body turned sideways the way a skater stands: shoes, bare legs with
 * knee pads, shorts, a shirt, both arms held out along the board for
 * balance with elbow pads and wrist guards, and a helmet, which with
 * the shoulders and the arms is most of what the camera sees. Measured
 * from the top of the board.
 */
export function skaterParts(kit: Kit): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.115, 0.036, 0.06), p: [0.012, 0.018, s * 0.1], c: '#3a3e46' });
    parts.push({ g: box(0.119, 0.012, 0.064), p: [0.012, 0.006, s * 0.1], c: PAD });
    parts.push(rod([0, 0.03, s * 0.1], [0.012, 0.13, s * 0.085], 0.03, kit.skin, 0.034, 7));
    parts.push(rod([0.012, 0.13, s * 0.085], [0, 0.22, s * 0.05], 0.036, kit.skin, 0.04, 7));
    parts.push({ g: ball(0.044, 8, 6), p: [0.022, 0.13, s * 0.086], c: PAD });
    // An arm: the sleeve, the elbow pad, the forearm, the wrist guard and the hand.
    parts.push(rod([0, 0.375, s * 0.1], [0.012, 0.36, s * 0.16], 0.034, kit.shirt, 0.03, 7));
    parts.push({ g: ball(0.036, 8, 6), p: [0.012, 0.36, s * 0.162], c: PAD });
    parts.push(rod([0.012, 0.36, s * 0.162], [0.03, 0.345, s * 0.205], 0.026, kit.skin, 0.024, 7));
    parts.push({ g: ball(0.5, 8, 6), p: [0.032, 0.344, s * 0.21], s: [0.055, 0.04, 0.06], c: PAD });
  }
  parts.push({ g: ball(0.5, 10, 7), p: [0, 0.235, 0], s: [0.16, 0.11, 0.2], c: kit.shorts });
  parts.push({ g: cyl(0.07, 0.08, 0.13, 10), p: [0, 0.31, 0], c: kit.shirt });
  parts.push({ g: ball(0.5, 12, 8), p: [0, 0.375, 0], s: [0.15, 0.085, 0.25], c: kit.shirt });
  parts.push({ g: ball(0.06, 10, 8), p: [0.008, 0.43, 0.008], c: kit.skin });
  parts.push({ g: fuse(helmetParts(kit.helmet, HELMET_R)), p: [0, 0.418, 0] });
  return parts;
}

const boardGeo = (color: string, seed: number) => {
  // boardParts lies along x: a skater's lies along z.
  const g = fuse(boardParts(color, seed));
  g.rotateY(PI / 2);
  return g;
};

/** The kid on the mini ramp: back and forth from curve to curve, the wheels on the wood and the kid leaning with the board. */
function RampSkater() {
  const ref = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(skaterParts(KITS.ramp)));
  const deckGeo = useBuilt(() => boardGeo(CORAL, 3));
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const c = rampAt(t);
      // Both axles on the ramp: the board bridges the curve, tipped by however much higher its leading wheels stand.
      const ride = rampRide(c);
      g.position.set(RAMP.x, GROUND + RAMP_SKIN + RAMP_ROLL + ride.y, RAMP.z + ride.z);
      g.rotation.x = -ride.pitch;
      // Knees bent through the flat, where the speed is; standing taller toward the top of the curve.
      if (body.current) body.current.scale.y = 0.9 + 0.1 * Math.min(1, Math.abs(c) / RAMP_REACH);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref} scale={KID_SCALE}>
      <Fused geo={deckGeo} rough={0.7} />
      <group ref={body} position={[0, DECK_TOP, 0]}>
        <Fused geo={bodyGeo} rough={0.8} />
      </group>
    </group>
  );
}

/** How far across the rail the board is turned while it slides, in radians. */
export const SLIDE_TURN = 1.25;

/** The kid at the grind ledge: rolls up, hops on, slides the rail with the board turned across it, hops off, rolls out, and back. */
function GrindSkater() {
  const ref = useRef<THREE.Group | null>(null);
  const deck = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(skaterParts(KITS.grind)));
  const deckGeo = useBuilt(() => boardGeo(SEAFOAM, 8));
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const s = grindAt(t);
      const across = turnedAcross(s);
      g.position.set(LEDGE.x, GROUND + grindHeight(s), LEDGE.z + s);
      if (deck.current) deck.current.rotation.y = across * SLIDE_TURN;
      if (body.current) {
        // The body turns a little with the board; the knees come up in the hop, and give where the run stops and starts.
        body.current.rotation.y = across * 0.35;
        const air = Math.sin(hopAt(s) * PI);
        const stopped = 1 - Math.min(1, (GRIND_REACH - Math.abs(s)) / GRIND_STOP);
        body.current.scale.y = 1 - 0.1 * air * air - 0.08 * stopped;
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref} scale={KID_SCALE}>
      <group ref={deck}>
        <Fused geo={deckGeo} rough={0.7} />
      </group>
      <group ref={body} position={[0, DECK_TOP, 0]}>
        <Fused geo={bodyGeo} rough={0.8} />
      </group>
    </group>
  );
}

/** How far from the middle of the board a foot stands. */
export const FOOT_OUT = 0.1;
/** How big the waiting kid is drawn: a little smaller than the ones in the strips, up on the deck. */
export const WAIT_SCALE = 1.4;

/** The kid waiting on the vert ramp's deck: one foot on the ground, the other rocking a board. */
function WaitingSkater() {
  const deck = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(skaterParts(KITS.wait)));
  const deckGeo = useBuilt(() => boardGeo(MUSTARD, 14));
  const tick = useMemo(
    () => (t: number) => {
      const k = rockAt(t);
      const tip = k * ROCK_TIP;
      if (deck.current) {
        // Tipped about its middle and lifted by as much as its lower wheels would otherwise be in the deck.
        deck.current.rotation.x = tip;
        deck.current.position.y = rockLift(tip);
      }
      if (body.current) {
        body.current.rotation.y = k * 0.12;
        // The feet ride the high side of the board.
        body.current.position.y = DECK_TOP + rockLift(tip) + FOOT_OUT * Math.abs(Math.sin(tip));
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[-CX + VERT.kidX, wallHeight + VERT.rise + 0.022, -CZ + VERT.kidZ]} rotation={[0, 0.5, 0]} scale={WAIT_SCALE}>
      <group ref={deck}>
        <Fused geo={deckGeo} rough={0.7} />
      </group>
      <group ref={body} position={[0, DECK_TOP, 0]}>
        <Fused geo={bodyGeo} rough={0.8} />
      </group>
    </group>
  );
}

/* ── the scooter ──────────────────────────────────────────────────── */

/** Where the pushing leg hangs from, measured from the scooter's deck. */
export const HIP = { x: 0.055, y: 0.2, z: -0.01 } as const;

/**
 * A kid on a scooter facing +z: the scooter's narrow deck with a wheel
 * at each end, its stem and the bar across the top; one foot on the
 * deck, the body leaned forward, both hands on the bar, a helmet.
 * (The other leg is its own piece: it pushes.)
 */
export function scooterParts(kit: Kit): Part[] {
  const parts: Part[] = [
    { g: box(0.075, 0.018, 0.36), p: [0, 0.05, 0], c: SEAFOAM },
    { g: box(0.06, 0.004, 0.2), p: [0, 0.061, -0.02], c: '#3c4049' },
    rod([0, 0.05, 0.19], [0, 0.4, 0.15], 0.014, STEEL_DARK, 0.014, 6),
    rod([-0.13, 0.4, 0.15], [0.13, 0.4, 0.15], 0.016, STEEL, 0.016, 6),
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: cyl(0.038, 0.038, SCOOT_WHEEL_WIDE * 2, 10), p: [0, 0.038, s * 0.2], r: [0, 0, PI / 2], c: PAD });
    parts.push({ g: cyl(0.02, 0.02, 0.05, 6), p: [s * 0.12, 0.4, 0.15], r: [0, 0, PI / 2], c: '#3a3e46' });
    // The arms, down and forward to the bar.
    parts.push(rod([s * 0.1, 0.4, 0.03], [s * 0.115, 0.39, 0.09], 0.032, kit.shirt, 0.03, 7));
    parts.push({ g: ball(0.034, 8, 6), p: [s * 0.115, 0.39, 0.092], c: PAD });
    parts.push(rod([s * 0.115, 0.39, 0.092], [s * 0.12, 0.405, 0.145], 0.025, kit.skin, 0.024, 7));
  }
  // The standing leg.
  parts.push({ g: box(0.06, 0.036, 0.115), p: [-0.012, 0.079, 0.0], c: '#3a3e46' });
  parts.push(rod([-0.012, 0.09, -0.01], [-0.04, 0.22, 0], 0.032, kit.skin, 0.038, 7));
  parts.push({ g: ball(0.042, 8, 6), p: [-0.022, 0.16, 0.012], c: PAD });
  parts.push({ g: ball(0.5, 10, 7), p: [0, 0.25, 0], s: [0.2, 0.11, 0.16], c: kit.shorts });
  parts.push({ g: cyl(0.07, 0.08, 0.13, 10), p: [0, 0.325, 0.015], r: [0.25, 0, 0], c: kit.shirt });
  parts.push({ g: ball(0.5, 12, 8), p: [0, 0.39, 0.03], s: [0.25, 0.085, 0.15], c: kit.shirt });
  parts.push({ g: ball(0.06, 10, 8), p: [0, 0.445, 0.05], c: kit.skin });
  parts.push({ g: fuse(helmetParts(kit.helmet, HELMET_R)), p: [0, 0.443, 0.045] });
  return parts;
}

/** The pushing leg, measured from the hip: thigh, knee pad, shin and shoe, the foot just off the ground beside the deck. */
export function kickLegParts(kit: Kit): Part[] {
  return [
    rod([0, 0, 0], [0.02, -0.09, -0.02], 0.038, kit.skin, 0.034, 7),
    { g: ball(0.042, 8, 6), p: [0.024, -0.09, -0.012], c: PAD },
    rod([0.02, -0.09, -0.02], [0.03, -0.175, -0.05], 0.032, kit.skin, 0.03, 7),
    { g: box(0.06, 0.036, 0.115), p: [0.03, -0.18, -0.04], c: '#3a3e46' },
  ];
}

/** How far out to the side of the scooter the outside of the pushing foot is, before scaling. */
export const FOOT_SIDE = 0.125;
/** Half the width of a scooter wheel, before scaling. */
export const SCOOT_WHEEL_WIDE = 0.015;
/** How far the pushing leg swings back, in radians. */
export const KICK_SWING = 0.75;

/** The kid on the scooter: along the path across the front and back, pushing with one foot, turning round at each end. */
function ScooterRider() {
  const ref = useRef<THREE.Group | null>(null);
  const leg = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => fuse(scooterParts(KITS.scoot)));
  const legGeo = useBuilt(() => fuse(kickLegParts(KITS.scoot)));
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const heading = scootHeading(t);
      // Leaning into the turn: lifted by as much as the low edge of the wheels would otherwise be in the path.
      const lean = -0.12 * heading * (1 - Math.abs(heading)) * 4;
      // Facing along the path one way or the other; in a turn it comes round through facing the player, a step out toward the pads.
      g.position.set(scootAt(t), GROUND + SCOOT_WHEEL_WIDE * KID_SCALE * Math.abs(Math.sin(lean)), SCOOT.z + 0.12 * (1 - Math.abs(heading)));
      g.rotation.y = heading * (PI / 2);
      g.rotation.z = lean;
      if (leg.current) {
        leg.current.rotation.x = kickAt(t) * KICK_SWING;
        // Leaned toward the pushing foot, the foot is drawn up by as much as the lean would put it in the path.
        leg.current.position.y = HIP.y + FOOT_SIDE * Math.max(0, -Math.tan(lean));
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref} scale={KID_SCALE}>
      <Fused geo={geo} rough={0.75} />
      <group ref={leg} position={[HIP.x, HIP.y, HIP.z]}>
        <Fused geo={legGeo} rough={0.8} />
      </group>
    </group>
  );
}

/* ── the dog ──────────────────────────────────────────────────────── */

const COAT = '#c9995c';
const COAT_DARK = '#8a5f38';
const MUZZLE = '#f3e6cf';
/** Which way the dog's body faces: toward the middle of the path the scooter rides. Its head turns the rest of the way. */
export const DOG_FACING = 0.75;
/** Where the dog's head turns about, measured from where it sits. */
export const DOG_NECK = { y: 0.25, z: 0.07 } as const;
/** How far the tail swings, in radians. */
export const WAG_SWING = 0.7;

/** A dog sitting on the origin and facing +z: haunches, an upright chest with a pale bib, two front legs, a coral collar. */
export function dogBodyParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.5, 12, 8), p: [0, 0.075, -0.06], s: [0.24, 0.15, 0.24], c: COAT },
    { g: ball(0.5, 12, 8), p: [0, 0.14, 0.04], s: [0.17, 0.24, 0.16], c: COAT },
    { g: ball(0.5, 8, 6), p: [0, 0.13, 0.1], s: [0.1, 0.16, 0.06], c: MUZZLE },
    { g: ball(0.5, 8, 6), p: [0.06, 0.1, -0.1], s: [0.1, 0.1, 0.13], c: COAT_DARK },
    { g: hoop(0.062, 0.016, 12, 5), p: [0, 0.225, 0.06], c: CORAL },
  ];
  for (const s of [-1, 1]) {
    parts.push(rod([s * 0.045, 0.14, 0.1], [s * 0.05, 0.02, 0.13], 0.026, COAT, 0.024, 6));
    parts.push({ g: ball(0.5, 7, 5), p: [s * 0.05, 0.015, 0.145], s: [0.055, 0.03, 0.07], c: MUZZLE });
    parts.push({ g: ball(0.5, 7, 5), p: [s * 0.105, 0.02, 0.02], s: [0.06, 0.035, 0.11], c: COAT });
  }
  return parts;
}

/** The dog's head, measured from its neck and facing +z: a round skull, a pale muzzle with a dark nose, two eyes on top, two dark ears that hang, a patch over one eye. */
export function dogHeadParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.078, 12, 9), p: [0, 0.04, 0.0], s: [1, 0.9, 1], c: COAT },
    { g: ball(0.5, 9, 7), p: [0, 0.022, 0.075], s: [0.085, 0.065, 0.1], c: MUZZLE },
    { g: ball(0.02, 7, 5), p: [0, 0.04, 0.125], c: '#2c3038' },
    { g: ball(0.5, 7, 5), p: [0.034, 0.078, 0.03], s: [0.06, 0.05, 0.06], c: COAT_DARK },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: ball(0.012, 6, 4), p: [s * 0.032, 0.092, 0.048], c: '#2c3038' });
    parts.push({ g: ball(0.5, 8, 6), p: [s * 0.078, 0.03, -0.012], s: [0.045, 0.1, 0.075], r: [0, 0, s * 0.35], c: COAT_DARK });
  }
  return parts;
}

/** The dog: sitting by the cones, its head following the scooter along the path and back, its tail going. */
function Dog() {
  const head = useRef<THREE.Group | null>(null);
  const tail = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(dogBodyParts()));
  const headGeo = useBuilt(() => fuse(dogHeadParts()));
  const tailGeo = useBuilt(() =>
    fuse([rod([0, 0, 0], [0, 0.02, -0.11], 0.024, COAT, 0.018, 6), { g: ball(0.02, 6, 5), p: [0, 0.022, -0.12], c: MUZZLE }]),
  );
  const tick = useMemo(
    () => (t: number) => {
      if (head.current) {
        head.current.rotation.y = dogLook(t) - DOG_FACING;
        // A tilt of the head as the scooter goes by closest.
        head.current.rotation.z = 0.12 * Math.sin(t * 0.9);
      }
      if (tail.current) tail.current.rotation.y = wagAt(t) * WAG_SWING;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[DOG.x, GROUND, DOG.z]} rotation={[0, DOG_FACING, 0]} scale={DOG.scale}>
      <Fused geo={bodyGeo} rough={0.95} />
      <group ref={head} position={[0, DOG_NECK.y, DOG_NECK.z]}>
        <Fused geo={headGeo} rough={0.95} />
      </group>
      <group ref={tail} position={[0, 0.03, -0.17]}>
        <Fused geo={tailGeo} rough={0.95} />
      </group>
    </group>
  );
}

/* ── the notes ────────────────────────────────────────────────────── */

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const NOTE_HUES = [new THREE.Color('#2f3445'), new THREE.Color('#b85f50'), new THREE.Color('#2f3445')];

/** A drawn note lying face up, the way the camera sees it: a round head, a stem, a flag. A shape, not a letter. */
export function noteParts(): Part[] {
  const flat = (g: THREE.BufferGeometry) => {
    g.rotateX(-PI / 2);
    return g;
  };
  return [
    { g: flat(new THREE.CircleGeometry(0.34, 12)), p: [-0.2, 0, 0.5], s: [1.25, 1, 1], r: [0, 0.35, 0] },
    { g: flat(new THREE.PlaneGeometry(0.13, 1.15)), p: [0.15, 0, -0.06] },
    { g: flat(new THREE.PlaneGeometry(0.5, 0.2)), p: [0.36, 0, -0.5], r: [0, -0.5, 0] },
  ];
}

/**
 * The notes over the boombox: each swells out of nothing, drifts up and
 * to one side, rocks a little and thins to nothing again, one after
 * another. One instanced mesh; nothing appears or goes in a frame.
 */
function Notes() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => fuse(noteParts()));
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < NOTES; i++) {
        const k = noteAt(t, i);
        const side = jit(i, 1) - 0.5;
        V.set(BOOMBOX.x - 0.06 + side * 0.22 + Math.sin(k * 4 + i) * 0.06, GROUND + BOOMBOX.top + 0.12 + k * NOTE_RISE, BOOMBOX.z - 0.05 - k * 0.3 + side * 0.1);
        Q.setFromEuler(E.set(0, 0.3 * Math.sin(k * 6 + i * 2), 0));
        S.setScalar(Math.max(noteSize(k) * 0.17, 0.0001));
        mesh.setMatrixAt(i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      for (let i = 0; i < NOTES; i++) mesh.setColorAt(i, NOTE_HUES[i % NOTE_HUES.length]);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, NOTES]} geometry={geo} frustumCulled={false}>
      <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

export function SkateparkLife() {
  return (
    <group>
      <RampSkater />
      <GrindSkater />
      <WaitingSkater />
      <ScooterRider />
      <Dog />
      <Notes />
    </group>
  );
}
