import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { CORAL, STEEL, WHITE } from './minigolfBoard';
import {
  BALL_R, ballShown, ballZ, cheerAt, FAIRWAY, fountainAt, FROG, GOLFER, GOLFER_SCALE, GOLFER_Z, GOLFERS, GROUND, hopAt, mouthAt, POND,
  rollAt, swingAt, turnAt,
} from './minigolfPlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Mini Golf course's life (coin shop, built 14 Dec 2026): two
 * golfers, their balls, the frog and the fountain.
 *
 * A golfer stands at the tee of each of the two holes that run down
 * the strips (minigolfBoard.tsx draws them; minigolfPlace.ts is the one
 * sum both use). Every thirteen seconds or so each addresses the ball,
 * draws the putter back and putts; the ball rolls down the fairway
 * toward the player, slowing as it goes, and drops into the cup, and
 * the golfer lifts the putter and hops. On the left the ball runs
 * through a hollow log on the way. On the right it runs in under the
 * tail of a big toy frog and out of its mouth, which opens to let it
 * out; the frog yawns again a little later. Beyond the kiosk a
 * fountain plays in the pond.
 *
 * All of it on a timer: scenery is told nothing about the game. The
 * two holes are half a turn apart, so something is always moving.
 *
 * Built to be read from above: a golfer is a sun hat, two shoulders and
 * a putter held out in front; the frog is a wide head with two big eyes
 * on top and a pink mouth. Moved on a scenery tick that allocates
 * nothing (sceneryClock.ts).
 */

function Fused({ geo, rough = 0.6 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the golfers ──────────────────────────────────────────────────── */

/** Where the arms hang from, measured from the golfer's feet before scaling: the swing turns about this point. */
export const SHOULDER = { y: 0.45, z: 0.05 } as const;
/** How far the putter is swung either way, in radians. */
export const SWING = 0.5;

/**
 * A golfer standing on the origin and facing +z, bent a little over
 * the ball: shoes, trousers, a bright shirt, and a wide sun hat with a
 * band round it, which is most of what the camera sees.
 */
export function golferParts(shirt: string, hat: string, trousers: string, skin: string, band: string): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.075, 0.035, 0.14), p: [s * 0.1, 0.018, 0.02], c: WHITE });
    parts.push(rod([s * 0.1, 0.03, 0], [s * 0.055, 0.25, 0], 0.045, trousers, 0.045, 8));
  }
  parts.push({ g: cyl(0.1, 0.1, 0.05, 12), p: [0, 0.255, 0.005], c: '#4a3a2c' });
  // The body, leaning over the ball, and the shoulders: wide, because the camera is overhead.
  parts.push({ g: cyl(0.085, 0.1, 0.2, 12), p: [0, 0.36, 0.02], r: [0.18, 0, 0], c: shirt });
  parts.push({ g: ball(0.5, 12, 8), p: [0, SHOULDER.y, SHOULDER.z], s: [GOLFER.width, 0.12, 0.18], c: shirt });
  // The head, and the hat: a wide brim, a round crown, a band between.
  parts.push({ g: ball(0.07, 12, 9), p: [0, 0.54, 0.08], c: skin });
  parts.push({ g: cyl(0.125, 0.135, 0.014, 18), p: [0, 0.578, 0.08], c: hat });
  parts.push({ g: cyl(0.074, 0.08, 0.028, 14), p: [0, 0.592, 0.08], c: band });
  parts.push({ g: ball(0.5, 12, 8), p: [0, 0.6, 0.08], s: [0.145, 0.08, 0.145], c: hat });
  return parts;
}

/**
 * The golfer's arms and putter, measured from the shoulders: two arms
 * coming together at the grip, the shaft, and the putter's head on the
 * ground a pace in front. It all turns as one, the way a putt is made.
 */
export function putterParts(shirt: string, skin: string, grip: string): Part[] {
  const hands: [number, number, number] = [0, -0.2, 0.13];
  const head: [number, number, number] = [0, -SHOULDER.y + 0.03, GOLFER.reach - SHOULDER.z];
  const parts: Part[] = [];
  for (const s of [-1, 1]) parts.push(rod([s * 0.13, 0, 0.01], hands, 0.034, shirt, 0.028, 7));
  parts.push({ g: ball(0.04, 8, 6), p: hands, c: skin });
  parts.push(rod(hands, [0, hands[1] - 0.08, hands[2] + 0.03], 0.017, grip, 0.017, 6));
  parts.push(rod([0, hands[1] - 0.06, hands[2] + 0.02], head, 0.011, STEEL, 0.011, 6));
  parts.push({ g: box(0.13, 0.04, 0.045), p: [0, head[1], head[2] + 0.005], c: '#2f3430' });
  parts.push({ g: box(0.13, 0.012, 0.012), p: [0, head[1] + 0.022, head[2] + 0.005], c: WHITE });
  return parts;
}

