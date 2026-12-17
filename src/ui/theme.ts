/**
 * Game Night: the one place the game's colours and shapes are decided.
 *
 * David, 8 Dec 2026: "Make the UI look less AI and more like it was made
 * by a human. There's a style that people have begun to recognize as
 * being made by AI." He picked direction A of three mock-ups ("Build
 * A"), with the equipped battlefield and dice behind the home screen,
 * and the icons kept as they were.
 *
 * What it replaced was Paper & Ink (24 Aug 2026): a cream ground, a 2px
 * black outline and a hard black shadow on every box, one burnt-orange
 * button. That exact combination is what people now read as machine
 * made, so none of it is here:
 *
 *   - The ground is a deep blue, and the home screen is the board itself.
 *   - Nothing has an outline. A card or a button has a LIP instead: a
 *     thicker bottom edge in a darker shade of its OWN colour, the way a
 *     plastic game piece has a side. Never black, never offset.
 *   - The one loud button is green, and says so in capitals.
 *
 * Cards stay white with dark text on them. That is deliberate: every
 * icon in the game is drawn in ink for a light background (David: "Keep
 * the icons and their colors we already have"), and a white card keeps
 * all of them, and every line of text on a card, exactly as readable as
 * it was.
 *
 * NO DARK MODE. Anything reading a system colour scheme is a mistake.
 */

export const THEME = {
  /** The table everything sits on. */
  ground: '#1b3fa6',
  /** A bar or a track laid on the ground, and the lip under ground-coloured things. */
  groundDeep: '#12296f',
  /** Text written straight on the ground, not on a card. */
  onGround: '#ffffff',
  /** Secondary text on the ground. 7:1 on it. */
  onGroundSoft: '#d9e3ff',
  /** A card. */
  surface: '#ffffff',
  /** Inset tracks: segmented controls, progress rails, text fields. */
  sunk: '#dfe6f7',
  /** A tile behind an object being shown off, e.g. a die in the Store. */
  tile: '#e9eefb',
  /** The lip under a white card or a white button. */
  edge: '#a9b8e2',

  /** Text on a card, and the line the icons are drawn in. */
  ink: '#1d1a2e',
  /**
   * Secondary and tertiary text ON A CARD. Solved against WCAG 4.5:1 on
   * SUNK, the darkest surface dark text sits on: 0.66 gives 4.9:1 there.
   * Neither belongs on the ground; that is onGroundSoft.
   */
  inkSoft: 'rgba(29,26,46,0.70)',
  inkFaint: 'rgba(29,26,46,0.66)',
  /** Text ON the ink: a selected segment, a dark pill. */
  onInk: '#ffffff',

  /**
   * The one primary action per screen. White on it is 5.4:1, and as the
   * colour of words it is 4.6:1 on a tile, the darkest card it is used on.
   */
  accent: '#157a2a',
  accentLip: '#0d541c',
  onAccent: '#ffffff',
  /** Selected states, coins, the reward moment. */
  gold: '#ffd21f',
  goldLip: '#c98f00',
  onGold: '#1d1a2e',
  /** A card that is yours or current: pale gold, solid, so it reads the
   *  same on the ground as on a white card. */
  goldWash: '#fff2bf',
  /** A gain: trophies won, coins earned. On a card only. */
  good: '#1c7a48',
  goodLip: '#125632',
  /** A loss. Used sparingly: losing is not an error. On a card only. */
  bad: '#b3341a',

  /** The six prisoner colours are NOT here. They live in src/game/colors.ts
   *  and are the game's signal; restyling them by theme would change what a
   *  match looks like, which is the one thing that must never happen. */
} as const;

/**
 * The colour baked into the BINARY: the native splash, the root view
 * behind the app, and the Android icon's background (app.json, three
 * places). It is the old paper colour and an over-the-air update cannot
 * change it, so the launch card starts here and glides to `ground`
 * (src/demo/BootSplash.tsx). At the next build, make app.json's three
 * colours THEME.ground and this the same; the tests hold all four
 * together until then.
 */
export const NATIVE_GROUND = '#fdf6ec';

/** A wash of the ground laid over the live board, with white text on it.
 *  0.72 keeps white at 4.5:1 even over the snow battlefield. */
export const GLASS = 'rgba(18,41,111,0.72)';
/** A white chip over the live board, for dark text. */
export const CHIP = 'rgba(255,255,255,0.94)';

