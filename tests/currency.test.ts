import { averageOf } from '../src/game/rewards';
import {
  awardCoins,
  buyWithCoins,
  clearPurchases,
  canAfford,
  COIN_REWARDS,
  getWallet,
  owns,
  resetWalletForTests,
  setCoins,
} from '../src/game/currency';
import {
  DICE_SKINS,
  LADDER_SKINS,
  PASS_SKINS,
  PAID_SKINS,
  RETIRED_SKINS,
  PRIZE_SKINS,
  STORE_SKINS,
} from '../src/game/diceSkins';
import { passOrder, seasonLevelOf } from '../src/game/seasonPass';
import { COIN_CODE_MAX, resetProgressForTests, TIERS, UnlockId } from '../src/game/progress';

const priceInTrophies = (id: UnlockId): number =>
  TIERS.find((t) => t.id === id)?.at ?? 0;
import {
  ARENA_ORDER,
  PRIZE_ARENAS,
  ARENA_UNLOCKS,
  INVENTORY_SKIN_ORDER,
  isSkinUnlocked,
  ARENA_PRICES,
  PASS_ARENAS,
  arenaKey,
  coinShopItemIds,
  PAID_ARENAS,
} from '../src/game/loadout';
import { setUnlockAll } from '../src/game/progress';
import { assert, assertEqual, suite, test } from './harness';

/**
 * Coins are the only thing in the game a player can lose by spending, so
 * the rules around them have to be exact — a wallet that can go negative
 * or an item that can be bought twice is money taken for nothing.
 */
suite('currency · earning', () => {
  test('winning pays more than losing, and harder pays more', () => {
    for (const d of ['easy', 'medium', 'hard'] as const) {
      assert(
        COIN_REWARDS[d].win.min > COIN_REWARDS[d].loss.max,
        `${d} can pay as much for losing as winning`,
      );
    }
    assert(
      averageOf(COIN_REWARDS.easy.win) < averageOf(COIN_REWARDS.medium.win) &&
        averageOf(COIN_REWARDS.medium.win) < averageOf(COIN_REWARDS.hard.win),
      'harder battles should pay more',
    );
  });

  test('the payout actually varies, and stays inside its band', () => {
    // David asked for a range rather than a fixed number: an Easy win is
    // 10-20 coins, not 20 every single time.
    const band = COIN_REWARDS.easy.win;
    assert(band.min === 10 && band.max === 20, 'Easy win should be 10-20');
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      resetWalletForTests();
      const paid = awardCoins('won', 'easy');
      assert(
        paid >= band.min && paid <= band.max,
        `paid ${paid}, outside ${band.min}-${band.max}`,
      );
      seen.add(paid);
    }
    assert(seen.size > 1, 'the payout never varied across 400 wins');
  });

  test('both ends of a band are reachable', () => {
    const band = COIN_REWARDS.easy.win;
    resetWalletForTests();
    assertEqual(awardCoins('won', 'easy', () => 0), band.min, 'lowest roll');
    resetWalletForTests();
    assertEqual(
      awardCoins('won', 'easy', () => 0.999999999),
      band.max,
      'highest roll',
    );
  });

  test('losing still pays something', () => {
    // A young player on a losing streak should still be working toward
    // something rather than earning nothing at all.
    for (const d of ['easy', 'medium', 'hard'] as const) {
      assert(COIN_REWARDS[d].loss.min > 0, `${d} can pay nothing for a loss`);
    }
  });

  test('coins only ever go up from playing', () => {
    resetWalletForTests();
    let expected = 0;
    for (const outcome of ['won', 'lost', 'tie', 'lost', 'won'] as const) {
      const before = getWallet().coins;
      const paid = awardCoins(outcome, 'medium');
      assert(paid > 0, `${outcome} paid nothing`);
      assert(getWallet().coins > before, `${outcome} reduced the balance`);
      expected += paid;
    }
    assertEqual(getWallet().coins, expected, 'wallet total');
  });
});

