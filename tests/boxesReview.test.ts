import './storageMock';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import {
  averageCoinsBack,
  BOXES,
  boxOdds,
  CHANCE_TOTAL,
  missingOf,
  openBox,
  prizeNote,
  REEL_LENGTH,
  REEL_STOP,
  reelStrip,
  rollBox,
} from '../src/game/mysteryBox';
import { COIN_ITEMS, RARITIES, RARITY_INFO, Rarity } from '../src/game/rarity';
import { getWallet, resetWalletForTests } from '../src/game/currency';
import { getProgress, resetProgressForTests } from '../src/game/progress';
import { dailySix } from '../src/game/dailySix';
import { DICE_SKINS } from '../src/game/diceSkins';
import { holidayHidden } from '../src/game/holidays';
import { THEMED_ARENA_META, ThemedArenaId } from '../src/arena/themeData';
import {
  hiddenFutureItem,
  inventoryArenas,
  inventoryDice,
  isFutureSeasonItem,
  itemIndex,
  obtainableArenaCount,
  obtainableDiceCount,
} from '../src/game/inventoryRules';
import { resetPurchasesForTest } from '../src/game/purchases';
import { SEASONS } from '../src/game/seasonPass';

/*
  The independent review of the Mystery Box Shop, 14 Dec 2026. These are
  the reviewer's own checks, written without reading the builder's first:
  the chances walked exactly rather than sampled, the whole wallet driven
  to a full cupboard thousands of times, and one test for each thing the
  review found and fixed.
*/

const root = join(__dirname, '..');
const code = (file: string) => readFileSync(join(root, file), 'utf8');

/** A plain generator with a seed, so every run opens the same boxes. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Sixteen cupboards by which rarities are owned in full, each also with all but one of the rest. */
function cupboards(): string[][] {
  const all: string[][] = [];
  for (let mask = 0; mask < 16; mask++) {
    for (const nearly of [false, true]) {
      const owned: string[] = ['amethyst', 'fire', 'arena:snow', 'gold'];
      RARITIES.forEach((r, i) => {
        const items = COIN_ITEMS.filter((c) => c.rarity === r);
        if (mask & (1 << i)) owned.push(...items.map((c) => c.key));
        else if (nearly) owned.push(...items.slice(1).map((c) => c.key));
      });
      all.push(owned);
    }
  }
  return all;
}

const rowOf = (p: ReturnType<typeof rollBox>): string =>
  p.kind === 'dice' || p.kind === 'arena'
    ? `item:${p.rarity}`
    : p.instead
      ? `item:${p.instead}`
      : `coins:${p.amount}`;

