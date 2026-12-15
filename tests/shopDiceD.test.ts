import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { BLURB_MAX, DIE_BLURBS } from '../src/game/itemBlurbs';
import { TUNING } from '../src/game/tuning';
import { DiceCircus, LEAN_FORE as CIRCUS_FORE, LEAN_SIDE as CIRCUS_SIDE } from '../src/dice/diceCircus';
import { DiceIceCream, LEAN_FORE, LEAN_SIDE } from '../src/dice/diceIceCream';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { cardSquare, dieFacePixels, FACE_FRAMES, PatternId, shellSampler, STICKER_FRACTION } from '../src/dice/patterns';
import { AVOCADO_LEAN, AVOCADO_SEAT, AVOCADO_SHAPE, AVOCADO_STONE, avocadoAt } from '../src/dice/paintAvocado';
import { cherriesAt, ICECREAM_CHERRY, ICECREAM_CONE, ICECREAM_PAIR_SEAT, ICECREAM_SCOOPS, ICECREAM_SEAT, iceCreamAt } from '../src/dice/paintIceCream';
import { PANCAKES_BERRIES, PANCAKES_BUTTER, PANCAKES_CAKE, PANCAKES_DRIPS, PANCAKES_HIGH, PANCAKES_RIM, PANCAKES_SEAT, pancakesAt } from '../src/dice/paintPancakes';
import { PRETZEL_BELLY, PRETZEL_DIAMOND, PRETZEL_KNOT, PRETZEL_ROPE, PRETZEL_SALT, PRETZEL_SEATS, PRETZEL_SPILL, pretzelAt, pretzelCloth, pretzelSeat } from '../src/dice/paintPretzel';
import { TACO_CHEESE, TACO_CHIP, TACO_CHIP_SEAT, TACO_DIP, TACO_SEAT, TACO_SHELL, TACO_TOMATO, tacoAt } from '../src/dice/paintTaco';
import { cornerSeats, huddleSeats } from '../src/dice/shopPaintKitC';
import type { Seat } from '../src/dice/shopPaintKitC';
import { box, gingham, leanSeats, pear, Rope, ruled, wedge } from '../src/dice/shopPaintKitD';

/*
  Five things to eat for the coin shelf, the second shop round (14 Dec
  2026): Pretzel, Avocado, Taco, Pancakes and Ice Cream. Each is a
  painter in its own file, which the game's own color test (it reads
  patterns.ts) cannot see: so the color rule is held here, with what
  makes each dice the food it is named. The Ice Cream alone does
  something (diceIceCream.ts: sprinkles), and that is held here too.

  The rule the five were built to, from the review of the animals before
  them: a picture folded over an edge or wrapped round a corner is a
  blob on a phone. So every one of these is measured lying WHOLE on its
  own side, clear of the ring round the sticker, and big.

  PRICES ARE NOT PINNED. The whole shelf is priced in one pass after
  this round, so these tests say only that each has a price at all.
*/

const IDS = ['pretzel', 'avocado', 'taco', 'pancakes', 'icecream'] as const;
const FILES = ['shopPaintKitD', 'paintPretzel', 'paintAvocado', 'paintTaco', 'paintPancakes', 'paintIceCream'];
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
/** The nearest any texel of a whole dice comes to one face's color, in ΔLab. */
function dieGap(id: string, faceLabel: string): number {
  const face = toLab(faceHex(faceLabel));
  const seen = new Set<number>();
  let nearest = Infinity;
  for (let f = 0; f < 6; f++) {
    const px = side(id, f);
    for (let i = 0; i < px.length; i += 3) {
      const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
      if (seen.has(key)) continue;
      seen.add(key);
      nearest = Math.min(nearest, labGap(toLab(hexOf(px[i], px[i + 1], px[i + 2])), face));
    }
  }
  return nearest;
}
/**
 * Where a drawing seated on a side falls: of the points it covers, the share off the edge of its own side (folded
 * round onto a neighbor), the share hidden under the ring round the sticker, how many lie under the sticker itself,
 * and how wide and tall it is in its own frame. `covers` is the drawing in its own frame, at the size it is on the dice.
 */
function seated(seat: Seat, covers: (lx: number, ly: number) => boolean, ringWidth: number): { off: number; hidden: number; under: number; all: number; wide: number; tall: number } {
  const c = Math.cos(seat.rot);
  const n = Math.sin(seat.rot);
  let all = 0;
  let off = 0;
  let hidden = 0;
  let under = 0;
  let x0 = 99;
  let x1 = -99;
  let y0 = 99;
  let y1 = -99;
  for (let ly = -26; ly <= 26; ly += 0.5) for (let lx = -26; lx <= 26; lx += 0.5) {
    if (!covers(lx, ly)) continue;
    all++;
    x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly);
    const u = seat.u + lx * c - ly * n;
    const v = seat.v + lx * n + ly * c;
    const d = Math.hypot(u, v);
    if (Math.abs(u) > H || Math.abs(v) > H) off++;
    else if (d < RADIUS) under++;
    else if (d < RADIUS * (1.02 + ringWidth)) hidden++;
  }
  return { off: off / all, hidden: hidden / all, under, all, wide: x1 - x0, tall: y1 - y0 };
}
/** How many texels OUTSIDE the sticker's ring `is` is true of, in each of a side's four quarters. */
function byQuarter(px: number[], is: (r: number, g: number, b: number) => boolean): number[] {
  const out: number[] = [];
  for (const [qx, qy] of [[0, 0], [32, 0], [0, 32], [32, 32]]) {
    let n = 0;
    for (let y = qy; y < qy + 32; y++) for (let x = qx; x < qx + 32; x++) {
      if (Math.hypot(x - 31.5, y - 31.5) < RADIUS * 1.22) continue;
      const i = (y * S + x) * 3;
      if (is(px[i], px[i + 1], px[i + 2])) n++;
    }
    out.push(n);
  }
  return out;
}
/** Which of a side's four quarters have more than `least` such texels. */
const quartersWith = (px: number[], is: (r: number, g: number, b: number) => boolean, least: number): number[] => byQuarter(px, is).map((n) => (n > least ? 1 : 0));
const diagonal = (q: number[]) => q.join() === '1,0,0,1' || q.join() === '0,1,1,0';

