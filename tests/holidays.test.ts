import './storageMock';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { resetWalletForTests } from '../src/game/currency';
import { ROTATION_CUPS } from '../src/game/cupRotation';
import { dailySix, sixDay, todaysSix } from '../src/game/dailySix';
import { DICE_SKINS, DiceSkin } from '../src/game/diceSkins';
import {
  easterSunday,
  firstOut,
  HOLIDAYS,
  holidayDice,
  holidayHidden,
  holidayHow,
  HolidayId,
  holidayOnSale,
  holidayOpen,
  holidayShelves,
  holidayWindow,
  nextShelfChange,
  nextWindow,
  openHolidays,
  shelfHeading,
} from '../src/game/holidays';
import { hiddenFutureItem, inventoryDice, itemIndex, obtainableDiceCount } from '../src/game/inventoryRules';
import { actionLabel, isActionPressable, previewAction } from '../src/game/itemPreview';
import { coinShopItemIds, INVENTORY_SKIN_ORDER, skinUnlocked } from '../src/game/loadout';
import { BOXES, rollBox } from '../src/game/mysteryBox';
import { resolveItem } from '../src/game/prizes';
import { resetProgressForTests, setUnlockAll } from '../src/game/progress';
import { resetPurchasesForTest } from '../src/game/purchases';
import { COIN_ITEMS, coinDiceFrom, dieRoute, RATED_ITEMS, skinRarity } from '../src/game/rarity';
import { SEASONS } from '../src/game/seasonPass';

/*
  David, 14 Dec 2026: "Make some special event or holiday themed dice
  like new years or valentines day or any other stuff like that", and
  some items "unobtainable now". docs/holiday-items.md has the decisions.

  The game has no holiday dice of its own yet, so the mechanism is walked
  here with six made-up ones, one a holiday, handed in through the
  parameters every rule takes. Everything that reads the game's own
  dice (the last suites) starts covering a real holiday dice the moment
  one is given `event:` in diceSkins.ts.
*/
const root = join(__dirname, '..');
const code = (file: string) => readFileSync(join(root, file), 'utf8');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const utc = (iso: string) => Date.parse(iso);

