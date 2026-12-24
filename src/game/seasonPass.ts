import type { AiDifficultyId } from './ai';
import { addMonths, monthsBetween, monthStamp, monthStartUtc } from './easternTime';
import { GOLD_PASS_ID } from './products';
import type { PrizeItem, TournamentPrize } from './tournament';

/**
 * The season pass: experience from every battle, thirty levels, and
 * something at every one of them.
 *
 * David, 30 Sep 2026: "Add a season pass with levels and exp you earn are
 * counted towards the season pass. Make the rewards be small amounts of
 * coins or trophies that slowly increase in amounts the higher level you
 * go. Make this season pass have the fire and ice dice as the way to
 * obtain them and also make the volcano rim and snowy hollow arenas
 * unlocked through the season pass only."
 *
 * TWO ROWS. Everybody climbs the free row by playing. The Gold Pass
 * (13 Oct 2026, GOLD_PASS below) is bought in the Store for real money
 * and adds a second row on the same levels; its holder is paid both.
 * Nothing on either row changes how the dice land.
 *
 * THE RULES ONLY. What a level pays and how much experience a battle is
 * worth are decided here, where the tests can read them without a
 * renderer; handing the reward over is `payPrize` in prizes.ts, the same
 * route a cup prize takes, so the two cannot disagree about what
 * "already own it" means.
 */

/**
 * A season: a month, a theme, and the four things only its pass gives.
 *
 * ONE A MONTH since 21 Oct 2026. David: "I want the gold pass to rotate
 * on the first of every month according to EST", and "Make 2 new dice
 * and 2 new arenas every month normally going on with a theme like how
 * this one is fire and ice." The season turns at midnight on the first,
 * New York time (easternTime.ts), on every phone alike; experience and
 * the levels paid start again from nothing, and the old season's items
 * stay in the cupboard of whoever earned them. A season CAN run longer
 * than a month (`months`); Season 1 runs three, October to December
 * 2026, by David's choices of 26 Oct and 8 Nov 2026, and nothing resets
 * until it ends.
 *
 * EVERY MONTH NEEDS ITS SEASON BUILT AND SHIPPED BEFORE THE FIRST: two
 * new dice, two new battlefields, a name. A month with no season here
 * falls back to the latest one's items under the new month's number,
 * so nothing breaks — but a player who finished the last season would
 * only be paid coins for items they already own, which is a poor month.
 * tests/seasonRotation.test.ts fails from the 20th of a month whose
 * successor is missing, so this cannot slip quietly.
 */
export interface SeasonDef {
  number: number;
  id: string;
  name: string;
  /** The New York month it starts, YYYY-MM. */
  month: string;
  /**
   * How many months it runs. Absent means one. Season 1 runs three:
   * David, 26 Oct 2026, "make the Fire and Ice season go through
   * November", so that the next seasons could be built properly rather
   * than Sun & Moon arriving in a week; then 8 Nov 2026, Sugar & Snow
   * swapped in as Season 1 "until the end of December".
   */
  months?: number;
  /**
   * The month its items were first on the pass, when that is EARLIER
   * than `month`: Fire & Ice was Season 1 from 1 Oct to 8 Nov 2026 and
   * then moved to January, so the Fire and Ice dice somebody earned in
   * those weeks are theirs to see and use now, not hidden until January
   * like a season nobody could have earned yet (inventoryRules.ts).
   */
  earnedFrom?: string;
  items: readonly { level: number; item: PrizeItem; track: Track }[];
}

/** How many months a season runs: one unless it says otherwise. */
export function seasonMonths(season: Pick<SeasonDef, 'months'>): number {
  return season.months ?? 1;
}

/** The YYYY-MM a season ends (the first month it is NOT running). */
export function seasonEndMonth(season: Pick<SeasonDef, 'month' | 'months'>): string {
  return addMonths(season.month, seasonMonths(season));
}

