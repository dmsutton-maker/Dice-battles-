import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, Brook, cyl, fuse, leafGeometry, Part, useBuilt, V3 } from './pandagroveBoard';
import { BIG_PANDA, CUB_PATH_LENGTH, cubAt, CubSpot, jit, PandaSeat, SMALL_PANDA } from './pandaPlace';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';

/**
 * Panda Grove's life, Season 6 of the pass, Bamboo & Blossom (built
 * 11 Dec 2026): two pandas in the strips beside the walls munching
 * bamboo, a cub tumbling from one to the other and back, bamboo leaves
 * drifting down, the stream running, and the morning mist.
 *
 * The camera looks almost straight down, so a panda is drawn for that:
 * the two black ears on top of a white head, the eye patches on a face
 * turned up toward the sky, black arms and legs round a white belly.
 * The big one lies back against a rock with its feet out, soles
 * showing, and eats a stalk held across its mouth in both paws; the
 * smaller one sits up and eats one like a flute. Every so often each
 * stops chewing and turns its head to watch the board.
 *
 * The cub goes head over heels: two somersaults, sits up and looks
 * round, two more. From the big panda up the left strip, behind the
 * jail, over the bridge and down to the small one, a rest, and back
 * (pandaPlace.ts has the path, which keeps clear of everything that
 * stands). The plan had it rolling "between them"; the board is
 * between them, so it goes round.
 *
 * Nothing here knows about the dice. Everything is on the scenery
 * clock (sceneryClock.ts), in ticks that allocate nothing, and reads
 * right stopped on any frame. Nothing is ever over the tray.
 */

const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
const OUT_X = innerWidth / 2 + wallThickness;
const OUT_Z = innerDepth / 2 + wallThickness;
/** The ground outside the tray (ThemedArena.tsx lays it a little below zero). */
const GROUND = -0.12;

const WHITE = '#f5f3ea';
const CREAM = '#e6e2d4';
const BLACK = '#2b2b30';
const PAD = '#75686a';
const CANE = '#8fb055';
const CANE_PALE = '#e4dfb4';
const FRESH = '#6fa64a';

const SPOT: CubSpot = { x: 0, y: 0, z: 0, heading: 0 };
const AIM = new THREE.Vector3();
const AIM_UP = new THREE.Vector3(0, 1, 0);
const AIM_Q = new THREE.Quaternion();
const AIM_E = new THREE.Euler();

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A rounded limb from one point to another: a long ball, thick in the middle. Build-time only. */
function limb(from: V3, to: V3, thick: number, c: string): Part {
  AIM.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = AIM.length() || 1e-6;
  AIM_Q.setFromUnitVectors(AIM_UP, AIM.divideScalar(len));
  AIM_E.setFromQuaternion(AIM_Q);
  return {
    g: ball(1, 10, 8),
    p: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    r: [AIM_E.x, AIM_E.y, AIM_E.z],
    s: [thick, len / 2 + thick * 0.45, thick],
    c,
  };
}

/** A cut length of bamboo from one point to another, with a pale bitten end. Build-time only. */
function stalk(from: V3, to: V3, r: number, c = CANE): Part[] {
  AIM.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = AIM.length() || 1e-6;
  AIM_Q.setFromUnitVectors(AIM_UP, AIM.divideScalar(len));
  AIM_E.setFromQuaternion(AIM_Q);
  const rot: V3 = [AIM_E.x, AIM_E.y, AIM_E.z];
  const mid: V3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
  const at = (t: number): V3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
  return [
    { g: cyl(r, r, len, 7), p: mid, r: rot, c },
    { g: cyl(r * 1.18, r * 1.18, 0.014, 7), p: at(0.36), r: rot, c: '#5f8a3a' },
    { g: cyl(r * 1.18, r * 1.18, 0.014, 7), p: at(0.72), r: rot, c: '#5f8a3a' },
    { g: cyl(r * 1.02, r * 1.02, 0.02, 7), p: at(0.99), r: rot, c: CANE_PALE },
  ];
}

