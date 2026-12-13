import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TUNING } from '../game/tuning';
import { jit } from './bigtopPlace';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';

/*
  The Big Top's own pieces, Big Top & Boardwalk (built 13 Dec 2026): the
  ring kerb round the tray, painted cream with a navy star on every
  section and a row of bulbs along its outer edge; a striped podium with
  a drum on it on each far corner; the ringmaster's stand on the
  retreat's two posts; and what stands round the ring: tent poles with
  spotlights, juggling clubs set out on a cloth, big painted balls, a
  unicycle lying where it was left, a heap of hoops, star tubs and the
  popcorn cart. The acrobat, the juggler, the unicyclist and the
  ringmaster are the life's (circusLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a podium is a striped wheel with a drum head in the
  middle, a hoop is a ring, a ball is a wheel of painted panels, a club
  is laid down so that it is a club and not a dot.

  Everything that stands still is fused into one geometry per piece
  with its colours on the vertices, so a piece is one draw call. Placed
  from a hash of where it stands, never Math.random, so the board is
  the same every round.

  Colours: cream, a deep navy far darker than the Blue face, a deep
  raspberry well away from the Red and Purple faces, antique gold and a
  dusty teal. Nothing here is one of the six face colours.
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

export const NAVY = '#22305a';
export const CREAM = '#efe6cf';
export const RASP = '#a01e64';
export const GOLD = '#c9a23d';
export const TEAL = '#2f8f8a';
export const WOOD = '#8a6440';
export const DARK_WOOD = '#5b432e';
export const STEEL = '#b4bac4';
export const INK = '#26222e';
/** The cream the kerb is painted: a shade under the cloth's, so the wall top is not the brightest thing on the board. */
const PAINT_CREAM = '#e8dfc6';
/** What a lit bulb and a resting one look like. */
export const BULB_LIT = '#fff0b8';
export const BULB_DIM = '#b08a48';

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
export const cyl = (top: number, bottom: number, h: number, n = 10) => new THREE.CylinderGeometry(top, bottom, h, n);
export const cone = (r: number, h: number, n = 8) => new THREE.ConeGeometry(r, h, n);
export const ball = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
/** A ring lying flat on the origin's level. */
export const hoop = (r: number, tube: number, n = 24, m = 6) => {
  const g = new THREE.TorusGeometry(r, tube, m, n);
  g.rotateX(Math.PI / 2);
  return g;
};

const tmpColor = new THREE.Color();
/** A colour a shade lighter or darker, by a hash: no two boards are painted quite alike. */
export function tone(hex: string, seed: number, spread = 0.08): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

/** Paints every triangle of a geometry by where its middle is. Returns a non-indexed copy; the original is freed. */
export function paintByFace(g: THREE.BufferGeometry, pick: (x: number, y: number, z: number) => string): THREE.BufferGeometry {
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

/** Which of `n` wedges round the y axis a point is in. */
const wedge = (x: number, z: number, n: number) => Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * n + 1e-4) % n;

/**
 * A drum or a tub standing on the origin's level, painted in `n`
 * stripes of two colours by turns, each stripe two faces wide so the
 * edge between colours is a crisp line.
 */
export function striped(top: number, bottom: number, h: number, n: number, a: string, b: string, open = true): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(top, bottom, h, n * 2, 1, open);
  return paintByFace(g, (x, _y, z) => (wedge(x, z, n) % 2 === 0 ? a : b));
}

/** A flat disc, facing up, painted as a wheel of `n` wedges of two colours. */
export function wheel(r: number, n: number, a: string, b: string): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, n * 2);
  g.rotateX(-Math.PI / 2);
  return paintByFace(g, (x, _y, z) => (wedge(x, z, n) % 2 === 0 ? a : b));
}

/** A five-pointed star, flat, facing up, one point toward -z. */
export function star(r: number, inner = 0.42): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const k = i % 2 === 0 ? r : r * inner;
    if (i === 0) s.moveTo(Math.cos(a) * k, Math.sin(a) * k);
    else s.lineTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

const AIM = new THREE.Vector3();
const AIM_UP = new THREE.Vector3(0, 1, 0);
const AIM_Q = new THREE.Quaternion();
const AIM_E = new THREE.Euler();

/** A round bar from one point to another: a leg, a rope, a spoke. Used while building, never in a tick. */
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
 * A juggling club standing on the origin, 0.44 tall: a thin handle with
 * a knob, a gold band, a painted belly with a cream band round it and a
 * cream top.
 */
