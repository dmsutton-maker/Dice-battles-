import { DICE_SKINS, LADDER_SKINS, PASS_SKINS, STORE_SKINS, PRIZE_SKINS } from '../src/game/diceSkins';
import { assert, suite, test } from './harness';

const EVENT_GEMS = ['emerald', 'obsidian', 'tigereye', 'labradorite', 'turquoise', 'garnet'];

suite('event items · gems kept for events', () => {
  test('each gem is a cup prize and nothing else: not in the shop, ladder or pass', () => {
    for (const id of EVENT_GEMS) {
      const skin = DICE_SKINS.find((s) => s.id === id);
      assert(skin !== undefined, `${id} is missing`);
      assert(skin!.prize === true, `${id} is not a prize`);
      assert(skin!.price === undefined && skin!.pass !== true && skin!.paid !== true && skin!.event === undefined, `${id} has another route`);
      assert(!STORE_SKINS.includes(skin!) && !LADDER_SKINS.includes(skin!) && !PASS_SKINS.includes(skin!), `${id} is on a shelf`);
      assert(PRIZE_SKINS.includes(skin!), `${id} is not listed as a prize`);
    }
  });
});

import { THEMED_ARENA_META } from '../src/arena/themeData';
import { PRIZE_ARENAS } from '../src/game/loadout';

suite('event items · event battlefields are cup prizes only', () => {
  test('every battlefield flagged prize is in PRIZE_ARENAS and has no other route', () => {
    const flagged = Object.entries(THEMED_ARENA_META).filter(([, m]) => m.prize);
    for (const [id, m] of flagged) {
      assert(PRIZE_ARENAS.includes(id as never), `${id} is not in PRIZE_ARENAS`);
      assert(m.price === undefined && !m.pass && !m.paid && m.tier === undefined, `${id} has another route`);
    }
    assert(PRIZE_ARENAS.length === flagged.length, 'PRIZE_ARENAS disagrees with the flags');
  });
});
