import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { FOOD, GROUND, jit, OWL, POLE_TOP, RACCOON, SAND, shoreZ, STRINGS, TABLE } from './campsitePlace';
import { ARENA_THEMES } from './themeData';
import type { ArenaTheme } from './themeData';
import { LIVE } from './water';

/*
  The Campsite's own pieces (coin shop, built 14 Dec 2026): the fence of
  split logs round the tray with a camp lantern on every other post, the
  ridge tent on one far corner and the dome tent on the other, both lit
  from inside, the lantern on each of the retreat's posts, the lake with
  its sandy shore, the strings of bulbs, and what stands on the forest
  floor: pines, the picnic table, a cooler, firewood, camp chairs,
  backpacks, the owl's stump and the jetty with a canoe tied to it. The
  owl, the raccoon, the paddler and the fireflies are the life's
  (campsiteLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a pine is four stars of boughs one on another, a tent is
  its roof, a lantern is a cap with light round it, a chair is its seat.

  Everything that stands still is fused into one geometry per piece
  with its colours on the vertices, so a piece is one draw call, and
  whatever gives off light (lantern glass, the tents' doorways, the
  bulbs) is fused into a second, unlit one. Placed from a hash of where
  it stands, never Math.random, so the board is the same every round.

  Colours: bark and cut wood, canvas in a mustard a good deal duller
  and browner than the Yellow face, a dusty teal well away from the
  Green and Blue faces, cream, and the amber of lamplight. No lettering
  anywhere.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;

export const BARK = '#6f4e36';
export const BARK_DARK = '#553a28';
export const CUT = '#d9c49c';
export const MUSTARD = '#d6a13c';
export const TEAL = '#3f8f9c';
export const CREAM = '#eadcc0';
export const LAMP = '#ffd98a';
export const LAMP_HOT = '#fff1c8';
const ROPE = '#cdb88a';
const IRON = '#3a4248';

const tmpColor = new THREE.Color();
/** A colour a shade lighter or darker, by a hash: no two logs are quite alike. */
export function tone(hex: string, seed: number, spread = 0.08): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