function Golfer({ index }: { index: number }) {
  const who = GOLFERS[index];
  const body = useRef<THREE.Group | null>(null);
  const arms = useRef<THREE.Group | null>(null);
  const band = index === 0 ? CORAL : '#4aa3b0';
  const bodyGeo = useBuilt(() => fuse(golferParts(who.shirt, who.hat, who.trousers, who.skin, band)), [index]);
  const armsGeo = useBuilt(() => fuse(putterParts(who.shirt, who.skin, index === 0 ? '#3d5a80' : CORAL)), [index]);
  const tick = useMemo(
    () => (t: number) => {
      const s = turnAt(t, index);
      if (body.current) body.current.position.y = hopAt(s);
      // The putter swings like a pendulum toward the player and back; to cheer, it is lifted right up.
      const cheer = cheerAt(s);
      if (arms.current) arms.current.rotation.x = -(swingAt(s) * SWING * (1 - cheer) + cheer * 1.9);
    },
    [index],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[who.side * FAIRWAY.x, GROUND + 0.012, GOLFER_Z]} scale={GOLFER_SCALE}>
      <group ref={body}>
        <Fused geo={bodyGeo} rough={0.75} />
        <group ref={arms} position={[0, SHOULDER.y, SHOULDER.z]}>
          <Fused geo={armsGeo} rough={0.6} />
        </group>
      </group>
    </group>
  );
}

function GolfBall({ index }: { index: number }) {
  const who = GOLFERS[index];
  const ref = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const m = ref.current;
      if (!m) return;
      const s = turnAt(t, index);
      const shown = ballShown(s);
      const z = ballZ(rollAt(s), who.side);
      // It drops as it goes into the cup.
      m.position.set(who.side * FAIRWAY.x, GROUND + 0.012 + BALL_R * shown, z);
      m.scale.setScalar(Math.max(shown, 0.001));
      m.visible = shown > 0.02;
      m.rotation.x = z / BALL_R;
    },
    [index, who.side],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[BALL_R, 12, 9]} />
      <meshStandardMaterial color={who.ball} roughness={0.35} />
    </mesh>
  );
}

/* ── the frog ─────────────────────────────────────────────────────── */

const FROG_SKIN = '#8fae46';
const FROG_DARK = '#6f8f38';
const FROG_BELLY = '#e6dfa8';
const FROG_MOUTH = '#d9788a';
/** Where the frog's head is hinged, from the middle of the frog on the ground: at the back of its head. */
export const FROG_HINGE = { y: 0.15, z: -0.02 } as const;
/** How far back the head tips when the mouth is wide open, in radians. */
export const FROG_GAPE = 0.85;

/**
 * The frog's body and lower jaw, sitting on the origin and facing +z
 * (toward the player): a fat round back, two folded hind legs, two
 * front feet with spread toes, and the lower jaw laid out in front of
 * it like a tray, pink inside with a darker throat and a long paler
 * tongue down the middle for the ball to roll out along.
 */
export function frogBodyParts(): Part[] {
  const { width: W, length: L, height: H } = FROG;
  const parts: Part[] = [
    // The back.
    { g: ball(0.5, 16, 10), p: [0, H * 0.42, -L * 0.2], s: [W * 0.92, H * 1.1, L * 0.62], c: FROG_SKIN },
    // A paler stripe down it, and spots.
    { g: ball(0.5, 10, 8), p: [0, H * 0.5, -L * 0.22], s: [W * 0.2, H * 1.0, L * 0.5], c: '#a9c458' },
    // The lower jaw: a wide flat lip, pink inside.
    { g: ball(0.5, 16, 8), p: [0, 0.045, L * 0.2], s: [W, 0.09, L * 0.6], c: FROG_BELLY },
    { g: ball(0.5, 16, 8), p: [0, 0.07, L * 0.2], s: [W * 0.84, 0.06, L * 0.5], c: FROG_MOUTH },
    { g: ball(0.5, 12, 8), p: [0, 0.08, L * 0.06], s: [W * 0.5, 0.05, L * 0.2], c: '#8a3f52' },
    { g: ball(0.5, 12, 8), p: [0, 0.088, L * 0.27], s: [W * 0.3, 0.04, L * 0.36], c: '#f2a6b8' },
  ];
  for (const [x, z, r] of [[-0.13, -0.3, 0.05], [0.15, -0.22, 0.04], [0.1, -0.42, 0.045], [-0.17, -0.12, 0.035]] as const) {
    const up = Math.sqrt(Math.max(0.05, 1 - (x / (W * 0.46)) ** 2 - ((z + L * 0.2) / (L * 0.31)) ** 2));
    parts.push({ g: ball(r, 8, 6), p: [x, H * 0.42 + H * 0.55 * up - 0.012, z], s: [1, 0.4, 1], c: FROG_DARK });
  }
  for (const s of [-1, 1]) {
    // The hind leg, folded: a thigh along the body and a long foot beside it.
    parts.push({ g: ball(0.5, 10, 8), p: [s * W * 0.4, 0.09, -L * 0.24], s: [0.16, 0.17, 0.34], r: [0, s * 0.2, 0], c: FROG_DARK });
    parts.push({ g: ball(0.5, 8, 6), p: [s * W * 0.47, 0.03, -L * 0.02], s: [0.1, 0.05, 0.26], r: [0, s * -0.25, 0], c: FROG_SKIN });
    // The front foot: three toes spread on the felt.
    for (let k = -1; k <= 1; k++) {
      parts.push(rod([s * W * 0.42, 0.03, L * 0.12], [s * (W * 0.44 + 0.03) + k * 0.045, 0.02, L * 0.3 + (k === 0 ? 0.03 : 0)], 0.022, FROG_SKIN, 0.018, 5));
      parts.push({ g: ball(0.026, 6, 5), p: [s * (W * 0.44 + 0.03) + k * 0.045, 0.022, L * 0.3 + (k === 0 ? 0.03 : 0)], c: '#a9c458' });
    }
  }
  return parts;
}

