import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TUNING } from '../game/tuning';
import { Instanced, Placement } from './Instanced';
import { BRIDGE, BROOK, BROOK_WIDTH, jit } from './pandaPlace';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import type { ArenaTheme } from './themeData';

/*
  Panda Grove's own pieces, Season 6 of the pass, Bamboo & Blossom
  (built 11 Dec 2026): the bamboo fence round the tray, the two
  watchtowers on its far corners, the bamboo that grows round the
  clearing, the river stones, the little bridge and the stream under
  it, and the pavilion roof on the retreat's two posts. The pandas, the
  falling leaves and the mist are the life's (pandaLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first. A bamboo cane seen from above is its cut end, a pale ring
  round a dark hollow, so every post has one. A fence is three lines:
  the tops of the poles on its two faces and the rail lashed along the
  middle, with a band of hemp at every post. A clump of bamboo is
  its leaves, in fans, with the canes leaning out from under them.

  Nothing is on a grid. Every pole has its own height, thickness and
  green; the posts are set out by hand and the two long walls do not
  match; somebody has hung a straw hat on one post and left the rake
  against the fence.

  What repeats is one instanced mesh; what stands still and is all one
  material is fused into one geometry with its colours on the vertices.
  Placed from a hash of where it stands, never Math.random, so the board
  is the same every round.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
const GROUND = -0.12;

export type V3 = [number, number, number];

/** Living bamboo, and bamboo cut long enough ago to have gone gold. */
const CANE = ['#8fb055', '#7fa24a', '#9cba60', '#a6b85e', '#86a850', '#b3b864'];
const GOLD = ['#d3bf7c', '#c9b46e', '#dcc98a'];
const ROPE = '#3b2f26';
/** The rope that ties the fence: weathered hemp, a middling brown, so it sits on the gold bamboo as a band and not as a hole. */
const HEMP = '#7a6646';
const THATCH = ['#c9a85a', '#b0903f', '#dcc07a'];
const LEAF = ['#5f9a40', '#4f8a38', '#77ab4c', '#8cb858', '#6aa046', '#a3c268'];

/* ── building ─────────────────────────────────────────────────────── */

/** One solid piece of something that stands still. */
export interface Part {
  g: THREE.BufferGeometry;
  p?: V3;
  r?: V3;
  s?: V3 | number;
  /** Its colour; left out for a shape that has painted its own vertices. */
  c?: string;
  /** Faceted: every face gets its own normal. */
  flat?: boolean;
}

/**
 * Bakes a list of parts into ONE geometry with a colour on every vertex,
 * for a material with `vertexColors`. The parts' own geometries are used
 * up and freed here; whoever calls this frees what it returns (useBuilt
 * does).
 */
export function fuse(parts: Part[]): THREE.BufferGeometry {
  const color = new THREE.Color();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const baked = parts.map(({ g, p, r, s, c, flat }) => {
    pos.set(...(p ?? [0, 0, 0]));
    quat.setFromEuler(euler.set(...(r ?? [0, 0, 0])));
    if (typeof s === 'number') scale.setScalar(s);
    else scale.set(...(s ?? [1, 1, 1]));
    g.applyMatrix4(matrix.compose(pos, quat, scale));
    let out = g;
    if (g.index) {
      out = g.toNonIndexed();
      g.dispose();
    }
    if (flat) out.computeVertexNormals();
    const count = out.getAttribute('position').count;
    if (!out.getAttribute('uv')) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    if (c !== undefined || !out.getAttribute('color')) {
      color.set(c ?? '#ffffff');
      const hue = new Float32Array(count * 3);
      for (let i = 0; i < hue.length; i += 3) color.toArray(hue, i);
      out.setAttribute('color', new THREE.BufferAttribute(hue, 3));
    }
    return out;
  });
  const merged = mergeGeometries(baked, false);
  for (const g of baked) g.dispose();
  return merged;
}

/** A geometry built by hand for as long as its component is mounted, and freed with it. */
export function useBuilt<T extends THREE.BufferGeometry>(build: () => T, deps: React.DependencyList = []): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(build, deps);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (top: number, bottom: number, h: number, n = 8) => new THREE.CylinderGeometry(top, bottom, h, n);
export const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);

/**
 * A bamboo cane standing on the origin: one unit tall and one unit in
 * radius, to be scaled to size. A ridge and a dark line at every joint,
 * and at the top its cut end: a pale ring round the dark hollow, or a
 * pale disc for a cane that has been cut at a joint. The shades are on
 * the vertices and multiply the cane's own colour.
 */
export function caneGeometry(joints: readonly number[], sides: number, hollow: boolean): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const tone: number[] = [];
  const add = (r: number, y: number, m: number) => {
    pts.push(new THREE.Vector2(r, y));
    tone.push(m);
  };
  add(1, 0, 0.8);
  for (const j of joints) {
    add(1, j - 0.022, 0.98);
    add(1.13, j - 0.005, 0.58);
    add(1.13, j + 0.005, 0.58);
    add(1, j + 0.022, 1.06);
  }
  add(1, 1, 1);
  if (hollow) {
    add(0.64, 1, 1.5);
    add(0.6, 0.93, 0.36);
    add(0.001, 0.93, 0.26);
  } else {
    add(0.001, 1, 1.4);
  }
  const g = new THREE.LatheGeometry(pts, sides);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.fill(tone[i % pts.length], i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * A bamboo leaf growing along +x from the origin, one unit long: a
 * narrow lance, folded a little along its rib and hanging at the tip.
 * Paler along the rib.
 */
export function leafGeometry(): THREE.BufferGeometry {
  const n = 5;
  const pts: number[] = [];
  const cols: number[] = [];
  const half = (t: number) => 0.1 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.9);
  const hang = (t: number) => -0.2 * t * t;
  const put = (t: number, side: number) => {
    const w = half(t) * Math.abs(side);
    pts.push(t, hang(t) + w * 0.35, side * half(t));
    const m = side === 0 ? 1.2 : 0.92;
    cols.push(m, m, m * (side === 0 ? 0.9 : 1));
  };
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    // Wound so the face that looks up is the front, on both halves.
    put(a, 0); put(a, 1); put(b, 0);
    put(a, 1); put(b, 1); put(b, 0);
    put(a, 0); put(b, 0); put(a, -1);
    put(a, -1); put(b, 0); put(b, -1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cols), 3));
  g.computeVertexNormals();
  return g;
}

