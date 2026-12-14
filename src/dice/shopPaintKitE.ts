import { smoothstep } from './shopPaintKit';
import type { PaintKit, Vec } from './shopPaintKit';
import { cornersOf } from './shopPaintKitC';
import type { Seat } from './shopPaintKitC';

/**
 * What the five toy dice of the second shop round share (Rubber Duck,
 * Crayon, Toy Blocks, Robot and Rocket: paintRubberDuck.ts and its four
 * neighbors, 14 Dec 2026). The arithmetic, the ring and the shelf card
 * are shopPaintKit.ts's, the corners of a side are shopPaintKitC.ts's
 * and the way a thing is laid on the shell is shopPaintKitD.ts's; this
 * adds the few flat shapes a TOY is drawn with, seats for a long thing
 * lying beside the ring, and brushed metal.
 *
 * The rule these five were built to is the one the animals and the
 * food before them were reviewed to: a picture folded over an edge or
 * wrapped round a corner is a blob on a phone. Every toy here is drawn
 * FOR the room beside a sticker, which is a triangle with its point at
 * the corner of the dice and its long side along the ring, lies whole
 * and flat on its own side, and has a dark line round it.
 * tests/shopDiceE.test.ts measures each.
 */

/**
 * A seat in each corner of one kind for a long thing that lies ALONG
 * the ring round the sticker: its middle `at` texels in from the
 * middle of its side along both axes, its own "up" (+ly) square to the
 * line out to the corner, so its length runs across the corner and its
 * width runs in and out. `kind` counts round the seats, so a painter
 * can give each a color or a drawing of its own: the two of a side are
 * always two different ones out of three.
 */
export function lyingSeats(frames: PaintKit['FACE_FRAMES'], odd: boolean, at: number, reach: number): Seat[] {
  return cornersOf(frames, odd).map(([face, su, sv], i) => ({ face, u: su * at, v: sv * at, rot: Math.atan2(sv, su), reach, h: su * sv, kind: i % 3 }));
}

/** The seats of a set numbered round, 0, 1, 2, 0, 1, 2: the two of a side are never the same number. */
export const numbered = (seats: Seat[], of = 3): Seat[] => seats.map((s, i) => ({ ...s, kind: i % of }));

/**
 * A seat in EVERY corner of every side, crown to the corner, 24 of
 * them, each numbered 0 to 3 so the four of a side are four different
 * numbers and no side has them the same way round as the side before.
 */
export function everySeat(frames: PaintKit['FACE_FRAMES'], at: number, reach: number): Seat[] {
  const out: Seat[] = [];
  for (let face = 0; face < 6; face++) {
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      out.push({ face, u: su * at, v: sv * at, rot: Math.atan2(-su, sv), reach, h: su * sv, kind: ((su > 0 ? 1 : 0) + (sv > 0 ? 2 : 0) + face) % 4 });
    }
  }
  return out;
}

/**
 * The corners of a side that are neither its own animal's (soloSeats)
 * nor at a pole (poleSeats): two to a side, twelve in all, crown to
 * the corner. For what goes in the room those two leave.
 */
export function spareSeats(frames: PaintKit['FACE_FRAMES'], at: number, reach: number): Seat[] {
  const out: Seat[] = [];
  frames.forEach((F, face) => {
    const axis = F.n.findIndex((n) => n !== 0);
    const s = F.n[axis];
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const c = [F.n[0] + su * F.u[0] + sv * F.v[0], F.n[1] + su * F.u[1] + sv * F.v[1], F.n[2] + su * F.u[2] + sv * F.v[2]];
      const pole = c[0] === c[1] && c[1] === c[2];
      const solo = c[axis] === s && c[(axis + 1) % 3] === s && c[(axis + 2) % 3] === -s;
      if (!pole && !solo) out.push({ face, u: su * at, v: sv * at, rot: Math.atan2(-su, sv), reach, h: su * sv, kind: 0 });
    }
  });
  return out;
}

/** A star of five points, one of them up: its edge in texels, negative inside. `r` to a point, `waist` to a notch. */
export function star(x: number, y: number, r: number, waist = 0.46): number {
  const step = (Math.PI * 2) / 5;
  // The angle round from straight up, folded into half a point.
  let a = Math.atan2(x, y) % step;
  if (a < 0) a += step;
  if (a > step / 2) a = step - a;
  const rho = Math.hypot(x, y);
  const px = rho * Math.cos(a);
  const py = rho * Math.sin(a);
  // The line from the point (r, 0) to the notch beside it.
  const ix = r * waist * Math.cos(step / 2) - r;
  const iy = r * waist * Math.sin(step / 2);
  return ((px - r) * iy - py * ix) / Math.hypot(ix, iy);
}

/** A heart, its point down: its edge in texels, negative inside. About 2 * `r` wide and tall. */
export function heart(x: number, y: number, r: number): number {
  const ax = Math.abs(x) / r;
  const ay = y / r;
  const lobe = Math.hypot(ax - 0.47, ay - 0.36) - 0.53;
  // Below the lobes: straight sides down to the point.
  const sides = Math.max(ax * 0.74 - ay * 0.67 - 0.6, ay - 0.45);
  return Math.min(lobe, sides) * r;
}

/** A crescent moon, its horns to the right: its edge in texels, negative inside. */
export function crescent(x: number, y: number, r: number): number {
  return Math.max(Math.hypot(x, y) - r, r * 0.74 - Math.hypot(x - r * 0.6, y - r * 0.12));
}

/**
 * A flower of five round petals, one of them up, round an open middle:
 * the edge of the petals and of the middle, in texels, negative inside.
 * (The fourth picture was an apple first: at eleven texels its stalk
 * and leaf ran into the fruit and it was a blob. A ring of petals round
 * a dot of the block's own paint is a flower at any size.)
 */
export function flower(x: number, y: number, r: number): { petals: number; middle: number } {
  const step = (Math.PI * 2) / 5;
  // The angle round from straight up, folded onto the nearest petal.
  const a = Math.atan2(x, y);
  const near = Math.round(a / step) * step;
  const rho = Math.hypot(x, y);
  const px = rho * Math.sin(a - near);
  const py = rho * Math.cos(a - near);
  return { petals: Math.hypot(px, py - r * 0.57) - r * 0.45, middle: rho - r * 0.27 };
}

/**
 * Brushed metal: fine streaks that run one way along each side and
 * turn the corner with it. Each side is brushed along one of its own
 * axes (a streak along the axis that runs INTO a side would be
 * speckle), and near an edge the two sides' streaks are blended, so
 * there is no seam. -0.5..0.5.
 */
export function brushed(kit: PaintKit, P: Vec, fine = 3.2, long = 0.22): number {
  const near = (c: number) => smoothstep(22, 32, Math.abs(c));
  // A side square to x is brushed along y, one square to y along z, one square to z along x.
  const wy = near(P[0]);
  const wz = near(P[1]);
  const wx = near(P[2]);
  const along = (a: number, b: number, c: number) => kit.cubeNoise([a * long + 3, b * fine + 11, c * fine + 7], 4) - 0.5;
  const sum = wy * along(P[1], P[0], P[2]) + wz * along(P[2], P[0], P[1]) + wx * along(P[0], P[1], P[2]);
  return sum / Math.max(0.001, wx + wy + wz);
}
