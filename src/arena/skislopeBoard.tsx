import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, jit, Piece, PI, rod, tone, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  The Ski Slope's own pieces (Fireside & Flurry, built 24 Dec 2026):
  a safety fence of orange netting on poles with a bright flag now and
  then, a pine tree under snow on one far corner and a red sled on the
  other, a ski and a pair of goggles on the retreat's posts, and what
  stands about on the mountain: a pair of skis stuck in the snow, a
  snowy pine, a slalom flag, a sled and a drift.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  pine is rings of green under white, a ski a long thin bar.
*/

const POLE = '#d8d8e0';
const NET = '#f07a2a';
const PINE = '#3f7a4a';
const PINE_DEEP = '#2f6a3a';
const SNOW = '#f4f8ff';
const SNOW_SHADE = '#c8d8ec';
const SLED = '#d84a3a';
const WOOD = '#8a5a34';

function pineParts(h: number, r: number, snow = true): Part[] {
  const parts: Part[] = [{ g: cyl(r * 0.12, r * 0.15, h * 0.2, 6), p: [0, h * 0.1, 0], c: WOOD }];
  for (let k = 0; k < 4; k++) {
    const t = k / 4;
    const rr = r * (1 - t * 0.7);
    parts.push({ g: cone(rr, h * 0.34, 8), p: [0, h * 0.28 + t * h * 0.6, 0], c: k % 2 ? PINE : PINE_DEEP });
    if (snow) parts.push({ g: cone(rr * 0.78, h * 0.2, 8), p: [0, h * 0.36 + t * h * 0.6, 0], c: SNOW });
  }
  return parts;
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: box(0.3, 0.08, 0.2), p: s.at(0, WH + 0.04), r: [0, s.run.yaw, 0], c: tone(SNOW, k, 0.04) });
    parts.push({ g: box(0.3, 0.16, 0.012), p: s.at(0.05, WH + 0.16), r: [0, s.run.yaw, 0], c: NET });
    if (s.k % 4 === 0) {
      parts.push({ g: cyl(0.015, 0.015, 0.3, 6), p: s.at(0.0, WH + 0.15), c: POLE });
      if (s.k % 8 === 0) parts.push({ g: box(0.1, 0.07, 0.01), p: s.at(0.05, WH + 0.3), r: [0, s.run.yaw, 0], c: k % 2 ? '#3a8ad8' : '#d84a3a' });
    }
  }
  return parts;
}

export function SlopeWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.7} />;
}

function sledParts(): Part[] {
  return [
    { g: box(0.62, 0.05, 0.3), p: [0, 0.1, 0], c: SLED },
    { g: box(0.64, 0.02, 0.05), p: [0, 0.03, 0.14], c: '#8a8a92' },
    { g: box(0.64, 0.02, 0.05), p: [0, 0.03, -0.14], c: '#8a8a92' },
    { g: box(0.03, 0.08, 0.03), p: [-0.2, 0.06, 0.14], c: '#8a8a92' },
    { g: box(0.03, 0.08, 0.03), p: [0.2, 0.06, 0.14], c: '#8a8a92' },
    { g: box(0.03, 0.08, 0.03), p: [-0.2, 0.06, -0.14], c: '#8a8a92' },
    { g: box(0.03, 0.08, 0.03), p: [0.2, 0.06, -0.14], c: '#8a8a92' },
    rod([0.3, 0.1, 0.1], [0.62, 0.08, 0.0], 0.012, '#c8b078', 0.012, 4),
    rod([0.3, 0.1, -0.1], [0.62, 0.08, 0.0], 0.012, '#c8b078', 0.012, 4),
  ];
}

/** The far corner pieces: a snowy pine on the left, a red sled on the right. */
export function SlopeCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? pineParts(0.9, 0.34) : sledParts()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.6} /></group>}</group>;
}

/** What is on the retreat's posts: a ski on one, a pair of goggles on the other. */
export function SlopeShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: '#dfe8f4' },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: '#8a8a92' },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, '#6a6a74', 0.03, 6),
    ];
    if (left) {
      parts.push({ g: box(0.44, 0.02, 0.06), p: [dx, 1.335, 0.3], r: [0, 0.4, 0], c: '#3a8ad8' });
      parts.push({ g: cone(0.03, 0.08, 4), p: [dx + 0.24, 1.34, 0.3 - 0.1], r: [0, 0, -PI / 2], c: '#3a8ad8' });
      parts.push({ g: box(0.1, 0.03, 0.07), p: [dx, 1.355, 0.3], r: [0, 0.4, 0], c: '#2a2a34' });
    } else {
      parts.push({ g: cyl(0.07, 0.07, 0.02, 12), p: [dx - 0.07, 1.335, 0.3], c: '#7ac0e8' });
      parts.push({ g: cyl(0.07, 0.07, 0.02, 12), p: [dx + 0.07, 1.335, 0.3], c: '#7ac0e8' });
      parts.push({ g: box(0.3, 0.015, 0.03), p: [dx, 1.33, 0.3], c: '#d84a3a' });
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.5} />}</group>;
}

/* ── what stands about on the mountain ────────────────────────────── */

function skisParts(seed: number): Part[] {
  const cols = ['#3a8ad8', '#d84a3a', '#f0a030', '#3aa860'];
  const c = cols[Math.floor(jit(seed) * 4)];
  const parts: Part[] = [{ g: cyl(0.11, 0.14, 0.04, 8), p: [0, 0.02, 0], c: SNOW }];
  for (const x of [-0.04, 0.04]) {
    parts.push({ g: box(0.035, 0.62, 0.012), p: [x, 0.33, 0], r: [0.0, 0, (x > 0 ? 1 : -1) * 0.04], c });
    parts.push({ g: box(0.04, 0.05, 0.02), p: [x, 0.3, 0.012], c: '#2a2a34' });
  }
  return parts;
}

function flagParts(seed: number): Part[] {
  return [
    { g: cyl(0.015, 0.015, 0.6, 6), p: [0, 0.3, 0], c: POLE },
    { g: box(0.2, 0.12, 0.008), p: [0.1, 0.54, 0], c: jit(seed) > 0.5 ? '#3a8ad8' : '#d84a3a' },
    { g: cyl(0.08, 0.1, 0.04, 8), p: [0, 0.02, 0], c: SNOW },
  ];
}

function driftParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (let k = 0; k < 4; k++) parts.push({ g: ball(0.2 - k * 0.03, 10, 6), p: [(jit(seed, k) - 0.5) * 0.4, 0.04, (jit(seed, k + 4) - 0.5) * 0.3], s: [1.4, 0.45, 1], c: k % 2 ? SNOW : SNOW_SHADE });
  return parts;
}

export function SkiPair({ seed }: { seed: number }) {
  return <Piece parts={() => skisParts(seed)} rotate={jit(seed) * 6} />;
}
export function SnowPine({ seed }: { seed: number }) {
  return <Piece parts={() => pineParts(0.6 + jit(seed) * 0.2, 0.22)} rotate={jit(seed) * 6} />;
}
export function SlopeFlag({ seed }: { seed: number }) {
  return <Piece parts={() => flagParts(seed)} rotate={jit(seed) * 6} />;
}
export function SledProp({ seed }: { seed: number }) {
  return <Piece parts={sledParts} rotate={PI / 2 + (jit(seed) - 0.5) * 0.5} />;
}
export function SnowDrift({ seed }: { seed: number }) {
  return <Piece parts={() => driftParts(seed)} rotate={jit(seed) * 6} />;
}
