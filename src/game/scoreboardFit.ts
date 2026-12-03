/**
 * Where the battle scoreboard sits, and how big, so it never runs under
 * the round menu button beside it.
 *
 * David, 3 Dec 2026, from the real App Store download: "Look how the
 * menu circle is blocking the score name. And it's worse if someone had
 * magnification on the phone." The scoreboard was centred on the screen
 * and the menu button pinned to the left of the same row, with nothing
 * keeping them apart. With a longer opponent name, or Display Zoom /
 * larger text making everything bigger, the bar slid under the button and
 * off the right-hand edge.
 *
 * The rule now:
 *   - The bar is centred on the screen whenever it fits there clear of
 *     the button, so most phones look exactly as before.
 *   - When it does not, it starts just right of the button and stops at
 *     the right margin, shrinking as a whole to fit, so every name, score
 *     and coloured dot stays on screen and readable. Shrinking the whole
 *     bar together keeps it looking like one thing, rather than squeezing
 *     the name alone into "DAV…".
 *   - It never shrinks below MIN_SCALE. Past that it would be unreadable,
 *     and a bar slightly off the edge is better than one nobody can read.
 *
 * Pure: no React Native, so the tests can check it on every phone size.
 */

/** The round menu button's width (styles.quitButton). */
export const MENU_BUTTON_SIZE = 40;

/** Clear space kept between the menu button and the scoreboard. */
export const MENU_GAP = 8;

/** Smallest the scoreboard is ever drawn. */
export const MIN_SCALE = 0.6;

export interface ScoreboardFitInput {
  /** The screen's width in points. */
  screenWidth: number;
  /** The scoreboard's own width, measured before any scaling. 0 = not measured yet. */
  natural: number;
  /** Left margin of the top furniture (useHudFrame().left): where the menu button starts. */
  hudLeft: number;
  /** Right margin of the top furniture (useHudFrame().right). */
  hudRight: number;
}

export interface ScoreboardFit {
  /** Distance from the screen's left edge to the bar's left edge. */
  left: number;
  /** How much to scale the bar (1 = its natural size). */
  scale: number;
}

export function scoreboardFit({ screenWidth, natural, hudLeft, hudRight }: ScoreboardFitInput): ScoreboardFit {
  const clearOfButton = hudLeft + MENU_BUTTON_SIZE + MENU_GAP;
  if (!(natural > 0) || !(screenWidth > 0)) {
    // Not measured yet: draw it at full size, centred, for the one frame
    // before the measurement arrives, as it always used to.
    return { left: Math.max(clearOfButton, (screenWidth - Math.max(0, natural)) / 2), scale: 1 };
  }
  const room = screenWidth - clearOfButton - hudRight;
  const scale = Math.max(MIN_SCALE, Math.min(1, room / natural));
  const shown = natural * scale;
  const centred = (screenWidth - shown) / 2;
  return { left: Math.max(clearOfButton, centred), scale };
}
