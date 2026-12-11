/**
 * ONE BUTTERFLY, seen from above with its wings open.
 *
 * The Butterfly dice (season "Wind & Wings") draw the same insect three
 * times over: resting on the shell (paintButterfly.ts), in the middle of
 * the shelf card, and on the wings of the two that fly off where a die
 * lands (diceButterfly.ts). All three ask this file, so they are one
 * insect: one outline, the same rose and aqua, the same eyespots.
 *
 * The same insect, in two hands. Where there is room (a flying wing is
 * 52 texels long) it is drawn FINE: a wide dark margin with a row of
 * pale dots, ringed eyespots on all four wings, hair-thin veins. On the
 * shell a butterfly is sixteen texels long, and on the card it is shown
 * small, so there it is drawn BOLD: the same outline, the same colours
 * and the same eyespot on each forewing, with the small things left
 * out, because at that size they are one grey texel each. (A row of
 * pale dots along the bold forewing was tried on 11 Dec 2026, to match
 * the flying ones: two texels a dot, it frayed the edge of the wing and
 * the butterfly read worse at phone size. Bold stays plain.)
 *
 * Pure arithmetic and no imports: the effect may read this file and
 * still reach nothing but looks (tests/fire.test.ts).
 *
 * The butterfly's own frame: the middle of its body at the origin, its
 * head toward +y, and ONE UNIT IS THE LENGTH OF A FOREWING. A wing is
 * drawn round its root, in angle and distance: the veins are rays from
 * the root, the dark margin and its row of pale dots follow the outline,
 * and each forewing carries an eyespot.
 */

type Rgb = readonly [number, number, number];

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** The colours of one kind of butterfly: wing root, wing, wing's pale outer part, and the heart of its eyespots. */
export interface WingStyle {
  root: Rgb;
  wing: Rgb;
  pale: Rgb;
  eye: Rgb;
}

/*
  Two kinds, rose and aqua: the two hues the six face colours leave free
  (red, orange, yellow, green, blue and purple are all spoken for). Each
  wears the other's colour in its eyespots. Every colour here is more
  than 40 ΔLab from every face; tests/diceButterfly.test.ts reads them.
*/
export const WING_STYLES: readonly WingStyle[] = [
  { root: rgb('#b62c6e'), wing: rgb('#f2649e'), pale: rgb('#ffc2d8'), eye: rgb('#38b6c4') },
  { root: rgb('#157a8c'), wing: rgb('#3fc4cc'), pale: rgb('#bff0ec'), eye: rgb('#e0559a') },
];

/** Margins, veins, the body: the plum-black of the shell's own shadows. */
export const WING_EDGE: readonly [number, number, number] = rgb('#22152e');
const EDGE = WING_EDGE;
/** The pale dots along a margin, and the light on the wing nearer the lamp. */
const DOT = rgb('#fff6ea');
/** The cream ring of an eyespot. */
const RING = rgb('#fff1cf');
/** The down on the body where the light catches it. */
const FUR = rgb('#7a6296');
/** The feelers, pale so they show against the plum. */
const FEELER = rgb('#cdb9e6');

const DEG = Math.PI / 180;

/** A wing, in angle and distance round its root. */
interface Lobe {
  /** The root, beside the body. */
  rx: number;
  ry: number;
  /** The sector it opens over, from its rear edge round to its front edge. */
  a0: number;
  a1: number;
  /** Where its veins run, as shares of the sector. */
  veins: readonly number[];
  /** Its eyespot: share of the sector, distance from the root, radius. */
  eye: readonly [number, number, number];
  /** How far the wing reaches at a share `t` of its sector. */
  reach(t: number): number;
}

