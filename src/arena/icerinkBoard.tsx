import React, { useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { GROUND, jit, LAMPS, LOOP, loopAt, URN } from './icerinkPlace';
import type { ArenaTheme } from './themeData';

/*
  The Ice Rink's own pieces (coin shop, built 14 Dec 2026): the rink
  boards that are its walls, a rose rail along the inside edge of their
  tops and a ledge of slats and rubber mats behind it with what skaters
  leave lying there; the hot-chocolate hut on one far corner and the
  ice-resurfacing machine parked in its bay on the other; a pair of
  mittens and a mug of hot chocolate on the retreat's posts; the ribbon
  of ice that is the public skating loop round the rink; and what stands
  about on the matting: benches with skates on them and shoes under, a
  rack of skating aids, lockers, banners. The skaters, the lamps and the
  steam are the life's (icerinkLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a skate lies on its side, so that it is a boot and a
  blade; mittens lie flat with their thumbs out; a mug is a ring with
  cocoa in it and a handle.

  Everything that stands still is fused into one geometry per piece with
  its colors on the vertices, so a piece is one draw call, and every thin
  thing (a seam, a stripe, a painted shape) is one flat face and not a
  box. Placed from a hash of where it stands, never the random function,
  so the rink is the same every round.

  Colors: the gray cream of rink boards (toned well down: a white wall
  would be the brightest thing on the screen, and that has to be the
  dice), wood, rubber, steel, and the rink's paints, a rose, a seafoam,
  a plum, a mustard and a dusty sky blue, all duller than the faces of
  the dice. The panels on the boards are shapes: no lettering and no
  numbers anywhere.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const PI = Math.PI;

export const BOARD = '#b9b6ad';
export const BOARD_ALT = '#aeaba3';
export const ROSE = '#b9577a';
export const ROSE_DARK = '#8f4160';
export const ROSE_PALE = '#dda3b5';
export const KICK = '#c9a04e';
export const SEAFOAM = '#6fc2b4';
export const PLUM = '#6f4f86';
export const MUSTARD = '#d9ad52';
export const SKY = '#7fa3d2';
export const CREAM = '#e6dcc8';
export const WOOD = '#a98464';
export const WOOD_DARK = '#7d5f48';
export const RUBBER = '#3f3644';
export const STEEL = '#b4bcc8';
export const STEEL_DARK = '#5d6676';
export const BLADE = '#d5dde6';
export const COCOA = '#6b4332';
const INK = '#2c2a38';
/** The rink's paints: what its panels, scarves, hats and mittens are colored. None is a face color. */
export const PAINTS = [ROSE, SEAFOAM, MUSTARD, PLUM, SKY];

const tmpColor = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two boards are quite alike. */
export function tone(hex: string, seed: number, spread = 0.05): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}
/** A color made darker or lighter by a factor. */
function shadeOf(hex: string, k: number): string {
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

/* ── flat faces ───────────────────────────────────────────────────── */

/**
 * The one face of a thin piece that is ever seen: `lid` lies face up,
 * `w` along x and `d` along z; `card` stands upright facing along z.
 */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
const card = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 12): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
function flatRing(inner: number, outer: number, n: number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, n, 1);
  g.rotateX(-PI / 2);
  return g;
}
/** A flat outline through the given points [x, z], lying face up. */
function flatShape(pts: readonly (readonly [number, number])[]): THREE.BufferGeometry {
  const s = new THREE.Shape();
  pts.forEach(([x, z], i) => (i === 0 ? s.moveTo(x, -z) : s.lineTo(x, -z)));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-PI / 2);
  return g;
}

/** Moves a list of parts as one: turned about the upright by `yaw`, then set down at `at`. */
function moved(parts: Part[], at: V3, yaw = 0, scale = 1, tilt: V3 | null = null): Part {
  const g = fuse(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  if (tilt) {
    g.rotateX(tilt[0]);
    g.rotateZ(tilt[2]);
  }
  if (yaw) g.rotateY(yaw);
  g.translate(at[0], at[1], at[2]);
  return { g };
}

/* ── what skaters leave lying about ───────────────────────────────── */

/**
 * A snowflake lying face up on the origin, `r` from its middle to the
 * tip of an arm: six arms, a pair of barbs on each, a hexagon in the
 * middle. `upright` stands it up to face along z, for a panel.
 */
export function snowflakeParts(r: number, color: string, upright = false): Part[] {
  const parts: Part[] = [];
  const w = r * 0.13;
  for (let i = 0; i < 3; i++) parts.push({ g: lid(w, r * 2), r: [0, (i * PI) / 3, 0], c: color });
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3;
    for (const s of [-1, 1]) {
      parts.push({ g: lid(w * 0.8, r * 0.36), p: [Math.sin(a) * r * 0.62 + Math.sin(a + s * 0.9) * r * 0.15, 0, Math.cos(a) * r * 0.62 + Math.cos(a + s * 0.9) * r * 0.15], r: [0, a + s * 0.9, 0], c: color });
    }
  }
  const hub = new THREE.CircleGeometry(r * 0.2, 6);
  hub.rotateX(-PI / 2);
  parts.push({ g: hub, c: color });
  if (!upright) return parts;
  const g = fuse(parts);
  g.rotateX(PI / 2);
  return [{ g }];
}

/**
 * An ice skate lying on its side on the origin, toe toward +x, so that
 * from above it is what a skate is: a boot with a tall ankle, a pale
 * heel and sole, three laces across, and the blade under it on its two
 * stanchions, curled up at the toe.
 */
export function skateParts(boot: string, lace = CREAM): Part[] {
  const parts: Part[] = [
    // The boot: the ankle, the instep, the toe.
    { g: flatShape([[-0.1, -0.02], [-0.1, -0.2], [-0.02, -0.21], [0.0, -0.1], [0.12, -0.075], [0.15, -0.03], [0.14, 0.0], [-0.1, 0.0]]), p: [0, 0.03, 0], c: boot },
    // Its cuff, and the sole.
    { g: lid(0.1, 0.035), p: [-0.06, 0.032, -0.2], c: lace },
    { g: lid(0.25, 0.022), p: [0.02, 0.032, 0.008], c: shadeOf(boot, 0.6) },
    // The stanchions and the blade.
    { g: lid(0.03, 0.04), p: [-0.065, 0.03, 0.036], c: STEEL_DARK },
    { g: lid(0.03, 0.04), p: [0.085, 0.03, 0.036], c: STEEL_DARK },
    { g: flatShape([[-0.13, 0.05], [0.15, 0.05], [0.185, 0.02], [0.19, 0.035], [0.16, 0.072], [-0.13, 0.072]]), p: [0, 0.03, 0], c: BLADE },
    // A little thickness, so that it is a thing lying there and not a drawing.
    { g: box(0.22, 0.028, 0.06), p: [0.01, 0.014, -0.035], c: shadeOf(boot, 0.75) },
    { g: box(0.075, 0.028, 0.14), p: [-0.062, 0.014, -0.12], c: shadeOf(boot, 0.75) },
  ];
  for (let i = 0; i < 3; i++) parts.push({ g: lid(0.012, 0.05), p: [0.0 + i * 0.035, 0.033, -0.075 + i * 0.012], r: [0, -0.5, 0], c: lace });
  return parts;
}
/** A pair of skates left lying side by side on their sides, toe to heel, the pair lying along x. */
export function skatePairParts(boot: string, seed: number): Part[] {
  return [
    moved(skateParts(boot), [-0.17, 0, 0.1], (jit(seed, 1) - 0.5) * 0.16),
    moved(skateParts(boot), [0.18, 0.004, -0.1], PI + (jit(seed, 2) - 0.5) * 0.16),
  ];
}

/** A pair of mittens lying flat, thumbs out, a cuff on each, joined by their string. */
export function mittenParts(color: string, cuff = CREAM): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    const g = new THREE.CircleGeometry(0.5, 10);
    g.rotateX(-PI / 2);
    const thumb = new THREE.CircleGeometry(0.5, 8);
    thumb.rotateX(-PI / 2);
    const one: Part[] = [
      { g: ball(0.5, 8, 5), p: [0, 0.02, 0], s: [0.12, 0.05, 0.17], c: color },
      { g: thumb, p: [s * 0.07, 0.03, 0.02], s: [0.07, 1, 0.045], r: [0, -s * 0.6, 0], c: shadeOf(color, 0.9) },
      { g: lid(0.115, 0.05), p: [0, 0.046, 0.085], c: cuff },
      { g, p: [0, 0.047, -0.03], s: [0.035, 1, 0.035], c: cuff },
    ];
    parts.push(moved(one, [s * 0.085, 0, s * 0.015], s * 0.35));
  }
  parts.push({ g: lid(0.1, 0.012), p: [0, 0.01, 0.11], c: cuff });
  return parts;
}

