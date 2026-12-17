import './storageMock';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, suite, test } from './harness';
import { store } from './storageMock';
import {
  choose,
  coinPrice,
  DEFAULT_SORTS,
  directionLabel,
  flipped,
  InventorySort,
  obtainedOrder,
  readSort,
  SORT_KEYS,
  SORT_LABELS,
  SortableItem,
  SortDir,
  sortItems,
  sortSections,
} from '../src/game/inventorySort';
import {
  getInventorySorts,
  loadInventorySorts,
  resetInventorySortsForTests,
  setInventorySort,
} from '../src/game/inventorySortPrefs';
import { hiddenFutureItem, inventoryArenas, inventoryDice, itemIndex } from '../src/game/inventoryRules';
import { getWallet, grantItem, resetWalletForTests, restoreWallet } from '../src/game/currency';
import { resetPurchasesForTest } from '../src/game/purchases';
import { resetProgressForTests } from '../src/game/progress';
import { COIN_ITEMS, RARITIES, Rarity } from '../src/game/rarity';
import { arenaKey } from '../src/game/loadout';
import { SEASONS } from '../src/game/seasonPass';

/*
  David, 15 Dec 2026: "Add a way in the inventory and index to sort by
  rarity, when you obtained them(just say obtained), or anything else
  like that. And make sure you can do ascending or descending".
*/
const root = join(__dirname, '..');
const DEC = Date.parse('2026-12-14T17:00:00Z');
const DIRS: SortDir[] = ['asc', 'desc'];
const r = (x: Rarity) => RARITIES.indexOf(x);

function fresh(owned: string[] = [], trophies = 0): void {
  resetProgressForTests({ trophies, best: trophies });
  resetWalletForTests({ coins: 0, owned });
  resetPurchasesForTest({ owned: [] });
}

function item(id: string, name: string, rarity: Rarity, owned = true, kind: 'dice' | 'arena' = 'dice'): SortableItem {
  return { kind, id, name, rarity, owned };
}

/** Real coin dice, cheapest first, for the price checks. */
const coinDice = COIN_ITEMS.filter((c) => c.kind === 'dice');

/** No two neighbours out of order, and ties go rarity then name. */
function assertOrdered(list: readonly SortableItem[], primary: (a: SortableItem, b: SortableItem) => number, what: string) {
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]];
    const p = primary(a, b);
    assert(p <= 0, `${what}: ${b.name} came after ${a.name}`);
    if (p === 0) {
      const t = r(a.rarity) - r(b.rarity) || a.name.localeCompare(b.name, 'en');
      assert(t <= 0, `${what}: tie between ${a.name} and ${b.name} broken the wrong way`);
    }
  }
}

