import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats, seg } from './shopPaintKitC';
import { laid, shadowed } from './shopPaintKitD';
import { midSeats, spokes, star5 } from './shopPaintKitF';

/**
 * STARS, the Fourth of July dice (14 Dec 2026). A holiday dice: sold
 * only while the Fourth of July is on (`event: 'july4'`).
 *
 * A SUMMER NIGHT IN THE BACK YARD. The shell is a navy evening sky.
 * In two corners of every side is a big white five-point star, whole
 * and flat on its side, one point to the corner of the dice. In the
 * other two is a sparkler, the kind held in the hand: a thin wire up
 * from the corner with a burst of warm sparks on its end. And along
 * each edge of every side hangs a short string of bunting, three
 * paper flags in brick and cream.
 *
 * NOT A FLAG. There are no stripes and no canton: the stars are
 * scattered in corners, the red is three small triangles on a string,
 * and nothing is laid out the way any country's flag is.
 *
 * THE COLORS KEEP OFF THE STICKERS. The navy is 60 ΔLab from the Blue
 * face, far darker and grayer. The red is a muted brick, browner and
 * duller than the Red face (24 from it), small, and outlined in ink;
 * the Red and Blue stickers both sit in a cream ring. The sparks are
 * a warm amber-white, never Yellow. tests/shopDiceF.test.ts reads
 * every hex and measures every texel.
 *
 * LIGHT IS PAINTED IN: a star is faceted, each of its five arms lit
 * on one side of its ridge and shaded on the other; a sparkler lights
 * the dark round it, white-hot in the middle; a flag is lit along one
 * side; and the sky is uneven, paler low down like the last of dusk.
 */

const NAVY = rgb('#16306b');
const NAVY_LIT = rgb('#254a94');
const NAVY_DEEP = rgb('#0c1c44');
const INK = rgb('#081230');
const WHITE = rgb('#fbfbff');
const STAR_SHADE = rgb('#c3cde6');
const STAR_DEEP = rgb('#8d9cc8');
const BRICK = rgb('#a8433a');
const BRICK_LIT = rgb('#c4675a');
const CREAM = rgb('#f3e6c8');
const CREAM_SHADE = rgb('#cdbb92');
const STRING = rgb('#d8c9a0');
const SPARK = rgb('#f5c060');
const SPARK_LIT = rgb('#fff1c9');
const SPARK_GLOW = rgb('#6a5a78');
const WIRE = rgb('#9aa3b8');
const RING_SHADE = rgb('#9c8f6a');

/** How far in from the middle of its side, along both axes, a star's or a sparkler's seat is. */
export const STARS_SEAT = 22.4;
/** A star: how far its middle is from its seat toward the corner of the dice, how far out its points reach, and how deep its notches are cut. */
export const STARS_STAR: readonly [number, number, number] = [1.3, 8.7, 0.5];
/** A sparkler: how far its burst reaches, and where its wire starts and ends, toward the corner. */
export const STARS_SPARKLER: readonly [number, number, number] = [6.3, 1.5, 11.6];
/** Bunting: how far out from the middle of its side the string hangs, how far apart the flags are, half a flag's width, and how long a flag is. */
export const STARS_BUNTING: readonly [number, number, number, number] = [28.4, 5.6, 2.6, 4.8];

/** A star's edge in its seat's frame, in texels (negative inside). */
export function starAt(lx: number, ly: number, scale = 1): number {
  return star5(lx / scale, ly / scale - STARS_STAR[0], STARS_STAR[1], STARS_STAR[2]) * scale;
}

