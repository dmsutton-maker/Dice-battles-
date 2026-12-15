import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { BOOMBOX, COPING, flagAt, GROUND, jit, LEDGE, RAIL, RAMP, RAMP_HALF, RAMP_LIP, RAMP_SKIN, rampHeight, rampPitch, VERT } from './skateparkPlace';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';

/*
  The Skate Park's own pieces (coin shop, built 14 Dec 2026): the quarter
  pipes that are its walls, a deck of pale concrete along the top of each
  with a steel coping on the inside edge and a painted tube rail on the
  outside; the vert ramp's deck on one far corner with its flag, and a
  park lamp on the other with a pair of sneakers thrown over its wire; a
  helmet and a skateboard on the retreat's posts; and what stands about
  the park: the mini ramp, the grind ledge, a bench, a drinking fountain,
  a bike rack with a bike lying beside it, round trees, a row of cones
  and a boombox. The skaters, the scooter, the dog and the notes are the
  life's (skateparkLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a quarter pipe is its deck, its bright coping and the
  curve falling away inside; a skateboard is a long round-ended deck with
  four pale wheels; a helmet is a round with a stripe over it.

  Everything that stands still is fused into one geometry per piece with
  its colors on the vertices, so a piece is one draw call, and every thin
  thing (a seam, a sticker, a painted star) is one flat face and not a
  box. Placed from a hash of where it stands, never the random function,
  so the park is the same every round.

  Colors: concrete greys, steel, plywood, and three paints, a dusty
  coral, a seafoam and a mustard, all duller than the Red, Green, Yellow
  and Orange faces. The painting on the ramps is stars, rings, triangles
  and zigzags: no lettering and no numbers anywhere.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const PI = Math.PI;

export const CONCRETE = '#8e9aa8';
export const DECK = '#aeb8c3';
export const DECK_ALT = '#a2adb9';
export const STEEL = '#e6ebf0';
export const STEEL_DARK = '#8b96a2';
export const CORAL = '#d9806c';
export const SEAFOAM = '#74b8aa';
export const MUSTARD = '#dcaa42';
export const CREAM = '#f1e8d2';
export const PLY = '#d2bb92';
export const PLY_DARK = '#a98f68';
export const GRIP = '#3c4049';
export const LEAF = '#79aa5e';
const INK = '#2c3038';
/** The paints: what the park's shapes, boards and helmets are painted in. None is a face color. */
/** The lavender among the park's paints. */
export const LAVENDER = '#8c7fba';
export const PAINTS = [CORAL, SEAFOAM, MUSTARD, CREAM, LAVENDER];
/** The paints a whole slab is painted in: never the cream, which is what is painted on them. */
const SLAB_PAINTS = [SEAFOAM, CORAL, LAVENDER, MUSTARD];

const tmpColor = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two slabs are quite alike. */
export function tone(hex: string, seed: number, spread = 0.05): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

function Fused({ geo, rough = 0.75 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Which side of the board a piece has been put on, read from the group it is mounted in. */
function useLeft(): [React.RefObject<THREE.Group | null>, boolean | null] {
  const ref = useRef<THREE.Group | null>(null);
  const [left, setLeft] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return [ref, left];
}

/* ── flat faces ───────────────────────────────────────────────────── */

/**
 * The one face of a thin piece that is ever seen: `lid` lies face up,
 * `w` along x and `d` along z; `card` stands upright facing along z.
 * The walls hold some hundreds of thin things, and a box for each would
 * be six faces where one shows.
 */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
const card = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
/** A color made darker or lighter by a factor. */
function shadeOf(hex: string, k: number): string {
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}
/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 14): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
function flatRing(inner: number, outer: number, n: number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, n, 1);
  g.rotateX(-PI / 2);
  return g;
}
/** A five-pointed star, upright and facing along z; `flat` lays it face up. */
export function starGeo(r: number, flat = false): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * PI * 2 + PI / 2;
    const d = i % 2 === 0 ? r : r * 0.46;
    if (i === 0) s.moveTo(Math.cos(a) * d, Math.sin(a) * d);
    else s.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  const g = new THREE.ShapeGeometry(s);
  if (flat) g.rotateX(-PI / 2);
  return g;
}