/** How a panda is sitting. Places are in the torso's own space, before it leans back. */
interface Pose {
  /** How far the torso leans back, and the head's own tilt on top of that (minus looks up). */
  recline: number;
  nod: number;
  /** Where the two paws are. */
  paws: [V3, V3];
  /** The stalk it is eating, end to end; it moves with the first arm. */
  eating: [V3, V3];
  /** Where the feet end up, either side, and how far the legs are turned out. */
  feet: V3;
  splay: number;
  /** Lying back against a rock. */
  rock: boolean;
}

const LYING: Pose = {
  recline: 0.84,
  nod: 0.2,
  paws: [[0.13, 0.89, 0.36], [-0.12, 0.87, 0.36]],
  eating: [[-0.4, 0.84, 0.4], [0.42, 0.95, 0.37]],
  feet: [0.3, 0.13, 0.47],
  splay: 0.36,
  rock: true,
};

const SITTING: Pose = {
  recline: 0.16,
  nod: -0.5,
  paws: [[0.07, 0.93, 0.33], [-0.2, 0.5, 0.31]],
  eating: [[-0.28, 0.4, 0.38], [0.17, 1.2, 0.34]],
  feet: [0.35, 0.12, 0.36],
  splay: 0.66,
  rock: false,
};

/**
 * One panda. Five pieces, each one geometry with its black and white on
 * the vertices: what stays put (legs, the rock, the heap of bamboo
 * beside it), the torso, the head, and the two arms, of which the first
 * holds the stalk.
 */
