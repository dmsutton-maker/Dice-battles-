import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';
import { CROSSING, GROUND, jit, SEMAPHORE, SIGNAL_RAISE, signalAt, TRACK, trackAt, TRACK_LENGTH, PLATFORMS, WALL_MID } from './trainstationPlace';

/*
  The Train Station's own pieces (coin shop, built 14 Dec 2026): the
  platform's edge that is its walls, cream stone coping with a green
  iron fence along it, lamp posts with two lit globes each and troughs
  of flowers between them; the signal box on one far corner, its
  semaphore arm out over the line, and the water tower on the other;
  the railway line that runs round the outside of it all on sleepers
  and ballast, with the level crossing where a little road comes in;
  a pocket watch and a conductor's cap on the retreat's posts; and what
  stands on the grass: a bench, a luggage cart, tubs of flowers, milk
  churns, a goods wagon on a siding and the sign at the crossing. The
  train, its steam, the crossing gate and the station master are the
  life's (trainstationLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a lamp post is a green bar with a lit globe at each end,
  a water tower is a green cone on a ring of staves, a bench is its
  slats.

  Everything that stands still is fused into one geometry per piece
  with its colors on the vertices, so a piece is one draw call. Placed
  from a hash of where it stands, never the random function, so the
  station is the same every round.

  Colors: cream and a deep railway green (far darker and greyer than
  the Green face), brick, brass, slate and steel, and flowers in pale
  pinks, white and butter. No lettering and no numbers anywhere: the
  watch has plain ticks, the crossing sign is a blank cross.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const PI = Math.PI;

export const CREAM = '#efe6cf';
export const STONE = '#c9b98f';
export const GREEN = '#3f7a62';
export const GREEN_DEEP = '#2f5f4c';
export const BRICK = '#a8644c';
export const BRASS = '#c9a24e';
export const STEEL = '#aab0b8';
export const TIMBER = '#7a5a40';
export const BALLAST = '#a59a88';
export const BLACK = '#2a2c30';
export const GLOBE = '#fff3cf';
export const LEATHER = '#a8744a';
export const NAVY = '#2c3a5c';
/** What is in flower: all pale, none a face color. */
export const BLOOMS = ['#eba9b0', '#fbf6ea', '#f0d98a', '#d9a0c0', '#f4c4a8'];
const LEAF = '#5c9a5a';
const SIGNAL_RED = '#b8503c';

const tmpColor = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two boards are quite alike. */
export function tone(hex: string, seed: number, spread = 0.06): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

function Fused({ geo, rough = 0.75 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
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

/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 16): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}

/** Moves a list of parts as one: turned about the upright by `yaw`, then set down at `at`. */
function moved(parts: Part[], at: V3, yaw = 0, scale = 1): Part {
  const g = fuse(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  if (yaw) g.rotateY(yaw);
  g.translate(at[0], at[1], at[2]);
  return { g };
}

/** Props are mounted on the tray's own zero (ThemedArena.tsx); the grass is a hand lower. This stands a piece on the grass. */
function grounded(parts: Part[]): THREE.BufferGeometry {
  const g = fuse(parts);
  g.translate(0, GROUND, 0);
  return g;
}

/* ── flowers, trunks and other small things ───────────────────────── */

/**
 * A clump of flowers on the origin: leaves, and blooms over them, `r` across.
 * `small` is for the clumps in the wall's troughs, which a phone draws four
 * points wide, thirty of them: the same clump in a third of the triangles.
 */
export function flowerParts(r: number, seed: number, count = 7, small = false): Part[] {
  const parts: Part[] = [{ g: small ? ball(0.5, 7, 4) : ball(0.5, 9, 6), p: [0, r * 0.3, 0], s: [r * 2, r * 0.9, r * 2], c: tone(LEAF, seed, 0.08) }];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * PI * 2 + jit(seed, i) * 0.8;
    const d = i === 0 ? 0 : r * (0.45 + jit(seed, i + 9) * 0.4);
    const size = r * (0.24 + jit(seed, i + 20) * 0.1);
    const hue = BLOOMS[Math.floor(jit(seed, i + 30) * BLOOMS.length)];
    const y = r * 0.62 + (i === 0 ? r * 0.12 : 0) - d * 0.3;
    parts.push({ g: small ? ball(size, 6, 3) : ball(size, 7, 5), p: [Math.cos(a) * d, y, Math.sin(a) * d], s: [1, 0.7, 1], c: hue });
    parts.push({ g: small ? ball(size * 0.36, 4, 2) : ball(size * 0.36, 5, 4), p: [Math.cos(a) * d, y + size * 0.55, Math.sin(a) * d], c: '#e0b24a' });
  }
  return parts;
}

/** What a trunk is covered in. Leather browns, a railway green, a navy and canvas: none a face color. */
export const TRUNK_HUES = ['#a8744a', '#7d4f36', '#3f6f5c', '#34466a', '#d8c9a4', '#8a3f44'];

/**
 * A travel trunk lying on the origin, its long side along x: a box with
 * rounded shoulders, two straps over it, brass corners and a handle on
 * top. From overhead: a rectangle with two bands across it.
 */
export function trunkParts(w: number, h: number, d: number, hue: string, seed = 0): Part[] {
  const strap = jit(seed, 1) > 0.5 ? '#5a3d2a' : '#d8c9a4';
  const parts: Part[] = [
    { g: box(w, h * 0.86, d), p: [0, h * 0.43, 0], c: hue },
    // The lid: a little proud all round, its top edges rounded over.
    { g: box(w * 1.03, h * 0.16, d * 1.04), p: [0, h * 0.88, 0], c: tone(hue, seed + 2, 0.05) },
    { g: cyl(d * 0.52, d * 0.52, w * 1.03, 10, ), p: [0, h * 0.88, 0], r: [0, 0, PI / 2], s: [0.3, 1, 1], c: tone(hue, seed + 2, 0.05) },
    { g: box(w * 0.3, 0.012, 0.03), p: [0, h * 0.96 + d * 0.078 + 0.01, 0], c: '#4a3424' },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: box(w * 0.085, h * 1.0, d * 1.07), p: [s * w * 0.27, h * 0.5, 0], c: strap });
    parts.push({ g: box(w * 0.09, 0.012, d * 0.9), p: [s * w * 0.27, h * 0.96 + d * 0.07, 0], c: strap });
    for (const t of [-1, 1]) parts.push({ g: box(w * 0.1, h * 0.2, d * 0.14), p: [s * w * 0.47, h * 0.88, t * d * 0.46], c: BRASS });
  }
  return parts;
}

/** A round hat box on the origin: a striped drum, a lid a little wider, a ribbon tied on top. */
export function hatBoxParts(r: number, h: number, hue: string, ribbon: string): Part[] {
  return [
    { g: cyl(r, r, h, 16), p: [0, h / 2, 0], c: hue },
    { g: cyl(r * 1.06, r * 1.06, h * 0.26, 16), p: [0, h * 0.9, 0], c: tone(hue, 5, 0.08) },
    // One ribbon across the lid, off the middle, and a bow tied in it: two loops and a knot.
    { g: box(r * 2.14, 0.012, r * 0.26), p: [0, h * 1.04, r * 0.28], c: ribbon },
    { g: ball(r * 0.26, 7, 5), p: [-r * 0.3, h * 1.07, r * 0.28], s: [1.2, 0.5, 0.8], c: ribbon },
    { g: ball(r * 0.26, 7, 5), p: [r * 0.3, h * 1.07, r * 0.28], s: [1.2, 0.5, 0.8], c: ribbon },
    { g: ball(r * 0.14, 6, 4), p: [0, h * 1.08, r * 0.28], c: ribbon },
  ];
}

/* ── the platform's edge ──────────────────────────────────────────── */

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
const yawOf = (run: Run) => Math.atan2(-run.tz, run.tx);

