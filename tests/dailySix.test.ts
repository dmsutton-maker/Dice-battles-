import './storageMock';
import { assert, assertEqual, note, suite, test } from './harness';
import { dailySix, inTodaysSix, nextSixChange, SIX, SIX_WEIGHTS, sixDay, todaysSix } from '../src/game/dailySix';
import { chestDay } from '../src/game/dailyChest';
import { COIN_ITEMS, RARITIES } from '../src/game/rarity';

/*
  David, 14 Dec 2026: "There should also be 6 random dice/arenas
  available in the shop every day ... The more rare items should
  obviously appear less often."
*/
const DAYS = 2000;
const START = sixDay(Date.parse('2026-12-14T17:00:00Z'));

suite("today's six · the draw", () => {
  test('the same day gives the same six, every time', () => {
    for (const day of [START, START + 1, START + 37, START + 1234]) {
      assertEqual(
        dailySix(day).map((i) => i.key).join(','),
        dailySix(day).map((i) => i.key).join(','),
        `day ${day} changed between two looks`,
      );
    }
  });

  test('six different coin items, at least one die and one battlefield, cheapest first', () => {
    for (let d = 0; d < DAYS; d++) {
      const six = dailySix(START + d);
      assertEqual(six.length, SIX, `day ${d} has ${six.length}`);
      assertEqual(new Set(six.map((i) => i.key)).size, SIX, `day ${d} repeats an item`);
      assert(six.every((i) => COIN_ITEMS.includes(i)), `day ${d} offers something coins cannot buy`);
      assert(six.some((i) => i.kind === 'dice'), `day ${d} has no die`);
      assert(six.some((i) => i.kind === 'arena'), `day ${d} has no battlefield`);
      for (let i = 1; i < six.length; i++) assert(six[i].price >= six[i - 1].price, `day ${d} is not cheapest first`);
    }
  });

  test('never the exact same six two days running, in 2,000 days', () => {
    let previous = dailySix(START - 1).map((i) => i.key).join(',');
    const seen = new Set<string>();
    for (let d = 0; d < DAYS; d++) {
      const now = dailySix(START + d).map((i) => i.key).join(',');
      assert(now !== previous, `day ${d} is the day before again`);
      seen.add(now);
      previous = now;
    }
    assert(seen.size > DAYS * 0.95, `only ${seen.size} different sixes in ${DAYS} days`);
  });

  test('rarer items appear less often, and everything appears', () => {
    const times = new Map<string, number>(COIN_ITEMS.map((i) => [i.key, 0]));
    for (let d = 0; d < DAYS; d++) for (const item of dailySix(START + d)) times.set(item.key, times.get(item.key)! + 1);
    for (const kind of ['dice', 'arena'] as const) {
      // Dice and battlefields apart: a day must have a battlefield, so
      // battlefields as a whole are there a little more than their weight.
      const average = RARITIES.map((r) => {
        const items = COIN_ITEMS.filter((i) => i.rarity === r && i.kind === kind);
        return items.reduce((sum, i) => sum + times.get(i.key)!, 0) / items.length;
      });
      note(`today's six, ${kind}: days out of ${DAYS} an item of each rarity is there: ${average.map((n) => n.toFixed(0)).join(', ')}`);
      for (let i = 1; i < average.length; i++) {
        assert(
          average[i] < average[i - 1] * 0.75,
          `${kind}: ${RARITIES[i]} items appear ${average[i].toFixed(0)} days, ${RARITIES[i - 1]} ${average[i - 1].toFixed(0)}`,
        );
      }
    }
    for (const item of COIN_ITEMS) assert(times.get(item.key)! > 0, `${item.key} was never offered in ${DAYS} days`);
    assert(SIX_WEIGHTS.common > SIX_WEIGHTS.rare && SIX_WEIGHTS.rare > SIX_WEIGHTS.epic && SIX_WEIGHTS.epic > SIX_WEIGHTS.legendary, 'the weights do not fall');
  });
});

suite("today's six · the clock", () => {
  test('it turns at midnight in New York, with the free chest, summer and winter', () => {
    // Winter: midnight in New York is 05:00 UTC.
    const before = Date.parse('2026-12-15T04:59:00Z');
    const after = Date.parse('2026-12-15T05:00:30Z');
    assertEqual(sixDay(after), sixDay(before) + 1, 'the day did not turn at midnight EST');
    assertEqual(sixDay(before), chestDay(before), 'the six and the chest keep different days');
    assertEqual(nextSixChange(before), Date.parse('2026-12-15T05:00:00Z'), 'the countdown aims at the wrong instant');
    // Summer: 04:00 UTC.
    assertEqual(
      sixDay(Date.parse('2027-07-02T04:00:30Z')),
      sixDay(Date.parse('2027-07-02T03:59:00Z')) + 1,
      'the day did not turn at midnight EDT',
    );
    assertEqual(todaysSix(before).map((i) => i.key).join(','), dailySix(sixDay(before)).map((i) => i.key).join(','), 'today is not today');
  });

  test('an item can be bought directly only on a day it is one of the six', () => {
    const now = Date.parse('2026-12-14T17:00:00Z');
    const six = todaysSix(now);
    for (const item of six) assert(inTodaysSix(item.key, now), `${item.key} is on the shelf and cannot be bought`);
    const absent = COIN_ITEMS.find((i) => !six.includes(i))!;
    assert(!inTodaysSix(absent.key, now), `${absent.key} is not on the shelf today and can be bought`);
    assert(!inTodaysSix('amethyst', now) && !inTodaysSix('gold', now), 'something coins cannot buy is on the shelf');
  });
});