/** Moves a list of parts as one: turned about the upright by `yaw`, then set down at `at`. */
function moved(parts: Part[], at: V3, yaw = 0, scale = 1, tilt: V3 | null = null): Part {
  const g = fuse(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  if (tilt) {
    g.rotateX(tilt[0]);
    g.rotateZ(tilt[2]);
  }
  if (yaw) g.rotateY(yaw);
  g.translate(at[0], at[1], at[2]);
  return { g };
}

/**
 * A strip of surface that follows a profile: `pts` are [z, y] along it,
 * and the strip is `w` wide across x. Faceted, facing up.
 */
export function ribbon(pts: readonly (readonly [number, number])[], w: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const h = w / 2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [z0, y0] = pts[i];
    const [z1, y1] = pts[i + 1];
    pos.push(-h, y0, z0, -h, y1, z1, h, y1, z1, -h, y0, z0, h, y1, z1, h, y0, z0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/** The side of whatever a profile is the top of: a wall from the ground up to the profile, at `x`. */
function skirt(pts: readonly (readonly [number, number])[], x: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [z0, y0] = pts[i];
    const [z1, y1] = pts[i + 1];
    pos.push(x, 0, z0, x, 0, z1, x, y1, z1, x, 0, z0, x, y1, z1, x, y0, z0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/* ── boards, helmets, cones ───────────────────────────────────────── */

/**
 * A skateboard lying along x on the origin: a deck with round ends,
 * four pale wheels showing either side of it. Right way up it is its
 * black grip tape with a band of its own color across; `flipped`, it is
 * lying on its back the way a board is left, its painted underside up
 * with a star on it, its two steel trucks and its wheels in the air.
 */
export function boardParts(color: string, seed: number, flipped = false): Part[] {
  const L = 0.3;
  const W = 0.1;
  const y = flipped ? 0.012 : 0.05;
  const parts: Part[] = [{ g: box(L, 0.014, W), p: [0, y, 0], c: flipped ? color : PLY_DARK }];
  for (const s of [-1, 1]) parts.push({ g: cyl(W / 2, W / 2, 0.014, 10), p: [s * (L / 2), y, 0], c: flipped ? color : PLY_DARK });
  const top = y + 0.0085;
  if (!flipped) {
    parts.push({ g: lid(L, W), p: [0, top, 0], c: GRIP });
    for (const s of [-1, 1]) parts.push(disc(W / 2, GRIP, [s * (L / 2), top, 0], 10));
    parts.push({ g: lid(0.05, W), p: [(jit(seed, 2) - 0.5) * 0.1, top + 0.002, 0], c: color });
  } else {
    parts.push({ g: starGeo(0.034, true), p: [0, top + 0.001, 0], c: color === CREAM ? CORAL : CREAM });
    for (const s of [-1, 1]) {
      parts.push(disc(W / 2 - 0.012, tone(color, seed + s, 0.12), [s * (L / 2), top + 0.001, 0], 10));
      parts.push({ g: box(0.03, 0.022, W + 0.03), p: [s * 0.13, top + 0.011, 0], c: STEEL_DARK });
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push({ g: cyl(0.024, 0.024, 0.026, 8), p: [sx * 0.13, flipped ? top + 0.026 : 0.024, sz * (W / 2 + 0.008)], r: [PI / 2, 0, 0], c: '#f3ead8' });
    }
  }
  return parts;
}

/**
 * A helmet set down on the origin, its front toward +z: a round shell,
 * a stripe over the top from front to back, two vents either side of
 * it and a little peak.
 */
export function helmetParts(color: string, r = 0.085): Part[] {
  const stripe = color === CREAM ? CORAL : CREAM;
  const parts: Part[] = [
    { g: new THREE.SphereGeometry(r, 12, 6, 0, PI * 2, 0, PI / 2), s: [1, 0.86, 1.14], c: color },
    { g: new THREE.SphereGeometry(r * 1.02, 6, 6, 0, PI * 2, 0, PI / 2), s: [0.26, 0.87, 1.14], c: stripe },
    { g: box(r * 1.1, 0.012, r * 0.5), p: [0, r * 0.2, r * 1.12], r: [0.25, 0, 0], c: color },
    disc(r * 1.0, INK, [0, 0.002, 0], 12),
  ];
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) parts.push({ g: lid(r * 0.16, r * 0.5), p: [s * r * 0.52, r * 0.74, k * r * 0.4], r: [0, 0, -s * 0.6], c: INK });
  }
  return parts;
}

/** A traffic cone standing on the origin: a square foot, the cone, a pale band round it. */
export function coneParts(h = 0.22): Part[] {
  const r = h * 0.36;
  return [
    { g: box(r * 2.5, 0.014, r * 2.5), p: [0, 0.007, 0], c: '#c9664c' },
    { g: cone(r, h, 10), p: [0, h / 2 + 0.014, 0], c: '#e0745a' },
    { g: cyl(r * 0.46, r * 0.64, h * 0.2, 10), p: [0, h * 0.56, 0], c: CREAM },
  ];
}

/** A pair of knee pads dropped on the origin: two dark straps, a hard cap of color on each. */
export function padsParts(color: string): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    const at: V3 = [s * 0.085, 0, s * 0.03];
    parts.push({ g: box(0.15, 0.02, 0.1), p: [at[0], 0.01, at[2]], r: [0, s * 0.5, 0], c: GRIP });
    parts.push({ g: new THREE.SphereGeometry(0.052, 8, 4, 0, PI * 2, 0, PI / 2), p: [at[0], 0.018, at[2]], s: [1, 0.6, 0.9], r: [0, s * 0.5, 0], c: color });
  }
  return parts;
}

/** A backpack lying on its back on the origin: a round body, a pocket on it, two straps. */
export function packParts(color: string): Part[] {
  return [
    { g: ball(0.5, 10, 6), p: [0, 0.066, 0], s: [0.21, 0.13, 0.27], c: color },
    { g: ball(0.5, 8, 5), p: [0, 0.105, 0.05], s: [0.14, 0.07, 0.13], c: shadeOf(color, 0.8) },
    { g: lid(0.03, 0.2), p: [-0.05, 0.134, -0.02], c: CREAM },
    { g: lid(0.03, 0.2), p: [0.05, 0.134, -0.02], c: CREAM },
  ];
}

/**
 * A kicker, the little wooden launch ramp a kid carries to the park,
 * lying along x on the origin and rising toward +x: a sloped sheet of
 * plywood with a stripe painted up the middle of it and two chevrons
 * pointing the way, its two sides and its back.
 */
export function kickerParts(color: string): Part[] {
  const L = 0.46;
  const W = 0.3;
  const Hk = 0.15;
  const slope: [number, number][] = [[-L / 2, 0.004], [-L / 6, Hk / 3], [L / 6, (Hk * 2) / 3], [L / 2, Hk]];
  const up = (g: THREE.BufferGeometry) => {
    // `ribbon` runs along z: a kicker lies along x.
    g.rotateY(PI / 2);
    return g;
  };
  const tilt = Math.atan2(Hk, L);
  const parts: Part[] = [
    { g: up(paintByFace(ribbon(slope, W), (_x, y) => (y > Hk * 0.66 ? '#c8b188' : y > Hk * 0.33 ? PLY : '#dcc69e'))) },
    { g: up(ribbon(slope, 0.07)), p: [0, 0.003, 0], c: color },
    { g: box(0.012, Hk, W), p: [L / 2, Hk / 2, 0], c: PLY_DARK },
    { g: lid(0.03, W), p: [L / 2 - 0.012, Hk + 0.002, 0], c: STEEL },
  ];
  for (const sz of [-1, 1]) {
    parts.push({ g: up(skirt(slope, sz * (W / 2))), c: PLY_DARK });
    // A chevron either side of the stripe, lying on the slope.
    for (const k of [-1, 1]) parts.push({ g: lid(0.1, 0.028), p: [0.02, Hk / 2 + 0.008, sz * 0.085 + k * 0.014], r: [0, k * sz * 0.7, tilt], c: CREAM });
  }
  return parts;
}

/* ── the quarter pipes ────────────────────────────────────────────── */

/**
 * The four walls, along the middle of the wall top. The long walls own
 * the corners; the short ones fill between the long walls' inner faces.
 * `n` points out of the tray, `t` along the wall.
 */
interface Run {
  id: number;
  ax: number;
  az: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  len: number;
  long: boolean;
}

const RUNS: Run[] = [
  { id: 0, ax: -CX, az: -OUT_Z, tx: 0, tz: 1, nx: -1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 1, ax: CX, az: -OUT_Z, tx: 0, tz: 1, nx: 1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 2, ax: -halfW, az: -CZ, tx: 1, tz: 0, nx: 0, nz: -1, len: innerWidth, long: false },
  { id: 3, ax: -halfW, az: CZ, tx: 1, tz: 0, nx: 0, nz: 1, len: innerWidth, long: false },
];

const on = (run: Run, s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];
const yawOf = (run: Run) => Math.atan2(-run.tz, run.tx);

/** How many slabs of deck a long wall and a short wall have. */
export const BAYS_LONG = 10;
export const BAYS_SHORT = 5;
/** How high the coping's top is above the wall's own top, and the rail's. */
export const COPING_R = 0.036;
export const RAIL_Y = 0.36;
type DeckThing = 'board' | 'flipped' | 'helmet' | 'pads' | 'kicker' | 'cone' | 'pack' | 'bottle';
/**
 * What has been left lying on each slab of deck (review, 14 Dec 2026:
 * the wall tops were tidy and sparse). The two long walls are set out
 * alike, counted from the far end, where the first slab is kept clear
 * for the vert ramp and the lamp's wire; the two ends each have their
 * own run. A slab has one big thing on it and, where there is room
 * beside it, a small one.
 */
export const LONG_THINGS: readonly DeckThing[] = ['helmet', 'board', 'pads', 'flipped', 'kicker', 'board', 'cone', 'pack', 'flipped'];
export const FAR_THINGS: readonly DeckThing[] = ['board', 'helmet', 'flipped', 'pads', 'board'];
export const NEAR_THINGS: readonly DeckThing[] = ['flipped', 'cone', 'board', 'helmet', 'pack'];
export const DECK_THINGS: readonly DeckThing[] = [...LONG_THINGS, ...FAR_THINGS, ...NEAR_THINGS, 'bottle'];
/**
 * How each slab of deck is finished, slab by slab along a wall: bare
 * concrete, painted a color with a shape or two on it, or painted in
 * checkers. A park paints its decks; bare slabs all round were plain.
 */
export const SLAB_FINISH = ['paint', 'bare', 'checker', 'bare', 'paint', 'bare', 'checker', 'bare', 'paint', 'bare'] as const;
/** What is painted on a panel of the ramps, panel by panel. */
export const MURAL_SHAPES = ['star', 'ring', 'triangle', 'zigzag', 'dots', 'star', 'bolt'] as const;
/** The curve of a quarter pipe, as shades from the foot of the wall to its top: darker where it is still nearly floor, paler as it turns up into the light. */
export const CURVE_SHADES = ['#63586f', '#70667c', '#7f778a', '#908b9a', '#a19eab', '#b1b1bc'];

/** Where each slab of a wall is: its middle along the wall, and how long it is. */
function baysOf(run: Run): { mid: number; len: number; k: number }[] {
  const from = run.long ? wallThickness : 0;
  const to = run.len - from;
  const n = run.long ? BAYS_LONG : BAYS_SHORT;
  const len = (to - from) / n;
  return Array.from({ length: n }, (_v, k) => ({ mid: from + (k + 0.5) * len, len, k }));
}

/** One painted shape of the mural, upright on the origin and facing along z, about `size` across. */
function muralShape(kind: (typeof MURAL_SHAPES)[number], size: number, color: string, other: string): Part[] {
  switch (kind) {
    case 'star':
      return [{ g: starGeo(size * 0.6), c: color }];
    case 'ring':
      return [{ g: new THREE.RingGeometry(size * 0.3, size * 0.5, 14, 1), c: color }, { g: new THREE.CircleGeometry(size * 0.14, 8), c: other }];
    case 'triangle':
      return [{ g: new THREE.CircleGeometry(size * 0.56, 3), r: [0, 0, PI / 2], c: color }];
    case 'zigzag': {
      const parts: Part[] = [];
      for (let i = 0; i < 4; i++) parts.push({ g: card(size * 0.36, size * 0.11), p: [(i - 1.5) * size * 0.25, 0, 0], r: [0, 0, i % 2 ? -0.8 : 0.8], c: color });
      return parts;
    }
    case 'dots':
      return [-1, 0, 1].map((i) => ({ g: new THREE.CircleGeometry(size * (0.17 - Math.abs(i) * 0.03), 10), p: [i * size * 0.38, i * size * 0.1, 0] as V3, c: i ? color : other }));
    case 'bolt':
    default:
      return [
        { g: card(size * 0.2, size * 0.62), p: [size * 0.07, size * 0.2, 0], r: [0, 0, -0.5], c: color },
        { g: card(size * 0.2, size * 0.62), p: [-size * 0.07, -size * 0.2, 0], r: [0, 0, -0.5], c: color },
        { g: card(size * 0.42, size * 0.15), c: color },
      ];
  }
}

/**
 * The quarter pipes. Seen from above, which is how they are seen, each
 * wall is the deck of a ramp: slabs of pale concrete with a joint
 * between, a bright steel coping along the inside edge where the curve
 * begins, a painted tube rail on posts along the outside edge, a
 * block of coral or seafoam paint along the lip of every slab, and what skaters leave on a deck:
 * a board, a board on its back, a helmet, a cone, a water bottle, a
 * star somebody painted. The inner faces a player can see (the far
 * wall's and the two long walls') are the curve itself, shaded from the
 * foot to the coping and painted with stars, rings, triangles and
 * zigzags, panel by panel.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top.
 */
export function pipeParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const mid = (from + to) / 2;
    const L = to - from;
    const bays = baysOf(run);
    const top = WH + 0.012;
    // The painted line along the deck, a hand in from the rail.
    parts.push({ g: lid(L, 0.03), p: on(run, mid, T / 2 - 0.075, top + 0.004), r: [0, yaw, 0], c: CREAM });
    for (const bay of bays) {
      const q = run.id * 100 + bay.k * 7.3;
      // The slab: every other one a shade apart, and a joint between it and the next.
      parts.push({ g: lid(bay.len, T), p: on(run, bay.mid, 0, top), r: [0, yaw, 0], c: tone(bay.k % 2 ? DECK : DECK_ALT, q, 0.02) });
      if (bay.k > 0) parts.push({ g: lid(0.014, T - 0.05), p: on(run, bay.mid - bay.len / 2, 0, top + 0.003), r: [0, yaw, 0], c: STEEL_DARK });
      // The rail's post, at the slab's corner.
      parts.push({ g: cyl(0.016, 0.016, RAIL_Y, 5), p: on(run, bay.mid - bay.len / 2 + 0.02, T / 2 - 0.035, WH + RAIL_Y / 2), c: MUSTARD });
      // How the slab is finished. The near wall is set out the other way round from the far one.
      const finish = SLAB_FINISH[(run.long ? bay.k : run.id === 2 ? bay.k + 1 : bay.k + 3) % SLAB_FINISH.length];
      // Between the coping's shadow and the painted line by the rail: what a slab's paint covers, and where its middle is.
      const PW = 0.27;
      const PO = 0.012;
      const lipColor = (bay.k + run.id) % 2 ? CORAL : SEAFOAM;
      if (finish === 'bare') {
        // A block of paint along the lip, behind the coping: coral, seafoam, coral, the way a bowl's edge is painted.
        parts.push({ g: lid(bay.len - 0.1, 0.07), p: on(run, bay.mid, -(T / 2) + 0.15, top + 0.004), r: [0, yaw, 0], c: lipColor });
      } else if (finish === 'paint') {
        // The whole slab painted, and on the paint a star with a ring either side of it, or a ring between two stars.
        const paint = SLAB_PAINTS[Math.floor(bay.k / 2 + run.id * 3 + (run.long ? 0 : 1)) % SLAB_PAINTS.length];
        const ink = paint === MUSTARD ? LAVENDER : paint === LAVENDER ? MUSTARD : CREAM;
        parts.push({ g: lid(bay.len - 0.08, PW), p: on(run, bay.mid, PO, top + 0.004), r: [0, yaw, 0], c: tone(paint, q, 0.03) });
        // (The first slab of a long wall is under the vert ramp or the lamp's wire: its paint is all that is on it.)
        if (!(run.long && bay.k === 0)) {
          for (const e of [-1, 1]) {
            const where = on(run, bay.mid + e * (bay.len / 2 - 0.16), PO, top + 0.007);
            if ((bay.k + run.id) % 2) parts.push({ g: starGeo(0.085, true), p: where, r: [0, yaw + e * 0.4, 0], c: ink });
            else parts.push({ g: flatRing(0.045, 0.08, 12), p: where, c: ink });
          }
        } else {
          parts.push({ g: starGeo(0.11, true), p: on(run, bay.mid, PO, top + 0.007), r: [0, yaw + 0.3, 0], c: ink });
        }
      } else {
        // Checkers: three rows of squares, dark on cream, the length of the slab.
        const SQ = PW / 3;
        const n = Math.max(2, Math.floor((bay.len - 0.08) / SQ));
        const len = n * SQ;
        parts.push({ g: lid(len, PW), p: on(run, bay.mid, PO, top + 0.004), r: [0, yaw, 0], c: CREAM });
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < 3; j++) {
            if ((i + j) % 2) continue;
            parts.push({ g: lid(SQ, SQ), p: on(run, bay.mid - len / 2 + (i + 0.5) * SQ, PO + (j - 1) * SQ, top + 0.006), r: [0, yaw, 0], c: GRIP });
          }
        }
      }
      // What is lying on it.
      const things = run.long ? LONG_THINGS : run.id === 2 ? FAR_THINGS : NEAR_THINGS;
      // Nothing on the first slab of a long wall: the vert ramp comes down onto one, the lamp's wire is over the other.
      if (run.long && bay.k === 0) continue;
      const thing = things[(run.long ? bay.k - 1 : bay.k) % things.length];
      const lift = finish === 'bare' ? 0.006 : 0.01;
      // The big thing sits toward one end of the slab, which leaves the other end for a small one.
      const end = jit(q, 9) > 0.5 ? 1 : -1;
      const at = on(run, bay.mid + end * 0.17 + (jit(q, 1) - 0.5) * 0.08, (jit(q, 2) - 0.5) * 0.04 + 0.03, top + lift);
      const turn = yaw + (jit(q, 4) - 0.5) * 0.5;
      const paint = PAINTS[Math.floor(jit(q, 5) * PAINTS.length)];
      switch (thing) {
        case 'board':
          parts.push(moved(boardParts(paint, q), at, turn, 1.45));
          break;
        case 'flipped':
          parts.push(moved(boardParts(paint, q, true), at, turn, 1.45));
          break;
        case 'helmet':
          parts.push(moved(helmetParts(paint, 0.118), at, turn + PI / 2));
          break;
        case 'cone':
          parts.push(moved(coneParts(0.21), at));
          break;
        case 'pads':
          parts.push(moved(padsParts(paint === CREAM ? CORAL : paint), at, turn, 1.25));
          break;
        case 'pack':
          parts.push(moved(packParts(paint === CREAM ? SEAFOAM : paint), at, turn + PI / 2, 0.95));
          break;
        case 'kicker':
          parts.push(moved(kickerParts(CORAL), on(run, bay.mid + end * 0.1, 0.03, top + lift), yaw + (end > 0 ? 0 : PI), 1.0));
          break;
        default:
          break;
      }
      // The small thing at the slab's other end: a water bottle, a helmet, a pair of pads or a star somebody painted.
      if (thing === 'kicker') continue;
      const small = on(run, bay.mid - end * (bay.len / 2 - 0.2), 0.04 + (jit(q, 11) - 0.5) * 0.05, top + lift);
      const second = PAINTS[Math.floor(jit(q, 12) * PAINTS.length)];
      const pick = Math.floor(jit(q, 13) * 4);
      if (thing === 'board' || thing === 'flipped') {
        if (pick < 2) parts.push(moved(helmetParts(second, 0.1), small, turn + 1));
        else parts.push(moved(padsParts(second === CREAM ? MUSTARD : second), small, turn + 0.8, 1.1));
      } else if (pick === 0 && finish === 'bare') {
        parts.push({ g: starGeo(0.1, true), p: small, r: [0, turn, 0], c: second === CREAM ? CORAL : second });
      } else if (pick === 1 && finish === 'bare') {
        parts.push({ g: flatRing(0.055, 0.1, 14), p: small, c: second === CREAM ? MUSTARD : second });
      } else {
        parts.push({ g: cyl(0.03, 0.035, 0.12, 8), p: [small[0], small[1] + 0.06, small[2]], c: '#bfe0ea' });
        parts.push({ g: cyl(0.021, 0.021, 0.026, 8), p: [small[0], small[1] + 0.13, small[2]], c: second });
      }
    }
    // The last post, and the rail: two tubes, the top one a hand's width proud of the other.
    parts.push({ g: cyl(0.016, 0.016, RAIL_Y, 5), p: on(run, to - 0.02, T / 2 - 0.035, WH + RAIL_Y / 2), c: MUSTARD });
    for (const y of [RAIL_Y, RAIL_Y * 0.55]) {
      parts.push(rod(on(run, from + 0.02, T / 2 - 0.035, WH + y), on(run, to - 0.02, T / 2 - 0.035, WH + y), 0.014, y === RAIL_Y ? MUSTARD : '#c79636', 0.014, 5));
    }
    // The coping: a steel tube along the inside edge, its shadow on the deck beside it.
    const ca = on(run, from, -(T / 2) + COPING_R - 0.004, WH + COPING_R * 0.7);
    const cb = on(run, to, -(T / 2) + COPING_R - 0.004, WH + COPING_R * 0.7);
    parts.push(rod(ca, cb, COPING_R, STEEL, COPING_R, 8));
    parts.push({ g: lid(L, 0.024), p: on(run, mid, -(T / 2) + COPING_R * 2 + 0.012, top + 0.003), r: [0, yaw, 0], c: '#939eaa' });

    // The curve, on the faces a player ever sees: the inner faces of the far wall and of the two long walls.
    if (run.id === 3) continue;
    const proud = (d: number) => -(T / 2 + d);
    const flatOn: V3 = run.long ? [0, PI / 2, 0] : [0, 0, 0];
    const step = (WH - 0.03) / CURVE_SHADES.length;
    CURVE_SHADES.forEach((shadeOf, i) => {
      parts.push({ g: card(L, step), p: on(run, mid, proud(0.004), step * (i + 0.5)), r: [0, yaw, 0], c: shadeOf });
    });
    for (const bay of bays) {
      const q = run.id * 1000 + bay.k * 37;
      // The panel's seam, and what is painted on it: one big shape and, on some, a smaller one beside it.
      if (bay.k > 0) parts.push({ g: card(0.014, WH - 0.05), p: on(run, bay.mid - bay.len / 2, proud(0.006), WH / 2), r: [0, yaw, 0], c: '#566677' });
      const kind = MURAL_SHAPES[(bay.k * 3 + run.id) % MURAL_SHAPES.length];
      const color = PAINTS[(bay.k + run.id * 2) % PAINTS.length];
      const other = PAINTS[(bay.k + run.id * 2 + 2) % PAINTS.length];
      const size = 0.5 + jit(q, 1) * 0.12;
      const y = 0.62 + (jit(q, 2) - 0.5) * 0.3;
      parts.push({ g: fuse(muralShape(kind, size, color, other)), r: flatOn, p: on(run, bay.mid + (jit(q, 3) - 0.5) * 0.2, proud(0.008), y) });
      if (jit(q, 6) > 0.45) {
        const small = fuse(muralShape(MURAL_SHAPES[(bay.k * 5 + 2) % MURAL_SHAPES.length], 0.2, other, color));
        parts.push({ g: small, r: flatOn, p: on(run, bay.mid + (jit(q, 7) > 0.5 ? 0.3 : -0.3), proud(0.008), y + (jit(q, 8) > 0.5 ? 0.36 : -0.34)) });
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On the flat top of each, right under
  // the camera, a painted star in a painted ring.
  for (const side of [-1, 1]) {
    const y = WH + 0.25;
    parts.push({ g: flatRing(0.19, 0.25, 20), p: [side * CX, y + 0.006, CZ], c: side < 0 ? CORAL : SEAFOAM });
    parts.push({ g: starGeo(0.15, true), p: [side * CX, y + 0.007, CZ], c: side < 0 ? SEAFOAM : CORAL });
  }
  return parts;
}

/** The quarter pipes: one draw call. */
export function QuarterPipes() {
  const geo = useBuilt(() => fuse(pipeParts()));
  return <Fused geo={geo} rough={0.7} />;
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the park's wall under a corner piece: a pier of concrete with a slab on it. Its top is at WH + 0.05. */
function pier(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: CONCRETE },
    { g: box(0.68, 0.05, 0.68), p: [0, WH + 0.025, 0], c: DECK },
  ];
}

