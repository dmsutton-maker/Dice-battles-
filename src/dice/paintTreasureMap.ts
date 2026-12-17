import { DIAGONAL, dot3, fbm, HALF, mix, rgb, ROUND_1, ROUND_2, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Rgb, Vec } from './shopPaintKit';

/**
 * TREASURE MAP, a coin-shop die (David, 14 Dec 2026: "Make another 10
 * dice and 4 arenas for the shop").
 *
 * THE DIE IS WRAPPED IN AN OLD MAP. Aged parchment, stained and foxed,
 * scorched brown along every edge of the die. One dotted trail runs
 * right round the die, across all six sides: it is where a tilted plane
 * through the middle of the die cuts the surface, pushed toward a corner
 * of each side so it passes between the sticker and that corner, and
 * drawn in dashes by how far round it is. Where it cuts the corner of
 * each side the trail runs through a big red X. In another
 * corner of every side is a compass rose, and in a third a pair of
 * mountains. About a third of the map is sea: a wash of dull teal
 * inside an inked coastline that wanders over the edges of the die. So
 * whichever sides show, there is land and sea, a trail, a compass
 * and an X.
 *
 * BRIGHT AND CLEAN since 17 Dec 2026 (David: "I don't like the treasure map dice", then picked the Bright Map
 * of four): fresh cream paper, only a faint scorch, heavier ink, and the sea
 * cut back to a few teal patches so the marks read at a glance.
 *
 * IT IS NOT THE SUPPORTER DIE, which is one gold compass on deep teal.
 * This is pale paper with brown ink, and the compass is one mark of four.
 *
 * LIGHT IS PAINTED IN, because a die is unlit: the parchment is mottled
 * light and dark and cockled, the ink sinks into it unevenly, and each
 * point of the compass is cut in a light half and a dark half.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. The X is a dark wine red, far
 * from the Red face; the sea is a dull teal; the paper is a tan that is
 * neither Yellow nor Orange. tests/shopDiceB.test.ts reads every hex
 * written here, and every texel painted.
 */

// Colors parsed once: a painter runs 4,096 times a side.
/** Parchment: itself (the shell), where it is bleached, a stain, and the scorch along an edge. */
const PAPER = rgb('#ecd8a4');
const PAPER_LIT = rgb('#f7ebc6');
const PAPER_STAIN = rgb('#d8bd82');
const SCORCH = rgb('#a47c46');
/** Brown ink, the wine red of the X, and the dull teal of the sea and the compass. */
const INK = rgb('#3a2312');
const X_RED = rgb('#8e1f2e');
const X_RED_LIT = rgb('#96243a');
const SEA = rgb('#4a8f9a');
const SEA_WASH = rgb('#b4d6cf');

/** How far the trail is pushed toward a corner of each side, how thick it is drawn, and how many dashes go round the die. */
export const MAP_TRAIL_PUSH = 7.2;
const TRAIL_WIDTH = 1.7;
export const MAP_DASHES = 30;
/** How high the slow field has to run for a place to be sea: about a sixth of the map. */
export const MAP_SEA_FROM = 0.2;
/** How far the trail runs from the middle of a side at its nearest, in texels. */
export const MAP_TRAIL_AT = (HALF + Math.sqrt(3) * MAP_TRAIL_PUSH) / Math.SQRT2;
/** How far in from a corner of a side its mark sits, along the diagonal from the side's middle, in texels. */
const CORNER_AT = 21.6;
/** How long an arm of the X is, and of the compass's long and short points, in texels. */
export const MAP_X = 5.2;
const ROSE_LONG = 10.4;
const ROSE_SHORT = 6;

/** How far a point is from the stroke from (ax, ay) to (bx, by). */
function stroke(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const ex = bx - ax;
  const ey = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
  return Math.hypot(x - ax - ex * t, y - ay - ey * t);
}

/**
 * The trail at a point: how far off it the point is, along the side it
 * is on, in texels, and how far round the die, 0..1. A function of the
 * point in space, so the trail crosses every edge unbroken.
 */
export function mapTrailAt(P: Vec): { off: number; round: number } {
  const turn = Math.atan2(dot3(P, ROUND_2), dot3(P, ROUND_1));
  // The plane, tipped toward one corner of each side in turn (three up, three down), with a waver so it looks drawn by hand.
  const want = -MAP_TRAIL_PUSH * Math.sin(3 * turn) + 0.9 * Math.sin(12 * turn + 1);
  // A plane tilted like this crosses a side at a slope of sqrt(2/3): that turns height off the plane into texels along the side.
  return { off: Math.abs(dot3(P, DIAGONAL) - want) / Math.sqrt(2 / 3), round: turn / (Math.PI * 2) + 0.5 };
}

