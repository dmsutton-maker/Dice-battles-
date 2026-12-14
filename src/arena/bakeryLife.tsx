import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { WHITE } from './bakeryBoard';
import {
  BAKER, BAKER_AT, BAKER_SCALE, breathAt, CAT_SCALE, DOUGH, dustAt, earAt, GROUND, HOT_LOAVES, jit, OVEN, PUFF_RISE, puffAt, PUFFS, pushAt, RACK,
  STOOL, TABLE, tailAt, throwAt, wispAt, wispCurl, WISP_RISE, WISPS, wispSize,
} from './bakeryPlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Bakery's life (coin shop, built 14 Dec 2026): the baker, the
 * dough, the steam, the smoke and the cat.
 *
 * The baker stands at the kneading table in the left-hand strip in a
 * tall white hat and kneads: four slow pushes out over the dough, which
 * spreads under the hands and gathers again, then a pinch of flour
 * thrown over it, which hangs as a puff and thins away. In the
 * right-hand strip steam curls off the three round loaves on the
 * cooling rack, and a grey tabby is asleep on a stool: its side rises
 * and falls, the tip of its tail flicks twice every so often, and an
 * ear turns. Smoke drifts from the oven's chimney on the far corner
 * (the oven's own glow is bakeryBoard.tsx's, on the same clock).
 *
 * All of it on a timer: scenery is told nothing about the game.
 *
 * Built to be read from above: the baker is a hat like a mushroom with
 * its pleats, two white shoulders and two arms; the cat is a curl with
 * a striped back, two ears and a tail laid round it. Moved on a scenery
 * tick that allocates nothing (sceneryClock.ts).
 */

const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
const CX = innerWidth / 2 + wallThickness / 2;
const CZ = innerDepth / 2 + wallThickness / 2;

function Fused({ geo, rough = 0.7 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the baker ────────────────────────────────────────────────────── */

/** Where the arms hang from, measured from the baker's feet before scaling: a push moves them about this point. */
export const SHOULDER = { y: 0.46, z: 0.06 } as const;
/** How far the arms go out in a push, before scaling, and how far the baker leans into it, in radians. */
export const PUSH_REACH = 0.07;
export const PUSH_LEAN = 0.13;

const JACKET = '#f6f3ea';
const SKIN = '#e2b48c';
const KERCHIEF = '#d9705e';

/**
 * A baker standing on the origin and facing +z, leaning a little over
 * the table: shoes, checked trousers, a white jacket with a long apron
 * down the front of it, a coral kerchief at the neck, and the tall
 * white hat, a pleated puff on a band, which is most of what the
 * camera sees.
 */
export function bakerParts(): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.075, 0.035, 0.14), p: [s * 0.09, 0.018, 0.02], c: '#3a3430' });
    parts.push(rod([s * 0.09, 0.03, 0], [s * 0.055, 0.25, 0], 0.045, '#7c8a9a', 0.045, 8));
  }
  // The jacket, and the apron down the front of it, tied at the waist.
  parts.push({ g: cyl(0.09, 0.105, 0.24, 12), p: [0, 0.35, 0.02], r: [0.2, 0, 0], c: JACKET });
  parts.push({ g: box(0.15, 0.2, 0.02), p: [0, 0.3, 0.115], r: [0.2, 0, 0], c: '#e3ddd0' });
  parts.push({ g: cyl(0.106, 0.106, 0.022, 12), p: [0, 0.3, 0.012], r: [0.2, 0, 0], c: '#d5cebf' });
  // The shoulders: wide, because the camera is overhead.
  parts.push({ g: ball(0.5, 12, 8), p: [0, SHOULDER.y, SHOULDER.z], s: [BAKER.width, 0.12, 0.19], c: JACKET });
  // Two rows of buttons down the front.
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) parts.push({ g: ball(0.012, 5, 4), p: [s * 0.04, 0.44 - i * 0.05, 0.145 - i * 0.012], c: '#b9b2a2' });
  parts.push({ g: ball(0.5, 8, 6), p: [0, 0.505, 0.115], s: [0.13, 0.05, 0.08], c: KERCHIEF });
  // The head; the hat's band; the puff of the hat, pleated all round.
  parts.push({ g: ball(0.072, 12, 9), p: [0, 0.555, 0.1], c: SKIN });
  parts.push({ g: cyl(0.08, 0.078, 0.07, 16), p: [0, 0.625, 0.095], c: '#ebe6da' });
  parts.push({ g: ball(0.5, 16, 10), p: [0, 0.7, 0.09], s: [0.22, 0.15, 0.22], c: WHITE });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const out = 0.074;
    parts.push({ g: ball(0.5, 6, 5), p: [Math.cos(a) * out, 0.726, 0.09 + Math.sin(a) * out], s: [0.075, 0.09, 0.022], r: [0, -a, 0], c: '#dedace' });
  }
  parts.push({ g: ball(0.5, 8, 6), p: [0, 0.762, 0.09], s: [0.07, 0.03, 0.07], c: '#eeebe2' });
  return parts;
}

