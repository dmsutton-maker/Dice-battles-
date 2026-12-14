import { cardWith, cover, dot3, fbm, HALF, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';

/**
 * LADYBUG, a coin-shop die (14 Dec 2026; David: "Make another 10 dice
 * ... for the shop").
 *
 * THE DIE IS ONE LADYBUG. Its head is one corner of the cube: a black
 * cap with the white cheek patches a ladybug has. From the head a dark
 * line runs to the opposite corner, the split between the two wing
 * cases, and both wing cases are glossy red with big round black spots,
 * the same on the left as on the right, the way the real thing is. The
 * spots sit ON the corners and the edges, where there is room round
 * the color stickers, so each is folded over two or three sides and
 * comes out whole. Everything is a function of the point in space.
 *
 * THE RED. A ladybug has to be red, and Red is a face. The Red sticker
 * is a muted crimson; this is a brighter, purer scarlet,
 * 35 ΔLab from it where a shell needs 28, and every sticker sits in a
 * black collar four texels wide besides, a spot of its own. Darkening a
 * scarlet walks it straight at that crimson (17 at its nearest), and so
 * does graying it, so the wing cases are shaded only a little, lit a
 * lot, and the lit red and the deep red are never mixed together; the
 * deep red is kept for the thin rim where red meets black.
 * tests/shopDiceA.test.ts reads every hex written here.
 *
 * LIGHT IS PAINTED IN, because a die is unlit: each wing case has a
 * lit side and a shaded one, a wet glint, and each spot a small
 * highlight and a dark rim pressed into the red.
 */

const RED = rgb('#fa0500');
const RED_LIT = rgb('#ff5a3a');
const RED_DEEP = rgb('#a80000');
const GLINT = rgb('#ffb09a');
const INK = rgb('#141210');
const INK_LIT = rgb('#4a4d58');
const CHEEK = rgb('#fffdf8');
const CHEEK_SHADE = rgb('#c9c4b8');
/** The leaf the ladybug on the shelf card sits on. */
const LEAF = rgb('#9cc070');
const LEAF_DEEP = rgb('#4e8a42');

/** How wide the black collar round a sticker is, in sticker radii: about four and a half texels. */
export const LADYBUG_COLLAR = 0.21;
/** The most the wing's red is ever taken toward its deep red by shade alone. Darker than this is the Red face's own red. */
const WING_SHADE = 0.2;
/** How far the black head reaches from its corner, in texels. */
export const LADYBUG_HEAD = 24;
const HEAD: Vec = [HALF, HALF, HALF];

export interface LadybugSpot { at: Vec; r: number }

/**
 * The spots: one on every corner but the head, and one on the middle
 * of every edge that does not touch the head. Mirrored in the plane
 * x = y, the split between the wing cases, so the two wings match.
 */
export const LADYBUG_SPOTS: readonly LadybugSpot[] = (() => {
  const out: LadybugSpot[] = [];
  const s = [-HALF, HALF];
  for (const x of s) for (const y of s) for (const z of s) {
    if (x > 0 && y > 0 && z > 0) continue;
    // The two on the split itself are a little smaller, like the one a ladybug carries behind its head.
    out.push({ at: [x, y, z], r: x === y ? 10.5 : 12.5 });
  }
  for (let axis = 0; axis < 3; axis++) for (const a of s) for (const b of s) {
    const at = [0, 0, 0];
    at[(axis + 1) % 3] = a;
    at[(axis + 2) % 3] = b;
    if (a > 0 && b > 0) continue; // an edge that leaves the head
    // Size from the place, by a rule that is the same on both wings.
    out.push({ at, r: 6.2 + ((Math.abs(at[0] + at[1]) / HALF + (at[2] > 0 ? 1 : 0)) % 2) * 0.9 });
  }
  return out;
})();

/** How far a point is from the split between the wing cases, in texels. */
export function ladybugSplit(P: Vec): number {
  return Math.abs(P[0] - P[1]) / Math.SQRT2;
}

export function makeLadybugPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  // The sticker sits in a spot of its own: a broad black collar, so the Red sticker never touches the red wing.
  const ring = { plate: INK, band: INK, lit: INK_LIT, shade: rgb('#000000'), width: LADYBUG_COLLAR, shadow: 0 };
  const cheeks: readonly { at: Vec; r: number }[] = [
    { at: [HALF, 17, 25], r: 5.6 }, { at: [17, HALF, 25], r: 5.6 },
    { at: [25, 13, HALF], r: 3.4 }, { at: [13, 25, HALF], r: 3.4 },
  ];
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);

    // The wing case: red, lit from above one shoulder, mottled, with a wet glint.
    const lit = (P[0] * -0.35 + P[1] * 0.75 + P[2] * 0.55) / (HALF * 1.6);
    const mottle = fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.3]);
    // Where red meets black (a spot, the head, the collar round the sticker) the red is pressed down into a dark
    // rim. Found first, because the light must keep off it: a lit red darkened is a duller, bluer red, and that
    // is the Red face's own crimson (the first painting of this came within 7 ΔLab of it).
    const ringEdge = radius * (1.02 + LADYBUG_COLLAR);
    const head = Math.hypot(P[0] - HEAD[0], P[1] - HEAD[1], P[2] - HEAD[2]);
    let rim = Math.max(smoothstep(LADYBUG_HEAD + 2.8, LADYBUG_HEAD, head), smoothstep(ringEdge + 2.6, ringEdge, Math.hypot(u, v)));
    for (const spot of LADYBUG_SPOTS) {
      const dx = P[0] - spot.at[0];
      const dy = P[1] - spot.at[1];
      const dz = P[2] - spot.at[2];
      if (Math.abs(dx) > spot.r + 3 || Math.abs(dy) > spot.r + 3 || Math.abs(dz) > spot.r + 3) continue;
      rim = Math.max(rim, smoothstep(spot.r + 2.6, spot.r, Math.hypot(dx, dy, dz)));
    }
    // ONE measure of light, so the lit red and the deep red are never mixed with each other.
    const light = (lit * 0.45 + mottle * 0.35) * (1 - rim);
    let px: Rgb = light > 0 ? mix(RED, RED_LIT, light) : mix(RED, RED_DEEP, Math.min(WING_SHADE, -light * 0.6));
    const wet = kit.cubeNoise([P[0] + 40, P[1] * 1.6 + 11, P[2] + 5], 18);
    px = mix(px, GLINT, smoothstep(0.68, 0.9, wet) * 0.6 * smoothstep(0, 0.12, light) * smoothstep(0.25, 0, rim));
    px = mix(px, RED_DEEP, rim * 0.7);

    // The spots: black enamel with a small highlight on the shoulder.
    for (const spot of LADYBUG_SPOTS) {
      const dx = P[0] - spot.at[0];
      const dy = P[1] - spot.at[1];
      const dz = P[2] - spot.at[2];
      if (Math.abs(dx) > spot.r + 1 || Math.abs(dy) > spot.r + 1 || Math.abs(dz) > spot.r + 1) continue;
      const d = Math.hypot(dx, dy, dz);
      // (The sheen stops short of the spot's rim: gray over red is a dull red, and dull red is the Red face.)
      let ink = mix(INK, INK_LIT, smoothstep(spot.r * 0.55, 0, Math.hypot(dx + spot.r * 0.3, dy - spot.r * 0.3, dz - spot.r * 0.3)) * 0.75);
      ink = mix(ink, INK_LIT, Math.max(0, mottle) * 0.2 * smoothstep(spot.r - 1, spot.r - 3, d));
      px = mix(px, ink, smoothstep(spot.r + 0.5, spot.r - 0.5, d));
    }

    // The split between the wing cases: a dark groove with a lit lip beside it.
    const split = ladybugSplit(P);
    px = mix(px, INK, smoothstep(1.7, 0.7, split));

    // The head: a black cap over one corner, with white cheeks.
    if (head < LADYBUG_HEAD + 1) {
      let cap = mix(INK, INK_LIT, smoothstep(LADYBUG_HEAD - 2, LADYBUG_HEAD * 0.2, head) * (0.3 + Math.max(0, mottle) * 0.25));
      for (const c of cheeks) {
        const d = Math.hypot(P[0] - c.at[0], P[1] - c.at[1], P[2] - c.at[2]);
        const white = mix(CHEEK, CHEEK_SHADE, smoothstep(c.r * 0.3, c.r, d) * 0.5);
        cap = mix(cap, white, smoothstep(c.r + 0.5, c.r - 0.5, d));
      }
      px = mix(px, cap, smoothstep(LADYBUG_HEAD + 0.5, LADYBUG_HEAD - 0.5, head));
    }
    px = ringed(px, u, v, radius, ring);
    // One bright glint on the shoulder of the black ring, the way light sits on a beetle's shell: every side has
    // its white, not only the three with a cheek on them.
    const d = Math.hypot(u, v);
    const turn = Math.atan2(v, u) - 2.2;
    const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    return mix(px, CHEEK, smoothstep(1.15, 0.35, Math.abs(d - radius * (1.02 + LADYBUG_COLLAR * 0.5))) * smoothstep(0.55, 0.2, off) * 0.9);
  };
}