suite('shop dice D · five things to eat for the coin shelf', () => {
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
      // Only the Ice Cream does anything.
      assertEqual(skin.effect, id === 'icecream' ? 'icecream' : undefined, `${id}'s effect`);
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
      assert(file === 'shopPaintKitD' || hexes.length >= 9, `${file} names only ${hexes.length} colors`);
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

  test('every shelf card has the food in its middle, where the dice has only a plain plate', () => {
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

  test('every piece of food lies WHOLE and flat on its own side, clear of the sticker, and is big', () => {
    // The lesson of the animals before these: folded over an edge or round a corner, a picture is a blob on a phone.
    const pieces: [string, Seat[], (lx: number, ly: number) => boolean, number, number, number][] = [
      // The Pretzel is dealt differently to every side, so it is measured seat by seat in its own suite below.
      ['avocado', [...leanSeats(FACE_FRAMES, true, AVOCADO_SEAT, AVOCADO_LEAN, 21), ...leanSeats(FACE_FRAMES, false, AVOCADO_SEAT, AVOCADO_LEAN, 21)], (x, y) => avocadoAt(x, y).edge < 0, 0.13, 25, 270],
      ['taco', huddleSeats(FACE_FRAMES, true, TACO_SEAT, 18), (x, y) => tacoAt(x, y).edge < 0, 0.12, 22.5, 260],
      ['tortilla chip', cornerSeats(FACE_FRAMES, false, TACO_CHIP_SEAT, 12).map((s) => ({ ...s, rot: s.rot + 0.42 })), (x, y) => wedge(x, y, TACO_CHIP, 1.3) < 0, 0.12, 13, 95],
      ['pancakes', cornerSeats(FACE_FRAMES, true, PANCAKES_SEAT, 16), (x, y) => pancakesAt(x, y).edge < 0, 0.13, 20, 240],
      ['ice cream', huddleSeats(FACE_FRAMES, true, ICECREAM_SEAT, 18), (x, y) => iceCreamAt(x, y).edge < 0, 0.15, 26, 270],
      ['cherries', cornerSeats(FACE_FRAMES, false, ICECREAM_PAIR_SEAT, 16), (x, y) => cherriesAt(x, y).edge < 0, 0.15, 19, 150],
    ];
    for (const [name, seats, covers, ringWidth, across, area] of pieces) {
      assert(seats.length === 12 || seats.length === 24, `${name}: ${seats.length} seats`);
      for (let f = 0; f < 6; f++) assertEqual(seats.filter((s) => s.face === f).length, seats.length / 6, `${name} on side ${f}`);
      for (const seat of seats) {
        const at = seated(seat, covers, ringWidth);
        assert(at.off < 0.005, `${(at.off * 100).toFixed(1)}% of a ${name} is folded round the edge of its side`);
        assert(at.hidden < 0.03 && at.under === 0, `${(at.hidden * 100).toFixed(1)}% of a ${name} is under the ring, ${at.under} points under the sticker`);
        assert(Math.max(at.wide, at.tall) >= across, `a ${name} is only ${Math.max(at.wide, at.tall).toFixed(1)} texels across`);
        assert(at.all / 4 > area, `a ${name} covers only ${(at.all / 4).toFixed(0)} texels`);
      }
      const at = seated(seats[0], covers, ringWidth);
      note(`${name}: ${at.wide.toFixed(1)} by ${at.tall.toFixed(1)} texels, ${(at.all / 4).toFixed(0)} of them covered`);
    }
  });

  test('the shapes, the rope and the cloth of the kit do what they say', () => {
    // A box, a pear and a wedge are negative inside and positive outside.
    assert(box(0, 0, 5, 3, 1) < 0 && box(5.5, 0, 5, 3, 1) > 0 && box(4.9, 2.9, 5, 3, 1) > 0, 'a box');
    assert(pear(0, 0, 10, 6, 2) < 0 && pear(5, 10, 10, 6, 2) > 0 && pear(1.5, 10, 10, 6, 2) < 0 && pear(5, 0, 10, 6, 2) < 0, 'a pear');
    assert(wedge(0, 0, 5) < 0 && wedge(0, -5.5, 5) > 0 && wedge(0, 8, 5) < 0 && wedge(6, 4, 5) > 0, 'a wedge');
    // A rope goes through every point it is given.
    const rope = new Rope([[0, 0], [4, 3], [8, 0], [12, -3]]);
    for (const [x, y] of [[0, 0], [4, 3], [8, 0], [12, -3]]) assert(rope.near(x, y).d < 0.01, `the rope misses ${x}, ${y}`);
    assert(rope.near(4, 8).d > 4.5, 'the rope is where it should not be');
    // Seats that lean all turn the same way round on a side: a pinwheel.
    const seats = leanSeats(FACE_FRAMES, true, 22, 2, 20);
    assertEqual(seats.length, 12, 'leaning seats');
    for (const s of seats) {
      const out = Math.atan2(s.v, s.u);
      const up = s.rot + Math.PI / 2;
      assert(Math.abs(Math.sin(up - out - 2)) < 1e-9 && Math.cos(up - out - 2) > 0, 'a seat does not lean by what it was told');
    }
    // Gingham: 0, 1 or 2 dark threads on a side, and the same number either side of an edge.
    const counts = new Set<number>();
    for (let u = -31.5; u < 32; u += 1) for (let v = -31.5; v < 32; v += 1) counts.add(Math.round(gingham([u, v, H])));
    assertEqual([...counts].sort().join(), '0,1,2', 'threads crossing on a side');
    for (let t = -31.5; t < 32; t += 1) {
      for (const s of [-1, 1]) {
        assert(Math.abs(gingham([s * 31.99, t, s * H]) - gingham([s * H, t, s * 31.99])) < 1e-6, `the check breaks at the edge at ${t}`);
        assert(Math.abs(ruled([s * 31.99, t, s * H]) - ruled([s * H, t, s * 31.99])) < 1e-6, `the ruling breaks at the edge at ${t}`);
      }
    }
    // The coordinate that IS the side rules nothing: no side is one solid line.
    assertEqual(ruled([1, 1, H]), 0, 'a whole side is ruled');
    assert(ruled([4, 1, H]) > 0.9, 'no line where one should be');
  });
});

suite('shop dice D · Pretzel', () => {
  // Repainted on 15 Dec 2026 as "Pretzel Stand", the take David picked: golden pretzels on a blue-and-white diamond cloth.
  const CRUST = (r: number, g: number, b: number) => r > g * 1.25 && g > b * 1.25 && r < 235 && r + g + b < 470;
  const SKY = (r: number, g: number, b: number) => b > 190 && b - r > 45 && b - r < 130 && g > r;
  const WHITE = (r: number, g: number, b: number) => r > 195 && g > 210 && b > 225 && b - r < 45;

  test('a pretzel is one rope tied the way a pretzel is: a fat belly, two loops, thin arms crossed in a twist, three holes', () => {
    // The rope covers every point of the knot, as thick as the knot says it is there.
    for (const [x, y, r] of PRETZEL_KNOT) assert(pretzelAt(x, y).edge < -r * 0.8, `no dough at ${x}, ${y}`);
    // The two ends are the first and last points, pressed onto the belly either side of the middle, below the crossing.
    const first = PRETZEL_KNOT[0];
    const last = PRETZEL_KNOT[PRETZEL_KNOT.length - 1];
    assert(first[0] < -3 && last[0] > 3 && Math.abs(first[1] - last[1]) < 0.01, 'the ends are not either side of the middle');
    const bottom = Math.min(...PRETZEL_KNOT.map((k) => k[1]));
    const top = Math.max(...PRETZEL_KNOT.map((k) => k[1]));
    assert(first[1] < bottom + (top - bottom) * 0.35, 'the ends are not down on the belly');
    assert(pretzelAt(first[0], first[1] - first[2] - 0.6).edge < 0, 'the end is not pressed onto the belly: there is cloth under it');
    // The belly is fat and the arms thin, as a pretzel is rolled.
    assert(PRETZEL_BELLY > PRETZEL_ROPE * 1.4, 'the belly is no fatter than the arms');
    // The arms cross: where they do, both cover the point, and one lies over the other.
    const cross = pretzelAt(0, 1.17);
    assert(cross.parts[0].edge < -1 && cross.parts[2].edge < -1, 'the arms do not cross');
    assert(cross.below !== null && cross.top !== cross.below, 'at the crossing neither arm is on top');
    // Three holes, wide enough to show the cloth through them on a phone: one in each loop and one under the crossing.
    for (const [x, y, open] of [[-5.5, 0.7, 1.8], [5.5, 0.7, 1.8], [0, -3.7, 1.1]]) assert(pretzelAt(x, y).edge > open, `no hole at ${x}, ${y}`);
    // It is symmetric, and wider across its loops than it is tall.
    for (const [x, y] of [[3, 2], [9, -1], [5, -6], [11, 3], [2, -8]]) assert(Math.abs(pretzelAt(x, y).edge - pretzelAt(-x, y).edge) < 0.2, 'the knot is lopsided');
    assert(pretzelAt(11.5, 2).edge < 0 && pretzelAt(0, 6).edge > 0 && pretzelAt(0, -9.6).edge < 0, 'it is not wider than it is tall');
    // Salt: a few coarse grains, each ON the rope.
    assert(PRETZEL_SALT.length >= 4 && PRETZEL_SALT.length <= 8, 'salt');
    let grains = 0;
    for (let y = -12; y <= 8; y += 0.25) for (let x = -14; x <= 14; x += 0.25) {
      const p = pretzelAt(x, y);
      if (p.salt > 0.9) { grains++; assert(p.edge < 0.4, 'a grain of salt is off the pretzel'); }
    }
    assert(grains > PRETZEL_SALT.length * 20, 'the salt is specks');
  });

  test('every pretzel lies WHOLE and flat on its own side, clear of the sticker, and the big ones are big', () => {
    for (const p of PRETZEL_SEATS) {
      assert(p.scale >= 0.75 && p.scale <= 1.05, `a pretzel at scale ${p.scale}`);
      // Measured against the kit's full-width ring (0.13), which is what the painter draws round the sticker.
      const at = seated(pretzelSeat(p), (x, y) => pretzelAt(x, y, p.scale).edge < 0, 0.13);
      const name = `the pretzel on side ${p.face} at ${p.su}, ${p.sv}`;
      assert(at.off < 0.005, `${(at.off * 100).toFixed(1)}% of ${name} is folded round the edge of its side`);
      assert(at.hidden < 0.03 && at.under === 0, `${(at.hidden * 100).toFixed(1)}% of ${name} is under the ring, ${at.under} points under the sticker`);
      // As big as a corner beside the full ring holds: about 24 texels across and 17 tall, a third of the side.
      assert(Math.max(at.wide, at.tall) >= 23 * p.scale && Math.min(at.wide, at.tall) >= 15 * p.scale, `${name} is only ${Math.max(at.wide, at.tall).toFixed(1)} texels across`);
      assert(at.all / 4 > 230 * p.scale * p.scale, `${name} covers only ${(at.all / 4).toFixed(0)} texels`);
    }
    const big = seated(pretzelSeat(PRETZEL_SEATS[0]), (x, y) => pretzelAt(x, y, PRETZEL_SEATS[0].scale).edge < 0, 0.13);
    note(`a big pretzel: ${big.wide.toFixed(1)} by ${big.tall.toFixed(1)} texels, ${(big.all / 4).toFixed(0)} of them covered`);
  });

  test('no two sides are dealt the same: how many pretzels, which corners, how big and how turned all vary', () => {
    // David, of the Fireworks: "make sure not every side is identical".
    const deals = [0, 1, 2, 3, 4, 5].map((f) => PRETZEL_SEATS.filter((p) => p.face === f));
    for (let f = 0; f < 6; f++) {
      // Never a bare side and never a crowd: one to three, at least one of them big, each in a corner of its own, a corner left bare.
      assert(deals[f].length >= 1 && deals[f].length <= 3, `side ${f} has ${deals[f].length} pretzels`);
      assert(deals[f].some((p) => p.scale >= 1), `side ${f} has no big pretzel`);
      assert(deals[f].filter((p) => p.scale >= 1).length <= 2, `side ${f} is crowded with big knots again`);
      assertEqual(new Set(deals[f].map((p) => `${p.su},${p.sv}`)).size, deals[f].length, `side ${f}: two pretzels in one corner`);
    }
    // What a side is dealt, however it is turned or flipped: how big its pretzels are, and whether its big ones are across from each other.
    const dealt = deals.map((d) => {
      const bigs = d.filter((p) => p.scale >= 1);
      const across = bigs.length === 2 && bigs[0].su === -bigs[1].su && bigs[0].sv === -bigs[1].sv;
      return `${d.map((p) => (p.scale >= 1 ? 'B' : p.scale >= 0.86 ? 'm' : 's')).sort().join('')}${bigs.length === 2 ? (across ? ' across' : ' beside') : ''}`;
    });
    note(`the six sides: ${dealt.join(' | ')}`);
    assert(new Set(dealt).size >= 5, `only ${new Set(dealt).size} different deals on six sides`);
    assert(new Set(deals.map((d) => d.length)).size >= 3, 'every side has the same number of pretzels');
    assert(new Set(PRETZEL_SEATS.map((p) => p.turn.toFixed(2))).size >= 8, 'the pretzels are all turned the same way');
    assert(PRETZEL_SEATS.some((p) => p.turn > 0.15) && PRETZEL_SEATS.some((p) => p.turn < -0.15), 'no pretzel is turned much');
    // And the paint agrees: lay any side over any other, turned and flipped every way, and a good part of it is different.
    const sides = [0, 1, 2, 3, 4, 5].map((f) => side('pretzel', f));
    let nearest = 1;
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
      for (let way = 0; way < 8; way++) {
        let differ = 0;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          let [tx, ty] = way & 4 ? [y, x] : [x, y];
          if (way & 1) tx = S - 1 - tx;
          if (way & 2) ty = S - 1 - ty;
          const i = (y * S + x) * 3;
          const j = (ty * S + tx) * 3;
          if (Math.abs(sides[a][i] - sides[b][j]) + Math.abs(sides[a][i + 1] - sides[b][j + 1]) + Math.abs(sides[a][i + 2] - sides[b][j + 2]) > 90) differ++;
        }
        nearest = Math.min(nearest, differ / (S * S));
      }
    }
    note(`the two most alike sides, laid over each other the best way, differ over ${(nearest * 100).toFixed(1)}% of a side`);
    assert(nearest > 0.035, `two sides differ over only ${(nearest * 100).toFixed(1)}% of a side`);
  });

  test('the shell is a blue-and-white diamond cloth that turns every edge, and its blue is a soft sky blue far from the Blue face', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('pretzel', face);
      const sky = shareOutside(px, SKY);
      const white = shareOutside(px, WHITE);
      const crust = shareOutside(px, CRUST);
      const salt = shareOutside(px, (r, g, b) => r > 245 && g > 240 && b > 225 && r >= b);
      assert(sky > 0.2 && sky < 0.5, `side ${face} is ${(sky * 100).toFixed(0)}% blue`);
      assert(white > 0.1, `side ${face} is only ${(white * 100).toFixed(0)}% white`);
      // The brown is the pretzels alone: enough to see on a side with one, and nowhere near the brown cube the first one was (it was half crust).
      assert(crust > 0.06 && crust < 0.4, `side ${face} is ${(crust * 100).toFixed(0)}% crust`);
      assert(salt > 0.002, `side ${face} has no salt on it (${(salt * 100).toFixed(2)}%)`);
      if (face === 0) note(`side 0: ${(sky * 100).toFixed(0)}% blue, ${(white * 100).toFixed(0)}% white, ${(crust * 100).toFixed(0)}% crust`);
    }
    // A diamond is a square stood on its corner: its middle is blue, the middle of the white between four is white.
    assertEqual(H % PRETZEL_DIAMOND, 0, 'a diamond does not sit on every corner');
    assert(pretzelCloth(H, H) > 0.99 && Math.abs(pretzelCloth(H - PRETZEL_DIAMOND, H)) < 1e-9 && pretzelCloth(H - PRETZEL_DIAMOND, H - PRETZEL_DIAMOND) < -0.99, 'the diamonds are not where they should be');
    // The cloth is measured the same from both sides of an edge, whichever way the two sides are turned to each other.
    for (let t = -31.5; t < 32; t += 1) {
      const here = pretzelCloth(H, t);
      for (const there of [pretzelCloth(t, H), pretzelCloth(-H, t), pretzelCloth(t, -H), pretzelCloth(H, -t), pretzelCloth(-t, H)]) {
        assert(Math.abs(here - there) < 1e-9, `the diamonds break at the edge at ${t}`);
      }
    }
    // Every texel of the whole dice, mixed or not, against the two faces a blue could be taken for.
    const blue = dieGap('pretzel', 'Blue');
    const purple = dieGap('pretzel', 'Purple');
    note(`the nearest any texel comes to the Blue face is ΔLab ${blue.toFixed(0)}, to the Purple face ${purple.toFixed(0)}`);
    assert(blue > 60, `a texel is ΔLab ${blue.toFixed(0)} from the Blue face`);
    assert(purple > 35, `a texel is ΔLab ${purple.toFixed(0)} from the Purple face`);
    // The shell's own color is the pale cloth: far paler than the Cookie and the Gingerbread, which are brown all over.
    const lab = toLab(skinById('pretzel').body);
    assert(lab[0] > 88, 'the shell is not pale cloth');
    for (const other of ['cookie', 'gingerbread']) assert(lab[0] > toLab(skinById(other).body)[0] + 12, `the cloth is as dark as the ${other}`);
  });

  test('the color spot stays clear: a pale ring round it, no pretzel or salt on the ring, and loose salt never in a heap', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('pretzel', face);
      // The ring's own band: pale all the way round, never crust.
      let dark = 0;
      let band = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - 31.5, y - 31.5);
        if (d < RADIUS * 1.03 + 0.4 || d > RADIUS * 1.12 - 0.5) continue;
        band++;
        const i = (y * S + x) * 3;
        assert(!CRUST(px[i], px[i + 1], px[i + 2]), `side ${face}: crust on the ring`);
        if (toLab(hexOf(px[i], px[i + 1], px[i + 2]))[0] < 55) dark++;
      }
      assert(band > 60 && dark === 0, `side ${face}: ${dark} of ${band} texels of the ring are dark`);
    }
    for (const [face, u, v, half] of PRETZEL_SPILL) {
      assert(half <= 1.1, 'a loose grain of salt is a lump');
      assert(Math.hypot(u, v) - half * 1.5 > RADIUS * 1.12 + 1 && Math.max(Math.abs(u), Math.abs(v)) + half < H, `a loose grain on side ${face} is on the ring or off the side`);
      // Alone: three white dots together in a corner of a dice are pips, and this game has none.
      const near = PRETZEL_SPILL.filter((g) => g[0] === face && Math.hypot(g[1] - u, g[2] - v) < 14).length;
      assertEqual(near, 1, `loose salt on side ${face} is in a heap`);
      // And not under a pretzel.
      for (const p of PRETZEL_SEATS.filter((q) => q.face === face)) {
        const seat = pretzelSeat(p);
        const c = Math.cos(seat.rot);
        const n = Math.sin(seat.rot);
        const lx = (u - seat.u) * c + (v - seat.v) * n;
        const ly = -(u - seat.u) * n + (v - seat.v) * c;
        assert(pretzelAt(lx, ly, p.scale).edge > 2, `a loose grain on side ${face} is under a pretzel`);
      }
    }
    assert(PRETZEL_SPILL.length >= 6 && PRETZEL_SPILL.length <= 18, 'loose salt');
  });

  test('the pretzels are shaded, not flat: a lit crust, a dark underside, a shine, and a shadow thrown on the cloth', () => {
    // David turns down looks that are "too flat and cartoony".
    for (let face = 0; face < 6; face++) {
      const px = side('pretzel', face);
      let lit = 0;
      let deep = 0;
      let shine = 0;
      let shadow = 0;
      for (let i = 0; i < px.length; i += 3) {
        // Outside the ring: the plate under the sticker is nobody's shadow.
        if (Math.hypot(((i / 3) % S) - 31.5, Math.floor(i / 3 / S) - 31.5) < RADIUS * 1.22) continue;
        const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
        if (CRUST(r, g, b)) {
          const L = toLab(hexOf(r, g, b))[0];
          if (L > 60) lit++;
          if (L < 33) deep++;
        }
        // The wet shine: pale and warm, on the crust.
        if (r > 225 && g > 175 && g < 232 && b > 110 && b < 200 && r - b > 40) shine++;
        // A shadow on the cloth: blue-grey and not brown, darker than the deepest blue or far greyer than the white.
        if (b > r + 12 && b >= g && r + g + b > 200 && (r + g + b < 440 || (r + g + b < 520 && b - r < 60))) shadow++;
      }
      if (face === 4) note(`side 4: ${lit} lit texels of crust, ${deep} dark ones, ${shine} of shine, ${shadow} of shadow on the cloth`);
      assert(lit > 25 && deep > 25, `side ${face}: the crust is flat (${lit} lit texels, ${deep} dark)`);
      assert(shine > 8, `side ${face}: no shine on the crust (${shine})`);
      assert(shadow > 40, `side ${face}: the pretzels throw no shadow (${shadow})`);
    }
  });
});

