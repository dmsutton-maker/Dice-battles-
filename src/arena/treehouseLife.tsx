import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { birdParts, bucketParts, HEMP, leafGeometry, WOODS } from './treehouseBoard';
import {
  BIRD, birdAt, birdFlies, BUCKET, bucketY, bucketZ, GROUND, jit, lineY, SMALL_BIRDS, smallBirdAt, smallBirdWings, SQUIRREL, squirrelHeading,
  squirrelLift, squirrelPitch, squirrelReach, squirrelTailAngle, squirrelZ,
} from './treehousePlace';

/**
 * The Treehouse's life (coin shop, built 14 Dec 2026): what moves in
 * the oak round the clubhouse.
 *
 * A red squirrel sits at the near end of its bough along the right of
 * the deck, turns round, runs to the far end where the basket of acorns
 * is, sits there, and runs back, nose first each way: in bounds that
 * keep pace with the bough, gathering as it sets off and settling as it
 * pulls up, its tail streaming after it and standing up over its back
 * again once it has stopped. A tin bucket with the picnic in it rides a haul line that
 * slopes along the left of the deck, up to a pulley on a beam over the
 * railing and down again to a stake on a bough.
 * A bluebird sits on the roof of one bird house beyond the cubby, flies
 * across over the cubby's roof to the other, and comes back. Four
 * little brown birds (the robin at the bird table, and the mother on
 * each of the three nests) sit, look about and hop, and each in its own
 * turn flies off to another perch and later home. Now and then a leaf
 * lets go and drifts down past the railing.
 *
 * All of it is on a timer (treehousePlace.ts is the one sum the pieces,
 * the life and the tests share): scenery is told nothing about the
 * game. Nothing here is ever over the tray, and everything is slow
 * enough to be drawn twenty times a second.
 *
 * Built to be read from above: the squirrel is a russet back, two ears
 * and a great pale-tipped tail; the bird is a blue back between two
 * spread wings; the bucket is a ring with the picnic in it. Moved on a
 * scenery tick that allocates nothing (sceneryClock.ts).
 */

const { wallHeight: WH, innerWidth, wallThickness } = TUNING.tray;
const OUT_X = innerWidth / 2 + wallThickness;

const P = new THREE.Vector3();