const AIM = new THREE.Vector3();
const AIM_UP = new THREE.Vector3(0, 1, 0);
const AIM_Q = new THREE.Quaternion();
const AIM_E = new THREE.Euler();

/**
 * Where to put a cane (or any shape one unit tall standing on its foot)
 * so that it runs from one point to another: a leg, a brace, a rail, a
 * length of rope. Used while building, never in a tick.
 */
export function strut(from: V3, to: V3, radius: number, color?: string): Placement {
  AIM.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = AIM.length() || 1e-6;
  AIM_Q.setFromUnitVectors(AIM_UP, AIM.divideScalar(len));
  AIM_E.setFromQuaternion(AIM_Q);
  return { position: from, rotation: [AIM_E.x, AIM_E.y, AIM_E.z], scale: [radius, len, radius], color };
}

/* ── the fence ────────────────────────────────────────────────────── */

/**
 * The four walls, along the middle of the wall top. The long walls own
 * the corners and run the full outside length; the short ones fill
 * between the long walls' inner faces. `n` points out of the tray, `t`
 * along the wall.
 */
interface Run {
  id: number;
  ax: number;
  az: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  len: number;
  long: boolean;
}

const RUNS: Run[] = [
  { id: 0, ax: -CX, az: -OUT_Z, tx: 0, tz: 1, nx: -1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 1, ax: CX, az: -OUT_Z, tx: 0, tz: 1, nx: 1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 2, ax: -halfW, az: -CZ, tx: 1, tz: 0, nx: 0, nz: -1, len: innerWidth, long: false },
  { id: 3, ax: -halfW, az: CZ, tx: 1, tz: 0, nx: 0, nz: 1, len: innerWidth, long: false },
];

/** A point `s` along a wall, `o` out from the middle of its top, at height `y`. */
const on = (run: Run, s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];

/**
 * Where the posts stand, measured along each wall. Set out by hand: the
 * two long walls are not copies of each other, and the gaps along a
 * wall are never all alike.
 */
const POSTS: readonly (readonly number[])[] = [
  [1.38, 2.92, 4.36, 5.88, 7.32, 8.86],
  [1.52, 2.84, 4.52, 5.76, 7.46, 8.7],
  [0.74, 2.52, 3.66],
  [0.62, 2.06, 3.38],
];
/** How far out from the middle of the wall top the posts stand, and the top rail lies. */
const POST_OUT = 0.07;
const RAIL_OUT = -0.09;
/** The post the straw hat hangs on: the left wall's fifth. */
const HAT_POST: readonly [number, number] = [0, 4];

/**
 * The fence: a screen of thin bamboo poles down both faces of every
 * wall, each cut off at its own height; stout gold posts between them;
 * a rail of gold cane lashed along the top in lengths that overlap and
 * are bound where they do; a lighter rail from post to post beside it;
 * and at every post a turn of hemp under the cap and another round the
 * rail. (The first version had two turns of dark rope and a crossed
 * lashing with its loose ends out: from above, every post read as a
 * beetle. Hemp is a middling brown and nothing sticks out of it.)
 *
 * The poles on the inner faces stand two centimetres proud of the wall
 * the dice bounce off, no more. Everything else is on the wall top or
 * outside it.
 */