suite('shop dice D · Avocado', () => {
  test('an avocado is a pear: a fat round end with the stone in it, narrowing to a neck', () => {
    const [long, fat, thin] = AVOCADO_SHAPE;
    const across = (y: number) => { let n = 0; for (let x = -12; x <= 12; x += 0.25) if (avocadoAt(x, y).edge < 0) n++; return n / 4; };
    assert(across(0) > fat * 2 - 0.6 && across(long) < thin * 2 + 0.6, 'the ends are not the size they say');
    assert(across(long) < across(0) * 0.55, 'it does not narrow to a neck');
    assert(avocadoAt(0, -fat + 0.5).edge < 0 && avocadoAt(0, -fat - 0.5).edge > 0 && avocadoAt(0, long + thin - 0.5).edge < 0, 'its ends');
    // The stone is whole inside the fat end, with flesh all round it.
    for (let a = 0; a < 6.3; a += 0.4) {
      const x = Math.cos(a) * (AVOCADO_STONE[1] + 1.6);
      const y = AVOCADO_STONE[0] + Math.sin(a) * (AVOCADO_STONE[1] + 1.6);
      assert(avocadoAt(x, y).stone > 0 && avocadoAt(x, y).edge < -1.2, 'the stone is against the skin');
    }
    assert(avocadoAt(0, AVOCADO_STONE[0]).stone < -4, 'no stone');
    assert(AVOCADO_STONE[1] * 2 >= 8, 'the stone is a speck');
  });

  test('the four of a side go round the sticker like a pinwheel: two halves with their stones, two whole', () => {
    const stone = (r: number, g: number, b: number) => r > 110 && r > g * 1.45 && g > b * 1.3 && r < 225;
    const skin = (r: number, g: number, b: number) => r < 75 && g < 95 && b < 50 && g > r;
    for (let face = 0; face < 6; face++) {
      const px = side('avocado', face);
      assert(diagonal(quartersWith(px, stone, 18)), `side ${face}: stones by quarter ${byQuarter(px, stone).join()}`);
      assertEqual(quartersWith(px, skin, 30).join(), '1,1,1,1', `side ${face}: dark skin by quarter`);
      // The quarters with no stone have far more dark skin in them: those are the whole ones.
      const dark = byQuarter(px, skin);
      const stones = quartersWith(px, stone, 18);
      const whole = dark.filter((_, q) => !stones[q]);
      const half = dark.filter((_, q) => stones[q]);
      assert(Math.min(...whole) > Math.max(...half) * 1.5, `side ${face}: the whole avocados are not darker than the halves`);
    }
  });

  test('the shell is a pale yellow lime, never near the Green face, and Green sits in a dark ring', () => {
    const lab = toLab(skinById('avocado').body);
    const green = toLab(faceHex('Green'));
    assert(lab[0] > green[0] + 10, 'the shell is as dark as the Green face');
    assert(lab[1] > green[1] + 25, 'the shell is as green as the Green face: it should be yellower');
    const nearest = dieGap('avocado', 'Green');
    note(`avocado: the nearest painted texel to the Green face is ΔLab ${nearest.toFixed(1)} from it`);
    assert(nearest > 22, `a texel of the Avocado is ΔLab ${nearest.toFixed(1)} from the Green face`);
    for (let face = 0; face < 6; face++) {
      const px = side('avocado', face);
      assert(bandGap(px, 'Green', 3) > 40, `side ${face}: paint within three texels of the sticker is ${bandGap(px, 'Green', 3).toFixed(0)} from Green`);
      const lime = shareOutside(px, (r, g, b) => g > 190 && r > 160 && b < 190 && g > r && g > b + 40);
      assert(lime > 0.4, `side ${face} is only ${(lime * 100).toFixed(0)}% pale lime`);
    }
  });
});

