import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { CREAM, fishShape, KELP } from './aquariumBoard';
import {
  bubbleAt, BUBBLE_STREAMS, BUBBLES_EACH, FISH_COUNT, fishAt, GLASS, GROUND, RAY, rayAt, SCHOOLS, strokeAt, TANK, TURTLE, turtleAt, VISITOR, visitorAt,
} from './aquariumPlace';
import { ball, box, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { useSceneryTick } from './sceneryClock';

/**
 * The Aquarium's life (coin shop, built 14 Dec 2026): the fish in the
 * tanks, a ray, a sea turtle, bubbles, and a child looking at it all.
 *
 * Schools of fish lap the tanks slowly, seen from above in the open
 * tops of the two long walls and the near wall, each fish wagging its
 * tail as it goes. A ray glides the length of the far tank and back.
 * A sea turtle crosses the far wall's glass on a slow figure of eight,
 * rowing with its front flippers, and streams of bubbles rise behind
 * the same glass. In the strip on the right a child walks along the
 * tank, stops and points at a fish, and walks back. (The jellyfish,
 * the fish in the porthole and the bowls, and the bubble lamps move
 * too: they are part of the pieces they belong to, aquariumBoard.tsx.)
 *
 * All of it on timers: scenery is told nothing about the game. Nothing
 * is over the tray: the fish are in the walls' own tops, between the
 * rails, and the turtle and the bubbles lie on the far wall's glass
 * like stickers, a few millimetres proud of it.
 *
 * Moved on scenery ticks that allocate nothing (sceneryClock.ts).
 */

const halfD = TUNING.tray.innerDepth / 2;

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const WHERE = { x: 0, z: 0, heading: 0 };

/* ── the fish in the open tops ────────────────────────────────────── */

/**
 * A fish lying on its side in the water, as the camera sees it from
 * above, nose toward +z: a pale body (white here; each school's color
 * is laid over it), a darker band behind the head, a dark eye.
 */
export function fishGeometry(): THREE.BufferGeometry {
  const lay = (g: THREE.BufferGeometry, y: number) => {
    g.rotateX(-Math.PI / 2);
    g.rotateY(-Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  };
  const band = new THREE.PlaneGeometry(0.028, 0.1);
  band.translate(0.045, 0, 0);
  const eye = new THREE.CircleGeometry(0.014, 8);
  eye.translate(0.1, 0.012, 0);
  return fuse([
    { g: lay(new THREE.ShapeGeometry(fishShape(), 6), 0), c: '#ffffff' },
    { g: lay(band, 0.002), c: '#c4c8cc' },
    { g: lay(eye, 0.004), c: '#27323c' },
  ]);
}

/**
 * Every fish in the three tanks, one instanced mesh. A school keeps
 * together; a fish keeps its place in the school.
 */
function WallFish() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => fishGeometry());
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      let n = 0;
      for (let s = 0; s < SCHOOLS.length; s++) {
        const school = SCHOOLS[s];
        for (let k = 0; k < school.count; k++, n++) {
          fishAt(t, s, k, WHERE);
          V.set(WHERE.x, TANK.fishY + (n % 3) * 0.002, WHERE.z);
          Q.setFromAxisAngle(UP, WHERE.heading);
          S.setScalar(school.size);
          mesh.setMatrixAt(n, M.compose(V, Q, S));
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      const tint = new THREE.Color();
      let n = 0;
      for (const school of SCHOOLS) for (let k = 0; k < school.count; k++, n++) mesh.setColorAt(n, tint.set(school.color));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, FISH_COUNT]} geometry={geo} frustumCulled={false}>
      <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/* ── the ray in the far tank ──────────────────────────────────────── */

/**
 * The ray from above, nose toward +z: two swept wings coming to a point
 * each side, a slate-blue back paler toward the wing tips, two pale
 * eyes and a whip of a tail. No spots: a pale square with dots on it
 * beside a dice board is a dice.
 */
export function rayParts(): Part[] {
  const W = RAY.span / 2;
  const wings = new THREE.Shape();
  wings.moveTo(0, 0.15);
  wings.quadraticCurveTo(W * 0.42, 0.1, W, -0.035);
  wings.quadraticCurveTo(W * 0.4, -0.02, W * 0.12, -0.11);
  wings.lineTo(-W * 0.12, -0.11);
  wings.quadraticCurveTo(-W * 0.4, -0.02, -W, -0.035);
  wings.quadraticCurveTo(-W * 0.42, 0.1, 0, 0.15);
  const flat = (g: THREE.BufferGeometry, y: number) => {
    // The shape's +y is the nose: lay it down with the nose toward +z.
    g.rotateX(Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  };
  const back = new THREE.Shape();
  back.moveTo(0, 0.11);
  back.quadraticCurveTo(W * 0.36, 0.06, W * 0.3, -0.03);
  back.lineTo(0, -0.09);
  back.lineTo(-W * 0.3, -0.03);
  back.quadraticCurveTo(-W * 0.36, 0.06, 0, 0.11);
  const parts: Part[] = [
    { g: flat(new THREE.ShapeGeometry(wings, 8), 0), c: '#a9c0d4' },
    { g: flat(new THREE.ShapeGeometry(back, 8), 0.002), c: '#7f9ab4' },
    { g: box(0.014, 0.004, 0.26), p: [0, 0, -0.23], c: '#7f9ab4' },
  ];
  for (const x of [-0.03, 0.03]) parts.push({ g: flat(new THREE.CircleGeometry(0.011, 8), 0.004), p: [x, 0, 0.085], c: '#f2f8fb' });
  return parts;
}

function Ray() {
  const ref = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => fuse(rayParts()));
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      rayAt(t, WHERE);
      g.position.set(WHERE.x, TANK.fishY + 0.008, WHERE.z);
      g.rotation.y = WHERE.heading;
      // Its wings rise and fall: from above, it grows a little broader and narrower.
      g.scale.x = 1 + 0.1 * Math.sin(t * 1.9);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref}>
      <mesh geometry={geo}>
        <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ── the sea turtle on the far wall's glass ───────────────────────── */

const SHELL = '#6f8f4e';
const SHELL_DARK = '#48683e';
const SCUTE = '#a6c272';
const SKIN = '#b4d284';
/** Where a front flipper is hinged, from the middle of the shell, and how far it sweeps either way (radians). */
export const SHOULDER = { x: 0.09, y: 0.095 } as const;
export const STROKE = 0.5;

const oval = (rx: number, ry: number, n = 20) => {
  const g = new THREE.CircleGeometry(1, n);
  g.scale(rx, ry, 1);
  return g;
};

/**
 * The turtle's body, flat in the xy plane with its nose toward +x: a
 * domed shell drawn as an oval with a dark rim and a pattern of pale
 * plates, a round head with two eyes, two small back flippers and a
 * stub of tail. A few millimetres thick in all, because it lies on the
 * glass.
 */
export function turtleBodyParts(): Part[] {
  const parts: Part[] = [];
  // The back flippers and the tail, under the shell.
  for (const s of [-1, 1]) parts.push({ g: oval(0.07, 0.035, 12), p: [-0.15, s * 0.1, 0], r: [0, 0, s * -0.7], c: SKIN });
  const tail = new THREE.Shape();
  tail.moveTo(-0.15, 0.03);
  tail.lineTo(-0.235, 0);
  tail.lineTo(-0.15, -0.03);
  parts.push({ g: new THREE.ShapeGeometry(tail), c: SKIN });
  // The head, on a short neck.
  parts.push({ g: oval(0.05, 0.04, 10), p: [0.16, 0, 0.001], c: SKIN });
  parts.push({ g: oval(0.062, 0.052, 16), p: [0.2, 0, 0.002], c: SKIN });
  for (const s of [-1, 1]) {
    parts.push({ g: oval(0.012, 0.012, 8), p: [0.225, s * 0.03, 0.004], c: '#27323c' });
    parts.push({ g: oval(0.02, 0.014, 8), p: [0.19, s * 0.02, 0.004], r: [0, 0, s * 0.5], c: '#8fb266' });
  }
  // The shell: its rim, the shell itself, and the plates on it.
  parts.push({ g: oval(0.172, 0.14, 24), p: [0, 0, 0.003], c: SHELL_DARK });
  parts.push({ g: oval(0.152, 0.12, 24), p: [0, 0, 0.005], c: SHELL });
  for (const x of [-0.085, 0, 0.085]) parts.push({ g: new THREE.CircleGeometry(0.038, 6), p: [x, 0, 0.007], c: SCUTE });
  for (const s of [-1, 1]) {
    for (const x of [-0.045, 0.045]) parts.push({ g: new THREE.CircleGeometry(0.028, 6), p: [x, s * 0.07, 0.007], r: [0, 0, 0.5], c: '#8fae62' });
  }
  return parts;
}

/** One front flipper, hinged on the origin and reaching along +y: long, curved back, darker along its leading edge. */
export function flipperParts(): Part[] {
  const f = new THREE.Shape();
  f.moveTo(-0.03, 0);
  f.quadraticCurveTo(-0.035, 0.11, -0.085, 0.19);
  f.quadraticCurveTo(0.0, 0.16, 0.05, 0.02);
  f.lineTo(-0.03, 0);
  const edge = new THREE.Shape();
  edge.moveTo(0.05, 0.02);
  edge.quadraticCurveTo(0.0, 0.16, -0.085, 0.19);
  edge.quadraticCurveTo(-0.01, 0.13, 0.028, 0.02);
  edge.lineTo(0.05, 0.02);
  return [
    { g: new THREE.ShapeGeometry(f, 8), c: SKIN },
    { g: new THREE.ShapeGeometry(edge, 8), p: [0, 0, 0.001], c: '#8fb266' },
  ];
}

const TURTLE_AT = { u: 0, v: 0, facing: 0 };

function Turtle() {
  const body = useRef<THREE.Group | null>(null);
  const left = useRef<THREE.Group | null>(null);
  const right = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(turtleBodyParts()));
  const flipGeo = useBuilt(() => fuse(flipperParts()));
  const tick = useMemo(
    () => (t: number) => {
      const g = body.current;
      if (!g) return;
      turtleAt(t, TURTLE_AT);
      g.position.set(TURTLE_AT.u, TURTLE_AT.v, -halfD + TURTLE.proud);
      g.rotation.z = TURTLE_AT.facing;
      const sweep = strokeAt(t) * STROKE;
      if (left.current) left.current.rotation.z = 0.15 + sweep;
      if (right.current) right.current.rotation.z = -0.15 - sweep;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={body} scale={TURTLE.scale}>
      <group ref={left} position={[SHOULDER.x, SHOULDER.y, 0.0015]}>
        <mesh geometry={flipGeo}>
          <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* The right-hand flipper is the left-hand one seen in a mirror. */}
      <group ref={right} position={[SHOULDER.x, -SHOULDER.y, 0.0015]} scale={[1, -1, 1]}>
        <mesh geometry={flipGeo}>
          <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <mesh geometry={bodyGeo}>
        <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ── bubbles behind the far wall's glass ──────────────────────────── */

const BUBBLE = { rise: 0, sway: 0, size: 0 };
const BUBBLE_COUNT = BUBBLE_STREAMS.length * BUBBLES_EACH;

function GlassBubbles() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      Q.identity();
      for (let s = 0; s < BUBBLE_STREAMS.length; s++) {
        for (let k = 0; k < BUBBLES_EACH; k++) {
          bubbleAt(t, s, k, BUBBLE);
          V.set(BUBBLE_STREAMS[s] + BUBBLE.sway, GLASS.from + 0.14 + BUBBLE.rise * (GLASS.to - GLASS.from - 0.2), -halfD + 0.007);
          S.setScalar(Math.max(BUBBLE.size, 0.001) * (0.024 + 0.008 * ((s + k) % 3)));
          mesh.setMatrixAt(s * BUBBLES_EACH + k, M.compose(V, Q, S));
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, BUBBLE_COUNT]} frustumCulled={false}>
      <ringGeometry args={[0.55, 1, 12]} />
      <meshBasicMaterial color="#e9fcff" toneMapped={false} />
    </instancedMesh>
  );
}

