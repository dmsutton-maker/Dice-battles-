import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import {
  beaconAt, CRANE, DIGGER, DRUM_TURN, GRATE, GROUND, jit, ROAD, ROAD_LENGTH, roadAt, slewAt, swayAt, TRENCH, TRUCK, WORKER,
} from './constructionsitePlace';
import { useSceneryTick } from './sceneryClock';
import { ARENA_THEMES } from './themeData';
import type { ArenaTheme, PropPlacement } from './themeData';

/*
  The Construction Site's own pieces (coin shop, built 14 Dec 2026): the
  walls, which are a course of concrete blocks under a scaffold deck
  (boards, a guard rail of tube along the outside, a strip of black and
  ochre chevrons along the inside, and on every bay of the deck one
  thing a builder left there: a wheelbarrow of sand, a stack of blocks,
  cones, an open toolbox, timber and a saw, paint cans, a mortar board,
  somebody's lunch); the tower crane on one far corner and the cement
  mixer on the other; the hard hat and the cone on the retreat's posts;
  the yard outside (the haul road, the excavator's two heaps, the
  tipping grate, cones, puddles, a run of mesh fence); what stands about
  it (pallets of bricks, bags of cement, pipes, a cable drum, a skip, a
  road roller, concrete rings); and the machines themselves, which the
  life (constructionsiteLife.tsx) moves.

  The camera looks almost straight down, so everything is designed from
  above first: a cone is a square foot with rings in it, a hard hat is a
  round with a ridge and a peak, a truck is a cab and a bed with earth
  in it.

  Everything that stands still is fused into one geometry per piece
  with its colors on the vertices, so a piece is one draw call. Placed
  from a hash of where it stands, never the random function, so the
  site is the same every round. Thin things (a board of the deck, a
  chevron, a joint between two blocks) are one flat face each, never a
  box.

  Colors: concrete gray, timber, and the ochre, rust, teal, coral and
  denim of a picture-book building site. The ochre and the rust are
  duller and browner than the dice's Yellow and Orange faces, and no
  machine is painted the way any real maker paints theirs. No lettering
  and no numbers anywhere: the tape measure has ticks and nothing else.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const PI = Math.PI;

export const CONCRETE = '#8d8c85';
export const CONCRETE_DEEP = '#73726c';
export const JOINT = '#55544f';
export const TIMBER = '#a8824e';
export const TIMBER_DEEP = '#7c5d38';
/** A scaffold board: paler than the formwork, and still not the palest thing on screen. */
export const PLANK = '#b6935e';
export const STEEL = '#98a1a9';
export const INK = '#25282b';
/** Safety yellow as a picture book prints it: an ochre, duller and browner than the dice's Yellow face. */
export const OCHRE = '#b8862e';
/** A cone's orange: a rust, darker and browner than the dice's Orange face. */
export const RUST = '#b85c2c';
export const TEAL = '#2f8a86';
export const TEAL_DEEP = '#236a68';
export const CORAL = '#cc6d58';
export const DENIM = '#4f7396';
export const CREAM = '#d8cfb8';
export const EARTH = '#6d5038';
export const EARTH_DEEP = '#573f2c';
export const SAND = '#b3955f';
export const BRICK = '#a45a44';
export const MOSS = '#5f8650';

const tmpColor = new THREE.Color();
const tmpColor2 = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two boards of a deck are quite alike. */
export function tone(hex: string, seed: number, spread = 0.06): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}
/** A color part of the way to another. */
function blend(a: string, b: string, k: number): string {
  tmpColor.set(a).lerp(tmpColor2.set(b), k);
  return `#${tmpColor.getHexString()}`;
}

export function Fused({ geo, rough = 0.7, metal = 0 }: { geo: THREE.BufferGeometry; rough?: number; metal?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} metalness={metal} side={THREE.DoubleSide} />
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

/** One flat face lying face up, `w` along x and `d` along z: a board, a line, a decal. */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
/** One flat face standing upright, facing along z. */
const card = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 12): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
/** A flat ring lying face up. */
function flatRing(inner: number, outer: number, n: number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, n, 1);
  g.rotateX(-PI / 2);
  return g;
}
/** A flat four-sided face lying face up, from its four corners as [x, z], going round. */
function quad(a: [number, number], b: [number, number], c: [number, number], d: [number, number]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  // Whichever way round the corners were given, the face looks up.
  const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
  const v = (up ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flatMap(([x, z]) => [x, 0, z]);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2));
  return g;
}
/** A pipe: a tube with no ends, `n` sides. */
const tube = (r: number, h: number, n = 8) => new THREE.CylinderGeometry(r, r, h, n, 1, true);

/** Moves a list of parts as one: turned about the upright by `yaw`, then set down at `at`. */
function moved(parts: Part[], at: V3, yaw = 0, scale = 1): Part {
  const g = fuse(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  if (yaw) g.rotateY(yaw);
  g.translate(at[0], at[1], at[2]);
  return { g };
}

/** Turns a fused piece into its own mirror image, left for right, and puts its faces the right way out again. */
function mirrored(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.scale(-1, 1, 1);
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const a = g.getAttribute(name);
    if (!a) continue;
    const n = a.itemSize;
    const v = a.array as Float32Array;
    for (let i = 0; i + 2 < a.count; i += 3) {
      for (let k = 0; k < n; k++) {
        const hold = v[(i + 1) * n + k];
        v[(i + 1) * n + k] = v[(i + 2) * n + k];
        v[(i + 2) * n + k] = hold;
      }
    }
  }
  return g;
}

/* ── small things a builder leaves about ──────────────────────────── */

/** A traffic cone standing on the origin: a dark square foot, a rust cone, a pale band round it. From above: a square with rings in it. */
export function coneParts(tall = 0.2, around = 8): Part[] {
  const k = tall / 0.2;
  return [
    { g: box(0.13 * k, 0.014 * k, 0.13 * k), p: [0, 0.007 * k, 0], c: '#3a3530' },
    { g: cyl(0.014 * k, 0.05 * k, tall, around), p: [0, 0.014 * k + tall / 2, 0], c: RUST },
    { g: new THREE.CylinderGeometry(0.03 * k, 0.038 * k, 0.045 * k, around, 1, true), p: [0, 0.014 * k + tall * 0.56, 0], c: CREAM },
  ];
}

/** A hard hat lying crown up on the origin, its peak toward +z: a dome, a brim that is longer at the front, a ridge over the top. */
export function hatParts(color: string, r = 0.1, around = 10): Part[] {
  const deep = blend(color, '#1c1610', 0.22);
  return [
    { g: cyl(r * 1.1, r * 1.14, r * 0.12, around), p: [0, r * 0.06, r * 0.1], s: [1, 1, 1.16], c: deep },
    { g: new THREE.SphereGeometry(r, around, 5, 0, PI * 2, 0, PI / 2), p: [0, r * 0.1, 0], s: [1, 0.86, 1.04], c: color },
    { g: box(r * 0.22, r * 0.1, r * 1.5), p: [0, r * 0.94, 0], c: blend(color, '#fff4d8', 0.22) },
  ];
}

/** A wheelbarrow on the origin, its wheel toward -z and its handles toward +z: a teal tray heaped with sand. */
export function barrowParts(): Part[] {
  const parts: Part[] = [];
  // The tray: wider at the top than at the bottom, a rolled rim.
  const tray = new THREE.CylinderGeometry(0.235, 0.15, 0.13, 4, 1, false, PI / 4);
  parts.push({ g: tray, p: [0, 0.2, 0], s: [0.86, 1, 1.22], c: TEAL });
  parts.push({ g: lid(0.27, 0.39), p: [0, 0.267, 0], c: TEAL_DEEP });
  parts.push({ g: ball(0.5, 8, 4), p: [0, 0.255, 0.01], s: [0.25, 0.14, 0.35], c: SAND });
  parts.push({ g: ball(0.5, 6, 3), p: [0.03, 0.3, -0.04], s: [0.12, 0.08, 0.14], c: blend(SAND, '#e6d2a0', 0.25) });
  // The wheel, and the two handles that are also its frame.
  parts.push({ g: cyl(0.075, 0.075, 0.05, 10), p: [0, 0.075, -0.3], r: [0, 0, PI / 2], c: INK });
  parts.push({ g: cyl(0.03, 0.03, 0.054, 8), p: [0, 0.075, -0.3], r: [0, 0, PI / 2], c: STEEL });
  for (const e of [-1, 1]) {
    parts.push(rod([e * 0.04, 0.08, -0.3], [e * 0.15, 0.2, 0.42], 0.013, STEEL, 0.013, 5));
    parts.push(rod([e * 0.15, 0.2, 0.36], [e * 0.15, 0.2, 0.46], 0.02, INK, 0.02, 5));
    parts.push(rod([e * 0.12, 0.13, 0.16], [e * 0.13, 0, 0.2], 0.012, STEEL, 0.012, 4));
  }
  return parts;
}

/** A concrete block lying on the origin, `w` long: its two cores show in the top. */
function blockParts(w: number, seed: number): Part[] {
  const d = w * 0.5;
  const h = w * 0.48;
  const hue = tone(CONCRETE, seed, 0.07);
  return [
    { g: box(w, h, d), p: [0, h / 2, 0], c: hue },
    { g: lid(w * 0.33, d * 0.56), p: [-w * 0.22, h + 0.002, 0], c: JOINT },
    { g: lid(w * 0.33, d * 0.56), p: [w * 0.22, h + 0.002, 0], c: JOINT },
  ];
}

/** A stack of concrete blocks: three below and two above, set over the joints. */
export function blockStackParts(seed: number): Part[] {
  const w = 0.25;
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) parts.push(moved(blockParts(w, seed + i), [0, 0, (i - 1) * (w * 0.5 + 0.012)], (jit(seed + i, 1) - 0.5) * 0.08));
  for (let i = 0; i < 2; i++) parts.push(moved(blockParts(w, seed + 5 + i), [0.01, w * 0.48, (i - 0.5) * (w * 0.5 + 0.014)], (jit(seed + i, 2) - 0.5) * 0.14));
  // One more beside the stack, on its own, with a trowel across it.
  parts.push(moved(blockParts(w, seed + 9), [0.02, 0, 0.47], 0.5));
  return parts;
}

/** An open toolbox with its tray of tools, its lid stood open along one side, and a hammer lying beyond its end. Its length is along z. */
export function toolboxParts(): Part[] {
  const parts: Part[] = [
    { g: box(0.22, 0.1, 0.44), p: [0.03, 0.05, -0.1], c: CORAL },
    { g: lid(0.19, 0.41), p: [0.03, 0.102, -0.1], c: '#3a2f2c' },
    // The lid, stood open.
    { g: box(0.014, 0.2, 0.44), p: [-0.115, 0.17, -0.1], r: [0, 0, 0.32], c: blend(CORAL, '#1c1610', 0.15) },
    // In the tray: a wrench, a screwdriver with a teal handle, a roll of tape.
    { g: lid(0.032, 0.22), p: [-0.015, 0.105, -0.16], r: [0, 0.2, 0], c: '#b6bdc3' },
    { g: lid(0.065, 0.055), p: [-0.036, 0.106, -0.27], r: [0, 0.2, 0], c: '#b6bdc3' },
    { g: lid(0.024, 0.13), p: [0.075, 0.105, -0.2], c: '#b6bdc3' },
    { g: lid(0.04, 0.11), p: [0.075, 0.106, -0.08], c: TEAL },
    { g: flatRing(0.024, 0.05, 10), p: [0.02, 0.106, 0.04], c: OCHRE },
  ];
  // The hammer: a timber handle and a steel head, on the boards.
  parts.push(rod([-0.1, 0.022, 0.24], [0.1, 0.022, 0.42], 0.016, TIMBER_DEEP, 0.018, 5));
  parts.push({ g: box(0.05, 0.04, 0.12), p: [0.115, 0.024, 0.43], r: [0, 0.84, 0], c: '#6b7278' });
  return parts;
}

