import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { CASTLE, FAIRWAY, FROG, GROUND, holeOf, jit, LOG, MILL, POND, SAIL_SECONDS, TEE_Z } from './minigolfPlace';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';

/*
  The Mini Golf course's own pieces (coin shop, built 14 Dec 2026): the
  brick kerb round the tray with its coping stones, bumper boards and
  little flags; the two neighboring holes that run down the strips
  beside it, flat on the paving; the windmill on one far corner and the
  striped lighthouse on the other; the pail of balls on each of the
  retreat's posts; and what stands about the course: tubs of flowers,
  benches, a castle hole, a pond with a fountain, flags. The golfers,
  their balls, the frog and the fountain's water are the life's
  (minigolfLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a kerb is its coping, a flag is a pennant tipped up to be
  seen, a tub is a ring of clay full of flowers, a bench is its slats.

  Everything that stands still is fused into one geometry per piece
  with its colors on the vertices, so a piece is one draw call. Placed
  from a hash of where it stands, never Math.random, so the board is
  the same every round.

  Colors: brick terracotta (browner and duller than the Red and Orange
  faces), cream, felt green (far darker than the Green face), a coral, a
  butter yellow, a dusty teal and a lilac, all paler or duller than the
  faces they are nearest. No lettering and no numbers anywhere: every
  flag is a plain color.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;

export const CREAM = '#f3ecd8';
export const BRICK = '#b96f52';
export const MORTAR = '#e2d6bd';
export const FELT = '#2f8058';
export const FELT_DEEP = '#256a48';
export const CORAL = '#e8806a';
export const BUTTER = '#f2cc5c';
export const TEAL = '#4aa3b0';
export const LILAC = '#b79ad6';
export const WHITE = '#fbf8ee';
export const STEEL = '#b9c0c9';
export const WOOD = '#9a6a44';
const LEAF = '#4f9a54';

const tmpColor = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two bricks are quite alike. */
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

/** A flat rectangle lying face up at height `y`. */
function flat(x0: number, z0: number, x1: number, z1: number, y: number, c: string): Part {
  const g = new THREE.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0));
  g.rotateX(-Math.PI / 2);
  return { g, p: [(x0 + x1) / 2, y, (z0 + z1) / 2], c };
}

/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 20): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-Math.PI / 2);
  return { g, p, c };
}

/**
 * A little flag: a thin pole standing on the origin and a plain pennant
 * at its top, blown toward the player and tipped up, so that from
 * overhead it is a triangle of color and not a line.
 */
export function pennantParts(at: V3, h: number, size: number, color: string, seed: number, pole = CREAM): Part[] {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(size, -size * 0.34);
  s.lineTo(0, -size * 0.68);
  const g = new THREE.ShapeGeometry(s);
  // Tipped back to lie nearly flat, its point blown a little to one side.
  g.rotateX(-(1.05 + jit(seed, 1) * 0.25));
  g.rotateY((jit(seed, 2) - 0.5) * 0.7);
  return [
    rod([at[0], at[1], at[2]], [at[0], at[1] + h, at[2]], 0.012, pole, 0.01, 5),
    { g: ball(0.022, 6, 5), p: [at[0], at[1] + h + 0.01, at[2]], c: BUTTER },
    { g, p: [at[0] + 0.006, at[1] + h - 0.015, at[2] + 0.004], c: color },
  ];
}

/* ── the brick kerb ───────────────────────────────────────────────── */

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

/** How many coping stones a long wall and a short wall carry. */
const STONES_LONG = 24;
const STONES_SHORT = 10;
/** A little flag stands on every third stone. */
const FLAG_EVERY = 3;
export const FLAG_HUES = [CORAL, BUTTER, TEAL, LILAC, WHITE];
/** The courses of brick on a face, and how long a brick is. */
const COURSES = 8;
const BRICK_LEN = 0.36;