/** A bobble hat set down on the origin: a knitted dome with a band of another color round it, a turned-up cuff and a pale bobble on top. */
export function hatParts(color: string, band: string, r = 0.1): Part[] {
  return [
    { g: cyl(r * 1.06, r * 1.1, r * 0.5, 10), p: [0, r * 0.25, 0], c: band },
    { g: new THREE.SphereGeometry(r, 10, 4, 0, PI * 2, 0, PI / 2), p: [0, r * 0.45, 0], c: color },
    { g: flatRing(r * 0.5, r * 0.72, 10), p: [0, r * 1.26, 0], c: band },
    { g: ball(r * 0.42, 7, 5), p: [0, r * 1.62, 0], c: CREAM },
  ];
}

/** A scarf laid down folded: two lengths side by side, striped across, a fringe at each end. */
export function scarfParts(color: string, stripe: string, seed: number): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    const L = 0.36 - (s > 0 ? 0.06 : 0);
    const x = s * 0.036;
    const z = s > 0 ? 0.02 : 0;
    parts.push({ g: box(0.066, 0.022, L), p: [x, 0.011 + (s > 0 ? 0.01 : 0), z], c: color });
    for (let i = 0; i < 4; i++) parts.push({ g: lid(0.066, 0.03), p: [x, 0.024 + (s > 0 ? 0.01 : 0), z - L / 2 + 0.05 + i * ((L - 0.1) / 3)], c: stripe });
    parts.push({ g: lid(0.066, 0.03), p: [x, 0.006, z + L / 2 + 0.012], c: shadeOf(stripe, 0.85) });
  }
  void seed;
  return parts;
}

/** A mug of hot chocolate seen from above: the mug, the cocoa in it, a handle, two marshmallows. */
export function mugParts(color: string, r = 0.055): Part[] {
  return [
    { g: cyl(r, r * 0.86, r * 1.5, 10), p: [0, r * 0.75, 0], c: color },
    disc(r * 0.82, COCOA, [0, r * 1.505, 0], 10),
    { g: box(r * 0.32, r * 0.9, r * 0.75), p: [r * 1.2, r * 0.8, 0], c: color },
    { g: box(r * 0.4, r * 0.25, r * 0.4), p: [-r * 0.25, r * 1.55, r * 0.15], r: [0, 0.5, 0], c: CREAM },
    { g: box(r * 0.36, r * 0.25, r * 0.36), p: [r * 0.3, r * 1.55, -r * 0.25], r: [0, 1.1, 0], c: '#f0d2d6' },
  ];
}
/** A wooden tray with two mugs of hot chocolate on it and a spoon. */
export function cocoaTrayParts(seed: number): Part[] {
  return [
    { g: box(0.36, 0.02, 0.22), p: [0, 0.01, 0], c: WOOD_DARK },
    { g: lid(0.32, 0.18), p: [0, 0.021, 0], c: WOOD },
    moved(mugParts(PAINTS[Math.floor(jit(seed, 1) * 3)]), [-0.085, 0.02, 0.0], jit(seed, 2) * 6),
    moved(mugParts(CREAM), [0.085, 0.02, 0.01], jit(seed, 3) * 6),
    { g: lid(0.014, 0.1), p: [0.0, 0.024, 0.06], r: [0, 1.2, 0], c: STEEL },
  ];
}

/** Three water bottles stood in a wire carrier: pale blue, a cap of color on each. */
export function bottleParts(seed: number): Part[] {
  const parts: Part[] = [{ g: box(0.3, 0.05, 0.11), p: [0, 0.025, 0], c: STEEL_DARK }];
  for (let i = 0; i < 3; i++) {
    parts.push({ g: cyl(0.036, 0.04, 0.15, 7), p: [(i - 1) * 0.095, 0.085, 0], c: '#a9cfe2' });
    parts.push({ g: cyl(0.024, 0.024, 0.03, 7), p: [(i - 1) * 0.095, 0.175, 0], c: PAINTS[(i + Math.floor(jit(seed, 1) * 5)) % PAINTS.length] });
  }
  return parts;
}

/** A child's helmet set down, its front toward +z: a round shell with a stripe over it. */
export function helmetParts(color: string, r = 0.1): Part[] {
  return [
    { g: new THREE.SphereGeometry(r, 10, 4, 0, PI * 2, 0, PI / 2), s: [1, 0.86, 1.14], c: color },
    { g: new THREE.SphereGeometry(r * 1.02, 5, 4, 0, PI * 2, 0, PI / 2), s: [0.26, 0.87, 1.14], c: CREAM },
    disc(r, INK, [0, 0.002, 0], 10),
  ];
}

/** A pair of ear muffs: two round pads of fluff joined by a band. */
export function earmuffParts(color: string): Part[] {
  return [
    { g: new THREE.TorusGeometry(0.085, 0.012, 4, 8, PI), r: [-PI / 2 + 0.5, 0, 0], p: [0, 0.03, 0.01], c: STEEL_DARK },
    { g: ball(0.5, 8, 5), p: [-0.088, 0.035, 0.012], s: [0.09, 0.07, 0.1], c: color },
    { g: ball(0.5, 8, 5), p: [0.088, 0.035, 0.012], s: [0.09, 0.07, 0.1], c: color },
  ];
}

/** A flask lying on its side with its cup beside it. */
export function flaskParts(color: string): Part[] {
  return [
    { g: cyl(0.045, 0.045, 0.24, 8), p: [0, 0.045, 0], r: [0, 0, PI / 2], c: color },
    { g: cyl(0.047, 0.047, 0.04, 8), p: [0.06, 0.045, 0], r: [0, 0, PI / 2], c: CREAM },
    { g: cyl(0.036, 0.04, 0.05, 8), p: [0.145, 0.045, 0], r: [0, 0, PI / 2], c: STEEL },
    moved(mugParts(STEEL, 0.04), [-0.02, 0, 0.11]),
  ];
}

/* ── the rink boards ──────────────────────────────────────────────── */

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

/** How many boards a long wall and a short wall have. */
export const BAYS_LONG = 10;
export const BAYS_SHORT = 5;
/** How thick the rail along the inside edge of the wall top is, and how high the kick plate along the foot of the boards. */
export const RAIL_R = 0.04;
export const KICK_H = 0.2;

type LedgeThing = 'skates' | 'scarf' | 'mittens' | 'cocoa' | 'hat' | 'bottles' | 'helmet' | 'earmuffs' | 'flask';
/**
 * What has been left lying on each board's length of ledge: one big
 * thing to a board. The two long walls are set out alike, counted from
 * the far end, where the first board is kept clear for the hut and the
 * resurfacer's bay; the two ends each have their own run.
 */
export const LONG_THINGS: readonly LedgeThing[] = ['skates', 'scarf', 'cocoa', 'mittens', 'hat', 'skates', 'bottles', 'earmuffs', 'scarf'];
export const FAR_THINGS: readonly LedgeThing[] = ['mittens', 'skates', 'cocoa', 'hat', 'scarf'];
export const NEAR_THINGS: readonly LedgeThing[] = ['hat', 'flask', 'skates', 'mittens', 'helmet'];
export const LEDGE_THINGS: readonly LedgeThing[] = [...LONG_THINGS, ...FAR_THINGS, ...NEAR_THINGS];
/** How each board's length of ledge is finished: slats of wood like a bench, a rubber mat, or the bare board. */
export const LEDGE_FINISH = ['slats', 'mat', 'slats', 'bare', 'slats', 'mat', 'slats', 'bare', 'mat', 'slats'] as const;
/** What is on each board's panel, the way a rink's boards carry panels: shapes, never words. */
export const PANEL_SHAPES = ['snowflake', 'mug', 'mountains', 'mitten', 'skate', 'hat', 'chevrons', 'star'] as const;

