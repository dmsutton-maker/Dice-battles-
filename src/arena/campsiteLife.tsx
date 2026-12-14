import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cone, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { canoeParts } from './campsiteBoard';
import {
  canoeAt, FIREFLIES, fireflyAt, fireflyGlow, GROUND, OWL, owlBlink, owlTurn, OWL_TURN, PADDLE, raccoonAt, raccoonLap, raccoonSniff,
} from './campsitePlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Campsite's life (coin shop, built 14 Dec 2026): the owl, the
 * raccoon, the canoe and the fireflies.
 *
 * The owl sits on its stump to the left of the camper van and turns
 * its head: ahead, slowly round to one side, round to the other, and
 * ahead again, with a slow blink now and then. Its face is tipped up,
 * so the two big eyes are what the camera sees.
 *
 * The raccoon keeps under the picnic table in the left strip. It trots
 * out from under the near end nose first, goes up to the cooler, stops
 * and sniffs at it, turns and goes back under; later it comes out of
 * the far end, turns and goes back in. It always faces the way it is
 * going.
 *
 * Somebody in a straw hat paddles a canoe round the lake: out from
 * behind the van into the bay, round, and back behind it.
 *
 * Fireflies blink in the strips and over the point, each in its own
 * time.
 *
 * All on a timer: scenery is told nothing about the game. Built to be
 * read from above: the owl is two eyes in a round face between two ear
 * tufts, the raccoon is a mask, two ears and a ringed tail. The owl is
 * three draw calls, the raccoon and the canoe two each and the
 * fireflies one. Moved on a scenery tick that allocates nothing
 * (sceneryClock.ts).
 */

const P = new THREE.Vector3();
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();
const C = new THREE.Color();

function Fused({ geo, rough = 0.85 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the owl ──────────────────────────────────────────────────────── */

const TAWNY = '#8f6c48';
const TAWNY_DARK = '#6c5036';
const FACE = '#ecdcba';
const AMBER = '#f0b43c';
const BEAK = '#d9a04a';

/** How far the owl's face is tipped up toward the camera, in radians from straight ahead. */
const FACE_TILT = 0.95;

/** The owl's body, sitting on the origin and facing +z: round, a pale speckled front, a folded wing each side, two feet and a short tail. */
export function owlBodyParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.5, 14, 10), p: [0, 0.25, 0], s: [0.5, 0.5, 0.44], c: TAWNY },
    { g: ball(0.5, 12, 8), p: [0, 0.23, 0.12], s: [0.36, 0.42, 0.24], c: FACE },
    { g: box(0.2, 0.03, 0.14), p: [0, 0.06, -0.22], r: [0.5, 0, 0], c: TAWNY_DARK },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: ball(0.5, 10, 8), p: [s * 0.21, 0.25, -0.03], s: [0.16, 0.42, 0.36], c: TAWNY_DARK });
    // A row of pale bars on each wing, which is how a folded wing reads from above.
    for (let i = 0; i < 3; i++) parts.push({ g: box(0.02, 0.02, 0.09), p: [s * 0.265, 0.33 - i * 0.08, -0.04 + i * 0.02], r: [0, 0, s * 0.3], c: '#b89468' });
    parts.push({ g: ball(0.5, 6, 5), p: [s * 0.08, 0.02, 0.16], s: [0.09, 0.05, 0.12], c: BEAK });
  }
  // The speckles down its front.
  for (let i = 0; i < 7; i++) {
    const x = ((i % 3) - 1) * 0.085 + (i > 2 ? 0.04 : 0);
    const y = 0.32 - Math.floor(i / 3) * 0.085;
    parts.push({ g: ball(0.5, 5, 4), p: [x, y, 0.235 - Math.abs(x) * 0.25 - (0.32 - y) * 0.1], s: [0.04, 0.03, 0.02], c: '#b89468' });
  }
  return parts;
}

/** A point on the owl's tipped-up face: `x` across, `v` up the face, `out` proud of it. Measured from the middle of the head. */
function onFace(x: number, v: number, out: number): [number, number, number] {
  const cs = Math.cos(FACE_TILT);
  const sn = Math.sin(FACE_TILT);
  // The face's own "up" leans back, and its "out" points up and forward.
  return [x, 0.03 + v * sn + out * cs, 0.1 - v * cs + out * sn];
}

