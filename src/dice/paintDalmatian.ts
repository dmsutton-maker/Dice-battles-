import { cardWith, cover, dot3, fbm, HALF, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';

/**
 * DALMATIAN, a coin-shop die (14 Dec 2026; David: "Make another 10 dice
 * ... for the shop").
 *
 * A white coat with black spots, and it must not be the Cow. A cow has
 * a few big ragged patches; a Dalmatian has MANY spots, small and
 * roundish, no two alike, with a scatter of freckles between them. So:
 * about fifty spots over the die, each an oval of its own size and
 * lean with a slightly chewed edge, dealt the same number to every
 * side and free to hang over an edge (StickerSheet folds them, so each
 * comes out whole), and a second, finer scatter of freckles. Round
 * every sticker is the dog's collar, teal with silver studs: a red
 * collar would be the Red face.
 *
 * LIGHT IS PAINTED IN: the coat has soft gray shadows and short hairs,
 * each spot is a shade lighter where the coat's sheen crosses it, and
 * the skin shows gray just outside each spot, as it does on the dog.
 * Every color is 60 ΔLab or more from every face
 * (tests/shopDiceA.test.ts reads every hex written here).
 */

const COAT = rgb('#f6f4ee');
const COAT_LIT = rgb('#fffdf8');
const COAT_SHADE = rgb('#c9c4b8');
const SPOT = rgb('#16171c');
const SPOT_LIT = rgb('#4a4d58');
const COLLAR = rgb('#17818f');
const COLLAR_LIT = rgb('#5fc2cc');
const COLLAR_SHADE = rgb('#0f5f6b');
const STUD = rgb('#dfe3ea');

/** How many big spots and how many freckles each side is dealt. */
export const DALMATIAN_SPOTS = 8;
export const DALMATIAN_FRECKLES = 7;
/**
 * The deal of the spots and of the freckles. Sixty deals were measured (tests/continuity.test.ts's own measure):
 * with hard black on white, a deal whose spot rims happen to lie along an edge of the die scores up to 1.9 against
 * the limit of 2 though nothing is broken. This one scores 0.95.
 */
export const DALMATIAN_SEEDS: readonly [number, number] = [242, 89];
/** How big the spot on each of the eight corners is, in texels. */
export const DALMATIAN_CORNERS: readonly number[] = [6.4, 4.6, 5.2, 7.0, 4.9, 6.7, 5.8, 4.3];
/** The studs round the collar. */
const STUDS = 12;

/** A spot's half-length and half-width in texels, from its own hash: no two alike. */
export function dalmatianSpotSize(h: number): [number, number] {
  const long = 3.1 + h * 3.3;
  const fat = 0.66 + ((h * 7.31) % 1) * 0.3;
  return [long, long * fat];
}

export function makeDalmatianPainter(kit: PaintKit, seeds: readonly [number, number] = DALMATIAN_SEEDS): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  // A spot folded over a CORNER of the die loses the quarter that would lie beyond both edges, and that cut edge is
  // a seam (it measured 1.90 against a limit of 2). So no flat spot comes within its own reach of a corner, and the
  // corners get spots of their own instead: balls of black in space, whole on all three sides.
  const spots = new kit.StickerSheet(kit.scatterStickers(seeds[0], DALMATIAN_SPOTS, 9.2, 10.5, 3.5, 9.6));
  const freckles = new kit.StickerSheet(kit.scatterStickers(seeds[1], DALMATIAN_FRECKLES, 2.6, 5.5, 1.5, 3));
  const ring = { plate: COLLAR_SHADE, band: COLLAR, lit: COLLAR_LIT, shade: COLLAR_SHADE, width: 0.15 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The coat: white, with soft shadow where it rolls and short hairs lying one way.
    const roll = fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.3]);
    const hair = kit.cubeNoise([P[0] * 3 + P[1], P[1] * 0.8 + 7, P[2] * 3 - P[1]], 5) - 0.5;
    let px: Rgb = mix(COAT, COAT_SHADE, Math.max(0, -roll) * 0.75 + Math.max(0, -hair) * 0.22);
    px = mix(px, COAT_LIT, Math.max(0, roll) * 0.8);
    const chew = (kit.cubeNoise([P[0] * 2 + 3, P[1] * 2 + 17, P[2] * 2 + 9], 9) - 0.5) * 0.42;

    let ink = 0;
    let skin = 0;
    for (const hit of spots.hits(P)) {
      const [long, wide] = dalmatianSpotSize(hit.s.h);
      const r = Math.hypot(hit.lx / long, hit.ly / wide) + chew;
      // In texels from the spot's edge, near enough: the edge is ramped over a texel, never a hard step.
      const off = (r - 1) * wide;
      ink = Math.max(ink, smoothstep(0.55, -0.55, off));
      skin = Math.max(skin, smoothstep(2.4, 0, off));
    }
    // The corner spots: a ball round a point just inside each corner, no two the same size.
    const cx = P[0] > 0 ? 1 : -1;
    const cy = P[1] > 0 ? 1 : -1;
    const cz = P[2] > 0 ? 1 : -1;
    const big = DALMATIAN_CORNERS[(cx > 0 ? 1 : 0) + (cy > 0 ? 2 : 0) + (cz > 0 ? 4 : 0)];
    {
      const off = Math.hypot(P[0] - cx * (HALF - 1.5), (P[1] - cy * (HALF - 1.5)) * 1.12, P[2] - cz * (HALF - 1.5)) + chew * big - big;
      ink = Math.max(ink, smoothstep(0.55, -0.55, off));
      skin = Math.max(skin, smoothstep(2.4, 0, off));
    }
    for (const hit of freckles.hits(P)) {
      const size = 0.9 + hit.s.h * 1.1;
      const off = Math.hypot(hit.lx, hit.ly * 1.25) + chew * 1.5 - size;
      ink = Math.max(ink, smoothstep(0.5, -0.5, off) * (0.75 + hit.s.h * 0.25));
      skin = Math.max(skin, smoothstep(1.4, 0, off) * 0.6);
    }
    px = mix(px, COAT_SHADE, skin * 0.55);
    px = mix(px, mix(SPOT, SPOT_LIT, Math.max(0, roll) * 0.9 + Math.max(0, hair) * 0.35), ink);

    // The collar, and its studs.
    px = ringed(px, u, v, radius, ring);
    const d = Math.hypot(u, v);
    const mid = radius * 1.095;
    if (Math.abs(d - mid) < 2.5) {
      const way = Math.atan2(v, u);
      const step = (Math.PI * 2) / STUDS;
      const off = (way - Math.round(way / step) * step) * d;
      const stud = Math.hypot(off, d - mid);
      px = mix(px, COLLAR_SHADE, smoothstep(1.9, 1.1, Math.hypot(off - 0.4, d - mid + 0.4)) * 0.7);
      px = mix(px, mix(STUD, COAT_LIT, smoothstep(0.9, 0, Math.hypot(off + 0.35, d - mid - 0.35))), smoothstep(1.25, 0.65, stud));
    }
    return px;
  };
}

