// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';

/**
 * THUNDER: the level 12 Gold die of the season "Rumble & Rain"
 * (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * A STORM, ON A DIE. The shell is dark slate sky. Cloud in two greys
 * is heaped on the corners of the die and banked along some of its
 * edges: every billow is a BALL sitting on an edge or a corner, so it
 * is the same puff seen from each side it touches, and a cloud is a
 * handful of them drawn as one soft shape, lit from one corner of the
 * die, with a pale lip along its scalloped edge and along each billow
 * that stands in front of another (the lip is what says "cloud" on a
 * die the size of a fingertip; without it the banks on the far side
 * from the light were grey lumps). Three forks of lightning run
 * through the sky between the clouds. A fork is a jagged line drawn ON
 * THE DIE: it wanders from one side to the next over the edge between
 * them, turns at a corner along another edge, and splits there or on
 * the way.
 *
 * The forks are painted a quiet pale blue, a shade under the white-blue
 * they are lit to, so a strike is SEEN. What makes them crackle is
 * thunderGlow.ts, which lights them on the GPU: it asks `thunderForkAt`
 * below how far along which fork every texel is, the same function the
 * paint draws them from, so the light cannot sit beside the line.
 *
 * NOTHING HERE HAS AN UP. A die comes to rest on any side, and a cloud
 * or a fork of lightning is the same thing any way round. The one
 * place a die has an up is its shelf card: see paintThunderCard.
 *
 * THE COLOURS KEEP CLEAR OF THE STICKERS. Every grey is a blue-grey
 * far below Blue and Purple in colour and the lightning is white-blue,
 * not yellow, so it is never read as the Yellow face (the nearest any
 * colour here comes to a face is ΔLab 49; the bar is 12).
 * tests/diceThunder.test.ts reads every hex written in this file.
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
type V3 = readonly [number, number, number];
const SIZE = 64;
const H = SIZE / 2;
const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** A clamped blend. Unrounded: the painter rounds once, at the end. */
const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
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
/**
 * A hash of two whole numbers, 0..1. Whole-number arithmetic only, so
 * the forks and the billows are in exactly the same places on every
 * phone (a hash through Math.sin may differ in its last digit from one
 * JavaScript engine to the next, and here that would move a fork).
 */
function hash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// Colours parsed once: a painter runs 4,096 times a side.
const BODY = rgb('#2e3448');
/** The sky, where it is deepest and where it lifts; and the shadow a cloud throws on it. */
const DEEP = rgb('#1a1f2e');
const MURK = rgb('#3a4159');
/** The two greys of the cloud, the light on the crown of a billow, and the bright lip of one. */
const GREY_LOW = rgb('#4b5470');
const GREY_HIGH = rgb('#6f7a9c');
const GREY_LIT = rgb('#a3aecb');
const LIP = rgb('#c9d3e8');
/** A fork at rest, the electric blue round it, and a fork alight (the plan's white-blue) with its white heart. */
const FORK_QUIET = rgb('#aec0ee');
const FORK_HALO = rgb('#5a72b4');
const FORK_LIT = rgb('#d8e8ff');
const FORK_HOT = rgb('#f2f7ff');
/** The rim round each colour sticker. */
const RIM = rgb('#12151f');
const RIM_LIP = rgb('#5c6684');

// ── The sides of the die ────────────────────────────────────────────

/** Each side's outward normal, in three.js face order (the order of FACE_FRAMES). */
const NORMALS: readonly V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const XP = 0;
const XN = 1;
const YP = 2;
const YN = 3;
const ZP = 4;
const ZN = 5;

/** Which side a cube point is on: the axis it is furthest along (cubeFace's rule). */
function sideOf(P: readonly number[]): number {
  const ax = Math.abs(P[0]);
  const ay = Math.abs(P[1]);
  const az = Math.abs(P[2]);
  if (ax >= ay && ax >= az) return P[0] >= 0 ? 0 : 1;
  if (ay >= az) return P[1] >= 0 ? 2 : 3;
  return P[2] >= 0 ? 4 : 5;
}

// ── The forks ───────────────────────────────────────────────────────

/** How far out from every sticker's middle a fork keeps, in texels: clear of the rim round it. */
const FORK_KEEP = 24.6;
/**
 * How far from a fork's middle its light reaches when it is struck, in
 * texels. Wide on purpose: a strike has to light an AREA of the die,
 * sky and cloud, because a thin line that only turns from pale to
 * white cannot be seen on a die the size of a fingertip.
 */
