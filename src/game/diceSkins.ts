import { PatternId } from '../dice/patterns';
import { UnlockId } from './progress';
import type { HolidayId } from './holidays';

/**
 * Dice skins colour the SHELL of the die only.
 *
 * The six circular faces are the game signal — a roll is read by matching
 * two face colours — so those never change. Every shell colour here is
 * checked against all six face colours in the test suite: a shell too close
 * to a face colour would swallow that face and make rolls hard to read.
 * Gold is the tightest (it sits nearest Yellow) and is grandfathered in as
 * the original 100-trophy unlock.
 */
export interface DiceSkin {
  id: string;
  name: string;
  /** Shell colour, rendered unlit so it is exact on device. */
  body: string;
  /** Pattern painted over the shell. 'plain' is a flat colour. */
  pattern: PatternId;
  /** Pattern colour. Kept close to the shell so it cannot crowd a face. */
  ink?: string;
  /**
   * How this skin is obtained — exactly one of:
   *  - `unlock`: earned by climbing the trophy ladder.
   *  - `price`: bought with coins, on the day it is one of Today's Six,
   *    or found in a Mystery Box (mysteryBox.ts, dailySix.ts).
   *  - `prize`: won in a tournament, and available no other way.
   * A skin with none of the three is free from the start.
   */
  unlock?: UnlockId | null;
  price?: number;
  /**
   * Won in a tournament. Not on the Store shelf, not on the ladder, and
   * not free.
   *
   * The flag has to EXIST rather than being inferred from "no price and
   * no unlock", because that combination already means the opposite —
   * it is how Ivory says it is free to everyone. A prize die without
   * this flag would be handed to every player on install, which is the
   * one thing it must never be.
   */
  prize?: true;
  /**
   * Won on the season pass (src/game/seasonPass.ts), and available no
   * other way. Its own flag for the same reason `prize` has one: "no
   * price and no unlock" already means FREE, which is Ivory.
   */
  pass?: true;
  /**
   * Bought with real money, and available no other way — the Supporter
   * die in the Starter pack (src/game/products.ts). Owned through the
   * purchase record (purchases.ts `hasEntitlement`), which Apple restores
   * on a new phone, rather than the coin wallet, which RESET clears. Its
   * own flag for the reason `prize` has one: "no price and no unlock"
   * means FREE.
   */
  paid?: true;
  /**
   * Something the skin does beyond its paint, drawn by the scene rather
   * than the shell texture: 'fire' and 'ice' — see src/dice/dieEffect.ts.
   * Looks only: an effect never reaches the physics or the settle rule.
   * 'sun' and 'moon' (season 2, 21 Oct 2026) are in diceSun.ts and
   * diceMoon.ts; 'ocean' (4 Nov 2026) in diceOcean.ts.
   */
  effect?: 'fire' | 'ice' | 'neon' | 'sun' | 'moon' | 'ocean' | 'gingerbread' | 'snowglobe' | 'thunder' | 'butterfly' | 'bamboo' | 'raindrop' | 'lotus' | 'knight' | 'dragon' | 'kite' | 'circus' | 'carousel' | 'penguin' | 'icecream' | 'fireworks' | 'rocket' | 'coral' | 'jellyfish' | 'clockwork' | 'chalk' | 'scarecrow' | 'ghost' | 'nugget' | 'sheriff' | 'knit' | 'snowman';
  /**
   * Taken off the shelf and off the ladder: nobody can get it any more,
   * and only family tester (admin) mode shows it. Marc, 4 Nov 2026, on
   * the Baseball dice after four redesigns on a design board: "none of
   * them look good, just remove it from being able to be obtained and
   * make it only appear in your inventory with admin mode" — then "do
   * the same with the soccer ball, basketball, bowling ball, volleyball,
   * and football dice". Its own
   * flag for the reason `prize` has one: "no price and no unlock" means
   * FREE. Whoever had bought it gets its old coin price back
   * (refundRetiredDice in loadout.ts) and loses the die, which is what
   * "only with admin mode" means read literally.
   */
  retired?: true;
  /**
   * A HOLIDAY ITEM (src/game/holidays.ts, docs/holiday-items.md): sold
   * for its coin `price` on the Shop's limited time shelf while this
   * holiday's window is open, every year, and at no other time. Never in
   * a Mystery Box or Today's Six. It needs a `price` as well, and none
   * of the other route flags.
   */
  event?: HolidayId;
  /**
   * The day this holiday item shipped (YYYY-MM-DD), when that is later
   * than its holiday's own `since` in holidays.ts. It is hidden until
   * the first window on or after it.
   */
  eventSince?: string;
}

