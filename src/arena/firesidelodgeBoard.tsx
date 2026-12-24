import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, jit, Piece, PI, rod, tone, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part, V3 } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  The Fireside Lodge's own pieces (Fireside & Flurry, built 24 Dec
  2026): log walls with a string of little lights, a stone fireplace
  with a fire in it on one far corner and an armchair with a blanket on
  the other, a mug of cocoa and a woolly mitten on the retreat's posts,
  and what stands about in the room: an armchair, a rack of firewood, a
  mug of cocoa, a lamp and a folded blanket.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  mug is a ring with a brown top, a log a round end.
*/

const LOG = '#8a5a34';
const LOG_DEEP = '#6a4326';
const LOG_END = '#d8b27a';
const STONE = '#8a8078';
const STONE_DEEP = '#6a625a';
const FLAME = '#ffb040';
const FLAME_HOT = '#ffe070';
const RED = '#b04a3a';
const CREAM = '#e8dcc8';
const LIGHT = '#ffd98a';

function logParts(at: V3, len: number, r: number, spin: number): Part[] {
  return [
    { g: cyl(r, r, len, 8), p: at, r: [0, spin, PI / 2], c: LOG },
    { g: cyl(r * 0.8, r * 0.8, 0.01, 8), p: [at[0] + Math.cos(spin) * len * 0.5, at[1], at[2] - Math.sin(spin) * len * 0.5], r: [0, spin, PI / 2], c: LOG_END },
  ];
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: cyl(0.07, 0.07, 0.34, 8), p: s.at(0, WH + 0.07), r: [PI / 2, s.run.yaw, 0], c: tone(jit(k, 1) > 0.5 ? LOG : LOG_DEEP, k, 0.1) });
    parts.push({ g: cyl(0.06, 0.06, 0.34, 8), p: s.at(0.1, WH + 0.17), r: [PI / 2, s.run.yaw, 0], c: tone(LOG_DEEP, k + 3, 0.1) });
    if (s.k % 3 === 0) parts.push({ g: ball(0.03, 6, 5), p: s.at(0.04, WH + 0.25), c: LIGHT });
  }
  return parts;
}

export function LodgeWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.85} />;
}

function fireplaceParts(): Part[] {
  const parts: Part[] = [
    { g: box(0.8, 0.5, 0.36), p: [0, 0.25, 0], c: STONE },
    { g: box(0.9, 0.06, 0.42), p: [0, 0.53, 0], c: STONE_DEEP },
    { g: box(0.5, 0.3, 0.06), p: [0, 0.18, 0.2], c: '#2a2220' },
    { g: cone(0.1, 0.24, 6), p: [0, 0.2, 0.22], c: FLAME },
    { g: cone(0.06, 0.16, 6), p: [0.1, 0.17, 0.22], c: FLAME_HOT },
    { g: cone(0.06, 0.18, 6), p: [-0.1, 0.18, 0.22], c: FLAME_HOT },
  ];
  for (let k = 0; k < 6; k++) parts.push({ g: box(0.15, 0.1, 0.11), p: [-0.3 + (k % 3) * 0.3, 0.08 + Math.floor(k / 3) * 0.2, -0.19], c: tone(STONE_DEEP, k, 0.1) });
  return parts;
}

function armchairParts(): Part[] {
  return [
    { g: box(0.5, 0.14, 0.46), p: [0, 0.14, 0], c: RED },
    { g: box(0.5, 0.3, 0.1), p: [0, 0.3, -0.19], c: RED },
    { g: box(0.1, 0.22, 0.46), p: [-0.25, 0.22, 0], c: tone(RED, 2, 0.08) },
    { g: box(0.1, 0.22, 0.46), p: [0.25, 0.22, 0], c: tone(RED, 3, 0.08) },
    { g: box(0.36, 0.05, 0.3), p: [0, 0.24, 0.02], c: '#d8a860' },
    { g: box(0.4, 0.04, 0.18), p: [0.05, 0.3, 0.1], r: [0, 0.4, 0], c: '#5a7a8a' },
    { g: cyl(0.03, 0.03, 0.08, 6), p: [-0.2, 0.04, -0.18], c: LOG_DEEP },
    { g: cyl(0.03, 0.03, 0.08, 6), p: [0.2, 0.04, -0.18], c: LOG_DEEP },
    { g: cyl(0.03, 0.03, 0.08, 6), p: [-0.2, 0.04, 0.18], c: LOG_DEEP },
    { g: cyl(0.03, 0.03, 0.08, 6), p: [0.2, 0.04, 0.18], c: LOG_DEEP },
  ];
}

