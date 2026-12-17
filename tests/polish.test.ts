import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, suite, test } from './harness';
import { letteringKind, letteringSize, SMALLEST } from '../src/ui/lettering';
import { plainServerError } from '../src/game/serverWords';
import { chooseQuest, countQuestBattle, offersAt, type QuestDef } from '../src/game/quests';
import {
  applyMatchResult,
  isUnlocked,
  nextTier,
  resetProgressForTests,
  setTrophies,
  TIERS,
} from '../src/game/progress';
import { resolveItem } from '../src/game/prizes';
import { SEASON_ITEM_WORTH } from '../src/game/seasonPass';
import { actionLabel } from '../src/game/itemPreview';
import { changedTouchesOf, createSplitTouches, sampleOf, wholeVelocity, zoneAt } from '../src/game/splitTouch';
import { RESULT_GUARD_MS, resultTapCounts } from '../src/demo/resultGuard';

/**
 * David, 10 Dec 2026: "Make sure everything from every design to every
 * sentence to every mechanic is the best it can be. I don't want anything
 * to look like it was made by AI."
 *
 * What that pass changed, held here: the game's own lettering (and that
 * it can never break a phone that lacks it), two ways of cheating that
 * were closed, ladder items that are kept once won, and the server's
 * notes no longer reaching a player as they were written.
 */

const root = join(__dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
function walk(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = join(dir, name);
    return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
  });
}
const sources = [...walk('src'), 'App.tsx'].filter((f) => /\.tsx?$/.test(f));

suite('lettering · which words get it', () => {
  test('heavy words do, sentences do not', () => {
    assertEqual(letteringKind({ fontWeight: '900', fontSize: 22 }, false), 'display', 'a title');
    assertEqual(letteringKind({ fontWeight: '800', fontSize: 15 }, false), 'display', 'a button');
    assertEqual(letteringKind({ fontWeight: '700', fontSize: 15 }, false), null, 'a label');
    assertEqual(letteringKind({ fontWeight: '600', fontSize: 13 }, false), null, 'a sentence');
    assertEqual(letteringKind({ fontSize: 13 }, false), null, 'no weight at all');
    assertEqual(letteringKind(undefined, false), null, 'no style at all');
  });

  test('the clock keeps the phone\'s font, or its digits would shuffle', () => {
    assertEqual(
      letteringKind({ fontWeight: '900', fontSize: 20, fontVariant: ['tabular-nums'] }, false),
      null,
      'a ticking number was given uneven digits',
    );
  });

  test('small tags keep the phone\'s font', () => {
    assertEqual(letteringKind({ fontWeight: '800', fontSize: SMALLEST - 1 }, false), null, 'a tab label');
    assertEqual(letteringKind({ fontWeight: '800', fontSize: SMALLEST }, false), 'display', 'the cutoff itself');
  });

  test('a style that names its own font is left alone', () => {
    assertEqual(letteringKind({ fontWeight: '900', fontFamily: 'Courier' }, false), null, 'the crash text');
  });

  test('a lighter word inside a lettered one goes back to the phone\'s font', () => {
    assertEqual(letteringKind({ fontWeight: '600' }, true), 'plain', 'a nested sentence');
    assertEqual(letteringKind({ fontWeight: '900' }, true), 'display', 'a nested title');
    assertEqual(letteringKind({}, true), null, 'a nested word with no weight inherits');
    assertEqual(letteringKind({ fontWeight: '600' }, false), null, 'not nested: nothing is named');
  });

  test('it is set a little bigger, in half points', () => {
    assertEqual(letteringSize(20), 21.5, '20');
    assert(letteringSize(13) > 13 && letteringSize(13) < 15, '13');
  });
});