function Fused({ geo, rough = 0.8 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the squirrel ─────────────────────────────────────────────────── */

const RUSSET = '#b0633a';
const RUSSET_DARK = '#8f4c2c';
const FUR_PALE = '#f0dcc0';

/** The squirrel without its tail, standing on the origin, its nose toward +z. */
export function squirrelBody(): Part[] {
  const parts: Part[] = [
    // Haunches, back and chest.
    { g: ball(0.5, 14, 10), p: [0, 0.125, -0.07], s: [0.27, 0.24, 0.26], c: RUSSET },
    { g: ball(0.5, 14, 10), p: [0, 0.14, 0.06], s: [0.21, 0.21, 0.32], c: RUSSET },
    { g: ball(0.5, 10, 8), p: [0, 0.075, 0.1], s: [0.15, 0.1, 0.26], c: FUR_PALE },
    // A darker stripe down the back, which is what the camera sees most of.
    { g: ball(0.5, 10, 8), p: [0, 0.19, 0.0], s: [0.09, 0.14, 0.36], c: RUSSET_DARK },
    // The head, the cheeks and the nose.
    { g: ball(0.1, 12, 9), p: [0, 0.2, 0.23], s: [1, 0.92, 1.05], c: RUSSET },
    { g: ball(0.5, 10, 8), p: [0, 0.17, 0.29], s: [0.13, 0.1, 0.13], c: FUR_PALE },
    { g: ball(0.02, 6, 5), p: [0, 0.185, 0.355], c: '#2a1c16' },
  ];
  for (const s of [-1, 1]) {
    // Ears with a tuft, eyes, and the four paws.
    parts.push({ g: cone(0.034, 0.085, 6), p: [s * 0.062, 0.295, 0.2], r: [-0.2, 0, s * -0.25], c: RUSSET_DARK });
    parts.push({ g: cone(0.018, 0.05, 5), p: [s * 0.06, 0.285, 0.212], r: [-0.2, 0, s * -0.25], c: '#f0c8a8' });
    parts.push({ g: ball(0.021, 7, 6), p: [s * 0.072, 0.225, 0.285], c: '#1c1412' });
    parts.push({ g: ball(0.007, 5, 4), p: [s * 0.078, 0.235, 0.296], c: '#ffffff' });
    parts.push({ g: ball(0.5, 7, 5), p: [s * 0.085, 0.03, 0.2], s: [0.06, 0.05, 0.1], c: RUSSET_DARK });
    parts.push({ g: ball(0.5, 7, 5), p: [s * 0.12, 0.03, -0.06], s: [0.07, 0.05, 0.15], c: RUSSET_DARK });
  }
  return parts;
}

/**
 * Its tail, hinged where it leaves the body (the origin here): out
 * behind, up, and curled forward over the back, fat all the way and
 * pale at the tip.
 */
export function squirrelTail(): Part[] {
  const along: [number, number, number, string][] = [
    [0.02, -0.05, 0.085, RUSSET_DARK],
    [0.09, -0.13, 0.105, RUSSET],
    [0.19, -0.18, 0.12, RUSSET],
    [0.3, -0.17, 0.125, '#c47a48'],
    [0.39, -0.1, 0.115, '#d99a66'],
    [0.43, -0.01, 0.09, FUR_PALE],
  ];
  return along.map(([y, z, r, c]) => ({ g: ball(r, 10, 8), p: [0, y, z] as [number, number, number], s: [1.05, 1, 1] as [number, number, number], c }));
}

/** Where the tail is hinged on the body. */
const TAIL_AT: [number, number, number] = [0, 0.1, -0.18];

function Squirrel() {
  const body = useBuilt(() => fuse(squirrelBody()));
  const tail = useBuilt(() => fuse(squirrelTail()));
  const whole = useRef<THREE.Group | null>(null);
  const brush = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = whole.current;
      if (!g) return;
      // Every part of how it moves is a smooth sum of the clock (treehousePlace.ts): the arc of each bound, the
      // rock of its back, the stretch and the gather, all swelling with its speed and dying away with it.
      const reach = squirrelReach(t);
      g.position.set(SQUIRREL.x, SQUIRREL.y + squirrelLift(t), squirrelZ(t));
      g.scale.set(SQUIRREL.scale, SQUIRREL.scale / reach, SQUIRREL.scale * reach);
      g.rotation.set(squirrelPitch(t), squirrelHeading(t), 0);
      const b = brush.current;
      // The tail follows a moment after: streaming out behind at a run, up over its back and flicking at rest.
      if (b) b.rotation.x = squirrelTailAngle(t);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={whole}>
      <Fused geo={body} rough={0.9} />
      <group ref={brush} position={TAIL_AT}>
        <Fused geo={tail} rough={1} />
      </group>
    </group>
  );
}

/* ── the bucket ───────────────────────────────────────────────────── */

/** How far up the wall's outer edge the hoist's post stands, and where along the wall. */
const HOIST_X = -(OUT_X - 0.1);
/** How far above the line's top end the beam is: the pulley hangs between. */
const BEAM_UP = 0.2;

function Bucket() {
  // What stands still: a post on the railing, an arm out over the leaves with a brace under it, the pulley at
  // its end, the haul line sloping down from the pulley along the side of the deck to a stake lashed to a
  // bough, and the fall of the rope coming back from the pulley to a cleat on the post.
  const hoist = useBuilt(() => {
    const z = BUCKET.zPulley;
    const top = lineY(z);
    const y = top + BEAM_UP;
    const foot = lineY(BUCKET.zStake);
    const parts: Part[] = [
      { g: box(0.11, y - WH + 0.1, 0.11), p: [HOIST_X, (y + WH + 0.1) / 2, z], c: WOODS[3] },
      { g: box(0.13, 0.03, 0.13), p: [HOIST_X, WH + 0.065, z], c: WOODS[1] },
      rod([HOIST_X + 0.12, y, z], [BUCKET.x - 0.16, y, z], 0.05, WOODS[1], 0.045, 6),
      rod([HOIST_X, y - 0.3, z], [BUCKET.x + 0.24, y - 0.03, z], 0.03, WOODS[3], 0.03, 5),
      // The pulley: a wooden wheel in a strap, turned to face along the wall.
      { g: cyl(0.085, 0.085, 0.05, 14), p: [BUCKET.x, top + 0.07, z], r: [0, 0, Math.PI / 2], c: WOODS[2] },
      { g: cyl(0.03, 0.03, 0.07, 8), p: [BUCKET.x, top + 0.07, z], r: [0, 0, Math.PI / 2], c: '#6b6f78' },
      { g: box(0.09, 0.16, 0.03), p: [BUCKET.x, top + 0.12, z], c: '#6b6f78' },
      // The haul line itself, and the stake it comes down to: a stout stick stood on the bough, a turn of rope
      // round its top and a painted ball on it like the railing's posts.
      rod([BUCKET.x, top, z], [BUCKET.x, foot, BUCKET.zStake], 0.02, HEMP, 0.02, 5),
      rod([BUCKET.x, GROUND + 0.1, BUCKET.zStake + 0.02], [BUCKET.x, foot + 0.1, BUCKET.zStake + 0.02], 0.06, WOODS[3], 0.045, 7),
      { g: cyl(0.062, 0.062, 0.09, 8), p: [BUCKET.x, foot, BUCKET.zStake + 0.02], c: HEMP },
      { g: ball(0.06, 8, 6), p: [BUCKET.x, foot + 0.14, BUCKET.zStake + 0.02], c: '#b5564a' },
      // The fall of the rope, back to a cleat on the post.
      rod([BUCKET.x + 0.06, top + 0.1, z], [HOIST_X - 0.08, WH + 0.3, z + 0.02], 0.014, HEMP, 0.014, 5),
      { g: box(0.05, 0.04, 0.16), p: [HOIST_X - 0.07, WH + 0.3, z], c: '#6b6f78' },
    ];
    return fuse(parts);
  });
  const pail = useBuilt(() => fuse(bucketParts()));
  // What the bucket hangs by: a little wheel riding the line, and a hook down to the handle's grip.
  const hanger = useBuilt(() => {
    const grip = BUCKET.height + BUCKET.radius;
    return fuse([
      rod([0, grip, 0], [0, BUCKET.hang - 0.05, 0], 0.016, '#6b6f78', 0.016, 5),
      { g: cyl(0.07, 0.07, 0.045, 12), p: [0, BUCKET.hang + 0.05, 0], r: [0, 0, Math.PI / 2], c: WOODS[2] },
      { g: box(0.075, 0.14, 0.03), p: [0, BUCKET.hang, 0], c: '#6b6f78' },
    ]);
  });
  const body = useRef<THREE.Group | null>(null);
  const spin = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = body.current;
      if (!g) return;
      // Along the line and up it at once; it sways a hair across the line as it goes.
      g.position.set(BUCKET.x, bucketY(t), bucketZ(t));
      g.rotation.set(0, 0, 0.035 * Math.sin(t * 1.3));
      // And turns a little on its hook.
      const s = spin.current;
      if (s) s.rotation.set(0, 0.6 * Math.sin(t * 0.45), 0);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={hoist} rough={0.85} />
      <group ref={body}>
        <Fused geo={hanger} rough={0.7} />
        <group ref={spin}>
          <Fused geo={pail} rough={0.45} />
        </group>
      </group>
    </group>
  );
}

