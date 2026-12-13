import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

  Each prop is two or three draw calls: what repeats inside it (bricks,
  leaves, flowers) is one instanced mesh, placed from a hash of the
  prop's seed, never Math.random, so the board is the same every round,
  and everything else in it (a pot, a post, a crook, a spout) is fused
  into one geometry with its colours painted on the vertices. Thirteen
  props, a fountain, a bench and a gardener would otherwise be about two
  hundred small draws, and a split screen draws the board twice.
*/

export type V3 = [number, number, number];

/** One solid piece of something that stands still: a shape, where it goes and its colour. */
export interface Part {
  g: THREE.BufferGeometry;
  p?: V3;
  r?: V3;
  s?: V3 | number;
  c: string;
}

/**
 * Bakes a list of parts into ONE geometry with a colour on every vertex,
 * for a material with `vertexColors`. `at` and `turn` then place the
 * whole thing, the way a group round the parts would. The parts' own
 * geometries are used up and freed here; whoever calls this frees what
 * it returns (useFused does).
 */
export function fuse(parts: Part[], at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]): THREE.BufferGeometry {
  const color = new THREE.Color();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const baked = parts.map(({ g, p, r, s, c }) => {
    pos.set(...(p ?? [0, 0, 0]));
    quat.setFromEuler(euler.set(...(r ?? [0, 0, 0])));
    if (typeof s === 'number') scale.setScalar(s);
    else scale.set(...(s ?? [1, 1, 1]));
    g.applyMatrix4(matrix.compose(pos, quat, scale));
    color.set(c);
    const hue = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < hue.length; i += 3) color.toArray(hue, i);
    g.setAttribute('color', new THREE.BufferAttribute(hue, 3));
    return g;
  });
  const out = mergeGeometries(baked, false);
  for (const g of baked) g.dispose();
  quat.setFromEuler(euler.set(...turn));
  out.applyMatrix4(matrix.compose(pos.set(...at), quat, scale.setScalar(1)));
  return out;
}

/** Several fused geometries as one; the pieces are freed. */
export function fuseAll(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(pieces, false);
  for (const g of pieces) g.dispose();
  return out;
}