/** The mural on the two faces of a pier that a player sees: the one toward the player and the one toward the board. */
function pierMural(inward: number, seed: number): Part[] {
  const parts: Part[] = [];
  const kinds: (typeof MURAL_SHAPES)[number][] = ['star', 'ring', 'zigzag', 'triangle'];
  kinds.forEach((kind, i) => {
    const shape = fuse(muralShape(kind, 0.24, PAINTS[(i + seed) % PAINTS.length], PAINTS[(i + seed + 2) % PAINTS.length]));
    const y = 0.42 + (i % 2) * 0.48 + jit(seed + i, 1) * 0.1;
    if (i < 2) parts.push({ g: shape, p: [(i - 0.5) * 0.26, y, 0.316] });
    else parts.push({ g: shape, p: [inward * 0.316, y, (i - 2.5) * 0.26], r: [0, PI / 2, 0] });
  });
  return parts;
}

/**
 * The vert ramp's deck, on the far left corner: a platform of plywood
 * on a steel frame a step above the wall, a coping along its front
 * edge and the top of the ramp curving down from it onto the deck of
 * the long wall, a painted rail round its back and its outside, a board
 * left on it, and the flag pole in its back corner (the flag is its own
 * piece, below, because it moves).
 */
export function vertDeckParts(): Part[] {
  const base = WH + 0.05;
  const top = WH + VERT.rise;
  const parts: Part[] = [...pier(), ...pierMural(1, 0)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(rod([sx * 0.27, base, sz * 0.27], [sx * 0.27, top, sz * 0.27], 0.022, STEEL_DARK, 0.022, 6));
  parts.push(rod([0.27, base, -0.27], [0.27, top, 0.27], 0.012, STEEL_DARK, 0.012, 4));
  parts.push(rod([-0.27, base, 0.29], [0.27, top, 0.29], 0.012, STEEL_DARK, 0.012, 4));
  // The platform: three sheets of plywood, a seam between.
  parts.push({ g: box(0.7, 0.04, 0.7), p: [0, top, 0], c: PLY });
  for (const x of [-0.117, 0.117]) parts.push({ g: lid(0.012, 0.68), p: [x, top + 0.022, 0], c: PLY_DARK });
  // The coping, and the top of the ramp falling away from it: upright at the lip, flat where it meets the wall's deck.
  parts.push(rod([-0.33, top + 0.012, 0.35], [0.33, top + 0.012, 0.35], COPING_R, STEEL, COPING_R, 8));
  const R = top - (WH + 0.02);
  const curve: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (PI / 2);
    curve.push([0.35 + R * (1 - Math.cos(a)), top - R * Math.sin(a)]);
  }
  parts.push({ g: paintByFace(ribbon(curve, 0.56), (_x, y) => (y > top - R * 0.5 ? PLY : tone(PLY, 3, 0.08))) });
  for (const x of [-0.28, 0.28]) parts.push({ g: lid(0.014, R), p: [x, WH + 0.024, 0.35 + R / 2], c: PLY_DARK });
  // The rail round the back and the outside.
  const rail = top + 0.28;
  const posts: [number, number][] = [[-0.32, -0.32], [0, -0.32], [0.32, -0.32], [-0.32, 0], [-0.32, 0.32]];
  for (const [x, z] of posts) parts.push({ g: cyl(0.016, 0.016, 0.28, 5), p: [x, top + 0.14, z], c: MUSTARD });
  parts.push(rod([-0.32, rail, -0.32], [0.32, rail, -0.32], 0.016, MUSTARD, 0.016, 5));
  parts.push(rod([-0.32, rail, -0.32], [-0.32, rail, 0.32], 0.016, MUSTARD, 0.016, 5));
  // A board somebody has left, and a star painted on the plywood.
  parts.push(moved(boardParts(SEAFOAM, 11, true), [0.2, top + 0.021, -0.14], 1.1, 0.9));
  parts.push({ g: starGeo(0.09, true), p: [-0.14, top + 0.023, 0.2], r: [0, 0.4, 0], c: CORAL });
  // The flag pole.
  parts.push(rod([VERT.poleX, top, VERT.poleZ], [VERT.poleX, VERT.poleTop, VERT.poleZ], 0.016, STEEL, 0.012, 6));
  parts.push({ g: ball(0.03, 8, 6), p: [VERT.poleX, VERT.poleTop + 0.02, VERT.poleZ], c: MUSTARD });
  return parts;
}

