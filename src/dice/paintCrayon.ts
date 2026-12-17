import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';
import { cornerSeats, seg } from './shopPaintKitC';
import { box, disc, shadowed } from './shopPaintKitD';
import { lyingSeats, numbered, star } from './shopPaintKitE';

/**
 * CRAYON, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * A CHILD'S DRAWING. The shell is white drawing paper with loose
 * scribbles of sky blue and pink rubbed across it. In two corners of
 * every side is a drawing in thick waxy crayon, the way a five-year-
 * old draws it: a sun with its rays, a house with a pointed roof and
 * a door, or a star. In the other two corners a crayon lies beside the
 * sticker, whole and flat on that side: its paper wrapper, its worn
 * point. No letters and no numbers anywhere.
 *
 * THE COLORS KEEP OFF THE STICKERS. A box of crayons is the six face
 * colors, so these are the OTHER crayons in the box: teal, rose,
 * indigo, a brown and a golden amber, each far from every face (the
 * amber is 29 from Orange and Yellow, the rose 41 from Red, the indigo
 * 40 from Purple). Each sticker sits in a ring drawn in indigo.
 * tests/shopDiceE.test.ts reads every hex written here and measures
 * every texel painted.
 *
 * LIGHT IS PAINTED IN: the paper has a grain, crayon skips over it
 * the way wax does, and each crayon is a round stick, light along the
 * top and dark underneath, with a shadow on the paper.
 */

const PAPER = rgb('#f7f4ec');
const PAPER_SHADE = rgb('#e3dfd2');
const SKY = rgb('#8fd0f0');
const BLUSH = rgb('#f7c8da');
const TEAL = rgb('#1f9aa6');
const ROSE = rgb('#e0558f');
const INDIGO = rgb('#4a4fa8');
const INDIGO_LIT = rgb('#8a8fd8');
const AMBER = rgb('#f0b030');
const BROWN = rgb('#8a5a3a');
const LIME = rgb('#8fbf3a');
const GRAPHITE = rgb('#4a4a55');
const SHADOW = rgb('#b9b3a2');
const WHITE = rgb('#ffffff');

/** The crayons that lie on the dice: teal, rose and indigo. */
const STICKS: readonly Rgb[] = [TEAL, ROSE, INDIGO];

/** How far in from the middle of its side, along both axes, a drawing sits, and a crayon. */
export const CRAYON_DRAWING_SEAT = 22;
export const CRAYON_STICK_SEAT = 21.6;
/** A crayon: half its width, where its flat end, its shoulder and its point are along it, and the two ends of its paper wrapper. */
export const CRAYON_STICK: readonly [number, number, number, number, number, number] = [2.9, -11.4, 6.8, 11.4, -8.2, 4.2];
/** The sun: how far up its seat its middle is, the radius of its disc, and where its rays start and stop. */
export const CRAYON_SUN: readonly [number, number, number, number] = [1.4, 4.2, 5.6, 7.8];
/** The house: the middle and half-sizes of its walls, and the height of the point of its roof and half the roof's width. */
export const CRAYON_HOUSE: readonly [number, number, number, number, number, number] = [0, -1.9, 6.4, 4.6, 9.8, 8.1];
/** The star: how far up its seat its middle is, and how far out its points reach. */
export const CRAYON_STAR: readonly [number, number] = [1.4, 8.6];

/** How much crayon takes on the paper at a point of the dice, 0..1: wax skips over the grain. */
function wax(kit: PaintKit, P: Vec): number {
  const grain = kit.cubeNoise([P[0] * 2.6 + 9, P[1] * 2.6 + 2, P[2] * 2.6 + 5], 4);
  return 0.8 + 0.2 * smoothstep(0.28, 0.5, grain);
}

/** The strokes a fill is scribbled in, 0..1: slanting lines, `every` texels apart. */
const hatch = (x: number, y: number, every = 2.6): number => smoothstep(-0.25, 0.45, Math.sin(((x + y * 0.8) * Math.PI * 2) / every));

/** How much of a line of crayon `wide` texels thick covers a point `d` from its middle. */
const stroke = (d: number, wide = 1.7): number => smoothstep(wide / 2 + 0.45, wide / 2 - 0.45, Math.abs(d));