/* ── the bluebird ─────────────────────────────────────────────────── */

const BLUE = '#5f93cf';
const BLUE_DARK = '#3f6ea8';
const BREAST = '#e09a62';

/** The bluebird without its wings, its feet on the origin and its beak toward +z. */
export function bluebirdBody(): Part[] {
  return [
    { g: ball(0.5, 14, 10), p: [0, 0.1, -0.01], s: [0.19, 0.17, 0.3], c: BLUE },
    { g: ball(0.5, 10, 8), p: [0, 0.075, 0.04], s: [0.15, 0.12, 0.22], c: BREAST },
    { g: ball(0.08, 12, 9), p: [0, 0.18, 0.13], c: BLUE },
    { g: ball(0.5, 8, 6), p: [0, 0.155, 0.17], s: [0.09, 0.07, 0.08], c: '#f3e4cc' },
    { g: cone(0.026, 0.07, 6), p: [0, 0.17, 0.225], r: [Math.PI / 2, 0, 0], c: '#e0a03c' },
    { g: ball(0.014, 6, 5), p: [-0.05, 0.2, 0.17], c: '#1a1a1c' },
    { g: ball(0.014, 6, 5), p: [0.05, 0.2, 0.17], c: '#1a1a1c' },
    // The tail: three feathers, fanned.
    { g: box(0.05, 0.012, 0.17), p: [0, 0.1, -0.21], c: BLUE_DARK },
    { g: box(0.045, 0.012, 0.15), p: [-0.045, 0.098, -0.195], r: [0, -0.35, 0], c: BLUE },
    { g: box(0.045, 0.012, 0.15), p: [0.045, 0.098, -0.195], r: [0, 0.35, 0], c: BLUE },
  ];
}

