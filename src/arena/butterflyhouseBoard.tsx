import React, { useMemo } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { JAIL_SLOTS, RETREAT_POST_XS, RETREAT_POST_Z } from '../game/stations';
import { Instanced, Placement } from './Instanced';
import { ARENA_THEMES } from './themeData';
import type { ArenaTheme } from './themeData';

/*
  The Butterfly House's own pieces (Season 5 of the pass, Wind & Wings;
  built 11 Dec 2026): the four props that stand round the tray, what sits
  on the retreat's two posts, and the list of flowers a butterfly may
  land on (butterflyLife.tsx flies them between these).

  The camera looks almost straight down, so every piece is designed from
  above first: a bed is a long brick box of coloured dots, a basket is a
  round posy beside a white crook, a watering can is a circle with a long
  spout and a rose on the end of it.

  Each prop is a handful of draw calls: what repeats inside it (bricks,
  leaves, flowers) is one instanced mesh, placed from a hash of the
  prop's seed, never Math.random, so the board is the same every round.
*/

const IRON = '#f4f6f2';
const CLAY = ['#b8623c', '#c26f45', '#a85a36'];
const GREEN = ['#4f9a4a', '#6bb05a', '#3f8442', '#7cbf6a'];
const CREAM = '#fff6ea';

/** A repeatable 0..1 from a seed and a channel. */
const hsh = (seed: number, k: number): number => {
  const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** The colour a bed plants beside its own, so no bed is one flat colour. */
function partner(color: string): string {
  switch (color) {
    case '#e88aa8': return '#b9a0e0';
    case '#b9a0e0': return CREAM;
    case '#f3d98a': return '#f29a7a';
    case '#f29a7a': return '#f3d98a';
    default: return CREAM;
  }
}

/* ── the border bed ───────────────────────────────────────────────── */

const BED_W = 0.4;
const BED_L = 1.24;
const BED_H = 0.19;
const BED_SOIL = BED_H - 0.02;

/** One plant in a bed: where it stands, what it is, and how high it reaches. */
interface BedPlant {
  x: number;
  z: number;
  /** 0 a clump of tall spires, 1 a mound of leaves in flower, 2 a rosette of broad leaves. */
  kind: 0 | 1 | 2;
  /** The top of it above the ground: where a butterfly would sit. */
  top: number;
  q: number;
}

/**
 * What grows in a bed, from its seed. Planted the way a border is: the
 * tall things at the back, against the wall, and the low ones in front.
 * `wall` is +1 when the wall is on the bed's +x side, -1 when it is on
 * the other, and 0 for a bed standing free, which is planted down the
 * middle. This is not only gardening: from the game's camera the wall's
 * own top hides the ground for a hand's width behind it, so whatever is
 * short and close to the wall is never seen, and the spires are what
 * show over it.
 */
function bedPlants(seed: number, wall: number): BedPlant[] {
  const out: BedPlant[] = [];
  for (let k = 0; k < 3; k++) {
    const q = seed + k * 17.3;
    const tall = 0.5 + hsh(q, 2) * 0.24;
    out.push({
      x: wall * 0.085 + (hsh(seed, 40 + k) - 0.5) * 0.04,
      z: -0.4 + k * 0.4 + (hsh(seed, 50 + k) - 0.5) * 0.12,
      kind: 0,
      top: BED_SOIL + tall,
      q,
    });
  }
  for (let k = 0; k < 4; k++) {
    const q = seed + (k + 5) * 17.3;
    const kind = hsh(seed, 30 + k) < 0.76 ? 1 : 2;
    out.push({
      x: -wall * 0.07 + (hsh(seed, 60 + k) - 0.5) * 0.05,
      z: -0.46 + k * 0.305 + (hsh(seed, 70 + k) - 0.5) * 0.08,
      kind,
      top: BED_SOIL + (kind === 1 ? 0.17 : 0.08),
      q,
    });
  }
  return out;
}

/**
 * A long raised bed built up against the wall: a kerb of bricks on
 * edge, dark soil, a back row of tall spires and a front row of low
 * mounds in flower, with the odd rosette of broad leaves among them.
 * Some beds have a plant label stuck in the soil and some a trowel
 * somebody left behind.
 */
export function BorderBed({ color = '#e88aa8', seed = 0, wall = 0 }: { color?: string; seed?: number; wall?: number }) {
  const { boxes, balls, spikes } = useMemo(() => {
    const boxes: Placement[] = [];
    const balls: Placement[] = [];
    const spikes: Placement[] = [];
    const second = partner(color);
    // The kerb: nine bricks down each long side, three across each end.
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 9; k++) {
        const proud = hsh(seed, k + sx * 20) > 0.8 ? 0.018 : 0;
        boxes.push({
          position: [sx * (BED_W / 2 - 0.028), (BED_H + proud) / 2, -BED_L / 2 + (k + 0.5) * (BED_L / 9)],
          scale: [0.056, BED_H + proud, BED_L / 9 - 0.012],
          color: CLAY[Math.floor(hsh(seed, k * 3 + sx) * CLAY.length)],
        });
      }
    }
    for (const sz of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        boxes.push({
          position: [-BED_W / 2 + 0.056 + (k + 0.5) * ((BED_W - 0.112) / 3), BED_H / 2, sz * (BED_L / 2 - 0.028)],
          scale: [(BED_W - 0.112) / 3 - 0.01, BED_H, 0.056],
          color: CLAY[Math.floor(hsh(seed, k * 5 + sz * 9) * CLAY.length)],
        });
      }
    }
    boxes.push({ position: [0, BED_H - 0.05, 0], scale: [BED_W - 0.11, 0.06, BED_L - 0.11], color: '#5a4334' });
    for (const [k, plant] of bedPlants(seed, wall).entries()) {
      const { x, z, kind, top, q } = plant;
      if (kind === 0) {
        // Spires, two or three to a clump, the tallest as tall as the
        // plant says, with a ruff of leaves at their feet.
        balls.push({ position: [x, BED_SOIL + 0.04, z], scale: [0.1, 0.06, 0.1], color: GREEN[2] });
        const n = hsh(q, 1) > 0.45 ? 3 : 2;
        for (let j = 0; j < n; j++) {
          const tall = (top - BED_SOIL) * (j === 0 ? 1 : 0.62 + hsh(q, 3 + j) * 0.25);
          const a = j * 2.3 + hsh(q, 5) * 3;
          const off = j === 0 ? 0 : 0.055;
          spikes.push({
            position: [x + Math.cos(a) * off, BED_SOIL + tall / 2, z + Math.sin(a) * off],
            rotation: j === 0 ? [0, 0, 0] : [Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1],
            scale: [0.06, tall, 0.06],
            color: j === 1 ? CREAM : second,
          });
        }
      } else if (kind === 1) {
        // A mound of leaves with five flowers open on it.
        balls.push({ position: [x, BED_SOIL + 0.05, z], scale: [0.125, 0.085, 0.115], color: GREEN[k % 2] });
        for (let j = 0; j < 5; j++) {
          const a = j * 1.26 + hsh(q, 7) * 3;
          const r = j === 0 ? 0 : 0.075;
          balls.push({
            position: [x + Math.cos(a) * r, BED_SOIL + (j === 0 ? 0.135 : 0.1), z + Math.sin(a) * r],
            scale: [0.045, 0.032, 0.045],
            color: j === 3 ? second : color,
          });
        }
      } else {
        // A rosette of broad leaves, a bud in the middle.
        for (let j = 0; j < 5; j++) {
          const a = j * 1.257 + hsh(q, 9) * 3;
          balls.push({
            position: [x + Math.cos(a) * 0.075, BED_SOIL + 0.03, z + Math.sin(a) * 0.075],
            rotation: [0, -a, 0.18],
            scale: [0.085, 0.016, 0.042],
            color: j % 2 ? GREEN[3] : GREEN[1],
          });
        }
        balls.push({ position: [x, BED_SOIL + 0.05, z], scale: 0.03, color: second });
      }
    }
    // What a gardener leaves behind, on the side away from the wall.
    const left = hsh(seed, 99);
    const front = wall === 0 ? 1 : -wall;
    if (left < 0.4) {
      boxes.push({ position: [front * 0.1, BED_SOIL + 0.07, BED_L / 2 - 0.1], rotation: [0.25, 0.3, 0], scale: [0.045, 0.15, 0.008], color: '#f1ead8' });
    } else if (left < 0.75) {
      boxes.push({ position: [front * 0.08, BED_SOIL + 0.11, -BED_L / 2 + 0.1], rotation: [0.5, 0.4, 0], scale: [0.024, 0.13, 0.024], color: '#7a5a3c' });
      boxes.push({ position: [front * 0.105, BED_SOIL + 0.03, -BED_L / 2 + 0.06], rotation: [0.5, 0.4, 0], scale: [0.05, 0.1, 0.008], color: '#9fb0ad' });
    }
    return { boxes, balls, spikes };
  }, [color, seed, wall]);
  return (
    <group>
      <Instanced items={boxes}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </Instanced>
      <Instanced items={balls}>
        <sphereGeometry args={[1, 9, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.75} />
      </Instanced>
      <Instanced items={spikes}>
        <coneGeometry args={[1, 1, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </Instanced>
    </group>
  );
}

/** Which side of a bed at world x the wall is on: see bedPlants. */
export const bedWall = (x: number): number => (Math.abs(x) < 3.2 ? -Math.sign(x) : 0);

/* ── the hanging basket ───────────────────────────────────────────── */

/** How far along the wall from its post a basket hangs, and how high its flowers reach. */
const BASKET_REACH = 0.32;
const BASKET_TOP = 1.36;

/**
 * A basket of flowers hanging from a white iron crook: a post on a
 * round foot, a hooped top with a curl on the end, three wires down to
 * a basket of brown fibre, and the basket heaped with flowers, a few
 * trailing over its rim.
 */
export function HangingBasket({ color = '#e88aa8' }: { color?: string }) {
  const flowers = useMemo(() => {
    const items: Placement[] = [];
    const second = partner(color);
    for (let k = 0; k < 15; k++) {
      // Spread over a low dome, closer together toward the top.
      const u = (k + 0.5) / 15;
      const r = 0.19 * Math.sqrt(u);
      const a = k * 2.4;
      const leaf = k % 4 === 2;
      items.push({
        position: [Math.cos(a) * r, 1.24 + 0.1 * (1 - u) + (leaf ? -0.02 : 0), BASKET_REACH + Math.sin(a) * r],
        scale: leaf ? [0.07, 0.035, 0.07] : [0.058, 0.045, 0.058],
        color: leaf ? GREEN[k % 3] : k % 5 === 0 ? second : color,
      });
    }
    // The trails over the rim.
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + 0.4;
      items.push({ position: [Math.cos(a) * 0.2, 1.13 - (k % 3) * 0.05, BASKET_REACH + Math.sin(a) * 0.2], scale: [0.04, 0.05, 0.04], color: k % 2 ? GREEN[1] : color });
    }
    return items;
  }, [color]);
  return (
    <group>
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.1, 0.12, 0.03, 12]} />
        <meshStandardMaterial color={IRON} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.74, 0]}>
        <cylinderGeometry args={[0.02, 0.026, 1.45, 8]} />
        <meshStandardMaterial color={IRON} roughness={0.55} />
      </mesh>
      {/* The crook: half a hoop from the post over to the basket, and its curl. */}
      <mesh position={[0, 1.46, BASKET_REACH / 2]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[BASKET_REACH / 2, 0.018, 6, 14, Math.PI]} />
        <meshStandardMaterial color={IRON} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.42, BASKET_REACH + 0.04]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.04, 0.014, 5, 10, Math.PI * 1.5]} />
        <meshStandardMaterial color={IRON} roughness={0.55} />
      </mesh>
      {[0, 1, 2].map((k) => (
        <group key={k} position={[0, 1.2, BASKET_REACH]} rotation={[0, k * 2.094 + 0.5, 0]}>
          <mesh position={[0.085, 0.125, 0]} rotation={[0, 0, 0.6]}>
            <cylinderGeometry args={[0.006, 0.006, 0.3, 4]} />
            <meshStandardMaterial color={IRON} roughness={0.55} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.2, BASKET_REACH]}>
        <sphereGeometry args={[0.19, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color="#8a6d48" roughness={1} />
      </mesh>
      <Instanced items={flowers}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </Instanced>
    </group>
  );
}

/* ── the watering can ─────────────────────────────────────────────── */

const ZINC = '#a9b8b4';

/**
 * A big zinc watering can left standing on the path: a drum with a
 * rolled band top and bottom, half its top covered, water inside, a long
 * spout braced to the drum with a wide rose on the end, a hoop handle
 * over the top and a grip down the back.
 */
export function WateringCan() {
  const SPOUT = 0.92;
  return (
    <group rotation={[0, 0.16, 0]}>
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.19, 0.2, 0.36, 16]} />
        <meshStandardMaterial color={ZINC} roughness={0.45} metalness={0.45} />
      </mesh>
      {[0.02, 0.345].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[0.207, 0.207, 0.03, 16]} />
          <meshStandardMaterial color="#8fa09c" roughness={0.45} metalness={0.45} />
        </mesh>
      ))}
      <mesh position={[0, 0.33, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.02, 16]} />
        <meshStandardMaterial color="#3f7078" roughness={0.15} />
      </mesh>
      {/* The cover over the front half of the top. */}
      <mesh position={[0, 0.365, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <cylinderGeometry args={[0.195, 0.195, 0.014, 14, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#bccac6" roughness={0.4} metalness={0.45} />
      </mesh>
      {/* The spout, rising toward +z, and the rose on the end of it. */}
      <mesh position={[0, 0.25, 0.4]} rotation={[SPOUT, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.045, 0.56, 8]} />
        <meshStandardMaterial color={ZINC} roughness={0.45} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.25 + Math.cos(SPOUT) * 0.31, 0.4 + Math.sin(SPOUT) * 0.31]} rotation={[SPOUT, 0, 0]}>
        <cylinderGeometry args={[0.095, 0.03, 0.08, 12]} />
        <meshStandardMaterial color="#8fa09c" roughness={0.45} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.25 + Math.cos(SPOUT) * 0.355, 0.4 + Math.sin(SPOUT) * 0.355]} rotation={[SPOUT, 0, 0]}>
        <cylinderGeometry args={[0.088, 0.088, 0.012, 12]} />
        <meshStandardMaterial color="#d5dfdc" roughness={0.35} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.3, 0.3]} rotation={[Math.PI / 2 - 0.25, 0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.24, 4]} />
        <meshStandardMaterial color="#8fa09c" roughness={0.45} metalness={0.45} />
      </mesh>
      {/* The hoop over the top and the grip down the back. */}
      <mesh position={[0, 0.36, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.15, 0.016, 6, 14, Math.PI]} />
        <meshStandardMaterial color="#8fa09c" roughness={0.45} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.2, -0.19]} rotation={[0, -Math.PI / 2, Math.PI / 2]}>
        <torusGeometry args={[0.11, 0.015, 6, 12, Math.PI]} />
        <meshStandardMaterial color="#8fa09c" roughness={0.45} metalness={0.45} />
      </mesh>
    </group>
  );
}

