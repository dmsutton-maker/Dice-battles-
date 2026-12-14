import AsyncStorage from '@react-native-async-storage/async-storage';
import { grantCoins } from './currency';
import { easternLocalToUtc, easternOffsetMs } from './easternTime';

/**
 * The free chest at the top of the Shop.
 *
 * David, 9 Dec 2026: "Add a free coins thing at the top of the shop that
 * is just some free coins you can claim every 24 hours and it can be 25
 * coins, 50 coins, 75 coins, 100 coins, or 250 coins with the bigger
 * amounts getting increasingly more rare and 250 coins being only like 1
 * percent chance. You should have to click on a mystery chest and tap the
 * chest a few times to open it ... on the third tap it opens and spews
 * out the amount of coins that you won."
 *
 * ONE A DAY, AND THE DAY TURNS AT MIDNIGHT IN NEW YORK. The first
 * version counted 24 hours from the last opening; David, the same day:
 * "No it should be from midnight est". So it is the same day the quests
 * and the cups keep (easternTime.ts), daylight saving included, and the
 * same for every phone wherever it is: open one at 11pm New York time
 * and there is another an hour later.
 *
 * This file is the rules: what can be in it, how often, and the one
 * function that opens it. The drawing and the tapping are in
 * src/demo/DailyChest.tsx.
 *
 * It is FREE and stays free. Nothing here can be bought, sped up or
 * re-rolled, with coins or with money: a chest of random size that could
 * be paid for is a loot box, and this is a game for five-year-olds.
 *
 * The Mystery Boxes David asked for on 14 Dec 2026 (mysteryBox.ts) ARE
 * paid for, with coins, and are a different thing with their own rules:
 * the chances are shown before buying. This chest is still not one of
 * them and still cannot be paid for.
 */

/** How many taps open it. The first two only shake it. */
export const CHEST_TAPS = 3;

/**
 * What can be inside, and how often, in chances out of a hundred.
 * Each bigger prize is rarer than the one before it, and the biggest is
 * one chest in a hundred. On average a chest holds 45.5 coins, about an
 * eighth of the cheapest die (350 coins since 14 Dec 2026).
 */
export const CHEST_PRIZES: readonly { coins: number; chance: number }[] = [
  { coins: 25, chance: 50 },
  { coins: 50, chance: 30 },
  { coins: 75, chance: 14 },
  { coins: 100, chance: 5 },
  { coins: 250, chance: 1 },
];

/** The most a chest can hold: the last and rarest prize of the table. */
export const CHEST_MAX = Math.max(...CHEST_PRIZES.map((p) => p.coins));

/**
 * The line over the open chest.
 *
 * David, 14 Dec 2026: "The free chest should say jackpot if you get the
 * max payout." So "JACKPOT!" is for the biggest prize of the table and
 * for nothing else, read from the table (`max`) rather than from a
 * number written here: a chest retuned to hold more keeps the word on
 * its new top prize, and the old one gets an ordinary cheer.
 */
export function chestCheer(won: number, max: number = CHEST_MAX): string {
  if (won >= max) return 'JACKPOT!';
  if (won >= 100) return 'Big win!';
  if (won >= 75) return 'Great one!';
  if (won >= 50) return 'Nice one!';
  return 'Nice!';
}

/** What a chest holds, for a roll between 0 and 1. */
export function rollChest(rand: () => number = Math.random): number {
  const total = CHEST_PRIZES.reduce((sum, p) => sum + p.chance, 0);
  let at = Math.min(Math.max(rand(), 0), 0.999999) * total;
  for (const prize of CHEST_PRIZES) {
    if (at < prize.chance) return prize.coins;
    at -= prize.chance;
  }
  return CHEST_PRIZES[0].coins;
}

