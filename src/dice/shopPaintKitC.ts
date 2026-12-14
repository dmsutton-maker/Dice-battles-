import { fbm, HALF, smoothstep } from './shopPaintKit';
import type { PaintKit, Vec } from './shopPaintKit';

/**
 * What the five animal dice of the second shop round share (Flamingo,
 * Koala, Fox, Owl and Penguin: paintFlamingo.ts and its four
 * neighbors, 14 Dec 2026). The arithmetic, the ring and the shelf card
 * are shopPaintKit.ts's; this adds only where an animal SITS.
 *
 * A side has room for a picture in its four corners and nowhere else:
 * the color sticker takes the middle. A cube's eight corners can be
 * told apart as "odd" and "even" so that every edge joins one of each,
 * which gives every side two odd corners on one diagonal and two even
 * ones on the other. The Flamingo, the Koala and the Fox put the
 * animal in one kind of corner and what it lives among in the other,
 * so no side is without either and no two neighboring sides are the
 * same way round. The Owl and the Penguin have one animal to a side
 * instead, each in a corner of its own (soloSeats).
 *
 * Reviewed the day they were built. The first Koala and Fox were one
 * face to a side, crown to the corner, too wide for it: the ears were
 * folded round two edges and at phone size the animal was a blob. A
 * face is now seated chin to the corner (huddleSeats), where the room
 * beside a sticker is the shape of a face, and lies whole on its side.
 */

/** A place a flat drawing is stuck on the die: the shape patterns.ts's StickerSheet takes. */
export interface Seat { face: number; u: number; v: number; rot: number; reach: number; h: number; kind: number }

/** A corner of the cube, by the signs of its three coordinates, is odd when they multiply to -1. */
export function cornerIsOdd(sx: number, sy: number, sz: number): boolean {
  return sx * sy * sz < 0;
}

/** The corners of one kind on every side, as [side, sign along u, sign along v]. Twelve of them. */
export function cornersOf(frames: PaintKit['FACE_FRAMES'], odd: boolean): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let face = 0; face < 6; face++) {
    const F = frames[face];
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      if (cornerIsOdd(F.n[0] + su * F.u[0] + sv * F.v[0], F.n[1] + su * F.u[1] + sv * F.v[1], F.n[2] + su * F.u[2] + sv * F.v[2]) === odd) out.push([face, su, sv]);
    }
  }
  return out;
}

/**
 * A seat in each corner of one kind, `at` texels in from the middle of
 * its side along both axes, turned so the drawing's own "up" (+ly)
 * points at the corner. An animal drawn this way looks out from its
 * corner with its crown to it, so a die has no up and no down: it
 * rests on any side.
 */
export function cornerSeats(frames: PaintKit['FACE_FRAMES'], odd: boolean, at: number, reach: number): Seat[] {
  return cornersOf(frames, odd).map(([face, su, sv]) => ({ face, u: su * at, v: sv * at, rot: Math.atan2(-su, sv), reach, h: su * sv, kind: 0 }));
}

/**
 * The same seats turned the other way: the drawing's "up" points at
 * the MIDDLE of its side and its chin at the corner. A face is widest
 * at its ears and narrowest at its chin, and the room beside a sticker
 * is widest along the ring and comes to a point at the corner, so a
 * face seated this way lies whole and flat on its own side, ears
 * either side of the ring, with nothing folded over an edge. Three of
 * them round a corner sit chin to chin (the first Koala and Fox had
 * their crowns to the corner, and at phone size the ears were round
 * the edge and the face was a blob).
 */
export function huddleSeats(frames: PaintKit['FACE_FRAMES'], odd: boolean, at: number, reach: number): Seat[] {
  return cornersOf(frames, odd).map(([face, su, sv]) => ({ face, u: su * at, v: sv * at, rot: Math.atan2(-su, sv) + Math.PI, reach, h: su * sv, kind: 0 }));
}

/**
 * A seat beside each corner of one kind, for a tall thin thing that
 * stands ALONG an edge: `out` texels from the middle of the side toward
 * the edge it stands by, `along` texels toward the corner, its "up"
 * running up the edge to the corner. `h` is +1 or -1: multiply lx by
 * it and the edge is always on the drawing's right.
 */
