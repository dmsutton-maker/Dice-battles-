import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import {
  BOWL, FISH, GLASS, GROUND, JELLIES, JELLY_SWIM, JELLY_TANK, jellyAt, jit, LIGHT_BANDS, PORTHOLE, TANK, TUBE,
} from './aquariumPlace';
import { ball, box, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import { ARENA_THEMES } from './themeData';
import type { ArenaTheme } from './themeData';
import { troughOf, WaterSurface } from './water';

/*
  The Aquarium's own pieces (coin shop, built 14 Dec 2026): the four
  tanks the walls are, each with a lit glass front, brushed rails round
  its open top and sand, coral and sea grass on its bed; the tall
  jellyfish tank on one far corner and the big porthole tank on the
  other; the fish bowl on each of the retreat's posts; the bands of
  blue light and the way-finding fish on the hall's carpet; and what
  stands about the hall: benches, rope barriers, signs in planters and
  bubble lamps. The fish, the ray, the turtle, the bubbles and the
  visitor are the life's (aquariumLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a tank is the water in its open top, a jellyfish is its
  bell, a sign is tipped back to be seen, a bench is its cushions.

  Everything that stands still is fused into one geometry per piece
  with its colors on the vertices, so a piece is one draw call. Placed
  from a hash of where it stands, never Math.random, so the board is
  the same every round.

  Colors: brushed steel, deep teals and navies, the pale aqua of lit
  water, sand, and corals in a dusty rose, an ochre, a lilac and a mint,
  all paler or duller than the faces they are nearest. No lettering and
  no numbers anywhere: every sign is a picture.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const T = wallThickness;

export const STEEL = '#b4c0c8';
export const STEEL_DARK = '#8496a2';
export const SLATE = '#33444f';
export const TEAL = '#2f7f8f';
export const SAND = '#d8c89c';
export const CREAM = '#f2f6f4';
export const ROSE = '#e39a9a';
export const OCHRE = '#dcb268';
export const LILAC = '#b7a2d8';
export const MINT = '#7fcfb4';
export const KELP = '#3f9a72';
export const PEACH = '#f0b49a';
const CORALS = [ROSE, OCHRE, LILAC, MINT, '#f2c4cf'];

const tmpColor = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two panels of steel are quite alike. */
export function tone(hex: string, seed: number, spread = 0.05): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

function Fused({ geo, rough = 0.6, metal = 0 }: { geo: THREE.BufferGeometry; rough?: number; metal?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} metalness={metal} side={THREE.DoubleSide} />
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
function disc(r: number, c: string, p: V3, n = 20, s?: V3): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-Math.PI / 2);
  return { g, p, c, s };
}

/**
 * A fish seen from the side, as a flat shape in the xy plane with its
 * nose at +x: a deep oval body, a forked tail and a fin on its back.
 * The simplest fish there is, the one a child draws.
 */
export function fishShape(length: number = FISH.length, depth: number = FISH.depth): THREE.Shape {
  const L = length / 2;
  const D = depth / 2;
  const s = new THREE.Shape();
  s.moveTo(L, 0);
  s.quadraticCurveTo(L * 0.55, D * 1.05, -L * 0.08, D * 0.92);
  // The fin on its back.
  s.lineTo(-L * 0.2, D * 1.35);
  s.lineTo(-L * 0.36, D * 0.72);
  s.quadraticCurveTo(-L * 0.5, D * 0.42, -L * 0.6, D * 0.2);
  // The tail, forked.
  s.lineTo(-L, D * 0.95);
  s.lineTo(-L * 0.84, 0);
  s.lineTo(-L, -D * 0.95);
  s.lineTo(-L * 0.6, -D * 0.2);
  s.quadraticCurveTo(-L * 0.4, -D * 0.6, -L * 0.08, -D * 0.92);
  s.quadraticCurveTo(L * 0.55, -D * 1.05, L, 0);
  return s;
}