export function club(body: string): THREE.BufferGeometry {
  const profile: [number, number][] = [
    [0.001, 0], [0.028, 0.004], [0.03, 0.03], [0.017, 0.05], [0.017, 0.16], [0.03, 0.2], [0.052, 0.27], [0.056, 0.32], [0.046, 0.38],
    [0.028, 0.425], [0.001, 0.44],
  ];
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 10);
  return paintByFace(g, (_x, y) => (y < 0.045 ? GOLD : y < 0.16 ? CREAM : y < 0.2 ? GOLD : y < 0.27 ? body : y < 0.315 ? CREAM : y < 0.385 ? body : CREAM));
}

/** A big painted ball of radius `r` sitting on the origin's level: panels of two colours and a gold cap. */
export function paintedBall(r: number, a: string, b: string, panels = 6): Part[] {
  const g = paintByFace(new THREE.SphereGeometry(r, panels * 4, 12), (x, y, z) => (y > r * 0.93 ? GOLD : wedge(x, z, panels * 2) % 2 === 0 ? a : b));
  return [{ g, p: [0, r, 0] }];
}

function Fused({ geo, rough = 0.75, double = true }: { geo: THREE.BufferGeometry; rough?: number; double?: boolean }) {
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

/* ── the ring kerb ────────────────────────────────────────────────── */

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

/** How many sections of kerb a long wall and a short wall are made of. */
const SECTIONS_LONG = 12;
const SECTIONS_SHORT = 6;

/**
 * The ring kerb: padded sections laid end to end round the ring, each
 * painted cream with a navy star on its top, a raspberry band at every
 * joint and a gold bead along both edges. The same paint goes down both
 * faces: cream, a raspberry skirting along the foot and a navy star on
 * every other section.
 *
 * The boards on the inner faces stand half a centimetre proud of the
 * wall the dice bounce off, no more. Everything else is on the wall top
 * or outside it.
 */
export function kerbParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = Math.atan2(-run.tz, run.tx);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const n = run.long ? SECTIONS_LONG : SECTIONS_SHORT;
    const pl = (to - from) / n;
    for (let k = 0; k < n; k++) {
      const q = run.id * 100 + k * 7.3;
      const s0 = from + k * pl;
      const mid = s0 + pl / 2;
      // The section's padded top.
      parts.push({ g: box(pl - 0.07, 0.06, T + 0.008), p: on(run, mid, 0, WH + 0.03), r: [0, yaw, 0], c: tone(PAINT_CREAM, q, 0.035) });
      // A gold bead along each edge of it.
      for (const o of [-1, 1]) {
        parts.push({ g: box(pl - 0.07, 0.026, 0.04), p: on(run, mid, o * (T / 2 - 0.022), WH + 0.07), r: [0, yaw, 0], c: tone(GOLD, q + o, 0.06) });
      }
      // The star painted on it: navy, laid a hair proud so it never flickers against the cream.
      parts.push({ g: star(0.155), p: on(run, mid, 0, WH + 0.064), r: [0, yaw + (jit(q, 1) - 0.5) * 0.24, 0], c: tone(NAVY, q + 3, 0.1) });
      // The joint: a raspberry band right across, a finger higher than the pad.
      if (k > 0) parts.push({ g: box(0.075, 0.075, T + 0.012), p: on(run, s0, 0, WH + 0.0375), r: [0, yaw, 0], c: tone(RASP, q + 5, 0.07) });
      // Down both faces: cream, a raspberry skirting, and a star on every other section.
      for (const face of [-1, 1]) {
        const o = face * (T / 2 + 0.002);
        parts.push({ g: box(pl - 0.012, WH - 0.02, 0.008), p: on(run, mid, o, WH / 2), r: [0, yaw, 0], c: tone(PAINT_CREAM, q + face * 11, 0.035) });
        parts.push({ g: box(pl - 0.012, 0.3, 0.012), p: on(run, mid, o, 0.16), r: [0, yaw, 0], c: tone(RASP, q + face * 13, 0.06) });
        parts.push({ g: box(pl - 0.012, 0.03, 0.014), p: on(run, mid, o, 0.325), r: [0, yaw, 0], c: GOLD });
        if ((k + run.id) % 2 === 0) {
          const g = star(0.2);
          g.rotateX(Math.PI / 2);
          g.rotateY(Math.atan2(run.nx * face, run.nz * face));
          parts.push({ g, p: on(run, mid, o + face * 0.006, 0.86), c: tone(NAVY, q + 17, 0.1) });
        }
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). Their tops are painted cream inside a
  // gold edge with a raspberry star: flat, because these are right under the camera.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    parts.push({ g: box(0.7, 0.02, 0.7), p: [side * CX, top + 0.01, CZ], c: GOLD });
    parts.push({ g: box(0.62, 0.02, 0.62), p: [side * CX, top + 0.018, CZ], c: PAINT_CREAM });
    parts.push({ g: star(0.24), p: [side * CX, top + 0.031, CZ], r: [0, side * 0.2, 0], c: RASP });
  }
  // Bunting along the outside of the near wall, from corner post to corner post: a sagging string and a
  // little flag every hand's width, blown out toward the player so that each is a triangle from overhead.
  {
    const z = OUT_Z + 0.07;
    const sag = (x: number) => WH + 0.16 - 0.24 * (1 - (x / 2.3) * (x / 2.3));
    const pts = [-2.3, -1.5, -0.75, 0, 0.75, 1.5, 2.3];
    for (let i = 0; i + 1 < pts.length; i++) parts.push(rod([pts[i], sag(pts[i]), z], [pts[i + 1], sag(pts[i + 1]), z], 0.007, '#cdbf98', 0.007, 4));
    const hues = [RASP, PAINT_CREAM, NAVY, GOLD, PAINT_CREAM, TEAL, RASP, GOLD];
    for (let i = 0; i < 17; i++) {
      const x = -2.16 + i * 0.27 + (jit(i, 31) - 0.5) * 0.05;
      const s = new THREE.Shape();
      s.moveTo(-0.085, 0);
      s.lineTo(0.085, 0);
      s.lineTo(0, -0.21);
      const g = new THREE.ShapeGeometry(s);
      g.rotateX(-(0.85 + jit(i, 32) * 0.4));
      g.rotateY((jit(i, 33) - 0.5) * 0.5);
      parts.push({ g, p: [x, sag(x) - 0.004, z], c: hues[i % hues.length] });
    }
  }
  return parts;
}

