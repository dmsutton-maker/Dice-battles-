import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { BLURB_MAX, DIE_BLURBS } from '../src/game/itemBlurbs';
import { TUNING } from '../src/game/tuning';
import { DiceCircus, LEAN_FORE as CIRCUS_FORE, LEAN_SIDE as CIRCUS_SIDE } from '../src/dice/diceCircus';
import { DiceRocket, LEAN_FORE, LEAN_SIDE } from '../src/dice/diceRocket';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { ParticlePool } from '../src/dice/particles';
import { cardSquare, cubeNoise, dieFacePixels, FACE_FRAMES, PatternId, scatterStickers, sheetToCube, cubeFace, shellSampler, STICKER_FRACTION, StickerSheet } from '../src/dice/patterns';
import { CRAYON_DRAWING_SEAT, CRAYON_HOUSE, CRAYON_STAR, CRAYON_STICK, CRAYON_STICK_SEAT, CRAYON_SUN, houseAt, stickAt, sunAt } from '../src/dice/paintCrayon';
import { gaugeAt, ROBOT_BULB, ROBOT_EYE, ROBOT_GAUGE, ROBOT_GAUGE_SEAT, ROBOT_HEAD, ROBOT_PLATE, ROBOT_SCALE, ROBOT_SEAT, ROBOT_VENT_SEAT, robotAt, robotPlateAt, ventAt } from '../src/dice/paintRobot';
import { planetAt, ROCKET_FIN, ROCKET_HULL, ROCKET_PLANET, ROCKET_PLANET_SEAT, ROCKET_SEAT, ROCKET_WINDOW, rocketAt } from '../src/dice/paintRocket';
import { bubblesAt, DUCK_BILL, DUCK_BODY, DUCK_BUBBLE_SEAT, DUCK_BUBBLES, DUCK_EYE, DUCK_HEAD, DUCK_SEAT, duckAt } from '../src/dice/paintRubberDuck';
import { blockPaint, BLOCKS_MARGIN, BLOCKS_PICTURES, BLOCKS_SEAT, pictureAt } from '../src/dice/paintToyBlocks';
import { cornerSeats, poleSeats, soloSeats } from '../src/dice/shopPaintKitC';
import type { Seat } from '../src/dice/shopPaintKitC';
import { brushed, crescent, everySeat, flower, heart, lyingSeats, numbered, spareSeats, star } from '../src/dice/shopPaintKitE';

/*
  Five toys for the coin shelf, the second shop round (14 Dec 2026):
  Rubber Duck, Crayon, Toy Blocks, Robot and Rocket. Each is a painter
  in its own file, which the game's own color test (it reads
  patterns.ts) cannot see: so the color rule is held here, with what
  makes each dice the toy it is named. The Rocket alone does something
  (diceRocket.ts: sparks and exhaust), and that is held here too.

  The rule the five were built to, from the reviews of the animals and
  the food before them: a picture folded over an edge or wrapped round
  a corner is a blob on a phone. So every one of these is measured
  lying WHOLE on its own side, clear of the ring round the sticker.

  PRICES ARE NOT PINNED. The whole shelf is priced in one pass after
  this round, so these tests say only that each has a price at all.
*/

const IDS = ['rubberduck', 'crayon', 'toyblocks', 'robot', 'rocket'] as const;
const FILES = ['shopPaintKitE', 'paintRubberDuck', 'paintCrayon', 'paintToyBlocks', 'paintRobot', 'paintRocket'];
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

/** The same as `seated`, for a drawing that is turned over where its seat says so (`h`), and that knows which seat it is on. */
const seatedOn = (seat: Seat, covers: (lx: number, ly: number, kind: number) => boolean, ringWidth: number, flip = false) =>
  seated(seat, (lx, ly) => covers(flip ? lx * seat.h : lx, ly, seat.kind), ringWidth);
const KIT = { sheetToCube, cubeFace, FACE_FRAMES, cubeNoise, StickerSheet, scatterStickers, STICKER_FRACTION };
/** The corner of the dice a seat is in, as the signs of its three coordinates. */
function cornerOf(seat: Seat): string {
  const F = FACE_FRAMES[seat.face];
  return [0, 1, 2].map((k) => Math.sign(F.n[k] + Math.sign(seat.u) * F.u[k] + Math.sign(seat.v) * F.v[k])).join();
}

