import { cardWith, dot3, fbm, HALF, inRoundel, ringed, rgb, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';

/**
 * FIREWORKS, the New Year's dice. A holiday dice: sold only while New
 * Year's is on (`event: 'newyear'` in diceSkins.ts), and the showpiece
 * of the six, the only one that does something (diceFireworks.ts: a
 * burst of sparks where it lands; fireworksGlow.ts: its painted bursts
 * brighten and fade in turn).
 *
 * THE GRAND FINALE, A PHOTOGRAPH OF IT (15 Dec 2026). The first build
 * of 14 Dec drew its bursts as flat shapes with hard edges on indigo.
 * David: "that doesnt look good", then of six flat sketches "Too flat
 * and cartoony", then "Glowing night sky", and of four glowing
 * sketches "i like the grand finale but make sure not every side is
 * the same". So this is not drawn, it is LIT. The shell is a
 * near-black sky. Every burst is light added to it, the way a camera
 * adds it up: a wide colored haze, a bloom round the middle, a
 * white-hot heart, and forty or fifty fine trails in rings of
 * different lengths, each fading as it goes out and ending in a
 * bright head. Where two bursts overlap their light ADDS, and where
 * there is a lot of it the color burns out toward white, as film
 * does. Nothing has an outline and no two trails are the same length.
 *
 * EVERY SIDE IS A DIFFERENT SKY (`FIREWORKS_BURSTS`): three big bursts
 * and a small one (the sketch itself), one enormous burst from behind
 * the color, two alone on a diagonal, a crackle of nine little ones, a
 * weeping willow with company, and a great pale ring. Six colors,
 * dealt differently to each side. They are one dice by what they
 * share: the black sky, the glow, the same trails, the same ring.
 *
 * LIGHT GOES ROUND THE EDGES. A burst is a flat thing on its own side,
 * but its glow is measured through space, so it lights the sides next
 * to it without a seam; and its trails carry straight on over the
 * edge they reach (the side unfolded flat), fading out at the corners
 * of the dice where two unfoldings would disagree.
 *
 * THE COLOR STICKER SITS IN THE DARK. All light is turned down to
 * nothing toward the ring round the sticker, the ring is a thin dark
 * one, and the plate under the sticker is plain sky.
 *
 * THE COLORS KEEP OFF THE STICKERS. tests/shopDiceF.test.ts reads
 * every hex written here and measures every texel painted, on the
 * shell as it is painted and as the glow brightens it.
 *
 * NOT STARRY, GALAXY, MIDNIGHT OR MOON. Those are dark blue with small
 * pale things on them. This is black, with big glowing colors.
 */

const SKY = rgb('#03040c');
const SKY_LIT = rgb('#080a1e');
const RING = rgb('#1a1d2e');
const RING_LIT = rgb('#3b4262');
const RING_SHADE = rgb('#020308');

/** The six lights, as hexes: gold, pink, teal, violet, ice and champagne. */
export const FIREWORKS_COLORS: readonly string[] = ['#ffb22e', '#ff4fa3', '#27d6c8', '#6f6bff', '#cfe6ff', '#ffdfae'];

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toByte = (l: number) => {
  const c = l <= 0 ? 0 : l >= 1 ? 1 : l;
  return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255);
};
const LIGHTS: readonly (readonly number[])[] = FIREWORKS_COLORS.map((hex) => rgb(hex).map(toLinear));
const SKY_LIGHT = SKY.map(toLinear);
const SKY_LIT_LIGHT = SKY_LIT.map(toLinear);

/** One ring of trails: how many, how far round the first is (in trails), how long (of the burst's reach), how bright, and how bright its heads. */
type Ring = readonly [n: number, turn: number, length: number, bright: number, head: number];

/**
 * The five kinds of burst. 0 a chrysanthemum: fifty-three fine trails
 * in four rings. 1 a willow: long trails that droop. 2 a peony: bright
 * heads on faint trails, rings of sparks. 3 a crackle: a small one,
 * thirty-seven short trails. 4 a crown: seventy-four long trails, for
 * the one that goes off behind the color.
 */
