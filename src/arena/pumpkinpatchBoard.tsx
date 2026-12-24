import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, jit, Piece, PI, rod, tone, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part, V3 } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  The Pumpkin Patch's own pieces (Harvest & Haunt, built 24 Dec 2026):
  a split-rail fence with a small pumpkin or an ear of corn on the
  posts, a giant pumpkin on one far corner and a barrow of pumpkins on
  the other, a pumpkin and a leaf on the retreat's posts, and what
  stands about in the field: a big pumpkin, a corn stalk, a hay bale, a
  scarecrow and a squash vine.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  pumpkin is a ribbed orange ball with a green stem and a curl.
*/

const WOOD = '#8a5a34';
const WOOD_DEEP = '#6a4326';
const ORANGE = '#e8872a';
const ORANGE_DEEP = '#c8661e';
const STEM = '#5a7a3a';
const CORN = '#e0bc4a';
const HUSK = '#8aa04a';
const HAY = '#d9b24a';

/** A pumpkin: a squashed ball, ribs, a stem and a curl of vine. */
function pumpkinParts(r: number, at: V3, c = ORANGE, spin = 0): Part[] {
  const parts: Part[] = [{ g: ball(r, 12, 8), p: [at[0], at[1] + r * 0.7, at[2]], s: [1, 0.78, 1], c }];
  for (let k = 0; k < 4; k++) {
    const a = spin + (k / 4) * PI;
    parts.push({ g: ball(r * 0.98, 12, 8), p: [at[0], at[1] + r * 0.7, at[2]], s: [0.5, 0.78, 1], r: [0, a, 0], c: tone(c, k, 0.06) });
  }
  parts.push({ g: cyl(r * 0.12, r * 0.16, r * 0.4, 6), p: [at[0], at[1] + r * 1.32, at[2]], c: STEM });
  parts.push({ g: ball(r * 0.1, 6, 5), p: [at[0] + r * 0.22, at[1] + r * 1.4, at[2]], c: STEM });
  return parts;
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: box(0.3, 0.1, 0.1), p: s.at(0.0, WH + 0.05), r: [0, s.run.yaw, 0], c: tone(jit(k, 1) > 0.5 ? WOOD : WOOD_DEEP, k, 0.1) });
    parts.push({ g: box(0.3, 0.07, 0.07), p: s.at(0.14, WH + 0.13), r: [0, s.run.yaw, 0], c: WOOD });
    if (s.k % 4 === 0) parts.push(...pumpkinParts(0.075, s.at(-0.1, WH + 0.1), jit(k, 4) > 0.5 ? ORANGE : ORANGE_DEEP, jit(k, 5) * 3));
    if (s.k % 6 === 3) parts.push({ g: cone(0.04, 0.2, 6), p: s.at(0.0, WH + 0.2), c: CORN });
  }
  return parts;
}

export function PumpkinWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.85} />;
}

function barrowParts(): Part[] {
  return [
    { g: box(0.7, 0.14, 0.4), p: [0, 0.2, 0], c: '#4a6a4a' },
    { g: box(0.7, 0.14, 0.04), p: [0, 0.3, 0.2], c: '#3a5a3a' },
    { g: box(0.7, 0.14, 0.04), p: [0, 0.3, -0.2], c: '#3a5a3a' },
    { g: cyl(0.12, 0.12, 0.06, 12), p: [0.38, 0.12, 0], r: [PI / 2, 0, 0], c: '#2a2a2a' },
    ...pumpkinParts(0.13, [-0.15, 0.2, 0.0], ORANGE),
    ...pumpkinParts(0.1, [0.15, 0.2, 0.07], ORANGE_DEEP, 1),
    ...pumpkinParts(0.09, [0.12, 0.2, -0.1], '#f0e0b8', 2),
    rod([-0.4, 0.22, -0.18], [-0.75, 0.14, -0.22], 0.03, WOOD, 0.03, 5),
    rod([-0.4, 0.22, 0.18], [-0.75, 0.14, 0.22], 0.03, WOOD, 0.03, 5),
  ];
}

/** The far corner pieces: the giant pumpkin on the left, the barrow of pumpkins on the right. */
export function PumpkinCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? pumpkinParts(0.4, [0, 0, 0], ORANGE) : barrowParts()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.7} /></group>}</group>;
}