/** A five-armed star, flat in the xy plane: a starfish. */
export function starShape(outer: number, inner: number, arms = 5): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < arms * 2; i++) {
    const a = (i / (arms * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? inner : outer;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

/** A flat shape laid face up on the ground, its own +x pointing along `yaw`. */
function laid(shape: THREE.Shape, c: string, p: V3, yaw = 0, segments = 6): Part {
  const g = new THREE.ShapeGeometry(shape, segments);
  g.rotateX(-Math.PI / 2);
  return { g, p, r: [0, yaw, 0], c };
}

/* ── the tanks ────────────────────────────────────────────────────── */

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

/** How many tanks a long wall and an end wall are. */
export const TANKS_LONG = Math.round(innerDepth / TANK.module);
export const TANKS_SHORT = Math.round(innerWidth / TANK.module);

/** Which faces of the walls a player ever sees: the inner faces of the far wall and of the two long walls, and the near wall's outer face. */
const SEEN: readonly { run: number; face: -1 | 1 }[] = [
  { run: 0, face: -1 },
  { run: 1, face: -1 },
  { run: 2, face: -1 },
  { run: 3, face: 1 },
];

/**
 * The tanks' frames: steel, and everything that stands still in and on
 * them. Round every tank's open top run two brushed rails with a brace
 * across between one tank and the next, a bolt at every joint; on the
 * bed under the water lie patches of sand, lumps of coral, tufts of
 * sea grass and dark stones. Down every glass front that a player can
 * see stand steel mullions, a rail above and a dark plinth with a
 * kick strip below.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function tankParts(): Part[] {
  const parts: Part[] = [];
  for (const run of RUNS) {
    const yaw = Math.atan2(-run.tz, run.tx);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const n = run.long ? TANKS_LONG : TANKS_SHORT;
    const pl = (to - from) / n;
    const mid = (from + to) / 2;
    // The bed of the tanks: the dark the water lies on.
    parts.push({ g: box(to - from, 0.012, T - 0.02), p: on(run, mid, 0, WH + 0.006), r: [0, yaw, 0], c: '#0f4458' });
    for (let k = 0; k < n; k++) {
      const q = run.id * 100 + k * 7.3;
      const s0 = from + k * pl;
      const c = s0 + pl / 2;
      // The two rails, a length to each tank, each its own shade of steel.
      for (const side of [-1, 1]) {
        parts.push({
          g: box(pl - 0.012, TANK.railHeight, TANK.rail),
          p: on(run, c, side * (T / 2 - TANK.rail / 2), WH + TANK.railHeight / 2),
          r: [0, yaw, 0],
          c: tone(STEEL, q + side, 0.045),
        });
        // A brushed line along the top of each: a darker hair of steel.
        parts.push({ g: box(pl - 0.05, 0.004, 0.012), p: on(run, c, side * (T / 2 - TANK.rail / 2), WH + TANK.railHeight + 0.002), r: [0, yaw, 0], c: STEEL_DARK });
      }
      // What lies on the bed, seen through the water: a patch of sand, then coral, grass and stones.
      const ox = (jit(q, 1) - 0.5) * 0.12;
      parts.push(disc(0.5, '#6f9c8c', on(run, c + (jit(q, 2) - 0.5) * pl * 0.4, ox, TANK.bedY + 0.002), 9, run.long ? [0.17, 1, pl * 0.3] : [pl * 0.3, 1, 0.17]));
      const things = 4;
      for (let i = 0; i < things; i++) {
        const along = s0 + 0.1 + ((i + 0.2 + jit(q, 10 + i) * 0.6) / things) * (pl - 0.2);
        const across = (jit(q, 20 + i) - 0.5) * (TANK.water - 0.13);
        const kind = jit(q, 30 + i);
        const at = on(run, along, across, TANK.bedY);
        if (kind < 0.42) {
          // Coral: a low round head, a paler crown on it.
          const hue = CORALS[Math.floor(jit(q, 40 + i) * CORALS.length)];
          const r = 0.045 + jit(q, 50 + i) * 0.03;
          parts.push({ g: ball(r, 9, 6), p: [at[0], at[1] + 0.004, at[2]], s: [1, 0.3, 1], c: hue });
          parts.push({ g: ball(r * 0.5, 7, 5), p: [at[0] + r * 0.2, at[1] + 0.012, at[2] - r * 0.15], s: [1, 0.3, 1], c: '#fbf4ee' });
        } else if (kind < 0.72) {
          // Sea grass: a fan of four blades lying open.
          for (let b = 0; b < 4; b++) {
            const a = (b / 4) * Math.PI + jit(q, 60 + i + b) * 0.5;
            parts.push({ g: box(0.1, 0.004, 0.016), p: [at[0] + Math.cos(a) * 0.04, at[1] + 0.006 + b * 0.0015, at[2] + Math.sin(a) * 0.04], r: [0, -a, 0], c: b % 2 ? KELP : '#58b888' });
          }
        } else {
          parts.push({ g: ball(0.04 + jit(q, 70 + i) * 0.02, 7, 5), p: [at[0], at[1] + 0.003, at[2]], s: [1.2, 0.3, 0.9], c: '#2c5564' });
        }
      }
    }
    // The braces across the top between one tank and the next, and a bolt on each rail at every one.
    for (let k = 0; k <= n; k++) {
      const s = from + k * pl;
      const end = k === 0 || k === n;
      if (!(run.long && end)) parts.push({ g: box(0.05, 0.07, T - 2 * TANK.rail + 0.01), p: on(run, s, 0, WH + 0.035), r: [0, yaw, 0], c: STEEL });
      for (const side of [-1, 1]) {
        if (run.long && end) continue;
        parts.push({ g: cyl(0.016, 0.016, 0.012, 8), p: on(run, s, side * (T / 2 - TANK.rail / 2), WH + TANK.railHeight + 0.006), c: '#dfe7ec' });
      }
    }

    // The glass fronts a player sees: the steel round each pane. The pane itself is the lit picture (TankGlass).
    for (const seen of SEEN) {
      if (seen.run !== run.id) continue;
      const o = seen.face * (T / 2 + 0.005);
      // The plinth along the foot, and the kick strip along its top.
      parts.push({ g: box(to - from, GLASS.from - 0.03, 0.008), p: on(run, mid, o, (GLASS.from - 0.03) / 2), r: [0, yaw, 0], c: SLATE });
      parts.push({ g: box(to - from, 0.03, 0.01), p: on(run, mid, o, GLASS.from - 0.015), r: [0, yaw, 0], c: STEEL_DARK });
      // The rail above the glass.
      parts.push({ g: box(to - from, WH - GLASS.to, 0.01), p: on(run, mid, o, (WH + GLASS.to) / 2), r: [0, yaw, 0], c: STEEL });
      // The mullions.
      for (let k = 0; k <= n; k++) {
        const s = Math.min(to - 0.03, Math.max(from + 0.03, from + k * pl));
        parts.push({ g: box(0.06, GLASS.to - GLASS.from, 0.011), p: on(run, s, o, (GLASS.from + GLASS.to) / 2), r: [0, yaw, 0], c: tone(STEEL, run.id * 31 + k, 0.04) });
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On the top of each, flat, because these
  // are right under the camera: a round plate of the floor's teal with a starfish on it.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    const px = side * (halfW + T);
    parts.push(disc(0.27, '#1d5868', [px, top + 0.004, OUT_Z], 24));
    parts.push({ g: hoop(0.27, 0.016, 28, 5), p: [px, top + 0.006, OUT_Z], c: STEEL_DARK });
    parts.push(laid(starShape(0.2, 0.09), PEACH, [px, top + 0.008, OUT_Z], side * 0.3));
    parts.push(disc(0.035, '#f7cdb8', [px, top + 0.011, OUT_Z], 10));
  }
  return parts;
}

/**
 * What is on the hall's carpet: a line of way-finding fish down each
 * strip, pale shapes let into the carpet that all swim the way the
 * tour goes (up the left-hand side, back down the right), and a brass
 * drain cover or two. Flat, and nowhere near the pads.
 */
export function hallParts(): Part[] {
  const parts: Part[] = [];
  const y = GROUND + 0.004;
  for (const side of [-1, 1]) {
    for (const z of [-4.55, -2.0, 0.55, 2.35]) {
      const zz = z + (side > 0 ? 0.35 : 0);
      // Nose away from the player on the left, toward the player on the right.
      parts.push(laid(fishShape(0.42, 0.17), '#5f7f9c', [side * 3.52, y, zz], side < 0 ? Math.PI / 2 : -Math.PI / 2));
      parts.push(disc(0.018, '#22344a', [side * 3.52 + 0.03, y + 0.003, zz + (side < 0 ? -0.12 : 0.12)], 8));
    }
  }
  return parts;
}

/* ── the lit glass ────────────────────────────────────────────────── */

const SCENE_W = 736;
const SCENE_H = 96;
/** How long and how high the picture is, in the board's own units: the length of a long wall, and the height of a pane. */
const SCENE_LEN = innerDepth;
const SCENE_HIGH = GLASS.to - GLASS.from;

type Rgb = [number, number, number];
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
const step = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 || 1e-6)));
  return t * t * (3 - 2 * t);
};
/** Smooth noise along one line, from the board's own hash. */
function wave(x: number, k: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return jit(i, k) * (1 - s) + jit(i + 1, k) * s;
}
const hexRgb = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const CORAL_RGB = CORALS.map(hexRgb);