export function fencePlacements() {
  const screen: Placement[] = [];
  const thick: Placement[] = [];
  const rings: Placement[] = [];
  const cords: Placement[] = [];
  const lying = (run: Run): V3 => [0, Math.atan2(-run.tz, run.tx), -Math.PI / 2];
  const around = (run: Run): V3 => [0, Math.atan2(run.tx, run.tz), 0];

  for (const run of RUNS) {
    const seed = run.id * 100 + 3;
    // The screens: the inner face, then the outer.
    for (const face of [-1, 1]) {
      const inner = face < 0;
      const from = run.long ? (inner ? wallThickness : 0) : inner ? 0 : -wallThickness;
      const to = run.len - from;
      const n = Math.round((to - from) / 0.135);
      for (let k = 0; k < n; k++) {
        const q = seed + face * 31 + k * 1.37;
        const s = from + ((k + 0.5 + (jit(q, 1) - 0.5) * 0.3) * (to - from)) / n;
        const r = 0.05 + jit(q, 2) * 0.012;
        // One in twenty has been cut short, or has split and gone.
        const top = jit(q, 3) > 0.95 ? WH - 0.03 : WH + (inner ? 0.05 + jit(q, 4) * 0.14 : 0.03 + jit(q, 4) * 0.11);
        screen.push({
          position: on(run, s, face * (wallThickness / 2 - 0.032), 0),
          rotation: [(jit(q, 5) - 0.5) * 0.02, jit(q, 6) * 6, (jit(q, 7) - 0.5) * 0.02],
          scale: [r, top, r],
          color: CANE[Math.floor(jit(q, 8) * CANE.length)],
        });
      }
    }

    // The top rail, in lengths, each lying a little over the end of the last and bound to it.
    let s = run.long ? 0.04 : -0.14;
    const end = run.long ? run.len - 0.04 : run.len + 0.14;
    for (let k = 0; s < end - 0.1; k++) {
      const q = seed + 500 + k * 3.1;
      let len = 1.7 + jit(q, 1) * 0.95;
      if (end - s - len < 1.1) len = end - s;
      const up = WH + 0.088 + (k % 2) * 0.014;
      thick.push({
        position: on(run, s - (k ? 0.16 : 0), RAIL_OUT + (k % 2 ? 0.012 : -0.008), up),
        rotation: lying(run),
        scale: [0.068 + jit(q, 2) * 0.008, len + (k ? 0.16 : 0), 0.068 + jit(q, 2) * 0.008],
        color: GOLD[Math.floor(jit(q, 3) * GOLD.length)],
      });
      if (k) rings.push({ position: on(run, s - 0.08, RAIL_OUT, WH + 0.095), rotation: around(run), scale: 0.094, color: HEMP });
      s += len;
    }

    // The posts, the lashing at each, and the light rail from post to post.
    const posts = POSTS[run.id];
    posts.forEach((ps, i) => {
      const q = seed + 900 + i * 5.3;
      const top = WH + 0.33 + jit(q, 1) * 0.13;
      thick.push({
        position: on(run, ps, POST_OUT, WH - 0.3),
        rotation: [0, jit(q, 2) * 6, 0],
        scale: [0.1, top - WH + 0.3, 0.1],
        color: GOLD[Math.floor(jit(q, 3) * GOLD.length)],
      });
      // One turn of hemp snug round the post under its cap, and one round the rail where it meets it.
      // Hemp, not the dark rope: from above a dark ring round a pale cap reads as a shell, and loose
      // ends sticking out of it as legs. The loose ends are left off for the same reason.
      rings.push({ position: on(run, ps, POST_OUT, WH + 0.125), rotation: [Math.PI / 2, 0, 0], scale: 0.107, color: HEMP });
      rings.push({ position: on(run, ps + 0.02, RAIL_OUT, WH + 0.095), rotation: around(run), scale: 0.09, color: HEMP });
      const next = i + 1 < posts.length ? posts[i + 1] : run.long ? run.len - 0.3 : run.len + 0.2;
      const start = ps + 0.1;
      thick.push({
        position: on(run, start, POST_OUT + 0.01, WH + 0.052),
        rotation: lying(run),
        scale: [0.05, next - 0.1 - start, 0.05],
        color: CANE[(i + run.id) % CANE.length],
      });
      if (i === 0) {
        const first = run.long ? 0.3 : -0.2;
        thick.push({ position: on(run, first, POST_OUT + 0.01, WH + 0.052), rotation: lying(run), scale: [0.05, ps - 0.1 - first, 0.05], color: CANE[run.id + 2] });
      }
    });
  }

  // The two near corners: a bamboo pole up each corner of the post, the
  // cap covered with split canes and tied down across the middle.
  for (const side of [-1, 1]) {
    const cx = side * CX;
    const capTop = WH + 0.25;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const q = side * 17 + dx * 3 + dz * 5;
      thick.push({ position: [cx + dx * 0.4, GROUND, CZ + dz * 0.4], rotation: [0, jit(q, 1) * 6, 0], scale: [0.062, capTop + 0.1 + jit(q, 2) * 0.1 - GROUND, 0.062], color: CANE[Math.floor(jit(q, 3) * 3)] });
      rings.push({ position: [cx + dx * 0.4, capTop - 0.06, CZ + dz * 0.4], rotation: [Math.PI / 2, 0, 0], scale: 0.078, color: HEMP });
    }
    for (let i = 0; i < 5; i++) {
      const z = CZ + (i - 2) * 0.142;
      thick.push({ position: [cx - 0.36, capTop + 0.012, z], rotation: [0, 0, -Math.PI / 2], scale: [0.068, 0.72, 0.068], color: i % 2 ? GOLD[0] : GOLD[2] });
    }
    cords.push(strut([cx + side * 0.06, capTop + 0.075, CZ - 0.37], [cx + side * 0.06, capTop + 0.075, CZ + 0.37], 0.02, HEMP));
  }
  return { screen, thick, rings, cords };
}

/** The fence, drawn: what `fencePlacements` works out, as four instanced meshes, and the things hung on it. */
export function BambooFence() {
  const pole = useBuilt(() => caneGeometry([0.37, 0.71], 5, false));
  const stout = useBuilt(() => caneGeometry([0.2, 0.5, 0.8], 8, true));
  const { screen, thick, rings, cords } = useMemo(fencePlacements, []);

  const hat = on(RUNS[HAT_POST[0]], POSTS[HAT_POST[0]][HAT_POST[1]], POST_OUT, WH);
  return (
    <group>
      <Instanced items={screen}>
        <primitive object={pole} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.55} />
      </Instanced>
      <Instanced items={thick}>
        <primitive object={stout} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.5} />
      </Instanced>
      <Instanced items={rings}>
        <torusGeometry args={[1, 0.2, 5, 12]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </Instanced>
      <Instanced items={cords}>
        <cylinderGeometry args={[1, 1, 1, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </Instanced>
      <group position={[hat[0] - 0.05, WH + 0.45, hat[2] + 0.03]} rotation={[0.2, 0.4, 0.34]}>
        <StrawHat />
      </group>
      <Rake />
    </group>
  );
}

/**
 * A keeper's straw hat, the wide cone kind, hung on a post by its cord.
 * From above it is a disc of rings round a point, which is what the
 * weave of one looks like.
 */
function StrawHat() {
  const geo = useBuilt(() => {
    const profile: [number, number][] = [[0.001, 0.13], [0.045, 0.112], [0.09, 0.086], [0.135, 0.058], [0.18, 0.03], [0.215, 0.008], [0.235, 0]];
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    const tone = [1.08, 0.86, 1, 0.84, 1, 0.8, 0.62];
    for (let i = 0; i < count; i++) colors.fill(tone[i % profile.length], i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  });
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial color="#e2d09a" vertexColors roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.135, 0]}>
        <sphereGeometry args={[0.022, 6, 5]} />
        <meshStandardMaterial color="#8a6a3c" roughness={0.9} />
      </mesh>
      <mesh position={[0.2, -0.1, 0.04]} rotation={[0, 0, 0.12]}>
        <cylinderGeometry args={[0.008, 0.008, 0.24, 4]} />
        <meshStandardMaterial color={ROPE} roughness={1} />
      </mesh>
    </group>
  );
}

