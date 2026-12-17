import AsyncStorage from '@react-native-async-storage/async-storage';
import { AiDifficultyId } from './ai';
import { COIN_CODE_MAX, markCheated } from './progress';
import { RewardRange, rollReward } from './rewards';
import { noteSaveChanged } from './saveChanges';

/**
 * Coins: the in-game currency, earned by playing and spent in the Store.
 *
 * Deliberately separate from trophies. Trophies are your RANK — they go up
 * and down with wins and losses and decide what the ladder has unlocked.
 * Coins are a REWARD — they only ever accumulate, and losing never takes
 * them away, so a bad run still leaves something to show for it.
 *
 * Nothing bought with coins can affect a roll: the Store sells dice shells
 * and battlefields, never anything that touches the six face colours.
 */
export interface Wallet {
  coins: number;
  /** Everything bought with coins, by item id. */
  owned: string[];
}

/**
 * Coins per battle, as ranges — the payout varies inside the band so the
 * number is worth looking at each time. Winning pays properly; losing
 * still pays a little, so a young player on a losing streak is still
 * working toward something. Harder battles pay more.
 *
 * A loss never SUBTRACTS coins. That is the whole difference from
 * trophies: trophies are rank and can fall, coins only accumulate.
 */
export const COIN_REWARDS: Record<
  AiDifficultyId,
  { win: RewardRange; loss: RewardRange }
> = {
  easy: { win: { min: 10, max: 20 }, loss: { min: 3, max: 7 } },
  medium: { win: { min: 25, max: 45 }, loss: { min: 6, max: 14 } },
  hard: { win: { min: 50, max: 85 }, loss: { min: 10, max: 20 } },
};

/** A tie is a draw, not a loss — it pays the losing rate. */
export const COIN_TIE_MULTIPLIER = 1;

const STORAGE_KEY = 'dice-battles:wallet';

let current: Wallet = { coins: 0, owned: [] };

export function getWallet(): Wallet {
  return current;
}

/**
 * Items that have been renamed, old id to new.
 *
 * `champion` became `amethyst` on 25 Sep 2026, hours after it shipped,
 * because David asked for the name to change. An id in `owned` is how
 * the game knows a thing is yours, so a rename without this line takes
 * the die back off anybody who had already won it — and the only way to
 * win it is six Hard wins in a row, which is the last thing to make
 * somebody do twice.
 *
 * Almost certainly nobody has one. "Almost certainly" is the reason
 * this is eight lines rather than an argument.
 */
const RENAMED: Record<string, string> = { champion: 'amethyst' };

/** A saved wallet, whatever wrote it, as a valid one. */
function readWallet(parsed: Record<string, unknown>): Wallet {
  const coins = parsed.coins;
  return {
    coins: typeof coins === 'number' && Number.isFinite(coins) ? Math.max(0, Math.floor(coins)) : 0,
    owned: Array.isArray(parsed.owned)
      ? Array.from(
          new Set(
            parsed.owned
              .filter((id: unknown): id is string => typeof id === 'string')
              .map((id: string) => RENAMED[id] ?? id),
          ),
        )
      : [],
  };
}

export async function loadWallet(): Promise<Wallet> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) current = readWallet(JSON.parse(raw));
  } catch {
    // Defaults are fine if storage is unavailable.
  }
  return current;
}

/**
 * Put a whole wallet back — the server's backup after a reinstall
 * (cloudSave.ts), read exactly as a saved one is. Junk changes nothing.
 */
export function restoreWallet(saved: unknown): boolean {
  if (!saved || typeof saved !== 'object') return false;
  current = readWallet(saved as Record<string, unknown>);
  persist();
  return true;
}

function persist(): void {
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
  noteSaveChanged();
}

/** Pay out for a finished battle. Returns the coins awarded, never negative. */
export function awardCoins(
  outcome: 'won' | 'lost' | 'tie',
  difficulty: AiDifficultyId,
  rng: () => number = Math.random,
): number {
  const rates = COIN_REWARDS[difficulty];
  const band = outcome === 'won' ? rates.win : rates.loss;
  const rolled = rollReward(band, rng);
  const amount =
    outcome === 'tie' ? Math.round(rolled * COIN_TIE_MULTIPLIER) : rolled;
  current = { ...current, coins: current.coins + amount };
  persist();
  return amount;
}

/** Hand over coins that were won — a cup prize. Returns the new balance. */
export function grantCoins(amount: number): number {
  current = { ...current, coins: current.coins + Math.max(0, Math.floor(amount)) };
  persist();
  return current.coins;
}

/**
 * The coin codes in Settings (secretCodes.ts). They set the balance
 * outright rather than topping it up, so the Store can be looked at from
 * any budget — including a smaller one than you already had, which is how
 * you check that a price you cannot afford still reads as unaffordable.
 *
 * Nothing already bought is taken away: `owned` is a record of what was
 * bought, and rewriting it would make the Inventory lie.
 */
