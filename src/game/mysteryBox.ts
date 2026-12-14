import { getWallet, settleBox } from './currency';
import { awardTrophies, Tier } from './progress';
import { COIN_ITEMS, CoinItem, RARITIES, RARITY_INFO, Rarity } from './rarity';

/**
 * Mystery Boxes: pay coins, open a box, get one surprise.
 *
 * David, 14 Dec 2026: "I want the dice and arenas to be gotten from
 * mystery boxes ... The mystery boxes should include dice, arenas, and
 * coins and trophies of set varying amounts. The higher rarities should
 * be more rare in the mystery boxes. There should be multiple mystery
 * boxes with more expensive ones having increased odds."
 *
 * This file is the rules, as data and pure functions: what each box can
 * hold and how often (BOXES), what a player is SHOWN (boxOdds), and what
 * HAPPENS (rollBox). The two read the same table, and
 * tests/mysteryBox.test.ts opens each box 200,000 times to hold them to
 * each other. The show is src/demo/MysteryBoxes.tsx.
 *
 * WHAT WAS DECIDED, and why:
 *
 *   - THE CHANCES ARE SHOWN, before buying. Boxes are bought with coins
 *     and coins are sold for real money, so under Apple's and Google's
 *     rules these are paid random items and the odds of every kind of
 *     prize have to be on screen before the purchase. Every box has a
 *     "What's inside" list, and it is this file's own table.
 *   - ONE PRIZE A BOX, exactly one of: a die, a battlefield, a set
 *     amount of coins, a set amount of trophies.
 *   - ONLY COIN ITEMS are inside (rarity.ts COIN_ITEMS): the dice and
 *     battlefields that coins can already buy. Trophy items, season pass
 *     items, the Amethyst die, Neon, Supporter and Dino Valley never
 *     come out of a box.
 *   - NEVER SOMETHING ALREADY OWNED. A die or battlefield from a box is
 *     always one the player does not have, each one of its rarity that
 *     is still missing being equally likely. When every item of a rarity
 *     is owned, that rarity's share pays a set amount of coins instead
 *     (`instead` below), and the list says so.
 *   - IN EVERY BOX A RARER ITEM IS LESS LIKELY than a commoner one:
 *     Common, Rare, Epic, Legendary, each row smaller than the last.
 *     The one exception is the Golden Box's Common row, cut to 12% so
 *     the dearest box is not mostly Commons (see its entry below).
 *   - A DEARER BOX HAS BETTER ODDS of the rarer items, both for each box
 *     and for each coin spent: Legendary is 1 box in 200 from the Wooden
 *     Box, 1 in 40 from the Silver, about 1 in 5 from the Golden.
 *   - NOT A COIN MACHINE. The coins a box pays back are on average well
 *     under what it costs, in every state of the cupboard, including
 *     owning everything (at most 60%; a test holds it under 70%).
 *   - TROPHIES ARE SMALL. Trophies are the skill ranking and open the
 *     trophy ladder, so a box holds 5 to 30 and no more: the biggest is
 *     under half an average Hard win (55 to 85), and a Golden Box holds
 *     1.2 trophies on average. Nobody climbs the board by buying boxes.
 *   - THREE BOXES, named for what they are made of so the order is
 *     plain to a five-year-old: Wooden, Silver, Golden.
 *
 * Chances are whole TENTHS OF A PERCENT, so each box's table adds up to
 * exactly 1,000 (100.0%) and the list can print them without rounding.
 */

export type BoxId = 'wooden' | 'silver' | 'golden';

export interface BoxDef {
  id: BoxId;
  name: string;
  /** One line under the name on its sheet. */
  blurb: string;
  /** What it costs, in coins. */
  price: number;
  /**
   * The chance of a die or battlefield of each rarity, in tenths of a
   * percent, and the coins paid instead when the player owns every item
   * of that rarity.
   */
  items: Record<Rarity, { chance: number; instead: number }>;
  /** Set amounts of coins, each with its chance in tenths of a percent. */
  coins: readonly { amount: number; chance: number }[];
  /** Set amounts of trophies, the same way. */
  trophies: readonly { amount: number; chance: number }[];
}