/** A sun: the edge of its disc, and how far a point is from the middle of the nearest ray. */
export function sunAt(lx: number, ly: number, scale = 1): { disc: number; ray: number } {
  const x = lx / scale;
  const y = ly / scale - CRAYON_SUN[0];
  const turn = Math.PI / 4;
  const a = Math.round(Math.atan2(y, x) / turn) * turn;
  // The point turned so its nearest ray lies along +x.
  const rx = x * Math.cos(a) + y * Math.sin(a);
  const ry = -x * Math.sin(a) + y * Math.cos(a);
  return { disc: disc(x, y, CRAYON_SUN[1]) * scale, ray: seg(rx, ry, CRAYON_SUN[2], 0, CRAYON_SUN[3], 0) * scale };
}

/** A house: the edges of its walls, its roof, its door and its window, negative inside. */
export function houseAt(lx: number, ly: number, scale = 1): { walls: number; roof: number; door: number; pane: number } {
  const x = lx / scale;
  const y = ly / scale;
  const [cx, cy, hw, hh, peak, eave] = CRAYON_HOUSE;
  const base = cy + hh;
  const rise = peak - base;
  const roof = Math.max((Math.abs(x - cx) * rise + (y - base) * eave - rise * eave) / Math.hypot(rise, eave), base - y);
  return {
    walls: box(x - cx, y - cy, hw, hh, 0.4) * scale,
    roof: roof * scale,
    door: box(x - cx + 2.4, y - (cy - hh + 2.7), 1.7, 2.7, 0.3) * scale,
    pane: box(x - cx - 2.9, y - (cy + 0.5), 1.7, 1.7, 0.2) * scale,
  };
}

/** One of the three drawings laid on the paper: a sun, a house or a star. `take` is how much wax the paper takes there. */
function drawDrawing(px: Rgb, which: number, lx: number, ly: number, scale: number, take: number): Rgb {
  const x = lx / scale;
  const y = ly / scale;
  let out = px;
  if (which === 0) {
    const sun = sunAt(lx, ly, scale);
    out = mix(out, AMBER, cover(sun.disc) * (0.55 + 0.45 * hatch(x, y)) * take);
    out = mix(out, AMBER, stroke(sun.disc + 0.8 * scale, 1.7 * scale) * take);
    return mix(out, AMBER, stroke(sun.ray, 1.9 * scale) * take);
  }
  if (which === 1) {
    const house = houseAt(lx, ly, scale);
    out = mix(out, TEAL, cover(house.walls) * (0.3 + 0.25 * hatch(x, -y, 2.4)) * take);
    out = mix(out, TEAL, stroke(house.walls + 0.9 * scale, 1.9 * scale) * take);
    out = mix(out, ROSE, cover(house.roof) * (0.8 + 0.2 * hatch(x, y, 2.2)) * take);
    out = mix(out, BROWN, cover(house.door) * take);
    return mix(out, AMBER, cover(house.pane) * take);
  }
  const edge = star(x, y - CRAYON_STAR[0], CRAYON_STAR[1]) * scale;
  out = mix(out, INDIGO, cover(edge) * (0.55 + 0.45 * hatch(x, y, 2.4)) * take);
  return mix(out, INDIGO, stroke(edge + 0.8 * scale, 1.8 * scale) * take);
}

/**
 * A crayon in its own frame (y along it, its point at +y; x across):
 * its edge in texels (negative inside), and how far along it a point
 * is in the stick's own units.
 */
export function stickAt(lx: number, ly: number, scale = 1): { edge: number; along: number } {
  const x = lx / scale;
  const y = ly / scale;
  const [half, flat, shoulder, tip] = CRAYON_STICK;
  // The stick, then the cone it is sharpened to, worn flat at the very point.
  const wide = y < shoulder ? half : Math.max(0.7, half * 0.82 * (1 - (y - shoulder) / (tip - shoulder + 1.2)));
  const edge = Math.max(Math.abs(x) - wide, flat - y, y - tip);
  return { edge: edge * scale, along: y };
}

