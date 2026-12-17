import { cardWith, dot3, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb } from './shopPaintKit';
import { cornerSeats, fur, huddleSeats, seg, within } from './shopPaintKitC';

/**
 * KOALA, a coin-shop dice (14 Dec 2026, the second shop round).
 *
 * SOFT GRAY FUR, AND KOALAS LOOKING OUT OF IT. The shell is a koala's
 * own blue-gray coat, with hairs. In two corners of every side is a
 * koala's face, whole and flat on that side, chin to the corner: a
 * pale round head, the two great fluffy ears with white in them, small
 * bright eyes, and the big dark spoon of a nose that makes it a koala
 * and nothing else. A koala is widest at its ears and the room beside
 * a sticker is widest along the ring, so seated this way (huddleSeats
 * in shopPaintKitC.ts) an ear lies either side of the ring and nothing
 * is folded over an edge; three koalas meet chin to chin at each of
 * four corners of the die. (The first Koala had one face to a side,
 * crown to the corner, its ears round two edges: on a phone that was
 * gray with white blobs.) At the other four corners grows a sprig of
 * gum leaves on each of the three sides that meet there, the round
 * silver-green ones, and loose leaves lie on the coat between. The
 * ring round each sticker is a gum branch.
 *
 * It is not the Panda: that one is white with black corners and black
 * eye patches; this is gray all over, its faces paler than its coat,
 * and the nose is the biggest thing on the face.
 *
 * LIGHT IS PAINTED IN: the fur rolls and has hairs, each head a shaded
 * chin and a dark line round it, each ear a shaded rim, the nose a
 * shine, each leaf a lit half. tests/shopDiceC.test.ts reads every hex.
 */

const COAT = rgb('#7b818c');
const COAT_LIT = rgb('#9a9ea6');
const COAT_SHADE = rgb('#5c616c');
const HEAD = rgb('#d0d3d9');
const HEAD_LIT = rgb('#eceef2');
const LINE = rgb('#33363f');
const FLUFF = rgb('#fffdf8');
const NOSE = rgb('#2a2b30');
const NOSE_LIT = rgb('#7d8494');
const GUM = rgb('#7fa38a');
const GUM_LIT = rgb('#b4cdb8');
const GUM_DEEP = rgb('#3f6b55');
const BARK = rgb('#6b4a35');
const BARK_LIT = rgb('#a47a55');
const BARK_DEEP = rgb('#3b2014');

/** How many times its drawn size a face is on the die: as big as lies whole on its side between the ring and the corner. */
export const KOALA_SCALE = 1.22;
/** How far in from the middle of its side, along both axes, a face sits. */
export const KOALA_SEAT = 22.6;
/** How wide and how tall the head is, and the nose, in texels at scale 1. A koala's nose is a third of its face. */
export const KOALA_HEAD: readonly [number, number] = [7.3, 6.3];
export const KOALA_NOSE: readonly [number, number] = [2.5, 3.5];
/** The loose gum leaves scattered on the coat: the seed they are dealt from, and how many to a side. */
export const KOALA_LOOSE: readonly [number, number] = [59, 3];
/** The gum leaves of a sprig: across, up, and size. The corner is at y = 15. */
export const KOALA_LEAVES: readonly (readonly [number, number, number])[] = [[-4.3, 8.6, 3.4], [4.3, 8.6, 3.4], [-4.6, 1.6, 3.2], [4.6, 1.6, 3.2], [0, -3.4, 3.0]];

/**
 * How much of each part of a koala's face covers a point, 0..1, in the
 * face's own frame (x across, y up toward the crown). Exported so the
 * shelf card draws the same koala, bigger.
 */
export function koalaFaceAt(lx: number, ly: number, scale = 1): { head: number; ear: number; fluff: number; rim: number; dark: number; shine: number; chin: number } {
  const x = lx / scale;
  const y = ly / scale;
  const ax = Math.abs(x);
  const head = oval(x, y, KOALA_HEAD[0], KOALA_HEAD[1]);
  const ear = Math.hypot(ax - 7.4, y - 3.9) - 4.7;
  const fluff = Math.hypot(ax - 7.7, y - 3.8) - 2.9;
  const nose = oval(x, y + 0.9, KOALA_NOSE[0], KOALA_NOSE[1]);
  const eye = Math.hypot(ax - 4.1, y - 1.7) - 1.15;
  const mouth = seg(ax, y, 0, -4.7, 1.5, -4.2) - 0.45;
  const inHead = within(head, scale);
  const ears = within(ear, scale) * (1 - inHead);
  return {
    head: inHead,
    ear: ears,
    fluff: within(fluff, scale) * (1 - inHead),
    rim: smoothstep(1.1, 0.2, Math.abs(Math.min(head, ear) + 0.1)),
    dark: Math.max(within(nose, scale), within(eye, scale), within(mouth, scale) * 0.8) * inHead,
    shine: Math.max(smoothstep(1.2, 0.3, oval(x + 0.6, y - 0.4, 0.7, 1.3) + 0.9), smoothstep(0.6, 0.2, Math.hypot(ax - 3.8, y - 2.1))) * inHead,
    chin: smoothstep(-3.4, 0, head) * smoothstep(1.5, -5, y),
  };
}

