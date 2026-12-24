import React, { useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import type { ArenaTheme } from './themeData';

/*
  The Treasure Vault's own pieces (an EVENT battlefield, built 24 Dec
  2026: a cup prize, never sold). A bank vault seen from above.

  The walls are riveted steel plate under a brass edge, and let into the
  top of every wall is a run of little safe-deposit doors in two rows,
  each a brass frame, a door a shade darker or lighter than its
  neighbor, a keyhole and a small handle. Here and there a cut gem sits
  on a door. Nothing has a number or a letter on it.

  The far corners are a stack of gold bars on the left and a crown on a
  velvet cushion on the right. The retreat's posts carry a stack of
  coins and a brass key, both seen from above. What stands about it:
  pallets of gold bars, sacks of coins, a jewel case and a bank
  trolley. The life (treasurevaultLife.tsx) is a bullion cart going
  round the outside and the glints on the gems.

  It is a VAULT, not a pirate's hoard: steel, brass and velvet, nothing
  buried, no chest, no skull, no map. The gold is a dull antique gold,
  well clear of the dice's Yellow face, and the gems are muted.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const PI = Math.PI;

export const STEEL = '#7c8794';
export const STEEL_DEEP = '#566170';
export const STEEL_PALE = '#a9b3be';
export const BRASS = '#c9a24e';
export const BRASS_DEEP = '#8f6f2a';
export const GOLD = '#d4a843';
export const GOLD_DEEP = '#a98028';
export const VELVET = '#7a2638';
export const VELVET_DEEP = '#571a28';
export const SAPPHIRE = '#35508f';
export const EMERALD = '#2f7a5c';
export const RUBY = '#a8283c';
export const BURLAP = '#b59a6a';
export const DARK = '#23272d';

/** A number from 0 to 1 that is always the same for the same n and k. */
export function jit(n: number, k = 0): number {
  const s = Math.sin(n * 78.233 + k * 37.719 + 5.3391) * 43758.5453;
  return s - Math.floor(s);
}

const tmp = new THREE.Color();
/** A color a shade lighter or darker, by a hash. */
export function tone(hex: string, seed: number, spread = 0.07): string {
  tmp.set(hex).multiplyScalar(1 + (jit(seed, 3) - 0.5) * 2 * spread);
  return `#${tmp.getHexString()}`;
}

export function Fused({ geo, rough = 0.5, metal = 0.35 }: { geo: THREE.BufferGeometry; rough?: number; metal?: number }) {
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

/** A flat face lying face up, `w` along x and `d` along z. */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 12): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
/** A cut gem: a squashed octahedron. */
function gem(r: number, c: string, p: V3, yaw = 0): Part {
  return { g: new THREE.OctahedronGeometry(r, 0), p, r: [0, yaw, 0], s: [1, 0.7, 1], c, flat: true };
}

/** One gold bar, a trapezoid lying on its long side: wide at the foot, narrower on top. Its length runs along x. */
function barParts(at: V3, yaw: number, c: string, long = 0.3, wide = 0.13, tall = 0.075): Part[] {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1);
  g.rotateY(PI / 4);
  // A box whose top is narrower than its foot.
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const squeeze = y > 0 ? 0.82 : 1;
    pos.setX(i, pos.getX(i) * squeeze * Math.SQRT2);
    pos.setZ(i, pos.getZ(i) * squeeze * Math.SQRT2);
  }
  return [{ g, p: [at[0], at[1] + tall / 2, at[2]], r: [0, yaw, 0], s: [long, tall, wide], c, flat: true }];
}

/** A stack of bars: `rows` bars along the bottom, one fewer on each course above. Centered on x and z, standing on y. */
function stackParts(rows: number, base: V3, seed: number, hue = GOLD): Part[] {
  const parts: Part[] = [];
  const long = 0.3;
  const wide = 0.13;
  const tall = 0.075;
  for (let layer = 0; layer < rows; layer++) {
    const n = rows - layer;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * (wide + 0.014);
      for (const z of [-1, 1]) {
        const k = seed * 7 + layer * 5 + i * 3 + (z > 0 ? 1 : 0);
        parts.push(...barParts([base[0] + x, base[1] + layer * tall, base[2] + z * (long / 2 + 0.008)], PI / 2 + (jit(k, 1) - 0.5) * 0.05, tone(hue, k, 0.1), long, wide, tall));
      }
    }
  }
  return parts;
}

/** A plain wooden pallet under a load, so a stack reads as freight. */
function palletParts(w: number, d: number): Part[] {
  const parts: Part[] = [];
  for (const z of [-1, 0, 1]) parts.push({ g: box(w, 0.04, 0.09), p: [0, 0.02, z * (d / 2 - 0.05)], c: '#8a6a40' });
  parts.push({ g: box(w, 0.024, d), p: [0, 0.052, 0], c: '#a07e4e' });
  return parts;
}

