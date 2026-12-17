import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cyl, fuse, Part, rod, useFused, V3 } from './kitehillBoard';
import {
  FLYERS, Flyer, HAND_HEIGHT, HAND_REACH, jit, kiteAt, KITE_SPAN, KitePose, KiteShape, meadowSpots, TUFTS, WIND_X, WIND_Z,
} from './kitehillPlace';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';

/*
  What moves on Kite Hill (Season 5 of the pass, Wind & Wings; built
  13 Dec 2026):

  - six children in the strips, each flying a kite of a different shape
    over the wall beside them: the kites swoop in slow figures of eight,
    lean into each turn and trail their tails of bows; the strings run
    from the children's hands; each kite's shadow slides along the
    grass under it;
  - dandelion seeds drifting down the wind, along the strips and across
    the far end;
  - the long grass round the board leaning over in waves as each gust
    goes through it;
  - two cloud shadows sliding over the whole hill.

  (The windmills' sails, the wind socks and the oak's swing turn and
  sway too; they are in kitehillBoard.tsx with the things they belong
  to.)

  Scenery is told nothing about the game, so none of this answers the
  dice: it all runs on the scene's one clock (sceneryClock.ts), slowly,
  and looks right stopped on any frame. A tick allocates nothing: every
  vector it needs is one of the scratch ones below.
*/

const POSE: KitePose = { x: 0, y: 0, z: 0, lean: 0, pitch: 0 };
const P = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const S = new THREE.Vector3();
const Q = new THREE.Quaternion();
const Q2 = new THREE.Quaternion();
const E = new THREE.Euler();
const M = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
/** The level line the grass tips over: at right angles to the wind. */
const TIP = new THREE.Vector3(WIND_Z, 0, -WIND_X).normalize();

/* ── kites ────────────────────────────────────────────────────────── */

const SPAR = '#4a4054';
/** The kites are drawn 0.74 across and flown a little bigger: KITE_SPAN is the size they fly at. */
const KITE_SCALE = KITE_SPAN / 0.74;

/** A flat piece of cloth from its outline, in the kite's own plane (x across, y toward the nose). */
function cloth(points: [number, number][], c: string, z = 0): Part {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return { g: new THREE.ShapeGeometry(shape), p: [0, 0, z], c };
}

/** A stick from one point of the kite's plane to another. */
function stick(x0: number, y0: number, x1: number, y1: number, z = 0.008, w = 0.016): Part {
  const len = Math.hypot(x1 - x0, y1 - y0);
  return { g: box(w, len, 0.012), p: [(x0 + x1) / 2, (y0 + y1) / 2, z], r: [0, 0, Math.atan2(-(x1 - x0), y1 - y0)], c: SPAR };
}

/**
 * One kite, lying in its own plane with its nose toward +y and its
 * back toward +z (the side the camera sees). None is bigger than
 * KITE_SPAN across.
 */
