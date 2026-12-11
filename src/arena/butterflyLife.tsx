import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RETREAT_POOL } from '../game/stations';
import { butterflyPerches, Perch } from './butterflyhouseBoard';
import { Instanced, Placement } from './Instanced';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import { ARENA_THEMES } from './themeData';

/**
 * The Butterfly House's life, Season 5 of the pass, Wind & Wings (built
 * 11 Dec 2026): butterflies of many colours fluttering from flower to
 * flower and sitting on them with their wings slowly opening and
 * closing; a gardener in a straw hat walking the strips with a watering
 * can, stopping at each bed to water it; the light of the roof panes
 * lying on the ground in slanted bands that drift; and, at the
 * retreat, a small fountain bubbling beside a bench.
 *
 * NOTHING IS EVER OVER THE TRAY. Every butterfly keeps to one side of
 * the board: its flowers are all beyond the left wall, or all beyond
 * the right, or all behind the far wall, or all in front of the near
 * one, and a straight flight between two places on the same side of a
 * line stays on that side of it. The gardener's path is outside the
 * beds, and he turns round at each near end instead of crossing the
 * retreat (tests/butterflyhouse.test.ts walks both).
 *
 * Everything moves on scenery ticks that allocate nothing
 * (sceneryClock.ts). The butterflies are three instanced draws however
 * many there are. Nothing here knows about the dice: a butterfly lands
 * because its own clock says so.
 */

