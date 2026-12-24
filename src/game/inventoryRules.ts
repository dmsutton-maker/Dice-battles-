import { ARENAS, ArenaId } from '../arena/arenas';
import { THEMED_ARENA_META, ThemedArenaId } from '../arena/themeData';
import { DiceSkin } from './diceSkins';
import { monthStamp } from './easternTime';
import { holidayHidden, holidayHiddenId, holidayHow } from './holidays';
import type { PreviewTarget } from './itemPreview';
import { ARENA_ORDER, ARENA_UNLOCKS, INVENTORY_SKIN_ORDER, isArenaUnlocked, skinUnlocked } from './loadout';
import { paidSkinWhere, PRODUCTS } from './products';
import { Tier, TIERS } from './progress';
import { arenaRarity, RARITIES, Rarity, skinRarity } from './rarity';
import { passInfo } from './seasonPass';
import { tierItem } from './tierItem';

/**
 * What belongs in the Inventory: the player's cupboard, and nothing else.
 *
 * David, 1 Nov 2026: "Take the future season stuff and anything not
 * owned by a player out of their inventory so they can only view it in
 * the store or gold pass, wherever they're from."
 *
 * Until then the Inventory listed every die and every battlefield in the
 * game, owned or not, with a locked card saying where each came from — a
 * coin price, a trophy rung, "Win it in a cup", "$1.99", and "Season 7
 * pass" for Sun & Moon, a season that does not start until June 2027.
 * Now each unowned thing is seen where it is got instead:
 *
 *   - coin items on the Store's coin shelf,
 *   - real-money items on the Store's money shelf,
 *   - the running season's items on the Gold Pass card in Cups,
 *   - a cup's prize on that cup's card in Cups,
 *   - trophy-ladder items on the ladder in Records (`ladderPreview`),
 *
 * and a FUTURE season's items nowhere at all, which was the point of
 * the request. A finished season's items stay in the cupboard of whoever
 * earned them, and are simply not shown to anybody who did not.
 *
 * The rules only, free of React, so the tests can hold the screen to
 * them. The screen asks these and draws what comes back.
 */

/**
 * Whether an item belongs to a season whose month has not begun yet, in
 * New York time — the same clock seasonAt turns on.
 *
 * Asked of the item's OWN season, not of the one running: Sun & Moon is
 * Season 7's, and stays a future item all the way through Seasons 1 to
 * 6, whoever holds which of them.
 */
export function isFutureSeasonItem(kind: 'dice' | 'arena', id: string, now: number = Date.now()): boolean {
  const place = passInfo(kind, id, now);
  return place !== null && place.season.month > monthStamp(now);
}

/**
 * Whether a future season's item could already have been earned: its
 * season ran before, under another number (`earnedFrom`). Fire & Ice
 * was Season 1 from 1 Oct to 8 Nov 2026 before moving to January, and
 * the Fire dice a player won in October are theirs to see now.
 */
export function earnedEarlier(kind: 'dice' | 'arena', id: string, now: number = Date.now()): boolean {
  const place = passInfo(kind, id, now);
  const from = place?.season.earnedFrom;
  return from !== undefined && from <= monthStamp(now);
}

/**
 * Whether an item is kept out of sight as "the future season stuff": its
 * season is still to come AND nobody could have earned it yet. Fire &
 * Ice's items are a future season's from 8 Nov 2026 to January, but some
 * players won them in October, so they are shown to those players and
 * counted in the "of N" like anything else; otherwise somebody could own
 * 59 of 58.
 *
 * A HOLIDAY ITEM whose first window has not come yet is kept out the
 * same way (holidays.ts `holidayHidden`): nobody could have got it, so
 * it is shown and counted nowhere, tester mode included. From its first
 * window on it is never hidden again.
 */
export function hiddenFutureItem(kind: 'dice' | 'arena', id: string, now: number = Date.now()): boolean {
  if (kind === 'dice' && holidayHiddenId(id, now)) return true;
  return isFutureSeasonItem(kind, id, now) && !earnedEarlier(kind, id, now);
}

/**
 * The one rule: in the cupboard if it is yours, and never if its season
 * is still to come.
 *
 * `owned` is the game's own answer (isSkinUnlocked / isArenaUnlocked),
 * which already covers the ladder, the coin shelf, the wallet, the
 * purchase record and family tester mode. A future season's item stays
 * out even then — tester mode opens it for USE, but "the future season
 * stuff" was named on its own in the request, so it is not shown here
 * to anybody until its month comes — unless its season already ran once
 * (`earnedEarlier`), in which case an owned one was honestly won.
 */
export function belongsInInventory(
  kind: 'dice' | 'arena',
  id: string,
  owned: boolean,
  now: number = Date.now(),
): boolean {
  return owned && !hiddenFutureItem(kind, id, now);
}

/**
 * The dice in the cupboard, in the cupboard's order (INVENTORY_SKIN_ORDER).
 * `skins` is that list in the game; a parameter so tests/holidays.test.ts
 * can walk the year with holiday items the game does not have yet.
 */
