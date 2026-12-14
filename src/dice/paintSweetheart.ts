import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { seg } from './shopPaintKitC';
import { laid, leanSeats, shadowed } from './shopPaintKitD';
import { heart } from './shopPaintKitF';

/**
 * SWEETHEART, the Valentine's Day dice (14 Dec 2026). A holiday dice:
 * sold only while Valentine's Day is on (`event: 'valentine'`).
 *
 * A VALENTINE CARD. The shell is blush-pink paper with a faint dot in
 * it. In two corners of every side is a big heart in deep rose, and in
 * the other two a white one with a rose edge, each whole and flat on
 * its side and tipped over, its point along one edge and its lobes
 * in the corner, so the four of a side tumble round the sticker like a
 * pinwheel. (Point to the corner, a heart's two straight sides ran
 * along the two edges of the dice and it read as a square bracket.) Every sticker sits on a paper doily, a ring of white lace
 * with a scalloped, pierced edge. The shelf card has one heart with an
 * arrow through it.
 *
 * NOT BUBBLEGUM, FLAMINGO, BLOSSOM OR STRAWBERRY. Those are pink all
 * over. This is pale blush with DARK rose and WHITE on it, and lace.
 *
 * THE COLORS KEEP OFF THE STICKERS. The rose is a deep raspberry, 32
 * ΔLab from the Red face (darker and bluer) and further from Purple;
 * the blush is 64 from Purple. The Red and Purple stickers sit on
 * white lace inside a deep rose band, never on a heart.
 * tests/shopDiceF.test.ts reads every hex and measures every texel.
 *
 * LIGHT IS PAINTED IN: each heart is padded, lit on its upper lobe
 * with a shine and shaded along the other side, and throws a shadow on
 * the paper; the lace has a shadow under its scallops.
 */

const BLUSH = rgb('#f7bccb');
const BLUSH_LIT = rgb('#fde0e7');
const BLUSH_SHADE = rgb('#e89bb0');
const SHADOW = rgb('#c06a86');
const ROSE = rgb('#b01f58');
const ROSE_LIT = rgb('#e0668f');
const ROSE_DEEP = rgb('#7a1038');
const INK = rgb('#6a0f30');
const WHITE = rgb('#fffafa');
const WHITE_SHADE = rgb('#e8c8d2');
const SHINE = rgb('#fff6f8');
const ARROW = rgb('#c9973a');
const ARROW_DARK = rgb('#8a5a14');

/** How far in from the middle of its side, along both axes, a heart's seat is. */
export const SWEETHEART_SEAT = 22.4;
/** How far a heart is tipped over from pointing at the corner of the dice, in radians: an eighth of a turn. */
export const SWEETHEART_LEAN = -Math.PI / 4;
/** A heart: how far its point is from its seat, back along the edge, and its size (point to notch). */
export const SWEETHEART_HEART: readonly [number, number] = [7.6, 15];
/** How many scallops the lace has, and how far outside the sticker's band it reaches at a scallop's crown, in texels. */
export const SWEETHEART_LACE: readonly [number, number] = [14, 3.6];

/** A heart's edge in its seat's frame, in texels (negative inside). */
export function sweetheartAt(lx: number, ly: number, scale = 1): number {
  return heart(lx / scale, ly / scale + SWEETHEART_HEART[0], SWEETHEART_HEART[1]) * scale;
}