export function edgeSeats(frames: PaintKit['FACE_FRAMES'], odd: boolean, out: number, along: number, reach: number): Seat[] {
  return cornersOf(frames, odd).map(([face, su, sv]) => ({ face, u: su * out, v: sv * along, rot: sv > 0 ? 0 : Math.PI, reach, h: su * sv, kind: 0 }));
}

/**
 * ONE seat on every side, each in a corner no other side's seat is in:
 * six seats in six of the eight corners, leaving out the two on the
 * line through (+,+,+) and (-,-,-), which are the "poles". For an
 * animal that should be alone at its corner of the die: three owls
 * round one corner were six eyes in a ring. Every side then has its
 * own animal in one corner, a pole in another, and two corners where
 * a neighbor's animal is just over the edge.
 */
export function soloSeats(frames: PaintKit['FACE_FRAMES'], at: number, reach: number): Seat[] {
  return frames.map((F, face) => {
    const axis = F.n.findIndex((n) => n !== 0);
    const s = F.n[axis];
    const corner = [0, 0, 0];
    corner[axis] = s;
    corner[(axis + 1) % 3] = s;
    corner[(axis + 2) % 3] = -s;
    const su = corner[0] * F.u[0] + corner[1] * F.u[1] + corner[2] * F.u[2];
    const sv = corner[0] * F.v[0] + corner[1] * F.v[1] + corner[2] * F.v[2];
    return { face, u: su * at, v: sv * at, rot: Math.atan2(-su, sv), reach, h: su * sv, kind: 0 };
  });
}

/** A seat on every side in its corner at a pole, turned crown to the corner like the rest. Three round each pole. */
export function poleSeats(frames: PaintKit['FACE_FRAMES'], at: number, reach: number): Seat[] {
  return frames.map((F, face) => {
    const s = F.n[0] + F.n[1] + F.n[2];
    const su = s * (F.u[0] + F.u[1] + F.u[2]);
    const sv = s * (F.v[0] + F.v[1] + F.v[2]);
    return { face, u: su * at, v: sv * at, rot: Math.atan2(-su, sv), reach, h: su * sv, kind: 0 };
  });
}

/** How far a point is from the nearer pole, (+,+,+) or (-,-,-), in texels. */
export function nearPole(P: Vec): number {
  const s = P[0] + P[1] + P[2] > 0 ? HALF : -HALF;
  return Math.hypot(P[0] - s, P[1] - s, P[2] - s);
}

/** How far a point is from the nearest corner of one kind, and which way that corner lies. */
export function nearCorner(P: Vec): { d: number; odd: boolean } {
  const sx = P[0] > 0 ? 1 : -1;
  const sy = P[1] > 0 ? 1 : -1;
  const sz = P[2] > 0 ? 1 : -1;
  return { d: Math.hypot(P[0] - sx * HALF, P[1] - sy * HALF, P[2] - sz * HALF), odd: cornerIsOdd(sx, sy, sz) };
}

/** Fur: a slow roll of light and shade, and short hairs. Both centered on zero, both seamless. */
export function fur(kit: PaintKit, P: Vec, fine = 3): { roll: number; hair: number } {
  return {
    roll: fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.3]),
    hair: kit.cubeNoise([P[0] * fine + 1, P[1] * fine + 4, P[2] * fine + 8], 4) - 0.5,
  };
}

/** How far a point is from a line between two points. */
export function seg(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

/**
 * A leaf from (ox, oy), `len` long and `wide` at its widest, pointing
 * `turn` radians round from straight down (-y): its edge in texels
 * (negative inside), how far across its midrib a point is, and how far
 * along it, 0..1.
 */
export function blade(x: number, y: number, ox: number, oy: number, turn: number, len: number, wide: number, belly = 0.75): { edge: number; across: number; t: number } {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const dx = x - ox;
  const dy = y - oy;
  const along = dx * s - dy * c;
  const across = dx * c + dy * s;
  const t = along / len;
  if (t < -0.05 || t > 1.05) return { edge: 99, across, t };
  const w = wide * Math.sin(Math.PI * Math.pow(Math.max(0, Math.min(1, t)), belly));
  return { edge: Math.abs(across) - w, across, t };
}

/** 1 inside a shape and 0 outside, from its edge distance, ramped over a texel that grows with the drawing's scale. */
export const within = (edge: number, scale = 1): number => smoothstep(0.5 / scale, -0.5 / scale, edge);
