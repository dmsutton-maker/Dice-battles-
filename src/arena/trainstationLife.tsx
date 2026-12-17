import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cyl, fuse, hoop, rod, useBuilt, type Part } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { BLACK, BRASS, CREAM, GREEN, GREEN_DEEP, hatBoxParts, NAVY, STEEL, TRUNK_HUES, trunkParts } from './trainstationBoard';
import {
  CARRIAGE, CARRIAGES, COATS, CROSSING, crossingLampAt, ENGINE, ENGINE_PAINT, flagLiftAt, flagWaveAt, gateAt, GROUND, HAS_CASE, headAt, jit, MASTER, MASTER_SCALE, paceAt,
  passengerPose, PASSENGERS, PEOPLE, PUFF_RISE, PUFF_SECONDS, puffAt, PUFFS, puffSize, trackAt, TRACK_LENGTH, vehicleBehind, vehicleLength, VEHICLES, WHEELBASE,
} from './trainstationPlace';

/**
 * The Train Station's life (coin shop, built 14 Dec 2026): the train,
 * its steam, the crossing gate and the station master.
 *
 * A little steam engine pulls a coach, an open wagon of luggage and a
 * guard's van round the line that runs outside the tray
 * (trainstationBoard.tsx draws it; trainstationPlace.ts is the one sum
 * both use). It slows into the station on the front straight, under the
 * player's nose, stands there a few seconds and pulls out again; a lap
 * takes most of a minute. Every vehicle is steered by both its sets of
 * wheels, so the train bends round the corners the way a train does.
 * Puffs of steam leave the chimney one after another, hang where they
 * were let go and thin away, so they trail back over the train when it
 * is moving and stand in a column when it is not. Behind the ticket
 * office the train is out of sight for a moment.
 *
 * Where the road crosses the line the gate comes down in good time
 * before the engine is there and goes up when the guard's van has gone
 * by, its two lamps taking turns while it is down. On the near wall the
 * station master, in navy with a gold band on his cap, raises a green
 * flag a few seconds before the train is due away and waves it off.
 *
 * The train stops twice a lap: at the station in front of the player,
 * and at the halt on the right-hand side. At each, people get off and
 * people get on (David, 15 Dec 2026): the ones arriving step up out of
 * the coach through the gate in the platform's fence and walk into the
 * waiting shelter, and the ones who were waiting walk to the gate and
 * step down into the coach. They are one instanced mesh, each in a coat
 * of its own, and the cases some of them carry are a second.
 * (The semaphore on the signal box is trainstationBoard.tsx's, on the
 * same clock.)
 *
 * All of it on a timer: scenery is told nothing about the game. Built
 * to be read from above: the engine is a cream cab roof behind a green
 * boiler with brass bands and a black chimney; a coach is its roof.
 * Moved on a scenery tick that allocates nothing (sceneryClock.ts).
 */

const PI = Math.PI;
/** How high above the grass the wheels run: the top of the rails. */
const RAIL_TOP = GROUND + 0.022;

const A = new THREE.Vector3();
const B = new THREE.Vector3();
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3();

