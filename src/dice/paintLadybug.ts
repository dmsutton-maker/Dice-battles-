import { cardWith, cover, dot3, fbm, HALF, inRoundel, mix, oval, rgb, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, RingPaint, Rgb } from './shopPaintKit';

/**
 * LADYBUG, a coin-shop dice (14 Dec 2026; David: "Make another 10 dice
 * ... for the shop"), repainted on 15 Dec 2026. The first one WAS a
 * ladybug, a red shell wrapped round the cube with its head on one
 * corner; David found those drawings "Too flat and cartoony", looked
 * at four sketches for this one and chose "on a leaf option". Then, of
 * the first leaf: "make the ladybug dice look higher quality".
 *
 * THE DICE IS A LEAF WITH LADYBUGS WALKING ON IT. Every side is a
 * glossy green leaf, lit from its upper left with a soft sheen there
 * and falling to deep green at its lower right, a pale midrib and faint
 * side veins, and a gentle shade rolling into every edge of the dice.
 * On it sit clear beads of dew and one or two shiny ladybugs: a domed
 * scarlet shell with one soft glint, a dark seam, five round black
 * spots, a black head with two cream patches, and a soft shadow under
 * each so it sits ON the leaf.
 *
 * FEW, BIG AND CLEAN. A side is 64 texels across. The first leaf drew
 * up to four ladybugs a side with legs and feelers a texel thick, and
 * on the table that was noise: spikes, specks, jagged outlines. Every
 * shape here is drawn from its distance to an edge, so its outline is
 * shared between the texels it crosses; nothing is thinner than a
 * texel and a half; and a ladybug is as big as the room beside the
 * sticker lets it be, which is about 13 texels of shell.
 *
 * EVERY SIDE IS LAID OUT ITSELF (David, of the Fireworks: "make sure
 * not every side is the same"): one or two ladybugs, in their own
 * corners, heading their own ways, among their own dew, and the midrib
 * runs a different way on each. See LADYBUG_SIDES. Nothing is random at
 * paint time.
 *
 * WHOLE AND FLAT. A picture folded over an edge or round a corner is a
 * blob on a phone, so each ladybug and each drop lies whole on its own
 * side, in the room beside the sticker, clear of the ring. What turns
 * the edges is the shade: at an edge the paint is a function of the
 * point in space alone, so both sides of every edge are the same green.
 *
 * THE GREEN. The Green face is a cool, bright emerald; the leaf is an
 * olive green, yellower everywhere and mostly darker, 28 ΔLab or more
 * from it at EVERY texel, and the sticker sits in a pale ring with a
 * deep shadow round it. THE RED. The shells are the pure scarlet the
 * first Ladybug was, never the Red face's muted crimson, and getting
 * from that scarlet to anything else without passing the crimson took
 * three rules: the lit red is an ORANGE scarlet and the glint a warm
 * cream (a scarlet thinned with a cool white or a pink is the crimson,
 * lighter); the black that meets the red has only red in it (a gray or
 * a green over scarlet is the crimson, duller); and the lit red and the
 * deep red are never mixed with each other. No shell comes within two
 * texels of a sticker, and red is a small part of any side.
 * tests/shopDiceA.test.ts reads every hex written here and measures
 * every texel painted.
 */

const LEAF_LIT = rgb('#b4d04c');
const LEAF = rgb('#6c9c2a');
const LEAF_DEEP = rgb('#2f5e1a');
const LEAF_EDGE = rgb('#1f4815');
const SHEEN = rgb('#cfe27a');
const VEIN = rgb('#d3e486');
const RED = rgb('#fa0500');
const RED_LIT = rgb('#ff5a1e');
const RED_DEEP = rgb('#a80000');
const GLINT = rgb('#fff0c8');
const WHITE = rgb('#fffdf8');
const INK = rgb('#141210');
const INK_LIT = rgb('#4a4d58');
const CREAM = rgb('#f4ead0');
/** The black where it MEETS the red: a black with only red in it, so a texel half of each is a dark scarlet and never a dull one. */
const INK_RED = rgb('#1a0400');
const DEW = rgb('#eef8dc');
const RING = rgb('#f1eed6');
const RING_LIT = rgb('#fffef0');