function Fused({ geo, rough = 0.85 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** What gives off light: drawn unlit, so it is as bright at dusk as at noon. */
function Glow({ geo }: { geo: THREE.BufferGeometry }) {
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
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

/**
 * A log lying along x, `len` long: bark round it in streaks of two
 * browns, and a pale cut end with a darker heart at each end.
 */
export function logGeo(r: number, len: number, bark = BARK, seed = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, len, 10);
  g.rotateZ(Math.PI / 2);
  const light = tone(bark, seed, 0.05);
  tmpColor.set(light).multiplyScalar(0.82);
  const dark = `#${tmpColor.getHexString()}`;
  return paintByFace(g, (x, y, z) => {
    if (Math.abs(x) > len / 2 - 1e-4) return Math.hypot(y, z) < r * 0.45 ? '#b89a6c' : CUT;
    const a = Math.floor(((Math.atan2(z, y) + Math.PI) / (Math.PI * 2)) * 10 + 1e-4);
    return jit(a + seed * 3, 5) > 0.55 ? dark : light;
  });
}

/** The cut top of a post or a stump, lying flat at the origin: pale wood, two growth rings and the heart. */
export function cutTop(r: number): Part[] {
  return [
    { g: cyl(r, r, 0.012, 14), p: [0, 0.006, 0], c: CUT },
    { g: hoop(r * 0.7, r * 0.045, 16, 4), p: [0, 0.013, 0], c: '#b89a6c' },
    { g: hoop(r * 0.4, r * 0.045, 12, 4), p: [0, 0.013, 0], c: '#b89a6c' },
    { g: cyl(r * 0.12, r * 0.12, 0.016, 8), p: [0, 0.008, 0], c: '#a5855a' },
  ];
}

/**
 * A camp lantern standing on the origin, `s` times life size: an iron
 * foot, a glass that is wider at the bottom than the top so that its
 * light shows from overhead, a green enamel cap and a wire handle.
 * Returns what is solid and what is lit, separately.
 */
export function lanternParts(at: V3, s = 1, cap = '#2f5a4a'): { solid: Part[]; lit: Part[] } {
  const [x, y, z] = at;
  const solid: Part[] = [
    { g: cyl(0.075 * s, 0.085 * s, 0.03 * s, 10), p: [x, y + 0.015 * s, z], c: IRON },
    { g: cyl(0.03 * s, 0.07 * s, 0.045 * s, 10), p: [x, y + 0.2 * s, z], c: cap },
    { g: cyl(0.075 * s, 0.075 * s, 0.014 * s, 10), p: [x, y + 0.178 * s, z], c: cap },
    { g: hoop(0.055 * s, 0.007 * s, 12, 4), p: [x, y + 0.24 * s, z], r: [Math.PI / 2, 0.6, 0], c: IRON },
  ];
  const lit: Part[] = [
    { g: cyl(0.05 * s, 0.085 * s, 0.14 * s, 10), p: [x, y + 0.1 * s, z], c: LAMP },
    { g: cyl(0.085 * s, 0.085 * s, 0.012 * s, 10), p: [x, y + 0.036 * s, z], c: LAMP_HOT },
  ];
  return { solid, lit };
}

/* ── the log fence ────────────────────────────────────────────────── */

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

/** How many lengths of fence a long wall and a short wall are made of. */
const SECTIONS_LONG = 8;
const SECTIONS_SHORT = 4;
/** How big a post is, and how far it stands above the wall. */
export const POST = { r: 0.15, rise: 0.4 } as const;

/** Where the posts stand, all the way round: at every joint between one length of fence and the next. */
export function postSpots(): { p: V3; lamp: boolean; run: number }[] {
  const out: { p: V3; lamp: boolean; run: number }[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const from = run.long ? T : 0;
    const to = run.len - from;
    const n = run.long ? SECTIONS_LONG : SECTIONS_SHORT;
    for (let k = 1; k < n; k++) {
      out.push({ p: on(run, from + (k / n) * (to - from), 0, WH), lamp: k % 2 === (run.long ? 1 : 0), run: run.id });
    }
  }
  return out;
}

/**
 * The fence: the wall is faced, inside and out, with four courses of
 * split logs laid along it, each length a little different from the
 * next; along its top lie two rails with a third on them, lashed with
 * rope to an upright post at every joint. A camp lantern stands lit on
 * every other post. What is lit is returned apart from what is solid.
 *
 * The logs on the inner faces stand under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function fenceParts(): { solid: Part[]; lit: Part[] } {
  const solid: Part[] = [];
  const lit: Part[] = [];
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
      // The rails: two side by side along the wall top and one lying in the groove between them.
      for (const o of [-1, 1]) {
        solid.push({ g: logGeo(0.112, pl - 0.05, BARK, q + o), p: on(run, mid, o * 0.122 + (jit(q, 11 + o) - 0.5) * 0.012, WH + 0.108), r: [0, yaw, (jit(q, 14 + o) - 0.5) * 0.02] });
      }
      solid.push({ g: logGeo(0.098, pl - 0.09, '#7c5a3e', q + 5), p: on(run, mid, (jit(q, 17) - 0.5) * 0.02, WH + 0.29), r: [0, yaw, (jit(q, 18) - 0.5) * 0.03] });
      // The rope that lashes them, a turn or two at each end of the length.
      for (const e of [0.21, pl - 0.21]) {
        for (const [o, y, r] of [[-0.122, 0.108, 0.12], [0.122, 0.108, 0.12], [0, 0.29, 0.106]] as const) {
          const g = cyl(r, r, 0.05, 10);
          g.rotateZ(Math.PI / 2);
          solid.push({ g, p: on(run, s0 + e, o, WH + y), r: [0, yaw, 0], c: tone(ROPE, q + e + o, 0.05) });
        }
      }
      for (const face of [-1, 1]) {
        const o = face * (T / 2 + 0.002);
        // Four courses of split log, a dark gap between each and the next, a line of light along the top of each.
        for (let i = 0; i < 4; i++) {
          const y = 0.175 + i * 0.35;
          const hue = (i + k + run.id) % 2 === 0 ? BARK : '#7c5a3e';
          solid.push({ g: box(pl - 0.014, 0.31, 0.008), p: on(run, mid, o, y), r: [0, yaw, 0], c: tone(hue, q + i * 3.1 + face, 0.07) });
          solid.push({ g: box(pl - 0.03, 0.06, 0.01), p: on(run, mid, o, y + 0.09), r: [0, yaw, 0], c: tone('#94714f', q + i * 5.3 + face, 0.06) });
        }
        // The upright the lengths are pinned to, at the joint.
        if (k > 0) solid.push({ g: box(0.11, WH - 0.02, 0.012), p: on(run, s0, o, WH / 2), r: [0, yaw, 0], c: tone(BARK_DARK, q + face, 0.05) });
      }
    }
  }
  // The posts, and a lantern on every other one.
  for (const { p, lamp, run } of postSpots()) {
    const q = p[0] * 13 + p[2] * 7 + run;
    solid.push({ g: cyl(POST.r * 0.94, POST.r, POST.rise + 0.02, 12), p: [p[0], WH + POST.rise / 2 - 0.01, p[2]], c: tone(BARK_DARK, q, 0.06) });
    for (const part of cutTop(POST.r * 0.94)) solid.push({ ...part, p: [p[0], WH + POST.rise + (part.p?.[1] ?? 0), p[2]], r: [0, jit(q, 2) * 6, 0] });
    if (lamp) {
      const l = lanternParts([p[0], WH + POST.rise + 0.014, p[2]], 1.0, (Math.round(q) & 1) === 0 ? '#2f5a4a' : '#345a72');
      solid.push(...l.solid);
      lit.push(...l.lit);
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). Their tops are the cut ends of two big logs:
  // flat, because these are right under the camera.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    solid.push({ g: box(0.66, 0.02, 0.66), p: [side * CX, top + 0.01, CZ], c: BARK_DARK });
    for (const part of cutTop(0.3)) solid.push({ ...part, p: [side * CX, top + 0.02 + (part.p?.[1] ?? 0), CZ], r: [0, side, 0] });
  }
  return { solid, lit };
}

/** A fern, from above: a rosette of fronds lying nearly flat, each a narrow leaf with a paler rib. */
function fernParts(at: V3, size: number, seed: number): Part[] {
  const parts: Part[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + jit(seed, 1) * 2;
    const len = size * (0.8 + jit(seed + i, 2) * 0.4);
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0);
    leaf.quadraticCurveTo(len * 0.45, len * 0.24, len, 0);
    leaf.quadraticCurveTo(len * 0.45, -len * 0.24, 0, 0);
    const g = new THREE.ShapeGeometry(leaf, 4);
    g.rotateX(-Math.PI / 2);
    // Tipped up a little at the tip, so that each frond catches the light its own way.
    g.rotateZ(0.22);
    parts.push({ g, p: [at[0], at[1] + 0.012, at[2]], r: [0, a, 0], c: i % 2 === 0 ? '#5c9a68' : '#4a865a' });
  }
  parts.push({ g: cyl(size * 0.14, size * 0.14, 0.012, 6), p: [at[0], at[1] + 0.03, at[2]], c: '#3a6e4c' });
  return parts;
}

/** Whether a spot on the ground is free: not under the tray, the van, the pads, the pool, a prop, the raccoon's run or the lake. */
function freeGround(x: number, z: number, props: readonly { x: number; z: number }[]): boolean {
  if (Math.abs(x) < halfW + wallThickness + 0.22 && Math.abs(z) < OUT_Z + 0.25) return false;
  if (Math.abs(x) < 2.75 && z < -OUT_Z) return false;
  if (z < shoreZ(x) + SAND + 0.2) return false;
  if (z > 5.85 && z < 7.0 && Math.abs(x) < 3.35) return false;
  if (Math.hypot(x + 3.3, z - 7.9) < 1.4 || Math.hypot(x - 3.3, z - 7.9) < 0.75 || Math.hypot(x, z - 8.0) < 0.75) return false;
  if (Math.abs(x - RACCOON.x) < 0.42 && z > RACCOON.zFar - 0.5 && z < RACCOON.zNear + 0.75) return false;
  if (Math.abs(x) > 3.3 && Math.abs(z - 5.35) < 0.5) return false;
  for (const p of props) if (Math.hypot(x - p.x, z - p.z) < 0.72) return false;
  return true;
}

/**
 * What lies on the forest floor round the camp: ferns, stones, pine
 * cones, toadstools, fallen twigs and a few small flowers. Built, not
 * painted, so each is crisp at phone size; set out from a hash, and
 * kept off everything that stands or moves there.
 */
export function floorParts(props: readonly { x: number; z: number }[]): Part[] {
  const parts: Part[] = [];
  const y = GROUND;
  let placed = 0;
  for (let i = 0; i < 260 && placed < 96; i++) {
    // Three places a phone shows ground: the lawn in front of the board, the two strips, the point on the left.
    const where = i % 5;
    let x: number;
    let z: number;
    if (where < 2) {
      x = (jit(i, 1) - 0.5) * 8.6;
      z = 5.35 + jit(i, 2) * 4.2;
    } else if (where < 4) {
      x = (where === 2 ? -1 : 1) * (3.02 + jit(i, 1) * 1.1);
      z = -5.0 + jit(i, 2) * 10.2;
    } else {
      x = -4.4 + jit(i, 1) * 1.7;
      z = -9.4 + jit(i, 2) * 4.2;
    }
    if (!freeGround(x, z, props)) continue;
    placed++;
    const kind = jit(i, 3);
    const turn = jit(i, 4) * 6.28;
    if (kind < 0.3) {
      parts.push(...fernParts([x, y, z], 0.16 + jit(i, 5) * 0.08, i));
    } else if (kind < 0.55) {
      // A stone, or two together: flattened, in one of three greys.
      const r = 0.06 + jit(i, 5) * 0.06;
      const hue = ['#9a978f', '#b4afa4', '#7f7c76'][Math.floor(jit(i, 6) * 3)];
      parts.push({ g: ball(r, 8, 6), p: [x, y + r * 0.2, z], r: [0, turn, 0], s: [1.25, 0.5, 0.9], c: hue });
      if (jit(i, 7) > 0.5) parts.push({ g: ball(r * 0.6, 7, 5), p: [x + Math.cos(turn) * r * 1.6, y + r * 0.12, z + Math.sin(turn) * r * 1.6], s: [1.1, 0.5, 0.9], c: '#a8a49a' });
    } else if (kind < 0.7) {
      // A pine cone on its side.
      parts.push({ g: ball(0.5, 7, 6), p: [x, y + 0.035, z], r: [0, turn, 0], s: [0.07, 0.065, 0.12], c: '#8a6240' });
      parts.push({ g: ball(0.5, 6, 5), p: [x + Math.sin(turn) * 0.03, y + 0.045, z + Math.cos(turn) * 0.03], r: [0, turn, 0], s: [0.05, 0.06, 0.05], c: '#a67a52' });
    } else if (kind < 0.82) {
      // A toadstool or two: a cream stalk under a tan cap.
      for (let k = 0; k < 1 + Math.floor(jit(i, 5) * 2); k++) {
        const r = 0.045 + jit(i, 8 + k) * 0.025;
        const ox = k * 0.11 * Math.cos(turn);
        const oz = k * 0.11 * Math.sin(turn);
        parts.push({ g: cyl(r * 0.3, r * 0.36, r * 1.3, 6), p: [x + ox, y + r * 0.65, z + oz], c: '#efe6d0' });
        parts.push({ g: ball(r, 9, 6), p: [x + ox, y + r * 1.3, z + oz], s: [1, 0.55, 1], c: k ? '#d9a468' : '#c98f54' });
      }
    } else if (kind < 0.92) {
      // A fallen twig, forked.
      const dx = Math.cos(turn) * 0.16;
      const dz = Math.sin(turn) * 0.16;
      parts.push(rod([x - dx, y + 0.015, z - dz], [x + dx, y + 0.015, z + dz], 0.013, '#7a5a3e', 0.009, 5));
      parts.push(rod([x, y + 0.015, z], [x + dz * 0.6 + dx * 0.5, y + 0.015, z - dx * 0.6 + dz * 0.5], 0.009, '#7a5a3e', 0.006, 5));
    } else {
      // A few small flowers, cream with a gold eye.
      for (let k = 0; k < 4; k++) {
        const fx = x + (jit(i, 10 + k) - 0.5) * 0.3;
        const fz = z + (jit(i, 15 + k) - 0.5) * 0.3;
        parts.push({ g: cyl(0.034, 0.034, 0.006, 7), p: [fx, y + 0.012, fz], c: k % 2 ? '#f4efe0' : '#e3dcf2' });
        parts.push({ g: cyl(0.013, 0.013, 0.008, 6), p: [fx, y + 0.014, fz], c: '#e0b04a' });
      }
    }
  }
  return parts;
}

/**
 * The fence round the tray, and with it the strings of bulbs and the small things on the forest floor: one
 * draw call for all that is solid, and one for everything that is lit.
 */
export function LogFence() {
  const [solid, lit] = useMemo(() => {
    const parts = fenceParts();
    const strings = stringParts();
    return [fuse([...parts.solid, ...strings.solid, ...floorParts(ARENA_THEMES.campsite.props)]), fuse([...parts.lit, ...strings.lit])];
  }, []);
  useEffect(
    () => () => {
      solid.dispose();
      lit.dispose();
    },
    [solid, lit],
  );
  return (
    <group>
      <Fused geo={solid} rough={0.9} />
      <Glow geo={lit} />
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** A flat four-sided piece through four points, as two triangles. */
function quadGeo(a: V3, b: V3, c: V3, d: V3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
  g.computeVertexNormals();
  return g;
}

function triGeo(a: V3, b: V3, c: V3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3));
  g.computeVertexNormals();
  return g;
}

/** How high the deck the tents stand on is. */
const DECK = WH + 0.07;

/** The corner of the fence itself: a square crib of logs, a deck of boards on it, and the pole a string of bulbs is tied to. */
function cornerCrib(left: boolean): Part[] {
  const parts: Part[] = [{ g: box(0.6, WH, 0.6), p: [0, WH / 2, 0], c: BARK_DARK }];
  for (let i = 0; i < 4; i++) {
    const y = 0.175 + i * 0.35;
    // Logs laid one way on one course and the other way on the next, their cut ends showing at the corners.
    const along = i % 2 === 0;
    for (const s of [-1, 1]) {
      parts.push({ g: logGeo(0.16, 0.72, i % 2 ? BARK : '#7c5a3e', i * 7 + s), p: along ? [0, y, s * 0.26] : [s * 0.26, y, 0], r: [0, along ? 0 : Math.PI / 2, 0] });
    }
  }
  // The deck: six boards.
  for (let i = 0; i < 6; i++) parts.push({ g: box(0.148, 0.04, 0.92), p: [(i - 2.5) * 0.154, WH + 0.045, 0], c: tone('#a88a62', i * 3.7 + (left ? 0 : 9), 0.07) });
  // The pole, at the back outer corner.
  const sx = left ? -1 : 1;
  parts.push(rod([sx * 0.43, WH, -0.13], [sx * 0.43, POLE_TOP, -0.13], 0.022, BARK, 0.016, 6));
  parts.push({ g: ball(0.03, 8, 6), p: [sx * 0.43, POLE_TOP + 0.02, -0.13], c: CUT });
  return parts;
}

/**
 * The ridge tent, on the far left corner: two slopes of mustard canvas
 * over a ridge pole, a cream band along the foot of each, the back
 * closed and the front leaning back so that the doorway shows from
 * overhead: its two flaps tied open and the lamplight inside between
 * them.
 */
export function ridgeTentParts(): { solid: Part[]; lit: Part[] } {
  const w = 0.39;
  const h = 0.5;
  const zf = 0.38;
  const zb = -0.38;
  const lean = 0.3;
  const y0 = DECK;
  const FL: V3 = [-w, y0, zf];
  const FR: V3 = [w, y0, zf];
  const BL: V3 = [-w, y0, zb];
  const BR: V3 = [w, y0, zb];
  const RF: V3 = [0, y0 + h, zf - lean];
  const RB: V3 = [0, y0 + h, zb + 0.08];
  const solid: Part[] = [
    { g: quadGeo(FL, RF, RB, BL), c: MUSTARD },
    { g: quadGeo(FR, BR, RB, RF), c: '#c8922f' },
    { g: triGeo(BL, RB, BR), c: '#b88428' },
  ];
  // The cream band along the foot of each slope, a hair proud of the canvas.
  const up = (a: V3, b: V3, t: number, lift = 0.004): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + lift, a[2] + (b[2] - a[2]) * t];
  for (const [f, b] of [[FL, BL], [FR, BR]] as [V3, V3][]) {
    solid.push({ g: quadGeo(up(f, RF, 0.12), up(f, RF, 0.26), up(b, RB, 0.26), up(b, RB, 0.12)), c: CREAM });
  }
  // The ridge pole, sticking out at both ends, and the two uprights at the door.
  solid.push(rod([0, y0 + h + 0.012, zb - 0.02], [0, y0 + h + 0.012, zf - lean + 0.06], 0.014, BARK, 0.014, 6));
  // The door flaps, tied back: a narrow triangle of canvas down each side of the doorway.
  const door = 0.5;
  const DL: V3 = [-w * door, y0, zf];
  const DR: V3 = [w * door, y0, zf];
  solid.push({ g: triGeo(FL, DL, RF), c: '#e0b04e' });
  solid.push({ g: triGeo(DR, FR, RF), c: '#e0b04e' });
  // A pair of boots left outside, and the lamplight on the boards in front of the door.
  for (const s of [-1, 1]) solid.push({ g: ball(0.5, 8, 6), p: [0.3 + s * 0.035, y0 + 0.02, 0.4], s: [0.05, 0.05, 0.09], c: '#6b4a30' });
  const lit: Part[] = [
    // The doorway itself: the inside of the tent, lit.
    { g: triGeo([DL[0], DL[1], DL[2] - 0.004], [DR[0], DR[1], DR[2] - 0.004], [RF[0], RF[1] - 0.03, RF[2] - 0.004]), c: LAMP },
    { g: triGeo([DL[0] * 0.55, y0, zf - 0.002], [DR[0] * 0.55, y0, zf - 0.002], [0, y0 + h * 0.62, zf - lean * 0.62 - 0.002]), c: LAMP_HOT },
  ];
  return { solid, lit };
}