export const DICE_SKINS: DiceSkin[] = [
  // Earned on the trophy ladder.
  // Ivory was a flat #ffffff 'plain' until 31 Aug 2026 — not ivory, just
  // blank white, and as the default it set the quality bar at nothing.
  // Warm cream now, with the material painted in: faint parallel grain
  // and a soft sheen, kept quiet so the face stickers still dominate.
  // Whiter since 18 Oct 2026 (David: "make the ivory dice more white"):
  // #f3ead9 read as cream on the phone. Still a hair warm, so it is ivory
  // and not the flat #ffffff it started as.
  { id: 'ivory', name: 'Ivory', body: '#fbf8f2', pattern: 'ivory', ink: '#ffffff', unlock: 'ivory-dice' },
  {
    id: 'gold',
    name: 'Gold',
    body: '#ffd76a',
    /*
      ONE POLISHED SURFACE, FOUR COLOURS.

      David, 11 Sep 2026: "make the ruby, copper, silver, and gold all
      have the exact same skin and texture just different colours. Make
      sure they're all shiny." So gold, silver, copper and ruby all use
      `sheen` and differ ONLY in these two colours. Three separate
      painters — `brushed`, `ruby` and `copper` — were deleted rather
      than left unused; a painter nobody calls is a second version of
      the look waiting to drift.

      `body` is the material and `ink` is the colour the HOTSPOT
      reaches. The ink is near-white on purpose: a glint on a polished
      surface is the light SOURCE, not the material, so it is white with
      the faintest tint of the metal in it. #fff8dc left gold's
      brightest point visibly cream, which is what a satin finish does.
    */
    pattern: 'sheen',
    ink: '#fffdf2',
    unlock: 'golden-dice',
  },
  /*
    The three ladder prizes were `plain` — one flat fill, no shell
    material — which made a die a family had to EARN look blanker than
    the Ivory they start with. `satin` is ivory's sheen on its own: a
    broad sweep of light, no grain, no mottle, so the face stickers
    still dominate and the flat-ladder / patterned-store split holds.
  */
  {
    id: 'mint',
    name: 'Mint',
    body: '#a8f0d8',
    pattern: 'satin',
    ink: '#e6fdf4',
    unlock: 'mint-dice',
  },
  {
    id: 'bubblegum',
    name: 'Bubblegum',
    body: '#ff9ecb',
    pattern: 'satin',
    ink: '#ffd2e8',
    unlock: 'bubblegum-dice',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    body: '#262b40',
    pattern: 'satin',
    // A LIFTED navy, not a white: Midnight has to stay night-dark, so
    // its sweep is moonlight on navy rather than a grey wash.
    ink: '#556398',
    unlock: 'midnight-dice',
  },

  // Bought with coins. Patterned, so they read as a different kind of
  // prize from the ladder's flat colours.
  //
  // EVERY COIN PRICE WAS RAISED on 14 Dec 2026, when the Shop's shelves
  // became Mystery Boxes and Today's Six (David: "the prices should all
  // be raised a decent bit"). By how rare the die is (rarity.ts): Common
  // +40%, Rare +45%, Epic +50%, Legendary +60%, rounded to a tidy
  // number, 250-1,400 before and 350-2,250 now. RETIRED_DICE_REFUNDS
  // below is what was PAID, so it did not move. docs/mystery-boxes.md
  // has the whole table.
  {
    id: 'zebra',
    name: 'Zebra',
    body: '#f4f2ef',
    pattern: 'stripes',
    ink: '#3b3b46',
    price: 350,
  },
  {
    id: 'bubbles',
    name: 'Bubbles',
    body: '#cfe9ff',
    pattern: 'bubbles',
    // Near-white so the rims and glints read as light on glass.
    ink: '#f4fbff',
    price: 375,
  },
  {
    id: 'starry',
    name: 'Starry',
    body: '#2b2f52',
    pattern: 'stars',
    // White, not the palette's yellow: stars in that exact yellow competed
    // with the yellow face sticker they sit beside.
    ink: '#ffffff',
    price: 600,
  },
  {
    id: 'timber',
    name: 'Timber',
    body: '#c49a68',
    // Growth rings rather than the old wavy bands, which were the same
    // painter marble would have used and read as neither.
    pattern: 'wood',
    ink: '#7d5228',
    price: 500,
  },
  {
    id: 'frost',
    name: 'Frost',
    body: '#e8f6ff',
    pattern: 'frost',
    ink: '#9fd3f0',
    price: 425,
  },
  {
    id: 'marble',
    name: 'Marble',
    body: '#f2efe8',
    pattern: 'marble',
    // Grey-blue veining. Warm veins on warm stone disappeared at the size
    // a die is actually seen, and #7f8792 was still a step too pale to
    // survive a Store thumbnail.
    ink: '#6b7480',
    price: 725,
  },
  {
    id: 'granite',
    name: 'Granite',
    body: '#9aa0a6',
    pattern: 'granite',
    // Pale quartz. The dark flecks come from the shading side of the mask
    // rather than from a second colour.
    ink: '#eef1f4',
    price: 975,
  },
  {
    id: 'silver',
    name: 'Silver',
    body: '#c3cad1',
    // Brushed, not polished like gold. Sharing gold's pattern would make
    // the two one picture in two tints.
    // The same painter as gold — see the note there. Silver is the
    // coolest of the four, so its glint is pure white.
    pattern: 'sheen',
    ink: '#ffffff',
    price: 1350,
  },

  /*
   * ── The 26 Aug 2026 batch ────────────────────────────────────────
   *
   * David asked for "about 40 new dice skins with some examples being
   * chicken and waffles or different animals or different sports balls".
   * All forty are here: six flat colours continuing the trophy ladder,
   * and thirty-four patterned sets for the Store — animals, sports
   * balls, food (his chicken and waffles included) and a drawer of
   * fabrics and oddities.
   *
   * Every body colour was solved against the six face colours before it
   * was chosen (the ΔLab > 28 rule the suite enforces): the tiger is
   * burnt umber rather than orange and the tennis ball olive rather
   * than optic yellow because the real colours would swallow the orange
   * and yellow faces. The bee is near-black with yellow bands for the
   * same reason the other way round.
   */

  // The trophy ladder's six new rungs, flat colours as ever.
  /*
    Ruby was #8e2f4a, which is nearly black once the polished shadow is
    taken off it — there was nowhere for a highlight to go. Lifted so the
    stone has a lit side as well as a dark one.

    NOT as far as it wanted to go. The first lift was #c0304f, and the
    suite refused it at ΔLab 19 from the RED face colour: the shell
    surrounds the six face stickers, and a shell that close to one of
    them hides that face. The six colours are the whole game signal, and
    no dice skin is allowed to eat one. So it leans magenta instead of
    brighter — which is also what separates a garnet from a fire engine.
  */
  { id: 'ruby', name: 'Ruby', body: '#b02a5c', pattern: 'sheen', ink: '#ffdfe6', unlock: 'ruby-dice' },
  // The sea flows on the shell and a die splashes when it lands, since
  // 4 Nov 2026 (Marc: "do option c with the flowing water and splash").
  { id: 'ocean', name: 'Ocean', body: '#1f6e8a', pattern: 'ocean', unlock: 'ocean-dice', effect: 'ocean' },
  // Lavender mixes its own paint too (green stems, purple bud spikes),
  // so like blossom it carries no ink.
  { id: 'lavender', name: 'Lavender', body: '#b9a8e8', pattern: 'lavender', unlock: 'lavender-dice' },
  { id: 'slate', name: 'Slate', body: '#5c6470', pattern: 'slate', unlock: 'slate-dice' },
  // Blossom mixes its own paint (white petals, gold hearts), so like
  // the other colour-painted skins it carries no ink.
  { id: 'blossom', name: 'Blossom', body: '#f5d7e3', pattern: 'blossom', unlock: 'blossom-dice' },
  // Lifted from #b56a3d for the same reason as ruby: polished copper is
  // a bright warm metal, and the old one was the colour of a dull penny.
  { id: 'copper', name: 'Copper', body: '#cf7a41', pattern: 'sheen', ink: '#ffe6d2', unlock: 'copper-dice' },

  // Five more for the shelf, 14 Dec 2026 (David: "Make another 10 dice and
  // 4 arenas for the shop"). Painted dice with no effect, each a painter
  // in its own file (src/dice/paintLadybug.ts and its neighbors), each
  // one thing wrapped round the whole die, with its own shelf card
  // (CARD_SAMPLERS in patterns.ts). The Ladybug (repainted 15 Dec 2026 as
  // ladybugs on a leaf) is an olive leaf green 33 from the Green face,
  // and the Cactus a dusty green 40 from it; a shell needs 28. tests/shopDiceA.test.ts. Built at 345 to
  // 990 coins and raised with every coin price the same day; the price
  // is what decides the rarity (rarity.ts). The Cactus came down from
  // 1,225 to 1,200 that night (and the Leopard to 1,175, the Sprinkles to
  // 1,225) so that 1,275 could be a battlefield's: no two prices match.
  { id: 'ladybug', name: 'Ladybug', body: '#6c9c2a', pattern: 'ladybug', price: 800 },
  { id: 'dalmatian', name: 'Dalmatian', body: '#f6f4ee', pattern: 'dalmatian', price: 550 },
  { id: 'panda', name: 'Panda', body: '#f1efe6', pattern: 'panda', price: 1425 },
  { id: 'cactus', name: 'Cactus', body: '#3e7d46', pattern: 'cactus', price: 1200 },
  { id: 'checkered', name: 'Checkered Flag', body: '#f4f5f7', pattern: 'checkered', price: 650 },

  // Animals.
  { id: 'paws', name: 'Paw Prints', body: '#b98a5e', pattern: 'paws', ink: '#4a2f16', price: 400 },
  { id: 'cow', name: 'Cow', body: '#f7f4ee', pattern: 'patches', ink: '#2e2a26', price: 450 },
  // Amber bands, not true yellow: #f5c518 sat ΔLab 15.9 from the
  // yellow FACE, and pattern ink obeys the same rule shells do.
  { id: 'bee', name: 'Bumblebee', body: '#2a2418', pattern: 'bands', ink: '#c98a2e', price: 525 },
  { id: 'turtle', name: 'Turtle', body: '#7aa85c', pattern: 'shell', ink: '#3d5c2a', price: 625 },
  { id: 'fish', name: 'Fish', body: '#7fb8d9', pattern: 'fish', price: 775 },
  { id: 'snake', name: 'Snake', body: '#8fae4a', pattern: 'diamonds', ink: '#3d4a1a', price: 1025 },
  { id: 'leopard', name: 'Leopard', body: '#d9a55c', pattern: 'rosettes', ink: '#4a3018', price: 1175 },
  { id: 'tiger', name: 'Tiger', body: '#a85a1a', pattern: 'tigerStripes', ink: '#1d1a2e', price: 1375 },
  { id: 'giraffe', name: 'Giraffe', body: '#e8c078', pattern: 'giraffe', ink: '#a5651e', price: 1475 },
  { id: 'peacock', name: 'Peacock', body: '#1f7a8a', pattern: 'peacock', ink: '#0a3d4a', price: 1700 },

  // Sports balls.
  { id: 'golf', name: 'Golf Ball', body: '#f2f7f2', pattern: 'dimples', ink: '#ffffff', price: 475 },
  // Retired 5 Nov 2026 (Marc: "Take tennis ball out the same way you did
  // with the other balls"); what it cost is in RETIRED_DICE_REFUNDS.
  { id: 'tennis', name: 'Tennis Ball', body: '#a8b83d', pattern: 'tennis', ink: '#f2f7f2', retired: true },
  // Wine-dark stitches: true stitch red sat ΔLab 10.6 from the red face.
  // The six ball dice were retired on 4 Nov 2026 (see `retired` above):
  // Baseball first, then Marc: "do the same with the soccer ball,
  // basketball, bowling ball, volleyball, and football dice". What each
  // used to cost is in RETIRED_DICE_REFUNDS.
  { id: 'baseball', name: 'Baseball', body: '#f5f2ea', pattern: 'baseball', ink: '#7a2a3d', retired: true },
  { id: 'soccer', name: 'Soccer Ball', body: '#f7f7f7', pattern: 'soccer', ink: '#1d1a2e', retired: true },
  { id: 'basketball', name: 'Basketball', body: '#a34e26', pattern: 'basketball', ink: '#1d1a2e', retired: true },
  { id: 'football', name: 'Football', body: '#8a4a2a', pattern: 'laces', ink: '#ffffff', retired: true },
  { id: 'bowling', name: 'Bowling Ball', body: '#2e2a3d', pattern: 'bowling', ink: '#f0ede6', retired: true },
  // ink unused: a colour painter mixes its own paint. Same below.
  { id: 'volleyball', name: 'Volleyball', body: '#f0ede6', pattern: 'volleyball', ink: '#2a4a8a', retired: true },

  // Food.
  { id: 'cookie', name: 'Cookie', body: '#d9a55c', pattern: 'cookie', ink: '#4a2f1a', price: 575 },
  // Cherry-dark stripes — the same face rule that recoloured the
  // baseball stitches. On white they still read as candy at a glance.
  { id: 'candycane', name: 'Candy Cane', body: '#ffffff', pattern: 'candyStripes', ink: '#8e2438', price: 700 },
  { id: 'lemon', name: 'Lemon Slice', body: '#f5e69a', pattern: 'citrus', ink: '#c98a2e', price: 850 },
  { id: 'chocolate', name: 'Chocolate', body: '#6e4226', pattern: 'chocolate', ink: '#a5764a', price: 900 },
  { id: 'strawberry', name: 'Strawberry', body: '#e87a8a', pattern: 'strawberry', ink: '#f7e6a0', price: 1100 },
  { id: 'honeycomb', name: 'Honeycomb', body: '#c2882e', pattern: 'honeycomb', ink: '#6e4a16', price: 1300 },
  // The one David named. The waffle carries its own chicken.
  { id: 'waffles', name: 'Chicken & Waffles', body: '#e8b45c', pattern: 'waffle', ink: '#8a5a1e', price: 1750 },
  { id: 'watermelon', name: 'Watermelon', body: '#2a6a34', pattern: 'watermelon', ink: '#bfdf96', price: 1850 },
  { id: 'pizza', name: 'Pizza', body: '#e8c078', pattern: 'pizza', ink: '#7a2a3d', price: 2100 },
  { id: 'donut', name: 'Donut', body: '#e8a8b8', pattern: 'donut', ink: '#d9a55c', price: 2200 },
  // Three more for the shelf (David, 14 Dec 2026: "Make another 10 dice and 4
  // arenas for the shop"), each painted in its own file. Sprinkles is the top of
  // a cupcake: ropes of aqua buttercream and big sprinkles, not the Donut's pink
  // glaze. Popcorn is a cherry-striped box heaped at its open end; its stripes are a
  // dark cherry, 28 from the Red face. Sushi is rice in a belt of seaweed, with
  // salmon over one end and roe over the other. No ink: each mixes its own paint.
  { id: 'popcorn', name: 'Popcorn', body: '#f6e7b4', pattern: 'popcorn', price: 1075 },
  { id: 'sprinkles', name: 'Sprinkles', body: '#58c4bd', pattern: 'sprinkles', price: 1225 },
  { id: 'sushi', name: 'Sushi', body: '#f6f2e8', pattern: 'sushi', price: 1600 },

  // Fabrics and oddities.
  { id: 'denim', name: 'Denim', body: '#3d5a80', pattern: 'denim', ink: '#a8c0d9', price: 950 },
  { id: 'camo', name: 'Camo', body: '#4a5c3d', pattern: 'camo', ink: '#2e3d26', price: 1150 },
  { id: 'tartan', name: 'Tartan', body: '#742533', pattern: 'tartan', ink: '#1d2438', price: 1650 },
  // Teal traces, not mint: mint sat ΔLab 15 from the green face.
  { id: 'circuit', name: 'Circuit Board', body: '#143a2a', pattern: 'circuit', ink: '#57d0c9', price: 1800 },
  { id: 'rainbow', name: 'Rainbow', body: '#f2f7fc', pattern: 'rainbow', ink: '#2a4a8a', price: 1900 },
  { id: 'galaxy', name: 'Galaxy', body: '#1d1440', pattern: 'galaxy', ink: '#8a3d8f', price: 2250 },
  // Two more for the shelf (David, 14 Dec 2026), each painted in its own file.
  // Patchwork is a quilt of stuffed squares pulled over the die, every fabric an
  // off-shade; Treasure Map is old parchment with a dotted trail right around it.
  { id: 'patchwork', name: 'Patchwork', body: '#4a72b8', pattern: 'patchwork', price: 675 },
  { id: 'treasuremap', name: 'Treasure Map', body: '#ecd8a4', pattern: 'treasuremap', price: 2050 },

  /*
    FIRE — the first die that does something rather than just looking
    like something.

    David, 29 Sep 2026, after a preview page: "make a pair of dice that
    are on fire ... and if it lands in the water, then it shows the fire
    going out and you know smoke coming up." Then: "do an over the air
    update to add the flaming dice so we could see it in the real game
    and then the boys could decide how much they want to charge for it."

    NOT SOLD. It was on the Store shelf for a day at a placeholder
    price while the boys voted on one; then David made it a season pass
    reward instead (30 Sep 2026), which is the only way to get it now.

    The shell is charred wood with embers glowing in the cracks, so a
    die that has been put out still looks like something that burned.
    The charcoal is what keeps it clear of all six face colours; the
    glow is kept thin, and away from the middle of each face where the
    sticker sits.
  */
  {
    id: 'fire',
    name: 'Fire',
    // The deep ember red the flames burn over (42 ΔLab from the red face).
    body: '#5a1407',
    pattern: 'embers',
    // On sale for a day at a placeholder 1500, then moved to the season
    // pass (level 20) on 30 Sep 2026. Anybody who bought it keeps it.
    pass: true,
    effect: 'fire',
  },
  /*
    ICE — the Fire dice's opposite number.

    David, 30 Sep 2026: "can we do the same concept with ice like dice
    made of ice and when it touches the ground, it freezes the ground
    around it a little bit and maybe freezes the pond and you see it like
    half sticking out of the pond frozen."

    Clear pale ice with cracks and trapped bubbles, cold mist off it,
    frost where it lands, and on Hard a moat that freezes over with the
    die caught in it. Looks only: the die still sinks and is fished out
    on the usual clock, so the ice never makes the moat safe.

    Season pass only, like Fire — see seasonPass.ts.

    Not to be confused with Frost (300 coins), which is snowflakes
    PAINTED on a white shell. This one is the die made of ice.
  */
  {
    id: 'ice',
    name: 'Ice',
    body: '#b4dcee',
    pattern: 'ice',
    // Season pass, level 6. Was on sale for a day at a placeholder 1550.
    pass: true,
    effect: 'ice',
  },

  /*
    SUN AND MOON — season 2 of the pass, 21 Oct 2026.

    David, on the pass rotating monthly: "Make 2 new dice and 2 new
    arenas every month normally going on with a theme like how this one
    is fire and ice." Season 1 is Fire & Ice; these two are Sun & Moon,
    and like Fire and Ice they are won on the pass and available no
    other way (seasonPass.ts puts them on season 2's rows).

    THE SUN DICE: a white-hot sun on one corner with gold rays running
    right round the die over burnt amber (patterns.ts `sunburst`), motes
    of light rising off it as it rolls, and a sunburst of light where it
    lands (diceSun.ts). Burnt amber, not orange: the Orange and Yellow
    faces are exactly a sun's colours, and the shell has to stay clear of both
    — 29 ΔLab from Red is the nearest the shell comes to any face.
  */
  {
    id: 'sun',
    name: 'Sun',
    body: '#ad4a0e',
    pattern: 'sunburst',
    pass: true,
    effect: 'sun',
  },
  /*
    THE MOON DICE: a silver crescent on one corner over an indigo night
    full of stars, with one big star on the far corner (patterns.ts
    `moonlit`); a soft halo of moonlight round it as it rolls, stardust
    trailing behind, and a ripple of moonlight where it comes to rest
    (diceMoon.ts). Darker than the Blue face by a long way, as Midnight
    and Starry are.
  */
  {
    id: 'moon',
    name: 'Moon',
    body: '#1c2252',
    pattern: 'moonlit',
    pass: true,
    effect: 'moon',
  },

  /*
    SUGAR & SNOW — season 1 of the pass, October to December 2026 (built 8 Nov, swapped in the same day).
    Specified in docs/seasons-3-to-8.md.

    THE GINGERBREAD DICE: a baked-brown biscuit iced in one go — white
    royal-icing zig-zags and swirls that run unbroken over every edge,
    a piped ring round each colour sticker, and sugar sprinkles between
    (patterns.ts `gingerbread`); crumbs falling off it as it rolls, and
    a puff of icing sugar where it lands (diceGingerbread.ts). The brown
    sits well below Orange in lightness and away from Red in hue.
  */
  {
    id: 'gingerbread',
    name: 'Gingerbread',
    body: '#a8662f',
    pattern: 'gingerbread',
    pass: true,
    effect: 'gingerbread',
  },
  /*
    THE SNOW GLOBE DICE (9 Nov 2026): David's pick for the free row at
    level 20, in place of the deleted Bauble. A glass globe with a
    winter village inside: cottages and fir trees in the corners of
    every face, snow in the edges, a brass stand round each colour
    (patterns.ts `snowglobe`); snow swirls round the glass as it rolls
    and settles when it lands (diceSnowGlobe.ts). Far paler than Blue.
  */
  {
    id: 'snowglobe',
    name: 'Snow Globe',
    body: '#cfe6f6',
    pattern: 'snowglobe',
    pass: true,
    effect: 'snowglobe',
  },
  /*
    THE THUNDER DICE (built 11 Dec 2026): the level 12 Gold die of the
    season "Rumble & Rain" in David's plan (docs/seasons-3-to-8.md). A
    storm: cloud in two greys heaped on the corners and banked along
    the edges, forks of lightning through the dark between them
    (paintThunder.ts). The forks crackle on the shell while it rolls
    and flash once where it lands (thunderGlow.ts), and a grey cloud
    puffs out round its foot (diceThunder.ts).

    Dark storm-cloud slate, 77 ΔLab from the nearest face (Purple). The
    lightning is white-blue, never yellow.
  */
  {
    id: 'thunder',
    name: 'Thunder',
    body: '#2e3448',
    pattern: 'thunder',
    pass: true,
    effect: 'thunder',
  },
  /*
    THE BUTTERFLY DICE (built 11 Dec 2026): the free-row die at level 20
    of the season "Wind & Wings" in David's plan (docs/seasons-3-to-8.md).
    Eight butterflies resting on a dusky wing, one on every corner, four
    rose and four aqua, each with its wings spread over the two edges
    that meet there (paintButterfly.ts, butterflyWing.ts). Wing dust
    comes off it as it rolls, and where it lands two butterflies lift
    off, flutter up and away, and fade (diceButterfly.ts).

    Dusky plum, 69 ΔLab from the nearest face (Purple, which is far
    paler). The butterflies are rose and aqua, the two hues no face has.
  */
  {
    id: 'butterfly',
    name: 'Butterfly',
    body: '#3a2a4a',
    pattern: 'butterfly',
    pass: true,
    effect: 'butterfly',
  },

  /*
    BAMBOO. The level 12 Gold die of the season "Bamboo & Blossom"
    (docs/seasons-3-to-8.md, built 11 Dec 2026). A die bound round with
    bamboo canes: each is a hoop round the whole die, with its joints,
    and slim leaves lie across them (paintBamboo.ts, bambooLeaf.ts).
    A few leaves spin off behind it as it rolls, and where it comes to
    rest a ring of leaves settles round it (diceBamboo.ts).

    Green-gold, as the plan gave it: a dull olive between the Green
    face and the Yellow one and vivid as neither, 44 ΔLab from Green,
    its nearest. Every colour sits in a dark ring, so no cane is
    mistaken for a face.
  */
  {
    id: 'bamboo',
    name: 'Bamboo',
    body: '#8a9a4a',
    pattern: 'bamboo',
    pass: true,
    effect: 'bamboo',
  },
  /*
    THE RAINDROP DICE (built 11 Dec 2026): the free-row die at level 20
    of the season "Rumble & Rain" in David's plan (docs/seasons-3-to-8.md).
    Rain on a window: a pane of rain-grey blue glass with beads of water
    on it, a big one on every corner and middling and small ones between,
    and thin trickles that run from some of them over an edge to a smaller
    bead (paintRaindrop.ts). A fine spray of drops flicks off it as it
    rolls, and where it lands a ring of ripples spreads out on the floor
    and two drops hop up (diceRaindrop.ts).

    Rain-grey blue as the plan gave it, 73 ΔLab from the nearest face
    (Purple, which is far paler and far more vivid). The water is a deeper
    blue with a white glint, never one of the face colours.
  */
  {
    id: 'raindrop',
    name: 'Raindrop',
    body: '#5f8fa8',
    pattern: 'raindrop',
    pass: true,
    effect: 'raindrop',
  },
  /*
    THE LOTUS DICE (built 11 Dec 2026): the free-row die at level 20 of
    the season "Bamboo & Blossom" in David's plan (docs/seasons-3-to-8.md).
    A lotus round every colour: a ring of gold stamens, then eight pale
    petals in two layers, the edge petals reaching over the edge onto the
    next side so the flowers are laced into one design, the three sides
    round one corner wide open and the three round the other closing, and
    a few drops of dew (paintLotus.ts, lotusPetal.ts). A few petals drift
    off it as it rolls, and where it lands a lotus blooms open on the floor
    beside it, lies there and fades (diceLotus.ts).

    The palest petal pink, 76 ΔLab from the nearest face (Purple). The
    roses are lighter and pinker than Red and the gold is neither Yellow
    nor Orange; a deep rose ring circles every colour.
  */
  {
    id: 'lotus',
    name: 'Lotus',
    body: '#f4e0e4',
    pattern: 'lotus',
    pass: true,
    effect: 'lotus',
  },
  /*
    THE DRAGON DICE (built 13 Dec 2026): the free-row die at level 20 of
    the season "Shield & Scale" in David's plan (docs/seasons-3-to-8.md).
    A dragon's hide: big overlapping scales laid like roof tiles in rows
    that run round the die as one belt and close over its top and bottom,
    every scale somewhere between emerald and teal (paintDragon.ts). The
    colour of the scales shifts as the die turns, and where it lands one
    shimmer ripples over them from corner to corner (dragonGlow.ts). Two
    thin wisps of smoke trail behind it while it rolls, and a smoke ring
    puffs out round its foot where it lands (diceDragon.ts). Smoke, never
    fire: the dragon is a friendly, sleepy one, and the Fire dice burn.

    Deep emerald, 68 ΔLab from the nearest face (Green): far darker than
    the Green sticker, which sits in a nearly black rim besides.
  */
  {
    id: 'dragon',
    name: 'Dragon',
    body: '#1f4a3a',
    pattern: 'dragon',
    pass: true,
    effect: 'dragon',
  },
  /*
    THE KNIGHT DICE (built 13 Dec 2026): the Gold-row die at level 12 of
    the season "Shield & Scale" in David's plan (docs/seasons-3-to-8.md).
    A suit of armor: polished steel plates laid one over the next from
    two corners of the die down to its waist, riveted, with a belt of
    antique gold round the waist that carries a golden fleur-de-lis on
    every side (paintKnight.ts). The steel catches the light in flashes
    while it rolls, and where it lands the belt shines once round its
    whole length (knightGlow.ts) and a small spark of gold jumps from
    its foot (diceKnight.ts).

    Brushed steel grey, 72 ΔLab from the nearest face (Purple). The gold
    is a dark antique gold, 44 from Orange and further from Yellow.
  */
  {
    id: 'knight',
    name: 'Knight',
    body: '#7d8794',
    pattern: 'knight',
    pass: true,
    effect: 'knight',
  },
  /*
    THE KITE DICE (built 13 Dec 2026): the Gold die at level 12 of the
    season "Wind & Wings" in David's plan (docs/seasons-3-to-8.md).
    A breezy blue sky with white clouds, and two diamond kites flying
    whole on every side, in teal, coral and kite-paper white, each with
    a ribbon tail and two bows going round the color beside it
    (paintKite.ts). Three ribbon tails stream out behind it as it
    rolls, and where it lands a gust ruffles the floor and the ribbons
    settle with a flick (diceKite.ts).

    The plan's shell was kite-paper white (#f2eee4) with pastel panels.
    Built that way it read as a pale patchwork at the size of a die on
    a phone, so the review of 13 Dec 2026 put the kites in a sky. Sky
    blue, 67 ΔLab from the nearest face (Purple) and far paler than the
    Blue face. Coral is 33 from Red, the closest any color comes.
  */
  {
    id: 'kite',
    name: 'Kite',
    body: '#74b4e2',
    pattern: 'kite',
    pass: true,
    effect: 'kite',
  },
  /*
    THE BIG TOP DICE (built 13 Dec 2026): the Gold die at level 12 of
    the season "Big Top & Boardwalk" in David's plan
    (docs/seasons-3-to-8.md). A circus tent: broad stripes of deep
    raspberry and tent cream fan out from a gold knob on one corner,
    sweep round the die and gather at a second knob on the opposite
    corner, with big gold stars on the raspberry and a scalloped gold
    valance round every color (paintCircus.ts). A trail of paper
    confetti follows it as it rolls, and where it lands the confetti
    pops (diceCircus.ts).

    Tent cream, 71 ΔLab from the nearest face (Green). The plan asked
    for navy stripes rather than red, since red and cream would read as
    the Red face and as Candy Cane; built in navy it read as stars and
    stripes, not a tent, so the review of 13 Dec 2026 made them a
    fairground raspberry, 44 from Red and 53 from Purple. The gold is
    antique, 39 from Yellow.
  */
  {
    id: 'circus',
    name: 'Big Top',
    body: '#f4ece0',
    pattern: 'circus',
    pass: true,
    effect: 'circus',
  },
  /*
    THE CAROUSEL DICE (built 13 Dec 2026): the Free die at level 20 of
    the season "Big Top & Boardwalk" in David's plan
    (docs/seasons-3-to-8.md). A carousel seen from over its canopy:
    mulberry cloth in gores, a ring of sixteen light bulbs round every
    color, a white horse's head with a gold mane in each corner of
    every side, all facing the same way round, and a painted mirror
    panel folded over the middle of every edge (paintCarousel.ts). The
    bulbs chase round the ring while it rolls and all light at once
    where it lands (carouselGlow.ts), and it leaves a string of lights
    in the air behind it and a ring of them where it lands
    (diceCarousel.ts).

    Painted mulberry, the plan's color: 63 ΔLab from the nearest face
    (Purple, which is far paler). The gold is antique, 39 from Yellow,
    and a lit bulb is warm white, never the Yellow of a face.
  */
  {
    id: 'carousel',
    name: 'Carousel',
    body: '#5a3a5a',
    pattern: 'carousel',
    pass: true,
    effect: 'carousel',
  },
  /*
    THE CORAL DICE (built 24 Dec 2026): the Gold die at level 12 of the
    season "Reef & Deep", August 2027. Warm sand with pink brain coral
    wandering over every edge and sea-green polyps in the clear patches
    (paintCoral.ts). Bubbles stream off it as it rolls, and it kicks up
    a puff of sand and a ring of rising bubbles where it lands
    (diceCoral.ts). Sandy shell 65 ΔLab or more from the nearest face
    (Green); every painted colour is over 12 from all six.
  */
  {
    id: 'coral',
    name: 'Coral',
    body: '#f2dcc8',
    pattern: 'coral',
    pass: true,
    effect: 'coral',
  },
  /*
    THE JELLYFISH DICE (built 24 Dec 2026): the Free die at level 20 of
    the season "Reef & Deep", August 2027. Deep blue water with soft
    shafts of light and plankton, and glowing moon jellies with four
    trailing arms (paintJellyfish.ts). Motes of light drift off it as it
    rolls, and a pulse of light spreads where it lands (diceJellyfish.ts).
    Deep-water shell 80 ΔLab or more from the nearest face (Purple).
  */
  {
    id: 'jellyfish',
    name: 'Jellyfish',
    body: '#12263d',
    pattern: 'jellyfish',
    pass: true,
    effect: 'jellyfish',
  },
  /*
    THE CLOCKWORK DICE (built 24 Dec 2026): the Gold die at level 12 of
    the season "Tick & Doodle", September 2027. A plate of dark brass
    with toothed brass and steel cogs on it (paintClockwork.ts). Brass
    sparks flick off it as it rolls and a ring ticks out where it lands
    (diceClockwork.ts).
  */
  {
    id: 'clockwork',
    name: 'Clockwork',
    body: '#6b5232',
    pattern: 'clockwork',
    pass: true,
    effect: 'clockwork',
  },
  /*
    THE CHALK DICE (built 24 Dec 2026): the Free die at level 20 of the
    season "Tick & Doodle", September 2027. A green blackboard with a
    sun, a house and a flower drawn in chalk (paintChalk.ts). Puffs of
    chalk dust drift off it as it rolls and a ring of dust is thrown
    out where it lands (diceChalk.ts).
  */
  {
    id: 'chalk',
    name: 'Chalk',
    body: '#2f4a3c',
    pattern: 'chalk',
    pass: true,
    effect: 'chalk',
  },
  /*
    THE SCARECROW DICE (built 24 Dec 2026): the Gold die at level 12 of
    the season "Harvest & Haunt", October 2027. Burlap sacking with
    patches sewn on in brown, teal and berry (paintScarecrow.ts). Wisps
    of straw drift off it as it rolls and a ring of straw dust is
    thrown out where it lands (diceScarecrow.ts).
  */
  {
    id: 'scarecrow',
    name: 'Scarecrow',
    body: '#c4a064',
    pattern: 'scarecrow',
    pass: true,
    effect: 'scarecrow',
  },
  /*
    THE GHOST DICE (built 24 Dec 2026): the Free die at level 20 of the
    season "Harvest & Haunt", October 2027. A night sky of blue-purple
    with small smiling white ghosts glowing on it (paintGhost.ts).
    Wisps of light drift off it as it rolls and a soft glow spreads
    where it lands (diceGhost.ts).
  */
  {
    id: 'ghost',
    name: 'Ghost',
    body: '#2b2d4e',
    pattern: 'ghost',
    pass: true,
    effect: 'ghost',
  },
  /*
    THE NUGGET DICE (built 24 Dec 2026): the Gold die at level 12 of
    the season "Frontier & Fortune", November 2027. Dark rock cracked
    and veined with gold, with lumpy gold nuggets on it
    (paintNugget.ts). Glints of gold flick off it as it rolls and a ring
    of mine dust is thrown out where it lands (diceNugget.ts).
  */
  {
    id: 'nugget',
    name: 'Nugget',
    body: '#4a3a2c',
    pattern: 'nugget',
    pass: true,
    effect: 'nugget',
  },
  /*
    THE SHERIFF DICE (built 24 Dec 2026): the Free die at level 20 of
    the season "Frontier & Fortune", November 2027. Tan saddle leather
    with silver sheriff stars and horseshoes (paintSheriff.ts). Puffs of
    trail dust drift off it as it rolls and a ring of dust is kicked up
    where it lands (diceSheriff.ts).
  */
  {
    id: 'sheriff',
    name: 'Sheriff',
    body: '#b08050',
    pattern: 'sheriff',
    pass: true,
    effect: 'sheriff',
  },
  /*
    THE KNIT DICE (built 24 Dec 2026): the Gold die at level 12 of the
    season "Fireside & Flurry", December 2027. Cream wool in rows of
    little V stitches with a snowflake, a fir tree and a heart worked in
    navy, sage and mustard (paintKnit.ts). Wisps of fluff float off it
    as it rolls and a ring of fluff puffs out where it lands
    (diceKnit.ts).
  */
  {
    id: 'knit',
    name: 'Knit',
    body: '#e8dcc8',
    pattern: 'knit',
    pass: true,
    effect: 'knit',
  },
  /*
    THE SNOWMAN DICE (built 24 Dec 2026): the Free die at level 20 of
    the season "Fireside & Flurry", December 2027. A deep blue winter
    dusk with falling snow and small snowmen in scarves and hats
    (paintSnowman.ts). Soft snow drifts off it as it rolls and a ring of
    frost is thrown out where it lands (diceSnowman.ts).
  */
  {
    id: 'snowman',
    name: 'Snowman',
    body: '#2a3a6a',
    pattern: 'snowman',
    pass: true,
    effect: 'snowman',
  },
  // Five animals for the shelf, the second shop round (14 Dec 2026). Painted
  // dice, each a painter in its own file (src/dice/paintFlamingo.ts and its
  // neighbors, with shopPaintKitC.ts): the animal in the corners of every
  // side, what it lives among in the others. The Fox is a rust, browner
  // and duller than the Orange face (32 from Red, its nearest), in a dark
  // collar; the Flamingo's pink is 45 from Red. tests/shopDiceC.test.ts.
  // Priced with the whole shelf in one pass that night, each at a price
  // nothing else had (docs/mystery-boxes.md, "Thirty-one more").
  { id: 'flamingo', name: 'Flamingo', body: '#f58aa6', pattern: 'flamingo', price: 875 },
  { id: 'koala', name: 'Koala', body: '#7b818c', pattern: 'koala', price: 1450 },
  { id: 'fox', name: 'Fox', body: '#a8552c', pattern: 'fox', price: 1725 },
  { id: 'owl', name: 'Owl', body: '#1f2a4d', pattern: 'owl', price: 1975 },
  // The Penguin alone does something: a light frost as it rolls and lands (dicePenguin.ts).
  { id: 'penguin', name: 'Penguin', body: '#17181d', pattern: 'penguin', price: 2125, effect: 'penguin' },

  // Five things to eat for the shelf, the second shop round (14 Dec 2026).
  // Painted dice, each a painter in its own file (src/dice/paintPretzel.ts
  // and its neighbors, with shopPaintKitD.ts): the food lies whole and flat
  // in two corners of every side, something that goes with it in the other
  // two. The Avocado's shell is a pale yellow lime, 42 from the Green face;
  // the Taco's is a deep teal because a taco is the color of three faces;
  // the Pancakes are on a cloth so they are not Chicken & Waffles (mint since 16 Dec 2026, blue before).
  // tests/shopDiceD.test.ts.
  // Priced with the whole shelf in one pass that night, each at a price
  // nothing else had (docs/mystery-boxes.md, "Thirty-one more").
  // The Pretzel was repainted on 15 Dec 2026 as "Pretzel Stand": golden pretzels on a blue-and-white diamond
  // cloth, dealt differently to every side. Its shell is the pale cloth, and its blue is far from the Blue face.
  { id: 'pretzel', name: 'Pretzel', body: '#e6eff9', pattern: 'pretzel', price: 825 },
  { id: 'avocado', name: 'Avocado', body: '#cfe38a', pattern: 'avocado', price: 1000 },
  { id: 'taco', name: 'Taco', body: '#12606a', pattern: 'taco', price: 1550 },
  { id: 'pancakes', name: 'Pancakes', body: '#bfe6dc', pattern: 'pancakes', price: 1875 },
  // The Ice Cream alone does something: sprinkles as it rolls and lands (diceIceCream.ts).
  { id: 'icecream', name: 'Ice Cream', body: '#9fd4f2', pattern: 'icecream', price: 2175, effect: 'icecream' },

  // Six HOLIDAY dice (14 Dec 2026). David: "Make some special event or holiday
  // themed dice like new years or valentines day". Each is sold for coins on
  // the Shop's LIMITED TIME shelf while its holiday is on, every year, and at
  // no other time (`event`: src/game/holidays.ts, docs/holiday-items.md).
  // Painted dice, each a painter in its own file (src/dice/paintFireworks.ts
  // and its neighbors, with shopPaintKitF.ts): the holiday's own things lie
  // whole and flat in the corners of every side. The Lucky Clover's shell is
  // far darker and bluer than the Green face (53 from it), the Stars' navy
  // is 60 from Blue, and the Pumpkin's shell is plum, not orange.
  // tests/shopDiceF.test.ts.
  // Priced with the whole shelf in one pass that night, each at a price
  // nothing else had (docs/mystery-boxes.md, "Thirty-one more").
  // The Fireworks alone does something: a burst of sparks where it lands (diceFireworks.ts), and since 15 Dec 2026
  // it is a black night sky whose glowing bursts brighten and fade in turn, a different sky on every side
  // (paintFireworks.ts, fireworksGlow.ts).
  { id: 'fireworks', name: 'Fireworks', body: '#03040c', pattern: 'fireworks', price: 2000, event: 'newyear', effect: 'fireworks' },
  { id: 'sweetheart', name: 'Sweetheart', body: '#f7bccb', pattern: 'sweetheart', price: 1825, event: 'valentine' },
  { id: 'luckyclover', name: 'Lucky Clover', body: '#0c664a', pattern: 'luckyclover', price: 1525, event: 'stpatrick' },
  { id: 'easteregg', name: 'Easter Egg', body: '#bfe6a4', pattern: 'easteregg', price: 1675, event: 'easter' },
  { id: 'stars', name: 'Stars', body: '#16306b', pattern: 'summerstars', price: 1125, event: 'july4' },
  { id: 'pumpkin', name: 'Pumpkin', body: '#3a1f4f', pattern: 'pumpkin', price: 1575, event: 'halloween' },

  // Five toys for the shelf, the second shop round (14 Dec 2026). Painted
  // dice, each a painter in its own file (src/dice/paintRubberDuck.ts and
  // its neighbors, with shopPaintKitE.ts): the toy lies whole and flat in
  // the corners of every side, with a dark line round it. The Rubber Duck's
  // water is a pale aqua 62 from the nearest face and its ducks a warm
  // yellow 27 from the Yellow one, each in a brown line; the Crayon's
  // crayons are the ones that are NOT the six face colors; the Toy Blocks
  // are eight maple blocks with no letters or numbers on them; the Robot
  // has one face to a side, so no corner shows two pairs of eyes.
  // tests/shopDiceE.test.ts.
  // Priced with the whole shelf in one pass that night, each at a price
  // nothing else had (docs/mystery-boxes.md, "Thirty-one more").
  { id: 'rubberduck', name: 'Rubber Duck', body: '#7fd6e0', pattern: 'rubberduck', price: 750 },
  { id: 'crayon', name: 'Crayon', body: '#f7f4ec', pattern: 'crayon', price: 925 },
  { id: 'toyblocks', name: 'Toy Blocks', body: '#e3c08a', pattern: 'toyblocks', price: 1050 },
  { id: 'robot', name: 'Robot', body: '#95a0ad', pattern: 'robot', price: 1925 },
  // The Rocket alone does something: sparks behind it as it rolls and a puff of exhaust where it lands (diceRocket.ts).
  { id: 'rocket', name: 'Rocket', body: '#0e426b', pattern: 'rocket', price: 2225, effect: 'rocket' },

  /*
    WON, NEVER BOUGHT.

    David, 25 Sep 2026, asked tournaments for "unique rewards ... even a
    dice or arena". A die already on the shelf is a discount; this one is
    the only thing in the game that money cannot reach, and The Gauntlet
    — six Hard wins in a row — is the only way it exists on a phone.

    NOT "CHAMPION", which is what it shipped as for an hour. David, the
    same day: "don't name it champion dice." He was right, and the reason
    is sitting four lines up: `sheen` is the polished finish shared by
    Gold, Silver, Copper and Ruby, and every one of those is named for
    what it is MADE of. Champion named the achievement instead, so the
    fifth member of a set of materials was the one that did not say what
    it was. Amethyst is deep violet polished stone, which is exactly what
    this is, and it finishes the set.

    It is the darkest shell in the game, which is what keeps it clear of
    all six face colours: the palette's deepest face is Blue at #043fe0,
    and this sits well away from it in hue as well as lightness.
  */
  {
    id: 'amethyst',
    name: 'Amethyst',
    body: '#3d2a6e',
    pattern: 'sheen',
    ink: '#f4ecff',
    prize: true,
  },
  /*
    THE SUPPORTER DIE. Only in the Starter pack, which David moved onto
    the real-money shelf on 18 Oct 2026. Deep sea teal with a gold
    compass rose on every side, the sticker at its heart (David's pick of
    five, 19 Oct 2026); it replaced a fleet of little paper ships that
    read as smudges at die size. The gold is muted on purpose:
    Starry's note above is why — pattern in the palette's bright yellow
    competed with the yellow face sticker.
  */
  {
    id: 'supporter',
    name: 'Supporter',
    body: '#14555c',
    pattern: 'supporterCompass',
    ink: '#d6b25e',
    paid: true,
  },
  /*
    NEON. The first die sold on its own for real money, $0.99 since
    1 Nov 2026 (the `neon_dice` product; it was $1.99). David, 20 Oct
    2026: "make a new cool dice that is worth one or two dollars", then
    of three designs, "I like the neon." Black glass with glowing pink
    and cyan tubes bent round the die, light chasing round them
    (neonGlow.ts), and it leaves a trail of light as it rolls
    (diceNeon.ts). The near-black shell keeps it clear of all six face
    colours.
  */
  {
    id: 'neon',
    name: 'Neon',
    body: '#0c0a18',
    pattern: 'neon',
    ink: '#ff2fb4',
    paid: true,
    effect: 'neon',
  },
];