/** Where each board of a wall is: its middle along the wall, and how long it is. */
function baysOf(run: Run): { mid: number; len: number; k: number }[] {
  const from = run.long ? wallThickness : 0;
  const to = run.len - from;
  const n = run.long ? BAYS_LONG : BAYS_SHORT;
  const len = (to - from) / n;
  return Array.from({ length: n }, (_v, k) => ({ mid: from + (k + 0.5) * len, len, k }));
}

/** One shape for a panel, upright on the origin and facing along z, about `size` across. */
function panelShape(kind: (typeof PANEL_SHAPES)[number], size: number, color: string, other: string): Part[] {
  const s = size;
  switch (kind) {
    case 'snowflake':
      return snowflakeParts(s * 0.46, color, true);
    case 'mug':
      return [
        { g: card(s * 0.42, s * 0.42), p: [-s * 0.04, -s * 0.08, 0], c: color },
        { g: new THREE.RingGeometry(s * 0.1, s * 0.16, 8, 1, -PI / 2, PI), p: [s * 0.17, -s * 0.08, 0], c: color },
        { g: card(s * 0.06, s * 0.16), p: [-s * 0.12, s * 0.27, 0], r: [0, 0, 0.3], c: other },
        { g: card(s * 0.06, s * 0.16), p: [s * 0.04, s * 0.29, 0], r: [0, 0, -0.3], c: other },
      ];
    case 'mountains':
      return [
        { g: new THREE.CircleGeometry(s * 0.4, 3), p: [-s * 0.14, -s * 0.06, 0], r: [0, 0, PI / 2], s: [1, 1, 1], c: color },
        { g: new THREE.CircleGeometry(s * 0.28, 3), p: [s * 0.24, -s * 0.13, 0.002], r: [0, 0, PI / 2], c: other },
        { g: new THREE.CircleGeometry(s * 0.12, 3), p: [-s * 0.14, s * 0.21, 0.003], r: [0, 0, PI / 2], c: CREAM },
      ];
    case 'mitten':
      return [
        { g: new THREE.CircleGeometry(s * 0.26, 10), p: [0, s * 0.06, 0], s: [0.85, 1.15, 1], c: color },
        { g: new THREE.CircleGeometry(s * 0.1, 8), p: [s * 0.24, -s * 0.02, 0], s: [1.3, 0.8, 1], c: color },
        { g: card(s * 0.46, s * 0.14), p: [0, -s * 0.3, 0.002], c: other },
      ];
    case 'skate': {
      const g = fuse(skateParts(color, other).slice(0, 6));
      g.rotateX(PI / 2);
      g.scale(s * 2.4, s * 2.4, 1);
      g.translate(0, -s * 0.2, 0);
      return [{ g }];
    }
    case 'hat':
      // A bobble hat from the side: the dome of it, its turned-up cuff, a stripe, the bobble.
      return [
        { g: new THREE.CircleGeometry(s * 0.32, 12, 0, PI), p: [0, -s * 0.16, 0], s: [1, 1.2, 1], c: color },
        { g: card(s * 0.74, s * 0.15), p: [0, -s * 0.22, 0.002], c: other },
        { g: card(s * 0.5, s * 0.06), p: [0, -s * 0.02, 0.002], c: other },
        { g: new THREE.CircleGeometry(s * 0.11, 8), p: [0, s * 0.28, 0.002], c: other },
      ];
    case 'chevrons':
      return [-1, 0, 1].flatMap((i) => [
        { g: card(s * 0.34, s * 0.09), p: [i * s * 0.26 - s * 0.06, s * 0.1, 0] as V3, r: [0, 0, -0.9] as V3, c: i ? color : other },
        { g: card(s * 0.34, s * 0.09), p: [i * s * 0.26 - s * 0.06, -s * 0.1, 0] as V3, r: [0, 0, 0.9] as V3, c: i ? color : other },
      ]);
    case 'star':
    default: {
      const shape = new THREE.Shape();
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * PI * 2 + PI / 2;
        const d = i % 2 === 0 ? s * 0.46 : s * 0.17;
        if (i === 0) shape.moveTo(Math.cos(a) * d, Math.sin(a) * d);
        else shape.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      return [{ g: new THREE.ShapeGeometry(shape), c: color }];
    }
  }
}

/**
 * A panel's shape as one geometry, pressed flat: its back on the origin's
 * plane and its front under three millimetres proud of it, whatever it
 * was built from, so that on a board it stays inside the centimetre a
 * wall is allowed.
 */
export function panelGeo(kind: (typeof PANEL_SHAPES)[number], size: number, color: string, other: string): THREE.BufferGeometry {
  const g = fuse(panelShape(kind, size, color, other));
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  g.translate(0, 0, -min.z);
  if (max.z - min.z > 0.003) g.scale(1, 1, 0.003 / (max.z - min.z));
  return g;
}

/** One thing left on the ledge, standing on the origin. */
function ledgeThing(thing: LedgeThing, q: number): Part[] {
  const paint = PAINTS[Math.floor(jit(q, 5) * PAINTS.length)];
  const second = PAINTS[(Math.floor(jit(q, 5) * PAINTS.length) + 1 + Math.floor(jit(q, 6) * 3)) % PAINTS.length];
  switch (thing) {
    case 'skates':
      return [moved(skatePairParts(jit(q, 7) > 0.5 ? CREAM : '#4a4458', q), [0, 0, 0], 0, 1.1)];
    case 'scarf':
      return [moved(scarfParts(paint, second === paint ? CREAM : second, q), [0, 0, 0], PI / 2, 1.2)];
    case 'mittens':
      return [moved(mittenParts(paint), [0, 0, 0], 0, 1.15)];
    case 'cocoa':
      return [moved(cocoaTrayParts(q), [0, 0, 0], 0, 1.1)];
    case 'hat':
      return [moved(hatParts(paint, second === paint ? CREAM : second, 0.105), [0, 0, 0])];
    case 'bottles':
      return [moved(bottleParts(q), [0, 0, 0], 0, 1.05)];
    case 'helmet':
      return [moved(helmetParts(paint, 0.115), [0, 0, 0], PI / 2)];
    case 'earmuffs':
      return [moved(earmuffParts(paint), [0, 0, 0], 0, 1.2)];
    case 'flask':
    default:
      return [moved(flaskParts(paint), [0, 0, 0], 0, 1.05)];
  }
}

/** How wide the ledge is, between the rail's shadow and the kerb the lamp posts stand on. */
export const LEDGE_W = 0.33;

/**
 * One thing left on the ledge, as one geometry about the origin, its
 * length along x: made to fit the ledge's width and a board's length,
 * so that nothing left on a wall hangs out over the ice.
 */
export function ledgeThingGeo(thing: LedgeThing, q: number, room: number): THREE.BufferGeometry {
  const g = fuse(ledgeThing(thing, q));
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  g.translate(-(min.x + max.x) / 2, 0, -(min.z + max.z) / 2);
  const k = Math.min(1, (LEDGE_W - 0.045) / (max.z - min.z), room / (max.x - min.x));
  if (k < 1) g.scale(k, k, k);
  return g;
}

/** Where the posts of the lamp strings stand: along the outside edge of each wall's top. */
export function lampPosts(run: Run): V3[] {
  const from = run.long ? wallThickness * 0.5 : 0.1;
  const to = run.len - from;
  const spans = run.long ? LAMPS.spansLong : LAMPS.spansShort;
  return Array.from({ length: spans + 1 }, (_v, i) => on(run, from + ((to - from) * i) / spans, wallThickness / 2 - 0.05, WH + LAMPS.rise));
}
/** Every lamp on the strings: where it hangs, which of the three sets it twinkles with, and which of the rink's colors it is. */
export function lampSpots(): { p: V3; set: number; hue: number }[] {
  const out: { p: V3; set: number; hue: number }[] = [];
  let n = 0;
  for (const run of RUNS) {
    const posts = lampPosts(run);
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i];
      const b = posts[i + 1];
      for (let k = 0; k < LAMPS.perSpan; k++) {
        const u = (k + 0.5) / LAMPS.perSpan;
        const sag = LAMPS.sag * 4 * u * (1 - u);
        out.push({ p: [a[0] + (b[0] - a[0]) * u, a[1] - sag - 0.03, a[2] + (b[2] - a[2]) * u], set: n % 3, hue: (n * 2 + run.id) % 4 });
        n++;
      }
    }
  }
  return out;
}

