import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, jit, Piece, PI, rod, tone, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part, V3 } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  The Haunted Manor's own pieces (Harvest & Haunt, built 24 Dec 2026),
  the friendly kind: purple stone walls with a candle on them here and
  there, a bubbling cauldron on one far corner and a stack of books with
  a candle on the other, a candle and a little bat on the retreat's
  posts, and what stands about in the hall: a candelabra, a stack of
  books, a cauldron, a jack-o'-lantern and a bat figure.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  candle is a pale ring with a bright flame, a bat two wings and ears.
*/

const STONE = '#6a5a82';
const STONE_DEEP = '#52446a';
const CANDLE = '#f4ecd8';
const FLAME = '#ffcf5a';
const IRON = '#3a3446';
const PURPLE = '#8a5ac0';
const SLIME = '#7ad84a';

function candleParts(at: V3, h: number): Part[] {
  return [
    { g: cyl(0.035, 0.04, h, 8), p: [at[0], at[1] + h / 2, at[2]], c: CANDLE },
    { g: cone(0.025, 0.06, 6), p: [at[0], at[1] + h + 0.03, at[2]], c: FLAME },
  ];
}

function batParts(r: number, at: V3, c = PURPLE): Part[] {
  return [
    { g: ball(r * 0.5, 8, 6), p: [at[0], at[1] + r * 0.4, at[2]], s: [1, 0.9, 1.1], c },
    { g: ball(r, 8, 5), p: [at[0] + r * 0.9, at[1] + r * 0.3, at[2]], s: [0.9, 0.15, 0.6], r: [0, 0.3, 0], c },
    { g: ball(r, 8, 5), p: [at[0] - r * 0.9, at[1] + r * 0.3, at[2]], s: [0.9, 0.15, 0.6], r: [0, -0.3, 0], c },
    { g: cone(r * 0.14, r * 0.3, 4), p: [at[0] + r * 0.2, at[1] + r * 0.9, at[2]], c },
    { g: cone(r * 0.14, r * 0.3, 4), p: [at[0] - r * 0.2, at[1] + r * 0.9, at[2]], c },
    { g: ball(r * 0.1, 5, 4), p: [at[0] + r * 0.2, at[1] + r * 0.6, at[2] + r * 0.4], c: '#ffe066' },
    { g: ball(r * 0.1, 5, 4), p: [at[0] - r * 0.2, at[1] + r * 0.6, at[2] + r * 0.4], c: '#ffe066' },
  ];
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: box(0.3, 0.11 + jit(k, 1) * 0.04, 0.46), p: s.at(0, WH + 0.055), r: [0, s.run.yaw + (jit(k, 2) - 0.5) * 0.08, 0], c: tone(jit(k, 3) > 0.5 ? STONE : STONE_DEEP, k, 0.08) });
    if (s.k % 5 === 0) parts.push(...candleParts(s.at(0.05, WH + 0.1), 0.1 + jit(k, 5) * 0.05));
    if (s.k % 7 === 4) parts.push({ g: ball(0.05, 6, 5), p: s.at(-0.08, WH + 0.13), s: [1, 0.8, 1], c: '#f0b04a' });
  }
  return parts;
}

export function ManorWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.8} />;
}

function cauldronParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.34, 14, 8), p: [0, 0.26, 0], s: [1, 0.8, 1], c: IRON },
    { g: cyl(0.3, 0.3, 0.03, 16), p: [0, 0.44, 0], c: SLIME },
  ];
  for (const [x, z, r] of [[0.1, 0.05, 0.05], [-0.1, -0.06, 0.04], [0.02, -0.12, 0.035]]) parts.push({ g: ball(r, 6, 5), p: [x, 0.47, z], c: '#b8f08a' });
  for (const a of [0.8, 2.4, 4.0]) parts.push({ g: cyl(0.03, 0.03, 0.12, 6), p: [Math.cos(a) * 0.22, 0.04, Math.sin(a) * 0.22], c: IRON });
  return parts;
}