/** How many bays a long wall and a short wall have: a lamp post or a trough of flowers to each. */
export const BAYS_LONG = 10;
export const BAYS_SHORT = 5;
/** Which joints between bays carry a lamp post, counted from the far (or left) end. */
export const LAMPS_LONG = [2, 5, 8] as const;
export const LAMPS_SHORT = [1, 4] as const;
/** Which bays carry a trough of flowers. */
export const TROUGHS_LONG = [0, 3, 6, 9] as const;
export const TROUGHS_SHORT = [2] as const;
/** Which bays carry a bench. */
export const BENCHES_LONG = [1, 7] as const;
export const BENCHES_SHORT = [0, 4] as const;
/** How high the coping stands on the wall, the fence on the coping, and the lamps' globes. */
export const COPING = 0.05;
export const FENCE = 0.24;
export const LAMP_HEIGHT = 0.62;
export const GLOBE_R = 0.082;
/** How far along the arm each globe hangs from the post. */
const LAMP_ARM = 0.19;
/** How far apart the fence's pickets stand. */
const PICKET = 0.13;

function baysOf(run: Run): { from: number; to: number; n: number; len: number } {
  const from = run.long ? wallThickness : 0;
  const to = run.len - from;
  const n = run.long ? BAYS_LONG : BAYS_SHORT;
  return { from, to, n, len: (to - from) / n };
}

/** Where the lamp posts stand: the foot of each on the coping, and which way its wall runs. */
export function lampSpots(): { p: V3; yaw: number }[] {
  const out: { p: V3; yaw: number }[] = [];
  for (const run of RUNS) {
    const { from, len } = baysOf(run);
    for (const k of run.long ? LAMPS_LONG : LAMPS_SHORT) out.push({ p: on(run, from + k * len, 0.02, WH + COPING), yaw: yawOf(run) });
  }
  return out;
}

/** One lamp post standing on the origin, its arm along x: what is iron. The two globes hang at the ends of the arm. */
function lampParts(): Part[] {
  const H = LAMP_HEIGHT;
  const parts: Part[] = [
    { g: box(0.1, 0.035, 0.1), p: [0, 0.0175, 0], c: GREEN_DEEP },
    { g: cyl(0.03, 0.04, 0.09, 8), p: [0, 0.08, 0], c: GREEN },
    { g: cyl(0.017, 0.022, H - 0.1, 8), p: [0, 0.1 + (H - 0.1) / 2, 0], c: GREEN },
    { g: ball(0.03, 8, 6), p: [0, H * 0.55, 0], s: [1, 0.7, 1], c: CREAM },
    // The arm, and a scroll of iron under each half of it.
    { g: box(0.4, 0.026, 0.03), p: [0, H, 0], c: GREEN_DEEP },
    { g: cone(0.03, 0.08, 6), p: [0, H + 0.05, 0], c: CREAM },
  ];
  for (const s of [-1, 1]) {
    parts.push(rod([s * 0.02, H - 0.13, 0], [s * 0.15, H - 0.01, 0], 0.01, GREEN, 0.01, 5));
    // The little cap on top of each globe: the globe is wider than it, so its light shows all round.
    parts.push({ g: cone(0.045, 0.04, 10), p: [s * LAMP_ARM, H + 0.045, 0], c: GREEN_DEEP });
    parts.push({ g: ball(0.014, 6, 4), p: [s * LAMP_ARM, H + 0.07, 0], c: CREAM });
  }
  return parts;
}

/** Where the lit globes are: two to a lamp post. */
export function globeSpots(): V3[] {
  const out: V3[] = [];
  for (const { p, yaw } of lampSpots()) {
    for (const s of [-1, 1]) out.push([p[0] + Math.cos(yaw) * s * LAMP_ARM, p[1] + LAMP_HEIGHT - 0.035, p[2] - Math.sin(yaw) * s * LAMP_ARM]);
  }
  return out;
}

/** A trough of flowers lying along x on the origin: a green iron box on four little feet, soil, a row of clumps. */
function troughParts(seed: number): Part[] {
  const parts: Part[] = [
    { g: box(0.52, 0.085, 0.2), p: [0, 0.06, 0], c: GREEN_DEEP },
    { g: box(0.54, 0.02, 0.22), p: [0, 0.105, 0], c: GREEN },
    { g: box(0.48, 0.01, 0.16), p: [0, 0.116, 0], c: '#5a4636' },
  ];
  for (let i = 0; i < 3; i++) parts.push(moved(flowerParts(0.1, seed + i * 7, 6, true), [(i - 1) * 0.16, 0.105, (jit(seed, i) - 0.5) * 0.02]));
  return parts;
}