function Fused({ geo, rough = 0.5 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the train ────────────────────────────────────────────────────── */

/** A wheel on its axle at (x, z): a dark tire, a colored middle. */
function wheel(x: number, z: number, r: number, hue: string): Part[] {
  return [
    { g: cyl(r, r, 0.034, 14), p: [x, r, z], r: [0, 0, PI / 2], c: '#25272c' },
    { g: cyl(r * 0.68, r * 0.68, 0.036, 10), p: [x, r, z], r: [0, 0, PI / 2], c: hue },
  ];
}

/** A barrel lying along z: a boiler, a roof. `squash` flattens it. */
function barrel(r: number, length: number, n = 16, squash = 1): THREE.BufferGeometry {
  const g = cyl(r, r, length, n);
  g.rotateX(PI / 2);
  if (squash !== 1) g.scale(1, squash, 1);
  return g;
}

/** A band round a barrel lying along z. */
function band(r: number, tube: number): THREE.BufferGeometry {
  const g = hoop(r, tube, 16, 5);
  g.rotateX(PI / 2);
  return g;
}

/**
 * The engine, standing on the rails at the origin, its nose toward +z:
 * 0.74 long, 0.34 wide over the wheels and 0.42 to the top of its
 * chimney (trainstationPlace.ts, ENGINE).
 *
 * A tank engine out of a toy box: a fat green boiler with two brass
 * bands and a brass dome, a black smokebox with a tall chimney capped
 * in brass, a cab at the back under a cream roof, six red-brown wheels
 * with a rod along them and a red buffer beam at each end. From
 * overhead: a cream square, a green barrel with gold stripes, a black
 * round with a gold ring.
 */
export function engineParts(): Part[] {
  const { body, roof, brass, black, beam } = ENGINE_PAINT;
  const parts: Part[] = [];
  // The frame and the running boards, a cream line along their edge.
  parts.push({ g: box(0.2, 0.05, 0.7), p: [0, 0.105, 0], c: black });
  parts.push({ g: box(0.3, 0.018, 0.64), p: [0, 0.14, 0], c: black });
  parts.push({ g: box(0.312, 0.008, 0.62), p: [0, 0.146, 0], c: '#e9dfc4' });
  parts.push({ g: box(0.27, 0.012, 0.6), p: [0, 0.15, 0], c: '#3a3d44' });
  // The wheels: four big ones coupled by a rod, and a small pair in front.
  for (const s of [-1, 1]) {
    parts.push(...wheel(s * 0.152, -0.2, 0.08, beam));
    parts.push(...wheel(s * 0.152, -0.02, 0.08, beam));
    parts.push(...wheel(s * 0.152, 0.2, 0.052, beam));
    parts.push({ g: box(0.012, 0.02, 0.24), p: [s * 0.166, 0.07, -0.11], c: STEEL });
    // A splasher over each big wheel.
    parts.push({ g: box(0.04, 0.03, 0.34), p: [s * 0.14, 0.165, -0.11], c: body });
  }
  // The boiler, its bands, and the smokebox in front of it.
  parts.push({ g: barrel(0.098, 0.38), p: [0, 0.245, 0.07], c: body });
  for (const z of [-0.06, 0.07, 0.2]) parts.push({ g: band(0.1, 0.009), p: [0, 0.245, z], c: brass });
  parts.push({ g: barrel(0.104, 0.09), p: [0, 0.245, 0.3], c: black });
  parts.push({ g: barrel(0.085, 0.012), p: [0, 0.245, 0.348], c: '#3a3d44' });
  parts.push({ g: ball(0.016, 6, 5), p: [0, 0.245, 0.354], c: brass });
  // The chimney, and the brass cap on it.
  parts.push({ g: cyl(0.036, 0.044, 0.1, 12), p: [0, 0.375, ENGINE.chimneyZ + 0.06], c: black });
  parts.push({ g: cyl(0.054, 0.04, 0.03, 12), p: [0, ENGINE.chimneyTop - 0.015, ENGINE.chimneyZ + 0.06], c: brass });
  parts.push({ g: cyl(0.03, 0.03, 0.004, 10), p: [0, ENGINE.chimneyTop + 0.001, ENGINE.chimneyZ + 0.06], c: '#15161a' });
  // The dome, and the safety valve behind it.
  parts.push({ g: cyl(0.05, 0.054, 0.04, 12), p: [0, 0.345, 0.1], c: brass });
  parts.push({ g: ball(0.05, 12, 8), p: [0, 0.365, 0.1], s: [1, 0.8, 1], c: brass });
  parts.push({ g: cyl(0.016, 0.02, 0.05, 8), p: [0, 0.355, -0.04], c: brass });
  // The cab: green sides, a dark window each side and two round ones in front, a cream roof that curves over.
  parts.push({ g: box(0.29, 0.2, 0.2), p: [0, 0.25, -0.25], c: body });
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.006, 0.08, 0.1), p: [s * 0.147, 0.29, -0.25], c: '#22303a' });
    parts.push({ g: cyl(0.03, 0.03, 0.006, 10), p: [s * 0.085, 0.31, -0.148], r: [PI / 2, 0, 0], c: '#22303a' });
  }
  parts.push({ g: barrel(0.168, 0.236, 14, 0.3), p: [0, 0.345, -0.25], c: roof });
  parts.push({ g: box(0.336, 0.012, 0.236), p: [0, 0.35, -0.25], c: roof });
  // A dark line round the roof's edge, so the cream square is a roof and not a label.
  parts.push({ g: box(0.338, 0.008, 0.238), p: [0, 0.342, -0.25], c: '#3a3d44' });
  // The buffer beams and buffers, front and back.
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.3, 0.055, 0.025), p: [0, 0.11, s * 0.345], c: beam });
    for (const x of [-0.1, 0.1]) parts.push({ g: cyl(0.024, 0.024, 0.02, 8), p: [x, 0.11, s * 0.36], r: [PI / 2, 0, 0], c: STEEL });
  }
  return parts;
}

