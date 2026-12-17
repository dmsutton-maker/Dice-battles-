# Mystery Boxes, Today's Six, rarities and the Index

Built 14 Dec 2026, on David's request of that day:

> I have an idea for the shop. I want the dice and arenas to be gotten
> from mystery boxes. Give every item in the game different rarities
> depending on the difficulty level to obtain them or price to buy them,
> and there should obviously be less items per rarity for the higher
> rarities. The mystery boxes should include dice, arenas, and coins and
> trophies of set varying amounts. The higher rarities should be more
> rare in the mystery boxes. There should be multiple mystery boxes with
> more expensive ones having increased odds. When you click confirm to
> buy, it should put you through an animation where it slides through
> items and then lands on the one you got. There should also be 6 random
> dice/arenas available in the shop every day and the prices should all
> be raised a decent bit. The more rare items should obviously appear
> less often.

and, the same day:

> In the inventory tab there should be a sub-tab you can click at the top
> called Index and it shows you every item in the game, and the ones you
> don't own are grayed out.

and, the same day, on seeing the first version:

> Boxes should not give trophies. Box names should be: wood box, silver
> box, and gold box, or something like those. The free chest should say
> jackpot if you get the max payout.

So the boxes are the **Wood Box**, the **Silver Box** and the **Gold
Box**, and they hold dice, a battlefield or coins: no trophies. See
"Trophies taken out" below for where their share of each box went. (In
the code the ids are still `wooden`, `silver`, `golden`; they name
pictures and nobody reads them.)

His three decisions when asked:

1. Boxes are bought with coins and coins are sold for money, so the
   chances are shown: every box has a "What's inside" list, reachable
   before buying.
2. Only the coin items are in boxes and in Today's Six. Trophy items,
   season pass items, Amethyst, Neon, Supporter and Dino Valley stay as
   they are.
3. A box never lands on something already owned. A rarity owned in full
   pays coins instead, and the list says so.

Everything else below is a choice made while building it. Each is one
number or one line in the file named, and can be changed any day with an
over-the-air update.

## Where things are

| What | File |
| --- | --- |
| Rarity of every item, the four colors, the coin item list | `src/game/rarity.ts` |
| The three boxes, their odds, `boxOdds`, `rollBox`, `openBox`, the strip | `src/game/mysteryBox.ts` |
| Today's Six | `src/game/dailySix.ts` |
| The Index's list | `src/game/inventoryRules.ts` (`itemIndex`) |
| The box shelf, the six, the sheet, the sliding strip, the result | `src/demo/MysteryBoxes.tsx` |
| The Shop page | `src/demo/StoreScreen.tsx` |
| The Inventory with Mine and Index | `src/demo/InventoryScreen.tsx` |
| The box pictures and how they are made | `assets/boxes/`, `tools/chest-art/boxes.ts` |
| Every time and strength of the glows and the openings | `src/game/shopShow.ts` |
| The glow itself, and its two pictures | `src/ui/Glow.tsx`, `assets/ui/glow-*.png`, `tools/glow-art/make-glow.js` |
| The opening sounds | `assets/sounds/chest-open.m4a`, `chest-big.m4a`, `box-open.m4a`, `tools/music/openings.py` |
| Tests | `tests/rarity.test.ts`, `mysteryBox.test.ts`, `dailySix.test.ts`, `shop.test.ts`, `itemIndex.test.ts`, `shopShow.test.ts` |

Nothing new is stored. A box's prize goes into the wallet (`owned`,
`coins`), already saved on the phone and in the
server backup (`cloudSave.ts`), and Today's Six is worked out from the
date. So old saves load unchanged and there is nothing to migrate.

## Rarities

Four tiers. The word is always on the tag; the color is a second cue.
None is a die face color (a test measures each against all six).

| Rarity | Tag | All items | Coin items |
| --- | --- | --- | --- |
| Common | stone gray `#6b645c`, white word | 53 | 30 |
| Rare | teal `#0b7480`, white word | 43 | 24 |
| Epic | berry `#b81f74`, white word | 32 | 16 |
| Legendary | ink `#1d1a2e`, gold word | 24 | 12 |

152 items in all, 82 of them for coins (60 dice and 22 battlefields)
and six more holiday dice. These counts include the thirty-one that
arrived overnight (see "Thirty-one more" below). With the fourteen that
joined the shelf earlier the same day it was 46, 34, 25, 16 and 23, 18,
11, 5 (121 items, 57 for coins); before those, 41, 29, 22, 15 and 18,
13, 8, 4.

The rule, by the one way each item is got:

- **Coins:** by price, dice and battlefields each on their own scale.
  Dice: under 900 Common, under 1,600 Rare, under 2,000 Epic, the rest
  Legendary. Battlefields: under 2,000, under 3,000, under 5,000. One
  scale for both would have made every battlefield Epic or Legendary.
- **Trophies:** by what the rung needs. Under 1,000 Common (8), under
  4,000 Rare (7), under 7,000 Epic (4), the rest Legendary (Sky Kingdom
  and Moon Base).
- **Season pass:** by level. Every season hands its four over at levels
  6, 12, 20 and 30: Common, Rare, Epic, Legendary. Eight seasons, eight
  of each.
- **Amethyst** (the hardest cup): Legendary. **Neon** and **Dino
  Valley** (real money): Epic. **Supporter** (Starter pack): Rare.
