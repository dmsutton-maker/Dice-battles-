// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * CAROUSEL (the Carousel dice): the level 20 Free die of the season
 * "Big Top & Boardwalk" (docs/seasons-3-to-8.md, built 13 Dec 2026).
 *
 * THE DIE IS A CAROUSEL, SEEN FROM OVER ITS CANOPY. Every side is the
 * canopy from above: painted mulberry cloth in gores that fan out from
 * the middle, where the color sticker sits as the hub. Round the hub
 * runs THE RING OF LIGHT BULBS of the plan, sixteen of them hard
 * against the color, so every color is lit like a fairground sign. And
 * out of the ring, in the four corners of the side where the room is,
 * come THE HORSES, which are what makes a carousel a carousel and not
 * a purple box with lights on: four white heads with gold manes and
 * gold bridles, necks arched, all facing the same way round, so they
 * chase each other round the color as the horses of a carousel do. A
 * side is the same whichever way up it lies, as a die has to be.
 * Between the horses, folded over the middle of every edge of the die,
 * is a painted MIRROR PANEL: a long silver glass in a gold frame, half
 * on one side and half on the next; and on every corner of the die is
 * a gold stud.
 *
 * Big and few. The first build had a whole horse on every side, bent
 * round the color, with bulbs along the edges, mirrors, poles and
 * bosses: at the size of a die on a phone it was a purple die with
 * white and gold bits on it. A horse's head is the part that says
 * horse, so it has the corner to itself. The second build's head was
 * fourteen texels each way, the square that fits outside the ring, and
 * on a phone it was a white blob. So the head is now twenty: it is bent
 * round the ring, its face along one edge of the side and its neck
 * down the next, with the ring of bulbs in the crook of its throat.
 *
 * The bulbs are painted softly lit; carouselGlow.ts lights them,
 * chasing round the ring while a die rolls and all at once where it
 * lands. The gores, the mirrors and the studs are worked out from the
 * point in space, so they are one thing on both sides of every edge.
 *
 * LIGHT IS PAINTED IN, because a die is unlit. A gore is a panel of
 * cloth, fuller and lighter along its middle than at its seams, and the
 * cloth is mottled. A horse is round: light along the crest of its
 * neck and the top of its head, in shade under its jaw, with a dark
 * line where it meets the cloth. A bulb has a bright heart, a warm rim
 * and a dark socket; the gold is lit from one side.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. Mulberry is 63 from the
 * nearest face (Purple, which is far paler and far bluer); the gold is
 * the antique gold of the Big Top dice, 39 from Yellow at its nearest;
 * a lit bulb is a warm white and never the Yellow of a face (61).
 * tests/diceCarousel.test.ts reads every hex written here.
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
type Vec = readonly number[];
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
/** Octaves of the kit's noise, centered on zero. Periods in texels. */
const fbm = (noise: PaintKit['cubeNoise'], P: Vec, periods: Vec, weights: Vec) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};

// Colors parsed once: a painter runs 4,096 times a side.
/** Painted mulberry, the shell: the plan's color. A gore's lit middle, and its shade at a seam. */
const MULBERRY = rgb('#5a3a5a');
const MULBERRY_LIT = rgb('#84587f');
const MULBERRY_SHADE = rgb('#371f3c');
/** Antique gold, for the poles, manes, frames, ring and bosses: lit, itself, and in shade. Never the Yellow of a face. */
const GOLD_LIT = rgb('#f0d98a');
const GOLD = rgb('#c9a13a');
const GOLD_SHADE = rgb('#8a6a1e');
/** A carousel horse: painted white, the light along its back, and the shade under its belly and on its far legs. */
const HORSE = rgb('#f6eedd');
const HORSE_LIT = rgb('#fffaf0');
const HORSE_SHADE = rgb('#b7a2a8');
/** Its eye, and the dark line where anything raised meets the cloth. */
const INK = rgb('#2a1830');
/** The saddle cloth on the shelf card's horse. (On the die the color itself sits where a saddle would.) */
const SADDLE = rgb('#4aa7b8');
/** A mirror panel: silver glass, its darker foot, and the glint across it. */
const MIRROR = rgb('#cfe3ee');
const MIRROR_DEEP = rgb('#86a9c4');
const GLINT = rgb('#ffffff');
/** A light bulb, softly lit: its heart, its warm glass, and the dark socket it sits in. */
const BULB_HEART = rgb('#fff6dc');
const BULB = rgb('#f7e3b4');
const SOCKET = rgb('#6a4a20');

