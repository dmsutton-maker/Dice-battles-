import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, jit, Piece, PI, rod, tone, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part, V3 } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  The Clock Tower's own pieces (Tick & Doodle, built 24 Dec 2026): the
  brass-and-oak walls with a cog set into them every few steps, the big
  cog on one far corner and the bell on the other, a cog and a clock
  face on the retreat's posts, and what stands about on the floor: a
  big cog, a coiled spring, a pendulum, a small bell, a stack of gears.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  cog is a disc with teeth round it, a spring a ring of coils.
*/

const OAK = '#6a4a2a';
const OAK_DEEP = '#4a3220';
const BRASS = '#c8a45a';
const BRASS_DEEP = '#9a7a3a';
const COPPER = '#b87333';
const STEEL = '#9aa3a8';
const IVORY = '#efe6cf';

/** A cog lying flat: a disc, teeth round it, a hub and a hole. */
function cogParts(r: number, teeth: number, at: V3, c: string, hub = COPPER): Part[] {
  const parts: Part[] = [{ g: cyl(r, r, 0.05, 20), p: [at[0], at[1] + 0.025, at[2]], c }];
  for (let k = 0; k < teeth; k++) {
    const a = (k / teeth) * PI * 2;
    parts.push({ g: box(r * 0.3, 0.05, r * 0.28), p: [at[0] + Math.cos(a) * r * 1.02, at[1] + 0.025, at[2] + Math.sin(a) * r * 1.02], r: [0, -a, 0], c });
  }
  parts.push({ g: cyl(r * 0.32, r * 0.32, 0.07, 12), p: [at[0], at[1] + 0.035, at[2]], c: hub });
  parts.push({ g: cyl(r * 0.1, r * 0.1, 0.09, 8), p: [at[0], at[1] + 0.045, at[2]], c: OAK_DEEP });
  return parts;
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: box(0.3, 0.12 + jit(k, 1) * 0.03, 0.46), p: s.at(0, WH + 0.06), r: [0, s.run.yaw, 0], c: tone(jit(k, 3) > 0.5 ? OAK : OAK_DEEP, k, 0.08) });
    // A brass band along the top of every block.
    parts.push({ g: box(0.3, 0.02, 0.1), p: s.at(0.14, WH + 0.125), r: [0, s.run.yaw, 0], c: BRASS });
    if (s.k % 4 === 0) parts.push(...cogParts(0.11 + jit(k, 4) * 0.04, 8, s.at(0.0, WH + 0.13), jit(k, 5) > 0.5 ? BRASS : STEEL));
  }
  return parts;
}

export function ClockWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.55} metal={0.2} />;
}

function bigCogParts(): Part[] {
  return [
    ...cogParts(0.34, 12, [0, 0, 0], BRASS),
    ...cogParts(0.2, 9, [0.5, 0, 0.16], STEEL, BRASS_DEEP),
  ];
}

function bellParts(): Part[] {
  return [
    { g: ball(0.3, 14, 8), p: [0, 0.22, 0], s: [1, 0.85, 1], c: BRASS },
    { g: cyl(0.34, 0.36, 0.05, 18), p: [0, 0.04, 0], c: BRASS_DEEP },
    { g: ball(0.07, 8, 6), p: [0, 0.5, 0], c: COPPER },
    { g: ball(0.05, 8, 6), p: [0, 0.03, 0], c: OAK_DEEP },
    { g: cyl(0.03, 0.03, 0.4, 6), p: [0.4, 0.2, 0.1], c: OAK },
  ];
}

/** The far corner pieces: the big cog on the left, the bell on the right. */
export function ClockCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? bigCogParts() : bellParts()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.45} metal={0.3} /></group>}</group>;
}