/** What a carriage runs on: a dark frame, four wheels, a buffer beam each end. Its top is at 0.1. */
function underframe(): Part[] {
  const L = CARRIAGE.length;
  const parts: Part[] = [{ g: box(0.24, 0.03, L - 0.03), p: [0, 0.085, 0], c: '#2e3036' }];
  for (const s of [-1, 1]) {
    for (const z of [-0.16, 0.16]) parts.push(...wheel(s * 0.142, z, 0.056, '#8f97a2'));
    parts.push({ g: box(0.26, 0.04, 0.02), p: [0, 0.09, s * (L / 2 - 0.01)], c: '#2e3036' });
  }
  return parts;
}

/**
 * A coach: a painted body with a cream band of windows along each side
 * and a curved roof, a pale strip down the middle of the roof and three
 * vents on it. From overhead: a long rounded lozenge with a stripe.
 */
export function coachParts(body: string, roof: string): Part[] {
  const L = CARRIAGE.length;
  const parts: Part[] = [...underframe()];
  parts.push({ g: box(0.3, 0.14, L - 0.04), p: [0, 0.17, 0], c: body });
  parts.push({ g: box(0.306, 0.055, L - 0.1), p: [0, 0.195, 0], c: '#f1e7cc' });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) parts.push({ g: box(0.006, 0.04, 0.07), p: [s * 0.154, 0.197, -0.165 + i * 0.11], c: '#2c3b48' });
  }
  parts.push({ g: barrel(0.158, L - 0.01, 14, 0.36), p: [0, 0.236, 0], c: roof });
  parts.push({ g: box(0.318, 0.012, L - 0.01), p: [0, 0.238, 0], c: roof });
  parts.push({ g: box(0.085, 0.01, L - 0.08), p: [0, 0.293, 0], c: '#f1e7cc' });
  for (const z of [-0.16, 0, 0.16]) parts.push({ g: cyl(0.02, 0.024, 0.014, 8), p: [0, 0.3, z], c: '#3a3d44' });
  return parts;
}

/**
 * An open wagon: plank sides with cream corner posts, and the luggage
 * in it: two trunks, a suitcase, a hat box and a couple of mail sacks.
 * From overhead: a frame of planks round rectangles and a round.
 */
