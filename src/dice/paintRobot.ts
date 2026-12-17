import { cardWith, cover, dot3, fbm, inRoundel, mix, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { poleSeats, seg, soloSeats } from './shopPaintKitC';
import { box, disc, laid, lit, shadowed } from './shopPaintKitD';
import { brushed, spareSeats } from './shopPaintKitE';

/**
 * ROBOT, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * A TIN ROBOT. The shell is brushed steel plate, riveted along every
 * edge. On every side, in a corner of its own, is the robot's face,
 * whole and flat on that side: a pale square head with a dark visor,
 * two round eyes lit teal, a grille for a smile, a bolt for each ear
 * and an aerial with an amber bulb that stands up into the corner of
 * the dice. The face is bolted to a dark plate that fills its corner
 * of the side: pale tin straight on pale steel was a gray dice with
 * no face on a phone, and on the plate the head is the brightest
 * thing on the side. One face to a side, each in a corner no other face is in
 * (shopPaintKitC.ts, soloSeats), so no corner of the dice ever shows
 * more than one pair of eyes. In another corner of every side is a
 * round gauge with an amber needle, and in the two left a vent with a
 * small amber lamp over it.
 *
 * It is not the Knight (armor with a gold belt), the Silver (a plain
 * polished finish) or the Circuit (a green board): this is pale
 * brushed plate with a face on it and teal and amber lights.
 *
 * THE COLORS KEEP OFF THE STICKERS. Steel is far from all six. The
 * teal is a blue-green 46 ΔLab from the Green face and the amber is
 * 23 from Orange and Yellow (a detail needs 12); both are small, and
 * each sticker sits in a dark steel ring. tests/shopDiceE.test.ts
 * reads every hex written here and measures every texel painted.
 *
 * LIGHT IS PAINTED IN: the plate is brushed and has a sheen, every
 * rivet a lit side and a shadow, the head a lit top and a shaded
 * chin, each eye and lamp a bright heart and a glow on what is round it.
 */

const STEEL = rgb('#95a0ad');
const STEEL_LIT = rgb('#c9d2da');
const STEEL_DARK = rgb('#667280');
const SEAM = rgb('#3c4450');
const INK = rgb('#2a3340');
const HEAD = rgb('#f2f5f8');
const HEAD_SHADE = rgb('#b4bfcb');
const VISOR = rgb('#1e242e');
const TEAL = rgb('#2fd6c8');
const TEAL_LIT = rgb('#b8fff5');
const TEAL_DEEP = rgb('#127a86');
const AMBER = rgb('#ffb02e');
const AMBER_LIT = rgb('#fff0b8');
const AMBER_DEEP = rgb('#c97a10');
const BULB_RIM = rgb('#7a4a18');
const DIAL = rgb('#f2efe4');
const WHITE = rgb('#ffffff');

/** How far in from the middle of its side, along both axes, a face sits; a gauge; and a vent. */
export const ROBOT_SEAT = 21.4;
export const ROBOT_GAUGE_SEAT = 22.2;
export const ROBOT_VENT_SEAT = 22;
/** The head: the height of its middle, half its width at the chin, half its height, and how much narrower each side is for each texel up. */
export const ROBOT_HEAD: readonly [number, number, number, number] = [0.6, 8.4, 6, 0.13];
/** An eye: how far out from the middle of the face, how far up, and its radius. */
export const ROBOT_EYE: readonly [number, number, number] = [3.4, 2.1, 2.5];
/** The aerial: the height of its bulb, and the bulb's radius. */
export const ROBOT_BULB: readonly [number, number] = [10.6, 1.9];
/** The dark plate the face is bolted to: how far down its frame its long edge is, and how far inside the edges of the side its other two are. */
export const ROBOT_PLATE: readonly [number, number] = [-7.4, 1.3];
/** How much bigger than drawn the face is on the dice. */
export const ROBOT_SCALE = 1.08;
/** The gauge: the radius of its rim and of its face. */
export const ROBOT_GAUGE: readonly [number, number] = [7.2, 5.7];

/**
 * How much of each part of the robot's face covers a point, in its
 * own frame (x across, y up toward the aerial): the edges of the whole
 * thing, the head, the visor, an eye, the grille, an ear, and the
 * aerial's stalk and bulb, in texels (negative inside).
 */
export function robotAt(lx: number, ly: number, scale = 1): { edge: number; head: number; visor: number; eye: number; grille: number; ear: number; stalk: number; bulb: number } {
  const x = lx / scale;
  const y = ly / scale;
  const ax = Math.abs(x);
  const [cy, chin, tall, taper] = ROBOT_HEAD;
  // A box a little narrower at the top than at the chin, like an old television.
  const wide = chin - (y - (cy - tall)) * taper;
  const head = box((x * chin) / Math.max(1, wide), y - cy, chin, tall, 1.9);
  const visor = box(x, y - ROBOT_EYE[1], 6.5, 2.9, 2.3);
  const eye = disc(ax - ROBOT_EYE[0], y - ROBOT_EYE[1], ROBOT_EYE[2]);
  const grille = box(x, y + 3.1, 3.9, 1.25, 0.7);
  const ear = box(ax - chin - 0.5, y - 1.2, 1.1, 1.9, 0.5);
  const stalk = seg(x, y, 0, cy + tall - 0.5, 0, ROBOT_BULB[0]) - 0.75;
  const bulb = disc(x, y - ROBOT_BULB[0], ROBOT_BULB[1]);
  return { edge: Math.min(head, ear, stalk, bulb) * scale, head: head * scale, visor: visor * scale, eye: eye * scale, grille: grille * scale, ear: ear * scale, stalk: stalk * scale, bulb: bulb * scale };
}

/**
 * The dark plate the face is bolted to on the dice: the whole corner of
 * its side, a triangle with its long edge against the ring round the
 * sticker and its other two just inside the edges of the side. Pale
 * tin on pale steel was lost on a phone; on the dark plate the head is
 * the brightest thing on the side. Its edge in texels, negative inside,
 * in the face's own frame (y up to the corner of the dice).
 */
export function robotPlateAt(lx: number, ly: number): number {
  const corner = (32 - ROBOT_SEAT) * Math.SQRT2;
  return Math.max(ROBOT_PLATE[0] - ly, (Math.abs(lx) + ly - corner) / Math.SQRT2 + ROBOT_PLATE[1]);
}

/** The plate laid over what is there: dark gunmetal, a shade lighter toward the corner, with a lit lip round it. */
function drawPlate(px: Rgb, lx: number, ly: number): Rgb {
  const edge = robotPlateAt(lx, ly);
  if (edge > 1.5) return px;
  let out = mix(px, STEEL_LIT, smoothstep(0.6, 0.1, Math.abs(edge - 0.6)) * 0.55);
  return mix(out, mix(VISOR, SEAM, smoothstep(-4, 12, ly) * 0.7), cover(edge));
}

/** The robot's face laid over what is there. */
function drawRobot(px: Rgb, lx: number, ly: number, scale: number, shade: Rgb): Rgb {
  const part = robotAt(lx, ly, scale);
  if (part.edge > 4.5 * scale) return px;
  let out = shadowed(px, shade, robotAt(lx - 0.6 * scale, ly + 1.1 * scale, scale).edge, 3.4 * scale, 0.8);
  // The glow of the bulb on the plate round it.
  out = mix(out, AMBER, smoothstep(3.2 * scale, 0, part.bulb) * 0.35);
  if (part.edge > 0.6) return out;
  const x = lx / scale;
  const y = ly / scale;
  const line = 0.8 * scale;
  out = laid(out, TEAL_DEEP, INK, part.ear, line);
  out = mix(out, INK, cover(part.stalk));
  // The head: pale plate, lighter across the top and shaded to the chin and one side.
  let plate = mix(HEAD, HEAD_SHADE, smoothstep(1, -6, y) * 0.6 + smoothstep(3, 9, x) * 0.3);
  plate = mix(plate, WHITE, smoothstep(-2, -7.5, x) * smoothstep(3, 6.5, y) * 0.6);
  out = laid(out, plate, INK, part.head, line);
  // The visor, and two eyes shining out of it.
  out = mix(out, VISOR, cover(part.visor));
  out = mix(out, TEAL_DEEP, smoothstep(1.5 * scale, 0, part.eye) * cover(part.visor) * 0.8);
  const ex = Math.abs(x) - ROBOT_EYE[0];
  const ey = y - ROBOT_EYE[1];
  const shine = lit(ex * Math.sign(x || 1), ey, ROBOT_EYE[2]);
  let eye = shine > 0 ? mix(TEAL, TEAL_LIT, shine * 0.75) : mix(TEAL, TEAL_DEEP, -shine * 0.45);
  eye = mix(eye, TEAL_LIT, smoothstep(ROBOT_EYE[2] * 0.55, ROBOT_EYE[2] * 0.15, Math.hypot(ex, ey)) * 0.9);
  out = mix(out, eye, cover(part.eye));
  // The grille: a dark slot with pale bars across it, turned up at the ends into a smile.
  out = mix(out, VISOR, cover(Math.min(part.grille, (Math.hypot(Math.abs(x) - 3.7, y + 2.4) - 1.1) * scale)));
  out = mix(out, HEAD_SHADE, cover(part.grille + 0.5 * scale) * smoothstep(0.45, 0.2, Math.abs(((x + 20) % 1.9) - 0.95)) * 0.9);
  // The bulb on the aerial: amber, with a bright heart.
  const bx = x;
  const by = y - ROBOT_BULB[0];
  let bulb = mix(AMBER, AMBER_DEEP, smoothstep(-0.2, 1, -lit(bx, by, ROBOT_BULB[1])) * 0.7);
  bulb = mix(bulb, AMBER_LIT, smoothstep(ROBOT_BULB[1] * 0.6, ROBOT_BULB[1] * 0.15, Math.hypot(bx + 0.4, by - 0.4)) * 0.95);
  // Its rim is a brown, not the deep amber: on the dark plate that came within 20 ΔLab of the Orange face.
  return laid(out, bulb, BULB_RIM, part.bulb, 0.6 * scale);
}

/** A gauge: the edges of its rim and its face, how far a point is from its needle, and how much of a tick it is on. */
export function gaugeAt(lx: number, ly: number): { rim: number; face: number; needle: number; tick: number; zone: number } {
  const d = Math.hypot(lx, ly);
  // The angle round from straight up, to the right.
  const a = Math.atan2(lx, ly);
  const turn = Math.PI / 6;
  const k = Math.round(a / turn);
  const tick = Math.abs(k) <= 4 && d > 3.6 && d < 5.1 ? smoothstep(0.5, 0.15, Math.abs(a - k * turn) * d) : 0;
  return {
    rim: d - ROBOT_GAUGE[0],
    face: d - ROBOT_GAUGE[1],
    needle: seg(lx, ly, 0, 0, 3.0, 3.4) - 0.6,
    tick,
    zone: a > 1.2 && a < 2.2 && d > 3.5 && d < 5.1 ? 1 : 0,
  };
}

/** A gauge laid over what is there. */
function drawGauge(px: Rgb, lx: number, ly: number): Rgb {
  const g = gaugeAt(lx, ly);
  if (g.rim > 4) return px;
  let out = shadowed(px, SEAM, Math.hypot(lx - 0.6, ly + 1.0) - ROBOT_GAUGE[0], 3, 0.6);
  if (g.rim > 0.6) return out;
  // A dark rim with a lit lip, a pale face, ticks, a teal zone, and the needle.
  const lip = lit(lx, ly, ROBOT_GAUGE[0]);
  out = mix(out, mix(SEAM, STEEL_LIT, Math.max(0, lip) * 0.5 * smoothstep(-1.4, -0.4, g.rim)), cover(g.rim));
  let face = mix(DIAL, HEAD_SHADE, smoothstep(-2, 5, lx - ly) * 0.4);
  face = mix(face, TEAL, g.zone * 0.9);
  face = mix(face, INK, g.tick * 0.9);
  face = mix(face, AMBER_DEEP, cover(g.needle));
  face = mix(face, INK, cover(Math.hypot(lx, ly) - 1.2));
  return mix(out, face, cover(g.face));
}

/** A vent with its lamp, in its own frame (y up to the corner): the edge of the nearest slot, and of the lamp. */
export function ventAt(lx: number, ly: number): { slot: number; lamp: number } {
  let slot = 99;
  for (const [y, half] of [[-2.9, 5.4], [-0.2, 4.4], [2.5, 3.4]] as const) slot = Math.min(slot, box(lx, ly - y, half, 0.85, 0.6));
  return { slot, lamp: disc(lx, ly - 6.6, 1.8) };
}

/** A vent laid over what is there. */
function drawVent(px: Rgb, lx: number, ly: number): Rgb {
  const part = ventAt(lx, ly);
  if (Math.min(part.slot, part.lamp) > 3.5) return px;
  // Each slot is dark, with a lit lip along its lower edge where the plate is pressed in.
  let out = mix(px, STEEL_LIT, cover(ventAt(lx, ly + 0.9).slot) * 0.75);
  out = mix(out, VISOR, cover(part.slot));
  out = mix(out, AMBER, smoothstep(2.8, 0, part.lamp) * 0.3);
  const lamp = mix(mix(AMBER, AMBER_DEEP, smoothstep(-0.2, 1, -lit(lx, ly - 6.6, 1.8)) * 0.7), AMBER_LIT, smoothstep(1.0, 0.25, Math.hypot(lx + 0.4, ly - 7.0)) * 0.95);
  return laid(out, lamp, INK, part.lamp, 0.7);
}

export function makeRobotPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const solo = soloSeats(kit.FACE_FRAMES, ROBOT_SEAT, 19);
  const faces = new kit.StickerSheet(solo);
  /** Each side's own face: where it sits, and the turn of its frame. */
  const seats = solo.slice().sort((a, b) => a.face - b.face).map((s) => ({ u: s.u, v: s.v, c: Math.cos(s.rot), n: Math.sin(s.rot) }));
  const gauges = new kit.StickerSheet(poleSeats(kit.FACE_FRAMES, ROBOT_GAUGE_SEAT, 12));
  const vents = new kit.StickerSheet(spareSeats(kit.FACE_FRAMES, ROBOT_VENT_SEAT, 12));
  const ring = { plate: STEEL, band: SEAM, lit: STEEL_LIT, shade: INK, width: 0.12, shadow: 0.5 };
  return (sx, sy) => {
    const P = kit.sheetToCube(sx, sy);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The plate: brushed one way along each side, with a slow sheen across it.
    const brush = brushed(kit, P);
    const sheen = fbm(kit.cubeNoise, P, [36, 18], [1, 0.5]) + (P[0] * -0.35 + P[1] * 0.75 + P[2] * 0.55) / 90;
    const tone = brush * 0.9 + sheen * 0.75;
    let px: Rgb = tone > 0 ? mix(STEEL, STEEL_LIT, tone * 1.25) : mix(STEEL, STEEL_DARK, -tone * 1.2);

    // Each side is one plate: a dark seam where two meet along an edge of the dice, and rivets along it.
    const rim = 32 - Math.max(Math.abs(u), Math.abs(v));
    px = mix(px, SEAM, smoothstep(1.9, 0.4, rim) * 0.75);
    px = mix(px, STEEL_LIT, smoothstep(0.7, 0.2, Math.abs(rim - 2.6)) * 0.45);
    const along = Math.abs(u) > Math.abs(v) ? v : u;
    const across = Math.max(Math.abs(u), Math.abs(v)) - 28.3;
    const near = along - Math.max(-9, Math.min(9, Math.round(along / 9) * 9));
    const rivet = Math.hypot(near, across) - 1.55;
    px = mix(px, SEAM, smoothstep(1.3, 0, rivet) * 0.5);
    px = mix(px, mix(STEEL_LIT, STEEL_DARK, smoothstep(-1.2, 0.2, rivet) * 0.8), cover(rivet));

    for (const hit of vents.hits(P)) px = drawVent(px, hit.lx, hit.ly);
    for (const hit of gauges.hits(P)) px = drawGauge(px, hit.lx, hit.ly);
    // The plate is a part of its own side only (unfolded round the corner of the dice it would lie across a
    // neighbor's), so it is laid from the side's own texels, in the one quarter of the side the face is in.
    const seat = seats[kit.cubeFace(P)];
    if (u * seat.u > 0 && v * seat.v > 0) px = drawPlate(px, (u - seat.u) * seat.c + (v - seat.v) * seat.n, (v - seat.v) * seat.c - (u - seat.u) * seat.n);
    for (const hit of faces.hits(P)) px = drawRobot(px, hit.lx, hit.ly, ROBOT_SCALE, VISOR);
    return ringed(px, u, v, radius, ring);
  };
}

/** The shelf card: the robot's face, big, on a dark panel. */
export function robotCard(shell: Painter): Painter {
  const scale = 2.05;
  return cardWith(shell, (x, y, under) => {
    let px = mix(SEAM, INK, smoothstep(-18, 18, y) * 0.9);
    // A plate of brushed steel behind the head, bolted at its corners.
    px = mix(px, STEEL_DARK, smoothstep(0.5, 0.15, Math.abs(Math.sin(y * 1.7))) * 0.12);
    // The card's rows run downward: up the robot is -y here.
    px = drawRobot(px, x, -(y - 5.2), scale, VISOR);
    return mix(under, px, inRoundel(x, y));
  });
}