/**
 * The rake that drew the lines in the gravel, left leaning on the
 * outside of the right-hand wall near the player's end: a long bamboo
 * handle, a wooden head and nine bamboo teeth lying on the moss.
 */
function Rake() {
  const items = useMemo(() => {
    const out: Placement[] = [];
    const foot: V3 = [3.34, GROUND + 0.035, 3.28];
    const top: V3 = [2.86, WH + 0.2, 3.72];
    out.push(strut(foot, top, 0.021, GOLD[1]));
    // The head lies square to the handle; the teeth point away from the wall.
    const hx = top[0] - foot[0];
    const hz = top[2] - foot[2];
    const hl = Math.hypot(hx, hz);
    const ax = -hz / hl;
    const az = hx / hl;
    out.push(strut([foot[0] - ax * 0.25, foot[1], foot[2] - az * 0.25], [foot[0] + ax * 0.25, foot[1], foot[2] + az * 0.25], 0.026, '#8a6a48'));
    for (let i = 0; i < 9; i++) {
      const k = ((i - 4) / 4) * 0.23;
      const bx = foot[0] + ax * k;
      const bz = foot[2] + az * k;
      out.push(strut([bx, foot[1], bz], [bx - (hx / hl) * 0.17, GROUND + 0.012, bz - (hz / hl) * 0.17], 0.011, '#d8c890'));
    }
    return out;
  }, []);
  return (
    <Instanced items={items}>
      <cylinderGeometry args={[1, 1, 1, 6]} />
      <meshStandardMaterial color="#ffffff" roughness={0.7} />
    </Instanced>
  );
}

/* ── the watchtowers ──────────────────────────────────────────────── */

/**
 * One watchtower, drawn at a far corner of the tray. It finds out which
 * corner it is on from where its parent stands, because the two are
 * not the same tower: the left one is the taller, with the day's
 * bamboo stacked on its deck; the right one has the ladder, and a
 * lantern under the eave.
 */
export function WatchtowerCorner({ theme }: { theme: ArenaTheme }) {
  const ref = useRef<THREE.Group>(null);
  const [left, setLeft] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return <group ref={ref}>{left !== null && <Watchtower theme={theme} left={left} />}</group>;
}

/**
 * A bamboo watchtower: four legs leaning in, crossed braces between
 * them, a deck of canes with a rail round it and a thatched roof in
 * three shaggy layers, each lighter than the one under it, bound at
 * the peak. From above it is the roof: a square of straw stepping up
 * to a knot, ragged along every edge.
 */