export function wagonParts(body: string, lip: string): Part[] {
  const L = CARRIAGE.length;
  const parts: Part[] = [...underframe()];
  parts.push({ g: box(0.3, 0.02, L - 0.04), p: [0, 0.11, 0], c: '#6d5240' });
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.024, 0.1, L - 0.04), p: [s * 0.145, 0.17, 0], c: body });
    parts.push({ g: box(0.03, 0.014, L - 0.03), p: [s * 0.145, 0.224, 0], c: lip });
    parts.push({ g: box(0.3, 0.1, 0.024), p: [0, 0.17, s * (L / 2 - 0.03)], c: body });
    parts.push({ g: box(0.3, 0.014, 0.03), p: [0, 0.224, s * (L / 2 - 0.03)], c: lip });
    for (const t of [-1, 1]) parts.push({ g: box(0.036, 0.12, 0.036), p: [s * 0.143, 0.175, t * (L / 2 - 0.03)], c: '#f1e7cc' });
  }
  const put = (piece: Part[], x: number, y: number, z: number, yaw: number) => {
    const g = fuse(piece);
    g.rotateY(yaw);
    g.translate(x, y, z);
    parts.push({ g });
  };
  put(trunkParts(0.22, 0.12, 0.15, TRUNK_HUES[0], 3), -0.02, 0.12, -0.14, PI / 2 + 0.1);
  put(trunkParts(0.2, 0.1, 0.13, TRUNK_HUES[2], 5), 0.04, 0.12, 0.02, 0.12);
  put(trunkParts(0.15, 0.07, 0.1, TRUNK_HUES[4], 8), -0.04, 0.215, 0.02, -0.3);
  put(hatBoxParts(0.058, 0.08, '#e9cfc4', '#8a3f44'), 0.06, 0.12, 0.16, 0);
  parts.push({ g: ball(0.5, 9, 6), p: [-0.07, 0.16, 0.17], s: [0.1, 0.1, 0.12], c: '#e3d8bd' });
  return parts;
}

/**
 * The guard's van: a short cabin at the front of it under a curved
 * roof, a lookout raised in the middle of the roof with a cream lid, a
 * stove pipe, and an open veranda at the back with a rail round it and
 * the tail lamp hung on it. From overhead: a roof with a pale square
 * on it and a little deck behind.
 */
export function vanParts(body: string, roof: string): Part[] {
  const L = CARRIAGE.length;
  const parts: Part[] = [...underframe()];
  const cabin = L - 0.17;
  const cz = (L - 0.04 - cabin) / 2;
  parts.push({ g: box(0.3, 0.02, L - 0.04), p: [0, 0.11, 0], c: '#6d5240' });
  parts.push({ g: box(0.3, 0.13, cabin), p: [0, 0.175, cz], c: body });
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.006, 0.045, 0.08), p: [s * 0.154, 0.195, cz + 0.07], c: '#2c3b48' });
    parts.push({ g: box(0.308, 0.014, cabin), p: [0, 0.13 + (s + 1) * 0.05, cz], c: '#f1e7cc' });
  }
  parts.push({ g: barrel(0.158, cabin + 0.04, 14, 0.34), p: [0, 0.236, cz], c: roof });
  parts.push({ g: box(0.318, 0.012, cabin + 0.04), p: [0, 0.238, cz], c: roof });
  // The lookout, and the stove pipe.
  parts.push({ g: box(0.15, 0.04, 0.13), p: [0, 0.27, cz - 0.02], c: body });
  parts.push({ g: box(0.17, 0.012, 0.15), p: [0, 0.294, cz - 0.02], c: '#f1e7cc' });
  parts.push({ g: cyl(0.014, 0.014, 0.05, 6), p: [0.08, 0.275, cz + 0.11], c: '#2e3036' });
  // The veranda at the back: a rail on posts, and the tail lamp.
  const vz = -(L / 2 - 0.03);
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.016, 0.1, 0.016), p: [s * 0.14, 0.17, vz], c: '#2e3036' });
    parts.push({ g: box(0.014, 0.014, 0.12), p: [s * 0.14, 0.215, vz + 0.055], c: '#2e3036' });
  }
  parts.push({ g: box(0.29, 0.014, 0.014), p: [0, 0.215, vz], c: '#2e3036' });
  parts.push({ g: ball(0.022, 8, 6), p: [0.09, 0.2, vz - 0.012], c: '#e0745c' });
  return parts;
}

/** What vehicle `i` of the train is built of (0 is the engine). */
export function vehicleParts(i: number): Part[] {
  if (i === 0) return engineParts();
  const { kind, body, roof } = CARRIAGES[i - 1];
  return kind === 'coach' ? coachParts(body, roof) : kind === 'wagon' ? wagonParts(body, roof) : vanParts(body, roof);
}

