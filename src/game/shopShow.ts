import type { BoxId } from './mysteryBox';

/**
 * The Shop's show: every time and every strength of the glows, the free
 * chest's opening and a Mystery Box's opening, in one place.
 *
 * David, 14 Dec 2026: "The free chest should have an animation and sound
 * effect and it should have a slight glow to it. The mystery boxes should
 * have a glow to them also and they should have an opening animation."
 *
 * NOTHING HERE DECIDES ANYTHING. What a chest or a box holds is rolled,
 * paid and written down before any of this runs (openChest in
 * dailyChest.ts, openBox in mysteryBox.ts). These are only how long the
 * show takes and how it looks, so closing the game part way through one
 * loses nothing.
 *
 * The sounds are written against these same times
 * (tools/music/openings.py): if a time here moves, move it there and
 * render them again. This file has no screen in it, so the tests can
 * read it (tests/shopShow.test.ts).
 */

/* ── The glows ─────────────────────────────────────────────────── */

/**
 * One breath of a glow, dim to bright, in millis: slow enough to be
 * calm. It then takes the same time back down.
 */
export const GLOW_PULSE_MS = 1700;
/** How dim a glow gets at the bottom of its breath, as a share of its full strength. */
export const GLOW_DIM = 0.55;
/** How much a glow grows and shrinks as it breathes. */
export const GLOW_SWELL: readonly [number, number] = [0.94, 1.06];

/** What draws one glow: its color, and how strong it is at its brightest (0 to 1). */
export interface GlowLook {
  color: string;
  strength: number;
}

/**
 * The glow behind each box on the shelf, tinted to what the box is made
 * of: warm for wood, cool for silver, gold for gold. Each is stronger
 * than the one before it and the Gold Box's is the strongest, as its
 * odds are.
 */
export const BOX_GLOW: Record<BoxId, GlowLook> = {
  wooden: { color: '#f08a1c', strength: 0.5 },
  silver: { color: '#4d9dff', strength: 0.62 },
  golden: { color: '#ffb300', strength: 0.95 },
};

/** The glow behind the free chest on its Shop card, while it is ready. */
export const CHEST_CARD_GLOW: GlowLook = { color: '#ffa800', strength: 0.8 };

/**
 * Does the chest on the Shop card glow? Only while it can be opened:
 * `waitMs` is chestWait(), 0 when ready. A chest already opened today
 * sits empty and dark until midnight in New York.
 */
export function chestGlows(waitMs: number): boolean {
  return waitMs === 0;
}

/* ── The free chest, on its own screen ─────────────────────────── */

/** One picture of the lid, in millis: the four steps take under a quarter of a second. */
export const CHEST_LID_STEP_MS = 55;
/** How long the coins fly. */
export const CHEST_COINS_MS = 1100;
/** How long after the third tap the "+50" arrives. */
export const CHEST_PRIZE_DELAY_MS = 260;

/** The light behind the chest on its own screen, on the dark sky. */
export const CHEST_LIGHT_COLOR = '#ffd45e';
/**
 * How bright the soft light behind the shut chest is before any tap,
 * after the first and after the second: it is giving way.
 */
export const CHEST_TAP_GLOW: readonly number[] = [0.4, 0.6, 0.85];
/** How long the light takes to step up after a tap. */
export const CHEST_TAP_GLOW_MS = 180;

/**
 * The burst of light as the lid comes up. It waits for the lid to be out
 * of its way (two pictures), flares over `inMs`, then settles to `rest`
 * of its brightness and turns slowly behind the open chest, once round
 * in `turnMs`. The biggest prize of the table gets the `big` one.
 */
export const CHEST_BURST = {
  delayMs: 2 * CHEST_LID_STEP_MS,
  inMs: 240,
  settleMs: 420,
  turnMs: 18000,
  ordinary: { size: 1.45, rest: 0.5 },
  big: { size: 1.9, rest: 0.85 },
} as const;

/* ── A Mystery Box, between Confirm and the sliding strip ──────── */

/**
 * The opening: the box shakes (four knocks from inside, each harder),
 * the lid pops and light comes out, and it all clears for the strip.
 * In millis; the three add up to BOX_OPEN_MS.
 */
export const BOX_OPENING = {
  /** The shake. The sound's four knocks are at KNOCKS_MS within it. */
  shakeMs: 560,
  /** The lid is off and the light flares. */
  popMs: 240,
  /** The box and the light fade, and the strip comes in. */
  clearMs: 200,
} as const;

/** From Confirm to the strip starting to slide. */
export const BOX_OPEN_MS = BOX_OPENING.shakeMs + BOX_OPENING.popMs + BOX_OPENING.clearMs;

/**
 * The most the opening may ever add between Confirm and the prize. A
 * test holds BOX_OPEN_MS under it: a show that keeps a player waiting
 * for something already theirs has to be short.
 */
export const BOX_OPEN_LIMIT_MS = 1200;

/**
 * How long after Confirm a tap on the opening is NOT a skip, in millis.
 *
 * Confirm is at the bottom of the sheet and the "Tap to skip" layer that
 * replaces the sheet covers the whole screen, so the second tap of a
 * double tap on Confirm landed on it and the box's opening was skipped
 * before a knock of it had been seen. Longer than a double tap (about
 * 300 ms at most) and well inside the shake, so a tap that IS meant
 * still skips nearly all of it.
 */