/** Timber on two bearers, and a hand saw lying on it. Its length is along z. */
export function timberParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (const z of [-0.24, 0.24]) parts.push({ g: box(0.34, 0.035, 0.05), p: [0, 0.0175, z], c: TIMBER_DEEP });
  for (let i = 0; i < 4; i++) {
    const len = 0.7 + jit(seed + i, 1) * 0.16;
    parts.push({ g: box(0.075, 0.035, len), p: [(i - 1.5) * 0.082, 0.053, (jit(seed + i, 2) - 0.5) * 0.08], c: tone(PLANK, seed + i * 3, 0.1) });
  }
  for (let i = 0; i < 2; i++) {
    parts.push({ g: box(0.075, 0.035, 0.6), p: [(i - 0.5) * 0.09 + 0.02, 0.088, -0.03 + i * 0.05], r: [0, 0.05 - i * 0.12, 0], c: tone(TIMBER, seed + i * 5 + 9, 0.1) });
  }
  // The saw: a steel blade that narrows to its tip, a coral handle.
  parts.push({ g: quad([-0.035, -0.2], [0.035, -0.2], [0.012, 0.16], [-0.03, 0.16]), p: [0.02, 0.108, 0.02], r: [0, 0.55, 0], c: '#a9b1b8' });
  parts.push({ g: box(0.085, 0.02, 0.07), p: [-0.085, 0.112, -0.17], r: [0, 0.55, 0], c: CORAL });
  return parts;
}

/** Three cans of paint, one open with a brush across it, and a roller in its tray. */
export function paintParts(): Part[] {
  // A drop cloth under it all, with what has been dripped on it.
  const parts: Part[] = [{ g: lid(UNDER.wide, UNDER.long), p: [0, 0.003, 0.03], c: '#bdb49c' }];
  const drips: [number, number, number, string][] = [[0.12, -0.3, 0.03, TEAL], [-0.13, 0.12, 0.035, CORAL], [0.14, 0.02, 0.022, DENIM], [-0.1, 0.4, 0.026, CORAL], [0.05, -0.36, 0.018, CORAL]];
  for (const [x, z, r, hue] of drips) parts.push(disc(r, hue, [x, 0.005, z], 7));
  // In a row along the wall, each lid dabbed with what is in it, so that three round lids are never a pair of eyes.
  const cans: [number, number, string, boolean][] = [
    [-0.085, -0.3, TEAL, false],
    [-0.07, -0.14, CORAL, true],
    [-0.085, 0.02, DENIM, false],
  ];
  for (const [x, z, hue, open] of cans) {
    parts.push({ g: cyl(0.068, 0.068, 0.12, 10), p: [x, 0.06, z], c: '#8f979d' });
    parts.push({ g: tube(0.07, 0.06, 10), p: [x, 0.06, z], c: hue });
    parts.push(disc(open ? 0.058 : 0.064, open ? hue : blend(hue, '#8f979d', 0.45), [x, 0.122, z], 10));
  }
  // The brush across the open can.
  parts.push({ g: box(0.03, 0.014, 0.13), p: [-0.02, 0.132, -0.11], r: [0, 0.6, 0], c: TIMBER_DEEP });
  parts.push({ g: box(0.05, 0.016, 0.05), p: [0.028, 0.132, -0.178], r: [0, 0.6, 0], c: INK });
  // The tray, with paint in the deep end and the roller lying in it.
  parts.push({ g: box(0.17, 0.03, 0.3), p: [0.08, 0.015, 0.2], r: [0, 0.2, 0], c: '#5d646a' });
  parts.push({ g: lid(0.14, 0.12), p: [0.095, 0.032, 0.27], r: [0, 0.2, 0], c: CORAL });
  parts.push({ g: cyl(0.03, 0.03, 0.13, 8), p: [0.07, 0.055, 0.15], r: [0, 0.2, PI / 2], c: blend(CORAL, CREAM, 0.45) });
  parts.push(rod([0.13, 0.055, 0.14], [0.03, 0.03, 0.4], 0.01, STEEL, 0.012, 4));
  return parts;
}

/** A mortar board with a heap of mortar and a trowel in it, and a bucket of water beside it. */
export function mortarParts(): Part[] {
  const parts: Part[] = [
    { g: box(0.32, 0.02, 0.34), p: [0, 0.03, -0.12], r: [0, 0.12, 0], c: TIMBER },
    { g: box(0.05, 0.02, 0.34), p: [-0.1, 0.01, -0.12], r: [0, 0.12, 0], c: TIMBER_DEEP },
    { g: box(0.05, 0.02, 0.34), p: [0.1, 0.01, -0.12], r: [0, 0.12, 0], c: TIMBER_DEEP },
    { g: ball(0.5, 8, 4), p: [0.02, 0.045, -0.14], s: [0.26, 0.11, 0.24], c: '#a3a29b' },
    { g: ball(0.5, 6, 3), p: [-0.04, 0.07, -0.1], s: [0.12, 0.08, 0.11], c: '#b3b2aa' },
  ];
  // The trowel: a steel leaf stuck in the heap, a timber handle.
  parts.push({ g: quad([0, -0.11], [0.05, 0.03], [0, 0.05], [-0.05, 0.03]), p: [0.08, 0.1, -0.2], r: [0.25, 0.9, 0], c: '#b6bdc3' });
  parts.push(rod([0.1, 0.1, -0.17], [0.17, 0.12, -0.11], 0.014, TIMBER_DEEP, 0.016, 5));
  // The bucket: denim, water in it, a wire handle lying over.
  parts.push({ g: cyl(0.1, 0.08, 0.15, 10), p: [0.03, 0.075, 0.26], c: DENIM });
  parts.push(disc(0.088, '#6f8ea0', [0.03, 0.14, 0.26], 10));
  parts.push({ g: new THREE.TorusGeometry(0.1, 0.007, 4, 10, PI), p: [0.03, 0.15, 0.26], r: [-1.1, 0.3, 0], c: STEEL });
  return parts;
}

/** Somebody's lunch: a hard hat set down, a lunch box, a flask on its side and a sandwich on its paper. */
export function lunchParts(hat: string): Part[] {
  const parts: Part[] = [];
  parts.push(moved(hatParts(hat, 0.115), [0, 0, -0.24], 0.5));
  // The lunch box: a box with a rounded lid, a handle, a latch.
  parts.push({ g: box(0.21, 0.09, 0.15), p: [-0.02, 0.045, 0.05], r: [0, 0.2, 0], c: DENIM });
  parts.push({ g: cyl(0.075, 0.075, 0.21, 8, ), p: [-0.02, 0.09, 0.05], r: [0, 0.2, PI / 2], s: [0.5, 1, 1], c: blend(DENIM, CREAM, 0.12) });
  parts.push({ g: box(0.09, 0.02, 0.02), p: [-0.02, 0.135, 0.05], r: [0, 0.2, 0], c: CREAM });
  // The flask, lying down, its cup beside it.
  parts.push({ g: cyl(0.038, 0.038, 0.2, 8), p: [0.07, 0.038, 0.3], r: [0, 0.5, PI / 2], c: MOSS });
  parts.push({ g: cyl(0.04, 0.04, 0.045, 8), p: [0.155, 0.038, 0.253], r: [0, 0.5, PI / 2], c: CREAM });
  // The sandwich: two triangles on a square of paper.
  parts.push({ g: lid(0.15, 0.15), p: [-0.11, 0.004, 0.3], r: [0, 0.3, 0], c: '#cfc6ae' });
  parts.push({ g: new THREE.CylinderGeometry(0.07, 0.07, 0.035, 3), p: [-0.125, 0.022, 0.285], r: [0, 0.4, 0], c: '#c7a56a' });
  parts.push({ g: new THREE.CylinderGeometry(0.058, 0.058, 0.012, 3), p: [-0.125, 0.041, 0.285], r: [0, 0.4, 0], c: '#d9c38e' });
  return parts;
}

/** A row of three cones, one of them knocked over. Along z. */
export function coneRowParts(): Part[] {
  const fallen = fuse(coneParts(0.24));
  fallen.rotateZ(-PI / 2 + 0.2);
  fallen.rotateY(0.7);
  return [
    moved(coneParts(0.24), [-0.02, 0, -0.26]),
    moved(coneParts(0.24), [0.02, 0, -0.02]),
    { g: fallen, p: [-0.06, 0.07, 0.25] },
  ];
}

/* ── the walls ────────────────────────────────────────────────────── */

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

/** The scaffold deck on a wall top: how high its boards lie above the wall, how many boards across, how wide the strip of chevrons along the inside edge is. */
export const DECK = { y: 0.06, boards: 3, tape: 0.07, rail: 0.26 } as const;
/** How many bays a long wall's deck has, and what is left on each, from the far end to the near one. */
export const BAYS = ['blocks', 'barrow', 'cones', 'toolbox', 'timber', 'paint', 'mortar', 'lunch'] as const;
/** How big the things on the bays are drawn: one big thing to a bay. */
export const BAY_SCALE = 1.2;
/** How long one chevron of the tape is. */
export const CHEVRON = 0.115;
/** The blocks of a wall's inner face: how many courses, how long a block is. */
export const COURSES = 5;
/** How many sheets of ply the far wall's formwork is. */
export const FORM_SHEETS = 6;
export const BLOCK_LONG = 0.46;

/** A sheet lying on the deck, `w` across the wall and `d` along it, as squares of two colors turn about: a checked cloth. */
function checkParts(w: number, d: number, across: number, a: string, b: string): Part[] {
  const parts: Part[] = [];
  const size = w / across;
  const along = Math.round(d / size);
  for (let j = 0; j < along; j++) {
    for (let i = 0; i < across; i++) {
      parts.push({ g: lid(size, d / along), p: [(i + 0.5) * size - w / 2, 0.003, (j + 0.5) * (d / along) - d / 2], c: (i + j) % 2 ? a : b });
    }
  }
  return parts;
}

/** A tarpaulin lying on the deck: a sheet of one color folded back at one corner to show its paler underside, an eyelet in each corner. */
function tarpParts(w: number, d: number, hue: string): Part[] {
  const pale = blend(hue, CREAM, 0.4);
  const parts: Part[] = [
    { g: lid(w, d), p: [0, 0.003, 0], c: hue },
    // The creases it was folded along.
    { g: lid(0.008, d), p: [-w / 6, 0.004, 0], c: blend(hue, '#0c1420', 0.25) },
    { g: lid(w, 0.008), p: [0, 0.004, d / 6], c: blend(hue, '#0c1420', 0.25) },
    { g: lid(w, 0.008), p: [0, 0.004, -d / 5], c: blend(hue, '#0c1420', 0.25) },
    // The corner turned back.
    { g: quad([w / 2, -d / 2], [w / 2 - 0.16, -d / 2], [w / 2, -d / 2 + 0.22], [w / 2, -d / 2 + 0.22]), p: [0, 0.006, 0], c: pale },
  ];
  for (const [x, z] of [[-1, -1], [-1, 1], [1, 1]]) parts.push(disc(0.014, '#c2c8cd', [x * (w / 2 - 0.03), 0.005, z * (d / 2 - 0.03)], 6));
  return parts;
}

/** A steel chequer plate lying on the deck: dark, studded. */
function plateParts(w: number, d: number): Part[] {
  const parts: Part[] = [{ g: lid(w, d), p: [0, 0.003, 0], c: '#5b6268' }];
  for (let j = 0; j < 9; j++) {
    for (let i = 0; i < 4; i++) {
      parts.push({ g: lid(0.05, 0.012), p: [(i + 0.5) * (w / 4) - w / 2, 0.004, (j + 0.5) * (d / 9) - d / 2], r: [0, (i + j) % 2 ? 0.8 : -0.8, 0], c: '#7b838a' });
    }
  }
  return parts;
}

/**
 * What is left on bay `k` of a long wall's deck, standing on the origin
 * with the wall running along z. Each bay has its own thing, and under
 * half of them its own ground: the cones stand on a steel plate, the
 * paint on a drop cloth, the mortar board on a blue tarpaulin and the
 * lunch on a checked cloth, so that from across the room a wall is a
 * row of different things and not one long deck.
 */
function bayParts(k: number, first: boolean): Part[] {
  switch (BAYS[k]) {
    case 'blocks': return blockStackParts(first ? 3 : 17);
    case 'barrow': return [moved(barrowParts(), [0, 0, 0], first ? 0.12 : -0.12, 0.95)];
    case 'cones': return [...plateParts(UNDER.wide, UNDER.long), ...coneRowParts()];
    case 'toolbox': return toolboxParts();
    case 'timber': return timberParts(first ? 5 : 23);
    case 'paint': return paintParts();
    case 'mortar': return [...tarpParts(UNDER.wide, UNDER.long, '#527ba0'), ...mortarParts()];
    default: return [...checkParts(UNDER.wide, UNDER.long, 4, '#a06250', '#c9bfa6'), ...lunchParts(first ? OCHRE : TEAL)];
  }
}
/** How big the sheet under a bay's thing is, before the bay is scaled: across the wall, and along it. */
export const UNDER = { wide: 0.36, long: 0.84 } as const;

