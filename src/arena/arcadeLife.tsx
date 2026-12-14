import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cyl, fuse, hoop, rod, useBuilt, type Part } from './fairKit';
import { PLAYED_KIND, PLAYED_SEED, ScreenSprites, standScreen, ticketParts } from './arcadeBoard';
import {
  GROUND, HOCKEY, HOCKEY_KID, jit, KID_SCALE, MALLET_IN, malletX, PLAY_KID, PLAYED, popAt, popHeight, POPS, popSize, puckX, puckZ, SNACKS, stickAt, tapAt,
  TICKET_LENGTH, ticketAt, ticketFall, ticketOut, TICKETS, TICKETS_AT, ticketSize,
} from './arcadePlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Arcade's life (coin shop, built 14 Dec 2026): two kids, a puck,
 * a strip of tickets and a kettle of popcorn.
 *
 * In the left-hand aisle a puck slides about the air-hockey table at
 * one steady speed, coming off the rails at the angle it met them; a
 * kid in a cap at the near end follows it with a mallet, and the
 * mallet at the far end follows it by itself, as the far mallet of an
 * air-hockey table in an arcade always seems to. Further along, a
 * strip of tickets feeds out of the ticket machine, a ticket's length
 * at a time, curls down and joins the heap on the carpet. In the
 * right-hand aisle a kid stands at a cabinet, one hand on the stick
 * and the other going from button to button, and the dot on the
 * screen in front of them bounces about; and at the snack counter
 * popcorn hops out of the kettle.
 *
 * (The games on the cabinets round the board, the lamps along their
 * marquees, the balls on the two rolling lanes and the claw in the
 * claw machine are in arcadeBoard.tsx, with the things they belong
 * to.)
 *
 * All of it on a timer: scenery is told nothing about the game.
 *
 * Built to be read from above: a kid is a round cap with a brim, two
 * shoulders and two arms held out in front. Moved on scenery ticks
 * that allocate nothing (sceneryClock.ts).
 */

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
export interface Outfit {
  cap: string;
  shirt: string;
  pants: string;
  skin: string;
}
export const OUTFITS: Record<'hockey' | 'play', Outfit> = {
  hockey: { cap: '#e9bb62', shirt: '#7fb8c9', pants: '#4a5270', skin: '#a8754f' },
  play: { cap: '#6fd0c8', shirt: '#e9a0b8', pants: '#55606e', skin: '#f0c8a0' },
};
/** Where an arm hangs from, measured from between the kid's feet (`x` is doubled for the other one). */
export const SHOULDER = { x: 0.125, y: 0.36, z: 0.01 } as const;
/** How far in front of the shoulder a hand is, and how far below it. */
export const HAND = { z: 0.2, y: -0.06 } as const;

/**
 * A kid standing on the origin and facing +z, without arms: shoes,
 * legs, a shirt wide across the shoulders, a head, and a cap with its
 * brim to the front, which with the shoulders is most of what the
 * camera sees.
 */
export function kidParts(o: Outfit): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.055, 0.034, 0.11), p: [s * 0.05, 0.017, 0.015], c: '#f1ece0' });
    parts.push({ g: box(0.058, 0.012, 0.114), p: [s * 0.05, 0.006, 0.015], c: '#3a3e46' });
    parts.push(rod([s * 0.05, 0.03, 0], [s * 0.045, 0.2, 0], 0.03, o.pants, 0.036, 6));
  }
  parts.push({ g: ball(0.5, 9, 6), p: [0, 0.215, 0], s: [0.19, 0.11, 0.15], c: o.pants });
  parts.push({ g: cyl(0.066, 0.076, 0.13, 9), p: [0, 0.29, 0], c: o.shirt });
  parts.push({ g: ball(0.5, 10, 6), p: [0, 0.36, 0], s: [0.29, 0.085, 0.15], c: o.shirt });
  parts.push({ g: ball(0.066, 9, 7), p: [0, 0.43, 0.012], c: o.skin });
  // The cap: a dome, a button on top, the brim out in front.
  parts.push({ g: new THREE.SphereGeometry(0.073, 10, 5, 0, PI * 2, 0, PI / 2), p: [0, 0.438, 0.008], c: o.cap });
  parts.push({ g: cyl(0.062, 0.066, 0.012, 9), p: [0, 0.445, 0.075], s: [1, 1, 0.75], c: o.cap });
  parts.push({ g: ball(0.012, 5, 4), p: [0, 0.512, 0.008], c: '#f1ece0' });
  return parts;
}

