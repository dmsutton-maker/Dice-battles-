// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * What the ten coin-shop dice of 14 Dec 2026 share (Ladybug, Dalmatian,
 * Panda, Cactus, Checkered Flag, Sprinkles, Popcorn, Sushi, Patchwork
 * and Treasure Map: paintLadybug.ts and its nine neighbors): the tools
 * of patterns.ts a painter in its own file is handed, the few lines of
 * arithmetic every painter needs, the ring round the color sticker,
 * the shelf card's own picture, and seeds scattered through space.
 * Nothing here knows about any one of the ten. It was two files, one
 * for each five, until the two sets were reviewed together.
 *
 * David: "Make another 10 dice and 4 arenas for the shop." These are
 * plain painted dice, like Zebra or Pizza: no effect, nothing that
 * moves. Each is a function of the POINT ON THE CUBE, so its design
 * turns every edge without a seam.
 */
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

export type Rgb = [number, number, number];
export type Vec = readonly number[];
export type Painter = (x: number, y: number) => Rgb;
/** A side is this many texels across, and the cube runs from -HALF to HALF. */
export const SIZE = 64;
export const HALF = SIZE / 2;

export const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
};
export const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
export const dot3 = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Octaves of the kit's noise, centered on zero. Periods in texels. */
export const fbm = (noise: PaintKit['cubeNoise'], P: Vec, periods: Vec, weights: Vec): number => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

/** The colors of the ring round a sticker: the plate under it, the band, its lit lip and its shaded one. */
export interface RingPaint {
  plate: Rgb;
  band: Rgb;
  lit: Rgb;
  shade: Rgb;
  /** How wide the band is, in sticker radii. 0.13 is about three texels. */
  width?: number;
  /** How dark the soft shadow outside the band is, 0..1. 0.35 unless said. */
  shadow?: number;
}

/**
 * The ring round the color sticker, painted LAST so its edge reads over
 * whatever lies round it. A plain plate under the sticker (nobody sees
 * it, and a design there only fights the color), a raised band round
 * it, light on one side and dark on the other, and a soft shadow on the
 * shell outside.
 */
export function ringed(px: Rgb, u: number, v: number, radius: number, paint: RingPaint): Rgb {
  const d = Math.hypot(u, v);
  const inner = radius * 1.02;
  const outer = radius * (1.02 + (paint.width ?? 0.13));
  if (d > outer + 2.2) return px;
  let out = mix(px, paint.shade, smoothstep(outer + 2.2, outer, d) * (paint.shadow ?? 0.35));
  const lit = 0.5 + 0.5 * Math.cos(Math.atan2(v, u) - 2.2);
  const across = (d - inner) / (outer - inner);
  let band = mix(paint.band, paint.lit, (1 - Math.abs(across - 0.38) * 1.7) * (0.25 + 0.65 * lit));
  band = mix(band, paint.shade, smoothstep(0.55, 1.05, across) * 0.6 + (1 - lit) * 0.3);
  out = mix(out, band, smoothstep(outer + 0.5, outer - 0.5, d));
  return mix(out, paint.plate, smoothstep(inner + 0.5, inner - 0.5, d));
}

/** How far the plate under a sticker reaches, in texels: what a shelf card has room to draw in. */
export const CARD_ROUNDEL = 0.33 * SIZE * 1.02;

/**
 * A shelf card's own picture. The card is a side with no sticker on
 * it, so the ring would be a ring round nothing: in it goes a small
 * picture of what the die IS. `draw` is handed a point in texels from
 * the middle of the card, x to the right and y DOWN the picture (the
 * card's rows run downward, so a thing drawn here is the right way
 * up), and the color already there, and returns the color to show.
 */
export function cardWith(shell: Painter, draw: (x: number, y: number, under: Rgb) => Rgb): Painter {
  return (sx, sy) => {
    const under = shell(sx, sy);
    const x = sx - (SIZE - 1) / 2;
    const y = sy - (SIZE - 1) / 2;
    const d = Math.hypot(x, y);
    if (d > CARD_ROUNDEL + 4) return under;
    return draw(x, y, under);
  };
}
/** How much of a roundel of the card covers a point: 1 inside, ramped over a texel at its rim. */
export const inRoundel = (x: number, y: number): number => smoothstep(CARD_ROUNDEL + 0.5, CARD_ROUNDEL - 0.5, Math.hypot(x, y));
/** An oval's edge, in texels from it (negative inside), near enough for a ramp. */
export const oval = (x: number, y: number, rx: number, ry: number): number => (Math.hypot(x / rx, y / ry) - 1) * Math.min(rx, ry);
/** How much of a shape covers a point, from its edge distance: ramped over a texel. */
export const cover = (edge: number, soft = 0.5): number => smoothstep(soft, -soft, edge);