/**
 * The platform's edge: what is solid. Each wall is capped with a cream
 * stone coping, a joint between one stone and the next. Along the outer
 * edge of the coping runs a low fence of green iron pickets with cream
 * tips, two rails through them. On the coping stand the lamp posts and,
 * between them, troughs of flowers. On the faces a player can see, the
 * wall is cream with green ironwork laid on it: a plinth, a frieze, a
 * pilaster at every bay and a cross of flat bar in each panel with a
 * cream boss where the bars meet.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function fenceParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const { from, to, n, len } = baysOf(run);
    const mid = (from + to) / 2;
    const L = to - from;
    // The coping: flush with the wall's inner face, a finger over its outer one.
    parts.push({ g: box(L, COPING, T + 0.03), p: on(run, mid, 0.015, WH + COPING / 2), r: [0, yaw, 0], c: STONE });
    for (let k = 0; k < n; k++) {
      const q = run.id * 100 + k * 7.3;
      // Each stone its own shade, and the joint between it and the next.
      parts.push({ g: box(len - 0.024, 0.008, T - 0.02), p: on(run, from + (k + 0.5) * len, 0.0, WH + COPING + 0.002), r: [0, yaw, 0], c: tone('#d8c8a0', q, 0.05) });
      // Each stone is two: a joint across its middle too, set off the next stone's.
      parts.push({ g: box(0.014, 0.009, T * 0.5), p: on(run, from + (k + 0.5) * len, (k % 2 ? -1 : 1) * T * 0.2, WH + COPING + 0.002), r: [0, yaw, 0], c: '#b5a784' });
    }
    // The white line a platform has along its edge.
    parts.push({ g: box(L, 0.009, 0.05), p: on(run, mid, -(T / 2) + 0.07, WH + COPING + 0.003), r: [0, yaw, 0], c: '#fbf7ea' });
    // A band of green iron along the inner edge of the coping.
    parts.push({ g: box(L, 0.014, 0.035), p: on(run, mid, -(T / 2) + 0.0175, WH + COPING + 0.011), r: [0, yaw, 0], c: GREEN });

    // The fence, along the outer edge.
    const fo = T / 2 - 0.045;
    const fy = WH + COPING;
    const pickets = Math.round(L / PICKET);
    // The side gate, where the road from the crossing comes in, on the left-hand wall, and a gap to match on the right: the halt's gate, where the coach's door stands.
    // On the end walls, the gate the station's passengers go through to the train (and, at the far end, in from the ticket office).
    const gate = run.long ? CROSSING.z + OUT_Z : PLATFORMS[0].gate + halfW;
    const gap = run.long ? 0.26 : 0.24;
    for (let i = 0; i <= pickets; i++) {
      const s = from + (i / pickets) * L;
      if (Math.abs(s - gate) < gap) continue;
      parts.push({ g: box(0.034, FENCE, 0.034), p: on(run, s, fo, fy + FENCE / 2), r: [0, yaw, 0], c: i % 2 ? GREEN : GREEN_DEEP });
      parts.push({ g: new THREE.ConeGeometry(0.042, 0.06, 4, 1, true), p: on(run, s, fo, fy + FENCE + 0.03), r: [0, yaw + PI / 4, 0], c: '#fbf7ea' });
    }
    for (const y of [0.07, 0.185]) {
      for (const [a, b] of [[from, gate - gap], [gate + gap, to]] as const) {
        parts.push({ g: box(b - a, 0.024, 0.06), p: on(run, (a + b) / 2, fo, fy + y), r: [0, yaw, 0], c: GREEN_DEEP });
      }
    }
    // The gate's posts: taller, cream, a green ball on each.
    for (const s of [-1, 1]) {
      parts.push({ g: box(0.07, FENCE + 0.12, 0.07), p: on(run, gate + s * (gap + 0.01), fo, fy + (FENCE + 0.12) / 2), r: [0, yaw, 0], c: CREAM });
      parts.push({ g: ball(0.045, 8, 6), p: on(run, gate + s * (gap + 0.01), fo, fy + FENCE + 0.15), c: GREEN });
    }
    if (run.long) {
      // And the gate itself, a low green wicket: ajar on the left, where the road comes in; folded right back along the fence on the right, where people go through it to the train.
      const [gx, gy, gz] = on(run, gate - 0.23, fo, fy);
      const wicket: Part[] = [{ g: box(0.44, 0.02, 0.016), p: [0.22, 0.2, 0], c: GREEN }, { g: box(0.44, 0.02, 0.016), p: [0.22, 0.06, 0], c: GREEN }];
      for (let i = 0; i < 5; i++) wicket.push({ g: box(0.022, 0.2, 0.022), p: [0.05 + i * 0.09, 0.11, 0], c: GREEN_DEEP });
      // Hung on the far post and swung a little inward over the coping, never out over the line.
      parts.push(moved(wicket, [gx, gy, gz], yaw + (run.nx < 0 ? -0.5 : PI + 0.12)));
    }

    // Lamp posts at the joints, troughs of flowers in the bays between.
    for (const k of run.long ? LAMPS_LONG : LAMPS_SHORT) parts.push(moved(lampParts(), on(run, from + k * len, 0.02, WH + COPING), yaw));
    for (const k of run.long ? TROUGHS_LONG : TROUGHS_SHORT) {
      // The two long walls are planted alike, counted from the far end.
      // On an end wall the trough stands back toward the board: the way to the gate goes by in front of it.
      parts.push(moved(troughParts((run.long ? 0 : run.id * 31) + k * 13), on(run, from + (k + 0.5) * len, run.long ? -0.03 : -0.1, WH + COPING), yaw));
    }

    // A bench on the coping in two bays of each long wall and at each end of a short one, facing the board; a trunk and a hat box left in another.
    const facing = Math.atan2(-run.nx, -run.nz);
    for (const k of run.long ? BENCHES_LONG : BENCHES_SHORT) {
      parts.push(moved(benchParts(0.56, run.id * 17 + k, false), on(run, from + (k + 0.5) * len, 0.06, WH + COPING), facing, 0.78));
    }
    if (run.long) {
      const at = on(run, from + 4.5 * len, 0.02, WH + COPING);
      parts.push(moved(trunkParts(0.34, 0.16, 0.22, TRUNK_HUES[run.id ? 3 : 0], run.id + 3), at, yaw + 0.25));
      parts.push(moved(hatBoxParts(0.085, 0.1, '#e9cfc4', '#8a3f44'), [at[0] + run.tx * 0.3, at[1], at[2] + run.tz * 0.3]));
    }

    // The ironwork on the inner face: a plinth, a frieze, pilasters, and a cross of flat bar in each panel.
    const face = -(T / 2) - 0.004;
    parts.push({ g: box(L, 0.2, 0.008), p: on(run, mid, face, 0.1), r: [0, yaw, 0], c: GREEN_DEEP });
    parts.push({ g: box(L, 0.022, 0.009), p: on(run, mid, face, 0.212), r: [0, yaw, 0], c: CREAM });
    parts.push({ g: box(L, 0.12, 0.008), p: on(run, mid, face, WH - 0.06), r: [0, yaw, 0], c: GREEN });
    const lo = 0.225;
    const hi = WH - 0.12;
    const ph = hi - lo;
    for (let k = 0; k <= n; k++) {
      parts.push({ g: box(0.06, ph, 0.008), p: on(run, from + k * len, face, (lo + hi) / 2), r: [0, yaw, 0], c: GREEN });
      if (k === n) break;
      const c = on(run, from + (k + 0.5) * len, face - 0.0005, (lo + hi) / 2);
      const pw = len - 0.06;
      const lean = Math.atan2(ph, pw);
      for (const s of [-1, 1]) parts.push({ g: box(Math.hypot(pw, ph) - 0.03, 0.032, 0.006), p: c, r: [0, yaw, s * lean], c: tone('#5c9480', run.id * 50 + k, 0.03) });
      // The boss: one flat round on the bars (the wall is drawn from both sides, so it needs no back).
      parts.push({ g: new THREE.CircleGeometry(0.07, 12), p: on(run, from + (k + 0.5) * len, face - 0.005, (lo + hi) / 2), r: [0, yaw, 0], c: CREAM });
    }
  }
  return parts;
}

/* ── the line outside ─────────────────────────────────────────────── */

/**
 * The railway line round the tray, flat on the grass: a bed of ballast,
 * a sleeper every hand, two steel rails. On the left it is crossed by a
 * little road, boarded between the rails, that comes in from the edge
 * of the picture to the station's side gate.
 */
