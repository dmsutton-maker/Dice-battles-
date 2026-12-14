import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, PRIZE_SKINS, skinById } from '../src/game/diceSkins';
import { holidayDice, holidayOnSale, holidayWindow, HOLIDAYS } from '../src/game/holidays';
import { BLURB_MAX, DIE_BLURBS } from '../src/game/itemBlurbs';
import { COIN_ITEMS } from '../src/game/rarity';
import { TUNING } from '../src/game/tuning';
import { LEAN_FORE as CIRCUS_FORE, LEAN_SIDE as CIRCUS_SIDE } from '../src/dice/diceCircus';
import { DiceFireworks, LEAN_FORE, LEAN_SIDE } from '../src/dice/diceFireworks';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { ParticlePool } from '../src/dice/particles';
import { cardSquare, dieFacePixels, FACE_FRAMES, PatternId, shellSampler, STICKER_FRACTION } from '../src/dice/patterns';
import { daisyAt, EASTER_DAISY, EASTER_EGG, EASTER_RING, EASTER_SEAT, eggAt } from '../src/dice/paintEasterEgg';
import { fireworkAt, FIREWORKS_FALL, FIREWORKS_REACH, FIREWORKS_SEAT, FIREWORKS_STREAMER, FIREWORKS_UP, streamerAt } from '../src/dice/paintFireworks';
import { charmAt, CLOVER_CHARM, CLOVER_SEAT, cloverAt } from '../src/dice/paintLuckyClover';
import { candyCornAt, moonAt, PUMPKIN_EYE, PUMPKIN_SCALE, PUMPKIN_SEAT, PUMPKIN_SIDE_SEAT, pumpkinAt } from '../src/dice/paintPumpkin';
import { sparklerAt, starAt, STARS_EDGE, STARS_SEAT, STARS_SPARKLER, STARS_STAR } from '../src/dice/paintStars';
import { SWEETHEART_LEAN, SWEETHEART_SEAT, sweetheartAt } from '../src/dice/paintSweetheart';
import { cornerSeats, huddleSeats, poleSeats, soloSeats } from '../src/dice/shopPaintKitC';
import type { Seat } from '../src/dice/shopPaintKitC';
import { leanSeats } from '../src/dice/shopPaintKitD';
import { clover, crescent, heart, midSeats, restSeats, spokes, star5 } from '../src/dice/shopPaintKitF';

/*
  Six HOLIDAY dice (14 Dec 2026): Fireworks, Sweetheart, Lucky Clover,
  Easter Egg, Stars and Pumpkin. David: "Make some special event or
  holiday themed dice like new years or valentines day". Each is sold
  only while its holiday is on (src/game/holidays.ts); how that works is
  held by tests/holidays.test.ts, which walks whatever dice carry an
  `event`. This file holds the dice themselves: that each carries the
  right holiday, and what makes each the thing it is named.

  Each is a painter in its own file, which the game's own color test
  (it reads patterns.ts) cannot see: so the color rule is held here.
  The Fireworks alone does something (diceFireworks.ts), and that is
  held here too.

  The rule the six were built to, from the reviews before them: a
  picture folded over an edge or wrapped round a corner is a blob on a
  phone. So every one of these is measured lying WHOLE on its own side,
  clear of the ring round the sticker.

  PRICES ARE NOT PINNED. The whole shelf is priced in one pass after
  this round, so these tests say only that each has a price at all.
*/

const HOLIDAY_OF = { fireworks: 'newyear', sweetheart: 'valentine', luckyclover: 'stpatrick', easteregg: 'easter', stars: 'july4', pumpkin: 'halloween' } as const;
const IDS = Object.keys(HOLIDAY_OF) as (keyof typeof HOLIDAY_OF)[];
const FILES = ['shopPaintKitF', 'paintFireworks', 'paintSweetheart', 'paintLuckyClover', 'paintEasterEgg', 'paintStars', 'paintPumpkin'];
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
type Is = (r: number, g: number, b: number) => boolean;

