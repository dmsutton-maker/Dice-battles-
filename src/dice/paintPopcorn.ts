import { dot3, fbm, HALF, hash3, mix, rgb, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Rgb, Vec } from './shopPaintKit';

/**
 * POPCORN, a coin-shop die (David, 14 Dec 2026: "Make another 10 dice
 * and 4 arenas for the shop").
 *
 * THE DIE IS A BOX OF POPCORN. Four sides are the box: broad stripes
 * of cherry and cream card, three cherry to a side, cream on every
 * upright edge so a stripe never has to turn a corner, and a band of
 * plain cherry round the foot. The open end is heaped with popcorn, and
 * the heap spills over all four of its edges and a third of the way
 * down the stripes in whole kernels, with a few loose kernels stuck
 * lower down. The shut end is the bottom of the box: the same stripes
 * carried straight across it inside the cherry band, with its own
 * loose kernels, so no side is bare.
 *
 * A kernel is a ball round a seed scattered in SPACE (shopPaintKit.ts,
 * SeedField), so a kernel on an edge is one kernel on both sides of
 * it, and whether a seed is popcorn at all depends only on where the
 * seed is: the heap's ragged edge is made of whole kernels.
 *
 * LIGHT IS PAINTED IN, because a die is unlit: each kernel is white
 * where the light catches it, butter in its hollows and brown in the
 * gaps between kernels, and the heap throws a shadow down the box.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. A popcorn box is red and the
 * popcorn is yellow, two of the six faces. So the stripes are a dark
 * cherry and the butter is a pale cream-gold that never goes to a full
 * yellow. tests/shopDiceB.test.ts reads every hex written here, and
 * every texel painted.
 */

// Colors parsed once: a painter runs 4,096 times a side.
/**
 * A look for the die. The box: its cream card (CARD, which the shell shares) and
 * its stripe (CHERRY, whatever color the stripe is), each with its shade. Popcorn:
 * where the light catches it, its body, the butter in its hollows, and the gap
 * between two kernels. SHADOW is what the heap throws on the box.
 */
interface Palette { CARD: Rgb; CARD_SHADE: Rgb; CHERRY: Rgb; CHERRY_LIT: Rgb; CHERRY_SHADE: Rgb; POP_LIT: Rgb; POP: Rgb; POP_BUTTER: Rgb; POP_GAP: Rgb; SHADOW: Rgb }
const look = (o: Record<keyof Palette, string>): Palette =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rgb(v)])) as unknown as Palette;
const PALETTES = {
  butter: look({ CARD: '#fbf1dc', CARD_SHADE: '#cdb892', CHERRY: '#8a1c2e', CHERRY_LIT: '#9c2a3e', CHERRY_SHADE: '#571220',
    POP_LIT: '#fff3b8', POP: '#f3c850', POP_BUTTER: '#e0a21c', POP_GAP: '#7a4c12', SHADOW: '#3d1a14' }),
  cinema: look({ CARD: '#fbf1dc', CARD_SHADE: '#cdb892', CHERRY: '#1c3f4a', CHERRY_LIT: '#2a5663', CHERRY_SHADE: '#0f2830',
    POP_LIT: '#fff3b8', POP: '#f3c850', POP_BUTTER: '#e0a21c', POP_GAP: '#7a4c12', SHADOW: '#1c1a14' }),
  bucket: look({ CARD: '#f3dc8e', CARD_SHADE: '#c4a45a', CHERRY: '#7a2a8a', CHERRY_LIT: '#8e3aa0', CHERRY_SHADE: '#4a1656',
    POP_LIT: '#fff3b8', POP: '#f3c850', POP_BUTTER: '#e0a21c', POP_GAP: '#7a4c12', SHADOW: '#2e1a2a' }),
};
export type PopcornLook = keyof typeof PALETTES;

/** Cherry stripes on each side of the box. Odd, so cream lies on every upright edge. */
export const POPCORN_STRIPES = 3;
/** One kernel to this many texels of space, and how big a kernel is. */
const KERNEL_CELL = 9.2;
export const POPCORN_KERNEL = 6.8;
/** How far the kernels are pushed out of their rows, in texels. */
const WARP = 6.5;
/** How far the heap comes down a side at its least and at its most, in texels. */
export const POPCORN_SPILL: readonly [number, number] = [11, 21];
/** How far up from the foot of the box its band of plain cherry comes, in texels. */
export const POPCORN_FOOT = 5.5;

/** How far the round label under a sticker reaches, in sticker radii. */
export const POPCORN_LABEL = 1.2;
/** How far down from an end the heap reaches at a place round the box, in texels. */
function spillAt(kit: PaintKit, x: number, z: number): number {
  const n = kit.cubeNoise([x + 40, 9, z + 70], 15);
  return POPCORN_SPILL[0] + (POPCORN_SPILL[1] - POPCORN_SPILL[0]) * smoothstep(0.2, 0.8, n);
}

/**
 * The shell's painter, built once by patterns.ts from its own tools.
 * Also handed out: `inHeap`, which says whether a point is popcorn, for the test.
 */