/**
 * A compass rose `k` times life size at (lx, ly) from its middle, drawn
 * over `px`: a ring, four long points and four short, each cut in a
 * light half and a dark half.
 */
function rose(under: Rgb, lx: number, ly: number, k: number, soak: number): Rgb {
  let px = under;
  const r = Math.hypot(lx, ly);
  px = mix(px, INK, smoothstep(0.8 * k, 0.3 * k, Math.abs(r - 7 * k)) * 0.85 * soak);
  const point = (a: number, b: number, long: number, wide: number) => (1 - a / long) * wide - b;
  // Short points first, on the diagonals; the long ones lie over them.
  const dx = (lx + ly) * Math.SQRT1_2;
  const dy = (lx - ly) * Math.SQRT1_2;
  const short = point(Math.max(Math.abs(dx), Math.abs(dy)), Math.min(Math.abs(dx), Math.abs(dy)), ROSE_SHORT * k, 2.2 * k);
  if (short > -0.6) {
    const dark = dx * dy > 0 === Math.abs(dx) > Math.abs(dy);
    px = mix(px, dark ? SEA : PAPER_LIT, smoothstep(-0.1, 0.4, short));
    px = mix(px, INK, smoothstep(0.55, 0.1, Math.abs(short)) * 0.75);
  }
  const long = point(Math.max(Math.abs(lx), Math.abs(ly)), Math.min(Math.abs(lx), Math.abs(ly)), ROSE_LONG * k, 3.1 * k);
  if (long > -0.7) {
    const dark = lx * ly > 0 === Math.abs(lx) > Math.abs(ly);
    px = mix(px, dark ? INK : PAPER_LIT, smoothstep(-0.1, 0.4, long));
    px = mix(px, INK, smoothstep(0.6, 0.1, Math.abs(long)) * 0.85);
  }
  return px;
}