/**
 * The kerb: a wall of terracotta brick. On the faces a player can see
 * (the far wall's and the two long walls' inner faces) every brick is
 * laid, eight courses in running bond with pale mortar between, above a
 * cream bumper board along the foot where a ball would knock; the
 * other faces are boarded plainly. Along the top lie cream coping
 * stones, one after another with a joint between, and outside them a
 * soldier course of small bricks on edge, so the wall is two lines
 * from overhead. A little flag stands on every third stone, a plain
 * pennant of coral, butter, teal, lilac or white.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function kerbParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = Math.atan2(-run.tz, run.tx);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const n = run.long ? STONES_LONG : STONES_SHORT;
    const pl = (to - from) / n;
    // The top of the wall, as the camera sees it: bricks laid on edge right across it, one after another,
    // and a line of cream coping stones along its inner side. Nothing of either is over the tray.
    const bricks = Math.round((to - from) / 0.125);
    for (let k = 0; k < bricks; k++) {
      const q = run.id * 300 + k * 3.7;
      const s = from + ((k + 0.5) / bricks) * (to - from);
      const hue = jit(q, 5) > 0.88 ? '#a35d44' : jit(q, 5) < 0.12 ? '#c98464' : BRICK;
      parts.push({ g: box((to - from) / bricks - 0.016, 0.06, T - 0.15), p: on(run, s, 0.073, WH + 0.03), r: [0, yaw, 0], c: tone(hue, q, 0.08) });
    }
    for (let k = 0; k < n; k++) {
      const q = run.id * 100 + k * 7.3;
      const mid = from + (k + 0.5) * pl;
      parts.push({ g: box(pl - 0.02, 0.075, 0.13), p: on(run, mid, -(T / 2) + 0.069, WH + 0.0375), r: [0, yaw, 0], c: tone(k % 2 ? '#efe6cf' : CREAM, q, 0.035) });
      if (k % FLAG_EVERY === 1) {
        const [fx, fy, fz] = on(run, mid, 0.08, WH + 0.06);
        parts.push(...pennantParts([fx, fy, fz], 0.32, 0.25, FLAG_HUES[(Math.floor(k / FLAG_EVERY) + run.id * 2) % FLAG_HUES.length], q));
        parts.push({ g: cyl(0.032, 0.04, 0.024, 8), p: [fx, fy + 0.012, fz], c: CREAM });
      }
    }
    // The bed the top is laid on: mortar, showing in every joint.
    parts.push({ g: box(to - from, 0.02, T + 0.004), p: on(run, (from + to) / 2, 0, WH + 0.006), r: [0, yaw, 0], c: '#c9bb9c' });

    for (const face of [-1, 1]) {
      const o = face * (T / 2 + 0.002);
      const inner = face < 0;
      // Which faces a player ever sees: the inner faces of the far wall and of the two long walls.
      const seen = inner && run.id !== 3;
      // The mortar behind the bricks.
      parts.push({ g: box(to - from, WH - 0.02, 0.004), p: on(run, (from + to) / 2, o, WH / 2), r: [0, yaw, 0], c: seen ? MORTAR : tone(BRICK, run.id * 9 + face, 0.03) });
      if (!seen) continue;
      const courseH = (WH - 0.26) / COURSES;
      for (let row = 0; row < COURSES; row++) {
        const y = 0.25 + (row + 0.5) * courseH;
        const shift = row % 2 ? BRICK_LEN / 2 : 0;
        const count = Math.ceil((to - from + shift) / BRICK_LEN);
        for (let i = 0; i < count; i++) {
          const s0 = Math.max(from, from - shift + i * BRICK_LEN);
          const s1 = Math.min(to, from - shift + (i + 1) * BRICK_LEN);
          if (s1 - s0 < 0.04) continue;
          const q = run.id * 1000 + row * 37 + i * 3.1;
          // Mostly terracotta, the odd one fired darker or paler.
          const hue = jit(q, 5) > 0.9 ? '#a35d44' : jit(q, 5) < 0.1 ? '#c98464' : BRICK;
          parts.push({ g: box(s1 - s0 - 0.022, courseH - 0.022, 0.006), p: on(run, (s0 + s1) / 2, face * (T / 2 + 0.005), y), r: [0, yaw, 0], c: tone(hue, q, 0.07) });
        }
      }
      // The bumper board along the foot, a dark felt-green line along its top edge.
      parts.push({ g: box(to - from, 0.22, 0.008), p: on(run, (from + to) / 2, face * (T / 2 + 0.006), 0.12), r: [0, yaw, 0], c: CREAM });
      parts.push({ g: box(to - from, 0.03, 0.009), p: on(run, (from + to) / 2, face * (T / 2 + 0.006), 0.225), r: [0, yaw, 0], c: FELT_DEEP });
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). Their tops are painted as a practice
  // green from above, a cup in the middle of each: flat, because these are right under the camera.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    parts.push({ g: box(0.66, 0.02, 0.66), p: [side * CX, top + 0.01, CZ], c: CREAM });
    parts.push({ g: box(0.54, 0.012, 0.54), p: [side * CX, top + 0.024, CZ], c: FELT });
    parts.push({ g: cyl(0.12, 0.12, 0.006, 18), p: [side * CX, top + 0.032, CZ], c: CREAM });
    parts.push({ g: cyl(0.085, 0.085, 0.008, 18), p: [side * CX, top + 0.034, CZ], c: '#23302b' });
  }
  return parts;
}

/**
 * The strings of bulbs: one sagging along the outside of the near wall
 * from corner post to corner post, and one each side of the kiosk from
 * a pole to the far corner of the wall. Where each bulb hangs, and
 * which of the warm colors it is.
 */
export function bulbSpots(): { p: V3; c: string }[] {
  const out: { p: V3; c: string }[] = [];
  const hues = ['#ffe9a8', '#ffc9a0', '#fff6d8', '#ffd98a'];
  const string = (a: V3, b: V3, n: number, sag: number, seed: number) => {
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      const dip = sag * 4 * k * (1 - k);
      out.push({ p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - dip, a[2] + (b[2] - a[2]) * k], c: hues[(i + seed) % hues.length] });
    }
  };
  string([-2.3, WH + 0.2, OUT_Z + 0.08], [2.3, WH + 0.2, OUT_Z + 0.08], 17, 0.26, 0);
  for (const s of [-1, 1]) string([s * 4.1, 1.0, -6.9], [s * 2.8, WH + 0.25, -5.25], 7, 0.2, s > 0 ? 1 : 2);
  return out;
}