export function makePopcornPainter(kit: PaintKit, which: PopcornLook = 'butter'): ((x: number, y: number) => Rgb) & { inHeap(P: Vec): boolean } {
  const { CARD, CARD_SHADE, CHERRY, CHERRY_LIT, CHERRY_SHADE, POP_LIT, POP, POP_BUTTER, POP_GAP, SHADOW } = PALETTES[which];
  const ring = kit.STICKER_FRACTION * SIZE;
  const loose = new kit.StickerSheet(kit.scatterStickers(977, 3, 6.5, 14, 2.5, 8));
  // A seed is a kernel of the heap when it lies near enough to an end of the box.
  const heaped = (x: number, y: number, z: number) => y > HALF - spillAt(kit, x, z);
  const kernels = new SeedField(KERNEL_CELL, 0.85, heaped);
  const lumps = new SeedField(4.2, 0.9);
  // Seeds on a lattice pop into rows of square kernels. So the place asked after is pushed about by a slow noise
  // first, a function of the point in space like everything else, which squeezes and swells the kernels unevenly.
  const pushed = (P: Vec): Vec => [
    P[0] + (kit.cubeNoise([P[0] + 300, P[1], P[2]], 10) - 0.5) * WARP,
    P[1] + (kit.cubeNoise([P[0], P[1] + 300, P[2]], 10) - 0.5) * WARP,
    P[2] + (kit.cubeNoise([P[0], P[1], P[2] + 300], 10) - 0.5) * WARP,
  ];
  const inHeap = (P: Vec) => kernels.nearest(pushed(P)).d1 < POPCORN_KERNEL;

  /** One kernel's color at a point `d` from its middle of `r`, lit by `light` (-1..1), `h` its own number. */
  const kernel = (d: number, r: number, light: number, lobes: number, h: number): Rgb => {
    let c = mix(POP, POP_BUTTER, smoothstep(0.5, 1, d / r) * 0.75 + (h > 0.6 ? 0.18 : 0));
    c = mix(c, POP_BUTTER, smoothstep(0.55, 0.2, lobes) * 0.5);
    c = mix(c, POP_LIT, smoothstep(-0.15, 0.6, light) * (0.55 + 0.45 * smoothstep(0.4, 0.8, lobes)));
    return mix(c, POP_GAP, smoothstep(0.25, 1, -light) * 0.3);
  };

  const paint = (x: number, y: number): Rgb => {
    const P = kit.sheetToCube(x, y);
    const face = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[face];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const end = face === 2;
    const grain = fbm(kit.cubeNoise, [P[0] + 3, P[1] + 31, P[2] + 17], [28, 12, 5], [1, 0.6, 0.3]);

    let px: Rgb;
    if (end) {
      // Under the heap: the dark between the kernels.
      px = mix(POP_GAP, SHADOW, 0.35 + grain * 0.2);
    } else {
      // The box. Stripes run along the box, so they are measured round it.
      const along = Math.abs(F.n[0]) > 0.5 ? P[2] : P[0];
      // The band round the foot: up each side, and round the rim of the bottom, so it turns the bottom edges as one band.
      const foot = face === 3 ? Math.max(Math.abs(P[0]), Math.abs(P[2])) - (HALF - POPCORN_FOOT) : -HALF + POPCORN_FOOT - P[1];
      const wave = Math.cos((along / SIZE) * Math.PI * 2 * POPCORN_STRIPES);
      const cherryShare = smoothstep(-0.07, 0.07, wave);
      // Card is a little rounded over each stripe and a little worn.
      const round = Math.abs(wave);
      let cream = mix(CARD, CARD_SHADE, (1 - round) * 0.3 + Math.max(0, -grain) * 0.35);
      let cherry = mix(CHERRY, CHERRY_SHADE, (1 - round) * 0.45 + Math.max(0, -grain) * 0.4);
      cherry = mix(cherry, CHERRY_LIT, smoothstep(0.55, 1, round) * 0.6 + Math.max(0, grain) * 0.3);
      // The box bends round its upright edges: a touch of shade there.
      cream = mix(cream, CARD_SHADE, smoothstep(26, 32, Math.abs(along)) * 0.4);
      px = mix(cream, cherry, cherryShare);
      // The band is plain cherry, shaded by the card's own wear alone, so it is one band on both sides of a bottom edge.
      let band = mix(CHERRY, CHERRY_SHADE, 0.2 + Math.max(0, -grain) * 0.4);
      band = mix(band, CHERRY_LIT, Math.max(0, grain) * 0.3);
      px = mix(px, band, smoothstep(-0.4, 0.4, foot));
      // A line of cream piping above the band.
      px = mix(px, CARD, smoothstep(0.7, 0.2, Math.abs(foot + 2.3)) * 0.9);
      // A crease of shadow where the two colors meet, as on printed card.
      px = mix(px, CHERRY_SHADE, smoothstep(0.16, 0, Math.abs(wave)) * smoothstep(0, -1, foot) * 0.25);

      // Loose kernels lower down the box: three lobes each, with a shadow.
      for (const { s, lx, ly } of loose.hits(P)) {
        let best = Infinity;
        let bx = 0;
        let by = 0;
        let shade = Infinity;
        for (let i = 0; i < 3; i++) {
          const a = s.h * 6 + i * 2.1;
          const ox = Math.cos(a) * 2.1;
          const oy = Math.sin(a) * 2.1;
          const r = 3 - i * 0.35;
          const d = Math.hypot(lx - ox, ly - oy) / r;
          if (d < best) {
            best = d;
            bx = (lx - ox) / r;
            by = (ly - oy) / r;
          }
          shade = Math.min(shade, Math.hypot(lx - ox - 0.9, ly - oy - 1.2) / r);
        }
        // The sticker's own frame is turned; turn the light with it so every kernel is lit from the same side.
        const c = Math.cos(s.rot);
        const n = Math.sin(s.rot);
        const light = ((by * c + bx * n) - (bx * c - by * n)) * 0.7;
        px = mix(px, SHADOW, smoothstep(1.25, 0.8, shade) * 0.45);
        if (best < 1.1) px = mix(px, kernel(best * 3, 3, light, 0.7, s.h), smoothstep(1.08, 0.9, best));
      }
    }

    // The heap: whole kernels round seeds in space.
    const Q = pushed(P);
    const seed = kernels.nearest(Q);
    if (seed.d1 < POPCORN_KERNEL + 3 && !end) {
      // Its shadow on the box, a little way past its edge.
      px = mix(px, SHADOW, smoothstep(POPCORN_KERNEL + 3, POPCORN_KERNEL, seed.d1) * 0.5);
    }
    if (seed.d1 < POPCORN_KERNEL) {
      // Where the point is from the kernel's seed, in space and along this side.
      const dx = Q[0] - seed.x;
      const dy = Q[1] - seed.y;
      const dz = Q[2] - seed.z;
      const du = dx * F.u[0] + dy * F.u[1] + dz * F.u[2];
      const dv = dx * F.v[0] + dy * F.v[1] + dz * F.v[2];
      // One light for the whole heap, from a fixed way in space, so a kernel on an edge is lit as one kernel.
      const light = (dy * 0.62 - dx * 0.55 + dz * 0.55) / POPCORN_KERNEL;
      // A kernel is not a ball: smaller lumps on it, from a finer scatter of seeds.
      const h = seed.h;
      const d1 = seed.d1;
      const gap = seed.d2 - seed.d1;
      const lump = lumps.nearest(P);
      const lobes = 1 - lump.d1 / 3.4;
      let pop = kernel(d1, POPCORN_KERNEL, light, lobes, h);
      // Between two kernels, the dark gap; a few have a fleck of brown hull.
      pop = mix(pop, POP_GAP, smoothstep(1.5, 0.1, gap) * 0.75);
      if (h < 0.22) pop = mix(pop, POP_GAP, smoothstep(1.7, 0.9, Math.hypot(du - 1.2, dv + 0.8)) * 0.7);
      px = mix(px, pop, smoothstep(POPCORN_KERNEL, POPCORN_KERNEL - 0.9, d1));
    }

    // LAST: round the sticker. On the box, the round label every popcorn box has: cream, ringed in cherry,
    // with three kernels in the middle (the sticker covers them on the die; the shelf card shows them).
    const d = Math.hypot(u, v);
    if (!end) {
      // The label is wide enough that a clear band of cream, two texels and more, lies between the sticker and
      // the label's cherry line: at 1.13 the line all but touched the sticker, and the Red sticker with it.
      const edge = ring * POPCORN_LABEL;
      if (d < edge + 2) {
        px = mix(px, SHADOW, smoothstep(edge + 2, edge, d) * 0.4);
        let label = mix(CARD, CARD_SHADE, smoothstep(ring * 0.5, edge, d) * 0.35 + Math.max(0, -grain) * 0.2);
        label = mix(label, CHERRY, smoothstep(edge - 1.7, edge - 1.1, d) * smoothstep(edge + 0.2, edge - 0.5, d));
        for (let i = 0; i < 3; i++) {
          const a = 0.6 + i * 2.1;
          const kx = u - Math.cos(a) * 4.6;
          const ky = v - Math.sin(a) * 4.6;
          const kd = Math.hypot(kx, ky);
          label = mix(label, CARD_SHADE, smoothstep(7.4, 5.4, Math.hypot(kx - 0.9, ky + 1.2)) * 0.6);
          if (kd < 6) label = mix(label, kernel(kd, 5.6, (ky - kx) / 6, 0.5 + 0.4 * hash3(i, 2, 5), i * 0.4), smoothstep(5.8, 5, kd));
        }
        px = mix(px, label, smoothstep(edge + 0.5, edge - 0.5, d));
      }
    } else if (d < ring * 1.14) {
      // On the heap, a ring of shadow: the hollow the sticker sits in.
      px = mix(px, SHADOW, smoothstep(ring * 1.14, ring * 1.03, d) * smoothstep(ring * 0.9, ring * 1.0, d) * 0.6);
    }
    return px;
  };
  return Object.assign(paint, { inHeap });
}