/**
 * The dome tent, on the far right corner: a low round dome in gores of
 * two teals, a mustard cap where its two poles cross, and an arched
 * doorway toward the player with the lamplight in it.
 */
export function domeTentParts(): { solid: Part[]; lit: Part[] } {
  const R = 0.42;
  const squash = 0.82;
  const y0 = DECK;
  const dome = new THREE.SphereGeometry(R, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(1, squash, 1);
  const painted = paintByFace(dome, (x, _y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8 + 0.5) % 2 === 0 ? TEAL : '#5aa7b0'));
  const solid: Part[] = [{ g: painted, p: [0, y0, 0] }];
  // The two poles, crossing over the top.
  for (const turn of [Math.PI / 4, -Math.PI / 4]) {
    const g = new THREE.TorusGeometry(R + 0.006, 0.009, 4, 18, Math.PI);
    g.scale(1, squash, 1);
    solid.push({ g, p: [0, y0, 0], r: [0, turn, 0], c: '#2c3a40' });
  }
  solid.push({ g: cyl(0.1, 0.13, 0.03, 12), p: [0, y0 + R * squash + 0.005, 0], c: MUSTARD });
  solid.push({ g: ball(0.025, 8, 6), p: [0, y0 + R * squash + 0.035, 0], c: CREAM });
  // The doorway: an arch on the side toward the player, lying back along the dome, a cream hem round it.
  const arch = (w: number, h: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w, 0);
    s.lineTo(w, 0);
    s.absellipse(0, 0, w, h, 0, Math.PI, false, 0);
    return new THREE.ShapeGeometry(s, 10);
  };
  const tilt = -0.5;
  solid.push({ g: arch(0.22, 0.34), p: [0, y0, 0.5], r: [tilt, 0, 0], c: CREAM });
  // The porch over it: a hood of the same canvas from the dome out to the top of the arch.
  solid.push({ g: quadGeo([-0.2, y0 + 0.02, 0.5], [0.2, y0 + 0.02, 0.5], [0.17, y0 + 0.2, 0.34], [-0.17, y0 + 0.2, 0.34]), p: [0, -0.012, -0.012], c: '#35808c' });

  const lit: Part[] = [
    { g: arch(0.185, 0.3), p: [0, y0 + 0.002, 0.506], r: [tilt, 0, 0], c: LAMP },
    { g: arch(0.105, 0.19), p: [0, y0 + 0.003, 0.511], r: [tilt, 0, 0], c: LAMP_HOT },
  ];
  return { solid, lit };
}