export interface MapMark { face: number; u: number; v: number; rot: number; reach: number; h: number; kind: number }
/** The marks: kind 0 the X, 1 the compass rose, 2 the mountains. */
export function mapMarks(frames: PaintKit['FACE_FRAMES']): MapMark[] {
  const out: MapMark[] = [];
  for (let face = 0; face < 6; face++) {
    const F = frames[face];
    const sign = F.n[0] + F.n[1] + F.n[2];
    // The corner of this side the trail cuts across, as a direction in the side's own frame.
    const cu = -sign * (F.u[0] + F.u[1] + F.u[2]);
    const cv = -sign * (F.v[0] + F.v[1] + F.v[2]);
    const at = CORNER_AT;
    // The X sits on the trail, in the corner the trail cuts across.
    out.push({ face, u: (cu * MAP_TRAIL_AT) / Math.SQRT2, v: (cv * MAP_TRAIL_AT) / Math.SQRT2, rot: 0.1, reach: MAP_X + 4, h: face / 6, kind: 0 });
    // A quarter turn on from the trail's corner, the compass; opposite it, the mountains; the last corner, the waves.
    out.push({ face, u: -cv * at, v: cu * at, rot: 0, reach: ROSE_LONG + 1, h: face / 6, kind: 1 });
    out.push({ face, u: -cu * at, v: -cv * at, rot: Math.atan2(cu, -cv), reach: 10, h: face / 6, kind: 2 });
  }
  return out;
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeTreasureMapPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const ring = kit.STICKER_FRACTION * SIZE;
  const marks = new kit.StickerSheet(mapMarks(kit.FACE_FRAMES));
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The parchment: bleached and stained in big soft patches, foxed in small ones, cockled.
    const age = fbm(kit.cubeNoise, [P[0] + 17, P[1] + 41, P[2] + 5], [36, 17, 8], [1, 0.6, 0.35]);
    const fox = kit.cubeNoise([P[0] + 70, P[1] + 20, P[2] + 90], 5);
    const cockle = Math.sin((P[0] * 0.8 + P[1] * 0.5 - P[2] * 0.7) * 0.33 + age * 4);
    let px = mix(PAPER, PAPER_LIT, smoothstep(0, 0.5, age) * 0.85 + Math.max(0, cockle) * 0.14);
    px = mix(px, PAPER_STAIN, smoothstep(-0.05, -0.55, age) * 0.8 + smoothstep(0.78, 0.95, fox) * 0.5 + Math.max(0, -cockle) * 0.1);
    // Scorched along every edge of the die, raggedly: darkest at the edge itself.
    const toEdge = HALF - Math.max(Math.abs(u), Math.abs(v));
    const ragged = 3 + kit.cubeNoise([P[0] + 8, P[1] + 8, P[2] + 8], 9) * 4;
    px = mix(px, SCORCH, smoothstep(ragged, 0, toEdge) * 0.22);

    // The sea: wherever a slow field in space runs high, a wash of teal with an inked coast, hatched on its seaward side.
    const land = fbm(kit.cubeNoise, [P[0] + 55, P[1] + 12, P[2] + 77], [44, 22], [1, 0.45]);
    const coast = land - MAP_SEA_FROM;
    if (coast > -0.03) {
      const ripple = Math.sin((P[0] + P[1] * 0.6 + P[2] * 1.3) * 1.1 + land * 30);
      let sea = mix(SEA_WASH, SEA, smoothstep(0.02, 0.2, coast) * 0.5 + (ripple > 0.75 ? 0.3 : 0));
      sea = mix(sea, PAPER_LIT, smoothstep(0.3, 0.8, age) * 0.25);
      px = mix(px, sea, smoothstep(0, 0.012, coast) * 0.92);
      px = mix(px, INK, smoothstep(0.016, 0.004, Math.abs(coast - 0.004)) * 0.85);
    }

    // The ink soaks in unevenly.
    const soak = 0.78 + 0.22 * kit.cubeNoise([P[0] + 30, P[1] + 60, P[2] + 10], 4);

    // The marks in the corners.
    let onX = 99;
    for (const { s, lx, ly } of marks.hits(P)) {
      if (s.kind === 0) {
        // The X: two fat strokes, a little uneven, with a paler streak down each as from a loaded brush.
        const a = stroke(lx, ly, -MAP_X, -MAP_X * 0.9, MAP_X, MAP_X);
        const b = stroke(lx, ly, -MAP_X * 0.95, MAP_X, MAP_X, -MAP_X * 0.85);
        const d = Math.min(a, b);
        onX = Math.hypot(lx, ly);
        px = mix(px, PAPER_STAIN, smoothstep(3.4, 1.8, d) * 0.35);
        const red = mix(X_RED, X_RED_LIT, smoothstep(0.9, 0.1, d) * 0.55);
        px = mix(px, red, smoothstep(2.3, 1.6, d) * (0.82 + 0.18 * soak));
      } else if (s.kind === 1) {
        px = rose(px, lx, ly, 1, soak);
      } else {
        // Mountains: two peaks side by side, as a mapmaker draws them: each a solid triangle, pale on one flank and inked on the other.
        for (let i = 0; i < 2; i++) {
          const cx = i === 0 ? -3.7 : 3.5;
          const top = i === 0 ? -5 : -2.4;
          const foot = 4.2;
          const half = i === 0 ? 4.4 : 3.7;
          const t = (ly - top) / (foot - top);
          const side = (lx - cx) / half;
          const inside = Math.min(t - Math.abs(side), 1 - t) * (foot - top) * 0.6;
          if (inside > -1.2) {
            px = mix(px, side > 0 ? INK : PAPER_LIT, smoothstep(-0.2, 0.5, inside) * (0.85 + 0.15 * soak));
            px = mix(px, INK, smoothstep(0.8, 0.2, Math.abs(inside)) * 0.9 * soak);
          }
        }
      }
    }

    // The trail: dashes all the way round the die, stopping short of an X.
    const trail = mapTrailAt(P);
    if (trail.off < TRAIL_WIDTH + 1) {
      const along = trail.round * MAP_DASHES;
      const dash = smoothstep(0.34, 0.26, Math.abs(along - Math.floor(along) - 0.5));
      px = mix(px, INK, smoothstep(TRAIL_WIDTH + 0.5, TRAIL_WIDTH - 0.4, trail.off) * dash * smoothstep(MAP_X + 2.2, MAP_X + 3.4, onX) * 0.95 * soak);
    }

    // LAST: round the sticker, a double ring in ink, as a mapmaker frames a title, on a clean round of paper.
    const d = Math.hypot(u, v);
    const edge = ring * 1.15;
    if (d < edge + 1.5) {
      px = mix(px, mix(PAPER, PAPER_LIT, 0.55 + age * 0.3), smoothstep(edge + 0.4, edge - 0.6, d) * 0.9);
      px = mix(px, INK, smoothstep(0.75, 0.25, Math.abs(d - edge)) * 0.9 * soak);
      px = mix(px, INK, smoothstep(0.5, 0.15, Math.abs(d - (edge - 2))) * 0.55 * soak);
      // In the middle, a big compass rose. The sticker covers it on the die; the shelf card, which has no sticker, shows it.
      if (d < ring * 0.9) px = rose(px, u, v, 1.75, soak);
    }
    return px;
  };
}