/** The wires those bulbs hang from, and the two poles the far ones are strung from. */
function stringParts(): Part[] {
  const parts: Part[] = [];
  const wire = (a: V3, b: V3, sag: number, steps: number) => {
    const at = (k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k) + 0.035, a[2] + (b[2] - a[2]) * k];
    for (let i = 0; i < steps; i++) parts.push(rod(at(i / steps), at((i + 1) / steps), 0.006, '#5a5348', 0.006, 4));
  };
  wire([-2.3, WH + 0.2, OUT_Z + 0.08], [2.3, WH + 0.2, OUT_Z + 0.08], 0.26, 10);
  for (const s of [-1, 1]) {
    wire([s * 4.1, 1.0, -6.9], [s * 2.8, WH + 0.25, -5.25], 0.2, 6);
    parts.push(rod([s * 4.1, GROUND, -6.9], [s * 4.1, 1.04, -6.9], 0.03, CREAM, 0.022, 6));
    parts.push({ g: cyl(0.09, 0.11, 0.05, 10), p: [s * 4.1, GROUND + 0.025, -6.9], c: '#d9cdb0' });
    parts.push({ g: ball(0.04, 8, 6), p: [s * 4.1, 1.07, -6.9], c: BUTTER });
  }
  return parts;
}

/* ── the neighboring holes ────────────────────────────────────────── */

/**
 * The left-hand hole's log: ONE WHOLE hollow log lying along the
 * fairway (David, 15 Dec 2026: "make the log on the left whole"; it was
 * half a shell standing on edge, open to the board). Bark all the way
 * round, a dark hollow right through it, and a pale ring of cut wood
 * round the hollow at both ends. It is bedded a little into the felt,
 * so the ball rolls in at one end along the fairway and out of the
 * other.
 */
export function logParts(): Part[] {
  const parts: Part[] = [];
  const x = -FAIRWAY.x;
  const y = GROUND + 0.012 + LOG.axis;
  const flare = 1.06;
  // The bark, all round: the near end is a little the fatter.
  const bark = new THREE.CylinderGeometry(LOG.radius * flare, LOG.radius, LOG.length, 18, 5, true);
  const barked = paintByFace(bark, (px, py, pz) => {
    const k = jit(Math.floor(py * 9) * 7 + Math.floor(Math.atan2(pz, px) * 3), 11);
    return k > 0.8 ? '#6f4c30' : k < 0.18 ? '#a37a52' : '#8a6242';
  });
  barked.rotateX(Math.PI / 2);
  parts.push({ g: barked, p: [x, y, LOG.z] });
  // The hollow: dark wood inside, the whole length.
  const hollow = new THREE.CylinderGeometry(LOG.radius * flare - LOG.wall, LOG.radius - LOG.wall, LOG.length - 0.004, 14, 1, true);
  hollow.rotateX(Math.PI / 2);
  parts.push({ g: hollow, p: [x, y, LOG.z], c: '#3a281a' });
  for (const e of [-1, 1]) {
    // The cut end: a pale ring of wood, the whole way round the dark of the hollow.
    const r = LOG.radius * (e < 0 ? 1 : flare);
    const ring = new THREE.RingGeometry(r - LOG.wall, r, 18, 1);
    if (e < 0) ring.rotateY(Math.PI);
    parts.push({ g: ring, p: [x, y, LOG.z + e * (LOG.length * 0.5 + 0.001)], c: '#d8b98a' });
    const lip = new THREE.TorusGeometry(r - 0.006, 0.012, 5, 18);
    parts.push({ g: lip, p: [x, y, LOG.z + e * LOG.length * 0.5], c: '#7a5638' });
  }
  // Moss on its top, and a knot.
  const top = y + LOG.radius;
  parts.push({ g: ball(0.5, 8, 6), p: [x + 0.03, top, LOG.z - 0.18], s: [0.2, 0.05, 0.3], c: '#6f9a4a' });
  parts.push({ g: ball(0.5, 8, 6), p: [x - 0.05, top - 0.008, LOG.z + 0.22], s: [0.14, 0.05, 0.2], c: '#7fa856' });
  parts.push({ g: cyl(0.035, 0.045, 0.05, 8), p: [x + 0.1, top - 0.03, LOG.z + 0.3], r: [0, 0, -0.5], c: '#6f4c30' });
  return parts;
}

/**
 * The two holes that run down the strips, flat on the paving: a ribbon
 * of felt each side in a kerb of small bricks, a dark rubber tee mat at
 * the far end where the golfer stands, and a thin worn line down the
 * middle the way the board's own green has one. The left-hand hole has
 * a whole hollow log lying along it for the ball to run through
 * (logParts) and a cup with a coral flag beyond; the right-hand hole ends under the frog
 * (minigolfLife.tsx). Beyond the kiosk: the castle hole's green on the
 * left, with its own cup and flag.
 */
