import { cardWith, cover, dot3, fbm, HALF, inRoundel, mix, oval, rgb, ringed, SIZE, smoothstep } from './shopPaintKit';
import type { PaintKit, Painter, Rgb, Vec } from './shopPaintKit';

/**
 * CACTUS, a coin-shop die (14 Dec 2026; David: "Make another 10 dice
 * ... for the shop").
 *
 * THE DIE IS A BARREL CACTUS. A barrel cactus is a ball of ribs that
 * run from its crown to its foot, with a tuft of spines every little
 * way along each rib, and a flower on top. So the die has a crown on
 * one corner and a foot on the opposite one, twelve fat ribs run
 * between them round the die, each a ridge that is light along its
 * top and deep green in the groove beside it, each ridge carries
 * cream spine tufts (a dot with six spines, like a little star), and
 * on the crown and on the foot is a pink flower with nine petals and
 * a pale heart. A rib is a wedge between two planes through the line
 * from crown to foot, a function of the point in space, so it turns
 * every edge as one rib; three ribs run down the three edges that
 * leave each flower. Round each sticker is the rim of a clay pot.
 *
 * THE GREEN keeps clear of the Green face (a bright spring
 * green): this is a dusty cactus green 39.7 ΔLab from it where a shell
 * needs 28, its lit ridge 28.4 and its groove 63 (a detail needs 12).
 * The pink is 44.7 from the nearest face (Red) and the flower's heart
 * 34 from Yellow. tests/shopDiceA.test.ts reads every hex written here.
 */

const GREEN = rgb('#3e7d46');
const GREEN_LIT = rgb('#86b862');
const GREEN_DEEP = rgb('#1f4a2c');
const SPINE = rgb('#f3ecd2');
const PINK = rgb('#e8559a');
const PINK_LIT = rgb('#f8a6c8');
const PINK_DEEP = rgb('#b02a6e');
const HEART = rgb('#f6d470');
const HEART_SHADE = rgb('#c98a2e');
const CLAY = rgb('#b0603e');
const CLAY_LIT = rgb('#d98a62');
const CLAY_SHADE = rgb('#8a4428');

/** How many ribs go round the cactus. */
export const CACTUS_RIBS = 12;
/** How far apart the spine tufts are along a rib, and how long a spine is, in texels. */
export const CACTUS_TUFT_GAP = 12.5;
const SPINE_LENGTH = 4.9;
/** How far a flower reaches from its corner, in texels, and how many petals it has. */
export const CACTUS_FLOWER = 16;
export const CACTUS_PETALS = 9;

// The line from crown to foot, and two directions square to it to measure the way round by.
const R3 = Math.sqrt(3);
const AXIS: Vec = [1 / R3, 1 / R3, 1 / R3];
const E1: Vec = [1 / Math.SQRT2, -1 / Math.SQRT2, 0];
const E2: Vec = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)];

export interface CactusRib {
  /** Which rib, counted round the cactus. */
  rib: number;
  /** Where across its rib the point is: 0 in one groove, 0.5 on the ridge, 1 in the next groove. */
  across: number;
  /** How wide the rib is here, in texels. */
  wide: number;
  /** How far up the cactus the point is, in texels from its middle. */
  up: number;
  /** The way round the cactus, in radians. */
  way: number;
}

/** The rib at a point on the die: a function of the point in space, so it is one rib on both sides of an edge. */
export function cactusRibAt(P: Vec): CactusRib {
  const a = dot3(P, E1);
  const b = dot3(P, E2);
  const way = Math.atan2(b, a);
  // Turned half a rib, which lays a ridge down each edge that leaves a flower.
  const round = (way / (Math.PI * 2)) * CACTUS_RIBS + 0.5;
  const rib = Math.floor(round);
  return {
    rib: ((rib % CACTUS_RIBS) + CACTUS_RIBS) % CACTUS_RIBS,
    across: round - rib,
    wide: (Math.hypot(a, b) * Math.PI * 2) / CACTUS_RIBS,
    up: dot3(P, AXIS),
    way,
  };
}