function Panda({ seat, pose, phase }: { seat: PandaSeat; pose: Pose; phase: number }) {
  const still = useBuilt(() => {
    const parts: Part[] = [];
    for (const side of [-1, 1]) {
      const [fx, fy, fz] = pose.feet;
      parts.push(limb([side * 0.17, 0.14, 0.05], [side * fx, fy, fz], 0.155, BLACK));
      // The sole, turned up to the sky: a pad and four toes.
      const sole: V3 = [side * (fx + Math.sin(pose.splay) * 0.06), fy + 0.07, fz + 0.1];
      parts.push({ g: ball(1, 9, 6), p: sole, r: [-0.75, side * pose.splay, 0], s: [0.075, 0.085, 0.03], c: PAD });
      for (let k = 0; k < 4; k++) {
        const a = (k - 1.5) * 0.5;
        parts.push({ g: ball(0.022, 6, 5), p: [sole[0] + Math.sin(a) * 0.075, sole[1] + 0.065 + Math.cos(a) * 0.02, sole[2] + 0.045], c: PAD });
      }
    }
    if (pose.rock) {
      // What it leans on: a boulder with moss on top, and a smaller one tucked beside it.
      parts.push({ g: new THREE.IcosahedronGeometry(1, 2), p: [0.02, 0.17, -0.62], r: [0.3, 0.5, 0], s: [0.44, 0.3, 0.3], c: '#8d928a' });
      parts.push({ g: ball(1, 10, 6), p: [0.05, 0.4, -0.66], s: [0.3, 0.07, 0.2], c: '#6f9a5a' });
      parts.push({ g: new THREE.IcosahedronGeometry(1, 2), p: [-0.4, 0.08, -0.42], r: [0, 1.1, 0.2], s: [0.16, 0.12, 0.2], c: '#a3a79c' });
    }
    // The heap beside it: cut stalks lying across each other, some leaves still on, and the chewed ends.
    const heap = pose.rock ? 1 : -1;
    const hx = heap * 0.5;
    const hz = pose.rock ? 0.36 : 0.34;
    for (let i = 0; i < 5; i++) {
      const a = (jit(phase + i, 1) - 0.5) * 1.3 + (pose.rock ? 0.2 : -0.4);
      const len = 0.42 + jit(phase + i, 2) * 0.2;
      const cx = hx + (jit(phase + i, 3) - 0.5) * 0.1;
      const cz = hz + (i - 2) * 0.05;
      const y = 0.03 + Math.floor(i / 2) * 0.045;
      parts.push(
        ...stalk([cx - Math.sin(a) * len * 0.5, y, cz - Math.cos(a) * len * 0.5], [cx + Math.sin(a) * len * 0.5, y + 0.01, cz + Math.cos(a) * len * 0.5], 0.024, i % 2 ? '#9cba60' : CANE),
      );
    }
    for (let i = 0; i < 4; i++) {
      const leaf = leafGeometry();
      parts.push({ g: leaf, p: [hx + (jit(phase + i, 5) - 0.5) * 0.2, 0.1 + i * 0.012, hz + 0.24 + (jit(phase + i, 6) - 0.5) * 0.1], r: [0, jit(phase + i, 7) * 6, 0.1], s: 0.26, c: i % 2 ? FRESH : '#86b356' });
    }
    return fuse(parts);
  });

  const torso = useBuilt(() =>
    fuse([
      { g: ball(1, 16, 12), p: [0, 0.42, 0], s: [0.37, 0.41, 0.33], c: WHITE },
      // The black yoke over the shoulders, a shade wider than the body so it shows all round.
      { g: ball(1, 14, 8), p: [0, 0.68, -0.01], s: [0.385, 0.165, 0.335], c: BLACK },
      { g: ball(0.075, 8, 6), p: [0, 0.16, -0.31], c: WHITE },
    ]),
  );

  const head = useBuilt(() => {
    const parts: Part[] = [
      { g: ball(1, 16, 12), p: [0, 0.2, 0.03], s: [0.29, 0.255, 0.265], c: WHITE },
      { g: ball(1, 10, 8), p: [0, 0.125, 0.25], s: [0.125, 0.095, 0.1], c: CREAM },
      { g: ball(1, 8, 6), p: [0, 0.16, 0.335], s: [0.05, 0.034, 0.03], c: '#1e1e22' },
    ];
    for (const side of [-1, 1]) {
      parts.push({ g: ball(1, 10, 8), p: [side * 0.215, 0.41, -0.02], s: [0.1, 0.1, 0.06], c: BLACK });
      // The patch slants down and out, the way a panda's does.
      parts.push({ g: ball(1, 10, 8), p: [side * 0.118, 0.225, 0.243], r: [0, side * 0.35, -side * 0.5], s: [0.068, 0.096, 0.04], c: BLACK });
      parts.push({ g: ball(0.017, 6, 5), p: [side * 0.106, 0.238, 0.283], c: '#ffffff' });
    }
    return fuse(parts);
  });

  const arms = useBuilt(() => {
    const a = pose.paws[0];
    const first: Part[] = [limb([0.3, 0.7, 0.04], a, 0.108, BLACK), { g: ball(0.088, 9, 7), p: a, c: BLACK }];
    first.push(...stalk(pose.eating[0], pose.eating[1], 0.03));
    // A leaf or two still on the end it has not got to yet.
    const [ex, ey, ez] = pose.eating[0];
    for (let i = 0; i < 2; i++) {
      first.push({ g: leafGeometry(), p: [ex, ey, ez], r: [0, 2.4 + i * 1.3, 0.2 + i * 0.3], s: 0.24, c: i ? FRESH : '#86b356' });
    }
    return fuse(first);
  });
  const other = useBuilt(() => {
    const b = pose.paws[1];
    return fuse([limb([-0.3, 0.7, 0.04], b, 0.108, BLACK), { g: ball(0.088, 9, 7), p: b, c: BLACK }]);
  });

  const body = useRef<THREE.Group | null>(null);
  const skull = useRef<THREE.Group | null>(null);
  const arm = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const b = body.current;
      const h = skull.current;
      const a = arm.current;
      if (!b || !h || !a) return;
      // Every thirteen seconds or so it stops, and turns its head to the board for three.
      const cycle = (t + phase * 4.1) % 13;
      const watching = smooth(0, 0.7, cycle) * (1 - smooth(2.5, 3.2, cycle));
      const chewing = (1 - watching) * (0.55 + 0.45 * Math.sin(t * 0.31 + phase));
      b.scale.y = 1 + 0.014 * Math.sin(t * 1.25 + phase);
      h.rotation.x = pose.nod + Math.sin(t * 6.4 + phase) * 0.04 * chewing + watching * 0.12;
      h.rotation.y = watching * (seat.x < 0 ? 0.62 : -0.62);
      h.rotation.z = Math.sin(t * 0.83 + phase * 2) * 0.05;
      // The stalk comes up to its mouth for a bite, and goes down a little while it chews.
      const bite = Math.max(0, Math.sin(t * 1.4 + phase * 3));
      a.rotation.x = -0.05 * bite * (1 - watching) + watching * 0.16;
    },
    [phase, pose, seat],
  );
  useSceneryTick(tick);
  // In place from the first frame, not at rest until the first tick.
  useLayoutEffect(() => tick(0), [tick]);

  return (
    <group position={[seat.x, GROUND, seat.z]} rotation={[0, seat.turn, 0]} scale={seat.size}>
      {/* Its shadow on the moss, soft and round: nothing here casts a real one. */}
      <mesh position={[0, 0.012, pose.rock ? -0.1 : 0.08]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.62, pose.rock ? 0.86 : 0.62, 1]}>
        <circleGeometry args={[1, 20]} />
        <meshBasicMaterial color="#27402a" transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh geometry={still}>
        <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <group position={[0, 0.1, 0]} rotation={[-pose.recline, 0, 0]}>
        <group ref={body} position={[0, -0.1, 0]}>
          <mesh geometry={torso}>
            <meshStandardMaterial vertexColors roughness={0.95} />
          </mesh>
          <group ref={skull} position={[0, 0.8, 0.02]}>
            <mesh geometry={head}>
              <meshStandardMaterial vertexColors roughness={0.95} />
            </mesh>
          </group>
          <group ref={arm} position={[0, 0.7, 0.04]}>
            <mesh geometry={arms} position={[0, -0.7, -0.04]}>
              <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          </group>
          <mesh geometry={other}>
            <meshStandardMaterial vertexColors roughness={0.95} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* ── the cub ──────────────────────────────────────────────────────── */

