// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * RAINDROP: the level 20 FREE die of the season "Rumble & Rain"
 * (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * RAIN ON A WINDOW, ON A DIE. The shell is a pane of rain-grey blue glass,
 * FOGGED, so it is pale, and the water on it is clear and darker than
 * the pane: a big bead sits on every corner of the die (one bead is the
 * same bead seen from each of the three sides that meet there), a few
 * middling and small ones lie between, and from six of the corner beads
 * a trickle runs along the band of glass beside an edge, over the edge
 * part way, to a smaller bead near the next corner.
 *
 * FEWER AND BIGGER, since the review of 12 Dec 2026. The first version
 * had sixty beads and trickles a texel wide: at phone size the glass was
 * beaded all over and it read as a bubbly ice cube. The only glass a
 * side has is the band between the ring round its sticker and its
 * edges, so that is where the trickles run, about three texels either
 * side, and the beads are kept few enough to leave a pane to see.
 *
 * EVERY DROP IS A BALL OF WATER SITTING ON THE CUBE. Its centre is a
 * point on the die and what is painted is a function of how far the
 * texel is from that point IN SPACE, so a drop that lies across an edge
 * or a corner comes out whole and the design is one design round the
 * die. The die is unlit, so the light is painted in, from ONE direction
 * for the whole die (LIGHT): each bead has a white glint on the side
 * toward it, a bright pool of focused light on the side away from it, a
 * thin lit lip, a dark rim on the far side and a soft shadow beside it,
 * which is what makes it a lump of water and not a blue dot. A trickle
 * is a run of straight pieces lying on the cube, with a corner on the
 * edge where it goes over one, and is shaded by how far a texel is from
 * it in space: a bright lip toward the light, a dark rim and a shadow
 * away from it (shadeTrickle).
 *
 * NOTHING HERE HAS AN UP: a die comes to rest on any side, and the light
 * is fixed to the die, so a side that ends up underneath is simply lit
 * from another corner, as a die lit from one side would be. The one
 * place a die has an up is its shelf card: the card turns the front
 * side the right way up (CARD_SAMPLERS in patterns.ts) and paints a
 * large bead in the middle, where the colour sticker would be.
 *
 * THE COLOURS KEEP CLEAR OF THE STICKERS. The glass is a grey blue, well
 * apart from the Blue face in lightness and in how much colour it has,
 * and the glint is a white a little blue, never yellow
 * (tests/diceRaindrop.test.ts reads every hex written in this file).
 */

/** The tools of patterns.ts a painter in its own file is handed. */
export interface PaintKit {
  /** A sheet position to the point on the cube, -32..32 on each axis. */
  sheetToCube: typeof sheetToCube;
  /** Which side a cube point is on, in three.js face order. */
  cubeFace: typeof cubeFace;
  /** Each side's normal and its u and v axes. */
  FACE_FRAMES: typeof FACE_FRAMES;
  /** Value noise of the point in space: seamless over every edge. */
  cubeNoise: typeof cubeNoise;
  StickerSheet: typeof StickerSheet;
  scatterStickers: typeof scatterStickers;
  STICKER_FRACTION: number;
}

type Rgb = [number, number, number];
type V3 = [number, number, number];
type Frames = PaintKit['FACE_FRAMES'];
const SIZE = 64;
const H = SIZE / 2;
const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
};
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const dot3 = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Octaves of the kit's noise, centred on zero. Periods in texels. */
const fbm = (noise: PaintKit['cubeNoise'], P: readonly number[], periods: readonly number[], weights: readonly number[]) => {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < periods.length; i++) {
    sum += (noise(P, periods[i]) - 0.5) * 2 * weights[i];
    total += weights[i];
  }
  return sum / total;
};
const unit = (v: readonly number[]): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

