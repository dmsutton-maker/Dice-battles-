import { cover, mix, smoothstep } from './shopPaintKit';
import type { PaintKit, Rgb, Vec } from './shopPaintKit';
import { cornersOf } from './shopPaintKitC';
import type { Seat } from './shopPaintKitC';

/**
 * What the five food dice of the second shop round share (Pretzel,
 * Avocado, Taco, Pancakes and Ice Cream: paintPretzel.ts and its four
 * neighbors, 14 Dec 2026). The arithmetic, the ring and the shelf card
 * are shopPaintKit.ts's and the corners of a side are shopPaintKitC.ts's;
 * this adds what a piece of FOOD needs: a few flat shapes, the way a
 * thing is laid on the shell (a shadow under it, a dark line round it),
 * a rope of dough, and a cloth to put it all on.
 *
 * The rule these five were built to, from the review of the animals
 * before them: a picture folded over an edge or wrapped round a corner
 * is a blob on a phone. So every piece of food here is drawn FOR the
 * room beside a sticker, which is a triangle with its point at the
 * corner of the dice and its long side along the ring, and lies whole
 * and flat on its own side. tests/shopDiceD.test.ts measures each.
 */

/**
 * A seat in each corner of one kind for a long thing that LEANS: its
 * middle `at` texels in from the middle of its side along both axes,
 * its own "up" (+ly) turned `lean` radians round from the line out to
 * the corner. The same turn in every corner, so the four of a side go
 * round the sticker like a pinwheel.
 */
export function leanSeats(frames: PaintKit['FACE_FRAMES'], odd: boolean, at: number, lean: number, reach: number): Seat[] {
  return cornersOf(frames, odd).map(([face, su, sv]) => ({ face, u: su * at, v: sv * at, rot: Math.atan2(sv, su) + lean - Math.PI / 2, reach, h: su * sv, kind: 0 }));
}

/** A box with rounded corners: its edge in texels, negative inside. */
export function box(x: number, y: number, halfWide: number, halfTall: number, round: number): number {
  const qx = Math.abs(x) - halfWide + round;
  const qy = Math.abs(y) - halfTall + round;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round;
}

/** A disc's edge. */
export const disc = (x: number, y: number, r: number): number => Math.hypot(x, y) - r;

/**
 * A pear: a fat round end at the origin, radius `fat`, drawn out along
 * +y to a narrow one of radius `thin` whose middle is `long` away.
 */
export function pear(x: number, y: number, long: number, fat: number, thin: number): number {
  const t = Math.max(0, Math.min(1, y / long));
  return Math.hypot(x, y - t * long) - (fat + (thin - fat) * Math.pow(t, 0.8));
}

/** A triangle with rounded corners, `r` from its middle to the middle of a side, one side square to -y. */
export function wedge(x: number, y: number, r: number, round = 1.2): number {
  let edge = -Infinity;
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
    edge = Math.max(edge, x * Math.cos(a) + y * Math.sin(a) - (r - round));
  }
  return edge - round;
}

/** A thing laid on the shell: a dark line just inside its edge, and itself. */
export const laid = (px: Rgb, fill: Rgb, ink: Rgb, edge: number, line = 1.1): Rgb =>
  mix(px, mix(fill, ink, smoothstep(-line - 0.45, -line + 0.45, edge)), cover(edge));

/** The soft shadow a thing throws on the shell round it. */
export const shadowed = (px: Rgb, shade: Rgb, edge: number, reach = 3.4, depth = 0.6): Rgb =>
  edge <= 0 || edge >= reach ? px : mix(px, shade, smoothstep(reach, 0, edge) * depth);

/** How lit a point of a round thing is, -1..1: light from the upper left of the drawing's own frame. */
export const lit = (x: number, y: number, r: number): number => Math.max(-1, Math.min(1, (y - x) / (r * 1.3)));

/** Where on a rope the nearest point to a place is. */
export interface RopeHit {
  /** How far from the middle of the rope, in texels. */
  d: number;
  /** The nearest point of its middle. */
  x: number;
  y: number;
}

/**
 * A rope: a smooth line through some points, for a twist of dough. It
 * is worked out once into short straight pieces; asking how far a
 * place is from a stretch of it is a walk along them.
 */
export class Rope {
  /** The points along it, x then y. */
  readonly xy: number[] = [];

  constructor(through: readonly (readonly [number, number])[], per = 6) {
    const at = (i: number) => through[Math.max(0, Math.min(through.length - 1, i))];
    for (let i = 0; i < through.length - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < per; k++) {
        const t = k / per;
        // Catmull-Rom: through every point, smoothly.
        for (const n of [0, 1] as const) {
          this.xy.push(0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t));
        }
      }
    }
    this.xy.push(through[through.length - 1][0], through[through.length - 1][1]);
  }

  /** How many straight pieces it is. */
  get pieces(): number {
    return this.xy.length / 2 - 1;
  }

  /** A point `t` of the way along it, 0..1. */
  at(t: number): [number, number] {
    const i = Math.max(0, Math.min(this.pieces, Math.round(t * this.pieces)));
    return [this.xy[i * 2], this.xy[i * 2 + 1]];
  }

  /** The nearest point of the pieces `from` up to `to`. */
  near(x: number, y: number, from = 0, to = this.pieces): RopeHit {
    let best = Infinity;
    let bx = 0;
    let by = 0;
    for (let i = from; i < to; i++) {
      const ax = this.xy[i * 2];
      const ay = this.xy[i * 2 + 1];
      const dx = this.xy[i * 2 + 2] - ax;
      const dy = this.xy[i * 2 + 3] - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      const px = ax + dx * t;
      const py = ay + dy * t;
      const d = (x - px) * (x - px) + (y - py) * (y - py);
      if (d < best) {
        best = d;
        bx = px;
        by = py;
      }
    }
    return { d: Math.sqrt(best), x: bx, y: by };
  }
}

/**
 * Cloth. A stripe of thread `every` texels wide runs across each axis
 * of space, every other stripe woven in the darker thread, and where
 * two cross the cloth is darker again: gingham. Asked of the point in
 * space, so the check turns every edge without a seam; a stripe that
 * meets an edge is half on each side of it. The answer is how many
 * dark threads cross at a point: 0, 1 or 2 on a side of the dice.
 */
export function gingham(P: Vec, every = 8): number {
  let n = 0;
  for (let k = 0; k < 3; k++) {
    const w = (P[k] + every / 2) / every;
    const i = Math.floor(w);
    if ((i & 1) === 0) continue;
    const f = w - i;
    n += Math.min(1, f / 0.1, (1 - f) / 0.1);
  }
  return n;
}

/** Thin ruled lines `every` texels apart across each axis of space, as on a sheet of bakery paper: 0..1, how much of a line a point is on. */
export function ruled(P: Vec, every = 8, half = 0.55): number {
  let on = 0;
  for (let k = 0; k < 3; k++) {
    const w = (P[k] + every / 2) / every;
    const f = Math.abs(w - Math.round(w)) * every;
    // The coordinate that IS the side (32 or -32) is half way between two lines, so it rules nothing.
    on = Math.max(on, smoothstep(half + 0.5, half - 0.5, f));
  }
  return on;
}
