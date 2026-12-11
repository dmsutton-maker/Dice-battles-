// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * RAINDROP: the level 20 FREE die of the season "Rumble & Rain"
 * (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * RAIN ON A WINDOW, ON A DIE. The shell is a pane of rain-grey blue glass
 * with a little mist on it, and water has run down it: a few big beads
 * of water sit on the corners of the die (one bead is the same bead seen
 * from each of the three sides that meet there), middling and small ones
 * are scattered between, and thin trickles run from some of them over an
 * edge to a smaller bead below.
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
 * is a polyline walked over the surface of the cube, crossing an edge
 * where it meets one, drawn with the same lit side and shaded side.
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
const MIST_LIGHT = rgb('#8cb7ca'); // mist on the glass
const MIST_DARK = rgb('#477690'); // clear glass between the mist
const CLEAR = rgb('#4b83a1'); // the inside of a bead
const RIM = rgb('#1b4561'); // the far rim of a bead, the ring round a sticker
const SHADE = rgb('#355f78'); // the shadow beside a bead
const POOL = rgb('#a4d5ea'); // light focused through a bead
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
  /** How wide the thread is where it leaves its bead, in texels either side. */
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

/** Which side a point on the cube lies on, and where on it. */
function sideOf(frames: Frames, p: readonly number[]): { f: number; u: number; v: number } {
  const ax = Math.abs(p[0]);
  const ay = Math.abs(p[1]);
  const az = Math.abs(p[2]);
  const f = ax >= ay && ax >= az ? (p[0] >= 0 ? 0 : 1) : ay >= az ? (p[1] >= 0 ? 2 : 3) : p[2] >= 0 ? 4 : 5;
  return { f, u: dot3(p, frames[f].u), v: dot3(p, frames[f].v) };
}

/**
 * Walk a path over the surface of the cube: from `p`, which lies on the
 * side with normal `normal`, along `dir` (a direction lying in that
 * side) for `length` texels, turning a little at every step and carrying
 * on round any edge it meets, the way water runs round the edge of a
 * pane. Returns the corners of the path.
 */
function runOver(rand: () => number, p: V3, normal: V3, dir: V3, length: number): V3[] {
  const path: V3[] = [[p[0], p[1], p[2]]];
  let at: V3 = [p[0], p[1], p[2]];
  let n: V3 = [normal[0], normal[1], normal[2]];
  let d: V3 = unit(dir);
  let left = length;
  for (let guard = 0; guard < 40 && left > 0.01; guard++) {
    // Wander: turn about the side's normal by a few degrees.
    const turn = (rand() - 0.5) * 0.6;
    const cross: V3 = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
    d = unit([d[0] * Math.cos(turn) + cross[0] * Math.sin(turn), d[1] * Math.cos(turn) + cross[1] * Math.sin(turn), d[2] * Math.cos(turn) + cross[2] * Math.sin(turn)]);
    const step = Math.min(left, 6 + rand() * 3);
    // How far to the nearest edge along d, if it is nearer than the step.
    let toEdge = Infinity;
    let edgeAxis = -1;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(n[a]) > 0.5 || Math.abs(d[a]) < 1e-6) continue;
      const dist = ((d[a] > 0 ? H : -H) - at[a]) / d[a];
      if (dist < toEdge) {
        toEdge = dist;
        edgeAxis = a;
      }
    }
    if (toEdge > step) {
      at = [at[0] + d[0] * step, at[1] + d[1] * step, at[2] + d[2] * step];
      path.push([at[0], at[1], at[2]]);
      left -= step;
    } else {
      // To the edge, then down the next side: the part of d that was heading
      // out over the edge now heads away from it, back along the side we left.
      const e: V3 = [at[0] + d[0] * toEdge, at[1] + d[1] * toEdge, at[2] + d[2] * toEdge];
      e[edgeAxis] = d[edgeAxis] > 0 ? H : -H;
      path.push([e[0], e[1], e[2]]);
      left -= toEdge;
      const out = Math.abs(d[edgeAxis]);
      const nd: V3 = [d[0], d[1], d[2]];
      nd[edgeAxis] = 0;
      for (let a = 0; a < 3; a++) if (Math.abs(n[a]) > 0.5) nd[a] = -n[a] * out;
      const nn: V3 = [0, 0, 0];
      nn[edgeAxis] = Math.sign(d[edgeAxis]);
      n = nn;
      d = unit(nd);
      at = e;
    }
  }
  return path;
}

