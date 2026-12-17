import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TUNING } from '../game/tuning';
import { jit } from './joustPlace';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';

/*
  The Jousting Field's own pieces, Season 4 of the pass, Shield & Scale
  (built 11 to 13 Dec 2026): the painted fence round the tray with the
  knights' shields leaned on it, the striped tent on each far corner,
  the royal viewing stand on the retreat's two posts and its little
  crowd, and what stands round the ground: pavilions, banners, hay
  bales, the rack of lances and the castle on its hill. The knights and
  the herald are the life's (joustLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first. A tent from above is a striped wheel with a gold hub; a
  fence is its painted top, a rail down the middle and a gold cap on
  every post; a shield is leaned back far enough to show its face; a
  flag is flown half lying over so that it is a triangle and not a
  line.

  Everything that stands still is fused into one geometry per piece
  with its colours on the vertices, so a piece is one draw call. Placed
  from a hash of where it stands, never Math.random, so the board is
  the same every round.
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

export const NAVY = '#26345f';
export const CREAM = '#efe6cf';
export const GOLD = '#c9a23d';
export const WOOD = '#8a6440';
export const DARK_WOOD = '#5b432e';
export const STEEL = '#aab2bd';
export const MAROON = '#8c3a44';
export const FOREST = '#3f6b4a';
/** The cream the fence is painted: a shade under the cloth's, so the wall top is not the brightest thing on the board. */
const PAINT_CREAM = '#e6dcc2';
const HAY = ['#e3c56f', '#d6b45e', '#c9a24c', '#ecd58a'];
const STONE = ['#d3ccbc', '#c6bfae', '#ddd7c8', '#bab3a2'];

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
    if (flat || !out.getAttribute('normal')) out.computeVertexNormals();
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
export const cone = (r: number, h: number, n = 8) => new THREE.ConeGeometry(r, h, n);
export const ball = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);

const tmpColor = new THREE.Color();
/** A colour a shade lighter or darker, by a hash: no two boards are painted quite alike. */
export function tone(hex: string, seed: number, spread = 0.1): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

/** Paints every triangle of a geometry by where its middle is. Returns a non-indexed copy; the original is freed. */
function paintByFace(g: THREE.BufferGeometry, pick: (x: number, y: number, z: number) => string): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  const pos = out.getAttribute('position');
  const hue = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    c.set(pick(x, y, z));
    for (let k = 0; k < 3; k++) c.toArray(hue, (i + k) * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(hue, 3));
  return out;
}

/**
 * Tent cloth: a cone or drum standing on the origin's level, in `n`
 * stripes of two colours by turns, each stripe two faces wide so the
 * edge between colours is a crisp line.
 */
export function striped(top: number, bottom: number, h: number, n: number, a: string, b: string, open = true): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(top, bottom, h, n * 2, 1, open);
  return paintByFace(g, (x, _y, z) => {
    const turn = (Math.atan2(z, x) + Math.PI) / (Math.PI * 2);
    return Math.floor(turn * n + 1e-4) % 2 === 0 ? a : b;
  });
}

const AIM = new THREE.Vector3();
const AIM_UP = new THREE.Vector3(0, 1, 0);
const AIM_Q = new THREE.Quaternion();
const AIM_E = new THREE.Euler();

/** A round bar from one point to another: a leg, a rail, a lance, a rope. Used while building, never in a tick. */
export function rod(from: V3, to: V3, r0: number, c: string, r1 = r0, n = 6): Part {
  AIM.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = AIM.length() || 1e-6;
  AIM_Q.setFromUnitVectors(AIM_UP, AIM.divideScalar(len));
  AIM_E.setFromQuaternion(AIM_Q);
  return {
    g: new THREE.CylinderGeometry(r1, r0, len, n),
    p: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    r: [AIM_E.x, AIM_E.y, AIM_E.z],
    c,
  };
}

/**
 * A tilting lance from its butt to its tip: painted in bands of two
 * colours, a flared guard in front of the grip, and the blunt three-
 * pointed head a joust is run with, in brass. Nothing sharp.
 */
export function lance(from: V3, to: V3, a: string, b: string, r = 0.022): Part[] {
  const parts: Part[] = [];
  const at = (t: number): V3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands;
    const t1 = (i + 1) / bands;
    parts.push(rod(at(t0), at(t1), r * (1.25 - t0 * 0.5), i % 2 ? b : a, r * (1.25 - t1 * 0.5)));
  }
  parts.push(rod(at(0.2), at(0.26), r * 3.2, GOLD, r * 1.1, 10));
  parts.push({ g: ball(r * 1.5, 8, 6), p: at(1), c: GOLD });
  return parts;
}

/** The outline of a knight's shield, flat top and a point at the foot, one unit wide and 1.2 tall, facing +z. */
const HEATER: readonly (readonly [number, number])[] = [
  [-0.5, 0.6], [0.5, 0.6], [0.5, 0], [0.43, -0.27], [0.25, -0.49], [0, -0.6], [-0.25, -0.49], [-0.43, -0.27], [-0.5, 0],
];
function poly(points: readonly (readonly [number, number])[], z: number, k = 1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x * k, y * k) : s.moveTo(x * k, y * k)));
  const g = new THREE.ShapeGeometry(s);
  g.translate(0, 0, z);
  return g;
}

export type Blazon = 'quarter' | 'pale' | 'fess' | 'boss';

