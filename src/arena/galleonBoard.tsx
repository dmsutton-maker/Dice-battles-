import React from 'react';
import { ball, box, cone, cyl, Fused, FusedLit, fuse, jit, PI, rod, tone, useLeft, wallSpots, WH } from './seasonKit';
import type { Part, V3 } from './seasonKit';
import { hoop, useBuilt } from './fairKit';
import type { ArenaTheme } from './themeData';

/*
  The Sunken Galleon's own pieces (Reef & Deep, built 24 Dec 2026): the
  hull timbers that are its walls, the ship's wheel and the spilled
  chest on its far corners, the lifebuoy and conch on the retreat's
  posts, and the things that lie about on the sea floor against the
  hull: a cannon, a barrel, an anchor, a stump of mast, a chest.

  Everything that stands still is fused into one geometry with its
  colours on the vertices, so a piece is one draw call. Placed from a
  hash of where it stands, never the random function. Designed from
  above first: a cannon is a barrel on two wheels, an anchor a stock and
  two flukes, a barrel a round with hoops across it.
*/

const TIMBER = '#6b5a44';
const TIMBER_DEEP = '#4f4130';
const CRUST = '#cfd2c4';
const WEED = '#3f8a5e';
const IRON = '#4a4c50';
const GOLD = '#e0b84a';
const ROPE = '#b89a62';

/** The walls: planks along every run, crusted with barnacles, weed streaming from them. */
function wallParts(): Part[] {
  const parts: Part[] = [];
  for (const s of wallSpots(0.34)) {
    const k = s.seed;
    parts.push({ g: box(0.32, 0.12 + jit(k, 1) * 0.03, 0.5), p: s.at(0, WH + 0.06), r: [0, s.run.yaw, 0], c: tone(TIMBER, k, 0.12) });
    parts.push({ g: box(0.012, 0.125, 0.52), p: s.at(0, WH + 0.062), r: [0, s.run.yaw, 0], c: TIMBER_DEEP });
    // Barnacles: a few cones on the top.
    const n = 1 + Math.floor(jit(k, 4) * 3);
    for (let i = 0; i < n; i++) {
      const o = (jit(k, 5 + i) - 0.5) * 0.36;
      const along = (jit(k, 9 + i) - 0.5) * 0.28;
      const p = s.at(o, WH + 0.14);
      parts.push({ g: cone(0.028 + jit(k, 13 + i) * 0.02, 0.05, 6), p: [p[0] + s.run.tx * along, p[1], p[2] + s.run.tz * along], c: tone(CRUST, k + i, 0.06) });
    }
    // Weed streaming outward from every third plank.
    if (s.k % 3 === 0) {
      const lean = 0.25 + jit(k, 20) * 0.3;
      const base = s.at(0.2, WH + 0.1);
      parts.push(rod(base, [base[0] + s.run.nx * lean, base[1] + 0.3, base[2] + s.run.nz * lean], 0.018, tone(WEED, k, 0.15), 0.004, 4));
    }
  }
  // A belaying pin with a coil of rope, on every long wall.
  for (const s of wallSpots(1.7, 0.4)) {
    if (!s.run.long) continue;
    parts.push({ g: cyl(0.025, 0.03, 0.2, 6), p: s.at(0.05, WH + 0.2), c: '#8a6a44' });
    parts.push({ g: hoop(0.06, 0.018, 12, 5), p: s.at(0.05, WH + 0.13), c: ROPE });
  }
  return parts;
}

export function HullWall() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.9} />;
}

/** A ship's wheel on a post, tipped toward the player: a hub, eight spokes with brass tips, a rim. */
function wheelParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.2, 0.26, 0.1, 10), p: [0, 0.05, 0], c: TIMBER_DEEP },
    { g: cyl(0.07, 0.09, 0.4, 8), p: [0, 0.28, 0], c: TIMBER },
  ];
  const hub: V3 = [0, 0.56, 0];
  const tilt = 0.9;
  parts.push({ g: hoop(0.3, 0.025, 20, 6), p: hub, r: [tilt, 0, 0], c: TIMBER });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * PI * 2;
    const x = Math.cos(a) * 0.3;
    const y = Math.sin(a) * 0.3;
    const tip: V3 = [x, hub[1] + y * Math.sin(tilt) * -1, y * Math.cos(tilt) * -1 + 0];
    parts.push(rod(hub, tip, 0.016, TIMBER, 0.014, 5));
    parts.push({ g: ball(0.032, 6, 5), p: tip, c: GOLD });
  }
  parts.push({ g: ball(0.06, 8, 6), p: hub, c: GOLD });
  return parts;
}