const KINDS: readonly (readonly Ring[])[] = [
  [[16, 0, 1, 1, 1], [16, 0.5, 0.74, 0.85, 0.8], [12, 0.3, 0.5, 0.7, 0.5], [9, 0.1, 0.3, 0.6, 0]],
  [[13, 0, 1, 1, 0.5], [13, 0.5, 0.8, 0.85, 0.4], [9, 0.2, 0.55, 0.6, 0]],
  [[18, 0, 0.94, 0.28, 2.4], [12, 0.5, 0.62, 0.26, 1.8], [7, 0.2, 0.34, 0.3, 1]],
  [[15, 0, 1, 0.7, 0.6], [13, 0.4, 0.66, 0.6, 0.4], [9, 0.2, 0.4, 0.5, 0]],
  [[26, 0, 1, 1, 0.6], [26, 0.5, 0.84, 0.95, 0.5], [22, 0.3, 0.7, 0.85, 0.4]],
];

/** A burst: which side it is on, where on it (texels from the middle), how far it reaches, which light, which kind. */
export interface Burst {
  face: number;
  u: number;
  v: number;
  reach: number;
  /** Which of FIREWORKS_COLORS. */
  color: number;
  /** Which of the five kinds. */
  kind: number;
  /** How far its trails have fallen at their tips, in texels, toward the middle of its side. */
  fall?: number;
  /** How bright, 1 unless said. */
  gain?: number;
}

/**
 * Every burst on the dice, side by side. Sides are in three.js order
 * (+X, -X, top, bottom, +Z, -Z); +Z is the front, the one the shelf
 * card shows.
 *
 * No two sides have the same layout: tests/shopDiceF.test.ts measures
 * every pair.
 */
export const FIREWORKS_BURSTS: readonly Burst[] = [
  // The front: the sketch. Three big ones, gold, pink and teal, and a small pale one.
  { face: 4, u: 22, v: 21, reach: 19, color: 0, kind: 0 },
  { face: 4, u: -23, v: 22, reach: 15, color: 1, kind: 0 },
  { face: 4, u: 19, v: -24, reach: 14, color: 2, kind: 0 },
  { face: 4, u: -25, v: -24, reach: 7, color: 4, kind: 3 },
  // The top: a teal ring of heads and a pink one corner to corner, with a gold crackle and a violet one between them.
  { face: 2, u: 22, v: 22, reach: 17, color: 2, kind: 2 },
  { face: 2, u: -22, v: -22, reach: 16, color: 1, kind: 0 },
  { face: 2, u: -24, v: 24, reach: 8, color: 0, kind: 3 },
  // +X: two alone, violet and pink, corner to corner.
  { face: 0, u: 22, v: 22, reach: 17, color: 3, kind: 0 },
  { face: 0, u: -22, v: -22, reach: 17, color: 1, kind: 2 },
  // -X: a crackle of nine little ones, every color.
  { face: 1, u: -25, v: 25, reach: 8, color: 0, kind: 3 },
  { face: 1, u: 2, v: 28, reach: 5, color: 2, kind: 3 },
  { face: 1, u: 26, v: 24, reach: 7, color: 1, kind: 3 },
  { face: 1, u: 28.5, v: -1, reach: 4.5, color: 4, kind: 3 },
  { face: 1, u: 24, v: -25, reach: 8.5, color: 3, kind: 3 },
  { face: 1, u: -3, v: -28, reach: 5, color: 5, kind: 3 },
  { face: 1, u: -26, v: -23, reach: 7, color: 2, kind: 3 },
  { face: 1, u: -28.5, v: 3, reach: 4.5, color: 1, kind: 3 },
  { face: 1, u: 17, v: 27.5, reach: 3.5, color: 4, kind: 3 },
  // -Z: a gold willow weeping down one side, a teal one beside it and a pale crackle.
  { face: 5, u: 21, v: 23, reach: 22, color: 0, kind: 1, fall: 9 },
  { face: 5, u: -24, v: -22, reach: 13, color: 2, kind: 0 },
  { face: 5, u: -25, v: 25, reach: 6, color: 4, kind: 3 },
  // The bottom: a great pale ring of heads, a violet one and a small gold one.
  { face: 3, u: -21, v: -21, reach: 20, color: 4, kind: 2 },
  { face: 3, u: 23, v: -23, reach: 12, color: 3, kind: 0 },
  { face: 3, u: 24, v: 24, reach: 9, color: 0, kind: 3 },
  // The top's fourth, the violet crackle. It is last so that every burst before it keeps its place in the list, which is what its trails are laid out by.
  { face: 2, u: 24, v: -24, reach: 7, color: 3, kind: 3 },
];

