import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { ballParts, BALLS, CHROME, CREAM, Fused, glintParts, LaneBeds, pinGeometry, Shine } from './bowlingalleyBoard';
import {
  BALL_R, ballAt, BULBS, chaseAt, GROUND, KID, KID_PICK, KID_SCALE, kidAt, LANE, PIN, PIN_SPOTS, pinAt, playOf, type Pose, sweepY, sweepZ, turnAt,
  turnNumber,
} from './bowlingalleyPlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Bowling Alley's life (coin shop, built 14 Dec 2026): a game going
 * on in the lane each side of the board, and the lamps.
 *
 * In each outer lane a kid walks to the foul line swinging a ball and
 * lays it on the boards. It is at the pins in a little over a second
 * and goes in among the ten of them: the hit spreads back through the
 * triangle, each pin thrown its own way, some turning as they slide,
 * one or two rocking first, and the ball rolls on under the
 * pinsetter's hood. Some turns it is a strike and some turns a few
 * pins are left standing (bowlingalleyPlace.ts's plays, picked by a
 * hash of the turn's number). The kid throws both arms up and hops,
 * twice, for a strike, and gives a small cheer otherwise; then turns
 * round and walks back up the approach to the ball return. The sweep
 * bar comes out from under the hood over the pins, is let down in
 * front of them and draws them back under, standing or lying; ten new
 * pins are set; the ball comes up out of the return and rolls along
 * its rack; and the kid bends, picks it up, turns to the lane and
 * lines up. The ball is in the kid's hand from the rack to the line:
 * it never crosses the air by itself. The two lanes are half a turn
 * apart, so there is always something going on. Lamps chase slowly
 * along the far wall, along the near one and across the front of each
 * hood. (The star sign's breath is bowlingalleyBoard.tsx's, on the
 * same clock.)
 *
 * All of it on a timer: scenery is told nothing about the game.
 *
 * Built to be read from above: a kid is a head of hair, two shoulders
 * in a two-tone shirt and an arm; a pin standing is a white round, a
 * pin fallen is the shape of a pin. Moved on a scenery tick that
 * allocates nothing (sceneryClock.ts); bowlingalleyPlace.ts says where
 * and when.
 */

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;

/* ── the kid ──────────────────────────────────────────────────────── */

const SKIN = '#dcae88';
const JEANS = '#4a5f80';

/** What each lane's kid wears and has for hair: the left one a coral shirt and a ponytail, the right one a mustard shirt and a cap. */
export const KIDS = [
  { shirt: '#cf7262', panel: '#efe6d2', hair: '#6b4630', cap: null as string | null },
  { shirt: '#d1a94c', panel: '#efe6d2', hair: '#3a2c26', cap: '#2c7f82' as string | null },
] as const;

/**
 * A kid standing on the origin and facing -z, down the lane, so the
 * camera sees the top of the head and the back: rented two-tone shoes,
 * jeans, a bowling shirt with a pale panel down the back and a pale
 * collar, and a head of hair with a ponytail, or a cap with its peak
 * forward. The arms are their own pieces (armParts).
 */
export function kidParts(k: number): Part[] {
  const { shirt, panel, hair, cap } = KIDS[k];
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.055, 0.032, 0.11), p: [s * 0.045, 0.016, -0.012], c: '#efe6d2' });
    parts.push({ g: ball(0.5, 6, 4), p: [s * 0.045, 0.022, -0.055], s: [0.056, 0.04, 0.05], c: '#b06050' });
    parts.push(rod([s * 0.045, 0.03, 0], [s * 0.04, 0.2, 0.005], 0.03, JEANS, 0.034, 7));
  }
  parts.push({ g: cyl(0.075, 0.085, 0.17, 10), p: [0, 0.27, 0.005], c: shirt });
  // The shoulders: wide, because the camera is overhead; the panel down the back, and the collar.
  parts.push({ g: ball(0.5, 12, 7), p: [0, 0.335, 0.005], s: [KID.width, 0.1, 0.135], c: shirt });
  parts.push({ g: box(0.058, 0.15, 0.014), p: [0, 0.285, 0.082], r: [0.1, 0, 0], c: panel });
  parts.push({ g: ball(0.5, 8, 5), p: [0, 0.356, 0.03], s: [0.062, 0.06, 0.09], c: panel });
  parts.push({ g: ball(0.5, 8, 5), p: [0, 0.378, 0], s: [0.11, 0.03, 0.1], c: panel });
  // The head, and the hair over the top and the back of it.
  parts.push({ g: ball(0.06, 10, 7), p: [0, 0.432, -0.008], c: SKIN });
  parts.push({ g: ball(0.064, 10, 7), p: [0, 0.441, 0.008], s: [1, 0.95, 1], c: hair });
  if (cap) {
    parts.push({ g: new THREE.SphereGeometry(0.068, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), p: [0, 0.447, -0.002], c: cap });
    parts.push({ g: cyl(0.062, 0.062, 0.01, 10), p: [0, 0.452, -0.065], s: [1, 1, 0.8], c: cap });
    parts.push({ g: ball(0.012, 5, 4), p: [0, 0.515, -0.002], c: '#efe6d2' });
  } else {
    parts.push({ g: ball(0.03, 7, 5), p: [0, 0.445, 0.074], c: '#d98a78' });
    parts.push({ g: ball(0.5, 7, 5), p: [0, 0.4, 0.105], s: [0.05, 0.11, 0.05], c: hair });
  }
  return parts;
}