/** Whether a New York month falls inside a season. */
export function seasonCoversMonth(season: Pick<SeasonDef, 'month' | 'months'>, month: string): boolean {
  return month >= season.month && month < seasonEndMonth(season);
}

export const SEASONS: readonly SeasonDef[] = [
  /*
    Season 1, Sugar & Snow. Built on 8 Nov 2026 as Season 2 for December,
    and the same day David swapped the two round: "Because we're already
    over a week into this season, I want to swap around season one and
    season two, so season 2 is the current season, but obviously call it
    season 1. And I want it to go until the end of December, and for fire
    and ice to start on January first." So Sugar & Snow is Season 1,
    running from the start of the pass to the end of December, and the
    Fire & Ice items that nobody had earned yet wait for January. The
    season had already been running a week under Fire & Ice's table, so
    the levels already climbed are paid their Sugar & Snow items once
    (see `addXp` and `claimGold`); the coins and trophies at the other
    levels were paid once and stay paid.

    Winter treats by day and twinkling lights by night: the Gingerbread
    Village, the Gingerbread dice, the Snow Globe dice on the free row, and
    the Twinkle Market as the big prize. Three of the four on the Gold
    row, as David asked: "most of the good rewards only in the paid
    version". The free die sits two-thirds of the way up so that
    somebody who never pays still has something special to climb
    towards, and it is earned. The same shape every season.
  */
  {
    number: 1,
    id: 'season-1',
    name: 'Sugar & Snow',
    month: '2026-10',
    months: 3,
    items: [
      { level: 6, item: { kind: 'arena', id: 'gingerbread' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'gingerbread' }, track: 'gold' },
      /*
        The Snow Globe dice (9 Nov 2026). The Bauble dice sat here until
        8 Nov 2026, when David had it deleted ("completely delete the
        bauble dice because i have no idea what that even is") and chose
        a snow globe with the houses and trees in the corners of the
        faces instead. The table-change rule (`addXp`) pays it to
        everyone already past level 20 on their next battle.
      */
      { level: 20, item: { kind: 'dice', id: 'snowglobe' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'twinklemarket' }, track: 'gold' },
    ],
  },
  /*
    Season 2, Fire & Ice: January 2027. It was Season 1 from 1 Oct to
    8 Nov 2026, and the Fire and Ice dice and the Snowy Hollow and
    Volcano Rim battlefields anybody earned in those weeks are theirs;
    the rest become the January pass.
  */
  {
    number: 2,
    id: 'season-2',
    name: 'Fire & Ice',
    month: '2027-01',
    earnedFrom: '2026-10',
    items: [
      { level: 6, item: { kind: 'arena', id: 'snow' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'fire' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'ice' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'volcano' }, track: 'gold' },
    ],
  },
  /*
    Season 3, Rumble & Rain: February 2027. Built 11 Dec 2026 from the
    plan in docs/seasons-3-to-8.md: Lighthouse Point, the Thunder dice,
    the Raindrop dice on the free row, and Rainforest Falls.
  */
  {
    number: 3,
    id: 'season-3',
    name: 'Rumble & Rain',
    month: '2027-02',
    items: [
      { level: 6, item: { kind: 'arena', id: 'lighthouse' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'thunder' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'raindrop' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'rainforest' }, track: 'gold' },
    ],
  },
  /*
    Season 4, Shield & Scale: March 2027. Built 13 Dec 2026 from the
    plan in docs/seasons-3-to-8.md: the Jousting Field, the Knight dice,
    the Dragon dice on the free row, and Dragon's Peak.
  */
  {
    number: 4,
    id: 'season-4',
    name: 'Shield & Scale',
    month: '2027-03',
    items: [
      { level: 6, item: { kind: 'arena', id: 'joust' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'knight' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'dragon' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'dragonpeak' }, track: 'gold' },
    ],
  },
  /*
    Season 5, Wind & Wings: April 2027. Built 13 Dec 2026 from the plan
    in docs/seasons-3-to-8.md: Kite Hill, the Kite dice, the Butterfly
    dice on the free row, and the Butterfly House.
  */
  {
    number: 5,
    id: 'season-5',
    name: 'Wind & Wings',
    month: '2027-04',
    items: [
      { level: 6, item: { kind: 'arena', id: 'kitehill' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'kite' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'butterfly' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'butterflyhouse' }, track: 'gold' },
    ],
  },
  /*
    Season 6, Bamboo & Blossom: May 2027. Built 13 Dec 2026 from the
    plan in docs/seasons-3-to-8.md: Panda Grove, the Bamboo dice, the
    Lotus dice on the free row, and Lotus Pond.
  */
  {
    number: 6,
    id: 'season-6',
    name: 'Bamboo & Blossom',
    month: '2027-05',
    items: [
      { level: 6, item: { kind: 'arena', id: 'pandagrove' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'bamboo' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'lotus' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'lotuspond' }, track: 'gold' },
    ],
  },
  /*
    Season 7, Sun & Moon: June 2027. It was built as Season 2 for
    November; David moved it to June on 26 Oct 2026 ("Change the
    November season to be for June"), and the swap of 8 Nov 2026 made
    June the seventh season. With Bamboo & Blossom in May, every month
    from October 2026 to June 2027 has a built season, and the last of
    the plan in docs/seasons-3-to-8.md, Big Top & Boardwalk, follows
    this one in July.
  */
  {
    number: 7,
    id: 'season-7',
    name: 'Sun & Moon',
    month: '2027-06',
    items: [
      { level: 6, item: { kind: 'arena', id: 'suntemple' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'sun' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'moon' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'moongarden' }, track: 'gold' },
    ],
  },
  /*
    Season 8, Big Top & Boardwalk: July 2027. Built 13 Dec 2026 from the
    plan in docs/seasons-3-to-8.md, the last of the five planned there:
    the Big Top, the Big Top dice, the Carousel dice on the free row,
    and the Seaside Fair. The plan had it in May; with three months for
    four seasons before Sun & Moon it goes after June instead. With it
    every month from October 2026 to July 2027 has a built season, and
    August 2027 is the first with nothing built.
  */
  {
    number: 8,
    id: 'season-8',
    name: 'Big Top & Boardwalk',
    month: '2027-07',
    items: [
      { level: 6, item: { kind: 'arena', id: 'bigtop' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'circus' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'carousel' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'seasidefair' }, track: 'gold' },
    ],
  },
  /*
    Season 9, Reef & Deep: August 2027. Built 24 Dec 2026 on David's ask
    ("think of ideas for seasons for the rest of 2027 and then build the
    dice and arenas for them"): the Sunken Galleon, the Coral dice, the
    Jellyfish dice on the free row, and the Kelp Forest. Coral Reef and
    Crystal Cavern were taken already, so this one stays out of the
    reef's way and goes under the sea.
  */
  {
    number: 9,
    id: 'season-9',
    name: 'Reef & Deep',
    month: '2027-08',
    items: [
      { level: 6, item: { kind: 'arena', id: 'galleon' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'coral' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'jellyfish' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'kelpforest' }, track: 'gold' },
    ],
  },
  /*
    Season 10, Tick & Doodle: September 2027. Built 24 Dec 2026: the
    Clock Tower, the Clockwork dice, the Chalk dice on the free row and
    Crayon Valley. (The Crayon dice were already in the shop, so the
    free dice are chalk on a blackboard.)
  */
  {
    number: 10,
    id: 'season-10',
    name: 'Tick & Doodle',
    month: '2027-09',
    items: [
      { level: 6, item: { kind: 'arena', id: 'clocktower' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'clockwork' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'chalk' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'crayonvalley' }, track: 'gold' },
    ],
  },
  /*
    Season 11, Harvest & Haunt: October 2027. Built 24 Dec 2026: the
    Pumpkin Patch, the Scarecrow dice, the Ghost dice on the free row
    and the Haunted Manor, the friendly kind. (The Pumpkin dice were
    already in the shop as a Halloween item.)
  */
  {
    number: 11,
    id: 'season-11',
    name: 'Harvest & Haunt',
    month: '2027-10',
    items: [
      { level: 6, item: { kind: 'arena', id: 'pumpkinpatch' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'scarecrow' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'ghost' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'hauntedmanor' }, track: 'gold' },
    ],
  },
  /*
    Season 12, Frontier & Fortune: November 2027. Built 24 Dec 2026: the
    Gold Mine, the Nugget dice, the Sheriff dice on the free row and
    Frontier Town.
  */
  {
    number: 12,
    id: 'season-12',
    name: 'Frontier & Fortune',
    month: '2027-11',
    items: [
      { level: 6, item: { kind: 'arena', id: 'goldmine' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'nugget' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'sheriff' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'frontiertown' }, track: 'gold' },
    ],
  },
  /*
    Season 13, Fireside & Flurry: December 2027. Built 24 Dec 2026: the
    Fireside Lodge, the Knit dice, the Snowman dice on the free row and
    the Ski Slope.
  */
  {
    number: 13,
    id: 'season-13',
    name: 'Fireside & Flurry',
    month: '2027-12',
    items: [
      { level: 6, item: { kind: 'arena', id: 'firesidelodge' }, track: 'gold' },
      { level: 12, item: { kind: 'dice', id: 'knit' }, track: 'gold' },
      { level: 20, item: { kind: 'dice', id: 'snowman' }, track: 'free' },
      { level: 30, item: { kind: 'arena', id: 'skislope' }, track: 'gold' },
    ],
  },
];

