import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats } from './shopPaintKitC';
import { midSeats, spokes } from './shopPaintKitF';

/**
 * FIREWORKS, the New Year's dice (14 Dec 2026). A holiday dice: sold
 * only while New Year's is on (`event: 'newyear'` in diceSkins.ts), and
 * the showpiece of the six, the only one that does something
 * (diceFireworks.ts: a small burst of sparks where it lands).
 *
 * MIDNIGHT, AND THE SKY IS GOING OFF. The shell is a midnight indigo.
 * In every corner of every side a firework has just burst, whole and
 * flat on that side: in two corners a big gold one, in the other two
 * a teal one and a magenta-pink one. Between the bursts, along each
 * edge, lies a paper streamer, and a few flecks of confetti are
 * caught in the air. No numerals, no lettering: nothing on it names
 * a year.
 *
 * A FIREWORK, NOT A SNOWFLAKE. The first build drew each burst as
 * straight spokes of one length joined at the middle, and eight of
 * those in gold are a snowflake (the review of 14 Dec 2026). A burst
 * here is what a shell does in the sky: a small white-hot middle with
 * dark round it, then sparks flying out, each a thin trail that
 * thickens to a bright head at its far end, long ones and short ones
 * by turns, and all of them starting to FALL, so every trail bends
 * the same way (toward the sticker) and bends more the further out it
 * is. The gold one is a chrysanthemum of ten (never six or eight
 * straight arms: that is the snowflake); the teal one seven round
 * sparks on thin trails with seven small ones between; the pink one
 * a palm, seven fat fronds that droop the most.
 *
 * NOT STARRY, GALAXY, MIDNIGHT OR MOON. Those are dark blue with small
 * pale things on them. This is dark with four COLORS on it, each burst
 * as big as a corner takes, and nothing on it is a star.
 *
 * THE COLORS KEEP OFF THE STICKERS. The gold is an amber 30 ΔLab from
 * the Yellow face, the pink 46 from Red and further from Purple, the
 * teal 44 from Green; and every sticker sits in a ring of antique
 * gold. tests/shopDiceF.test.ts reads every hex written here and
 * measures every texel painted.
 *
 * LIGHT IS PAINTED IN: every burst lights the sky round it (a soft
 * glow in its own color), its middle is white-hot, each ray is
 * brighter toward its tip, and the sky itself is uneven, darker
 * toward the corners of the dice.
 */

const NIGHT = rgb('#221a5c');
const NIGHT_LIT = rgb('#33288a');
const NIGHT_DEEP = rgb('#120e36');
const GOLD = rgb('#f2b63c');
const GOLD_LIT = rgb('#ffe9a8');
const GOLD_GLOW = rgb('#6a4a6e');
const SILVER = rgb('#e6ebf7');
const TEAL = rgb('#27d3c3');
const TEAL_LIT = rgb('#b5f5ee');
const TEAL_GLOW = rgb('#1f5a8f');
const PINK = rgb('#f2479b');
const PINK_LIT = rgb('#ffc2de');
const PINK_GLOW = rgb('#6a2a8a');
const HOT = rgb('#fffdf6');
const RING = rgb('#d9a53a');
const RING_LIT = rgb('#ffe9a8');
const RING_SHADE = rgb('#8a5a14');

/** How far in from the middle of its side, along both axes, the middle of a burst sits. */
export const FIREWORKS_SEAT = 22.7;
/** How far a burst reaches from its middle, in texels, whichever way: the gold one, the teal one and the pink one. */
export const FIREWORKS_REACH: readonly [number, number, number] = [9.3, 8.9, 10];
/** How far a spark has fallen, in texels, for each texel squared it has flown out: the gold one, the teal one and the pink one. */
export const FIREWORKS_FALL: readonly [number, number, number] = [0.007, 0.006, 0.02];
/** How far toward the corner of the dice a burst's middle is from its seat, so that the fallen sparks keep clear of the ring. */
export const FIREWORKS_UP: readonly [number, number, number] = [0.9, 0.6, 1.7];
/** How far out from the middle of its side a streamer lies, and half its length. */
export const FIREWORKS_STREAMER: readonly [number, number] = [28.3, 6.4];

