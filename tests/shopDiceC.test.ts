import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { BLURB_MAX, DIE_BLURBS } from '../src/game/itemBlurbs';
import { TUNING } from '../src/game/tuning';
import { LEAN_FORE as CIRCUS_FORE, LEAN_SIDE as CIRCUS_SIDE } from '../src/dice/diceCircus';
import { DicePenguin, LEAN_FORE, LEAN_SIDE } from '../src/dice/dicePenguin';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { cardSquare, dieFacePixels, FACE_FRAMES, PatternId, shellSampler, STICKER_FRACTION } from '../src/dice/patterns';
import { FLAMINGO_FAN, FLAMINGO_SCALE, FLAMINGO_SEAT, flamingoAt } from '../src/dice/paintFlamingo';
import { FOX_CHIN, FOX_COLLAR, FOX_EAR, FOX_EYE, FOX_SCALE, FOX_SEAT, FOX_SKULL, FOX_TIP, foxFaceAt } from '../src/dice/paintFox';
import { KOALA_HEAD, KOALA_LEAVES, KOALA_NOSE, KOALA_SCALE, KOALA_SEAT, koalaFaceAt } from '../src/dice/paintKoala';
import { OWL_EYE, OWL_ROUND, OWL_SCALE, OWL_SEAT, owlFaceAt, owlFeatherAt } from '../src/dice/paintOwl';
import { PENGUIN_FLAKE, PENGUIN_ICE, PENGUIN_LIFT, PENGUIN_SCALE, PENGUIN_SEAT, penguinAt, snowflake } from '../src/dice/paintPenguin';
import { cornerIsOdd, cornersOf, cornerSeats, edgeSeats, huddleSeats, nearPole, poleSeats, soloSeats } from '../src/dice/shopPaintKitC';
import type { Seat } from '../src/dice/shopPaintKitC';

/*
  Five animals for the coin shelf, the second shop round (14 Dec 2026):
  Flamingo, Koala, Fox, Owl and Penguin. Each is a painter in its own
  file, which the game's own color test (it reads patterns.ts) cannot
  see: so the color rule is held here, with what makes each dice the
  animal it is named. The Penguin alone does something (dicePenguin.ts:
  a light frost), and that is held here too.

  PRICES ARE NOT PINNED. The whole shelf is priced in one pass after
  this round, so these tests say only that each has a price at all.
*/

const IDS = ['flamingo', 'koala', 'fox', 'owl', 'penguin'] as const;
const FILES = ['shopPaintKitC', 'paintFlamingo', 'paintKoala', 'paintFox', 'paintOwl', 'paintPenguin'];
const H = 32;
const S = 64;
const RADIUS = STICKER_FRACTION * S;

const toLab = (hex: string): number[] => {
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
const labGap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** How far a color is from the nearest face, and which face that is. */
function nearestFace(hex: string): { d: number; name: string } {
  const a = toLab(hex);
  let best = { d: Infinity, name: '' };
  for (const face of PRISONER_COLORS) {
    const d = labGap(a, toLab(face.hex));
    if (d < best.d) best = { d, name: face.label };
  }
  return best;
}
const faceHex = (label: string) => PRISONER_COLORS.find((c) => c.label === label)!.hex;
const hexOf = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** One side of a dice as rows of [r, g, b]. */
function side(id: string, face: number): number[] {
  const skin = skinById(id);
  return dieFacePixels(skin.pattern as Exclude<PatternId, 'plain'>, skin.body, skin.body, face);
}
/** The share of a side's texels OUTSIDE the sticker's ring that `is` is true of. */
function shareOutside(px: number[], is: (r: number, g: number, b: number) => boolean): number {
  let hit = 0;
  let all = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (Math.hypot(x - 31.5, y - 31.5) < RADIUS * 1.22) continue;
    all++;
    const i = (y * S + x) * 3;
    if (is(px[i], px[i + 1], px[i + 2])) hit++;
  }
  return hit / all;
}
/** The nearest any paint in the band just outside a side's sticker comes to one face's color, in ΔLab. */
function bandGap(px: number[], faceLabel: string, texels: number): number {
  const face = toLab(faceHex(faceLabel));
  let nearest = Infinity;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = Math.hypot(x - 31.5, y - 31.5);
    if (d < RADIUS || d > RADIUS + texels) continue;
    const i = (y * S + x) * 3;
    nearest = Math.min(nearest, labGap(toLab(hexOf(px[i], px[i + 1], px[i + 2])), face));
  }
  return nearest;
}
/** How far from the middle of its side the nearest texel that `is` is true of lies, in texels. */
function nearestToMiddle(px: number[], is: (r: number, g: number, b: number) => boolean): number {
  let nearest = Infinity;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 3;
    if (is(px[i], px[i + 1], px[i + 2])) nearest = Math.min(nearest, Math.hypot(x - 31.5, y - 31.5));
  }
  return nearest;
}
const dark = (r: number, g: number, b: number) => r + g + b < 150;
/**
 * Where a drawing seated on a side falls: of the points it covers, the share off the edge of its own side (folded
 * round onto a neighbor), the share hidden under the ring round the sticker, and how many lie under the sticker
 * itself. `covers` is the drawing in its own frame, at the size it is on the dice.
 */
