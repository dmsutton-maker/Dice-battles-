import { cardWith, dot3, fbm, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import type { Seat } from './shopPaintKitC';

/**
 * PRETZEL, a coin-shop dice (14 Dec 2026, the second shop round),
 * repainted on 15 Dec 2026 as "PRETZEL STAND".
 *
 * David did not like the first one: a sheet of tan bakery paper with a
 * pretzel in every corner of every side, which on a phone was a brown
 * cube of chain links. He picked take C from a board of four: THE
 * BLUE-AND-WHITE DIAMOND CLOTH OF A PRETZEL STAND, with golden
 * pretzels lying on it. So the shell is the cloth (white, with soft
 * sky-blue diamonds, and the diamonds turn every edge without a seam
 * because they are measured the same way from both sides of one), and
 * the brown is the pretzels alone.
 *
 * A PRETZEL IS ONE ROPE OF DOUGH tied the way a pretzel is: a fat round
 * belly at the bottom, its two sides rising into the two loops at the
 * top, the two thinner arms crossing in a twist between the loops and
 * coming down to press their ends onto the belly. It is drawn as a
 * smooth curve with a thickness that changes along it (fat belly, thin
 * arms), and every point of it is asked HOW FAR it is from that curve,
 * so its edge is a soft line a texel wide and never a staircase. The
 * belly faces the corner of the dice and the loops face the sticker,
 * because the room beside a sticker is widest by the ring.
 *
 * FEWER AND BIGGER. The first repaint put up to four small knots on a
 * side. Now a side has one to three, each as big as its corner holds
 * and each WHOLE on its own side, clear of the ring.
 *
 * NO TWO SIDES ARE THE SAME (David, of the Fireworks: "make sure not
 * every side is identical"). PRETZEL_SEATS deals them out: two big ones
 * across from each other, one alone, a big one and a small one, and so
 * on, each turned a little its own way. PRETZEL_SPILL is loose salt.
 *
 * LIGHT IS PAINTED IN, from ONE side of each face (the side the ring's
 * own lit lip is on), however a pretzel is turned. The rope is shaded
 * as a round tube with a real surface normal: lit along the side toward
 * the light, dark underneath, with a glossy egg-wash highlight. Where
 * one part of the rope lies over another it shades the one beneath. A
 * few soft grains of coarse salt sit on top, and each pretzel throws a
 * soft shadow on the cloth, down and away from the light.
 *
 * THE BLUE IS A SOFT SKY BLUE, far from the Blue face (and from the
 * Purple one): tests/shopDiceD.test.ts measures every texel.
 */

const CLOTH = rgb('#eef4fb');
const CLOTH_LIT = rgb('#fbfdff');
const CLOTH_SHADE = rgb('#cfdcec');
const SKY = rgb('#8fbde8');
const SKY_LIT = rgb('#a9cdf0');
const SKY_DEEP = rgb('#6c9fd2');
/** The shadow a pretzel throws on the cloth, and the ring's. */
const SHADOW = rgb('#2c4566');
const CRUST = rgb('#a5521a');
const CRUST_LIT = rgb('#dd9c4c');
const CRUST_DEEP = rgb('#4a1c06');
const GLOSS = rgb('#fff3dc');
const SHEEN = rgb('#f2c27c');
const SALT = rgb('#fffdf5');
const SALT_SHADE = rgb('#c9b99c');
const RING = rgb('#ffffff');
const RING_SHADE = rgb('#5d7896');
/** The board the pretzel on the shelf card lies on. */
const PLATE = rgb('#fbf6ea');
const PLATE_SHADE = rgb('#d9cdb4');

/** Half the diagonal of a diamond of the cloth, in texels. It divides the half-side, so a diamond sits on every corner. */
export const PRETZEL_DIAMOND = 8;
/** Half the thickness of the thin arms of a pretzel at scale 1, in texels. */
export const PRETZEL_ROPE = 1.56;
/** Half the thickness of the fat belly at its bottom, in texels. */
export const PRETZEL_BELLY = 2.48;
/** How far down and away from the light a pretzel's shadow falls, in texels. */
export const PRETZEL_SHADOW = 1.8;
/** Where the light is, on every side: the way the ring's lit lip faces (shopPaintKit.ts's ringed). */
const LIGHT = [Math.cos(2.2), Math.sin(2.2)] as const;

/**
 * The knot, as the points the middle of the rope runs through, in the
 * pretzel's own frame at scale 1 (texels): x across, y UP the pretzel,
 * toward its loops and the middle of the side. With each point, half
 * the rope's thickness there. One end, pressed on the belly, up through
 * the crossing, round the right loop, down its side, round the belly,
 * up the left side, round the left loop, back through the crossing and
 * down to the other end.
 */
export const PRETZEL_KNOT: readonly (readonly [number, number, number])[] = [
  [-3.96, -4.54, 1.66], [-2.16, -1.3, PRETZEL_ROPE], [0, 1.3, 1.52], [2.7, 3.73, 1.7], [5.4, 5.02, 1.84], [8.46, 4.37, 1.93], [9.9, 2.11, 2.02], [9.54, -1.13, 2.12], [7.47, -4.37, 2.25], [4.14, -6.8, 2.39], [0, -7.78, PRETZEL_BELLY], [-4.14, -6.8, 2.39], [-7.47, -4.37, 2.25], [-9.54, -1.13, 2.12], [-9.9, 2.11, 2.02], [-8.46, 4.37, 1.93], [-5.4, 5.02, 1.84], [-2.7, 3.73, 1.7], [0, 1.3, 1.52], [2.16, -1.3, PRETZEL_ROPE], [3.96, -4.54, 1.66],
];

/** The rope sampled smoothly (Catmull-Rom through every point of the knot): x, y, half-thickness, and how far along, 0..1. */
const PER = 8;
const RX: number[] = [];
const RY: number[] = [];
const RR: number[] = [];
const RT: number[] = [];
{
  const K = PRETZEL_KNOT;
  const at = (i: number) => K[Math.max(0, Math.min(K.length - 1, i))];
  for (let i = 0; i < K.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < PER; k++) {
      const t = k / PER;
      const cr = (n: number) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      RX.push(cr(0));
      RY.push(cr(1));
      RR.push(b[2] + (c[2] - b[2]) * (t * t * (3 - 2 * t)));
      RT.push((i + t) / (K.length - 1));
    }
  }
  const last = K[K.length - 1];
  RX.push(last[0]);
  RY.push(last[1]);
  RR.push(last[2]);
  RT.push(1);
}
const PIECES = RX.length - 1;
/**
 * Which parts of the rope can lie over another part, by the pieces
 * they span: the first arm (end, crossing and up into the right loop),
 * the belly and the loops, and the second arm. They overlap a little
 * where they join, so where they meet they are the same rope.
 */
