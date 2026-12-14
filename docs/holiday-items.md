# Holiday items

Built 14 Dec 2026, on David's request of that day:

> Make most of these items available now, but make some of them
> unobtainable now, especially ones for what I am about to say. Make some
> special event or holiday themed dice like new years or valentines day or
> any other stuff like that

This is the mechanism. As it was written there were no holiday dice in
the game: six were to be painted and switched on by adding one field
each (see "Adding a holiday dice" below). **The six are in the game
since that night, and priced** (see "The six, and their prices").

David was asleep when this was built. Everything under "Decisions" was
chosen for him and is his to change; each is one line in the file named.

## What a holiday dice is

- It has a coin price, and so a rarity, like any coin dice.
- It is bought for coins on a **LIMITED TIME** shelf in the Shop, and
  only while its holiday is on. The shelf sits below the Mystery Boxes
  and above Today's Six. The real-money shelf is still last and the free
  chest is still first. With no holiday on, the shelf is not drawn at
  all, heading included.
- The shelf says which holiday and when it ends: "New Year's: here until
  January 5. Back next year." On the last day: "New Year's: last day
  today. Back next year." Two holidays on at once (St. Patrick's Day and
  an early Easter) are two parts of the one shelf.
- It is **never** in a Mystery Box, never one of Today's Six, never a cup
  prize and never on a season pass.
- **Hidden until its holiday first comes round.** Before that it is in no
  list and no count: not the Index, not the "of N" on Records, not the
  cupboard, not even in admin mode. Exactly like a season that has not
  started.
- **Listed for ever after.** From the first day of its first holiday it
  is in the Index. Out of season, one you do not own is grayed out and
  says "Back for Valentine's Day" (never a year). In season it says "In
  the Shop until February 14" ("In the Shop today only" on the last day).
  Tapping it shows it on the board; the button says the same words and
  takes no coins. It is bought from the Shop's shelf, like one of the six.
- Once bought it is yours for good and is used like any dice, all year.

## The holidays

Worked out on every phone alike from the date in New York, daylight
saving included, like the weekly cup and the season pass. Nothing runs on
a server and nothing is stored. Both days are inside the window; it opens
at midnight in New York on the first and closes at midnight after the
last.

| Id | Name | Window, every year | Out of season |
| --- | --- | --- | --- |
| `newyear` | New Year's | December 26 to January 5 | Back for New Year's |
| `valentine` | Valentine's Day | February 1 to February 14 | Back for Valentine's Day |
| `stpatrick` | St. Patrick's Day | March 8 to March 17 | Back for St. Patrick's Day |
| `easter` | Easter | the 14 days ending on Easter Monday | Back for Easter |
| `july4` | Fourth of July | June 27 to July 6 | Back for the Fourth of July |
| `halloween` | Halloween | October 17 to October 31 | Back for Halloween |

Easter moves: 2027 is March 16 to 29, 2028 is April 4 to 17. It is the
Western date, by the standard calculation, and a test checks it against
the published dates for 2027 to 2035.

With every holiday's first items marked as shipped on 14 Dec 2026, the
first time each comes out is: New Year's 26 Dec 2026, Valentine's Day
1 Feb 2027, St. Patrick's Day 8 Mar 2027, Easter 16 Mar 2027, Fourth of
July 27 Jun 2027, Halloween 17 Oct 2027.

## Where things are

| What | File |
| --- | --- |
| The holidays, their windows, Easter, every date rule, the shelf's list and all the words | `src/game/holidays.ts` |
| The `event` and `eventSince` fields on a dice | `src/game/diceSkins.ts` |
| The `'event'` route, and the filter that keeps a holiday dice out of the coin items | `src/game/rarity.ts` (`dieRoute`, `coinDiceFrom`) |
| Hidden until its first window; the Index's line | `src/game/inventoryRules.ts` (`hiddenFutureItem`, `itemIndex`) |
| The preview button ("Back for ...") | `src/game/itemPreview.ts` (the `event` action) |
| Whether coins may buy it | `src/demo/DiceDemoScreen.tsx` (`eventOnSale`) |
| The shelf | `src/demo/MysteryBoxes.tsx` (`HolidayShelf`), placed in `src/demo/StoreScreen.tsx` |
| Never a cup prize | `src/game/prizes.ts` (`resolveItem`) |
| Tests | `tests/holidays.test.ts` |