export function courseParts(): Part[] {
  const parts: Part[] = [];
  const y = GROUND + 0.012;
  const { x, halfWidth: hw, zFar, kerb } = FAIRWAY;
  for (const side of [-1, 1]) {
    const { zNear, cupZ } = holeOf(side);
    const xa = side * (x - hw);
    const xb = side * (x + hw);
    // The felt, in two close greens by turns down its length: the mower's passes, crossways.
    const bands = Math.round((zNear - zFar) / 0.55);
    for (let i = 0; i < bands; i++) {
      const z0 = zFar + ((zNear - zFar) * i) / bands;
      const z1 = zFar + ((zNear - zFar) * (i + 1)) / bands;
      parts.push(flat(xa, z0, xb, z1, y, i % 2 ? '#2b7852' : FELT));
    }
    // The kerb: small bricks end to end down both sides, and across both ends.
    const n = Math.round((zNear - zFar) / 0.22);
    for (let i = 0; i < n; i++) {
      const z = zFar + ((i + 0.5) / n) * (zNear - zFar);
      for (const o of [-1, 1]) {
        const hue = (i + (o > 0 ? 1 : 0)) % 4 === 0 ? CREAM : BRICK;
        parts.push({ g: box(kerb, 0.05, (zNear - zFar) / n - 0.016), p: [side * x + o * (hw + kerb / 2), GROUND + 0.025, z], c: tone(hue, i * 3.3 + o + side * 50, 0.08) });
      }
    }
    for (const z of [zFar - kerb / 2, zNear + kerb / 2]) {
      for (let i = 0; i < 2; i++) parts.push({ g: box(hw + kerb - 0.012, 0.05, kerb), p: [side * x + (i - 0.5) * (hw + kerb), GROUND + 0.025, z], c: tone(i ? BRICK : CREAM, z * 7 + i + side, 0.08) });
    }
    // The tee: a dark rubber mat, two pale tee marks on it.
    parts.push(flat(side * x - 0.15, TEE_Z - 0.2, side * x + 0.15, TEE_Z + 0.2, y + 0.004, '#3c4743'));
    for (const dz of [-0.11, 0.11]) parts.push(disc(0.025, '#c9c2ac', [side * x - side * 0.09, y + 0.007, TEE_Z + dz], 8));
    // The putting line: worn dashes down the middle, as far as the cup, broken where the obstacle lies.
    for (let z = TEE_Z + 0.45; z < cupZ - 0.3; z += 0.34) {
      const mid = z + 0.08;
      if (side < 0 ? Math.abs(mid - LOG.z) < LOG.length / 2 + 0.12 : Math.abs(mid - FROG.z) < FROG.length / 2 + 0.22) continue;
      parts.push(flat(side * x - 0.014, z, side * x + 0.014, z + 0.16, y + 0.004, '#8fb894'));
    }
    // The cup: the dark of it, a cream rim, and the flag standing in it.
    parts.push(disc(0.115, CREAM, [side * x, y + 0.004, cupZ]));
    parts.push(disc(0.088, '#1f2a26', [side * x, y + 0.006, cupZ]));
    parts.push(...pennantParts([side * x, GROUND, cupZ], 0.62, 0.3, side < 0 ? CORAL : BUTTER, 77 + side, WHITE));
  }
  parts.push(...logParts());
  // Beyond the kiosk: the castle hole's green, a kerb round it, its cup and flag.
  {
    const gx0 = CASTLE.x - 0.88;
    const gx1 = CASTLE.x + 0.88;
    const gz0 = CASTLE.z - 0.5;
    const gz1 = CASTLE.z + 0.75;
    parts.push(flat(gx0, gz0, gx1, gz1, y, FELT));
    parts.push(flat(gx0 + 0.12, gz0 + 0.12, gx1 - 0.12, gz1 - 0.12, y + 0.003, '#2b7852'));
    for (let i = 0; i < 9; i++) {
      const px = gx0 + ((i + 0.5) / 9) * (gx1 - gx0);
      for (const z of [gz0 - kerb / 2, gz1 + kerb / 2]) parts.push({ g: box((gx1 - gx0) / 9 - 0.016, 0.05, kerb), p: [px, GROUND + 0.025, z], c: tone(i % 3 === 0 ? CREAM : BRICK, i + z, 0.08) });
    }
    for (let i = 0; i < 6; i++) {
      const pz = gz0 + ((i + 0.5) / 6) * (gz1 - gz0);
      for (const px of [gx0 - kerb / 2, gx1 + kerb / 2]) parts.push({ g: box(kerb, 0.05, (gz1 - gz0) / 6 - 0.016), p: [px, GROUND + 0.025, pz], c: tone(i % 3 === 1 ? CREAM : BRICK, i + px, 0.08) });
    }
    parts.push(disc(0.1, CREAM, [CASTLE.x + 0.55, y + 0.006, CASTLE.z + 0.45]));
    parts.push(disc(0.075, '#1f2a26', [CASTLE.x + 0.55, y + 0.008, CASTLE.z + 0.45]));
    parts.push(...pennantParts([CASTLE.x + 0.55, GROUND, CASTLE.z + 0.45], 0.55, 0.28, BUTTER, 31, WHITE));
    parts.push({ g: ball(0.06, 10, 8), p: [CASTLE.x - 0.5, GROUND + 0.07, CASTLE.z + 0.5], c: LILAC });
  }
  return parts;
}