function booksCandleParts(): Part[] {
  return [
    { g: box(0.5, 0.1, 0.36), p: [0, 0.05, 0], r: [0, 0.2, 0], c: '#8a3a4a' },
    { g: box(0.44, 0.09, 0.32), p: [0.02, 0.145, 0], r: [0, -0.15, 0], c: '#3a5a8a' },
    { g: box(0.38, 0.08, 0.28), p: [0, 0.23, 0], r: [0, 0.35, 0], c: '#3a7a5a' },
    ...candleParts([0.0, 0.27, 0.0], 0.16),
  ];
}

/** The far corner pieces: the cauldron on the left, the books and candle on the right. */
export function ManorCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? cauldronParts() : booksCandleParts()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.6} /></group>}</group>;
}

/** What is on the retreat's posts: a candle on one, a little bat on the other. */
export function ManorShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: '#4a3a62' },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: IRON },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, IRON, 0.03, 6),
    ];
    if (left) parts.push(...candleParts([dx, 1.326, 0.3], 0.2));
    else parts.push(...batParts(0.14, [dx, 1.326, 0.3]));
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.6} />}</group>;
}

/* ── what stands about in the hall ────────────────────────────────── */

function candelabraParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.12, 0.14, 0.04, 10), p: [0, 0.02, 0], c: IRON },
    { g: cyl(0.025, 0.025, 0.5, 6), p: [0, 0.27, 0], c: IRON },
    { g: box(0.5, 0.03, 0.03), p: [0, 0.5, 0], c: IRON },
  ];
  for (const x of [-0.24, 0, 0.24]) parts.push(...candleParts([x, 0.52, 0], 0.13));
  return parts;
}

function bookStackParts(seed: number): Part[] {
  const cols = ['#8a3a4a', '#3a5a8a', '#3a7a5a', '#8a6a3a'];
  const parts: Part[] = [];
  for (let k = 0; k < 4; k++) parts.push({ g: box(0.42 - k * 0.03, 0.08, 0.3 - k * 0.02), p: [(jit(seed, k) - 0.5) * 0.06, 0.04 + k * 0.08, 0], r: [0, (jit(seed, k + 5) - 0.5) * 0.7, 0], c: cols[(k + Math.floor(jit(seed) * 4)) % 4] });
  return parts;
}

function jackParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.2, 12, 8), p: [0, 0.18, 0], s: [1, 0.85, 1], c: '#e8872a' },
    { g: cyl(0.03, 0.04, 0.1, 6), p: [0, 0.38, 0], c: '#5a7a3a' },
    { g: ball(0.045, 6, 5), p: [-0.07, 0.22, 0.17], s: [1, 1, 0.5], c: FLAME },
    { g: ball(0.045, 6, 5), p: [0.07, 0.22, 0.17], s: [1, 1, 0.5], c: FLAME },
    { g: box(0.16, 0.04, 0.04), p: [0, 0.12, 0.18], c: FLAME },
  ];
  return parts;
}

export function Candelabra({ seed }: { seed: number }) {
  return <Piece parts={candelabraParts} rotate={(jit(seed) - 0.5) * 0.8} />;
}
export function BookStack({ seed }: { seed: number }) {
  return <Piece parts={() => bookStackParts(seed)} rotate={jit(seed) * 6} />;
}
export function ManorCauldron({ seed }: { seed: number }) {
  return <Piece parts={cauldronParts} rotate={jit(seed) * 6} />;
}
export function JackLantern({ seed }: { seed: number }) {
  return <Piece parts={jackParts} rotate={(jit(seed) - 0.5) * 1.0} />;
}
export function BatFigure({ seed }: { seed: number }) {
  return <Piece parts={() => batParts(0.22, [0, 0, 0])} rotate={(jit(seed) - 0.5) * 1.0} />;
}