/**
 * A shield one unit wide: a brass rim, a painted field, and one plain
 * charge on it. `quarter` is four squares of two colours, `pale` is
 * split down the middle, `fess` has a band across, `boss` a brass stud.
 */
export function shield(blazon: Blazon, a: string, b: string): THREE.BufferGeometry {
  const parts: Part[] = [
    { g: poly(HEATER, -0.03, 1), c: DARK_WOOD },
    { g: poly(HEATER, 0, 1), c: GOLD },
    { g: poly(HEATER, 0.012, 0.86), c: a },
  ];
  const k = 0.86;
  const z = 0.02;
  if (blazon === 'quarter') {
    parts.push({ g: poly([[-0.5, 0.6], [0, 0.6], [0, 0], [-0.5, 0]], z, k), c: b });
    parts.push({ g: poly([[0, 0], [0.5, 0], [0.43, -0.27], [0.25, -0.49], [0, -0.6]], z, k), c: b });
  } else if (blazon === 'pale') {
    parts.push({ g: poly([[0, 0.6], [0.5, 0.6], [0.5, 0], [0.43, -0.27], [0.25, -0.49], [0, -0.6]], z, k), c: b });
  } else if (blazon === 'fess') {
    parts.push({ g: poly([[-0.5, 0.28], [0.5, 0.28], [0.5, -0.02], [-0.5, -0.02]], z, k), c: b });
  } else {
    parts.push({ g: cyl(0.16, 0.2, 0.05, 10), p: [0, 0.08, 0.04], r: [Math.PI / 2, 0, 0], c: b });
    parts.push({ g: ball(0.09, 8, 6), p: [0, 0.08, 0.07], c: GOLD });
  }
  return fuse(parts);
}

/** A triangular flag flying along +x from the origin, rippled, its tip a second colour. */
function flagGeometry(len: number, h: number, color: string, tip: string): THREE.BufferGeometry {
  const n = 7;
  const pts: number[] = [];
  const cols: number[] = [];
  const ca = new THREE.Color(color);
  const cb = new THREE.Color(tip);
  const put = (t: number, side: number) => {
    const half = (h / 2) * (1 - t * 0.92);
    pts.push(t * len, side * half - t * t * h * 0.25, Math.sin(t * 5.2) * 0.05 * len * (0.25 + t));
    const c = t > 0.74 ? cb : ca;
    cols.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    put(a, -1); put(b, -1); put(a, 1);
    put(a, 1); put(b, -1); put(b, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cols), 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A pennant on the top of a pole, stirring in the wind. It flies half
 * lying over, because the camera is overhead and an upright flag is a
 * line from there. The wind is from the left of the ground and a
 * little toward the far end, the same for every flag on it.
 */
export function Pennant({ at, len = 0.4, h = 0.2, color = NAVY, tip = GOLD, phase = 0 }: {
  at: V3;
  len?: number;
  h?: number;
  color?: string;
  tip?: string;
  phase?: number;
}) {
  const geo = useBuilt(() => flagGeometry(len, h, color, tip), [len, h, color, tip]);
  const ref = useRef<THREE.Group>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = ref.current;
      if (!g) return;
      g.rotation.y = 0.32 + 0.3 * Math.sin(t * 1.7 + phase) + 0.1 * Math.sin(t * 3.3 + phase * 2.1);
      g.rotation.z = 0.06 * Math.sin(t * 2.3 + phase);
    },
    [phase],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref} position={at}>
      <mesh geometry={geo} rotation={[-1.0, 0, 0]}>
        <meshStandardMaterial vertexColors roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Fused({ geo, rough = 0.75, double = false }: { geo: THREE.BufferGeometry; rough?: number; double?: boolean }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={double ? THREE.DoubleSide : THREE.FrontSide} />
    </mesh>
  );
}

/** Which side of the board a piece has been put on, read from the group it is mounted in. */
function useLeft(): [React.RefObject<THREE.Group | null>, boolean | null] {
  const ref = useRef<THREE.Group | null>(null);
  const [left, setLeft] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return [ref, left];
}

/* ── the fence ────────────────────────────────────────────────────── */

/**
 * The four walls, along the middle of the wall top. The long walls own
 * the corners; the short ones fill between the long walls' inner faces.
 * `n` points out of the tray, `t` along the wall.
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

const on = (run: Run, s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];

/**
 * The shields leaned on the fence, by wall: how far along, which
 * blazon, and its two colours. Set out by hand; the two long walls do
 * not match, and no two shields are alike.
 */
const SHIELDS: readonly (readonly [number, number, Blazon, string, string])[] = [
  [0, 1.9, 'quarter', MAROON, CREAM],
  [0, 4.05, 'fess', FOREST, CREAM],
  [0, 6.2, 'boss', NAVY, CREAM],
  [0, 8.75, 'pale', GOLD, NAVY],
  [1, 1.45, 'pale', CREAM, MAROON],
  [1, 3.2, 'boss', FOREST, GOLD],
  [1, 6.45, 'quarter', NAVY, GOLD],
  [1, 8.3, 'fess', MAROON, CREAM],
];

/**
 * The lists: a fence of painted boards, cream and navy a panel at a
 * time. Seen from above each panel is three planks laid along the wall
 * top, no two the same shade; a stout post stands at every joint with a
 * brass cap, two rails run from post to post, and the same paint goes
 * down both faces in upright boards. Knights have leaned their shields
 * against the rail on the outside.
 *
 * The boards on the inner faces stand half a centimetre proud of the
 * wall the dice bounce off, no more. Everything else is on the wall top
 * or outside it.
 */
