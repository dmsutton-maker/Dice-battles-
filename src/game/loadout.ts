import AsyncStorage from '@react-native-async-storage/async-storage';
import { ARENAS, ArenaId } from '../arena/arenas';
import { THEMED_ARENA_META, ThemedArenaId } from '../arena/themeData';
import {
  DEFAULT_SKIN_ID,
  DiceSkin,
  DICE_SKINS,
  LADDER_SKINS,
  PAID_SKINS,
  PASS_SKINS,
  PRIZE_SKINS,
  RETIRED_DICE_REFUNDS,
  RETIRED_SKINS,
  skinById,
  STORE_SKINS,
} from './diceSkins';
import { grantCoins, grantItem, owns, takeBackItem } from './currency';
import { hasEntitlement } from './purchases';
import {
  getProgress,
  hasUnlockAll,
  isUnlocked,
  markPassArenasKept,
  markRaisedRungsKept,
  TIERS,
  UnlockId,
} from './progress';
import { passOrder } from './seasonPass';
import { noteSaveChanged } from './saveChanges';

/**
 * What the player has EQUIPPED, as opposed to what they have earned
 * (src/game/progress.ts). Kept separate on purpose: trophies are the record
 * of what was won and must never be rewritten by a cosmetic choice.
 *
 * Every read is validated against the current unlocks, so a selection can
 * never leave the player in an item they no longer have — which is exactly
 * what happens when family tester mode is switched back off.
 */
export interface Loadout {
  arenaId: ArenaId;
  skinId: string;
}

/**
 * How each battlefield is OBTAINED — exactly one route each, the same
 * rule dice skins follow: a trophy tier on the ladder, or a coin price in
 * the Store. The themed arenas declare theirs in THEMED_ARENA_META so a
 * new theme cannot exist without deciding; the four originals stay on the
 * ladder they have always been on.
 */
export const ARENA_UNLOCKS: Partial<Record<ArenaId, UnlockId>> = {
  castle: 'castle',
  castleSunset: 'sunset-castle',
  jungle: 'jungle',
  space: 'space',
  ...Object.fromEntries(
    (Object.keys(THEMED_ARENA_META) as ThemedArenaId[])
      .filter((id) => THEMED_ARENA_META[id].tier !== undefined)
      .map((id) => [id, THEMED_ARENA_META[id].tier as UnlockId]),
  ),
};

/** Coin price for the battlefields sold in the Store. */
export const ARENA_PRICES: Partial<Record<ArenaId, number>> = Object.fromEntries(
  (Object.keys(THEMED_ARENA_META) as ThemedArenaId[])
    .filter((id) => THEMED_ARENA_META[id].price !== undefined)
    .map((id) => [id, THEMED_ARENA_META[id].price!]),
);

/**
 * Battlefields won on the season pass, in the order the pass hands them
 * over. Neither on the ladder nor on the shelf.
 */
export const PASS_ARENAS: ArenaId[] = (Object.keys(THEMED_ARENA_META) as ThemedArenaId[])
  .filter((id) => THEMED_ARENA_META[id].pass)
  .sort((a, b) => passOrder('arena', a) - passOrder('arena', b));

/**
 * Battlefields bought with real money (Dino Valley, 20 Oct 2026). Not on
 * the ladder, the coin shelf or the pass: the purchase record is the
 * only way in, apart from family tester mode.
 */
export const PAID_ARENAS: ArenaId[] = (Object.keys(THEMED_ARENA_META) as ThemedArenaId[]).filter(
  (id) => THEMED_ARENA_META[id].paid,
);

/**
 * Event battlefields (24 Dec 2026): cup prizes and nothing else. Owned
 * through the wallet like a bought one, so a board cup can hand one over.
 */
export const PRIZE_ARENAS: ArenaId[] = (Object.keys(THEMED_ARENA_META) as ThemedArenaId[]).filter(
  (id) => THEMED_ARENA_META[id].prize,
);

/**
 * Where the two season-pass battlefields used to sit on the trophy
 * ladder, before 30 Sep 2026. Read once, by keepPassArenas, and never
 * again: see Progress.passArenasKept.
 */
