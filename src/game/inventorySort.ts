import type { ArenaId } from '../arena/arenas';
import { skinById } from './diceSkins';
import { ARENA_PRICES, arenaKey } from './loadout';
import { RARITIES, Rarity } from './rarity';

/**
 * SORTING THE INVENTORY, both sub-tabs.
 *
 * David, 15 Dec 2026: "Add a way in the inventory and index to sort by
 * rarity, when you obtained them(just say obtained), or anything else
 * like that. And make sure you can do ascending or descending".
 *
 * The rules only, free of React and of storage, so the tests can hold
 * the screen to them. The screen hands over what it was going to draw
 * and draws what comes back, in the new order: nothing is added and
 * nothing is taken out, so an item hidden from the Inventory (a season
 * still to come, a holiday not yet opened) stays hidden under every
 * sort, and the "You have 12 of 110" count is the same whichever is
 * chosen.
 *
 * Each section is sorted on its own: dice stay with dice and
 * battlefields with battlefields.
 *
 * `asc` is the natural way up for each option: Common to Legendary,
 * oldest to newest, A to Z, cheapest to dearest. `desc` is the reverse.
 * Ties always fall back to rarity (Common first) and then the name
 * (A to Z), whichever direction is chosen, so two draws of the same list
 * never come out in a different order.
 */

export type SortKey = 'rarity' | 'obtained' | 'name' | 'price';
export type SortDir = 'asc' | 'desc';
export interface InventorySort {
  key: SortKey;
  dir: SortDir;
}

/** The options, in the order the control shows them. */
export const SORT_KEYS: readonly SortKey[] = ['rarity', 'obtained', 'name', 'price'];

/** What each option says on its button. */
export const SORT_LABELS: Record<SortKey, string> = {
  rarity: 'Rarity',
  obtained: 'Obtained',
  name: 'Name',
  price: 'Price',
};

/** Which way the list runs, in words, for the arrow and its caption. */
const DIRECTION_LABELS: Record<SortKey, Record<SortDir, string>> = {
  rarity: { desc: 'Rarest first', asc: 'Most common first' },
  obtained: { desc: 'Newest first', asc: 'Oldest first' },
  name: { asc: 'A to Z', desc: 'Z to A' },
  price: { desc: 'Highest first', asc: 'Lowest first' },
};

export function directionLabel(sort: InventorySort): string {
  return DIRECTION_LABELS[sort.key][sort.dir];
}