suite('boxes review · the list shown is exactly what happens', () => {
  test('walking every one of the 1,000 places of the roll, in 32 cupboards, each box: shown = real, to the tenth of a percent', () => {
    for (const box of BOXES) {
      for (const owned of cupboards()) {
        const count: Record<string, number> = {};
        for (let place = 0; place < CHANCE_TOTAL; place++) {
          // Both edges of the place and its middle land on the same prize.
          const rows = [0, 0.5, 0.999].map((part) => {
            let calls = 0;
            const prize = rollBox(box, { owned }, () => (calls++ === 0 ? (place + part) / CHANCE_TOTAL : 0.37));
            if (prize.kind === 'dice' || prize.kind === 'arena') {
              assert(!owned.includes(prize.key), `${box.id} landed on ${prize.key}, which is owned`);
            }
            return rowOf(prize);
          });
          assert(rows[0] === rows[1] && rows[1] === rows[2], `${box.id}: place ${place} is split between two prizes`);
          count[rows[1]] = (count[rows[1]] ?? 0) + 1;
        }
        let total = 0;
        for (const row of boxOdds(box, { owned })) {
          const key = row.kind === 'item' ? `item:${row.rarity}` : `${row.kind}:${row.amount}`;
          assertEqual((count[key] ?? 0) / 10, row.percent, `${box.id} ${key}`);
          total += row.percent * 10;
          if (row.kind === 'item') {
            const left = missingOf(row.rarity, { owned }).length;
            assertEqual(row.left, left, `${box.id} ${row.rarity}: how many are left`);
            assertEqual(row.instead !== null, left === 0, `${box.id} ${row.rarity}: "pays coins instead" is shown at the wrong time`);
          }
        }
        assertEqual(Math.round(total), CHANCE_TOTAL, `${box.id}: the list does not add up to 100%`);
      }
    }
  });

  test('a generator that misbehaves (0, 1, more than 1, less than 0, NaN) still gives a prize of the table', () => {
    for (const box of BOXES) {
      for (const bad of [0, 1, 1.5, -1, Number.NaN, 0.9999999999999999]) {
        const prize = rollBox(box, { owned: [] }, () => bad);
        assert(['dice', 'arena', 'coins'].includes(prize.kind), `${box.id} with ${bad}`);
        if (prize.kind === 'dice' || prize.kind === 'arena') assert(COIN_ITEMS.some((c) => c.key === prize.key), 'not a coin item');
      }
    }
  });

  test('within a rarity, every one not owned is equally likely, dice and battlefields alike', () => {
    const box = BOXES[2];
    const rng = lcg(77);
    const owned = COIN_ITEMS.filter((c) => c.rarity === 'common').slice(0, 5).map((c) => c.key);
    const seen: Record<string, number> = {};
    for (let i = 0; i < 300_000; i++) {
      const p = rollBox(box, { owned }, rng);
      if ((p.kind === 'dice' || p.kind === 'arena') && p.rarity === 'common') seen[p.key] = (seen[p.key] ?? 0) + 1;
    }
    const left = missingOf('common', { owned });
    const each = Object.values(seen).reduce((a, b) => a + b, 0) / left.length;
    for (const item of left) {
      const n = seen[item.key] ?? 0;
      assert(Math.abs(n - each) < each * 0.06, `${item.key} came up ${n} times against ${each.toFixed(0)}`);
    }
    assertEqual(Object.keys(seen).length, left.length, 'something owned, or of another rarity, came up');
  });
});