const FORE: Lobe = {
  rx: 0.05,
  ry: 0.12,
  a0: -10 * DEG,
  a1: 60 * DEG,
  veins: [0.2, 0.4, 0.6, 0.8],
  eye: [0.45, 0.6, 0.13],
  /*
    Longest a little past the middle of its sweep, so the tip points OUT
    and up, and the front edge is shorter than the wing is long: the
    outline everybody draws for a butterfly, wider than it is tall. (Its
    first shape was longest near the front edge. That made a tall, square
    insect whose two eyespots sat high and close like the eyes of a
    face.)
  */
  reach: (t) => 0.66 + 0.34 * smoothstep(0.05, 0.55, t) - 0.35 * smoothstep(0.55, 1, t),
};
const HIND: Lobe = {
  rx: 0.05,
  ry: 0.0,
  a0: -98 * DEG,
  a1: 6 * DEG,
  veins: [0.25, 0.5, 0.75],
  eye: [0.45, 0.42, 0.12],
  // A round lobe with a scalloped edge.
  reach: (t) => 0.7 * (0.8 + 0.2 * Math.sin(Math.PI * clamp01(t))) * (1 + 0.03 * Math.cos(Math.PI * 2 * 4 * t)),
};

/** How much of a wing covers a point: 1 inside, 0 outside, `soft` wide at the edge. */
function lobeCover(lobe: Lobe, ax: number, y: number, soft: number): number {
  const dx = ax - lobe.rx;
  const dy = y - lobe.ry;
  const r = Math.hypot(dx, dy);
  if (r > 1.05) return 0;
  const span = lobe.a1 - lobe.a0;
  const t = (Math.atan2(dy, dx) - lobe.a0) / span;
  if (t < -0.2 || t > 1.2) return 0;
  const edge = Math.min(Math.min(t, 1 - t) * span * r, lobe.reach(t) - r);
  return smoothstep(-soft, soft, edge);
}