/**
 * The rink boards. Seen from above, which is how they are seen, each
 * wall is its top: a rose rail along the inside edge, and behind it a
 * ledge finished board by board in slats of wood, a rubber mat or the
 * bare gray cream board, with one thing left on every board's length of
 * it (a pair of skates on their sides, a folded scarf, mittens, a tray
 * of hot chocolate, a bobble hat, water bottles, ear muffs, a flask),
 * and along the outside edge the short steel posts the strings of lamps
 * hang from, with their wires. The inner faces a player can see (the
 * far wall's and the two long walls') are the boards themselves: gray
 * cream panels with a seam between, a gold kick plate along the foot, a
 * rose line under the rail, and on every board a panel of color with a
 * shape on it, the way a rink's boards carry panels: a snowflake, a
 * mug, mountains, a mitten, a skate, rings, chevrons, a star.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top.
 */
export function boardParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const mid = (from + to) / 2;
    const L = to - from;
    const bays = baysOf(run);
    const top = WH + 0.012;
    // The ledge sits between the rail and the lamp posts' kerb: how wide, and where its middle is.
    const LW = LEDGE_W;
    const LO = -0.005;
    // The kerb the posts stand on, along the outside edge.
    parts.push({ g: lid(L + (run.long ? T * 2 : 0), 0.07), p: on(run, mid, T / 2 - 0.035, top + 0.003), r: [0, yaw, 0], c: STEEL_DARK });
    for (const bay of bays) {
      const q = run.id * 100 + bay.k * 7.3;
      // The board's own top: every other one a shade apart, and a joint between it and the next.
      parts.push({ g: lid(bay.len, T), p: on(run, bay.mid, 0, top), r: [0, yaw, 0], c: tone(bay.k % 2 ? BOARD : BOARD_ALT, q, 0.02) });
      if (bay.k > 0) parts.push({ g: lid(0.014, T - 0.1), p: on(run, bay.mid - bay.len / 2, 0, top + 0.004), r: [0, yaw, 0], c: STEEL_DARK });
      // How its length of ledge is finished. The near wall is set out the other way round from the far one.
      const finish = LEDGE_FINISH[(run.long ? bay.k : run.id === 2 ? bay.k + 1 : bay.k + 4) % LEDGE_FINISH.length];
      if (finish === 'slats') {
        parts.push({ g: lid(bay.len - 0.07, LW), p: on(run, bay.mid, LO, top + 0.004), r: [0, yaw, 0], c: WOOD_DARK });
        for (let i = 0; i < 4; i++) {
          parts.push({ g: lid(bay.len - 0.09, LW / 4 - 0.016), p: on(run, bay.mid, LO + (i - 1.5) * (LW / 4), top + 0.008), r: [0, yaw, 0], c: tone(WOOD, q + i, 0.06) });
        }
      } else if (finish === 'mat') {
        parts.push({ g: lid(bay.len - 0.07, LW), p: on(run, bay.mid, LO, top + 0.004), r: [0, yaw, 0], c: RUBBER });
        // The mat's ribs, and a line of color let into one edge of it.
        for (let i = 0; i < 3; i++) parts.push({ g: lid(bay.len - 0.13, 0.018), p: on(run, bay.mid, LO + (i - 1) * 0.085, top + 0.007), r: [0, yaw, 0], c: '#544a5a' });
        parts.push({ g: lid(bay.len - 0.09, 0.022), p: on(run, bay.mid, LO - LW / 2 + 0.02, top + 0.008), r: [0, yaw, 0], c: (bay.k + run.id) % 2 ? SEAFOAM : ROSE_PALE });
      } else {
        // The bare board: a snowflake stencilled at one end of it and a short band of color.
        parts.push({ g: lid(bay.len - 0.12, 0.05), p: on(run, bay.mid, LO - LW / 2 + 0.04, top + 0.005), r: [0, yaw, 0], c: (bay.k + run.id) % 2 ? PLUM : SKY });
      }
      // What is lying on it. Nothing on the first board of a long wall: the hut and the resurfacer's bay come down onto those.
      if (run.long && bay.k === 0) continue;
      const things = run.long ? LONG_THINGS : run.id === 2 ? FAR_THINGS : NEAR_THINGS;
      const thing = things[(run.long ? bay.k - 1 : bay.k) % things.length];
      const end = jit(q, 9) > 0.5 ? 1 : -1;
      const lift = finish === 'bare' ? 0.006 : 0.01;
      const at = on(run, bay.mid + end * 0.1 + (jit(q, 1) - 0.5) * 0.05, LO + 0.004, top + lift);
      // (Turned only a little from square with the wall: a thing turned further would stick out over the rail.)
      const turn = yaw + (jit(q, 4) - 0.5) * 0.1;
      const g = ledgeThingGeo(thing, q, bay.len - 0.3);
      g.rotateY(turn);
      g.translate(at[0], at[1], at[2]);
      parts.push({ g });
      // And at the board's other end, on the bare ones, the stencil.
      if (finish === 'bare') {
        parts.push(moved(snowflakeParts(0.1, (bay.k + run.id) % 2 ? PLUM : SKY), on(run, bay.mid - end * (bay.len / 2 - 0.18), LO + 0.02, top + 0.006), jit(q, 3)));
      }
    }
    // The rail along the inside edge: a round rose bar, its shadow on the ledge beside it.
    const ra = on(run, from, -(T / 2) + RAIL_R - 0.004, WH + RAIL_R * 0.6);
    const rb = on(run, to, -(T / 2) + RAIL_R - 0.004, WH + RAIL_R * 0.6);
    parts.push(rod(ra, rb, RAIL_R, ROSE, RAIL_R, 8));
    parts.push({ g: lid(L, 0.022), p: on(run, mid, -(T / 2) + RAIL_R * 2 + 0.008, top + 0.003), r: [0, yaw, 0], c: '#8d8a84' });
    // The lamp posts and the wires between them: each wire one flat strip, sagging.
    const posts = lampPosts(run);
    for (const p of posts) {
      parts.push({ g: cyl(0.016, 0.02, LAMPS.rise, 5), p: [p[0], WH + LAMPS.rise / 2, p[2]], c: STEEL_DARK });
      parts.push({ g: ball(0.026, 6, 4), p: [p[0], p[1] + 0.01, p[2]], c: KICK });
    }
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i];
      const b = posts[i + 1];
      const N = 6;
      for (let k = 0; k < N; k++) {
        const u0 = k / N;
        const u1 = (k + 1) / N;
        const y0 = a[1] - LAMPS.sag * 4 * u0 * (1 - u0);
        const y1 = a[1] - LAMPS.sag * 4 * u1 * (1 - u1);
        parts.push(rod([a[0] + (b[0] - a[0]) * u0, y0, a[2] + (b[2] - a[2]) * u0], [a[0] + (b[0] - a[0]) * u1, y1, a[2] + (b[2] - a[2]) * u1], 0.006, INK, 0.006, 3));
      }
    }

    // The near wall's inner face is never seen, but its OUTER one faces the player across the loop: the same
    // kick plate and rose line along it, and a panel to every board. (It is outside the tray: nothing a dice meets.)
    if (run.id === 3) {
      const out = (d: number) => T / 2 + d;
      const turned: V3 = [0, 0, 0];
      parts.push({ g: card(L, KICK_H), p: on(run, mid, out(0.004), KICK_H / 2), r: turned, c: KICK });
      parts.push({ g: card(L, 0.1), p: on(run, mid, out(0.004), WH - 0.05), r: turned, c: ROSE_DARK });
      for (const bay of bays) {
        const q = run.id * 1000 + bay.k * 37;
        if (bay.k > 0) parts.push({ g: card(0.016, WH - KICK_H - 0.1), p: on(run, bay.mid - bay.len / 2, out(0.004), KICK_H + (WH - KICK_H - 0.1) / 2), r: turned, c: '#84817c' });
        const kind = PANEL_SHAPES[(bay.k * 3 + 5) % PANEL_SHAPES.length];
        const ground = PAINTS[(bay.k + 3) % PAINTS.length];
        const ink = ground === MUSTARD || ground === SEAFOAM ? PLUM : CREAM;
        const y = KICK_H + 0.1 + 0.33;
        parts.push({ g: card(bay.len - 0.16, 0.66), p: on(run, bay.mid, out(0.006), y), r: turned, c: tone(ground, q, 0.04) });
        parts.push({ g: panelGeo(kind, 0.52, ink, ground === ROSE ? SEAFOAM : ROSE_PALE), r: turned, p: on(run, bay.mid, out(0.0065), y) });
      }
      continue;
    }
    // The boards themselves, on the faces a player ever sees: the inner faces of the far wall and of the two long walls.
    const proud = (d: number) => -(T / 2 + d);
    // A shape's front is its +z: turned to face into the rink from whichever wall it is on.
    const flatOn: V3 = run.long ? [0, run.id === 0 ? PI / 2 : -PI / 2, 0] : [0, 0, 0];
    parts.push({ g: card(L, WH - KICK_H - 0.1), p: on(run, mid, proud(0.004), KICK_H + (WH - KICK_H - 0.1) / 2), r: [0, yaw, 0], c: BOARD_ALT });
    parts.push({ g: card(L, KICK_H), p: on(run, mid, proud(0.004), KICK_H / 2), r: [0, yaw, 0], c: KICK });
    parts.push({ g: card(L, 0.02), p: on(run, mid, proud(0.006), KICK_H), r: [0, yaw, 0], c: shadeOf(KICK, 0.7) });
    parts.push({ g: card(L, 0.1), p: on(run, mid, proud(0.004), WH - 0.05), r: [0, yaw, 0], c: ROSE_DARK });
    for (const bay of bays) {
      const q = run.id * 1000 + bay.k * 37;
      if (bay.k > 0) parts.push({ g: card(0.016, WH - KICK_H - 0.1), p: on(run, bay.mid - bay.len / 2, proud(0.006), KICK_H + (WH - KICK_H - 0.1) / 2), r: [0, yaw, 0], c: '#84817c' });
      // The panel: a block of color with a paler line round it, and a shape on it.
      const kind = PANEL_SHAPES[(bay.k * 3 + run.id * 2) % PANEL_SHAPES.length];
      const ground = PAINTS[(bay.k + run.id * 2) % PAINTS.length];
      const ink = ground === MUSTARD ? PLUM : ground === SKY ? CREAM : ground === SEAFOAM ? PLUM : CREAM;
      const other = ground === ROSE ? SEAFOAM : ROSE_PALE;
      const PW = bay.len - 0.16;
      const PH = 0.66;
      const y = KICK_H + 0.1 + PH / 2;
      parts.push({ g: card(PW, PH), p: on(run, bay.mid, proud(0.006), y), r: [0, yaw, 0], c: tone(ground, q, 0.04) });
      parts.push({ g: card(PW, 0.03), p: on(run, bay.mid, proud(0.007), y + PH / 2 - 0.05), r: [0, yaw, 0], c: shadeOf(ground, 1.25) });
      parts.push({ g: card(PW, 0.03), p: on(run, bay.mid, proud(0.007), y - PH / 2 + 0.05), r: [0, yaw, 0], c: shadeOf(ground, 1.25) });
      parts.push({ g: panelGeo(kind, 0.52, ink, other), r: flatOn, p: on(run, bay.mid, proud(0.0065), y) });
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On the flat top of each, right under
  // the camera, a snowflake in a ring.
  for (const side of [-1, 1]) {
    const y = WH + 0.25;
    parts.push({ g: flatRing(0.19, 0.25, 18), p: [side * CX, y + 0.006, CZ], c: side < 0 ? ROSE : SEAFOAM });
    parts.push(moved(snowflakeParts(0.16, side < 0 ? SEAFOAM : ROSE), [side * CX, y + 0.007, CZ]));
  }
  return parts;
}

