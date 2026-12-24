import { ARENAS, ArenaId } from '../arena/arenas';
import { THEMED_ARENA_META, ThemedArenaId } from '../arena/themeData';
import { DICE_SKINS, DiceSkin } from './diceSkins';
import { ARENA_PRICES, ARENA_UNLOCKS, arenaKey } from './loadout';
import { TIERS } from './progress';
import { passInfo } from './seasonPass';

/**
 * How rare every die and every battlefield is. The one place it is decided.
 *
 * David, 14 Dec 2026: "Give every item in the game different rarities
 * depending on the difficulty level to obtain them or price to buy them,
 * and there should obviously be less items per rarity for the higher
 * rarities."
 *
 * FOUR TIERS: Common, Rare, Epic, Legendary. Each has a color for its
 * tag and its frame, and the WORD is always written beside the color: a
 * tag is never a color alone, so it reads the same for a colorblind
 * player. None of the four is one of the six die face colors
 * (colors.ts), which are the game's signal and mean nothing else
 * anywhere: stone gray, teal, berry and ink.
 *
 * THE RULE, by the one way each item is got:
 *
 *   - Bought with coins: by its PRICE, dice and battlefields each on
 *     their own scale (a battlefield costs more than a die at every
 *     tier, so one scale would make every battlefield Epic).
 *       dice          under 900 Common, under 1,600 Rare,
 *                     under 2,000 Epic, the rest Legendary
 *       battlefields  under 2,000 Common, under 3,000 Rare,
 *                     under 5,000 Epic, the rest Legendary
 *   - Earned on the trophy ladder: by the TROPHIES its rung needs.
 *     Under 1,000 Common, under 4,000 Rare, under 7,000 Epic, the rest
 *     Legendary (Sky Kingdom and Moon Base).
 *   - Won on a season pass: by its LEVEL. Every season hands its four
 *     over at the same levels: 6 Common, 12 Rare, 20 Epic (the one on
 *     the free row, two-thirds of the way up) and 30 Legendary.
 *   - Amethyst, the die won in the hardest cup: Legendary.
 *   - Neon ($0.99) and Dino Valley ($2.99), real money only: Epic.
 *   - Supporter, the Starter pack's die: Rare.
 *   - A retired die nobody can get any more: Common.
 *   - A holiday die (holidays.ts): by its PRICE, on the dice scale, like
 *     any coin die. Its route is 'event', not 'coins'.
 *
 * A PYRAMID. Fewer items in each tier than in the one below, counted
 * over everything and over the coin items alone; tests/rarity.test.ts
 * holds both. Adding an item can break it, and then a threshold here is
 * what moves, not the test.
 *
 * Rarity is a LABEL. It changes nothing about how a die rolls or how a
 * battlefield plays. What it decides is how often a coin item turns up
 * in a Mystery Box (mysteryBox.ts) and in Today's Six (dailySix.ts).
 */
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

/** Lowest first. */
export const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary'];

export const RARITY_INFO: Record<
  Rarity,
  {
    /** The word on the tag. Always shown. */
    name: string;
    /** The tag's and the frame's color. Not a die face color. */
    color: string;
    /** The color of the word written on it. */
    ink: string;
  }
> = {
  common: { name: 'Common', color: '#6b645c', ink: '#ffffff' },
  rare: { name: 'Rare', color: '#0b7480', ink: '#ffffff' },
  epic: { name: 'Epic', color: '#b81f74', ink: '#ffffff' },
  // Ink with gold lettering: the darkest of the four, and the only one
  // whose word is not white, so it is told apart by more than its hue.
  legendary: { name: 'Legendary', color: '#1d1a2e', ink: '#ffd21f' },
};

/** Price below which a coin DIE is Common, Rare, Epic. */
export const DIE_PRICE_STEPS: readonly [number, number, number] = [900, 1600, 2000];
/** Price below which a coin BATTLEFIELD is Common, Rare, Epic. */
export const ARENA_PRICE_STEPS: readonly [number, number, number] = [2000, 3000, 5000];
/** Trophies below which a ladder item is Common, Rare, Epic. */
export const TROPHY_STEPS: readonly [number, number, number] = [1000, 4000, 7000];
/** Pass level up to which a season item is Common, Rare, Epic. */
export const PASS_LEVEL_STEPS: readonly [number, number, number] = [6, 12, 20];

function below(value: number, steps: readonly [number, number, number]): Rarity {
  if (value < steps[0]) return 'common';
  if (value < steps[1]) return 'rare';
  if (value < steps[2]) return 'epic';
  return 'legendary';
}

function upTo(value: number, steps: readonly [number, number, number]): Rarity {
  if (value <= steps[0]) return 'common';
  if (value <= steps[1]) return 'rare';
  if (value <= steps[2]) return 'epic';
  return 'legendary';
}

function passRarity(kind: 'dice' | 'arena', id: string): Rarity {
  const place = passInfo(kind, id);
  // On no season's list yet: built and waiting. Epic until it has a level.
  return place ? upTo(place.level, PASS_LEVEL_STEPS) : 'epic';
}

