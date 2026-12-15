import './storageMock';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { getWallet, owns, resetWalletForTests } from '../src/game/currency';
import { ROTATION_CUPS, rotationCup, withRotation } from '../src/game/cupRotation';
import { DICE_SKINS, DiceSkin } from '../src/game/diceSkins';
import { easternParts } from '../src/game/easternTime';
import {
  awardsHolidayDice,
  HOLIDAY_CUPS,
  holidayCup,
  holidayCupId,
  isHolidayCupId,
} from '../src/game/holidayCups';
import {
  cupHoliday,
  easterSunday,
  firstOut,
  HOLIDAYS,
  holidayDice,
  holidayHow,
  HolidayId,
  holidayOnSaleId,
  holidayShelves,
  holidayWindow,
} from '../src/game/holidays';
import { itemIndex } from '../src/game/inventoryRules';
import { MODE_ORDER } from '../src/game/modes';
import { payPrize, resolveItem } from '../src/game/prizes';
import { resetProgressForTests } from '../src/game/progress';
import { resetPurchasesForTest } from '../src/game/purchases';
import {
  isTournamentDef,
  liveTournaments,
  scorableTournaments,
  scoreBattle,
  todayStamp,
  TournamentDef,
} from '../src/game/tournament';

/*
  David, 15 Dec 2026: "Make sure that the dice and arenas that are for
  specific holidays or events get what they need like maybe a special
  event cup to win it and make sure they are released on time".

  Two things are proved here. That each holiday has a cup which hands
  over its dice, inside the two-cup rule (AGENTS.md, "Cups"). And that
  the shelf and the cup come out ON TIME: every New York day from
  14 Dec 2026 to 31 Dec 2028 is walked, with New York's midnight taken
  from the machine's own time-zone tables as a second opinion on
  easternTime.ts, and the instants either side of it checked.
*/
const root = join(__dirname, '..');
const code = (file: string) => readFileSync(join(root, file), 'utf8');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const utc = (iso: string) => Date.parse(iso);

interface NyDay {
  y: number;
  m: number;
  d: number;
}

/** New York's clock by the machine's own tables, not by easternTime.ts. */
const NY = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});
function nyClock(ms: number): NyDay & { h: number; min: number } {
  const parts = NY.formatToParts(ms);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour'), min: get('minute') };
}

/** The instant a New York day begins: whichever of 4 AM and 5 AM UTC reads 00:00 there. */
function nyMidnight(day: NyDay): number {
  for (const hour of [4, 5]) {
    const at = Date.UTC(day.y, day.m - 1, day.d, hour);
    const c = nyClock(at);
    if (c.h === 0 && c.min === 0 && c.d === day.d && c.m === day.m && c.y === day.y) return at;
  }
  throw new Error(`no midnight found for ${day.y}-${day.m}-${day.d}`);
}