suite('currency · spending', () => {
  test('a purchase costs exactly its price and is kept', () => {
    resetWalletForTests({ coins: 1000, owned: [] });
    const skin = STORE_SKINS[0];
    const result = buyWithCoins(skin.id, skin.price!);
    assert(result.ok, 'purchase was refused despite enough coins');
    assertEqual(getWallet().coins, 1000 - skin.price!, 'coins after purchase');
    assert(owns(skin.id), 'the item was not kept');
  });

  test('you cannot buy what you cannot afford, and the wallet never goes negative', () => {
    resetWalletForTests({ coins: 10, owned: [] });
    const skin = STORE_SKINS[0];
    const result = buyWithCoins(skin.id, skin.price!);
    assert(!result.ok, 'an unaffordable item was sold');
    assertEqual(getWallet().coins, 10, 'coins were taken for a refused purchase');
    assert(!owns(skin.id), 'a refused purchase was still granted');
  });

  test('paying twice for the same item is refused', () => {
    resetWalletForTests({ coins: 5000, owned: [] });
    const skin = STORE_SKINS[0];
    buyWithCoins(skin.id, skin.price!);
    const after = getWallet().coins;
    const second = buyWithCoins(skin.id, skin.price!);
    assert(!second.ok, 'the same item was sold twice');
    assertEqual(getWallet().coins, after, 'coins were taken for a duplicate');
  });

  test('a bought skin becomes usable, and is not usable before', () => {
    resetWalletForTests({ coins: 5000, owned: [] });
    const skin = STORE_SKINS[0];
    assert(
      !isSkinUnlocked(skin.id, 99999),
      'a Store skin was usable without buying it — even a full trophy count must not grant it',
    );
    buyWithCoins(skin.id, skin.price!);
    assert(isSkinUnlocked(skin.id, 0), 'a bought skin is still not usable');
  });

  test('trophies and coins never unlock each other', () => {
    // The two currencies must stay separate: coins buy Store skins only,
    // trophies unlock ladder skins only.
    // A save that has never held a trophy: the ladder unlocks against
    // the best ever held, and earlier tests here have climbed it.
    resetProgressForTests();
    resetWalletForTests({ coins: 99999, owned: [] });
    // Ivory sits on the ladder at zero trophies — it is the dice you start
    // with, so being usable at 0 is correct, not a leak. Everything that
    // actually COSTS trophies must stay out of reach of coins.
    const costsTrophies = DICE_SKINS.filter(
      (s) => s.price === undefined && s.unlock && priceInTrophies(s.unlock) > 0,
    );
    assert(costsTrophies.length > 0, 'no trophy-gated dice left to check');
    for (const skin of costsTrophies) {
      assert(
        !isSkinUnlocked(skin.id, 0),
        `${skin.name} is a ladder reward but coins alone made it usable`,
      );
    }
  });

  test('prices are ordered so cheaper items are reachable first', () => {
    const prices = STORE_SKINS.map((s) => s.price!);
    assert(prices.every((p) => p > 0), 'a Store item is free');
    // A first purchase should be within reach of a modest run of wins,
    // not a grind that makes coins feel pointless.
    const cheapest = Math.min(...prices);
    const winsNeeded = Math.ceil(cheapest / averageOf(COIN_REWARDS.medium.win));
    assert(
      winsNeeded <= 10,
      `the cheapest item needs ${winsNeeded} Medium wins — too far away`,
    );
  });
});

suite('currency · store shelf', () => {
  test('the Store lists items cheapest first', () => {
    const prices = STORE_SKINS.map((s) => s.price!);
    for (let i = 1; i < prices.length; i++) {
      assert(
        prices[i] >= prices[i - 1],
        `${STORE_SKINS[i].name} (${prices[i]}) is listed after a dearer item (${prices[i - 1]})`,
      );
    }
  });

  test('sorting the shelf did not drop or duplicate anything', () => {
    const buyable = DICE_SKINS.filter((s) => s.price !== undefined);
    assertEqual(STORE_SKINS.length, buyable.length, 'an item fell off the shelf');
    assertEqual(
      new Set(STORE_SKINS.map((s) => s.id)).size,
      STORE_SKINS.length,
      'an item is listed twice',
    );
  });
});

