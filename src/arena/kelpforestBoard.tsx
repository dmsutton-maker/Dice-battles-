import React from 'react';
import { ball, box, cone, cyl, Fused, fuse, hoop, jit, Piece, PI, rod, tone, useBuilt, useLeft, wallSpots, WH } from './seasonKit';
import type { Part, V3 } from './seasonKit';
import type { ArenaTheme } from './themeData';

/*
  The Kelp Forest's own pieces (Reef & Deep, built 24 Dec 2026): the
  low rock walls with kelp blades streaming from them and their gold
  air bladders, the giant clam and the cairn of starfish on the far
  corners, the starfish and the urchin on the retreat's posts, and what
  stands about on the sea floor against the rocks: a kelp stalk, an
  urchin, a clump of anemones, a rock with a starfish, a clam.

  Fused, vertex-coloured, placed from a hash. Seen from above first: a
  kelp stalk is a fan of long blades, a starfish five points, an
  anemone a ring of tentacles round a mouth.
*/

const ROCK = '#5a6a58';
const ROCK_DEEP = '#46544a';
const KELP = '#5a8f3a';
const KELP_DEEP = '#3f7430';
const BLADDER = '#c9b24a';
const STAR = '#e88a4a';
const PEARL = '#f6efe4';

/** A starfish lying flat: five arms and a middle. */
function starParts(c: string, r: number, at: V3, spin = 0): Part[] {
  const parts: Part[] = [{ g: ball(r * 0.42, 8, 5), p: [at[0], at[1] + r * 0.1, at[2]], s: [1, 0.4, 1], c }];
  for (let k = 0; k < 5; k++) {
    const a = spin + (k / 5) * PI * 2;
    parts.push({ g: cone(r * 0.2, r, 5), p: [at[0] + Math.cos(a) * r * 0.5, at[1] + r * 0.06, at[2] + Math.sin(a) * r * 0.5], r: [0, -a, -PI / 2], s: [1, 1, 0.5], c });
  }
  return parts;
}

/** A leaf of kelp: a long flat blade from a base leaning out and up, with a gold bladder where it starts. */
function bladeParts(base: V3, dir: [number, number], lean: number, len: number, c: string): Part[] {
  const tip: V3 = [base[0] + dir[0] * lean, base[1] + len, base[2] + dir[1] * lean];
  return [
    rod(base, tip, 0.03, c, 0.006, 4),
    { g: ball(0.035, 6, 5), p: [base[0] + dir[0] * lean * 0.18, base[1] + len * 0.18, base[2] + dir[1] * lean * 0.18], c: BLADDER },
  ];
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.32)) {
    const k = s.seed;
    parts.push({ g: box(0.3, 0.11 + jit(k, 1) * 0.05, 0.48), p: s.at(0, WH + 0.055), r: [0, s.run.yaw + (jit(k, 2) - 0.5) * 0.12, 0], c: tone(jit(k, 3) > 0.5 ? ROCK : ROCK_DEEP, k, 0.1) });
    if (s.k % 2 === 0) {
      const base = s.at(0.17, WH + 0.1);
      const lean = 0.3 + jit(k, 6) * 0.25;
      parts.push(...bladeParts(base, [s.run.nx, s.run.nz], lean, 0.28 + jit(k, 7) * 0.12, tone(jit(k, 8) > 0.4 ? KELP : KELP_DEEP, k, 0.12)));
    }
    if (s.k % 5 === 1) {
      const p = s.at(-0.1, WH + 0.13);
      parts.push({ g: cone(0.03, 0.06, 6), p, c: '#c9d2c0' });
    }
  }
  return parts;
}

export function KelpWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.9} />;
}

function clamParts(): Part[] {
  const parts: Part[] = [
    { g: ball(0.34, 12, 6), p: [0, 0.07, 0], s: [1.15, 0.28, 1], c: '#a88a70' },
    { g: ball(0.3, 12, 6), p: [0, 0.12, 0], s: [1.15, 0.2, 0.9], c: '#d8a8b4' },
    { g: ball(0.1, 10, 8), p: [0, 0.2, 0.02], c: PEARL },
  ];
  for (let k = -4; k <= 4; k++) parts.push({ g: box(0.02, 0.04, 0.5), p: [k * 0.08, 0.04, -0.24], r: [0, k * 0.07, 0], c: tone('#8a6a52', k, 0.08) });
  parts.push({ g: ball(0.34, 12, 6), p: [0, 0.3, -0.3], s: [1.1, 0.2, 0.9], r: [-0.8, 0, 0], c: '#9a7c64' });
  return parts;
}

function cairnParts(): Part[] {
  const parts: Part[] = [];
  parts.push({ g: ball(0.3, 8, 6), p: [0, 0.14, 0], s: [1.2, 0.6, 1], c: ROCK });
  parts.push({ g: ball(0.2, 8, 6), p: [0.04, 0.34, 0], s: [1.1, 0.6, 1], c: ROCK_DEEP });
  parts.push({ g: ball(0.13, 8, 6), p: [-0.02, 0.5, 0.02], s: [1.1, 0.6, 1], c: ROCK });
  parts.push(...starParts(STAR, 0.2, [0.12, 0.62, 0.06], 0.4));
  parts.push(...starParts('#d85a6a', 0.14, [-0.3, 0.2, 0.2], 1.1));
  parts.push(...bladeParts([0.25, 0.1, -0.2], [0.5, -0.8], 0.15, 0.5, KELP));
  return parts;
}

