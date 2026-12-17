// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, Sticker, StickerSheet } from './patterns';
import { leafAt, leafCover } from './bambooLeaf';

/**
 * BAMBOO: the level 12 Gold die of the season "Bamboo & Blossom"
 * (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * A DIE BOUND ROUND WITH SIX BAMBOO CANES, WOVEN. Each cane is a hoop
 * round the whole die: it runs up one side, over the edge, across the
 * next, and on round until it meets itself. Two go round each way, so
 * every side has four of them framing its colour, and where two cross
 * one goes over and the other under, turn and turn about, as in a
 * basket. No cane starts or stops anywhere. Each has its joints, a
 * pale ridge with a groove after it where the cane swells a little,
 * and here and there a spray of slim leaves lies across them and hangs
 * over an edge.
 *
 * (The first try had fourteen thinner canes running corner to corner.
 * Cut short by the stickers they read as scales: an artichoke, not
 * bamboo. Six fat canes, each seen whole along an edge, read as what
 * they are on a phone.)
 *
 * THE LIGHT IS PAINTED IN, because a die is drawn unlit: every cane is
 * a cylinder lit from one corner of the die, with a streak of shine
 * along it and its far side in shadow, and a cane that passes under
 * another lies in its shadow there.
 *
 * THE COLOURS KEEP CLEAR OF THE STICKERS. Bamboo is green-gold, between
 * the Green face and the Yellow one, so it is kept dull and olive where
 * they are vivid: the shell is 44 ΔLab from Green, its nearest, and no
 * colour mixed here is nearer than 27 to any face. A dark ring stands
 * between every colour and the canes.
 * tests/diceBamboo.test.ts reads every hex written here and in
 * bambooLeaf.ts.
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
const HALF = SIZE / 2;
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
/** A hash of two whole numbers, 0..1. */
const hash2 = (a: number, b: number) => Math.abs((Math.sin(a * 127.1 + b * 311.7) * 43758.5453) % 1);

// Colours parsed once: a painter runs 4,096 times a side.
/** The cane itself: the skin's own colour. */
const BODY = rgb('#8a9a4a');
/** A cane that has gone golden, and one still deep green. */
const CANE_GOLD = rgb('#b4ad62');
const CANE_DEEP = rgb('#5b7a2e');
/** The side of a cane the light is on, and the streak of shine along it. */
const CANE_LIGHT = rgb('#c2c874');
const CANE_SHINE = rgb('#dfe3a0');
/** The side turned away, and the crease where two canes touch. */
const CANE_SHADE = rgb('#4d5a26');
const CANE_DARK = rgb('#2b3518');
/** The dark inside the weave, and the mottle in it. */
const GROVE = rgb('#1f2912');
const GROVE_LIGHT = rgb('#3a4a22');
/** A joint: its pale ridge, the bloom under it, and the groove after it. */
const JOINT_RIDGE = rgb('#e4e0a4');
const JOINT_BLOOM = rgb('#a9bf52');
const JOINT_GROOVE = rgb('#2b3518');
/** The shadow a leaf throws on the canes under it, and one cane on another. */
const SHADOW = rgb('#1c2410');
/** Round each sticker: a dark ring, so the colour's edge is clean whatever lies round it. */
const RING = rgb('#141a0c');
/** The card's hollow, where the die has its colour. */
const HOLLOW = rgb('#1f2912');
const HOLLOW_LIGHT = rgb('#5e6a2c');