function Tent({ left }: { left: boolean }) {
  const [solid, lit] = useMemo(() => {
    const tent = left ? ridgeTentParts() : domeTentParts();
    return [fuse([...cornerCrib(left), ...tent.solid]), fuse(tent.lit)];
  }, [left]);
  useEffect(
    () => () => {
      solid.dispose();
      lit.dispose();
    },
    [solid, lit],
  );
  return (
    <group>
      <Fused geo={solid} rough={0.85} />
      <Glow geo={lit} />
    </group>
  );
}

/** The far corners: the ridge tent on the left, the dome tent on the right. */
export function CampCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && <Tent left={left} />}</group>;
}

/* ── the lantern on the retreat's posts ───────────────────────────── */

/**
 * A big camp lantern on each of the retreat's two posts, seen from
 * straight above: these two are the things nearest the camera, so each
 * is a round cap with a ring of lit glass round it and nothing taller.
 * It is carried on a bracket in toward the board, because the posts
 * stand at the very edge of what a phone shows.
 */
export function CampLantern({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostLantern cap={left ? theme.retreat.canopy : TEAL} left={left} />}</group>;
}

function PostLantern({ cap, left }: { cap: string; left: boolean }) {
  const [solid, lit] = useMemo(() => {
    const dx = left ? 0.34 : -0.34;
    const at: V3 = [dx, 1.3, 0.28];
    const y = at[1];
    const solidParts: Part[] = [
      rod([0, 1.2, 0], [dx, y, at[2]], 0.03, IRON, 0.03, 6),
      ...cutTop(0.1).map((part) => ({ ...part, p: [0, 1.4 + (part.p?.[1] ?? 0), 0] as V3 })),
      { g: cyl(0.2, 0.22, 0.04, 16), p: [at[0], y + 0.02, at[2]], c: IRON },
      // The cap, with the vent on top of it, and the wire handle folded down across it.
      { g: cyl(0.1, 0.19, 0.06, 16), p: [at[0], y + 0.2, at[2]], c: cap },
      { g: cyl(0.19, 0.19, 0.016, 16), p: [at[0], y + 0.165, at[2]], c: cap },
      { g: cyl(0.05, 0.06, 0.04, 10), p: [at[0], y + 0.245, at[2]], c: IRON },
      { g: hoop(0.2, 0.011, 18, 4), p: [at[0], y + 0.175, at[2]], r: [0.25, left ? 0.5 : -0.5, 0], c: '#c9ced2' },
    ];
    const litParts: Part[] = [
      { g: cyl(0.14, 0.2, 0.13, 16), p: [at[0], y + 0.105, at[2]], c: LAMP },
      { g: cyl(0.2, 0.2, 0.012, 16), p: [at[0], y + 0.046, at[2]], c: LAMP_HOT },
    ];
    return [fuse(solidParts), fuse(litParts)];
  }, [cap, left]);
  useEffect(
    () => () => {
      solid.dispose();
      lit.dispose();
    },
    [solid, lit],
  );
  return (
    <group>
      <Fused geo={solid} rough={0.6} />
      <Glow geo={lit} />
    </group>
  );
}

/* ── the lake ─────────────────────────────────────────────────────── */