suite('shop dice E · five toys for the coin shelf', () => {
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
      // Only the Rocket does anything.
      assertEqual(skin.effect, id === 'rocket' ? 'rocket' : undefined, `${id}'s effect`);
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
      assert(file === 'shopPaintKitE' || hexes.length >= 9, `${file} names only ${hexes.length} colors`);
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

  test('every shelf card has the toy in its middle, where the dice has only a plain plate', () => {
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
      // The Toy Blocks' plate has the gap between its four blocks across it, and nothing else.
      assert(seen(shell) <= (id === 'toyblocks' ? 6 : 2), `${id} paints a design under its sticker (${seen(shell)} colors)`);
      assert(seen(card.texel) >= 6, `${id}'s card has nothing in its middle (${seen(card.texel)} colors)`);
      // Outside the ring the card IS the dice's front side.
      for (const [x, y] of [[2, 2], [61, 3], [4, 60], [60, 60], [31, 1]]) {
        assertEqual(card.texel(x, y).join(), shell(x, y).join(), `${id}'s card is not its dice at ${x}, ${y}`);
      }
    }
  });

  test('every toy lies WHOLE and flat on its own side, clear of the sticker, and is big enough to read', () => {
    // The lesson of the rounds before: folded over an edge or round a corner, a picture is a blob on a phone.
    const drawing = (x: number, y: number, kind: number) => {
      if (kind === 0) { const s = sunAt(x, y); return s.disc < 0 || s.ray < 0.95; }
      if (kind === 1) { const h = houseAt(x, y); return h.walls < 0 || h.roof < 0; }
      return star(x, y - CRAYON_STAR[0], CRAYON_STAR[1]) < 0;
    };
    const pieces: [string, Seat[], (lx: number, ly: number, kind: number) => boolean, number, number, number, boolean][] = [
      ['rubber duck', cornerSeats(FACE_FRAMES, true, DUCK_SEAT, 17), (x, y) => duckAt(x, y).edge < 0, 0.13, 18, 150, true],
      ['cluster of bubbles', cornerSeats(FACE_FRAMES, false, DUCK_BUBBLE_SEAT, 15), (x, y) => bubblesAt(x, y).edge < 0, 0.13, 15, 120, false],
      ['crayon drawing', numbered(cornerSeats(FACE_FRAMES, true, CRAYON_DRAWING_SEAT, 16)), drawing, 0.1, 15.5, 80, false],
      ['crayon', lyingSeats(FACE_FRAMES, false, CRAYON_STICK_SEAT, 16), (x, y) => stickAt(x, y).edge < 0, 0.1, 22, 110, false],
      ['block picture', everySeat(FACE_FRAMES, BLOCKS_SEAT, 10), (x, y, kind) => pictureAt(kind, x, y) < 0, 0.12, 10.5, 60, false],
      ['robot face', soloSeats(FACE_FRAMES, ROBOT_SEAT, 17), (x, y) => robotAt(x, y, ROBOT_SCALE).edge < 0, 0.12, 18, 225, false],
      ['gauge', poleSeats(FACE_FRAMES, ROBOT_GAUGE_SEAT, 12), (x, y) => gaugeAt(x, y).rim < 0, 0.12, 14, 150, false],
      ['vent', spareSeats(FACE_FRAMES, ROBOT_VENT_SEAT, 12), (x, y) => Math.min(ventAt(x, y).slot, ventAt(x, y).lamp) < 0, 0.12, 10, 25, false],
      ['rocket', lyingSeats(FACE_FRAMES, true, ROCKET_SEAT, 16), (x, y) => rocketAt(x, y).edge < 0 || rocketAt(x, y).flame < 0, 0.11, 21, 120, false],
      ['ringed planet', numbered(cornerSeats(FACE_FRAMES, false, ROCKET_PLANET_SEAT, 14)), (x, y) => planetAt(x, y).ball < 0 || planetAt(x, y).ring < 0, 0.11, 19, 100, false],
    ];
    for (const [name, seats, covers, ringWidth, across, area, flip] of pieces) {
      assert(seats.length === 6 || seats.length === 12 || seats.length === 24, `${name}: ${seats.length} seats`);
      for (let f = 0; f < 6; f++) assertEqual(seats.filter((s) => s.face === f).length, seats.length / 6, `${name} on side ${f}`);
      for (const seat of seats) {
        const at = seatedOn(seat, covers, ringWidth, flip);
        assert(at.off < 0.005, `${(at.off * 100).toFixed(1)}% of a ${name} is folded round the edge of its side`);
        assert(at.hidden < 0.03 && at.under === 0, `${(at.hidden * 100).toFixed(1)}% of a ${name} is under the ring, ${at.under} points under the sticker`);
        assert(Math.max(at.wide, at.tall) >= across, `a ${name} is only ${Math.max(at.wide, at.tall).toFixed(1)} texels across`);
        assert(at.all / 4 > area, `a ${name} covers only ${(at.all / 4).toFixed(0)} texels`);
      }
      const at = seatedOn(seats[0], covers, ringWidth, flip);
      note(`${name}: ${at.wide.toFixed(1)} by ${at.tall.toFixed(1)} texels, ${(at.all / 4).toFixed(0)} of them covered`);
    }
  });

  test('the shapes, the seats and the brushed metal of the kit do what they say', () => {
    // A star has five points and five notches; a heart two lobes and a point; a moon is hollow on one side; a flower is five petals round an open middle.
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      assert(star(Math.sin(a) * 7.5, Math.cos(a) * 7.5, 8) < 0 && star(Math.sin(a) * 8.6, Math.cos(a) * 8.6, 8) > 0, `no point ${k} on the star`);
      const n = a + Math.PI / 5;
      assert(star(Math.sin(n) * 5.2, Math.cos(n) * 5.2, 8) > 0 && star(Math.sin(n) * 2.8, Math.cos(n) * 2.8, 8) < 0, `no notch ${k} on the star`);
    }
    assert(heart(-3, 3, 6) < 0 && heart(3, 3, 6) < 0 && heart(0, 5.6, 6) > 0 && heart(0, -5, 6) < 0 && heart(0, -6.6, 6) > 0 && heart(4.5, -3.5, 6) > 0, 'a heart');
    assert(crescent(-4, 0, 6) < 0 && crescent(3, 0, 6) > 0 && crescent(1.5, 5, 6) < 0 && crescent(1.5, -4.6, 6) < 0, 'a moon');
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      const between = a + Math.PI / 5;
      assert(flower(Math.sin(a) * 5.4, Math.cos(a) * 5.4, 6).petals < 0 && flower(Math.sin(a) * 6.4, Math.cos(a) * 6.4, 6).petals > 0, `no petal ${k} on the flower`);
      assert(flower(Math.sin(between) * 5.4, Math.cos(between) * 5.4, 6).petals > 0, `petals ${k} and ${k + 1} of the flower are one`);
    }
    assert(flower(0, 0, 6).middle < -1 && flower(0, 2.4, 6).middle > 0.5, 'the middle of the flower');
    // On a block the middle is left in the block's own paint: a ring of petals round a dot, not a blob.
    assert(pictureAt(3, 0, 0) > 0.5 && pictureAt(3, 0, BLOCKS_PICTURES[3] * 0.6) < -1, 'the flower on a block has no open middle');
    // Seats: a long thing lies across its corner; every corner of every side is one of four pictures; the spare corners are what the faces and gauges leave.
    for (const s of lyingSeats(FACE_FRAMES, true, 22, 16)) {
      const up = s.rot + Math.PI / 2;
      assert(Math.abs(Math.cos(up) * s.u + Math.sin(up) * s.v) < 1e-9, 'a lying seat does not lie across its corner');
    }
    const all = everySeat(FACE_FRAMES, 22, 10);
    assertEqual(all.length, 24, 'a seat in every corner');
    for (let f = 0; f < 6; f++) assertEqual(all.filter((s) => s.face === f).map((s) => s.kind).sort().join(), '0,1,2,3', `the four pictures of side ${f}`);
    const taken = [...soloSeats(FACE_FRAMES, 22, 10), ...poleSeats(FACE_FRAMES, 22, 10)].map((s) => `${s.face}:${Math.sign(s.u)},${Math.sign(s.v)}`);
    const spare = spareSeats(FACE_FRAMES, 22, 10);
    assertEqual(spare.length, 12, 'spare corners');
    for (const s of spare) assert(!taken.includes(`${s.face}:${Math.sign(s.u)},${Math.sign(s.v)}`), 'a spare corner is taken');
    assertEqual(new Set([...taken, ...spare.map((s) => `${s.face}:${Math.sign(s.u)},${Math.sign(s.v)}`)]).size, 24, 'the corners are not all used once');
    // Brushed metal is one surface over an edge: the same on both sides of it.
    for (let t = -31.5; t < 32; t += 3) for (const s of [-1, 1]) {
      assert(Math.abs(brushed(KIT, [s * 31.99, t, s * H]) - brushed(KIT, [s * H, t, s * 31.99])) < 0.02, `the brushing breaks at the edge at ${t}`);
    }
  });
});