suite('shop dice D · Taco', () => {
  test('a taco is half a disc of shell, fold down, with lettuce, tomato and cheese out of its open top', () => {
    // The fold: round below, and nothing of the shell above its open top.
    for (const a of [-2.6, -2.1, -1.57, -1.0, -0.5]) {
      assert(tacoAt(Math.cos(a) * (TACO_SHELL - 1), Math.sin(a) * (TACO_SHELL - 1)).shell < 0, 'the fold is not round');
      assert(tacoAt(Math.cos(a) * (TACO_SHELL + 1), Math.sin(a) * (TACO_SHELL + 1)).shell > 0, 'the shell has no edge');
    }
    assert(tacoAt(0, 1.2).shell > 0 && tacoAt(6, 1.5).shell > 0, 'the shell goes on above its open top');
    // The near side dips in the middle, and the filling shows there and stands above it all the way across.
    assert(TACO_DIP >= 1.5 && tacoAt(0, -TACO_DIP + 0.8).shell > 0 && tacoAt(0, -TACO_DIP + 0.8).filling < 0, 'no filling in the dip');
    for (const x of [-9, -5, 0, 5, 9]) assert(tacoAt(x, 1.1).filling < 0 && tacoAt(x, 5.6).filling > 0, `the filling at ${x}`);
    assert(TACO_TOMATO.length >= 3 && TACO_CHEESE.length >= 3, 'not much in it');
    for (const [x, y] of TACO_TOMATO) assert(tacoAt(x, y).tomato < -1 && tacoAt(x, y).filling < 0, 'a chunk of tomato is not in the filling');
    for (const [x, y] of TACO_CHEESE) assert(tacoAt(x, y).cheese < -0.3, 'no shred of cheese');
    // It is as wide as two shells, and a chip is a triangle.
    assert(TACO_SHELL * 2 >= 23, 'the taco is small');
    assert(wedge(0, 0, TACO_CHIP) < 0 && wedge(0, -TACO_CHIP - 0.6, TACO_CHIP) > 0, 'a chip');
  });

  test('every side is deep teal with two golden tacos and two chips, and green, red and amber only in the tacos', () => {
    const gold = (r: number, g: number, b: number) => r > 170 && g > 110 && b < 150 && r > g && g > b * 1.25 && r - b > 70;
    const lettuce = (r: number, g: number, b: number) => g > 150 && g > r * 1.2 && g > b * 1.8;
    const tomato = (r: number, g: number, b: number) => r > 200 && g < 130 && b < 110 && r > g * 1.8;
    for (let face = 0; face < 6; face++) {
      const px = side('taco', face);
      const teal = shareOutside(px, (r, g, b) => r < 70 && g > 55 && b > 60 && b >= g - 12 && g < 170);
      assert(teal > 0.5, `side ${face} is only ${(teal * 100).toFixed(0)}% teal`);
      assert(shareOutside(px, gold) > 0.14, `side ${face} is only ${(shareOutside(px, gold) * 100).toFixed(0)}% golden shell`);
      assertEqual(quartersWith(px, gold, 40).join(), '1,1,1,1', `side ${face}: shells and chips by quarter`);
      // Filling in the two quarters with a taco, and none with a chip.
      assert(diagonal(quartersWith(px, lettuce, 8)), `side ${face}: lettuce by quarter ${quartersWith(px, lettuce, 8).join()}`);
      assert(diagonal(quartersWith(px, tomato, 3)), `side ${face}: tomato by quarter ${quartersWith(px, tomato, 3).join()}`);
    }
  });

  test('a taco is the color of three faces, and no texel of the dice comes near any of them', () => {
    for (const label of ['Orange', 'Yellow', 'Red', 'Green']) {
      const nearest = dieGap('taco', label);
      note(`taco: the nearest painted texel to the ${label} face is ΔLab ${nearest.toFixed(1)} from it`);
      assert(nearest > 18, `a texel of the Taco is ΔLab ${nearest.toFixed(1)} from the ${label} face`);
    }
    // And every sticker sits in a cream ring, never against the shell of a taco.
    for (let face = 0; face < 6; face++) for (const label of ['Orange', 'Yellow', 'Red']) {
      assert(bandGap(side('taco', face), label, 3) > 28, `side ${face}: paint within three texels of the sticker is near ${label}`);
    }
  });
});