const plus = (day: NyDay, n: number): NyDay => {
  const at = new Date(Date.UTC(day.y, day.m - 1, day.d + n));
  return { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
};
const ordinal = (day: NyDay) => Date.UTC(day.y, day.m - 1, day.d) / DAY;
const stamp = (day: NyDay) => `${day.y}-${String(day.m).padStart(2, '0')}-${String(day.d).padStart(2, '0')}`;

/** Easter Sundays, from the published tables (not from holidays.ts). */
const EASTER: Record<number, [number, number]> = {
  2026: [4, 5],
  2027: [3, 28],
  2028: [4, 16],
  2029: [4, 1],
  2030: [4, 21],
  2031: [4, 13],
  2032: [3, 28],
  2033: [4, 17],
  2034: [4, 9],
  2035: [3, 25],
};

/** The windows as the brief wrote them: [month, day] first and last, both inside. */
const FIXED: Record<Exclude<HolidayId, 'easter'>, [number, number, number, number]> = {
  newyear: [12, 26, 1, 5],
  valentine: [2, 1, 2, 14],
  stpatrick: [3, 8, 3, 17],
  july4: [6, 27, 7, 6],
  halloween: [10, 17, 10, 31],
};

/** The window a New York day is inside, as its first and last day, worked out the long way; or null. */
function expectedWindow(id: HolidayId, day: NyDay): { first: NyDay; last: NyDay } | null {
  if (id === 'easter') {
    const [em, ed] = EASTER[day.y];
    const last = plus({ y: day.y, m: em, d: ed }, 1);
    const first = plus(last, -13);
    return ordinal(day) >= ordinal(first) && ordinal(day) <= ordinal(last) ? { first, last } : null;
  }
  const [fm, fd, tm, td] = FIXED[id];
  for (const y of [day.y - 1, day.y]) {
    const first = { y, m: fm, d: fd };
    const last = { y: tm < fm ? y + 1 : y, m: tm, d: td };
    if (ordinal(day) >= ordinal(first) && ordinal(day) <= ordinal(last)) return { first, last };
  }
  return null;
}

/** The six, by the brief: holiday, the dice its cup awards, the cup's name, the first day it is ever out. */
const SIX: { id: HolidayId; dice: string; cup: string; first: string }[] = [
  { id: 'newyear', dice: 'fireworks', cup: "New Year's Cup", first: '2026-12-26' },
  { id: 'valentine', dice: 'sweetheart', cup: "Valentine's Cup", first: '2027-02-01' },
  { id: 'stpatrick', dice: 'luckyclover', cup: "St. Patrick's Cup", first: '2027-03-08' },
  { id: 'easter', dice: 'easteregg', cup: 'Easter Cup', first: '2027-03-16' },
  { id: 'july4', dice: 'stars', cup: 'Fourth of July Cup', first: '2027-06-27' },
  { id: 'halloween', dice: 'pumpkin', cup: 'Halloween Cup', first: '2027-10-17' },
];

/** Which holiday's cup should be on: of the open ones, the one whose last day comes first. */
function expectedCup(day: NyDay): { id: HolidayId; first: NyDay; last: NyDay } | null {
  let best: { id: HolidayId; first: NyDay; last: NyDay } | null = null;
  for (const { id } of SIX) {
    const w = expectedWindow(id, day);
    if (w && (best === null || ordinal(w.last) < ordinal(best.last))) best = { id, ...w };
  }
  return best;
}

/** Two board cups running the whole time, so the tab is always as full as it can get. */
const boardCup = (id: string, extra: Partial<TournamentDef> = {}): TournamentDef => ({
  id,
  name: id,
  blurb: '',
  mode: 'classic',
  difficulty: 'easy',
  target: 3,
  prize: { coins: { min: 1, max: 2 }, trophies: 1 },
  opens: '2026-01-01',
  closes: '2029-12-31',
  ...extra,
});
const BOARD = [boardCup('board-a'), boardCup('board-b')];

function fresh(owned: string[] = []): void {
  resetProgressForTests({ trophies: 0, best: 0 });
  resetWalletForTests({ coins: 0, owned });
  resetPurchasesForTest({ owned: [] });
}

const shelved = (at: number) => new Set(holidayShelves(at).flatMap((s) => s.items.map((i) => i.id)));
const shown = (at: number, board: TournamentDef[] = BOARD) => liveTournaments(withRotation(board, at), todayStamp(new Date(at)));
const holidayCupsIn = (cups: TournamentDef[]) => cups.filter((t) => isHolidayCupId(t.id));

const START: NyDay = { y: 2026, m: 12, d: 14 };
const END: NyDay = { y: 2028, m: 12, d: 31 };

suite('holiday cups · the six', () => {
  test('every holiday has a cup, named for it, awarding the dice it already has', () => {
    assertEqual(HOLIDAYS.length, 6, 'six holidays');
    assertEqual(Object.keys(HOLIDAY_CUPS).sort().join(','), HOLIDAYS.map((h) => h.id).sort().join(','), 'a cup for each');
    for (const { id, dice, cup } of SIX) {
      const h = HOLIDAYS.find((x) => x.id === id)!;
      assertEqual(h.cup, cup, `${id}: the cup's name`);
      assertEqual(h.prize, dice, `${id}: the prize`);
      const skin = DICE_SKINS.find((s) => s.id === dice);
      assert(skin !== undefined && skin.event === id, `${dice} is not ${id}'s dice`);
      assert(skin!.price !== undefined && skin!.price > 0, `${dice} has no price to pay somebody who owns it`);
    }
    // Nothing was made for a cup: the prizes are the six holiday dice and no others.
    assertEqual(HOLIDAYS.map((h) => h.prize).sort().join(','), holidayDice().map((s) => s.id).sort().join(','), 'the prizes are the holiday dice');
    assert(!ROTATION_CUPS.some((c) => c.prize.item && holidayDice().some((s) => s.id === c.prize.item!.id)), "a weekly cup pays a holiday dice");
  });

  test('each is hard, fair, and its own challenge, built from what a cup already is', () => {
    const asks = new Set<string>();
    /** Battles it takes on average to win `n` in a row at odds `p` of winning each. */
    const battles = (p: number, n: number) => (1 - p ** n) / (p ** n * (1 - p));
    for (const h of HOLIDAYS) {
      const rule = HOLIDAY_CUPS[h.id];
      assert(MODE_ORDER.includes(rule.mode), `${h.id}: no such mode`);
      assert(rule.difficulty === 'medium' || rule.difficulty === 'hard', `${h.cup} is on Easy`);
      assert(Number.isInteger(rule.target), `${h.cup}: target`);
      // Never as free as three on Easy; never longer than the week's own cups at that difficulty.
      assert(rule.target >= (rule.difficulty === 'hard' ? 4 : 5), `${h.cup} is too easy`);
      assert(rule.target <= (rule.difficulty === 'hard' ? 5 : 6), `${h.cup} is too hard for a ten-day window`);
      asks.add(`${rule.mode}/${rule.difficulty}/${rule.target}`);
      // Even odds on Medium, four in ten on Hard: the arithmetic in AGENTS.md.
      const about = battles(rule.difficulty === 'hard' ? 0.4 : 0.5, rule.target);
      assert(about >= 60 && about <= 70, `${h.cup} takes about ${Math.round(about)} battles`);
      const w = holidayWindow(h.id, 2027);
      const days = Math.round((w.closes - w.opens) / DAY);
      note(`${h.cup}: ${rule.target} in a row, ${rule.mode} on ${rule.difficulty}; about ${Math.round(about)} battles, ${days} days; ${rule.prize.coins.min}-${rule.prize.coins.max} coins, ${rule.prize.trophies} trophies, the ${h.prize} dice`);
      assert(rule.prize.coins.min >= 300 && rule.prize.coins.max <= 700 && rule.prize.coins.min < rule.prize.coins.max, `${h.cup}: coins`);
      assert(rule.prize.trophies >= 40 && rule.prize.trophies <= 55, `${h.cup}: trophies`);
      assert(rule.blurb.length > 0 && rule.blurb.length <= 100, `${h.cup}: blurb`);
    }
    assertEqual(asks.size, 6, 'two holiday cups ask the same thing');
    // A harder ask pays more.
    assert(HOLIDAY_CUPS.halloween.prize.coins.max > HOLIDAY_CUPS.stpatrick.prize.coins.max, 'the hardest pays no more than the easiest');
  });

  test('a cup on is a cup the game can run, carrying the year it started in', () => {
    const at = utc('2026-12-28T17:00:00Z');
    const cup = holidayCup(at)!;
    assert(cup !== null && isTournamentDef(cup), 'not a cup the game can run');
    assertEqual(cup.id, 'holiday-newyear-2026', 'id');
    assertEqual(cup.id, holidayCupId('newyear', 2026), 'id, built');
    assertEqual(cup.name, "New Year's Cup", 'name');
    assertEqual(cup.prize.item?.id, 'fireworks', 'prize');
    assertEqual(cup.ends, 'Ends January 5', 'when it ends');
    assert(cup.closes !== undefined && !cup.standing, 'a holiday cup is always on');
    // Over the year end it is still the same cup, and the same run.
    assertEqual(holidayCup(utc('2027-01-03T17:00:00Z'))!.id, 'holiday-newyear-2026', 'the cup changed at New Year');
    assertEqual(holidayCup(utc('2027-01-05T17:00:00Z'))!.ends, 'Ends today', 'the last day');
    // Next year it is a new cup, so the run starts again and it can be won again.
    assertEqual(holidayCup(utc('2027-12-28T17:00:00Z'))!.id, 'holiday-newyear-2027', 'next year');
    assertEqual(holidayCup(utc('2027-06-01T17:00:00Z')), null, 'a holiday cup in June');
  });
});

suite('holiday cups · released on time, 14 Dec 2026 to 31 Dec 2028', () => {
  test('every New York day: the shelf and the cup open at midnight on the first day and close after the last', () => {
    const firstSeen: Record<string, string> = {};
    const openings: string[] = [];
    let days = 0;
    let cupDays = 0;
    let before: { shelf: Set<string>; cup: string | null } | null = null;
    for (let day = START; ordinal(day) <= ordinal(plus(END, 1)); day = plus(day, 1)) {
      const midnight = nyMidnight(day);
      // The last instant of the day before is still the day before.
      if (before) {
        const last = midnight - 1;
        assertEqual([...shelved(last)].sort().join(','), [...before.shelf].sort().join(','), `${stamp(day)}: the shelf changed before midnight`);
        assertEqual(holidayCup(last)?.id ?? null, before.cup, `${stamp(day)}: the cup changed before midnight`);
      }
      if (ordinal(day) > ordinal(END)) break;
      days++;
      const want = expectedCup(day);
      // Midnight itself, a minute in, the middle of the day, the last minute.
      for (const at of [midnight, midnight + 60_000, midnight + 13 * HOUR, nyMidnight(plus(day, 1)) - 60_000]) {
        const when = `${stamp(day)} +${Math.round((at - midnight) / 60_000)}min`;
        assertEqual(stamp(nyClock(at)), stamp(day), `${when}: not that New York day`);
        const shelf = shelved(at);
        const cup = holidayCup(at);
        for (const { id, dice } of SIX) {
          const open = expectedWindow(id, day) !== null;
          assertEqual(shelf.has(dice), open, `${when}: ${dice} on the shelf`);
          assertEqual(holidayOnSaleId(dice, at), open, `${when}: ${dice} for sale`);
          const cupOn = want !== null && want.id === id;
          assertEqual(cup !== null && cup.prize.item?.id === dice, cupOn, `${when}: ${dice}'s cup on`);
          // Awardable by its own cup while that cup is on, and by nothing else, ever.
          const own = holidayCupId(id, (expectedWindow(id, day) ?? { first: day }).first.y);
          assertEqual(resolveItem({ kind: 'dice', id: dice }, own, at) !== null, cupOn, `${when}: ${dice} awardable by its own cup`);
          assertEqual(awardsHolidayDice(own, dice, at), cupOn, `${when}: ${dice} awardable, asked directly`);
          assertEqual(resolveItem({ kind: 'dice', id: dice }, undefined, at), null, `${when}: ${dice} awardable with no cup`);
          assertEqual(resolveItem({ kind: 'dice', id: dice }, 'board-a', at), null, `${when}: ${dice} awardable by a board cup`);
          assertEqual(resolveItem({ kind: 'dice', id: dice }, rotationCup(at).id, at), null, `${when}: ${dice} awardable by the week's cup`);
        }
        if (want) {
          assertEqual(cup!.id, holidayCupId(want.id, want.first.y), `${when}: the cup's id`);
          assertEqual(cup!.name, SIX.find((s) => s.id === want.id)!.cup, `${when}: the cup's name`);
        } else {
          assertEqual(cup, null, `${when}: a holiday cup with no holiday on`);
        }
        // The tab: the week's cup and the holiday's, or the week's and the board's first. Never three.
        const tab = shown(at);
        assertEqual(tab.length, 2, `${when}: cups on the tab`);
        assert(tab.some((t) => t.id === rotationCup(at).id), `${when}: the week's cup is not on the tab`);
        assertEqual(holidayCupsIn(tab).length, want ? 1 : 0, `${when}: holiday cups on the tab`);
        assertEqual(tab.some((t) => t.id === 'board-a'), !want, `${when}: the board's cup`);
        assert(!tab.some((t) => t.id === 'board-b'), `${when}: a third cup`);
        const scored = scorableTournaments(withRotation(BOARD, at), todayStamp(new Date(at)));
        assertEqual(scored.map((t) => t.id).sort().join(','), tab.map((t) => t.id).sort().join(','), `${when}: what a battle moves is not what the tab shows`);
        // With nothing on the board: one or two.
        assertEqual(shown(at, []).length, want ? 2 : 1, `${when}: with an empty board`);
      }
      if (want) cupDays++;
      const now = { shelf: shelved(midnight), cup: holidayCup(midnight)?.id ?? null };
      for (const { dice } of SIX) {
        if (now.shelf.has(dice) && !(before?.shelf.has(dice) ?? false)) {
          openings.push(`${dice} ${stamp(day)}`);
          if (!firstSeen[dice]) firstSeen[dice] = stamp(day);
        }
      }
      before = now;
    }
    assertEqual(days, 749, 'days walked');
    for (const { dice, first } of SIX) assertEqual(firstSeen[dice], first, `${dice} first comes out`);
    // Two more Decembers, two of everything else: each holiday in every year it should be.
    assertEqual(
      openings.join(' | '),
      [
        'fireworks 2026-12-26',
        'sweetheart 2027-02-01',
        'luckyclover 2027-03-08',
        'easteregg 2027-03-16',
        'stars 2027-06-27',
        'pumpkin 2027-10-17',
        'fireworks 2027-12-26',
        'sweetheart 2028-02-01',
        'luckyclover 2028-03-08',
        'easteregg 2028-04-04',
        'stars 2028-06-27',
        'pumpkin 2028-10-17',
        'fireworks 2028-12-26',
      ].join(' | '),
      'the release calendar',
    );
    note(`walked ${days} New York days; a holiday cup was on for ${cupDays} of them`);
    note(`openings: ${openings.join(', ')}`);
  });

  test('the first day of each is the first instant its cup and shelf exist, to the millisecond', () => {
    for (const { id, dice, first } of SIX) {
      const [y, m, d] = first.split('-').map(Number);
      const midnight = nyMidnight({ y, m, d });
      const skin = DICE_SKINS.find((s) => s.id === dice)!;
      assertEqual(firstOut(skin), midnight, `${dice}: first out`);
      assert(!shelved(midnight - 1).has(dice) && shelved(midnight).has(dice), `${dice}: the shelf`);
      // Easter's first two days are St. Patrick's last two: its cup waits (see the overlap suite).
      if (id !== 'easter') {
        assert(holidayCup(midnight - 1)?.prize.item?.id !== dice, `${dice}: its cup is on early`);
        assertEqual(holidayCup(midnight)?.prize.item?.id, dice, `${dice}: its cup at midnight`);
      }
      // Hidden until then: not in the Index, no cup, not awardable.
      fresh();
      assert(!itemIndex(0, midnight - 1).dice.some((e) => e.id === dice), `${dice} is in the Index early`);
      assert(itemIndex(0, midnight).dice.some((e) => e.id === dice), `${dice} is not in the Index on its first day`);
      for (let back = 1; back <= 10; back++) {
        const at = midnight - back * DAY;
        if (at < utc('2026-12-14T05:00:00Z')) break;
        assert(holidayCup(at)?.prize.item?.id !== dice, `${dice}: a cup ${back} days early`);
      }
    }
    // Today, 15 Dec 2026: no holiday cup, no shelf, none of the six anywhere.
    const today = utc('2026-12-15T17:00:00Z');
    assertEqual(holidayCup(today), null, 'a holiday cup today');
    assertEqual(holidayShelves(today).length, 0, 'a shelf today');
    assert(!itemIndex(0, today).dice.some((e) => SIX.some((s) => s.dice === e.id)), 'a holiday dice is listed today');
  });

  test('the daylight-saving changes and the year end do not move a midnight', () => {
    // Clocks change 14 Mar 2027 (inside St. Patrick's), 7 Nov 2027, 12 Mar 2028, 5 Nov 2028.
    const stp = holidayWindow('stpatrick', 2027);
    assertEqual(stp.opens, utc('2027-03-08T05:00:00Z'), "St. Patrick's opens in winter time");
    assertEqual(stp.closes, utc('2027-03-18T04:00:00Z'), "and closes in summer time, an hour 'earlier'");
    assertEqual(holidayCup(utc('2027-03-18T03:59:59Z'))!.name, "St. Patrick's Cup", 'the last second');
    assertEqual(holidayCup(utc('2027-03-18T04:00:00Z'))!.name, 'Easter Cup', 'midnight');
    // The year end: one window, one cup, across it.
    const ny = holidayWindow('newyear', 2026);
    assertEqual(ny.opens, utc('2026-12-26T05:00:00Z'), "New Year's opens");
    assertEqual(ny.closes, utc('2027-01-06T05:00:00Z'), "New Year's closes");
    assertEqual(holidayCup(utc('2026-12-26T04:59:59Z')), null, 'the second before');
    assertEqual(holidayCup(utc('2026-12-26T05:00:00Z'))!.id, 'holiday-newyear-2026', 'midnight');
    assertEqual(holidayCup(utc('2027-01-01T05:00:00Z'))!.id, 'holiday-newyear-2026', "New Year's Day");
    assertEqual(holidayCup(utc('2027-01-06T04:59:59Z'))!.id, 'holiday-newyear-2026', 'the last second');
    assertEqual(holidayCup(utc('2027-01-06T05:00:00Z')), null, 'midnight after');
    // Summer: the Fourth of July opens and closes at 4 AM UTC.
    assertEqual(holidayCup(utc('2027-06-27T03:59:59Z')), null, 'before the Fourth');
    assertEqual(holidayCup(utc('2027-06-27T04:00:00Z'))!.name, 'Fourth of July Cup', 'the Fourth');
    assertEqual(holidayCup(utc('2027-07-07T04:00:00Z')), null, 'after the Fourth');
    // Halloween ends a week before the clocks go back; easternTime agrees with the machine there too.
    assertEqual(holidayCup(utc('2027-11-01T03:59:59Z'))!.name, 'Halloween Cup', 'the last second of Halloween');
    assertEqual(holidayCup(utc('2027-11-01T04:00:00Z')), null, 'the first of November');
    for (let at = utc('2026-12-14T00:00:00Z'); at < utc('2029-01-02T00:00:00Z'); at += HOUR) {
      const ours = easternParts(at);
      const theirs = nyClock(at);
      assert(ours.year === theirs.y && ours.month === theirs.m && ours.day === theirs.d, `easternTime disagrees with the machine at ${new Date(at).toISOString()}`);
    }
  });

  test('Easter 2027 is the 14 days ending Easter Monday, 29 March: it opens on 16 March', () => {
    assertEqual(`${easterSunday(2027).month}-${easterSunday(2027).day}`, '3-28', 'Easter Sunday 2027');
    const w = holidayWindow('easter', 2027);
    assertEqual(`${w.last.month}-${w.last.day}`, '3-29', 'Easter Monday');
    assertEqual(`${w.first.month}-${w.first.day}`, '3-16', 'thirteen days before it');
    assertEqual(Math.round((w.closes - w.opens) / DAY), 14, 'fourteen days');
    const w28 = holidayWindow('easter', 2028);
    assertEqual(`${w28.first.month}-${w28.first.day} to ${w28.last.month}-${w28.last.day}`, '4-4 to 4-17', 'Easter 2028');
  });
});

suite('holiday cups · a phone in another time zone, or offline', () => {
  test('the cup turns at New York midnight wherever the phone thinks it is', () => {
    const before = process.env.TZ;
    const zones = ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kolkata', 'America/Los_Angeles', 'Europe/London', 'America/New_York', 'UTC'];
    const offsets = new Set<number>();
    try {
      for (const zone of zones) {
        process.env.TZ = zone;
        offsets.add(new Date(utc('2027-01-01T12:00:00Z')).getTimezoneOffset());
        for (const { id, dice } of SIX) {
          for (const year of [2026, 2027, 2028]) {
            const w = holidayWindow(id, year);
            if (w.opens < firstOut(DICE_SKINS.find((s) => s.id === dice)!)) continue;
            // Its own cup's first instant: after St. Patrick's, for an Easter that overlaps it.
            let start = w.opens;
            while (cupHoliday(start)?.holiday !== id) start += HOUR;
            for (const [at, on] of [
              [start - 1, false],
              [start, true],
              [start + 30 * 60_000, true],
              [w.closes - 1, true],
              [w.closes, false],
            ] as [number, boolean][]) {
              const tab = shown(at);
              const own = holidayCupsIn(tab).some((t) => t.prize.item?.id === dice);
              assertEqual(own, on, `${zone}: ${dice}'s cup on the tab at ${new Date(at).toISOString()}`);
              assert(tab.length <= 2, `${zone}: three cups`);
              const scored = scorableTournaments(withRotation(BOARD, at), todayStamp(new Date(at)));
              assertEqual(scored.some((t) => t.prize.item?.id === dice), on, `${zone}: ${dice}'s cup scored at ${new Date(at).toISOString()}`);
              // The words are New York's day, not the phone's.
              if (on && id === 'newyear') assert(/^Ends (January 5|today)$/.test(holidayCupsIn(tab)[0].ends ?? ''), `${zone}: "${holidayCupsIn(tab)[0].ends}"`);
            }
          }
        }
      }
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
    // If the machine ignored the zone changes this proved nothing: say so.
    assert(offsets.size >= 5, `the machine did not change time zone (${[...offsets].join(', ')})`);
    note(`time zones tried: ${zones.join(', ')} (${offsets.size} different offsets)`);
  });

  test('nothing is fetched, stored or asked of the phone to decide it', () => {
    for (const file of ['src/game/holidayCups.ts', 'src/game/holidays.ts', 'src/game/easternTime.ts']) {
      const body = code(file)
        .split('\n')
        .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
        .join('\n');
      assert(!/fetch\(|AsyncStorage|XMLHttpRequest|getTimezoneOffset|Intl\./.test(body), `${file} asks the network, the disk or the phone's time zone`);
    }
    // The only use of the phone's own calendar is to date the card the way the tab reads dates.
    const cups = code('src/game/holidayCups.ts');
    assertEqual((cups.match(/todayStamp\(/g) ?? []).length, 2, 'holidayCups.ts reads the phone calendar somewhere new');
    // Offline is an empty board: the week's cup and the holiday's are both there.
    const tab = shown(utc('2026-12-28T17:00:00Z'), []);
    assertEqual(tab.map((t) => t.name).sort().join(' + '), [rotationCup(utc('2026-12-28T17:00:00Z')).name, "New Year's Cup"].sort().join(' + '), 'offline');
  });
});

suite('holiday cups · two cups, never three', () => {
  test('a board cup yields to the holiday cup and comes back after', () => {
    const during = shown(utc('2026-12-28T17:00:00Z'));
    assertEqual(during.length, 2, 'during');
    assert(during.some((t) => t.id === 'holiday-newyear-2026') && !during.some((t) => t.id.startsWith('board-')), 'the board cup did not yield');
    const after = shown(utc('2027-01-06T17:00:00Z'));
    assert(after.some((t) => t.id === 'board-a') && holidayCupsIn(after).length === 0, 'the board cup did not come back');
    // A cup that is coming is a card too: it does not make three either.
    const coming = boardCup('board-soon', { opens: '2027-01-20', closes: '2027-01-30' });
    assertEqual(shown(utc('2026-12-28T17:00:00Z'), [coming]).length, 2, 'with a coming cup');
    assert(!shown(utc('2026-12-28T17:00:00Z'), [coming]).some((t) => t.id === 'board-soon'), 'the coming cup pushed in');
  });

  test('the board cannot pass a cup off as a holiday cup, or win a holiday dice', () => {
    const at = utc('2026-12-28T17:00:00Z');
    const fakeCup = boardCup('holiday-newyear-2026', { name: 'Not the real one', target: 1, prize: { coins: { min: 1, max: 2 }, trophies: 1, item: { kind: 'dice', id: 'fireworks' } } });
    const naming = boardCup('board-fireworks', { target: 1, ends: 'Ends never', prize: { coins: { min: 1, max: 2 }, trophies: 1, item: { kind: 'dice', id: 'fireworks' } } });
    const all = withRotation([fakeCup, naming], at);
    assertEqual(all.filter((t) => t.id === 'holiday-newyear-2026').length, 1, 'two cups under the holiday id');
    assertEqual(all.find((t) => t.id === 'holiday-newyear-2026')!.name, "New Year's Cup", 'the board replaced the holiday cup');
    assertEqual(all.find((t) => t.id === 'board-fireworks')!.ends, undefined, "a board cup kept a holiday cup's closing words");
    assertEqual(resolveItem(naming.prize.item!, naming.id, at), null, 'a board cup can award a holiday dice');
    // Out of season the same, and with the holiday id too.
    const june = utc('2027-06-01T17:00:00Z');
    assertEqual(withRotation([fakeCup], june).some((t) => isHolidayCupId(t.id)), false, 'a holiday id from the board in June');
    assertEqual(resolveItem({ kind: 'dice', id: 'fireworks' }, 'holiday-newyear-2026', june), null, 'awardable in June');
    assertEqual(resolveItem({ kind: 'dice', id: 'fireworks' }, 'holiday-newyear-2027', at), null, "awardable by another year's cup");
    assertEqual(resolveItem({ kind: 'dice', id: 'sweetheart' }, 'holiday-newyear-2026', at), null, "awardable by another holiday's cup");
    fresh();
    const paid = payPrize(naming.prize, () => 0, naming.id, at);
    assert(paid.item === null && paid.insteadOf === null && !owns('fireworks'), 'a board cup handed over a holiday dice');
    assertEqual(paid.coins, 1, 'and still pays its coins');
    // The season pass asks with no cup at all.
    assert(/resolveItem\(s\.item\)/.test(code('src/demo/SeasonPassCard.tsx')) && /resolveItem\(reward\.item\)/.test(code('src/demo/SeasonPassCard.tsx')), 'the pass card asks some other way');
  });

  test("St. Patrick's and an early Easter: one holiday cup at a time, the sooner to end first, both get their days", () => {
    const overlapYears: number[] = [];
    let fewest = Infinity;
    for (let year = 2027; year <= 2100; year++) {
      const stp = holidayWindow('stpatrick', year);
      const easter = holidayWindow('easter', year);
      // Easter never ends before St. Patrick's does, so St. Patrick's is always the first of the two.
      assert(easter.closes > stp.closes, `${year}: Easter ends before St. Patrick's`);
      const overlap = easter.opens < stp.closes;
      if (overlap) overlapYears.push(year);
      let stpDays = 0;
      let easterDays = 0;
      for (let at = Math.min(stp.opens, easter.opens) + 12 * HOUR; at < easter.closes; at += DAY) {
        const cup = holidayCup(at);
        const inStp = at >= stp.opens && at < stp.closes;
        const inEaster = at >= easter.opens && at < easter.closes;
        if (!inStp && !inEaster) {
          assertEqual(cup, null, `${year}: a cup between the two`);
          continue;
        }
        assertEqual(cup!.name, inStp ? "St. Patrick's Cup" : 'Easter Cup', `${year}: which cup at ${new Date(at).toISOString()}`);
        if (inStp) stpDays++;
        else easterDays++;
        assert(shown(at).length === 2 && holidayCupsIn(shown(at)).length === 1, `${year}: not exactly one holiday cup on the tab`);
        // Both dice stay on the shelf while both holidays are open.
        if (inStp && inEaster) {
          assertEqual(holidayShelves(at).length, 2, `${year}: both shelves`);
          assertEqual(holidayHow({ id: 'easteregg', event: 'easter' }, at), `In the Shop until ${['', '', '', 'March', 'April'][easter.last.month]} ${easter.last.day}`, `${year}: the Easter dice's line while its cup waits`);
          assertEqual(resolveItem({ kind: 'dice', id: 'easteregg' }, holidayCupId('easter', year), at), null, `${year}: the Easter dice awardable while its cup waits`);
          assert(/^Win the St\. Patrick's Cup or buy it in the Shop /.test(holidayHow({ id: 'luckyclover', event: 'stpatrick' }, at)), `${year}: the clover's line`);
        }
      }
      assertEqual(stpDays, 10, `${year}: St. Patrick's Cup days`);
      // The handover is at New York midnight after 17 March, to the millisecond.
      if (overlap) {
        assertEqual(holidayCup(stp.closes - 1)!.name, "St. Patrick's Cup", `${year}: before the handover`);
        assertEqual(holidayCup(stp.closes)!.name, 'Easter Cup', `${year}: at the handover`);
        assertEqual(holidayCup(stp.closes)!.id, `holiday-easter-${year}`, `${year}: the Easter cup's id`);
        assert(/^Win the Easter Cup or buy it in the Shop /.test(holidayHow({ id: 'easteregg', event: 'easter' }, stp.closes)), `${year}: the Easter dice's line once its cup is on`);
      } else {
        assertEqual(easterDays, 14, `${year}: Easter Cup days with no overlap`);
      }
      fewest = Math.min(fewest, easterDays);
      if (year === 2027 || year === 2032) assertEqual(easterDays, 12, `${year}: Easter Cup days`);
      if (year === 2035) assertEqual(easterDays, 9, '2035: Easter Cup days');
      if (year === 2028) assertEqual(easterDays, 14, '2028: Easter Cup days');
    }
    // The published Easters: 28 Mar 2027, 28 Mar 2032, 25 Mar 2035 overlap; 2028 to 2031, 2033 and 2034 do not.
    assertEqual(overlapYears.filter((y) => y <= 2035).join(','), '2027,2032,2035', 'the overlap years to 2035');
    assert(fewest >= 6, `the Easter Cup gets only ${fewest} days in some year`);
    note(`overlap years to 2100: ${overlapYears.join(', ')}; the Easter Cup never gets fewer than ${fewest} days`);
    // 2027, day by day: 16 and 17 March are St. Patrick's, 18 to 29 March are Easter's.
    assertEqual(holidayCup(utc('2027-03-15T17:00:00Z'))!.name, "St. Patrick's Cup", '15 March');
    assertEqual(holidayCup(utc('2027-03-16T17:00:00Z'))!.name, "St. Patrick's Cup", '16 March');
    assertEqual(holidayCup(utc('2027-03-17T17:00:00Z'))!.ends, 'Ends today', '17 March');
    assertEqual(holidayCup(utc('2027-03-18T17:00:00Z'))!.name, 'Easter Cup', '18 March');
    assertEqual(holidayCup(utc('2027-03-18T17:00:00Z'))!.ends, 'Ends March 29', '18 March, the words');
    assertEqual(holidayCup(utc('2027-03-29T17:00:00Z'))!.name, 'Easter Cup', '29 March');
    assertEqual(holidayCup(utc('2027-03-30T17:00:00Z')), null, '30 March');
  });
});

suite('holiday cups · winning one', () => {
  test('the cup hands over the dice; somebody who has it is paid its price in coins instead', () => {
    const at = utc('2026-12-28T17:00:00Z');
    const cup = holidayCup(at)!;
    fresh();
    const won = payPrize(cup.prize, () => 0, cup.id, at);
    assertEqual(won.item?.id, 'fireworks', 'the dice was not handed over');
    assertEqual(won.item?.name, 'Fireworks Dice', 'what it is called');
    assert(owns('fireworks'), 'the dice is not in the cupboard');
    assertEqual(won.coins, cup.prize.coins.min, 'coins');
    assertEqual(won.trophies, 45, 'trophies');
    // Bought on the shelf first (or won last year): its price, in coins.
    fresh(['fireworks']);
    const again = payPrize(cup.prize, () => 0, cup.id, at);
    assert(again.item === null && again.insteadOf?.id === 'fireworks', 'a second copy was handed over');
    assertEqual(again.coins, cup.prize.coins.min + 2000, 'its shelf price, in coins');
    assertEqual(getWallet().coins, cup.prize.coins.min + 2000, 'in the wallet');
    // Each of the six pays its own shelf price.
    for (const { id, dice } of SIX) {
      const w = holidayWindow(id, 2028);
      const when = w.closes - 12 * HOUR;
      const c = holidayCup(when)!;
      assertEqual(c.prize.item?.id, dice, `${id}: the 2028 cup's prize`);
      fresh([dice]);
      const paid = payPrize(c.prize, () => 0, c.id, when);
      assertEqual(paid.coins - c.prize.coins.min, DICE_SKINS.find((s) => s.id === dice)!.price!, `${dice}: paid instead`);
    }
    // After the window the same cup pays its coins and trophies and no dice.
    fresh();
    const late = payPrize(cup.prize, () => 0, cup.id, utc('2027-01-06T05:00:00Z'));
    assert(late.item === null && late.insteadOf === null && !owns('fireworks'), 'the dice was handed over after the window');
  });

  test('a battle moves it like any cup, and a run does not carry to next year', () => {
    const at = utc('2026-12-28T17:00:00Z');
    const cups = scorableTournaments(withRotation(BOARD, at), todayStamp(new Date(at)));
    const cup = cups.find((t) => isHolidayCupId(t.id))!;
    let states: Record<string, { streak: number; best: number; won: boolean }> = {};
    let wonNow: TournamentDef[] = [];
    for (let n = 0; n < cup.target; n++) {
      const scored = scoreBattle(cups, states, { mode: cup.mode, difficulty: cup.difficulty, outcome: 'won' });
      states = { ...states, ...scored.changed };
      wonNow = scored.won;
      if (n < cup.target - 1) assert(!scored.won.some((t) => t.id === cup.id), `won after ${n + 1}`);
    }
    assert(wonNow.some((t) => t.id === cup.id), 'five in a row did not win it');
    // On Easy it does not count.
    assertEqual(scoreBattle(cups, {}, { mode: cup.mode, difficulty: 'easy', outcome: 'won' }).changed[cup.id], undefined, 'an Easy win counted');
    // Next year: a different id, so a clean slate and a prize to win again.
    const next = utc('2027-12-28T17:00:00Z');
    const nextCup = scorableTournaments(withRotation(BOARD, next), todayStamp(new Date(next))).find((t) => isHolidayCupId(t.id))!;
    assert(nextCup.id !== cup.id, "next year's cup has this year's id");
    assertEqual(states[nextCup.id], undefined, "this year's run is next year's");
    const first = scoreBattle([nextCup], states, { mode: nextCup.mode, difficulty: nextCup.difficulty, outcome: 'won' });
    assertEqual(first.changed[nextCup.id].streak, 1, 'next year starts at one');
    assert(!first.changed[nextCup.id].won, 'next year starts already won');
  });

  test('a holiday whose dice is not out yet has no cup', () => {
    // The Fireworks, as if it had shipped in June 2027: no cup this December, one next.
    const late: DiceSkin[] = DICE_SKINS.map((s) => (s.id === 'fireworks' ? { ...s, eventSince: '2027-06-01' } : s));
    assertEqual(holidayCup(utc('2026-12-28T17:00:00Z'), late), null, 'a cup for a hidden dice');
    assertEqual(cupHoliday(utc('2026-12-28T17:00:00Z'), late), null, 'asked of the holidays');
    assertEqual(holidayCup(utc('2027-12-28T17:00:00Z'), late)!.name, "New Year's Cup", 'the year after');
    // A holiday with no dice at all has none either.
    assertEqual(holidayCup(utc('2026-12-28T17:00:00Z'), DICE_SKINS.filter((s) => s.event === undefined)), null, 'a cup with no prize');
  });
});

suite('holiday cups · the words', () => {
  test('the card says the prize and the day it ends; the Index says both ways to get it', () => {
    const fireworks = DICE_SKINS.find((s) => s.id === 'fireworks')!;
    assertEqual(holidayHow(fireworks, utc('2026-12-28T17:00:00Z')), "Win the New Year's Cup or buy it in the Shop until January 5", 'in season');
    assertEqual(holidayHow(fireworks, utc('2027-01-05T17:00:00Z')), "Win the New Year's Cup or buy it in the Shop today only", 'the last day');
    assertEqual(holidayHow(fireworks, utc('2027-06-01T17:00:00Z')), "Back for New Year's", 'out of season');
    fresh();
    const entry = itemIndex(0, utc('2026-12-28T17:00:00Z')).dice.find((e) => e.id === 'fireworks')!;
    assertEqual(entry.how, "Win the New Year's Cup or buy it in the Shop until January 5", 'the Index card');
    assertEqual(itemIndex(0, utc('2027-06-01T17:00:00Z')).dice.find((e) => e.id === 'fireworks')!.how, "Back for New Year's", 'the Index card in June');
    // Another dice of the same holiday, not the cup's prize, is the Shop's alone.
    assertEqual(holidayHow({ id: 'some-other', event: 'newyear' }, utc('2026-12-28T17:00:00Z')), 'In the Shop until January 5', 'a second dice of the holiday');
    const screen = code('src/demo/TournamentScreen.tsx');
    assert(/const closing = t\.ends \?\? closingLabel\(t, today\);/.test(screen), 'the card does not say the day a holiday cup ends');
    assert(/resolveItem\(t\.prize\.item, t\.id\)/.test(screen), "the card cannot show a holiday cup's prize");
    assert(/payPrize\(cup\.prize, undefined, cup\.id\)/.test(code('src/demo/DiceDemoScreen.tsx')), 'a won holiday cup is paid without saying which cup it is');
    // The chip on the card.
    const cup = holidayCup(utc('2026-12-28T17:00:00Z'))!;
    assertEqual(resolveItem(cup.prize.item!, cup.id, utc('2026-12-28T17:00:00Z'))?.name, 'Fireworks Dice', 'the prize chip');
  });

  test('nothing a player reads says "die", names a year, has an emoji or is spelled the British way', () => {
    const said: string[] = [];
    for (const h of HOLIDAYS) said.push(h.cup, HOLIDAY_CUPS[h.id].blurb);
    for (let at = utc('2026-12-14T17:00:00Z'); at < utc('2029-01-01T00:00:00Z'); at += DAY) {
      const cup = holidayCup(at);
      if (cup) said.push(cup.name, cup.blurb, cup.ends!);
      for (const skin of holidayDice()) if (at >= firstOut(skin)) said.push(holidayHow(skin, at));
    }
    const lines = [...new Set(said)];
    for (const line of lines) {
      assert(!/\bdie\b/i.test(line), `"${line}" says die`);
      assert(!/\b(19|20)\d\d\b/.test(line), `"${line}" names a year`);
      assert(!/colour|favourite|grey|centre|theatre|jewell|honour|neighbour/i.test(line), `"${line}" is not American spelling`);
      assert(/^[\x20-\x7e]*$/.test(line), `"${line}" has something other than plain letters in it`);
    }
    for (const { cup } of SIX) assert(lines.includes(cup), `${cup} was never on`);
    assert(lines.includes('Ends October 31') && lines.includes('Ends today') && lines.includes('Back for Halloween'), 'a line is missing');
    // Every quoted sentence in the file, too.
    const quoted = code('src/game/holidayCups.ts')
      .split('\n')
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
      .flatMap((line) => [...line.matchAll(/['"`]([^'"`]*\s[^'"`]*)['"`]/g)].map((m) => m[1]));
    for (const line of quoted) assert(!/\bdie\b/i.test(line), `"${line}" says die`);
  });
});