/*
  THE SIX CANES. A hoop round one axis of the die lies in a plane a
  little in from one of the two sides that axis runs through: so on each
  of the four sides it crosses it runs beside an edge, from 22 or so
  texels out from the middle to the edge itself, tangent to the sticker.

  Written out by hand and no two alike: one is fatter, one has gone
  golden, one is still green. Six identical hoops read as a printed
  border, not as bamboo.
*/
export interface Hoop {
  /** The axis it goes round (0 x, 1 y, 2 z), and which end of it the hoop is nearer (+1 or -1). */
  axis: number;
  end: number;
  /** How far its middle line is from the die's centre plane, and half its girth, in texels. */
  c: number;
  h: number;
  /** -1 a deep green cane, 0 the skin's own colour, +1 a golden one. */
  tint: number;
}
export const HOOPS: readonly Hoop[] = [
  { axis: 0, end: 1, c: 27.5, h: 4.7, tint: 0.9 },
  { axis: 0, end: -1, c: 27.9, h: 5.1, tint: -0.75 },
  { axis: 1, end: 1, c: 27.7, h: 4.9, tint: -0.1 },
  { axis: 1, end: -1, c: 27.4, h: 4.6, tint: 1 },
  { axis: 2, end: 1, c: 28.0, h: 5.2, tint: -1 },
  { axis: 2, end: -1, c: 27.5, h: 4.7, tint: 0.35 },
];
/** Once round a hoop, in texels: four sides. */
const ROUND = SIZE * 4;

/*
  THE JOINTS, as places along each hoop (0..256 once round). Two to a
  side, between the two crossings there, nudged so that no two stretches
  of cane are jointed alike.
*/
export const JOINTS: readonly (readonly number[])[] = HOOPS.map((_, i) => {
  const out: number[] = [];
  for (let side = 0; side < 4; side++) {
    out.push(side * SIZE + 19.5 + (hash2(i * 7 + 1, side * 13 + 5) - 0.5) * 7);
    out.push(side * SIZE + 44.5 + (hash2(i * 11 + 3, side * 17 + 2) - 0.5) * 7);
  }
  return out;
});

/** How far a leaf's shadow falls from it, in texels. */
const LEAF_SHADOW = 1.5;

/**
 * How far round hoop `hoop` a point of the die is, 0..256. The hoop
 * goes round its axis through four sides; on each, this is how far
 * along that side the point is, added to the sides already passed.
 * Straight over every edge: the same number from both sides of it.
 */
export function alongHoop(hoop: Hoop, P: readonly number[], face: number): number {
  const b = (hoop.axis + 1) % 3;
  const c = (hoop.axis + 2) % 3;
  // Sides in three.js order are +X, -X, +Y, -Y, +Z, -Z.
  const normal = face >> 1;
  const plus = (face & 1) === 0;
  if (normal === c) return plus ? P[b] + HALF : 2 * SIZE + (HALF - P[b]);
  return plus ? SIZE + (HALF - P[c]) : 3 * SIZE + (P[c] + HALF);
}

/** How far past the nearest joint of a hoop a point `along` it is, in texels: negative before it. */
function pastJoint(index: number, along: number): number {
  let best = Infinity;
  for (const at of JOINTS[index]) {
    let d = along - at;
    if (d > ROUND / 2) d -= ROUND;
    if (d < -ROUND / 2) d += ROUND;
    if (Math.abs(d) < Math.abs(best)) best = d;
  }
  return best;
}

/**
 * Of two hoops crossing on a side, is the first the one on top? They
 * weave: taking the three axes in turn (the side's, then the next two),
 * the first of the two hoops is on top where the three signs multiply
 * to plus. Followed round any hoop that comes out over, under, over,
 * under, eight times: a basket.
 */
export function firstIsOver(face: number, firstEnd: number, secondEnd: number): boolean {
  const sign = (face & 1) === 0 ? 1 : -1;
  return firstEnd * secondEnd * sign > 0;
}