/** One of a kid's arms, hanging from the origin: a short sleeve of the shirt, a bare forearm, a hand. */
export function armParts(k: number): Part[] {
  return [
    rod([0, 0, 0], [0, -KID.arm * 0.45, 0], 0.033, KIDS[k].shirt, 0.03, 7),
    rod([0, -KID.arm * 0.4, 0], [0, -KID.arm * 0.92, 0], 0.024, SKIN, 0.022, 7),
    { g: ball(0.027, 7, 5), p: [0, -KID.arm, 0], c: SKIN },
  ];
}

const B: [number, number, number, number] = [0, 0, 0, 0];
const POSE: Pose = [0, 0, 0, 0, 0, 0, 0, 0, 0];
export { CHEER_UP } from './bowlingalleyPlace';

/** One lane's kid and its ball. `side` is -1 for the left-hand lane, 1 for the right. */
function Bowler({ side }: { side: number }) {
  const k = side < 0 ? 0 : 1;
  const root = useRef<THREE.Group | null>(null);
  const arm = useRef<THREE.Group | null>(null);
  const off = useRef<THREE.Group | null>(null);
  const roller = useRef<THREE.Group | null>(null);
  const spin = useRef<THREE.Mesh | null>(null);
  const bodyGeo = useBuilt(() => fuse(kidParts(k)), [k]);
  const armGeo = useBuilt(() => fuse(armParts(k)), [k]);
  const ballGeo = useBuilt(() => fuse(ballParts(BALL_R, BALLS[k === 0 ? 1 : 3], k * 7 + 1, 12, 8, 0.5, 1.1)), [k]);
  const glint = useBuilt(() => fuse(glintParts(BALL_R, [0, 0, 0])));
  const tick = useMemo(
    () => (t: number) => {
      const s = turnAt(t, side);
      const play = playOf(turnNumber(t, side), side);
      kidAt(s, play, POSE);
      if (root.current) {
        // Turned first, then leaned the way it faces, then the shoulders rolled: the left-hand kid is the mirror of the right.
        root.current.rotation.order = 'YXZ';
        root.current.position.set(side * (LANE.x + POSE[0]), GROUND + LANE.top + POSE[2] * KID_SCALE, POSE[1]);
        root.current.rotation.set(-POSE[4], side * POSE[3], side * POSE[7]);
      }
      // The bowling arm: swung from the shoulder, and held in under the body for the swing.
      if (arm.current) arm.current.rotation.set(POSE[5], 0, -POSE[8]);
      if (off.current) off.current.rotation.x = POSE[6];
      ballAt(s, play, B);
      if (roller.current) roller.current.position.set(side * (LANE.x + B[0]), GROUND + B[1], B[2]);
      // It turns as far as it has rolled, and not at all while it is carried.
      if (spin.current) spin.current.rotation.x = B[3];
    },
    [side],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <group ref={root} position={[side * (LANE.x + KID_PICK.dx), GROUND + LANE.top, KID_PICK.z]} scale={[side * KID_SCALE, KID_SCALE, KID_SCALE]}>
        <Fused geo={bodyGeo} rough={0.8} />
        <group ref={arm} position={[KID.shoulderX, KID.shoulderY, 0]}>
          <Fused geo={armGeo} rough={0.8} />
        </group>
        <group ref={off} position={[-KID.shoulderX, KID.shoulderY, 0]}>
          <Fused geo={armGeo} rough={0.8} />
        </group>
      </group>
      <group ref={roller}>
        <mesh ref={spin} geometry={ballGeo}>
          <meshStandardMaterial vertexColors roughness={0.3} side={THREE.DoubleSide} />
        </mesh>
        <Shine geo={glint} />
      </group>
    </group>
  );
}