/* ── the visitor ──────────────────────────────────────────────────── */

/** Where the child's arms hang from, from the feet, before scaling. */
export const ARM = { y: 0.36, x: 0.13 } as const;

/**
 * The child, standing on the origin and facing +z: shoes, two legs
 * (separate, they walk), a butter-yellow raincoat with its hood down,
 * a teal backpack shaped like a fish's tail, a round head of dark
 * hair with a bobble hat on it. Built to be read from above: the hat,
 * the shoulders and the backpack are most of what the camera sees.
 */
export function visitorBodyParts(): Part[] {
  const coat = '#f2c95e';
  return [
    { g: cyl(0.105, 0.12, 0.2, 12), p: [0, 0.27, 0], c: coat },
    { g: ball(0.5, 12, 8), p: [0, ARM.y, 0], s: [VISITOR.width, 0.11, 0.16], c: coat },
    // The backpack, and the fish's tail sewn on it.
    { g: box(0.16, 0.15, 0.07), p: [0, 0.31, -0.1], c: '#2f8f9c' },
    { g: box(0.14, 0.02, 0.06), p: [0, 0.39, -0.1], c: '#5fc0c8' },
    // The head: skin, hair, and the hat with its bobble.
    { g: ball(0.075, 12, 9), p: [0, 0.46, 0.02], c: '#e2b48e' },
    { g: ball(0.5, 12, 8), p: [0, 0.5, 0.015], s: [0.165, 0.08, 0.165], c: '#5fc0c8' },
    { g: cyl(0.082, 0.084, 0.022, 14), p: [0, 0.482, 0.015], c: CREAM },
    { g: ball(0.03, 8, 6), p: [0, 0.545, 0.015], c: CREAM },
  ];
}