/** One side of a dice as rows of [r, g, b]. */
function side(id: string, face: number): number[] {
  const skin = skinById(id);
  return dieFacePixels(skin.pattern as Exclude<PatternId, 'plain'>, skin.body, skin.body, face);
}
/** The share of a side's texels OUTSIDE the sticker's ring that `is` is true of. */
function shareOutside(px: number[], is: Is): number {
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
/** The nearest any texel of a whole dice that `is` is true of comes to one face's color, in ΔLab. */
function dieGap(id: string, faceLabel: string, is: Is = () => true): number {
  const face = toLab(faceHex(faceLabel));
  const seen = new Set<number>();
  let nearest = Infinity;
  for (let f = 0; f < 6; f++) {
    const px = side(id, f);
    for (let i = 0; i < px.length; i += 3) {
      const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
      if (seen.has(key) || !is(px[i], px[i + 1], px[i + 2])) continue;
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
function byQuarter(px: number[], is: Is): number[] {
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
const quartersWith = (px: number[], is: Is, least: number): number[] => byQuarter(px, is).map((n) => (n > least ? 1 : 0));
const diagonal = (q: number[]) => q.join() === '1,0,0,1' || q.join() === '0,1,1,0';
const opposite = (a: number[], b: number[]) => diagonal(a) && diagonal(b) && a.join() !== b.join();

/* What a texel is, by its color. Each is loose on purpose: it has to take the lit and the shaded end of a paint. */
const isGold: Is = (r, g, b) => r > 195 && g > 130 && g < 225 && b < 130 && r - b > 90;
const isTeal: Is = (r, g, b) => g > 170 && b > 150 && r < 130;
const isHotPink: Is = (r, g, b) => r > 200 && g < 140 && b > 110 && b < 200;
const isRose: Is = (r, g, b) => r > 105 && r < 235 && g < 115 && b > 40 && b < 150 && r > g * 1.7;
const isWhite: Is = (r, g, b) => r > 238 && g > 232 && b > 232;
const isLeaf: Is = (r, g, b) => g > 150 && r > 70 && r < 215 && b < 170 && g > r + 12 && g > b + 60;
const isLilac: Is = (r, g, b) => b > 195 && r > 140 && r < 242 && g > 115 && g < 232 && b > g + 14 && r > g;
const isButter: Is = (r, g, b) => r > 215 && g > 190 && b > 100 && b < 236 && r - b > 24 && g - b > 12;
const isEggPink: Is = (r, g, b) => r > 215 && g > 110 && g < 232 && b > 150 && b < 240 && r - g > 22 && b > g + 6;
const isBrick: Is = (r, g, b) => r > 140 && r < 215 && g > 50 && g < 120 && b > 35 && b < 110 && r > g * 1.5;
const isSpark: Is = (r, g, b) => r > 225 && g > 170 && b < 215 && r - b > 36;
const isPumpkin: Is = (r, g, b) => r > 150 && g > 50 && g < 150 && b < 80 && r > g * 1.45;
const isGlow: Is = (r, g, b) => r > 240 && g > 215 && b > 130 && b < 228;

suite('shop dice F · six holiday dice', () => {
  test('each is sold for coins in its own holiday, and no other way', () => {
    const real = holidayDice();
    for (const id of IDS) {
      const skin = skinById(id);
      assertEqual(skin.id, id, `${id} is not a skin`);
      assertEqual(skin.event, HOLIDAY_OF[id], `${id}'s holiday`);
      assert(HOLIDAYS.some((h) => h.id === skin.event), `${id}: no such holiday`);
      assert(real.includes(skin), `${id} is not among the game's holiday dice`);
      // A price, and nothing about what it is: the shelf is priced in one pass after this round.
      assert(typeof skin.price === 'number' && skin.price > 0, `${id} has no price`);
      assert(skin.pass !== true && skin.unlock === undefined && skin.paid !== true && skin.prize !== true && skin.retired !== true, `${id} can be had another way`);
      assert(!LADDER_SKINS.includes(skin) && !PASS_SKINS.includes(skin) && !PRIZE_SKINS.includes(skin), `${id} is on the ladder, the pass or a cup`);
      // Never in a Mystery Box or Today's Six: those draw from the coin list.
      assert(!COIN_ITEMS.some((item) => item.kind === 'dice' && item.id === id), `${id} is in the coin list`);
      // Shipped with the holidays themselves, so it needs no date of its own.
      assertEqual(skin.eventSince, undefined, `${id} has a ship date it does not need`);
      // Only the Fireworks does anything.
      assertEqual(skin.effect, id === 'fireworks' ? 'fireworks' : undefined, `${id}'s effect`);
    }
    // Each has a picture of its own. ("stars" was already the Starry dice's pattern, so the Stars dice's is "summerstars".)
    assertEqual(IDS.map((id) => skinById(id).pattern).join(), 'fireworks,sweetheart,luckyclover,easteregg,summerstars,pumpkin', 'the six patterns');
    assertEqual(new Set(IDS.map((id) => HOLIDAY_OF[id])).size, 6, 'two of the six share a holiday');
  });

  test('each can be bought in the middle of its holiday and not a month before it', () => {
    for (const id of IDS) {
      const skin = skinById(id);
      const window = holidayWindow(HOLIDAY_OF[id], 2028);
      const middle = (window.opens + window.closes) / 2;
      assert(holidayOnSale(skin, middle), `${id} is not on sale in the middle of its holiday`);
      assert(!holidayOnSale(skin, window.opens - 30 * 86_400_000), `${id} is on sale a month before its holiday`);
    }
  });

  test('no name or blurb says "die", and every blurb fits', () => {
    // David, 14 Dec 2026: one of them is "a dice". Nothing a player reads says "die".
    for (const id of IDS) {
      const blurb = DIE_BLURBS[id] ?? '';
      assert(blurb.length > 0 && blurb.length <= BLURB_MAX && blurb.length <= 44, `${id}'s blurb is ${blurb.length} characters`);
      for (const text of [skinById(id).name, blurb]) {
        assert(!/\bdie\b/i.test(text), `"${text}" says "die"`);
        // No year, and no numeral of any kind: a holiday dice comes back every year.
        assert(!/\d/.test(text), `"${text}" has a numeral in it`);
      }
    }
  });

  test('no color any of them paints is near a face, and each shell is clear of all six', () => {
    let closest = { d: Infinity, label: '' };
    for (const file of FILES) {
      const source = readFileSync(`src/dice/${file}.ts`, 'utf8');
      const hexes = source.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
      assert(file === 'shopPaintKitF' || hexes.length >= 9, `${file} names only ${hexes.length} colors`);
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

  test('every texel each of the six paints, mixed or not, keeps off all six faces', () => {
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

  test('every shelf card has the holiday\'s own thing in its middle, where the dice has only a plain plate', () => {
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

  test('everything drawn lies WHOLE and flat on its own side, clear of the sticker', () => {
    // The lesson of the animals and the food before these: folded over an edge or round a corner, a picture is a blob on a phone.
    const F = FACE_FRAMES;
    const pieces: [string, Seat[], (lx: number, ly: number) => boolean, number, number, number][] = [
      ['gold burst', cornerSeats(F, true, FIREWORKS_SEAT, 14), (x, y) => fireworkAt(x, y, 0).edge < 0, 0.13, 15.5, 75],
      ['teal burst', cornerSeats(F, false, FIREWORKS_SEAT, 14), (x, y) => fireworkAt(x, y, 1).edge < 0, 0.13, 15, 72],
      ['pink burst', cornerSeats(F, false, FIREWORKS_SEAT, 14), (x, y) => fireworkAt(x, y, 2).edge < 0, 0.13, 15, 78],
      ['streamer', midSeats(F, FIREWORKS_STREAMER[0], 9), (x, y) => streamerAt(x, y) < 0, 0.13, 13, 18],
      ['heart', [...leanSeats(F, true, SWEETHEART_SEAT, SWEETHEART_LEAN, 16), ...leanSeats(F, false, SWEETHEART_SEAT, SWEETHEART_LEAN, 16)], (x, y) => sweetheartAt(x, y) < 0, 0.1, 17, 180],
      ['clover', huddleSeats(F, true, CLOVER_SEAT, 15), (x, y) => cloverAt(x, y).edge < 0, 0.13, 15.5, 180],
      ['gold clover', huddleSeats(F, false, CLOVER_SEAT, 15), (x, y) => charmAt(x, y).edge < 0, 0.13, 14.5, 170],
      ['egg', [...huddleSeats(F, true, EASTER_SEAT, 16), ...huddleSeats(F, false, EASTER_SEAT, 16)], (x, y) => eggAt(x, y).edge < 0, EASTER_RING, 17, 150],
      ['daisy', midSeats(F, EASTER_DAISY[0], 6), (x, y) => daisyAt(x, y).edge < 0, EASTER_RING, 6, 30],
      // A star and a lantern are as big as a corner takes: the first build's were 128 and 226 texels.
      ['star', cornerSeats(F, true, STARS_SEAT, 16), (x, y) => starAt(x, y) < 0, 0.13, 18.5, 170],
      ['sparkler', cornerSeats(F, false, STARS_SEAT, 16), (x, y) => sparklerAt(x, y).edge < 0, 0.13, 17, 70],
      ['lantern', soloSeats(F, PUMPKIN_SEAT, 18), (x, y) => pumpkinAt(x, y, PUMPKIN_SCALE[0]).edge < 0, 0.13, 20.5, 260],
      ['plain pumpkin', restSeats(F, PUMPKIN_SEAT, 18).filter((seat) => seat.kind === 0), (x, y) => pumpkinAt(x, y, PUMPKIN_SCALE[1]).edge < 0, 0.13, 19.5, 235],
      ['moon', poleSeats(F, PUMPKIN_SIDE_SEAT, 14), (x, y) => moonAt(x, y) < 0, 0.13, 13, 60],
      ['candy corn', restSeats(F, PUMPKIN_SIDE_SEAT, 14).filter((seat) => seat.kind === 1), (x, y) => candyCornAt(x, y).edge < 0, 0.13, 14.5, 80],
    ];
    for (const [name, seats, covers, ringWidth, across, area] of pieces) {
      assertEqual(seats.length % 6, 0, `${name}: ${seats.length} seats`);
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

  test('the shapes and the seats of the kit do what they say', () => {
    // A heart: its point at the origin, a notch between its lobes, 1.21 wide and 1.10 tall.
    assert(heart(0, 5, 10) < 0 && heart(0, -0.5, 10) > 0 && heart(0, 10.6, 10) > 0 && heart(2.5, 10.6, 10) < 0, 'a heart has no notch');
    assert(heart(5.9, 7.5, 10) < 0 && heart(6.3, 7.5, 10) > 0 && heart(2.5, 10.9, 10) < 0 && heart(2.5, 11.3, 10) > 0, 'a heart is the wrong size');
    assertEqual(heart(-3, 4, 10), heart(3, 4, 10), 'a heart is lopsided');
    // A star: five points, each as far out as the first, and a notch between each pair.
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      assert(star5(Math.sin(a) * 8.6, Math.cos(a) * 8.6, 9) < 0 && star5(Math.sin(a) * 9.4, Math.cos(a) * 9.4, 9) > 0, `a star has no point ${k}`);
      const n = a + Math.PI / 5;
      assert(star5(Math.sin(n) * 5.5, Math.cos(n) * 5.5, 9) > 0 && star5(Math.sin(n) * 3.5, Math.cos(n) * 3.5, 9) < 0, `a star has no notch ${k}`);
    }
    // A crescent is a disc with a bite out of one side.
    assert(crescent(-5, 0, 7, 6, 3, 0) < 0 && crescent(3, 0, 7, 6, 3, 0) > 0 && crescent(-7.5, 0, 7, 6, 3, 0) > 0, 'a crescent');
    // A clover: four leaves, each a heart with its point in the middle, and gaps on the diagonals.
    for (const [x, y, leaf] of [[0, 5, 0], [5, 0, 1], [0, -5, 2], [-5, 0, 3]]) {
      const part = clover(x, y, 7.5);
      assert(part.edge < 0 && part.leaf === leaf, `a clover has no leaf ${leaf}`);
    }
    assert(clover(6.5, 6.5, 7.5).edge > 0 && clover(0, 9, 7.5).edge > 0, 'a clover is a disc');
    // Spokes: the nearest of several rays, and how far along it.
    const hit = spokes(5, 0.5, 8, 2, 6);
    assert(Math.abs(hit.d - 0.5) < 1e-9 && hit.ray === 0 && Math.abs(hit.along - 5) < 1e-9, 'a spoke');
    assertEqual(spokes(0, 5, 8, 2, 6).ray, 2, 'the spoke straight up');
    assert(Math.abs(spokes(8, 0, 8, 2, 6).d - 2) < 1e-9, 'past the end of a spoke');
    // Seats along the edges: four to a side, each the same distance out, "up" toward its edge.
    const mids = midSeats(FACE_FRAMES, 28, 8);
    assertEqual(mids.length, 24, 'seats along the edges');
    for (const s of mids) {
      assert(Math.abs(Math.hypot(s.u, s.v) - 28) < 1e-9 && (s.u === 0 || s.v === 0), 'a seat is not at the middle of an edge');
      assert(Math.abs(-Math.sin(s.rot) * s.u + Math.cos(s.rot) * s.v - 28) < 1e-9, 'a seat does not face its edge');
    }
    // The four corners of a side are four different seats: one lantern's, one at the pole, and two left over.
    const corner = (s: Seat) => `${s.face}:${Math.sign(s.u)},${Math.sign(s.v)}`;
    const taken = [...soloSeats(FACE_FRAMES, 22, 10), ...poleSeats(FACE_FRAMES, 22, 10), ...restSeats(FACE_FRAMES, 22, 10)].map(corner);
    assertEqual(restSeats(FACE_FRAMES, 22, 10).length, 12, 'the corners left over');
    assertEqual(new Set(taken).size, 24, 'two things share a corner of a side, or a corner is empty');
    // Of the two left over, kind 0 is straight across the side from the lantern and kind 1 is next to it.
    const solo = soloSeats(FACE_FRAMES, 22, 10);
    for (const rest of restSeats(FACE_FRAMES, 22, 10)) {
      const lantern = solo.find((seat) => seat.face === rest.face)!;
      const across = Math.sign(rest.u) === -Math.sign(lantern.u) && Math.sign(rest.v) === -Math.sign(lantern.v);
      assertEqual(rest.kind, across ? 0 : 1, `the corner ${corner(rest)} left over`);
    }
    for (let f = 0; f < 6; f++) assertEqual(restSeats(FACE_FRAMES, 22, 10).filter((seat) => seat.face === f).map((seat) => seat.kind).sort().join(), '0,1', `side ${f}`);
  });
});

suite('shop dice F · Fireworks', () => {
  test('three kinds of burst, each sparks flying out from a hot middle, each as big as a corner takes', () => {
    for (let kind = 0; kind < 3; kind++) {
      const reach = FIREWORKS_REACH[kind];
      const up = FIREWORKS_UP[kind];
      assert(fireworkAt(0, up, kind).edge < 0 && fireworkAt(0, up, kind).hot > 0.9, `burst ${kind} has no hot middle`);
      // Round the burst at two thirds of the way out there are sparks and gaps between them: it is not a disc.
      let on = 0;
      let flips = 0;
      let was = false;
      for (let k = 0; k < 360; k++) {
        const a = (k / 360) * Math.PI * 2;
        const inside = fireworkAt(Math.cos(a) * 5.4, up + Math.sin(a) * 5.4, kind).edge < 0;
        if (inside) on++;
        if (k > 0 && inside !== was) flips++;
        was = inside;
      }
      assert(flips >= 10, `burst ${kind} has only ${flips / 2} rays`);
      assert(on > 30 && on < 250, `burst ${kind} covers ${on} of 360 degrees two thirds of the way out`);
      // And nothing of it past its reach.
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * Math.PI * 2;
        assert(fireworkAt(Math.cos(a) * (reach + 0.4), Math.sin(a) * (reach + 0.4), kind).edge > 0, `burst ${kind} reaches past ${reach}`);
      }
      assert(reach >= 8, `burst ${kind} reaches only ${reach} texels`);
    }
  });

  test('a burst is a firework and not a snowflake: no six or eight arms, a dark gap round the middle, heads on the trails, and it falls', () => {
    // The first build's gold burst was eight straight spokes of one length joined at the middle: a snowflake.
    const turnsAt = (kind: number, r: number): number => {
      let flips = 0;
      let was = fireworkAt(r, FIREWORKS_UP[kind], kind).edge < 0;
      for (let k = 1; k <= 720; k++) {
        const a = (k / 720) * Math.PI * 2;
        const inside = fireworkAt(Math.cos(a) * r, FIREWORKS_UP[kind] + Math.sin(a) * r, kind).edge < 0;
        if (inside !== was) flips++;
        was = inside;
      }
      return flips / 2;
    };
    for (let kind = 0; kind < 3; kind++) {
      const up = FIREWORKS_UP[kind];
      // An odd number of long trails, counted where only the long ones reach: never the six of a snowflake or the eight of an asterisk.
      const long = turnsAt(kind, 6.9);
      assert(long === 5 || long === 7, `burst ${kind} has ${long} long trails`);
      // Dark all the way round between the hot middle and where the trails start.
      for (let k = 0; k < 36; k++) {
        const a = (k / 36) * Math.PI * 2;
        assert(fireworkAt(Math.cos(a) * 2.05, up + Math.sin(a) * 2.05, kind).edge > 0, `burst ${kind}: a trail is joined to the middle`);
      }
      // A trail is thicker at its head than where it starts: measured across the one that flies straight toward the corner.
      const wide = (out: number) => { let x = 0; while (x < 3 && fireworkAt(x, up + out, kind).edge < 0) x += 0.05; return x; };
      assert(wide(6.4) > wide(3.3) + 0.4, `burst ${kind}: a trail is ${wide(3.3).toFixed(2)} wide near the middle and ${wide(6.4).toFixed(2)} at its head`);
      // And it is FALLING. Follow the trail that flies out sideways and a little up (18 degrees for the gold one,
      // 39 for the others): a straight spoke keeps its slope, and this one's drops the further out it is.
      const slope = Math.tan(kind === 0 ? Math.PI / 10 : Math.PI / 2 - (2 * Math.PI) / 7);
      const ridge = (x: number): number => {
        let sum = 0;
        let n = 0;
        for (let y = x * slope - 1.6; y <= x * slope + 1.6; y += 0.01) if (fireworkAt(x, up + y, kind).edge < 0) { sum += y; n++; }
        assert(n > 20, `burst ${kind}: no trail at ${x} out`);
        return sum / n / x;
      };
      assert(FIREWORKS_FALL[kind] > 0 && ridge(5.4) < ridge(3.4) - 0.005, `burst ${kind}: its trails are straight (${ridge(3.4).toFixed(3)} then ${ridge(5.4).toFixed(3)})`);
      assert(ridge(3.4) < slope, `burst ${kind}: a trail rises instead of falling`);
      note(`burst ${kind}: ${long} long trails; the sideways one slopes ${ridge(3.4).toFixed(3)} then ${ridge(5.4).toFixed(3)}, where a straight spoke keeps ${slope.toFixed(3)}`);
    }
    // Uneven: the gold one has long trails and short ones by turns.
    assertEqual(turnsAt(0, 4.2), 10, 'the gold burst\'s trails, long and short, counted near the middle');
    assertEqual(turnsAt(0, 6.9), 5, 'the gold burst\'s long trails');
  });

  test('every side is a dark sky with gold in two corners, teal in a third and pink in the fourth', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('fireworks', face);
      // Deep gold only: the pale heads of the trails are not counted, so a burst's count is its trails'.
      const gold = quartersWith(px, isGold, 20);
      const teal = byQuarter(px, isTeal);
      const pink = byQuarter(px, isHotPink);
      assert(diagonal(gold), `side ${face}: gold bursts in ${gold.join()}`);
      // The other two corners: one is mostly teal and the other mostly pink.
      const others = [0, 1, 2, 3].filter((q) => gold[q] === 0);
      const [a, b] = others;
      assert((teal[a] > 40 && pink[b] > 25 && teal[a] > pink[a] * 2 && pink[b] > teal[b] * 2) || (teal[b] > 40 && pink[a] > 25 && teal[b] > pink[b] * 2 && pink[a] > teal[a] * 2), `side ${face}: teal ${teal.join()} pink ${pink.join()}`);
      // The sky is still most of it: a dark dice with bursts on it, not a bright one.
      const dark = shareOutside(px, (r, g, b2) => r < 110 && g < 90 && b2 < 160);
      assert(dark > 0.5, `side ${face}: only ${(dark * 100).toFixed(0)}% of it is sky`);
    }
    note(`sky on side 0: ${(shareOutside(side('fireworks', 0), (r, g, b) => r < 110 && g < 90 && b < 160) * 100).toFixed(0)}%`);
  });

  test('the gold is not the Yellow face, the pink is not Red or Purple, the teal is not Green', () => {
    assert(dieGap('fireworks', 'Yellow', isGold) > 20, `gold is ${dieGap('fireworks', 'Yellow', isGold).toFixed(1)} from Yellow`);
    assert(dieGap('fireworks', 'Red', isHotPink) > 25 && dieGap('fireworks', 'Purple', isHotPink) > 25, 'the pink is near Red or Purple');
    assert(dieGap('fireworks', 'Green', isTeal) > 25, 'the teal is near Green');
    note(`gold to Yellow ${dieGap('fireworks', 'Yellow', isGold).toFixed(1)}, pink to Red ${dieGap('fireworks', 'Red', isHotPink).toFixed(1)} and Purple ${dieGap('fireworks', 'Purple', isHotPink).toFixed(1)}, teal to Green ${dieGap('fireworks', 'Green', isTeal).toFixed(1)}`);
  });
});

suite('shop dice F · Sweetheart', () => {
  test('a heart is tipped over, an eighth of a turn from pointing at the corner', () => {
    // Point to the corner, a heart's two straight sides run along the two edges of the dice: it read as a bracket.
    assert(Math.abs(Math.abs(SWEETHEART_LEAN) - Math.PI / 4) < 1e-9, 'the hearts are not tipped an eighth of a turn');
    // It has its notch and its point.
    let top = -99;
    let bottom = 99;
    for (let y = -20; y <= 20; y += 0.25) if (sweetheartAt(0, y) < 0) { top = Math.max(top, y); bottom = Math.min(bottom, y); }
    let high = -99;
    for (let y = -20; y <= 20; y += 0.25) if (sweetheartAt(3.75, y) < 0) high = Math.max(high, y);
    assert(high > top + 1, 'a heart has no notch between its lobes');
    assert(top - bottom > 13, `a heart is ${(top - bottom).toFixed(1)} texels from notch to point`);
  });

  test('every side is blush pink with two deep rose hearts and two white ones, and lace round the sticker', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('sweetheart', face);
      const rose = quartersWith(px, isRose, 90);
      const white = quartersWith(px, isWhite, 90);
      assert(opposite(rose, white), `side ${face}: rose hearts in ${rose.join()}, white in ${white.join()}`);
      const blush = shareOutside(px, (r, g, b) => r > 215 && g > 140 && g < 232 && b > 160 && b < 236 && r - g > 18);
      assert(blush > 0.3, `side ${face}: only ${(blush * 100).toFixed(0)}% of it is blush paper`);
      // The lace: white all the way round, just outside the rose band.
      let lace = 0;
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * Math.PI * 2;
        const x = Math.round(31.5 + Math.cos(a) * (RADIUS * 1.12 + 1.5));
        const y = Math.round(31.5 + Math.sin(a) * (RADIUS * 1.12 + 1.5));
        const i = (y * S + x) * 3;
        if (px[i] > 225 && px[i + 1] > 190 && px[i + 2] > 200) lace++;
      }
      assert(lace >= 60, `side ${face}: lace at only ${lace} of 72 places round the sticker`);
    }
  });

  test('the rose is deep, darker than the Red face and far from it and from Purple', () => {
    const red = dieGap('sweetheart', 'Red', isRose);
    const purple = dieGap('sweetheart', 'Purple');
    assert(red > 20, `the rose comes within ${red.toFixed(1)} of Red`);
    assert(purple > 35, `the dice comes within ${purple.toFixed(1)} of Purple`);
    assert(toLab('#b01f58')[0] < toLab(faceHex('Red'))[0] - 4, 'the rose is no darker than the Red face');
    note(`rose to Red ${red.toFixed(1)}; nearest texel to Purple ${purple.toFixed(1)}`);
  });
});

suite('shop dice F · Lucky Clover', () => {
  test('a clover has FOUR leaves, green or gold, and the gold one is turned an eighth of a turn from the green', () => {
    // Round each clover at two thirds of its size: four leaves and four gaps.
    const leaves = (inside: (x: number, y: number) => boolean): { n: number; first: number } => {
      let flips = 0;
      let first = -1;
      let was = inside(6.4 * Math.cos(0.01), 6.4 * Math.sin(0.01));
      for (let k = 1; k <= 720; k++) {
        const a = (k / 720) * Math.PI * 2 + 0.01;
        const now = inside(Math.cos(a) * 6.4, Math.sin(a) * 6.4);
        if (now !== was) { flips++; if (first < 0 && now) first = a; }
        was = now;
      }
      return { n: flips / 2, first };
    };
    const green = leaves((x, y) => cloverAt(x, y - 1.4).edge < 0);
    const gold = leaves((x, y) => charmAt(x, y - CLOVER_CHARM[0]).edge < 0);
    assertEqual(green.n, 4, 'the leaves of a green clover, counted round it');
    assertEqual(gold.n, 4, 'the leaves of a gold clover, counted round it');
    const turned = Math.abs((((gold.first - green.first) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2) - Math.PI / 4);
    assert(turned < 0.06, `the gold clover is ${turned.toFixed(2)} radians off an eighth of a turn from the green one`);
    assert(Math.abs(CLOVER_CHARM[2] - Math.PI / 4) < 1e-9, 'the gold clover is not turned an eighth of a turn');
    // No horseshoe: the first build's read as a hook on a phone. Nothing in the painter draws one.
    assert(!/horseshoeAt|drawHorseshoe/.test(readFileSync('src/dice/paintLuckyClover.ts', 'utf8')), 'the horseshoe is back');
  });

  test('every side is emerald with two green clovers and two gold ones', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('luckyclover', face);
      const leaves = quartersWith(px, isLeaf, 70);
      // The gold of a charm, from its lit half to its shaded one.
      const charms = quartersWith(px, (r, g, b) => r > 140 && g > 90 && b < 175 && r - b > 70 && r > g, 90);
      assert(opposite(leaves, charms), `side ${face}: green clovers in ${leaves.join()}, gold ones in ${charms.join()}`);
      const felt = shareOutside(px, (r, g, b) => r < 60 && g > 40 && g < 160 && b > 30 && b < 125 && g > b);
      assert(felt > 0.5, `side ${face}: only ${(felt * 100).toFixed(0)}% of it is emerald felt`);
    }
  });

  test('the shell is darker and bluer than the Green face, a leaf is yellower, and Green sits in gold', () => {
    const green = toLab(faceHex('Green'));
    const shell = toLab(skinById('luckyclover').body);
    assert(shell[0] < green[0] - 30, 'the shell is not much darker than the Green face');
    // The gold of a charm is an amber, clear of the Yellow and Orange faces.
    const amber: Is = (r, g, b) => r > 140 && g > 90 && b < 175 && r - b > 70 && r > g;
    assert(dieGap('luckyclover', 'Yellow', amber) > 20 && dieGap('luckyclover', 'Orange', amber) > 20, `the gold is ${dieGap('luckyclover', 'Yellow', amber).toFixed(1)} from Yellow and ${dieGap('luckyclover', 'Orange', amber).toFixed(1)} from Orange`);
    assert(shell[2] < green[2] - 25, 'the shell is not bluer than the Green face');
    assert(labGap(shell, green) > 50, `the shell is only ${labGap(shell, green).toFixed(1)} from Green`);
    const leaf = dieGap('luckyclover', 'Green', isLeaf);
    assert(leaf > 15, `a leaf comes within ${leaf.toFixed(1)} of the Green face`);
    assert(toLab('#8fd45a')[2] > green[2] + 12, 'a leaf is no yellower than the Green face');
    // No leaf green anywhere near the sticker: within four texels of it there is only gold and felt.
    for (let face = 0; face < 6; face++) {
      const px = side('luckyclover', face);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - 31.5, y - 31.5);
        const i = (y * S + x) * 3;
        if (d > RADIUS && d < RADIUS + 4) assert(!isLeaf(px[i], px[i + 1], px[i + 2]), `side ${face}: a leaf touches the ring at ${x}, ${y}`);
      }
    }
    note(`shell to Green ${labGap(shell, green).toFixed(1)}; nearest leaf texel to Green ${leaf.toFixed(1)}`);
  });
});

suite('shop dice F · Easter Egg', () => {
  test('an egg is fatter at one end than the other, and is decorated: a band, a zigzag and a row of dots', () => {
    const [, long, fat, thin] = EASTER_EGG;
    assert(fat > thin * 1.4 && long + fat + thin > 16, 'an egg is a ball, or a small one');
    const wide = (t: number) => { let w = 0; for (let x = 0; x < 10; x += 0.1) if (eggAt(x, -t + EASTER_EGG[0]).edge < 0) w = x; return w; };
    assert(wide(0) > wide(long) + 2, 'an egg is as wide at its narrow end as at its fat one');
    // On the painted dice an egg carries at least four paints besides its outline.
    const px = side('easteregg', 0);
    const paints = new Set<string>();
    for (let y = 0; y < 22; y++) for (let x = 0; x < 22; x++) {
      const i = (y * S + x) * 3;
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      if (isLilac(r, g, b)) paints.add('lilac');
      else if (isButter(r, g, b)) paints.add('butter');
      else if (isEggPink(r, g, b)) paints.add('pink');
      else if (r > 215 && g > 100 && g < 170 && b > 90 && b < 160) paints.add('coral');
      else if (b > 215 && g > 170 && r < 170) paints.add('sky');
    }
    assert(paints.size >= 4, `an egg is painted in only ${[...paints].join(', ')}`);
  });

  test('every side is a spring meadow with two lilac eggs, two pink ones and four daisies', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('easteregg', face);
      const lilac = byQuarter(px, isLilac);
      const pink = byQuarter(px, isEggPink);
      const mostly = lilac.map((n, q) => (n > 50 && n > pink[q] * 1.5 ? 'L' : pink[q] > 50 && pink[q] > n * 1.5 ? 'P' : '?')).join('');
      assert(mostly === 'LPPL' || mostly === 'PLLP', `side ${face}: eggs ${mostly} (lilac ${lilac.join()}, pink ${pink.join()})`);
      const meadow = shareOutside(px, (r, g, b) => g > 190 && r > 130 && r < 235 && b > 120 && b < 225 && g > r + 8 && g > b + 8);
      assert(meadow > 0.35, `side ${face}: only ${(meadow * 100).toFixed(0)}% of it is meadow`);
      // A daisy at the middle of each edge: a golden heart there.
      for (const [x, y] of [[32 + EASTER_DAISY[0], 32], [32 - EASTER_DAISY[0], 32], [32, 32 + EASTER_DAISY[0]], [32, 32 - EASTER_DAISY[0]]]) {
        const i = (Math.floor(y - 0.5) * S + Math.floor(x - 0.5)) * 3;
        assert(px[i] > 200 && px[i + 1] > 150 && px[i + 2] < 130, `side ${face}: no daisy at ${x}, ${y}`);
      }
    }
  });

  test('pastel, but it reads: a dark line round every egg, pink against the green, and nothing near Purple, Yellow, Red or Green', () => {
    // The line round an egg is far darker than the meadow it lies on.
    const ink = toLab('#4a3a6a');
    const meadow = toLab(skinById('easteregg').body);
    assert(meadow[0] - ink[0] > 50, 'the line round an egg is not much darker than the meadow');
    let inked = 0;
    const px = side('easteregg', 2);
    for (let i = 0; i < px.length; i += 3) if (px[i] < 130 && px[i + 1] < 110 && px[i + 2] > 80 && px[i + 2] < 160) inked++;
    assert(inked > 110, `only ${inked} texels of a side are the eggs' outline`);
    // The first build's second egg was butter on pale mint, 21 apart: the palest thing in its round. Both eggs now
    // stand well off the meadow in COLOR, not only in their outline.
    assert(labGap(toLab('#f7a8c4'), meadow) > 45 && labGap(toLab('#c3a6f0'), meadow) > 45, `an egg is ${labGap(toLab('#f7a8c4'), meadow).toFixed(0)} and ${labGap(toLab('#c3a6f0'), meadow).toFixed(0)} from the meadow`);
    // And the meadow is a color, not a tint: the first build's was a mint with a chroma of 27.
    assert(Math.hypot(meadow[1], meadow[2]) > 36, `the meadow's chroma is ${Math.hypot(meadow[1], meadow[2]).toFixed(0)}`);
    for (const face of ['Purple', 'Yellow', 'Green', 'Red']) {
      const gap = dieGap('easteregg', face);
      assert(gap > 25, `the dice comes within ${gap.toFixed(1)} of ${face}`);
    }
    note(`nearest texel to Purple ${dieGap('easteregg', 'Purple').toFixed(1)}, Yellow ${dieGap('easteregg', 'Yellow').toFixed(1)}, Green ${dieGap('easteregg', 'Green').toFixed(1)}, Red ${dieGap('easteregg', 'Red').toFixed(1)}`);
  });

  test('the Green sticker never meets the green shell: white round it, then a violet rim', () => {
    // Green on green was the worry of the first build: a white ring that ran straight into pale mint.
    const green = toLab(faceHex('Green'));
    for (let face = 0; face < 6; face++) {
      const px = side('easteregg', face);
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * Math.PI * 2;
        const at = (d: number) => {
          const i = (Math.round(31.5 + Math.sin(a) * d) * S + Math.round(31.5 + Math.cos(a) * d)) * 3;
          return toLab(hexOf(px[i], px[i + 1], px[i + 2]));
        };
        // Just outside the sticker: white, as far from Green as paint gets.
        assert(labGap(at(RADIUS + 1.6), green) > 60, `side ${face}: the ring is ${labGap(at(RADIUS + 1.6), green).toFixed(0)} from Green`);
        // Then the rim: somewhere in the next few texels the paint is much darker than the white and bluer than any grass.
        let rim = false;
        for (let d = RADIUS * (1.02 + EASTER_RING) - 1; d <= RADIUS * (1.02 + EASTER_RING) + 2.5; d += 0.5) {
          const lab = at(d);
          if (lab[0] < 80 && lab[2] < -6) rim = true;
        }
        assert(rim, `side ${face}: no violet rim round the ring at ${k * 5} degrees`);
      }
    }
  });
});

suite('shop dice F · Stars', () => {
  test('a star has five points and is as big as a corner takes, and a sparkler is a burst on a wire', () => {
    const [up, reach] = STARS_STAR;
    let flips = 0;
    let was = false;
    for (let k = 0; k <= 360; k++) {
      const a = (k / 360) * Math.PI * 2 + 0.01;
      const inside = starAt(Math.cos(a) * reach * 0.78, Math.sin(a) * reach * 0.78 + up) < 0;
      if (k > 0 && inside !== was) flips++;
      was = inside;
    }
    assertEqual(flips, 10, 'the points of a star, counted round it');
    assert(reach >= 10, `a star reaches only ${reach} texels: the first build's 8.8 was a speck beside the Starry dice's`);
    // The sparkler: a burst about its middle, and a wire out of it toward the corner of the dice, thick enough to see.
    const mid = STARS_SPARKLER[3];
    assert(sparklerAt(0, mid).burst < 0 && sparklerAt(0, 10).wire < 0 && sparklerAt(0, 10).burst > 0 && sparklerAt(2, 10).edge > 0, 'the sparkler has no wire');
    assert(sparklerAt(0.6, 10).wire < 0, 'the wire is a hair');
    assert(sparklerAt(0, -10).edge > 0, 'the sparkler has a wire out of both sides');
    // No bunting: the first build's three flags on a string were a tick mark on a phone.
    assert(!/bunting/i.test(readFileSync('src/dice/paintStars.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'the bunting is back');
  });

  test('every side is a navy night with a WHITE star, a RED star and two warm sparklers', () => {
    // Red, white and blue. The red star is what no other dark blue dice has (Starry, Midnight, Galaxy, Moon, Owl, Rocket).
    for (let face = 0; face < 6; face++) {
      const px = side('stars', face);
      const white = byQuarter(px, isWhite);
      const brick = byQuarter(px, isBrick);
      const sparks = quartersWith(px, isSpark, 30);
      // One quarter is the white star's, the one across from it the red star's, and the other two the sparklers'.
      const whiteQ = white.indexOf(Math.max(...white));
      const redQ = brick.indexOf(Math.max(...brick));
      assertEqual(whiteQ + redQ, 3, `side ${face}: the white star is in quarter ${whiteQ} and the red one in ${redQ}`);
      assert(white[whiteQ] > 45 && brick[redQ] > 60, `side ${face}: white ${white.join()}, red ${brick.join()}`);
      assert(brick[whiteQ] < 6 && brick[3 - redQ] < 6, `side ${face}: red outside its own star (${brick.join()})`);
      // The red star has a white edge all round it: white in its quarter too, but less than a whole white star.
      assert(white[redQ] > 12 && white[redQ] < white[whiteQ], `side ${face}: the red star has no white edge (${white.join()})`);
      const stars = [0, 0, 0, 0].map((_, q) => (q === whiteQ || q === redQ ? 1 : 0));
      assert(opposite(stars, sparks), `side ${face}: stars in ${stars.join()}, sparklers in ${sparks.join()}`);
      const navy = shareOutside(px, (r, g, b) => r < 70 && g < 100 && b > 50 && b < 170 && b > r + 30);
      assert(navy > 0.5, `side ${face}: only ${(navy * 100).toFixed(0)}% of it is navy sky`);
    }
    assert(STARS_EDGE >= 1.8, 'the white edge of a red star is too thin to see once the ink line is drawn over it');
  });

  test('it is not a flag: no stripes, no canton, and the red is one star a side in a muted brick far from the Red face', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('stars', face);
      const brick = shareOutside(px, isBrick);
      assert(brick < 0.06, `side ${face}: ${(brick * 100).toFixed(1)}% of it is red`);
      // No stripe: no row and no column of a side is more than a fifth red or more than half white.
      for (let k = 0; k < S; k++) {
        let redRow = 0;
        let redCol = 0;
        let whiteRow = 0;
        let whiteCol = 0;
        for (let j = 0; j < S; j++) {
          const a = (k * S + j) * 3;
          const b = (j * S + k) * 3;
          if (isBrick(px[a], px[a + 1], px[a + 2])) redRow++;
          if (isBrick(px[b], px[b + 1], px[b + 2])) redCol++;
          if (Math.hypot(j - 31.5, k - 31.5) > RADIUS * 1.22 && isWhite(px[a], px[a + 1], px[a + 2])) whiteRow++;
          if (Math.hypot(k - 31.5, j - 31.5) > RADIUS * 1.22 && isWhite(px[b], px[b + 1], px[b + 2])) whiteCol++;
        }
        assert(redRow < S / 5 && redCol < S / 5 && whiteRow < S / 2 && whiteCol < S / 2, `side ${face}: line ${k} is a stripe`);
      }
    }
    const red = dieGap('stars', 'Red', isBrick);
    const blue = dieGap('stars', 'Blue');
    assert(red > 15, `the brick comes within ${red.toFixed(1)} of the Red face`);
    assert(blue > 40, `the dice comes within ${blue.toFixed(1)} of the Blue face`);
    const brick = toLab('#b24a3f');
    const face = toLab(faceHex('Red'));
    assert(Math.hypot(brick[1], brick[2]) < Math.hypot(face[1], face[2]) - 15, 'the brick is as vivid as the Red face');
    note(`brick to Red ${red.toFixed(1)}; nearest texel to Blue ${blue.toFixed(1)}`);
  });
});

suite('shop dice F · Pumpkin', () => {
  test('a lantern is a wide ribbed pumpkin with a stalk, two round eyes, and a smile that turns UP', () => {
    const [ex, ey, er] = PUMPKIN_EYE;
    // Wider than tall, with a stalk on top.
    let wide = 0;
    let tall = 0;
    for (let t = 0; t < 14; t += 0.1) {
      if (pumpkinAt(t, 0.2).body < 0) wide = t;
      if (pumpkinAt(0, t + 0.2).body < 0) tall = t;
    }
    assert(wide > tall * 1.3, `the pumpkin is ${(wide * 2).toFixed(1)} wide and ${(tall * 2).toFixed(1)} tall`);
    assert(pumpkinAt(0.5, 8).stalk < 0 && pumpkinAt(0.5, -8).stalk > 0, 'the stalk');
    // Two eyes, round, side by side above the smile.
    for (const sx of [-1, 1]) {
      assert(pumpkinAt(sx * ex, ey + 0.2).eyes < 0, 'an eye is missing');
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        assert(pumpkinAt(sx * ex + Math.cos(a) * (er - 0.3), ey + 0.2 + Math.sin(a) * (er - 0.3)).eyes < 0, 'an eye is not round');
        assert(pumpkinAt(sx * ex + Math.cos(a) * (er + 0.3), ey + 0.2 + Math.sin(a) * (er + 0.3)).eyes > 0, 'an eye is not round');
      }
    }
    // The smile: lowest in the middle, its two ends higher. That is a smile; the other way up is a frown.
    const lowest = (x: number) => { for (let y = -7; y < 3; y += 0.05) if (pumpkinAt(x, y + 0.2).face < 0) return y; return 99; };
    assert(lowest(0) < -3.5 && lowest(4.6) > lowest(0) + 1.5 && lowest(-4.6) > lowest(0) + 1.5, `the mouth: ${lowest(-4.6).toFixed(1)}, ${lowest(0).toFixed(1)}, ${lowest(4.6).toFixed(1)}`);
    // Everything carved is inside the pumpkin, with skin all round it: on the dice, and with the nose the shelf card adds.
    for (const nosed of [false, true]) for (let y = -8; y <= 8; y += 0.25) for (let x = -11; x <= 11; x += 0.25) {
      const at = pumpkinAt(x, y, 1, nosed);
      if (at.face < 0) assert(at.body < -0.5, `the face is cut through the edge of the pumpkin at ${x}, ${y}`);
    }
    // Eyes big enough to be two eyes on a phone, and not one blot: dark skin between them and between them and the smile.
    assert(er >= 1.8, `an eye is ${er} texels: the first build's 1.55 ran together with the nose`);
    assert(pumpkinAt(0, ey + 0.2).face > 0.8, 'the eyes are one hole');
    assert(pumpkinAt(ex, ey + 0.2 - er - 1.1).face > 0.3, 'an eye runs into the smile');
    assert(pumpkinAt(0, 0.2 - 0.9).face > 0.5 && pumpkinAt(0, 0.2 - 0.9, 1, true).face < 0, 'the nose is carved on the dice, or missing from the card');
    // Ribs: grooves from the stalk to the foot, bowed out like the lines on a globe. They are what says pumpkin, not orange.
    let grooves = 0;
    let inGroove = false;
    for (let x = -10; x <= 10; x += 0.05) {
      const now = pumpkinAt(x, 0.2).body < 0 && pumpkinAt(x, 0.2).groove < 0.3;
      if (now && !inGroove) grooves++;
      inGroove = now;
    }
    assertEqual(grooves, 4, 'the grooves across the middle of a pumpkin');
    const grooveX = (y: number) => { for (let x = 4; x < 10; x += 0.02) if (pumpkinAt(x, y + 0.2).groove < 0.05) return x; return 0; };
    assert(grooveX(0) > grooveX(4.5) + 0.8, `a groove is as far out near the stalk (${grooveX(4.5).toFixed(1)}) as at the middle (${grooveX(0).toFixed(1)}): it is a straight line`);
  });

  test('ONE lantern to a corner of the dice: no corner shows more than one pair of eyes', () => {
    // Three round a corner would be six eyes in a ring (the first Owl). Six lanterns sit in six different corners.
    const cornerOf = (s: Seat) => {
      const F = FACE_FRAMES[s.face];
      return [0, 1, 2].map((k) => F.n[k] + Math.sign(s.u) * F.u[k] + Math.sign(s.v) * F.v[k]).join();
    };
    const lanterns = soloSeats(FACE_FRAMES, PUMPKIN_SEAT, 18).map(cornerOf);
    assertEqual(new Set(lanterns).size, 6, 'two lanterns share a corner of the dice');
    // The second pumpkin of each side has NO face. It shares a corner of the dice with a lantern (one of each
    // meets there, with one candy corn), which is why it must not have one.
    const plain = restSeats(FACE_FRAMES, PUMPKIN_SEAT, 18).filter((s) => s.kind === 0).map(cornerOf);
    assertEqual(new Set(plain).size, 6, 'two plain pumpkins share a corner of the dice');
    assertEqual([...new Set(plain)].sort().join(';'), [...new Set(lanterns)].sort().join(';'), 'the plain pumpkins are not in the lanterns\' corners');
    // On the painted dice: candle light (the eyes and the smile) in the lantern's quarter of each side, and none
    // in the plain pumpkin's quarter across from it.
    const isCandle: Is = (r, g, b) => r > 248 && g > 222 && b > 150 && b < 222;
    for (let face = 0; face < 6; face++) {
      const px = side('pumpkin', face);
      const orange = byQuarter(px, isPumpkin);
      const candle = byQuarter(px, isCandle);
      const lit = candle.indexOf(Math.max(...candle));
      assert(orange[lit] > 90 && candle[lit] >= 25, `side ${face}: the lantern is not lit (${candle.join()})`);
      assert(orange[3 - lit] > 90 && candle[3 - lit] === 0, `side ${face}: the pumpkin across from the lantern has a lit face, or is missing (orange ${orange.join()}, candle ${candle.join()})`);
      // The lantern has less orange than the whole pumpkin: its face is cut out of it.
      assert(orange[3 - lit] > orange[lit], `side ${face}: nothing is carved out of the lantern (${orange.join()})`);
    }
  });

  test('the pumpkin carries the dice: every side has two, a lantern and a whole one, with a moon and one candy corn', () => {
    // The first build had ONE small lantern a side, and the moon and two pieces of candy corn were as much of it.
    let pumpkinShare = 0;
    for (let face = 0; face < 6; face++) {
      const px = side('pumpkin', face);
      const orange = byQuarter(px, isPumpkin);
      // Two quarters, across from each other, have by far the most pumpkin; a third has a band of it (the candy corn); the fourth none (the moon).
      const sorted = [...orange].sort((a, b) => b - a);
      assert(diagonal(orange.map((n) => (n > 90 ? 1 : 0))), `side ${face}: pumpkins by quarter ${orange.join()}`);
      assert(sorted[2] > 12 && sorted[2] < 70 && sorted[3] < 6, `side ${face}: pumpkin orange by quarter ${orange.join()}`);
      // The moon is in the quarter with no orange in it: pale cream there, well outside the ring.
      const moonQ = orange.indexOf(sorted[3]);
      const cream = byQuarter(px, (r, g, b) => r > 215 && g > 205 && b > 150 && b < 220 && Math.abs(r - g) < 22);
      assert(cream[moonQ] > 25, `side ${face}: no moon (${cream.join()})`);
      const night = shareOutside(px, (r, g, b) => r < 110 && g < 70 && b > 30 && b < 130 && b > g + 15);
      assert(night > 0.4, `side ${face}: only ${(night * 100).toFixed(0)}% of it is night`);
      pumpkinShare += shareOutside(px, isPumpkin) / 6;
    }
    assert(pumpkinShare > 0.11, `only ${(pumpkinShare * 100).toFixed(1)}% of the shell outside the stickers is pumpkin`);
    note(`pumpkin orange outside the stickers: ${(pumpkinShare * 100).toFixed(1)}%`);
  });

  test('the pumpkin is a burnt orange, darker and browner than the Orange face, and the Orange sticker sits in cream', () => {
    const orange = toLab(faceHex('Orange'));
    const pumpkin = toLab('#c8641c');
    assert(pumpkin[0] < orange[0] - 10, 'the pumpkin is no darker than the Orange face');
    assert(Math.hypot(pumpkin[1], pumpkin[2]) < Math.hypot(orange[1], orange[2]) - 8, 'the pumpkin is as vivid as the Orange face');
    const gap = dieGap('pumpkin', 'Orange');
    const yellow = dieGap('pumpkin', 'Yellow');
    assert(gap > 15 && yellow > 20, `the dice comes within ${gap.toFixed(1)} of Orange and ${yellow.toFixed(1)} of Yellow`);
    // Nothing orange within four texels of a sticker.
    for (let face = 0; face < 6; face++) {
      const px = side('pumpkin', face);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - 31.5, y - 31.5);
        const i = (y * S + x) * 3;
        if (d > RADIUS && d < RADIUS + 4) assert(!isPumpkin(px[i], px[i + 1], px[i + 2]), `side ${face}: pumpkin orange touches the ring at ${x}, ${y}`);
      }
    }
    note(`nearest texel to Orange ${gap.toFixed(1)}, to Yellow ${yellow.toFixed(1)}`);
  });
});