/** The far corner pieces: the fireplace on the left, the armchair and blanket on the right. */
export function LodgeCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? fireplaceParts() : armchairParts()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.75} /></group>}</group>;
}

function mugParts(c = CREAM): Part[] {
  return [
    { g: cyl(0.09, 0.08, 0.12, 12), p: [0, 0.06, 0], c },
    { g: cyl(0.08, 0.08, 0.01, 12), p: [0, 0.122, 0], c: '#5a3420' },
    { g: ball(0.025, 6, 5), p: [0.03, 0.135, 0.02], c: '#fff4e4' },
    { g: ball(0.025, 6, 5), p: [-0.03, 0.135, -0.02], c: '#fff4e4' },
    { g: box(0.03, 0.08, 0.02), p: [0.115, 0.06, 0], c },
  ];
}

/** What is on the retreat's posts: a mug of cocoa on one, a woolly mitten on the other. */
export function LodgeShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: '#a87a4a' },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: LOG },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, LOG_DEEP, 0.03, 6),
    ];
    if (left) parts.push(...mugParts().map((p) => ({ ...p, p: [(p.p?.[0] ?? 0) + dx, (p.p?.[1] ?? 0) + 1.326, (p.p?.[2] ?? 0) + 0.3] as V3 })));
    else {
      parts.push({ g: ball(0.1, 8, 6), p: [dx, 1.37, 0.3], s: [1, 1.3, 0.8], c: RED });
      parts.push({ g: ball(0.045, 6, 5), p: [dx - 0.1, 1.36, 0.3], c: RED });
      parts.push({ g: cyl(0.1, 0.1, 0.06, 8), p: [dx, 1.3, 0.3], c: CREAM });
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.7} />}</group>;
}

/* ── what stands about in the room ────────────────────────────────── */

function rackParts(): Part[] {
  const parts: Part[] = [
    { g: box(0.06, 0.34, 0.06), p: [-0.3, 0.17, 0], c: LOG_DEEP },
    { g: box(0.06, 0.34, 0.06), p: [0.3, 0.17, 0], c: LOG_DEEP },
    { g: box(0.66, 0.04, 0.06), p: [0, 0.02, 0], c: LOG_DEEP },
  ];
  for (let k = 0; k < 7; k++) parts.push(...logParts([-0.24 + (k % 4) * 0.16, 0.07 + Math.floor(k / 4) * 0.13, 0], 0.16, 0.06, PI / 2));
  return parts;
}

function lampParts(): Part[] {
  return [
    { g: cyl(0.1, 0.12, 0.04, 10), p: [0, 0.02, 0], c: LOG_DEEP },
    { g: cyl(0.02, 0.02, 0.4, 6), p: [0, 0.22, 0], c: LOG },
    { g: cyl(0.1, 0.15, 0.16, 10), p: [0, 0.48, 0], c: '#ffd98a' },
    { g: cyl(0.1, 0.1, 0.02, 10), p: [0, 0.57, 0], c: LOG_DEEP },
  ];
}

function blanketParts(seed: number): Part[] {
  const cols = ['#b04a3a', '#5a7a8a', '#d8a860', '#6a8a5a'];
  const parts: Part[] = [];
  for (let k = 0; k < 3; k++) parts.push({ g: box(0.5 - k * 0.04, 0.06, 0.36 - k * 0.03), p: [(jit(seed, k) - 0.5) * 0.04, 0.03 + k * 0.06, 0], r: [0, (jit(seed, k + 4) - 0.5) * 0.3, 0], c: cols[(k + Math.floor(jit(seed) * 4)) % 4] });
  parts.push({ g: box(0.5, 0.012, 0.04), p: [0, 0.2, 0], c: CREAM });
  return parts;
}

export function CosyArmchair({ seed }: { seed: number }) {
  return <Piece parts={armchairParts} rotate={(jit(seed) - 0.5) * 0.6} />;
}
export function FirewoodRack({ seed }: { seed: number }) {
  return <Piece parts={rackParts} rotate={PI / 2 + (jit(seed) - 0.5) * 0.3} />;
}
export function CocoaMug({ seed }: { seed: number }) {
  return <Piece parts={() => mugParts(jit(seed) > 0.5 ? CREAM : '#a0b8c8')} rotate={jit(seed) * 6} />;
}
export function LodgeLamp({ seed }: { seed: number }) {
  return <Piece parts={lampParts} rotate={jit(seed) * 6} lit={false} />;
}
export function WoolBlanket({ seed }: { seed: number }) {
  return <Piece parts={() => blanketParts(seed)} rotate={jit(seed) * 6} />;
}