/** One leg, hung from the hip on the origin: a trouser leg and a shoe. */
export function legParts(): Part[] {
  return [rod([0, 0, 0], [0, -0.16, 0], 0.04, '#3d5a80', 0.036, 7), { g: box(0.065, 0.03, 0.12), p: [0, -0.165, 0.02], c: KELP }];
}

/** One arm, hung from the shoulder on the origin: a sleeve and a hand. */
export function armParts(): Part[] {
  return [rod([0, 0, 0], [0, -0.17, 0.02], 0.034, '#f2c95e', 0.028, 7), { g: ball(0.032, 8, 6), p: [0, -0.19, 0.025], c: '#e2b48e' }];
}

const WALK = { along: 0, turn: 0, point: 0, step: 0 };

function Visitor() {
  const root = useRef<THREE.Group | null>(null);
  const legL = useRef<THREE.Group | null>(null);
  const legR = useRef<THREE.Group | null>(null);
  const armL = useRef<THREE.Group | null>(null);
  const armR = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(visitorBodyParts()));
  const legGeo = useBuilt(() => fuse(legParts()));
  const armGeo = useBuilt(() => fuse(armParts()));
  const tick = useMemo(
    () => (t: number) => {
      const g = root.current;
      if (!g) return;
      visitorAt(t, WALK);
      const swing = Math.sin(t * 5.2) * 0.55 * WALK.step;
      g.position.set(VISITOR.x, GROUND + 0.01 + Math.abs(Math.sin(t * 5.2)) * 0.012 * WALK.step, VISITOR.zFar + (VISITOR.zNear - VISITOR.zFar) * WALK.along);
      g.rotation.y = WALK.turn;
      if (legL.current) legL.current.rotation.x = swing;
      if (legR.current) legR.current.rotation.x = -swing;
      if (armL.current) armL.current.rotation.x = -swing * 0.7;
      // The right arm swings as the child walks, and is lifted straight out in front to point.
      if (armR.current) armR.current.rotation.x = swing * 0.7 * (1 - WALK.point) - WALK.point * 1.45;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const cloth = <meshStandardMaterial vertexColors roughness={0.75} side={THREE.DoubleSide} />;
  return (
    <group ref={root} scale={VISITOR.scale}>
      <mesh geometry={bodyGeo}>{cloth}</mesh>
      <group ref={legL} position={[-0.055, 0.18, 0]}>
        <mesh geometry={legGeo}>{cloth}</mesh>
      </group>
      <group ref={legR} position={[0.055, 0.18, 0]}>
        <mesh geometry={legGeo}>{cloth}</mesh>
      </group>
      <group ref={armL} position={[-ARM.x, ARM.y, 0]}>
        <mesh geometry={armGeo}>{cloth}</mesh>
      </group>
      <group ref={armR} position={[ARM.x, ARM.y, 0]}>
        <mesh geometry={armGeo}>{cloth}</mesh>
      </group>
    </group>
  );
}

export function AquariumLife() {
  return (
    <group>
      <WallFish />
      <Ray />
      <Turtle />
      <GlassBubbles />
      <Visitor />
    </group>
  );
}