/** A repeatable 0..1 for butterfly `i`, channel `k`. Never random. */
const jit = (i: number, k: number): number => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** From heading `a` toward heading `b` the short way round. */
const turnToward = (a: number, b: number, t: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

/* ── the retreat's fountain and bench ─────────────────────────────── */

/** Bottom middle of the frame, behind the pads, where the camera still sees it. */
export const FOUNTAIN = { x: 0, z: 7.3 } as const;
const BENCH = { x: 1.8, z: 7.36 } as const;

/**
 * A plate of cut fruit on a stand, which is how a butterfly house feeds
 * its butterflies: against the left wall, between a bed and the orchid.
 */
export const FEEDER = { x: -3.0, y: 0.62, z: 1.66, r: 0.18 } as const;

/* ── the gardener's path ──────────────────────────────────────────── */

/**
 * A U round the outside of the tray: down the left strip, across the
 * back between the jail and the far beds, and up the right strip. It
 * stops short of the retreat's posts at both near ends, where the
 * gardener turns round and goes back the way he came.
 */
export const LANE = { x: 3.36, near: 3.5, far: -7.6, r: 0.6 } as const;
const STRAIGHT = LANE.near - (LANE.far + LANE.r);
const QUARTER = (Math.PI / 2) * LANE.r;
const ACROSS = 2 * (LANE.x - LANE.r);
export const LANE_LENGTH = 2 * STRAIGHT + 2 * QUARTER + ACROSS;

/** The point `s` along the path, into `out`; returns the heading when walking forward. */
export function alongLane(s: number, out: THREE.Vector3): number {
  let d = Math.min(Math.max(s, 0), LANE_LENGTH);
  if (d < STRAIGHT) {
    out.set(-LANE.x, 0, LANE.near - d);
    return Math.PI;
  }
  d -= STRAIGHT;
  if (d < QUARTER) {
    const a = d / LANE.r;
    out.set(-LANE.x + LANE.r - Math.cos(a) * LANE.r, 0, LANE.far + LANE.r - Math.sin(a) * LANE.r);
    return Math.PI - a;
  }
  d -= QUARTER;
  if (d < ACROSS) {
    out.set(-LANE.x + LANE.r + d, 0, LANE.far);
    return Math.PI / 2;
  }
  d -= ACROSS;
  if (d < QUARTER) {
    const a = d / LANE.r;
    out.set(LANE.x - LANE.r + Math.sin(a) * LANE.r, 0, LANE.far + LANE.r - Math.cos(a) * LANE.r);
    return Math.PI / 2 - a;
  }
  d -= QUARTER;
  out.set(LANE.x, 0, LANE.far + LANE.r + d);
  return 0;
}

/** Where along the path each bed against a wall is, and which way the gardener faces to water it. */
export function wateringStops(): { s: number; face: number }[] {
  const stops: { s: number; face: number }[] = [];
  for (const p of ARENA_THEMES.butterflyhouse.props) {
    if (p.kind !== 'borderBed' || Math.abs(p.x) > 3.2 || p.z > LANE.near - 0.4) continue;
    if (p.x < 0) stops.push({ s: LANE.near - p.z, face: Math.PI / 2 });
    else stops.push({ s: STRAIGHT + QUARTER + ACROSS + QUARTER + (p.z - (LANE.far + LANE.r)), face: -Math.PI / 2 });
  }
  return stops.sort((a, b) => a.s - b.s);
}

const WALK = 0.42;
const WATER = 6;
const TURN = 2.4;

/** The gardener's day as a list of legs: [seconds it lasts, from, to, kind, facing]. kind 0 walk, 1 water, 2 turn round. */
export function gardenerLegs(): { legs: Float32Array; count: number; total: number } {
  const stops = wateringStops();
  const rows: number[] = [];
  const add = (seconds: number, from: number, to: number, kind: number, face: number) => rows.push(seconds, from, to, kind, face);
  let at = 0;
  add(TURN, 0, 0, 2, 0);
  for (const stop of stops) {
    add((stop.s - at) / WALK, at, stop.s, 0, 0);
    add(WATER, stop.s, stop.s, 1, stop.face);
    at = stop.s;
  }
  add((LANE_LENGTH - at) / WALK, at, LANE_LENGTH, 0, 0);
  add(TURN, LANE_LENGTH, LANE_LENGTH, 2, 0);
  at = LANE_LENGTH;
  // And back again, giving each bed a shorter second drink on the way.
  for (const stop of [...stops].reverse()) {
    add((at - stop.s) / WALK, at, stop.s, 0, 0);
    add(WATER * 0.7, stop.s, stop.s, 1, stop.face);
    at = stop.s;
  }
  add(at / WALK, at, 0, 0, 0);
  let total = 0;
  for (let i = 0; i < rows.length; i += 5) total += rows[i];
  return { legs: Float32Array.from(rows), count: rows.length / 5, total };
}

const G = new THREE.Vector3();
const DROPS = 7;

function Gardener() {
  const body = useRef<THREE.Group | null>(null);
  const can = useRef<THREE.Group | null>(null);
  const drops = useRef<THREE.InstancedMesh | null>(null);
  const plan = useMemo(gardenerLegs, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  const tick = useMemo(
    () => (t: number) => {
      const g = body.current;
      if (!g) return;
      let tt = ((t + 4) % plan.total + plan.total) % plan.total;
      let k = 0;
      while (k < plan.count - 1 && tt >= plan.legs[k * 5]) {
        tt -= plan.legs[k * 5];
        k++;
      }
      const seconds = plan.legs[k * 5];
      const from = plan.legs[k * 5 + 1];
      const to = plan.legs[k * 5 + 2];
      const kind = plan.legs[k * 5 + 3];
      const face = plan.legs[k * 5 + 4];
      const u = seconds > 0 ? tt / seconds : 0;
      const s = from + (to - from) * u;
      const forward = alongLane(s, G);
      // Which way he was last walking: the leg before a stop says.
      let back = to < from;
      if (kind !== 0) {
        const prev = k > 0 ? k - 1 : plan.count - 1;
        back = plan.legs[prev * 5 + 2] < plan.legs[prev * 5 + 1];
      }
      const walking = forward + (back ? Math.PI : 0);
      let heading = walking;
      let pour = 0;
      if (kind === 1) {
        const turned = smooth(0, 0.8, tt) * smooth(seconds, seconds - 0.8, tt);
        heading = turnToward(walking, face, turned);
        pour = smooth(1.0, 1.7, tt) * smooth(seconds - 1.0, seconds - 1.7, tt);
      } else if (kind === 2) {
        heading = turnToward(walking, walking + Math.PI - 0.001, smooth(0.2, seconds - 0.2, tt));
      }
      const step = kind === 0 ? s * 9 : 0;
      g.position.set(G.x, Math.abs(Math.sin(step)) * 0.018, G.z);
      g.rotation.set(0, heading, Math.sin(step) * 0.035);
      if (can.current) can.current.rotation.x = pour * 0.75;
      const m = drops.current;
      if (m) {
        for (let i = 0; i < DROPS; i++) {
          const v = (t * 1.1 + i / DROPS) % 1;
          o.position.set(0.1 + Math.sin(i * 2.4) * 0.012 * v, 0.31 - 0.17 * v * v, 0.34 + 0.13 * v);
          o.scale.setScalar(pour * (0.012 + 0.004 * (i % 2)));
          o.updateMatrix();
          m.setMatrixAt(i, o.matrix);
        }
        m.instanceMatrix.needsUpdate = true;
      }
    },
    [plan, o],
  );
  useSceneryTick(tick);
  // In place from the first frame, not at the origin until the first tick.
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={body} scale={1.25}>
      {/* Boots and trousers. */}
      {[-0.045, 0.045].map((x) => (
        <mesh key={x} position={[x, 0.07, 0]}>
          <boxGeometry args={[0.055, 0.14, 0.07]} />
          <meshStandardMaterial color="#5a4a3a" roughness={0.9} />
        </mesh>
      ))}
      {/* A cream shirt and a long green apron. */}
      <mesh position={[0, 0.25, 0]}>
        <capsuleGeometry args={[0.085, 0.14, 4, 10]} />
        <meshStandardMaterial color="#f1ead8" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.21, 0.062]}>
        <boxGeometry args={[0.13, 0.24, 0.05]} />
        <meshStandardMaterial color="#4f8463" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.34, 0.07]}>
        <boxGeometry args={[0.08, 0.07, 0.035]} />
        <meshStandardMaterial color="#4f8463" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.44, 0]}>
        <sphereGeometry args={[0.068, 10, 8]} />
        <meshStandardMaterial color="#e8c4a0" roughness={0.8} />
      </mesh>
      {/* The straw hat: the widest thing on him, which is what the camera sees. */}
      <mesh position={[0, 0.492, 0]}>
        <cylinderGeometry args={[0.165, 0.175, 0.016, 16]} />
        <meshStandardMaterial color="#e6cb86" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.53, 0]}>
        <cylinderGeometry args={[0.075, 0.088, 0.065, 12]} />
        <meshStandardMaterial color="#dcbd72" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.508, 0]}>
        <cylinderGeometry args={[0.091, 0.091, 0.02, 12]} />
        <meshStandardMaterial color="#7a4a5c" roughness={0.8} />
      </mesh>
      {/* One arm at his side, the other out in front with the can. */}
      <mesh position={[-0.105, 0.25, 0]} rotation={[0, 0, 0.12]}>
        <capsuleGeometry args={[0.026, 0.13, 3, 6]} />
        <meshStandardMaterial color="#f1ead8" roughness={0.9} />
      </mesh>
      <mesh position={[0.1, 0.31, 0.09]} rotation={[1.25, 0, 0]}>
        <capsuleGeometry args={[0.026, 0.14, 3, 6]} />
        <meshStandardMaterial color="#f1ead8" roughness={0.9} />
      </mesh>
      <group ref={can} position={[0.1, 0.27, 0.2]}>
        <mesh>
          <cylinderGeometry args={[0.055, 0.06, 0.1, 10]} />
          <meshStandardMaterial color="#a9b8b4" roughness={0.45} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0.03, 0.09]} rotation={[1.05, 0, 0]}>
          <cylinderGeometry args={[0.011, 0.017, 0.15, 6]} />
          <meshStandardMaterial color="#a9b8b4" roughness={0.45} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0.068, 0.155]} rotation={[1.05, 0, 0]}>
          <cylinderGeometry args={[0.032, 0.012, 0.026, 8]} />
          <meshStandardMaterial color="#8fa09c" roughness={0.45} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0.05, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.045, 0.007, 5, 10, Math.PI]} />
          <meshStandardMaterial color="#8fa09c" roughness={0.45} metalness={0.45} />
        </mesh>
      </group>
      <instancedMesh ref={drops} args={[undefined, undefined, DROPS]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 5]} />
        <meshBasicMaterial color="#d8f1fb" />
      </instancedMesh>
    </group>
  );
}

