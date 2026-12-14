import { cardWith, DIAGONAL, dot3, inRoundel, mix, oval, rgb, ringed, ROUND_1, ROUND_2, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';
import { cornerSeats, soloSeats, within } from './shopPaintKitC';

/**
 * OWL, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * A DUSK-BLUE OWL, AND ITS EYES. The whole shell is feathered: rows of
 * rounded feathers, each lapping the row below like roof tiles, running
 * round the die from one corner to the opposite one, so the rows turn
 * every edge unbroken (a feather is a function of the point in space).
 * In one corner of every side an owl looks out, beak to the corner: a
 * slate head with two ear tufts, a pale disc round each eye, and the
 * two big round amber eyes with wide dark pupils that are the whole
 * point of an owl. They are drawn as big as a corner takes, so a pair
 * of eyes reads from across the board. In the other three corners are
 * a few pale stars: it is dusk.
 *
 * Nothing spooky: the eyes are round and wide with a spark in each, no
 * brows, no glare; a small beak. And ONE owl to a corner of the die
 * (soloSeats in shopPaintKitC.ts: six owls in six corners). They were
 * two to a side at first, which put three round a corner, and seen
 * corner-on that was six amber eyes in a ring: one creature nobody
 * could name, and not one for a five-year-old. The amber is 26 ΔLab
 * from the Orange face and 27 from the Yellow one, between the two and
 * darker than both (a detail needs 12), and no eye is nearer a sticker
 * than the pale ring round it. tests/shopDiceC.test.ts reads every hex.
 *
 * LIGHT IS PAINTED IN: each feather is lit toward its tip and dark
 * under the one above, with a shaft down its middle; each eye is
 * brighter at the top, with a dark rim and a white spark.
 */

const NAVY = rgb('#1f2a4d');
const NAVY_DEEP = rgb('#0e1430');
const FEATHER = rgb('#33406e');
const FEATHER_LIT = rgb('#5a6aa0');
const HEAD = rgb('#3d4b80');
const DISC = rgb('#d0d6ee');
const DISC_SHADE = rgb('#8f9cc9');
const AMBER = rgb('#f2ad13');
const AMBER_LIT = rgb('#ffbe3b');
const AMBER_DEEP = rgb('#c98a1e');
const PUPIL = rgb('#0b0d18');
const SPARK = rgb('#fffdf8');
const STAR = rgb('#f6ead2');

/** How many feathers go round the die in a row, and how tall a row is, in texels along the corner-to-corner line. */
export const OWL_ROUND = 18;
export const OWL_ROW = 7.2;
/** How many times its drawn size a face is on the die. */
export const OWL_SCALE = 1.24;
/** Where an eye is from the middle of the face, its size, and its pupil's, in texels at scale 1. */
export const OWL_EYE: readonly [number, number, number, number] = [4.25, 1.7, 3.7, 1.95];

/**
 * An ear tuft: where its root is, across and up, which way it leans
 * (a unit direction), and how long it is. They lean well out to the
 * sides: on the die the ring round the sticker is between them.
 */
export const OWL_TUFT: readonly [number, number, number, number, number] = [6.4, 5.0, 0.78, 0.626, 6.6];
/** How far in from the middle of its side, along both axes, a face sits. */
export const OWL_SEAT = 23.7;

/**
 * The feather a point is on: which one (row and place round), how far
 * across it from its shaft (-1..1 at its sides), and how far down it
 * from its root (0) to its tip (1). A function of the point in space.
 */
export function owlFeatherAt(P: Vec): { row: number; col: number; across: number; down: number } {
  const h = dot3(P, DIAGONAL) / OWL_ROW;
  let way = (Math.atan2(dot3(P, ROUND_1), dot3(P, ROUND_2)) / (Math.PI * 2)) * OWL_ROUND;
  if (way < 0) way += OWL_ROUND;
  // The feather hanging from two rows up laps over the one hanging from the row above.
  const top = Math.ceil(h);
  for (const row of [top + 1, top]) {
    const shift = ((row % 2) + 2) % 2 === 1 ? 0.5 : 0;
    const col = Math.round(way - shift);
    const dx = (way - shift - col) / 0.6;
    const dy = (row - h) / 2.05;
    if (row === top || dx * dx + dy * dy < 1) return { row, col: ((col % OWL_ROUND) + OWL_ROUND) % OWL_ROUND, across: dx / Math.sqrt(Math.max(0.02, 1 - dy * dy)), down: dy };
  }
  return { row: top, col: 0, across: 0, down: 0 };
}

/** A four-pointed star's edge, in texels from it (negative inside). */
function star(x: number, y: number, r: number): number {
  return (Math.sqrt(Math.abs(x)) + Math.sqrt(Math.abs(y)) - Math.sqrt(r)) * Math.sqrt(r);
}

/**
 * How much of each part of an owl's face covers a point, 0..1, in the
 * face's own frame (x across, y up toward the crown). Exported so the
 * shelf card draws the same owl, bigger.
 */
export function owlFaceAt(lx: number, ly: number, scale = 1): { head: number; tuft: number; disc: number; eye: number; pupil: number; spark: number; beak: number; rim: number; edge: number; high: number } {
  const x = lx / scale;
  const y = ly / scale;
  const ax = Math.abs(x);
  const [ex, ey, er, pr] = OWL_EYE;
  const head = oval(x, y - 1.2, 9.0, 7.3);
  // An ear tuft: a leaning point on each side of the crown.
  const tx = ax - OWL_TUFT[0];
  const ty = y - OWL_TUFT[1];
  const along = tx * OWL_TUFT[2] + ty * OWL_TUFT[3];
  const tuft = Math.max((Math.abs(-tx * OWL_TUFT[3] + ty * OWL_TUFT[2]) - 2.7 * (1 - along / OWL_TUFT[4])) * 0.93, -along - 2);
  const disc = Math.hypot(ax - ex, y - ey) - (er + 1.5);
  const eye = Math.hypot(ax - ex, y - ey) - er;
  const pupil = Math.hypot(ax - ex + 0.35, y - ey) - pr;
  const beak = (Math.abs(x) / 1.35 + Math.abs(y + 2.3) / 2.1 - 1) * 1.2;
  const inHead = within(head, scale);
  const all = Math.min(head, tuft);
  return {
    head: inHead,
    tuft: within(tuft, scale) * (1 - inHead),
    disc: within(disc, scale),
    eye: within(eye, scale),
    pupil: within(pupil, scale),
    spark: smoothstep(0.95, 0.4, Math.hypot(ax - ex + 1.35, y - ey - 1.25)),
    beak: within(beak, scale),
    rim: smoothstep(1.0, 0.2, Math.abs(all + 0.1)),
    edge: all * scale,
    high: smoothstep(-er, er, y - ey),
  };
}

/** A face laid over what is there. */
function drawOwl(px: Rgb, lx: number, ly: number, scale: number, ground: Rgb): Rgb {
  const part = owlFaceAt(lx, ly, scale);
  const all = Math.max(part.head, part.tuft);
  let out = mix(px, ground, smoothstep(2.6, 0, owlFaceAt(lx - 0.7, ly + 1.1, scale).edge) * 0.7 * (1 - all));
  // The head, a shade lighter than the body, with small pale ticks of feather on its brow.
  const tick = smoothstep(0.55, 0.15, Math.abs(((lx / scale + 40) % 2.6) - 1.3)) * smoothstep(5.4, 6.4, ly / scale) * smoothstep(8.6, 7.6, ly / scale);
  // Paler than the feathers it sits on, or at phone size an owl is two eyes and no head.
  out = mix(out, mix(mix(FEATHER_LIT, DISC_SHADE, 0.45), HEAD, 0.12 - tick * 0.12 + smoothstep(2, -8, ly / scale) * 0.3), all);
  out = mix(out, NAVY_DEEP, part.rim * 0.8);
  out = mix(out, mix(DISC, DISC_SHADE, (1 - part.high) * 0.8), part.disc * part.head);
  // The eye: a dark rim, amber brighter at the top, a wide pupil, a spark.
  out = mix(out, PUPIL, smoothstep(1.0 * scale, 0.2 * scale, Math.abs((Math.hypot(Math.abs(lx / scale) - OWL_EYE[0], ly / scale - OWL_EYE[1]) - OWL_EYE[2]) * scale)) * 0.85 * part.disc);
  out = mix(out, mix(mix(AMBER_DEEP, AMBER, smoothstep(0, 0.5, part.high)), AMBER_LIT, smoothstep(0.5, 1, part.high)), part.eye);
  out = mix(out, PUPIL, part.pupil);
  out = mix(out, SPARK, part.spark * part.eye);
  out = mix(out, mix(AMBER_DEEP, AMBER, smoothstep(-0.5, 1.5, lx / scale)), part.beak * part.head);
  return out;
}

export function makeOwlPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  // One owl to a side, each in a corner of its own, chin to the corner. Two to a side put three owls round a
  // corner of the die, and corner-on that was six eyes in a ring: one creature nobody could name.
  const owls = soloSeats(kit.FACE_FRAMES, OWL_SEAT, 18);
  const faces = new kit.StickerSheet(owls.map((s) => ({ ...s, rot: s.rot + Math.PI })));
  // Stars in the three corners of every side its owl is not in.
  const free = [...cornerSeats(kit.FACE_FRAMES, true, 21.4, 14), ...cornerSeats(kit.FACE_FRAMES, false, 21.4, 14)];
  const stars = new kit.StickerSheet(free.filter((s) => !owls.some((o) => o.face === s.face && o.u * s.u > 0 && o.v * s.v > 0)));
  const ring = { plate: NAVY_DEEP, band: DISC_SHADE, lit: DISC, shade: NAVY_DEEP, width: 0.1, shadow: 0.5 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The feathers. Close to the line through the two corners the rows pinch to nothing, so they fade to down there.
    const f = owlFeatherAt(P);
    const along = dot3(P, DIAGONAL);
    const off = Math.hypot(P[0] - along * DIAGONAL[0], P[1] - along * DIAGONAL[1], P[2] - along * DIAGONAL[2]);
    const sharp = smoothstep(5, 13, off);
    const mottle = kit.cubeNoise(P, 20) - 0.5;
    const own = ((f.row * 7 + f.col * 13) % 5) / 5 - 0.4;
    // Lit toward the tip, dark at the root where the feather above lies over it, a pale shaft, a dark edge.
    let px: Rgb = mix(NAVY, FEATHER, (0.25 + f.down * 0.75 + own * 0.3) * sharp + 0.3 * (1 - sharp) + mottle * 0.4);
    px = mix(px, FEATHER_LIT, smoothstep(0.55, 1, f.down) * (1 - Math.abs(f.across)) * 0.55 * sharp);
    px = mix(px, FEATHER_LIT, smoothstep(0.16, 0.03, Math.abs(f.across)) * smoothstep(0.15, 0.6, f.down) * 0.45 * sharp);
    px = mix(px, NAVY_DEEP, (smoothstep(0.72, 1, Math.abs(f.across)) * 0.75 + smoothstep(0.28, 0, f.down) * 0.6) * sharp);

    // The stars of dusk: one big and two small in each of the other corners.
    for (const hit of stars.hits(P)) {
      const edge = Math.min(star(hit.lx, hit.ly - 5.5, 5.2), star(hit.lx + 6.4, hit.ly + 0.8, 2.6), star(hit.lx - 6.0, hit.ly - 0.2, 2.2));
      px = mix(px, NAVY_DEEP, smoothstep(2.2, 0.2, edge) * 0.55);
      px = mix(px, STAR, smoothstep(0.5, -0.4, edge));
    }

    // The owls.
    for (const hit of faces.hits(P).reverse()) px = drawOwl(px, hit.lx, hit.ly, OWL_SCALE, NAVY_DEEP);

    return ringed(px, u, v, radius, ring);
  };
}

/**
 * The shelf card: one owl looking out of the ring, wide-eyed, with a
 * star beside it. The same face as on the die, bigger.
 */
export function owlCard(shell: Painter): Painter {
  const scale = 1.85;
  return cardWith(shell, (x, y, under) => {
    let px = mix(FEATHER, NAVY_DEEP, smoothstep(-18, 20, y) * 0.8);
    px = mix(px, STAR, Math.max(smoothstep(0.5, -0.4, star(x - 15.5, y + 12.5, 3.4)), smoothstep(0.5, -0.4, star(x + 16, y + 9, 2.2))));
    // The card's rows run downward: the crown is up the picture, which is -y here.
    px = drawOwl(px, x, -(y - 1.5), scale, NAVY_DEEP);
    return mix(under, px, inRoundel(x, y));
  });
}