suite('lettering · it cannot hurt a phone that lacks it', () => {
  const font = read('src/ui/gameFont.ts');
  const code = font.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  test('the font and its licence are in the bundle', () => {
    assert(existsSync(join(root, 'assets/fonts/LilitaOne-Regular.ttf')), 'no font file');
    const licence = read('assets/fonts/LilitaOne-OFL.txt');
    assert(/SIL Open Font License, Version 1\.1/.test(licence), 'not the OFL');
    assert(/Reserved Font Name Lilita/.test(licence), 'not this font\'s licence');
  });

  test('expo-font is never imported: its own lookup throws at module scope', () => {
    for (const f of sources) {
      assert(!/from 'expo-font'|require\('expo-font'\)/.test(read(f)), `${f} imports expo-font`);
    }
  });

  test('the native module is looked up the way that returns null', () => {
    assert(/requireOptionalNativeModule\('ExpoFontLoader'\)/.test(code), 'not the optional lookup');
    assert(!/requireNativeModule\(/.test(code), 'the throwing lookup is in gameFont.ts');
    // Nothing native at module scope: every require is inside the loader.
    const top = code.slice(0, code.indexOf('export async function loadGameFont'));
    assert(!/require\(/.test(top), 'something is required at module scope');
    assert(/catch \{/.test(code), 'a failed load is not swallowed');
  });

  test('no style names the font: it is added only once it has loaded', () => {
    for (const f of sources) {
      if (f.endsWith('ui/Text.tsx') || f.endsWith('ui/gameFont.ts')) continue;
      const text = read(f);
      assert(!/LilitaOne|GAME_FONT/.test(text), `${f} names the lettering itself`);
    }
    const text = read('src/ui/Text.tsx');
    assert(/if \(!ready\) \{/.test(text), 'Text changes something before the font is there');
    assert(/fontWeight: 'normal'/.test(text), 'the lettering is asked for in bold, which Android swaps for the system font');
  });

  test('every screen draws its words through the game\'s Text', () => {
    // CrashScreen and ScreenRuler stay on react-native's: the first is
    // what shows when things have gone wrong, the second is a ruler.
    const own = new Set(['src/ui/Text.tsx', 'src/debug/CrashScreen.tsx', 'src/debug/ScreenRuler.tsx']);
    for (const f of sources.filter((s) => s.endsWith('.tsx') && !own.has(s))) {
      const m = read(f).match(/import\s*\{([^}]*)\}\s*from 'react-native';/);
      if (!m) continue;
      const names = m[1].split(',').map((n) => n.trim());
      assert(!names.includes('Text'), `${f} imports react-native's Text`);
    }
  });

  test('the app asks for it before the first frame', () => {
    assert(/void loadGameFont\(\);/.test(read('App.tsx')), 'nothing loads the font');
  });
});

suite('server notes · never shown as written', () => {
  test('the ones a player can reach are sentences', () => {
    assertEqual(plainServerError('cannot request from friends'), 'You two are already friends.', 'already friends');
    assertEqual(plainServerError('cannot request from pending'), 'They already asked you! Look under Wants to be your friend.', 'they asked first');
    assertEqual(plainServerError('friend list is full'), 'Your friends list is full.', 'full');
    assertEqual(plainServerError('Marc is not playing right now'), "Marc isn't playing right now.", 'not playing');
    assertEqual(plainServerError('too late — that challenge expired'), 'That challenge ran out.', 'expired');
    assertEqual(plainServerError('Busy right now — please try again shortly.'), "We're busy right now. Try again in a minute.", 'busy');
  });

  test('a log note becomes "That didn\'t work"', () => {
    for (const raw of ['not JSON', 'could not save that', 'which battle?', 'no such action', '', 'cannot accept from none']) {
      const said = plainServerError(raw);
      assert(/^That didn't work/.test(said), `"${raw}" came out as "${said}"`);
    }
  });

  test('a sentence written for a player passes, without a long dash', () => {
    assertEqual(plainServerError('Tell us a little more about what happened.'), 'Tell us a little more about what happened.', 'ours');
    for (const raw of ['cannot request from friends', 'too late — that challenge expired', 'Getting a lot of reports right now — please try again shortly.']) {
      assert(!plainServerError(raw).includes('—'), `"${raw}" kept its dash`);
    }
  });
});

suite('walking out of a battle · pays nothing', () => {
  const DAY = 24 * 60 * 60 * 1000;
  /** A day on which a quest of this kind is on offer, and the quest. */
  function offered(want: (q: QuestDef) => boolean): { now: number; def: QuestDef } {
    const start = Date.parse('2026-12-10T17:00:00Z');
    for (let d = 0; d < 400; d++) {
      const now = start + d * DAY;
      const def = offersAt(now).find(want);
      if (def) return { now, def };
    }
    throw new Error('no such quest in 400 days');
  }
  const battle = { difficulty: 'hard' as const, mode: 'classic' as const, freed: 4, splashed: false };

  test('it is not a battle played, and frees nobody', () => {
    const play = offered((q) => q.rule.kind === 'play' && !q.rule.mode);
    const chosen = chooseQuest(undefined, play.def.id, play.now)!;
    const left = countQuestBattle(chosen, { ...battle, outcome: 'lost', forfeit: true }, play.now);
    assertEqual(left.state?.progress ?? 0, 0, 'Leave battle counted as a battle played');
    const lost = countQuestBattle(chosen, { ...battle, outcome: 'lost' }, play.now);
    assertEqual(lost.state?.progress, 1, 'an honest loss still counts');

    const free = offered((q) => q.rule.kind === 'free');
    const freeing = chooseQuest(undefined, free.def.id, free.now)!;
    const walked = countQuestBattle(freeing, { ...battle, outcome: 'lost', forfeit: true }, free.now);
    assertEqual(walked.state?.progress ?? 0, 0, 'prisoners freed before leaving counted');
  });

  test('it still ends a winning streak', () => {
    const streak = offered((q) => q.rule.kind === 'streak');
    let state = chooseQuest(undefined, streak.def.id, streak.now)!;
    state = countQuestBattle(state, { ...battle, outcome: 'won' }, streak.now).state!;
    assertEqual(state.progress, 1, 'a win');
    state = countQuestBattle(state, { ...battle, outcome: 'lost', forfeit: true }, streak.now).state!;
    assertEqual(state.progress, 0, 'leaving kept the streak');
  });

  test('the screen pays no coins and no experience for it', () => {
    const screen = read('src/demo/DiceDemoScreen.tsx');
    assert(/walkedOutRef\.current = true;\s*finishRound\('lost'\);/.test(screen), 'Leave battle is not marked');
    assert(/const coins = walkedOut \? 0 : awardCoins\(/.test(screen), 'leaving pays coins');
    assert(/const xp = walkedOut \? 0 : battleXp\(/.test(screen), 'leaving pays experience');
    assert(/forfeit: walkedOut,/.test(screen), 'the quest is not told');
    // Read once and cleared, so the NEXT battle is paid.
    assert(/const walkedOut = walkedOutRef\.current;\s*walkedOutRef\.current = false;/.test(screen), 'the mark is never cleared');
  });
});

suite('the ladder · an item won is kept', () => {
  const rung = TIERS.find((t) => t.at >= 100)!;
  const lose = () => 0.999;

  test('a loss below a rung does not take it back, or announce it twice', () => {
    resetProgressForTests({ trophies: rung.at });
    assert(isUnlocked(rung.id, rung.at), 'not unlocked at its own rung');
    const lost = applyMatchResult(false, 'hard', 'classic', lose);
    assert(lost.trophies < rung.at, 'the loss did not drop below the rung');
    assert(isUnlocked(rung.id, lost.trophies), 'a loss locked it again');
    let unlockedAgain = false;
    let trophies = lost.trophies;
    for (let i = 0; i < 6 && trophies < rung.at + 60; i++) {
      const won = applyMatchResult(true, 'easy', 'classic', lose);
      trophies = won.trophies;
      if (won.newUnlocks.some((t) => t.id === rung.id)) unlockedAgain = true;
    }
    assert(trophies >= rung.at, 'never climbed back');
    assert(!unlockedAgain, 'climbing back over a rung unlocked it a second time');
  });

  test('"next" is the next one not yet won', () => {
    resetProgressForTests({ trophies: rung.at });
    const lost = applyMatchResult(false, 'hard', 'classic', lose);
    const next = nextTier(lost.trophies);
    assert(next !== null && next.at > rung.at, 'the bar points back at a rung already won');
  });

  test('an old save reads as having held what it holds', () => {
    resetProgressForTests({ trophies: 0 });
    assert(!isUnlocked(rung.id, 0), 'unlocked with no trophies');
  });

  test('the trophy code can still step down the ladder', () => {
    resetProgressForTests({ trophies: 0 });
    setTrophies(rung.at + 500);
    assert(isUnlocked(rung.id, rung.at + 500), 'the code did not unlock');
    const down = setTrophies(0);
    assert(!isUnlocked(rung.id, down.trophies), 'the code going down did not lock');
    resetProgressForTests();
  });
});

suite('small things that were wrong', () => {
  test('a second Gauntlet win really does pay coins for the Amethyst', () => {
    const amethyst = resolveItem({ kind: 'dice', id: 'amethyst' });
    assert(amethyst !== null, 'no Amethyst');
    assertEqual(amethyst!.coins, SEASON_ITEM_WORTH, '"you got coins for it instead" paid none');
  });

  test('one coin, one trophy', () => {
    assertEqual(actionLabel({ kind: 'unaffordable', price: 250, short: 1 }), '1 more coin to go', 'coin');
    assertEqual(actionLabel({ kind: 'unaffordable', price: 250, short: 2 }), '2 more coins to go', 'coins');
    assertEqual(actionLabel({ kind: 'locked', needTrophies: 40, short: 1 }), '1 more trophy to go', 'trophy');
  });

  test('the pause waits for dice already thrown', () => {
    const screen = read('src/demo/DiceDemoScreen.tsx');
    assert(/pausesBattle\(menuKind\) && !rolling\)/.test(screen), 'a throw lands in frozen time again');
  });
});

suite('split screen · each finger is its own', () => {
  const at = (x: number, y: number, t: number) => ({ x, y, t });

  test('a resting thumb does not take the other player\'s tap', () => {
    const touches = createSplitTouches();
    touches.start(1, at(200, 600, 0), zoneAt(600, 0, 800)); // Player 1 rests a thumb
    touches.start(2, at(200, 200, 50), zoneAt(200, 0, 800)); // Player 2 taps
    const tap = touches.end(2, at(200, 200, 120));
    assert(tap !== null, 'the second finger was not followed');
    assertEqual(tap!.zone, 0, 'the top player\'s tap was credited to the bottom');
    assertEqual(touches.count(), 1, 'the resting thumb was let go of');
  });

  test('one finger moving does not become the other finger\'s swipe', () => {
    const touches = createSplitTouches();
    touches.start(1, at(100, 600, 0), 1);
    touches.start(2, at(300, 200, 10), 0);
    for (let i = 1; i <= 5; i++) touches.move(2, at(300, 200 + i * 40, 10 + i * 10)); // a hard swipe
    const still = touches.end(1, at(100, 600, 70))!;
    const swipe = touches.end(2, at(300, 440, 80))!;
    const v = wholeVelocity(still.samples);
    assertEqual(Math.hypot(v.vx, v.vy), 0, 'a plain tap picked up somebody else\'s speed');
    assert(Math.hypot(wholeVelocity(swipe.samples).vx, wholeVelocity(swipe.samples).vy) > 1, 'the swipe lost its speed');
  });

  test('a touch belongs to the half it started in, and a lift nobody saw land is nothing', () => {
    assertEqual(zoneAt(399, 0, 800), 0, 'just above the middle');
    assertEqual(zoneAt(400, 0, 800), 1, 'the middle itself');
    assertEqual(zoneAt(450, 100, 800), 0, 'a screen that does not start at the top');
    const touches = createSplitTouches();
    assertEqual(touches.end(9, at(0, 0, 0)), null, 'a lift with no landing threw the dice');
    touches.start(1, at(10, 100, 0), 0);
    touches.move(1, at(10, 700, 50)); // wanders into the other half
    assertEqual(touches.end(1, at(10, 700, 60))!.zone, 0, 'a touch changed sides by moving');
  });

  test('the same touch counted twice is one touch', () => {
    // Grant and Start both report the first finger; End and Release the last.
    const touches = createSplitTouches();
    touches.start(1, at(0, 100, 0), 0);
    touches.start(1, at(0, 100, 0), 0);
    assert(touches.end(1, at(0, 100, 30)) !== null, 'the first lift');
    assertEqual(touches.end(1, at(0, 100, 30)), null, 'the second lift threw again');
  });

  test('the screen has ONE touch handler, on the view that holds both halves', () => {
    const screen = read('src/demo/TwoPlayerScreen.tsx');
    assert(!/PanResponder\.create/.test(screen), 'a half has its own handler again, and one finger locks the other player out');
    assert(/onResponderStart=\{touchStart\}/.test(screen) && /onResponderEnd=\{touchEnd\}/.test(screen), 'fingers after the first are not followed');
    assert(/onResponderTerminationRequest=\{\(\) => false\}/.test(screen), 'a throw can be stolen mid-flick');
    assert(/if \(!done \|\| phaseRef\.current !== 'battle'\) continue;/.test(screen), 'a tap outside the battle throws');
  });

  /*
    David, 11 Dec 2026, of v1.189.0 on his phone: "In split screen, both
    players cannot throw at the same time". What a phone does that the
    browser proof did not: these four hold each of them.
  */
  const raw = (identifier: number, pageY: number, timestamp: number) => ({ identifier, pageX: 200, pageY, timestamp });

  test('two fingers landing in ONE event are both followed', () => {
    // React Native on a phone: top-level fields are the first finger only.
    const event = { ...raw(1, 600, 10), changedTouches: [raw(1, 600, 10), raw(2, 200, 10)] };
    const touches = createSplitTouches();
    for (const t of changedTouchesOf(event)) touches.start(t.identifier, sampleOf(t), zoneAt(t.pageY, 0, 800));
    assertEqual(touches.count(), 2, 'the second finger of a double landing was never seen');
    const lift = { ...raw(1, 600, 90), changedTouches: [raw(1, 600, 90), raw(2, 200, 90)] };
    const thrown = changedTouchesOf(lift).map((t) => touches.end(t.identifier, sampleOf(t))?.zone);
    assertEqual(thrown.join(','), '1,0', 'two fingers lifting together did not both throw');
  });

  test('an event with no list is still one finger', () => {
    assertEqual(changedTouchesOf(raw(7, 100, 5)).length, 1, 'no changedTouches');
    assertEqual(changedTouchesOf({ ...raw(7, 100, 5), changedTouches: [] }).length, 1, 'an empty list');
  });

  test('the same event delivered twice is one landing, one move and one throw', () => {
    // Once for each view a changed finger is on (RCTSurfaceTouchHandler).
    const touches = createSplitTouches();
    const down = [raw(1, 600, 10), raw(2, 200, 10)];
    for (let delivery = 0; delivery < 2; delivery++) {
      for (const t of down) touches.start(t.identifier, sampleOf(t), zoneAt(t.pageY, 0, 800));
    }
    const moved = raw(1, 560, 40);
    touches.move(1, sampleOf(moved));
    touches.move(1, sampleOf(moved));
    let throws = 0;
    let kept = 0;
    for (let delivery = 0; delivery < 2; delivery++) {
      for (const t of [raw(1, 520, 70), raw(2, 200, 70)]) {
        const done = touches.end(t.identifier, sampleOf(t));
        if (!done) continue;
        throws++;
        if (done.zone === 1) kept = done.samples.length;
      }
    }
    assertEqual(throws, 2, 'a repeated delivery threw twice, or not at all');
    assertEqual(kept, 3, 'a repeated move was kept twice');
  });

  test('the views over the boards are really there, and the canvas claims no touch', () => {
    const screen = read('src/demo/TwoPlayerScreen.tsx');
    assert(
      /<View style=\{StyleSheet\.absoluteFill\} collapsable=\{false\} \/>/.test(screen),
      'the view over the canvas can be left out by the phone again, and the canvas takes the touch',
    );
    const canvas = screen.slice(screen.indexOf('<Canvas'), screen.indexOf('frameloop={'));
    assert(/pointerEvents="none"/.test(canvas), 'the 3D canvas claims touches before the screen is asked');
    assert(!/nativeEvent\.identifier|nativeEvent\.pageY/.test(screen), 'the screen reads only the first finger of an event');
    assert((screen.match(/changedTouchesOf\(event\.nativeEvent\)/g) ?? []).length === 3, 'a handler does not walk every finger');
  });
});

suite('result screens · buttons wait a beat', () => {
  test('a tap in the first moments is not a press', () => {
    assert(!resultTapCounts(1000, 1000 + RESULT_GUARD_MS - 1), 'a tap landed straight through');
    assert(resultTapCounts(1000, 1000 + RESULT_GUARD_MS), 'the buttons never wake up');
    assert(RESULT_GUARD_MS >= 500 && RESULT_GUARD_MS <= 1000, 'long enough to stop a tapping finger, short enough not to be noticed');
  });

  test('both result screens use it', () => {
    const one = read('src/demo/DiceDemoScreen.tsx');
    assert(/onPress=\{resultGuard\(quitToMenu\)\}/.test(one), 'Home is live at once');
    assert(/onPress=\{resultGuard\(\(\) => startCountdown\('again'\)\)\}/.test(one), 'Play again is live at once');
    assert((one.match(/onDifficulty=\{resultGuard\(pickDifficulty\)\}/g) ?? []).length === 3, 'a difficulty chip on a result is live at once');
    const two = read('src/demo/TwoPlayerScreen.tsx');
    assert(/onPress=\{guard\(onRematch\)\}/.test(two) && /onPress=\{guard\(onExitToMenu\)\}/.test(two), 'the split-screen result is live at once');
  });
});

suite('dice · two fixes', () => {
  const scene = read('src/demo/DiceScene.tsx');
  test('the target spot is told where each COLOUR is lying', () => {
    assert(/\[\.\.\.diceBodies\]\s*\.sort\(\(a, b\) => a\.position\.x - b\.position\.x\)/.test(scene), 'resting places are in body order while colours are left to right');
  });
  test('a fished-out die is not put down inside the other one', () => {
    assert(/clearOf\(own\) >= TUNING\.dieSize \* 1\.5/.test(scene), 'the die goes back to its spot whoever is lying there');
  });
});