export const FORMER_LADDER: Partial<Record<ArenaId, number>> = {
  snow: 1475,
  volcano: 5750,
};

/**
 * Anybody who had already earned Snowy Hollow or Volcano Rim on the
 * trophy ladder keeps it, now that the season pass is the only way in.
 *
 * Runs ONCE per save — the first launch of the version that moved them
 * — and records that it has. Running it every launch would leave the old
 * ladder open through the back door: somebody crossing 1,475 trophies
 * next month would be handed Snowy Hollow without the pass.
 *
 * Needs both the progress and the wallet loaded. Returns the ids handed
 * over, for the tests.
 */
export function keepPassArenas(): ArenaId[] {
  const progress = getProgress();
  if (progress.passArenasKept) return [];
  const kept: ArenaId[] = [];
  for (const [id, at] of Object.entries(FORMER_LADDER) as [ArenaId, number][]) {
    if (progress.trophies >= at && !owns(arenaKey(id))) {
      grantItem(arenaKey(id));
      kept.push(id);
    }
  }
  markPassArenasKept();
  return kept;
}

/**
 * Ladder dice whose rung moved UP, and where it used to be: Bubblegum
 * Dice, 430 to 560, on 21 Oct 2026 (see TIERS in progress.ts).
 */
export const RAISED_RUNGS: Record<string, number> = {
  bubblegum: 430,
};

/**
 * Anybody who had already earned a die whose rung then moved up keeps it.
 *
 * Runs ONCE per save, like keepPassArenas, and for the same reason:
 * every launch would keep handing it to anybody who reached the old
 * number later. Kept dice go on the wallet's shelf, which isSkinUnlocked
 * reads for a ladder die as well as its rung. Returns the ids handed
 * over, for the tests.
 */
export function keepRaisedRungs(): string[] {
  const progress = getProgress();
  if (progress.raisedRungsKept) return [];
  const kept: string[] = [];
  for (const [id, at] of Object.entries(RAISED_RUNGS)) {
    if (progress.trophies >= at && grantItem(id)) kept.push(id);
  }
  markRaisedRungsKept();
  return kept;
}

/**
 * A die that has been retired is taken back and paid for.
 *
 * Marc, 4 Nov 2026: the Baseball dice is "only in your inventory with
 * admin mode" from now on. Somebody who had spent 480 coins on it would
 * otherwise have paid for nothing, so the coins go back into the wallet
 * and the id leaves `owned`. Run once per launch from the hydrate chain
 * like keepRaisedRungs; idempotent because the second time there is no
 * entry to take. Returns the ids refunded, for a line to the player.
 */
export function refundRetiredDice(): string[] {
  const refunded: string[] = [];
  for (const [id, coins] of Object.entries(RETIRED_DICE_REFUNDS)) {
    if (!owns(id)) continue;
    takeBackItem(id);
    grantCoins(coins);
    refunded.push(id);
  }
  return refunded;
}

/**
 * The wallet key an arena purchase is stored under.
 *
 * Prefixed, because wallet.owned is one flat list shared with dice skins
 * and nothing stops a future skin and arena sharing a name — 'frost' was
 * a skin before it could ever be an arena, and a collision would sell two
 * things for one price.
 */
export function arenaKey(id: ArenaId): string {
  return `arena:${id}`;
}

/**
 * Display order in the Inventory: the trophy ladder first in climbing
 * order, then the Store shelf cheapest first — the same shape the dice
 * list has, so both halves of the cupboard read the same way.
 */
export const ARENA_ORDER: ArenaId[] = (() => {
  const all = Object.keys(ARENAS) as ArenaId[];
  const tierAt = (id: ArenaId) =>
    TIERS.find((t) => t.id === ARENA_UNLOCKS[id])?.at ?? 0;
  const ladder = all
    .filter((id) => ARENA_UNLOCKS[id] !== undefined)
    .sort((a, b) => tierAt(a) - tierAt(b));
  const store = all
    .filter((id) => ARENA_PRICES[id] !== undefined)
    .sort((a, b) => ARENA_PRICES[a]! - ARENA_PRICES[b]!);
  // The season's battlefields, then the money-only ones, like the dice.
  return [...ladder, ...store, ...PASS_ARENAS, ...PAID_ARENAS, ...PRIZE_ARENAS];
})();