// Colours parsed once: a painter runs 4,096 times a side.
const BODY = rgb('#5f8fa8'); // the pane, rain-grey blue
const MIST_LIGHT = rgb('#a6cad9'); // mist on the glass: the pane is fogged, and the water on it is clear and darker
const MIST_DARK = rgb('#477690'); // clear glass between the mist
const CLEAR = rgb('#3d7390'); // the inside of a bead: darker than the pane, so a bead is a lump and not a ring
const RIM = rgb('#1b4561'); // the far rim of a bead
const RING = rgb('#2f6784'); // the ring round a sticker: deep, but glass, not navy
const SHADE = rgb('#355f78'); // the shadow beside a bead
const POOL = rgb('#b4def0'); // light focused through a bead
const GLINT = rgb('#f4fbff'); // the shine on the lit side

/** Where the light comes from, for the whole die: up, to the left, a little toward the front. */
export const LIGHT: V3 = unit([-0.58, 0.64, 0.2]);

/** The way the glare lies: it is a band across the die, at right angles to this. */
const GLARE: V3 = unit([0.62, 0.55, -0.56]);

/** How far from the middle of a side the ring round its sticker reaches. */
export const RING_OUT = 0.33 * SIZE * 1.3;

/**
 * One bead of water. `c` is its centre on the cube, `r` its radius in
 * texels, `l` the direction of the light along the glass where it sits.
 */
export interface Drop {
  c: V3;
  r: number;
  l: V3;
}

/** A trickle: a run of short straight pieces lying on the cube. Each piece knows how far along the trickle it starts. */
export interface Trickle {
  pieces: { a: V3; b: V3; start: number; length: number }[];
  total: number;
  /** How wide the trickle is where it leaves its bead, in texels either side. */
  half: number;
}

