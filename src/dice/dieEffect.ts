import * as THREE from 'three';
import type { ObstaclePlacement } from '../game/obstacles';
import { DiceFire } from './diceFire';
import { DiceIce } from './diceIce';
import { DiceNeon } from './diceNeon';
import { DiceSun } from './diceSun';
import { DiceMoon } from './diceMoon';
import { DiceOcean } from './diceOcean';
import { DiceGingerbread } from './diceGingerbread';
import { DiceSnowGlobe } from './diceSnowGlobe';
import { DiceThunder } from './diceThunder';
import { DiceButterfly } from './diceButterfly';
import { DiceBamboo } from './diceBamboo';
import { DiceRaindrop } from './diceRaindrop';
import { DiceLotus } from './diceLotus';
import { DiceDragon } from './diceDragon';
import { DiceKnight } from './diceKnight';
import { DiceKite } from './diceKite';
import { DiceCircus } from './diceCircus';
import { DiceSnowman } from './diceSnowman';
import { DiceKnit } from './diceKnit';
import { DiceSheriff } from './diceSheriff';
import { DiceNugget } from './diceNugget';
import { DiceGhost } from './diceGhost';
import { DiceScarecrow } from './diceScarecrow';
import { DiceChalk } from './diceChalk';
import { DiceClockwork } from './diceClockwork';
import { DiceJellyfish } from './diceJellyfish';
import { DiceCoral } from './diceCoral';
import { DiceCarousel } from './diceCarousel';
import { DicePenguin } from './dicePenguin';
import { DiceIceCream } from './diceIceCream';
import { DiceFireworks } from './diceFireworks';
import { DiceRocket } from './diceRocket';

/**
 * A dice skin that DOES something, rather than only looking like
 * something: the Fire dice (29 Sep 2026), the Ice dice (30 Sep 2026),
 * the Neon die (20 Oct 2026), season 2's Sun and Moon dice (21 Oct
 * 2026) and the Ocean dice (4 Nov 2026).
 *
 * LOOKS ONLY, for every one of them. An effect has no body in the
 * physics world and nothing in settle.ts can see it. A die that freezes
 * the moat still sinks and is fished out exactly as any other die is, on
 * exactly the same clock — only the picture of it differs. A skin that
 * changed how a roll plays would be a skin you could buy to win.
 *
 * DiceScene owns the frame loop and already knows where every die is,
 * when a throw starts and when one sinks, so it hands those facts in and
 * the effect does the drawing.
 */

/** What an effect needs to know about one die, each frame. */
export interface DieSample {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  quaternion: THREE.Quaternion;
  /** Still tumbling, as opposed to at rest on the board. */
  moving: boolean;
}

export interface DieEffect {
  /** Add this to the scene. Everything the effect draws is inside it. */
  readonly group: THREE.Group;
  /** Both dice have just been thrown. */
  thrown(dice: readonly DieSample[]): void;
  /** Die `i` has just gone under in the moat at (x, z). */
  sank(i: number, x: number, z: number): void;
  /** Die `i` has been fished out of the moat and put back on the board. */
  fishedOut(i: number): void;
  /**
   * While die `i` is sinking, the height its PICTURE should stop at, or
   * null to let it sink as normal. The Ice dice use this to show a die
   * stuck half out of a frozen pond. The body underneath sinks and is
   * fished out on the usual clock regardless.
   */
  heldAt(i: number): number | null;
  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void;
  dispose(): void;
}

export type DieEffectId =
  | 'fire' | 'ice' | 'neon' | 'sun' | 'moon'
  | 'ocean'
  // Season 1, Sugar & Snow (8 Nov 2026).
  | 'gingerbread' | 'snowglobe'
  | 'thunder'
  | 'butterfly'
  | 'bamboo'
  | 'raindrop'
  | 'lotus'
  | 'knight'
  | 'dragon'
  | 'kite'
  | 'circus'
  | 'snowman'
  | 'knit'
  | 'sheriff'
  | 'nugget'
  | 'ghost'
  | 'scarecrow'
  | 'chalk'
  | 'clockwork'
  | 'jellyfish'
  | 'coral'
  | 'carousel'
  | 'penguin'
  | 'icecream'
  | 'fireworks'
  | 'rocket'
  // New members go ABOVE this comment, one per line, so six seasons can
  // be built side by side and merge cleanly. The ; stays on its own line.
  ;

