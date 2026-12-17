import { ArenaId } from '../arena/arenas';

/**
 * Trying an item on before you commit to it.
 *
 * The Store and the Inventory used to be shelves of thumbnails you tapped
 * to buy or equip in one go. A 58pt square is not enough to spend 450
 * coins on, and it is certainly not enough to tell Frost from Starry.
 *
 * So tapping a card no longer DOES anything to your loadout — it opens
 * the item on the real battlefield, at full size, in the game's own view.
 * The buy and equip buttons live there, after you have seen the thing.
 *
 * This module holds only the rules: what a given item's button should
 * say and whether it can be pressed. It is deliberately free of React and
 * of the 3D scene so the rules can be tested on their own, which matters
 * because "can I afford this" and "have I unlocked this" are the two
 * questions the screen must never get wrong.
 */

/**
 * Which shelf the preview was opened from.
 *
 * It decides whether the button can take money. Coins are spent in the
 * Store and nowhere else — the Inventory is the cupboard, and a cupboard
 * that quietly charges you is how a child spends 450 coins meaning to
 * look at something.
 *
 * `ladder` is the trophy ladder on the Records tab (1 Nov 2026). Once the
 * Inventory stopped showing what is not yet owned (David: "Take the
 * future season stuff and anything not owned by a player out of their
 * inventory"), the ladder became where a trophy item is looked at before
 * it is earned. It can no more take coins than the Inventory can.
 */
export type PreviewSource = 'store' | 'inventory' | 'ladder';

/** What is being looked at. Ids stay strings — the screens resolve them. */
export type PreviewTarget =
  | { kind: 'die'; id: string; from: PreviewSource }
  | { kind: 'arena'; id: ArenaId; from: PreviewSource };

/**
 * What the button at the bottom of the preview offers.
 *
 * `locked` and `unaffordable` are separate on purpose. Both are dead ends
 * right now, but one is "keep playing" and the other is "keep saving",
 * and telling a five-year-old the wrong one is worse than saying nothing.
 */
export type PreviewAction =
  | { kind: 'equipped' }
  | { kind: 'equip' }
  | { kind: 'buy'; price: number }
  | { kind: 'unaffordable'; price: number; short: number }
  /**
   * A coin item that cannot be bought from here: this is the Inventory,
   * or it is not one of Today's Six today. Since 14 Dec 2026 a coin item
   * comes out of a Mystery Box, or is bought on a day it is one of
   * Today's Six (dailySix.ts), and the button says exactly that.
   */
  | { kind: 'in-store'; price: number }
  /**
   * A holiday item that cannot be bought here and now (holidays.ts):
   * outside its window, or looked at from the Inventory. `label` is the
   * button's words: "Back for Valentine's Day", or "In the Shop until
   * February 14" while its holiday is on.
   */
  | { kind: 'event'; label: string }
  | { kind: 'locked'; needTrophies: number; short: number }
  /**
   * Won in a cup, and available no other way.
   *
   * A FOURTH dead end, and it had to be its own one. A prize item has no
   * price and no trophy tier, so it fell through to `locked` with a need
   * of zero and the button read "0 more trophies to go" — which is not
   * merely unhelpful, it says the item is already earned. "Keep saving",
   * "keep playing" and "go and win it" are three different pieces of
   * advice and a child acting on the wrong one gets nowhere.
   */
  | { kind: 'prize' }
  /**
   * Won on the season pass at this level, and available no other way.
   * A FIFTH dead end, for the same reason `prize` is its own: "keep
   * saving" and "keep playing for trophies" would both send a child the
   * wrong way. The advice here is simply "keep playing" — every battle
   * fills the pass.
   */
  | { kind: 'pass'; level: number; gold?: boolean; current?: boolean; season?: string }
  /**
   * Bought with real money: in the Starter pack, or on its own in the
   * money shop (Neon, $0.99). Its own kind for the reason the others
   * have one: "keep saving coins" or "keep playing" would both send a
   * player looking in the wrong place. `where` is products.ts's
   * paidSkinWhere; missing means the Starter pack, the only one there
   * was before Neon.
   */
  | { kind: 'paid'; where?: string };