export const BOXES: readonly BoxDef[] = [
  {
    id: 'wooden',
    name: 'Wooden Box',
    blurb: 'Mostly coins and Common finds.',
    price: 400,
    items: {
      common: { chance: 300, instead: 250 },
      rare: { chance: 75, instead: 500 },
      epic: { chance: 20, instead: 1000 },
      legendary: { chance: 5, instead: 2000 },
    },
    coins: [
      { amount: 100, chance: 280 },
      { amount: 200, chance: 170 },
      { amount: 400, chance: 60 },
      { amount: 1000, chance: 10 },
    ],
    trophies: [
      { amount: 5, chance: 60 },
      { amount: 10, chance: 20 },
    ],
  },
  {
    id: 'silver',
    name: 'Silver Box',
    blurb: 'A better chance of Rare and Epic.',
    price: 1000,
    items: {
      common: { chance: 330, instead: 400 },
      rare: { chance: 240, instead: 600 },
      epic: { chance: 90, instead: 1000 },
      legendary: { chance: 25, instead: 2000 },
    },
    coins: [
      { amount: 250, chance: 140 },
      { amount: 500, chance: 70 },
      { amount: 1000, chance: 30 },
      { amount: 2500, chance: 5 },
    ],
    trophies: [
      { amount: 10, chance: 50 },
      { amount: 20, chance: 20 },
    ],
  },
  {
    id: 'golden',
    name: 'Golden Box',
    blurb: 'The best chance of Epic and Legendary.',
    price: 2000,
    /*
      RETUNED 14 Dec 2026, the day it was built. As 26 / 25 / 21 / 12 it
      was the worst deal of the three: about 1,520 coins' worth of dice
      and battlefields for 2,000, with one box in four a Common worth
      725. The dearest box should not be the one that disappoints. So
      Common is 12% here and the rest went up the table, and a new
      player's Golden Box holds about 1,790 coins' worth.

      This is the ONE row in the three boxes where a commoner thing is
      less likely than a rarer one, on purpose: nobody saves 2,000 coins
      for a Common. Rare, Epic, Legendary still go down in that order.
      What Epic and Legendary pay once owned in full came down a little
      (1,400 to 1,200, 2,200 to 2,000) so that a full cupboard still gets
      under 60% of the price back.
    */
    items: {
      common: { chance: 120, instead: 600 },
      rare: { chance: 260, instead: 1000 },
      epic: { chance: 250, instead: 1200 },
      legendary: { chance: 210, instead: 2000 },
    },
    coins: [
      { amount: 600, chance: 50 },
      { amount: 1200, chance: 25 },
      { amount: 2500, chance: 20 },
      { amount: 6000, chance: 5 },
    ],
    trophies: [
      { amount: 15, chance: 40 },
      { amount: 30, chance: 20 },
    ],
  },
];

/** Every chance in a box is out of this: tenths of a percent. */
export const CHANCE_TOTAL = 1000;

export function boxById(id: string): BoxDef | undefined {
  return BOXES.find((b) => b.id === id);
}

/** The biggest trophy prize in any box. */
export const MAX_BOX_TROPHIES = Math.max(...BOXES.flatMap((b) => b.trophies.map((t) => t.amount)));

/** Just the part of a wallet the rules read: what is owned. */
export type Cupboard = { owned: readonly string[] };

/** The coin items of a rarity this player does not own yet. */
export function missingOf(rarity: Rarity, cupboard: Cupboard): CoinItem[] {
  const owned = new Set(cupboard.owned);
  return COIN_ITEMS.filter((item) => item.rarity === rarity && !owned.has(item.key));
}

/** One line of a box's "What's inside". */
export type OddsRow =
  | {
      kind: 'item';
      rarity: Rarity;
      /** Percent, to one decimal place exactly: 7.5 means 7.5%. */
      percent: number;
      /** How many dice and battlefields of this rarity can come out of a box. */
      total: number;
      /** How many of them this player does not own yet. */
      left: number;
      /**
       * The coins this row pays INSTEAD, when `left` is 0: the player
       * owns them all. Null while there is still an item to find.
       */
      instead: number | null;
    }
  | { kind: 'coins'; amount: number; percent: number }
  | { kind: 'trophies'; amount: number; percent: number };

