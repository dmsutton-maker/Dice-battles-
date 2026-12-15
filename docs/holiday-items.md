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
- It is **never** in a Mystery Box, never one of Today's Six and never
  on a season pass. Since 15 Dec 2026 it is a cup prize in exactly one
  place: its own holiday's cup, while that cup is on (see "Holiday cups"
  below). No other cup can pay one.
- **Hidden until its holiday first comes round.** Before that it is in no
  list and no count: not the Index, not the "of N" on Records, not the
  cupboard, not even in admin mode. Exactly like a season that has not
  started.
- **Listed for ever after.** From the first day of its first holiday it
  is in the Index. Out of season, one you do not own is grayed out and
  says "Back for Valentine's Day" (never a year). In season it says "In
  the Shop until February 14" ("In the Shop today only" on the last day),
  and the one its holiday's cup awards says both ways of getting it:
  "Win the Valentine's Cup or buy it in the Shop until February 14".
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
| A cup prize only for its own holiday's cup, in its window | `src/game/prizes.ts` (`resolveItem`), `src/game/holidayCups.ts` (`awardsHolidayDice`) |
| The six holiday cups, what each asks and pays | `src/game/holidayCups.ts` |
| Which holiday's cup is on, its name and prize, "Ends January 5" | `src/game/holidays.ts` (`cupHoliday`, `cupEnds`, `cup` and `prize` in `HOLIDAYS`) |
| The holiday cup's place on the Cups page | `src/game/cupRotation.ts` (`withRotation`) |
| Tests | `tests/holidays.test.ts`, `tests/holidayCups.test.ts` |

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
  on any season, not a weekly cup's prize, a board cup naming it
  pays coins only, and only its own holiday's cup can hand it over; a year of the real six and the real boxes never holds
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
    "A holiday battlefield" below lists what it would take.

## Not done here, on purpose

- No holiday dice were painted or added.
- No version bump, changelog entry, news post or `changes` row: those
  belong to the release.
- Not seen on a phone. The pictures in the scratchpad
  (`boxes-proof/holiday/`) are from the browser preview, with ordinary
  dice standing in.

## Holiday cups, 15 Dec 2026

David, 15 Dec 2026:

> Make sure that the dice and arenas that are for specific holidays or
> events get what they need like maybe a special event cup to win it and
> make sure they are released on time

So each holiday now has a cup. It is on the Cups page for the same New
York days the holiday's shelf is in the Shop, and winning it hands over
that holiday's dice. A holiday dice can therefore be **won by playing or
bought for coins**, either way, and only during its holiday. Like the
shelf, the cup is worked out from the date on every phone alike: nothing
runs on a server, nothing is stored, and nothing can be late.

### The six

Each is built only from what a cup already is: one mode, one difficulty
and a number of wins in a row (a loss starts the run again; a tie leaves
it alone). None is on Easy.

| Cup | Holiday | Asks | Prize | Coins | Trophies |
| --- | --- | --- | --- | --- | --- |
| New Year's Cup | New Year's (11 days) | 5 in a row, Ultimate, Medium | Fireworks dice | 350 to 500 | 45 |
| Valentine's Cup | Valentine's Day (14 days) | 5 in a row, Color War, Medium | Sweetheart dice | 350 to 500 | 45 |
| St. Patrick's Cup | St. Patrick's Day (10 days) | 5 in a row, Color Rush, Medium | Lucky Clover dice | 300 to 450 | 40 |
| Easter Cup | Easter (14 days; 12 in 2027) | 5 in a row, Skirmish, Medium | Easter Egg dice | 350 to 500 | 45 |
| Fourth of July Cup | Fourth of July (10 days) | 4 in a row, Color Rush, Hard | Stars dice | 500 to 700 | 55 |
| Halloween Cup | Halloween (15 days) | 4 in a row, Color War, Hard | Pumpkin dice | 500 to 700 | 55 |