/** Where the bulbs stand along the outer edge of the kerb, all the way round: three to a section. */
export function bulbSpots(): V3[] {
  const out: V3[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const from = run.long ? T : 0;
    const to = run.len - from;
    const n = (run.long ? SECTIONS_LONG : SECTIONS_SHORT) * 3;
    for (let k = 0; k < n; k++) out.push(on(run, from + ((k + 0.5) / n) * (to - from), T / 2 - 0.022, WH + 0.098));
  }
  return out;
}

/**
 * What lies on the tent floor round the ring: confetti, in drifts where
 * it has been swept against things, and a few paper stars. Flat, a
 * finger above the carpet. Soft colours, none of them a face colour.
 */
export function floorParts(): Part[] {
  const parts: Part[] = [];
  const hues = ['#f1e6c8', '#e2b8c8', '#9fd0c8', GOLD, '#c9b0dc', '#f3d98a'];
  const drifts: [number, number][] = [
    [-3.3, -3.6], [-3.5, 0.9], [-3.25, 3.9], [3.3, -4.0], [3.55, 0.2], [3.3, 2.4], [3.2, 4.4], [-2.0, -8.0], [0.2, -8.5], [2.2, -8.1],
    [-1.6, 5.62], [1.3, 5.7], [0.4, 7.3], [-4.1, -6.4], [4.2, -5.8], [2.5, 7.7], [-1.2, 7.6],
  ];
  drifts.forEach(([cx, cz], k) => {
    const count = 9 + Math.floor(jit(k, 1) * 7);
    for (let i = 0; i < count; i++) {
      const a = jit(k, i + 2) * Math.PI * 2;
      const d = Math.sqrt(jit(k, i + 40)) * 0.42;
      const size = 0.035 + jit(k, i + 22) * 0.025;
      parts.push({
        g: box(size, 0.004, size * (0.6 + jit(k, i + 60) * 0.5)),
        p: [cx + Math.cos(a) * d, GROUND + 0.012 + i * 0.0004, cz + Math.sin(a) * d * 0.8],
        r: [0, jit(k, i + 80) * 3, 0],
        c: hues[Math.floor(jit(k, i + 100) * hues.length)],
      });
    }
    if (k % 3 === 0) parts.push({ g: star(0.075), p: [cx + 0.2, GROUND + 0.02, cz - 0.12], r: [0, jit(k, 9) * 3, 0], c: k % 2 ? '#f3d98a' : '#f1e6c8' });
  });
  return parts;
}

