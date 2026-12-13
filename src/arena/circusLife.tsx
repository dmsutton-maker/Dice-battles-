import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CREAM, DARK_WOOD, GOLD, INK, NAVY, RASP, star, STEEL, TEAL, WOOD } from './bigtopBoard';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt, type Part, type V3 } from './fairKit';
import {
  ACROBAT_SCALE, BOW_SECONDS, JUGGLER, JUGGLER_SCALE, RIDE, RIDE_SECONDS, RIDER_SCALE, RINGMASTER, RINGMASTER_SCALE, SPOTS, TRAPEZE,
} from './bigtopPlace';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';

/**
 * The Big Top's life, Big Top & Boardwalk (built 13 Dec 2026): four
 * performers and the spotlights.
 *
 * An acrobat swings on a trapeze over the left strip, hung from a boom
 * on a mast that stands against the kerb: she lies balanced on the bar
 * with her arms swept back, flat out, so the camera overhead sees all
 * of her the whole way through the swing. A juggler in a ruff and a pointed hat stands on the right strip
 * facing the ring and keeps five balls going in an arch over his head.
 * A performer walks a big painted ball across the front, between the
 * near kerb and the pads, a fan in each hand, and turns at each end. The ringmaster
 * stands beside the jail in a raspberry tailcoat; every so often he
 * sweeps off his top hat and bows to the ring. And each of the four has
 * a follow-spot: a pool of warm light on the carpet that goes where
 * the act goes.
 *
 * The plan has the ringmaster bow "when a round is won" and the
 * spotlights "sweep the ring". Scenery is given no game state, so the
 * bow is on a timer; and nothing may lie over the tray where the dice
 * are read, so the spotlights follow the acts round the ring and never
 * fall on the ring itself. The trapeze swings along the strip, never over the
 * tray.
 *
 * Built to be read from above: the hat, the ruff, the spread arms, the
 * arch of balls. Each figure is one to three draw calls. Moved on a
 * scenery tick that allocates nothing (sceneryClock.ts).
 */

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
const GROUND = -0.12;

const SKIN = '#e9bf9a';
const SKIN_DARK = '#b98560';
const HAIR = '#4a3226';

const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