/** A treasure chest with its lid thrown back and gold running out of it. */
function chestParts(scale = 1): Part[] {
  const w = 0.5 * scale;
  const parts: Part[] = [
    { g: box(w, 0.2 * scale, 0.32 * scale), p: [0, 0.1 * scale, 0], c: '#6b4a30' },
    { g: box(w + 0.01, 0.035 * scale, 0.33 * scale), p: [0, 0.2 * scale, 0], c: IRON },
    { g: box(0.04 * scale, 0.21 * scale, 0.33 * scale), p: [-w * 0.3, 0.1 * scale, 0], c: IRON },
    { g: box(0.04 * scale, 0.21 * scale, 0.33 * scale), p: [w * 0.3, 0.1 * scale, 0], c: IRON },
    // The lid, hinged open at the back.
    { g: box(w, 0.04 * scale, 0.3 * scale), p: [0, 0.34 * scale, -0.2 * scale], r: [-1.2, 0, 0], c: '#7a5636' },
    { g: ball(0.17 * scale, 10, 6), p: [0, 0.2 * scale, 0.02], s: [1.4, 0.4, 0.9], c: GOLD },
  ];
  for (let i = 0; i < 9; i++) {
    parts.push({ g: cyl(0.032, 0.032, 0.01, 8), p: [(jit(i, 1) - 0.5) * 0.75 * scale, 0.006, 0.2 * scale + jit(i, 2) * 0.2 * scale], c: i % 2 ? GOLD : '#c99a3a' });
  }
  return parts;
}

/** The far corner pieces: the ship's wheel on the left, the spilled chest on the right. */
export function HullCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  const geo = useBuilt(() => fuse(left ? wheelParts() : chestParts(1.3)), [left]);
  return (
    <group ref={ref}>
      {left !== null && (
        <group position={[0, WH + 0.0, 0]}>
          <Fused geo={geo} rough={0.7} metal={0.1} />
        </group>
      )}
    </group>
  );
}

/** What is on the retreat's posts: a lifebuoy on one and a conch on the other, seen from above. */
export function WreckShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  const post = theme.retreat.post;
  const geo = useBuilt(() => {
    const dx = left ? 0.2 : -0.2;
    const parts: Part[] = [
      { g: cyl(0.27, 0.27, 0.026, 18), p: [dx, 1.313, 0.3], c: '#3c4a4a' },
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: '#8a8c90' },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
      rod([0, 1.18, 0], [dx, 1.3, 0.3], 0.03, '#8a8c90', 0.03, 6),
    ];
    if (left) {
      parts.push({ g: hoop(0.19, 0.06, 20, 8), p: [dx, 1.36, 0.3], c: '#f4efe4' });
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * PI * 2 + PI / 4;
        parts.push({ g: box(0.1, 0.07, 0.1), p: [dx + Math.cos(a) * 0.19, 1.365, 0.3 + Math.sin(a) * 0.19], r: [0, -a, 0], c: '#d6503a' });
      }
    } else {
      parts.push({ g: ball(0.15, 10, 8), p: [dx, 1.37, 0.3], s: [1.2, 0.7, 1], c: '#f0d8c0' });
      parts.push({ g: cone(0.1, 0.24, 8), p: [dx + 0.2, 1.36, 0.3], r: [0, 0, -PI / 2], c: '#e8c2a4' });
      parts.push({ g: hoop(0.09, 0.02, 12, 5), p: [dx, 1.4, 0.3], r: [0, 0, 0], c: '#d89a7a' });
    }
    return fuse(parts);
  }, [left, post]);
  return <group ref={ref}>{left !== null && <Fused geo={geo} rough={0.6} />}</group>;
}

/* ── what lies about on the sea floor ─────────────────────────────── */

function cannonParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.1, 0.14, 0.6, 10), p: [0, 0.16, 0], r: [0, 0, PI / 2], c: IRON },
    { g: ball(0.15, 10, 8), p: [-0.3, 0.16, 0], c: IRON },
    { g: hoop(0.13, 0.025, 12, 5), p: [0, 0.16, 0], r: [0, 0, PI / 2], c: '#2f3236' },
  ];
  for (const z of [-0.17, 0.17]) parts.push({ g: cyl(0.12, 0.12, 0.06, 12), p: [-0.05, 0.12, z], r: [PI / 2, 0, 0], c: TIMBER });
  for (let i = 0; i < 4; i++) parts.push({ g: cone(0.03, 0.05, 6), p: [(jit(i, 7) - 0.5) * 0.5, 0.26 + jit(i, 3) * 0.04, (jit(i, 8) - 0.5) * 0.14], c: CRUST });
  return parts;
}

