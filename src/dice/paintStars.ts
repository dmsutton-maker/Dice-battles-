import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats, seg } from './shopPaintKitC';
import { laid, shadowed } from './shopPaintKitD';
import { spokes, star5 } from './shopPaintKitF';

/**
 * STARS, the Fourth of July dice (14 Dec 2026). A holiday dice: sold
 * only while the Fourth of July is on (`event: 'july4'`).
 *
 * RED, WHITE AND BLUE ON A SUMMER NIGHT. The shell is a navy evening
 * sky. In two corners of every side is a big five-point star, whole
 * and flat on its side, one point to the corner of the dice: one of
 * them white, the other a brick red with a white edge. In the other
 * two corners is a sparkler, the kind held in the hand: a thin wire up
 * from the corner with a crackle of warm sparks on its end.
 *
 * NOT STARRY. The Starry dice is a navy one with many small white
 * stars, and the first build of this (two white stars, two small gold
 * bursts and a string of bunting that was a tick mark on a phone) sat
 * between it and the Fireworks. So the bunting is gone, the stars are
 * as big as a corner takes, and one star in two is RED: no other dark
 * blue dice has red on it (the review of 14 Dec 2026).
 *
 * NOT A FLAG. There are no stripes and no canton: the stars are two
 * to a side, in corners, and nothing is laid out the way any
 * country's flag is.
 *
 * THE COLORS KEEP OFF THE STICKERS. The navy is 60 ΔLab from the Blue
 * face, far darker and grayer. The red is a muted brick, browner and
 * duller than the Red face (23 from it), with a white edge and an ink
 * line round it; the Red and Blue stickers both sit in a cream ring.
 * The sparks are a warm amber-white, never Yellow.
 * tests/shopDiceF.test.ts reads every hex and measures every texel.
 *
 * LIGHT IS PAINTED IN: a star is faceted, each of its five arms lit
 * on one side of its ridge and shaded on the other; a sparkler lights
 * the dark round it, white-hot in the middle; and the sky is uneven.
 */

const NAVY = rgb('#16306b');
const NAVY_LIT = rgb('#254a94');
const NAVY_DEEP = rgb('#0c1c44');
const INK = rgb('#081230');
const WHITE = rgb('#fbfbff');
const STAR_SHADE = rgb('#c3cde6');
const STAR_DEEP = rgb('#8d9cc8');
const BRICK = rgb('#b24a3f');
const BRICK_LIT = rgb('#cf7163');
const BRICK_DEEP = rgb('#8a352e');
const CREAM = rgb('#f3e6c8');
const SPARK = rgb('#f5c060');
const SPARK_LIT = rgb('#fff1c9');
const SPARK_GLOW = rgb('#6a5a78');
const WIRE = rgb('#9aa3b8');
const WIRE_LIT = rgb('#d5dbea');
const RING_SHADE = rgb('#9c8f6a');

/** How far in from the middle of its side, along both axes, a star's or a sparkler's seat is. */
export const STARS_SEAT = 22;
/** A star: how far its middle is from its seat toward the corner of the dice, how far out its points reach, and how deep its notches are cut. */
export const STARS_STAR: readonly [number, number, number] = [1.3, 10.5, 0.56];
/** How wide the white edge of a red star is, in texels, the ink line round it included. */
export const STARS_EDGE = 2.1;
/** A sparkler: how far its burst reaches, where its wire starts and ends, toward the corner, and how far toward the corner the burst's middle is. */
export const STARS_SPARKLER: readonly [number, number, number, number] = [7.2, 1.5, 11.4, 0.4];

/** A star's edge in its seat's frame, in texels (negative inside). */
export function starAt(lx: number, ly: number, scale = 1): number {
  return star5(lx / scale, ly / scale - STARS_STAR[0], STARS_STAR[1], STARS_STAR[2]) * scale;
}

