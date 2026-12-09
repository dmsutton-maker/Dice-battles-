import AsyncStorage from '@react-native-async-storage/async-storage';
import { grantCoins } from './currency';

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
 * This file is the rules: what can be in it, how often, and the one
 * function that opens it. The drawing and the tapping are in
 * src/demo/DailyChest.tsx.
 *
 * It is FREE and stays free. Nothing here can be bought, sped up or
 * re-rolled, with coins or with money: a chest of random size that could
 * be paid for is a loot box, and this is a game for five-year-olds.
 */

/** How long after one chest the next is ready. */
export const CHEST_EVERY_MS = 24 * 60 * 60 * 1000;

/** How many taps open it. The first two only shake it. */
export const CHEST_TAPS = 3;

/**
 * What can be inside, and how often, in chances out of a hundred.
 * Each bigger prize is rarer than the one before it, and the biggest is
 * one chest in a hundred. On average a chest holds 45.5 coins, about a
 * fifth of the cheapest die in the Shop.
 */
export const CHEST_PRIZES: readonly { coins: number; chance: number }[] = [
  { coins: 25, chance: 50 },
  { coins: 50, chance: 30 },
  { coins: 75, chance: 14 },
  { coins: 100, chance: 5 },
  { coins: 250, chance: 1 },
];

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
}

/**
 * How long until the next chest, in millis. 0 means it is ready.
 *
 * Never more than a day. If the phone's clock has been set BACK since
 * the last chest (a trip across time zones, or a child who found the
 * setting), the stored time is in the future and the plain sum would say
 * "come back next month"; a full day from now is the longest anybody is
 * ever asked to wait.
 */
export function chestWait(state: ChestState, now: number): number {
  if (state.openedAt === null) return 0;
  const left = state.openedAt + CHEST_EVERY_MS - now;
  return Math.min(Math.max(left, 0), CHEST_EVERY_MS);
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
  const at = (parsed as { openedAt?: unknown } | null)?.openedAt;
  return { openedAt: typeof at === 'number' && Number.isFinite(at) && at > 0 ? at : null };
}

export async function loadChest(): Promise<ChestState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) current = read(JSON.parse(raw));
  } catch {
    // No saved time means a chest is ready, which is the kind mistake.
  }
  return current;
}

/**
 * Open the chest: roll it, put the coins in the wallet, start the wait.
 * Answers how many coins were in it, or null when it is not ready (and
 * then nothing at all has changed).
 *
 * The coins are in the wallet and the time is written down BEFORE this
 * returns, so the animation that follows is only a show: closing the
 * game half way through it loses nothing and wins nothing twice.
 */
export function openChest(now: number = Date.now(), rand: () => number = Math.random): number | null {
  if (chestWait(current, now) > 0) return null;
  const coins = rollChest(rand);
  current = { openedAt: now };
  grantCoins(coins);
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
  return coins;
}

export function resetChestForTests(state: ChestState = { openedAt: null }): void {
  current = state;
}