/**
 * What a box's "What's inside" shows this player: every kind of prize
 * and its exact chance, rarest items first, then coins, then trophies.
 * The chances never depend on the cupboard; what a row PAYS does, once
 * every item of its rarity is owned.
 */
export function boxOdds(box: BoxDef, cupboard: Cupboard): OddsRow[] {
  const rows: OddsRow[] = [];
  for (const rarity of [...RARITIES].reverse()) {
    const { chance, instead } = box.items[rarity];
    const total = COIN_ITEMS.filter((item) => item.rarity === rarity).length;
    const left = missingOf(rarity, cupboard).length;
    rows.push({ kind: 'item', rarity, percent: chance / 10, total, left, instead: left === 0 ? instead : null });
  }
  for (const c of [...box.coins].sort((a, b) => b.amount - a.amount)) {
    rows.push({ kind: 'coins', amount: c.amount, percent: c.chance / 10 });
  }
  for (const t of [...box.trophies].sort((a, b) => b.amount - a.amount)) {
    rows.push({ kind: 'trophies', amount: t.amount, percent: t.chance / 10 });
  }
  return rows;
}

/** "7.5%", "30%", "0.5%". */
export function percentLabel(percent: number): string {
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
}

/** What came out of a box. */
export type BoxPrize =
  | { kind: 'dice'; id: string; name: string; key: string; rarity: Rarity }
  | { kind: 'arena'; id: string; name: string; key: string; rarity: Rarity }
  /** `instead` is set when these coins stand in for a rarity owned in full. */
  | { kind: 'coins'; amount: number; instead?: Rarity }
  | { kind: 'trophies'; amount: number };

/** A roll kept inside [0, 1), whatever the generator hands back. */
function unit(rng: () => number): number {
  return Math.min(Math.max(rng(), 0), 0.999999999);
}

/**
 * Open a box: decide what is in it. Pure; nothing is paid or saved here.
 *
 * Two rolls. The first picks the row of the table, by its chance. For a
 * die or battlefield the second picks which, evenly among the ones of
 * that rarity the player does not own; with none left, the row pays its
 * `instead` coins.
 */
export function rollBox(box: BoxDef, cupboard: Cupboard, rng: () => number = Math.random): BoxPrize {
  let at = Math.floor(unit(rng) * CHANCE_TOTAL);
  for (const rarity of RARITIES) {
    const { chance, instead } = box.items[rarity];
    if (at < chance) {
      const missing = missingOf(rarity, cupboard);
      if (missing.length === 0) return { kind: 'coins', amount: instead, instead: rarity };
      const item = missing[Math.floor(unit(rng) * missing.length)];
      return { kind: item.kind, id: item.id, name: item.name, key: item.key, rarity } as BoxPrize;
    }
    at -= chance;
  }
  for (const c of box.coins) {
    if (at < c.chance) return { kind: 'coins', amount: c.amount };
    at -= c.chance;
  }
  for (const t of box.trophies) {
    if (at < t.chance) return { kind: 'trophies', amount: t.amount };
    at -= t.chance;
  }
  // Unreachable while the table adds up to CHANCE_TOTAL, which a test holds.
  return { kind: 'coins', amount: box.coins[0].amount };
}

/**
 * The coins a box pays back on average, for a given cupboard: its coin
 * prizes, plus the `instead` coins of every rarity owned in full. The
 * test holds this well under the price in every state.
 */
export function averageCoinsBack(box: BoxDef, cupboard: Cupboard): number {
  let sum = box.coins.reduce((s, c) => s + c.amount * c.chance, 0);
  for (const rarity of RARITIES) {
    if (missingOf(rarity, cupboard).length === 0) sum += box.items[rarity].instead * box.items[rarity].chance;
  }
  return sum / CHANCE_TOTAL;
}