/** How far a point is from the nearer flower's corner, in texels. */
export function cactusFlowerReach(P: Vec): number {
  return Math.min(Math.hypot(P[0] - HALF, P[1] - HALF, P[2] - HALF), Math.hypot(P[0] + HALF, P[1] + HALF, P[2] + HALF));
}

export function makeCactusPainter(kit: PaintKit): Painter {
  const radius = kit.STICKER_FRACTION * SIZE;
  const ring = { plate: CLAY_SHADE, band: CLAY, lit: CLAY_LIT, shade: CLAY_SHADE, width: 0.15 };
  return (x, y) => {
    const P = kit.sheetToCube(x, y);
    const F = kit.FACE_FRAMES[kit.cubeFace(P)];
    const r = cactusRibAt(P);

    // The rib: a ridge, lit a little to one side of its top, falling to a deep groove on each side.
    const bloom = fbm(kit.cubeNoise, P, [32, 16, 8], [1, 0.6, 0.35]);
    const swell = Math.sin(Math.PI * r.across);
    const light = 0.5 + 0.5 * Math.cos((r.across - 0.36) * Math.PI * 2);
    let px: Rgb = mix(GREEN, GREEN_DEEP, (1 - swell) * 0.9 + (1 - light) * 0.28 + Math.max(0, -bloom) * 0.25);
    px = mix(px, GREEN_LIT, Math.pow(light, 2.2) * 0.8 * swell + Math.max(0, bloom) * 0.22);
    const groove = Math.min(r.across, 1 - r.across) * r.wide;
    px = mix(px, GREEN_DEEP, smoothstep(1.7, 0.2, groove) * 0.85);

    // The spine tufts, along the ridge: staggered from one rib to the next.
    if (r.wide > 9) {
      const along = r.up / CACTUS_TUFT_GAP + (r.rib % 2) * 0.5;
      const dy = (along - Math.round(along)) * CACTUS_TUFT_GAP;
      const dx = (r.across - 0.5) * r.wide;
      const d = Math.hypot(dx, dy);
      if (d < SPINE_LENGTH + 1.5) {
        const sixth = Math.PI / 3;
        const turn = Math.atan2(dy, dx) + 0.26;
        const off = Math.abs(Math.sin(turn - Math.round(turn / sixth) * sixth)) * d;
        const tip = smoothstep(SPINE_LENGTH, SPINE_LENGTH * 0.55, d);
        // Each spine's shadow on the rib, then the spine, then the woolly dot they grow from.
        px = mix(px, GREEN_DEEP, smoothstep(1.5, 0.3, off) * smoothstep(SPINE_LENGTH + 1.2, SPINE_LENGTH - 1, d) * 0.6);
        px = mix(px, SPINE, smoothstep(0.75, 0.2, off) * tip);
        px = mix(px, GREEN_DEEP, smoothstep(2.9, 1.6, d) * 0.5);
        px = mix(px, SPINE, smoothstep(1.9, 1.1, d));
      }
    }

    // The flowers: nine petals round a pale heart, two rows, each petal light at its tip and deep at its root.
    const reach = cactusFlowerReach(P);
    if (reach < CACTUS_FLOWER + 3.5) {
      const petal = (row: number, size: number, turn: number): void => {
        const fan = Math.abs(Math.cos((r.way * CACTUS_PETALS) / 2 + turn));
        const edge = size * (0.66 + 0.34 * Math.pow(fan, 0.8));
        if (row === 0) px = mix(px, GREEN_DEEP, smoothstep(edge + 3, edge, reach) * 0.6);
        let pink = mix(PINK_DEEP, PINK, smoothstep(size * 0.25, size * 0.7, reach));
        pink = mix(pink, PINK_LIT, smoothstep(size * 0.55, edge, reach) * (0.35 + 0.6 * fan));
        pink = mix(pink, PINK_DEEP, smoothstep(0.3, 0.02, fan) * 0.7 + smoothstep(edge - 1.2, edge, reach) * 0.25);
        px = mix(px, pink, smoothstep(edge + 0.5, edge - 0.5, reach));
      };
      petal(0, CACTUS_FLOWER, 0);
      petal(1, CACTUS_FLOWER * 0.66, Math.PI / 2);
      const heart = CACTUS_FLOWER * 0.3;
      px = mix(px, PINK_DEEP, smoothstep(heart + 1.6, heart, reach) * 0.6);
      const seeds = kit.cubeNoise([P[0] * 4 + 2, P[1] * 4 + 6, P[2] * 4 + 3], 4);
      px = mix(px, mix(HEART, HEART_SHADE, smoothstep(0.5, 0.8, seeds) * 0.8 + smoothstep(heart * 0.5, heart, reach) * 0.35), smoothstep(heart + 0.5, heart - 0.5, reach));
    }
    return ringed(px, dot3(P, F.u), dot3(P, F.v), radius, ring);
  };
}