export interface Rain {
  drops: Drop[];
  trickles: Trickle[];
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The light along the glass at a point of the cube: LIGHT without its part through the surface. */
function lightAlong(c: readonly number[]): V3 {
  const m = Math.max(Math.abs(c[0]), Math.abs(c[1]), Math.abs(c[2]));
  // The surface's normal: a side's own, and at an edge or a corner the mean of those that meet.
  const n = unit([
    Math.abs(c[0]) > m - 0.5 ? Math.sign(c[0]) : 0,
    Math.abs(c[1]) > m - 0.5 ? Math.sign(c[1]) : 0,
    Math.abs(c[2]) > m - 0.5 ? Math.sign(c[2]) : 0,
  ]);
  const k = dot3(LIGHT, n);
  return unit([LIGHT[0] - n[0] * k, LIGHT[1] - n[1] * k, LIGHT[2] - n[2] * k]);
}

/** How far a point of space is from the nearest point of side `f`, in texels. */
function farFromSide(frames: Frames, f: number, p: readonly number[]): number {
  const F = frames[f];
  const u = Math.max(-H, Math.min(H, dot3(p, F.u)));
  const v = Math.max(-H, Math.min(H, dot3(p, F.v)));
  const nrm = dot3(p, F.n) - H;
  const du = dot3(p, F.u) - u;
  const dv = dot3(p, F.v) - v;
  return Math.hypot(du, dv, nrm);
}

/** Is a point of the glass clear of the ring round every sticker, by `margin` texels? */
function clearOfStickers(frames: Frames, p: readonly number[], margin: number): boolean {
  for (let f = 0; f < 6; f++) {
    const F = frames[f];
    const d = Math.hypot(p[0] - F.n[0] * H, p[1] - F.n[1] * H, p[2] - F.n[2] * H);
    if (d < RING_OUT + margin) return false;
  }
  return true;
}

/** A point on the cube at `u, v` texels from the middle of side `f`. */
function onSide(frames: Frames, f: number, u: number, v: number): V3 {
  const F = frames[f];
  return [F.n[0] * H + F.u[0] * u + F.v[0] * v, F.n[1] * H + F.u[1] * u + F.v[1] * v, F.n[2] * H + F.u[2] * u + F.v[2] * v];
}

/**
 * The six trickles: each leaves the bead on one corner of the die and
 * runs along the band of glass beside an edge toward the next corner,
 * starting on one of the two sides that meet at that edge and crossing
 * to the other on the way. `from` is the corner (a sign on each axis),
 * `along` the axis the edge lies on, `a` and `b` the axes of the two
 * sides' normals: the trickle starts on side `a` and ends on side `b`.
 * Four run the same way round the die and two across it, so every side
 * of the die has two, and no two share an edge.
 */
const RUNS: readonly { from: V3; along: number; a: number; b: number }[] = [
  { from: [1, 1, 1], along: 2, a: 0, b: 1 },
  { from: [1, -1, -1], along: 2, a: 1, b: 0 },
  { from: [-1, -1, 1], along: 2, a: 0, b: 1 },
  { from: [-1, 1, -1], along: 2, a: 1, b: 0 },
  { from: [-1, 1, 1], along: 0, a: 2, b: 1 },
  { from: [-1, -1, -1], along: 0, a: 1, b: 2 },
];

/** How far along its edge a trickle starts: inside the bead on its corner. */
const RUN_START = 4;

/**
 * The beads and trickles on the die. Deterministic, so the shelf and
 * the table show the same die. Big beads on the corners, a trickle
 * from six of them along the glass beside an edge, middling and small
 * beads between, never under the ring round a sticker.
 */
export function buildRain(frames: Frames): Rain {
  const rand = seeded(5309);
  const drops: Drop[] = [];
  const trickles: Trickle[] = [];
  // Points along every trickle laid down so far, so a bead keeps off them.
  const threads: { p: V3; half: number }[] = [];
  /** Is there room for a bead of radius r at c? A bead may touch the ring round a sticker, and the bead a trickle ends in sits on it. */
  const room = (c: readonly number[], r: number, gap = 0.9, overThreads = false) => {
    if (!clearOfStickers(frames, c, r * 0.5)) return false;
    if (!overThreads) for (const t of threads) if (Math.hypot(c[0] - t.p[0], c[1] - t.p[1], c[2] - t.p[2]) < r * 0.85 + t.half + 0.6) return false;
    for (const o of drops) {
      if (Math.hypot(c[0] - o.c[0], c[1] - o.c[1], c[2] - o.c[2]) < (r + o.r) * gap) return false;
    }
    return true;
  };
  const add = (c: V3, r: number) => drops.push({ c, r, l: lightAlong(c) });

  // The corners: eight big beads, each a few texels in from its corner along one
  // of its three sides. The biggest are on the corners a trickle leaves from.
  const sizes = [11.8, 10.6, 11, 10.2, 11.4, 8.2, 8.6, 10.8];
  let k = 0;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const corner: V3 = [sx * H, sy * H, sz * H];
    let r = sizes[k++];
    for (let tries = 0; tries < 160; tries++) {
      const f = [sx > 0 ? 0 : 1, sy > 0 ? 2 : 3, sz > 0 ? 4 : 5][Math.floor(rand() * 3)];
      const F = frames[f];
      const a = 0.5 + rand() * 5;
      const b = 0.5 + rand() * 5;
      // Inward from the corner along the side's two axes.
      const c: V3 = [corner[0], corner[1], corner[2]];
      const uSign = -Math.sign(dot3(corner, F.u));
      const vSign = -Math.sign(dot3(corner, F.v));
      for (let i = 0; i < 3; i++) c[i] += F.u[i] * uSign * a + F.v[i] * vSign * b;
      if (clearOfStickers(frames, c, r * 0.45)) {
        add(c, r);
        break;
      }
      r = Math.max(6.5, r * 0.99);
    }
  }