/** How wide the pale ring round a sticker is, in sticker radii: a little over two texels. */
export const LADYBUG_RING = 0.11;
/** Where the light comes from, in a side's own frame: its upper left. */
const LIGHT: readonly [number, number] = [-Math.SQRT1_2, Math.SQRT1_2];

/** A ladybug on a side: its middle in the side's texels from the side's middle, the way it is heading (radians from +u), its size. */
export interface LadybugSeat { u: number; v: number; heading: number; scale: number }
/** A drop of dew: its middle and its radius, in texels. */
export interface DewDrop { u: number; v: number; r: number }
/** One side: where the midrib runs from and to (it may start and end off the side), how far it bows, how far apart the side veins are. */
export interface LadybugSide {
  rib: readonly [number, number, number, number];
  bow: number;
  every: number;
  bugs: readonly LadybugSeat[];
  dew: readonly DewDrop[];
}

const D = Math.PI / 180;
/**
 * The six sides, in three.js face order (+X, -X, +Y, -Y, +Z, -Z).
 * One or two ladybugs each, nine in all, every one heading its own way,
 * and no two sides alike in number, place, dew or the lie of the veins.
 * A ladybug lies along the diagonal of its corner, the longest room
 * there is beside the sticker, and is as big as that room lets it be.
 */
export const LADYBUG_SIDES: readonly LadybugSide[] = [
  // +X: ONE ladybug, walking out along the midrib toward the corner, a big drop and a small one.
  {
    rib: [-34, 34, 34, -34], bow: 0, every: 9.5,
    bugs: [{ u: 23.2, v: -23.2, heading: -45 * D, scale: 0.86 }],
    dew: [{ u: 24.4, v: 24.4, r: 4.4 }, { u: -25.4, v: -25.4, r: 2.6 }],
  },
  // -X: TWO, one in each left corner, the upper walking in toward the sticker and the lower out to its corner, and a drop.
  {
    rib: [-36, -10, 36, 22], bow: 5, every: 8,
    bugs: [
      { u: -23.6, v: 23.2, heading: 305 * D, scale: 0.83 },
      { u: -22.8, v: -23.8, heading: 215 * D, scale: 0.86 },
    ],
    dew: [{ u: 24.6, v: 24.6, r: 3.8 }],
  },
  // +Y, the top: one ladybug in the lower left, heading in along the sticker, among a scatter of dew.
  {
    rib: [34, 34, -34, -34], bow: -3, every: 10.5,
    bugs: [{ u: -22.6, v: -23.8, heading: 20 * D, scale: 0.85 }],
    dew: [{ u: -24.4, v: 24.4, r: 4.2 }, { u: -27, v: 15.6, r: 2.0 }, { u: 24.6, v: 24.6, r: 3.6 }, { u: 24.8, v: -24.8, r: 3.0 }],
  },
  // -Y, the bottom: TWO in opposite corners, both heading up and to the right, and no dew.
  {
    rib: [-8, -36, 14, 36], bow: -4, every: 7.5,
    bugs: [
      { u: 23, v: 23.4, heading: 40 * D, scale: 0.86 },
      { u: -23.6, v: -23.2, heading: 50 * D, scale: 0.83 },
    ],
    dew: [],
  },
  // +Z, the front and the shelf card's side: TWO, in the upper left and the lower right, and two drops.
  {
    rib: [-34, -34, 34, 34], bow: 4, every: 9,
    bugs: [
      { u: -22.8, v: 23.8, heading: 145 * D, scale: 0.86 },
      { u: 24.4, v: -22, heading: 290 * D, scale: 0.89 },
    ],
    dew: [{ u: 24.6, v: 24.6, r: 3.6 }, { u: -25.2, v: -25.2, r: 2.8 }],
  },
  // -Z: ONE in the upper left, walking out of its corner along the top, a big drop below it and two small ones run along the bottom edge.
  {
    rib: [-36, -30, 36, -4], bow: -6, every: 8.5,
    bugs: [{ u: -24, v: 22.6, heading: 120 * D, scale: 0.86 }],
    dew: [{ u: -24.4, v: -24.4, r: 4.2 }, { u: -2, v: -27.8, r: 2.5 }, { u: 10, v: -27.8, r: 2.1 }],
  },
];