/**
 * The season running at an instant. See SEASONS for the fallback.
 *
 * A month no built season covers — between two seasons, or after the
 * last — is a one-month stand-in: the latest season that had started,
 * under the number the month would have had. Season 1 runs October to
 * December and is number 1; Fire & Ice in January is 2, Rumble & Rain
 * in February is 3, Shield & Scale in March is 4 and Wind & Wings in
 * April is 5, Bamboo & Blossom in May is 6, Sun & Moon in June is 7 and
 * Big Top & Boardwalk in July is 8: no month between October 2026 and
 * July 2027 is a stand-in. August 2027 with nothing built would be
 * "Season 9", with Big Top & Boardwalk's items.
 * tests/seasonRotation.test.ts holds the numbering to that.
 */
export function seasonAt(now: number = Date.now()): SeasonDef {
  const month = monthStamp(now);
  if (month < SEASONS[0].month) return SEASONS[0];
  let latest = SEASONS[0];
  for (const s of SEASONS) {
    if (s.month > month) break;
    latest = s;
  }
  if (seasonCoversMonth(latest, month)) return latest;
  const number = latest.number + 1 + monthsBetween(seasonEndMonth(latest), month);
  return { ...latest, number, id: `season-${number}`, name: `Season ${number}`, month, months: 1 };
}