const LAKE_VERTEX = `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/*
  A lake at dusk, with a shore. Worked out from where each bit of it is
  in the world: how far out from the water's edge (campsitePlace.ts,
  shoreZ, the same sum) decides everything. On the land side a band of
  sand, dry and pale at the grass and darker where it is wet; then a
  thin line of foam that comes and goes; then clear shallows over the
  sand, going down through teal into deep blue; and on the deep water
  the last of the sunset lying in broad soft streaks that slide.
*/
const LAKE_FRAGMENT = `
  uniform float uTime;
  uniform float uSand;
  uniform vec3 uSandDry;
  uniform vec3 uSandWet;
  uniform vec3 uShallow;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  uniform vec3 uSky;
  uniform vec3 uFoam;
  varying vec3 vWorld;

  float shoreZ(float x) {
    return -7.0 + 1.1 * smoothstep(1.5, 3.3, x) - 2.6 * (1.0 - smoothstep(-3.3, -1.7, x)) + 0.1 * sin(x * 2.1 + 0.4) + 0.06 * sin(x * 5.3 + 1.0);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    float x = vWorld.x;
    float z = vWorld.z;
    float t = uTime;
    // How far out into the water this is (negative: up the beach). The edge slopes where it comes round
    // into the bay, so the distance is taken square to it.
    float slope = (shoreZ(x + 0.05) - shoreZ(x - 0.05)) / 0.1;
    float d = (shoreZ(x) - z) / sqrt(1.0 + slope * slope);

    float speck = hash(floor(vWorld.xz * 34.0));
    vec3 sand = mix(uSandDry, uSandWet, smoothstep(-0.26, -0.02, d)) * (0.94 + 0.1 * speck);

    float swell = 0.5 + 0.25 * sin(x * 1.3 + t * 0.25 + sin(z * 0.9) * 1.2) + 0.25 * sin(z * 1.7 - t * 0.2 + x * 0.5);
    float depth = d + 0.12 * (swell - 0.5);
    vec3 water = mix(uShallow, uMid, smoothstep(0.1, 0.7, depth));
    water = mix(water, uDeep, smoothstep(0.55, 2.0, depth));
    // Broad slow swells of lighter and deeper water, so that the deep is not one flat blue.
    water *= 0.9 + 0.2 * swell;
    // Right at the edge the sand shows through the water.
    water = mix(sand * vec3(0.72, 0.86, 0.88), water, smoothstep(0.0, 0.3, depth));

    // The last of the sunset on it: broad soft dashes, in patches, sliding.
    vec2 q = vec2(x, z) + 0.03 * vec2(sin(z * 1.9 + t * 0.5), sin(x * 1.3 - t * 0.4));
    // Short level dashes in rows, each row broken in its own places, the way a low sun lies on still water.
    float v = q.y * 6.0;
    float row = floor(v);
    float u = q.x * 1.5 + hash(vec2(row, 3.0)) * 9.0 + t * 0.05 * (hash(vec2(row, 8.0)) - 0.5);
    float cell = floor(u);
    float lit = step(0.74, hash(vec2(cell, row)));
    float len = 0.16 + 0.3 * hash(vec2(cell + 5.0, row));
    float dash = smoothstep(0.34, 0.16, abs(fract(v) - 0.5)) * smoothstep(len, len - 0.12, abs(fract(u) - 0.5));
    float glint = lit * dash * smoothstep(0.35, 0.9, depth) * (0.6 + 0.4 * swell);
    water = mix(water, uSky, glint * 0.3);
    // Far out, the water takes the colour of the sky it lies under: the afterglow, along the top of the picture.
    water = mix(water, uSky, smoothstep(-8.6, -11.2, z) * 0.42);

    // The foam: a thin pale line that breathes in and out along the edge, and a fainter one behind it.
    float lap = 0.05 + 0.035 * sin(t * 0.7 + x * 2.3);
    float foam = smoothstep(0.05, 0.015, abs(d - lap)) * 0.85 + smoothstep(0.035, 0.01, abs(d - lap - 0.16)) * 0.3;

    vec3 color = mix(sand, water, smoothstep(-0.015, 0.02, d));
    color = mix(color, uFoam, foam);
    // The sand thins out into the grass in a soft ragged edge.
    float alpha = smoothstep(-uSand, -uSand + 0.2 + 0.1 * hash(floor(vWorld.xz * 9.0)), d);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The sheet the lake is drawn on: everything beyond the camper van, and round to the right of it. */
export const LAKE = { x0: -6, x1: 6, zNear: -5.2, zFar: -12 } as const;

function Lake() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: LAKE_VERTEX,
        fragmentShader: LAKE_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uSand: { value: SAND },
          uSandDry: { value: new THREE.Color('#dcc798') },
          uSandWet: { value: new THREE.Color('#a48f68') },
          uShallow: { value: new THREE.Color('#5a9c9c') },
          uMid: { value: new THREE.Color('#44698a') },
          uDeep: { value: new THREE.Color('#38487a') },
          uSky: { value: new THREE.Color('#f8cdb0') },
          uFoam: { value: new THREE.Color('#eef5f0') },
        },
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => {
    LIVE.add(material);
    return () => {
      LIVE.delete(material);
      material.dispose();
    };
  }, [material]);
  const w = LAKE.x1 - LAKE.x0;
  const d = LAKE.zNear - LAKE.zFar;
  return (
    <mesh position={[(LAKE.x0 + LAKE.x1) / 2, GROUND + 0.012, (LAKE.zNear + LAKE.zFar) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={material} renderOrder={1}>
      <planeGeometry args={[w, d]} />
    </mesh>
  );
}

/* ── the strings of bulbs ─────────────────────────────────────────── */

const BULBS = [LAMP, '#ffe9b8', '#ffc98a', LAMP, '#fff1c8'];

/** The strings: a sagging wire from one tie to the next, and the bulbs hanging on it. */
export function stringParts(): { solid: Part[]; lit: Part[] } {
  const solid: Part[] = [];
  const lit: Part[] = [];
  STRINGS.forEach((s, k) => {
    const at = (t: number): V3 => [
      s.from[0] + (s.to[0] - s.from[0]) * t,
      s.from[1] + (s.to[1] - s.from[1]) * t - s.sag * 4 * t * (1 - t),
      s.from[2] + (s.to[2] - s.from[2]) * t,
    ];
    const N = 8;
    for (let i = 0; i < N; i++) solid.push(rod(at(i / N), at((i + 1) / N), 0.007, '#3a3530', 0.007, 4));
    for (let i = 0; i < s.bulbs; i++) {
      const p = at((i + 0.5) / s.bulbs);
      solid.push({ g: cyl(0.016, 0.016, 0.03, 6), p: [p[0], p[1] - 0.02, p[2]], c: '#3a3530' });
      lit.push({ g: ball(0.042, 8, 6), p: [p[0], p[1] - 0.07, p[2]], s: [1, 1.25, 1], c: BULBS[(i + k * 2) % BULBS.length] });
    }
  });
  return { solid, lit };
}

/** What lies round the fence that is not a prop: the lake with its shore. (The strings of bulbs are drawn with the fence.) */
export function CampBackdrop() {
  return <Lake />;
}

/* ── what stands on the forest floor ──────────────────────────────── */

/** A dark soft patch on the ground under something: its shadow, thrown away from the low sun. */
function shadow(rx: number, rz: number, at: [number, number] = [0, 0]): Part {
  return { g: cyl(1, 1, 0.004, 18), p: [at[0] - rx * 0.28, GROUND + 0.008, at[1] - rz * 0.3], s: [rx, 1, rz], c: '#2c5244' };
}

/** One tier of a pine's boughs: a low cone whose rim goes in and out, so that from overhead it is a star. */
function boughs(r: number, h: number, points: number, turn: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, points * 2, 1, true);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0) continue;
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const k = Math.round(((a + Math.PI) / (Math.PI * 2)) * points * 2);
    // Every other point of the rim is a bough's tip; the ones between are drawn well in, and droop less.
    const tip = k % 2 === 0;
    const reach = tip ? 1 + (jit(seed + (k % (points * 2)), 1) - 0.5) * 0.14 : 0.56;
    pos.setX(i, pos.getX(i) * reach);
    pos.setZ(i, pos.getZ(i) * reach);
    pos.setY(i, y + (tip ? -h * 0.1 : h * 0.2));
  }
  g.rotateY(turn);
  g.computeVertexNormals();
  return g;
}

/** What a pine is made of, standing on the ground at the origin: `size` is how far its lowest boughs reach. */
export function pineParts(seed: number, size = 0.52): Part[] {
  const parts: Part[] = [shadow(size * 1.05, size * 0.95), { g: cyl(0.06, 0.085, 0.5, 8), p: [0, GROUND + 0.25, 0], c: BARK_DARK }];
  // Five tiers, each a star of nine boughs turned a little from the one under it, darkest at the foot and
  // lightest at the top, where the low sun still reaches.
  const hues = ['#285a46', '#30684f', '#3a775a', '#488864', '#5c9c72'];
  for (let i = 0; i < 5; i++) {
    const r = size * (1 - i * 0.19);
    const g = boughs(r, 0.3, 9, jit(seed, i + 1) * 6.28, seed * 3 + i);
    tmpColor.set(hues[i]);
    const shadeHex = `#${tmpColor.clone().multiplyScalar(0.84).getHexString()}`;
    // Each bough has a lit flank and a shaded one, so the star reads as boughs and not as a cog.
    parts.push({ g: paintByFace(g, (x, _y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 18 + jit(seed, i + 1) * 2.86 + 0.5) % 2 === 0 ? hues[i] : shadeHex)), p: [0, GROUND + 0.4 + i * 0.2, 0], flat: true });
  }
  parts.push({ g: ball(0.03, 6, 5), p: [0, GROUND + 1.34, 0], c: '#7ab088' });
  return parts;
}