function seated(seat: Seat, covers: (lx: number, ly: number) => boolean, ringWidth: number): { off: number; hidden: number; under: number; all: number } {
  const c = Math.cos(seat.rot);
  const n = Math.sin(seat.rot);
  let all = 0;
  let off = 0;
  let hidden = 0;
  let under = 0;
  for (let ly = -24; ly <= 24; ly += 0.5) for (let lx = -24; lx <= 24; lx += 0.5) {
    if (!covers(lx, ly)) continue;
    all++;
    const u = seat.u + lx * c - ly * n;
    const v = seat.v + lx * n + ly * c;
    const d = Math.hypot(u, v);
    if (Math.abs(u) > H || Math.abs(v) > H) off++;
    else if (d < RADIUS) under++;
    else if (d < RADIUS * (1.02 + ringWidth)) hidden++;
  }
  return { off: off / all, hidden: hidden / all, under, all };
}
/** How many of a side's four quarters have more than `least` texels that `is` is true of. */
function quartersWith(px: number[], is: (r: number, g: number, b: number) => boolean, least: number): number[] {
  const out: number[] = [];
  for (const [qx, qy] of [[0, 0], [32, 0], [0, 32], [32, 32]]) {
    let n = 0;
    for (let y = qy; y < qy + 32; y++) for (let x = qx; x < qx + 32; x++) { const i = (y * S + x) * 3; if (is(px[i], px[i + 1], px[i + 2])) n++; }
    out.push(n > least ? 1 : 0);
  }
  return out;
}
const white = (r: number, g: number, b: number) => r > 225 && g > 215 && b > 205;
const amber = (r: number, g: number, b: number) => r > 190 && g > 125 && g < 205 && b < 90;

suite('shop dice C · five animals for the coin shelf', () => {
  test('each is bought with coins, and no other way', () => {
    for (const id of IDS) {
      const skin = skinById(id);
      assertEqual(skin.id, id, `${id} is not a skin`);
      assert(STORE_SKINS.includes(skin), `${id} is not on the Store shelf`);
      assert(!LADDER_SKINS.includes(skin) && !PASS_SKINS.includes(skin), `${id} is on the ladder or the pass`);
      // A price, and nothing about what it is: the shelf is priced in one pass after this round.
      assert(typeof skin.price === 'number' && skin.price > 0, `${id} has no price`);
      assert(skin.pass !== true && skin.unlock === undefined && skin.paid !== true, `${id} can be had another way`);
      assertEqual(skin.pattern, id, `${id} does not have a picture of its own`);
      // Only the Penguin does anything.
      assertEqual(skin.effect, id === 'penguin' ? 'penguin' : undefined, `${id}'s effect`);
    }
  });

  test('no name or blurb says "die", and every blurb fits', () => {
    // David, 14 Dec 2026: one of them is "a dice". Nothing a player reads says "die".
    for (const id of IDS) {
      const blurb = DIE_BLURBS[id] ?? '';
      assert(blurb.length > 0 && blurb.length <= BLURB_MAX && blurb.length <= 44, `${id}'s blurb is ${blurb.length} characters`);
      for (const text of [skinById(id).name, blurb]) assert(!/\bdie\b/i.test(text), `"${text}" says "die"`);
    }
  });

  test('no color any of them paints is near a face, and each shell is clear of all six', () => {
    let closest = { d: Infinity, label: '' };
    for (const file of FILES) {
      const source = readFileSync(`src/dice/${file}.ts`, 'utf8');
      const hexes = source.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
      assert(file === 'shopPaintKitC' || hexes.length >= 9, `${file} names only ${hexes.length} colors`);
      for (const hex of hexes) {
        const near = nearestFace(hex);
        assert(near.d > 12, `${file} paints ${hex}, ${near.d.toFixed(1)} from the ${near.name} face`);
        if (near.d < closest.d) closest = { d: near.d, label: `${file} ${hex} is ${near.d.toFixed(1)} from ${near.name}` };
      }
    }
    note(`closest painted color: ${closest.label}`);
    for (const id of IDS) {
      const near = nearestFace(skinById(id).body);
      assert(near.d > 28, `${id}'s shell is ${near.d.toFixed(1)} from the ${near.name} face`);
      note(`${id} shell ${skinById(id).body}: ${near.d.toFixed(1)} from ${near.name}`);
    }
  });

  test('every texel each of the five paints, mixed or not, keeps off all six faces', () => {
    // Two safe colors can blend to an unsafe one (the first Ladybug painted a red 7 from the Red face that it never
    // named), so the painted dice are measured, all six sides of each.
    for (const id of IDS) {
      let tightest = { d: Infinity, name: '' };
      let under20 = 0;
      const seen = new Map<number, number>();
      for (let f = 0; f < 6; f++) {
        const px = side(id, f);
        for (let i = 0; i < px.length; i += 3) {
          const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
          let d = seen.get(key);
          if (d === undefined) {
            const near = nearestFace(hexOf(px[i], px[i + 1], px[i + 2]));
            d = near.d;
            seen.set(key, d);
            if (d < tightest.d) tightest = near;
          }
          if (d < 20) under20++;
        }
      }
      assert(tightest.d > 15, `a texel of ${id} comes within ΔLab ${tightest.d.toFixed(1)} of the ${tightest.name} face`);
      assert(under20 < 6 * S * S * 0.02, `${under20} texels of ${id} are within 20 of a face: that is an area, not a rim`);
      note(`${id}: the nearest painted texel to a face is ΔLab ${tightest.d.toFixed(1)} from ${tightest.name}; ${under20} of ${6 * S * S} texels within 20`);
    }
  });

  test('every sticker sits in a ring that is far from every face color, on every side', () => {
    // Whatever the shell is, the two texels just outside a sticker are the ring's own paint, and the ring is no face's color.
    for (const id of IDS) {
      for (let face = 0; face < 6; face++) {
        const px = side(id, face);
        for (const color of PRISONER_COLORS) {
          const gap = bandGap(px, color.label, 2);
          assert(gap > 30, `${id} side ${face}: paint within two texels of the sticker is ΔLab ${gap.toFixed(0)} from ${color.label}`);
        }
      }
    }
  });

  test('every shelf card has the animal in its middle, where the dice has only a plain plate', () => {
    for (const id of IDS) {
      const skin = skinById(id);
      const pattern = skin.pattern as Exclude<PatternId, 'plain'>;
      const shell = shellSampler(pattern, skin.body, skin.body);
      const card = cardSquare(pattern, shell, skin.effect !== undefined);
      assertEqual(card.size, S, `${id}'s card is not 64 pixels`);
      const seen = (texel: (x: number, y: number) => number[]) => {
        const colors = new Set<string>();
        for (let y = 20; y < 44; y++) for (let x = 20; x < 44; x++) colors.add(texel(x, y).map((v) => Math.round(v / 24)).join());
        return colors.size;
      };
      assert(seen(shell) <= 2, `${id} paints a design under its sticker`);
      assert(seen(card.texel) >= 6, `${id}'s card has nothing in its middle (${seen(card.texel)} colors)`);
      // Outside the ring the card IS the dice's front side.
      for (const [x, y] of [[2, 2], [61, 3], [4, 60], [60, 60], [31, 1]]) {
        assertEqual(card.texel(x, y).join(), shell(x, y).join(), `${id}'s card is not its dice at ${x}, ${y}`);
      }
    }
  });

  test('a corner is odd or even so that every edge joins one of each, and the seats are where they say', () => {
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const here = cornerIsOdd(x, y, z);
      assert(cornerIsOdd(-x, y, z) !== here && cornerIsOdd(x, -y, z) !== here && cornerIsOdd(x, y, -z) !== here, 'two corners of one kind share an edge');
    }
    for (const odd of [true, false]) {
      const corners = cornersOf(FACE_FRAMES, odd);
      assertEqual(corners.length, 12, 'corners of one kind');
      for (let f = 0; f < 6; f++) {
        const mine = corners.filter((c) => c[0] === f);
        assert(mine.length === 2 && mine[0][1] === -mine[1][1] && mine[0][2] === -mine[1][2], `side ${f}'s two are not on a diagonal`);
      }
    }
    // One seat to a side, in six different corners, none of them a pole; and the pole seats are AT the poles.
    const corner = (s: { face: number; u: number; v: number }) => {
      const F = FACE_FRAMES[s.face];
      return [0, 1, 2].map((i) => F.n[i] + Math.sign(s.u) * F.u[i] + Math.sign(s.v) * F.v[i]);
    };
    const solo = soloSeats(FACE_FRAMES, 21, 18);
    assertEqual(new Set(solo.map((s) => s.face)).size, 6, 'a side has no seat');
    assertEqual(new Set(solo.map((s) => corner(s).join())).size, 6, 'two seats share a corner');
    for (const s of solo) assert(Math.abs(corner(s)[0] + corner(s)[1] + corner(s)[2]) === 1, 'a seat is at a pole');
    for (const s of poleSeats(FACE_FRAMES, 21, 18)) assert(Math.abs(corner(s)[0] + corner(s)[1] + corner(s)[2]) === 3, 'a pole seat is not at a pole');
    // A huddle seat is a corner seat turned right round: the same place, its "up" to the middle of the side.
    const out = cornerSeats(FACE_FRAMES, true, 22, 18);
    const inward = huddleSeats(FACE_FRAMES, true, 22, 18);
    assertEqual(inward.length, 12, 'huddle seats');
    inward.forEach((s, i) => {
      assert(s.face === out[i].face && s.u === out[i].u && s.v === out[i].v, 'a huddle seat is not in its corner');
      // One texel "up" from the seat is nearer the middle of the side.
      const up = Math.hypot(s.u - Math.sin(s.rot), s.v + Math.cos(s.rot));
      assert(up < Math.hypot(s.u, s.v) - 0.9, 'a huddle seat does not face the middle of its side');
    });
    assertEqual(nearPole([H, H, H]), 0, 'the pole');
    assert(nearPole([H, H, -H]) > 60, 'a corner that is no pole');
  });
});