/**
 * The shelf card: the cactus in its clay pot. A round green barrel
 * with five ribs and their spines, the pink flower on its crown, on
 * the pale sand of a desert noon.
 */
export function cactusCard(shell: Painter): Painter {
  return cardWith(shell, (x, y, under) => {
    let px = mix(SPINE, HEART, smoothstep(-20, 22, y) * 0.35);
    // The pot: a rim and a tapering bowl, lit from the left, with the cactus's shadow on the sand behind.
    px = mix(px, HEART_SHADE, cover(oval(x - 2, y - 2, 13.5, 13.5), 2) * 0.3);
    const bowl = Math.max(Math.abs(x) - (9.2 - (y - 9) * 0.32), 9 - y, y - 18.5);
    const rim = Math.max(Math.abs(x) - 10.6, Math.abs(y - 8.6) - 1.9);
    const clay = mix(CLAY_LIT, CLAY_SHADE, smoothstep(-9, 9, x) * 0.9 + smoothstep(0.5, 2, y - 10.4) * smoothstep(13, 10.5, y) * 0.35);
    px = mix(px, clay, Math.max(cover(bowl), cover(rim)));
    // The barrel: ribs that crowd toward its sides, as they do on a ball.
    const body = oval(x, y + 3.2, 11.6, 10.8);
    const round = Math.asin(Math.max(-1, Math.min(1, x / 11.8))) / Math.PI * 5 + 0.5;
    const across = round - Math.floor(round);
    const swell = Math.sin(Math.PI * across);
    let green = mix(GREEN, GREEN_DEEP, (1 - swell) * 0.85 + smoothstep(-2, 11, x) * 0.3);
    green = mix(green, GREEN_LIT, Math.pow(0.5 + 0.5 * Math.cos((across - 0.36) * Math.PI * 2), 2.2) * 0.8 * swell * smoothstep(9, -6, x));
    green = mix(green, GREEN_DEEP, smoothstep(-1.8, 0, body) * 0.6);
    const tuft = Math.hypot((across - 0.5) * 4.2, ((y + 60) % 5.6) - 2.8);
    green = mix(green, SPINE, smoothstep(1.25, 0.6, tuft) * smoothstep(-1.5, -3.5, body));
    px = mix(px, green, cover(body) * (1 - cover(rim)));
    // The flower on the crown.
    const fx = x - 1.2;
    const fy = y + 14.2;
    const fan = Math.abs(Math.cos(Math.atan2(fy, fx) * 3.5));
    const petal = Math.hypot(fx, fy) - 5.6 * (0.68 + 0.32 * fan);
    px = mix(px, GREEN_DEEP, cover(petal - 1.2, 1) * 0.5 * cover(body));
    px = mix(px, mix(mix(PINK, PINK_LIT, fan * smoothstep(1.5, 5, Math.hypot(fx, fy))), PINK_DEEP, smoothstep(0.35, 0.05, fan) * 0.6), cover(petal));
    px = mix(px, mix(HEART, HEART_SHADE, smoothstep(0.6, 1.8, Math.hypot(fx - 0.3, fy - 0.3)) * 0.6), cover(Math.hypot(fx, fy) - 1.8));
    return mix(under, px, inRoundel(x, y));
  });
}