/* ── the orchid ───────────────────────────────────────────────────── */

/** How high an orchid's flowers are, for the butterflies. */
const ORCHID_TOP = 0.72;

/**
 * An orchid in a clay pot: strap leaves folded out over the rim, a cane,
 * and one arching stem with five flowers along it, the lowest open the
 * widest, each with a darker lip.
 */
export function Orchid({ color = '#fbeef5' }: { color?: string }) {
  const { leaves, petals } = useMemo(() => {
    const leaves: Placement[] = [];
    const petals: Placement[] = [];
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + 0.6;
      const long = 0.2 + (k % 3) * 0.035;
      leaves.push({
        position: [Math.cos(a) * long * 0.7, 0.3 + (k % 2) * 0.02, Math.sin(a) * long * 0.7],
        rotation: [0, -a, -0.22],
        scale: [long, 0.016, 0.058],
        color: k % 2 ? GREEN[2] : GREEN[0],
      });
    }
    // The stem arches over toward +x; the flowers sit along the far half
    // of the arch, the first to open the biggest and the last still a bud.
    for (let k = 0; k < 5; k++) {
      const th = 1.4 - k * 0.35;
      const x = 0.2 + 0.2 * Math.cos(th);
      const y = 0.52 + 0.2 * Math.sin(th) + 0.012;
      const z = (k % 2 ? 1 : -1) * 0.03;
      if (k === 4) {
        petals.push({ position: [x, y, 0], scale: 0.028, color: '#cfe0a8' });
        continue;
      }
      const size = 0.078 - k * 0.012;
      petals.push({ position: [x, y, z], scale: [size, size * 0.42, size], color });
      petals.push({ position: [x + 0.01, y + 0.014, z], scale: size * 0.36, color: '#c8609e' });
    }
    return { leaves, petals };
  }, [color]);
  return (
    <group>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.17, 0.12, 0.24, 12]} />
        <meshStandardMaterial color={CLAY[0]} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.185, 0.18, 0.045, 12]} />
        <meshStandardMaterial color={CLAY[1]} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.268, 0]}>
        <cylinderGeometry args={[0.155, 0.155, 0.012, 12]} />
        <meshStandardMaterial color="#6b5a44" roughness={1} />
      </mesh>
      {/* The cane, and the stem tied to it and arching over. */}
      <mesh position={[-0.02, 0.48, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.46, 5]} />
        <meshStandardMaterial color="#c9b07a" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.395, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.25, 5]} />
        <meshStandardMaterial color={GREEN[2]} roughness={0.8} />
      </mesh>
      <mesh position={[0.2, 0.52, 0]}>
        <torusGeometry args={[0.2, 0.011, 5, 14, Math.PI]} />
        <meshStandardMaterial color={GREEN[2]} roughness={0.8} />
      </mesh>
      <Instanced items={leaves}>
        <sphereGeometry args={[1, 9, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.45} />
      </Instanced>
      <Instanced items={petals}>
        <sphereGeometry args={[1, 9, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </Instanced>
    </group>
  );
}

/* ── the retreat's two posts ──────────────────────────────────────── */

/** The top of the flowers in the bowl on a retreat post. */
const BOWL_TOP = 1.64;

/**
 * What sits on each of the retreat's two posts: a shallow white iron
 * bowl heaped with flowers, ivy trailing over its rim. Flat and small,
 * a posy seen from above and not a parasol.
 */
export function GlasshouseShelter({ theme }: { theme: ArenaTheme }) {
  const r = theme.retreat;
  const flowers = useMemo(() => {
    const items: Placement[] = [];
    for (let k = 0; k < 19; k++) {
      const u = (k + 0.5) / 19;
      const rad = 0.27 * Math.sqrt(u);
      const a = k * 2.4;
      const leaf = k % 5 === 3;
      items.push({
        position: [Math.cos(a) * rad, 1.5 + 0.1 * (1 - u), Math.sin(a) * rad],
        scale: leaf ? [0.085, 0.04, 0.085] : [0.068, 0.05, 0.068],
        color: leaf ? GREEN[k % 3] : k % 4 === 0 ? CREAM : k % 7 === 1 ? '#b9a0e0' : r.canopy,
      });
    }
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + 0.3;
      items.push({ position: [Math.cos(a) * 0.3, 1.4 - (k % 3) * 0.06, Math.sin(a) * 0.3], scale: [0.04, 0.055, 0.04], color: GREEN[(k + 1) % 4] });
    }
    return items;
  }, [r.canopy]);
  return (
    <>
      <mesh position={[0, 1.44, 0]}>
        <sphereGeometry args={[0.29, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color={r.post} roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.44, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.29, 0.02, 6, 18]} />
        <meshStandardMaterial color={r.post} roughness={0.55} />
      </mesh>
      <Instanced items={flowers}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </Instanced>
    </>
  );
}