/**
 * Where vehicle `i` is at `t`: its middle in `out` (on the ground's own
 * level) and, returned, the way it faces. It is steered by both its
 * sets of wheels: each is put on the line, and the vehicle lies between
 * them. Allocates nothing.
 */
export function vehicleAt(t: number, i: number, out: THREE.Vector3): number {
  const mid = headAt(t) - vehicleBehind(i);
  const half = (vehicleLength(i) * WHEELBASE) / 2;
  trackAt((mid + half) / TRACK_LENGTH, A);
  trackAt((mid - half) / TRACK_LENGTH, B);
  out.set((A.x + B.x) / 2, 0, (A.z + B.z) / 2);
  return Math.atan2(A.x - B.x, A.z - B.z);
}

function Train() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const geos = useBuilt(() => fuse(vehicleParts(0)));
  const car1 = useBuilt(() => fuse(vehicleParts(1)));
  const car2 = useBuilt(() => fuse(vehicleParts(2)));
  const car3 = useBuilt(() => fuse(vehicleParts(3)));
  const all = [geos, car1, car2, car3];
  const tick = useMemo(
    () => (t: number) => {
      const pace = paceAt(t);
      for (let i = 0; i < VEHICLES; i++) {
        const g = refs.current[i];
        if (!g) continue;
        const heading = vehicleAt(t, i, V);
        // A toy on its rails: it rocks a little as it goes, and not at all when it stands.
        g.position.set(V.x, RAIL_TOP + 0.003 * pace * Math.sin(t * 6 + i * 1.7), V.z);
        g.rotation.set(0, heading, 0.018 * pace * Math.sin(t * 2.6 + i * 1.3));
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      {all.map((geo, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g; }}>
          <Fused geo={geo} rough={0.45} />
        </group>
      ))}
    </group>
  );
}

/**
 * Where the top of the engine's chimney was at `t`, in `out`. A puff of
 * steam stays where it was let go, so each is put where the chimney was
 * when it left it.
 */
export function chimneyAt(t: number, out: THREE.Vector3): void {
  const heading = vehicleAt(t, 0, out);
  const z = ENGINE.chimneyZ + 0.06;
  out.set(out.x + Math.sin(heading) * z, RAIL_TOP + ENGINE.chimneyTop, out.z + Math.cos(heading) * z);
}

/** The steam: puffs out of the chimney, one after another. One instanced mesh. */
function Steam() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < PUFFS; i++) {
        const k = puffAt(t, i);
        chimneyAt(t - k * PUFF_SECONDS, V);
        V.y += 0.03 + k * PUFF_RISE;
        V.x += Math.sin(k * 4 + i * 2.1) * 0.03 * k;
        V.z += Math.cos(k * 3 + i * 1.3) * 0.03 * k;
        S.setScalar(Math.max(puffSize(k) * (0.085 + 0.09 * k + jit(i, 1) * 0.02), 0.0001));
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
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
    </instancedMesh>
  );
}

/* ── the level crossing ───────────────────────────────────────────── */

/** How high the gate's arm is pivoted on its post, and how far up it swings: not quite upright. */
export const GATE_PIVOT = 0.34;
export const GATE_SWING = 1.36;

const LAMP_DIM = new THREE.Color('#6a5234');
const LAMP_LIT = new THREE.Color('#ffd27a');

/** The gate's post, on the origin: green, a cream cap, a bracket for the arm, a cross bar that carries the two lamps. */
function gatePostParts(): Part[] {
  return [
    { g: cyl(0.055, 0.065, 0.1, 8), p: [0, 0.05, 0], c: GREEN_DEEP },
    { g: cyl(0.03, 0.036, 0.58, 8), p: [0, 0.34, 0], c: GREEN },
    { g: ball(0.04, 8, 6), p: [0, 0.65, 0], c: CREAM },
    { g: box(0.26, 0.03, 0.03), p: [0, 0.54, 0], c: BLACK },
    { g: cyl(0.062, 0.062, 0.02, 12), p: [-0.11, 0.545, 0.0], c: BLACK },
    { g: cyl(0.062, 0.062, 0.02, 12), p: [0.11, 0.545, 0.0], c: BLACK },
  ];
}