/** A ladybug at its drawn size 1: the shell and the head, as edges in ITS units (negative inside). x across, y toward the head. */
const SHELL: readonly [number, number, number] = [-1.4, 7.6, 8.4];
const HEAD: readonly [number, number, number] = [7.0, 4.7, 3.2];
/** Five round black spots: one on the seam near the head, two a side. */
const SPOTS: readonly (readonly [number, number, number])[] = [[0, 4.6, 1.6], [4.0, 1.4, 1.95], [3.4, -4.7, 1.8]];
function bugEdges(x: number, y: number): { shell: number; head: number } {
  return { shell: oval(x, y - SHELL[0], SHELL[1], SHELL[2]), head: oval(x, y - HEAD[0], HEAD[1], HEAD[2]) };
}

/** Whether any part of a ladybug of a size covers a point of its own frame, in texels: shell or head. */
export function ladybugCovers(lx: number, ly: number, scale: number): boolean {
  const e = bugEdges(lx / scale, ly / scale);
  return e.shell < 0 || e.head < 0;
}
/** Whether a ladybug's SHELL, the red of it, covers a point of its own frame. */
export function ladybugShell(lx: number, ly: number, scale: number): boolean {
  return bugEdges(lx / scale, ly / scale).shell < 0;
}

/**
 * A ladybug painted over what is there. `lx, ly` in texels in its own
 * frame, +ly toward its head; `gx, gy` the light's direction in that
 * frame; `ground` the color its shadow is.
 */
function paintBug(px: Rgb, lx: number, ly: number, k: number, gx: number, gy: number, ground: Rgb): Rgb {
  const x = lx / k;
  const y = ly / k;
  if (Math.abs(x) > 13 || y > 14 || y < -14) return px;
  const ax = Math.abs(x);
  const e = bugEdges(x, y);
  // Its shadow, thrown away from the light and soft at its rim: this is what lifts it off the leaf.
  const sx = x + (gx * 2.0) / k;
  const sy = y + (gy * 2.0) / k;
  const shade = Math.min(oval(sx, sy - SHELL[0], SHELL[1], SHELL[2]), oval(sx, sy - HEAD[0], HEAD[1], HEAD[2])) * k;
  let out = mix(px, ground, smoothstep(2.6, -1.4, shade) * 0.8);
  // The head: black, a soft sheen toward the light, a cream patch each side.
  const hx = x / HEAD[1];
  const hy = (y - HEAD[0]) / HEAD[2];
  // (The sheen keeps to the front of the head, away from the shell: gray against red is a dull red, and a dull
  // red is the Red face's own crimson.)
  let head = mix(INK, INK_LIT, smoothstep(0.1, 0.9, hx * gx + hy * gy + 0.35) * 0.4 * smoothstep(1.2, 2.6, e.shell * k));
  // (Soft and dim at the dice's own size, where a crisp white patch is one harsh speck; clear on the big card.)
  head = mix(head, CREAM, cover((Math.hypot((ax - 2.7) / 1.3, (y - 8.0) / 1.1) - 1) * 1.15 * k, 0.7) * (0.5 + 0.4 * smoothstep(1, 1.5, k)));
  out = mix(out, head, cover(e.head * k));
  // The shell: a dome. ONE measure of light, so the lit red and the deep red are never mixed with each other.
  const nx = x / SHELL[1];
  const ny = (y - SHELL[0]) / SHELL[2];
  const r = Math.hypot(nx, ny);
  if (r < 1.2) {
    const up = Math.sqrt(Math.max(0, 1 - r * r));
    const light = (nx * gx + ny * gy) * 0.6 + up * 0.55;
    const lit = smoothstep(0.42, 1.0, light);
    let shell = light > 0.42 ? mix(RED, RED_LIT, lit * 0.85) : mix(RED, RED_DEEP, smoothstep(0.42, -0.45, light) * 0.9);
    // The rim, rolled under, on the side away from the light only.
    shell = mix(shell, RED_DEEP, smoothstep(0.72, 1.02, r) * 0.55 * (1 - smoothstep(0.1, 0.45, light)));
    // Five round black spots, one on the seam, and the seam between the wing cases.
    let spot = Infinity;
    for (const [sxp, syp, sr] of SPOTS) spot = Math.min(spot, (Math.hypot(ax - sxp, y - syp) - sr) * k);
    spot = Math.min(spot, ax * k - 0.3);
    // Within a texel of any black (a spot, the seam, the lip) the lit red goes back to the pure scarlet: an ORANGE
    // red darkened is a dull red on its way to black, and a dull red is the crimson.
    shell = mix(shell, RED, Math.max(smoothstep(1.4, 0.2, spot), smoothstep(-1.4, -0.2, e.shell * k)) * lit);
    // The black is a black with only red in it where it meets the red, and gray only in a spot's own middle.
    shell = mix(shell, mix(INK_RED, INK_LIT, lit * 0.6 * smoothstep(-0.6, -1.3, spot)), cover(spot, 0.5));
    // The wet glint, over spots and seam alike, as the gloss is: ONE soft oval, the red going to its orange-lit
    // self, then to a warm cream with a white heart. Never pink: a scarlet thinned with a cool white passes the
    // Red face on its way.
    const ox = nx - gx * 0.42;
    const oy = ny - gy * 0.42;
    const g = Math.hypot((ox * gx + oy * gy) * 1.5, ox * gy - oy * gx);
    shell = mix(shell, RED_LIT, smoothstep(0.62, 0.32, g) * 0.8);
    shell = mix(shell, GLINT, smoothstep(0.36, 0.12, g) * 0.9);
    shell = mix(shell, WHITE, smoothstep(0.16, 0.04, g) * 0.8);
    // Where the shell meets the leaf there is a hair of black, the dark under its lip: red thinned with green
    // at its very edge was the other way to the Red face.
    out = mix(out, INK_RED, smoothstep(1.2, 0.1, e.shell * k) * 0.9);
    out = mix(out, shell, cover(e.shell * k));
  }
  return out;
}