/*
  THE LEAVES. Sprays of two and three, set down by hand where there is
  cane to lie on: each springs from beside a joint, lies along its cane
  and hangs over the edge onto the next side. Seven sprays, not one to
  a corner: a die with a spray on every corner is a pattern again.
*/
/** A spray's leaves: each one's angle off the spray's own way, in degrees, its length in texels and how far it is bowed. */
const SPRAY_KINDS: readonly (readonly (readonly [number, number, number])[])[] = [
  [[-30, 20, 0.05], [4, 25, -0.03], [33, 19, -0.06]],
  [[-16, 24, 0.04], [26, 20, -0.05]],
];
/** Where a spray is: the side its heel is on, the heel in that side's texels, the way it points in degrees (0 is along +u, 90 along +v), and its kind. */
const SPRAYS: readonly (readonly [number, number, number, number, number])[] = [
  [4, 12, 27, 20, 0],
  [4, -27, -14, 250, 1],
  [0, -9, -27.5, 205, 0],
  [2, 27, 6, 110, 1],
  [5, 10, 27, 150, 0],
  [1, 27.5, 8, 285, 1],
  [3, -27, 10, 60, 0],
  [3, 14, -27, 345, 1],
  [2, -12, -27.5, 195, 0],
];
/** How far from its heel a spray can paint: its longest leaf and its shadow. */
const SPRAY_REACH = 28;

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeBambooPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const stickers: Sticker[] = SPRAYS.map(([face, u, v, degrees, kind]) => ({
    face,
    u,
    v,
    // A sticker's own +y is the way the spray points.
    rot: ((degrees - 90) * Math.PI) / 180,
    reach: SPRAY_REACH,
    h: 0,
    kind,
  }));
  const sprays = new kit.StickerSheet(stickers);
  const hoopAt = (axis: number, end: number) => HOOPS.findIndex((o) => o.axis === axis && o.end === end);
  const leaf = [0, 0, 0];

  /** One cane at a point: its colour, and how much of the point it covers. `across` is in texels from its middle line, toward +axis. */
  const cane = (index: number, across: number, along: number, P: readonly number[], mottle: number, out: Rgb): number => {
    const hoop = HOOPS[index];
    const past = pastJoint(index, along);
    // The cane swells at a joint.
    const half = hoop.h + 0.85 * Math.exp(-(past * past) / 6);
    const cover = smoothstep(half + 0.55, half - 0.55, Math.abs(across));
    if (cover <= 0) return 0;
    const t = Math.max(-1, Math.min(1, across / half));
    // Its own green, uneven along its length.
    let col = hoop.tint >= 0 ? mix(BODY, CANE_GOLD, hoop.tint) : mix(BODY, CANE_DEEP, -hoop.tint);
    col = mix(col, CANE_DEEP, smoothstep(0.1, 0.6, -mottle) * 0.4);
    col = mix(col, CANE_GOLD, smoothstep(0.15, 0.6, mottle) * 0.35);
    // A cylinder under a light from the low side of every axis: brightest
    // a third of the way across, falling to shadow at the far side.
    const lit = Math.max(0, -0.5 * t + 0.866 * Math.sqrt(1 - t * t));
    // Lightened and darkened from its OWN colour, so a golden cane stays golden in the shade.
    col = mix(col, CANE_LIGHT, smoothstep(0.6, 1, lit) * 0.55);
    col = mix(col, CANE_SHADE, smoothstep(0.6, 0.02, lit) * 0.72);
    // The grain: fine streaks that run with the cane.
    const grain = kit.cubeNoise([across * 1.0 + index * 9.1, along * 0.04, 0], 1.3) - 0.5;
    col = mix(col, grain > 0 ? CANE_LIGHT : CANE_SHADE, Math.abs(grain) * 0.32);
    // The streak of shine, broken here and there.
    const shine = Math.exp(-((t + 0.5) * (t + 0.5)) / 0.02) * (0.5 + 0.5 * smoothstep(-0.25, 0.3, mottle));
    col = mix(col, CANE_SHINE, shine * 0.75);
    // The crease at each side of it.
    col = mix(col, CANE_DARK, smoothstep(0.78, 1.02, Math.abs(t)) * 0.7);
    // The joint: pale bloom leading up to it, the ridge, then the groove.
    col = mix(col, JOINT_BLOOM, smoothstep(-6, -1, past) * smoothstep(0.4, -0.6, past) * 0.45);
    col = mix(col, JOINT_GROOVE, smoothstep(0.5, 1.2, past) * smoothstep(3.3, 1.9, past) * 0.92);
    col = mix(col, JOINT_RIDGE, smoothstep(1.5, 0.6, Math.abs(past + 0.35)) * (0.6 + 0.4 * lit));
    col = mix(col, CANE_SHADE, smoothstep(1.6, 2.8, past) * smoothstep(7, 2.8, past) * 0.3);
    out[0] = col[0];
    out[1] = col[1];
    out[2] = col[2];
    void P;
    return cover;
  };

  const colour: Rgb = [0, 0, 0];
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const face = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[face];
    const u = P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2];
    const v = P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2];
    const mottle = fbm(kit.cubeNoise, [P[0] + 7, P[1] + 3, P[2] + 19], [32, 16, 8], [1, 0.5, 0.25]);

    // Inside the weave: the dark of the grove.
    let px = mix(GROVE, GROVE_LIGHT, smoothstep(-0.1, 0.5, mottle) * 0.8);

    // The two canes that can be here: one round each axis that lies in this side.
    const normal = face >> 1;
    const a1 = (normal + 1) % 3;
    const a2 = (normal + 2) % 3;
    const e1 = P[a1] >= 0 ? 1 : -1;
    const e2 = P[a2] >= 0 ? 1 : -1;
    const i1 = hoopAt(a1, e1);
    const i2 = hoopAt(a2, e2);
    const x1 = P[a1] - e1 * HOOPS[i1].c;
    const x2 = P[a2] - e2 * HOOPS[i2].c;
    const over1 = firstIsOver(face, e1, e2);
    // The one underneath first, then the shadow of the one on top, then that one.
    const under = over1 ? i2 : i1;
    const top = over1 ? i1 : i2;
    const underAcross = over1 ? x2 : x1;
    const topAcross = over1 ? x1 : x2;
    // A cane throws its shadow further on its far side from the light.
    const gapOf = (across: number, h: number) => (across > 0 ? (across - h) / 3.6 : (-across - h) / 2.2);
    const nearer = Math.min(gapOf(x1, HOOPS[i1].h), gapOf(x2, HOOPS[i2].h));
    px = mix(px, SHADOW, smoothstep(1, 0, nearer) * 0.55);
    const underCover = cane(under, underAcross, alongHoop(HOOPS[under], P, face), P, mottle, colour);
    if (underCover > 0) {
      let col: Rgb = [colour[0], colour[1], colour[2]];
      col = mix(col, SHADOW, smoothstep(1, 0, gapOf(topAcross, HOOPS[top].h)) * 0.62);
      px = mix(px, col, underCover);
    }
    const topCover = cane(top, topAcross, alongHoop(HOOPS[top], P, face), P, mottle, colour);
    if (topCover > 0) px = mix(px, [colour[0], colour[1], colour[2]], topCover);

    // Along every edge of the die two canes lie side by side: the crease between them.
    const toEdge = HALF - Math.max(Math.abs(u), Math.abs(v));
    px = mix(px, CANE_DARK, smoothstep(1.7, 0.2, toEdge) * 0.85);

    // The leaves, each with its shadow under it so it lies ON the canes.
    const hits = sprays.hits(P);
    for (let i = hits.length - 1; i >= 0; i--) {
      const { s, lx, ly } = hits[i];
      const c = Math.cos(s.rot);
      const n = Math.sin(s.rot);
      // The light comes from the low side of both of its home side's axes; in the spray's own frame:
      const H = kit.FACE_FRAMES[s.face];
      const gu = -(H.u[0] + H.u[1] + H.u[2]) / Math.SQRT2;
      const gv = -(H.v[0] + H.v[1] + H.v[2]) / Math.SQRT2;
      const lightX = gu * c + gv * n;
      const lightY = -gu * n + gv * c;
      const spray = SPRAY_KINDS[s.kind];
      // Shadows first, so no leaf's shadow lies over another leaf of its spray.
      for (let pass = 0; pass < 2; pass++) {
        for (let k = 0; k < spray.length; k++) {
          const [degrees, length, bend] = spray[k];
          const a = (degrees * Math.PI) / 180;
          // The leaf's own way, and the way across it.
          const wx = -Math.sin(a);
          const wy = Math.cos(a);
          if (pass === 0) {
            const sx = lx - lightX * LEAF_SHADOW;
            const sy = ly - lightY * LEAF_SHADOW;
            const shade = leafCover((sx * wy - sy * wx) / length, (sx * wx + sy * wy) / length, 0.8 / length, bend);
            if (shade > 0) px = mix(px, SHADOW, shade * 0.6);
          } else {
            leaf[0] = px[0];
            leaf[1] = px[1];
            leaf[2] = px[2];
            const side = lightX * wy - lightY * wx >= 0 ? 1 : -1;
            if (leafAt((lx * wy - ly * wx) / length, (lx * wx + ly * wy) / length, 0.5 / length, side, leaf, bend) > 0) {
              px = [Math.round(leaf[0]), Math.round(leaf[1]), Math.round(leaf[2])];
            }
          }
        }
      }
    }

    // Last: the ring round the sticker, so its edge reads whatever lies round it.
    const d = Math.hypot(u, v);
    const r = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(r + 1.9, r + 0.9, d));
  };
}