export function setCoins(coins: number): number {
  const asked = Number.isFinite(coins) ? Math.floor(coins) : 0;
  current = { ...current, coins: Math.max(0, Math.min(asked, COIN_CODE_MAX)) };
  persist();
  // Typed coins buy real dice, and dice are what the Collector achievement
  // counts, so this has to flag the save exactly as the trophy code does.
  markCheated();
  return current.coins;
}

/**
 * Spend coins on something that is not an item — a tournament entry fee.
 * Refuses rather than going negative, like buyWithCoins, but records no
 * ownership: there is nothing to own.
 */
export function spendCoins(amount: number): boolean {
  const cost = Math.max(0, Math.floor(amount));
  if (current.coins < cost) return false;
  current = { ...current, coins: current.coins - cost };
  persist();
  return true;
}

export function canAfford(price: number): boolean {
  return current.coins >= price;
}

export function owns(itemId: string): boolean {
  return current.owned.includes(itemId);
}

export type PurchaseResult =
  | { ok: true; coins: number }
  | { ok: false; reason: 'already-owned' | 'too-expensive' };

/** Spend coins on an item. Refuses rather than going negative. */
export function buyWithCoins(itemId: string, price: number): PurchaseResult {
  if (owns(itemId)) return { ok: false, reason: 'already-owned' };
  if (!canAfford(price)) return { ok: false, reason: 'too-expensive' };
  current = {
    coins: current.coins - price,
    owned: [...current.owned, itemId],
  };
  persist();
  return { ok: true, coins: current.coins };
}

/**
 * Put an item in the cupboard without charging for it — a tournament
 * prize.
 *
 * The same shelf a purchase lands on, deliberately. `owned` has never
 * meant "paid for", whatever its neighbours in this file do: it is the
 * list the Inventory and every unlock check read, so a won item and a
 * bought one have to arrive in the same place or half the game would not
 * see it. Idempotent, because a prize is paid once and a retry must not
 * leave two entries behind.
 */
export function grantItem(itemId: string): boolean {
  if (!itemId || owns(itemId)) return false;
  current = { ...current, owned: [...current.owned, itemId] };
  persist();
  return true;
}

/**
 * A Mystery Box paid for and what was in it put away, as ONE change and
 * one write (mysteryBox.ts openBox).
 *
 * One step rather than spendCoins followed by grantItem, so there is
 * never a saved wallet in which the coins have gone and the prize has
 * not arrived. Refuses, changing nothing, when the coins are not there
 * or the item is already owned: a box never lands on something owned,
 * so that would be a mistake upstream, and nobody is charged for one.
 */
export function settleBox(cost: number, prize: { coins?: number; item?: string }): boolean {
  const price = Math.max(0, Math.floor(cost));
  if (current.coins < price) return false;
  if (prize.item && owns(prize.item)) return false;
  const gain = Math.max(0, Math.floor(prize.coins ?? 0));
  current = {
    coins: current.coins - price + gain,
    owned: prize.item ? [...current.owned, prize.item] : current.owned,
  };
  persist();
  return true;
}

/**
 * Take one item out of the cupboard — a retired die being refunded
 * (loadout.ts refundRetiredDice). The one place an `owned` entry is
 * removed on its own; clearPurchases below is the RESET code's sweep.
 */
export function takeBackItem(itemId: string): boolean {
  if (!owns(itemId)) return false;
  current = { ...current, owned: current.owned.filter((id) => id !== itemId) };
  persist();
  return true;
}

/**
 * Forget everything bought with coins, so the Store can be walked through
 * again from nothing. The RESET code in DiceDemoScreen.
 *
 * Only the ids passed in are let go. Everything else in `owned` (season
 * pass items, cup prizes, kept arenas) can never be earned a second time,
 * so it stays. The caller passes the coin-shop list (`coinShopItemIds` in
 * loadout.ts): that module already imports this one, so importing it back
 * here would be a cycle.
 *
 * Coins are deliberately NOT refunded: the point is to buy the items a
 * second time and see the shelf work, which a refund would skip past.
 * Returns how many items were let go.
 */
export function clearPurchases(coinShopIds: readonly string[]): number {
  const sold = new Set(coinShopIds);
  const kept = current.owned.filter((id) => !sold.has(id));
  const removed = current.owned.length - kept.length;
  if (removed === 0) return 0;
  current = { ...current, owned: kept };
  persist();
  return removed;
}

/** Test-only reset so suites do not leak state between cases. */
export function resetWalletForTests(wallet: Wallet = { coins: 0, owned: [] }): void {
  current = { ...wallet, owned: [...wallet.owned] };
}