/** One wing, hinged at the shoulder (the origin) and reaching toward +x: a long pointed blade, darker toward its tip. */
export function bluebirdWing(): Part[] {
  const reach = (BIRD.wingspan / BIRD.scale - 0.14) / 2;
  const blade = (r0: number, r1: number, chord0: number, chord1: number, hue: string): Part => {
    const s = new THREE.Shape();
    s.moveTo(r0, chord0 * 0.45);
    s.lineTo(r1, chord1 * 0.3);
    s.lineTo(r1, -chord1 * 0.7);
    s.lineTo(r0, -chord0 * 0.55);
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    return { g, c: hue };
  };
  return [
    blade(0, reach * 0.5, 0.2, 0.17, BLUE),
    blade(reach * 0.5, reach * 0.82, 0.17, 0.11, BLUE_DARK),
    blade(reach * 0.82, reach, 0.11, 0.02, '#2f5688'),
  ];
}

function Bluebird() {
  const body = useBuilt(() => fuse(bluebirdBody()));
  const wing = useBuilt(() => fuse(bluebirdWing()));
  const whole = useRef<THREE.Group | null>(null);
  const left = useRef<THREE.Group | null>(null);
  const right = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = whole.current;
      if (!g) return;
      const heading = birdAt(t, P);
      const flies = birdFlies(t);
      // Sitting, it looks about and bobs; flying, it banks a little into its turn.
      g.position.set(P.x, P.y + (flies ? 0 : 0.012 * Math.max(0, Math.sin(t * 5.1)) * Math.max(0, Math.sin(t * 0.8))), P.z);
      g.rotation.set(0, flies ? heading : 0.6 * Math.sin(t * 0.9), 0);
      g.scale.setScalar(BIRD.scale);
      // Wings: beating when it flies, folded back along its sides when it sits.
      const beat = flies ? 0.1 + 0.55 * Math.sin(t * 12) : -0.1;
      const fold = flies ? 0 : 1.25;
      const l = left.current;
      const r = right.current;
      if (l) l.rotation.set(0, Math.PI - fold, beat);
      if (r) r.rotation.set(0, fold, beat);
      const size = flies ? 1 : 0.55;
      if (l) l.scale.set(size, 1, 1);
      if (r) r.scale.set(size, 1, 1);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={whole}>
      <Fused geo={body} rough={0.8} />
      <group ref={left} position={[-0.07, 0.14, 0.0]}>
        <Fused geo={wing} rough={0.8} />
      </group>
      <group ref={right} position={[0.07, 0.14, 0.0]}>
        <Fused geo={wing} rough={0.8} />
      </group>
    </group>
  );
}

/* ── the little birds ─────────────────────────────────────────────── */

const ROBIN = '#8a6a4a';
const ROBIN_BREAST = '#d9764e';
const WING_AT = new THREE.Vector3();
const WING_Q = new THREE.Quaternion();
const WING_S = new THREE.Vector3();
const BIRD_M = new THREE.Matrix4();
const WING_M = new THREE.Matrix4();
const BIRD_Q = new THREE.Quaternion();
const BIRD_E = new THREE.Euler();
const BIRD_S = new THREE.Vector3();

/** One wing of a little bird, hinged at the shoulder (the origin) and reaching toward +x: a short rounded blade, darker toward the tip, pale along its hind edge. */
export function smallWing(): Part[] {
  const reach = (SMALL_BIRDS.wingspan / SMALL_BIRDS.scale - 0.1) / 2;
  const blade = (r0: number, r1: number, chord0: number, chord1: number, hue: string): Part => {
    const s = new THREE.Shape();
    s.moveTo(r0, chord0 * 0.4);
    s.lineTo(r1, chord1 * 0.3);
    s.lineTo(r1, -chord1 * 0.7);
    s.lineTo(r0, -chord0 * 0.6);
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    return { g, c: hue };
  };
  return [blade(0, reach * 0.55, 0.15, 0.13, ROBIN), blade(reach * 0.55, reach * 0.85, 0.13, 0.09, '#6f5238'), blade(reach * 0.85, reach, 0.09, 0.025, '#5a4230')];
}

/**
 * The four little brown birds, in two draw calls: the four bodies, and
 * their eight wings. The board used to build each bird into whatever it
 * sat on. Sitting, a bird's wings are the two folded along its sides
 * that its body is built with, and the flying pair is drawn down to
 * nothing; as it springs off they open, beat, and fold again as it
 * lands (treehousePlace.ts has where each goes, and when).
 */