/** Bulbs in the ring round each color, how far from the middle of the side they sit, and how big one is, in texels (a side is 64). */
export const CAROUSEL_BULBS = 16;
export const CAROUSEL_RING = 24.1;
export const CAROUSEL_BULB = 2.5;
/** How far apart two bulbs of a ring are, middle to middle, in texels. */
export const CAROUSEL_BULB_GAP = (Math.PI * 2 * CAROUSEL_RING) / CAROUSEL_BULBS;
/** How far the gold stud on each corner of the die reaches, in texels. Small: three horses' manes meet round it. */
export const CAROUSEL_STUD = 1.7;
/** A pole (the shelf card has one): half its width, in texels. */
const POLE = 1.35;
/** A mirror panel, folded over the middle of an edge: half its length along the edge, and how far it reaches onto each side, in texels. */
export const CAROUSEL_MIRROR_LONG = 10.5;
export const CAROUSEL_MIRROR_WIDE = 4.5;
/** Gores of each shade in the canopy of one side. A multiple of four, so the cloth meets itself at every edge. */
export const CAROUSEL_GORES = 8;

export interface CarouselSeat {
  /** The point in the side's own frame, in texels from its middle. Seen from outside, `b` is a quarter turn counter-clockwise of `a` on every side. */
  a: number;
  b: number;
  /** Which side, 0..5: twice the axis it faces along, and one more if it faces the negative way. */
  side: number;
}

/**
 * Where a point of the die is in the frame of the side it is on. All
 * six frames are the same way round seen from outside, so the horses
 * on every side run the same way round their color.
 */
export function carouselSeat(P: Vec): CarouselSeat {
  const ax = Math.abs(P[0]);
  const ay = Math.abs(P[1]);
  const az = Math.abs(P[2]);
  const own = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
  const turn = P[own] > 0 ? 1 : -1;
  return { a: P[(own + 1) % 3] * turn, b: P[(own + 2) % 3], side: own * 2 + (turn > 0 ? 0 : 1) };
}

export interface CarouselBulb {
  /** Which side it is on, 0..5, and which bulb of that side's ring, 0..15, counted counter-clockwise. */
  side: number;
  k: number;
  /** How far the point is from the middle of the bulb, in texels. */
  off: number;
}

/** The nearest light bulb to a point on the die: one of the ring round the color of the side the point is on. */
export function carouselBulbAt(P: Vec): CarouselBulb {
  const { a, b, side } = carouselSeat(P);
  const step = (Math.PI * 2) / CAROUSEL_BULBS;
  // The bulbs sit half a step off the axes, so no bulb is on a diagonal, where a horse's neck comes out.
  const k = ((Math.floor(Math.atan2(b, a) / step) % CAROUSEL_BULBS) + CAROUSEL_BULBS) % CAROUSEL_BULBS;
  const at = (k + 0.5) * step;
  return { side, k, off: Math.hypot(a - Math.cos(at) * CAROUSEL_RING, b - Math.sin(at) * CAROUSEL_RING) };
}

/** How much of a texel the glass of a bulb covers, `off` texels from its middle: the paint and the light agree on it. */
export function carouselBulbGlass(off: number): number {
  return smoothstep(CAROUSEL_BULB + 0.25, CAROUSEL_BULB - 0.55, off);
}