export const FORK_REACH = 9;
/** How far the electric-blue sheath PAINTED round a quiet fork reaches, in texels. */
const SHEATH = 5.5;
/** How far round a point the forks are looked for: its light's reach, and room to see a second fork coming. */
const SEARCH = FORK_REACH + 3;
/**
 * Where the light of two forks would meet, each gives way: a fork's
 * light is gone where another fork is within SEAM_FROM texels of being
 * as near, and whole where it is SEAM_TO nearer. Two texels side by
 * side can differ by 2 in that measure at most, so with SEAM_FROM at 2
 * no lit texel ever has a lit texel of another fork beside it, and the
 * GPU, which blends neighbouring texels, never blends two forks.
 */
const SEAM_FROM = 2;
const SEAM_TO = 5.5;

/** A corner of a fork: a point on the die, the side it is on, and its place beside the edge it runs along. */
interface Vert {
  p: V3;
  side: number;
  /** The two sides whose edge it runs along, where along that edge, and how far in from it (see `beside`). */
  f: number;
  g: number;
  c: number;
  w: number;
}

/**
 * A point beside the edge two sides share. `c` is where along the edge
 * (the die's own coordinate on the axis the edge runs along, -32..32)
 * and `w` how far in from it: onto side `f` when positive, onto side
 * `g` when negative.
 */
function beside(f: number, g: number, c: number, w: number): Vert {
  const nf = NORMALS[f];
  const ng = NORMALS[g];
  const kf = w >= 0 ? H : H + w;
  const kg = w >= 0 ? H - w : H;
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) p[i] = nf[i] !== 0 ? nf[i] * kf : ng[i] !== 0 ? ng[i] * kg : c;
  return { p, side: w >= 0 ? f : g, f, g, c, w };
}

/** How far in from an edge a fork may swing at `c` along it, before it would reach a sticker's rim. */
function roomBeside(c: number): number {
  return H - Math.sqrt(Math.max(0, FORK_KEEP * FORK_KEEP - c * c));
}

/** A fork never runs exactly along an edge of the die: this far off it at least, in texels. */
const OFF_EDGE = 1.3;

/**
 * One run of a fork along an edge, from `from` to `to`, starting `w0`
 * in from it: a jagged line that wanders from one side of the edge to
 * the other, by steps of uneven length and kinks of uneven width, so
 * it is lightning and not a zig-zag stitch. `swing` is the widest it
 * may go where there is room (toward the corners). `lean` tips it
 * toward side `f` (above 0) or side `g` (below), so that a side with
 * no other fork near it still gets its share of this one.
 */
function run(f: number, g: number, from: number, to: number, seed: number, swing: number, w0: number, lean = 0): Vert[] {
  const out: Vert[] = [beside(f, g, from, w0)];
  const dir = Math.sign(to - from);
  let c = from;
  let w = w0;
  for (let k = 0; ; k++) {
    c += dir * (4 + hash(seed, k) * 5);
    if ((to - c) * dir < 0) break;
    const reach = Math.max(2.8, Math.min(roomBeside(c), swing));
    // A kink: a good way across, either way, kept inside the room there is.
    let jump = (3.2 + hash(seed, k + 40) * 4.5) * (hash(seed, k + 80) < 0.5 ? -1 : 1);
    if (Math.abs(w + jump) > reach) jump = -jump;
    w = Math.max(-reach, Math.min(reach, w + jump));
    if (Math.abs(w) < OFF_EDGE) w = w < 0 ? -OFF_EDGE : OFF_EDGE;
    if (w * lean < 0 && hash(seed, k + 120) < Math.abs(lean)) w = -w;
    out.push(beside(f, g, c, w));
  }
  return out;
}

/**
 * A spur: a short thin branch that leaves a run at one of its corners
 * and dies out, leaning the other way from the line it leaves.
 */
function spur(line: readonly Vert[], at: number, seed: number): { at: number; line: Vert[] } {
  const v = line[at];
  const next = line[Math.min(line.length - 1, at + 1)];
  const dir = Math.sign(next.c - v.c) || 1;
  const lean = next.w > v.w ? -1 : 1;
  const out: Vert[] = [];
  let c = v.c;
  let w = v.w;
  for (let k = 0; k < 2; k++) {
    c += dir * (2.6 + hash(seed, k) * 2.6);
    w += lean * (2.8 + hash(seed, k + 9) * 2.4);
    const reach = Math.min(roomBeside(c), 14);
    w = Math.max(-reach, Math.min(reach, w));
    if (Math.abs(w) < OFF_EDGE) w = lean * OFF_EDGE;
    out.push(beside(v.f, v.g, c, w));
  }
  return { at, line: out };
}

/**
 * Where the straight line from one corner of a fork to the next goes
 * over the edge between their two sides, or null when both are on one
 * side. The second side is laid flat beside the first, as the die's
 * paper net would be, and the line drawn across.
 */