  // The trickles. A position on one is `t` texels along the edge from the
  // corner and `w` texels from the edge: on the first side while w is
  // under zero, on the second once it is over.
  for (const run of RUNS) {
    const heading = -run.from[run.along];
    const at = (t: number, w: number): V3 => {
      const p: V3 = [run.from[0] * H, run.from[1] * H, run.from[2] * H];
      p[run.along] += heading * t;
      if (w < 0) p[run.b] += run.from[run.b] * w;
      else p[run.a] -= run.from[run.a] * w;
      return p;
    };
    const wa = -(5 + rand() * 2.5);
    const wb = 4.5 + rand() * 2.5;
    const cross = 0.4 + rand() * 0.2;
    const phase = rand() * Math.PI * 2;
    const half = 2.9 + rand() * 0.3;
    const rEnd = 4.3 + rand() * 0.9;
    const longest = 47 - rand() * 5;
    // The bead it ends in may run into the bead on the next corner, as two drops that have met: more so if there is no room otherwise.
    for (let attempt = 0; attempt < 20; attempt++) {
      const length = attempt < 9 ? longest - attempt * 1.5 : longest - (attempt - 9) * 1;
      const gap = attempt < 9 ? 0.62 : 0.4;
      if (length < 35) continue;
      // Where the trickle lies: it keeps to its first side, wanders a little, and goes over the edge part way along.
      const line: [number, number][] = [];
      const steps = Math.ceil(length / 1.5);
      for (let i = 0; i <= steps; i++) {
        const g = i / steps;
        const t = RUN_START + length * g;
        let w = wa + (wb - wa) * smoothstep(cross - 0.24, cross + 0.24, g) + Math.sin(g * Math.PI * 2 + phase) * Math.sin(g * Math.PI) * 0.6;
        // Beside the middle of an edge the band of glass is narrow: keep off the ring round the sticker.
        // Further off it toward the end, where the bead it ends in needs the room too.
        const reach = RING_OUT + 0.8 + rEnd * 0.55 * smoothstep(0.75, 1, g);
        const across = Math.abs(t - H);
        const most = across >= reach ? 8 : Math.min(8, H - Math.sqrt(reach * reach - across * across));
        w = Math.max(-most, Math.min(most, w));
        const last = line[line.length - 1];
        // Where it goes over the edge it has a corner ON the edge, so every piece lies flat on one side.
        if (last && last[1] * w < 0) {
          const f = last[1] / (last[1] - w);
          line.push([last[0] + (t - last[0]) * f, 0]);
        }
        line.push([t, w]);
      }
      const path = line.map(([t, w]) => at(t, w));
      const end = path[path.length - 1];
      if (!room(end, rEnd, gap, true)) continue;
      add([end[0], end[1], end[2]], rEnd);
      const pieces: Trickle['pieces'] = [];
      let total = 0;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        if (len < 0.05) continue;
        pieces.push({ a, b, start: total, length: len });
        total += len;
      }
      for (const pc of pieces) for (let d = 0; d <= pc.length; d += 1.5) {
        const g = d / pc.length;
        threads.push({ p: [pc.a[0] + (pc.b[0] - pc.a[0]) * g, pc.a[1] + (pc.b[1] - pc.a[1]) * g, pc.a[2] + (pc.b[2] - pc.a[2]) * g], half });
      }
      trickles.push({ pieces, total, half });
      break;
    }
  }

  // A middling bead and a few small ones on every side, in what glass is left:
  // few enough that there is still a pane between them for the trickles to run on.
  const place = (f: number, count: number, rMin: number, rMax: number, bias: number) => {
    let placed = 0;
    for (let t = 0; t < 400 && placed < count; t++) {
      const r = rMin + Math.pow(rand(), bias) * (rMax - rMin);
      const c = onSide(frames, f, (rand() - 0.5) * 2 * H, (rand() - 0.5) * 2 * H);
      if (!room(c, r)) continue;
      add(c, r);
      placed++;
    }
  };
  for (let f = 0; f < 6; f++) place(f, 1, 4.8, 7.4, 1.0);
  for (let f = 0; f < 6; f++) place(f, 3, 2.6, 4.2, 1.2);

  // The larger beads go down first, so a small bead beside one is drawn over its edge.
  drops.sort((x, y) => y.r - x.r);
  return { drops, trickles };
}

/**
 * One bead of water, shaded. `rho` is how far the texel is from the
 * centre in radii, `s` how far toward the light (-1 to 1 across the
 * bead) and `w` how far across, both in radii. Returns the colour the
 * texel comes to from what was under it.
 */