/** A strip of chevrons lying face up from `a` to `b` along a wall, `o` out from its middle: black and ochre turn about, every one leaning the same way. */
function tapeParts(run: Run, a: number, b: number, o: number, y: number, wide: number): Part[] {
  const parts: Part[] = [];
  const n = Math.round((b - a) / CHEVRON);
  const step = (b - a) / n;
  const lean = wide * 0.9;
  const at = (s: number, k: number): [number, number] => {
    const p = on(run, Math.max(a, Math.min(b, s)), o + k * (wide / 2), 0);
    return [p[0], p[2]];
  };
  for (let i = -1; i < n; i++) {
    const s0 = a + i * step;
    parts.push({ g: quad(at(s0, -1), at(s0 + step, -1), at(s0 + step + lean, 1), at(s0 + lean, 1)), p: [0, y, 0], c: i % 2 ? '#2b2c2e' : OCHRE });
  }
  return parts;
}

/**
 * The walls: what is solid. Each is a course of concrete blocks with a
 * scaffold deck along its top: boards laid end to end on putlogs, a
 * guard rail of steel tube along the outside on a standard at every
 * bay, and a strip of black and ochre chevrons along the inside edge.
 * On every bay of a long wall's deck is one thing a builder left
 * there. On the far wall's deck a plan is rolled out, held flat by a
 * mug and a set square; on the near wall's, right under the camera, a
 * tape measure is drawn out along it beside a spirit level and a
 * pencil.
 *
 * On the faces a player can see (the far wall's and the two long
 * walls' inner faces) the wall is blockwork: five courses of blocks
 * laid over each other's joints, a timber waler bolted along the top,
 * a kick board along the bottom.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function wallParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const mid = (from + to) / 2;
    const L = to - from;
    const first = run.id === 0 || run.id === 2;

    // The top of the blockwork, and the deck: boards on putlogs.
    parts.push({ g: box(L, 0.03, T), p: on(run, mid, 0, WH + 0.015), r: [0, yaw, 0], c: CONCRETE_DEEP });
    const bays = run.long ? BAYS.length : 4;
    const bay = L / bays;
    const boardsFrom = -T / 2 + DECK.tape + 0.012;
    const boardsTo = T / 2 - 0.05;
    const bw = (boardsTo - boardsFrom) / DECK.boards;
    for (let k = 0; k < bays; k++) {
      for (let i = 0; i < DECK.boards; i++) {
        // Each board its own length: the ends do not line up.
        const inset = 0.006 + jit(run.id * 31 + k * 7 + i, 1) * 0.02;
        parts.push({
          g: lid(bay - inset * 2, bw - 0.008),
          p: on(run, from + (k + 0.5) * bay, boardsFrom + (i + 0.5) * bw, WH + DECK.y),
          r: [0, yaw, 0],
          c: tone(PLANK, run.id * 17 + k * 5 + i * 3, 0.09),
        });
      }
      // The steel band on each end of a scaffold board.
      for (const e of [-1, 1]) {
        parts.push({ g: lid(0.014, boardsTo - boardsFrom - 0.01), p: on(run, from + (k + 0.5) * bay + e * (bay / 2 - 0.035), (boardsFrom + boardsTo) / 2, WH + DECK.y + 0.002), r: [0, yaw, 0], c: '#7a8188' });
      }
    }
    parts.push({ g: box(L, DECK.y - 0.03, boardsTo - boardsFrom), p: on(run, mid, (boardsFrom + boardsTo) / 2, WH + 0.03 + (DECK.y - 0.03) / 2 - 0.002), r: [0, yaw, 0], c: TIMBER_DEEP });

    // The chevrons along the inside edge, on a steel angle.
    const tapeAt = -T / 2 + DECK.tape / 2 + 0.004;
    parts.push({ g: box(L, 0.05, DECK.tape + 0.008), p: on(run, mid, tapeAt, WH + 0.04), r: [0, yaw, 0], c: '#3a3c3e' });
    parts.push(...tapeParts(run, from, to, tapeAt, WH + 0.0665, DECK.tape));

    // The guard rail along the outside: a standard at every bay, two rails of tube, a coupler where they cross.
    const railAt = T / 2 - 0.022;
    for (let k = 0; k <= bays; k++) {
      const s = from + k * bay + (k === 0 ? 0.03 : k === bays ? -0.03 : 0);
      const [x, , z] = on(run, s, railAt, 0);
      parts.push({ g: cyl(0.016, 0.016, DECK.rail + 0.06, 5), p: [x, WH + DECK.y + (DECK.rail + 0.06) / 2, z], c: STEEL });
      parts.push({ g: box(0.045, 0.035, 0.045), p: [x, WH + DECK.y + DECK.rail, z], c: '#6b7278' });
      parts.push({ g: box(0.07, 0.012, 0.07), p: [x, WH + DECK.y + 0.006, z], c: '#6b7278' });
    }
    for (const y of [DECK.rail, DECK.rail * 0.5]) {
      parts.push(rod(on(run, from + 0.02, railAt, WH + DECK.y + y), on(run, to - 0.02, railAt, WH + DECK.y + y), 0.014, STEEL, 0.014, 5));
    }

    const top = WH + DECK.y + 0.002;
    if (run.long) {
      // One thing on every bay.
      for (let k = 0; k < bays; k++) {
        const [x, , z] = on(run, from + (k + 0.5) * bay, 0.02, 0);
        // The same thing in the same bay on both walls, each the other's mirror image.
        const piece = fuse(bayParts(k, first));
        piece.scale(BAY_SCALE, BAY_SCALE, BAY_SCALE);
        if (!first) mirrored(piece);
        piece.translate(x, top, z);
        parts.push({ g: piece });
      }
    } else if (run.id === 2) {
      // The far wall: the plan, rolled out along the deck. Blueprint blue, the house drawn on it in pale line.
      const W = 2.5;
      const D = 0.3;
      const sheet = (dx: number, dz: number, w: number, d: number, c: string, lift = 0.002): Part => ({ g: lid(w, d), p: on(run, mid + dx, 0.03 + dz, top + lift), c });
      parts.push(sheet(0, 0, W, D, '#3c6690', 0.001));
      const LINE = '#aac4d8';
      // The outline of the house, its rooms, and a door's swing.
      parts.push(sheet(-0.2, -0.1, 1.5, 0.012, LINE), sheet(-0.2, 0.1, 1.5, 0.012, LINE));
      for (const dx of [-0.95, -0.4, 0.1, 0.55]) parts.push(sheet(dx, 0, 0.012, 0.2, LINE));
      parts.push(sheet(-0.675, 0.02, 0.55, 0.01, LINE), sheet(0.325, -0.03, 0.45, 0.01, LINE));
      parts.push({ g: flatRing(0.07, 0.08, 10), p: on(run, mid - 0.15, 0.03 + 0.03, top + 0.002), c: LINE });
      // A north point, in ochre: a compass needle in a ring, a plain diamond with one half of it deeper. (It was an arrow head
      // with a notch in its tail, and from the game's camera an arrow head with a notch in a ring is a letter A in a ring.)
      parts.push({ g: flatRing(0.075, 0.088, 12), p: on(run, mid + 0.95, 0.03, top + 0.002), c: '#c9a04a' });
      parts.push({ g: quad([0, -0.068], [0.026, 0], [0, 0], [-0.026, 0]), p: on(run, mid + 0.95, 0.03, top + 0.003), c: '#c9a04a' });
      parts.push({ g: quad([0, 0], [0.026, 0], [0, 0.068], [-0.026, 0]), p: on(run, mid + 0.95, 0.03, top + 0.003), c: '#8a6a2c' });
      // The rolls at each end of the sheet, and what holds it flat: a mug and a set square.
      for (const e of [-1, 1]) {
        parts.push({ g: cyl(0.042, 0.042, D + 0.04, 8), p: on(run, mid + e * (W / 2 + 0.02), 0.03, top + 0.042), r: [PI / 2, 0, 0], c: '#345a80' });
        parts.push({ g: tube(0.044, 0.05, 8), p: on(run, mid + e * (W / 2 + 0.02), 0.03, top + 0.042), r: [PI / 2, 0, 0], c: RUST });
      }
      parts.push({ g: cyl(0.055, 0.05, 0.1, 10), p: on(run, mid - 1.02, -0.01, top + 0.05), c: CORAL });
      parts.push(disc(0.045, '#4a3324', on(run, mid - 1.02, -0.01, top + 0.101), 10));
      parts.push({ g: new THREE.TorusGeometry(0.035, 0.011, 4, 8, PI), p: on(run, mid - 1.085, -0.01, top + 0.05), r: [0, 0, PI / 2], c: CORAL });
      parts.push({ g: quad([0, 0], [0.26, 0], [0.26, 0.022], [0, 0.022]), p: on(run, mid + 0.4, -0.09, top + 0.004), c: OCHRE });
      parts.push({ g: quad([0, 0], [0.022, 0], [0.022, -0.18], [0, -0.18]), p: on(run, mid + 0.4, -0.09, top + 0.004), c: OCHRE });
      parts.push({ g: quad([0.022, -0.18], [0.26, 0.022], [0.235, 0.022], [0.022, -0.155]), p: on(run, mid + 0.4, -0.09, top + 0.004), c: OCHRE });
      // A hard hat at each end of the deck.
      parts.push(moved(hatParts(TEAL, 0.125), on(run, mid - 1.85, 0.03, top), -0.4));
      parts.push(moved(hatParts(OCHRE, 0.125), on(run, mid + 1.85, 0.03, top), 0.5));
    } else {
      // The near wall, right under the camera: a tape measure drawn out along the deck, a spirit level and a pencil.
      const caseAt = mid - 1.72;
      const tapeTo = mid + 1.05;
      const o = 0.085;
      // The case: an ochre block with rounded ends, a steel clip, a dark button.
      parts.push({ g: box(0.24, 0.085, 0.2), p: on(run, caseAt, o, top + 0.0425), c: OCHRE });
      for (const e of [-1, 1]) parts.push({ g: cyl(0.1, 0.1, 0.085, 10), p: on(run, caseAt + e * 0.12, o, top + 0.0425), c: OCHRE });
      parts.push(disc(0.07, blend(OCHRE, '#1c1610', 0.25), on(run, caseAt, o, top + 0.086), 12));
      parts.push({ g: lid(0.07, 0.05), p: on(run, caseAt - 0.06, o - 0.105, top + 0.05), c: INK });
      // The blade: pale steel, a tick at every step and a longer one at every fifth. No numerals.
      const bladeFrom = caseAt + 0.2;
      parts.push({ g: lid(tapeTo - bladeFrom, 0.085), p: on(run, (bladeFrom + tapeTo) / 2, o + 0.02, top + 0.004), c: '#c9c3a4' });
      const ticks = 34;
      for (let i = 1; i < ticks; i++) {
        const five = i % 5 === 0;
        parts.push({ g: lid(five ? 0.012 : 0.008, five ? 0.05 : 0.028), p: on(run, bladeFrom + (i / ticks) * (tapeTo - bladeFrom), o + 0.02 - (five ? 0.016 : 0.027), top + 0.006), c: '#3c3a34' });
      }
      parts.push({ g: box(0.02, 0.03, 0.1), p: on(run, tapeTo, o + 0.02, top + 0.015), c: STEEL });
      // The spirit level: a teal beam, three vials, the bubble in each.
      const levelAt = mid - 0.2;
      parts.push({ g: box(1.3, 0.05, 0.085), p: on(run, levelAt, -0.085, top + 0.025), c: TEAL });
      for (const dx of [-0.48, 0, 0.48]) {
        parts.push({ g: lid(0.13, 0.05), p: on(run, levelAt + dx, -0.085, top + 0.052), c: '#b9c98a' });
        parts.push({ g: lid(0.03, 0.032), p: on(run, levelAt + dx + 0.012, -0.085, top + 0.054), c: '#e3ead0' });
      }
      for (const e of [-1, 1]) parts.push({ g: box(0.05, 0.054, 0.09), p: on(run, levelAt + e * 0.65, -0.085, top + 0.027), c: INK });
      // A carpenter's pencil, and a hard hat at the far end of the deck.
      parts.push({ g: box(0.24, 0.02, 0.03), p: on(run, mid + 1.4, 0.1, top + 0.01), r: [0, 0.35, 0], c: CORAL });
      parts.push({ g: box(0.04, 0.02, 0.03), p: on(run, mid + 1.4 + 0.132, 0.1 + 0.048, top + 0.01), r: [0, 0.35, 0], c: '#d9c9a0' });
      parts.push(moved(hatParts(CORAL, 0.13), on(run, mid + 1.82, 0.0, top), 2.2));
    }

    // The faces a player ever sees: the inner faces of the far wall and of the two long walls.
    if (run.id === 3) continue;
    const proud = (d: number) => -(T / 2 + d);
    const flatOn: V3 = [0, yaw, 0];
    const KICK = 0.17;
    const WALER = 0.2;
    // Everything here is one flat face, set where the front of a thin board would be.
    parts.push({ g: card(L, WH - 0.01), p: on(run, mid, proud(0.002), WH / 2), r: flatOn, c: JOINT });
    const courseH = (WH - KICK - WALER) / COURSES;
    const count = Math.round(L / BLOCK_LONG);
    const bl = L / count;
    for (let row = 0; row < (run.long ? COURSES : 0); row++) {
      const y = KICK + (row + 0.5) * courseH;
      const half = row % 2 === 1;
      for (let i = half ? -1 : 0; i < count; i++) {
        const a = Math.max(0, (i + (half ? 0.5 : 0)) * bl);
        const b = Math.min(L, (i + (half ? 1.5 : 1)) * bl);
        if (b - a < 0.02) continue;
        parts.push({
          g: card(b - a - 0.018, courseH - 0.018),
          p: on(run, from + (a + b) / 2, proud(0.0045), y),
          r: flatOn,
          c: tone(CONCRETE, run.id * 41 + row * 13 + i * 3.7, 0.075),
        });
      }
    }
    // The kick board along the bottom, and the timber waler along the top with a bolt at every block.
    parts.push({ g: card(L, KICK), p: on(run, mid, proud(0.0045), KICK / 2), r: flatOn, c: TIMBER_DEEP });
    parts.push({ g: card(L, 0.014), p: on(run, mid, proud(0.007), KICK), r: flatOn, c: '#5c4428' });
    parts.push({ g: card(L, WALER), p: on(run, mid, proud(0.0045), WH - WALER / 2), r: flatOn, c: TIMBER });
    parts.push({ g: card(L, 0.016), p: on(run, mid, proud(0.007), WH - WALER), r: flatOn, c: TIMBER_DEEP });
    for (let i = 0; i < count; i++) {
      const g = new THREE.CircleGeometry(0.024, 6);
      parts.push({ g, p: on(run, from + (i + 0.5) * bl, proud(0.0075), WH - WALER / 2), r: flatOn, c: '#6b7278' });
    }
    if (!run.long) {
      // The far wall is formwork, the pour not yet struck: sheets of ply between timber soldiers, two rows of tie cones in every sheet.
      const sheets = FORM_SHEETS;
      const sh = WH - KICK - WALER;
      for (let k = 0; k < sheets; k++) {
        const s0 = ((k + 0.5) / sheets) * L;
        parts.push({ g: card(L / sheets - 0.012, sh - 0.012), p: on(run, s0, proud(0.0045), KICK + sh / 2), r: flatOn, c: tone('#b7986a', k * 3 + 1, 0.06) });
        for (const dy of [0.3, 0.7]) {
          for (const ds of [-0.2, 0.2]) {
            parts.push({ g: new THREE.CircleGeometry(0.026, 6), p: on(run, s0 + ds, proud(0.0075), KICK + sh * dy), r: flatOn, c: '#5c4428' });
          }
        }
      }
      for (let k = 0; k <= sheets; k++) {
        parts.push({ g: card(0.075, sh), p: on(run, (k / sheets) * L + (k === 0 ? 0.0375 : k === sheets ? -0.0375 : 0), proud(0.0075), KICK + sh / 2), r: flatOn, c: TIMBER_DEEP });
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On the flat top of each, right under
  // the camera: a bucket with a trowel in it on one, a coil of rope on the other.
  const top = WH + 0.25;
  const a = (dx: number, y: number, dz: number): V3 => [-CX + dx, top + y, CZ + dz];
  parts.push({ g: cyl(0.2, 0.16, 0.22, 12), p: a(0, 0.11, 0), c: DENIM });
  parts.push(disc(0.185, '#a3a29b', a(0, 0.2, 0), 12));
  parts.push({ g: hoop(0.2, 0.014, 12, 4), p: a(0, 0.22, 0), c: STEEL });
  parts.push(rod(a(0.02, 0.2, 0.02), a(0.17, 0.36, -0.1), 0.02, TIMBER_DEEP, 0.022, 5));
  const b = (dx: number, y: number, dz: number): V3 => [CX + dx, top + y, CZ + dz];
  for (let i = 0; i < 3; i++) parts.push({ g: hoop(0.2 - i * 0.045, 0.03, 14, 5), p: b(0, 0.03 + i * 0.012, 0), c: tone('#c2a878', i * 3, 0.08) });
  parts.push(rod(b(0.2, 0.03, 0), b(0.26, 0.03, 0.16), 0.028, '#c2a878', 0.028, 5));
  return parts;
}

/** The walls: one draw call. */
export function SiteWalls() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.82} />;
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the wall under each far corner's piece: blockwork like the walls, a slab on it. Its top is at WH + 0.07. */
function pier(): Part[] {
  const parts: Part[] = [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: CONCRETE },
    { g: box(0.632, 0.17, 0.632), p: [0, 0.085, 0], c: TIMBER_DEEP },
    { g: box(0.634, 0.2, 0.634), p: [0, WH - 0.1, 0], c: TIMBER },
    { g: box(0.7, 0.07, 0.7), p: [0, WH + 0.035, 0], c: CONCRETE_DEEP },
  ];
  for (let row = 1; row < COURSES; row++) parts.push({ g: box(0.626, 0.016, 0.626), p: [0, 0.17 + (row * (WH - 0.37)) / COURSES, 0], c: JOINT });
  return parts;
}

