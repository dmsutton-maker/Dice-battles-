import { store } from './storageMock';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { getWallet, resetWalletForTests } from '../src/game/currency';
import {
  chestWait,
  getChest,
  loadChest,
  nextChestMidnight,
  openChest,
  resetChestForTests,
  settleChest,
  settledChest,
} from '../src/game/dailyChest';
import { actionLabel } from '../src/game/itemPreview';
import { BOX_OPENING, BOX_OPEN_MS, BOX_SKIP_GUARD_MS, KNOCKS, skipTapCounts } from '../src/game/shopShow';
import { ARENAS } from '../src/arena/arenas';
import { DICE_SKINS } from '../src/game/diceSkins';
import { PRODUCTS } from '../src/game/products';

/**
 * What a read-through of the new Shop found, 14 Dec 2026, each with the
 * test that would have caught it. The rules that can be run are run; the
 * ones that live in a screen are read from its source, which says the
 * fix is still there but not that it looks right on a phone.
 */

const root = join(__dirname, '..');
const code = (path: string) => readFileSync(join(root, path), 'utf8');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const CHEST_KEY = 'dice-battles:daily-chest';

suite('shop fixes · the chest after the clock has been forward and back', () => {
  // 9 Dec 2026, winter: New York is five hours behind UTC.
  const at = (h: number, m = 0, day = 9) => Date.UTC(2026, 11, day, h + 5, m, 0);

  test('the first look with the clock behind is noted, and nothing else is touched', () => {
    const now = at(15);
    const ahead = settledChest({ openedAt: now + 3 * DAY }, now);
    assertEqual(ahead.openedAt, now + 3 * DAY, 'the time of opening is kept');
    assertEqual(ahead.behindSince, now, 'and the look is noted beside it');
    assert(settledChest(ahead, now + HOUR) === ahead, 'a second look the same day changed it');
    const past = { openedAt: now - HOUR };
    assert(settledChest(past, now) === past, 'a time in the past was rewritten');
    const just = { openedAt: now };
    assert(settledChest(just, now) === just, 'a chest opened this instant was rewritten');
    const never = { openedAt: null };
    assert(settledChest(never, now) === never, 'a chest never opened was given a time');
  });

  test('the clock set three days ahead, a chest opened, the clock set back: ready at the next midnight', () => {
    resetWalletForTests({ coins: 0, owned: [] });
    resetChestForTests();
    store.delete(CHEST_KEY);
    const real = at(15);
    // The clock is put forward three days and the chest opened there.
    assert(openChest(real + 3 * DAY, () => 0) !== null, 'the chest did not open');
    assertEqual(getChest().openedAt, real + 3 * DAY, 'the time written down is three days ahead');
    // The clock goes back. The Shop's card looks: the wait is to midnight.
    settleChest(real);
    assertEqual(chestWait(getChest(), real), 9 * HOUR, 'that evening it waits for midnight');
    assertEqual(chestWait(getChest(), at(23, 59)), 60000, 'and at a minute to');
    // The next morning in New York. This is the line that failed: the
    // time written down was still ahead, and the chest stayed shut.
    const morning = at(9, 0, 10);
    assertEqual(chestWait(getChest(), at(0, 0, 10)), 0, 'still shut at midnight');
    settleChest(morning);
    assertEqual(chestWait(getChest(), morning), 0, 'still shut the morning after');
    assertEqual(getChest().openedAt, real, 'the time of opening is now the day the clock was seen put back');
    assertEqual(getChest().behindSince, undefined, 'and the note beside it is gone');
    // Ready, and it stays ready until it is opened, past the old time too.
    assertEqual(chestWait(getChest(), real + 3 * DAY + HOUR), 0, 'it shut again when the clock passed the old time');
    assertEqual(openChest(morning, () => 0), 25, 'and it does not open');
    assertEqual(openChest(morning + 1000, () => 0), null, 'it opened twice');
    assertEqual(chestWait(getChest(), at(0, 0, 11)), 0, 'the day after is not an ordinary day again');
    resetWalletForTests();
    resetChestForTests();
  });

  test('without the note the same chest is shut for days (what was wrong)', () => {
    const real = at(15);
    const stuck = { openedAt: real + 3 * DAY };
    // With only the time of opening, and it ahead of the clock, there is
    // nothing to say a night has passed: that was the whole of the state.
    for (const later of [at(9, 0, 10), at(9, 0, 11), at(14, 59, 12)]) {
      assert(chestWait(stuck, later) > 0, 'the bug this is about is not the one described');
      assertEqual(chestWait(settledChest(stuck, real), later), 0, 'noted on the day, it is ready');
    }
  });

  test('nobody waits past the next New York midnight, however far ahead the time was', () => {
    for (const ahead of [1, HOUR, 9 * HOUR + 1, DAY, 30 * DAY, 4000 * DAY]) {
      for (const seen of [at(0, 0), at(15), at(23, 59)]) {
        const noted = settledChest({ openedAt: seen + ahead }, seen);
        const midnight = nextChestMidnight(seen);
        assert(chestWait(noted, seen) <= midnight - seen, `${ahead}ms ahead waits past midnight`);
        // Ready at midnight, unless the time written down has come by then
        // and is that same new day: then it is an ordinary chest opened
        // today, waiting for an ordinary midnight.
        if (seen + ahead > midnight) assertEqual(chestWait(noted, midnight), 0, `${ahead}ms ahead is not ready at midnight`);
        else assert(chestWait(settledChest(noted, midnight), midnight) <= nextChestMidnight(midnight) - midnight, 'more than a day');
        // The clock put back AGAIN, further, costs no more than a night either.
        const further = settledChest(noted, seen - 2 * DAY);
        assertEqual(chestWait(further, nextChestMidnight(seen - 2 * DAY)), 0, 'put back twice, it waits more than a night');
      }
    }
  });

  test('a clock put back and then put RIGHT wins nothing', () => {
    resetWalletForTests({ coins: 0, owned: [] });
    resetChestForTests();
    const real = at(15);
    assertEqual(openChest(real, () => 0), 25, 'today\'s chest');
    // Back a day, a week, a year; the Shop looks; nothing opens there...
    for (const back of [real - DAY, real - 7 * DAY, real - 365 * DAY]) {
      settleChest(back);
      assertEqual(openChest(back, () => 0), null, 'a clock set back opened a chest');
      // ...and the clock put right again finds the chest as it was left.
      // (Writing "now" over the time of opening failed exactly here.)
      for (const right of [real + 1000, real + HOUR, at(23, 59)]) {
        settleChest(right);
        assertEqual(openChest(right, () => 0), null, 'back and right again opened a second chest for today');
      }
      assertEqual(getChest().openedAt, real, 'the time of opening was moved');
      assertEqual(getChest().behindSince, undefined, 'the note outlived the clock being put right');
    }
    assertEqual(getWallet().coins, 25, 'one chest was paid');
    // And tomorrow is an ordinary tomorrow.
    assertEqual(openChest(at(0, 0, 10), () => 0), 25, 'the next day\'s chest');
    resetWalletForTests();
    resetChestForTests();
  });

  test('what moving the clock can still win is no more than moving it forward always did', () => {
    /*
      Counted, not hoped. FORWARD: each day the clock is put on is a
      chest, one change of the clock each; that was so before this fix
      and no phone can know better. The only other way left is the one
      settledChest describes: back a day, look, then forward to just
      short of the time of opening. Three steps for a chest that one
      step forward would have won.
    */
    resetWalletForTests({ coins: 0, owned: [] });
    resetChestForTests();
    const real = at(15);
    openChest(real, () => 0);
    let moves = 0;
    for (let day = 1; day <= 5; day++) {
      moves++;
      assertEqual(openChest(real + day * DAY, () => 0), 25, 'the clock forward a day');
    }
    const forward = getWallet().coins / 25 - 1;
    note(`clock forward: ${forward} extra chests for ${moves} changes of the clock`);

    resetWalletForTests({ coins: 0, owned: [] });
    resetChestForTests();
    openChest(real, () => 0);
    moves = 0;
    for (let round = 1; round <= 5; round++) {
      moves += 2;
      settleChest(real - DAY); // back a day, and the Shop looks
      // Forward again to anywhere at or past the opening: nothing.
      assertEqual(chestWait(settledChest(getChest(), real + round), real + round), 9 * HOUR - round, 'put right, it opened');
      // Forward to just short of it, on its own day: the one that wins.
      openChest(getChest().openedAt! - 60000, () => 0);
    }
    const dance = getWallet().coins / 25 - 1;
    note(`back, look, forward to just short: ${dance} extra chests for ${moves} changes of the clock and a look each`);
    assert(dance / moves <= forward / 5, 'the clock back and forth wins more for each move than the clock forward');
    resetWalletForTests();
    resetChestForTests();
  });

  test('the note is saved, once, and a save is put right as it is read', async () => {
    resetChestForTests({ openedAt: at(15) + 5 * DAY });
    store.delete(CHEST_KEY);
    settleChest(at(15));
    await Promise.resolve();
    const saved = JSON.parse(store.get(CHEST_KEY) ?? '{}');
    assertEqual(saved.openedAt, at(15) + 5 * DAY, 'the time of opening is not in the save');
    assertEqual(saved.behindSince, at(15), 'the note is not in the save');
    // Nothing to put right: nothing is written.
    store.delete(CHEST_KEY);
    settleChest(at(16));
    await Promise.resolve();
    assert(!store.has(CHEST_KEY), 'a chest that needed nothing was saved again');
    // The game closed that evening and opened the next morning: the note
    // comes back from the save, and the chest is ready.
    store.set(CHEST_KEY, JSON.stringify(saved));
    resetChestForTests();
    const loaded = await loadChest(at(9, 0, 10));
    assertEqual(chestWait(loaded, at(9, 0, 10)), 0, 'the note did not survive the game being closed');
    assertEqual(JSON.parse(store.get(CHEST_KEY) ?? '{}').openedAt, at(15), 'and what it settled to was not saved');
    // A save from before this fix, ahead of the clock: noted as it is read.
    store.set(CHEST_KEY, JSON.stringify({ openedAt: at(15) + 5 * DAY }));
    resetChestForTests();
    assertEqual((await loadChest(at(15))).behindSince, at(15), 'an old save ahead of the clock was loaded as it was');
    // An honest save is loaded as it is, and junk beside it is ignored.
    store.set(CHEST_KEY, JSON.stringify({ openedAt: at(10), behindSince: 'soon' }));
    const honest = await loadChest(at(15));
    assertEqual(honest.openedAt, at(10), 'an honest save was changed');
    assertEqual(honest.behindSince, undefined, 'junk was read as a time');
    store.delete(CHEST_KEY);
    resetChestForTests();
  });

  test('the Shop\'s card puts it right when it comes up and every time it looks at the clock', () => {
    const chest = code('src/demo/DailyChest.tsx');
    const card = chest.slice(chest.indexOf('export function DailyChestCard'), chest.indexOf('export function DailyChestPopup'));
    assert(card.length > 0, 'the card is not where it was');
    assert(/if \(hidden\) return;[\s\S]*?settleChest\(\);[\s\S]*?setInterval\(\(\) => \{\s*settleChest\(\);/.test(card), 'the card never puts the time right');
    const rules = code('src/game/dailyChest.ts');
    assert(/chestWait\(settleChest\(now\), now\) > 0\) return null;/.test(rules), 'a chest is opened against a time that was not put right');
    assert(/return settleChest\(now\);/.test(rules.slice(rules.indexOf('export async function loadChest'))), 'the save is not put right as it is read');
  });
});

suite('shop fixes · a popup does not come back after a battle', () => {
  const screen = code('src/demo/DiceDemoScreen.tsx');

  test('leaving the home screen closes the chest and the box sheet, whichever way it is left', () => {
    const start = screen.indexOf('const setPhaseBoth = useCallback((next: Phase) => {');
    assert(start > 0, 'setPhaseBoth is gone');
    const body = screen.slice(start, screen.indexOf('}, []);', start));
    assert(
      /if \(next !== 'pick'\) \{\s*setChestUp\(false\);\s*setBoxUp\(null\);\s*\}/.test(body),
      'a chest or a box left up when a battle starts is only hidden, and comes back after it',
    );
    // Every way off the home screen goes through that one function: the
    // phase is set nowhere else, so no battle can start round it.
    const sets = screen.match(/\bsetPhase\(/g) ?? [];
    assertEqual(sets.length, 1, 'the phase is set somewhere that does not close the popups');
    assert(body.includes('setPhase(next);'), 'and that one place is not setPhaseBoth');
    // The friend battle that showed it, and the others, all use it.
    for (const starter of ['const startFriendly = useCallback(', 'const startOnline = useCallback(', 'const startCountdown = useCallback(']) {
      assert(screen.includes(starter), `${starter} is gone: check how that battle starts now`);
    }
  });

  test('nothing is lost by closing one: the prize is saved before either show', () => {
    const chest = code('src/game/dailyChest.ts');
    const open = chest.slice(chest.indexOf('export function openChest'));
    assert(open.indexOf('grantCoins(coins);') < open.indexOf('return coins;'), 'the chest pays after it returns');
    assert(open.indexOf('AsyncStorage.setItem') < open.indexOf('return coins;'), 'the chest is written down after it returns');
    const boxes = code('src/demo/MysteryBoxes.tsx');
    const confirm = boxes.slice(boxes.indexOf('const confirm = () => {'), boxes.indexOf('const startReel = () => {'));
    assert(confirm.indexOf('openBox(box)') < confirm.indexOf("setStage('opening')"), 'a box opens its show before it is paid and saved');
  });
});

suite('shop fixes · a challenge is seen over a box', () => {
  test('the "wants a battle!" banner is above the chest popup and the box sheet, and under the title card', () => {
    const z = (file: string, style: string) => {
      const src = code(file);
      const from = src.indexOf(`  ${style}: {`, src.indexOf('StyleSheet.create('));
      assert(from > 0, `${file} has no ${style} style`);
      const found = /zIndex:\s*(\d+)/.exec(src.slice(from, src.indexOf('\n  },', from)));
      assert(found !== null, `${file}: ${style} has no zIndex`);
      return Number(found![1]);
    };
    const bannerSrc = code('src/demo/ChallengeBanner.tsx');
    const banner = Number(/zIndex:\s*(\d+)/.exec(bannerSrc)![1]);
    const chest = z('src/demo/DailyChest.tsx', 'backdrop');
    const box = z('src/demo/MysteryBoxes.tsx', 'backdrop');
    note(`banner ${banner}, chest popup ${chest}, box sheet ${box}`);
    assert(banner > chest, `the banner (${banner}) is not above the chest popup (${chest})`);
    assert(banner > box, `the banner (${banner}) is not above the box sheet (${box})`);
    const splash = Number(/zIndex:\s*(\d+)/.exec(code('src/demo/BootSplash.tsx'))![1]);
    assert(banner < splash, 'the banner is drawn through the title card');
  });
});

suite('shop fixes · the Index is not built in one frame the second time', () => {
  const page = code('src/demo/InventoryScreen.tsx');

  test('once opened it stays up, hidden, and is not taken down by a tap on Mine', () => {
    // It used to be `view === 'index' ? shownIndex.current : null`: gone
    // on Mine, and all hundred cards back in one commit on Index.
    assert(/const everything = shownIndex\.current;/.test(page), 'the Index is taken down when Mine is showing');
    assert(!/const everything = view === 'index'/.test(page), 'the Index is taken down when Mine is showing');
    assert(/\{everything && \(\s*<View style=\{!indexShowing && styles\.hidden\}>/.test(page), 'the Index is not hidden while Mine shows');
    assert(/hidden: \{ display: 'none' \}/.test(page), 'hidden is not out of layout, so Mine would sit under a hundred cards');
  });

  test('the first time, it is still built a few cards a frame, and only while it is looked at', () => {
    assert(/if \(hidden \|\| !indexShowing \|\| built >= indexSize\) return;/.test(page), 'the staged build runs for a page nobody is looking at');
    assert(/requestAnimationFrame\(\(\) => setBuilt\(\(n\) => n \+ INDEX_STEP\)\)/.test(page), 'the Index is no longer built in steps');
    const first = Number(/const INDEX_FIRST = (\d+);/.exec(page)![1]);
    const step = Number(/const INDEX_STEP = (\d+);/.exec(page)![1]);
    assert(first <= 15 && step <= 18, `${first} cards at once and ${step} a frame is a screenful and more`);
    // Not worked out, and so not built at all, before the first look.
    assert(/const index = view === 'index' && !hidden \? itemIndex\(trophies, now\) : null;/.test(page), 'the Index is worked out for a page showing Mine');
  });

  test('each sub-tab still goes back to where it was left', () => {
    assert(/const y = mine \? recallScroll\('inventory'\) : recallScroll\('inventory-index'\);\s*scrollRef\.current\?\.scrollTo\(\{ y, animated: false \}\);/.test(page), 'the place on the page is not put back');
    assert(/rememberScroll\('inventory-index', e\.nativeEvent\.contentOffset\.y\)/.test(page), 'the Index does not remember its place');
  });
});

suite('shop fixes · the preview button writes numbers the way the Shop does', () => {
  test('thousands have a comma, in the price, the coins to go and the trophies to go', () => {
    assertEqual(actionLabel({ kind: 'buy', price: 5400 }), 'Buy for 5,400', 'a price');
    assertEqual(actionLabel({ kind: 'unaffordable', price: 5400, short: 1675 }), '1,675 more coins to go', 'coins to go');
    assertEqual(actionLabel({ kind: 'locked', needTrophies: 12000, short: 10250 }), '10,250 more trophies to go', 'trophies to go');
    // And nothing else about the words has moved.
    assertEqual(actionLabel({ kind: 'buy', price: 350 }), 'Buy for 350', 'a small price');
    assertEqual(actionLabel({ kind: 'unaffordable', price: 350, short: 1 }), '1 more coin to go', 'one coin');
    assertEqual(actionLabel({ kind: 'unaffordable', price: 1000, short: 999 }), '999 more coins to go', 'just under a thousand');
    assertEqual(actionLabel({ kind: 'unaffordable', price: 1000, short: 1000 }), '1,000 more coins to go', 'a thousand');
  });

  test('it is the same call the Shop\'s cards make', () => {
    const rules = code('src/game/itemPreview.ts');
    assert(/toLocaleString\('en-US'\)/.test(rules), 'the button formats numbers some other way than the cards');
    assert(/\.toLocaleString\('en-US'\)/.test(code('src/demo/MysteryBoxes.tsx')), 'the cards no longer format that way: use what they use');
  });
});

suite('shop fixes · the sliding strip, and a double tap on Confirm', () => {
  const boxes = code('src/demo/MysteryBoxes.tsx');

  test('a name on the strip has two lines to fit in, and the same room on every card', () => {
    const card = boxes.slice(boxes.indexOf('const ReelCard = memo('), boxes.indexOf('const styles = StyleSheet.create('));
    assert(card.length > 0, 'the strip\'s card is not where it was');
    const name = /<Text\s+style=\{styles\.reelName\}[^>]*>/.exec(card);
    assert(name !== null, 'the strip\'s card has no name');
    assert(/numberOfLines=\{2\}/.test(name![0]), 'a long name is cut to one line with an ellipsis');
    assert(/adjustsFontSizeToFit/.test(name![0]) && /minimumFontScale=\{0\.[7-9]\d*\}/.test(name![0]), 'one long word has no way to fit, or shrinks to nothing');
    // Two lines of the name fit inside the card with the picture and the tag.
    const num = (style: string, key: string) => {
      const block = new RegExp(`  ${style}: \\{([^}]*)\\}`).exec(boxes);
      assert(block !== null, `no ${style} style`);
      const found = new RegExp(`${key}: (\\d+)`).exec(block![1]);
      return found ? Number(found[1]) : 0;
    };
    const line = num('reelName', 'lineHeight');
    const space = num('reelNameSpace', 'height');
    assert(line > 0 && space >= 2 * line, `two lines of ${line} do not fit in ${space}`);
    const inside = num('reelCard', 'height') - 2 * num('reelCard', 'borderWidth');
    const picture = Number(/<ItemIcon picture=\{pictureOf\(prize\)\} size=\{(\d+)\} \/>/.exec(card)![1]);
    const tag = num('reelTagSpace', 'height') + num('reelTagSpace', 'marginTop');
    const used = picture + num('reelNameSpace', 'marginTop') + space + tag;
    note(`strip card: ${used} of ${inside} points used`);
    assert(used <= inside, `the card's contents are ${used} tall in ${inside}`);
  });

  test('every name in the game breaks into two lines that fit the card', () => {
    /*
      The card is 96 wide: less its border (4 a side) and padding (4 a
      side), 80 points for the name. Heavy 11-point letters average well
      under 6.6 points each, capitals and all, so 12 letters is a line
      that certainly fits; the shrinking (to 0.8) is spare on top of it.
    */
    const PER_LINE = 12;
    const names = [...DICE_SKINS.map((s) => s.name), ...Object.values(ARENAS).map((a) => a.name)];
    assert(names.length > 80, 'the list of names is short: this is not every item');
    let longest = '';
    for (const name of names) {
      if (name.length > longest.length) longest = name;
      const words = name.split(' ');
      // Some break into two lines, each of which fits.
      let fits = name.length <= PER_LINE;
      for (let i = 1; i < words.length && !fits; i++) {
        fits = words.slice(0, i).join(' ').length <= PER_LINE && words.slice(i).join(' ').length <= PER_LINE;
      }
      assert(fits, `"${name}" does not fit the strip's card in two lines`);
    }
    note(`longest name: "${longest}" (${longest.length} letters)`);
  });

  test('the second tap of a double tap on Confirm is not a skip', () => {
    assert(!skipTapCounts(0), 'a tap in the same instant as Confirm skips the opening');
    assert(!skipTapCounts(120), 'a quick double tap skips the opening');
    assert(!skipTapCounts(300), 'a slow double tap skips the opening');
    assert(!skipTapCounts(BOX_SKIP_GUARD_MS - 1), 'the guard is shorter than it says');
    assert(skipTapCounts(BOX_SKIP_GUARD_MS), 'a tap after the guard does not skip');
    assert(skipTapCounts(600), 'a tap during the opening does not skip it');
    // A clock that went backward must never leave the opening unskippable.
    assert(skipTapCounts(-5), 'a time before Confirm blocks the skip for good');
  });

  test('the guard is longer than a double tap, and leaves most of the opening skippable', () => {
    assert(BOX_SKIP_GUARD_MS >= 300, `${BOX_SKIP_GUARD_MS}ms is shorter than a double tap`);
    assert(BOX_SKIP_GUARD_MS < BOX_OPENING.shakeMs, 'the whole shake is over before a tap can skip it');
    assert(BOX_SKIP_GUARD_MS <= KNOCKS[KNOCKS.length - 1].atMs, 'the last knock has landed before a tap can skip it');
    assert(BOX_SKIP_GUARD_MS <= BOX_OPEN_MS / 2, 'more than half the opening cannot be skipped');
    // The opening ending by itself is never held back by it.
    assert(skipTapCounts(BOX_OPEN_MS), 'the strip never follows the opening');
  });

  test('the box flow asks it, from Confirm, on a clock that only runs forward', () => {
    const confirm = boxes.slice(boxes.indexOf('const confirm = () => {'), boxes.indexOf('const startReel = () => {'));
    assert(/bought\.current = true;\s*confirmedAt\.current = tick\(\);/.test(confirm), 'Confirm does not note when it was pressed');
    const reel = boxes.slice(boxes.indexOf('const startReel = () => {'), boxes.indexOf('const close = () => {'));
    assert(
      /if \(!skipTapCounts\(tick\(\) - confirmedAt\.current\)\) return;\s*if \(reeling\.current \|\| done\.current\) return;/.test(reel),
      'a tap on the opening skips it however soon after Confirm',
    );
    assert(/const tick = \(\): number =>\s*typeof performance !== 'undefined'/.test(boxes), 'the gap is measured on the wall clock, which can be set back');
    assert(!/skipTapCounts|BOX_SKIP_GUARD_MS = /.test(boxes.replace(/skipTapCounts,\n|skipTapCounts\(tick/g, '')), 'the time is written in the screen, not with the other timings');
    assert(/export const BOX_SKIP_GUARD_MS = \d+;/.test(code('src/game/shopShow.ts')), 'the guard is not a named time in shopShow.ts');
  });
});

suite('shop fixes · the free chest and Reduce Motion', () => {
  const chest = code('src/demo/DailyChest.tsx');
  const card = chest.slice(chest.indexOf('export function DailyChestCard'), chest.indexOf('export function DailyChestPopup'));
  const popup = chest.slice(chest.indexOf('export function DailyChestPopup'), chest.indexOf('const styles = StyleSheet.create('));

  test('it asks the phone, the way the boxes and the glows do', () => {
    assert(/AccessibilityInfo\.isReduceMotionEnabled\(\)\s*\.catch\(\(\) => false\)/.test(chest), 'the chest never asks about Reduce Motion');
    assert(/const reduceMotion = useReduceMotion\(\);/.test(card), 'the card does not ask');
    assert(/const reduceMotion = useReduceMotion\(\);/.test(popup), 'the chest\'s own screen does not ask');
  });

  test('the card does not rock', () => {
    assert(/if \(!ready \|\| hidden \|\| reduceMotion\) \{\s*rock\.setValue\(0\);\s*return;/.test(card), 'the card rocks with Reduce Motion on');
  });

  test('a tap still sounds and counts, and nothing shakes', () => {
    const tap = popup.slice(popup.indexOf('const tap = () => {'), popup.indexOf('// The third tap.'));
    const reduced = tap.indexOf('if (reduceMotion) {');
    assert(reduced > 0, 'the first two taps do not ask');
    // The count, the sound and the buzz all come before the question.
    for (const kept of ['setTaps(next);', 'playClack();', 'Haptics.impactAsync(']) {
      assert(tap.indexOf(kept) > 0 && tap.indexOf(kept) < reduced, `${kept} is lost with Reduce Motion on`);
    }
    const branch = tap.slice(reduced, tap.indexOf('}', reduced));
    assert(/glow\.setValue\(CHEST_TAP_GLOW\[next\] \?\? 1\);\s*return;/.test(branch), 'the light does not step up, or the shake follows anyway');
    assert(!/Animated\./.test(branch), 'something still moves on a tap');
    assert(tap.indexOf('Animated.timing(shake') > reduced, 'the shake comes before the question');
  });

  test('the third tap still pays, sounds and shows the prize, and nothing jumps, flies or turns', () => {
    const third = popup.slice(popup.indexOf('// The third tap.'), popup.indexOf('// The biggest prize of the table'));
    const reduced = third.indexOf('if (reduceMotion) {');
    assert(reduced > 0, 'the third tap does not ask');
    for (const kept of ['openChest();', 'setWon(coins);', 'onOpened(coins);', 'playChestOpen(', 'Haptics.notificationAsync(']) {
      assert(third.indexOf(kept) > 0 && third.indexOf(kept) < reduced, `${kept} is lost with Reduce Motion on`);
    }
    const branch = third.slice(reduced, third.indexOf('}', reduced));
    assert(/setFrame\(CHEST_OPEN\);/.test(branch), 'the chest stays shut');
    assert(/prize\.setValue\(1\);/.test(branch), 'the prize is never shown');
    assert(/rays\.setValue\(2\);/.test(branch), 'the open chest has no light');
    assert(/return;\s*$/.test(branch.trimEnd()), 'the show follows anyway');
    assert(!/Animated\./.test(branch), 'something still moves as it opens');
    // Everything that moves is after the question: the jump, the coins, the turning rays.
    for (const moving of ['Animated.spring(bump', 'Animated.timing(burst', 'Animated.loop(']) {
      assert(third.indexOf(moving) > reduced, `${moving} runs before the question`);
    }
    // The coins are not seen while `burst` is at 0, where it is left.
    assert(/opacity: burst\.interpolate\(\{\s*inputRange: \[0, 0\.06, 0\.78, 1\],\s*outputRange: \[0, 1, 1, 0\],/.test(popup), 'coins left at the chest\'s mouth would show');
  });
});

suite('shop fixes · words that had gone stale', () => {
  test('products.ts says what is true about Mystery Boxes now', () => {
    const header = code('src/game/products.ts').split('*/')[0];
    assert(!/alongside mystery boxes, which are a slot/.test(header), 'it still says the game has no mystery boxes');
    assert(/bought with COINS/.test(header) && /chance of every prize is shown/.test(header), 'it does not say how the boxes are bought');
    assert(/never bought with money directly/.test(header), 'it does not say where the line is');
    assert(/money can reach a\s+\*?\s*box at one remove/.test(header), 'it leaves out that coins are sold for money');
    // And the line it describes is the one that holds.
    for (const p of PRODUCTS) assert(!/box/i.test(`${p.id} ${p.name} ${p.blurb}`), `${p.id} is a box sold for money`);
  });

  test('the coin packs are the same number everywhere they are written', () => {
    const coins = (id: string) => PRODUCTS.find((p) => p.id === id)?.coins ?? 0;
    const commas = (n: number) => n.toLocaleString('en-US');
    const play = code('tools/google-play/google_play.py');
    for (const id of ['coins_pouch', 'coins_chest', 'coins_vault']) {
      assert(coins(id) > 0, `${id} has no coins`);
      assert(play.includes(`("${id}", `) && new RegExp(`\\("${id}", "[^"]+", "${commas(coins(id))} coins to spend in the Shop\\."`).test(play), `Google Play's ${id} is not ${commas(coins(id))} coins`);
    }
    assert(new RegExp(`\\("starter_pack", "Starter pack", "${commas(coins('starter_pack'))} coins and the Supporter dice\\."`).test(play), 'Google Play\'s starter pack is the old size');
    const doc = code('docs/mystery-boxes.md');
    const line = `Coin packs for money are ${commas(coins('coins_pouch'))}, ${commas(coins('coins_chest'))} and ${commas(coins('coins_vault'))} coins`;
    assert(doc.includes(line), 'docs/mystery-boxes.md gives other pack sizes');
  });

  test('the reply to App Review describes the Shop as it is', () => {
    const reply = code('store/app-review-reply-2.1b.txt');
    const sent = reply.slice(reply.indexOf('---'));
    assert(!/Patterned dice/.test(sent) && !/"Battlefields" section/.test(sent), 'it sends the reviewer past sections that are gone');
    const shop = code('src/demo/StoreScreen.tsx');
    // The headings it names are the ones on the page, in the page's order.
    const order = ['MYSTERY BOXES', "TODAY'S SIX", 'WITH REAL MONEY'];
    let at = -1;
    let on = -1;
    for (const heading of order) {
      assert(sent.includes(`"${heading}"`), `the reply does not name ${heading}`);
      assert(sent.indexOf(`"${heading}"`) > at, `the reply names ${heading} out of order`);
      at = sent.indexOf(`"${heading}"`);
      assert(shop.includes(`>${heading}</Text>`), `the Shop has no ${heading} heading`);
      assert(shop.indexOf(`>${heading}</Text>`) > on, `the Shop's ${heading} is not where the reply says`);
      on = shop.indexOf(`>${heading}</Text>`);
    }
    assert(shop.indexOf('<DailyChestCard') > 0 && shop.indexOf('<DailyChestCard') < shop.indexOf('>MYSTERY BOXES</Text>'), 'the chest is not first');
    assert(sent.indexOf('free daily chest') > 0 && sent.indexOf('free daily chest') < sent.indexOf('"MYSTERY BOXES"'), 'the reply does not start with the chest');
  });
});
