import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, jit, Piece, PI, rod, tone, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part, V3 } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  The Gold Mine's own pieces (Frontier & Fortune, built 24 Dec 2026):
  timber walls of rough beams with a nugget of gold in the rock, a mine
  cart full of gold on one far corner and a heap of ore buckets on the
  other, a lantern and a pickaxe on the retreat's posts, and what
  stands about in the tunnel: a mine cart, an ore bucket, a pickaxe, a
  miner's lamp on a post and a cluster of amber crystals.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  cart is a box on four wheels heaped with gold, a pickaxe a cross.
*/

const TIMBER = '#7a5a36';
const TIMBER_DEEP = '#5a4026';
const ROCK = '#6a5848';
const ROCK_DEEP = '#4a3c30';
const GOLD = '#e0b030';
const GOLD_LIGHT = '#f6d870';
const IRON = '#4a4a52';
const AMBER = '#f0a838';

function nuggetParts(r: number, at: V3, c = GOLD): Part[] {
  return [
    { g: ball(r, 7, 5), p: [at[0], at[1] + r * 0.6, at[2]], s: [1.1, 0.8, 0.95], c },
    { g: ball(r * 0.55, 6, 5), p: [at[0] + r * 0.5, at[1] + r * 0.4, at[2] + r * 0.2], c: GOLD_LIGHT },
  ];
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: box(0.3, 0.12 + jit(k, 1) * 0.05, 0.46), p: s.at(0, WH + 0.06), r: [0, s.run.yaw + (jit(k, 2) - 0.5) * 0.1, 0], c: tone(jit(k, 3) > 0.5 ? ROCK : ROCK_DEEP, k, 0.1) });
    if (s.k % 4 === 1) parts.push({ g: box(0.06, 0.2, 0.06), p: s.at(0.17, WH + 0.1), c: TIMBER });
    if (s.k % 4 === 3) parts.push({ g: box(0.2, 0.05, 0.06), p: s.at(0.17, WH + 0.2), r: [0, s.run.yaw, 0], c: TIMBER_DEEP });
    if (s.k % 5 === 2) parts.push(...nuggetParts(0.04, s.at(-0.08, WH + 0.1)));
  }
  return parts;
}

export function MineWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.85} />;
}

function cartParts(heaped: boolean): Part[] {
  const parts: Part[] = [
    { g: box(0.6, 0.18, 0.4), p: [0, 0.2, 0], c: IRON },
    { g: box(0.64, 0.04, 0.44), p: [0, 0.3, 0], c: '#5a5a64' },
  ];
  for (const [x, z] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]]) parts.push({ g: cyl(0.07, 0.07, 0.04, 10), p: [x, 0.08, z * 1.2], r: [PI / 2, 0, 0], c: '#2a2a30' });
  if (heaped) {
    parts.push({ g: ball(0.3, 10, 6), p: [0, 0.3, 0], s: [1.1, 0.5, 0.75], c: GOLD });
    for (let k = 0; k < 7; k++) parts.push(...nuggetParts(0.05 + jit(k) * 0.03, [(jit(k, 2) - 0.5) * 0.45, 0.3, (jit(k, 3) - 0.5) * 0.28], k % 2 ? GOLD : GOLD_LIGHT));
  }
  return parts;
}

function bucketParts(seed: number): Part[] {
  return [
    { g: cyl(0.14, 0.11, 0.2, 10), p: [0, 0.1, 0], c: IRON },
    { g: cyl(0.12, 0.12, 0.02, 10), p: [0, 0.2, 0], c: ROCK_DEEP },
    ...nuggetParts(0.05, [0.03, 0.2, 0.02]),
    ...nuggetParts(0.04, [-0.04, 0.2, -0.03], GOLD_LIGHT),
    rod([0.12, 0.2, 0], [0, 0.34, 0], 0.01, '#8a8a92', 0.01, 4),
    rod([-0.12, 0.2, 0], [0, 0.34, 0], 0.01, '#8a8a92', 0.01, 4),
    ...(jit(seed) > 0.5 ? nuggetParts(0.05, [0.3, 0, 0.1]) : []),
  ];
}

function bucketsParts(): Part[] {
  return [
    ...bucketParts(0.9).map((p) => ({ ...p, p: [(p.p?.[0] ?? 0) - 0.15, p.p?.[1] ?? 0, p.p?.[2] ?? 0] as V3 })),
    ...bucketParts(0.1).map((p) => ({ ...p, p: [(p.p?.[0] ?? 0) + 0.2, p.p?.[1] ?? 0, (p.p?.[2] ?? 0) + 0.12] as V3 })),
  ];
}