/** A lattice beam from `a` to `b`: three chords of tube, a zigzag of lacing along the top one. */
function latticeParts(a: V3, b: V3, wide: number, deep: number, bays: number, c: string): Part[] {
  const parts: Part[] = [];
  const at = (k: number, side: number, up: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + up, a[2] + (b[2] - a[2]) * k + side];
  for (const e of [-1, 1]) parts.push(rod(at(0, e * wide, 0), at(1, e * wide * 0.5, 0), 0.024, c, 0.02, 4));
  parts.push(rod(at(0, 0, deep), at(1, 0, deep * 0.4), 0.024, c, 0.02, 4));
  for (let i = 0; i < bays; i++) {
    const k0 = i / bays;
    const k1 = (i + 1) / bays;
    const e = i % 2 ? 1 : -1;
    const w0 = wide * (1 - 0.5 * k0);
    const w1 = wide * (1 - 0.5 * k1);
    parts.push(rod(at(k0, e * w0, 0), at(k1, -e * w1, 0), 0.014, c, 0.014, 3));
    parts.push(rod(at(k0, e * w0, 0), at((k0 + k1) / 2, 0, deep * (1 - 0.6 * k0)), 0.012, c, 0.012, 3));
  }
  return parts;
}

/** The crane's color: an amber, a shade brighter than the site's ochre so that the lattice stands off the earth under it. Still darker and browner than the Yellow face. */
export const CRANE_HUE = '#c8942c';

/** What of the crane stands still: the pier, four ballast blocks, and the mast, a lattice tower with a slewing ring on top. */
export function craneBaseParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pier()];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push({ g: box(0.2, 0.09, 0.2), p: [sx * 0.2, base + 0.045, sz * 0.2], c: tone(CONCRETE, sx * 3 + sz, 0.08) });
  }
  const m = 0.085;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push(rod([sx * m, base + 0.06, sz * m], [sx * m, base + CRANE.mast, sz * m], 0.016, CRANE_HUE, 0.016, 4));
  }
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const y0 = base + 0.08 + (i / tiers) * (CRANE.mast - 0.1);
    const y1 = base + 0.08 + ((i + 1) / tiers) * (CRANE.mast - 0.1);
    const e = i % 2 ? 1 : -1;
    parts.push(rod([-m, y0, e * m], [m, y1, e * m], 0.009, CRANE_HUE, 0.009, 3));
    parts.push(rod([e * m, y0, -m], [e * m, y1, m], 0.009, CRANE_HUE, 0.009, 3));
    parts.push(rod([-m, y0, -e * m], [m, y1, -e * m], 0.009, CRANE_HUE, 0.009, 3));
    parts.push(rod([-e * m, y0, -m], [-e * m, y1, m], 0.009, CRANE_HUE, 0.009, 3));
  }
  parts.push({ g: cyl(0.15, 0.15, 0.04, 12), p: [0, base + CRANE.mast, 0], c: '#5d646a' });
  return parts;
}

/**
 * What of the crane turns, built about the top of the mast with the
 * jib pointing along -x: the jib, a lattice beam that narrows to its
 * tip; the counter jib behind with its blocks of ballast; the cab
 * beside the mast, a teal box with a dark window in its roof and
 * front; the cat head over the middle and the two ties down to the
 * jib and the counter jib.
 */
export function craneJibParts(): Part[] {
  const parts: Part[] = [];
  parts.push({ g: cyl(0.13, 0.13, 0.035, 12), p: [0, 0.035, 0], c: CRANE_HUE });
  parts.push(...latticeParts([-0.06, 0.07, 0], [-CRANE.jib, 0.07, 0], 0.11, 0.15, 10, CRANE_HUE));
  // The walkway along the bottom of the jib: what gives it its weight from overhead. As wide as the truss, a deeper amber.
  parts.push({ g: quad([-0.06, -0.1], [-CRANE.jib, -0.05], [-CRANE.jib, 0.05], [-0.06, 0.1]), p: [0, 0.066, 0], c: blend(CRANE_HUE, '#2a1c08', 0.34) });
  parts.push({ g: box(0.06, 0.08, 0.15), p: [-CRANE.jib, 0.085, 0], c: CORAL });
  // The counter jib: a deck with two rails, and the ballast on its end.
  parts.push({ g: box(CRANE.counter, 0.02, 0.15), p: [CRANE.counter / 2 + 0.04, 0.07, 0], c: '#5d646a' });
  for (const e of [-1, 1]) parts.push(rod([0.05, 0.085, e * 0.075], [CRANE.counter + 0.04, 0.085, e * 0.075], 0.012, CRANE_HUE, 0.012, 4));
  for (let i = 0; i < 3; i++) parts.push({ g: box(0.065, 0.13, 0.17), p: [CRANE.counter - 0.1 + i * 0.07, 0.02, 0], c: tone(CONCRETE, i * 5 + 1, 0.1) });
  // The cab.
  parts.push({ g: box(0.17, 0.14, 0.15), p: [-0.07, 0.1, 0.2], c: TEAL });
  parts.push({ g: lid(0.13, 0.11), p: [-0.07, 0.172, 0.2], c: CREAM });
  parts.push({ g: box(0.02, 0.07, 0.12), p: [-0.16, 0.115, 0.2], c: '#27323c' });
  // The cat head and its ties.
  const head: V3 = [0, 0.34, 0];
  for (const e of [-1, 1]) parts.push(rod([e * 0.05, 0.05, 0], head, 0.014, CRANE_HUE, 0.01, 4));
  parts.push(rod(head, [-CRANE.jib * 0.62, 0.18, 0], 0.006, '#4a4f54', 0.006, 3));
  parts.push(rod(head, [CRANE.counter - 0.04, 0.09, 0], 0.006, '#4a4f54', 0.006, 3));
  // The trolley the hook hangs from.
  // (A coral carriage across the full width of the jib, with a dark sheave on it: the one spot of color out along the truss.)
  parts.push({ g: box(0.15, 0.05, 0.25), p: [-CRANE.trolley, 0.05, 0], c: CORAL });
  parts.push({ g: box(0.07, 0.03, 0.1), p: [-CRANE.trolley, 0.09, 0], c: '#33373b' });
  return parts;
}