/**
 * The beads and trickles on the die. Deterministic, so the shelf and
 * the table show the same die. Big beads on the corners, middling and
 * small ones between, never under the ring round a sticker.
 */
export function buildRain(frames: Frames): Rain {
  const rand = seeded(5309);
  const drops: Drop[] = [];
  const trickles: Trickle[] = [];
  // Points along every trickle laid down so far, so a small bead keeps off them.
  const threads: V3[] = [];
  /** Is there room for a bead of radius r at c? A bead may touch the ring round a sticker, and a big one may sit over a trickle's start. */
  const room = (c: readonly number[], r: number, gap = 0.9, overThreads = false) => {
    if (!clearOfStickers(frames, c, r * 0.5)) return false;
    if (!overThreads) for (const t of threads) if (Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2]) < r * 0.8 + 1.2) return false;
    for (const o of drops) {
      if (Math.hypot(c[0] - o.c[0], c[1] - o.c[1], c[2] - o.c[2]) < (r + o.r) * gap) return false;
    }
    return true;
  };
  const add = (c: V3, r: number) => drops.push({ c, r, l: lightAlong(c) });

  // Trickles first, while there is room for them: each starts at a bead near
  // an edge, runs over the edge and ends in a small bead.
  for (let t = 0; t < 4000 && trickles.length < 6; t++) {
    const f = Math.floor(rand() * 6);
    const F = frames[f];
    const u = (rand() - 0.5) * 2 * H;
    const v = (rand() - 0.5) * 2 * H;
    // The nearer edge of the side, and how far the bead is from it.
    const useU = H - Math.abs(u) < H - Math.abs(v);
    const side = Math.sign(useU ? u : v) || 1;
    const away = H - Math.abs(useU ? u : v);
    if (away < 3.5 || away > 13) continue;
    const start = onSide(frames, f, u, v);
    const r0 = 4.2 + rand() * 2.2;
    if (!room(start, r0)) continue;
    const axis = useU ? F.u : F.v;
    const lateral = useU ? F.v : F.u;
    const aim = (rand() - 0.5) * 0.8;
    const dir = unit([
      axis[0] * side * Math.cos(aim) + lateral[0] * Math.sin(aim),
      axis[1] * side * Math.cos(aim) + lateral[1] * Math.sin(aim),
      axis[2] * side * Math.cos(aim) + lateral[2] * Math.sin(aim),
    ]);
    const path = runOver(rand, start, [F.n[0], F.n[1], F.n[2]], dir, away / Math.cos(aim) + 10 + rand() * 11);
    if (path.length < 3) continue;
    const end = path[path.length - 1];
    if (!path.every((p) => clearOfStickers(frames, p, 0.5))) continue;
    // Keep off the other trickles and beads.
    const crowded = path.some((p, i) => i > 0 && (drops.some((o) => Math.hypot(p[0] - o.c[0], p[1] - o.c[1], p[2] - o.c[2]) < o.r * 0.95 + 1) || threads.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 3)));
    if (crowded) continue;
    const rEnd = 2.6 + rand() * 1.4;
    if (!room(end, rEnd, 0.8)) continue;
    add(start, r0);
    add([end[0], end[1], end[2]], rEnd);
    const pieces: Trickle['pieces'] = [];
    let total = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (length < 0.05) continue;
      pieces.push({ a, b, start: total, length });
      total += length;
    }
    for (const pc of pieces) for (let k = 0; k <= pc.length; k += 2) {
      const g = k / pc.length;
      threads.push([pc.a[0] + (pc.b[0] - pc.a[0]) * g, pc.a[1] + (pc.b[1] - pc.a[1]) * g, pc.a[2] + (pc.b[2] - pc.a[2]) * g]);
    }
    trickles.push({ pieces, total, half: Math.max(1.3, Math.min(2.3, r0 * 0.32)) });
  }

  // The corners: eight big beads, each a few texels in from its corner along one
  // of its three sides, as big as the room allows.
  const sizes = [12.4, 10.6, 11.6, 10, 12, 10.4, 11.2, 10.2];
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
      // A bead a trickle starts or ends in, which this one would cover whole, is swallowed by it.
      const swallowed = drops.filter((o) => Math.hypot(c[0] - o.c[0], c[1] - o.c[1], c[2] - o.c[2]) < (r + o.r) * 0.9);
      if (swallowed.every((o) => Math.hypot(c[0] - o.c[0], c[1] - o.c[1], c[2] - o.c[2]) < r * 0.7) && clearOfStickers(frames, c, r * 0.45)) {
        for (const o of swallowed) drops.splice(drops.indexOf(o), 1);
        add(c, r);
        break;
      }
      r = Math.max(6.5, r * 0.99);
    }
  }

  // Middling beads, and a scatter of small ones to fill what is left.
  const place = (count: number, rMin: number, rMax: number, bias: number, attempts: number) => {
    let placed = 0;
    for (let t = 0; t < attempts && placed < count; t++) {
      const f = (drops.length + t) % 6;
      const r = rMin + Math.pow(rand(), bias) * (rMax - rMin);
      const c = onSide(frames, f, (rand() - 0.5) * 2 * H, (rand() - 0.5) * 2 * H);
      if (!room(c, r)) continue;
      add(c, r);
      placed++;
    }
  };
  place(16, 4.8, 8.6, 1.0, 1500);
  place(26, 2, 3.8, 1.4, 2500);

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
  c = mix(c, RIM, smoothstep(0.66, 1, rho) * (0.78 - 0.38 * facing));
  // The light the bead focuses: a bright pool on the far side.
  const far = s + 0.4;
  c = mix(c, POOL, Math.exp(-(far * far + w * w * 1.6) / 0.1) * 0.85);
  // A thin lit lip on the side toward the light.
  c = mix(c, GLINT, smoothstep(0.7, 0.88, rho) * smoothstep(1.02, 0.92, rho) * smoothstep(0.15, 0.75, facing) * 0.6);
  // The glint itself: a short bright stroke along the lit rim.
  const g = (s - 0.5) / 0.19;
  const gw = w / 0.3;
  c = mix(c, GLINT, Math.exp(-(g * g + gw * gw)));
  // And a pin-prick of reflection on the dark side of the larger ones.
  if (r > 5.5) {
    const h = (s + 0.62) / 0.07;
    const hw = w / 0.1;
    c = mix(c, GLINT, Math.exp(-(h * h + hw * hw)) * 0.55);
  }
  return mix(px, c, inside);
}