**Why these numbers.** AGENTS.md: cups are meant to be hard, and a streak
compounds. At even odds five in a row takes about sixty battles; at four
wins in ten (a guess for Hard) four in a row takes about sixty-five. Six
in a row would be about a hundred and thirty, which is why none asks for
six. Sixty-odd battles in a 10 to 15 day window is a handful a day for a
family sharing a phone: not an evening, not a month. The even-odds and
four-in-ten figures are the arithmetic's, not measured from play; the
targets are one number each in `HOLIDAY_CUPS` and are David's to change
once the family has tried one (changing one is an over-the-air update).

The four modes are spread over the six so no two ask the same thing.
St. Patrick's, the shortest, is the plainest mode and the same ask as the
week's easiest cup. Easter is Skirmish, the one mode where a tie does not
end a run. The two on Hard ask for a shorter run and pay more.

**The coins** are a step under a weekly cup that asks the same, because
the dice is the prize. Somebody who already has the dice (bought on the
shelf, or won last year) is paid its shelf price in coins instead, by
the rule every cup prize follows: 1,125 to 2,000 coins on top.

**Nothing was made for a cup.** Each awards the dice its holiday already
had (AGENTS.md: "don't make a new dice or arena every time").

**Every year.** A cup's id carries the year its window starts in
(`holiday-newyear-2026`, which runs on into January 2027). Next year's
is a different id, so the run starts from nothing and the cup can be won
again; owning the dice by then, it pays coins.

### Two cups, never three

AGENTS.md: one or two cups on screen, never more, none always on.

- While a holiday is on, the Cups page shows **the week's cup and the
  holiday's cup**. `withRotation` puts them first and second and
  `liveTournaments` shows the first two that are running.
- **A board cup that is also running yields for those days** and is back
  the morning after the holiday ends. It is not scored while it is off
  the page (a battle only moves what the page shows). If a board cup
  matters more than a holiday's cup some year, date it clear of the
  holiday.
- **Two holidays open on the same day show one cup at a time: the one
  that ends sooner, then the other.** This happens to St. Patrick's Day
  (March 8 to 17) and an early Easter. In 2027 Easter's window is March
  16 to 29: the St. Patrick's Cup runs to the end of March 17 and the
  Easter Cup runs March 18 to 29, twelve days. Both dice are on the
  Shop's shelf throughout; on March 16 and 17 the Easter Egg's card says
  "In the Shop until March 29" and only gains "Win the Easter Cup or"
  on the 18th. The other overlap years to 2100 are 2032, 2035, 2043,
  2046, 2054, 2062, 2065, 2073, 2084 and 2100, and in none of them does
  the Easter Cup get fewer than nine days.
- A holiday cup is never always on: it has a last day, and outside the
  holiday it does not exist.

### Only this prize

`resolveItem` (prizes.ts) hands over a holiday dice only when the cup
asking is the holiday cup that is on at that instant and the dice is the
one that cup is for. A board cup naming a holiday dice still pays coins
and trophies only, in season or out; a board row using a `holiday-` id
is dropped; the season pass asks with no cup and is refused; boxes and
Today's Six never held one. A holiday whose dice is not out yet has no
cup, so before its first window there is nothing to see or win.

### The words

