import { chestDay, nextChestMidnight } from './dailyChest';
import { COIN_ITEMS, CoinItem, Rarity } from './rarity';

/**
 * Today's Six: six dice and battlefields on sale for coins, new every day.
 *
 * David, 14 Dec 2026: "There should also be 6 random dice/arenas
 * available in the shop every day and the prices should all be raised a
 * decent bit. The more rare items should obviously appear less often."
 *
 * THE SAME SIX ON EVERY PHONE, with nothing running anywhere. The six
 * for a day are worked out from the day's number, the way the weekly cup
 * and the quests are, so there is no server and nothing to store. The
 * day turns at midnight in New York (easternTime.ts, through the free
 * chest's own `chestDay`, so the chest and the six turn together).
 *
 * THE DRAW, for day d:
 *   - Six different coin items (rarity.ts COIN_ITEMS), drawn one at a
 *     time by a seeded roll, each item weighted by its rarity
 *     (SIX_WEIGHTS): a Common is eight times as likely to be picked as a
 *     Legendary. Over a year a Common is there about one day in five, a
 *     Legendary about one day in thirty.
 *   - At least one die and at least one battlefield. When the draw has
 *     none of a kind, its last pick is drawn again from that kind alone.
 *   - Never the exact same six two days running. Even days keep their
 *     draw as it comes. An odd day draws again until its six differ from
 *     the day before's AND the day after's, both even and so both
 *     already settled; every pair of neighbors has one odd day in it, so
 *     no two neighbors can match, and no day has to look further back
 *     than its own neighbors.
 *   - Shown cheapest first.
 *
 * Each is sold at its ordinary price. Nothing here is a discount, and
 * nothing is offered that a box could not also hold.
 */

/** How many are offered a day. */
export const SIX = 6;

/** How heavily an item of each rarity is weighted in the draw. */
export const SIX_WEIGHTS: Record<Rarity, number> = {
  common: 8,
  rare: 4,
  epic: 2,
  legendary: 1,
};

/** The day an instant falls on: whole New York days, the chest's own count. */
export function sixDay(utcMs: number): number {
  return chestDay(utcMs);
}

/** The instant the next six arrive: the coming midnight in New York. */
export function nextSixChange(utcMs: number): number {
  return nextChestMidnight(utcMs);
}

/** A small seeded generator (mulberry32): the same rolls for the same seed. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One weighted pick from a pool. */
function pick(pool: readonly CoinItem[], rng: () => number): CoinItem {
  const total = pool.reduce((sum, item) => sum + SIX_WEIGHTS[item.rarity], 0);
  let at = rng() * total;
  for (const item of pool) {
    at -= SIX_WEIGHTS[item.rarity];
    if (at < 0) return item;
  }
  return pool[pool.length - 1];
}

/** One draw for a day; `attempt` gives an odd day its second tries. */
function draw(day: number, attempt: number, pool: readonly CoinItem[]): CoinItem[] {
  const rng = seeded(Math.imul(day, 2654435761) ^ Math.imul(attempt + 1, 40503) ^ 0x51c5);
  // A fresh generator's first values lean on the seed; let a few go by.
  for (let i = 0; i < 4; i++) rng();
  const chosen: CoinItem[] = [];
  while (chosen.length < SIX) {
    chosen.push(pick(pool.filter((item) => !chosen.includes(item)), rng));
  }
  for (const kind of ['arena', 'dice'] as const) {
    if (chosen.some((item) => item.kind === kind)) continue;
    chosen.pop();
    chosen.push(pick(pool.filter((item) => item.kind === kind), rng));
  }
  return chosen.sort((a, b) => a.price - b.price || a.key.localeCompare(b.key));
}

function sameSix(a: readonly CoinItem[], b: readonly CoinItem[]): boolean {
  return a.every((item) => b.includes(item));
}

const isOdd = (day: number) => Math.abs(day % 2) === 1;

/**
 * The six for a day, cheapest first. The same answer on every phone.
 * `pool` is what can be drawn, COIN_ITEMS in the game; a parameter so
 * tests/holidays.test.ts can prove a holiday item is never one of them.
 */
export function dailySix(day: number, pool: readonly CoinItem[] = COIN_ITEMS): CoinItem[] {
  if (!isOdd(day)) return draw(day, 0, pool);
  const before = draw(day - 1, 0, pool);
  const after = draw(day + 1, 0, pool);
  for (let attempt = 0; attempt < 64; attempt++) {
    const six = draw(day, attempt, pool);
    if (!sameSix(six, before) && !sameSix(six, after)) return six;
  }
  // Sixty-four draws all matching a neighbor cannot happen with 82 items.
  return draw(day, 0, pool);
}

/** Today's six, by the clock. */
export function todaysSix(now: number = Date.now()): CoinItem[] {
  return dailySix(sixDay(now));
}

/** Whether a wallet key is one of today's six: the only time coins buy it directly. */
export function inTodaysSix(key: string, now: number = Date.now()): boolean {
  return todaysSix(now).some((item) => item.key === key);
}