/**
 * The kerb, what lies round it, and the bulbs along its outer edge. The
 * bulbs are two sets, every other one, and the two take turns to be
 * lit: a slow chase, once a second, so it is still a row of lights on
 * any one frame.
 */
export function RingKerb() {
  const geo = useBuilt(() => fuse([...kerbParts(), ...floorParts()]));
  const sets = useMemo(() => {
    const all = bulbSpots();
    return [all.filter((_p, i) => i % 2 === 0), all.filter((_p, i) => i % 2 === 1)];
  }, []);
  const matA = useRef<THREE.MeshBasicMaterial>(null);
  const matB = useRef<THREE.MeshBasicMaterial>(null);
  const tick = useMemo(() => {
    // The two colours are made once: a tick allocates nothing.
    const lit = new THREE.Color(BULB_LIT);
    const dim = new THREE.Color(BULB_DIM);
    return (t: number) => {
      const first = Math.floor(t * 0.9) % 2 === 0;
      matA.current?.color.copy(first ? lit : dim);
      matB.current?.color.copy(first ? dim : lit);
    };
  }, []);
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.7} />
      <Bulbs spots={sets[0]} mat={matA} />
      <Bulbs spots={sets[1]} mat={matB} />
    </group>
  );
}

function Bulbs({ spots, mat }: { spots: V3[]; mat: React.RefObject<THREE.MeshBasicMaterial | null> }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    spots.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
    mesh.instanceMatrix.needsUpdate = true;
  }, [spots]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} frustumCulled={false}>
      <sphereGeometry args={[0.044, 8, 6]} />
      <meshBasicMaterial ref={mat} color={BULB_LIT} toneMapped={false} />
    </instancedMesh>
  );
}

/* ── the podiums ──────────────────────────────────────────────────── */

/**
 * A circus tub: a low round stand wider at the foot than the top, its
 * side painted in stripes, a gold hoop round the top and the foot, and
 * the top itself painted as a wheel of the same two colours.
 */
function tubParts(top: number, foot: number, h: number, a: string, b: string, y0 = 0, stripes = 8): Part[] {
  return [
    { g: striped(top, foot, h, stripes, a, b), p: [0, y0 + h / 2, 0] },
    { g: wheel(top, stripes, b, a), p: [0, y0 + h, 0] },
    { g: hoop(top, 0.018, 28, 5), p: [0, y0 + h, 0], c: GOLD },
    { g: hoop(foot, 0.022, 28, 5), p: [0, y0 + 0.02, 0], c: GOLD },
  ];
}

/**
 * A drum standing on its foot: a painted shell, a gold hoop at the head
 * and the foot, cords zig-zagging between them, a cream skin, and two
 * sticks left lying across it.
 */
function drumParts(r: number, h: number, y0: number, shell: string, turn: number): Part[] {
  const parts: Part[] = [
    { g: cyl(r, r, h, 20), p: [0, y0 + h / 2, 0], c: shell },
    { g: cyl(r * 0.94, r * 0.94, 0.012, 20), p: [0, y0 + h + 0.004, 0], c: '#f6efdc' },
    { g: hoop(r, 0.017, 24, 5), p: [0, y0 + h, 0], c: GOLD },
    { g: hoop(r, 0.017, 24, 5), p: [0, y0 + 0.02, 0], c: GOLD },
  ];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 0.5) / n) * Math.PI * 2;
    const a2 = ((i + 1) / n) * Math.PI * 2;
    const R = r + 0.006;
    parts.push(rod([Math.cos(a0) * R, y0 + h - 0.02, Math.sin(a0) * R], [Math.cos(a1) * R, y0 + 0.04, Math.sin(a1) * R], 0.006, CREAM, 0.006, 4));
    parts.push(rod([Math.cos(a1) * R, y0 + 0.04, Math.sin(a1) * R], [Math.cos(a2) * R, y0 + h - 0.02, Math.sin(a2) * R], 0.006, CREAM, 0.006, 4));
  }
  // The sticks: one across the head, one propped on its rim.
  const top = y0 + h + 0.03;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  parts.push(rod([-c * r * 1.05, top, -s * r * 1.05], [c * r * 0.75, top, s * r * 0.75], 0.013, WOOD, 0.01, 6));
  parts.push({ g: ball(0.026, 8, 6), p: [c * r * 0.75, top, s * r * 0.75], c: tone(WOOD, 1, 0.1) });
  parts.push(rod([s * r * 1.1, top + 0.03, -c * r * 1.1], [-s * r * 0.5, top + 0.012, c * r * 0.5], 0.013, WOOD, 0.01, 6));
  parts.push({ g: ball(0.026, 8, 6), p: [-s * r * 0.5, top + 0.012, c * r * 0.5], c: tone(WOOD, 2, 0.1) });
  return parts;
}

