import { readFileSync } from 'node:fs';
import { COLOR_SYMBOLS } from '../src/game/colorblind';
import { assert, assertEqual, note, suite, test } from './harness';
import { ICON, THEME } from '../src/ui/theme';
import { PRISONER_COLORS } from '../src/game/colors';

/**
 * The drawn icon set.
 *
 * Two things David asked for on 24 Aug 2026 are guarded here, because
 * both are the kind of thing that looks fine in a diff and wrong on a
 * phone: the Cups tab and the trophy count must not be one picture, and
 * a coloured icon must still read as a drawing rather than a blob.
 */

const SOURCE = readFileSync('src/ui/Icon.tsx', 'utf8');
const NAV = readFileSync('src/demo/BottomNav.tsx', 'utf8');

/**
 * The file with every comment stripped.
 *
 * Slicing "the trophy" as the text between two `export function` lines
 * swallows the NEXT icon's doc comment, which is how the first version of
 * the test below decided the trophy had grown a ribbon: the word was in
 * the medal's prose, four lines above `export function MedalIcon`. These
 * tests are about what is DRAWN, so they read code and nothing else.
 */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

/**
 * The body of one icon, comments already gone. `next` is the icon that
 * follows it in the file, or null for the last one.
 */
function drawingOf(icon: string, next: string | null): string {
  const start = CODE.indexOf(`export function ${icon}`);
  assert(start >= 0, `${icon} is gone`);
  /*
    `next` used to be the only way to find the end, and `null` meant
    "this one is last in the file". That broke silently on 10 Sep 2026
    when six new icons were added after ChevronIcon: the slice ran to the
    end of the file and swept up drawings belonging to other icons.

    So null now means "to the next export, whatever it is", which is what
    every caller actually wanted. Naming a `next` still works and still
    asserts the order, for the tests that care about it.
  */
  if (next === null) {
    const after = CODE.indexOf('export function ', start + 1);
    return after > start ? CODE.slice(start, after) : CODE.slice(start);
  }
  const end = CODE.indexOf(`export function ${next}`);
  assert(end > start, `${next} no longer follows ${icon}`);
  return CODE.slice(start, end);
}

/** WCAG relative luminance, for contrast between two solid colours. */
function lum(hex: string): number {
  const h = hex.replace('#', '');
  const part = (i: number) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(0) + 0.7152 * part(2) + 0.0722 * part(4);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a) + 0.05, lum(b) + 0.05].sort((x, y) => y - x);
  return hi / lo;
}