suite('inventory sort · every option, both ways', () => {
  const list: SortableItem[] = [
    item('c', 'Cobalt', 'rare'),
    item('a', 'Amber', 'legendary'),
    item('b', 'Birch', 'common'),
    item('d', 'Dusk', 'epic'),
    item('e', 'Ember', 'common'),
  ];

  test('rarity: most common first, and rarest first', () => {
    const up = sortItems(list, { key: 'rarity', dir: 'asc' });
    assertEqual(up.map((e) => e.name).join(), 'Birch,Ember,Cobalt,Dusk,Amber', 'most common first');
    const down = sortItems(list, { key: 'rarity', dir: 'desc' });
    assertEqual(down.map((e) => e.name).join(), 'Amber,Dusk,Cobalt,Birch,Ember', 'rarest first (ties still A to Z)');
  });

  test('name: A to Z and Z to A', () => {
    assertEqual(sortItems(list, { key: 'name', dir: 'asc' }).map((e) => e.id).join(''), 'abcde', 'A to Z');
    assertEqual(sortItems(list, { key: 'name', dir: 'desc' }).map((e) => e.id).join(''), 'edcba', 'Z to A');
  });

  test('obtained: the order the wallet took them in, oldest or newest first', () => {
    const wallet = ['d', 'b', 'a'];
    // c and e are not in the wallet: no known order, so the oldest.
    const oldest = sortItems(list, { key: 'obtained', dir: 'asc' }, wallet);
    assertEqual(oldest.map((e) => e.id).join(''), 'ecdba', 'oldest first (unknown ones first, by rarity then name)');
    const newest = sortItems(list, { key: 'obtained', dir: 'desc' }, wallet);
    assertEqual(newest.map((e) => e.id).join(''), 'abdec', 'newest first (unknown ones last)');
  });

  test('price: the coin price, and anything coins do not buy after the priced ones', () => {
    const cheap = coinDice[0];
    const dear = coinDice[coinDice.length - 1];
    assert(cheap.price < dear.price, 'the test needs two different prices');
    const mixed: SortableItem[] = [
      item(dear.id, dear.name, dear.rarity),
      item('ivory', 'Ivory Dice', 'common'), // a starter: no price
      item(cheap.id, cheap.name, cheap.rarity),
      item('amethyst', 'Amethyst Dice', 'legendary'), // a cup prize: no price
    ];
    assertEqual(coinPrice('dice', 'ivory'), undefined, 'a starter has a price');
    assertEqual(coinPrice('dice', 'amethyst'), undefined, 'a cup prize has a price');
    const low = sortItems(mixed, { key: 'price', dir: 'asc' });
    assertEqual(low.map((e) => e.id).join(), [cheap.id, dear.id, 'ivory', 'amethyst'].join(), 'lowest first');
    const high = sortItems(mixed, { key: 'price', dir: 'desc' });
    assertEqual(high.map((e) => e.id).join(), [dear.id, cheap.id, 'amethyst', 'ivory'].join(), 'highest first');
    // A coin battlefield is priced through its own table.
    const arena = COIN_ITEMS.find((c) => c.kind === 'arena')!;
    assertEqual(coinPrice('arena', arena.id), arena.price, 'a coin battlefield has no price');
  });

  test('every option, both ways, on the real Index: in order, and nothing added or lost', () => {
    fresh(['zebra', arenaKey('cove' as never), 'amethyst'], 200);
    const index = itemIndex(200, DEC);
    const wallet = getWallet().owned;
    const order = obtainedOrder(wallet);
    for (const key of SORT_KEYS) {
      for (const dir of DIRS) {
        const sort = { key, dir };
        const sign = dir === 'asc' ? 1 : -1;
        const sorted = sortSections(index, sort, wallet);
        assertEqual(sorted.have, index.have, 'the count of owned changed');
        assertEqual(sorted.total, index.total, 'the total changed');
        for (const part of ['dice', 'arenas'] as const) {
          const before = index[part].map((e) => e.id).sort().join();
          assertEqual(sorted[part].map((e) => e.id).sort().join(), before, `${key} ${dir} changed what is in ${part}`);
          assert(sorted[part].every((e) => (part === 'dice' ? e.kind === 'dice' : e.kind === 'arena')), 'the sections mixed');
          const got = (e: SortableItem) => order.get(e.kind === 'arena' ? `arena:${e.id}` : e.id) ?? 0;
          const primary = (a: SortableItem, b: SortableItem): number => {
            switch (key) {
              case 'rarity':
                return sign * (r(a.rarity) - r(b.rarity));
              case 'name':
                return sign * a.name.localeCompare(b.name, 'en');
              case 'obtained':
                if (a.owned !== b.owned) return a.owned ? -1 : 1;
                return a.owned ? sign * (got(a) - got(b)) : 0;
              case 'price': {
                const [pa, pb] = [coinPrice(a.kind, a.id), coinPrice(b.kind, b.id)];
                if ((pa === undefined) !== (pb === undefined)) return pa !== undefined ? -1 : 1;
                return pa !== undefined ? sign * (pa - pb!) : sign * (r(a.rarity) - r(b.rarity));
              }
            }
          };
          assertOrdered(sorted[part], primary, `${key} ${dir} ${part}`);
        }
      }
    }
    fresh();
  });
});