/** What of a burst covers a point: its edge in texels (negative inside), how hot it is there (0 its color, 1 white), and which of its two paints. */
export interface BurstHit { edge: number; hot: number; second: boolean }

const MISS: BurstHit = { edge: 9, hot: 0, second: false };

/**
 * A burst in its own frame, about its seat. `kind` 0 is the gold
 * chrysanthemum, 1 the teal ring, 2 the pink palm. Exported so the
 * shelf card draws the same burst, bigger, and the test can measure it.
 */
export function fireworkAt(lx: number, ly: number, kind: number, scale = 1): BurstHit {
  const x = lx / scale;
  const yy = ly / scale - FIREWORKS_UP[kind];
  const far = Math.hypot(x, yy);
  if (far > FIREWORKS_REACH[kind] + 1.5) return MISS;
  // Every spark is falling (toward -y), further the further out it has flown. Undo the fall, and the trails are straight spokes.
  const y = yy + FIREWORKS_FALL[kind] * far * far;
  const r = Math.hypot(x, y);
  // The white-hot middle, small, with dark between it and the sparks.
  let edge = r - 1.35;
  let hot = 1 - smoothstep(0.5, 1.6, r) * 0.35;
  let second = false;
  const take = (e: number, h: number, s: boolean) => { if (e < edge) { edge = e; hot = h; second = s; } };
  if (kind === 0) {
    // Five long gold trails and five shorter ones between them, each thin where it left the middle and thick at its head.
    // Five, never six or eight: six straight arms are a snowflake.
    const long = spokes(x, y, 5, 2.8, 7.0, Math.PI / 2);
    take(long.d - (0.5 + (long.along - 2.8) * 0.1), smoothstep(3.5, 7.0, long.along) * 0.3, false);
    const head = spokes(x, y, 5, 7.2, 7.2, Math.PI / 2);
    take(head.d - 1.3, 0.6, false);
    const short = spokes(x, y, 5, 2.8, 4.7, Math.PI / 2 + Math.PI / 5);
    take(short.d - (0.5 + (short.along - 2.8) * 0.1), 0.1, false);
    const tip = spokes(x, y, 5, 5.2, 5.2, Math.PI / 2 + Math.PI / 5);
    take(tip.d - 1.05, 0.2, true);
  } else if (kind === 1) {
    // Seven round sparks, each on the end of a thin trail, and seven small pale ones flying out between them.
    const outer = spokes(x, y, 7, 6.6, 6.6, Math.PI / 2);
    take(outer.d - 1.35, 0.1, false);
    const tail = spokes(x, y, 7, 2.8, 6.0, Math.PI / 2);
    take(tail.d - 0.5, 0.4, false);
    const inner = spokes(x, y, 7, 4.4, 4.4, Math.PI / 2 + Math.PI / 7);
    take(inner.d - 0.8, 0.5, true);
  } else {
    // Seven fat fronds that widen as they go, each ending in a pale head.
    const frond = spokes(x, y, 7, 3.0, 6.2, Math.PI / 2);
    take(frond.d - (0.55 + (frond.along - 3.0) * 0.22), smoothstep(6.2, 3.0, frond.along) * 0.25, false);
    const head = spokes(x, y, 7, 6.7, 6.7, Math.PI / 2);
    take(head.d - 1.3, 0.2, true);
  }
  return { edge: edge * scale, hot, second };
}

const PAINTS: readonly (readonly [Rgb, Rgb, Rgb])[] = [[GOLD, SILVER, GOLD_GLOW], [TEAL, TEAL_LIT, TEAL_GLOW], [PINK, PINK_LIT, PINK_GLOW]];