export function fenceParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = Math.atan2(-run.tz, run.tx);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const n = run.long ? 11 : 6;
    const pl = (to - from) / n;
    for (let k = 0; k < n; k++) {
      const q = run.id * 100 + k * 7.3;
      const s0 = from + k * pl;
      const mid = s0 + pl / 2;
      const paint = (k + (run.id === 1 ? 1 : 0)) % 2 === 0 ? PAINT_CREAM : NAVY;
      // Three planks along the top.
      for (let i = 0; i < 3; i++) {
        const o = (i - 1) * 0.172;
        parts.push({
          g: box(pl - 0.02 - jit(q, i) * 0.012, 0.03, 0.166),
          p: on(run, mid, o, WH + 0.016 + jit(q, i + 5) * 0.004),
          r: [0, yaw, 0],
          c: tone(paint, q + i * 1.7, paint === NAVY ? 0.14 : 0.05),
        });
      }
      // Upright boards down the inside, four to a panel.
      for (let i = 0; i < 4; i++) {
        const top = WH - jit(q, i + 20) * 0.02;
        parts.push({
          g: box(pl / 4 - 0.012, top - 0.04, 0.012),
          p: on(run, s0 + (i + 0.5) * (pl / 4), -(T / 2 + 0.001), (top + 0.04) / 2),
          r: [0, yaw, 0],
          c: tone(paint, q + i * 2.9 + 40, paint === NAVY ? 0.16 : 0.06),
        });
      }
      // And one board's width of the same paint down the outside.
      parts.push({ g: box(pl - 0.02, WH - 0.02, 0.012), p: on(run, mid, T / 2 + 0.002, WH / 2), r: [0, yaw, 0], c: tone(paint, q + 60, 0.08) });
      // The rails from post to post.
      parts.push({ g: box(pl - 0.09, 0.045, 0.05), p: on(run, mid, 0, WH + 0.21), r: [0, yaw, 0], c: tone(WOOD, q + 70, 0.12) });
      parts.push({ g: box(pl - 0.09, 0.04, 0.045), p: on(run, mid, 0, WH + 0.1), r: [0, yaw, 0], c: tone(DARK_WOOD, q + 80, 0.12) });
      // The post at the joint, and its cap.
      if (k > 0) {
        const lean = (jit(q, 9) - 0.5) * 0.05;
        parts.push({ g: box(0.115, 0.3, 0.115), p: on(run, s0, 0, WH + 0.15), r: [lean, yaw, lean * 0.6], c: tone(DARK_WOOD, q + 90, 0.14) });
        parts.push({ g: cone(0.1, 0.075, 4), p: on(run, s0, 0, WH + 0.335), r: [0, yaw + Math.PI / 4, 0], c: GOLD, flat: true });
      }
    }
  }
  // The shields, leaned back against the rail so their faces look up.
  for (const [id, s, blazon, a, b] of SHIELDS) {
    const run = RUNS[id];
    const g = shield(blazon, a, b);
    g.scale(0.4, 0.4, 0.4);
    g.rotateZ((jit(s, 4) - 0.5) * 0.3);
    g.rotateX(-1.0);
    g.rotateY(run.nx > 0 ? Math.PI / 2 : -Math.PI / 2);
    parts.push({ g, p: on(run, s, 0.16, WH + 0.17) });
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). Their tops are painted in quarters,
  // with a low brass stud in the middle: flat, because these are right under the camera.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    for (const [qx, qz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const navy = (qx * qz > 0) === (side > 0);
      parts.push({
        g: box(0.345, 0.022, 0.345),
        p: [side * CX + qx * 0.176, top + 0.011, CZ + qz * 0.176],
        c: tone(navy ? NAVY : PAINT_CREAM, side * 9 + qx * 3 + qz, navy ? 0.12 : 0.04),
      });
    }
    parts.push({ g: cyl(0.06, 0.085, 0.03, 8), p: [side * CX, top + 0.035, CZ], c: GOLD, flat: true });
  }
  // Bunting along the outside of the near wall, from corner post to corner post: a sagging string and a
  // little flag every hand's width, blown out toward the player so that each is a triangle from overhead.
  {
    const z = OUT_Z + 0.07;
    const sag = (x: number) => WH + 0.16 - 0.24 * (1 - (x / 2.3) * (x / 2.3));
    const pts = [-2.3, -1.5, -0.75, 0, 0.75, 1.5, 2.3];
    for (let i = 0; i + 1 < pts.length; i++) parts.push(rod([pts[i], sag(pts[i]), z], [pts[i + 1], sag(pts[i + 1]), z], 0.007, '#cdbf98', 0.007, 4));
    const hues = [NAVY, PAINT_CREAM, GOLD, MAROON, PAINT_CREAM, NAVY, GOLD, FOREST];
    for (let i = 0; i < 17; i++) {
      const x = -2.16 + i * 0.27 + (jit(i, 31) - 0.5) * 0.05;
      const g = poly([[-0.085, 0], [0.085, 0], [0, -0.21]], 0);
      g.rotateX(-(0.85 + jit(i, 32) * 0.4));
      g.rotateY((jit(i, 33) - 0.5) * 0.5);
      parts.push({ g, p: [x, sag(x) - 0.004, z], c: hues[i % hues.length] });
    }
  }
  // A lance left lying along the top of the far wall, outside the rail.
  parts.push(...lance(on(RUNS[2], 0.9, 0.17, WH + 0.06), on(RUNS[2], 2.75, 0.15, WH + 0.06), MAROON, CREAM, 0.02));
  return parts;
}