suite('boxes review · coins and items through the real wallet', () => {
  test('3 strategies x 400 cupboards filled from empty: every box settles exactly, nothing twice, nothing lost', () => {
    const coinKeys = new Set(COIN_ITEMS.map((c) => c.key));
    const rng = lcg(20261214);
    for (const plan of ['silver', 'golden', 'sensible'] as const) {
      let net = 0;
      let boxes = 0;
      let trophies = 0;
      const runs = 400;
      for (let run = 0; run < runs; run++) {
        resetWalletForTests({ coins: 50_000_000, owned: ['amethyst', 'fire'] });
        resetProgressForTests();
        while (COIN_ITEMS.some((c) => !getWallet().owned.includes(c.key))) {
          const before = { coins: getWallet().coins, owned: [...getWallet().owned], trophies: getProgress().trophies };
          const left = (r: Rarity) => missingOf(r, getWallet()).length;
          const box =
            plan === 'sensible'
              ? left('common') > 0
                ? BOXES[0]
                : left('rare') > 0
                  ? BOXES[1]
                  : BOXES[2]
              : BOXES.find((b) => b.id === plan)!;
          const result = openBox(box, rng);
          if (!result.ok) throw new Error('a box that could be paid for was refused');
          const prize = result.prize;
          const after = getWallet();
          assertEqual(after.coins - before.coins, -box.price + (prize.kind === 'coins' ? prize.amount : 0), 'the coins');
          if (prize.kind === 'dice' || prize.kind === 'arena') {
            assert(coinKeys.has(prize.key) && !before.owned.includes(prize.key), `${prize.key} should not have come out`);
            assertEqual(after.owned.length, before.owned.length + 1, 'one item more');
            assert(after.owned.includes(prize.key), 'the item was not put away');
          } else {
            assertEqual(after.owned.length, before.owned.length, 'the cupboard changed without an item');
          }
          assertEqual(new Set(after.owned).size, after.owned.length, 'something is owned twice');
          // David, 14 Dec 2026: "Boxes should not give trophies."
          assertEqual(getProgress().trophies - before.trophies, 0, 'the trophies');
          net += before.coins - after.coins;
          boxes++;
        }
        trophies += getProgress().trophies;
        assertEqual(getWallet().owned.filter((k) => coinKeys.has(k)).length, COIN_ITEMS.length, 'the cupboard is not full');
      }
      note(`${plan}: all ${COIN_ITEMS.length} coin items take ${Math.round(boxes / runs)} boxes, ${Math.round(net / runs).toLocaleString('en-US')} coins net and bring ${(trophies / runs).toFixed(0)} trophies, on average`);
      // A whole cupboard of boxes brings not one trophy.
      assertEqual(trophies, 0, `${plan}: boxes hand out ${trophies / runs} trophies on the way to a full cupboard`);
    }
    resetProgressForTests();
  });

  test('one coin short: refused, and not one thing changes', () => {
    for (const box of BOXES) {
      resetWalletForTests({ coins: box.price - 1, owned: ['zebra'] });
      resetProgressForTests();
      const result = openBox(box, lcg(1));
      assertEqual(result.ok, false, `${box.id} opened for too little`);
      assertEqual(JSON.stringify(getWallet()), JSON.stringify({ coins: box.price - 1, owned: ['zebra'] }), 'the wallet moved');
      assertEqual(getProgress().trophies, 0, 'trophies moved');
    }
  });

  test('no cupboard makes a box pay for itself: at most 60% of its price comes back, and the dearest single prize is in the list', () => {
    for (const box of BOXES) {
      let most = 0;
      for (const owned of cupboards()) most = Math.max(most, averageCoinsBack(box, { owned }) / box.price);
      note(`${box.name}: at most ${(most * 100).toFixed(1)}% of its price back`);
      assert(most <= 0.6, `${box.name} pays back ${(most * 100).toFixed(1)}%`);
      const shown = boxOdds(box, { owned: COIN_ITEMS.map((c) => c.key) });
      for (const r of RARITIES) {
        assert(shown.some((row) => row.kind === 'item' && row.rarity === r && row.instead === box.items[r].instead), `${box.name}: what ${r} pays instead is not shown`);
      }
    }
  });

  test('only things coins can buy are ever inside or in the six: no pass, cup, money, trophy or retired item, at any date', () => {
    for (const item of COIN_ITEMS) {
      if (item.kind === 'dice') {
        const skin = DICE_SKINS.find((s) => s.id === item.id)!;
        assert(!skin.pass && !skin.paid && !skin.prize && !skin.retired && !skin.unlock, `${item.id} dice are not a plain coin item`);
      } else {
        const meta = THEMED_ARENA_META[item.id as ThemedArenaId];
        assert(!!meta && !meta.pass && !meta.paid, `${item.id} is not a plain coin battlefield`);
      }
      for (let month = 0; month < 30; month++) {
        assert(!hiddenFutureItem(item.kind, item.id, Date.UTC(2026, 9 + month, 15)), `${item.key} is hidden in month ${month}`);
      }
    }
    const keys = new Set(COIN_ITEMS.map((c) => c.key));
    for (const banned of ['amethyst', 'neon', 'supporter', 'arena:dino', 'fire', 'ice', 'baseball', 'tennis']) {
      assert(!keys.has(banned), `${banned} can come out of a box`);
    }
    for (let day = 20_400; day < 21_400; day++) {
      for (const item of dailySix(day)) assert(keys.has(item.key), `${item.key} is in the six on day ${day}`);
    }
  });
});