suite('shop dice E · Rubber Duck', () => {
  test('a duck is seen from the side: a round head on a long body, a bill out in front, one eye, a tail turned up', () => {
    const [bx, by, brx, bry] = DUCK_BODY;
    const [hx, hy, hr] = DUCK_HEAD;
    assert(brx > bry * 1.5 && brx * 2 >= 15, 'the body is not long and low');
    assert(hy > by + bry * 0.8 && hx < bx && hr >= 3.8, 'the head is not up at the front of the body');
    assert(duckAt(hx, hy).head < -3 && duckAt(bx, by).body < -4, 'no head, or no body');
    // The bill sticks out past the head, in front; nothing sticks out behind the head.
    const [lx, ly, lrx] = DUCK_BILL;
    assert(duckAt(lx - lrx + 0.5, ly).bill < 0 && duckAt(lx - lrx + 0.5, ly).head > 1.5, 'the bill does not stick out in front of the head');
    assert(lrx * 2 >= 5, 'the bill is a speck');
    // ONE eye: it is a side view. The eye is in the head, on the bill's side of its middle.
    assert(duckAt(DUCK_EYE[0], DUCK_EYE[1]).eye < -0.8 && duckAt(DUCK_EYE[0], DUCK_EYE[1]).head < -1.5 && DUCK_EYE[0] < hx, 'the eye');
    assert(duckAt(2 * hx - DUCK_EYE[0], DUCK_EYE[1]).eye > 0.5, 'a second eye: this is not a side view');
    // The tail turns up behind.
    assert(duckAt(bx + brx + 0.6, by + 3.4).body < 0 && duckAt(bx - brx - 0.6, by + 3.4).body > 0, 'no tail turned up behind');
    assert(DUCK_BUBBLES.length >= 3 && DUCK_BUBBLES[0][2] >= 5, 'the bubbles are specks');
  });

  test('every side is bathwater with a yellow duck in two corners and bubbles in the other two', () => {
    const yellow = (r: number, g: number, b: number) => r > 235 && g > 170 && b < 200 && r - b > 50 && g > b + 25;
    const foam = (r: number, g: number, b: number) => r > 228 && g > 245 && b > 245;
    for (let face = 0; face < 6; face++) {
      const px = side('rubberduck', face);
      const aqua = shareOutside(px, (r, g, b) => b > 170 && g > 160 && r < 200 && b > r + 25 && g > r + 20);
      assert(aqua > 0.55, `side ${face} is only ${(aqua * 100).toFixed(0)}% bathwater`);
      assert(diagonal(quartersWith(px, yellow, 60)), `side ${face}: ducks by quarter ${byQuarter(px, yellow).join()}`);
      const ducks = quartersWith(px, yellow, 60);
      const suds = byQuarter(px, foam);
      const without = suds.filter((_, q) => !ducks[q]);
      assert(Math.min(...without) > 40, `side ${face}: no bubbles in the corners without a duck (${suds.join()})`);
      // The dice is water with ducks on it, not a yellow dice.
      assert(shareOutside(px, yellow) < 0.2, `side ${face} is ${(shareOutside(px, yellow) * 100).toFixed(0)}% duck`);
    }
  });

  test('the ducks keep off the Yellow face and the water off the Blue one', () => {
    const yellow = dieGap('rubberduck', 'Yellow');
    const blue = dieGap('rubberduck', 'Blue');
    const orange = dieGap('rubberduck', 'Orange');
    note(`rubberduck: the nearest painted texel is ΔLab ${yellow.toFixed(1)} from Yellow, ${orange.toFixed(1)} from Orange, ${blue.toFixed(1)} from Blue`);
    assert(yellow > 22, `a texel of the Rubber Duck is ΔLab ${yellow.toFixed(1)} from the Yellow face`);
    assert(orange > 18, `a texel of the Rubber Duck is ΔLab ${orange.toFixed(1)} from the Orange face`);
    assert(blue > 60, `a texel of the Rubber Duck is ΔLab ${blue.toFixed(1)} from the Blue face`);
    // The water is pale: far lighter than the Blue face, and not half as strong a color.
    const lab = toLab(skinById('rubberduck').body);
    const face = toLab(faceHex('Blue'));
    assert(lab[0] > face[0] + 35 && Math.hypot(lab[1], lab[2]) < Math.hypot(face[1], face[2]) * 0.4, 'the water is as deep or as strong as the Blue face');
    // And every sticker sits in white, never against a duck.
    for (let face2 = 0; face2 < 6; face2++) for (const label of ['Yellow', 'Blue', 'Orange']) {
      assert(bandGap(side('rubberduck', face2), label, 3) > 40, `side ${face2}: paint within three texels of the sticker is near ${label}`);
    }
  });
});