/**
 * What grows in the grass round the ground: daisies in clumps, a white
 * wheel with a yellow middle each. Flat, a finger above the ground.
 * (The meadow's own picture is too coarse for a daisy: painted there
 * they came out as white squares.)
 */
export function groundParts(): Part[] {
  const parts: Part[] = [];
  // Daisies: clumps of three to six, between the things that stand in the strips and beyond the far end.
  const clumps: [number, number][] = [
    [-3.3, -3.1], [-3.15, 1.9], [3.25, -2.5], [3.2, 1.75], [3.3, 4.1], [-3.3, 4.3], [-2.2, -8.1], [0.1, -8.6], [2.3, -8.2],
    [-1.7, 5.6], [1.2, 5.7], [0.3, 7.2], [-4.2, -6.2], [4.3, -5.6], [3.6, -9.3], [-2.9, -9.6], [2.4, 7.6],
  ];
  clumps.forEach(([cx, cz], k) => {
    const count = 3 + Math.floor(jit(k, 1) * 4);
    for (let i = 0; i < count; i++) {
      const x = cx + (jit(k, i + 2) - 0.5) * 0.5;
      const z = cz + (jit(k, i + 12) - 0.5) * 0.5;
      const r = 0.032 + jit(k, i + 22) * 0.016;
      parts.push({ g: cyl(r, r, 0.008, 7), p: [x, GROUND + 0.012, z], r: [0, jit(k, i) * 3, 0], c: '#f4f1e4', flat: true });
      parts.push({ g: cyl(r * 0.42, r * 0.42, 0.012, 6), p: [x, GROUND + 0.014, z], c: '#e0b84a' });
    }
  });
  return parts;
}

export function ListsFence() {
  const geo = useBuilt(() => fuse([...fenceParts(), ...groundParts()]));
  return <Fused geo={geo} rough={0.7} double />;
}

/* ── the tents ────────────────────────────────────────────────────── */

/**
 * A round tournament tent: a striped wall, a striped roof coming to a
 * point, a scalloped brass-yellow edge where they meet, and a pole with
 * a ball on it. From above it is a striped wheel.
 */
function tentParts(r: number, wall: number, roof: number, a: string, b: string, y0 = 0, stripes = 8): Part[] {
  const parts: Part[] = [
    { g: striped(r, r * 0.96, wall, stripes, a, b), p: [0, y0 + wall / 2, 0] },
    { g: striped(0.02, r * 1.2, roof, stripes, b, a), p: [0, y0 + wall + roof / 2 - 0.02, 0] },
    { g: cyl(0.016, 0.016, 0.3, 5), p: [0, y0 + wall + roof + 0.12, 0], c: DARK_WOOD },
    { g: ball(0.045, 8, 6), p: [0, y0 + wall + roof + 0.01, 0], c: GOLD },
  ];
  // The scalloped edge: a tongue of cloth hanging at every stripe.
  for (let i = 0; i < stripes * 2; i++) {
    const ang = ((i + 0.5) / (stripes * 2)) * Math.PI * 2;
    parts.push({
      g: cone(r * 0.17, 0.1, 4),
      p: [Math.cos(ang) * r * 1.17, y0 + wall - 0.055, Math.sin(ang) * r * 1.17],
      r: [Math.PI, -ang, 0],
      s: [1, 1, 0.3],
      c: GOLD,
      flat: true,
    });
  }
  parts.push({ g: new THREE.TorusGeometry(r * 1.19, 0.014, 5, 20), p: [0, y0 + wall - 0.01, 0], r: [Math.PI / 2, 0, 0], c: GOLD });
  return parts;
}

/** The tent on a far corner of the fence, standing on a boarded deck. The left one is navy first, the right cream first. */
export function TentCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <CornerTent theme={theme} left={left} />}</group>;
}

function CornerTent({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const a = left ? theme.tower.roof : theme.tower.body;
  const b = left ? theme.tower.body : theme.tower.roof;
  const geo = useBuilt(() => {
    const parts: Part[] = [
      // The corner of the wall, boarded over, and a brass ball on each corner of the deck.
      { g: box(0.66, 0.06, 0.66), p: [0, WH + 0.03, 0], c: WOOD },
      { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: DARK_WOOD },
      ...tentParts(0.33, 0.3, 0.42, a, b, WH + 0.06, 8),
    ];
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      parts.push({ g: ball(0.04, 8, 6), p: [x * 0.3, WH + 0.09, z * 0.3], c: GOLD });
    }
    return fuse(parts);
  }, [a, b]);
  return (
    <group>
      <Fused geo={geo} double />
      <Pennant at={[0, WH + 0.06 + 0.3 + 0.42 + 0.24, 0]} len={0.46} h={0.2} color={left ? MAROON : NAVY} tip={GOLD} phase={left ? 0.4 : 2.1} />
    </group>
  );
}

/**
 * A pavilion standing beside the ground: a smaller tent of the same
 * make, its door flap tied back on the side away from the fence, two
 * guy ropes pegged down fore and aft, and a pennant.
 */