- **Retired dice** (seven, admin mode only): Common.
- **Holiday dice** (six): by price, on the dice scale, like a coin dice.

Examples. Common: Ivory, Gold, Zebra, Cow, Sunny Farm, Castle Courtyard,
Gingerbread Village. Rare: Midnight, Ruby, Tiger, Silver, Campsite,
Desert Dunes, Fire dice. Epic: Rainbow, Chicken & Waffles, Copper, Neon,
Coral Reef, Crystal Cavern, Snow Globe dice. Legendary: Pizza, Donut,
Galaxy, Amethyst, Toy Room, Moon Base, Twinkle Market.

**For David to look at:** a Gold Pass battlefield at level 6 reads
"Common". That is what keeps the pyramid a pyramid (32 season items have
to go somewhere), and it is the easiest thing on a pass, but if a paid
pass item should never say Common, the level steps are one line
(`PASS_LEVEL_STEPS`).

## Prices

Every coin price went up, more for the rarer: Common about +40%, Rare
+45%, Epic +50%, Legendary +60%, rounded to 25s (50s for the dear ones).

| | Before | Now |
| --- | --- | --- |
| Dice | 250 to 1,400 | 350 to 2,250 |
| Battlefields | 900 to 3,350 | 1,250 to 5,400 |
| All 45 dice | 33,665 | 49,675 |
| All 12 battlefields | 23,700 | 34,975 |
| Everything | 57,365 | 84,650 (+48%) |

**Since the overnight round** (below, "Thirty-one more") the shelf is
60 dice at 350 to 2,250 (72,025 for all of them) and 22 battlefields at
1,250 to 5,400 (66,050): 138,075 for everything (since 15 Dec 2026;
see "The battlefield ladder, respaced" at the end). The tables in this
section are the raise itself, as it stood with 57 items.

("Before" counts the fourteen new items at the prices they were built
with. The first 35 dice and 8 battlefields alone were 41,600 before
and 61,550 after, and are 61,475 now the battlefield shelf has been
respaced.)

What that is in wins (an Easy win pays 15 coins on average, a Hard win
67.5; a loss still pays):

| | Before | Now |
| --- | --- | --- |
| Cheapest Common (Zebra dice) | 250: 17 Easy or 4 Hard wins | 350: 24 Easy or 6 Hard |
| Dearest Common die (Lemon Slice) | 600: 40 Easy or 9 Hard | 850: 57 Easy or 13 Hard |
| Legendary die (Galaxy) | 1,400: 94 Easy or 21 Hard | 2,250: 150 Easy or 34 Hard |
| Legendary battlefield (Toy Room) | 3,350: 224 Easy or 50 Hard | 5,400: 360 Easy or 80 Hard |

(Toy Room is 7,025 since the overnight round: 469 Easy wins or 105
Hard.)

Checked against the rest of the economy:

- The first die is still ten Medium wins away, the limit an old test
  sets (`currency.test.ts`).
- The free daily chest holds 45.5 coins on average: about nine days of
  chests for a Wood Box.
- Weekly cups pay 350 to 2,000 coins: the easiest cup is about a Wood
  Box, the hardest a Gold one and a Wood one besides.
- Coin packs for money are 650, 4,000 and 9,500 coins (raised from
  500, 3,000 and 7,000 the same day, when the prices went up): 1, 10
  and 23 Wood Boxes, or 6 Gold Boxes from the biggest.
- Winning something already owned on a cup or a pass pays its coin
  price, so those payouts rose with the prices (`prizes.ts`). A test
  that had Treasure Beach's old price in it was updated.
- What a retired die was bought for is what is paid back
  (`RETIRED_DICE_REFUNDS`), so that table did not move.
- Battlefield prices still climb by a widening step, which an old test
  holds; two were nudged by 50 to keep it, and the whole shelf was
  respaced when four more joined it, and again when ten more did
  (both below).
- No two coin items cost the same, a dice and a battlefield included
  (`tests/shop.test.ts`). Candy Meadow and the Rainbow dice were both
  1,900 for a few hours.

## Fourteen more for the shelf

Ten dice and four battlefields, built the same day at the old prices
(David: "Make another 10 dice and 4 arenas for the shop") and raised
like everything else. Rarity is read off the price by the rule above;
nothing was added to `rarity.ts`.

| Name | Kind | Built at | Now | Rise | Rarity |
| --- | --- | --- | --- | --- | --- |
| Dalmatian | Dice | 345 | 550 | +59% | Common |
| Checkered Flag | Dice | 470 | 650 | +38% | Common |
| Patchwork | Dice | 485 | 675 | +39% | Common |
| Ladybug | Dice | 575 | 800 | +39% | Common |
| Popcorn | Dice | 735 | 1,075 | +46% | Rare |
| Cactus | Dice | 845 | 1,225 | +45% | Rare |
| Sprinkles | Dice | 860 | 1,275 | +48% | Rare |
| Panda | Dice | 990 | 1,425 | +44% | Rare |
| Sushi | Dice | 1,060 | 1,600 | +51% | Epic |
| Treasure Map | Dice | 1,300 | 2,050 | +58% | Legendary |
| Mini Golf | Battlefield | 1,500 | 1,925 | +28% | Common |
| Campsite | Battlefield | 1,800 | 2,550 | +42% | Rare |
| Treehouse | Battlefield | 2,200 | 3,275 | +49% | Epic |
| Speedway | Battlefield | 2,600 | 4,100 | +58% | Epic |