/** A piece of a horse: a rod from (ax, ay) to (bx, by), its thickness at each end, and what it is. */
type Part = readonly [number, number, number, number, number, number, number];
const FAR = 0; // a leg on the far side, in shade
const COAT = 1; // the white coat
const HAIR = 2; // mane and tail, gold
const HOOF = 3; // hooves and bridle: gold too, and plain

/**
 * A horse of the die: its head and neck, drawn in the corner of a side
 * as an outline of corners, in texels. `x` runs to the right from the
 * left of the head's own square and `y` DOWN from its top; the square
 * is HEAD texels each way and sits in the corner of the side, hard
 * against both its edges. The ring of bulbs takes the bottom left of
 * that square, so the horse is bent round it: its face runs along the
 * top of the square to a muzzle at the left, its neck comes down the
 * right of the square and goes in under the ring, and the ring sits in
 * the crook of its throat. The shape is a chess knight's, which
 * everybody reads as a horse: two ears, a long face to a muzzle, the
 * notch of the throat between jaw and neck, a neck that broadens to
 * its base, and a gold collar round the foot of it.
 */
export const CAROUSEL_HEAD = 20;
/** Where the left and the top of that square are, in texels from the middle of the side. */
const HEAD_LEFT = 12;
const HEAD_TOP = 31;
type Outline = readonly (readonly [number, number])[];
const HEAD_COAT: Outline = [
  [3.3, 3.1], [5.0, 3.7], [7.6, 3.8], [10.8, 3.0], [11.7, 0.1], [12.9, 2.5], [13.3, 2.5], [14.3, 0.3], [14.8, 3.2],
  [15.9, 5.6], [16.5, 8.6], [16.7, 12.5], [16.3, 17.2],
  [10.8, 17.2], [11.5, 14.5], [11.9, 12], [11.9, 9.6], [10.6, 11.3], [9.7, 10.7], [8.6, 9.5], [7, 8.2], [5.4, 7.1], [3.8, 6.2],
  [2.5, 5.6], [2.1, 4.3],
];
/** The mane: gold, down the back of the neck, its locks flying out behind. It lies behind the coat. */
const HEAD_MANE: Outline = [
  [14.0, 2.8], [15.6, 0.7], [16.0, 2.6], [18.4, 1.6], [17.4, 4.2], [19.5, 4.6], [17.9, 6.8], [19.6, 8.0], [17.9, 9.8], [19.4, 11.6],
  [17.7, 13], [18.8, 15], [17.4, 17.2], [15.6, 17.2], [16.0, 10], [15.3, 5.8], [14.2, 3.6],
];
const HEAD_EYE: readonly [number, number] = [11.0, 5.6];
const HEAD_NOSTRIL: readonly [number, number] = [3.5, 4.6];
/** The gold of its bridle: the noseband, from the bridge of the nose to the chin, and the collar round the foot of its neck. */
const HEAD_BANDS: readonly (readonly [number, number, number, number])[] = [
  [6.2, 3.7, 6.0, 7.5],
  [11.3, 15.2, 16.6, 15.2],
];

/** How far outside an outline a point is, in texels: under nought inside it. */
function outside(outline: Outline, x: number, y: number): number {
  let best = Infinity;
  let within = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j];
    const [bx, by] = outline[i];
    const ex = bx - ax;
    const ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
    best = Math.min(best, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    // Does a line from the point straight out to the right cross this edge?
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * ex) within = !within;
  }
  return within ? -best : best;
}

/** A point of a side's frame, turned by quarter turns into the corner where both are positive. */
export function carouselCorner(a: number, b: number): [number, number] {
  let x = a;
  let y = b;
  // A quarter turn at a time: the side is the same picture four times round.
  for (let n = 0; n < 3 && !(x >= 0 && y >= 0); n++) {
    const was = x;
    x = y;
    y = -was;
  }
  return [x, y];
}

/** How far outside the horse of its corner a point (a, b) of a side's frame is, in texels: its coat, and its mane. */
function touchHead(a: number, b: number): [number, number, number, number] {
  const [ca, cb] = carouselCorner(a, b);
  const x = ca - HEAD_LEFT;
  const y = HEAD_TOP - cb;
  return [outside(HEAD_COAT, x, y), outside(HEAD_MANE, x, y), x, y];
}