/**
 * The frog's head, measured from its hinge at the back: a wide flat
 * dome reaching forward over the lower jaw, pink underneath, two big
 * round eyes standing up on top of it (white, a dark pupil looking up
 * at the camera), two nostrils, and a line of smile along its lip.
 */
export function frogHeadParts(): Part[] {
  const { width: W, length: L, height: H } = FROG;
  const len = L * 0.56;
  const parts: Part[] = [
    { g: ball(0.5, 16, 10), p: [0, H * 0.24, len * 0.5], s: [W * 0.98, H * 0.9, len * 1.06], c: FROG_SKIN },
    // Its underside: the roof of the mouth.
    { g: ball(0.5, 14, 6), p: [0, 0.012, len * 0.52], s: [W * 0.84, 0.04, len * 0.9], c: FROG_MOUTH },
    // The lip.
    { g: ball(0.5, 14, 6), p: [0, 0.03, len * 0.55], s: [W * 1.0, 0.05, len * 1.0], c: FROG_DARK },
  ];
  for (const s of [-1, 1]) {
    // The eyes: the lid, the white, the pupil. On top, where the camera is.
    parts.push({ g: ball(0.105, 12, 9), p: [s * W * 0.27, H * 0.62, len * 0.34], c: FROG_SKIN });
    parts.push({ g: ball(0.088, 12, 9), p: [s * W * 0.27, H * 0.7, len * 0.37], c: WHITE });
    parts.push({ g: ball(0.048, 10, 8), p: [s * W * 0.27, H * 0.86, len * 0.4], s: [1, 0.7, 1], c: '#2a2f2c' });
    parts.push({ g: ball(0.014, 6, 5), p: [s * W * 0.27 + 0.02, H * 0.955, len * 0.385], c: WHITE });
    // A nostril.
    parts.push({ g: ball(0.018, 6, 5), p: [s * 0.055, H * 0.52, len * 0.92], c: FROG_DARK });
  }
  return parts;
}

function Frog() {
  const head = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(frogBodyParts()));
  const headGeo = useBuilt(() => fuse(frogHeadParts()));
  const tick = useMemo(
    () => (t: number) => {
      if (head.current) head.current.rotation.x = -mouthAt(t) * FROG_GAPE;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[FAIRWAY.x, GROUND + 0.012, FROG.z]}>
      <Fused geo={bodyGeo} rough={0.55} />
      <group ref={head} position={[0, FROG_HINGE.y, FROG_HINGE.z]}>
        <Fused geo={headGeo} rough={0.5} />
      </group>
    </group>
  );
}

/* ── the fountain ─────────────────────────────────────────────────── */

const DROPS = 21;
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3();

/**
 * The fountain's water: one jet straight up out of the bowl and six
 * arcs falling outward from it into the pond, each a string of three
 * drops that travel along it. One instanced mesh. The jet rises and
 * falls slowly; nothing flashes.
 */
function Fountain() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      const lift = fountainAt(t);
      for (let i = 0; i < DROPS; i++) {
        if (i < 3) {
          // The jet: three drops one above another.
          const k = (i + ((t * 0.9) % 1)) / 3;
          V.set(0, 0.3 + k * 0.34 * lift, 0);
          S.setScalar(0.05 * (1.15 - k * 0.6));
        } else {
          const arc = Math.floor((i - 3) / 3);
          const a = (arc / 6) * Math.PI * 2 + 0.4;
          const k = ((i - 3) % 3) / 3 + ((t * 0.55 + arc * 0.17) % 1) / 3;
          const out = 0.08 + k * 0.42 * (0.75 + 0.25 * lift);
          V.set(Math.cos(a) * out, 0.3 + 4 * k * (1 - k) * 0.3 * lift - k * 0.24, Math.sin(a) * out);
          S.setScalar(0.034 * (1 - k * 0.3));
        }
        mesh.setMatrixAt(i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, DROPS]} position={[POND.x, GROUND, POND.z]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshStandardMaterial color="#e6f6f8" roughness={0.15} emissive="#9fd6e0" emissiveIntensity={0.35} />
    </instancedMesh>
  );
}

export function MinigolfLife() {
  return (
    <group>
      {GOLFERS.map((_g, i) => (
        <Golfer key={`golfer-${i}`} index={i} />
      ))}
      {GOLFERS.map((_g, i) => (
        <GolfBall key={`ball-${i}`} index={i} />
      ))}
      <Frog />
      <Fountain />
    </group>
  );
}