/** How far from the middle of a side the dark round the sticker ends and the light is whole again, in sticker radii. */
export const FIREWORKS_CLEAR: readonly [number, number] = [1.1, 1.3];

const TAU = Math.PI * 2;
/** A number of a thing's own, 0..1, from three whole numbers: the same on every phone. */
function own(a: number, b: number, c: number): number {
  let h = (Math.imul(a + 11, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b) ^ Math.imul(c + 3, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** A burst made ready: its trails laid out once, each with its own angle and length. */
interface Lit {
  b: Burst;
  /** Which burst of the dice it is: what it brightens and fades by. */
  index: number;
  light: readonly number[];
  gain: number;
  /** Its middle, in space. */
  c: readonly number[];
  /** The way its trails fall, on its own side: toward the middle. */
  dx: number;
  dy: number;
  rings: { n: number; sector: number; turn: number; bright: number; head: number; at: Float64Array; long: Float64Array }[];
}

function layOut(b: Burst, index: number, F: PaintKit['FACE_FRAMES'][number]): Lit {
  const far = Math.hypot(b.u, b.v) || 1;
  const spin = own(index, 1, 2) * TAU;
  return {
    b,
    index,
    light: LIGHTS[b.color],
    gain: b.gain ?? 1,
    c: [0, 1, 2].map((k) => F.n[k] * HALF + F.u[k] * b.u + F.v[k] * b.v),
    dx: -b.u / far,
    dy: -b.v / far,
    rings: KINDS[b.kind].map(([n, turn, length, bright, head], ring) => {
      const at = new Float64Array(n);
      const long = new Float64Array(n);
      for (let k = 0; k < n; k++) {
        // Never evenly spaced and never one length: that is a snowflake.
        at[k] = k + (own(index, ring, k) - 0.5) * 0.44;
        long[k] = b.reach * length * (0.7 + 0.38 * own(index, ring + 9, k));
      }
      return { n, sector: TAU / n, turn: spin + turn * (TAU / n), bright, head, at, long };
    }),
  };
}

/** What a burst gives a point: color light and white light. Reused by every call: read it before asking again. */
const GIVEN = { color: 0, white: 0 };

/**
 * One burst at a point. `x, y` is the point from the burst's middle on
 * its own side laid flat, `d` how far the point is from that middle
 * through space, `soft` how wide a trail is drawn in texels (wide for
 * the 64-texel shell, fine for the glow), `trails` how much of the
 * trails to count (0 at the corners of the dice), and `glow` how much
 * of the haze and bloom.
 */
function burstAt(lit: Lit, x: number, y: number, d: number, soft: number, trails: number, glow: number): typeof GIVEN {
  const R = lit.b.reach;
  // The crown goes off behind the color, so its bloom is wide enough to show round the ring.
  const crown = lit.b.kind === 4;
  const bloom = (crown ? 0.44 : 0.3) * R + 1.5;
  const haze = (crown ? 0.5 : 0.75) * R + 4;
  let color = glow * ((crown ? 0.3 : 0.55) * Math.exp(-(d * d) / (bloom * bloom)) + 0.06 * Math.exp(-(d * d) / (haze * haze)));
  let white = 0;
  const r0 = Math.hypot(x, y);
  if (trails > 0 && r0 < R * 1.14 + 2.5) {
    // The heart: white-hot, and fading out.
    const heart = 0.09 * R + 0.75 + soft * 0.5;
    white += 1.5 * Math.exp(-(r0 * r0) / (heart * heart));
    // A willow's trails are falling, further the further out: undo the fall and they are straight.
    const fall = lit.b.fall ?? 0;
    if (fall > 0) {
      const k = (fall * r0 * r0) / (R * R);
      x -= lit.dx * k;
      y -= lit.dy * k;
    }
    const r = Math.hypot(x, y);
    const theta = Math.atan2(y, x);
    const headSize = Math.max(soft * 1.1, 0.4) * (0.7 + R * 0.012);
    let body = 0;
    let heads = 0;
    for (const ring of lit.rings) {
      let t = (theta - ring.turn) / ring.sector;
      t -= Math.floor(t / ring.n) * ring.n;
      const k0 = Math.floor(t);
      for (let j = 0; j < 2; j++) {
        const k = (k0 + j) % ring.n;
        const off = (t - (k0 + j) - (ring.at[k] - k)) * ring.sector;
        if (off > 1 || off < -1) continue;
        const along = r * Math.cos(off);
        const across = r * Math.sin(off);
        const L = ring.long[k];
        if (along > L + headSize * 2.5 || along < L * 0.06) continue;
        const wide = soft * (0.8 + (0.45 * along) / L);
        const z = across / wide;
        if (z < 3 && z > -3 && along < L + 0.4) {
          // A trail: thin where it left the middle, fading as it goes out.
          body += ring.bright * Math.exp(-z * z) * smoothstep(L * 0.07, L * 0.2, along) * (1 - smoothstep(L * 0.84, L + 0.4, along)) * (1 - (0.62 * along) / L);
        }
        if (ring.head > 0) {
          const q = ((along - L) * (along - L) + across * across) / (headSize * headSize);
          if (q < 7) heads += ring.head * Math.exp(-q);
        }
      }
    }
    // A fine trail is brighter than the same light spread wide.
    const fine = 0.5 / (soft + 0.2);
    color += trails * fine * (0.95 * body + 0.45 * heads);
    white = trails * (white + fine * (0.14 * body + 0.4 * heads));
  }
  GIVEN.color = color * lit.gain;
  GIVEN.white = white * lit.gain;
  return GIVEN;
}

/** When in the round of brightening and fading a burst takes its turn, 0..1: each a golden step on from the last, so neighbors are never together. */
export function fireworksTurn(index: number): number {
  return (index * 0.6180339887) % 1;
}

/** The light at a point of the dice: red, green and blue as light (not yet a color), and whose turn it brightens on. */
export interface FireworksLight {
  /**
   * The light of every burst at `P`, added up, into `out` (three
   * numbers). `soft` is how wide a trail is drawn; `glow` how much of
   * the haze and bloom to count. Returns the turn the point brightens
   * on (fireworksTurn of its burst; where two bursts' light overlaps,
   * between theirs by how much each gives, so there is no line where
   * one stops and the other starts).
   */
  at(P: Vec, soft: number, glow: number, out: Float64Array | number[]): number;
  /** How much of its light a point keeps: 0 at the ring round the sticker, 1 clear of it. */
  clear(P: Vec): number;
  /** How many bursts there are. */
  readonly bursts: number;
}

/** The dice's light, from the two tools of patterns.ts it needs. */
export function fireworksLight(frames: PaintKit['FACE_FRAMES'], cubeFace: PaintKit['cubeFace'], radius: number): FireworksLight {
  const lits = FIREWORKS_BURSTS.map((b, i) => layOut(b, i, frames[b.face]));
  // Which bursts can light a side at all: its own, and those of the four sides round it.
  const reaching: Lit[][] = frames.map((G, g) =>
    lits.filter((lit) => lit.b.face === g || dot3(frames[lit.b.face].n, G.n) === 0));
  const clear = (P: Vec): number => {
    const F = frames[cubeFace(P)];
    return smoothstep(radius * FIREWORKS_CLEAR[0], radius * FIREWORKS_CLEAR[1], Math.hypot(dot3(P, F.u), dot3(P, F.v)));
  };
  return {
    bursts: lits.length,
    clear,
    at(P, soft, glow, out) {
      out[0] = out[1] = out[2] = 0;
      const g = cubeFace(P);
      const G = frames[g];
      let weight = 1e-6;
      let turn = 0;
      for (const lit of reaching[g]) {
        const d = Math.hypot(P[0] - lit.c[0], P[1] - lit.c[1], P[2] - lit.c[2]);
        const R = lit.b.reach;
        if (d > 1.9 * R + 9) continue;
        const F = frames[lit.b.face];
        const u0 = dot3(P, F.u);
        const v0 = dot3(P, F.v);
        let u = u0;
        let v = v0;
        if (g !== lit.b.face) {
          // On the side next door: fold it flat over the edge the two share.
          const past = HALF - dot3(P, F.n);
          u += dot3(G.n, F.u) * past;
          v += dot3(G.n, F.v) * past;
        }
        // Trails fade out toward the four edges that stand up from the burst's side: there two unfoldings disagree.
        const trails = smoothstep(1.5, 6, Math.hypot(Math.max(0, HALF - Math.abs(u0)), Math.max(0, HALF - Math.abs(v0))));
        const given = burstAt(lit, u - lit.b.u, v - lit.b.v, d, soft, trails, glow);
        const sum = given.color + given.white;
        weight += sum;
        turn += sum * fireworksTurn(lit.index);
        out[0] += lit.light[0] * given.color + given.white;
        out[1] += lit.light[1] * given.color + given.white;
        out[2] += lit.light[2] * given.color + given.white;
      }
      const keep = clear(P);
      out[0] *= keep;
      out[1] *= keep;
      out[2] *= keep;
      return turn / weight;
    },
  };
}

/** How wide a trail is painted on the 64-texel shell, and how much of the light the shell is painted with: the glow adds the rest. */
export const FIREWORKS_SHELL_SOFT = 0.62;
export const FIREWORKS_SHELL_GAIN = 0.8;

/** Light to a color, the way film takes it: a lot of light burns out toward white. */
function exposed(sky: readonly number[], light: ArrayLike<number>, gain: number): Rgb {
  return [
    toByte(sky[0] + 1 - Math.exp(-light[0] * gain)),
    toByte(sky[1] + 1 - Math.exp(-light[1] * gain)),
    toByte(sky[2] + 1 - Math.exp(-light[2] * gain)),
  ];
}

export function makeFireworksPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const light = fireworksLight(kit.FACE_FRAMES, kit.cubeFace, radius);
  const ring = { plate: SKY, band: RING, lit: RING_LIT, shade: RING_SHADE, width: 0.075, shadow: 0.5 };
  const sum = [0, 0, 0];
  const sky = [0, 0, 0];
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    // The sky: near black, a little uneven.
    const soft = Math.max(0, fbm(kit.cubeNoise, P, [30, 13], [1, 0.5]) * 1.6);
    for (let k = 0; k < 3; k++) sky[k] = SKY_LIGHT[k] + (SKY_LIT_LIGHT[k] - SKY_LIGHT[k]) * Math.min(1, soft);
    light.at(P, FIREWORKS_SHELL_SOFT, 1, sum);
    return ringed(exposed(sky, sum, FIREWORKS_SHELL_GAIN), dot3(P, F.u), dot3(P, F.v), radius, ring);
  };
}

/** The shelf card: the finale itself in the middle, a big gold burst with a pink one and a teal one going off behind it. */
export function fireworksCard(shell: Painter): Painter {
  const flat = (u: number, v: number, reach: number, color: number, kind: number, index: number): Lit =>
    layOut({ face: 4, u, v, reach, color, kind }, index, { n: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] });
  const bursts = [flat(-11, -9, 11, 1, 0, 41), flat(10, 11, 10, 2, 0, 42), flat(-10, 12, 5, 4, 3, 43), flat(2.5, -1.5, 17.5, 0, 0, 40)];
  const sum = [0, 0, 0];
  return cardWith(shell, (x, y, under) => {
    const k = inRoundel(x, y);
    if (k <= 0) return under;
    sum[0] = sum[1] = sum[2] = 0;
    for (const lit of bursts) {
      const dx = x - lit.b.u;
      const dy = y - lit.b.v;
      const given = burstAt(lit, dx, dy, Math.hypot(dx, dy), FIREWORKS_SHELL_SOFT, 1, 1);
      for (let c = 0; c < 3; c++) sum[c] += lit.light[c] * given.color + given.white;
    }
    const px = exposed(SKY_LIGHT, sum, 0.9);
    return [0, 1, 2].map((c) => Math.round(under[c] + (px[c] - under[c]) * k)) as Rgb;
  });
}
