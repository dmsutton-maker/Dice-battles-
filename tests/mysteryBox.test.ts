import { store } from './storageMock';
import { assert, assertEqual, note, suite, test } from './harness';
import {
  averageCoinsBack,
  BOXES,
  boxOdds,
  BoxPrize,
  CHANCE_TOTAL,
  Cupboard,
  missingOf,
  openBox,
  percentLabel,
  prizeName,
  REEL_LENGTH,
  REEL_STOP,
  reelStrip,
  rollBox,
} from '../src/game/mysteryBox';
import { COIN_ITEMS, RARITIES, Rarity } from '../src/game/rarity';
import { clearPurchases, getWallet, resetWalletForTests } from '../src/game/currency';
import { coinShopItemIds, isSkinUnlocked } from '../src/game/loadout';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getProgress, resetProgressForTests, setUnlockAll } from '../src/game/progress';
import { collectSnapshot } from '../src/game/cloudSave';
import { DICE_SKINS } from '../src/game/diceSkins';
import { ARENAS } from '../src/arena/arenas';

/*
  David, 14 Dec 2026: "The mystery boxes should include dice, arenas, and
  coins and trophies of set varying amounts. The higher rarities should
  be more rare in the mystery boxes. There should be multiple mystery
  boxes with more expensive ones having increased odds."

  And, the same day, on seeing them: "Boxes should not give trophies.
  Box names should be: wood box, silver box, and gold box, or something
  like those." So a box holds dice, a battlefield or coins, and nothing
  else; the trophies of the first sentence are gone.
*/

/** A seeded generator, so 200,000 openings are the same 200,000 every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const keysOf = (r: Rarity) => COIN_ITEMS.filter((i) => i.rarity === r).map((i) => i.key);
const EVERYTHING = COIN_ITEMS.map((i) => i.key);
/** The cupboards the odds are checked against. */
const CUPBOARDS: [string, Cupboard][] = [
  ['owns nothing', { owned: [] }],
  ['owns a few, and things boxes never hold', { owned: ['zebra', 'arena:cove', 'galaxy', 'amethyst', 'arena:snow', 'gold'] }],
  ['owns every Common and every Legendary', { owned: [...keysOf('common'), ...keysOf('legendary')] }],
  ['owns all but one', { owned: EVERYTHING.filter((k) => k !== 'tiger') }],
  ['owns everything', { owned: EVERYTHING }],
];

/** A seed from a price, for the strip. */
const place0 = (price: number) => price * 7 + 1;

/** The row of the odds list a prize belongs to. */
function rowOf(prize: BoxPrize): string {
  if (prize.kind === 'dice' || prize.kind === 'arena') return `item:${prize.rarity}`;
  return prize.instead ? `item:${prize.instead}` : `coins:${prize.amount}`;
}