/** The battlefields on the Store shelf, cheapest first. */
export const STORE_ARENAS: ArenaId[] = ARENA_ORDER.filter(
  (id) => ARENA_PRICES[id] !== undefined,
);

/**
 * Every wallet id the Store sells for coins: the dice on the shelf and the
 * battlefields on it. The only things a RESET may take back. Season, cup
 * and trophy items are not in here, so they survive it.
 */
export function coinShopItemIds(): string[] {
  return [...STORE_SKINS.map((s) => s.id), ...STORE_ARENAS.map((id) => arenaKey(id))];
}

/** What a ladder skin costs in trophies. Store skins cost none. */
function trophyCost(skin: DiceSkin): number {
  return TIERS.find((t) => t.id === skin.unlock)?.at ?? 0;
}

/**
 * Display order for the dice in the Inventory: everything earned with
 * trophies first, cheapest first, then everything bought with coins, also
 * cheapest first.
 *
 * Sorted rather than hand-ordered because the raw DICE_SKINS list is
 * declaration order, and the Store prices were written out of sequence —
 * 250, 300, 450, 400, 350 — so the Inventory listed a 450 die above a 350
 * one. The Store already sorted its own shelf; the Inventory was reading
 * straight from the unsorted list.
 *
 * Trophy dice come first because they are the ones you cannot buy: the
 * ladder is the spine of the screen, and the shop is what hangs off it.
 */
export const INVENTORY_SKIN_ORDER: DiceSkin[] = [
  ...LADDER_SKINS.slice().sort((a, b) => trophyCost(a) - trophyCost(b)),
  ...STORE_SKINS,
  // Tournament prizes last: the rarest things in the cupboard, and the
  // only ones whose locked card is not an invitation to spend anything.
  ...PRIZE_SKINS,
  // The season pass's dice, in the order the pass hands them over.
  ...PASS_SKINS.slice().sort(
    (a, b) => passOrder('dice', a.id) - passOrder('dice', b.id),
  ),
  // Bought with real money (the Starter pack's Supporter die).
  ...PAID_SKINS,
  // Retired dice last of all: only admin mode ever sees them (Marc,
  // 4 Nov 2026), and nothing on their card is an invitation.
  ...RETIRED_SKINS,
];

const STORAGE_KEY = 'dice-battles:loadout';
const DEFAULT_LOADOUT: Loadout = { arenaId: 'castle', skinId: DEFAULT_SKIN_ID };

let current: Loadout = { ...DEFAULT_LOADOUT };

export function getLoadout(): Loadout {
  return current;
}

/** A saved loadout as a valid one: anything unknown falls back. */
function readLoadout(parsed: Record<string, unknown>): Loadout {
  const arenaId = parsed.arenaId;
  const skinId = parsed.skinId;
  return {
    arenaId: typeof arenaId === 'string' && arenaId in ARENAS ? (arenaId as ArenaId) : DEFAULT_LOADOUT.arenaId,
    skinId: DICE_SKINS.some((s) => s.id === skinId) ? (skinId as string) : DEFAULT_LOADOUT.skinId,
  };
}

export async function loadLoadout(): Promise<Loadout> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) current = readLoadout(JSON.parse(raw));
  } catch {
    // Defaults are fine if storage is unavailable.
  }
  return current;
}

/**
 * Put a saved loadout back — the server's backup after a reinstall
 * (cloudSave.ts), read exactly as a saved one is. Junk changes nothing.
 */
export function restoreLoadout(saved: unknown): boolean {
  if (!saved || typeof saved !== 'object') return false;
  current = readLoadout(saved as Record<string, unknown>);
  persist();
  return true;
}

function persist(): void {
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
  noteSaveChanged();
}

