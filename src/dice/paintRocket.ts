import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats } from './shopPaintKitC';
import { disc, laid, lit, shadowed } from './shopPaintKitD';
import { lyingSeats, numbered } from './shopPaintKitE';

/**
 * ROCKET, a coin-shop dice (14 Dec 2026, the second shop round, and
 * the showpiece of its five: it alone does something, diceRocket.ts).
 *
 * TIN ROCKETS IN DEEP SPACE. The shell is the deep blue of space with
 * a drift of paler cloud through it and a few stars. In two corners of
 * every side flies a rocket out of an old picture book, whole and flat
 * on that side: a fat white hull with a teal nose and teal fins, a
 * round window, and an amber flame behind it. They chase each other
 * round the sticker, nose to tail. In the other two corners is a
 * planet with a ring round it: a sand one, a teal one or a pale moon.
 *
 * It is not the Galaxy (a violet swirl), the Starry or the Midnight
 * (plain stars), the Moon (one moon, silver light) or the Owl (navy
 * feathers): this is a blue with THINGS in it, white and teal and
 * amber, and nothing on it is red.
 *
 * THE COLORS KEEP OFF THE STICKERS. The blue is dark and grayed, 71
 * ΔLab from the nearest face and nothing like the bright Blue one; the
 * flame is an amber 24 from Orange (a detail needs 12), and small.
 * Each sticker sits in a pale steel ring like a porthole.
 * tests/shopDiceE.test.ts reads every hex written here and measures
 * every texel painted.
 *
 * LIGHT IS PAINTED IN: each hull is a round tube, lit along one side
 * and shaded along the other, with a shine on its window; each planet
 * is a ball with a lit limb, a dark one and bands, and its ring passes
 * behind it and in front; the flame has a pale hot heart.
 */

const SPACE = rgb('#0e426b');
const SPACE_DEEP = rgb('#071f3a');
const CLOUD = rgb('#1f6f9c');
const INK = rgb('#061528');
const HULL = rgb('#f4f6fa');
const HULL_SHADE = rgb('#b9c4d6');
const TEAL = rgb('#27c2c0');
const TEAL_LIT = rgb('#8fe8e2');
const TEAL_DEEP = rgb('#127a86');
const FLAME = rgb('#ffb238');
const FLAME_HOT = rgb('#fff0b8');
const FLAME_DEEP = rgb('#d98a3a');
const STAR = rgb('#eaf2ff');
const SAND = rgb('#e8c27a');
const SAND_DEEP = rgb('#b08a2a');
const CREAM = rgb('#fff2cf');
const WHITE = rgb('#ffffff');

/** The three planets: its light side, its dark side, and its ring. */
const PLANETS: readonly (readonly [Rgb, Rgb, Rgb])[] = [[SAND, SAND_DEEP, CREAM], [TEAL, TEAL_DEEP, TEAL_LIT], [HULL_SHADE, rgb('#6f7a86'), FLAME]];

/** How far in from the middle of its side, along both axes, a rocket sits, and a planet. */
export const ROCKET_SEAT = 21.8;
export const ROCKET_PLANET_SEAT = 21.9;
/** The rocket, along its own length from its seat: where its flame ends, its tail, where its nose starts to narrow, and its tip; and half its width. */
export const ROCKET_HULL: readonly [number, number, number, number, number] = [-11.2, -5.3, 3.7, 11.2, 3.5];
/** How far out a fin reaches from the middle of the hull. */
export const ROCKET_FIN = 6.4;
/** The window: how far along the hull, and its radius. */
export const ROCKET_WINDOW: readonly [number, number] = [2.2, 2.0];
/** A planet: its radius, half the width and half the depth of its ring, and the ring's tilt. */
export const ROCKET_PLANET: readonly [number, number, number, number] = [5.0, 10.2, 2.7, 0.3];

/** A triangle's edge, negative inside, from its three corners given counterclockwise. */
function triangle(x: number, y: number, c: readonly number[]): number {
  let edge = -Infinity;
  for (let k = 0; k < 3; k++) {
    const ax = c[k * 2];
    const ay = c[k * 2 + 1];
    const dx = c[((k + 1) % 3) * 2] - ax;
    const dy = c[((k + 1) % 3) * 2 + 1] - ay;
    edge = Math.max(edge, ((y - ay) * dx - (x - ax) * dy) / -Math.hypot(dx, dy));
  }
  return edge;
}

/**
 * How much of each part of a rocket covers a point, in its own frame
 * (y along it, nose at +y; x across): the edges of the whole rocket
 * without its flame, of the hull, a fin, the window and the flame, in
 * texels (negative inside), and how far along the hull the point is.
 */