/**
 * The kerb, the neighboring holes flat on the paving beside it, and the
 * strings of bulbs: two draw calls.
 */
export function BrickKerb() {
  const geo = useBuilt(() => fuse([...kerbParts(), ...courseParts(), ...stringParts()]));
  const spots = useMemo(() => bulbSpots(), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const tint = new THREE.Color();
    spots.forEach((spot, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(spot.p[0], spot.p[1], spot.p[2]));
      mesh.setColorAt(i, tint.set(spot.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [spots]);
  return (
    <group>
      <Fused geo={geo} rough={0.85} />
      <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} frustumCulled={false}>
        <sphereGeometry args={[0.045, 8, 6]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the kerb itself, built as the rest of it is, with a cream cap. Its top is at WH + 0.07. */
function cornerBlock(): Part[] {
  const parts: Part[] = [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: BRICK },
    { g: box(0.635, 0.22, 0.635), p: [0, 0.12, 0], c: CREAM },
    { g: box(0.68, 0.07, 0.68), p: [0, WH + 0.035, 0], c: CREAM },
  ];
  for (let row = 1; row < 8; row++) parts.push({ g: box(0.63, 0.016, 0.63), p: [0, 0.25 + row * 0.143, 0], c: MORTAR });
  return parts;
}

/**
 * One sail of the windmill, lying in its wheel's own plane and pointing
 * along +y from the hub: a dark spar, a white cloth along one side of it
 * with a coral tip, and a thin frame round the cloth. Bold, because the
 * whole wheel is drawn forty points across.
 */
function sailParts(length: number): Part[] {
  const from = length * 0.24;
  const tip = length * 0.76;
  return [
    { g: box(0.045, length, 0.024), p: [0, length / 2, 0], c: '#7a5234' },
    { g: box(0.17, tip - from, 0.012), p: [0.105, (from + tip) / 2, 0.004], c: WHITE },
    { g: box(0.17, length - tip, 0.012), p: [0.105, (tip + length) / 2, 0.004], c: CORAL },
    { g: box(0.02, length - from, 0.02), p: [0.195, (from + length) / 2, 0.004], c: '#7a5234' },
    { g: box(0.17, 0.02, 0.02), p: [0.105, from, 0.004], c: '#7a5234' },
  ];
}

/**
 * The windmill, on the far left corner: the obstacle every crazy-golf
 * course has. A round white tower on the corner of the kerb with a
 * coral band round its foot and an arched tunnel for the ball through
 * it, a coral cap, and four sails on a wheel in front of it. The wheel
 * is tipped well back so that from overhead it is a cross and not a
 * line, and set a hand outward so nothing of it is over the tray. The
 * sails turn, slowly.
 */
function Windmill() {
  const base = WH + 0.07;
  const geo = useBuilt(() => {
    const parts: Part[] = [
      ...cornerBlock(),
      // The tower: tapered, white, a coral band at its foot and a thin one under the cap.
      { g: cyl(0.2, 0.29, 0.72, 16), p: [-0.08, base + 0.36, -0.02], c: WHITE },
      { g: cyl(0.285, 0.3, 0.1, 16), p: [-0.08, base + 0.05, -0.02], c: CORAL },
      { g: cyl(0.212, 0.218, 0.05, 16), p: [-0.08, base + 0.66, -0.02], c: CORAL },
      // The tunnel through its foot, and a window above it: dark, toward the player.
      { g: cyl(0.085, 0.085, 0.03, 12), p: [-0.08, base + 0.16, 0.26], r: [Math.PI / 2 - 0.12, 0, 0], c: '#2a2f2c' },
      { g: box(0.17, 0.12, 0.03), p: [-0.08, base + 0.07, 0.262], r: [-0.12, 0, 0], c: '#2a2f2c' },
      { g: box(0.07, 0.09, 0.02), p: [-0.08, base + 0.46, 0.225], r: [-0.12, 0, 0], c: '#3c5a66' },
      // The cap, and the ball on top of it.
      { g: cone(0.27, 0.26, 16), p: [-0.08, base + 0.72 + 0.13, -0.02], c: CORAL },
      { g: ball(0.04, 8, 6), p: [-0.08, base + 0.72 + 0.27, -0.02], c: BUTTER },
      // The axle the wheel turns on.
      rod([-0.08, MILL.hubY - 0.12, 0.02], [MILL.hubX, MILL.hubY, MILL.hubZ], 0.03, WOOD, 0.03, 6),
    ];
    return fuse(parts);
  });
  const sails = useBuilt(() => {
    const parts: Part[] = [{ g: cyl(0.055, 0.055, 0.05, 10), r: [Math.PI / 2, 0, 0], c: BUTTER }];
    for (let i = 0; i < 4; i++) {
      const blade = fuse(sailParts(MILL.sail));
      blade.rotateZ((i * Math.PI) / 2);
      parts.push({ g: blade, p: [0, 0, 0.02] });
    }
    return fuse(parts);
  });
  const wheel = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (wheel.current) wheel.current.rotation.z = -(t / SAIL_SECONDS) * Math.PI * 2;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.7} />
      <group position={[MILL.hubX, MILL.hubY, MILL.hubZ]} rotation={[-MILL.tilt, 0, 0]}>
        <group ref={wheel}>
          <Fused geo={sails} rough={0.75} />
        </group>
      </group>
    </group>
  );
}

const LAMP_DIM = new THREE.Color('#f2d894');
const LAMP_BRIGHT = new THREE.Color('#fff8d8');

/**
 * The lighthouse, on the far right corner: the other obstacle. A round
 * tower in coral and white hoops, a railed gallery, a lamp room with a
 * warm lamp in it that swells and fades, and a coral cap. Fatter and
 * shorter than a real one and striped like a stick of rock: a toy.
 */
function ToyLighthouse() {
  const base = WH + 0.07;
  const geo = useBuilt(() => {
    const parts: Part[] = [...cornerBlock()];
    const H = 0.8;
    const bands = 4;
    for (let i = 0; i < bands; i++) {
      const r0 = 0.28 - (0.1 * i) / bands;
      const r1 = 0.28 - (0.1 * (i + 1)) / bands;
      parts.push({ g: cyl(r1, r0, H / bands, 18), p: [0, base + (H / bands) * (i + 0.5), 0], c: i % 2 ? WHITE : CORAL });
    }
    // The door at its foot, toward the player.
    parts.push({ g: box(0.11, 0.15, 0.03), p: [0, base + 0.08, 0.272], r: [-0.12, 0, 0], c: '#3c5a66' });
    // The gallery and its rail.
    parts.push({ g: cyl(0.26, 0.24, 0.045, 18), p: [0, base + H + 0.022, 0], c: '#3c5a66' });
    parts.push({ g: hoop(0.25, 0.013, 20, 5), p: [0, base + H + 0.12, 0], c: WHITE });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      parts.push({ g: cyl(0.01, 0.01, 0.09, 5), p: [Math.cos(a) * 0.25, base + H + 0.08, Math.sin(a) * 0.25], c: WHITE });
    }
    // The lamp room's frame, and the cap.
    parts.push({ g: cyl(0.15, 0.15, 0.025, 14), p: [0, base + H + 0.05, 0], c: WHITE });
    parts.push({ g: cone(0.19, 0.17, 14), p: [0, base + H + 0.31, 0], c: CORAL });
    parts.push({ g: ball(0.035, 8, 6), p: [0, base + H + 0.41, 0], c: BUTTER });
    return fuse(parts);
  });
  const lamp = useRef<THREE.MeshBasicMaterial | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      // Slow: a swell every five seconds, never a flash.
      if (lamp.current) lamp.current.color.copy(LAMP_DIM).lerp(LAMP_BRIGHT, 0.5 + 0.5 * Math.sin(t * 1.25));
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.65} />
      <mesh position={[0, base + 0.8 + 0.145, 0]}>
        <cylinderGeometry args={[0.125, 0.125, 0.17, 14]} />
        <meshBasicMaterial ref={lamp} color="#fff0b8" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The far corners: the windmill on the left, the lighthouse on the right. */
export function MinigolfCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <Windmill /> : <ToyLighthouse />)}</group>;
}