/** The spots of the ladybug on the shelf card: across, down, size. One on the split, three on each wing. */
const CARD_SPOTS: readonly (readonly [number, number, number])[] = [[0, -3.6, 2.5], [6.4, -2.2, 2.7], [7.6, 5.4, 3.1], [3.6, 11.2, 2.3]];

/**
 * The shelf card: a whole ladybug, seen from above, on a leaf. Head
 * up, two white cheeks, the split down its back and seven spots.
 */
export function ladybugCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    // The leaf, with a midrib and veins, lighter toward the top left.
    let px = mix(LEAF, LEAF_DEEP, smoothstep(-14, 22, x + y) * 0.45);
    px = mix(px, LEAF_DEEP, smoothstep(1.1, 0.2, Math.abs(x - y * 0.25 + 9)) * 0.5 + smoothstep(0.8, 0.1, Math.abs(((x + y * 1.4 + 64) % 9) - 4.5)) * 0.18);
    // The bug's shadow on it, its legs and feelers, its head, its body.
    px = mix(px, LEAF_DEEP, cover(oval(x - 1.4, y - 3.2, 13.6, 14.6), 1.6) * 0.7);
    const ax = Math.abs(x);
    const feeler = Math.abs(ax - 2.2 - (-11 - y) * 0.55);
    px = mix(px, INK, smoothstep(0.9, 0.3, feeler) * smoothstep(-17.5, -16, y) * smoothstep(-10, -11.5, y));
    for (const leg of [-4.5, 2.5, 9]) px = mix(px, INK, smoothstep(0.9, 0.3, Math.abs(y - leg - (ax - 11) * 0.45)) * smoothstep(16.2, 15, ax) * smoothstep(9, 10.5, ax));
    const head = oval(x, y + 9.5, 7.2, 5.6);
    px = mix(px, INK, cover(head));
    px = mix(px, CHEEK, cover(oval(ax - 4.3, y + 10.4, 1.9, 1.5)));
    const body = oval(x, y - 2.6, 12.4, 12.8);
    let wing = mix(RED, RED_DEEP, smoothstep(-6, 16, x * 0.6 + y) * 0.55);
    wing = mix(wing, RED_LIT, cover(oval(ax - 5.6, y + 3.6, 3.4, 5.2), 2.2) * 0.75);
    wing = mix(wing, GLINT, cover(oval(x + 6.2, y + 4.6, 1.2, 2.6), 0.8) * 0.8);
    wing = mix(wing, RED_DEEP, smoothstep(-1.6, 0, body) * 0.6);
    for (const [sx, sy, r] of CARD_SPOTS) wing = mix(wing, INK, cover(Math.hypot(ax - sx, y - sy) - r));
    wing = mix(wing, INK, smoothstep(0.75, 0.25, ax) * smoothstep(-7.5, -6.5, y));
    px = mix(px, wing, cover(body) * (1 - cover(oval(x, y + 11.2, 6.4, 3.6))));
    return mix(under, px, inRoundel(x, y));
  });
}