export function equipArena(arenaId: ArenaId): Loadout {
  current = { ...current, arenaId };
  persist();
  return current;
}

export function equipSkin(skinId: string): Loadout {
  current = { ...current, skinId };
  persist();
  return current;
}

/**
 * A battlefield is available if it is earned on the ladder or bought in
 * the Store. Family tester mode opens both routes, exactly as it does for
 * dice — nothing is bought, it is simply usable while the mode is on.
 */
export function isArenaUnlocked(arenaId: ArenaId, trophies: number): boolean {
  const tier = ARENA_UNLOCKS[arenaId];
  if (tier !== undefined) return isUnlocked(tier, trophies);
  // Bought with real money: the purchase record is the proof, exactly as
  // for the money-only dice.
  if (THEMED_ARENA_META[arenaId as ThemedArenaId]?.paid) return hasUnlockAll() || hasEntitlement(arenaId);
  return hasUnlockAll() || owns(arenaKey(arenaId));
}

/**
 * A skin is available if it is free, earned on the ladder, or bought in
 * the Store. The two routes never overlap: a skin has an unlock tier or a
 * coin price, not both.
 *
 * Family tester mode covers BOTH routes. It used to open the ladder and
 * the arenas but stop at the Store, so a playtester still had to grind
 * coins for half the dice — which is the opposite of what the mode is
 * for. Nothing is bought: they are simply usable while it is on, and
 * still cost coins the moment it goes off.
 */
export function isSkinUnlocked(skinId: string, trophies: number): boolean {
  return skinUnlocked(skinById(skinId), trophies);
}

/**
 * The same question asked of the skin itself. A holiday item
 * (holidays.ts) has a price, so it is owned exactly like a coin die:
 * in the wallet, or opened by tester mode.
 */
export function skinUnlocked(skin: DiceSkin, trophies: number): boolean {
  /*
    A tournament prize is checked FIRST and against `owns`, the same
    shelf a bought skin lands on — winning one and buying one both end
    with an id in the wallet, so there is one route out as well as one
    store. Tester mode opens it like everything else; the Collector
    achievement deliberately does not count it while that is on (see
    setsOwned).
  */
  if (skin.prize || skin.pass) return hasUnlockAll() || owns(skin.id);
  // Retired (Marc, 4 Nov 2026): admin mode and nothing else, not even a
  // wallet entry from before — refundRetiredDice has paid that back.
  if (skin.retired) return hasUnlockAll();
  // Bought with real money: the purchase record is the proof, and it is
  // the one thing Apple's Restore brings back.
  if (skin.paid) return hasUnlockAll() || hasEntitlement(skin.id);
  if (skin.price !== undefined) return hasUnlockAll() || owns(skin.id);
  if (skin.unlock === null || skin.unlock === undefined) return true;
  // Or kept from before its rung moved up — see keepRaisedRungs.
  return isUnlocked(skin.unlock, trophies) || owns(skin.id);
}

/**
 * The battlefield actually used for a battle: the equipped one if it is
 * still unlocked, otherwise the best one the player owns.
 */
export function activeArena(trophies: number): ArenaId {
  if (isArenaUnlocked(current.arenaId, trophies)) return current.arenaId;
  const owned = ARENA_ORDER.filter((id) => isArenaUnlocked(id, trophies));
  return owned[owned.length - 1] ?? 'castle';
}

/**
 * The dice skin actually used, with the same fallback rule as the arena.
 *
 * The whole skin, not just its colour: the board used to take the body
 * colour from here (which falls back) and the pattern straight from the
 * stored id (which does not), so a locked patterned die rendered as ivory
 * wearing zebra stripes. One resolved skin cannot disagree with itself.
 */
export function activeSkin(trophies: number): DiceSkin {
  return isSkinUnlocked(current.skinId, trophies)
    ? skinById(current.skinId)
    : skinById(DEFAULT_SKIN_ID);
}

/** The dice shell colour actually used, with the same fallback rule. */
export function activeDieBody(trophies: number): string {
  return activeSkin(trophies).body;
}