/** The podium on a far corner of the kerb, a drum standing on it. The left one is raspberry first, the right navy first. */
export function DrumPodium({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <Podium theme={theme} left={left} />}</group>;
}

function Podium({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const a = left ? theme.tower.roof : NAVY;
  const b = theme.tower.body;
  const geo = useBuilt(() => {
    const parts: Part[] = [
      // The corner of the kerb, painted as the rest of it is.
      { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: PAINT_CREAM },
      { g: box(0.64, 0.3, 0.64), p: [0, 0.16, 0], c: RASP },
      { g: box(0.66, 0.05, 0.66), p: [0, WH + 0.025, 0], c: GOLD },
      ...tubParts(0.3, 0.37, 0.3, a, b, WH + 0.05, 8),
      ...drumParts(0.19, 0.2, WH + 0.35, left ? NAVY : RASP, left ? 0.5 : 2.5),
    ];
    return fuse(parts);
  }, [a, b, left]);
  return <Fused geo={geo} rough={0.65} />;
}

/* ── the ringmaster's stand ───────────────────────────────────────── */

/**
 * The ringmaster's stand, on each of the retreat's two posts: a round
 * striped stand seen from straight above, flat, because these two are
 * the things nearest the camera. His top hat and cane have been left on
 * the left one and his megaphone on the right.
 */
export function RingStand({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <Stand theme={theme} left={left} />}</group>;
}

/** How far in toward the board, and toward the player, the stand is set from its post, and its size. */
const STAND_IN = 0.3;
const STAND_FORE = 0.16;
const STAND_SIZE = 0.76;

function Stand({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const a = theme.retreat.canopy;
  const geo = useBuilt(() => {
    const parts: Part[] = tubParts(0.36, 0.4, 0.1, a, CREAM, 0, 8);
    const top = 0.1;
    if (left) {
      // The top hat, crown up, a raspberry band round it, and the cane laid beside it.
      parts.push({ g: cyl(0.19, 0.19, 0.016, 18), p: [-0.03, top + 0.012, 0.02], c: INK });
      parts.push({ g: cyl(0.115, 0.105, 0.17, 18), p: [-0.03, top + 0.1, 0.02], c: '#2f2a3a' });
      parts.push({ g: cyl(0.112, 0.11, 0.04, 18), p: [-0.03, top + 0.045, 0.02], c: RASP });
      parts.push({ g: cyl(0.1, 0.1, 0.006, 18), p: [-0.03, top + 0.187, 0.02], c: '#3a3446' });
      parts.push(rod([0.2, top + 0.02, -0.26], [0.27, top + 0.02, 0.24], 0.014, INK, 0.014, 6));
      parts.push({ g: ball(0.03, 8, 6), p: [0.2, top + 0.02, -0.26], c: GOLD });
    } else {
      // The megaphone, lying on its side, mouth toward the ring, and a whistle on its cord.
      const g = new THREE.CylinderGeometry(0.04, 0.15, 0.4, 16, 1, true);
      const horn = paintByFace(g, (_x, y2) => (y2 < -0.12 ? RASP : y2 > 0.12 ? GOLD : '#f6efdc'));
      parts.push({ g: horn, p: [0, top + 0.13, 0.02], r: [Math.PI / 2 - 0.12, 0, 0.35] });
      parts.push({ g: ball(0.03, 8, 6), p: [0.22, top + 0.03, 0.2], c: STEEL });
      parts.push(rod([0.22, top + 0.02, 0.2], [0.1, top + 0.012, 0.28], 0.006, RASP, 0.006, 4));
    }
    const stand = fuse(parts);
    // The retreat's posts stand at the very edge of what a phone shows, and anything lifted this high is
    // pushed further out still. So the stand is small, and is carried on a bracket in toward the board.
    const dx = left ? STAND_IN : -STAND_IN;
    stand.scale(STAND_SIZE, STAND_SIZE, STAND_SIZE);
    stand.translate(dx, 1.3, STAND_FORE);
    return fuse([
      { g: stand },
      rod([0, 1.18, 0], [dx, 1.3, STAND_FORE], 0.03, GOLD, 0.03, 6),
      { g: ball(0.085, 10, 8), p: [0, 1.42, 0], c: GOLD },
    ]);
  }, [a, left]);
  return <Fused geo={geo} rough={0.7} />;
}

/* ── what stands round the ring ───────────────────────────────────── */

/**
 * A tent pole: a painted mast on a round foot, guyed fore and aft, with
 * a spotlight clamped to it that points down into the ring. The plan
 * has the poles "going up into the dark"; the camera is overhead, so a
 * pole is short, and its lamp and its ropes are what say what it is.
 * `side` is which way is away from the board, along x.
 */
export function TentPole({ side, seed }: { side: number; seed: number }) {
  const geo = useBuilt(() => {
    const out = side || 1;
    const H = 1.9;
    const parts: Part[] = [
      { g: cyl(0.2, 0.24, 0.07, 16), p: [0, 0.035, 0], c: NAVY },
      { g: hoop(0.2, 0.016, 20, 5), p: [0, 0.07, 0], c: GOLD },
      { g: cyl(0.045, 0.055, H, 10), p: [0, H / 2, 0], c: tone(WOOD, seed, 0.1) },
      { g: ball(0.07, 10, 8), p: [0, H + 0.03, 0], c: GOLD },
    ];
    // Paint round the foot of it, raspberry and cream by turns.
    for (let i = 0; i < 5; i++) parts.push({ g: cyl(0.058, 0.06, 0.11, 10), p: [0, 0.13 + i * 0.11, 0], c: i % 2 ? PAINT_CREAM : RASP });
    // Two guy ropes, along the strip so that nothing sticks out into it, each to a peg.
    for (const dz of [-1, 1]) {
      parts.push(rod([0, 1.3, 0], [out * 0.05, 0, dz * 0.62], 0.008, '#d8cba6', 0.008, 4));
      parts.push({ g: cyl(0.016, 0.01, 0.1, 5), p: [out * 0.05, 0.04, dz * 0.62], r: [dz * 0.4, 0, 0], c: DARK_WOOD });
    }
    // The spotlight: a can on a bracket, its lens toward the ring and down.
    const lamp = (y: number, dz: number) => {
      const back: V3 = [-out * 0.08, y + 0.1, dz];
      const mouth: V3 = [-out * 0.26, y + 0.0, dz];
      parts.push(rod([0, y, 0], [-out * 0.12, y + 0.06, dz], 0.012, STEEL, 0.012, 5));
      parts.push(rod(back, mouth, 0.055, '#2c3148', 0.09, 12));
      parts.push(rod([mouth[0] + out * 0.012, mouth[1] + 0.007, dz], [mouth[0] - out * 0.01, mouth[1] - 0.006, dz], 0.098, GOLD, 0.098, 12));
      parts.push(rod([mouth[0] - out * 0.01, mouth[1] - 0.006, dz], [mouth[0] - out * 0.016, mouth[1] - 0.009, dz], 0.08, '#fff3c8', 0.08, 12));
    };
    lamp(1.5, 0.1);
    lamp(1.1, -0.12);
    return fuse(parts);
  }, [side, seed]);
  return <Fused geo={geo} rough={0.7} />;
}

/**
 * The juggler's clubs, set out on a round cloth: three laid in a fan,
 * one standing, and three balls. Laid down because a club standing on
 * its end is a dot from overhead.
 */
export function JugglingPins({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.3, 0.3, 0.012, 20), p: [0, 0.006, 0], c: tone(NAVY, seed, 0.08) },
      { g: hoop(0.3, 0.014, 24, 5), p: [0, 0.012, 0], c: GOLD },
      { g: star(0.11), p: [0.02, 0.014, 0.16], r: [0, seed, 0], c: GOLD },
    ];
    const bodies = [RASP, TEAL, RASP];
    for (let i = 0; i < 3; i++) {
      const g = club(bodies[i]);
      g.translate(0, -0.2, 0);
      g.rotateX(Math.PI / 2);
      g.rotateY(-0.75 + i * 0.75 + (jit(seed, i) - 0.5) * 0.2);
      parts.push({ g, p: [-0.04 + i * 0.03, 0.07, -0.05 + (i - 1) * 0.02] });
    }
    parts.push({ g: club(TEAL), p: [0.19, 0.012, -0.14] });
    for (const [x, z, c] of [[-0.16, 0.19, GOLD], [-0.06, 0.24, '#f1e6c8'], [0.18, 0.1, RASP]] as const) parts.push({ g: ball(0.05, 10, 8), p: [x, 0.06, z], c });
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.55} />;
}