/** Paint one wing over `out` (r, g, b) and return how much of the point it covers. */
function lobePaint(lobe: Lobe, ax: number, y: number, style: WingStyle, soft: number, fore: boolean, fine: boolean, out: number[]): number {
  const dx = ax - lobe.rx;
  const dy = y - lobe.ry;
  const r = Math.hypot(dx, dy);
  if (r > 1.05) return 0;
  const span = lobe.a1 - lobe.a0;
  const t = (Math.atan2(dy, dx) - lobe.a0) / span;
  if (t < -0.2 || t > 1.2) return 0;
  const reach = lobe.reach(t);
  const side = Math.min(t, 1 - t) * span * r;
  const rim = reach - r;
  const cover = smoothstep(-soft, soft, Math.min(side, rim));
  if (cover <= 0) return 0;

  // The scales: deep at the root, the wing's own colour, pale toward the margin.
  const q = r / reach;
  const a = smoothstep(0.08, 0.5, q);
  // Drawn bold the wing keeps more of its own colour out to the edge: at
  // die size a wing that pales to nearly white reads as a smudge of light.
  const b = smoothstep(0.45, 0.85, q) * (fine ? 0.9 : 0.6);
  let cr = style.root[0] + (style.wing[0] - style.root[0]) * a;
  let cg = style.root[1] + (style.wing[1] - style.root[1]) * a;
  let cb = style.root[2] + (style.wing[2] - style.root[2]) * a;
  cr += (style.pale[0] - cr) * b;
  cg += (style.pale[1] - cg) * b;
  cb += (style.pale[2] - cb) * b;
  const ink = (c: Rgb, k: number) => {
    cr += (c[0] - cr) * k;
    cg += (c[1] - cg) * k;
    cb += (c[2] - cb) * k;
  };

  // Veins: rays from the root. Each cell between two swells a little, so
  // it is lighter down its middle and darker beside the vein.
  let vein = 1e9;
  let cell = 0;
  for (let k = 0; k < lobe.veins.length; k++) {
    vein = Math.min(vein, Math.abs(t - lobe.veins[k]) * span * r);
    if (t > lobe.veins[k]) cell = k + 1;
  }
  const rooted = smoothstep(0.12, 0.3, r);
  if (fine) {
    ink(EDGE, smoothstep(0.1, 0.0, vein) * 0.16 * rooted);
    ink(EDGE, smoothstep(0.02 + soft, 0.02 - soft * 0.4, vein) * 0.8 * rooted);
  } else {
    ink(EDGE, smoothstep(0.075, 0.0, vein) * 0.42 * rooted);
  }

  // The eyespot: a dark rim, a cream ring, and the other butterfly's
  // colour at its heart. Rings only, no pupil and no glint: with those
  // it is an eye looking back at a five-year-old, not a mark on a wing.
  const ea = lobe.a0 + lobe.eye[0] * span;
  const ex = lobe.rx + Math.cos(ea) * lobe.eye[1];
  const ey = lobe.ry + Math.sin(ea) * lobe.eye[1];
  const ed = Math.hypot(ax - ex, y - ey);
  const es = lobe.eye[2];
  if (ed < es + soft && (fine || fore)) {
    ink(EDGE, smoothstep(es + soft, es - soft, ed));
    ink(RING, smoothstep(es * 0.78 + soft, es * 0.78 - soft, ed));
    ink(style.eye, smoothstep(es * 0.52 + soft, es * 0.52 - soft, ed));
    if (fine) ink(RING, smoothstep(es * 0.2 + soft, es * 0.2 - soft, ed) * 0.85);
  }

  // The dark margin along the outer edge. Bold, it is a thin line: on the
  // dark shell a wide one only makes the butterfly look smaller.
  const margin = fine ? 0.17 : 0.08;
  ink(EDGE, smoothstep(margin + 0.04, margin - 0.02, rim));
  if (fine) {
    // A pale dot in the margin for every cell.
    const lo = cell === 0 ? 0 : lobe.veins[cell - 1];
    const hi = cell === lobe.veins.length ? 1 : lobe.veins[cell];
    const tc = (lo + hi) / 2;
    const rc = lobe.reach(tc) - 0.09;
    const dot = Math.hypot((t - tc) * span * r, r - rc);
    ink(DOT, smoothstep(0.05 + soft, 0.05 - soft, dot));
  } else if (!fore) {
    // Bold: one pale mark in the hindwing's margin stands in for the row.
    const rc = lobe.reach(0.45) - 0.03;
    const dot = Math.hypot((t - 0.45) * span * r, r - rc);
    ink(DOT, smoothstep(0.11, 0.05, dot) * 0.9);
  }
  // The front edge of a forewing is a dark bar; every other edge a hair of shadow.
  if (fore) ink(EDGE, smoothstep(0.075, 0.04, (1 - t) * span * r));
  ink(EDGE, smoothstep(0.04, 0.0, side) * 0.6);

  out[0] += (cr - out[0]) * cover;
  out[1] += (cg - out[1]) * cover;
  out[2] += (cb - out[2]) * cover;
  return cover;
}

/** Distance from (x, y) to the segment a-b. */
function toSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const k = clamp01(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy));
  return Math.hypot(x - ax - vx * k, y - ay - vy * k);
}

/** How much of the body covers a point: thorax and abdomen, and the head. */
function bodyCover(ax: number, y: number, soft: number): number {
  const trunk = 1 - Math.hypot(ax / 0.078, (y + 0.06) / 0.4);
  const head = 0.085 - Math.hypot(ax, y - 0.37);
  return Math.max(smoothstep(-soft / 0.078, soft / 0.078, trunk), smoothstep(-soft, soft, head));
}

/**
 * How much of the whole butterfly covers a point, with no colour: for
 * the shadow it throws on whatever it rests on.
 */
export function butterflyCover(x: number, y: number, soft: number): number {
  if (y > 0.98 || y < -0.86) return 0;
  const ax = Math.abs(x);
  if (ax > 1.02) return 0;
  return Math.max(lobeCover(HIND, ax, y, soft), lobeCover(FORE, ax, y, soft), bodyCover(ax, y, soft));
}

