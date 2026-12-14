import './storageMock';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, suite, test } from './harness';
import { COIN_ITEM_HOW, hiddenFutureItem, isFutureSeasonItem, itemIndex } from '../src/game/inventoryRules';
import { ARENA_ORDER, INVENTORY_SKIN_ORDER, isArenaUnlocked, isSkinUnlocked } from '../src/game/loadout';
import { RETIRED_SKINS } from '../src/game/diceSkins';
import { resetWalletForTests } from '../src/game/currency';
import { resetPurchasesForTest } from '../src/game/purchases';
import { resetProgressForTests, setUnlockAll } from '../src/game/progress';
import { arenaRarity, dieRarity, RARITIES } from '../src/game/rarity';
import { SEASONS } from '../src/game/seasonPass';

/*
  David, 14 Dec 2026: "In the inventory tab there should be a sub-tab you
  can click at the top called Index and it shows you every item in the
  game, and the ones you don't own are grayed out."
*/
const root = join(__dirname, '..');
const DEC = Date.parse('2026-12-14T17:00:00Z');
const JUNE = Date.parse('2027-06-10T12:00:00Z');

function fresh(owned: string[] = [], bought: string[] = [], trophies = 0): void {
  resetProgressForTests({ trophies, best: trophies });
  resetWalletForTests({ coins: 0, owned });
  resetPurchasesForTest({ owned: bought });
}

suite('index · every item in the game, once', () => {
  test('every die and battlefield that is not a season still to come is listed exactly once', () => {
    fresh();
    const index = itemIndex(0, DEC);
    const dice = index.dice.map((e) => e.id);
    const arenas = index.arenas.map((e) => e.id);
    assertEqual(new Set(dice).size, dice.length, 'a die is listed twice');
    assertEqual(new Set(arenas).size, arenas.length, 'a battlefield is listed twice');
    for (const skin of INVENTORY_SKIN_ORDER) {
      // Not a season still to come: not even one that ran once before
      // (Fire & Ice), for a player who earned none of it.
      const expected = !hiddenFutureItem('dice', skin.id, DEC) && !isFutureSeasonItem('dice', skin.id, DEC) && !skin.retired;
      assertEqual(dice.includes(skin.id), expected, `${skin.id} dice`);
    }
    for (const id of ARENA_ORDER) {
      // Dino Valley's product is hidden: only whoever has it sees it.
      const expected = !hiddenFutureItem('arena', id, DEC) && !isFutureSeasonItem('arena', id, DEC) && id !== 'dino';
      assertEqual(arenas.includes(id), expected, `${id}`);
    }
    assert(index.dice.every((e) => e.kind === 'dice') && index.arenas.every((e) => e.kind === 'arena'), 'the two groups are mixed');
  });

  test('a season that has not started is not shown and not counted', () => {
    fresh();
    const sunMoon = SEASONS.find((s) => s.name === 'Sun & Moon')!;
    const index = itemIndex(0, DEC);
    for (const { item } of sunMoon.items) {
      assert(hiddenFutureItem(item.kind, item.id, DEC), `${item.id} is not a future item in December`);
      const list = item.kind === 'dice' ? index.dice : index.arenas;
      assert(!list.some((e) => e.id === item.id), `${item.id} is in the Index before its season`);
    }
    const inJune = itemIndex(0, JUNE);
    for (const { item } of sunMoon.items) {
      const list = item.kind === 'dice' ? inJune.dice : inJune.arenas;
      assert(list.some((e) => e.id === item.id), `${item.id} is missing from the Index in its own month`);
    }
    assertEqual(inJune.total - index.total > 0, true, 'the count did not grow when a season began');
    // Even admin mode, which can USE them, is not shown them early.
    setUnlockAll(true);
    const admin = itemIndex(0, DEC);
    for (const { item } of sunMoon.items) {
      const list = item.kind === 'dice' ? admin.dice : admin.arenas;
      assert(!list.some((e) => e.id === item.id), `admin mode shows ${item.id} before its season`);
    }
    fresh();
  });

  test('the count is right, and what is not owned is marked with where it comes from', () => {
    fresh(['zebra', 'arena:cove', 'amethyst'], ['neon'], 200);
    const index = itemIndex(200, DEC);
    const all = [...index.dice, ...index.arenas];
    assertEqual(index.total, all.length, 'the total is not the number listed');
    assertEqual(index.have, all.filter((e) => e.owned).length, 'the count of owned is wrong');
    for (const entry of index.dice) assertEqual(entry.owned, isSkinUnlocked(entry.id, 200), `${entry.id} dice owned`);
    for (const entry of index.arenas) assertEqual(entry.owned, isArenaUnlocked(entry.id as never, 200), `${entry.id} owned`);
    // Ivory, Gold, Mint by trophies; Zebra, Amethyst, Neon; Castle, Sunset Castle; Pirate Cove.
    assertEqual(index.have, 9, 'how many this player has');
    for (const entry of all) {
      assertEqual(entry.how === '', entry.owned, `${entry.id}: the "how to get it" line`);
    }
    const how = (kind: 'dice' | 'arena', id: string) => all.find((e) => e.kind === kind && e.id === id)!.how;
    assertEqual(how('dice', 'tiger'), COIN_ITEM_HOW, 'a coin die');
    assertEqual(how('arena', 'toybox'), "Mystery Boxes or Today's Six", 'a coin battlefield');
    assertEqual(how('dice', 'midnight'), '1,150 trophies', 'a ladder die');
    assertEqual(how('arena', 'moon'), '8,000 trophies', 'a ladder battlefield');
    assertEqual(how('dice', 'gingerbread'), 'Season 1 pass', 'a season die');
    assertEqual(how('arena', 'twinklemarket'), 'Season 1 pass', 'a season battlefield');
    assertEqual(how('dice', 'supporter'), 'Starter pack', 'the Supporter die');
    fresh();
    assertEqual(itemIndex(0, DEC).dice.find((e) => e.id === 'amethyst')!.how, 'Cup prize', 'the cup die');
    assertEqual(itemIndex(0, DEC).dice.find((e) => e.id === 'neon')!.how, '$0.99', 'a real-money die');
  });

  test('ordered by rarity, then by name, with the rarity rarity.ts gives', () => {
    fresh();
    const index = itemIndex(0, DEC);
    for (const list of [index.dice, index.arenas]) {
      for (let i = 1; i < list.length; i++) {
        const [a, b] = [list[i - 1], list[i]];
        const step = RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity);
        assert(step > 0 || (step === 0 && a.name.localeCompare(b.name) <= 0), `${b.name} is listed after ${a.name}`);
      }
    }
    for (const e of index.dice) assertEqual(e.rarity, dieRarity(e.id), `${e.id} dice rarity`);
    for (const e of index.arenas) assertEqual(e.rarity, arenaRarity(e.id), `${e.id} rarity`);
  });

  test('a retired die, and Dino Valley, are there only for whoever has them', () => {
    fresh();
    const plain = itemIndex(0, DEC);
    for (const skin of RETIRED_SKINS) assert(!plain.dice.some((e) => e.id === skin.id), `${skin.id} is held up as missing`);
    assert(!plain.arenas.some((e) => e.id === 'dino'), 'Dino Valley is held up as missing');
    setUnlockAll(true);
    const admin = itemIndex(0, DEC);
    for (const skin of RETIRED_SKINS) assert(admin.dice.some((e) => e.id === skin.id && e.owned), `admin mode cannot see ${skin.id}`);
    assertEqual(admin.have, admin.total, 'admin mode has something grayed out');
    fresh([], ['dino']);
    assert(itemIndex(0, DEC).arenas.some((e) => e.id === 'dino' && e.owned), 'a bought Dino Valley is missing');
    fresh();
  });
});