suite('boxes review · the sliding strip shows nothing the box could not hold', () => {
  test('the cards beside the stopping place are no rarer than anywhere else on the strip, or than the list says', () => {
    // The first version drew a card again when it matched its neighbor
    // or the prize. With a common prize that leaned the two cards beside
    // the pointer toward the rare ones: 3.7% Epic or Legendary there
    // against 2.8% elsewhere in a Wood Box.
    const rng = lcg(5);
    for (const box of BOXES) {
      const prize = { kind: 'coins' as const, amount: box.coins[0].amount };
      const rare = new Array(REEL_LENGTH).fill(0);
      const strips = 30_000;
      for (let i = 0; i < strips; i++) {
        reelStrip(box, prize, { owned: [] }, rng).forEach((card, at) => {
          if ((card.kind === 'dice' || card.kind === 'arena') && (card.rarity === 'epic' || card.rarity === 'legendary')) rare[at]++;
        });
      }
      const table = (box.items.epic.chance + box.items.legendary.chance) / CHANCE_TOTAL;
      const beside = (rare[REEL_STOP - 1] + rare[REEL_STOP + 1]) / (2 * strips);
      const elsewhere = rare.filter((_, at) => Math.abs(at - REEL_STOP) > 1).reduce((a, b) => a + b, 0) / ((REEL_LENGTH - 3) * strips);
      note(`${box.name}: Epic or Legendary is ${(table * 100).toFixed(1)}% of the list, ${(beside * 100).toFixed(2)}% of the cards beside the pointer, ${(elsewhere * 100).toFixed(2)}% of the rest`);
      assert(Math.abs(beside - table) < table * 0.12 + 0.002, `${box.name}: the cards beside the pointer are not honest draws`);
      assert(Math.abs(elsewhere - table) < table * 0.05 + 0.001, `${box.name}: the strip is not honest draws`);
    }
  });

  test('nothing already owned slides past, and a rarity owned in full slides past as the coins it pays', () => {
    const rng = lcg(9);
    const legendary = COIN_ITEMS.filter((c) => c.rarity === 'legendary').map((c) => c.key);
    const owned = [...legendary, 'zebra', 'arena:farm'];
    for (const box of BOXES) {
      let instead = 0;
      for (let i = 0; i < 400; i++) {
        const strip = reelStrip(box, { kind: 'coins', amount: box.coins[0].amount }, { owned }, rng);
        assertEqual(strip.length, REEL_LENGTH, 'the length of the strip');
        strip.forEach((card, at) => {
          if (at === REEL_STOP) return;
          if (card.kind === 'dice' || card.kind === 'arena') assert(!owned.includes(card.key), `${card.key} is owned and slid past`);
          if (card.kind === 'coins' && card.instead === 'legendary') instead++;
        });
      }
      assert(instead > 0, `${box.name}: Legendary never slid past as coins`);
    }
  });

  test('the screen fills the strip for the cupboard the box was bought with, and draws nothing a second time', () => {
    const rules = code('src/game/mysteryBox.ts');
    const strip = rules.slice(rules.indexOf('export function reelStrip'));
    assert(/i === REEL_STOP \? prize : rollBox\(box, cupboard, rng\)/.test(strip), 'the strip is not plain openings of the box');
    assert(!/tries|same\(/.test(strip), 'a card is drawn again');
    const flow = code('src/demo/MysteryBoxes.tsx');
    assert(/reelStrip\(box, prize, \{ owned: ownedAtOpen\.current \}\)/.test(flow), 'the strip is filled for some other cupboard');
  });
});

suite('boxes review · a season that has not started is nowhere in the Index', () => {
  const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 17);
  const fresh = (owned: string[] = []) => {
    resetProgressForTests();
    resetWalletForTests({ coins: 0, owned });
    resetPurchasesForTest({ owned: [] });
  };

  test('on the 15th of every month from December 2026 to September 2027, nobody is shown an item whose season is still to come', () => {
    fresh();
    for (let month = 0; month < 10; month++) {
      const now = at(2026, 12 + month, 15);
      const index = itemIndex(0, now);
      for (const entry of [...index.dice, ...index.arenas]) {
        assert(!isFutureSeasonItem(entry.kind, entry.id, now), `${entry.name} (${entry.how}) is in the Index in month ${month} before its season`);
        const m = /^Season (\d+) pass$/.exec(entry.how);
        if (m) {
          const season = SEASONS.find((s) => s.number === Number(m[1]))!;
          assert(at(2026, 12 + month, 15) >= 0 && !isFutureSeasonItem(entry.kind, entry.id, now), `${entry.name} names Season ${season.number} early`);
        }
      }
      assertEqual(index.total, index.dice.length + index.arenas.length, 'the count is not the list');
    }
  });

  test('Fire & Ice, which ran in October and returns in January: hidden in December from whoever has none of it, and counted for nobody else', () => {
    fresh();
    const dec = itemIndex(0, at(2026, 12, 14));
    for (const id of ['fire', 'ice']) assert(!dec.dice.some((e) => e.id === id), `${id} dice are shown in December`);
    for (const id of ['snow', 'volcano']) assert(!dec.arenas.some((e) => e.id === id), `${id} is shown in December`);
    // Somebody who won the Fire dice in October still sees them, owned.
    fresh(['fire']);
    const winner = itemIndex(0, at(2026, 12, 14));
    assert(winner.dice.some((e) => e.id === 'fire' && e.owned), 'the Fire dice somebody won are missing');
    assert(!winner.dice.some((e) => e.id === 'ice'), 'the Ice dice they did not win are shown');
    assertEqual(winner.total, dec.total + 1, 'the count');
    // And on New Year's Day in New York they are there for everybody.
    fresh();
    const jan = itemIndex(0, at(2027, 1, 2));
    assert(jan.dice.some((e) => e.id === 'fire' && !e.owned && e.how === 'Season 2 pass'), 'Fire dice are missing in their own month');
    // With them, any holiday dice whose first holiday opened in between
    // (New Year's, from 26 December: holidays.ts), and nothing else.
    const holiday = DICE_SKINS.filter((s) => holidayHidden(s, at(2026, 12, 14)) && !holidayHidden(s, at(2027, 1, 2))).length;
    assertEqual(jan.total, dec.total + 4 + holiday, 'the four did not arrive together');
  });
});