suite('currency · items are telling apart-able', () => {
  test('no two dice skins are the same picture', () => {
    // Frost and Starry both used to draw the `stars` pattern, so they were
    // one picture in two tints — indistinguishable in the Inventory and on
    // the table. A skin has to differ in SHAPE, not just colour.
    //
    /*
      `satin` joins `plain` as an exemption, 7 Sep 2026, and for the same
      reason: it carries no SHAPE at all. It is ivory's sweep of light on
      its own, given to the three ladder prizes — Mint, Bubblegum and
      Midnight — which were flat fills and so read blanker than the Ivory
      die a player starts with. They are still told apart by colour
      alone, exactly as they were as `plain`, and the colour-distance
      check below now covers them too.
    */
    /*
      `sheen` joins them on 11 Sep 2026, and this one is a decision
      rather than a technicality.

      David: "make the ruby, copper, silver, and gold all have the exact
      same skin and texture just different colours. Make sure they're all
      shiny." So those four deliberately ARE one picture in four tints —
      the precinct this test was written to forbid.

      The note that used to sit here was already uneasy about it. Silver
      had been rewritten into gold's polished sweep back in August, and
      the two only passed because they were still two painters with two
      ids: "it passes on a technicality now". Three more of those would
      have been three more copies of one look, each free to drift.

      So the painters are gone — `brushed`, `ruby` and `copper` were
      deleted, not left unused — the four share `sheen`, and the rule
      they must now satisfy is the one below: a shapeless skin is told
      apart by COLOUR, and the colours have to be far enough apart to do
      it.
    */
    const SHAPELESS = ['plain', 'satin', 'sheen'];
    const patterned = DICE_SKINS.filter((s) => !SHAPELESS.includes(s.pattern));
    const patterns = patterned.map((s) => s.pattern);
    assertEqual(
      new Set(patterns).size,
      patterns.length,
      `two skins share a pattern: ${patterns.join(', ')}`,
    );
  });

  test('every shapeless skin is a clearly different colour', () => {
    /*
      A skin with no shape of its own has only its body colour to tell it
      apart, so that colour has to carry the whole job. `plain`, `satin`
      and — since the four metals were made one polished surface in four
      tints — `sheen` are all in that position.

      This is the check that lets the exemption above be granted rather
      than merely claimed: four dice that share a picture have to be four
      obviously different colours.
    */
    const plain = DICE_SKINS.filter((s) =>
      ['plain', 'satin', 'sheen'].includes(s.pattern),
    );
    const rgb = (hex: string) => [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ];
    for (let i = 0; i < plain.length; i++) {
      for (let j = i + 1; j < plain.length; j++) {
        const [a, b] = [rgb(plain[i].body), rgb(plain[j].body)];
        const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        assert(
          distance > 40,
          `${plain[i].name} and ${plain[j].name} are nearly the same colour (${distance.toFixed(0)})`,
        );
      }
    }
  });

  test('no skin carries an emoji at all', () => {
    // David, 30 Sep 2026: "I DONT WANT ANY EMOJIS IN THE GAME!" Every
    // die is drawn as its own painted shell; the emoji field is gone.
    for (const skin of DICE_SKINS) {
      assert(!('emoji' in skin), `${skin.name} still carries an emoji`);
    }
  });
});