export const BOX_SKIP_GUARD_MS = 350;

/**
 * Does a tap this long after Confirm skip the opening? Not inside the
 * guard. The opening ending by itself, BOX_OPEN_MS after Confirm, is
 * always past it, so the strip is never held back. A time that reads as
 * before Confirm (a clock put back) counts: nobody is ever left unable
 * to skip.
 */
export function skipTapCounts(sinceConfirmMs: number): boolean {
  return !(sinceConfirmMs >= 0 && sinceConfirmMs < BOX_SKIP_GUARD_MS);
}

/** When each knock lands, and how hard (0 to 1). The same four as in the sound. */
export const KNOCKS: readonly { atMs: number; hard: number }[] = [
  { atMs: 0, hard: 0.45 },
  { atMs: 140, hard: 0.6 },
  { atMs: 280, hard: 0.8 },
  { atMs: 410, hard: 1 },
];
/** One knock: over, back and still, in millis after it lands. */
const KNOCK_SHAPE: readonly { afterMs: number; lean: number }[] = [
  { afterMs: 0, lean: 0 },
  { afterMs: 30, lean: 1 },
  { afterMs: 70, lean: -0.7 },
  { afterMs: 105, lean: 0.35 },
  { afterMs: 125, lean: 0 },
];
/** How far the hardest knock leans the box, in degrees, and lifts it, in points. */
export const KNOCK_LEAN_DEG = 9;
export const KNOCK_HOP = 7;
/** How much bigger the box is at the top of the pop. */
export const POP_SCALE = 1.16;
/** How big the burst of light gets, as a multiple of the box's picture. */
export const BOX_BURST_SIZE = 2.1;

/** How long the strip slides. Fast, then slower and slower. */
export const BOX_SLIDE_MS = 4600;
/** The strip has stopped: this long on the prize before the card that names it. */
export const BOX_LAND_MS = 550;
/** The strip fades in as the opening clears. */
export const BOX_REEL_IN_MS = 160;

/** A curve for Animated's interpolate: where along the opening (0 to 1), and the value there. */
export interface Curve {
  inputRange: number[];
  outputRange: number[];
}

/**
 * The whole opening as curves over ONE number that runs 0 to 1 in
 * BOX_OPEN_MS, so the native driver plays all of it from a single
 * timing and no state changes while it runs:
 *
 *   lean    the box's turn, -1 to 1 (times KNOCK_LEAN_DEG)
 *   hop     how far it is off the table, 0 to 1 (times KNOCK_HOP)
 *   scale   the box's size
 *   shut    the shut picture's opacity; `open` is the popped one's
 *   glow    the soft light behind the box
 *   burst   the rays' opacity; burstScale their size, 0 to 1
 *   stage   the opacity of the whole of it, gone by the end
 */
export function boxOpeningCurves(): Record<
  'lean' | 'hop' | 'scale' | 'shut' | 'open' | 'glow' | 'burst' | 'burstScale' | 'stage',
  Curve
> {
  const at = (ms: number) => ms / BOX_OPEN_MS;
  const { shakeMs, popMs } = BOX_OPENING;
  const pop = shakeMs;
  const clear = shakeMs + popMs;

  const lean: Curve = { inputRange: [], outputRange: [] };
  const hop: Curve = { inputRange: [], outputRange: [] };
  for (const knock of KNOCKS) {
    for (const step of KNOCK_SHAPE) {
      lean.inputRange.push(at(knock.atMs + step.afterMs));
      lean.outputRange.push(step.lean * knock.hard);
    }
    hop.inputRange.push(at(knock.atMs), at(knock.atMs + 30), at(knock.atMs + 105));
    hop.outputRange.push(0, knock.hard, 0);
  }
  // Still from the last knock to the end.
  lean.inputRange.push(1);
  lean.outputRange.push(0);
  // The pop throws it up once more, and it comes down open.
  hop.inputRange.push(at(pop), at(pop + 90), at(clear), 1);
  hop.outputRange.push(0, 1.6, 0.4, 0.4);

  return {
    lean,
    hop,
    scale: {
      inputRange: [0, at(pop), at(pop + 90), at(clear), 1],
      outputRange: [1, 1, POP_SCALE, 1.04, 1.1],
    },
    shut: { inputRange: [0, at(pop), at(pop + 40), 1], outputRange: [1, 1, 0, 0] },
    open: { inputRange: [0, at(pop), at(pop + 40), 1], outputRange: [0, 0, 1, 1] },
    glow: {
      inputRange: [0, at(pop), at(pop + 90), at(clear), 1],
      outputRange: [0.45, 0.8, 1, 1, 0],
    },
    burst: {
      inputRange: [0, at(pop), at(pop + 110), at(clear), 1],
      outputRange: [0, 0, 1, 0.9, 0],
    },
    burstScale: {
      inputRange: [0, at(pop), at(pop + 140), at(clear), 1],
      outputRange: [0.25, 0.25, 0.85, 0.95, 1],
    },
    stage: { inputRange: [0, at(clear), 1], outputRange: [1, 1, 0] },
  };
}
