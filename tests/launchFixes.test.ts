/**
 * The three fixes from the launch plan, 11 Dec 2026 (David): Easy's
 * slower rival, a name an Android player can type, and the real-money
 * shelf moved up the Shop. Easy's pace is checked in game.test.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, suite, test } from './harness';
import { checkTypedName, NAME_MAX } from '../src/game/nameFilter';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

suite('launch fixes · typed names', () => {
  test('ordinary names are kept as typed', () => {
    for (const n of ['Marc', 'Grandma Sue', 'Bob', 'José', 'Mary-Kate', "O'Neil", 'AJ 2']) {
      const r = checkTypedName(n);
      assert(r.ok, `${n} was refused`);
      if (r.ok) assertEqual(r.name, n, 'the name was changed');
    }
  });

  test('names that merely contain a short blocked word are not refused', () => {
    for (const n of ['Cassie', 'Hellen', 'Dickens', 'Essex', 'Hancock', 'Arsenal', 'Grape', 'Spice', 'Scott', 'Basset']) {
      assert(checkTypedName(n).ok, `${n} was refused`);
    }
  });

  test('rude words are refused, disguised or not', () => {
    for (const n of ['sh1t', 'S.H.I.T', 'shiiiit', 'big ass', 'Kill Bill', 'f u c k']) {
      assert(!checkTypedName(n).ok, `${n} got through`);
    }
  });

  test('the shape of a name is checked', () => {
    assert(!checkTypedName('x').ok, 'one letter got through');
    assert(!checkTypedName('a'.repeat(NAME_MAX + 1)).ok, 'an over-long name got through');
    assert(!checkTypedName('1234').ok, 'a name with no letters got through');
    assert(!checkTypedName('New Player').ok, 'the default name was accepted as typed');
    assert(!checkTypedName('<script>').ok, 'markup got through');
    const r = checkTypedName('  Amy   Lou ');
    assert(r.ok && r.name === 'Amy Lou', 'spaces are not tidied');
  });

  test('only a player Game Center has not named can type one', () => {
    const id = read('src/game/playerIdentity.ts');
    assert(/if \(me\.signedIn\) return null;/.test(id), 'a Game Center name can be overwritten');
    assert(/checkTypedName\(typed\)/.test(id), 'the name is saved without being checked');
    const fs = read('src/demo/FriendsScreen.tsx');
    assert(/\{!who\.signedIn && \(/.test(fs), 'the name box shows for signed-in players');
    assert(/void pushProfile\(next, stats\)/.test(fs), 'a new name never reaches friends');
  });
});

suite('launch fixes · the Shop', () => {
  test('the real-money shelf stays last, below the boxes and the six', () => {
    // v1.192.0 moved it under the chest; David moved it back the same day
    // ("it feels like we're being money hungry").
    const shop = read('src/demo/StoreScreen.tsx');
    const chest = shop.indexOf('<DailyChestCard');
    const money = shop.indexOf('>WITH REAL MONEY<');
    // The coin shelves are Mystery Boxes and Today's Six since 14 Dec 2026.
    const dice = shop.indexOf('>MYSTERY BOXES<');
    const fields = shop.indexOf(">TODAY'S SIX<");
    assert(chest > 0 && money > 0 && dice > 0 && fields > 0, 'a section is missing');
    assert(money > dice && money > fields, 'the real-money shelf is above the coin shelves again');
  });
});

suite('wording · the game says dice, never die', () => {
  test('no message a player reads uses the word "die"', () => {
    // David, 14 Dec 2026: "change die to say dice because die sounds too
    // much like die as in death. i would rather it not say die anywhere
    // in the game". Code and comments may; words on screen may not.
    const { ARENA_THEMES } = require('../src/arena/themeData');
    const { OBSTACLE_LOOKS } = require('../src/arena/obstacleLooks');
    const { ITEM_BLURBS } = require('../src/game/itemBlurbs');
    const said: string[] = [];
    const walk = (v: unknown, at: string) => {
      if (typeof v === 'string') {
        if (/\bdie\b/i.test(v) && /\s/.test(v)) said.push(`${at}: ${v}`);
      } else if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, `${at}.${k}`);
      }
    };
    walk(ARENA_THEMES, 'themes');
    walk(OBSTACLE_LOOKS, 'obstacles');
    walk(ITEM_BLURBS, 'blurbs');
    walk(require('../src/game/quests'), 'quests');
    walk(require('../src/game/rewardInfo'), 'rewardInfo');
    assertEqual(said.join(' | '), '', 'a sentence still says "die"');
    // And the screens: text between tags, and quoted sentences.
    const fs = require('node:fs');
    const path = require('node:path');
    const bad: string[] = [];
    for (const dir of ['src/demo', 'src/ui']) {
      for (const f of fs.readdirSync(path.join(root, dir))) {
        if (!/\.tsx?$/.test(f)) continue;
        const lines = fs.readFileSync(path.join(root, dir, f), 'utf8').split('\n');
        let inComment = false;
        lines.forEach((line: string, i: number) => {
          const t = line.trim();
          if (t.startsWith('/*') || t.startsWith('{/*')) inComment = !t.includes('*/');
          else if (inComment) { if (t.includes('*/')) inComment = false; return; }
          if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('{/*')) return;
          const shown = [...line.matchAll(/>([^<>{}]+)</g)].map((m) => m[1])
            .concat([...line.matchAll(/['"`]([^'"`]*\s[^'"`]*)['"`]/g)].map((m) => m[1]));
          if (shown.some((x) => /\bdie\b/i.test(x))) bad.push(`${dir}/${f}:${i + 1}`);
        });
      }
    }
    assertEqual(bad.join(', '), '', 'a screen still says "die"');
  });
});

