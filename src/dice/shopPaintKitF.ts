import type { PaintKit } from './shopPaintKit';
import type { Seat } from './shopPaintKitC';

/**
 * What the six HOLIDAY dice share (Fireworks, Sweetheart, Lucky Clover,
 * Easter Egg, Stars and Pumpkin: paintFireworks.ts and its five
 * neighbors, 14 Dec 2026). David: "Make some special event or holiday
 * themed dice like new years or valentines day". Each is sold only
 * while its holiday is on (src/game/holidays.ts, docs/holiday-items.md).
 *
 * The arithmetic, the ring and the shelf card are shopPaintKit.ts's,
 * the corners of a side are shopPaintKitC.ts's, and the way a thing is
 * laid on the shell is shopPaintKitD.ts's. This adds the shapes a
 * holiday is drawn with (a heart, a five-point star, a crescent, a
 * four-leaf clover, a burst of rays) and two more places to sit: the
 * strip between a sticker and the middle of an edge, and the two
 * corners of a side the Pumpkin's lantern and moon leave over.
 *
 * The rule from the reviews before: a picture folded over an edge or
 * wrapped round a corner is a blob on a phone. Every shape here is for
 * the room beside a sticker and lies whole and flat on its own side.
 * tests/shopDiceF.test.ts measures each.
 */

/**
 * A heart: its point at the origin, its two lobes up (+y), `s` texels
 * from the point to the notch between the lobes. It is 1.21 `s` wide
 * and 1.10 `s` tall. Its edge in texels, negative inside.
 */
export function heart(x: number, y: number, s: number): number {
  const px = Math.abs(x) / s;
  const py = y / s;
  if (py + px > 1) return (Math.hypot(px - 0.25, py - 0.75) - Math.SQRT2 / 4) * s;
  const m = 0.5 * Math.max(px + py, 0);
  const a = px * px + (py - 1) * (py - 1);
  const b = (px - m) * (px - m) + (py - m) * (py - m);
  return Math.sqrt(Math.min(a, b)) * Math.sign(px - py) * s;
}

const K1X = 0.809016994375;
const K1Y = -0.587785252292;

/**
 * A five-point star about the origin, one point up (+y), `r` texels to
 * a point; `inner` (0..1) is how deep the notches are cut, 0.5 a plump
 * star and 0.38 a thin one. Its edge in texels, negative inside.
 */
export function star5(x: number, y: number, r: number, inner = 0.5): number {
  let px = Math.abs(x);
  let py = y;
  let k = 2 * Math.max(K1X * px + K1Y * py, 0);
  px -= k * K1X;
  py -= k * K1Y;
  k = 2 * Math.max(-K1X * px + K1Y * py, 0);
  px -= k * -K1X;
  py -= k * K1Y;
  px = Math.abs(px);
  py -= r;
  const bx = inner * -K1Y;
  const by = inner * K1X - 1;
  const h = Math.max(0, Math.min(r, (px * bx + py * by) / (bx * bx + by * by)));
  return Math.hypot(px - bx * h, py - by * h) * Math.sign(py * bx - px * by);
}

/** A crescent: a disc of radius `r` with a bite of radius `bite` taken out of it, the bite's middle at (bx, by). */
export function crescent(x: number, y: number, r: number, bite: number, bx: number, by: number): number {
  return Math.max(Math.hypot(x, y) - r, bite - Math.hypot(x - bx, y - by));
}

/**
 * A four-leaf clover about the origin: four heart-shaped leaves, their
 * points together in the middle, one up, one down and one to each
 * side, each `s` texels from its point to its notch. Its edge in
 * texels (negative inside), and which leaf a point is nearest (0 up,
 * 1 right, 2 down, 3 left).
 */
export function clover(x: number, y: number, s: number): { edge: number; leaf: number } {
  // The leaf a point is in is the one it lies toward.
  const leaf = Math.abs(y) >= Math.abs(x) ? (y >= 0 ? 0 : 2) : x >= 0 ? 1 : 3;
  const [lx, ly] = leaf === 0 ? [x, y] : leaf === 1 ? [-y, x] : leaf === 2 ? [-x, -y] : [y, -x];
  return { edge: heart(lx, ly, s), leaf };
}

/** Where a point is among rays that go out from the origin like the spokes of a wheel. */
export interface RayHit {
  /** How far from the nearest ray's middle line, in texels (never negative). */
  d: number;
  /** Which ray, 0 up to one less than how many there are. */
  ray: number;
  /** How far out along that ray the nearest point of it is. */
  along: number;
}

/**
 * The nearest of `rays` spokes about the origin, each a straight line
 * from `from` texels out to `to`, the first of them `turn` radians
 * round from +x.
 */
export function spokes(x: number, y: number, rays: number, from: number, to: number, turn = 0): RayHit {
  const sector = (Math.PI * 2) / rays;
  const a = Math.atan2(y, x) - turn;
  const ray = Math.round(a / sector);
  const off = a - ray * sector;
  const r = Math.hypot(x, y);
  const rc = r * Math.cos(off);
  const along = Math.max(from, Math.min(to, rc));
  return { d: Math.hypot(rc - along, r * Math.sin(off)), ray: ((ray % rays) + rays) % rays, along };
}

/**
 * A seat in the strip between the sticker and the middle of each edge
 * of every side, four to a side: its middle `out` texels from the
 * middle of the side, its own "up" (+ly) toward the edge. The strip is
 * about seven texels deep and fifteen long, for a small long thing
 * that lies ALONG an edge and never on it. `kind` counts 0 to 3 round
 * the side.
 */
export function midSeats(frames: PaintKit['FACE_FRAMES'], out: number, reach: number): Seat[] {
  const seats: Seat[] = [];
  for (let face = 0; face < frames.length; face++) {
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([ou, ov], kind) => {
      seats.push({ face, u: ou * out, v: ov * out, rot: Math.atan2(-ou, ov), reach, h: ou + ov, kind });
    });
  }
  return seats;
}

/**
 * The two corners of every side that are left when one thing sits
 * alone at its corner of the dice (soloSeats in shopPaintKitC.ts) and
 * another at the pole (poleSeats): twelve seats, crown to the corner
 * like those. A side then has four different corners: its own lantern,
 * the moon at the pole, and these two. `kind` 0 is the corner straight
 * across the side from the lantern, 1 the one across from the moon.
 * Round a corner of the dice there is then one of each: a lantern, a
 * kind 0 and a kind 1 (and three moons at each pole).
 */
export function restSeats(frames: PaintKit['FACE_FRAMES'], at: number, reach: number): Seat[] {
  const seats: Seat[] = [];
  frames.forEach((F, face) => {
    const axis = F.n.findIndex((n) => n !== 0);
    const s = F.n[axis];
    const solo = [0, 0, 0];
    solo[axis] = s;
    solo[(axis + 1) % 3] = s;
    solo[(axis + 2) % 3] = -s;
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const c = [F.n[0] + su * F.u[0] + sv * F.v[0], F.n[1] + su * F.u[1] + sv * F.v[1], F.n[2] + su * F.u[2] + sv * F.v[2]];
      const pole = c[0] === c[1] && c[1] === c[2];
      const own = c[0] === solo[0] && c[1] === solo[1] && c[2] === solo[2];
      // Straight across the side from the lantern: the corner that differs from the lantern's along both of the side's axes.
      const across = c.filter((n, k) => n !== solo[k]).length === 2;
      if (!pole && !own) seats.push({ face, u: su * at, v: sv * at, rot: Math.atan2(-su, sv), reach, h: su * sv, kind: across ? 0 : 1 });
    }
  });
  return seats;
}