suite('mystery boxes · the table', () => {
  test('three boxes, each dearer than the last, each adding up to exactly 100.0%', () => {
    assertEqual(BOXES.length, 3, 'how many boxes');
    for (let i = 0; i < BOXES.length; i++) {
      const box = BOXES[i];
      const total = RARITIES.reduce((s, r) => s + box.items[r].chance, 0) + box.coins.reduce((s, c) => s + c.chance, 0);
      assertEqual(total, CHANCE_TOTAL, `${box.name} adds up to ${total / 10}%`);
      const shown = boxOdds(box, { owned: [] }).reduce((s, row) => s + Math.round(row.percent * 10), 0);
      assertEqual(shown, CHANCE_TOTAL, `${box.name}: the list shown adds up to ${shown / 10}%`);
      if (i > 0) assert(box.price > BOXES[i - 1].price, `${box.name} is not dearer than ${BOXES[i - 1].name}`);
      for (const part of [...Object.values(box.items), ...box.coins]) {
        assert(Number.isInteger(part.chance) && part.chance > 0, `${box.name} has a chance that is not a whole tenth of a percent`);
        // Tidy numbers on the list: halves of a percent at the finest.
        assert(part.chance % 5 === 0, `${box.name} has a chance of ${part.chance / 10}%, finer than half a percent`);
      }
    }
  });

  test('they are the Wood Box, the Silver Box and the Gold Box, for 400, 1,000 and 1,500', () => {
    // David, 14 Dec 2026: "Box names should be: wood box, silver box,
    // and gold box, or something like those."
    assertEqual(BOXES.map((b) => b.name).join(', '), 'Wood Box, Silver Box, Gold Box', 'the names');
    assertEqual(BOXES.map((b) => b.price).join(' / '), '400 / 1000 / 1500', 'the prices');
    const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');
    for (const file of ['src/demo/MysteryBoxes.tsx', 'src/demo/StoreScreen.tsx', 'src/game/mysteryBox.ts', 'src/ui/BoxArt.tsx']) {
      assert(!/Wooden Box|Golden Box/.test(read(file)), `${file} still has an old box name`);
    }
  });

  test('a dearer box has clearly better odds of the rarer items, per box and per coin', () => {
    for (let i = 1; i < BOXES.length; i++) {
      const [cheap, dear] = [BOXES[i - 1], BOXES[i]];
      // Never worse for ANY rarity, Common included (it was 30 / 33 / 25
      // while the boxes held trophies; it is 33 / 33 / 33 now).
      for (const rarity of RARITIES) {
        assert(
          dear.items[rarity].chance >= cheap.items[rarity].chance,
          `${dear.name} is less likely than ${cheap.name} to hold a ${rarity}`,
        );
      }
      for (const rarity of ['epic', 'legendary'] as const) {
        assert(
          dear.items[rarity].chance >= cheap.items[rarity].chance * 2,
          `${dear.name} is not clearly likelier than ${cheap.name} to hold a ${rarity}`,
        );
        assert(
          dear.items[rarity].chance / dear.price > cheap.items[rarity].chance / cheap.price,
          `${dear.name} gives fewer ${rarity} items for each coin than ${cheap.name}`,
        );
      }
      const any = (b: typeof cheap) => RARITIES.reduce((s, r) => s + b.items[r].chance, 0);
      assert(any(dear) > any(cheap), `${dear.name} holds a die or battlefield less often than ${cheap.name}`);
    }
  });

  test('in every box a rarer item is less likely than a commoner one', () => {
    // No exception, in any box. David: "the higher rarities should be
    // more rare in the mystery boxes".
    for (const box of BOXES) {
      for (let i = 1; i < RARITIES.length; i++) {
        assert(
          box.items[RARITIES[i]].chance < box.items[RARITIES[i - 1]].chance,
          `${box.name}: ${RARITIES[i]} is not rarer than ${RARITIES[i - 1]}`,
        );
      }
    }
  });

  test('only coin items can come out of a box', () => {
    const allowed = new Set(COIN_ITEMS.map((i) => i.key));
    for (const skin of DICE_SKINS.filter((s) => s.price === undefined)) assert(!allowed.has(skin.id), `${skin.id} can come out of a box`);
    const rng = seeded(7);
    for (const box of BOXES) {
      for (let i = 0; i < 20000; i++) {
        const prize = rollBox(box, { owned: [] }, rng);
        if (prize.kind === 'dice') {
          assert(allowed.has(prize.key) && DICE_SKINS.some((s) => s.id === prize.id && s.price !== undefined), `${prize.id} came out of a box`);
        } else if (prize.kind === 'arena') {
          assert(allowed.has(prize.key) && prize.id in ARENAS, `${prize.id} came out of a box`);
        }
      }
    }
  });
});