/** How much of a texel at (a, b) of a side's frame a horse covers, 0 to 1: for the tests. */
export function carouselHorseCover(a: number, b: number): number {
  const [coat, mane] = touchHead(a, b);
  return smoothstep(0.5, -0.5, Math.min(coat, mane));
}

/**
 * Paint the horse of its corner over `px` at (a, b) of a side's frame.
 * Lit from the top left of its own square: the crest of the neck, the
 * forehead and the bridge of the nose are light, and the underside of
 * the jaw and the front of the neck are in shade.
 */
function paintHead(px: Rgb, a: number, b: number): Rgb {
  const [coat, mane, x, y] = touchHead(a, b);
  const any = Math.min(coat, mane);
  if (any > 2.2) return px;
  // The dark line where the horse meets the cloth: what lifts it off the canopy.
  px = mix(px, INK, smoothstep(1.9, 0.2, any) * 0.62);
  if (mane < 0.6) {
    // Locks: light on the crown of each, dark in the cuts between them and where the mane meets the neck.
    let gold = mix(GOLD, GOLD_LIT, smoothstep(-0.2, -1.5, mane) * 0.8);
    gold = mix(gold, GOLD_SHADE, smoothstep(-0.9, 0, mane) * 0.5 + smoothstep(1.4, 0.2, coat) * 0.5);
    px = mix(px, gold, smoothstep(0.5, -0.5, mane));
  }
  if (coat < 0.6) {
    // Which way the edge nearest this texel faces: toward the light, or away from it.
    const toward = outside(HEAD_COAT, x - 0.9, y - 0.9) - coat;
    const away = outside(HEAD_COAT, x + 0.9, y + 0.9) - coat;
    const rim = smoothstep(-2.6, -0.2, coat);
    let body = mix(HORSE, HORSE_LIT, 0.35 + Math.max(0, Math.min(1, toward * 0.9)) * 0.65);
    body = mix(body, HORSE_SHADE, Math.max(0, Math.min(1, away * 0.9 - 0.1)) * rim * 0.9);
    // The cheek: a round bone under the eye, a little light on it.
    body = mix(body, HORSE_LIT, smoothstep(2.6, 0.6, Math.hypot(x - 10.4, y - 7.2)) * 0.35);
    for (const band of HEAD_BANDS) {
      const ex = band[2] - band[0];
      const ey = band[3] - band[1];
      const t = Math.max(0, Math.min(1, ((x - band[0]) * ex + (y - band[1]) * ey) / (ex * ex + ey * ey)));
      const strap = Math.hypot(x - band[0] - ex * t, y - band[1] - ey * t);
      body = mix(body, mix(GOLD, GOLD_SHADE, t * 0.5), smoothstep(0.85, 0.35, strap));
    }
    body = mix(body, INK, smoothstep(1.25, 0.6, Math.hypot(x - HEAD_EYE[0], y - HEAD_EYE[1])) * 0.95);
    body = mix(body, INK, smoothstep(0.8, 0.3, Math.hypot(x - HEAD_NOSTRIL[0], y - HEAD_NOSTRIL[1])) * 0.8);
    px = mix(px, body, smoothstep(0.5, -0.5, coat));
  }
  return px;
}

/**
 * The horse on the shelf card: the same horse stood upright, with the
 * room to be a proper shape. `x` forward, `y` up.
 */
