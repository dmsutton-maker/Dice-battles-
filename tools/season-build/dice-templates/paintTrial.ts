// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * TRIAL: a throwaway die painted from its OWN file, to prove the route
 * the playbook gives. patterns.ts gains an import and one line, and hands
 * this file the tools it needs (the "kit") when it builds its table of
 * painters. Slate cloud with a pale fork.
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

// Colours parsed once: a painter runs 4,096 times a side.
const BODY = rgb('#2e3448');
const CLOUD_LIGHT = rgb('#59617a');
const CLOUD_DARK = rgb('#1d2233');
const FORK = rgb('#d8e8ff');
const RING = rgb('#141826');

/**
 * Where the fork is at a point on the die: how far off it the point is,
 * in texels, and how far along it (0..1 once round). Shared by the paint
 * and by the glow map (trialGlow.ts), so the light cannot sit beside the line.
 */
export function trialForkAt(P: readonly number[], noise: PaintKit['cubeNoise']): { off: number; along: number } {
  // A fork: the zero line of a plane through the die, bent by noise.
  const bend = fbm(noise, [P[0] + 31, P[1] + 11, P[2] + 5], [16, 8], [1, 0.5]) * 9;
  const off = Math.abs(P[0] - P[2] * 0.6 + P[1] * 0.3 + bend);
  const along = (Math.atan2(P[1], P[0] + P[2]) / (Math.PI * 2) + 1) % 1;
  return { off, along };
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeTrialPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  // Sticker sheets are built here, once, when the painter is made.
  const puffs = new kit.StickerSheet(kit.scatterStickers(71, 3, 7, 13, 2, 7));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    let px = BODY;
    const cloud = fbm(kit.cubeNoise, [P[0] + 7, P[1] + 3, P[2] + 19], [32, 16, 8], [1, 0.5, 0.25]);
    px = mix(px, CLOUD_LIGHT, smoothstep(0.02, 0.45, cloud) * 0.8);
    px = mix(px, CLOUD_DARK, smoothstep(-0.05, -0.5, cloud) * 0.7);
    for (const { lx, ly } of puffs.hits(P)) px = mix(px, CLOUD_LIGHT, smoothstep(6.5, 2, Math.hypot(lx, ly)) * 0.5);
    px = mix(px, FORK, smoothstep(1.6, 0.5, trialForkAt(P, kit.cubeNoise).off));
    // Last: the ring round the sticker, so its edge reads whatever lies round it.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const r = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(r * 1.3, r * 1.12, d) * 0.8);
  };
}

/** The shelf card's own touch: the ring round nothing gets a flash in the middle. */
export function paintTrialCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 12) * 0.7;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (FORK[k] - card[i + k]) * a);
    }
  }
}
