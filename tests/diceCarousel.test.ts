import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { DiceCarousel, LEAN_FORE, LEAN_SIDE } from '../src/dice/diceCarousel';
import { LEAN_FORE as BUTTERFLY_FORE, LEAN_SIDE as BUTTERFLY_SIDE } from '../src/dice/diceButterfly';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { dieFacePixels, FACE_FRAMES, patternPixels, STICKER_FRACTION } from '../src/dice/patterns';
import {
  CAROUSEL_BULB,
  CAROUSEL_BULB_GAP,
  CAROUSEL_BULBS,
  CAROUSEL_GORES,
  CAROUSEL_HEAD,
  CAROUSEL_MIRROR_LONG,
  CAROUSEL_MIRROR_WIDE,
  CAROUSEL_RING,
  carouselBulbAt,
  carouselCorner,
  carouselEdge,
  carouselHorseCover,
  carouselMirror,
  carouselSeat,
  paintCarouselCard,
} from '../src/dice/paintCarousel';
import {
  CAROUSEL_CHASE,
  CAROUSEL_DARK,
  CAROUSEL_FLARE,
  CAROUSEL_GAIN,
  CAROUSEL_HALO,
  CAROUSEL_LIT_HEX,
  CAROUSEL_ROLL,
  CAROUSEL_TICK,
  CAROUSEL_TURNS,
  carouselChaseAt,
  carouselFlareAt,
  carouselGlowAt,
  carouselGlowTexture,
  carouselLanded,
  carouselRolling,
  carouselSeed,
  carouselTurn,
  carouselTwinkleAt,
  glowingCarouselMaterials,
} from '../src/dice/carouselGlow';
import { DIE_BLURBS } from '../src/game/itemBlurbs';
import { TUNING } from '../src/game/tuning';

/*
  The Carousel dice: the level 20 Free die of the season "Big Top &
  Boardwalk" (docs/seasons-3-to-8.md), built 13 Dec 2026. One file per
  die, so two dice built side by side never edit the same test file.

  A carousel seen from over its canopy: mulberry cloth in gores, a ring
  of sixteen light bulbs round every color, a white horse's head with a
  gold mane in each corner of every side, a mirror panel folded over
  the middle of every edge (paintCarousel.ts); the bulbs chase while a
  die rolls and all light at once where it lands (carouselGlow.ts); a
  string of lit bulbs hangs in the air behind a rolling die and a ring
  of them opens where one lands (diceCarousel.ts).
*/

const ID = 'carousel';
const BODY = '#5a3a5a';
const T = TUNING.carousel;
const H = 32;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

let clock = 100;
function run(fx: DieEffect | null, dice: DieSample[], seconds: number): void {
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    if (fx) fx.update(FRAME, clock, dice, 1000);
    clock += FRAME;
    CAROUSEL_TICK(clock);
  }
}

/** Nothing rolling, nothing landing, the chase at idle. */
function calm(): void {
  CAROUSEL_FLARE.value = 0;
  run(null, [], T.calmSeconds + 0.2);
}

/** Drop die `i` from a height onto (x, z), one frame at a time. */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number, i = 0): void {
  const d = dice[i];
  d.x = x;
  d.z = z;
  d.moving = true;
  for (let y = 2.5; y > HALF; y -= 0.15) {
    d.y = y;
    d.vy = -8;
    fx.update(FRAME, clock, dice, 1000);
    clock += FRAME;
  }
  d.y = HALF;
  d.vy = 0;
  fx.update(FRAME, clock, dice, 1000);
  clock += FRAME;
}

/** Move die `i` in a straight line, at height `d.y`, for `seconds`. */
function rollAlong(fx: DieEffect, dice: DieSample[], i: number, vx: number, vz: number, seconds: number): void {
  const d = dice[i];
  d.moving = true;
  d.vx = vx;
  d.vz = vz;
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    d.x += vx * FRAME;
    d.z += vz * FRAME;
    fx.update(FRAME, clock, dice, 1000);
    clock += FRAME;
  }
}

interface PoolView {
  capacity: number;
  life: Float32Array;
  kind: Uint8Array;
  pos: Float32Array;
  vel: Float32Array;
  color: Float32Array;
  glow: Float32Array;
  s0: Float32Array;
  spawn: (...a: number[]) => void;
}
interface Bulb { x: number; y: number; z: number; vx: number; vy: number; vz: number; kind: number; size: number }

/** Live sprites, read straight out of the pool. */
function live(pool: ParticlePool): Bulb[] {
  const p = pool as unknown as PoolView;
  const out: Bulb[] = [];
  for (let i = 0; i < p.capacity; i++) {
    if (p.life[i] < 0) continue;
    out.push({
      x: p.pos[i * 3], y: p.pos[i * 3 + 1], z: p.pos[i * 3 + 2],
      vx: p.vel[i * 3], vy: p.vel[i * 3 + 1], vz: p.vel[i * 3 + 2],
      kind: p.kind[i], size: p.s0[i],
    });
  }
  return out;
}

/** Every spawn the effect asks for from here on, as its twelve numbers. */
function watch(fx: DiceCarousel): number[][] {
  const view = fx.pool as unknown as PoolView;
  const spawn = view.spawn.bind(fx.pool);
  const born: number[][] = [];
  view.spawn = (...a: number[]) => { born.push(a); spawn(...a); };
  return born;
}

/** Anything sitting over the face on top of a die at rest at (x, z). */
function overTheTop(points: Bulb[], x = 0, z = 0): number {
  return points.filter((p) => Math.hypot(p.x - x, p.z - z) < HALF * 0.9 && p.y > HALF + 0.02).length;
}

/** Anything in the camera's line to the top face of a die at rest at (x, z), however the camera leans. */
function inTheLine(points: Bulb[], x = 0, z = 0): number {
  return points.filter((p) => {
    const over = p.y - HALF * 2;
    if (over <= 0) return false;
    const across = Math.max(0, Math.abs(p.x - x) - over * LEAN_SIDE);
    const along = p.z - z > 0 ? Math.max(0, p.z - z - over * LEAN_FORE) : -(p.z - z);
    return Math.hypot(across, along) < HALF;
  }).length;
}

const toLab = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.9505;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.089;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
};
const labOf = (r: number, g: number, b: number) =>
  toLab(`#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`);
const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const nearestFace = (rgb: number[]) => {
  let best = { d: Infinity, label: '' };
  for (const face of PRISONER_COLORS) {
    const d = apart(labOf(rgb[0], rgb[1], rgb[2]), toLab(face.hex));
    if (d < best.d) best = { d, label: face.label };
  }
  return best;
};

/** What a painted texel is. */
const isGold = (r: number, g: number, b: number) => r > 120 && r > b + 55 && g > b + 25;
const isWhite = (r: number, g: number, b: number) => r > 205 && g > 195 && b > 175 && r - b < 45;
const isGlass = (r: number, g: number, b: number) => b > r + 12 && b > 150;
const isMulberry = (r: number, g: number, b: number) => r < 150 && g < r - 12 && b > g + 8;
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const SIDES = [0, 1, 2, 3, 4, 5].map((f) => dieFacePixels(ID as never, BODY, BODY, f));
/** The point on the cube at (u, v) of a side, in the game's own frame for that side. */
const onSide = (f: number, u: number, v: number) => [0, 1, 2].map((k) => FACE_FRAMES[f].n[k] * H + FACE_FRAMES[f].u[k] * u + FACE_FRAMES[f].v[k] * v);
/** The painted texel of side `f` at (u, v) from its middle. */
function texel(f: number, u: number, v: number): [number, number, number] {
  const x = Math.max(0, Math.min(63, Math.floor(u + H)));
  const y = Math.max(0, Math.min(63, Math.floor(v + H)));
  const i = (y * 64 + x) * 3;
  return [SIDES[f][i], SIDES[f][i + 1], SIDES[f][i + 2]];
}

/** The twelve edges of the die: a point on each, the way along it, and the way in from it on each of its two sides. */
const EDGES: { at: number[]; run: number[]; in1: number[]; in2: number[] }[] = [];
for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
  for (const sa of [-1, 1]) {
    for (const sb of [-1, 1]) {
      const at = [0, 0, 0];
      at[a] = sa * H;
      at[b] = sb * H;
      const along = [0, 0, 0];
      along[c] = 1;
      const in1 = [0, 0, 0];
      in1[a] = -sa;
      const in2 = [0, 0, 0];
      in2[b] = -sb;
      EDGES.push({ at, run: along, in1, in2 });
    }
  }
}