function SmallBirds() {
  const body = useBuilt(() => fuse(birdParts(ROBIN, ROBIN_BREAST)));
  const wing = useBuilt(() => fuse(smallWing()));
  const bodies = useRef<THREE.InstancedMesh>(null);
  const wings = useRef<THREE.InstancedMesh>(null);
  const tick = useMemo(
    () => (t: number) => {
      const bm = bodies.current;
      const wm = wings.current;
      if (!bm || !wm) return;
      for (let k = 0; k < SMALL_BIRDS.count; k++) {
        const heading = smallBirdAt(k, t, P);
        const open = smallBirdWings(k, t);
        // In the air it tips its beak up a little, most as it climbs away and as it flares to land.
        BIRD_E.set(-0.28 * open, heading, 0, 'YXZ');
        BIRD_M.compose(P, BIRD_Q.setFromEuler(BIRD_E), BIRD_S.setScalar(SMALL_BIRDS.scale));
        bm.setMatrixAt(k, BIRD_M);
        const beat = 0.12 + SMALL_BIRDS.flap * Math.sin(t * SMALL_BIRDS.beat + k * 1.9);
        for (let w = 0; w < 2; w++) {
          const side = w === 0 ? -1 : 1;
          // Opening: out from along the body to straight across it, and from nothing to its full reach.
          BIRD_E.set(0, (side < 0 ? Math.PI : 0) + side * 1.2 * (1 - open), beat * open, 'YXZ');
          WING_M.compose(WING_AT.set(side * 0.05, 0.11, 0), WING_Q.setFromEuler(BIRD_E), WING_S.set(Math.max(0.001, open), 1, Math.max(0.001, open)));
          wm.setMatrixAt(k * 2 + w, WING_M.premultiply(BIRD_M));
        }
      }
      bm.instanceMatrix.needsUpdate = true;
      wm.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <instancedMesh ref={bodies} args={[body, undefined, SMALL_BIRDS.count]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={wings} args={[wing, undefined, SMALL_BIRDS.count * 2]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}

/* ── leaves letting go ────────────────────────────────────────────── */

/** How many leaves are in the air at once, and where they fall from. */
export const FALLING = { count: 16, from: 2.3, size: 0.34 } as const;

/** Where the i-th leaf's column is: in a strip beside a long wall, or beyond the cubby. Never over the tray. */
export function fallColumn(i: number, out: THREE.Vector3): THREE.Vector3 {
  const far = i % 4 === 3;
  if (far) return out.set((jit(i, 71) - 0.5) * 6.4, 0, -7.3 - jit(i, 72) * 1.2);
  const side = i % 2 === 0 ? -1 : 1;
  return out.set(side * (3.15 + jit(i, 73) * 0.3), 0, -5.6 + jit(i, 74) * 7.4);
}

const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
const M = new THREE.Matrix4();
const TINT = new THREE.Color();
const FALL_HUES = ['#c9c25c', '#d9b85a', '#9fbd58', '#e0c878'];

function FallingLeaves() {
  const geo = useBuilt(() => leafGeometry());
  const ref = useRef<THREE.InstancedMesh>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < FALLING.count; i++) {
        const period = 10 + jit(i, 75) * 7;
        const u = (((t + jit(i, 76) * period) / period) % 1 + 1) % 1;
        fallColumn(i, P);
        const sway = Math.sin(u * 9 + i);
        // It grows out of nothing as it lets go and is gone as it reaches the leaves below.
        const size = FALLING.size * Math.min(1, u * 8) * Math.min(1, (1 - u) * 6);
        E.set(0.5 * Math.cos(u * 9 + i), u * 5 + i, 0.6 * sway, 'YXZ');
        mesh.setMatrixAt(i, M.compose(P.set(P.x + 0.14 * sway, FALLING.from + (GROUND + 0.1 - FALLING.from) * u, P.z + 0.1 * Math.cos(u * 7 + i)), Q.setFromEuler(E), S.setScalar(Math.max(0.001, size))));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      for (let i = 0; i < FALLING.count; i++) mesh.setColorAt(i, TINT.set(FALL_HUES[i % FALL_HUES.length]));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, FALLING.count]} frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.8} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/** Everything that moves in the oak. The tire swing swings by itself (treehouseBoard.tsx). */
export function TreehouseLife() {
  return (
    <group>
      <Squirrel />
      <Bucket />
      <Bluebird />
      <SmallBirds />
      <FallingLeaves />
    </group>
  );
}