/** The gate's arm, measured from its pivot and lying along -z: cream and red by turns, a weight behind the pivot, a lamp at the tip. */
export function gateArmParts(): Part[] {
  const L = CROSSING.arm;
  const parts: Part[] = [{ g: box(0.07, 0.09, 0.16), p: [0, 0, 0.1], c: BLACK }];
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    parts.push({ g: box(0.045, 0.05, L / bands), p: [0, 0, -(i + 0.5) * (L / bands)], c: i % 2 ? '#f6f0de' : '#b8503c' });
  }
  parts.push({ g: ball(0.03, 8, 6), p: [0, 0.03, -L + 0.03], c: '#e0745c' });
  return parts;
}

function CrossingGate() {
  const arm = useRef<THREE.Group | null>(null);
  const lampA = useRef<THREE.MeshBasicMaterial | null>(null);
  const lampB = useRef<THREE.MeshBasicMaterial | null>(null);
  const post = useBuilt(() => fuse(gatePostParts()));
  const armGeo = useBuilt(() => fuse(gateArmParts()));
  const tick = useMemo(
    () => (t: number) => {
      // Down across the road, or swung up out of the way.
      if (arm.current) arm.current.rotation.x = (1 - gateAt(t)) * GATE_SWING;
      if (lampA.current) lampA.current.color.lerpColors(LAMP_DIM, LAMP_LIT, crossingLampAt(t, 0));
      if (lampB.current) lampB.current.color.lerpColors(LAMP_DIM, LAMP_LIT, crossingLampAt(t, 1));
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[CROSSING.postX, GROUND, CROSSING.z + CROSSING.roadHalf + 0.07]}>
      <Fused geo={post} rough={0.6} />
      <group ref={arm} position={[0, GATE_PIVOT, 0]}>
        <Fused geo={armGeo} rough={0.6} />
      </group>
      <mesh position={[-0.11, 0.562, 0]}>
        <cylinderGeometry args={[0.046, 0.046, 0.016, 12]} />
        <meshBasicMaterial ref={lampA} color="#6a5234" />
      </mesh>
      <mesh position={[0.11, 0.562, 0]}>
        <cylinderGeometry args={[0.046, 0.046, 0.016, 12]} />
        <meshBasicMaterial ref={lampB} color="#6a5234" />
      </mesh>
    </group>
  );
}

/* ── the station master ───────────────────────────────────────────── */

const SKIN = '#e2b48c';
const FLAG = '#2f7358';
/** Where his flag hand is, from his feet, before he is scaled; his own +z is the way he faces. */
export const FLAG_HAND = { x: 0.13, y: 0.4, z: 0.1 } as const;
/** How long the flag's stick is, and how far it is swung either way, in radians. */
export const FLAG_REACH = 0.36;
export const FLAG_SWEEP = 0.7;
/** How far down the stick points while he is not waving it. */
export const FLAG_REST = 1.2;

/**
 * The station master, standing on the origin and facing +z: a long navy
 * coat with two rows of brass buttons, wide shoulders (the camera is
 * overhead: they are most of him), a white moustache, and a navy cap
 * with a gold band round it and a black peak.
 */