/** How long each third of the flag is, how deep the flag, and how far it is leaned back so that the camera overhead sees its face and not its edge. */
export const FLAG = { part: 0.15, depth: 0.24, lean: 0.95 } as const;

/**
 * The flag: coral, a pale star in the middle of it, in three parts each
 * hinged on the one before so that a ripple runs out along it. Leaned
 * well back: a flag seen from straight overhead is a line.
 */
function Flag() {
  const a = useRef<THREE.Group | null>(null);
  const b = useRef<THREE.Group | null>(null);
  const c = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => {
    const g = new THREE.PlaneGeometry(FLAG.part + 0.004, FLAG.depth);
    g.translate(FLAG.part / 2, -FLAG.depth / 2, 0);
    return g;
  });
  const star = useBuilt(() => {
    const g = starGeo(0.075);
    g.translate(FLAG.part / 2, -FLAG.depth / 2, 0.004);
    return g;
  });
  const tick = useMemo(
    () => (t: number) => {
      if (a.current) a.current.rotation.y = flagAt(t, 0);
      if (b.current) b.current.rotation.y = flagAt(t, 1);
      if (c.current) c.current.rotation.y = flagAt(t, 2);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const band = (i: number) => (
    <mesh geometry={geo}>
      <meshStandardMaterial color={i === 1 ? '#d58672' : CORAL} roughness={0.8} side={THREE.DoubleSide} />
    </mesh>
  );
  return (
    <group position={[VERT.poleX, VERT.poleTop - 0.01, VERT.poleZ]} rotation={[-FLAG.lean, 0, 0]}>
      <group ref={a}>
        {band(0)}
        <group ref={b} position={[FLAG.part, 0, 0]}>
          {band(1)}
          <mesh geometry={star}>
            <meshStandardMaterial color={CREAM} roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
          <group ref={c} position={[FLAG.part, 0, 0]}>
            {band(2)}
          </group>
        </group>
      </group>
    </group>
  );
}

function VertDeck() {
  const geo = useBuilt(() => fuse(vertDeckParts()));
  return (
    <group>
      <Fused geo={geo} rough={0.75} />
      <Flag />
    </group>
  );
}

/** Where the lamp's wire is hung from at each end, and where on it the sneakers hang, from the middle of the corner. */
export const WIRE = { postX: 0.14, postZ: -0.14, stubX: -0.26, stubZ: 0.26, high: WH + 0.78, low: WH + 0.5 } as const;
export const SNEAKERS_AT: V3 = [(WIRE.postX + WIRE.stubX) / 2, (WIRE.high + WIRE.low) / 2 - 0.02, (WIRE.postZ + WIRE.stubZ) / 2];

/**
 * The park lamp, on the far right corner: a pier painted with shapes, a
 * dark post with a round white globe on it, and a wire run from the
 * post down to a short stub across the corner. (The sneakers over the
 * wire are their own piece, below, because they swing.)
 */
export function lampParts(): Part[] {
  const base = WH + 0.05;
  const parts: Part[] = [...pier(), ...pierMural(-1, 2)];
  const POST = '#46525e';
  parts.push({ g: cyl(0.06, 0.08, 0.08, 10), p: [WIRE.postX, base + 0.04, WIRE.postZ], c: POST });
  parts.push(rod([WIRE.postX, base, WIRE.postZ], [WIRE.postX, WH + 0.83, WIRE.postZ], 0.026, POST, 0.02, 8));
  parts.push({ g: cyl(0.05, 0.03, 0.05, 10), p: [WIRE.postX, WH + 0.85, WIRE.postZ], c: POST });
  // The lamp's head, drawn for a camera overhead (review, 14 Dec 2026: it was a few pixels): a wide dark
  // dish, the big pale globe sitting in it, a mustard ring round the globe and a dark cap on its crown.
  parts.push({ g: cyl(0.2, 0.09, 0.05, 16), p: [WIRE.postX, WH + 0.865, WIRE.postZ], c: POST });
  parts.push({ g: flatRing(0.15, 0.2, 18), p: [WIRE.postX, WH + 0.892, WIRE.postZ], c: MUSTARD });
  parts.push({ g: ball(0.155, 16, 10), p: [WIRE.postX, WH + 0.96, WIRE.postZ], s: [1, 0.8, 1], c: '#fff6dc' });
  parts.push({ g: cyl(0.045, 0.06, 0.016, 10), p: [WIRE.postX, WH + 1.086, WIRE.postZ], c: POST });
  parts.push(rod([WIRE.stubX, base, WIRE.stubZ], [WIRE.stubX, WIRE.low, WIRE.stubZ], 0.02, POST, 0.016, 6));
  parts.push({ g: ball(0.026, 8, 6), p: [WIRE.stubX, WIRE.low + 0.01, WIRE.stubZ], c: POST });
  parts.push(rod([WIRE.postX, WIRE.high, WIRE.postZ], [WIRE.stubX, WIRE.low, WIRE.stubZ], 0.007, INK, 0.007, 4));
  // A painted ring on the slab round the foot of the post, and a star beside the stub.
  parts.push({ g: flatRing(0.1, 0.14, 14), p: [WIRE.postX, base + 0.003, WIRE.postZ], c: SEAFOAM });
  parts.push({ g: starGeo(0.085, true), p: [0.16, base + 0.003, 0.2], r: [0, 0.3, 0], c: MUSTARD });
  return parts;
}

/**
 * One sneaker hanging by its lace from the origin, toe down and tipped
 * so that the camera overhead sees its top: a pale sole, a canvas
 * upper, a pale toe cap, and the lace up to the wire.
 */
function sneakerParts(color: string, drop: number, side: number): Part[] {
  const shoe: Part[] = [
    { g: box(0.075, 0.022, 0.2), p: [0, 0.011, 0], c: '#f3ead8' },
    { g: ball(0.5, 10, 7), p: [0, 0.05, -0.02], s: [0.075, 0.09, 0.17], c: color },
    { g: ball(0.5, 8, 6), p: [0, 0.035, 0.07], s: [0.076, 0.062, 0.08], c: '#f6f0e2' },
    disc(0.026, INK, [0, 0.096, -0.055], 8),
  ];
  for (let i = 0; i < 3; i++) shoe.push({ g: lid(0.05, 0.012), p: [0, 0.089 - i * 0.012, -0.005 + i * 0.026], r: [0.4, 0, 0], c: '#fbf8ee' });
  const g = fuse(shoe);
  g.rotateX(0.75);
  g.rotateY(side * 0.5);
  g.translate(side * 0.06, -drop, 0);
  return [{ g }, rod([0, 0, 0], [side * 0.06, -drop + 0.09, -0.02], 0.005, '#fbf8ee', 0.005, 4)];
}

/** How much bigger than life the pair on the wire is drawn. */
export const SNEAKER_SCALE = 1.55;

/** The pair of sneakers thrown over the lamp's wire: they swing a little, slowly. */
function Sneakers() {
  const ref = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => {
    // Half as big again as a kid's sneaker would be (review, 14 Dec 2026: the pair was a few pixels).
    const g = fuse([...sneakerParts(CORAL, 0.15, -1), ...sneakerParts(CORAL, 0.2, 1)]);
    g.scale(SNEAKER_SCALE, SNEAKER_SCALE, SNEAKER_SCALE);
    return g;
  });
  const tick = useMemo(
    () => (t: number) => {
      if (ref.current) ref.current.rotation.z = 0.16 * Math.sin(t * 1.15);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={ref} position={SNEAKERS_AT} rotation={[0, -PI / 4, 0]}>
      <Fused geo={geo} rough={0.85} />
    </group>
  );
}

function ParkLamp() {
  const geo = useBuilt(() => fuse(lampParts()));
  return (
    <group>
      <Fused geo={geo} rough={0.6} />
      <Sneakers />
    </group>
  );
}

/** The far corners: the vert ramp's deck with its flag on the left, the park lamp with the sneakers on its wire on the right. */
export function SkateparkCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <VertDeck /> : <ParkLamp />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const POST_IN = 0.36;
const POST_FORE = 0.3;

/** A helmet on a round stand, seen from straight above. */
export function postHelmetParts(): Part[] {
  return [
    { g: cyl(0.25, 0.25, 0.024, 20), p: [0, 0.012, 0], c: DECK },
    { g: flatRing(0.2, 0.235, 20), p: [0, 0.026, 0], c: SEAFOAM },
    moved(helmetParts(CORAL, 0.17), [0, 0.026, -0.01]),
  ];
}
/** A skateboard on its back on a stand, seen from straight above. */
export function postBoardParts(): Part[] {
  return [
    { g: box(0.62, 0.024, 0.3), p: [0, 0.012, 0], c: DECK },
    { g: lid(0.58, 0.026), p: [0, 0.026, 0.125], c: CORAL },
    { g: lid(0.58, 0.026), p: [0, 0.026, -0.125], c: CORAL },
    moved(boardParts(MUSTARD, 5, true), [0, 0.026, 0], 0, 1.55),
  ];
}

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: a helmet on the left, a
 * skateboard lying on its back on the right. Carried on a bracket in
 * toward the board, because the posts stand at the very edge of what a
 * phone shows.
 */
export function SkateShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const geo = useBuilt(() => {
    const piece = fuse(left ? postHelmetParts() : postBoardParts());
    const dx = left ? POST_IN : -POST_IN;
    piece.translate(dx, 1.3, POST_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, POST_FORE], 0.03, STEEL_DARK, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: STEEL },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.6} />;
}

