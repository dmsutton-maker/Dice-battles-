import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, jit, Piece, PI, rod, tone, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  Frontier Town's own pieces (Frontier & Fortune, built 24 Dec 2026): a
  hitching rail of weathered boards along the edge of the street, a
  water trough with a cactus on one far corner and a wagon wheel and
  barrel on the other, a cowboy hat and a horseshoe on the retreat's
  posts, and what stands about on the main street: a saguaro cactus, a
  barrel, a hitching post, a wagon wheel and a water trough.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  saguaro is a green trunk with two arms, a wheel a ring of spokes.
*/

const BOARD = '#a07848';
const BOARD_DEEP = '#7a5a34';
const IRON = '#3a3a42';
const CACTUS = '#5a9a4a';
const CACTUS_DEEP = '#4a8040';
const BLOOM = '#f06a8a';
const WATER = '#6ab0d0';

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: box(0.3, 0.1, 0.1), p: s.at(0.0, WH + 0.05), r: [0, s.run.yaw, 0], c: tone(jit(k, 1) > 0.5 ? BOARD : BOARD_DEEP, k, 0.1) });
    parts.push({ g: box(0.3, 0.06, 0.07), p: s.at(0.14, WH + 0.14), r: [0, s.run.yaw, 0], c: BOARD_DEEP });
    if (s.k % 4 === 0) parts.push({ g: box(0.07, 0.24, 0.07), p: s.at(-0.1, WH + 0.12), c: tone(BOARD, k, 0.1) });
    if (s.k % 9 === 5) parts.push({ g: cyl(0.06, 0.06, 0.04, 5), p: s.at(0.1, WH + 0.2), r: [PI / 2, 0, 0], c: '#c8c8d0' });
  }
  return parts;
}

export function TownWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.9} />;
}

function troughParts(): Part[] {
  return [
    { g: box(0.8, 0.16, 0.3), p: [0, 0.1, 0], c: BOARD_DEEP },
    { g: box(0.72, 0.02, 0.22), p: [0, 0.19, 0], c: WATER },
    { g: box(0.06, 0.1, 0.34), p: [-0.34, 0.05, 0], c: BOARD },
    { g: box(0.06, 0.1, 0.34), p: [0.34, 0.05, 0], c: BOARD },
  ];
}

function saguaroParts(seed: number): Part[] {
  const parts: Part[] = [
    { g: cyl(0.075, 0.085, 0.62, 8), p: [0, 0.31, 0], c: CACTUS },
    { g: ball(0.075, 8, 6), p: [0, 0.62, 0], c: CACTUS },
    { g: cyl(0.05, 0.05, 0.2, 7), p: [0.15, 0.32, 0], r: [0, 0, PI / 2], c: CACTUS_DEEP },
    { g: cyl(0.05, 0.05, 0.26, 7), p: [0.24, 0.45, 0], c: CACTUS_DEEP },
    { g: ball(0.05, 7, 5), p: [0.24, 0.58, 0], c: CACTUS_DEEP },
    { g: cyl(0.05, 0.05, 0.16, 7), p: [-0.12, 0.28, 0], r: [0, 0, PI / 2], c: CACTUS_DEEP },
    { g: cyl(0.05, 0.05, 0.2, 7), p: [-0.2, 0.37, 0], c: CACTUS_DEEP },
    { g: ball(0.05, 7, 5), p: [-0.2, 0.48, 0], c: CACTUS_DEEP },
    { g: ball(0.03, 6, 5), p: [0.02, 0.69, 0.02], c: BLOOM },
  ];
  void seed;
  return parts;
}

function barrelParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.18, 0.18, 0.34, 12), p: [0, 0.17, 0], c: BOARD },
    { g: cyl(0.185, 0.185, 0.03, 12), p: [0, 0.07, 0], c: IRON },
    { g: cyl(0.2, 0.2, 0.03, 12), p: [0, 0.17, 0], c: IRON },
    { g: cyl(0.185, 0.185, 0.03, 12), p: [0, 0.28, 0], c: IRON },
    { g: cyl(0.16, 0.16, 0.02, 12), p: [0, 0.345, 0], c: BOARD_DEEP },
  ];
  return parts;
}