function barrelParts(seed: number): Part[] {
  const parts: Part[] = [{ g: cyl(0.2, 0.2, 0.42, 12), p: [0, 0.21, 0], c: tone('#7a5a38', seed, 0.1) }];
  for (const y of [0.08, 0.34]) parts.push({ g: hoop(0.205, 0.012, 14, 4), p: [0, y, 0], c: IRON });
  parts.push({ g: cyl(0.18, 0.18, 0.02, 12), p: [0, 0.43, 0], c: '#8a6a44' });
  for (let i = 0; i < 3; i++) parts.push({ g: cone(0.03, 0.05, 6), p: [(jit(seed, i) - 0.5) * 0.24, 0.45, (jit(seed, i + 4) - 0.5) * 0.24], c: CRUST });
  parts.push(rod([0.1, 0.4, 0], [0.25, 0.6, 0.06], 0.016, WEED, 0.004, 4));
  return parts;
}

function anchorParts(): Part[] {
  const parts: Part[] = [
    { g: box(0.07, 0.04, 0.62), p: [0, 0.03, 0], c: IRON },
    { g: box(0.34, 0.04, 0.05), p: [0, 0.05, -0.3], c: IRON },
    { g: hoop(0.22, 0.035, 14, 5), p: [0, 0.04, 0.2], s: [1, 1, 0.8], c: IRON },
    { g: cone(0.07, 0.16, 4), p: [-0.19, 0.04, 0.16], r: [0, 0, PI / 2], c: IRON },
    { g: cone(0.07, 0.16, 4), p: [0.19, 0.04, 0.16], r: [0, 0, -PI / 2], c: IRON },
    { g: hoop(0.06, 0.018, 8, 4), p: [0, 0.05, -0.32], c: IRON },
  ];
  for (let i = 0; i < 5; i++) parts.push({ g: cone(0.025, 0.04, 6), p: [(jit(i, 1) - 0.5) * 0.3, 0.07, (jit(i, 2) - 0.5) * 0.5], c: CRUST });
  parts.push(rod([0, 0.05, -0.32], [0.1, 0.4, -0.5], 0.014, ROPE, 0.01, 4));
  return parts;
}

function mastParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.11, 0.14, 0.7, 10), p: [0, 0.35, 0], c: TIMBER },
    { g: cyl(0.16, 0.16, 0.06, 10), p: [0, 0.5, 0], c: TIMBER_DEEP },
    { g: hoop(0.13, 0.02, 12, 5), p: [0, 0.3, 0], c: ROPE },
  ];
  for (let i = 0; i < 4; i++) parts.push({ g: cone(0.028, 0.05, 6), p: [Math.cos(i * 1.7) * 0.12, 0.2 + i * 0.1, Math.sin(i * 1.7) * 0.12], c: CRUST });
  // Splinters at the broken top and a rag of sail.
  for (let i = 0; i < 5; i++) parts.push({ g: cone(0.025, 0.13, 4), p: [Math.cos(i * 1.3) * 0.07, 0.74, Math.sin(i * 1.3) * 0.07], r: [Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3], c: '#8a6a44' });
  parts.push({ g: box(0.22, 0.01, 0.3), p: [0.17, 0.4, 0.1], r: [0.2, 0.4, 0.5], c: '#d8d0b8' });
  return parts;
}

function Piece({ parts, rough = 0.85, metal = 0, rotate = 0 }: { parts: () => Part[]; rough?: number; metal?: number; rotate?: number }) {
  const geo = useBuilt(() => fuse(parts()), []);
  return (
    <group rotation={[0, rotate, 0]}>
      <Fused geo={geo} rough={rough} metal={metal} />
    </group>
  );
}

export function WreckCannon({ seed }: { seed: number }) {
  return <Piece parts={cannonParts} metal={0.2} rotate={PI / 2 + (jit(seed) - 0.5) * 0.5} />;
}
export function WreckBarrel({ seed }: { seed: number }) {
  return <Piece parts={() => barrelParts(seed)} rotate={jit(seed) * 6} />;
}
export function WreckAnchor({ seed }: { seed: number }) {
  return <Piece parts={anchorParts} metal={0.2} rotate={(jit(seed) - 0.5) * 1.2 + PI / 2} />;
}
export function MastStump({ seed }: { seed: number }) {
  return <Piece parts={mastParts} rotate={jit(seed) * 6} />;
}
export function WreckChest({ seed }: { seed: number }) {
  return <Piece parts={() => chestParts(1)} rotate={PI / 2 + (jit(seed) - 0.5) * 0.4} />;
}

// Lit things (none yet on this board): kept so a lamp can be added without a new import.
export { FusedLit };