/** What hangs from the trolley, built hanging from the origin: the rope, the hook block, two slings, and a bundle of scaffold boards. */
export function craneLoadParts(): Part[] {
  const d = CRANE.drop;
  const parts: Part[] = [
    rod([0, 0, 0], [0, -d + 0.14, 0], 0.005, '#33373b', 0.005, 3),
    { g: box(0.075, 0.08, 0.055), p: [0, -d + 0.13, 0], c: CORAL },
  ];
  for (const e of [-1, 1]) parts.push(rod([0, -d + 0.1, 0], [0, -d + 0.02, e * 0.14], 0.005, '#33373b', 0.005, 3));
  for (let i = 0; i < 3; i++) parts.push({ g: box(0.085, 0.03, 0.44), p: [(i - 1) * 0.09, -d, 0], c: tone(PLANK, i * 7 + 2, 0.1) });
  for (let i = 0; i < 2; i++) parts.push({ g: box(0.085, 0.03, 0.42), p: [(i - 0.5) * 0.09, -d + 0.032, 0.01], c: tone(TIMBER, i * 3 + 5, 0.1) });
  for (const e of [-1, 1]) parts.push({ g: box(0.29, 0.07, 0.018), p: [0, -d + 0.012, e * 0.14], c: '#33373b' });
  return parts;
}

const SWAY: [number, number] = [0, 0];

/** The tower crane on the far left corner. Its jib slews slowly to and fro over the yard, never over the tray, and the bundle on its hook swings a little as it goes. */
function TowerCrane() {
  const base = WH + 0.07;
  const still = useBuilt(() => fuse(craneBaseParts()));
  const jibGeo = useBuilt(() => fuse(craneJibParts()));
  const loadGeo = useBuilt(() => fuse(craneLoadParts()));
  const jib = useRef<THREE.Group | null>(null);
  const load = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      // The jib is built pointing left; turning it this way takes it round toward the far end, away from the tray.
      if (jib.current) jib.current.rotation.y = -slewAt(t);
      swayAt(t, SWAY);
      if (load.current) load.current.rotation.set(SWAY[1], 0, SWAY[0]);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={still} rough={0.75} />
      <group ref={jib} position={[0, base + CRANE.mast, 0]}>
        <Fused geo={jibGeo} rough={0.6} />
        <group ref={load} position={[-CRANE.trolley, 0.03, 0]}>
          <Fused geo={loadGeo} rough={0.8} />
        </group>
      </group>
    </group>
  );
}

/** The mixer's drum: how big round, how long, how far it is tipped back from upright, and how many turns its stripe makes. */
export const DRUM = { r: 0.31, long: 0.62, tip: 0.72 } as const;

/** The drum, standing on its base about the origin: a pear of denim steel with a cream stripe wound round it, a dark mouth and wet concrete inside. */
export function drumGeometry(): THREE.BufferGeometry {
  const { r, long } = DRUM;
  const profile: [number, number][] = [
    [0.0, 0],
    [r * 0.62, 0.0],
    [r * 0.9, long * 0.16],
    [r, long * 0.42],
    [r * 0.9, long * 0.68],
    [r * 0.6, long * 0.94],
    [r * 0.56, long],
  ];
  const AROUND = 16;
  const lathe = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), AROUND);
  const stripe = blend(CREAM, DENIM, 0.12);
  const painted = paintByFace(lathe, (x, y, z) => {
    // The steel ring round the mouth, and a darker band round the belly where the drum is driven.
    if (y > long * 0.93) return '#6b7278';
    if (y > long * 0.42 && y < long * 0.68) return blend(DENIM, '#16222e', 0.3);
    // The stripes run from the base to the mouth, by whole segments of the round, so that their edges are straight: two of cream, six of denim, twice round.
    const seg = Math.floor(((Math.atan2(z, x) + PI * 2) % (PI * 2)) / ((PI * 2) / AROUND));
    return seg % (AROUND / 2) < 2 ? stripe : DENIM;
  });
  return fuse([
    { g: painted },
    disc(r * 0.56, '#2c2f33', [0, long - 0.004, 0], 14),
    disc(r * 0.47, '#a3a29b', [0, long - 0.07, 0], 12),
    // A paddle inside, which is what shows that it turns.
    { g: box(r * 0.9, 0.02, 0.04), p: [0, long - 0.06, 0], c: '#5d646a' },
  ]);
}

/** What of the mixer stands still: the pier, the steel frame the drum sits in, the motor with its cover, two wheels and a tow bar. */
export function mixerFrameParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pier()];
  for (const e of [-1, 1]) {
    parts.push({ g: box(0.045, 0.045, 0.56), p: [e * 0.24, base + 0.07, 0], c: RUST });
    parts.push(rod([e * 0.24, base + 0.07, -0.18], [e * 0.25, base + 0.38, -0.02], 0.02, RUST, 0.02, 5));
    parts.push(rod([e * 0.24, base + 0.07, 0.18], [e * 0.25, base + 0.38, -0.02], 0.02, RUST, 0.02, 5));
    parts.push({ g: cyl(0.1, 0.1, 0.06, 10), p: [e * 0.3, base + 0.1, -0.2], r: [0, 0, PI / 2], c: INK });
    parts.push({ g: cyl(0.045, 0.045, 0.065, 8), p: [e * 0.3, base + 0.1, -0.2], r: [0, 0, PI / 2], c: STEEL });
  }
  parts.push({ g: box(0.5, 0.045, 0.045), p: [0, base + 0.07, 0.26], c: RUST });
  parts.push({ g: box(0.2, 0.2, 0.17), p: [0, base + 0.15, -0.27], c: TEAL });
  parts.push({ g: lid(0.16, 0.13), p: [0, base + 0.252, -0.27], c: TEAL_DEEP });
  for (let i = 0; i < 3; i++) parts.push({ g: lid(0.12, 0.016), p: [0, base + 0.254, -0.31 + i * 0.04], c: INK });
  // The hand wheel that tips the drum.
  parts.push({ g: hoop(0.09, 0.012, 10, 4), p: [0.31, base + 0.4, -0.02], r: [0, 0, PI / 2], c: INK });
  return parts;
}

/** The cement mixer on the far right corner: its drum, tipped back so that the camera looks into its mouth, turns all the time. */
function Mixer() {
  const base = WH + 0.07;
  const still = useBuilt(() => fuse(mixerFrameParts()));
  const drumGeo = useBuilt(() => drumGeometry());
  const drum = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (drum.current) drum.current.rotation.y = t * DRUM_TURN;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={still} rough={0.7} />
      <group position={[0, base + 0.22, -0.16]} rotation={[DRUM.tip, 0, 0]}>
        <mesh ref={drum} geometry={drumGeo}>
          <meshStandardMaterial vertexColors roughness={0.55} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/** The far corners: the tower crane on the left, the cement mixer on the right. */
export function SiteCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <TowerCrane /> : <Mixer />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const SHELF_IN = 0.2;
const SHELF_FORE = 0.3;

/** A hard hat on a round rubber mat, seen from above. */
export function hatTrayParts(): Part[] {
  return [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: '#3c3a36' },
    { g: flatRing(0.215, 0.24, 20), p: [0, 0.028, 0], c: '#56534c' },
    moved(hatParts(OCHRE, 0.19, 14), [0, 0.026, -0.01], 0.35),
  ];
}

/** A cone on its square foot, seen from above: rings of rust and cream. */
export function coneTrayParts(): Part[] {
  return [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: '#56534c' },
    { g: box(0.34, 0.03, 0.34), p: [0, 0.04, 0], r: [0, 0.3, 0], c: '#2f2c28' },
    { g: cyl(0.03, 0.14, 0.4, 14), p: [0, 0.255, 0], c: RUST },
    { g: new THREE.CylinderGeometry(0.066, 0.094, 0.1, 14, 1, true), p: [0, 0.27, 0], c: CREAM },
    disc(0.03, blend(RUST, '#1c1008', 0.35), [0, 0.456, 0], 10),
  ];
}

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: on the left a hard hat,
 * on the right a traffic cone. Carried on a bracket in toward the
 * board, because the posts stand at the very edge of what a phone
 * shows.
 */
export function SiteShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const dx = left ? SHELF_IN : -SHELF_IN;
  const geo = useBuilt(() => {
    const piece = fuse(left ? hatTrayParts() : coneTrayParts());
    piece.scale(0.9, 0.9, 0.9);
    piece.translate(dx, 1.3, SHELF_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, SHELF_FORE], 0.03, STEEL, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: STEEL },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.6} />;
}

/* ── the yard ─────────────────────────────────────────────────────── */

const RD: [number, number] = [0, 0];