suite('currency · the RESET code', () => {
  test('clearing purchases empties the cupboard but keeps the coins', () => {
    // The point is to buy the things a second time and see the shelf
    // work; refunding would skip straight past that.
    resetWalletForTests({ coins: 500, owned: [] });
    const skin = STORE_SKINS[0];
    assert(buyWithCoins(skin.id, skin.price!).ok, 'the setup purchase failed');
    const after = getWallet().coins;

    const removed = clearPurchases(coinShopItemIds());
    assertEqual(removed, 1, 'wrong number of items cleared');
    assertEqual(getWallet().owned.length, 0, 'something survived the reset');
    assertEqual(getWallet().coins, after, 'the reset refunded coins');
  });

  test('a cleared item has to be bought again', () => {
    resetWalletForTests({ coins: 5000, owned: [] });
    const skin = STORE_SKINS[0];
    buyWithCoins(skin.id, skin.price!);
    assert(owns(skin.id), 'not owned after buying');
    clearPurchases(coinShopItemIds());
    assert(!owns(skin.id), 'still owned after the reset');
    // And buying it again is allowed, rather than refused as a duplicate.
    assert(buyWithCoins(skin.id, skin.price!).ok, 'could not re-buy it');
  });

  test('resetting an untouched wallet is harmless', () => {
    resetWalletForTests({ coins: 120, owned: [] });
    assertEqual(clearPurchases(coinShopItemIds()), 0, 'claimed to clear something');
    assertEqual(getWallet().coins, 120, 'an empty reset touched the coins');
  });

  test('a season item, a kept arena and a cup prize survive the reset', () => {
    // None of these can be earned a second time, so a reset that took them
    // would be permanent. Amethyst is the cup prize the bug report named.
    const seasonDice = PASS_SKINS[0].id;
    const seasonArena = arenaKey(PASS_ARENAS[0]);
    assert(PASS_ARENAS.length > 0, 'no season arena to test with');
    assert(!coinShopItemIds().includes(seasonDice), 'a season die is sold for coins');
    assert(!coinShopItemIds().includes(seasonArena), 'a season arena is sold for coins');
    assert(!coinShopItemIds().includes('amethyst'), 'amethyst is sold for coins');
    resetWalletForTests({ coins: 0, owned: [seasonDice, seasonArena, 'amethyst'] });
    assertEqual(clearPurchases(coinShopItemIds()), 0, 'a reset took an unearnable item');
    assert(owns(seasonDice), 'the season die was wiped');
    assert(owns(seasonArena), 'the kept arena was wiped');
    assert(owns('amethyst'), 'the cup prize was wiped');
  });

  test('a coin-shop skin is removed while a cup prize beside it stays', () => {
    const paid = STORE_SKINS[0].id;
    resetWalletForTests({ coins: 0, owned: [paid, 'amethyst'] });
    assertEqual(clearPurchases(coinShopItemIds()), 1, 'wrong number cleared');
    assert(!owns(paid), 'the coin-shop skin survived the reset');
    assert(owns('amethyst'), 'the cup prize was wiped with it');
  });
});

suite('currency · tester mode reaches the Store', () => {
  test('bought dice are usable in tester mode without buying them', () => {
    // It used to open the ladder and the arenas but stop at the Store, so
    // a playtester still had to grind coins for half the dice.
    resetWalletForTests({ coins: 0, owned: [] });
    setUnlockAll(false);
    const paid = STORE_SKINS[0];
    assert(!isSkinUnlocked(paid.id, 0), 'a Store skin was free before the code');

    setUnlockAll(true);
    assert(isSkinUnlocked(paid.id, 0), 'tester mode still gates the Store');
    setUnlockAll(false);
  });

  test('every Store item opens up, not just one', () => {
    resetWalletForTests({ coins: 0, owned: [] });
    setUnlockAll(true);
    for (const skin of STORE_SKINS) {
      assert(isSkinUnlocked(skin.id, 0), `${skin.name} is still locked`);
    }
    setUnlockAll(false); // never leak tester mode into a later suite
  });

  test('turning tester mode off puts them back behind the till', () => {
    // Nothing is bought by the code — they cost coins again the moment
    // it goes off, or a tester would silently keep them for good.
    resetWalletForTests({ coins: 0, owned: [] });
    setUnlockAll(true);
    const paid = STORE_SKINS[0];
    assert(isSkinUnlocked(paid.id, 0), 'not open with the code on');

    setUnlockAll(false);
    assert(!isSkinUnlocked(paid.id, 0), 'stayed unlocked after the code went off');
    assert(!owns(paid.id), 'tester mode quietly bought it');
  });
});

/**
 * The coin codes. They SET the balance, the same way the trophy codes set
 * the trophy count — so it has to be able to go down as readily as up, and
 * it must not touch anything except the number of coins.
 *
 * David, 1 Nov 2026: the codes became random ten-character codes kept as
 * hashes (secretCodes.ts), with several amounts. What each one does is
 * still `setCoins(amount)`, which is what this pins; the lookup is
 * tested in secretCodes.test.ts.
 */