/** A crayon laid over what is there. */
function drawStick(px: Rgb, color: Rgb, lx: number, ly: number, scale: number): Rgb {
  const part = stickAt(lx, ly, scale);
  if (part.edge > 4 * scale) return px;
  let out = shadowed(px, SHADOW, stickAt(lx - 0.9 * scale, ly + 0.4 * scale, scale).edge, 3.2 * scale, 0.75);
  if (part.edge > 0.6) return out;
  const x = lx / scale;
  const [half, , shoulder, , wrapFrom, wrapTo] = CRAYON_STICK;
  const deep = mix(color, GRAPHITE, 0.5);
  // A round stick: light along one side, dark along the other.
  const round = x / half;
  let wax = round < 0 ? mix(color, WHITE, -round * 0.4) : mix(color, deep, round * 0.6);
  wax = mix(wax, WHITE, smoothstep(0.5, 0.1, Math.abs(round + 0.45)) * 0.35);
  // Its paper wrapper: a paler band with a dark line at each end and a blank oval label.
  const wrapped = smoothstep(wrapFrom - 0.4, wrapFrom + 0.4, part.along) * smoothstep(wrapTo + 0.4, wrapTo - 0.4, part.along);
  let paper = mix(mix(color, WHITE, 0.62), mix(color, WHITE, 0.25), smoothstep(-0.6, 1, round));
  paper = mix(paper, deep, Math.max(smoothstep(1.1, 0.4, Math.abs(part.along - wrapFrom - 1.3)), smoothstep(1.1, 0.4, Math.abs(part.along - wrapTo + 1.3))) * 0.85);
  wax = mix(wax, paper, wrapped);
  // The cone is a shade lighter where the wax is bare and worn.
  wax = mix(wax, mix(color, WHITE, 0.18), smoothstep(shoulder - 0.3, shoulder + 0.6, part.along) * 0.6);
  return mix(out, mix(wax, deep, smoothstep(-1.2 * scale, -0.2 * scale, part.edge) * 0.9), cover(part.edge));
}

/** The paper at a point of the dice: its grain, and loose scribbles of sky and pink rubbed across it. */
function paper(kit: PaintKit, P: Vec, take: number): Rgb {
  const soft = fbm(kit.cubeNoise, P, [34, 17], [1, 0.5]);
  const tooth = kit.cubeNoise([P[0] * 3 + 4, P[1] * 3 + 8, P[2] * 3 + 1], 4) - 0.5;
  let px: Rgb = mix(PAPER, PAPER_SHADE, Math.max(0, 0.25 - soft * 0.5 + tooth * 0.5));
  // A patch of sky scribbled one way, a patch of pink the other.
  const patch = fbm(kit.cubeNoise, [P[0] + 40, P[1] + 13, P[2] + 71], [26, 12], [1, 0.45]);
  const skyStroke = smoothstep(0.15, 0.75, Math.sin((P[0] + P[1] * 0.6 - P[2] * 0.8) * 1.35 + soft * 3));
  const pinkStroke = smoothstep(0.15, 0.75, Math.sin((P[0] * -0.7 + P[1] + P[2] * 0.6) * 1.35 - soft * 3));
  px = mix(px, SKY, smoothstep(0.12, 0.32, patch) * skyStroke * take * 0.65);
  return mix(px, BLUSH, smoothstep(-0.16, -0.36, patch) * pinkStroke * take * 0.75);
}

export function makeCrayonPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const drawings = new kit.StickerSheet(numbered(cornerSeats(kit.FACE_FRAMES, true, CRAYON_DRAWING_SEAT, 16)));
  const sticks = new kit.StickerSheet(lyingSeats(kit.FACE_FRAMES, false, CRAYON_STICK_SEAT, 16));
  const ring = { plate: PAPER, band: INDIGO, lit: INDIGO_LIT, shade: GRAPHITE, width: 0.1, shadow: 0.22 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const take = wax(kit, P);
    let px = paper(kit, P, take);
    for (const hit of drawings.hits(P)) px = drawDrawing(px, hit.s.kind, hit.lx, hit.ly, 1, take);
    for (const hit of sticks.hits(P)) px = drawStick(px, STICKS[hit.s.kind], hit.lx, hit.ly, 1);
    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: a drawing of a house under the sun, on green grass, and a crayon lying across the corner. */
export function crayonCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    // The card's rows run downward: up the drawing is -y here.
    const up = -y;
    const take = 0.72 + 0.28 * smoothstep(-0.3, 0.3, Math.sin(x * 2.3 + y * 1.1) * Math.sin(y * 2.9 - x * 0.7));
    let px: Rgb = PAPER;
    // Grass along the bottom, scribbled.
    px = mix(px, LIME, smoothstep(-9.5, -11, up + Math.sin(x * 1.9) * 1.4) * (0.6 + 0.4 * hatch(x, up, 2.2)) * take);
    px = drawDrawing(px, 1, x + 4.5, up + 2.5, 1.55, take);
    px = drawDrawing(px, 0, x - 11.5, up - 11.5, 0.8, take);
    return mix(under, px, inRoundel(x, y));
  });
}