/** New York's date by the machine's own time-zone tables: a second opinion on easternTime.ts. */
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric' });
function nyDate(ms: number): { y: number; m: number; d: number } {
  const parts = NY.formatToParts(ms);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

/** Easter Sundays, from the published tables. */
const EASTER: Record<number, [number, number]> = {
  // 2026 is here only so the walks can begin in December 2026.
  2026: [4, 5],
  2027: [3, 28],
  2028: [4, 16],
  2029: [4, 1],
  2030: [4, 21],
  2031: [4, 13],
  2032: [3, 28],
  2033: [4, 17],
  2034: [4, 9],
  2035: [3, 25],
};

/** The windows as the brief wrote them: [month, day] first and last, both inside. */
const FIXED: Record<Exclude<HolidayId, 'easter'>, [number, number, number, number]> = {
  newyear: [12, 26, 1, 5],
  valentine: [2, 1, 2, 14],
  stpatrick: [3, 8, 3, 17],
  july4: [6, 27, 7, 6],
  halloween: [10, 17, 10, 31],
};

/** Whether a New York date is inside a holiday's window, worked out the long way. */
function expectedOpen(id: HolidayId, date: { y: number; m: number; d: number }): boolean {
  const n = date.m * 100 + date.d;
  if (id === 'easter') {
    const [em, ed] = EASTER[date.y];
    const monday = Date.UTC(date.y, em - 1, ed + 1);
    const at = Date.UTC(date.y, date.m - 1, date.d);
    return at <= monday && at >= monday - 13 * DAY;
  }
  const [fm, fd, tm, td] = FIXED[id];
  const from = fm * 100 + fd;
  const to = tm * 100 + td;
  return from <= to ? n >= from && n <= to : n >= from || n <= to;
}

/** Six made-up holiday dice, one for each holiday. */
const fake = (id: HolidayId, extra: Partial<DiceSkin> = {}): DiceSkin => ({
  id: `test-${id}`,
  name: `Test ${id}`,
  body: '#888888',
  pattern: 'plain',
  price: 1200,
  event: id,
  ...extra,
});
const FAKES: DiceSkin[] = HOLIDAYS.map((h) => fake(h.id));
const FAKE_IDS = new Set(FAKES.map((s) => s.id));
/** The game's cupboard order with the six added, as the later agent's dice will be. */
const SKINS: DiceSkin[] = [...INVENTORY_SKIN_ORDER, ...FAKES];
/** What a box and Today's Six could hold if the six were in the game. */
const POOL = [...coinDiceFrom([...DICE_SKINS, ...FAKES]), ...COIN_ITEMS.filter((item) => item.kind === 'arena')];

function fresh(owned: string[] = []): void {
  resetProgressForTests({ trophies: 0, best: 0 });
  resetWalletForTests({ coins: 0, owned });
  resetPurchasesForTest({ owned: [] });
}

/** The same rolls every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

suite('holidays · Easter', () => {
  test('Easter Sunday is right for 2027 to 2035', () => {
    assertEqual(Object.keys(EASTER).filter((y) => Number(y) >= 2027).length, 9, 'nine years to check');
    for (const [year, [month, day]] of Object.entries(EASTER)) {
      const got = easterSunday(Number(year));
      assertEqual(`${got.year}-${got.month}-${got.day}`, `${year}-${month}-${day}`, `Easter ${year}`);
    }
  });

  test('the Easter window is the 14 days ending on Easter Monday', () => {
    for (const year of Object.keys(EASTER).map(Number)) {
      const w = holidayWindow('easter', year);
      const [m, d] = EASTER[year];
      const monday = new Date(Date.UTC(year, m - 1, d + 1));
      assertEqual(`${w.last.month}-${w.last.day}`, `${monday.getUTCMonth() + 1}-${monday.getUTCDate()}`, `${year} last day`);
      assertEqual(new Date(Date.UTC(w.last.year, w.last.month - 1, w.last.day)).getUTCDay(), 1, `${year} does not end on a Monday`);
      const days = Math.round((Date.UTC(w.last.year, w.last.month - 1, w.last.day) - Date.UTC(w.first.year, w.first.month - 1, w.first.day)) / DAY) + 1;
      assertEqual(days, 14, `${year} is not 14 days`);
    }
  });
});

suite('holidays · every window, to the instant', () => {
  // [holiday, the year it starts in, first instant inside, first instant after]
  const KNOWN: [HolidayId, number, string, string][] = [
    // Over the year end: 26 December to 5 January.
    ['newyear', 2026, '2026-12-26T05:00:00Z', '2027-01-06T05:00:00Z'],
    ['newyear', 2027, '2027-12-26T05:00:00Z', '2028-01-06T05:00:00Z'],
    ['valentine', 2027, '2027-02-01T05:00:00Z', '2027-02-15T05:00:00Z'],
    // The clocks go forward on 14 March 2027, inside the window: it opens
    // five hours behind UTC and closes four behind.
    ['stpatrick', 2027, '2027-03-08T05:00:00Z', '2027-03-18T04:00:00Z'],
    // Easter 2027 is 28 March: 16 March to Monday 29 March.
    ['easter', 2027, '2027-03-16T04:00:00Z', '2027-03-30T04:00:00Z'],
    // Easter 2028 is 16 April: 4 April to Monday 17 April.
    ['easter', 2028, '2028-04-04T04:00:00Z', '2028-04-18T04:00:00Z'],
    ['july4', 2027, '2027-06-27T04:00:00Z', '2027-07-07T04:00:00Z'],
    // The clocks go back at 2 AM on Sunday 1 November 2026: the midnight
    // that closes Halloween is still on summer time.
    ['halloween', 2026, '2026-10-17T04:00:00Z', '2026-11-01T04:00:00Z'],
    ['halloween', 2027, '2027-10-17T04:00:00Z', '2027-11-01T04:00:00Z'],
  ];

  test('each window opens at midnight in New York on its first day and closes at midnight after its last', () => {
    for (const [id, year, opens, closes] of KNOWN) {
      const w = holidayWindow(id, year);
      assertEqual(new Date(w.opens).toISOString(), new Date(utc(opens)).toISOString(), `${id} ${year} opens`);
      assertEqual(new Date(w.closes).toISOString(), new Date(utc(closes)).toISOString(), `${id} ${year} closes`);
      assert(!holidayOpen(id, w.opens - 1), `${id} ${year} is open a millisecond early`);
      assert(holidayOpen(id, w.opens), `${id} ${year} is not open at its first instant`);
      assert(holidayOpen(id, w.closes - 1), `${id} ${year} is shut on its last millisecond`);
      assert(!holidayOpen(id, w.closes), `${id} ${year} is open after its last day`);
    }
  });

  test("New Year's is one window over the year end, not two halves", () => {
    for (const at of ['2026-12-26T05:00:00Z', '2026-12-31T23:59:59Z', '2027-01-01T04:59:59Z', '2027-01-01T05:00:00Z', '2027-01-06T04:59:59Z']) {
      assert(holidayOpen('newyear', utc(at)), `New Year's is shut at ${at}`);
    }
    for (const at of ['2026-12-26T04:59:59Z', '2027-01-06T05:00:00Z', '2027-06-01T12:00:00Z', '2027-12-25T12:00:00Z']) {
      assert(!holidayOpen('newyear', utc(at)), `New Year's is open at ${at}`);
    }
    // Asked in January, the window still open is the one that began last year.
    const w = holidayWindow('newyear', 2026);
    assertEqual(`${w.first.year}-${w.first.month}-${w.first.day}`, '2026-12-26', 'first day');
    assertEqual(`${w.last.year}-${w.last.month}-${w.last.day}`, '2027-1-5', 'last day');
  });

  test('every hour from December 2026 to January 2036 agrees with the calendar', () => {
    // The machine's own New York calendar says which day each hour is on;
    // the brief's table says whether that day is inside a window.
    let wrong = '';
    let openHours = 0;
    for (let at = utc('2026-12-01T00:30:00Z'); at < utc('2036-01-01T00:00:00Z') && !wrong; at += HOUR) {
      const date = nyDate(at);
      for (const h of HOLIDAYS) {
        const want = expectedOpen(h.id, date);
        if (want) openHours++;
        if (holidayOpen(h.id, at) !== want) wrong = `${h.id} at ${new Date(at).toISOString()} (New York ${date.y}-${date.m}-${date.d})`;
      }
    }
    assertEqual(wrong, '', 'a holiday is open or shut on the wrong day');
    assert(openHours > 9 * 70 * 24, 'the walk barely met a holiday');
  });

  test('the days the clocks change are whole days of their windows', () => {
    // 14 March 2027, 12 March 2028 (forward), both inside St. Patrick's.
    for (const day of ['2027-03-14', '2028-03-12']) {
      assert(holidayOpen('stpatrick', utc(`${day}T05:00:00Z`)), `${day} midnight`);
      assert(holidayOpen('stpatrick', utc(`${day}T06:59:59Z`)), `${day} just before the change`);
      assert(holidayOpen('stpatrick', utc(`${day}T07:00:00Z`)), `${day} just after the change`);
    }
    // 31 October 2026, the last day of Halloween, the night before the clocks go back.
    assert(holidayOpen('halloween', utc('2026-11-01T03:59:59Z')), 'Halloween ends before midnight in New York');
    assert(!holidayOpen('halloween', utc('2026-11-01T04:00:00Z')), 'Halloween runs into November');
  });

  test('the next window is always later, and within about a year', () => {
    for (const h of HOLIDAYS) {
      for (let at = utc('2026-12-14T17:00:00Z'); at < utc('2029-01-01T00:00:00Z'); at += 9 * DAY) {
        const next = nextWindow(h.id, at);
        assert(next.opens > at, `${h.id}: the next window is not after now`);
        assert(next.opens - at < 380 * DAY, `${h.id}: more than a year to wait`);
        assert(!holidayOpen(h.id, next.opens - 1) || holidayOpen(h.id, at), `${h.id}: a window was skipped`);
      }
    }
  });

  test('the shelf changes exactly when a window opens or closes', () => {
    let at = utc('2026-12-14T17:00:00Z');
    for (let i = 0; i < 40; i++) {
      const next = nextShelfChange(at);
      assert(next > at, 'the next change is not in the future');
      const before = openHolidays(next - 1).map((h) => h.id).join();
      assertEqual(openHolidays(at).map((h) => h.id).join(), before, 'something changed before the next change');
      assert(openHolidays(next).map((h) => h.id).join() !== before, 'nothing changed at the next change');
      at = next;
    }
  });
});

suite('holidays · hidden until the first window, listed for ever after', () => {
  const DEC14 = utc('2026-12-14T17:00:00Z');

  test('an item first comes out at the first window after it shipped', () => {
    const out = (id: HolidayId, extra?: Partial<DiceSkin>) => new Date(firstOut(fake(id, extra))).toISOString();
    assertEqual(out('newyear'), '2026-12-26T05:00:00.000Z', "New Year's");
    assertEqual(out('valentine'), '2027-02-01T05:00:00.000Z', "Valentine's Day");
    assertEqual(out('stpatrick'), '2027-03-08T05:00:00.000Z', "St. Patrick's Day");
    assertEqual(out('easter'), '2027-03-16T04:00:00.000Z', 'Easter');
    assertEqual(out('july4'), '2027-06-27T04:00:00.000Z', 'Fourth of July');
    // Shipped in December 2026: October 2026's Halloween does not count.
    assertEqual(out('halloween'), '2027-10-17T04:00:00.000Z', 'Halloween');
    // One added in a later year waits for the next window after ITS day.
    assertEqual(out('valentine', { eventSince: '2027-02-15' }), '2028-02-01T05:00:00.000Z', 'shipped the day after');
    // Shipped half way through its holiday: out that day, not a year on.
    assertEqual(out('valentine', { eventSince: '2027-02-05' }), '2027-02-05T05:00:00.000Z', 'shipped mid-window');
  });

  test('before its first window it is in no list and no count, owned or not, admin or not', () => {
    for (const owned of [[], FAKES.map((s) => s.id)]) {
      for (const admin of [false, true]) {
        fresh(owned);
        setUnlockAll(admin);
        const who = `${owned.length ? 'owned' : 'not owned'}${admin ? ', admin' : ''}`;
        const index = itemIndex(0, DEC14, SKINS);
        assert(!index.dice.some((e) => FAKE_IDS.has(e.id)), `in the Index (${who})`);
        assertEqual(index.total, itemIndex(0, DEC14).total, `counted in the Index (${who})`);
        assertEqual(obtainableDiceCount(DEC14, 0, SKINS), obtainableDiceCount(DEC14, 0), `counted in the "of N" (${who})`);
        assert(!inventoryDice(0, DEC14, SKINS).some((s) => FAKE_IDS.has(s.id)), `in the cupboard (${who})`);
        assertEqual(holidayShelves(DEC14, SKINS).length, 0, `on a shelf (${who})`);
        for (const skin of FAKES) {
          assert(holidayHidden(skin, DEC14), `${skin.id} is not hidden`);
          assert(!holidayOnSale(skin, DEC14), `${skin.id} is for sale`);
        }
      }
    }
    setUnlockAll(false);
  });

  test('a year, day by day: hidden, then listed for good; for sale only inside the window', () => {
    fresh();
    const seen = new Set<string>();
    let saleDays = 0;
    for (let at = utc('2026-12-14T17:00:00Z'); at < utc('2028-02-20T00:00:00Z'); at += DAY) {
      const date = nyDate(at);
      const index = itemIndex(0, at, SKINS);
      const listed = new Set(index.dice.map((e) => e.id));
      const shelved = new Set(holidayShelves(at, SKINS).flatMap((s) => s.items.map((i) => i.id)));
      for (const skin of FAKES) {
        const out = at >= firstOut(skin);
        const open = expectedOpen(skin.event!, date);
        const when = `${skin.id} on ${date.y}-${date.m}-${date.d}`;
        assertEqual(listed.has(skin.id), out, `${when}: in the Index`);
        assertEqual(holidayHidden(skin, at), !out, `${when}: hidden`);
        assertEqual(holidayOnSale(skin, at), out && open, `${when}: for sale`);
        assertEqual(shelved.has(skin.id), out && open, `${when}: on the shelf`);
        if (out && open) saleDays++;
        if (out) seen.add(skin.id);
        // Once out, never hidden again.
        if (seen.has(skin.id)) assert(listed.has(skin.id), `${when}: left the Index after being in it`);
        const entry = index.dice.find((e) => e.id === skin.id);
        if (entry) {
          assert(!entry.owned, `${when}: owned by somebody who bought nothing`);
          assert(open ? /^In the Shop /.test(entry.how) : /^Back for /.test(entry.how), `${when}: its card says "${entry.how}"`);
        }
      }
      const outNow = FAKES.filter((s) => at >= firstOut(s)).length;
      assertEqual(index.dice.length, itemIndex(0, at).dice.length + outNow, `${date.y}-${date.m}-${date.d}: the Index count`);
      assertEqual(obtainableDiceCount(at, 0, SKINS), obtainableDiceCount(at, 0) + outNow, `${date.y}-${date.m}-${date.d}: the "of N"`);
    }
    assertEqual(seen.size, FAKES.length, 'not every holiday came round');
    // 11 + 14 + 10 + 14 + 10 + 15 days in 2027, and the start of 2028's.
    assert(saleDays >= 74, `only ${saleDays} days of sale in fourteen months`);
  });

  test('the game\'s own "is it hidden" answers for a real holiday dice by id', () => {
    for (const skin of holidayDice()) {
      const before = firstOut(skin) - 1;
      assert(hiddenFutureItem('dice', skin.id, before), `${skin.id} is shown before its first window`);
      assert(!hiddenFutureItem('dice', skin.id, firstOut(skin)), `${skin.id} is hidden once its window has opened`);
    }
    // And no ordinary dice is caught by it.
    assert(!DICE_SKINS.some((s) => s.event === undefined && holidayHidden(s, DEC14)), 'an ordinary dice is hidden as a holiday item');
  });
});

suite('holidays · never in a box, never in the six', () => {
  test('a holiday item has a price and a rarity, and is not a coin item', () => {
    for (const skin of FAKES) {
      assertEqual(dieRoute(skin), 'event', `${skin.id} route`);
      assertEqual(skinRarity(skin), 'rare', `${skin.id} is rated by its price like any dice`);
      assert(!POOL.some((item) => item.id === skin.id), `${skin.id} is in the coin items`);
    }
    // The pool with them in is the game's pool: adding holiday dice adds nothing to it.
    assertEqual(POOL.map((i) => i.key).join(), COIN_ITEMS.map((i) => i.key).join(), 'the pool changed');
  });

  test('a year of Today\'s Six never offers one', () => {
    const start = sixDay(utc('2026-12-14T17:00:00Z'));
    for (let day = start; day < start + 400; day++) {
      const six = dailySix(day, POOL);
      assertEqual(six.length, 6, 'not six');
      assert(!six.some((item) => FAKE_IDS.has(item.id)), `day ${day}: a holiday item is one of the six`);
      // The same six the game draws: the parameter changes nothing.
      assertEqual(six.map((i) => i.key).join(), dailySix(day).map((i) => i.key).join(), `day ${day}: a different six`);
    }
  });

  test('a year of boxes never holds one, in season or out, whatever is owned', () => {
    const rng = seeded(20261214);
    const start = utc('2026-12-14T17:00:00Z');
    for (let day = 0; day < 400; day++) {
      const at = start + day * DAY;
      // Owning nothing, and owning every coin item (when a row pays coins instead).
      for (const cupboard of [{ owned: [] }, { owned: COIN_ITEMS.map((i) => i.key) }]) {
        for (const box of BOXES) {
          for (let n = 0; n < 12; n++) {
            const prize = rollBox(box, cupboard, rng, POOL);
            assert(prize.kind === 'coins' || !FAKE_IDS.has(prize.id), `${box.name} held a holiday item on day ${day} (${new Date(at).toISOString()})`);
          }
        }
      }
    }
  });

  test('the game itself draws from the coin items and nothing else', () => {
    const six = code('src/game/dailySix.ts');
    const box = code('src/game/mysteryBox.ts');
    const rarity = code('src/game/rarity.ts');
    assert(/dailySix\(day: number, pool: readonly CoinItem\[\] = COIN_ITEMS\)/.test(six), "Today's Six does not default to the coin items");
    assert(/pool: readonly CoinItem\[\] = COIN_ITEMS,\n\): BoxPrize/.test(box), 'a box does not default to the coin items');
    assert(/\.\.\.coinDiceFrom\(DICE_SKINS\)/.test(rarity), 'the coin items are not built by the filter that leaves holiday dice out');
    assert(/if \(skin\.event !== undefined\) return 'event';\n\s*if \(skin\.price !== undefined\) return 'coins';/.test(rarity), 'a holiday item is asked for its price first');
  });
});

suite('holidays · bought in its window, kept for ever', () => {
  const FEB3 = utc('2027-02-03T17:00:00Z');
  const JUNE = utc('2027-06-01T17:00:00Z');
  const heart = fake('valentine');

  test('the shelf names the holiday and says when it ends', () => {
    const shelves = holidayShelves(FEB3, SKINS);
    assertEqual(shelves.length, 1, 'one holiday is on in early February');
    assertEqual(shelves[0].heading, "Valentine's Day: here until February 14", 'heading');
    // The made-up one, beside any Valentine's dice the game has by now.
    const mine = shelves[0].items.find((i) => i.id === 'test-valentine');
    assert(mine !== undefined, 'its dice are not on it');
    assertEqual(mine!.price, 1200, 'at its own price');
    for (const item of shelves[0].items) {
      assertEqual(SKINS.find((s) => s.id === item.id)?.event, 'valentine', `${item.id} is on the wrong holiday's shelf`);
    }
    const prices = shelves[0].items.map((i) => i.price);
    assertEqual(prices.join(), [...prices].sort((a, b) => a - b).join(), 'not cheapest first');
    assertEqual(shelfHeading('valentine', utc('2027-02-14T17:00:00Z')), "Valentine's Day: last day today", 'the last day');
    assertEqual(shelfHeading('newyear', utc('2026-12-28T17:00:00Z')), "New Year's: here until January 5", "New Year's");
    assertEqual(shelfHeading('valentine', JUNE), '', 'no heading out of season');
  });

  test('two holidays at once are two parts of one shelf', () => {
    // 16 March 2027: St. Patrick's Day (to the 17th) and Easter (from the 16th).
    const shelves = holidayShelves(utc('2027-03-16T17:00:00Z'), SKINS);
    assertEqual(shelves.map((s) => s.holiday.id).join(), 'stpatrick,easter', 'both are on');
  });

  test('no shelf with no holiday on, and none for a holiday with no dice', () => {
    assertEqual(holidayShelves(JUNE, SKINS).length, 0, 'a shelf in June');
    assertEqual(holidayShelves(FEB3, DICE_SKINS.filter((s) => s.event === undefined)).length, 0, 'an empty shelf');
    assertEqual(holidayShelves(FEB3, [fake('halloween')]).length, 0, "a Halloween dice in February");
  });

  test('the button buys it only from the Shop inside its window', () => {
    const state = (now: number, fromShop: boolean, coins = 5000) =>
      previewAction({
        trophies: 0,
        coins,
        owned: false,
        unlocked: false,
        equipped: false,
        price: heart.price,
        event: holidayHow(heart, now),
        // Never one of the six, so the six's own answer is always no.
        canBuy: false,
        eventOnSale: fromShop && holidayOnSale(heart, now),
      });
    assertEqual(state(FEB3, true).kind, 'buy', 'in the Shop, in February');
    assertEqual(state(FEB3, true, 100).kind, 'unaffordable', 'short of coins');
    const fromIndex = state(FEB3, false);
    assertEqual(fromIndex.kind, 'event', 'from the Index it is not sold');
    assertEqual(actionLabel(fromIndex), 'In the Shop until February 14', 'and says where it is');
    const gone = state(JUNE, true);
    assertEqual(gone.kind, 'event', 'out of season it is not sold');
    assertEqual(actionLabel(gone), "Back for Valentine's Day", 'and says when it is back');
    assert(!isActionPressable(gone) && !isActionPressable(fromIndex), 'a dead button can be pressed');
    assertEqual(actionLabel(state(utc('2027-02-14T17:00:00Z'), false)), 'In the Shop today only', 'the last day');
  });

  test('the game asks the holiday before it takes coins', () => {
    const screen = code('src/demo/DiceDemoScreen.tsx');
    assert(/eventOnSale: preview\.from === 'store' && holidayOnSale\(skin\),/.test(screen), 'the preview does not ask whether the holiday is on');
    assertEqual((screen.match(/eventOnSale:/g) ?? []).length, 1, 'something else can be sold as a holiday item');
    // A coin item with no holiday is not sold by it: the six's rule still stands.
    assertEqual(
      previewAction({ trophies: 0, coins: 9999, owned: false, unlocked: false, equipped: false, price: 500, canBuy: false }).kind,
      'in-store',
      'a coin item is sold on a day it is not one of the six',
    );
    assert(/event: skin\.event !== undefined \? holidayHow\(skin\) : undefined/.test(screen), 'the preview does not say when it is back');
  });

  test('once bought it is owned like a coin dice, all year, and nothing new is saved', () => {
    fresh([heart.id]);
    for (const at of [FEB3, JUNE, utc('2031-08-01T12:00:00Z')]) {
      assert(skinUnlocked(heart, 0), 'not owned');
      const entry = itemIndex(0, at, SKINS).dice.find((e) => e.id === heart.id)!;
      assert(entry.owned && entry.how === '', 'the Index does not show it as owned');
      assert(inventoryDice(0, at, SKINS).some((s) => s.id === heart.id), 'not in the cupboard');
    }
    assertEqual(previewAction({ trophies: 0, coins: 0, owned: true, unlocked: true, equipped: false, price: 1200, event: 'x', canBuy: false }).kind, 'equip', 'an owned one cannot be used');
    // The wallet's own list of owned ids, and nothing else: no new store.
    const rules = code('src/game/holidays.ts');
    assert(!/storage|AsyncStorage|persist|getWallet|from '\.\/currency'/.test(rules), 'holidays.ts saves or reads something');
    assert(!/Date\.now\(\)(?!\))/.test(rules.replace(/now: number = Date\.now\(\)/g, '')), 'holidays.ts reads the clock somewhere other than a default');
  });

  test('admin mode opens it for use, as it does a coin dice, and nobody else has it', () => {
    fresh();
    assert(!skinUnlocked(heart, 99999), 'trophies opened a holiday dice');
    setUnlockAll(true);
    assert(skinUnlocked(heart, 0), 'admin mode does not open it');
    setUnlockAll(false);
    assert(!skinUnlocked(heart, 0), 'it stayed open after admin mode');
  });
});

suite('holidays · the Shop page', () => {
  test('the limited time shelf is below the boxes and above the six, and real money is still last', () => {
    const page = code('src/demo/StoreScreen.tsx');
    const at = (needle: string) => {
      const i = page.indexOf(needle);
      assert(i >= 0, `the Shop has no ${needle}`);
      return i;
    };
    const order = [at('<DailyChestCard'), at('<BoxShelf'), at('<HolidayShelf'), at("TODAY'S SIX"), at('<TodaysSix'), at('WITH REAL MONEY'), at('<QuietShelf')];
    for (let i = 1; i < order.length; i++) assert(order[i] > order[i - 1], 'the Shop is out of order');
    // Nothing is drawn after the money shelf.
    const after = page.slice(at('<QuietShelf'), page.indexOf('</ScrollView>'));
    assert(!/Shelf\b[^>]*\/>[\s\S]*<(HolidayShelf|TodaysSix|BoxShelf)/.test(after), 'a shelf sits below the real-money shelf');
    assertEqual(page.split('<HolidayShelf').length - 1, 1, 'the shelf is drawn more than once');
  });

  test('the shelf uses the six\'s own cards and draws nothing with no holiday on', () => {
    const shelf = code('src/demo/MysteryBoxes.tsx');
    const body = shelf.slice(shelf.indexOf('export const HolidayShelf'), shelf.indexOf('/* ── The three boxes'));
    assert(body.includes('<SixCard'), "the shelf has cards of its own");
    assert(/if \(shelves\.length === 0\) return null;/.test(body), 'the shelf draws its title with nothing under it');
    assert(body.includes('holidayShelves(Date.now())'), 'the shelf does not ask the rules');
    assert(!/StyleSheet\.create/.test(body), 'the shelf restyles the Shop');
  });
});

suite('holidays · the words', () => {
  test('nothing a player reads says "die", names a year, or is spelled the British way', () => {
    const said: string[] = ['LIMITED TIME', 'Back next year.'];
    for (const h of HOLIDAYS) said.push(h.name, h.back);
    for (let at = utc('2026-12-14T17:00:00Z'); at < utc('2028-01-10T00:00:00Z'); at += DAY) {
      for (const h of HOLIDAYS) said.push(shelfHeading(h.id, at));
      for (const skin of FAKES) said.push(holidayHow(skin, at));
    }
    for (const line of new Set(said)) {
      assert(!/\bdie\b/i.test(line), `"${line}" says die`);
      assert(!/\b(19|20)\d\d\b/.test(line), `"${line}" names a year`);
      assert(!/colour|favourite|grey|centre|theatre|jewell|honour|neighbour/i.test(line), `"${line}" is not American spelling`);
      assert(/^[\x20-\x7e]*$/.test(line), `"${line}" has something other than plain letters in it`);
    }
    assert(said.includes("Back for Valentine's Day") && said.includes('Back for the Fourth of July'), 'the back lines are missing');
    // Every quoted sentence in the rules and the shelf, too.
    const quoted = [code('src/game/holidays.ts'), code('src/demo/MysteryBoxes.tsx').split('export const HolidayShelf')[1].split('/* ── The three boxes')[0]]
      .join('\n')
      .split('\n')
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
      .flatMap((line) => [...line.matchAll(/['"`]([^'"`]*\s[^'"`]*)['"`]/g)].map((m) => m[1]));
    for (const line of quoted) assert(!/\bdie\b/i.test(line), `"${line}" says die`);
  });
});

suite('holidays · the game\'s own holiday dice', () => {
  const REAL = holidayDice();

  test('each has a price, a holiday in the table and no other way of being got', () => {
    note(`holiday dice in the game: ${REAL.length}${REAL.length ? ` (${REAL.map((s) => s.id).join(', ')})` : ''}`);
    for (const skin of REAL) {
      assert(HOLIDAYS.some((h) => h.id === skin.event), `${skin.id}: no such holiday`);
      assert(skin.price !== undefined && skin.price > 0, `${skin.id} has no price`);
      assert(!skin.pass && !skin.prize && !skin.paid && !skin.retired && (skin.unlock === undefined || skin.unlock === null), `${skin.id} has a second route`);
      if (skin.eventSince !== undefined) assert(/^\d{4}-\d{2}-\d{2}$/.test(skin.eventSince), `${skin.id}: eventSince is not a date`);
      assert(!/\bdie\b/i.test(skin.name), `${skin.id} is named "${skin.name}"`);
    }
    for (const h of HOLIDAYS) assert(/^\d{4}-\d{2}-\d{2}$/.test(h.since), `${h.id}: since is not a date`);
  });

  test('none is a coin item or a season item, and each is a cup prize only for its own holiday cup', () => {
    for (const skin of REAL) {
      assert(!COIN_ITEMS.some((item) => item.id === skin.id), `${skin.id} can come out of a box`);
      assertEqual(RATED_ITEMS.find((i) => i.kind === 'dice' && i.id === skin.id)?.route, 'event', `${skin.id} route`);
      assert(!SEASONS.some((s) => s.items.some(({ item }) => item.kind === 'dice' && item.id === skin.id)), `${skin.id} is on a season pass`);
      assert(!ROTATION_CUPS.some((cup) => cup.prize.item?.kind === 'dice' && cup.prize.item.id === skin.id), `${skin.id} is a weekly cup's prize`);
      // And a board cup that named one would pay coins and trophies only,
      // on any day of the year, its own holiday included.
      const inside = holidayWindow(skin.event!, 2027).opens + 5 * DAY;
      for (const at of [utc('2026-12-15T17:00:00Z'), inside, inside + 120 * DAY]) {
        assertEqual(resolveItem({ kind: 'dice', id: skin.id }, undefined, at), null, `${skin.id} can be a prize with no cup`);
        assertEqual(resolveItem({ kind: 'dice', id: skin.id }, 'some-board-cup', at), null, `${skin.id} can be a board cup's prize`);
      }
      assertEqual(resolveItem({ kind: 'dice', id: skin.id }), null, `${skin.id} can be a cup prize today`);
      // Since 15 Dec 2026 its own holiday's cup is the one exception, in
      // its window (tests/holidayCups.test.ts walks every day of it).
      assertEqual(resolveItem({ kind: 'dice', id: skin.id }, `holiday-${skin.event}-2027`, inside)?.id, skin.id, `${skin.id} is not its own cup's prize`);
      assertEqual(resolveItem({ kind: 'dice', id: skin.id }, `holiday-${skin.event}-2027`, inside + 120 * DAY), null, `${skin.id} is a prize out of season`);
    }
    // No coin item is a holiday item, whichever way round it is asked.
    assert(!COIN_ITEMS.some((item) => item.kind === 'dice' && DICE_SKINS.find((s) => s.id === item.id)?.event !== undefined), 'a coin item is a holiday item');
    assertEqual(resolveItem({ kind: 'dice', id: 'amethyst' })?.id, 'amethyst', 'the cup dice stopped being a prize');
  });

  test('a year of the real six and the real boxes holds none of them', () => {
    const ids = new Set(REAL.map((s) => s.id));
    const rng = seeded(7);
    for (let day = 0; day < 400; day++) {
      const at = utc('2026-12-14T17:00:00Z') + day * DAY;
      assert(!todaysSix(at).some((item) => ids.has(item.id)), `a holiday item is one of the six on day ${day}`);
      for (const box of BOXES) {
        for (let n = 0; n < 6; n++) {
          const prize = rollBox(box, { owned: [] }, rng);
          assert(prize.kind === 'coins' || !ids.has(prize.id), `${box.name} held a holiday item`);
        }
      }
    }
  });

  test('each is hidden before its first window, listed after, and a reset takes it like a coin dice', () => {
    fresh();
    for (const skin of REAL) {
      const out = firstOut(skin);
      assert(!itemIndex(0, out - 1).dice.some((e) => e.id === skin.id), `${skin.id} is in the Index before its first window`);
      assert(itemIndex(0, out).dice.some((e) => e.id === skin.id), `${skin.id} is not in the Index at its first window`);
      assert(itemIndex(0, out + 200 * DAY).dice.some((e) => e.id === skin.id), `${skin.id} left the Index out of season`);
      assert(holidayShelves(out).some((s) => s.items.some((i) => i.id === skin.id)), `${skin.id} is not on the shelf at its first window`);
      assert(coinShopItemIds().includes(skin.id), `${skin.id} is not one of the things bought with coins`);
    }
  });
});