function wheelParts(): Part[] {
  const parts: Part[] = [{ g: cyl(0.06, 0.06, 0.08, 8), p: [0, 0.3, 0], r: [PI / 2, 0, 0], c: BOARD_DEEP }];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * PI * 2;
    parts.push({ g: box(0.02, 0.02, 0.26), p: [Math.cos(a) * 0.14, 0.3 + Math.sin(a) * 0.14, 0], r: [0, 0, a - PI / 2 + PI / 2], s: [1, 1, 1], c: BOARD });
    parts.push({ g: box(0.06, 0.04, 0.04), p: [Math.cos(a) * 0.27, 0.3 + Math.sin(a) * 0.27, 0], r: [0, 0, a], c: IRON });
  }
  return parts;
}

function hitchParts(): Part[] {
  return [
    { g: box(0.06, 0.4, 0.06), p: [-0.3, 0.2, 0], c: BOARD },
    { g: box(0.06, 0.4, 0.06), p: [0.3, 0.2, 0], c: BOARD },
    { g: box(0.7, 0.05, 0.05), p: [0, 0.36, 0], c: BOARD_DEEP },
    { g: cyl(0.05, 0.05, 0.015, 8), p: [0, 0.26, 0.04], r: [PI / 2, 0, 0], c: IRON },
  ];
}

function cornerLeft(): Part[] {
  return [
    ...troughParts(),
    ...saguaroParts(1).map((p) => ({ ...p, p: [(p.p?.[0] ?? 0) + 0.2, p.p?.[1] ?? 0, (p.p?.[2] ?? 0) + 0.4] as [number, number, number] })),
  ];
}

function cornerRight(): Part[] {
  return [
    ...barrelParts(),
    ...wheelParts().map((p) => ({ ...p, p: [(p.p?.[0] ?? 0) + 0.1, p.p?.[1] ?? 0, (p.p?.[2] ?? 0) + 0.34] as [number, number, number] })),
  ];
}

/** The far corner pieces: the trough and cactus on the left, the barrel and wheel on the right. */
export function TownCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? cornerLeft() : cornerRight()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.8} /></group>}</group>;
}

/** What is on the retreat's posts: a cowboy hat on one, a horseshoe on the other. */
export function TownShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: '#b89868' },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: BOARD },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, BOARD_DEEP, 0.03, 6),
    ];
    if (left) {
      parts.push({ g: cyl(0.22, 0.22, 0.02, 14), p: [dx, 1.34, 0.3], s: [1, 1, 0.8], c: '#8a5a34' });
      parts.push({ g: cyl(0.1, 0.12, 0.1, 12), p: [dx, 1.4, 0.3], c: '#6a4026' });
      parts.push({ g: cyl(0.12, 0.12, 0.02, 12), p: [dx, 1.38, 0.3], c: '#3a2416' });
    } else {
      for (let k = 0; k < 8; k++) {
        const a = -2.4 + (k / 7) * 4.8;
        parts.push({ g: box(0.05, 0.03, 0.06), p: [dx + Math.sin(a) * 0.13, 1.34, 0.3 + Math.cos(a) * 0.13 * 1], c: '#c8ccd0' });
      }
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.6} />}</group>;
}

export function Saguaro({ seed }: { seed: number }) {
  return <Piece parts={() => saguaroParts(seed)} rotate={jit(seed) * 6} />;
}
export function WoodBarrel({ seed }: { seed: number }) {
  return <Piece parts={barrelParts} rotate={jit(seed) * 6} />;
}
export function HitchPost({ seed }: { seed: number }) {
  return <Piece parts={hitchParts} rotate={PI / 2 + (jit(seed) - 0.5) * 0.3} />;
}
export function WagonWheel({ seed }: { seed: number }) {
  return <Piece parts={wheelParts} rotate={jit(seed) * 6} />;
}
export function WaterTrough({ seed }: { seed: number }) {
  return <Piece parts={troughParts} rotate={PI / 2 + (jit(seed) - 0.5) * 0.3} />;
}