suite('shop dice C · Flamingo', () => {
  test('a bird is a white body on one long leg, with a coral wing, a hooked neck and a dark beak tip', () => {
    assert(flamingoAt(-2.5, 5.4).white === 1, 'no body');
    assert(flamingoAt(1.1, 5.3).coral > 0.9, 'no coral wing');
    assert(flamingoAt(-6.5, 12).white === 1, 'no head');
    assert(flamingoAt(-7.8, 9.0).dark > 0.8, 'no dark tip to the beak');
    // The leg: straight down from the body to the foot, eleven texels of it, and nothing either side.
    for (const y of [0, -3, -6, -9]) {
      assert(flamingoAt(2.1, y).leg > 0.8, `no leg at ${y}`);
      assert(flamingoAt(-2, y).leg === 0 && flamingoAt(-2, y).white === 0, `something beside the leg at ${y}`);
    }
    assert(flamingoAt(2.1, -13).leg === 0, 'the leg goes on below the foot');
    // And only ONE leg reaches the ground: the other is tucked up.
    assert(flamingoAt(4.6, -0.8).leg > 0.5 && flamingoAt(4.6, -6).leg === 0, 'the second leg is not tucked up');
  });

  test('two birds a side, each standing along an edge with its leg clear of the sticker', () => {
    const seats = edgeSeats(FACE_FRAMES, false, FLAMINGO_SEAT[0], FLAMINGO_SEAT[1], 17);
    assertEqual(seats.length, 12, 'birds');
    for (let f = 0; f < 6; f++) assertEqual(seats.filter((s) => s.face === f).length, 2, `side ${f}`);
    // The foot of the leg, in side coordinates: outside the sticker's ring and inside the edge.
    const out = FLAMINGO_SEAT[0] + 2.1 * FLAMINGO_SCALE;
    const along = FLAMINGO_SEAT[1] - 11 * FLAMINGO_SCALE;
    assert(Math.hypot(out, along) > RADIUS * 1.13 + 0.5, `the foot is ${Math.hypot(out, along).toFixed(1)} from the middle: under the ring`);
    assert(out < H - 3, 'the leg is on the edge of the dice');
    assert(FLAMINGO_SEAT[1] + 14 * FLAMINGO_SCALE <= H, 'the head is over the corner');
  });

  test('every side is flamingo pink, with white birds and dark green leaves on it', () => {
    assert(FLAMINGO_FAN.length >= 5, 'a fan of fewer than five leaves');
    for (let face = 0; face < 6; face++) {
      const px = side('flamingo', face);
      const pink = shareOutside(px, (r, g, b) => r > 200 && g > 80 && g < 200 && b > 120 && b < 215 && r > g + 30);
      const birds = shareOutside(px, white);
      const leaves = shareOutside(px, (r, g, b) => g > r * 1.5 && g > b);
      assert(pink > 0.5, `side ${face} is only ${(pink * 100).toFixed(0)}% pink`);
      assert(birds > 0.03, `side ${face} has no white bird on it (${(birds * 100).toFixed(1)}%)`);
      assert(leaves > 0.08, `side ${face} has no leaves (${(leaves * 100).toFixed(1)}%)`);
    }
  });
});