const CARD_HORSE: readonly Part[] = [
  [5.5, -3, 8, -8, 1.5, 1.3, FAR],
  [8, -8, 5.5, -11.5, 1.3, 1.0, FAR],
  [-5.5, -3.5, -8.5, -8.5, 1.6, 1.3, FAR],
  [-8.5, -8.5, -12, -11.5, 1.3, 1.0, FAR],
  [-6, 0, 5, 0.5, 4.6, 4.6, COAT],
  [-8, 0.8, -8, 0.8, 5, 5, COAT],
  [6.5, 1.2, 6.5, 1.2, 4.8, 4.8, COAT],
  [7.5, 3, 12, 11, 3.4, 2.6, COAT],
  [12.2, 12, 17.5, 8.5, 2.6, 1.7, COAT],
  [11.4, 14, 11.0, 16.2, 1.0, 0.45, COAT],
  [7.5, -2, 12.5, -5.5, 1.7, 1.4, COAT],
  [12.5, -5.5, 11.2, -10, 1.3, 1.05, COAT],
  [-8, -2.5, -12.5, -7, 1.9, 1.5, COAT],
  [-12.5, -7, -16, -10, 1.3, 1.05, COAT],
  [11.2, -10, 10.9, -11.4, 1.2, 1.2, HOOF],
  [-16, -10, -17, -11, 1.2, 1.2, HOOF],
  [5.5, -11.5, 5.0, -12.6, 1.1, 1.1, HOOF],
  [-12, -11.5, -12.9, -12.4, 1.1, 1.1, HOOF],
  [6.0, 6.4, 6.4, 7.2, 1.9, 1.9, HAIR],
  [7.4, 9.2, 7.8, 10, 1.9, 1.9, HAIR],
  [8.9, 11.9, 9.3, 12.6, 1.8, 1.8, HAIR],
  [-12, 3, -17, 4.5, 2.0, 1.9, HAIR],
  [-17, 4.5, -19.3, -1.8, 1.9, 0.6, HAIR],
];
const CARD_SADDLE: readonly [number, number, number] = [-5, 3.6, 0.2];
const CARD_POLE = -0.6;
const CARD_EYE: readonly [number, number] = [13.8, 11.8];

interface Touch { d: number; lift: number }
const TOUCH: Touch[] = [0, 1, 2, 3].map(() => ({ d: 99, lift: 0 }));

/**
 * How far outside each layer of a horse a point is (under nought:
 * inside), and for the nearest piece of the layer how high across it
 * the point sits, -1 its underside to 1 its top. Written into four
 * records that are reused: this runs for every texel.
 */
function touchHorse(parts: readonly Part[], x: number, y: number): Touch[] {
  for (const t of TOUCH) {
    t.d = 99;
    t.lift = 0;
  }
  for (const [ax, ay, bx, by, ra, rb, kind] of parts) {
    const ex = bx - ax;
    const ey = by - ay;
    const len = ex * ex + ey * ey;
    const t = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / len)) : 0;
    const cy = ay + ey * t;
    const r = ra + (rb - ra) * t;
    const d = Math.hypot(x - ax - ex * t, y - cy) - r;
    const touch = TOUCH[kind];
    if (d < touch.d) {
      touch.d = d;
      touch.lift = Math.max(-1, Math.min(1, (y - cy) / r));
    }
  }
  return TOUCH;
}

/** A gold pole, round and twisted as a carousel pole is: `off` texels from its middle line, `along` it. */
function paintPole(px: Rgb, off: number, along: number, soft: number): Rgb {
  const side = Math.abs(off);
  if (side > POLE + 1.4) return px;
  const twist = 0.5 + 0.5 * Math.sin((along + off * 1.1) * 1.9);
  let pole = mix(GOLD, GOLD_LIT, (1 - side / POLE) * 0.5 + twist * 0.45);
  pole = mix(pole, GOLD_SHADE, smoothstep(POLE * 0.2, POLE, off) * 0.75 + (1 - twist) * 0.2);
  px = mix(px, INK, smoothstep(POLE + 1.3, POLE + 0.2, side) * 0.5);
  return mix(px, pole, smoothstep(POLE + soft, POLE - soft, side));
}

/**
 * Paint a horse over `px` at (x, y) of its own frame: its far legs,
 * its white coat, its saddle if it shows one, its gold hair and hooves,
 * and its eye. `soft` is how wide the soft edge of everything is.
 */