/** Two somersaults, then it sits up: how long each takes, in seconds. */
const TUMBLE = 4.2;
const SIT = 1.9;
/** How many of those it takes to get from one panda to the other, and how far each carries it. */
const HOPS = Math.max(1, Math.round(CUB_PATH_LENGTH / 2.5));
const HOP = CUB_PATH_LENGTH / HOPS;
/** Rolling without slipping: two turns cover one hop, so this is how big round the cub is. */
const CUB_R = HOP / (4 * Math.PI);
const TRIP = HOPS * (TUMBLE + SIT);
/** How long it stays with each panda before setting off again. */
const VISIT = 6;

/**
 * The cub: a ball of a panda, a third the size of the big one. Its
 * middle is the middle of the ball, so that turning it over is one
 * rotation.
 */
function Cub() {
  const geo = useBuilt(() => {
    const s = CUB_R / 0.2;
    const parts: Part[] = [
      { g: ball(1, 14, 10), s: [0.2, 0.185, 0.2], c: WHITE },
      { g: ball(1, 12, 8), p: [0, 0.075, 0.02], s: [0.208, 0.085, 0.195], c: BLACK },
      { g: ball(1, 12, 9), p: [0, 0.19, 0.1], s: [0.155, 0.14, 0.145], c: WHITE },
      { g: ball(1, 8, 6), p: [0, 0.155, 0.225], s: [0.06, 0.045, 0.045], c: CREAM },
      { g: ball(0.02, 6, 5), p: [0, 0.17, 0.265], c: '#1e1e22' },
      { g: ball(0.045, 7, 5), p: [0, -0.02, -0.2], c: WHITE },
    ];
    for (const side of [-1, 1]) {
      parts.push({ g: ball(1, 8, 6), p: [side * 0.115, 0.305, 0.07], s: [0.058, 0.058, 0.036], c: BLACK });
      parts.push({ g: ball(1, 8, 6), p: [side * 0.062, 0.205, 0.218], r: [0, side * 0.3, -side * 0.5], s: [0.036, 0.05, 0.022], c: BLACK });
      parts.push({ g: ball(1, 8, 6), p: [side * 0.15, 0.0, 0.13], r: [0.6, 0, 0], s: [0.07, 0.07, 0.11], c: BLACK });
      parts.push({ g: ball(1, 8, 6), p: [side * 0.13, -0.11, -0.05], r: [0.2, side * 0.3, 0], s: [0.075, 0.07, 0.115], c: BLACK });
      parts.push({ g: ball(1, 7, 5), p: [side * 0.135, -0.13, 0.065], r: [-0.5, 0, 0], s: [0.04, 0.045, 0.014], c: PAD });
    }
    const g = fuse(parts);
    g.scale(s, s, s);
    return g;
  });
  const root = useRef<THREE.Group | null>(null);
  const turn = useRef<THREE.Group | null>(null);
  const shadow = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = root.current;
      const r = turn.current;
      const s = shadow.current;
      if (!g || !r || !s) return;
      // There, a visit, back, a visit.
      const lap = t % (2 * (TRIP + VISIT));
      const back = lap >= TRIP + VISIT;
      const leg = back ? lap - TRIP - VISIT : lap;
      const going = Math.min(leg, TRIP);
      const hop = Math.min(HOPS - 1, Math.floor(going / (TUMBLE + SIT)));
      const into = going - hop * (TUMBLE + SIT);
      const roll = smooth(0, 1, Math.min(1, into / TUMBLE));
      const done = (hop + roll) * HOP;
      cubAt(back ? CUB_PATH_LENGTH - done : done, SPOT);
      // While it visits it turns round, ready to go back the way it came.
      const visit = smooth(0.25, 0.85, (leg - TRIP) / VISIT);
      const heading = SPOT.heading + (back ? Math.PI : 0) + (leg > TRIP ? visit * Math.PI : 0);
      const sitting = into > TUMBLE || leg > TRIP ? 1 : 0;
      // A little squash as it comes over, a little bounce off the ground at the top of each turn.
      const over = Math.sin(roll * Math.PI * 4);
      g.position.set(SPOT.x, GROUND + SPOT.y + CUB_R * 0.93 + Math.abs(over) * 0.03 * (1 - sitting), SPOT.z);
      g.rotation.set(0, heading, sitting * Math.sin(t * 2.6) * 0.09);
      r.rotation.x = roll * Math.PI * 4;
      r.position.y = sitting * -0.012;
      s.position.set(SPOT.x, GROUND + SPOT.y + 0.014, SPOT.z);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[CUB_R * 1.15, 14]} />
        <meshBasicMaterial color="#27402a" transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <group ref={root}>
        <group ref={turn}>
          <mesh geometry={geo}>
            <meshStandardMaterial vertexColors roughness={0.95} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* ── leaves and mist ──────────────────────────────────────────────── */

