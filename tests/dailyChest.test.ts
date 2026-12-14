import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { getWallet, resetWalletForTests } from '../src/game/currency';
import {
  CHEST_MAX,
  CHEST_PRIZES,
  CHEST_TAPS,
  chestCheer,
  chestDay,
  chestWait,
  nextChestMidnight,
  getChest,
  openChest,
  resetChestForTests,
  rollChest,
  waitLabel,
} from '../src/game/dailyChest';

/**
 * The free chest at the top of the Shop. David, 9 Dec 2026: 25, 50, 75,
 * 100 or 250 coins once a day, "the bigger amounts getting increasingly
 * more rare and 250 coins being only like 1 percent chance", opened by
 * tapping it three times. And, of the day: "it should be from midnight
 * est", not 24 hours from the last one.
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

suite('daily chest · one a day, and the day turns at midnight in New York', () => {
  // 9 Dec 2026 is winter: New York is five hours behind UTC.
  const at = (h: number, m = 0, day = 9) => Date.UTC(2026, 11, day, h + 5, m, 0);

  test('ready at first; after opening, not again until midnight in New York', () => {
    assertEqual(chestWait({ openedAt: null }, at(15)), 0, 'never opened: ready');
    const opened = at(15); // 3 PM
    assertEqual(chestWait({ openedAt: opened }, opened), 9 * HOUR, 'just opened: nine hours to midnight');
    assertEqual(chestWait({ openedAt: opened }, at(20, 48)), 3 * HOUR + 12 * 60000, 'that evening');
    assertEqual(chestWait({ openedAt: opened }, at(23, 59)), 60000, 'a minute to go');
    assertEqual(chestWait({ openedAt: opened }, at(0, 0, 10)), 0, 'midnight: ready');
    assertEqual(chestWait({ openedAt: opened }, at(15, 0, 14)), 0, 'days later: ready, and owed one, not five');
  });

  test('it is the day that counts, not 24 hours', () => {
    // Opened an hour before midnight: another is ready an hour later.
    const late = at(23);
    assertEqual(chestWait({ openedAt: late }, at(23, 30)), 30 * 60000, 'half an hour to midnight');
    assertEqual(chestWait({ openedAt: late }, at(0, 1, 10)), 0, 'one minute into the next day');
    // Opened a minute after midnight: nothing for nearly a whole day.
    const early = at(0, 1);
    assertEqual(chestWait({ openedAt: early }, at(23, 0)), HOUR, 'still that day, 23 hours on');
  });

  test('midnight is New York\'s, summer and winter, and on the nights the clocks change', () => {
    // Summer: four hours behind. 14 July 2026, 11 PM in New York is 03:00 UTC on the 15th.
    const summer = Date.UTC(2026, 6, 15, 3, 0, 0);
    assertEqual(nextChestMidnight(summer), Date.UTC(2026, 6, 15, 4, 0, 0), 'summer midnight is 04:00 UTC');
    assertEqual(nextChestMidnight(at(15)), Date.UTC(2026, 11, 10, 5, 0, 0), 'winter midnight is 05:00 UTC');
    // The clocks go forward at 2 AM on 14 Mar 2027: that New York day is 23 hours long.
    const springDay = Date.UTC(2027, 2, 14, 5, 0, 0); // midnight EST
    assertEqual(nextChestMidnight(springDay) - springDay, 23 * HOUR, 'the short day');
    // And back on 7 Nov 2027: 25 hours.
    const autumnDay = Date.UTC(2027, 10, 7, 4, 0, 0); // midnight EDT
    assertEqual(nextChestMidnight(autumnDay) - autumnDay, 25 * HOUR, 'the long day');
    assertEqual(chestDay(autumnDay + 24 * HOUR + 30 * 60000), chestDay(autumnDay), 'half past the 24th hour is still that day');
    // A phone somewhere else keeps the same day: it is read off UTC, not the phone's own zone.
    assertEqual(chestDay(at(23, 59)), chestDay(at(0, 0)), 'one New York day, end to end');
    assert(chestDay(at(0, 0, 10)) === chestDay(at(23, 59)) + 1, 'and the next one starts at its midnight');
  });

  test('setting the clock back opens nothing, and never costs more than a day', () => {
    const opened = at(15);
    // Back a day: "today" is now the 8th, a different day from the one
    // written down. It must not read as a new day.
    const back = at(15, 0, 8);
    const wait = chestWait({ openedAt: opened }, back);
    assert(wait > 0, 'a clock set back a day opened the chest again');
    assertEqual(wait, 9 * HOUR, 'it waits for midnight, as if opened just now');
    assert(chestWait({ openedAt: opened }, at(15, 0, 1)) <= 25 * HOUR, 'a clock set back a week asks for more than a day');
  });

  test('opening pays once, and cannot be done again until the day turns', () => {
    const t0 = at(15);
    resetWalletForTests({ coins: 100, owned: [] });
    resetChestForTests();
    const first = openChest(t0, () => 0.6);
    assertEqual(first, 50, 'the roll decides');
    assertEqual(getWallet().coins, 150, 'the coins are in the wallet as it opens');
    assertEqual(getChest().openedAt, t0, 'the time is written down');
    assertEqual(openChest(t0 + 1000, () => 0.999), null, 'a second go a second later');
    assertEqual(openChest(at(23, 59), () => 0.999), null, 'and at a minute to midnight');
    assertEqual(getWallet().coins, 150, 'nothing more was paid');
    assertEqual(openChest(at(0, 0, 10), () => 0.999), 250, 'at midnight');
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

suite('daily chest · what it says when it opens', () => {
  /*
    David, 14 Dec 2026: "The free chest should say jackpot if you get the
    max payout." The biggest prize, and only the biggest.
  */
  test('the biggest prize of the table says JACKPOT!', () => {
    assertEqual(CHEST_MAX, 250, 'the most a chest holds');
    assertEqual(CHEST_MAX, Math.max(...CHEST_PRIZES.map((p) => p.coins)), 'the most is not read from the table');
    assertEqual(chestCheer(CHEST_MAX), 'JACKPOT!', 'the biggest prize');
    // Through the real chest: the roll that lands on the last prize.
    resetWalletForTests({ coins: 0, owned: [] });
    resetChestForTests();
    const won = openChest(Date.UTC(2026, 11, 14, 17), () => 0.999);
    assertEqual(won, 250, 'the top roll is not the top prize');
    assertEqual(chestCheer(won!), 'JACKPOT!', 'the top prize, opened for real');
    resetChestForTests();
    resetWalletForTests();
  });

  test('every other prize gets an ordinary cheer, and never that word', () => {
    const said = CHEST_PRIZES.map((p) => `${p.coins}: ${chestCheer(p.coins)}`).join(', ');
    note(said);
    assertEqual(said, '25: Nice!, 50: Nice one!, 75: Great one!, 100: Big win!, 250: JACKPOT!', 'what each prize says');
    for (const prize of CHEST_PRIZES) {
      if (prize.coins === CHEST_MAX) continue;
      const line = chestCheer(prize.coins);
      assert(!/jackpot/i.test(line), `${prize.coins} coins says "${line}"`);
      assert(/^[A-Z][a-z ]+!$/.test(line), `${prize.coins} coins says "${line}", which is not a cheer`);
    }
    // Through the real chest, for a roll in the middle of each smaller prize.
    for (const [roll, coins] of [[0.25, 25], [0.65, 50], [0.87, 75], [0.965, 100]] as const) {
      resetChestForTests();
      const won = openChest(Date.UTC(2026, 11, 14, 17), () => roll);
      assertEqual(won, coins, `a roll of ${roll}`);
      assert(chestCheer(won!) !== 'JACKPOT!', `${coins} coins was called a jackpot`);
    }
    // One coin short of the most is not the most.
    assert(chestCheer(CHEST_MAX - 1) !== 'JACKPOT!', 'just under the biggest prize is called a jackpot');
    // It follows the table, not a number: were the chest retuned to hold
    // 500, 250 would be an ordinary prize and 500 the jackpot.
    assertEqual(chestCheer(250, 500), 'Big win!', '250 in a chest that can hold 500');
    assertEqual(chestCheer(500, 500), 'JACKPOT!', '500 in a chest that can hold 500');
    resetChestForTests();
    resetWalletForTests();
  });

  test('the screen says exactly that line, and has no other way to say it', () => {
    const show = readFileSync(join(root, 'src/demo/DailyChest.tsx'), 'utf8');
    assert(/\{won === null \? PROMPTS\[taps\] : chestCheer\(won\)\}/.test(show), 'the open chest does not show chestCheer');
    assert(!/jackpot/i.test(show), 'the screen has its own "JACKPOT", apart from the rule');
    const rules = readFileSync(join(root, 'src/game/dailyChest.ts'), 'utf8');
    assertEqual((rules.match(/'JACKPOT!'/g) ?? []).length, 1, 'how many places can say JACKPOT!');
    assert(/if \(won >= max\) return 'JACKPOT!';/.test(rules), 'JACKPOT! is not tied to the most the chest can hold');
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
    // The dice shelf became Mystery Boxes and Today's Six on 14 Dec 2026.
    assert(card < shop.indexOf('>MYSTERY BOXES<'), 'the chest is not above the boxes');
    assert(card < shop.indexOf('look different but play the same'), 'the chest is not the first thing on the page');
    assert(/onOpenChest=\{\(\) => setChestUp\(true\)\}/.test(screen), 'tapping the card opens nothing');
    assert(/<DailyChestPopup\s+onOpened=\{\(\) => setWallet\(\{ \.\.\.getWallet\(\) \}\)\}/.test(screen), 'the coin pill is not told');
    assert(/loadChest\(\),/.test(screen), 'the last opening is not read back at launch');
  });

  test('the chest is the 3D one, in six pictures that line up', () => {
    /*
      David, 9 Dec 2026: "Make the chest look more 3d and less AI." It
      is a model (tools/chest-art) drawn to pictures from one view. All
      six must be there and the same size, or a step of the lid is a
      blank, or the box jumps as it opens.
    */
    const art = readFileSync(join(root, 'src/ui/ChestArt.tsx'), 'utf8');
    const names = ['chest-0', 'chest-1', 'chest-2', 'chest-3', 'chest-4', 'chest-empty'];
    const sizes = new Set<string>();
    for (const name of names) {
      assert(art.includes(`assets/chest/${name}.png`), `${name} is not used`);
      const png = readFileSync(join(root, 'assets/chest', `${name}.png`));
      assertEqual(png.subarray(1, 4).toString('latin1'), 'PNG', `${name} is not a PNG`);
      // Width and height sit at bytes 16 to 24 of every PNG.
      sizes.add(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
      assert(png.length < 200_000, `${name} is ${png.length} bytes: too big for a chest`);
    }
    assertEqual(sizes.size, 1, `the pictures are different sizes (${[...sizes].join(', ')})`);
    assert(!/<Text/.test(art), 'the chest is drawn with a question mark again');
    assert(/setFrame\(i\), i \* STEP_MS/.test(show), 'the lid does not go up a step at a time');
    assert(/frame=\{ready \? 0 : 'empty'\}/.test(show), 'the Shop card does not show it shut when ready and empty after');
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
