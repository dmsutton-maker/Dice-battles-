import { cardWith, cover, dot3, fbm, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { huddleSeats } from './shopPaintKitC';
import { disc, laid, pear, shadowed } from './shopPaintKitD';
import { midSeats, spokes } from './shopPaintKitF';

/**
 * EASTER EGG, the Easter dice (14 Dec 2026). A holiday dice: sold only
 * while Easter is on (`event: 'easter'`).
 *
 * AN EGG HUNT IN A SPRING MEADOW. The shell is the green of new
 * grass. In every corner of every side lies a decorated egg, whole and
 * flat on its side, its narrow end to the corner of the dice: two of
 * the four are lilac (a coral zigzag, a row of butter dots, a sky
 * band) and two are rose pink (a white zigzag, butter dots, a sky
 * band). Between the eggs, along each edge, is a daisy. The shelf card
 * has one egg with a pair of rabbit ears behind it.
 *
 * IT HAS TO READ ON A PALE FLOOR. The first build was the palest dice
 * of its round: butter eggs on a pale mint shell, and a white ring
 * that ran into both (the review of 14 Dec 2026). So the meadow is a
 * fuller green, the second egg is pink (which is what shows against
 * green) and no longer butter, the lilac is deeper, the line round an
 * egg is darker and wider, and the white ring round each sticker has
 * a violet rim, so the Green sticker sits in white inside violet and
 * never against the grass. It stays a green dice: the sky blues were
 * taken (Kite, Ice Cream, Snow Globe, Bubbles, Fish).
 *
 * NO FACES. A chick or a rabbit in every corner would be three pairs
 * of eyes round each corner of the dice; the ears on the card are all
 * of the rabbit there is.
 *
 * THE COLORS KEEP OFF THE STICKERS. Everything is a pastel: the lilac
 * is far paler than the Purple face, the pink far paler than Red, the
 * butter is a cream nothing like Yellow, the coral a soft salmon
 * between Red and Orange and near neither, and the meadow is 40 ΔLab
 * from Green. Pastels on a pastel
 * shell would be faint, so every egg has a plum line round it and its
 * bands are the DEEP end of each color. tests/shopDiceF.test.ts reads
 * every hex and measures every texel.
 *
 * LIGHT IS PAINTED IN: an egg is round, paler toward the light with a
 * shine, darker down its other side, and it lies in its own shadow in
 * the grass.
 */

const MEADOW = rgb('#bfe6a4');
const MEADOW_LIT = rgb('#daf2c6');
const MEADOW_SHADE = rgb('#a2d388');
const BLADE = rgb('#7fba72');
const SHADOW = rgb('#4f8a50');
const INK = rgb('#4a3a6a');
const RIM = rgb('#7a68a8');
const LILAC = rgb('#c3a6f0');
const LILAC_LIT = rgb('#e8dcfb');
const LILAC_DEEP = rgb('#9a7fd0');
const PINK = rgb('#f7a8c4');
const PINK_LIT = rgb('#fde0ea');
const PINK_DEEP = rgb('#e0789f');
const BUTTER = rgb('#fbeeb0');
const CORAL = rgb('#f08372');
const SKY = rgb('#7fc4ee');
const WHITE = rgb('#fffdf8');
const PETAL_SHADE = rgb('#d9dcea');
const HEART = rgb('#eab84a');
const EAR = rgb('#f4ede4');
const EAR_PINK = rgb('#f3b3bd');

/** How far in from the middle of its side, along both axes, an egg's seat is. */
export const EASTER_SEAT = 22.4;
/** An egg: how far its fat end's middle is from its seat toward the sticker, how far on its narrow end's middle is, and the two radii. */
export const EASTER_EGG: readonly [number, number, number, number] = [0.2, 7.3, 6.5, 4.5];
/** How wide the white ring round a sticker is, in sticker radii. */
export const EASTER_RING = 0.14;
/** A daisy: how far out from the middle of its side it sits, how far its petals' middles are from its own, a petal's radius and its heart's. */
export const EASTER_DAISY: readonly [number, number, number, number] = [28.2, 2.25, 1.45, 1.35];

/**
 * What of an egg covers a point in its seat's frame: its edge in
 * texels (negative inside), and where on the egg the point is, `x`
 * across and `t` along it from the middle of the fat end toward the
 * narrow one.
 */
export function eggAt(lx: number, ly: number, scale = 1): { edge: number; x: number; t: number } {
  const x = lx / scale;
  const t = -(ly / scale - EASTER_EGG[0]);
  return { edge: pear(x, t, EASTER_EGG[1], EASTER_EGG[2], EASTER_EGG[3]) * scale, x, t };
}

/** The four paints of an egg: its shell, lit and deep, and its zigzag, dots and band. */
const EGGS: readonly (readonly [Rgb, Rgb, Rgb, Rgb, Rgb, Rgb])[] = [
  [LILAC, LILAC_LIT, LILAC_DEEP, CORAL, BUTTER, SKY],
  [PINK, PINK_LIT, PINK_DEEP, WHITE, BUTTER, SKY],
];

/** A decorated egg laid over what is there. `kind` 0 is the lilac one, 1 the pink one. */
function drawEgg(px: Rgb, lx: number, ly: number, scale: number, kind: number): Rgb {
  const part = eggAt(lx, ly, scale);
  if (part.edge > 4 * scale) return px;
  const out = shadowed(px, SHADOW, part.edge, 3.4 * scale, 0.6);
  if (part.edge > 0.6) return out;
  const [shell, pale, deep, zigzag, dots, band] = EGGS[kind];
  const { x, t } = part;
  let egg = shell;
  // A band round the narrow end, a zigzag round the middle, and a row of dots round the fat end.
  egg = mix(egg, band, smoothstep(0.5, 0, Math.abs(t - 7.1) - 0.95));
  const wave = Math.abs((((x / 2.5) % 2) + 2.5) % 2 - 1) * 2 - 1;
  egg = mix(egg, zigzag, smoothstep(0.5, 0, Math.abs(t - 2.9 - wave * 1.35) - 0.8));
  egg = mix(egg, dots, cover(disc((((x + 1.6) % 3.2) + 3.2) % 3.2 - 1.6, t + 2.4, 1.1), 0.45));
  // Round: paler toward the light, darker down the other side, and a shine.
  const light = Math.max(-1, Math.min(1, (-t * 0.5 - x) / 7 + 0.1));
  egg = light > 0 ? mix(egg, pale, light * 0.6) : mix(egg, deep, -light * 0.65);
  egg = mix(egg, WHITE, smoothstep(2.0, 0.6, Math.hypot(x + 3.0, t + 2.6)) * 0.75);
  return laid(out, egg, INK, part.edge, 1.25 * scale);
}

/** A daisy's edge in its seat's frame (negative inside), and whether the point is in its golden heart. */
export function daisyAt(lx: number, ly: number): { edge: number; heart: number } {
  const [, out, petal, heart] = EASTER_DAISY;
  const petals = spokes(lx, ly, 6, out, out, Math.PI / 6).d - petal;
  const middle = disc(lx, ly, heart);
  return { edge: Math.min(petals, middle), heart: middle };
}

export function makeEasterEggPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const lilac = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, true, EASTER_SEAT, 16));
  const pink = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, false, EASTER_SEAT, 16));
  const daisies = new kit.StickerSheet(midSeats(kit.FACE_FRAMES, EASTER_DAISY[0], 6));
  // White inside a violet rim: the rim is what parts the ring from the pale grass, and so the Green sticker from the green shell.
  const ring = { plate: WHITE, band: WHITE, lit: WHITE, shade: RIM, width: EASTER_RING, shadow: 0.85 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The meadow: new grass in soft drifts, and short blades of it, finer than the drifts.
    const soft = fbm(kit.cubeNoise, P, [30, 14, 6], [1, 0.6, 0.3]);
    let px: Rgb = soft > 0 ? mix(MEADOW, MEADOW_LIT, soft * 1.5) : mix(MEADOW, MEADOW_SHADE, -soft * 1.4);
    const blade = kit.cubeNoise([P[0] * 3.1 + 2, P[1] * 3.1 + 7, P[2] * 3.1 + 4], 4);
    px = mix(px, BLADE, smoothstep(0.68, 0.86, blade) * 0.5);

    for (const hit of daisies.hits(P)) {
      const part = daisyAt(hit.lx, hit.ly);
      if (part.edge > 3) continue;
      px = shadowed(px, SHADOW, part.edge, 2, 0.5);
      px = laid(px, mix(WHITE, PETAL_SHADE, smoothstep(-1, 2.5, hit.lx - hit.ly) * 0.7), SHADOW, part.edge, 0.45);
      px = mix(px, HEART, cover(part.heart));
    }
    for (const hit of lilac.hits(P)) px = drawEgg(px, hit.lx, hit.ly, 1, 0);
    for (const hit of pink.hits(P)) px = drawEgg(px, hit.lx, hit.ly, 1, 1);

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one lilac egg standing in the grass, narrow end up, with a pair of rabbit ears behind it. */
export function easterEggCard(shell: Painter): Painter {
  const scale = 1.42;
  return cardWith(shell, (x, y, under) => {
    let px = mix(MEADOW_LIT, MEADOW, smoothstep(-16, 18, y) * 0.9);
    // Two ears, leaning apart, pink inside: all there is of the rabbit.
    for (const side of [-1, 1]) {
      const ex = (x - side * 6.4) * 0.94 + (y + 11) * side * 0.34;
      const ey = (y + 11) * 0.94 - (x - side * 6.4) * side * 0.34;
      const ear = oval(ex, ey, 3.6, 9.2);
      px = mix(px, SHADOW, smoothstep(2.4, 0, ear) * 0.35);
      px = laid(px, mix(EAR, EAR_PINK, cover(oval(ex, ey - 0.8, 1.7, 6.4))), INK, ear, 0.9);
    }
    // The card's rows run downward, and the egg's narrow end is up the picture: its frame's -y is the card's -y.
    px = drawEgg(px, x, y - 5.4, scale, 0);
    return mix(under, px, inRoundel(x, y));
  });
}