suite('inventory sort · steady, and honest about what is not owned', () => {
  test('ties never jump: the same list in any starting order comes out the same', () => {
    const list = [
      item('x', 'Same', 'rare'),
      item('y', 'Same', 'rare'),
      item('p', 'Pine', 'rare'),
      item('q', 'Quartz', 'common'),
    ];
    for (const key of SORT_KEYS) {
      for (const dir of DIRS) {
        const one = sortItems(list, { key, dir }).map((e) => e.id).join();
        const two = sortItems([...list].reverse(), { key, dir }).map((e) => e.id).join();
        assertEqual(two, one, `${key} ${dir} depends on the order it was handed`);
      }
    }
    // The list handed in is not changed.
    assertEqual(list.map((e) => e.id).join(''), 'xypq', 'the original list was reordered');
  });

  test('in the Index, under Obtained, what is not owned is always after what is', () => {
    fresh(['zebra', 'amethyst'], 0);
    const index = itemIndex(0, DEC);
    assert(index.have > 0 && index.have < index.total, 'the test needs some owned and some not');
    for (const dir of DIRS) {
      const sorted = sortSections(index, { key: 'obtained', dir }, getWallet().owned);
      for (const part of [sorted.dice, sorted.arenas]) {
        const firstMissing = part.findIndex((e) => !e.owned);
        if (firstMissing >= 0) assert(part.slice(firstMissing).every((e) => !e.owned), `an owned item sorted among the missing (${dir})`);
      }
    }
    // Newest first: Amethyst, then Zebra, then the starters nobody bought.
    const newest = sortItems(index.dice, { key: 'obtained', dir: 'desc' }, getWallet().owned);
    assertEqual(newest[0].id, 'amethyst', 'the newest is not first');
    assertEqual(newest[1].id, 'zebra', 'the one before it is not second');
    fresh();
  });

  test('a season still to come stays hidden under every sort', () => {
    fresh();
    const sunMoon = SEASONS.find((s) => s.name === 'Sun & Moon')!;
    const index = itemIndex(0, DEC);
    for (const key of SORT_KEYS) {
      for (const dir of DIRS) {
        const sorted = sortSections(index, { key, dir }, getWallet().owned);
        for (const { item: thing } of sunMoon.items) {
          assert(hiddenFutureItem(thing.kind, thing.id, DEC), `${thing.id} is not hidden in December`);
          const part = thing.kind === 'dice' ? sorted.dice : sorted.arenas;
          assert(!part.some((e) => e.id === thing.id), `${thing.id} appears under ${key} ${dir}`);
        }
      }
    }
  });

  test('an old save with no dates at all sorts by Obtained without losing anything', () => {
    // What every save and server backup looks like: coins and a list.
    fresh();
    assert(restoreWallet({ coins: 40, owned: ['amethyst', 'zebra', arenaKey('cove' as never)] }), 'the old save was refused');
    const wallet = getWallet();
    assertEqual(wallet.owned.join(), `amethyst,zebra,${arenaKey('cove' as never)}`, 'the order of an old save was not kept');
    const dice = inventoryDice(0, DEC).map((s) => ({ kind: 'dice' as const, id: s.id, name: s.name, rarity: 'common' as Rarity, owned: true }));
    const newest = sortItems(dice, { key: 'obtained', dir: 'desc' }, wallet.owned);
    assertEqual(newest.length, dice.length, 'an item was lost');
    assertEqual(newest[0].id, 'zebra', 'the last one bought is not first');
    assertEqual(newest[1].id, 'amethyst', 'the first one got is not next');
    // Something got later goes on the end, and so to the top.
    grantItem('tiger');
    const after = inventoryDice(0, DEC).map((s) => ({ kind: 'dice' as const, id: s.id, name: s.name, rarity: 'common' as Rarity, owned: true }));
    assertEqual(sortItems(after, { key: 'obtained', dir: 'desc' }, getWallet().owned)[0].id, 'tiger', 'a new item is not the newest');
    // The battlefields from the same wallet.
    const boards = inventoryArenas(0, DEC).map((id) => ({ kind: 'arena' as const, id: id as string, name: id, rarity: 'common' as Rarity, owned: true }));
    assertEqual(sortItems(boards, { key: 'obtained', dir: 'desc' }, getWallet().owned)[0].id, 'cove', 'a bought battlefield is not the newest');
    fresh();
  });
});