export function trackGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const hue: number[] = [];
  const c = new THREE.Color();
  /** One triangle lying flat at height `y`, wound so that it faces up whichever way round it was given. */
  const tri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, y: number) => {
    const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (up >= 0) pos.push(ax, y, az, bx, y, bz, cx, y, cz);
    else pos.push(ax, y, az, cx, y, cz, bx, y, bz);
    for (let i = 0; i < 3; i++) hue.push(c.r, c.g, c.b);
  };
  const quad = (x0: number, z0: number, x1: number, z1: number, x2: number, z2: number, x3: number, z3: number, y: number, color: string) => {
    c.set(color);
    tri(x0, z0, x1, z1, x2, z2, y);
    tri(x0, z0, x2, z2, x3, z3, y);
  };
  const N = 328;
  const a0 = new THREE.Vector3();
  const a1 = new THREE.Vector3();
  const b0 = new THREE.Vector3();
  const b1 = new THREE.Vector3();
  const band = (from: number, to: number, y: number, color: (i: number) => string, ua = 0, ub = 1) => {
    for (let i = 0; i < N; i++) {
      const u0 = ua + ((ub - ua) * i) / N;
      const u1 = ua + ((ub - ua) * (i + 1)) / N;
      trackAt(u0, a0, from);
      trackAt(u0, a1, to);
      trackAt(u1, b0, from);
      trackAt(u1, b1, to);
      quad(a0.x, a0.z, a1.x, a1.z, b1.x, b1.z, b0.x, b0.z, y, color(i));
    }
  };
  const hw = TRACK.halfWidth;
  const y = GROUND + 0.012;

  // The road, under everything: asphalt from the edge of the picture to the ballast, a pale line along each edge.
  const rz0 = CROSSING.z - CROSSING.roadHalf;
  const rz1 = CROSSING.z + CROSSING.roadHalf;
  const rx0 = -5.2;
  const rx1 = -(TRACK.half + hw) + 0.02;
  quad(rx0, rz0, rx1, rz0, rx1, rz1, rx0, rz1, y - 0.004, '#7f858c');
  for (const z of [rz0 + 0.035, rz1 - 0.065]) quad(rx0, z, rx1, z, rx1, z + 0.03, rx0, z + 0.03, y - 0.002, '#e9e2cc');

  // The ballast: three strips of it, each length its own shade of gravel, so the bed is never one flat color.
  const strips = [-hw, -hw * 0.38, hw * 0.38, hw];
  for (let k = 0; k < 3; k++) band(strips[k], strips[k + 1], y, (i) => tone(BALLAST, i * 3 + k * 71, 0.05));
  // A darker shoulder along each edge, where the stones thin out into the grass.
  band(-hw - 0.03, -hw, y - 0.001, (i) => tone('#8a8272', i, 0.04));
  band(hw, hw + 0.03, y - 0.001, (i) => tone('#8a8272', i + 9, 0.04));
  // Stones: a scatter of lighter and darker ones over the bed.
  for (let i = 0; i < 900; i++) {
    const u = jit(i, 1);
    const off = (jit(i, 2) - 0.5) * 2 * (hw - 0.02);
    const size = 0.014 + jit(i, 3) * 0.02;
    trackAt(u, a0, off);
    quad(a0.x - size, a0.z - size, a0.x + size, a0.z - size * 0.6, a0.x + size * 0.7, a0.z + size, a0.x - size * 0.8, a0.z + size * 0.7, y + 0.001, jit(i, 4) > 0.5 ? '#c2b8a4' : '#857c6c');
  }

  // The sleepers.
  const sleepers = Math.round(TRACK_LENGTH / TRACK.sleeper);
  const reach = TRACK.gauge + 0.085;
  const du = 0.036 / TRACK_LENGTH;
  for (let i = 0; i < sleepers; i++) {
    const u = i / sleepers;
    trackAt(u - du, a0, -reach);
    trackAt(u - du, a1, reach);
    trackAt(u + du, b0, -reach);
    trackAt(u + du, b1, reach);
    quad(a0.x, a0.z, a1.x, a1.z, b1.x, b1.z, b0.x, b0.z, y + 0.003, tone('#6d5240', i, 0.1));
  }

  // The boards of the crossing, between the rails and either side of them.
  const xa = -(TRACK.half + hw);
  const boards = 6;
  for (let k = 0; k < boards; k++) {
    const x0 = xa + (k / boards) * hw * 2;
    const x1 = xa + ((k + 1) / boards) * hw * 2 - 0.008;
    quad(x0, rz0, x1, rz0, x1, rz1, x0, rz1, y + 0.005, tone('#9a7a58', k, 0.09));
  }

  // The rails: steel, a brighter line along the top of each where the wheels have polished it. A rail is one
  // color from end to end, so each straight is one length of it and only the corners are cut fine.
  const sz = TRACK.zNear - TRACK.zFar - 2 * TRACK.r;
  const sx = 2 * (TRACK.half - TRACK.r);
  const q = (PI / 2) * TRACK.r;
  const BEND = 14;
  const stops: number[] = [0];
  let gone = 0;
  for (const [len, cuts] of [[sz, 1], [q, BEND], [sx, 1], [q, BEND], [sz, 1], [q, BEND], [sx, 1], [q, BEND]] as const) {
    for (let i = 1; i <= cuts; i++) stops.push((gone + (len * i) / cuts) / TRACK_LENGTH);
    gone += len;
  }
  const rail = (from: number, to: number, ry: number, color: string) => {
    for (let i = 0; i + 1 < stops.length; i++) {
      // A hair short of each stop, so both ends of a length are worked out on the same stretch of the line.
      const u0 = stops[i] + 1e-7;
      const u1 = stops[i + 1] - 1e-7;
      trackAt(u0, a0, from);
      trackAt(u0, a1, to);
      trackAt(u1, b0, from);
      trackAt(u1, b1, to);
      quad(a0.x, a0.z, a1.x, a1.z, b1.x, b1.z, b0.x, b0.z, ry, color);
    }
  };
  for (const s of [-1, 1]) {
    rail(s * TRACK.gauge - 0.02, s * TRACK.gauge + 0.02, y + 0.008, '#7f858e');
    rail(s * TRACK.gauge - 0.008, s * TRACK.gauge + 0.008, y + 0.01, '#d5dae0');
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hue), 3));
  const normal = new Float32Array(pos.length);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return g;
}

/**
 * What grows on the verge beyond the ballast: daisies and a few pink
 * flowers, in drifts. Flat, a finger above the turf, and only where a
 * phone shows grass.
 */
export function vergeParts(): Part[] {
  const parts: Part[] = [];
  const drifts: [number, number][] = [
    [-4.0, -1.9], [-4.05, -5.0], [4.05, -2.0], [4.1, -3.7], [-4.2, -6.6], [4.2, -6.7], [-2.6, -8.35], [2.9, -8.4], [0.9, -8.45], [-1.4, 7.35],
    [1.7, 7.4], [0.2, 7.25], [-2.6, 7.3], [2.8, 7.2], [-3.75, 0.2], [3.75, 0.6], [-3.7, 2.4], [3.72, 2.9],
  ];
  drifts.forEach(([cx, cz], k) => {
    const count = 4 + Math.floor(jit(k, 1) * 5);
    for (let i = 0; i < count; i++) {
      const a = jit(k, i + 2) * PI * 2;
      const d = Math.sqrt(jit(k, i + 40)) * 0.3;
      const x = cx + Math.cos(a) * d * 0.6;
      const z = cz + Math.sin(a) * d;
      const size = 0.045 + jit(k, i + 22) * 0.02;
      // Flat rounds, face up: nothing sees a daisy from the side.
      parts.push(disc(size, jit(k, i + 60) > 0.3 ? '#f8f6ee' : BLOOMS[0], [x, GROUND + 0.014, z], 7));
      parts.push(disc(size * 0.4, '#e9bd4a', [x, GROUND + 0.0175, z], 6));
    }
  });
  return parts;
}

/** How wide a waiting shelter is across the wall top, how high its eaves are and how high its roof. */
export const SHELTER = { width: 0.4, eaves: 0.64, top: 0.76 } as const;

/**
 * A waiting shelter, standing on the origin, `L` long along x with its
 * open end toward +x: cream boarding to the waist and glass above on
 * three sides, a hipped green roof with a cream edge and a finial.
 * People wait in it and go out through it, so its roof is higher than
 * they are and covers all of its floor.
 */
export function shelterParts(L: number): Part[] {
  const W = SHELTER.width;
  const H = SHELTER.eaves;
  const parts: Part[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: box(0.03, H, 0.03), p: [sx * (L / 2 - 0.015), H / 2, sz * (W / 2 - 0.015)], c: CREAM });
  for (const sz of [-1, 1]) {
    parts.push({ g: box(L, 0.26, 0.014), p: [0, 0.13, sz * (W / 2 - 0.008)], c: CREAM });
    parts.push({ g: box(L - 0.04, H - 0.3, 0.008), p: [0, 0.26 + (H - 0.3) / 2, sz * (W / 2 - 0.008)], c: '#9fb8c4' });
  }
  parts.push({ g: box(0.014, 0.26, W), p: [-(L / 2 - 0.008), 0.13, 0], c: CREAM });
  parts.push({ g: box(0.008, H - 0.3, W - 0.04), p: [-(L / 2 - 0.008), 0.26 + (H - 0.3) / 2, 0], c: '#9fb8c4' });
  // The floor inside, dark, so that the open end reads as a way in.
  parts.push({ g: box(L - 0.02, 0.006, W - 0.02), p: [0, 0.004, 0], c: '#6f6858' });
  // The roof: a cream board round the eaves, four green slopes, a finial.
  parts.push({ g: box(L + 0.07, 0.022, W + 0.07), p: [0, H + 0.011, 0], c: CREAM });
  const roof = new THREE.ConeGeometry(0.5, SHELTER.top - H - 0.02, 4, 1);
  roof.rotateY(PI / 4);
  roof.scale((L + 0.05) / 0.7071, 1, (W + 0.05) / 0.7071);
  parts.push({ g: roof, p: [0, H + 0.022 + (SHELTER.top - H - 0.02) / 2, 0], c: GREEN });
  parts.push({ g: ball(0.026, 8, 6), p: [0, SHELTER.top + 0.012, 0], c: CREAM });
  return parts;
}