/** The owl's head, about the origin and facing +z: a round head, the pale face tipped up to the sky, two big amber eyes, a beak and two ear tufts. */
export function owlHeadParts(): Part[] {
  const parts: Part[] = [{ g: ball(0.5, 14, 10), s: [0.48, 0.4, 0.42], c: TAWNY }];
  const flat: [number, number, number] = [Math.PI / 2 - FACE_TILT, 0, 0];
  for (const s of [-1, 1]) {
    // The disc of pale feathers round each eye, then the eye, its pupil and the light in it.
    parts.push({ g: cyl(0.112, 0.112, 0.02, 16), p: onFace(s * 0.098, 0.01, 0.1), r: flat, c: FACE });
    parts.push({ g: cyl(0.07, 0.07, 0.02, 14), p: onFace(s * 0.098, 0.01, 0.112), r: flat, c: AMBER });
    parts.push({ g: cyl(0.038, 0.038, 0.02, 12), p: onFace(s * 0.098, 0.01, 0.122), r: flat, c: '#2a2420' });
    parts.push({ g: cyl(0.013, 0.013, 0.02, 8), p: onFace(s * 0.098 + 0.014, 0.028, 0.128), r: flat, c: '#fffaf0' });
    // An ear tuft, leaning out.
    parts.push({ g: cone(0.05, 0.15, 6), p: [s * 0.16, 0.18, -0.02], r: [-0.25, 0, -s * 0.5], c: TAWNY_DARK });
  }
  // The brow between the eyes, and the beak under them.
  parts.push({ g: box(0.035, 0.02, 0.09), p: onFace(0, 0.07, 0.115), r: flat, c: TAWNY_DARK });
  parts.push({ g: cone(0.03, 0.07, 6), p: onFace(0, -0.07, 0.13), r: [Math.PI - FACE_TILT, 0, 0], c: BEAK });
  return parts;
}

/** The owl's eyelids, shut: a pale disc over each eye. Scaled away to nothing while its eyes are open. */
export function owlLidParts(): Part[] {
  const flat: [number, number, number] = [Math.PI / 2 - FACE_TILT, 0, 0];
  return [-1, 1].flatMap((s): Part[] => [
    { g: cyl(0.074, 0.074, 0.02, 14), p: onFace(s * 0.098, 0.01, 0.132), r: flat, c: '#d8c49c' },
    { g: box(0.11, 0.02, 0.012), p: onFace(s * 0.098, -0.005, 0.143), r: flat, c: TAWNY_DARK },
  ]);
}

function Owl() {
  const head = useRef<THREE.Group | null>(null);
  const lids = useRef<THREE.Group | null>(null);
  const body = useBuilt(() => fuse(owlBodyParts()));
  const headGeo = useBuilt(() => fuse(owlHeadParts()));
  const lidGeo = useBuilt(() => fuse(owlLidParts()));
  const tick = useMemo(
    () => (t: number) => {
      if (head.current) head.current.rotation.y = owlTurn(t) * OWL_TURN;
      if (lids.current) {
        lids.current.visible = owlBlink(t) > 0.5;
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[OWL.x, OWL.perch, OWL.z]} scale={OWL.scale}>
      <Fused geo={body} rough={0.95} />
      <group ref={head} position={[0, 0.5, 0.02]}>
        <Fused geo={headGeo} rough={0.9} />
        <group ref={lids}>
          <Fused geo={lidGeo} rough={0.9} />
        </group>
      </group>
    </group>
  );
}

/* ── the raccoon ──────────────────────────────────────────────────── */

const FUR = '#8f877a';
const FUR_DARK = '#5f584e';
const MASK = '#2c2828';
const MUZZLE = '#ece4d2';

/** The raccoon's body, standing on the origin with its nose toward +z: a round grey back, a head with the black mask across it, two ears, four paws. */
export function raccoonParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.5, 14, 10), p: [0, 0.14, -0.04], s: [0.28, 0.24, 0.46], c: FUR },
    { g: ball(0.5, 10, 8), p: [0, 0.165, -0.06], s: [0.13, 0.22, 0.42], c: FUR_DARK },
    // The head: wide, a pale brow and muzzle, the mask across the eyes between them.
    { g: ball(0.5, 12, 9), p: [0, 0.17, 0.25], s: [0.27, 0.2, 0.24], c: '#a39b8c' },
    { g: ball(0.5, 10, 6), p: [0, 0.215, 0.29], s: [0.25, 0.09, 0.105], c: MASK },
    { g: ball(0.5, 8, 6), p: [0, 0.225, 0.21], s: [0.2, 0.08, 0.07], c: MUZZLE },
    { g: ball(0.5, 10, 8), p: [0, 0.15, 0.36], s: [0.11, 0.1, 0.13], c: MUZZLE },
    { g: ball(0.026, 8, 6), p: [0, 0.165, 0.42], c: '#1c1818' },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: ball(0.017, 6, 5), p: [s * 0.058, 0.255, 0.3], c: '#fffaf0' });
    parts.push({ g: ball(0.5, 8, 6), p: [s * 0.095, 0.27, 0.19], s: [0.085, 0.07, 0.05], c: MASK });
    parts.push({ g: ball(0.5, 6, 5), p: [s * 0.095, 0.275, 0.2], s: [0.045, 0.045, 0.03], c: MUZZLE });
    parts.push({ g: ball(0.5, 6, 5), p: [s * 0.1, 0.03, 0.16], s: [0.075, 0.06, 0.1], c: MASK });
    parts.push({ g: ball(0.5, 6, 5), p: [s * 0.105, 0.03, -0.2], s: [0.08, 0.06, 0.11], c: MASK });
  }
  return parts;
}

/** The raccoon's tail, from where it joins the body back along -z: five rings, dark and pale by turns, a dark tip. */
export function raccoonTailParts(): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 6; i++) {
    const r = 0.07 - i * 0.006;
    parts.push({ g: ball(r, 10, 7), p: [0, 0.01 + i * 0.012, -0.03 - i * 0.056], s: [1, 0.9, 0.62], c: i % 2 === 0 ? '#b8b0a0' : MASK });
  }
  return parts;
}

