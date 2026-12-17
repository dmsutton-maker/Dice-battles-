import { cardWith, dot3, fbm, HALF, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';

/**
 * PANDA, a coin-shop die (14 Dec 2026; David: "Make another 10 dice
 * ... for the shop").
 *
 * BLACK AND WHITE, THE WAY A PANDA IS. Four of the die's eight corners
 * are black fur, like a panda's ears and legs, and the other four are
 * white, and in each white corner of every side sits a panda's face:
 * a round white head with two black ears, the two black eye patches
 * that slope down and outward, a black nose. A cube's corners can be
 * colored two ways so that every edge joins a black corner to a white
 * one; so every side has two faces on one diagonal and black fur on
 * the other, and no two sides next to each other are the same way
 * round. On the middle of every edge lies a sprig of bamboo, folded
 * over it: a panda is never far from its dinner. Round each sticker is
 * a ring of bamboo cane.
 *
 * Each face looks out from its corner, crown to the corner, so there
 * is no up and no down: a die rests on any side. The black corners
 * are balls of black in space, so each is one patch over three sides.
 *
 * LIGHT IS PAINTED IN: the white fur is shaded and has hairs, the black
 * fur has a gray sheen, each head has a shaded cheek and a dark line
 * round it so white reads on white, each eye has a spark. The greens
 * are a leaf green 28 ΔLab or more from the Green face (a detail needs
 * 12); tests/shopDiceA.test.ts reads every hex written here.
 */

const FUR = rgb('#f1efe6');
const FUR_LIT = rgb('#fffdf8');
const FUR_SHADE = rgb('#c9c4b8');
const BLACK = rgb('#16171c');
const BLACK_LIT = rgb('#4a4d58');
const LEAF = rgb('#4e8a42');
const LEAF_LIT = rgb('#9cc070');
const LEAF_DEEP = rgb('#1f4a2c');

/** How far the black fur reaches from its corner, in texels. */
export const PANDA_PATCH = 19;
/** Where a face sits, in from the middle of its side along each axis, and how big its head is. */
export const PANDA_FACE_AT = 21.4;
export const PANDA_HEAD: readonly [number, number] = [7.8, 7.0];
/**
 * How many times that size a face is drawn on the die. Bigger than a corner has room for, on purpose: at 1.1 the
 * faces fitted and were specks on a phone. At this the ears fold over the two edges of the corner and the chin
 * tucks under the bamboo ring, and the face is a panda from across the board.
 */
export const PANDA_SCALE = 1.3;

/** A corner of the cube is black fur when its three signs multiply to -1, white when to +1. */
export function pandaCornerIsBlack(sx: number, sy: number, sz: number): boolean {
  return sx * sy * sz < 0;
}

export interface PandaFace { face: number; u: number; v: number; rot: number; reach: number; h: number; kind: number }

/** The faces: one in each white corner of each side, crown to the corner. Twelve in all. */
export function pandaFaces(frames: PaintKit['FACE_FRAMES']): PandaFace[] {
  const out: PandaFace[] = [];
  for (let face = 0; face < 6; face++) {
    const F = frames[face];
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const c = [0, 1, 2].map((i) => F.n[i] + su * F.u[i] + sv * F.v[i]);
      if (pandaCornerIsBlack(c[0], c[1], c[2])) continue;
      out.push({ face, u: su * PANDA_FACE_AT, v: sv * PANDA_FACE_AT, rot: Math.atan2(-su, sv), reach: 14.5 * PANDA_SCALE / 1.1, h: 0, kind: 0 });
    }
  }
  return out;
}

/** The bamboo sprigs: one on the middle of each of the twelve edges, laid along it. */
export function pandaSprigs(frames: PaintKit['FACE_FRAMES']): PandaFace[] {
  const out: PandaFace[] = [];
  for (let face = 0; face < 6; face++) {
    const F = frames[face];
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      // The side over that edge. Each edge is laid by the lower-numbered of its two sides, once.
      const over = [0, 1, 2].map((i) => du * F.u[i] + dv * F.v[i]);
      const other = frames.findIndex((G) => dot3(G.n, over) > 0.5);
      if (other < face) continue;
      const rot = du === 0 ? 0 : Math.PI / 2;
      out.push({ face, u: du * (HALF - 1), v: dv * (HALF - 1), rot, reach: 13, h: 0, kind: 1 });
    }
  }
  return out;
}


/**
 * How much of each of a panda face's parts covers a point, 0..1, in
 * the face's own frame (x across, y up toward the crown). Exported so
 * the shelf card draws the same panda, bigger.
 */
export function pandaFaceAt(lx: number, ly: number, scale = 1): { head: number; rim: number; black: number; spark: number; cheek: number } {
  const x = lx / scale;
  const y = ly / scale;
  const soft = 0.5 / scale;
  const ax = Math.abs(x);
  const head = oval(x, y, PANDA_HEAD[0], PANDA_HEAD[1]);
  const ear = Math.hypot(ax - 5.2, y - 5.0) - 3.2;
  // The eye patch: an oval that leans, its lower end the farther out.
  const ex = ax - 3.05;
  const ey = y - 0.7;
  const patch = oval(ex * 0.9 + ey * 0.42, -ex * 0.42 + ey * 0.9, 1.95, 2.9);
  const nose = oval(x, y + 2.5, 1.45, 1.0);
  const mouth = Math.max(Math.abs(x) - 0.38, Math.abs(y + 3.7) - 0.9);
  const inHead = smoothstep(soft, -soft, head);
  const features = Math.max(smoothstep(soft, -soft, patch), smoothstep(soft, -soft, nose), smoothstep(soft * 0.8, -soft * 0.8, mouth) * 0.8);
  const ears = smoothstep(soft, -soft, ear) * (1 - inHead);
  return {
    head: inHead,
    rim: smoothstep(1.15, 0.2, Math.abs(head + 0.1)) * (1 - ears),
    black: Math.max(features * inHead, ears),
    spark: smoothstep(0.85, 0.35, Math.hypot(ax - 2.75, y - 1.35)),
    cheek: smoothstep(-3.2, 0, head) * smoothstep(1, -5, y),
  };
}