/** One ladybug of a size painted over a color, heading up its own +ly, lit from its own upper left: for the tests, which look at its shadow on a plain ground. */
export function ladybugOn(under: Rgb, lx: number, ly: number, scale: number): Rgb {
  return paintBug(under, lx, ly, scale, LIGHT[0], LIGHT[1], mix(LEAF_EDGE, LEAF_DEEP, 0.3));
}

/**
 * A bead of dew painted over what is there. Clear: the leaf shows
 * through it, a little brighter. Its rim darkens, most on the side
 * toward the light, the light comes out again as a bright crescent on
 * the far side, a white spark sits up toward the light, and a soft
 * shadow falls beyond it.
 */
function paintDew(px: Rgb, dx: number, dy: number, r: number, ground: Rgb): Rgb {
  const d = Math.hypot(dx, dy);
  if (d > r + 3.5) return px;
  const [gx, gy] = LIGHT;
  let out = mix(px, ground, smoothstep(1.8, -1.2, Math.hypot(dx + gx * 1.3, dy + gy * 1.3) - r) * 0.5);
  const q = d / r;
  const t = (dx * gx + dy * gy) / r;
  let drop = mix(px, LEAF_LIT, 0.25);
  drop = mix(drop, ground, smoothstep(0.5, 1.0, q) * (0.25 + 0.4 * smoothstep(-0.3, 0.8, t)));
  drop = mix(drop, DEW, smoothstep(0.1, -0.75, t) * smoothstep(0.35, 0.8, q) * smoothstep(1.05, 0.8, q) * 0.75);
  const spark = Math.max(0.85, r * 0.3);
  drop = mix(drop, WHITE, smoothstep(spark, spark * 0.25, Math.hypot(dx - gx * r * 0.42, dy - gy * r * 0.42)) * 0.95);
  return mix(out, drop, cover(d - r));
}