/* ── the butterflies ──────────────────────────────────────────────── */

/** [wing, its dark edge]. Soft, and none of them a die's face colour. */
const SPECIES: [string, string][] = [
  ['#f2952e', '#2a2228'],
  ['#48a8f0', '#1f2a3a'],
  ['#f6e27a', '#3a3028'],
  ['#f08ab8', '#5a2a48'],
  ['#ffffff', '#6a6e6e'],
  ['#b99af0', '#3a2a5a'],
  ['#8fe08a', '#243a2a'],
  ['#f6a23c', '#2a2228'],
];

/** Which side of the board a butterfly keeps to. */
type Side = 'left' | 'right' | 'far' | 'near';
const KEEP = { side: 2.62, far: -4.98, near: 5.0 } as const;

const onSide = (p: Perch, side: Side): boolean =>
  side === 'left' ? p[0] <= -KEEP.side : side === 'right' ? p[0] >= KEEP.side : side === 'far' ? p[2] <= KEEP.far : p[2] >= KEEP.near;

/** One butterfly's round: the flowers it visits, in order, and how long each rest and flight lasts. */
export interface Round {
  side: Side;
  stops: Perch[];
  rest: number[];
  fly: number[];
  /** The way it faces while sitting on stop j: the way it flew in. */
  facing: number[];
  period: number;
  offset: number;
  size: number;
  species: number;
}