suite('boxes review · the list of chances fits a small phone', () => {
  const flow = code('src/demo/MysteryBoxes.tsx');

  test('coins sit two to a line under their own heading, so all eight chances fit an iPhone SE', () => {
    // As ten full lines the list was 480 tall in a window of 337 on an
    // iPhone SE, and iOS hides the scroll bar: the last three chances
    // could not be seen and nothing said they were there.
    assert(/oddsPairs: \{[^}]*flexWrap: 'wrap'/.test(flow) && /oddsChip: \{[\s\S]*?width: '49%'/.test(flow), 'coins are full lines again');
    for (const head of ['DICE OR A BATTLEFIELD', 'COINS']) assert(flow.includes(`        ${head}\n`), `no "${head}" heading`);
    // Trophies came out of the boxes on 14 Dec 2026, and their heading with them.
    assert(!flow.includes('        TROPHIES\n'), 'the list still has a TROPHIES heading');
    for (const box of BOXES) {
      assertEqual(boxOdds(box, { owned: [] }).length, 8, `${box.name}: how many chances are listed`);
      assertEqual(box.coins.length, 4, `${box.name}: how many coin prizes (two lines of two)`);
    }
    // Heights, from the styles: four rarity lines, two lines of coin
    // pairs, two headings.
    const list = 4 * (2 + 4 + 17 + 3 + 15 + 5 + 4) + 2 * 32 + 4 + 2 * (6 + 13 + 3);
    const window = (h: number) => Math.max(200, h - 200);
    assert(/maxHeight: Math\.max\(200, windowH - 200\)/.test(flow), 'the window of the list changed: measure it again');
    note(`the eight chances are about ${list} tall; the list's window is ${window(667)} on an iPhone SE and ${window(568)} on a 4-inch phone`);
    assert(list <= window(667), 'the chances do not fit an iPhone SE');
    assert(list <= window(568), 'the chances do not fit a 4-inch phone');
  });

  test('and when big text makes it longer, the scroll bar is flashed', () => {
    assert(/flashScrollIndicators\?\.\(\)/.test(flow), 'nothing shows that the list scrolls');
  });
});

suite('boxes review · the Index does not build a hundred cards in one go', () => {
  const inv = code('src/demo/InventoryScreen.tsx');

  test('a screenful first, then a few a frame, and cards already up are left alone', () => {
    assert(/const INDEX_FIRST = 12;/.test(inv) && /const INDEX_STEP = 15;/.test(inv), 'the Index is built whole');
    assert(/requestAnimationFrame\(\(\) => setBuilt\(\(n\) => n \+ INDEX_STEP\)\)/.test(inv), 'the rest of the Index never arrives');
    assert(/everything\.dice\.slice\(0, built\)/.test(inv), 'every die card is drawn at once');
    assert(/\}, sameEntry\);/.test(inv), 'an Index card is drawn again every time the list is worked out');
  });

  test('a grayed picture is dimmed, not washed out', () => {
    const m = /pictureMissing: \{ opacity: ([0-9.]+) \}/.exec(inv);
    assert(!!m && Number(m[1]) >= 0.5 && Number(m[1]) <= 0.7, 'the grayed pictures are too faint or not dimmed');
  });
});

