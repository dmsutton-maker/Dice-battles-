import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { poleSeats, soloSeats } from './shopPaintKitC';
import { box, disc, laid, shadowed, wedge } from './shopPaintKitD';
import { crescent, restSeats } from './shopPaintKitF';

/**
 * PUMPKIN, the Halloween dice (14 Dec 2026). A holiday dice: sold only
 * while Halloween is on (`event: 'halloween'`).
 *
 * A PUMPKIN PATCH ON A PLUM NIGHT. The shell is the deep plum of an
 * autumn evening with a few far stars. In one corner of every side
 * sits a round pumpkin lantern, whole and flat on its side, its stalk
 * to the corner of the dice: fat ribs, two big round eyes and a wide
 * smile with one square tooth, all lit warm from inside. Straight
 * across the side from it sits a second pumpkin, not carved: so the
 * pumpkins are the two biggest things on every side, and it is the
 * pumpkin that carries the dice. The first build had one small
 * lantern a side, and on a phone the moon and the candy corn were as
 * much of it as the pumpkin was (the review of 14 Dec 2026). In the
 * two corners left are a crescent moon and one piece of candy corn,
 * point to the corner.
 *
 * NOTHING SCARY. The lantern is smiling, its eyes are round, and there is nothing else on the dice that has a face:
 * no ghosts, bats, spiders, skulls or webs. And ONE lantern to a
 * corner of the dice (soloSeats in shopPaintKitC.ts: six lanterns in
 * six corners), so no corner shows more than one pair of eyes: the
 * second pumpkin of a side has no face at all, and round a corner of
 * the dice there is one lantern, one plain pumpkin and one candy corn.
 *
 * THE COLORS KEEP OFF THE STICKERS, ORANGE ABOVE ALL. The pumpkin is a
 * burnt orange, browner and darker than the Orange face (24 ΔLab from
 * it) and outlined in ink; the Orange sticker sits in a pale cream
 * ring on plum, never touching a pumpkin. The glow in the lantern is a
 * warm cream, 49 from Yellow; the candy corn's base is an amber 32
 * from Orange. tests/shopDiceF.test.ts reads every hex and measures
 * every texel.
 *
 * LIGHT IS PAINTED IN: every rib of the pumpkin is round, pale down
 * its middle and dark in the grooves; the lantern lights the night
 * round it; the moon has a soft halo; and the candy corn is lit down
 * one side.
 */

const NIGHT = rgb('#3a1f4f');
const NIGHT_LIT = rgb('#55306f');
const NIGHT_DEEP = rgb('#22102f');
const INK = rgb('#1a0a22');
const PUMPKIN = rgb('#c8641c');
const PUMPKIN_LIT = rgb('#e58a3a');
const PUMPKIN_SHADE = rgb('#8a3d0e');
const PUMPKIN_DEEP = rgb('#5e2608');
const GLOW = rgb('#ffe6a0');
const GLOW_HOT = rgb('#fff6d6');
const WARMTH = rgb('#7a3f4a');
const STALK = rgb('#5f7a2e');
const STALK_SHADE = rgb('#3d5220');
const CREAM = rgb('#fff3dc');
const AMBER = rgb('#e3ab3d');
const AMBER_LIT = rgb('#f5d27c');
const MOON = rgb('#f2e9c4');
const MOON_SHADE = rgb('#cbbf94');
const HALO = rgb('#6a4a80');
const SPECK = rgb('#d8c8e6');

/** How far in from the middle of its side, along both axes, a pumpkin's seat is; and a moon's or a candy corn's. */
export const PUMPKIN_SEAT = 22;
export const PUMPKIN_SIDE_SEAT = 22.5;
/** The pumpkin's ribs: each one's middle across, and its two radii. Its middle is PUMPKIN_UP toward the corner of the dice from its seat. */
export const PUMPKIN_RIBS: readonly (readonly [number, number, number])[] = [[0, 4.6, 6.6], [3.7, 4.4, 6.3], [-3.7, 4.4, 6.3], [6.7, 3.3, 5.5], [-6.7, 3.3, 5.5]];
export const PUMPKIN_UP = 0.2;
/** The grooves between the ribs: half the pumpkin's width and half its height, then how far across each groove is, as a share of the width. */
export const PUMPKIN_GROOVE: readonly number[] = [10, 6.9, 0.24, 0.66];
/** How much bigger than its drawing a lantern is on the dice, and the plain pumpkin across the side from it. */
export const PUMPKIN_SCALE: readonly [number, number] = [1.1, 1.04];
/** An eye: across, up, and its radius. Round: a round eye is a friendly one, and a big one is seen on a phone. */
export const PUMPKIN_EYE: readonly [number, number, number] = [3.5, 2.6, 1.95];
/** The moon: how far toward the corner its middle is, its radius, the bite's radius, and where the bite's middle is. */
export const PUMPKIN_MOON: readonly [number, number, number, number, number] = [0.6, 7.0, 5.9, 3.6, 1.6];
/** A piece of candy corn: where its base and its point are, toward the corner, and half the width of its base. */
export const PUMPKIN_CORN: readonly [number, number, number] = [-6.3, 9.3, 5.9];