suite('shop dice C · Koala', () => {
  test('a face is a pale round head, two big fluffy ears, small eyes, and a nose a third of the face', () => {
    assert(koalaFaceAt(0, 4).head === 1 && koalaFaceAt(0, 4).dark === 0, 'the forehead is not clear');
    assert(koalaFaceAt(0, -0.9).dark === 1, 'no nose');
    assert(KOALA_NOSE[1] * 2 >= KOALA_HEAD[1] * 2 * 0.5 && KOALA_NOSE[0] * 2 >= KOALA_HEAD[0] * 2 * 0.3, 'the nose is too small for a koala');
    for (const s of [-1, 1]) {
      assert(koalaFaceAt(s * 4.1, 1.7).dark > 0.9, 'no eye');
      const ear = koalaFaceAt(s * 9.5, 5.5);
      assert(ear.ear === 1 && ear.head === 0, 'no ear outside the head');
      assert(koalaFaceAt(s * 7.7, 3.8).fluff + koalaFaceAt(s * 8.6, 4.4).fluff > 1, 'no white in the ear');
    }
    // The ears stand out to the sides, not on top like a panda's or a bear's.
    assert(koalaFaceAt(0, 8).head === 0 && koalaFaceAt(4, 8.2).ear === 0, 'an ear on top of the head');
  });

  test('two koalas a side, each WHOLE and flat on its own side: ears, eyes and nose, none of it round an edge', () => {
    // The first Koala had one face to a side, crown to the corner, with its ears folded over two edges: at phone
    // size that was a gray dice with white blobs. Seated chin to the corner the whole face lies on its side.
    const seats = huddleSeats(FACE_FRAMES, true, KOALA_SEAT, 17);
    assertEqual(seats.length, 12, 'koalas');
    const face = (lx: number, ly: number) => { const p = koalaFaceAt(lx, ly, KOALA_SCALE); return p.head > 0.5 || p.ear > 0.5; };
    for (const seat of seats) {
      const at = seated(seat, face, 0.1);
      assert(at.off < 0.02, `${(at.off * 100).toFixed(1)}% of a koala is folded round the edge of its side`);
      assert(at.hidden < 0.05 && at.under === 0, `${(at.hidden * 100).toFixed(1)}% of a koala is under the ring, ${at.under} points under the sticker`);
      // As big as that allows: a head a quarter of the side across, ears nearly half.
      assert(KOALA_HEAD[0] * 2 * KOALA_SCALE >= 16 && at.all / 4 > 280, `a koala covers only ${(at.all / 4).toFixed(0)} texels`);
    }
    for (let f = 0; f < 6; f++) {
      const q = quartersWith(side('koala', f), (r, g, b) => r > 235 && g > 235 && b > 230, 12);
      assert(q.join() === '1,0,0,1' || q.join() === '0,1,1,0', `side ${f}: white ears by quarter ${q.join()}`);
    }
  });

  test('every side has koalas with dark noses, gray fur, and gum leaves', () => {
    assert(KOALA_LEAVES.length === 5, 'a sprig of five leaves');
    for (let face = 0; face < 6; face++) {
      const px = side('koala', face);
      const gray = shareOutside(px, (r, g, b) => Math.abs(r - g) < 14 && b - r < 30 && b >= r - 4 && r > 70 && r < 190);
      const pale = shareOutside(px, (r, g, b) => r > 195 && g > 195 && b > 195);
      const leaf = shareOutside(px, (r, g, b) => g > r + 12 && g > b + 6);
      const nose = shareOutside(px, (r, g, b) => r + g + b < 170);
      assert(gray > 0.45, `side ${face} is only ${(gray * 100).toFixed(0)}% gray fur`);
      assert(pale > 0.05, `side ${face} has no pale face on it (${(pale * 100).toFixed(1)}%)`);
      assert(leaf > 0.04, `side ${face} has no gum leaves (${(leaf * 100).toFixed(1)}%)`);
      assert(nose > 0.006, `side ${face} has no dark nose (${(nose * 100).toFixed(2)}%)`);
    }
  });
});

