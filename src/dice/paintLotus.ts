// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';
import { PETAL_HALF_WIDTH, petalAt, petalCover, podAt } from './lotusPetal';

/**
 * LOTUS: the level 20 Free-row die of the season "Bamboo & Blossom"
 * (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * A LOTUS ROUND EVERY COLOUR, THE PETALS CARRIED OVER THE EDGES. Each
 * side is a lotus seen from above with its colour for the heart: a ring
 * of gold stamens, then eight pale petals in two layers, four low ones
 * pointing at the corners of the side and four above them pointing at
 * its edges. The edge petals do not stop at the edge: they reach over it
 * onto the side next door, where they lie under or over that side's own,
 * so the flowers are laced together and the die is one design, not six
 * pictures. Every petal is drawn on the side it belongs to and carried
 * onto its neighbours the way the die's own faces fold (the same
 * unfolding as a sticker hanging over an edge), so nothing breaks at an
 * edge and nothing is cut off at a corner.
 *
 * THE LOTUS OPENS FROM ONE CORNER AND CLOSES TOWARD THE FAR ONE. The
 * three sides round the +++ corner are fully open, their petals long and
 * wide and white; the three round the opposite corner are a little
 * closing, their petals shorter and a deeper rose at the tips. No two
 * sides are turned alike and no two petals are the same length or width
 * or pink, and a few drops of dew sit on the petals.
 *
 * (The first try was one lotus on the +++ corner, its petals running
 * round the die to the far corner. The stickers hide the middle of every
 * side, and what was left of those long petals at phone size was pink
 * pleating with a gold button on one corner: nobody could say what it
 * was. A lotus round each colour can be seen at once.)
 *
 * THE LIGHT IS PAINTED IN, because a die is drawn unlit. Each petal is
 * cupped: one half of it open to the light and bright, the other turned
 * down into a cooler pink, with a shine along the lit half, a rib and
 * fine veins and a deep rose line along the edge. A petal lying over
 * another throws a shadow on it, and the ground the flower lies in is
 * deepest where the flower is deepest, round its heart.
 *
 * THE COLOURS KEEP CLEAR OF THE STICKERS. The shell is the palest pink,
 * 76 ΔLab from Purple, its nearest face; the roses are lighter and
 * pinker than Red; the gold of the stamens is paler than Orange and more
 * orange than Yellow. A deep rose ring circles every sticker so its edge
 * reads whatever lies round it. tests/diceLotus.test.ts reads every hex
 * written here and in lotusPetal.ts.
 */

/** The tools of patterns.ts a painter in its own file is handed. */
export interface PaintKit {
  /** A sheet position to the point on the cube, -32..32 on each axis. */
  sheetToCube: typeof sheetToCube;
  /** Which side a cube point is on, in three.js face order. */
  cubeFace: typeof cubeFace;
  /** Each side's normal and its u and v axes. */
  FACE_FRAMES: typeof FACE_FRAMES;
  /** Value noise of the point in space: seamless over every edge. */
  cubeNoise: typeof cubeNoise;
  StickerSheet: typeof StickerSheet;
  scatterStickers: typeof scatterStickers;
  STICKER_FRACTION: number;
}

type Rgb = [number, number, number];
const SIZE = 64;
const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
};
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const dot3 = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = (v: readonly number[]): [number, number, number] => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** Octaves of the kit's noise, centred on zero. Periods in texels. */
const fbm = (noise: PaintKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};
/** A hash of two whole numbers, 0..1. */
const hash2 = (a: number, b: number) => Math.abs((Math.sin(a * 127.1 + b * 311.7) * 43758.5453) % 1);
const TAU = Math.PI * 2;

// Colours parsed once: a painter runs 4,096 times a side.
/** The shell: the skin's own colour, the palest petal pink, which shows through the ground here and there. */
const BODY = rgb('#f4e0e4');
/** The ground the flower lies in, and the deeper pink in its heart. */
const GROUND = rgb('#e2a5bc');
const GROUND_DEEP = rgb('#b9668f');
/** The shadow one petal throws on the one under it. */
const SHADOW = rgb('#c4789a');
/** The gold stamens that ring every colour: their lit side, their shaded side and the dark between. */
const STAMEN = rgb('#e2a43f');
const STAMEN_LIGHT = rgb('#f6d47e');
const STAMEN_SHADE = rgb('#b9772a');
/** Round each sticker: a deep rose ring, so the colour's edge is clean whatever lies round it. */
const RING = rgb('#8a3460');
/** The hollow the card's bloom lies in. */
const HOLLOW = rgb('#e8c2d2');
const HOLLOW_DEEP = rgb('#cf93b1');