/** A geometry built by hand for as long as its component is mounted, and freed with it. */
export function useFused(build: () => THREE.BufferGeometry, deps: React.DependencyList): THREE.BufferGeometry {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(build, deps);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

/** The four shapes nearly everything here is made of. */
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (top: number, bottom: number, h: number, n: number, arc = Math.PI * 2, from = 0) =>
  new THREE.CylinderGeometry(top, bottom, h, n, 1, false, from, arc);
export const ball = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
export const hoop = (r: number, tube: number, n: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, 5, n, arc);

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

/**
 * A flower spire in profile, one unit tall and one in radius, turned
 * into a six-sided solid: a bare stalk, then four whorls of flowers
 * each smaller than the one below, and a budded tip. (It was a plain
 * cone, which close up is a party hat.)
 */
const SPIRE = (
  [
    [0.2, -0.5], [0.2, -0.32],
    [1.0, -0.27], [1.0, -0.17], [0.64, -0.12],
    [0.86, -0.07], [0.86, 0.03], [0.54, 0.08],
    [0.7, 0.12], [0.7, 0.2], [0.42, 0.25],
    [0.52, 0.28], [0.5, 0.35], [0.3, 0.4],
    [0.3, 0.44], [0, 0.5],
  ] as const
).map(([r, y]) => new THREE.Vector2(r, y));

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
        <sphereGeometry args={[1, 8, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.75} />
      </Instanced>
      <Instanced items={spikes}>
        <latheGeometry args={[SPIRE, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </Instanced>
    </group>
  );
}

/**
 * Which side of a bed (or an orchid) the wall is on: see bedPlants. One
 * standing beyond the far wall is against no wall, however near the
 * middle of the board it is.
 */
export const bedWall = (x: number, z = 0): number => (Math.abs(x) < 3.2 && Math.abs(z) < OUT_Z + 0.3 ? -Math.sign(x) : 0);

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
  const iron = useFused(() => {
    const parts: Part[] = [
      { g: cyl(0.1, 0.12, 0.03, 12), p: [0, 0.015, 0], c: IRON },
      { g: cyl(0.02, 0.026, 1.45, 8), p: [0, 0.74, 0], c: IRON },
      // The crook: half a hoop from the post over to the basket, and its curl.
      { g: hoop(BASKET_REACH / 2, 0.018, 14, Math.PI), p: [0, 1.46, BASKET_REACH / 2], r: [0, Math.PI / 2, 0], c: IRON },
      { g: hoop(0.04, 0.014, 10, Math.PI * 1.5), p: [0, 1.42, BASKET_REACH + 0.04], r: [0, Math.PI / 2, 0], c: IRON },
      // The basket itself, of brown fibre.
      { g: new THREE.SphereGeometry(0.19, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), p: [0, 1.2, BASKET_REACH], c: '#8a6d48' },
    ];
    // Three wires from the crook down to the rim.
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + 0.5;
      parts.push({
        g: cyl(0.006, 0.006, 0.3, 4),
        p: [Math.cos(a) * 0.085, 1.325, BASKET_REACH - Math.sin(a) * 0.085],
        r: [0, a, 0.6],
        c: IRON,
      });
    }
    return fuse(parts);
  }, []);
  return (
    <group>
      <mesh geometry={iron}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.6} />
      </mesh>
      <Instanced items={flowers}>
        <sphereGeometry args={[1, 8, 5]} />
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
/** How steeply the big can's spout rises, and how far it is turned from pointing straight along the wall. */
const SPOUT = 0.92;
const CAN_TURN = 0.16;
/** A point `d` out along the spout from its middle, before the can is turned. */
const alongSpout = (d: number): V3 => [0, 0.25 + Math.cos(SPOUT) * d, 0.4 + Math.sin(SPOUT) * d];

export function WateringCan() {
  const can = useFused(() => {
    const DARK = '#8fa09c';
    const along = alongSpout;
    return fuse(
      [
        { g: cyl(0.19, 0.2, 0.36, 16), p: [0, 0.18, 0], c: ZINC },
        { g: cyl(0.207, 0.207, 0.03, 16), p: [0, 0.02, 0], c: DARK },
        { g: cyl(0.207, 0.207, 0.03, 16), p: [0, 0.345, 0], c: DARK },
        // The water inside, and the cover over the front half of the top.
        { g: cyl(0.18, 0.18, 0.02, 16), p: [0, 0.33, 0], c: '#3f7078' },
        { g: cyl(0.195, 0.195, 0.014, 14, Math.PI), p: [0, 0.365, 0], r: [0, -Math.PI / 2, 0], c: '#bccac6' },
        // The spout, rising toward +z, the rose on the end of it, and its brace.
        { g: cyl(0.028, 0.045, 0.56, 8), p: [0, 0.25, 0.4], r: [SPOUT, 0, 0], c: ZINC },
        { g: cyl(0.095, 0.03, 0.08, 12), p: along(0.31), r: [SPOUT, 0, 0], c: DARK },
        { g: cyl(0.088, 0.088, 0.012, 12), p: along(0.355), r: [SPOUT, 0, 0], c: '#d5dfdc' },
        { g: cyl(0.008, 0.008, 0.24, 4), p: [0, 0.3, 0.3], r: [Math.PI / 2 - 0.25, 0, 0], c: DARK },
        // The hoop over the top and the grip down the back.
        { g: hoop(0.15, 0.016, 14, Math.PI), p: [0, 0.36, 0], r: [0, Math.PI / 2, 0], c: DARK },
        { g: hoop(0.11, 0.015, 12, Math.PI), p: [0, 0.2, -0.19], r: [0, -Math.PI / 2, Math.PI / 2], c: DARK },
      ],
      [0, 0, 0],
      [0, CAN_TURN, 0],
    );
  }, []);
  return (
    <mesh geometry={can}>
      <meshStandardMaterial color="#ffffff" vertexColors roughness={0.45} metalness={0.45} />
    </mesh>
  );
}

/* ── the orchid ───────────────────────────────────────────────────── */

/** How high an orchid's flowers are, for the butterflies. */
const ORCHID_TOP = 0.72;
/** The rolled rim of an orchid's pot: the widest it is, before its placement's scale. */
export const ORCHID_POT = 0.185;

/**
 * [which way it points, how long it is] for each of an orchid's five
 * leaves. One standing free folds its leaves out all round the pot. One
 * against a wall is grown the way the plant really grows, in a single
 * fan: three leaves one way along the wall and two the other, the
 * youngest and shortest on top, and none of them pointing at the glass
 * or out into the path.
 */
const LEAVES_FREE: [number, number][] = [0, 1, 2, 3, 4].map((k) => [k * 1.3 + 0.6, 0.2 + (k % 3) * 0.035]);
const LEAVES_WALL: [number, number][] = [
  [0.12, 0.27],
  [Math.PI - 0.1, 0.24],
  [-0.16, 0.2],
  [Math.PI + 0.14, 0.19],
  [0.03, 0.12],
];

/**
 * The quarter turn an orchid against a wall is given: its stem then
 * arches ALONG the wall, toward the far end on the left of the board and
 * toward the player on the right, and its fan of leaves lies along the
 * wall with it. (`wall` is bedWall's: +1 with the wall on the plant's +x
 * side, -1 with it on the other, 0 standing free.) Turned this way the
 * plant's own +z is always the side the wall is on, and -z the path.
 */
const orchidTurn = (wall: number): number => (wall * Math.PI) / 2;

/**
 * An orchid's leaves and flowers, as the Orchid below draws them: in the
 * prop's own space, already turned for the wall it stands against. Out
 * here on its own so that the test which walks the gardener past every
 * orchid measures the plant that is drawn and not a guess at it
 * (tests/butterflyhouse.test.ts; the first orchids were tested as a disc
 * the size of the pot, and he walked through their flowers).
 */
export function orchidParts(color = '#fbeef5', wall = 0): { leaves: Placement[]; petals: Placement[] } {
  const turn = orchidTurn(wall);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  /** A point of the unturned plant, turned. */
  const at = (x: number, y: number, z: number): V3 => [x * cos + z * sin, y, -x * sin + z * cos];
  const leaves: Placement[] = [];
  const petals: Placement[] = [];
  for (const [k, [a, long]] of (wall === 0 ? LEAVES_FREE : LEAVES_WALL).entries()) {
    leaves.push({
      // Each a little higher than the one before where they lie over one another in the fan.
      position: at(Math.cos(a) * long * 0.7, wall === 0 ? 0.3 + (k % 2) * 0.02 : 0.295 + k * 0.011, Math.sin(a) * long * 0.7),
      rotation: [0, turn - a, -0.22],
      scale: [long, 0.016, 0.058],
      color: k % 2 ? GREEN[2] : GREEN[0],
    });
  }
  // The stem arches over toward +x (before the turn); the flowers sit
  // along the far half of the arch, the first to open the biggest and
  // the last still a bud. They face alternately to either side of the
  // stem, and against a wall the ones on the path's side keep closer to
  // it, so that the gardener's hat goes by and not through.
  const [near, far] = wall === 0 ? [-0.03, 0.03] : [-0.015, 0.045];
  for (let k = 0; k < 5; k++) {
    const th = 1.4 - k * 0.35;
    const x = 0.2 + 0.2 * Math.cos(th);
    const y = 0.52 + 0.2 * Math.sin(th) + 0.012;
    const z = k % 2 ? far : near;
    if (k === 4) {
      petals.push({ position: at(x, y, 0), scale: 0.028, color: '#cfe0a8' });
      continue;
    }
    const size = 0.078 - k * 0.012;
    petals.push({ position: at(x, y, z), scale: [size, size * 0.42, size], color });
    petals.push({ position: at(x + 0.01, y + 0.014, z), scale: size * 0.36, color: '#c8609e' });
  }
  return { leaves, petals };
}

/**
 * An orchid in a clay pot: strap leaves folded out over the rim, a cane,
 * and one arching stem with five flowers along it, the lowest open the
 * widest, each with a darker lip. Against a wall (`wall`, as a bed has)
 * it is turned to lie along it: see orchidTurn.
 */
export function Orchid({ color = '#fbeef5', wall = 0 }: { color?: string; wall?: number }) {
  const { leaves, petals } = useMemo(() => orchidParts(color, wall), [color, wall]);
  const pot = useFused(
    () =>
      fuse(
        [
          { g: cyl(0.17, 0.12, 0.24, 12), p: [0, 0.12, 0], c: CLAY[0] },
          { g: cyl(ORCHID_POT, 0.18, 0.045, 12), p: [0, 0.25, 0], c: CLAY[1] },
          { g: cyl(0.155, 0.155, 0.012, 12), p: [0, 0.268, 0], c: '#6b5a44' },
          // The cane, and the stem tied to it and arching over.
          { g: cyl(0.01, 0.01, 0.46, 5), p: [-0.02, 0.48, 0], c: '#c9b07a' },
          { g: cyl(0.012, 0.012, 0.25, 5), p: [0, 0.395, 0], c: GREEN[2] },
          { g: hoop(0.2, 0.011, 14, Math.PI), p: [0.2, 0.52, 0], c: GREEN[2] },
        ],
        [0, 0, 0],
        [0, orchidTurn(wall), 0],
      ),
    [wall],
  );
  return (
    <group>
      <mesh geometry={pot}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.88} />
      </mesh>
      <Instanced items={leaves}>
        <sphereGeometry args={[1, 8, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.45} />
      </Instanced>
      <Instanced items={petals}>
        <sphereGeometry args={[1, 8, 5]} />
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
        <sphereGeometry args={[1, 8, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </Instanced>
    </>
  );
}

/* ── the palms on the far corners ─────────────────────────────────── */

/** storeBoards.tsx's own scatter, so the fronds fall the way they did when the palm was first drawn there. */
const h1 = (n: number): number => {
  const s = Math.sin(n * 91.345 + 47.853) * 43758.5453;
  return s - Math.floor(s);
};

/** How high a palm's crown is above the top of the wall, and where its trunk stands on the pier. */
const CROWN = 1.0;
const PALM_AT: V3 = [0.03, 0, 0.01];

/**
 * A palm's eleven fronds: which way each leaves the crown, how far it
 * reaches and how much its tip droops. No two the same. The palm is
 * drawn from this list and a butterfly lands on it from the same one.
 */
function palmFronds(): { a: number; reach: number; droop: number }[] {
  const N = 11;
  const out: { a: number; reach: number; droop: number }[] = [];
  for (let i = 0; i < N; i++) {
    out.push({
      a: (i / N) * Math.PI * 2 + (h1(i + 40) - 0.5) * 0.4,
      reach: 0.5 + h1(i + 50) * 0.22,
      droop: 0.03 + h1(i + 60) * 0.1,
    });
  }
  return out;
}

/**
 * A far corner of the Butterfly House (storeBoards.tsx draws one on each):
 * a tall palm in a big clay pot, standing on a pier of pale stone.
 * Eleven fronds, no two the same length, each arching up from the crown
 * in four lengths and drooping at its tip, with a paler rib down the middle; one
 * instanced draw for all of them, and one fused geometry for the pier,
 * the pot and the trunk.
 */
export function PalmCorner({ theme }: { theme: ArenaTheme }) {
  const fronds = useMemo(() => {
    const items: Placement[] = [];
    // Four lengths to a frond: narrow where it leaves the crown, widest a third of the way out, a point at the tip.
    const WIDTH = [0.14, 0.19, 0.16, 0.08];
    for (const [i, { a, reach, droop }] of palmFronds().entries()) {
      const pts: [number, number][] = [
        [0.02, 0],
        [reach * 0.3, 0.17 - droop * 0.2],
        [reach * 0.58, 0.21 - droop * 0.6],
        [reach * 0.83, 0.14 - droop * 1.3],
        [reach, 0.0 - droop * 2.4],
      ];
      const green = i % 3 === 0 ? '#6bb05a' : i % 3 === 1 ? theme.tower.roof : '#3f8442';
      for (let k = 0; k < 4; k++) {
        const [r0, y0] = pts[k];
        const [r1, y1] = pts[k + 1];
        const rm = (r0 + r1) / 2;
        const len = Math.hypot(r1 - r0, y1 - y0);
        const pitch = Math.atan2(y1 - y0, r1 - r0);
        const position: V3 = [Math.cos(a) * rm, CROWN + (y0 + y1) / 2, -Math.sin(a) * rm];
        items.push({ position, rotation: [0, a, pitch], scale: [len * 1.1, 0.014, WIDTH[k]], color: green });
        items.push({ position: [position[0], position[1] + 0.009, position[2]], rotation: [0, a, pitch], scale: [len * 1.1, 0.008, 0.022], color: '#a9d98a' });
      }
    }
    return items;
  }, [theme.tower.roof]);
  const standing = useFused(
    () =>
      fuse([
        // The pier, down to the ground, and its cap.
        { g: box(0.6, wallHeight, 0.6), p: [0, -wallHeight / 2 + 0.01, 0], c: '#ddd6c4' },
        { g: box(0.68, 0.08, 0.68), p: [0, 0.04, 0], c: '#ece6d6' },
        // The pot: a saucer, the body, a rolled rim, dark soil.
        { g: cyl(0.25, 0.23, 0.03, 16), p: [0, 0.095, 0], c: '#a85a36' },
        { g: cyl(0.26, 0.18, 0.36, 16), p: [0, 0.28, 0], c: theme.tower.body },
        { g: cyl(0.285, 0.275, 0.06, 16), p: [0, 0.455, 0], c: '#c26f45' },
        { g: cyl(0.24, 0.24, 0.012, 16), p: [0, 0.49, 0], c: '#4a382c' },
        // The trunk, leaning a little, ringed where old fronds were cut.
        { g: cyl(0.05, 0.075, 0.5, 8), p: [0.015, 0.72, 0.01], r: [0.04, 0, -0.06], c: '#7a5a3c' },
        ...[0.6, 0.72, 0.84].map(
          (y): Part => ({
            g: cyl(0.068 - (y - 0.6) * 0.05, 0.072 - (y - 0.6) * 0.05, 0.025, 8),
            p: [0.015 + (y - 0.72) * 0.06, y, 0.01],
            c: '#5e4630',
          }),
        ),
        { g: ball(0.07, 8, 6), p: [0.03, CROWN, 0.01], c: '#3f8442' },
      ]),
    [theme.tower.body],
  );
  return (
    <group position={[0, wallHeight, 0]}>
      <mesh geometry={standing}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.92} />
      </mesh>
      <group position={PALM_AT}>
        <Instanced items={fronds}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#ffffff" roughness={0.75} />
        </Instanced>
      </group>
    </group>
  );
}

/* ── where a butterfly may land ───────────────────────────────────── */

const { innerWidth, innerDepth, wallThickness, wallHeight } = TUNING.tray;
const HALF_W = innerWidth / 2;
const OUT_X = HALF_W + wallThickness;
const OUT_Z = innerDepth / 2 + wallThickness;

/** A place a butterfly can sit: a point in the world. */
export type Perch = readonly [x: number, y: number, z: number];

/**
 * No part of a butterfly's wing is further from the middle of its body
 * than this, whatever its kind and size and whichever way it faces
 * (butterflyLife.tsx holds every one to it, measured round the outline
 * of the wing as it is drawn).
 */
export const WING_REACH = 0.31;

/**
 * Lower than this a butterfly is BESIDE the glass and not above it: the
 * walls are 1.4 high and their little roofs come to a ridge a hand
 * higher. Whatever it sits on down there has to be a wing's reach
 * outside the wall's outer face, or it sits with a wing inside the wall
 * and the game's camera sees half a butterfly under the eave.
 */
export const ROOF_TOP = wallHeight + 0.3;
/** The nearest to the middle of the board that a place beside a long wall may be. */
export const BESIDE = OUT_X + WING_REACH + 0.005;

/** No two landing places are closer than this, seen from above: two butterflies sitting are then always two butterflies. */
export const APART = 0.36;

/** `x`, moved out from a long wall if need be to where a butterfly sitting beside it has room for both wings. */
const beside = (x: number, z: number): number =>
  Math.abs(z) < OUT_Z + WING_REACH && Math.abs(x) < BESIDE ? Math.sign(x) * BESIDE : x;

/**
 * How far along a wall's ridge its k-th glazing bar stands. These are
 * GlasshouseWall's own sums (storeBoards.tsx), done again here because
 * a ball finial sits on every third bar and a butterfly sits on the ball.
 */
const glazingBar = (length: number, inset: number, k: number): number => {
  const span = length - inset * 2;
  return inset + (k * span) / Math.round(span / 0.36);
};
/** The ridge stands this far outside the middle of the wall top, and the top of a finial this high. */
const RIDGE_OUT = wallThickness / 2 + 0.085;
const FINIAL_TOP = wallHeight + 0.25 + 0.1 + 0.024;

/**
 * Every place a butterfly may land that the board itself provides:
 *
 * - the flowers of the beds, baskets and orchids the theme places, and
 *   the rose of the big watering can, all worked out from the same
 *   seeds and sizes the props are drawn from, so that a butterfly sits
 *   ON the thing and not beside it;
 * - ball finials along the ridges of the walls' little roofs;
 * - two fronds of each palm;
 * - the flowers on the jail's upper shelf;
 * - the bowls on the retreat's posts and the clipped balls of box on the
 *   two near corners.
 *
 * (butterflyLife.tsx adds the plate of fruit, the fountain and a lily
 * pad, which are its own.)
 *
 * None is over the tray. And none is hard against the glass. Along the
 * two long walls the strip between the wall and the gardener's path is
 * narrower than a butterfly is wide, so down there a place is always a
 * wing's reach out from the wall's face (BESIDE):
 *
 * - a bed built against a wall lends only the two end plants of its
 *   front row, and the butterfly sits on the path side of each. Its
 *   back row of spires stands a finger from the glass, and the middle
 *   of the front row is where the gardener's can comes down when he
 *   waters it;
 * - a basket against a wall is sat on at its outer side;
 * - an orchid against a wall is not sat on at all: a butterfly on its
 *   flowers would have one wing in the glass or the other in the
 *   gardener's hat. The orchids standing free beyond the far wall are.
 */
export function butterflyPerches(): Perch[] {
  const out: Perch[] = [];
  for (const p of ARENA_THEMES.butterflyhouse.props) {
    const s = p.scale ?? 1;
    const wall = bedWall(p.x, p.z);
    if (p.kind === 'borderBed') {
      for (const [k, plant] of bedPlants(p.x * 13 + p.z * 7, wall).entries()) {
        if (wall === 0) {
          // Standing free: the spires and the mounds in flower, whichever are far enough apart.
          if (plant.kind !== 2) out.push([p.x + plant.x * s, (plant.top + 0.01) * s, p.z + plant.z * s]);
          continue;
        }
        // Against a wall: the first and the last plant of the front row (plants 3 to 6).
        if (k !== 3 && k !== 6) continue;
        const stem = p.x + plant.x * s;
        const x = beside(stem, p.z);
        // How far round the mound's shoulder that is, and so how high.
        const round = Math.min(0.11, Math.abs(x - stem) / s);
        const y = plant.kind === 1 ? BED_SOIL + 0.05 + 0.085 * Math.sqrt(1 - (round / 0.125) ** 2) + 0.016 : BED_SOIL + 0.062;
        out.push([x, y * s, p.z + plant.z * s]);
      }
    } else if (p.kind === 'hangingBasket') {
      const x = beside(p.x, p.z);
      // Down the dome of flowers from its top, if it has had to move out.
      const round = Math.abs(x - p.x) / s / 0.19;
      out.push([x, (BASKET_TOP + 0.02 - 0.1 * round * round) * s, p.z + BASKET_REACH * s]);
    } else if (p.kind === 'orchid') {
      if (wall === 0) out.push([p.x + 0.234 * s, (ORCHID_TOP + 0.05) * s, p.z - 0.03 * s]);
    } else if (p.kind === 'wateringCan') {
      // The top of the rim of the rose on the end of the spout.
      const [, y, z] = alongSpout(0.355);
      const rim: V3 = [0, y + 0.088 * Math.sin(SPOUT) * 0.9, z - 0.088 * Math.cos(SPOUT) * 0.9];
      const pz = p.z + Math.cos(CAN_TURN) * rim[2] * s;
      out.push([beside(p.x + Math.sin(CAN_TURN) * rim[2] * s, pz), (rim[1] + 0.012) * s, pz]);
    }
  }
  // Finials on the ridges of the two long walls: four each, and no two
  // of them level with each other across the board.
  for (const k of [3, 9, 15, 24]) out.push([-(HALF_W + RIDGE_OUT), FINIAL_TOP + 0.008, -OUT_Z + glazingBar(OUT_Z * 2, 0.37, k)]);
  for (const k of [6, 12, 18, 21]) out.push([HALF_W + RIDGE_OUT, FINIAL_TOP + 0.008, -OUT_Z + glazingBar(OUT_Z * 2, 0.37, k)]);
  // The palms on the far corners: the two fronds of each that reach
  // furthest out from the board, at the knuckle where a frond is highest.
  for (const sx of [-1, 1]) {
    const picked: Perch[] = [];
    const outward = palmFronds()
      // Not one that leans in over the jail.
      .filter((f) => sx * Math.cos(f.a) > -0.2)
      .map((f) => ({ f, out: sx * Math.cos(f.a) + Math.sin(f.a) }))
      .sort((a, b) => b.out - a.out);
    for (const { f } of outward) {
      const r = f.reach * 0.58;
      const at: Perch = [
        sx * OUT_X + PALM_AT[0] + Math.cos(f.a) * r,
        wallHeight + CROWN + 0.21 - f.droop * 0.6 + 0.03,
        -OUT_Z + PALM_AT[2] - Math.sin(f.a) * r,
      ];
      if (picked.every((q) => Math.hypot(q[0] - at[0], q[2] - at[2]) >= APART)) picked.push(at);
      if (picked.length === 2) break;
    }
    out.push(...picked);
  }
  // The jail's upper shelf, behind the row.
  const jailY = TUNING.prison.platformHeight;
  const jailZ = JAIL_SLOTS[0].z;
  for (const x of [-1.9, -1.1, 0.5, 1.7]) out.push([x, jailY + 0.98, jailZ - 0.8]);
  // In front of the board: three finials on the near wall's ridge (the
  // three nearest the middle, so that a flight from one to the fountain
  // goes between the two middle pads and not over a figure), the bowls
  // of flowers on the retreat's posts, and the clipped ball of box on
  // each near corner.
  for (const k of [3, 6, 9]) out.push([-HALF_W + glazingBar(innerWidth, 0.03, k), FINIAL_TOP + 0.008, innerDepth / 2 + RIDGE_OUT]);
  for (const x of RETREAT_POST_XS) out.push([x, BOWL_TOP, RETREAT_POST_Z]);
  for (const sx of [-1, 1]) out.push([sx * OUT_X, wallHeight + 0.25 + 0.3 + 0.155 + 0.01, OUT_Z]);
  return out;
}