suite('shop dice C · Fox', () => {
  test('a face is two pointed ears, a rust blaze between cream cheeks, dark eyes and a black nose', () => {
    const brow = foxFaceAt(0, 4.5);
    assert(brow.head === 1 && brow.cream === 0 && brow.dark === 0, 'the forehead is not rust');
    for (const s of [-1, 1]) {
      assert(foxFaceAt(s * 6, -1).cream > 0.9, 'no cream cheek');
      assert(foxFaceAt(s * FOX_EYE[0], FOX_EYE[1]).dark > 0.9, 'no eye');
      const mid = [(FOX_EAR[0] + FOX_EAR[2]) / 2, (FOX_EAR[1] + FOX_EAR[3]) / 2];
      const ear = foxFaceAt(s * (mid[0] + 0.6), mid[1] + 0.6);
      assert((ear.ear === 1 || ear.inner === 1) && ear.head === 0, 'no ear above the head');
      // An ear comes to a point: it is narrower near its tip than at its root.
      const wide = (t: number) => {
        let n = 0;
        const cx = FOX_EAR[0] + (FOX_EAR[2] - FOX_EAR[0]) * t;
        const cy = FOX_EAR[1] + (FOX_EAR[3] - FOX_EAR[1]) * t;
        for (let k = -6; k <= 6; k += 0.25) if (foxFaceAt(s * (cx + k * 0.75), cy - k * 0.66).ear > 0.5) n++;
        return n;
      };
      assert(wide(0.85) < wide(0.45) && wide(0.85) > 0, 'the ear is not pointed');
      // And the ears stand well apart, either side of the ring: their tips are wider than the whole skull.
      assert(FOX_EAR[2] > FOX_SKULL[1] + 3, 'the ears do not stand out past the head');
    }
    assert(foxFaceAt(0, -FOX_CHIN + 1.3).dark === 1, 'no nose');
    // The muzzle narrows: the face is much wider at the eyes than at the nose.
    const across = (y: number) => { let n = 0; for (let x = -14; x <= 14; x += 0.25) if (foxFaceAt(x, y).head > 0.5) n++; return n; };
    assert(across(-FOX_CHIN + 1.5) < across(1.5) * 0.4, 'the muzzle does not narrow to the nose');
  });

  test('two foxes a side, each WHOLE and flat on its own side, as big as the room beside a sticker', () => {
    // The first Fox had one face to a side wrapped round a corner of the dice: at phone size it was "brown and
    // cream", not a fox. A face is now drawn for the triangle of room it sits in, nose to the corner.
    const seats = huddleSeats(FACE_FRAMES, true, FOX_SEAT, 20);
    assertEqual(seats.length, 12, 'foxes');
    const face = (lx: number, ly: number) => { const p = foxFaceAt(lx, ly, FOX_SCALE); return p.head > 0.5 || p.ear > 0.5; };
    const eyes = (lx: number, ly: number) => foxFaceAt(lx, ly, FOX_SCALE).dark > 0.5;
    for (const seat of seats) {
      const at = seated(seat, face, FOX_COLLAR);
      assert(at.off < 0.01, `${(at.off * 100).toFixed(1)}% of a fox is folded round the edge of its side`);
      assert(at.hidden < 0.06 && at.under === 0, `${(at.hidden * 100).toFixed(1)}% of a fox is under the collar, ${at.under} points under the sticker`);
      const dots = seated(seat, eyes, FOX_COLLAR);
      assert(dots.off === 0 && dots.hidden === 0 && dots.under === 0, 'an eye or the nose is not on the side');
      // Ear tip to ear tip it is over two fifths of the side.
      assert(FOX_EAR[2] * 2 * FOX_SCALE >= S * 0.42 && at.all / 4 > 230, `a fox covers only ${(at.all / 4).toFixed(0)} texels`);
    }
  });

  test('the coat is a rust: browner and duller than the Orange face, never near it', () => {
    const lab = toLab(skinById('fox').body);
    const orange = toLab(faceHex('Orange'));
    const chroma = (c: number[]) => Math.hypot(c[1], c[2]);
    assert(chroma(lab) < chroma(orange) * 0.7, `the coat's color is ${chroma(lab).toFixed(0)} strong, the Orange face's ${chroma(orange).toFixed(0)}`);
    assert(lab[0] < orange[0] - 18, 'the coat is as light as the Orange face');
    // And no texel of it, lit fur and faces included, comes within 25 of that face.
    let nearest = Infinity;
    for (let f = 0; f < 6; f++) {
      const px = side('fox', f);
      for (let i = 0; i < px.length; i += 3) nearest = Math.min(nearest, labGap(toLab(hexOf(px[i], px[i + 1], px[i + 2])), orange));
    }
    note(`fox: the nearest painted texel to the Orange face is ΔLab ${nearest.toFixed(1)} from it`);
    assert(nearest > 25, `a texel of the Fox is ΔLab ${nearest.toFixed(1)} from the Orange face`);
  });

  test('the Orange sticker sits in a broad dark collar on every side, never against the fur', () => {
    assert(FOX_COLLAR * RADIUS >= 3.3, 'the collar is under three texels wide');
    for (let face = 0; face < 6; face++) {
      const gap = bandGap(side('fox', face), 'Orange', 3);
      assert(gap > 55, `side ${face}: paint within three texels of the sticker is only ΔLab ${gap.toFixed(0)} from Orange`);
    }
  });

  test('the corners with no fox in them are the white tip of a brush, two to a side', () => {
    const skin = skinById('fox');
    const shell = shellSampler('fox', skin.body, skin.body);
    // The front side, +Z: its top right corner is (+,+,+), an even one.
    const tip = shell(60, 60);
    assert(tip[0] > 200 && tip[1] > 180 && tip[2] > 140, `the even corner of the front is ${tip.join()}, not cream`);
    assert(FOX_TIP > 10 && FOX_TIP < 18, 'the tip is a speck, or it crowds the foxes');
    const isCream = (r: number, g: number, b: number) => r > 205 && g > 180 && b > 140 && r - b < 80;
    for (let face = 0; face < 6; face++) {
      const px = side('fox', face);
      const cream = shareOutside(px, isCream);
      const rust = shareOutside(px, (r, g, b) => r > g * 1.35 && g > b * 1.2 && r > 90 && r < 230);
      assert(cream > 0.08 && cream < 0.35, `side ${face} is ${(cream * 100).toFixed(0)}% cream`);
      assert(rust > 0.4, `side ${face} is only ${(rust * 100).toFixed(0)}% rust`);
      // Cream in all four quarters: a tip in two, a fox's cheeks in the other two.
      assertEqual(quartersWith(px, isCream, 20).join(), '1,1,1,1', `side ${face}: cream by quarter`);
    }
  });
});