/**
 * The baker's arms, measured from the shoulders: two white sleeves
 * rolled to the elbow, two bare forearms dusted with flour, and the
 * hands, set down side by side on the dough a reach in front.
 */
export function armParts(): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    const elbow: [number, number, number] = [s * 0.15, -0.07, 0.12];
    const hand: [number, number, number] = [s * 0.055, -0.12, BAKER.reach - SHOULDER.z - 0.035];
    parts.push(rod([s * 0.14, 0, 0.01], elbow, 0.04, JACKET, 0.036, 7));
    parts.push({ g: ball(0.04, 7, 5), p: elbow, c: '#e3ddd0' });
    parts.push(rod(elbow, hand, 0.03, SKIN, 0.026, 7));
    parts.push({ g: ball(0.5, 8, 6), p: [hand[0], hand[1], hand[2] + 0.01], s: [0.075, 0.05, 0.09], c: '#ecd2b4' });
  }
  return parts;
}

function Baker() {
  const body = useRef<THREE.Group | null>(null);
  const arms = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(bakerParts()));
  const armsGeo = useBuilt(() => fuse(armParts()));
  const tick = useMemo(
    () => (t: number) => {
      const push = pushAt(t);
      const lift = throwAt(t);
      // Leaning into the push from the feet; the arms go out with it, and come up to throw the flour.
      if (body.current) body.current.rotation.x = push * PUSH_LEAN;
      if (arms.current) {
        arms.current.position.z = SHOULDER.z + push * PUSH_REACH;
        arms.current.rotation.x = -lift * 0.75;
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[BAKER_AT.x, GROUND, BAKER_AT.z]} scale={BAKER_SCALE}>
      <group ref={body}>
        <Fused geo={bodyGeo} rough={0.8} />
        <group ref={arms} position={[0, SHOULDER.y, SHOULDER.z]}>
          <Fused geo={armsGeo} rough={0.75} />
        </group>
      </group>
    </group>
  );
}

/** The dough on the table: it spreads under the hands in a push, and gathers itself again. */
function Dough() {
  const ref = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const m = ref.current;
      if (!m) return;
      const push = pushAt(t);
      m.scale.set(1 + 0.2 * push, 0.62 - 0.2 * push, 1 + 0.26 * push);
      m.position.z = DOUGH.z + 0.07 * push;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh ref={ref} position={[DOUGH.x, GROUND + TABLE.top, DOUGH.z]}>
      <sphereGeometry args={[DOUGH.r, 14, 10]} />
      <meshStandardMaterial color="#efdcb4" roughness={0.9} />
    </mesh>
  );
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3();

const MOTES = 6;

/** The pinch of flour the baker throws: a puff over the table that swells, drifts apart and thins away. One instanced mesh. */
function FlourPuff() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      const k = dustAt(t);
      for (let i = 0; i < MOTES; i++) {
        const a = (i / MOTES) * Math.PI * 2 + 0.4;
        const out = 0.05 + (1 - k) * 0.2 + jit(i, 1) * 0.05;
        V.set(Math.cos(a) * out, 0.3 + jit(i, 2) * 0.12 + (1 - k) * 0.1, Math.sin(a) * out * 0.8);
        S.setScalar(Math.max(k * (0.09 + jit(i, 3) * 0.05), 0.0001));
        mesh.setMatrixAt(i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, MOTES]} position={[DOUGH.x, GROUND + TABLE.top, DOUGH.z]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.55} depthWrite={false} />
    </instancedMesh>
  );
}

/* ── the steam and the smoke ──────────────────────────────────────── */

const WISP_COUNT = HOT_LOAVES.length * WISPS;
const STEAM = new THREE.Color('#ffffff');
const SMOKE = new THREE.Color('#b4aea6');