suite('icons · Cups and trophies are different pictures', () => {
  test('the Cups tab does not use the trophy', () => {
    /*
      Both were TrophyIcon. A player seeing a trophy could not tell
      whether it meant "your trophies" or "the Cups tab" — one drawing
      answering two different questions.
    */
    const cups = /\{ id: 'cups'[^}]*Icon: (\w+) \}/.exec(NAV);
    assert(cups !== null, 'the Cups tab is gone from the bar');
    assertEqual(cups![1], 'BracketIcon', 'Cups is back on an award drawing');
    assert(
      !/Icon: TrophyIcon/.test(NAV),
      'the trophy is being used as a tab icon again',
    );
  });

  test('the bracket and the trophy share no geometry at all', () => {
    /*
      Not just different names. Cups was a trophy, then a MEDAL, and both
      times David said it still looked the same — because a cup and a
      medal are both "round object, outlined, centred" once they are 21
      pixels wide. The rule now is stronger than "a different award": the
      Cups icon must be made of LINES where the trophy is made of filled
      masses, so the two cannot converge again.
    */
    const trophy = drawingOf('TrophyIcon', 'BracketIcon');
    const bracket = drawingOf('BracketIcon', 'RanksIcon');

    // The trophy is a body: a bowl, a stem and a foot, all filled.
    const fills = (body: string) => (body.match(/backgroundColor: fill/g) ?? []).length;
    assert(fills(trophy) >= 3, 'the trophy is no longer a filled gold cup');
    assert(
      /borderBottomLeftRadius/.test(trophy),
      'the trophy lost the rounded underside of its bowl',
    );

    // The bracket is a diagram: thin bars, and only ONE filled thing —
    // the champion at the end of it.
    assert(fills(bracket) <= 1, 'the bracket has grown filled masses like a cup');
    assert(
      !/borderBottomLeftRadius/.test(bracket),
      'the bracket has grown a bowl',
    );
    // Its lines run the full width; a cup never does.
    assert(
      /xJoin/.test(bracket) && /xOut/.test(bracket),
      'the bracket no longer runs across the box',
    );
  });

  test('the bracket is drawn in ink only', () => {
    /*
      David asked on 25 Aug 2026 for the Cups icon to be black and white
      like the rest of the bar. Its champion dot was gold, which made it
      the one diagram on screen pretending to be an object — and a third
      gold spot beside the coin and the trophy.

      Guarded as "no colour token anywhere in the drawing" rather than
      "not gold": the failure mode is somebody reaching for ICON.bronze
      to make the winner feel like a prize, which is the same mistake
      wearing a different hex.
    */
    const bracket = drawingOf('BracketIcon', 'RanksIcon');
    assert(
      !/THEME\.gold|ICON\./.test(bracket),
      'the Cups icon has been given a colour again — a bracket is a diagram, not an object',
    );
    assert(
      /fill = color/.test(bracket),
      'the bracket fill no longer follows its ink, so it can drift to a colour of its own',
    );
  });

  test('Cups is not drawn as any kind of award', () => {
    // The medal was the second failed attempt. Naming it here means the
    // next person reaching for "just use a different trophy" is stopped
    // by a test rather than by David noticing on his phone.
    assert(
      !/export function MedalIcon/.test(SOURCE),
      'a medal is back — Cups needs a different KIND of picture, not a different award',
    );
    const bracket = drawingOf('BracketIcon', 'RanksIcon');
    assert(!/ribbon/i.test(bracket), 'the Cups icon has grown a ribbon again');
  });

  test('the trophy does not collide with the coin either', () => {
    // Two gold things share the interface: the coin and the trophy. (The
    // bracket's champion was a third until David asked for it to go back
    // to ink.) The coin is a plain disc with a four-point sparkle struck
    // into it; the trophy has to stay a cup with handles or it becomes a
    // second gold circle.
    const coin = readFileSync('src/demo/GoldCoin.tsx', 'utf8');
    assert(/emboss/.test(coin), 'the coin lost its struck mark');
    const trophy = drawingOf('TrophyIcon', 'BracketIcon');
    assert(!/emboss/.test(trophy), 'the trophy is now struck like the coin');
    assert(
      (trophy.match(/borderRadius: size \* 0\.13/g) ?? []).length >= 2,
      'the trophy lost the handles that keep it from reading as a coin',
    );
  });
});