/** The trophies a box holds on average. */
export function averageTrophies(box: BoxDef): number {
  return box.trophies.reduce((s, t) => s + t.amount * t.chance, 0) / CHANCE_TOTAL;
}

export type OpenResult =
  | {
      ok: true;
      prize: BoxPrize;
      /** Rungs of the trophy ladder a trophy prize carried the player over. */
      unlocked: Tier[];
    }
  | { ok: false; reason: 'too-expensive' };

/**
 * Buy a box and open it: take the coins, decide the prize, and put the
 * prize away, all before this returns.
 *
 * PAID AND SAVED FIRST. The sliding strip that follows on screen is only
 * a show of something that has already happened, exactly like the free
 * chest's lid (dailyChest.ts openChest): closing the game half way
 * through it loses nothing and wins nothing twice.
 */
export function openBox(box: BoxDef, rng: () => number = Math.random): OpenResult {
  const wallet = getWallet();
  if (wallet.coins < box.price) return { ok: false, reason: 'too-expensive' };
  const prize = rollBox(box, wallet, rng);
  const settled =
    prize.kind === 'coins'
      ? settleBox(box.price, { coins: prize.amount })
      : prize.kind === 'trophies'
        ? settleBox(box.price, {})
        : settleBox(box.price, { item: prize.key });
  if (!settled) return { ok: false, reason: 'too-expensive' };
  // Trophies WON, not typed in: awardTrophies, which does not mark the
  // save the way the trophy code does (progress.ts).
  const unlocked = prize.kind === 'trophies' ? awardTrophies(prize.amount).newUnlocks : [];
  return { ok: true, prize, unlocked };
}

/** What to call a prize: "Zebra dice", "Pirate Cove", "200 coins", "10 trophies". */
export function prizeName(prize: BoxPrize): string {
  if (prize.kind === 'dice') return `${prize.name} dice`;
  if (prize.kind === 'arena') return prize.name;
  if (prize.kind === 'coins') return `${prize.amount.toLocaleString('en-US')} coins`;
  return `${prize.amount} trophies`;
}

/** The line under a prize on the card that says what was won. */
export function prizeNote(prize: BoxPrize): string {
  if (prize.kind === 'dice' || prize.kind === 'arena') return 'It is in your Inventory now.';
  if (prize.kind === 'coins') {
    return prize.instead
      ? `You own all the ${RARITY_INFO[prize.instead].name} dice and battlefields, so this box paid coins.`
      : 'Added to your coins.';
  }
  return 'Added to your trophies.';
}

/** How many cards slide past, and which one the strip stops on. */
export const REEL_LENGTH = 34;
export const REEL_STOP = 29;

/**
 * The cards of the sliding strip, with the prize at REEL_STOP.
 *
 * The prize is decided BEFORE this is built and is only placed here. The
 * other cards are filler, and every one of them is an honest, separate
 * opening of the same box: its real chances, for THIS player's cupboard
 * as it stood when the box was bought (`cupboard`). So a card that
 * slides past is always something the box could really have held: never
 * a die already owned, and coins where a rarity owned in full pays
 * coins. A Legendary goes by exactly as often as the box holds one.
 *
 * NOTHING IS ARRANGED, not even to stop a card showing twice in a row.
 * An earlier version drew a card again when it matched its neighbor or
 * the prize; measured over 40,000 strips, that put an Epic or Legendary
 * beside the pointer 30% more often than the Wooden Box's list says
 * (3.7% against 2.8%), because the prize is usually a common thing and
 * drawing "not that" again leans rare. That is a near miss made by
 * arithmetic rather than on purpose, and it is still one. The cards have
 * frames and gaps; the strip can be seen to move without it.
 */
export function reelStrip(
  box: BoxDef,
  prize: BoxPrize,
  cupboard: Cupboard = { owned: [] },
  rng: () => number = Math.random,
): BoxPrize[] {
  const strip: BoxPrize[] = [];
  for (let i = 0; i < REEL_LENGTH; i++) {
    strip.push(i === REEL_STOP ? prize : rollBox(box, cupboard, rng));
  }
  return strip;
}
