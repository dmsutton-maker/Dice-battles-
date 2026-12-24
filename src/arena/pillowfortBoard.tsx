import React from 'react';
import * as THREE from 'three';
import { ball, box, cone, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import type { ArenaTheme } from './themeData';
import { disc, Fused, jit, on, PI, RUNS, tone, useLeft, WH, wallThickness, yawOf } from './eventKit';

/*
  The Pillow Fort's own pieces (an EVENT battlefield, built 24 Dec 2026:
  a cup prize, never sold). A blanket fort in the living room.

  The walls are sofa cushions, squashed and soft, laid end to end along
  the top in the muted colors of a child's bedroom, each tied down with a
  button, every one a little crooked. The far corners are a teddy bear
  on the left and a stack of pillows with a paper flag on the right. The
  retreat's posts carry a mug of cocoa with marshmallows and a flashlight,
  both seen from above. What stands about it: a bean bag, a stack of
  pillows, a stack of books and a basket of blankets. The life
  (pillowfortLife.tsx) is a cat asleep and a string of fairy lights.

  Soft, round and low. Nothing has a number or a letter on it: the
  books have plain spines. The colors are dusty pastels; none is near
  a face color of the dice.
*/

export const ROSE = '#d99aa8';
export const SAGE = '#9db89a';
export const DENIM = '#7f9db5';
export const CREAM = '#efe4d0';
export const MUSTARD = '#d4b25a';
export const LILAC = '#b9a2d0';
export const PEACH = '#e8b496';
export const FABRICS = [ROSE, SAGE, DENIM, CREAM, MUSTARD, LILAC, PEACH] as const;
export const BROWN = '#a8764a';
export const BROWN_DEEP = '#7c5233';
export const THREAD = '#5a4a58';

/** A squashed cushion: a flattened ball with its pinched corners, tied with a button. Lies on y = 0. */
export function cushionParts(w: number, d: number, h: number, hue: string, seed: number, button = true): Part[] {
  const parts: Part[] = [{ g: ball(0.5, 14, 8), p: [0, h / 2, 0], s: [w, h, d], c: hue }];
  // Four pinched corners.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push({ g: ball(0.5, 6, 4), p: [sx * w * 0.4, h * 0.42, sz * d * 0.4], s: [w * 0.18, h * 0.5, d * 0.18], c: tone(hue, seed + sx * 3 + sz, 0.05) });
    }
  }
  if (button) {
    parts.push({ g: cyl(0.032, 0.036, 0.018, 8), p: [0, h * 0.98, 0], c: tone(hue, seed + 5, 0.16) });
    parts.push(disc(0.012, THREAD, [0, h * 0.98 + 0.011, 0], 6));
  }
  return parts;
}

/* ── the walls ────────────────────────────────────────────────────── */

/** The cushions on top of the walls, end to end, each of its own color and a little turned. */
export function wallParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const L = to - from;
    const count = Math.max(2, Math.round(L / 0.62));
    const step = L / count;
    // A board under them, so the cushions are sat on something.
    parts.push({ g: box(L, 0.04, T), p: on(run, (from + to) / 2, 0, WH + 0.02), r: [0, yaw, 0], c: '#8f7a68' });
    for (let k = 0; k < count; k++) {
      const seed = run.id * 61 + k;
      const hue = FABRICS[Math.floor(jit(seed, 3) * FABRICS.length)];
      const [x, , z] = on(run, from + (k + 0.5) * step, (jit(seed, 7) - 0.5) * 0.04, 0);
      const turn = yaw + (jit(seed, 5) - 0.5) * 0.18;
      const w = step * 1.08;
      const c = cushionParts(w, T * 0.97, 0.17 + jit(seed, 9) * 0.05, hue, seed, jit(seed, 11) > 0.3);
      for (const part of c) {
        // Rotate each piece of the cushion about the cushion's own middle.
        const p = part.p ?? [0, 0, 0];
        const cs = Math.cos(-turn);
        const sn = Math.sin(-turn);
        parts.push({ ...part, p: [x + p[0] * cs + p[2] * sn, WH + 0.04 + p[1], z - p[0] * sn + p[2] * cs], r: [0, turn, 0] });
      }
    }
  }
  return parts;
}