(Six of these moved again overnight: Cactus 1,200, Sprinkles 1,225, Mini
Golf 1,500, Campsite 2,375, Treehouse 4,250 and Speedway 5,525, which
made the Speedway Legendary. See "Thirty-one more".)

Five Common, five Rare, three Epic, one Legendary. Each sits where its
built price put it among the older items, so nothing older changed
rarity. The Dalmatian rose the most because every 25 between 350 and
525 was taken; Mini Golf rose the least because it is the dearest
Common battlefield and 2,000 would have made it Rare.

**The battlefield shelf, respaced.** Twelve prices between 1,250 and
5,400 cannot each be a wider step than the last where the eight were
(the old steps began at 300), so five of the eight moved. The order did
not, and neither did any rarity:

| Battlefield | Was | Now | Rarity |
| --- | --- | --- | --- |
| Sunny Farm | 1,250 | 1,250 | Common |
| Treasure Beach | 1,550 | 1,450 | Common |
| Candy Meadow | 1,900 | 1,675 | Common |
| Mini Golf | new | 1,925 | Common |
| Glow Glade | 2,350 | 2,225 | Rare |
| Campsite | new | 2,550 | Rare |
| Pirate Cove | 2,900 | 2,900 | Rare |
| Treehouse | new | 3,275 | Epic |
| Coral Reef | 3,550 | 3,675 | Epic |
| Speedway | new | 4,100 | Epic |
| Rooftop City | 4,300 | 4,550 | Epic |
| Toy Room | 5,400 | 5,400 | Legendary |

The steps are 200, 225, 250, 300, 325, 350, 375, 400, 425, 450 and 850.
Against the prices before 14 Dec, Treasure Beach is now +32%, Candy
Meadow +24% and Glow Glade +35%, where they were +41%, +41% and +42%;
Coral Reef is +53% and Rooftop City +60%, where they were +48% and +51%.
**For David to look at:** if those three should not have come down, the
other way to make room is to raise Sunny Farm, the cheapest battlefield.

The boxes did not change for these fourteen: not their prices, their
chances, their coin prizes or what a rarity owned in full pays. A box's
chance of each rarity is fixed by its table, so more items in a rarity
only means each one is a smaller share of the same chance, and what a
box pays back in coins does not depend on the pool (the test holds every
box under 60% of its price).

## Thirty-one more, 14 Dec 2026 overnight

Fifteen dice and ten battlefields for the coin shelf and six holiday
dice (`docs/holiday-items.md`) were built overnight with placeholder
prices, and priced afterwards in one pass. The rules were the ones
already here: a price nothing else has (coin dice, coin battlefields
and holiday dice together), every price a 25, rarity read off the price
by the thresholds in `rarity.ts` (not changed), older items moved as
little as possible and kept in their order, the boxes left alone.

**Dice.** Dice still run from 350 (Zebra) to 2,250 (Galaxy). The 45
older dice already sat on nearly every 25 between those, so the new ones
took the prices that were free, in the order their placeholders gave:
three free below 900 (Common), eight Rare, six Epic, six Legendary. That
is why the cheapest new dice costs 750 and not 500, and why one that was
sketched as Common (Crayon) is Rare and four that were sketched as Rare
(Easter Egg, Fox, Sweetheart, Pancakes) are Epic.

