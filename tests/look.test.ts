import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, note, suite, test } from './harness';
import { NATIVE_GROUND, THEME } from '../src/ui/theme';

/**
 * Game Night, and not Paper & Ink.
 *
 * David, 8 Dec 2026: "Make the UI look less AI and more like it was made
 * by a human. There's a style that people have begun to recognize as
 * being made by AI." The style in question was this game's own: a cream
 * ground, a black outline and a hard black shadow on every box, one
 * burnt-orange button. These hold the three things that replaced it, so
 * a later change cannot drift back one border at a time.
 */

const root = join(__dirname, '..');
const files = ['src/demo', 'src/ui', 'src/debug'].flatMap((dir) =>
  readdirSync(join(root, dir))
    .filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'))
    .map((f) => join(dir, f)),
);
const read = (f: string) => readFileSync(join(root, f), 'utf8');

const srgb = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const rgb = (hex: string) => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a) + 0.05, lum(b) + 0.05].sort((x, y) => y - x);
  return hi / lo;
};

suite('look · Game Night', () => {
  test('nothing is outlined in ink', () => {
    for (const f of files) {
      const source = read(f);
      const at = source.search(/border(?:Top|Bottom|Left|Right)?Color: THEME\.ink\b/);
      assert(
        at === -1,
        `${f} draws a border in ink again: ${source.slice(at, at + 40).trim()}. A card has a lip in its own colour (lipOf), never a black line`,
      );
    }
  });

  test('the ground is a colour, and nothing in the game is paper-coloured', () => {
    assert(lum(THEME.ground) < 0.2, 'the ground is pale again');
    assert(THEME.ground.toLowerCase() !== NATIVE_GROUND.toLowerCase(), 'the ground is the old paper');
    for (const f of files) {
      if (f.endsWith('theme.ts') || f.endsWith('ScreenRuler.tsx')) continue;
      const source = read(f);
      assert(
        !/fdf6ec|253,\s*246,\s*236/i.test(source),
        `${f} paints the old paper colour by hand`,
      );
    }
  });

  test('every pair of text and ground the theme promises can be read', () => {
    const pairs: [string, string, string, number][] = [
      ['white on the ground', THEME.onGround, THEME.ground, 4.5],
      ['soft text on the ground', THEME.onGroundSoft, THEME.ground, 4.5],
      ['white on the bar', THEME.onGround, THEME.groundDeep, 4.5],
      ['soft text on the bar', THEME.onGroundSoft, THEME.groundDeep, 4.5],
      ['gold on the bar', THEME.gold, THEME.groundDeep, 4.5],
      ['white on the green button', THEME.onAccent, THEME.accent, 4.5],
      ['ink on gold', THEME.onGold, THEME.gold, 4.5],
      ['ink on a card', THEME.ink, THEME.surface, 4.5],
      ['ink on a tile', THEME.ink, THEME.tile, 4.5],
      ['ink on a track', THEME.ink, THEME.sunk, 4.5],
      ['ink on the pale gold card', THEME.ink, THEME.goldWash, 4.5],
      ['green words on a card', THEME.accent, THEME.surface, 4.5],
      ['green words on a tile', THEME.accent, THEME.tile, 4.5],
      // Edges only have to be seen, not read.
      ['a white card against its lip', THEME.surface, THEME.edge, 1.5],
      ['the green button against its lip', THEME.accent, THEME.accentLip, 1.5],
      ['gold against its lip', THEME.gold, THEME.goldLip, 1.5],
    ];
    for (const [what, fg, bg, floor] of pairs) {
      const ratio = contrast(fg, bg);
      note(`${what}: ${ratio.toFixed(2)}:1`);
      assert(ratio >= floor, `${what} is ${ratio.toFixed(2)}:1, under ${floor}:1`);
    }
    // inkSoft and inkFaint are ink at 70% and 66%: solved on the track,
    // the darkest surface dark text sits on.
    const mix = (a: number) =>
      '#' +
      rgb(THEME.ink)
        .map((v, i) => Math.round(v * a + rgb(THEME.sunk)[i] * (1 - a)).toString(16).padStart(2, '0'))
        .join('');
    for (const [name, alpha] of [['inkSoft', 0.7], ['inkFaint', 0.66]] as const) {
      const ratio = contrast(mix(alpha), THEME.sunk);
      note(`${name} on a track: ${ratio.toFixed(2)}:1`);
      assert(ratio >= 4.5, `${name} on a track is ${ratio.toFixed(2)}:1`);
    }
  });

  test('the icons are still drawn in ink, on light surfaces', () => {
    /*
      David: "Keep the icons and their colors we already have at the
      bottom. Keep the coin, trophy, and game mode icons we already
      have." They are drawn for a light background, so the trophy and
      coin pills and the mode tiles stay light.
    */
    assert(/color = THEME\.ink/.test(read('src/ui/Icon.tsx')), 'the icons are no longer drawn in ink');
    assert(THEME.ink === '#1d1a2e', 'the ink the icons are drawn in has changed');
    /*
      The bar itself went blue on 9 Dec 2026 ("You can do the blue
      background on the bottom, I just wanted the icons to be what they
      were before and in color"). Same drawings, same colours; the line
      is ink on the chosen tab's gold tile and white on the blue, where
      ink cannot be seen.
    */
    const nav = read('src/demo/BottomNav.tsx');
    assert(/bar: \{[^}]*backgroundColor: THEME\.groundDeep/s.test(nav), 'the bottom bar is not blue');
    assert(
      /<tab\.Icon size=\{21\} color=\{on \? THEME\.ink : THEME\.onGround\} \/>/.test(nav),
      'the bar\'s icons are not drawn in a line that shows on the blue',
    );
    assert(/BagIcon|CrateIcon|BracketIcon|RanksIcon/.test(nav), 'the bar is not using the game\'s own icons');
    const hud = read('src/demo/StatsHud.tsx');
    assert(/pill: \{[^}]*backgroundColor: THEME\.surface/s.test(hud), 'the trophy and coin pills are not light');
    const home = read('src/demo/HomeMenu.tsx');
    assert(/mode: \{[^}]*backgroundColor: THEME\.surface/s.test(home), 'a mode tile is not light');
    assert(/modeOn: \{[^}]*backgroundColor: THEME\.gold/s.test(home), 'the chosen mode is not gold');
  });
});