/* ── what stands about the park ───────────────────────────────────── */

/** Props are mounted on the tray's own zero (ThemedArena.tsx); the ground is a hand lower. This stands a piece on the ground. */
function grounded(parts: Part[]): THREE.BufferGeometry {
  const g = fuse(parts);
  g.translate(0, GROUND, 0);
  return g;
}

/** The mini ramp's riding surface, as points [z, y] from one end to the other. */
export function rampProfile(steps = 44): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const s = -RAMP_HALF + (i / steps) * RAMP_HALF * 2;
    pts.push([s, rampHeight(s)]);
  }
  return pts;
}

/**
 * The mini ramp: a little half pipe of plywood lying along the strip.
 * A flat bottom, a curve up at each end to a short deck, a steel coping
 * along each lip, a seam between every sheet, a painted star in the
 * middle of the flat and a low rail across the back of each deck.
 */
export function miniRampParts(): Part[] {
  const W = RAMP.width;
  const pts = rampProfile();
  const sheet = (z: number) => Math.floor((z + RAMP_HALF) / 0.31);
  // The two decks are painted, one seafoam and one coral: from above a deck is the block of color at each end.
  const surface = (y: number, z: number) => {
    if (y >= RAMP.deck - 0.001) return z < 0 ? SEAFOAM : CORAL;
    // Shaded by how steep it is there as well as lit: from straight above a curve has to be drawn or it is a flat board.
    return shadeOf(tone(sheet(z) % 2 ? PLY : '#c8b188', sheet(z) * 5 + 1, 0.035), 1 - 0.55 * Math.min(1, Math.abs(rampPitch(z)) / 1.1));
  };
  const parts: Part[] = [
    // The slab it stands on.
    { g: lid(W + 0.2, RAMP_HALF * 2 + 0.16), p: [0, 0.005, 0], c: '#c9ccca' },
    { g: paintByFace(ribbon(pts, W), (_x, y, z) => surface(y, z)), p: [0, RAMP_SKIN, 0] },
    // A dark stringer down each side, following the curve: the outline that says the middle is a hollow.
    { g: ribbon(pts, 0.045), p: [-W / 2 + 0.0225, 0.016, 0], c: PLY_DARK },
    { g: ribbon(pts, 0.045), p: [W / 2 - 0.0225, 0.016, 0], c: PLY_DARK },
  ];
  for (const x of [-W / 2, W / 2]) parts.push({ g: skirt(pts, x), p: [0, RAMP_SKIN, 0], c: PLY_DARK });
  // The seam between every sheet of plywood, across the ramp.
  for (let z = -RAMP_HALF + 0.31; z < RAMP_HALF - 0.05; z += 0.31) {
    if (Math.abs(Math.abs(z) - RAMP_LIP) < 0.09) continue;
    parts.push({ g: lid(W - 0.09, 0.016), p: [0, rampHeight(z) + 0.017, z], r: [rampPitch(z), 0, 0], c: PLY_DARK });
  }
  for (const s of [-1, 1]) {
    // The back of each deck, the coping along its lip, and the rail across the back of it.
    parts.push({ g: card(W, RAMP.deck), p: [0, RAMP.deck / 2 + RAMP_SKIN, s * RAMP_HALF], c: PLY_DARK });
    parts.push(rod([-W / 2, RAMP.deck + COPING.up, s * RAMP_LIP], [W / 2, RAMP.deck + COPING.up, s * RAMP_LIP], COPING.r, STEEL, COPING.r, 8));
    // The coping's shadow down the curve below it.
    parts.push({ g: lid(W - 0.09, 0.03), p: [0, rampHeight(RAMP_LIP - 0.052) + 0.017, s * (RAMP_LIP - 0.052)], r: [rampPitch(s * (RAMP_LIP - 0.052)), 0, 0], c: '#7d6a4c' });
    for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) parts.push({ g: cyl(0.014, 0.014, 0.2, 5), p: [x, RAMP.deck + 0.11, s * (RAMP_HALF - 0.03)], c: MUSTARD });
    parts.push(rod([-W / 2 + 0.03, RAMP.deck + 0.21, s * (RAMP_HALF - 0.03)], [W / 2 - 0.03, RAMP.deck + 0.21, s * (RAMP_HALF - 0.03)], 0.014, MUSTARD, 0.014, 5));
    // A star painted on each deck, and a band of cream across the foot of each curve.
    parts.push({ g: starGeo(0.085, true), p: [0, RAMP.deck + 0.016, s * (RAMP_LIP + RAMP.deckLength / 2 - 0.02)], r: [0, 0.3, 0], c: CREAM });
    parts.push({ g: lid(W - 0.09, 0.05), p: [0, 0.017, s * (RAMP.flat - 0.06)], c: CREAM });
  }
  // On the flat: a ring painted round a star.
  parts.push({ g: flatRing(0.15, 0.19, 18), p: [0, 0.017, 0], c: LAVENDER });
  parts.push({ g: starGeo(0.11, true), p: [0, 0.017, 0], r: [0, 0.3, 0], c: CREAM });
  return parts;
}