/** Build the effect for a skin, told where this round's moat is. */
export function createDieEffect(
  id: DieEffectId,
  dice: number,
  moat: ObstaclePlacement | null,
): DieEffect {
  if (id === 'neon') return new DiceNeon(dice);
  // Season 2 (21 Oct 2026): the Sun dice and the Moon dice.
  if (id === 'sun') return new DiceSun(dice);
  if (id === 'moon') return new DiceMoon(dice);
  // The Ocean dice splash when they land (Marc, 4 Nov 2026).
  if (id === 'ocean') return new DiceOcean(dice);
  // Season 1, Sugar & Snow (8 Nov 2026): crumbs and sugar; swirling snow.
  if (id === 'gingerbread') return new DiceGingerbread(dice);
  if (id === 'snowglobe') return new DiceSnowGlobe(dice);
  // Rumble & Rain (11 Dec 2026): a flash on the forks and a cloud where it lands.
  if (id === 'thunder') return new DiceThunder(dice);
  // Wind & Wings (11 Dec 2026): wing dust, and two butterflies that fly off where it lands.
  if (id === 'butterfly') return new DiceButterfly(dice);
  // Bamboo & Blossom (11 Dec 2026): leaves that spin off, and a ring of them where it comes to rest.
  if (id === 'bamboo') return new DiceBamboo(dice, moat);
  // Rumble & Rain (11 Dec 2026): a spray of drops, and ripples on the floor where it lands.
  if (id === 'raindrop') return new DiceRaindrop(dice, moat);
  // Bamboo & Blossom (11 Dec 2026): petals that drift off, and a lotus that blooms on the floor where it lands.
  if (id === 'lotus') return new DiceLotus(dice, moat);
  // Shield & Scale (13 Dec 2026): a spark of gold where it lands, and the light on its steel.
  if (id === 'knight') return new DiceKnight(dice);
  if (id === 'dragon') return new DiceDragon(dice);
  // Wind & Wings (13 Dec 2026): three ribbon tails, and a gust on the floor where it lands.
  if (id === 'kite') return new DiceKite(dice, moat);
  if (id === 'circus') return new DiceCircus(dice);
  if (id === 'snowman') return new DiceSnowman(dice);
  if (id === 'knit') return new DiceKnit(dice);
  if (id === 'sheriff') return new DiceSheriff(dice);
  if (id === 'nugget') return new DiceNugget(dice);
  if (id === 'ghost') return new DiceGhost(dice);
  if (id === 'scarecrow') return new DiceScarecrow(dice);
  if (id === 'chalk') return new DiceChalk(dice);
  if (id === 'clockwork') return new DiceClockwork(dice);
  if (id === 'jellyfish') return new DiceJellyfish(dice);
  if (id === 'coral') return new DiceCoral(dice);
  if (id === 'carousel') return new DiceCarousel(dice);
  // The Penguin, a coin-shop dice (14 Dec 2026): a light frost.
  if (id === 'penguin') return new DicePenguin(dice);
  // The Ice Cream, a coin-shop dice (14 Dec 2026): sprinkles.
  if (id === 'icecream') return new DiceIceCream(dice);
  if (id === 'fireworks') return new DiceFireworks(dice);
  // The Rocket, a coin-shop dice (14 Dec 2026): sparks and exhaust.
  if (id === 'rocket') return new DiceRocket(dice);
  return id === 'ice' ? new DiceIce(dice, moat) : new DiceFire(dice, moat);
}
