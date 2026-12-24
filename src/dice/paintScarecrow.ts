// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface ScarecrowKit {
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
const fbm = (noise: ScarecrowKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colours parsed once: a painter runs 4,096 times a side.
const BURLAP = rgb('#c4a064');
const BURLAP_DARK = rgb('#a8784a');
const STRAW = rgb('#d9b878');
const PATCH_BROWN = rgb('#7a4f2a');
const PATCH_TEAL = rgb('#2f9d94');
const PATCH_BERRY = rgb('#b5446e');
const THREAD = rgb('#3a2c1c');
const RING = rgb('#3a2c1c');

/**
 * SCARECROW. Coarse burlap sacking, its weave showing, with square
 * patches sewn on in brown, teal and berry, each held by crossed
 * stitches, and loose straw poking out round them.
 */
export function makeScarecrowPainter(kit: ScarecrowKit): (x: number, y: number) => Rgb {
  const patches = new kit.StickerSheet(kit.scatterStickers(211, 3, 8, 16, 2, 8, [0, 1, 2]));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    // The weave: a fine grid of over and under, and uneven dye.
    const wx = Math.abs(Math.sin((P[0] + P[2]) * 1.6)) ;
    const wy = Math.abs(Math.sin(P[1] * 1.6));
    const dye = fbm(kit.cubeNoise, [P[0] + 3, P[1] + 29, P[2] + 17], [32, 12, 5], [1, 0.6, 0.3]);
    let px = mix(BURLAP, BURLAP_DARK, smoothstep(0.1, 0.65, dye) * 0.55);
    px = mix(px, STRAW, smoothstep(0.7, 1, Math.max(wx, wy)) * 0.3);
    for (const { s, lx, ly } of patches.hits(P)) {
      const col = s.kind === 0 ? PATCH_BROWN : s.kind === 1 ? PATCH_TEAL : PATCH_BERRY;
      const inside = Math.min(4.6 - Math.abs(lx), 4.6 - Math.abs(ly));
      // A square patch with a lighter edge turned under, and stitches round it.
      px = mix(px, THREAD, smoothstep(0.0, -0.8, inside - 0.0) * 0);
      px = mix(px, col, smoothstep(0.0, 0.5, inside));
      px = mix(px, BURLAP, smoothstep(0.5, 0.0, Math.abs(inside - 0.2)) * 0.3);
      const stitch = Math.abs(((lx + ly) * 1.3) % 2) < 1.0 ? 1 : 0;
      px = mix(px, THREAD, smoothstep(0.35, 0.0, Math.abs(inside - 1.3)) * stitch * 0.9);
      // Straw poking out beyond the patch's corner.
      const dx = Math.abs(lx) - 4.6;
      const dy = Math.abs(ly) - 4.6;
      px = mix(px, STRAW, smoothstep(0.7, 0.0, Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - 1.0) * smoothstep(-0.1, 0.1, Math.min(dx, dy)) * 0.8);
    }
    // LAST: the ring round the sticker.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const rr = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(rr * 1.3, rr * 1.12, d) * 0.85);
  };
}

/** The shelf card's own touch: a soft spot of colour in the middle. */
export function paintScarecrowCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 13) * 0.85;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (STRAW[k] - card[i + k]) * a);
    }
  }
}