/** A hash of a lattice point in space, 0..1: the same number from whichever side reaches it. */
export const hash3 = (ix: number, iy: number, iz: number): number =>
  Math.abs((Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453) % 1);

/** The nearest two of a set of seeds scattered through space, one to a lattice cell. */
export interface Seeds {
  /** How far the nearest seed is, and the next nearest, in texels. */
  d1: number;
  d2: number;
  /** Where the nearest seed is. */
  x: number;
  y: number;
  z: number;
  /** A number of the nearest seed's own, 0..1. */
  h: number;
}

/**
 * Seeds scattered through space: one in every `cell`-texel cube of it,
 * pushed off its cube's middle by up to `jitter` of half a cell. Asked
 * for the seeds nearest a point, which is a function of the point in
 * space alone, so whatever is drawn round a seed (a grain of rice, a
 * kernel, a bead of roe) is one thing on both sides of an edge. `keep`,
 * when given, says which seeds exist at all.
 *
 * A seed is worked out once and remembered: a die's surface passes
 * through a few thousand cubes at most, and every texel asks after
 * twenty-seven of them. Without the memory this was a second to paint a
 * die; with it, a fifth of that.
 */
export class SeedField {
  /** Five numbers a seed: x, y, z, its own number, and 1 if it exists. */
  private readonly known = new Map<number, Float64Array>();
  private readonly found: Seeds = { d1: 0, d2: 0, x: 0, y: 0, z: 0, h: 0 };

  constructor(
    private readonly cell: number,
    private readonly jitter: number,
    private readonly keep?: (x: number, y: number, z: number) => boolean,
  ) {}

  private seed(ix: number, iy: number, iz: number): Float64Array {
    const key = ((ix + 512) * 1024 + (iy + 512)) * 1024 + (iz + 512);
    let s = this.known.get(key);
    if (!s) {
      const x = (ix + 0.5 + (hash3(ix, iy, iz) - 0.5) * this.jitter) * this.cell;
      const y = (iy + 0.5 + (hash3(ix + 31, iy + 17, iz + 5) - 0.5) * this.jitter) * this.cell;
      const z = (iz + 0.5 + (hash3(ix + 7, iy + 53, iz + 29) - 0.5) * this.jitter) * this.cell;
      s = Float64Array.of(x, y, z, hash3(ix + 3, iy + 11, iz + 41), !this.keep || this.keep(x, y, z) ? 1 : 0);
      this.known.set(key, s);
    }
    return s;
  }

  /** The nearest seeds to a point. The answer is ONE object reused by every call on this field: read it before asking again. */
  nearest(P: Vec): Seeds {
    const cx = Math.floor(P[0] / this.cell);
    const cy = Math.floor(P[1] / this.cell);
    const cz = Math.floor(P[2] / this.cell);
    const found = this.found;
    let d1 = Infinity;
    let d2 = Infinity;
    for (let k = -1; k <= 1; k++) {
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const s = this.seed(cx + i, cy + j, cz + k);
          if (s[4] === 0) continue;
          const dx = P[0] - s[0];
          const dy = P[1] - s[1];
          const dz = P[2] - s[2];
          const d = dx * dx + dy * dy + dz * dz;
          if (d < d1) {
            d2 = d1;
            d1 = d;
            found.x = s[0];
            found.y = s[1];
            found.z = s[2];
            found.h = s[3];
          } else if (d < d2) {
            d2 = d;
          }
        }
      }
    }
    found.d1 = Math.sqrt(d1);
    found.d2 = Math.sqrt(d2);
    return found;
  }
}

/** The line through two opposite corners of the die, and two directions square to it to measure the way round by. */
export const DIAGONAL: Vec = [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)];
export const ROUND_1: Vec = [1 / Math.SQRT2, -1 / Math.SQRT2, 0];
export const ROUND_2: Vec = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)];