suite('shop dice E · Crayon', () => {
  test('a sun has eight rays, a house a pointed roof and a door, and a crayon a point and a paper wrapper', () => {
    const [up, r, from, to] = CRAYON_SUN;
    let rays = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      const mid = (from + to) / 2;
      if (sunAt(Math.cos(a) * mid, up + Math.sin(a) * mid).ray < 0.5) rays++;
    }
    assertEqual(rays, 8, 'rays round the sun');
    assert(sunAt(0, up).disc < -r + 0.1 && from > r + 1 && to - from >= 2, 'the sun, or the gap between it and its rays');
    const [cx, cy, hw, hh, peak, eave] = CRAYON_HOUSE;
    assert(houseAt(cx, cy).walls < -3 && houseAt(cx + hw + 0.6, cy).walls > 0, 'the walls');
    // The roof overhangs the walls and comes to a point.
    assert(eave > hw + 1 && houseAt(cx + eave - 1.5, cy + hh + 0.6).roof < 0 && houseAt(cx, peak - 1).roof < 0 && houseAt(cx + 2.5, peak - 1).roof > 0 && houseAt(cx, peak + 0.6).roof > 0, 'the roof is not a point over the walls');
    assert(houseAt(cx - 2.4, cy - hh + 2).door < 0 && houseAt(cx - 2.4, cy - hh + 2).walls < 0, 'no door in the wall');
    // A crayon: long and thin, flat at one end, narrowing to a point at the other, with a wrapper along its middle.
    const [half, flat, shoulder, tip, wrapFrom, wrapTo] = CRAYON_STICK;
    assert(tip - flat > half * 2 * 3.5, 'a crayon is not long and thin');
    const across = (y: number) => { let n = 0; for (let x = -5; x <= 5; x += 0.1) if (stickAt(x, y).edge < 0) n++; return n / 10; };
    assert(across(flat + 0.5) > half * 2 - 0.4 && across(tip - 0.5) < half && across(tip - 0.5) > 1 && across((shoulder + tip) / 2) < across(shoulder - 1), 'a crayon does not come to a worn point');
    assert(wrapFrom > flat + 2 && wrapTo < shoulder - 1 && wrapTo - wrapFrom > (tip - flat) * 0.4, 'the paper wrapper');
  });

  test('every side is white paper with two drawings and two crayons, no two the same', () => {
    // The two drawings of a side are two different ones, and so are its two crayons.
    const drawings = numbered(cornerSeats(FACE_FRAMES, true, CRAYON_DRAWING_SEAT, 16));
    const sticks = lyingSeats(FACE_FRAMES, false, CRAYON_STICK_SEAT, 16);
    for (let f = 0; f < 6; f++) {
      for (const seats of [drawings, sticks]) {
        const kinds = seats.filter((s) => s.face === f).map((s) => s.kind);
        assert(kinds.length === 2 && kinds[0] !== kinds[1], `side ${f} has the same thing twice`);
      }
    }
    for (const seats of [drawings, sticks]) assertEqual(new Set(seats.map((s) => s.kind)).size, 3, 'all three are on the dice');
    const ink = (r: number, g: number, b: number) => Math.max(r, g, b) - Math.min(r, g, b) > 60 && r + g + b < 660;
    for (let face = 0; face < 6; face++) {
      const px = side('crayon', face);
      const paper = shareOutside(px, (r, g, b) => r > 200 && g > 205 && b > 195);
      assert(paper > 0.5, `side ${face} is only ${(paper * 100).toFixed(0)}% paper`);
      assertEqual(quartersWith(px, ink, 25).join(), '1,1,1,1', `side ${face}: crayon by quarter ${byQuarter(px, ink).join()}`);
    }
    // It is a WHITE dice: the paper is light and has almost no color of its own.
    const lab = toLab(skinById('crayon').body);
    assert(lab[0] > 94 && Math.hypot(lab[1], lab[2]) < 6, 'the paper is not white');
  });

  test('the crayons are the ones in the box that are NOT the six face colors', () => {
    const source = readFileSync('src/dice/paintCrayon.ts', 'utf8');
    for (const name of ['TEAL', 'ROSE', 'INDIGO', 'AMBER', 'BROWN', 'LIME']) {
      const hex = new RegExp(`const ${name} = rgb\\('(#[0-9a-f]{6})'\\)`).exec(source)?.[1] ?? '';
      const near = nearestFace(hex);
      assert(near.d > 25, `the ${name} crayon ${hex} is ${near.d.toFixed(1)} from the ${near.name} face`);
    }
    for (const label of ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Orange']) {
      const nearest = dieGap('crayon', label);
      assert(nearest > 20, `a texel of the Crayon is ΔLab ${nearest.toFixed(1)} from the ${label} face`);
    }
  });
});