function rateDie(skin: DiceSkin): Rarity {
  if (skin.price !== undefined) return below(skin.price, DIE_PRICE_STEPS);
  if (skin.pass) return passRarity('dice', skin.id);
  if (skin.prize) return 'legendary';
  if (skin.paid) return skin.effect ? 'epic' : 'rare';
  if (skin.retired) return 'common';
  return below(TIERS.find((t) => t.id === skin.unlock)?.at ?? 0, TROPHY_STEPS);
}

function rateArena(id: ArenaId): Rarity {
  const price = ARENA_PRICES[id];
  if (price !== undefined) return below(price, ARENA_PRICE_STEPS);
  const meta = THEMED_ARENA_META[id as ThemedArenaId];
  if (meta?.pass) return passRarity('arena', id);
  if (meta?.paid) return 'epic';
  if (meta?.prize) return 'legendary';
  return below(TIERS.find((t) => t.id === ARENA_UNLOCKS[id])?.at ?? 0, TROPHY_STEPS);
}

/** The rarity of a skin, worked out from the skin itself. */
export const skinRarity = rateDie;

/**
 * How an item is got. One route each, as everywhere else in the game.
 * 'event' is a holiday item (holidays.ts): coins, but only on the Shop's
 * limited time shelf while its holiday is on.
 */
export type ItemRoute = 'coins' | 'trophies' | 'pass' | 'cup' | 'money' | 'retired' | 'event';

export interface RatedItem {
  kind: 'dice' | 'arena';
  /** The DiceSkin id or the ArenaId. */
  id: string;
  name: string;
  rarity: Rarity;
  route: ItemRoute;
}

export function dieRoute(skin: DiceSkin): ItemRoute {
  // Before the price: a holiday item has one, and is not a coin item.
  if (skin.event !== undefined) return 'event';
  if (skin.price !== undefined) return 'coins';
  if (skin.pass) return 'pass';
  if (skin.prize) return 'cup';
  if (skin.paid) return 'money';
  if (skin.retired) return 'retired';
  return 'trophies';
}

function arenaRoute(id: ArenaId): ItemRoute {
  if (ARENA_PRICES[id] !== undefined) return 'coins';
  const meta = THEMED_ARENA_META[id as ThemedArenaId];
  if (meta?.pass) return 'pass';
  if (meta?.paid) return 'money';
  if (meta?.prize) return 'cup';
  return 'trophies';
}

/** Every die and every battlefield in the game, rated. */
export const RATED_ITEMS: readonly RatedItem[] = [
  ...DICE_SKINS.map((skin) => ({
    kind: 'dice' as const,
    id: skin.id,
    name: skin.name,
    rarity: rateDie(skin),
    route: dieRoute(skin),
  })),
  ...(Object.keys(ARENAS) as ArenaId[]).map((id) => ({
    kind: 'arena' as const,
    id: id as string,
    name: ARENAS[id].name,
    rarity: rateArena(id),
    route: arenaRoute(id),
  })),
];

const BY_KEY = new Map(RATED_ITEMS.map((item) => [`${item.kind}:${item.id}`, item.rarity]));

export function dieRarity(id: string): Rarity {
  return BY_KEY.get(`dice:${id}`) ?? 'common';
}

export function arenaRarity(id: string): Rarity {
  return BY_KEY.get(`arena:${id}`) ?? 'common';
}

export function itemRarity(kind: 'dice' | 'arena', id: string): Rarity {
  return kind === 'dice' ? dieRarity(id) : arenaRarity(id);
}

/**
 * A die or battlefield that coins can buy: the only things inside a
 * Mystery Box and the only things in Today's Six. Trophy items, season
 * items, Amethyst and the real-money items are never in either (David,
 * 14 Dec 2026).
 */
export interface CoinItem {
  kind: 'dice' | 'arena';
  id: string;
  name: string;
  /** The id the wallet files it under (`arena:` in front for a battlefield). */
  key: string;
  price: number;
  rarity: Rarity;
}

/**
 * The coin DICE among a list of skins, cheapest first: the ones a box or
 * Today's Six can hold. A holiday item has a price and is NOT one of
 * them (holidays.ts): this filter is what keeps it out of both.
 */
export function coinDiceFrom(skins: readonly DiceSkin[]): CoinItem[] {
  return skins
    .filter((s) => dieRoute(s) === 'coins')
    .sort((a, b) => a.price! - b.price!)
    .map((s) => ({
      kind: 'dice' as const,
      id: s.id,
      name: s.name,
      key: s.id,
      price: s.price!,
      rarity: rateDie(s),
    }));
}

/** Every coin item, dice first, each kind cheapest first. */
export const COIN_ITEMS: readonly CoinItem[] = [
  ...coinDiceFrom(DICE_SKINS),
  ...(Object.keys(ARENAS) as ArenaId[])
    .filter((id) => ARENA_PRICES[id] !== undefined)
    .sort((a, b) => ARENA_PRICES[a]! - ARENA_PRICES[b]!)
    .map((id) => ({
      kind: 'arena' as const,
      id: id as string,
      name: ARENAS[id].name,
      key: arenaKey(id),
      price: ARENA_PRICES[id]!,
      rarity: rateArena(id),
    })),
];

/** How many items there are in each tier, lowest first. */
export function rarityCounts(items: readonly { rarity: Rarity }[]): number[] {
  return RARITIES.map((r) => items.filter((item) => item.rarity === r).length);
}
