import { DICE_SKINS, DiceSkin } from './diceSkins';
import { easternLocalToUtc, easternParts } from './easternTime';
import { CoinItem, skinRarity } from './rarity';

/**
 * Holiday items: dice that can only be had during their holiday, every year.
 *
 * David, 14 Dec 2026: "Make most of these items available now, but make
 * some of them unobtainable now, especially ones for what I am about to
 * say. Make some special event or holiday themed dice like new years or
 * valentines day or any other stuff like that".
 *
 * A dice skin with `event: <HolidayId>` (diceSkins.ts) is a holiday item.
 * This file is the whole of the rule: the table of holidays, when each
 * one's window is open, and what that means for an item. Every phone
 * works it out alike from the New York date (easternTime.ts, daylight
 * saving included), the way the weekly cup and the season pass are, so
 * nothing runs on a server and nothing is stored.
 *
 * WHAT A HOLIDAY ITEM IS:
 *
 *   - Priced in coins, so it has a rarity like any dice, but its route is
 *     'event' (rarity.ts): never in a Mystery Box, never in Today's Six,
 *     never a pass prize, and a cup prize in exactly one place: its own
 *     holiday's cup, while that cup is on (`cupHoliday` below,
 *     holidayCups.ts).
 *   - Bought for coins on the Shop's "limited time" shelf, which is there
 *     only while a holiday's window is open (`holidayShelves`).
 *   - HIDDEN UNTIL ITS FIRST WINDOW. Before the first time its holiday
 *     comes round after the item shipped (`since`), it is shown and
 *     counted nowhere, like a season that has not started
 *     (`holidayHidden`, asked by inventoryRules.ts).
 *   - LISTED FOR EVER AFTER. From then on it is in the Index; outside
 *     its window one that is not owned is grayed out with "Back for
 *     Valentine's Day" and cannot be bought. One that is owned is kept
 *     for ever and used like any dice.
 *
 * Everything here takes `now`, so the tests can walk the calendar
 * (tests/holidays.test.ts). docs/holiday-items.md has the decisions and
 * how to add an item.
 */

export type HolidayId = 'newyear' | 'valentine' | 'stpatrick' | 'easter' | 'july4' | 'halloween';

/** A New York calendar day. `month` is 1 to 12. */
export interface Day {
  year: number;
  month: number;
  day: number;
}

export interface HolidayDef {
  id: HolidayId;
  /** As a player reads it: "Valentine's Day". */
  name: string;
  /** The grayed card's line outside the window. No year in it. */
  back: string;
  /** Its cup, as a player reads it: "Valentine's Cup" (holidayCups.ts). */
  cup: string;
  /** The id of the one dice its cup awards. Something that already exists, never made for the cup. */
  prize: string;
  /**
   * The day this holiday's items shipped (YYYY-MM-DD, New York). An item
   * stays hidden until the first window still open on, or opening after,
   * this day. A skin's own `eventSince` replaces it for that one item.
   */
  since: string;
  /** The first and last New York day of the window that STARTS in `year`. Both days are inside it. */
  window: (year: number) => { first: Day; last: Day };
}

/**
 * Western Easter Sunday, by the anonymous Gregorian algorithm (Meeus,
 * Jones, Butcher). 2027 is 28 March, 2028 is 16 April.
 */