function paintHorse(
  px: Rgb, parts: readonly Part[], x: number, y: number, eye: readonly [number, number], soft: number,
  saddle: readonly [number, number, number] | null,
): Rgb {
  const touch = touchHorse(parts, x, y);
  const far = touch[FAR];
  const coat = touch[COAT];
  const hair = touch[HAIR];
  const hoof = touch[HOOF];
  const any = Math.min(far.d, coat.d, hair.d, hoof.d);
  if (any > 2.2) return px;
  // The dark line where the horse meets the cloth: what lifts it off the canopy.
  px = mix(px, INK, smoothstep(1.9, 0.2, any) * 0.6);
  if (far.d < soft) {
    const leg = mix(HORSE_SHADE, HORSE, Math.max(0, far.lift) * 0.35);
    px = mix(px, leg, smoothstep(soft, -soft, far.d));
  }
  if (coat.d < soft) {
    // Round: lit along the top of every part, in shade along its underside, darker again at its very edge.
    let body = mix(HORSE, HORSE_LIT, Math.max(0, coat.lift) * 0.9);
    body = mix(body, HORSE_SHADE, Math.max(0, -coat.lift - 0.1) * 0.95);
    body = mix(body, HORSE_SHADE, smoothstep(-1.1, 0, coat.d) * 0.3);
    // Where a near leg crosses a far one, the near one is told from it by a dark line.
    body = mix(body, INK, smoothstep(-0.55, 0, coat.d) * (far.d < 0.4 ? 0.5 : 0));
    if (saddle) {
      // The saddle: a painted cloth over the back, with a gold hem.
      const [from, to, low] = saddle;
      const within = smoothstep(from - soft, from + soft, x) * smoothstep(to + soft, to - soft, x) * smoothstep(low - soft, low + soft, y);
      const cloth = mix(SADDLE, HORSE_LIT, Math.max(0, coat.lift - 0.35) * 0.5);
      body = mix(body, mix(cloth, INK, smoothstep(-0.9, 0, coat.d) * 0.25), within);
      const hem = Math.min(Math.abs(y - low), Math.abs(x - from), Math.abs(x - to));
      body = mix(body, GOLD, smoothstep(0.75, 0.2, hem) * within * 0.9);
    }
    const dot = Math.hypot(x - eye[0], y - eye[1]);
    body = mix(body, INK, smoothstep(1.05, 0.5, dot));
    px = mix(px, body, smoothstep(soft, -soft, coat.d));
  }
  const gilt = Math.min(hair.d, hoof.d);
  if (gilt < soft) {
    const lift = hair.d < hoof.d ? hair.lift : hoof.lift;
    let gold = mix(GOLD, GOLD_LIT, Math.max(0, lift) * 0.85);
    gold = mix(gold, GOLD_SHADE, Math.max(0, -lift) * 0.75 + smoothstep(-0.8, 0, gilt) * 0.3);
    // Strands: hair is combed, so a lock is light and dark along its length.
    if (hair.d < hoof.d) gold = mix(gold, GOLD_SHADE, smoothstep(0.25, 0, Math.abs(Math.abs(hair.lift) - 0.45)) * 0.45);
    px = mix(px, gold, smoothstep(soft, -soft, gilt));
  }
  return px;
}

/** How far a point is from the nearest corner of the die, in texels. */
export function carouselStudReach(P: Vec): number {
  return Math.hypot(HALF - Math.abs(P[0]), HALF - Math.abs(P[1]), HALF - Math.abs(P[2]));
}

export interface CarouselEdge {
  /** How far along the nearest edge of the die the point is from that edge's middle, signed, in texels. */
  along: number;
  /** How far short of that edge it is, on the side it is on: positive on one of the edge's two sides, negative on the other. */
  gap: number;
}

