// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface NuggetKit {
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
const fbm = (noise: NuggetKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colours parsed once: a painter runs 4,096 times a side.
const ROCK = rgb('#4a3a2c');
const ROCK_DEEP = rgb('#2c2218');
const ROCK_LIGHT = rgb('#6a5440');
const GOLD = rgb('#d4a22a');
const GOLD_LIGHT = rgb('#f0d070');
const GOLD_DARK = rgb('#8a6414');
const RING = rgb('#1c150e');

/**
 * NUGGET. Dark brown rock, cracked and layered, with thin veins of gold
 * through it and lumpy gold nuggets lying on it, each with a bright
 * glint on its top-left and a dark rim on its far side.
 */
export function makeNuggetPainter(kit: NuggetKit): (x: number, y: number) => Rgb {
  const nuggets = new kit.StickerSheet(kit.scatterStickers(251, 3, 8, 16, 2, 8));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const layer = fbm(kit.cubeNoise, [P[0] * 0.5 + 3, P[1] * 3 + 21, P[2] * 0.5 + 9], [24, 12, 6], [1, 0.5, 0.25]);
    const crack = fbm(kit.cubeNoise, [P[0] + 61, P[1] + 5, P[2] + 33], [16, 8], [1, 0.5]);
    let px = mix(ROCK, ROCK_LIGHT, smoothstep(0.1, 0.7, layer) * 0.6);
    px = mix(px, ROCK_DEEP, smoothstep(0.55, 0.9, Math.abs(crack)) * 0.7);
    // Thin veins of gold where the crack noise crosses zero.
    px = mix(px, GOLD, smoothstep(0.05, 0.0, Math.abs(crack - 0.1)) * 0.8);
    for (const { s, lx, ly } of nuggets.hits(P)) {
      const a = Math.atan2(ly, lx);
      const r = Math.hypot(lx, ly);
      // A lumpy outline: the radius wobbles round the nugget.
      const edge = 4.2 + 1.2 * Math.sin(a * 3 + s.h * 9) + 0.6 * Math.sin(a * 5 + s.h * 4);
      px = mix(px, ROCK_DEEP, smoothstep(edge + 0.9, edge, r) * 0.8);
      const fill = smoothstep(edge, edge - 0.5, r);
      const lit = (-lx - ly) / Math.max(0.5, r);
      let g = mix(GOLD, GOLD_DARK, smoothstep(0.2, -1, lit) * smoothstep(edge * 0.4, edge, r));
      g = mix(g, GOLD_LIGHT, smoothstep(0.1, 1, lit) * smoothstep(edge, edge * 0.2, r) * 0.9);
      px = mix(px, g, fill);
      // A small bright glint.
      px = mix(px, [255, 248, 210], smoothstep(1.1, 0.3, Math.hypot(lx + edge * 0.35, ly + edge * 0.35)) * fill * 0.9);
    }
    // LAST: the ring round the sticker.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const rr = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(rr * 1.3, rr * 1.12, d) * 0.85);
  };
}

/** The shelf card's own touch: a soft spot of colour in the middle. */
export function paintNuggetCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 13) * 0.85;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (GOLD[k] - card[i + k]) * a);
    }
  }
}