/* ── the skating loop ─────────────────────────────────────────────── */

const LP = new THREE.Vector3();
/** How the loop's ice is colored across its width, from the inside bank to the outside one. */
export const LOOP_ICE = ['#5672ae', '#4d6aa8', '#4865a4', '#506dab'] as const;
export const LOOP_BANK = '#8fa7cd';

/**
 * The public skating loop: a ribbon of ice round the rink, a low bank
 * of shaved snow along each edge of it, and the marks skates have left
 * on it, long shallow curves that follow the way everybody goes round.
 * One geometry, built once; it lies a finger above the matting.
 */
export function loopGeometry(): THREE.BufferGeometry {
  const N = 176;
  const hw = LOOP.halfWidth;
  // Across the ribbon: the inside bank, four strips of ice, the outside bank.
  const cuts = [-hw - 0.05, -hw, -hw / 2, 0, hw / 2, hw, hw + 0.05];
  const pos: number[] = [];
  const hue: number[] = [];
  const c = new THREE.Color();
  const y = GROUND + LOOP.lift;
  const at = (i: number, o: number, out: number[]) => {
    loopAt(i / N, LP, o);
    out.push(LP.x, y, LP.z);
  };
  const quad = (i: number, o0: number, o1: number, color: string, lift = 0) => {
    const v: number[] = [];
    at(i, o0, v);
    at(i + 1, o0, v);
    at(i + 1, o1, v);
    at(i, o1, v);
    for (const k of [0, 1, 2, 0, 2, 3]) pos.push(v[k * 3], v[k * 3 + 1] + lift, v[k * 3 + 2]);
    c.set(color);
    for (let k = 0; k < 6; k++) hue.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < N; i++) {
    for (let j = 0; j + 1 < cuts.length; j++) {
      const bank = j === 0 || j === cuts.length - 2;
      quad(i, cuts[j], cuts[j + 1], bank ? tone(LOOP_BANK, i * 3 + j, 0.05) : tone(LOOP_ICE[j - 1], Math.floor(i / 3) * 5 + j, 0.025), bank ? 0.012 : 0);
    }
  }
  // The marks: each a thin pale line some way round the loop, drifting a little across it as a skater does.
  for (let m = 0; m < 46; m++) {
    const start = Math.floor(jit(m, 1) * N);
    const len = 5 + Math.floor(jit(m, 2) * 12);
    const o = (jit(m, 3) - 0.5) * 2 * (hw - 0.08);
    const drift = (jit(m, 4) - 0.5) * 0.02;
    const w = 0.008 + jit(m, 5) * 0.007;
    for (let k = 0; k < len; k++) {
      const a = Math.max(-hw + 0.03, Math.min(hw - 0.03, o + drift * k));
      quad(start + k, a - w, a + w, jit(m, 6) > 0.4 ? '#7f99c8' : '#7089bb', 0.003);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(hue, 3));
  g.computeVertexNormals();
  return g;
}

/** The rink boards and the loop round them: two draw calls. */
export function RinkBoards() {
  const geo = useBuilt(() => fuse(boardParts()));
  const ice = useBuilt(() => loopGeometry());
  return (
    <group>
      <Fused geo={geo} rough={0.72} />
      <mesh geometry={ice}>
        <meshStandardMaterial vertexColors roughness={0.38} metalness={0.05} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the rink's boards under a corner piece: a pier with a slab on it. Its top is at WH + 0.05. */
function pier(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: BOARD_ALT },
    { g: box(0.7, 0.05, 0.7), p: [0, WH + 0.025, 0], c: BOARD },
  ];
}
/** The kick plate, the rose line and a panel on the two faces of a pier that a player sees: the one toward the player and the one toward the board. */
function pierPanels(inward: number, seed: number): Part[] {
  const parts: Part[] = [];
  const faces: { p: (y: number, d: number) => V3; r: V3 }[] = [
    { p: (y, d) => [0, y, 0.312 + d], r: [0, 0, 0] },
    { p: (y, d) => [inward * (0.312 + d), y, 0], r: [0, inward * (PI / 2), 0] },
  ];
  faces.forEach((f, i) => {
    parts.push({ g: card(0.62, KICK_H), p: f.p(KICK_H / 2, 0), r: f.r, c: KICK });
    parts.push({ g: card(0.62, 0.1), p: f.p(WH - 0.05, 0), r: f.r, c: ROSE_DARK });
    const ground = PAINTS[(seed + i * 2) % PAINTS.length];
    parts.push({ g: card(0.46, 0.66), p: f.p(KICK_H + 0.43, 0.002), r: f.r, c: ground });
    parts.push({ g: panelGeo(PANEL_SHAPES[(seed * 3 + i * 5) % PANEL_SHAPES.length], 0.4, ground === MUSTARD || ground === SEAFOAM ? PLUM : CREAM, ROSE_PALE), p: f.p(KICK_H + 0.43, 0.003), r: f.r });
  });
  return parts;
}

/** How high the hut's counter top is, and its awning's top edge, from the tray's zero. */
export const HUT = { counter: WH + 0.4, awning: WH + 0.98 } as const;

/**
 * The hot-chocolate hut, on the far left corner: a little kiosk open to
 * the front and to the board. A back wall and an end wall of rose
 * weatherboard, a wooden counter round the two open sides with a
 * striped skirt under it, and on the counter the urn (steel, a dark lid
 * with a knob, a tap, a band of gold round it), a row of mugs with
 * cocoa in them, a jar of marshmallows and a stack of cups. Over the
 * back of it an awning striped rose and pale rose, leaned so that the
 * counter is not under it, and lying on the awning the hut's sign: a
 * big mug of cocoa. (The steam is the life's.)
 */
export function hutParts(): Part[] {
  const base = WH + 0.05;
  const top = HUT.counter;
  const parts: Part[] = [...pier(), ...pierPanels(1, 0)];
  // The floor, the two walls with their boards, the corner post.
  parts.push({ g: lid(0.68, 0.68), p: [0, base + 0.003, 0], c: WOOD_DARK });
  parts.push({ g: box(0.7, 0.62, 0.05), p: [0, base + 0.31, -0.325], c: ROSE_DARK });
  parts.push({ g: box(0.05, 0.62, 0.7), p: [-0.325, base + 0.31, 0], c: ROSE_DARK });
  for (let i = 0; i < 4; i++) {
    parts.push({ g: card(0.66, 0.012), p: [0, base + 0.12 + i * 0.13, -0.298], c: '#733450' });
    parts.push({ g: card(0.66, 0.012), p: [-0.298, base + 0.12 + i * 0.13, 0], r: [0, PI / 2, 0], c: '#733450' });
  }
  // The counter: along the front and along the side toward the board, a skirt of stripes under each.
  parts.push({ g: box(0.7, 0.04, 0.2), p: [0, top - 0.02, 0.25], c: WOOD });
  parts.push({ g: box(0.2, 0.04, 0.5), p: [0.25, top - 0.02, -0.1], c: WOOD });
  for (let i = 0; i < 6; i++) {
    parts.push({ g: card(0.7 / 6, top - base - 0.04), p: [-0.35 + (i + 0.5) * (0.7 / 6), (top + base) / 2 - 0.02, 0.351], c: i % 2 ? ROSE_PALE : ROSE });
    parts.push({ g: card(0.7 / 6, top - base - 0.04), p: [0.351, (top + base) / 2 - 0.02, 0.35 - (i + 0.5) * (0.7 / 6)], r: [0, PI / 2, 0], c: i % 2 ? ROSE : ROSE_PALE });
  }
  // The urn, at the front corner away from the board.
  const ux = URN.x;
  const uz = URN.z;
  const uh = URN.top - top - 0.05;
  parts.push({ g: cyl(0.1, 0.11, uh, 12), p: [ux, top + uh / 2, uz], c: STEEL });
  parts.push({ g: cyl(0.104, 0.104, 0.04, 12), p: [ux, top + uh * 0.55, uz], c: KICK });
  parts.push({ g: cyl(0.085, 0.108, 0.035, 12), p: [ux, top + uh + 0.017, uz], c: STEEL_DARK });
  parts.push({ g: ball(0.03, 7, 5), p: [ux, URN.top, uz], c: INK });
  parts.push({ g: box(0.03, 0.03, 0.07), p: [ux + 0.02, top + 0.07, uz + 0.13], c: INK });
  for (const s of [-1, 1]) parts.push({ g: box(0.02, 0.07, 0.03), p: [ux + s * 0.115, top + uh * 0.7, uz], c: INK });
  // A mug under the tap, three more along the counter with cocoa in them, and a stack of cups.
  parts.push(moved(mugParts(CREAM, 0.045), [ux + 0.03, top, uz + 0.0], 0.4));
  const mugs: [number, string][] = [[0.0, SEAFOAM], [0.13, CREAM], [0.26, MUSTARD]];
  for (const [x, color] of mugs) parts.push(moved(mugParts(color, 0.05), [x + 0.0, top, 0.27], 0.6 + x * 9));
  // The jar of marshmallows on the side counter, and a stack of cups.
  parts.push({ g: cyl(0.06, 0.06, 0.13, 9), p: [0.26, top + 0.065, -0.02], c: '#d7e4ea' });
  parts.push(disc(0.052, '#f6ecee', [0.26, top + 0.132, -0.02], 9));
  parts.push({ g: cyl(0.045, 0.036, 0.16, 8), p: [0.26, top + 0.08, -0.22], c: CREAM });
  parts.push({ g: flatRing(0.03, 0.046, 8), p: [0.26, top + 0.162, -0.22], c: SEAFOAM });
  // The awning over the back: six stripes, leaned down toward the front.
  const lean = 0.5;
  const aw = 0.46;
  const awning: Part[] = [];
  for (let i = 0; i < 6; i++) awning.push({ g: lid(0.78 / 6, aw), p: [-0.39 + (i + 0.5) * (0.78 / 6), 0, 0], c: i % 2 ? ROSE_PALE : ROSE });
  // The sign lying on it: a mug of cocoa, a ring of cream round a round of brown, its handle, a curl of steam.
  awning.push({ g: flatRing(0.09, 0.14, 16), p: [-0.1, 0.006, 0.0], c: CREAM });
  awning.push(disc(0.09, COCOA, [-0.1, 0.006, 0.0], 14));
  awning.push({ g: flatRing(0.05, 0.085, 8), p: [0.06, 0.005, 0.0], c: CREAM });
  awning.push(disc(0.03, '#f6ecee', [-0.12, 0.008, 0.02], 6));
  awning.push(disc(0.026, '#f0d2d6', [-0.07, 0.008, -0.03], 6));
  awning.push({ g: lid(0.78, 0.03), p: [0, 0.004, aw / 2 - 0.015], c: CREAM });
  const ag = fuse(awning);
  ag.rotateX(lean);
  ag.translate(-0.03, HUT.awning - Math.sin(lean) * (aw / 2), -0.17);
  parts.push({ g: ag });
  for (const x of [-0.38, 0.32]) parts.push(rod([x, base, -0.36], [x, HUT.awning, -0.36], 0.018, WOOD_DARK, 0.018, 5));
  return parts;
}

/** Where the resurfacing machine is parked on its corner, and which way it faces. */
export const MACHINE = { x: 0.03, z: -0.02, yaw: -0.62, scale: 0.94 } as const;

/**
 * The ice-resurfacing machine, standing on the origin and facing +z: a
 * plain boxy one of nobody's make. A dark chassis on four fat tires; in
 * front the big square snow tank with a lid on top and a pale line
 * round it, and two round lamps on its nose; behind the tank the
 * driver's bench with a wheel on a column and a lever, a round water
 * tank beside the seat with a cap; a gold lamp on a stalk; and trailing
 * at the back the wide flat conditioner with its towel.
 */
export function machineParts(): Part[] {
  const BODY = SEAFOAM;
  const BODY_DARK = '#4f9a8e';
  const parts: Part[] = [
    { g: box(0.36, 0.1, 0.6), p: [0, 0.13, 0], c: '#3a4252' },
    // The snow tank, its lid, the line round the lid.
    { g: box(0.36, 0.24, 0.3), p: [0, 0.3, 0.13], c: BODY },
    { g: lid(0.3, 0.24), p: [0, 0.422, 0.13], c: BODY_DARK },
    { g: lid(0.3, 0.02), p: [0, 0.424, 0.24], c: CREAM },
    { g: lid(0.3, 0.02), p: [0, 0.424, 0.02], c: CREAM },
    { g: lid(0.06, 0.03), p: [0, 0.425, 0.13], c: STEEL_DARK },
    // The nose, sloping down in front of the tank, with its two lamps.
    { g: box(0.34, 0.12, 0.08), p: [0, 0.22, 0.31], r: [0.5, 0, 0], c: BODY_DARK },
    // The driver's deck and bench.
    { g: box(0.36, 0.1, 0.26), p: [0, 0.23, -0.15], c: BODY_DARK },
    { g: box(0.15, 0.06, 0.13), p: [-0.07, 0.31, -0.17], c: PLUM },
    { g: box(0.15, 0.13, 0.035), p: [-0.07, 0.36, -0.255], c: PLUM },
    // The wheel on its column, and a lever.
    rod([-0.07, 0.28, -0.04], [-0.07, 0.4, -0.08], 0.012, INK, 0.012, 5),
    { g: hoop(0.05, 0.012, 10, 4), p: [-0.07, 0.405, -0.085], r: [0.5, 0, 0], c: INK },
    rod([0.03, 0.28, -0.06], [0.04, 0.38, -0.05], 0.008, STEEL, 0.008, 4),
    { g: ball(0.016, 5, 4), p: [0.04, 0.385, -0.05], c: ROSE },
    // The water tank beside the seat.
    { g: cyl(0.07, 0.07, 0.16, 9), p: [0.1, 0.36, -0.18], c: '#a9cfe2' },
    { g: cyl(0.03, 0.03, 0.02, 7), p: [0.1, 0.45, -0.18], c: INK },
    // The lamp on its stalk.
    rod([0.15, 0.28, -0.26], [0.15, 0.5, -0.26], 0.008, STEEL_DARK, 0.008, 4),
    { g: ball(0.03, 7, 5), p: [0.15, 0.52, -0.26], c: MUSTARD },
    // The conditioner trailing behind, and its towel.
    { g: box(0.42, 0.07, 0.1), p: [0, 0.075, -0.35], c: STEEL },
    { g: lid(0.4, 0.05), p: [0, 0.008, -0.42], c: '#7d8aa0' },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: new THREE.CircleGeometry(0.035, 8), p: [s * 0.1, 0.24, 0.357], r: [-0.5, 0, 0], c: '#f6e9b8' });
    for (const z of [0.19, -0.17]) {
      parts.push({ g: cyl(0.085, 0.085, 0.07, 10), p: [s * 0.205, 0.085, z], r: [0, 0, PI / 2], c: INK });
      parts.push({ g: new THREE.CircleGeometry(0.04, 8), p: [s * 0.242, 0.085, z], r: [0, s * (PI / 2), 0], c: STEEL });
    }
    parts.push({ g: lid(0.02, 0.3), p: [s * 0.17, 0.424, 0.13], c: CREAM });
  }
  return parts;
}