/** How much of a vein, 0..1, lies on a point of a side, and how far the point is across the midrib (signed). */
function veins(side: LadybugSide, u: number, v: number): { rib: number; branch: number; t: number } {
  const [ax, ay, bx, by] = side.rib;
  const len = Math.hypot(bx - ax, by - ay);
  const dx = (bx - ax) / len;
  const dy = (by - ay) / len;
  const s = (u - ax) * dx + (v - ay) * dy;
  const w = s / len;
  const t = -(u - ax) * dy + (v - ay) * dx - side.bow * 4 * w * (1 - w);
  const a = Math.abs(t);
  // The side veins leave the midrib at a slant toward its tip, alternately left and right, fading as they go.
  const phase = (s - a * 0.8) / side.every + (t < 0 ? 0.5 : 0);
  const off = Math.abs(phase - Math.round(phase)) * side.every * 0.78;
  const branch = smoothstep(1.1, 0.15, off - 0.4 * (1 - a / 34)) * smoothstep(30, 4, a);
  return { rib: smoothstep(2.1, 0.5, a), branch, t };
}

/**
 * The pale ring round the sticker: the kit's ringed(), with its outer rim
 * drawn over a texel and a half rather than one, and its shadow a little
 * wider. The band is only two texels, and with a one-texel rim it showed
 * the texel grid round its outside: a ragged ring.
 */
function ladybugRing(px: Rgb, u: number, v: number, radius: number, paint: Required<RingPaint>): Rgb {
  const d = Math.hypot(u, v);
  const inner = radius * 1.02;
  const outer = radius * (1.02 + paint.width);
  if (d > outer + 3) return px;
  let out = mix(px, paint.shade, smoothstep(outer + 3, outer, d) * paint.shadow);
  const lit = 0.5 + 0.5 * Math.cos(Math.atan2(v, u) - 2.2);
  const across = (d - inner) / (outer - inner);
  let band = mix(paint.band, paint.lit, (1 - Math.abs(across - 0.4) * 1.6) * (0.3 + 0.6 * lit));
  band = mix(band, paint.shade, smoothstep(0.6, 1.1, across) * 0.45 + (1 - lit) * 0.25);
  out = mix(out, band, smoothstep(outer + 0.75, outer - 0.75, d));
  return mix(out, paint.plate, smoothstep(inner + 0.5, inner - 0.5, d));
}