export function rocketAt(lx: number, ly: number, scale = 1): { edge: number; hull: number; fin: number; pane: number; flame: number; along: number } {
  const x = lx / scale;
  const y = ly / scale;
  const ax = Math.abs(x);
  const [burnt, tail, shoulder, tip, half] = ROCKET_HULL;
  // A tube, drawn in a little at the tail, and rounded to a point at the nose.
  const wide = y > shoulder
    ? half * Math.sqrt(Math.max(0, 1 - ((y - shoulder) / (tip - shoulder)) ** 2))
    : half - 0.45 * Math.max(0, (shoulder - 4 - y) / (shoulder - 4 - tail)) ** 2;
  const hull = Math.max(ax - wide, tail - y, y - tip);
  // A fin each side, swept back past the tail.
  const fin = triangle(ax, y, [half - 0.6, tail + 5.2, half - 0.6, tail - 0.2, ROCKET_FIN, tail - 1.6]);
  const pane = disc(x, y - ROCKET_WINDOW[0], ROCKET_WINDOW[1]);
  // The flame: widest just behind the tail, drawn out to a point.
  const t = (tail - 0.4 - y) / (tail - 0.4 - burnt);
  const flame = t < 0 || t > 1 ? 9 : ax - 2.5 * Math.pow(1 - t, 0.7) * (0.55 + 0.45 * Math.min(1, t * 5));
  return { edge: Math.min(hull, fin) * scale, hull: hull * scale, fin: fin * scale, pane: pane * scale, flame: flame * scale, along: y };
}

/** A rocket laid over what is there. */
function drawRocket(px: Rgb, lx: number, ly: number, scale: number): Rgb {
  const part = rocketAt(lx, ly, scale);
  if (Math.min(part.edge, part.flame) > 4 * scale) return px;
  const x = lx / scale;
  const [burnt, tail, shoulder, , half] = ROCKET_HULL;
  // The flame, and its glow on the dark behind it.
  let out = mix(px, FLAME_DEEP, smoothstep(2.6 * scale, 0, part.flame) * 0.45);
  const heat = (tail - part.along) / (tail - burnt);
  let fire = mix(FLAME, FLAME_DEEP, smoothstep(0.35, 1, heat) * 0.8);
  fire = mix(fire, FLAME_HOT, smoothstep(0.2 * scale, -1.5 * scale, part.flame) * smoothstep(0.75, 0.1, heat));
  out = mix(out, fire, cover(part.flame));
  out = shadowed(out, INK, part.edge, 2.2 * scale, 0.7);
  if (part.edge > 0.6) return out;
  const line = 0.9 * scale;
  // The fins: teal, the far half of each a shade deeper.
  out = laid(out, mix(TEAL, TEAL_DEEP, smoothstep(-0.5, 2.5, x) * 0.6), INK, part.fin, line);
  // The hull: a white tube, lit along one side and shaded along the other, with a teal nose and a teal band at the tail.
  const round = x / half;
  let tube = round < 0 ? HULL : mix(HULL, HULL_SHADE, round * 0.95);
  tube = mix(tube, HULL_SHADE, smoothstep(0.35, 0.9, Math.abs(round + 0.1)) * 0.25);
  const nose = smoothstep(shoulder + 3.1, shoulder + 3.9, part.along);
  const band = smoothstep(tail + 1.9, tail + 1.2, part.along);
  const paint = round < -0.1 ? mix(TEAL, TEAL_LIT, smoothstep(-0.1, -0.7, round) * 0.6) : mix(TEAL, TEAL_DEEP, smoothstep(0, 0.9, round) * 0.7);
  tube = mix(tube, paint, Math.max(nose, band));
  // A dark line where the nose and the band are painted on.
  tube = mix(tube, INK, Math.max(smoothstep(0.55, 0.15, Math.abs(part.along - shoulder - 3.4)), smoothstep(0.55, 0.15, Math.abs(part.along - tail - 1.6))) * 0.6);
  out = laid(out, tube, INK, part.hull, line);
  // The window: a dark rim, teal glass, a shine.
  out = mix(out, INK, cover(part.pane - 0.75 * scale));
  const glass = mix(TEAL, TEAL_LIT, smoothstep(0.2, 1, lit(x, part.along - ROCKET_WINDOW[0], ROCKET_WINDOW[1])));
  return mix(out, glass, cover(part.pane));
}

/** A planet with its ring, in its own frame: the edge of the ball, how far a point is from the middle of the ring's band, and whether the ring is in front there. */
export function planetAt(lx: number, ly: number, scale = 1): { ball: number; ring: number; front: boolean } {
  const x = lx / scale;
  const y = ly / scale - 0.6;
  const [r, rx, ry, tilt] = ROCKET_PLANET;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const qx = x * c + y * s;
  const qy = -x * s + y * c;
  // The ring is a flat hoop seen nearly edge on: an oval band.
  const e = Math.hypot(qx / rx, qy / ry);
  return { ball: disc(x, y, r) * scale, ring: Math.abs(e - 0.86) * ry * scale - 0.5 * scale, front: qy < 0 };
}