/** Two of the big balls: a large one in painted panels on a ring stand, and a small one beside it along the strip. */
export function CircusBall({ color = RASP, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const fore = jit(seed, 1) > 0.5 ? 1 : -1;
    const parts: Part[] = [
      { g: hoop(0.17, 0.022, 20, 5), p: [0, 0.022, 0], c: GOLD },
      ...paintedBall(0.27, color, CREAM, 5).map((p) => ({ ...p, p: [0, 0.3, 0] as V3, r: [0.25, seed, 0.2] as V3 })),
      ...paintedBall(0.13, color === NAVY ? RASP : NAVY, '#f1e6c8', 4).map((p) => ({ ...p, p: [0.05, 0.13, fore * 0.4] as V3, r: [0.5, seed * 2, -0.3] as V3 })),
    ];
    return fuse(parts);
  }, [color, seed]);
  return <Fused geo={geo} rough={0.4} />;
}

/**
 * The unicycle, lying where it was left: the wheel flat on the carpet
 * with its spokes and cranks, the fork, the seat post and the saddle
 * propped on a folded cloth. Lying down because a wheel standing up is
 * a line from overhead.
 */
export function Unicycle({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const y = 0.05;
    const turn = (jit(seed, 2) - 0.5) * 0.5;
    const parts: Part[] = [
      { g: hoop(0.23, 0.03, 28, 6), p: [0, y, -0.2], c: INK },
      { g: hoop(0.195, 0.012, 28, 5), p: [0, y + 0.01, -0.2], c: STEEL },
      { g: cyl(0.04, 0.04, 0.07, 10), p: [0, y + 0.02, -0.2], c: RASP },
    ];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      parts.push(rod([0, y + 0.02, -0.2], [Math.cos(a) * 0.195, y + 0.012, -0.2 + Math.sin(a) * 0.195], 0.005, STEEL, 0.005, 4));
    }
    // The crank and its pedal, on the upper side.
    parts.push(rod([0, y + 0.06, -0.2], [0.1, y + 0.06, -0.27], 0.011, STEEL, 0.011, 5));
    parts.push({ g: box(0.09, 0.02, 0.05), p: [0.12, y + 0.075, -0.285], r: [0, 0.6, 0], c: '#3a3446' });
    // The fork, up over the tyre, the post, and the saddle.
    parts.push(rod([0, y + 0.055, -0.2], [0, y + 0.07, 0.1], 0.014, STEEL, 0.014, 6));
    parts.push(rod([0, y + 0.07, 0.1], [0, y + 0.1, 0.5], 0.016, STEEL, 0.016, 6));
    parts.push({ g: ball(0.1, 12, 8), p: [0, y + 0.12, 0.56], s: [0.75, 0.42, 1.25], c: RASP });
    parts.push({ g: ball(0.04, 8, 6), p: [0, y + 0.13, 0.69], s: [1, 0.6, 1], c: GOLD });
    parts.push({ g: box(0.24, 0.05, 0.2), p: [0.01, 0.035, 0.52], r: [0, 0.3, 0], c: '#d9c7dc' });
    const g = fuse(parts);
    g.rotateY(turn);
    return g;
  }, [seed]);
  return <Fused geo={geo} rough={0.5} />;
}