function Fused({ geo, rough = 0.7 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the trapeze ──────────────────────────────────────────────────── */

/** How far the trapeze is swung at `t` seconds, in radians: positive is toward the player. */
export function swingAngle(t: number): number {
  return TRAPEZE.reach * Math.sin(t * TRAPEZE.rate);
}

/** How far the acrobat reaches either way along the swing from the bar, before she is scaled: her head one way, her toes the other. */
export const ACROBAT_FORE = 0.42;
export const ACROBAT_AFT = 0.42;
/** Half her width, hand to hand, before she is scaled. */
export const ACROBAT_HALF = 0.2;

/**
 * The acrobat, balanced on the bar at her hips with the bar at the
 * origin: flat out along the swing, head toward the far end, arms
 * swept back like a swallow's wings and legs together behind her. That
 * is the one trick on a trapeze that is a whole person from straight
 * overhead; hanging by her hands she was a dot.
 */
function acrobatParts(): Part[] {
  const y = 0.06;
  const parts: Part[] = [];
  // The leotard: teal, lying along the swing, a gold star on her back and a gold skirt at the hips.
  parts.push({ g: cyl(0.075, 0.06, 0.26, 12), p: [0, y, -0.12], r: [-Math.PI / 2, 0, 0], s: [1, 1, 0.72], c: TEAL });
  parts.push({ g: star(0.055), p: [0, y + 0.058, -0.13], c: GOLD });
  parts.push({ g: cyl(0.062, 0.115, 0.07, 14), p: [0, y, 0.035], r: [-Math.PI / 2, 0, 0], s: [1, 1, 0.75], c: GOLD });
  for (const s of [-1, 1]) {
    // Arms swept back and out, hands open.
    parts.push({ g: ball(0.032, 8, 6), p: [s * 0.075, y + 0.01, -0.23], c: TEAL });
    parts.push(rod([s * 0.075, y + 0.01, -0.23], [s * ACROBAT_HALF, y + 0.05, -0.06], 0.024, SKIN, 0.02, 6));
    parts.push({ g: ball(0.03, 8, 6), p: [s * ACROBAT_HALF, y + 0.055, -0.05], c: SKIN });
    // Legs together, toes pointed, in cream tights; raspberry slippers.
    parts.push(rod([s * 0.032, y, 0.06], [s * 0.03, y + 0.05, 0.37], 0.032, '#f4ecd8', 0.022, 7));
    parts.push({ g: ball(0.03, 8, 6), p: [s * 0.03, y + 0.056, 0.39], s: [0.9, 0.9, 1.4], c: RASP });
  }
  // The head, lifted, hair gathered into a bun with a raspberry bow.
  parts.push({ g: ball(0.066, 12, 9), p: [0, y + 0.05, -0.33], c: SKIN });
  parts.push({ g: ball(0.07, 12, 9), p: [0, y + 0.064, -0.318], s: [1, 0.8, 1], c: HAIR });
  parts.push({ g: ball(0.04, 8, 6), p: [0, y + 0.1, -0.27], c: HAIR });
  parts.push({ g: box(0.11, 0.03, 0.035), p: [0, y + 0.108, -0.295], c: RASP });
  return parts;
}

/**
 * The mast and its boom, standing still: a painted pole against the
 * kerb, a boom out over the strip with a brace under it, a guy rope
 * back to the carpet, and a little platform she steps off from.
 */
function rigParts(): Part[] {
  const { mastX, x, z, top } = TRAPEZE;
  const out = x - 0.24;
  const parts: Part[] = [
    { g: cyl(0.19, 0.23, 0.07, 16), p: [mastX, GROUND + 0.035, z], c: NAVY },
    { g: hoop(0.19, 0.016, 20, 5), p: [mastX, GROUND + 0.07, z], c: GOLD },
    { g: cyl(0.045, 0.055, top + 0.25 - GROUND, 10), p: [mastX, (top + 0.25 + GROUND) / 2, z], c: WOOD },
    { g: ball(0.065, 10, 8), p: [mastX, top + 0.28, z], c: GOLD },
    rod([mastX, top, z], [out, top, z], 0.03, DARK_WOOD, 0.026, 8),
    rod([mastX, top - 0.5, z], [x, top - 0.02, z], 0.016, STEEL, 0.016, 6),
    { g: ball(0.04, 8, 6), p: [out, top, z], c: GOLD },
    rod([mastX, top + 0.1, z], [mastX - 0.1, GROUND, z + 1.75], 0.008, '#d8cba6', 0.008, 4),
    rod([mastX, top + 0.1, z], [mastX - 0.1, GROUND, z - 1.75], 0.008, '#d8cba6', 0.008, 4),
  ];
  for (let i = 0; i < 5; i++) parts.push({ g: cyl(0.058, 0.06, 0.11, 10), p: [mastX, GROUND + 0.13 + i * 0.11, z], c: i % 2 ? CREAM : RASP });
  return parts;
}

function Trapeze() {
  const swing = useRef<THREE.Group | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const rig = useBuilt(() => fuse(rigParts()));
  const bar = useBuilt(() =>
    fuse([
      rod([-0.2, 0, 0], [-0.2, -TRAPEZE.rope, 0], 0.009, '#e6dcc0', 0.009, 5),
      rod([0.2, 0, 0], [0.2, -TRAPEZE.rope, 0], 0.009, '#e6dcc0', 0.009, 5),
      rod([-0.24, -TRAPEZE.rope, 0], [0.24, -TRAPEZE.rope, 0], 0.018, GOLD, 0.018, 7),
    ]),
  );
  const acrobat = useBuilt(() => fuse(acrobatParts()));
  const tick = useMemo(
    () => (t: number) => {
      const a = swingAngle(t);
      if (swing.current) swing.current.rotation.x = a;
      // She holds herself level while the bar tips under her, and lifts her toes a little at each end of the swing.
      if (body.current) body.current.rotation.x = -a * 0.75 + 0.08 * Math.sin(t * TRAPEZE.rate * 2);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={rig} />
      <group ref={swing} position={[TRAPEZE.x, TRAPEZE.top, TRAPEZE.z]}>
        <Fused geo={bar} rough={0.5} />
        <group ref={body} position={[0, -TRAPEZE.rope, 0]} scale={ACROBAT_SCALE}>
          <Fused geo={acrobat} rough={0.6} />
        </group>
      </group>
    </group>
  );
}

/* ── the juggler ──────────────────────────────────────────────────── */

const BALLS = 5;
// Five colours that are plainly five from above (two of them were near enough the same pale gold).
const BALL_HUES = ['#f3d98a', '#fbf6ea', TEAL, RASP, NAVY];
/** Where his hands are, in his own space: either side, a little in front. */
const HAND: V3 = [0.33, 0.5, 0.1];
/** How high the balls go over his hands, in his own space. */
const THROW = 0.6;

/** Where ball `i` is at `t` seconds, in the juggler's own space (he faces +z): written into `out`. */
export function ballAt(t: number, i: number, out: THREE.Vector3): THREE.Vector3 {
  const phase = t * 1.9 + (i / BALLS) * Math.PI * 2;
  const c = Math.cos(phase);
  return out.set(HAND[0] * Math.sin(phase), HAND[1] + 0.05 + THROW * c * c, HAND[2] + 0.04 * Math.sin(phase * 2));
}

/** The juggler, standing on the origin and facing +z: a clown's suit in two halves, a ruff, a pointed hat. */
function jugglerParts(): Part[] {
  const parts: Part[] = [];
  // Big shoes.
  for (const s of [-1, 1]) parts.push({ g: ball(0.07, 10, 7), p: [s * 0.075, 0.035, 0.06], s: [0.8, 0.5, 1.6], c: RASP });
  // The suit: baggy, teal down one side and cream down the other, three gold pom-poms down the front.
  const suit = paintByFace(new THREE.SphereGeometry(0.15, 16, 12), (x) => (x < 0 ? TEAL : '#f4ecd8'));
  parts.push({ g: suit, p: [0, 0.26, 0], s: [0.95, 1.5, 0.82] });
  for (let i = 0; i < 3; i++) parts.push({ g: ball(0.026, 8, 6), p: [0, 0.2 + i * 0.09, 0.12 - i * 0.012], c: GOLD });
  // The ruff: a wheel of raspberry and cream round his neck, which is most of what the camera sees of him.
  const ruff = paintByFace(new THREE.CylinderGeometry(0.07, 0.17, 0.05, 24), (x, _y, z) =>
    Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 12 + 1e-4) % 2 === 0 ? RASP : '#f6efdc',
  );
  parts.push({ g: ruff, p: [0, 0.475, 0] });
  // Arms out to his hands, cream gloves.
  for (const s of [-1, 1]) {
    parts.push(rod([s * 0.11, 0.43, 0], [s * HAND[0], HAND[1] - 0.03, HAND[2]], 0.035, s < 0 ? TEAL : '#f4ecd8', 0.028, 7));
    parts.push({ g: ball(0.04, 8, 6), p: [s * HAND[0], HAND[1], HAND[2]], c: '#fbf6ea' });
  }
  // The head, a tuft of curly hair either side, a round nose, and the hat: a cream cone with a raspberry pom-pom.
  parts.push({ g: ball(0.078, 12, 9), p: [0, 0.56, 0], c: SKIN });
  for (const s of [-1, 1]) parts.push({ g: ball(0.045, 8, 6), p: [s * 0.075, 0.57, -0.01], c: RASP });
  parts.push({ g: ball(0.022, 8, 6), p: [0, 0.555, 0.078], c: RASP });
  parts.push({ g: cone(0.062, 0.17, 12), p: [0, 0.7, -0.01], r: [-0.12, 0, 0.1], c: '#f6efdc' });
  parts.push({ g: hoop(0.06, 0.012, 14, 5), p: [0, 0.625, -0.005], r: [-0.12, 0, 0.1], c: GOLD });
  parts.push({ g: ball(0.03, 8, 6), p: [-0.012, 0.79, -0.022], c: RASP });
  return parts;
}

function Juggler() {
  const body = useRef<THREE.Group | null>(null);
  const balls = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => fuse(jugglerParts()));
  const tick = useMemo(() => {
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    return (t: number) => {
      if (body.current) {
        // He leans a little from foot to foot, following the balls.
        body.current.rotation.z = 0.05 * Math.sin(t * 1.9);
        body.current.rotation.x = 0.03 * Math.sin(t * 0.9);
      }
      const mesh = balls.current;
      if (!mesh) return;
      for (let i = 0; i < BALLS; i++) {
        ballAt(t, i, p);
        mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
  }, []);
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = balls.current;
    if (mesh) {
      const c = new THREE.Color();
      for (let i = 0; i < BALLS; i++) mesh.setColorAt(i, c.set(BALL_HUES[i]));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    // He faces the ring: his left and right lie along the strip, so the arch of balls never reaches over the kerb.
    <group position={[JUGGLER.x, GROUND, JUGGLER.z]} rotation={[0, -Math.PI / 2, 0]} scale={JUGGLER_SCALE}>
      <group ref={body}>
        <Fused geo={geo} rough={0.75} />
      </group>
      <instancedMesh ref={balls} args={[undefined, undefined, BALLS]} frustumCulled={false}>
        {/* Big enough to be counted on a phone: at 0.052 they were five specks. */}
        <sphereGeometry args={[0.074, 12, 9]} />
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </instancedMesh>
    </group>
  );
}

/* ── the ringmaster ───────────────────────────────────────────────── */

/** How far into his bow the ringmaster is at `t` seconds, 0 standing to 1 right down. */
export function bowAt(t: number): number {
  const u = (((t / BOW_SECONDS) % 1) + 1) % 1;
  if (u < 0.5) return 0;
  if (u < 0.62) return ease((u - 0.5) / 0.12);
  if (u < 0.84) return 1;
  if (u < 0.96) return 1 - ease((u - 0.84) / 0.12);
  return 0;
}

/** The arm his hat is in: where its shoulder is, how long it is, and the two ends of its sweep (radians about z). */
const HAT_ARM = { at: [-0.115, 0.3, 0] as V3, len: 0.2, onHead: -0.62, swept: 1.85 };

function Ringmaster() {
  const upper = useRef<THREE.Group | null>(null);
  const arm = useRef<THREE.Group | null>(null);
  const legs = useBuilt(() => {
    const parts: Part[] = [];
    for (const s of [-1, 1]) {
      parts.push(rod([s * 0.05, 0.28, 0], [s * 0.06, 0.06, 0], 0.04, '#f4ecd8', 0.034, 8));
      parts.push({ g: ball(0.05, 10, 7), p: [s * 0.062, 0.04, 0.03], s: [0.85, 0.75, 1.5], c: INK });
      parts.push({ g: cyl(0.04, 0.036, 0.1, 8), p: [s * 0.06, 0.1, 0], c: INK });
    }
    return fuse(parts);
  });
  // Everything above the hips, measured from the hips.
  const torso = useBuilt(() => {
    const parts: Part[] = [
      // The tailcoat: raspberry, a cream shirt front, two rows of gold buttons, gold epaulettes, and the tails behind.
      { g: cyl(0.115, 0.085, 0.3, 14), p: [0, 0.15, 0], s: [1, 1, 0.78], c: RASP },
      { g: box(0.07, 0.2, 0.02), p: [0, 0.17, 0.068], c: '#f6efdc' },
      { g: box(0.05, 0.045, 0.03), p: [0, 0.275, 0.07], c: NAVY },
      { g: box(0.075, 0.24, 0.03), p: [-0.045, -0.04, -0.06], r: [0.25, 0, 0.1], c: RASP },
      { g: box(0.075, 0.24, 0.03), p: [0.045, -0.04, -0.06], r: [0.25, 0, -0.1], c: RASP },
      { g: cyl(0.092, 0.09, 0.03, 14), p: [0, 0.01, 0], s: [1, 1, 0.8], c: GOLD },
      // The head: a moustache curled at the ends, dark hair.
      { g: ball(0.074, 12, 9), p: [0, 0.385, 0], c: SKIN_DARK },
      { g: ball(0.077, 12, 9), p: [0, 0.4, -0.012], s: [1, 0.72, 1], c: INK },
      { g: box(0.09, 0.016, 0.02), p: [0, 0.365, 0.07], c: INK },
      // The arm with the cane: out to his side, the cane's foot on the carpet when he stands.
      rod([0.115, 0.29, 0], [0.24, 0.16, 0.06], 0.034, RASP, 0.028, 7),
      { g: ball(0.036, 8, 6), p: [0.25, 0.15, 0.065], c: '#fbf6ea' },
      rod([0.25, 0.2, 0.065], [0.3, -0.26, 0.1], 0.012, INK, 0.012, 6),
      { g: ball(0.026, 8, 6), p: [0.25, 0.205, 0.065], c: GOLD },
    ];
    for (const s of [-1, 1]) {
      parts.push({ g: ball(0.045, 10, 7), p: [s * 0.118, 0.3, 0], s: [1.15, 0.5, 1.1], c: GOLD });
      for (let i = 0; i < 3; i++) parts.push({ g: ball(0.014, 6, 5), p: [s * 0.05, 0.1 + i * 0.07, 0.07 + i * 0.004], c: GOLD });
    }
    return fuse(parts);
  });
  // The other arm, from the shoulder along +y, with the top hat in its hand. The hat is set so that it is
  // upright, on his head, when the arm is up; when the arm sweeps out, the hat goes over with it.
  const hatArm = useBuilt(() => {
    const top: Part[] = [
      { g: cyl(0.135, 0.135, 0.016, 18), p: [0, 0.008, 0], c: INK },
      { g: cyl(0.085, 0.078, 0.15, 18), p: [0, 0.09, 0], c: '#2f2a3a' },
      { g: cyl(0.083, 0.081, 0.04, 18), p: [0, 0.04, 0], c: RASP },
      { g: cyl(0.08, 0.08, 0.006, 18), p: [0, 0.167, 0], c: '#3d374a' },
      { g: box(0.03, 0.03, 0.01), p: [0, 0.04, 0.082], c: GOLD },
    ];
    const hat = fuse(top);
    hat.rotateZ(-HAT_ARM.onHead);
    hat.translate(0, HAT_ARM.len, 0);
    return fuse([
      rod([0, 0, 0], [0, HAT_ARM.len - 0.02, 0], 0.034, RASP, 0.028, 7),
      { g: ball(0.036, 8, 6), p: [0, HAT_ARM.len - 0.01, 0], c: '#fbf6ea' },
      { g: hat },
    ]);
  });
  const tick = useMemo(
    () => (t: number) => {
      const b = bowAt(t);
      if (upper.current) {
        upper.current.rotation.x = b * 0.8 + 0.02 * Math.sin(t * 1.1);
        upper.current.rotation.y = 0.06 * Math.sin(t * 0.5) * (1 - b);
      }
      // The hat comes off a moment before he goes down and goes back on a moment after he is up.
      const off = clamp01(b * 1.8);
      if (arm.current) {
        arm.current.rotation.z = HAT_ARM.onHead + (HAT_ARM.swept - HAT_ARM.onHead) * ease(off);
        arm.current.rotation.x = 0.5 * ease(off);
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    // He stands turned a little toward the ring.
    <group position={[RINGMASTER.x, GROUND, RINGMASTER.z]} rotation={[0, -0.45, 0]} scale={RINGMASTER_SCALE}>
      <Fused geo={legs} />
      <group ref={upper} position={[0, 0.27, 0]}>
        <Fused geo={torso} rough={0.65} />
        <group ref={arm} position={HAT_ARM.at}>
          <Fused geo={hatArm} rough={0.55} />
        </group>
      </group>
    </group>
  );
}

/* ── the ball walker ──────────────────────────────────────────────── */

/** How far through her trip the ball walker is when the board opens. */
const RIDE_START = 0.2;
const RIDE_GO = 0.42;
const RIDE_TURN = 0.08;

/** Where the ball walker is at `u` of the way through a trip (0..1): x, along the front. */
export function riderX(u: number): number {
  const v = ((u % 1) + 1) % 1;
  if (v < RIDE_GO) return -RIDE.half + 2 * RIDE.half * ease(v / RIDE_GO);
  if (v < RIDE_GO + RIDE_TURN) return RIDE.half;
  if (v < RIDE_GO * 2 + RIDE_TURN) return RIDE.half - 2 * RIDE.half * ease((v - RIDE_GO - RIDE_TURN) / RIDE_GO);
  return -RIDE.half;
}

/** Which way she faces, radians about +y: +x on the way out, -x on the way back, turning about at each end. */
export function riderHeading(u: number): number {
  const v = ((u % 1) + 1) % 1;
  if (v < RIDE_GO) return Math.PI / 2;
  if (v < RIDE_GO + RIDE_TURN) return Math.PI / 2 + Math.PI * ease((v - RIDE_GO) / RIDE_TURN);
  if (v < RIDE_GO * 2 + RIDE_TURN) return (Math.PI * 3) / 2;
  return (Math.PI * 3) / 2 + Math.PI * ease((v - RIDE_GO * 2 - RIDE_TURN) / RIDE_TURN);
}

/** The radius of the ball she walks on, and how far out her fans reach either side, before she is scaled. */
export const WALK_BALL = 0.25;
export const WALKER_HALF = 0.33;

/**
 * The ball walker: a performer walking a big painted ball across the
 * front of the ring, a paper fan in each hand for balance. (The plan
 * has a unicyclist; from straight overhead a rider on one wheel was a
 * cap and two sleeves, and nobody could have said what he was. A big
 * ball of painted panels turning under somebody's feet is plain from
 * above, so the unicycle is lying on the left strip and she has the
 * ball.) The ball's panels run round its axle, so they are seen to
 * turn as it rolls.
 */
function BallWalker() {
  const whole = useRef<THREE.Group | null>(null);
  const lean = useRef<THREE.Group | null>(null);
  const roll = useRef<THREE.Group | null>(null);
  const ballGeo = useBuilt(() => {
    const g = paintByFace(new THREE.SphereGeometry(WALK_BALL, 24, 14), (x, y, z) => {
      if (Math.abs(y) > WALK_BALL * 0.9) return GOLD;
      return Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8 + 1e-4) % 2 === 0 ? NAVY : '#f4ecd8';
    });
    // The axle lies across the way she goes.
    g.rotateZ(Math.PI / 2);
    return g;
  });
  // The walker, measured from the top of the ball, facing +z: a raspberry leotard with gold shoulders, a
  // cream plume in her hair, both arms out to the sides and a gold fan in each hand.
  const walker = useBuilt(() => {
    const parts: Part[] = [];
    for (const s of [-1, 1]) {
      parts.push({ g: ball(0.032, 8, 6), p: [s * 0.045, 0.02, s * 0.03], s: [0.9, 0.7, 1.5], c: GOLD });
      parts.push(rod([s * 0.045, 0.03, s * 0.03], [s * 0.04, 0.26, 0], 0.024, '#f4ecd8', 0.034, 7));
      // An arm, and the fan: a half wheel of gold and cream held flat, so the camera sees all of it.
      parts.push(rod([s * 0.085, 0.47, 0], [s * 0.23, 0.5, 0.01], 0.024, SKIN, 0.02, 6));
      const fan = new THREE.CircleGeometry(0.11, 10, 0, Math.PI);
      const painted = paintByFace(fan, (x, y) => (Math.floor((Math.atan2(y, x) / Math.PI) * 5 + 1e-4) % 2 === 0 ? GOLD : '#f6efdc'));
      painted.rotateX(-Math.PI / 2);
      painted.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2);
      parts.push({ g: painted, p: [s * 0.225, 0.52, 0.01], r: [0, 0, s * 0.18] });
    }
    parts.push({ g: cyl(0.085, 0.06, 0.23, 12), p: [0, 0.375, 0], s: [1, 1, 0.75], c: RASP });
    parts.push({ g: cyl(0.062, 0.12, 0.06, 14), p: [0, 0.27, 0], s: [1, 1, 0.8], c: GOLD });
    for (const s of [-1, 1]) parts.push({ g: ball(0.04, 10, 7), p: [s * 0.088, 0.475, 0], s: [1.1, 0.6, 1.1], c: GOLD });
    parts.push({ g: ball(0.068, 12, 9), p: [0, 0.565, 0], c: SKIN });
    parts.push({ g: ball(0.072, 12, 9), p: [0, 0.58, -0.01], s: [1, 0.78, 1], c: HAIR });
    parts.push({ g: ball(0.036, 8, 6), p: [0, 0.6, -0.065], c: HAIR });
    // The plume: three cream feathers, curling back.
    for (let i = 0; i < 3; i++) parts.push({ g: ball(0.03, 8, 6), p: [(i - 1) * 0.03, 0.66 + (i === 1 ? 0.02 : 0), -0.01 - Math.abs(i - 1) * 0.012], s: [0.7, 1.7, 0.9], r: [-0.3, 0, (i - 1) * 0.35], c: '#fbf6ea' });
    parts.push({ g: ball(0.02, 6, 5), p: [0, 0.632, 0.03], c: TEAL });
    return fuse(parts);
  });
  const tick = useMemo(
    () => (t: number) => {
      const u = t / RIDE_SECONDS + RIDE_START;
      const x = riderX(u);
      const heading = riderHeading(u);
      if (whole.current) {
        whole.current.position.x = x;
        whole.current.rotation.y = heading;
      }
      // She sways from side to side to keep on top of it, her fans tipping one up and one down.
      if (lean.current) {
        lean.current.rotation.z = 0.12 * Math.sin(t * 2.1) + 0.04 * Math.sin(t * 3.7);
        lean.current.rotation.x = 0.06 * Math.sin(t * 1.3);
      }
      // The ball turns as far as it has gone, whichever way it is going.
      if (roll.current) roll.current.rotation.x = (x / (WALK_BALL * RIDER_SCALE)) * Math.sin(heading);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={whole} position={[0, GROUND, RIDE.z]} scale={RIDER_SCALE}>
      <group ref={roll} position={[0, WALK_BALL, 0]}>
        <mesh geometry={ballGeo}>
          <meshStandardMaterial vertexColors roughness={0.4} />
        </mesh>
      </group>
      <group ref={lean} position={[0, WALK_BALL * 2 - 0.01, 0]}>
        <Fused geo={walker} rough={0.65} />
      </group>
    </group>
  );
}

/* ── the spotlights ───────────────────────────────────────────────── */

/** A round pool of light as a spotlight throws it: even, with a clean edge. */
function spotTexture(): THREE.Texture {
  return cachedTexture('bigtop:spot', () => {
    const N = 64;
    const data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const d = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2);
        // Even across the pool, a little brighter toward the middle, and a soft edge a lamp's width wide.
        const edge = Math.max(0, Math.min(1, (0.97 - d) / 0.07));
        const a = edge * edge * (3 - 2 * edge) * (0.78 + 0.22 * Math.max(0, 1 - d * d));
        const i = (y * N + x) * 4;
        // Lamplight, warm: on the plum carpet a paler light came out as a pink smudge.
        data[i] = 255;
        data[i + 1] = 206;
        data[i + 2] = 120;
        data[i + 3] = Math.round(a * 255);
      }
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * Where pool `i` is at `t` seconds, written into `out`: on the carpet
 * under its act. The acrobat's goes up and down the strip with her
 * swing, the ball walker's crosses the front with her, and the other
 * two drift a hand's width about the feet of the juggler and the
 * ringmaster, as a lamp does that somebody is holding.
 */
export function spotAt(t: number, i: number, out: THREE.Vector3): THREE.Vector3 {
  const y = GROUND + 0.02 + i * 0.002;
  switch (SPOTS[i].act) {
    case 'acrobat':
      return out.set(TRAPEZE.x - 0.12, y, TRAPEZE.z + Math.sin(swingAngle(t)) * TRAPEZE.rope);
    case 'juggler':
      return out.set(JUGGLER.x + 0.04 * Math.sin(t * 0.5), y, JUGGLER.z + 0.07 * Math.sin(t * 0.37 + 1));
    case 'ringmaster':
      return out.set(RINGMASTER.x + 0.05 * Math.sin(t * 0.43 + 2), y, RINGMASTER.z + 0.12 + 0.05 * Math.sin(t * 0.31));
    default:
      return out.set(riderX(t / RIDE_SECONDS + RIDE_START), y, RIDE.z);
  }
}

function Spotlights() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const map = useMemo(() => spotTexture(), []);
  const tick = useMemo(() => {
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const s = new THREE.Vector3();
    return (t: number) => {
      const im = mesh.current;
      if (!im) return;
      for (let i = 0; i < SPOTS.length; i++) {
        spotAt(t, i, p);
        s.setScalar(SPOTS[i].r * 2);
        im.setMatrixAt(i, m.compose(p, q, s));
      }
      im.instanceMatrix.needsUpdate = true;
    };
  }, []);
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, SPOTS.length]} frustumCulled={false} renderOrder={1}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={map} transparent opacity={0.46} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </instancedMesh>
  );
}

export function CircusLife() {
  return (
    <group>
      <Spotlights />
      <Trapeze />
      <Juggler />
      <Ringmaster />
      <BallWalker />
    </group>
  );
}