/** An arm, measured from its shoulder and reaching forward (+z): a sleeve, a forearm, a hand. */
export function armParts(o: Outfit): Part[] {
  return [
    rod([0, 0, 0], [0, -0.05, 0.09], 0.034, o.shirt, 0.03, 6),
    rod([0, -0.05, 0.09], [0, HAND.y, HAND.z - 0.02], 0.026, o.skin, 0.023, 6),
    { g: ball(0.5, 7, 5), p: [0, HAND.y, HAND.z], s: [0.055, 0.04, 0.06], c: o.skin },
  ];
}

/** How far a tapping hand lifts off its button, in radians at the shoulder. */
export const TAP_SWING = 0.3;

/** The kid at the cabinet: facing it, one hand on the stick, the other going from one button to the next. */
function PlayKid() {
  const left = useRef<THREE.Group | null>(null);
  const right = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(kidParts(OUTFITS.play)));
  const armGeo = useBuilt(() => fuse(armParts(OUTFITS.play)));
  const tick = useMemo(
    () => (t: number) => {
      const stick = stickAt(t);
      // The hand on the stick goes from side to side with it; the body leans a little the same way, as kids do.
      if (left.current) left.current.rotation.y = stick * 0.22;
      if (body.current) body.current.rotation.z = stick * 0.05;
      if (right.current) {
        const up = 1 - Math.max(tapAt(t, 0), tapAt(t, 1));
        right.current.rotation.x = -up * TAP_SWING;
        // From one button to the other and back.
        right.current.rotation.y = (tapAt(t, 0) - tapAt(t, 1)) * 0.2;
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[PLAY_KID.x, GROUND, PLAY_KID.z]} rotation={[0, PI, 0]} scale={KID_SCALE}>
      <group ref={body}>
        <Fused geo={bodyGeo} rough={0.85} />
        <group ref={left} position={[SHOULDER.x, SHOULDER.y, SHOULDER.z]}>
          <Fused geo={armGeo} rough={0.85} />
        </group>
        <group ref={right} position={[-SHOULDER.x, SHOULDER.y, SHOULDER.z]}>
          <Fused geo={armGeo} rough={0.85} />
        </group>
      </group>
    </group>
  );
}

/* ── the air hockey ───────────────────────────────────────────────── */

/** A mallet seen from above: a wide felt foot, a round grip standing in the middle of it. */
export function malletParts(color: string): Part[] {
  return [
    { g: cyl(0.062, 0.066, 0.022, 12), p: [0, 0.011, 0], c: color },
    { g: hoop(0.05, 0.008, 12, 4), p: [0, 0.024, 0], c: '#f1ece0' },
    { g: cyl(0.028, 0.034, 0.05, 9), p: [0, 0.045, 0], c: color },
    { g: ball(0.028, 8, 5), p: [0, 0.07, 0], s: [1, 0.6, 1], c: '#f1ece0' },
  ];
}
/** The puck: a flat round with a ring on it. */
export function puckParts(): Part[] {
  return [
    { g: cyl(HOCKEY.puck, HOCKEY.puck, 0.014, 12), p: [0, 0.007, 0], c: '#e0a53a' },
    { g: hoop(HOCKEY.puck * 0.62, 0.005, 10, 3), p: [0, 0.014, 0], c: '#7a5416' },
  ];
}

/** Which way the kid at the air hockey faces: up the table, away from the player. */
const HOCKEY_FACING = PI;

/** The air hockey: the puck, the two mallets, and the kid whose hand is on the near one. */
function HockeyPlay() {
  const puck = useRef<THREE.Group | null>(null);
  const near = useRef<THREE.Group | null>(null);
  const far = useRef<THREE.Group | null>(null);
  const arm = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const puckGeo = useBuilt(() => fuse(puckParts()));
  const nearGeo = useBuilt(() => fuse(malletParts('#c9608f')));
  const farGeo = useBuilt(() => fuse(malletParts('#3f8f96')));
  const bodyGeo = useBuilt(() => fuse(kidParts(OUTFITS.hockey)));
  const armGeo = useBuilt(() => fuse(armParts(OUTFITS.hockey)));
  const endZ = HOCKEY.length / 2 - MALLET_IN;
  const tick = useMemo(
    () => (t: number) => {
      if (puck.current) puck.current.position.set(HOCKEY.x + puckX(t), GROUND + HOCKEY.top - 0.004, HOCKEY.z + puckZ(t));
      const nx = malletX(t, 1);
      if (near.current) near.current.position.set(HOCKEY.x + nx, GROUND + HOCKEY.top - 0.004, HOCKEY.z + endZ);
      if (far.current) far.current.position.set(HOCKEY.x + malletX(t, -1), GROUND + HOCKEY.top - 0.004, HOCKEY.z - endZ);
      // The kid's reaching arm swings at the shoulder to keep its hand on the mallet. The kid faces away from the
      // player, so its own left and right are the world's the other way round.
      if (arm.current) {
        const dx = -nx / KID_SCALE - -SHOULDER.x;
        const dz = (HOCKEY_KID.z - (HOCKEY.z + endZ)) / KID_SCALE - SHOULDER.z;
        arm.current.rotation.y = Math.atan2(dx, dz);
        arm.current.scale.z = Math.hypot(dx, dz) / 0.2;
      }
      if (body.current) body.current.rotation.y = -nx * 0.5;
    },
    [endZ],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <group ref={puck}>
        <Fused geo={puckGeo} rough={0.4} />
      </group>
      <group ref={near}>
        <Fused geo={nearGeo} rough={0.5} />
      </group>
      <group ref={far}>
        <Fused geo={farGeo} rough={0.5} />
      </group>
      <group position={[HOCKEY_KID.x, GROUND, HOCKEY_KID.z]} rotation={[0, HOCKEY_FACING, 0]} scale={KID_SCALE}>
        <group ref={body}>
          <Fused geo={bodyGeo} rough={0.85} />
        </group>
        <group ref={arm} position={[-SHOULDER.x, SHOULDER.y, SHOULDER.z]}>
          <Fused geo={armGeo} rough={0.85} />
        </group>
        {/* The other hand rests on the rail. */}
        <group position={[SHOULDER.x, SHOULDER.y, SHOULDER.z]} rotation={[0, -0.25, 0]}>
          <Fused geo={armGeo} rough={0.85} />
        </group>
      </group>
    </group>
  );
}