/** The haul road: beaten earth right round the tray, the two lines a truck's wheels have worn in it and the tread they have printed. One ribbon of flat faces. */
export function roadGeometry(): THREE.BufferGeometry {
  const STEP = 0.11;
  const n = Math.round(ROAD_LENGTH / STEP);
  const pos: number[] = [];
  const colr: number[] = [];
  const c = new THREE.Color();
  const band = (x0: number, z0: number, nx0: number, nz0: number, x1: number, z1: number, nx1: number, nz1: number, a: number, b: number, y: number, hue: string) => {
    c.set(hue);
    const p = [
      [x0 + nx0 * a, z0 + nz0 * a], [x1 + nx1 * a, z1 + nz1 * a], [x1 + nx1 * b, z1 + nz1 * b],
      [x0 + nx0 * a, z0 + nz0 * a], [x1 + nx1 * b, z1 + nz1 * b], [x0 + nx0 * b, z0 + nz0 * b],
    ];
    for (const [x, z] of p) {
      pos.push(x, y, z);
      colr.push(c.r, c.g, c.b);
    }
  };
  const W = ROAD.wide / 2;
  const TRACK = TRUCK.wide / 2 - 0.045;
  for (let i = 0; i < n; i++) {
    const h0 = roadAt((i / n) * ROAD_LENGTH, RD);
    const x0 = RD[0];
    const z0 = RD[1];
    const h1 = roadAt(((i + 1) / n) * ROAD_LENGTH, RD);
    const x1 = RD[0];
    const z1 = RD[1];
    // Across the road, to the right of the way it goes.
    const nx0 = Math.cos(h0);
    const nz0 = -Math.sin(h0);
    const nx1 = Math.cos(h1);
    const nz1 = -Math.sin(h1);
    const y = GROUND + 0.004;
    band(x0, z0, nx0, nz0, x1, z1, nx1, nz1, -W, W, y, tone('#66503a', i * 0.37, 0.035));
    for (const e of [-1, 1]) {
      // The wheel's line, and the tread in it: every other print a shade darker.
      band(x0, z0, nx0, nz0, x1, z1, nx1, nz1, e * TRACK - 0.04, e * TRACK + 0.04, y + 0.003, i % 2 ? '#4f3d2c' : '#5a4633');
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colr), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** The paler of the two heaps' earth: the heap is built in it, and the life tints the other one down from it. */
export const HEAP_HUE = blend(EARTH, '#8a6a48', 0.25);

/** A heap of earth on the origin: a low mound, lumps on it and round its foot. */
export function heapParts(r: number, high: number, seed: number, hue = EARTH): Part[] {
  // The mound itself: smooth, darker round its foot and paler on top, where it has dried.
  const mound = paintByFace(new THREE.SphereGeometry(1, 14, 6, 0, PI * 2, 0, PI / 2), (_x, y) =>
    y > 0.72 ? blend(hue, '#c9a57a', 0.2) : y > 0.38 ? hue : blend(hue, '#2a1c12', 0.2),
  );
  mound.computeVertexNormals();
  const parts: Part[] = [{ g: mound, s: [r, high, r * 0.94] }];
  for (let i = 0; i < 7; i++) {
    const a = jit(seed + i, 1) * PI * 2;
    const d = r * (0.3 + jit(seed + i, 2) * 0.8);
    const s = 0.022 + jit(seed + i, 3) * 0.028;
    parts.push({
      g: ball(1, 5, 3),
      p: [Math.cos(a) * d, Math.max(0.01, high * (1 - (d / r) * (d / r)) * 0.9), Math.sin(a) * d],
      s: [s, s * 0.7, s],
      c: i % 3 ? blend(hue, '#2a1c12', 0.25) : blend(hue, '#c9a57a', 0.2),
      flat: true,
    });
  }
  return parts;
}

/** A puddle lying on the ground: a dark pool with the sky in it, a paler edge of wet earth. */
function puddleParts(x: number, z: number, r: number, seed: number): Part[] {
  const blob = (k: number, c: string, y: number): Part => {
    const g = new THREE.CircleGeometry(r * k, 12);
    const p = g.getAttribute('position');
    for (let i = 1; i < p.count; i++) {
      const a = Math.atan2(p.getY(i), p.getX(i));
      const w = 1 + 0.2 * Math.sin(a * 3 + seed) + 0.12 * Math.sin(a * 5 + seed * 2.3);
      p.setXY(i, p.getX(i) * w * 1.25, p.getY(i) * w * 0.85);
    }
    g.rotateX(-PI / 2);
    return { g, p: [x, GROUND + y, z], c };
  };
  return [blob(1.18, '#55402e', 0.005), blob(1, '#55707e', 0.007), blob(0.55, '#7391a0', 0.009)];
}

/** Where the cones stand along the outside of the road: [x, z]. Small, and never where a machine is. */
export const ROAD_CONES: readonly (readonly [number, number])[] = [
  [-3.53, 2.5], [-3.56, 0.9], [-3.6, -0.8], [-3.64, -2.3],
  [3.53, 2.5], [3.56, 0.9], [3.6, -0.8],
];

/** The mesh fence beyond the far props: where each panel's middle is, along x. */
export const FENCE = { z: -9.4, panels: [-2.9, -1.0, 0.95, 2.85], wide: 1.5, high: 0.34 } as const;

/**
 * The yard, standing still: the haul road; the excavator's own patch of
 * churned earth and the trench at its feet (its two heaps are the
 * life's, because they grow and sink); the tipping grate in the road with its timber
 * curb, and the post of the warning lamp beside it; cones along the
 * outside of the road; two puddles; and a run of mesh fence beyond the
 * far props, its mesh a toned-down rust.
 */
export function yardParts(): Part[] {
  const parts: Part[] = [{ g: roadGeometry() }];
  const y0 = GROUND;
  // The excavator's patch.
  parts.push(disc(0.36 * DIGGER.scale, '#5f4833', [DIGGER.x, y0 + 0.003, DIGGER.z], 14));
  // (The two heaps are the life's: they grow and sink as the excavator moves them. constructionsiteLife.tsx.)
  // The trench at its feet, which the truck's buckets are dug out of: a dark cut with a lip of turned earth round it.
  const tx = DIGGER.x + DIGGER.armX * DIGGER.scale;
  parts.push({ g: lid(TRENCH.wide + 0.07, TRENCH.long + 0.07), p: [tx, y0 + 0.005, TRENCH.z], c: blend(EARTH, '#c9a57a', 0.12) });
  parts.push({ g: lid(TRENCH.wide, TRENCH.long), p: [tx, y0 + 0.007, TRENCH.z], c: '#33241a' });
  parts.push({ g: lid(TRENCH.wide - 0.08, TRENCH.long - 0.07), p: [tx + 0.01, y0 + 0.009, TRENCH.z + 0.012], c: '#1f1610' });
  // The grate: a dark hopper under steel bars, a timber curb round it.
  const G = GRATE.wide;
  parts.push({ g: lid(G, G), p: [GRATE.x, y0 + 0.009, GRATE.z], c: '#1d1f21' });
  for (let i = 0; i < 5; i++) parts.push({ g: lid(0.02, G), p: [GRATE.x + (i - 2) * (G / 5), y0 + 0.012, GRATE.z], c: '#7a8188' });
  for (const e of [-1, 1]) {
    parts.push({ g: box(G + 0.1, 0.03, 0.05), p: [GRATE.x, y0 + 0.015, GRATE.z + e * (G / 2 + 0.025)], c: TIMBER_DEEP });
    parts.push({ g: box(0.05, 0.03, G), p: [GRATE.x + e * (G / 2 + 0.025), y0 + 0.015, GRATE.z], c: TIMBER });
  }
  // The lamp's post, beside the grate, on a concrete foot.
  parts.push({ g: box(0.14, 0.06, 0.14), p: [LAMP_AT[0], y0 + 0.03, LAMP_AT[2]], c: CONCRETE });
  parts.push({ g: cyl(0.02, 0.024, LAMP_AT[1] - 0.05, 6), p: [LAMP_AT[0], y0 + (LAMP_AT[1] - 0.05) / 2, LAMP_AT[2]], c: '#3a3c3e' });
  parts.push({ g: cyl(0.05, 0.05, 0.03, 8), p: [LAMP_AT[0], y0 + LAMP_AT[1] - 0.04, LAMP_AT[2]], c: '#3a3c3e' });
  for (const [x, z] of ROAD_CONES) parts.push(moved(coneParts(0.2, 6), [x, y0, z], jit(x * 3 + z, 2)));
  parts.push(...puddleParts(-3.66, -1.55, 0.11, 2), ...puddleParts(3.64, -1.6, 0.1, 5));
  // What stands about, where the theme puts it.
  parts.push(...standingParts());
  // The fence: posts on concrete feet, a panel of mesh between each pair, two wires along it.
  for (const x of FENCE.panels) {
    for (const e of [-1, 1]) {
      parts.push({ g: cyl(0.016, 0.016, FENCE.high + 0.06, 4), p: [x + e * (FENCE.wide / 2), y0 + (FENCE.high + 0.06) / 2, FENCE.z], c: '#6b7278' });
      parts.push({ g: box(0.16, 0.05, 0.1), p: [x + e * (FENCE.wide / 2), y0 + 0.025, FENCE.z], c: CONCRETE });
    }
    parts.push({ g: card(FENCE.wide - 0.04, FENCE.high - 0.06), p: [x, y0 + FENCE.high / 2 + 0.04, FENCE.z], c: '#ad6c42' });
    // The mesh: lines both ways, a shade deeper, and a pale band along the top where it is tied to the wire.
    for (const k of [0.3, 0.55, 0.8]) parts.push({ g: card(FENCE.wide - 0.04, 0.012), p: [x, y0 + 0.04 + FENCE.high * k, FENCE.z + 0.002], c: '#8a5230' });
    for (let i = 1; i < 14; i++) parts.push({ g: card(0.012, FENCE.high - 0.06), p: [x - FENCE.wide / 2 + 0.02 + (i / 14) * (FENCE.wide - 0.04), y0 + FENCE.high / 2 + 0.04, FENCE.z + 0.002], c: '#8a5230' });
    parts.push({ g: card(FENCE.wide - 0.04, 0.022), p: [x, y0 + FENCE.high + 0.01, FENCE.z + 0.003], c: '#c9a57a' });
  }
  return parts;
}

/** How far the road roller is turned from facing the player. */
export const ROLLER_TURN = 0.5;

/** One of the theme's props as parts standing on the origin, or nothing if the kind is not this board's. */
function propParts(p: PropPlacement): Part[] | null {
  const seed = p.x * 13 + p.z * 7;
  switch (p.kind) {
    case 'brickPallet': return brickPalletParts(seed);
    case 'cementBags': return cementBagParts(seed);
    // Along the strip where it stands in one, across the far end where it stands there.
    case 'pipeStack': return p.z > -8 ? pipeStackParts(seed) : [moved(pipeStackParts(seed), [0, 0, 0], PI / 2)];
    case 'cableDrum': return cableDrumParts(seed);
    case 'siteSkip': return skipParts(seed);
    case 'roadRoller': return [moved(rollerParts(), [0, 0, 0], ROLLER_TURN)];
    case 'culvertRings': return culvertParts(seed);
    default: return null;
  }
}

/**
 * Every piece that stands about, where the theme puts it. A prop is
 * mounted on the tray's own zero and the ground is a hand lower, so
 * each is stood on the ground first, then scaled and set down exactly
 * as ThemedArena.tsx's own group would have done it.
 */
export function standingParts(): Part[] {
  const out: Part[] = [];
  for (const p of ARENA_THEMES.constructionsite.props) {
    const parts = propParts(p);
    if (!parts) continue;
    const g = fuse(parts);
    const k = p.scale ?? 1;
    g.translate(0, GROUND, 0);
    g.scale(k, k, k);
    g.translate(p.x, 0, p.z);
    out.push({ g });
  }
  return out;
}

/** Where the warning lamp is: beside the grate, on the outside of the road, on its post. [x, how high above the ground, z]. */
export const LAMP_AT: V3 = [GRATE.x + 0.4, 0.5, GRATE.z + 0.1];

/** The yard: one draw call for everything that stands still in it, and the lamp, which breathes. */
export function SiteYard() {
  const geo = useBuilt(() => fuse(yardParts()));
  const lamp = useRef<THREE.MeshBasicMaterial | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const k = beaconAt(t);
      if (lamp.current) lamp.current.color.setRGB(0.62 + 0.38 * k, 0.4 + 0.3 * k, 0.12 + 0.1 * k);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.95} />
      <mesh position={[LAMP_AT[0], GROUND + LAMP_AT[1], LAMP_AT[2]]}>
        <sphereGeometry args={[0.05, 8, 5, 0, PI * 2, 0, PI / 2]} />
        <meshBasicMaterial ref={lamp} color="#e0a040" toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ── what stands about the site ───────────────────────────────────── */

/*
  What stands about is in the theme's own list of props (themeData.ts),
  where every board's is, and ThemedArena.tsx mounts a component for
  each. Here those components draw nothing: every one of the pieces is
  built into the yard's one mesh instead (standingParts), stood where
  the theme puts it, so that nine things cost no draw calls at all.
*/

/** A pallet on the origin: three bearers, five slats. `w` along x, `d` along z. */
function palletParts(w: number, d: number): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) parts.push({ g: box(0.05, 0.05, d), p: [(i - 1) * (w / 2 - 0.03), 0.025, 0], c: TIMBER_DEEP });
  for (let i = 0; i < 5; i++) parts.push({ g: box(w, 0.018, d / 5 - 0.02), p: [0, 0.059, (i - 2) * (d / 5)], c: tone(PLANK, i * 3 + 1, 0.1) });
  return parts;
}

/** How a pallet of bricks is stacked: so many bricks along and across, so many courses, how big a brick is. */
export const BRICKS = { along: 4, across: 3, courses: 4, long: 0.15, wide: 0.075, high: 0.055 } as const;

/** A pallet of bricks: four courses, each laid across the one under it, the top course a few short where somebody has started on it. */
export function brickPalletParts(seed: number): Part[] {
  const B = BRICKS;
  const W = B.along * B.long;
  const D = B.across * B.wide * 2;
  const parts: Part[] = [...palletParts(W + 0.06, D + 0.06)];
  const y0 = 0.068;
  // The courses under the top one are a block of brick with its joints drawn on the two faces the camera sees.
  const under = (B.courses - 1) * B.high;
  parts.push({ g: box(W, under, D), p: [0, y0 + under / 2, 0], c: BRICK });
  for (let k = 1; k < B.courses - 1; k++) parts.push({ g: card(W, 0.008), p: [0, y0 + k * B.high, D / 2 + 0.002], c: '#6b3a2c' });
  for (let i = 1; i < B.along; i++) parts.push({ g: card(0.008, under), p: [-W / 2 + i * B.long, y0 + under / 2, D / 2 + 0.002], c: '#6b3a2c' });
  // The top course: every brick its own, a shade apart, some taken.
  parts.push({ g: lid(W, D), p: [0, y0 + under + 0.001, 0], c: '#6b3a2c' });
  for (let i = 0; i < B.along; i++) {
    for (let j = 0; j < B.across * 2; j++) {
      if (jit(seed + i * 7 + j, 1) < 0.2) continue;
      parts.push({
        g: box(B.long - 0.012, B.high, B.wide - 0.01),
        p: [-W / 2 + (i + 0.5) * B.long, y0 + under + B.high / 2, -D / 2 + (j + 0.5) * B.wide],
        c: tone(BRICK, seed + i * 3 + j * 5, 0.12),
      });
    }
  }
  // Two bricks on the ground beside it.
  parts.push({ g: box(B.long, B.high, B.wide), p: [W / 2 + 0.12, B.high / 2, 0.1], r: [0, 0.5, 0], c: tone(BRICK, seed + 91, 0.1) });
  parts.push({ g: box(B.long, B.high, B.wide), p: [W / 2 + 0.1, B.high / 2, -0.08], r: [0, -0.3, 0], c: tone(BRICK, seed + 93, 0.1) });
  return parts;
}

export function BrickPallet(_at: { seed: number }) {
  return null;
}

/** Bags of cement on a pallet: fat paper sacks, two and two and one, a band of teal printed round each. */
export function cementBagParts(seed: number): Part[] {
  const parts: Part[] = [...palletParts(0.66, 0.6)];
  const bag = (x: number, y: number, z: number, yaw: number, k: number): Part[] => {
    const hue = tone('#b9ab8c', seed + k * 3, 0.07);
    return [
      { g: ball(0.5, 8, 5), p: [x, y, z], r: [0, yaw, 0], s: [0.3, 0.12, 0.42], c: hue },
      { g: lid(0.2, 0.07), p: [x, y + 0.061, z], r: [0, yaw, 0], c: TEAL },
    ];
  };
  parts.push(...bag(-0.16, 0.12, 0, 0.04, 0), ...bag(0.16, 0.12, 0.01, -0.05, 1));
  parts.push(...bag(-0.15, 0.225, 0.01, -0.06, 2), ...bag(0.17, 0.225, -0.01, 0.08, 3));
  parts.push(...bag(0.02, 0.33, 0, PI / 2 + 0.1, 4));
  return parts;
}

