import { cardWith, dot3, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { fur, huddleSeats, nearCorner, within } from './shopPaintKitC';

/**
 * FOX, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * RUST FUR, WHITE TAIL TIPS, AND FOXES. The shell is a fox's coat. In
 * two corners of every side is a fox's face, whole and flat on that
 * side, nose to the corner: a rust blaze running down between two
 * cream cheeks to a black nose, dark eyes, and two pointed ears, cream
 * inside, standing up either side of the ring round the sticker. Three
 * foxes meet nose to nose at each of four corners of the die. The
 * other four corners are the white tip of a brush, a ball of cream fur
 * whose edge is feathered into the rust in tufts, one patch over three
 * sides.
 *
 * (The first Fox had ONE face to a side, crown to the corner and wider
 * than it, so its ears and half its head were round two edges: on a
 * phone that was "brown with cream blobs". The face is now drawn for
 * the room it has, FOX_SKULL and below, and every one is whole.)
 *
 * THE ORANGE FACE. A fox is orange and Orange is a face, so the coat is
 * a RUST: browner and much duller than the sticker, 32 ΔLab from the
 * Red face and farther from the Orange one, where a shell needs 28. Its
 * lit fur is kept 30 from Orange as well, and every sticker sits in a
 * broad dark-chocolate collar, so the Orange sticker never touches the
 * coat at all. tests/shopDiceC.test.ts reads every hex written here and
 * measures every texel painted.
 *
 * LIGHT IS PAINTED IN: the fur rolls and has hairs, each face a dark
 * line round it and a deep shadow under it (rust on rust is only an
 * outline without one), each cheek a shaded edge, each
 * eye a spark, the nose a shine.
 */

const RUST = rgb('#a8552c');
const RUST_LIT = rgb('#c9743a');
/** A fox's face is the brightest of its coat: still 30 from the Orange sticker. */
const FACE = rgb('#d98445');
const RUST_SHADE = rgb('#7d3a1e');
const CREAM = rgb('#f6ead2');
const CREAM_SHADE = rgb('#d9c4a0');
const DARK = rgb('#3b2014');
const DARK_LIT = rgb('#7a4a30');
const INK = rgb('#1c1210');
const SPARK = rgb('#fffdf8');
/** The woods the fox on the shelf card looks out of. */
const WOOD = rgb('#2f6b45');
const WOOD_LIT = rgb('#6f9a82');
const WOOD_DEEP = rgb('#0f4a3a');

/** How far the white of a brush reaches from its corner, in texels. */
export const FOX_TIP = 14;
/** How many times its drawn size a face is on the die: it is drawn at the size the room beside a sticker takes. */
export const FOX_SCALE = 1;
/** How far in from the middle of its side, along both axes, a face sits. */
export const FOX_SEAT = 23.3;
/** How wide the dark collar round a sticker is, in sticker radii: about three and a half texels. */
export const FOX_COLLAR = 0.165;

/**
 * The face is drawn FOR the room it sits in. Beside a sticker a side has
 * a triangle of room: its point at the corner of the die, its long side
 * along the ring. A fox's face is that triangle, nose down: so the nose
 * is at the corner, the cheeks run out along both edges, the brow is
 * against the ring, and the two ears stand up either side of the ring
 * where there is room for them to be tall. All in texels at scale 1.
 */
/** The skull: how far up from the seat its middle is, and its half width and half height. */
export const FOX_SKULL: readonly [number, number, number] = [1.6, 10.4, 6.1];
/** How far below the seat the muzzle comes to its point. Its sides run at 45 degrees, along the edges of the die. */
export const FOX_CHIN = 8.4;
/** An ear: where the middle of its root is, across and up, and where its tip is. */
export const FOX_EAR: readonly [number, number, number, number] = [8.3, 4.4, 14.4, 11.4];
/** An eye: across, up, and its half width. */
export const FOX_EYE: readonly [number, number, number] = [4.5, 2.1, 1.75];

/** A triangle standing on a base: its edge in texels (negative inside). */
function spike(x: number, y: number, bx: number, by: number, tx: number, ty: number, half: number): number {
  const len = Math.hypot(tx - bx, ty - by);
  const ux = (tx - bx) / len;
  const uy = (ty - by) / len;
  const along = (x - bx) * ux + (y - by) * uy;
  const across = Math.abs(-(x - bx) * uy + (y - by) * ux);
  return Math.max((across - half * (1 - along / len)) * 0.93, -along - 1.5);
}

/** How far up an ear a point is, 0 at its root and 1 at its tip. */
function earUp(x: number, y: number): number {
  const dx = FOX_EAR[2] - FOX_EAR[0];
  const dy = FOX_EAR[3] - FOX_EAR[1];
  return ((Math.abs(x) - FOX_EAR[0]) * dx + (y - FOX_EAR[1]) * dy) / (dx * dx + dy * dy);
}

/**
 * How much of each part of a fox's face covers a point, 0..1, in the
 * face's own frame (x across, y up toward the crown). Exported so the
 * shelf card draws the same fox, bigger.
 */
export function foxFaceAt(lx: number, ly: number, scale = 1): { head: number; ear: number; inner: number; cream: number; dark: number; spark: number; rim: number; edge: number } {
  const x = lx / scale;
  const y = ly / scale;
  const ax = Math.abs(x);
  // A broad skull, and a muzzle that narrows to the nose.
  const skull = oval(x, y - FOX_SKULL[0], FOX_SKULL[1], FOX_SKULL[2]);
  const muzzle = Math.max((ax - 0.9 - (y + FOX_CHIN)) * 0.71, y - FOX_SKULL[0], -FOX_CHIN - 0.3 - y);
  const head = Math.min(skull, muzzle);
  const ear = spike(ax, y, FOX_EAR[0], FOX_EAR[1], FOX_EAR[2], FOX_EAR[3], 3.9);
  const inner = spike(ax, y, FOX_EAR[0] + 0.5, FOX_EAR[1] + 0.9, FOX_EAR[2] - 1.0, FOX_EAR[3] - 1.7, 2.1);
  const inHead = within(head, scale);
  const ears = within(ear, scale) * (1 - inHead);
  // The blaze: rust from the crown, narrowing to the nose. The cheeks either side of it are cream.
  const blaze = ax - 0.9 - Math.max(0, y + 6.4) * 0.4;
  const cream = smoothstep(-0.5 / scale, 0.5 / scale, blaze) * smoothstep(1.5, 0.3, y - ax * 0.16);
  const nose = oval(x, y + FOX_CHIN - 1.3, 2.3, 1.7);
  const ex = ax - FOX_EYE[0];
  const ey = y - FOX_EYE[1];
  const eye = oval(ex * 0.9 - ey * 0.44, ex * 0.44 + ey * 0.9, FOX_EYE[2], FOX_EYE[2] * 0.78);
  return {
    head: inHead,
    ear: ears,
    inner: within(inner, scale) * (1 - inHead),
    cream: cream * inHead,
    dark: Math.max(within(nose, scale), within(eye, scale)) * inHead,
    spark: Math.max(smoothstep(0.75, 0.25, Math.hypot(ax - FOX_EYE[0] + 0.5, y - FOX_EYE[1] - 0.5)), smoothstep(0.8, 0.25, Math.hypot(x + 0.7, y + FOX_CHIN - 1.8))) * inHead,
    rim: smoothstep(0.85, 0.15, Math.abs(Math.min(head, ear) + 0.1)),
    edge: Math.min(head, ear) * scale,
  };
}

/** A face laid over what is there. */
function drawFox(px: Rgb, lx: number, ly: number, scale: number, hair: number, ground: Rgb): Rgb {
  const part = foxFaceAt(lx, ly, scale);
  const all = Math.max(part.head, part.ear);
  // A deep shadow all round it: a bright face on its own coat is only an outline without one.
  let out = mix(px, ground, smoothstep(4.2, 0, foxFaceAt(lx - 0.5, ly + 0.8, scale).edge) * 0.85 * (1 - all));
  const coat = mix(RUST_LIT, FACE, 0.6 + hair * 0.8);
  out = mix(out, coat, part.head);
  // A fox's ears are black at the tip and cream inside: the two points that say "fox".
  out = mix(out, mix(coat, DARK, smoothstep(0.35, 0.75, earUp(lx / scale, ly / scale))), part.ear);
  out = mix(out, CREAM, part.inner * 0.95);
  out = mix(out, mix(CREAM, CREAM_SHADE, smoothstep(-2.6 * scale, 0, part.edge) * 0.7 + Math.max(0, -hair) * 0.5), part.cream);
  out = mix(out, DARK, part.rim * 0.85);
  out = mix(out, INK, part.dark);
  return mix(out, SPARK, part.spark * 0.9);
}

export function makeFoxPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const faces = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, true, FOX_SEAT, 20));
  const ring = { plate: DARK, band: DARK, lit: DARK_LIT, shade: INK, width: FOX_COLLAR, shadow: 0.4 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The coat: rust, rolling, with hairs. Lit and shaded from ONE measure, so the two are never mixed together.
    const { roll, hair } = fur(kit, P);
    const light = roll * 0.75 + hair * 0.55;
    let px: Rgb = light > 0 ? mix(RUST, RUST_LIT, light * 1.5) : mix(RUST, RUST_SHADE, -light * 1.5);

    // The white of the brush: a ball of cream fur on every other corner, feathered into the rust in tufts.
    const corner = nearCorner(P);
    if (!corner.odd && corner.d < FOX_TIP + 12) {
      const tuft = kit.cubeNoise([P[0] * 1.4 + 9, P[1] * 1.4 + 2, P[2] * 1.4 + 6], 5) - 0.5;
      const d = corner.d + tuft * 7.5 + roll * 2;
      px = mix(px, RUST_SHADE, smoothstep(FOX_TIP + 3.5, FOX_TIP, d) * 0.7);
      const white = mix(CREAM, CREAM_SHADE, Math.max(0, -hair) * 0.8 + Math.max(0, -roll) * 0.7 + smoothstep(FOX_TIP - 5, FOX_TIP, d) * 0.3);
      px = mix(px, white, smoothstep(FOX_TIP + 0.7, FOX_TIP - 0.7, d));
    }

    // The foxes.
    for (const hit of faces.hits(P)) px = drawFox(px, hit.lx, hit.ly, FOX_SCALE, hair, DARK);

    return ringed(px, u, v, radius, ring);
  };
}

/**
 * The shelf card: one fox looking out of the ring, on the green of the
 * woods so its rust and cream both show.
 */
export function foxCard(shell: Painter): Painter {
  const scale = 1.28;
  return cardWith(shell, (x, y, under) => {
    let px = mix(WOOD_LIT, WOOD, smoothstep(-20, 18, x + y) * 0.9);
    // The card's rows run downward: the crown is up the picture, which is -y here.
    px = drawFox(px, x, -(y - 0.5), scale, 0, WOOD_DEEP);
    return mix(under, px, inRoundel(x, y));
  });
}