suite('shop dice E · Toy Blocks', () => {
  test('the dice is eight blocks: no two that touch are the same paint, and every side shows all four', () => {
    const paintAt = (x: number, y: number, z: number) => blockPaint([x * 10, y * 10, z * 10]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      assert(paintAt(x, y, z) !== paintAt(-x, y, z) && paintAt(x, y, z) !== paintAt(x, -y, z) && paintAt(x, y, z) !== paintAt(x, y, -z), 'two blocks that touch are the same color');
    }
    for (let face = 0; face < 6; face++) {
      const F = FACE_FRAMES[face];
      const seen = new Set<number>();
      for (const su of [-1, 1]) for (const sv of [-1, 1]) seen.add(blockPaint([0, 1, 2].map((k) => F.n[k] * 32 + su * F.u[k] * 16 + sv * F.v[k] * 16)));
      assertEqual(seen.size, 4, `paints on side ${face}`);
    }
    assert(BLOCKS_MARGIN >= 3 && BLOCKS_MARGIN <= 5, 'the wood round a panel is a hairline, or most of the block');
    assert(Math.min(...BLOCKS_PICTURES) * 2 >= 10.5, 'a picture is a speck');
  });

  test('every side is four painted panels in maple with a gap between, and a cream picture in each', () => {
    const cream = (r: number, g: number, b: number) => r > 240 && g > 225 && b > 190;
    const wood = (r: number, g: number, b: number) => r > 165 && g > 130 && b > 70 && b < 185 && r - b > 55 && r - g > 18 && r - g < 60;
    const paints: ((r: number, g: number, b: number) => boolean)[] = [
      (r, g, b) => b > r + 40 && b > g + 15,
      (r, g, b) => r > g + 55 && r > b + 60 && g < 160,
      (r, g, b) => g > r + 18 && g > b + 18,
      (r, g, b) => r > 190 && g > 160 && b < 140 && r - g < 60 && g - b > 60,
    ];
    for (let face = 0; face < 6; face++) {
      const px = side('toyblocks', face);
      assertEqual(quartersWith(px, cream, 15).join(), '1,1,1,1', `side ${face}: pictures by quarter ${byQuarter(px, cream).join()}`);
      // Each paint fills one quarter of the side and no other.
      for (const [i, is] of paints.entries()) {
        const q = byQuarter(px, is);
        const most = Math.max(...q);
        assert(most > 150 && q.filter((n) => n > most * 0.25).length === 1, `side ${face}: paint ${i} by quarter ${q.join()}`);
      }
      assert(shareOutside(px, wood) > 0.2, `side ${face} is only ${(shareOutside(px, wood) * 100).toFixed(0)}% bare wood`);
      // The gap: a dark line from the ring to the edge, down the middle and across it.
      for (const [x, y] of [[31, 2], [32, 61], [2, 31], [61, 32]]) {
        const i = (y * S + x) * 3;
        assert(px[i] < 150 && px[i + 1] < 120, `side ${face}: no gap between the blocks at ${x}, ${y}`);
      }
    }
  });

  test('the paints are soft: each a long way from the face it could be taken for', () => {
    for (const label of ['Red', 'Blue', 'Green', 'Yellow']) {
      const nearest = dieGap('toyblocks', label);
      note(`toyblocks: the nearest painted texel to the ${label} face is ΔLab ${nearest.toFixed(1)} from it`);
      // A panel is a quarter of a side, not a line: it is held to the bar for a whole shell (28), with room to spare.
      assert(nearest > 32, `a texel of the Toy Blocks is ΔLab ${nearest.toFixed(1)} from the ${label} face`);
    }
    for (let face = 0; face < 6; face++) for (const label of ['Red', 'Blue', 'Green', 'Yellow', 'Orange']) {
      assert(bandGap(side('toyblocks', face), label, 3) > 35, `side ${face}: paint within three texels of the sticker is near ${label}`);
    }
  });
});