export interface ChestState {
  /** When the last chest was opened (epoch millis), or null for never. */
  openedAt: number | null;
  /**
   * Set only while `openedAt` is AHEAD of the clock: when the clock was
   * first seen to be behind it (settledChest). Missing the rest of the
   * time, which is nearly always.
   */
  behindSince?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The New York date an instant falls on, as a count of whole days. */
export function chestDay(utcMs: number): number {
  return Math.floor((utcMs + easternOffsetMs(utcMs)) / DAY_MS);
}

/** The instant the New York day after this one begins. */
export function nextChestMidnight(utcMs: number): number {
  return easternLocalToUtc((chestDay(utcMs) + 1) * DAY_MS);
}

/**
 * How long until the next chest, in millis. 0 means it is ready.
 *
 * Ready when the last one was opened on an EARLIER New York day than
 * today; otherwise the wait is until midnight there.
 *
 * A time of opening that is still in the future is read as "just now".
 * That is a phone whose clock has been set back since (a child who found
 * the setting, mostly): without it, setting the clock back a day would
 * make today a different day from the one written down, and the chest
 * would open again, and again. Read as now, it simply waits for
 * midnight.
 *
 * ONE midnight, and that needs `behindSince`. "Just now" is never an
 * earlier day, so by itself this rule kept the chest shut until the
 * real time passed what was written down: set the clock three days
 * ahead, open a chest, set it back, and the card said "Next chest in
 * 11h" that evening and the next and the next. So the first time the
 * clock is seen behind the time written down, THAT time is written down
 * beside it (settledChest), and "just now" becomes "when the clock was
 * first seen put back": a day later it is an earlier day, and the chest
 * is ready.
 */
export function chestWait(state: ChestState, now: number): number {
  if (state.openedAt === null) return 0;
  const opened =
    state.openedAt > now ? Math.min(state.behindSince ?? now, now) : state.openedAt;
  if (chestDay(opened) < chestDay(now)) return 0;
  return Math.max(nextChestMidnight(now) - now, 0);
}

/**
 * The chest's times put right for a clock that has moved, to be kept
 * and saved in place of what was there. Anything that needs nothing
 * comes back as it was (the same object, so a caller can tell).
 *
 *  - The time of opening is ahead of the clock, and this is the first
 *    look since: `behindSince` is now.
 *  - It is still ahead, and midnight in New York has passed since that
 *    first look: the chest has waited its night. The time of opening
 *    BECOMES that first look, an honest time in the past, and the chest
 *    stays ready until it is opened however the clock moves on.
 *  - The clock is back at or past the time of opening: `behindSince` is
 *    forgotten and the ordinary rule is the only one.
 *
 * WHY NOT SIMPLY WRITE "NOW" OVER A TIME THAT IS AHEAD. That was the
 * first fix, and a test caught what it gave away: open today's chest,
 * set the clock back a day, look at the Shop, set the clock right, and
 * the time written down is yesterday's, so today's chest opens a second
 * time, as often as anybody cares to do it. Keeping the real time of
 * opening until a night has passed means a clock put back and then put
 * RIGHT finds the chest exactly as it left it.
 *
 * WHAT IT STILL CANNOT TELL APART, because a phone has no other clock
 * to ask: a clock that was wrong and has been corrected, from a clock
 * that was right, was put back a day, and was then put forward to a
 * time just short of the opening. Both are "the time written down is
 * ahead, and a midnight has passed since that was first seen", and the
 * first of them must get its chest. So that second dance does win a
 * chest. Putting the clock forward a day has always won one in a single
 * step, so nothing is to be had here that was not to be had more easily
 * already.
 */
export function settledChest(state: ChestState, now: number): ChestState {
  if (state.openedAt === null) return state;
  if (state.openedAt <= now) {
    return state.behindSince === undefined ? state : { openedAt: state.openedAt };
  }
  const since = Math.min(state.behindSince ?? now, now);
  if (chestDay(since) < chestDay(now)) return { openedAt: since };
  return since === state.behindSince ? state : { openedAt: state.openedAt, behindSince: since };
}

/** "5h 12m", "42m", "less than a minute". */
export function waitLabel(ms: number): string {
  const minutes = Math.ceil(ms / 60000);
  if (minutes <= 1) return 'less than a minute';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

const STORAGE_KEY = 'dice-battles:daily-chest';

let current: ChestState = { openedAt: null };

export function getChest(): ChestState {
  return current;
}

function read(parsed: unknown): ChestState {
  const time = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  const saved = parsed as { openedAt?: unknown; behindSince?: unknown } | null;
  const openedAt = time(saved?.openedAt);
  const behindSince = time(saved?.behindSince);
  return openedAt !== null && behindSince !== null ? { openedAt, behindSince } : { openedAt };
}

export async function loadChest(now: number = Date.now()): Promise<ChestState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) current = read(JSON.parse(raw));
  } catch {
    // No saved time means a chest is ready, which is the kind mistake.
  }
  return settleChest(now);
}

/**
 * Put the chest's times right for a clock that has moved (settledChest),
 * in memory and in the save, and answer the chest as it now stands.
 * Called when the save is read, whenever the Shop's card looks at the
 * clock, and before a chest is opened, so a clock that has been put back
 * is noticed on the day it happens and the wait is one night from then.
 * Writes nothing when there is nothing to put right.
 */
export function settleChest(now: number = Date.now()): ChestState {
  const settled = settledChest(current, now);
  if (settled !== current) {
    current = settled;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
  }
  return current;
}

/**
 * Open the chest: roll it, put the coins in the wallet, and that is
 * today's (New York's today) opened.
 * Answers how many coins were in it, or null when it is not ready (and
 * then nothing has been paid or opened).
 *
 * The coins are in the wallet and the time is written down BEFORE this
 * returns, so the animation that follows is only a show: closing the
 * game half way through it loses nothing and wins nothing twice.
 */
export function openChest(now: number = Date.now(), rand: () => number = Math.random): number | null {
  if (chestWait(settleChest(now), now) > 0) return null;
  const coins = rollChest(rand);
  current = { openedAt: now };
  grantCoins(coins);
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
  return coins;
}

export function resetChestForTests(state: ChestState = { openedAt: null }): void {
  current = state;
}