/** A bone's edge, in texels from it (negative inside): a bar with two knobs at each end, lying along x. */
function bone(x: number, y: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const bar = Math.max(ax - 9.5, ay - 2.5);
  const knob = Math.hypot(ax - 10.4, ay - 2.9) - 3.7;
  return Math.min(bar, knob);
}

/**
 * The shelf card: the dog's bone on its collar's own teal, tilted,
 * with a spot or two of the coat on it so it is this dog's bone.
 */
export function dalmatianCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    let px = mix(COLLAR, COLLAR_SHADE, smoothstep(-16, 20, x + y) * 0.75);
    px = mix(px, COLLAR_LIT, cover(oval(x + 8, y + 9, 9, 6), 5) * 0.35);
    // Turned a little, as a bone lies when it is dropped.
    const c = Math.cos(-0.42);
    const s = Math.sin(-0.42);
    const bx = x * c - y * s;
    const by = x * s + y * c;
    px = mix(px, COLLAR_SHADE, cover(bone(bx - 1.2, by - 1.8), 1.4) * 0.8);
    const edge = bone(bx, by);
    let white = mix(COAT_LIT, COAT_SHADE, smoothstep(-2.6, 0.4, edge) * 0.6 + smoothstep(-1, 3, by) * 0.3);
    white = mix(white, SPOT, Math.max(cover(oval(bx + 3.4, by + 0.4, 2.1, 1.5)), cover(oval(bx - 4.6, by - 0.7, 1.5, 1.2)), cover(oval(bx - 10.6, by + 2.6, 1.3, 1.5))));
    px = mix(px, white, cover(edge));
    return mix(under, px, inRoundel(x, y));
  });
}