export function Pavilion({ color = NAVY, side }: { color?: string; side: number }) {
  const cream = color.toLowerCase() === CREAM;
  const a = cream ? CREAM : color;
  const b = cream ? GOLD : CREAM;
  const geo = useBuilt(() => {
    const parts: Part[] = tentParts(0.3, 0.42, 0.44, a, b, 0, 6);
    const out = side || 1;
    // The door: a dark opening with the flap folded back beside it.
    parts.push({ g: box(0.03, 0.34, 0.2), p: [out * 0.295, 0.17, 0], c: '#2a2433' });
    parts.push({ g: box(0.03, 0.3, 0.07), p: [out * 0.31, 0.17, 0.13], r: [0, out * 0.5, 0], c: tone(a, 3, 0.1) });
    for (const dz of [-1, 1]) {
      parts.push(rod([0, 0.42, dz * 0.33], [0, 0, dz * 0.62], 0.007, '#cdbf98'));
      parts.push({ g: cyl(0.014, 0.01, 0.1, 5), p: [0, 0.04, dz * 0.62], r: [dz * 0.4, 0, 0], c: DARK_WOOD });
    }
    return fuse(parts);
  }, [a, b, side]);
  return (
    <group>
      <Fused geo={geo} double />
      <Pennant at={[0, 1.1, 0]} len={0.36} h={0.16} color={cream ? NAVY : GOLD} tip={cream ? GOLD : NAVY} phase={side * 1.3 + (cream ? 1 : 0)} />
    </group>
  );
}

/* ── the royal viewing stand ──────────────────────────────────────── */

/** Who is watching: the colour of the gown, the hair or hood, and what is on the head. */
const CROWD: readonly (readonly [string, string, 'crown' | 'hennin' | 'hood' | 'cap'])[] = [
  [MAROON, '#6e4a2e', 'crown'],
  ['#5a6ea8', '#d9b46a', 'hennin'],
  [FOREST, '#3a2c22', 'cap'],
  ['#7a5a8c', '#8a5a3a', 'hood'],
  ['#b0703c', '#2e2622', 'cap'],
  [NAVY, '#c9a06a', 'hennin'],
  ['#a8843a', '#5a3a26', 'hood'],
  ['#6a7f5a', '#d6c3a0', 'crown'],
];
const SKIN = ['#f0cba8', '#c99a72', '#e2b48c', '#8f6248'];

function spectator(i: number): THREE.BufferGeometry {
  const [gown, hair, hat] = CROWD[i % CROWD.length];
  const parts: Part[] = [
    { g: cyl(0.045, 0.075, 0.15, 8), p: [0, 0.075, 0], c: gown },
    { g: ball(0.06, 10, 8), p: [0, 0.2, 0], c: SKIN[i % SKIN.length] },
    // Two arms up, as far as a cheer goes.
    rod([-0.05, 0.12, 0], [-0.105, 0.22, -0.03], 0.016, gown),
    rod([0.05, 0.12, 0], [0.105, 0.22, -0.03], 0.016, gown),
  ];
  if (hat === 'crown') {
    parts.push({ g: new THREE.CylinderGeometry(0.052, 0.044, 0.045, 6, 1, true), p: [0, 0.262, 0], c: GOLD, flat: true });
    parts.push({ g: ball(0.047, 8, 5), p: [0, 0.245, 0], s: [1, 0.5, 1], c: hair });
  } else if (hat === 'hennin') {
    parts.push({ g: cone(0.045, 0.16, 8), p: [0, 0.31, 0.02], r: [0.35, 0, 0], c: CREAM });
    parts.push({ g: ball(0.05, 8, 5), p: [0, 0.235, 0.015], s: [1, 0.6, 1], c: hair });
  } else if (hat === 'hood') {
    parts.push({ g: ball(0.066, 10, 7), p: [0, 0.21, 0.014], c: gown });
    parts.push({ g: cone(0.03, 0.09, 6), p: [0, 0.26, 0.06], r: [1.0, 0, 0], c: gown });
  } else {
    parts.push({ g: ball(0.062, 10, 6), p: [0, 0.225, 0.01], s: [1, 0.62, 1], c: hair });
    parts.push({ g: cyl(0.05, 0.062, 0.03, 8), p: [0, 0.262, 0], c: i % 2 ? MAROON : FOREST });
  }
  return fuse(parts);
}

/** Up to a cheer and back, 0..1, a little later for each seat along the row: a wave, once every eleven seconds. */
export function cheer(t: number, seat: number): number {
  const u = (((t + seat * 0.22) % 11) + 11) % 11;
  if (u > 2.4) return 0;
  return Math.abs(Math.sin(u * 3.927)) * (1 - u / 2.4);
}

/**
 * The royal viewing stand, on each of the retreat's two posts: a
 * boarded deck with a cloth in the tournament's colours hung over its
 * rail, a strip of striped awning along the back, and four people in
 * a row who jump up and cheer in a wave every so often. (The plan has
 * them bob when a die lands; scenery is told nothing about the dice,
 * so they cheer on a clock.) Small and low, and mostly open to the
 * sky: these are the two things nearest the camera.
 */
export function ViewingStand({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <Stand theme={theme} left={left} />}</group>;
}