/** Where a point is against the nearest edge of the die. The same edge, the same place along it, from both its sides. */
export function carouselEdge(P: Vec): CarouselEdge {
  const ax = Math.abs(P[0]);
  const ay = Math.abs(P[1]);
  const az = Math.abs(P[2]);
  const own = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
  const p = (own + 1) % 3;
  const q = (own + 2) % 3;
  const cross = Math.abs(P[p]) >= Math.abs(P[q]) ? p : q;
  const along = cross === p ? q : p;
  return { along: P[along], gap: (HALF - Math.abs(P[cross])) * (own < cross ? 1 : -1) };
}

/** How far inside a mirror panel a point is, in texels (negative outside it): a pointed oval folded over the middle of an edge. */
export function carouselMirror(edge: CarouselEdge): number {
  return (1 - Math.abs(edge.gap) / CAROUSEL_MIRROR_WIDE - Math.pow(Math.abs(edge.along) / CAROUSEL_MIRROR_LONG, 2.2)) * CAROUSEL_MIRROR_WIDE;
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeCarouselPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const ring = kit.STICKER_FRACTION * SIZE;
  const SOCKET_IN = ring * 0.985;
  const SOCKET_OUT = CAROUSEL_RING + CAROUSEL_BULB + 0.9;
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const { a, b } = carouselSeat(P);
    const d = Math.hypot(a, b);
    const way = Math.atan2(b, a);

    // THE CANOPY: gores of painted cloth fanning from the hub, each fuller and lighter along its middle, and the
    // paint mottled. cos of a multiple of four times the angle is the same on both sides of every edge.
    const mottle = fbm(kit.cubeNoise, [P[0] + 11, P[1] + 5, P[2] + 23], [32, 16, 8], [1, 0.6, 0.35]);
    const fine = (kit.cubeNoise([P[0] * 3 + 2, P[1] * 3 + 7, P[2] * 3 + 4], 3) - 0.5) * 2;
    const gore = Math.cos(way * CAROUSEL_GORES);
    const full = Math.abs(gore);
    let px = mix(MULBERRY, MULBERRY_SHADE, (gore < 0 ? 0.5 : 0.08) + (1 - full) * 0.35 + Math.max(0, -mottle) * 0.3);
    px = mix(px, MULBERRY_LIT, (gore > 0 ? Math.pow(full, 1.5) * 0.8 : Math.pow(full, 2) * 0.1) + Math.max(0, mottle) * 0.22 + Math.max(0, fine) * 0.06);

    // THE MIRROR PANELS, folded over the middle of every edge: a long glass in a gold frame.
    const edge = carouselEdge(P);
    const inside = carouselMirror(edge);
    if (inside > -2.8) {
      px = mix(px, INK, smoothstep(-2.6, -0.3, inside) * 0.5);
      if (inside > -0.2) {
        // The frame, lit from one end, and the glass inside it.
        let frame = mix(GOLD, GOLD_LIT, (0.5 + 0.5 * Math.sin(edge.along * 0.22 + edge.gap * 0.3 + 0.8)) * 0.75);
        frame = mix(frame, GOLD_SHADE, smoothstep(0.5, -0.1, inside) * 0.7);
        px = mix(px, frame, smoothstep(-0.2, 0.3, inside));
        let glass = mix(MIRROR, MIRROR_DEEP, smoothstep(-7, 8, -edge.along * 0.8 + edge.gap * 1.4) * 0.9);
        // The glint: one bright bar across the glass, and a thinner one beside it. It crosses the edge with the glass.
        const bar = edge.along * 0.72 + edge.gap * 1.0 - 1.4;
        glass = mix(glass, GLINT, smoothstep(1.6, 0.4, Math.abs(bar)) * 0.95 + smoothstep(0.9, 0.2, Math.abs(bar - 3.6)) * 0.6);
        px = mix(px, glass, smoothstep(1.1, 1.7, inside));
      }
    }

    // THE HORSES: a head in each corner of the side, coming up out of the ring of lights, all facing the same
    // way round.
    if (d > SOCKET_IN) {
      px = paintHead(px, a, b);
    }

    // A gold stud on every corner of the die, where three horses meet.
    const reach = carouselStudReach(P);
    if (reach < CAROUSEL_STUD + 2.6) {
      px = mix(px, INK, smoothstep(CAROUSEL_STUD + 2.2, CAROUSEL_STUD, reach) * 0.55);
      const side = (P[0] - P[2]) / SIZE + (P[1] > 0 ? 0.25 : -0.1);
      let dome = mix(GOLD, GOLD_SHADE, smoothstep(CAROUSEL_STUD * 0.45, CAROUSEL_STUD, reach) * 0.8);
      dome = mix(dome, GOLD_LIT, smoothstep(CAROUSEL_STUD * 0.8, CAROUSEL_STUD * 0.2, reach) * 0.7 + side * 0.35);
      px = mix(px, dome, smoothstep(CAROUSEL_STUD + 0.5, CAROUSEL_STUD - 0.6, reach));
    }

    // LAST: the ring of lights round the hub. A dark band hard against the color, so whatever lies round it the
    // edge of the sticker reads, and on it the bulbs: a gold collar, warm glass, a bright heart. Painted softly lit.
    if (d < SOCKET_OUT + 2) {
      px = mix(px, INK, smoothstep(SOCKET_OUT + 1.8, SOCKET_OUT, d) * 0.5);
      const band = mix(MULBERRY_SHADE, INK, 0.45 + 0.25 * Math.cos(way * CAROUSEL_BULBS));
      px = mix(px, band, smoothstep(SOCKET_OUT + 0.5, SOCKET_OUT - 0.5, d));
      // A thin gold wire along the outer rim of the band. Its inner rim, against the color, is left dark.
      const wire = Math.abs(d - (SOCKET_OUT - 0.55));
      px = mix(px, mix(GOLD, GOLD_LIT, 0.5 + 0.5 * Math.cos(way - 2.2)), smoothstep(0.75, 0.2, wire) * 0.85);
      const bulb = carouselBulbAt(P);
      px = mix(px, SOCKET, smoothstep(CAROUSEL_BULB + 0.75, CAROUSEL_BULB + 0.15, bulb.off));
      const glass = mix(BULB_HEART, mix(BULB, GOLD_LIT, 0.45), smoothstep(0.5, CAROUSEL_BULB, bulb.off));
      px = mix(px, glass, carouselBulbGlass(bulb.off));
      px = mix(px, MULBERRY_SHADE, smoothstep(SOCKET_IN + 0.4, SOCKET_IN - 0.5, d));
    }
    return px;
  };
}