/** The waiting shelters: one on the coping at each place the train stops. */
export function shelterSpots(): { p: V3; yaw: number; length: number }[] {
  return PLATFORMS.map((p) => ({
    p: p.wall === 'near' ? [p.shelter, WH + COPING, WALL_MID.z] : [WALL_MID.x, WH + COPING, p.shelter],
    // Its open end faces along the wall, toward the gate.
    yaw: p.wall === 'near' ? (p.open > 0 ? 0 : PI) : p.open > 0 ? -PI / 2 : PI / 2,
    length: p.shelterLength,
  }));
}

/** The platform's edge, the line round it and the lamps along it: the solid parts in one draw call, the lit globes in a second. */
export function IronFence() {
  const geo = useBuilt(() => fuse([...fenceParts(), ...vergeParts(), ...shelterSpots().map((s) => moved(shelterParts(s.length), s.p, s.yaw)), { g: trackGeometry() }]));
  const globes = useBuilt(() => fuse(globeSpots().map((p) => ({ g: ball(GLOBE_R, 10, 8), p, c: GLOBE }))));
  return (
    <group>
      <Fused geo={geo} rough={0.78} />
      <mesh geometry={globes}>
        <meshBasicMaterial color={GLOBE} />
      </mesh>
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the platform under each: a pier of brick with cream stones at its corners and a stone slab on it. Its top is at WH + 0.07. */
function brickPier(): Part[] {
  const parts: Part[] = [{ g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: BRICK }];
  // Courses: a line of mortar every hand, on the two faces a player sees.
  for (let i = 1; i < 9; i++) {
    parts.push({ g: box(0.626, 0.014, 0.626), p: [0, i * 0.155, 0], c: '#c9b9a0' });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: box(0.09, WH, 0.09), p: [sx * 0.275, WH / 2, sz * 0.275], c: STONE });
  parts.push({ g: box(0.7, 0.07, 0.7), p: [0, WH + 0.035, 0], c: STONE });
  return parts;
}

/** How big the signal box's cabin is, and how high its eaves. */
const CABIN = { w: 0.6, d: 0.52, h: 0.5, y: WH + 0.07 } as const;

/**
 * The signal box: a cream weatherboard cabin on the brick pier, a band
 * of windows round the two sides a player sees, a flower box under
 * them, a hipped green roof with a cream finial and a little chimney.
 * Beside it stands the signal post, a cream lattice with a ladder up
 * it; the arm is the life's own part (Semaphore).
 */
export function signalBoxParts(): Part[] {
  const { w, d, h, y } = CABIN;
  const parts: Part[] = [...brickPier()];
  parts.push({ g: box(w, h, d), p: [0, y + h / 2, 0], c: CREAM });
  // Weatherboards: a shadow line under each.
  for (let i = 1; i < 4; i++) parts.push({ g: box(w + 0.008, 0.008, d + 0.008), p: [0, y + i * 0.055, 0], c: '#cfc4a8' });
  // Corner boards and a sill, green.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: box(0.04, h, 0.04), p: [sx * (w / 2), y + h / 2, sz * (d / 2)], c: GREEN });
  parts.push({ g: box(w + 0.05, 0.03, d + 0.05), p: [0, y + 0.235, 0], c: GREEN });
  // The windows: dark glass, a pale glint, green glazing bars. On the front (toward the player) and the side toward the board.
  parts.push({ g: box(w - 0.06, 0.19, 0.012), p: [0, y + 0.36, d / 2 + 0.002], c: '#2f4658' });
  parts.push({ g: box(0.012, 0.19, d - 0.06), p: [w / 2 + 0.002, y + 0.36, 0], c: '#2f4658' });
  for (let i = 0; i < 4; i++) {
    parts.push({ g: box(0.022, 0.2, 0.016), p: [-w / 2 + 0.06 + i * ((w - 0.12) / 3), y + 0.36, d / 2 + 0.004], c: GREEN });
    parts.push({ g: box(0.016, 0.2, 0.022), p: [w / 2 + 0.004, y + 0.36, -d / 2 + 0.06 + i * ((d - 0.12) / 3)], c: GREEN });
  }
  parts.push({ g: box(0.1, 0.06, 0.004), p: [-0.13, y + 0.39, d / 2 + 0.011], r: [0, 0, 0.5], c: '#9fc4d6' });
  // The flower box under the front window.
  parts.push({ g: box(w - 0.12, 0.05, 0.07), p: [0, y + 0.2, d / 2 + 0.05], c: GREEN_DEEP });
  for (let i = 0; i < 4; i++) parts.push(moved(flowerParts(0.05, 300 + i * 9, 4), [-0.17 + i * 0.115, y + 0.215, d / 2 + 0.05]));
  // The roof: hipped, green slate, wide eaves, a cream finial, and a chimney with a pot on it.
  const roof = cone(0.47, 0.3, 4);
  roof.rotateY(PI / 4);
  roof.scale(1, 1, d / w + 0.02);
  parts.push({ g: roof, p: [0, y + h + 0.15, 0], c: GREEN, flat: true });
  parts.push({ g: box(w + 0.08, 0.025, d + 0.07), p: [0, y + h + 0.0125, 0], c: GREEN_DEEP });
  // Cream boards down the four hips, so the roof is a roof from straight above and not a green square.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(rod([0, y + h + 0.305, 0], [sx * 0.33, y + h + 0.01, sz * 0.3], 0.014, CREAM, 0.014, 4));
  parts.push({ g: ball(0.035, 8, 6), p: [0, y + h + 0.32, 0], c: CREAM });
  parts.push({ g: box(0.09, 0.2, 0.09), p: [0.14, y + h + 0.2, -0.1], c: BRICK });
  parts.push({ g: cyl(0.03, 0.035, 0.06, 8), p: [0.14, y + h + 0.33, -0.1], c: '#c9906a' });

  // The signal post, on the outside front corner of the pier: lattice sides, cross pieces up it, a cap and a finial.
  const px = SEMAPHORE.x;
  const pz = SEMAPHORE.z;
  const top = SEMAPHORE.y + 0.2;
  // It stands on an iron bracket bolted to the side of the pier.
  parts.push({ g: box(0.16, 0.04, 0.14), p: [px + 0.02, WH - 0.02, pz], c: GREEN_DEEP });
  parts.push(rod([px + 0.11, WH - 0.3, pz], [px - 0.02, WH - 0.04, pz], 0.016, GREEN_DEEP, 0.016, 5));
  for (const s of [-1, 1]) parts.push({ g: box(0.02, top - WH, 0.02), p: [px + s * 0.035, (top + WH) / 2, pz], c: CREAM });
  for (let i = 0; i < 9; i++) {
    const yy = WH + 0.12 + i * ((top - WH - 0.2) / 8);
    parts.push({ g: box(0.085, 0.014, 0.014), p: [px, yy, pz], r: [0, 0, i % 2 ? 0.5 : -0.5], c: CREAM });
  }
  parts.push({ g: box(0.11, 0.03, 0.05), p: [px, top, pz], c: GREEN });
  parts.push({ g: cone(0.03, 0.09, 6), p: [px, top + 0.06, pz], c: SIGNAL_RED });
  // The lamp behind the arm's two glasses.
  parts.push({ g: box(0.07, 0.09, 0.06), p: [px + 0.05, SEMAPHORE.y, pz - 0.035], c: BLACK });
  return parts;
}

/**
 * The semaphore's arm, measured from its pivot and lying along -x (out
 * over the line, away from the board): a red board with a cream band
 * near its square end, and behind the pivot the plate that carries its
 * two glasses.
 */
export function armParts(): Part[] {
  const L = SEMAPHORE.arm;
  return [
    { g: box(L, 0.13, 0.016), p: [-L / 2, 0, 0.03], c: SIGNAL_RED },
    { g: box(0.08, 0.132, 0.018), p: [-L + 0.14, 0, 0.031], c: '#f6f0de' },
    { g: box(0.13, 0.15, 0.014), p: [0.055, -0.01, 0.03], c: BLACK },
    { g: cyl(0.032, 0.032, 0.018, 10), p: [0.07, 0.03, 0.034], r: [PI / 2, 0, 0], c: '#c96a58' },
    { g: cyl(0.032, 0.032, 0.018, 10), p: [0.07, -0.045, 0.034], r: [PI / 2, 0, 0], c: '#5fb49a' },
    { g: cyl(0.022, 0.022, 0.03, 8), p: [0, 0, 0.038], r: [PI / 2, 0, 0], c: BRASS },
  ];
}

function SignalBox() {
  const geo = useBuilt(() => fuse(signalBoxParts()));
  const armGeo = useBuilt(() => fuse(armParts()));
  const arm = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      // Level is stop. Up is clear: the far end of the arm rises.
      if (arm.current) arm.current.rotation.z = -signalAt(t) * SIGNAL_RAISE;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.8} />
      <group ref={arm} position={[SEMAPHORE.x, SEMAPHORE.y, SEMAPHORE.z]}>
        <Fused geo={armGeo} rough={0.6} />
      </group>
    </group>
  );
}