/**
 * One point of the picture behind the glass, `x` along the wall and
 * `y` up it in the board's own units: lit water, pale at the top where
 * the lamps are and deep at the bottom, shafts of light slanting down
 * through it; dark rocks at the back; a bed of rippled sand; heads,
 * fans and branches of coral; sea grass; and a few small fish far off,
 * in silhouette. A pure function of where the point is.
 */
export function tankScene(x: number, y: number): Rgb {
  const k = y / SCENE_HIGH;
  let c = mixRgb([16, 104, 140], [92, 208, 226], Math.pow(Math.max(0, k), 1.15));
  // Shafts of light from the lamps over the water.
  const shaft = step(0.55, 1, 0.5 + 0.5 * Math.sin(x * 3.3 + y * 1.5 + wave(x * 0.7, 7) * 2.5));
  c = mixRgb(c, [176, 238, 244], shaft * (0.1 + 0.2 * k));
  // The rocks at the back.
  const rockTop = 0.2 + 0.24 * wave(x * 1.25, 1) + 0.07 * wave(x * 4.3, 2);
  c = mixRgb(c, [12, 78, 108], step(0.02, -0.02, y - rockTop) * 0.62);
  // Far fish, in silhouette: a few to a tank.
  const fc = Math.floor(x / 0.9);
  for (let i = fc - 1; i <= fc + 1; i++) {
    if (jit(i, 11) < 0.25) continue;
    const fx = (i + 0.2 + jit(i, 12) * 0.6) * 0.9;
    const fy = 0.5 + jit(i, 13) * 0.42;
    const way = jit(i, 14) > 0.5 ? 1 : -1;
    const dx = (x - fx) * way;
    const dy = y - fy;
    const body = (dx / 0.075) ** 2 + (dy / 0.03) ** 2;
    const tail = dx < -0.06 && dx > -0.12 && Math.abs(dy) < (-0.055 - dx) * 0.75;
    if (body < 1 || tail) c = mixRgb(c, [14, 86, 120], 0.6);
  }
  // What grows on the bed: one thing to every half unit or so.
  const CELL = 0.46;
  const gc = Math.floor(x / CELL);
  for (let i = gc - 1; i <= gc + 1; i++) {
    const px = (i + 0.25 + jit(i, 21) * 0.5) * CELL;
    const kind = jit(i, 22);
    const dx = x - px;
    if (kind < 0.3) {
      // Sea grass: four blades, each swaying its own way.
      for (let b = 0; b < 4; b++) {
        const h = 0.34 + jit(i * 7 + b, 23) * 0.42;
        if (y > h) continue;
        const bx = (b - 1.5) * 0.045 + Math.sin(y * 5.5 + i + b * 1.7) * 0.03 * (y / h);
        const w = 0.02 * (1 - (y / h) * 0.8) + 0.004;
        const on = step(w, w * 0.55, Math.abs(dx - bx));
        c = mixRgb(c, mixRgb([34, 140, 104], [120, 218, 160], y / h), on * 0.92);
      }
    } else if (kind < 0.55) {
      // A coral head: round, stippled, a light on its crown.
      const hue = CORAL_RGB[Math.floor(jit(i, 24) * CORAL_RGB.length)];
      const r = 0.1 + jit(i, 25) * 0.05;
      const d = Math.hypot(dx, (y - (0.1 + r * 0.8)) * 1.15);
      if (d < r) {
        const dots = 0.5 + 0.5 * Math.sin(dx * 110) * Math.sin(y * 110);
        let h = mixRgb(hue, [255, 255, 255], 0.28 * step(0.3, 1, (y - 0.1) / (r * 1.7)));
        h = mixRgb(h, mixRgb(hue, [30, 60, 90], 0.4), dots * 0.22 + step(0.7, 1, d / r) * 0.3);
        c = mixRgb(c, h, 0.94);
      }
    } else if (kind < 0.78) {
      // A sea fan: a half round of fine ribs on a stem.
      const hue = CORAL_RGB[Math.floor(jit(i, 26) * CORAL_RGB.length)];
      const R = 0.17 + jit(i, 27) * 0.07;
      const base = 0.16;
      const d = Math.hypot(dx, y - base);
      if (y >= base && d < R) {
        const a = Math.atan2(y - base, dx);
        const rib = 0.5 + 0.5 * Math.sin(a * 22);
        const ring = 0.5 + 0.5 * Math.sin(d * 150);
        c = mixRgb(c, mixRgb(hue, [255, 255, 255], 0.15), 0.35 + 0.55 * Math.max(step(0.45, 0.9, rib), step(0.75, 0.95, ring)));
      } else if (y < base && Math.abs(dx) < 0.014) {
        c = mixRgb(c, mixRgb(hue, [30, 60, 90], 0.3), 0.9);
      }
    } else {
      // Branching coral: three arms from one foot.
      const hue = CORAL_RGB[Math.floor(jit(i, 28) * CORAL_RGB.length)];
      for (let b = 0; b < 3; b++) {
        const lean = (b - 1) * 0.5 + (jit(i * 5 + b, 29) - 0.5) * 0.3;
        const len = 0.2 + jit(i * 5 + b, 30) * 0.14;
        const ty = y - 0.08;
        if (ty < 0 || ty > len) continue;
        const cx2 = Math.tan(lean) * ty;
        const w = 0.026 * (1 - (ty / len) * 0.45);
        const on = step(w, w * 0.6, Math.abs(dx - cx2));
        c = mixRgb(c, mixRgb(hue, [255, 255, 255], 0.3 * (ty / len)), on * 0.95);
      }
    }
  }
  // The sand, rippled, a pebble here and there.
  const sandTop = 0.115 + 0.02 * Math.sin(x * 5.3) + 0.012 * Math.sin(x * 13.1 + 1);
  if (y < sandTop + 0.01) {
    const ripple = 0.5 + 0.5 * Math.sin(x * 46 + Math.sin(y * 40) * 1.5);
    let sand = mixRgb([196, 198, 164], [226, 214, 172], ripple * 0.6 + y * 2);
    if (jit(Math.floor(x * 30), 31) > 0.86 && y < sandTop * (0.3 + 0.5 * jit(Math.floor(x * 30), 32))) sand = mixRgb(sand, [110, 140, 150], 0.7);
    c = mixRgb(c, sand, step(0.01, -0.004, y - sandTop));
  }
  // The water's own surface along the very top: a bright wavering line.
  const top = SCENE_HIGH - 0.035 + 0.012 * Math.sin(x * 9.5) + 0.006 * Math.sin(x * 23);
  c = mixRgb(c, [214, 248, 250], step(-0.012, 0.004, y - top) * 0.85);
  return c;
}