export function inventoryDice(
  trophies: number,
  now: number = Date.now(),
  skins: readonly DiceSkin[] = INVENTORY_SKIN_ORDER,
): DiceSkin[] {
  return skins.filter(
    (skin) => !holidayHidden(skin, now) && belongsInInventory('dice', skin.id, skinUnlocked(skin, trophies), now),
  );
}

/** The battlefields in the cupboard, in the cupboard's order (ARENA_ORDER). */
export function inventoryArenas(trophies: number, now: number = Date.now()): ArenaId[] {
  return ARENA_ORDER.filter((id) =>
    belongsInInventory('arena', id, isArenaUnlocked(id, trophies), now),
  );
}

/** A rung of the ladder that costs nothing: where everybody starts. */
function freeRung(unlock: string | null | undefined): boolean {
  if (unlock === null || unlock === undefined) return false;
  return TIERS.find((t) => t.id === unlock)?.at === 0;
}

/**
 * What every player owns from the first launch: Ivory Dice and Castle
 * Courtyard today. They are always in the cupboard — a player with
 * nothing else still has dice to battle with and somewhere to battle.
 * The screen also uses them to tell a cupboard holding only these from
 * one with something earned in it.
 */
export const STARTING_DICE: readonly string[] = INVENTORY_SKIN_ORDER.filter(
  (s) =>
    s.price === undefined &&
    !s.prize &&
    !s.pass &&
    !s.paid &&
    !s.retired &&
    (s.unlock === null || s.unlock === undefined || freeRung(s.unlock)),
).map((s) => s.id);

export const STARTING_ARENAS: readonly ArenaId[] = ARENA_ORDER.filter((id) =>
  freeRung(ARENA_UNLOCKS[id]),
);

/** True when a section holds nothing past what everybody starts with. */
export function onlyStarters(ids: readonly string[], starting: readonly string[]): boolean {
  return ids.every((id) => starting.includes(id));
}

/**
 * How many dice and battlefields the game has for a player to own today:
 * everything, less the seasons still to come. The "of N" on the Records
 * tab's cupboard counts — a total that quietly included June's dice
 * would be counting something the player is not to be shown.
 */
export function obtainableDiceCount(
  now: number = Date.now(),
  trophies: number = 0,
  skins: readonly DiceSkin[] = INVENTORY_SKIN_ORDER,
): number {
  // A retired die (Baseball, 4 Nov 2026) is nobody's to get, so it is not
  // in the "of N" either — tester mode sees it, but it is not counted.
  // A holiday item is counted from its first window on, in season or out.
  return skins.filter(
    (s) => !s.retired && !holidayHidden(s, now) && !notOutYet('dice', s.id, skinUnlocked(s, trophies), now),
  ).length;
}

export function obtainableArenaCount(trophies: number, now: number = Date.now()): number {
  // A battlefield only a hidden product grants (Dino Valley, 4 Nov 2026)
  // is nobody's to get, so it is counted only for whoever already has it.
  const hiddenOnly = (id: ArenaId) =>
    PRODUCTS.some((p) => p.hidden && (p.grants ?? []).includes(id)) && !isArenaUnlocked(id, trophies);
  return ARENA_ORDER.filter(
    (id) => !notOutYet('arena', id, isArenaUnlocked(id, trophies), now) && !hiddenOnly(id),
  ).length;
}

/**
 * Whether an item is one of a season that has not started, FOR THIS
 * PLAYER: the one rule every list and every count of "everything there
 * is" asks (the Index, and the "of N" on the Records tab).
 *
 * David's rule is that a season still to come is viewable nowhere, and
 * being counted is being shown: "12 of 75" says there are four things
 * more than "12 of 71" does. So a future season's item is out for
 * everybody, with one exception, the player who already OWNS it because
 * its season ran once before (Fire & Ice, October 2026, back in January
 * 2027). Theirs is in their cupboard, so it has to be in their total, or
 * they would have 59 of 58. Until 14 Dec 2026 the counts let those four
 * through for every player.
 */
export function notOutYet(kind: 'dice' | 'arena', id: string, owned: boolean, now: number = Date.now()): boolean {
  if (hiddenFutureItem(kind, id, now)) return true;
  return !owned && isFutureSeasonItem(kind, id, now);
}