export function shadeDrop(under: Rgb, rho: number, s: number, w: number, r: number): Rgb {
  const edge = 0.75 / r;
  const inside = smoothstep(1 + edge, 1 - edge, rho);
  let px = under;
  // The shadow the bead throws, a crescent on the side away from the light.
  if (rho > 0.8) {
    const sh = smoothstep(1.12, 0.92, Math.hypot(s + 0.24, w)) * (1 - inside);
    px = mix(px, SHADE, sh * 0.62);
  }
  if (inside <= 0) return px;
  const facing = rho > 0.001 ? s / rho : 0;
  let c = CLEAR;
  // Darker toward the rim, most on the side away from the light.
  c = mix(c, RIM, smoothstep(0.6, 1, rho) * (0.88 - 0.3 * facing));
  // The light the bead focuses: a bright pool on the far side.
  const far = s + 0.4;
  c = mix(c, POOL, Math.exp(-(far * far + w * w * 1.3) / 0.17) * 0.95);
  // A thin lit lip on the side toward the light.
  c = mix(c, GLINT, smoothstep(0.7, 0.88, rho) * smoothstep(1.02, 0.92, rho) * smoothstep(0.15, 0.75, facing) * 0.6);
  // The glint itself: a short bright stroke along the lit rim.
  const g = (s - 0.5) / 0.24;
  const gw = w / 0.38;
  c = mix(c, GLINT, Math.exp(-(g * g + gw * gw)));
  // And a pin-prick of reflection on the dark side of the larger ones.
  if (r > 5.5) {
    const h = (s + 0.62) / 0.07;
    const hw = w / 0.1;
    c = mix(c, GLINT, Math.exp(-(h * h + hw * hw)) * 0.55);
  }
  return mix(px, c, inside);
}

/**
 * One texel of a trickle, shaded like a bead drawn out long. `u` is how
 * far the texel is from the middle of the trickle in half-widths, `lit`
 * how far its side of the trickle faces the light (-1 to 1), `fade` how
 * much of the mist beside it the water wiped away (1 by the bead it
 * left, less further on). A bright lip on the side toward the light, a
 * dark rim and a shadow on the other, and light let through between.
 */
export function shadeTrickle(under: Rgb, u: number, lit: number, fade: number): Rgb {
  if (u > 2.1) return under;
  // The water wiped the mist away as it ran: clearer glass beside it.
  let px = mix(under, MIST_DARK, smoothstep(2.1, 1.2, u) * fade * 0.75);
  const body = smoothstep(1.1, 0.88, u);
  // Its shadow, on the side away from the light.
  px = mix(px, SHADE, smoothstep(1.7, 1, u) * (1 - body) * smoothstep(0.1, -0.7, lit) * 0.75);
  if (body <= 0) return px;
  // Across the trickle: -1 at its edge toward the light, 1 at the edge away from it.
  const across = -lit * u;
  let c = CLEAR;
  // The light it lets through, pooled on the far side.
  const far = (across - 0.38) / 0.26;
  c = mix(c, POOL, Math.exp(-far * far) * 0.4);
  // The dark rim: heavy on the far side, a thin line on the lit one.
  c = mix(c, RIM, smoothstep(0.55, 0.98, u) * Math.max(0.45, Math.min(1, 0.6 - 0.5 * lit)));
  // The lit lip: a bright band inside the edge toward the light, broad enough
  // (over a texel) that it does not break into steps where it runs aslant.
  const lip = (across + 0.36) / 0.3;
  c = mix(c, GLINT, Math.exp(-lip * lip) * 0.92);
  return mix(px, c, body);
}