suite('boxes review · the new Shop says dice, never die', () => {
  test('nothing a player reads in the boxes, the six, the Index or a prize says "die"', () => {
    // David, 14 Dec 2026: "i would rather it not say die anywhere in the
    // game". launchFixes.test.ts scans text that sits between tags on
    // one line; this also reads text on a line of its own, and every
    // sentence the rules hand to the screen.
    const said: string[] = [];
    for (const box of BOXES) {
      said.push(box.name, box.blurb);
      for (const owned of [[], COIN_ITEMS.map((c) => c.key)]) {
        for (const r of RARITIES) said.push(prizeNote({ kind: 'coins', amount: 1, instead: r }));
      }
    }
    said.push(prizeNote({ kind: 'dice', id: 'zebra', name: 'Zebra', key: 'zebra', rarity: 'common' }), prizeNote({ kind: 'coins', amount: 100 }));
    for (const r of RARITIES) said.push(RARITY_INFO[r].name);
    resetProgressForTests();
    resetWalletForTests();
    const index = itemIndex(0, Date.UTC(2027, 7, 1));
    for (const e of [...index.dice, ...index.arenas]) said.push(e.name, e.how);
    for (const line of said) assert(!/\bdie\b/i.test(line), `"${line}" says die`);

    const bad: string[] = [];
    for (const file of [
      'src/demo/MysteryBoxes.tsx',
      'src/demo/InventoryScreen.tsx',
      'src/demo/StoreScreen.tsx',
      'src/demo/RarityTag.tsx',
      'src/demo/ItemPreviewBar.tsx',
      'src/ui/BoxArt.tsx',
    ]) {
      let inComment = false;
      code(file).split('\n').forEach((line, i) => {
        const t = line.trim();
        if (inComment) {
          if (t.includes('*/')) inComment = false;
          return;
        }
        if (t.startsWith('/*') || t.startsWith('{/*')) {
          inComment = !t.includes('*/');
          return;
        }
        if (t.startsWith('//') || t.startsWith('*')) return;
        // A line of plain words (a sentence inside a tag, on its own
        // line), a quoted sentence, or a label read out by VoiceOver.
        const words = /^[A-Za-z][A-Za-z0-9 ,.'%:]* [A-Za-z0-9 ,.'%:]*(\{[\w.]+\})?$/.test(t);
        const quoted = [...t.matchAll(/['"`]([^'"`]*\s[^'"`]*)['"`]/g)].map((m) => m[1]).join(' ');
        if ((words && /\bdie\b/i.test(t)) || /\bdie\b/i.test(quoted)) bad.push(`${file}:${i + 1}`);
      });
    }
    assertEqual(bad.join(', '), '', 'a screen still says "die"');
  });
});

