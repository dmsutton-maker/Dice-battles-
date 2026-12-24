// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface ClockworkKit {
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
const fbm = (noise: ClockworkKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colours parsed once: a painter runs 4,096 times a side.
const PLATE = rgb('#6b5232');
const PLATE_DARK = rgb('#3a2c1c');
const BRASS = rgb('#c8a45a');
const BRASS_LIGHT = rgb('#e6d6a8');
const COPPER = rgb('#b87333');
const STEEL = rgb('#9aa3a8');
const RING = rgb('#2a1f14');

/**
 * CLOCKWORK. A plate of dark brass, brushed and scratched, with rivets
 * in rows and toothed cogs stuck on it: brass ones with a copper hub,
 * and steel ones with spokes.
 */
export function makeClockworkPainter(kit: ClockworkKit): (x: number, y: number) => Rgb {
  const cogs = new kit.StickerSheet(kit.scatterStickers(131, 3, 8, 16, 2, 8, [0, 1]));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    // Brushed metal: fine noise stretched one way, plus worn patches.
    const brush = fbm(kit.cubeNoise, [P[0] * 4 + 3, P[1] * 0.5 + 9, P[2] * 4 + 5], [20, 10, 5], [1, 0.5, 0.25]);
    const wear = fbm(kit.cubeNoise, [P[0] + 41, P[1] + 7, P[2] + 19], [32, 16], [1, 0.5]);
    let px = mix(PLATE, PLATE_DARK, smoothstep(0.1, 0.6, brush) * 0.5);
    px = mix(px, BRASS, smoothstep(0.45, 0.8, wear) * 0.35);
    // Rivets on a loose grid.
    const gx = Math.abs((((P[0] + P[2]) * 0.18) % 1 + 1) % 1 - 0.5);
    const gy = Math.abs(((P[1] * 0.35) % 1 + 1) % 1 - 0.5);
    px = mix(px, BRASS_LIGHT, smoothstep(0.1, 0.03, Math.hypot(gx, gy)) * 0.55);
    for (const { s, lx, ly } of cogs.hits(P)) {
      const r = Math.hypot(lx, ly);
      const ang = Math.atan2(ly, lx);
      const steel = s.kind === 1;
      const teeth = steel ? 10 : 8;
      const rim = 5.3 + 0.9 * smoothstep(-0.15, 0.15, Math.cos(ang * teeth));
      px = mix(px, PLATE_DARK, smoothstep(rim + 0.9, rim, r) * 0.8);
      px = mix(px, steel ? STEEL : BRASS, smoothstep(rim, rim - 0.5, r));
      // A lit edge on the top left.
      const lit = (-lx - ly) / Math.max(0.5, r);
      px = mix(px, BRASS_LIGHT, smoothstep(rim - 0.2, rim - 1.2, r) * smoothstep(0.2, 1, lit) * 0.5);
      if (steel) {
        // Windows between three spokes.
        const spoke = smoothstep(0.35, 0.1, Math.abs(Math.sin(ang * 1.5)));
        px = mix(px, PLATE_DARK, smoothstep(3.7, 3.3, r) * smoothstep(1.6, 2.0, r) * (1 - spoke) * 0.9);
      } else {
        px = mix(px, COPPER, smoothstep(0.5, 0.0, Math.abs(r - 3.2)) * 0.5);
      }
      px = mix(px, COPPER, smoothstep(1.7, 1.4, r));
      px = mix(px, PLATE_DARK, smoothstep(0.7, 0.4, r));
    }
    // LAST: the ring round the sticker.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const rr = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(rr * 1.3, rr * 1.12, d) * 0.85);
  };
}

/** The shelf card's own touch: a soft spot of colour in the middle. */
export function paintClockworkCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 13) * 0.85;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (BRASS[k] - card[i + k]) * a);
    }
  }
}