/** A burst laid over what is there: the sky lit round it, then its rays and sparks. */
function drawBurst(px: Rgb, lx: number, ly: number, kind: number, scale: number): Rgb {
  const r = Math.hypot(lx, ly - FIREWORKS_UP[kind] * scale) / scale;
  if (r > 13) return px;
  const [first, second, glow] = PAINTS[kind];
  let out = mix(px, glow, smoothstep(12.5, 2, r) * 0.8);
  if (r > FIREWORKS_REACH[kind] + 1.5) return out;
  const part = fireworkAt(lx, ly, kind, scale);
  if (part.edge > 0.6) return out;
  const paint = mix(part.second ? second : first, HOT, part.hot);
  out = mix(out, paint, cover(part.edge));
  return out;
}

/** How far a point is from the middle line of a streamer, in its own frame: a paper ribbon in three waves. */
export function streamerAt(lx: number, ly: number): number {
  const half = FIREWORKS_STREAMER[1];
  const x = Math.max(-half, Math.min(half, lx));
  return Math.hypot(lx - x, ly - 1.5 * Math.sin(x * 0.98)) - 0.85;
}

const PAPERS: readonly Rgb[] = [PINK, TEAL, GOLD, SILVER];

export function makeFireworksPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const gold = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, true, FIREWORKS_SEAT, 14));
  const color = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, false, FIREWORKS_SEAT, 14));
  const streamers = new kit.StickerSheet(midSeats(kit.FACE_FRAMES, FIREWORKS_STREAMER[0], 9));
  const flecks = new SeedField(11, 0.8, (x, y, z) => Math.abs((Math.sin(x * 3.1 + y * 5.7 + z * 9.3) * 917.3) % 1) > 0.35);
  const ring = { plate: NIGHT_DEEP, band: RING, lit: RING_LIT, shade: RING_SHADE, width: 0.13, shadow: 0.45 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The sky: indigo, uneven, darker toward the corners of the dice.
    const soft = fbm(kit.cubeNoise, P, [34, 16, 7], [1, 0.6, 0.3]);
    let px: Rgb = soft > 0 ? mix(NIGHT, NIGHT_LIT, soft * 1.3) : mix(NIGHT, NIGHT_DEEP, -soft * 1.5);
    px = mix(px, NIGHT_DEEP, smoothstep(46, 55, Math.hypot(P[0], P[1], P[2])) * 0.6);

    // Confetti in the air: a few small flecks of paper, kept out of the corners where the bursts are.
    if (Math.hypot(Math.abs(u) - FIREWORKS_SEAT, Math.abs(v) - FIREWORKS_SEAT) > 11.5) {
      const near = flecks.nearest(P);
      px = mix(px, PAPERS[Math.floor(near.h * 3.999)], cover(near.d1 - 1.25) * 0.9);
    }

    for (const hit of streamers.hits(P)) {
      const paper = PAPERS[(hit.s.kind + hit.s.face) % 3];
      const edge = streamerAt(hit.lx, hit.ly);
      // A ribbon is lit on the rise of each wave and shaded on the fall.
      px = mix(px, mix(paper, hit.ly > 1.5 * Math.sin(hit.lx * 0.98) ? HOT : NIGHT, 0.28), cover(edge));
    }
    for (const hit of gold.hits(P)) px = drawBurst(px, hit.lx, hit.ly, 0, 1);
    for (const hit of color.hits(P)) px = drawBurst(px, hit.lx, hit.ly, hit.s.u > 0 ? 1 : 2, 1);

    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one big gold burst in the night sky, with a small teal one and a pink one going off beside it. */
export function fireworksCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    let px = mix(NIGHT, NIGHT_DEEP, smoothstep(-6, 22, Math.hypot(x, y)) * 0.8);
    px = drawBurst(px, x - 13.2, y + 12.6, 1, 0.74);
    px = drawBurst(px, x + 13.6, y - 12.4, 2, 0.74);
    px = drawBurst(px, x + 1.2, y + 0.6, 0, 1.72);
    return mix(under, px, inRoundel(x, y));
  });
}