/** The painter's tables, built the first time it is asked: it costs nothing until a die is shown. */
export function makeRaindropPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  let rain: Rain | null = null;
  /** The beads and trickle pieces that reach each side, by side. */
  let dropsOn: Drop[][] = [];
  let tricklesOn: { pieces: Trickle['pieces']; trickle: Trickle }[][] = [];
  const build = () => {
    rain = buildRain(kit.FACE_FRAMES);
    dropsOn = [0, 1, 2, 3, 4, 5].map((f) => rain!.drops.filter((d) => farFromSide(kit.FACE_FRAMES, f, d.c) < d.r * 1.55 + 1));
    tricklesOn = [0, 1, 2, 3, 4, 5].map((f) =>
      rain!.trickles
        .map((trickle) => ({ trickle, pieces: trickle.pieces.filter((p) => farFromSide(kit.FACE_FRAMES, f, p.a) < 9 || farFromSide(kit.FACE_FRAMES, f, p.b) < 9) }))
        .filter((t) => t.pieces.length > 0),
    );
  };
  return (x, y) => {
    if (!rain) build();
    const P = kit.sheetToCube(x, y);
    const f = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[f];
    // The pane: grey blue with mist on it, clearer in places.
    let px = mix(BODY, MIST_LIGHT, 0.42);
    const mist = fbm(kit.cubeNoise, [P[0] + 5, P[1] + 13, P[2] + 3], [32, 16, 8], [1, 0.6, 0.3]);
    px = mix(px, MIST_LIGHT, smoothstep(0.02, 0.5, mist) * 0.6);
    px = mix(px, MIST_DARK, smoothstep(-0.05, -0.55, mist) * 0.4);
    // Fine beading of mist, a speck here and there.
    px = mix(px, MIST_LIGHT, smoothstep(0.78, 0.95, kit.cubeNoise([P[0] + 41, P[1] + 7, P[2] + 17], 2.2)) * 0.3);
    // The pane is lighter toward the light and shaded away from it, so each side of the die has its own light.
    const tone = dot3(P, LIGHT) / (H * 1.3);
    px = mix(px, POOL, Math.max(0, tone) * 0.3);
    px = mix(px, MIST_DARK, Math.max(0, -tone) * 0.38);
    // A glare across the glass, as on a window: one broad soft band and a thin one beside it.
    const glare = dot3(P, GLARE);
    px = mix(px, GLINT, smoothstep(5.5, 1.5, Math.abs(glare - 9)) * 0.2 + smoothstep(1.8, 0.4, Math.abs(glare - 19)) * 0.16);
    // The glass catches the light along its edges.
    const sorted = [Math.abs(P[0]), Math.abs(P[1]), Math.abs(P[2])].sort((a, b) => a - b);
    px = mix(px, POOL, smoothstep(3.2, 0, H - sorted[1]) * 0.22);

    // Trickles, under the beads. The nearest point of the whole trickle is found
    // first and the texel shaded once, so one piece never shades over the next.
    for (const { pieces, trickle } of tricklesOn[f]) {
      let dist = Infinity;
      let ox = 0;
      let oy = 0;
      let oz = 0;
      let run = 0;
      for (const piece of pieces) {
        const ex = piece.b[0] - piece.a[0];
        const ey = piece.b[1] - piece.a[1];
        const ez = piece.b[2] - piece.a[2];
        const px0 = P[0] - piece.a[0];
        const py0 = P[1] - piece.a[1];
        const pz0 = P[2] - piece.a[2];
        const t = Math.max(0, Math.min(1, (px0 * ex + py0 * ey + pz0 * ez) / (piece.length * piece.length || 1)));
        const qx = px0 - ex * t;
        const qy = py0 - ey * t;
        const qz = pz0 - ez * t;
        const d = Math.hypot(qx, qy, qz);
        if (d < dist) {
          dist = d;
          ox = qx;
          oy = qy;
          oz = qz;
          run = piece.start + t * piece.length;
        }
      }
      const along = run / trickle.total;
      // A little narrower as it goes, and never quite even.
      const half = trickle.half * (1 - 0.14 * along) * (1 + 0.07 * Math.sin(run * 0.5 + trickle.total));
      if (dist > half * 2.1) continue;
      // Which side of the trickle the light is on.
      const lit = dist > 1e-4 ? Math.max(-1, Math.min(1, ((ox * LIGHT[0] + oy * LIGHT[1] + oz * LIGHT[2]) / dist) * 1.6)) : 0;
      px = shadeTrickle(px, dist / half, lit, 1 - 0.5 * along);
    }

    // Beads of water.
    for (const d of dropsOn[f]) {
      const qx = P[0] - d.c[0];
      const qy = P[1] - d.c[1];
      const qz = P[2] - d.c[2];
      const dist = Math.hypot(qx, qy, qz);
      const rho = dist / d.r;
      if (rho > 1.55) continue;
      const s = (qx * d.l[0] + qy * d.l[1] + qz * d.l[2]) / d.r;
      const w = Math.sqrt(Math.max(0, rho * rho - s * s));
      px = shadeDrop(px, rho, s, w, d.r);
    }

    // LAST: the ring round the sticker, so its edge reads whatever lies round it.
    const dc = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    const r = kit.STICKER_FRACTION * SIZE;
    px = mix(px, RING, smoothstep(r * 1.29, r * 1.22, dc) * 0.88);
    px = mix(px, GLINT, smoothstep(r * 1.27, r * 1.31, dc) * smoothstep(r * 1.38, r * 1.31, dc) * 0.3);
    return px;
  };
}