/* The Fireworks' burst of sparks (diceFireworks.ts). */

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
/** Drop one of the dice from a height onto (x, z), one frame at a time. */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number, which = 0): void {
  const d = dice[which];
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

suite('shop dice F · the Fireworks\' burst of sparks', () => {
  test('it is a light one: a small pool, no kind of particle of its own, nothing but its own files', () => {
    assert(TUNING.fireworks.particles <= 200, `a pool of ${TUNING.fireworks.particles}: the Ice Cream's is 200 and this is a holiday dice`);
    assert(TUNING.fireworks.particles <= TUNING.icecream.particles, 'the pool is bigger than the Ice Cream\'s');
    const source = readFileSync('src/dice/diceFireworks.ts', 'utf8');
    const kinds = new Set(source.match(/Kind\.\w+/g));
    // Gold is the Knight's fleck and silver the Moon's stardust; pink and teal are the Neon dice's two lights, which
    // glow on a dark floor, AND the Big Top's rose and aqua paper, which covers and so still shows on a pale one.
    assertEqual([...kinds].sort().join(), 'Kind.ConfettiAqua,Kind.ConfettiRose,Kind.GoldFleck,Kind.NeonCyan,Kind.NeonPink,Kind.Stardust', 'the kinds it spawns');
    // At least half of every burst covers: light alone is lost on the castle's flagstones.
    const dealt = (source.match(/const SPARKS = \[([^\]]+)\]/) ?? ['', ''])[1].split(',').map((k) => k.trim());
    const covering = dealt.filter((k) => k === 'Kind.GoldFleck' || k === 'Kind.ConfettiRose' || k === 'Kind.ConfettiAqua').length;
    assert(dealt.length >= 5 && covering * 2 >= dealt.length, `only ${covering} of the ${dealt.length} sparks dealt cover`);
    assertEqual(new DiceFireworks(1).pool.sprite, 'dot', 'the pool');
    assert(TUNING.fireworks.size >= 0.12, 'a spark is too small to see on a phone');
    // The shared file of particles was not touched for it: no kind is named for fireworks.
    assert(!/firework/i.test(readFileSync('src/dice/particles.ts', 'utf8')), 'particles.ts has a kind for the fireworks');
  });

  test('nothing comes off a dice in the air, and nothing off one at rest', () => {
    const fx = new DiceFireworks(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    fx.thrown();
    run(fx, rolling, 0.5);
    assertEqual(live(fx.pool).length, 0, 'a tumbling dice is shedding sparks');
    const still = new DiceFireworks(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a dice at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('a burst where it lands, born outside the dice, that never rises as high as its top, and NOTHING once it rests', () => {
    const fx = new DiceFireworks(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    dice[0].moving = false;
    const born = live(fx.pool);
    assert(born.length >= TUNING.fireworks.burstCount * 0.9, `only ${born.length} sparks where the dice came down`);
    for (const [x, y, z] of born) assert(Math.hypot(x, z) >= HALF_DIE * 1.25 && y < HALF_DIE, 'a spark is born on the dice, or above its middle');
    // Every frame of its flight: outside the foot of the dice, and below its top. Nothing below the top of a dice
    // can lie between the camera and the face that is the roll.
    let highest = 0;
    let farthest = 0;
    run(fx, dice, 1.2, 0, () => {
      for (const [x, y, z] of live(fx.pool)) {
        highest = Math.max(highest, y);
        farthest = Math.max(farthest, Math.hypot(x, z));
        assert(Math.hypot(x, z) > HALF_DIE * 1.1, 'a spark came back in over the dice');
      }
    });
    note(`the burst rises to ${highest.toFixed(2)} and reaches ${farthest.toFixed(2)} out; the top of a dice is at ${(HALF_DIE * 2).toFixed(2)}`);
    assert(highest > 0.25 && highest < HALF_DIE * 2 - 0.1, `the burst rises to ${highest.toFixed(2)}`);
    assert(farthest > HALF_DIE * 2.2, `the burst reaches only ${farthest.toFixed(2)} from the dice`);
    // And a dice at rest sheds nothing at all: a second later the air and the floor are empty.
    run(fx, dice, 1, 1.2);
    assertEqual(live(fx.pool).length, 0, 'a dice at rest is still shedding');
    fx.dispose();
  });

  test('sparks off the other dice never lie between the camera and the roll of a dice that has stopped', () => {
    /*
      The first dice is at rest, showing its roll. The second lands
      right beside it and throws its burst at it. Every spark is born
      below the top of a dice and stays there, so none can be in the
      camera's line to the face on top; and should one ever be, it is
      gone in five frames (ParticlePool.clearOver, as the Big Top does
      it).
    */
    const inTheLine = (points: [number, number, number][]) => points.filter(([x, y, z]) => {
      const over = y - HALF_DIE * 2;
      if (over <= 0) return false;
      const across = Math.max(0, Math.abs(x) - over * LEAN_SIDE);
      const along = z > 0 ? Math.max(0, z - over * LEAN_FORE) : -z;
      return Math.hypot(across, along) < HALF_DIE;
    }).length;
    const fx = new DiceFireworks(2);
    const dice = [die(0, 0), die(1.0, 0.1, true)];
    fx.thrown();
    dropOnto(fx, dice, 1.0, 0.1, 1);
    dice[1].moving = false;
    assert(live(fx.pool).length > 20, 'the second dice threw no burst');
    let near = 0;
    run(fx, dice, 1, 0, () => {
      const now = live(fx.pool);
      near = Math.max(near, now.filter(([x, , z]) => Math.hypot(x, z) < HALF_DIE * 1.6).length);
      assertEqual(inTheLine(now), 0, 'a spark from the other dice is lying across the roll');
    });
    assert(near > 0, 'the test no longer throws sparks at the dice at rest: it proves nothing');
    // The sweep itself: a spark put by hand over the roll is gone within five frames, and one beside the dice is left alone.
    fx.pool.spawn(1, 0, HALF_DIE * 2 + 0.3, 0, 0, 0, 0, 2, 0.1, 0.1, 0, 0);
    fx.pool.spawn(1, 2.5, 0.3, 2, 0, 0, 0, 2, 0.1, 0.1, 0, 0);
    run(fx, dice, TUNING.fireworks.clearSeconds + 2 * FRAME, 2);
    assertEqual(inTheLine(live(fx.pool)), 0, 'a spark over the roll was left there');
    assertEqual(live(fx.pool).length, 1, 'the sweep took a spark that was nowhere near the roll');
    assert(TUNING.fireworks.clearSeconds <= 5 * FRAME, 'the roll is hidden for more than five frames');
    // The same lean the Big Top keeps clear of, which diceCircus.test.ts holds against the camera.
    assertEqual(LEAN_FORE, CIRCUS_FORE, 'the lean toward the camera is not the Big Top\'s');
    assertEqual(LEAN_SIDE, CIRCUS_SIDE, 'the lean to the sides is not the Big Top\'s');
    fx.dispose();
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceFireworks(1);
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, TUNING.fireworks.farewell, 'the farewell');
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, TUNING.fireworks.farewell, 'it said farewell twice');
    const sunk = [die(1, -1, true)];
    run(fx, sunk, 1.5);
    dropOnto(fx, sunk, 1, -1);
    assertEqual(live(fx.pool).length, 0, 'a sunk dice threw a burst');
    fx.thrown();
    const d = [die(1, -1, true)];
    dropOnto(fx, d, 1, -1);
    assert(live(fx.pool).length > 0, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the dice is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('the pool never grows, whatever is asked of it', () => {
    const fx = new DiceFireworks(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, -1, 0, 0);
      dropOnto(fx, dice, 1, 0, 1);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, TUNING.fireworks.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= TUNING.fireworks.particles, 'the pool grew');
    fx.dispose();
  });
});