export function MiniRamp() {
  const geo = useBuilt(() => grounded(miniRampParts()));
  return <Fused geo={geo} rough={0.7} />;
}

/**
 * The grind ledge: a long low block of pale concrete with a steel angle
 * along each top edge and a round steel rail down the middle of its
 * top on four short posts, the dark of board wax along it, on a slab.
 */
export function grindLedgeParts(): Part[] {
  const { length: L, width: W, top, rail } = LEDGE;
  const parts: Part[] = [
    { g: lid(W + 0.26, L + 0.5), p: [0, 0.005, 0], c: '#c9ccca' },
    { g: box(W, top, L), p: [0, top / 2, 0], c: '#b3bcc6' },
    { g: lid(W - 0.08, L - 0.06), p: [0, top + 0.002, 0], c: '#c1c9d1' },
  ];
  for (const s of [-1, 1]) parts.push({ g: lid(0.034, L), p: [s * (W / 2 - 0.017), top + 0.003, 0], c: STEEL });
  for (let i = 0; i < 4; i++) parts.push({ g: cyl(0.014, 0.014, rail - top, 5), p: [0, (top + rail) / 2, ((i + 0.5) / 4 - 0.5) * (L - 0.2)], c: STEEL_DARK });
  parts.push(rod([0, rail - RAIL.down, -L / 2 + RAIL.inset], [0, rail - RAIL.down, L / 2 - RAIL.inset], RAIL.r, STEEL, RAIL.r, 8));
  // Wax and wheel marks along the top, and a star and a ring painted on its side toward the board.
  for (let i = 0; i < 5; i++) parts.push({ g: lid(0.03, 0.2 + jit(i, 1) * 0.2), p: [(jit(i, 2) - 0.5) * 0.16, top + 0.004, (jit(i, 3) - 0.5) * (L - 0.5)], c: '#8f99a4' });
  return parts;
}