/** A padded heart laid over what is there: deep rose, or white with a rose edge. */
function drawHeart(px: Rgb, lx: number, ly: number, scale: number, white: boolean): Rgb {
  const edge = sweetheartAt(lx, ly, scale);
  if (edge > 4 * scale) return px;
  const out = shadowed(px, SHADOW, edge, 3.2 * scale, 0.55);
  if (edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale + SWEETHEART_HEART[0];
  const s = SWEETHEART_HEART[1];
  // Padded: light from the upper left, a darker roll along the lower right, a shine on the left lobe.
  const light = Math.max(-1, Math.min(1, (y - s * 0.55 - x) / (s * 0.75)));
  const [fill, pale, deep] = white ? [WHITE, SHINE, WHITE_SHADE] : [ROSE, ROSE_LIT, ROSE_DEEP];
  let pad = light > 0 ? mix(fill, pale, light * 0.75) : mix(fill, deep, -light * 0.8);
  pad = mix(pad, deep, smoothstep(-3.2, -0.6, edge / scale) * 0.45);
  pad = mix(pad, SHINE, smoothstep(2.1, 0.7, Math.hypot(x + s * 0.3, y - s * 0.82)) * (white ? 0.5 : 0.8));
  return laid(out, pad, white ? ROSE : INK, edge, (white ? 1.5 : 1.05) * scale);
}

export function makeSweetheartPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const rose = new kit.StickerSheet(leanSeats(kit.FACE_FRAMES, true, SWEETHEART_SEAT, SWEETHEART_LEAN, 16));
  const white = new kit.StickerSheet(leanSeats(kit.FACE_FRAMES, false, SWEETHEART_SEAT, SWEETHEART_LEAN, 16));
  const dots = new SeedField(7, 0.3);
  const ring = { plate: WHITE, band: ROSE, lit: ROSE_LIT, shade: ROSE_DEEP, width: 0.1, shadow: 0 };
  const [scallops, reach] = SWEETHEART_LACE;
  const band = radius * 1.12;
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const d = Math.hypot(u, v);

    // The paper: blush pink, soft, with a faint pale dot in it.
    const soft = fbm(kit.cubeNoise, P, [32, 15, 7], [1, 0.6, 0.3]);
    let px: Rgb = soft > 0 ? mix(BLUSH, BLUSH_LIT, soft * 1.2) : mix(BLUSH, BLUSH_SHADE, -soft * 1.1);
    px = mix(px, BLUSH_LIT, cover(dots.nearest(P).d1 - 1.25) * 0.75);

    // The doily: white lace round the sticker, its edge a row of scallops, a hole pierced in each.
    if (d < band + reach + 3) {
      const turn = (Math.atan2(v, u) / (Math.PI * 2)) * scallops;
      const across = Math.abs(turn - Math.round(turn));
      // Each scallop is a round lobe: its crown `reach` out, the notches between them half that.
      const lace = d - band - reach * (0.45 + 0.55 * Math.cos(across * Math.PI));
      px = shadowed(px, SHADOW, lace, 2.2, 0.5);
      let paper = mix(WHITE, WHITE_SHADE, smoothstep(-1.6, 0, lace) * 0.55);
      // The hole in each scallop, and a row of pin pricks nearer the band.
      paper = mix(paper, BLUSH_SHADE, cover(Math.hypot((across * Math.PI * 2 * d) / scallops, d - band - reach * 0.5) - 0.85));
      paper = mix(paper, WHITE_SHADE, smoothstep(0.35, 0.5, Math.abs(across - 0.5) * 2 - 0.4) * smoothstep(1.4, 0.6, Math.abs(d - band - 0.9)) * 0.7);
      px = mix(px, paper, cover(lace));
    }

    for (const hit of white.hits(P)) px = drawHeart(px, hit.lx, hit.ly, 1, true);
    for (const hit of rose.hits(P)) px = drawHeart(px, hit.lx, hit.ly, 1, false);

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one deep rose heart on white lace, the right way up, with an arrow through it. */
export function sweetheartCard(shell: Painter): Painter {
  const scale = 1.62;
  return cardWith(shell, (x, y, under) => {
    let px = mix(WHITE, WHITE_SHADE, smoothstep(-14, 22, x * 0.5 + y) * 0.6);
    // The card's rows run downward: the lobes are up the picture, which is -y here.
    const lx = x;
    const ly = -(y - 0.6) - (SWEETHEART_HEART[0] - SWEETHEART_HEART[1] * 0.55) * scale;
    // The arrow goes in at the lower left and out at the upper right: its tail behind the heart, its head in front.
    const shaft = (ax: number, ay: number, bx: number, by: number) => seg(x, y, ax, ay, bx, by) - 0.95;
    const tail = Math.min(shaft(-18.5, 12.2, -9, 6.5), seg(x, y, -15.6, 10.5, -17.6, 15.2) - 0.8, seg(x, y, -15.6, 10.5, -20.4, 9) - 0.8);
    px = mix(px, ARROW_DARK, cover(tail - 0.7));
    px = mix(px, ARROW, cover(tail));
    px = drawHeart(px, lx, ly, scale, false);
    const along = (x - 9) * 0.857 + (y + 4.3) * -0.515;
    const off = Math.abs((x - 9) * 0.515 + (y + 4.3) * 0.857);
    // The head: a barb that narrows to a point.
    const head = Math.min(shaft(9, -4.3, 15, -7.9), along > 4.5 && along < 10.5 ? off - (10.5 - along) * 0.62 : 99);
    px = mix(px, ARROW_DARK, cover(head - 0.7));
    px = mix(px, ARROW, cover(head));
    return mix(under, px, inRoundel(x, y));
  });
}