suite('carousel dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.name, 'Carousel', 'not the name in the plan');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assertEqual(skin.pattern, ID, 'the wrong pattern');
    assertEqual(skin.body, BODY, 'not the painted mulberry of the plan');
    assert(skin.pass === true, 'not a pass die');
    assertEqual(skin.price, undefined, 'for sale');
    assert(PASS_SKINS.includes(skin), 'not listed with the pass dice');
    assert(!STORE_SKINS.includes(skin) && !LADDER_SKINS.includes(skin), 'on the shelf or the ladder');
    assertEqual(DIE_BLURBS[ID], 'Carousel lights that chase as it rolls.', 'not the blurb in the plan');
    // A shell as deep as the plan asks: mulberry, well clear of the Purple face, and not a pale die.
    const lab = toLab(BODY);
    assert(lab[0] < 40, 'the shell is pale: a near-white shell was sent back as washed out');
    for (const face of PRISONER_COLORS) assert(apart(lab, toLab(face.hex)) > 28, `the shell swallows the ${face.label} face`);
  });

  test('no color its painter or its light mixes could be mistaken for a face', () => {
    /*
      screen.test.ts reads every hex between COLOR_PAINTERS and COLOR_IDS
      in patterns.ts. This painter lives in its own file, which that scan
      never opens, so the same rule is held here, and harder: gold and
      warm white sit beside Yellow and Orange stickers, so every color
      keeps over 35 from all six.
    */
    const hexes = [
      ...new Set([
        ...(readFileSync('src/dice/paintCarousel.ts', 'utf8').match(/#[0-9a-f]{6}/g) ?? []),
        ...(readFileSync('src/dice/carouselGlow.ts', 'utf8').match(/#[0-9a-f]{6}/g) ?? []),
      ]),
    ];
    assert(hexes.length >= 16, `only ${hexes.length} colors found: the scan is broken`);
    assert(hexes.includes(CAROUSEL_LIT_HEX), 'the color of a lit bulb is not among them');
    let tightest = Infinity;
    for (const hex of hexes) {
      for (const face of PRISONER_COLORS) {
        const d = apart(toLab(hex), toLab(face.hex));
        tightest = Math.min(tightest, d);
        assert(d > 35, `${hex} is only ΔLab ${d.toFixed(1)} from the ${face.label} face`);
      }
    }
    // The shader is handed the lit color as light, worked out from that same hex.
    const glow = readFileSync('src/dice/carouselGlow.ts', 'utf8');
    assert(/const LIT = linear\(\[0xff, 0xf4, 0xd2\]\);/.test(glow) && CAROUSEL_LIT_HEX === '#fff4d2', 'the lit color the shader uses is not the one measured here');
    note(`carousel dice: ${hexes.length} painted colors, the tightest ΔLab ${tightest.toFixed(1)} from a face`);
  });

  test('every texel it paints, mixed or not, keeps off all six faces', () => {
    let tightest = { d: Infinity, label: '' };
    for (const px of SIDES) {
      for (let i = 0; i < px.length; i += 3) {
        const near = nearestFace([px[i], px[i + 1], px[i + 2]]);
        if (near.d < tightest.d) tightest = near;
      }
    }
    assert(tightest.d > 30, `a texel of the shell comes within ΔLab ${tightest.d.toFixed(1)} of the ${tightest.label} face`);
    note(`carousel dice: the nearest painted texel to a face is ΔLab ${tightest.d.toFixed(1)} from ${tightest.label}`);
  });

  test('a bulb in the air is a gold disc with a warm white heart, and neither is ever near a face', () => {
    const pool = new ParticlePool(4);
    const view = pool as unknown as PoolView;
    pool.spawn(Kind.BulbGlow, 0, 1, 0, 0, 0, 0, 1, 0.2, 0.2, 0, 0);
    pool.spawn(Kind.BulbHeart, 0, 1, 0, 0, 0, 0, 1, 0.1, 0.1, 0, 0);
    let tightest = Infinity;
    for (let step = 0; step < 19; step++) {
      pool.update(0.05, step * 0.137);
      for (let slot = 0; slot < 2; slot++) {
        if (view.color[slot * 4 + 3] < 0.15) continue;
        const rgb = [view.color[slot * 4], view.color[slot * 4 + 1], view.color[slot * 4 + 2]].map((v) => v * 255);
        const near = nearestFace(rgb);
        tightest = Math.min(tightest, near.d);
        assert(near.d > 28, `a bulb in the air is only ΔLab ${near.d.toFixed(1)} from the ${near.label} face`);
        if (slot === 0) assert(isGold(rgb[0], rgb[1], rgb[2]), 'the body of a bulb is not gold');
        else assert(rgb[0] > 240 && rgb[1] > 235 && rgb[2] > 205, 'the heart of a bulb is not warm white');
      }
      // The heart twinkles and is never off while it lives.
      if (step < 10) assert(view.color[7] > 0.25, 'the heart of a bulb goes out as it twinkles');
    }
    // The disc covers, so it shows on a pale floor; the heart is part light, so it shows on a dark one.
    assert(view.glow[0] < 0.15, 'the gold disc glows: on a pale floor it would wash out');
    assert(view.glow[1] >= 0.25 && view.glow[1] <= 0.6, 'the heart is not half light');
    pool.dispose();
    note(`carousel dice: a bulb in the air keeps ΔLab ${tightest.toFixed(1)} from the nearest face`);
  });

  test('the shelf card has a white carousel horse on a gold pole in the middle, the right way up', () => {
    const skin = skinById(ID);
    const shell = patternPixels(skin.pattern as never, skin.body, skin.body);
    const card = shell.slice();
    paintCarouselCard(card);
    const at = (x: number, y: number) => {
      const i = ((32 + y) * 64 + 32 + x) * 3;
      return [card[i], card[i + 1], card[i + 2]] as [number, number, number];
    };
    // Before the card painter, the middle was the bare dark hub: a ring of lights round nothing.
    assert(luma(shell[(32 * 64 + 32) * 3], shell[(32 * 64 + 32) * 3 + 1], shell[(32 * 64 + 32) * 3 + 2]) < 60, 'the hub under the sticker is not plain and dark');
    let white = 0;
    let gold = 0;
    let top = 0;
    let bottom = 0;
    for (let y = -20; y < 20; y++) {
      for (let x = -20; x < 20; x++) {
        if (Math.hypot(x, y) > 19) continue;
        const px = at(x, y);
        if (isWhite(...px)) {
          white++;
          if (y < -3) top++;
          if (y > 3) bottom++;
        }
        if (isGold(...px)) gold++;
      }
    }
    assert(white > 170, `only ${white} texels of white horse on the card`);
    assert(gold > 50, `only ${gold} texels of gold on the card: no pole, mane or tail`);
    // Row 0 is the TOP of a picture. The body is in the middle; the head is high on the right and the legs are below.
    assert(isWhite(...at(13, -11)) || isWhite(...at(14, -10)) || isWhite(...at(12, -10)), 'no head high on the right: the horse is upside down or missing');
    assert(!isWhite(...at(13, 11)) && !isWhite(...at(-13, -11)), 'a head where there should be none');
    // The pole runs from the top of the roundel to the bottom, behind the horse.
    assert(isGold(...at(-1, -16)) && isGold(...at(-1, 15)), 'no gold pole above and below the horse');
    assert(top > 20 && bottom > 20, 'the horse is not standing across the middle of the card');
    // The card painter touches the roundel only.
    for (const [x, y] of [[-30, -30], [29, 29], [-30, 29], [29, -30], [0, -28], [27, 0]]) {
      const i = ((32 + y) * 64 + 32 + x) * 3;
      assert(card[i] === shell[i] && card[i + 1] === shell[i + 1], 'the card painter painted outside the middle of the card');
    }
  });
});

suite('carousel dice · the carousel on the shell', () => {
  test('a ring of sixteen bulbs round every color, hard against it and clear of it', () => {
    assertEqual(CAROUSEL_BULBS, 16, 'not sixteen bulbs to a ring');
    assertEqual(CAROUSEL_BULBS % 4, 0, 'the ring is not the same from all four sides of the die');
    const sticker = STICKER_FRACTION * 64;
    assert(CAROUSEL_RING - CAROUSEL_BULB >= sticker, 'a bulb lies under the sticker');
    assert(CAROUSEL_RING + CAROUSEL_BULB < sticker + 6, 'the ring is not against the color');
    assert(CAROUSEL_BULB * 2 >= 5, 'a bulb is under five texels across: a speck on a phone');
    assert(CAROUSEL_BULB_GAP - CAROUSEL_BULB * 2 > 3, 'the bulbs run together into a band');
    for (let f = 0; f < 6; f++) {
      const seen = new Set<number>();
      for (let k = 0; k < CAROUSEL_BULBS; k++) {
        const way = ((k + 0.5) / CAROUSEL_BULBS) * Math.PI * 2;
        // In the frame the painter uses for this side.
        let found: number[] | null = null;
        for (let v = -31.5; v < 32 && !found; v++) {
          for (let u = -31.5; u < 32; u++) {
            const P = onSide(f, u, v);
            const seat = carouselSeat(P);
            if (Math.hypot(seat.a - Math.cos(way) * CAROUSEL_RING, seat.b - Math.sin(way) * CAROUSEL_RING) < 0.71) {
              found = [u, v];
              const bulb = carouselBulbAt(P);
              assert(bulb.off < 0.72, 'the painter and the bulb finder disagree about where a bulb is');
              assertEqual(bulb.side, seat.side, 'a bulb is on the wrong side');
              seen.add(bulb.k);
              break;
            }
          }
        }
        if (!found) throw new Error(`side ${f}: bulb ${k} is not on the side`);
        // Bright warm glass at its heart, and dark between it and the next.
        const px = texel(f, found[0], found[1]);
        assert(px[0] > 235 && px[1] > 225 && px[2] > 180 && px[2] < 240, `side ${f}: bulb ${k} has no bright warm heart (${px})`);
        const between = (k / CAROUSEL_BULBS) * Math.PI * 2;
        const [gu, gv] = cornerless(f, Math.cos(between) * CAROUSEL_RING, Math.sin(between) * CAROUSEL_RING);
        assert(luma(...texel(f, gu, gv)) < 70, `side ${f}: no dark between bulb ${k} and the one before it`);
      }
      assertEqual(seen.size, CAROUSEL_BULBS, `side ${f}: the ring names a bulb twice`);
      // Hard against the sticker it is dark all the way round, so the edge of the color reads whatever it is.
      for (let k = 0; k < 90; k++) {
        const way = (k / 90) * Math.PI * 2;
        const rim = texel(f, Math.cos(way) * sticker * 1.005, Math.sin(way) * sticker * 1.005);
        assert(luma(...rim) < 150, `side ${f}: something bright lies against the edge of the sticker`);
      }
      // Under the sticker: nothing. The design is round the color, not under it.
      let lo = 255;
      let hi = 0;
      for (let v = -13; v < 13; v++) for (let u = -13; u < 13; u++) {
        const l = luma(...texel(f, u, v));
        lo = Math.min(lo, l);
        hi = Math.max(hi, l);
      }
      assert(hi - lo < 12 && hi < 70, `side ${f}: something is painted under the sticker`);
    }
  });

  test('a white horse with a gold mane in every corner of every side, big enough to see, and the same from all four sides', () => {
    assert(CAROUSEL_HEAD >= 19, 'a horse is under three tenths of a side: a white blob on a phone');
    for (let f = 0; f < 6; f++) {
      const whites = [0, 0, 0, 0];
      const golds = [0, 0, 0, 0];
      for (let v = -31.5; v < 32; v++) {
        for (let u = -31.5; u < 32; u++) {
          if (Math.hypot(u, v) < CAROUSEL_RING + CAROUSEL_BULB + 1.5) continue;
          // Not the mirrors on the edges, nor the stud on the corner.
          if (Math.min(Math.abs(u), Math.abs(v)) < CAROUSEL_MIRROR_LONG + 1.5) continue;
          if (Math.abs(u) > 28.5 && Math.abs(v) > 28.5) continue;
          const corner = (u > 0 ? 1 : 0) + (v > 0 ? 2 : 0);
          const px = texel(f, u, v);
          if (isWhite(...px)) whites[corner]++;
          if (isGold(...px)) golds[corner]++;
        }
      }
      for (let c = 0; c < 4; c++) {
        assert(whites[c] >= 80, `side ${f}, corner ${c}: only ${whites[c]} texels of white horse`);
        assert(golds[c] >= 12, `side ${f}, corner ${c}: only ${golds[c]} texels of gold mane`);
      }
      assert(Math.max(...whites) - Math.min(...whites) <= 6, `side ${f}: its four horses are not the same horse (${whites})`);
    }
    // The same picture four times round: a quarter turn of a side's frame changes nothing.
    for (let k = 0; k < 400; k++) {
      const a = ((k * 37) % 64) - 31.5;
      const b = ((k * 53) % 64) - 31.5;
      const cover = carouselHorseCover(a, b);
      assert(Math.abs(cover - carouselHorseCover(b, -a)) < 1e-9, 'a horse changes when its side is turned a quarter turn');
      assert(Math.abs(cover - carouselHorseCover(-a, -b)) < 1e-9, 'a horse changes when its side is turned half way round');
    }
    const [ca, cb] = carouselCorner(-20, -25);
    assert(ca >= 0 && cb >= 0 && Math.abs(Math.hypot(ca, cb) - Math.hypot(20, 25)) < 1e-9, 'a point is not turned into the corner it belongs to');
  });

  test('a horse is a horse: ears on top, a long face to a muzzle, a throat under the jaw, an eye, a mane behind', () => {
    // In the corner where both are positive, the head's own square runs right from 12 and down from 31: the face
    // lies along one edge of the side and the neck comes down the next, with the ring of bulbs in the crook.
    const at = (x: number, y: number) => carouselHorseCover(12 + x, 31 - y);
    assert(at(11.8, 1.3) > 0.5 && at(14.3, 1.4) > 0.5, 'no two ears on top');
    assert(at(13.1, 0.9) < 0.5, 'the ears are one lump');
    assert(at(3.6, 4.6) > 0.9 && at(6, 5.2) > 0.9, 'no muzzle at the end of a long face');
    assert(at(11.45, 10.95) < 0.15 && at(7, 9.8) < 0.1, 'no throat under the jaw: the head is a lump on a post');
    assert(at(14, 13) > 0.9 && at(10, 7) > 0.9, 'no neck, or no cheek');
    assert(at(17.6, 8) > 0.5 && at(17.3, 13) > 0.5, 'no mane down the back of the neck');
    assert(at(4, 12) < 0.05 && at(0.8, 1) < 0.05 && at(19.7, 0.1) < 0.05, 'the horse fills its square: it has no shape');
    // Painted so, on a side: white at the cheek, gold at the mane, a dark eye, the gold noseband.
    for (let f = 0; f < 6; f++) {
      let eyes = 0;
      let bands = 0;
      for (let v = -31.5; v < 32; v++) {
        for (let u = -31.5; u < 32; u++) {
          const seat = carouselSeat(onSide(f, u, v));
          const [ca, cb] = carouselCorner(seat.a, seat.b);
          const x = ca - 12;
          const y = 31 - cb;
          const px = texel(f, u, v);
          if (Math.hypot(x - 11.0, y - 5.6) < 0.7 && luma(...px) < 130) eyes++;
          if (Math.hypot(x - 6.1, y - 5.6) < 1.6 && isGold(...px)) bands++;
          if (Math.hypot(x - 9.4, y - 7.2) < 0.8) assert(isWhite(...px), `side ${f}: a horse's cheek is not white (${px})`);
          if (Math.hypot(x - 17.5, y - 8.2) < 0.6) assert(isGold(...px), `side ${f}: a horse's mane is not gold (${px})`);
        }
      }
      assert(eyes >= 4, `side ${f}: ${eyes} dark eyes for four horses`);
      assert(bands >= 4, `side ${f}: ${bands} texels of gold noseband for four horses`);
    }
  });

  test('a mirror panel is folded over the middle of all twelve edges: one glass, the same from both sides', () => {
    let checked = 0;
    for (const e of EDGES) {
      for (let t = -31.6; t < 32; t += 0.41) {
        const P1 = e.at.map((v, k) => v + e.run[k] * t + e.in1[k] * 0.004);
        const P2 = e.at.map((v, k) => v + e.run[k] * t + e.in2[k] * 0.004);
        const a = carouselEdge(P1);
        const b = carouselEdge(P2);
        assert(Math.abs(a.along - b.along) < 1e-9 && Math.abs(a.along - t) < 1e-9, 'the two sides of an edge disagree about how far along it a point is');
        assert(Math.abs(carouselMirror(a) - carouselMirror(b)) < 0.01, 'a mirror is not the same glass on both sides of its edge');
        // The glint is measured from the edge with a sign, so it crosses the edge instead of bouncing off it.
        assert(a.gap * b.gap <= 0, 'both sides of an edge count the same way from it');
        checked++;
      }
      // Glass at the middle of the edge on both sides, a gold frame round it, cloth past its ends.
      const mid1 = e.at.map((v, k) => v + e.in1[k] * 1.5);
      assert(carouselMirror(carouselEdge(mid1)) > 1.7, 'no glass at the middle of an edge');
      const end = e.at.map((v, k) => v + e.run[k] * (CAROUSEL_MIRROR_LONG + 3) + e.in1[k] * 1.5);
      assert(carouselMirror(carouselEdge(end)) < 0, 'the glass runs the whole length of an edge');
    }
    assert(checked > 1800, 'the edges were not walked');
    assert(CAROUSEL_MIRROR_LONG * 2 >= 20 && CAROUSEL_MIRROR_WIDE * 2 >= 8, 'a mirror is too small to see on a phone');
    // Painted so: silver glass at the middle of each edge of each side, gold round it.
    for (let f = 0; f < 6; f++) {
      for (const [u, v] of [[0, 30.5], [0, -30.5], [30.5, 0], [-30.5, 0]]) {
        assert(isGlass(...texel(f, u, v)) || luma(...texel(f, u, v)) > 225, `side ${f}: no glass at the middle of an edge (${texel(f, u, v)})`);
      }
      let gold = 0;
      for (let u = -14; u < 14; u++) for (let v = 26; v < 32; v++) if (isGold(...texel(f, u + 0.5, v + 0.5))) gold++;
      assert(gold >= 14, `side ${f}: only ${gold} texels of gold frame round a mirror`);
    }
  });

  test('the canopy is deep mulberry in gores, lighter down the middle of one and darker in the next, and it meets itself at every edge', () => {
    assertEqual(CAROUSEL_GORES % 4, 0, 'the gores do not meet themselves at the edges of the die');
    for (let f = 0; f < 6; f++) {
      let lit = 0;
      let dark = 0;
      let nLit = 0;
      let nDark = 0;
      let cloth = 0;
      for (let v = -31.5; v < 32; v++) {
        for (let u = -31.5; u < 32; u++) {
          const px = texel(f, u, v);
          if (!isMulberry(...px)) continue;
          cloth++;
          const seat = carouselSeat(onSide(f, u, v));
          if (Math.hypot(seat.a, seat.b) < CAROUSEL_RING + CAROUSEL_BULB + 3) continue;
          const gore = Math.cos(Math.atan2(seat.b, seat.a) * CAROUSEL_GORES);
          if (gore > 0.8) { lit += luma(...px); nLit++; }
          if (gore < -0.8) { dark += luma(...px); nDark++; }
        }
      }
      // A side is 4,096 texels and a sticker hides 1,400 of them: of what shows, a good half is still cloth.
      assert(cloth > 900, `side ${f}: only ${cloth} texels of mulberry cloth: the shell has lost its color`);
      assert(nLit > 20 && nDark > 20, `side ${f}: no gores to measure`);
      assert(lit / nLit - dark / nDark > 14, `side ${f}: the canopy is flat (${(lit / nLit - dark / nDark).toFixed(1)} levels between gores)`);
    }
    // Along every edge, the gore is the same on both sides.
    for (const e of EDGES) {
      for (let t = -31; t < 32; t += 1.7) {
        const s1 = carouselSeat(e.at.map((v, k) => v + e.run[k] * t + e.in1[k] * 0.004));
        const s2 = carouselSeat(e.at.map((v, k) => v + e.run[k] * t + e.in2[k] * 0.004));
        const g1 = Math.cos(Math.atan2(s1.b, s1.a) * CAROUSEL_GORES);
        const g2 = Math.cos(Math.atan2(s2.b, s2.a) * CAROUSEL_GORES);
        assert(Math.abs(g1 - g2) < 0.01, 'a gore breaks at an edge');
      }
    }
  });

  test('all six sides run the same way round, seen from outside', () => {
    // On every side, a quarter turn from a to b is counter-clockwise seen from outside: a x b points out of the die.
    for (let f = 0; f < 6; f++) {
      const n = FACE_FRAMES[f].n;
      const at = (u: number, v: number) => carouselSeat(onSide(f, u, v));
      const o = at(0.5, 0.5);
      const du = at(1.5, 0.5);
      const dv = at(0.5, 1.5);
      // The side's own u and v, as steps in (a, b).
      const ua = [du.a - o.a, du.b - o.b];
      const va = [dv.a - o.a, dv.b - o.b];
      const frameTurn = ua[0] * va[1] - ua[1] * va[0];
      // u x v of the game's own frame points out (+1) or in (-1).
      const U = FACE_FRAMES[f].u;
      const V = FACE_FRAMES[f].v;
      const out = (U[1] * V[2] - U[2] * V[1]) * n[0] + (U[2] * V[0] - U[0] * V[2]) * n[1] + (U[0] * V[1] - U[1] * V[0]) * n[2];
      assertEqual(Math.sign(frameTurn * out), 1, `side ${f} is a mirror image of the others: its horses run the other way`);
    }
  });
});

/** (u, v) of side `f` for a point (a, b) of the painter's frame for that side. */
function cornerless(f: number, a: number, b: number): [number, number] {
  let best: [number, number] = [0, 0];
  let near = Infinity;
  for (const [su, sv, swap] of [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1]]) {
    const u = swap ? b * su : a * su;
    const v = swap ? a * sv : b * sv;
    const seat = carouselSeat(onSide(f, u, v));
    const d = Math.hypot(seat.a - a, seat.b - b);
    if (d < near) {
      near = d;
      best = [u, v];
    }
  }
  if (near > 1e-6) throw new Error('no such point on the side');
  return best;
}

suite('carousel dice · the light on the shell', () => {
  test('the chase: one bulb in four lit, the light running clockwise round the ring, coming up and dying away', () => {
    assertEqual(CAROUSEL_TURNS, 4, 'not four turns');
    assertEqual(CAROUSEL_BULBS % CAROUSEL_TURNS, 0, 'the chase does not join up round the ring');
    const turns = new Set<number>();
    for (let k = 0; k < CAROUSEL_BULBS; k++) {
      turns.add(carouselTurn(k));
      assertEqual(carouselTurn(k), carouselTurn(k + CAROUSEL_TURNS), 'the turns do not repeat every four bulbs');
    }
    assertEqual(turns.size, 4, 'not four different turns');
    // At every moment at least one turn is well lit and at least one is dark: a chase, not a blink.
    let most = 0;
    for (let c = 0; c < 1; c += 0.004) {
      const lit = [0, 1, 2, 3].map((k) => carouselChaseAt(c, carouselTurn(k)));
      assert(Math.max(...lit) > 0.85, `at ${c.toFixed(3)} of a cycle no bulb is lit: the ring blinks`);
      assert(Math.min(...lit) < 0.01, `at ${c.toFixed(3)} of a cycle every bulb is lit: nothing runs`);
      most = Math.max(most, lit.filter((v) => v > 0.5).length);
      for (const v of lit) assert(v >= 0 && v <= 1, 'a bulb is lit past full');
    }
    assert(most <= 2, 'more than half the ring is lit at once');
    // A bulb comes up over several frames at a rolling die's pace: the light runs, it does not snap.
    assert((T.chaseRise / T.rollCycles) >= 2 * FRAME, 'a bulb snaps on in under two frames');
    assert((T.chaseFall / T.rollCycles) >= 4 * FRAME, 'a bulb snaps off');
    // The light goes clockwise: the bulb lit next is the one BEFORE this one counting counter-clockwise.
    const peak = (k: number) => {
      let best = 0;
      let at = 0;
      for (let c = 0; c < 1; c += 0.002) {
        const v = carouselChaseAt(c, carouselTurn(k)) * (c < 0.5 + carouselTurn(k) % 1 ? 1 : 1);
        if (v > best + 1e-9) { best = v; at = c; }
      }
      return at;
    };
    const step = (((peak(2) - peak(3)) % 1) + 1) % 1;
    assert(Math.abs(step - 1 / CAROUSEL_TURNS) < 0.02, `bulb 2 does not light a quarter of a cycle after bulb 3 (${step.toFixed(3)})`);
    // No strobe: a bulb is lit at most a few times a second, and the ring of four turns over well under ten times.
    assert(T.rollCycles <= 3, 'a bulb flashes more than three times a second');
    assert(T.idleCycles <= 0.5 && T.idleGain <= 0.7, 'the lights of a die at rest are as busy as a rolling one');
  });

  test('the twinkle never goes out, and every bulb twinkles to its own time', () => {
    let lo = 1;
    let hi = 0;
    for (let s = 0; s < 3; s += 0.01) {
      const v = carouselTwinkleAt(s, 0.3);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    assert(lo >= 0.55, `a twinkling bulb dips to ${lo.toFixed(2)}: that is a blink`);
    assert(hi > 0.99 && hi <= 1, 'a twinkling bulb never reaches full');
    assert(T.twinkleRate / (Math.PI * 2) <= 3, 'the twinkle is faster than three a second');
    const seeds = new Set<number>();
    for (let side = 0; side < 6; side++) for (let k = 0; k < CAROUSEL_BULBS; k++) {
      const seed = carouselSeed(side, k);
      assert(seed >= 0 && seed < 1, 'a seed out of range');
      seeds.add(Math.round(seed * 255));
    }
    assert(seeds.size > 70, `the ${6 * CAROUSEL_BULBS} bulbs share ${seeds.size} times to twinkle by: they twinkle in step`);
    // The landing: full at once and for most of its time, and gone at the end.
    assertEqual(carouselFlareAt(1), 1, 'a landing does not light the bulbs fully at once');
    assert(carouselFlareAt(0.5) > 0.99, 'the bulbs are fading half way through the landing');
    assertEqual(carouselFlareAt(0), 0, 'the landing never ends');
  });

  test('the lights chase while a die rolls, idle when it stops, and all light once when it lands', () => {
    calm();
    assertEqual(CAROUSEL_ROLL.value, 0, 'the lights race with nothing rolling');
    assertEqual(CAROUSEL_FLARE.value, 0, 'the lights flare with nothing landing');
    assertEqual(CAROUSEL_GAIN.value, T.idleGain, 'the idle chase is not at its own brightness');
    assertEqual(CAROUSEL_DARK.value, T.darkAtRest, 'the unlit bulbs of a die at rest are as dark as a rolling one\'s');
    assert(T.darkAtRest < T.darkGlass && T.darkGlass <= 0.8, 'unlit glass is not darker while rolling, or it is black');
    // Idle: the clock creeps.
    const idle0 = CAROUSEL_CHASE.value;
    run(null, [], 1);
    const idle = (((CAROUSEL_CHASE.value - idle0) % 64) + 64) % 64;
    assert(Math.abs(idle - T.idleCycles) < 0.02, `a second at rest turned the chase ${idle.toFixed(3)} cycles`);
    // Rolling: said every frame, the chase quickens at once.
    for (let k = 0; k < 20; k++) {
      carouselRolling();
      clock += FRAME;
      CAROUSEL_TICK(clock);
    }
    assertEqual(CAROUSEL_ROLL.value, 1, 'a third of a second of rolling and the lights are not chasing');
    assertEqual(CAROUSEL_GAIN.value, 1, 'a rolling die\'s chase is not at full');
    assertEqual(CAROUSEL_DARK.value, T.darkGlass, 'a rolling die\'s unlit bulbs are not dark glass');
    const roll0 = CAROUSEL_CHASE.value;
    for (let k = 0; k < 60; k++) {
      carouselRolling();
      clock += FRAME;
      const before = CAROUSEL_CHASE.value;
      CAROUSEL_TICK(clock);
      const moved = (((CAROUSEL_CHASE.value - before) % 64) + 64) % 64;
      assert(moved > 0 && moved < 0.1, 'the chase clock jumps');
    }
    const rolled = (((CAROUSEL_CHASE.value - roll0) % 64) + 64) % 64;
    assert(Math.abs(rolled - T.rollCycles) < 0.05, `a second of rolling turned the chase ${rolled.toFixed(3)} cycles`);
    assert(T.rollCycles > T.idleCycles * 4, 'a rolling die\'s lights are hardly quicker than a resting one\'s');
    // Not said: it idles again by itself, so nothing can leave it racing.
    run(null, [], T.calmSeconds + 0.1);
    assertEqual(CAROUSEL_ROLL.value, 0, 'the lights are still racing after the dice stopped');
    // Landing: full at once, gone in flareSeconds, never below zero.
    carouselLanded();
    assertEqual(CAROUSEL_FLARE.value, 1, 'landing does not light the bulbs');
    run(null, [], T.flareSeconds / 2);
    assert(CAROUSEL_FLARE.value > 0.4 && CAROUSEL_FLARE.value < 0.6, `half way through, the flare is at ${CAROUSEL_FLARE.value.toFixed(2)}`);
    // A second die coming down in the same throw holds the lights; it does not start them again.
    carouselLanded(false);
    assert(CAROUSEL_FLARE.value >= T.flareJoin && CAROUSEL_FLARE.value < 1, 'a second die landing started the lights again');
    assert(T.flareJoin < 0.75, 'a second die landing is a second lighting-up');
    run(null, [], T.flareSeconds);
    assertEqual(CAROUSEL_FLARE.value, 0, 'the lighting-up never ends');
    assert(T.flareSeconds >= 1 && T.flareSeconds <= 2, 'the bulbs are lit for a blink, or for ever');
    // A jump in the clock (the board starting again after a menu) is no time at all.
    carouselLanded();
    clock += 500;
    CAROUSEL_TICK(clock);
    assert(CAROUSEL_FLARE.value > 0.9, 'a jump in the clock ate the lighting-up');
    calm();
  });

  test('three still has the hooks the light is spliced into, and every side shares one clock', () => {
    const frag = THREE.ShaderLib.basic.fragmentShader;
    assert(frag.includes('#include <map_fragment>'), 'MeshBasicMaterial lost its map chunk');
    const materials = glowingCarouselMaterials({}, BODY);
    assertEqual(materials.length, 6, 'six sides');
    const compiled = materials.map((m) => {
      const shader = { uniforms: {} as Record<string, { value: unknown }>, fragmentShader: frag, vertexShader: '' };
      m.onBeforeCompile(shader as never, undefined as never);
      return shader;
    });
    for (const shader of compiled) {
      const src = shader.fragmentShader;
      assert(/uniform sampler2D uCarouselMap;/.test(src) && /texture2D\(uCarouselMap, vMapUv\)/.test(src), 'the bulb map is not declared and read');
      assert(/fract\(uCarouselChase - cm\.r\)/.test(src), 'the chase does not reach the shader');
      assert(/chase \* uCarouselGain/.test(src) && /uCarouselFlare\) \* twinkle/.test(src), 'rolling and landing do not reach the shader');
      assert(/float lit = max\(chase \* uCarouselGain, flare\);/.test(src), 'a bulb is not lit by whichever of the chase and the landing is the more');
      assert(/cm\.b \* uCarouselDark \* \(1\.0 - lit\)/.test(src), 'an unlit bulb is not dark glass');
      assert(/mix\(diffuseColor\.rgb, vec3\([0-9., ]+\), cm\.b \* lit\)/.test(src), 'a lit bulb\'s glass does not turn warm white');
      // The light a bulb throws stays on the paint round it and off its own glass, and is squared by multiplying.
      assert(/cm\.a \* cm\.a \* \(1\.0 - cm\.b\) \* lit/.test(src), 'a lit bulb throws no light round it');
      const mine = src.slice(src.indexOf('uCarouselMap, vMapUv'), src.indexOf('#endif', src.indexOf('uCarouselMap, vMapUv')));
      assert(!/pow\(/.test(mine), 'a power in the light: a power of nought is not the same on every phone');
      assert(!/NaN|undefined/.test(src), 'a number from tuning.ts did not make it into the shader');
      // A lit bulb is warm white: more red than green than blue, all high. Never the Yellow of a face.
      const lit = src.match(/vec3\(([0-9.]+), ([0-9.]+), ([0-9.]+)\), cm\.b \* lit\)/);
      if (!lit) throw new Error('the shader no longer says what color a lit bulb is');
      const [r, g, b] = lit.slice(1).map(Number);
      assert(r === 1 && g > 0.85 && b > 0.6 && g > b, `a lit bulb is ${r}, ${g}, ${b}: not warm white`);
    }
    for (const name of ['uCarouselChase', 'uCarouselGain', 'uCarouselFlare', 'uCarouselTime', 'uCarouselDark']) {
      assert(compiled[0].uniforms[name] !== undefined, `${name} is not handed to the shader`);
      assert(compiled[0].uniforms[name] === compiled[4].uniforms[name], `the sides do not share ${name}`);
    }
    assert(compiled[0].uniforms.uCarouselMap !== compiled[1].uniforms.uCarouselMap, 'two sides share one map');
    assertEqual(new Set(materials.map((m) => m.customProgramCacheKey())).size, 1, 'the six sides do not share one shader program');
    // The shader's chase is the sum the tests above walked.
    const glow = readFileSync('src/dice/carouselGlow.ts', 'utf8');
    assert(/smoothstep\(0\.0, \$\{f\(T\.chaseRise\)\}, w\) \* \(1\.0 - smoothstep\(\$\{f\(T\.chaseHold\)\}, \$\{f\(T\.chaseHold \+ T\.chaseFall\)\}, w\)\)/.test(glow), 'the shader no longer does the sum carouselChaseAt does');
    assert(/1\.0 - \$\{f\(T\.twinkleDepth\)\} \* \(0\.5 \+ 0\.5 \* sin\(uCarouselTime \* \$\{f\(T\.twinkleRate\)\} \+ cm\.g \* 6\.2832\)\)/.test(glow), 'the shader no longer does the sum carouselTwinkleAt does');
    assert(/smoothstep\(0\.0, \$\{f\(T\.flareTail\)\}, uCarouselFlare\)/.test(glow), 'the shader no longer does the sum carouselFlareAt does');
  });

  test('every side has a bulb map that sits on the painted bulbs, written as data and never averaged', () => {
    assert(CAROUSEL_HALO < CAROUSEL_BULB_GAP / 2, 'one bulb\'s light reaches into the next bulb\'s');
    assert(CAROUSEL_HALO > CAROUSEL_BULB + 1, 'a lit bulb throws no light past its own glass');
    for (let face = 0; face < 6; face++) {
      const t = carouselGlowTexture(face) as THREE.DataTexture;
      const img = t.image as { data: Uint8Array; width: number; height: number };
      assertEqual(img.width, 64, `side ${face} map width`);
      let glass = 0;
      let off = 0;
      const turns = new Map<number, number>();
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const i = (y * 64 + x) * 4;
          if (img.data[i + 2] > 200) {
            glass++;
            turns.set(img.data[i], (turns.get(img.data[i]) ?? 0) + 1);
            // Where the map says glass, the paint is a bulb: bright and warm.
            const px = [SIDES[face][(y * 64 + x) * 3], SIDES[face][(y * 64 + x) * 3 + 1], SIDES[face][(y * 64 + x) * 3 + 2]];
            if (!(px[0] > 215 && px[1] > 190 && px[2] > 130)) off++;
          }
          // Nothing lit in the middle of the side, nor out at its edges: only the ring.
          const d = Math.hypot(x - 31.5, y - 31.5);
          if (d < CAROUSEL_RING - CAROUSEL_HALO - 0.8 || d > CAROUSEL_RING + CAROUSEL_HALO + 0.8) {
            assertEqual(img.data[i + 3], 0, `side ${face}: light falls where there is no bulb`);
            assertEqual(img.data[i + 2], 0, `side ${face}: glass where there is no bulb`);
          }
        }
      }
      assert(glass >= CAROUSEL_BULBS * 9, `side ${face}: only ${glass} texels of glass in the map`);
      assertEqual(off, 0, `side ${face}: the map's glass is not on the painted bulbs`);
      assertEqual(turns.size, 4, `side ${face}: the map has ${turns.size} turns of the chase`);
      const counts = [...turns.values()];
      assert(Math.min(...counts) > Math.max(...counts) * 0.8, `side ${face}: the four turns are not shared evenly`);
      assertEqual(t.generateMipmaps, false, `side ${face}: the map has mipmaps`);
      assertEqual(t.colorSpace, THREE.NoColorSpace, `side ${face}: the map is treated as color`);
      assert(carouselGlowTexture(face) === t, `side ${face}: the map is painted again every time it is asked for`);
    }
    // "Which bulb" is written past the last of its light, so the GPU blends the light and not the bulb.
    const far = carouselGlowAt(onSide(0, CAROUSEL_RING + CAROUSEL_HALO + 2, 3));
    assert(far[3] === 0 && far[0] > 0, 'a texel past a bulb\'s light does not say which bulb it is by');
  });

  test('the die on the board is the one that lights up, its map is warmed, and the shop card stays a still picture', () => {
    const mesh = readFileSync('src/dice/DieMesh.tsx', 'utf8');
    assert(/pattern === 'carousel'\) return glowingCarouselMaterials\(/.test(mesh), 'the Carousel die does not light up');
    assert(/pattern === 'carousel' \? CAROUSEL_TICK/.test(mesh), 'nothing moves the lights');
    assert(/useSceneryTick\(pattern === 'fish' \? FISH_TICK/.test(mesh), 'the fish are no longer first in the tick chain');
    const warm = readFileSync('src/dice/warmPreviews.ts', 'utf8');
    assert(/carouselGlowJob\b/.test(warm), 'the bulb map is not warmed with the rest');
    assert(/die:carousel-glow:/.test(warm), 'the bulb map is not kept between launches with the rest');
    const preview = readFileSync('src/dice/preview.ts', 'utf8');
    assert(!/carouselGlow/.test(preview), 'the shop card has started chasing');
    // The painter loads nothing of the game at all: patterns.ts hands it its tools.
    const painter = readFileSync('src/dice/paintCarousel.ts', 'utf8');
    const imports = [...painter.matchAll(/^import (type )?.* from '([^']+)'/gm)];
    assert(imports.length >= 1 && imports.every((m) => m[1] === 'type '), 'paintCarousel.ts imports something that is not only a type');
  });
});