/**
 * The water tower: a round tank of wooden staves in two iron hoops, up
 * on four braced legs on the brick pier, a green cone of a roof with a
 * cream ball on its point, a ladder up the front, and the spout: a pipe
 * swung out over the line with a canvas sock hanging from its end.
 */
export function waterTowerParts(): Part[] {
  const parts: Part[] = [...brickPier()];
  const y0 = WH + 0.07;
  const LEG = 0.36;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push({ g: box(0.055, LEG, 0.055), p: [sx * 0.22, y0 + LEG / 2, sz * 0.22], c: TIMBER });
    parts.push(rod([sx * 0.22, y0 + 0.03, -0.22], [sx * 0.22, y0 + LEG - 0.03, 0.22], 0.016, '#8f6c4c', 0.016, 5));
  }
  for (const sz of [-1, 1]) {
    parts.push(rod([-0.22, y0 + 0.03, sz * 0.22], [0.22, y0 + LEG - 0.03, sz * 0.22], 0.016, '#8f6c4c', 0.016, 5));
    parts.push(rod([0.22, y0 + 0.03, sz * 0.22], [-0.22, y0 + LEG - 0.03, sz * 0.22], 0.016, '#8f6c4c', 0.016, 5));
  }
  parts.push({ g: box(0.6, 0.04, 0.6), p: [0, y0 + LEG + 0.02, 0], c: TIMBER });
  // The tank: staves, each board its own brown.
  const ty = y0 + LEG + 0.04;
  const TH = 0.5;
  const staves = paintByFace(cyl(0.34, 0.315, TH, 28), (x, _y, z) => tone('#b08458', Math.floor(((Math.atan2(z, x) + PI) / (PI * 2)) * 28 + 0.5), 0.1));
  parts.push({ g: staves, p: [0, ty + TH / 2, 0] });
  for (const k of [0.2, 0.75]) parts.push({ g: hoop(0.32 + k * 0.025, 0.013, 28, 5), p: [0, ty + TH * k, 0], c: '#4a4e56' });
  // The roof, and the rim of the tank showing under its eaves.
  parts.push({ g: cone(0.4, 0.26, 20), p: [0, ty + TH + 0.13, 0], c: GREEN });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2;
    parts.push(rod([0, ty + TH + 0.262, 0], [Math.cos(a) * 0.395, ty + TH + 0.006, Math.sin(a) * 0.395], 0.008, GREEN_DEEP, 0.008, 4));
  }
  parts.push({ g: ball(0.04, 8, 6), p: [0, ty + TH + 0.28, 0], c: CREAM });
  // The ladder up the front.
  for (const s of [-1, 1]) parts.push({ g: box(0.016, LEG + TH, 0.016), p: [s * 0.06, y0 + (LEG + TH) / 2, 0.35], c: '#4a4e56' });
  for (let i = 0; i < 7; i++) parts.push({ g: box(0.12, 0.012, 0.012), p: [0, y0 + 0.08 + i * 0.115, 0.35], c: '#4a4e56' });
  // The spout: out over the line (away from the board), its canvas sock hanging.
  parts.push(rod([0.3, ty + 0.12, 0.05], [0.78, ty + 0.2, 0.16], 0.03, '#4a4e56', 0.026, 8));
  parts.push({ g: ball(0.034, 8, 6), p: [0.78, ty + 0.2, 0.16], c: '#4a4e56' });
  parts.push({ g: cyl(0.03, 0.022, 0.2, 8), p: [0.78, ty + 0.1, 0.16], c: '#e3d8bd' });
  parts.push(rod([0.1, ty + TH - 0.02, 0.05], [0.6, ty + 0.19, 0.12], 0.007, '#3a3d44', 0.007, 4));
  return parts;
}

function WaterTower() {
  const geo = useBuilt(() => fuse(waterTowerParts()));
  return <Fused geo={geo} rough={0.8} />;
}

/** The far corners: the signal box on the left, the water tower on the right. */
export function StationCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <SignalBox /> : <WaterTower />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const TREAT_IN = 0.36;
const TREAT_FORE = 0.3;

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: on the left a station
 * master's pocket watch, a cream face with plain ticks and two hands in
 * a brass case; on the right a conductor's cap, navy with a gold band
 * and a black peak. Carried on a bracket in toward the board, because
 * the posts stand at the very edge of what a phone shows.
 */
export function StationShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostTreat left={left} post={theme.retreat.post} />}</group>;
}

/** The pocket watch, lying face up: no numerals, twelve ticks. */
export function watchParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.27, 0.25, 0.04, 28), p: [0, 0.02, 0], c: BRASS },
    { g: hoop(0.255, 0.018, 28, 6), p: [0, 0.042, 0], c: '#e0bd66' },
    { g: cyl(0.228, 0.228, 0.006, 28), p: [0, 0.043, 0], c: '#f8f3e4' },
    // The crown and the bow, toward the far side.
    { g: cyl(0.035, 0.035, 0.06, 10), p: [0, 0.025, -0.29], r: [PI / 2, 0, 0], c: BRASS },
    { g: hoop(0.055, 0.014, 14, 5), p: [0, 0.025, -0.36], c: '#e0bd66' },
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    const big = i % 3 === 0;
    parts.push({ g: box(big ? 0.022 : 0.012, 0.004, big ? 0.055 : 0.035), p: [Math.sin(a) * 0.185, 0.048, -Math.cos(a) * 0.185], r: [0, -a, 0], c: '#3a342e' });
  }
  // Ten past ten: the hour hand to the upper left, the minute hand to the upper right.
  parts.push({ g: box(0.022, 0.005, 0.11), p: [-0.043, 0.051, -0.032], r: [0, 0.93, 0], c: '#2b2622' });
  parts.push({ g: box(0.016, 0.005, 0.165), p: [0.062, 0.052, -0.045], r: [0, -0.94, 0], c: '#2b2622' });
  parts.push({ g: cyl(0.02, 0.02, 0.012, 10), p: [0, 0.053, 0], c: BRASS });
  return parts;
}

