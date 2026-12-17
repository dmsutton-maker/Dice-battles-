import { cardWith, dot3, fbm, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { nearCorner, nearPole, poleSeats, soloSeats, within } from './shopPaintKitC';

/**
 * PENGUIN, a coin-shop dice (14 Dec 2026, the second shop round; the
 * showpiece of its five).
 *
 * A TUXEDO, AND PENGUINS ON THE ICE. The shell is a penguin's black
 * coat with a blue sheen. Six of the die's eight corners are a floe of
 * pale blue ice, cracked and snow-rimmed, one floe over the three
 * sides that meet there, and on each floe stands one penguin, crown to
 * the corner: black coat and flippers, the white belly and the white
 * face in the shape a penguin's is, two dark eyes, an orange beak, two
 * orange feet. One penguin to a side, each in a corner of its own
 * (shopPaintKitC.ts, soloSeats): on a black coat a black bird was a
 * white blob, so it stands on ice, where the whole bird shows. At the
 * two corners left is a big six-armed snowflake on each side, and
 * small flakes lie on the black between. Round each sticker is a ring
 * of ice. As it rolls and lands it sheds a light frost (dicePenguin.ts).
 *
 * It is not the Panda: that one is a white dice with black corners and
 * faces; this is a black one with ice-blue corners, whole birds
 * standing on them, and orange.
 *
 * THE ORANGE. Beaks and feet are orange and Orange is a face, so they
 * are a lighter, yellower orange 21 ΔLab from the sticker (a detail
 * needs 12), they are small, and none comes nearer a sticker than the
 * ice ring round it. tests/shopDiceC.test.ts reads every hex.
 *
 * LIGHT IS PAINTED IN: the coat has a sheen, each bird a lit shoulder,
 * a shaded side to its belly and a shadow on the ice, each beak a dark
 * underside, the ice lit facets and cracks.
 */

const COAT = rgb('#17181d');
const COAT_LIT = rgb('#39415a');
const WHITE = rgb('#fffdf8');
const WHITE_SHADE = rgb('#d0d6ee');
const ORANGE = rgb('#ffad33');
const ORANGE_DEEP = rgb('#c98a1e');
const EYE = rgb('#0b0d18');
const ICE = rgb('#bfe6f5');
const ICE_LIT = rgb('#e8f6fc');
const ICE_DEEP = rgb('#7fc4e0');
const CRACK = rgb('#5e7fb0');

/** How far a floe reaches from its corner, in texels. */
export const PENGUIN_ICE = 20;
/** How long an arm of the big snowflake in a black corner is, in texels. */
export const PENGUIN_FLAKE = 6.2;
/**
 * How many times its drawn size a penguin is on the die, and how far up its seat it stands so its feet clear the
 * ring. At 1.35 its head was round the corner of the die and a penguin had no eyes; at 1.2 the whole bird is on its side.
 */
export const PENGUIN_SCALE = 1.2;
export const PENGUIN_LIFT = 0.3;
/** How far in from the middle of its side, along both axes, a penguin's seat is. */
export const PENGUIN_SEAT = 21.4;

/**
 * How much of each part of a penguin covers a point, 0..1, in the
 * bird's own frame (x across, y up toward the crown). Exported so the
 * shelf card draws the same penguin, bigger.
 */
export function penguinAt(lx: number, ly: number, scale = 1): { body: number; white: number; orange: number; eye: number; spark: number; under: number; side: number; edge: number } {
  const x = lx / scale;
  const y = ly / scale;
  const ax = Math.abs(x);
  const trunk = oval(x, y - 2.0, 6.0, 7.4);
  // A flipper each side, leaning out at its tip.
  const fx = ax - 6.2;
  const fy = y - 0.8;
  const flipper = oval(fx * 0.92 + fy * 0.39, -fx * 0.39 + fy * 0.92, 1.45, 4.0);
  const body = Math.min(trunk, flipper);
  // The white: a belly, and a face of two round lobes above it, which leaves the black peak between the eyes.
  const white = Math.min(oval(x, y - 1.0, 4.9, 5.2), Math.hypot(ax - 2.3, y - 5.2) - 2.9);
  const beak = (ax / 1.9 + Math.abs(y - 3.3) / 1.3 - 1) * 1.05;
  const foot = oval(ax - 3.3, y + 3.4, 2.3, 1.3);
  const eye = Math.hypot(ax - 2.25, y - 5.6) - 1.0;
  return {
    body: within(body, scale),
    white: within(white, scale),
    orange: Math.max(within(beak, scale), within(foot, scale)),
    eye: within(eye, scale),
    spark: smoothstep(0.5, 0.15, Math.hypot(ax - 2.0, y - 5.9)),
    under: Math.max(smoothstep(3.5, 2.8, y) * within(beak, scale), smoothstep(-3.3, -4.4, y) * within(foot, scale)),
    side: smoothstep(-3.2, 0, white) * smoothstep(-4, 4, x - y * 0.4),
    edge: Math.min(body, foot) * scale,
  };
}

/** A penguin laid over what is there. */
function drawPenguin(px: Rgb, lx: number, ly: number, scale: number, ground: Rgb): Rgb {
  const part = penguinAt(lx, ly, scale);
  let out = mix(px, ground, smoothstep(2.8, 0, penguinAt(lx - 0.8, ly + 1.2, scale).edge) * 0.75 * (1 - part.body));
  // Its black coat, with a sheen on the shoulder.
  out = mix(out, mix(COAT, COAT_LIT, smoothstep(5, -3, lx / scale - ly / scale * 0.6) * smoothstep(-2, 7, ly / scale) * 0.75), part.body);
  out = mix(out, mix(WHITE, WHITE_SHADE, part.side * 0.85), part.white);
  out = mix(out, mix(ORANGE, ORANGE_DEEP, part.under * 0.8), part.orange);
  out = mix(out, EYE, part.eye);
  return mix(out, WHITE, part.spark * part.eye);
}

/** A snowflake's six arms: how far a point is from the nearest, in texels. Each arm has two barbs. */
export function snowflake(x: number, y: number, r: number): number {
  let best = 99;
  for (let k = 0; k < 3; k++) {
    const c = Math.cos((k * Math.PI) / 3);
    const s = Math.sin((k * Math.PI) / 3);
    const along = Math.abs(x * c + y * s);
    const across = Math.abs(-x * s + y * c);
    best = Math.min(best, Math.max(across, along - r));
    // A barb each side of the arm, two thirds of the way out, leaning toward the tip.
    const bx = along - r * 0.62;
    best = Math.min(best, Math.max(Math.abs(across - Math.max(0, bx) * 0.9) * 0.74, bx - r * 0.3, -bx));
  }
  return best;
}

export function makePenguinPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const birds = new kit.StickerSheet(soloSeats(kit.FACE_FRAMES, PENGUIN_SEAT, 18));
  const stars = new kit.StickerSheet(poleSeats(kit.FACE_FRAMES, 22.4, 12));
  const flakes = new kit.StickerSheet(kit.scatterStickers(83, 5, 2.4, 7, 2.6, 8));
  const ring = { plate: COAT, band: ICE_DEEP, lit: ICE_LIT, shade: COAT, width: 0.1, shadow: 0.5 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The coat: black, with a blue sheen where it rolls toward the light.
    const lit = (P[0] * -0.35 + P[1] * 0.75 + P[2] * 0.55) / 51;
    const roll = fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.3]);
    const hair = kit.cubeNoise([P[0] * 3 + 1, P[1] * 3 + 4, P[2] * 3 + 8], 4) - 0.5;
    let px: Rgb = mix(COAT, COAT_LIT, Math.max(0, roll * 0.9 + lit * 0.35 + hair * 0.3));

    const corner = nearCorner(P);
    {
      // Snow on the black: small flakes all over, and a big six-armed snowflake on each side of the two bare corners.
      for (const hit of flakes.hits(P)) {
        const r = 0.75 + hit.s.h * 0.75;
        px = mix(px, mix(ICE_LIT, ICE, hit.s.h), smoothstep(r + 0.45, r - 0.45, Math.hypot(hit.lx, hit.ly)) * (0.7 + hit.s.h * 0.3));
      }
      for (const hit of stars.hits(P)) {
        const d = snowflake(hit.lx, hit.ly, PENGUIN_FLAKE);
        px = mix(px, ICE_DEEP, smoothstep(1.7, 0.5, d) * 0.45);
        px = mix(px, ICE_LIT, smoothstep(0.95, 0.35, d));
      }
    }
    if (corner.d < nearPole(P) - 0.01) {
      // The ice: a floe on each of the six corners a penguin stands in, its edge broken, in facets with dark cracks between.
      const facet = kit.cubeNoise([P[0] + 17, P[1] + 3, P[2] + 29], 11);
      const fine = kit.cubeNoise([P[0] * 2 + 5, P[1] * 2 + 31, P[2] * 2 + 2], 6);
      const d = corner.d + (facet - 0.5) * 5 + (fine - 0.5) * 2;
      if (d < PENGUIN_ICE + 3) {
        // Facets: the noise cut into steps, each step its own flat of ice, a crack where two meet.
        const step = facet * 5;
        const crack = smoothstep(0.1, 0.02, Math.abs(step - Math.round(step)));
        let ice = mix(ICE_DEEP, ICE_LIT, (Math.floor(step + 0.5) % 2 === 0 ? 0.35 : 0.75) + (fine - 0.5) * 0.4);
        ice = mix(ice, ICE, 0.4);
        ice = mix(ice, CRACK, crack * 0.5);
        // Snow on its rim, and the rim's shadow on the coat.
        ice = mix(ice, WHITE, smoothstep(PENGUIN_ICE - 3.2, PENGUIN_ICE - 0.6, d) * 0.9);
        px = mix(px, COAT, smoothstep(PENGUIN_ICE + 2.5, PENGUIN_ICE, d) * 0.8);
        px = mix(px, ice, smoothstep(PENGUIN_ICE + 0.6, PENGUIN_ICE - 0.6, d));
      }
    }

    // The penguins, each standing on its floe.
    for (const hit of birds.hits(P).reverse()) px = drawPenguin(px, hit.lx, hit.ly - PENGUIN_LIFT, PENGUIN_SCALE, CRACK);

    return ringed(px, u, v, radius, ring);
  };
}

/**
 * The shelf card: one whole penguin standing on snow under a pale sky.
 * The same bird as on the die, bigger, and here its black coat shows.
 */
export function penguinCard(shell: Painter): Painter {
  const scale = 2.2;
  return cardWith(shell, (x, y, under) => {
    let px = mix(ICE_LIT, ICE_DEEP, smoothstep(-20, 12, y) * 0.85);
    // Snow underfoot, with a blue shadow at its edge.
    const snow = y - 12.5 - Math.sin(x * 0.22 + 1) * 1.3;
    px = mix(px, mix(ICE_DEEP, WHITE, smoothstep(-0.5, 2.5, snow)), smoothstep(-0.6, 0.6, snow));
    // The card's rows run downward: the crown is up the picture, which is -y here.
    px = drawPenguin(px, x, -(y - 3.8), scale, CRACK);
    return mix(under, px, inRoundel(x, y));
  });
}