suite('carousel dice · the effect', () => {
  test('a rolling die calls the chase and hangs a string of bulbs behind it; one at rest calls nothing and hangs nothing', () => {
    calm();
    const fx = new DiceCarousel(1);
    const dice = [die(0, 0, true)];
    dice[0].y = 1.2;
    fx.thrown();
    const born = watch(fx);
    for (let t = 0; t < 0.4; t += FRAME) {
      rollAlong(fx, dice, 0, 6, 0, FRAME);
      CAROUSEL_TICK(clock);
    }
    assertEqual(CAROUSEL_ROLL.value, 1, 'a rolling die does not set the lights chasing');
    const bulbs = born.filter((a) => a[0] === Kind.BulbGlow);
    const hearts = born.filter((a) => a[0] === Kind.BulbHeart);
    assert(bulbs.length >= 4, `a die that has flown 2.4 units hung ${bulbs.length} bulbs`);
    assertEqual(hearts.length, bulbs.length, 'a bulb without a heart, or a heart without a bulb');
    assertEqual(born.length, bulbs.length * 2, 'something that is not a bulb came off it');
    for (let n = 0; n < bulbs.length; n++) {
      // The gold disc is laid first and its heart on it, in the same place, the heart the smaller.
      const at = born.indexOf(bulbs[n]);
      assert(born[at + 1] === hearts[n], 'a heart is not laid straight after its bulb');
      assert(bulbs[n][1] === hearts[n][1] && bulbs[n][2] === hearts[n][2] && bulbs[n][3] === hearts[n][3], 'a heart is not on its bulb');
      assert(hearts[n][8] < bulbs[n][8] * 0.8 && hearts[n][8] > bulbs[n][8] * 0.4, 'the heart is not the middle of the bulb');
      // It hangs where it was hung.
      assert(bulbs[n][4] === 0 && bulbs[n][5] === 0 && bulbs[n][6] === 0 && bulbs[n][10] === 0, 'a bulb of the string does not hang still');
    }
    // Evenly spaced along the way the die came, and every one behind it, clear of it.
    for (let n = 1; n < bulbs.length; n++) {
      assert(Math.abs(bulbs[n][1] - bulbs[n - 1][1] - T.trailGap) < 1e-4, 'the bulbs of the string are not evenly spaced');
    }
    for (const p of live(fx.pool)) assert(p.x < dice[0].x - HALF * 1.2, 'a bulb is on the die, or ahead of it');
    assert(T.trailLine >= 1.3, 'the string is towed too close: its last bulb is on the die');
    fx.dispose();

    calm();
    const still = new DiceCarousel(1);
    for (let t = 0; t < 2; t += FRAME) {
      still.update(FRAME, clock, [die(0, 0, false)], 1000);
      clock += FRAME;
      CAROUSEL_TICK(clock);
    }
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is hanging bulbs');
    assertEqual(CAROUSEL_ROLL.value, 0, 'a die at rest sets the lights chasing');
    still.dispose();
  });

  test('the string is laid by distance: the same bulbs for the same way gone, slow or fast, and a die tumbling on the spot hangs none', () => {
    const count = (speed: number) => {
      const fx = new DiceCarousel(1);
      const dice = [die(0, 0, true)];
      dice[0].y = 1.2;
      fx.thrown();
      const born = watch(fx);
      rollAlong(fx, dice, 0, speed, 0, 3 / speed);
      fx.dispose();
      return born.filter((a) => a[0] === Kind.BulbGlow).length;
    };
    const slow = count(3);
    const fast = count(11);
    assert(slow >= 6, `only ${slow} bulbs over 3 units`);
    assert(Math.abs(slow - fast) <= 1, `the string thins with speed: ${slow} bulbs slow, ${fast} fast`);
    const fx = new DiceCarousel(1);
    fx.thrown();
    run(fx, [die(0, 0, true)], 1);
    assertEqual(live(fx.pool).length, 0, 'a die tumbling on the spot hangs bulbs on itself');
    fx.dispose();
  });

  test('a die that bounces straight back off a wall hangs nothing ahead of itself or on itself', () => {
    const fx = new DiceCarousel(1);
    const dice = [die(0, 0, true)];
    dice[0].y = 0.9;
    fx.thrown();
    rollAlong(fx, dice, 0, 7, 0, 0.4);
    // Straight back the way it came, for as long again.
    const born = watch(fx);
    let turnedAt = dice[0].x;
    for (let t = 0; t < 0.5; t += FRAME) {
      rollAlong(fx, dice, 0, -7, 0, FRAME);
      for (const a of born.filter((b) => b[0] === Kind.BulbGlow)) {
        // Going back (toward -x), "behind" is +x: every bulb hung since the bounce is behind the die, clear of it.
        assert(a[1] > dice[0].x + HALF * 1.2 - 7 * FRAME * 3, `a bulb was hung on the die or ahead of it after a bounce (bulb ${a[1].toFixed(2)}, die ${dice[0].x.toFixed(2)})`);
      }
      turnedAt = Math.max(turnedAt, dice[0].x);
    }
    const after = born.filter((a) => a[0] === Kind.BulbGlow);
    assert(after.length >= 3, 'the string does not take up again after a bounce');
    // The pen waited where it was until the die had gone back past it: nothing was hung in that stretch.
    for (const a of after) assert(a[1] < turnedAt - HALF * T.trailLine + 0.05, 'the pen was pushed back by the die instead of waiting');
    fx.dispose();
  });

  test('a die that falls straight down hangs nothing over itself', () => {
    const fx = new DiceCarousel(1);
    const dice = [die(0, 0)];
    fx.thrown();
    const born = watch(fx);
    dropOnto(fx, dice, 0, 0);
    assertEqual(born.filter((a) => a[9] === T.bulbSize * 0.8 && a[0] === Kind.BulbGlow && a[5] === 0 && a[4] === 0 && a[6] === 0 && a[2] > 0.3).length, 0, 'a falling die hung a bulb in the air above itself');
    assertEqual(overTheTop(live(fx.pool)), 0, 'something is over a die that fell straight down');
    fx.dispose();
  });

  test('where it lands: every bulb lights at once, and a ring of lights opens round its foot, evenly, low and outward', () => {
    calm();
    const fx = new DiceCarousel(1);
    const dice = [die(0, 0)];
    fx.thrown();
    const born = watch(fx);
    dropOnto(fx, dice, 0, 0);
    assertEqual(CAROUSEL_FLARE.value, 1, 'landing does not light every bulb');
    const ring = born.filter((a) => a[0] === Kind.BulbGlow);
    assertEqual(ring.length, T.ringCount, 'the wrong number of lights in the ring');
    assertEqual(born.filter((a) => a[0] === Kind.BulbHeart).length, T.ringCount, 'a light of the ring has no heart');
    const ways: number[] = [];
    for (const [, x, y, z, vx, vy, vz] of ring) {
      const r = Math.hypot(x, z);
      assert(Math.abs(r - HALF * T.ringStart) < 1e-4, 'a light of the ring does not start on the ring');
      assert(r > HALF * 1.42, 'a light of the ring starts inside the foot of the die: its corners reach 1.41 halves');
      assert(y < HALF * 0.5 && y > 0.05, 'a light of the ring is not low, just off the floor');
      assertEqual(vy, 0, 'a light of the ring rises');
      const outward = (vx * x + vz * z) / r;
      const sideways = Math.abs((vx * -z + vz * x) / r);
      assert(outward > 1 && sideways < 1e-6, 'a light of the ring does not go straight outward');
      ways.push(Math.atan2(z, x));
    }
    ways.sort((p, q) => p - q);
    for (let n = 1; n < ways.length; n++) {
      assert(Math.abs(ways[n] - ways[n - 1] - (Math.PI * 2) / T.ringCount) < 1e-4, 'the lights of the ring are not evenly spaced');
    }
    assert(T.ringCount >= 10 && T.ringCount <= 16, 'the ring is a handful of dots, or a crowd');
    // It opens: half a second on, every light is further out than it began, and still on the floor.
    run(fx, dice, 0.5);
    const now = live(fx.pool).filter((p) => p.kind === Kind.BulbGlow);
    assertEqual(now.length, T.ringCount, 'the ring is gone in half a second');
    for (const p of now) {
      assert(Math.hypot(p.x, p.z) > HALF * T.ringStart + 0.25, 'the ring has not opened');
      assert(Math.hypot(p.x, p.z) < HALF * T.ringStart + 1, 'the ring flies off across the board');
      assert(Math.abs(p.y - T.ringHeight) < 1e-4, 'the ring has left the floor');
    }
    // And it is gone before the roll has been looked at for long.
    dice[0].moving = false;
    run(fx, dice, T.ringSeconds * 1.1 - 0.5 + 0.05);
    assertEqual(live(fx.pool).length, 0, 'the ring is still there after it should have gone out');
    fx.dispose();
    calm();
  });

  test('one ring and one lighting-up a die a throw: a bounce brings no more, a second die only holds the lights, and the next throw starts again', () => {
    calm();
    const fx = new DiceCarousel(2);
    const dice = [die(0, 0), die(3, 0)];
    dice[1].y = 2;
    dice[1].moving = true;
    fx.thrown();
    const born = watch(fx);
    const rings = () => born.filter((a) => a[0] === Kind.BulbGlow && a[2] === T.ringHeight).length;
    dropOnto(fx, dice, 0, 0);
    assertEqual(rings(), T.ringCount, 'no ring where it landed');
    // It bounces: up past a quarter of a unit and down again.
    for (const y of [0.6, 0.9, 1.1, 0.9, 0.6, HALF]) {
      dice[0].y = y;
      fx.update(FRAME, clock, dice, 1000);
      clock += FRAME;
      CAROUSEL_TICK(clock);
    }
    assertEqual(rings(), T.ringCount, 'a bounce set off a second ring');
    assert(CAROUSEL_FLARE.value < 1, 'a bounce lit the bulbs again');
    // The lights have half faded when the second die comes down: it has its own ring, and only holds the lights.
    run(fx, dice, T.flareSeconds * 0.6);
    assert(CAROUSEL_FLARE.value < T.flareJoin, 'the lights have not faded');
    dropOnto(fx, dice, 3, 0, 1);
    assertEqual(rings(), T.ringCount * 2, 'the second die has no ring');
    assertEqual(CAROUSEL_FLARE.value, T.flareJoin, 'the second die started the lights again, or did not hold them');
    dice[0].moving = false;
    dice[1].moving = false;
    run(fx, dice, 0.3);
    // Both are thrown again; the second is still in the air when the first comes down.
    fx.thrown();
    dice[1].y = 2;
    dice[1].moving = true;
    dropOnto(fx, dice, 1, 1);
    assertEqual(rings(), T.ringCount * 3, 'the next throw has no ring');
    assertEqual(CAROUSEL_FLARE.value, 1, 'the next throw does not light the bulbs');
    fx.dispose();
    calm();
  });

  test('a die that is slid and never leaves the floor lights up where it stops, with a smaller ring', () => {
    calm();
    const fx = new DiceCarousel(1);
    const dice = [die(-2, 0, true)];
    fx.thrown();
    rollAlong(fx, dice, 0, 4, 0, 0.5);
    assertEqual(CAROUSEL_FLARE.value, 0, 'a die sliding along the floor has landed');
    const born = watch(fx);
    dice[0].moving = false;
    dice[0].vx = 0;
    run(fx, dice, FRAME);
    assert(CAROUSEL_FLARE.value > 0.9, 'a die that slid to a stop does not light up');
    const ring = born.filter((a) => a[0] === Kind.BulbGlow);
    assert(ring.length >= 6 && ring.length < T.ringCount, `a die that slid to a stop has a ring of ${ring.length}`);
    for (const a of ring) assert(Math.hypot(a[1] - dice[0].x, a[3] - dice[0].z) > HALF * 1.42, 'its ring starts inside its foot');
    fx.dispose();
    calm();
  });

  test('nothing over the top face once it rests, from five frames after it stops', () => {
    for (let trial = 0; trial < 12; trial++) {
      const fx = new DiceCarousel(1);
      const dice = [die(-3, 0, true)];
      dice[0].y = 1.6;
      fx.thrown();
      // It flies in, comes down, tumbles on a little way and stops: the string and the ring are still out.
      rollAlong(fx, dice, 0, 8, trial - 6, 0.25);
      dropOnto(fx, dice, dice[0].x, dice[0].z);
      rollAlong(fx, dice, 0, 2 - trial * 0.3, 0.5, 0.05 + trial * 0.02);
      dice[0].moving = false;
      run(fx, dice, T.clearSeconds + 2 * FRAME);
      for (let t = 0; t < 1.5; t += FRAME) {
        run(fx, dice, FRAME);
        const bulbs = live(fx.pool);
        assertEqual(overTheTop(bulbs, dice[0].x, dice[0].z), 0, 'a bulb is sitting over the face on top, which is the roll');
        assertEqual(inTheLine(bulbs, dice[0].x, dice[0].z), 0, 'a bulb hangs between the camera and the roll');
      }
      fx.dispose();
    }
  });

  test('a bulb from the other die never hangs between the camera and the roll of a die that has stopped', () => {
    /*
      The first die is at rest, showing its roll. The second flies low
      over it, hanging its string, which stays where it is hung: for
      most of a second it would lie across the face that is the roll.
      Whatever is in the camera's line to that face is gone in five
      frames (ParticlePool.clearOver, as the Raindrop and Dragon dice do
      it), and the rest of the string is left alone.
    */
    const fx = new DiceCarousel(2);
    const dice = [die(0, 0), die(-2.5, 0.1, true)];
    dice[1].y = 1.5;
    fx.thrown();
    let passed = 0;
    for (let t = 0; t < 0.75; t += FRAME) {
      rollAlong(fx, dice, 1, 6, 0, FRAME);
      passed = Math.max(passed, inTheLine(live(fx.pool)));
    }
    assert(passed > 0, 'the test no longer flies a bulb over the die at rest: it proves nothing');
    rollAlong(fx, dice, 1, 6, 0, T.clearSeconds + 2 * FRAME);
    assertEqual(inTheLine(live(fx.pool)), 0, 'a bulb from the other die is lying across the roll');
    assert(live(fx.pool).length >= 6, 'the whole string was cleared, not only what was over the roll');
    assert(T.clearSeconds <= 5 * FRAME, 'the roll is hidden for more than five frames');
    fx.dispose();
  });

  test('the camera lean it keeps clear of is the one the butterflies keep clear of', () => {
    assertEqual(LEAN_FORE, BUTTERFLY_FORE, 'the lean toward the camera is not the one diceButterfly.ts holds against cameraFit.ts');
    assertEqual(LEAN_SIDE, BUTTERFLY_SIDE, 'the lean to the sides is not the one diceButterfly.ts holds against cameraFit.ts');
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    calm();
    const fx = new DiceCarousel(1);
    fx.sank(0, 1, -1);
    const farewell = live(fx.pool).length;
    assertEqual(farewell, T.sinkBulbs * 2, 'the wrong farewell as it goes under');
    assert(T.sinkBulbs <= 8, 'the farewell is a ring of its own');
    const sunk = die(1, -1, true);
    sunk.y = 0.3;
    for (let t = 0; t < 0.3; t += FRAME) {
      sunk.x += 5 * FRAME;
      fx.update(FRAME, clock, [sunk], 1000);
      clock += FRAME;
      CAROUSEL_TICK(clock);
    }
    assertEqual(live(fx.pool).length, farewell, 'a sunk die is still hanging bulbs');
    assertEqual(CAROUSEL_ROLL.value, 0, 'a sunk die sets the lights chasing');
    assertEqual(CAROUSEL_FLARE.value, 0, 'a sunk die lights every bulb');
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, farewell, 'a die sinks twice');
    fx.fishedOut(0);
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    rollAlong(fx, [d], 0, 6, 0, 0.4);
    assert(live(fx.pool).length > farewell + 4, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the pit: only the ice does that');
    fx.dispose();
    calm();
  });

  test('every bulb is big enough to be seen on a phone', () => {
    const fx = new DiceCarousel(1);
    const dice = [die(0, 0, true)];
    dice[0].y = 1.2;
    fx.thrown();
    rollAlong(fx, dice, 0, 6, 0, 0.4);
    dropOnto(fx, dice, dice[0].x, 0);
    fx.sank(0, 3, 3);
    const discs = live(fx.pool).filter((p) => p.kind === Kind.BulbGlow);
    assert(discs.length > T.ringCount, 'nothing to measure');
    // A die is 0.9 across. The Gingerbread crumbs, at 0.05, are close to nothing from the battle camera.
    // And each is a disc with a clean rim: as soft dots the bulbs were blurred orbs, faint on a pale floor.
    assertEqual(fx.pool.sprite, 'bulb', 'the bulbs in the air are soft round dots');
    const smallest = Math.min(...discs.map((p) => p.size));
    assert(smallest >= 0.2, `a bulb is ${smallest.toFixed(3)} across: a speck on a phone`);
    fx.dispose();
  });

  test('the pool never grows, and two dice at an ordinary throw never take a bulb that is still alight', () => {
    const fx = new DiceCarousel(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      rollAlong(fx, dice, 0, 14, 0, 0.1);
      rollAlong(fx, dice, 1, 0, -14, 0.1);
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, T.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= T.particles, 'the pool grew');
    assert(T.particles <= 520, 'a bigger pool than any other pass die');
    fx.dispose();

    /*
      The pool hands out its slots in turn, so a bulb is lost early only
      if a whole pool's worth is asked for while it is alight. An
      ordinary throw: both dice at half the fastest flick there is,
      flying most of a second, landing a moment apart and tumbling on.
      Counted as it happens, not worked out.
    */
    const two = new DiceCarousel(2);
    const view = two.pool as unknown as PoolView;
    const spawn = view.spawn.bind(two.pool);
    const asked: { at: number; until: number }[] = [];
    view.spawn = (...a: number[]) => { asked.push({ at: clock, until: clock + a[7] }); spawn(...a); };
    const pair = [die(-3, -1, true), die(-3, 1, true)];
    pair[0].y = 1.3;
    pair[1].y = 1.3;
    const speed = TUNING.throw.flickMaxSpeed / 2;
    two.thrown();
    for (let t = 0; t < 0.7; t += FRAME) {
      rollAlong(two, pair, 0, speed, 0.4, FRAME);
      pair[1].x += speed * 0.9 * FRAME;
      pair[1].z -= 0.3 * FRAME;
    }
    // Down they come, one a little after the other, and tumble on along the floor for half a second.
    pair[0].y = HALF;
    run(two, pair, 0.05);
    pair[1].y = HALF;
    for (let t = 0; t < 0.5; t += FRAME) {
      rollAlong(two, pair, 0, speed * 0.4, 0, FRAME);
      pair[1].x += speed * 0.35 * FRAME;
    }
    assert(asked.length > 4 * T.ringCount + 40, `the throw asked for only ${asked.length} sprites: it is not an ordinary throw`);
    let worst = 0;
    for (let i = 0; i < asked.length; i++) {
      // How many more were asked for before this one was due to go out.
      let after = 0;
      for (let j = i + 1; j < asked.length && asked[j].at < asked[i].until; j++) after++;
      worst = Math.max(worst, after);
    }
    assert(worst < T.particles, `a bulb still alight was taken: ${worst} more were asked for while it hung, of a pool of ${T.particles}`);
    assert(worst < T.particles * 0.75, `the pool has no room to spare: ${worst} of ${T.particles}`);
    note(`carousel dice: an ordinary throw of two dice asks for ${asked.length} sprites; at most ${worst} while one is alight, of a pool of ${T.particles}`);
    // And the fastest throw there is cannot ask for more in a frame than the cap.
    assert(T.trailMostAFrame <= 4, 'a fast throw can flood the pool in a few frames');
    two.dispose();
  });

  test('it builds nothing but its pool, allocates nothing as it runs, and it is silent', () => {
    const source = readFileSync('src/dice/diceCarousel.ts', 'utf8');
    assert(!/new THREE\.(?!Group)/.test(source), 'the effect builds something with three.js that dispose() does not free');
    assert(!/from '[^']*(audio|sound|sfx)[^']*'/i.test(source), 'the effect plays a sound');
    const update = source.slice(source.indexOf('  update('), source.indexOf('  dispose()'));
    assert(!/new [A-Z]|= \[|\.push\(|\.map\(|\.filter\(|\.slice\(/.test(update.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), 'the effect allocates while it runs');
    const tick = readFileSync('src/dice/carouselGlow.ts', 'utf8');
    const body = tick.slice(tick.indexOf('export const CAROUSEL_TICK'), tick.indexOf('/** A die is tumbling this frame'));
    assert(body.length > 200 && !/new [A-Z]|= \[|\.map\(/.test(body), 'the tick allocates');
  });
});