/**
 * Steam off the three loaves on the cooling rack, and smoke from the
 * oven's chimney: soft white puffs that swell as they rise, curl to one
 * side and back, and thin to nothing. Each is always somewhere on its
 * way up and comes and goes by its size, so nothing appears or
 * vanishes in a frame. One instanced mesh.
 */
function Steam() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let j = 0; j < HOT_LOAVES.length; j++) {
        for (let i = 0; i < WISPS; i++) {
          const n = j * WISPS + i;
          const k = wispAt(t, j, i);
          V.set(
            RACK.x + HOT_LOAVES[j][0] + wispCurl(k, jit(n, 1)),
            GROUND + RACK.top + 0.2 + k * WISP_RISE,
            RACK.z + HOT_LOAVES[j][1] - k * 0.05,
          );
          const size = wispSize(k) * (0.085 + k * 0.07);
          S.set(Math.max(size, 0.0001), Math.max(size * 0.8, 0.0001), Math.max(size, 0.0001));
          mesh.setMatrixAt(n, M.compose(V, Q, S));
        }
      }
      for (let i = 0; i < PUFFS; i++) {
        const k = puffAt(t, i);
        V.set(-CX + OVEN.chimneyX + wispCurl(k, 0.3 + i * 0.21) * 0.8 - k * 0.1, OVEN.chimneyTop + 0.03 + k * PUFF_RISE, -CZ + OVEN.chimneyZ - k * 0.12);
        S.setScalar(Math.max(wispSize(k) * (0.08 + k * 0.1), 0.0001));
        mesh.setMatrixAt(WISP_COUNT + i, M.compose(V, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      // Steam is white; the chimney's smoke is a shade greyer, so it shows against the pale floor.
      for (let n = 0; n < WISP_COUNT + PUFFS; n++) mesh.setColorAt(n, n < WISP_COUNT ? STEAM : SMOKE);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, WISP_COUNT + PUFFS]} frustumCulled={false}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.6} depthWrite={false} />
    </instancedMesh>
  );
}

/* ── the cat ──────────────────────────────────────────────────────── */

const FUR = '#8e8b89';
const FUR_DARK = '#66625f';
const FUR_PALE = '#f2ede4';
/** The curl of the tail: how far out from the middle of the cat it lies, and where along the curl the part that flicks begins. */
export const TAIL = { r: 0.2, from: 2.75, hinge: 1.15, to: 0.2 } as const;
/** How far the tip of the tail swings in a flick, in radians. */
export const TAIL_SWING = 0.55;

const tailPoint = (a: number): [number, number, number] => [Math.cos(a) * TAIL.r * 1.05, 0.035, Math.sin(a) * TAIL.r * 0.86];

/**
 * A cat asleep, curled on the origin with its head toward the player:
 * a round grey back with darker stripes across it, a haunch, the head
 * tucked down on white front paws with two pointed ears and its eyes
 * shut, and the near half of the tail laid round its side.
 */