/**
 * The resurfacer's bay, on the far right corner: a slab of rubber
 * matting with a gold line round it, the machine parked on it at a
 * slant, a pile of the snow it has shaved off the ice tipped out
 * beside it with a shovel stood in the pile, and a coiled hose.
 */
export function bayParts(): Part[] {
  const base = WH + 0.05;
  const parts: Part[] = [...pier(), ...pierPanels(-1, 3)];
  parts.push({ g: lid(0.68, 0.68), p: [0, base + 0.003, 0], c: RUBBER });
  for (const s of [-1, 1]) {
    parts.push({ g: lid(0.68, 0.03), p: [0, base + 0.005, s * 0.325], c: KICK });
    parts.push({ g: lid(0.03, 0.68), p: [s * 0.325, base + 0.005, 0], c: KICK });
  }
  parts.push(moved(machineParts(), [MACHINE.x, base, MACHINE.z], MACHINE.yaw, MACHINE.scale));
  // The snow, tipped out at the front corner away from the board: two lumps of it, blue in their shadows.
  parts.push({ g: ball(0.5, 8, 5), p: [0.24, base + 0.03, 0.22], s: [0.2, 0.15, 0.22], c: '#a9bedd' });
  parts.push({ g: ball(0.5, 7, 5), p: [0.27, base + 0.02, 0.08], s: [0.13, 0.09, 0.14], c: '#98afd2' });
  // The shovel stood in it: a wooden shaft, a grip, a square blade of rose.
  parts.push(rod([0.24, base + 0.06, 0.22], [0.3, base + 0.44, 0.28], 0.012, WOOD, 0.012, 5));
  parts.push({ g: box(0.07, 0.02, 0.02), p: [0.305, base + 0.45, 0.285], c: WOOD_DARK });
  parts.push({ g: box(0.11, 0.1, 0.015), p: [0.23, base + 0.1, 0.21], r: [-0.3, 0.4, 0], c: ROSE });
  // The hose, coiled on the slab at the back.
  parts.push({ g: hoop(0.06, 0.014, 10, 4), p: [0.25, base + 0.016, -0.24], c: PLUM });
  parts.push({ g: hoop(0.038, 0.014, 8, 4), p: [0.25, base + 0.03, -0.24], c: PLUM });
  return parts;
}