const LEAVES = 34;
const LEAF_TOP = 3.1;
const LEAF_TINTS = ['#a6b85e', '#8fb055', '#c9c27a', '#b9b060', '#7fa24a'];

/**
 * Bamboo leaves coming down, turning as they fall: over the strips
 * beside the walls and the ground beyond the far wall, never over the
 * tray. One instanced mesh; a leaf that reaches the moss starts again
 * from the top of its own column.
 */
function FallingLeaves() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const leaf = useBuilt(leafGeometry);
  const homes = useMemo(
    () =>
      Array.from({ length: LEAVES }, (_, i) => {
        const side = jit(i, 1) < 0.64;
        const x = side ? (jit(i, 2) < 0.5 ? -1 : 1) * (OUT_X + 0.3 + jit(i, 3) * 1.2) : (jit(i, 3) - 0.5) * 8.2;
        const z = side ? -OUT_Z + jit(i, 4) * (2 * OUT_Z + 0.8) : -OUT_Z - 1.9 - jit(i, 4) * 2.6;
        return { x, z, start: jit(i, 5) * LEAF_TOP, sway: 0.5 + jit(i, 6) * 0.7, size: 0.13 + jit(i, 7) * 0.08, speed: 0.22 + jit(i, 8) * 0.14 };
      }),
    [],
  );
  const o = useMemo(() => new THREE.Object3D(), []);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < LEAVES; i++) {
        const h = homes[i];
        const y = LEAF_TOP - ((t * h.speed + h.start) % LEAF_TOP);
        o.position.set(h.x + Math.sin(t * h.sway + i) * 0.16, GROUND + 0.03 + y, h.z + Math.cos(t * h.sway * 0.8 + i * 2) * 0.1);
        // Side to side like a falling leaf does, and slowly round.
        o.rotation.set(Math.sin(t * h.sway * 2 + i) * 0.7, t * 0.4 * h.sway + i, Math.cos(t * h.sway * 1.6 + i) * 0.5);
        o.scale.setScalar(h.size);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [homes, o],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (m) {
      const c = new THREE.Color();
      for (let i = 0; i < LEAVES; i++) m.setColorAt(i, c.set(LEAF_TINTS[i % LEAF_TINTS.length]));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, LEAVES]} frustumCulled={false}>
      <primitive object={leaf} attach="geometry" />
      <meshStandardMaterial vertexColors roughness={0.8} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/** A soft white patch that fades to nothing at its edge, for the mist. */
