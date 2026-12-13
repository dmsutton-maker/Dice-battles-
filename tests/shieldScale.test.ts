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
  Season 4 of the pass, "Shield & Scale", March 2027 (built 13 Dec 2026
  from docs/seasons-3-to-8.md): the Jousting Field, the Knight dice, the
  Dragon dice and Dragon's Peak. Each item has a test file of its own
  (joust, dragonpeak, diceKnight, diceDragon); this one
  holds what makes the four of them a season, the way rumbleRain.test.ts
  does for Season 3.
*/

const at = (iso: string) => Date.parse(iso);
const DEC = at('2026-12-15T12:00:00Z');
const JAN = at('2027-01-15T12:00:00Z');
const FEB = at('2027-02-15T12:00:00Z');
const MAR = at('2027-03-15T12:00:00Z');
const APR = at('2027-04-15T12:00:00Z');

suite('shield & scale · the season', () => {
  test('Season 4 is March 2027, with its four things on the usual levels', () => {
    const s = SEASONS.find((x) => x.number === 4);
    assert(s !== undefined, 'there is no Season 4');
    assertEqual(s!.name, 'Shield & Scale', 'its name');
    assertEqual(s!.id, 'season-4', 'its id');
    assertEqual(s!.month, '2027-03', 'its month');
    assertEqual(s!.months ?? 1, 1, 'one month long');
    assertEqual(s!.earnedFrom, undefined, 'nobody could have earned it before March');
    const on = (level: number) => s!.items.find((i) => i.level === level)!;
    assertEqual(s!.items.length, 4, 'four items');
    assertEqual(`${on(6).item.kind}:${on(6).item.id}:${on(6).track}`, 'arena:joust:gold', 'level 6');
    assertEqual(`${on(12).item.kind}:${on(12).item.id}:${on(12).track}`, 'dice:knight:gold', 'level 12');
    assertEqual(`${on(20).item.kind}:${on(20).item.id}:${on(20).track}`, 'dice:dragon:free', 'level 20');
    assertEqual(`${on(30).item.kind}:${on(30).item.id}:${on(30).track}`, 'arena:dragonpeak:gold', 'level 30');
  });

  test('it runs from midnight on 1 March to midnight on 1 April, New York time', () => {
    // 1 March is winter time in New York (05:00 UTC); the clocks go
    // forward on 14 March, so 1 April is summer time (04:00 UTC).
    assertEqual(seasonAt(at('2027-03-01T04:59:59Z')).name, 'Rumble & Rain', 'the last second of February');
    assertEqual(seasonAt(at('2027-03-01T05:00:00Z')).name, 'Shield & Scale', 'the first of March');
    assertEqual(seasonAt(MAR).id, 'season-4', 'mid-March');
    assertEqual(seasonEndsAt(MAR), at('2027-04-01T04:00:00Z'), 'it ends on 1 April');
    assertEqual(seasonAt(at('2027-04-01T03:59:59Z')).name, 'Shield & Scale', 'the last second of March');
    assert(seasonAt(at('2027-04-01T04:00:00Z')).name !== 'Shield & Scale', 'it ran into April');
    assertEqual(seasonAt(at('2027-04-01T04:00:00Z')).number, 5, 'April is Season 5');
  });

  test('its items say where they are: to come, on the pass, then on the Season 4 pass', () => {
    assertEqual(passTag('dice', 'knight', DEC), 'Season 4 pass', 'Knight, before its season');
    assertEqual(passTag('dice', 'knight', FEB), 'Season 4 pass', 'Knight, in February');
    assertEqual(passTag('dice', 'knight', MAR), 'Gold Pass level 12', 'Knight in March');
    assertEqual(passTag('dice', 'dragon', MAR), 'Pass level 20', 'Dragon is on the free row');
    assertEqual(passTag('arena', 'joust', MAR), 'Gold Pass level 6', 'the Jousting Field in March');
    assertEqual(passTag('arena', 'dragonpeak', MAR), 'Gold Pass level 30', "Dragon's Peak in March");
    assertEqual(passInfo('dice', 'knight', FEB)!.current, false, 'Knight is current in February');
    assertEqual(passInfo('dice', 'knight', MAR)!.current, true, 'Knight is not current in March');
    // True whether April is a built Season 5 or a stand-in under that number.
    assertEqual(passInfo('arena', 'dragonpeak', APR)!.current, false, "Dragon's Peak is still current in April");
    assertEqual(passTag('arena', 'dragonpeak', APR), 'Season 4 pass', 'after its season');
  });

  test('nothing of it shows before March, even to somebody who has it', () => {
    for (const [kind, id] of [
      ['arena', 'joust'],
      ['dice', 'knight'],
      ['dice', 'dragon'],
      ['arena', 'dragonpeak'],
    ] as const) {
      assert(hiddenFutureItem(kind, id, DEC), `${id} shows in December`);
      assert(hiddenFutureItem(kind, id, JAN), `${id} shows in January`);
      assert(hiddenFutureItem(kind, id, FEB), `${id} shows in February`);
      assert(hiddenFutureItem(kind, id, at('2027-03-01T04:59:59Z')), `${id} shows in the last second of February`);
      assert(!hiddenFutureItem(kind, id, at('2027-03-01T05:00:00Z')), `${id} is hidden in the first second of March`);
      assert(!hiddenFutureItem(kind, id, MAR), `${id} is hidden in its own season`);
      assert(!hiddenFutureItem(kind, id, APR), `${id} is hidden after its season`);
    }
  });

  test("Rumble & Rain's things are last season's in March, not this one's", () => {
    assertEqual(passTag('dice', 'thunder', MAR), 'Season 3 pass', 'Thunder in March');
    assertEqual(passInfo('arena', 'rainforest', MAR)!.current, false, 'Rainforest Falls is still current in March');
  });
});

suite('shield & scale · the Knight and Dragon dice', () => {
  test('both are pass dice, with their own effects, and nowhere else', () => {
    for (const [id, effect] of [
      ['knight', 'knight'],
      ['dragon', 'dragon'],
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
    assertEqual(DICE_SKINS.filter((s) => s.pattern === 'knight' || s.pattern === 'dragon').length, 2, 'the two patterns belong to the two dice');
  });
});

suite("shield & scale · the Jousting Field and Dragon's Peak", () => {
  test('both are pass battlefields, each with a kit of its own', () => {
    // The horse trough is water; the treasure hole is a hole full of coins, and is not.
    for (const [id, structure, jail, mound, pit, water] of [
      ['joust', 'listsFence', 'woodenStocks', 'hayPile', 'horseTrough', true],
      ['dragonpeak', 'hoardRock', 'quartzCage', 'goldHeap', 'treasureHole', false],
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