function Watchtower({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const stout = useBuilt(() => caneGeometry([0.24, 0.5, 0.76], 7, true));
  const out = left ? -1 : 1;
  const deck = left ? 0.5 : 0.38;
  const eave = deck + 0.36;
  const roof = useBuilt(
    () =>
      fuse([
        { g: new THREE.CylinderGeometry(0.3, 0.6, 0.2, 4), p: [0, eave + 0.1, 0], r: [0, Math.PI / 4, 0], c: THATCH[1], flat: true },
        { g: new THREE.CylinderGeometry(0.16, 0.44, 0.19, 4), p: [0, eave + 0.245, 0], r: [0, Math.PI / 4, 0], c: theme.tower.roof, flat: true },
        { g: new THREE.ConeGeometry(0.27, 0.22, 4), p: [0, eave + 0.43, 0], r: [0, Math.PI / 4, 0], c: THATCH[2], flat: true },
        { g: cyl(0.045, 0.06, 0.1, 6), p: [0, eave + 0.55, 0], c: THATCH[0] },
        { g: new THREE.TorusGeometry(0.058, 0.014, 5, 10), p: [0, eave + 0.53, 0], r: [Math.PI / 2, 0, 0], c: ROPE },
      ]),
    [eave, theme.tower.roof],
  );
  const { canes, rings, cords, straw } = useMemo(() => {
    const canes: Placement[] = [];
    const rings: Placement[] = [];
    const cords: Placement[] = [];
    const straw: Placement[] = [];
    const q = left ? 7 : 19;
    const green = (k: number) => CANE[Math.floor(jit(q, k) * CANE.length)];
    // Legs: standing on the wall's own corner, never outside it, up to the eave.
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      canes.push(strut([sx * 0.205, -0.02, sz * 0.205], [sx * 0.215, eave + 0.02, sz * 0.215], 0.04, theme.tower.body));
      rings.push({ position: [sx * 0.21, deck - 0.02, sz * 0.21], rotation: [Math.PI / 2, 0, 0], scale: 0.05, color: ROPE });
    }
    // Two bearers under the deck, their ends sticking out, and the deck across them.
    for (const z of [-0.23, 0.23]) canes.push(strut([-0.37, deck - 0.05, z], [0.37, deck - 0.05, z], 0.034, GOLD[1]));
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.088 + (jit(q + i, 1) - 0.5) * 0.01;
      const over = 0.31 + jit(q + i, 2) * 0.06;
      canes.push(strut([x, deck, -over], [x, deck, over], 0.04, i % 3 === 1 ? GOLD[0] : green(i + 3)));
    }
    // The rail, and the crossed braces on the two sides that face the board.
    for (const [a, b] of [[[-0.24, -0.24], [0.24, -0.24]], [[0.24, -0.24], [0.24, 0.24]], [[0.24, 0.24], [-0.24, 0.24]], [[-0.24, 0.24], [-0.24, -0.24]]] as const) {
      canes.push(strut([a[0], deck + 0.2, a[1]], [b[0], deck + 0.2, b[1]], 0.02, GOLD[2]));
    }
    for (const z of [0.21, -0.21]) {
      cords.push(strut([-0.2, 0.02, z], [0.2, deck - 0.1, z], 0.018, GOLD[1]));
      cords.push(strut([0.2, 0.02, z], [-0.2, deck - 0.1, z], 0.018, GOLD[1]));
    }
    cords.push(strut([-out * 0.21, 0.02, -0.2], [-out * 0.21, deck - 0.1, 0.2], 0.018, GOLD[1]));
    cords.push(strut([-out * 0.21, 0.02, 0.2], [-out * 0.21, deck - 0.1, -0.2], 0.018, GOLD[1]));
    // The thatch's ragged edges: loose ends of straw hanging off both eaves.
    for (const [half, y, n] of [[0.424, eave, 8], [0.311, eave + 0.15, 6]] as const) {
      for (let side = 0; side < 4; side++) {
        const a = (side * Math.PI) / 2;
        for (let i = 0; i < n; i++) {
          const k = q + side * 13 + i * 2.7 + half * 50;
          const along = ((i + 0.5) / n) * 2 - 1 + (jit(k, 1) - 0.5) * 0.12;
          const lx = along * half;
          const lz = half + 0.01;
          straw.push({
            position: [lx * Math.cos(a) + lz * Math.sin(a), y - 0.012 - jit(k, 2) * 0.02, -lx * Math.sin(a) + lz * Math.cos(a)],
            rotation: [0.62, a, 0],
            order: 'YXZ',
            scale: [0.07 + jit(k, 3) * 0.05, 0.016, 0.06 + jit(k, 4) * 0.07],
            color: THATCH[Math.floor(jit(k, 5) * 3)],
          });
        }
      }
    }
    if (left) {
      // The day's bamboo, stacked on the deck and sticking out under the eave toward the board.
      for (let i = 0; i < 6; i++) {
        const x = -0.15 + i * 0.058;
        canes.push(strut([x - 0.03, deck + 0.075 + (i % 2) * 0.05, -0.22], [x + (jit(q + i, 7) - 0.3) * 0.12, deck + 0.1 + (i % 2) * 0.05, 0.52 + jit(q + i, 8) * 0.2], 0.026, green(i)));
      }
    } else {
      // The ladder, down the outside to the moss.
      const footY = GROUND - WH;
      for (const z of [0.02, 0.24]) cords.push(strut([out * 0.72, footY, z], [out * 0.3, deck + 0.14, z], 0.022, GOLD[1]));
      for (let i = 1; i <= 8; i++) {
        const t = i / 9;
        const x = out * (0.72 - 0.42 * t);
        const y = footY + (deck + 0.14 - footY) * t;
        cords.push(strut([x, y, -0.01], [x, y, 0.27], 0.015, GOLD[0]));
      }
    }
    return { canes, rings, cords, straw };
  }, [left, out, deck, eave, theme.tower.body]);

  return (
    <group position={[0, WH, 0]} rotation={[0, left ? 0.13 : -0.2, 0]}>
      <Instanced items={canes}>
        <primitive object={stout} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.5} />
      </Instanced>
      <Instanced items={cords}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </Instanced>
      <Instanced items={rings}>
        <torusGeometry args={[1, 0.22, 5, 10]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </Instanced>
      <mesh geometry={roof}>
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
      <Instanced items={straw}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </Instanced>
      {!left && (
        <group position={[-0.36, eave - 0.13, 0.4]}>
          <mesh position={[0, 0.07, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.1, 4]} />
            <meshStandardMaterial color={ROPE} roughness={1} />
          </mesh>
          <mesh scale={[1, 1.2, 1]}>
            <sphereGeometry args={[0.062, 10, 8]} />
            <meshBasicMaterial color="#ffe9b0" />
          </mesh>
          <mesh position={[0, 0.07, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.02, 8]} />
            <meshStandardMaterial color={ROPE} roughness={0.8} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* ── the retreat's pavilion ───────────────────────────────────────── */

/**
 * A pavilion roof: four curved slopes that are steep at the peak and
 * run out nearly flat, each eave drawn in at the middle and its two
 * corners turned up. From above that is a square with hollow sides and
 * long corners, which is the one shape nobody takes for an umbrella.
 * Rows of tiles in two shades; pale ridge tiles down the four hips.
 */
function pavilionRoof(half: number, height: number, turnUp: number, tile: string, ridge: string): THREE.BufferGeometry {
  const across = 8;
  const down = 5;
  const pts: number[] = [];
  const cols: number[] = [];
  const a = new THREE.Color(tile);
  const b = new THREE.Color(tile).multiplyScalar(0.8);
  const pale = new THREE.Color(ridge);
  const tint = new THREE.Color();
  const point = (side: number, u: number, v: number): V3 => {
    const reach = half * v * (0.82 + 0.18 * u * u);
    const lx = u * half * v;
    const y = height * (1 - v) * (1 - v) + turnUp * v * v * u * u * u * u;
    const turn = (side * Math.PI) / 2;
    return [lx * Math.cos(turn) + reach * Math.sin(turn), y, -lx * Math.sin(turn) + reach * Math.cos(turn)];
  };
  const put = (side: number, u: number, v: number, row: number) => {
    pts.push(...point(side, u, v));
    tint.copy(row % 2 ? a : b);
    if (Math.abs(u) > 0.86) tint.copy(pale);
    cols.push(tint.r, tint.g, tint.b);
  };
  for (let side = 0; side < 4; side++) {
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        const u0 = (i / across) * 2 - 1;
        const u1 = ((i + 1) / across) * 2 - 1;
        const v0 = j / down;
        const v1 = (j + 1) / down;
        put(side, u0, v0, j); put(side, u0, v1, j); put(side, u1, v1, j);
        put(side, u0, v0, j); put(side, u1, v1, j); put(side, u1, v0, j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cols), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pts.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/**
 * The retreat's shelter: a tiny pavilion standing on the post, four
 * slim columns under a tiled roof with turned-up corners and a gold
 * ball on the peak. Small and low: it is one of the two things nearest
 * the camera.
 */
export function PandaPavilion({ theme }: { theme: ArenaTheme }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.2, 0.17, 0.05, 8), p: [0, 1.415, 0], c: theme.retreat.post },
      { g: pavilionRoof(0.43, 0.25, 0.085, theme.retreat.canopy, '#d9d2b0'), p: [0, 1.64, 0] },
      { g: ball(0.05, 10, 8), p: [0, 1.93, 0], c: '#d9b85a' },
      { g: cyl(0.02, 0.03, 0.05, 6), p: [0, 1.89, 0], c: '#d9b85a' },
    ];
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      parts.push({ g: cyl(0.02, 0.02, 0.24, 6), p: [x * 0.14, 1.55, z * 0.14], c: '#7d4a3c' });
    }
    return fuse(parts);
  }, [theme.retreat.post, theme.retreat.canopy]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.65} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── what stands round the clearing ───────────────────────────────── */

