// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface KnitKit {
  sheetToCube: typeof sheetToCube;
  cubeFace: typeof cubeFace;
  FACE_FRAMES: typeof FACE_FRAMES;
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
/** Octaves of the kit's noise, centred on zero. Periods in texels. */
const fbm = (noise: KnitKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colours parsed once: a painter runs 4,096 times a side.
const WOOL = rgb('#e8dcc8');
const WOOL_SHADE = rgb('#c8b898');
const NAVY = rgb('#3a5a8a');
const SAGE = rgb('#7a9a5a');
const MUSTARD = rgb('#c8a040');
const RING = rgb('#7a6a4a');

/**
 * KNIT. Cream wool knitted in rows of little V stitches, each one
 * rounded and shaded, and Nordic motifs worked in navy, sage and
 * mustard: a snowflake, a fir tree and a heart.
 */
export function makeKnitPainter(kit: KnitKit): (x: number, y: number) => Rgb {
  const motifs = new kit.StickerSheet(kit.scatterStickers(293, 3, 8, 16, 2, 8, [0, 1, 2]));
  // One stitch: a V, lit on its two arms and dark in the crease between rows.
  const stitch = (u: number, v: number): number => {
    const fu = ((u % 1) + 1) % 1 - 0.5;
    const fv = ((v % 1) + 1) % 1;
    const arm = Math.abs(fu) * 1.1;
    const line = Math.abs(fv - (0.2 + arm));
    return smoothstep(0.34, 0.06, line) - smoothstep(0.1, 0.0, fv) * 0.5;
  };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = (P[0] + P[2]) * 0.42;
    const v = P[1] * 0.42;
    const s = stitch(u, v);
    const fluff = fbm(kit.cubeNoise, [P[0] + 11, P[1] + 3, P[2] + 23], [6, 3], [1, 0.5]);
    let base: Rgb = mix(WOOL_SHADE, WOOL, 0.4 + s * 0.6);
    base = mix(base, WOOL, smoothstep(0.1, 0.6, fluff) * 0.2);
    let px = base;
    for (const { s: m, lx, ly } of motifs.hits(P)) {
      const r = Math.hypot(lx, ly);
      const a = Math.atan2(ly, lx);
      let inside: number;
      let col: Rgb;
      if (m.kind === 0) {
        // A snowflake: six arms with short branches.
        const arm = Math.abs(Math.sin(a * 3));
        inside = Math.max(0.55 - arm * r * 0.45, 0) * smoothstep(5.2, 4.4, r) + smoothstep(1.2, 0.6, r) * 0.6;
        inside = Math.max(inside, (0.4 - Math.abs(((r * 1.2) % 2) - 1) * 0.4 + 0.0) * 0 + inside);
        col = NAVY;
      } else if (m.kind === 1) {
        // A fir tree: three layers, a trunk.
        const tier = Math.min(2.6 - Math.abs(lx) * (1.0 + (ly + 4) * 0.0) - (ly - 2.2) * -0.0, 1);
        const t1 = 3.0 - (ly + 2.6) * 0.9 - Math.abs(lx);
        const t2 = 2.2 - (ly - 0.4) * 0.9 - Math.abs(lx);
        const t3 = 1.4 - (ly - 2.8) * 0.9 - Math.abs(lx);
        inside = Math.max(Math.min(t1, ly + 3.2, 3.2 - ly), Math.min(t2, ly + 1.0, 4.2 - ly), Math.min(t3, ly - 1.2, 5.2 - ly), Math.min(0.5 - Math.abs(lx), -ly - 2.6, ly + 4.2));
        void tier;
        col = SAGE;
      } else {
        // A heart: two circles and a point.
        const hx = lx / 3.3;
        const hy = (ly + 0.4) / 3.3;
        const f = Math.pow(hx * hx + hy * hy - 1, 3) - hx * hx * hy * hy * hy;
        inside = -f * 6;
        col = MUSTARD;
      }
      const cover = smoothstep(0.0, 0.4, inside);
      px = mix(px, mix(col, base, 0.3 - s * 0.2), cover * 0.95);
    }
    // LAST: the ring round the sticker.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const rr = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(rr * 1.3, rr * 1.12, d) * 0.85);
  };
}

/** The shelf card's own touch: a soft spot of colour in the middle. */
export function paintKnitCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 13) * 0.85;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (WOOL[k] - card[i + k]) * a);
    }
  }
}