export function makeLadybugPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  // The sticker sits in a pale ring with a deep shadow round it: pale against the leaf, dark against the pale.
  const ring = { plate: LEAF_DEEP, band: RING, lit: RING_LIT, shade: LEAF_EDGE, width: LADYBUG_RING, shadow: 0.7 };
  const bugs = LADYBUG_SIDES.map((side) => side.bugs.map((b) => {
    const rot = b.heading - Math.PI / 2;
    const c = Math.cos(rot);
    const n = Math.sin(rot);
    return { ...b, c, n, gx: LIGHT[0] * c + LIGHT[1] * n, gy: -LIGHT[0] * n + LIGHT[1] * c, reach: 14 * b.scale };
  }));
  // Which way across each midrib faces away from the light: the shade line lies on that side of it.
  const away = LADYBUG_SIDES.map((side) => {
    const [ax, ay, bx, by] = side.rib;
    return -Math.sign(-(by - ay) * LIGHT[0] + (bx - ax) * LIGHT[1]) || 1;
  });
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const face = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[face];
    const side = LADYBUG_SIDES[face];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const mottle = fbm(kit.cubeNoise, P, [26, 11], [1, 0.4]);

    // The blade: lit from the upper left, deep at the lower right, a soft glossy sheen up in the light.
    const light = (u * LIGHT[0] + v * LIGHT[1]) / (HALF * 1.9) + mottle * 0.08;
    let px: Rgb = light > 0 ? mix(LEAF, LEAF_LIT, Math.min(1, light * 1.2)) : mix(LEAF, LEAF_DEEP, Math.min(1, -light * 1.1));
    px = mix(px, SHEEN, Math.exp(-((u + 13) ** 2 + (v - 13) ** 2) / 170) * 0.32);
    // The veins: a pale midrib with a soft line of shade on its far side, and faint side veins off it.
    const vein = veins(side, u, v);
    px = mix(px, LEAF_DEEP, smoothstep(3.4, 2.0, Math.abs(vein.t * away[face] + 2.5)) * 0.3 * smoothstep(1.2, 2.0, Math.abs(vein.t)));
    px = mix(px, mix(VEIN, LEAF_LIT, 0.35 - light * 0.5), Math.max(vein.rib * 0.85, vein.branch * 0.38));
    // The edges: the leaf rolls softly into shade toward every edge, whole at the edge itself, where both
    // sides of it are the same green (the shade's color is a function of the point in space).
    const mu = 1 - smoothstep(0.5, 6, HALF - Math.abs(u));
    const mv = 1 - smoothstep(0.5, 6, HALF - Math.abs(v));
    const margin = 1 - (1 - mu * mu) * (1 - mv * mv);
    px = mix(px, mix(LEAF, LEAF_DEEP, 0.44 + mottle * 0.15), margin);
    // What lies ON the leaf. Nothing of it comes within most of a texel of an edge.
    const ground = mix(LEAF_EDGE, LEAF_DEEP, 0.3);
    for (const drop of side.dew) px = paintDew(px, u - drop.u, v - drop.v, drop.r, ground);
    const leaf = px;
    for (const b of bugs[face]) {
      const du = u - b.u;
      const dv = v - b.v;
      if (Math.abs(du) > b.reach || Math.abs(dv) > b.reach) continue;
      px = paintBug(px, du * b.c + dv * b.n, -du * b.n + dv * b.c, b.scale, b.gx, b.gy, ground);
    }
    // A ladybug keeps a texel off the edge, but its soft shadow would run over it: let the shadow thin out there.
    px = mix(leaf, px, smoothstep(0.1, 1.0, HALF - Math.max(Math.abs(u), Math.abs(v))));
    return ladybugRing(px, u, v, radius, ring);
  };
}

/**
 * The shelf card: one big ladybug, the dice's own, walking up a leaf
 * with its midrib under it and dew beside it.
 */
export function ladybugCard(shell: Painter): Painter {
  const k = 1.62;
  // The card's rows run downward, so the light from the upper left is (-, -) here.
  const g = Math.SQRT1_2;
  return cardWith(shell, (x, y, under) => {
    const light = (-x - y) / 44;
    let px: Rgb = light > 0 ? mix(LEAF, LEAF_LIT, Math.min(1, light * 1.2)) : mix(LEAF, LEAF_DEEP, Math.min(1, -light * 1.1));
    px = mix(px, SHEEN, Math.exp(-((x + 8) ** 2 + (y + 8) ** 2) / 120) * 0.3);
    // A midrib from the lower left to the upper right, and faint side veins off it.
    const s = (x - y) * g;
    const t = (x + y) * g;
    const a = Math.abs(t);
    const phase = (s - a * 0.8) / 9 + (t < 0 ? 0.5 : 0);
    const branch = smoothstep(1.1, 0.2, Math.abs(phase - Math.round(phase)) * 7 - 0.4) * smoothstep(24, 4, a);
    px = mix(px, LEAF_DEEP, smoothstep(3.2, 1.8, Math.abs(t - 2.4)) * 0.22);
    px = mix(px, mix(VEIN, LEAF_LIT, 0.35), Math.max(smoothstep(1.9, 0.6, a) * 0.72, branch * 0.34));
    const ground = mix(LEAF_EDGE, LEAF_DEEP, 0.3);
    // paintDew and paintBug work with +y UP: turn the card's rows over.
    px = paintDew(px, x + 12, -y - 12, 3.3, ground);
    px = paintDew(px, x + 15, -y + 9.5, 2.4, ground);
    // Heading up and to the right, along the midrib: turned 45 degrees.
    const lx = (x + 1) * g + (y - 1) * g;
    const ly = (x + 1) * g - (y - 1) * g;
    // The light from the card's upper left is square to the left of a ladybug heading up and to the right, and a
    // little ahead of it.
    px = paintBug(px, lx, ly, k, -0.8, 0.6, ground);
    return mix(under, px, inRoundel(x, y));
  });
}
