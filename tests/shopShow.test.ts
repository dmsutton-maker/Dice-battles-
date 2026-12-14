import './storageMock';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { BOXES, openBox } from '../src/game/mysteryBox';
import { getWallet, resetWalletForTests } from '../src/game/currency';
import { CHEST_MAX, chestWait, getChest, openChest, resetChestForTests } from '../src/game/dailyChest';
import {
  BOX_GLOW,
  BOX_LAND_MS,
  BOX_OPEN_LIMIT_MS,
  BOX_OPEN_MS,
  BOX_OPENING,
  BOX_REEL_IN_MS,
  BOX_SLIDE_MS,
  boxOpeningCurves,
  CHEST_BURST,
  CHEST_CARD_GLOW,
  CHEST_COINS_MS,
  CHEST_LID_STEP_MS,
  CHEST_PRIZE_DELAY_MS,
  CHEST_TAP_GLOW,
  chestGlows,
  GLOW_DIM,
  GLOW_PULSE_MS,
  GLOW_SWELL,
  KNOCKS,
} from '../src/game/shopShow';

/*
  The Shop's show. David, 14 Dec 2026: "The free chest should have an
  animation and sound effect and it should have a slight glow to it. The
  mystery boxes should have a glow to them also and they should have an
  opening animation."

  None of it can be watched or heard from here. What can be held: the
  times stay short, the prize is saved before anything moves, the glow is
  a picture and goes dark when the chest has been opened, and the sounds
  exist, are short and go through the sound module (so the slider and
  mute still rule them).
*/
const root = join(__dirname, '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');
/** A file with its comments taken out, so a note cannot satisfy a test. */
const code = (file: string) =>
  read(file)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

/** Seconds of audio in an .m4a, read from its `mvhd` box (as music.test.ts does). */
function seconds(path: string): number {
  const file = readFileSync(join(root, path));
  const at = file.indexOf(Buffer.from('mvhd'));
  assert(at !== -1, `${path} has no mvhd box`);
  if (file[at + 4] === 1) {
    return Number(file.readBigUInt64BE(at + 4 + 4 + 20)) / file.readUInt32BE(at + 4 + 4 + 16);
  }
  return file.readUInt32BE(at + 4 + 4 + 12) / file.readUInt32BE(at + 4 + 4 + 8);
}

const chest = code('src/demo/DailyChest.tsx');
const boxes = code('src/demo/MysteryBoxes.tsx');
const glow = code('src/ui/Glow.tsx');
const show = code('src/game/shopShow.ts');
const NEW_SOUNDS = ['chest-open.m4a', 'chest-big.m4a', 'box-open.m4a'];