function Stand({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const r = theme.retreat;
  const Y = 1.4;
  /** How far the stand is set toward the board from its post: a phone's frame ends just outside the post. */
  const IN = 0.3;
  /** And a little toward the player, so its deck clears the cap of the fence's corner post. */
  const FWD = 0.13;
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    // The deck: four boards, front to back.
    for (let i = 0; i < 4; i++) {
      parts.push({ g: box(0.68 - jit(i, left ? 1 : 2) * 0.03, 0.04, 0.112), p: [0, Y + 0.02, -0.18 + i * 0.12], c: tone(WOOD, i + (left ? 0 : 9), 0.14) });
    }
    // Two braces down to the post.
    for (const s of [-1, 1]) parts.push(rod([s * 0.28, Y, 0], [left ? -IN : IN, Y - 0.5, -FWD], 0.02, r.post));
    // The rail on the side of the ground, and the cloth over it: quartered, with a brass edge.
    parts.push({ g: box(0.7, 0.03, 0.035), p: [0, Y + 0.15, -0.235], c: DARK_WOOD });
    for (const s of [-1, 1]) parts.push({ g: box(0.03, 0.14, 0.03), p: [s * 0.335, Y + 0.08, -0.235], c: DARK_WOOD });
    for (let i = 0; i < 4; i++) {
      const navy = (i + (left ? 0 : 1)) % 2 === 0;
      parts.push({ g: box(0.165, 0.012, 0.11), p: [-0.25 + i * 0.167, Y + 0.168, -0.262], r: [-0.5, 0, 0], c: navy ? r.canopy : CREAM });
      parts.push({ g: box(0.165, 0.2, 0.012), p: [-0.25 + i * 0.167, Y + 0.06, -0.3], c: navy ? CREAM : r.canopy });
    }
    parts.push({ g: box(0.668, 0.02, 0.014), p: [0, Y - 0.04, -0.302], c: GOLD });
    // The awning: a narrow strip along the back on two poles, striped across.
    for (const s of [-1, 1]) {
      parts.push(rod([s * 0.32, Y, 0.22], [s * 0.32, Y + 0.46, 0.22], 0.014, DARK_WOOD));
      parts.push({ g: ball(0.028, 8, 6), p: [s * 0.32, Y + 0.48, 0.22], c: GOLD });
    }
    for (let i = 0; i < 6; i++) {
      parts.push({ g: box(0.115, 0.014, 0.2), p: [-0.2875 + i * 0.115, Y + 0.44, 0.19], r: [0.3, 0, 0], c: i % 2 ? CREAM : r.canopy });
    }
    return fuse(parts);
  }, [left, r.post, r.canopy, IN, FWD]);

  const seats = [0, 1, 2, 3];
  // The four are one geometry each so that each can jump on its own.
  const each = useMemo(() => seats.map((i) => spectator(i + (left ? 0 : 4))), [left]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => each.forEach((g) => g.dispose()), [each]);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const tick = useMemo(
    () => (t: number) => {
      for (let i = 0; i < 4; i++) {
        const m = refs.current[i];
        if (!m) continue;
        const up = cheer(t + (left ? 0 : 5.5), i);
        m.position.y = Y + 0.04 + up * 0.09;
        m.rotation.z = Math.sin(t * 0.7 + i * 1.9) * 0.05;
      }
    },
    [left],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[left ? IN : -IN, 0, FWD]}>
      <Fused geo={geo} />
      {seats.map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m;
          }}
          geometry={each[i]}
          position={[-0.225 + i * 0.15 + (jit(i, left ? 3 : 4) - 0.5) * 0.025, Y + 0.04, -0.06 + (i % 2) * 0.07]}
          rotation={[0, Math.PI + (jit(i, 7) - 0.5) * 0.5, 0]}
        >
          <meshStandardMaterial vertexColors roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/* ── what stands round the ground ─────────────────────────────────── */

/**
 * A rack of lances: two trestles, and four lances laid across them
 * with their butts on the grass and their heads in the air, each
 * painted in its owner's colours. A helm hangs on the end of one
 * trestle.
 */
export function LanceRack({ side, seed }: { side: number; seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const bars: [number, number][] = [[0.34, 0.3], [-0.3, 0.66]];
    for (const [z, y] of bars) {
      for (const s of [-1, 1]) {
        parts.push(rod([s * 0.27, 0, z + 0.1], [s * 0.2, y + 0.05, z], 0.022, tone(DARK_WOOD, z + s, 0.12)));
        parts.push(rod([s * 0.27, 0, z - 0.1], [s * 0.2, y + 0.05, z], 0.022, tone(DARK_WOOD, z - s, 0.12)));
      }
      parts.push(rod([-0.28, y, z], [0.28, y, z], 0.024, WOOD));
    }
    const colors: [string, string][] = [[NAVY, CREAM], [MAROON, CREAM], [GOLD, NAVY], [FOREST, CREAM]];
    colors.forEach(([a, b], i) => {
      const x = -0.18 + i * 0.12 + (jit(seed, i) - 0.5) * 0.03;
      const slide = (jit(seed, i + 9) - 0.5) * 0.14;
      parts.push(...lance([x, 0.03, 0.62 + slide], [x + (jit(seed, i + 4) - 0.5) * 0.05, 0.95, -0.66 + slide], a, b, 0.02));
    });
    // The helm on the trestle's end, away from the fence.
    const hx = side * 0.3;
    parts.push({ g: cyl(0.062, 0.07, 0.1, 10), p: [hx, 0.36, 0.34], c: STEEL });
    parts.push({ g: ball(0.062, 10, 6), p: [hx, 0.41, 0.34], s: [1, 0.6, 1], c: STEEL });
    parts.push({ g: ball(0.03, 8, 6), p: [hx, 0.47, 0.32], s: [0.7, 1.5, 1.4], c: MAROON });
    return fuse(parts);
  }, [side, seed]);
  return <Fused geo={geo} rough={0.6} />;
}