/**
 * The butterfly at a point of its own frame. Mixes its colour into
 * `out` (r, g, b, 0..255) over whatever is there and returns how much
 * of the point it covers, 0..1. `soft` is half a texel, in forewing
 * lengths, so an edge is as soft as the picture is coarse. The light
 * falls from (`lightX`, `lightY`), a direction in this same frame.
 *
 * `fine` is for a picture with room for the small things: the row of
 * dots in the margin, the second ring in an eyespot, the eyespots on
 * the hindwings, hair-thin veins. On the die a butterfly is sixteen
 * texels long and those would be one grey texel each, so there it is
 * drawn BOLD: the outline, the bloom of colour, soft veins and one
 * clear eyespot a forewing.
 *
 * `feelers` is how strongly the two feelers are drawn, 0..1. At full
 * strength on a sixteen-texel butterfly they are as bright as a wing
 * and read as a pale "Y" stuck to its head, so the shell asks for less.
 */
export function butterflyAt(
  x: number, y: number,
  style: WingStyle,
  soft: number,
  fine: boolean,
  out: number[],
  lightX = -0.6, lightY = 0.6,
  feelers = 1,
): number {
  if (y > 0.98 || y < -0.86) return 0;
  const ax = Math.abs(x);
  if (ax > 1.02) return 0;
  // Hindwings under forewings, a line of shadow where one lies on the other.
  let cover = lobePaint(HIND, ax, y, style, soft, false, fine, out);
  const over = lobeCover(FORE, ax, y - 0.045, soft * 1.5);
  if (cover > 0 && over > 0) {
    const k = over * 0.35;
    out[0] += (EDGE[0] - out[0]) * k;
    out[1] += (EDGE[1] - out[1]) * k;
    out[2] += (EDGE[2] - out[2]) * k;
  }
  const fore = lobePaint(FORE, ax, y, style, soft, true, fine, out);
  cover = cover + fore * (1 - cover);
  // Light: the wing toward the light a little paler, the far wing deeper.
  if (cover > 0) {
    const lit = x * lightX + y * lightY;
    const k = lit > 0 ? Math.min(0.22, lit * 0.3) : Math.min(0.26, -lit * 0.34);
    const to = lit > 0 ? DOT : EDGE;
    out[0] += (to[0] - out[0]) * k * cover;
    out[1] += (to[1] - out[1]) * k * cover;
    out[2] += (to[2] - out[2]) * k * cover;
  }
  // The feelers: two fine curves from the head, each with a club at its tip.
  const feeler = Math.min(
    toSegment(ax, y, 0.03, 0.43, 0.13, 0.66),
    toSegment(ax, y, 0.13, 0.66, 0.27, 0.84),
  );
  const club = Math.hypot(ax - 0.28, y - 0.855);
  const f = feelers * Math.max(smoothstep(0.02 + soft, 0.02 - soft, feeler) * 0.85, smoothstep(0.05 + soft, 0.05 - soft, club));
  if (f > 0) {
    const k = f * (1 - cover);
    out[0] += (FEELER[0] - out[0]) * k;
    out[1] += (FEELER[1] - out[1]) * k;
    out[2] += (FEELER[2] - out[2]) * k;
    cover = cover + k * (1 - cover);
  }
  // The body last, over the roots of all four wings: dark, with a line
  // of pale down along the side the light is on.
  const body = bodyCover(ax, y, soft);
  if (body > 0) {
    const down = smoothstep(0.06, 0.0, Math.abs(x + (lightX < 0 ? 0.02 : -0.02))) * smoothstep(-0.42, -0.1, y) * 0.75;
    out[0] += (EDGE[0] + (FUR[0] - EDGE[0]) * down - out[0]) * body;
    out[1] += (EDGE[1] + (FUR[1] - EDGE[1]) * down - out[1]) * body;
    out[2] += (EDGE[2] + (FUR[2] - EDGE[2]) * down - out[2]) * body;
    cover = cover + body * (1 - cover);
  }
  return cover;
}