export function GrindLedge() {
  const geo = useBuilt(() => grounded(grindLedgeParts()));
  return <Fused geo={geo} rough={0.6} />;
}

/**
 * A park bench facing +z: three slats of wood for a seat and two leaned
 * back for a back, on two concrete ends, somebody's backpack on it and a
 * board leaned against one end.
 */
export function benchParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) parts.push({ g: box(0.07, 0.22, 0.3), p: [s * 0.36, 0.11, 0], c: '#b9c0c6' });
  for (let i = 0; i < 3; i++) parts.push({ g: box(0.86, 0.024, 0.08), p: [0, 0.232, -0.09 + i * 0.095], c: tone(PLY, seed + i, 0.05) });
  for (let i = 0; i < 2; i++) parts.push({ g: box(0.86, 0.075, 0.022), p: [0, 0.32 + i * 0.1, -0.16 - i * 0.035], r: [-0.33, 0, 0], c: tone(PLY, seed + i + 4, 0.05) });
  // The backpack, sat on the seat, and a water bottle beside it.
  const pack = PAINTS[Math.floor(jit(seed, 1) * 3)];
  parts.push({ g: ball(0.5, 10, 7), p: [-0.2, 0.31, 0.0], s: [0.2, 0.17, 0.16], c: pack });
  parts.push({ g: ball(0.5, 8, 5), p: [-0.2, 0.3, 0.07], s: [0.13, 0.1, 0.06], c: tone(pack, 1, 0.2) });
  parts.push({ g: cyl(0.024, 0.026, 0.1, 8), p: [0.02, 0.295, 0.02], c: '#bfe0ea' });
  // The board, lying on the seat's other end.
  parts.push(moved(boardParts(PAINTS[(Math.floor(jit(seed, 1) * 3) + 1) % 3], seed), [0.2, 0.245, 0.01], 0.25 + jit(seed, 5) * 0.3, 0.95));
  return parts;
}