/**
 * A banner on a pole: a long cloth with a forked foot, hung from a
 * crossbar and blown out toward the camera so that its face shows, a
 * brass diamond on it and a cream stripe down each edge. It swings.
 */
export function TourneyBanner({ color = NAVY, seed }: { color?: string; side: number; seed: number }) {
  const cream = color.toLowerCase() === CREAM;
  const field = cream ? CREAM : color;
  const edge = cream ? MAROON : CREAM;
  const pole = useBuilt(() => {
    return fuse([
      { g: cyl(0.022, 0.03, 1.5, 6), p: [0, 0.75, 0], c: DARK_WOOD },
      { g: cyl(0.016, 0.016, 0.44, 6), p: [0, 1.4, 0.03], r: [0, 0, Math.PI / 2], c: DARK_WOOD },
      { g: ball(0.045, 8, 6), p: [0, 1.52, 0], c: GOLD },
      { g: ball(0.024, 6, 5), p: [-0.23, 1.4, 0.03], c: GOLD },
      { g: ball(0.024, 6, 5), p: [0.23, 1.4, 0.03], c: GOLD },
      { g: cyl(0.07, 0.085, 0.05, 8), p: [0, 0.025, 0], c: WOOD },
    ]);
  });
  const cloth = useBuilt(() => {
    const w = 0.19;
    const L = 0.78;
    return fuse([
      { g: poly([[-w, 0], [w, 0], [w, -L], [0, -L + 0.17], [-w, -L]], 0), c: field },
      { g: poly([[-w, 0], [-w + 0.05, 0], [-w + 0.05, -L + 0.045], [-w, -L]], 0.004), c: edge },
      { g: poly([[w - 0.05, 0], [w, 0], [w, -L], [w - 0.05, -L + 0.045]], 0.004), c: edge },
      { g: poly([[0, -0.15], [0.085, -0.3], [0, -0.45], [-0.085, -0.3]], 0.006), c: GOLD },
      { g: box(w * 2 + 0.02, 0.035, 0.012), p: [0, -0.01, 0], c: GOLD },
    ]);
  }, [field, edge]);
  const ref = useRef<THREE.Mesh>(null);
  const tick = useMemo(
    () => (t: number) => {
      const m = ref.current;
      if (m) m.rotation.x = -(0.72 + 0.16 * Math.sin(t * 1.3 + seed) + 0.05 * Math.sin(t * 2.9 + seed * 1.7));
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={pole} />
      <mesh ref={ref} geometry={cloth} position={[0, 1.4, 0.05]}>
        <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** One hay bale, lying along z: packed straw, two strings round it, wisps coming out at the ends. */
function baleParts(p: V3, yaw: number, seed: number, L = 0.5): Part[] {
  const g = fuse([
    { g: box(0.27, 0.22, L), c: HAY[Math.floor(jit(seed, 1) * HAY.length)] },
    { g: box(0.24, 0.225, L * 0.96), p: [0, 0.004, 0], c: HAY[Math.floor(jit(seed, 2) * HAY.length)] },
    { g: box(0.276, 0.226, 0.016), p: [0, 0, -L * 0.22], c: '#8a6a34' },
    { g: box(0.276, 0.226, 0.016), p: [0, 0, L * 0.24], c: '#8a6a34' },
    ...[0, 1, 2, 3, 4, 5].map(
      (i): Part => ({
        g: box(0.012, 0.01, 0.15 + jit(seed, i + 3) * 0.1),
        p: [(jit(seed, i + 10) - 0.5) * 0.22, 0.116, (jit(seed, i + 20) - 0.5) * L * 0.8],
        r: [0, (jit(seed, i + 30) - 0.5) * 1.2, 0],
        c: HAY[(i + 3) % HAY.length],
      }),
    ),
  ]);
  return [{ g, p, r: [0, yaw, 0] }];
}

/**
 * Hay bales, stacked the way somebody in a hurry stacks them: two on
 * the grass end to end and not quite in line, a third across the top,
 * loose hay round the foot, and whatever was put down on them (a
 * shield, a bucket) by whoever was last here.
 */
export function BaleStack({ side, seed }: { side: number; seed: number }) {
  const geo = useBuilt(() => {
    const out = side || 1;
    const parts: Part[] = [
      ...baleParts([-out * 0.03, 0.11, -0.27], 0.06 + (jit(seed, 1) - 0.5) * 0.2, seed),
      ...baleParts([out * 0.02, 0.11, 0.27], -0.08 + (jit(seed, 2) - 0.5) * 0.2, seed + 1),
      ...baleParts([0, 0.33, -0.05 + (jit(seed, 3) - 0.5) * 0.2], 0.35 + jit(seed, 4) * 0.5, seed + 2, 0.46),
    ];
    for (let i = 0; i < 9; i++) {
      parts.push({
        g: box(0.012, 0.008, 0.2),
        p: [(jit(seed, i + 40) - 0.5) * 0.5, 0.006, (jit(seed, i + 50) - 0.5) * 1.1],
        r: [0, jit(seed, i + 60) * 3, 0],
        c: HAY[i % HAY.length],
      });
    }
    if (jit(seed, 70) > 0.5) {
      // A shield left on the top bale.
      const g = shield('pale', MAROON, CREAM);
      g.scale(0.27, 0.27, 0.27);
      g.rotateX(-Math.PI / 2 + 0.12);
      g.rotateY(0.8);
      parts.push({ g, p: [0.02, 0.47, 0.0] });
    } else {
      // A pail on the near bale.
      parts.push({ g: cyl(0.07, 0.055, 0.11, 10), p: [out * 0.03, 0.275, 0.3], c: '#9a7448' });
      parts.push({ g: cyl(0.06, 0.06, 0.01, 10), p: [out * 0.03, 0.326, 0.3], c: '#6ba7d2' });
      parts.push({ g: new THREE.TorusGeometry(0.068, 0.008, 5, 12), p: [out * 0.03, 0.32, 0.3], r: [Math.PI / 2, 0, 0], c: '#4a4f58' });
    }
    return fuse(parts);
  }, [side, seed]);
  return <Fused geo={geo} rough={0.95} double />;
}

/**
 * The castle on the hill. The plan puts it "on the hill behind", and
 * behind the board is the top edge of the screen, so it is a small
 * castle on a small hill in the corner beside the jail, where all of it
 * is in the picture: a square of wall with a round tower at each
 * corner under a blue slate cone, a keep in the middle with a flag, a
 * gate with its drawbridge down and a path winding off the hill.
 */
export function HillCastle({ side }: { side: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const hill = paintByFace(new THREE.SphereGeometry(0.56, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), (x, y, z) =>
      tone(y > 0.3 ? '#8fbd68' : '#78a955', x * 7 + z * 13 + y * 5, 0.07),
    );
    parts.push({ g: hill, s: [1, 0.5, 1] });
    const Y = 0.25;
    const H = 0.25;
    const W = 0.24;
    const slate = '#4d5f8f';
    // The curtain wall, and the teeth along the top of it.
    for (const [x, z, rot] of [[0, -W, 0], [0, W, 0], [-W, 0, Math.PI / 2], [W, 0, Math.PI / 2]] as const) {
      parts.push({ g: box(W * 2, 0.17, 0.05), p: [x, Y + 0.085, z], r: [0, rot, 0], c: STONE[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)] });
      for (let i = 0; i < 4; i++) {
        const o = -0.15 + i * 0.1;
        parts.push({ g: box(0.05, 0.04, 0.055), p: [x + (rot ? 0 : o), Y + 0.19, z + (rot ? o : 0)], r: [0, rot, 0], c: STONE[(i + 1) % 4] });
      }
    }
    // The courtyard.
    parts.push({ g: box(W * 2, 0.02, W * 2), p: [0, Y + 0.03, 0], c: '#b5a98c' });
    // Four towers, each a little different in height, with slate cones.
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
      const h = H + jit(i, 5) * 0.07;
      parts.push({ g: cyl(0.075, 0.085, h, 10), p: [sx * W, Y + h / 2, sz * W], c: STONE[i % 4] });
      parts.push({ g: cyl(0.092, 0.08, 0.03, 10), p: [sx * W, Y + h, sz * W], c: STONE[(i + 2) % 4] });
      parts.push({ g: cone(0.105, 0.17, 10), p: [sx * W, Y + h + 0.1, sz * W], c: tone(slate, i, 0.1) });
      parts.push({ g: ball(0.018, 6, 5), p: [sx * W, Y + h + 0.19, sz * W], c: GOLD });
    });
    // The keep.
    parts.push({ g: box(0.19, 0.36, 0.19), p: [0.01, Y + 0.18, -0.02], c: STONE[2] });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      parts.push({ g: box(0.06, 0.045, 0.06), p: [0.01 + x * 0.07, Y + 0.38, -0.02 + z * 0.07], c: STONE[0] });
    }
    parts.push({ g: box(0.035, 0.07, 0.01), p: [0.01, Y + 0.24, 0.078], c: '#3a3340' });
    parts.push({ g: cyl(0.008, 0.008, 0.22, 5), p: [0.01, Y + 0.47, -0.02], c: DARK_WOOD });
    // The gate, toward the camera, its drawbridge down, and the path off the hill.
    parts.push({ g: box(0.11, 0.12, 0.02), p: [0, Y + 0.06, W + 0.022], c: '#3a2c22' });
    parts.push({ g: box(0.1, 0.012, 0.13), p: [0, Y + 0.008, W + 0.1], r: [0.25, 0, 0], c: WOOD });
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      parts.push({
        g: ball(0.05, 8, 5),
        p: [side * -0.12 * Math.sin(t * 3) * t - 0.01, Y - 0.03 - t * t * 0.21, W + 0.17 + t * 0.19],
        s: [1.1, 0.25, 1],
        c: '#cdb98c',
      });
    }
    // Two bushes on the slope.
    parts.push({ g: ball(0.07, 8, 6), p: [side * 0.4, 0.14, -0.2], c: '#5f9549', flat: true });
    parts.push({ g: ball(0.055, 8, 6), p: [-side * 0.42, 0.12, 0.16], c: '#6ea457', flat: true });
    return fuse(parts);
  }, [side]);
  return (
    <group>
      <Fused geo={geo} rough={0.85} double />
      <Pennant at={[0.01, 0.25 + 0.57, -0.02]} len={0.2} h={0.1} color={MAROON} tip={GOLD} phase={3.3} />
    </group>
  );
}