/**
 * A pine, designed from above: five tiers of boughs, each a star turned
 * a little from the one under it and a shade lighter, a trunk, and its
 * shadow on the ground.
 */
export function TallPine({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(pineParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.95} />;
}

const WEATHERED = '#a48a6a';

/**
 * The picnic table, end on to the fence: a top of five weathered boards
 * on two A-frames, a bench along each side, and supper left on it (a
 * tray for the hot dogs, a plate, mugs and a lantern, lit, at the near
 * end, a bag of marshmallows on the bench). The far end is kept clear:
 * it is where the raccoon jumps up (campsiteLife.tsx).
 */
export function PicnicTable({ seed }: { seed: number }) {
  const [solid, lit] = useMemo(() => {
    const L = 1.3;
    const top = GROUND + 0.5;
    const parts: Part[] = [shadow(0.62, 0.78)];
    for (let i = 0; i < 5; i++) parts.push({ g: box(0.106, 0.035, L), p: [(i - 2) * 0.112, top, 0], c: tone(WEATHERED, seed + i * 3.3, 0.07) });
    for (const s of [-1, 1]) {
      parts.push({ g: box(0.15, 0.035, L), p: [s * 0.4, top - 0.2, 0], c: tone('#97805f', seed + s * 5, 0.06) });
      for (const z of [-0.45, 0.45]) {
        // An A-frame: two legs splayed out under the bench, a cross piece under the top.
        parts.push(rod([s * 0.12, top - 0.02, z], [s * 0.44, GROUND, z], 0.03, '#7a6548', 0.03, 5));
      }
    }
    for (const z of [-0.45, 0.45]) {
      parts.push({ g: box(0.86, 0.04, 0.05), p: [0, top - 0.22, z], c: '#7a6548' });
      parts.push({ g: box(0.5, 0.04, 0.05), p: [0, top - 0.035, z], c: '#7a6548' });
    }
    const y = top + 0.018;
    // The enamel tray the hot dogs lie on (the hot dogs themselves are the raccoon's to take: campsiteLife.tsx), cream with a blue rim.
    const fz = FOOD.z - TABLE.z;
    parts.push({ g: box(0.44, 0.012, 0.34), p: [0, y + 0.006, fz], c: '#f1ead8' });
    for (const s of [-1, 1]) {
      parts.push({ g: box(0.014, 0.02, 0.34), p: [s * 0.22, y + 0.01, fz], c: '#4a6fa0' });
      parts.push({ g: box(0.454, 0.02, 0.014), p: [0, y + 0.01, fz + s * 0.17], c: '#4a6fa0' });
    }
    // At the near end: an enamel plate, cream with a blue rim, and two mugs.
    parts.push({ g: cyl(0.085, 0.07, 0.012, 14), p: [-0.15, y + 0.006, 0.55], c: '#f1ead8' });
    parts.push({ g: hoop(0.083, 0.008, 16, 4), p: [-0.15, y + 0.013, 0.55], c: '#4a6fa0' });
    for (const [x, z] of [[0.0, 0.59], [0.21, 0.6]] as const) {
      parts.push({ g: cyl(0.035, 0.03, 0.06, 10), p: [x, y + 0.03, z], c: TEAL });
      parts.push({ g: cyl(0.027, 0.027, 0.006, 10), p: [x, y + 0.061, z], c: '#5a3a26' });
    }
    // The bag of marshmallows, open on the outer bench, a few spilled out of it.
    const by = top - 0.2 + 0.018;
    parts.push({ g: box(0.11, 0.07, 0.17), p: [-0.4, by + 0.035, 0.3], r: [0, 0.2, 0], c: '#e9a6b4' });
    for (let i = 0; i < 5; i++) {
      parts.push({ g: cyl(0.022, 0.022, 0.03, 8), p: [-0.44 + jit(seed + i, 1) * 0.08, by + 0.015, 0.02 + jit(seed + i, 2) * 0.16], r: [jit(seed + i, 3) > 0.5 ? Math.PI / 2 : 0, jit(seed + i, 4) * 3, 0], c: '#fbf6ea' });
    }
    const lamp = lanternParts([0.13, y, 0.52], 0.95);
    parts.push(...lamp.solid);
    return [fuse(parts), fuse(lamp.lit)];
  }, [seed]);
  useEffect(
    () => () => {
      solid.dispose();
      lit.dispose();
    },
    [solid, lit],
  );
  return (
    <group>
      <Fused geo={solid} rough={0.9} />
      <Glow geo={lit} />
    </group>
  );
}

/**
 * The cooler: a teal box with a white lid, a handle folded down across
 * it and a latch on the front, a tin mug and a jar left on top and
 * three green apples on the ground at its far end. (It is the cooler the raccoon
 * comes to sniff at.)
 */
export function CampCooler({ color = TEAL, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const y0 = GROUND;
    const parts: Part[] = [
      shadow(0.46, 0.36),
      { g: box(0.62, 0.34, 0.42), p: [0, y0 + 0.17, 0], c: color },
      { g: box(0.64, 0.02, 0.44), p: [0, y0 + 0.24, 0], c: '#2f7482' },
      { g: box(0.66, 0.07, 0.46), p: [0, y0 + 0.375, 0], c: '#f4efe2' },
      { g: box(0.5, 0.012, 0.3), p: [0, y0 + 0.412, 0], c: '#e6dfcd' },
      // The handle, folded down along the front edge of the lid, and the latch.
      { g: box(0.44, 0.02, 0.03), p: [0, y0 + 0.42, 0.19], c: '#c9ced2' },
      { g: box(0.08, 0.1, 0.02), p: [0, y0 + 0.3, 0.215], c: '#c9ced2' },
      // A tin mug and a jam jar on the lid.
      { g: cyl(0.04, 0.035, 0.07, 10), p: [-0.17, y0 + 0.45, -0.06], c: '#e9e4d6' },
      { g: hoop(0.04, 0.007, 10, 4), p: [-0.17, y0 + 0.485, -0.06], c: '#4a6fa0' },
      { g: cyl(0.045, 0.045, 0.09, 10), p: [0.16, y0 + 0.46, 0.02], c: '#c98a4a' },
      { g: cyl(0.048, 0.048, 0.02, 10), p: [0.16, y0 + 0.51, 0.02], c: '#f1ead8' },
    ];
    // Three apples in a string bag, on the ground at its far end.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.28 + jit(seed, 1);
      parts.push({ g: ball(0.055, 8, 6), p: [0.02 + Math.cos(a) * 0.055, y0 + 0.055, -0.32 + Math.sin(a) * 0.055], c: i === 1 ? '#b9c46a' : '#c8d27c' });
    }
    return fuse(parts);
  }, [color, seed]);
  return <Fused geo={geo} rough={0.55} />;
}

/**
 * Firewood: split logs stacked three, two and one between two stakes,
 * their pale cut ends toward the player, a few more thrown down beside
 * the stack and a bundle of kindling tied with string.
 */