/* ── the walls ────────────────────────────────────────────────────── */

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

/** The doors let into the top of a wall: two rows, each a brass frame round a door of its own shade. */
export function wallParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const L = to - from;
    const mid = (from + to) / 2;
    const top = WH + 0.003;

    // The plate: a steel cap the length of the wall, a brass edge along each side of it.
    parts.push({ g: box(L, 0.04, T), p: on(run, mid, 0, WH + 0.02), r: [0, yaw, 0], c: STEEL_DEEP });
    for (const o of [-1, 1]) parts.push({ g: box(L, 0.055, 0.045), p: on(run, mid, o * (T / 2 - 0.0225), WH + 0.0275), r: [0, yaw, 0], c: o < 0 ? BRASS : BRASS_DEEP });

    // Two rows of doors along the plate.
    const DOOR = 0.22;
    const count = Math.floor(L / DOOR);
    const step = L / count;
    const rowAt = [-0.095, 0.095];
    for (let k = 0; k < count; k++) {
      const s = from + (k + 0.5) * step;
      rowAt.forEach((o, row) => {
        const seed = run.id * 97 + k * 2 + row;
        const [x, , z] = on(run, s, o, 0);
        // The frame, the door in it, a keyhole and a handle.
        parts.push({ g: box(step - 0.012, 0.022, 0.17), p: [x, WH + 0.052, z], r: [0, yaw, 0], c: BRASS_DEEP });
        parts.push({ g: box(step - 0.04, 0.012, 0.14), p: [x, WH + 0.0625, z], r: [0, yaw, 0], c: tone(jit(seed, 5) > 0.62 ? '#8c97a4' : jit(seed, 6) > 0.4 ? BRASS : '#b08f40', seed, 0.1) });
        parts.push(disc(0.016, DARK, [x + 0.045 * run.tx, WH + 0.0695, z + 0.045 * run.tz], 8));
        parts.push({ g: box(0.05, 0.012, 0.012), p: [x - 0.035 * run.tx, WH + 0.0725, z - 0.035 * run.tz], r: [0, yaw, 0], c: STEEL_PALE });
      });
      // Here and there a cut gem has been left on a door.
      if (jit(run.id * 53 + k, 9) > 0.86) {
        const [x, , z] = on(run, s, rowAt[k % 2], 0);
        const hue = [RUBY, SAPPHIRE, EMERALD][Math.floor(jit(run.id * 11 + k, 4) * 3)];
        parts.push(gem(0.035, hue, [x, WH + 0.1, z], jit(k, 2) * 3));
      }
    }

    // Rivets: along the plate between the rows, one at every door.
    for (let k = 0; k <= count; k++) {
      const [x, , z] = on(run, from + k * step, 0, 0);
      parts.push({ g: cyl(0.014, 0.016, 0.02, 6), p: [x, WH + 0.045, z], c: STEEL_PALE });
    }
  }
  return parts;
}

/** The walls: one draw call. */
export function VaultWalls() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.45} metal={0.4} />;
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the wall under each far corner's piece: a steel pier, brass banded. Its top is at WH + 0.07. */
function pier(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: STEEL },
    { g: box(0.64, 0.07, 0.64), p: [0, 0.035, 0], c: BRASS_DEEP },
    { g: box(0.64, 0.06, 0.64), p: [0, WH * 0.55, 0], c: BRASS },
    { g: box(0.64, 0.07, 0.64), p: [0, WH - 0.035, 0], c: BRASS_DEEP },
    { g: box(0.7, 0.07, 0.7), p: [0, WH + 0.035, 0], c: STEEL_DEEP },
  ];
}

/** The gold bar stack on the left far corner: a pyramid of bars, four courses, on a steel plate. */
export function bulliontowerParts(): Part[] {
  const base = WH + 0.07;
  return [
    ...pier(),
    { g: box(0.58, 0.03, 0.58), p: [0, base + 0.015, 0], c: STEEL_PALE },
    ...stackParts(4, [0, base + 0.03, 0], 3),
    // A last bar laid across the top, a little askew.
    ...barParts([0, base + 0.03 + 4 * 0.075, 0], 0.25, tone(GOLD, 99, 0.1), 0.3, 0.13, 0.075),
  ];
}