const ARM_ONE: readonly [number, number] = [0, Math.round(PIECES * 0.26)];
const BELLY: readonly [number, number] = [Math.round(PIECES * 0.18), Math.round(PIECES * 0.82)];
const ARM_TWO: readonly [number, number] = [Math.round(PIECES * 0.74), PIECES];
/**
 * How high a point of the rope lies, by how far along it is: both ends
 * lie on the belly, and at the crossing the first arm lies over the
 * second. Smooth, so where the parts join they agree.
 */
function height(t: number): number {
  if (t < 0.5) return 2 * smoothstep(0.24, 0.13, t);
  return smoothstep(0.76, 0.87, t);
}

/** The nearest point of one part of the rope: how far outside the dough (negative inside), where, which way it runs, how thick and how far along. */
export interface RopeHit { edge: number; d: number; x: number; y: number; tx: number; ty: number; r: number; t: number }

function nearPart(x: number, y: number, part: readonly [number, number]): RopeHit {
  let best = Infinity;
  let hit: RopeHit = { edge: Infinity, d: Infinity, x: 0, y: 0, tx: 1, ty: 0, r: 1, t: 0 };
  for (let i = part[0]; i < part[1]; i++) {
    const ax = RX[i];
    const ay = RY[i];
    const dx = RX[i + 1] - ax;
    const dy = RY[i + 1] - ay;
    const len2 = dx * dx + dy * dy || 1;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
    const px = ax + dx * k;
    const py = ay + dy * k;
    const d = Math.hypot(x - px, y - py);
    const r = RR[i] + (RR[i + 1] - RR[i]) * k;
    if (d - r < best) {
      best = d - r;
      const len = Math.sqrt(len2);
      hit = { edge: d - r, d, x: px, y: py, tx: dx / len, ty: dy / len, r, t: RT[i] + (RT[i + 1] - RT[i]) * k };
    }
  }
  return hit;
}