/** A hoop painted in bands of two colours, lying flat. */
function bandedHoop(r: number, a: string, b: string, bands: number): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, 0.024, 6, bands * 4);
  g.rotateX(Math.PI / 2);
  return paintByFace(g, (x, _y, z) => (wedge(x, z, bands * 2) % 2 === 0 ? a : b));
}

/** A heap of hoops left on the carpet, lying over one another: rings, which is all a hoop is from overhead. */
export function HoopStack({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const spec: [number, number, number, string, string][] = [
      [0.02, -0.2, 0.27, RASP, CREAM],
      [-0.03, 0.1, 0.24, TEAL, '#f1e6c8'],
      [0.04, 0.32, 0.2, GOLD, NAVY],
      [-0.01, -0.02, 0.15, NAVY, CREAM],
    ];
    const parts: Part[] = spec.map(([x, z, r, a, b], i) => ({
      g: bandedHoop(r, a, b, 6),
      p: [x + (jit(seed, i) - 0.5) * 0.04, 0.03 + i * 0.034, z],
      r: [(jit(seed, i + 4) - 0.5) * 0.16, jit(seed, i + 8) * 3, (jit(seed, i + 12) - 0.5) * 0.16],
    }));
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.45} />;
}

/** A star tub: the low round stand the acts climb on, striped, a star painted on its top. */
export function StarTub({ color = NAVY, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: striped(0.22, 0.29, 0.3, 8, color, CREAM), p: [0, 0.15, 0] },
      { g: cyl(0.22, 0.22, 0.012, 20), p: [0, 0.3, 0], c: '#f1e6c8' },
      { g: star(0.17), p: [0, 0.312, 0], r: [0, seed, 0], c: color },
      { g: hoop(0.22, 0.018, 24, 5), p: [0, 0.3, 0], c: GOLD },
      { g: hoop(0.29, 0.02, 24, 5), p: [0, 0.02, 0], c: GOLD },
    ];
    return fuse(parts);
  }, [color, seed]);
  return <Fused geo={geo} rough={0.6} />;
}