export function makePandaPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const faces = new kit.StickerSheet(pandaFaces(kit.FACE_FRAMES));
  const sprigs = new kit.StickerSheet(pandaSprigs(kit.FACE_FRAMES));
  const ring = { plate: FUR_SHADE, band: LEAF, lit: LEAF_LIT, shade: LEAF_DEEP, width: 0.08 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The white fur: shaded where it rolls, with short hairs.
    const roll = fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.3]);
    const hair = kit.cubeNoise([P[0] * 3 + 1, P[1] * 3 + 4, P[2] * 3 + 8], 4) - 0.5;
    let px: Rgb = mix(FUR, FUR_SHADE, Math.max(0, -roll) * 0.7 + Math.max(0, -hair) * 0.25);
    px = mix(px, FUR_LIT, Math.max(0, roll) * 0.7);

    // The black fur: a ball of it on every other corner, its edge feathered into the white.
    const cx = P[0] > 0 ? 1 : -1;
    const cy = P[1] > 0 ? 1 : -1;
    const cz = P[2] > 0 ? 1 : -1;
    if (pandaCornerIsBlack(cx, cy, cz)) {
      const d = Math.hypot(P[0] - cx * HALF, P[1] - cy * HALF, P[2] - cz * HALF) + hair * 2.4 + roll * 1.5;
      px = mix(px, FUR_SHADE, smoothstep(PANDA_PATCH + 3, PANDA_PATCH, d) * 0.6);
      const fur = mix(BLACK, BLACK_LIT, Math.max(0, roll) * 0.9 + Math.max(0, hair) * 0.5 + smoothstep(PANDA_PATCH * 0.5, 0, d) * 0.25);
      px = mix(px, fur, smoothstep(PANDA_PATCH + 0.7, PANDA_PATCH - 0.7, d));
    }

    // The bamboo: a sprig of three leaves over the middle of each edge, each with a midrib and a lit half.
    for (const hit of sprigs.hits(P)) {
      for (const [turn, len] of [[0, 12.5], [0.6, 9.6], [-0.6, 9.6]] as const) {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const along = (hit.lx + 6.2) * c + hit.ly * s;
        const across = -(hit.lx + 6.2) * s + hit.ly * c;
        const t = along / len;
        if (t < -0.1 || t > 1.1) continue;
        const wide = 3.1 * Math.sin(Math.PI * Math.pow(Math.max(0, Math.min(1, t)), 0.75));
        const edge = Math.abs(across) - wide;
        px = mix(px, FUR_SHADE, smoothstep(1.6, 0, Math.abs(across + 0.8) - wide) * 0.45 * smoothstep(-0.1, 0.1, t));
        let leaf = across > 0 ? LEAF_LIT : LEAF;
        leaf = mix(leaf, LEAF_DEEP, smoothstep(0.55, 0.1, Math.abs(across)) * 0.75 + smoothstep(-1.1, 0, edge) * 0.35);
        px = mix(px, leaf, smoothstep(0.45, -0.45, edge));
      }
    }

    // The faces.
    for (const hit of faces.hits(P)) {
      const part = pandaFaceAt(hit.lx, hit.ly, PANDA_SCALE);
      // A soft shadow under the head, so it sits on the fur.
      px = mix(px, FUR_SHADE, smoothstep(2.6, 0, oval(hit.lx - 0.5, hit.ly + 0.9, PANDA_HEAD[0] * PANDA_SCALE, PANDA_HEAD[1] * PANDA_SCALE)) * 0.55 * (1 - part.head));
      px = mix(px, mix(FUR_LIT, FUR_SHADE, part.cheek * 0.55), part.head);
      px = mix(px, BLACK_LIT, part.rim * 0.8);
      px = mix(px, mix(BLACK, BLACK_LIT, Math.max(0, hair) * 0.5), part.black);
      px = mix(px, FUR_LIT, part.spark * part.head);
    }
    return ringed(px, u, v, radius, ring);
  };
}

/**
 * The shelf card: one big panda, looking out of the ring, on bamboo
 * green so the white of its head shows. The same face as on the die.
 */
export function pandaCard(shell: Painter): Painter {
  const scale = 2.35;
  return cardWith(shell, (x, y, under) => {
    let px = mix(LEAF_LIT, LEAF, smoothstep(-18, 22, x + y) * 0.8);
    px = mix(under, px, inRoundel(x, y));
    // The card's rows run downward: the crown is up the picture, which is -y here.
    const part = pandaFaceAt(x, -(y - 1.5), scale);
    px = mix(px, LEAF_DEEP, smoothstep(4, 0, oval(x - 1, y - 3.5, PANDA_HEAD[0] * scale, PANDA_HEAD[1] * scale)) * 0.5 * (1 - part.head) * inRoundel(x, y));
    px = mix(px, mix(FUR_LIT, FUR_SHADE, part.cheek * 0.6), part.head);
    px = mix(px, BLACK_LIT, part.rim * 0.7);
    px = mix(px, mix(BLACK, BLACK_LIT, smoothstep(6, -14, x + y) * 0.45), part.black);
    return mix(px, FUR_LIT, part.spark * part.head);
  });
}