/**
 * A clump of bamboo: five to seven canes rising from one root, no two
 * the same height, leaning out from each other and away from the tray,
 * with fans of narrow leaves up the top half of each and a spray at the
 * tip, and a stump or two at its foot where canes have been cut for
 * the pandas. The whole clump stirs in the air, each one in its own
 * time.
 *
 * `lean` is which way is away from the board: -1 or 1 along x.
 */
export function clumpPlacements(seed: number, lean: number) {
  const canes: Placement[] = [];
  const leaves: Placement[] = [];
  const n = 6 + Math.floor(jit(seed, 1) * 3);
  for (let i = 0; i < n; i++) {
    const q = seed + i * 9.7;
    const a = jit(q, 2) * Math.PI * 2;
    const off = 0.03 + jit(q, 3) * 0.13;
    const foot: V3 = [Math.cos(a) * off, GROUND, Math.sin(a) * off];
    const tall = 1.35 + jit(q, 4) * 1.0;
    // Away from the tray, fanned out along the wall.
    const way = (jit(q, 5) - 0.5) * 2.5;
    const tip = 0.07 + jit(q, 6) * 0.2;
    const dx = lean * Math.cos(way) * tip;
    const dz = Math.sin(way) * tip;
    const top: V3 = [foot[0] + dx * tall, GROUND + tall, foot[2] + dz * tall];
    const tint = CANE[Math.floor(jit(q, 7) * CANE.length)];
    canes.push(strut(foot, top, 0.028 + jit(q, 8) * 0.016, tint));
    // Fans of leaves at four joints up the top half, and a spray at the tip.
    const fans = 4;
    for (let f = 0; f <= fans; f++) {
      const up = f === fans ? 1 : 0.5 + (f / fans) * 0.48 + (jit(q + f, 9) - 0.5) * 0.05;
      const at: V3 = [foot[0] + dx * tall * up, GROUND + tall * up, foot[2] + dz * tall * up];
      const count = f === fans ? 6 : 4 + Math.floor(jit(q + f, 10) * 2.4);
      const start = jit(q + f, 11) * 6;
      for (let k = 0; k < count; k++) {
        const s = q + f * 3.3 + k * 1.9;
        const size = 0.25 + jit(s, 12) * 0.2;
        leaves.push({
          position: at,
          // Lean it, then point it: out and a little down, or up and out at the tip.
          rotation: [(jit(s, 13) - 0.5) * 0.5, start + (k / count) * Math.PI * 2 + (jit(s, 14) - 0.5) * 0.5, f === fans ? 0.35 + jit(s, 15) * 0.5 : -0.1 + jit(s, 15) * 0.45],
          order: 'YXZ',
          scale: [size, size, size * (0.8 + jit(s, 16) * 0.5)],
          color: LEAF[Math.floor(jit(s, 17) * LEAF.length)],
        });
      }
    }
  }
  // Where canes have been cut for the pandas: stumps, pale on top.
  const cut = 1 + Math.floor(jit(seed, 20) * 2.4);
  for (let i = 0; i < cut; i++) {
    const a = jit(seed + i, 21) * 6.2;
    const d = 0.19 + jit(seed + i, 22) * 0.1;
    canes.push({
      position: [Math.cos(a) * d, GROUND, Math.sin(a) * d],
      rotation: [(jit(seed + i, 24) - 0.5) * 0.2, jit(seed + i, 26) * 6, (jit(seed + i, 25) - 0.5) * 0.2],
      scale: [0.04 + jit(seed + i, 27) * 0.012, 0.16 + jit(seed + i, 23) * 0.16, 0.04 + jit(seed + i, 27) * 0.012],
      color: i % 2 ? '#b9b468' : '#9aa85a',
    });
  }
  return { canes, leaves };
}