function crossing(a: Vert, b: Vert): V3 | null {
  if (a.side === b.side) return null;
  const nf = NORMALS[a.side];
  const ng = NORMALS[b.side];
  const alpha = H - dot3(a.p, ng);
  const beta = H - dot3(b.p, nf);
  const k = alpha + beta <= 0 ? 0 : alpha / (alpha + beta);
  const c: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const flat = b.p[i] + beta * nf[i] + beta * ng[i];
    c[i] = Math.max(-H, Math.min(H, a.p[i] + (flat - a.p[i]) * k));
  }
  return c;
}

/** One straight piece of a fork, with how far along the fork each end is. */
interface Piece {
  ax: number; ay: number; az: number;
  dx: number; dy: number; dz: number;
  /** 1 / length squared. */
  inv: number;
  /** How far along the fork each end is: texels while building, 0..1 after. */
  s0: number; s1: number;
  /** Half the line's width at each end, in texels. */
  h0: number; h1: number;
  fork: number;
  /** The box no point outside can be within reach of this piece. */
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
}

const PIECES: Piece[] = [];
/** Every place a fork goes over an edge of the die, for the tests. */
const CROSSINGS: { p: V3; fork: number; a: number; b: number }[] = [];

/**
 * Lay a line of corners down as pieces. Returns how far along the fork
 * each corner is, so a branch can start from one of them.
 */
function lay(fork: number, verts: readonly Vert[], from: number, wide: number, thin: number): number[] {
  const pts: V3[] = [verts[0].p];
  const mark: number[] = [0];
  for (let i = 1; i < verts.length; i++) {
    const c = crossing(verts[i - 1], verts[i]);
    if (c) {
      pts.push(c);
      CROSSINGS.push({ p: c, fork, a: verts[i - 1].side, b: verts[i].side });
    }
    pts.push(verts[i].p);
    mark.push(pts.length - 1);
  }
  const at: number[] = [from];
  for (let i = 1; i < pts.length; i++) {
    at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  }
  const length = at[at.length - 1] - from;
  const half = (s: number) => wide + (thin - wide) * ((s - from) / length);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const len2 = dx * dx + dy * dy + dz * dz;
    if (len2 < 1e-6) continue;
    const pad = SEARCH + wide;
    PIECES.push({
      ax: a[0], ay: a[1], az: a[2], dx, dy, dz, inv: 1 / len2,
      s0: at[i - 1], s1: at[i], h0: half(at[i - 1]), h1: half(at[i]), fork,
      x0: Math.min(a[0], b[0]) - pad, x1: Math.max(a[0], b[0]) + pad,
      y0: Math.min(a[1], b[1]) - pad, y1: Math.max(a[1], b[1]) + pad,
      z0: Math.min(a[2], b[2]) - pad, z1: Math.max(a[2], b[2]) + pad,
    });
  }
  return mark.map((m) => at[m]);
}

/** Half the width of a fork's main line where it starts and where it ends, and of a branch. */
const MAIN_WIDE = 1.5;
const MAIN_THIN = 0.85;
const BRANCH_WIDE = 0.9;
const BRANCH_THIN = 0.45;

/**
 * The three forks. Each runs along one edge of the die, turns at a
 * corner along another, and splits there or on the way. Between them
 * they cross every side, and they leave five of the twelve edges
 * alone for the banks of cloud: a fork along every edge would be a
 * frame, not a storm.
 */
const FORK_LENGTHS: number[] = [];
(() => {
  const fork = (main: Vert[], branches: { at: number; line: Vert[] }[]) => {
    const id = FORK_LENGTHS.length;
    const first = PIECES.length;
    const at = lay(id, main, 0, MAIN_WIDE, MAIN_THIN);
    for (const b of branches) lay(id, [main[b.at], ...b.line], at[b.at], BRANCH_WIDE, BRANCH_THIN);
    let length = 0;
    for (let i = first; i < PIECES.length; i++) length = Math.max(length, PIECES[i].s1);
    for (let i = first; i < PIECES.length; i++) {
      PIECES[i].s0 /= length;
      PIECES[i].s1 /= length;
    }
    FORK_LENGTHS.push(length);
  };

  // Out of the top, down the edge between +X and +Z, then along the
  // bottom of +Z; at the corner a branch runs off under +X.
  const a0 = [beside(YP, XP, 14, 7.5), beside(YP, XP, 21, 3.5)];
  const a1 = run(XP, ZP, 25, -22, 11, 12, -6);
  const a2 = run(ZP, YN, 21, -12, 12, 11, 5);
  fork([...a0, ...a1, ...a2], [
    { at: a0.length + a1.length - 1, line: run(XP, YN, 20, 4, 13, 9, 4) },
    spur([...a0, ...a1], a0.length + 1, 15),
    spur([...a0, ...a1], a0.length + 5, 16),
  ]);

  // Along the top of -X, then down the edge between -X and -Z, with a
  // spur off each run.
  const b1 = run(YP, XN, 25, -22, 21, 12, 5);
  const b2 = run(XN, ZN, 21, -16, 22, 11, 5, 0.45);
  fork([...b1, ...b2], [
    spur(b1, 2, 25),
    spur([...b1, ...b2], b1.length + 1, 26),
  ]);

  // Along the bottom of -Z, then up the edge between +X and -Z and
  // over onto the top, where it dies out; at the corner a branch runs
  // off under +X.
  const c1 = run(YN, ZN, -12, 21, 31, 10, 4, 0.5);
  const c2 = run(XP, ZN, -20, 23, 32, 12, -5);
  const c3 = [beside(YP, ZN, 23, 5), beside(YP, ZN, 15, 10), beside(YP, ZN, 11, 6)];
  fork([...c1, ...c2, ...c3], [
    { at: c1.length - 1, line: run(XP, YN, -20, -9, 33, 9, -4) },
    spur([...c1, ...c2], c1.length + 2, 35),
  ]);
})();