suite('shop show · the times stay short', () => {
  test('a box opening adds about a second between Confirm and the prize, never more than 1.2 s', () => {
    assertEqual(BOX_OPEN_MS, BOX_OPENING.shakeMs + BOX_OPENING.popMs + BOX_OPENING.clearMs, 'the three parts do not add up');
    assertEqual(BOX_OPEN_LIMIT_MS, 1200, 'the limit David\'s request was built to');
    assert(BOX_OPEN_MS <= BOX_OPEN_LIMIT_MS, `the opening is ${BOX_OPEN_MS} ms, over the ${BOX_OPEN_LIMIT_MS} ms limit`);
    assert(BOX_OPEN_MS >= 600, `the opening is ${BOX_OPEN_MS} ms: too quick to be seen as one`);
    // The strip and the pause on the prize are what they were before the
    // opening was added: only the opening is new time.
    assertEqual(BOX_SLIDE_MS, 4600, 'the strip slides for longer or shorter than it did');
    assertEqual(BOX_LAND_MS, 550, 'the pause on the prize changed');
    const before = 4600 + 550;
    const now = BOX_OPEN_MS + BOX_SLIDE_MS + BOX_LAND_MS;
    note(`Confirm to the prize card: ${before} ms before, ${now} ms now (+${now - before})`);
    assert(now - before <= BOX_OPEN_LIMIT_MS, 'Confirm to the prize grew by more than 1.2 s');
    assert(BOX_REEL_IN_MS <= 250, 'the strip takes too long to fade in under its own slide');
    // The screen uses these, not numbers of its own.
    assert(/duration: BOX_OPEN_MS,/.test(boxes), 'the opening does not run for BOX_OPEN_MS');
    assert(/const SLIDE_MS = BOX_SLIDE_MS;/.test(boxes), 'the strip has a time of its own again');
    assert(/\}, BOX_LAND_MS\),/.test(boxes), 'the pause on the prize has a time of its own again');
  });

  test('the opening is curves over one number, each one Animated can play', () => {
    const curves = boxOpeningCurves();
    for (const [name, curve] of Object.entries(curves)) {
      assertEqual(curve.inputRange.length, curve.outputRange.length, `${name}: as many places as values`);
      assert(curve.inputRange.length >= 2, `${name}: a curve needs two points`);
      assertEqual(curve.inputRange[0], 0, `${name} does not start at the start`);
      assertEqual(curve.inputRange[curve.inputRange.length - 1], 1, `${name} does not run to the end`);
      for (let i = 1; i < curve.inputRange.length; i++) {
        // Animated refuses an input range that goes backward, and two
        // points at one place would be a jump the driver cannot draw.
        assert(curve.inputRange[i] > curve.inputRange[i - 1], `${name}: point ${i} is not after point ${i - 1}`);
      }
      for (const v of curve.outputRange) assert(Number.isFinite(v), `${name} has a value that is not a number`);
    }
    const first = (name: keyof typeof curves) => curves[name].outputRange[0];
    const last = (name: keyof typeof curves) => curves[name].outputRange[curves[name].outputRange.length - 1];
    // It starts as the shut box standing still, with no light out of it.
    assertEqual(first('lean'), 0, 'the box starts leaning');
    assertEqual(first('hop'), 0, 'the box starts off the table');
    assertEqual(first('scale'), 1, 'the box starts another size');
    assertEqual(first('shut'), 1, 'the shut box is not what is first seen');
    assertEqual(first('open'), 0, 'the box starts open');
    assertEqual(first('burst'), 0, 'the light is out before the lid is');
    assertEqual(first('stage'), 1, 'the box cannot be seen at the start');
    // It ends open, still and cleared away for the strip.
    assertEqual(last('lean'), 0, 'the box ends leaning');
    assertEqual(last('shut'), 0, 'the shut box is still there at the end');
    assertEqual(last('open'), 1, 'the box ends shut');
    assertEqual(last('burst'), 0, 'the light is still on when the strip comes');
    assertEqual(last('stage'), 0, 'the box is still in the way of the strip');
    // Nothing is ever brighter than fully there, or less than gone.
    for (const name of ['shut', 'open', 'glow', 'burst', 'stage'] as const) {
      for (const v of curves[name].outputRange) assert(v >= 0 && v <= 1, `${name} has an opacity of ${v}`);
    }
    // The lid does not come off until the shake is over.
    const pop = BOX_OPENING.shakeMs / BOX_OPEN_MS;
    curves.open.inputRange.forEach((at, i) => {
      if (at <= pop) assertEqual(curves.open.outputRange[i], 0, 'the box is open before the pop');
    });
  });

  test('four knocks, each harder, all inside the shake, and the sound has the same four', () => {
    assertEqual(KNOCKS.length, 4, 'how many knocks');
    for (let i = 0; i < KNOCKS.length; i++) {
      assert(KNOCKS[i].hard > 0 && KNOCKS[i].hard <= 1, `knock ${i} is not between nothing and the hardest`);
      if (i > 0) {
        assert(KNOCKS[i].hard > KNOCKS[i - 1].hard, `knock ${i} is no harder than the one before`);
        assert(KNOCKS[i].atMs - KNOCKS[i - 1].atMs >= 130, `knock ${i} lands before the one before it is over`);
      }
      assert(KNOCKS[i].atMs + 130 <= BOX_OPENING.shakeMs, `knock ${i} is still going when the lid pops`);
    }
    assertEqual(KNOCKS[KNOCKS.length - 1].hard, 1, 'the last knock is the hardest there is');
    // The sound is written against these times (tools/music/openings.py).
    const script = read('tools/music/openings.py');
    const list = /for at, f, g in \[([^\]]+)\]:\s*\n\s*mix\.place\(knock\(/.exec(script);
    assert(list !== null, 'openings.py has no list of knocks');
    const heard = [...(list as RegExpExecArray)[1].matchAll(/\((\d+\.\d+),/g)].map((m) => Math.round(Number(m[1]) * 1000));
    assertEqual(heard.join(', '), KNOCKS.map((k) => k.atMs).join(', '), 'the knocks that are heard and the knocks that are seen');
    const popAt = /mix\.place\(bloop\(760[^\n]*\), (\d+\.\d+), 0\.0, 'pop'\)/.exec(script);
    assert(popAt !== null, 'openings.py has no pop');
    assert(Math.abs(Number((popAt as RegExpExecArray)[1]) * 1000 - BOX_OPENING.shakeMs) <= 20, 'the pop is heard when the lid is not popping');
  });

  test('the chest: the lid, the coins and the prize keep their times, and the light does not hold them up', () => {
    assertEqual(CHEST_LID_STEP_MS, 55, 'a step of the lid');
    assertEqual(CHEST_COINS_MS, 1100, 'how long the coins fly');
    assertEqual(CHEST_PRIZE_DELAY_MS, 260, 'when the prize arrives');
    assert(/const STEP_MS = CHEST_LID_STEP_MS;/.test(chest), 'the lid has a time of its own again');
    // The flare is over before the coins have landed.
    assert(CHEST_BURST.delayMs + CHEST_BURST.inMs + CHEST_BURST.settleMs <= CHEST_COINS_MS, 'the light is still settling when the coins have landed');
    assert(CHEST_BURST.turnMs >= 10000, 'the rays turn fast enough to be a wheel');
    assert(CHEST_BURST.big.size > CHEST_BURST.ordinary.size && CHEST_BURST.big.rest > CHEST_BURST.ordinary.rest, 'the biggest prize has no bigger light');
    assert(CHEST_BURST.big.rest <= 1 && CHEST_BURST.ordinary.rest > 0, 'the light rests brighter than full, or not at all');
    assert(/won >= CHEST_MAX \? CHEST_BURST\.big : CHEST_BURST\.ordinary/.test(chest), 'the bigger light is not tied to the most the chest can hold');
    // The light under the shut chest steps up with each tap.
    assertEqual(CHEST_TAP_GLOW.length, 3, 'one strength before each of the three taps');
    for (let i = 1; i < CHEST_TAP_GLOW.length; i++) assert(CHEST_TAP_GLOW[i] > CHEST_TAP_GLOW[i - 1], `tap ${i} does not brighten the chest`);
    assert(CHEST_TAP_GLOW[0] > 0 && CHEST_TAP_GLOW[2] <= 1, 'the light under the chest is out of range');
  });
});