suite('shop dice D · Pancakes', () => {
  test('a stack is a round top with butter on it, three rims under it, and syrup running down the front', () => {
    const [rx, ry] = PANCAKES_CAKE;
    const tall = PANCAKES_HIGH * PANCAKES_RIM;
    const [bx, by, bw, bh] = PANCAKES_BUTTER;
    assertEqual(PANCAKES_HIGH, 3, 'cakes in the stack');
    assert(PANCAKES_RIM >= 1.5, 'a rim is too thin to see: the first stack was a bundle of sticks');
    // The top is an oval, seen from a little above.
    assert(pancakesAt(0, tall / 2).top < -3 && pancakesAt(rx - 1, tall / 2).top < 0 && pancakesAt(0, tall / 2 + ry + 0.6).edge > 0, 'the top');
    // From WELL above: the golden top with its butter is most of what shows. Seen lower (the second stack: a top
    // a third as tall as it was wide, the syrup over most of it) it was a small brown oval on a phone.
    assert(rx > ry * 1.6 && rx < ry * 2.3, 'the top is seen from straight above, or from the side');
    assert(ry * 2 > tall * 1.8, 'more rim than top: the stack is seen from the side');
    assert(bw * bh > 5 && bw * bh < rx * ry * 0.2, 'the pat of butter is a speck, or covers the cake');
    // Below its near lip are the rims, three of them, one under another.
    const downs = [0.5, 1.5, 2.5].map((d) => tall / 2 - ry - d * PANCAKES_RIM);
    downs.forEach((y, i) => {
      const p = pancakesAt(0, y);
      assert(p.edge < 0 && p.top > 0 && Math.floor(p.down) === i, `no rim ${i} down the front`);
    });
    assert(pancakesAt(0, -tall / 2 - ry - 0.6).edge > 0, 'the stack has no bottom');
    // The rims curve with the lip: at the side of the stack the lip is higher.
    assert(pancakesAt(rx - 2, 0).down > pancakesAt(0, 0).down + 0.6, 'the rims do not curve round the stack');
    // Butter on top, whole on the top; syrup round it, and at least two runs of it down over the rims.
    assert(pancakesAt(bx, tall / 2 + by).butter < -1 && bw >= 2 && bh >= 1.2, 'no pat of butter');
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) assert(pancakesAt(bx + sx * (bw + 0.6), tall / 2 + by + sy * (bh + 0.6)).top < 0, 'the butter hangs off the top');
    assert(pancakesAt(bx + bw + 1.6, tall / 2 + by).syrup < 0, 'no syrup round the butter');
    assert(PANCAKES_DRIPS.length >= 2, 'the syrup does not run');
    // And the top stays golden: syrup is a pool round the butter, not a coat over the cake.
    let onTop = 0;
    let wet = 0;
    for (let y = -2; y <= tall / 2 + ry; y += 0.25) for (let x = -rx; x <= rx; x += 0.25) {
      const p = pancakesAt(x, y);
      if (p.top >= 0) continue;
      onTop++;
      if (p.syrup < 0 && p.butter > 0) wet++;
    }
    assert(wet / onTop > 0.15 && wet / onTop < 0.5, `syrup covers ${((wet / onTop) * 100).toFixed(0)}% of the top of the cake`);
    for (const [dx, long] of PANCAKES_DRIPS) {
      const lip = tall / 2 - ry * Math.sqrt(1 - (dx * dx) / (rx * rx));
      const p = pancakesAt(dx, lip - long + 0.4);
      assert(p.syrup < 0 && p.top > 0 && long > PANCAKES_RIM, `the run at ${dx} does not come down a rim`);
    }
  });

  test('every side is a blue checked cloth with golden stacks in two corners and cream and blueberries in the other two', () => {
    assertEqual(PANCAKES_BERRIES.length, 3, 'blueberries on the cream');
    const gold = (r: number, g: number, b: number) => r > 140 && g > 85 && r > g && r > b + 60 && g > b + 25;
    const cream = (r: number, g: number, b: number) => r > 185 && g > 195 && b > 220;
    const butter = (r: number, g: number, b: number) => r > 240 && g > 225 && b > 120 && b < 215 && r - b > 40;
    for (let face = 0; face < 6; face++) {
      const px = side('pancakes', face);
      const blue = shareOutside(px, (r, g, b) => b > r * 1.25 && b > g * 1.1 && b > 90 && b < 215 && r < 140);
      assert(blue > 0.5, `side ${face} is only ${(blue * 100).toFixed(0)}% blue cloth`);
      const golds = quartersWith(px, gold, 60);
      const creams = quartersWith(px, cream, 40);
      assert(diagonal(golds), `side ${face}: stacks by quarter ${golds.join()}`);
      assert(diagonal(creams) && golds.every((g, q) => g !== creams[q]), `side ${face}: cream by quarter ${creams.join()}`);
      assert(shareOutside(px, butter) > 0.004, `side ${face} has no butter on its stacks`);
      // The cloth is CHECKED: both its pale and its deep squares are there.
      assert(shareOutside(px, (r, g, b) => b > 170 && r > 90 && r < 140 && g < 150) > 0.06 && shareOutside(px, (r, g, b) => b > 100 && b < 140 && r < 70) > 0.06, `side ${face}: the cloth is not checked`);
    }
  });

  test('it is not Chicken & Waffles: the shell is blue, and far from the Blue face all the same', () => {
    const lab = toLab(skinById('pancakes').body);
    const waffles = toLab(skinById('waffles').body);
    assert(lab[2] < -20 && waffles[2] > 20 && labGap(lab, waffles) > 70, 'the Pancakes and Chicken & Waffles are the same color');
    const blue = toLab(faceHex('Blue'));
    assert(Math.hypot(lab[1], lab[2]) < Math.hypot(blue[1], blue[2]) * 0.5, 'the cloth is as strong a blue as the Blue face');
    const nearest = dieGap('pancakes', 'Blue');
    note(`pancakes: the nearest painted texel to the Blue face is ΔLab ${nearest.toFixed(1)} from it`);
    assert(nearest > 35, `a texel of the Pancakes is ΔLab ${nearest.toFixed(1)} from the Blue face`);
    for (let face = 0; face < 6; face++) assert(bandGap(side('pancakes', face), 'Blue', 3) > 60, `side ${face}: Blue is against the cloth`);
  });
});

