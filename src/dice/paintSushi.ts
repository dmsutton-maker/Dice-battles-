import { cardWith, cover, dot3, fbm, HALF, hash3, inRoundel, mix, oval, rgb, SeedField, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';

/**
 * SUSHI, a coin-shop die (David, 14 Dec 2026: "Make another 10 dice and
 * 4 arenas for the shop").
 *
 * THE DIE IS ONE PIECE OF SUSHI. Four sides are pressed white rice,
 * grain by grain, with a broad belt of dark seaweed wrapped round the
 * middle of all four. One end is a slice of salmon laid over the rice
 * and hanging a little way down every side, with its pale stripes of
 * fat running across it and down the overhang, and a strap of seaweed
 * tied across it. The other end is heaped with salmon roe, glossy
 * beads that spill a little way up every side.
 *
 * Everything is a function of the point in space: the belt is a height
 * on the die, the stripes are a distance across it, and a grain or a
 * bead is a ball round a seed scattered in space (shopPaintKit.ts,
 * SeedField), so each is one thing on both sides of an edge.
 *
 * LIGHT IS PAINTED IN, because a die is unlit: each grain of rice is
 * white on top and gray in the gaps, each bead of roe has a dark rim
 * and a white glint, the salmon shines along a soft band, the seaweed
 * is crinkled, and the fish and the seaweed both throw a shadow on the
 * rice.
 *
 * THE COLORS KEEP CLEAR OF THE STICKERS. Salmon and roe are orange in
 * life, and Orange and Red are faces. The salmon here is a pink coral
 * and the roe a lighter, pinker bead than the real thing, both well
 * off Orange and Red. tests/shopDiceB.test.ts reads every hex written
 * here, and every texel painted.
 */

// Colors parsed once: a painter runs 4,096 times a side.
/** Rice: the top of a grain (the shell), and the gap between grains. */
const RICE = rgb('#f6f2e8');
const RICE_LIT = rgb('#ffffff');
const RICE_GAP = rgb('#b9b09c');
const RICE_SHADOW = rgb('#8f8672');
/** Seaweed: itself, a crinkle catching the light, and its darkest. */
const NORI = rgb('#1f2b24');
const NORI_LIT = rgb('#4a6350');
const NORI_DARK = rgb('#0f1713');
/** Salmon: its flesh, the deeper side of each band of it, a stripe of fat, and where it shines. */
const SALMON = rgb('#f29477');
const SALMON_DEEP = rgb('#de775c');
const SALMON_FAT = rgb('#fde6d6');
const SALMON_EDGE = rgb('#b85a44');
/** Roe: a bead, its lit side, its rim, and the dark between beads. */
const ROE = rgb('#ef7f63');
const ROE_LIT = rgb('#ffb89c');
const ROE_RIM = rgb('#9c4a30');
const ROE_GAP = rgb('#5e1c12');
const GLINT = rgb('#ffffff');

/** Half the width of the belt of seaweed round the four sides, and of the strap across the salmon, in texels. */
export const SUSHI_BELT = 8;
export const SUSHI_STRAP = 5.5;
/** How far the salmon hangs down a side, and how far the roe comes up one, in texels (each a little more or less from place to place). */
export const SUSHI_DRAPE = 11;
export const SUSHI_ROE = 10.5;
/** How far apart the salmon's stripes of fat are, in texels. */
const FAT_EVERY = 12.5;
/** One bead of roe to this many texels of space, and how big a bead is. */
const BEAD_CELL = 6.2;
const BEAD = 4.3;

/** What a point of the die is made of. */
export type SushiPart = 'rice' | 'nori' | 'salmon' | 'roe';

/** The shell's painter, built once by patterns.ts from its own tools. Also handed out: what a point on the die is, for the test. */
export function makeSushiPainter(kit: PaintKit): ((x: number, y: number) => Rgb) & { partAt(P: Vec): SushiPart } {
  const ring = kit.STICKER_FRACTION * SIZE;
  /** How far down from the salmon end the fish reaches at a place round the die. */
  const drapeAt = (x: number, z: number) => SUSHI_DRAPE + (kit.cubeNoise([x + 20, 3, z + 50], 18) - 0.5) * 5;
  /** A seed is a bead of roe when it lies near enough to the roe end. */
  const beaded = (x: number, y: number, z: number) => y < -HALF + SUSHI_ROE + (kit.cubeNoise([x + 90, 7, z + 10], 14) - 0.5) * 6;

  const grains = new SeedField(4.7, 0.9);
  const beads = new SeedField(BEAD_CELL, 0.55, beaded);

  const sample = (P: Vec): { px: Rgb; part: SushiPart } => {
    const face = kit.cubeFace(P);
    const F = kit.FACE_FRAMES[face];
    const u = dot3(P, F.u);
    const v = dot3(P, F.v);
    const top = face === 2;
    const bottom = face === 3;
    let part: SushiPart = 'rice';

    // Rice: one grain round every seed, white on top, gray in the gaps.
    const grain = grains.nearest(P);
    const soft = fbm(kit.cubeNoise, [P[0] + 13, P[1] + 7, P[2] + 29], [26, 11], [1, 0.5]);
    let px = mix(RICE, RICE_GAP, smoothstep(1.7, 0.2, grain.d2 - grain.d1) * 0.85 + Math.max(0, -soft) * 0.18);
    px = mix(px, RICE_LIT, smoothstep(1.9, 0.4, grain.d1) * 0.8);

    // The belt of seaweed round the four sides, and the strap across the salmon end and down two sides to the belt.
    const crinkle = fbm(kit.cubeNoise, [P[0] * 2.2 + 5, P[1] * 0.7 + 3, P[2] * 2.2 + 8], [14, 6, 3], [1, 0.7, 0.4]);
    const beltEdge = SUSHI_BELT + (kit.cubeNoise([P[0] + 4, 60, P[2] + 9], 20) - 0.5) * 1.6 - Math.abs(P[1]);
    const strapEdge = top || ((face === 4 || face === 5) && P[1] > 0) ? SUSHI_STRAP - Math.abs(P[0]) : -99;
    const nori = (edge: number): Rgb => {
      let c = mix(NORI, NORI_DARK, smoothstep(0.1, -0.7, crinkle) * 0.8);
      c = mix(c, NORI_LIT, smoothstep(0.15, 0.75, crinkle) * 0.75);
      // A lighter lip along each edge, where the sheet is one layer thick.
      return mix(c, NORI_LIT, smoothstep(1.6, 0.4, edge) * 0.45);
    };
    if (!top && !bottom) {
      px = mix(px, RICE_SHADOW, smoothstep(-2.6, 0, beltEdge) * 0.6);
      if (beltEdge > -0.5) {
        px = mix(px, nori(beltEdge), smoothstep(-0.5, 0.5, beltEdge));
        if (beltEdge > 0) part = 'nori';
      }
    }

    // The salmon: the whole of one end, and an overhang down every side.
    const drape = top ? 99 : P[1] - (HALF - drapeAt(P[0], P[2]));
    if (!bottom && drape > -3) {
      px = mix(px, RICE_SHADOW, smoothstep(-3, 0, drape) * 0.65);
      if (drape > -0.5) {
        // Stripes of fat across the fish, a little wavy, each band of flesh deeper toward the next stripe.
        const across = ((P[0] + P[2]) * Math.SQRT1_2 + Math.sin((P[0] - P[2]) * 0.07) * 5 + 200) / FAT_EVERY;
        const band = across - Math.floor(across);
        let fish = mix(SALMON, SALMON_DEEP, smoothstep(0.15, 0.95, band) * 0.9 + Math.max(0, -soft) * 0.25);
        fish = mix(fish, SALMON_FAT, smoothstep(0.13, 0.03, Math.min(band, 1 - band)) * 0.95);
        // A soft band of shine, and the cut edge of the slice darker where it ends.
        fish = mix(fish, GLINT, smoothstep(0.35, 0.9, kit.cubeNoise([P[0] * 0.6 + 60, P[1] + 2, P[2] * 1.4 + 30], 22)) * 0.3);
        if (!top) fish = mix(fish, SALMON_EDGE, smoothstep(2.2, 0.2, drape) * 0.7);
        px = mix(px, fish, smoothstep(-0.5, 0.5, drape));
        if (drape > 0) part = 'salmon';
      }
    }
    if (strapEdge > -2.2 && (top || drape > 0 || P[1] > SUSHI_BELT)) {
      px = mix(px, top || drape > 0 ? SALMON_EDGE : RICE_SHADOW, smoothstep(-2.2, 0, strapEdge) * 0.6);
      if (strapEdge > -0.5) {
        px = mix(px, nori(strapEdge), smoothstep(-0.5, 0.5, strapEdge));
        if (strapEdge > 0) part = 'nori';
      }
    }

    // The roe: whole beads round seeds in space, heaped over the other end and a little way up every side.
    const bead = beads.nearest(P);
    if (bottom) {
      px = mix(ROE_GAP, ROE_RIM, 0.25 + soft * 0.2);
      part = 'roe';
    } else if (bead.d1 < BEAD + 2.4) {
      px = mix(px, RICE_SHADOW, smoothstep(BEAD + 2.4, BEAD, bead.d1) * 0.6);
    }
    if (bead.d1 < BEAD) {
      const dx = P[0] - bead.x;
      const dy = P[1] - bead.y;
      const dz = P[2] - bead.z;
      const du = dx * F.u[0] + dy * F.u[1] + dz * F.u[2];
      const dv = dx * F.v[0] + dy * F.v[1] + dz * F.v[2];
      const light = (dv - du) / (BEAD * 1.4);
      const out = bead.d1 / BEAD;
      let roe = mix(ROE, ROE_RIM, smoothstep(0.55, 1, out) * 0.85 + smoothstep(0, 0.9, -light) * 0.35);
      roe = mix(roe, ROE_LIT, smoothstep(0, 0.7, light) * 0.6 * (1 - out * 0.5));
      // The glint: a small white dot toward the light, and a fainter one opposite, as on anything wet and round.
      roe = mix(roe, GLINT, smoothstep(1.05, 0.35, Math.hypot(du + 1.15, dv - 1.15)) * 0.95);
      roe = mix(roe, ROE_LIT, smoothstep(1, 0.3, Math.hypot(du - 1.3, dv + 1.3)) * 0.5);
      roe = mix(roe, ROE_GAP, smoothstep(1.2, 0.1, bead.d2 - bead.d1) * 0.6);
      px = mix(px, roe, smoothstep(BEAD, BEAD - 0.7, bead.d1));
      part = 'roe';
    }

    // LAST: a thin white rim of plate round the sticker with a shadow outside it, so a color never sits straight on the food.
    const d = Math.hypot(u, v);
    if (d < ring * 1.2) {
      px = mix(px, NORI_DARK, smoothstep(ring * 1.2, ring * 1.1, d) * smoothstep(ring * 0.94, ring * 1.04, d) * 0.4);
      const rim = mix(RICE_LIT, RICE_GAP, smoothstep(-0.3, 0.8, (u - v) / (ring * 1.5)) * 0.8);
      px = mix(px, rim, smoothstep(ring * 1.105, ring * 1.075, d) * smoothstep(ring * 0.97, ring * 1.0, d));
    }
    return { px, part };
  };
  return Object.assign((x: number, y: number) => sample(kit.sheetToCube(x, y)).px, { partAt: (P: Vec) => sample(P).part });
}

/** The slate the piece of sushi on the shelf card is served on. */
const SLATE = rgb('#2b3a33');
const SLATE_LIT = rgb('#4a6350');

/**
 * The shelf card: one piece of nigiri on a dark slate, seen from the
 * side and a little above. A block of rice, a thick slice of salmon laid
 * over it and hanging off both ends, its stripes of fat running across,
 * and a strap of seaweed round the middle of both. The card round it is
 * the die's front side the right way up (salmon at the top), which
 * `shell` is already handed as. `draw`'s y runs DOWN the picture.
 */
export function sushiCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    let px = mix(SLATE_LIT, SLATE, smoothstep(-20, 16, x * 0.4 + y) * 0.9);
    // Its shadow on the slate.
    px = mix(px, NORI_DARK, cover(oval(x - 1, y - 12.2, 16.5, 3.2), 1.8) * 0.75);
    // The rice: a rounded block, grain by grain, shaded underneath.
    const rice = Math.max(oval(x, y - 6, 16.2, 7.2), Math.abs(y - 6) - 5.6);
    const gx = Math.floor((x + 40) / 2.6 + Math.floor((y + 40) / 2.2) * 0.5);
    const gy = Math.floor((y + 40) / 2.2);
    const grainX = ((x + 40) / 2.6 + gy * 0.5) % 1;
    const grainY = ((y + 40) / 2.2) % 1;
    let grain = mix(RICE, RICE_GAP, smoothstep(0.32, 0.5, Math.max(Math.abs(grainX - 0.5), Math.abs(grainY - 0.5) * 0.9)) * (0.55 + 0.3 * hash3(gx, gy, 7)));
    grain = mix(grain, RICE_SHADOW, smoothstep(7.5, 12, y) * 0.55);
    px = mix(px, grain, cover(rice));
    // The salmon: a thick slice with round ends, longer than the rice and bowed a little over it.
    const arch = -4.4 + (x * x) / 120;
    const thick = 5 - (x * x) / 300;
    const qx = Math.abs(x) - 18.4 + 3.2;
    const qy = Math.abs(y - arch) - thick + 3.2;
    const fishEdge = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 3.2;
    px = mix(px, RICE_SHADOW, cover(fishEdge - 1.4, 1.2) * cover(rice) * 0.7);
    const across = (x + (y - arch) * 0.9 + 60) / 6.4;
    const band = across - Math.floor(across);
    let fish = mix(SALMON, SALMON_DEEP, smoothstep(0.15, 0.95, band) * 0.9);
    fish = mix(fish, SALMON_FAT, smoothstep(0.16, 0.04, Math.min(band, 1 - band)) * 0.95);
    fish = mix(fish, GLINT, smoothstep(2.4, 0.4, Math.abs(y - arch + thick * 0.45)) * 0.38);
    fish = mix(fish, SALMON_EDGE, smoothstep(-1.6, 0, y - arch - thick) * 0.75);
    px = mix(px, fish, cover(fishEdge));
    // The strap of seaweed round the middle, over the fish and down the rice.
    const strap = Math.max(Math.abs(x) - 3.4, Math.min(fishEdge, rice));
    px = mix(px, NORI_DARK, cover(Math.max(Math.abs(x) - 4.6, Math.min(fishEdge, rice)), 0.8) * 0.45);
    let weed = mix(NORI, NORI_LIT, smoothstep(1.2, -2.6, x + (y - arch) * 0.2) * 0.75);
    weed = mix(weed, NORI_DARK, smoothstep(0.4, 3.2, x) * 0.6 + smoothstep(8, 12, y) * 0.4);
    px = mix(px, weed, cover(strap));
    return mix(under, px, inRoundel(x, y));
  });
}