/** The picture behind the glass, painted once for the app's life. */
function sceneTexture(): THREE.Texture {
  return cachedTexture('aquarium:tank-scene', () => {
    const data = new Uint8Array(SCENE_W * SCENE_H * 4);
    for (let j = 0; j < SCENE_H; j++) {
      for (let i = 0; i < SCENE_W; i++) {
        const c = tankScene(((i + 0.5) / SCENE_W) * SCENE_LEN, ((j + 0.5) / SCENE_H) * SCENE_HIGH);
        const o = (j * SCENE_W + i) * 4;
        data[o] = c[0];
        data[o + 1] = c[1];
        data[o + 2] = c[2];
        data[o + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, SCENE_W, SCENE_H);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });
}

/**
 * The panes: one flat sheet on each face a player sees, a few
 * millimetres proud of the wall, each showing its own stretch of the
 * picture. One geometry, one draw call.
 */
export function glassGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [];
  // Which stretch of the picture each face shows: the long walls all of it, the end walls half each.
  const stretch: Record<number, [number, number]> = { 0: [0, 1], 1: [1, 0], 2: [0.22, 0.72], 3: [0.55, 1.05] };
  for (const seen of SEEN) {
    const run = RUNS[seen.run];
    const from = run.long ? T : 0;
    const to = run.len - from;
    const g = new THREE.PlaneGeometry(to - from, SCENE_HIGH);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const [u0, u1] = stretch[run.id];
    for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + (u1 - u0) * uv.getX(i));
    // A plane faces +z. Turn it to face out of its wall's face.
    const nx = run.nx * seen.face;
    const nz = run.nz * seen.face;
    const yaw = Math.atan2(nx, nz);
    parts.push({ g, p: on(run, (from + to) / 2, seen.face * (T / 2 + 0.004), (GLASS.from + GLASS.to) / 2), r: [0, yaw, 0] });
  }
  return fuse(parts);
}

/** Where the bubble lamps stand and how big each is drawn: read from the theme, so the glow at a lamp's foot is always under the lamp. */
export function lampSpots(): { x: number; z: number; scale: number }[] {
  return ARENA_THEMES.aquarium.props.filter((p) => p.kind === 'bubbleTube').map((p) => ({ x: p.x, z: p.z, scale: p.scale ?? 1 }));
}

/**
 * The light on the carpet, one geometry and one draw call, added to
 * what is under it: an even band of the tanks' blue along the foot of
 * each long wall and beyond the big window (LIGHT_BANDS), brightest
 * against the tank and gone by the band's far edge, and a round glow at
 * the foot of each bubble lamp. The color is on the vertices; black
 * adds nothing.
 */