function Hut() {
  const geo = useBuilt(() => fuse(hutParts()));
  return <Fused geo={geo} rough={0.7} />;
}
function Bay() {
  const geo = useBuilt(() => fuse(bayParts()));
  return <Fused geo={geo} rough={0.6} />;
}

/** The far corners: the hot-chocolate hut on the left, the resurfacer in its bay on the right. */
export function IcerinkCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <Hut /> : <Bay />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const POST_IN = 0.36;
const POST_FORE = 0.3;

/** A pair of mittens on a round stand, seen from straight above. */
export function postMittenParts(): Part[] {
  return [
    { g: cyl(0.26, 0.26, 0.024, 18), p: [0, 0.012, 0], c: BOARD },
    { g: flatRing(0.21, 0.245, 18), p: [0, 0.026, 0], c: SEAFOAM },
    moved(mittenParts(ROSE), [0, 0.026, -0.01], 0, 1.5),
  ];
}
/** A mug of hot chocolate on a saucer, seen from straight above. */
export function postMugParts(): Part[] {
  return [
    { g: cyl(0.26, 0.26, 0.024, 18), p: [0, 0.012, 0], c: BOARD },
    { g: flatRing(0.21, 0.245, 18), p: [0, 0.026, 0], c: ROSE },
    { g: cyl(0.19, 0.16, 0.02, 16), p: [0, 0.036, 0], c: SEAFOAM },
    moved(mugParts(CREAM, 0.12), [-0.01, 0.046, 0]),
  ];
}

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: a pair of mittens on the
 * left, a mug of hot chocolate on the right. Carried on a bracket in
 * toward the board, because the posts stand at the very edge of what a
 * phone shows.
 */
export function RinkShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const geo = useBuilt(() => {
    const piece = fuse(left ? postMittenParts() : postMugParts());
    const dx = left ? POST_IN : -POST_IN;
    piece.translate(dx, 1.3, POST_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, POST_FORE], 0.03, STEEL_DARK, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: STEEL },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.6} />;
}

/* ── what stands about on the matting ─────────────────────────────── */

/** Props are mounted on the tray's own zero (ThemedArena.tsx); the ground is a hand lower. This stands a piece on the ground. */
function grounded(parts: Part[]): THREE.BufferGeometry {
  const g = fuse(parts);
  g.translate(0, GROUND, 0);
  return g;
}

/**
 * A changing bench, lying along x: two slats of wood on two steel
 * hoops, a pair of skates on it lying on their sides and a bobble hat
 * beside them, and under the front of it the shoes of whoever is out on
 * the ice.
 */
export function benchParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.05, 0.2, 0.26), p: [s * 0.32, 0.1, 0], c: STEEL_DARK });
  }
  for (let i = 0; i < 2; i++) parts.push({ g: box(0.84, 0.03, 0.115), p: [0, 0.215, -0.062 + i * 0.124], c: tone(WOOD, seed + i, 0.06) });
  const paint = PAINTS[Math.floor(jit(seed, 1) * PAINTS.length)];
  const second = PAINTS[(Math.floor(jit(seed, 1) * PAINTS.length) + 2) % PAINTS.length];
  parts.push(moved(skatePairParts(jit(seed, 2) > 0.5 ? CREAM : '#4a4458', seed), [-0.13, 0.232, 0.0], 0.06, 0.78));
  parts.push(moved(hatParts(paint, second, 0.09), [0.29, 0.232, 0.01]));
  // The shoes under it: two pairs, toes out.
  for (let i = 0; i < 2; i++) {
    const x = -0.12 + i * 0.3;
    const color = i ? second : '#5a4a44';
    for (const s of [-1, 1]) {
      parts.push({ g: ball(0.5, 7, 4), p: [x + s * 0.045, 0.03, 0.2], s: [0.07, 0.06, 0.15], c: color });
      parts.push({ g: lid(0.04, 0.05), p: [x + s * 0.045, 0.062, 0.17], c: INK });
    }
  }
  return parts;
}