suite('currency · what a coin code does', () => {
  test('sets the balance outright, up or down', () => {
    resetWalletForTests({ coins: 0, owned: [] });
    assertEqual(setCoins(500), 500, 'up from nothing');
    assertEqual(getWallet().coins, 500, 'wallet agrees');
    // Down is the point, not an accident: it is how an unaffordable price
    // gets tested after you have already cheated yourself rich.
    assertEqual(setCoins(50), 50, 'down again');
    assertEqual(getWallet().coins, 50, 'wallet agrees going down');
    assertEqual(setCoins(0), 0, 'all the way to empty');
  });

  test('what you already bought stays bought', () => {
    resetWalletForTests({ coins: 1000, owned: ['bubbles'] });
    setCoins(0);
    assert(owns('bubbles'), 'emptying the wallet must not repossess items');
  });

  test('a silly number is clamped rather than stored', () => {
    resetWalletForTests({ coins: 0, owned: [] });
    assertEqual(setCoins(999_999_999), COIN_CODE_MAX, 'capped at the ceiling');
    assertEqual(setCoins(-100), 0, 'never negative');
    assertEqual(setCoins(12.7), 12, 'whole coins only');
  });
});

/**
 * What order the cards come in. Price order is not decoration: a shelf that
 * jumps 250 → 300 → 450 → 400 reads as random, and the whole point of
 * showing a locked item is that the player can see what comes next.
 */