export const BUTTERFLIES = 22;

/** Every butterfly's round, worked out once from a hash of its number. */
export function butterflyRounds(): Round[] {
  const all: Perch[] = [
    ...butterflyPerches(),
    // The plate of fruit: the most popular place in the house.
    [FEEDER.x - 0.07, FEEDER.y + 0.05, FEEDER.z - 0.06],
    [FEEDER.x + 0.03, FEEDER.y + 0.05, FEEDER.z + 0.09],
    [FEEDER.x - 0.02, FEEDER.y + 0.05, FEEDER.z],
  ];
  const sides: Side[] = ['left', 'right', 'left', 'right', 'far', 'left', 'right', 'near', 'left', 'right', 'far'];
  const rounds: Round[] = [];
  for (let i = 0; i < BUTTERFLIES; i++) {
    const side = sides[i % sides.length];
    const pool = all.filter((p) => onSide(p, side));
    const want = Math.min(pool.length, 3 + (i % 2));
    // A shuffle of its own, by hash, and the first few of it.
    const stops: Perch[] = pool
      .map((p, k) => ({ p, key: jit(i, 100 + k) }))
      .sort((a, b) => a.key - b.key)
      .slice(0, want)
      .map((o) => o.p);
    const n = stops.length;
    const rest: number[] = [];
    const fly: number[] = [];
    const facing: number[] = [];
    let period = 0;
    for (let j = 0; j < n; j++) {
      const a = stops[j];
      const b = stops[(j + 1) % n];
      const from = stops[(j + n - 1) % n];
      rest.push(3.5 + jit(i, 20 + j) * 5.5);
      fly.push(Math.max(2.4, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.8));
      facing.push(Math.atan2(a[0] - from[0], a[2] - from[2]));
      period += rest[j] + fly[j];
    }
    rounds.push({ side, stops, rest, fly, facing, period, offset: jit(i, 9) * period, size: 1 + jit(i, 10) * 0.45, species: i % SPECIES.length });
  }
  return rounds;
}

/**
 * Where butterfly `r` is at second `t` of its round, into `out`; returns
 * 0 while it sits, and otherwise how far through a flight it is (0 to 1).
 * `leg` receives the stop it is at or has just left.
 */
const LEG = { j: 0 };
export function butterflyAt(r: Round, i: number, t: number, out: THREE.Vector3): number {
  let tt = ((t + r.offset) % r.period + r.period) % r.period;
  const n = r.stops.length;
  let j = 0;
  for (; j < n; j++) {
    if (tt < r.rest[j]) {
      const p = r.stops[j];
      out.set(p[0], p[1], p[2]);
      LEG.j = j;
      return 0;
    }
    tt -= r.rest[j];
    if (tt < r.fly[j]) break;
    tt -= r.fly[j];
  }
  if (j === n) j = n - 1;
  LEG.j = j;
  const a = r.stops[j];
  const b = r.stops[(j + 1) % n];
  const u = Math.min(0.9999, Math.max(0.0001, tt / r.fly[j]));
  const e = u * u * (3 - 2 * u);
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dz) || 1;
  // Up and over, with the dither a butterfly flies with: side to side
  // and up and down, fading to nothing as it comes in to land.
  const open = Math.sin(Math.PI * u);
  const side = Math.sin(tt * 2.3 + i * 1.7) * 0.2 * open;
  const hop = Math.sin(tt * 5.1 + i) * 0.07 * open;
  let x = a[0] + dx * e + (-dz / len) * side;
  let z = a[2] + dz * e + (dx / len) * side;
  const y = a[1] + (b[1] - a[1]) * e + open * (0.3 + len * 0.05) + hop;
  if (r.side === 'left') x = Math.min(x, -KEEP.side);
  else if (r.side === 'right') x = Math.max(x, KEEP.side);
  else if (r.side === 'far') z = Math.min(z, KEEP.far);
  else z = Math.max(z, KEEP.near);
  out.set(x, y, z);
  return u;
}