/** How many forks there are, and how long each is in texels: for the glow and the tests. */
export const THUNDER_FORKS: readonly number[] = FORK_LENGTHS;
/** Every place a fork goes over an edge of the die: for the tests. */
export const THUNDER_CROSSINGS: readonly { p: V3; fork: number; a: number; b: number }[] = CROSSINGS;

/** The pieces near enough each side to matter to a point on it. */
const PIECES_BY_SIDE: Piece[][] = NORMALS.map((n) =>
  PIECES.filter((q) => {
    const a = q.ax * n[0] + q.ay * n[1] + q.az * n[2];
    const b = (q.ax + q.dx) * n[0] + (q.ay + q.dy) * n[1] + (q.az + q.dz) * n[2];
    return Math.max(a, b) >= H - SEARCH - MAIN_WIDE;
  }),
);

/** Where a point on the die is, measured against the nearest fork. */
export interface ForkPoint {
  /** How far from the middle of the fork's line, in texels. */
  off: number;
  /** Half the width of the line there, in texels. */
  half: number;
  /** How far along the fork: 0 where it starts, 1 at its furthest tip. */
  along: number;
  /** Which fork. */
  fork: number;
  /** How much nearer this fork is than the nearest other fork, in texels: small where two forks' light would meet. */
  clear: number;
}
/** How near each fork comes to the point being asked about. One list, reused: this runs for every texel. */
const NEAR: number[] = [];

/**
 * The nearest fork to a point on the die, or null when none is within
 * `reach` (the reach of its light, unless told less). Measured straight
 * through space, which is the same on both sides of an edge, so a fork
 * (and its light) goes over an edge without a break. Shared by the
 * paint and by the glow map (thunderGlow.ts), so the light cannot sit
 * beside the line.
 */
export function thunderForkAt(P: readonly number[], reach = FORK_REACH): ForkPoint | null {
  let best = reach;
  let found: Piece | null = null;
  let foundT = 0;
  let foundD = 0;
  for (let i = 0; i < FORK_LENGTHS.length; i++) NEAR[i] = Infinity;
  for (const q of PIECES_BY_SIDE[sideOf(P)]) {
    if (P[0] < q.x0 || P[0] > q.x1 || P[1] < q.y0 || P[1] > q.y1 || P[2] < q.z0 || P[2] > q.z1) continue;
    const px = P[0] - q.ax;
    const py = P[1] - q.ay;
    const pz = P[2] - q.az;
    let t = (px * q.dx + py * q.dy + pz * q.dz) * q.inv;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - q.dx * t;
    const ey = py - q.dy * t;
    const ez = pz - q.dz * t;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    // Nearest to the EDGE of a line, so a thin branch does not win over
    // the thick line it leaves just because its middle is a hair nearer.
    const edge = d - (q.h0 + (q.h1 - q.h0) * t);
    if (edge < NEAR[q.fork]) NEAR[q.fork] = edge;
    if (edge < best) {
      best = edge;
      found = q;
      foundT = t;
      foundD = d;
    }
  }
  if (!found) return null;
  let rival = Infinity;
  for (let i = 0; i < FORK_LENGTHS.length; i++) if (i !== found.fork && NEAR[i] < rival) rival = NEAR[i];
  return {
    off: foundD,
    half: found.h0 + (found.h1 - found.h0) * foundT,
    along: found.s0 + (found.s1 - found.s0) * foundT,
    fork: found.fork,
    clear: rival - best,
  };
}