/** The conductor's cap, seen from above: a round navy crown, a gold band, a black peak toward the player, a brass badge. */
export function capParts(): Part[] {
  const peak = new THREE.CylinderGeometry(0.2, 0.2, 0.014, 20, 1, false, -PI / 2, PI);
  return [
    { g: cyl(0.21, 0.2, 0.075, 24), p: [0, 0.04, 0], c: BLACK },
    { g: cyl(0.215, 0.215, 0.03, 24), p: [0, 0.06, 0], c: '#d6ac4c' },
    { g: cyl(0.25, 0.22, 0.05, 24), p: [0, 0.1, 0], c: NAVY },
    { g: ball(0.5, 20, 8), p: [0, 0.125, 0], s: [0.5, 0.05, 0.5], c: '#34446a' },
    { g: ball(0.022, 8, 6), p: [0, 0.152, 0], c: '#d6ac4c' },
    { g: peak, p: [0, 0.03, 0.16], s: [1, 1, 0.8], r: [0.12, PI / 2, 0], c: BLACK },
    { g: ball(0.5, 10, 6), p: [0, 0.085, 0.235], s: [0.09, 0.07, 0.03], c: BRASS },
  ];
}

function PostTreat({ left, post }: { left: boolean; post: string }) {
  const geo = useBuilt(() => {
    const treat = fuse(left ? watchParts() : capParts());
    const dx = left ? TREAT_IN : -TREAT_IN;
    treat.scale(0.9, 0.9, 0.9);
    treat.translate(dx, 1.3, TREAT_FORE);
    return fuse([
      { g: treat },
      rod([0, 1.18, 0], [dx, 1.3, TREAT_FORE], 0.03, GREEN, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: GREEN },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.5} />;
}

/* ── what stands on the grass ─────────────────────────────────────── */

/**
 * A platform bench: two cast iron ends, cream, with a curl for an arm;
 * four green slats for a seat and three for a back, leaned. `out` is
 * which way it faces along x (toward the line); `across` lays it along
 * x instead, facing the player, for the band beyond the ticket office.
 */
export function StationBench({ seed, out = 1, across = false }: { seed: number; out?: number; across?: boolean }) {
  const geo = useBuilt(() => {
    const g = fuse(benchParts(0.84, seed, true));
    // Its own +z is the way it faces.
    g.rotateY(across ? 0 : out > 0 ? -PI / 2 : PI / 2);
    g.translate(0, GROUND, 0);
    return g;
  }, [seed, out, across]);
  return <Fused geo={geo} rough={0.7} />;
}

/** A bench standing on the origin and facing +z, `L` long. `left` puts somebody's case and folded coat on the seat. */
export function benchParts(L: number, seed: number, left: boolean): Part[] {
  {
    const parts: Part[] = [];
    for (const s of [-1, 1]) {
      parts.push({ g: box(0.05, 0.26, 0.32), p: [s * (L / 2 - 0.03), 0.13, 0.02], c: CREAM });
      parts.push({ g: box(0.05, 0.3, 0.05), p: [s * (L / 2 - 0.03), 0.37, -0.13], r: [-0.22, 0, 0], c: CREAM });
      parts.push({ g: hoop(0.06, 0.018, 10, 5), p: [s * (L / 2 - 0.03), 0.31, 0.13], r: [0, 0, PI / 2], c: CREAM });
    }
    for (let i = 0; i < 4; i++) parts.push({ g: box(L, 0.022, 0.062), p: [0, 0.27, -0.1 + i * 0.078], c: tone(GREEN, seed + i, 0.06) });
    for (let i = 0; i < 3; i++) parts.push({ g: box(L, 0.06, 0.02), p: [0, 0.34 + i * 0.075, -0.15 - i * 0.017], r: [-0.22, 0, 0], c: tone(GREEN, seed + i + 5, 0.06) });
    if (left) {
      // A small case and a folded coat left on the seat.
      parts.push(moved(trunkParts(0.2, 0.12, 0.13, TRUNK_HUES[Math.floor(jit(seed, 2) * 3)], seed), [-0.22, 0.282, 0.0], 0.2));
      parts.push({ g: ball(0.5, 8, 5), p: [0.2, 0.3, 0.0], s: [0.2, 0.05, 0.16], c: '#c9b28a' });
    }
    return parts;
  }
}

/**
 * The porter's luggage cart: a flat deck of green boards on four spoked
 * wheels, a hooped handle at one end, loaded with trunks, a suitcase
 * and a hat box. From overhead: a deck with rectangles and one round on
 * it.
 */
export function LuggageCart({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const DECK = 0.2;
    parts.push({ g: box(0.5, 0.03, 0.84), p: [0, DECK, 0], c: GREEN });
    for (let i = 0; i < 4; i++) parts.push({ g: box(0.11, 0.008, 0.84), p: [-0.18 + i * 0.12, DECK + 0.018, 0], c: tone(GREEN, seed + i, 0.08) });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        parts.push({ g: cyl(0.1, 0.1, 0.035, 14), p: [sx * 0.27, 0.1, sz * 0.27], r: [0, 0, PI / 2], c: '#3a3d44' });
        parts.push({ g: cyl(0.06, 0.06, 0.04, 10), p: [sx * 0.27, 0.1, sz * 0.27], r: [0, 0, PI / 2], c: SIGNAL_RED });
      }
    }
    // The handle: two uprights and a rail across, at the far end.
    for (const s of [-1, 1]) parts.push(rod([s * 0.2, DECK, -0.4], [s * 0.2, DECK + 0.34, -0.5], 0.014, '#3a3d44', 0.014, 5));
    parts.push(rod([-0.2, DECK + 0.34, -0.5], [0.2, DECK + 0.34, -0.5], 0.016, CREAM, 0.016, 6));
    // The load.
    const top = DECK + 0.02;
    const h0 = TRUNK_HUES[Math.floor(jit(seed, 1) * 3)];
    const h1 = TRUNK_HUES[3 + Math.floor(jit(seed, 2) * 3)];
    parts.push(moved(trunkParts(0.44, 0.2, 0.3, h0, seed), [0, top, -0.2], 0.05));
    parts.push(moved(trunkParts(0.38, 0.17, 0.26, h1, seed + 3), [-0.02, top, 0.2], -0.08));
    parts.push(moved(trunkParts(0.26, 0.11, 0.18, TRUNK_HUES[4], seed + 6), [0.04, top + 0.215, -0.2], 0.5));
    parts.push(moved(hatBoxParts(0.095, 0.11, '#e9cfc4', '#8a3f44'), [0.0, top + 0.185, 0.21]));
    const g = grounded(parts);
    return g;
  }, [seed]);
  return <Fused geo={geo} rough={0.7} />;
}

/**
 * A tub of flowers: half a barrel in two iron hoops, heaped with
 * blooms. From overhead: a ring of staves round a posy.
 */
export function RailPlanter({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const staves = paintByFace(cyl(0.27, 0.22, 0.26, 18), (x, _y, z) => tone('#9a7250', Math.floor(((Math.atan2(z, x) + PI) / (PI * 2)) * 18 + 0.5), 0.1));
    const parts: Part[] = [
      { g: staves, p: [0, 0.13, 0] },
      { g: hoop(0.238, 0.012, 18, 5), p: [0, 0.08, 0], c: '#4a4e56' },
      { g: hoop(0.265, 0.012, 18, 5), p: [0, 0.22, 0], c: '#4a4e56' },
      { g: cyl(0.25, 0.25, 0.01, 16), p: [0, 0.255, 0], c: '#5a4636' },
      moved(flowerParts(0.2, seed, 10), [0, 0.24, 0]),
    ];
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.85} />;
}