/**
 * What of a lantern covers a point in its seat's frame: its edge
 * (negative inside), the edge of its stalk, the edge of what is carved
 * out of it (eyes, nose and smile, negative inside), how far
 * across its own rib the point is, 0 on the rib's middle to 1 at its
 * side, and how far it is from the nearest groove between two ribs,
 * in the drawing's own texels. The small nose is carved only where there is room to see it
 * (`nosed`: the shelf card); on the dice it ran the eyes and the smile
 * into one bright blot.
 */
export function pumpkinAt(lx: number, ly: number, scale = 1, nosed = false): { edge: number; body: number; stalk: number; face: number; eyes: number; rib: number; groove: number } {
  const x = lx / scale;
  const y = ly / scale - PUMPKIN_UP;
  let body = 99;
  let rib = 1;
  for (const [cx, rx, ry] of PUMPKIN_RIBS) {
    const q = Math.hypot((x - cx) / rx, y / ry);
    body = Math.min(body, (q - 1) * Math.min(rx, ry));
    rib = Math.min(rib, q);
  }
  // The grooves run from the stalk to the foot like the lines on a globe, bowing out toward the pumpkin's sides.
  const bow = PUMPKIN_GROOVE[0] * Math.sqrt(Math.max(0.04, 1 - (y / PUMPKIN_GROOVE[1]) * (y / PUMPKIN_GROOVE[1])));
  let groove = 9;
  for (let k = 2; k < PUMPKIN_GROOVE.length; k++) groove = Math.min(groove, Math.abs(Math.abs(x) - PUMPKIN_GROOVE[k] * bow));
  const stalk = box(x - 0.5, y - 7.4, 1.5, 1.9, 0.6);
  // Two round eyes; a small nose; and a wide smile, a crescent with one square tooth left in it.
  const [ex, ey, er] = PUMPKIN_EYE;
  const eyes = disc(Math.abs(x) - ex, y - ey, er);
  const nose = nosed ? wedge(x, y + 0.9, 0.75, 0.4) : 99;
  const smile = Math.max(disc(x, y - 1.0, 6.4), 6.9 - Math.hypot(x, y - 4.3), Math.abs(x) - 5.7, -box(x - 1.5, y + 2.9, 0.85, 0.9, 0.2));
  return { edge: Math.min(body, stalk) * scale, body: body * scale, stalk: stalk * scale, face: Math.min(eyes, nose, smile) * scale, eyes: eyes * scale, rib, groove };
}