/** How much of a texel `off` from a fork's middle the line itself covers: soft over a texel, never a hard step. */
export function forkLine(f: ForkPoint): number {
  return smoothstep(f.half + 0.6, f.half - 0.35, f.off);
}

/** How much of the sheath painted round a quiet fork reaches a texel: 1 on the line, gone SHEATH out. */
export function forkGlow(f: ForkPoint): number {
  const out = Math.max(0, f.off - f.half);
  const k = Math.max(0, 1 - out / (SHEATH - MAIN_WIDE));
  return k * k * k;
}

/**
 * How much of a STRUCK fork's light reaches a texel: 1 at its middle,
 * falling away gently to nothing FORK_REACH out, and giving way to
 * another fork's light where the two would meet.
 */
export function forkBloom(f: ForkPoint): number {
  const k = Math.max(0, 1 - f.off / FORK_REACH);
  return k * k * smoothstep(SEAM_FROM, SEAM_TO, f.clear);
}

// ── The cloud ───────────────────────────────────────────────────────

/** Where the light on the clouds comes from: one corner of the die, a little off its diagonal. */
const LIGHT: V3 = (() => {
  const v = [-0.55, 0.62, 0.56];
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n] as const;
})();
/** How far a cloud throws its shadow on the sky behind it, in texels. */
const SHADOW_THROW = 3.2;
/** How soft a cloud's edge is, in texels. */
const SOFT = 1.8;
/** How strong the paler rim is on a cloud's edge where it faces away from the light, 0 to 1. */
const LIP_SHADE = 0.3;
/** How strong the lip is on a billow that stands in front of another, inside a cloud, 0 to 1. */
const INNER_LIP = 0.18;
/** How much of the bright lip a cloud keeps on the sides of the die that face away from the light, 0 to 1. */
const FAR_LIP = 0.2;

/** One billow of a cloud: a ball sitting on the die. */
interface Billow {
  x: number; y: number; z: number;
  r: number;
}

/**
 * The banks of cloud along the five edges no fork runs down, each DRAWN,
 * not dealt out: where along its edge every billow sits, how big it is,
 * and how far off the edge it leans (onto the first side when positive).
 *
 * A bank has the outline of a cumulus: one or two BIG billows with small
 * ones at their shoulders, thin at the waist where a sticker leaves it
 * least room, never two alike side by side. A row of billows all of a
 * size is a string of beads however it is shaded (it was the first
 * thing a stranger saw on this die: "segmented sausages"). Three banks
 * run the length of their edge and join the heap on each corner; two
 * stop half way and die into the heap at one end, so the cloud is
 * weather on the die and not a frame round its sides.
 */
const BANKS: readonly { f: number; g: number; billows: readonly (readonly [number, number, number])[] }[] = [
  // Up the edge between -X and +Z from the big cloud at its foot, and gone by the middle.
  { f: XN, g: ZP, billows: [[-18, 9.5, 2], [-8, 6, -1.5], [-1, 3.6, 1]] },
  // Along the top of +Z: a small cloud at the left, clear sky, and a big one to the right.
  { f: YP, g: ZP, billows: [[-22, 7, -1.5], [-13.5, 4.2, 1.5], [0.5, 4.2, -1], [7.5, 8.2, 1.5], [16.5, 4.6, -1.5], [23.5, 8.5, 1]] },
  // Along the top of +X from the corner the first fork leaves, and gone by the middle.
  { f: YP, g: XP, billows: [[22, 8.6, 1.5], [12, 5.2, -1.5], [5, 3.4, 1]] },
  // Along the bottom of -X, the one bank that runs the whole of its edge.
  { f: YN, g: XN, billows: [[17, 9.5, 1.5], [7, 5.2, -1.5], [-1, 6.6, 1], [-9, 4, -1.5], [-16, 5.6, 1.5], [-23, 4.2, -1]] },
  // Along the top of -Z from the corner the third fork dies in, and gone past the middle.
  { f: YP, g: ZN, billows: [[20, 9.2, 1.5], [10, 5, -1.5], [3, 6.2, 1], [-4, 3.6, -1.5], [-9, 2.6, 1]] },
];

/**
 * The clouds. One is heaped on each of the eight corners of the die,
 * where a side has most room round its sticker: some big, some small,
 * no two alike. Along the five edges no fork runs down, the clouds on
 * the two corners are joined into one long bank. Each cloud is a
 * handful of balls drawn as ONE shape: where two overlap only the
 * outline of the pair shows, so a cloud has a scalloped edge and not a
 * heap of discs.
 *
 * THE BALLS SIT ON THE EDGES AND CORNERS OF THE DIE, not beside them.
 * A ball centred on an edge shows on each side as a half disc whose
 * round edge faces the sticker, and on the die as a puff sitting on
 * the edge. One centred a little way into a side pokes a flat-topped
 * cap over the edge onto the next, and a row of those read as stone
 * blocks (they were tried). The few that sit wholly on a side keep
 * clear of its edges for the same reason.
 */
