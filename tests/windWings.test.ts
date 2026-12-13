import './storageMock';
import { assert, assertEqual, suite, test } from './harness';
import { DICE_SKINS, LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { arenaBlurb, BLURB_MAX, dieBlurb } from '../src/game/itemBlurbs';
import { hiddenFutureItem } from '../src/game/inventoryRules';
import { passInfo, passTag, seasonAt, seasonEndsAt, SEASONS } from '../src/game/seasonPass';

/*
  Season 5 of the pass, "Wind & Wings", April 2027 (built 13 Dec 2026
  from docs/seasons-3-to-8.md): Kite Hill, the Kite dice, the Butterfly
  dice and the Butterfly House. Each item has a test file of its own
  (kitehill, butterflyhouse, diceKite, diceButterfly); this one holds
  what makes the four of them a season, the way shieldScale.test.ts
  does for Season 4.
*/

const at = (iso: string) => Date.parse(iso);
const DEC = at('2026-12-15T12:00:00Z');
const JAN = at('2027-01-15T12:00:00Z');
const FEB = at('2027-02-15T12:00:00Z');
const MAR = at('2027-03-15T12:00:00Z');
const APR = at('2027-04-15T12:00:00Z');
const MAY = at('2027-05-15T12:00:00Z');

suite('wind & wings · the season', () => {
  test('Season 5 is April 2027, with its four things on the usual levels', () => {
    const s = SEASONS.find((x) => x.number === 5);
    assert(s !== undefined, 'there is no Season 5');
    assertEqual(s!.name, 'Wind & Wings', 'its name');
    assertEqual(s!.id, 'season-5', 'its id');
    assertEqual(s!.month, '2027-04', 'its month');
    assertEqual(s!.months ?? 1, 1, 'one month long');
    assertEqual(s!.earnedFrom, undefined, 'nobody could have earned it before April');
    const on = (level: number) => s!.items.find((i) => i.level === level)!;
    assertEqual(s!.items.length, 4, 'four items');
    assertEqual(`${on(6).item.kind}:${on(6).item.id}:${on(6).track}`, 'arena:kitehill:gold', 'level 6');
    assertEqual(`${on(12).item.kind}:${on(12).item.id}:${on(12).track}`, 'dice:kite:gold', 'level 12');
    assertEqual(`${on(20).item.kind}:${on(20).item.id}:${on(20).track}`, 'dice:butterfly:free', 'level 20');
    assertEqual(`${on(30).item.kind}:${on(30).item.id}:${on(30).track}`, 'arena:butterflyhouse:gold', 'level 30');
  });

  test('it runs from midnight on 1 April to midnight on 1 May, New York time', () => {
    // The clocks went forward on 14 March, so both ends are summer time
    // in New York: midnight is 04:00 UTC on 1 April and on 1 May.
    assertEqual(seasonAt(at('2027-04-01T03:59:59Z')).name, 'Shield & Scale', 'the last second of March');
    assertEqual(seasonAt(at('2027-04-01T04:00:00Z')).name, 'Wind & Wings', 'the first of April');
    assertEqual(seasonAt(APR).id, 'season-5', 'mid-April');
    assertEqual(seasonEndsAt(APR), at('2027-05-01T04:00:00Z'), 'it ends on 1 May');
    assertEqual(seasonAt(at('2027-05-01T03:59:59Z')).name, 'Wind & Wings', 'the last second of April');
    assert(seasonAt(at('2027-05-01T04:00:00Z')).name !== 'Wind & Wings', 'it ran into May');
    assertEqual(seasonAt(at('2027-05-01T04:00:00Z')).number, 6, 'May is Season 6');
  });

  test('its items say where they are: to come, on the pass, then on the Season 5 pass', () => {
    assertEqual(passTag('dice', 'kite', DEC), 'Season 5 pass', 'Kite, before its season');
    assertEqual(passTag('dice', 'kite', MAR), 'Season 5 pass', 'Kite, in March');
    assertEqual(passTag('dice', 'kite', APR), 'Gold Pass level 12', 'Kite in April');
    assertEqual(passTag('dice', 'butterfly', APR), 'Pass level 20', 'Butterfly is on the free row');
    assertEqual(passTag('arena', 'kitehill', APR), 'Gold Pass level 6', 'Kite Hill in April');
    assertEqual(passTag('arena', 'butterflyhouse', APR), 'Gold Pass level 30', 'the Butterfly House in April');
    assertEqual(passInfo('dice', 'kite', MAR)!.current, false, 'Kite is current in March');
    assertEqual(passInfo('dice', 'kite', APR)!.current, true, 'Kite is not current in April');
    // True whether May is a built Season 6 or a stand-in under that number.
    assertEqual(passInfo('arena', 'butterflyhouse', MAY)!.current, false, 'the Butterfly House is still current in May');
    assertEqual(passTag('arena', 'butterflyhouse', MAY), 'Season 5 pass', 'after its season');
  });

  test('nothing of it shows before April, even to somebody who has it', () => {
    for (const [kind, id] of [
      ['arena', 'kitehill'],
      ['dice', 'kite'],
      ['dice', 'butterfly'],
      ['arena', 'butterflyhouse'],
    ] as const) {
      assert(hiddenFutureItem(kind, id, DEC), `${id} shows in December`);
      assert(hiddenFutureItem(kind, id, JAN), `${id} shows in January`);
      assert(hiddenFutureItem(kind, id, FEB), `${id} shows in February`);
      assert(hiddenFutureItem(kind, id, MAR), `${id} shows in March`);
      assert(hiddenFutureItem(kind, id, at('2027-04-01T03:59:59Z')), `${id} shows in the last second of March`);
      assert(!hiddenFutureItem(kind, id, at('2027-04-01T04:00:00Z')), `${id} is hidden in the first second of April`);
      assert(!hiddenFutureItem(kind, id, APR), `${id} is hidden in its own season`);
      assert(!hiddenFutureItem(kind, id, MAY), `${id} is hidden after its season`);
    }
  });

  test("Shield & Scale's things are last season's in April, not this one's", () => {
    assertEqual(passTag('dice', 'knight', APR), 'Season 4 pass', 'Knight in April');
    assertEqual(passInfo('arena', 'dragonpeak', APR)!.current, false, "Dragon's Peak is still current in April");
  });
});

suite('wind & wings · the Kite and Butterfly dice', () => {
  test('both are pass dice, with their own effects, and nowhere else', () => {
    for (const [id, effect] of [
      ['kite', 'kite'],
      ['butterfly', 'butterfly'],
    ] as const) {
      const skin = skinById(id);
      assertEqual(skin.id, id, `the ${id} dice exist`);
      assertEqual(skin.effect, effect, `the ${id} dice have the wrong effect`);
      assert(skin.pass === true, `${id} is not a pass die`);
      assertEqual(skin.price, undefined, `${id} is for sale`);
      assert(PASS_SKINS.includes(skin), `${id} is not listed with the pass dice`);
      assert(!STORE_SKINS.includes(skin), `${id} is on the Store shelf`);
      assert(!LADDER_SKINS.includes(skin), `${id} is on the trophy ladder`);
      const blurb = dieBlurb(id);
      assert(blurb.length > 0 && blurb.length <= BLURB_MAX, `the ${id} dice have no blurb, or a long one`);
    }
    assertEqual(DICE_SKINS.filter((s) => s.pattern === 'kite' || s.pattern === 'butterfly').length, 2, 'the two patterns belong to the two dice');
  });
});

suite('wind & wings · Kite Hill and the Butterfly House', () => {
  test('both are pass battlefields, each with a kit of its own', () => {
    // The lily pool is water; the rabbit hole is a burrow with a rabbit in it, and is not.
    for (const [id, structure, jail, mound, pit, water] of [
      ['kitehill', 'dryStone', 'picnicBasket', 'molehill', 'rabbitHole', false],
      ['butterflyhouse', 'ironGlass', 'flowerStand', 'flowerBed', 'lilyPool', true],
    ] as const) {
      assert(THEMED_ARENA_META[id].pass === true, `${id} is not a pass battlefield`);
      assertEqual(ARENA_UNLOCKS[id], undefined, `${id} is on the trophy ladder`);
      assertEqual(ARENA_PRICES[id], undefined, `${id} is for sale`);
      assert(PASS_ARENAS.includes(id), `${id} is not listed with the pass battlefields`);
      assert(!STORE_ARENAS.includes(id), `${id} is on the coin shelf`);
      assertEqual(ARENA_THEMES[id].structure, structure, `${id} is built of another board's walls`);
      assertEqual(ARENA_JAILS[id], jail, `${id} borrows another board's jail`);
      assertEqual(ARENA_THEMES[id].look.mound.kind, mound, `${id} lost its bump`);
      assertEqual(ARENA_THEMES[id].look.pit.kind, pit, `${id} lost its pit`);
      assertEqual(ARENA_THEMES[id].look.pit.water === true, water, `${id}'s pit is ${water ? 'not ' : ''}water`);
      const blurb = arenaBlurb(id);
      assert(blurb.length > 0 && blurb.length <= BLURB_MAX, `${id} has no blurb, or a long one`);
    }
  });
});