Every rule that turns on the date takes `now` as a parameter, and the
lists take the dice as a parameter, so the tests walk the calendar with
six made-up dice the game does not have.

## Nothing new is saved

A holiday dice is owned exactly like a coin dice: its id in the wallet's
`owned` list, which is already saved on the phone and in the server
backup. Whether a holiday is on is worked out from the date. Old saves
load unchanged and there is nothing to migrate.

Admin mode opens a holiday dice for use the way it opens a coin dice
(`skinUnlocked` in `loadout.ts`: a price means "in the wallet, or admin
mode"). The reset code takes it back like a coin dice (`coinShopItemIds`
still lists every dice with a price). The coin and trophy codes are
untouched. One thing to know: a holiday dice that is still hidden stays
out of the cupboard and the Index even in admin mode, the same as a
season still to come.

## Adding a holiday dice

Paint the dice the way any coin-shop dice is painted (pattern, blurb in
`itemBlurbs.ts`, a picture nobody else has), then in its entry in
`DICE_SKINS` (`src/game/diceSkins.ts`) give it:

```ts
{ id: 'sweetheart', name: 'Sweetheart', body: '...', pattern: '...', price: 1825, event: 'valentine' },
```

That is all: a `price` and `event: '<holiday id>'`. No `unlock`, `pass`,
`prize`, `paid` or `retired`. Nothing else needs registering; the shelf,
the Index, the boxes and the six all read the field.

The six planned: `fireworks` → `newyear`, `sweetheart` → `valentine`,
`luckyclover` → `stpatrick`, `easteregg` → `easter`, `stars` → `july4`,
`pumpkin` → `halloween`.

- A dice added in a LATER year than its holiday's first items also needs
  `eventSince: 'YYYY-MM-DD'`, the day it ships. Without it, the dice
  would count as out since the holiday's first window and appear in the
  Index, grayed, the day the update lands instead of on its holiday.
- A new holiday is one entry in `HOLIDAYS` and one name in `HolidayId`.

Tests that cover a real holiday dice the moment it has `event:`:

- `tests/holidays.test.ts`, the last suite ("the game's own holiday
  dice"): it has a price and no second route; it is not a coin item, not
  on any season, not a weekly cup's prize, and a board cup naming it
  pays coins only; a year of the real six and the real boxes never holds
  it; it is out of the Index the instant before its first window, in it
  at that instant and still in it 200 days later; it is on the shelf at
  its first window. The rest of that file walks the same rules with the
  six made-up dice.
- `tests/rarity.test.ts` "the coin items are exactly what the RESET code
  ... know as the coin shop": the coin shop list is the coin items plus
  the holiday dice, and no holiday dice is a coin item.
- `tests/inventory.test.ts` "tester mode shows everything ..." and
  `tests/boxesReview.test.ts` (the two Fire & Ice counts): these count
  dice between dates, and now allow for holiday dice that are still
  hidden or that came out in between. They were made exact, not looser.
- The usual ones for any new dice still apply: `itemBlurbs` (a
  description), `currency` (no two dice the same picture), the "die"
  and spelling scans.

This was tried: with six stand-ins added to a private copy as real
holiday dice, the suites holidays, rarity, mysteryBox, dailySix, shop,
itemIndex, inventory, boxesReview, launchFixes, screen, achievements,
currency, itemBlurbs, itemPreview, secretCodes, shopPrices, tournament,
cloudSave and shopShow failed only where they already fail this round
(the pinned prices and counts) and for the stand-ins having no blurb and
no picture of their own.

## The six, and their prices

Set 14 Dec 2026 overnight, in the same pass as the rest of that round
(`docs/mystery-boxes.md`, "Thirty-one more"). Each has a price nothing
else in the game has, a 25 like every price, and its rarity is read off
it on the dice scale (under 900 Common, under 1,600 Rare, under 2,000
Epic, the rest Legendary). They took prices that were free among the 60
coin dice, in the order they were sketched in, which is why they sit
higher than their sketches (1,100 to 1,950).

| Dice | Holiday | Price | Rarity |
| --- | --- | --- | --- |
| Stars | Fourth of July | 1,125 | Rare |
| Lucky Clover | St. Patrick's Day | 1,525 | Rare |
| Pumpkin | Halloween | 1,575 | Rare |
| Easter Egg | Easter | 1,675 | Epic |
| Sweetheart | Valentine's Day | 1,825 | Epic |
| Fireworks (the one with an effect) | New Year's | 2,000 | Legendary |

All six cost 9,725 coins. They are counted in the rarity pyramid over
every item (52 Common, 44 Rare, 35 Epic, 21 Legendary since 15 Dec 2026) and not
in the coin items (29, 25, 19, 9), the boxes or Today's Six.
`tests/shop.test.ts` holds the six prices and rarities, that none is a
coin item, and that none costs more than the Fireworks.

A new holiday dice needs a price no other dice or battlefield has. Free
25s among the dice today: 2,025 and 2,075 (Legendary). Everything below
is taken, so a cheaper one means moving something.

**For whoever sets prices again:** a holiday dice is not a coin item
but it does count in two pinned places, because it has a price and a
rarity: the rarity pyramid "over everything" (`RATED_ITEMS`), and
`screen` "nothing on either shelf costs the same as anything else" (its
price must differ from every other dice with a price). It does NOT count
in the coin-items pyramid, in the pinned number of coin items
(`COIN_ITEMS`), in a box's "N of M" or in Today's Six.

## Decisions (David's to change)

1. **Which holidays, and how long each is.** The table above. A window
   is one line in `HOLIDAYS`.
2. **Coins, not real money, and not a box.** A holiday dice is bought
   outright on its shelf, at a set price, so there is no chance involved
   and nothing to add to a box's "What's inside".
3. **Hidden before the first holiday, listed for ever after.** The other
   way would be to hide it again every year. Listing it grayed with
   "Back for Valentine's Day" tells a player it exists and when to save
   for it.
4. **"First holiday" means the first one still on, or starting, on or
   after the day the dice shipped.** A dice shipped half way through its
   own holiday comes out that day rather than waiting a year.
5. **A holiday dice is counted in the Index and the "of N" from its
   first holiday on, in season or out.** So for most of the year a
   player's "of N" includes a few dice that cannot be bought that week.
   The other choice, counting them only in season, makes the total go
   up and down.
6. **Admin mode does not show a hidden holiday dice**, the same as a
   season still to come. If the family should be able to look at them
   early in admin mode, that is one condition in `holidayHidden`.
7. **The reset code takes holiday dice back**, like coin dice. Outside
   the holiday they cannot then be bought again until it comes round.
8. **The words.** "LIMITED TIME", "New Year's: here until January 5.
   Back next year.", "last day today", "Back for New Year's", "In the
   Shop until January 5", "In the Shop today only". All in
   `holidays.ts` except the heading and "Back next year." in
   `MysteryBoxes.tsx`.
9. **No news post, no notification, no countdown clock** when a holiday
   opens. The shelf simply appears. A news post needs David's or Marc's
   yes anyway.
10. **Dice only.** A battlefield cannot be a holiday item yet; the field
    is on dice skins. The shelf's cards could show one if that is wanted.

## Not done here, on purpose

- No holiday dice were painted or added.
- No version bump, changelog entry, news post or `changes` row: those
  belong to the release.
- Not seen on a phone. The pictures in the scratchpad
  (`boxes-proof/holiday/`) are from the browser preview, with ordinary
  dice standing in.