/** The painter's tables, built the first time it is asked: it costs nothing until a die is shown. */
export function makeRaindropPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  let rain: Rain | null = null;
  /** The beads and trickle pieces that reach each side, by side. */
  let dropsOn: Drop[][] = [];
  let piecesOn: { piece: Trickle['pieces'][number]; trickle: Trickle }[][] = [];
  const build = () => {
    rain = buildRain(kit.FACE_FRAMES);
    dropsOn = [0, 1, 2, 3, 4, 5].map((f) => rain!.drops.filter((d) => farFromSide(kit.FACE_FRAMES, f, d.c) < d.r * 1.55 + 1));
    piecesOn = [0, 1, 2, 3, 4, 5].map((f) =>
      rain!.trickles.flatMap((trickle) =>
        trickle.pieces.filter((p) => farFromSide(kit.FACE_FRAMES, f, p.a) < 5 || farFromSide(kit.FACE_FRAMES, f, p.b) < 5).map((piece) => ({ piece, trickle })),
      ),
    );
  };
  return (x, y) => {
    if (!rain) build();
    const P = kit.sheetToCube(x, y);
    const f = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[f];
    // The pane: grey blue with mist on it, clearer in places.
    let px = BODY;
    const mist = fbm(kit.cubeNoise, [P[0] + 5, P[1] + 13, P[2] + 3], [32, 16, 8], [1, 0.6, 0.3]);
    px = mix(px, MIST_LIGHT, smoothstep(0.02, 0.5, mist) * 0.7);
    px = mix(px, MIST_DARK, smoothstep(-0.02, -0.5, mist) * 0.6);
    // Fine beading of mist, a speck here and there.
    px = mix(px, MIST_LIGHT, smoothstep(0.78, 0.95, kit.cubeNoise([P[0] + 41, P[1] + 7, P[2] + 17], 2.2)) * 0.3);
    // The pane is lighter toward the light and shaded away from it, so each side of the die has its own light.
    const tone = dot3(P, LIGHT) / (H * 1.3);
    px = mix(px, POOL, Math.max(0, tone) * 0.3);
    px = mix(px, MIST_DARK, Math.max(0, -tone) * 0.5);
    // A glare across the glass, as on a window: one broad soft band and a thin one beside it.
    const glare = dot3(P, GLARE);
    px = mix(px, GLINT, smoothstep(5.5, 1.5, Math.abs(glare - 9)) * 0.2 + smoothstep(1.8, 0.4, Math.abs(glare - 19)) * 0.16);
    // The glass catches the light along its edges.
    const sorted = [Math.abs(P[0]), Math.abs(P[1]), Math.abs(P[2])].sort((a, b) => a - b);
    px = mix(px, POOL, smoothstep(3.2, 0, H - sorted[1]) * 0.22);

    // Trickles, under the beads.
    for (const { piece, trickle } of piecesOn[f]) {
      const ex = piece.b[0] - piece.a[0];
      const ey = piece.b[1] - piece.a[1];
      const ez = piece.b[2] - piece.a[2];
      const px0 = P[0] - piece.a[0];
      const py0 = P[1] - piece.a[1];
      const pz0 = P[2] - piece.a[2];
      const t = Math.max(0, Math.min(1, (px0 * ex + py0 * ey + pz0 * ez) / (piece.length * piece.length || 1)));
      const ox = px0 - ex * t;
      const oy = py0 - ey * t;
      const oz = pz0 - ez * t;
      const dist = Math.hypot(ox, oy, oz);
      const along = (piece.start + t * piece.length) / trickle.total;
      const half = trickle.half * (1 - 0.5 * along) * (1 + 0.22 * Math.sin((piece.start + t * piece.length) * 0.9 + trickle.total));
      if (dist > half * 3.6) continue;
      const u = dist / half;
      // The bead wiped the mist away as it ran: clearer glass beside the thread.
      px = mix(px, MIST_DARK, smoothstep(3.6, 1.2, u) * (1 - 0.6 * along) * 0.55);
      if (u > 2.3) continue;
      // Which side of the thread the light is on.
      const lit = dist > 1e-4 ? (ox * LIGHT[0] + oy * LIGHT[1] + oz * LIGHT[2]) / dist : 0;
      const body = smoothstep(1.12, 0.85, u);
      let c = mix(CLEAR, RIM, smoothstep(0.5, 1, u) * (0.55 - 0.3 * lit));
      c = mix(c, GLINT, smoothstep(0.2, 0.55, u) * smoothstep(1, 0.8, u) * Math.max(0, lit) * 0.75);
      c = mix(c, POOL, (1 - u) * 0.25);
      const shadow = smoothstep(2.2, 1, u) * (1 - body) * smoothstep(0.2, -0.6, lit);
      px = mix(px, SHADE, shadow * 0.5);
      px = mix(px, c, body);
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
    px = mix(px, RIM, smoothstep(r * 1.29, r * 1.22, dc) * 0.88);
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
        const half = 2.1 - 0.8 * t;
        const u = dist / half;
        const lit = dist > 1e-4 ? (ox * light[0] + oy * light[1]) / dist : 0;
        const body = smoothstep(1.12, 0.85, u);
        let c = mix(CLEAR, RIM, smoothstep(0.5, 1, u) * (0.55 - 0.3 * lit));
        c = mix(c, GLINT, smoothstep(0.2, 0.55, u) * smoothstep(1, 0.8, u) * Math.max(0, lit) * 0.75);
        px = mix(px, SHADE, smoothstep(2.2, 1, u) * (1 - body) * smoothstep(0.2, -0.6, lit) * 0.5);
        px = mix(px, c, body);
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