export function RinkBench({ seed, out = 1, across = false }: { seed: number; out?: number; across?: boolean }) {
  const geo = useBuilt(() => {
    const g = fuse(benchParts(seed));
    // Beside the loop a bench faces it; beyond the booth it faces the player.
    if (!across) g.rotateY(out * (PI / 2));
    g.translate(0, GROUND, 0);
    return g;
  }, [seed, out, across]);
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * A skating aid, the frame a learner pushes, standing on the origin
 * and facing +z: two runners on the ice, four uprights leaning in, a
 * bar across the top to hold and one half way down. Tubes of one color,
 * pale grips on the top bar.
 */
export function aidParts(color: string, w = 0.3, l = 0.26, h = 0.3): Part[] {
  const parts: Part[] = [];
  const r = 0.02;
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.04, 0.016, l + 0.1), p: [s * (w / 2), 0.008, 0], c: BLADE });
    parts.push(rod([s * (w / 2), 0.01, -l / 2 + 0.02], [s * (w / 2 - 0.03), h, -0.03], r, color, r, 5));
    parts.push(rod([s * (w / 2), 0.01, l / 2 - 0.02], [s * (w / 2 - 0.03), h, 0.03], r, color, r, 5));
    parts.push({ g: cyl(0.02, 0.02, 0.07, 6), p: [s * (w / 2 - 0.075), h, 0], r: [0, 0, PI / 2], c: CREAM });
  }
  parts.push(rod([-(w / 2 - 0.03), h, 0], [w / 2 - 0.03, h, 0], r * 1.15, color, r * 1.15, 6));
  parts.push(rod([-(w / 2 - 0.015), h * 0.5, l / 4 - 0.005], [w / 2 - 0.015, h * 0.5, l / 4 - 0.005], r, color, r, 5));
  return parts;
}

/**
 * The rack of skating aids: a rubber mat with a low rail along the
 * back of it and three aids stood in a row, one rose, one seafoam, one
 * mustard, the middle one turned a little the way the last child left
 * it.
 */
export function aidRackParts(seed: number): Part[] {
  const parts: Part[] = [
    { g: lid(0.46, 1.2), p: [0, 0.005, 0], c: '#2f2935' },
    { g: lid(0.4, 0.03), p: [0, 0.007, -0.57], c: KICK },
    { g: lid(0.4, 0.03), p: [0, 0.007, 0.57], c: KICK },
  ];
  [ROSE, SEAFOAM, MUSTARD].forEach((color, i) => {
    parts.push(moved(aidParts(color), [0, 0.006, (i - 1) * 0.38], PI / 2 + (i === 1 ? 0.22 : (jit(seed + i, 1) - 0.5) * 0.1), 1.1));
  });
  return parts;
}

export function AidRack({ seed, out = 1 }: { seed: number; out?: number }) {
  const geo = useBuilt(() => {
    const g = fuse(aidRackParts(seed));
    if (out < 0) g.rotateY(PI);
    g.translate(0, GROUND, 0);
    return g;
  }, [seed, out]);
  return <Fused geo={geo} rough={0.6} />;
}

/**
 * A bank of lockers, facing +z: four doors, each its own color, three
 * slots let into the top of each door and a round lock; a dark plinth;
 * and on the flat top of it what gets left on lockers: a rucksack, a
 * helmet, a pair of skates.
 */
export function lockerParts(seed: number): Part[] {
  const W = 0.96;
  const Hh = 0.5;
  const D = 0.3;
  const parts: Part[] = [
    { g: box(W, Hh, D), p: [0, Hh / 2 + 0.03, 0], c: '#59627a' },
    { g: box(W + 0.02, 0.03, D + 0.02), p: [0, 0.015, 0], c: INK },
    { g: lid(W - 0.04, D - 0.04), p: [0, Hh + 0.032, 0], c: '#4b5469' },
  ];
  const doors = [ROSE, SEAFOAM, MUSTARD, PLUM];
  doors.forEach((_color, i) => {
    const x = -W / 2 + (i + 0.5) * (W / 4);
    parts.push({ g: card(W / 4 - 0.03, Hh - 0.05), p: [x, Hh / 2 + 0.03, D / 2 + 0.002], c: tone(doors[(i + Math.floor(jit(seed, 1) * 4)) % 4], seed + i, 0.04) });
    for (let k = 0; k < 3; k++) parts.push({ g: card(W / 4 - 0.1, 0.014), p: [x, Hh - 0.04 - k * 0.035, D / 2 + 0.004], c: INK });
    parts.push({ g: new THREE.CircleGeometry(0.018, 6), p: [x + 0.06, Hh / 2 + 0.02, D / 2 + 0.004], c: STEEL });
  });
  parts.push({ g: ball(0.5, 8, 5), p: [-0.34, Hh + 0.09, 0], s: [0.22, 0.16, 0.2], c: doors[Math.floor(jit(seed, 2) * 4)] });
  parts.push(moved(helmetParts(doors[(Math.floor(jit(seed, 2) * 4) + 1) % 4], 0.085), [-0.1, Hh + 0.034, 0.02], 0.6));
  parts.push(moved(skatePairParts(CREAM, seed + 5), [0.22, Hh + 0.034, 0.0], 0.05, 0.7));
  return parts;
}

export function RinkLockers({ seed }: { seed: number }) {
  const geo = useBuilt(() => grounded(lockerParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.65} />;
}

/**
 * A banner on two short posts, leaned well back so that the camera
 * overhead sees its face and not its edge: a cloth of one of the rink's
 * colors with a pale snowflake in the middle of it and a row of
 * pennants along its top. Shapes only.
 */
export function bannerParts(seed: number): Part[] {
  const ground = [ROSE, PLUM, SEAFOAM][Math.floor(jit(seed, 1) * 3)];
  const ink = ground === SEAFOAM ? PLUM : CREAM;
  const W = 0.86;
  const Hh = 0.46;
  const face: Part[] = [
    { g: card(W, Hh), c: ground },
    { g: card(W - 0.06, 0.02), p: [0, -Hh / 2 + 0.05, 0.002], c: shadeOf(ground, 1.3) },
    ...snowflakeParts(0.13, ink, true).map((p) => ({ ...p, p: [0, -0.03, 0.003] as V3 })),
  ];
  for (let i = 0; i < 6; i++) {
    face.push({ g: new THREE.CircleGeometry(0.055, 3), p: [-W / 2 + (i + 0.5) * (W / 6), Hh / 2 - 0.055, 0.003], r: [0, 0, -PI / 2], c: i % 2 ? MUSTARD : ink === CREAM ? SEAFOAM : ROSE_PALE });
  }
  for (const s of [-1, 1]) {
    face.push({ g: new THREE.CircleGeometry(0.05, 8), p: [s * 0.3, -0.03, 0.003], c: shadeOf(ground, 1.3) });
  }
  const g = fuse(face);
  const lean = 1.0;
  g.rotateX(-lean);
  g.translate(0, 0.06 + (Hh / 2) * Math.cos(lean), -(Hh / 2) * Math.sin(lean) + 0.1);
  const parts: Part[] = [{ g }];
  for (const s of [-1, 1]) {
    parts.push(rod([s * (W / 2), 0, 0.12], [s * (W / 2), 0.06 + Hh * Math.cos(lean), 0.1 - Hh * Math.sin(lean)], 0.016, STEEL_DARK, 0.016, 5));
    parts.push({ g: box(0.08, 0.02, 0.3), p: [s * (W / 2), 0.01, 0], c: INK });
  }
  return parts;
}

export function RinkBanner({ seed, out = 1, across = false }: { seed: number; out?: number; across?: boolean }) {
  const geo = useBuilt(() => {
    const g = fuse(bannerParts(seed));
    // Beside the loop it stands along the strip and faces the rink; beyond the booth it faces the player as it is.
    if (!across) g.rotateY(out * (PI / 2));
    g.translate(0, GROUND, 0);
    return g;
  }, [seed, out, across]);
  return <Fused geo={geo} rough={0.85} />;
}