/** The instant the season running at `now` ends: midnight on the 1st, New York time. */
export function seasonEndsAt(now: number = Date.now()): number {
  return monthStartUtc(seasonEndMonth(seasonAt(now)));
}

/** Whole days until the season turns, at least 1 on its last day. */
export function seasonDaysLeft(now: number = Date.now()): number {
  return Math.max(1, Math.ceil((seasonEndsAt(now) - now) / 86_400_000));
}

/** How many levels there are. */
export const LEVELS = 30;

/**
 * Experience for one finished battle against the computer.
 *
 * Everybody gets some — losing still moves the bar, because a pass that
 * only fills for winners is a pass a five-year-old never sees move. A win
 * is worth a good deal more, and Hard is worth more than Easy, so the
 * same hour of play fills the bar faster for somebody playing well and
 * bravely. A tie sits between the two.
 *
 * Friendly battles against a friend earn nothing, exactly as they earn
 * no coins and no trophies (see finishRound): otherwise two brothers
 * could fill each other's pass by playing to a draw.
 */
export const BATTLE_XP: Record<AiDifficultyId, { won: number; tie: number; lost: number }> = {
  easy: { won: 40, tie: 25, lost: 15 },
  medium: { won: 60, tie: 35, lost: 20 },
  hard: { won: 90, tie: 50, lost: 30 },
};