export function easterSunday(year: number): Day {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

/** A day moved on by `n` whole days (`n` may be negative). */
export function addDays(from: Day, n: number): Day {
  const at = new Date(Date.UTC(from.year, from.month - 1, from.day + n));
  return { year: at.getUTCFullYear(), month: at.getUTCMonth() + 1, day: at.getUTCDate() };
}

/** How long the Easter window is: the 14 days ending on Easter Monday. */
export const EASTER_DAYS = 14;

const fixed =
  (fromMonth: number, fromDay: number, toMonth: number, toDay: number) =>
  (year: number): { first: Day; last: Day } => ({
    first: { year, month: fromMonth, day: fromDay },
    // A window that ends in an earlier month than it starts runs over the year end.
    last: { year: toMonth < fromMonth ? year + 1 : year, month: toMonth, day: toDay },
  });

/** When every holiday's first items shipped. */
const FIRST_SHIPPED = '2026-12-14';

/** The holidays, in the order the year meets them from January. */
export const HOLIDAYS: readonly HolidayDef[] = [
  {
    id: 'newyear',
    name: "New Year's",
    back: "Back for New Year's",
    cup: "New Year's Cup",
    prize: 'fireworks',
    since: FIRST_SHIPPED,
    // 26 December to 5 January: the one window that runs over the year end.
    window: fixed(12, 26, 1, 5),
  },
  {
    id: 'valentine',
    name: "Valentine's Day",
    back: "Back for Valentine's Day",
    cup: "Valentine's Cup",
    prize: 'sweetheart',
    since: FIRST_SHIPPED,
    window: fixed(2, 1, 2, 14),
  },
  {
    id: 'stpatrick',
    name: "St. Patrick's Day",
    back: "Back for St. Patrick's Day",
    cup: "St. Patrick's Cup",
    prize: 'luckyclover',
    since: FIRST_SHIPPED,
    window: fixed(3, 8, 3, 17),
  },
  {
    id: 'easter',
    name: 'Easter',
    back: 'Back for Easter',
    cup: "Easter Cup",
    prize: 'easteregg',
    since: FIRST_SHIPPED,
    // Moves every year: the 14 days ending on Easter Monday.
    window: (year) => {
      const monday = addDays(easterSunday(year), 1);
      return { first: addDays(monday, -(EASTER_DAYS - 1)), last: monday };
    },
  },
  {
    id: 'july4',
    name: 'Fourth of July',
    back: 'Back for the Fourth of July',
    cup: "Fourth of July Cup",
    prize: 'stars',
    since: FIRST_SHIPPED,
    window: fixed(6, 27, 7, 6),
  },
  {
    id: 'halloween',
    name: 'Halloween',
    back: 'Back for Halloween',
    cup: "Halloween Cup",
    prize: 'pumpkin',
    since: FIRST_SHIPPED,
    window: fixed(10, 17, 10, 31),
  },
];

export function holidayById(id: HolidayId): HolidayDef {
  return HOLIDAYS.find((h) => h.id === id)!;
}

/** Midnight in New York at the start of a day, as the instant it is. */
export function dayStartUtc(day: Day): number {
  return easternLocalToUtc(Date.UTC(day.year, day.month - 1, day.day));
}

/** One opening of a holiday. */
export interface HolidayWindow {
  holiday: HolidayId;
  first: Day;
  last: Day;
  /** The first instant inside it: midnight in New York on `first`. */
  opens: number;
  /** The first instant AFTER it: midnight in New York at the end of `last`. */
  closes: number;
}

/** The window of a holiday that starts in a given year. */
export function holidayWindow(id: HolidayId, year: number): HolidayWindow {
  const { first, last } = holidayById(id).window(year);
  return { holiday: id, first, last, opens: dayStartUtc(first), closes: dayStartUtc(addDays(last, 1)) };
}

/** The window of a holiday that is open at an instant, or null. */
export function openWindow(id: HolidayId, now: number = Date.now()): HolidayWindow | null {
  const { year } = easternParts(now);
  // Last year's window can still be open in January (New Year's).
  for (const y of [year - 1, year]) {
    const w = holidayWindow(id, y);
    if (now >= w.opens && now < w.closes) return w;
  }
  return null;
}

/** Whether a holiday's window is open at an instant. */
export function holidayOpen(id: HolidayId, now: number = Date.now()): boolean {
  return openWindow(id, now) !== null;
}

/** The holidays whose windows are open at an instant, in the table's order. */
export function openHolidays(now: number = Date.now()): HolidayDef[] {
  return HOLIDAYS.filter((h) => holidayOpen(h.id, now));
}

/** The next window of a holiday to OPEN after an instant. */
export function nextWindow(id: HolidayId, now: number = Date.now()): HolidayWindow {
  const { year } = easternParts(now);
  for (const y of [year - 1, year, year + 1]) {
    const w = holidayWindow(id, y);
    if (w.opens > now) return w;
  }
  return holidayWindow(id, year + 2);
}

/** The part of a skin the rules read. */
export type EventSkin = Pick<DiceSkin, 'id' | 'event' | 'eventSince'>;

/** The day an item shipped: its own `eventSince`, or its holiday's `since`. */
function sinceOf(skin: EventSkin): number {
  const [year, month, day] = (skin.eventSince ?? holidayById(skin.event!).since).split('-').map(Number);
  return dayStartUtc({ year, month, day });
}

/**
 * The instant a holiday item first comes out: the start of the first
 * window of its holiday that is still open on the day it shipped or
 * opens after it. (An item shipped half way through its holiday is out
 * from the day it shipped.) Before this it is hidden everywhere.
 */
export function firstOut(skin: EventSkin): number {
  const since = sinceOf(skin);
  const { year } = easternParts(since);
  for (let y = year - 1; ; y++) {
    const w = holidayWindow(skin.event!, y);
    if (w.closes > since) return Math.max(w.opens, since);
  }
}

/**
 * Whether a skin is a holiday item whose first window has not come yet:
 * shown nowhere, counted nowhere. False for every ordinary dice.
 */
export function holidayHidden(skin: EventSkin, now: number = Date.now()): boolean {
  return skin.event !== undefined && now < firstOut(skin);
}

/** The same, asked by id of the game's own dice. */
export function holidayHiddenId(id: string, now: number = Date.now(), skins: readonly DiceSkin[] = DICE_SKINS): boolean {
  const skin = skins.find((s) => s.id === id);
  return skin !== undefined && holidayHidden(skin, now);
}

/**
 * Whether coins can buy a holiday item right now: its holiday's window
 * is open and the item is out. The ONLY time a holiday item is for sale.
 */
export function holidayOnSale(skin: EventSkin, now: number = Date.now()): boolean {
  return skin.event !== undefined && !holidayHidden(skin, now) && holidayOpen(skin.event, now);
}

/** The same, asked by id of the game's own dice. */
export function holidayOnSaleId(id: string, now: number = Date.now(), skins: readonly DiceSkin[] = DICE_SKINS): boolean {
  const skin = skins.find((s) => s.id === id);
  return skin !== undefined && holidayOnSale(skin, now);
}

/** Every holiday item among a list of skins (the game's own by default). */
export function holidayDice(skins: readonly DiceSkin[] = DICE_SKINS): DiceSkin[] {
  return skins.filter((s) => s.event !== undefined);
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * The holiday whose CUP is on at an instant, as its open window, or null.
 *
 * David, 15 Dec 2026: "Make sure that the dice and arenas that are for
 * specific holidays or events get what they need like maybe a special
 * event cup to win it and make sure they are released on time".
 *
 * A holiday's cup runs for exactly the days its shelf does, with one
 * exception that keeps the Cups page at two cups (the week's and this
 * one, AGENTS.md "Cups"): when two holidays are open on the same day
 * (St. Patrick's Day and an early Easter), only ONE has its cup on, the
 * one that closes sooner. The other's cup starts the moment the first
 * closes, so each still gets its days. Both stay on the Shop's shelf
 * throughout.
 *
 * A holiday whose prize is not out yet (`holidayHidden`) has no cup:
 * before its first window nothing about it is shown anywhere.
 */
export function cupHoliday(now: number = Date.now(), skins: readonly DiceSkin[] = DICE_SKINS): HolidayWindow | null {
  let best: HolidayWindow | null = null;
  for (const h of HOLIDAYS) {
    const w = openWindow(h.id, now);
    if (!w) continue;
    const prize = skins.find((s) => s.id === h.prize);
    if (!prize || prize.event !== h.id || holidayHidden(prize, now)) continue;
    // Strictly sooner, so two closing together fall to the table's order.
    if (best === null || w.closes < best.closes) best = w;
  }
  return best;
}

/** Whether a holiday's cup is the one on at an instant. */
export function holidayCupOn(id: HolidayId, now: number = Date.now(), skins: readonly DiceSkin[] = DICE_SKINS): boolean {
  return cupHoliday(now, skins)?.holiday === id;
}

/** The cup card's closing line: "Ends January 5", and "Ends today" on the last day. */
export function cupEnds(w: HolidayWindow, now: number = Date.now()): string {
  return onLastDay(w, now) ? 'Ends today' : `Ends ${dayWords(w.last)}`;
}

/** "January 5". */
export function dayWords(day: Day): string {
  return `${MONTHS[day.month - 1]} ${day.day}`;
}

/** Whether an instant is on a window's last New York day. */
function onLastDay(w: HolidayWindow, now: number): boolean {
  return now >= dayStartUtc(w.last);
}

/**
 * The shelf's heading while a holiday is open: "New Year's: here until
 * January 5", and on the last day "New Year's: last day today". Empty
 * when the holiday is not open.
 */
export function shelfHeading(id: HolidayId, now: number = Date.now()): string {
  const w = openWindow(id, now);
  if (!w) return '';
  const name = holidayById(id).name;
  return onLastDay(w, now) ? `${name}: last day today` : `${name}: here until ${dayWords(w.last)}`;
}

/**
 * The quiet line for a holiday item that is not owned, on its grayed
 * Index card and on its preview's button: where and when it is got.
 * "In the Shop until January 5" inside its window, "Back for New
 * Year's" outside. Never a year.
 *
 * The dice its holiday's cup awards says both ways of getting it, while
 * that cup is on: "Win the New Year's Cup or buy it in the Shop until
 * January 5". On a day its cup is waiting behind another holiday's
 * (`cupHoliday`), and for any other dice of the holiday, the line is
 * the Shop's alone, because that is then the only way.
 */
export function holidayHow(skin: EventSkin, now: number = Date.now(), skins: readonly DiceSkin[] = DICE_SKINS): string {
  const holiday = holidayById(skin.event!);
  const w = holidayOnSale(skin, now) ? openWindow(holiday.id, now) : null;
  if (!w) return holiday.back;
  const until = onLastDay(w, now) ? 'today only' : `until ${dayWords(w.last)}`;
  if (skin.id === holiday.prize && holidayCupOn(holiday.id, now, skins)) {
    return `Win the ${holiday.cup} or buy it in the Shop ${until}`;
  }
  return `In the Shop ${until}`;
}

/** One holiday's part of the limited time shelf. */
export interface HolidayShelf {
  holiday: HolidayDef;
  /** "New Year's: here until January 5". */
  heading: string;
  /** Its dice, cheapest first, shaped like a card of Today's Six. */
  items: CoinItem[];
}

/**
 * The Shop's limited time shelf at an instant: one part for every open
 * holiday that has at least one item out. EMPTY most of the year, and
 * then the Shop draws no shelf at all.
 */
export function holidayShelves(now: number = Date.now(), skins: readonly DiceSkin[] = DICE_SKINS): HolidayShelf[] {
  const shelves: HolidayShelf[] = [];
  for (const holiday of openHolidays(now)) {
    const items = skins
      .filter((s) => s.event === holiday.id && s.price !== undefined && holidayOnSale(s, now))
      .sort((a, b) => a.price! - b.price! || a.id.localeCompare(b.id))
      .map((s) => ({
        kind: 'dice' as const,
        id: s.id,
        name: s.name,
        key: s.id,
        price: s.price!,
        rarity: skinRarity(s),
      }));
    if (items.length > 0) shelves.push({ holiday, heading: shelfHeading(holiday.id, now), items });
  }
  return shelves;
}

/** The instant the shelf next changes: the nearest opening or closing of any holiday. */
export function nextShelfChange(now: number = Date.now()): number {
  let next = Infinity;
  for (const h of HOLIDAYS) {
    const open = openWindow(h.id, now);
    next = Math.min(next, open ? open.closes : nextWindow(h.id, now).opens);
  }
  return next;
}