suite('inventory · everything is listed cheapest first', () => {
  test('the dice run up in price, trophies first then coins then prizes', () => {
    /*
      FOUR groups since 30 Sep 2026: the trophy ladder, then the Store
      shelf, then the dice that can only be won in a cup, then the season
      pass's dice in the order the pass hands them over. The prizes and
      the pass go last because neither locked card is an invitation to
      spend anything — there is no price to put them in order beside.
      FIVE since 18 Oct 2026: the money-only Supporter die (Starter pack)
      comes last of all, after the pass.
    */
    // Retired dice (Marc, 4 Nov 2026) sit at the very end and are not
    // ladder dice, whatever their lack of a price would otherwise say.
    const ladder = INVENTORY_SKIN_ORDER.filter(
      (s) => s.price === undefined && !s.prize && !s.pass && !s.paid && !s.retired,
    );
    const shop = INVENTORY_SKIN_ORDER.filter((s) => s.price !== undefined);
    const prizes = INVENTORY_SKIN_ORDER.filter((s) => s.prize);
    const pass = INVENTORY_SKIN_ORDER.filter((s) => s.pass);
    const paid = INVENTORY_SKIN_ORDER.filter((s) => s.paid);

    // The groups must not interleave, or "then you can buy these" stops
    // being true halfway down.
    assertEqual(
      INVENTORY_SKIN_ORDER.slice(0, ladder.length).every(
        (s) => s.price === undefined && !s.prize && !s.pass && !s.paid && !s.retired,
      ),
      true,
      'every trophy die comes before every coin die',
    );
    assertEqual(
      INVENTORY_SKIN_ORDER.slice(ladder.length, ladder.length + shop.length).every(
        (s) => s.price !== undefined,
      ),
      true,
      'a prize die is mixed in among the ones for sale',
    );
    assertEqual(
      INVENTORY_SKIN_ORDER.slice(ladder.length + shop.length, ladder.length + shop.length + prizes.length).every((s) => s.prize),
      true,
      'the prize dice are not after the shop',
    );
    assertEqual(
      INVENTORY_SKIN_ORDER.slice(
        ladder.length + shop.length + prizes.length,
        ladder.length + shop.length + prizes.length + pass.length,
      ).every((s) => s.pass),
      true,
      'the season pass dice are not after the prizes',
    );
    assertEqual(
      INVENTORY_SKIN_ORDER.slice(ladder.length + shop.length + prizes.length + pass.length, ladder.length + shop.length + prizes.length + pass.length + paid.length).every((s) => s.paid),
      true,
      'the money-only dice are not after the pass dice',
    );
    // Retired dice (Marc, 4 Nov 2026: admin mode only) are last of all.
    assertEqual(
      INVENTORY_SKIN_ORDER.slice(ladder.length + shop.length + prizes.length + pass.length + paid.length).every((s) => s.retired),
      true,
      'the retired dice are not last',
    );
    assertEqual(paid.length, PAID_SKINS.length, 'a money-only die fell off the list');
    assertEqual(prizes.length, PRIZE_SKINS.length, 'a prize die fell off the list');
    assertEqual(pass.length, PASS_SKINS.length, 'a season pass die fell off the list');
    for (let i = 1; i < pass.length; i++) {
      assert(
        // Season by season, then level by level within one.
        passOrder('dice', pass[i].id) > passOrder('dice', pass[i - 1].id),
        `${pass[i].name} is out of season-pass order`,
      );
    }

    const trophyCost = (id: UnlockId | null | undefined) =>
      TIERS.find((t) => t.id === id)?.at ?? 0;
    for (let i = 1; i < ladder.length; i++) {
      assert(
        trophyCost(ladder[i].unlock) >= trophyCost(ladder[i - 1].unlock),
        `${ladder[i].name} (${trophyCost(ladder[i].unlock)}🏆) should not come after a dearer die`,
      );
    }
    for (let i = 1; i < shop.length; i++) {
      assert(
        shop[i].price! >= shop[i - 1].price!,
        `${shop[i].name} (${shop[i].price}) should not come after a dearer die`,
      );
    }
    console.log(`    · inventory dice: ${INVENTORY_SKIN_ORDER.map((s) => s.name).join(', ')}`);
  });

  test('every die is listed exactly once', () => {
    // A sort that drops or doubles a card is the failure that would not
    // look like a bug — it would just look like an item you never earned.
    assertEqual(INVENTORY_SKIN_ORDER.length, DICE_SKINS.length, 'same count as the full list');
    assertEqual(
      new Set(INVENTORY_SKIN_ORDER.map((s) => s.id)).size,
      DICE_SKINS.length,
      'no duplicates',
    );
    assertEqual(
      // Plus the retired ones (Marc, 4 Nov 2026: Baseball is "only in your
      // inventory with admin mode"): no route, by design, and counted here
      // so a die cannot quietly fall off every list.
      LADDER_SKINS.length + STORE_SKINS.length + PRIZE_SKINS.length + PASS_SKINS.length + PAID_SKINS.length + RETIRED_SKINS.length,
      DICE_SKINS.length,
      'every die is earned, bought, won in a cup, won on the pass, bought with money or retired — never none of them',
    );
  });

  test('the battlefields run up in price too, trophies first then coins', () => {
    /*
      The same shape the dice list has, now that battlefields can also be
      bought: the trophy ladder in climbing order, then the Store shelf
      cheapest first. This test used to assume every arena had a tier and
      read a missing one as 0🏆, which put the whole Store shelf "before"
      the ladder it comes after.
    */
    const tier = (id: (typeof ARENA_ORDER)[number]) =>
      TIERS.find((t) => t.id === ARENA_UNLOCKS[id])?.at;
    const ladder = ARENA_ORDER.filter((id) => tier(id) !== undefined);
    const store = ARENA_ORDER.filter((id) => ARENA_PRICES[id] !== undefined);
    // The season pass's battlefields go last, as its dice do.
    const pass = ARENA_ORDER.filter((id) => seasonLevelOf('arena', id) !== null);
    // Then the money-only ones (Dino Valley, 20 Oct 2026), as with the dice.
    const paid = ARENA_ORDER.filter((id) => PAID_ARENAS.includes(id));
    assertEqual(
      ARENA_ORDER.join(','),
      [...ladder, ...store, ...pass, ...paid, ...ARENA_ORDER.filter((id) => PRIZE_ARENAS.includes(id))].join(','),
      'the ladder, the shop and the season pass are interleaved',
    );
    assertEqual(pass.join(','), PASS_ARENAS.join(','), 'a season pass battlefield is missing');
    for (let i = 1; i < ladder.length; i++) {
      assert(
        tier(ladder[i])! >= tier(ladder[i - 1])!,
        `${ladder[i]} (${tier(ladder[i])}🏆) is out of order`,
      );
    }
    for (let i = 1; i < store.length; i++) {
      assert(
        ARENA_PRICES[store[i]]! >= ARENA_PRICES[store[i - 1]]!,
        `${store[i]} (${ARENA_PRICES[store[i]]} coins) is out of order`,
      );
    }
  });
});