/* ── the pail of balls on the retreat's posts ─────────────────────── */

const PAIL_IN = 0.36;
const PAIL_FORE = 0.3;
const BALL_HUES = [WHITE, BUTTER, WHITE, CORAL, TEAL, WHITE, LILAC, WHITE];

/**
 * A pail of golf balls on each of the retreat's two posts. These two
 * are the things nearest the camera, so each is a pail seen from
 * straight above and nothing taller: a ring of painted tin (coral on
 * the left, teal on the right) with a cream rim, heaped with balls.
 * Carried on a bracket in toward the board, because the posts stand at
 * the very edge of what a phone shows.
 */
export function BallPail({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <Pail tin={left ? theme.retreat.canopy : TEAL} left={left} />}</group>;
}

function Pail({ tin, left }: { tin: string; left: boolean }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.25, 0.2, 0.2, 20), p: [0, 0.1, 0], c: tin },
      { g: hoop(0.25, 0.022, 22, 6), p: [0, 0.2, 0], c: CREAM },
      { g: cyl(0.228, 0.228, 0.01, 20), p: [0, 0.16, 0], c: '#3a3f3c' },
    ];
    // The balls: a ring of seven and three on top of them.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + (left ? 0.3 : 1.1);
      parts.push({ g: ball(0.07, 10, 8), p: [Math.cos(a) * 0.145, 0.2, Math.sin(a) * 0.145], c: BALL_HUES[(i + (left ? 0 : 3)) % BALL_HUES.length] });
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      parts.push({ g: ball(0.07, 10, 8), p: [Math.cos(a) * 0.06, 0.27, Math.sin(a) * 0.06], c: BALL_HUES[(i * 3 + (left ? 1 : 4)) % BALL_HUES.length] });
    }
    const pail = fuse(parts);
    const dx = left ? PAIL_IN : -PAIL_IN;
    pail.scale(0.9, 0.9, 0.9);
    pail.translate(dx, 1.3, PAIL_FORE);
    return fuse([
      { g: pail },
      rod([0, 1.18, 0], [dx, 1.3, PAIL_FORE], 0.03, CREAM, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: CREAM },
    ]);
  }, [tin, left]);
  return <Fused geo={geo} rough={0.5} />;
}