suite('shop dice C · Owl', () => {
  test('the feathers go round in whole rows, and a feather is one feather on both sides of an edge', () => {
    // Round a ring square to the line through two opposite corners: every feather of the row, each once.
    const cols = new Set<number>();
    let last = -1;
    let changes = 0;
    for (let k = 0; k < 720; k++) {
      const a = (k / 720) * Math.PI * 2;
      const P = [Math.cos(a) * 0.7071 + Math.sin(a) * 0.4082, -Math.cos(a) * 0.7071 + Math.sin(a) * 0.4082, -Math.sin(a) * 0.8165].map((v) => v * 30);
      const f = owlFeatherAt(P);
      cols.add(f.col);
      if (f.col !== last) changes++;
      last = f.col;
    }
    assertEqual(cols.size, OWL_ROUND, 'feathers in a row');
    assert(changes <= OWL_ROUND + 1, 'a feather comes round twice: the row does not join up');
    // A point on an edge is one point: the same feather from either side, all along three edges.
    for (let t = -30; t <= 30; t += 1.5) {
      for (const [A, B] of [[[H - 0.01, t, H], [H, t, H - 0.01]], [[t, H - 0.01, H], [t, H, H - 0.01]], [[-H + 0.01, t, -H], [-H, t, -H + 0.01]]]) {
        const a = owlFeatherAt(A);
        const b = owlFeatherAt(B);
        assert((a.row === b.row && a.col === b.col) || Math.abs(Math.abs(a.across) - 1) < 0.1 || a.down < 0.03 || b.down < 0.03, `the feather changes at the edge at ${t}`);
      }
    }
  });

  test('an eye is big, round and amber with a wide dark pupil and a spark: wide awake, not a glare', () => {
    const [ex, ey, er, pr] = OWL_EYE;
    for (const s of [-1, 1]) {
      assert(owlFaceAt(s * ex, ey).pupil === 1, 'no pupil');
      for (const a of [0.4, 1.9, 3.4, 5.0]) {
        const at = owlFaceAt(s * ex + Math.cos(a) * (er - 0.9), ey + Math.sin(a) * (er - 0.9));
        assert(at.eye === 1, 'the eye is not round');
      }
      assert(owlFaceAt(s * (ex + er + 0.9), ey).eye === 0, 'the eye has no edge');
    }
    // Round means no lid across the top: the amber reaches as high above the pupil as it does below it.
    assert(owlFaceAt(ex, ey + er - 0.7).eye === 1 && owlFaceAt(ex, ey - er + 0.7).eye === 1, 'a lid closes the eye: that is a glare');
    assert(pr / er > 0.45 && pr / er < 0.7, 'the pupil is a pinprick, or the whole eye');
    assert(owlFaceAt(ex - 1.35, ey + 1.25).spark > 0.9, 'no spark in the eye');
    // Big enough to read from across the board: nine texels of a side's sixty-four, each.
    assert(er * 2 * OWL_SCALE >= 9, `an eye is only ${(er * 2 * OWL_SCALE).toFixed(1)} texels across`);
    assert(owlFaceAt(0, -2.3).beak === 1, 'no beak');
  });

  test('every side has ONE owl, in a corner no other owl is in: a pair of eyes, never six in a ring', () => {
    // Two owls a side put three round a corner of the dice, and corner-on that was six amber eyes in a ring
    // round nothing: busy, and to a small child one creature with six eyes. One to a side, six corners, one each.
    const seats = soloSeats(FACE_FRAMES, OWL_SEAT, 18).map((s) => ({ ...s, rot: s.rot + Math.PI }));
    const discs = (lx: number, ly: number) => owlFaceAt(lx, ly, OWL_SCALE).eye > 0.5;
    for (const seat of seats) {
      const at = seated(seat, discs, 0.1);
      assert(at.off === 0 && at.hidden === 0 && at.under === 0, `an owl's eyes are not whole on its side (${(at.off * 100).toFixed(1)}% off it)`);
    }
    for (let face = 0; face < 6; face++) {
      const px = side('owl', face);
      const eyes = shareOutside(px, amber);
      const blue = shareOutside(px, (r, g, b) => b > r * 1.35 && b > g * 1.1 && b < 190);
      assert(eyes > 0.02, `side ${face} is only ${(eyes * 100).toFixed(1)}% amber: its eyes are specks`);
      assert(blue > 0.6, `side ${face} is only ${(blue * 100).toFixed(0)}% dusk blue`);
      // No amber nearer the sticker than the pale ring round it: an eye is never mistaken for part of a face color.
      const nearest = nearestToMiddle(px, amber);
      assert(nearest > RADIUS * 1.13 + 1, `side ${face}: amber ${nearest.toFixed(1)} texels from the middle, against the sticker`);
      // Amber in ONE quarter, and stars in the other three.
      assertEqual(quartersWith(px, amber, 60).reduce((a, b) => a + b, 0), 1, `side ${face}: quarters with eyes in them`);
      assertEqual(quartersWith(px, amber, 0).reduce((a, b) => a + b, 0), 1, `side ${face}: amber outside its owl's corner`);
      assertEqual(quartersWith(px, (r, g, b) => r > 225 && g > 215 && b > 190 && r > b + 15, 8).reduce((a, b) => a + b, 0), 3, `side ${face}: quarters with stars in them`);
    }
    // Across the whole dice no corner has more than one owl at it: every edge of a side with eyes by it has
    // none just over it. Measured on the sheet: the two sides of each of the strip's joins.
    const skin = skinById('owl');
    const shell = shellSampler('owl', skin.body, skin.body);
    for (const join of [64, 128, 192]) {
      for (const [y0, y1] of [[0, 20], [44, 64]]) {
        let left = 0;
        let right = 0;
        for (let y = y0; y < y1; y++) for (let k = 1; k <= 20; k++) {
          const a = shell(join - k, y);
          const b = shell(join + k - 1, y);
          if (amber(a[0], a[1], a[2])) left++;
          if (amber(b[0], b[1], b[2])) right++;
        }
        assert(left < 10 || right < 10, `two owls meet over the join at ${join}`);
      }
    }
  });
});