/**
 * The shelf card's own picture. The card shows a side with no sticker,
 * so the ring of lights would be a ring round nothing: in it goes what the
 * die is, a white carousel horse at the gallop on its gold pole, on
 * deep mulberry. The picture's rows run downward, so it is drawn here
 * the right way up.
 */
export function paintCarouselCard(card: number[]): void {
  const r = 0.33 * SIZE * 0.985 + 0.2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - HALF;
      const dy = y + 0.5 - HALF;
      const d = Math.hypot(dx, dy);
      if (d > r + 1) continue;
      // The roundel: deep mulberry, lighter toward the top where the lights are.
      let px = mix(MULBERRY, MULBERRY_SHADE, smoothstep(r * 0.2, r, d) * 0.75 + 0.15);
      px = mix(px, MULBERRY_LIT, smoothstep(r * 1.1, 0, Math.hypot(dx + 3, dy + 9)) * 0.55);
      px = paintPole(px, dx + 1 - CARD_POLE, -dy, 0.6);
      px = paintHorse(px, CARD_HORSE, dx + 1, -(dy - 1.5), CARD_EYE, 0.6, CARD_SADDLE);
      const i = (y * SIZE + x) * 3;
      const edge = smoothstep(r + 0.6, r - 0.6, d);
      card[i] = Math.round(card[i] + (px[0] - card[i]) * edge);
      card[i + 1] = Math.round(card[i + 1] + (px[1] - card[i + 1]) * edge);
      card[i + 2] = Math.round(card[i + 2] + (px[2] - card[i + 2]) * edge);
    }
  }
}