/* ── what stands about the course ─────────────────────────────────── */

/** Props are mounted on the tray's own zero (ThemedArena.tsx); the paving is a hand lower. This stands a piece on the paving. */
function grounded(parts: Part[]): THREE.BufferGeometry {
  const g = fuse(parts);
  g.translate(0, GROUND, 0);
  return g;
}

const BLOOMS = [CORAL, BUTTER, WHITE, LILAC, '#f2a6b8'];

/**
 * A tub of flowers: half a barrel of terracotta with a cream band,
 * dark earth in it, leaves, and a dozen flowers, mostly one color.
 */
export function FlowerTub({ color = CORAL, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.25, 0.2, 0.24, 16), p: [0, 0.12, 0], c: '#b96f52' },
      { g: cyl(0.258, 0.25, 0.04, 16), p: [0, 0.2, 0], c: CREAM },
      { g: cyl(0.225, 0.225, 0.02, 16), p: [0, 0.235, 0], c: '#4a3a2c' },
    ];
    for (let i = 0; i < 7; i++) {
      const a = jit(seed, i) * 6.283;
      const d = 0.06 + jit(seed, i + 10) * 0.13;
      parts.push({ g: ball(0.07, 7, 5), p: [Math.cos(a) * d, 0.26, Math.sin(a) * d], s: [1, 0.55, 1], c: tone(LEAF, seed + i, 0.12) });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283 + jit(seed, i + 20) * 0.4;
      const d = i < 8 ? 0.15 + jit(seed, i + 30) * 0.03 : 0.05 + jit(seed, i + 30) * 0.03;
      const hue = jit(seed, i + 40) > 0.3 ? color : BLOOMS[Math.floor(jit(seed, i + 50) * BLOOMS.length)];
      parts.push({ g: ball(0.048, 8, 6), p: [Math.cos(a) * d, 0.31, Math.sin(a) * d], s: [1, 0.6, 1], c: hue });
      parts.push({ g: ball(0.018, 6, 4), p: [Math.cos(a) * d, 0.335, Math.sin(a) * d], c: hue === BUTTER ? '#b98a2c' : BUTTER });
    }
    return grounded(parts);
  }, [color, seed]);
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * A park bench, lying along the strip: three broad planks for the
 * seat, a darker one raised behind for the back, and a cream-painted
 * iron end with an arm rest at each end. `out` (-1 left, 1 right) puts
 * its back to the outside, so it faces the board.
 */
export function ParkBench({ seed, out = 1 }: { seed: number; out?: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const L = 0.9;
    const plank = '#c08f5e';
    // The seat: three broad planks with a gap between. The back: one more, darker, raised and leaned.
    for (let i = 0; i < 3; i++) parts.push({ g: box(0.105, 0.03, L), p: [-out * (0.13 - i * 0.125), 0.22, 0], c: tone(plank, seed + i, 0.05) });
    parts.push({ g: box(0.035, 0.15, L), p: [out * 0.215, 0.36, 0], r: [0, 0, out * 0.25], c: '#8f6540' });
    // The cream iron ends: a foot under the seat, an arm rest over it.
    for (const z of [-L / 2 + 0.04, L / 2 - 0.04]) {
      parts.push({ g: box(0.44, 0.2, 0.05), p: [0.01 * out, 0.1, z], c: '#d9cdb0' });
      parts.push({ g: box(0.4, 0.04, 0.075), p: [out * 0.02, 0.36, z], c: CREAM });
      parts.push({ g: box(0.05, 0.14, 0.06), p: [-out * 0.16, 0.29, z], c: CREAM });
    }
    return grounded(parts);
  }, [seed, out]);
  return <Fused geo={geo} rough={0.75} />;
}

/**
 * The castle hole's obstacle: a toy castle across the green. A cream
 * curtain wall with square teeth along it and an arched gate for the
 * ball, a round tower at each end under a coral cone, and a pennant on
 * each.
 */
