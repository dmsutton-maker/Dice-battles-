import './storageMock';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { PRISONER_COLORS } from '../src/game/colors';
import { DICE_SKINS } from '../src/game/diceSkins';
import {
  arenaRarity,
  COIN_ITEMS,
  dieRarity,
  RARITIES,
  RARITY_INFO,
  rarityCounts,
  RATED_ITEMS,
} from '../src/game/rarity';
import { coinShopItemIds } from '../src/game/loadout';

/*
  David, 14 Dec 2026: "Give every item in the game different rarities
  depending on the difficulty level to obtain them or price to buy them,
  and there should obviously be less items per rarity for the higher
  rarities."
*/
const root = join(__dirname, '..');

function strictlyFalling(counts: number[]): boolean {
  return counts.every((n, i) => i === 0 || n < counts[i - 1]);
}

/** sRGB hex to CIE Lab, for telling two colors apart the way an eye does. */
function lab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const apart = (a: string, b: string) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

suite('rarity · every die and battlefield has one', () => {
  test('nothing in the game is unrated, and nothing is rated twice', () => {
    assertEqual(RATED_ITEMS.length, DICE_SKINS.length + Object.keys(ARENAS).length, 'an item is missing or doubled');
    const keys = new Set(RATED_ITEMS.map((i) => `${i.kind}:${i.id}`));
    assertEqual(keys.size, RATED_ITEMS.length, 'an item is rated twice');
    for (const skin of DICE_SKINS) assert(RARITIES.includes(dieRarity(skin.id)), `${skin.id} has no rarity`);
    for (const id of Object.keys(ARENAS)) assert(RARITIES.includes(arenaRarity(id)), `${id} has no rarity`);
  });

  test('a pyramid: fewer items in each higher rarity, over everything', () => {
    const counts = rarityCounts(RATED_ITEMS);
    assert(strictlyFalling(counts), `the counts do not fall as rarity rises: ${counts.join(', ')}`);
    // And without the retired dice nobody can get, which are all Common.
    const live = rarityCounts(RATED_ITEMS.filter((i) => i.route !== 'retired'));
    assert(strictlyFalling(live), `without the retired dice the counts do not fall: ${live.join(', ')}`);
  });

  test('and over the coin items alone, which is what boxes and the six draw from', () => {
    const counts = rarityCounts(COIN_ITEMS);
    assert(strictlyFalling(counts), `the coin items do not fall as rarity rises: ${counts.join(', ')}`);
    assert(counts.every((n) => n > 0), 'a rarity has no coin item, so a box row could never pay an item');
    for (const kind of ['dice', 'arena'] as const) {
      const of = rarityCounts(COIN_ITEMS.filter((i) => i.kind === kind));
      assert(of.every((n) => n > 0), `no coin ${kind} of some rarity: ${of.join(', ')}`);
    }
  });

  test('a dearer coin item is never a lower rarity than a cheaper one of its kind', () => {
    for (const kind of ['dice', 'arena'] as const) {
      const items = COIN_ITEMS.filter((i) => i.kind === kind);
      for (let i = 1; i < items.length; i++) {
        assert(items[i].price >= items[i - 1].price, `${items[i].id} is listed before a cheaper one`);
        assert(
          RARITIES.indexOf(items[i].rarity) >= RARITIES.indexOf(items[i - 1].rarity),
          `${items[i].id} costs more than ${items[i - 1].id} and is less rare`,
        );
      }
    }
  });

  test('the coin items are exactly what the RESET code and tester paths know as the coin shop', () => {
    // And the holiday dice (holidays.ts): bought with coins, so a RESET
    // takes them like any coin dice, but never coin ITEMS, which are
    // what a box and the six can hold.
    const holiday = DICE_SKINS.filter((s) => s.event !== undefined).map((s) => s.id);
    assert(!COIN_ITEMS.some((i) => holiday.includes(i.key)), 'a holiday dice is a coin item');
    assertEqual(
      [...COIN_ITEMS.map((i) => i.key), ...holiday].sort().join(','),
      [...coinShopItemIds()].sort().join(','),
      'the coin items and the coin shop list disagree',
    );
  });

  test('the hard-won and the special sit where the note says', () => {
    assertEqual(dieRarity('amethyst'), 'legendary', 'Amethyst');
    assertEqual(dieRarity('neon'), 'epic', 'Neon');
    assertEqual(arenaRarity('dino'), 'epic', 'Dino Valley');
    assertEqual(dieRarity('ivory'), 'common', 'Ivory, which everybody starts with');
    assertEqual(arenaRarity('castle'), 'common', 'Castle Courtyard');
    assertEqual(arenaRarity('moon'), 'legendary', 'Moon Base, the top of the ladder');
    assertEqual(arenaRarity('toybox'), 'legendary', 'Toy Room, the dearest battlefield');
    assertEqual(dieRarity('zebra'), 'common', 'Zebra, the cheapest die');
    assertEqual(dieRarity('galaxy'), 'legendary', 'Galaxy, the dearest die');
    // A season: level 6, 12, 20 and 30.
    assertEqual(arenaRarity('gingerbread'), 'common', 'a level 6 season item');
    assertEqual(dieRarity('gingerbread'), 'rare', 'a level 12 season item');
    assertEqual(dieRarity('snowglobe'), 'epic', 'a level 20 season item');
    assertEqual(arenaRarity('twinklemarket'), 'legendary', 'a level 30 season item');
  });
});

suite('rarity · the four colors', () => {
  test('none is a die face color, or close to one', () => {
    for (const rarity of RARITIES) {
      for (const face of PRISONER_COLORS) {
        const d = apart(RARITY_INFO[rarity].color, face.hex);
        assert(d > 28, `${rarity} is only ${d.toFixed(0)} from the ${face.label} face`);
      }
    }
  });

  test('the four are told apart from each other, and the word on each can be read', () => {
    for (const a of RARITIES) {
      for (const b of RARITIES) {
        if (a === b) continue;
        assert(apart(RARITY_INFO[a].color, RARITY_INFO[b].color) > 28, `${a} and ${b} look alike`);
      }
      const c = contrast(RARITY_INFO[a].color, RARITY_INFO[a].ink);
      assert(c >= 4.5, `${a}: its word is ${c.toFixed(1)}:1 on its color`);
    }
  });

  test('the word is always drawn, never the color alone', () => {
    const tag = readFileSync(join(root, 'src/demo/RarityTag.tsx'), 'utf8');
    assert(/\{info\.name\.toUpperCase\(\)\}/.test(tag), 'the tag does not write the rarity out');
    for (const rarity of RARITIES) assert(RARITY_INFO[rarity].name.length > 0, `${rarity} has no word`);
    for (const file of ['src/demo/InventoryScreen.tsx', 'src/demo/MysteryBoxes.tsx']) {
      assert(/<RarityTag /.test(readFileSync(join(root, file), 'utf8')), `${file} shows no rarity tag`);
    }
  });
});
