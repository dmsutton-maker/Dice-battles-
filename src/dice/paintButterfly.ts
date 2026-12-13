// Types only: erased when compiled, so this file does not load patterns.ts
// and the two can never be caught half-loaded by each other.
import type { cubeFace, cubeNoise, FACE_FRAMES, scatterStickers, sheetToCube, StickerSheet } from './patterns';
import { butterflyAt, butterflyCover, WING_STYLES } from './butterflyWing';

/**
 * BUTTERFLY: the free-row die of the season "Wind & Wings"
 * (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * BUTTERFLIES RESTING ON A DUSKY WING. The shell is the dark of a
 * butterfly's wing seen close: plum, with a sheen that turns toward
 * blue on one flank and toward wine on the other, and its scales
 * showing in rows wherever the light rakes across it. On it sit eight
 * butterflies, one on every corner of the die, four rose and four aqua,
 * each with its body on one side and its wings spread over the two
 * edges that meet there. So every wing crosses an edge, every side has
 * a butterfly of its own looking in at its colour and the wings of its
 * neighbours coming over its other corners, and no two sides are the
 * same picture. The wings carry the veins and the eyespots
 * (butterflyWing.ts draws them).
 *
 * The plan asked for wing scales with eyespots and veins sweeping
 * across the faces. Eyespots on their own on a dark die read as eyes,
 * not as wings, so the wings are drawn as what they belong to, and the
 * two that fly off where a die lands (diceButterfly.ts) are two of
 * these.
 *
 * THE COLOURS KEEP CLEAR OF THE STICKERS. The six faces are red,
 * orange, yellow, green, blue and purple; the butterflies are rose and
 * aqua, the two hues left over, and the plum is far darker than the
 * Purple face (69 ΔLab). A dark ring circles every sticker, so no wing
 * ever touches a colour. tests/diceButterfly.test.ts reads every hex
 * written here and in butterflyWing.ts.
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
const SIZE = 64;
const HALF = SIZE / 2;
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
/** A hash of a point in space, 0..1: the same from whichever side it is reached. */
const hash3 = (x: number, y: number, z: number) => Math.abs((Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453) % 1);

// Colours parsed once: a painter runs 4,096 times a side.
const BODY = rgb('#3a2a4a');
/** Scales the light has caught, and scales in the shade. */
const SCALE_LIGHT = rgb('#6a548a');
const SCALE_DARK = rgb('#291c37');
/** Scales that catch the light blue, and ones that catch it rose. */
const SCALE_BLUE = rgb('#5560b0');
const SCALE_ROSE = rgb('#8e4a86');
/** The two casts a dark wing takes as it turns: toward blue, toward wine. */
const SHEEN_BLUE = rgb('#3f3a72');
const SHEEN_WINE = rgb('#56294f');
/** The shadow a butterfly throws on the scales under it. */
const SHADE = rgb('#241830');
/** Round each sticker: a dark ring, so no wing ever touches a colour. */
const RING = rgb('#1a1024');
/** The card's own light, behind its butterfly, and how far it reaches from the middle, in texels. */
const CARD_GLOW = rgb('#55406e');
const CARD_GLOW_REACH = 21.5;

/** One butterfly resting on the die. */
export interface Perch {
  /** The corner of the die it sits at: the sign of x, y and z there. */
  corner: readonly [number, number, number];
  /** The side its body is on, in three.js face order (+X, -X, +Y, -Y, +Z, -Z). */
  face: number;
  /** How far its body is from the middle of that side, along the diagonal to the corner, in texels. */
  out: number;
  /** Degrees its head is turned from looking straight at the sticker. */
  turn: number;
  /** The length of a forewing, in texels. */
  size: number;
  /** Which of WING_STYLES: 0 rose, 1 aqua. */
  style: number;
}