/** Where along the rope a grain of salt is stuck, 0..1. Few, and on the belly and the loops, where salt lands. */
export const PRETZEL_SALT: readonly number[] = [0.3, 0.38, 0.47, 0.57, 0.66];
/** Half the size of a grain of salt on a pretzel at scale 1, in texels. */
const GRAIN = 0.8;
const GRAINS = PRETZEL_SALT.map((t, n) => {
  const i = Math.round(t * PIECES);
  // A little toward the lit side of the rope, where the top of it is.
  const dx = RX[i + 1] - RX[i];
  const dy = RY[i + 1] - RY[i];
  const len = Math.hypot(dx, dy) || 1;
  const side = n % 2 === 0 ? 0.35 : -0.25;
  return [RX[i] - (dy / len) * RR[i] * side, RY[i] + (dx / len) * RR[i] * side, 0.4 + n * 0.7] as const;
});

/** How much of a grain of salt covers a point (0..1), and where in the grain it is, in its own turned frame. */
function saltAt(x: number, y: number): { salt: number; gx: number; gy: number } {
  for (const [cx, cy, a] of GRAINS) {
    const dx = x - cx;
    const dy = y - cy;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) continue;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const gx = dx * c + dy * s;
    const gy = -dx * s + dy * c;
    // A coarse crystal: a little square with soft, rounded corners.
    const q = Math.hypot(Math.max(Math.abs(gx) - GRAIN * 0.45, 0), Math.max(Math.abs(gy) - GRAIN * 0.45, 0)) - GRAIN * 0.55;
    return { salt: smoothstep(0.35, -0.35, q), gx: dx, gy: dy };
  }
  return { salt: 0, gx: 0, gy: 0 };
}

/**
 * What of a pretzel covers a point, in its own frame: how far outside
 * the dough it is (negative inside), the part of the rope on top there
 * and the one beneath it, and how much of a grain of salt. Exported so
 * the shelf card draws the same pretzel, bigger, and the test can
 * measure it.
 */
export function pretzelAt(lx: number, ly: number, scale = 1): { edge: number; top: RopeHit; below: RopeHit | null; parts: RopeHit[]; salt: number } {
  const x = lx / scale;
  const y = ly / scale;
  const parts = [nearPart(x, y, ARM_ONE), nearPart(x, y, BELLY), nearPart(x, y, ARM_TWO)];
  const near = parts.filter((p) => p.edge < 0.8);
  // Highest on top; where two are as high (where the parts join, and they are the same rope there), the nearer.
  near.sort((a, b) => height(b.t) - height(a.t) || a.edge - b.edge);
  const top = near[0] ?? parts.reduce((a, b) => (b.edge < a.edge ? b : a));
  const below = near.find((p) => p !== top && Math.abs(height(p.t) - height(top.t)) > 0.3) ?? null;
  const edge = Math.min(parts[0].edge, parts[1].edge, parts[2].edge);
  return { edge: edge * scale, top, below, parts, salt: edge < 0.3 ? saltAt(x, y).salt : 0 };
}

/** The colour of the rope at a point of one part of it, as a round glossy tube lit from `lx`, `ly` (with the light high above). */
function dough(x: number, y: number, hit: RopeHit, lx: number, ly: number): Rgb {
  // Across the rope, -1..1, and the surface's slope there: the rope is round.
  const s = Math.max(-1, Math.min(1, ((x - hit.x) * -hit.ty + (y - hit.y) * hit.tx) / hit.r));
  const nz = Math.sqrt(Math.max(0, 1 - s * s));
  const nx = -hit.ty * s;
  const ny = hit.tx * s;
  const L = [lx * 0.62, ly * 0.62, 0.78];
  const lit = nx * L[0] + ny * L[1] + nz * L[2];
  let c = mix(CRUST_DEEP, CRUST, smoothstep(-0.1, 0.62, lit));
  c = mix(c, CRUST_LIT, smoothstep(0.55, 1, lit));
  // The egg-wash shine: the light's reflection, a broad warm sheen with a small bright glint in it.
  const hl = Math.hypot(L[0], L[1], L[2] + 1);
  const spec = Math.max(0, (nx * L[0] + ny * L[1] + nz * (L[2] + 1)) / hl);
  c = mix(c, SHEEN, Math.pow(spec, 9) * 0.4);
  c = mix(c, GLOSS, Math.pow(spec, 44) * 0.95);
  // Its rim turns away from you, and is darker.
  return mix(c, CRUST_DEEP, smoothstep(0.72, 1, Math.abs(s)) * 0.45);
}