| Name | Kind | Sketched at | Price | Rarity | Coin or holiday |
| --- | --- | --- | --- | --- | --- |
| Rubber Duck | Dice | 500 | 750 | Common | Coin |
| Pretzel | Dice | 600 | 825 | Common | Coin |
| Flamingo | Dice | 700 | 875 | Common | Coin |
| Crayon | Dice | 850 | 925 | Rare | Coin |
| Avocado | Dice | 950 | 1,000 | Rare | Coin |
| Toy Blocks | Dice | 1,100 | 1,050 | Rare | Coin |
| Stars | Dice | 1,100 | 1,125 | Rare | Holiday (Fourth of July) |
| Koala | Dice | 1,150 | 1,450 | Rare | Coin |
| Lucky Clover | Dice | 1,200 | 1,525 | Rare | Holiday (St. Patrick's Day) |
| Taco | Dice | 1,250 | 1,550 | Rare | Coin |
| Pumpkin | Dice | 1,250 | 1,575 | Rare | Holiday (Halloween) |
| Easter Egg | Dice | 1,300 | 1,675 | Epic | Holiday (Easter) |
| Fox | Dice | 1,350 | 1,725 | Epic | Coin |
| Sweetheart | Dice | 1,450 | 1,825 | Epic | Holiday (Valentine's Day) |
| Pancakes | Dice | 1,500 | 1,875 | Epic | Coin |
| Robot | Dice | 1,700 | 1,925 | Epic | Coin |
| Owl | Dice | 1,750 | 1,975 | Epic | Coin |
| Fireworks (effect) | Dice | 1,950 | 2,000 | Legendary | Holiday (New Year's) |
| Penguin (effect) | Dice | 2,100 | 2,125 | Legendary | Coin |
| Ice Cream (effect) | Dice | 2,150 | 2,175 | Legendary | Coin |
| Rocket (effect) | Dice | 2,200 | 2,225 | Legendary | Coin |
| Bakery | Battlefield | 1,800 | 1,400 | Common | Coin |
| Skate Park | Battlefield | 2,000 | 1,625 | Common | Coin |
| Hedge Maze | Battlefield | 2,250 | 1,950 | Common | Coin |
| Aquarium | Battlefield | 2,400 | 2,150 | Rare | Coin |
| Swimming Pool | Battlefield | 2,650 | 2,625 | Rare | Coin |
| Train Station | Battlefield | 2,800 | 2,900 | Rare | Coin |
| Construction Site | Battlefield | 3,000 | 3,525 | Epic | Coin |
| Bowling Alley | Battlefield | 3,200 | 3,875 | Epic | Coin |
| Arcade | Battlefield | 3,700 | 5,075 | Legendary | Coin |
| Ice Rink | Battlefield | 4,300 | 6,000 | Legendary | Coin |

The fifteen coin dice: 3 Common, 5 Rare, 4 Epic, 3 Legendary. The six
holiday dice: 3 Rare, 2 Epic, 1 Legendary, the Fireworks dearest. The
ten battlefields: 3 Common, 3 Rare, 2 Epic, 2 Legendary.

**The battlefield shelf, respaced again.** The test that holds the
shelf ("the battlefield shelf climbs by a widening step") wants every
step strictly wider than the one before. With 22 battlefields that is
21 steps, each a 25 and each bigger than the last: the smallest there
can be are 25, 50, 75 and on to 525, which add up to 5,775. So from
Sunny Farm at 1,250 the dearest cannot cost less than 7,025, and that
smallest ladder is the one used. The test was not loosened; the top of
the range went up instead (5,400 to 7,025).

| Battlefield | Was | Now | Rarity |
| --- | --- | --- | --- |
| Sunny Farm | 1,250 | 1,250 | Common |
| Treasure Beach | 1,450 | 1,275 | Common |
| Candy Meadow | 1,675 | 1,325 | Common |
| Bakery | new | 1,400 | Common |
| Mini Golf | 1,925 | 1,500 | Common |
| Skate Park | new | 1,625 | Common |
| Glow Glade | 2,225 | 1,775 | Common (was Rare) |
| Hedge Maze | new | 1,950 | Common |
| Aquarium | new | 2,150 | Rare |
| Campsite | 2,550 | 2,375 | Rare |
| Swimming Pool | new | 2,625 | Rare |
| Train Station | new | 2,900 | Rare |
| Pirate Cove | 2,900 | 3,200 | Epic (was Rare) |
| Construction Site | new | 3,525 | Epic |
| Bowling Alley | new | 3,875 | Epic |
| Treehouse | 3,275 | 4,250 | Epic |
| Coral Reef | 3,675 | 4,650 | Epic |
| Arcade | new | 5,075 | Legendary |
| Speedway | 4,100 | 5,525 | Legendary (was Epic) |
| Ice Rink | new | 6,000 | Legendary |
| Rooftop City | 4,550 | 6,500 | Legendary (was Epic) |
| Toy Room | 5,400 | 7,025 | Legendary |

Eleven of the twelve older battlefields moved; only Sunny Farm could
stay. What the ladder forces, whatever is chosen above it:

- The 13th battlefield cannot cost less than 3,200, so only twelve can
  be Common or Rare, and Pirate Cove (13th) is Epic.
- The 18th cannot cost less than 5,075, so at least five are Legendary,
  Speedway and Rooftop City among them.
- Glow Glade (7th) could only have stayed Rare (2,000 or more) with
  wider steps all the way up, which puts Toy Room at about 8,000.

So battlefields are 8 Common, 4 Rare, 5 Epic, 5 Legendary: not a
pyramid among themselves, though everything together still is (below).
The twelve older battlefields cost 40,650 now, where they were 34,975
(+16%): the cheap ones came down and the dear ones went up.
**For David to look at:** five Legendary battlefields and a 7,025 Toy
Room are what "every step wider than the last" costs with 22 on the
shelf. If two steps in a row were allowed to be the same size, 22
battlefields could fit between 1,250 and 5,400 again. That is one line
in `tests/screen.test.ts` and it is his to change, not ours.

**Three older dice moved, by 25 or 50.** The second battlefield has to
be 1,275 (a step of 25) or 1,300, and both were a dice's price. Sprinkles
left 1,275, and to keep the older dice in their order the two below it
moved down one place each: Leopard 1,200 to 1,175, Cactus 1,225 to
1,200, Sprinkles 1,275 to 1,225. All three are still Rare. No other
older dice moved.

**The counts.** Strictly fewer in each higher rarity, over everything
and over the coin items (`tests/rarity.test.ts`, `tests/shop.test.ts`):

| | Common | Rare | Epic | Legendary | In all |
| --- | --- | --- | --- | --- | --- |
| Every item | 53 | 43 | 32 | 24 | 152 |
| Without the seven retired dice | 46 | 43 | 32 | 24 | 145 |
| Coin items | 30 | 24 | 16 | 12 | 82 |
| Coin dice | 22 | 20 | 11 | 7 | 60 |
| Coin battlefields | 8 | 4 | 5 | 5 | 22 |
| Holiday dice | 0 | 3 | 2 | 1 | 6 |

**The boxes did not change**: not their prices (400, 1,000, 1,500),
their chances, their coin prizes or what a rarity owned in full pays.
The chances shown are still the chances rolled. What changed is what is
inside:

| | Wood Box | Silver Box | Gold Box |
| --- | --- | --- | --- |
| Worth to a player who owns nothing | about 556 (139%) | about 1,103 (110%) | about 1,750 (117%) |
| Before this round | 520 (130%) | 1,050 (105%) | 1,600 (107%) |
| Coins back, owning nothing | 101 | 126 | 88.5 |
| Coins back at most (owning everything) | 234.5 (58.6%) | 562 (56.2%) | 837 (55.8%) |

With the placeholder prices the Gold Box held 109.1% of its price and
the Silver 109.8%, which failed "the Gold Box is as good a deal as the
Silver". It holds now because the five Legendary battlefields are dear
(the average Legendary is worth 3,771 coins, the average Epic 2,453, Rare
1,405, Common 853) and the Gold Box is the one that finds them. The most
a box pays back in coins does not depend on prices and is as it was.

**Collecting all 82 coin items** costs 143,800 coins buying each one in
Today's Six. From boxes alone, on average over 400 cupboards each
(`tests/boxesReview.test.ts`): about 148,800 playing sensibly (Wood,
then Silver, then Gold; 234 boxes), about 139,400 with Gold Boxes alone
(112 boxes) and about 241,400 with Silver alone (400 boxes).
**For David to look at:** Gold Boxes alone are now about 3% cheaper than
buying every item, where boxes used to be the dearer way. It comes from
the dear Legendary battlefields. Raising the Gold Box's price is the
plain fix if it matters; nothing was changed here.

The six holiday dice are another 9,725 coins and are not in that total:
they are not coin items.

**Today's Six**, over 2,000 days with 82 items to draw from: a Common
dice is there about one day in eight or nine, a Rare one in sixteen, an
Epic one in thirty, a Legendary one in sixty-two (235, 124, 67 and 32
days of the 2,000). A Common battlefield one day in seven, a Rare one in
thirteen, an Epic one in thirty, a Legendary one in forty-eight (280,
149, 66 and 42 days).

**Coin packs** were not resized: the biggest, 9,500 coins, is about a
fifteenth of the coin shelf now, where it was a ninth.

## The three boxes

Each box holds exactly one prize: dice, a battlefield, or a set amount
of coins. Chances are whole halves of a percent and add up to 100.0%.
In every box, with no exception, a rarer item is less likely than a
commoner one. A dearer box is never worse than a cheaper one for any
rarity, and is better for Epic and Legendary both per box and per coin.

The Gold Box cost 2,000 as first built and was the worst deal of the
three (about 1,520 coins' worth for 2,000). Its price came down to 1,500
the same day, with its coin prizes scaled to match; the order of its
rows was kept.

| | Wood Box | Silver Box | Gold Box |
| --- | --- | --- | --- |
| **Price** | 400 | 1,000 | 1,500 |
| Common dice or battlefield | 33% | 33% | 33% |
| Rare | 7.5% | 24% | 24% |
| Epic | 2% | 10% | 21% |
| Legendary | 0.5% | 3% | 14% |
| *Any dice or battlefield* | *43%* | *70%* | *92%* |
| Coins | 100: 33% | 250: 19.5% | 450: 4% |
| | 200: 17% | 500: 7% | 900: 2% |
| | 400: 6% | 1,000: 3% | 2,000: 1.5% |
| | 1,000: 1% | 2,500: 0.5% | 4,500: 0.5% |
| *Any coins* | *57%* | *30%* | *8%* |
| **Owning every item of a rarity pays instead** | | | |
| Common | 200 | 400 | 450 |
| Rare | 500 | 600 | 750 |
| Epic | 1,000 | 1,000 | 1,000 |
| Legendary | 2,000 | 2,000 | 1,500 |

### Trophies taken out (14 Dec 2026)

David, the day the boxes were built: "Boxes should not give trophies."
As first built 8% of Wood Boxes, 7% of Silver and 6% of Gold held 5 to
30 trophies. That share went to prizes each box already had:

| | Was | Now | What moved |
| --- | --- | --- | --- |
| **Wood Box** | | | trophies 8% |
| Common | 30% | 33% | +3 |
| 100 coins | 28% | 33% | +5 |
| A full shelf of Commons pays | 250 | 200 | |
| **Silver Box** | | | trophies 7% |
| Epic | 9% | 10% | +1 |
| Legendary | 2.5% | 3% | +0.5 |
| 250 coins | 14% | 19.5% | +5.5 |
| **Gold Box** | | | trophies 6% |
| Common | 25% | 33% | +8 |
| 450 coins | 5% | 4% | -1 |
| 900 coins | 2.5% | 2% | -0.5 |
| 2,000 coins | 2% | 1.5% | -0.5 |

Why those lines:

- **No item chance went down, in any box.** The only prizes that got
  rarer are three of the Gold Box's coin amounts, by 2% between them,
  and that 2% is on its Common.
- **Common is 33% in all three**, so a dearer box is now never worse
  for any rarity. Before, the Gold Box was the worst of the three for a
  Common (25% against 30% and 33%). The Wood Box stops at 33% for the
  same reason; the rest of its share is on its smallest coin prize.
- **The Wood Box was already paying a full cupboard 59.6% of its price
  back**, against a limit of 60%, so its 8% could not go on anything
  without something coming down. What a full shelf of Commons pays came
  down from 250 to 200 (half the box's price); nothing else did. It
  only matters to a player who owns all the Commons (23 then, 30 now). The other way was
  to cut its 200 and 400 coin prizes, which every player would feel.
- Silver's Rare stays 24%, the same as the Gold Box's; Silver's Epic
  and Legendary could not rise further without the Gold Box stopping
  being clearly better for them (a test wants twice the Epic and four
  times the Legendary).
- The trophy ladder, the Records and the rankings are untouched by
  boxes now: `openBox` cannot reach them (a test reads the file for it,
  and opens every place of every box to see that they do not move).

Within a rarity, every die and battlefield the player does not own yet
is equally likely. `tests/mysteryBox.test.ts` opens each box 200,000
times for five different cupboards (owning nothing, a few, every Common
and Legendary, all but one, everything) and holds the counts to the
list shown.

### The coin economy of a box

- **Coins back, on average:** Wood 101 of 400 owning nothing and 234.5
  (58.6%) owning everything; Silver 126 and 562 (56.2%); Gold 88.5 and
  837 (55.8%). A test holds every box under 60% in all sixteen
  combinations of rarities owned in full. Nobody makes coins by opening
  boxes. (With trophies in them it was 96 and 59.6%, 113 and 52.9%, 108
  and 54.7%.)
- **Worth of what is inside**, at the new prices, for a player who owns
  nothing: a Wood Box holds about 520 coins' worth for 400, a Silver
  about 1,050 for 1,000, a Gold about 1,600 for 1,500 (130%, 105%,
  107%; with trophies it was 123%, 100%, 104%, not counting the
  trophies; since the overnight round it is 556, 1,103 and 1,750: 139%,
  110%, 117%). The Wood Box is the good deal for Commons; the dearer two
  are what Epic and Legendary cost. A test holds every box to at least
  96%, and the Gold to no worse than the Silver.
- **Collecting all 82 coin items** is in "Thirty-one more" above. As
  first built, with 57: collecting them from boxes alone cost about 90,000
  coins playing sensibly (Wood, then Silver, then Gold; 155 boxes),
  against 84,650 buying each one in Today's Six and 57,365 before
  today. Gold Boxes alone, about 97,500; Silver alone, about 117,500.
  Boxes are quicker for a new cupboard and dearer for the last few
  items; the six is how a cupboard is finished.
- **Trophies:** none. A box cannot move them.

## Buying a box

Tap a box: a sheet with its picture, price, a line about it, **What's
inside**, and **Confirm**. With too few coins, Confirm is replaced by
"N more coins to go", the same words a die that costs too much has.

On Confirm, `openBox` takes the coins, decides the prize and puts it
away, all in one step and one write, before anything moves. Then a strip
of cards slides, fast and then slower, and stops with the prize under
the pointer; then a card says "YOU GOT", with **Use this one** for a die
or a battlefield.

- The strip is one transform on the native driver; no state changes
  while it slides. A tap skips it. With Reduce Motion on it does not
  slide at all.
- Its sounds: the box's own opening sound on Confirm (the purchase
  sound until 14 Dec 2026, and still with Reduce Motion; see "The glow
  and the openings") and the equip sound when the strip stops. Both
  follow the sound-effects slider.
- **The other cards are honest.** Each is a separate opening of the same
  box with its real chances, for the player's own cupboard as it stood
  when the box was bought: nothing already owned slides past, and a
  rarity owned in full slides past as the coins it pays. No card is ever
  drawn a second time. (The first version drew again when a card matched
  its neighbor or the prize; measured, that put an Epic or Legendary
  beside the pointer 30% more often than the Wood Box's list says. A
  test now holds the cards beside the pointer to the list.)
- The result card has no "open another" button.

## The glow and the openings

David, 14 Dec 2026, on seeing the Shop:

> The free chest should have an animation and sound effect and it should
> have a slight glow to it. The mystery boxes should have a glow to them
> also and they should have an opening animation.

**What was there already.** The chest had its animation: three taps, two
that shake it, the lid going up in four pictures, coins flying out, the
cheer and the amount. It rocked a little on its Shop card when ready. Its
sounds were borrowed: the dice clack on a tap and the purchase sound when
it opened. Nothing glowed. A box had one picture, shut; Confirm went
straight to the sliding strip, with the purchase sound on Confirm and the
equip sound when the strip stopped.

**What was added.** Every number is in `src/game/shopShow.ts`.

- **A glow is a picture.** Two small white pictures with soft edges
  (`assets/ui/glow-soft.png`, `glow-rays.png`, drawn by
  `tools/glow-art/make-glow.js`), colored by `tintColor` and scaled and
  faded on the native driver (`src/ui/Glow.tsx`). No shadows and no blur:
  an animated shadow is redrawn every frame on iOS and is a gray drop
  shadow on Android. It breathes once every 3.4 s, never below 55% of its
  strength, holds still with Reduce Motion, and stops while the Shop is
  hidden.
- **The chest's card** glows amber behind the chest while it is ready,
  and not at all once it has been opened (`chestGlows`).
- **Each box's card** glows behind the box, cut to the card: warm for
  wood (strength 0.5), cool for silver (0.62), gold for gold (0.95). One
  animation breathes all three. The box on its sheet glows too.
- **The chest's own screen** has a soft light behind the shut chest that
  steps up with each tap, and rays that burst out as the lid comes up,
  settle, and turn slowly behind the open chest. The biggest prize gets a
  bigger, brighter burst. The taps, lid, coins and amount keep their
  times: nothing was made longer.
- **A box opens before the strip.** Each box has a second picture, its
  lid popped and a light inside (`box-<id>-open.png`, the same model from
  the same view). After Confirm the box shakes with four knocks from
  inside, each harder (560 ms), the lid pops and rays come out (240 ms),
  and it clears (200 ms) as the strip fades in: one second,
  `BOX_OPEN_MS`, and a test holds it under 1.2 s. It is one native-driven
  number with every part a curve over it, so no state changes while it
  plays. A tap skips it (to the strip; a second tap skips the strip).
  With Reduce Motion on it does not play, as the strip does not.
- **Three sounds of our own** (`tools/music/openings.py`, the purchase
  sound's instrument, no samples): `chest-open` (latch, lid, seven
  coins, 0.95 s), `chest-big` for the 250 (the same with more coins and a
  run up to a bell, 1.18 s) and `box-open` (the four knocks, the pop, four
  bells, 1.10 s). The chest's replaces the purchase sound it borrowed.
  The box's replaces the purchase sound on Confirm, so the two are never
  heard together; with Reduce Motion, where there is no opening, Confirm
  keeps the purchase sound. All three go through `src/audio/sounds.ts`
  and the sound-effects slider.

The prize is still decided and saved before any of it: `openBox` and
`openChest` return before a sound is asked for or a picture moves, and
`tests/shopShow.test.ts` holds the order.

**"No lights, no sound of its own."** The first version of the box flow
said so in its header, to keep it from looking like a slot machine, and
a test held it to three borrowed sounds. David has now asked for a glow
and an opening, so it has one light and one sound: a single burst as the
lid comes off, and the opening's own sound. Still true: one strip that
slides once, no rows of flashing lights, nothing staged as a near miss,
honest filler, no "again" button, and the paid boxes never say JACKPOT.

**For David to judge on a phone** (none of this can be judged from
pictures): whether the glow is slight enough or too slight, whether the
second of opening feels right before the strip or should be shorter,
and all three sounds, which nobody has heard on a speaker.

## Today's Six

Six coin items a day at their ordinary prices, the same six on every
phone, new at midnight in New York (the same day the free chest and the
quests keep). Worked out from the day's number; nothing runs anywhere.

- Each item is weighted by rarity: Common 8, Rare 4, Epic 2, Legendary 1.
  Over 2,000 days a Common dice is there about one day in six or seven,
  a Rare one in twelve, an Epic one in twenty-three and a Legendary one
  in forty-five (with 57 items to draw from; it was five, nine,
  seventeen and thirty-six with 43, and is eight or nine, sixteen,
  thirty and sixty-two with 82). A battlefield comes round more
  often, because every day has at least one.
- At least one die and one battlefield every day.
- Never the exact same six two days running (odd days draw again until
  they differ from both neighbors; see the file's header for why that
  needs no memory).
- An owned one shows OWNED. A countdown says when the next six arrive.
- A coin item can only be bought directly on a day it is one of the
  six. Anywhere else its preview says "In Mystery Boxes or Today's Six".

## The Index

Inventory now has two sub-tabs. **Mine** is the cupboard as it was, with
a rarity tag on each card. **Index** is every die and battlefield in the
game, dice then battlefields, by rarity then name, with "You have X of
Y". One not owned is grayed (the card sinks and the picture is dimmed by
opacity; nothing is processed per picture) and says where it comes from:
"Mystery Boxes or Today's Six", "1,150 trophies", "Season 1 pass", "Cup
prize", "$0.99", "Starter pack". Every card opens the usual preview.

Left out, as the cupboard and its count already do:

- **A season that has not started**, shown or counted, until its month
  (`hiddenFutureItem`). Admin mode does not see them early either. That
  includes a season that ran once and comes round again: Fire & Ice
  (October 2026, back in January 2027) is not in the Index in December
  for anybody who did not earn its items the first time. Whoever did
  sees theirs, owned. The Records tab's "of N" asks the same rule
  (`notOutYet`), so the two totals always agree.
- A retired die, unless admin mode can use it.
- Dino Valley, unless it was bought, because its product is hidden.

## The list of chances, as drawn

"What's inside" has two groups: **DICE OR A BATTLEFIELD** (one line a
rarity, rarest first, with "3 of 4 left to find" or "You own all 5: pays
1,500 coins" under it) and **COINS** (two to a line). All eight chances
are on screen at once on an iPhone SE; as full lines the last ones were
below the edge of the list, and iOS hides the scroll bar. (There was a
third group, TROPHIES, and ten chances, until trophies came out.)
Under them: "You never get dice or a battlefield you already own.
Within a rarity, each one you do not own yet is equally likely. The
chances add up to 100%. The Index in your Inventory shows them all."

The game never shows the word "die" (David, 14 Dec 2026): every line a
player reads says "dice". A test reads the new screens for it.

## Reviewed, 14 Dec 2026

An independent review (tests/boxesReview.test.ts) walked every one of
the 1,000 places of each box's roll in 32 cupboards (shown = real, to
the tenth of a percent), filled 1,200 cupboards from empty through the
real wallet (every box settles exactly; nothing twice, nothing lost),
and fixed: the strip's filler (above), Fire & Ice in the Index before
January, the list of chances not fitting a small phone, the Index
building a hundred cards in one go, and grayed pictures too faint to
tell apart.

Left as they are, for David:

- ~~Money can buy a little rank.~~ **Settled the same day:** David took
  trophies out of the boxes, so coins bought for money buy no rank at
  all.
- **A phone's clock chooses the six.** Setting the date forward shows
  that day's six, so a patient child can find the day a Legendary is on
  sale. Prices are the ordinary ones, so nothing is got cheaply.
- **A box can be taken back by reinstalling** before the backup uploads
  (the free chest has the same property). It costs a reinstall each
  time and needs the phone offline.

## What Apple and Google will ask

Boxes are random items bought with a currency that is sold for money.
The game shows the odds before purchase, which is what App Store Review
Guideline 3.1.1 and Google Play's Payments policy require. Two forms
change, and only David can fill them in:

- **App Store Connect, Age Rating:** the questionnaire Apple brought in
  during 2025 asks about purchasable random items ("Loot Boxes"); answer
  **Yes** where the game said No. "Gambling" and "Simulated Gambling"
  stay as they are: nothing here can be cashed out or staked. Apple
  works out the rating from the answers; read what it shows before
  saving. This was written from memory of the form, not from the form:
  go by what is on the screen.
- **Google Play Console, Content rating (IARC questionnaire):** answer
  **Yes** to the question on whether the app offers randomized items for
  purchase, including with a currency that can be bought. The listing
  then carries "In-Game Purchases (Includes Random Items)".
- The game must stay out of the App Store **Kids Category** and Google's
  **Designed for Families** program, both of which restrict this (ads
  already keep it out of the first; see AGENTS.md).
- Some countries restrict paid random items outright (Belgium is the
  known one, and the Netherlands has gone back and forth). Whether to
  sell coin packs there is a decision for David before launch.

## Not done here, on purpose

- No news post, version bump or changelog entry: those belong to the
  release, and a news post needs David's or Marc's yes first.
- The App Store description (`store/description.txt`) does not mention
  the Shop at all, so nothing in it became untrue.
- The free chest cheers "JACKPOT!" for its 250-coin prize, and David
  has now said that it should (14 Dec 2026: "The free chest should say
  jackpot if you get the max payout"). It says it for the biggest prize
  of its table and no other (`chestCheer` in `dailyChest.ts`, read from
  the table, with a test for both): 25 "Nice!", 50 "Nice one!", 75
  "Great one!", 100 "Big win!", 250 "JACKPOT!". The paid boxes still
  never use the word, and a test holds that.

## Holiday dice are not in any of this

Dice with `event:` (New Year's, Valentine's Day and so on) have a coin
price and a rarity but are never in a box and never one of the six: they
are sold on their own limited time shelf while their holiday is on. See
`docs/holiday-items.md`. Their prices are in "Thirty-one more" above.

## The battlefield ladder, respaced (15 Dec 2026)

The overnight pricing followed the old test "every step bigger than the
last", which with 22 battlefields meant steps of 25, 50, 75 ... at the
bottom, Toy Room at 7,025 and five Legendary battlefields. Asked about
it, David said "The prices are whatever you think they should be", so
the rule is now "a step is never smaller than the one before", with the
top held at 5,400 and the last step at least three times the first
(`tests/screen.test.ts`). The bottom eight still take the only prices
under 2,250 that no dice holds.

| Battlefield | Overnight | Now | Rarity now |
|---|---|---|---|
| Sunny Farm | 1,250 | 1,250 | Common |
| Treasure Beach | 1,275 | 1,325 | Common |
| Candy Meadow | 1,325 | 1,400 | Common |
| Bakery | 1,400 | 1,500 | Common |
| Mini Golf | 1,500 | 1,625 | Common |
| Skate Park | 1,625 | 1,775 | Common |
| Glow Glade | 1,775 | 1,950 | Common |
| Hedge Maze | 1,950 | 2,150 | Rare |
| Aquarium | 2,150 | 2,350 | Rare |
| Campsite | 2,375 | 2,550 | Rare |
| Swimming Pool | 2,625 | 2,750 | Rare |
| Train Station | 2,900 | 2,950 | Rare |
| Pirate Cove | 3,200 | 3,175 | Epic |
| Construction Site | 3,525 | 3,400 | Epic |
| Bowling Alley | 3,875 | 3,625 | Epic |
| Treehouse | 4,250 | 3,850 | Epic |
| Coral Reef | 4,650 | 4,100 | Epic |
| Arcade | 5,075 | 4,350 | Epic |
| Speedway | 5,525 | 4,600 | Epic |
| Ice Rink | 6,000 | 4,850 | Epic |
| Rooftop City | 6,500 | 5,125 | Legendary |
| Toy Room | 7,025 | 5,400 | Legendary |

Steps: 75, 75, 100, 125, 150, 175, 200, then 200 four times, then 225
four times, 250 three times, 275 twice. Battlefields by rarity 7 / 5 /
8 / 2. Coin items 29 Common, 25 Rare, 19 Epic, 9 Legendary; every item
52 / 44 / 35 / 21. The whole coin shelf costs 138,075 (dice 72,025,
battlefields 66,050). Box odds and prices are unchanged; worth to a new
player is now about 139% (Wood), 111% (Silver), 112% (Gold), and the
maximum coin payback is unchanged (58.6%, 56.2%, 55.8%).