export function FortWalls() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.95} metal={0} />;
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner post under each far corner's piece: a squared cushion, piped. Its top is at WH + 0.07. */
function pier(hue: string): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: hue },
    { g: box(0.64, 0.05, 0.64), p: [0, 0.12, 0], c: tone(hue, 5, 0.18) },
    { g: box(0.64, 0.05, 0.64), p: [0, WH - 0.12, 0], c: tone(hue, 6, 0.18) },
    { g: box(0.7, 0.07, 0.7), p: [0, WH + 0.035, 0], c: '#8f7a68' },
  ];
}

/** The teddy bear, sitting facing the board, a bow at its neck. */
export function bearParts(): Part[] {
  const base = WH + 0.07;
  const fur = BROWN;
  const parts: Part[] = [...pier(DENIM)];
  parts.push({ g: ball(0.19, 12, 8), p: [0, base + 0.19, 0], s: [1, 1.05, 0.95], c: fur });
  parts.push({ g: ball(0.11, 10, 6), p: [0, base + 0.17, 0.14], c: '#e6cfa8' });
  for (const s of [-1, 1]) {
    parts.push({ g: ball(0.075, 8, 6), p: [s * 0.15, base + 0.07, 0.1], s: [1, 0.9, 1.3], c: BROWN_DEEP });
    parts.push({ g: ball(0.065, 8, 6), p: [s * 0.2, base + 0.24, 0.04], r: [0, 0, s * 0.5], s: [1, 1.4, 1], c: fur });
  }
  parts.push({ g: ball(0.14, 12, 8), p: [0, base + 0.43, 0.02], c: tone(fur, 3, 0.04) });
  for (const s of [-1, 1]) {
    parts.push({ g: ball(0.06, 8, 6), p: [s * 0.11, base + 0.55, 0.0], s: [1, 1, 0.5], c: fur });
    parts.push({ g: ball(0.03, 6, 4), p: [s * 0.11, base + 0.55, 0.012], s: [1, 1, 0.5], c: '#e6cfa8' });
    parts.push({ g: ball(0.014, 6, 4), p: [s * 0.05, base + 0.45, 0.135], c: '#25201c' });
  }
  parts.push({ g: ball(0.065, 8, 6), p: [0, base + 0.4, 0.13], c: '#e6cfa8' });
  parts.push({ g: ball(0.022, 6, 4), p: [0, base + 0.415, 0.19], c: '#25201c' });
  // The bow: two small cones tip to tip and a knot.
  for (const s of [-1, 1]) parts.push({ g: cone(0.045, 0.1, 6), p: [s * 0.065, base + 0.305, 0.1], r: [0, 0, -s * PI / 2], c: ROSE });
  parts.push({ g: ball(0.028, 6, 4), p: [0, base + 0.305, 0.1], c: tone(ROSE, 2, 0.1) });
  return parts;
}

/** A stack of three pillows with a paper flag on a stick pushed into the top one. */
export function pillowTowerParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pier(ROSE)];
  const hues = [SAGE, PEACH, LILAC];
  for (let i = 0; i < 3; i++) {
    for (const part of cushionParts(0.5 - i * 0.04, 0.46 - i * 0.04, 0.15, hues[i], 40 + i, i === 2)) {
      const p = part.p ?? [0, 0, 0];
      const a = i * 0.7;
      parts.push({ ...part, p: [p[0] * Math.cos(-a) + p[2] * Math.sin(-a), base + i * 0.14 + p[1], -p[0] * Math.sin(-a) + p[2] * Math.cos(-a)], r: [0, a, 0] });
    }
  }
  const top = base + 0.42;
  parts.push(rod([0.04, top - 0.04, 0], [0.04, top + 0.42, 0], 0.012, '#d9c9a8', 0.012, 5));
  // The flag: a triangle of paper, lying in the plane of the stick.
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.Float32BufferAttribute([0.04, top + 0.42, 0, 0.04, top + 0.3, 0, 0.26, top + 0.36, 0, 0.04, top + 0.42, 0, 0.26, top + 0.36, 0, 0.04, top + 0.3, 0], 3));
  flag.computeVertexNormals();
  parts.push({ g: flag, c: ROSE });
  return parts;
}