/** The crown on the right far corner: a velvet cushion on a brass stand, a gold band with points and a gem on each. */
export function crownStandParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [
    ...pier(),
    { g: cyl(0.25, 0.27, 0.05, 18), p: [0, base + 0.025, 0], c: BRASS_DEEP },
    { g: cyl(0.22, 0.24, 0.1, 18), p: [0, base + 0.1, 0], c: VELVET },
    { g: cyl(0.2, 0.22, 0.03, 18), p: [0, base + 0.165, 0], c: VELVET_DEEP },
    { g: hoop(0.23, 0.014, 22, 5), p: [0, base + 0.075, 0], c: BRASS },
  ];
  const y = base + 0.18;
  parts.push({ g: hoop(0.145, 0.032, 20, 6), p: [0, y + 0.04, 0], c: GOLD });
  parts.push({ g: hoop(0.145, 0.02, 20, 5), p: [0, y + 0.01, 0], c: GOLD_DEEP });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    const x = Math.cos(a) * 0.145;
    const z = Math.sin(a) * 0.145;
    const tall = i % 2 ? 0.1 : 0.15;
    parts.push({ g: cone(0.03, tall, 4), p: [x, y + 0.07 + tall / 2, z], r: [0, a, 0], c: GOLD });
    parts.push(gem(0.024, [RUBY, SAPPHIRE, EMERALD][i % 3], [x, y + 0.075 + tall, z]));
  }
  // The band's own gems, and the arches of its top.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 8;
    parts.push(gem(0.03, [EMERALD, RUBY, SAPPHIRE, RUBY][i], [Math.cos(a) * 0.15, y + 0.04, Math.sin(a) * 0.15], a));
  }
  parts.push({ g: ball(0.03, 8, 6), p: [0, y + 0.19, 0], c: GOLD });
  return parts;
}

/** The far corners: the stack of gold bars on the left, the crown on the right. */
export function VaultCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <BarStack /> : <CrownStand />)}</group>;
}

function BarStack() {
  const geo = useBuilt(() => fuse(bulliontowerParts()));
  return <Fused geo={geo} rough={0.4} metal={0.5} />;
}

function CrownStand() {
  const geo = useBuilt(() => fuse(crownStandParts()));
  return <Fused geo={geo} rough={0.4} metal={0.5} />;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const SHELF_IN = 0.2;
const SHELF_FORE = 0.3;

/** A stack of gold coins on a round velvet mat, seen from above. */
export function coinTrayParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: VELVET_DEEP },
    { g: new THREE.RingGeometry(0.215, 0.24, 20, 1).rotateX(-PI / 2), p: [0, 0.028, 0], c: BRASS },
  ];
  // Three leaning towers of coins and one spilled one.
  const tower = (x: number, z: number, n: number, seed: number) => {
    for (let i = 0; i < n; i++) parts.push({ g: cyl(0.07, 0.07, 0.022, 14), p: [x + (jit(seed + i) - 0.5) * 0.01, 0.04 + i * 0.024, z + (jit(seed + i, 2) - 0.5) * 0.01], c: tone(GOLD, seed + i, 0.08) });
  };
  tower(-0.1, -0.06, 6, 1);
  tower(0.08, -0.1, 4, 20);
  tower(0.0, 0.1, 5, 40);
  parts.push({ g: cyl(0.07, 0.07, 0.022, 14), p: [0.16, 0.052, 0.08], r: [0.5, 0.3, 0], c: tone(GOLD, 77, 0.08) });
  return parts;
}

/** A big brass key lying on its ring on a velvet mat, seen from above. */
export function keyTrayParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: VELVET_DEEP },
    { g: new THREE.RingGeometry(0.215, 0.24, 20, 1).rotateX(-PI / 2), p: [0, 0.028, 0], c: BRASS },
    { g: hoop(0.07, 0.014, 16, 5), p: [-0.12, 0.05, 0.01], c: BRASS },
    { g: hoop(0.05, 0.02, 14, 5), p: [-0.05, 0.055, 0.01], c: BRASS_DEEP },
    { g: box(0.2, 0.026, 0.03), p: [0.07, 0.05, 0.01], c: BRASS },
  ];
  for (let i = 0; i < 3; i++) parts.push({ g: box(0.03, 0.026, 0.05 + (i % 2) * 0.03), p: [0.12 + i * 0.035, 0.05, 0.035 + (i % 2) * 0.012], c: BRASS });
  return parts;
}

export function VaultShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const dx = left ? SHELF_IN : -SHELF_IN;
  const geo = useBuilt(() => {
    const piece = fuse(left ? coinTrayParts() : keyTrayParts());
    piece.scale(0.9, 0.9, 0.9);
    piece.translate(dx, 1.3, SHELF_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, SHELF_FORE], 0.03, STEEL, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: STEEL },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.5} />;
}

/* ── what stands about it ─────────────────────────────────────────── */