/** A pumpkin laid over what is there: a lantern, lit from inside, when it is `carved`; a whole one when not. */
function drawPumpkin(px: Rgb, lx: number, ly: number, scale: number, carved = true, nosed = false): Rgb {
  const r = Math.hypot(lx, ly) / scale;
  if (r > 16) return px;
  const part = pumpkinAt(lx, ly, scale, nosed);
  // The lantern lights the night round it, and lies in a shadow.
  let out = carved ? mix(px, WARMTH, smoothstep(14, 6, r) * 0.6) : px;
  out = shadowed(out, INK, part.edge, 2.6 * scale, 0.55);
  if (part.edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale - PUMPKIN_UP;
  out = laid(out, mix(STALK, STALK_SHADE, smoothstep(-0.6, 0.9, x - 0.5)), INK, part.stalk, 0.7 * scale);
  // Each rib is round: pale down its middle, dark in the groove at its side. Light from the upper left.
  const light = Math.max(-1, Math.min(1, (y - x) / 12));
  let skin = light > 0 ? mix(PUMPKIN, PUMPKIN_LIT, light * 0.8) : mix(PUMPKIN, PUMPKIN_SHADE, -light * 0.7);
  skin = mix(skin, PUMPKIN_LIT, smoothstep(0.6, 0.1, part.rib) * 0.45);
  skin = mix(skin, PUMPKIN_SHADE, smoothstep(0.74, 1, part.rib) * 0.55);
  // The groove between two ribs: a dark line from the stalk to the foot. It is what says pumpkin and not orange.
  skin = mix(skin, PUMPKIN_DEEP, smoothstep(0.75, 0.15, part.groove) * (carved ? 0.55 * smoothstep(0.6, 2.2, part.face / scale) : 0.8));
  out = laid(out, skin, INK, part.body, 0.9 * scale);
  if (!carved) return out;
  // The candle inside: warm cream, hottest in the middle, with a dark cut edge.
  const lit = mix(GLOW, GLOW_HOT, smoothstep(5, 0.5, Math.hypot(x, y + 1)));
  out = mix(out, PUMPKIN_SHADE, cover(part.face - 0.7 * scale) * 0.8);
  return mix(out, lit, cover(part.face));
}

/** The moon's edge in its seat's frame, in texels (negative inside). */
export function moonAt(lx: number, ly: number): number {
  const [up, r, bite, bx, by] = PUMPKIN_MOON;
  return crescent(lx, ly - up, r, bite, bx, by);
}

/** What of a piece of candy corn covers a point in its seat's frame: its edge (negative inside), and how far up it the point is, 0 at its base to 1 at its point. */
export function candyCornAt(lx: number, ly: number): { edge: number; t: number } {
  const [base, point, half] = PUMPKIN_CORN;
  const long = point - base;
  const round = 1.5;
  // A triangle with rounded corners: its two long sides and its base, each moved in by the rounding.
  const side = (Math.abs(lx) * long + (ly - base) * half - half * long) / Math.hypot(long, half);
  const qx = side + round;
  const qy = base - ly + round;
  return { edge: Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round, t: (ly - base) / long };
}

export function makePumpkinPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const lanterns = new kit.StickerSheet(soloSeats(kit.FACE_FRAMES, PUMPKIN_SEAT, 18));
  const moons = new kit.StickerSheet(poleSeats(kit.FACE_FRAMES, PUMPKIN_SIDE_SEAT, 14));
  // Of the two corners left on a side: the one straight across from the lantern has the plain pumpkin, the other the candy corn.
  const pumpkins = new kit.StickerSheet(restSeats(kit.FACE_FRAMES, PUMPKIN_SEAT, 18).filter((s) => s.kind === 0));
  const corn = new kit.StickerSheet(restSeats(kit.FACE_FRAMES, PUMPKIN_SIDE_SEAT, 14).filter((s) => s.kind === 1));
  const specks = new SeedField(8, 0.85, (x, y, z) => Math.abs((Math.sin(x * 5.3 + y * 3.7 + z * 8.9) * 271.9) % 1) > 0.5);
  const ring = { plate: NIGHT_DEEP, band: MOON, lit: CREAM, shade: MOON_SHADE, width: 0.13, shadow: 0.5 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The night: deep plum, uneven like thin cloud, with a few far stars.
    const soft = fbm(kit.cubeNoise, P, [34, 16, 7], [1, 0.6, 0.3]);
    let px: Rgb = soft > 0 ? mix(NIGHT, NIGHT_LIT, soft * 1.5) : mix(NIGHT, NIGHT_DEEP, -soft * 1.5);
    if (Math.hypot(Math.abs(u) - PUMPKIN_SIDE_SEAT, Math.abs(v) - PUMPKIN_SIDE_SEAT) > 11) {
      px = mix(px, SPECK, cover(specks.nearest(P).d1 - 0.7) * 0.7);
    }

    for (const hit of moons.hits(P)) {
      const edge = moonAt(hit.lx, hit.ly);
      if (edge > 7) continue;
      // A soft halo, then the moon: pale cream, shaded along its inner curve.
      px = mix(px, HALO, smoothstep(6.5, 0, edge) * 0.7);
      px = laid(px, mix(MOON, MOON_SHADE, smoothstep(-2.4, -0.3, PUMPKIN_MOON[2] - Math.hypot(hit.lx - PUMPKIN_MOON[3], hit.ly - PUMPKIN_MOON[0] - PUMPKIN_MOON[4])) * 0.8), INK, edge, 0.7);
    }
    for (const hit of corn.hits(P)) {
      const part = candyCornAt(hit.lx, hit.ly);
      if (part.edge > 4) continue;
      px = shadowed(px, INK, part.edge, 2.6, 0.55);
      // Three bands: amber at the base, pumpkin in the middle, cream at the point. Lit down one side.
      const band: Rgb = part.t < 0.36 ? AMBER : part.t < 0.7 ? PUMPKIN : CREAM;
      const pale: Rgb = part.t < 0.36 ? AMBER_LIT : part.t < 0.7 ? PUMPKIN_LIT : GLOW_HOT;
      const dark: Rgb = part.t < 0.36 ? PUMPKIN : part.t < 0.7 ? PUMPKIN_SHADE : MOON_SHADE;
      const side = hit.lx * hit.s.h;
      px = laid(px, side < -0.6 ? mix(band, pale, 0.6) : mix(band, dark, smoothstep(0, 4, side) * 0.55), INK, part.edge, 0.85);
    }
    for (const hit of pumpkins.hits(P)) px = drawPumpkin(px, hit.lx, hit.ly, PUMPKIN_SCALE[1], false);
    for (const hit of lanterns.hits(P)) px = drawPumpkin(px, hit.lx, hit.ly, PUMPKIN_SCALE[0]);

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one big smiling lantern in the night, the right way up, with the moon behind its shoulder. */
export function pumpkinCard(shell: Painter): Painter {
  const scale = 1.78;
  return cardWith(shell, (x, y, under) => {
    let px = mix(NIGHT_LIT, NIGHT_DEEP, smoothstep(-8, 22, Math.hypot(x, y)) * 0.9);
    const moon = crescent(x - 13.6, y + 13.4, 5.2, 4.7, 2.5, -1.0);
    px = mix(px, HALO, smoothstep(5, 0, moon) * 0.7);
    px = mix(px, MOON, cover(moon));
    // The card's rows run downward: the stalk is up the picture, which is -y here.
    px = drawPumpkin(px, x, -(y - 2.6), scale, true, true);
    return mix(under, px, inRoundel(x, y));
  });
}