suite('mystery boxes · what happens matches what is shown', () => {
  const ROLLS = 200_000;
  for (const box of BOXES) {
    for (const [name, cupboard] of CUPBOARDS) {
      test(`${box.name}, ${name}: 200,000 openings match the list`, () => {
        const rng = seeded(box.price * 31 + name.length);
        const seen = new Map<string, number>();
        const items = new Map<string, number>();
        const owned = new Set(cupboard.owned);
        for (let i = 0; i < ROLLS; i++) {
          const prize = rollBox(box, cupboard, rng);
          seen.set(rowOf(prize), (seen.get(rowOf(prize)) ?? 0) + 1);
          if (prize.kind === 'dice' || prize.kind === 'arena') {
            assert(!owned.has(prize.key), `a box landed on ${prize.key}, which is owned`);
            items.set(prize.key, (items.get(prize.key) ?? 0) + 1);
          }
        }
        for (const row of boxOdds(box, cupboard)) {
          const key = row.kind === 'item' ? `item:${row.rarity}` : `${row.kind}:${row.amount}`;
          const p = row.percent / 100;
          const got = (seen.get(key) ?? 0) / ROLLS;
          // Five standard deviations of a fair count, and never tighter
          // than a twentieth of a percent.
          const tolerance = Math.max(5 * Math.sqrt((p * (1 - p)) / ROLLS), 0.0005);
          assert(Math.abs(got - p) <= tolerance, `${key}: shown ${row.percent}%, happened ${(got * 100).toFixed(2)}%`);
          if (row.kind === 'item') {
            const missing = missingOf(row.rarity, cupboard);
            assertEqual(row.left, missing.length, `${key}: the list says ${row.left} left`);
            assertEqual(row.instead !== null, missing.length === 0, `${key}: "pays coins instead" is shown at the wrong time`);
            // Each missing item of the rarity is as likely as the next.
            const each = (seen.get(key) ?? 0) / Math.max(1, missing.length);
            for (const item of missing) {
              const n = items.get(item.key) ?? 0;
              assert(Math.abs(n - each) <= Math.max(6 * Math.sqrt(each), 12), `${item.key} came up ${n} times; its share is ${each.toFixed(0)}`);
            }
          }
        }
        assertEqual([...seen.values()].reduce((s, n) => s + n, 0), ROLLS, 'an opening held nothing');
      });
    }
  }

  test('a rarity owned in full pays its set coins instead, and says so', () => {
    for (const box of BOXES) {
      const cupboard = { owned: keysOf('common') };
      const row = boxOdds(box, cupboard).find((r) => r.kind === 'item' && r.rarity === 'common')!;
      assert(row.kind === 'item' && row.instead === box.items.common.instead && row.left === 0, `${box.name} does not show what Common pays instead`);
      // The lowest roll is the Common row.
      const prize = rollBox(box, cupboard, () => 0);
      assert(prize.kind === 'coins' && prize.instead === 'common' && prize.amount === box.items.common.instead, `${box.name} did not pay coins for a full Common shelf`);
    }
  });

  test('the percentages are printed exactly', () => {
    assertEqual(percentLabel(30), '30%', 'a whole number');
    assertEqual(percentLabel(7.5), '7.5%', 'a half');
    assertEqual(percentLabel(0.5), '0.5%', 'under one');
  });
});

suite('mystery boxes · the coin economy', () => {
  test('no coin machine: a box pays back well under its price in coins, whatever is owned', () => {
    // Every combination of rarities owned in full.
    for (const box of BOXES) {
      let worst = 0;
      for (let mask = 0; mask < 16; mask++) {
        const owned = RARITIES.filter((_r, i) => mask & (1 << i)).flatMap(keysOf);
        worst = Math.max(worst, averageCoinsBack(box, { owned }));
      }
      note(`${box.name} (${box.price}): pays back ${averageCoinsBack(box, { owned: [] }).toFixed(0)} coins on average owning nothing, ${worst.toFixed(0)} at most (${((worst / box.price) * 100).toFixed(0)}%)`);
      // Under 60%, however many items the pool holds: what a box pays in
      // coins does not depend on the size of the pool, only on its table.
      assert(worst < box.price * 0.6, `${box.name} pays back ${worst.toFixed(0)} of ${box.price} coins on average`);
      assertEqual(worst, averageCoinsBack(box, { owned: EVERYTHING }), 'owning everything is not the most a box pays back');
    }
  });

  test('and the openings agree: 200,000 boxes, owning everything, lose coins', () => {
    for (const box of BOXES) {
      const rng = seeded(box.price);
      let coins = 0;
      for (let i = 0; i < 200_000; i++) {
        const prize = rollBox(box, { owned: EVERYTHING }, rng);
        assert(prize.kind !== 'dice' && prize.kind !== 'arena', 'a box landed on something owned');
        if (prize.kind === 'coins') coins += prize.amount;
      }
      const back = coins / 200_000;
      assert(Math.abs(back - averageCoinsBack(box, { owned: EVERYTHING })) < box.price * 0.02, `${box.name}: measured ${back.toFixed(0)} coins back`);
      assert(back < box.price * 0.7, `${box.name} paid back ${back.toFixed(0)} of ${box.price}`);
    }
  });

  test('no box holds trophies: not in the table, the list, any place of the roll, or the strip', () => {
    // David, 14 Dec 2026: "Boxes should not give trophies."
    for (const box of BOXES) {
      assert(!('trophies' in box), `${box.name} has a trophy table`);
      for (const [, cupboard] of CUPBOARDS) {
        for (const row of boxOdds(box, cupboard)) {
          assert(row.kind === 'item' || row.kind === 'coins', `${box.name}: the list shows a row of ${row.kind}`);
        }
        // Every one of the thousand places the first roll can land on.
        for (let place = 0; place < CHANCE_TOTAL; place++) {
          let calls = 0;
          const prize = rollBox(box, cupboard, () => (calls++ === 0 ? (place + 0.5) / CHANCE_TOTAL : 0.5));
          assert(['dice', 'arena', 'coins'].includes(prize.kind), `${box.name}, place ${place}: a prize of ${prize.kind}`);
          assert(!/troph/i.test(prizeName(prize)), `${box.name}: a prize called "${prizeName(prize)}"`);
        }
        for (const card of reelStrip(box, { kind: 'coins', amount: box.coins[0].amount }, cupboard, seeded(place0(box.price)))) {
          assert(['dice', 'arena', 'coins'].includes(card.kind), `${box.name}: a ${card.kind} card slides past`);
        }
      }
    }
    // And nothing a player reads about a box says the word.
    const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');
    const flow = read('src/demo/MysteryBoxes.tsx');
    const drawn = flow.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert(!/troph/i.test(drawn), 'the box screens still draw or name trophies');
    assert(/One surprise inside: dice, a battlefield or coins\./.test(flow), 'the sheet does not say what is inside');
    const rules = read('src/game/mysteryBox.ts');
    assert(!/awardTrophies|from '\.\/progress'/.test(rules), 'the box rules can still reach the trophies');
  });
});