export function battleXp(outcome: 'won' | 'lost' | 'tie', difficulty: AiDifficultyId): number {
  return BATTLE_XP[difficulty][outcome];
}

/** How big a daily quest is (quests.ts): one of each is offered every day. */
export type QuestSize = 'quick' | 'medium' | 'long';

/**
 * Experience for finishing the day's quest (quests.ts), by its size.
 *
 * David, 1 Nov 2026: "Make it were you can choose out of three quests
 * for the pass." Every day offers one quick, one medium and one longer
 * quest; you pick one, and finishing it pays this on top of what the
 * battles themselves earned.
 *
 * Here, beside BATTLE_XP, so the two kinds of experience are weighed in
 * one place. A quest is worth five to ten Medium wins (60 each): 300 for
 * the quick one, 450 for the medium, 600 for the long. That is a real
 * lift without letting quests carry the pass on their own — a month of
 * the quick one alone (about 9,300) stays short of the 10,125 the
 * thirty levels take, and tests/quests.test.ts holds that.
 */
export const QUEST_XP: Record<QuestSize, number> = {
  quick: 300,
  medium: 450,
  long: 600,
};

/**
 * Experience needed to go from level `n - 1` to level `n`.
 *
 * It rises slowly, so the early levels come quickly and the last ones are
 * a season's worth of play: level 1 is two or three battles, level 30 a
 * dozen. The whole pass is about 10,000 experience — around 170 Medium
 * wins, or a good deal fewer on Hard.
 */
export function xpForLevel(n: number): number {
  return 120 + 15 * (n - 1);
}

/** Total experience needed to have reached level `n` (level 0 is zero). */
export function xpToReach(n: number): number {
  let total = 0;
  for (let k = 1; k <= Math.min(n, LEVELS); k++) total += xpForLevel(k);
  return total;
}

/** The level this much experience has reached. */
export function levelFor(xp: number): number {
  let level = 0;
  while (level < LEVELS && xp >= xpToReach(level + 1)) level++;
  return level;
}

/** Where a player is between two levels, for the bar on screen. */
export function progressIn(xp: number): { level: number; into: number; need: number } {
  const level = levelFor(xp);
  if (level >= LEVELS) return { level, into: 0, need: 0 };
  return { level, into: xp - xpToReach(level), need: xpForLevel(level + 1) };
}

/** Which side of the pass a reward sits on. */
export type Track = 'free' | 'gold';

/**
 * The paid half of the pass: the Gold Pass.
 *
 * David, 13 Oct 2026: "Make a paid season pass bought with real money in
 * the shop. Make most of the good rewards only in the paid version and
 * the people who have the paid version have the paid and unpaid
 * rewards." So there are two rows of rewards on the same thirty levels:
 * everybody climbs the free row, and a Gold Pass holder is paid BOTH
 * rows at every level.
 *
 * ONE PRODUCT, BOUGHT EACH MONTH, since 21 Oct 2026 (David chose it
 * over a product per season, which would have needed a new one created
 * in App Store Connect every month). `gold_pass` is a non-renewing
 * subscription in App Store Connect; the season running in the New York
 * month it is bought in is the season it unlocks, for all of that season
 * — purchases.ts keeps the months, and Restore brings them back on a new
 * phone from the purchase dates. Season 1's own product, `season_pass_1`,
 * is still honoured for the whole of Season 1.
 */
export const GOLD_PASS = {
  productId: GOLD_PASS_ID,
} as const;

/** Where an item sits on a pass: which season's, which row, which level. */
export interface PassPlace {
  level: number;
  track: Track;
  season: SeasonDef;
  /** Whether that season is the one running now. */
  current: boolean;
}

