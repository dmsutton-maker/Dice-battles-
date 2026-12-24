// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface JellyKit {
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
const fbm = (noise: JellyKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colours parsed once: a painter runs 4,096 times a side.
const DEEP = rgb('#12263d');
const DEEPER = rgb('#0a1a2b');
const MID = rgb('#1f4466');
const BELL = rgb('#7fd6e8');
const BELL_HEART = rgb('#d4f8f5');
const GLOW = rgb('#4a9fc4');
const RING = rgb('#07121f');

/**
 * JELLYFISH. Deep water on every side with light slowly falling through
 * it, plankton specks, and glowing moon jellies: a pale dome with a
 * bright heart, a frill and four trailing arms.
 */
export function makeJellyfishPainter(kit: JellyKit): (x: number, y: number) => Rgb {
  const jellies = new kit.StickerSheet(kit.scatterStickers(97, 3, 8, 16, 2, 8));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const water = fbm(kit.cubeNoise, [P[0] + 9, P[1] + 23, P[2] + 4], [32, 16, 8], [1, 0.5, 0.25]);
    let px = mix(DEEP, MID, smoothstep(0.0, 0.55, water) * 0.8);
    px = mix(px, DEEPER, smoothstep(-0.05, -0.5, water) * 0.8);
    // Light falling through the water in soft shafts.
    const shaft = fbm(kit.cubeNoise, [P[0] * 3 + 2, P[1] * 0.3 + 70, P[2] * 3 + 5], [24, 12], [1, 0.5]);
    px = mix(px, GLOW, smoothstep(0.15, 0.6, shaft) * 0.22);
    // Plankton specks.
    const speck = kit.cubeNoise([P[0] + 101, P[1] + 7, P[2] + 61], 3);
    if (speck > 0.9) px = mix(px, BELL, 0.55);
    // Jellies.
    for (const { lx, ly } of jellies.hits(P)) {
      // The dome is the upper half of a disc; arms trail down from its lip.
      const dx = lx;
      const dy = ly - 1.5;
      const dome = Math.hypot(dx, dy * 1.2);
      if (dy <= 0.6) {
        px = mix(px, GLOW, smoothstep(6.6, 5.4, dome) * 0.9);
        px = mix(px, BELL, smoothstep(5.6, 4.0, dome) * 0.95);
        px = mix(px, BELL_HEART, smoothstep(3.2, 0.6, dome) * 0.9);
      }
      // A frill along the lip, and four soft arms hanging from it.
      px = mix(px, BELL_HEART, smoothstep(0.7, 0.1, Math.abs(dy - 0.6)) * smoothstep(6, 4.6, Math.abs(dx)) * 0.8);
      for (let a = -1.5; a <= 1.5; a += 1) {
        const ax = a * 1.8 + Math.sin(dy * 0.8 + a * 2) * 0.5;
        const along = dy - 0.6;
        if (along > 0 && along < 6.5) {
          px = mix(px, BELL, smoothstep(0.8, 0.25, Math.abs(dx - ax)) * (1 - along / 6.5) * 0.9);
        }
      }
    }
    // LAST: the ring round the sticker.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const r = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(r * 1.3, r * 1.12, d) * 0.85);
  };
}

/** The shelf card's own touch: a bright jelly heart in the middle. */
export function paintJellyfishCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 13) * 0.8;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (BELL_HEART[k] - card[i + k]) * a);
    }
  }
}