const BILLOWS: Billow[] = (() => {
  const out: Billow[] = [];
  let seed = 0;
  // How big the cloud on each corner is: the ball on the corner itself,
  // how many more along the three edges that leave it, and how far they reach.
  const SIZES = [[9, 3, 12], [6, 2, 9], [7.5, 3, 11], [11.5, 5, 16], [12.5, 5, 16], [5.5, 2, 8], [9, 4, 13], [10.5, 4, 14]];
  for (let corner = 0; corner < 8; corner++) {
    const s = [corner & 1 ? 1 : -1, corner & 2 ? 1 : -1, corner & 4 ? 1 : -1];
    const [big, count, reach] = SIZES[corner];
    out.push({ x: s[0] * H, y: s[1] * H, z: s[2] * H, r: big });
    for (let k = 0; k < count; k++, seed++) {
      // On one of the three edges that leave the corner, some way along it.
      const axis = (k + corner) % 3;
      const p = [s[0] * H, s[1] * H, s[2] * H];
      p[axis] -= s[axis] * (4 + hash(seed, 3) * (reach - 4));
      // A corner with only two of these gets one big and one small: two
      // alike, one either side of the corner, are a heart.
      const uneven = count === 2 ? (k === 0 ? 1.3 : 0.7) : 1;
      out.push({ x: p[0], y: p[1], z: p[2], r: (4.6 + hash(seed, 7) * 3.6) * uneven });
    }
    // And one or two wholly on a side, in the corner of it, clear of both its edges.
    const flat = 1 + (hash(corner, 905) < 0.5 ? 1 : 0);
    for (let k = 0; k < flat; k++, seed++) {
      const axis = (k + corner + 1) % 3;
      const r = 3.6 + hash(seed, 7) * 2.2;
      const p = [0, 0, 0];
      for (let i = 0; i < 3; i++) p[i] = i === axis ? s[i] * H : s[i] * (H - r - 1.5 - hash(seed, 3 + i) * 5);
      out.push({ x: p[0], y: p[1], z: p[2], r });
    }
  }
  // The banks along the edges no fork takes. See BANKS.
  for (const bank of BANKS) {
    for (const [c, r, w] of bank.billows) {
      const v = beside(bank.f, bank.g, c, w);
      out.push({ x: v.p[0], y: v.p[1], z: v.p[2], r });
    }
  }
  // The big ones underneath, the small ones in front of them.
  return out.sort((a, b) => a.r - b.r);
})();

/** The billows near enough each side to matter to a point on it. */
const BILLOWS_BY_SIDE: Billow[][] = NORMALS.map((n) =>
  BILLOWS.filter((b) => H - (b.x * n[0] + b.y * n[1] + b.z * n[2]) < b.r + 9),
);

/** How many billows there are: for the tests. */
export const THUNDER_BILLOWS = BILLOWS.length;

/** What the clouds are at a point. */
interface Cloud {
  /** Texels inside the clouds' outline (negative outside it). */
  depth: number;
  /** The same for the clouds moved SHADOW_THROW away from the light: where their shadow falls. */
  shadow: number;
  /** Which way the cloud there faces: -1 away from the light, 1 toward it. Runs smoothly from billow to billow. */
  toward: number;
  /** The same for the one billow in front, alone. */
  own: number;
  /** Texels inside that one billow's own round edge. */
  front: number;
  /** How squarely this part of the die faces the light: -1 the far corner, 1 the near one. */
  facing: number;
}
const CLOUD: Cloud = { depth: 0, shadow: 0, toward: 0, own: 0, front: 0, facing: 0 };
/**
 * How much light the crown of a billow has whichever way its side of
 * the die faces, and how much more or less it gets for facing the
 * light or away from it. With no light of its own, a cloud on the far
 * side of the die was the colour of the sky behind it: an outline
 * with nothing in it, and whichever side lands on top is the one a
 * player looks at.
 */
const CROWN_LIGHT = 0.12;
const CROWN_TURN = 0.12;
const SKY_LIGHT = 0.45;
const INNER_LIGHT = 1.1;
/** How widely a billow's lean toward the light is shared with its neighbours: smaller is wider. */
const BLEND = 0.34;
/** How far outside its own outline a billow still counts toward the light on its neighbours, in texels. */
const BILLOW_REACH = 9;

