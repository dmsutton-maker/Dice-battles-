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
  Season 3 of the pass, "Rumble & Rain", February 2027 (built 11 Dec
  2026 from docs/seasons-3-to-8.md): Lighthouse Point, the Thunder dice,
  the Raindrop dice and Rainforest Falls. Each item has a test file of
  its own (lighthouse, rainforest, diceThunder, diceRaindrop); this one
  holds what makes the four of them a season, the way season2.test.ts
  and sugarSnow.test.ts do for theirs.
*/

const at = (iso: string) => Date.parse(iso);
const DEC = at('2026-12-15T12:00:00Z');
const JAN = at('2027-01-15T12:00:00Z');
const FEB = at('2027-02-15T12:00:00Z');
const MAR = at('2027-03-15T12:00:00Z');

suite('rumble & rain · the season', () => {
  test('Season 3 is February 2027, with its four things on the usual levels', () => {
    const s = SEASONS.find((x) => x.number === 3);
    assert(s !== undefined, 'there is no Season 3');
    assertEqual(s!.name, 'Rumble & Rain', 'its name');
    assertEqual(s!.id, 'season-3', 'its id');
    assertEqual(s!.month, '2027-02', 'its month');
    assertEqual(s!.months ?? 1, 1, 'one month long');
    assertEqual(s!.earnedFrom, undefined, 'nobody could have earned it before February');
    const on = (level: number) => s!.items.find((i) => i.level === level)!;
    assertEqual(`${on(6).item.kind}:${on(6).item.id}:${on(6).track}`, 'arena:lighthouse:gold', 'level 6');
    assertEqual(`${on(12).item.kind}:${on(12).item.id}:${on(12).track}`, 'dice:thunder:gold', 'level 12');
    assertEqual(`${on(20).item.kind}:${on(20).item.id}:${on(20).track}`, 'dice:raindrop:free', 'level 20');
    assertEqual(`${on(30).item.kind}:${on(30).item.id}:${on(30).track}`, 'arena:rainforest:gold', 'level 30');
  });

  test('it runs from midnight on 1 February to midnight on 1 March, New York time', () => {
    assertEqual(seasonAt(at('2027-02-01T04:59:59Z')).name, 'Fire & Ice', 'the last second of January');
    assertEqual(seasonAt(at('2027-02-01T05:00:00Z')).name, 'Rumble & Rain', 'the first of February');
    assertEqual(seasonAt(FEB).id, 'season-3', 'mid-February');
    assertEqual(seasonEndsAt(FEB), at('2027-03-01T05:00:00Z'), 'it ends on 1 March');
    assertEqual(seasonAt(at('2027-03-01T04:59:59Z')).name, 'Rumble & Rain', 'the last second of February');
    assert(seasonAt(at('2027-03-01T05:00:00Z')).id !== 'season-3', 'it ran into March');
  });

  test('its items say where they are: to come, on the pass, then on the Season 3 pass', () => {
    assertEqual(passTag('dice', 'thunder', DEC), 'Season 3 pass', 'Thunder, before its season');
    assertEqual(passTag('dice', 'thunder', FEB), 'Gold Pass level 12', 'Thunder in February');
    assertEqual(passTag('dice', 'raindrop', FEB), 'Pass level 20', 'Raindrop is on the free row');
    assertEqual(passTag('arena', 'lighthouse', FEB), 'Gold Pass level 6', 'Lighthouse Point in February');
    assertEqual(passTag('arena', 'rainforest', FEB), 'Gold Pass level 30', 'Rainforest Falls in February');
    assertEqual(passInfo('dice', 'thunder', JAN)!.current, false, 'Thunder is current in January');
    assertEqual(passInfo('dice', 'thunder', FEB)!.current, true, 'Thunder is not current in February');
    assertEqual(passInfo('arena', 'rainforest', MAR)!.current, false, 'Rainforest Falls is still current in March');
    assertEqual(passTag('arena', 'rainforest', MAR), 'Season 3 pass', 'after its season');
  });

  test('nothing of it shows before February, even to somebody who has it', () => {
    for (const [kind, id] of [
      ['arena', 'lighthouse'],
      ['dice', 'thunder'],
      ['dice', 'raindrop'],
      ['arena', 'rainforest'],
    ] as const) {
      assert(hiddenFutureItem(kind, id, DEC), `${id} shows in December`);
      assert(hiddenFutureItem(kind, id, JAN), `${id} shows in January`);
      assert(!hiddenFutureItem(kind, id, FEB), `${id} is hidden in its own season`);
      assert(!hiddenFutureItem(kind, id, MAR), `${id} is hidden after its season`);
    }
  });
});

suite('rumble & rain · the Thunder and Raindrop dice', () => {
  test('both are pass dice, with their own effects, and nowhere else', () => {
    for (const [id, effect] of [
      ['thunder', 'thunder'],
      ['raindrop', 'raindrop'],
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
    assertEqual(DICE_SKINS.filter((s) => s.pattern === 'thunder' || s.pattern === 'raindrop').length, 2, 'the two patterns belong to the two dice');
  });
});

suite('rumble & rain · Lighthouse Point and Rainforest Falls', () => {
  test('both are pass battlefields, each with a kit of its own', () => {
    for (const [id, structure, jail, mound, pit] of [
      ['lighthouse', 'whitewash', 'lobsterPot', 'ropePile', 'rockPool'],
      ['rainforest', 'mossLogs', 'vineCage', 'mossyLog', 'plungePool'],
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
      assert(ARENA_THEMES[id].look.pit.water === true, `${id}'s pool is not water`);
      const blurb = arenaBlurb(id);
      assert(blurb.length > 0 && blurb.length <= BLURB_MAX, `${id} has no blurb, or a long one`);
    }
  });
});