export function poolGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const glow = new THREE.Color('#165068');
  const ALONG = 14;
  const OUT = 6;
  for (const band of LIGHT_BANDS) {
    const position: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const len = Math.hypot(band.to[0] - band.from[0], band.to[1] - band.from[1]);
    for (let i = 0; i <= ALONG; i++) {
      const u = i / ALONG;
      // Fading in from each end, smoothly.
      const e = Math.min(1, (Math.min(u, 1 - u) * len) / band.fade);
      const ends = e * e * (3 - 2 * e);
      for (let j = 0; j <= OUT; j++) {
        const v = j / OUT;
        position.push(band.from[0] + (band.to[0] - band.from[0]) * u + band.reach[0] * v, 0, band.from[1] + (band.to[1] - band.from[1]) * u + band.reach[1] * v);
        // Brightest against the tank, falling away gently and reaching nothing with no edge to see.
        const k = (1 - v) * (1 - v) * (0.55 + 0.45 * (1 - v)) * ends * band.strength;
        color.push(glow.r * k, glow.g * k, glow.b * k);
      }
    }
    for (let i = 0; i < ALONG; i++) {
      for (let j = 0; j < OUT; j++) {
        const a = i * (OUT + 1) + j;
        index.push(a, a + 1, a + OUT + 1, a + 1, a + OUT + 2, a + OUT + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push({ g: g.toNonIndexed(), p: [0, GROUND + 0.008, 0] });
    g.dispose();
  }
  // The glow at the foot of each bubble lamp: bright in the middle, nothing at the rim.
  const lamp = new THREE.Color('#165a70');
  for (const spot of lampSpots()) {
    const g = new THREE.CircleGeometry(0.5 * spot.scale, 24);
    g.rotateX(-Math.PI / 2);
    const hue = new Float32Array(g.getAttribute('position').count * 3);
    // Vertex 0 is the middle; the rest are the rim.
    lamp.toArray(hue, 0);
    g.setAttribute('color', new THREE.BufferAttribute(hue, 3));
    parts.push({ g: g.toNonIndexed(), p: [spot.x, GROUND + 0.01, spot.z] });
    g.dispose();
  }
  return fuse(parts);
}

/**
 * The tanks: their steel and what lies on their beds, the lit glass,
 * the water in their open tops (real moving water, water.tsx), and the
 * light and the way-finding fish on the hall's carpet.
 */
export function TankWalls() {
  const steel = useBuilt(() => fuse([...tankParts(), ...hallParts()]));
  const glass = useBuilt(() => glassGeometry());
  const pools = useBuilt(() => poolGeometry());
  const scene = useMemo(() => sceneTexture(), []);
  const look = useMemo(() => ({ shallow: '#2aa3c0', deep: troughOf('#2aa3c0', 0.45), foam: '#7fd8e6', opacity: 0.4 }), []);
  const longLen = innerDepth - 0.04;
  return (
    <group>
      <Fused geo={steel} rough={0.42} metal={0.15} />
      <mesh geometry={glass}>
        <meshBasicMaterial map={scene} toneMapped={false} />
      </mesh>
      <mesh geometry={pools} renderOrder={1}>
        <meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {[-1, 1].map((s) => (
        <WaterSurface key={`long-${s}`} look={look} shape="square" size={[TANK.water, longLen]} flow={[0.0, 0.1 * s]} position={[s * CX, TANK.waterY, 0]} />
      ))}
      {[-1, 1].map((s) => (
        <WaterSurface key={`end-${s}`} look={look} shape="square" size={[innerWidth, TANK.water]} flow={[0.1 * s, 0.0]} position={[0, TANK.waterY, s * CZ]} />
      ))}
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the tanks' own frame: a dark steel pier with a brushed cap. Its top is at WH + 0.07. */
function cornerBlock(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: '#28505f' },
    { g: box(0.635, GLASS.from - 0.03, 0.635), p: [0, (GLASS.from - 0.03) / 2, 0], c: SLATE },
    { g: box(0.68, 0.07, 0.68), p: [0, WH + 0.035, 0], c: STEEL },
    { g: box(0.56, 0.008, 0.56), p: [0, WH + 0.074, 0], c: STEEL_DARK },
  ];
}

/**
 * One jellyfish, the rim of its bell round the origin and the bell
 * rising along +y: the bell (a dome with a paler frill round its edge
 * and the four rings a moon jelly has, like a clover leaf), a pale
 * underside so that nobody sees through it, and five fat arms
 * trailing behind it, each with a bend in it. It is mounted lying
 * well over (JellyTank), so +y is the way it swims.
 */
export function jellyParts(bell: number, color: string): Part[] {
  const parts: Part[] = [];
  const dome = new THREE.SphereGeometry(bell, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  parts.push({ g: dome, s: [1, 0.72, 1], c: color });
  parts.push({ g: hoop(bell * 0.98, bell * 0.1, 18, 5), p: [0, 0.004, 0], c: '#fff6fb' });
  const under = new THREE.CircleGeometry(bell * 0.96, 16);
  under.rotateX(Math.PI / 2);
  parts.push({ g: under, p: [0, 0.002, 0], c: '#fff6fb' });
  tmpColor.set(color).multiplyScalar(0.72);
  const ring = `#${tmpColor.getHexString()}`;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    parts.push({ g: hoop(bell * 0.2, bell * 0.07, 10, 4), p: [Math.cos(a) * bell * 0.34, bell * 0.64, Math.sin(a) * bell * 0.34], c: ring });
  }
  tmpColor.set(color).lerp(new THREE.Color('#ffffff'), 0.35);
  const pale = `#${tmpColor.getHexString()}`;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const len = bell * (JELLY_SWIM.arm - 0.7 + jit(i, 5) * 0.7);
    const out = bell * 0.55;
    const bend = (jit(i, 6) - 0.5) * bell * 0.5;
    const root: V3 = [Math.cos(a) * out, 0, Math.sin(a) * out];
    const knee: V3 = [Math.cos(a) * out * 0.8 + bend, -len * 0.5, Math.sin(a) * out * 0.8 - bend];
    const tip: V3 = [Math.cos(a) * out * 0.75 - bend * 0.6, -len, Math.sin(a) * out * 0.75 + bend * 0.6];
    parts.push(rod(root, knee, bell * 0.13, i % 2 ? pale : color, bell * 0.1, 5));
    parts.push(rod(knee, tip, bell * 0.1, i % 2 ? pale : color, bell * 0.05, 5));
  }
  return parts;
}

const JELLY_OUT = { y: 0, squeeze: 0, around: 0 };

/**
 * The jellyfish tank, on the far left corner: a tall cylinder of glass
 * on the corner of the wall, steel rings round its foot and its open
 * top, deep indigo inside so that the jellies glow in it. Three moon
 * jellies swim slowly round it one after another, lying well over,
 * squeezing and opening as they go. From overhead you look straight
 * down into it: three pale jellyfish, arms trailing, in a dark blue
 * well.
 */
function JellyTank() {
  const { radius: R, foot, height: H } = JELLY_TANK;
  const frame = useBuilt(() => {
    const parts: Part[] = [
      ...cornerBlock(),
      { g: cyl(R + 0.03, R + 0.05, 0.09, 24), p: [0, foot + 0.045, 0], c: STEEL },
      { g: hoop(R + 0.012, 0.03, 28, 6), p: [0, foot + H, 0], c: STEEL },
      { g: hoop(R + 0.006, 0.012, 28, 5), p: [0, foot + H * 0.5, 0], c: STEEL_DARK },
      // The bed of the tank: indigo, a ring of small lamps round it.
      { g: cyl(R - 0.01, R - 0.01, 0.012, 24), p: [0, foot + 0.096, 0], c: '#141f5e' },
    ];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      parts.push(rod([Math.cos(a) * (R + 0.015), foot + 0.08, Math.sin(a) * (R + 0.015)], [Math.cos(a) * (R + 0.015), foot + H, Math.sin(a) * (R + 0.015)], 0.014, STEEL, 0.014, 5));
    }
    return fuse(parts);
  });
  const jellies = useMemo(() => JELLIES.map((j) => fuse(jellyParts(j.bell, j.color))), []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const tick = useMemo(
    () => (t: number) => {
      for (let i = 0; i < JELLIES.length; i++) {
        const g = refs.current[i];
        if (!g) continue;
        jellyAt(t, i, JELLY_OUT);
        g.position.set(Math.cos(JELLY_OUT.around) * JELLIES[i].r, foot + JELLY_OUT.y, Math.sin(JELLY_OUT.around) * JELLIES[i].r);
        // Lying over, the bell leading the way round the tank.
        g.rotation.set(JELLY_SWIM.lean, -JELLY_OUT.around, 0, 'YXZ');
        // Squeezed: narrower and taller. Open: wider and flatter.
        const wide = 1.12 - JELLY_OUT.squeeze * 0.24;
        g.scale.set(wide, 0.86 + JELLY_OUT.squeeze * 0.3, wide);
      }
    },
    [foot],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  useEffect(() => () => jellies.forEach((g) => g.dispose()), [jellies]);
  return (
    <group>
      <Fused geo={frame} rough={0.4} metal={0.15} />
      {/* The dark of the water, seen from inside the glass and from above. */}
      <mesh position={[0, foot + 0.1 + (H - 0.1) / 2, 0]}>
        <cylinderGeometry args={[R - 0.004, R - 0.004, H - 0.1, 24, 1, true]} />
        <meshBasicMaterial color="#172a78" side={THREE.BackSide} toneMapped={false} />
      </mesh>
      {JELLIES.map((j, i) => (
        <group
          key={i}
          ref={(g) => {
            refs.current[i] = g;
          }}
          position={[Math.cos(j.a) * j.r, foot + H / 2, Math.sin(j.a) * j.r]}
        >
          <mesh geometry={jellies[i]}>
            <meshBasicMaterial vertexColors toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* The glass. */}
      <mesh position={[0, foot + 0.09 + (H - 0.09) / 2, 0]}>
        <cylinderGeometry args={[R, R, H - 0.09, 24, 1, true]} />
        <meshStandardMaterial color="#a8ecf6" roughness={0.08} transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * The porthole tank's window, lying in its own plane and looking along
 * +z: a brass rim with eight bolts, and inside it the water, paler
 * toward the top, a bed of sand, two heads of coral and a tuft of
 * grass. The two fish that circle in it are separate (they turn).
 */
export function portholeParts(): Part[] {
  const R = PORTHOLE.radius;
  const brass = '#c2a468';
  const parts: Part[] = [];
  // The drum the window is set in.
  parts.push({ g: cyl(R * 0.97, R * 0.9, 0.24, 28), p: [0, 0, -0.13], r: [Math.PI / 2, 0, 0], c: '#28505f' });
  // The water: three rings of blue, deepest at the rim.
  const water: [number, string][] = [[R * 0.86, '#1f86a8'], [R * 0.7, '#35a6c2'], [R * 0.5, '#57c4d8']];
  water.forEach(([r, c], i) => parts.push({ g: new THREE.CircleGeometry(r, 32), p: [0, i * 0.02, 0.002 + i * 0.002], c }));
  // The bed: a segment of sand across the bottom, two corals and some grass standing on it.
  const sand = new THREE.CircleGeometry(R * 0.86, 24, Math.PI * 1.22, Math.PI * 0.56);
  parts.push({ g: sand, p: [0, 0, 0.009], c: SAND });
  parts.push({ g: new THREE.CircleGeometry(0.075, 12, 0, Math.PI), p: [-0.13, -R * 0.56, 0.012], c: ROSE });
  parts.push({ g: new THREE.CircleGeometry(0.055, 12, 0, Math.PI), p: [0.15, -R * 0.52, 0.012], c: LILAC });
  for (let i = 0; i < 3; i++) parts.push({ g: box(0.016, 0.15 + i * 0.03, 0.002), p: [0.02 + i * 0.03, -R * 0.42 + i * 0.01, 0.013], r: [0, 0, (i - 1) * 0.22], c: i % 2 ? KELP : '#58b888' });
  // The rim, and its bolts.
  const rim = new THREE.TorusGeometry(R * 0.9, R * 0.115, 8, 32);
  parts.push({ g: rim, p: [0, 0, 0.01], c: brass });
  const lip = new THREE.TorusGeometry(R * 0.79, R * 0.03, 6, 32);
  parts.push({ g: lip, p: [0, 0, 0.03], c: '#e0c88c' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    parts.push({ g: ball(0.03, 8, 6), p: [Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 0.05], c: '#e0c88c' });
  }
  return parts;
}

/** The two fish that go round in the porthole: flat, nose to tail on a ring, each with an eye. */
export function portholeFishParts(): Part[] {
  const parts: Part[] = [];
  const hues = ['#f6e08a', CREAM];
  for (let i = 0; i < 2; i++) {
    const a = i * Math.PI;
    const g = new THREE.ShapeGeometry(fishShape(0.2, 0.095), 6);
    // Nose along the way it is going round: a quarter turn on from where it is.
    g.rotateZ(a + Math.PI / 2);
    g.translate(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0);
    parts.push({ g, c: hues[i] });
    const eye = new THREE.CircleGeometry(0.012, 8);
    eye.translate(Math.cos(a + 0.42) * 0.158, Math.sin(a + 0.42) * 0.158, 0.002);
    parts.push({ g: eye, c: '#22344a' });
  }
  return parts;
}

/**
 * The porthole tank, on the far right corner: a round tank with a
 * brass rim like a ship's porthole, on a short steel neck, tipped well
 * back to face the camera. Two fish go slowly round in it.
 */
function PortholeTank() {
  const geo = useBuilt(() =>
    fuse([
      ...cornerBlock(),
      { g: cyl(0.12, 0.17, PORTHOLE.hubY - WH - 0.07, 12), p: [PORTHOLE.hubX * 0.5, (PORTHOLE.hubY + WH + 0.07) / 2 - 0.06, 0], c: STEEL },
    ]),
  );
  const face = useBuilt(() => fuse(portholeParts()));
  const fish = useBuilt(() => fuse(portholeFishParts()));
  const ring = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (ring.current) ring.current.rotation.z = (t / PORTHOLE.lap) * Math.PI * 2;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.4} metal={0.15} />
      <group position={[PORTHOLE.hubX, PORTHOLE.hubY, PORTHOLE.hubZ]} rotation={[-PORTHOLE.tilt, 0, 0]}>
        <Fused geo={face} rough={0.35} metal={0.1} />
        <group ref={ring} position={[0, 0.03, 0.018]}>
          <mesh geometry={fish}>
            <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** The far corners: the jellyfish tank on the left, the porthole tank on the right. */
export function AquariumCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <JellyTank /> : <PortholeTank />)}</group>;
}

/* ── the fish bowl on the retreat's posts ─────────────────────────── */

/**
 * A fish bowl on each of the retreat's two posts. These two are the
 * things nearest the camera, so each is a bowl seen from straight
 * above and nothing taller: a round rim of glass, the water in it, a
 * ring of gravel and a sprig of weed on the bottom, and one fish
 * going round. Carried on a bracket in toward the board, because the
 * posts stand at the very edge of what a phone shows.
 */
export function FishBowl({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && <Bowl left={left} />}</group>;
}

function Bowl({ left }: { left: boolean }) {
  const R = BOWL.radius;
  const dx = left ? BOWL.inward : -BOWL.inward;
  const geo = useBuilt(() => {
    const bowl = fuse([
      { g: cyl(R * 0.72, R * 0.55, 0.05, 20), p: [0, 0.025, 0], c: STEEL },
      // The glass: a ball with its top cut off, so the camera looks in at the water.
      { g: new THREE.SphereGeometry(R, 20, 8, 0, Math.PI * 2, 1.0, Math.PI - 1.0), p: [0, 0.17, 0], s: [1, 0.72, 1], c: '#2a8fac' },
      disc(R * 0.84, '#35a9c4', [0, 0.262, 0], 24),
      disc(R * 0.46, left ? '#c9b98a' : '#b9c9a0', [0.02, 0.265, 0.03], 9),
      { g: ball(0.03, 7, 5), p: [-0.06, 0.27, 0.05], s: [1, 0.4, 1], c: left ? ROSE : LILAC },
      { g: box(0.09, 0.003, 0.016), p: [0.07, 0.269, -0.02], r: [0, 0.6, 0], c: KELP },
      { g: box(0.08, 0.003, 0.016), p: [0.06, 0.27, 0.0], r: [0, -0.3, 0], c: '#58b888' },
      { g: hoop(R * 0.85, 0.022, 26, 6), p: [0, 0.272, 0], c: '#e6f6fa' },
    ]);
    bowl.translate(dx, 1.22, BOWL.fore);
    return fuse([{ g: bowl }, rod([0, 1.18, 0], [dx, 1.24, BOWL.fore], 0.03, STEEL, 0.03, 6), { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: STEEL }]);
  }, [left]);
  const fish = useBuilt(() => {
    const g = new THREE.ShapeGeometry(fishShape(0.17, 0.085), 6);
    g.rotateX(-Math.PI / 2);
    // Nose along the way it goes round.
    g.rotateY(Math.PI / 2);
    g.translate(R * 0.45, 0, 0);
    return g;
  }, []);
  const swim = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (swim.current) swim.current.rotation.y = ((left ? 1 : -1) * t * Math.PI * 2) / BOWL.lap + (left ? 0 : 2);
    },
    [left],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.3} />
      <group ref={swim} position={[dx, 1.22 + 0.276, BOWL.fore]}>
        <mesh geometry={fish}>
          <meshBasicMaterial color={left ? '#f6e08a' : '#f5b8b0'} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/* ── what stands about the hall ───────────────────────────────────── */

/** Props are mounted on the tray's own zero (ThemedArena.tsx); the carpet is a hand lower. This stands a piece on the carpet. */
function grounded(parts: Part[]): THREE.BufferGeometry {
  const g = fuse(parts);
  g.translate(0, GROUND, 0);
  return g;
}

/**
 * A bench for looking at the tanks from, lying along the strip: a dark
 * plinth, three teal cushions with a seam between each, a brushed
 * steel end at each end. Somebody has left the map of the aquarium on
 * it, folded, and a plush starfish. `out` (-1 left, 1 right) says
 * which side of the board it is on.
 */
export function HallBench({ seed, out = 1 }: { seed: number; out?: number }) {
  const geo = useBuilt(() => {
    const L = 0.96;
    const parts: Part[] = [
      { g: box(0.3, 0.16, L - 0.06), p: [0, 0.08, 0], c: SLATE },
      { g: box(0.38, 0.02, L), p: [0, 0.17, 0], c: STEEL_DARK },
    ];
    for (let i = 0; i < 3; i++) {
      parts.push({ g: box(0.35, 0.07, L / 3 - 0.02), p: [0, 0.215, (i - 1) * (L / 3)], c: tone(TEAL, seed + i, 0.05) });
      // A button in the middle of each cushion.
      parts.push({ g: ball(0.02, 6, 5), p: [0, 0.252, (i - 1) * (L / 3)], s: [1, 0.5, 1], c: '#1f5f6f' });
    }
    for (const z of [-L / 2, L / 2]) parts.push({ g: box(0.4, 0.26, 0.03), p: [0, 0.13, z], c: STEEL });
    // The folded map: cream, a band of blue across it.
    parts.push({ g: box(0.13, 0.008, 0.2), p: [out * 0.03, 0.256, -L / 3 + 0.02], r: [0, 0.35, 0], c: CREAM });
    parts.push({ g: box(0.13, 0.009, 0.05), p: [out * 0.03, 0.257, -L / 3 + 0.02], r: [0, 0.35, 0], c: '#63b6d8' });
    // The plush starfish: five fat arms and a middle.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      parts.push({ g: ball(0.5, 7, 5), p: [-out * 0.02 + Math.cos(a) * 0.055, 0.262, L / 3 + Math.sin(a) * 0.055], s: [0.1, 0.035, 0.05], r: [0, -a, 0], c: PEACH });
    }
    parts.push({ g: ball(0.045, 8, 6), p: [-out * 0.02, 0.265, L / 3], s: [1, 0.5, 1], c: '#f6c8b2' });
    return grounded(parts);
  }, [seed, out]);
  return <Fused geo={geo} rough={0.75} />;
}

/**
 * The ticket rope: two brushed posts on round feet with a ball on top
 * of each, and a thick blue rope sagging between them. `across` lays
 * it across the board (in the band beyond the big window); otherwise
 * it runs along the strip.
 */
export function RopePosts({ seed, across = false }: { seed: number; across?: boolean }) {
  const geo = useBuilt(() => {
    const half = 0.46;
    const H = 0.62;
    const parts: Part[] = [];
    const at = (k: number): V3 => [0, H - 0.07 - 0.15 * 4 * k * (1 - k), -half + 2 * half * k];
    for (const z of [-half, half]) {
      parts.push({ g: cyl(0.11, 0.125, 0.03, 16), p: [0, 0.015, z], c: STEEL_DARK });
      parts.push({ g: cyl(0.026, 0.03, H, 8), p: [0, H / 2, z], c: tone(STEEL, seed + z, 0.04) });
      parts.push({ g: ball(0.048, 10, 8), p: [0, H + 0.03, z], c: '#dfe7ec' });
      parts.push({ g: hoop(0.034, 0.01, 10, 4), p: [0, H - 0.07, z], c: STEEL_DARK });
    }
    const steps = 9;
    for (let i = 0; i < steps; i++) parts.push(rod(at(i / steps), at((i + 1) / steps), 0.026, i % 2 ? '#2f7fa8' : '#3a8cb4', 0.026, 6));
    const g = fuse(parts);
    if (across) g.rotateY(Math.PI / 2);
    g.translate(0, GROUND, 0);
    return g;
  }, [seed, across]);
  return <Fused geo={geo} rough={0.55} />;
}

/**
 * A sign in a planter: a dark tub of tall green fronds, and standing
 * in it a round sign tipped back to be seen, cream with a steel rim.
 * There is no lettering on any of them: each is a picture, a fish, a
 * starfish or a jellyfish, picked by `picture`.
 */
export function FishSign({ color = '#2f8fb0', picture = 0, seed }: { color?: string; picture?: number; seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.21, 0.17, 0.2, 14), p: [0, 0.1, 0], c: SLATE },
      { g: hoop(0.21, 0.018, 18, 5), p: [0, 0.2, 0], c: STEEL },
      { g: cyl(0.19, 0.19, 0.012, 14), p: [0, 0.196, 0], c: '#2a3b34' },
    ];
    // The fronds: a ring of them leaning out, long and thin.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + jit(seed, i) * 0.5;
      const lean = 0.1 + jit(seed, i + 10) * 0.12;
      const h = 0.26 + jit(seed, i + 20) * 0.2;
      parts.push(rod([Math.cos(a) * 0.09, 0.2, Math.sin(a) * 0.09], [Math.cos(a) * (0.09 + lean), 0.2 + h, Math.sin(a) * (0.09 + lean)], 0.03, i % 2 ? KELP : '#58b888', 0.006, 5));
    }
    // The sign: built facing +z, then tipped back and stood on its post behind the fronds.
    const R = 0.23;
    const face: Part[] = [
      { g: cyl(R, R, 0.02, 24), r: [Math.PI / 2, 0, 0], c: STEEL },
      { g: new THREE.CircleGeometry(R * 0.9, 24), p: [0, 0, 0.011], c: CREAM },
    ];
    const kind = ((Math.round(picture) % 3) + 3) % 3;
    if (kind === 0) {
      face.push({ g: new THREE.ShapeGeometry(fishShape(0.3, 0.15), 6), p: [0.01, 0, 0.014], c: color });
      face.push({ g: new THREE.CircleGeometry(0.016, 8), p: [0.085, 0.018, 0.017], c: CREAM });
    } else if (kind === 1) {
      face.push({ g: new THREE.ShapeGeometry(starShape(0.16, 0.07)), p: [0, -0.005, 0.014], c: color });
      face.push({ g: new THREE.CircleGeometry(0.025, 10), p: [0, -0.005, 0.017], c: CREAM });
    } else {
      // A jellyfish: half a round for the bell, three wavering arms.
      face.push({ g: new THREE.CircleGeometry(0.115, 16, 0, Math.PI), p: [0, 0.01, 0.014], c: color });
      for (const x of [-0.065, 0, 0.065]) face.push({ g: box(0.026, 0.13, 0.001), p: [x, -0.065, 0.014], r: [0, 0, x * 2.2], c: color });
    }
    const sign = fuse(face);
    sign.rotateX(-0.95);
    sign.translate(0, 0.74, -0.08);
    parts.push({ g: sign });
    parts.push(rod([0, 0.2, -0.12], [0, 0.72, -0.11], 0.02, STEEL, 0.02, 6));
    return grounded(parts);
  }, [color, picture, seed]);
  return <Fused geo={geo} rough={0.7} />;
}