suite('inventory sort · the words, the control and remembering', () => {
  test('the labels, in order, and none says "die"', () => {
    assertEqual(SORT_KEYS.map((k) => SORT_LABELS[k]).join(), 'Rarity,Obtained,Name,Price', 'the options');
    const words: string[] = SORT_KEYS.map((k) => SORT_LABELS[k]);
    for (const key of SORT_KEYS) for (const dir of DIRS) words.push(directionLabel({ key, dir }));
    assertEqual(directionLabel({ key: 'rarity', dir: 'desc' }), 'Rarest first', 'rarity down');
    assertEqual(directionLabel({ key: 'rarity', dir: 'asc' }), 'Most common first', 'rarity up');
    assertEqual(directionLabel({ key: 'obtained', dir: 'desc' }), 'Newest first', 'obtained down');
    assertEqual(directionLabel({ key: 'obtained', dir: 'asc' }), 'Oldest first', 'obtained up');
    assertEqual(directionLabel({ key: 'name', dir: 'asc' }), 'A to Z', 'name up');
    assertEqual(directionLabel({ key: 'name', dir: 'desc' }), 'Z to A', 'name down');
    assertEqual(directionLabel({ key: 'price', dir: 'desc' }), 'Highest first', 'price down');
    assertEqual(directionLabel({ key: 'price', dir: 'asc' }), 'Lowest first', 'price up');
    const page = readFileSync(join(root, 'src/demo/InventoryScreen.tsx'), 'utf8');
    const bar = page.slice(page.indexOf('function SortBar'), page.indexOf('function SortArrow'));
    words.push(...(bar.match(/`[^`]*`/g) ?? []));
    assert(!words.some((w) => /\bdie\b/i.test(w)), `a sort label says "die": ${words.join(' | ')}`);
  });

  test('a tap on a new option starts it its own way; on the chosen one, it flips', () => {
    const s: InventorySort = { key: 'rarity', dir: 'asc' };
    assertEqual(JSON.stringify(choose(s, 'rarity')), JSON.stringify({ key: 'rarity', dir: 'desc' }), 'the chosen one did not flip');
    assertEqual(JSON.stringify(choose(s, 'obtained')), JSON.stringify({ key: 'obtained', dir: 'desc' }), 'Obtained does not start newest first');
    assertEqual(JSON.stringify(choose(s, 'name')), JSON.stringify({ key: 'name', dir: 'asc' }), 'Name does not start A to Z');
    assertEqual(JSON.stringify(flipped(flipped(s))), JSON.stringify(s), 'flipping twice is not where it started');
  });

  test('the defaults: Mine newest first, the Index most common first (its order before sorting)', () => {
    assertEqual(JSON.stringify(DEFAULT_SORTS.mine), JSON.stringify({ key: 'obtained', dir: 'desc' }), 'Mine');
    assertEqual(JSON.stringify(DEFAULT_SORTS.index), JSON.stringify({ key: 'rarity', dir: 'asc' }), 'the Index');
  });

  test('remembered per sub-tab, and junk or broken storage just gives the defaults', async () => {
    store.delete('dice-battles:inventory-sort');
    resetInventorySortsForTests();
    assertEqual(JSON.stringify(await loadInventorySorts()), JSON.stringify(DEFAULT_SORTS), 'nothing saved is not the defaults');
    setInventorySort('index', { key: 'price', dir: 'desc' });
    assertEqual(getInventorySorts().mine.key, 'obtained', 'setting the Index changed Mine');
    resetInventorySortsForTests();
    const back = await loadInventorySorts();
    assertEqual(JSON.stringify(back.index), JSON.stringify({ key: 'price', dir: 'desc' }), 'the Index sort was forgotten');
    assertEqual(JSON.stringify(back.mine), JSON.stringify(DEFAULT_SORTS.mine), 'Mine was changed');

    store.set('dice-battles:inventory-sort', '{not json');
    resetInventorySortsForTests();
    assertEqual(JSON.stringify(await loadInventorySorts()), JSON.stringify(DEFAULT_SORTS), 'junk was not ignored');
    store.set('dice-battles:inventory-sort', JSON.stringify({ mine: { key: 'colour', dir: 'up' }, index: null }));
    resetInventorySortsForTests();
    assertEqual(JSON.stringify(await loadInventorySorts()), JSON.stringify(DEFAULT_SORTS), 'a bad entry was used');
    assertEqual(readSort({ key: 'name', dir: 'sideways' }), null, 'a bad direction was read');
    store.delete('dice-battles:inventory-sort');
    resetInventorySortsForTests();
  });

  test('the screen sorts both sub-tabs, keeps the staged build, and memoises', () => {
    const page = readFileSync(join(root, 'src/demo/InventoryScreen.tsx'), 'utf8');
    assert(/<SortBar sort=\{sort\} onSort=\{applySort\} \/>/.test(page), 'there is no sort control');
    assert(/shownDice\.map\(\(skin\) =>/.test(page) && /shownArenas\.map\(\(id\) =>/.test(page), 'Mine is not drawn in the sorted order');
    assert(/sortSections\(index, sorts\.index, walletOwned\)/.test(page), 'the Index is not sorted');
    assert(/const sortedIndex = useMemo\(/.test(page), 'the Index is sorted again on every draw');
    assert(/everything\.dice\.slice\(0, built\)/.test(page), 'the staged build is gone');
    assert(/accessibilityLabel=\{way\}/.test(page), 'the arrow does not say which way the list runs');
    assert(!/[←-⇿▲-▿]/.test(page), 'the arrow is a font glyph, not drawn');
  });
});