export function LogStack({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const y0 = GROUND;
    const R = 0.085;
    const parts: Part[] = [shadow(0.42, 0.44)];
    const rows = [3, 2, 1];
    rows.forEach((n, row) => {
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * R * 2.02;
        parts.push({ g: logGeo(R, 0.5 + (jit(seed + row * 3 + i, 1) - 0.5) * 0.08, row === 1 ? '#7c5a3e' : BARK, seed + row * 3 + i), p: [x, y0 + R + row * R * 1.75, (jit(seed + i, row + 5) - 0.5) * 0.04], r: [0, Math.PI / 2, 0] });
      }
    });
    for (const s of [-1, 1]) parts.push({ g: cyl(0.022, 0.026, 0.42, 6), p: [s * (R * 3.1 + 0.02), y0 + 0.21, 0], c: BARK_DARK });
    // Two more lying on the ground beyond it, one across the other.
    parts.push({ g: logGeo(R * 0.9, 0.46, BARK, seed + 20), p: [0.03, y0 + R * 0.9, -0.5], r: [0, 0.5 + jit(seed, 2) * 0.4, 0] });
    parts.push({ g: logGeo(R * 0.8, 0.4, '#7c5a3e', seed + 21), p: [-0.08, y0 + R * 2.3, -0.48], r: [0.12, -0.5, 0] });
    // The kindling, at the near end: a bundle of thin sticks with a string round it.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28;
      parts.push({ g: logGeo(0.018, 0.34, '#9a7a55', seed + 30 + i), p: [Math.cos(a) * 0.028, y0 + 0.05 + Math.sin(a) * 0.028, 0.48], r: [0, 0.2, 0] });
    }
    parts.push({ g: cyl(0.052, 0.052, 0.02, 8), p: [0, y0 + 0.05, 0.48], r: [0, 0.2, Math.PI / 2], c: ROPE });
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.95} />;
}

/**
 * The stump the owl sits on (campsiteLife.tsx puts the owl there): tall,
 * its bark in ridges, three roots spread at its foot, a bracket of
 * toadstools on one side and its cut top pale.
 */
export function OwlStump({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const height = OWL.perch;
    const y0 = GROUND;
    const h = height - y0;
    const bark = new THREE.CylinderGeometry(0.2, 0.27, h, 12, 1, true);
    const parts: Part[] = [
      shadow(0.48, 0.44),
      { g: paintByFace(bark, (x, _y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 12 + 1e-4) % 2 === 0 ? BARK : BARK_DARK)), p: [0, y0 + h / 2, 0] },
      ...cutTop(0.2).map((part) => ({ ...part, p: [0, height + (part.p?.[1] ?? 0), 0] as V3 })),
    ];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.28 + jit(seed, 1) * 2;
      parts.push({ g: ball(0.5, 8, 6), p: [Math.cos(a) * 0.27, y0 + 0.05, Math.sin(a) * 0.27], r: [0, -a, 0], s: [0.34, 0.14, 0.16], c: BARK_DARK });
    }
    // Toadstools at its foot, toward the player: tan caps with a cream stalk.
    for (const [x, z, r] of [[0.16, 0.34, 0.07], [0.04, 0.4, 0.05], [0.27, 0.27, 0.04]] as const) {
      parts.push({ g: cyl(r * 0.3, r * 0.35, r * 1.4, 6), p: [x, y0 + r * 0.7, z], c: '#efe6d0' });
      parts.push({ g: ball(r, 10, 6), p: [x, y0 + r * 1.4, z], s: [1, 0.55, 1], c: '#c9955a' });
    }
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.95} />;
}

/** A folding camp chair standing on the origin and facing +x: a canvas seat and back on a crossed frame. */
function chairParts(canvas: string, at: V3, turn: number): Part[] {
  const y0 = GROUND;
  const g = fuse([
    { g: box(0.3, 0.02, 0.32), p: [0, y0 + 0.24, 0], r: [0, 0, 0.08], c: canvas },
    { g: box(0.03, 0.3, 0.32), p: [-0.19, y0 + 0.4, 0], r: [0, 0, 0.42], c: canvas },
    // The arms, and the crossed legs under it.
    { g: box(0.3, 0.018, 0.035), p: [-0.01, y0 + 0.34, 0.175], c: '#c9ced2' },
    { g: box(0.3, 0.018, 0.035), p: [-0.01, y0 + 0.34, -0.175], c: '#c9ced2' },
    rod([-0.17, y0 + 0.34, 0.17], [0.15, y0, 0.17], 0.012, '#8a9096', 0.012, 4),
    rod([0.15, y0 + 0.34, 0.17], [-0.17, y0, 0.17], 0.012, '#8a9096', 0.012, 4),
    rod([-0.17, y0 + 0.34, -0.17], [0.15, y0, -0.17], 0.012, '#8a9096', 0.012, 4),
    rod([0.15, y0 + 0.34, -0.17], [-0.17, y0, -0.17], 0.012, '#8a9096', 0.012, 4),
  ]);
  return [{ g, p: at, r: [0, turn, 0] }];
}

/**
 * Two folding camp chairs turned toward the board, one mustard and one
 * teal, a crate between them with a flask and two mugs on it, and a
 * guitar laid down beside them.
 */