suite('shop dice E · Robot', () => {
  test('the face is a head with two round eyes in a visor, a grille under them, and an aerial with a bulb on top', () => {
    const [cy, chin, tall] = ROBOT_HEAD;
    const [ex, ey, er] = ROBOT_EYE;
    assert(robotAt(0, cy).head < -4 && robotAt(chin - 1, cy - tall + 2).head < 0 && robotAt(chin - 0.6, cy + tall - 0.6).head > 0, 'the head is not a box narrower at the top');
    for (const s of [-1, 1]) {
      const eye = robotAt(s * ex, ey);
      assert(eye.eye < -er + 0.1 && eye.visor < -0.5 && eye.head < -2, 'an eye is not in the visor, in the head');
    }
    assert(robotAt(0, ey).eye > 0.5 && er * 2 >= 4.4 && ex * 2 > er * 2 + 1, 'the eyes are one, or specks');
    assert(robotAt(0, -3.1).grille < -1 && robotAt(0, -3.1).visor > 1 && robotAt(0, -3.1).head < -1, 'no grille under the visor');
    // The aerial stands up out of the top of the head, and the bulb is clear of it.
    assert(ROBOT_BULB[0] - ROBOT_BULB[1] > cy + tall + 1 && robotAt(0, cy + tall + 1.5).stalk < 0 && robotAt(0, ROBOT_BULB[0]).bulb < -1.5, 'the aerial');
    // A gauge: a rim, a face inside it, ticks round the top, a needle from the middle.
    assert(ROBOT_GAUGE[0] - ROBOT_GAUGE[1] >= 1 && gaugeAt(0, 0).needle < 0 && gaugeAt(2.8, 3.2).needle < 0 && gaugeAt(-3, -3).needle > 1, 'the needle');
    assert(gaugeAt(0, 4.4).tick > 0.9 && gaugeAt(0, -4.4).tick === 0, 'the ticks are not round the top of the gauge');
  });

  test('one face to a side, each in a corner of its own: no corner of the dice has more than one pair of eyes', () => {
    const faces = soloSeats(FACE_FRAMES, ROBOT_SEAT, 17);
    assertEqual(faces.length, 6, 'faces');
    assertEqual(new Set(faces.map((s) => s.face)).size, 6, 'a face on every side');
    assertEqual(new Set(faces.map(cornerOf)).size, 6, 'two faces share a corner of the dice');
    // On the painted dice: the eyes' teal is in exactly one quarter of every side.
    const eye = (r: number, g: number, b: number) => g > 180 && b > 165 && r < 200 && g - r > 45;
    for (let face = 0; face < 6; face++) {
      const q = byQuarter(side('robot', face), eye);
      assertEqual(q.filter((n) => n > 18).length, 1, `side ${face}: eyes by quarter ${q.join()}`);
      assert(Math.max(...q) > 22, `side ${face}: the eyes are specks (${q.join()})`);
    }
  });

  test('each face is bolted to a dark plate that fills its own corner of its side, and no other', () => {
    // Reviewed 14 Dec 2026: pale tin straight on pale steel was "a gray riveted dice with no face" on a phone.
    const corner = (32 - ROBOT_SEAT) * Math.SQRT2;
    assert(robotPlateAt(0, 0) < -4 && robotPlateAt(0, ROBOT_PLATE[0] - 1) > 0 && robotPlateAt(0, corner - 0.5) > 0 && robotPlateAt(corner + 4, -5) > 0, 'the plate is not a triangle in the corner');
    // All of the head is on it, and there is dark plate to see all round the head.
    for (let y = -8; y <= 8; y += 0.5) for (let x = -10; x <= 10; x += 0.5) {
      if (robotAt(x, y, ROBOT_SCALE).head < 0) assert(robotPlateAt(x, y) < 0.5, `the head is off its plate at ${x}, ${y}`);
    }
    const dark = (r: number, g: number, b: number) => r < 80 && g < 88 && b < 100;
    const eye = (r: number, g: number, b: number) => g > 180 && b > 165 && r < 200 && g - r > 45;
    const pale = (r: number, g: number, b: number) => r > 225 && g > 230 && b > 235;
    for (let face = 0; face < 6; face++) {
      const px = side('robot', face);
      const plate = byQuarter(px, dark);
      const eyes = byQuarter(px, eye);
      const at = eyes.indexOf(Math.max(...eyes));
      assert(plate[at] > 110, `side ${face}: only ${plate[at]} texels of dark plate round the face`);
      for (let q = 0; q < 4; q++) if (q !== at) assert(plate[q] < plate[at] * 0.45, `side ${face}: dark by quarter ${plate.join()}: a plate where there is no face`);
      // The head is the palest thing on the side, and it is on the plate.
      assert(byQuarter(px, pale)[at] > 15, `side ${face}: no pale head on the plate (${byQuarter(px, pale).join()})`);
    }
  });

  test('every side is brushed steel plate with rivets, and teal and amber lights', () => {
    const amber = (r: number, g: number, b: number) => r > 215 && g > 130 && g < 245 && b < 190 && r - b > 60;
    const steel = (r: number, g: number, b: number) => Math.max(r, g, b) - Math.min(r, g, b) < 42 && r > 85 && r < 225 && b >= r;
    for (let face = 0; face < 6; face++) {
      const px = side('robot', face);
      assert(shareOutside(px, steel) > 0.55, `side ${face} is only ${(shareOutside(px, steel) * 100).toFixed(0)}% steel`);
      // A lamp in three corners: the aerial's bulb and the two over the vents.
      assert(quartersWith(px, amber, 2).filter((n) => n === 1).length >= 3, `side ${face}: amber lamps by quarter ${byQuarter(px, amber).join()}`);
      // Brushed: along a row of plate the tone changes, and the plate is not one flat gray.
      const tones = new Set<number>();
      for (let x = 4; x < 60; x++) tones.add(px[(3 * S + x) * 3 + 1] >> 2);
      assert(tones.size >= 6, `side ${face}: the plate is flat (${tones.size} tones along a row)`);
    }
    // It is not the Knight's steel or the Koala's gray: lighter than both.
    const lab = toLab(skinById('robot').body);
    for (const other of ['knight', 'koala', 'slate']) assert(lab[0] > toLab(skinById(other).body)[0] + 8, `the plate is as dark as the ${other}`);
  });
});