/** An item's place on the pass, in whichever season, or null if it is on none. */
export function passInfo(kind: 'dice' | 'arena', id: string, now: number = Date.now()): PassPlace | null {
  for (const season of SEASONS) {
    const hit = season.items.find((s) => s.item.kind === kind && s.item.id === id);
    if (hit) return { level: hit.level, track: hit.track, season, current: season.id === seasonAt(now).id };
  }
  return null;
}

/** Which row a season item is on, in its season, or null if it is on no pass. */
export function seasonTrackOf(kind: 'dice' | 'arena', id: string): Track | null {
  return passInfo(kind, id)?.track ?? null;
}

/**
 * Where a pass item sits in a list of pass items: season by season, and
 * level by level within one, so the Inventory reads as the seasons ran.
 */
export function passOrder(kind: 'dice' | 'arena', id: string): number {
  const place = passInfo(kind, id);
  return place ? place.season.number * 100 + place.level : 0;
}

/** The level a season item is won at, in its season, or null if it is on no pass. */
export function seasonLevelOf(kind: 'dice' | 'arena', id: string): number | null {
  return passInfo(kind, id)?.level ?? null;
}

/**
 * The words on a locked pass item's card: "Gold Pass level 12" while its
 * season runs, "Season 1 pass" once it is over.
 */
export function passTag(kind: 'dice' | 'arena', id: string, now: number = Date.now()): string | null {
  const place = passInfo(kind, id, now);
  if (!place) return null;
  if (!place.current) return `Season ${place.season.number} pass`;
  return `${place.track === 'gold' ? 'Gold Pass' : 'Pass'} level ${place.level}`;
}

/**
 * What a season item is worth in coins, when the pass hands over one the
 * player already has.
 *
 * It can happen: the Fire and Ice dice were on sale for a day before the
 * pass existed, and anybody who climbed past Snowy Hollow or Volcano Rim
 * on the trophy ladder keeps them. Reaching that level must still pay
 * something, or the pass has a hole in it exactly where it should shine.
 */
export const SEASON_ITEM_WORTH = 1000;

export interface SeasonReward {
  coins: number;
  trophies: number;
  item?: PrizeItem;
}

/**
 * What a level pays on the FREE row.
 *
 * Small amounts that grow slowly, as asked: odd levels pay coins (20 at
 * level 1, rising by 5 a level to 160 at level 29), even levels pay
 * trophies (4 at level 2, rising by 1 every two levels to 18 at level
 * 30). A level with an item pays the item and nothing else — the item is
 * the reward.
 */
export function rewardFor(level: number, season: SeasonDef = seasonAt()): SeasonReward {
  const special = season.items.find((s) => s.level === level && s.track === 'free');
  if (special) return { coins: 0, trophies: 0, item: special.item };
  if (level % 2 === 1) return { coins: 20 + 5 * (level - 1), trophies: 0 };
  return { coins: 0, trophies: 3 + level / 2 };
}

/**
 * What a level pays on the GOLD row, on top of the free row.
 *
 * Coins at every level that has no item (20 at level 1, rising by 5 a
 * level), and the three Gold items. NEVER trophies: trophies are rank,
 * and rank on the ladder is something you win, not something money
 * buys. Coins only buy cosmetics, which is the line products.ts draws
 * for everything sold.
 *
 * About 2,500 coins over the whole season plus three things nobody else
 * can get — a tunable first guess, to be settled with the family.
 */
export function goldRewardFor(level: number, season: SeasonDef = seasonAt()): SeasonReward {
  const special = season.items.find((s) => s.level === level && s.track === 'gold');
  if (special) return { coins: 0, trophies: 0, item: special.item };
  return { coins: 20 + 5 * (level - 1), trophies: 0 };
}

/** A level's reward in the shape `payPrize` takes. */
export function asPrize(reward: SeasonReward): TournamentPrize {
  return {
    coins: { min: reward.coins, max: reward.coins },
    trophies: reward.trophies,
    ...(reward.item ? { item: reward.item } : {}),
  };
}