/* ── the tickets ──────────────────────────────────────────────────── */

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const V = new THREE.Vector3();
const S = new THREE.Vector3();

/**
 * The strip of tickets coming out of the ticket machine: one instanced
 * mesh. The strip moves a ticket's length every so often and never
 * stops; the newest ticket comes out of the dark of the slot and the
 * oldest thins away into the heap, so nothing appears or goes in a
 * frame.
 */
function TicketStrip() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => fuse(ticketParts(TICKET_LENGTH, 0.055)));
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < TICKETS; i++) {
        const d = (ticketAt(t, i) - 0.5) * TICKET_LENGTH;
        const out = ticketOut(Math.max(d, 0));
        const fall = ticketFall(Math.max(d, 0));
        // Which way it tips: down the curl, level again on the carpet.
        const slope = Math.atan2(ticketFall(d + 0.03) - ticketFall(Math.max(d - 0.03, 0)), ticketOut(d + 0.03) - ticketOut(Math.max(d - 0.03, 0)));
        V.set(TICKETS_AT.x, GROUND + TICKETS_AT.slot - fall + 0.004, TICKETS_AT.z + TICKETS_AT.front + out);
        Q.setFromEuler(E.set(slope, 0, 0));
        const size = Math.max(ticketSize(d), 0.0001);
        S.set(size, size, size * Math.max(0.42, Math.cos(slope) + 0.2));
        mesh.setMatrixAt(i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, TICKETS]} geometry={geo} frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/* ── the popcorn ──────────────────────────────────────────────────── */

/** Kernels hopping out of the kettle at the snack counter: each swells out of nothing, hops out over the rim and is gone as it lands on the heap. */
function Popcorn() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < POPS; i++) {
        const k = popAt(t, i);
        const a = jit(i, 1) * PI * 2 + Math.floor(t / 2.6 + i / POPS) * 2.4;
        const r = 0.03 + k * 0.1;
        V.set(SNACKS.x + SNACKS.kettleX + Math.cos(a) * r, GROUND + SNACKS.kettleY + 0.03 + popHeight(k), SNACKS.z + SNACKS.kettleZ + Math.sin(a) * r);
        Q.setFromEuler(E.set(k * 5 + i, k * 3, 0));
        S.setScalar(Math.max(popSize(k), 0.0001));
        mesh.setMatrixAt(i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, POPS]} frustumCulled={false}>
      <icosahedronGeometry args={[0.026, 0]} />
      <meshStandardMaterial color="#f6ecc8" roughness={0.9} flatShading />
    </instancedMesh>
  );
}

/* ── the game being played ────────────────────────────────────────── */

/** What moves on the screen of the cabinet the kid is at. */
function PlayedScreen() {
  const panels = useMemo(() => [standScreen(PLAYED.width, PLAYED.depth, PLAYED.deck)], []);
  const kinds = useMemo(() => [PLAYED_KIND], []);
  const seeds = useMemo(() => [PLAYED_SEED], []);
  return (
    <group position={[PLAYED.x, GROUND, PLAYED.z]}>
      <ScreenSprites panels={panels} kinds={kinds} seeds={seeds} />
    </group>
  );
}

export function ArcadeLife() {
  return (
    <group>
      <HockeyPlay />
      <PlayKid />
      <PlayedScreen />
      <TicketStrip />
      <Popcorn />
    </group>
  );
}