function kiteGeometry(shape: KiteShape, a: string, b: string): THREE.BufferGeometry {
  const parts: Part[] = [];
  switch (shape) {
    case 'diamond': {
      // Four panels, two colours, the cross a third of the way down; a dark hem all round.
      const T: [number, number] = [0, 0.36];
      const R: [number, number] = [0.27, 0.12];
      const Bm: [number, number] = [0, -0.36];
      const L: [number, number] = [-0.27, 0.12];
      const C: [number, number] = [0, 0.12];
      parts.push(cloth([T, C, R], a), cloth([T, L, C], b), cloth([L, Bm, C], a), cloth([C, Bm, R], b));
      parts.push(stick(0, 0.36, 0, -0.36), stick(-0.27, 0.12, 0.27, 0.12));
      parts.push(stick(0, 0.36, 0.27, 0.12, 0.006, 0.012), stick(0.27, 0.12, 0, -0.36, 0.006, 0.012), stick(0, -0.36, -0.27, 0.12, 0.006, 0.012), stick(-0.27, 0.12, 0, 0.36, 0.006, 0.012));
      break;
    }
    case 'delta': {
      // A wide swept wing, a pale stripe down each side of the keel, a notch at the back.
      parts.push(cloth([[0, 0.32], [0.37, -0.24], [0.12, -0.16], [0, -0.26], [-0.12, -0.16], [-0.37, -0.24]], a));
      parts.push(cloth([[0, 0.2], [0.2, -0.13], [0.11, -0.1]], b, 0.003), cloth([[0, 0.2], [-0.11, -0.1], [-0.2, -0.13]], b, 0.003));
      parts.push(stick(0, 0.32, 0, -0.26), stick(0, 0.32, 0.37, -0.24, 0.006, 0.013), stick(0, 0.32, -0.37, -0.24, 0.006, 0.013), stick(-0.24, -0.06, 0.24, -0.06, 0.006, 0.012));
      break;
    }
    case 'box': {
      // Four long sticks and two sleeves of cloth round them, one at each end, open between.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: box(0.016, 0.7, 0.016), p: [sx * 0.105, 0, sz * 0.105 + 0.105], c: SPAR });
      for (const [y, c] of [[0.21, a], [-0.21, b]] as const) {
        const sleeve = new THREE.CylinderGeometry(0.153, 0.153, 0.25, 4, 1, true);
        sleeve.rotateY(Math.PI / 4);
        parts.push({ g: sleeve, p: [0, y, 0.105], c });
        // A band of the other colour round the middle of each sleeve.
        const band = new THREE.CylinderGeometry(0.156, 0.156, 0.06, 4, 1, true);
        band.rotateY(Math.PI / 4);
        parts.push({ g: band, p: [0, y, 0.105], c: c === a ? b : a });
      }
      // The cross braces that hold it square, seen through the open middle.
      parts.push({ g: box(0.29, 0.012, 0.012), p: [0, 0, 0.105], r: [0, Math.PI / 4, 0], c: SPAR });
      parts.push({ g: box(0.29, 0.012, 0.012), p: [0, 0, 0.105], r: [0, -Math.PI / 4, 0], c: SPAR });
      break;
    }
    case 'butterfly': {
      // Two big upper wings swept up and out and two smaller lower ones, each on a dark edge so
      // that the four of them read as wings; a pale spot on each; a dark body and two feelers.
      const wing = (cx: number, cy: number, rx: number, ry: number, turn: number, c: string, z: number): Part => ({
        g: new THREE.CircleGeometry(1, 14), p: [cx, cy, z], r: [0, 0, turn], s: [rx, ry, 1], c,
      });
      for (const s of [-1, 1]) {
        parts.push(wing(s * 0.18, 0.115, 0.215, 0.14, s * 0.62, SPAR, 0));
        parts.push(wing(s * 0.135, -0.135, 0.15, 0.125, -s * 0.55, SPAR, 0));
        parts.push(wing(s * 0.18, 0.115, 0.19, 0.115, s * 0.62, a, 0.003));
        parts.push(wing(s * 0.135, -0.135, 0.125, 0.1, -s * 0.55, b, 0.003));
        parts.push(wing(s * 0.225, 0.15, 0.065, 0.045, s * 0.62, '#fbf0d2', 0.006));
        parts.push(wing(s * 0.15, -0.155, 0.045, 0.04, 0, a, 0.006));
        parts.push(stick(0, 0.2, s * 0.085, 0.34, 0.006, 0.012));
        parts.push({ g: ball(0.02, 6, 5), p: [s * 0.085, 0.34, 0.006], c: SPAR });
      }
      parts.push({ g: ball(1, 8, 6), p: [0, 0, 0.014], s: [0.042, 0.25, 0.03], c: SPAR });
      break;
    }
    case 'star': {
      // A five-pointed star with a smaller pale one inside it.
      const star = (outer: number, inner: number): [number, number][] =>
        Array.from({ length: 10 }, (_v, k) => {
          const r = k % 2 ? inner : outer;
          const t = (k / 10) * Math.PI * 2;
          return [Math.sin(t) * r, Math.cos(t) * r] as [number, number];
        });
      parts.push(cloth(star(0.37, 0.16), a), cloth(star(0.2, 0.09), b, 0.003));
      for (let k = 0; k < 5; k++) {
        const t = (k / 5) * Math.PI * 2;
        parts.push(stick(0, 0, Math.sin(t) * 0.36, Math.cos(t) * 0.36, 0.006, 0.01));
      }
      break;
    }
    default: {
      // Six sides, a pale disc in the middle, a ring round that, three spars from corner to corner.
      const hex: [number, number][] = Array.from({ length: 6 }, (_v, k) => {
        const t = (k / 6) * Math.PI * 2;
        return [Math.sin(t) * 0.3, Math.cos(t) * 0.36] as [number, number];
      });
      parts.push(cloth(hex, a));
      parts.push({ g: new THREE.CircleGeometry(0.17, 18), p: [0, 0, 0.003], c: b });
      parts.push({ g: new THREE.CircleGeometry(0.085, 14), p: [0, 0, 0.005], c: '#f08c78' });
      for (let k = 0; k < 3; k++) parts.push(stick(hex[k][0], hex[k][1], hex[k + 3][0], hex[k + 3][1], 0.007, 0.011));
    }
  }
  return fuse(parts);
}

