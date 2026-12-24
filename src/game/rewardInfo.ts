import { skinById } from './diceSkins';
import { BATTLE_XP, LEVELS, SEASON_ITEM_WORTH, SeasonReward, xpToReach } from './seasonPass';

/**
 * What a season pass reward IS, in words, for the card that opens when a
 * tile is tapped.
 *
 * David, 18 Oct 2026: "On the season pass you should be able to click on
 * rewards and see a description of it." Until then only a die or a
 * battlefield did anything when tapped (it opened the 3D preview), and a
 * coin or trophy tile was a number with nothing to say about what it was
 * for or how far away it was. Pure words here, so they can be tested in
 * node; SeasonPassCard only draws them.
 */

export interface RewardInfoInput {
  level: number;
  track: 'free' | 'gold';
  reward: SeasonReward;
  /** The item's on-screen name, when the level holds a die or battlefield. */
  itemName?: string;
  /** The player's experience this season. */
  xp: number;
  /** Does this phone own the Gold Pass? */
  gold: boolean;
  /** Does the player already own this level's item? */
  alreadyOwned?: boolean;
}

export interface RewardInfo {
  title: string;
  /** "Level 12 · Gold Pass row" */
  where: string;
  /** What the reward is and what it is for. */
  body: string;
  /** Where the player stands with it: yours, how far, or locked. */
  status: string;
  /** Show "See it" — a die or a battlefield can be stood in. */
  canPreview: boolean;
  /** Show "Get the Gold Pass" — a Gold row reward this phone cannot get yet. */
  offerGold: boolean;
}

/** Medium wins, rounded up: the steady way through the pass. */
export function winsFor(xp: number): number {
  return Math.max(1, Math.ceil(xp / BATTLE_XP.medium.won));
}

export function rewardInfo(input: RewardInfoInput): RewardInfo {
  const { level, track, reward, itemName, xp, gold, alreadyOwned } = input;
  const goldRow = track === 'gold';
  // Short on purpose. David, 18 Oct 2026: "dont overcomplicate the
  // description" — one line for what it is, one for where you stand.
  const where = `Level ${level} · ${goldRow ? 'Gold Pass' : 'Free'}`;

  let title: string;
  let body: string;
  if (reward.item && itemName) {
    title = itemName;
    if (reward.item.kind === 'dice') {
      const effect = skinById(reward.item.id).effect;
      body =
        effect === 'fire'
          ? 'Dice that burn as they roll.'
          : effect === 'ice'
            ? 'Dice that frost over as they roll.'
            : effect === 'neon'
              ? 'Dice that leave a trail of light as they roll.'
              : effect === 'sun'
                ? 'Dice that shine like the sun as they roll.'
                : effect === 'moon'
                  ? 'Dice that glow with moonlight as they roll.'
                  : effect === 'gingerbread'
                    ? 'Iced gingerbread dice that shed crumbs as they roll.'
                    : effect === 'snowglobe'
                      ? 'Glass dice with a village inside and snow swirling around.'
                      : effect === 'thunder'
                        ? 'Storm cloud dice that crackle with lightning as they roll.'
                      : effect === 'butterfly'
                        ? 'Dice with butterflies on them, and two fly off when they land.'
                      : effect === 'bamboo'
                        ? 'Bamboo dice that shed spinning leaves as they roll.'
                      : effect === 'raindrop'
                        ? 'Rainy glass dice that flick off spray, and splash where they land.'
                      : effect === 'lotus'
                        ? 'Lotus dice that drop petals, and bloom where they land.'
                      : effect === 'knight'
                        ? 'Armored dice that flash as they roll, and strike a gold spark where they land.'
                      : effect === 'dragon'
                        ? 'Dragon scales that shimmer, with a puff of smoke where they land.'
                      : effect === 'kite'
                        ? 'Kite dice that trail fluttering ribbons as they roll.'
                      : effect === 'circus'
                        ? 'Circus tent dice that trail confetti, and pop where they land.'
                      : effect === 'carousel'
                        ? 'Carousel dice with lights that chase as they roll.'
                      : effect === 'coral'
                        ? 'Coral reef dice that trail bubbles, and kick up sand where they land.'
                      : effect === 'jellyfish'
                        ? 'Deep-water dice with glowing jellyfish, trailing motes of light.'
                      : effect === 'clockwork'
                        ? 'Brass dice covered in turning cogs, throwing sparks.'
                      : effect === 'chalk'
                        ? 'Blackboard dice covered in chalk drawings, shedding chalk dust.'
                      : effect === 'scarecrow'
                        ? 'Sacking dice with sewn-on patches, shedding wisps of straw.'
                      : effect === 'ghost'
                        ? 'Night-sky dice with friendly smiling ghosts, trailing wisps of light.'
                      : effect === 'nugget'
                        ? 'Rocky dice veined with gold nuggets, throwing glints of gold.'
                      : effect === 'sheriff'
                        ? 'Leather dice with silver sheriff stars and horseshoes, raising trail dust.'
                      : effect === 'knit'
                        ? 'Cosy knitted dice with snowflake and fir tree patterns, shedding fluff.'
                      : effect === 'snowman'
                        ? 'Winter-dusk dice with cheerful snowmen, shedding soft snow.'
                      : 'A new look for your dice.';
    } else {
      body = 'A new battlefield to play on.';
    }
    if (alreadyOwned) {
      body += ` You already have it, so you get ${SEASON_ITEM_WORTH.toLocaleString('en-US')} coins instead.`;
    }
  } else if (reward.coins > 0) {
    title = `${reward.coins.toLocaleString('en-US')} coins`;
    body = 'Spend them in the Shop.';
  } else {
    title = `${reward.trophies} trophies`;
    body = 'They move you up the trophy ladder.';
  }

  const reached = xp >= xpToReach(level);
  const toGo = Math.max(0, xpToReach(level) - xp);
  const wins = winsFor(toGo);
  const away = `${toGo.toLocaleString('en-US')} XP to go, about ${wins} ${wins === 1 ? 'win' : 'wins'}.`;
  let status: string;
  if (goldRow && !gold) {
    status = reached ? 'Needs the Gold Pass. Pays out as soon as you get it.' : `Needs the Gold Pass. ${away}`;
  } else if (reached) {
    status = 'Yours.';
  } else {
    status = away;
  }

  return {
    title,
    where,
    body,
    status,
    canPreview: !!reward.item && !!itemName,
    offerGold: goldRow && !gold,
  };
}