/* ── the pins ─────────────────────────────────────────────────────── */

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const AXIS = new THREE.Vector3();
const P: [number, number, number, number, number] = [0, 0, 0, 0, 0];
const PINS = PIN_SPOTS.length;

/** The ten pins of each lane: twenty in one instanced mesh, each standing, rocking, going over, sliding, lying, drawn away or being set. */
function Pins() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => pinGeometry(PIN.tall, 8));
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let lane = 0; lane < 2; lane++) {
        const side = lane ? 1 : -1;
        const s = turnAt(t, side);
        const play = playOf(turnNumber(t, side), side);
        for (let i = 0; i < PINS; i++) {
          pinAt(s, i, play, P);
          const dx = Math.cos(P[3]) * side;
          const dz = Math.sin(P[3]);
          const over = P[2] * (Math.PI / 2);
          // Tipped over the way its head points: about the line that lies across that way. Its base is lifted as it goes, so that it lies on the deck and not in it.
          Q.setFromAxisAngle(AXIS.set(dz, 0, -dx).normalize(), over);
          V.set(side * (LANE.x + P[0]), GROUND + LANE.top + Math.abs(Math.sin(over)) * PIN.r, P[1]);
          S.setScalar(Math.max(P[4], 0.0001));
          mesh.setMatrixAt(lane * PINS + i, M.compose(V, Q, S));
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, PINS * 2]} geometry={geo} frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.4} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/* ── the sweep ────────────────────────────────────────────────────── */

/** Where the sweep's two arms are held, back under the hood. */
const ARM_ROOT = LANE.hoodEnd + 0.1;

/** A lane's sweep: a dark bar right across the lane on two chrome arms that reach back under the hood. */
function Sweep({ side }: { side: number }) {
  const bar = useRef<THREE.Group | null>(null);
  const arms = useRef<THREE.Mesh | null>(null);
  const barGeo = useBuilt(() =>
    fuse([
      { g: box(LANE.half * 2 + 0.05, 0.06, 0.04), c: '#2f2a30' },
      { g: box(LANE.half * 2 + 0.05, 0.014, 0.044), p: [0, 0.028, 0], c: '#d98a78' },
    ]),
  );
  // One unit long, reaching back from the origin: stretched in the tick to wherever the bar is.
  const armGeo = useBuilt(() => fuse([-1, 1].map((e) => ({ g: box(0.022, 0.022, 1), p: [e * (LANE.half + 0.012), 0, -0.5] as [number, number, number], c: CHROME }))));
  const tick = useMemo(
    () => (t: number) => {
      const s = turnAt(t, side);
      const z = sweepZ(s);
      const y = GROUND + LANE.top + sweepY(s);
      if (bar.current) bar.current.position.set(side * LANE.x, y, z);
      if (arms.current) {
        arms.current.position.set(side * LANE.x, y, z);
        arms.current.scale.z = Math.max(z - ARM_ROOT, 0.01);
      }
    },
    [side],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <group ref={bar}>
        <Fused geo={barGeo} rough={0.6} />
      </group>
      <mesh ref={arms} geometry={armGeo}>
        <meshStandardMaterial vertexColors roughness={0.35} />
      </mesh>
    </group>
  );
}