const TM = new THREE.Matrix4();
const TQ = new THREE.Quaternion();
const TV = new THREE.Vector3();
const TS = new THREE.Vector3();

/** How far up the tube bubble `i` is at `t`, 0..1, for a lamp whose bubbles start at `phase`. */
export function tubeBubbleAt(t: number, i: number, phase: number): number {
  const u = t / TUBE.seconds + i / TUBE.bubbles + phase;
  return u - Math.floor(u);
}

/**
 * A bubble lamp: a tall tube of lit water on a dark foot, a steel ring
 * round its open top, bubbles going up it one after another. From
 * above it is a bright round of aqua with a bubble coming up in it,
 * and a glow on the carpet round its foot (the glow is drawn with the
 * rest of the light on the carpet, poolGeometry).
 */
export function BubbleTube({ seed }: { seed: number }) {
  const { radius: R, height: H } = TUBE;
  const phase = jit(seed, 6);
  const frame = useBuilt(() =>
    grounded([
      { g: cyl(R + 0.05, R + 0.075, 0.1, 18), p: [0, 0.05, 0], c: SLATE },
      { g: hoop(R + 0.052, 0.014, 20, 5), p: [0, 0.1, 0], c: STEEL },
      { g: hoop(R + 0.004, 0.022, 22, 6), p: [0, 0.1 + H, 0], c: STEEL },
    ]),
  );
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < TUBE.bubbles; i++) {
        const u = tubeBubbleAt(t, i, phase);
        const a = i * 2.4 + u * 5;
        TV.set(Math.cos(a) * R * 0.45, GROUND + 0.12 + u * (H - 0.06), Math.sin(a) * R * 0.45);
        // Nothing at the foot, full size by a fifth of the way up, gone again at the top: none pops.
        TS.setScalar(Math.min(1, u * 5, (1 - u) * 8) * (0.022 + 0.016 * u));
        mesh.setMatrixAt(i, TM.compose(TV, TQ, TS));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [R, H, phase],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={frame} rough={0.45} metal={0.15} />
      <instancedMesh ref={ref} args={[undefined, undefined, TUBE.bubbles]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#f2fdff" toneMapped={false} />
      </instancedMesh>
      <mesh position={[0, GROUND + 0.1 + H / 2, 0]} renderOrder={2}>
        <cylinderGeometry args={[R, R, H, 20]} />
        <meshBasicMaterial color="#4fcbe0" transparent opacity={0.62} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