function Raccoon() {
  const ref = useRef<THREE.Group | null>(null);
  const tail = useRef<THREE.Group | null>(null);
  const body = useBuilt(() => fuse(raccoonParts()));
  const tailGeo = useBuilt(() => fuse(raccoonTailParts()));
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const heading = raccoonAt(raccoonLap(t), P);
      const sniff = raccoonSniff(t);
      // Trotting, it bobs; sniffing, it stretches its nose out and swings it from side to side.
      const trot = (1 - sniff) * 0.012 * Math.abs(Math.sin(t * 6));
      g.position.set(P.x, GROUND + trot, P.z + sniff * 0.05);
      g.rotation.set(0, heading + sniff * 0.3 * Math.sin(t * 2.1), 0);
      if (tail.current) tail.current.rotation.y = 0.35 * Math.sin(t * (1.6 + sniff * 1.4));
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref}>
      <Fused geo={body} rough={0.95} />
      <group ref={tail} position={[0, 0.13, -0.24]}>
        <Fused geo={tailGeo} rough={0.95} />
      </group>
    </group>
  );
}

/* ── the canoe ────────────────────────────────────────────────────── */

/** The paddler, sitting on the origin and facing +z: a rust shirt, a straw hat, which is most of what the camera sees. */
function paddlerParts(): Part[] {
  return [
    { g: ball(0.5, 10, 8), p: [0, 0.2, -0.02], s: [0.2, 0.24, 0.16], c: '#b5653a' },
    { g: ball(0.058, 10, 8), p: [0, 0.34, 0], c: '#e9bf9a' },
    { g: cyl(0.115, 0.125, 0.014, 16), p: [0, 0.375, 0], c: '#ead9a8' },
    { g: cyl(0.055, 0.065, 0.05, 12), p: [0, 0.405, 0], c: '#ead9a8' },
    { g: cyl(0.067, 0.067, 0.016, 12), p: [0, 0.39, 0], c: '#3f8f9c' },
    // A pack and a rolled blanket in the bow.
    { g: ball(0.5, 8, 6), p: [0, 0.14, 0.26], s: [0.17, 0.14, 0.2], c: '#6f7f4a' },
  ];
}

/** The paddle, held across: its grip at the origin, the shaft out to one side and down to the blade in the water. */
function paddleParts(): Part[] {
  return [
    rod([-0.06, 0.02, 0], [0.24, -0.1, 0.02], 0.012, '#d9c49c', 0.012, 5),
    { g: box(0.11, 0.012, 0.07), p: [0.28, -0.115, 0.02], r: [0, 0, -0.38], c: '#d9c49c' },
    { g: ball(0.03, 6, 5), p: [0.0, 0.0, 0.0], c: '#e9bf9a' },
  ];
}

function Canoe() {
  const ref = useRef<THREE.Group | null>(null);
  const paddle = useRef<THREE.Group | null>(null);
  const hull = useBuilt(() => fuse([...canoeParts('#c2703c', '#e6c690'), ...paddlerParts()]));
  const paddleGeo = useBuilt(() => fuse(paddleParts()));
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      const heading = canoeAt(t / PADDLE.seconds, P);
      // It rides the water: up and down a finger, and rocking as the paddle goes in.
      g.position.set(P.x, GROUND + 0.02 + 0.008 * Math.sin(t * 1.3), P.z);
      g.rotation.set(0, heading, 0.05 * Math.sin(t * 1.5));
      // A stroke every four seconds or so: the blade swings from ahead to astern and comes back.
      if (paddle.current) paddle.current.rotation.set(0, 0.55 * Math.sin(t * 1.5), 0.12 * Math.cos(t * 1.5));
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref}>
      <Fused geo={hull} rough={0.7} />
      <group ref={paddle} position={[0.06, 0.26, 0.06]}>
        <Fused geo={paddleGeo} rough={0.7} />
      </group>
    </group>
  );
}

/* ── fireflies ────────────────────────────────────────────────────── */

const FLY_LIT = new THREE.Color('#f6f7a0');

/** The fireflies: one instanced mesh of soft unlit points, each faded up and down in its own time. */
function Fireflies() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < FIREFLIES; i++) {
        const glow = fireflyGlow(i, t);
        fireflyAt(i, t, P);
        // Lit, it is a point with a little bloom; unlit, it is nothing at all.
        S.setScalar(glow < 0.03 ? 0.0001 : 0.55 + glow * 0.75);
        mesh.setMatrixAt(i, M.compose(P, Q, S));
        mesh.setColorAt(i, C.copy(FLY_LIT).multiplyScalar(0.55 + glow * 0.45));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, FIREFLIES]} frustumCulled={false}>
      <sphereGeometry args={[0.05, 8, 6]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

export function CampsiteLife() {
  return (
    <group>
      <Owl />
      <Raccoon />
      <Canoe />
      <Fireflies />
    </group>
  );
}