export function masterParts(): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: cyl(0.036, 0.04, 0.2, 8), p: [s * 0.045, 0.1, 0], c: '#232a40' });
    parts.push({ g: box(0.06, 0.03, 0.11), p: [s * 0.045, 0.015, 0.025], c: '#1c1d22' });
  }
  parts.push({ g: cyl(0.08, 0.1, 0.27, 12), p: [0, 0.3, 0], c: NAVY });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) parts.push({ g: ball(0.011, 5, 4), p: [s * 0.03, 0.39 - i * 0.055, 0.086 + i * 0.006], c: BRASS });
  parts.push({ g: ball(0.5, 12, 8), p: [0, 0.42, 0], s: [0.27, 0.09, 0.14], c: NAVY });
  for (const s of [-1, 1]) parts.push({ g: box(0.06, 0.012, 0.1), p: [s * 0.1, 0.462, 0], c: BRASS });
  // The arm that rests: behind his back, a brass whistle on a chain in the hand.
  parts.push(rod([-0.12, 0.41, 0], [-0.13, 0.24, -0.02], 0.03, NAVY, 0.026, 7));
  parts.push({ g: ball(0.03, 8, 6), p: [-0.13, 0.22, -0.02], c: SKIN });
  // The shoulder the flag arm hangs from.
  parts.push(rod([0.11, 0.42, 0], [FLAG_HAND.x, FLAG_HAND.y, FLAG_HAND.z], 0.032, NAVY, 0.028, 7));
  // The head, the moustache, and the cap.
  parts.push({ g: ball(0.062, 12, 9), p: [0, 0.51, 0], c: SKIN });
  parts.push({ g: box(0.06, 0.014, 0.02), p: [0, 0.495, 0.058], c: '#f1ede2' });
  parts.push({ g: cyl(0.066, 0.064, 0.035, 14), p: [0, 0.545, 0], c: BRASS });
  parts.push({ g: cyl(0.078, 0.068, 0.03, 14), p: [0, 0.572, 0], c: NAVY });
  parts.push({ g: ball(0.5, 12, 6), p: [0, 0.586, 0], s: [0.156, 0.03, 0.156], c: '#34446a' });
  parts.push({ g: cyl(0.05, 0.05, 0.01, 10), p: [0, 0.538, 0.062], s: [1, 1, 0.8], c: '#1c1d22' });
  parts.push({ g: ball(0.012, 6, 5), p: [0, 0.6, 0], c: BRASS });
  return parts;
}

/** The flag, measured from his hand: a short stick out ahead of him and the green cloth beside it, lying nearly flat when it is up. */
export function flagParts(): Part[] {
  return [
    rod([0, 0, -0.03], [0, 0, FLAG_REACH], 0.011, '#d8c8a0', 0.01, 6),
    { g: ball(0.03, 8, 6), p: [0, 0, 0], c: SKIN },
    { g: box(0.25, 0.008, 0.2), p: [0.13, 0.004, FLAG_REACH - 0.1], r: [0, 0, 0.1], c: FLAG },
    { g: box(0.25, 0.009, 0.03), p: [0.13, 0.005, FLAG_REACH - 0.19], r: [0, 0, 0.1], c: '#f6f0de' },
  ];
}

function StationMaster() {
  const flag = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const body = useBuilt(() => fuse(masterParts()));
  const cloth = useBuilt(() => fuse(flagParts()));
  const tick = useMemo(
    () => (t: number) => {
      const lift = flagLiftAt(t);
      const wave = flagWaveAt(t);
      // Held down in front of him until the train is due away; then up and out, and waved.
      if (flag.current) flag.current.rotation.set((1 - lift) * FLAG_REST, wave * FLAG_SWEEP, 0);
      // He turns a little with it.
      if (bodyRef.current) bodyRef.current.rotation.y = wave * 0.2;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[MASTER.x, MASTER.y, MASTER.z]} scale={MASTER_SCALE}>
      <group ref={bodyRef}>
        <Fused geo={body} rough={0.7} />
        <group ref={flag} position={[FLAG_HAND.x, FLAG_HAND.y, FLAG_HAND.z]}>
          <Fused geo={cloth} rough={0.8} />
        </group>
      </group>
    </group>
  );
}

/* ── the passengers ───────────────────────────────────────────────── */

/**
 * A passenger, standing on the origin and facing +z, all in white and
 * greys: each is drawn in its own coat's color over this (an instance
 * color), so the coat is the color itself, the hat a shade of it
 * with a dark band, and the face a paler one. From overhead: a hat and
 * a pair of shoulders.
 */