suite('boxes review · what a box is worth to a new player', () => {
  /** The shelf price of what a box holds on average, owning nothing, plus its coins. */
  const worth = (box: (typeof BOXES)[number]) => {
    const mean = (r: Rarity) => {
      const of = COIN_ITEMS.filter((c) => c.rarity === r);
      return of.reduce((sum, c) => sum + c.price, 0) / of.length;
    };
    return RARITIES.reduce((sum, r) => sum + (box.items[r].chance / CHANCE_TOTAL) * mean(r), 0) + averageCoinsBack(box, { owned: [] });
  };

  test('no box holds much less than it costs, and the Gold Box is as good a deal as the Silver', () => {
    // As first built the Gold Box held about 1,520 coins' worth for
    // 2,000 (76%). Its price is 1,500 now; the order of its rows did
    // not change.
    for (const box of BOXES) {
      note(`${box.name}: about ${Math.round(worth(box)).toLocaleString('en-US')} coins' worth for ${box.price.toLocaleString('en-US')} (${((worth(box) / box.price) * 100).toFixed(0)}%)`);
      assert(worth(box) >= box.price * 0.96, `${box.name} holds ${worth(box).toFixed(0)} coins' worth for ${box.price}`);
    }
    const [wooden, silver, golden] = BOXES;
    assert(worth(golden) / golden.price >= worth(silver) / silver.price, 'the Gold Box is a worse deal than the Silver Box');
    assertEqual([wooden.price, silver.price, golden.price].join(' / '), '400 / 1000 / 1500', 'the three prices');
    assert(golden.items.legendary.chance >= silver.items.legendary.chance * 4, "Legendary is not clearly better than the Silver Box's");
  });

  test('in every box, with no exception, each rarity is less likely than the one below it', () => {
    for (const box of BOXES) {
      for (let i = 1; i < RARITIES.length; i++) {
        assert(box.items[RARITIES[i]].chance < box.items[RARITIES[i - 1]].chance, `${box.name}: ${RARITIES[i]} is not rarer than ${RARITIES[i - 1]}`);
      }
    }
  });

  test('a coin prize bigger than the box cost is rare: under 3 boxes in 100', () => {
    for (const box of BOXES) {
      const over = box.coins.filter((c) => c.amount > box.price).reduce((sum, c) => sum + c.chance, 0) / 10;
      note(`${box.name}: ${over}% of boxes hold more coins than they cost`);
      assert(over <= 3, `${box.name}: ${over}% of boxes pay more coins than they cost`);
      for (const r of RARITIES) assert(box.items[r].instead <= box.price * 5, `${box.name}: ${r} pays ${box.items[r].instead} instead`);
    }
  });
});

suite('boxes review · the Records "of N" counts what the Index lists', () => {
  const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 17);
  const fresh = (owned: string[] = []) => {
    resetProgressForTests();
    resetWalletForTests({ coins: 0, owned });
    resetPurchasesForTest({ owned: [] });
  };

  test('on six dates, with and without October\'s Fire dice: the two totals are the same, and nobody has more than there are', () => {
    for (const owned of [[], ['fire'], ['fire', 'ice', 'arena:snow', 'arena:volcano']]) {
      for (const now of [at(2026, 11, 20), at(2026, 12, 14), at(2026, 12, 31), at(2027, 1, 2), at(2027, 3, 15), at(2027, 7, 4)]) {
        for (const trophies of [0, 3000]) {
          fresh(owned);
          const index = itemIndex(trophies, now);
          const dice = obtainableDiceCount(now, trophies);
          const boards = obtainableArenaCount(trophies, now);
          assertEqual(dice, index.dice.length, `dice, owning ${owned.length}, ${new Date(now).toISOString().slice(0, 10)}`);
          assertEqual(boards, index.arenas.length, `battlefields, owning ${owned.length}, ${new Date(now).toISOString().slice(0, 10)}`);
          assert(inventoryDice(trophies, now).length <= dice, 'more dice in the cupboard than the total');
          assert(inventoryArenas(trophies, now).length <= boards, 'more battlefields in the cupboard than the total');
        }
      }
    }
  });

  test('in December the four Fire & Ice items are counted only for a player who has them, and for everybody on 1 January', () => {
    fresh();
    const dec = at(2026, 12, 14);
    const jan = at(2027, 1, 2);
    const without = obtainableDiceCount(dec, 0);
    // And any holiday dice whose first holiday opened in between (holidays.ts).
    const holiday = DICE_SKINS.filter((s) => holidayHidden(s, dec) && !holidayHidden(s, jan)).length;
    assertEqual(obtainableDiceCount(jan, 0), without + 2 + holiday, 'Fire and Ice dice do not arrive in January');
    assertEqual(obtainableArenaCount(0, jan), obtainableArenaCount(0, dec) + 2, 'Snowy Hollow and Volcano Rim do not arrive in January');
    fresh(['fire']);
    assertEqual(obtainableDiceCount(dec, 0), without + 1, 'the Fire dice somebody won in October are not counted for them');
    const records = code('src/demo/LeaderboardScreen.tsx');
    assert(/obtainableDiceCount\(now, trophies\)/.test(records), 'Records counts dice without asking what the player owns');
  });
});
