// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface ChalkKit {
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
const fbm = (noise: ChalkKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colours parsed once: a painter runs 4,096 times a side.
const BOARD = rgb('#2f4a3c');
const BOARD_DUST = rgb('#4a6552');
const WHITE = rgb('#f2f0e6');
const PINK = rgb('#e8a0b4');
const BLUE = rgb('#8fb8e0');
const CREAM = rgb('#f0e6b4');
const RING = rgb('#d9d4c0');

/**
 * CHALK. A green school blackboard, smudged where it was wiped, with
 * chalk drawings on it: a sun with rays, a house and a flower, in
 * white, pink and pale blue, the board showing through the strokes.
 */
export function makeChalkPainter(kit: ChalkKit): (x: number, y: number) => Rgb {
  const pics = new kit.StickerSheet(kit.scatterStickers(173, 3, 8, 16, 2, 8, [0, 1, 2]));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    // The board, with wiped smears of chalk dust across it.
    const smear = fbm(kit.cubeNoise, [P[0] * 0.6 + 5, P[1] * 0.6 + 17, P[2] * 0.6 + 29], [24, 12, 6], [1, 0.5, 0.25]);
    const grain = fbm(kit.cubeNoise, [P[0] + 77, P[1] + 3, P[2] + 11], [4, 2], [1, 0.5]);
    let px = mix(BOARD, BOARD_DUST, smoothstep(0.0, 0.6, smear) * 0.7);
    for (const { s, lx, ly } of pics.hits(P)) {
      // Chalk covers unevenly: the grain thins the stroke out.
      const chalk = (shape: number, col: Rgb) => {
        const cover = smoothstep(0.0, 0.25, shape) * (0.7 + 0.3 * smoothstep(-0.4, 0.4, grain));
        px = mix(px, col, cover);
      };
      const r = Math.hypot(lx, ly);
      const ang = Math.atan2(ly, lx);
      if (s.kind === 0) {
        // A sun: a ring with strokes all round it.
        chalk(0.45 - Math.abs(r - 2.2), CREAM);
        chalk(0.3 - Math.abs(Math.sin(ang * 4)) * 0.3 + (r > 3.2 && r < 5.4 ? 0.2 : -9), WHITE);
      } else if (s.kind === 1) {
        // A house: walls, a roof and a door.
        chalk(0.45 - Math.abs(Math.min(4 - Math.abs(lx), 2.4 - Math.abs(ly + 1))), BLUE);
        chalk(Math.min(4.6 - Math.abs(lx) - (ly - 1.4) * 1.1, ly - 1.4) * 0.6, PINK);
        chalk(Math.min(0.9 - Math.abs(lx), 1.2 - Math.abs(ly + 2.1)) * 1.4, WHITE);
      } else {
        // A flower: petals, a middle and a stem.
        chalk((3.1 + 1.5 * Math.cos(ang * 5) - r) * 0.6, PINK);
        chalk(smoothstep(1.3, 0.9, r), CREAM);
        chalk(Math.min(0.5 - Math.abs(lx), -ly - 3.4, 8 + ly) * 0.9, WHITE);
      }
    }
    // LAST: the ring round the sticker.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const rr = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(rr * 1.3, rr * 1.12, d) * 0.85);
  };
}

/** The shelf card's own touch: a dark board heart in the middle. */
export function paintChalkCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 13) * 0.85;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (BOARD[k] - card[i + k]) * a);
    }
  }
}
