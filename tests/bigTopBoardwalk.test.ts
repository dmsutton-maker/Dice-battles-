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
  Season 8 of the pass, "Big Top & Boardwalk", July 2027 (built 13 Dec
  2026 from docs/seasons-3-to-8.md, the last of the plan): the Big Top,
  the Big Top dice, the Carousel dice and the Seaside Fair. Each item has
  a test file of its own (bigtop, seasidefair, diceCircus, diceCarousel);
  this one holds what makes the four of them a season, the way
  bambooBlossom.test.ts does for Season 6. It comes AFTER Sun & Moon
  (Season 7, June), not before it as the plan had it.
*/

const at = (iso: string) => Date.parse(iso);
const DEC = at('2026-12-15T12:00:00Z');
const JAN = at('2027-01-15T12:00:00Z');
const FEB = at('2027-02-15T12:00:00Z');
const MAR = at('2027-03-15T12:00:00Z');
const APR = at('2027-04-15T12:00:00Z');
const MAY = at('2027-05-15T12:00:00Z');
const JUN = at('2027-06-15T12:00:00Z');
const JUL = at('2027-07-15T12:00:00Z');
const AUG = at('2027-08-15T12:00:00Z');

suite('big top & boardwalk · the season', () => {
  test('Season 8 is July 2027, with its four things on the usual levels', () => {
    const s = SEASONS.find((x) => x.number === 8);
    assert(s !== undefined, 'there is no Season 8');
    assertEqual(s!.name, 'Big Top & Boardwalk', 'its name');
    assertEqual(s!.id, 'season-8', 'its id');
    assertEqual(s!.month, '2027-07', 'its month');
    assertEqual(s!.months ?? 1, 1, 'one month long');
    assertEqual(s!.earnedFrom, undefined, 'nobody could have earned it before July');
    // Seasons 9 to 13 were built after it (24 Dec 2026), so it is no longer the last.
    const at = SEASONS.indexOf(s!);
    assertEqual(SEASONS[at - 1].name, 'Sun & Moon', 'Sun & Moon comes just before it');
    assertEqual(SEASONS[at + 1].number, 9, 'Season 9 comes after it');
    const on = (level: number) => s!.items.find((i) => i.level === level)!;
    assertEqual(s!.items.length, 4, 'four items');
    assertEqual(`${on(6).item.kind}:${on(6).item.id}:${on(6).track}`, 'arena:bigtop:gold', 'level 6');
    assertEqual(`${on(12).item.kind}:${on(12).item.id}:${on(12).track}`, 'dice:circus:gold', 'level 12');
    assertEqual(`${on(20).item.kind}:${on(20).item.id}:${on(20).track}`, 'dice:carousel:free', 'level 20');
    assertEqual(`${on(30).item.kind}:${on(30).item.id}:${on(30).track}`, 'arena:seasidefair:gold', 'level 30');
  });

  test('it runs from midnight on 1 July to midnight on 1 August, New York time', () => {
    // Both ends are summer time in New York: midnight is 04:00 UTC on
    // 1 July and on 1 August.
    assertEqual(seasonAt(at('2027-07-01T03:59:59Z')).name, 'Sun & Moon', 'the last second of June');
    assertEqual(seasonAt(at('2027-07-01T03:59:59Z')).number, 7, 'June is Season 7');
    assertEqual(seasonAt(at('2027-07-01T04:00:00Z')).name, 'Big Top & Boardwalk', 'the first of July');
    assertEqual(seasonAt(JUL).id, 'season-8', 'mid-July');
    assertEqual(seasonEndsAt(JUL), at('2027-08-01T04:00:00Z'), 'it ends on 1 August');
    assertEqual(seasonAt(at('2027-08-01T03:59:59Z')).name, 'Big Top & Boardwalk', 'the last second of July');
    // August has nothing built yet: when it has, this is that season's
    // first second, and until then a stand-in, "Season 9".
    const august = seasonAt(at('2027-08-01T04:00:00Z'));
    assertEqual(august.number, 9, 'the first of August is Season 9');
    assert(august.name !== 'Big Top & Boardwalk', 'Big Top & Boardwalk is still running in August');
  });

  test('with it, no month from October 2026 to July 2027 is a stand-in', () => {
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
      ['2027-07-15T12:00:00Z', 'Big Top & Boardwalk', 8],
    ] as const) {
      const running = seasonAt(at(iso));
      assertEqual(running.name, name, `the season running on ${iso.slice(0, 7)}`);
      assertEqual(running.number, number, `the number of the season running on ${iso.slice(0, 7)}`);
      assert(SEASONS.includes(running), `${iso.slice(0, 7)} is a stand-in`);
    }
  });

  test('its items say where they are: to come, on the pass, then on the Season 8 pass', () => {
    assertEqual(passTag('dice', 'circus', DEC), 'Season 8 pass', 'Big Top dice, before its season');
    assertEqual(passTag('dice', 'circus', JUN), 'Season 8 pass', 'Big Top dice, in June');
    assertEqual(passTag('dice', 'circus', JUL), 'Gold Pass level 12', 'Big Top dice in July');
    assertEqual(passTag('dice', 'carousel', JUL), 'Pass level 20', 'Carousel is on the free row');
    assertEqual(passTag('arena', 'bigtop', JUL), 'Gold Pass level 6', 'Big Top in July');
    assertEqual(passTag('arena', 'seasidefair', JUL), 'Gold Pass level 30', 'Seaside Fair in July');
    assertEqual(passInfo('dice', 'circus', JUN)!.current, false, 'the Big Top dice are already current in June');
    assertEqual(passInfo('dice', 'circus', JUL)!.current, true, 'the Big Top dice are not current in July');
    assertEqual(passInfo('arena', 'seasidefair', AUG)!.current, false, 'the Seaside Fair is still current in August');
    assertEqual(passTag('arena', 'seasidefair', AUG), 'Season 8 pass', 'after its season');
  });

  test('nothing of it shows before July, even to somebody who has it', () => {
    for (const [kind, id] of [
      ['arena', 'bigtop'],
      ['dice', 'circus'],
      ['dice', 'carousel'],
      ['arena', 'seasidefair'],
    ] as const) {
      assert(hiddenFutureItem(kind, id, DEC), `${id} shows in December`);
      assert(hiddenFutureItem(kind, id, JAN), `${id} shows in January`);
      assert(hiddenFutureItem(kind, id, FEB), `${id} shows in February`);
      assert(hiddenFutureItem(kind, id, MAR), `${id} shows in March`);
      assert(hiddenFutureItem(kind, id, APR), `${id} shows in April`);
      assert(hiddenFutureItem(kind, id, MAY), `${id} shows in May`);
      assert(hiddenFutureItem(kind, id, JUN), `${id} shows in June`);
      assert(hiddenFutureItem(kind, id, at('2027-07-01T03:59:59Z')), `${id} shows in the last second of June`);
      assert(!hiddenFutureItem(kind, id, at('2027-07-01T04:00:00Z')), `${id} is hidden in the first second of July`);
      assert(!hiddenFutureItem(kind, id, JUL), `${id} is hidden in its own season`);
      assert(!hiddenFutureItem(kind, id, AUG), `${id} is hidden after its season`);
    }
  });

  test("Sun & Moon's things are last season's in July, not this one's", () => {
    assertEqual(passTag('dice', 'sun', JUL), 'Season 7 pass', 'Sun in July');
    assertEqual(passInfo('arena', 'moongarden', JUL)!.current, false, 'the Moon Garden is still current in July');
  });
});

suite('big top & boardwalk · the Big Top and Carousel dice', () => {
  test('both are pass dice, with their own effects, and nowhere else', () => {
    for (const [id, effect] of [
      ['circus', 'circus'],
      ['carousel', 'carousel'],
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
    assertEqual(DICE_SKINS.filter((s) => s.pattern === 'circus' || s.pattern === 'carousel').length, 2, 'the two patterns belong to the two dice');
  });
});

suite('big top & boardwalk · the Big Top and the Seaside Fair', () => {
  test('both are pass battlefields, each with a kit of its own', () => {
    // The trap door is dry; the gap in the pier's boards has the sea under it.
    for (const [id, structure, jail, mound, pit, water] of [
      ['bigtop', 'ringKerb', 'circusWagon', 'circusCannon', 'trapDoor', false],
      ['seasidefair', 'pierRail', 'coconutShy', 'pailCastle', 'pierGap', true],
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
