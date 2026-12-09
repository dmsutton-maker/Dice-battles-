import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { getWallet, resetWalletForTests } from '../src/game/currency';
import {
  CHEST_EVERY_MS,
  CHEST_PRIZES,
  CHEST_TAPS,
  chestWait,
  getChest,
  openChest,
  resetChestForTests,
  rollChest,
  waitLabel,
} from '../src/game/dailyChest';

/**
 * The free chest at the top of the Shop. David, 9 Dec 2026: 25, 50, 75,
 * 100 or 250 coins every 24 hours, "the bigger amounts getting
 * increasingly more rare and 250 coins being only like 1 percent
 * chance", opened by tapping it three times.
 */

const root = join(__dirname, '..');
const HOUR = 60 * 60 * 1000;

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

suite('daily chest · what is in it', () => {
  test('the five prizes David named, each rarer than the one before, and 250 is one in a hundred', () => {
    assertEqual(CHEST_PRIZES.map((p) => p.coins).join(), '25,50,75,100,250', 'the amounts');
    assertEqual(CHEST_PRIZES.reduce((sum, p) => sum + p.chance, 0), 100, 'the chances are out of a hundred');
    for (let i = 1; i < CHEST_PRIZES.length; i++) {
      assert(
        CHEST_PRIZES[i].chance < CHEST_PRIZES[i - 1].chance,
        `${CHEST_PRIZES[i].coins} coins is no rarer than ${CHEST_PRIZES[i - 1].coins}`,
      );
    }
    assertEqual(CHEST_PRIZES[CHEST_PRIZES.length - 1].chance, 1, '250 coins is 1 chest in 100');
    const average = CHEST_PRIZES.reduce((sum, p) => sum + p.coins * p.chance, 0) / 100;
    note(`an average chest holds ${average} coins`);
  });

  test('a roll lands on the prize its slice of the hundred belongs to', () => {
    const cases: [number, number][] = [
      [0, 25],
      [0.4999, 25],
      [0.5, 50],
      [0.7999, 50],
      [0.8, 75],
      [0.9399, 75],
      [0.94, 100],
      [0.9899, 100],
      [0.99, 250],
      [0.9999, 250],
      // Out of range either way is still a prize, never nothing.
      [1, 250],
      [-1, 25],
    ];
    for (const [roll, coins] of cases) {
      assertEqual(rollChest(() => roll), coins, `a roll of ${roll}`);
    }
  });

  test('over many chests the shares come out as written', () => {
    const rand = seeded(2026);
    const counts = new Map<number, number>();
    const N = 200_000;
    for (let i = 0; i < N; i++) {
      const coins = rollChest(rand);
      counts.set(coins, (counts.get(coins) ?? 0) + 1);
    }
    for (const prize of CHEST_PRIZES) {
      const share = ((counts.get(prize.coins) ?? 0) / N) * 100;
      note(`${prize.coins} coins: ${share.toFixed(2)}% of chests (meant ${prize.chance}%)`);
      assert(Math.abs(share - prize.chance) < 0.5, `${prize.coins} coins came up ${share.toFixed(2)}% of the time`);
    }
  });
});

suite('daily chest · once every 24 hours', () => {
  test('ready at first, then a full day, then ready again', () => {
    const t0 = Date.UTC(2026, 11, 9, 15, 0, 0);
    assertEqual(chestWait({ openedAt: null }, t0), 0, 'never opened: ready');
    assertEqual(chestWait({ openedAt: t0 }, t0), CHEST_EVERY_MS, 'just opened: a day to wait');
    assertEqual(chestWait({ openedAt: t0 }, t0 + 5 * HOUR), 19 * HOUR, 'five hours on');
    assertEqual(chestWait({ openedAt: t0 }, t0 + 24 * HOUR - 1), 1, 'a moment short');
    assertEqual(chestWait({ openedAt: t0 }, t0 + 24 * HOUR), 0, 'a day on: ready');
    assertEqual(chestWait({ openedAt: t0 }, t0 + 90 * HOUR), 0, 'long after: still just ready, not owed several');
  });

  test('a clock set back never asks for more than a day', () => {
    const t0 = Date.UTC(2026, 11, 9, 15, 0, 0);
    assertEqual(chestWait({ openedAt: t0 }, t0 - 30 * 24 * HOUR), CHEST_EVERY_MS, 'a month back');
  });

  test('opening pays once, starts the wait, and cannot be done again until it is over', () => {
    const t0 = Date.UTC(2026, 11, 9, 15, 0, 0);
    resetWalletForTests({ coins: 100, owned: [] });
    resetChestForTests();
    const first = openChest(t0, () => 0.6);
    assertEqual(first, 50, 'the roll decides');
    assertEqual(getWallet().coins, 150, 'the coins are in the wallet as it opens');
    assertEqual(getChest().openedAt, t0, 'the time is written down');
    assertEqual(openChest(t0 + 1000, () => 0.999), null, 'a second go a second later');
    assertEqual(openChest(t0 + 23 * HOUR, () => 0.999), null, 'and 23 hours later');
    assertEqual(getWallet().coins, 150, 'nothing more was paid');
    assertEqual(openChest(t0 + 24 * HOUR, () => 0.999), 250, 'a day later');
    assertEqual(getWallet().coins, 400, 'paid again');
    resetWalletForTests();
    resetChestForTests();
  });

  test('the wait is said in hours and minutes', () => {
    assertEqual(waitLabel(24 * HOUR), '24h', 'a whole day');
    assertEqual(waitLabel(5 * HOUR + 12 * 60000), '5h 12m', 'hours and minutes');
    assertEqual(waitLabel(42 * 60000), '42m', 'minutes');
    assertEqual(waitLabel(59_000), 'less than a minute', 'the last minute');
    assertEqual(waitLabel(61_000), '2m', 'rounded up, so it never says 0m');
  });
});