/** A pretzel laid over what is there. `lx`, `ly` is the way to the light in the pretzel's own frame; `shade` its shadow's colour. */
function drawPretzel(px: Rgb, x0: number, y0: number, scale: number, shade: Rgb, lx: number, ly: number): Rgb {
  if (Math.hypot(x0, y0 + 1.5 * scale) > 17.5 * scale) return px;
  const x = x0 / scale;
  const y = y0 / scale;
  const aa = 0.5 / scale;
  // The shadow: the pretzel's own shape, slid away from the light, soft at its edge.
  const sx = x + (lx * PRETZEL_SHADOW) / scale;
  const sy = y + (ly * PRETZEL_SHADOW) / scale;
  const thrown = Math.min(nearPart(sx, sy, [0, PIECES]).edge, 3) * scale;
  let out = mix(px, shade, smoothstep(1.3, -1.1, thrown) * 0.5);
  const part = pretzelAt(x0, y0, scale);
  if (part.edge > 0.8) return out;
  // The part beneath first, then the one on top, which shades it where it passes over.
  if (part.below) {
    out = mix(out, dough(x, y, part.below, lx, ly), smoothstep(aa, -aa, part.below.edge));
    const over = (part.top.edge + 0.5) * scale;
    out = mix(out, CRUST_DEEP, smoothstep(1.4, 0, over) * smoothstep(0.5, -0.5, part.below.edge * scale) * 0.75);
  }
  out = mix(out, dough(x, y, part.top, lx, ly), smoothstep(aa, -aa, part.top.edge));
  if (part.salt > 0) {
    const g = saltAt(x, y);
    // Lit on the side toward the light, shaded on the other, and never quite opaque.
    const toward = (g.gx * lx + g.gy * ly) / GRAIN;
    out = mix(out, mix(SALT_SHADE, SALT, smoothstep(-0.7, 0.4, toward)), part.salt * 0.95);
  }
  return out;
}

/**
 * One pretzel: which side it is on, which corner (the signs along the
 * side's u and v), how far out from the middle of the side along both
 * axes, how big (1 is as big as a corner holds), and how far it is
 * turned from square to its corner, in radians.
 */
export interface PretzelSeat { face: number; su: 1 | -1; sv: 1 | -1; at: number; scale: number; turn: number }

/**
 * Every pretzel on the dice, side by side, in three.js order (+X, -X,
 * top, bottom, +Z, -Z). No two sides are dealt the same:
 * tests/shopDiceD.test.ts measures that, and that each lies whole on
 * its side and clear of the ring.
 */
export const PRETZEL_SEATS: readonly PretzelSeat[] = [
  // +Z, the side the shelf card shows: two big ones across from each other, as on the picture David picked.
  { face: 4, su: -1, sv: 1, at: 21.5, scale: 1, turn: 0.07 },
  { face: 4, su: 1, sv: -1, at: 21.55, scale: 1, turn: -0.04 },
  // +X: one big one alone.
  { face: 0, su: 1, sv: 1, at: 21.5, scale: 1, turn: -0.08 },
  // -Z: a big one and two small ones.
  { face: 5, su: -1, sv: -1, at: 21.5, scale: 1, turn: 0.04 },
  { face: 5, su: 1, sv: -1, at: 22.1, scale: 0.8, turn: -0.4 },
  { face: 5, su: 1, sv: 1, at: 21.8, scale: 0.8, turn: 0.3 },
  // -X: two big ones side by side along one edge.
  { face: 1, su: 1, sv: -1, at: 21.5, scale: 1, turn: -0.07 },
  { face: 1, su: 1, sv: 1, at: 21.5, scale: 1, turn: 0.08 },
  // Top: a big one and a small one across from it.
  { face: 2, su: 1, sv: -1, at: 21.5, scale: 1, turn: 0.05 },
  { face: 2, su: -1, sv: 1, at: 21.8, scale: 0.8, turn: -0.32 },
  // Bottom: a big one and a middling one beside it.
  { face: 3, su: -1, sv: -1, at: 21.6, scale: 1, turn: -0.02 },
  { face: 3, su: -1, sv: 1, at: 21.9, scale: 0.88, turn: 0.2 },
];

/** A seat as patterns.ts's StickerSheet takes it: the pretzel's own "up" toward the middle of its side, then turned. */
export function pretzelSeat(p: PretzelSeat): Seat {
  return { face: p.face, u: p.su * p.at, v: p.sv * p.at, rot: Math.atan2(-p.su, p.sv) + Math.PI + p.turn, reach: 18 * p.scale, h: p.scale, kind: 0 };
}

/**
 * Loose grains of salt on the cloth: which side, where on it (texels
 * from the middle), and half how big. A few, each ALONE and by an
 * edge: three white dots in a corner of a dice are pips, which this
 * game does not have.
 */