suite('shop dice D · Ice Cream', () => {
  test('a cone is a wafer point down with three scoops side by side on it, and a cherry on the middle one', () => {
    const [rim, deep] = ICECREAM_CONE;
    // The wafer narrows to its point.
    const across = (y: number) => { let n = 0; for (let x = -12; x <= 12; x += 0.25) if (iceCreamAt(x, y).cone < 0) n++; return n / 4; };
    assert(across(-1) > rim * 1.6 && across(-deep + 1.5) < 3.2 && across(-deep - 0.5) === 0, 'the cone does not come to a point');
    assertEqual(ICECREAM_SCOOPS.length, 3, 'scoops');
    ICECREAM_SCOOPS.forEach(([x, y, r], i) => {
      // Each scoop is its own: its middle belongs to it, unless the one in front covers it.
      const p = iceCreamAt(x + (i < 2 ? Math.sign(x) * r * 0.5 : 0), y + (i < 2 ? r * 0.3 : -r * 0.4));
      assert(p.scoop < 0 && p.which === i, `scoop ${i} is not there`);
      assert(r * 2 >= 10, `scoop ${i} is a speck`);
    });
    // Side by side: the two at the back are either side of the one in front.
    assert(ICECREAM_SCOOPS[0][0] < -6 && ICECREAM_SCOOPS[1][0] > 6 && ICECREAM_SCOOPS[2][0] === 0, 'the scoops are not side by side');
    // The cherry sits on the vanilla, whole.
    const [cy, cr] = ICECREAM_CHERRY;
    assert(iceCreamAt(0, cy).cherry < -1.5 && iceCreamAt(0, cy + cr - 0.3).which === 2 && cr * 2 >= 3.5, 'no cherry on the middle scoop');
    // A pair of cherries: two round fruit, and two stalks that join.
    assert(cherriesAt(-5.2, -2.6).fruit < -4 && cherriesAt(5.2, -2.6).fruit < -4 && cherriesAt(0, -2.6).fruit > 0, 'not two cherries');
    assert(cherriesAt(0.6, 8.4).stalk < 0 && cherriesAt(-2.2, 5).stalk < 0.2 && cherriesAt(0, 3).stalk > 0.5, 'the stalks do not join');
  });

  test('strawberry, vanilla and chocolate: every side has all three, on parlor blue, with deep red cherries', () => {
    const pink = (r: number, g: number, b: number) => r > 225 && g > 130 && g < 200 && b > 160 && b < 225 && r - g > 45;
    const vanilla = (r: number, g: number, b: number) => r > 245 && g > 232 && b > 190 && b < 235 && r - b > 18;
    const choc = (r: number, g: number, b: number) => r > 95 && r < 185 && g > 50 && g < 130 && b < 90 && r > g * 1.35 && g > b * 1.3;
    const cherry = (r: number, g: number, b: number) => r > 120 && g < 70 && b < 90 && r > g * 2.4;
    const wafer = (r: number, g: number, b: number) => r > 200 && g > 140 && g < 215 && b > 60 && b < 150 && r - b > 80;
    for (let face = 0; face < 6; face++) {
      const px = side('icecream', face);
      const sky = shareOutside(px, (r, g, b) => b > 215 && g > 175 && r > 110 && r < 215 && b > r + 30);
      assert(sky > 0.3, `side ${face} is only ${(sky * 100).toFixed(0)}% parlor blue`);
      for (const [name, is, least] of [['strawberry', pink, 25], ['vanilla', vanilla, 18], ['chocolate', choc, 50]] as const) {
        assert(diagonal(quartersWith(px, is, least)), `side ${face}: ${name} by quarter ${quartersWith(px, is, least).join()}`);
      }
      assertEqual(quartersWith(px, cherry, 4).join(), '1,1,1,1', `side ${face}: cherry red by quarter`);
      assert(diagonal(quartersWith(px, wafer, 12)), `side ${face}: wafer cones by quarter ${byQuarter(px, wafer).join()}`);
    }
  });

  test('a cherry is a deep crimson, darker than the Red face, and the sticker sits in a ring of wafer', () => {
    const nearest = dieGap('icecream', 'Red');
    note(`icecream: the nearest painted texel to the Red face is ΔLab ${nearest.toFixed(1)} from it`);
    assert(nearest > 15, `a texel of the Ice Cream is ΔLab ${nearest.toFixed(1)} from the Red face`);
    for (const label of ['Blue', 'Purple', 'Orange']) assert(dieGap('icecream', label) > 30, `a texel of the Ice Cream is near the ${label} face`);
    for (let face = 0; face < 6; face++) {
      const px = side('icecream', face);
      for (const label of ['Red', 'Orange', 'Blue']) assert(bandGap(px, label, 3) > 30, `side ${face}: paint within three texels of the sticker is near ${label}`);
    }
  });
});