/** A faceted white star laid over what is there. */
function drawStar(px: Rgb, lx: number, ly: number, scale: number): Rgb {
  const edge = starAt(lx, ly, scale);
  if (edge > 4 * scale) return px;
  const out = shadowed(px, INK, edge, 3 * scale, 0.6);
  if (edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale - STARS_STAR[0];
  // Each arm has a ridge down its middle: the side of it toward the light is white, the other is in shade.
  const sector = (Math.PI * 2) / 5;
  const a = Math.atan2(x, y);
  const off = a - Math.round(a / sector) * sector;
  let star = mix(off > 0 ? STAR_SHADE : WHITE, STAR_DEEP, smoothstep(-2.4, -0.5, edge / scale) * (off > 0 ? 0.5 : 0.15));
  star = mix(star, WHITE, smoothstep(2.6, 0.5, Math.hypot(x, y)) * 0.6);
  return laid(out, star, INK, edge, 0.85 * scale);
}

/** What of a sparkler covers a point in its seat's frame: its burst's edge and its wire's (negative inside), and how hot the burst is there. */
export function sparklerAt(lx: number, ly: number, scale = 1): { edge: number; burst: number; wire: number; hot: number } {
  const x = lx / scale;
  const y = ly / scale;
  const [reach, from, to] = STARS_SPARKLER;
  const r = Math.hypot(x, y);
  // Seven long sparks with a bead on the end of each, seven short ones between, and a hot middle.
  const long = spokes(x, y, 7, 1.5, reach - 1.2, Math.PI / 2);
  const tip = spokes(x, y, 7, reach - 1, reach - 1, Math.PI / 2);
  const short = spokes(x, y, 7, 1.5, 3.9, Math.PI / 2 + Math.PI / 7);
  const burst = Math.min(r - 2.1, long.d - 0.7, tip.d - 1.0, short.d - 0.6);
  const wire = seg(x, y, 0, from, 0, to) - 0.6;
  return { edge: Math.min(burst, wire) * scale, burst: burst * scale, wire: wire * scale, hot: smoothstep(5.5, 1.2, r) };
}

/** A sparkler laid over what is there: its wire, the dark lit round its burst, and the burst. */
function drawSparkler(px: Rgb, lx: number, ly: number, scale: number): Rgb {
  const r = Math.hypot(lx, ly) / scale;
  if (r > 14) return px;
  const part = sparklerAt(lx, ly, scale);
  let out = mix(px, WIRE, cover(part.wire));
  out = mix(out, SPARK_GLOW, smoothstep(10.5, 2, r) * 0.8);
  return mix(out, mix(SPARK, SPARK_LIT, part.hot), cover(part.burst));
}

/** What of a string of bunting covers a point in its seat's frame: the edge of its flags (negative inside) and which flag, and how far from the string. */
export function buntingAt(lx: number, ly: number): { edge: number; flag: number; string: number } {
  const [, apart, half, long] = STARS_BUNTING;
  // The string sags toward the sticker between its two ends.
  const hang = (x: number) => 2.6 - 0.8 * (1 - (x / 8.6) * (x / 8.6));
  const flag = Math.max(-1, Math.min(1, Math.round(lx / apart)));
  const fx = Math.abs(lx - flag * apart);
  const fy = hang(flag * apart) - ly;
  const edge = Math.max(-fy, (fx * long + fy * half - half * long) / Math.hypot(long, half));
  return { edge, flag, string: Math.abs(lx) > 8.6 ? 9 : Math.abs(ly - hang(lx)) - 0.45 };
}

export function makeStarsPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const stars = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, true, STARS_SEAT, 15));
  const sparklers = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, false, STARS_SEAT, 15));
  const bunting = new kit.StickerSheet(midSeats(kit.FACE_FRAMES, STARS_BUNTING[0], 10));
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

    for (const hit of bunting.hits(P)) {
      const part = buntingAt(hit.lx, hit.ly);
      px = mix(px, STRING, cover(part.string));
      if (part.edge > 3) continue;
      px = shadowed(px, INK, part.edge, 2, 0.5);
      // Brick, cream, brick on one string and cream, brick, cream on the next. Lit down one side.
      const brick = (part.flag + hit.s.kind + 2) % 2 === 0;
      const paper = hit.lx - part.flag * STARS_BUNTING[1] < 0 ? (brick ? BRICK_LIT : CREAM) : brick ? BRICK : CREAM_SHADE;
      px = laid(px, paper, INK, part.edge, 0.55);
    }
    for (const hit of sparklers.hits(P)) px = drawSparkler(px, hit.lx, hit.ly, 1);
    for (const hit of stars.hits(P)) px = drawStar(px, hit.lx, hit.ly, 1);

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one big white star in the night sky, with a small sparkler's burst either side of it. */
export function starsCard(shell: Painter): Painter {
  const scale = 2.0;
  return cardWith(shell, (x, y, under) => {
    let px = mix(NAVY_LIT, NAVY_DEEP, smoothstep(-6, 22, Math.hypot(x, y)) * 0.9);
    for (const [bx, by] of [[-14.5, -11.5], [14.8, 10.6]]) {
      const r = Math.hypot(x - bx, y - by);
      px = mix(px, SPARK_GLOW, smoothstep(7, 1.5, r) * 0.7);
      const part = sparklerAt(x - bx, y - by, 0.62);
      px = mix(px, mix(SPARK, SPARK_LIT, part.hot), cover(part.burst));
    }
    // The card's rows run downward: the star's point is up the picture, which is -y here.
    px = drawStar(px, x, -(y - 1.2) + STARS_STAR[0] * scale, scale);
    return mix(under, px, inRoundel(x, y));
  });
}
