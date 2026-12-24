// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface SnowmanKit {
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
const fbm = (noise: SnowmanKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colours parsed once: a painter runs 4,096 times a side.
const DUSK = rgb('#2a3a6a');
const DUSK_DEEP = rgb('#1c2748');
const SNOW = rgb('#f4f8ff');
const SNOW_SHADE = rgb('#c4d4ec');
const CARROT = rgb('#e87a30');
const COAL = rgb('#1c2748');
const SCARF = rgb('#2f9d94');
const RING = rgb('#1c2748');

/**
 * SNOWMAN. A winter dusk of deep blue with soft falling snow specks
 * and cheerful snowmen on it: three round white balls one on another,
 * coal eyes, a carrot nose, a teal scarf and a dark hat.
 */
export function makeSnowmanPainter(kit: SnowmanKit): (x: number, y: number) => Rgb {
  const men = new kit.StickerSheet(kit.scatterStickers(311, 3, 8, 16, 2, 8));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const sky = fbm(kit.cubeNoise, [P[0] + 5, P[1] * 0.6 + 19, P[2] + 31], [32, 16, 8], [1, 0.5, 0.25]);
    let px = mix(DUSK, DUSK_DEEP, smoothstep(0.0, -0.5, sky) * 0.7);
    px = mix(px, SNOW_SHADE, smoothstep(0.35, 0.8, sky) * 0.18);
    // Falling snow: sparse pale specks.
    const fleck = kit.cubeNoise([P[0] + 101, P[1] + 7, P[2] + 61], 3);
    px = mix(px, SNOW, smoothstep(0.82, 0.95, fleck) * 0.6);
    for (const { lx, ly } of men.hits(P)) {
      const ball = (cx: number, cy: number, r: number) => {
        const d = Math.hypot(lx - cx, ly - cy);
        const lit = (-(lx - cx) - (ly - cy)) / Math.max(0.5, d);
        const c = mix(SNOW, SNOW_SHADE, smoothstep(0.2, -1, lit) * 0.7);
        px = mix(px, c, smoothstep(r, r - 0.5, d));
      };
      ball(0, -2.7, 3.0);
      ball(0, 0.6, 2.3);
      ball(0, 3.3, 1.6);
      // A teal scarf at the neck, with a tail.
      px = mix(px, SCARF, smoothstep(0.5, 0.2, Math.abs(ly - 2.1)) * smoothstep(2.4, 1.9, Math.abs(lx)));
      px = mix(px, SCARF, smoothstep(0.5, 0.2, Math.abs(lx - 1.4)) * smoothstep(0.3, 0.0, Math.abs(ly + 0.4 + 0.0 - 0.9) - 1.0));
      // A dark hat, a carrot nose and two coal eyes.
      px = mix(px, COAL, smoothstep(0.3, 0.0, Math.abs(ly - 4.7) - 0.3) * smoothstep(2.2, 1.7, Math.abs(lx)));
      px = mix(px, COAL, smoothstep(0.3, 0.0, Math.abs(lx) - 1.0) * smoothstep(0.3, 0.0, Math.abs(ly - 5.4) - 0.7));
      px = mix(px, CARROT, smoothstep(0.8, 0.3, Math.hypot(lx - 0.5, ly - 3.2) * 1.0 - 0.0) * smoothstep(0.3, 0.0, Math.abs(ly - 3.2) - 0.35));
      for (const ex of [-0.55, 0.55]) px = mix(px, COAL, smoothstep(0.35, 0.15, Math.hypot(lx - ex, ly - 3.8)));
      for (const by of [0.8, -0.2]) px = mix(px, COAL, smoothstep(0.3, 0.1, Math.hypot(lx, ly - by + 0.0)));
    }
    // LAST: the ring round the sticker.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const rr = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(rr * 1.3, rr * 1.12, d) * 0.85);
  };
}

/** The shelf card's own touch: a soft spot of colour in the middle. */
export function paintSnowmanCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 13) * 0.85;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (SNOW[k] - card[i + k]) * a);
    }
  }
}