/*
  WHERE THEY SIT. The sticker takes the middle of every side, so the
  room is at the corners, and a butterfly bigger than a corner has to
  hang over its edges: which is the idea. One sits on each corner of the
  die, eight in all, four rose and four aqua.

  Each sits with its tail at the very point of its corner and looks in
  at a colour the way a butterfly sits on a flower: forewings on its own
  side, reaching along the two edges as far as the sticker lets them,
  and a hindwing down over each edge. Every side is home to one; the
  top and the back are home to two, on opposite corners, a rose one and
  an aqua one facing each other across the colour. So every wing
  crosses an edge, every side has a butterfly of its own and its
  neighbours' wings coming over its other corners, and no two sides are
  the same picture. Placed by hand, each its own size and turned its
  own way, so the die does not read as one stamp pressed eight times.

  (Two of them used to face OUT over the point of their corner. Their
  forewings and feelers met the die's rounded corner and folded round it
  in pieces, which on a phone read as a pale hook, not a butterfly.)
*/
export const PERCHES: readonly Perch[] = [
  { corner: [1, 1, 1], face: 4, out: 37.2, turn: 6, size: 17, style: 0 },
  { corner: [1, -1, 1], face: 0, out: 37.6, turn: -8, size: 16, style: 1 },
  { corner: [1, 1, -1], face: 2, out: 37, turn: 4, size: 17.5, style: 1 },
  { corner: [-1, 1, -1], face: 5, out: 37.9, turn: -10, size: 15.5, style: 0 },
  { corner: [-1, -1, 1], face: 1, out: 37.4, turn: 9, size: 16.5, style: 1 },
  { corner: [-1, -1, -1], face: 3, out: 38.1, turn: -5, size: 15, style: 0 },
  { corner: [-1, 1, 1], face: 2, out: 37.5, turn: -7, size: 16, style: 0 },
  { corner: [1, -1, -1], face: 5, out: 37.7, turn: 8, size: 15.5, style: 1 },
];

/** The light on every side comes from its upper left, in that side's own u and v. */
const LIGHT_U = -0.64;
const LIGHT_V = 0.77;
/** How strongly a perched butterfly's feelers are drawn: fine lines, not a pale "Y" on its head. */
const FEELERS = 0.5;
/** How far a butterfly's shadow falls from it, in texels. */
const SHADOW = 1.7;
/** Scales to a side, counted along an edge. Even, so a row of scales sits on every edge and folds over it whole. */
const SCALE_PITCH = SIZE / 20;

/** Where on its side a perched butterfly is, and which way it faces: the sticker patterns.ts folds over edges. */
function perchSticker(kit: PaintKit, p: Perch, index: number) {
  const F = kit.FACE_FRAMES[p.face];
  const cu = Math.sign(dot3(p.corner, F.u));
  const cv = Math.sign(dot3(p.corner, F.v));
  // Its head points back down the diagonal at the sticker, turned a little.
  const rot = Math.atan2(cu, -cv) + (p.turn * Math.PI) / 180;
  return {
    face: p.face,
    u: (cu * p.out) / Math.SQRT2,
    v: (cv * p.out) / Math.SQRT2,
    rot,
    reach: p.size * 1.06 + SHADOW + 1,
    h: 0,
    kind: index,
  };
}