/*
  THE WING AS A PICTURE, for the butterflies that fly (diceButterfly.ts):
  one side of a butterfly, drawn fine, its body along the left edge, with
  how much of each texel is wing in the fourth byte.

  PAINTED ONCE FOR THE WHOLE RUN OF THE APP, and kept here as plain
  bytes. Two pictures of 52 x 86 texels are nine thousand calls of
  butterflyAt: 16 ms on a desktop, several times that on a phone. The
  effect is built in the middle of drawing the board, every battle and
  every Store preview, so it used to pay that on the thread that answers
  taps each time. Now the first effect pays it at most once, and not
  even that when the warm-up got here first: wingPictureJobs paints the
  same bytes a few rows a step, off the render path (warmPreviews.ts).
  Each effect wraps the bytes in a texture of its own, so what it frees
  when it is thrown away is its own.
*/
export const WING_PICTURE = {
  /** Texels across, from the body out to the wing tip, and along the body. */
  width: 52,
  height: 86,
  /** What the picture covers of the butterfly's own frame: 0..span across, from..to along its body. */
  span: 1.0,
  from: -0.66,
  to: 1.0,
} as const;

/** Rows a warm-up step paints: about a millisecond's worth on a desktop. */
const WING_ROWS_PER_STEP = 8;

interface WingDraft {
  data: Uint8Array;
  /** Rows painted so far. */
  rows: number;
}
const drafts: (WingDraft | undefined)[] = [];
/** How many texels have been painted since the app started: for the tests. */
let wingTexelsPainted = 0;

/** Paint up to `rows` more rows of one kind's wing; true once it is whole. */
function paintWingRows(style: number, rows: number): boolean {
  const { width: w, height: h, span, from, to } = WING_PICTURE;
  const draft = (drafts[style] ??= { data: new Uint8Array(w * h * 4), rows: 0 });
  const px = [0, 0, 0];
  const soft = (0.5 * span) / w;
  const until = Math.min(h, draft.rows + rows);
  for (let y = draft.rows; y < until; y++) {
    for (let x = 0; x < w; x++) {
      // Outside the wing the colour is the wing's own dark edge, so the
      // soft rim blends into that and never into a pale fringe.
      px[0] = EDGE[0];
      px[1] = EDGE[1];
      px[2] = EDGE[2];
      const cover = butterflyAt(((x + 0.5) / w) * span, from + ((y + 0.5) / h) * (to - from), WING_STYLES[style], soft, true, px, 0, 0);
      const i = (y * w + x) * 4;
      draft.data[i] = Math.round(px[0]);
      draft.data[i + 1] = Math.round(px[1]);
      draft.data[i + 2] = Math.round(px[2]);
      draft.data[i + 3] = Math.round(cover * 255);
    }
    wingTexelsPainted += w;
  }
  draft.rows = until;
  return until >= h;
}

/** One kind's wing picture, RGBA, row 0 at the tail: painted now if nothing has painted it yet. */
export function wingPicture(style: number): Uint8Array {
  paintWingRows(style, WING_PICTURE.height);
  return drafts[style]!.data;
}

/** The wing pictures still to paint, as jobs of a few rows a step, for the warm-up. None once they are painted. */
export function wingPictureJobs(): { step(): boolean }[] {
  const jobs: { step(): boolean }[] = [];
  for (let style = 0; style < WING_STYLES.length; style++) {
    if ((drafts[style]?.rows ?? 0) >= WING_PICTURE.height) continue;
    jobs.push({ step: () => paintWingRows(style, WING_ROWS_PER_STEP) });
  }
  return jobs;
}

/** Test seams: how much painting has been done, and forgetting it. */
export function wingTexelsPaintedForTests(): number {
  return wingTexelsPainted;
}
export function resetWingPicturesForTests(): void {
  drafts.length = 0;
}