/**
 * THE INDEX: every die and every battlefield in the game, owned or not.
 *
 * David, 14 Dec 2026: "In the inventory tab there should be a sub-tab
 * you can click at the top called Index and it shows you every item in
 * the game, and the ones you don't own are grayed out."
 *
 * Everything, with the exceptions the cupboard and its "of N" count
 * already make, so the two can never disagree:
 *
 *   - A season still to come is NOT here, shown or counted, until its
 *     month (hiddenFutureItem above; David has asked for that more than
 *     once; `notOutYet`, which the Records tab's "of N" asks too, so
 *     the two always agree). That includes a season
 *     that ran once and is coming round again (Fire & Ice, October 2026
 *     and then January 2027) is hidden here from everybody who did not
 *     earn its items the first time. The first version listed Fire, Ice,
 *     Snowy Hollow and Volcano Rim, grayed, as "Season 2 pass" all
 *     through December, to every player: a season that had not started,
 *     shown by name and picture. Whoever earned one still sees it, owned.
 *   - A retired die is here only for whoever can use one, which is
 *     admin mode: nobody else can get it, so it is not held up as
 *     something missing.
 *   - A battlefield only a hidden product sells (Dino Valley) is here
 *     only for whoever already has it, for the same reason.
 *   - A holiday item (holidays.ts) is NOT here until its holiday has
 *     come round once, and is here for ever after: grayed with "Back
 *     for Valentine's Day" for whoever does not have it, out of season.
 *
 * `how` is the quiet line on a grayed card: where the thing comes from.
 * Ordered by rarity, Common first, then by name.
 */
export interface IndexEntry {
  kind: 'dice' | 'arena';
  id: string;
  name: string;
  rarity: Rarity;
  owned: boolean;
  /** Where it is got, for one not owned. Empty for one that is. */
  how: string;
}

export interface ItemIndex {
  dice: IndexEntry[];
  arenas: IndexEntry[];
  /** How many of the listed items the player has, and how many are listed. */
  have: number;
  total: number;
}

/** The season pass line for an item on one: "Season 2 pass". */
function passLine(kind: 'dice' | 'arena', id: string, now: number): string {
  const place = passInfo(kind, id, now);
  return place ? `Season ${place.season.number} pass` : 'Season pass';
}

function byRarityThenName(a: IndexEntry, b: IndexEntry): number {
  return RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity) || a.name.localeCompare(b.name);
}

export function itemIndex(
  trophies: number,
  now: number = Date.now(),
  /** INVENTORY_SKIN_ORDER in the game; a parameter for tests/holidays.test.ts. */
  skins: readonly DiceSkin[] = INVENTORY_SKIN_ORDER,
): ItemIndex {
  const dice: IndexEntry[] = [];
  for (const skin of skins) {
    const owned = skinUnlocked(skin, trophies);
    if (holidayHidden(skin, now) || notOutYet('dice', skin.id, owned, now)) continue;
    if (skin.retired && !owned) continue;
    const how = owned
      ? ''
      : skin.event !== undefined
        ? holidayHow(skin, now)
        : skin.price !== undefined
        ? COIN_ITEM_HOW
        : skin.pass
          ? passLine('dice', skin.id, now)
          : skin.prize
            ? 'Cup prize'
            : skin.paid
              ? paidSkinWhere(skin.id)
              : `${(TIERS.find((t) => t.id === skin.unlock)?.at ?? 0).toLocaleString('en-US')} trophies`;
    dice.push({ kind: 'dice', id: skin.id, name: skin.name, rarity: skinRarity(skin), owned, how });
  }
  const hiddenOnly = (id: ArenaId) => PRODUCTS.some((p) => p.hidden && (p.grants ?? []).includes(id));
  const arenas: IndexEntry[] = [];
  for (const id of ARENA_ORDER) {
    const owned = isArenaUnlocked(id, trophies);
    if (notOutYet('arena', id, owned, now)) continue;
    if (hiddenOnly(id) && !owned) continue;
    const place = passInfo('arena', id, now);
    const tier = TIERS.find((t) => t.id === ARENA_UNLOCKS[id]);
    const how = owned
      ? ''
      : tier
        ? `${tier.at.toLocaleString('en-US')} trophies`
        : place
          ? passLine('arena', id, now)
          : PRODUCTS.some((p) => (p.grants ?? []).includes(id))
            ? paidSkinWhere(id)
            : THEMED_ARENA_META[id as ThemedArenaId]?.prize
              ? 'Cup prize'
              : COIN_ITEM_HOW;
    arenas.push({ kind: 'arena', id, name: ARENAS[id].name, rarity: arenaRarity(id), owned, how });
  }
  dice.sort(byRarityThenName);
  arenas.sort(byRarityThenName);
  const all = [...dice, ...arenas];
  return { dice, arenas, have: all.filter((e) => e.owned).length, total: all.length };
}

/** Where a coin item comes from, since 14 Dec 2026. */
export const COIN_ITEM_HOW = "Mystery Boxes or Today's Six";

/**
 * What a rung of the ladder opens on the board, from the Records tab.
 *
 * The ladder is now the only place an unearned trophy item can be seen
 * (the Inventory shows only what is owned), so every rung opens its die
 * or battlefield the way a Store card does. From `ladder`, so the
 * preview's button can never take coins (itemPreview.ts) — and a ladder
 * item has no price anyway: it reads "N more trophies to go" until it
 * is earned, and "Use this one" after.
 */
export function ladderPreview(tier: Tier): PreviewTarget | null {
  const item = tierItem(tier);
  if (item.kind === 'die') return { kind: 'die', id: item.skin.id, from: 'ladder' };
  if (item.kind === 'arena') return { kind: 'arena', id: item.arena, from: 'ladder' };
  return null;
}