export function GolfCastle() {
  const geo = useBuilt(() => {
    const stone = '#e4dcc6';
    const parts: Part[] = [
      { g: box(0.9, 0.34, 0.3), p: [0, 0.17, 0], c: stone },
      { g: box(0.92, 0.03, 0.32), p: [0, 0.08, 0], c: '#cfc5aa' },
      // The gate: dark, arched, toward the player.
      { g: box(0.2, 0.16, 0.02), p: [0, 0.08, 0.152], c: '#2a2f2c' },
      { g: cyl(0.1, 0.1, 0.02, 12), p: [0, 0.16, 0.152], r: [Math.PI / 2, 0, 0], c: '#2a2f2c' },
    ];
    for (let i = 0; i < 6; i++) {
      for (const z of [-0.12, 0.12]) parts.push({ g: box(0.09, 0.07, 0.07), p: [-0.375 + i * 0.15, 0.375, z], c: tone(stone, i + z, 0.04) });
    }
    for (const s of [-1, 1]) {
      parts.push({ g: cyl(0.17, 0.19, 0.52, 14), p: [s * 0.5, 0.26, 0], c: tone(stone, s, 0.03) });
      parts.push({ g: cyl(0.2, 0.2, 0.04, 14), p: [s * 0.5, 0.52, 0], c: '#cfc5aa' });
      parts.push({ g: cone(0.21, 0.3, 14), p: [s * 0.5, 0.69, 0], c: s < 0 ? CORAL : TEAL });
      parts.push({ g: box(0.05, 0.09, 0.02), p: [s * 0.5, 0.3, 0.185], c: '#3c5a66' });
      parts.push(...pennantParts([s * 0.5, 0.82, 0], 0.2, 0.2, s < 0 ? BUTTER : WHITE, s * 3 + 5, STEEL));
    }
    return grounded(parts);
  });
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * The pond: a round pool in a kerb of pale stone. A band of sandy
 * shore shows under the edge of the water, the water is paler over the
 * shallows and deep in the middle, lily pads lie on it, and a stone
 * bowl stands in the middle for the fountain (its water is the life's,
 * minigolfLife.tsx).
 */
export function FountainPond({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const R = POND.r;
    const parts: Part[] = [];
    // The kerb: stones round it, each its own shade.
    const stones = 18;
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * Math.PI * 2;
      parts.push({ g: box(0.25, 0.09, 0.17), p: [Math.cos(a) * (R + 0.05), 0.045, Math.sin(a) * (R + 0.05)], r: [0, -a + Math.PI / 2, 0], c: tone('#d9cdb0', seed + i, 0.08) });
    }
    // The shore under the water, then the shallows, then the deep.
    parts.push({ g: cyl(R, R, 0.012, 32), p: [0, 0.012, 0], c: '#e0cfa2' });
    parts.push({ g: cyl(R - 0.1, R - 0.1, 0.012, 32), p: [0, 0.02, 0], c: '#8fd0cf' });
    parts.push({ g: cyl(R - 0.22, R - 0.22, 0.012, 32), p: [0, 0.027, 0], c: '#55adc0' });
    parts.push({ g: cyl(R - 0.4, R - 0.4, 0.012, 28), p: [0, 0.034, 0], c: '#2f86a6' });
    // Lily pads, a flower on one.
    const pads: [number, number, number][] = [[0.42, 0.28, 0.11], [-0.46, -0.2, 0.1], [0.1, -0.52, 0.09], [-0.3, 0.45, 0.085]];
    pads.forEach(([px, pz, r], i) => {
      const g = new THREE.CircleGeometry(r, 12, 0.4 + i, Math.PI * 2 - 0.7);
      g.rotateX(-Math.PI / 2);
      parts.push({ g, p: [px, 0.045, pz], c: i % 2 ? '#5d9a4a' : '#6fae58' });
    });
    parts.push({ g: ball(0.035, 8, 5), p: [0.42, 0.06, 0.28], s: [1, 0.6, 1], c: '#f2a6b8' });
    // The fountain: a pedestal and a bowl, water in the bowl.
    parts.push({ g: cyl(0.07, 0.1, 0.16, 12), p: [0, 0.1, 0], c: '#d9cdb0' });
    parts.push({ g: cyl(0.2, 0.09, 0.08, 18), p: [0, 0.2, 0], c: '#e4dcc6' });
    parts.push({ g: cyl(0.17, 0.17, 0.01, 18), p: [0, 0.236, 0], c: '#8fd0cf' });
    parts.push({ g: cyl(0.03, 0.04, 0.1, 8), p: [0, 0.28, 0], c: '#d9cdb0' });
    return grounded(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.45} />;
}

/**
 * A score flag on a tall pole: a round cream foot, a white pole with a
 * butter ball on top, and a long plain pennant blown toward the player
 * and tipped up. No number on it: its color is which hole it is.
 */
export function ScoreFlag({ color = CORAL, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const H = 1.05;
    return grounded([
      { g: cyl(0.12, 0.14, 0.05, 12), p: [0, 0.025, 0], c: '#d9cdb0' },
      ...pennantParts([0, 0.03, 0], H, 0.46, color, seed, WHITE),
    ]);
  }, [color, seed]);
  return <Fused geo={geo} rough={0.7} />;
}
