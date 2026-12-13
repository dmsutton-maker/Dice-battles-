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
  Season 6 of the pass, "Bamboo & Blossom", May 2027 (built 13 Dec 2026
  from docs/seasons-3-to-8.md): Panda Grove, the Bamboo dice, the Lotus
  dice and Lotus Pond. Each item has a test file of its own (pandagrove,
  lotuspond, diceBamboo, diceLotus); this one holds what makes the four
  of them a season, the way windWings.test.ts does for Season 5.
*/

const at = (iso: string) => Date.parse(iso);
const DEC = at('2026-12-15T12:00:00Z');
const JAN = at('2027-01-15T12:00:00Z');
const FEB = at('2027-02-15T12:00:00Z');
const MAR = at('2027-03-15T12:00:00Z');
const APR = at('2027-04-15T12:00:00Z');
const MAY = at('2027-05-15T12:00:00Z');
const JUN = at('2027-06-15T12:00:00Z');

suite('bamboo & blossom · the season', () => {
  test('Season 6 is May 2027, with its four things on the usual levels', () => {
    const s = SEASONS.find((x) => x.number === 6);
    assert(s !== undefined, 'there is no Season 6');
    assertEqual(s!.name, 'Bamboo & Blossom', 'its name');
    assertEqual(s!.id, 'season-6', 'its id');
    assertEqual(s!.month, '2027-05', 'its month');
    assertEqual(s!.months ?? 1, 1, 'one month long');
    assertEqual(s!.earnedFrom, undefined, 'nobody could have earned it before May');
    const on = (level: number) => s!.items.find((i) => i.level === level)!;
    assertEqual(s!.items.length, 4, 'four items');
    assertEqual(`${on(6).item.kind}:${on(6).item.id}:${on(6).track}`, 'arena:pandagrove:gold', 'level 6');
    assertEqual(`${on(12).item.kind}:${on(12).item.id}:${on(12).track}`, 'dice:bamboo:gold', 'level 12');
    assertEqual(`${on(20).item.kind}:${on(20).item.id}:${on(20).track}`, 'dice:lotus:free', 'level 20');
    assertEqual(`${on(30).item.kind}:${on(30).item.id}:${on(30).track}`, 'arena:lotuspond:gold', 'level 30');
  });

  test('it runs from midnight on 1 May to midnight on 1 June, New York time', () => {
    // Both ends are summer time in New York: midnight is 04:00 UTC on
    // 1 May and on 1 June.
    assertEqual(seasonAt(at('2027-05-01T03:59:59Z')).name, 'Wind & Wings', 'the last second of April');
    assertEqual(seasonAt(at('2027-05-01T04:00:00Z')).name, 'Bamboo & Blossom', 'the first of May');
    assertEqual(seasonAt(MAY).id, 'season-6', 'mid-May');
    assertEqual(seasonEndsAt(MAY), at('2027-06-01T04:00:00Z'), 'it ends on 1 June');
    assertEqual(seasonAt(at('2027-06-01T03:59:59Z')).name, 'Bamboo & Blossom', 'the last second of May');
    assertEqual(seasonAt(at('2027-06-01T04:00:00Z')).name, 'Sun & Moon', 'the first of June is Sun & Moon');
    assertEqual(seasonAt(at('2027-06-01T04:00:00Z')).number, 7, 'June is Season 7');
  });

  test('with it, no month from October 2026 to June 2027 is a stand-in', () => {
    for (const [iso, name, number] of [
      ['2026-10-15T12:00:00Z', 'Sugar & Snow', 1],
      ['2026-11-15T12:00:00Z', 'Sugar & Snow', 1],
      ['2026-12-15T12:00:00Z', 'Sugar & Snow', 1],
      ['2027-01-15T12:00:00Z', 'Fire & Ice', 2],
      ['2027-02-15T12:00:00Z', 'Rumble & Rain', 3],
      ['2027-03-15T12:00:00Z', 'Shield & Scale', 4],
      ['2027-04-15T12:00:00Z', 'Wind & Wings', 5],
      ['2027-05-15T12:00:00Z', 'Bamboo & Blossom', 6],
      ['2027-06-15T12:00:00Z', 'Sun & Moon', 7],
    ] as const) {
      const running = seasonAt(at(iso));
      assertEqual(running.name, name, `the season running on ${iso.slice(0, 7)}`);
      assertEqual(running.number, number, `the number of the season running on ${iso.slice(0, 7)}`);
      assert(SEASONS.includes(running), `${iso.slice(0, 7)} is a stand-in`);
    }
  });

  test('its items say where they are: to come, on the pass, then on the Season 6 pass', () => {
    assertEqual(passTag('dice', 'bamboo', DEC), 'Season 6 pass', 'Bamboo, before its season');
    assertEqual(passTag('dice', 'bamboo', APR), 'Season 6 pass', 'Bamboo, in April');
    assertEqual(passTag('dice', 'bamboo', MAY), 'Gold Pass level 12', 'Bamboo in May');
    assertEqual(passTag('dice', 'lotus', MAY), 'Pass level 20', 'Lotus is on the free row');
    assertEqual(passTag('arena', 'pandagrove', MAY), 'Gold Pass level 6', 'Panda Grove in May');
    assertEqual(passTag('arena', 'lotuspond', MAY), 'Gold Pass level 30', 'Lotus Pond in May');
    assertEqual(passInfo('dice', 'bamboo', APR)!.current, false, 'Bamboo is current in April');
    assertEqual(passInfo('dice', 'bamboo', MAY)!.current, true, 'Bamboo is not current in May');
    assertEqual(passInfo('arena', 'lotuspond', JUN)!.current, false, 'Lotus Pond is still current in June');
    assertEqual(passTag('arena', 'lotuspond', JUN), 'Season 6 pass', 'after its season');
  });

  test('nothing of it shows before May, even to somebody who has it', () => {
    for (const [kind, id] of [
      ['arena', 'pandagrove'],
      ['dice', 'bamboo'],
      ['dice', 'lotus'],
      ['arena', 'lotuspond'],
    ] as const) {
      assert(hiddenFutureItem(kind, id, DEC), `${id} shows in December`);
      assert(hiddenFutureItem(kind, id, JAN), `${id} shows in January`);
      assert(hiddenFutureItem(kind, id, FEB), `${id} shows in February`);
      assert(hiddenFutureItem(kind, id, MAR), `${id} shows in March`);
      assert(hiddenFutureItem(kind, id, APR), `${id} shows in April`);
      assert(hiddenFutureItem(kind, id, at('2027-05-01T03:59:59Z')), `${id} shows in the last second of April`);
      assert(!hiddenFutureItem(kind, id, at('2027-05-01T04:00:00Z')), `${id} is hidden in the first second of May`);
      assert(!hiddenFutureItem(kind, id, MAY), `${id} is hidden in its own season`);
      assert(!hiddenFutureItem(kind, id, JUN), `${id} is hidden after its season`);
    }
  });

  test("Wind & Wings' things are last season's in May, not this one's", () => {
    assertEqual(passTag('dice', 'kite', MAY), 'Season 5 pass', 'Kite in May');
    assertEqual(passInfo('arena', 'butterflyhouse', MAY)!.current, false, 'the Butterfly House is still current in May');
  });
});

suite('bamboo & blossom · the Bamboo and Lotus dice', () => {
  test('both are pass dice, with their own effects, and nowhere else', () => {
    for (const [id, effect] of [
      ['bamboo', 'bamboo'],
      ['lotus', 'lotus'],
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
    assertEqual(DICE_SKINS.filter((s) => s.pattern === 'bamboo' || s.pattern === 'lotus').length, 2, 'the two patterns belong to the two dice');
  });
});

suite('bamboo & blossom · Panda Grove and Lotus Pond', () => {
  test('both are pass battlefields, each with a kit of its own', () => {
    // The stream and the koi pond are both water.
    for (const [id, structure, jail, mound, pit, water] of [
      ['pandagrove', 'bambooFence', 'groveCage', 'bambooLeaves', 'brook', true],
      ['lotuspond', 'lacquerRail', 'lanternCage', 'steppingStones', 'koiPond', true],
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