/**
 * Skins bought with coins, cheapest first — so the Store reads as a ladder
 * you climb rather than a jumble, and the thing you can almost afford is
 * near the top.
 */
/** What each retired die used to cost: paid back to whoever had bought it. */
export const RETIRED_DICE_REFUNDS: Readonly<Record<string, number>> = {
  baseball: 480,
  soccer: 575,
  basketball: 735,
  football: 860,
  bowling: 990,
  volleyball: 1060,
  // The seventh ball, 5 Nov 2026.
  tennis: 395,
};

export const STORE_SKINS = DICE_SKINS.filter((s) => s.price !== undefined).sort(
  (a, b) => a.price! - b.price!,
);
/**
 * Skins earned by climbing the trophy ladder.
 *
 * Prize skins are excluded explicitly. They also have no price, so
 * "everything without a price" — which this used to be — swept them onto
 * the ladder and made the game promise them at a trophy count that does
 * not exist.
 */
export const LADDER_SKINS = DICE_SKINS.filter(
  (s) => s.price === undefined && !s.prize && !s.pass && !s.paid && !s.retired,
);

/** Skins that can only be bought with real money. */
export const PAID_SKINS = DICE_SKINS.filter((s) => s.paid);

/** Skins that can only be won on the season pass. */
export const PASS_SKINS = DICE_SKINS.filter((s) => s.pass);

/** Skins that can only be won in a tournament. */
export const PRIZE_SKINS = DICE_SKINS.filter((s) => s.prize);

/** Retired: nobody's to get, admin mode only (Marc, 4 Nov 2026). */
export const RETIRED_SKINS = DICE_SKINS.filter((s) => s.retired);

export const DEFAULT_SKIN_ID = 'ivory';

export function skinById(id: string): DiceSkin {
  return DICE_SKINS.find((s) => s.id === id) ?? DICE_SKINS[0];
}
