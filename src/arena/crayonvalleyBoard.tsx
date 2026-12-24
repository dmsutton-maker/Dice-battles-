import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, jit, Piece, PI, rod, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part, V3 } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  Crayon Valley's own pieces (Tick & Doodle, built 24 Dec 2026): a
  fence of crayons standing on the paper, an open box of crayons on one
  far corner and a pot of paint on the other, a pencil and a rubber on
  the retreat's posts, and what stands about on the page: a crayon lying
  down, a paint pot, a scribbled tree, a paper house, a paper star.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  crayon is a coloured bar with a pointed end, a tree a green scribble
  on a brown stick.
*/

const CRAYONS = ['#e0524a', '#f0a030', '#f2d64a', '#58b858', '#4a8ad8', '#9a62c8', '#e87aaa', '#8a5a34'];
const PAPER = '#f4ecd6';
const PAPER_DEEP = '#d9cba4';
const WOOD = '#c89a5a';
const RUBBER = '#f0a0b4';

/** A crayon standing up: a stick, a pointed end and a paper band. */
function crayonUp(at: V3, c: string, h: number): Part[] {
  return [
    { g: cyl(0.07, 0.07, h, 8), p: [at[0], at[1] + h / 2, at[2]], c },
    { g: cone(0.07, 0.1, 8), p: [at[0], at[1] + h + 0.05, at[2]], c },
    { g: cyl(0.074, 0.074, 0.06, 8), p: [at[0], at[1] + h * 0.55, at[2]], c: PAPER },
  ];
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: box(0.3, 0.06, 0.46), p: s.at(0, WH + 0.03), r: [0, s.run.yaw, 0], c: jit(k, 2) > 0.5 ? PAPER : PAPER_DEEP });
    const c = CRAYONS[Math.floor(jit(k, 3) * CRAYONS.length)];
    parts.push(...crayonUp(s.at(0.0, WH + 0.06), c, 0.14 + jit(k, 4) * 0.08));
    if (s.k % 3 === 1) parts.push(...crayonUp(s.at(0.14, WH + 0.06), CRAYONS[Math.floor(jit(k, 5) * CRAYONS.length)], 0.1 + jit(k, 6) * 0.06));
  }
  return parts;
}

export function CrayonWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.7} />;
}

function boxParts(): Part[] {
  const parts: Part[] = [
    { g: box(0.8, 0.08, 0.5), p: [0, 0.04, 0], c: '#3a8a4a' },
    { g: box(0.8, 0.2, 0.04), p: [0, 0.14, 0.24], c: '#3a8a4a' },
    { g: box(0.8, 0.14, 0.04), p: [0, 0.11, -0.24], c: '#2f7a40' },
  ];
  for (let k = 0; k < 8; k++) parts.push({ g: cyl(0.045, 0.045, 0.46, 8), p: [-0.32 + k * 0.09, 0.12, 0], r: [PI / 2, 0, 0], c: CRAYONS[k % CRAYONS.length] });
  return parts;
}

function paintParts(): Part[] {
  return [
    { g: cyl(0.26, 0.22, 0.26, 14), p: [0, 0.13, 0], c: '#c8c8d0' },
    { g: cyl(0.22, 0.22, 0.02, 14), p: [0, 0.26, 0], c: '#e0524a' },
    { g: cyl(0.1, 0.1, 0.03, 10), p: [0.12, 0.28, 0.06], c: '#e0524a' },
    rod([0.3, 0.05, 0.3], [0.52, 0.04, 0.46], 0.03, '#c89a5a', 0.03, 6),
  ];
}

/** The far corner pieces: the crayon box on the left, the paint pot on the right. */
export function CrayonCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? boxParts() : paintParts()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.65} /></group>}</group>;
}

/** What is on the retreat's posts: a pencil on one, a rubber on the other. */
export function CrayonShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: PAPER },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: '#c8a45a' },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, '#c89a5a', 0.03, 6),
    ];
    if (left) {
      parts.push({ g: cyl(0.035, 0.035, 0.4, 6), p: [dx, 1.345, 0.3], r: [0, 0, PI / 2], c: '#f2d64a' });
      parts.push({ g: cone(0.035, 0.08, 6), p: [dx + 0.24, 1.345, 0.3], r: [0, 0, -PI / 2], c: WOOD });
      parts.push({ g: cone(0.012, 0.03, 6), p: [dx + 0.29, 1.345, 0.3], r: [0, 0, -PI / 2], c: '#3a3a44' });
      parts.push({ g: box(0.06, 0.07, 0.07), p: [dx - 0.22, 1.345, 0.3], c: RUBBER });
    } else {
      parts.push({ g: box(0.24, 0.07, 0.14), p: [dx, 1.35, 0.3], c: RUBBER });
      parts.push({ g: box(0.24, 0.074, 0.05), p: [dx, 1.35, 0.3], c: '#4a8ad8' });
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.6} />}</group>;
}