/**
 * The popcorn cart: a painted barrow under a striped awning, a wheel
 * each side and a handle, cartons of popcorn set out on its shelf
 * toward the camera and a little spilled on the carpet.
 */
export function PopcornCart({ side }: { side: number }) {
  const geo = useBuilt(() => {
    const out = side || 1;
    const parts: Part[] = [
      { g: box(0.56, 0.3, 0.36), p: [0, 0.34, 0], c: RASP },
      { g: box(0.4, 0.16, 0.012), p: [0, 0.36, 0.187], c: '#f1e6c8' },
      { g: star(0.06), p: [0, 0.36, 0.196], r: [Math.PI / 2, 0, 0], c: GOLD },
      { g: box(0.6, 0.03, 0.4), p: [0, 0.5, 0], c: GOLD },
      // The shelf, toward the camera, and what is on it.
      { g: box(0.56, 0.025, 0.16), p: [0, 0.5, 0.27], c: WOOD },
    ];
    // Wheels, a handle to push it by, and a leg.
    for (const s of [-1, 1]) {
      const g = new THREE.TorusGeometry(0.15, 0.022, 6, 16);
      g.rotateY(Math.PI / 2);
      parts.push({ g, p: [s * 0.31, 0.17, -0.02], c: INK });
      parts.push({ g: cyl(0.03, 0.03, 0.03, 8), p: [s * 0.31, 0.17, -0.02], r: [0, 0, Math.PI / 2], c: GOLD });
    }
    parts.push(rod([out * 0.28, 0.44, -0.12], [out * 0.52, 0.56, -0.12], 0.014, DARK_WOOD));
    parts.push(rod([out * 0.28, 0.44, 0.12], [out * 0.52, 0.56, 0.12], 0.014, DARK_WOOD));
    parts.push(rod([out * 0.52, 0.56, -0.14], [out * 0.52, 0.56, 0.14], 0.016, DARK_WOOD));
    // The awning: seven strips of cloth over a low hoop, raspberry and cream by turns, a gold scallop along the front.
    for (const [x, z] of [[-0.27, -0.17], [0.27, -0.17], [-0.27, 0.17], [0.27, 0.17]] as const) parts.push(rod([x, 0.5, z], [x, 0.9, z], 0.012, STEEL));
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3;
      parts.push({ g: box(0.098, 0.022, 0.5), p: [u * 0.297, 0.95 - u * u * 0.07, 0], r: [0, 0, -u * 0.22], c: i % 2 ? '#f1e6c8' : RASP });
      parts.push({ g: cone(0.05, 0.07, 4), p: [u * 0.297, 0.91 - u * u * 0.07, 0.25], r: [Math.PI, 0, 0], s: [1, 1, 0.3], c: GOLD, flat: true });
    }
    // Cartons of popcorn on the shelf: striped, heaped.
    for (let i = 0; i < 3; i++) {
      const x = -0.18 + i * 0.18;
      parts.push({ g: striped(0.055, 0.04, 0.12, 4, RASP, '#f6efdc', false), p: [x, 0.573, 0.28], r: [0, i, 0] });
      for (let k = 0; k < 5; k++) {
        parts.push({ g: ball(0.026, 6, 5), p: [x + (jit(i, k) - 0.5) * 0.07, 0.64 + jit(i, k + 9) * 0.03, 0.28 + (jit(i, k + 5) - 0.5) * 0.07], c: k % 2 ? '#f8ecc0' : '#fff6da', flat: true });
      }
    }
    // And some of it on the carpet in front.
    for (let k = 0; k < 9; k++) {
      parts.push({ g: ball(0.022, 6, 5), p: [(jit(k, 21) - 0.5) * 0.6, 0.02, 0.42 + jit(k, 22) * 0.2], c: k % 2 ? '#f8ecc0' : '#fff6da', flat: true });
    }
    return fuse(parts);
  }, [side]);
  return <Fused geo={geo} rough={0.7} />;
}