/**
 * The clouds at a point. The OUTLINE is the billow the point is deepest
 * inside, so it is a row of scallops. The SHADING is every billow near
 * the point run together, so inside the outline the light rolls from
 * one billow into the next with no line between them: a line round
 * every billow is what turns a cloud into a heap of pebbles. Writes
 * into CLOUD (one object, reused: this runs for every texel).
 */
function cloudAt(list: readonly Billow[], px: number, py: number, pz: number): Cloud {
  let depth = -99;
  let shadow = -99;
  let own = 0;
  let front = 0;
  let sum = 0;
  let toward = 0;
  // How squarely this part of the die faces the light. Taken from the
  // point's direction out of the die's middle, not from the side it is
  // on, so it turns smoothly round every edge and corner.
  const inv = 1 / Math.hypot(px, py, pz);
  const facing = (px * LIGHT[0] + py * LIGHT[1] + pz * LIGHT[2]) * inv;
  for (const b of list) {
    const dx = px - b.x;
    const dy = py - b.y;
    const dz = pz - b.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    const far = b.r + BILLOW_REACH;
    if (d2 > far * far) continue;
    const d = Math.sqrt(d2);
    const m = b.r - d;
    if (m > depth) depth = m;
    const along = dx * LIGHT[0] + dy * LIGHT[1] + dz * LIGHT[2];
    // The same ball seen from SHADOW_THROW nearer the light: |P + tL - C|.
    const ms = b.r - Math.sqrt(d2 + 2 * SHADOW_THROW * along + SHADOW_THROW * SHADOW_THROW);
    if (ms > shadow) shadow = ms;
    // The ball's own slope against the light, and the crown of it,
    // which catches the light where the die faces it.
    const crown = m > 0 ? Math.sqrt(b.r * b.r - d2) : 0;
    const inward = -(dx * px + dy * py + dz * pz) * inv;
    const lean = (SKY_LIGHT * along + INNER_LIGHT * inward + (CROWN_LIGHT + facing * CROWN_TURN) * crown) / b.r;
    // The billow in front: each is laid over the ones before it, so
    // where two meet the join is the front one's own round edge.
    if (m > -1) {
      const over = smoothstep(-1, 1, m);
      own += (lean - own) * over;
      front += (m - front) * over;
    }
    const e = Math.exp(BLEND * m);
    sum += e;
    toward += e * lean;
  }
  CLOUD.depth = depth;
  CLOUD.shadow = shadow;
  CLOUD.toward = sum > 0 ? toward / sum : 0;
  CLOUD.own = own;
  CLOUD.front = front;
  CLOUD.facing = facing;
  return CLOUD;
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeThunderPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const noise = kit.cubeNoise;
  const r = kit.STICKER_FRACTION * SIZE;
  const calm = mix(BODY, DEEP, 0.55);
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const side = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[side];
    const d = Math.hypot(dot3(P, F.u), dot3(P, F.v));
    // The dark sky of the storm, never flat: deeper in places, lifting in others.
    const murk = fbm(noise, [P[0] + 7, P[1] + 3, P[2] + 19], [32, 13], [1, 0.5]);
    let px = mix(BODY, DEEP, smoothstep(0.15, -0.4, murk) * 0.8);
    px = mix(px, MURK, smoothstep(0.1, 0.5, murk) * 0.45);
    // Calm under the sticker: nobody sees it there, and the card wants
    // a dark middle for its bolt. Nothing else is worked out for it.
    const hidden = smoothstep(r * 1.08, r * 0.86, d);
    if (hidden >= 1) {
      px = mix(px, calm, 0.85);
      return [Math.round(px[0]), Math.round(px[1]), Math.round(px[2])];
    }
    // A slight wobble on every outline, so no billow is a compass-drawn circle.
    const wob = (noise([P[0] + 41, P[1] + 13, P[2] + 29], 8) - 0.5) * 1.3;
    const cloud = cloudAt(BILLOWS_BY_SIDE[side], P[0], P[1], P[2]);
    // The shadow the clouds throw on the sky behind them, away from the light.
    px = mix(px, DEEP, smoothstep(-4, 2, cloud.shadow - wob) * 0.45);
    const depth = cloud.depth - wob;
    if (depth > -SOFT) {
      // Two greys and the light on them: dark on the side of a cloud
      // away from the light, pale in its body, brighter where it faces
      // the light, and each billow in it swelling a little on its own.
      const t = cloud.toward + cloud.own * 0.3 + murk * 0.1;
      let c = mix(GREY_LOW, GREY_HIGH, smoothstep(-0.1, 0.3, t));
      c = mix(c, GREY_LIT, smoothstep(0.3, 0.75, t));
      // The lip along a cloud's edge. On the sides of the die that face
      // the light it is the bright rim of a cumulus. On the far sides
      // it is still there, as a rim of the paler grey and little more:
      // a scalloped edge is what says CLOUD, and without one the banks
      // on the far side of the die were grey lumps, but a WHITE line
      // round a cloud in shadow is a drawing of a cloud (three billows
      // of one became three bubbles at the size a die is on a phone).
      const lit = smoothstep(0.25, 0.7, t) * (FAR_LIP + (1 - FAR_LIP) * smoothstep(-0.3, 0.45, cloud.facing));
      const rim = smoothstep(2.6, 0.6, depth);
      c = mix(c, GREY_LIT, rim * (1 - lit) * LIP_SHADE);
      c = mix(c, LIP, rim * lit);
      // And INSIDE the cloud, the same on the round edge of each billow
      // that stands in front of another, fainter: the heaped look of a
      // thundercloud. Without it a bank is a grey sausage; with it, it
      // is billows piled on billows.
      const inner = smoothstep(2.4, 0.5, cloud.front) * smoothstep(2, 4, depth) * smoothstep(-0.05, 0.4, cloud.own) * INNER_LIP;
      c = mix(c, mix(GREY_LIT, LIP, lit), inner);
      // A SOFT edge, wider where it faces away from the light: cloud is
      // vapour, and a hard line round it turns it to stone.
      const soft = SOFT * (1 - 0.45 * smoothstep(-0.2, 0.4, t));
      px = mix(px, c, smoothstep(-soft, soft * 0.6, depth));
    }
    px = mix(px, calm, hidden * 0.85);
    // The lightning: an electric-blue sheath, which glows on the dark
    // sky and stands dark against a pale cloud, then the line itself.
    const fork = d > FORK_KEEP - SHEATH ? thunderForkAt(P, SHEATH) : null;
    if (fork) {
      px = mix(px, FORK_HALO, Math.pow(forkGlow(fork), 0.6) * 0.72);
      px = mix(px, FORK_QUIET, forkLine(fork));
    }
    // Last: the rim round the sticker, so its edge reads whatever lies round it.
    px = mix(px, RIM_LIP, smoothstep(r * 1.17, r * 1.12, d) * smoothstep(r * 1.06, r * 1.1, d) * 0.5);
    px = mix(px, RIM, smoothstep(r * 1.1, r * 1.06, d) * 0.9);
    return [Math.round(px[0]), Math.round(px[1]), Math.round(px[2])];
  };
}