/* The Ice Cream's sprinkles (diceIceCream.ts). */

const HALF_DIE = TUNING.dieSize / 2;
const FRAME = 1 / 60;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF_DIE, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}
function run(fx: DieEffect, dice: DieSample[], seconds: number, from = 0, each?: () => void): void {
  for (let t = from; t < from + seconds; t += FRAME) {
    fx.update(FRAME, t, dice, 1000);
    each?.();
  }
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
/** Live particles as [x, y, z], read straight out of the pool. */
function live(pool: ParticlePool): [number, number, number][] {
  const p = pool as unknown as { capacity: number; life: Float32Array; pos: Float32Array };
  const out: [number, number, number][] = [];
  for (let i = 0; i < p.capacity; i++) if (p.life[i] >= 0) out.push([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]);
  return out;
}

suite('shop dice D · the Ice Cream\'s sprinkles', () => {
  test('it is a light one: a small pool, no kind of particle of its own, nothing but its own files', () => {
    assert(TUNING.icecream.particles <= 220, `a pool of ${TUNING.icecream.particles}: the Penguin's is 220, the season dice use 360 to 520, and this is a shop dice`);
    const source = readFileSync('src/dice/diceIceCream.ts', 'utf8');
    const kinds = new Set(source.match(/Kind\.\w+/g));
    assertEqual([...kinds].sort().join(), 'Kind.ConfettiAqua,Kind.ConfettiRose,Kind.ConfettiSky', 'the kinds it spawns');
    // A sprinkle is a strip, not a soft dot: the pool is a paper one.
    assertEqual(new DiceIceCream(1).pool.sprite, 'paper', 'the pool');
    assert(TUNING.icecream.size >= 0.12, 'a sprinkle is too small to see on a phone');
  });

  test('sprinkles come off a rolling dice and nothing off one at rest', () => {
    const fx = new DiceIceCream(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    fx.thrown();
    run(fx, rolling, 0.5);
    assert(live(fx.pool).length > 4, 'a tumbling dice sheds no sprinkles');
    const still = new DiceIceCream(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a dice at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('a scatter where it lands, born outside the dice, that never rises as high as its top, and NOTHING once it rests', () => {
    const fx = new DiceIceCream(1);
    const dice = [die(0, 0)];
    fx.thrown();
    // Straight down with nothing shed on the way, so what is in the air afterwards is the scatter alone.
    dice[0].moving = false;
    for (let y = 2.5; y > HALF_DIE; y -= 0.15) { dice[0].y = y; dice[0].vy = -8; fx.update(FRAME, 0, dice, 1000); }
    assertEqual(live(fx.pool).length, 0, 'something was shed before it landed');
    dice[0].y = HALF_DIE;
    dice[0].vy = 0;
    fx.update(FRAME, 0, dice, 1000);
    const born = live(fx.pool);
    assert(born.length >= TUNING.icecream.scatterCount * 0.9, `only ${born.length} sprinkles where the dice came down`);
    for (const [x, y, z] of born) assert(Math.hypot(x, z) >= HALF_DIE * 1.25 && y < HALF_DIE, 'a sprinkle is born on the dice, or above its middle');
    // Every frame of its flight: outside the foot of the dice, and below its top. Nothing below the top of a dice
    // can lie between the camera and the face that is the roll.
    let highest = 0;
    run(fx, dice, 1.5, 0, () => {
      for (const [x, y, z] of live(fx.pool)) {
        highest = Math.max(highest, y);
        assert(Math.hypot(x, z) > HALF_DIE * 1.1, 'a sprinkle came back in over the dice');
      }
    });
    note(`the scatter rises to ${highest.toFixed(2)}; the top of a dice is at ${(HALF_DIE * 2).toFixed(2)}`);
    assert(highest > 0.25 && highest < HALF_DIE * 2 - 0.1, `the scatter rises to ${highest.toFixed(2)}`);
    // And a dice at rest sheds nothing at all: two seconds later the air and the floor are empty.
    run(fx, dice, 2, 1.5);
    assertEqual(live(fx.pool).length, 0, 'a dice at rest is still shedding');
    fx.dispose();
  });

  test('a real landing: whatever was shaken off on the way down, nothing is over the top face once it rests', () => {
    const fx = new DiceIceCream(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    dice[0].moving = false;
    run(fx, dice, 1.5);
    const over = live(fx.pool).filter(([x, y, z]) => Math.hypot(x, z) < HALF_DIE * 0.9 && y > HALF_DIE + 0.02).length;
    assertEqual(over, 0, 'something is sitting over the face on top, which is the roll');
    fx.dispose();
  });

  test('sprinkles off the other dice never hang between the camera and the roll of a dice that has stopped', () => {
    /*
      The first dice is at rest, showing its roll. The second flies low
      over it, shaking sprinkles off, which hang where they are left:
      for half a second they would lie across the face that is the
      roll. Whatever is in the camera's line to that face is gone in
      five frames (ParticlePool.clearOver, as the Big Top does it), and
      the rest are left alone.
    */
    const inTheLine = (points: [number, number, number][]) => points.filter(([x, y, z]) => {
      const over = y - HALF_DIE * 2;
      if (over <= 0) return false;
      const across = Math.max(0, Math.abs(x) - over * LEAN_SIDE);
      const along = z > 0 ? Math.max(0, z - over * LEAN_FORE) : -z;
      return Math.hypot(across, along) < HALF_DIE;
    }).length;
    const fx = new DiceIceCream(2);
    const dice = [die(0, 0), die(-1.6, 0.1, true)];
    dice[1].y = 1.6;
    dice[1].vx = 4;
    fx.thrown();
    let passed = 0;
    let most = 0;
    for (let t = 0; t < 0.8; t += FRAME) {
      dice[1].x += dice[1].vx * FRAME;
      fx.update(FRAME, t, dice, 1000);
      // What was over the roll a frame ago and has had its five frames: none of it may still be there.
      passed = Math.max(passed, inTheLine(live(fx.pool)));
      most = Math.max(most, live(fx.pool).length);
    }
    assert(passed > 0, 'the test no longer shakes sprinkles over the dice at rest: it proves nothing');
    assert(most > 8, 'the dice in the air sheds nothing');
    // The flying dice is past and far away: five frames on, the line to the roll is clear, and sprinkles elsewhere are still falling.
    const far = live(fx.pool).filter(([x]) => x > 1).length;
    dice[1].moving = false;
    dice[1].y = HALF_DIE;
    run(fx, dice, TUNING.icecream.clearSeconds + 2 * FRAME, 0.8);
    assertEqual(inTheLine(live(fx.pool)), 0, 'sprinkles from the other dice are lying across the roll');
    assert(far > 0, 'the test leaves no sprinkles anywhere else to compare');
    assert(TUNING.icecream.clearSeconds <= 5 * FRAME, 'the roll is hidden for more than five frames');
    // The same lean the Big Top keeps clear of, which diceCircus.test.ts holds against the butterflies' and the camera.
    assertEqual(LEAN_FORE, CIRCUS_FORE, 'the lean toward the camera is not the Big Top\'s');
    assertEqual(LEAN_SIDE, CIRCUS_SIDE, 'the lean to the sides is not the Big Top\'s');
    assert(typeof DiceCircus === 'function', 'the Big Top');
    fx.dispose();
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceIceCream(1);
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, TUNING.icecream.farewell, 'the farewell');
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, TUNING.icecream.farewell, 'it said farewell twice');
    run(fx, [die(1, -1, true)], 1.5);
    assertEqual(live(fx.pool).length, 0, 'a sunk dice is still shedding sprinkles');
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    run(fx, [d], 0.5);
    assert(live(fx.pool).length > 0, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the dice is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('the pool never grows, whatever is asked of it', () => {
    const fx = new DiceIceCream(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, TUNING.icecream.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= TUNING.icecream.particles, 'the pool grew');
    fx.dispose();
  });
});