/* ── what stands about on the page ────────────────────────────────── */

function crayonLieParts(seed: number): Part[] {
  const c = CRAYONS[Math.floor(jit(seed) * CRAYONS.length)];
  return [
    { g: cyl(0.1, 0.1, 0.62, 8), p: [0, 0.1, 0], r: [0, 0, PI / 2], c },
    { g: cone(0.1, 0.16, 8), p: [0.39, 0.1, 0], r: [0, 0, -PI / 2], c },
    { g: cyl(0.104, 0.104, 0.1, 8), p: [-0.04, 0.1, 0], r: [0, 0, PI / 2], c: PAPER },
  ];
}

function pailParts(seed: number): Part[] {
  const c = CRAYONS[Math.floor(jit(seed, 3) * CRAYONS.length)];
  return [
    { g: cyl(0.2, 0.17, 0.2, 14), p: [0, 0.1, 0], c: '#d8d8e0' },
    { g: cyl(0.17, 0.17, 0.02, 14), p: [0, 0.2, 0], c },
    ...crayonUp([0.3, 0, 0.1], CRAYONS[(Math.floor(jit(seed, 5) * 8) + 3) % 8], 0.14),
  ];
}

function treeParts(seed: number): Part[] {
  const parts: Part[] = [{ g: cyl(0.04, 0.05, 0.4, 6), p: [0, 0.2, 0], c: '#8a5a34' }];
  for (let k = 0; k < 7; k++) {
    const a = jit(seed, k) * PI * 2;
    const r = 0.08 + jit(seed, k + 9) * 0.1;
    parts.push({ g: ball(0.14, 8, 6), p: [Math.cos(a) * r, 0.5 + jit(seed, k + 3) * 0.16, Math.sin(a) * r], c: k % 2 ? '#58b858' : '#3f9a4a' });
  }
  return parts;
}

function houseParts(seed: number): Part[] {
  const wall = ['#f2d64a', '#e87aaa', '#4a8ad8'][Math.floor(jit(seed) * 3)];
  return [
    { g: box(0.4, 0.28, 0.34), p: [0, 0.14, 0], c: wall },
    { g: cone(0.34, 0.2, 4), p: [0, 0.38, 0], r: [0, PI / 4, 0], c: '#e0524a' },
    { g: box(0.09, 0.14, 0.02), p: [0, 0.07, 0.175], c: '#8a5a34' },
    { g: box(0.08, 0.08, 0.02), p: [0.12, 0.18, 0.175], c: '#bfe6ff' },
  ];
}

function starParts(seed: number): Part[] {
  const parts: Part[] = [{ g: cyl(0.1, 0.1, 0.03, 10), p: [0, 0.03, 0], c: '#f2d64a' }];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * PI * 2 + jit(seed);
    parts.push({ g: cone(0.07, 0.24, 4), p: [Math.cos(a) * 0.15, 0.03, Math.sin(a) * 0.15], r: [PI / 2, 0, -a + PI / 2], s: [1, 1, 0.3], c: '#f2d64a' });
  }
  return parts;
}

export function BigCrayon({ seed }: { seed: number }) {
  return <Piece parts={() => crayonLieParts(seed)} rotate={jit(seed) * 6} />;
}
export function PaintPot({ seed }: { seed: number }) {
  return <Piece parts={() => pailParts(seed)} rotate={jit(seed) * 6} />;
}
export function ScribbleTree({ seed }: { seed: number }) {
  return <Piece parts={() => treeParts(seed)} rotate={jit(seed) * 6} />;
}
export function PaperHouse({ seed }: { seed: number }) {
  return <Piece parts={() => houseParts(seed)} rotate={jit(seed) * 6} />;
}
export function PaperStar({ seed }: { seed: number }) {
  return <Piece parts={() => starParts(seed)} rotate={jit(seed) * 6} />;
}