/** A clump of bamboo, drawn: what `clumpPlacements` works out, as two instanced meshes, swaying. */
export function BambooClump({ seed = 0, lean = 1 }: { seed?: number; lean?: number }) {
  const cane = useBuilt(() => caneGeometry([0.16, 0.34, 0.52, 0.69, 0.85], 5, false));
  const leaf = useBuilt(leafGeometry);
  const { canes, leaves } = useMemo(() => clumpPlacements(seed, lean), [seed, lean]);

  const sway = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = sway.current;
      if (!g) return;
      g.rotation.x = Math.sin(t * 0.62 + seed) * 0.022 + Math.sin(t * 1.7 + seed * 3) * 0.006;
      g.rotation.z = Math.sin(t * 0.47 + seed * 2.1) * 0.026;
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);

  return (
    <group ref={sway}>
      <Instanced items={canes}>
        <primitive object={cane} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.5} />
      </Instanced>
      <Instanced items={leaves}>
        <primitive object={leaf} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.8} side={THREE.DoubleSide} />
      </Instanced>
    </group>
  );
}

const STONE = ['#9ea39c', '#b9bab0', '#7f857f', '#cfcbbb', '#8e938a', '#5f6562'];

/**
 * Stones from the stream bed, worn smooth: one big one, the rest
 * settled against it, a couple strayed off. Half the heaps have three
 * balanced on top of the big one, largest at the bottom, because
 * somebody always does.
 */
export function RiverStones({ seed = 0 }: { seed?: number }) {
  const stones = useMemo(() => {
    const out: Placement[] = [];
    const turn = jit(seed, 1) * 6;
    /** A stone on the ground (sunk a third into it), or one resting at `rest` above it. Returns its top. */
    const put = (x: number, z: number, r: number, flat: number, k: number, rest?: number): number => {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const middle = rest === undefined ? r * flat * 0.62 : rest + r * flat;
      out.push({
        position: [x * c - z * s, GROUND + middle, x * s + z * c],
        rotation: [(jit(seed + k, 2) - 0.5) * (rest === undefined ? 0.25 : 0.1), jit(seed + k, 3) * 6, (jit(seed + k, 4) - 0.5) * (rest === undefined ? 0.25 : 0.1)],
        scale: [r, r * flat, r * (0.72 + jit(seed + k, 5) * 0.24)],
        color: STONE[Math.floor(jit(seed + k, 6) * STONE.length)],
      });
      return middle + r * flat;
    };
    const big = 0.2 + jit(seed, 7) * 0.05;
    let top = put(0, 0, big, 0.5, 0);
    put(big * 0.95, 0.1, 0.13, 0.55, 1);
    put(-0.06, big * 0.9, 0.11, 0.6, 2);
    put(-big * 0.8, -0.14, 0.085, 0.6, 3);
    put(big * 0.5, -big * 0.85, 0.07, 0.62, 4);
    put(big * 1.5, -0.12, 0.05, 0.66, 5);
    put(-0.2, big * 1.45, 0.045, 0.7, 6);
    if (jit(seed, 8) > 0.45) {
      // The balanced three, each a little off the middle of the one under it.
      [0.1, 0.074, 0.05].forEach((r, i) => {
        top = put((jit(seed + i, 9) - 0.5) * 0.03, (jit(seed + i, 10) - 0.5) * 0.03, r, 0.5, 7 + i, top - 0.012);
      });
    }
    return out;
  }, [seed]);
  return (
    <Instanced items={stones}>
      <sphereGeometry args={[1, 14, 10]} />
      <meshStandardMaterial color="#ffffff" roughness={0.42} />
    </Instanced>
  );
}

const PLANK = ['#a9825e', '#9a7350', '#b58e68', '#a07a56'];
const BRIDGE_WOOD = '#74503c';

/**
 * The small wooden bridge over the stream: a humped deck of planks laid
 * across two bearers, a post at each end and at the top of the hump on
 * both sides, and a handrail that follows the hump over. It is turned
 * to lie along the cub's path (pandaPlace.ts), and its deck is the
 * height that file says it is, because the cub rolls over it.
 */
export function Footbridge() {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const half = BRIDGE.length / 2;
    const top = (u: number) => 0.03 + BRIDGE.rise * (1 - u * u);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n) * 2 - 1;
      const slope = Math.atan((-2 * BRIDGE.rise * u) / half);
      parts.push({
        g: box(BRIDGE.length / n - 0.014, 0.045, BRIDGE.width - 0.1 + jit(i, 1) * 0.04),
        p: [u * half, top(u) - 0.022, (jit(i, 2) - 0.5) * 0.02],
        r: [0, (jit(i, 3) - 0.5) * 0.04, slope],
        c: PLANK[Math.floor(jit(i, 4) * PLANK.length)],
      });
    }
    // A ramp of earth and a flat stone at each end, down to the moss.
    for (const end of [-1, 1]) {
      parts.push({ g: box(0.3, 0.05, BRIDGE.width - 0.12), p: [end * (half + 0.11), GROUND / 2 - 0.01, 0], r: [0, 0, -end * 0.5], c: '#8a8f86' });
    }
    for (const side of [-1, 1]) {
      const z = side * (BRIDGE.width / 2 - 0.035);
      const posts = [-0.94, 0, 0.94];
      posts.forEach((u) => {
        const y = top(u);
        parts.push({ g: cyl(0.028, 0.032, 0.36 + (u === 0 ? 0.03 : 0), 7), p: [u * half, y + 0.13, z], c: BRIDGE_WOOD });
        parts.push({ g: ball(0.04, 8, 6), p: [u * half, y + 0.33 + (u === 0 ? 0.03 : 0), z], c: '#8a5f48' });
      });
      // The handrail, in two lengths over the hump.
      const rail = (u: number) => top(u) + 0.26 + (u === 0 ? 0.03 : 0);
      for (let k = 0; k < 2; k++) {
        const u0 = posts[k];
        const u1 = posts[k + 1];
        const dx = (u1 - u0) * half;
        const dy = rail(u1) - rail(u0);
        parts.push({
          g: cyl(0.022, 0.022, Math.hypot(dx, dy) + 0.06, 6),
          p: [((u0 + u1) / 2) * half, (rail(u0) + rail(u1)) / 2, z],
          r: [0, 0, Math.atan2(dy, dx) - Math.PI / 2],
          c: BRIDGE_WOOD,
        });
      }
    }
    return fuse(parts);
  });
  return (
    <group rotation={[0, BRIDGE.yaw, 0]}>
      <mesh geometry={geo}>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
    </group>
  );
}

