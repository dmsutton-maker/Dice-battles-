import { DICE_SKINS, DiceSkin } from './diceSkins';
import { cupEnds, cupHoliday, holidayById, HolidayId } from './holidays';
import { todayStamp, type TournamentDef } from './tournament';

/**
 * Holiday cups: one cup for each holiday, on for that holiday's days,
 * whose prize is that holiday's dice.
 *
 * David, 15 Dec 2026: "Make sure that the dice and arenas that are for
 * specific holidays or events get what they need like maybe a special
 * event cup to win it and make sure they are released on time".
 *
 * So a holiday dice can now be WON as well as bought: its cup is on the
 * Cups page for the same New York days its shelf is in the Shop
 * (holidays.ts), worked out from the date on every phone alike. Nothing
 * runs on a server, nothing is written anywhere, and nothing can be late.
 *
 * THE RULES IT KEEPS (AGENTS.md, "Cups"):
 *
 *   - AT MOST TWO CUPS, NONE ALWAYS ON. The holiday cup takes the second
 *     place beside the week's cup (cupRotation.ts, `withRotation`), and a
 *     board cup that is also running yields to it for those days. Two
 *     holidays open at once show one cup at a time, the one that ends
 *     sooner first (holidays.ts, `cupHoliday`).
 *   - HARD. Every one asks for a run of wins on Medium or Hard; none is
 *     on Easy. See each cup below for what it asks and why.
 *   - NO NEW DICE FOR A CUP. Each awards the dice its holiday already
 *     has. Somebody who bought it on the shelf is paid its price in
 *     coins instead, by the rule every cup prize follows (prizes.ts).
 *
 * A cup's id carries the year its window starts in
 * (`holiday-newyear-2026`), so a run does not carry from one year to the
 * next and the cup can be won again when the holiday comes back.
 *
 * Pure: no React, no storage. tests/holidayCups.test.ts walks the
 * calendar. docs/holiday-items.md has the table and the dates.
 */

/** What a holiday cup asks and pays. Its name and prize are the holiday's (holidays.ts). */
export type HolidayCupRule = Pick<TournamentDef, 'blurb' | 'mode' | 'difficulty' | 'target'> & {
  prize: Pick<TournamentDef['prize'], 'coins' | 'trophies'>;
};

/**
 * The six. Each is built only from what a cup already is: one mode, one
 * difficulty, a number of wins in a row.
 *
 * HOW HARD, by the arithmetic in AGENTS.md: at even odds five in a row
 * takes about sixty battles (six would take about a hundred and thirty,
 * which is why none asks for six); at four wins in ten, four in a row
 * takes about sixty-five. A window is 10 to
 * 15 days, so each of these is a handful of battles a day for a family
 * sharing a phone, not an evening and not a month. None is as gentle as
 * the old three-on-Easy, and none is as long as the week's hardest cups,
 * because the week's cup comes round again in two months and a holiday
 * does not come round for a year.
 *
 * The coins are a step under a weekly cup that asks the same, because
 * the dice is the prize (1,125 to 2,000 coins on the shelf, paid in
 * coins to somebody who already has it).
 */