/** Where one player stands in one season. */
export interface SeasonState {
  season: string;
  xp: number;
  /** The highest level already paid out on the free row. */
  paid: number;
  /**
   * The highest level already paid out on the Gold row. Absent on saves
   * from before the Gold Pass existed, which is the same as 0.
   */
  goldPaid?: number;
  /**
   * Which item table `paid` was paid against (seasonItemsKey), and
   * which `goldPaid` was. Absent on saves from before 8 Nov 2026, when
   * Sugar & Snow took Season 1 over from Fire & Ice a week in: a save
   * whose table is not the running season's is owed the new table's
   * items at the levels it has already climbed, once.
   */
  table?: string;
  goldTable?: string;
}

/**
 * A fingerprint of a season's item table, so a save can tell when the
 * table it was paid against has changed under it.
 */
export function seasonItemsKey(season: Pick<SeasonDef, 'items'>): string {
  return season.items.map((s) => `${s.level}:${s.track}:${s.item.kind}/${s.item.id}`).join(',');
}

export function freshSeason(now: number = Date.now()): SeasonState {
  const key = seasonItemsKey(seasonAt(now));
  return { season: seasonAt(now).id, xp: 0, paid: 0, goldPaid: 0, table: key, goldTable: key };
}

/**
 * The item levels of one row, up to a level, that a save paid against
 * a DIFFERENT table is still owed: the coins and trophies at the other
 * levels were paid once and stay paid, but an item that was not on the
 * table then was never handed over.
 */
function owedItems(season: SeasonDef, track: Track, upTo: number): number[] {
  return season.items.filter((s) => s.track === track && s.level <= upTo).map((s) => s.level);
}

/**
 * Add a battle's experience, and say which levels it reached.
 *
 * Levels are paid ONCE: `paid` remembers the highest one handed over, so
 * a save loaded twice, or a battle counted after a crash, cannot pay a
 * level again. A state from a different season starts fresh — the pass
 * is a season's, not a lifetime's. A state from THIS season whose items
 * were paid against another table (8 Nov 2026) is first paid the new
 * table's free-row items at the levels it has already climbed.
 */
export function addXp(
  state: SeasonState | undefined,
  xp: number,
  now: number = Date.now(),
): { state: SeasonState; reached: number[] } {
  const season = seasonAt(now);
  const same = state !== undefined && state.season === season.id;
  const base = same ? state : freshSeason(now);
  const key = seasonItemsKey(season);
  const add = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  const next = { ...base, xp: base.xp + add, table: key };
  const level = levelFor(next.xp);
  const reached: number[] = same && (state.table ?? '') !== key ? owedItems(season, 'free', base.paid) : [];
  for (let n = base.paid + 1; n <= level; n++) reached.push(n);
  next.paid = Math.max(base.paid, level);
  return { state: next, reached };
}

/**
 * Pay the Gold row up to wherever the player has climbed.
 *
 * Called only for a Gold Pass holder: after every battle, the moment the
 * pass is bought, and at launch. Buying it at level 15 pays levels 1 to
 * 15 of the Gold row at once — the pass is for the season, not for the
 * levels still to come — and `goldPaid` makes sure no Gold level is ever
 * paid twice, the same promise `paid` makes for the free row. A save
 * paid against another item table (8 Nov 2026) is first paid the new
 * table's Gold items at the levels already climbed, like `addXp`.
 */
export function claimGold(
  state: SeasonState | undefined,
  now: number = Date.now(),
): { state: SeasonState; reached: number[] } {
  const season = seasonAt(now);
  const same = state !== undefined && state.season === season.id;
  const base = same ? state : freshSeason(now);
  const key = seasonItemsKey(season);
  const level = levelFor(base.xp);
  const already = base.goldPaid ?? 0;
  const reached: number[] = same && (state.goldTable ?? '') !== key ? owedItems(season, 'gold', already) : [];
  for (let n = already + 1; n <= level; n++) reached.push(n);
  return { state: { ...base, goldPaid: Math.max(already, level), goldTable: key }, reached };
}