export function CementBags(_at: { seed: number }) {
  return null;
}

/** How many pipes are in a stack: three on the bearers and two on top of them. */
export const PIPES = 5;

/** A stack of drain pipes on two bearers, chocked: each a tube you can see down, a collar on one end. Along z before it is turned. */
export function pipeStackParts(seed: number, long = 0.9): Part[] {
  const parts: Part[] = [];
  const r = 0.085;
  for (const z of [-long * 0.3, long * 0.3]) parts.push({ g: box(0.62, 0.04, 0.06), p: [0, 0.02, z], c: TIMBER_DEEP });
  const spots: [number, number][] = [[-0.19, 0], [0, 0], [0.19, 0], [-0.095, 1], [0.095, 1]];
  spots.forEach(([x, row], i) => {
    const y = 0.04 + r + row * r * 1.72;
    const dz = (jit(seed + i, 1) - 0.5) * 0.08;
    const hue = tone('#5c8794', seed + i * 3, 0.06);
    const pipe = tube(r, long, 10);
    pipe.rotateX(PI / 2);
    parts.push({ g: pipe, p: [x, y, dz], c: hue });
    const collar = tube(r * 1.14, 0.09, 10);
    collar.rotateX(PI / 2);
    parts.push({ g: collar, p: [x, y, dz + long / 2 - 0.045], c: blend(hue, '#16242a', 0.25) });
    // The dark down the pipe, at the end the camera looks into.
    const end = new THREE.CircleGeometry(r * 0.86, 10);
    parts.push({ g: end, p: [x, y, dz + long / 2 - 0.03], c: '#1b2a30' });
  });
  for (const e of [-1, 1]) parts.push({ g: box(0.06, 0.05, 0.06), p: [e * 0.3, 0.065, long * 0.3], r: [0, 0, e * 0.5], c: TIMBER });
  return parts;
}

export function PipeStack(_at: { seed: number; turn?: number }) {
  return null;
}

/** A cable drum lying on its side on the ground: two flanges of boards with bolts round them, black cable wound between, its end hanging out. */
export function cableDrumParts(seed: number): Part[] {
  const R = 0.3;
  const parts: Part[] = [
    { g: cyl(R, R, 0.035, 16), p: [0, 0.0175, 0], c: TIMBER_DEEP },
    { g: cyl(R * 0.8, R * 0.8, 0.2, 14), p: [0, 0.135, 0], c: '#2b2c2e' },
    { g: cyl(R, R, 0.035, 16), p: [0, 0.2525, 0], c: TIMBER },
  ];
  // The boards of the top flange, the bolts round it, and the hole through the middle.
  for (let i = -2; i <= 2; i++) {
    const half = Math.sqrt(R * R - (i * 0.11) * (i * 0.11)) - 0.012;
    parts.push({ g: lid(0.1, half * 2), p: [i * 0.11, 0.2715, 0], c: tone(PLANK, seed + i * 3, 0.1) });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.3;
    parts.push(disc(0.02, '#5d646a', [Math.cos(a) * R * 0.52, 0.273, Math.sin(a) * R * 0.52], 6));
  }
  parts.push(disc(0.055, '#1d1f21', [0, 0.273, 0], 10));
  parts.push({ g: flatRing(0.055, 0.085, 10), p: [0, 0.2725, 0], c: '#5d646a' });
  // The end of the cable, hanging out and lying on the ground.
  parts.push(rod([R * 0.78, 0.1, 0.02], [R + 0.08, 0.015, 0.12], 0.016, '#2b2c2e', 0.016, 4));
  parts.push(rod([R + 0.08, 0.015, 0.12], [R + 0.02, 0.015, 0.3], 0.016, '#2b2c2e', 0.016, 4));
  return parts;
}

export function CableDrum(_at: { seed: number }) {
  return null;
}

/** A skip: a steel tub wider at the top than at the bottom, moss green, a lifting lug at each corner, rubble in it and a plank sticking out. */
export function skipParts(seed: number): Part[] {
  const parts: Part[] = [];
  const tub = new THREE.CylinderGeometry(0.62, 0.42, 0.42, 4, 1, false, PI / 4);
  parts.push({ g: tub, p: [0, 0.24, 0], s: [1.18, 1, 0.74], c: MOSS });
  parts.push({ g: lid(0.95, 0.56), p: [0, 0.452, 0], c: blend(MOSS, '#141a10', 0.45) });
  // The rim, a shade lighter, as four bars.
  for (const e of [-1, 1]) {
    parts.push({ g: box(1.06, 0.04, 0.045), p: [0, 0.45, e * 0.31], c: blend(MOSS, CREAM, 0.18) });
    parts.push({ g: box(0.045, 0.04, 0.62), p: [e * 0.51, 0.45, 0], c: blend(MOSS, CREAM, 0.18) });
    for (const f of [-1, 1]) parts.push({ g: box(0.07, 0.07, 0.03), p: [e * 0.36, 0.34, f * 0.3], c: blend(MOSS, '#141a10', 0.3) });
  }
  parts.push({ g: box(0.9, 0.05, 0.5), p: [0, 0.03, 0], c: blend(MOSS, '#141a10', 0.4) });
  // What is in it: broken block, brick, a bent length of tube, an offcut of board.
  const fill = ['#8d8c85', BRICK, '#73726c', TIMBER, '#a3a29b'];
  for (let i = 0; i < 10; i++) {
    const x = (jit(seed + i, 1) - 0.5) * 0.78;
    const z = (jit(seed + i, 2) - 0.5) * 0.4;
    const s = 0.07 + jit(seed + i, 3) * 0.07;
    parts.push({ g: box(s * 1.5, s, s), p: [x, 0.44 + s * 0.3, z], r: [jit(seed + i, 4), jit(seed + i, 5) * 3, 0.3], c: tone(fill[i % fill.length], seed + i, 0.1) });
  }
  parts.push({ g: box(0.1, 0.03, 0.8), p: [0.2, 0.52, 0.05], r: [0.25, 0.9, 0], c: PLANK });
  parts.push(rod([-0.3, 0.5, -0.1], [-0.05, 0.6, 0.2], 0.018, STEEL, 0.018, 5));
  return parts;
}

export function SiteSkip(_at: { seed: number }) {
  return null;
}

/** A road roller, parked: a wide steel drum in front, a denim body, an open seat with a wheel to steer by, two fat tires behind, a lamp on a stalk. Its drum toward +z. */
export function rollerParts(): Part[] {
  const parts: Part[] = [];
  parts.push({ g: cyl(0.17, 0.17, 0.52, 14), p: [0, 0.17, 0.3], r: [0, 0, PI / 2], c: '#8a9198' });
  for (const e of [-1, 1]) {
    parts.push({ g: box(0.035, 0.1, 0.42), p: [e * 0.285, 0.2, 0.2], c: DENIM });
    parts.push({ g: cyl(0.17, 0.17, 0.13, 12), p: [e * 0.22, 0.17, -0.3], r: [0, 0, PI / 2], c: INK });
    parts.push({ g: cyl(0.075, 0.075, 0.135, 8), p: [e * 0.22, 0.17, -0.3], r: [0, 0, PI / 2], c: STEEL });
  }
  // The body: the engine's cover forward, the seat's well behind it.
  parts.push({ g: box(0.44, 0.2, 0.34), p: [0, 0.34, -0.02], c: DENIM });
  parts.push({ g: lid(0.34, 0.24), p: [0, 0.442, 0.0], c: blend(DENIM, CREAM, 0.16) });
  for (let i = 0; i < 4; i++) parts.push({ g: lid(0.26, 0.016), p: [0, 0.444, -0.08 + i * 0.05], c: blend(DENIM, '#101820', 0.4) });
  parts.push({ g: box(0.4, 0.16, 0.26), p: [0, 0.3, -0.3], c: blend(DENIM, '#101820', 0.18) });
  parts.push({ g: box(0.2, 0.05, 0.16), p: [0, 0.4, -0.32], c: '#3a3530' });
  parts.push({ g: box(0.2, 0.14, 0.04), p: [0, 0.47, -0.41], r: [-0.2, 0, 0], c: '#3a3530' });
  parts.push(rod([0, 0.4, -0.2], [0, 0.52, -0.16], 0.012, STEEL, 0.012, 4));
  parts.push({ g: hoop(0.07, 0.012, 10, 4), p: [0, 0.525, -0.16], r: [0.25, 0, 0], c: INK });
  parts.push(rod([0.19, 0.38, -0.4], [0.19, 0.555, -0.4], 0.012, STEEL, 0.012, 4));
  parts.push({ g: ball(0.04, 6, 4), p: [0.19, 0.575, -0.4], c: OCHRE });
  return parts;
}

export function RoadRoller(_at: { turn?: number }) {
  return null;
}

/** How many concrete rings stand in a row, and how big round each is. */
export const RINGS = { count: 3, r: 0.25, wall: 0.045, deep: 0.3 } as const;

/** Concrete drain rings stood on end in a row: from above, three thick gray rounds with the dark of the ground in each, the last one leaning on its neighbor. */
export function culvertParts(seed: number): Part[] {
  const parts: Part[] = [];
  const { r, wall, deep } = RINGS;
  for (let i = 0; i < RINGS.count; i++) {
    const hue = tone(CONCRETE, seed + i * 3, 0.07);
    const x = (i - 1) * (r * 2 + 0.03);
    const z = (jit(seed + i, 1) - 0.5) * 0.1;
    parts.push({ g: tube(r, deep, 14), p: [x, deep / 2, z], c: hue });
    parts.push({ g: tube(r - wall, deep, 14), p: [x, deep / 2, z], c: blend(hue, '#1c1c1a', 0.4) });
    parts.push({ g: flatRing(r - wall, r, 14), p: [x, deep, z], c: blend(hue, '#f0eadc', 0.12) });
    parts.push(disc(r - wall, '#4a3a2c', [x, 0.004, z], 12));
  }
  // A timber chock at each end, and a length of rebar lying across the tops.
  for (const e of [-1, 1]) parts.push({ g: box(0.08, 0.06, 0.3), p: [e * (r * 3 + 0.08), 0.03, 0], c: TIMBER_DEEP });
  parts.push(rod([-0.5, deep + 0.012, -0.12], [0.55, deep + 0.012, 0.14], 0.012, '#7a4a30', 0.012, 4));
  return parts;
}

export function CulvertRings(_at: { seed: number }) {
  return null;
}

/* ── the machines ─────────────────────────────────────────────────── */

/** The dump truck's cab color, a coral, and its bed's, a slate. Not the yellow of any real truck. */
export const TRUCK_HUES = { cab: CORAL, bed: '#5f6e7c' } as const;

/**
 * The truck without its bed, its nose toward +z, standing on the
 * origin: a dark chassis, six wheels, a coral cab with a pale roof, a
 * dark windscreen, a bumper and two lamps.
 */
export function truckParts(): Part[] {
  const { long, wide, cab } = TRUCK;
  const parts: Part[] = [];
  parts.push({ g: box(wide * 0.6, 0.05, long - 0.04), p: [0, 0.09, 0], c: '#33373b' });
  for (const e of [-1, 1]) {
    for (const z of [long / 2 - 0.12, -long / 2 + 0.11, -long / 2 + 0.26]) {
      parts.push({ g: cyl(0.064, 0.064, 0.06, 8), p: [e * (wide / 2 - 0.008), 0.064, z], r: [0, 0, PI / 2], c: INK });
    }
  }
  const cabLong = long - TRUCK.bed - 0.05;
  const cz = long / 2 - cabLong / 2;
  parts.push({ g: box(wide, cab - 0.09, cabLong), p: [0, 0.09 + (cab - 0.09) / 2, cz], c: TRUCK_HUES.cab });
  parts.push({ g: lid(wide - 0.05, cabLong - 0.07), p: [0, cab + 0.002, cz - 0.01], c: blend(TRUCK_HUES.cab, CREAM, 0.5) });
  // The windscreen: a dark band across the front of the roof and down the nose.
  parts.push({ g: lid(wide - 0.06, 0.05), p: [0, cab + 0.003, long / 2 - 0.04], c: '#27323c' });
  parts.push({ g: card(wide - 0.06, 0.09), p: [0, cab - 0.06, long / 2 + 0.002], c: '#27323c' });
  parts.push({ g: box(wide + 0.02, 0.04, 0.03), p: [0, 0.1, long / 2 + 0.01], c: '#8a9198' });
  for (const e of [-1, 1]) parts.push({ g: card(0.04, 0.03), p: [e * (wide / 2 - 0.04), 0.145, long / 2 + 0.003], c: '#e6d9a8' });
  return parts;
}