/** How many bows each kite trails, in FLYERS' order: the box kite and the butterfly have none. */
const TAILS = FLYERS.map((f) => ({ diamond: 5, delta: 3, box: 0, butterfly: 0, star: 4, hexagon: 4 })[f.shape]);
const BOWS = TAILS.reduce((n, k) => n + k, 0);
/** How far from the middle of each kite its tail is tied on. */
const TAIL_AT = FLYERS.map((f) => ({ diamond: 0.36, delta: 0.26, box: 0.35, butterfly: 0.25, star: 0.3, hexagon: 0.36 })[f.shape]);

/** Turns a kite (nose toward +y) to fly: nose down the wind and lifted, leaning into its swoop. */
function fly(pose: KitePose, out: THREE.Quaternion): THREE.Quaternion {
  return out.setFromEuler(E.set(-Math.PI / 2 + pose.pitch, 0, pose.lean, 'YXZ'));
}

function Kites() {
  const kites = useRef<(THREE.Mesh | null)[]>([]);
  const bows = useRef<THREE.InstancedMesh | null>(null);
  const strings = useRef<THREE.InstancedMesh | null>(null);
  const shadows = useRef<THREE.InstancedMesh | null>(null);
  const bow = useMemo(() => {
    // A bow: two triangles point to point, lying flat.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, -1, 0, -0.62, -1, 0, 0.62, 0, 0, 0, 1, 0, 0.62, 1, 0, -0.62]), 3));
    g.computeVertexNormals();
    return g;
  }, []);
  useLayoutEffect(() => () => bow.dispose(), [bow]);

  const tick = useMemo(
    () => (t: number) => {
      let n = 0;
      for (let i = 0; i < FLYERS.length; i++) {
        const f = FLYERS[i];
        kiteAt(i, t, POSE);
        const mesh = kites.current[i];
        if (mesh) {
          mesh.position.set(POSE.x, POSE.y, POSE.z);
          fly(POSE, mesh.quaternion);
        }
        // The string: from the child's hands up to the middle of the kite.
        const line = strings.current;
        if (line) {
          // The hands are up by the face, which the lean has carried back over the heels.
          A.set(f.x, HANDS_AT_Y, f.z + HANDS_AT_Z);
          B.set(POSE.x, POSE.y - 0.03, POSE.z + 0.03);
          P.subVectors(B, A);
          const len = P.length();
          Q.setFromUnitVectors(UP, P.multiplyScalar(1 / len));
          P.addVectors(A, B).multiplyScalar(0.5);
          line.setMatrixAt(i, M.compose(P, Q, S.set(1, len, 1)));
        }
        // Its shadow on the grass of the strip: a little out from the wall, and smaller the higher the kite.
        const shade = shadows.current;
        if (shade) {
          const k = 1.15 - POSE.y * 0.16;
          P.set(POSE.x + f.side * 0.36, -0.105, POSE.z + 0.42);
          Q.setFromEuler(E.set(0, -POSE.lean, 0));
          shade.setMatrixAt(i, M.compose(P, Q, S.set(0.26 * k, 1, 0.33 * k)));
        }
        // The tail: bows one behind another back toward the child, each where the kite's tail
        // was a moment before, swinging from side to side further the further back it is.
        const tail = bows.current;
        if (tail) {
          for (let k = 0; k < TAILS[i]; k++) {
            kiteAt(i, t - (k + 1) * 0.11, POSE);
            const back = TAIL_AT[i] * KITE_SCALE + 0.07 + k * 0.15;
            const swing = 0.05 * Math.sin(t * 2.3 - k * 0.9 + i * 1.7) * Math.min(1, (k + 1) / 3);
            const slope = 0.05 * 2.3 * Math.cos(t * 2.3 - k * 0.9 + i * 1.7);
            P.set(
              POSE.x + Math.sin(POSE.lean) * back * 0.75 + swing,
              POSE.y - Math.sin(POSE.pitch) * TAIL_AT[i] - 0.05 - k * 0.045,
              POSE.z + Math.cos(POSE.lean) * back * 0.85,
            );
            Q.setFromEuler(E.set(0.25 * Math.sin(t * 3.1 + k), Math.PI / 2 + POSE.lean * 0.6 + slope * 3, 0.3 * Math.sin(t * 2.7 + k * 1.3 + i)));
            tail.setMatrixAt(n++, M.compose(P, Q, S.setScalar(0.086 - k * 0.005)));
          }
        }
      }
      if (strings.current) strings.current.instanceMatrix.needsUpdate = true;
      if (shadows.current) shadows.current.instanceMatrix.needsUpdate = true;
      if (bows.current) bows.current.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    // Each bow in its own kite's colours, by turns.
    const tail = bows.current;
    if (tail) {
      const c = new THREE.Color();
      let n = 0;
      FLYERS.forEach((f, i) => {
        for (let k = 0; k < TAILS[i]; k++) tail.setColorAt(n++, c.set(k % 2 ? f.b : f.a));
      });
      if (tail.instanceColor) tail.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);

  return (
    <group>
      {FLYERS.map((f, i) => (
        <KiteMesh key={i} flyer={f} hold={(m) => { kites.current[i] = m; }} />
      ))}
      <instancedMesh ref={bows} args={[undefined, undefined, BOWS]} frustumCulled={false}>
        <primitive object={bow} attach="geometry" />
        <meshStandardMaterial color="#ffffff" roughness={0.8} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={strings} args={[undefined, undefined, FLYERS.length]} frustumCulled={false}>
        <boxGeometry args={[0.02, 1, 0.02]} />
        <meshBasicMaterial color="#fffdf2" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={shadows} args={[undefined, undefined, FLYERS.length]} frustumCulled={false} renderOrder={2}>
        <cylinderGeometry args={[1, 1, 0.002, 14]} />
        <meshBasicMaterial color="#173a22" transparent opacity={0.26} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

function KiteMesh({ flyer, hold }: { flyer: Flyer; hold: (m: THREE.Mesh | null) => void }) {
  const geo = useFused(() => kiteGeometry(flyer.shape, flyer.a, flyer.b), [flyer]);
  return (
    <mesh ref={hold} geometry={geo} scale={KITE_SCALE} frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.75} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the children ─────────────────────────────────────────────────── */

const SKIN = ['#f0c8a0', '#c98e62', '#e6b48a', '#8d5a3c', '#f4d2b0', '#b77a50'];

/** How far back a child leans to watch the kite, and how big a child is drawn. */
const CHILD_LEAN = 0.38;
const CHILD_SCALE = 1.5;
/** Where that puts the hands, from where the child stands: up, and back toward the player. */
const HANDS_AT_Y = CHILD_SCALE * ((HAND_HEIGHT + 0.08) * Math.cos(CHILD_LEAN) + HAND_REACH * Math.sin(CHILD_LEAN));
const HANDS_AT_Z = CHILD_SCALE * ((HAND_HEIGHT + 0.08) * Math.sin(CHILD_LEAN) - HAND_REACH * Math.cos(CHILD_LEAN));

/**
 * A child flying a kite. Built standing straight on y 0 and facing -z
 * (down the wind); it is drawn leaning well back with its face turned
 * up to the kite, which from overhead is what shows it to be a child
 * and not a hat: shoes, legs, the front of a jumper, two arms held up
 * with the reel between the hands, a face with two eyes, and the sun
 * hat pushed to the back of the head behind it.
 */
function childGeometry(f: Flyer, i: number): THREE.BufferGeometry {
  const parts: Part[] = [];
  const skin = SKIN[i % SKIN.length];
  const trousers = ['#5a6a8a', '#8a6a4a', '#6a7a5a', '#7a5a6a', '#4f6f7a', '#8a7a5a'][i % 6];
  const y0 = -0.1;
  for (const s of [-1, 1]) {
    parts.push({ g: cyl(0.052, 0.046, 0.27, 7), p: [s * 0.075, y0 + 0.15, 0.0], r: [0, 0, s * 0.12], c: trousers });
    parts.push({ g: box(0.085, 0.06, 0.15), p: [s * 0.095, y0 + 0.03, -0.03], c: '#f4f1e8' });
    // Arms: up past the face from the shoulders, the hands together on the reel.
    const arm: V3[] = [[s * 0.15, y0 + 0.52, -0.02], [s * 0.15, y0 + 0.66, -0.13], [s * 0.07, y0 + HAND_HEIGHT + 0.18, -HAND_REACH]];
    parts.push({ g: rod(arm, 0.038, 5, 5), c: f.top });
    parts.push({ g: ball(0.042, 7, 5), p: [s * 0.07, y0 + HAND_HEIGHT + 0.18, -HAND_REACH], c: skin });
  }
  parts.push({ g: cyl(0.13, 0.155, 0.3, 9), p: [0, y0 + 0.41, 0.0], s: [1, 1, 0.82], c: f.top });
  // A stripe across the jumper, in the kite's own colour.
  parts.push({ g: cyl(0.147, 0.152, 0.06, 9), p: [0, y0 + 0.4, 0.0], s: [1, 1, 0.83], c: f.a });
  // The reel: a spool on a stick between the hands, the string wound on it.
  parts.push({ g: cyl(0.014, 0.014, 0.24, 5), p: [0, y0 + HAND_HEIGHT + 0.18, -HAND_REACH], r: [0, 0, Math.PI / 2], c: '#8a6a48' });
  parts.push({ g: cyl(0.042, 0.042, 0.07, 8), p: [0, y0 + HAND_HEIGHT + 0.18, -HAND_REACH], r: [0, 0, Math.PI / 2], c: '#fffdf2' });
  // The head and the face on the front of it: two eyes and a mouth open at the sight of the kite.
  parts.push({ g: ball(0.13, 10, 8), p: [0, y0 + 0.69, 0.0], c: skin });
  for (const s of [-1, 1]) parts.push({ g: ball(0.02, 6, 5), p: [s * 0.05, y0 + 0.72, -0.115], c: '#2a2024' });
  parts.push({ g: ball(0.022, 6, 5), p: [0, y0 + 0.655, -0.122], s: [1.2, 1, 0.6], c: '#a8504e' });
  // The hat, pushed to the back of the head: a wide brim, a round crown, a band.
  const tilt = 0.75;
  parts.push({ g: cyl(0.225, 0.225, 0.018, 16), p: [0, y0 + 0.74, 0.09], r: [tilt, 0, 0], c: f.hat });
  parts.push({ g: new THREE.SphereGeometry(0.125, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), p: [0, y0 + 0.74, 0.09], r: [tilt, 0, 0], s: [1, 0.8, 1], c: f.hat });
  parts.push({ g: cyl(0.128, 0.13, 0.03, 12), p: [0, y0 + 0.75, 0.1], r: [tilt, 0, 0], c: f.top });
  // A plait down each shoulder, or a fringe, by turns, so no two are alike.
  const hair = ['#6a4a2e', '#2e2420', '#d9b46a', '#3a2a22', '#a8683a', '#4a3426'][i % 6];
  if (i % 2) for (const s of [-1, 1]) parts.push({ g: rod([[s * 0.11, y0 + 0.7, 0.02], [s * 0.15, y0 + 0.58, -0.04], [s * 0.14, y0 + 0.47, -0.07]], 0.024, 4, 5), c: hair });
  else parts.push({ g: ball(1, 8, 5), p: [0, y0 + 0.795, -0.05], s: [0.1, 0.035, 0.07], c: hair });
  return fuse(parts);
}

function Child({ index }: { index: number }) {
  const f = FLYERS[index];
  const geo = useFused(() => childGeometry(f, index), [f, index]);
  const body = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = body.current;
      if (!g) return;
      kiteAt(index, t, POSE);
      // Turned to face the kite, leaning back against its pull, harder when it dives; and a step
      // forward and back as it comes and goes.
      const pull = Math.sin(2 * (t * f.rate + f.phase) + 0.6);
      g.position.set(f.x, 0, f.z + 0.04 * Math.sin(t * f.rate + f.phase));
      g.rotation.set(CHILD_LEAN - 0.07 * pull, Math.atan2(-(POSE.x - f.x), -(POSE.z - f.z)), 0, 'YXZ');
    },
    [f, index],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh ref={body} geometry={geo} scale={CHILD_SCALE}>
      <meshStandardMaterial vertexColors roughness={0.85} />
    </mesh>
  );
}

/* ── dandelion seeds ──────────────────────────────────────────────── */

const SEEDS = 36;

/** A dandelion seed seen from above: a round puff of white down round a dark speck. */
function seedTexture(): THREE.Texture {
  return cachedTexture('kitehill:seed', () => {
    const N = 32;
    const data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = (x + 0.5) / N - 0.5;
        const dy = (y + 0.5) / N - 0.5;
        const r = Math.hypot(dx, dy) * 2;
        const spoke = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * 13);
        // A round puff, soft at the edge, its fine spokes only just showing: a seed head, not a star.
        const down = Math.min(1, Math.max(0, 1 - r) * 2.4) * (0.8 + 0.2 * spoke) * (r > 0.8 ? 0.6 : 1);
        const core = r < 0.2 ? 0.6 : 1;
        const i = (y * N + x) * 4;
        data[i] = 255 * core;
        data[i + 1] = 255 * core;
        data[i + 2] = 250 * core;
        data[i + 3] = Math.round(255 * Math.min(1, down));
      }
    }
    const tex = new THREE.DataTexture(data, N, N);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * Dandelion seeds on the wind: up the two strips from the player's end
 * to the far one, and across the ground behind the jail. Never over the
 * tray. Each is a tuft of down the size of a daisy, bobbing as it goes;
 * it grows from nothing where it starts and shrinks to nothing where it
 * ends, so none pops in or out.
 */
function Seeds() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < SEEDS; i++) {
        const far = i >= 28;
        const s = (t * (0.016 + jit(i, 1) * 0.012) + jit(i, 2)) % 1;
        let x: number;
        let z: number;
        if (far) {
          x = -2.7 + jit(i, 3) * 5.0 + s * 0.9;
          z = -6.9 - s * 3.3;
        } else {
          const side = i % 2 ? 1 : -1;
          z = 7.2 - s * 17;
          // The frame is narrower at the near end; a seed keeps inside it all the way.
          const room = 0.5 + (7.2 - z) * 0.03;
          x = side * (3.0 + jit(i, 3) * room + 0.1 * Math.sin(t * 0.7 + i));
        }
        // Low, and small: a seed high up is near the camera and was a white blob over a child's hat.
        const y = 0.35 + jit(i, 4) * 0.8 + 0.18 * Math.sin(t * 0.9 + i * 2.1);
        const size = 0.07 * Math.min(1, s * 14, (1 - s) * 14) * (0.8 + jit(i, 5) * 0.5);
        // Lying nearly flat, face up to the camera, turning slowly and rocking a little.
        Q.setFromEuler(E.set(-Math.PI / 2 + 0.25 * Math.sin(t * 0.8 + i), 0, t * 0.5 + i, 'YXZ'));
        m.setMatrixAt(i, M.compose(P.set(x, y, z), Q, S.setScalar(size)));
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const map = useMemo(seedTexture, []);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, SEEDS]} frustumCulled={false} renderOrder={3}>
      <planeGeometry args={[2, 2]} />
      <meshBasicMaterial map={map} toneMapped={false} transparent depthWrite={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/* ── the long grass, and the daisies in it ────────────────────────── */

/** A little paler than the turf they stand in (the backs of the blades show when the wind lays them over), but grass, not confetti: the kites are the pale things here. */
const TUFT_GREENS = ['#7dbb58', '#8fc566', '#69a94c', '#9ccb70'];
/** The gusts are slow: the grass is rewritten at most this often (seconds), however fast the board is drawing. */
const TUFT_STEP = 1 / 20;

/** Three blades from one root, splayed: a tuft of long grass, one unit tall. */
function tuftGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 3; b++) {
    const g = new THREE.BufferGeometry();
    // A blade: a long thin triangle, bent over at the tip.
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.12, 0, 0, 0.12, 0, 0, 0.07, 0.6, 0.16, -0.12, 0, 0, 0.07, 0.6, 0.16, -0.07, 0.6, 0.16, -0.07, 0.6, 0.16, 0.07, 0.6, 0.16, 0, 1, 0.5]), 3));
    g.rotateY((b / 3) * Math.PI * 2 + 0.4);
    g.computeVertexNormals();
    blades.push(g);
  }
  const pos = new Float32Array(blades.length * 27);
  const nor = new Float32Array(blades.length * 27);
  blades.forEach((g, i) => {
    pos.set(g.getAttribute('position').array as Float32Array, i * 27);
    nor.set(g.getAttribute('normal').array as Float32Array, i * 27);
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

/**
 * The meadow round the board: tufts of long grass that lean over as a
 * gust goes through them and stand up again behind it, the gusts
 * travelling down the wind one after another; and daisies standing in
 * it, which do not move. The tufts are one instanced draw, rewritten
 * each tick; the daisies are two (petals, middles), written once.
 */
function Meadow() {
  const spots = useMemo(() => meadowSpots(TUFTS, 7, 0.08), []);
  const daisies = useMemo(() => {
    const out: { x: number; z: number; r: number; turn: number }[] = [];
    for (const s of meadowSpots(90, 23, 0.12)) {
      // One, two or three together.
      const n = 1 + Math.floor(s.k * 2.99);
      for (let k = 0; k < n; k++) {
        out.push({ x: s.x + (k ? (jit(s.k, k) - 0.5) * 0.34 : 0), z: s.z + (k ? (jit(s.k, k + 4) - 0.5) * 0.34 : 0), r: 0.075 + jit(s.k, k + 8) * 0.04, turn: jit(s.k, k + 12) * 6 });
      }
    }
    return out;
  }, []);
  const tuft = useMemo(tuftGeometry, []);
  const petals = useMemo(() => {
    // A daisy from above: eight petals round the middle.
    const shape = new THREE.Shape(
      Array.from({ length: 16 }, (_v, k) => {
        const r = k % 2 ? 0.52 : 1;
        const a = (k / 16) * Math.PI * 2;
        return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
      }),
    );
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  useLayoutEffect(() => () => {
    tuft.dispose();
    petals.dispose();
  }, [tuft, petals]);
  const grass = useRef<THREE.InstancedMesh | null>(null);
  const white = useRef<THREE.InstancedMesh | null>(null);
  const yellow = useRef<THREE.InstancedMesh | null>(null);

  const last = useRef(-1e9);
  const tick = useMemo(
    () => (t: number) => {
      const m = grass.current;
      if (!m) return;
      // Twenty times a second is as often as the board draws at rest, and all a slow gust needs.
      if (Math.abs(t - last.current) < TUFT_STEP) return;
      last.current = t;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        // How far down the wind this tuft is, and so where in the passing gusts.
        const down = s.x * WIND_X + s.z * WIND_Z;
        const cross = s.x * WIND_Z - s.z * WIND_X;
        const gust = 0.5 + 0.5 * Math.sin(down * 1.15 - t * 1.25 + 1.3 * Math.sin(cross * 0.55 + 0.4));
        const lean = 0.16 + 0.62 * gust * gust + 0.05 * Math.sin(t * 3.1 + i);
        Q.setFromAxisAngle(TIP, -lean);
        Q2.setFromAxisAngle(UP, s.k * 6.283);
        Q.multiply(Q2);
        const size = 0.3 + s.k * 0.2;
        m.setMatrixAt(i, M.compose(P.set(s.x, -0.12, s.z), Q, S.set(size, size, size)));
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [spots],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const c = new THREE.Color();
    const m = grass.current;
    if (m) {
      spots.forEach((s, i) => m.setColorAt(i, c.set(TUFT_GREENS[Math.floor(jit(s.k, 3) * TUFT_GREENS.length)])));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    daisies.forEach((d, i) => {
      Q.setFromEuler(E.set(0.12 * Math.sin(d.turn * 3), d.turn, 0.12 * Math.cos(d.turn * 5)));
      white.current?.setMatrixAt(i, M.compose(P.set(d.x, -0.02, d.z), Q, S.setScalar(d.r)));
      yellow.current?.setMatrixAt(i, M.compose(P.set(d.x, -0.016, d.z), Q, S.setScalar(d.r * 0.36)));
    });
    if (white.current) white.current.instanceMatrix.needsUpdate = true;
    if (yellow.current) yellow.current.instanceMatrix.needsUpdate = true;
    last.current = -1e9;
    tick(0);
  }, [tick, spots, daisies]);

  return (
    <group>
      <instancedMesh ref={grass} args={[undefined, undefined, spots.length]} frustumCulled={false}>
        <primitive object={tuft} attach="geometry" />
        <meshStandardMaterial color="#ffffff" roughness={1} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={white} args={[undefined, undefined, daisies.length]} frustumCulled={false}>
        <primitive object={petals} attach="geometry" />
        <meshStandardMaterial color="#fbfaf2" roughness={0.8} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={yellow} args={[undefined, undefined, daisies.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ecc94e" roughness={0.7} />
      </instancedMesh>
    </group>
  );
}

/* ── cloud shadows ────────────────────────────────────────────────── */

/** A cloud's shadow: a few soft round lumps run together, clear at the edge. */
function cloudTexture(): THREE.Texture {
  return cachedTexture('kitehill:cloud', () => {
    const N = 64;
    const data = new Uint8Array(N * N * 4);
    const lumps: [number, number, number][] = [[0.3, 0.52, 0.2], [0.48, 0.42, 0.25], [0.66, 0.5, 0.21], [0.52, 0.62, 0.2], [0.8, 0.58, 0.13], [0.17, 0.6, 0.11]];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let a = 0;
        for (const [cx, cy, r] of lumps) {
          const d = Math.hypot(x / N - cx, (y / N - cy) * 1.25) / r;
          a = Math.max(a, 1 - d * d);
        }
        const i = (y * N + x) * 4;
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = Math.round(255 * Math.min(1, Math.max(0, a) * 1.6));
      }
    }
    const tex = new THREE.DataTexture(data, N, N);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  });
}

/** How long a cloud's shadow takes to cross the hill, in seconds, and how far it goes. */
const CLOUD_SECONDS = 70;
const CLOUD_RUN = 30;

/** Where a cloud's shadow is at `t`: `lag` is how far round its crossing it starts, `x0` its line across the hill. */
function placeCloud(m: THREE.Mesh | null, t: number, lag: number, x0: number): void {
  if (!m) return;
  const s = ((t / CLOUD_SECONDS + lag) % 1) - 0.5;
  m.position.set(x0 + WIND_X * CLOUD_RUN * s, -0.03, -1 + WIND_Z * CLOUD_RUN * s);
}

/**
 * Two cloud shadows sliding over the hill, down the wind, one after the
 * other. They lie on the grass ROUND the board only: at y -0.03 they
 * are under the tray's floor, so the board itself never gets a dark
 * patch a die could be lost in (and must not: keep them below y 0).
 * Soft and faint.
 */
function CloudShadows() {
  const map = useMemo(cloudTexture, []);
  const a = useRef<THREE.Mesh | null>(null);
  const b = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      placeCloud(a.current, t, 0.18, -0.6);
      placeCloud(b.current, t, 0.62, 1.6);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <mesh ref={a} rotation={[-Math.PI / 2, 0, 0.3]} renderOrder={1}>
        <planeGeometry args={[7.5, 5.4]} />
        <meshBasicMaterial map={map} color="#0f2e2c" transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh ref={b} rotation={[-Math.PI / 2, 0, -0.5]} renderOrder={1}>
        <planeGeometry args={[6, 4.4]} />
        <meshBasicMaterial map={map} color="#0f2e2c" transparent opacity={0.18} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* ── all of it ────────────────────────────────────────────────────── */

export function KiteLife() {
  return (
    <group>
      <CloudShadows />
      <Meadow />
      {FLYERS.map((_f, i) => (
        <Child key={i} index={i} />
      ))}
      <Kites />
      <Seeds />
    </group>
  );
}