/**
 * The shelf card's own touch. The card shows no sticker, so the middle
 * of it, where the die has its colour, gets what the die is about: a
 * big bead of water with a trickle running down from it to a small one,
 * and two more beads beside. The card is the die's front side turned
 * the right way up (CARD_SAMPLERS in patterns.ts), light from the upper left.
 */
export function paintRaindropCard(card: number[]): void {
  // Centre, radius, in card pixels; y runs down.
  const beads: readonly (readonly [number, number, number])[] = [
    [30, 27, 16.5],
    [47, 47, 4.4],
    [15, 46, 3.6],
    [51, 19, 2.7],
    [18, 13, 2.3],
    [31, 57, 3.1],
    [8, 29, 2.2],
    [56, 33, 2.4],
  ];
  const light = unit([-0.62, -0.78, 0]); // up and to the left, in card pixels
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 3;
      let px: Rgb = [card[i], card[i + 1], card[i + 2]];
      // The ring round the sticker is a ring round nothing on the card:
      // clear glass over it, with mist, and the beads go on the glass.
      const dc = Math.hypot(x + 0.5 - H, y + 0.5 - H);
      const wash = smoothstep(29.5, 26.5, dc);
      if (wash > 0) {
        const grain = Math.sin(x * 0.37 + y * 0.21) * Math.sin(x * 0.13 - y * 0.29) + Math.sin(x * 0.71 + y * 0.53) * 0.35;
        let glass = mix(BODY, MIST_LIGHT, smoothstep(-0.2, 0.8, grain) * 0.6);
        glass = mix(glass, MIST_DARK, smoothstep(-0.2, -1.1, grain) * 0.5);
        glass = mix(glass, POOL, smoothstep(-12, 22, -(x - H) * light[0] * 0.8 - (y - H) * light[1] * 0.8) * 0.18);
        px = mix(px, glass, wash);
      }
      // A trickle from the big bead down to a small one below it.
      {
        const ax = 34;
        const ay = 41;
        const bx = 47;
        const by = 47;
        const ex = bx - ax;
        const ey = by - ay;
        const t = Math.max(0, Math.min(1, ((x + 0.5 - ax) * ex + (y + 0.5 - ay) * ey) / (ex * ex + ey * ey)));
        const ox = x + 0.5 - ax - ex * t;
        const oy = y + 0.5 - ay - ey * t;
        const dist = Math.hypot(ox, oy);
        const half = 2.9 - 0.6 * t;
        const lit = dist > 1e-4 ? Math.max(-1, Math.min(1, ((ox * light[0] + oy * light[1]) / dist) * 1.6)) : 0;
        px = shadeTrickle(px, dist / half, lit, 1);
      }
      for (const [cx, cy, r] of beads) {
        const qx = x + 0.5 - cx;
        const qy = y + 0.5 - cy;
        const rho = Math.hypot(qx, qy) / r;
        if (rho > 1.55) continue;
        const s = (qx * light[0] + qy * light[1]) / r;
        const w = Math.sqrt(Math.max(0, rho * rho - s * s));
        px = shadeDrop(px, rho, s, w, r);
      }
      card[i] = px[0];
      card[i + 1] = px[1];
      card[i + 2] = px[2];
    }
  }
}