suite('daily chest · the tapping, and that it stays free', () => {
  const show = readFileSync(join(root, 'src/demo/DailyChest.tsx'), 'utf8');
  const rules = readFileSync(join(root, 'src/game/dailyChest.ts'), 'utf8');
  const shop = readFileSync(join(root, 'src/demo/StoreScreen.tsx'), 'utf8');
  const screen = readFileSync(join(root, 'src/demo/DiceDemoScreen.tsx'), 'utf8');

  test('three taps: two shake it and the third opens it', () => {
    assertEqual(CHEST_TAPS, 3, 'David asked for the third tap');
    const tap = show.slice(show.indexOf('const tap = () => {'), show.indexOf('return (', show.indexOf('const tap = () => {')));
    assert(/if \(next < CHEST_TAPS\) \{/.test(tap), 'an early tap is not told apart from the last');
    const early = tap.slice(0, tap.indexOf('// The third tap.'));
    assert(/Animated\.timing\(shake,/.test(early), 'an early tap does not shake the chest');
    assert(!/openChest\(/.test(early), 'the chest pays out before the last tap');
    assertEqual((show.match(/openChest\(/g) ?? []).length, 1, 'the chest is opened in exactly one place');
    assert(/<GoldCoin size=\{p\.size\} \/>/.test(show), 'no coins come out of it');
    assert(/\+\{won\}/.test(show), 'it does not say how many coins were won');
  });

  test('it is at the top of the Shop, and its coins reach the pills', () => {
    const card = shop.indexOf('<DailyChestCard');
    assert(card > 0, 'the Shop has no chest');
    assert(card < shop.indexOf('PATTERNED DICE'), 'the chest is not above the dice');
    assert(card < shop.indexOf('change the look, never the luck'), 'the chest is not the first thing on the page');
    assert(/onOpenChest=\{\(\) => setChestUp\(true\)\}/.test(screen), 'tapping the card opens nothing');
    assert(/<DailyChestPopup\s+onOpened=\{\(\) => setWallet\(\{ \.\.\.getWallet\(\) \}\)\}/.test(screen), 'the coin pill is not told');
    assert(/loadChest\(\),/.test(screen), 'the last opening is not read back at launch');
  });

  test('nothing about it can be bought', () => {
    for (const [name, source] of [['the rules', rules], ['the show', show]] as const) {
      assert(!/purchases|expo-iap|spendCoins|buyWithCoins|adSdk|ads'/.test(source), `${name} reach for money or ads`);
    }
  });
});

suite('home screen · the name, and a tap on the picture', () => {
  const home = readFileSync(join(root, 'src/demo/HomeMenu.tsx'), 'utf8');
  const screen = readFileSync(join(root, 'src/demo/DiceDemoScreen.tsx'), 'utf8');

  test('a tap on the board behind the menu starts nothing', () => {
    /*
      David, 9 Dec 2026: "Whenever I click on the background of the Home
      Screen it tries to load me into a battle but I don't want that."
      Two locks: the board's own gesture layer no longer starts a battle
      from the home screen, and the home screen keeps its touches.
    */
    const grant = screen.slice(screen.indexOf('onPanResponderGrant'), screen.indexOf('onPanResponderMove'));
    assert(!/startCountdown\(/.test(grant), 'a touch on the board still starts a battle');
    assert(/onStartShouldSetResponder=\{\(\) => true\}/.test(home), 'the home screen lets touches through to the board');
    assert(/collapsable=\{false\}/.test(home), 'the view that keeps the touches can be flattened away');
    assert(/onStart=\{\(\) => startCountdown\('casual'\)\}/.test(screen), 'the BATTLE! button no longer starts one');
  });

  test('the name is white with a black outline, and every copy of it is the same size', () => {
    const outlined = home.slice(home.indexOf('function Outlined('), home.indexOf('const OUTLINE_WIDTH'));
    assert(/color: '#000000'/.test(outlined), 'the outline is not black');
    assert(!/adjustsFontSizeToFit/.test(outlined), 'the copies size themselves again, and will not line up');
    assert(/fontSize: size/.test(outlined), 'the copies are not given one size');
    assert(/allowFontScaling=\{false\}/.test(outlined), 'a larger text setting moves the copies apart');
    assert(/name: \{\s*color: THEME\.onGround,/.test(home), 'the name is not white');
  });
});