/** One milk churn on the origin: a steel can that narrows to a neck, a lid with a rim, a handle each side. */
function churnParts(h: number, seed: number): Part[] {
  const steel = tone('#b4bbc4', seed, 0.05);
  return [
    { g: cyl(0.105, 0.11, h * 0.62, 14), p: [0, h * 0.31, 0], c: steel },
    { g: cyl(0.07, 0.105, h * 0.2, 14), p: [0, h * 0.72, 0], c: steel },
    { g: cyl(0.075, 0.07, h * 0.12, 14), p: [0, h * 0.88, 0], c: tone('#c9d0d8', seed, 0.04) },
    { g: cyl(0.092, 0.092, 0.018, 14), p: [0, h * 0.95, 0], c: '#dfe4ea' },
    { g: cyl(0.03, 0.03, 0.02, 8), p: [0, h * 0.97, 0], c: '#8f97a2' },
    { g: hoop(0.108, 0.008, 14, 4), p: [0, h * 0.12, 0], c: '#8f97a2' },
    { g: hoop(0.107, 0.008, 14, 4), p: [0, h * 0.52, 0], c: '#8f97a2' },
    { g: box(0.03, 0.05, 0.012), p: [0.085, h * 0.76, 0], c: '#8f97a2' },
    { g: box(0.03, 0.05, 0.012), p: [-0.085, h * 0.76, 0], c: '#8f97a2' },
  ];
}

/** Milk churns waiting for the morning train: four of them on a low wooden stand, one lying on its side beside it. */
export function MilkChurns({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [{ g: box(0.62, 0.07, 0.56), p: [0, 0.035, 0], c: TIMBER }];
    for (let i = 0; i < 4; i++) parts.push({ g: box(0.62, 0.008, 0.12), p: [0, 0.074, -0.21 + i * 0.14], c: tone('#8f6c4c', seed + i, 0.09) });
    const at: [number, number][] = [[-0.16, -0.13], [0.15, -0.15], [-0.14, 0.14], [0.17, 0.12]];
    at.forEach(([x, z], i) => parts.push(moved(churnParts(0.36 + jit(seed, i) * 0.04, seed + i), [x, 0.078, z], jit(seed, i + 4) * 3)));
    const lying = fuse(churnParts(0.36, seed + 9));
    lying.rotateZ(PI / 2);
    lying.rotateY(0.5);
    lying.translate(0.2, 0.11, 0.5);
    parts.push({ g: lying });
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.45} />;
}

/**
 * A goods wagon on a siding, for the band beyond the ticket office: a
 * short length of line on sleepers ending at a buffer stop, and on it
 * an open plank wagon, cream ends, loaded with crates and barrels under
 * half a tarpaulin.
 */
export function GoodsWagon({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    // The siding: ballast, sleepers, two rails, lying along x.
    parts.push({ g: box(1.75, 0.02, 0.5), p: [0, 0.01, 0], c: BALLAST });
    for (let i = 0; i < 9; i++) parts.push({ g: box(0.07, 0.02, 0.4), p: [-0.76 + i * 0.19, 0.024, 0], c: tone('#6d5240', i, 0.1) });
    for (const s of [-1, 1]) parts.push({ g: box(1.72, 0.03, 0.03), p: [0, 0.045, s * 0.115], c: '#b9bfc7' });
    // The buffer stop at the left-hand end: two posts, a beam across them, a brace behind each.
    for (const s of [-1, 1]) {
      parts.push({ g: box(0.06, 0.3, 0.06), p: [-0.8, 0.15, s * 0.14], c: CREAM });
      parts.push(rod([-0.86, 0.02, s * 0.14], [-0.8, 0.26, s * 0.14], 0.022, TIMBER, 0.022, 5));
    }
    parts.push({ g: box(0.07, 0.1, 0.5), p: [-0.77, 0.27, 0], c: SIGNAL_RED });
    for (const s of [-1, 1]) parts.push({ g: box(0.072, 0.102, 0.06), p: [-0.77, 0.27, s * 0.12], c: '#f6f0de' });
    // The wagon.
    const W = 0.84;
    const D = 0.4;
    const y0 = 0.14;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        parts.push({ g: cyl(0.085, 0.085, 0.04, 14), p: [0.15 + sx * 0.25, 0.115, sz * 0.14], r: [PI / 2, 0, 0], c: '#3a3d44' });
      }
    }
    parts.push({ g: box(W, 0.05, D), p: [0.15, y0 + 0.025, 0], c: '#3a3d44' });
    const plank = '#9a5a44';
    for (const sz of [-1, 1]) {
      for (let i = 0; i < 3; i++) parts.push({ g: box(W, 0.062, 0.03), p: [0.15, y0 + 0.085 + i * 0.066, sz * (D / 2 - 0.015)], c: tone(plank, seed + i + sz, 0.07) });
      for (const k of [-0.3, 0, 0.3]) parts.push({ g: box(0.03, 0.2, 0.036), p: [0.15 + k, y0 + 0.15, sz * (D / 2 - 0.012)], c: '#6f3f30' });
    }
    for (const sx of [-1, 1]) parts.push({ g: box(0.03, 0.2, D), p: [0.15 + sx * (W / 2 - 0.015), y0 + 0.15, 0], c: CREAM });
    for (const sx of [-1, 1]) parts.push({ g: cyl(0.03, 0.03, 0.05, 8), p: [0.15 + sx * (W / 2 + 0.02), y0 + 0.06, 0.1], r: [0, 0, PI / 2], c: '#3a3d44' });
    // The load: two crates, two barrels, and a tarpaulin thrown over the right-hand half.
    parts.push({ g: box(0.2, 0.2, 0.2), p: [-0.12, y0 + 0.15, -0.06], r: [0, 0.2, 0], c: '#c9a878' });
    parts.push({ g: box(0.16, 0.16, 0.16), p: [0.08, y0 + 0.13, 0.08], r: [0, -0.3, 0], c: '#b8946a' });
    for (const [x, z] of [[-0.14, 0.11], [0.06, -0.1]] as const) {
      parts.push({ g: cyl(0.07, 0.07, 0.2, 12), p: [x + 0.02, y0 + 0.15, z], c: '#8f6238' });
      parts.push({ g: hoop(0.072, 0.007, 12, 4), p: [x + 0.02, y0 + 0.2, z], c: '#4a4e56' });
    }
    parts.push({ g: ball(0.5, 12, 7), p: [0.36, y0 + 0.2, 0], s: [0.42, 0.2, 0.42], c: '#5f7f74' });
    parts.push({ g: box(0.42, 0.012, 0.44), p: [0.36, y0 + 0.26, 0], c: '#557268' });
    const g = fuse(parts);
    void seed;
    g.translate(0, GROUND, 0);
    return g;
  }, [seed]);
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * The sign at the level crossing: a post, cream above a green foot,
 * and two boards crossed on it, cream with a dark red end to each,
 * leaned back so the cross is seen from above. Blank: this railway
 * writes nothing down.
 */
export function CrossingSign({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.05, 0.06, 0.12, 8), p: [0, 0.06, 0], c: GREEN_DEEP },
      { g: cyl(0.025, 0.03, 0.62, 8), p: [0, 0.4, 0], c: CREAM },
    ];
    const cross: Part[] = [];
    for (const s of [-1, 1]) {
      cross.push({ g: box(0.66, 0.1, 0.016), p: [0, 0, 0], r: [0, 0, s * 0.62], c: '#f6f0de' });
      for (const e of [-1, 1]) cross.push({ g: box(0.09, 0.102, 0.018), p: [e * 0.285 * Math.cos(0.62), e * s * 0.285 * Math.sin(0.62), 0], r: [0, 0, s * 0.62], c: SIGNAL_RED });
    }
    cross.push({ g: cyl(0.03, 0.03, 0.03, 8), p: [0, 0, 0.01], r: [PI / 2, 0, 0], c: BRASS });
    const x = fuse(cross);
    // Leaned well back: the camera is overhead.
    x.rotateX(-0.95);
    x.translate(0, 0.72, 0.03);
    parts.push({ g: x });
    void seed;
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.6} />;
}