suite('shop show · the glow', () => {
  test('the chest glows only while it can be opened', () => {
    assert(chestGlows(0), 'a ready chest does not glow');
    assert(!chestGlows(1), 'a chest a moment from ready glows already');
    assert(!chestGlows(5 * 3600 * 1000), 'a chest five hours off glows');
    // Through the real rules: ready, opened, and the next New York day.
    resetWalletForTests({ coins: 0, owned: [] });
    resetChestForTests();
    const noon = Date.UTC(2026, 11, 14, 17); // noon in New York
    assert(chestGlows(chestWait(getChest(), noon)), 'a chest never opened does not glow');
    assert(openChest(noon, () => 0.2) !== null, 'the chest did not open');
    assert(!chestGlows(chestWait(getChest(), noon + 1000)), 'the chest glows a second after it was opened');
    assert(!chestGlows(chestWait(getChest(), noon + 11 * 3600 * 1000)), 'the chest glows late the same evening');
    assert(chestGlows(chestWait(getChest(), noon + 13 * 3600 * 1000)), 'the chest does not glow the next day');
    resetChestForTests();
    resetWalletForTests();
  });

  test('the card draws the glow from that rule, and holds it still while the Shop is hidden', () => {
    assert(/const glows = chestGlows\(wait\);/.test(chest), 'the card does not ask the rule');
    assert(/const pulse = useGlowPulse\(glows && !hidden\);/.test(chest), 'the glow breathes while the Shop is out of sight, or on an opened chest');
    assert(/\{glows && \(\s*<View style=\{styles\.cardLight\}/.test(chest), 'the glow is drawn whether or not the chest is ready');
    assertEqual((chest.match(/CHEST_CARD_GLOW\b/g) ?? []).length, 2, 'the card glow is drawn in more than one place');
    // The boxes: one breath for all three, stopped with the page.
    assert(/const pulse = useGlowPulse\(!hidden\);/.test(boxes), 'the box glows breathe while the Shop is out of sight');
    assert(/<BoxShelf cardWidth=\{cardWidth\} hidden=\{hidden\} onOpen=\{openBox\} \/>/.test(code('src/demo/StoreScreen.tsx')), 'the shelf is not told when the Shop is hidden');
    assert(/look=\{BOX_GLOW\[box\.id\]\}/.test(boxes), 'a box\'s glow is not its own');
  });

  test('warm wood, cool silver, gold; each stronger than the last and the Gold Box the strongest', () => {
    assertEqual(Object.keys(BOX_GLOW).sort().join(','), BOXES.map((b) => b.id).sort().join(','), 'a box has no glow, or a glow has no box');
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (const box of BOXES) {
      const look = BOX_GLOW[box.id];
      assert(/^#[0-9a-f]{6}$/.test(look.color), `${box.name}: ${look.color} is not a color`);
      assert(look.strength > 0 && look.strength <= 1, `${box.name}: a strength of ${look.strength}`);
    }
    const [wood, silver, gold] = BOXES.map((b) => BOX_GLOW[b.id]);
    assert(wood.strength < silver.strength && silver.strength < gold.strength, 'a dearer box has no stronger glow');
    assert(rgb(wood.color)[0] > rgb(wood.color)[2] + 80, 'the Wood Box\'s glow is not warm');
    assert(rgb(silver.color)[2] > rgb(silver.color)[0] + 80, 'the Silver Box\'s glow is not cool');
    assert(rgb(gold.color)[0] > 200 && rgb(gold.color)[1] > 150 && rgb(gold.color)[2] < 80, 'the Gold Box\'s glow is not gold');
    assert(CHEST_CARD_GLOW.strength > 0 && CHEST_CARD_GLOW.strength <= 1, 'the chest\'s glow is out of range');
  });

  test('slight and slow: it never goes out, never flashes, and breathes over seconds', () => {
    assert(GLOW_PULSE_MS >= 1200 && GLOW_PULSE_MS <= 3000, `a breath of ${GLOW_PULSE_MS} ms is a flash or a stall`);
    assert(GLOW_DIM >= 0.4 && GLOW_DIM < 1, 'the glow goes nearly out at the bottom of a breath, or does not breathe');
    assert(GLOW_SWELL[0] >= 0.85 && GLOW_SWELL[1] <= 1.15 && GLOW_SWELL[0] < GLOW_SWELL[1], 'the glow grows and shrinks too much to be slight');
    assert(/isReduceMotionEnabled\(\)/.test(glow) && /if \(gone \|\| reduce\) return;/.test(glow), 'Reduce Motion still gets a breathing glow');
  });

  test('a glow is a small picture moved by the native driver, never a shadow or a blur', () => {
    for (const name of ['glow-soft.png', 'glow-rays.png']) {
      assert(glow.includes(`assets/ui/${name}`), `${name} is not used`);
      const png = readFileSync(join(root, 'assets/ui', name));
      assertEqual(png.subarray(1, 4).toString('latin1'), 'PNG', `${name} is not a PNG`);
      assertEqual(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, '192x192', `${name}: its size`);
      assertEqual(png[25], 4, `${name} is not gray with alpha: it has a color of its own`);
      assert(png.length < 40_000, `${name} is ${png.length} bytes: too big for a glow`);
    }
    assert(existsSync(join(root, 'tools/glow-art/make-glow.js')), 'the script that draws the glows is not in the repository');
    assert(/tintColor: color/.test(glow), 'the glow is not colored by tint');
    for (const [name, source] of [['Glow.tsx', glow], ['DailyChest.tsx', chest], ['MysteryBoxes.tsx', boxes]] as const) {
      assert(!/shadowRadius|shadowOpacity|shadowColor|elevation|blurRadius|BlurView|filter:/.test(source), `${name} makes light with a shadow or a blur`);
      assert(!/useNativeDriver: false/.test(source), `${name} animates on the JavaScript thread`);
      const timed = (source.match(/Animated\.(?:timing|spring)\(/g) ?? []).length;
      const native = (source.match(/useNativeDriver: true/g) ?? []).length;
      assertEqual(native, timed, `${name}: how many of its ${timed} animations are on the native driver`);
    }
    // Nothing that would have to be in the binary: the game ships over
    // the air to builds made before today.
    const deps = [...glow.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    for (const dep of deps) assert(dep === 'react' || dep === 'react-native' || dep.startsWith('.'), `Glow.tsx imports ${dep}`);
    assert(!/from '/.test(show.replace(/import type [^\n]+\n/g, '')), 'shopShow.ts imports something that runs');
  });

  test('each box has a second picture, popped, the same size as the first', () => {
    const art = read('src/ui/BoxArt.tsx');
    for (const box of BOXES) {
      assert(art.includes(`assets/boxes/box-${box.id}-open.png`), `${box.id} has no open picture`);
      const shut = readFileSync(join(root, 'assets/boxes', `box-${box.id}.png`));
      const open = readFileSync(join(root, 'assets/boxes', `box-${box.id}-open.png`));
      assertEqual(open.subarray(1, 4).toString('latin1'), 'PNG', `box-${box.id}-open is not a PNG`);
      assertEqual(
        `${open.readUInt32BE(16)}x${open.readUInt32BE(20)}`,
        `${shut.readUInt32BE(16)}x${shut.readUInt32BE(20)}`,
        `box-${box.id}: the open picture would not line up with the shut one`,
      );
      assert(open.length < 150_000, `box-${box.id}-open is ${open.length} bytes`);
    }
    assert(/\?lid=|&lid=/.test(read('tools/chest-art/shoot-boxes.js')), 'the tool no longer draws the open pictures');
  });
});

suite('shop show · saved first, then the show', () => {
  test('the chest: rolled, paid and written down before its sound or its light', () => {
    const tap = chest.slice(chest.indexOf('const tap = () => {'), chest.indexOf('return (', chest.indexOf('const tap = () => {')));
    const opened = tap.indexOf('const coins = openChest();');
    assert(opened > 0, 'the third tap does not open the chest');
    for (const after of ['onOpened(coins);', 'playChestOpen(', 'Animated.timing(rays,', 'Animated.timing(burst,', 'setFrame(i)', 'Animated.loop(']) {
      assert(tap.indexOf(after, opened) > opened, `"${after}" is missing after the chest is opened`);
      assert(tap.lastIndexOf(after, opened) === -1, `"${after}" runs before the chest is opened`);
    }
    assert(/if \(coins === null\) \{\s*onClose\(\);\s*return;/.test(tap), 'a chest that was not ready still plays');
    // And through the real rules: the coins are in the wallet when
    // openChest returns, with no timer in between.
    resetWalletForTests({ coins: 10, owned: [] });
    resetChestForTests();
    const won = openChest(Date.UTC(2026, 11, 14, 17), () => 0.999);
    assertEqual(won, CHEST_MAX, 'the last place of the roll is the biggest prize');
    assertEqual(getWallet().coins, 10 + CHEST_MAX, 'the coins are not in the wallet the moment it opens');
    resetChestForTests();
    resetWalletForTests();
  });

  test('a box: paid for, decided and saved before its sound, its opening or the strip', () => {
    const confirm = boxes.slice(boxes.indexOf('const confirm = () => {'), boxes.indexOf('const close = () => {'));
    const opened = confirm.indexOf('const result = openBox(box);');
    assert(opened > 0, 'Confirm does not open the box');
    for (const after of [
      'playBoxOpen();',
      'playPurchase();',
      "setStage('opening');",
      "setStage('reel');",
      'Animated.timing(opening,',
      'Animated.timing(slide,',
      'setPrize(result.prize);',
      'onOpened(result);',
    ]) {
      assert(confirm.indexOf(after, opened) > opened, `"${after}" is missing after the box is opened`);
      assert(confirm.lastIndexOf(after, opened) === -1, `"${after}" runs before the box is opened`);
    }
    assert(confirm.indexOf('if (!result.ok) return;') < confirm.indexOf('playBoxOpen();'), 'a box that could not be paid for makes its sound');
    // The opening comes before the strip, and the strip is what follows it.
    assert(confirm.indexOf("setStage('opening');") < confirm.indexOf('const startReel = () => {'), 'the opening is not what Confirm starts');
    assert(/\}\)\.start\(\(\{ finished \}\) => \{\s*if \(finished\) startReel\(\);/.test(confirm), 'the strip does not follow the opening');
    // Through the real rules: the wallet is settled when openBox returns.
    for (const box of BOXES) {
      resetWalletForTests({ coins: box.price, owned: [] });
      const result = openBox(box, () => 0.5);
      assert(result.ok, `${box.name} did not open`);
      if (!result.ok) continue;
      const wallet = getWallet();
      if (result.prize.kind === 'coins') assertEqual(wallet.coins, result.prize.amount, `${box.name}: the coins are not in the wallet at once`);
      else assert(wallet.coins === 0 && wallet.owned.includes(result.prize.key), `${box.name}: the prize is not in the cupboard at once`);
    }
    resetWalletForTests();
  });

  test('the opening can be skipped with a tap, and Reduce Motion never sees it', () => {
    const stage = boxes.slice(boxes.indexOf("if (stage === 'opening' && prize)"), boxes.indexOf("if (stage === 'sheet' || stage === 'odds')"));
    assert(stage.length > 0, 'there is no opening stage');
    assert(/onPress=\{startReel\}/.test(stage) && /Tap to skip/.test(stage), 'the opening cannot be skipped');
    assert(/accessibilityLabel="Opening the box\. Tap to skip\."/.test(stage), 'a screen reader is not told it can be skipped');
    const confirm = boxes.slice(boxes.indexOf('const confirm = () => {'), boxes.indexOf('const close = () => {'));
    const reduced = confirm.slice(confirm.indexOf('if (reduceMotion.current) {'), confirm.indexOf('playBoxOpen();'));
    assert(/finish\(\);\s*return;/.test(reduced), 'Reduce Motion still gets the shaking box');
    assert(!/Animated\./.test(reduced), 'Reduce Motion still gets an animation');
    // Skipping twice, or the opening ending as it is skipped, starts one strip.
    assert(/if \(reeling\.current \|\| done\.current\) return;\s*reeling\.current = true;/.test(confirm), 'the strip can be started twice');
    // The whole opening is one native timing: no state changes under it.
    const part = boxes.slice(boxes.indexOf('const BoxOpening = memo('), boxes.indexOf('export function MysteryBoxFlow'));
    assert(!/useState|setInterval|setTimeout|requestAnimationFrame|addListener/.test(part), 'the opening is driven from JavaScript');
    assertEqual((confirm.match(/Animated\.timing\(opening,/g) ?? []).length, 1, 'the opening is started in more than one place');
    assert(/easing: Easing\.linear,\s*useNativeDriver: true,/.test(confirm), 'the clock under the curves does not run straight on the native driver');
  });

  test('nothing a player reads says "die", and the paid boxes still never say the chest\'s big word', () => {
    for (const [name, source] of [['MysteryBoxes.tsx', boxes], ['Glow.tsx', glow], ['shopShow.ts', show]] as const) {
      assert(!/jackpot/i.test(source), `${name} says jackpot`);
    }
    const said = [...boxes.matchAll(/accessibilityLabel="([^"]+)"/g)].map((m) => m[1]);
    for (const line of said) assert(!/\bdie\b/i.test(line), `"${line}" says die`);
  });
});

suite('shop show · the sounds', () => {
  const audio = read('src/audio/sounds.ts');

  test('three new sounds, each there, short, mono and small', () => {
    for (const name of NEW_SOUNDS) {
      const path = `assets/sounds/${name}`;
      assert(existsSync(join(root, path)), `${name} is missing`);
      const length = seconds(path);
      note(`${name}: ${length.toFixed(2)} s, ${statSync(join(root, path)).size} bytes`);
      assert(length >= 0.5 && length <= 1.2, `${name} is ${length.toFixed(2)} s; an opening is about a second`);
      assert(statSync(join(root, path)).size <= 24_000, `${name} is ${statSync(join(root, path)).size} bytes`);
      // An MPEG-4 file: 'ftyp' in the first box.
      assertEqual(readFileSync(join(root, path)).subarray(4, 8).toString('latin1'), 'ftyp', `${name} is not an .m4a`);
    }
    // The box's sound is no longer than the opening it goes with, give
    // or take the ring of its last bell.
    assert(seconds('assets/sounds/box-open.m4a') * 1000 <= BOX_OPEN_MS + 150, 'the box is still sounding well after the strip has started');
  });

  test('each is loaded once, built with the others, and played through the slider', () => {
    for (const [file, source, voice, mix] of [
      ['chest-open.m4a', 'chestOpenSource', 'chestOpenVoice', 'chestOpen'],
      ['chest-big.m4a', 'chestBigSource', 'chestBigVoice', 'chestBig'],
      ['box-open.m4a', 'boxOpenSource', 'boxOpenVoice', 'boxOpen'],
    ]) {
      assertEqual(audio.split(`require('../../assets/sounds/${file}')`).length - 1, 1, `${file}: how many times it is loaded`);
      assert(audio.includes(`const ${source} = require('../../assets/sounds/${file}');`), `${file} is not a source`);
      assert(audio.includes(`${voice} = voice(${source}, MIX.${mix});`), `${file} has no player built in initSounds`);
      assert(audio.includes(`    ${voice} = null;`), `${file}: its player is not let go when sound fails`);
      const level = new RegExp(`\\b${mix}: (\\d(?:\\.\\d+)?),`).exec(audio);
      assert(level !== null && Number(level[1]) > 0 && Number(level[1]) <= 1, `${file} has no place in the mix`);
    }
    // Both go through replay(), which is where the sound-effects slider
    // and a muted game are obeyed: at zero nothing is played.
    assert(/export function playChestOpen\(biggest = false\): void \{\s*replay\(biggest \? chestBigVoice : chestOpenVoice\);\s*\}/.test(audio), 'the chest\'s sound does not go through the slider');
    assert(/export function playBoxOpen\(\): void \{\s*replay\(boxOpenVoice\);\s*\}/.test(audio), 'the box\'s sound does not go through the slider');
    assert(/function replay\([\s\S]*?const volume = volumeOf\('sfx', voice\.mix\);\s*if \(volume <= 0\) return;/.test(audio), 'a muted game still plays sound effects');
  });

  test('the screens ask the sound module, with the right sound at the right moment', () => {
    assert(/import \{ playChestOpen, playClack, playClick \} from '\.\.\/audio\/sounds';/.test(chest), 'the chest reaches for a sound outside its three');
    assert(/playChestOpen\(coins >= CHEST_MAX\);/.test(chest), 'the brighter sound is not tied to the most the chest can hold');
    assertEqual((chest.match(/playChestOpen\(/g) ?? []).length, 1, 'the chest makes its sound in more than one place');
    assertEqual((boxes.match(/playBoxOpen\(\)/g) ?? []).length, 1, 'a box makes its sound in more than one place');
    for (const [name, source] of [['DailyChest.tsx', chest], ['MysteryBoxes.tsx', boxes]] as const) {
      assert(!/expo-audio|createAudioPlayer|require\([^)]*\.(mp3|wav|m4a)/.test(source), `${name} loads a sound file itself`);
    }
  });

  test('they are our own: the script that makes them is here, and the record says so', () => {
    assert(existsSync(join(root, 'tools/music/openings.py')), 'tools/music/openings.py is missing');
    const script = read('tools/music/openings.py');
    for (const name of NEW_SOUNDS) assert(script.includes(name.replace('.m4a', '')), `openings.py does not make ${name}`);
    assert(/import synth as S/.test(script) && !/wave\.open\([^)]*'rb'\)|\.mp3|urllib|requests/.test(script), 'openings.py reads a recording, or fetches one');
    const credits = read('assets/sounds/CREDITS.md');
    const readme = read('tools/music/README.md');
    for (const name of NEW_SOUNDS) {
      assert(credits.includes(name), `CREDITS.md does not list ${name}`);
      assert(readme.includes(name), `tools/music/README.md does not list ${name}`);
    }
  });
});