/** A planet laid over what is there. */
function drawPlanet(px: Rgb, which: number, lx: number, ly: number, scale: number): Rgb {
  const part = planetAt(lx, ly, scale);
  if (Math.min(part.ball, part.ring) > 3 * scale) return px;
  const [fair, dark, hoop] = PLANETS[which];
  const x = lx / scale;
  const y = ly / scale - 0.6;
  let out = shadowed(px, INK, Math.min(part.ball, part.ring), 2 * scale, 0.6);
  const band = (o: Rgb) => mix(o, mix(hoop, INK, smoothstep(-0.5 * scale, 0.35 * scale, part.ring) * 0.7), cover(part.ring));
  // The far half of the ring, then the ball over it, then the near half over the ball.
  if (!part.front) out = band(out);
  const light = lit(x, y, ROCKET_PLANET[0]);
  let ball = light > 0 ? mix(fair, WHITE, light * 0.45) : mix(fair, dark, -light * 0.95);
  ball = mix(ball, dark, smoothstep(0.3, 0.8, Math.sin(y * 1.7 + x * 0.35 + which)) * 0.35);
  out = laid(out, ball, INK, part.ball, 0.8 * scale);
  return part.front ? band(out) : out;
}

/** Space at a point of the dice: deep blue, with a drift of paler cloud through it. */
function space(kit: PaintKit, P: readonly number[]): Rgb {
  const drift = fbm(kit.cubeNoise, P, [36, 18, 9], [1, 0.55, 0.3]);
  const wisp = fbm(kit.cubeNoise, [P[0] + 60, P[1] + 20, P[2] + 90], [22, 10], [1, 0.5]);
  let px: Rgb = drift > 0 ? mix(SPACE, CLOUD, drift * 1.2) : mix(SPACE, SPACE_DEEP, -drift * 1.5);
  return mix(px, CLOUD, smoothstep(0.12, 0.42, wisp) * 0.45);
}

export function makeRocketPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const rockets = new kit.StickerSheet(lyingSeats(kit.FACE_FRAMES, true, ROCKET_SEAT, 16));
  const planets = new kit.StickerSheet(numbered(cornerSeats(kit.FACE_FRAMES, false, ROCKET_PLANET_SEAT, 14)));
  const stars = new kit.StickerSheet(kit.scatterStickers(207, 4, 2.6, 8, 3.4, 14));
  const ring = { plate: SPACE_DEEP, band: HULL_SHADE, lit: HULL, shade: INK, width: 0.11, shadow: 0.55 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    let px = space(kit, P);
    // Stars: most a round speck, one in three a four-pointed twinkle.
    for (const hit of stars.hits(P)) {
      const r = 0.8 + hit.s.h * 0.7;
      const d = hit.s.h > 0.66
        ? (Math.sqrt(Math.abs(hit.lx)) + Math.sqrt(Math.abs(hit.ly)) - Math.sqrt(r * 2.4)) * Math.sqrt(r * 2.4)
        : Math.hypot(hit.lx, hit.ly) - r;
      px = mix(px, CLOUD, smoothstep(1.6, 0, d) * 0.5);
      px = mix(px, STAR, cover(d));
    }
    for (const hit of planets.hits(P)) px = drawPlanet(px, hit.s.kind, hit.lx, hit.ly, 1);
    for (const hit of rockets.hits(P)) px = drawRocket(px, hit.lx, hit.ly, 1);
    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: one rocket climbing across the card, a ringed planet behind it and a few stars. */
export function rocketCard(shell: Painter): Painter {
  const scale = 1.85;
  const lean = 0.55;
  return cardWith(shell, (x, y, under) => {
    let px = mix(CLOUD, SPACE_DEEP, smoothstep(-20, 14, y - x * 0.3) * 0.95);
    for (const [bx, by, r] of [[-14, -12, 1.2], [-17, 3, 0.9], [4, -17, 0.9], [15, 12, 1.1], [-5, 16, 0.8]] as const) px = mix(px, STAR, cover(Math.hypot(x - bx, y - by) - r));
    // The card's rows run downward: up the picture is -y here.
    px = drawPlanet(px, 0, x - 12.5, -(y + 11), 0.62);
    const up = -(y - 1.5);
    const ax = x + 1.5;
    px = drawRocket(px, ax * Math.cos(lean) - up * Math.sin(lean), ax * Math.sin(lean) + up * Math.cos(lean), scale);
    return mix(under, px, inRoundel(x, y));
  });
}