/** Where the light comes from, in the die's own axes: above, to the left and to the front. */
const LIGHT = norm3([-0.5, 0.8, 0.6]);
/** The corner a lotus is open at (+++); the far corner is where it is a closed bud. */
const OPEN = norm3([1, 1, 1]);
/** Each side's outward normal, in three.js face order: +X, -X, +Y, -Y, +Z, -Z. */
const FACE_NORMALS: readonly (readonly number[])[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** One petal of a side's flower, in that side's own texels from its middle. */
interface Petal {
  /** Which way it points, as a unit vector across the side. */
  ax: number;
  ay: number;
  /** Where its heel is along that, how long it is, and how wide at its widest (half), in texels. */
  heel: number;
  length: number;
  half: number;
  /** Which half of it the light is on, -1..+1: +1 when it is all on the +x half. */
  lit: number;
  /** 0 the lower layer (it points at the corners of the side), 1 the upper (at its edges). */
  layer: number;
  /** How far its pink has come up it, 0..1: a closing flower is pinker, and no two petals are one pink. */
  warm: number;
}
/**
 * The flowers: eight petals on every side, four low ones that point at the
 * corners of the side and four above them that point at its edges. The
 * three sides round the open corner are fully open, their petals long and
 * wide; the three round the far corner are closing, a little shorter,
 * narrower and pinker. No two sides are turned alike and no two petals
 * are the same. `frames` are the sides' own axes, which say where the
 * light falls across each.
 */
function buildFlowers(frames: PaintKit['FACE_FRAMES']): readonly (readonly Petal[])[] {
  return Array.from({ length: 6 }, (_, face) => {
    const n = FACE_NORMALS[face];
    const F = frames[face];
    const lu = dot3(LIGHT, F.u);
    const lv = dot3(LIGHT, F.v);
    // 1 on a side that meets the open corner, 0 on a side that meets the far one.
    const open = (dot3(n, OPEN) + 0.5774) / 1.1547;
    const twist = (hash2(face * 5 + 1, 11) - 0.5) * 0.62;
    const out: Petal[] = [];
    for (let k = 0; k < 8; k++) {
      const layer = k % 2 === 0 ? 1 : 0;
      const angle = (k * Math.PI) / 4 + twist + (hash2(face * 8 + k, 3) - 0.5) * 0.24;
      const grow = (key: number, spread: number) => 1 + (hash2(face * 8 + k, key) - 0.5) * spread;
      const ax = Math.cos(angle);
      const ay = Math.sin(angle);
      out.push({
        ax,
        ay,
        heel: 11,
        // The ones at the corners reach them, the ones at the edges reach a little way over.
        length: (layer === 0 ? 31 + 4 * open : 27 + 3 * open) * grow(5, 0.2),
        half: (layer === 0 ? 9.4 + 1.6 * open : 9.9 + 1.6 * open) * grow(7, 0.2),
        // Which half of it the light is on: the light across the side, along the way across the petal.
        lit: Math.max(-1, Math.min(1, (-ay * lu + ax * lv) * 1.9)),
        layer,
        warm: (1 - open) * 0.15 + (hash2(face * 8 + k, 9) - 0.5) * 0.45,
      });
    }
    return out;
  });
}

/** A drop of dew: how big, and its colours: the glint on it, and the shadow it throws. */
const DEW_RADIUS = 1.9;
const DEW_GLINT = rgb('#ffffff');
const DEW_SHADOW = rgb('#b9577f');

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeLotusPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const px3 = [0, 0, 0];
  // Drops of dew on the petals: a few to a side, each a sticker that may lie over an edge.
  const dew = new kit.StickerSheet(kit.scatterStickers(23, 4, DEW_RADIUS + 2.5, 11, 6, 9));
  const flowers = buildFlowers(kit.FACE_FRAMES);
  /** A point of the cube as it falls on side `onto` laid flat, or null on the opposite side: the next side over an edge is folded over it. */
  const unfold = (P: readonly number[], onto: number, own: number): [number, number] | null => {
    const F = kit.FACE_FRAMES[onto];
    let u = dot3(P, F.u);
    let v = dot3(P, F.v);
    if (own !== onto) {
      const G = kit.FACE_FRAMES[own];
      const gu = dot3(G.n, F.u);
      const gv = dot3(G.n, F.v);
      if (gu === 0 && gv === 0) return null;
      const past = SIZE / 2 - dot3(P, F.n);
      u += gu * past;
      v += gv * past;
    }
    return [u, v];
  };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const f = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[f];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const d = Math.hypot(u, v);
    const r = kit.STICKER_FRACTION * SIZE;
    // How far from the corner the lotus opens at: 0 there, 1 at the far corner, where it is a bud.
    const warm = smoothstep(0.1, 0.9, Math.acos(Math.max(-1, Math.min(1, dot3(P, OPEN) / Math.hypot(P[0], P[1], P[2])))) / Math.PI);

    // The ground the flower lies in: pink, deepest in the flower's heart and lighter out at the corners, mottled.
    const mottle = fbm(kit.cubeNoise, [P[0] + 7, P[1] + 3, P[2] + 19], [32, 16, 8], [1, 0.5, 0.25]);
    let px = mix(GROUND, GROUND_DEEP, smoothstep(44, 22, d) * 0.85);
    px = mix(px, BODY, smoothstep(0.1, 0.55, mottle) * 0.55);
    px = mix(px, GROUND_DEEP, smoothstep(-0.1, -0.55, mottle) * 0.45);

    // Nothing is painted fine under the sticker, where nobody sees it.
    let onPetal = 0;
    if (d > r + 1) {
      for (let layer = 0; layer < 2; layer++) {
        for (let h = 5; h >= 0; h--) {
          const uv = h === f ? [u, v] : unfold(P, h, f);
          if (!uv) continue;
          // A side's petals do not reach past the next side's edge by more than their length: nothing in the middle of another.
          if (h !== f && Math.hypot(uv[0], uv[1]) > 52) continue;
          for (const petal of flowers[h]) {
            if (petal.layer !== layer) continue;
            const along = uv[0] * petal.ax + uv[1] * petal.ay - petal.heel;
            const across = -uv[0] * petal.ay + uv[1] * petal.ax;
            const yk = along / petal.length;
            if (yk < -0.08 || yk > 1.08) continue;
            const xk = across * (PETAL_HALF_WIDTH / petal.half);
            if (Math.abs(xk) > PETAL_HALF_WIDTH * 1.3) continue;
            const soft = 0.5 * Math.max(PETAL_HALF_WIDTH / petal.half, 1 / petal.length);
            const toward = petal.lit >= 0 ? 1 : -1;
            const shade = petalCover(xk + 0.09 * toward, yk + 0.03, soft * 1.8) * (1 - petalCover(xk, yk, soft)) * 0.55;
            if (shade > 0) px = mix(px, SHADOW, shade);
            px3[0] = px[0];
            px3[1] = px[1];
            px3[2] = px[2];
            const cover = petalAt(xk, yk, soft, petal.lit, px3, 1, Math.max(0, Math.min(1, petal.warm + warm * 0.3)));
            if (cover > 0) px = [Math.round(px3[0]), Math.round(px3[1]), Math.round(px3[2])];
            onPetal = cover > 0.95 ? 1 : cover > 0 ? 0 : onPetal;
          }
        }
      }
    }

    // Dew: a drop of water on a petal, lit at its top left, with its shadow low on the right.
    if (onPetal > 0.5) {
      for (const { s: st, lx, ly } of dew.hits(P)) {
        const c = Math.cos(st.rot);
        const n = Math.sin(st.rot);
        // The glint's place in the sticker's frame: up and to the left, whichever way the sticker is turned.
        const gx = -0.6 * c + 0.7 * n;
        const gy = 0.6 * n + 0.7 * c;
        const dd = Math.hypot(lx, ly);
        // The shadow lies the other way: down and to the right.
        const sh = Math.hypot(lx - gx * -1.1, ly - gy * -1.1);
        px = mix(px, DEW_SHADOW, smoothstep(DEW_RADIUS + 1.1, DEW_RADIUS - 0.2, sh) * 0.4 * smoothstep(DEW_RADIUS - 0.3, DEW_RADIUS + 0.5, dd));
        px = mix(px, DEW_GLINT, smoothstep(DEW_RADIUS + 0.35, DEW_RADIUS - 0.35, dd) * 0.45);
        px = mix(px, DEW_SHADOW, smoothstep(DEW_RADIUS - 0.7, DEW_RADIUS, dd) * smoothstep(DEW_RADIUS + 0.4, DEW_RADIUS - 0.1, dd) * 0.45);
        px = mix(px, DEW_GLINT, smoothstep(0.85, 0.2, Math.hypot(lx - gx, ly - gy)) * 0.95);
      }
    }

    // The ring round the sticker, so its edge reads whatever lies round it, and the gold of the stamens round that.
    px = mix(px, SHADOW, smoothstep(r + 6.2, r + 3, d) * smoothstep(r + 0.4, r + 3, d) * 0.3);
    const collar = smoothstep(r + 1.0, r + 1.8, d) * smoothstep(r + 4.0, r + 3.3, d);
    if (collar > 0) {
      // Bristling stamens: radial ticks, lit on the side toward the light.
      const angle = Math.atan2(v, u);
      const tick = smoothstep(0.34, 0.5, Math.abs(Math.sin(angle * 16)));
      const lit = 0.5 + 0.5 * (-u * 0.55 + v * 0.8) / Math.max(d, 1);
      let gold = mix(STAMEN_SHADE, STAMEN, smoothstep(0.1, 0.8, lit));
      gold = mix(gold, STAMEN_LIGHT, smoothstep(0.55, 1, lit) * 0.7);
      gold = mix(gold, STAMEN_SHADE, tick * 0.55);
      gold = mix(gold, STAMEN_SHADE, smoothstep(r + 3.0, r + 3.9, d) * 0.7);
      px = mix(px, gold, collar);
    }
    return mix(px, RING, smoothstep(r - 0.4, r + 0.4, d) * smoothstep(r + 1.9, r + 1.1, d) * 0.92);
  };
}