On the cup's card: the dice as the prize chip (tap it to see it on the
board), and "Ends January 5" where other cups say "3 days left" ("Ends
today" on the last day). In the Index and on the preview's button:
"Win the New Year's Cup or buy it in the Shop until January 5", "Win
the New Year's Cup or buy it in the Shop today only", and out of season
"Back for New Year's". The popup on winning is the ordinary one: the
dice, or "You already had the Fireworks Dice, so you got coins for it
instead."

### Released on time: the calendar

`tests/holidayCups.test.ts` walks every New York day from 14 Dec 2026 to
31 Dec 2028 (749 days), taking New York's midnight from the machine's
own time-zone tables as a second opinion on `easternTime.ts`, and checks
the instant before midnight, midnight, a minute after, midday and the
last minute of each day. The shelf and the cup open at midnight in New
York on the first day and close at midnight after the last. Both days
below are inside the window.

| Holiday | Dice | 2026 to 2027 | 2027 to 2028 | 2028 to 2029 |
| --- | --- | --- | --- | --- |
| New Year's | Fireworks | Dec 26, 2026 to Jan 5, 2027 | Dec 26, 2027 to Jan 5, 2028 | Dec 26, 2028 to Jan 5, 2029 |
| Valentine's Day | Sweetheart | Feb 1 to 14, 2027 | Feb 1 to 14, 2028 | |
| St. Patrick's Day | Lucky Clover | Mar 8 to 17, 2027 | Mar 8 to 17, 2028 | |
| Easter | Easter Egg | Mar 16 to 29, 2027 (cup from Mar 18) | Apr 4 to 17, 2028 | |
| Fourth of July | Stars | Jun 27 to Jul 6, 2027 | Jun 27 to Jul 6, 2028 | |
| Halloween | Pumpkin | Oct 17 to 31, 2027 | Oct 17 to 31, 2028 | |

Easter Sunday 2027 is March 28, so Easter Monday is March 29 and the 14
days ending on it begin March 16. Easter Sunday 2028 is April 16.

The clocks change inside the St. Patrick's window (March 14, 2027; March
12, 2028): it opens at 05:00 UTC and closes at 04:00 UTC, and both are
midnight in New York. A phone set to another time zone turns at the same
instant as every other phone; the test tries seven zones from Kiritimati
to Pago Pago. A phone that is offline shows the same two cups, because
neither comes from the network. What nothing can fix is a phone whose
CLOCK is wrong: it will be early or late by exactly as much as its clock
is, like the weekly cup and the season pass.

The first holiday out is New Year's, at midnight in New York on
26 December 2026. **That needs the update carrying this to have reached
phones before then**: a phone still on v1.203.0 has the shelf (if it has
the six dice) but no holiday cup.

### A holiday battlefield

There are none, and none was built. What one would take, roughly in
order:

1. `event?: HolidayId` (and `eventSince`) on `ThemedArenaMeta` in
   `themeData.ts`, beside `price`, as on a dice skin.
2. `holidays.ts` reads dice skins only (`EventSkin`, `holidayDice`,
   `holidayShelves`, `holidayHiddenId`, `cupHoliday`). Its rules are
   already about "a thing with an id, an event and a since"; they need a
   small shape both kinds fit, and the shelf needs to list battlefields
   (the shelf's `CoinItem` cards and `SixCard` already draw them).
3. The same four gates a dice has, for a battlefield: out of the coin
   items so no box or Today's Six holds it (`rarity.ts`), hidden until
   its first window (`inventoryRules.ts`, `hiddenFutureItem` and the
   arena half of `itemIndex`, which would say `holidayHow`), sold only
   in its window (`eventOnSale` in `DiceDemoScreen.tsx`, which asks only
   about dice today), refused as a prize except by its own cup
   (`resolveItem`'s battlefield branch).
4. For a cup to award it: `prize` in `HOLIDAYS` is a dice id today. It
   would become a `PrizeItem` (`{ kind, id }`), which `holidayCup`
   already passes on in that shape, and `awardsHolidayDice` would
   compare kind as well as id. One cup has one item prize, so a holiday
   with both a dice and a battlefield needs David to say which the cup
   pays; the other would be shelf only.
5. The battlefield itself is the real work: its own kit, jail, hazards,
   art and blurb, like any other (AGENTS.md, the season pass section),
   and a price no other item has.

Nothing saved changes: it would be owned under `arena:<id>` like any
coin battlefield.

### Not done, on purpose

- No version bump, changelog entry, news post or `changes` row: those
  belong to the release. A news post about the cups needs David's or
  Marc's yes first.
- Not seen on a phone. The pictures in the scratchpad
  (`life-proof/cups/`) are from the browser preview.
- The cup targets are not tuned against real play; see "Why these
  numbers".