/**
 * What the ICONS are made of.
 *
 * David asked on 24 Aug 2026 to colour anything that could be coloured.
 * These are OBJECT colours — the leather of a bag, the wood of a crate,
 * the steel of a gear — not another set of UI accents, which is what
 * keeps a coloured icon from competing with the one accent button on a
 * screen. Every icon still carries its ink outline over the fill, so the
 * silhouette reads at 11pt and on any background, and the direction stays
 * ink-on-paper rather than flat colour.
 *
 * The six PRISONER colours are deliberately not repeated here. The die
 * icon imports them from src/game/colors.ts directly, because its pips
 * showing the game's real signal is the point — a second copy would drift.
 */
export const ICON = {
  /** The Store bag. */
  leather: '#c2410c',
  /** The Items crate. */
  wood: '#a86b32',
  /** The three Ranks bars, shortest to tallest. */
  bronze: '#a86b32',
  silver: '#8f9aa8',
  /** The Settings gear. */
  steel: '#6f7f95',
  /**
   * How to play. Blue is what a question mark wears everywhere.
   *
   * Solved rather than picked: #2563a8 was the first choice and left the
   * ink outline at 2.77:1 against it, so the drawn edge dissolved into
   * the disc. This one clears 3:1 against ink AND 4.5:1 against the white
   * mark reversed out of it, on paper.
   */
  info: '#3478c8',
  /** A mark reversed OUT of a filled icon — the ? on the blue disc. */
  onFill: '#ffffff',
  /**
   * The little landscape in the battlefield icon.
   *
   * The hills are the game's own green (from PRISONER_COLORS, like every
   * other icon that carries a game colour); this is the darker ground
   * they stand on. Two shades, because one made the whole lower half of
   * the icon read as a single flat block with a line through it.
   */
  sky: '#9ad4f0',
  ground: '#2a8f4e',
} as const;

/**
 * The shapes. Every card in the game is built from these three numbers, so
 * the interface cannot drift into having four kinds of corner.
 */
export const SHAPE = {
  /** A thin line where one is still wanted: a text field, a picture's frame. */
  line: 2,
  /** The lip: how thick the bottom edge of a card or a button is. */
  lip: 4,
  /** The lip under a big button. */
  drop: 4,
  /** A small control — a pill, a chip, a nav highlight. */
  radiusSm: 12,
  /** A card, a button. */
  radius: 18,
  /** A big surface — a popup, the primary button. */
  radiusLg: 20,
} as const;

/**
 * Type scale. Heavy, because the ground is a colour now and thin type
 * on colour reads as a web page.
 *
 * Still the phone's own typeface. A display face of the game's own is
 * the next step, and it has to be proved on a real phone first: a font
 * is loaded by native code, and this file is read by every install.
 */
export const TYPE = {
  display: { fontSize: 44, fontWeight: '900' as const, letterSpacing: 0 },
  title: { fontSize: 32, fontWeight: '900' as const, letterSpacing: 0 },
  heading: { fontSize: 21, fontWeight: '900' as const },
  cardTitle: { fontSize: 17, fontWeight: '800' as const },
  body: { fontSize: 14, fontWeight: '600' as const },
  small: { fontSize: 12.5, fontWeight: '700' as const },
  label: { fontSize: 11.5, fontWeight: '800' as const },
  nav: { fontSize: 10, fontWeight: '800' as const },
} as const;

/**
 * A title written on the ground: white, with a hard navy edge under it.
 *
 * The radius is 1, not 0. Android draws no text shadow at all at a
 * radius of 0, so a "hard" shadow has to be very slightly soft there.
 */
export const GROUND_TITLE = {
  color: THEME.onGround,
  textShadowColor: THEME.groundDeep,
  textShadowOffset: { width: 0, height: 3 },
  textShadowRadius: 1,
} as const;

/** The name of a page, top left: SHOP, CUPS. */
export const PAGE_TITLE = {
  ...TYPE.title,
  ...GROUND_TITLE,
  textTransform: 'uppercase' as const,
  letterSpacing: 0.5,
} as const;
/** A heading between groups of cards on a page. */
export const GROUND_SECTION = {
  color: THEME.onGround,
  fontSize: 17,
  fontWeight: '900' as const,
  letterSpacing: 0.3,
} as const;
/** A line of explanation written on the ground. One line, not a paragraph. */
export const GROUND_NOTE = {
  color: THEME.onGroundSoft,
  fontSize: 13,
  fontWeight: '700' as const,
  lineHeight: 18,
} as const;

/** The lip colour that belongs under a given face colour. */
export function lipOf(background: string): string {
  switch (background) {
    case THEME.accent:
      return THEME.accentLip;
    case THEME.gold:
      return THEME.goldLip;
    case THEME.good:
      return THEME.goodLip;
    case THEME.ground:
    case THEME.groundDeep:
      return '#0b1b52';
    default:
      return THEME.edge;
  }
}

/** Nothing tappable is smaller than this. Apple's floor, and a real one. */
export const MIN_TAP = 44;