/* ── where a butterfly may land ───────────────────────────────────── */

const { innerWidth, innerDepth, wallThickness, wallHeight } = TUNING.tray;
const OUT_X = innerWidth / 2 + wallThickness;
const OUT_Z = innerDepth / 2 + wallThickness;

/** A flower a butterfly can sit on: a point in the world. */
export type Perch = readonly [x: number, y: number, z: number];

/**
 * Every place a butterfly may land: the flowers of the beds, baskets and
 * orchids the theme places (worked out from the same seeds the props are
 * drawn from, so a butterfly sits ON a flower and not beside one), the
 * open vents along the outside of the wall tops, the two palms, the
 * flowers on the jail's upper shelf and the bowls on the retreat's posts.
 *
 * None of them is over the tray: a prop stands outside the walls, the
 * vents are on the outer slope of the little roof, and the rest are
 * behind the far wall or in front of the near one.
 */
export function butterflyPerches(): Perch[] {
  const out: Perch[] = [];
  for (const p of ARENA_THEMES.butterflyhouse.props) {
    const s = p.scale ?? 1;
    if (p.kind === 'borderBed') {
      for (const plant of bedPlants(p.x * 13 + p.z * 7, bedWall(p.x))) {
        if (plant.kind === 2) continue;
        out.push([p.x + plant.x * s, (plant.top + 0.01) * s, p.z + plant.z * s]);
      }
    } else if (p.kind === 'hangingBasket') {
      out.push([p.x, (BASKET_TOP + 0.02) * s, p.z + BASKET_REACH * s]);
    } else if (p.kind === 'orchid') {
      out.push([p.x + 0.234 * s, (ORCHID_TOP + 0.05) * s, p.z - 0.03 * s]);
    }
  }
  // The outer eaves of the long walls and the far wall, a few places each.
  for (const z of [-3.7, -1.3, 0.9, 3.2]) {
    out.push([-(OUT_X - 0.03), wallHeight + 0.09, z + 0.3]);
    out.push([OUT_X - 0.03, wallHeight + 0.09, z - 0.4]);
  }
  // The palms on the far corners: a frond each.
  out.push([-OUT_X - 0.3, wallHeight + 1.2, -OUT_Z + 0.1]);
  out.push([OUT_X + 0.34, wallHeight + 1.18, -OUT_Z - 0.2]);
  // The jail's upper shelf, behind the row.
  const jailY = TUNING.prison.platformHeight;
  const jailZ = JAIL_SLOTS[0].z;
  for (const x of [-1.9, -1.1, 0.5, 1.7]) out.push([x, jailY + 0.98, jailZ - 0.8]);
  // The bowls of flowers on the retreat's posts, and the outer eave of
  // the near wall between them: all in front of the board, none over it.
  for (const x of RETREAT_POST_XS) out.push([x, BOWL_TOP, RETREAT_POST_Z]);
  for (const x of [-1.3, 0.25, 1.55]) out.push([x, wallHeight + 0.09, OUT_Z - 0.03]);
  return out;
}