/**
 * The shelf card's own touch. The card is the front of the die with no
 * sticker on it, so the ring would circle nothing: inside it goes the
 * shade inside the weave, and across that a spray of three bamboo
 * leaves, the same leaf that spins off the die when it rolls. `card`
 * is 64 x 64 RGB with row 0 at the TOP, as a picture is.
 */
export function paintBambooCard(card: number[]): void {
  const r = 0.33 * SIZE + 0.6;
  const px = [0, 0, 0];
  // The spray: each leaf's angle off straight up, in degrees, its length in card pixels and its bow.
  const leaves: readonly (readonly [number, number, number])[] = [[-50, 25, 0.05], [-3, 31, -0.03], [45, 26, -0.05]];
  // Where they spring from: low in the hollow, a little left of centre.
  const heelX = -1.5;
  const heelY = -13;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - HALF;
      // Up the card is up the leaf: the picture's rows run downward.
      const dy = HALF - (y + 0.5);
      const d = Math.hypot(dx, dy);
      if (d > r + 1) continue;
      const i = (y * SIZE + x) * 3;
      px[0] = card[i];
      px[1] = card[i + 1];
      px[2] = card[i + 2];
      // The hollow: dark, with the light reaching in at the lower right.
      const inside = smoothstep(r + 0.6, r - 0.6, d);
      const glow = smoothstep(-r, r, (dx - dy) * 0.7) * 0.6;
      px[0] += (HOLLOW[0] + (HOLLOW_LIGHT[0] - HOLLOW[0]) * glow - px[0]) * inside;
      px[1] += (HOLLOW[1] + (HOLLOW_LIGHT[1] - HOLLOW[1]) * glow - px[1]) * inside;
      px[2] += (HOLLOW[2] + (HOLLOW_LIGHT[2] - HOLLOW[2]) * glow - px[2]) * inside;
      // Shadows under the leaves, then the leaves: the middle one on top.
      for (let pass = 0; pass < 2; pass++) {
        for (const k of [0, 2, 1]) {
          const [degrees, length, bend] = leaves[k];
          const a = (degrees * Math.PI) / 180;
          // The leaf's own way, and the way across it.
          const wx = Math.sin(a);
          const wy = Math.cos(a);
          const rx = dx - heelX + (pass === 0 ? -1.6 : 0);
          const ry = dy - heelY + (pass === 0 ? 1.8 : 0);
          const lx = (rx * wy - ry * wx) / length;
          const ly = (rx * wx + ry * wy) / length;
          if (pass === 0) {
            const shade = leafCover(lx, ly, 0.8 / length, bend) * 0.55 * inside;
            px[0] += (SHADOW[0] - px[0]) * shade;
            px[1] += (SHADOW[1] - px[1]) * shade;
            px[2] += (SHADOW[2] - px[2]) * shade;
          } else if (inside > 0.5) {
            leafAt(lx, ly, 0.5 / length, -1, px, bend);
          }
        }
      }
      card[i] = Math.round(px[0]);
      card[i + 1] = Math.round(px[1]);
      card[i + 2] = Math.round(px[2]);
    }
  }
}