/** What is on the retreat's posts: a pumpkin on one, a fall leaf on the other. */
export function PumpkinShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: '#d8b070' },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: WOOD },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, WOOD_DEEP, 0.03, 6),
    ];
    if (left) parts.push(...pumpkinParts(0.17, [dx, 1.326, 0.3], ORANGE));
    else {
      parts.push({ g: ball(0.2, 8, 6), p: [dx, 1.34, 0.3], s: [1, 0.12, 0.6], r: [0, 0.4, 0], c: '#c8381e' });
      parts.push({ g: ball(0.14, 8, 6), p: [dx + 0.08, 1.35, 0.34], s: [1, 0.12, 0.6], r: [0, -0.6, 0], c: '#e8a02a' });
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.7} />}</group>;
}

/* ── what stands about in the field ───────────────────────────────── */

function bigPumpkinParts(seed: number): Part[] {
  return [...pumpkinParts(0.26, [0, 0, 0], jit(seed) > 0.4 ? ORANGE : ORANGE_DEEP, jit(seed, 2) * 3), ...pumpkinParts(0.12, [0.3, 0, 0.1], '#f0e0b8', 1)];
}

function cornParts(seed: number): Part[] {
  const parts: Part[] = [{ g: cyl(0.025, 0.035, 0.8, 6), p: [0, 0.4, 0], c: HUSK }];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * PI * 2 + jit(seed);
    parts.push(rod([0, 0.3 + k * 0.12, 0], [Math.cos(a) * 0.28, 0.5 + k * 0.1, Math.sin(a) * 0.28], 0.02, tone(HUSK, k, 0.1), 0.005, 4));
  }
  parts.push({ g: cyl(0.04, 0.04, 0.2, 7), p: [0.06, 0.5, 0], r: [0, 0, 0.2], c: CORN });
  return parts;
}

function baleParts(): Part[] {
  return [
    { g: box(0.56, 0.3, 0.34), p: [0, 0.15, 0], c: HAY },
    { g: box(0.58, 0.03, 0.36), p: [0, 0.08, 0], c: '#8a6a2a' },
    { g: box(0.58, 0.03, 0.36), p: [0, 0.22, 0], c: '#8a6a2a' },
    { g: box(0.5, 0.04, 0.3), p: [0.02, 0.32, 0], c: tone(HAY, 3, 0.1) },
  ];
}

function scarecrowParts(): Part[] {
  return [
    { g: cyl(0.03, 0.03, 0.9, 6), p: [0, 0.45, 0], c: WOOD },
    { g: cyl(0.025, 0.025, 0.6, 6), p: [0, 0.65, 0], r: [0, 0, PI / 2], c: WOOD },
    { g: box(0.22, 0.28, 0.12), p: [0, 0.58, 0], c: '#b5446e' },
    { g: ball(0.1, 8, 6), p: [0, 0.88, 0], c: HAY },
    { g: cone(0.12, 0.16, 8), p: [0, 1.02, 0], c: '#4a3a52' },
    { g: cyl(0.2, 0.2, 0.02, 12), p: [0, 0.95, 0], c: '#4a3a52' },
    { g: ball(0.05, 6, 5), p: [0.34, 0.65, 0], c: HAY },
    { g: ball(0.05, 6, 5), p: [-0.34, 0.65, 0], c: HAY },
  ];
}

function vineParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * PI * 2 + jit(seed);
    parts.push(rod([0, 0.03, 0], [Math.cos(a) * 0.5, 0.03, Math.sin(a) * 0.5], 0.014, STEM, 0.014, 4));
    parts.push({ g: ball(0.1, 6, 5), p: [Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3], s: [1, 0.2, 0.8], r: [0, -a, 0], c: tone('#4a8a3a', k, 0.1) });
  }
  parts.push(...pumpkinParts(0.09, [0.1, 0, 0.05], '#9ac060'));
  return parts;
}

export function BigPumpkin({ seed }: { seed: number }) {
  return <Piece parts={() => bigPumpkinParts(seed)} rotate={jit(seed) * 6} />;
}
export function CornStalk({ seed }: { seed: number }) {
  return <Piece parts={() => cornParts(seed)} rotate={jit(seed) * 6} />;
}
export function FieldHayBale({ seed }: { seed: number }) {
  return <Piece parts={baleParts} rotate={PI / 2 + (jit(seed) - 0.5) * 0.4} />;
}
export function FieldScarecrow({ seed }: { seed: number }) {
  return <Piece parts={scarecrowParts} rotate={(jit(seed) - 0.5) * 0.6} />;
}
export function SquashVine({ seed }: { seed: number }) {
  return <Piece parts={() => vineParts(seed)} rotate={jit(seed) * 6} />;
}