suite('icons · the four game modes', () => {
  /**
   * Second design, and the reversal is the thing to understand before
   * editing these. The first drawn set depicted each mode's RULE — a
   * matching pair, a returning arrow, two arrows on one prisoner, a
   * divided field. David: "the game mode icons need to be bigger and
   * look very similar to the original emojis so they're easily
   * identifiable." The family already KNEW ⚔️ 🔁 🤼 🎯; recognition the
   * player has learned beats semantics the designer likes. So these pin
   * the emoji shapes, not the rule diagrams.
   */
  const MODE_ICONS = ['RushIcon', 'UltimateIcon', 'SkirmishIcon', 'ColorWarIcon'];

  test('every mode has a drawing, and no mode has an emoji', () => {
    const modes = readFileSync('src/game/modes.ts', 'utf8');
    const map = readFileSync('src/ui/modeIcons.ts', 'utf8');
    // The mode picker is on the home screen, its own file since 8 Dec 2026.
    const screen = readFileSync('src/demo/HomeMenu.tsx', 'utf8');
    const tutorial = readFileSync('src/demo/TutorialScreen.tsx', 'utf8');

    assert(
      !/^\s*emoji:/m.test(modes),
      'a mode carries an emoji again — a string on the definition is an invitation to render it',
    );
    for (const icon of MODE_ICONS) {
      assert(map.includes(icon), `${icon} is not in the mode map`);
      assert(SOURCE.includes(`export function ${icon}`), `${icon} is gone`);
    }
    assert(screen.includes('MODE_ICONS[id]'), 'the mode picker is not using the drawings');
    assert(tutorial.includes('MODE_ICONS[id]'), 'the tutorial is not using the drawings');
  });

  test('they are drawn at the sizes David asked for', () => {
    /*
      "Bigger" was half the request. The picker held them at 16pt and the
      tutorial at 30; they are 21 and 36 now. Floors rather than exact
      numbers, so a future nudge upward does not fail this.
    */
    const screen = readFileSync('src/demo/HomeMenu.tsx', 'utf8');
    const tutorial = readFileSync('src/demo/TutorialScreen.tsx', 'utf8');
    const picker = /MODE_ICONS\[id\], \{ size: (\d+) \}/.exec(screen);
    const tut = /MODE_ICONS\[id\], \{ key: id, size: (\d+) \}/.exec(tutorial);
    assert(picker !== null && tut !== null, 'a mode icon call site lost its size');
    note(`picker ${picker![1]}pt, tutorial ${tut![1]}pt`);
    assert(Number(picker![1]) >= 20, `picker icons are ${picker![1]}pt — back below the size David asked for`);
    assert(Number(tut![1]) >= 34, `tutorial icons are ${tut![1]}pt — back below the size David asked for`);
  });

  test('each one is its emoji, not a diagram', () => {
    const rush = drawingOf('RushIcon', 'UltimateIcon');
    const ultimate = drawingOf('UltimateIcon', 'SkirmishIcon');
    const skirmish = drawingOf('SkirmishIcon', 'ColorWarIcon');
    const war = drawingOf('ColorWarIcon', 'CloseIcon');

    // ⚔️ Two crossed swords: two mirrored rotations, a silver blade, a
    // leather grip.
    assert(
      /'45deg'/.test(rush) && /'-45deg'/.test(rush),
      'Color Rush lost its crossed swords',
    );
    assert(/ICON\.silver/.test(rush), 'the blades are no longer steel');
    assert(/ICON\.leather/.test(rush), 'the swords lost their grips');

    /*
      🔁 A closed rounded-rectangle loop with two arrowheads chasing round
      it — one on the top line pointing right, one on the bottom pointing
      left.

      This asserted the opposite until 26 Aug 2026: that the loop had
      GAPS, cut by setting borderLeftColor and borderRightColor to
      transparent. That is not what those do. A rounded box's four border
      sides each own one 90° quadrant, mitred at the diagonals, so
      transparent left and right leave two stubby arcs at the TOP and
      BOTTOM with the heads floating clear of them — which is what David
      saw. Nothing here may depend on border-side transparency again; the
      shape has to be one a person can work out from the numbers.
    */
    assert(
      !/borderLeftColor: 'transparent'|borderRightColor: 'transparent'/.test(ultimate),
      'Ultimate is cutting its loop with transparent border sides again — those mitre at the diagonals and leave stubs, not gaps',
    );
    assert(
      /borderRadius: size \* 0\.2\b/.test(ultimate),
      'Ultimate lost its rounded-rectangle loop',
    );
    assertEqual(
      (ultimate.match(/head\(/g) ?? []).length,
      2,
      'Ultimate no longer has two arrowheads',
    );
    const directions = [...ultimate.matchAll(/head\('\w+', [^)]*?,\s*(true|false)\)/g)].map(
      (m) => m[1],
    );
    assertEqual(
      new Set(directions).size,
      2,
      'Ultimate\u2019s two heads no longer point opposite ways — that is what makes them chase',
    );
    // The heads sit ON the bars, worked out from the stroke rather than
    // eyeballed, which is what stopped them floating.
    assert(
      /topLine/.test(ultimate) && /bottomLine/.test(ultimate),
      'the arrowheads are no longer aligned to the loop\u2019s own bars',
    );

    /*
      An arrowhead is LONGER than it is wide.

      This is the specific thing that went wrong twice, and it is
      arithmetic rather than taste, so it can be checked. The second
      attempt drew heads 0.27 of the icon tall against 0.19 long — wider
      than they were long — which is not an arrowhead, it is a fin, and
      David reported it as such both times.

      Half-width against length, because the border trick builds the
      triangle from a half-width above and below the line.
    */
    const halfHead = Number(/const halfHead = size \* ([\d.]+)/.exec(ultimate)?.[1] ?? 0);
    const headLength = Number(/const headLength = size \* ([\d.]+)/.exec(ultimate)?.[1] ?? 0);
    assert(halfHead > 0 && headLength > 0, 'Ultimate\u2019s head size is no longer stated plainly');
    note(`Ultimate arrowhead: ${headLength} long, ${halfHead * 2} across`);
    assert(
      headLength > halfHead * 1.4,
      `Ultimate\u2019s arrowheads are ${headLength} long against ${halfHead * 2} across — ` +
        'that is a fin, not an arrowhead',
    );

    /*
      And the point lands on the STRAIGHT part of the run, not on the
      corner curve. The loop spans 0.13 to 0.87 with a 0.2 radius, so it
      only stops curving between 0.33 and 0.67; a head laid over the
      curve thickens the turn into a blob instead of narrowing it.
    */
    const tips = [...ultimate.matchAll(/head\('\w+', size \* ([\d.]+)/g)].map((m) =>
      Number(m[1]),
    );
    assertEqual(tips.length, 2, 'Ultimate no longer places its heads by a stated fraction');
    for (const tip of tips) {
      assert(
        tip >= 0.33 && tip <= 0.67,
        `an Ultimate arrowhead points at ${tip}, which is out on the corner radius`,
      );
    }

    // 🤼 Two figures: two heads and two leaning bodies, in two colours.
    assertEqual(
      (skirmish.match(/figure\(/g) ?? []).length,
      2,
      'Skirmish no longer shows two figures',
    );
    assert(
      /'14deg'/.test(skirmish) && /'-14deg'/.test(skirmish),
      'the wrestlers stopped leaning into each other — standing figures read as a crowd, not a bout',
    );
    assert(
      /hex\('green'\)/.test(skirmish) && /hex\('purple'\)/.test(skirmish),
      'the two wrestlers are no longer two different prisoner colours',
    );

    // 🎯 A bullseye: three concentric rings, red-white-red.
    assertEqual(
      (war.match(/ring\(/g) ?? []).length,
      3,
      'Color War is no longer a three-ring bullseye',
    );
    assert(
      (war.match(/hex\('red'\)/g) ?? []).length === 2 && /THEME\.surface/.test(war),
      'the bullseye lost its red-white-red rings',
    );
  });

  test('nothing vanishes on the selected chip, which is gold', () => {
    /*
      The picked mode's chip is THEME.gold; yellow is 1.14:1 against it
      and the same hue, so a yellow FILL would read as a hole in the chip.
      Blue cannot hold the ink outline (2.25:1) anywhere.
    */
    const bodies = [
      drawingOf('RushIcon', 'UltimateIcon'),
      drawingOf('UltimateIcon', 'SkirmishIcon'),
      drawingOf('SkirmishIcon', 'ColorWarIcon'),
      drawingOf('ColorWarIcon', 'CloseIcon'),
    ].join('\n');
    const yellow = PRISONER_COLORS.find((c) => c.id === 'yellow')!;
    note(`yellow on the selected chip: ${contrast(yellow.hex, THEME.gold).toFixed(2)}:1`);
    assert(!/hex\('yellow'\)/.test(bodies), 'a mode icon is filled yellow — invisible on the gold chip');
    assert(!/hex\('blue'\)/.test(bodies), 'a mode icon is filled blue — the ink outline dissolves on it');
    // The fills they do use hold the outline.
    let checked = 0;
    for (const c of PRISONER_COLORS) {
      if (!new RegExp(`'${c.id}'`).test(bodies)) continue;
      checked += 1;
      const r = contrast(THEME.ink, c.hex);
      note(`${c.id}: ink outline ${r.toFixed(2)}:1`);
      assert(r >= 3, `the ink outline is only ${r.toFixed(2)}:1 on ${c.id}`);
    }
    assert(checked >= 3, `only ${checked} colours found — the check is looking in the wrong place`);
  });
});

suite('icons · colour that still reads as a drawing', () => {
  /**
   * Every fill an icon can carry, and what has to stay legible on it.
   * `mark` is a shape drawn ON the fill; where none is listed, only the
   * ink outline sits on that colour.
   */
  const FILLS: { name: string; hex: string; mark?: string }[] = [
    { name: 'leather (Store bag)', hex: ICON.leather },
    { name: 'wood (Items crate)', hex: ICON.wood },
    { name: 'bronze (Ranks)', hex: ICON.bronze },
    { name: 'silver (Ranks)', hex: ICON.silver },
    { name: 'gold (Ranks, trophy)', hex: THEME.gold },
    { name: 'steel (Settings gear)', hex: ICON.steel },
    { name: 'info (How to play)', hex: ICON.info, mark: ICON.onFill },
  ];

  test('the ink outline survives every fill', () => {
    /*
      The outline is what keeps these drawings rather than blobs, and it
      is the only thing holding a gold trophy apart from a paper card.
      3:1 is WCAG's bar for a graphical object; the blue disc was picked
      first at 2.77:1 and had to be solved for.
    */
    for (const { name, hex } of FILLS) {
      const ratio = contrast(THEME.ink, hex);
      note(`${name}: ink outline ${ratio.toFixed(2)}:1`);
      assert(
        ratio >= 3,
        `the ink outline is only ${ratio.toFixed(2)}:1 on ${name} — the drawing dissolves into the fill`,
      );
    }
  });

  test('a mark reversed out of a fill is readable on it', () => {
    for (const { name, hex, mark } of FILLS) {
      if (!mark) continue;
      const ratio = contrast(mark, hex);
      note(`${name}: reversed mark ${ratio.toFixed(2)}:1`);
      assert(
        ratio >= 4.5,
        `the mark on ${name} is only ${ratio.toFixed(2)}:1 — it is the one thing that icon exists to show`,
      );
    }
  });

  test('the die shows the game’s real colours, not a copy of them', () => {
    /*
      A second copy of the palette would drift away from the dice on the
      board, and the whole point of the icon is that it shows what the
      game is about.
    */
    assert(
      /from '\.\.\/game\/colors'/.test(SOURCE),
      'the die icon no longer reads the real palette',
    );
    const die = drawingOf('DieIcon', 'TrophyIcon');
    for (const id of ['red', 'green', 'blue']) {
      assert(die.includes(`hex('${id}')`), `the die lost its ${id} pip`);
      assert(
        PRISONER_COLORS.some((c) => c.id === id),
        `${id} is not a prisoner colour any more — the die icon asks for one that does not exist`,
      );
    }
  });

  test('every icon still accepts a fill, so it can be drawn on ink', () => {
    // The launch card draws the die on a near-black ground. An icon that
    // could not be told what to fill with would be a white-on-white hole.
    for (const icon of ['BagIcon', 'CrateIcon', 'DieIcon', 'TrophyIcon', 'BracketIcon']) {
      const start = SOURCE.indexOf(`export function ${icon}`);
      assert(start > 0, `${icon} is gone`);
      const signature = SOURCE.slice(start, start + 260);
      assert(
        /fill = /.test(signature),
        `${icon} takes no fill, so it cannot be drawn on a dark background`,
      );
    }
  });

  test('close and chevron stay ink — they are controls, not objects', () => {
    // A red X or a blue chevron would read as a state rather than a
    // button. Colour is for the things the game is made of.
    // ChevronIcon is last in the file, so it has no following icon to
    // slice against. Passing itself as the boundary would make the slice
    // empty and the check pass on nothing.
    for (const [icon, next] of [
      ['CloseIcon', 'ChevronIcon'],
      ['ChevronIcon', null],
    ] as const) {
      const body = drawingOf(icon, next);
      assert(body.length > 0, `${icon} sliced to nothing`);
      assert(
        !/ICON\./.test(body),
        `${icon} has been given an object colour — controls stay ink`,
      );
    }
  });
});

/**
 * The last three places that were still typing pictures instead of
 * drawing them.
 *
 * David, 10 Sep 2026: "make the volume icons and colorblind mode icon
 * drawn images in the same style as everything else, rather than
 * emojis", and the same for the News tab.
 *
 * The argument is the one at the top of Icon.tsx, and it is not only
 * taste: an emoji is a glyph from whatever font the phone happens to
 * have, so the game could not know what its own volume control looked
 * like. The four speaker emoji were different WIDTHS from each other,
 * which shifted the label beside the slider as you dragged it.
 */
suite('icons · nothing left that types a picture', () => {
  /** Anything in the pictographic blocks, plus the variation selector. */
  const PICTURE = /[\u{1F000}-\u{1FAFF}\u{2190}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}]/u;

  /*
    Comments stripped, every time. A comment is allowed to SAY 🔇 — the
    one on volumeLevel explains what it replaced, and the news post about
    this very change is prose about emoji. What must not survive is an
    emoji the game actually draws. Grepping raw source cannot tell the
    difference, and a test that cannot tell the difference either fails
    on documentation or passes on the real thing.
  */
  const read = (path: string) =>
    readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '');

  test('the volume control is drawn, not typed', () => {
    const slider = read('src/audio/slider.ts');
    assert(
      !PICTURE.test(slider),
      'src/audio/slider.ts still has an emoji in it',
    );
    assert(
      /export function volumeLevel/.test(slider),
      'the slider no longer says how full the speaker should be',
    );
    assert(
      /SpeakerIcon/.test(read('src/demo/VolumeSlider.tsx')),
      'the slider does not draw a speaker',
    );
  });

  test('the colourblind icon is a SHAPE, because that is what the mode does', () => {
    /*
      David, 10 Sep 2026, after the emoji went: "the colorblind mode icon
      should be a shape." He is right and it is not a preference — the
      setting changes no colour at all, it stamps a shape on each one, so
      an icon made of two colour discs drew the problem rather than the
      answer.

      The two drawn are the ones the mode really gives those colours.
    */
    const icon = read('src/ui/Icon.tsx');
    const body = icon.slice(
      icon.indexOf('export function ShapesIcon'),
      icon.indexOf('export function TimerIcon'),
    );
    assert(body.length > 0, 'ShapesIcon is gone');
    assert(/borderBottomWidth/.test(body), 'the icon has no triangle in it');
    assert(/borderRadius/.test(body), 'the icon has no circle in it');
    for (const [colour, symbol] of [['red', 'circle'], ['green', 'triangle']] as const) {
      assert(
        body.includes(`hex('${colour}')`),
        `the icon does not use the game's own ${colour}`,
      );
      assertEqual(
        COLOR_SYMBOLS[colour],
        symbol,
        `the mode gives ${colour} a ${COLOR_SYMBOLS[colour]} now, so the icon is drawing the wrong shape`,
      );
    }
  });

  test('colorblind mode is drawn, not typed', () => {
    const screen = read('src/demo/DiceDemoScreen.tsx');
    const row = screen.slice(
      screen.indexOf('Colorblind mode') - 400,
      screen.indexOf('Colorblind mode') + 40,
    );
    assert(row.length > 0, 'the colourblind row is gone');
    assert(!PICTURE.test(row), 'the colourblind row still types its picture');
    assert(/ShapesIcon/.test(row), 'the colourblind row draws nothing');
  });

  test('every news post is drawn, not typed', () => {
    const news = read('src/game/news.ts');
    /*
      Read only the icon FIELDS, not the whole file: the posts themselves
      are prose, and one of them is literally about replacing emoji.
    */
    const fields = news.match(/^\s*icon: '[^']*',$/gm) ?? [];
    // The list may be empty since 8 Nov 2026 (news.ts): every post that is there is checked.
    for (const field of fields) {
      assert(!PICTURE.test(field), `a post still types its picture: ${field.trim()}`);
    }
    assert(
      !/^\s*emoji: /m.test(news),
      'a post still carries an emoji field',
    );
    note(`${fields.length} posts, all drawn`);
  });

  test('the "Next unlock" line shows the item, not an emoji', () => {
    /*
      David, 10 Sep 2026. The same complaint Marc made about the ladder
      on 27 Aug — a cherry standing in for Ruby Dice while the Store two
      taps away shows the real painted die.

      It appears twice, on the home screen (HomeMenu.tsx, as "Next:")
      and on the victory screen, and neither may reach for tier.emoji.
    */
    const screen = read('src/demo/DiceDemoScreen.tsx');
    const home = read('src/demo/HomeMenu.tsx');
    const lines = [
      ...[...screen.matchAll(/Next unlock:[^\n]*/g)].map((m) => m[0]),
      ...[...home.matchAll(/Next: \{[^\n]*/g)].map((m) => m[0]),
    ];
    assertEqual(lines.length, 2, `expected two "Next unlock" lines, found ${lines.length}`);
    for (const line of lines) {
      assert(!/emoji/.test(line), `the "Next unlock" line still shows an emoji: ${line.trim()}`);
    }
    assert(
      (screen.match(/<TierIcon tier=\{upNext\}/g) ?? []).length === 1 &&
        /<TierIcon tier=\{next\.tier\}/.test(home),
      'the "Next unlock" lines do not both draw the item',
    );
    note('both "Next unlock" lines draw the item');
  });

  test('the ladder and the home screen draw a rung the same way', () => {
    /*
      The reason TierIcon is its own file rather than a second copy: two
      pictures of the same rung, written in two screens, drift — and then
      the ladder and the home screen disagree about what Ruby Dice looks
      like.
    */
    assert(
      /import \{ TierIcon \} from '\.\/TierIcon'/.test(read('src/demo/LeaderboardScreen.tsx')),
      'the ladder draws rungs with something other than TierIcon',
    );
    assert(
      /import \{ TierIcon \} from '\.\/TierIcon'/.test(read('src/demo/DiceDemoScreen.tsx')),
      'the home screen draws rungs with something other than TierIcon',
    );
    const icon = read('src/demo/TierIcon.tsx');
    assert(!PICTURE.test(icon), 'TierIcon still types a picture somewhere');
    assert(
      /GoldCoin/.test(icon),
      'the rung with no item of its own has nothing drawn for it',
    );
  });

  test('every kind of news post has a drawing behind it', () => {
    // The Record in newsIcons.tsx makes this a compile error too. This
    // catches the other half: a drawing named there that Icon.tsx does
    // not actually export would fail at runtime, not at build.
    const map = read('src/ui/newsIcons.tsx');
    const used = [...map.matchAll(/^  \w+: (\w+Icon),$/gm)].map((m) => m[1]);
    assert(used.length >= 10, `only ${used.length} kinds are mapped`);
    for (const icon of new Set(used)) {
      assert(
        SOURCE.includes(`export function ${icon}`),
        `newsIcons.tsx uses ${icon}, which Icon.tsx does not export`,
      );
    }
    note(`${used.length} kinds drawn by ${new Set(used).size} icons`);
  });
});