export function passengerParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.066, 0.094, 0.36, 10), p: [0, 0.19, 0], c: '#ffffff' },
    { g: ball(0.5, 12, 8), p: [0, 0.4, 0], s: [PEOPLE.width / PEOPLE.scale, 0.09, 0.14], c: '#ffffff' },
    { g: ball(0.055, 10, 8), p: [0, 0.48, 0], c: '#fff4e6' },
    { g: cyl(0.092, 0.092, 0.012, 14), p: [0, 0.522, 0], c: '#c4c4c4' },
    { g: cyl(0.054, 0.062, 0.05, 12), p: [0, 0.552, 0], c: '#dcdcdc' },
    { g: cyl(0.066, 0.066, 0.016, 12), p: [0, 0.536, 0], c: '#6e6e6e' },
  ];
  for (const s of [-1, 1]) parts.push({ g: box(0.05, 0.03, 0.1), p: [s * 0.04, 0.015, 0.02], c: '#4a4a4a' });
  return parts;
}

/** The case one carries, measured from its own feet: at its side, a hand above the platform. White and greys, drawn in a leather of its own. */
export function caseParts(): Part[] {
  return [
    { g: box(0.06, 0.13, 0.17), p: [0.145, 0.12, 0.02], c: '#ffffff' },
    { g: box(0.064, 0.02, 0.174), p: [0.145, 0.12, 0.02], c: '#b0b0b0' },
    { g: box(0.02, 0.03, 0.06), p: [0.145, 0.2, 0.02], c: '#8a8a8a' },
  ];
}

const UP = new THREE.Vector3(0, 1, 0);
const TINT = new THREE.Color();
/** How many of them carry a case, and which place in the second mesh each one's case has (-1 for none). */
const CASE_OF = HAS_CASE.map((has, i) => (has ? HAS_CASE.slice(0, i).filter(Boolean).length : -1));
const CASES = HAS_CASE.filter(Boolean).length;

function Passengers() {
  const people = useRef<THREE.InstancedMesh | null>(null);
  const cases = useRef<THREE.InstancedMesh | null>(null);
  const body = useBuilt(() => fuse(passengerParts()));
  const bag = useBuilt(() => fuse(caseParts()));
  const tick = useMemo(
    () => (t: number) => {
      const mesh = people.current;
      const bags = cases.current;
      if (!mesh || !bags) return;
      for (let i = 0; i < PASSENGERS.length; i++) {
        const o = passengerPose(i, t);
        // Walking, it bobs; waiting, it looks up and down the line.
        V.set(o.x, o.y + (o.walking ? 0.012 * Math.abs(Math.sin(t * 9 + i)) : 0), o.z);
        Q.setFromAxisAngle(UP, o.heading + (o.walking ? 0 : 0.3 * Math.sin(t * 0.6 + i * 2.3)));
        const tall = 0.92 + 0.16 * jit(i, 33);
        S.set(PEOPLE.scale * o.size, PEOPLE.scale * o.size * tall, PEOPLE.scale * o.size);
        if (o.size === 0) S.setScalar(0.0001);
        M.compose(V, Q, S);
        mesh.setMatrixAt(i, M);
        if (CASE_OF[i] >= 0) bags.setMatrixAt(CASE_OF[i], M);
      }
      mesh.instanceMatrix.needsUpdate = true;
      bags.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    // Each in its own coat, and each case in a leather of its own: set once.
    for (let i = 0; i < PASSENGERS.length; i++) {
      people.current?.setColorAt(i, TINT.set(COATS[i % COATS.length]));
      if (CASE_OF[i] >= 0) cases.current?.setColorAt(CASE_OF[i], TINT.set(TRUNK_HUES[(i * 2) % TRUNK_HUES.length]));
    }
    if (people.current?.instanceColor) people.current.instanceColor.needsUpdate = true;
    if (cases.current?.instanceColor) cases.current.instanceColor.needsUpdate = true;
  }, []);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <instancedMesh ref={people} args={[body, undefined, PASSENGERS.length]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.75} />
      </instancedMesh>
      <instancedMesh ref={cases} args={[bag, undefined, CASES]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.6} />
      </instancedMesh>
    </group>
  );
}

export function TrainstationLife() {
  return (
    <group>
      <Train />
      <Steam />
      <Passengers />
      <CrossingGate />
      <StationMaster />
    </group>
  );
}