/** The shell's painter, built once by patterns.ts from its own tools. */
export function makeButterflyPainter(kit: PaintKit): (x: number, y: number) => Rgb {
  const stickers = PERCHES.map((p, i) => perchSticker(kit, p, i));
  const perched = new kit.StickerSheet(stickers);
  // The light and the fall of the shadow, turned into each butterfly's own frame.
  const lights = stickers.map((s) => {
    const c = Math.cos(s.rot);
    const n = Math.sin(s.rot);
    return [LIGHT_U * c + LIGHT_V * n, -LIGHT_U * n + LIGHT_V * c];
  });
  const wing = [0, 0, 0];
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    /*
      THE SCALES. A wing is tiled with them in staggered rows; here they
      are a lattice, a scale wherever the two in-face coordinates are
      both a whole number of pitches and add to an even one. That set is
      the same under every flip and swap of the two, and a row lies
      exactly on every edge, so the tiling folds over each edge without
      a join. A dark wing shows its scales only where the light rakes
      across it: in those patches every scale is lit, each a little
      differently, and between them the wing is plain dusk. Each scale
      is shaded from where its centre is in space, so a scale on an edge
      is one scale from both sides.
    */
    const a = (u + v) / (2 * SCALE_PITCH);
    const b = (u - v) / (2 * SCALE_PITCH);
    const ia = Math.round(a);
    const ib = Math.round(b);
    const su = u - SCALE_PITCH * (ia + ib);
    const sv = v - SCALE_PITCH * (ia - ib);
    const own = hash3(
      Math.round((P[0] - F.u[0] * su - F.v[0] * sv) * 2),
      Math.round((P[1] - F.u[1] * su - F.v[1] * sv) * 2),
      Math.round((P[2] - F.u[2] * su - F.v[2] * sv) * 2),
    );
    // Big soft patches of light and shade, and the two casts of the sheen:
    // toward blue on one flank of the die, toward wine on the other.
    const tone = fbm(kit.cubeNoise, [P[0] + 7, P[1] + 3, P[2] + 19], [32, 16, 8], [1, 0.5, 0.25]);
    const cast = fbm(kit.cubeNoise, [P[0] + 41, P[1] + 29, P[2] + 5], [32, 16], [1, 0.5]);
    let px = BODY;
    px = mix(px, SHEEN_BLUE, smoothstep(0.05, 0.5, cast) * 0.7);
    px = mix(px, SHEEN_WINE, smoothstep(-0.05, -0.5, cast) * 0.7);
    px = mix(px, SCALE_DARK, smoothstep(0.0, -0.45, tone) * 0.65);
    // One scale: a soft round tile, its bright spot a little toward the light.
    const tile = smoothstep(1.0, 0.25, Math.hypot(su - LIGHT_U * 0.4, sv - LIGHT_V * 0.4) / SCALE_PITCH);
    const raked = smoothstep(-0.02, 0.38, tone);
    let lit = mix(SCALE_LIGHT, SCALE_BLUE, smoothstep(0.02, 0.24, cast));
    lit = mix(lit, SCALE_ROSE, smoothstep(-0.02, -0.24, cast));
    px = mix(px, SCALE_LIGHT, raked * 0.22);
    px = mix(px, lit, tile * raked * (0.25 + 0.6 * own));

    // The butterflies, each with its shadow under it so it stands off the scales.
    const hits = perched.hits(P);
    for (let i = hits.length - 1; i >= 0; i--) {
      const { s, lx, ly } = hits[i];
      const p = PERCHES[s.kind];
      const L = p.size;
      const light = lights[s.kind];
      const shade = butterflyCover((lx + light[0] * SHADOW) / L, (ly + light[1] * SHADOW) / L, 0.9 / L);
      if (shade > 0) px = mix(px, SHADE, shade * 0.7);
      wing[0] = px[0];
      wing[1] = px[1];
      wing[2] = px[2];
      if (butterflyAt(lx / L, ly / L, WING_STYLES[p.style], 0.5 / L, false, wing, light[0], light[1], FEELERS) > 0) {
        px = [Math.round(wing[0]), Math.round(wing[1]), Math.round(wing[2])];
      }
    }

    // Last: the ring round the sticker, so its edge reads whatever lies round it.
    const d = Math.hypot(u, v);
    const r = kit.STICKER_FRACTION * SIZE;
    return mix(px, RING, smoothstep(r * 1.11, r * 1.04, d));
  };
}

/**
 * The shelf card's own touch. The card is the front of the die with no
 * sticker on it, so the ring would circle nothing: inside it goes the
 * die's whole idea, one big rose butterfly with its wings open, in a
 * pool of light. Drawn bold, as the ones on the die are: the card is
 * shown small. `card` is 64 x 64 RGB with row 0 at the TOP, as a
 * picture is.
 */
export function paintButterflyCard(card: number[]): void {
  const L = 24;
  const px = [0, 0, 0];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - HALF;
      const dy = y + 0.5 - HALF;
      const lx = dx / L;
      // Head up the card: the picture's rows run downward.
      const ly = (0.14 * L - dy) / L;
      const i = (y * SIZE + x) * 3;
      const glow = smoothstep(CARD_GLOW_REACH, CARD_GLOW_REACH * 0.2, Math.hypot(dx, dy)) * 0.85;
      const shade = butterflyCover(lx - 1.4 / L, ly + 1.6 / L, 1 / L) * 0.6;
      px[0] = card[i] + (CARD_GLOW[0] - card[i]) * glow;
      px[1] = card[i + 1] + (CARD_GLOW[1] - card[i + 1]) * glow;
      px[2] = card[i + 2] + (CARD_GLOW[2] - card[i + 2]) * glow;
      px[0] += (SHADE[0] - px[0]) * shade;
      px[1] += (SHADE[1] - px[1]) * shade;
      px[2] += (SHADE[2] - px[2]) * shade;
      butterflyAt(lx, ly, WING_STYLES[0], 0.5 / L, false, px);
      card[i] = Math.round(px[0]);
      card[i + 1] = Math.round(px[1]);
      card[i + 2] = Math.round(px[2]);
    }
  }
}