/**
 * The shelf card's own touch. The card is the front of the die with no
 * sticker on it, so the ring would circle nothing: inside it goes a
 * hollow of deeper pink and in the hollow a lotus seen from above, the
 * same petal that spins off the die when it rolls and the same pod.
 * `card` is 64 x 64 RGB with row 0 at the TOP, as a picture is; a lotus
 * seen from above has no up, so it does not matter.
 */
export function paintLotusCard(card: number[]): void {
  const R = 0.33 * SIZE + 0.6;
  const px = [0, 0, 0];
  // Each ring: how many petals, the turn it starts at, the petal's length in card pixels.
  const rings: readonly (readonly [number, number, number, number])[] = [
    [8, 0.2, 23, 0.55],
    [6, 0.65, 17, 0.6],
    [5, 0.1, 11.5, 0.65],
  ];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - SIZE / 2;
      const dy = y + 0.5 - SIZE / 2;
      const d = Math.hypot(dx, dy);
      if (d > R + 1) continue;
      const i = (y * SIZE + x) * 3;
      px[0] = card[i];
      px[1] = card[i + 1];
      px[2] = card[i + 2];
      // The hollow: pink, deeper at the rim, with the light reaching in at the upper left.
      const inside = smoothstep(R + 0.6, R - 0.6, d);
      const glow = smoothstep(R, -R, (dx + dy) * 0.55) * 0.5 + smoothstep(R * 0.5, R, d) * 0.5;
      const hollow = mix(HOLLOW, HOLLOW_DEEP, glow);
      px[0] += (hollow[0] - px[0]) * inside;
      px[1] += (hollow[1] - px[1]) * inside;
      px[2] += (hollow[2] - px[2]) * inside;
      const angle = Math.atan2(dy, dx);
      if (inside > 0.5) {
        for (let ri = 0; ri < rings.length; ri++) {
          const [n, turn, length, wide] = rings[ri];
          const kc = Math.round(((angle / TAU - turn / n) * n));
          for (let dk = -1; dk <= 1; dk++) {
            const a = ((kc + dk) / n + turn / n) * TAU;
            const rx = Math.cos(a);
            const ry = Math.sin(a);
            // Along the petal and across it, in card pixels, then in the petal's own frame.
            const along = dx * rx + dy * ry;
            const across = -dx * ry + dy * rx;
            const half = length * wide * 0.5;
            const lit = Math.max(-1, Math.min(1, (-ry * LIGHT[0] + rx * LIGHT[1]) * 2));
            const shade = petalCover((across + 1.6 * (lit >= 0 ? 1 : -1)) * (PETAL_HALF_WIDTH / half), along / length + 0.02, 0.04) * 0.45;
            px[0] += (SHADOW[0] - px[0]) * shade;
            px[1] += (SHADOW[1] - px[1]) * shade;
            px[2] += (SHADOW[2] - px[2]) * shade;
            petalAt(across * (PETAL_HALF_WIDTH / half), along / length, 0.5 / Math.min(length, half * 3.7), lit, px, 0.6);
          }
        }
        podAt(dx / 4.8, dy / 4.8, 0.2, px);
      }
      card[i] = Math.round(px[0]);
      card[i + 1] = Math.round(px[1]);
      card[i + 2] = Math.round(px[2]);
    }
  }
}