// ── The shelf card ──────────────────────────────────────────────────

/** The bolt in the middle of the card: the sign everybody knows, point down. Card pixels from the middle. */
const BOLT: readonly (readonly [number, number])[] = [[2, -14], [9, -14], [3, -4], [8, -4], [-5, 14], [-1, 1], [-7, 1]];

/** How far a card pixel is outside the bolt (negative inside it). */
function boltDistance(x: number, y: number): number {
  let inside = false;
  let best = Infinity;
  for (let i = 0, j = BOLT.length - 1; i < BOLT.length; j = i++) {
    const [ax, ay] = BOLT[i];
    const [bx, by] = BOLT[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const ex = bx - ax;
    const ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
    best = Math.min(best, Math.hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return inside ? -best : best;
}

/**
 * The shelf card's own touch. The card shows no sticker, so the rim
 * would be a rim round nothing: the middle gets a bolt of lightning.
 * The card is also the one place a die has an up, and it is handed the
 * side with its rows upside down, so it is turned the right way first,
 * and the forks are painted alight, as they are when the dice roll.
 */
export function paintThunderCard(card: number[]): void {
  for (let y = 0; y < SIZE / 2; y++) {
    for (let x = 0; x < SIZE * 3; x++) {
      const a = y * SIZE * 3 + x;
      const b = (SIZE - 1 - y) * SIZE * 3 + x;
      const t = card[a];
      card[a] = card[b];
      card[b] = t;
    }
  }
  const into = (i: number, c: Rgb, t: number) => {
    const k = Math.max(0, Math.min(1, t));
    for (let n = 0; n < 3; n++) card[i + n] = Math.round(card[i + n] + (c[n] - card[i + n]) * k);
  };
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 3;
      // This pixel's place on the front of the die, now the right way up.
      const fork = thunderForkAt([x + 0.5 - H, H - (y + 0.5), H], SHEATH);
      if (fork) {
        into(i, FORK_LIT, forkGlow(fork) * 0.5);
        into(i, FORK_HOT, forkLine(fork));
      }
      const d = boltDistance(x + 0.5 - H, y + 0.5 - H);
      into(i, FORK_HALO, smoothstep(9, 0, d) * 0.55);
      into(i, FORK_LIT, smoothstep(3.2, 0, d) * 0.6);
      into(i, FORK_HOT, smoothstep(0.7, -0.5, d));
    }
  }
}
