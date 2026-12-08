import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { MENU_BUTTON_SIZE, MENU_GAP, MIN_SCALE, scoreboardFit } from '../src/game/scoreboardFit';
import { hudFrame } from '../src/game/safeAreaRules';

/**
 * The battle scoreboard never runs under the round menu button.
 *
 * David, 3 Dec 2026, from the App Store download: the menu circle sat on
 * "YOU" at normal size, and with the phone magnified it also covered the
 * score and pushed the opponent's dots off the right edge.
 */

// iPhone widths in points: SE / Display Zoom (Zoomed) on any phone = 320,
// mini and 8 = 375, 15/16 = 393, 16 Pro = 402, Plus / Pro Max = 430-440.
const WIDTHS = [320, 375, 390, 393, 402, 430, 440];
// The bar measured at its widest (1 Nov 2026: 336pt with the clock and
// the longest opponent name), then as larger text makes it.
const NATURALS = [300, 336, 380, 440];
const PORTRAIT = hudFrame({ top: 59, bottom: 34, left: 0, right: 0 });

suite('scoreboard · never under the menu button', () => {
  test('on every width and bar size, the bar starts right of the button', () => {
    for (const w of WIDTHS) {
      for (const natural of NATURALS) {
        const fit = scoreboardFit({ screenWidth: w, natural, hudLeft: PORTRAIT.left, hudRight: PORTRAIT.right });
        const buttonEnd = PORTRAIT.left + MENU_BUTTON_SIZE;
        assert(
          fit.left >= buttonEnd + MENU_GAP,
          `${w}pt screen, ${natural}pt bar: starts at ${fit.left}, button ends at ${buttonEnd}`,
        );
      }
    }
  });

  test('it stays on screen whenever it can be read', () => {
    for (const w of WIDTHS) {
      for (const natural of NATURALS) {
        const fit = scoreboardFit({ screenWidth: w, natural, hudLeft: PORTRAIT.left, hudRight: PORTRAIT.right });
        const right = fit.left + natural * fit.scale;
        if (fit.scale > MIN_SCALE) {
          assert(
            right <= w - PORTRAIT.right + 0.5,
            `${w}pt screen, ${natural}pt bar: ends at ${right.toFixed(1)}, past the ${w - PORTRAIT.right}pt margin`,
          );
        }
      }
    }
  });

  test('the magnified case from the screenshot fits, and is not shrunk to nothing', () => {
    // Display Zoom gives a 320pt-wide screen; larger text grows the bar.
    const fit = scoreboardFit({ screenWidth: 320, natural: 336, hudLeft: PORTRAIT.left, hudRight: PORTRAIT.right });
    assert(fit.scale >= MIN_SCALE && fit.scale < 1, `scale ${fit.scale}`);
    note(`320pt, zoomed: scale ${fit.scale.toFixed(2)}, starting at ${fit.left}pt`);
  });

  test('when there is room, it is centred at full size, exactly as before', () => {
    const fit = scoreboardFit({ screenWidth: 440, natural: 280, hudLeft: PORTRAIT.left, hudRight: PORTRAIT.right });
    assertEqual(fit.scale, 1, 'shrunk although it fits');
    assertEqual(fit.left, (440 - 280) / 2, 'not centred although it fits');
  });

  test('never smaller than the floor, and never larger than its own size', () => {
    for (const natural of [1, 50, 336, 2000]) {
      const fit = scoreboardFit({ screenWidth: 320, natural, hudLeft: 18, hudRight: 18 });
      assert(fit.scale <= 1 && fit.scale >= MIN_SCALE, `scale ${fit.scale} for ${natural}pt`);
    }
  });

  test('before it is measured, it does not divide by zero', () => {
    const fit = scoreboardFit({ screenWidth: 393, natural: 0, hudLeft: 18, hudRight: 18 });
    assertEqual(fit.scale, 1, 'unmeasured bar was scaled');
    assert(Number.isFinite(fit.left), 'left is not a number');
  });
});

suite('scoreboard · the screen uses the fit', () => {
  const screen = readFileSync(join(__dirname, '..', 'src', 'demo', 'DiceDemoScreen.tsx'), 'utf8');
  test('the battle scoreboard is placed by scoreboardFit, not centred on its own', () => {
    assert(/scoreboardFit\(\{/.test(screen), 'DiceDemoScreen does not call scoreboardFit');
    assert(/translateX: scoreFit\.left/.test(screen), 'the scoreboard is not moved by the fit');
    assert(/scale: scoreFit\.scale/.test(screen), 'the scoreboard is not scaled by the fit');
    const block = screen.slice(screen.indexOf('  scoreboard: {'), screen.indexOf('  scoreSide: {'));
    assert(!/alignSelf: 'center'/.test(block), 'the scoreboard centres itself again, ignoring the button');
  });
});