/** One wing, lying flat, its root on the body: the dark outline, and the two coloured panels let into it. */
function wingShapes(): { edge: THREE.Shape; panels: THREE.Shape[] } {
  const edge = new THREE.Shape();
  edge.moveTo(0.012, 0.045);
  edge.bezierCurveTo(0.05, 0.13, 0.13, 0.165, 0.178, 0.132);
  edge.bezierCurveTo(0.192, 0.09, 0.166, 0.04, 0.122, 0.012);
  edge.bezierCurveTo(0.152, -0.01, 0.152, -0.07, 0.116, -0.11);
  edge.bezierCurveTo(0.086, -0.14, 0.04, -0.122, 0.02, -0.076);
  edge.lineTo(0.012, -0.05);
  edge.lineTo(0.012, 0.045);
  const fore = new THREE.Shape();
  fore.moveTo(0.03, 0.052);
  fore.bezierCurveTo(0.06, 0.112, 0.12, 0.138, 0.156, 0.12);
  fore.bezierCurveTo(0.166, 0.09, 0.146, 0.052, 0.106, 0.031);
  fore.bezierCurveTo(0.08, 0.025, 0.05, 0.03, 0.03, 0.052);
  const hind = new THREE.Shape();
  hind.moveTo(0.03, 0.006);
  hind.bezierCurveTo(0.07, 0.02, 0.11, 0.01, 0.126, -0.025);
  hind.bezierCurveTo(0.131, -0.06, 0.11, -0.09, 0.096, -0.1);
  hind.bezierCurveTo(0.07, -0.116, 0.045, -0.1, 0.035, -0.07);
  hind.lineTo(0.03, 0.006);
  return { edge, panels: [fore, hind] };
}

const A = new THREE.Vector3();
const B = new THREE.Vector3();

function Butterflies() {
  const edges = useRef<THREE.InstancedMesh | null>(null);
  const panels = useRef<THREE.InstancedMesh | null>(null);
  const bodies = useRef<THREE.InstancedMesh | null>(null);
  const rounds = useMemo(butterflyRounds, []);
  const { edgeGeo, panelGeo } = useMemo(() => {
    const shapes = wingShapes();
    // Shapes are drawn in x (out along the wing) and y (toward the
    // head); laid flat, the head points down +z, the way a heading turns.
    const edgeGeo = new THREE.ShapeGeometry(shapes.edge, 5);
    edgeGeo.rotateX(Math.PI / 2);
    // The panels sit a hair above the outline AND a hair below it: the
    // left wing is the right one turned over, so its underside is up.
    const top = new THREE.ShapeGeometry(shapes.panels, 5);
    top.rotateX(Math.PI / 2);
    const under = top.clone();
    top.translate(0, 0.004, 0);
    under.translate(0, -0.004, 0);
    const panelGeo = mergeGeometries([top, under], false) ?? top;
    if (panelGeo !== top) top.dispose();
    under.dispose();
    return { edgeGeo, panelGeo };
  }, []);
  // Made by hand, so freed by hand.
  useEffect(
    () => () => {
      edgeGeo.dispose();
      panelGeo.dispose();
    },
    [edgeGeo, panelGeo],
  );
  const { edgeHue, panelHue } = useMemo(() => {
    const edgeHue = new Float32Array(BUTTERFLIES * 2 * 3);
    const panelHue = new Float32Array(BUTTERFLIES * 2 * 3);
    const c = new THREE.Color();
    rounds.forEach((r, i) => {
      for (const w of [0, 1]) {
        c.set(SPECIES[r.species][1]).toArray(edgeHue, (i * 2 + w) * 3);
        c.set(SPECIES[r.species][0]).toArray(panelHue, (i * 2 + w) * 3);
      }
    });
    return { edgeHue, panelHue };
  }, [rounds]);
  const o = useMemo(() => {
    const obj = new THREE.Object3D();
    // Turn to the heading first, then lift the wing about the body.
    obj.rotation.order = 'YXZ';
    return obj;
  }, []);
  const tick = useMemo(
    () => (t: number) => {
      const e = edges.current;
      const p = panels.current;
      const b = bodies.current;
      if (!e || !p || !b) return;
      for (let i = 0; i < BUTTERFLIES; i++) {
        const r = rounds[i];
        const u = butterflyAt(r, i, t, A);
        const j = LEG.j;
        let heading = r.facing[j];
        let lift: number;
        if (u === 0) {
          // Sitting: wings fanning slowly, wide open for a moment, then up.
          lift = 0.12 + 0.62 * (0.5 + 0.5 * Math.sin(t * 1.5 + i * 2.1));
        } else {
          butterflyAt(r, i, t + 0.08, B);
          const flight = Math.atan2(B.x - A.x, B.z - A.z);
          heading = turnToward(r.facing[j], flight, smooth(0, 0.14, u));
          lift = 0.2 + 0.85 * Math.abs(Math.sin(t * 7.5 + i * 1.3));
        }
        const s = r.size;
        o.position.copy(A);
        o.scale.setScalar(s);
        o.rotation.set(0, heading, lift);
        o.updateMatrix();
        e.setMatrixAt(i * 2, o.matrix);
        p.setMatrixAt(i * 2, o.matrix);
        o.rotation.set(0, heading, Math.PI - lift);
        o.updateMatrix();
        e.setMatrixAt(i * 2 + 1, o.matrix);
        p.setMatrixAt(i * 2 + 1, o.matrix);
        o.rotation.set(Math.PI / 2, heading, 0);
        o.updateMatrix();
        b.setMatrixAt(i, o.matrix);
      }
      e.instanceMatrix.needsUpdate = true;
      p.instanceMatrix.needsUpdate = true;
      b.instanceMatrix.needsUpdate = true;
    },
    [rounds, o],
  );
  useSceneryTick(tick);
  // In place from the first frame: an instanced mesh whose matrices are
  // never written draws every copy at the origin.
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <instancedMesh ref={edges} args={[edgeGeo, undefined, BUTTERFLIES * 2]} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.8} side={THREE.DoubleSide} />
        <instancedBufferAttribute attach="instanceColor" args={[edgeHue, 3]} />
      </instancedMesh>
      <instancedMesh ref={panels} args={[panelGeo, undefined, BUTTERFLIES * 2]} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.55} side={THREE.DoubleSide} />
        <instancedBufferAttribute attach="instanceColor" args={[panelHue, 3]} />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[undefined, undefined, BUTTERFLIES]} frustumCulled={false}>
        <capsuleGeometry args={[0.014, 0.11, 3, 6]} />
        <meshStandardMaterial color="#2a2228" roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