suite('shop dice E · Rocket', () => {
  test('a rocket is a hull rounded to a nose, a fin each side at the tail, a round window, and a flame behind', () => {
    const [burnt, tail, shoulder, tip, half] = ROCKET_HULL;
    const across = (y: number) => { let n = 0; for (let x = -9; x <= 9; x += 0.1) if (rocketAt(x, y).hull < 0) n++; return n / 10; };
    assert(across(shoulder - 1) > half * 2 - 0.4 && across(tip - 0.5) < half && across(tip + 0.5) === 0, 'the hull does not round to a nose');
    assert(tip - tail > half * 2 * 2, 'the hull is not long');
    // Fins at the tail, out past the hull on both sides, and none at the nose.
    for (const s of [-1, 1]) {
      assert(rocketAt(s * (ROCKET_FIN - 1.2), tail - 0.6).fin < 0 && rocketAt(s * (ROCKET_FIN - 1.2), tail - 0.6).hull > 1, 'no fin at the tail');
      assert(rocketAt(s * (half + 1.2), shoulder).fin > 0.5, 'a fin at the nose');
    }
    assert(ROCKET_FIN > half + 2, 'the fins do not stand out from the hull');
    assert(rocketAt(0, ROCKET_WINDOW[0]).pane < -1.5 && rocketAt(0, ROCKET_WINDOW[0]).hull < -1.5 && ROCKET_WINDOW[1] * 2 >= 3.6, 'the window');
    // The flame is behind the tail, never over the hull, and comes to a point.
    assert(rocketAt(0, tail - 1.5).flame < -1 && rocketAt(0, tail + 1).flame > 0 && rocketAt(0, burnt - 0.5).flame > 0 && tail - burnt >= 5, 'the flame');
    assert(rocketAt(1.6, tail - 1.5).flame < 0 && rocketAt(1.6, burnt + 0.8).flame > 0, 'the flame does not come to a point');
    // A planet: a ball, and a ring wider than the ball that passes behind it on one side and in front on the other.
    const [r, rx] = ROCKET_PLANET;
    assert(planetAt(0, 0.6).ball < -r + 0.1 && rx > r * 1.7, 'the planet, or its ring');
    assert(planetAt(-rx * 0.86 * Math.cos(ROCKET_PLANET[3]), 0.6 - rx * 0.86 * Math.sin(ROCKET_PLANET[3])).ring < 0, 'the ring does not reach out past the ball');
    assert(planetAt(0, 3).front === false && planetAt(0, -2).front === true, 'the ring does not go round the ball');
  });

  test('every side is deep blue with a white and teal rocket in two corners and a ringed planet in the other two', () => {
    const hull = (r: number, g: number, b: number) => r > 205 && g > 212 && b > 222;
    const flame = (r: number, g: number, b: number) => r > 225 && g > 140 && g < 225 && b < 100;
    for (let face = 0; face < 6; face++) {
      const px = side('rocket', face);
      const deep = shareOutside(px, (r, g, b) => r < 60 && g < 120 && b > 45 && b < 160 && b > r + 30);
      assert(deep > 0.6, `side ${face} is only ${(deep * 100).toFixed(0)}% deep blue`);
      assert(diagonal(quartersWith(px, hull, 14)), `side ${face}: white hulls by quarter ${byQuarter(px, hull).join()}`);
      // A flame behind each rocket. (One planet's ring is the same amber, so the other corners are not counted.)
      const flames = byQuarter(px, flame);
      assert(flames.every((n, q) => n >= 4 || quartersWith(px, hull, 14)[q] === 0), `side ${face}: flames by quarter ${flames.join()}`);
      // Something bright and not a rocket in the other two: the planets.
      const hulls = quartersWith(px, hull, 14);
      const bright = byQuarter(px, (r, g, b) => r + g + b > 400);
      assert(bright.every((n, q) => hulls[q] === 1 || n > 45), `side ${face}: no planet in a corner without a rocket (${bright.join()})`);
    }
  });

  test('nothing on it is red, and it is not the Galaxy, the Owl or the Midnight', () => {
    const red = dieGap('rocket', 'Red');
    const orange = dieGap('rocket', 'Orange');
    note(`rocket: the nearest painted texel is ΔLab ${red.toFixed(1)} from Red and ${orange.toFixed(1)} from Orange`);
    assert(red > 40, `a texel of the Rocket is ΔLab ${red.toFixed(1)} from the Red face`);
    assert(orange > 18, `a texel of the Rocket is ΔLab ${orange.toFixed(1)} from the Orange face`);
    assert(dieGap('rocket', 'Blue') > 30, 'a texel of the Rocket is near the Blue face');
    // Its blue is a sea blue: greener than the Galaxy's violet, and bluer and lighter than the Owl's and the Midnight's navy.
    const lab = toLab(skinById('rocket').body);
    assert(lab[1] < toLab(skinById('galaxy').body)[1] - 10, 'the Rocket is as violet as the Galaxy');
    for (const other of ['owl', 'midnight', 'galaxy']) assert(labGap(lab, toLab(skinById(other).body)) > 12, `the Rocket's shell is the ${other}'s`);
    for (let face = 0; face < 6; face++) for (const label of ['Blue', 'Orange', 'Yellow']) {
      assert(bandGap(side('rocket', face), label, 3) > 35, `side ${face}: paint within three texels of the sticker is near ${label}`);
    }
  });
});

/* The Rocket's exhaust (diceRocket.ts). */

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