/** A pallet of gold bars, stacked three courses high. */
export function goldBarsParts(seed: number): Part[] {
  return [...palletParts(0.7, 0.62), ...stackParts(3, [0, 0.064, 0], seed)];
}
export function GoldBars({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(goldBarsParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.4} metal={0.5} />;
}

/** Sacks of coins: fat burlap bags tied at the neck with cord, two and one, a few coins spilled. */
export function coinBagsParts(seed: number): Part[] {
  const parts: Part[] = [...palletParts(0.7, 0.6)];
  const sack = (x: number, y: number, z: number, k: number) => {
    parts.push({ g: ball(0.17, 10, 8), p: [x, y + 0.14, z], s: [1, 0.85, 1], c: tone(BURLAP, k, 0.1) });
    parts.push({ g: cyl(0.045, 0.07, 0.09, 8), p: [x, y + 0.3, z], c: tone(BURLAP, k + 1, 0.1) });
    parts.push({ g: hoop(0.052, 0.012, 10, 4), p: [x, y + 0.27, z], c: '#5b4528' });
    parts.push({ g: cone(0.05, 0.07, 6), p: [x + (k % 2 ? 0.02 : -0.02), y + 0.37, z], r: [0, 0, (k % 2 ? 0.4 : -0.4)], c: tone(BURLAP, k + 2, 0.1) });
  };
  sack(-0.18, 0.064, -0.1, seed);
  sack(0.18, 0.064, -0.1, seed + 3);
  sack(0.0, 0.064, 0.17, seed + 6);
  for (let i = 0; i < 4; i++) parts.push({ g: cyl(0.04, 0.04, 0.012, 10), p: [0.28 + i * 0.02, 0.06 + i * 0.001, 0.22 - i * 0.05], c: tone(GOLD, seed + i * 5, 0.08) });
  return parts;
}
export function CoinBags({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(coinBagsParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.8} metal={0.1} />;
}

/** A jewel case: a steel plinth with a velvet top and a cluster of gems, a brass rail round it. */
export function gemCaseParts(seed: number): Part[] {
  const parts: Part[] = [
    { g: box(0.6, 0.34, 0.6), p: [0, 0.17, 0], c: STEEL },
    { g: box(0.64, 0.04, 0.64), p: [0, 0.36, 0], c: BRASS_DEEP },
    { g: box(0.52, 0.03, 0.52), p: [0, 0.395, 0], c: VELVET },
  ];
  const hues = [RUBY, SAPPHIRE, EMERALD, '#6a4a9a', '#2f8a8f'];
  for (let i = 0; i < 6; i++) {
    const a = jit(seed + i, 1) * PI * 2;
    const r = i === 0 ? 0 : 0.13 + jit(seed + i, 2) * 0.07;
    parts.push(gem(0.05 + jit(seed + i, 3) * 0.03, hues[i % hues.length], [Math.cos(a) * r, 0.44, Math.sin(a) * r], a));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push({ g: cyl(0.014, 0.014, 0.09, 5), p: [x * 0.28, 0.45, z * 0.28], c: BRASS });
  parts.push({ g: box(0.58, 0.012, 0.012), p: [0, 0.495, 0.28], c: BRASS });
  parts.push({ g: box(0.58, 0.012, 0.012), p: [0, 0.495, -0.28], c: BRASS });
  return parts;
}
export function GemCase({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(gemCaseParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.4} metal={0.4} />;
}

/** A bank trolley: a steel deck on four small wheels, a brass push rail, a stack of bars on it. */
export function trolleyParts(loaded: boolean): Part[] {
  const parts: Part[] = [
    { g: box(0.78, 0.04, 0.46), p: [0, 0.14, 0], c: STEEL },
    { g: box(0.8, 0.02, 0.48), p: [0, 0.17, 0], c: BRASS_DEEP },
    { g: box(0.03, 0.34, 0.03), p: [-0.37, 0.36, 0.2], c: BRASS },
    { g: box(0.03, 0.34, 0.03), p: [-0.37, 0.36, -0.2], c: BRASS },
    { g: box(0.03, 0.03, 0.43), p: [-0.37, 0.53, 0], c: BRASS },
  ];
  for (const x of [-0.3, 0.3]) for (const z of [-0.2, 0.2]) parts.push({ g: cyl(0.07, 0.07, 0.05, 10), p: [x, 0.07, z], r: [PI / 2, 0, 0], c: DARK });
  if (loaded) parts.push(...stackParts(3, [0.05, 0.18, 0], 4).map((p) => ({ ...p, s: p.s })));
  return parts;
}
export function BankTrolley({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(trolleyParts(seed > 0)), [seed]);
  return <Fused geo={geo} rough={0.45} metal={0.45} />;
}