export interface PreviewState {
  trophies: number;
  coins: number;
  /** Already bought with coins. */
  owned: boolean;
  /** Earned on the trophy ladder, or free from the start. */
  unlocked: boolean;
  /** Currently worn / currently the battlefield. */
  equipped: boolean;
  /** Coin price, for Store items only. */
  price?: number;
  /**
   * Whether this preview is allowed to take coins. True only when it was
   * opened from the Shop AND the item is one of Today's Six. Everywhere
   * else a priced item says where it comes from instead.
   */
  canBuy: boolean;
  /**
   * For a holiday item: where and when it is got (holidays.ts
   * holidayHow), said in place of "In Mystery Boxes or Today's Six"
   * when it cannot be bought here.
   */
  event?: string;
  /**
   * A holiday item opened from the Shop while its holiday is on: the one
   * time coins buy it. Its own answer beside `canBuy`, which is about
   * Today's Six, and a holiday item is never one of the six.
   */
  eventOnSale?: boolean;
  /** Trophy cost, for ladder items only. */
  needTrophies?: number;
  /** Only ever won in a tournament — no price, no tier, no shelf. */
  prize?: boolean;
  /** The season pass level this is won at, for season items only. */
  passLevel?: number | null;
  /** On the Gold Pass row rather than the free one (seasonPass.ts). */
  passGold?: boolean;
  /** Whether that pass's season is the one running now. */
  passCurrent?: boolean;
  /** "Season 1": the season the item was on, for one that is over. */
  passSeason?: string;
  /** Where a money-only item is got (products.ts paidSkinWhere). */
  paidWhere?: string;
  /** Only sold for real money (the Supporter die, in the Starter pack). */
  paid?: boolean;
}

/**
 * Decide the one thing this item offers right now.
 *
 * Order matters and is the whole of the logic: being equipped beats
 * everything (there is nothing left to do), then owning it, then the two
 * ways of not having it yet.
 */
export function previewAction(state: PreviewState): PreviewAction {
  if (state.equipped) return { kind: 'equipped' };
  if (state.owned || state.unlocked) return { kind: 'equip' };

  if (state.price !== undefined) {
    // Checked before affordability on purpose: whether you happen to have
    // the coins is not the question when you are stood in the cupboard.
    if (!state.canBuy && !state.eventOnSale) {
      return state.event ? { kind: 'event', label: state.event } : { kind: 'in-store', price: state.price };
    }
    return state.coins >= state.price
      ? { kind: 'buy', price: state.price }
      : {
          kind: 'unaffordable',
          price: state.price,
          short: state.price - state.coins,
        };
  }

  // Before the trophy fallback, which would otherwise answer "0 more
  // trophies to go" for something trophies cannot buy at all.
  if (state.prize) return { kind: 'prize' };
  if (state.paid) return { kind: 'paid', where: state.paidWhere };
  if (state.passLevel) {
    return {
      kind: 'pass',
      level: state.passLevel,
      gold: state.passGold === true,
      current: state.passCurrent !== false,
      season: state.passSeason,
    };
  }

  const need = state.needTrophies ?? 0;
  return { kind: 'locked', needTrophies: need, short: Math.max(0, need - state.trophies) };
}

/**
 * A count the way the Shop's cards write one: "5,400", not "5400". The
 * same call the box cards and the Records page make, so a price reads
 * the same on the card and on the button under it.
 */
function count(n: number): string {
  return n.toLocaleString('en-US');
}

/** The words on the button. Kept here so the tests can read them too. */
export function actionLabel(action: PreviewAction): string {
  switch (action.kind) {
    case 'equipped':
      return 'Using this one';
    case 'equip':
      return 'Use this one';
    case 'buy':
      return `Buy for ${count(action.price)}`;
    case 'unaffordable':
      return `${count(action.short)} more ${action.short === 1 ? 'coin' : 'coins'} to go`;
    case 'in-store':
      return "In Mystery Boxes or Today's Six";
    case 'event':
      return action.label;
    case 'locked':
      return `${count(action.short)} more ${action.short === 1 ? 'trophy' : 'trophies'} to go`;
    case 'prize':
      return 'Win it in a cup';
    case 'pass':
      // A season that is over: the item is not to be had until it comes
      // round again, and "level 12" would send a player climbing for it.
      if (action.current === false) return `Was on the ${action.season ?? 'season'} pass`;
      return action.gold ? `Gold Pass level ${action.level}` : `Season pass level ${action.level}`;
    case 'paid':
      if (!action.where || action.where === 'Starter pack') return 'In the Starter pack';
      return `${action.where} in the money shop`;
  }
}

/** Whether the button does anything when pressed. */
export function isActionPressable(action: PreviewAction): boolean {
  return action.kind === 'equip' || action.kind === 'buy';
}