/**
 * The truck's bed, built about its hinge at the tail (the origin), its
 * front toward +z: a floor, two sides, a head board that leans over
 * the cab, a tail gate, three ribs down each side.
 */
export function bedParts(): Part[] {
  const { wide, bed, side } = TRUCK;
  const hue = TRUCK_HUES.bed;
  const deep = blend(hue, '#101418', 0.3);
  const parts: Part[] = [
    { g: box(wide, 0.02, bed), p: [0, 0.01, bed / 2], c: deep },
    { g: lid(wide - 0.04, bed - 0.03), p: [0, 0.022, bed / 2], c: blend(hue, '#101418', 0.5) },
    { g: box(wide, side + 0.04, 0.02), p: [0, (side + 0.04) / 2, bed - 0.01], c: hue },
    { g: box(wide, 0.016, 0.07), p: [0, side + 0.04, bed + 0.025], c: hue },
    { g: box(wide, side * 0.8, 0.016), p: [0, side * 0.4, 0.008], c: deep },
  ];
  for (const e of [-1, 1]) {
    parts.push({ g: box(0.02, side, bed), p: [e * (wide / 2 - 0.01), side / 2, bed / 2], c: hue });
    parts.push({ g: lid(0.02, bed), p: [e * (wide / 2 - 0.01), side + 0.001, bed / 2], c: blend(hue, CREAM, 0.3) });
  }
  return parts;
}

/** The earth in a truck's bed, about the middle of the bed's floor: a heap, lumps on it. One unit of it is a full load. */
export function loadParts(): Part[] {
  const { wide, bed } = TRUCK;
  return [
    { g: ball(0.5, 8, 4), p: [0, 0.02, 0], s: [wide - 0.06, 0.2, bed - 0.06], c: blend(EARTH, '#c9a57a', 0.22), flat: true },
    { g: ball(0.5, 6, 3), p: [0.03, 0.09, 0.06], s: [0.14, 0.1, 0.16], c: blend(EARTH, '#c9a57a', 0.18), flat: true },
    { g: ball(0.5, 5, 3), p: [-0.05, 0.08, -0.1], s: [0.1, 0.08, 0.1], c: EARTH_DEEP, flat: true },
  ];
}

/** The excavator's color, a teal a shade brighter than the site's own so that it stands off the earth, and the cream of its cab roof. */
export const DIGGER_HUE = '#2f9d96';

/** What the excavator stands on: two tracks with their pads, a turntable between. */
export function tracksParts(): Part[] {
  const parts: Part[] = [];
  for (const e of [-1, 1]) {
    parts.push({ g: box(0.11, 0.1, 0.44), p: [e * 0.15, 0.05, 0], c: '#2b2c2e' });
    for (const z of [-0.22, 0.22]) parts.push({ g: cyl(0.05, 0.05, 0.11, 8), p: [e * 0.15, 0.05, z], r: [0, 0, PI / 2], c: '#2b2c2e' });
    for (let i = 0; i < 7; i++) parts.push({ g: lid(0.11, 0.018), p: [e * 0.15, 0.101, (i - 3) * 0.066], c: '#4a4c4e' });
  }
  parts.push({ g: box(0.2, 0.06, 0.2), p: [0, 0.08, 0], c: '#3a3c3e' });
  parts.push({ g: cyl(0.12, 0.12, 0.03, 12), p: [0, 0.125, 0], c: '#5d646a' });
  return parts;
}

/** The excavator's house, about the middle of the turntable, facing +z: the engine's cover and counterweight behind, the cab on one side with a pale roof and dark glass, a stack. */
export function houseParts(): Part[] {
  const hue = DIGGER_HUE;
  const parts: Part[] = [
    { g: box(0.36, 0.15, 0.34), p: [0, 0.215, -0.03], c: hue },
    { g: cyl(0.18, 0.18, 0.15, 10, ), p: [0, 0.215, -0.2], s: [1, 1, 0.5], c: blend(hue, '#0e2020', 0.25) },
    { g: lid(0.17, 0.2), p: [0.085, 0.292, -0.08], c: blend(hue, '#0e2020', 0.2) },
    // The cab.
    { g: box(0.15, 0.17, 0.2), p: [-0.095, 0.375, 0.02], c: hue },
    { g: lid(0.13, 0.17), p: [-0.095, 0.462, 0.015], c: CREAM },
    { g: card(0.12, 0.11), p: [-0.095, 0.385, 0.122], c: '#27323c' },
    { g: lid(0.12, 0.03), p: [-0.095, 0.463, 0.1], c: '#27323c' },
    { g: cyl(0.018, 0.018, 0.1, 5), p: [0.12, 0.34, -0.16], c: '#3a3c3e' },
  ];
  for (let i = 0; i < 3; i++) parts.push({ g: lid(0.12, 0.014), p: [0.085, 0.294, -0.14 + i * 0.05], c: '#173c3a' });
  return parts;
}

/** The boom, built from its hinge (the origin) out along +z: a box girder that is deepest in the middle, a steel ram over it. */
export function boomParts(): Part[] {
  const L = DIGGER.boom;
  return [
    { g: box(0.11, 0.08, L), p: [0, 0, L / 2], c: DIGGER_HUE },
    { g: box(0.114, 0.04, L * 0.5), p: [0, 0.045, L * 0.45], c: blend(DIGGER_HUE, '#0e2020', 0.18) },
    // A pale band along the top of the girder, and the steel ram over it: what the camera overhead sees of the boom.
    { g: lid(0.05, L * 0.8), p: [0, 0.0665, L * 0.5], c: blend(DIGGER_HUE, CREAM, 0.42) },
    rod([0, 0.085, L * 0.16], [0, 0.08, L * 0.84], 0.018, '#c3c9ce', 0.018, 5),
    { g: cyl(0.04, 0.04, 0.125, 6), p: [0, 0, L], r: [0, 0, PI / 2], c: '#3a3c3e' },
  ];
}

/** The stick, built from its hinge on the end of the boom (the origin) out along +z. */
export function stickParts(): Part[] {
  const L = DIGGER.stick;
  return [
    { g: box(0.085, 0.065, L), p: [0, 0, L / 2], c: DIGGER_HUE },
    rod([0, 0.05, 0.02], [0, 0.045, L * 0.7], 0.014, '#c3c9ce', 0.014, 5),
    { g: cyl(0.03, 0.03, 0.1, 6), p: [0, 0, L], r: [0, 0, PI / 2], c: '#3a3c3e' },
  ];
}

/** The bucket, built from its hinge on the end of the stick (the origin): a dark steel scoop that opens toward +y when the bucket is curled to carry, three teeth along its lip. */
export function bucketParts(): Part[] {
  const w = 0.23;
  const hue = '#4a4f54';
  const parts: Part[] = [
    { g: box(w, 0.014, 0.17), p: [0, -0.085, 0.085], c: hue },
    { g: box(w, 0.11, 0.014), p: [0, -0.035, 0.0], c: hue },
    { g: box(w, 0.065, 0.014), p: [0, -0.057, 0.17], r: [0.5, 0, 0], c: hue },
    // A worn bright lip along the cutting edge.
    { g: box(w, 0.014, 0.02), p: [0, -0.022, 0.186], r: [0.5, 0, 0], c: '#aab1b7' },
  ];
  for (const e of [-1, 1]) parts.push({ g: box(0.014, 0.11, 0.17), p: [e * (w / 2), -0.035, 0.085], c: blend(hue, '#101418', 0.2) });
  for (let i = 0; i < 4; i++) parts.push({ g: cone(0.017, 0.06, 4), p: [(i - 1.5) * 0.056, -0.012, 0.21], r: [0.9, 0, 0], c: '#d6d0bc' });
  return parts;
}

/** The earth in the bucket, about the bucket's hinge: one unit of it is a full bucket. */
export function scoopParts(): Part[] {
  return [
    { g: ball(0.5, 7, 4), p: [0, -0.035, 0.085], s: [0.205, 0.15, 0.165], c: EARTH, flat: true },
    { g: ball(0.5, 5, 3), p: [0.03, 0.015, 0.1], s: [0.09, 0.07, 0.08], c: blend(EARTH, '#c9a57a', 0.2), flat: true },
    { g: ball(0.5, 5, 3), p: [-0.05, 0.005, 0.06], s: [0.07, 0.06, 0.07], c: EARTH_DEEP, flat: true },
  ];
}

/** What the worker wears: a rust vest with two pale bands over the shoulders, dark trousers, an ochre hard hat. */
export const WORKER_HUES = { vest: RUST, band: '#d8cfa8', hat: OCHRE, skin: '#d9a984', trousers: '#3f4a5c' } as const;

/** A worker standing on the origin and facing +z, so the camera sees the top of the hat, the shoulders and the bands of the vest. The arm that holds the paddle is its own piece. */
export function workerParts(): Part[] {
  const H = WORKER_HUES;
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.055, 0.035, 0.11), p: [s * 0.045, 0.0175, 0.012], c: '#4a3324' });
    parts.push(rod([s * 0.045, 0.03, 0], [s * 0.04, 0.2, -0.005], 0.03, H.trousers, 0.034, 6));
    // The bands of the vest, over each shoulder and down the front and the back.
    parts.push({ g: box(0.03, 0.012, 0.15), p: [s * 0.05, 0.387, 0], c: H.band });
  }
  parts.push({ g: cyl(0.075, 0.085, 0.17, 8), p: [0, 0.27, -0.005], c: H.vest });
  parts.push({ g: ball(0.5, 10, 6), p: [0, 0.335, -0.005], s: [WORKER.width, 0.1, 0.135], c: H.vest });
  parts.push({ g: tube(0.084, 0.03, 8), p: [0, 0.23, -0.005], c: H.band });
  // The arm that is not holding the paddle: hanging.
  parts.push(rod([-WORKER.shoulderX, WORKER.shoulderY, 0], [-WORKER.shoulderX - 0.02, WORKER.shoulderY - WORKER.arm * 0.9, 0.01], 0.03, H.vest, 0.024, 6));
  parts.push({ g: ball(0.026, 6, 4), p: [-WORKER.shoulderX - 0.02, WORKER.shoulderY - WORKER.arm, 0.01], c: H.skin });
  parts.push({ g: ball(0.058, 8, 6), p: [0, 0.43, 0.006], c: H.skin });
  parts.push(moved(hatParts(H.hat, 0.07, 10), [0, 0.45, 0]));
  return parts;
}

/** The paddle's two faces: wait, a red-brown, and come on, a moss green. Plain: nothing is written on either. */
export const PADDLE = { r: 0.085, stick: 0.13, wait: '#a5483c', go: MOSS } as const;

/** The arm that holds the paddle, hanging from the origin (the shoulder): a sleeve, a hand, the stick, and the paddle, a round board with one color on each face and a pale edge. */
export function paddleArmParts(): Part[] {
  const H = WORKER_HUES;
  const a = WORKER.arm;
  const top = -a - PADDLE.stick - PADDLE.r;
  const face = (c: string, z: number): Part => ({ g: new THREE.CircleGeometry(PADDLE.r, 8), p: [0, top, z], r: [0, z < 0 ? PI : 0, PI / 8], c });
  return [
    rod([0, 0, 0], [0, -a * 0.9, 0], 0.03, H.vest, 0.024, 6),
    { g: ball(0.026, 6, 4), p: [0, -a, 0], c: H.skin },
    rod([0, -a + 0.02, 0], [0, -a - PADDLE.stick, 0], 0.011, '#d8cfb8', 0.011, 4),
    { g: cyl(PADDLE.r + 0.01, PADDLE.r + 0.01, 0.012, 8), p: [0, top, 0], r: [PI / 2, PI / 8, 0], c: '#d8cfb8' },
    face(PADDLE.wait, 0.0075),
    face(PADDLE.go, -0.0075),
  ];
}