/** What is on the retreat's posts: a cog on one, a clock face on the other. */
export function ClockShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: OAK },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: BRASS },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, BRASS_DEEP, 0.03, 6),
    ];
    if (left) parts.push(...cogParts(0.2, 10, [dx, 1.326, 0.3], BRASS));
    else {
      parts.push({ g: cyl(0.22, 0.22, 0.03, 20), p: [dx, 1.34, 0.3], c: IVORY });
      parts.push({ g: box(0.02, 0.025, 0.18), p: [dx, 1.365, 0.3 - 0.07], c: OAK_DEEP });
      parts.push({ g: box(0.14, 0.025, 0.02), p: [dx + 0.06, 1.365, 0.3], c: OAK_DEEP });
      parts.push({ g: ball(0.03, 6, 5), p: [dx, 1.375, 0.3], c: COPPER });
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.5} metal={0.2} />}</group>;
}

/* ── what stands about on the floor ───────────────────────────────── */

function bigCogPropParts(seed: number): Part[] {
  return [...cogParts(0.3, 10, [0, 0, 0], jit(seed) > 0.5 ? BRASS : STEEL), { g: cyl(0.04, 0.04, 0.2, 8), p: [0, 0.14, 0], c: COPPER }];
}

function springParts(): Part[] {
  const parts: Part[] = [{ g: cyl(0.2, 0.22, 0.05, 14), p: [0, 0.025, 0], c: OAK_DEEP }];
  for (let k = 0; k < 6; k++) parts.push({ g: cyl(0.15, 0.15, 0.025, 14), p: [0, 0.07 + k * 0.06, 0], c: k % 2 ? BRASS : BRASS_DEEP });
  parts.push({ g: cyl(0.2, 0.2, 0.04, 14), p: [0, 0.46, 0], c: OAK_DEEP });
  return parts;
}

function pendulumParts(): Part[] {
  return [
    { g: cyl(0.1, 0.12, 0.08, 12), p: [0, 0.04, 0], c: OAK },
    { g: cyl(0.02, 0.02, 0.7, 6), p: [0, 0.4, 0], c: BRASS_DEEP },
    { g: cyl(0.14, 0.14, 0.05, 16), p: [0, 0.2, 0], r: [PI / 2, 0, 0], c: BRASS },
    { g: ball(0.05, 8, 6), p: [0, 0.76, 0], c: COPPER },
  ];
}

function smallBellParts(): Part[] {
  return [
    { g: ball(0.17, 12, 7), p: [0, 0.12, 0], s: [1, 0.85, 1], c: BRASS },
    { g: cyl(0.19, 0.2, 0.04, 14), p: [0, 0.02, 0], c: BRASS_DEEP },
    { g: ball(0.04, 6, 5), p: [0, 0.29, 0], c: COPPER },
  ];
}

function gearStackParts(): Part[] {
  return [
    ...cogParts(0.28, 10, [0, 0, 0], BRASS),
    ...cogParts(0.2, 8, [0.02, 0.06, 0.02], STEEL, BRASS_DEEP),
    ...cogParts(0.13, 7, [0.0, 0.12, 0.0], COPPER, BRASS),
  ];
}

export function BigCog({ seed }: { seed: number }) {
  return <Piece parts={() => bigCogPropParts(seed)} rotate={jit(seed) * 6} metal={0.3} rough={0.5} />;
}
export function CoilSpring({ seed }: { seed: number }) {
  return <Piece parts={springParts} rotate={jit(seed) * 6} metal={0.3} rough={0.5} />;
}
export function Pendulum({ seed }: { seed: number }) {
  return <Piece parts={pendulumParts} rotate={jit(seed) * 6} metal={0.3} rough={0.5} />;
}
export function SmallBell({ seed }: { seed: number }) {
  return <Piece parts={smallBellParts} rotate={jit(seed) * 6} metal={0.3} rough={0.5} />;
}
export function GearStack({ seed }: { seed: number }) {
  return <Piece parts={gearStackParts} rotate={jit(seed) * 6} metal={0.3} rough={0.5} />;
}

void cone;