suite('shop dice E · the Rocket\'s exhaust', () => {
  test('it is a light one: a small pool, no kind of particle of its own, nothing but its own files', () => {
    assert(TUNING.rocket.particles <= 220, `a pool of ${TUNING.rocket.particles}: the Penguin's is 220, the season dice use 360 to 520, and this is a shop dice`);
    const source = readFileSync('src/dice/diceRocket.ts', 'utf8');
    const kinds = new Set(source.match(/Kind\.\w+/g));
    assertEqual([...kinds].sort().join(), 'Kind.GoldFleck,Kind.Smoke,Kind.Steam', 'the kinds it spawns');
    assert(TUNING.rocket.sparkSize >= 0.1, 'a spark is too small to see on a phone');
  });

  test('sparks come off a rolling dice and nothing off one at rest', () => {
    const fx = new DiceRocket(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    fx.thrown();
    run(fx, rolling, 0.5);
    assert(live(fx.pool).length > 6, 'a tumbling dice leaves no trail');
    const still = new DiceRocket(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a dice at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('a puff where it lands, born outside the dice, that never rises as high as its top, and NOTHING once it rests', () => {
    const fx = new DiceRocket(1);
    const dice = [die(0, 0)];
    fx.thrown();
    // Straight down with nothing shed on the way, so what is in the air afterwards is the puff alone.
    dice[0].moving = false;
    for (let y = 2.5; y > HALF_DIE; y -= 0.15) { dice[0].y = y; dice[0].vy = -8; fx.update(FRAME, 0, dice, 1000); }
    assertEqual(live(fx.pool).length, 0, 'something was shed before it landed');
    dice[0].y = HALF_DIE;
    dice[0].vy = 0;
    fx.update(FRAME, 0, dice, 1000);
    const born = live(fx.pool);
    assert(born.length >= (TUNING.rocket.puffCount + TUNING.rocket.sparkCount) * 0.9, `only ${born.length} puffs and sparks where the dice came down`);
    for (const [x, y, z] of born) assert(Math.hypot(x, z) >= HALF_DIE * 1.25 && y < HALF_DIE, 'exhaust is born on the dice, or above its middle');
    // Every frame of its flight: outside the foot of the dice, and below its top. Nothing below the top of a dice
    // can lie between the camera and the face that is the roll.
    let highest = 0;
    run(fx, dice, 1.5, 0, () => {
      for (const [x, y, z] of live(fx.pool)) {
        highest = Math.max(highest, y);
        assert(Math.hypot(x, z) > HALF_DIE * 1.1, 'exhaust came back in over the dice');
      }
    });
    note(`the puff rises to ${highest.toFixed(2)}; the top of a dice is at ${(HALF_DIE * 2).toFixed(2)}`);
    assert(highest > 0.2 && highest < HALF_DIE * 2 - 0.1, `the puff rises to ${highest.toFixed(2)}`);
    // And a dice at rest sheds nothing at all: two seconds later the air and the floor are empty.
    run(fx, dice, 2, 1.5);
    assertEqual(live(fx.pool).length, 0, 'a dice at rest is still shedding');
    fx.dispose();
  });

  test('a real landing: whatever was left in the air on the way down, nothing is over the top face once it rests', () => {
    const fx = new DiceRocket(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    dice[0].moving = false;
    run(fx, dice, 1.5);
    const over = live(fx.pool).filter(([x, y, z]) => Math.hypot(x, z) < HALF_DIE * 0.9 && y > HALF_DIE + 0.02).length;
    assertEqual(over, 0, 'something is sitting over the face on top, which is the roll');
    fx.dispose();
  });

  test('the trail of the other dice never hangs between the camera and the roll of a dice that has stopped', () => {
    /*
      The first dice is at rest, showing its roll. The second flies low
      over it, leaving sparks and smoke, which hang where they are left:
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
    const fx = new DiceRocket(2);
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
    assert(passed > 0, 'the test no longer leaves a trail over the dice at rest: it proves nothing');
    assert(most > 8, 'the dice in the air leaves nothing');
    // The flying dice is past and far away: five frames on, the line to the roll is clear, and the trail elsewhere is still there.
    const far = live(fx.pool).filter(([x]) => x > 1).length;
    dice[1].moving = false;
    dice[1].y = HALF_DIE;
    run(fx, dice, TUNING.rocket.clearSeconds + 2 * FRAME, 0.8);
    assertEqual(inTheLine(live(fx.pool)), 0, 'the other dice\'s trail is lying across the roll');
    assert(far > 0, 'the test leaves no trail anywhere else to compare');
    assert(TUNING.rocket.clearSeconds <= 5 * FRAME, 'the roll is hidden for more than five frames');
    // The same lean the Big Top keeps clear of, which diceCircus.test.ts holds against the butterflies' and the camera.
    assertEqual(LEAN_FORE, CIRCUS_FORE, 'the lean toward the camera is not the Big Top\'s');
    assertEqual(LEAN_SIDE, CIRCUS_SIDE, 'the lean to the sides is not the Big Top\'s');
    assert(typeof DiceCircus === 'function', 'the Big Top');
    fx.dispose();
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceRocket(1);
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, TUNING.rocket.farewell, 'the farewell');
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, TUNING.rocket.farewell, 'it said farewell twice');
    run(fx, [die(1, -1, true)], 1.5);
    assertEqual(live(fx.pool).length, 0, 'a sunk dice is still leaving a trail');
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    run(fx, [d], 0.5);
    assert(live(fx.pool).length > 0, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the dice is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('the pool never grows, whatever is asked of it', () => {
    const fx = new DiceRocket(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, TUNING.rocket.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= TUNING.rocket.particles, 'the pool grew');
    fx.dispose();
  });
});
