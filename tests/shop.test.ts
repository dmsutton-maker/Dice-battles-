import './storageMock';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { BOXES } from '../src/game/mysteryBox';
import { COIN_ITEMS, dieRarity, RARITIES, RATED_ITEMS, Rarity, rarityCounts } from '../src/game/rarity';
import { COIN_REWARDS } from '../src/game/currency';
import { averageOf } from '../src/game/rewards';
import { CHEST_PRIZES } from '../src/game/dailyChest';
import { DICE_SKINS, RETIRED_DICE_REFUNDS } from '../src/game/diceSkins';
import { actionLabel, previewAction } from '../src/game/itemPreview';
import { COIN_ITEM_HOW } from '../src/game/inventoryRules';

/*
  The Shop since 14 Dec 2026 (David): the free chest, three Mystery
  Boxes, Today's Six, and the real-money shelf last. This holds the
  page's shape and the promises the box flow makes.
*/
const root = join(__dirname, '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');
/** A file with its comments taken out, so a note cannot satisfy a test. */
const code = (file: string) =>
  read(file)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

suite('shop · the page, top to bottom', () => {
  const shop = code('src/demo/StoreScreen.tsx');

  test('free chest, Mystery Boxes, Today\'s Six, then real money, in that order', () => {
    const chest = shop.indexOf('<DailyChestCard');
    const boxes = shop.indexOf('>MYSTERY BOXES<');
    const six = shop.indexOf(">TODAY'S SIX<");
    const money = shop.indexOf('>WITH REAL MONEY<');
    assert(chest > 0 && boxes > 0 && six > 0 && money > 0, 'a section is missing');
    assert(chest < boxes && boxes < six && six < money, 'the sections are out of order');
    assert(shop.indexOf('<BoxShelf') > boxes && shop.indexOf('<TodaysSix') > six, 'a heading has nothing under it');
    assert(shop.indexOf('<QuietShelf') > money, 'the real-money shelf is not under its heading');
  });

  test('the old shelves that sold every die and battlefield are gone', () => {
    assert(!/STORE_SKINS|STORE_ARENAS|PATTERNED DICE|>BATTLEFIELDS</.test(shop), 'the Shop still lists every coin item for sale');
    assert(!/buyWithCoins|spendCoins|openBox\(/.test(shop), 'the page itself takes coins');
  });

  test('a card of the six opens the real board, and a box opens its sheet', () => {
    const screen = code('src/demo/DiceDemoScreen.tsx');
    assert(/onOpenBox=\{setBoxUp\}/.test(screen), 'tapping a box opens nothing');
    assert(/<MysteryBoxFlow\s+boxId=\{boxUp\}/.test(screen), 'the box sheet is never drawn');
    assert(/onOpenDie=\{openDie\}/.test(shop) && /onOpenArena=\{openArena\}/.test(shop), "a card of today's six opens nothing");
    // Coins buy an item directly only from the Shop and only on its day.
    assertEqual(
      (screen.match(/canBuy: preview\.from === 'store' && inTodaysSix\(/g) ?? []).length,
      2,
      'a coin item can be bought on a day it is not one of the six',
    );
  });

  test('the cards are memoised and the six only tick while the page is up', () => {
    const boxes = code('src/demo/MysteryBoxes.tsx');
    for (const name of ['TodaysSix', 'SixCard', 'BoxShelf', 'ReelCard']) {
      assert(new RegExp(`const ${name} = memo\\(`).test(boxes), `${name} is redrawn with the screen`);
    }
    assert(/if \(hidden\) return;\s*const id = setInterval/.test(boxes), 'the countdown runs while the Shop is hidden');
    assert(/const openBox = useCallback\([\s\S]*?\}, \[\]\);/.test(shop), 'the box opener changes every draw');
  });
});

suite('shop · opening a box', () => {
  const flow = code('src/demo/MysteryBoxes.tsx');

  test('the chances can be read before buying, and they are the real table', () => {
    const sheet = flow.slice(flow.indexOf("if (stage === 'sheet' || stage === 'odds')"), flow.indexOf("if (stage === 'reel' && prize)"));
    assert(/setStage\('odds'\)/.test(sheet) && /What's inside/.test(sheet), 'the sheet has no way to "What\'s inside"');
    assert(/<OddsList rows=\{boxOdds\(box, \{ owned \}\)\} \/>/.test(sheet), 'the list is not drawn from the box\'s own table');
    assert(sheet.indexOf("What's inside") < sheet.indexOf('onPress={confirm}'), '"What\'s inside" comes after Confirm');
    assert(/percentLabel\(row\.percent\)/.test(flow), 'a row does not print its chance');
    assert(/You own all \$\{row\.total\}: pays \$\{row\.instead\.toLocaleString\('en-US'\)\} coins`/.test(flow), 'a rarity owned in full does not say what it pays instead');
    assert(/You never get dice or a battlefield you already own/.test(flow), 'the list does not say owned items never come up');
  });

  test('paid for and saved first: the box is opened in one place, before anything slides', () => {
    assertEqual((flow.match(/openBox\(/g) ?? []).length, 1, 'a box is opened in more than one place');
    const confirm = flow.slice(flow.indexOf('const confirm = () => {'), flow.indexOf('const close = () => {'));
    const opened = confirm.indexOf('openBox(box)');
    assert(opened > 0, 'Confirm does not open the box');
    assert(opened < confirm.indexOf("setStage('reel')") && opened < confirm.indexOf('Animated.timing'), 'the strip starts before the prize is saved');
    assert(/if \(!result\.ok\) return;/.test(confirm), 'a box that could not be paid for still plays');
    assert(/onOpened\(result\);/.test(confirm), 'the screen is not told to look at the wallet');
    assert(/\(prize \? reelStrip\(box, prize, \{ owned: ownedAtOpen\.current \}\) : \[\]\)/.test(flow), 'the strip is not built around a prize that already exists');
    // The filler is drawn for the cupboard as it stood BEFORE the box was
    // opened, read from the wallet itself in the same breath as the buy.
    assert(
      confirm.indexOf('ownedAtOpen.current = [...getWallet().owned]') > 0 &&
        confirm.indexOf('ownedAtOpen.current = [...getWallet().owned]') < opened,
      'the strip is not filled for the cupboard the box was bought with',
    );
  });

  test('the slide is one native-driven transform, with no state changing under it', () => {
    const confirm = flow.slice(flow.indexOf('const confirm = () => {'), flow.indexOf('const close = () => {'));
    assert(/Animated\.timing\(slide, \{[\s\S]*?useNativeDriver: true/.test(confirm), 'the strip is not moved by the native driver');
    assert(!/useNativeDriver: false/.test(flow), 'something here is animated on the JavaScript thread');
    const reel = flow.slice(flow.indexOf("if (stage === 'reel' && prize)"), flow.indexOf('if (!prize) return null;'));
    assert(/translateX: slide\.interpolate/.test(reel), 'the strip does not slide by a transform');
    assert(!/setInterval|requestAnimationFrame|addListener/.test(flow.slice(flow.indexOf('export function MysteryBoxFlow'))), 'the slide is driven a frame at a time');
  });

  test('a tap skips it, Reduce Motion skips it, and every sound comes from the sound module', () => {
    const reel = flow.slice(flow.indexOf("if (stage === 'reel' && prize)"), flow.indexOf('if (!prize) return null;'));
    assert(/onPress=\{finish\}/.test(reel) && /Tap to skip/.test(reel), 'the slide cannot be skipped');
    assert(/isReduceMotionEnabled\(\)/.test(flow), 'Reduce Motion still gets the long slide');
    /*
      As built, the flow borrowed three sounds the game had and this line
      held it to exactly those. David, the same day (14 Dec 2026): "The
      mystery boxes ... should have an opening animation." The opening
      has a sound made for it (playBoxOpen, tools/music/openings.py), so
      the list is four. Still held, as before: the list is exact, and the
      flow never loads or plays a sound file itself, so the slider and a
      muted game rule all of it (tests/shopShow.test.ts holds the rest).
    */
    assert(/import \{ playBoxOpen, playClick, playEquip, playPurchase \} from '\.\.\/audio\/sounds';/.test(flow), 'the flow reaches for a sound outside its four');
    assert(!/expo-audio|createAudioPlayer|require\([^)]*\.(mp3|wav|m4a)/.test(flow), 'the flow loads a sound file itself');
  });

  test('too few coins: the gentle words, and no Confirm', () => {
    const sheet = flow.slice(flow.indexOf("if (stage === 'sheet' || stage === 'odds')"), flow.indexOf("if (stage === 'reel' && prize)"));
    assert(/short === 0 \? \(/.test(sheet), 'Confirm shows whatever the coins');
    assert(/more \$\{short === 1 \? 'coin' : 'coins'\} to go/.test(sheet), 'a box that costs too much does not say how far off it is');
  });

  test('the prize can be put on from the result, and nothing asks for another go', () => {
    assert(/Use this one/.test(flow) && /onUse\(prize as/.test(flow), 'a die or battlefield cannot be put on from the result');
    const result = flow.slice(flow.indexOf('if (!prize) return null;'), flow.indexOf('function OddsList'));
    assert(!/confirm|openBox|again/i.test(result), 'the result offers another box');
  });

  test('the words are a family game\'s, in every file of the new Shop', () => {
    for (const file of [
      'src/demo/MysteryBoxes.tsx',
      'src/game/mysteryBox.ts',
      'src/game/dailySix.ts',
      'src/game/rarity.ts',
      'src/demo/StoreScreen.tsx',
      'src/demo/RarityTag.tsx',
    ]) {
      const words = code(file);
      for (const banned of [/loot ?box/i, /gambl/i, /\bspin/i, /jackpot/i, /\bbet\b/i, /casino/i, /slot machine/i, /lucky/i]) {
        assert(!banned.test(words), `${file} says ${banned}`);
      }
    }
    for (const box of BOXES) assert(box.name.length <= 12 && /Box$/.test(box.name), `${box.name} is not a short box name`);
  });

  test('the three boxes are the 3D ones, three pictures the same size', () => {
    const art = read('src/ui/BoxArt.tsx');
    const sizes = new Set<string>();
    for (const box of BOXES) {
      assert(art.includes(`assets/boxes/box-${box.id}.png`), `${box.id} has no picture`);
      const png = readFileSync(join(root, 'assets/boxes', `box-${box.id}.png`));
      assertEqual(png.subarray(1, 4).toString('latin1'), 'PNG', `${box.id} is not a PNG`);
      sizes.add(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
      assert(png.length < 150_000, `box-${box.id} is ${png.length} bytes`);
    }
    assertEqual(sizes.size, 1, `the pictures are different sizes (${[...sizes].join(', ')})`);
    assert(!/<Text/.test(art), 'a box is drawn with a question mark');
  });
});

suite('shop · where a coin item comes from, said truthfully', () => {
  test('a coin item that cannot be bought here names the boxes and the six, not a shelf', () => {
    const action = previewAction({ trophies: 0, coins: 99999, owned: false, unlocked: false, equipped: false, price: 425, canBuy: false });
    assertEqual(action.kind, 'in-store', 'must not offer to sell it');
    assertEqual(actionLabel(action), "In Mystery Boxes or Today's Six", 'the button');
    assertEqual(COIN_ITEM_HOW, "Mystery Boxes or Today's Six", 'the Index card');
    const bar = code('src/demo/ItemPreviewBar.tsx');
    assert(!/buy this one in the Shop/.test(bar), 'the preview still says it can be bought in the Shop');
    for (const file of ['src/game/itemPreview.ts', 'src/demo/ItemPreviewBar.tsx', 'src/demo/InventoryScreen.tsx', 'src/game/tutorial.ts', 'src/game/quests.ts', 'src/game/rewardInfo.ts']) {
      assert(!/In the Shop for|[Bb]uy (it|this one|them) in the Shop/.test(code(file)), `${file} still sends a player to a shelf that is gone`);
    }
  });
});

suite('shop · the prices, raised', () => {
  test('every coin price is a tidy number, and what wins buy is written down', () => {
    for (const item of COIN_ITEMS) assert(item.price % 25 === 0, `${item.key} costs ${item.price}`);
    // No two things in the game cost the same, a dice and a battlefield
    // included: a price names one item.
    const byPrice = new Map<number, string>();
    for (const item of COIN_ITEMS) {
      assert(!byPrice.has(item.price), `${item.key} and ${byPrice.get(item.price)} both cost ${item.price}`);
      byPrice.set(item.price, item.key);
    }
    const dice = COIN_ITEMS.filter((i) => i.kind === 'dice');
    const arenas = COIN_ITEMS.filter((i) => i.kind === 'arena');
    assertEqual(Math.min(...dice.map((i) => i.price)), 350, 'the cheapest die');
    assertEqual(Math.max(...dice.map((i) => i.price)), 2250, 'the dearest die');
    assertEqual(Math.min(...arenas.map((i) => i.price)), 1250, 'the cheapest battlefield');
    assertEqual(Math.max(...arenas.map((i) => i.price)), 5400, 'the dearest battlefield');
    // What a retired die was bought for is what is paid back: not raised.
    assertEqual(RETIRED_DICE_REFUNDS.baseball, 480, 'a refund moved with the prices');
    const easy = averageOf(COIN_REWARDS.easy.win);
    const hard = averageOf(COIN_REWARDS.hard.win);
    for (const r of RARITIES) {
      const of = COIN_ITEMS.filter((i) => i.rarity === r);
      const lo = Math.min(...of.map((i) => i.price));
      const hi = Math.max(...of.map((i) => i.price));
      note(`${r}: ${of.length} coin items, ${lo} to ${hi} coins: ${Math.ceil(lo / easy)} to ${Math.ceil(hi / easy)} Easy wins, ${Math.ceil(lo / hard)} to ${Math.ceil(hi / hard)} Hard wins`);
    }
    // The first die is still a modest run of wins away, and the cheapest
    // box is about the same.
    assert(Math.ceil(350 / averageOf(COIN_REWARDS.medium.win)) <= 10, 'the cheapest die is too far away');
    assert(BOXES[0].price <= 450, 'the cheapest box is dearer than the cheapest dice');
    // The free chest cannot pay for a box by itself in under a week.
    const chest = CHEST_PRIZES.reduce((s, p) => s + p.coins * p.chance, 0) / 100;
    assert(BOXES[0].price / chest >= 7, 'the free chest buys a box too often');
  });

  test('the fourteen that joined the shelf on 14 Dec 2026 are on the raised scale, by the same rule', () => {
    // Ten dice and four battlefields, built at the old prices and raised
    // like the rest. Their rarity is read off the price, as every coin
    // item's is: nothing here is a second way of deciding it.
    // Six of the fourteen moved overnight when thirty-one more arrived
    // (the next test): the Cactus and the Sprinkles came down 25 and 50
    // to leave 1,275 to a battlefield, and the four battlefields moved
    // with the whole battlefield shelf (respaced again on 15 Dec 2026 when
    // the ladder rule became "steps never shrink": see screen.test.ts).
    const joined: Record<string, [number, Rarity]> = {
      dalmatian: [550, 'common'],
      checkered: [650, 'common'],
      patchwork: [675, 'common'],
      ladybug: [800, 'common'],
      popcorn: [1075, 'rare'],
      cactus: [1200, 'rare'],
      sprinkles: [1225, 'rare'],
      panda: [1425, 'rare'],
      sushi: [1600, 'epic'],
      treasuremap: [2050, 'legendary'],
      'arena:minigolf': [1625, 'common'],
      'arena:campsite': [2550, 'rare'],
      'arena:treehouse': [3850, 'epic'],
      'arena:speedway': [4600, 'epic'],
    };
    for (const [key, [price, rarity]] of Object.entries(joined)) {
      const item = COIN_ITEMS.find((i) => i.key === key);
      assert(!!item, `${key} is not a coin item`);
      assertEqual(item!.price, price, `${key} has another price`);
      assertEqual(item!.rarity, rarity, `${key} has another rarity`);
    }
  });

  test('the thirty-one that joined overnight on 14 Dec 2026: fifteen dice, ten battlefields and six holiday dice, priced in one pass', () => {
    // Each took a price nothing else had, in the order it was built in.
    // Rarity is read off the price by the one rule (rarity.ts).
    const joined: Record<string, [number, Rarity]> = {
      rubberduck: [750, 'common'],
      pretzel: [825, 'common'],
      flamingo: [875, 'common'],
      crayon: [925, 'rare'],
      avocado: [1000, 'rare'],
      toyblocks: [1050, 'rare'],
      koala: [1450, 'rare'],
      taco: [1550, 'rare'],
      fox: [1725, 'epic'],
      pancakes: [1875, 'epic'],
      robot: [1925, 'epic'],
      owl: [1975, 'epic'],
      penguin: [2125, 'legendary'],
      icecream: [2175, 'legendary'],
      rocket: [2225, 'legendary'],
      'arena:bakery': [1500, 'common'],
      'arena:skatepark': [1775, 'common'],
      'arena:hedgemaze': [2150, 'rare'],
      'arena:aquarium': [2350, 'rare'],
      'arena:swimmingpool': [2750, 'rare'],
      'arena:trainstation': [2950, 'rare'],
      'arena:constructionsite': [3400, 'epic'],
      'arena:bowlingalley': [3625, 'epic'],
      'arena:arcade': [4350, 'epic'],
      'arena:icerink': [4850, 'epic'],
    };
    for (const [key, [price, rarity]] of Object.entries(joined)) {
      const item = COIN_ITEMS.find((i) => i.key === key);
      assert(!!item, `${key} is not a coin item`);
      assertEqual(item!.price, price, `${key} has another price`);
      assertEqual(item!.rarity, rarity, `${key} has another rarity`);
    }
    // The holiday dice: a price and a rarity like any dice, and never a
    // coin item (holidays.ts). Fireworks is the dearest of the six.
    const holiday: Record<string, [number, Rarity]> = {
      stars: [1125, 'rare'],
      luckyclover: [1525, 'rare'],
      pumpkin: [1575, 'rare'],
      easteregg: [1675, 'epic'],
      sweetheart: [1825, 'epic'],
      fireworks: [2000, 'legendary'],
    };
    const events = DICE_SKINS.filter((s) => s.event !== undefined);
    assertEqual(events.map((s) => s.id).sort().join(','), Object.keys(holiday).sort().join(','), 'the holiday dice');
    for (const skin of events) {
      assert(!COIN_ITEMS.some((i) => i.key === skin.id), `${skin.id} is a coin item`);
      assertEqual(skin.price, holiday[skin.id][0], `${skin.id} has another price`);
      assertEqual(dieRarity(skin.id), holiday[skin.id][1], `${skin.id} has another rarity`);
      assert(skin.price! <= holiday.fireworks[0], `${skin.id} costs more than the Fireworks`);
    }
    // No price in the game names two things: coin dice, coin
    // battlefields and holiday dice together.
    const every = [...COIN_ITEMS.map((i) => i.price), ...events.map((s) => s.price!)];
    assertEqual(new Set(every).size, every.length, 'a holiday dice costs what something else costs');
    for (const skin of events) assert(skin.price! % 25 === 0, `${skin.id} costs ${skin.price}`);

    assertEqual(COIN_ITEMS.length, 82, 'the coin shelf is not 60 dice and 22 battlefields');
    assertEqual(COIN_ITEMS.filter((i) => i.kind === 'dice').length, 60, 'the dice on the shelf');
    assertEqual(rarityCounts(COIN_ITEMS).join(', '), '29, 25, 19, 9', 'the coin items by rarity');
    assertEqual(rarityCounts(RATED_ITEMS).join(', '), '57, 49, 40, 26', 'every item by rarity (24 Dec 2026: Seasons 9 to 13 added ten dice and ten battlefields, five to each rarity)');
    assertEqual(COIN_ITEMS.reduce((sum, i) => sum + i.price, 0), 138075, 'what the whole coin shelf costs');
  });
});