export function catParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.5, 14, 9), p: [-0.01, 0.081, -0.02], s: [0.36, 0.16, 0.3], c: FUR },
    { g: ball(0.5, 10, 8), p: [-0.1, 0.075, 0.02], s: [0.2, 0.15, 0.22], c: FUR },
  ];
  // The stripes: bars of darker fur over the back, each a little longer than the back is high so it shows.
  for (let i = 0; i < 5; i++) {
    const x = -0.12 + i * 0.055;
    const up = Math.sqrt(Math.max(0.1, 1 - ((x + 0.01) / 0.18) ** 2));
    parts.push({ g: ball(0.5, 8, 6), p: [x, 0.085, -0.03], s: [0.024, 0.161 * up, 0.24 * up], c: FUR_DARK });
  }
  // The head, tucked down toward the player and a little to one side; white muzzle and chest.
  parts.push({ g: ball(0.5, 9, 7), p: [0.07, 0.04, 0.1], s: [0.16, 0.07, 0.1], c: FUR_PALE });
  parts.push({ g: ball(0.082, 12, 9), p: [0.1, 0.082, 0.09], s: [1, 0.8, 1], c: FUR });
  parts.push({ g: ball(0.04, 8, 6), p: [0.115, 0.066, 0.155], s: [1, 0.7, 1], c: FUR_PALE });
  parts.push({ g: ball(0.01, 5, 4), p: [0.117, 0.078, 0.19], c: '#d99a94' });
  // Its eyes, shut: two dark lines on top of the head, where the camera is.
  for (const s of [-1, 1]) parts.push({ g: box(0.03, 0.004, 0.007), p: [0.1 + s * 0.036, 0.143, 0.125], r: [0, s * 0.4, 0], c: '#3a3634' });
  // A stripe between the ears, and the one ear that keeps still.
  parts.push({ g: ball(0.5, 6, 5), p: [0.1, 0.146, 0.075], s: [0.016, 0.012, 0.07], c: FUR_DARK });
  parts.push({ g: cone(0.032, 0.06, 4), p: [0.052, 0.155, 0.055], r: [0, 0.6, 0.18], c: FUR });
  parts.push({ g: cone(0.018, 0.04, 4), p: [0.054, 0.156, 0.06], r: [0, 0.6, 0.18], c: '#d9a8a0' });
  // White front paws, under the chin.
  parts.push({ g: ball(0.5, 7, 5), p: [0.03, 0.03, 0.15], s: [0.07, 0.045, 0.06], c: FUR_PALE });
  // The tail, from the rump round the side as far as the part that moves.
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const a0 = TAIL.from + ((TAIL.hinge - TAIL.from) * i) / steps;
    const a1 = TAIL.from + ((TAIL.hinge - TAIL.from) * (i + 1)) / steps;
    parts.push(rod(tailPoint(a0), tailPoint(a1), 0.034, i % 2 ? FUR_DARK : FUR, 0.034, 7));
    parts.push({ g: ball(0.034, 7, 5), p: tailPoint(a1), c: i % 2 ? FUR_DARK : FUR });
  }
  return parts;
}

/** The end of the tail, measured from where it hinges: ringed, a pale tip. It flicks. */
export function tailTipParts(): Part[] {
  const parts: Part[] = [];
  const hinge = tailPoint(TAIL.hinge);
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const a0 = TAIL.hinge + ((TAIL.to - TAIL.hinge) * i) / steps;
    const a1 = TAIL.hinge + ((TAIL.to - TAIL.hinge) * (i + 1)) / steps;
    const p0 = tailPoint(a0);
    const p1 = tailPoint(a1);
    const r = 0.034 - i * 0.003;
    const c = i === steps - 1 ? FUR_PALE : i % 2 ? FUR : FUR_DARK;
    parts.push(rod([p0[0] - hinge[0], 0, p0[2] - hinge[2]], [p1[0] - hinge[0], 0, p1[2] - hinge[2]], r, c, r - 0.003, 7));
    parts.push({ g: ball(r - 0.003, 7, 5), p: [p1[0] - hinge[0], 0, p1[2] - hinge[2]], c });
  }
  return parts;
}

function Cat() {
  const body = useRef<THREE.Group | null>(null);
  const tail = useRef<THREE.Group | null>(null);
  const ear = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(catParts()));
  const tipGeo = useBuilt(() => fuse(tailTipParts()));
  const earGeo = useBuilt(() =>
    fuse([
      { g: cone(0.032, 0.06, 4), p: [0, 0.03, 0], c: FUR },
      { g: cone(0.018, 0.04, 4), p: [0.002, 0.03, 0.005], c: '#d9a8a0' },
    ]),
  );
  const hinge = tailPoint(TAIL.hinge);
  const tick = useMemo(
    () => (t: number) => {
      if (body.current) body.current.scale.y = 1 + 0.05 * breathAt(t);
      if (tail.current) tail.current.rotation.y = tailAt(t) * TAIL_SWING;
      if (ear.current) ear.current.rotation.y = -0.6 - earAt(t) * 0.7;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[STOOL.x, GROUND + STOOL.top + 0.004, STOOL.z]} scale={CAT_SCALE}>
      <group ref={body}>
        <Fused geo={bodyGeo} rough={0.95} />
        <group ref={ear} position={[0.148, 0.125, 0.055]} rotation={[0, -0.6, -0.18]}>
          <Fused geo={earGeo} rough={0.95} />
        </group>
      </group>
      <group ref={tail} position={hinge}>
        <Fused geo={tipGeo} rough={0.95} />
      </group>
    </group>
  );
}

export function BakeryLife() {
  return (
    <group>
      <Baker />
      <Dough />
      <FlourPuff />
      <Steam />
      <Cat />
    </group>
  );
}