/** The far corner pieces: the cart of gold on the left, the ore buckets on the right. */
export function MineCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? cartParts(true) : bucketsParts()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.55} metal={0.2} /></group>}</group>;
}

/** What is on the retreat's posts: a lantern on one, a pickaxe on the other. */
export function MineShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: '#5a4026' },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: IRON },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, TIMBER_DEEP, 0.03, 6),
    ];
    if (left) {
      parts.push({ g: cyl(0.09, 0.11, 0.1, 8), p: [dx, 1.37, 0.3], c: IRON });
      parts.push({ g: cyl(0.07, 0.07, 0.12, 8), p: [dx, 1.4, 0.3], c: '#ffd070' });
      parts.push({ g: cone(0.1, 0.07, 8), p: [dx, 1.49, 0.3], c: IRON });
    } else {
      parts.push({ g: cyl(0.02, 0.02, 0.44, 6), p: [dx, 1.34, 0.3], r: [0, 0.5, PI / 2], c: TIMBER });
      parts.push({ g: box(0.34, 0.04, 0.04), p: [dx - 0.02, 1.35, 0.3], r: [0, 0.5, 0], c: '#8a8a92' });
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.6} metal={0.2} />}</group>;
}

/* ── what stands about in the tunnel ──────────────────────────────── */

function cartPropParts(seed: number): Part[] {
  return cartParts(jit(seed) > 0.3);
}

function pickParts(): Part[] {
  return [
    { g: cyl(0.025, 0.025, 0.62, 6), p: [0, 0.07, 0], r: [0, 0, PI / 2], c: TIMBER },
    { g: box(0.05, 0.05, 0.4), p: [0.26, 0.09, 0], c: '#8a8a92' },
    { g: cone(0.03, 0.14, 5), p: [0.26, 0.09, 0.26], r: [PI / 2, 0, 0], c: '#8a8a92' },
    { g: cone(0.03, 0.14, 5), p: [0.26, 0.09, -0.26], r: [-PI / 2, 0, 0], c: '#8a8a92' },
  ];
}

function lampPostParts(): Part[] {
  return [
    { g: cyl(0.04, 0.05, 0.7, 6), p: [0, 0.35, 0], c: TIMBER },
    { g: box(0.2, 0.04, 0.04), p: [0.08, 0.66, 0], c: TIMBER_DEEP },
    { g: cyl(0.06, 0.07, 0.08, 8), p: [0.16, 0.58, 0], c: IRON },
    { g: cyl(0.05, 0.05, 0.1, 8), p: [0.16, 0.6, 0], c: '#ffd070' },
    { g: cone(0.07, 0.05, 8), p: [0.16, 0.68, 0], c: IRON },
    { g: cyl(0.12, 0.14, 0.04, 8), p: [0, 0.02, 0], c: ROCK_DEEP },
  ];
}

function crystalParts(seed: number): Part[] {
  const parts: Part[] = [{ g: ball(0.16, 8, 6), p: [0, 0.06, 0], s: [1.3, 0.5, 1], c: ROCK }];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * PI * 2 + jit(seed);
    const lean = 0.25 + jit(seed, k) * 0.3;
    parts.push({ g: cone(0.045, 0.3 + jit(seed, k + 4) * 0.2, 5), p: [Math.cos(a) * 0.09, 0.2, Math.sin(a) * 0.09], r: [Math.sin(a) * lean, 0, -Math.cos(a) * lean], c: tone(AMBER, k, 0.1) });
  }
  return parts;
}

export function MineCart({ seed }: { seed: number }) {
  return <Piece parts={() => cartPropParts(seed)} rotate={PI / 2 + (jit(seed) - 0.5) * 0.4} metal={0.2} rough={0.6} />;
}
export function OreBucket({ seed }: { seed: number }) {
  return <Piece parts={() => bucketParts(seed)} rotate={jit(seed) * 6} metal={0.2} rough={0.6} />;
}
export function PickAxe({ seed }: { seed: number }) {
  return <Piece parts={pickParts} rotate={jit(seed) * 6} rough={0.6} />;
}
export function MinerLamp({ seed }: { seed: number }) {
  return <Piece parts={lampPostParts} rotate={jit(seed) * 6} rough={0.7} />;
}
export function AmberCluster({ seed }: { seed: number }) {
  return <Piece parts={() => crystalParts(seed)} rotate={jit(seed) * 6} rough={0.3} />;
}