export function SkateBench({ seed, out = 1, across = false }: { seed: number; out?: number; across?: boolean }) {
  const geo = useBuilt(() => {
    const g = fuse(benchParts(seed));
    // Beside the board a bench faces it; beyond the hut it faces the player.
    if (!across) g.rotateY(out * (PI / 2));
    g.translate(0, GROUND, 0);
    return g;
  }, [seed, out, across]);
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * The drinking fountain: a concrete pedestal with a steel bowl on it,
 * water in the bowl and a little arc of it from the spout, a step
 * beside it for whoever cannot reach, and a wet patch on the ground.
 */
export function fountainParts(): Part[] {
  const parts: Part[] = [
    disc(0.3, '#aab3b6', [0.02, 0.005, 0.03], 16),
    { g: cyl(0.12, 0.15, 0.4, 10), p: [0, 0.2, 0], c: '#aeb7c0' },
    { g: cyl(0.21, 0.13, 0.07, 16), p: [0, 0.435, 0], c: STEEL },
    disc(0.17, '#a9dbe8', [0, 0.472, 0], 16),
    disc(0.04, STEEL_DARK, [0.02, 0.474, 0.03], 8),
    { g: cyl(0.02, 0.02, 0.07, 6), p: [-0.13, 0.5, -0.07], c: STEEL_DARK },
    { g: box(0.24, 0.12, 0.2), p: [0.02, 0.06, 0.27], c: '#bcc4cb' },
  ];
  // The arc of water: a few beads, rising from the spout and falling into the bowl.
  for (let i = 0; i < 5; i++) {
    const k = i / 4;
    parts.push({ g: ball(0.017 - k * 0.004, 6, 4), p: [-0.13 + k * 0.15, 0.54 + Math.sin(k * PI) * 0.07 - k * 0.05, -0.07 + k * 0.09], c: '#e4f6fb' });
  }
  return parts;
}

export function DrinkFountain() {
  const geo = useBuilt(() => grounded(fountainParts()));
  return <Fused geo={geo} rough={0.45} />;
}

/**
 * The bike rack: three steel hoops in a row on a slab, and a kid's bike
 * lying on its side beside them the way a kid leaves one, so that from
 * above it is all there: two wheels, a coral frame, the bars, the seat.
 */
export function bikeRackParts(out: number): Part[] {
  const parts: Part[] = [{ g: lid(0.5, 0.95), p: [0, 0.005, 0.1], c: '#c9ccca' }];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.TorusGeometry(0.15, 0.018, 5, 12, PI);
    parts.push({ g, p: [0, 0.03, -0.18 + i * 0.3], c: STEEL_DARK });
  }
  // The bike, lying flat: wheels, tires dark and rims pale; the frame; the bars; the seat.
  const bike: Part[] = [];
  for (const s of [-1, 1]) {
    bike.push({ g: hoop(0.13, 0.02, 16, 5), p: [s * 0.2, 0.03, 0], c: INK });
    bike.push({ g: flatRing(0.085, 0.1, 14), p: [s * 0.2, 0.034, 0], c: '#e9edf0' });
    bike.push(disc(0.025, STEEL_DARK, [s * 0.2, 0.036, 0], 8));
  }
  bike.push(rod([-0.2, 0.05, 0], [-0.02, 0.05, 0.16], 0.016, CORAL, 0.016, 5));
  bike.push(rod([-0.02, 0.05, 0.16], [0.15, 0.05, 0.14], 0.016, CORAL, 0.016, 5));
  bike.push(rod([0.15, 0.05, 0.14], [0.2, 0.05, 0], 0.016, CORAL, 0.016, 5));
  bike.push(rod([-0.2, 0.05, 0], [0.02, 0.05, 0.02], 0.016, CORAL, 0.016, 5));
  bike.push(rod([0.02, 0.05, 0.02], [0.15, 0.05, 0.14], 0.016, CORAL, 0.016, 5));
  bike.push(rod([0.02, 0.05, 0.02], [-0.02, 0.05, 0.16], 0.014, CORAL, 0.014, 5));
  bike.push({ g: box(0.11, 0.03, 0.05), p: [-0.05, 0.05, 0.2], r: [0, 0.2, 0], c: INK });
  bike.push(rod([0.12, 0.05, 0.2], [0.21, 0.05, 0.17], 0.013, STEEL_DARK, 0.013, 5));
  bike.push({ g: box(0.05, 0.026, 0.026), p: [0.11, 0.05, 0.205], c: MUSTARD });
  bike.push({ g: box(0.05, 0.026, 0.026), p: [0.22, 0.05, 0.165], c: MUSTARD });
  parts.push(moved(bike, [out * 0.05, 0, -0.66], PI / 2 + out * 0.35, 1.25));
  return parts;
}

export function BikeRack({ out = 1 }: { out?: number }) {
  const geo = useBuilt(() => grounded(bikeRackParts(out)), [out]);
  return <Fused geo={geo} rough={0.6} />;
}

/**
 * A tree with a round crown: a short trunk in a ring of mulch, and a
 * crown of three round masses of leaf, every facet its own green, the
 * side toward the sun lighter.
 */
export function parkTreeParts(seed: number): Part[] {
  const greens = [LEAF, '#6c9c56', '#88b768', '#5f9050'];
  const crown = (r: number, k: number) =>
    paintByFace(new THREE.IcosahedronGeometry(r, 1), (x, y, z) => {
      const lit = (x * 0.4 + y * 0.8 - z * 0.3) / r;
      const pick = jit(Math.round(x * 31) + Math.round(y * 17) * 7 + Math.round(z * 13) * 3 + seed + k, 2);
      return lit > 0.55 ? tone('#93c072', pick * 9, 0.04) : greens[Math.floor(pick * greens.length)];
    });
  return [
    disc(0.3, '#8a6e52', [0, 0.005, 0], 14),
    { g: cyl(0.06, 0.085, 0.5, 8), p: [0, 0.25, 0], c: '#7d6248' },
    { g: crown(0.36, 1), p: [0, 0.74, 0], s: [1, 0.86, 1] },
    { g: crown(0.24, 2), p: [0.2 * (jit(seed, 1) > 0.5 ? 1 : -1), 0.62, 0.16] },
    { g: crown(0.22, 3), p: [-0.16 * (jit(seed, 1) > 0.5 ? 1 : -1), 0.66, -0.2] },
  ];
}

export function ParkTree({ seed }: { seed: number }) {
  const geo = useBuilt(() => grounded(parkTreeParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.9} />;
}

/** A row of cones set out to weave through, along the strip; the last one has been clipped and lies on its side. */
export function coneRowParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) parts.push(moved(coneParts(0.2), [(i % 2 ? 0.1 : -0.1) + (jit(seed + i, 1) - 0.5) * 0.04, 0, -0.42 + i * 0.36]));
  parts.push(moved(coneParts(0.2), [-0.1, 0.105, 0.62], 0.7, 1, [0, 0, PI / 2 - 0.25]));
  return parts;
}

export function ConeRow({ seed }: { seed: number }) {
  const geo = useBuilt(() => grounded(coneRowParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.7} />;
}

/**
 * The boombox, on a block of concrete and leaned back against a
 * backpack so that the camera overhead looks at its face: a dark case,
 * two round speakers with pale cones, a window between them, a row of
 * keys along the top, a handle and an aerial. (The notes are the
 * life's.) No dial, no lettering.
 */
export function boomboxParts(): Part[] {
  const face: Part[] = [
    { g: box(0.5, 0.26, 0.1), p: [0, 0.13, 0], c: '#4b5263' },
    { g: card(0.46, 0.22), p: [0, 0.13, 0.052], c: '#5a6276' },
    { g: card(0.13, 0.07), p: [0, 0.15, 0.054], c: '#d9e3e8' },
    { g: card(0.13, 0.022), p: [0, 0.09, 0.054], c: MUSTARD },
  ];
  for (const s of [-1, 1]) {
    face.push({ g: new THREE.CircleGeometry(0.09, 16), p: [s * 0.155, 0.12, 0.054], c: INK });
    face.push({ g: new THREE.RingGeometry(0.05, 0.078, 16, 1), p: [s * 0.155, 0.12, 0.056], c: s < 0 ? CORAL : SEAFOAM });
    face.push({ g: new THREE.CircleGeometry(0.03, 10), p: [s * 0.155, 0.12, 0.057], c: CREAM });
  }
  for (let i = 0; i < 5; i++) face.push({ g: box(0.04, 0.02, 0.05), p: [-0.1 + i * 0.05, 0.268, 0.01], c: i === 2 ? CORAL : '#c9d0d6' });
  face.push({ g: new THREE.TorusGeometry(0.13, 0.014, 5, 10, PI), p: [0, 0.26, -0.02], s: [1, 0.5, 1], c: STEEL_DARK });
  face.push(rod([0.21, 0.26, -0.03], [0.34, 0.5, -0.05], 0.007, STEEL, 0.007, 4));
  const g = fuse(face);
  g.rotateX(-0.95);
  g.translate(0, BOOMBOX.top - 0.2 + 0.1, 0.02);
  return [
    { g: box(0.54, BOOMBOX.top - 0.2, 0.46), p: [0, (BOOMBOX.top - 0.2) / 2, 0], c: '#b6bec7' },
    { g: lid(0.54, 0.04), p: [0, BOOMBOX.top - 0.198, 0.19], c: SEAFOAM },
    { g },
    // The backpack it leans on.
    { g: ball(0.5, 10, 7), p: [0.02, BOOMBOX.top - 0.1, -0.17], s: [0.3, 0.2, 0.16], c: '#8c7fba' },
  ];
}

export function Boombox() {
  const geo = useBuilt(() => grounded(boomboxParts()));
  return <Fused geo={geo} rough={0.6} />;
}
