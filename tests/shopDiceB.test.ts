import { readFileSync } from 'node:fs';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { DICE_SKINS, LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { DIE_BLURBS } from '../src/game/itemBlurbs';
import {
  CARD_SAMPLERS,
  cardSquare,
  cubeFace,
  cubeNoise,
  dieFacePixels,
  FACE_FRAMES,
  scatterStickers,
  sheetToCube,
  shellSampler,
  STICKER_FRACTION,
  StickerSheet,
} from '../src/dice/patterns';
import { makePopcornPainter, POPCORN_STRIPES } from '../src/dice/paintPopcorn';
import { makeSushiPainter } from '../src/dice/paintSushi';
import type { SushiPart } from '../src/dice/paintSushi';
import { PATCH, patchworkCell, patchworkFabric } from '../src/dice/paintPatchwork';
import { MAP_TRAIL_AT, mapMarks, mapTrailAt } from '../src/dice/paintTreasureMap';
import { sprinklesRopeAt, SPRINKLES_DEAL, SPRINKLES_PER_SIDE, SPRINKLES_SEED } from '../src/dice/paintSprinkles';

/*
  Five dice for the coin shop, built 14 Dec 2026 (David: "Make another
  10 dice and 4 arenas for the shop"; these are five of the ten):
  Sprinkles, Popcorn, Sushi, Patchwork and Treasure Map. Plain painted
  dice: no effect, nothing that rolls or lands.

  Each is painted in its own file (src/dice/paint<Name>.ts, with what
  they share in shopPaintKit.ts), which the game's own color test never
  opens: screen.test.ts reads only the hexes written in patterns.ts. So
  the rule it holds (no painted color within ΔLab 12 of a face) is held
  here for these five, and held harder, because these five are made of
  exactly the things a face color hides in: sprinkles, a red popcorn
  box, salmon and roe, scraps of fabric, a red X.
*/

const KIT = { sheetToCube, cubeFace, FACE_FRAMES, cubeNoise, StickerSheet, scatterStickers, STICKER_FRACTION };
const H = 32;

interface Shop { id: string; name: string; file: string; body: string; price: number; blurb: string }
const DICE: readonly Shop[] = [
  { id: 'patchwork', name: 'Patchwork', file: 'paintPatchwork', body: '#4a72b8', price: 675, blurb: 'A cozy quilt stitched from fabric scraps.' },
  { id: 'popcorn', name: 'Popcorn', file: 'paintPopcorn', body: '#f6e7b4', price: 1075, blurb: 'A striped box spilling over with popcorn.' },
  { id: 'sprinkles', name: 'Sprinkles', file: 'paintSprinkles', body: '#58c4bd', price: 1225, blurb: 'Swirled frosting with sprinkles on top.' },
  { id: 'sushi', name: 'Sushi', file: 'paintSushi', body: '#f6f2e8', price: 1600, blurb: 'Rice, seaweed, salmon and roe.' },
  { id: 'treasuremap', name: 'Treasure Map', file: 'paintTreasureMap', body: '#ecd8a4', price: 2050, blurb: 'An old map. X marks the spot.' },
];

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
const hexOf = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const FACE_LABS = PRISONER_COLORS.map((face) => ({ label: face.label, lab: toLab(face.hex) }));
const nearestFace = (hex: string) => {
  const lab = toLab(hex);
  let best = { d: Infinity, label: '' };
  for (const face of FACE_LABS) {
    const d = Math.hypot(lab[0] - face.lab[0], lab[1] - face.lab[1], lab[2] - face.lab[2]);
    if (d < best.d) best = { d, label: face.label };
  }
  return best;
};

/** The point at (u, v) on side `f`, in that side's own texels from its middle. */
const on = (f: number, u: number, v: number): number[] => {
  const F = FACE_FRAMES[f];
  return [0, 1, 2].map((i) => F.n[i] * H + F.u[i] * u + F.v[i] * v);
};
/** Every texel middle of a side, as (u, v). */
const TEXELS: [number, number][] = [];
for (let v = -31.5; v < H; v++) for (let u = -31.5; u < H; u++) TEXELS.push([u, v]);
/** The four sides round the box (three.js order: +X, -X, +Z, -Z), the top and the bottom. */
const ROUND = [0, 1, 4, 5];
const TOP = 2;
const BOTTOM = 3;

suite('Shop dice, set B (Sprinkles, Popcorn, Sushi, Patchwork, Treasure Map)', () => {
  test('all five are on the shelf for coins, at five prices nothing else has, and are nothing but paint', () => {
    for (const die of DICE) {
      const skin = skinById(die.id);
      assertEqual(skin.id, die.id, `${die.name} does not exist`);
      assertEqual(skin.name, die.name, 'the wrong name');
      assertEqual(skin.pattern, die.id, `${die.name} is not painted by its own pattern`);
      assertEqual(skin.body, die.body, `${die.name} has another shell color than the one its painter starts from`);
      assertEqual(skin.price, die.price, `${die.name} has another price`);
      assertEqual(skin.effect, undefined, `${die.name} does something: these five are paint only`);
      assert(!skin.pass && !skin.prize && !skin.paid && !skin.retired && skin.unlock === undefined, `${die.name} can be had some way other than coins`);
      assert(STORE_SKINS.includes(skin), `${die.name} is not on the shelf`);
      assert(!PASS_SKINS.includes(skin) && !LADDER_SKINS.includes(skin), `${die.name} is on the pass or the ladder`);
      assertEqual(STORE_SKINS.filter((s) => s.price === die.price).length, 1, `${die.name} shares its price`);
      assertEqual(DICE_SKINS.filter((s) => s.pattern === die.id).length, 1, `${die.name}'s pattern is on another die too`);
      // On the raised scale of 14 Dec 2026 (they were built at 485 to 1,300).
      assert(die.price >= 600 && die.price <= 2100, `${die.name} is priced outside 600 to 2100`);
      assertEqual(DIE_BLURBS[die.id], die.blurb, `${die.name} has another blurb`);
      assert(die.blurb.length <= 44, `${die.name}'s blurb is ${die.blurb.length} characters`);
    }
  });

  test('no color any of the five painters mixes could be mistaken for a face', () => {
    /*
      The rule is over 12. Held at over 24 here (it was 20, and three
      reds sat at 21 to 24 until the review of 14 Dec 2026 moved them):
      the tightest are the popcorn box's cherry and the X on the map,
      both dark wine reds, and the cut edge of the salmon; none is a
      red or an orange.
    */
    for (const die of DICE) {
      const hexes = [...new Set(readFileSync(`src/dice/${die.file}.ts`, 'utf8').match(/#[0-9a-f]{6}/g) ?? [])];
      assert(hexes.length >= 8, `only ${hexes.length} colors found in ${die.file}.ts: the scan is broken`);
      let tightest = { d: Infinity, label: '', hex: '' };
      for (const hex of hexes) {
        const near = nearestFace(hex);
        if (near.d < tightest.d) tightest = { ...near, hex };
        assert(near.d > 24, `${die.name} mixes ${hex}, only ΔLab ${near.d.toFixed(1)} from the ${near.label} face`);
      }
      const body = nearestFace(die.body);
      assert(body.d > 28, `${die.name}'s shell is only ΔLab ${body.d.toFixed(1)} from the ${body.label} face`);
      note(`${die.name}: ${hexes.length} colors, the tightest ${tightest.hex} at ΔLab ${tightest.d.toFixed(1)} from ${tightest.label}; shell ${die.body} ${body.d.toFixed(1)} from ${body.label}`);
    }
  });

  test('every texel each of the five paints, mixed or not, keeps off all six faces', () => {
    // Two safe colors can blend to an unsafe one, so the painted die is measured too: all six sides of each.
    for (const die of DICE) {
      let tightest = { d: Infinity, label: '' };
      const seen = new Set<number>();
      for (let f = 0; f < 6; f++) {
        const px = dieFacePixels(die.id as never, die.body, die.body, f);
        for (let i = 0; i < px.length; i += 3) {
          const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
          if (seen.has(key)) continue;
          seen.add(key);
          const near = nearestFace(hexOf(px[i], px[i + 1], px[i + 2]));
          if (near.d < tightest.d) tightest = near;
        }
      }
      assert(tightest.d > 24, `a texel of ${die.name} comes within ΔLab ${tightest.d.toFixed(1)} of the ${tightest.label} face`);
      note(`${die.name}: the nearest painted texel to a face is ΔLab ${tightest.d.toFixed(1)} from ${tightest.label}`);
    }
  });

  test('Sprinkles: the rope of buttercream is one rope over every edge, and every side has its sprinkles', () => {
    // The same point reached from two sides is the same place across the rope.
    for (let t = -31.5; t < H; t++) {
      const a = sprinklesRopeAt([H, t, H - 0.001]);
      const b = sprinklesRopeAt([H - 0.001, t, H]);
      const gap = Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
      assert(gap < 0.01, `the rope breaks at an edge (${a.toFixed(3)} against ${b.toFixed(3)})`);
    }
    const sprinkles = scatterStickers(SPRINKLES_SEED, SPRINKLES_PER_SIDE, ...SPRINKLES_DEAL);
    for (let f = 0; f < 6; f++) {
      const here = sprinkles.filter((s) => s.face === f);
      assert(here.length >= 8, `side ${f} has only ${here.length} sprinkles`);
      assertEqual(new Set(here.map((s) => s.kind)).size, 3, `side ${f} is missing a shape of sprinkle`);
    }
  });

  test('Popcorn: the open end is all popcorn, it spills down every side of the box, and the bottom is box', () => {
    const popcorn = makePopcornPainter(KIT);
    const share = (f: number) => TEXELS.filter(([u, v]) => popcorn.inHeap(on(f, u, v))).length / TEXELS.length;
    assert(share(TOP) > 0.9, `only ${(share(TOP) * 100).toFixed(0)}% of the open end is popcorn`);
    assertEqual(share(BOTTOM), 0, 'there is popcorn heaped on the bottom of the box');
    for (const f of ROUND) {
      const s = share(f);
      assert(s > 0.15 && s < 0.5, `${(s * 100).toFixed(0)}% of side ${f} is popcorn: the heap should cover a sixth to a half of it`);
      // Below the heap the box shows: both of its colors, on this side.
      const px = dieFacePixels('popcorn' as never, '#f6e7b4', '#f6e7b4', f);
      let cherry = 0;
      let cream = 0;
      for (let i = 0; i < px.length; i += 3) {
        if (px[i] > 110 && px[i] < 190 && px[i + 1] < 80) cherry++;
        if (px[i] > 225 && px[i + 1] > 215 && px[i + 2] > 185) cream++;
      }
      assert(cherry > 300 && cream > 300, `side ${f} of the box is missing a stripe color (${cherry} cherry, ${cream} cream texels)`);
    }
    // Cream on every upright edge: an odd number of cherry stripes puts the middle of a cream one there.
    assertEqual(POPCORN_STRIPES % 2, 1, 'an even number of stripes puts cherry on the upright edges, where it would have to turn the corner');
  });

  test('Sushi: every side of the rice has seaweed, salmon above and roe below; one end is fish, the other roe', () => {
    const sushi = makeSushiPainter(KIT);
    const parts = (f: number) => {
      const count: Record<SushiPart, number> = { rice: 0, nori: 0, salmon: 0, roe: 0 };
      for (const [u, v] of TEXELS) count[sushi.partAt(on(f, u, v))]++;
      return count;
    };
    for (const f of ROUND) {
      const c = parts(f);
      for (const part of ['rice', 'nori', 'salmon', 'roe'] as const) {
        assert(c[part] > 250, `side ${f} has only ${c[part]} texels of ${part}`);
      }
    }
    const top = parts(TOP);
    assertEqual(top.rice + top.roe, 0, 'rice or roe shows on the salmon end');
    assert(top.salmon > 3000 && top.nori > 500, 'the salmon end is not a slice of salmon with a strap of seaweed across it');
    const bottom = parts(BOTTOM);
    assertEqual(bottom.roe, TEXELS.length, 'the roe end is not all roe');
    // The belt is one belt: the same thing on both sides of each upright edge.
    for (let y = -31.5; y < H; y++) {
      assertEqual(sushi.partAt([H, y, H - 0.001]), sushi.partAt([H - 0.001, y, H]), `the die changes at an upright edge, at height ${y}`);
    }
  });

  test('Patchwork: no seam falls on an edge of the die, and no two patches sewn together are the same fabric', () => {
    // A patch on an edge is folded over it: the two sides of every edge are the same patch.
    for (let t = -31.5; t < H; t++) {
      for (const [a, b] of [
        [[H, t, H - 0.001], [H - 0.001, t, H]],
        [[H, H - 0.001, t], [H - 0.001, H, t]],
        [[t, H, -H + 0.001], [t, H - 0.001, -H]],
      ]) {
        assertEqual(patchworkCell(a).join(), patchworkCell(b).join(), 'a seam runs along an edge of the die');
      }
    }
    // Every pair of patches that share a seam, over the whole die.
    let seams = 0;
    for (let i = -2; i <= 1; i++) {
      for (let j = -2; j <= 1; j++) {
        for (let k = -2; k <= 1; k++) {
          for (const [di, dj, dk] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
            seams++;
            assert(patchworkFabric([i, j, k]) !== patchworkFabric([i + di, j + dj, k + dk]), `two patches of one fabric are sewn together at ${i},${j},${k}`);
          }
        }
      }
    }
    assert(seams > 100, 'no seams were checked');
    assertEqual(Math.round((H * 2) / PATCH), 3, 'a patch is not a third of a side');
    // All six fabrics show on every side.
    for (let f = 0; f < 6; f++) {
      const fabrics = new Set(TEXELS.map(([u, v]) => patchworkFabric(patchworkCell(on(f, u, v)))));
      assert(fabrics.size >= 5, `side ${f} shows only ${fabrics.size} fabrics`);
    }
  });

  test('Treasure Map: the trail goes round all six sides clear of the sticker, with an X, a compass and mountains on every side', () => {
    const ring = STICKER_FRACTION * 64;
    for (let f = 0; f < 6; f++) {
      const onTrail = TEXELS.filter(([u, v]) => mapTrailAt(on(f, u, v)).off < 1);
      assert(onTrail.length > 40, `the trail misses side ${f} (${onTrail.length} texels)`);
      const nearest = Math.min(...onTrail.map(([u, v]) => Math.hypot(u, v)));
      assert(nearest > ring * 1.15 + 1.5, `the trail runs under the sticker's ring on side ${f} (${nearest.toFixed(1)} texels from the middle)`);
    }
    assert(MAP_TRAIL_AT > ring * 1.15 + 5, 'the X would sit under the ring');
    const marks = mapMarks(FACE_FRAMES);
    for (let f = 0; f < 6; f++) {
      const kinds = marks.filter((m) => m.face === f).map((m) => m.kind).sort().join();
      assertEqual(kinds, '0,1,2', `side ${f} does not have one X, one compass and one range of mountains`);
      // Each in a corner of its own, outside the sticker.
      const corners = new Set(marks.filter((m) => m.face === f).map((m) => `${Math.sign(m.u)},${Math.sign(m.v)}`));
      assertEqual(corners.size, 3, `two marks share a corner on side ${f}`);
      for (const m of marks.filter((mark) => mark.face === f)) assert(Math.hypot(m.u, m.v) > ring + 5, 'a mark sits under the sticker');
    }
    // The trail is one line over an edge: the same distance off it from both sides.
    for (let t = -31.5; t < H; t++) {
      const a = mapTrailAt([H, t, H - 0.001]).off;
      const b = mapTrailAt([H - 0.001, t, H]).off;
      assert(Math.abs(a - b) < 0.05, 'the trail breaks at an edge');
    }
  });

  test('the Sprinkles, Sushi and Patchwork cards have a picture in the middle, not a ring round nothing', () => {
    // A cupcake, a piece of nigiri, a quilted heart. Outside the ring each card is still its own front side.
    for (const id of ['sprinkles', 'sushi', 'patchwork'] as const) {
      const skin = skinById(id);
      const shell = shellSampler(id, skin.body, skin.body);
      const bare = cardSquare(id, shell, true);
      const card = cardSquare(id, shell, false);
      assert(CARD_SAMPLERS[id] !== undefined, `${id} has no card of its own`);
      let changed = 0;
      const colors = new Set<string>();
      for (let y = 16; y < 48; y++) for (let x = 16; x < 48; x++) {
        const a = card.texel(x, y);
        colors.add(a.map((v) => Math.round(v / 32)).join());
        if (id !== 'sushi') {
          const b = shell(x, y);
          if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 40) changed++;
        }
      }
      assert(colors.size >= 8, `${id}'s card has only ${colors.size} colors in its middle`);
      if (id !== 'sushi') assert(changed > 500, `${id}'s card is its bare side (${changed} texels differ)`);
      assertEqual(bare.size, 64, 'the card is not 64 pixels');
    }
    // What makes each the thing: aqua buttercream over a tan case; salmon over white rice on dark slate; a heart of four fabrics.
    const at = (id: 'sprinkles' | 'sushi' | 'patchwork', x: number, y: number) => {
      const skin = skinById(id);
      return cardSquare(id, shellSampler(id, skin.body, skin.body), false).texel(x, y);
    };
    const cream = at('sprinkles', 26, 31);
    assert(cream[1] > cream[0] + 40 && cream[2] > cream[0] + 40, `no aqua buttercream on the cupcake (${cream.join()})`);
    const paper = at('sprinkles', 31, 43);
    assert(paper[0] > paper[2] + 30, `no paper case under it (${paper.join()})`);
    const fish = at('sushi', 22, 27);
    assert(fish[0] > 200 && fish[0] > fish[2] + 60, `no salmon on the nigiri (${fish.join()})`);
    const rice = at('sushi', 22, 40);
    assert(rice[0] > 170 && Math.abs(rice[0] - rice[2]) < 45, `no rice under it (${rice.join()})`);
    const slate = at('sushi', 31, 14);
    assert(slate[0] < 110, `the plate is not dark (${slate.join()})`);
    const pieces = new Set([[24, 26], [39, 26], [27, 37], [36, 37]].map(([x, y]) => at('patchwork', x, y).map((v) => Math.round(v / 60)).join()));
    assert(pieces.size >= 3, `the heart is not pieced from different fabrics (${pieces.size})`);
  });

  test('the Popcorn and Sushi cards are the right way up: popcorn and salmon at the top', () => {
    // A shelf card is a side with its rows upside down (dice playbook, section 1), and these two have an up.
    assert(CARD_SAMPLERS.popcorn !== undefined && CARD_SAMPLERS.sushi !== undefined, 'a card sampler is missing');
    const shell = (x: number, y: number): [number, number, number] => [x, y, 0];
    for (const id of ['popcorn', 'sushi'] as const) {
      // (5, 0) is a corner of the card, outside the roundel a card's own picture is drawn in.
      const card = CARD_SAMPLERS[id]!(shell);
      assertEqual(card(5, 0)[1], 63, `${id}: the card's top row is not the side's top row`);
      assertEqual(card(5, 0)[0], 5, `${id}: the card is mirrored`);
    }
  });
});