/* ── the lamps ────────────────────────────────────────────────────── */

const LAMPS = BULBS.far + BULBS.near + BULBS.hood * 2;
/** What colors the lamps are when they are full on: warm coral, gold and aqua, turn about. */
export const LAMP_HUES = ['#ffab94', '#ffd98a', '#8fe0d6'] as const;
const HUES = LAMP_HUES.map((h) => new THREE.Color(h));
const DIM = new THREE.Color('#5a4648');
const C = new THREE.Color();

/** Where lamp `i` is: along the far wall's inner edge, along the near wall's outer edge, then across the front of each hood. */
export function lampAt(i: number, out: THREE.Vector3): THREE.Vector3 {
  if (i < BULBS.far) return out.set(-halfW + 0.2 + (i / (BULBS.far - 1)) * (innerWidth - 0.4), wallHeight + 0.075, -halfD - 0.035);
  const j = i - BULBS.far;
  if (j < BULBS.near) return out.set(-halfW + 0.2 + (j / (BULBS.near - 1)) * (innerWidth - 0.4), wallHeight + 0.062, halfD + wallThickness - 0.035);
  const h = j - BULBS.near;
  const side = h < BULBS.hood ? -1 : 1;
  const n = h % BULBS.hood;
  return out.set(side * (LANE.x + (n - (BULBS.hood - 1) / 2) * 0.108), GROUND + LANE.hoodTop + 0.012, LANE.hood + 0.035);
}

/** The lamps: one instanced mesh, the color of each written in the tick as the chase goes along its row. */
function ChaseLamps() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < LAMPS; i++) {
        // Each row its own chase: the far wall one way, the near wall the other, the hoods outward.
        let k: number;
        if (i < BULBS.far) k = chaseAt(t, i, BULBS.far);
        else if (i < BULBS.far + BULBS.near) k = chaseAt(t + 2, BULBS.near - 1 - (i - BULBS.far), BULBS.near);
        else k = chaseAt(t * 1.5 + 1, (i - BULBS.far - BULBS.near) % BULBS.hood, BULBS.hood);
        mesh.setColorAt(i, C.copy(DIM).lerp(HUES[i % HUES.length], k));
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      Q.identity();
      for (let i = 0; i < LAMPS; i++) mesh.setMatrixAt(i, M.compose(lampAt(i, V), Q, S.setScalar(i < BULBS.far + BULBS.near ? 1 : 0.8)));
      mesh.instanceMatrix.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, LAMPS]} frustumCulled={false}>
      <sphereGeometry args={[0.03, 7, 5]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

/** A socket under every lamp on the walls: a little cream cup, so that a lamp that is dim is still a lamp. */
function LampCups() {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    for (let i = 0; i < BULBS.far + BULBS.near; i++) {
      lampAt(i, V);
      parts.push({ g: cyl(0.036, 0.03, 0.03, 6), p: [V.x, V.y - 0.022, V.z], c: CREAM });
    }
    return fuse(parts);
  });
  return <Fused geo={geo} rough={0.6} />;
}

export function BowlingalleyLife() {
  return (
    <group>
      <LaneBeds />
      <Bowler side={-1} />
      <Bowler side={1} />
      <Pins />
      <Sweep side={-1} />
      <Sweep side={1} />
      <ChaseLamps />
      <LampCups />
    </group>
  );
}