/** A faceted star laid over what is there: white, or (`red`) brick with a white edge. */
function drawStar(px: Rgb, lx: number, ly: number, scale: number, red = false): Rgb {
  const edge = starAt(lx, ly, scale);
  if (edge > 4 * scale) return px;
  const out = shadowed(px, INK, edge, 3 * scale, 0.6);
  if (edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale - STARS_STAR[0];
  // Each arm has a ridge down its middle: the side of it toward the light is pale, the other is in shade.
  const sector = (Math.PI * 2) / 5;
  const a = Math.atan2(x, y);
  const off = a - Math.round(a / sector) * sector;
  const depth = smoothstep(-2.4, -0.5, edge / scale);
  let star = mix(off > 0 ? STAR_SHADE : WHITE, STAR_DEEP, depth * (off > 0 ? 0.5 : 0.15));
  star = mix(star, WHITE, smoothstep(2.6, 0.5, Math.hypot(x, y)) * 0.6);
  if (red) {
    let brick = off > 0 ? mix(BRICK, BRICK_DEEP, 0.4) : mix(BRICK, BRICK_LIT, 0.45);
    brick = mix(brick, BRICK_LIT, smoothstep(3, 0.5, Math.hypot(x, y)) * 0.5);
    star = mix(WHITE, brick, cover(edge / scale + STARS_EDGE, 0.45));
  }
  return laid(out, star, INK, edge, 0.85 * scale);
}

/** What of a sparkler covers a point in its seat's frame: its burst's edge and its wire's (negative inside), and how hot the burst is there. */
export function sparklerAt(lx: number, ly: number, scale = 1): { edge: number; burst: number; wire: number; hot: number } {
  const x = lx / scale;
  const y = ly / scale;
  const [reach, from, to] = STARS_SPARKLER;
  const by = y - STARS_SPARKLER[3];
  const r = Math.hypot(x, by);
  // A crackle: six long thin sparks and six short ones between them, a small bead off the end of each long one, and a hot middle.
  const long = spokes(x, by, 6, 1.5, reach - 2, Math.PI / 2);
  const tip = spokes(x, by, 6, reach - 0.8, reach - 0.8, Math.PI / 2);
  const short = spokes(x, by, 6, 1.5, reach - 3.4, Math.PI / 2 + Math.PI / 6);
  const burst = Math.min(r - 2.2, long.d - 0.65, tip.d - 0.8, short.d - 0.6);
  const wire = seg(x, y, 0, from, 0, to) - 0.75;
  return { edge: Math.min(burst, wire) * scale, burst: burst * scale, wire: wire * scale, hot: smoothstep(5.5, 1.2, r) };
}

/** A sparkler laid over what is there: its wire, the dark lit round its burst, and the burst. */
function drawSparkler(px: Rgb, lx: number, ly: number, scale: number): Rgb {
  const r = Math.hypot(lx, ly - STARS_SPARKLER[3] * scale) / scale;
  if (r > 15) return px;
  const part = sparklerAt(lx, ly, scale);
  // The wire is a gray rod, lit along one side, with a dark line beside it so it shows on the navy.
  let out = mix(px, INK, cover(part.wire - 0.7) * 0.6);
  out = mix(out, lx < 0 ? WIRE_LIT : WIRE, cover(part.wire));
  out = mix(out, SPARK_GLOW, smoothstep(11.5, 2, r) * 0.8);
  return mix(out, mix(SPARK, SPARK_LIT, part.hot), cover(part.burst));
}

export function makeStarsPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const stars = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, true, STARS_SEAT, 16));
  const sparklers = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, false, STARS_SEAT, 16));
  const specks = new SeedField(8, 0.85, (x, y, z) => Math.abs((Math.sin(x * 4.3 + y * 2.9 + z * 6.1) * 613.1) % 1) > 0.5);
  const ring = { plate: NAVY_DEEP, band: CREAM, lit: WHITE, shade: RING_SHADE, width: 0.13, shadow: 0.5 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The sky: navy, uneven, with the last of the dusk in it and a few far-off pin pricks of light.
    const soft = fbm(kit.cubeNoise, P, [34, 16, 7], [1, 0.6, 0.3]);
    let px: Rgb = soft > 0 ? mix(NAVY, NAVY_LIT, soft * 1.5) : mix(NAVY, NAVY_DEEP, -soft * 1.5);
    if (Math.hypot(Math.abs(u) - STARS_SEAT, Math.abs(v) - STARS_SEAT) > 11) {
      px = mix(px, STAR_SHADE, cover(specks.nearest(P).d1 - 0.7) * 0.7);
    }

    for (const hit of sparklers.hits(P)) px = drawSparkler(px, hit.lx, hit.ly, 1);
    // Of a side's two stars, one is white and one is red.
    for (const hit of stars.hits(P)) px = drawStar(px, hit.lx, hit.ly, 1, hit.s.u > 0);

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one big white star in the night sky, a small red one at its shoulder and a sparkler's burst at its foot. */
export function starsCard(shell: Painter): Painter {
  const scale = 2.0;
  const small = 0.66;
  return cardWith(shell, (x, y, under) => {
    let px = mix(NAVY_LIT, NAVY_DEEP, smoothstep(-6, 22, Math.hypot(x, y)) * 0.9);
    const r = Math.hypot(x - 14.6, y - 10.8);
    px = mix(px, SPARK_GLOW, smoothstep(7, 1.5, r) * 0.7);
    const part = sparklerAt(x - 14.6, y - 10.8 + STARS_SPARKLER[3] * 0.62, 0.62);
    px = mix(px, mix(SPARK, SPARK_LIT, part.hot), cover(part.burst));
    // The card's rows run downward: a star's point is up the picture, which is -y here.
    px = drawStar(px, x + 13.6, -(y + 11.4) + STARS_STAR[0] * small, small, true);
    px = drawStar(px, x, -(y - 1.2) + STARS_STAR[0] * scale, scale);
    return mix(under, px, inRoundel(x, y));
  });
}
