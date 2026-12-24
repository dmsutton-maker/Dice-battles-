// Types only: erased when compiled, so this file does not load patterns.ts.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/** The tools of patterns.ts a painter in its own file is handed. */
export interface SheriffKit {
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
const fbm = (noise: SheriffKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colours parsed once: a painter runs 4,096 times a side.
const LEATHER = rgb('#b08050');
const LEATHER_DARK = rgb('#8a5e34');
const STITCH = rgb('#e8d8a8');
const SILVER = rgb('#c8ccd0');
const SILVER_DARK = rgb('#8a8c94');
const TOOL = rgb('#6a4a2e');
const RING = rgb('#4a2e18');

/**
 * SHERIFF. Tan saddle leather with a worn, creased grain, a line of
 * stitching, and silver on it: sheriff's stars with a ball on every
 * point, and horseshoes with their nail holes.
 */
export function makeSheriffPainter(kit: SheriffKit): (x: number, y: number) => Rgb {
  const badges = new kit.StickerSheet(kit.scatterStickers(271, 3, 8, 16, 2, 8, [0, 1]));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const grain = fbm(kit.cubeNoise, [P[0] + 7, P[1] + 3, P[2] + 41], [10, 5, 3], [1, 0.6, 0.4]);
    const crease = fbm(kit.cubeNoise, [P[0] * 0.5 + 19, P[1] * 2 + 7, P[2] * 0.5 + 3], [28, 14], [1, 0.5]);
    let px = mix(LEATHER, LEATHER_DARK, smoothstep(0.0, 0.6, grain) * 0.4);
    px = mix(px, TOOL, smoothstep(0.55, 0.85, Math.abs(crease)) * 0.35);
    for (const { s, lx, ly } of badges.hits(P)) {
      const a = Math.atan2(ly, lx);
      const r = Math.hypot(lx, ly);
      let inside: number;
      let hole = 0;
      if (s.kind === 0) {
        // A five-pointed star with a ball on each tip, and a pale rim.
        const sp = Math.pow(Math.abs(Math.cos(2.5 * (a - Math.PI / 2))), 2.2);
        const R = 1.9 + 2.9 * sp;
        inside = R - r;
        for (let k = 0; k < 5; k++) {
          const ta = Math.PI / 2 + (k * Math.PI * 2) / 5;
          inside = Math.max(inside, 0.9 - Math.hypot(lx - Math.cos(ta) * 4.6, ly - Math.sin(ta) * 4.6));
        }
        hole = smoothstep(0.7, 0.3, Math.abs(r - 1.1));
      } else {
        // A horseshoe: a ring open at the bottom, nail holes along it.
        const inOpening = Math.abs(a + Math.PI / 2) < 0.75;
        inside = inOpening ? -1 : 1.4 - Math.abs(r - 3.2);
        for (let k = 0; k < 6; k++) {
          const ha = Math.PI / 2 + (k - 2.5) * 0.45;
          hole = Math.max(hole, smoothstep(0.55, 0.25, Math.hypot(lx - Math.cos(ha) * 3.2, ly - Math.sin(ha) * 3.2)));
        }
      }
      px = mix(px, TOOL, smoothstep(0.0, -0.9, inside) * 0 + smoothstep(-0.8, 0.0, inside) * 0.5);
      const lit = (-lx - ly) / Math.max(0.5, r);
      const metal = mix(SILVER, SILVER_DARK, smoothstep(0.2, -1, lit) * 0.7);
      px = mix(px, metal, smoothstep(0.0, 0.5, inside));
      px = mix(px, TOOL, hole * smoothstep(0.0, 0.5, inside) * 0.9);
    }
    // A thin line of stitching along each edge of the face.
    const sx = Math.abs(((P[0] + P[1] + P[2]) * 1.4) % 2);
    const dist = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    px = mix(px, STITCH, smoothstep(0.7, 0.2, Math.abs(dist - kit.STICKER_FRACTION * SIZE * 1.55)) * (sx < 1 ? 1 : 0) * 0.5);
    // LAST: the ring round the sticker.
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const rr = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(rr * 1.3, rr * 1.12, d) * 0.85);
  };
}

/** The shelf card's own touch: a soft spot of colour in the middle. */
export function paintSheriffCard(card: number[]): void {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      const a = Math.max(0, 1 - d / 13) * 0.85;
      const i = (y * SIZE + x) * 3;
      for (let k = 0; k < 3; k++) card[i + k] = Math.round(card[i + k] + (SILVER[k] - card[i + k]) * a);
    }
  }
}