export function FortCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <Bear /> : <PillowTower />)}</group>;
}

function Bear() {
  const geo = useBuilt(() => fuse(bearParts()));
  return <Fused geo={geo} rough={0.95} metal={0} />;
}

function PillowTower() {
  const geo = useBuilt(() => fuse(pillowTowerParts()));
  return <Fused geo={geo} rough={0.95} metal={0} />;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const SHELF_IN = 0.2;
const SHELF_FORE = 0.3;

/** A mug of cocoa on a felt coaster, seen from above: the rim, the cocoa, three marshmallows. */
export function mugTrayParts(): Part[] {
  const ring = new THREE.RingGeometry(0.1, 0.15, 18, 1);
  ring.rotateX(-PI / 2);
  return [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: SAGE },
    { g: cyl(0.16, 0.16, 0.1, 18), p: [-0.03, 0.075, 0], c: CREAM },
    { g: ring, p: [-0.03, 0.126, 0], c: '#fffaf0' },
    disc(0.11, '#6b4430', [-0.03, 0.124, 0], 16),
    { g: hoop(0.07, 0.02, 10, 4), p: [0.15, 0.075, 0], r: [0, 0, PI / 2], c: CREAM },
    ...[0, 1, 2].map((i): Part => ({ g: cyl(0.032, 0.032, 0.034, 8), p: [-0.03 + Math.cos(i * 2.1 + 0.4) * 0.055, 0.14, Math.sin(i * 2.1 + 0.4) * 0.055], c: '#fbf3e4' })),
  ];
}

/** A flashlight lying on a felt coaster, seen from above: the barrel, the lamp end, the button. */
export function lightTrayParts(): Part[] {
  return [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: DENIM },
    { g: cyl(0.045, 0.045, 0.3, 10), p: [-0.04, 0.07, 0], r: [0, 0, PI / 2], c: '#6c7f94' },
    { g: cyl(0.075, 0.06, 0.1, 10), p: [0.15, 0.07, 0], r: [0, 0, PI / 2], c: '#4e5d70' },
    { g: cyl(0.062, 0.062, 0.012, 10), p: [0.2, 0.07, 0], r: [0, 0, PI / 2], c: '#fff1c4' },
    { g: box(0.05, 0.02, 0.03), p: [-0.08, 0.12, 0], c: '#d9c9a8' },
  ];
}

export function FortShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const dx = left ? SHELF_IN : -SHELF_IN;
  const geo = useBuilt(() => {
    const piece = fuse(left ? mugTrayParts() : lightTrayParts());
    piece.scale(0.9, 0.9, 0.9);
    piece.translate(dx, 1.3, SHELF_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, SHELF_FORE], 0.03, '#8f7a68', 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: '#8f7a68' },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.85} metal={0} />;
}

/* ── what stands about it ─────────────────────────────────────────── */