suite('shop dice C · Penguin', () => {
  test('a penguin is a black coat, a white belly and face, two eyes, an orange beak and two orange feet', () => {
    assert(penguinAt(0, 1).white === 1 && penguinAt(0, 1).body === 1, 'no white belly');
    for (const s of [-1, 1]) {
      const coat = penguinAt(s * 5.6, 3);
      assert(coat.body === 1 && coat.white === 0, 'no black coat beside the belly');
      assert(penguinAt(s * 2.25, 5.6).eye === 1, 'no eye');
      assert(penguinAt(s * 3.3, -3.4).orange === 1, 'no foot');
      assert(penguinAt(s * 2.3, 6.6).white === 1, 'no white round the eye');
    }
    // The black comes down in a peak between the eyes, and covers the crown.
    assert(penguinAt(0, 8.6).white === 0 && penguinAt(0, 8.6).body === 1, 'the crown is not black');
    assert(penguinAt(0, 3.3).orange === 1, 'no beak');
    assert(penguinAt(0, -8).body === 0 && penguinAt(11, 2).body === 0, 'the penguin has no outline');
  });

  test('each penguin stands WHOLE on its own side: crown, both eyes, beak and feet, none of it round the corner', () => {
    // At 1.35 times its size the bird's head was over the corner of the dice and it had no eyes.
    const seats = soloSeats(FACE_FRAMES, PENGUIN_SEAT, 18);
    const bird = (lx: number, ly: number) => { const p = penguinAt(lx, ly - PENGUIN_LIFT, PENGUIN_SCALE); return p.body > 0.5 || p.orange > 0.5; };
    const face = (lx: number, ly: number) => { const p = penguinAt(lx, ly - PENGUIN_LIFT, PENGUIN_SCALE); return p.eye > 0.5 || p.orange > 0.5; };
    for (const seat of seats) {
      const at = seated(seat, bird, 0.1);
      assert(at.off < 0.01, `${(at.off * 100).toFixed(1)}% of a penguin is folded round the edge of its side`);
      assert(at.hidden < 0.03 && at.under === 0, `${(at.hidden * 100).toFixed(1)}% of a penguin is under the ring`);
      const parts = seated(seat, face, 0.1);
      assert(parts.off === 0 && parts.hidden === 0 && parts.under === 0, 'an eye, the beak or a foot is not on the side');
      assert(PENGUIN_SCALE >= 1.15 && at.all / 4 > 170, `a penguin covers only ${(at.all / 4).toFixed(0)} texels`);
    }
  });

  test('a snowflake has six arms', () => {
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      assert(snowflake(Math.cos(a) * PENGUIN_FLAKE * 0.9, Math.sin(a) * PENGUIN_FLAKE * 0.9, PENGUIN_FLAKE) < 0.3, `no arm at ${k * 60} degrees`);
      const between = a + Math.PI / 6;
      assert(snowflake(Math.cos(between) * PENGUIN_FLAKE * 0.4, Math.sin(between) * PENGUIN_FLAKE * 0.4, PENGUIN_FLAKE) > 0.9, `the arms run together at ${k * 60 + 30} degrees`);
    }
    assert(snowflake(PENGUIN_FLAKE * 1.3, 0, PENGUIN_FLAKE) > 1, 'an arm has no end');
  });

  test('every side is a black coat with a penguin on an ice floe, and orange only on the bird', () => {
    assert(PENGUIN_ICE >= 17 && PENGUIN_ICE <= 24, 'the floe is a speck, or half the side');
    const orange = (r: number, g: number, b: number) => r > 200 && g > 130 && g < 200 && b < 110;
    for (let face = 0; face < 6; face++) {
      const px = side('penguin', face);
      const black = shareOutside(px, (r, g, b) => r < 75 && g < 80 && b < 100);
      const ice = shareOutside(px, (r, g, b) => b > 200 && g > 170 && r > 100 && r < 240 && b > r + 8);
      const belly = shareOutside(px, white);
      const beak = shareOutside(px, orange);
      assert(black > 0.35, `side ${face} is only ${(black * 100).toFixed(0)}% black: not a tuxedo`);
      assert(ice > 0.12, `side ${face} is only ${(ice * 100).toFixed(0)}% ice`);
      assert(belly > 0.03, `side ${face} has no white belly (${(belly * 100).toFixed(1)}%)`);
      assert(beak > 0.004 && beak < 0.05, `side ${face} is ${(beak * 100).toFixed(2)}% orange`);
      const nearest = nearestToMiddle(px, orange);
      assert(nearest > RADIUS * 1.13 + 1, `side ${face}: orange ${nearest.toFixed(1)} texels from the middle, against the sticker`);
    }
  });
});

/* The Penguin's frost (dicePenguin.ts). */

const HALF_DIE = TUNING.dieSize / 2;
const FRAME = 1 / 60;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF_DIE, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}
function run(fx: DieEffect, dice: DieSample[], seconds: number, from = 0): void {
  for (let t = from; t < from + seconds; t += FRAME) fx.update(FRAME, t, dice, 1000);
}
/** Drop dice 0 from a height onto (x, z), one frame at a time. */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number): void {
  const d = dice[0];
  d.x = x;
  d.z = z;
  d.moving = true;
  for (let y = 2.5; y > HALF_DIE; y -= 0.15) {
    d.y = y;
    d.vy = -8;
    fx.update(FRAME, 0, dice, 1000);
  }
  d.y = HALF_DIE;
  d.vy = 0;
  fx.update(FRAME, 0, dice, 1000);
}
/** Live particles as [x, y, z], of one kind or of every kind, read straight out of the pool. */
function live(pool: ParticlePool, kind?: number): [number, number, number][] {
  const p = pool as unknown as { capacity: number; life: Float32Array; kind: Uint8Array; pos: Float32Array };
  const out: [number, number, number][] = [];
  for (let i = 0; i < p.capacity; i++) {
    if (p.life[i] >= 0 && (kind === undefined || p.kind[i] === kind)) out.push([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]);
  }
  return out;
}