/* ── the light of the roof ────────────────────────────────────────── */

const BANDS = 11;

/**
 * The light falling through the roof panes: slanted bands of pale light
 * lying on the ground in the strips and the far band, drifting slowly
 * as the sun moves. Flat additive sprites, one instanced draw; none of
 * them reaches the wall or the tray.
 */
function LightBands() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < BANDS; i++) {
        const across = i >= 8;
        if (across) {
          // Beyond the far wall, sliding sideways.
          const x = ((((i - 8) * 3.1 + jit(i, 1) + t * 0.05) % 8.4) + 8.4) % 8.4 - 4.2;
          o.position.set(x, 0.016, -7.75 - (i - 8) * 0.75);
          o.rotation.set(-Math.PI / 2, 0, 0.5);
          o.scale.set(1.5, 0.4, 1);
        } else {
          // Beside a long wall, sliding along it.
          const left = i % 2 === 0;
          const z = (((Math.floor(i / 2) * 3.6 + jit(i, 2) * 1.5 + t * 0.06) % 14.2) + 14.2) % 14.2 - 8.9;
          o.position.set((left ? -1 : 1) * (3.62 + jit(i, 3) * 0.12), 0.016, z);
          o.rotation.set(-Math.PI / 2, 0, left ? 0.42 : -0.42);
          o.scale.set(1.25, 0.36 + jit(i, 4) * 0.1, 1);
        }
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [o],
  );
  useSceneryTick(tick);
  // In place from the first frame, not at the origin until the first tick.
  useLayoutEffect(() => tick(0), [tick]);
  // Through the app-wide cache: the scene is remounted every round, and a
  // texture built per mount leaves its GPU copy behind (textureCache.ts).
  const glow = useMemo(
    () =>
      cachedTexture('butterflyhouse:roof-light', () => {
        const w = 32;
        const h = 16;
        const data = new Uint8Array(w * h * 4);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const ex = Math.min(x, w - 1 - x) / 5;
            const ey = Math.min(y, h - 1 - y) / 3.5;
            const a = Math.min(1, ex) * Math.min(1, ey);
            const k = (y * w + x) * 4;
            data[k] = data[k + 1] = data[k + 2] = 255;
            data[k + 3] = Math.round(a * a * 255);
          }
        }
        const tex = new THREE.DataTexture(data, w, h);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        return tex;
      }),
    [],
  );
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, BANDS]} frustumCulled={false} renderOrder={1}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color="#fff6cf" map={glow} transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
}