/** The same sort the other way round. */
export function flipped(sort: InventorySort): InventorySort {
  return { key: sort.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' };
}

/**
 * The way each option starts when it is picked: the way somebody most
 * likely wants to look. Newest first, rarest first, A to Z, dearest
 * first.
 */
export const FIRST_DIR: Record<SortKey, SortDir> = {
  rarity: 'desc',
  obtained: 'desc',
  name: 'asc',
  price: 'desc',
};

/**
 * What each sub-tab starts on before anybody has chosen. Mine: newest
 * first, so whatever was just bought or won is at the top. The Index:
 * Common first, then by name, which is the order it had before sorting
 * existed (byRarityThenName in inventoryRules.ts).
 */
export const DEFAULT_SORTS: Readonly<Record<'mine' | 'index', InventorySort>> = {
  mine: { key: 'obtained', dir: 'desc' },
  index: { key: 'rarity', dir: 'asc' },
};

/** A tap on an option: a new one starts its own way, the chosen one flips. */
export function choose(current: InventorySort, key: SortKey): InventorySort {
  return key === current.key ? flipped(current) : { key, dir: FIRST_DIR[key] };
}

/** A saved sort, whatever wrote it, as a valid one or null. */
export function readSort(saved: unknown): InventorySort | null {
  if (!saved || typeof saved !== 'object') return null;
  const { key, dir } = saved as Record<string, unknown>;
  if (!SORT_KEYS.includes(key as SortKey)) return null;
  if (dir !== 'asc' && dir !== 'desc') return null;
  return { key: key as SortKey, dir };
}

/** What a list has to say about an item for it to be sorted. */
export interface SortableItem {
  kind: 'dice' | 'arena';
  id: string;
  name: string;
  rarity: Rarity;
  owned: boolean;
}

/**
 * The coin price of an item, or undefined when coins do not buy it: the
 * trophy ladder, the season pass, a cup prize, real money. A holiday
 * dice has a coin price on the Shop's limited time shelf, so it has one
 * here.
 */
export function coinPrice(kind: 'dice' | 'arena', id: string): number | undefined {
  if (kind === 'arena') return ARENA_PRICES[id as ArenaId];
  const skin = skinById(id);
  return skin.id === id ? skin.price : undefined;
}

/**
 * WHEN IT WAS OBTAINED, as a place in line: 1 for the first thing the
 * wallet ever took in, 2 for the next, and so on; 0 for "no known
 * order", which counts as the oldest.
 *
 * The wallet's `owned` list (currency.ts) only ever has things ADDED TO
 * ITS END (a purchase, a box prize, a cup prize, a season pass item, a
 * battlefield kept from the old ladder), and that order survives the
 * phone's storage, the server backup and its restore, because all of
 * them write and read the list as it is. So its order is the order
 * things were got in, with no timestamp needed.
 *
 * What is NOT in the wallet has no known order and counts as the oldest:
 * the free starters, a ladder item opened by trophies, something bought
 * with real money (Apple's record, purchases.ts), and anything lent by
 * admin mode. Those sit together at the old end, in rarity then name
 * order.
 */
export function obtainedOrder(walletOwned: readonly string[]): Map<string, number> {
  const order = new Map<string, number>();
  walletOwned.forEach((key, i) => {
    if (!order.has(key)) order.set(key, i + 1);
  });
  return order;
}

/** The wallet key an item is filed under: an `arena:` in front for a battlefield. */
function walletKey(kind: 'dice' | 'arena', id: string): string {
  return kind === 'arena' ? arenaKey(id as ArenaId) : id;
}

export function obtainedRank(kind: 'dice' | 'arena', id: string, order: ReadonlyMap<string, number>): number {
  return order.get(walletKey(kind, id)) ?? 0;
}

const rarityRank = (r: Rarity) => RARITIES.indexOf(r);

/** The fixed tie-break: rarity, Common first, then the name, then the id. */
function tieBreak(a: SortableItem, b: SortableItem): number {
  return (
    rarityRank(a.rarity) - rarityRank(b.rarity) ||
    a.name.localeCompare(b.name, 'en') ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * A list in the chosen order, as a new array; the one passed in is left
 * as it was.
 *
 * Under Obtained, anything not owned (only the Index has those) always
 * comes after everything owned, whichever way it runs: "newest first"
 * and "oldest first" are both about things the player has.
 *
 * Under Price, anything coins do not buy always comes after everything
 * they do, whichever way it runs, and among themselves those go by
 * rarity in the chosen direction (rarest first when "Highest first"),
 * the nearest honest stand-in for what they are worth.
 */
export function sortItems<T extends SortableItem>(
  items: readonly T[],
  sort: InventorySort,
  walletOwned: readonly string[] = [],
): T[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  const decorated = items.map((item) => ({
    item,
    price: sort.key === 'price' ? coinPrice(item.kind, item.id) : undefined,
    got: 0,
  }));
  if (sort.key === 'obtained') {
    const order = obtainedOrder(walletOwned);
    for (const d of decorated) d.got = obtainedRank(d.item.kind, d.item.id, order);
  }
  decorated.sort((x, y) => {
    const a = x.item;
    const b = y.item;
    let primary = 0;
    switch (sort.key) {
      case 'rarity':
        primary = sign * (rarityRank(a.rarity) - rarityRank(b.rarity));
        break;
      case 'name':
        primary = sign * a.name.localeCompare(b.name, 'en');
        break;
      case 'obtained':
        if (a.owned !== b.owned) return a.owned ? -1 : 1;
        primary = a.owned ? sign * (x.got - y.got) : 0;
        break;
      case 'price': {
        const ap = x.price !== undefined;
        const bp = y.price !== undefined;
        if (ap !== bp) return ap ? -1 : 1;
        primary = ap
          ? sign * (x.price! - y.price!)
          : sign * (rarityRank(a.rarity) - rarityRank(b.rarity));
        break;
      }
    }
    return primary || tieBreak(a, b);
  });
  return decorated.map((d) => d.item);
}

/**
 * Both sections of a list sorted, each on its own, and everything else
 * (the "have" and "total" counts) left exactly as it was.
 */
export function sortSections<T extends { dice: readonly SortableItem[]; arenas: readonly SortableItem[] }>(
  list: T,
  sort: InventorySort,
  walletOwned: readonly string[] = [],
): T {
  return {
    ...list,
    dice: sortItems(list.dice, sort, walletOwned),
    arenas: sortItems(list.arenas, sort, walletOwned),
  };
}