/* ── the stream ───────────────────────────────────────────────────── */

/** The stream's water: pale green, brighter along its banks, with light streaks drawn out along the flow. */
function brookTexture(): THREE.Texture {
  return cachedTexture('pandagrove:brook', () => {
    const w = 32;
    const h = 64;
    const data = new Uint8Array(w * h * 4);
    const wave = (x: number, y: number, k: number) => {
      const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.7) * 43758.5453;
      return s - Math.floor(s);
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const across = Math.abs((x + 0.5) / w - 0.5) * 2;
        // Streaks: long along the flow, a few texels wide, wrapping top to bottom.
        const lane = Math.floor(x / 3);
        const phase = wave(lane, 0, 1) * h;
        const run = ((y + phase) % h) / h;
        const streak = wave(lane, 0, 2) > 0.45 ? Math.max(0, 1 - Math.abs(run - 0.5) * (5 + wave(lane, 0, 3) * 6)) : 0;
        const bank = Math.max(0, (across - 0.72) / 0.28);
        const lightness = Math.min(1, streak * 0.75 + bank * bank * 0.9);
        const i = (y * w + x) * 4;
        data[i] = Math.round(98 + (236 - 98) * lightness - (1 - across) * 14);
        data[i + 1] = Math.round(179 + (248 - 179) * lightness - (1 - across) * 10);
        data[i + 2] = Math.round(166 + (240 - 166) * lightness - (1 - across) * 6);
        data[i + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, w, h);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });
}

/**
 * The stream: it comes into view at the right-hand edge behind the
 * board, runs under the bridge and goes under the jail's platform, on
 * its way under the court (where the pit opens over it). A ribbon of
 * moving water lying in a bed of wet earth, smooth stones along both
 * banks. Flat on the ground; the water is one texture sliding along it.
 */
export function Brook() {
  const map = brookTexture();
  const { water, bed, stones } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(BROOK.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const steps = 44;
    const ribbon = (half: (t: number) => number, y: number) => {
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      const p = new THREE.Vector3();
      const d = new THREE.Vector3();
      let run = 0;
      let px = 0;
      let pz = 0;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        curve.getPoint(t, p);
        curve.getTangent(t, d);
        if (i) run += Math.hypot(p.x - px, p.z - pz);
        px = p.x;
        pz = p.z;
        const w = half(t);
        // Square to the flow, in the ground's own plane.
        const nx = d.z;
        const nz = -d.x;
        const nl = Math.hypot(nx, nz) || 1;
        pos.push(p.x - (nx / nl) * w, y, p.z - (nz / nl) * w, p.x + (nx / nl) * w, y, p.z + (nz / nl) * w);
        uv.push(0, run / 0.9, 1, run / 0.9);
        if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const wide = (t: number) => (BROOK_WIDTH / 2) * (1 + 0.16 * Math.sin(t * 11) + 0.08 * Math.sin(t * 23 + 1));
    const water = ribbon(wide, GROUND + 0.018);
    const bed = ribbon((t) => wide(t) + 0.09 + 0.03 * Math.sin(t * 17 + 2), GROUND + 0.008);
    // Stones along both banks, thicker on the outside of each bend.
    const stones: Placement[] = [];
    const p = new THREE.Vector3();
    const d = new THREE.Vector3();
    for (let i = 0; i < 46; i++) {
      const t = 0.03 + (i / 46) * 0.94 + (jit(i, 1) - 0.5) * 0.015;
      const side = i % 2 ? 1 : -1;
      curve.getPoint(t, p);
      curve.getTangent(t, d);
      // Not on the bridge's own ground: its ramps come down there.
      if (Math.hypot(p.x - BRIDGE.x, p.z - BRIDGE.z) < 0.42) continue;
      const nl = Math.hypot(d.z, d.x) || 1;
      const r = 0.045 + jit(i, 2) * 0.075;
      const off = wide(t) + r * 0.5 + jit(i, 3) * 0.05;
      stones.push({
        position: [p.x + (d.z / nl) * side * off, GROUND + r * 0.3, p.z - (d.x / nl) * side * off],
        rotation: [0, jit(i, 4) * 6, 0],
        scale: [r, r * 0.55, r * (0.7 + jit(i, 5) * 0.3)],
        color: STONE[Math.floor(jit(i, 6) * STONE.length)],
      });
    }
    return { water, bed, stones };
  }, []);
  useEffect(
    () => () => {
      water.dispose();
      bed.dispose();
    },
    [water, bed],
  );
  const tick = useMemo(
    () => (t: number) => {
      // Toward the platform, where it goes under.
      map.offset.y = -((t * 0.22) % 1);
    },
    [map],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <mesh geometry={bed}>
        <meshStandardMaterial color="#6f7a5c" roughness={1} />
      </mesh>
      <mesh geometry={water}>
        <meshStandardMaterial map={map} roughness={0.25} />
      </mesh>
      <Instanced items={stones}>
        <sphereGeometry args={[1, 10, 7]} />
        <meshStandardMaterial color="#ffffff" roughness={0.45} />
      </Instanced>
    </group>
  );
}