suite('mystery boxes · opening one for real', () => {
  const [wooden, , golden] = BOXES;

  test('without the coins nothing happens at all', () => {
    resetProgressForTests();
    resetWalletForTests({ coins: wooden.price - 1, owned: ['zebra'] });
    const result = openBox(wooden, () => 0);
    assert(!result.ok && result.reason === 'too-expensive', 'a box opened without the coins');
    assertEqual(getWallet().coins, wooden.price - 1, 'coins were taken');
    assertEqual(getWallet().owned.join(','), 'zebra', 'the cupboard changed');
  });

  test('a die: the coins go, the die is owned and saved, before anything is shown', async () => {
    resetProgressForTests();
    resetWalletForTests({ coins: 1000, owned: [] });
    store.delete('dice-battles:wallet');
    const result = openBox(wooden, () => 0); // the Common row, its first item
    assert(result.ok && (result.prize.kind === 'dice' || result.prize.kind === 'arena'), 'the lowest roll is not a Common item');
    if (!result.ok || (result.prize.kind !== 'dice' && result.prize.kind !== 'arena')) return;
    assertEqual(getWallet().coins, 1000 - wooden.price, 'the price was not taken');
    assert(getWallet().owned.includes(result.prize.key), 'the prize is not in the cupboard');
    // Written down already: nothing waits for an animation.
    await Promise.resolve();
    const saved = JSON.parse(store.get('dice-battles:wallet') ?? '{}');
    assert(saved.owned?.includes(result.prize.key) && saved.coins === 1000 - wooden.price, 'the save does not have the prize');
    // And it is in what the server backs up.
    assert(collectSnapshot().wallet.owned.includes(result.prize.key), 'the backup does not have the prize');
    if (result.prize.kind === 'dice') assert(isSkinUnlocked(result.prize.id, 0), 'the die cannot be used');
  });

  test('coins: the price goes and the prize comes, in one change', () => {
    resetProgressForTests();
    resetWalletForTests({ coins: 500, owned: [] });
    // Past every item row: the first coin amount.
    const items = RARITIES.reduce((s, r) => s + wooden.items[r].chance, 0);
    const result = openBox(wooden, () => (items + 1) / CHANCE_TOTAL);
    assert(result.ok && result.prize.kind === 'coins', 'not a coin prize');
    if (!result.ok || result.prize.kind !== 'coins') return;
    assertEqual(getWallet().coins, 500 - wooden.price + result.prize.amount, 'the coins do not add up');
    assertEqual(getWallet().owned.length, 0, 'something was put in the cupboard');
  });

  test('trophies never move: every place of every box, opened for real, leaves them where they were', () => {
    for (const box of BOXES) {
      for (let place = 0; place < CHANCE_TOTAL; place += 1) {
        // 38 trophies: two short of a rung of the ladder, which a box used to be able to cross.
        resetProgressForTests({ trophies: 38, best: 38 });
        resetWalletForTests({ coins: 5000, owned: [] });
        let calls = 0;
        const result = openBox(box, () => (calls++ === 0 ? (place + 0.5) / CHANCE_TOTAL : 0.5));
        assert(result.ok, 'a box that could be paid for did not open');
        if (!result.ok) return;
        assertEqual(getProgress().trophies, 38, `${box.name}, place ${place}: the trophies moved`);
        assertEqual(getProgress().best, 38, `${box.name}, place ${place}: the best moved`);
        assert(!('unlocked' in result), 'a box still reports rungs of the trophy ladder');
        const gain = result.prize.kind === 'coins' ? result.prize.amount : 0;
        assertEqual(getWallet().coins, 5000 - box.price + gain, `${box.name}, place ${place}: the coins`);
        assertEqual(getWallet().owned.length, result.prize.kind === 'coins' ? 0 : 1, `${box.name}, place ${place}: the cupboard`);
      }
    }
    resetProgressForTests();
  });

  test('a hundred boxes never land on something owned, and the last items are still found', () => {
    resetProgressForTests();
    const missing = ['tiger', 'arena:toybox'];
    resetWalletForTests({ coins: 10_000_000, owned: EVERYTHING.filter((k) => !missing.includes(k)) });
    const rng = seeded(99);
    for (let i = 0; i < 400 && missing.some((k) => !getWallet().owned.includes(k)); i++) {
      const before = [...getWallet().owned];
      const result = openBox(golden, rng);
      assert(result.ok, 'a box did not open');
      if (result.ok && (result.prize.kind === 'dice' || result.prize.kind === 'arena')) {
        assert(!before.includes(result.prize.key), `landed on ${result.prize.key}, already owned`);
      }
    }
    for (const key of missing) assert(getWallet().owned.includes(key), `${key} was never found`);
    assertEqual(new Set(getWallet().owned).size, getWallet().owned.length, 'something is in the cupboard twice');
  });

  test('the secret-code paths still work on what a box gave', () => {
    // RESET lets go of coin-shop items, and a box's items are coin-shop items.
    resetProgressForTests();
    resetWalletForTests({ coins: 100_000, owned: ['amethyst'] });
    const rng = seeded(5);
    for (let i = 0; i < 30; i++) openBox(golden, rng);
    const won = getWallet().owned.filter((k) => k !== 'amethyst');
    assert(won.length > 5, 'thirty Gold Boxes held almost nothing');
    assertEqual(clearPurchases(coinShopItemIds()), won.length, 'RESET did not clear exactly what the boxes gave');
    assertEqual(getWallet().owned.join(','), 'amethyst', 'RESET took a cup prize, or left a box item');
    // Admin mode lends everything without owning it, so a box can still hold it.
    setUnlockAll(true);
    assert(isSkinUnlocked('galaxy', 0), 'admin mode no longer opens a coin die');
    const prize = rollBox(golden, getWallet(), () => 0.5);
    assert(prize.kind === 'dice' || prize.kind === 'arena', 'in admin mode a box with nothing owned paid no item');
    resetProgressForTests();
    resetWalletForTests();
  });
});