function mistTexture(): THREE.Texture {
  return cachedTexture('pandagrove:mist', () => {
    const n = 48;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const dx = (x + 0.5) / n - 0.5;
        const dy = (y + 0.5) / n - 0.5;
        // Not a round blob: ragged, with a thin place or two in it.
        const a = Math.atan2(dy, dx);
        const edge = 0.42 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7);
        const d = Math.hypot(dx, dy) / edge;
        const body = Math.max(0, 1 - d);
        const i = (y * n + x) * 4;
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = Math.round(255 * body * body * (3 - 2 * body) * (0.8 + 0.2 * Math.sin(dx * 19) * Math.sin(dy * 23)));
      }
    }
    const t = new THREE.DataTexture(data, n, n);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  });
}

/**
 * Where the mist lies: x, z, how wide and how deep each patch is. In
 * the far band, the far corners and beside the retreat. None of them
 * reaches the tray or lies over a panda.
 */
const MIST: readonly (readonly [number, number, number, number])[] = [
  [-2.6, -9.5, 3.4, 1.5], [0.9, -9.9, 3.8, 1.3], [3.6, -9.3, 2.6, 1.5],
  [-4.3, -6.3, 1.7, 2.6], [4.45, -5.6, 1.5, 2.2],
  [-4.5, 3.4, 1.5, 3.0], [4.5, 1.9, 1.4, 2.6], [0.4, 8.3, 3.6, 1.2],
];

/** The morning mist: a few thin white sheets lying just off the ground, drifting a hand's width one way and back. */
function Mist() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const map = mistTexture();
  const o = useMemo(() => new THREE.Object3D(), []);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < MIST.length; i++) {
        const [x, z, w, d] = MIST[i];
        const breathe = 1 + 0.08 * Math.sin(t * 0.11 + i * 1.7);
        o.position.set(x + Math.sin(t * 0.06 + i * 2.3) * 0.28, 0.22 + i * 0.02, z + Math.cos(t * 0.05 + i) * 0.16);
        o.rotation.set(-Math.PI / 2, 0, i * 0.9);
        o.scale.set(w * breathe, d * breathe, 1);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [o],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MIST.length]} frustumCulled={false} renderOrder={3}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color="#f4fbf6" map={map} transparent opacity={0.5} depthWrite={false} />
    </instancedMesh>
  );
}

export function PandaLife() {
  return (
    <group>
      <Brook />
      <Panda seat={BIG_PANDA} pose={LYING} phase={1.3} />
      <Panda seat={SMALL_PANDA} pose={SITTING} phase={4.7} />
      <Cub />
      <FallingLeaves />
      <Mist />
    </group>
  );
}

/** For the tests: what the cub's timing comes to. */
export const CUB_TIMING = { hops: HOPS, hop: HOP, radius: CUB_R, trip: TRIP, visit: VISIT } as const;