/** A face laid over what is there. */
function drawKoala(px: Rgb, lx: number, ly: number, scale: number, hair: number, ground: Rgb): Rgb {
  const part = koalaFaceAt(lx, ly, scale);
  const all = Math.max(part.head, part.ear);
  let out = mix(px, ground, smoothstep(2.8, 0, Math.min(oval(lx - 0.6, ly + 1.0, KOALA_HEAD[0] * scale, KOALA_HEAD[1] * scale), (Math.hypot(Math.abs(lx / scale) - 7.4, ly / scale - 3.9) - 4.7) * scale)) * 0.6 * (1 - all));
  out = mix(out, mix(HEAD, COAT_LIT, 0.55 + hair * 0.5), part.ear);
  out = mix(out, mix(FLUFF, HEAD, Math.max(0, -hair) * 0.9), part.fluff);
  out = mix(out, mix(mix(HEAD, HEAD_LIT, 0.1 + Math.max(0, hair) * 0.6), COAT, part.chin * 0.8), part.head);
  out = mix(out, LINE, part.rim * 0.9);
  out = mix(out, NOSE, part.dark);
  return mix(out, mix(NOSE_LIT, FLUFF, 0.4), part.shine * 0.85);
}

export function makeKoalaPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const faces = new kit.StickerSheet(huddleSeats(kit.FACE_FRAMES, true, KOALA_SEAT, 17));
  const sprigs = new kit.StickerSheet(cornerSeats(kit.FACE_FRAMES, false, 21.4, 17));
  const loose = new kit.StickerSheet(kit.scatterStickers(KOALA_LOOSE[0], KOALA_LOOSE[1], 4.4, 10, 3.2, 15));
  const ring = { plate: BARK_DEEP, band: BARK, lit: BARK_LIT, shade: BARK_DEEP, width: 0.1, shadow: 0.4 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The coat: soft, rolling, with short hairs.
    const { roll, hair } = fur(kit, P);
    let px: Rgb = mix(COAT, COAT_SHADE, Math.max(0, -roll) * 0.85 + Math.max(0, -hair) * 0.35);
    px = mix(px, COAT_LIT, Math.max(0, roll) * 0.8 + Math.max(0, hair) * 0.25);

    // The gum sprigs: a stem down from the corner, round leaves in pairs and one at the tip.
    for (const hit of sprigs.hits(P)) {
      for (const [lx, ly, r] of KOALA_LEAVES) px = mix(px, COAT_SHADE, smoothstep(1.8, 0, Math.hypot(hit.lx - lx - 0.8, hit.ly - ly + 1.0) - r) * 0.6);
      const stem = Math.min(seg(hit.lx, hit.ly, 0, 15.5, 0, -1), seg(Math.abs(hit.lx), hit.ly, 0, 10.2, 2.2, 9.2), seg(Math.abs(hit.lx), hit.ly, 0, 3.4, 2.4, 2.2)) - 0.7;
      px = mix(px, mix(BARK, BARK_LIT, smoothstep(0.2, -0.5, stem) * 0.5), smoothstep(0.45, -0.45, stem));
      for (const [lx, ly, r] of KOALA_LEAVES) {
        const dx = hit.lx - lx;
        const dy = hit.ly - ly;
        const edge = Math.hypot(dx, dy) - r;
        if (edge > 0.6) continue;
        // Lit toward the corner's light, a pale vein down the middle, a dark rim.
        let leaf = mix(GUM, GUM_LIT, smoothstep(r * 0.9, -r * 0.4, Math.hypot(dx + r * 0.35, dy - r * 0.35) - r * 0.3) * 0.85);
        leaf = mix(leaf, GUM_LIT, smoothstep(0.5, 0.1, Math.abs(lx === 0 ? dx : dy + dx * Math.sign(lx) * 0.35)) * 0.6);
        leaf = mix(leaf, GUM_DEEP, smoothstep(-1.2, 0, edge) * 0.75);
        px = mix(px, leaf, smoothstep(0.45, -0.45, edge));
      }
    }

    // Loose gum leaves on the coat, a few to a side, each with its vein and its shadow.
    for (const hit of loose.hits(P)) {
      const r = 2.5 + hit.s.h * 0.9;
      const edge = oval(hit.lx, hit.ly, r * 1.25, r * 0.82);
      px = mix(px, COAT_SHADE, smoothstep(1.6, 0, oval(hit.lx - 0.7, hit.ly + 0.9, r * 1.25, r * 0.82)) * 0.55);
      let leaf = mix(GUM, GUM_LIT, smoothstep(0.6, -1.4, hit.ly) * 0.7);
      leaf = mix(leaf, GUM_LIT, smoothstep(0.5, 0.1, Math.abs(hit.ly)) * 0.6);
      leaf = mix(leaf, GUM_DEEP, smoothstep(-1.1, 0, edge) * 0.75);
      px = mix(px, leaf, smoothstep(0.45, -0.45, edge));
    }

    // The koalas.
    for (const hit of faces.hits(P)) px = drawKoala(px, hit.lx, hit.ly, KOALA_SCALE, hair, COAT_SHADE);

    return ringed(px, u, v, radius, ring);
  };
}

/**
 * The shelf card: one koala looking out of the ring, a gum leaf either
 * side of it, on the pale green of the tree it lives in.
 */
export function koalaCard(shell: Painter): Painter {
  const scale = 1.95;
  return cardWith(shell, (x, y, under) => {
    let px = mix(GUM_LIT, GUM, smoothstep(-18, 22, x + y) * 0.85);
    for (const side of [-1, 1]) {
      const edge = oval((x - side * 14) * 0.8 + (y - 13) * side * 0.6, -(x - side * 14) * side * 0.6 + (y - 13) * 0.8, 7.5, 4.2);
      px = mix(px, mix(GUM_DEEP, GUM, smoothstep(-3, 0.5, edge) * 0.2), smoothstep(0.5, -0.5, edge) * 0.8);
    }
    // The card's rows run downward: the crown is up the picture, which is -y here.
    px = drawKoala(px, x, -(y - 2.2), scale, 0, GUM_DEEP);
    return mix(under, px, inRoundel(x, y));
  });
}