/* ── what stands still ────────────────────────────────────────────── */

const STONE = ['#b9c9a2', '#c6d2ae', '#adc098'];

/**
 * The gardener's path, the retreat's fountain and bench, and a few lily
 * pads on the retreat's pool. The path is flagstones laid by eye along
 * the lane he walks: no two the same size, some set crooked, and a gap
 * here and there where the planting has grown over one.
 */
function Garden() {
  const flags = useMemo(() => {
    const items: Placement[] = [];
    const at = new THREE.Vector3();
    let s = 0.2;
    let k = 0;
    while (s < LANE_LENGTH - 0.1) {
      const heading = alongLane(s, at);
      const wide = 0.17 + jit(k, 31) * 0.07;
      if (jit(k, 32) > 0.1) {
        const off = (jit(k, 33) - 0.5) * 0.12;
        items.push({
          position: [at.x + Math.cos(heading) * off, 0.012, at.z - Math.sin(heading) * off],
          rotation: [0, heading + (jit(k, 34) - 0.5) * 0.9, 0],
          scale: [wide, 0.024, 0.13 + jit(k, 35) * 0.06],
          color: STONE[Math.floor(jit(k, 36) * STONE.length)],
        });
      }
      s += wide * 1.55 + 0.1 + jit(k, 37) * 0.1;
      k++;
    }
    return items;
  }, []);
  const jet = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const m = jet.current;
      if (!m) return;
      const lift = 1 + 0.22 * Math.sin(t * 3.1) + 0.1 * Math.sin(t * 7.3);
      m.scale.set(1.08 - (lift - 1) * 0.3, lift, 1.08 - (lift - 1) * 0.3);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const water = ARENA_THEMES.butterflyhouse.retreat.pool;
  return (
    <group>
      <Instanced items={flags}>
        <cylinderGeometry args={[1, 1, 1, 7]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} />
      </Instanced>

      {/* The fountain: a round basin, a stem, a shallow upper bowl, the water bubbling up in it. */}
      <group position={[FOUNTAIN.x, 0, FOUNTAIN.z]}>
        <mesh position={[0, 0.07, 0]}>
          <cylinderGeometry args={[0.4, 0.43, 0.14, 20]} />
          <meshStandardMaterial color="#e2dccb" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.385, 0.03, 6, 22]} />
          <meshStandardMaterial color="#f1ede2" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.143, 0]}>
          <cylinderGeometry args={[0.36, 0.36, 0.01, 20]} />
          <meshStandardMaterial color={water} roughness={0.08} />
        </mesh>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.045, 0.075, 0.24, 10]} />
          <meshStandardMaterial color="#e2dccb" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.4, 0]}>
          <cylinderGeometry args={[0.19, 0.07, 0.08, 16]} />
          <meshStandardMaterial color="#f1ede2" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.438, 0]}>
          <cylinderGeometry args={[0.165, 0.165, 0.01, 16]} />
          <meshStandardMaterial color={water} roughness={0.08} />
        </mesh>
        <mesh ref={jet} position={[0, 0.47, 0]}>
          <sphereGeometry args={[0.04, 10, 8]} />
          <meshBasicMaterial color="#eaf9ff" />
        </mesh>
        {[0, 1, 2, 3].map((k) => (
          <mesh key={k} position={[Math.cos(k * 1.571 + 0.5) * 0.24, 0.2, Math.sin(k * 1.571 + 0.5) * 0.24]}>
            <sphereGeometry args={[0.018, 6, 5]} />
            <meshBasicMaterial color="#eaf9ff" />
          </mesh>
        ))}
      </group>

      {/* The bench: green slats on white iron ends, turned a little toward the fountain. */}
      <group position={[BENCH.x, 0, BENCH.z]} rotation={[0, -0.32, 0]}>
        {[-0.14, -0.05, 0.04, 0.13].map((z) => (
          <mesh key={z} position={[0, 0.25, z]}>
            <boxGeometry args={[0.92, 0.022, 0.07]} />
            <meshStandardMaterial color="#4f8463" roughness={0.8} />
          </mesh>
        ))}
        {[0.34, 0.45].map((y, k) => (
          <mesh key={y} position={[0, y, 0.2 + k * 0.035]} rotation={[-0.3, 0, 0]}>
            <boxGeometry args={[0.92, 0.07, 0.022]} />
            <meshStandardMaterial color="#4f8463" roughness={0.8} />
          </mesh>
        ))}
        {[-0.44, 0.44].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, 0.125, 0.02]}>
              <boxGeometry args={[0.035, 0.25, 0.36]} />
              <meshStandardMaterial color="#f4f6f2" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.36, 0.2]} rotation={[-0.3, 0, 0]}>
              <boxGeometry args={[0.035, 0.3, 0.035]} />
              <meshStandardMaterial color="#f4f6f2" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.34, -0.02]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.1, 0.016, 5, 10, Math.PI]} />
              <meshStandardMaterial color="#f4f6f2" roughness={0.55} />
            </mesh>
          </group>
        ))}
      </group>

      {/* The feeder: a white plate on an iron stand, halves of orange and a slice of melon on it. */}
      <group position={[FEEDER.x, 0, FEEDER.z]}>
        <mesh position={[0, 0.012, 0]}>
          <cylinderGeometry args={[0.09, 0.11, 0.024, 10]} />
          <meshStandardMaterial color="#f4f6f2" roughness={0.55} />
        </mesh>
        <mesh position={[0, FEEDER.y / 2, 0]}>
          <cylinderGeometry args={[0.018, 0.024, FEEDER.y, 6]} />
          <meshStandardMaterial color="#f4f6f2" roughness={0.55} />
        </mesh>
        <mesh position={[0, FEEDER.y - 0.012, 0]}>
          <cylinderGeometry args={[FEEDER.r, FEEDER.r * 0.6, 0.03, 18]} />
          <meshStandardMaterial color="#fbfaf4" roughness={0.4} />
        </mesh>
        <mesh position={[0, FEEDER.y + 0.004, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[FEEDER.r - 0.008, 0.01, 5, 20]} />
          <meshStandardMaterial color="#dfe6e2" roughness={0.4} />
        </mesh>
        {([
          [-0.07, -0.05, 0.062, 0.2],
          [0.055, 0.07, 0.055, -0.3],
          [0.06, -0.075, 0.045, 0.1],
        ] as const).map(([x, z, r, tip], k) => (
          <group key={k} position={[x, FEEDER.y + 0.016, z]} rotation={[tip * 0.4, 0, tip]}>
            <mesh>
              <cylinderGeometry args={[r, r * 0.92, 0.03, 12]} />
              <meshStandardMaterial color="#f0a450" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.016, 0]}>
              <cylinderGeometry args={[r * 0.82, r * 0.82, 0.004, 12]} />
              <meshStandardMaterial color="#f9cf8a" roughness={0.5} />
            </mesh>
          </group>
        ))}
        <mesh position={[-0.045, FEEDER.y + 0.018, 0.085]} rotation={[0, 0.7, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.03, 10, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#f08a9a" roughness={0.6} />
        </mesh>
        <mesh position={[-0.045, FEEDER.y + 0.016, 0.085]} rotation={[0, 0.7, 0]}>
          <cylinderGeometry args={[0.078, 0.078, 0.024, 10, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#6fae52" roughness={0.7} />
        </mesh>
      </group>

      {/* Lily pads on the part of the retreat's pool the camera sees. */}
      {([
        [0.62, -0.52, 0.2, 0.6],
        [0.3, -0.82, 0.15, 2.4],
        [0.88, -0.2, 0.13, 4.1],
      ] as const).map(([dx, dz, r, turn], k) => (
        <mesh key={k} position={[RETREAT_POOL[0] + dx, 0.2, RETREAT_POOL[1] + dz]} rotation={[-Math.PI / 2, 0, turn]}>
          <circleGeometry args={[r, 16, 0.3, Math.PI * 2 - 0.6]} />
          <meshStandardMaterial color={k % 2 ? '#5d9a4a' : '#4f8a3f'} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[RETREAT_POOL[0] + 0.5, 0.225, RETREAT_POOL[1] - 0.62]}>
        <sphereGeometry args={[0.05, 8, 6]} />
        <meshStandardMaterial color="#f4b8cc" roughness={0.6} />
      </mesh>
    </group>
  );
}

export function ButterflyLife() {
  return (
    <group>
      <Garden />
      <LightBands />
      <Gardener />
      <Butterflies />
    </group>
  );
}
