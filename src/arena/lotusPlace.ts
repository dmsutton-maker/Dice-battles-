import * as THREE from 'three';

/**
 * Where things are on Lotus Pond, and the koi that live in it (Bamboo &
 * Blossom, built 11 Dec 2026).
 *
 * Plain numbers and plain three.js, so the board (lotuspondBoard.tsx),
 * its life (lotusLife.tsx), the koi pond's hazard (hazardShapes.ts) and
 * the tests can all read the same places and the same fish.
 */

/** A fixed scatter in 0..1 from two numbers; never Math.random, so the board is the same every round. */
export function jit(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453;
  return s - Math.floor(s);
}

/* ── the koi ──────────────────────────────────────────────────────── */

/** How long a koi's body is, nose to the root of its tail, and how wide. */
export const KOI_LENGTH = 0.56;
export const KOI_WIDTH = 0.17;

/** Colours of a koi: its white, its red-orange, its gold, its black. */
const WHITE = new THREE.Color('#f7f1e6');
const CREAM = new THREE.Color('#efe2c8');
const ORANGE = new THREE.Color('#ec6a2e');
const GOLD = new THREE.Color('#f2a848');
const INK = new THREE.Color('#3a3a44');

/** Half width of the body at `t` (0 at the nose, 1 at the tail), as a share of the widest. */
const BODY: readonly (readonly [number, number])[] = [
  [0, 0.0],
  [0.05, 0.46],
  [0.14, 0.76],
  [0.3, 0.98],
  [0.45, 1.0],
  [0.65, 0.78],
  [0.85, 0.42],
  [1, 0.2],
];

function bodyWidth(t: number): number {
  for (let i = 1; i < BODY.length; i++) {
    if (t <= BODY[i][0]) {
      const [t0, w0] = BODY[i - 1];
      const [t1, w1] = BODY[i];
      const k = (t - t0) / (t1 - t0);
      return w0 + (w1 - w0) * k * k * (3 - 2 * k) * 0.5 + (w1 - w0) * k * 0.5;
    }
  }
  return BODY[BODY.length - 1][1];
}

/**
 * The colour of a koi at `t` along it and `s` across it (-1 to 1), for
 * three kinds: 0 a white koi with red-orange patches, 1 a golden one
 * with a pale belly, 2 a white one with orange and black.
 */
function koiColour(kind: number, t: number, s: number, out: THREE.Color): THREE.Color {
  const as = Math.abs(s);
  if (kind === 1) return out.copy(GOLD).lerp(CREAM, Math.max(0, as - 0.55) * 1.6 + (t > 0.9 ? 0.2 : 0));
  out.copy(WHITE);
  const patch = (a: number, b: number, lean: number, hue: THREE.Color) => {
    const edge = Math.min(t - a, b - t);
    const side = 1 - Math.max(0, (as + lean * s - 0.8) * 3);
    const k = Math.max(0, Math.min(1, edge * 14)) * Math.max(0, Math.min(1, side));
    if (k > 0.5) out.copy(hue);
  };
  if (kind === 0) {
    patch(0.04, 0.2, 0, ORANGE);
    patch(0.32, 0.56, 0.5, ORANGE);
    patch(0.66, 0.78, -0.6, ORANGE);
  } else {
    patch(0.06, 0.18, 0.3, ORANGE);
    patch(0.3, 0.46, -0.4, ORANGE);
    patch(0.5, 0.62, 0.5, INK);
    patch(0.72, 0.82, -0.3, ORANGE);
  }
  return out;
}

/**
 * A koi's body: a long soft lens, nose toward +z, lying on y 0, with a
 * small pectoral fin on each side. Colours on the vertices.
 */
export function koiBodyGeometry(kind: number): THREE.BufferGeometry {
  const NT = 24;
  const NS = 8;
  const half = KOI_WIDTH / 2;
  const thick = 0.045;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= NT; i++) {
    const t = i / NT;
    const w = bodyWidth(t) * half;
    for (let j = 0; j <= NS; j++) {
      const s = (j / NS) * 2 - 1;
      const h = thick * Math.sqrt(Math.max(0, 1 - s * s)) * Math.pow(bodyWidth(t), 0.7) + 0.004;
      pos.push(s * w, h, KOI_LENGTH / 2 - t * KOI_LENGTH);
      koiColour(kind, t, s, c);
      // A little darker toward the edge, so it reads as round.
      const shade = 1 - Math.max(0, Math.abs(s) - 0.6) * 0.3;
      col.push(c.r * shade, c.g * shade, c.b * shade);
    }
  }
  for (let i = 0; i < NT; i++) {
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j;
      const b = a + 1;
      const d = a + NS + 1;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  // Pectoral fins: a small leaf either side, swept back from the shoulder.
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    const z0 = KOI_LENGTH / 2 - 0.3 * KOI_LENGTH;
    const x0 = side * half * 0.95;
    pos.push(x0, 0.012, z0 + 0.025, x0, 0.012, z0 - 0.03, x0 + side * 0.075, 0.006, z0 - 0.085);
    for (let k = 0; k < 3; k++) {
      koiColour(kind, 0.3, 0, c);
      col.push(c.r * 0.97, c.g * 0.97, c.b * 0.97);
    }
    if (side > 0) idx.push(base, base + 1, base + 2);
    else idx.push(base, base + 2, base + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A koi's tail: a fan of soft lobes, root at the origin and trailing
 * away along -z, long enough to be most of the length again. For a
 * mesh that turns about its root as the fish swims.
 */
export function koiTailGeometry(kind: number): THREE.BufferGeometry {
  const pos: number[] = [0, 0.006, 0];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const root = kind === 1 ? GOLD : kind === 0 ? WHITE : WHITE;
  col.push(root.r, root.g, root.b);
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 - 1;
    // Three lobes: the edge is long at the middle and at either side, short between.
    const reach = 0.16 + 0.05 * Math.cos(a * Math.PI * 1.5) + 0.03 * (1 - Math.abs(a));
    pos.push(a * 0.105, 0.004, -reach);
    c.copy(kind === 1 ? GOLD : WHITE).lerp(kind === 1 ? CREAM : CREAM, Math.abs(a) * 0.5);
    if (kind === 2 && Math.abs(a) < 0.35) c.copy(ORANGE);
    col.push(c.r, c.g, c.b);
  }
  for (let i = 1; i <= n; i++) idx.push(0, i + 1, i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