suite('shop dice C · the Penguin\'s frost', () => {
  test('it is a light one: a small pool, no kind of particle of its own, nothing but its own files', () => {
    assert(TUNING.penguin.particles <= 260, `a pool of ${TUNING.penguin.particles}: the season dice use 360 to 520, and this is a shop dice`);
    const source = readFileSync('src/dice/dicePenguin.ts', 'utf8');
    const kinds = new Set(source.match(/Kind\.\w+/g));
    assertEqual([...kinds].sort().join(), 'Kind.Flake,Kind.Glint,Kind.Shard', 'the kinds it spawns');
  });

  test('snow comes off a rolling dice and nothing off one at rest', () => {
    const fx = new DicePenguin(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    fx.thrown();
    run(fx, rolling, 0.5);
    assert(live(fx.pool, Kind.Flake).length > 4, 'a tumbling dice sheds no snow');
    const still = new DicePenguin(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a dice at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('a puff and chips of ice where it lands, born outside the dice, and NOTHING once it rests', () => {
    const fx = new DicePenguin(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    const chips = live(fx.pool, Kind.Shard);
    assert(chips.length >= TUNING.penguin.chipCount * 0.8, 'no chips of ice where the dice came down');
    for (const [x, y, z] of chips) assert(Math.hypot(x, z) >= HALF_DIE * 1.05 && y < HALF_DIE, 'a chip is born on the dice, or above its middle');
    dice[0].moving = false;
    // What was shed on the way down has a moment to clear; after it nothing may sit over the face that is the roll.
    run(fx, dice, 1.5);
    const over = live(fx.pool).filter(([x, y, z]) => Math.hypot(x, z) < HALF_DIE * 0.9 && y > HALF_DIE + 0.02).length;
    assertEqual(over, 0, 'something is sitting over the face on top, which is the roll');
    // And a dice at rest sheds nothing at all: two seconds later the air is empty.
    run(fx, dice, 2, 1.5);
    assertEqual(live(fx.pool).length, 0, 'a dice at rest is still shedding');
    fx.dispose();
  });

  test('snow off the other dice never hangs between the camera and the roll of a dice that has stopped', () => {
    /*
      The first dice is at rest, showing its roll. The second flies low
      over it, shedding snow and glints, which hang where they are
      left: for most of a second they would lie across the face that is
      the roll. Whatever is in the camera's line to that face is gone
      in five frames (ParticlePool.clearOver, as the Big Top and the
      Ice Cream do it), and the rest are left alone.
    */
    const inTheLine = (points: [number, number, number][]) => points.filter(([x, y, z]) => {
      const over = y - HALF_DIE * 2;
      if (over <= 0) return false;
      const across = Math.max(0, Math.abs(x) - over * LEAN_SIDE);
      const along = z > 0 ? Math.max(0, z - over * LEAN_FORE) : -z;
      return Math.hypot(across, along) < HALF_DIE;
    }).length;
    const fx = new DicePenguin(2);
    const dice = [die(0, 0), die(-1.6, 0.1, true)];
    dice[1].y = 1.6;
    dice[1].vx = 4;
    fx.thrown();
    let passed = 0;
    let most = 0;
    for (let t = 0; t < 0.8; t += FRAME) {
      dice[1].x += dice[1].vx * FRAME;
      fx.update(FRAME, t, dice, 1000);
      passed = Math.max(passed, inTheLine(live(fx.pool)));
      most = Math.max(most, live(fx.pool).length);
    }
    assert(passed > 0, 'the test no longer sheds snow over the dice at rest: it proves nothing');
    assert(most > 8, 'the dice in the air sheds nothing');
    // The flying dice is past and far away: five frames on, the line to the roll is clear, and snow elsewhere is still falling.
    const far = live(fx.pool).filter(([x]) => x > 1).length;
    dice[1].moving = false;
    dice[1].y = HALF_DIE;
    run(fx, dice, TUNING.penguin.clearSeconds + 2 * FRAME, 0.8);
    assertEqual(inTheLine(live(fx.pool)), 0, 'snow from the other dice is lying across the roll');
    assert(far > 0, 'the test leaves no snow anywhere else to compare');
    assert(TUNING.penguin.clearSeconds <= 5 * FRAME, 'the roll is hidden for more than five frames');
    // The same lean the Big Top keeps clear of, which diceCircus.test.ts holds against the butterflies' and the camera.
    assertEqual(LEAN_FORE, CIRCUS_FORE, 'the lean toward the camera is not the Big Top\'s');
    assertEqual(LEAN_SIDE, CIRCUS_SIDE, 'the lean to the sides is not the Big Top\'s');
    fx.dispose();
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = new DicePenguin(1);
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool, Kind.Glint).length, TUNING.penguin.farewell, 'the farewell');
    run(fx, [die(1, -1, true)], 1);
    assertEqual(live(fx.pool, Kind.Flake).length, 0, 'a sunk dice is still shedding snow');
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    run(fx, [d], 0.5);
    assert(live(fx.pool, Kind.Flake).length > 0, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the dice is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('the pool never grows, whatever is asked of it', () => {
    const fx = new DicePenguin(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, TUNING.penguin.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= TUNING.penguin.particles, 'the pool grew');
    fx.dispose();
  });
});