/** A bean bag: a fat round sack slumped on the floor, its seam running over the top and a handle loop. */
export function beanBagParts(seed: number): Part[] {
  const hue = FABRICS[Math.floor(jit(seed, 2) * FABRICS.length)];
  const parts: Part[] = [{ g: ball(0.5, 14, 9), p: [0, 0.2, 0], s: [0.9, 0.52, 0.8], c: hue }];
  for (const s of [-1, 1]) parts.push({ g: hoop(0.3, 0.008, 18, 4), p: [s * 0.06, 0.2, 0], r: [0, 0, PI / 2 * 0], s: [1, 1, 0.9], c: tone(hue, seed + 4, 0.2) });
  parts.push({ g: new THREE.TorusGeometry(0.05, 0.014, 5, 10), p: [0, 0.42, -0.2], c: tone(hue, seed + 8, 0.2) });
  parts.push({ g: ball(0.18, 8, 5), p: [0.1, 0.32, 0.1], s: [1, 0.35, 1], c: tone(hue, seed + 3, 0.08) });
  return parts;
}
export function BeanBag({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(beanBagParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.95} metal={0} />;
}

/** Three pillows stacked, each turned a little. */
export function pillowStackParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const hue = FABRICS[Math.floor(jit(seed + i, 4) * FABRICS.length)];
    const a = (jit(seed + i, 6) - 0.5) * 0.9;
    for (const part of cushionParts(0.62 - i * 0.05, 0.5 - i * 0.04, 0.14, hue, seed + i, true)) {
      const p = part.p ?? [0, 0, 0];
      parts.push({ ...part, p: [p[0] * Math.cos(-a) + p[2] * Math.sin(-a), i * 0.12 + p[1], -p[0] * Math.sin(-a) + p[2] * Math.cos(-a)], r: [0, a, 0] });
    }
  }
  return parts;
}
export function PillowStack({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(pillowStackParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.95} metal={0} />;
}

/** Four books, plain covers and pale page edges, the top one open a little. */
export function bookStackParts(seed: number): Part[] {
  const parts: Part[] = [];
  const hues = [DENIM, ROSE, SAGE, MUSTARD];
  let y = 0;
  for (let i = 0; i < 4; i++) {
    const w = 0.5 - i * 0.03;
    const d = 0.36 - i * 0.02;
    const h = 0.06 + jit(seed + i, 3) * 0.03;
    const a = (jit(seed + i, 5) - 0.5) * 0.5;
    parts.push({ g: box(w, h, d), p: [(jit(seed + i, 7) - 0.5) * 0.04, y + h / 2, 0], r: [0, a, 0], c: hues[(i + seed) % 4 < 0 ? 0 : (i + Math.abs(seed)) % 4] });
    parts.push({ g: box(w - 0.04, h * 0.7, d + 0.012), p: [(jit(seed + i, 7) - 0.5) * 0.04 + 0.02, y + h / 2, 0], r: [0, a, 0], c: '#f3ead6' });
    y += h;
  }
  return parts;
}
export function BookStack({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(bookStackParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.85} metal={0} />;
}

/** A wicker basket of folded blankets: a woven ring, a rim, two folded throws in it. */
export function throwBasketParts(seed: number): Part[] {
  const parts: Part[] = [
    { g: cyl(0.31, 0.26, 0.28, 16), p: [0, 0.14, 0], c: '#b78d5a' },
    { g: hoop(0.31, 0.022, 18, 5), p: [0, 0.28, 0], c: '#9a7344' },
  ];
  for (let i = 0; i < 4; i++) parts.push({ g: hoop(0.285 - i * 0.012, 0.007, 18, 3), p: [0, 0.05 + i * 0.065, 0], c: '#8f6a3e' });
  const a = FABRICS[Math.floor(jit(seed, 1) * FABRICS.length)];
  const b = FABRICS[Math.floor(jit(seed, 2) * FABRICS.length)];
  parts.push({ g: box(0.4, 0.09, 0.3), p: [0, 0.3, 0], r: [0, 0.2, 0], c: a });
  parts.push({ g: box(0.36, 0.08, 0.26), p: [0.02, 0.38, 0], r: [0, -0.3, 0], c: b === a ? CREAM : b });
  parts.push({ g: box(0.37, 0.012, 0.03), p: [0.02, 0.425, 0.04], r: [0, -0.3, 0], c: '#fff7e6' });
  return parts;
}
export function ThrowBasket({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(throwBasketParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.9} metal={0} />;
}

export type { V3 };