suite('mystery boxes · the sliding strip', () => {
  test('the prize sits at the stopping place, and the rest is what the box really holds', () => {
    const prize: BoxPrize = { kind: 'dice', id: 'galaxy', name: 'Galaxy', key: 'galaxy', rarity: 'legendary' };
    for (const box of BOXES) {
      const strip = reelStrip(box, prize, { owned: [] }, seeded(3));
      assertEqual(strip.length, REEL_LENGTH, 'how long the strip is');
      assert(strip[REEL_STOP] === prize, 'the strip does not stop on the prize');
      assert(REEL_STOP < REEL_LENGTH - 3, 'there are no cards past the stopping place, so its right side is empty');
    }
  });

  test('the filler is honest: Legendary cards slide past about as often as the box holds one', () => {
    const prize: BoxPrize = { kind: 'coins', amount: 100 };
    const box = BOXES[0];
    const rng = seeded(11);
    let legendary = 0;
    let cards = 0;
    for (let i = 0; i < 3000; i++) {
      const strip = reelStrip(box, prize, { owned: [] }, rng);
      strip.forEach((card, at) => {
        if (at === REEL_STOP) return;
        cards++;
        if ((card.kind === 'dice' || card.kind === 'arena') && card.rarity === 'legendary') legendary++;
      });
    }
    const shown = legendary / cards;
    const real = box.items.legendary.chance / CHANCE_TOTAL;
    assert(shown < real * 1.5 + 0.002, `Legendary is ${(shown * 100).toFixed(2)}% of the strip and ${(real * 100).toFixed(1)}% of the box`);
  });
});