export function CampChairs({ color = MUSTARD, seed, out }: { color?: string; seed: number; out: number }) {
  const geo = useBuilt(() => {
    const y0 = GROUND;
    // `out` is +1 on the right of the board and -1 on the left: the chairs face the other way, in toward it.
    const face = out > 0 ? Math.PI : 0;
    const parts: Part[] = [
      shadow(0.5, 0.75),
      ...chairParts(color, [0.02 * out, 0, -0.42], face + 0.25 * out),
      ...chairParts(TEAL, [0.04 * out, 0, 0.44], face - 0.2 * out),
      // The crate, and what is on it.
      { g: box(0.24, 0.2, 0.24), p: [-0.06 * out, y0 + 0.1, 0.0], r: [0, 0.2, 0], c: '#a88a62' },
      { g: box(0.26, 0.02, 0.26), p: [-0.06 * out, y0 + 0.205, 0.0], r: [0, 0.2, 0], c: '#c2a67c' },
      { g: cyl(0.035, 0.04, 0.16, 10), p: [-0.1 * out, y0 + 0.29, -0.04], c: '#b5653a' },
      { g: cyl(0.028, 0.035, 0.03, 10), p: [-0.1 * out, y0 + 0.385, -0.04], c: '#e9e4d6' },
      { g: cyl(0.03, 0.026, 0.05, 10), p: [-0.01 * out, y0 + 0.24, 0.06], c: '#e9e4d6' },
    ];
    // The guitar, lying on the ground beyond the chairs: a body in two rounds, the sound hole, the neck and the head.
    const gx = 0.2 * out;
    const gz = 0.02;
    const guitar = fuse([
      { g: cyl(0.13, 0.13, 0.04, 16), p: [0, 0.02, 0.1], c: '#c98a4a' },
      { g: cyl(0.1, 0.1, 0.04, 16), p: [0, 0.02, -0.06], c: '#c98a4a' },
      { g: cyl(0.04, 0.04, 0.042, 12), p: [0, 0.021, 0.03], c: '#4a3020' },
      { g: box(0.035, 0.03, 0.34), p: [0, 0.03, -0.3], c: '#6b4a30' },
      { g: box(0.06, 0.03, 0.09), p: [0, 0.03, -0.5], c: '#4a3020' },
      { g: box(0.07, 0.012, 0.025), p: [0, 0.046, 0.14], c: '#4a3020' },
    ]);
    parts.push({ g: guitar, p: [gx, y0, gz + 0.86], r: [0, 2.2 + jit(seed, 1) * 0.3, 0] });
    return fuse(parts);
  }, [color, seed, out]);
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * The family's backpacks, put down in a heap: three packs with a pocket
 * and two straps each, a rolled sleeping bag strapped tight and a
 * rolled mat.
 */
export function PackPile({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const y0 = GROUND;
    const parts: Part[] = [shadow(0.46, 0.52)];
    const pack = (at: V3, turn: number, size: number, hue: string, trim: string) => {
      const g = fuse([
        { g: ball(0.5, 10, 8), p: [0, 0.14, 0], s: [0.3, 0.3, 0.42], c: hue },
        { g: ball(0.5, 8, 6), p: [0, 0.25, 0.08], s: [0.2, 0.12, 0.2], c: trim },
        { g: box(0.2, 0.012, 0.03), p: [0, 0.305, 0.08], c: '#f1ead8' },
        { g: box(0.035, 0.02, 0.36), p: [-0.07, 0.275, -0.06], r: [0.12, 0, 0], c: trim },
        { g: box(0.035, 0.02, 0.36), p: [0.07, 0.275, -0.06], r: [0.12, 0, 0], c: trim },
        { g: hoop(0.03, 0.008, 8, 4), p: [0, 0.2, -0.21], r: [Math.PI / 2, 0, 0], c: '#f1ead8' },
      ]);
      g.scale(size, size, size);
      parts.push({ g, p: at, r: [0, turn, 0] });
    };
    pack([0.0, y0, -0.28], 0.3 + jit(seed, 1) * 0.3, 1.0, '#b5653a', '#8f4c2a');
    pack([-0.04, y0, 0.1], -0.5, 0.86, '#6f7f4a', '#55633a');
    pack([0.06, y0, 0.42], 1.9, 0.72, '#5f78a8', '#47598a');
    // The sleeping bag, rolled, two straps round it; and the mat.
    const roll = cyl(0.1, 0.1, 0.34, 12);
    roll.rotateZ(Math.PI / 2);
    parts.push({ g: roll, p: [0.02, y0 + 0.1, 0.72], r: [0, 0.25, 0], c: MUSTARD });
    for (const s of [-1, 1]) {
      const strap = cyl(0.104, 0.104, 0.03, 12);
      strap.rotateZ(Math.PI / 2);
      parts.push({ g: strap, p: [0.02 + s * 0.09, y0 + 0.1, 0.72 - s * 0.023], r: [0, 0.25, 0], c: '#4a3a2c' });
    }
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.85} />;
}

/**
 * A canoe lying on the water, its bow toward +z: a cedar hull, pale
 * inside, two thwarts across it and a rib at each end.
 */
export function canoeParts(hull = '#b9773f', inside = '#e2c08a'): Part[] {
  const outer = new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const g = paintByFace(outer, (_x, y) => (y > -0.12 ? hull : '#9a5f30'));
  // The inside: the same shape turned over and set down in it, so the canoe is hollow from above.
  const well = new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  return [
    { g, p: [0, 0.1, 0], s: [0.3, 0.2, 0.98] },
    { g: well, p: [0, 0.098, 0], s: [0.24, 0.12, 0.88], c: inside },
    { g: hoop(0.5, 0.02, 20, 4), p: [0, 0.1, 0], s: [0.3, 1, 0.98], c: '#8a5428' },
    { g: box(0.26, 0.016, 0.045), p: [0, 0.09, 0.2], c: '#8a5428' },
    { g: box(0.24, 0.016, 0.045), p: [0, 0.09, -0.22], c: '#8a5428' },
  ];
}

/**
 * The jetty in the bay: boards laid across on four piles, going out
 * from the sand into the water, a lamp on a post at its far end (lit),
 * a pail on it, and a canoe tied alongside with its paddle laid in it.
 */
export function CampJetty({ seed }: { seed: number }) {
  const [solid, lit] = useMemo(() => {
    const y0 = GROUND;
    const deck = y0 + 0.11;
    const parts: Part[] = [{ g: cyl(1, 1, 0.004, 12), p: [-0.08, y0 + 0.016, -0.2], s: [0.3, 1, 0.8], c: '#1f3f5c' }];
    const from = 0.75;
    const to = -0.85;
    const n = 15;
    for (let i = 0; i < n; i++) {
      const z = from + ((i + 0.5) / n) * (to - from);
      parts.push({ g: box(0.44 + (jit(seed + i, 1) - 0.5) * 0.04, 0.03, (from - to) / n - 0.012), p: [(jit(seed + i, 2) - 0.5) * 0.02, deck, z], c: tone('#a08868', seed + i * 2.3, 0.09) });
    }
    for (const sx of [-1, 1]) {
      parts.push({ g: box(0.035, 0.05, from - to), p: [sx * 0.19, deck - 0.035, (from + to) / 2], c: '#6f5a42' });
      for (const z of [-0.78, -0.05]) {
        parts.push({ g: cyl(0.045, 0.05, 0.34, 8), p: [sx * 0.24, y0 + 0.12, z], c: '#6f5a42' });
        parts.push({ g: cyl(0.045, 0.045, 0.01, 8), p: [sx * 0.24, y0 + 0.295, z], c: '#9a8468' });
      }
    }
    // The lamp post at the far end, on the right-hand pile.
    parts.push(rod([0.16, deck, -0.7], [0.16, y0 + 0.92, -0.7], 0.02, BARK_DARK, 0.016, 6));
    parts.push(rod([0.16, y0 + 0.9, -0.7], [0.04, y0 + 0.93, -0.7], 0.012, BARK_DARK, 0.012, 5));
    const lamp = lanternParts([0.04, y0 + 0.69, -0.7], 0.95);
    parts.push(...lamp.solid);
    // A pail, and a coil of rope.
    parts.push({ g: cyl(0.065, 0.05, 0.1, 10), p: [-0.1, deck + 0.065, 0.3], c: '#c9ced2' });
    parts.push({ g: cyl(0.055, 0.055, 0.006, 10), p: [-0.1, deck + 0.112, 0.3], c: '#5a7f9a' });
    parts.push({ g: hoop(0.07, 0.016, 12, 4), p: [0.1, deck + 0.03, 0.05], c: ROPE });
    parts.push({ g: hoop(0.045, 0.016, 10, 4), p: [0.1, deck + 0.045, 0.05], c: ROPE });
    // The canoe, tied alongside on the side toward the van, and its paddle lying in it.
    const canoe = fuse([
      ...canoeParts(),
      rod([0.03, 0.12, -0.3], [-0.02, 0.13, 0.26], 0.012, '#d9c49c', 0.012, 5),
      { g: box(0.07, 0.012, 0.16), p: [-0.025, 0.13, 0.33], r: [0, -0.08, 0], c: '#d9c49c' },
    ]);
    parts.push({ g: canoe, p: [-0.47, y0, -0.3], r: [0, 0.12, 0] });
    parts.push(rod([-0.24, y0 + 0.28, -0.05], [-0.42, y0 + 0.12, 0.1], 0.007, ROPE, 0.007, 4));
    return [fuse(parts), fuse(lamp.lit)];
  }, [seed]);
  useEffect(
    () => () => {
      solid.dispose();
      lit.dispose();
    },
    [solid, lit],
  );
  return (
    <group>
      <Fused geo={solid} rough={0.85} />
      <Glow geo={lit} />
    </group>
  );
}