/** The far corner pieces: the giant clam on the left, the starfish cairn on the right. */
export function KelpCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? clamParts() : cairnParts()), [left]);
  return <group ref={ref}>{left !== null && <group position={[0, WH, 0]}><Fused geo={geo} rough={0.7} /></group>}</group>;
}

/** What is on the retreat's posts: a starfish on one, an urchin on the other. */
export function KelpShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: '#3c5a4a' },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: '#7a8a72' },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, '#7a8a72', 0.03, 6),
    ];
    if (left) parts.push(...starParts(STAR, 0.22, [dx, 1.33, 0.3], 0.3));
    else {
      parts.push({ g: ball(0.12, 10, 8), p: [dx, 1.4, 0.3], c: '#5a3a6a' });
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * PI * 2;
        parts.push({ g: cone(0.014, 0.09, 4), p: [dx + Math.cos(a) * 0.13, 1.4, 0.3 + Math.sin(a) * 0.13], r: [Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3], c: '#7a5a8a' });
      }
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.6} />}</group>;
}

/* ── what stands about on the sea floor ───────────────────────────── */

function stalkParts(seed: number): Part[] {
  const parts: Part[] = [{ g: ball(0.14, 8, 6), p: [0, 0.05, 0], s: [1, 0.5, 1], c: ROCK }];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * PI * 2 + jit(seed, k);
    parts.push(...bladeParts([Math.cos(a) * 0.05, 0.08, Math.sin(a) * 0.05], [Math.cos(a), Math.sin(a)], 0.22 + jit(seed, k + 9) * 0.15, 0.55 + jit(seed, k + 3) * 0.3, tone(k % 2 ? KELP : KELP_DEEP, seed + k, 0.1)));
  }
  return parts;
}

function urchinParts(seed: number): Part[] {
  const parts: Part[] = [{ g: ball(0.14, 10, 8), p: [0, 0.14, 0], c: '#4a3a62' }];
  for (let k = 0; k < 28; k++) {
    const u = jit(seed, k) * 2 - 1;
    const a = jit(seed, k + 40) * PI * 2;
    const r = Math.sqrt(1 - u * u);
    const nx = Math.cos(a) * r;
    const ny = Math.abs(u) * 0.9 + 0.1;
    const nz = Math.sin(a) * r;
    parts.push(rod([nx * 0.13, 0.14 + ny * 0.13, nz * 0.13], [nx * 0.27, 0.14 + ny * 0.27, nz * 0.27], 0.012, '#6a5a8a', 0.003, 4));
  }
  parts.push({ g: ball(0.09, 8, 6), p: [0.22, 0.09, 0.15], c: '#6a4a82' });
  return parts;
}

function anemoneParts(seed: number): Part[] {
  const parts: Part[] = [{ g: cyl(0.13, 0.16, 0.12, 10), p: [0, 0.06, 0], c: '#d86a9a' }];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * PI * 2;
    const tip: V3 = [Math.cos(a) * 0.2, 0.28 + jit(seed, k) * 0.06, Math.sin(a) * 0.2];
    parts.push(rod([Math.cos(a) * 0.07, 0.12, Math.sin(a) * 0.07], tip, 0.022, k % 2 ? '#f08aae' : '#e870a0', 0.008, 4));
  }
  parts.push({ g: ball(0.07, 8, 6), p: [0, 0.14, 0], c: '#a83a6a' });
  return parts;
}

function starRockParts(seed: number): Part[] {
  const parts: Part[] = [{ g: ball(0.28, 10, 7), p: [0, 0.1, 0], s: [1.2, 0.55, 1], c: ROCK }, { g: ball(0.15, 8, 6), p: [0.22, 0.07, 0.12], s: [1, 0.6, 1], c: ROCK_DEEP }];
  parts.push(...starParts(jit(seed) > 0.5 ? STAR : '#d85a6a', 0.22, [-0.02, 0.26, 0.02], jit(seed, 2) * 3));
  return parts;
}

export function KelpStalk({ seed }: { seed: number }) {
  return <Piece parts={() => stalkParts(seed)} rotate={jit(seed) * 6} />;
}
export function SeaUrchin({ seed }: { seed: number }) {
  return <Piece parts={() => urchinParts(seed)} rotate={jit(seed) * 6} />;
}
export function AnemoneClump({ seed }: { seed: number }) {
  return <Piece parts={() => anemoneParts(seed)} rotate={jit(seed) * 6} />;
}
export function StarfishRock({ seed }: { seed: number }) {
  return <Piece parts={() => starRockParts(seed)} rotate={jit(seed) * 6} />;
}
export function ClamShell({ seed }: { seed: number }) {
  return <Piece parts={clamParts} rotate={PI / 2 + (jit(seed) - 0.5) * 0.6} />;
}

void hoop;