export const PRETZEL_SPILL: readonly (readonly [number, number, number, number])[] = [
  [4, 27, 26, 0.8], [4, -27, -25, 0.8],
  [0, -26, -27, 0.85], [0, 28.5, -12, 0.8], [0, -10, 28.5, 0.8],
  [5, -27, 26, 0.85],
  [1, -26, 27, 0.8], [1, -27, -25, 0.85],
  [2, 26, 27, 0.8], [2, -27, -26, 0.85], [2, 28.5, 4, 0.8],
  [3, 26, -27, 0.8], [3, 27, 26, 0.85],
];

/** How much of a diamond of the cloth a point of a side is in, -1..1: 1 at a diamond's middle, 0 on its edge, -1 in the middle of the white. */
export function pretzelCloth(u: number, v: number): number {
  const k = Math.PI / (2 * PRETZEL_DIAMOND);
  return Math.cos((u + v) * k) * Math.cos((u - v) * k);
}

export function makePretzelPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const seats = PRETZEL_SEATS.map(pretzelSeat);
  const pretzels = new kit.StickerSheet(seats);
  // The way to the light in each pretzel's own frame, by its seat.
  const lights = new Map(seats.map((s) => [s, [LIGHT[0] * Math.cos(s.rot) + LIGHT[1] * Math.sin(s.rot), -LIGHT[0] * Math.sin(s.rot) + LIGHT[1] * Math.cos(s.rot)] as const]));
  const spill = [0, 1, 2, 3, 4, 5].map((f) => PRETZEL_SPILL.filter((g) => g[0] === f));
  const ring = { plate: RING_SHADE, band: RING, lit: RING, shade: RING_SHADE, width: 0.13, shadow: 0.45 };
  const edge = 1.25 / PRETZEL_DIAMOND;
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const face = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[face];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The cloth: white with sky-blue diamonds, soft folds across it, each diamond deeper at its rim.
    const fold = fbm(kit.cubeNoise, P, [30, 13], [1, 0.5]);
    const weave = pretzelCloth(u, v);
    const white: Rgb = fold > 0 ? mix(CLOTH, CLOTH_LIT, fold * 1.6) : mix(CLOTH, CLOTH_SHADE, -fold * 1.5);
    let blue: Rgb = fold > 0 ? mix(SKY, SKY_LIT, fold * 1.6) : mix(SKY, SKY_DEEP, -fold * 1.4);
    blue = mix(mix(blue, SKY_DEEP, 0.55), blue, smoothstep(0, 0.42, weave));
    let px: Rgb = mix(white, blue, smoothstep(-edge, edge, weave));

    // Loose salt, each grain with its own small soft shadow.
    for (const [, gu, gv, half] of spill[face]) {
      const du = u - gu;
      const dv = v - gv;
      if (Math.abs(du) > 4 || Math.abs(dv) > 4) continue;
      px = mix(px, SHADOW, smoothstep(half + 0.9, half - 0.5, Math.hypot(du + LIGHT[0] * 0.8, dv + LIGHT[1] * 0.8)) * 0.4);
      const d = Math.hypot(Math.max(Math.abs(du) - half * 0.4, 0), Math.max(Math.abs(dv) - half * 0.4, 0)) - half * 0.6;
      px = mix(px, du * LIGHT[0] + dv * LIGHT[1] > -half * 0.3 ? SALT : SALT_SHADE, smoothstep(0.4, -0.4, d));
    }

    for (const hit of pretzels.hits(P)) {
      // Each pretzel lies whole on its own side, and its shadow stops at the edge of it too: a shadow on the next side with no pretzel above it is a smudge.
      if (hit.s.face !== face) continue;
      const light = lights.get(hit.s as Seat) ?? LIGHT;
      px = drawPretzel(px, hit.lx, hit.ly, hit.s.h, SHADOW, light[0], light[1]);
    }

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one pretzel on a pale board, loops up. */
export function pretzelCard(shell: Painter): Painter {
  const scale = 1.5;
  return cardWith(shell, (x, y, under) => {
    const px = mix(PLATE, PLATE_SHADE, smoothstep(-16, 20, x + y) * 0.85);
    // The card's rows run downward: the loops are up the picture, which is -y here, and the light is up and to the left.
    return mix(under, drawPretzel(px, x, -(y - 1.2), scale, rgb('#8a7350'), -0.6, 0.8), inRoundel(x, y));
  });
}