suite('index · the screen', () => {
  const inv = readFileSync(join(root, 'src/demo/InventoryScreen.tsx'), 'utf8');

  test('two sub-tabs, Mine and Index, and the choice is kept for the session', () => {
    assert(/accessibilityRole="tablist"/.test(inv) && /\{id === 'mine' \? 'Mine' : 'Index'\}/.test(inv), 'the sub-tabs are missing');
    assert(/let lastView: InventoryView = 'mine';/.test(inv), 'the cupboard is not what opens first');
    assert(/useState<InventoryView>\(lastView\)/.test(inv) && /lastView = next;/.test(inv), 'the choice is forgotten when the page is rebuilt');
    assert(/You have \{everything\.have\} of \{everything\.total\}/.test(inv), 'the Index has no count');
  });

  test('graying is cheap, the Index is only built when it is open, and every card has a tag', () => {
    assert(/const IndexCard = memo\(/.test(inv), 'the Index cards are redrawn with the screen');
    assert(/view === 'index' && !hidden \? itemIndex\(trophies, now\) : null/.test(inv), 'the Index is worked out while nobody can see it');
    assert(/pictureMissing: \{ opacity: [0-9.]+ \}/.test(inv), 'a grayed picture is not dimmed by opacity');
    assert(!/tintColor|filter:|grayscale|ColorMatrix|blurRadius/.test(inv), 'graying processes each picture');
    assert(/\{!entry\.owned && <Text style=\{styles\.howTag\}>\{entry\.how\}<\/Text>\}/.test(inv), 'a grayed card does not say where it comes from');
    assertEqual((inv.match(/<RarityTag /g) ?? []).length, 3, 'a card on this page has no rarity tag');
    // Still tappable: the same preview, which can never take coins from here.
    assert(/from: 'inventory' \}/.test(inv.slice(inv.indexOf('const IndexCard'))), 'an Index card opens nothing');
  });
});