export const HOLIDAY_CUPS: Readonly<Record<HolidayId, HolidayCupRule>> = {
  // 11 days. The Legendary one, so the mode with the most going on.
  newyear: {
    blurb: 'Ring in the year with five in a row. Win it and the Fireworks dice are yours.',
    mode: 'ultimate',
    difficulty: 'medium',
    target: 5,
    prize: { coins: { min: 350, max: 500 }, trophies: 45 },
  },
  // 14 days.
  valentine: {
    blurb: 'Free your three first, five times running. Win it and the Sweetheart dice are yours.',
    mode: 'colorwar',
    difficulty: 'medium',
    target: 5,
    prize: { coins: { min: 350, max: 500 }, trophies: 45 },
  },
  // 10 days, the shortest, and the plainest mode: the same ask as the week's easiest cup.
  stpatrick: {
    blurb: 'You will need a little luck. Win it and the Lucky Clover dice are yours.',
    mode: 'classic',
    difficulty: 'medium',
    target: 5,
    prize: { coins: { min: 300, max: 450 }, trophies: 40 },
  },
  // 14 days (12 in 2027, when it waits two days behind St. Patrick's). The one mode where a tie does not end a run.
  easter: {
    blurb: "Five in a row, and a tie doesn't end your run. Win it and the Easter Egg dice are yours.",
    mode: 'skirmish',
    difficulty: 'medium',
    target: 5,
    prize: { coins: { min: 350, max: 500 }, trophies: 45 },
  },
  // 10 days. On Hard, so a shorter run.
  july4: {
    blurb: 'Four for the Fourth, on Hard. Win it and the Stars dice are yours.',
    mode: 'classic',
    difficulty: 'hard',
    target: 4,
    prize: { coins: { min: 500, max: 700 }, trophies: 55 },
  },
  // 15 days, the longest window, and the hardest of the six.
  halloween: {
    blurb: 'The scariest cup of the year. Win it and the Pumpkin dice are yours.',
    mode: 'colorwar',
    difficulty: 'hard',
    target: 4,
    prize: { coins: { min: 500, max: 700 }, trophies: 55 },
  },
};

/** Every holiday cup's id starts with this, and no board cup's may (`isHolidayCupId`). */
export const HOLIDAY_CUP_PREFIX = 'holiday-';

/** The id of a holiday's cup for the window that starts in `year`. */
export function holidayCupId(id: HolidayId, year: number): string {
  return `${HOLIDAY_CUP_PREFIX}${id}-${year}`;
}

/**
 * Whether an id is one only this file may make. A board row carrying
 * one is dropped (cupRotation.ts, `withRotation`), so nothing typed
 * into a browser can pass itself off as a holiday's cup.
 */
export function isHolidayCupId(id: string): boolean {
  return id.startsWith(HOLIDAY_CUP_PREFIX);
}

/**
 * The holiday cup on at an instant, or null. Never more than one.
 *
 * Dated like the week's cup: the phone's OWN calendar days for the
 * window's first and last instants, because the Cups tab compares them
 * with the phone's own "today" (tournament.ts, `todayStamp`). Whether
 * the cup is on at all is decided here from the instant, by New York's
 * clock, so a phone set to another time zone turns with every other
 * phone. `ends` is the New York day, in words, for the card.
 */
export function holidayCup(now: number = Date.now(), skins: readonly DiceSkin[] = DICE_SKINS): TournamentDef | null {
  const w = cupHoliday(now, skins);
  if (!w) return null;
  const holiday = holidayById(w.holiday);
  const rule = HOLIDAY_CUPS[w.holiday];
  return {
    id: holidayCupId(w.holiday, w.first.year),
    name: holiday.cup,
    blurb: rule.blurb,
    mode: rule.mode,
    difficulty: rule.difficulty,
    target: rule.target,
    prize: { ...rule.prize, item: { kind: 'dice', id: holiday.prize } },
    opens: todayStamp(new Date(w.opens)),
    closes: todayStamp(new Date(w.closes - 1)),
    ends: cupEnds(w, now),
  };
}

/**
 * Whether a cup may hand over a holiday dice at an instant: only the
 * holiday cup that is on right now, and only the one dice it is for.
 * Asked by prizes.ts (`resolveItem`), which refuses a holiday dice on
 * every other route.
 */
export function awardsHolidayDice(
  cupId: string | undefined,
  skinId: string,
  now: number = Date.now(),
  skins: readonly DiceSkin[] = DICE_SKINS,
): boolean {
  if (cupId === undefined) return false;
  const cup = holidayCup(now, skins);
  return cup !== null && cup.id === cupId && cup.prize.item?.id === skinId;
}
