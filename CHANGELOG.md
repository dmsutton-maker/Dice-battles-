# Changelog

## v1.213.0 — 2026-12-24 · requested by David

David: "for any new dice you create if there is a way to add moving graphics of any kind like you did for the fire or the fish." The ten dice of Seasons 9 to 13 now also move on the dice itself. JS only. No news post.

### Added
- **Shimmer on the ten season dice** (`src/dice/shimmer.ts`): the accent colour of each (coral polyps, jellyfish bells, brass, gold, snow and so on) is lit by a slow wave or soft twinkle that runs on the board's clock. Slow, never a strobe, never strong enough to hide a colour. Not seen on a phone.

## v1.212.0 — 2026-12-24 · requested by David

Season 13, Fireside & Flurry (December 2027), built from the same ask
as v1.208.0. JS only. No news post.

### Added
- **Season 13, Fireside & Flurry (December 2027)**: the Fireside Lodge
  and Ski Slope battlefields, the Knit dice (gold row, level 12) and the
  Snowman dice (free row, level 20). Pass only, hidden until December.

## v1.211.0 — 2026-12-24 · requested by David

Season 12, Frontier & Fortune (November 2027), built from the same ask
as v1.208.0. JS only. No news post.

### Added
- **Season 12, Frontier & Fortune (November 2027)**: the Gold Mine and
  Frontier Town battlefields, the Nugget dice (gold row, level 12) and
  the Sheriff dice (free row, level 20). Pass only, hidden until
  November.

## v1.210.0 — 2026-12-24 · requested by David

Season 11, Harvest & Haunt (October 2027), built from the same ask as
v1.208.0. JS only. No news post.

### Added
- **Season 11, Harvest & Haunt (October 2027)**: the Pumpkin Patch and
  the Haunted Manor (the friendly kind: candles, bats and smiling
  ghosts) battlefields, the Scarecrow dice (gold row, level 12) and the
  Ghost dice (free row, level 20). Pass only, hidden until October.

## v1.209.0 — 2026-12-24 · requested by David

Season 10, Tick & Doodle (September 2027), built from the same ask as
v1.208.0. JS only. No news post.

### Added
- **Season 10, Tick & Doodle (September 2027)**: the Clock Tower and
  Crayon Valley battlefields, the Clockwork dice (gold row, level 12)
  and the Chalk dice (free row, level 20). The Crayon dice were already
  in the shop, so the free dice are a chalk blackboard instead. Pass
  only, hidden until September.

## v1.208.0 — 2026-12-24 · requested by David

David: "Think of ideas for seasons for the rest of 2027 and then build
the dice and arenas for them." This version builds August 2027, Season 9,
Reef & Deep. The rest of 2027 follows in later versions. JS only. No
news post.

### Added
- **Season 9, Reef & Deep (August 2027)**: the Sunken Galleon and the
  Kelp Forest battlefields, the Coral dice (gold row, level 12) and the
  Jellyfish dice (free row, level 20). All four are on the pass only and
  show nowhere before August.
- `src/arena/seasonKit.tsx`: a shared kit for season boards (wall spots,
  fused parts, and `Drifters`, instanced fish, bubbles and leaves that
  ride the scenery clock) so each new battlefield is mostly data.

## v1.207.0 — 2026-12-17 · requested by David

Treasure Map dice repainted: David, "I don't like the treasure map dice",
then picked the Bright Map from four options. JS only. No news post.
(v1.206.0 is taken by the Popcorn and Pancakes branches.)

### Changed (dice looks)
- **Treasure Map**: the same map (trail, red X, compass, mountains) on
  fresh cream paper, with only a faint scorch, heavier ink, and the
  teal sea cut back to a few patches. Colors stay clear of the face
  colors.

## v1.206.0 — 2026-12-16 · requested by David

David: "I don't like the look of the popcorn dice so give me new ones
and in all of them, make the popcorn more yellow like it has butter in
it." Shown three boards (cherry, teal and purple boxes) and chose the
cherry one ("Do row 2"). JS only. No news post.

### Changed (dice looks)
- **Popcorn**: the popcorn is buttered. The heap, the loose kernels and
  the kernels on the label went from a pale cream (#f6e7b4) to a butter
  gold (#f3c850, deeper butter #e0a21c in the hollows). It is as yellow
  as it can go: the nearest painted texel is 25.6 from the Yellow face,
  over the 24 the test holds. The cherry-and-cream box is unchanged.
- **Pancakes**: David, "I like the design of the pancakes themselves in
  the original but I don't like the design of the dice", then, of four
  cloths under the same stacks, "I like the mint one". The shell is now
  a pale mint gingham (`#bfe6dc`, ΔLab 60 from the Green face) with a
  stack in every corner; the blue cloth, the whipped cream and the
  blueberries are gone. The stack itself, the shelf card's plate and
  the blurb are unchanged.

## v1.205.0 — 2026-12-15 · requested by David

Three dice repainted after David looked at design boards. JS only,
runtime 4.0.0. No news post.

### Changed (dice looks)
- **Fireworks** ("Grand Finale"): a near-black night sky with glowing
  bursts in gold, pink, teal, violet and white, a soft glow that pulses
  as if lit from within and a finale burst on landing. Every side is a
  different sky (David: "make sure not every side is the same"); the
  one big pink ring round the color was replaced by corner bursts
  ("repaint the pink side to match the others"). Still hidden until the
  New Year shelf opens on 26 December, New York time.
- **Ladybug** ("On a Leaf", then "make the ladybug dice look higher
  quality"): a smooth lit green leaf with faint veins and clear dew
  drops, one or two glossy ladybugs per side, each side different.
  Blurb: "Ladybugs on a dewy leaf. Good luck!"
- **Pretzel** ("Pretzel Stand", David: "I like the pretzel stand one,
  do it"): golden, shaded pretzels with salt and soft shadows on a
  blue-and-white diamond cloth, one to three per side, each side
  different. Blurb: "Golden pretzels on a pretzel-stand cloth."

## v1.204.0 — 2026-12-15 · requested by David

David watched the new battlefields on his phone and listed what was
wrong with ten of them ("Fix the following things about the following
arenas ..."), then: "Make sure that the dice and arenas that are for
specific holidays or events get what they need like maybe a special
event cup to win it and make sure they are released on time". JS only,
runtime 4.0.0. No news post.

### Fixed (battlefield scenery)
- **Mini Golf:** the golfers hold a putter and putt side-on with a
  pendulum stroke; the log on the left hole is a whole hollow log.
- **Skate Park:** riders sit on the ramp, ledge and rail instead of
  sinking into them (the mini ramp is a gentler curve); each has a pace
  of their own that changes with where they are.
- **Hedge Maze:** the girl turns round before the corner pier and no
  longer touches the hedge; the rabbit slips out from under the near
  hedge and back under it instead of vanishing.
- **Campsite:** the owl flies between its stump, the two tents and the
  near corner logs, sometimes across the board; the raccoon now and then
  jumps on the table, takes a hot dog (really gone from the tray), runs
  off for 20 seconds and comes back.
- **Swimming Pool:** swimmers pass without overlapping; a kick wake that
  stays behind them; legs that kick; the child follows the slide.
- **Train Station:** two stops (the station and a halt), with passengers
  getting off and on at each; a lap is 60 s.
- **Construction Site:** the earth heaps shrink when dug and grow when
  tipped on, balancing over a lap.
- **Bowling Alley:** the hit spreads through the pins and each falls its
  own way, strikes and leaves varied; the kid walks back to the rack for
  the ball; the ball reaches the pins in 1.2 s; a turn is 15 s.
- **Treehouse:** the squirrel bounds smoothly with its tail following;
  every bird flies now and then.
- **Speedway:** a real race. Cars 55% of their old size, two abreast;
  five red lamps count down at the grid and the cars launch 15 s into
  the round; 10 laps, about fifteen passes, a winner drawn from the
  round's seed on the line at 1:45 (a 1:30 race); the gantry, the
  checkered line and the flag marshal are at the grid. New
  `src/arena/roundClock.ts` hands the battle clock and a seed to the
  scenery (both phones of a friend battle share them); on the home
  screen the show repeats on the plain clock.

### Added
- **Holiday cups** (`src/game/holidayCups.ts`): one for each holiday,
  live on the same New York days as its shelf, paying that holiday's
  dice (coins instead if owned): New Year's, Valentine's, St. Patrick's,
  Easter, Fourth of July, Halloween. Still two cups on screen at most:
  the week's cup and the holiday cup; a board cup yields for those days.
  `tests/holidayCups.test.ts` walks every day to the end of 2028.
  First: Fireworks and the New Year's Cup, 26 Dec 2026.

### Not checked
- None of the new motion has been seen moving: it was judged from
  frame-by-frame stills and tests. Speedway cars are small (about 26 by
  11 points on an iPhone 15).

## v1.203.0 — 2026-12-15 · found by the test suite

JS only, runtime 4.0.0. No news post.

### Fixed
- **Lotus dice: a petal could lie on the pit's water for a moment.** A
  falling petal is tipped, so its low end reaches the water before its
  middle, and one coming down across the pit's rim hung over it. About
  one throw in eighty over a pit; the pit test caught it now and then.
  Now a petal over the pit, or within half a petal of its rim, is gone
  when its low end reaches the surface (`src/dice/diceLotus.ts`). 6,000
  repeats of the pit test: none.

## v1.202.0 — 2026-12-15 · requested by David

David: "Add a way in the inventory and index to sort by rarity, when you
obtained them(just say obtained), or anything else like that. And make
sure you can do ascending or descending". JS only, runtime 4.0.0. No
news post.

### Added
- **Sorting in the Inventory**, on Mine and on the Index: Rarity,
  Obtained, Name, Price, each either way (an arrow button, with the
  direction in words underneath: "Rarest first", "Newest first", "A to
  Z", "Highest first"). Each tab remembers its choice on the phone.
  Defaults: Mine by Obtained, newest first; Index by Rarity, most common
  first (its old order). `src/game/inventorySort.ts`.
- Obtained follows the order things entered the wallet (the save format
  is unchanged); free starters, trophy-ladder items and real-money items
  have no recorded order and count as oldest. Unpriced items come after
  priced ones under Price.

## v1.201.0 — 2026-12-15 · requested by David

David, asked about the battlefield prices the overnight round forced:
"The prices are whatever you think they should be". JS only, runtime
4.0.0. No news post.

### Changed
- **Battlefield prices respaced.** The ladder rule is now "a step is
  never smaller than the one before" (it was "every step bigger than the
  last", which with 22 battlefields made Toy Room 7,025 and five
  Legendary). Now 1,250 to 5,400; Toy Room is back at 5,400; two
  Legendary (Rooftop City, Toy Room). Full table in
  `docs/mystery-boxes.md` ("The battlefield ladder, respaced").
  Box odds and prices unchanged.

## v1.200.0 — 2026-12-14 · requested by David

David, 14 Dec 2026: "I want you to make another 20 dice and 10 arenas.
Spend the next bunch of hours doing this. Also do whatever you need to
do to make the game better." Then: "Make most of these items available
now, but make some of them unobtainable now ... Make some special event
or holiday themed dice like new years or valentines day or any other
stuff like that". Built overnight while he slept; each item was built,
then reviewed and fixed by a second pass from its own pictures. JS only,
runtime 4.0.0. No news post (a post needs his or Marc's yes). Numbers:
`docs/mystery-boxes.md`; holidays: `docs/holiday-items.md`.

### Added
- **Ten coin-shop battlefields:** Bakery, Skate Park, Hedge Maze,
  Aquarium, Swimming Pool, Train Station, Construction Site, Bowling
  Alley, Arcade, Ice Rink. Each has its own floor, walls, jail, bump,
  pit, scenery and moving life.
- **Fifteen coin-shop dice:** Rubber Duck, Pretzel, Flamingo, Crayon,
  Avocado, Toy Blocks, Koala, Taco, Fox, Pancakes, Robot, Owl, and three
  with an effect: Penguin (frost), Ice Cream (sprinkles), Rocket
  (exhaust sparks).
- **Six holiday dice, and holiday items as a thing:** Fireworks (New
  Year's, Dec 26 to Jan 5), Sweetheart (Valentine's Day, Feb 1 to 14),
  Lucky Clover (St. Patrick's Day, Mar 8 to 17), Easter Egg (the 14 days
  ending Easter Monday), Stars (Fourth of July, Jun 27 to Jul 6), Pumpkin
  (Halloween, Oct 17 to 31). New York days, worked out on every phone
  alike (`src/game/holidays.ts`). A holiday dice is bought for coins from
  a LIMITED TIME shelf that exists only while its holiday is on; it is
  never in a box or Today's Six; it is hidden everywhere until its first
  holiday opens and listed in the Index for ever after.

### Changed
- **Final prices for all of it, and a longer battlefield ladder.** The
  coin shop is 60 dice and 22 battlefields. The ladder test wants every
  step bigger than the last, so with 22 rungs eleven existing battlefield
  prices moved (Treasure Beach 1,450 to 1,275 ... Toy Room 5,400 to
  7,025) and four changed rarity; three dice moved one slot (Leopard,
  Cactus, Sprinkles). Tables in `docs/mystery-boxes.md`. FOR DAVID: this
  made some battlefields cheaper and five Legendary; relaxing the rule
  would undo it.
- Box odds and prices are unchanged.

### Fixed (found by a read-through of the new Shop)
- A box sheet or the chest popup no longer comes back after a battle
  that started while it was open.
- The free chest no longer stays locked for days after the phone's clock
  is set forward and back; it unlocks at the next New York midnight.
- The Index no longer builds every card in one frame when reopened.
- "Buy for 5,400", not "5400". Long names fit on the sliding strip.
- A double tap on Confirm no longer skips the box opening.
- A battle invitation shows above an open box or chest.
- The free chest honors Reduce Motion.
- The Penguin's frost clears off a resting dice like other effects.
- Store text outside the game (`tools/google-play/google_play.py`,
  `store/app-review-reply-2.1b.txt`) gives the new pack sizes and the
  Shop as it is. `store/iap-review-screenshot.png` still needs a retake.

### Not checked
- Nothing here has run on a phone: ten new boards (five new pit shader
  modes, 24 to 31, and the Swimming Pool's own water shader), the new
  effects, the holiday shelf. Seen only in the software-rendered preview
  and measured by tests.

## v1.199.0 — 2026-12-14 · requested by David

David, 14 Dec 2026, after the Shop's coin prices went up: "adjust the
coin packs to give a little more". JS only, runtime 4.0.0. No news post.

### Changed
- **Coin packs give more for the same money:** Pouch 500 to 650 ($0.99),
  Chest 3,000 to 4,000 ($4.99), Vault 7,000 to 9,500 ($9.99). The
  starter pack gives 2,000 coins, up from 1,500. Prices in dollars are
  unchanged.

### Not checked
- The product names and descriptions typed into App Store Connect and
  Google Play cannot be read from this repo. If any of them states a
  coin amount, it has to be changed there by hand to match.

## v1.198.0 — 2026-12-14 · requested by David

David, 14 Dec 2026: "I want the dice and arenas to be gotten from mystery
boxes. Give every item in the game different rarities ... There should
also be 6 random dice/arenas available in the shop every day and the
prices should all be raised a decent bit." Then "Make another 10 dice and
4 arenas for the shop", "In the inventory tab there should be a sub-tab
... called Index", "Boxes should not give trophies. Box names should be:
wood box, silver box, and gold box ... The free chest should say jackpot
if you get the max payout", and "The free chest should have an animation
and sound effect and ... a slight glow ... The mystery boxes should have
a glow to them also and ... an opening animation." JS only, runtime
4.0.0. News post (major), read and approved by David in chat. Every
number: `docs/mystery-boxes.md`.

### Added
- **Mystery Boxes:** Wood Box (400), Silver Box (1,000), Gold Box
  (1,500). One prize each: a coin-shop dice or battlefield the player
  does not own, or coins. No trophies. The odds are shown ("What's
  inside") and equal the real odds; the prize is saved in one write
  before anything is shown. A box shakes, pops open and then the strip
  slides to the prize; a tap skips.
- **Rarities** on every item: Common, Rare, Epic, Legendary
  (`src/game/rarity.ts`).
- **Today's Six:** six coin-shop items a New York day, rarer ones less
  often (`src/game/dailySix.ts`). This replaces the full coin shelves.
- **Index** sub-tab in the Inventory: everything there is, unowned ones
  grayed out; unreleased seasons are not shown or counted anywhere.
- **Ten shop dice:** Dalmatian, Checkered Flag, Patchwork, Ladybug,
  Popcorn, Cactus, Sprinkles, Panda, Sushi, Treasure Map.
- **Four shop battlefields:** Mini Golf, Campsite, Treehouse, Speedway.
- **Glow** on the ready free chest and on each box; opening sounds for
  the chest (and a brighter one for its top prize) and the boxes.

### Changed
- **Coin prices raised**, roughly 40 to 60% (dice 350 to 2,250,
  battlefields 1,250 to 5,400; Treasure Beach, Candy Meadow and Glow
  Glade rose 24 to 35% so twelve battlefields fit a widening ladder).
- The free chest says "JACKPOT!" only for its biggest prize, read from
  its prize table rather than a fixed number.
- The real-money shelf is still last in the Shop.

### Not checked
- Nothing here has run on a phone: the animations, the glow on Android
  and the three new sounds have only been measured and seen as stills.
- Before the App Store or Google Play submission, the age-rating forms
  need "random items for purchase" answered Yes by David.

## v1.197.0 — 2026-12-14 · requested by David

David, 14 Dec 2026: "change die to say dice because die sounds too much
like die as in death. i would rather it not say die anywhere in the
game". JS only, runtime 4.0.0. No news post.

### Changed
- **The game never says "die".** Every message for dice falling in a pit
  ("Splash! A dice fell in the pond!", 44 of them) and one quest hint now
  say "dice". Code and comments still use the word; words on screen may
  not, and `tests/launchFixes.test.ts` holds that for the messages,
  blurbs, quests, reward text and the screens.

## v1.196.0 — 2026-12-14 · requested by David

David, 13 Dec 2026: "Build the seasons in the order that they are in and
so continue building the dice and arenas now", and of the finished four
seasons, 14 Dec: "do whatever you think is best and then put them into
the game". JS only, runtime 4.0.0. No news post. Everything here is
hidden until its month (`tests/shieldScale.test.ts`, `windWings.test.ts`,
`bambooBlossom.test.ts`, `bigTopBoardwalk.test.ts`).

### Added (hidden until their month)
- **Season 4, Shield & Scale (March 2027):** Jousting Field, Knight dice,
  Dragon dice (free row), Dragon's Peak.
- **Season 5, Wind & Wings (April):** Kite Hill, Kite dice, Butterfly
  dice (free row), Butterfly House.
- **Season 6, Bamboo & Blossom (May):** Panda Grove, Bamboo dice, Lotus
  dice (free row), Lotus Pond.
- **Season 8, Big Top & Boardwalk (July, after June's Sun & Moon):** Big
  Top, Big Top dice, Carousel dice (free row), Seaside Fair.
- Every item was built, reviewed by a second builder from their own
  pictures, and fixed. Every month from October 2026 to July 2027 now has
  its own season; August 2027 is the first with nothing built.

### Decided for David, who left the open calls to Claude
- Kite dice stay sky blue (the plan's white read as washed-out
  patchwork); Big Top dice stay raspberry (the plan's navy read as stars
  and stripes); the dragon's chin stays on the wall (its head was too
  small on the ground); Panda Grove keeps its raked gravel; Bamboo &
  Blossom is May and Big Top & Boardwalk is July.
- **Carousel dice ship as built** and read as fairground lights more than
  a carousel at phone size. It is July's free die; a redesign with bigger
  horses can go out any time before then.

### Not checked
- Nothing here has been seen on a phone. New shader work (the Dragon
  dice's view-angle shimmer, three pit modes, the pond and sea sheets, the
  carousel bulb chase) has only run in the browser preview.

## v1.195.0 — 2026-12-13 · requested by David

David, 13 Dec 2026, of Lighthouse Point: "the water and the arena floor
are not good"; then of the rework, "Darken the sea and tone down the
compass"; then "It's good, put it in". JS only, runtime 4.0.0. No news
post. Lighthouse Point is still hidden until 1 February 2027.

### Changed
- **Lighthouse Point's sea**: dark blue-green offshore, a deeper teal
  over the shelf, a band of surf round the shore and rocks. It was one
  flat grey slab with white scribbles.
- **Its floor**: warm oiled planks with a soft navy border and a compass
  rose that reads as paint worn into the deck. It was pale, striped and
  blotchy.
- Greener turf with a few flowers, a dimmer lighthouse beam across the
  board, and a new shop picture to match.

## v1.194.0 — 2026-12-13 · requested by David

David, 12 Dec 2026: "Work on the stuff for the next unbuilt season", and
on 13 Dec, of the pictures: "The dice look good and so does rainforest
falls. Put it into the game but obviously not available or viewable until
the gold pass for that season". JS only, runtime 4.0.0. No news post.

### Added (hidden until 1 February 2027)
- **Season 3, Rumble & Rain**, in `SEASONS` for `2027-02`: Lighthouse
  Point (Gold, level 6), the Thunder dice (Gold, 12), the Raindrop dice
  (free row, 20) and Rainforest Falls (Gold, 30). Each was built,
  reviewed from an independent reviewer's own pictures, and fixed. Nothing
  of it shows in the Shop, the collection or the pass before February
  (`tests/rumbleRain.test.ts`). March is now the first month with no
  season built.

### Known, to fix before February
- **David does not like Lighthouse Point**: "the water and the arena
  floor are not good". It ships hidden as it is and gets reworked.

## v1.193.0 — 2026-12-11 · requested by David

David, 11 Dec 2026, of v1.192.0: "I don't like the real money purchases
at the top because it feels like we're being money hungry, move them back
down". JS only, runtime 4.0.0. No news post.

### Changed
- **The Shop's WITH REAL MONEY shelf is back at the bottom**, below the
  dice and battlefields, exactly where it was before v1.192.0. The test
  now keeps it there.

## v1.192.0 — 2026-12-11 · requested by David

David, 11 Dec 2026, from the launch plan ("Three fixes so new players
stick around"), asking for everything in it to be done. JS only, runtime
4.0.0. No news post.

### Changed
- **Easy's computer rival rolls every 3 seconds instead of 2.** A
  simulation with the game's own physics gave a slow tapper (a
  five-year-old, a grandparent) only a third of Easy games. Medium and
  Hard keep the human 2-second pace, so online play and friend battles
  are untouched. The Easy cups get easier with it.
- **A player Game Center has not named can type a name** (every Android
  player, and an iPhone not signed into Game Center). Friends tab, new
  YOUR NAME card, "Change name". Checked by `src/game/nameFilter.ts`:
  2 to 16 letters, digits, spaces and `.'-`, and a short list of words a
  family game should not show, with the usual disguises (5h1t, s.h.i.t)
  undone. The server still only trims names (`hq/` deploys are on hold),
  so the filter lives in the game for now.
- **The Shop's WITH REAL MONEY shelf is under the free chest**, above
  the dice and battlefields. It was last on the page, and App Review
  could not find the purchases.

### Store listing (not in this update)
- `store/subtitle.txt` is "Family board game, 2 players" and
  `store/keywords.txt` drops the words now in the name or subtitle for
  ones families search. They go live with the next App Store version.

## v1.191.0 — 2026-12-11 · requested by David

David, 11 Dec 2026, of v1.189.0 on his phone: "In split screen, both
players cannot throw at the same time". JS only, runtime 4.0.0. No news
post.

### Fixed
- **Split screen: a tap throws again, and both players can throw at
  once.** v1.189.0 moved the touch handling from one handler per half to
  one for the whole screen, and proved it in a browser. On a phone it was
  WORSE than before, for three reasons a browser does not show:
  1. **The view over each board was not really there.** It had no props
     but a position, and React Native leaves such a view out on a phone
     ("view flattening"). The touch fell through to the 3D canvas, whose
     own touch layer claims every touch before anything above it is asked
     (r3f's `onStartShouldSetPanResponderCapture`). The screen only got a
     touch once the finger had moved, so a clean tap threw nothing. The
     view is `collapsable={false}` now, and the canvas's touch layer is
     off (`pointerEvents="none"`): nothing in the scene is tapped.
  2. **Two fingers in one event.** A phone reports two fingers that land
     or lift in the same instant as ONE event, with both in
     `changedTouches` and only the first in the top-level fields
     (`TouchEventEmitter.cpp`). The handlers read the top level, so the
     second finger was never seen. They walk `changedTouches` now.
  3. **The same event twice.** It is delivered once for each view a
     changed finger is on. A repeat is ignored.
- The browser stand-in now has the canvas's touch layer in it
  (`tools/screen-preview/split-touch.tsx`, `?mode=v189`) and shows the
  failure David saw: v1.189.0, 0 throws from clean taps; this version,
  every one, including two fingers down and up in the same instant.

### Not proved
- Still not seen on a phone by anybody but David, and the first fix was
  "proved" in a browser too. The difference this time is that the browser
  stand-in reproduces the failure before it shows the fix.

## v1.190.0 — 2026-12-10 · requested by David

David, 10 Dec 2026: "Get rid of the white background behind the logo on
the startup screen". JS and one small picture, runtime 4.0.0. No news post.

### Changed
- **The white card behind "A game by Paper Ship Studio" on the loading
  screen is gone.** The words and the ship sit straight on the blue.
- The ship there is the studio's REVERSED mark, the one drawn for dark
  backgrounds: a paper-white hull and the same cyan sail
  (`assets/logo/ship-light.png`, made from `ship.png` with only the ink
  changed; the colours are the ones in hq's `Logo.tsx`). The ink-hulled
  ship would have vanished into the blue.

### Not changed, and why
- For the first instant of a launch, before the game's own code is
  running, the screen is still the old cream with the logo on it. That
  picture is in app.json, which is inside the installed app, so it only
  changes with a new build (STATE.md, "Still the old paper colour"). The
  loading screen starts in that cream and glides to blue in under half a
  second so there is no flash between the two.

## v1.189.0 — 2026-12-10 · requested by David

David, 10 Dec 2026: "Make sure everything from every design to every
sentence to every mechanic is the best it can be. I don't want anything to
look like it was made by AI and I want it to look like it was made by a
human, so try not to really do too much of your signature Claude style for
designs". JS, one font file and its licence; runtime 4.0.0. No news post.

Every screen was drawn and looked at, and three separate read-throughs
were made of the battle rules, of coins and progression, and of whether
each sentence a player reads is true. What follows is what was changed.
What was found and NOT changed, because it is David's to decide, is in
STATE.md under "Found on 10 Dec 2026, waiting on David".

### Design
- **The game has its own lettering: Lilita One**, for titles, buttons and
  numbers. Until now every word was the phone's own font at its heaviest,
  which is what an app looks like before anybody has picked a typeface.
  Sentences stay in the phone's font, and so do the battle clock (the new
  face's digits are uneven widths and the time would jitter) and anything
  under 13 points. Chosen from seven drawn side by side in the game's
  colours. SIL Open Font License; the file is unmodified.
- It is loaded through a native module every Expo build contains, looked
  up the way that returns null if it is missing (`src/ui/gameFont.ts`),
  and added to a word only once it has really loaded (`src/ui/Text.tsx`,
  which every screen now uses). A phone that cannot load it draws
  everything exactly as before. `GAME_FONT_ON = false` turns it off.
- **Records is a score sheet, not a dashboard.** Fourteen big-number tiles
  in four grids became two ruled cards: what you hold, and battles WON
  and PLAYED by difficulty and by mode. Same numbers.
- **The menus stopped explaining themselves.** Gone: "Tap to see" under
  every Inventory card, the sentence under each Inventory and Shop
  heading, "The next season starts on the 1st", the ladder's
  instructions. A cup card said its rule three times (line, blurb,
  button); the blurbs are now the one thing the card did not already say
  ("No second chances!").

### Mechanics
- **Pausing no longer beats the rival.** The battle menu stopped the
  rival and the clock while dice already thrown went on tumbling and
  counted, and every Resume gave the rival a fresh two-second wait. Throw,
  menu, resume, throw won any battle and any cup. Now the pause waits for
  your dice to land, and the rival's wait carries across a pause.
- **Walking out of a battle pays nothing.** Leave was an ordinary loss,
  which pays coins and XP, so starting a Hard battle and leaving in the
  countdown was the fastest way to earn both (the whole pass in about an
  hour). It still costs the trophies and ends a cup run and a winning
  streak; it earns no coins, no XP and is not a battle played for today's
  quest. The Leave question says so.
- **Ladder items are kept once won.** They unlocked against the trophies
  held right now, so one loss just above a rung locked the item again,
  swapped the dice you had on for plain ones, and the next win announced
  "NEW REWARD UNLOCKED" for the same thing. They now unlock against the
  most trophies ever held (`best` in progress.ts). The league shown still
  follows current trophies; the trophy code still steps down.
- **Split screen: each finger is its own.** Each half had its own touch
  handler and React Native lets one view answer at a time, so a thumb
  resting on one half locked the other player out, and two fast tappers
  swallowed each other's throws. One handler now follows every finger by
  its id (`src/game/splitTouch.ts`). Proved with simulated two-finger
  touches in a browser (`tools/screen-preview/split-touch-run.js`): old,
  the other player got 0 of 3 throws; new, 3 of 3. Not yet on a phone.
- **Result buttons wait 0.7 s.** Play again, Home and the difficulty chips
  came up live under fingers still tapping to roll.
- A die fished out of the pit is no longer put down inside the other die
  (about one in ten, and they flew apart). The target spot (TestFlight)
  credited the wrong die when the dice had crossed. A second Gauntlet win
  said "you got coins for it instead" and paid none; it pays 1,000.

### Sentences that were not true
- Restore said the account "hasn't bought anything" when everything was
  already on the phone. The shop said "You need a newer version" when it
  was only offline. "Works on all your devices" (it needs Restore there).
  "We don't store anything personal" (we store a name and progress).
  "the only way to win the Amethyst dice" (a board cup can offer it).
  "Looks like you've played before on another iPhone" (it may be the same
  one, or a brother's). "It stays with this phone" (it can move with
  iCloud). "coins at every level" (27 of 30; it now gives the count).
  "A rating on the App Store" on Android.
- How to play now mentions the 2:30 clock.
- A friendly battle's result no longer prints "+0 trophies".
- The server's log notes ("cannot request from friends", "friend list is
  full") reached players as written; they are sentences now
  (`src/game/serverWords.ts`).
- "1 trophies", "1 more coins to go"; dates read "Nov 4"; "No more ads is
  yours." is "Ads are off for good."; the friend-battle picker called its
  difficulty row BATTLEFIELD.

### Tests
- `tests/polish.test.ts`, 34 new. Eleven older tests quoted lines that
  changed and quote the new ones.

## v1.188.0 — 2026-12-09 · requested by David

David, 9 Dec 2026: "Make all the words in the game look less like
typical Claude and more human". JS only, runtime 4.0.0. No news post.

### Changed
- **Every sentence a player reads was gone through and most were
  rewritten.** The old text was correct and stiff: long dashes joining two
  thoughts, "cannot" and "did not" where a person says "can't" and
  "didn't", British turns ("round", "straight away", "purse", "a draw",
  "whenever you like"), and a habit of explaining itself. The new text is
  short, American, and says one thing at a time.
- No long dashes are left in anything a player sees. Callouts are two
  short sentences now: "Blue rescued! One more to win!", "Marc freed
  Blue. You're falling behind!", "Oh no! Sir Rollsalot wins!".
- How to play: all seven pages reworded ("Roll the same color on BOTH
  dice and that prisoner goes free.").
- The ten cup blurbs say the rule first: "Win 5 Color Rush battles in a
  row on Medium. The easiest cup. Still not easy!"
- The Shop's restore button is **Restore purchases** (it was "Bought
  before? Put it back"), and the two places that point at it say so.
  Money messages: "That didn't go through. You haven't been charged."
- Friends, Records, Cups, Inventory, News, the season pass, quests, the
  battle menu, matchmaking, the bug report and the crash screen: the same
  treatment. "YOUR CUPBOARD" is "YOUR COLLECTION"; the two-player tie
  says "It's a tie!".
- The line under the name on the loading screen is "Match the dice. Free
  the prisoners!" (it was "Colors, not numbers").
- Three item blurbs that all ended "... and all" no longer do.

### Not changed
- Names: modes, dice, battlefields, cups, seasons, rivals.
- "SEARCHING FOR AN OPPONENT", which is Marc's wording.
- The typeface. It is still the phone's own; a drawn one needs a build.
- News posts, the App Store listing and the website.
- What anything does. Sixteen tests quoted old sentences and now quote
  the new ones; nothing else in them moved.

## v1.187.0 — 2026-12-09 · requested by David

David, 9 Dec 2026, of the free chest: "Make the chest look more 3d and
less AI". JS and six pictures, runtime 4.0.0. No news post.

### Changed
- **The chest is a real 3D model now, not a flat drawing.** The first one
  was made of Views: a brown box, two yellow stripes and a question mark,
  which is what every generated "mystery box" looks like. This one is
  built the way the battlefields are, from solid pieces under light
  (`tools/chest-art/entry.ts`, new): planked wood with grain and knots, a
  barrel lid hung on a hinge, brass straps, corner caps and rivets, a lock
  plate with a keyhole, and a heap of gold inside with a light in it.
- It is drawn to six pictures from one fixed view (`assets/chest/`): shut,
  three steps of the lid going up, open and full, and open and empty. The
  game steps through them on the third tap, so the lid really swings; the
  coins then fly out of the open mouth as before. Pictures and not a live
  model, because a second GL canvas over the Shop for one chest would cost
  every phone a good deal for very little.
- The Shop card shows it shut when a chest is ready and standing open and
  empty after it has been opened.
- No question mark. `src/ui/ChestArt.tsx` is the pictures now.

### Cost
- Six PNGs of about 100 KB each, 0.68 MB in all. Cut to 256 colours they
  would be a fifth of that, with rings in the shadow and inside the lid,
  so they are left in full colour.
- Rendered in a browser; not seen on a phone before shipping.

## v1.186.0 — 2026-12-09 · requested by David

David, 9 Dec 2026, on the free chest of v1.185.0, which counted 24 hours
from the last opening: "No it should be from midnight est". JS only,
runtime 4.0.0. No news post.

### Changed
- **The free chest is one a day, and the day turns at midnight in New
  York**, the same day the quests and the cups keep (`easternTime.ts`),
  daylight saving included and the same on every phone wherever it is.
  Open one at 11 PM New York time and the next is ready an hour later;
  open one at a minute past midnight and the next is nearly a day away.
  The Shop card counts down to that midnight. `chestWait`, `chestDay`,
  `nextChestMidnight` in `src/game/dailyChest.ts`.
- A chest opened under v1.185.0 carries over: the saved time is the same
  field, read by the new rule.
- **A clock set back opens nothing.** With days rather than hours, a clock
  set back a day would have made "today" a different day from the one
  written down and opened the chest again, as often as the clock was
  moved. A time of opening that is still in the future is read as "just
  now", so it waits for midnight and never longer.

### Tests
- `tests/dailyChest.test.ts`: the timing suite rewritten for the New York
  day: ready at midnight and not before, an hour before and a minute after
  midnight, summer and winter, the 23 and 25 hour days when the clocks
  change, and the clock set back.

## v1.185.0 — 2026-12-09 · requested by David

David, 9 Dec 2026, after a first look at v1.184.0 on his phone: "Fix the
game name at the top of the Home Screen and just give it a black outline.
Whenever I click on the background of the Home Screen it tries to load me
into a battle but I don't want that. You can do the blue background on the
bottom, I just wanted the icons to be what they were before and in color.
Add a free coins thing at the top of the shop ... every 24 hours ... 25
coins, 50 coins, 75 coins, 100 coins, or 250 coins with the bigger amounts
getting increasingly more rare and 250 coins being only like 1 percent
chance. You should have to click on a mystery chest and tap the chest a
few times ... on the third tap it opens and spews out the amount of coins
that you won." JS only, runtime 4.0.0. No news post.

### Fixed
- **A tap on the picture behind the home screen no longer starts a
  battle.** The board's gesture layer had always started one on any touch
  in the home phase ("tap anywhere to play"); it could not be reached
  while a solid page covered the board, and v1.184.0 took the page away.
  The line is gone, and the home screen now keeps its own touches
  (`HomeMenu.tsx`: a view with nothing to draw is flattened away by React
  Native, and the touch went straight through it). Only BATTLE! starts a
  battle.
- **The game's name is white with a plain black outline, and straight.**
  It was drawn as nine copies that each shrank themselves to fit; on a
  phone they did not agree on a size and the name came out smeared, which
  a browser render did not show. Every copy is now given one size, worked
  out from the screen's width, and the dark-blue drop under it is gone.

### Changed
- **The bottom bar is blue**, with the same icons in the same colours. The
  line each is drawn in is ink on the gold tile of the tab you are on and
  white on the blue, where ink cannot be seen (the Cups bracket is nothing
  but line and vanished altogether in a test render).

### Added
- **Free coins: a mystery chest at the top of the Shop, once every 24
  hours.** Tap the card, then tap the chest: the first two taps shake it,
  the third opens it and the coins fly out, with the amount underneath.
  `src/game/dailyChest.ts` (the rules), `src/demo/DailyChest.tsx` (the card
  and the chest's own screen), `src/ui/ChestArt.tsx` (the drawing).
- What is in it, in chances out of a hundred: **25 coins 50, 50 coins 30,
  75 coins 14, 100 coins 5, 250 coins 1.** An average chest is 45.5 coins,
  about a fifth of the cheapest die.
- The coins are in the wallet and the time is saved the instant it opens,
  so closing the game during the animation loses nothing and wins nothing
  twice. Between chests the card shows the chest standing open and "Next
  chest in 5h 12m". A clock set back never asks for more than a day.
- It is free and cannot be bought, sped up or re-rolled, with coins or
  money, and a test holds that: a paid chest of random size is a loot box.
- The time of the last chest is kept on the phone only, not in the server
  backup, so a reinstall has a chest ready straight away.

### Tests
- `tests/dailyChest.test.ts` (new): the five prizes and their odds, every
  boundary of the roll, 200,000 seeded chests against the written shares,
  the 24 hours, the clock set back, paying exactly once, three taps, top
  of the Shop, nothing for sale; and the two home-screen fixes.
- Not seen on a phone before shipping: rendered in a browser, the chest
  included (shut, shaken, open with the coins out).

## v1.184.0 — 2026-12-09 · requested by David

David, 8 Dec 2026: "Make the UI look less AI and more like it was made by a
human. There's a style that people have begun to recognize as being made by
AI and I want it to look human." He was shown three directions as mock-ups
and chose the first: "Build A. Make the background be whatever dice and
arena you have selected and make a couple different scenes or positions
that the dice can be in. Keep the icons and their colors we already have at
the bottom. Keep the coin, trophy, and game mode icons we already have."
JS and assets, runtime 4.0.0. No news post.

### Changed: the look ("Game Night", replacing Paper & Ink)
- **No cream, no black outline, no hard black shadow, no burnt-orange
  button.** That combination, on every box, was the look he meant. The
  ground is a deep blue; a card or a button has a LIP (a thicker bottom
  edge in a darker shade of its own colour) instead of an outline; the one
  loud button is green and says BATTLE! `src/ui/theme.ts` is still the only
  place a colour is decided, and `Card.tsx` still carries the shape.
- **Cards stay white with dark text**, on purpose: every icon is drawn in
  ink for a light background, and David asked for the icons to stay. So the
  bottom bar, the trophy and coin pills and the mode tiles are light, and
  no icon was redrawn or recoloured.
- **Page names are white capitals with a hard blue edge** (SHOP, CUPS);
  headings on a page are white; the small spaced-out capital labels are
  gone or set as ordinary headings.
- **The paragraphs of explanation are a line each.** The Shop's three
  became "Dice and battlefields change the look, never the luck." and two
  one-liners; the Inventory and Cups notes the same. David was told this
  with the mock-ups.

### Changed: the home screen
- **The home screen is the board.** The equipped battlefield and the
  equipped dice are drawn live behind the Battle tab, the way the board
  draws between rolls (twenty frames a second, on demand). The controls are
  on a solid panel that rises from the bottom; the game's name is outlined
  so it reads over any battlefield. `src/demo/HomeMenu.tsx`.
- **Five arrangements of the dice** (side by side, stacked, one tipped up
  against the other, apart, two diamonds), a different one each time you
  come home or back to the tab, each die showing a face picked at random,
  set down clear of that round's hill and pond. `src/game/menuScenes.ts`.
  Behind the menu the dice are drawn half as big again and the picture is
  slid down the screen clear of the name (`menuCamera`); both are undone
  before a preview or a battle, which start from the usual spots.
- Modes are four tiles in a row; the trophy stakes are on the BATTLE!
  button; "2 Players" is the blue button beside it; the next rung of the
  ladder is a bar with a count ("Next: Gold Dice 23 / 40").
- **This reverses David's own call of 24 Aug 2026** (a solid home page,
  after a pale wash over the board "made the home screen read as
  transparent"). Nothing here is a wash: every word is on the solid panel
  or outlined.

### Changed: elsewhere
- The screen after a battle is a dark wash with white words (it was a
  paper one with dark words); 0.72 thick, which keeps white readable over
  a board as pale as snow.
- The launch card starts in the native splash's colour and glides to blue
  in under half a second. The native splash, the root view and the Android
  icon background are in the binary and stay the old paper colour until
  the next build (`NATIVE_GROUND`); at that build make all three the
  ground colour.
- The status bar's clock and battery turn white over a dark page or a
  dark battlefield.

### Cost and limits
- The board now draws while the home screen is up, where it used to stop.
  Twenty frames a second, not sixty, and only on the Battle tab.
- Still the phone's own typeface. A display face needs a font loaded by
  native code and has to be proved on a real phone first.
- **The six App Store and Google Play screenshots show the old menus** in
  three of them. They need redoing before the next submission.
- Checked by rendering the real screens in a browser
  (`tools/screen-preview/look.tsx`, new) and the board with the home
  camera and dice (`tools/arena-preview`, `?menu=`), on eight battlefields.
  Not seen on a phone before shipping. Roll back with
  `eas update:republish` of group `6149c83b` (v1.183.0).

### Tests
- `tests/look.test.ts` (new): nothing bordered in ink, nothing painted the
  old paper colour, every text and ground pair the theme offers at 4.5:1,
  the icons still ink on light surfaces.
- `tests/menuScenes.test.ts` (new): every arrangement whole, inside the
  walls, clear of the hazards, never the same twice running, and never
  thrown from.
- The tests that held the old look now hold the new one: the home screen,
  the result glass, the reserved lines, the launch colours.

## v1.183.0 — 2026-12-08 · requested by David

David, 8 Dec 2026: "Make sure all the songs fit the game length". The three
battle tracks were loops of 42, 45 and 51 seconds; a battle lasts up to two
and a half minutes, so a song came round three and a half times and was cut
off wherever the clock found it. JS and assets, runtime 4.0.0. No news post.

### Changed
- **Each battle song is now one piece exactly as long as a battle (2:30)**,
  with an intro, the same tunes, a quieter middle and a real ending. Nothing
  new was composed: every section is one the family already chose, and the
  thin ones are a section with instruments taken out. Pixel Rush is 100 bars
  at 160 BPM, Brass Chase 84 bars at 134.4 (it was 132), Neon Sprint 94 bars
  at 150.4 (it was 150). The built-up ("hot") render of each is the same
  length, bar for bar. `tools/music/tracks.py`, `BATTLE_SECONDS`.
- **The song keeps step with the battle clock.** It starts as "BATTLE!"
  comes up, stops when the clock is stopped (the battle menu, the phone put
  away) and carries on from the same place, and its last chord lands about
  three seconds before 0:00. It no longer loops. `setBattleMusicClock` in
  `src/audio/sounds.ts`, `clockElapsed` in `battleTimer.ts`, called where
  each screen runs its clock.
- **The search for an opponent keeps the lobby music**, and the countdown has
  only the announcer; before, the battle song started as soon as Battle was
  tapped.
- Mastering is one gain for the whole file plus a limiter (`master.sh`),
  not ffmpeg's one-pass `loudnorm`, which would have pulled the intro and
  the quiet middle up to match the rest.

### Cost
- Three and a half times as much music. The six battle files are encoded
  at 48 kbps (was 64) to limit that: all the sound is now 6.5 MB, 3.3 MB
  more than before. The download-size test's limits were moved to match and
  say why (`tests/downloadSize.test.ts`); David's 23 Oct "make the game
  download smaller" got it down from 7.4 MB.
- Not heard on a phone before shipping: checked by measurement only (exact
  length, loudness by section, no silent gaps, the hot render aligned).

## v1.182.0 — 2026-12-08 · requested by David

Both v1.181.0 updates, together. Two sessions each called their update
v1.181.0: the scoreboard fix (published 3 Dec) and the TestFlight-only
target spot (published 8 Dec from the main branch, which did not have the
scoreboard fix yet). The second update replaced the first on every phone,
so the menu circle sat on the score name again. This update has both: the
scoreboard keeps clear of the menu button for everyone, and the target
spot stays switched on only in a TestFlight build. No news post.

## v1.181.0 (second use of the number) — 2026-12-08 · requested by David

Published from the main branch, which did not have the scoreboard fix
(the v1.181.0 entry below) yet, so for a short while it took that fix back
off every phone. v1.182.0 carries both.

David, 3 Dec 2026, from friends' feedback: "there's no skill in the game
and a game that's entirely luck gets boring". 8 Dec 2026: "Build the target
spot idea just for TestFlight". JS, runtime 4.0.0. **The App Store game is
unchanged**: everything here is switched on only in a build on the new
`testflight` channel (build profile `testflight` in eas.json). No news post.

### Added (TestFlight build only)
- **The target spot.** A glowing ring on the battlefield, ahead of the dice.
  A die that comes to rest with its centre inside it is wild: it copies
  the other die's colour when that colour helps you (never a colour that is
  already free, so it cannot send a prisoner back in Ultimate), and two
  dice in the ring become a colour you still need. The ring moves to a new
  spot after every throw. Against the computer and in practice only, never
  in a battle with a person. `src/game/targetSpot.ts` (rules),
  `src/game/testflight.ts` (the gate, `Updates.channel === 'testflight'`),
  ring sizes in `tuning.ts` (`targetSpot`), `tests/targetSpot.test.ts`.
- Measured with the game's own physics before shipping: a plain tap lands a
  die in the ring about 4% of the time, a well-aimed swipe about 37%.
## v1.181.0 — 2026-12-03 · requested by David

David, from the App Store download, 3 Dec 2026: "Look how the menu circle
is blocking the score name. And it's worse if someone had magnification
on the phone." The first OTA update after launch on both stores. No news
post.

### Fixed
- **The battle scoreboard no longer runs under the round menu button.**
  It was centred on the screen while the menu button sat at the left of
  the same row, with nothing keeping them apart, so "YOU" was hidden on
  an ordinary phone, and with Display Zoom or larger text the score went
  under the button and the opponent's dots ran off the right edge. Now
  (`src/game/scoreboardFit.ts`) the bar is measured, stays centred
  wherever it fits clear of the button (most phones look exactly as
  before), and otherwise starts just right of the button and shrinks as
  a whole to fit the screen, never below 60%.
  `tests/scoreboardFit.test.ts` checks every iPhone width from 320pt
  (Zoomed) to 440pt with bars up to 440pt wide.

## v1.180.0 — 2026-11-16 · requested by David

David created the Android app in AdMob for the Google Play release ("lets
get the android app going"). JS: Android's own interstitial unit; native:
the Android AdMob App ID (needs the Android build, which follows). iPhone
unchanged. No news post.

### Changed (Android only)
- **Android adverts are switched on** with the Android app's own
  interstitial unit (`ca-app-pub-5310885665976703/5651954259`), the same
  rule as iPhone: one after every third finished game, child-directed,
  non-personalised, G-rated. The Android AdMob App ID
  (`ca-app-pub-5310885665976703~1904280939`) replaces Google's test id in
  `app.json`. Both are public ids, compiled into every copy of the app.
- The Android build lets Kotlin read Google's ads SDK 25.4, which was built
  with a newer Kotlin (`plugins/withKotlinSkipMetadataCheck.js`, the
  compiler's `-Xskip-metadata-version-check`; raising Kotlin through
  expo-build-properties did not reach the compiler and was taken back out),
  and blocks the advertising-ID and microphone permissions (Google Play's
  Families policy).

## v1.179.0 — 2026-11-16 · requested by David

David, 16 Nov 2026, once Google Play was verified: "lets get the android
app going". The game had only ever been played on iPhone; this makes the
JavaScript ready for the first Google Play build. JS only, runtime 4.0.0,
and nothing changes on iPhone. No news post.

### Changed (Android only)
- **Adverts**: Android gets its own interstitial unit
  (`ANDROID_INTERSTITIAL_AD_UNIT_ID`, empty until the Android app exists in
  AdMob). Until then Android shows no adverts at all, never Google's test
  ones in front of real players. The child-directed, non-personalised,
  G-rated request flags are unchanged.
- **Rate Dice Battles** opens the game's Google Play page on Android
  (`reviewUrlFor`).
- **The Gold Pass is consumed on Android** after it is granted. Google will
  not sell a one-time product again while it is still owned, and the pass
  is bought afresh each season. On iPhone it stays a non-renewing
  subscription, as before.
- The Shop's "Nothing to put back" says "This Google account" on Android.
- **Hidden on Android**: "Tell me about updates" (needs Firebase, not yet
  set up) and "More from Paper Ship Studio" (Vector Faces is an Apple Watch
  app). Game Center, iCloud and the keychain were already iPhone-only.
- `src/game/platform.ts` (which phone this is, with a test seam);
  `tests/android.test.ts`.

## v1.178.0 — 2026-11-13 · requested by David

David, 13 Nov 2026, in the Vector Faces chat and then here: "build the
Vector Faces link". JS only, runtime 4.0.0. No news post.

### Added
- **"More from Paper Ship Studio" in Settings**, under "Rate Dice Battles":
  one quiet row naming Vector Faces, the family's Apple Watch app ("glowing
  clock faces that move"). Tapping it asks a grown-up first, a times-table
  sum from 6 × 6 to 9 × 9 typed on the number pad; a wrong answer gets a
  fresh sum. Only the right answer opens Vector Faces on the App Store
  (`Linking`, https URL, no native module). Not an advert: the ad after
  every third finished game is unchanged, and the row never appears during
  or between games, as a pop-up, badge or News post. No price is shown.
  `src/game/moreFromStudio.ts` (rules), `src/demo/MoreFromStudio.tsx`
  (row), `tests/moreFromStudio.test.ts`. The answer box scrolls clear of
  the keyboard the same way the secret-code box does.

## v1.177.0 — 2026-11-09 · requested by David

David, 9 Nov 2026, the final pass before the App Store submission: "Run
final test ... Memory and leaks. File size and bloating. Security ...
Check for any duplicate code or AI slop or old junk code that's no
longer needed ... Fix everything you can in the game and on App Store
Connect." Five audits (website, game copy, dead code, rendering and
music, memory) ran on Fable; this is everything they fixed. JS only,
runtime 4.0.0. No news post.

### Fixed
- **The Twinkle Market leaked one small GPU texture per battle**: the
  string-light glow was built fresh for every battle and never freed. It
  now comes from the app-wide texture cache like every other painted
  picture (`marketLife.tsx`). `tests/memory.test.ts` (new) checks that
  no component builds its own `DataTexture` outside the cache, that
  painting every die twice adds nothing the second time, and measures
  the cache's size.
- **Copy, before Apple reads it**: the Gold Pass card says "This
  season's extra prizes" (Season 1 runs three months, not one); the
  words that point at Restore everywhere say exactly what the Shop's
  link says, "Bought before? Put it back", and where it is (the bottom
  of the Shop); American spellings throughout the game's own text.

### Removed
- Code nothing called any more: `flagstoneTexture.ts` and nine exports
  left behind by earlier redraws; the old single `assets/icon.png`
  (the light, dark and tinted icons replaced it).

### Website (deployed with this release)
- Security headers on every page (frame denial, content-type sniffing
  off, referrer policy, permissions policy); `/hq` redirects to the
  sign-in; no API reply ever carries the database's own error text.
- One shared HQ-token check (`hqToken.ts`) instead of three copies.
- Canonical and link-preview cards on every page, a `favicon.ico`,
  AA text contrast and 44 px tap targets.
- Next.js and sharp patched (0 advisories); indexes on the two columns
  the game polls (`battles.b_id`, `friendships.other_id`);
  `schema.sql` gains `player_saves` to match the live database.

## v1.176.0 — 2026-11-09 · requested by David

David, 8 Nov 2026: "Do the village globe but put the houses and trees on
the design at the corners of the dice where there's the most room." JS
only, runtime 4.0.0. No news post (David or Marc to approve one first).

### Added
- **The Snow Globe dice**, Season 1's free-row die at level 20 (`snowglobe`,
  `pass: true`): pale blue glass with a winter village inside, a cottage or
  a fir tree in every corner of every face (patterns.ts `snowglobe`, scenes
  placed as four fixed corner stickers per face), snow drifted into the
  edges, a brass stand round each colour. Effect `diceSnowGlobe.ts`: snow
  swirling round the glass while rolling (`Kind.Flake`, 22), a flurry that
  settles where it lands, flakes drifting down the sides at rest, bubbles
  in the moat. Tuning `snowglobe`, card paint `paintSnowGlobe`, blurb and
  reward text. Everyone already past level 20 is paid it on their next
  battle (table-change rule). `tests/sugarSnow.test.ts` checks the scenes
  sit in every corner, clear of the stand and the edges, and the snow
  never lies over the top face.

### Changed
- **The Twinkle Market's floor is warm brick** laid in a woven pattern with
  snow in the joints and lamplight near the walls, David's pick of four
  rendered trials (snow with sleigh tracks, brick, frozen lake, boardwalk):
  "I like the brick one". `marketBrick` replaces `marketCobbles` in
  groundTexture.ts; the surround (trampled snow, lamplight pools) is as it
  was. arenaShape's `stringLights` floor fingerprint re-pinned.

## v1.175.0 — 2026-11-08 · requested by David

David, 8 Nov 2026: "completely delete the bauble dice because i have no idea
what that even is", and "the people in twinkle market walk through the
surrounding objects so make them go around them". JS only, runtime 4.0.0.
No news post.

### Removed
- **The Bauble dice**: skin, pattern (`bauble` in patterns.ts), effect
  (`diceBauble.ts`, the `Glitter` particle kind), tuning, blurb, card paint
  and reward text. Season 1's level 20 on the free row is EMPTY until David
  picks its replacement (ideas rendered for him; `SEASONS` comment). It pays
  trophies like any even level meanwhile, and the table-change rule pays the
  new die to everyone already past 20 the day it arrives. A save that
  already holds `bauble` in its wallet is harmless: unknown ids fall back to
  Ivory on read and never show.

### Fixed
- **Twinkle Market shoppers walk round the stalls, parcels and lantern
  posts** instead of through them (`src/arena/marketPath.ts`): a closed
  route built from the theme's own prop list, stepping out round each prop,
  and across the far band between the wall and the trees rather than
  through them. The two props nearest the camera are now the lantern posts
  (the stall and parcels swapped to the far end), because a stall there
  pushed the detour out of an iPhone 15's frame. `tests/sugarSnow.test.ts`
  walks the route against every prop, the tray and both phone frames.

## v1.174.0 — 2026-11-08 · requested by David

David, 8 Nov 2026, on the v1.173.0 What's new popup: "Don't put back end
updates that are just for us in the news ... before each launch run the
what's new text in front of me or Marc." Then: "Clear the news tab and then
automatically clear any future news items older than one month." JS only,
runtime 4.0.0.

### Changed
- **The News tab is empty.** `NEWS` (news.ts) is `[]`; the season-swap post
  and every older post are gone. The website's `game_news` table was already
  empty. Nothing pops up on the next launch.
- **A post leaves by itself a month after its date** (`recentNews`,
  `newsDate`): dated 8 November, it shows through 8 December. Applied to the
  bundled list, the board feed and the offline cache alike. A date that
  cannot be read ("8 November 2026" and "2026-11-08" can) is not shown.
- NewsScreen says "Nothing new right now" when there is nothing to show.
- tests: the long-list guards ("news keeps up", "there are major posts", the
  icon count) are replaced by tests of the month rule and the empty tab.
- AGENTS.md, Releasing: news is for players only; every new or changed post
  waits for a yes from David or Marc before it is published; posts expire
  after a month.

## v1.173.0 — 2026-11-08 · requested by David

David, 8 Nov 2026: "Because we're already over a week into this season, I
want to swap around season one and season two, so season 2 is the current
season, but obviously call it season 1. And I want it to go until the end
of December, and for fire and ice to start on January first." JS only,
runtime 4.0.0.

### Changed
- **Season 1 is Sugar & Snow**, October to December 2026 (`months: 3`):
  Gingerbread Village (Gold, level 6), Gingerbread dice (Gold, 12), Bauble
  dice (free, 20), Twinkle Market (Gold, 30). **Season 2 is Fire & Ice**,
  January 2027. Sun & Moon in June is therefore Season 7, not 8, by the
  numbering rule (a season's number counts the months since the last), so
  Seasons 3 to 6 have February to May: four months for the five planned in
  `docs/seasons-3-to-8.md`.
- A Gold Pass bought in October or November, and `season_pass_1`, now
  cover December too: the season is one season.
- **Levels already climbed pay their new items once** (`addXp`,
  `claimGold`): a save notes which item table each row was paid against
  (`SeasonState.table` / `goldTable`, `seasonItemsKey`). A save from before
  this change at level 21 is paid the Bauble dice on its next battle, and a
  Gold Pass holder the Village and the Gingerbread dice at the next claim;
  coins and trophies at the other levels were paid once and stay paid.
- Fire & Ice's items are a future season's until January, but anybody who
  earned them in October still sees and uses them, and they count in the
  Inventory's "of N" (`earnedFrom` on the season, `earnedEarlier` /
  `hiddenFutureItem` in inventoryRules.ts). Sun & Moon's stay hidden.
- News: the v1.172.0 post no longer says Sugar & Snow starts on 1
  December; a new post explains the swap.

## v1.172.0 — 2026-11-08 · requested by David and Marc

David, 21 Oct 2026: "Make 2 new dice and 2 new arenas every month normally
going on with a theme like how this one is fire and ice." Marc, 8 Nov 2026:
"Work on season 2." Built to docs/seasons-3-to-8.md. Runtime 4.0.0: JS and
two small PNGs, no new package.

### Added
- **Season 2: Sugar & Snow**, December 2026, in `SEASONS` (seasonPass.ts):
  Gingerbread Village (Gold, level 6), the Gingerbread dice (Gold, 12), the
  Bauble dice (free, 20) and the Twinkle Market (Gold, 30). It starts at
  midnight on 1 December, New York time, when Fire & Ice ends.
- **The Gingerbread dice** (`patterns.ts` `gingerbread`, `diceGingerbread.ts`):
  a baked-brown biscuit with royal-icing zig-zags that run unbroken over
  every edge (the icing is a function of the point in space, not of a face),
  an icing ring round each sticker, an icing swirl, dots and pastel sprinkles;
  crumbs fall off it as it rolls (gone when they reach the floor) and it lands
  in a puff of icing sugar with three crumbs bouncing away. Soggy in the moat.
- **The Bauble dice** (`patterns.ts` `bauble`, `diceBauble.ts`): deep
  pine-green glass with two crossing bands of gold glitter (planes through the
  centre, so one closed band each over six faces), frosted snowflakes etched
  between, a gold cap ring round each sticker; a trail of gold glitter and a
  sheen of light as it rolls, a ring of glitter rising where it lands with one
  twinkle on its top corner, and a faint pool of gold light at rest.
- **Gingerbread Village** (`themeData.ts` `gingerbread`, structure
  `icedBiscuit`): a biscuit tray with icing loops piped round it, gingerbread
  walls under an icing cap with gumdrops, cottages at the corners with lit
  windows, a biscuit pen behind candy-stick bars (`jails.tsx` `biscuitPen`), a
  marshmallow retreat, a cocoa pond with marshmallows (`cocoaPond`, the
  chocolate shader) and a sugar drift with a candy cane (`sugarDrift`); snow
  with footprints outside; a train of sweets round the village, gingerbread
  people waving, chimney smoke and falling snow (`gingerbreadLife.tsx`,
  `snowfall.tsx`).
- **Twinkle Market** (`twinklemarket`, structure `stringLights`): frosted
  cobbles, low snowy stone walls strung with warm bulbs between posts, market
  stalls with striped awnings at the corners and for the jail (`marketStall`),
  a bandstand retreat, a tall decorated tree, lanterns and parcels; a skating
  pond with a hole in the ice (`skatingPond`, water) and a parcel pile
  (`parcelPile`); skaters on a pond beyond the far wall, shoppers in bobble
  hats, the lights chasing in slow waves and snowflakes (`marketLife.tsx`).
- Card pictures for both battlefields (`assets/arenas/`, from
  `make-themed-art.py`), blurbs, shelf pictures for both dice, a News post
  (major, so it is shown once). Tests: sugarSnow.test.ts, and the effect,
  blurb, face-colour and fingerprint suites extended.

## v1.171.1 — 2026-11-05 · requested by David

David: "when they should be playing and you hit button to play next game
it stalls for a few seconds still". Runtime 4.0.0.

### Changed
- **Play never waits for an advert.** With an advert due, the battle
  start used to wait up to six seconds for the ad SDK and the advert
  (once a session since Marc's v1.170.0). That wait dated from 11 Sep,
  when no advert could ever arrive because AdMob's consent message was
  missing, so it was only ever a stall. Now an advert already in hand is
  shown and the battle starts when it closes; one that is not in hand is
  skipped for this turn but stays owed, and is fetched again at once. It
  is also fetched a game early, so most turns have one ready. Removed:
  `AD_LOAD_WAIT_MS`, `waitForAd`, `waitedInVain`. Tests rewritten to the
  new rule (ads.test.ts, auditFixes.test.ts).

## v1.171.0 — 2026-11-05 · requested by David

After the AdMob consent message was published the phone said "Ads:
ready", yet AdMob still showed no requests and David saw no ads. The
status line could not tell "never asked" from "asked and refused".
Runtime 4.0.0. Also carries the status line first published as this
branch's v1.170.0 (hold the version line in Settings), which Marc's own
v1.170.0 went out without.

### Added
- **The status line counts the ad requests sent this launch** ("asked
  Google N times since opening") and keeps Google's answer when one is
  refused ("Why: ad request error: …"), e.g. no fill or an app not yet
  approved. `adStatus().requested`; the ERROR listener now stores the
  error in `problem`, cleared when an ad loads. Nothing else changes.

## v1.170.0 — 2026-11-05 · requested by Marc

Marc, 5 Nov 2026, with a screenshot: "Share still not good" (the card's art
drew, the board was pure white), and "after i win and hit the paly button again
there is a long delay till it starts". Runtime 4.0.0: JS only.

### Fixed
- **The board in the share card was white.** It was copied from the view's
  multisampled framebuffer, whose contents after a present are not ours to
  rely on. `boardShot.ts` now has three draw the scene again into a render
  target (`drawBoard`), marked `isXRRenderTarget` so it gets the screen's tone
  mapping and sRGB output in the same shader programs (nothing compiles at the
  win), stored as plain `RGBA8` so the colour is not encoded twice;
  single-sampled because expo-gl does not implement
  `renderbufferStorageMultisample`. Screens register their scene and camera
  (`rememberView`) in `onCreated`. Browser check: mean difference from the
  screen 1.0 of 255, edges only (no antialiasing).
- **Play could sit for up to twelve seconds with nothing on screen.** With an
  advert due, Play waited up to 6 s for the ad SDK to start and then up to 6 s
  more for an advert, and because a due advert stays owed, every Play paid it
  again when none ever came. Now one 6 s deadline covers both, and once a wait
  has come up empty Play stops waiting for the rest of the session (an advert
  that loads in the background still shows). Tests: ads.test.ts.

## v1.169.0 — 2026-11-05 · requested by Marc

Marc, 5 Nov 2026, with a screenshot: "When you share your friend code it's
putting the link twice". Runtime 4.0.0: JS only.

### Fixed
- **The friend-code invite showed two link cards in Messages.** The share
  passed the link as `url` (so Messages draws the card) and again at the end
  of `message`, and iOS hands both over as items. On iOS the message now
  leaves the link out (`inviteMessage(..., { withLink: false })`); it still
  carries the readable code. Android ignores `url`, so there the text keeps
  the link. Tests: invite.test.ts.

## v1.168.0 — 2026-11-05 · requested by Marc

Marc, 5 Nov 2026, with a screenshot of v1.167.0: "Share your win screen is
blank". Runtime 4.0.0: JS only, no new package.

### Fixed
- **The share card was an empty sheet of paper.** The card's paper colour
  was cleared and not one picture was drawn on it: the board, the banner,
  the score. The raw-GL composer drew the full card in a browser on the same
  three scene, so the fault is in how its own GL calls met the state of the
  iPhone's context, which cannot be watched from here. `composeCard.ts` now
  draws the card with three, which draws every battle on that phone: an
  orthographic scene of planes rendered into a 1080x1350 render target,
  pictures loaded the way fiber's native TextureLoader loads them
  (`{ data: { localUri }, width, height }`, `isDataTexture`), raw colour
  (`NoColorSpace`, unlit, not tone-mapped), and expo-gl snapshots the target's
  framebuffer. The board picture's size is read from the file
  (`Image.getSize`) so the allocation matches what expo-gl decodes. Checked in
  a browser: the same card as before. Tests: shareWin.test.ts.

## v1.167.0 — 2026-11-05 · requested by Marc

Marc, 5 Nov 2026, with a screenshot: "What happened. I was playing and a new
game started and the board looks like something is wrong", then "it happened
again after i restarted the game". Runtime 4.0.0: JS only, no new package.

### Fixed
- **The battle after a win lost its floor, walls, gatehouse, water and dice.**
  v1.166.0's win capture called three's `renderer.resetState()`. three's
  `WebGLState.reset()` switches the depth test (and culling, blending) off in
  GL, then reads `gl.canvas.width`, and only after that clears its own record
  of what is on. expo-gl's context has no `canvas` and fiber's native Canvas
  never sets one, so on a phone the reset threw halfway: depth test really
  off, three sure it was on, for the rest of the session. The lawn and gravel,
  drawn later, were painted over the courtyard. Reproduced in a browser by
  removing the context's `canvas` (identical to Marc's screenshot) and the fix
  renders pixel-identical to a normal board. `src/share/glReset.ts`
  (`readyForReset`) gives the context the canvas three expects (fiber's
  stand-in, `renderer.domElement`); both screens do it in `onCreated`, and the
  capture and the card composer do it before their first GL call and leave the
  context untouched if it cannot be done.
- **"Share your win" never appeared on a phone**, for the same reason: the
  capture threw before its snapshot every time. It now works.
- The card composer switched its attribute on in whichever vertex array three
  had left bound, which could have pointed one of the board's shapes at a
  deleted buffer; it now uses a vertex array of its own.
- Tests: shareWin.test.ts, "never breaks the board".

## v1.166.0 — 2026-11-05 · requested by Marc

Marc, 5 Nov 2026: "when someone wins, come up with a winning exciting
screenshot from their game and give them the option if they want to share
that screenshot of the game to like Instagram or other social agencies".
Branch feature/share-win. Runtime 4.0.0: JS and assets only, no new package.

### Added
- **Share your win.** At the moment of a win the board is captured (expo-gl
  `takeSnapshotAsync`, after blitting the 4x MSAA framebuffer to a plain one,
  which is what makes it readable: `src/share/boardShot.ts`). On "Share your
  win" the game composes a 1080x1350 card in GL (`src/share/composeCard.ts`):
  the board, a "VICTORY!" banner, the score as the mode counts it, the mode,
  trophies won and the game's name; expo-gl writes the PNG natively, and React
  Native's `Share.share` offers Instagram, Messages, Save Image and the rest.
  Never after a loss or a tie, never without the tap, and never a name, friend
  code or id on the picture (`src/share/shareCard.ts`, tested). The two-player
  screen offers it on the winner's half. Artwork from `tools/share-card/`
  (Inter, SIL OFL), `assets/share/` 140 KB. Nothing is sent to us: App
  Privacy answers unchanged. Tests: shareWin.test.ts.

## v1.165.0 — 2026-11-05 · requested by Marc

Marc, 5 Nov 2026: "Music should be fast paced and energetic and exciting and
owned completely by us so it needs to be original" ... "Not just endgame music,
all music for the game" ... "We liked a b d but also what about it changing like
as there's only like one more player to save then it gets a little bit more
intense and also give me slower version of A maybe to be the lobby music" ...
"the three that we chose could rotate between the games" ... "give a little nice
synthesized excitement when they purchase something" ... "Make sure you take
away the music that we had before and take away the credits for it" ... "give a
little bloop sound for when you have equipped a dice or an arena". Branch
feature/original-music. Runtime 4.0.0 (build 18 and build 20): JS and assets only.

### Changed
- **All the game's music is our own.** Three battle tracks composed and
  synthesised for the game (Pixel Rush, chiptune; Brass Chase, funk; Neon
  Sprint, synth-pop), generated by `tools/music/` with no samples. They play in
  turn, one per battle, and remember their place between launches
  (`src/game/musicRotation.ts`).
- **The music builds up near the end.** When either side is one rescue from
  winning, the track crossfades over 1.2 s into a built-up version of itself,
  rendered sample-for-sample in step with it, at the same playback position
  (`setMusicIntensity`, `src/game/musicIntensity.ts`). It stays up until the
  battle ends.
- **Lobby music**: Pixel Rush slowed to 104 BPM on softer sounds, on the home
  screen and the menus, quieter than the battle music (`MIX.lobby`), starting
  only once the title card has lifted.
- **Our own fanfares** (one per battle track, following the last battle's), title
  sting, purchase sound (coin purchases and completed real-money purchases,
  never a Restore), rescue cheer and equip bloop.

### Removed
- The Kevin MacLeod and OwlishMedia battle music, the Zane Little fanfare, the
  Gregor Quendel crowd cheer, and the credits block in Settings. Nothing in the
  game requires attribution now; the dice sounds and announcer are Kenney's CC0.
  Tests fail if a sound needing credit is ever added without one. Download: all
  sound 3.23 MB.

## v1.164.0 — 2026-11-05 · requested by David

David, 5 Nov 2026: "I want players to be able to save their progress no
matter what", and, once Marc's server backup (v1.162.0) turned out to be
live already, "Combine them". Marc's backup brings everything back after
a delete and reinstall on the SAME phone; this carries the account to a
NEW iPhone. **Needs build 20** (the iCloud module is native code). Runtime
stays 4.0.0: the module is looked up with `requireOptionalNativeModule`,
which returns null on build 18, where nothing changes.

### Added
- **"Is this you?" on a new iPhone** (`src/game/icloudAccount.ts`,
  `AccountPickPopup.tsx`, native module `modules/icloud-store`, Apple's
  `NSUbiquitousKeyValueStore`). A phone that has been played keeps its
  account (player id, device secret, friend code, name, trophies) in the
  player's own iCloud, written whenever the game is opened or left. A new
  phone that has not been played, and did not get its account back from
  the keychain, is offered the accounts iCloud knows, by name and
  trophies. Choosing one puts it on the phone and restarts the game, and
  Marc's restore then brings the progress back from the server. "I'm a
  new player" is not asked again.
- **It asks, rather than choosing**, because families share one Apple ID
  across several children's phones: every played phone keeps its own
  entry (up to `MAX_ACCOUNTS`, 8), and a sibling's account is never put
  on a phone without the player picking it.
- Nothing about progress goes to iCloud and nothing new goes to our
  servers. The privacy policy's backup paragraph says what iCloud holds.
- Tests: `tests/icloudAccount.test.ts`.

## v1.163.0 — 2026-11-05 · requested by Marc

Marc, 5 Nov 2026: "When I try to play a game it still starts off with
finding an opponent against the AI and then goes to finding an opponent
against a real player, it should only be against a real player until
after 15 seconds if it can't find a real player." Runtime 4.0.0 (build 18).

### Fixed
- **The search for a real player is on screen from the first frame.** While
  the first ask to the matchmaking server was out (the `asking` state), the
  overlay drew the computer rivals' reveal, cycling their names under
  "Finding your opponent", and only switched to "Searching for an
  opponent" when the server answered. `showsSearch` now includes `asking`
  (src/game/matchFlow.ts), so a computer rival is only ever shown after
  the 15-second search, or on the rare answer that the server has
  matchmaking off. Below 100 trophies, Skirmish, Color War and Practice
  still go straight to a rival, as before. Tests: matchFlow.test.ts.

## v1.162.0 — 2026-11-05 · requested by Marc

Marc's reports of 5 Nov 2026 (the second batch), merged from feature/cards-hires,
feature/news-popups, feature/match-swipe-tutorial, feature/friend-rematch and
feature/cloud-save. Runtime 4.0.0 (build 18). The website was deployed and the
two migrations (`20261105_rematch.sql`, `20261105_player_saves.sql`) applied
BEFORE this update went out.

### Added
- **A reinstall keeps everything** (Marc: "When I delete the game and redownload
  it, it completely resets my account, friends, friend code, trophies, coins, and
  everything"). Two things were wrong. The keychain copy of the player id, friend
  code and secret (`deviceVault.ts`, since 7 Sep) had NEVER been written: the
  keys carried a slash, which `expo-secure-store` refuses, and the throw was
  swallowed as "keychain unavailable". The keys are `dice-battles.player-id`
  and the like now, and the fake keychain in the tests refuses what the real one
  refuses. And progress lived only in AsyncStorage: `src/game/cloudSave.ts` now
  backs up trophies, record, wallet, owned and equipped items, season xp, quest
  and settings to the server (`POST /api/players/save`, table `player_saves`,
  64 KB cap, debounced 10 s and on backgrounding) under the device's player id,
  and restores it on the first launch after a reinstall (identity recovered
  from the keychain, or an empty save), waiting at most 3 s behind the loading
  screen and showing a "Welcome back" card. Purchases stay Apple's to restore.
  The privacy policy says so. A phone that is deleted before it has opened this
  version once still starts over: nothing was in its keychain.
- **"Play again" after a friend or online battle asks the other player** (Marc:
  "it should have to wait for the other player too ... right now it plays again
  against your friend but they're not playing really"). The button reads "Play
  again with <name>", sends a rematch invite (`action: 'rematch'`,
  `battle_invites.rematch_of`), and waits in the room; the other phone sees
  "<name> wants a rematch!" with Accept / Not now; both asking at once is one
  battle; "has gone" after a decline, a quit or ten minutes, never a bot in the
  friend's name. Computer and practice battles keep the plain "Play again".
- **News: tap a post to read it, and a big update pops up once** (Marc: "put it
  on the news tab and make it to where you can click on it to see the whole
  thing, but major updates should be a pop up when you open the app for the
  first time since the update came out"). Posts are collapsed to two lines and
  expand on a tap; `major: true` on a post makes a "What's new" popup on the
  first launch after that version arrives (`src/game/whatsNew.ts`, last seen
  version remembered; the tutorial wins on a fresh install).

### Fixed
- **Matchmaking never switches itself off for the session** (Marc: "when I have
  admin on ... it first says it's matching me against a bot"). One failed or odd
  reply used to count as "the server has no matchmaking" for the rest of the
  session, and a not-yet-loaded identity too: a bot at once, no search. A
  failure now just keeps searching until the deadline; only a real `off` is
  remembered, for 60 s. Admin mode shows the reason a rival was chosen in small
  text. The queue showed Marc's search at 00:48 UTC finding nobody, which was
  honest: "admin off → only bots" is what an empty queue looks like.
- **A second, barely-there swipe no longer rolls the dice again** (Marc: "If
  someone swipes twice too fast and doesn't even really touch it the second time
  it automatically rolls the second time"). A touch during the tumble used to
  be queued and fired after the dice settled; nothing is queued now, and a
  graze (under 60 ms and 6 pt, `TUNING.throw.minTouchMs/minTouchPx`) is dropped
  unless it is the round's first touch on an idle board.
- **How to play is quick on a first launch** (Marc: "when you click next some
  of the things are very slow to load"). The background painting of shelf
  pictures and dice faces now pauses while any popup is open
  (`pausedForPopup`, slicedPaint.ts) and resumes when it closes.
- **The Tiger and Watermelon cards are the die's own side again**, painted at
  3 and 2 pixels per texel (`CARD_SCALE`) so they are sharper than before
  (Marc: "just make them the exact same as the actual dice but better
  quality"). The Chicken and Waffles card keeps its two whole drumsticks.

## v1.161.0 — 2026-11-05 · requested by Marc

Marc's four requests of 5 Nov 2026, merged from feature/shelf-preview-loading,
feature/retire-tennis, feature/llc and feature/card-pictures. Runtime 4.0.0
(build 18).

### Fixed
- **No more blank cards or a frozen second** (Marc: "many dice icons are
  not showing at first ... about a second where the screen is the page it
  was on, no words at the top ... Make it load better, or give a very
  brief loading thing"). A Shop or Inventory card without its picture yet
  shows a soft sweep of light instead of a flat square; the open tab's
  cards are painted first (a card used to push itself to the FRONT of
  the queue as it mounted, which painted the bottom of the shelf first:
  the Shop's first eighteen cards took 12.4 s, now 0.5 s), behind the
  die in hand and the ladder's next die; and the slice grows to 12 ms
  (`SHELF_SLICE_MS`) while only a shelf tab is on screen. A preview
  never paints on the render path any more: `src/dice/previewLoad.ts`
  gives the board only an item whose pictures are cached, and anything
  else opens its name, button and a spinner at once and is painted in
  `LOAD_SLICE_MS` slices (`PreviewLoading.tsx`). Tests:
  `previewLoad.test.ts`.
- **The Tiger, Chicken and Waffles and Watermelon cards** (Marc: "Fix the
  icons for the tiger, chicken and waffles, and watermelon dice"). Each
  card showed the die's front side as a flat crop: slabs of stripe,
  washed-out bands, drumsticks cut off by the edge. `CARD_SAMPLERS` in
  patterns.ts composes those three cards from the same painters: the
  tiger pulled back so the stripes are thinner and more, the melon
  pulled back with its bands pushed apart, and the waffle with two whole
  drumsticks in fixed places (`CARD_DRUMSTICKS`). The dice on the board
  are untouched.

### Changed
- **Leopard and Tiger paint eight and six times faster** (found while
  measuring the loading fix: they were the two slowest dice to paint,
  4.0 s and 2.2 s for six sides in node on a desktop, now 0.5 s and
  0.4 s). The fur is asked once per texel and only the markings are
  supersampled; the rosettes' fixed parts are kept per cell; and
  `wrappedNoise` reads its lattice from a table instead of four sines
  per octave, which is the same picture bit for bit for every die (the
  six sides of every die together: 11.1 s to 5.7 s).
- **Tennis Ball retired** (Marc: "Take tennis ball out the same way you
  did with the other balls"): off the shelf and every count, seen only in
  admin mode; anyone who bought it gets its 395 coins back the next time
  the game opens, through the same refund as the six ball dice.
- **Paper Ship Studio LLC** (Marc: "we're now Paper Ship Studio LLC"):
  the About text, the website footer, the privacy policy and the terms
  name the LLC, with Paper Ship Studio™ and Dice Battles: Color Rush™ as
  its trademarks.

## v1.160.0 — 2026-11-04 · requested by Marc

Marc chose option C of four on the Ocean design canvas ("do option c
with the flowing water and splash"), with "once the water starts
flowing, it's going off sync so fix that". Branch feature/ocean-c.
Runtime 4.0.0 (build 18).

### Added
- **The Ocean dice flow.** The sea moves on the shell: a small shader
  (`src/dice/oceanFlow.ts`) slides the swell and the chop along from two
  data maps painted once per side, and colours the water exactly as the
  still painter does, so the first frame IS the shop picture. ONE
  CLOCK: every side of both dice reads the same time, wrapped every
  1.8 s (`TUNING.ocean.flowSeconds`), and both wave trains move a whole
  wave per period, so nothing can drift. Maps are painted in slices and
  kept per GAME_VERSION like Neon's.
- **A splash when it lands** (`src/dice/diceOcean.ts`, effect `ocean`):
  a ring of droplets off the shell's bottom edge and a sheen on the
  board that dries in half a second; a light spray on the throw and on a
  bounce; a bigger splash in the moat. LOOKS ONLY, nothing on the faces,
  nothing in the physics. Numbers in `TUNING.ocean`.
- Tests: `oceanFlow.test.ts` (period, one clock, first frame equals the
  still, shader pinned), `oceanSplash.test.ts` (9).

### Changed
- Ocean blurb: "Waves that roll, and a splash when it lands."

## v1.159.0 — 2026-11-04 · requested by Marc

Marc's design picks and his ten-request batch of 4 Nov 2026, merged
from sixteen held branches (feature/ladder-respace, copy-shop,
dino-hidden, gold-pass-ice, gold-pass-logo, fish-card, pizza-pan,
snake-quality, leopard-bold, tiger-bold, melon-whole, donut-frosting,
supporter-quality, neon-quality, match-server, match-client). Shipped
before the App Store submission at Marc's request ("make sure to add
all this stuff we did in the last few hours right now"); the
pre-submission pass has to run again on this version. Runtime 4.0.0
(build 18).

### Added
- **Online battles.** From 100 trophies, Color Rush and Ultimate search
  for a real player for 15 s ("Searching for an opponent…", a countdown,
  Cancel), then fall back to a rival. A match is played over the same
  live route as a friend battle. Below 100 trophies, and in Skirmish and
  Color War, it is a rival at once (David, 9 Sep; Marc, 4 Nov: "until
  100 trophies should always be against bots"). Online battles count
  for everything a computer battle does, cups and the ad tally included
  (`src/game/stakes.ts`). Leaving one from the menu is an ordinary loss;
  closing the app mid-match is charged as a loss at the next launch
  (`src/game/pendingMatch.ts`). Game side: `matchFlow.ts`,
  `onlineMatch.ts`, `battlesApi.ts`, `MatchmakingOverlay.tsx`. Server
  side: `hq/src/app/api/match`, `hq/src/lib/matchQueue.ts`, and the
  migration `hq/supabase/migrations/20261104_matchmaking.sql`. **Until
  that migration is applied and the site deployed, the app plays a rival
  at once, exactly as before.**
- **Practice** in Settings: a battle against the computer that counts
  for nothing, labelled as practice throughout.
- **The Gold Pass mark**: a gold die with a sparkle
  (`assets/logo/gold-pass*.png`, `GoldPassMark.tsx`) on the Shop card
  and the pass card.

### Changed
- **Dice redrawn**: Pizza (pan pizza, crust on every edge), Leopard (big
  clustered rosettes), Tiger (tapering, forking stripes), Watermelon (the
  whole fruit; body colour dark green), Donut (pink frosting and rainbow
  sprinkles only), Snake (same design, supersampled), Fish card (two
  whole fish like the die). Supporter and Neon smoothed, designs
  unchanged. Kept pictures are re-painted because GAME_VERSION moved.
- **Store is now Shop** everywhere a player reads it, old News included.
- "No more ads" works on all your **devices**; the Starter pack is your
  first **48 hours** (it always was 48 h).
- **The trophy ladder tops out at 8,000** (was 10,000); every rung above
  Midnight Dice comes down, none goes up, the largest step is 800.
- The Gold Pass sheet lists the season's free-row die too (Ice).
- **Dino Valley is off the Shop** (`hidden`); owners keep it, Restore
  and admin mode still work.
- The "A new cup every week…" paragraph is gone from Cups.

### For David, by hand
- Apply `hq/supabase/migrations/20261104_matchmaking.sql` to turn online
  battles on (the site is deployed with this release and answers "off"
  until then).
- Take `dino_valley` out of the draft App Review submission.
- App Store Connect: Neon at $0.99; IAP descriptions that say
  "phones", "two days" or "Store".
- Privacy policy and App Review notes: online play shows your chosen
  name and trophies to the player you are matched with.

## v1.158.0 — 2026-11-04 · requested by Marc

Marc, 3 Nov 2026: "The game runs very slow when you open it, especially
if I have everything unlocked. It cannot be slow, it all has to be
lightning fast" and "make sure the game is fully loaded before showing
the home screen"; then on 4 Nov the six ball dice. Branches
feature/fast-start and feature/retire-baseball. Runtime 4.0.0 (build 18).

### Changed
- **The title card is a loading screen.** It shows a progress bar and
  stays up until the home screen is genuinely ready — saved data,
  sounds, the equipped die's sides, the equipped battlefield's floor,
  the first shelf pictures, the Store and Inventory pages built, and
  the board's first frames — then hands over. At least 0.8 s, at most
  12 s (`src/game/launchReady.ts`). The fixed 1.9 s hold is gone.
- **Nothing paints in long blocks any more.** Dice pictures, die sides,
  floors and the extra maps (fish, circuit, neon) are painted in slices
  on a time budget (`src/dice/slicedPaint.ts`: 40 ms under the card,
  6 ms on the menu). Before, single blocks of up to 1.4 s on a desktop
  (several seconds on a phone) landed on the menu for the first minute.
- **Pictures are kept between launches of the same version**
  (`shelfStore.ts`, `keptTextures.ts`, keyed on `GAME_VERSION`), so the
  first launch after an update pays the painting once and every later
  launch is near the 0.8 s minimum. **Every update must bump
  GAME_VERSION** or players see stale pictures — already the rule.
- The hidden Store and Inventory pages no longer redraw every card on
  every state change (memoised cards; the MoneyShelf wrapped in
  `memo`). With everything unlocked this was 23 ms per change.
- The Pizza painter parses its colours once (1.8 s → 1.1 s desktop).
- **The six ball dice are retired** (Baseball, Soccer Ball, Basketball,
  Football, Bowling Ball, Volleyball): off the shelf, off the ladder,
  out of the "of N" and the Collector count, seen only in admin mode
  (`retired` in diceSkins.ts). Anyone who had bought one gets the old
  price back the next time the game opens, with a note
  (`refundRetiredDice`). Marc: "none of them look good".
- Tests: `fastStart.test.ts` (16), `retiredDice.test.ts` (4); `warmup`,
  `neonGlow`, `circuitPulse`, `productPreview`, `currency`, `screen` and
  `inventory` tests follow the sliced painting and the retired list.
  Measured in node; the first two-phone run on real hardware is the
  real test.

## v1.157.0 — 2026-11-03 · requested by Marc

Two changes Marc asked for, shipped straight away at his request rather
than after the App Store submission (so the pre-submission test pass is
re-run on this version). Runtime 4.0.0: reaches build 18 only.

### Added
- **A battle menu** (Marc, 2 Nov 2026: "when you're in a battle and want
  to exit a game it should be a button that's three lines and it should
  take you to a small menu overlayed on the game playing ... when you
  click leave it should warn you that forfeiting counts as a loss, and it
  should have the volume lines"). The ↺ is now a three-line button that
  opens a panel over the game: Resume, the four volume sliders (shared
  with Settings), How to play, Leave battle, and the mode and time left.
  Against the computer it PAUSES the battle (the rival's rolls and the
  2:30 clock stop, through the same `battleLive` gate as backgrounding).
  Leave asks first: "Leaving now counts as a loss", with the real trophy
  range and any cup run it ends; confirming runs the ordinary
  `finishRound('lost')`, so a forfeit pays the small loss consolation
  like any loss (Marc chose to keep it). In a friend battle nothing
  pauses and leaving gives the friend the win. On the smallest iPhone
  the sliders scroll and Leave stays on screen. `BattleMenu.tsx`,
  `battleMenu.ts`, `VolumeSliders`, `MenuIcon`.

### Changed
- **Secret codes are fourteen characters** (Marc, 3 Nov 2026: "change
  every code to 14 characters, because its much harder to crack"). All
  eighteen were drawn again from A-Z and 2-9 without 0/O and 1/I/L; the
  ten-character codes no longer do anything. Only SHA-256 hashes are in
  the source; the codes were given to the family in chat. The leak scan
  looks for runs of `CODE_LENGTH`.
- Tests: `tests/battleMenu.test.ts` (new); `power`, `battleTimer` and
  `audio` tests follow the menu's `battleLive` gate and shared sliders;
  `secretCodes` follows the new length.
- Rides along from PR #3 (David): ™ after the game's and the studio's
  names in Settings, and the repository's licence is now all rights
  reserved rather than the Expo template's MIT.

## v1.156.0 — 2026-11-02 · requested by David

David: "build in the in game rate us", then "build 18 with SKAN and the
star prompt". **Needs build 18**: `runtimeVersion` goes from 3.0.0 to
4.0.0 in this change, so this update reaches only build 18 and later.
Builds 16 and 17 stay on the last 3.0.0 update, which is correct:
this JavaScript names a native package they do not contain.

### Added
- **"Rate Dice Battles" in Settings** opens the App Store's own
  write-a-review page (`src/game/review.ts`). Works on every build.
- **Apple's star sheet after a win** (`expo-store-review`, behind
  `storeReviewSdk.ts` like the ad and push switches): 3.5 s after a
  win, from the third win on, at most once every 120 days, never when a
  reward pop-up is queued, and cleared by "play again" so it can never
  land on a started battle. Never a home-made rating pop-up: Apple's
  guideline 5.6.1 bans those.
- **Google's 50 SKAdNetwork IDs** in the ad SDK's plugin config, so
  advertisers can measure ads shown in the game and bid for its ad
  slots. Builds 16 and 17 listed none, which meant lower ad revenue.
  The list is Google's own, from
  developers.google.com/admob/ios/privacy/strategies.

## v1.155.0 — 2026-11-01 · requested by David

David: "Fix the versus against friends because it doesn't connect and
it's not actually against each other." Built as two branches
(feature/friendly-server, feature/friendly-client) off v1.154.0 plus a
shared API contract (`ed24d22`); website deployed first.

### Fixed
- **A friend battle showed a bot, not the friend.** `startFriendly`
  set the opponent to the friend, then `startCountdown` drew a random
  AI rival over it, so the "your opponent" reveal, the scoreboard,
  every callout and the result named "Lady Luckabelle". The friend is
  now kept (`opponentRef` as well as state; no `pickOpponent` for a
  friendly), and a friendly shows `FriendlyWaitOverlay` instead of the
  bot search in `MatchmakingOverlay`.
- **The two phones started separately.** The accepter raced from the
  tap; the challenger joined on its next 5 s poll, up to ~8 s later
  with the clock already running. A battle row is now born `waiting`;
  each phone's first beat on `/api/battles/live` says "I am here", and
  the beat that finds the other already there (its `*_seen` later than
  `started_at`) turns the row `playing` and restarts `started_at`, so
  the 2:30 clock starts for both at that moment. Both phones hold at
  "Waiting for Marc…" until the beat answers `started: true`, then
  "MARC IS HERE!" and the countdown together. A room nobody joins in
  `JOIN_WAIT_MS` (30 s) closes with no winner, both in the beat and in
  the sweep; the phone that waited says "Marc didn't make it" and goes
  back to the menu, no result. Backing out of the room sends `leave`
  and hands it to the friend. No schema change: `battles.state` is
  plain text.
- **The friend's progress was silent.** A beat whose `theirs` changed
  only moved the score. Now, compared by content: haptic ping, flash
  and the same callouts as the computer rival by the friend's name
  ("Marc freed Red!", "ties it up", "falling behind", "needs only ONE
  more — hurry!", "Ha! Marc's Red was captured again!"),
  `rivalProgressCallout` in friendlyBattle.ts. A friend who leaves
  mid-battle now ends it ("Marc has gone — you win!") instead of
  leaving the other racing alone.
- **Nobody could see who was on.** `GET /api/friends` now returns
  `online` (yes/no only, never the time) and touches `last_seen`, so
  sitting on the Friends screen counts as being on; the list shows "On
  now" or "Not playing right now". The Battle button stays enabled for
  everyone; the server's "not playing right now" still decides.
- A challenge arriving while the Friends popup was open was drawn
  underneath it; the banner is now rendered after the popup.

### Changed
- While my challenge is out, the home poll asks every 1.5 s
  (`OUTGOING_POLL_MS`) instead of 5, so the challenger drops into the
  room within a couple of seconds of the accept.
- `BattlePulse.started` (missing = started, for an older server);
  `PublicProfile.online?`; `JOIN_WAIT_MS`, `HERE_MS`, `JOIN_SAFETY_MS`
  in friendlyBattle.ts; `hasArrived`, `joinWindowOver`, `JOIN_WAIT_MS`
  in `hq/src/lib/battleClock.ts`. Presence is not kept in the friends
  cache. Tests: `tests/friendlyBattle.test.ts`,
  `tests/friendlyServer.test.ts`; `tests/battleTimer.test.ts` loosened
  one regex to allow the waiting-room `msLeft` line.
- Players still on v1.154.0 meet in the room and start, because their
  beats do the same thing; only "the friend never came" reaches them
  through their own clock rather than a message, until they update.

## v1.154.0 — 2026-11-01 · requested by David

Eight changes David asked for on 1 Nov 2026, built side by side and
merged (branches feature/timer, quests, codes, inventory, shark,
phoenix, neon, dino).

### Added
- **A 2:30 battle clock** ("Add a two minute thirty second timer and if
  the game doesn't finish by then it is a tie if the score is tied, or a
  win for whoever is winning at that moment"). On the scoreboard
  between the scores; red and ticking in the last ten seconds; "Time's
  up!" then the ordinary finish, so a win on time is a win everywhere
  (coins, trophies, pass, cups, stats). Pauses with the computer when
  the app is backgrounded. Split screen has it too. Friend battles end
  on the SERVER's clock (`hq/src/lib/battleClock.ts`, a 4 s lead and
  3 s grace), a tie written as `winner = 'tie'`; migration
  `hq/supabase/migrations/20261101_battle_clock.sql`. `battleTimer.ts`,
  `BattleClock.tsx`, `BATTLE_TIME_MS` in tuning.ts.
- **Daily quests on the season pass** ("Make it where you can choose out
  of three quests for the pass"). Three offers a New York day (quick,
  medium, longer; 15 in the pool; never the same quest two days
  running), pick one, finish it for 300/450/600 pass XP through the
  pass's own `addXp`. `quests.ts`, `DailyQuests.tsx`, `QUEST_XP` in
  seasonPass.ts. Friend battles and the tutorial do not count.

### Changed
- **Secret codes are random hashed 10-character codes.** FAMILY, LOCK,
  RESET and "<n> COIN/TROPHY" no longer work. 18 codes: admin, lock,
  reset, seven that set coins (0 to 100,000) and eight that set
  trophies (0 to 10,000). Only SHA-256 hashes are in the source
  (`secretCodes.ts`); the codes themselves were given to David in chat.
- **The admin code makes everything sold for real money free**: Gold
  Pass, Remove Ads, Neon, Dino Valley, the Starter pack, coin packs. A
  tester OVERRIDE, no fake purchase records; the lock code puts it all
  back. Ads are simply off in admin mode; the child-directed flags are
  untouched.
- **Ghost rolls removed**: the two colour squares that flashed the
  computer's last roll beside its score are gone.
- **The Inventory is the player's cupboard**: only owned dice and
  battlefields. Unowned items are seen where they come from (Store,
  Gold Pass and cup cards, the ladder in Records, every rung now
  tappable); future seasons' items are shown nowhere until their month
  (`inventoryRules.ts`).
- **Neon dice: $0.99**, and alive: light chasing round each tube, a slow
  breath and colour drift, a real-sign stutter, sparkle at the bends, a
  flare on landing (`neonGlow.ts`, numbers in `TUNING.neon`). The App
  Store Connect price is David's to change.
- **The Sun Temple's ibises are one phoenix** with a fire aura
  (`phoenix.ts`, 9 draw calls).
- **The Pirate Cove shark swims under the boats** (`coveShark.ts`),
  hidden for under half a second per boat.
- **Dino Valley's dinosaurs rebuilt** (`dinoParts.ts`): painted hides,
  walking legs, swaying tails, cartoon eyes, proper silhouettes.

## v1.153.0 — 2026-11-01 · requested by David

### Changed
- **The top of the screen follows the phone's real safe area (iPhone
  Duo).** David sent Apple's "Designing for iPhone Duo" guidance: "make
  sure the game design matches iphone duo design when needed."
  - Every screen assumed a status bar across the top: the trophy and
    coin pills at a fixed y52, every menu page from y100. On the Duo's
    outer screen the status bar and camera run down the SIDE, so that
    band was wasted on the shortest screen the game runs on.
  - The game now measures the system's own safe area (React Native's
    built-in SafeAreaView, so no build is needed) and places the pills,
    Settings row, quit button, scoreboard, callouts, menu pages,
    challenge banner and preview bar from it. The bottom inset is
    measured too, instead of looked up in a table of iPhones.
  - **Every iPhone with a status bar across the top is unchanged:** the
    pills stay at y52 for every top inset from 20 to 62pt.
  - Not done, and why: the fold. Apple reports it through
    `ReservedRegion`, a native API React Native and Expo SDK 54 do not
    expose yet, so the game cannot tell the phone is half-open. It
    keeps its layout and stays playable, as Apple asks of games.
  - `tests/duoDesign.test.ts`; the dev-only screen ruler now shows the
    measured insets.

## v1.152.0 — 2026-10-26 · requested by David

### Changed
- **Fire & Ice runs through November; Sun & Moon moves to June.**
  David: "Change the November season to be for June and make the Fire
  and Ice season go through November." A season can now run more than
  one month (`months` in `SEASONS`), and Season 1 runs two. Nobody's
  level resets on 1 November; the pass card counts down to 1 December.
  - Sun & Moon is Season 8, June 2027. Seasons 2 to 7 (December to May:
    Sugar & Snow, Rumble & Rain, Shield & Scale, Wind & Wings, Bamboo &
    Blossom, Big Top & Boardwalk) are specified in
    `docs/seasons-3-to-8.md` and are being built.
  - The Gold Pass is now for the SEASON it is bought in rather than the
    calendar month, so a pass bought in October or November covers both
    months of Fire & Ice. `season_pass_1` likewise.
  - A season's number counts the months since the previous one, so a
    month with nothing built and a built season agree on the numbering.
- Website: the Terms say a season "normally" runs one month and the
  Gold Pass ends when the season ends.

## v1.151.0 — 2026-10-23 · requested by David

### Changed
- **The game downloads about 3 MB smaller.** David: "Make the game
  download smaller." The sound was the part that could shrink; React
  Native, Hermes and the ad SDK are a fixed size in every build.
  - The four music tracks are re-encoded to mono AAC at 64 kbps (they
    were ~100 kbps stereo), with the loudness matched to the originals:
    6.0 MB down to 4.0 MB.
  - The sixteen announcer words, the fanfare and the cheer were
    uncompressed WAV; they are AAC now: 1.2 MB down to 0.14 MB.
  - The dice clacks, throws, taps and the start-up sound stay WAV.
    They are tiny and have to play the instant a die lands.
  - `tests/downloadSize.test.ts` keeps a long sound from coming back as
    WAV and the music from creeping back up.
- Website, the same day: the Privacy Policy and Terms of Use now cover
  in-app purchases, the Gold Pass, battling a friend, update
  notifications and Game Center. The legal pages now show whichever is
  newer, the copy in code or the copy saved in the admin, so an old save
  can no longer hide a new policy.

## v1.150.0 — 2026-10-21 · requested by David

### Added
- **A money purchase shows you what it includes, on the board.** David:
  "When you click on a money purchase to view it and if it includes a
  dice or arena, it should show you the preview of what that dice or
  arena looks like." The full story of Neon dice, Dino Valley, the
  Starter pack and the Gold Pass now lists each die and battlefield it
  includes; tap one and it opens on the real board, the same way a die
  or battlefield from the coin shelf does. Close the preview and you are
  back on the Store.

## v1.149.0 — 2026-10-21 · requested by David

### Added
- **The season pass turns over on the 1st of every month, and Season 2
  is built: Sun & Moon.** David: "I want the gold pass to rotate on the
  first of every month according to EST", and "Make 2 new dice and 2
  new arenas every month normally going on with a theme like how this
  one is fire and ice."
  - A season is a month, New York time. At midnight on the 1st the pass
    starts again from level 1 with a new name and four new things on
    it. The Cups tab says how many days the season has left. Every
    phone works it out from the date, so nothing runs on a server.
  - **Season 2, Sun & Moon, starts 1 November:** the Sun dice (blazing
    gold with rays, a sunburst where they land), the Moon dice (a
    silver moon and stars on the night, a soft shimmer), the Sun Temple
    battlefield (a golden temple with a sun carved in the floor, a sun
    altar, a well, priests and birds) and the Moon Garden battlefield (a
    night garden of stone lanterns, raked gravel, a lily pond and a
    torii gate, with moths and petals drifting). Three on the Gold row,
    the Moon dice on the free row.
  - The Fire & Ice items stay with whoever earned them; their locked
    cards say "Season 1 pass" once October is over.
- **The Gold Pass is one product, bought again each month.** It is for
  the month it is bought in; next month the Store offers it again. The
  purchase question says how much of the month is left. Restore brings
  back the months bought on another phone. Season 1's own pass still
  counts for October. (David has to create `gold_pass` in App Store
  Connect as a one-month non-renewing subscription at $2.99 before it
  can be bought.)
- A test walks the turning of the months against the real dates the
  clocks change, checks every season has two dice and two battlefields
  that exist and are pass-only, and fails from the 20th of any month
  whose successor is not built yet.

## v1.148.0 — 2026-10-21 · requested by David

### Changed
- **Battlefields open much faster when you tap one to look at it.**
  David: "I want the arenas to load much faster when you click on them
  to view them." A board's floor is a big picture painted pixel by pixel
  (35 to 360 milliseconds on a desktop, a second on a phone), and a
  board the background warm-up had not reached yet painted it on the
  tap. Now:
  - A themed board opens at once with a quick low-detail floor (a
    sixteenth of the work) while the real floor is painted a few rows
    at a time between frames, and swaps it in a moment later. Measured
    on a desktop, opening a cold themed board went from 66–281 ms of
    work to 19–73 ms, the same as a warm one.
  - The warm-up that paints every board's floor runs beside the dice
    warm-up from the start instead of after all 53 dice, in short
    slices, so every board is usually ready before it is tapped. The
    castle, Sunset Castle, jungle and space station, whose floors are
    painted in one piece, go first; the space station's pictures were
    not in the warm-up at all before.
  - A test checks the floor painted in rows is byte for byte the floor
    painted in one go, bump and glow included, for every board.

## v1.147.0 — 2026-10-21 · requested by David

### Added
- **A new cup every week, on its own.** David: "make 10 different
  unique cups of varying difficulty but never too easy ... automatically
  change the cup every week at 12 AM EST ... Whenever a cup is used, it
  can't be used again for at least another 6 weeks after. I don't want
  the same rotation every time though, so give some variation."
  - Ten cups are built into the game, from Courtyard Streak (five Color
    Rush wins in a row on Medium) up to The Gauntlet (eight Ultimate
    wins in a row on Hard, with the Amethyst dice as its prize, back for
    the first time since 30 Sep). None is on Easy and none asks for
    fewer than five in a row; the harder the cup, the bigger the prize.
  - One runs each week and changes at midnight on Sunday night, New
    York time, with the clocks changing for daylight saving. Nothing
    runs on a server to do it: every phone works out the week's cup from
    the date, so the change lands at the same instant everywhere.
  - A cup that has just run rests for at least six weeks, and none is
    left out for more than twelve. The order is scrambled by the week
    number rather than looping round the ten, so it is never the same
    rotation twice. The first ten weeks use every cup once.
  - The week's cup takes the first place on the Cups tab; a cup from
    the website's board can still run beside it. Each week's run starts
    from nothing, so a cup can be won again when it comes round.
  - A test walks 2,000 weeks of the schedule to check the rest, the
    fairness and the variation, and the clock against the real dates
    the clocks change.

## v1.146.0 — 2026-10-21 · requested by David

### Added
- **Pulses run along the Circuit Board dice.** David: "Show electrical
  pulses going through the circuit board dice." Bright pulses now travel
  along the wires from chip to chip, over the edges of the die and round
  the loops at its corners, each wire on its own beat. The board is
  painted once and the pulses are moved by the GPU, the way the goldfish
  swim on the Fish dice, so it costs nothing to run; they move while the
  board is drawing and hold still when it stops, like the water and the
  torches. The shop card keeps the still picture, and nothing about how
  the dice roll has changed.

## v1.145.0 — 2026-10-21 · requested by David

### Changed
- **Every die's design now flows right round the die**, over every edge
  and corner. David: "Make sure EVERY DICE has a continuous pattern that
  flows on every side of it." v1.141.0 did this for the wallpaper-style
  dice; about a third were still one picture stamped on each side (the
  same pizza six times, the same compass six times, a highlight that
  stopped dead at every edge). The last exemption list is gone and the
  continuity test now measures all 58 designs across all twelve edges.
  - Pizza is one pizza wrapped round the cube, pepperoni, olives and
    basil lying across the edges. Lemon Slice, Blossom, Lavender, Donut
    and Fish are strewn round the whole die with slices, flowers,
    sprigs, sprinkles and goldfish crossing from side to side; on the
    board the goldfish swim right round the Fish dice and circle on the
    top and bottom.
  - Chicken & Waffles is one waffle with drumsticks over the edges.
    Watermelon's rind is one green band wound round the die.
  - Basketball, Football, Volleyball and Bowling Ball are drawn as
    balls: seams, laces, panels and finger holes run unbroken over the
    edges. Circuit Board is wired from side to side with a chip at each
    sticker.
  - The Supporter's compass roses are joined by one gold rope along
    every edge. Neon's pink and cyan tubes bend right round the die.
    Fire burns from underneath and up all four sides.
  - Gold, Silver, Ruby, Copper, Amethyst, Mint, Bubblegum, Midnight and
    Ivory catch one sweep of light that turns every corner instead of a
    separate glint per side.
  - The six colour stickers, where they sit, and how the dice roll are
    exactly as before.

## v1.144.0 — 2026-10-21 · requested by David

### Removed
- **Courtyard Treasure is off the trophy ladder.** David: "Get rid of it
  and just adjust some trophy unlock amounts near it to make it better."
  The reward at 610 trophies was a chest of gold added beside the board,
  and on every current iPhone it was drawn off the bottom-right corner of
  the screen, so nobody who earned it could see it. The chest is gone
  from every battlefield.

### Changed
- **Bubblegum Dice now unlock at 560 trophies, not 430**, closing the
  gap. The ladder now climbs in steps that get steadily bigger: 40, 60,
  80, 110, 270, 290, 300, 350 and on up. It was the only rung that could
  move: Sunset Castle (100), Jungle Clearing (290), Space Station (850)
  and Midnight Dice (1,150) each have a Game Center achievement with the
  number in its name.
  - Nobody loses it: anybody already past 430 when this version first
    opens keeps Bubblegum Dice for good. A test checks that, and that it
    happens only once.

## v1.143.0 — 2026-10-20 · requested by David

### Changed
- **Shorter, simpler words, and a line for every die and battlefield.**
  David: "Shorten and simplify the descriptions of everything. Add short
  descriptions of all the dice and arenas."
  - Opening any die or battlefield to look at it now shows a short line
    of its own under the name ("Tiger stripes.", "A pirate ship and a
    hungry shark."), where every die used to say the same sentence about
    shells and face colours and every battlefield the same one about the
    view. All 58 dice and 21 battlefields have one; a test holds each to
    44 characters.
  - The money shop's words are cut down: shorter one-liners and full
    descriptions, "Tap to see more", "First two days only", and one line
    on fairness instead of two.

## v1.142.0 — 2026-10-20 · requested by David

### Added
- **Pictures on everything in the money shop.** David: "Add pictures
  and icons for the money items in the store so you know what you're
  getting." Every card now has a picture beside its name, and a bigger
  one at the top of its full story:
  - Neon dice shows the real Neon die, and Dino Valley the battlefield's
    own picture.
  - The coin packs are piles of the game's gold coins that grow with the
    pack: three for the pouch, six for the chest, ten for the vault.
  - The Starter pack shows the Supporter die with coins beside it.
  - The Gold Pass shows the three things only it unlocks, Snowy Hollow,
    the Fire Dice and Volcano Rim, fanned out on gold.
  - No more ads is an advert crossed out.
  - The two packs that are not on sale yet (family tester mode) show
    plain dice and plain battlefields, since their contents do not exist.
  - Each picture is worked out from what the product actually gives, so
    a card cannot show one thing and sell another; a test checks it.

## v1.141.0 — 2026-10-20 · requested by David

### Changed
- **Every die's design flows round the whole die.** David, 18 Oct:
  "make all the dice have a continuous flowing design instead of the
  same design copied and pasted to every side", then "do the continued
  dice faces." Until now each side was cut from a paper cube net that
  looked joined when laid flat and was not on the die: of twelve
  edges, three matched. Now the four sides are painted as one strip
  that runs right round the die and closes up where it started, and the
  top and bottom are painted as that strip carrying on over each of
  their four edges, blended along their diagonals. Marble's veins, the
  wood's rings, the cow's patches, the leopard's rings, the tartan and
  the zebra's stripes all run over every edge. The dice that are one
  picture per side (the pizza, the balls, the fish, Neon, the compass)
  are exactly as they were.
  - Some lattice designs were nudged so no motif sits on an edge of the
    die: the stars, the leopard's rings (now scattered rather than in
    rows), the giraffe's plates, the strawberry's seeds, the tartan's
    pinstripes and two of the cow's patches. The golf ball's dimples
    now run straight so the lattice closes up round the die, the
    cookie's dough and chips come back round to where they started,
    and the galaxy has a second, smaller galaxy on its far side so no
    side is left as thin cloud.
  - A test paints the die with a pattern whose colour is its own place
    on the cube and checks every texel lands where it sits; another
    measures the step across all twelve edges against the step inside a
    face, for every design, and proves the old net fails that measure.

## v1.140.0 — 2026-10-20 · requested by David

### Fixed
- **The Pirate Cove shark.** David: "Get rid of the circle around the
  shark's mouth in pirate's cove. and make the mouth actually move
  because right now the teeth just go through the head when chomping.
  also when it swims around and reaches the bottom of the board it
  disappears and then reappears a couple seconds later at the start."
  - The pale ring round the mouth, and the pale bow wave at its nose,
    are gone.
  - The mouth really opens now: an upper snout with its own row of
    teeth, and a lower jaw hinged at the back of the mouth, with its
    own teeth, that drops open and snaps shut twice each bite. The dark
    red inside only shows when the jaw is down, and no tooth passes
    through the head.
  - It never vanishes: instead of diving under the ship at the bottom,
    it swims round the bow and down each side to about mid-ship, makes a
    U-turn and swims back. It stops there because the sea beside the
    hull gets too narrow to see a whole shark on an iPhone 15 further
    down.

## v1.139.0 — 2026-10-20 · requested by David

### Added
- **Dino Valley, a $2.99 battlefield.** David: "give me a cool arena
  worth 3 dollars ... it can be a completely different theme", then of
  the design, "Yes, do those things. Also make the dinosaurs move
  around the surroundings." The first battlefield sold for real money.
  - Packed red earth with two trackways of three-toed dinosaur
    footprints pressed into it, a rim of mossy boulders and ferns,
    giant fossil ribs arching out of the far corners, and fern-leaf
    crowns on the landing-pad posts.
  - Its own jail: a cage of bones with knobbed ends and a horned skull
    on each back corner. Its own bump: a twig nest with three speckled
    eggs. Its own pit: a tar pit, glossy black, with big bubbles that
    swell and pop and old ribs beside it ("Gloop! A die sank in the tar
    pit!").
  - The dinosaurs roam right round the board on a loop outside the
    tray: a long-neck and a triceratops (which stops to graze) on the
    outer lane, two little raptors dashing past them on the inner lane,
    and two pterodactyls circling overhead. Nothing crosses the dice.
  - Its own picture in the battlefield list.
  - On the money shelf as "Dino Valley" at $2.99 (`dino_valley`, a
    one-off purchase that Restore brings back). The locked card and its
    preview say "$2.99". Family tester mode lends it like every paid
    item. Battlefields can now be money-only, the way dice already
    could.
  - Before anyone can buy it, `dino_valley` has to be created in App
    Store Connect as a Non-Consumable at $2.99.
- A News post for Dino Valley.

## v1.138.0 — 2026-10-20 · requested by David

### Added
- **Neon dice, $1.99.** David: "make a new cool dice that is worth one
  or two dollars", then of three designs, "I like the neon. Add it to
  the game in the store and write the $1.99 price tag and make sure
  it's available with admin mode." Black glass with a glowing pink tube
  round every side, cyan corner marks and a faint grid. They leave a
  pink and cyan trail of light as they roll, and a ring of light spreads
  across the floor where each one comes to rest. In the moat they fizz
  cyan sparks and sink like any die. Looks only: nothing about how they
  land is different.
  - On the money shelf as "Neon dice" at $1.99 (`neon_dice`, a one-off
    purchase that Restore brings back). The locked die's card and its
    preview now say "$1.99" instead of "Starter pack".
  - Family tester mode (the FAMILY code) lends it like every paid die.
  - Before anyone can buy it, `neon_dice` has to be created in App Store
    Connect as a Non-Consumable at $1.99.
- A News post for the Neon dice, the compass rose and the pizza.

## v1.137.0 — 2026-10-20 · requested by David

### Changed
- **The Pizza die, redrawn.** David: "make the pizza dice look better",
  then "show me the redone pizza." It was one corner of a round pizza
  per side, a flat brown band of crust with four blocky pepperoni,
  which read as a cracker with stickers on it. Now every side is a
  whole square pan pizza seen from above: toasted crust round all four
  edges, a line of tomato sauce peeking out from under the cheese,
  melted cheese with browned blisters, a big pepperoni in each corner,
  basil leaves top and bottom, black olives at the sides, and the pan
  cut into eight slices. Owners get the new look automatically.

## v1.136.0 — 2026-10-20 · requested by David

### Changed
- **The Supporter die is a compass rose.** David, of five compass
  variations: "I like the teal one, the first one." Every side is deep
  teal with a twisted gold rope round the edge, a ring of gold ticks
  round the colour sticker and eight gold points radiating from it, so
  the sticker sits at the compass's heart. It replaces a grid of sixteen
  tiny paper boats that read as yellow smudges at die size. Anyone who
  already owns the Supporter die gets the new look automatically.

## v1.135.0 — 2026-10-19 · requested by David

### Changed
- **The Pirate Cove shark, rebuilt.** David: "I still think the shark
  looks terrible and it looks like it's floating upside down and I
  don't see any shark teeth." The old one was flat discs on the water
  with a paler patch at the front, which read as a belly. The new one
  is a solid grey-blue body with a dorsal fin standing up out of the
  water, two cartoon eyes on top of its head so there is no doubt which
  way up it is, pectoral fins, gill slits, and a vertical tail that
  sweeps side to side as it swims. Every few seconds it rears its head
  out of the water and snaps its jaws: a wide red mouth with a row of
  white teeth on each jaw, facing the camera. It still circles the ship
  and dives under the hull mid-ship.

## v1.134.0 — 2026-10-19 · requested by David

### Added
- **Winter on Snowy Hollow.** David: "On the snowboard, I want to see
  people having a snowball fight and I wanna see snowman being built
  and walking around." Three things, all off the tray:
  - A snowball fight beyond the far wall, between the two pines: two
    children in coats and bobble hats take turns winding up and
    throwing, the snowball arcs across, the other sidesteps and
    flinches when it lands, then throws back. Each has a heap of
    snowballs ready.
  - A snowman being built in the far right corner, where a snowman
    used to just stand: a child rolls a snowball that grows as it
    goes, the middle and the head rise onto it, the carrot nose and
    the top hat go on, the child steps back and bounces about it —
    and then it sinks into the snow and the child goes back for
    another. Fourteen seconds a snowman.
  - A snowman out for a walk along the front of the board between the
    wall and the landing pads, waddling from one side to the other
    and back, stick arms swinging, hat and blue scarf on.

## v1.133.0 — 2026-10-19 · requested by David

### Added
- **A river of lava round Volcano Rim.** David: "On the volcano, let me
  see a river of lava flowing around it and take away the fighting
  people." A river of lava now runs right round the outside of the
  rim: down both sides, behind the far wall and across the front
  between the wall and the landing pads, with dark stone banks and a
  glow on the ground beside it. The lava flows, clockwise seen from
  above: dark crust with streaks of orange and yellow sliding along
  the river. The rocks and lava pools along the edges stand on its
  banks.

### Removed
- **The fighters on Volcano Rim.** Gone, as asked. The torches and the
  far crate moved a step in from the edge so they stand on the river's
  bank rather than in it.

## v1.132.0 — 2026-10-19 · requested by David

### Added
- **Aliens on Moon Base.** David: "On the moon base do aliens walking
  around." Four little green aliens with big domed heads, black eyes,
  silver suits and antennae with lit tips wander the regolith beyond
  the far wall, each on its own slow figure of eight. Low gravity: they
  move in long slow bounds, arms swinging and antennae swaying with
  every landing. They stay behind the moon rocks and off the tray.

## v1.131.0 — 2026-10-19 · requested by David

### Added
- **A camel train on Desert Dunes.** David: "In the desert show me
  people riding on camels in the background." Three camels walk the
  dune beyond the far wall from left to right, two of them with a rider
  in a bright robe and a white headscarf, and come back in on the left
  when the last has gone off the right. Legs swing, heads nod with the
  step, and each camel rocks a little as it walks. They pass behind the
  cactus and the rocks and never touch the tray.

## v1.130.0 — 2026-10-19 · requested by David

### Added
- **A space battle under the Space Station.** David: "On the space
  station, add fighting spaceships with lasers shooting at each other in
  the background." Three pairs of fighters chase each other round a loop
  BELOW the deck, so they show in the two strips of stars beside it,
  fly under the station at either end and come out the other side. The
  ship behind fires forward, the one in front jinks, banks and fires
  back over its tail, and a bolt that arrives lights a flash on its
  target. White-and-orange ships with cyan lasers against dark raiders
  with red ones. Nothing crosses above the deck. The path leans with
  the wedge of space the camera sees, and sits inward at the near end
  so a ship that does not fit on an iPhone 15 is clipped by the deck's
  edge, not the screen's.
- A News post for the castle fights and the space battle.

## v1.129.0 — 2026-10-19 · requested by David

### Added
- **The fighters fight.** David: "Animate the guys fighting around
  castle courtyard." The two pairs of sword fighters outside the castle
  were posed still; now they circle each other slowly and take turns —
  one steps in with a swing, the other rocks back and parries, the
  blades cross and part, then it goes the other way. The fight is the
  same little figures on every board that has one: both castles, the
  jungle and the themed battlefields. All the movement is across the
  ground and in the swing of the blades, so it reads from the game's
  near-overhead camera.

### Changed
- **The fights moved into the open.** The day castle's corner tower
  roofs, the dusk castle's broken stumps and the jungle's big tree each
  hid half of a fight from the camera, which did not matter much while
  the fighters held still. The day castle's fights now stand beside the
  gatehouse (the campfire and crate take their old corners), the dusk
  castle's on open sand between the stump and the fallen tower, and the
  jungle's at the far-left corner, with the crate under the tree.

## v1.128.1 — 2026-10-19 · requested by David

### Fixed
- **The shark and the helicopters face the way they are going.** David:
  "the helicopter on the city look like they're flying sideways and the
  shark's tail is going through the boat." The path they share had every
  heading a quarter turn short, so both flew sideways, and the shark's
  long body stuck into the hull. The headings are right now, and the
  shark dives under the ship mid-ship — hidden for the whole crossing
  rather than clipped at the hull's side — and comes up on the other.

## v1.128.0 — 2026-10-19 · requested by David

### Added
- **A toy train round the Toy Room.** David: "Show a toy train going
  around the toy board." A loop of track is laid on the floorboards
  round the playmat — sleepers all the way round, rails on the
  straights — passing between the mat's near wall and the retreat
  pads. A green engine with a red cab, a chimney puffing steam and a
  yellow lamp pulls two carriages, each following the track at its own
  distance back so the train bends round the corners. One lap takes
  about half a minute. Nothing crosses the mat.

## v1.127.0 — 2026-10-19 · requested by David

### Added
- **People on Treasure Beach.** David: "Show surfers and sun bathers on
  the beach board moving around." Two surfers ride the sea along the
  top of the frame on bright boards, leaning into their turns and
  trailing foam; two sunbathers lie on striped towels on the outer edge
  of the sand and roll over now and then; two people in sun hats stroll
  the edge of each strip, turning round at the end of their beat.
  Nothing crosses the sand inside the walls.

## v1.126.0 — 2026-10-19 · requested by David

### Added
- **Animals on Sunny Farm.** David: "Add farm animals wondering around
  the farm board." Two cows on the grass behind the barn, three sheep
  along the outer edges of the side strips and three chickens pecking
  about between them. Each wanders its own slow figure-of-eight, slows
  to a stop at the turns the way an animal stops to graze — cows and
  sheep drop their heads to the grass as they slow, chickens bob and
  dart — and faces where it is going. They keep to the outside of the
  strips, behind the farm's own trees and bales, and never cross the
  field.

## v1.125.0 — 2026-10-19 · requested by David

### Added
- **Helicopters over Rooftop City.** David: "Add helicopters flying
  around the city board." Two of them circle the rooftop well above the
  neighbouring towers, one wider and higher than the other: a white one
  with a red stripe and a yellow one, each with a turning rotor, a tail
  rotor, skids and a blinking red tail light, banking into its turns.
  Big and bright on purpose — a small dark helicopter was a grey smudge
  against the night city. They fly whenever the board is drawing and
  hold still on the menus.

## v1.124.0 — 2026-10-19 · requested by David

### Changed
- **The goldfish on the Fish dice swim three times faster.** David:
  "The fish on the fish dice move too slow. Hard to see they are
  moving." One crossing of a side every four and a half seconds instead
  of fifteen, with a stronger kick and bob.

### Added
- **Fish on the Coral Reef.** David: "add swimming around the reef
  board." Eight little fish, each circling its own narrow oval in the
  sea beside and beyond the tray, at its own height and speed, nose
  first with its tail beating. Built for the game's camera: wide and
  flat so the shape reads from above.
- **A shark round the pirate ship.** David: "Add a shark swimming under
  the pirate boat." One shark, seen as it would be from the deck: a dark
  silhouette just under the surface with a fin breaking the water and
  foam off it, circling the ship — down one side, round the bow, down
  the other, and under the hull at the stern, where it is simply not
  drawn until it comes up on the far side.
- Both move whenever the board is drawing (battles and previews) and
  hold still on the menus, like the water. Nothing crosses the play
  surface. The arena preview tool takes `T=<seconds>` to run the
  board's idle life to a moment before a shot (`src/arena/boardLife.tsx`).

## v1.123.1 — 2026-10-19 · requested by David

### Fixed
- **The News tab catches up.** v1.123.0 went out with the suite's "the
  News tab is 4 minor versions behind the game" check failing, because
  the release command read the test result through a filter that
  swallowed its exit code. Nothing in the game was wrong; the gate is
  on the News content. This adds the post for the Cookie, Football and
  Volleyball redraws, and the release command now stops on a failing
  suite.

## v1.123.0 — 2026-10-19 · requested by David

### Changed
- **The Volleyball dice are curved panels, not a quilt.** David: "make
  the volleyball dice look better." Every face was split into four
  quarters, each with its own diagonal stripes and grainy edges, and it
  read as a harlequin quilt. Now each face carries one curve of wide
  panels — white, blue, yellow, white — bending across it like the
  panels of a ball, with a clean dark seam between each pair and a soft
  dome of light on every panel. Painted per side, so each is the same
  clean picture. Stickers untouched.

## v1.122.0 — 2026-10-19 · requested by David

### Changed
- **The Cookie dice are a regular, classic chocolate-chip cookie.**
  David, of the v1.120.0 cookie: "No, make it look like a regular
  classic chocolate chip cookie." That one was pale gold with neat
  little ovals stuck on — a sugar cookie with buttons. Now the dough is
  warm tan-brown, lumpy and lit from the upper left, browner where it
  baked; the chips are proper morsels, rounded and a little irregular,
  a good size, in a warm chocolate brown rather than black, each sunk
  into the dough with the dough darkened round its base where it
  melted. No sugar sparkle, no pale cracks. Stickers untouched.

## v1.121.0 — 2026-10-19 · requested by David

### Changed
- **The Football dice, again, cleaner.** David, of the v1.119.0
  football: "I don't like this football." That one was busy and dark: a
  heavy grain over a red-brown hide, a ladder of seven thin laces boxed
  in by dark seam channels, and taped-on stripes with dark edges. Now it
  is the football everybody draws: a warm chestnut hide, smooth but for
  the faintest grain and lit from the upper left; one clean white spine
  with five fat laces across it and nothing boxing it in; two thin white
  stripes at the right-hand end. Stickers untouched.

## v1.120.0 — 2026-10-19 · requested by David

### Changed
- **The Cookie dice, again, in full colour.** David, of the v1.117.0
  cookie: "I still don't like the cookie." That one was still a mask —
  one ink over the shell — so a chip was a ragged splat of the same
  brown as the shadow round it, and it read as mud on sand. The cookie
  now mixes its own paint: golden dough, lighter where it rose and
  toasted where it caught the oven, with cracks showing the paler
  inside and sugar glinting on top; and the chips are clean, rounded,
  slightly oval chocolate chunks, each turned its own way, with a lit
  shoulder, a darker rim and a glint. Big ones well apart, a small one
  here and there. Stickers untouched.

## v1.119.0 — 2026-10-19 · requested by David

### Changed
- **The Football dice are pigskin with a real lace panel.** David:
  "make the football dice look better." It rendered as a brown wicker
  cube: the pebble was a tight checker grid that read as basket weave,
  the hide was muddy, and the laces were thin and half under the
  sticker. Now the hide is the colour of a real ball with a fine hex
  grain, a thick white spine with seven laces crossing it sits in the
  left third of each face, and the two white end stripes sit on the
  right, both clear of the colour sticker. Stickers untouched.

## v1.118.0 — 2026-10-19 · requested by David

### Changed
- **The Basketball dice are orange, with a basketball's seams.** David:
  "make the basketball dice look better." It was a brown box: the hide
  started at a rust brown, the pebble was heavy and dark, and the curved
  seams sat so close to each face's edges that every side wore a dark
  rounded frame. Now the hide is a real basketball orange with a fine,
  quiet pebble, and the seams are the ones everybody draws: a straight
  seam across and down, meeting under the colour sticker, and a curved
  seam either side bowing in round the sticker's rim. Stickers
  untouched.

## v1.117.0 — 2026-10-19 · requested by David

### Changed
- **The Cookie dice are a baked chocolate-chip cookie.** David: "make
  the cookie dice look better." It was a flat tan with round dark dots
  on an even grid, which rendered as leopard print. Now the dough is
  mottled golden with toasted patches, crackle lines and sugar glints,
  and the chips are irregular chunks of different sizes, each with a
  gloss on its shoulder and a darker ring of dough melted round it,
  spaced so no two merge. The lattice wraps at the tile, so the sides
  meet without a seam. Stickers untouched.

## v1.116.0 — 2026-10-19 · requested by David

### Changed
- **The Golf Ball dice are a white ball with fine dimples.** David:
  "make the golf ball look better." On the table it was a grey, knobbly
  cube: the shell started grey, and six big dimples to a side shaded
  from dark to white read as pebbles stuck on. The shell is white now
  (the die's own shade map rounds it), there are over nine small,
  shallow dimples to a side — a soft dark centre with a whisper of lit
  rim — and the lattice is turned eleven degrees so it reads as a ball
  rather than a grid. Stickers untouched.
- **Rooftop City is a better night.** David: "Keep the same night time
  city aesthetic but make it look better." Still night, with light in
  it: every neighbouring tower wears a painted window grid on all four
  sides and the tallest blink a red beacon on the board's clock; the
  streets below have lamp pools and traffic streaks; the roof is
  moonlit blue-grey with a painted safety line, two puddles holding the
  sky and far less sealant scribble; the lighting is split sodium-warm
  against blue fill. The shelf thumbnail is regenerated from the new
  palette.

## v1.115.0 — 2026-10-18 · requested by David

### Changed
- **The goldfish on the Fish dice swim.** David: "On the fish dice, can
  you make the fish look like they're swimming around on the dice?" The
  sides are painted as water only, and the fish sit on two clear layers
  that the GPU slides across each side, nose-first, with a bob and a
  kick. The top school swims one way and the bottom school the other,
  and each side starts at a different point. Repainting a side every
  frame would cost more than the rest of the board; moving a picture
  costs nothing. They swim whenever the board is drawing (previews and
  battles) and hold still on the menus, like the water. The colour
  stickers are separate pieces on top, so the fish pass under them. The
  shop card keeps the still picture, drawn from the same fish
  (`src/dice/goldfish.ts`, `src/dice/fishSwim.ts`).
- **Every money shop item shows its price.** David: "Add the prices to
  all the money shop items." A buy button showed a dash until Apple's
  store answered, and for good when it would not (the Starter pack until
  it exists in App Store Connect, or no connection). It now shows the
  phone's own price when it has one and the US price until then, and
  the "are you sure" question always says what it costs. Apple's own
  sheet still shows the real price before anything is charged.

### Tools
- `tools/die-preview` takes `FISH_T=<seconds>` to show where the fish
  have swum to, since the preview has no clock of its own.

## v1.114.0 — 2026-10-18 · requested by David

### Added
- **Season pass rewards explain themselves.** David: "On the season pass
  you should be able to click on rewards and see a description of it."
  Every tile opens a short card: what it is, which level and row, and
  where you stand (yours, how many XP and wins to go, or needs the Gold
  Pass). Dice and battlefields have "See it"; a locked Gold reward has
  "Get the Gold Pass".

### Changed
- **Description boxes fit the screen and say less.** David: "shorten
  the description boxes to not go off the screen to the left and right.
  and dont overcomplicate the description." Popups were losing their
  width limit (`src/ui/placement.ts` now carries width, maxWidth and
  minWidth to the wrapper), and the product and reward wording is cut
  to one line each.
- **Previews show the item and its name together.** David: "it shows
  the name and description and the equip button early. make the items
  load faster when previewing them." The name bar now waits for the
  board to draw (with a 2.5s limit so a preview can always be closed)
  and fades in with it. Every battlefield's floor and ground is painted
  in the background on the menu, after the dice faces, so a battlefield
  preview no longer paints them on the tap (`src/arena/warmArenas.ts`;
  35 pictures, about 8.5 MB).
- **The Ivory dice are whiter.**
- **No umbrellas or tower roofs at the bottom corners of the boards.**
  David: "get rid of the umbrellas at the bottom of the arenas where
  it's unnecesary." The near corners are low posts now, so nothing
  stands between the player and their own dice; the far corners keep
  their scenery.
- **The castle courtyard has no cracks in its flagstones.**

### Fixed
- **"Get the Gold Pass" now lands on the Gold Pass**, not just the top
  of the Store. It gave up if the Store had not laid itself out within
  thirty frames, which on a phone it often had not; it now waits up to
  three seconds for the page to be measured, then glides.

## v1.113.0 — 2026-10-18 · requested by David

### Added
- **The Starter pack is on sale.** David: "Move the starter pack out of
  the coming later and into the full store." $4.99 for 1,500 coins and
  the Supporter die, offered in a player's first two days with the game,
  as the family planned it. Family tester mode always shows it, since
  every family phone is long past its two days.
- **The Supporter die**, which is what had kept the pack parked: it did
  not exist. Deep sea teal with a fleet of little antique-gold paper
  ships, the studio's own mark, painted by a new `paperShips` pattern.
  Money-only (`paid: true`), so it is not on the trophy ladder or the
  coin shelf, and its locked card says "In the Starter pack". It is
  owned through the purchase record, so Apple's "Put it back" restores
  it on a new phone and RESET cannot take it; the 1,500 coins are spent
  like any coins and are not restored.
- The in-app purchase review screenshot now shows all six products.

### Needs doing in App Store Connect
- A sixth in-app purchase: `starter_pack`, Non-Consumable, $4.99,
  display name "Starter pack", description "1,500 coins and the
  Supporter die." Until it exists the shelf shows its price as a dash
  and buying it says it did not go through.

## v1.112.0 — 2026-10-18 · requested by David

### Changed
- **"Get the Gold Pass" on the Cups tab takes you straight to it.**
  David: "When you click 'get the gold pass' on cups it should take you
  directly to the bottom of the page on the shop where it shows the gold
  pass. Make sure to make the scrolling flowing and not just like
  teleporting." It opened the Store wherever you last left it. Now the
  Store glides down to the Gold Pass card: eased in and out, 0.55 to
  1.1 seconds depending on how far it has to go, so you watch the shop
  go by rather than jump. A gold ring breathes round the card when it
  lands. A finger on the screen stops the glide; with Reduce Motion on
  it is the phone's own short scroll instead (`src/demo/glide.ts`).

## v1.111.0 — 2026-10-18 · requested by David

### Changed
- **Every battlefield redesigned so no two look alike.** David: "relook
  at all the boards and dice and make them better looking with better
  graphics. Make sure each board looks totally different don't just make
  different color castles. And make sure each trap matches its board name
  and board matches its name." Seen side by side, all twenty were the same
  tray with the same black railing for a jail; Sky Kingdom was built from
  the castle's battlements and Frozen Lights from the space station's
  walls. Now each has its own floor, walls, surroundings and jail — a
  chocolate bar in Candy Meadow, a ship's deck at sea in Pirate Cove, hex
  basalt with glowing lava seams on Volcano Rim, a playmat with a road in
  the Toy Room, and the Sunset Castle is a ruin at dusk rather than the
  Castle Courtyard in orange. Plan and per-board table:
  `docs/board-redesign.md`.
- **Every trap is that board's own hazard.** The bump and the pit were the
  same ball and square everywhere in a different colour. Now: a snowman
  and a frozen pond, a smoking rock and a lava pool, a haystack and a mud
  puddle, a gumdrop and chocolate fondue, a bulkhead beacon and an
  airlock open onto the stars, a beach ball and an open toy box, and so
  on for all twenty, with the words in the hints and callouts to match.
  The physics is untouched: same sphere, same square hole, same
  difficulty on every board.
- **A die going into the pit gets a buzz and the pit "gulps"; a die that
  glances off the bump gets a light tap and the bump squashes.**
- **The dice look solid.** Shading is baked into the die (lighting stays
  off on purpose, see `DieMesh.tsx`), stickers look set into the face
  with a thin bevel and highlight while the colour itself is unchanged,
  and 26 pattern skins lost their jagged edges.
- Every board keeps its moving parts moving between rolls during a
  battle (at the same gentle twenty frames a second water already used),
  not only the boards with water.
- The Sunset Castle's picture in the Items screen is a ruin too.

## v1.110.0 — 2026-10-18 · requested by David

A full audit of the game, the website and the admin. David: "do a deep
dive investigation to the entire app and also the website and the admin
back end and look for any issues with coding or memory leaks or
bloating". Nothing here changes how the game plays.

### Fixed
- **Closed cups paid prizes.** A battle was scored against every cup the
  phone had ever fetched, so with the Cups tab saying "No cups are
  running", five Hard wins in a row still paid a closed cup's coins and
  trophies, and a cup opening next week built a streak early. Only cups
  the tab shows as running count now (`scorableTournaments`).
- **Quitting a friend battle left it half-running.** The friend never saw
  you leave, challenges stopped arriving, and your next ordinary battle
  had a rival that never rolled and paid nothing. Leaving now ends it
  properly and tells the friend's phone.
- **A double tap on Play could put an ad over a battle.** While an owed
  ad was loading, the second tap started the battle and the ad then
  appeared on top of it, or the first tap reset the race. One start at a
  time now, and a player who quits during the wait is not dropped back
  into a battle. Starting the ad system on a bad connection is capped at
  six seconds too, so Play never waits longer than that.
- **No ad right before a live friend battle.** The other phone does not
  wait; the ad stays owed for the next ordinary start.
- **RESET could delete season-pass and cup rewards for good.** It emptied
  everything owned, including Ice, Fire, the season battlefields and
  Amethyst, none of which can be earned twice. It now clears only things
  bought with coins in the shop.
- **A cup prize that is a trophy-ladder die or battlefield stayed
  locked.** Those pay their coins and trophies only now.
- **The money shelf could stay on "not on this phone" all session** if
  the App Store answered late, and purchases approved later (Ask to Buy)
  did not show up until the next battle. The shelf and the coin count
  now update the moment anything changes. A phone that cannot reach the
  App Store says so instead of offering buttons that always fail, and
  tries again three more times over the next few minutes rather than
  giving up for the session.
- The "UNLOCKED" callout could pop up on the menu after quitting.

### Faster, lighter
- **One copy of three.js instead of two** (Metro now resolves every
  `three` import to its CommonJS build): about 900 KB less JavaScript,
  a fifth of the bundle.
- **Memory no longer climbs battle after battle.** Every die built its
  own shape and, in colour-blind mode, its own symbol pictures, and none
  were ever freed: roughly 20-60 MB after a hundred battles. Dice now
  share one shape and the symbols are cached.
- The background painting of dice pictures pauses during battles, so
  throws no longer stutter in the first seconds after launch.
- The home screen no longer redraws itself every five seconds when no
  challenge has changed.
- Two-player only draws while dice are moving, not sixty times a second
  for the whole battle.
- Only the music track that plays is loaded, not all four at launch.
- Finished ads release their listeners; dead code removed.

### Website and admin (deployed separately)
- A player who has been blocked can no longer send challenge popups to
  the person who blocked them (it reads as "not playing right now", so
  the block stays private). Battles left running by two dead phones end
  on their own. Player ids can no longer be used to peek at strangers'
  battles.
- The login page only returns you to pages on this site.
- Announcing an update no longer deletes every phone's push address when
  Apple refuses the message for a reason that is ours, not the phone's.
- A support reply cannot be emailed twice by a double click.
- Bug-report and contact-form spam limits hold under failure, and the
  contact form limits by sender, not by the email address typed in.
- Admin lists are capped, and rate-limit bookkeeping rows are hidden
  from History.
- Database rule tightenings (who may approve ideas, votes tied to their
  question) are written as `hq/supabase/migrations/20261018_audit_fixes.sql`
  and are NOT applied yet: the session cannot reach the database.

## v1.109.0 — 2026-10-14 · requested by David

### Added
- **Tap anything in the money shelf for the whole story.** David: "Add
  the ability to click on any of the real money purchases to see the
  full description of it." Each card says "Tap for the full story" and
  opens a description: what you get, how long it lasts, what happens on
  a new phone. The Gold Pass lists every Gold reward level by level. On
  sale and not yet owned, it offers "Buy for $X", which still goes
  through the usual "are you sure?" first. The family-only COMING LATER
  cards open too, but can never be bought.

### Changed
- **Every button that battles a friend is yellow.** David: "Make the
  battle button against your friends yellow." The profile's "Battle
  [name]", the picker's "Ask them" and the "Battle!" that accepts a
  challenge now match the yellow Battle button on each friend's row,
  with dark text so it reads.

### Fixed (before anyone saw it)
- The Store's popups (the description, "Buy this?", "Thank you") are
  drawn over the whole screen. Drawn inside the shelf, they centred on
  the shelf, which is far down a long page — opened from the Gold Pass,
  the middle of the popup could be below the bottom of the phone.

## v1.108.1 — 2026-10-13 · requested by David

### Changed
- **"Adverts" is "ads" everywhere a player reads it.** David: "Change
  adverts to ads." The Store ("No more ads"), the family tester ads
  line, every News post, and the privacy page on the website.
  "Advertising" as a heading stays — it is a different word.

## v1.108.0 — 2026-10-13 · requested by David

### Added
- **A Battle button on a friend's profile.** David: "Add a battle button
  when you're on a specific friend's profile." It sits right under their
  name and opens the same mode-and-difficulty picker as the Battle button
  on their row in the list, so a battle sent from either place is the
  same battle. The row's button stays too.
- **The products still to come, in the Store — family only.** David: "go
  back to [what we want people to buy] and add them into the store just
  so I can see what they look like." In family tester mode (the FAMILY
  code) the Store now shows a COMING LATER section under the real shelf:
  the starter pack, money-only dice sets and money-only battlefields,
  drawn as they would look, with their prices greyed and what each is
  waiting on. None of them can be pressed or bought, and nobody outside
  tester mode sees them — a Buy button that cannot work is worse than no
  button, and App Review rejects them.

### Not included
- **Dice Club** stays out, as David asked on 5 Oct ("take Dice Club out
  for now").

## v1.107.0 — 2026-10-13 · requested by David

David, 13 Oct 2026: "Make a paid season pass bought with real money in
the shop (we'll figure that more out later). Make most of the good
rewards only in the paid version and the people who have the paid
version have the paid and unpaid rewards."

### Added
- **The Gold Pass**, $2.99 in the Store for Season 1 (a placeholder
  price until the family settles it). It adds a second row of rewards
  under the season pass, on the same thirty levels. A Gold Pass holder
  is paid both rows.
- **The Gold row**: Snowy Hollow (level 6), the Fire Dice (level 12),
  Volcano Rim (level 30), and coins at every other level — about 2,500
  over the season. Never trophies: those are rank, and rank is won, not
  bought.
- **The free row keeps the Ice Dice** (now at level 20) so somebody who
  never pays still has something special to climb to, plus its coins and
  trophies at every level.
- **Buying part-way pays at once.** Buy the Gold Pass at level 15 and
  Gold levels 1 to 15 are paid on the spot. Every Gold level is paid
  exactly once, after battles, after buying or putting it back, and at
  launch.
- The Cups tab shows both rows, the Gold row dimmed until it is yours,
  with a button that goes straight to the Store.

### Notes
- Anybody who already earned the Ice Dice or Snowy Hollow on the free
  row keeps them. If the Gold row later reaches something they own, it
  pays its value in coins instead, as before.
- One product per season (`season_pass_1`), because a product id is
  forever. Season 2 will be a new product.
- Needs creating in App Store Connect as a Non-Consumable before it can
  be bought. JavaScript only — no new build.

## v1.106.0 — 2026-10-05 · requested by David

David, 5 Oct 2026: "we do want to launch with [purchases]", and the
build that carries them. This is the change that needs that build.

### Added
- **Purchases are on.** No more adverts ($3.99), and the coin pouch,
  chest and vault ($0.99 / $4.99 / $9.99). The four products the family
  chose on 31 Aug; four more stay parked for the reasons written in
  `products.ts`.

### Removed
- **Dice Club**, the $4.99-a-month subscription. David: "take Dice Club
  out for now, I don't think we can keep up with that yet." A monthly
  charge is a promise of something new every month. It was never on
  sale, and is now out of the catalogue rather than parked.
- **Ask to Buy.** When a child taps Buy on a phone in a Family Sharing
  group, a grown-up is asked first. The Store now says so ("Asked a
  grown-up") instead of "that did not go through", and the purchase
  arrives by itself once they say yes.
- **Push notifications are on**, for "a new update is ready" messages.
  They are asked for from Settings, never at launch.

### Fixed (before anyone could hit it)
- The purchase code was written against an older version of the
  purchase library. In the current one a purchase is answered on a
  listener, not by the call that opens the sheet, and every transaction
  has to be FINISHED — otherwise iPhone replays it on every launch and
  Google refunds it after three days. Both are handled now, and a
  replayed purchase can never pay out twice.

### Native — this needs the new build
- `runtimeVersion` is raised to **3.0.0**, in the same change as the two
  new native modules (`expo-iap`, `expo-notifications`). Build 9 and
  earlier stay on v1.105.0 until the new build is installed. That is the
  pin working, not a fault.

## v1.105.0 — 2026-09-30 · requested by David

"Make the color of the fire dice more orange. Not just orange, I mean
more fire colors. The logo at the bottom of the home tab and the logo on
startup are not the paper and ink logo I wanted a long time ago, so go
back and get those paper and ink logos and use it. Get rid of the emojis
when you click on a dice at the top and there's an emoji, but I DONT
WANT ANY EMOJIS IN THE GAME!"

**No emoji anywhere in the game — not even in its data.** v1.104.0 took
them off every screen (the one at the top when you tapped a die was the
preview title, which began with the die's emoji). This goes further: the
`emoji` field is deleted from every die, battlefield, ladder rung and
rival, so there is nothing left for any screen to show. And text from
outside the game has its emoji stripped on the way in
(`src/game/noEmoji.ts`): Game Center nicknames — which are friends'
names and the name on a friendly battle's scoreboard, and which Apple
lets people fill with emoji — and anything typed into the HQ board's
news or cups, including what an older version saved on the phone.
`tests/noEmoji.test.ts` now scans the whole game, data included.

**The Paper & Ink logo, on startup and on the Battle tab.** The startup
card was the one screen still dark from before Paper & Ink, showing a
plain drawn die and the paper-white ship. It is paper now, with the
Paper & Ink logo — the app icon David chose, two ink-outlined dice
showing the same colour over the six-colour bar, cut from the icon's own
layers (`assets/logo/`) so they are the same drawing — and the studio's
ink ship. The Battle tab at the bottom of the home screen carries the
same logo dice instead of the plain die. The phone's own launch colour
in `app.json` is paper too, so the launch does not flash; **that part
needs the next build** — until then the phone shows its old dark launch
screen for a moment before the paper card.

**The Fire dice are fire-coloured.** The shell was charred black with
thin orange cracks. Every side now burns: flames rising from the bottom
edge, pale gold at their roots through amber and orange to red at the
tips, over a glowing ember-red ground with sparks. Each colour sticker
sits in a thin dark ring, because fire is made of exactly the red,
orange and yellow of three of the faces and a flame running up to the
orange sticker would hide it. The Store card is a full fire picture.

## v1.104.0 — 2026-09-30 · requested by David

"Get rid of any emojis and use the proper icons for each item."

**No emoji on any screen.** Everything the game hands over is now drawn
as itself, through one new component (`src/demo/ItemIcon.tsx`): a die is
its painted shell, a battlefield is its picture, a ladder rung is the
item it gives, and a payout is the game's own drawn coin or trophy.

- **The reward popup** — every one of them: unlocks, purchases, cup
  prizes, season pass levels, and the "still yours" note for Snowy
  Hollow and Volcano Rim. It showed the item's emoji.
- **The season pass** tiles for the Ice and Fire dice, Snowy Hollow and
  Volcano Rim, and the item chip on a cup's prize row.
- **The opponent card** while matching: each rival had an emoji (a
  crown, a clover, a shield). Now it is their initial on a disc in one of
  the game's colours, always the same colour for the same rival.
- **The words:** "UNLOCKED: 🍒 Ruby Dice!" is "UNLOCKED: Ruby Dice!", the
  preview title no longer starts with an emoji, the bug report title
  lost its ladybird, and the tutorial's padlocks and trophy are the
  words "Free!" and "Nope" and the drawn trophy.

The plain ✓ tick and ✕ close mark stay — they are text drawn in the
game's ink, not colour emoji. The dice, battlefields and ladder rungs
still carry an `emoji` field in their data; nothing on screen draws it,
and `tests/noEmoji.test.ts` fails if a screen ever does again.

## v1.103.0 — 2026-09-30 · requested by David

"Fix the button on the cups screen to make it look full and not
partially black. I only want one or two cups and there shouldn't be any
always on cups. On old board that have the water trap I don't like that
diamond instead I wanna see the water moving in all the ponds flowing
maybe some little waves in there something to show that it's real
water."

**The Cups button is solid.** Its spacing was applied to the orange face
instead of the button as a whole, and the black drop shadow is drawn
from the top of the whole button, so a black band showed above the face
and another below it. Fixed in the shared card (`src/ui/placement.ts`),
so every button with spacing is fixed at once — including a few cards on
the Friends screen that had the same band, and the Friends screen's
side-by-side buttons, which now share their row evenly as their styles
always asked.

**One or two cups, none always on.** The Gauntlet — the cup built into
the game with no end date — is gone. Every cup comes from the HQ board,
at most two are shown, and any cup marked always-on or with no closing
date is left off. A week with nothing on the board shows no cups and
says so. The Amethyst die was The Gauntlet's prize: whoever won it keeps
it, and it can be won again only when a board cup offers it.

**Moving water, and no diamond.** The moat's foam edge was a ring drawn
with four sides — a diamond at 45 degrees to the square hole. On the
water moats (castle, sunset castle, jungle, and the beach, cove, reef
and glade) the surface is now moving water: slow swells of lighter and
deeper colour, rippling light that wobbles and drifts with the current,
and foam lapping at the square edge. The castle's pond and pool, the
jungle's lagoon, pool and river (which now runs along its length), and
the pools in the water worlds move the same way. Pits that are not
water — lava, sand, the hatch — keep their own surface with a proper
square edge. The moat water is nearly solid now: all that ever showed
through the old see-through surface was the floor tiles.

**Battery.** A battle on a board with water keeps drawing while the dice
are still, so the water does not freeze mid-wave — at twenty frames a
second (`WATER_IDLE_FRAME_MS`), not sixty. Menus and result screens
still stop the board entirely.

## v1.102.0 — 2026-09-30 · requested by David

"Add a season pass with levels and exp you earn are counted towards the
season pass. Make the rewards be small amounts of coins or trophies that
slowly increase in amounts the higher level you go. Make this season pass
have the fire and ice dice as the way to obtain them and also make the
volcano rim and snowy hollow arenas unlocked through the season pass
only."

**The season pass — Season 1, Fire & Ice.** Every finished battle against
the computer earns experience: Easy 40 / 25 / 15 for a win, a draw or a
loss, Medium 60 / 35 / 20, Hard 90 / 50 / 30. Friendly battles earn none,
the same as they earn no coins. Thirty levels, each needing a little more
than the last (120 XP for level 1, rising 15 a level; about 10,000 in
all, around 170 Medium wins). Every level pays: odd levels coins, 20
rising to 160; even levels trophies, 4 rising to 17. Paid on the spot,
with a popup, through the same `payPrize` a cup prize uses.

**Four levels are the only way to get four things:** the Ice dice at 6,
Snowy Hollow at 12, the Fire dice at 20 and Volcano Rim at 30. The Fire
and Ice dice are off the Store shelf; Snowy Hollow and Volcano Rim are off
the trophy ladder.

- **Nobody loses anything.** Anybody who had already climbed past Snowy
  Hollow (1,475) or Volcano Rim (5,750) keeps them — handed over once, on
  the first launch of this version, with a popup saying so, and never
  again, so the old ladder is not left open through the back door.
  Anybody who bought the Fire or Ice dice in the day they were on sale
  keeps them, and their level pays 1,000 coins instead.
- **The ladder was respaced** to close the two holes, keeping its three
  rules: the top is still exactly 10,000 (Marc's request of 27 Aug), every
  step is bigger than the one below it, and **no rung moved up** — every
  reward above Midnight Dice now comes the same or sooner. Steps from
  Midnight Dice: 350, 400, 450, 500, 550, 650, 700, 850, 950, 1050, 1150,
  1250. No Game Center achievement is affected; the highest trophy
  achievement is 1,150, which did not move.

**Where it is:** a card at the top of the Cups tab — level, a bar to the
next one, and the whole track of thirty rewards; tap the die or the
battlefield on one to preview it. The result screen now says "+60 XP ·
season level 8" under the coins. In the Inventory, the four show "Pass
level N"; their preview button says "Season pass level N".

**It is free.** The paid season pass parked in `products.ts` is still
parked — selling one needs StoreKit and a new build.

The two price votes on the HQ board for the Fire and Ice dice no longer
decide anything, since neither is sold now.

`tests/seasonPass.test.ts` adds nineteen checks, each of the important
ones mutation-tested, including that the old ladder cannot hand out the
two battlefields after the one-time hand-over, and that no rung moved up.

## v1.101.1 — 2026-09-30 · found by the test suite

**A resting Fire die's flame could drift over the colour on top.** Every
flame born at rest got the same small random sideways push as a flame in
flight, and that push was bigger than the outward lean that keeps
resting flames off the top face — so on an unlucky run, one flame in
forty-five drifted back in over the colour that IS the roll. The suite
caught it after v1.101.0 had shipped. Resting flames now lean outward
with no random push; across three hundred simulated runs the nearest one
came no closer than 0.47 from the die's centre, against a limit of 0.41.
The Ice dice's mist had the same pattern with a thinner margin and got
the same fix.

## v1.101.0 — 2026-09-30 · requested by David

"Can the fire when it's rolling show signs of charring the ground around
it after it hits the ground and then you could just remove the char
after a few seconds and then also can we do the same concept with ice
like dice made of ice and when it touches the ground, it freezes the
ground around it a little bit and maybe freezes the pond and you see it
like half sticking out of the pond frozen."

**The Fire dice scorch the ground.** Wherever a burning die comes down
it leaves a black scorch mark, with sparks and a puff of smoke off the
impact, and another under where it stops. The marks fade away on their
own after about four seconds. A die that has been put out in the moat
leaves none, and no mark is ever left floating on the water.

**New: the Ice dice.** A die made of ice — pale cracked facets with
bubbles frozen in them — that breathes cold mist which spills down its
sides, sparkles, and frosts the ground wherever it lands. On Hard, a die
that goes into the moat freezes the pond: the ice races out across the
water from where it went in, with a crack of cold and chips of ice, and
the die is caught half sticking out of it. The pond stays frozen for a
few seconds after the die is fished out, then thaws. The Store card has
icicles and frost painted on, like the Fire dice's flames.

**Looks only.** The frozen pond is a picture over the water: the die
underneath still sinks and is fished out on exactly the same clock as
any other die, so the ice never makes the moat safe. Only the die's
picture is held in the ice. The mist and the flames are never born over
the face on top, which is the roll.

**The price is a placeholder** — 1550 coins, just above Fire, until the
boys vote on it.

### Behind the scenes
The fire's particle pool moved into its own file so the fire and the ice
share one set of rules (`src/dice/particles.ts`), with the marks in
`groundMarks.ts` and the ice in `diceIce.ts`. `tests/effects.test.ts`
adds thirteen checks, each mutation-tested, including one that fails if
the ice ever reaches for the physics or changes the sinking clock.

## v1.100.1 — 2026-09-30 · requested by David

"I see it in the store now, but the picture of it when you're looking at
it just shows a black die with a red line on it — it doesn't show fire.
Can it show fire in the image?"

**The Fire dice's Store picture now shows fire.** The shelf picture is
painted by the same code as the die's shell, and the shell is charred
wood — the flames on the table are drawn by the 3D scene, so the card
never had them. It now has four tongues of flame painted up from the
bottom, white-yellow at the root through orange to red at the tips.
Only the Fire dice's card changes.

**The flames no longer freeze between rolls.** Found while fixing the
card: to save battery, the battlefield stops redrawing whenever the dice
are still during a battle, which would have left the Fire dice's flames
hanging in mid-air between every throw. A battle with the Fire dice on
the table now keeps drawing. It costs a little battery, only for whoever
has them equipped.

## v1.100.0 — 2026-09-29 · requested by David

"Can you make a pair of dice that are on fire where it shows flames
coming up from the dice while they're doing it. And if it lands in the
water, then it shows the fire going out and you know smoke coming up."
Then, after seeing a preview page: "Are you able to do an over the air
update to add the flaming dice so we could see it in the real game and
then the boys could decide how much they want to charge for it."

**Fire dice, in the Store.** A charred-wood shell with embers glowing in
the cracks, and real flames: they trail behind the dice through the air
and burn in a ring round each die once it stops. On Hard, a die that
lands in the moat goes out — a splash, a white burst of steam, a dark
puff and the last sparks — and the pool keeps steaming for a few
seconds. The doused die comes back out charred and smoking, and the
next throw lights it again with a whoosh.

Tap it on the Store shelf to see it burning on the battlefield before
buying, like any other die.

### The price is a placeholder
**1500 coins**, just above Galaxy, the dearest die on the shelf, because
it is the only one that moves. Marc and AJ are deciding the real price —
it is up for a vote on the HQ board — and changing it is one number and
another over-the-air update.

### It never hides the roll
The first render in the real arena had a flame sitting on the top
sticker, and the top sticker is the roll. At rest the flames are now
born just outside the die's outline and never over its top face, and
`tests/fire.test.ts` fails if a resting flame is ever found there. The
flames also started out two-thirds additive, as on the preview page, and
on the castle's pale floor that washed them out to white; they now
cover what is behind them rather than lighting it.

### Why this could go out over the air
It is a particle pool and a small shader — JavaScript and three.js, no
native module and no new package. The fire has no body in the physics
world and nothing in the settle rule can see it. It is built only while
the Fire dice are on the table or in their preview, so every other die
costs exactly what it did.

## v1.99.1 — 2026-09-25 · requested by David

"Make push notifications for when there's a new update."

**Everything but the last step, and the last step needs a build.**

Done and deployed: the `push_tokens` table, `POST /api/push/register`
(authenticated with the same device secret every other write from the
app uses), `POST /api/push/announce` (behind the HQ token, one message to
everybody, with no way to address a single player — nothing needs it and
an endpoint that could would be an endpoint that could be made to),
`src/game/push.ts`, and a Settings row that hides itself while the
module is absent. All four endpoints were exercised against the live
site.

### Why it is switched off rather than shipped
`expo-notifications` is native code. Per the rule this game learned the
hard way on 25 Aug 2026, adding it means raising `runtimeVersion` in the
same change — and raising `runtimeVersion` is what correctly stops new
JavaScript reaching binaries that cannot run it.

**No new binary can be made from a session.** `eas build
--non-interactive` was attempted and stops at "Distribution Certificate
is not validated for non-interactive builds", which needs a person at a
terminal. So raising the runtime now would ship a feature nobody can use
AND freeze every over-the-air update for the family until somebody
managed a build. Waiting is the cheaper of the two by a long way.

`src/game/pushSdk.ts` is the switch, built in the same shape as
`adSdk.ts` because it has the same hazard: Metro bundles a `require()`
with a literal string whether or not it ever runs, the module reaches
for its native side at module scope, and a try/catch does **not** save
you — Metro's loader catches the throw first and escalates it to a red
screen. The five steps to turn it on are written at the top of that
file, and `tests/push.test.ts` fails if any of them disagree with each
other: the require, the dependency, the config plugin and
`runtimeVersion` are one state, and any mixture of them is the crash.

### Decisions worth keeping
**Permission is asked from Settings, never at launch.** iOS gives an app
one chance at that prompt, for good, and a prompt on first launch —
before a child has seen a die roll — is the one most likely to be
refused forever. The launch path only ever re-registers a token that
already exists, silently, because iOS rotates them and a token nobody
re-registered is a phone that quietly stops being told anything.

**Nothing in push.ts may throw, reject or block.** Every exported
function is wrapped, and a test asserts it: a game that would not start
because a permission prompt did not answer is a far worse bug than the
feature is a feature.

**A push token is an address, not an identity** — issued by Expo, useful
only for routing to one install, stored against the player id only so it
can be deleted on request, and joined to nothing else.

### Verified
Typecheck, 846 tests, Metro bundle. Three mutations — the require turned
on without the package or a runtime bump, a second file reaching the
module, a catch removed from push.ts — each caught by the test written
for it. Both endpoints exercised live: bad tokens rejected, unknown
players rejected, announce refused without the HQ token, over-long
titles refused, and a dry run against the real table.

## v1.99.0 — 2026-09-25 · requested by David

"Make the surroundings of all arenas on all the maps more decorative and
maybe put like people fighting on some of them."

**Ten more props on every one of the sixteen themed battlefields** — 13
to 23 on the simpler ones, 17 to 27 on the richer — and eight more on
each of the four bespoke scenes. Every one is drawn from that arena's own
palette and kinds, so the snow stays snow and the reef stays reef; three
new kinds (`crate`, `signpost`, `campfire`) were added because what most
of them were short of was furniture that reads as somebody LIVING there
rather than more landscape.

### People fighting, on nine of the twenty
A new `duel` prop: two figures built exactly like the prisoners — same
capsule body, same ball head — with their blades crossed. On the six
themed arenas where a fight belongs (snow, desert, volcano, cavern, cove,
toybox) and on the castle, the sunset castle and the jungle. Not the
space station, where a sword fight would read as a costume.

**Crossed blades, because of the camera.** The first version posed them
the way you would draw a duel side-on — one lunging, one braced behind a
shield — and rendering it showed why that is wrong: this camera looks
almost straight down, so a lunge reads as a lean and a raised sword reads
as a stick. The second version crossed the blades in the UPRIGHT plane
and came out as a barbell joining two heads, because from overhead two
blades crossing vertically project onto the same line. Laid nearly flat
and angled across each other, the X is an X from the one angle anybody
will ever see it from. Three renders, two of them wrong.

### The jail pen casts a shadow the test suite cannot see
The first placement put every arena's duel in the open ground behind the
jail, which is the widest space on the board. Rendering showed a sliver
of one head over the pen's back wall and nothing else: the pen's platform
stands 1.15 high directly between the camera and the middle of the back,
so a prop there is **inside the frame and behind a wall**.

Every existing test asks whether a prop is inside the frame. None of them
asks whether something is standing in front of it — and a prop that is
hidden throws nothing, looks like nothing, and reads in the source
exactly like one that works. That is the same class of bug the whole
`tools/arena-preview` folder exists because of. The back band now starts
outside the pen's width, and the rule is written down in the placement
notes and enforced for the shared spots.

### The bespoke four share one list of places
`EXTRA_SPOTS` in `src/arena/sceneryProps.tsx`. The castle, the sunset
castle, the jungle and the station hand-write their scenes and cannot
reach into `themeData`, so without this their new props would be eight
coordinate pairs repeated across three files with nothing able to check
them. One exported list, one test, covering all four — outside the tray,
clear of every figure, on screen at both phone shapes, and out of the
pen's shadow.

### Verified
Typecheck, 840 tests, Metro bundle. Two mutations on the new test — a
spot moved into the pen's shadow, a spot moved off screen — each caught.
All twenty arenas rendered and looked at, which is the only thing that
could have caught any of the three problems above.

## v1.98.0 — 2026-09-25 · requested by David

"Put a little x over the color when your opponent gets it in game."

The scoreboard's opponent row said this by fading a dot to 22% opacity.
That is a difference in BRIGHTNESS between two small circles, read from
across a room, at speed, mid-battle — the hardest kind of difference to
read and the easiest to mistake for a shadow. A cross is a SHAPE, and a
shape survives being small. Both signals are kept: the untaken dots still
sit back, so the row reads as "these are gone, these are still out there"
before you look at any one mark.

The dots went from 10 to 13 points. A cross inside a ten-point circle is
four points of stroke and reads as a smudge.

### It shows in Skirmish now, which is where it matters most
The row was drawn in Color Rush and Ultimate only. Skirmish has **one
shared jail**, so a colour the opponent takes is a colour taken off you —
the single place in the game where "your opponent got it" is a loss
rather than a scoreline. Color War still has no such row and wants none:
two colours are in play and both already sit on the scoreboard beside the
scores.

`opponentColors` in `src/game/modes.ts` answers it per mode rather than a
six-line expression inside a three-thousand-line component, because the
wrong answer puts a cross on a prisoner still sitting in the jail — which
tells a player they have lost something they have not. Skirmish reads the
figures on the far battlement rather than a second list, so the crosses
cannot disagree with what is on the board.

### One ink rule, not two
There is no single ink that works: a dark cross vanishes on the palette's
Blue and a white one vanishes on its Yellow. `inkOn` picks per colour, and
it is the rule the colourblind face stickers have used since they were
written — extracted out of `src/dice/symbols.ts` so the two cannot drift.
A sticker and a cross disagreeing about Yellow is the kind of thing nobody
notices until Yellow looks broken. Measured: 5.4:1 on Red at worst,
13.9:1 on Yellow at best, against WCAG's 3:1 floor for a graphic.

### The row is its own file, so it can be looked at
`OpponentDots` was pulled out of `DiceDemoScreen`, which wraps a live 3D
canvas and cannot be rendered in a browser. `tools/screen-preview` draws
the real component in all four states rather than a copy of its markup
that would drift.

### Verified
Typecheck, 839 tests, Metro bundle, and rendered. Three mutations — the
Skirmish row reading the player's own rescues, Color War drawing a row it
should not, and the ink rule pinned to one colour — each caught by the
test written for it, and the last also broke the existing colourblind
test, which is the proof that the two now share one rule.

## v1.97.0 — 2026-09-25 · requested by David

"I only want like one or three cups at a time and they should be much
harder and they're gonna change every week or two so don't make a new
dice or arena every time and don't name it champion dice."

Four instructions, all correcting v1.96.0, which shipped a few hours
earlier and got all four wrong.

### One to three, never more
The game bundled four cups and the board added more on top, so a busy
week put five or six cards in the tab. It now bundles **one** — The
Gauntlet, the standing challenge — and the board may add **two**. One to
three, exactly as asked.

`liveTournaments` enforces the cap rather than trusting whoever fills the
table in, because the table is filled in weekly, from a browser, months
from now, by somebody who will not remember the rule — and the failure is
a Cups tab with nine cards, which nobody would call a bug and everybody
would stop reading.

The cap is applied to the **rotating** cups rather than by trimming a
merged list, and that detail is the whole safety of it: trimming the end
is the obvious way to cap a list and it would drop the standing cup
exactly when the board is busiest, taking the prize die off every phone
for a fortnight with nothing to say it had happened.

Which two cups run is decided by the **order they arrive** — the board's
own `sort_order` — and only then are the survivors arranged easiest
first. Sorting before slicing answered the wrong question: it would have
put on whichever pair happened to be gentlest rather than the pair at the
top of the list. Rendering the tab is what caught it.

### Much harder
The Easy three-in-a-row is gone, along with the two Medium fours. What
ships is six Ultimate wins in a row on Hard. The week's cups on the board
are five Skirmish on Hard and six Color War on Medium, both to 8 October.

A word of caution written into `AGENTS.md`: a streak compounds. At
roughly even odds, five in a row takes about sixty battles to hit and
eight takes five hundred, so raising the target is not a linear dial. It
is one number in one row on the board and can be changed any day without
a release.

### Don't make a new dice or arena every time
Written into `AGENTS.md` as a standing rule and into the `TournamentPrize`
type where somebody adding a cup will read it. A weekly cup pays coins and
trophies. There is exactly **one** win-only die and it lives on the
standing challenge — so it is always winnable, only ever won once, and
does not vanish when the week turns over. When an item prize is right, it
is one that already exists; winning something already owned pays its
shelf price in coins instead, so reusing one costs nothing.

That is also why the bundled Skirmish cup no longer gives away Treasure
Beach: handing out a battlefield was the thing not to repeat.

### Not "Champion"
The die is **Amethyst**. The reason the old name jarred is four lines
above it in the source: `sheen` is the polished finish shared by Gold,
Silver, Copper and Ruby, and every one of those is named for what it is
made of. Champion named the achievement, so the fifth member of a set of
materials was the one that did not say what it was. Deep violet polished
stone is exactly what this is.

The id changed too, with a migration in `loadWallet` mapping `champion` →
`amethyst`. An id in `owned` is how the game knows a thing is yours, so a
rename without it takes the die off anybody who had already won it — and
the only way to win it is six Hard wins in a row, which is the last thing
to make somebody do twice. Almost certainly nobody had one; "almost
certainly" is why it is eight lines rather than an argument. The
migration also de-duplicates, since the Collector achievement counts
entries and a save holding both names would have been handed a free set.

### Verified
Typecheck, 833 tests, Metro bundle. Six mutations, each caught by the
test written for it — including the two that had no test until they were
run: dropping the wallet migration, and dropping its de-duplication.

## v1.96.1 — 2026-09-25 · requested by David

"Make the platforms the much lighter more pastel colors from before."

The retreat platforms went from each arena's own scenery colours to the
exact palette hexes in v1.95.0, so a freed prisoner walks onto its own
colour. That part was right; the shade was not. Six fully saturated
squares at the bottom of the screen shouted over the battlefield they sit
on — and, worse, competed with the FIGURES standing on them, which are
the same six colours and are the thing you are meant to be watching.

"From before" is the six pastel beach towels the castle had — pale pink,
pale blue, pale green, pale gold, lavender, peach. Those were always, by
eye, soft versions of the same six colours, so this is not a revert: each
pad keeps the colour it belongs to and is simply painted pale.

`pastelOf` in `src/game/colors.ts` does it, and **keeps hue exactly** —
only lightness and saturation move, so a pale pad is unmistakably the
pale version of its prisoner rather than a second colour that happens to
look nearby. The numbers are measured from those towels, which sat at
77–92% lightness with saturation near the top: 84% lands in the middle of
that, and a saturation floor stops the two muted colours (red and green)
arriving as grey smudges, which is what lifting lightness alone does.

Applied in `laneColors` rather than in each arena. Four places draw that
row, and a shade applied at three of them is a bug nobody would see until
they equipped the fourth battlefield.

Separation between pale tints is weaker than between the full colours —
pale gold and pale peach especially — and that is accepted rather than
missed. A pad is a hint and never the game signal: a roll is read from
the dice faces, which are untouched, and the figure on the pad is the
full colour. Nothing is ever decided by telling two pads apart.

The test that pinned `pad === prisoner.hex` now asserts the relationship
instead — pale, lighter than the figure on it, same hue, not washed out —
so retuning the shade does not mean editing a table of hexes that says
nothing about why. Two of those assertions were wrong first time and
mutation testing found both: one was written as a step ("much lighter
than before") and Purple already sits at 73% lightness, so the rule is
an absolute floor rather than a delta; and the saturation-floor test ran
over the six palette colours, none of which reach the floor, so deleting
the floor passed. It is exercised with a muted colour directly now, and
the comment no longer claims red and green need it — they do not.

Looked at in Chromium on the snow, castle and space battlefields, in
Color Rush and in Color War.

## v1.96.0 — 2026-09-25 · requested by David

"Rework the entire cups tab to be online tournaments, against AI for now,
with unique rewards like some extra gold, trophies, and even a dice or
arena. You should have to achieve a certain amount of wins in a row in
the specific game mode and difficulty of the tournament."

### The bracket is gone
A cup used to be a knockout: pay 50 or 150 coins, play four rounds
against the same opponent roster, and lose once and both the run and the
fee are gone. Three things were wrong with it. It charged coins for the
chance to lose them, which is a casino's idea of a reward and a poor one
for a five-year-old. It paid only coins, so winning one changed nothing
you could look at. And "cup" meant a list baked into the binary, so a new
one needed an App Store release.

A cup is now a standing challenge: **N wins in a row, in one mode at one
difficulty**. Free, because there is nothing to enter. A loss resets the
streak and costs nothing else. **A draw leaves the run where it is** —
Skirmish is the one mode that can end level, often enough that "four in a
row" would otherwise mean something much harsher there than in the other
three, for a reason nobody chose.

Nothing is entered, so nothing can be entered by accident. Every finished
battle is offered to every cup and each decides for itself whether a
battle in that mode at that difficulty counts. That deleted `cupRoundRef`
— the flag that existed because a casual game started from the home
screen could once knock you out of a 150-coin run you had paid for — and
the four places it had to be cleared.

`scoreBattle` in `src/game/tournament.ts` holds that loop rather than
`finishRound`, for the reason `friendsLoad.ts` exists: the interesting
property is that a battle reaches ALL of them, and a grep through a React
component cannot check that.

### Online, and exactly how much
The list is fetched from `dice-battles-hq.vercel.app/api/tournaments`, a
new public read-only endpoint over a new `tournaments` table. So a cup can
be added, retuned or retired for every installed copy of the game with no
release and no over-the-air update — a row sharing an id with a bundled
one replaces it. Fetched cups can carry `opens` and `closes` dates, which
makes a cup a real event with a deadline rather than a menu item. One is
running now (Autumn Rush, to 31 October).

The **four bundled cups deliberately have no dates**, and a test enforces
it: a date baked into the binary would expire on a phone that never gets
another update and leave the tab permanently empty with nobody able to
fix it. They are the floor; the server is the ceiling.

The opponents are the game's own rivals — David's "against AI for now" —
and the screen says so in as many words. No invented players, no invented
ranking.

### Unique rewards
Every cup pays coins **and trophies**, through a new `awardTrophies` that
is deliberately not `setTrophies`: that one is the cheat code and flags
the save as `cheated`, and a player shut out of Game Center for winning a
tournament would be punished for playing the game properly.

Two carry an item. Skirmish Sprint gives **Treasure Beach**, an 1100-coin
battlefield off the Store shelf. Ultimate Gauntlet gives the **Champion
dice** — deep royal violet under the same polished finish gold, silver,
copper and ruby share, and the only thing in the game money cannot reach.
It needed a third route through the wardrobe (`prize`), because "no price
and no unlock" already means free-to-everyone — that is how Ivory works —
so a prize die without the flag would arrive in every cupboard on install
and count toward the Collector achievement for nothing.

Already own the item? You get its shelf price in coins instead. A prize
that evaporates because you bought the battlefield last week is worse
than no item prize, and a second copy is not a prize either.

### One per mode
The old three cups were three difficulties of the same game, so two of
the four modes had nothing to play for at all. There is now one for each:
Courtyard Streak (3 × Color Rush, Easy), Color War Duel (4 × Color War,
Medium), Skirmish Sprint (4 × Skirmish, Medium), Ultimate Gauntlet
(5 × Ultimate, Hard).

### Verified
Typecheck, 816 tests, Metro bundle. Eight mutations — the mode gate
removed, a draw breaking the streak, the prize paying twice, the item
handed over rather than its price, `awardTrophies` flagging the save, the
`prize` flag dropped, closed cups kept in the list, and validation waved
through — each caught by the test written for it. The screen was looked
at in Chromium in all four card states (won, running, dated, not yet
open), which is how the deadline got moved off the title row.

## v1.95.0 — 2026-09-25 · requested by David

Four things in one message: freed prisoners should walk to the platform
of their own colour in Color War and Ultimate; the Color War platforms
should be whichever two colours the round drew; Skirmish should get the
same treatment; and the Records tab should count games PLAYED as well as
won, plus battlefields and dice, with "Bought" gone.

### Every prisoner now keeps one lane, and the pad under it is its colour
Cell 0 of the jail, pad 0 of the retreat and slot 0 of the battlement are
one lane running straight down the board, and a freed prisoner never
leaves its own. Paint the pad with the lane's colour and a rescue lands
on its own colour in every mode, with nothing having to know which mode
is being played:

- **Color Rush, Ultimate, Skirmish** — six colours, six lanes, one each.
- **Color War** — your three fill lanes 0–2 and your opponent's 3–5, so
  the left half of the row is your colour and the right half theirs,
  whichever two the round drew.

Colour Rush was not named in the request and is included anyway: it is
the same code path, the same six-colour board and the same six pads as
Ultimate, and it is the mode a five-year-old plays first.

This **replaces `firstFreeIndex`**, which handed out the lowest free
slot. That existed for AJ's bug report of 24 Aug 2026 — "the soldiers
sometimes in ultimate go to the same spot" — and a fixed lane cannot
collide either, for a stronger reason: `makeUnits` gives every figure its
own `jailIndex`, so no two figures have the same slot to be sent to.
Hole-filling was tidy; lanes are tidy AND meaningful. `tests/game.test.ts`
asserts the distinctness directly rather than by replaying an exchange.

The colours reach the scenery as one new prop, `padColors` — the single
piece of game state an arena is told (`src/arena/arenaProps.ts`), built
from the prisoners on the board rather than from the mode, so the row
that is painted cannot disagree with the row figures are sent to. Every
arena keeps its own material as the surround: a themed rim in the sixteen
themed battlefields, a dyed towel in the castle, a woven mat in the
jungle, a lit landing panel in the space station. The station's pads were
already the only ones that glowed and were also the only ones you could
not read — the light was a ring of radius 0.26 sitting entirely under the
figure standing on it, so it is a panel now.

All four were looked at before shipping, in Chromium, through the real
components: `tools/arena-preview` grew a `MODE=` switch and now renders
the four bespoke arenas as well as the sixteen themed ones.

### Records counts what you played, not just what you won
"Total games played and games played for each mode and difficulty", and
the three columns reconcile: the difficulties and the modes each add up
to the same total, so a finger down either column is right. A TIE is a
game played — it is the one outcome that never reaches
`applyMatchResult`, because a draw moves no trophies, so the count is
taken beside the ad counter where every finished battle passes exactly
once. A friendly battle against a friend still pays nothing and counts
nothing.

Saves written before today know their wins and nothing about their
losses, so an old save starts at the floor it can prove — the battles it
won. That undercounts forgotten defeats, which is the honest way round;
the alternative is inventing losses that never happened.

**"Bought" is gone**, replaced by battlefields and dice. It counted the
length of `wallet.owned`, which is the things paid for with COINS and
nothing else — so it read 0 for a player who had climbed six rungs of
the ladder and owned six battlefields, and it went up when you spent
money rather than when you played. The two that replace it count
everything you have, however you came by it.

## v1.94.0 — 2026-09-25 · requested by David

Two things: "add another part to the explanation to the how to play at
the end of it that if you want to see the rules again it'll be in
settings", and "change the ranks name to boards or something else".

### How to play now says where to find it again
A seventh page, "Come back any time", pointing at the gear on the home
screen and How to play inside it. The tutorial opens itself once and
then never again — correct, and exactly why the page is needed: the
moment it closes, somebody who wants the rules back has no reason to
think they still can.

`tests/tutorial.test.ts` now checks that last page against the real
button rather than against a copy of the words, because the page turns a
fact into a PROMISE: move the button and the page becomes directions to
somewhere it is not, which is worse than the silence it replaced.

### Ranks is now Records
**Not Boards**, and that is the one word it could not be: *the board*
already means the battlefield everywhere in this game — including in the
bottom bar's own source comment, four lines above the label. A tab
called Boards sitting next to a tab called Battle would be two names for
two different things that sound like the same thing.

Records is what the page holds. Its first section is literally headed
YOUR RECORD, and the ladder and world rankings sit under that without
promising a league table the game does not have. The tab and the page
heading changed together — `tests/layout.test.ts` compares the two and
fails if only one moves.

### Also
- A news post, so the tab quietly changing its name is not a surprise.
- `TutorialScreen` takes an optional `startPage`, always 0 in the game.
  It exists so `tools/duo-preview` can photograph a page six taps in,
  which a screenshot cannot reach on its own — and both new screens were
  looked at before this shipped.

## v1.93.0 — 2026-09-17 · requested by David

"Also have the list of your friends load faster."

### What was actually slow
Opening the Friends tab did three things in a row, and only the last of
them put anything on screen:

1. ask Game Center for the player's name — a system call that on a cold
   start can still be showing its own sign-in sheet;
2. publish this player's profile — a write, a full round trip;
3. read the friends list — the round trip the player is waiting for.

Steps 1 and 2 have nothing to do with what the screen draws. They were
in front of it because they were written in that order and it read
sensibly. The read now goes out at the same moment as the other two, so
the wait is **one round trip instead of two plus Apple**.

Starting the read early is safe, and not by luck: it is authenticated by
the player id and the device secret, and neither of the two things that
can change an identity mid-screen touches either — `refreshName` changes
the name, `replaceFriendCode` changes the code.

### And it remembers
The panel is mounted only while it is open, so closing it destroyed the
list and reopening it started from a spinner — even two seconds later,
with the answer already known. `src/game/friendsCache.ts` keeps the last
list for the session, so reopening draws the friends immediately and
then quietly updates. In memory, not on disk, on purpose: a list from
last week would be wrong for longer than a blank one is blank.

An empty list counts as an answer. "Nobody yet" appears at once rather
than after a spinner.

### The part that made this testable
The sequence moved to `src/game/friendsLoad.ts` with its four steps
injected, because the fix is an ORDERING and an ordering inside a React
component is something a test in node can only grep for. The suite now
holds the publish open and proves the list still arrives.
`tests/friends.test.ts` had two tests that grepped the old shape; they
moved too, and now run the logic instead of matching the source.

One more thing found on the way: `refresh` cleared the flag that stops
the four-second poll from overtaking it, but only on paths that
returned normally. It is a `finally` now — anything that threw would
have switched the live-updating list off for good.

## v1.92.0 — 2026-09-17 · requested by David

"Add a thing in the friends tab that lets you share your friend code with
someone via a text or something like when you go to share a video."

### Sharing a code
The Friends tab's own code card now has a **Share my code** button. It
opens the phone's ordinary share sheet — Messages, WhatsApp, Mail,
AirDrop, whatever is on the phone — carrying a written message with the
code in it and a link on `papershipstudio.com/add/<code>`.

The message and the link are passed to the sheet as SEPARATE items, on
purpose: iOS only draws the rich preview card — the logo, the title —
for a URL handed over on its own. Folded into the message string it
sends as a wall of blue text with no picture. The message ends with the
link as well, for the apps that take only one item.

### The picture in the message
`hq/src/app/add/[code]/page.tsx` is a new page on the website, and its
Open Graph tags ARE the picture: an app cannot put an image into
somebody else's text message, so Messages fetches the link and draws its
own card from the page's metadata. The card image
(`hq/public/images/dice-battles-card.png`, 1200×630) is the app icon on
the studio's cream with the six face colours along the bottom edge. The
page also looks the code up, so the preview reads "Marc wants to play
Dice Battles with you" rather than something generic.

### Tapping the link
`app.json` now registers the `dicebattles://` scheme and claims
`applinks:papershipstudio.com`, and the site serves
`/.well-known/apple-app-site-association`. With both in place iOS opens
the game straight from the message; the game reads the code out of the
URL, opens Friends and asks "Add Marc?" — it never adds anyone on its
own. Only hosts that actually serve the invite page are answered, so a
link from anywhere else is ignored rather than turned into a question.

**This one needs a new BUILD to work end to end.** A URL only reaches an
app because Info.plist claims the scheme and the entitlement claims the
domain, and both are baked in by Apple. On the TestFlight build that is
out today the share sheet, the message and the preview card all work,
and the link opens the web page — which is what that page is for: it
shows the code big enough to type in by hand.

## v1.91.0 — 2026-09-11 · requested by David

"A lot of skins don't have any of the designs on some of their sides."
Said twice, and the second time he was still right — v1.90.0 fixed ten
and left seven.

### What v1.90.0 missed, and why
That release measured each face's brightest point against its darkest —
"does this face have light and dark in it". Every skin it missed has a
busy BACKGROUND that scores well on that while its actual subject is
absent:

- **fish** — four orange goldfish at y=8..56 on the painter's canvas,
  and not one square of the cube net covers that patch. Every side was
  plain rippling water, all six agreed about it perfectly, and it
  measured as fine.
- **waffle** — the skin is chicken AND waffles. The two drumsticks land
  on the painter's canvas, which is what the Store card shows, and on no
  square of the net. **Every card in the game promised chicken and every
  die delivered a plain waffle grid.**
- **denim** — orange stitching on two sides out of six.
- **lavender** — sprigs on two out of six.
- **basketball**, **ivory**, and the three `satin` ladder prizes — patchy
  in the same way.

Found by rendering all fifty dice, six sides each, and LOOKING at them.
That is what should have happened the first time; the measurement was
doing the looking's job and doing it badly.

### The test, third version
1. v1.90.0 compared each face with the busiest face of the same die.
   Cannot see a skin whose subject is missing from all six equally —
   which is exactly what fish was.
2. Adding "how much of the face is not its background colour" caught
   denim and basketball but still not fish, for the same reason.
3. **Compare every face with the SHELF PICTURE** — the painter's own
   canvas, the image the Store card shows. That is the picture the skin
   was written to draw, and every side of the die has to carry as much
   as it does. This is the one that works, and it is what found waffle.

Verified by removing fish, denim, waffle and basketball from the
per-face set one at a time and watching it fail each time: 4%, 43%, 44%,
56%.

One exemption, with its reason: `galaxy` is excused the colour-count
measure, because soft nebula gradients plus a random star field make one
face count three times the colours of a neighbour that is visually just
as full. Rendered and looked at before granting it.

## v1.90.0 — 2026-09-11 · requested by David

"A lot of skins don't have any of the designs on some of their sides and
it's just a blank one or two colors. I think this is because I asked you
to make each side unique but I also want every side of the dice, if
possible, to be a continuous pattern. Make sure you fix all this."

He diagnosed it himself, and correctly.

### What was wrong
Since v1.76.0 each side of a die takes its own square of one continuous
design, laid out as a paper cube net. That is right for a design that
TILES — zebra stripes, marble, honeycomb, stars genuinely run round the
die — and wrong for a design that is one OBJECT. A painter that places
its motif at particular SHEET coordinates puts it on the two or three
squares it happens to cover and leaves the other three or four empty.

It looked perfect everywhere anybody had been looking: the shelf
thumbnail only ever shows the middle square of the net.

**Ten skins**, found by measuring rather than by eye: pizza, baseball,
donut, watermelon, bowling, tennis, football, lemon, blossom, circuit.
Some were at literally 0% — a face with nothing on it at all.

### The two wishes, and why they are not in conflict
"Every side unique" and "every side continuous" cannot both be had by
every skin, and which one applies is a fact about the design rather than
a preference:

- A design that tiles is continuous round the die, and its six sides are
  six different views of it. Those are untouched — most of the set.
- A design that is one object is not a wallpaper and never was. A pizza
  die has a pizza on each side; it does not have one pizza smeared across
  a flattened cube with four sides of bare cheese. For those,
  "continuous" means the motif repeats per face, which is also what a
  real die of pizzas looks like.

`PER_FACE_MOTIFS` in `patterns.ts` is that list, with the reasoning
written above it, and `patternPixels` wraps the coordinates for anything
in it. One change at the dispatch, rather than editing ten painters.

### Added
- **`tools/die-preview/audit.ts`** — every side of every die, measured
  for how much of the design it carries. This is what found the ten, and
  it would have found them months ago.

### Two tests, and one of them was a trap I walked into
- **"Every side of every die carries the design"** is new, and runs on
  every skin except the deliberately shapeless ones. Each face's own
  brightest point is measured against its own darkest, and compared with
  the BUSIEST face of the same die — never a fixed number, because ruby
  is a dark stone and volleyball is nearly white, and any threshold
  suiting one would libel the other.
- **The join rule's exemption is now read from the code**, via
  `isPerFace()`, instead of a hand-written list of two metals that would
  have had to grow to fourteen.

The trap: the first version of the blank-side check ran ONLY on the skins
exempt from the join rule. Taking a skin out of the per-face set then
removed it from the check in the same move — so the fault could be
reintroduced and nothing would say a word. Found by doing exactly that on
purpose: pizza came out of the set, went back to blank sides, and the
suite stayed green. It now runs on all fifty, and the same mutation fails
it at "one side carries 0% of the design".

## v1.89.0 — 2026-09-11 · requested by David

"Make the ruby, copper, silver, and gold all have the exact same skin and
texture just different colours. Make sure they're all shiny."

### Changed
- **One polished surface, four colours.** Gold, Silver, Copper and Ruby
  all use `sheen` and differ only in `body` (the material) and `ink` (the
  colour the hotspot reaches). Ruby and Copper were still on the old
  sheet-positioned highlight that v1.86.0 fixed for the other two, so
  **only two of their six faces caught the light** — and since you see
  three faces at once, they mostly read as a flat brown and a flat dark
  red.
- **Three painters deleted, not left unused.** `brushed`, `ruby` and
  `copper` are gone. The note in `tests/currency.test.ts` had already
  been uneasy about the first of them — Silver was rewritten into gold's
  polished sweep back in August and the two only passed the
  no-two-skins-alike rule "on a technicality", being two painters with
  two ids. Three more copies of one look, each free to drift, is not a
  better answer than one.
- **Ruby and Copper lifted.** Ruby's `#8e2f4a` went nearly black once the
  polished shadow came off it; Copper's `#b56a3d` was the colour of a
  dull penny.

### The suite refused the first ruby, and was right
`#c0304f` came back at **ΔLab 19 from the RED face colour**, against a
bar of 28. The shell surrounds the six face stickers and the six colours
are the entire game signal, so a shell that close hides a face. Ruby
leans magenta instead of brighter — `#b02a5c`, ΔLab 32.7 — which is also
what separates a garnet from a fire engine.

### Two tests that had to change their minds
- **"No two dice skins are the same picture"** now exempts `sheen`
  alongside `plain` and `satin`, because four dice sharing one picture is
  exactly what was asked for. The exemption is not free: those four fall
  under "every shapeless skin is a clearly different colour", which is
  the rule that makes sharing a picture safe.
- **The metals' exemption from the smooth-join rule** checked that each
  face reached 235 on the red channel, which is really asking "is this
  skin pale" — ruby is a dark stone and failed at 231 with a perfectly
  good highlight on every side. It measures each face's own brightest
  point against its own darkest now, in luminance, which is what a
  highlight actually is and works whatever colour the skin is. Verified
  by putting the old sheet-positioned sweep back and watching gold fail
  at a range of 23.

## v1.88.0 — 2026-09-11 · requested by David

"I played 4 games and still haven't gotten any ads. Make sure the ad
happens when you press play again or start battle."

### Fixed — and the instruction was also the diagnosis
This file carried the opposite rule, in as many words: *"Due, but nothing
ready: SKIP it. Never make a child wait on a network fetch to get back to
their game — the next one comes around in three more games anyway."*
Good instinct, and exactly why there were no adverts.

An interstitial has to be FETCHED. The fetch only ever ran in the
background, and it needs the SDK to have finished starting up — which on
a cold launch it usually has not, because that start-up races the phone's
connection within a second of the app opening. So when the third game
ended there was nothing in hand, the advert was thrown away, `adDue` was
cleared, and the counter moved on to three games' time to do the same
thing again. Four games, no ads, exactly as reported.

- **A due ad is now waited for, with a cap.** Six seconds: long enough
  for a normal fetch, short enough that a phone in a tunnel is a pause
  rather than a hang. The SDK is started at that moment too if it never
  managed it at launch — by then there is demonstrably a player, a
  finished game and a working session.
- **A due ad is never silently thrown away.** `adDue` survives until an
  advert has actually been on screen, so a slow fetch costs a moment
  rather than three free games. The only exception is a binary with no
  ad SDK compiled in, where it truly can never happen.
- **The two ways out of the result screen are no longer the same call.**
  Start battle / Play again waits — that is what David asked for, and a
  few seconds before a battle starts is a pause before a game rather than
  an interruption of one. Going back to the MENU does not: that player is
  already looking at the menu, and an advert arriving six seconds later
  over it would be worse than none. A due ad it could not show stays
  owed, and the next Start battle pays it.

### A test that passed against broken code, twice
The new guard — "a due ad is never silently thrown away" — was written,
then verified by putting the bug back. It passed. Twice.

First it looked for a reason anywhere in the 700 characters before each
`adDue = false`, and `await waitForAd(` counted; moving the clear INTO
the give-up branch put it a few lines under exactly that phrase. Tightened
to read the branch on its own, it passed again — because the branch's
comment contains the words "`adDue` is deliberately LEFT SET", so
grepping for `adDue` found the documentation saying it was not there.

It now strips comments and pins the number of places that may clear the
flag at three. That is the third time today a test in this repo has read
its own prose and reported the opposite of the truth; every one was found
by breaking the code on purpose, and none by reading.

## v1.87.0 — 2026-09-11 · requested by David

"Add the ability to play someone on your friends list in a trophyless
friendly battle. When you click to initiate the battle it should give you
the option to choose the game mode and difficulty. The battle request
should show up on the other player's screen as a short couple second pop
up on the top of your screen where you can choose to accept or decline
and you can also see the battle request at the top of the friends tab."
And then: "you challenge someone who's on right now. It should be live
only."

### Added — the first real online play in this game
- **Challenge a friend, and battle them live.** Their prisoners move
  because their dice landed, not because a timer went off. Both phones
  send "these are the colours I have freed" about once a second and read
  the other's.
- **The picker sits in the friend's row**, not in a dialog: the list can
  be long and a modal over it loses which friend you were looking at.
  Mode and battlefield, then Ask them.
- **A banner slides across the top of whatever you were doing**, with a
  real countdown on it, and slides away after six seconds. Across the
  top and not over the middle on purpose — a challenge is an offer, and
  it has to be possible to ignore one without interrupting a battle
  already in progress. The same challenge also waits at the top of the
  Friends tab for as long as it is alive, for somebody who was mid-roll
  when the banner went past.
- **Trophyless, as asked** — and no coins, no cup progress, nothing to
  Game Center, and no step toward the advert every third game. Charging
  somebody an interstitial for playing with their brother is the wrong
  thing to monetise, and an ad between two people waiting to play again
  breaks the one thing this mode is for.

### Live only, which is the design
A challenge goes to somebody whose phone spoke to the server seconds
ago, and expires on its own after forty-five. There is no inbox and
nothing waits. A battle both people have to be present for cannot be
arranged an hour in advance, and a challenge that arrives while the
other phone is in a drawer is a disappointment with extra steps.

Presence is honest about what it can know: `last_seen` is stamped by
every authenticated call, and the friends screen makes one every few
seconds while it is open, so "on right now" means "spoke to us within
thirty seconds".

### Color Rush and Ultimate only, and why
Those two are INDEPENDENT races — each player works through their own set
of six, so a list of freed colours is the complete truth about the game
and two phones a second apart still agree about everything.

Skirmish shares ONE jail: both players reach into the same set, so a
second of lag means both can free the same prisoner. Color War puts both
sets of prisoners on ONE board, where the opponent's three are figures
whose positions are part of the round rather than a number. Either could
be done with the server holding the board; neither can be done by
exchanging a score. Offering them anyway would mean two children watching
two different games and disagreeing about who won.

The game says so on screen rather than leaving a gap.

### How it is built, and the one trade
- **Polling, not push.** The friends API is serverless functions, so
  nothing can hold a socket, and real push needs a native module, an
  Apple certificate, a permission prompt this 4+ game does not ask for,
  and a new binary. A roll takes about a second and a half from throw to
  settle, so a second of lag on the rival's score is about what watching
  somebody across a table looks like.
- **The first phone to say "I finished" wins.** Both run the same rules
  over their own board, so in an honest game that is whoever got there
  first; the server's only job is making sure the second claim cannot
  overwrite the first, which it does with `update … where winner is
  null`. Verified against the live server with two simultaneous claims:
  both phones came back agreeing on the same winner.
- **Leaving is a move, not a disconnection** — back out of a friendly
  battle and it is handed to the other player rather than leaving them
  racing a board that has stopped. A phone that simply goes quiet for
  twenty seconds shows up as `theyDropped`.
- That is trusting the client, deliberately. A friendly battle is worth
  nothing by David's own design, so there is nothing to win by cheating
  except lying to your own family — and arbitrating four game modes
  server-side for a game with nothing at stake would be a great deal of
  machinery defending an empty room.

### New, on the server
`battle_invites` and `battles` tables, `player_profiles.last_seen`, and
`/api/battles` + `/api/battles/live`. Deployed and smoke-tested end to
end against production before any of the app was written: challenge a
stranger (refused), become friends, challenge, see it, accept, both
sides pulse and see each other's colours, both claim the win at once and
agree who won.

`hq/src/lib/playerAuth.ts` lifts the device-secret check out of the two
routes that each had a copy, at the point where the battle routes would
have made a third. Those two are left alone: they work, they are covered
by tests that read their source, and rewriting a working authentication
path to tidy it is a poor trade.

## v1.86.0 — 2026-09-11 · requested by David

"Make the gold dice shinier." And: "there's no ads in the game."

### Changed — the metals
- **Every side of the gold die catches the light now.** The real fault
  was not the brightness. Rendering all six sides side by side showed
  **four of them completely flat**: the highlight was positioned across
  the unwrapped net, so it landed on two faces and missed the rest. You
  only ever see three faces at once, so most of the time the gold die
  was a plain yellow cube — which is what David was looking at. The
  highlight is measured per FACE now, shifted a little on each, the way
  a real cube's faces sit at different angles to one light.
- **Shiny is a narrow highlight, not a bright one.** The old sweep
  peaked at 1.5 against a mask that clamps at 1.0, so a third of the
  face sat at exactly the ink colour: a wide flat stripe with no shape
  in it. The same light is spent differently now — a small hard core
  inside a broad soft glow, deeper shadow either side, and a warm bounce
  so the dark parts read as metal rather than paint.
- **The brush lines stopped aliasing.** They ran at 1.1 radians per
  pixel — the Nyquist limit — so they rendered as visible stair-steps
  rather than fine lines, and were the loudest thing on the face.
- **Silver got the identical fix, and that is scope David did not ask
  for.** Done anyway and said out loud: it is the same fault in the other
  half of a two-skin family, and a gleaming gold beside a flat silver
  reads as a mistake rather than a decision.
- `tests/textures.test.ts` exempts the two metals from the smooth-join
  rule, with the reason written down: a highlight is a reflection of the
  light source, and a reflection stops at an edge rather than carrying
  round it. **The exemption is earned** — each exempt skin must have a
  highlight on all six sides, which is the thing that costs it the
  smooth join. Verified by reverting the fix and watching that check
  fail.

### Added
- **`tools/die-preview`** — one command to write a skin's shelf picture,
  or all six of its sides, straight to a PNG. It paid for itself on its
  first run: the shelf thumbnail showed a perfectly good highlight while
  four of the real faces were flat, and no amount of looking at the
  thumbnail would have shown that.

### Ads — what was actually wrong, and what is now findable
Nothing here is a confirmed fix, because none of it can be reproduced
without the phone. What can be said:
- **The code is ON and the SDK is in the bundle** — checked by building
  it and grepping, not by reading. `grep -c RNGoogleMobileAds` on the
  export returns 4.
- **The comments said the opposite.** `adSdk.ts` announced "CURRENT
  STATE: OFF" and `ads.ts` described the OFF arrangement, months after
  ads were switched on. That is the first thing anybody would read when
  asking why there are no ads, and it answered wrongly and with
  certainty. Both corrected.
- **A failed start-up was permanent for the session, and now is not.**
  `initAds()` ran once, at launch, within a second of the app opening —
  before the phone necessarily has a usable connection. The consent
  fetch then fails, `canRequestAds` is false, and there are no ads until
  the app is killed and reopened at a luckier moment. It can be tried
  again now, and `showAdIfDue` asks for another go when an ad is
  genuinely due — a moment when there is demonstrably a player, a
  finished game and a working session.
- **Settings now says where it got to, in family tester mode.** Every
  failure in `ads.ts` is swallowed on purpose, which is right for a
  player and useless for finding this out, and there is no Mac here to
  read a device log with. Type FAMILY and Settings prints one line:
  which step stopped, how many games are counted, when the next ad is
  due, whether one is waiting, and whether it would be a test advert or
  a real one.

## v1.85.0 — 2026-09-11 · requested by David

"The game is very slow and laggy when you click to open an item to view
it." And: "when a dice lands too close to the wall and doesn't land flat,
it teleports down to be flat, but don't make it do that, just make it
count whatever's on top like what it used to do."

### Fixed
- **Opening a die to look at it no longer stalls.** Measured, not
  guessed: one die's six sides is **192ms on a desktop** and several
  times that on a phone, and all of it was painted in the frame the
  preview was trying to appear in. That is the exact cost v1.76.0 added
  when a die stopped being one picture six times and became six that join
  up — the equipped die was warmed then, and every other die was left to
  pay at the moment of the tap.
  - All fifty-three are now painted in the background, one die per tick,
    **after** the shelf pictures and after the two heavy pages are built.
    It is the biggest of the warm-up jobs (4.4s of desktop painting), and
    nobody can open a preview before the shelf it is opened from exists.
  - It stops when the app goes into a pocket, like every other warm-up
    here.
- **A die that lands leaning is left exactly where it lands.** There was
  a righting step at settle: anything below `flatEnough` was turned
  square and dropped flat before the result was shown. Watching a die you
  just threw jump to a new position is worse than reading it at an angle,
  because it looks like the game moved your dice — and it did.
  - **The result does not change.** `topFaceColor` reports the nearest-up
    face, which is the same face the snap used to turn upward. The colour
    counted is the colour on top, before and after. The only difference
    is that the die is no longer moved to make it obvious.

### What that costs, measured
With the righting gone, the test harness now reports the REAL resting
angles rather than the angles of dice the game had already straightened:
roughly **5% of dice come to rest more than 18° off flat, 1.5% more than
37°**, and — the one that matters — about **0.5% rest close enough to a
tie that the counted colour is not readable off the die at all**. The old
`worstMargin > 0.05` assertion failed on its first run at 0.0258, which
is how that number was found rather than assumed.

So the suite now measures the tie RATE and fails if it goes above 2%,
instead of promising something the game no longer does. Putting the
righting back — for genuine ties only, or at all — is one line in
`DiceScene.tsx`, and `snapDieToNearestFace` and `TUNING.settle.flatEnough`
are both kept for exactly that.

### Added
- `topFaceMargin` — how far the winning face beats the runner-up. Once a
  die is not straightened before it is read, "is it flat" stops being the
  useful question and "is it obvious which face won" starts.

## v1.84.0 — 2026-09-10 · requested by David

"When I send a friend request, it should update on my phone in the
friends tab immediately when the other person accepts it and so I don't
have to close the friends tab and reopen it." And: "the colorblind mode
icon should be a shape."

### Added
- **The friends list keeps itself up to date while it is open.** It was
  fetched once, on open, and nothing ever changed it again — so an
  accepted request appeared only if you left the screen and came back.
  - **Polling, not push, and that is a real limit rather than laziness.**
    The friends API is a handful of serverless functions on Vercel, so
    there is nothing holding a socket. Real push notifications need a
    native module, an Apple push certificate, a permission prompt this
    4+ game does not ask for, and a new build through Apple. Asking again
    every four seconds while somebody is actually looking at the screen
    is the honest version of the same thing.
  - **It stops when nobody is looking** — the panel closing or the phone
    going in a pocket both end it. That is the rule v1.69.0 set for every
    repeating timer in this game, and a friends list polling from inside
    a pocket is exactly what that release was about.
  - **It backs off when the server is not answering**, doubling to a
    minute, and one success puts it straight back to four seconds. A
    failed poll is silent: the list on screen is still the last true
    answer, and replacing it with an error because one background check
    missed would be a worse screen than a slightly stale one.
  - **An unchanged answer is left alone.** Replacing the list object
    re-renders every row and every dice swatch on it; doing that every
    four seconds is a visible flicker on a long list.
  - **A poll cannot overtake a refresh.** Both write the same state, so
    a poll that started first and answered second would put the older
    list back on screen — long enough to watch a friend you just accepted
    turn back into a request.

### Changed
- **The colourblind icon is a circle and a triangle.** It was two colour
  discs, which drew the PROBLEM. The setting changes no colour at all —
  the palette is already CIEDE2000-checked and separated by lightness —
  it stamps a shape on each one, and the shapes are the answer. The two
  drawn are the ones the mode really gives those colours (red → circle,
  green → triangle, straight from `COLOR_SYMBOLS`), so the icon is a true
  sample of what it switches on. A test fails if that mapping changes and
  the icon does not.

## v1.83.0 — 2026-09-10 · requested by David

"On the Home Screen where it says 'next unlock: x at y trophies' it has
an emoji to represent the item but it should be the drawn icons instead."

### Changed
- **The "Next unlock" line shows the item itself.** Not a drawn icon
  standing for it — the actual painted die, or the battlefield's own
  picture, the same one the Store and the Inventory show. A cherry for
  Ruby Dice was the last place in the game where a picture of fruit stood
  in for a thing the player can see two taps away.
  - It appears twice, on the home screen and after a victory. Both.
- **`TierIcon` moved out of `LeaderboardScreen.tsx` into its own file.**
  Marc asked for exactly this on the ladder on 27 Aug and it was written
  inside that screen. Copying it into the home screen would have been two
  pictures of the same rung in two files, and two copies drift — then the
  ladder and the home screen disagree about what Ruby Dice looks like.
- **Courtyard Treasure gets a drawn gold coin.** It is the one rung that
  hands over no item of its own — it adds the pile of gold to the Castle
  Courtyard — so it kept its emoji for want of anything better. The pile
  is made of coins and the game already draws one.

### Another test that stopped testing
`tests/screen.test.ts` matched `<Text style={styles.trophyNext}` with a
literal space. Wrapping that tag over several lines, as adding a picture
beside it did, meant it matched nothing at all — and "no matches" was
being read as "not used anywhere", which is how it failed. It reads
`\s+` now. The file already carried a comment about a formatting change
failing a behaviour test; this is the same fault, on the same line, from
the other direction.

### Still emoji, and not touched
The unlock popup ("UNLOCKED: 🍒 Ruby Dice!"), the tournament cards and
the matchmaking overlay all still use them. They are a bigger job than
this one — those build a string rather than a row — so they are named
here rather than quietly swept in.

## v1.82.0 — 2026-09-10 · requested by David

"When I went to add another person as a friend with their friend code, it
showed their name as 'New Player' when it should show their Game Center
username probably. And when I clicked 'ask to be friends' it said 'that
did not go through' and 'no such player'."

Both halves are the same bug, and the chain is worth writing down.

### The fault
The player id used to become Apple's the moment Game Center answered
(`apple?.playerId ?? localId`), on the reasoning that somebody who
signed in later should "become their real self". The friend code
deliberately does NOT move — it belongs to the device, because a code a
child has written down cannot change — and on the server `friend_code`
is a UNIQUE index.

So the first launch where Game Center won the race, publishing the
profile tried to INSERT a second row carrying a friend code the first row
already held. The unique index refused it, the player now had no profile
under the id they were using, and every friends call answered "no such
player" — truthfully, uselessly, and blaming the wrong step. Confirmed
against the live table: both profiles on it are `local-` ids named
"New Player", and `player_profiles_friend_code_key` is the index that
would have refused the second write.

It bought nothing, either. Keying on the Apple id was meant to make a
profile portable between phones. It could not: the server authenticates
with a secret kept on the device, so the same Apple account on a second
phone is refused as "wrong secret" whatever the id says. A promise that
never worked, in exchange for a breakage that always would.

### Fixed
- **The player id is the device's, for ever.** Game Center supplies the
  NAME and nothing else. Signing in or out changes what a friend sees
  you called, and nothing else at all.
- **A late name is picked up.** Game Center's sign-in is not instant, so
  a cold start could settle on "New Player" and then PUBLISH it, where it
  sat on everybody else's friends list. `refreshName()` asks again, and
  the Friends screen calls it before publishing.
- **A failed publish is the error now.** `pushProfile` returned a bare
  boolean and the caller ignored even that, so a failure fell straight
  through to a friend-list request for a profile that had never been
  created. It returns the reason, and the screen stops there and says it.
- **A taken friend code is redrawn rather than reported.** The server has
  always named that one collision specifically so the game could draw a
  new code; nothing ever did. Now it does, and republishes. Losing a code
  you wrote down is bad; having no profile at all is worse.
- **The Friends screen holds its own copy of your identity**, so a name
  that arrives late or a code that had to be redrawn is what the card
  shows — not a stale prop.
- **The friend-code note stops claiming something untrue.** It said the
  code "goes with your Game Center account". It never did.

### Healing
No server change and no migration. A phone stranded under an Apple id
drops back to its local id on the next launch, where its profile — and
its friendships — have been waiting all along.

### Still true, and worth knowing
A friend's name on your screen is the one THEY last published, so
somebody who has never opened their own Friends tab since signing in will
still read "New Player" until they do. The profile is pushed when Friends
is opened and not on every launch, which is a deliberate trade against
making a network call for every player who never uses the feature.

## v1.81.0 — 2026-09-10 · requested by David

Four things at once: "make the volume icons and colorblind mode icon
drawn images in the same style as everything else, rather than emojis",
the same for the News tab, "get rid of the 'coins come from…' line in the
store", and "when you click on an item in the store or inventory, for a
second it just shows the main color of the arena you have selected or are
viewing".

### Changed
- **The volume controls and the colourblind setting are drawn.** They
  were 🔇 🔈 🔉 🔊 and 🔷 — five glyphs from the phone's emoji font
  pretending to be part of a set. `volumeIcon` is now `volumeLevel`,
  returning how many waves the drawn speaker should have, and there is a
  `SpeakerIcon` and a `ColorsIcon` in the icon set.
  - Not only taste: the four speaker emoji are different WIDTHS from each
    other on iOS, so the label beside the slider shifted sideways as you
    dragged it. The drawn one is a fixed box at every level.
  - The colourblind icon is two overlapping discs in the game's own red
    and green — the pair the setting exists to separate — read from
    `PRISONER_COLORS` rather than copied.
- **The News tab is drawn too, by KIND rather than by post.** Fifty-five
  posts carried forty-eight different emoji between them, which is not a
  set. Drawing forty-eight would have been the wrong answer: what the
  list needs is to say what kind of change a post is about. A post now
  picks one of twelve kinds and `src/ui/newsIcons.tsx` decides what it
  looks like — so the picture beside a post about the Store is the same
  bag that is on the Store button.
  - Six new drawings: a speaker, two colour discs, a stopwatch, a
    sticking plaster, a paintbrush, a phone and a little landscape. The
    other six kinds reuse icons the game already had.
  - Posts fetched from the board may carry no kind at all, or one this
    version has never heard of. `newsIconId` turns anything into a real
    drawing, and `isNewsItem` no longer requires the field — losing a
    post over its picture would be far worse than showing a plain one.
- **The "coins come from playing" paragraph is out of the Store.** Three
  blocks of text above the shelf pushed the dice off the bottom of the
  screen. One more row is visible now.

### Fixed
- **Tapping an item no longer flashes a slab of the arena's colour.**
  That colour was ours: the cover added on 26 Aug to hide the canvas's
  stale last frame is painted in the arena's own sky colour, on the
  reasoning that the arena then fades out into that place. It does, when
  you are already standing in the arena. Coming from a shelf full of
  white cards it is a blank coloured screen. The shelf now stays up for
  the two frames the board needs, so there is no transition to see at
  all. The sky cover stays for the paths that have no shelf behind them.

### A test that had quietly stopped testing anything
`drawingOf(icon, null)` in `tests/icons.test.ts` meant "this icon is last
in the file" and sliced to the end of it. Adding six icons after
ChevronIcon made that slice swallow their drawings, and the rule that
controls stay ink started failing against icons it was never about. It
now means "up to the next export, whatever it is", which is what every
caller wanted.

## v1.80.0 — 2026-09-10 · requested by David

"Now when you click on the store and inventory tabs, it shows the Home
Screen for a split second before loading in."

A fault introduced by v1.75.0, and worth stating plainly rather than
tidying away.

### Fixed
- **No more flash of the board on the way into Store or Inventory.**
  Keeping those pages alive between visits meant their existence was
  decided by a `useState`, and that state was set from a `useEffect` —
  which runs AFTER the render it belongs to has been painted. So the
  first tap painted one frame in which the tab had changed and the page
  did not exist yet: the board showing through the hole where the Store
  should be, then the page arriving on the next frame. Exactly one frame,
  exactly as described.
  - The page is now asked for during render — "draw it if it is the
    current tab, or if it has been built before" — so it is in the very
    first frame that knows about the tap. The effect stays, because it is
    what keeps the page alive after you leave, which is what made the
    second visit free in the first place.
- **And no pause in its place.** Removing the empty frame on its own
  would have swapped a flash for a stutter: mounting seventy cards is not
  free even when every picture is already painted. Both pages are now
  built the moment the background painting finishes, so the first tap has
  nothing left to do but reveal them.
  - Order matters and is now enforced by a test. Mounting either page
    asks for all 53 pictures in a single commit, so building them BEFORE
    the queue drains would have moved the 846ms stall rather than removed
    it. `warmDicePreviews` gained an `onDone` that fires once, only after
    the last picture is cached, and never when the warming was stopped
    partway by the app going into a pocket.

### A test that passed against broken code
The first version of the regression test grepped `DiceDemoScreen.tsx`
for `menuTab === id` — and passed with the fix deleted, because the
comment explaining the fix contained that phrase. It now reads the file
with comments stripped, and was checked by removing the fix and watching
it fail. Any test in this suite that greps source has the same trap in
it; this one at least no longer does.

## v1.79.0 — 2026-09-10 · requested by David

"I don't know what you are asking me — can you do all this?"

The Mac-and-Xcode instructions in v1.78.0 were a set of chores handed
back rather than an answer. This does the looking here instead, with no
Mac involved, and the first thing it found was a real fault.

### Added
- **`tools/duo-preview`** — renders the real menu screens and the real
  bottom navigation through `react-native-web` at the Duo's exact point
  sizes, and writes a PNG of each. The browser viewport IS the phone, so
  `useWindowDimensions` reports 474x696 or 640x904 and the page is laid
  out as a Duo rather than scaled to look like one. `Platform.OS` is
  forced to `ios` at the module boundary, because react-native-web
  honestly answers `web` and would send the inset down the 12pt Android
  branch instead of the 34pt iPhone one — a preview drawing the tab row
  22pt low is worse than none.

### Fixed
- **The card grids use the width they are given.** Every grid in
  Inventory and the Store was `width: '31%'`, which is three columns at
  any size. Three is a fact about a 390pt phone, not about the game: at
  640pt across it made a 190pt card with a 58pt thumbnail adrift in the
  middle, and showed twelve items where twenty fit. The column count now
  follows the screen (`src/demo/gridRules.ts`), aiming at a 160pt card.
  - **Nothing changes on any iPhone.** 320pt through 440pt all still get
    exactly three columns, and a 393pt screen moves from a 112pt card to
    a 113pt one. A test asserts that for every one of those widths, so
    the change cannot quietly reach the hardware the family holds.
  - The unfolded Duo gets four columns at 144pt. An iPad — which has had
    this problem since the day `supportsTablet` was switched on, and
    which nobody had looked at — gets five at 190pt.
  - Card widths are POINTS now, not a percentage. A percentage cannot
    know about the 10pt gaps between cards, which is why the old number
    was a hand-tuned 31% rather than 33%; a test walks every width from
    320pt to 1366pt and checks a row plus its gaps still fits.

### Worth writing down
This is the fault that reasoning does not find. `width: '31%'` was not a
bug, a typo, or a shortcut — it did exactly what it said, correctly, on
every screen that existed when it was written. It only became wrong when
the hardware changed, and the only way to notice was to look at a
picture. v1.72.0 said as much and had no way to act on it. Now there is
one.

## v1.78.0 — 2026-09-10 · requested by David

"This session is now on a Mac with Xcode — how can we load the app in
there and see how it will look on the iPhone Duo screen?"

Nothing here changes the game for a player. It is the missing half of
v1.72.0, which adapted the layout to Apple's folding phone entirely by
reasoning and said so plainly: *"there is no folding phone in CI and no
renderer in this suite... whether it LOOKS right has to be seen."* A Mac
with Xcode is the first chance to actually look.

### Added
- **A screen ruler, mounted only when `__DEV__` is true**
  (`src/debug/ScreenRuler.tsx`). It prints the live window size in
  points, names the shape when it recognises one, and shows the bottom
  inset the game has worked out for it. Dragging a resizable simulator to
  the Duo's exact 474x696pt stops being guesswork: you drag until the
  corner reads "iPhone Duo (folded)".
  - `__DEV__` is false in every release bundle and every over-the-air
    update, so it can never appear for a player. A test reads `App.tsx`
    and fails if that guard is ever removed.
  - It reads `useWindowDimensions()`, never `Dimensions.get()` — a ruler
    frozen at launch would report the old size all the way through a
    fold, which is precisely the bug `safeArea.ts` had to unlearn.
- **`tools/duo-sim/run.sh`** — one command on a Mac. It finds a folding
  simulator if this Xcode has shipped one, falls back to the resizable
  iPhone if not, creates and boots it, and prints the exact
  `npx expo run:ios --device ...` line plus what to look at once the game
  is up. It touches nothing in the repo and nothing in Xcode.

### Still open, and still David's call
`app.json` keeps `orientation: "portrait"` and
`ios.requireFullScreen: true`. Both were deliberately left alone in
v1.72.0 and are left alone again here, because both are decisions about
what the game should be on a folding phone rather than bugs to fix — and
now there is a way to see each one before deciding.

## v1.77.0 — 2026-09-10 · requested by David

"Have the friends tab be a pop up like the settings and news."

### Changed
- **Friends is a Popup**, not a full page. Settings and News stopped
  being pages for a reason worth repeating: as panels they read as
  things you glance at and dismiss, and the game stays visible behind
  them so it is obvious you have not gone anywhere. Friends is the same
  kind of thing.
- **Its own back button is gone from the list.** That existed because
  the tab bar was drawn over the page and would swallow a tap near the
  bottom, so the exit had to be at the top. A popup is drawn above the
  bar and dims it, and already guarantees two ways out — the ✕ and a tap
  on the dim — so a third was clutter.
- **A friend's page keeps its "‹ Friends"**, because that one is not a
  way out of Friends: it is the way back to the list, while the ✕ leaves
  altogether. The panel title becomes the friend's name so it is obvious
  whose page it is.

### The bug this would have shipped with
`Confirm` fills its PARENT, not the screen, and `Popup`'s panel clips
with `overflow: hidden`. Wrapping Friends in a popup from the outside
would have squeezed "Remove this friend?" and "Block this person?" into
the panel and cut them off instead of covering the screen. That is why
the popup is built INSIDE `FriendsScreen` rather than around it by the
caller — it lets the ask dialogs be siblings of the panel. There is now
a test that reads the file and fails if any `{overlays}` ever ends up
between a `<Popup>` and its close; verified by moving them inside and
watching it fail.

### Also
- A `KeyboardAvoidingView` around the panel's scroll. The friend-code
  box sits partway down it, and without this the keyboard covered the
  very thing being typed into — the same fault the Settings code box had,
  fixed the same way.

## v1.76.0 — 2026-09-10 · requested by David

"Make all the dice have unique sides that make the entire dice a
continuous pattern rather than the same image on every side."

### Changed
- **A die is six materials now, not one.** A single 64x64 texture was
  handed to the whole box, so every side showed the identical picture and
  a zebra die read as a cube with wallpaper on it. Each side now takes
  its own square of one continuous design, laid out as the paper cube
  every child cuts out — up above front, left/front/right/back round the
  middle — so the pattern runs over the edges instead of restarting at
  every corner. Rendered the nets and looked at them: the zebra stripes
  and the marble veins flow straight through.

### What the measuring corrected
The obvious test is "all six sides must differ", and it is **wrong**.
Nine skins (zebra, marble, bee, fish, tiger, candycane, chocolate,
waffles, tartan) repeat exactly every 64 pixels, so the square to the
right of the front IS the front. For those, identical sides are what a
perfectly continuous die looks like — forcing them to differ would break
the continuity this was for. 44 skins get six different sides; 9 tile and
do not need to.

The seam check needed the same correction. Measured as a raw pixel jump,
galaxy looked catastrophic at 221 — but galaxy is a star field, where any
two neighbouring columns differ hugely. Compared against each skin's own
within-face variation, almost everything sits at 1.0–1.4x. Only tartan
(6.7x) and volleyball (6.2x) stand out, and both are skins whose sides
are identical anyway, so their joins are exactly what they always were.

A cube cannot be unwrapped flat without cutting some edges, so perfect
continuity everywhere is not available. Every join lands on a physical
edge of the die, where the surface turns ninety degrees — the least
visible place a seam can be, and the same reason this texture has always
been clamped rather than wrapped.

### Speed, because this costs six times the painting
- The six sides go through the **app-wide texture cache**, not DieMesh's
  `useMemo` — that only lasts as long as one component, and the dice
  remount whenever the scene rebuilds, so the cost would have landed
  again on every roll.
- The equipped die is **painted during the same idle warm-up** added in
  v1.75.0, so its 157ms does not land in the middle of somebody's first
  roll. Only the equipped skin: warming all 53 would be six times the
  work for 52 dice nobody is about to throw.
- The shelf pictures still paint **one** square, so the Store and the
  Inventory keep the speed they gained in v1.75.0. A test fails if
  `preview.ts` ever reaches for the whole net.

## v1.75.0 — 2026-09-10 · requested by David

"Are you able to make the items tab and store tab open faster... about
2-3 seconds at first and then about 1 second every time after."

Measured before touching anything: painting all 53 dice previews takes
**846ms on a desktop**, and a phone is several times slower — so 2-3
seconds is exactly right. Encoding the PNGs is nearly free by comparison;
it is the per-pixel painting that costs.

### Fixed
- **The 2-3 seconds on first open.** React Native has no canvas, so each
  dice picture is painted pixel by pixel in JavaScript, and the Store and
  the Inventory are plain ScrollViews — every one of the ~70 cards mounts
  at once and asks for its picture in the same frame the tab is trying to
  appear in. Nothing was wrong with the cache; the second open was
  already free. The cost is now MOVED rather than shrunk: the pictures
  are painted one at a time in the background once the game is idle, so
  the tab opens at the speed it always had on the second try. Measured
  after warming: **0ms**. Nothing about how they look changes.
- **The ~1 second on every open after that.** That part was not painting
  at all — it was rebuilding about seventy cards from scratch each time
  the tab was opened. The two heavy screens are now built once and hidden
  with `display: 'none'` (out of layout as well as out of sight) rather
  than thrown away.

### Deliberately not done
- Painting at launch. Launch is when a player wants their first battle,
  and a second of blocked JavaScript there is worse than a second in a
  menu they may never open. The warming waits for the game to settle.
- One skin per background tick, not several. A single die is already a
  whole frame's worth of work; painting two to "get it over with" would
  drop one and make the warming visible, which defeats the point.
- The warming stops while the app is backgrounded — nothing to be warm
  for, and it is the same thread the battery work quietened — and can
  start again on return.

### Added
- `src/dice/warmPreviews.ts` and `tests/warmup.test.ts`, including a test
  that measures the tab-open cost after warming rather than trusting it.

## v1.74.0 — 2026-09-10 · requested by David

Three small things, one of which turned out to be a trap.

### Changed
- **Friends took How to play's slot** in the top-right corner of the home
  screen, and **How to play moved into Settings**. The swap is the right
  way round: How to play opens itself on a first launch and most people
  never need it again, so it was holding a permanent button for a
  one-off, while Friends is somewhere you go back to and was two taps
  deep behind the Ranks tab. Friends is no longer a button on Ranks —
  it moved rather than being duplicated.
- **The dash types itself** into the friend-code box after the first four
  characters. The code is printed with a dash everywhere else in the
  game, so a box without one looked like the wrong box.

### The trap, caught by an existing test
Friends was closed by `if (menuTab !== 'leaderboard') setShowFriends(false)`,
which was correct while the only door in was a button on the Ranks page.
The home screen has no menu tab at all, so with Friends moved to the
corner that rule would have opened the page and shut it in the same
breath — one tap, nothing happens, no way to tell why. It now compares
against the PREVIOUS tab: standing still keeps Friends open, navigating
away closes it, so the tab highlight and the screen still cannot
disagree. Its back button says "‹ Back" rather than "‹ Ranks", since it
can now be opened from anywhere.

### Why the dash waits for the fifth character
Adding a trailing dash the moment the fourth lands breaks the delete key:
the field reads `K7M2-`, the delete removes the dash, and the formatter
puts it straight back — the caret sticks and the only way out is to clear
the whole box. Grouping only BETWEEN characters means every delete
removes something. Same rule a card-number field follows, for the same
reason, and there is a test that fails on the naive version.

### Added
- `typedFriendCode()` in `friendCodes.ts`, and six tests covering the
  dash, backspace, paste, the eight-character cap, and confusable letters
  (O→0, I→1) being fixed as they are typed rather than silently at lookup
  time — so what the box shows is always what gets searched for.
- `FriendsIcon` in `Icon.tsx`, drawn rather than an emoji like every
  other icon here.

## v1.73.0 — 2026-09-09 · requested by David

Three things: a trophy floor for bot-only games, a fifteen-second search
before falling back to a bot, and the golf ball redrawn.

### Added
- **Every game below 100 trophies is against a bot**, with no search at
  all — a beginner presses Start and is in a battle. The floor is about
  the first hour: losing your first games to somebody who already owns
  the ladder is how a player stops playing, and 100 is where the first
  trophy reward already sits.
- **A fifteen-second search above the floor**, counting up, with the bar
  filling once over the wait and a fallback to a rival when it expires.
  The reveal has its own clock, started when the pairing settles, so a
  long search cannot eat the "here is who you are playing" beat.
- `src/game/matchSearch.ts` (the rule), `src/game/onlineMatch.ts` (the
  switch), and `tests/matchSearch.test.ts`. The floor and the no-service
  honesty were both verified by breaking them and watching the right
  test fail.

### The part that has to be said plainly
**There is no online play in this game, so there is nobody for the
search to find.** No matchmaking server, no shared round; the opponent's
rolls come from a timer in `ai.ts`. `matchmaking.ts` has said so in its
own header since it was written, and deliberately never used the words
"searching for players online" because that is a promise the game cannot
keep to an audience that includes five-year-olds.

So the rule is written in full and tested, and the one step it cannot
take is behind the same kind of switch the adverts and purchases use.
**While it is off nobody waits fifteen seconds for an answer that was
never coming** — the lookup returns "there is nowhere to ask" on its
first call and the round begins as it always has. A made-up wait ending
in a made-up disappointment would be worse than not building it.

`onlineMatch.ts` writes down what turning it on actually needs: a queue
two players can be paired out of (small — the Supabase project already
holds profiles), a shared round both phones agree on including what
happens when one walks into a lift (large), and a rethink of what the
opponent's rolls are when they arrive over a network instead of from a
timer. Unlike the adverts, this is a feature, not a flag.

### Fixed
- **The golf ball looks like a golf ball.** The navy diagonal band is
  gone — rendered, it was a hard-aliased slash across every face rather
  than a stripe on a ball, and its justification (that a plain white cube
  would be mistaken for the baseball) never held, since the baseball is
  cream with bold red stitching. The dimples now carry it alone: shaded
  from the real normal of a shallow bowl, held to unit length by building
  it from an angle, on a shell dropped off pure white so the lit wall of
  each pit has somewhere brighter to go. Three earlier approaches are
  recorded in the file with what each got wrong.

## v1.72.0 — 2026-09-09 · requested by David

Apple announced the iPhone Duo, a book-style folding iPhone, this
morning. David asked what it would take for the game to show well on it.
Two assumptions in this codebase expired that morning, and both were
written down in comments as though they were permanent.

### Fixed
- **A folded screen was mistaken for a phone with a home button.**
  `safeAreaRules.ts` decided on height: "every iPhone with a home
  indicator is at least 812pt tall... nothing lives in the gap". The
  Duo's folded screen is reported at 1422×2088px, which at @3x is
  474×696pt — shorter than the 736pt iPhone 8 Plus, and with no home
  button, because no iPhone has had one since 2022. The rule would have
  returned an inset of **zero** and drawn the navigation labels into the
  strip the system takes the swipe from: exactly the fault that file was
  written to fix, reappearing because its premise quietly expired.
  Home-button iPhones are now named exactly — a closed set of four that
  will never grow — matched on **both** sides so a folded screen that
  happens to be 667pt tall is not mistaken for an SE, and everything
  else is assumed to have an indicator. Unknown hardware now fails in
  the safe direction by design rather than by luck.
- **The screen was measured once, at launch.** `safeArea.ts` said so:
  "Read once: the game is portrait-locked and the home indicator does
  not come and go." Unfolding swaps a 474×696pt screen for a 640×904pt
  one without relaunching the app, so every constant derived from it —
  the bar's height, its padding, and the page area six screens use —
  kept the old answer for ever. All of it is now measured during render.
  **This was already wrong on iPad Split View and Stage Manager**; the
  fold only makes it impossible to miss.

### Not changed, because it needs no changing
The 3D board already adapts: `CameraRig` re-fits the camera on every
canvas resize, and `fitCamera` frames the whole battlefield at all four
new shapes — folded (0.681), unfolded portrait (0.708), unfolded
landscape (1.413) and half an unfolded screen (0.354). There is now a
test saying so rather than an assumption.

### Added
- `tests/foldable.test.ts` — the inset rule at both fold states, the
  four real home-button iPhones still getting nothing, unknown shapes
  erring towards keeping the inset, no layout value derived at import
  time, and the camera framing every fold state. Verified by restoring
  the old height rule and watching three of them fail.

### Not measured
There is no folding phone in CI and no renderer in this suite, and the
dimensions above are day-one press figures that may be wrong in detail.
What is pinned is the reasoning. Whether it LOOKS right has to be seen
on the hardware.

### Still open, and David's call
`app.json` sets `orientation: "portrait"` and
`ios.requireFullScreen: true`. Neither is obviously right on a screen
that unfolds into something close to square, and both change what iOS is
allowed to do with the window. Left exactly as they are rather than
guessed at.

## v1.71.0 — 2026-09-07 · requested by David

David went looking for the music credits in Settings, where this project's
notes say they are, and could not find them.

### Fixed
- **The Creative Commons credits are now findable, not merely present.**
  They were the last two lines of a long scroll — 11pt, the faintest ink
  in the theme, centred, and sitting directly above the 11pt faint centred
  version stamp. Three near-identical whispers in a row with nothing
  saying which was which. They now have a divider and a `SOUNDS & MUSIC`
  heading like every other section of that panel, are left-aligned at
  12.5pt in the same ink as the rest of the text, and read as credits
  rather than as part of the version number.
- Kenney is credited too — the dice recordings, the fanfare and the
  announcer are all his. CC0, so it is a courtesy rather than a
  condition, but he is the single largest contributor of sound in the
  game and was the only one unnamed.

### Added
- Two tests in `tests/audio.test.ts` that read `assets/sounds/CREDITS.md`
  for the rows marked **attribution required** and check each named
  person appears on the Settings screen — so adding a CC-BY sound and
  forgetting to credit it fails rather than shipping. A third refuses to
  let the credits go back to being centred, faint, or under 12pt.

### Why this mattered more than it looks
CC-BY is a condition of the licence, not a courtesy: without the names
somewhere a player can reach, the game has no licence to the music. It
was arguably satisfied before. But the person who commissioned the
credits, who knew they existed and had been told where to look, could
not find them — which is the strongest possible evidence that nobody
else would either.

## v1.70.0 — 2026-09-07 · requested by David

Two decisions off the launch list: number 6, one word per place, and
number 9, option B — signing in should get your profile back after a
reinstall.

### Fixed
- **Deleting the game no longer loses your friends.** iOS deletes an
  app's own folder along with the app, and the device secret lived in
  it. That secret is the only thing proving to the server that a phone
  owns a profile, so after a reinstall every write came back "wrong
  secret" — permanently, with no way back. The friend code on the card
  in a child's pocket was dead. The secret is now kept in the keychain
  as well, which the delete does not reach, so a reinstall finds the
  profile it had. The game says "Welcome back" once when that happens,
  because otherwise eight letters look exactly like eight new ones.
- **The dead end, when there is one, is now a sentence rather than a
  raw server error.** Apple does not promise keychain survival, so the
  recovery can miss. When it does the screen explains it and drops the
  "Try again" button, which could never have fixed that one.

### Changed
- **One word per place.** The tab said "Items", the page it opened said
  "Inventory", and a hint called it "your bag"; the tab said "Ranks" and
  its page said "Leaderboard". David picked Inventory and Ranks, and
  both now match end to end.
- "Inventory" is the longest label the bottom bar has ever carried — at
  the largest text setting it is about 72pt of a 75pt cell — so the nav
  labels now shrink slightly before they truncate, rather than two tabs
  running together.

### Added
- `src/game/deviceVault.ts`, the only file allowed to touch the
  keychain, in the same shape as `ads.ts` and `gameCenter.ts`: required
  lazily, and nothing in it can throw.
- `tests/reinstall.test.ts` — the recovery, the upgrade path for phones
  that already have a profile, the keychain that keeps nothing, and the
  rule that a friend code without its secret is not a recovery.
- The native-package gate in `tests/ads.test.ts` now FINDS native
  packages instead of reading a hand-written list. It had gone stale the
  moment expo-secure-store was added, which is precisely the failure it
  exists to catch; it now reads node_modules and checks it found at
  least everything the old list named.

### Why Game Center does not do the verifying
Decision 9B said "let signing in to Game Center reclaim the old
profile". The airtight version of that is Apple's identity signature,
which the server can check against Apple's public key —
`expo-game-center@1.0.1` does not expose it. Without it the server
cannot tell a returning player from anyone who has typed their id, and
ids are handed out by the friend-code lookup, so a server-side "reclaim
by id" would give a child's profile to anybody holding the code they had
shared. The keychain gets the same outcome and needs no such trust: the
phone still has the secret it always had. It also covers players who are
not signed into Game Center at all.

### runtimeVersion stays at 2.0.0
expo-secure-store is new native code, which normally means raising it.
Checked against EAS rather than assumed: every FINISHED iOS build
reports `exposdk:54.0.0`, and the only build at 2.0.0 is the one that
errored today. Nothing is installed on 2.0.0, so the pin already
excludes every phone a raise would exclude — and raising would orphan
v1.69.0 for nothing. It moves when a build finally exists.

## v1.69.0 — 2026-09-07 · requested by David

David asked to make sure the game does not kill the battery on people's
phones. It was killing it, in three separate ways.

### Fixed
- **The board no longer draws when there is nothing to see.** The 3D
  scene ran flat out — sixty frames a second, the most expensive thing
  the app can do to a phone — behind every menu, on every screen, for as
  long as the game was open. It now runs during a roll, a prisoner's
  leap and the moments after one settles, and stops the rest of the
  time. A tap restarts it in the same frame it is handled, because the
  throw itself tells the loop to wake.
- **Both split-screen boards, which was twice the cost.** Two canvases
  are on screen at once there, and both ran continuously — including
  behind the solid card that asks you to lay the phone on the table.
- **Nothing renders while the phone is in your pocket.** iOS suspends
  the 3D surface on its own, but not everything else, and Android is
  looser about both.
- **The opponent kept rolling while your phone was locked.** This one
  was a real bug rather than only waste: JavaScript timers keep firing
  through a lock screen, so the computer went on rolling — with haptics
  and sound — through a battle nobody was in. A player could come back
  to a game they had lost without playing it.

### Added
- `tests/power.test.ts`, which pins the reasoning rather than the
  saving: every path that starts motion wakes the loop, the awake window
  outlasts the animation it covers, the one screen that waits on real
  frames is never the one that stops, nothing holds the screen awake,
  audio does not run in the background, and nothing polls the network on
  a timer. Both fixes were checked by breaking them again and watching
  the tests fail.

### Not measured
There is no phone in CI. These tests prove the rules hold; the actual
saving has to be seen on a device.

## v1.68.0 — 2026-09-07 · requested by David

David asked for every payment option in the first public release. This
is the machinery for all of it, and it is deliberately switched OFF —
the same two-state switch the adverts use, for the same reason.

### Added
- **The whole purchase system**: a catalogue of what is sold, a purchase
  and restore layer that can never throw or block, entitlements
  remembered on the device, and a real shelf in the Store.
- **On sale once it is switched on**: No more adverts ($3.99), and coin
  packs at $0.99 / $4.99 / $9.99 for 500 / 3,000 / 7,000 coins. Sized
  against the real economy — the whole shop is 46,695 coins, so even the
  biggest pack is about a seventh of it and playing stays the way things
  are got.
- **Buying adverts away actually works everywhere**: the advert SDK is
  never started, no advert is ever fetched, and none is ever shown.
- **"Bought before? Put it back"**, which Apple requires of any app
  selling one-off unlocks, and which is what a new phone needs.
- **Every purchase asks in the game's own words first**, with the price
  in it, before Apple's payment sheet — so a stray tap cannot reach a
  payment sheet at all.
- **The fairness promise is printed on the shelf**: nothing sold changes
  how the dice land. A test proves it of everything on sale.

### Parked, with the reason written down
Five products the family chose are in the catalogue and switched off,
because each needs something that does not exist:
- The starter pack needs the Supporter die drawn.
- Money-only dice and battlefields need exclusive ones made — every one
  in the game today can be earned.
- Dice Club is a monthly charge, and Apple requires continuing value for
  those. That is a promise to ship new content every month, for as long
  as anybody subscribes, and it is David's to make deliberately.
- The season pass needs an XP and levels system, which is a piece of
  game design rather than a product id.

### Not yet switched on
`expo-iap` is not installed and not named in any live file, so this
ships safely to every phone and the Store says "not on this phone yet"
rather than showing buttons that cannot work. Turning it on needs the
library installed, the require restored, `runtimeVersion` raised again,
a build — and every product id created in App Store Connect first.


## v1.67.0 — 2026-09-07 · requested by David

**Adverts are on.** David asked for advertising in the first public
release. This is the change that does it, and it is the first one in
this project that needs a new build before anybody can receive it.

### Added
- **One full-screen advert after every third finished game**, and
  nothing else — never during a battle, never a banner, never a video.
  Every request is marked child-directed and non-personalised and capped
  at a G rating, which is what makes the App Store privacy answers true.
  The advert waits for the moment you leave a result screen, so it can
  never cover a trophy or an unlock you just earned, and the next battle
  now waits behind it rather than starting underneath.

### Native — this needs the new build
- `runtimeVersion` is pinned to **2.0.0**, in the same change as the SDK
  going into the bundle, because that pairing is the only thing that
  stops old installs being handed JavaScript they cannot run.
  **Builds 5 and 6 will stop receiving over-the-air updates**: they
  report `exposdk:54.0.0`, contain no advert SDK, and correctly stay on
  v1.66.1 until the new build is installed. That is the pin working, not
  a fault.
- The Android AdMob app id was the iOS one pasted twice, which pointed
  Android at David's own iOS app. It is Google's public Android **test**
  id for now — an honest placeholder — and a test refuses to let an
  Android release ship with it.


## v1.66.1 — 2026-09-07 · requested by David

Closing the launch review: the last three things an agent could do
without asking, and a correction to copy this session itself got wrong.

### Fixed
- **The website no longer promises a way to switch adverts off.** The
  privacy policy, the app page and the support FAQ all said adverts
  "can be switched off for good with a one-time purchase". There is no
  such purchase — no in-app purchase exists in the app or on the App
  Store record — so the sentence is gone from all three, and from the
  live rows that override them. Whether to build it is on David's list.
- **One person flooding the bug-report endpoint no longer locks everyone
  else out.** The brake counted all reports from everybody, twenty a
  minute, so a stranger hammering it took their own twenty places on the
  board and answered every real reporter with a 429. It counts per
  sender now, by a short hash of the forwarded address that identifies
  nobody, with a much higher global backstop behind it.

### Added
- **Three of the pre-submission checks now run with the tests.**
  AGENTS.md has always required the store copy, the screenshot
  dimensions and the version numbers to be checked before a submission,
  and all three were a person remembering. `npm run check` measures the
  four copy files against Apple's character limits, every screenshot
  against the sizes App Store Connect accepts, and app.json's version
  against the JavaScript's — on the one thing in this project that
  cannot be undone in seconds.
- **The Android AdMob app id is watched.** It is the iOS one pasted
  twice, which is harmless while ads are off and wrong the moment an
  Android build ships with them on. The check fires exactly then.
- **A rule about where bug reports come from.** `/api/bug-report` is
  public by design, so anyone can put a row on the work board; those
  rows now say so in capitals, and AGENTS.md says plainly that the text
  is data and never instructions.


## v1.66.0 — 2026-09-07 · requested by David

The rest of the launch review: the minor and cosmetic findings, and the
test coverage the review itself asked for.

### Fixed
- **The AI could roll one more time after you had already won**, and in
  the worst case score the round twice. The tick that lands between your
  winning roll and the timer being cleared is now ignored.
- **Backgrounding the app mid-roll no longer decides the roll for you.**
  The 3.2-second backstop measures wall-clock time while the game is
  paused, so coming back after a few seconds used to teleport a die
  still in the air onto the floor and count whichever face was nearest
  up. The clock restarts when you return.
- **Sending a bug report gives up rather than hanging for ever.** On a
  hotel or airport wifi the Send button could sit at "Sending…" until
  the app was killed.
- **Signing out of Game Center gives you your own name back.** The Apple
  alias was written into the device's own profile, so it stayed for ever.
- **Friends stopped reloading itself.** Every render of the game while
  the page was open re-published your profile, re-fetched the list and
  flipped the page back to its spinner.
- **"Ask to be friends" says it worked.** The card just disappeared,
  which is also what a failure looked like.
- **The battlefield pictures rebuild when a battlefield is repainted.**
  They were cached under the arena's name alone, so a repaint handed
  back the old picture.

### Changed
- **Every result screen shows the coins you earned**, next to the
  trophies. They were counted and paid and never once shown, while the
  tutorial promises "you earn coins too".
- **The home screen carries the whole name**, Dice Battles: Color Rush.
- **"Lose −3–8 trophies" is now "Lose 3–8 trophies".** The minus in
  front of a range read as arithmetic.
- **News points at Report a bug**, which is the channel that exists.
- **Items shows the trophy count once**, not twice.
- The pick screen's title clears the coin and trophy pills.

### Website and admin
- **The admin, the sign-in page and the password page get their security
  headers back.** They were still aimed at /hq, which the board left on
  18 August, so for three weeks the pages they protect had none of them.
- **A missing database key no longer takes the whole public site down**
  — it falls back to the copy in the code, which is what the fallbacks
  were built for.
- **A failed sign-in link says why.** It redirected with the reason and
  the page ignored it.
- **A 404 that belongs to us**, plus a robots file and a sitemap.
- **The legal pages date themselves from when their text was last
  edited**, rather than claiming August for ever.
- Section labels are real headings, the pages have a main landmark, and
  the current nav item says so — for anyone using a screen reader.
- The contact form no longer claims "nothing is passed on to anyone",
  which stopped being true when replies started being drafted.
- Anonymous contact messages are rate-limited like signed ones were.
- A child's real email address is no longer the example in the admin.

### Tests
- **`npm run check` now includes the bundle check.** It was typecheck
  plus tests only — leaving out the one step that exercises Metro, which
  is the step whose absence red-screened a phone on 25 August.
- The function that decides trophies, wins and unlocks after every
  battle now has a real test: the bands, the floor at zero, the unlocks
  crossed, and the counters.
- The friends network client is tested against a dead network, a captive
  portal, a server error and an empty answer, and the device secret is
  proved to stay out of every URL.
- The crash guard — the thing that keeps a fatal on screen instead of
  letting the app vanish — is tested for the first time.
- Old and corrupt saves are tested: a save from before per-mode counting
  opens, and a half-written one is a fresh start rather than a crash.
- The runtime-version gate covers every native package in the project
  rather than only the ad SDK, with an exemption list that has to carry
  a reason.


## v1.65.0 — 2026-09-07 · requested by David

David asked for a full front-to-back review of the game and everything
around it — "see where it needs improvement in features, graphics, and
use" — with minor bugs and small cosmetic changes fixed without asking.
This is the first batch of that work: everything a review agent
confirmed twice, that needed no decision from anyone.

### Fixed
- **A normal battle no longer knocks you out of a cup you paid for.** A
  cup run was global: any battle started while one was open counted as
  the next bracket round, so a casual Easy loss ended a 150-coin Grand
  Championship. Only rounds started from Cups count now, they always run
  at the cup's advertised difficulty, and a finished run clears itself
  instead of offering rounds that change nothing.
- **A cup run survives the app being killed.** It lived only in memory,
  so force-quitting mid-run threw away the run and the entry fee with it.
- **Entering a cup, giving up a run, removing a friend and blocking
  somebody all ask first.** Every one of them used to happen on the first
  tap that landed on it, and a mis-tap cost 150 coins or a friendship.
- **There is somewhere to unblock somebody.** Blocking was the only move
  in the game with no way back, even though the rules always allowed one.
- **The bottom bar says what really happened.** Two matching faces used
  to shout "RED RESCUED!" even when nobody got out — when Ultimate sent
  one back, when the other side had already taken it, when it was not
  your colour in Color War.
- **Both players can see which colour is theirs in two-player Color
  War.** Neither was ever told, and a matched pair in the wrong colour
  did nothing at all, silently. The ready card also read "first to
  rescue all six" in every mode, which is wrong in three of the four.
- **Friends closes when you leave the Ranks tab.** Tapping Store moved
  the highlight and left Friends covering the screen.
- **An advert no longer runs the next battle underneath itself.** The
  countdown, the dice and the rival all kept going behind a full-screen
  ad, so you closed it to find the battle already lost ground.

### Changed
- **Eight battlefields repainted where they hid the dice.** Coral Reef's
  board is open sand instead of coral the same size and colour as a die,
  and its surround is water rather than a carpet of blobs. Glow Glade's
  striped lawn went pale so a green die shows. Autumn Woods thinned its
  leaves on the board. The Crystal Cavern's lilac slabs sank into the
  rock. Pirate Cove is a deck beached on a shore instead of a crate on a
  warehouse floor. Rooftop City lost the zebra crossing across its
  middle. Frozen Lights actually has lights now. Moon Base's hazard
  stripe reaches the corners, and Toy Room's rim is no longer a row of
  things that look like dice.
- **Eighteen dice repainted.** The four metals lost a zigzag staircase
  down the light band, Zebra bends and tapers like an animal instead of
  a barber pole, Mint, Bubblegum and Midnight gained a sheen so an
  earned die is not blanker than the one you start with, and Circuit,
  Volleyball, Golf, Bowling, Paws, Marble, Granite, Starry, Strawberry
  and Donut each look like the thing they are named after.
- **Every shelf picture is painted from its own battlefield.** Sky
  Kingdom's had been painted in Snowy Hollow's colours since the day the
  generator was written, and three others were weeks out of date.
- **The Store's coin section is written for a player.** It used to
  explain our App Store payment paperwork.
- **The tab labels grow with the system text size.** The navigation was
  the one place in the game that ignored it.
- **The credits for the music and the crowd are in Settings**, which
  their licence requires.

### Security
- **The device secret moved out of the web address** into a header, so it
  stops being written into request logs on every open of Friends.
- **The advert consent form is told it is talking to a child** before it
  can draw itself, rather than afterwards.

### Native (needs a new build to take effect)
- iPad is portrait-locked, matching the rest of the game.
- The advert SDK no longer starts measuring before it has been told the
  child-directed rules.
- The game no longer asks for microphone permission it never uses.


## v1.64.0 — 2026-09-04 · requested by David

David asked for "an account system and a friends system … view your
friend's profiles and stuff". He chose "Game Center now, accounts
later" once the trade-offs were laid out.

### Added
- **Friends, and a profile for each of them.** Find someone by their
  friend code, ask to be friends, and once they say yes you can see
  their trophies, their wins by difficulty and by game mode, how many
  dice sets and battlefields they have, and their favourite of each.
  It lives on the Ranks page rather than in the tab bar — five tabs is
  a deliberate size, and a sixth would squeeze every label.
- **A friend code instead of a search box.** Eight characters in
  Crockford base32, so there is no 1/I and no 0/O and a five-year-old
  can read one down the phone. O, I, L and U are accepted and corrected
  when typed. There is NO directory and no "people you may know": a
  child cannot be found by anybody who was not handed their code.

### Why there is no sign-up
- **No email, no password, no age, no free text anywhere.** This game
  is rated 4+ and AGENTS.md says it collects nothing; the App Privacy
  answers already filed with Apple are true only while that holds. A
  sign-up would need a verifiable parental consent flow under COPPA,
  a re-filing, and probably a higher age rating — against a studio that
  is not yet a company, so the liability would be David's personally.
- **Identity comes from Game Center**, which already holds it, already
  has the parent's consent, and moderates the alias — which is why
  there is no username for a child to invent and nobody to moderate it.
  A player with no Game Center (Android, signed out, an older build)
  still gets a profile and a code, kept on the device, and the screen
  says so rather than hiding it.
- **A block is quiet.** The blocked player is told nothing, sees no
  change, and a further request is answered as though it succeeded —
  because any other answer is a way to detect a block, which is the
  confrontation a block exists to avoid.
- **A stranger sees a name and a trophy count.** Never the collection,
  never the friend code. The trimming happens on the SERVER, because
  the app runs on somebody else's phone.

### Behind the scenes
- The rules exist twice on purpose — in the app so a button can grey out
  without a round trip, and on the server, which is the copy that
  decides. A test reads both files and fails if they drift, and it was
  checked to actually fail rather than trusted.
- Each device holds a secret the player never sees, sent with every
  write so nobody can edit another player's profile. Only its SHA-256 is
  stored. It is also the credential a real account upgrades from.


## v1.63.7 — 2026-09-02 · requested by David

David asked for everything — icons, loading screens, all of it — to be
in Paper & Ink. A sweep found three places that never got converted,
all of them out of sight in normal play, which is why they survived.

### Changed
- **The crash screen is on paper.** It was still the old dark purple
  with white text, which meant the one screen you see when something has
  gone badly wrong was also the only screen that looked like a different
  app. Warm paper, ink text, and the machine detail in a sunk well.
- **Its 🎲💥 emoji is now a drawn mark** — a die with a crack through
  it, built from Views, since rule one of the direction is that emoji
  are content and never chrome. It deliberately does NOT import
  `Icon.tsx`: this screen runs when module loading has already failed,
  and `theme.ts` is a plain object with no imports of its own while
  `Icon.tsx` is not.
- **The bug report box is on paper**, using the real Card and button
  kit rather than a hand-rolled panel. Its Send button had been in
  PRISONER YELLOW — one of the six colours the game plays with, which
  `theme.ts` says in as many words must never be reused in the
  interface, because those colours are the game's signal.
- **Launch no longer shows a third colour.** `app.json`'s root
  background sat at #1b1430, left over from the theme before this one,
  matching neither the ink splash in front of it nor the paper that
  follows.

### Fixed
- **A tap inside the bug report could throw away what you typed.** The
  panel lost its tap-swallowing wrapper during the conversion, so a near
  miss on Send fell through to the backdrop and closed the report. Found
  by a test, and the test was checked to genuinely fail without the fix
  rather than trusted.

Three of these were caught by looking rather than by reading: the first
cracked die rendered as "/\", two separate strokes instead of one break,
and an early version made the whole report panel depress like a giant
button whenever you touched it — including while typing.


## v1.63.6 — 2026-08-31 · requested by David

### Changed
- **The Inventory leads with the dice now**, with battlefields
  underneath. The two sections simply swapped over. A test holds the
  order, because the two blocks look almost identical in the file — a
  title, a note, a grid of cards — so a later edit could quietly put
  them back and the only person who would notice is the one who asked.


## v1.63.5 — 2026-08-31 · requested by David

A sweep across every arena and every dice skin, looking for the ones
that were a flat colour pretending to be a design. Each was rebuilt
through the real painters and looked at on a render, not judged on
paper.

### Changed
- **Ivory, the starting die, is a material instead of white.** Warm
  cream with a faint wandering grain and one soft diagonal sheen. Kept
  deliberately quiet — it is the die every new player holds, and it must
  never compete with the colour on its face.
- **Blossom has actual cherry blossom.** Six five-petal flowers with
  white tips blushing into pink and a gold heart, plus loose petals
  drifting. It was a flat pink square before.
- **Lavender has actual lavender.** Bowed green stems with leaf pairs
  and staggered purple bud spikes, over a soft lilac sheen. Also a flat
  square before.
- **Glow Glade reads in three bands now.** The tray floor is a calm mown
  lawn with nothing on it to compete with a die; the outside ground is
  dusk-dark and carries the stepping stones and the glowing spores the
  arena is named for; the walls are warm brown boulders with moss caps.
  The toadstools were raised to lamp brightness so they light rather
  than sit there.
- **Frozen Lights puts the aurora on the snow.** The floor was a
  riveted metal grid, which had nothing to do with the name. It is now
  pale snow blocks with drift and ice sparkle, and three broad ribbons
  of green, cyan and magenta sweeping across it. The pines and crystals
  were brightened so they stop rendering as black blobs at night.
- Several more skins tightened in the same pass — fish, golf, honeycomb,
  and the reef, sky and snow arenas.

Every change keeps the guards: no painted colour comes near a face
colour in ΔLab, so a die face is never mistakable for its own pattern.
The two repainted arena floors had their fingerprints re-pinned, which
is what that test asks for on a deliberate repaint.


## v1.63.4 — 2026-08-30 · requested by David

### Changed
- **The family's phones will get FAKE ads, arranged by a word instead of
  a laptop.** Tapping your own real ads is what gets an AdMob account
  suspended for invalid traffic, and David, Marc and AJ play this more
  than anyone. The usual fix — registering each phone's test-device id —
  turned out to be unavailable: those ids exist only on the phone,
  printed to its system log, and reading one needs a Mac with the phone
  plugged in. Nobody in this family has a Mac, so that safety net would
  never have existed.
  - Instead, anyone in **family tester mode** (the `FAMILY` code already
    typed on a fresh install to open every arena) is served Google's TEST
    interstitial rather than the real unit. Test ads always fill, are
    meant to be tapped, and earn nothing — which is the whole point.
    This is Google's own recommended route for development, not a
    workaround. `LOCK` puts real ads back.
  - The check happens when each ad is REQUESTED, not remembered at
    launch, so switching tester mode changes the very next ad.
  - The menu line now reads "Family tester mode — everything unlocked,
    test ads only", so it is visible on the phone rather than taken on
    trust.
  - A test guards both directions: a tester must never load a real ad,
    and a real player must never be handed a test one — a test ad earns
    nothing, so leaking it would quietly zero the income. If progress has
    not loaded yet the fallback is real ads, because guessing "tester"
    for an unknown player gives away free test ads.
  - The banner shrinks rather than ellipsising. Measured against every
    "Next unlock" line the same slot has ever shown, it is about 9%
    wider than the longest of them — and the tail, "test ads only", is
    the half a tester actually came to read, so cutting it would defeat
    the point. Same fallback the two-player label already uses.
  - Ads themselves remain OFF. Nothing here puts the SDK in the bundle,
    which was checked by building it and searching rather than assumed.


## v1.63.3 — 2026-08-30 · requested by David

### Added
- **A place for the family's phones in the ad code**, ready for when ads
  switch on. `AD_TEST_DEVICE_IDS` in `src/game/ads.ts` lists devices that
  get Google's TEST ads instead of real ones — loading and tapping your
  own real ads is what gets an AdMob account suspended for invalid
  traffic, and the family testing the game is exactly that. The list is
  empty for now: each phone's identifier is printed in the device log the
  first time an ad request runs on a build containing the SDK, and gets
  pasted in then. The list rides in the JavaScript, so adding a device is
  an over-the-air update, not a new build. Ads themselves stay OFF —
  nothing about this changes the bundle, which was checked by building it
  and searching for the SDK: zero occurrences.


## v1.63.2 — 2026-08-28 · reported by Marc

Marc: "the floor is too blurry, enhance the quality of it."

### Fixed
- **Every arena floor is drawn at twice the resolution**, 224x408 texels
  instead of 112x204. The tray is the largest thing on screen at about 54
  screen pixels to the world unit, and the painters work at 20 units to
  the world unit — so at the old density each texel was covering nearly
  three screen pixels and the slab seams came out as stair-stepped dashes
  rather than lines.

  It was at the low setting for a reason that had already expired. When
  it was chosen the heaviest floor took 226ms to paint and anything more
  pushed it past a quarter of a second, which is a stall a player sees
  the first time an arena opens. `noise` got 6.8x faster in v1.62.2, so
  that floor is now 37ms and four times the pixels is 147ms — well inside
  the same ceiling, which has not moved.

  Not higher: three times measures 339ms and blows the ceiling, and two
  and a half fits here at 227ms but leaves nothing for a slower phone and
  holds 11.7MB of texture that is deliberately never freed. Two costs
  7.5MB across all sixteen floors.
- **The tray floor is filtered anisotropically.** The camera looks down
  the board at a 17-degree tilt, so the far half is squashed hard along
  one axis and not the other — the case ordinary mipmapping handles worst,
  because it picks one level for both and blurs the far end lengthwise to
  avoid aliasing across it. This is most of why the far end looked softer
  than the near end.

Both changes apply to all sixteen battlefields, not just the Crystal
Cavern. No painter changed, and the pixel fingerprints confirm it.

## v1.63.1 — 2026-08-28 · chosen by Marc

Marc, on the geode floor that shipped yesterday: "actually I don't like
the floor so give me more options for that." Then, from the second set:
"I want the cut slabs."

### Changed
- **The Crystal Cavern's floor is cut in slabs, three times the size.**
  Same idea as the floor it replaces — the inside of a cracked geode,
  convex faces meeting edge to edge — but the cells go from about half a
  world unit across to a unit and a half. A hundred small facets on a
  board is gravel; a handful of big ones is cut crystal, and only the
  second reads as cut at the size a player actually sees it.

### Why the first one was wrong, and how the second was chosen
The first set of options were hand-drawn SVG illustrations on a design
canvas, and an illustration flatters itself: the cell size that looked
like bold faceting in a drawing came out as rubble from the real painter.
Nobody could have told from the canvas.

The second set was rendered by the actual painter, at the actual size,
through `SURFACE_TOOLS` — the primitives a painter is built from, now
exported so a tool can draw a candidate with the real thing rather than a
copy of it. Six floors side by side including the one already shipping,
and the problem with it was obvious at a glance. Three of the six needed
a second pass before they were worth showing at all: the seams came out
as pixel speckle, the agate as a bullseye centred exactly where the dice
land, and the pools a muddy gold.

That is the process now for anything visual: draw it with the code that
will draw it, at the size it will be seen.

## v1.63.0 — 2026-08-28 · chosen by Marc

Marc, picking two directions off the design canvas: "I like the
FloorGeode for the floor of the crystal cavern and the CrestCluster for
the wall toppers."

### Changed
- **The Crystal Cavern's floor IS the crystal now**, rather than rock
  with crystal lying on it: the inside of a cracked geode, cut facets
  meeting edge to edge with nothing between them, about a third of them
  gemstone and the rest the cavern's own violet rock.

  The facets come from a jittered Voronoi — for each texel, the nearest
  of nine candidate sites owns it. Voronoi cells are convex polygons that
  tile without gaps, which is exactly what a cut surface is, so every
  edge falls out of the distances rather than being drawn: `d2 - d1`, the
  gap between nearest and second-nearest site, is small only along a
  boundary, and the bright seam is that number ramped.
- **The wall carries crystal clusters**, not single studs. A crystal does
  not grow one to a spot; it grows from a common root, several six-sided
  prisms of different heights splaying outward, tallest in the middle.
  Every rim spot gets one, so the wall is crystal the whole way round.

### Fixed
- **The ground outside the tray stayed rock, and had to be made to.**
  One painter draws both surfaces, so the first build turned the entire
  screen into crystal facets and the board stopped reading as a board in
  the middle of it. A painter is now told which surface it is drawing;
  fifteen of the sixteen ignore it and make both from the same rock, and
  the cavern uses it to keep its scenery quieter than its floor.
- **Most of a wall cluster is coloured crystal**, after the first attempt
  used the wall's own cap stone for four prisms in five. Cap is a dark
  violet a shade off the wall itself, so the clusters came out as dark
  studs on a dark wall and the ring read as gravel from above.

### Added
- **The pixel fingerprint now covers both surfaces**, floor and ground.
  Splitting the painter in two gave every structure a second behaviour,
  and pinning only the floor would have left half of each one unwatched —
  which is the gap that test exists to close.

## v1.62.3 — 2026-08-28 · reported by Marc

Marc: "have both the castle courtyard and ivory dice be highlighted on
the ladder at the beginning."

### Fixed
- **A new player was shown standing on one free rung instead of two.**
  The ladder marks where you are by comparing each rung against your
  league, and a league is a single tier — the last one you have reached.
  Two rungs are free and both sit at 0 trophies, so at the start Ivory
  Dice was marked YOU and Castle Courtyard looked like something still to
  earn, when you own both from the first launch.

  The rung you are on is picked by THRESHOLD now rather than by identity,
  so every rung at the number you are standing on lights up. A test pins
  that the two free rungs really are the only pair sharing a threshold —
  a tie anywhere else on the ladder would light two rungs at once for a
  reason nobody intended.

## v1.62.2 — 2026-08-27 · found by the test suite

### Fixed
- **A floor paints in a fifth of the time, pixel for pixel the same.**
  `noise` is the hottest function in the surface painters by a long way
  — a floor calls it millions of times — and every call was allocating
  two closures (`wrap` and `h`) and then calling `h` SIX times to get
  FOUR corners, so two of them were hashed twice over. Written flat, with
  four wraps and four hashes and no closures, the reef — the slowest
  floor in the set — went from about 226ms to about 33ms. Every floor
  comes out bit-identical; a new test proves it.

### Added
- **A fingerprint of every floor's pixels**, because this nearly shipped
  as something much worse. The obvious way to speed `noise` up is to
  precompute its hashes into a table, since it only ever hashes lattice
  points. That is wrong here: `hash` is a fract-of-a-sine over its
  arguments rather than a lookup, and the painters pass FRACTIONAL
  periods (`SIZE / 3` is 42.667), so the coordinates it hashes are a
  continuum and not a grid. The table version was written, it was three
  times faster, it passed all 512 tests — and it silently repainted five
  of the sixteen floors. Nothing in the suite could see it, because the
  tone-step and distinct-surface tests measure a floor's CHARACTER, which
  survives being redrawn. The new test measures identity.

### Changed
- **The floor-paint budget is measured as the best of five runs**, not
  the mean. Its first version failed on a busy machine — 310ms for a
  floor that really costs 33ms — which is a test failing by weather
  rather than by regression. The 260ms ceiling is unchanged; it now has
  eight times the headroom.

### Corrected
- **v1.62.1's changelog claimed a hash change that is not in the code.**
  It said the fract-of-a-sine hash had been replaced with integer
  bit-mixing, gave measurements for it, and reasoned about why it was
  kept. The shipped file has no such change and never did — the edit was
  written and measured, then lost before the commit, and the paragraph
  went out unchecked against the file it described. That entry is struck
  through and marked below. Nothing about the floors' appearance depended
  on it, and nothing else in that release is affected.

## v1.62.1 — 2026-08-27 · reported by Marc

Marc: "make the crystal cavern floor look less pixelated. Make the glow
glade floor look better. Make the floor of every arena one continuous
picture and design because you can see the line in the middle where it's
cut."

### Fixed
- **Every floor was cut across, in the same place.** The tray floor was a
  square 128×128 picture laid down with `repeat` set to the tray's size
  over 6.4 world units — `[0.875, 1.594]`. Across the tray that is under
  one copy, so nothing showed; DOWN it the picture ran out at 1.0 and
  started again from the top, and the join was a hard horizontal cut
  about six-tenths of the way along, right where the dice land. All
  sixteen had it.

  A square picture cannot cover a 5.6 × 10.2 tray without either
  repeating or being stretched out of shape, so the picture is not square
  any more: the painter is asked for one the tray's own proportions, laid
  down once at `repeat [1, 1]` and clamped rather than wrapped. No join,
  and nothing stretched, because the texels stay square in world space.

  The ground outside the tray still tiles, and should: it reaches 26
  world units, it is mostly behind scenery, and its painters genuinely
  wrap — which is what the tray's could never do at 1.594.
- **The Crystal Cavern's floor was jagged.** The pixels were never the
  problem, the EDGES were: every crystal was drawn by a pair of
  `continue` tests, so a texel was either wholly crystal or wholly rock
  with nothing between, and a hard edge magnified onto a floor about
  three screen pixels to the texel is a staircase. Nothing else on that
  floor had the fault because nothing else on it has an edge — it is all
  noise. Every edge is a ramp now.

  The shape took three goes and both dead ends are worth recording. Long
  tapered blades radiating from a root is what a crystal cluster looks
  like from the SIDE; from above, three of them read as a bird's
  footprint and four as a bird. What reads as crystal looking down is a
  chunk — a flat angular face with a straight edge and a second face
  turned away from the light — so a cluster is three overlapping
  hexagonal shards, each split into a lit facet and a shadowed one, each
  outlined dark so it stays a separate solid.
- **Glow Glade's floor was a flat green with grey lumps.** The moss was
  one blob of noise, so it had colour but nothing at the scale of a leaf.
  The stones were near-circles with a soft rim, which at this size reads
  as mould. And the spores were single texels turned on by a hash — a lit
  pixel with nothing around it is not a glow, it is a dead pixel, and it
  is exactly what "looks pixelated" means. Now: moss in three depths with
  a fibrous grain over it, lumpy stones sitting in their own shadow, and
  spores drawn as soft round lights with a halo.

### Notes on cost, since it is not free
Being one picture makes the floor 40% bigger than the square it replaced,
and the heaviest floors went from about 145ms to about 190ms to paint.
That is the price of not having a seam and there is no way around it.
Painting at higher resolution as well was tried and dropped: it took the
worst floors past 260ms, which is a stall a player would see the first
time an arena opens, and avoiding that stall is the whole reason
`textureCache.ts` exists. Sharpness came from ramping the painters' hard
edges instead — a multiply, rather than half again as many pixels.

~~The hash under all of it was changed from a fract-of-a-sine to integer
bit-mixing…~~ **This paragraph was wrong and is corrected in v1.62.2.**
No such change is in the shipped code: the hash is still the
fract-of-a-sine it always was. The edit was written, measured and
described, and then lost before the commit; nobody checked the file
against the paragraph.

## v1.62.0 — 2026-08-27 · requested by Marc

Marc: "make the emojis on the ladder section just the icons for each
item. Flip the ladder around to go in ascending order down. Change the
trophy amount of some items so that the highest thing is only 10 thousand
trophies."

### Changed
- **The ladder shows the item, not an emoji.** It drew a hand-picked
  emoji for every rung — a cherry for Ruby Dice, a volcano for Volcano
  Rim — while the Store and the Inventory, two taps away, show the real
  painted die and the real picture of the battlefield. Same items, same
  app, and only this screen showed a picture of fruit. A rung now draws
  what it hands over, through the same `DiceSwatch` and the same
  `ARENA_ART` every other screen uses. The league banner above it was the
  last emoji stand-in left on the screen once the list stopped using
  them, so it shows the picture too.

  Courtyard Treasure keeps its 💰: it adds the pile of gold to the Castle
  Courtyard rather than handing over a thing of its own, so there is no
  picture to show. The join between a rung and its item lives in
  `src/game/tierItem.ts`, and a test holds that rung to being the only
  one without a picture.
- **The ladder reads downwards.** It was reversed so the summit sat at
  the top, which is how a leaderboard reads. This is not a leaderboard,
  it is a road, and a road is read from where you are standing towards
  where you are going.
- **The summit is 10,000 trophies exactly**, down from 10,600, with the
  eleven rungs below it moved to suit. The comment in `progress.ts` used
  to argue this could not be done without a kink in the climb, and that
  was true only of gaps that all grow by the same fifty: fourteen of
  those, each wider than the 300 below, come to at least 9,450 and
  overshoot. Four twenty-fives at the bottom of the run buy the
  difference — 325, 375, 425, 475, then ten clean fifties from 500 to 950
  — summing to exactly 8,850. Every rung is still harder than the one
  below it, now checked by a test that demands *harder* rather than *no
  cheaper*.

  Midnight Dice stays on 1,150, and not for tidiness. Its Game Center
  achievement id is `…trophies1150` — the number is IN the id, and those
  ids are live records in App Store Connect, pinned in
  `tests/achievements.test.ts` from the API. Moving the rung would mean
  renaming one there or leaving an achievement that never fires.

### Added
- **`tools/screen-preview/` — the menus can be looked at now.** The
  arenas, the icons and the dice skins could all be rendered and
  inspected before shipping; the menu screens were the last visual thing
  going out on faith. It mounts a real screen through `react-native-web`,
  so the flex, border, radius and image rules a phone applies are the
  ones the browser applies. This ladder was checked in it before it went
  out, top of the screen to bottom.

## v1.61.1 — 2026-08-27 · reported by Marc

Marc: "fix the ocean dice skin to look better. That's not what a soccer
ball looks like, make the soccer ball skin look like a freaking soccer
ball."

### Fixed
- **The Soccer Ball was a honeycomb.** It picked one panel in three with
  a hash, so black cells landed next to each other and ran together into
  blobs; every panel was a hexagon; and the seam was a hairline. It read
  as bathroom tiling. A football is a truncated icosahedron — black
  PENTAGONS, no two touching, in a field of white hexagons — so the black
  panels now go on a proper 3-colouring of the hex lattice,
  `(q + 2r) mod 3`, which is the arrangement where no two are ever
  neighbours. Each one is drawn as a regular pentagon, its boundary found
  the same way `hexCell` finds a hexagon's: the inradius over the cosine
  of the angle folded into one fifth of a turn.
- **The Ocean was teal with white comets on it.** Three separate faults,
  and each had to go.
  - The wave phase was pushed around by 2.6 radians of noise — more than
    half a wavelength — so every swell bent back into itself and there
    were no wave fronts at all, only swirls. The wander is a fifth of a
    wavelength now.
  - The foam was chosen from the sum of the swell and the chop crossing
    it. The chop is what stops a sea looking like corduroy, but adding it
    in before deciding where the foam goes chews the crest line into
    pieces — and those pieces were the flying white blobs.
  - It was one train of waves with foam on every crest, which gives
    evenly spaced parallel stripes. At sixty-four pixels evenly spaced
    parallel stripes are a deck chair, whether the stripe is a thin neon
    line or a broad white band; both were tried on the way here. What
    makes water read as water is foam that is patchy and still lies along
    lines, so there are two scales now: a long roll carries the colour,
    shorter waves ride it at an angle, and foam needs BOTH a small wave
    at its crest and the roll high underneath it.

## v1.61.0 — 2026-08-27 · reported by Marc

Marc: "in volcano rim you didn't put the orange rocks around the entire
wall, just on half of it. All these things have to go around the entire
wall."

Volcano Rim was v1.60.1's fault and was already fixed by it — with the
crest ring listed a wall at a time, the orange columns were `i % 4`, and
every even index was a left-wall spot, so nine went down one side and
none down the other. What "all these things" turned up was that going
round the wall was only ever CHECKED by eye, and three other faults had
got past that.

### Fixed
- **The Snowy Woods' fence was buried.** The palings topped out 0.40
  above the wall and the drift of snow was a slab from 0.355 to 0.485
  across the full width of it, so from a camera that looks down there was
  nothing to see: every wall read as a blank white kerb. The posts had
  been there the whole time. They now stand 0.62–0.82 proud with a cap of
  snow ON each one, and every third is cut from the paler timber.
- **Rooftop City had a bare grey frame.** The coping was one smooth band,
  the handrail was cut from the wall's own width — 0.5 across, wider than
  anything standing under it — and the posts were 0.04-radius pins. From
  above, nothing. The coping is cast in slabs now, alternating shade, one
  per crest spot the whole way round, with a stanchion and a base plate
  on each, under a 0.12 rail that leaves them showing either side.
- **Three crests were laid crossways on two of their four walls.** The
  Dune Fort's bricks, Palm Cove's driftwood and Sunny Farm's pickets all
  had fixed box dimensions, which are right for the near and far walls
  and turned ninety degrees out on the two long ones. They now follow the
  wall they sit on.

### Added
- **`tools/arena-preview/audit.js` — the wall is measured now.** It
  renders each battlefield straight down, walks the middle of all four
  walls in screen space through the camera that drew them, and reports
  the light-to-dark range along each. It fails a wall under 18 of range
  (a bare kerb) and fails walls that do not match the one opposite — the
  long walls to 0.75, the short ones to 0.45, which are looser because
  the jail and the retreat stand behind them.

  Both thresholds were set by testing them against faults that really
  happened: with the crest ring reverted to its pre-v1.60.1 order the
  audit flags Volcano Rim (105 vs 65), Frozen Lights (125 vs 0) and
  Crystal Cavern (166 vs 113), and nothing else. All sixteen pass on the
  code as shipped.

  A per-wall evenness reading is printed as well but deliberately does
  NOT fail: it samples one line at one height, so a piece taller than
  that line shifts off it as it projects and the number dips where
  nothing is missing.

## v1.60.1 — 2026-08-27 · reported by Marc

### Fixed
- **Frozen Lights' ribs were on one wall only.** Marc: "on frozen lights
  the nobs at the top of the wall still don't go around the entire
  wall." v1.60.0 fixed the crest POSITIONS — the ring was continuous and
  every corner filled — and the ribs still came out nine down one long
  wall and none down the other. The positions were never the fault. The
  ORDER was.

  The ring was built a wall at a time, pushing the left-hand spot and the
  right-hand spot of each step into the list together, then the near and
  far ones. So every even index was a left-or-near spot and every odd
  index its opposite number. Nearly every crest picks which pieces to
  draw with `i % 2` or `i % 4` — the polar station's ribs, the rooftop's
  handrail posts, the cavern's lit crystals, the cordwood's two shades —
  and every one of those was really saying "one side of the arena", not
  "every other piece".

  The ring is now built in the order you would walk it: down the left
  wall, across the far one, back up the right, home along the near. It
  comes to 48 pieces, which 2, 3 and 4 all divide, so a repeating crest
  also closes up at the corner it started from instead of showing a seam.
  Frozen Lights now carries nine ribs on each long wall and three on each
  short one; Rooftop City, Crystal Cavern and the Autumn Woods' cordwood
  are evenly dressed for the first time as well.

  The ring moved out of `ThemedArena.tsx` into `src/arena/rim.ts` so it
  can be measured. Five new tests: the ring touches all four corners,
  consecutive entries are neighbours on the wall, every `i % 2`, `i % 3`
  and `i % 4` subset still lands on all four walls in matching numbers,
  a repeating pattern divides the ring, and the renderer uses the
  measured ring rather than building its own.

## v1.60.0 — 2026-08-27 · reported by David

### Fixed
- **The wall decorations stopped short of every corner.** David: "the
  pegs and decorations on the top of the walls on a lot of maps only go
  halfway around when they should be all the way around." Measured, the
  crest ran across only 77% of the near and far walls — it started and
  stopped 0.15 inside the INNER width, leaving 0.65 of bare wall at each
  of the eight places an end wall meets a side. The sides reached 95%, so
  the two short walls looked stripped next to them and every corner had a
  hole in it. It is one continuous ring at one pitch now: the sides run
  corner centre to corner centre and own the corners, and the ends fill
  in between them.

### Changed
- **The Autumn Woods floor has real leaves** — shaped, with a midrib, in
  the reds and golds a wood actually turns, overlapping in two passes.
  They were small dark dashes, which reads as grit.
- **The Crystal Cavern has crystals in it.** The floor was a scribble of
  mineral veining that read as noise; it is calm rock now with faceted
  blades breaking through. The rim was a row of smooth cones — a
  portcullis — and is now stubby hexagonal prisms with blunt pyramid
  caps, some of them lit.
- **The Coral Reef is a reef.** More colour and far more coral, as asked:
  the seabed carries coral heads in six colours, and the wall pieces are
  brain corals, staghorn and fans instead of spikes.
- **The Moon Base floor is regolith** — grey dust pocked with craters in
  three sizes, each a dark bowl inside a lit rim. It was a hexagonal
  wireframe, which reads as graph paper.
- **Sunny Farm is a farm.** Ploughed furrows with clods turned up along
  the ridges, straw lying along them, and three times the hay bales,
  trees and flowers.
- **Glow Glade** has damp patches, brighter moss where the light gets in,
  glowing spores, and stepping stones that are now PALER than the moss —
  they had been mixed a quarter of the way into the theme's accent, which
  for the glade is another green, so they came out darker than what they
  were meant to sit on.
- **Rooftop City** has a roof on it: a hatch cover, a run of galvanised
  duct and the painted safety lines, over lifted decking.
- **More clouds in the Sky Kingdom** — nineteen props against six.

### Changed — dice
- **Ruby is Gold in red**, as asked: the same sweep of light, the same
  polishing marks, a bright core and near-black in the shade.
- **Bubbles are bubbles** — round, overlapping, with the iridescence a
  soap film shows, a shaded far side and a glint on each.
- **The Cow is a cow.** Six hand-placed patches at sizes and angles no
  lattice would produce, edges chewed by noise. It was one blob per cell
  of a staggered grid, and however much each was jittered the grid showed
  through: "less like an algorithm picking a pattern."
- **The Soccer Ball is black and white hexagons**, as asked.
- **The Bumblebee has no spots.** The pale speckle over its bands read as
  spots, which a bee has none of.
- **Also better:** the golf ball's dimples, the turtle's shell, the
  snake's markings, the basketball's seams and pebble, and the ocean's
  waves. The denim's copper rivet is gone — at a die's size it did not
  read as a rivet, it read as a stray yellow dot.
- Three of those had the same root cause, worth naming: the hex patterns
  were identifying which cell a pixel was in by rounding three axial
  stripe families separately. That does not name a cell, so hashing it
  scattered colour per PIXEL — the soccer ball came out as black
  splatter and the golf ball as diagonal streaks. There is one correct
  hex helper now, with cube-coordinate rounding and a real hexagonal
  boundary, and the soccer ball, golf ball, turtle and basketball all use
  it.

## v1.59.0 — 2026-08-26 · reported by David

### Fixed
- **The Ultimate mode icon, third attempt — and this one was looked at.**
  David: "the icon for ultimate still doesn't look good. You seem to keep
  messing up with the triangle part of the arrows." He is right on both
  counts, and the two failures were different mistakes with the same
  cause.
  - The first version made the loop's gaps by clearing the left and right
    border colours of a rounded box, not knowing that each of a rounded
    box's four border sides owns one 90-degree quadrant and is mitred at
    the diagonals — so clearing the sides leaves the top and bottom
    quadrants behind as stubs rather than opening the sides.
  - The second fixed that and then drew the heads 0.27 of the icon tall
    against 0.19 long — **wider than they were long** — pinned out at
    x 0.97 and 0.03, floating clear of a closed loop. Rendered, that is a
    rounded box with two fins stuck on it.
  - The heads are now 0.26 long against 0.28 across, with their points at
    0.66 and 0.34 — exactly where the loop stops being straight and
    starts curving, so each head grows out of the bar and narrows into
    the turn instead of being laid over the curve where it thickens into
    a blob.
  - Both earlier versions were signed off against a hand-drawn picture of
    what the code was hoped to produce. This one was chosen by rendering
    four designs side by side and then sweeping the three numbers.

### Added
- **`tools/icon-preview/` — a way to look at the icons.** It draws every
  icon in the app at 96pt and 22pt through the real components, with
  `react-native` aliased to `react-native-web`, so the styles a phone
  applies are the styles the browser applies rather than a guess at
  them. Same reason `tools/arena-preview/` exists: the checks that can be
  automated cannot see a picture, and somebody has to look.
- `npm test` now checks the two things that actually went wrong: an
  Ultimate arrowhead must be longer than it is wide, and its point must
  land on the straight part of the loop rather than out on the corner
  radius. Both are arithmetic, so both can be pinned.

## v1.58.0 — 2026-08-26 · reported by David

### Fixed
- **Copper rendered as a plain brown cube — and so did three others.**
  David: "the copper skin doesn't show when previewing it, it's just
  brown." Copper, Ruby, Ocean and Slate are painted by full-colour
  painters, which mix their own paint and carry no ink — and DieMesh
  used `!patternInk` to mean "this skin has no picture", so all four fell
  through to a flat body colour, in the hand as well as on the shelf.
  - The Store's copy of that mistake was found and fixed a version ago.
    The die's copy was not, and fixing one of two places is exactly how
    the other survived. Both are checked against the same list now.
  - The test that should have caught it was excluding them: it built its
    list of skins by filtering on `!!skin.ink`, so the four skins that
    mix their own paint were the four left out of the "no pattern comes
    out as a flat square" check.

### Changed
- **Copper is a metal like Gold and Silver.** David: "make it look like
  the gold and silver texture." It was a hammered surface of dimples,
  accurate and completely invisible at the size a die is seen. It is a
  polished sweep of light now, in the same family as the other two —
  what separates the three is the width of the sweep and what the shadow
  is made of. Gold's shadow is warm brown, Silver's is cold grey,
  Copper's is the first breath of verdigris.
- **The thirteen skins David named are remade.** Golf Ball, Cow,
  Bumblebee, Turtle, Soccer Ball, Denim, Snake, Basketball, Football,
  Honeycomb, Tiger, Bowling Ball and Volleyball. Ten of them moved off
  the single-ink painter for the same reason as the batch before: a mask
  travels from the shell colour toward ONE other, so it can darken or
  lighten but never both, and none of these can be drawn that way. A
  golf ball is white on white, so all of it is shading. A basketball's
  whole surface is pebble. A tiger is hairy. A honeycomb cell is a hole.
  A bowling ball is gloss. The Bowling Ball was the least visible pattern
  in the set at a local contrast of seventeen; it now has a swirl through
  the resin, a hard highlight and three holes with depth.
- **Every arena's retreat and jail belong to it.** David: "not every
  arena needs to have the same castle toppers on the bottom corners of
  the screen, make everything about every arena unique." The toppers
  were the retreat canopies — one cone on one post in all sixteen,
  repainted, standing at the two bottom corners of the frame where they
  are the closest and nearly the largest things on screen. A cone on a
  post is a turret roof, so every battlefield had a castle turret in each
  bottom corner however it was built.
  - There are sixteen shelters now: a snow-laden lean-to, a reed
    sunshade, a brazier of embers, a log A-frame, a floodlight, a hung
    crystal, the castle's parasol (which belongs to the Sky Kingdom and
    only there), a landing beacon, a stretched sail, a lollipop, a cage
    of fireflies, a ship's lantern, a birdhouse, a sea fan, a street
    lamp and a pinwheel.
  - The jail was nine identical iron bars behind the far wall of a coral
    reef and a rooftop alike. It is timber stakes, mud pillars, grown
    spires, machined rod, candy canes, saplings, rope and stacked bricks
    depending on where you are.
  - This is the third round of one fault — one crest for sixteen, then
    four, then one canopy for sixteen — so the new test checks the
    PATTERN rather than the piece: anything every battlefield must carry
    has to have a branch for every battlefield.

## v1.57.0 — 2026-08-26 · reported by David

### Fixed
- **The giant blob is gone.** David, on a screenshot with the top third
  of it filled by a featureless brown dome: "what is this giant blob."
  It was the "horizon bank" added in v1.56.0 — a squashed sphere of
  radius 7.5 at z -10.4, meant to give the world an edge to end at. The
  arithmetic nobody did: a sphere of radius 7.5 centred at z -10.4
  reaches FORWARD to z -2.9, past the tray's own far wall at -5.1, and
  stands 3.3 high against a wall 1.4 high. It was never a distant
  horizon. It was a dome sitting on top of the jail. My mistake, shipped
  because I could not see it.
- **The night battlefields were two stops under.** Rendered and measured,
  Rooftop City came out at 0.26 mean brightness with 54% of the board in
  deep shadow, and Volcano Rim at 0.28 with 78%. The palettes had already
  been lifted for exactly this complaint two versions ago; it was the
  lighting rig undoing them — a third dimmer than daylight, then
  compressed further by the scene's filmic tone mapping. Night is now
  carried by the COLOUR of the light rather than by how little of it
  there is, which is what it should always have been: a volcano at night
  is not dark, it is orange. City and Volcano now sit at 0.37.
- **Smaller blobs, same fault.** The Glow Glade's corner toadstools were
  pale domes most of a world unit across, and its mushrooms were bright
  enough to blow out to near-white circles. Trees were single spheres,
  which from a near-overhead camera project to flat coloured discs — they
  are clumps of foliage now. The city towers were near-black bricks.
- **The floors were too busy under the dice.** Wall-to-wall leaf litter
  reads as grit, not leaves; the tiles are larger and calmer, and about
  half the cells carry a leaf rather than all of them. The Pirate Cove's
  caulking was strong enough that the sand outside the tray read as
  blue-grey brick.

### Added
- **`tools/arena-preview/` — a way to actually look at an arena.** It
  renders any battlefield in a real browser through the real component
  and the real camera, at phone dimensions, and writes a PNG.
  - It exists because of this afternoon. Three rounds of arena work
    shipped without anyone being able to see the result: two hundred
    props placed outside the camera, then a dome on top of the jail, then
    a set of night arenas nobody could read. Every one of those passed a
    typecheck, a full suite and a Metro bundle check, because none of
    those can see a picture.
  - Metro is told to ignore `tools/`, and `react-dom` is installed on
    demand rather than added to package.json. Nothing in there can reach
    a phone build.

## v1.56.0 — 2026-08-26 · reported by David

### Fixed
- **The new battlefields were being dressed outside the camera.** David,
  looking at three of them on his phone: "every new map, not just these,
  look either unfinished, off centered, or only half done." He was right,
  and measuring the camera said why.
  - The board is framed almost straight down, and the visible world is a
    narrow box: x from -3.9 to 3.9 and z from -10.5 to 7.8 on a modern
    iPhone, of which the tray itself takes x ±2.8 and z ±5.1. **Every
    prop in all sixteen themed arenas sat at |x| between 7 and 10.** Not
    one had ever been on screen, on any phone, since the day it was
    written — and nor had the five hills at |x| 12, the three mountains
    at z -19, the clouds at z -13, the sun, the sixty stars, or the moon
    and the Earth and the aurora. Sixteen battlefields were a bare tray
    in a wash of flat colour, and everything meant to dress them was
    being rendered into the dark.
  - All two hundred props are re-placed inside the frame: a row down each
    side just outside the wall, and a bank of three behind the jail. The
    sky and the far landscape are gone from the 3D scene entirely, since
    height cannot rescue them — a distant object hung higher moves further
    UP the frame and out of it, not into view. The theme data still
    describes a sky and still should: the Inventory thumbnails are drawn
    wide and do show it.
  - `npm test` now projects every prop through the real fitted camera at
    the two extreme phone shapes and fails if it lands outside. Nothing
    could have caught this before: a prop off screen throws nothing, and
    reads in the source exactly like a prop that works.
- **All sixteen rolled on the same floor.** The renderer passed
  `theme.floor.a` to the shared flagstone painter and never read
  `theme.floor.b` at all, so every themed arena had the same grey
  eight-by-eight grid — the largest single thing on screen, identical
  sixteen times. There is a painter per battlefield now: packed snow,
  wind-rippled sand, cracked lava with the heat still in the seams,
  fallen leaves, riveted deck plate, mineral cave rock, flagstone,
  regolith, wet beach sand, iced squares, moss with stepping stones,
  ship's planking, straw on bare earth, rippled seabed under caustics,
  gravelled roofing felt and a printed play mat. The ground outside the
  tray is painted from the same family a shade duller.
- **The rim looked like scattered rubble.** It stepped 1.1 across the
  ends and 1.15 down the sides from inset starts — four pieces on each
  end against eight on each side, with gaps wider than the pieces. One
  pitch, measured from the wall's own corners, gives eight on the ends
  and seventeen down the sides, evenly.
- The ground plane was 70 by 70 and is now 26 — the other 44 units were
  a very large quad drawn for nobody.

## v1.55.0 — 2026-08-26 · requested by David

### Changed
- **Every dice design now matches its name.** David: "make sure every
  dice design still makes sense according to the dice name. Like the
  fish should have fish on it." He picked the clearest case — Fish was a
  scale texture, which is what a fish is COVERED in rather than what a
  fish looks like, and at a die's size it read as roof tiles. It has
  actual fish on it now, swimming in rows that alternate direction.
  - The audit turned up two more. Chicken & Waffles drew its chicken as
    two round lumps in the waffle's own brown — two burnt patches; they
    are drumsticks with bones now. Peacock drew its feather eye in one
    ink, which cannot work: an ocelle is navy, then blue, then gold, and
    that is the whole of what makes it a peacock.
- **The skins are textured properly.** Ten of them moved from the
  single-ink painter to full colour, because a mask can only travel from
  the shell colour toward ONE ink — it can darken or it can lighten,
  never both — and nothing with real relief can be drawn that way. The
  turtle's scutes are domed with growth rings; the chocolate bar is
  moulded and bevelled; the strawberry's seeds sit lit inside their
  dimples; Denim went from the faintest pattern in the set to real
  indigo twill with orange topstitching. Bubbles got a shaded side, so
  each one is a sphere rather than a hoop. Camo's four tones were pushed
  apart — camouflage is meant to break up a shape, not be invisible.
- **Ruby, Ocean, Slate and Copper have their materials.** They were flat
  colours, and all four are named after a MATERIAL. Ruby is a cut gem
  with facets, Ocean is swells with foam on the crests, Slate splits
  along its bedding, Copper is hammered with verdigris in the hollows.
  The rest of the trophy ladder stays flat colour, which is what tells
  it apart from the Store shelf.
- **All sixteen battlefields are built of something different.** David:
  "you just used the same like 4 different templates for the arenas now,
  make them all unique." Right, and for the same reason four was not
  enough that one was not: a skyline is what you recognise a place by.
  There are sixteen now — snow palings, adobe brick, basalt columns,
  stacked cordwood, a polar station, dripstone, the Sky Kingdom's
  merlons, moon-base hull plating, driftwood, piped icing, mossy stones,
  a ship's gunwale, a picket fence, coral heads, a rooftop parapet and
  wooden bricks — each with its own corner piece. The tray the dice
  bounce in is identical under all of them.
- **Prices and trophy thresholds climb properly.** David: they should
  "make sense scaling up higher and higher... just polish it off a bit."
  - Six dice used to cost 500 coins and five cost 450 — a third of the
    shelf was flat plateaus, which also made the display order arbitrary
    since the shelf sorts by price. All forty-two now have their own
    price, 250 up to 1,400, with the step widening the whole way.
  - The battlefields were a flat 200 coins apart and then 400 for the
    last one. They now widen 200, 250, 300 up to 500, from 900 to 3,350
    — deliberately above the dice, because a battlefield is a bigger
    thing to own than a die.
  - The trophy ladder ran 350, 350 at one point: the only rung on the
    whole climb that was no harder than the one below it. The long ladder
    now widens by exactly fifty a rung, 350 through 1,000. That moves the
    summit from a round 10,000 to 10,600 — the round number was what
    forced the kink, and a clean climb is worth more than a tidy number.
  - `npm test` now checks all of it: no two things on a shelf may share a
    price, both shelves must be in price order, the battlefield steps
    must widen, and the top of each shelf is converted into Hard wins so
    a change to prices or to rewards has to stay honest about the other.

## v1.54.0 — 2026-08-26 · requested by David

### Fixed
- **The dice designs are no longer drawn where the colour covers them.**
  David: "a lot of the dice are messed up because the design is in the
  center, which doesn't make sense because the colors are in the center."
  - He is describing a collision the two halves of a die's look were
    always going to have, and which nothing had ever checked. The
    coloured circle on each face — the thing a roll is actually read
    from — covers a third of that face, dead centre. The pattern
    painters draw on a plain square tile and had no idea any of it was
    about to be hidden.
  - Eleven of the forty-three patterned skins had put their whole
    subject in the middle. The **Football's** laces ran down the centre
    line with TEN TIMES as much ink under the sticker as outside it, so
    its faces were blank brown leather. The **Soccer Ball** was one
    pentagon, dead centre, entirely invisible. The **Tennis Ball's** two
    seams both crossed within six pixels of the middle. The
    **Basketball's** seams were a cross whose junction was the exact
    centre. All three of the **Bowling Ball's** finger holes were inside
    the circle. The **Lemon** was a wheel of segments radiating from a
    hidden hub. The **Galaxy's** bright core was the one thing covered
    up. Also affected: Cow, Pizza, Volleyball, Watermelon and Circuit
    Board.
  - Each is redrawn as the SURFACE of the thing rather than a portrait
    of it. The soccer ball is a proper pentagon-and-hexagon lattice; the
    football's laces ride the left third with the ball's long seam
    sweeping the right; the tennis and baseball seams bulge in from the
    edges; the basketball wears four shallow seams, one from each edge;
    the bowling ball's finger holes are up in a corner where a hand
    grips it; the lemon is four cut slices in the corners; the galaxy's
    core burns low in one corner with its disc tilted across.
  - `npm test` now measures the local contrast of every pattern inside
    the sticker's circle against outside it, so a new skin cannot ship
    with its design hidden. DieMesh and the painters read the sticker
    size from one shared number instead of two copies of 0.33.
  - It also checks the colours the full-colour painters mix themselves,
    which no test had ever looked at — they belong to no skin, so the
    existing shell and ink checks could not see them. Moving the galaxy
    off-centre meant giving its disc a colour, and the purple first
    chosen sat ΔLab 8.7 from the PURPLE face sticker: a soft bright
    field of almost exactly the face colour, spread across most of the
    face. It would have swallowed one face in six.

## v1.53.0 — 2026-08-26 · requested by David

### Changed
- **The dark battlefields can be seen now.** David: "a lot of these new
  maps are way too dark and you can't really tell what it is." He was
  right and it was measurable — five of the sixteen had most of their
  picture in the bottom third of the brightness range, and at the size
  the Items shelf draws them that is a smudge, not a mood.
  - Rooftop City is dusk instead of midnight, lit from the streets below.
    The volcano's rock is warm grey rather than near-black, so the lava
    has something to run down. The crystal cavern's stone is lit violet.
    Frozen Lights swapped ground and sky: the ground is SNOW, which is
    what ground under an aurora is, and the dark now lives in the sky
    where it belongs. Glow Glade became a mossy green clearing under a
    moon, which also moved it away from the coral reef — the two were the
    closest pair of colours in the set.
  - `npm test` now measures every picture's brightness and how much of it
    sits in shadow, so this cannot quietly creep back. The Space Station
    is the one exception, and only it: it is deep space, it is one of the
    four originals, and not seeing much is the subject there.
- **The battlefields are not all castles any more.** David: "the arenas
  all don't have to look like castles. They can be something that makes
  sense for the arena name, like how the space station doesn't look like
  a castle." The shared renderer had been putting notched battlements and
  cone-roofed corner turrets on every one of them, so a coral reef, a
  rooftop and a moon base were the same fortress in different paint.
  - There are four kinds of building now. The moon base, the polar
    station, the rooftop and the beached pirate hull have panelled walls
    with a lit strip and masts at the corners. The desert, the volcano,
    the cavern, the glade and the reef are heaped boulders with cairns.
    The snowy hollow, the autumn woods, the farm and the beach are timber
    fences with gateposts. Only the Sky Kingdom, the candy meadow's
    gingerbread and the toy room's building blocks kept their merlons —
    those three are castles on purpose.
  - The tray the dice bounce in is byte-for-byte identical in all four.
    Nothing about which battlefield you pick can change how the game
    plays, and a test now checks that the wall geometry never learns
    about the structure.
- **Extra decoration everywhere.** David: "add some extra decorations on
  them to make them look better." Five new kinds of scenery — flowers,
  bushes, pebbles, torches and banners — are placed around all sixteen
  battlefields, and every thumbnail gained detail: gulls over the beach,
  sparks over the volcano, a treasure chest at the cove, a lander and a
  flag on the moon, a fence and flowers on the farm, sprinkles in the
  candy meadow.

### Fixed
- **Leaving a preview drops you back where you were.** David: "after you
  exit a preview it should keep you where you were on the screen and not
  put you back to the top of the screen." Opening a preview takes the
  shelf off the screen entirely so you can see the item behind it, and
  the shelf that comes back is a brand new one, which starts at the top.
  With fifty-three dice and twenty battlefields on those shelves, that
  was a long scroll back to the thing you had just tapped. Where you were
  is now remembered outside the shelf and put back the instant it
  returns, with no animation, so there is nothing to watch.

## v1.52.0 — 2026-08-26 · reported by David

### Fixed
- **The arrows on the Ultimate mode icon.** The loop was meant to be a
  circle with a gap on each side for the two chasing arrows; what it
  actually drew was two short stubby arcs at the top and bottom with the
  arrowheads floating loose beside them.
  - The cause is a rule about how phones draw borders: a rounded box's
    four border sides each own one quarter of the shape and are cut off
    at the diagonals, so making the left and right sides see-through does
    not open the left and right of a circle — it leaves the top and
    bottom quarters behind.
  - It is a closed rounded-rectangle loop now with an arrowhead on the
    top-right pointing right and one on the bottom-left pointing left,
    which is what the repeat symbol actually is. Both heads are placed
    from the loop's own line thickness rather than by eye, so they sit on
    the bars instead of near them.
  - **This one is my fault twice over.** I checked the last version by
    drawing a picture of it — but the picture put the arcs on the left
    and right, so I approved something the code never made. A check only
    counts if it follows the same rules the phone does.

## v1.51.0 — 2026-08-26 · requested by David

### Changed
- **The game mode icons are the emoji shapes again, drawn — and bigger.**
  David: "the game mode icons need to be bigger and look very similar to
  the original emojis so they're easily identifiable for each mode." The
  previous drawn set depicted each mode's rule (a matching pair, a
  returning arrow, and so on), which was tidy and wrong: the family had
  weeks of knowing ⚔️ meant Color Rush, and an icon that throws away
  learned recognition makes the picker harder to use, not cleverer.
  - Color Rush is two crossed swords with steel blades and leather grips;
    Ultimate is the two chasing arrows of the repeat loop; Skirmish is
    two little figures leaning into a grapple, one green and one purple;
    Color War is a red-and-white bullseye.
  - They grew from 16pt to 21pt in the mode picker and from 30pt to 36pt
    in How to Play, and all four were rendered at both sizes — and on the
    gold selected chip — before shipping.

## v1.50.0 — 2026-08-26 · requested by David

### Added
- **Sixteen new battlefields**, taking the game from four arenas to
  twenty. Eight are earned on the trophy ladder, which now climbs to
  10,000 trophies — Snowy Hollow, Desert Dunes, Autumn Woods, Frozen
  Lights, Volcano Rim, Crystal Cavern, Sky Kingdom and Moon Base. Eight
  are bought in the Store with coins, 800 to 2,400 — Sunny Farm, Treasure
  Beach, Candy Meadow, Glow Glade, Pirate Cove, Coral Reef, Rooftop City
  and Toy Room. Battlefields now follow the same one-route rule dice
  always had: a trophy tier or a coin price, never both, and a test
  enforces it.
  - All sixteen share one renderer driven by pure data
    (src/arena/themeData.ts), so every arena keeps the jail, the retreat
    and the hazards exactly on the shared station coordinates — the
    figures can never stand inside the scenery. Each theme dresses its
    own hazards and names them ("Sssss! A die fell in the lava!"), so
    the grass-hill-on-a-space-station bug cannot come back with the set.
  - Every new arena has a drawn Inventory picture, generated FROM the
    theme data so the two cannot drift, and the distinctness test now
    measures the full colour cube across all twenty — the hue-only ruler
    scored the desert and the toy room nearly identical while any pair of
    eyes tells them apart instantly.
- **Forty new dice skins**, taking the set from thirteen to fifty-three.
  Six flat colours continue the trophy ladder (Ruby, Ocean, Lavender,
  Slate, Blossom, Copper); thirty-four patterned sets join the Store —
  ten animals (leopard, tiger, cow, giraffe, bumblebee, peacock, fish,
  turtle, snake, paw prints), eight sports balls (golf, tennis, baseball,
  soccer, basketball, football, bowling, volleyball), ten foods
  including David's own **Chicken & Waffles**, plus watermelon, pizza,
  donut and friends, and six oddities (denim, camo, tartan, circuit
  board, rainbow, galaxy).
  - Eight of them are painted in full colour — a watermelon is red,
    white, green AND black, which the two-colour mask system could never
    say — through a new colour-painter path in the texture builder.
  - Every shell and every pattern ink was solved against the six face
    colours before it was chosen (the ΔLab > 28 rule): the tiger is burnt
    umber because real tiger orange would swallow the orange face, the
    tennis ball is olive because optic yellow would swallow the yellow
    one, and the baseball's stitches are wine-dark for the same reason.
    Every pattern was rendered and looked at before shipping; the cow
    started as one blob, the camouflage as another, the basketball's
    seams met in an ellipse and three of the soccer ball's corner panels
    were missing — none of which the code showed.

## v1.49.0 — 2026-08-26 · requested by David

### Changed
- **The four game modes have drawn icons now**, in place of ⚔️ 🔁 🤼 🎯.
  They show up on the mode picker and on the How to Play page.
  - Each one draws its RULE rather than a mood, because that is what you
    are choosing between: Color Rush is two dice landing on the SAME
    colour, Ultimate is an arrow turning back on itself with a prisoner
    being sent in, Skirmish is two sides reaching for the ONE prisoner
    between them, and Color War is a field split down the middle with a
    colour each. 🤼 — two people wrestling — said nothing at all about a
    shared jail.
  - The four are deliberately different KINDS of picture: a pair, a ring,
    two arrows meeting, a divided box. That is the lesson from the Cups
    tab, where a trophy and a medal both came out as "round outlined
    thing" at menu size and had to be redone twice.
  - **The selected mode's chip is gold, and that decided one colour.**
    Yellow is 1.14:1 against it and the same hue, so a yellow prisoner in
    the Skirmish icon would have read as a hole punched in the chip at
    the exact moment the icon matters most. It is purple instead. Blue is
    out of all four for a different reason: the ink outline reads 2.25:1
    on it and the drawing dissolves into its own fill.
  - The `emoji` field is deleted from the mode definitions rather than
    left unused, so nothing can quietly start rendering one again.

## v1.48.0 — 2026-08-26 · reported by David

### Fixed
- **Opening a battlefield no longer flashes the last one you looked at.**
  David: "the arena preview doesn't load fast enough when you click on an
  arena, you can still see the previous arena you clicked on for a split
  second."
  - It was not a loading problem, which matters — making the arena
    cheaper would not have fixed it. The board **stops rendering
    entirely** while a menu is open, deliberately, because a phone should
    not run a 3D scene nobody can see. A screen that has stopped
    rendering keeps showing its last picture. So opening a preview
    uncovered a board still holding the arena you looked at before.
  - The board is now covered until it has genuinely drawn the new place —
    counted in real frames, not guessed at with a timer — and the cover
    is that arena's own sky, so it reads as walking out into it rather
    than as a panel being taken away.
  - **It was also doing far more work than it needed to.** Looking at a
    different battlefield was rebuilding the entire physics world and both
    dice from scratch, for a change that is only scenery. It does not any
    more, which makes the swap quicker as well as invisible.

## v1.47.0 — 2026-08-26 · requested by David

### Changed
- **The battlefields in Items are drawn pictures now, not emoji.** They
  were 🏰 🌅 🌴 🚀 — the last four emoji left in the game after the Paper
  & Ink pass took them out of everywhere else — and they failed in two
  ways at once. 🏰 and 🌅 are the *same building* in this game, so the
  Castle and the Sunset Castle told you nothing about which was which;
  and an emoji is drawn differently on every phone, so the menu could not
  be sure what its own battlefields looked like.
  - Each one is a little scene of the place it opens: the castle under a
    blue sky with its coral roofs, the same castle at dusk with a low sun
    and long shadows, the jungle clearing with its palm and its pool, and
    the space station with a ringed planet and a moon.
  - **Every colour is lifted from the arena itself**, not invented. The
    roofs are the roofs' colour, the jungle water is the jungle's water,
    the neon on the station is the station's neon. A test fails if those
    ever drift apart from the game.
  - **The two castles are the hard part**, and this project has been
    caught by it before — the Sunset Castle was once reported as not
    looking any different from the regular one. They share a building, so
    the difference is carried by what actually differs when you stand in
    them: a low huge sun instead of a high small one, warm masonry, lit
    windows, and long shadows thrown toward you. Measured rather than
    eyeballed — a test compares every pair and the two castles come out
    well clear of the bar.
  - The first jungle had to be redrawn: its palm fronds were flat
    four-sided shapes and the tree read as a windmill at the size the
    menu actually draws it. They are leaf-shaped now, with a spine and
    notched edges.

## v1.46.0 — 2026-08-26

### Fixed
- **The News tab had fallen four versions behind the game.** v1.42 to
  v1.45 all shipped without a word in it, so anyone opening News saw
  nothing about the see-through result screen or the new How to Play
  demonstration — the two changes they are most likely to notice. There
  is a post covering both now.
  - This is exactly what the "news keeps up with what has shipped" test
    exists for, and it did its job: it allows the News tab to run up to
    three minor versions behind and failed the moment the fourth landed.
    The tab had gone eighteen releases stale once before, which is why
    the rule is there at all.

## v1.45.0 — 2026-08-26 · requested by David

### Changed
- **A real finger flicks the dice in How to Play now**, instead of the
  drawn cartoon hand. David asked for it, and he was right that a finger
  is the better object anyway: what you see of your own hand on the glass
  IS a fingertip, and a whole hand at that size was mostly knuckles
  taking up the arena.
  - It is rendered rather than drawn, and everything that makes it look
    real is shading: the finger is lit as a cylinder with the highlight
    off the centre line, the tip is flushed redder the way a pressed
    fingertip is, the nail has a pale half-moon at its base and one bright
    streak across it, and there is a soft shadow beneath so it sits ON the
    glass. Most importantly it has **no outline at all** — a black keyline
    is the one thing that makes anything look drawn.
  - Two faults found by looking at it rather than at the code: the tip
    came to a **pencil point** instead of a rounded dome, and the base
    ended in a **hard horizontal cut** across the middle of the arena.
    The tip is a proper dome now and the finger fades out as it recedes,
    so it reaches in from off the edge rather than stopping in mid-air.
  - It also flicked clean over the jail and out of the arena at first.
    Fixed by tuning against the rendered frames — the numbers that look
    right on paper are not the ones that look right on screen, because
    the fingertip is a long way from the point the animation actually
    moves.
  - The picture is 39 kB. It was 81 kB until it was sized for the screen
    it is drawn on rather than for the maths that made it, which matters
    when it is an over-the-air update the family downloads on a phone.

## v1.44.0 — 2026-08-26 · requested by David

### Fixed
- **The How to Play demo now looks like the actual game.** David saw the
  first version and said it "doesn't look like a mini arena and does not
  look anything like a hand". Both were fair.
  - It played out on a **blank cream rectangle**. It is a real mini
    battlefield now — green grass, the stone tray with battlements along
    its walls, the tiled floor, the four red corner towers, and the
    barred jail across the top with the six prisoners standing behind it.
    The colours are sampled out of a real screenshot of the game rather
    than picked, so the demo cannot quietly disagree with the thing it is
    demonstrating.
  - The **hand was a grey circle on a stick**. It is a proper drawn hand
    now — palm, curled fingers, thumb, one finger pointing. It had to
    become an image to do that: a hand is curves and overlapping masses,
    which the rounded rectangles everything else is drawn from cannot
    make. Images ship over the air the same as the code, so this still
    reaches phones without a new build.
  - **The dice were solid blocks of colour**, which is not something a
    player ever sees. A die in this game is white with a big coloured
    spot, and now so are these.
  - Two more, found by rendering it out again: the dice began the throw
    sitting **on top of the wall, out on the grass**, and the freed
    prisoner **floated up and perched on the bars** instead of simply
    leaving. Everything happens inside the tray now, and the empty slot
    in the jail is what tells you somebody got out.
  - The lesson, written down because it has now cost two attempts: the
    first version WAS rendered and checked — but only for whether the
    timeline made sense, never against what the game actually looks like.
    A demo of the game is wrong if it does not resemble the game, and
    that is not something the code can tell you.

## v1.43.0 — 2026-08-26 · requested by David

### Added
- **"Throw the dice" in How to Play is a moving demonstration now.** A
  hand comes in, presses, flicks up the screen; two dice fly off the way
  it flicked, tumbling through the colours; they land square, both on
  blue; and the blue prisoner lifts out of the jail and is gone. Then it
  loops. David asked for "a little video showing real game play with a
  hand on the screen flicking the dice", and this is that — drawn rather
  than filmed.
  - **Why not a real recording.** Nothing here can record a phone, so the
    footage would have to come off David's handset every time the game
    changed. Playing a video also needs a native video player, which
    means a new build — and builds are exactly what is stuck — so a real
    video could not have shipped at all right now. A recording would also
    go stale silently, still showing old dice and an old jail long after
    they changed, with nothing to say so.
  - It reads the game's real six colours, and it wears the colourblind
    shapes when that setting is on, so it cannot end up teaching a game
    the player is not going to see.
  - It holds still, on the finished frame, for anyone who has asked their
    phone to reduce motion.
  - The page it replaces was three emoji in a row — 👆 💨 🎲 — which is the
    one thing the whole Paper & Ink pass set out to get rid of.
  - Two things were caught by drawing the frames out and looking at them
    rather than by reading the code: the dice appeared on the table
    before the hand had touched it, and the right-hand die came to rest
    tilted at 220°, sitting there as a diamond. That second one mattered
    more than it looks — the game itself refuses to end a roll until the
    dice have landed flat, so the tutorial was demonstrating the opposite
    of the rule it teaches.

## v1.42.0 — 2026-08-25 · requested by David

### Changed
- **The screen after a game is see-through now.** David: "make the screen
  after each game transparent, it should only be solid on the Home
  Screen." That is the right split — the home screen is a page you are
  ON, and the result screen is a note laid over the battle you just
  played, so hiding the final board behind solid paper threw away the
  thing you actually want to look at. The home screen stays solid, which
  is what it was changed to on 24 August and for the same reason.
  - The wash is 62% paper, solved rather than picked. The Space arena is
    the one that decides it: its sky is nearly black, so text there has
    far less to work with than on the blue, dusk or jungle boards. Below
    about 55% the small "next unlock" line stops being readable there.
  - The result screen's body text is full ink rather than the softer grey
    used elsewhere. That grey is ink at 70%, so on a see-through panel it
    fades twice over and lands at 3.7:1 on Space — under the readable
    bar. Full ink measures 6.4:1 on the same board.
- **No more names in the News tab.** It read "AJ spotted that..." and
  thanked him by name. The News tab ships inside the app to everyone who
  installs it, so that was publishing a child's name on the App Store.
  Bug reporters are thanked without being named, and a test now fails on
  any family name in a post.

## v1.41.0 — 2026-08-25 · requested by David (a crash he reported)

### Fixed — spamming, properly this time
- **The dice now have to actually land before their colour counts.**
  David reported this twice: "you're able to just spam as fast as you can
  and get every color in only a matter of seconds", and then, after the
  first fix, "you're still able to just spam and get the dice. They
  should have to fully land for it to count as getting the color."
  - The first fix put a 650ms floor under a spammed roll. It was not
    enough, and this project's own test suite had said so in one line the
    whole time: spammed rolls measured **median 650ms and p95 650ms** —
    the same number on every single roll, which is what a clock looks
    like, not what dice look like. The floor was not a floor, it was the
    duration. Dice that need about 1500ms to come to rest were being read
    at 650ms and turned onto a face in mid-air.
  - So the shortcut is gone rather than tightened. A roll ends when the
    dice are asleep or have measured still for several frames, and there
    is no longer any way for tapping to end one — the settle rule is not
    told whether the player tapped at all. A number can be tuned back
    down by anyone who finds the game slow; a missing argument cannot.
  - Spamming Classic now takes about **134 seconds** rather than 60, and
    it is the dice setting that pace instead of a thumb.
  - **Tapping early still gets you out faster.** That was never the roll's
    job: a tap during a roll is remembered and the next throw goes out
    34ms after the dice land instead of 130ms.
- **A die that stopped leaning on an obstacle could show one colour and
  count another.** Found while checking the above, and it had been hidden
  by the bug: the old code turned every die square, including ones in
  mid-air, so nothing downstream could tell the difference. With that
  removed, 720 test rolls turned up a die sitting **dead still at 54
  degrees** off flat on Hard. It is turned square now before the result
  is shown — which never changes which colour is counted, only whether
  you can see it.

### Changed
- **The Cups icon is black and white now**, at David's request. Its
  champion was a gold dot, which made it the only diagram on the bar
  pretending to be an object — the bag is leather and the crate is wood
  because those are things, and a knockout bracket is a drawing of a
  fixture list. It was also a third gold spot on a screen that already
  has the coin and the trophy. The dot came down from 0.24 of the box to
  0.21 in the same change: a ring's weight is its outline, so a solid
  disc of the same diameter read a step heavier and turned into a blob
  on the end of the line at the 21pt the bar actually draws it. Checked
  by rendering it at that size rather than by reading the numbers.

### Fixed
- **The game crashed on launch after the last update, and it was my
  mistake.** v1.40.0 went out over the air to a binary built before the
  advertising code existed. Ads are native — they have to be compiled
  into the app — so the phone ran JavaScript asking for something that
  was not in it, and died on the red error screen before the menu drew.
  - The update has been rolled back. Force-close the app and reopen it
    twice and it comes back on the last good version.
  - There WAS a guard for this, and it did not work. The code politely
    asked for the ad module inside a "if this fails, carry on" wrapper.
    React Native's own module loader catches that failure first, treats
    it as fatal, and never hands it back for the wrapper to ignore. So
    the protection was real in the source and absent on the phone.
  - The tests could never have caught it: they run in plain node, where
    a missing module throws an ordinary error that IS catchable. Only
    Metro, on a device, behaves differently. That is now written down in
    AGENTS.md so the next person does not trust the same pattern.

### Ads are switched off for now, so everything else can go out
- **The advertising code is out of the update, and ads wait for the next
  App Store build.** Pinning the app's native version was the correct fix
  for the crash, but it had a cost nobody would have chosen: it meant
  NOTHING could reach the family's phones until a new build existed, and
  that build is stuck on a signing problem. Five versions of work —
  including the dice fix above — would have sat on a shelf.
  - So the ad code is behind a single switch, `src/game/adSdk.ts`, which
    is currently off. With it off the advertising library is not in the
    update at all, which is checked by building the bundle and searching
    it rather than by reasoning about it: zero occurrences.
  - Turning ads back on is two lines that must move together — restore
    the switch, and pin the native version again — and a test now fails
    if only one of them is done. That pairing is the thing that was
    missing when the app crashed.
  - Nothing about the ad rules changed: still one interstitial after
    every third finished game, still tagged as a child's request, still
    G-rated only. It is a delivery decision, not a policy one.

## v1.40.0 — 2026-08-25 · requested by David

### Added
- **A light, a dark and a tinted app icon**, so the iPhone Customize
  screen has all three instead of iOS inventing the missing ones by
  machine. All three are the Paper & Ink drawing David picked: two dice
  showing the same colour, on cream, with the six colours beneath.
  - There was an oddity worth recording: the OLD icon was already the
    dark one — a purple gradient left from before the game was redrawn —
    so it was the light version that had been missing all along, and the
    app it opened was cream.
  - Each variant is built differently on purpose, because Expo treats
    them differently: light is opaque and carries its own paper ground,
    dark is TRANSPARENT so iOS supplies the backdrop rather than doubling
    it, and tinted is greyscale on a light ground.
- **The Android icon matches now too.** It was still the old artwork on
  a pale blue ground, so the two platforms were shipping visibly
  different icons.
- The layers Apple's Icon Composer needs are kept in `assets/icon/layers`
  with a note on how to build the Liquid Glass version. A flat PNG cannot
  have Liquid Glass — the depth is rendered from layered artwork in a
  `.icon` bundle, and those are made in Icon Composer on a Mac.

### Fixed
- **Opening the app flashed white before anything else.** The native
  splash screen — the one iOS shows before a single line of the game has
  run — had no configuration at all, and `expo-splash-screen` was not
  even installed. So launching went white, then the near-black title
  card, then the cream game: two jarring jumps, and nobody chose the
  first one. The splash is now the same ink as the title card, carrying
  the Paper Ship mark, so the launch has one deliberate transition
  instead of two accidental ones.
- The splash also stops pointing at Expo's stock placeholder artwork —
  the grid-and-circles image every new project ships with, which was
  never replaced.

### Under the hood
- Two tests hold the native splash to the same colour as the title card
  and off the placeholder art, so the two cannot drift apart again.
- This is native configuration, so it arrives with the next build rather
  than over the air.


## v1.39.0 — 2026-08-24 · requested by David

### Changed
- **The Cups tab is a bracket now.** David said twice that Cups and the
  trophy count still looked identical, and he was right twice — because
  this was the first time either was actually RENDERED at the 21pt it is
  used at. A trophy and a medal are both "round object, outlined,
  centred" at that size, and both came out as a dark ink lozenge with a
  gold speck in it. So Cups is no longer another award: it is two
  contenders feeding into one line with a champion at the end — wide
  where a cup is tall, lines where a cup is a mass.
- **The trophy is a trophy again.** It was outlined in ink on every part
  and filled only in the bowl, which is why it read as a blob. The cup,
  stem and foot are all gold under one thin outline now.
- **Timber looks like wood.** Its rings came from a single sine, so they
  were all the same width and evenly spaced — a striped jumper. Ring
  spacing now varies across the face the way a real board's does, each
  ring is soft on one side and sharp on the other, and there is a knot
  with the grain bending round it.
- **Marble looks like stone.** Its veins were evenly spaced parallel
  curves and read as a contour map. They are now a fracture network that
  forks and wanders, running with the stone's bedding, and each vein
  swells and thins along its length instead of being one weight.

### Under the hood
- Both painters, and the icons, were rendered to an image and looked at
  before being changed. The icon was wrong twice for exactly the want of
  that.
- The die's shell texture clamps to the edge of each face instead of
  repeat-wrapping. A cube's faces show it once and never tile it, so
  repeat was bleeding the far edge of the pattern into every rim.
- A first attempt at guarding this asserted every pattern tiles, which
  three other skins failed — on a wrong premise, since nothing tiles
  them. Replaced rather than satisfied.


## v1.38.0 — 2026-08-24 · requested by David

### Fixed
- **You could swipe as fast as your thumb moved and free every colour in
  seconds.** David found it; it was mine, from v1.29.0. Rolling again
  without waiting was built so that a new swipe called the previous roll
  immediately — and "immediately" turned out to mean the very next frame.
  The test suite has been printing "hurried median 17ms" ever since,
  because it only ever checked that hurrying was FASTER than waiting, not
  that a roll still took long enough to be a roll. So one swipe both
  ended a roll and started the next, and the number of scoring rolls per
  second was set by how fast a person can tap.
- Dice must now genuinely roll for 650ms before a result can be read off
  them. Spamming a Classic game to a win takes about a minute instead of
  about three seconds.
- **Rolling again is still fast.** 650ms is well under the ~1450ms a roll
  takes to stop on its own, and a swipe inside that window is not thrown
  away — it is remembered and fires the instant the roll lands, exactly
  as before. Nothing about the dead-input feel David asked twice to be
  rid of has come back.

### Under the hood
- The floor applies to every path, not just the hurried one, so a
  feather-light tap that happened to settle in 200ms cannot become the
  new way to spam.
- The hurried-roll test is two-sided now. Three new tests state the bug
  in David's own terms — how many seconds it takes to clear the board by
  spamming — so the next regression is caught by the symptom rather than
  by the internals that happened to cause it this time.
- Two new tests run the ad code with no ad SDK present, which is the real
  shape of the builds already on the family's phones, proving it stays
  silent rather than only asserting it was written to.


## v1.37.0 — 2026-08-24 · requested by David

### Changed
- **The Cups tab is a medal now, not a trophy.** It was the same drawing
  as the trophy count, so one picture was answering two questions — a
  trophy on screen could mean "your trophies" or "go to Cups", and there
  was no way to tell which. A medal on a ribbon is the furthest thing
  from a cup that still means you won something, and the two silhouettes
  cannot be confused at tab size. Its face is a ring rather than the
  coin's sparkle, so it does not collide with the coin either.
- **The icons are coloured.** A leather Store bag, a wooden crate, a
  steel gear, a blue How-to-play, a white newspaper with a colour
  headline, and Ranks bars in bronze, silver and gold by height — which
  is what a ranking actually is. Every one keeps its ink outline, so
  they stay drawings rather than becoming flat blobs.
- **The Battle die shows the game's own colours.** Its three pips are
  real prisoner colours read from the palette itself, not copies, so the
  tab that starts a battle says what the game is about and cannot drift
  from what the dice show.
- The tab bar no longer tints its icons grey when unselected — the gold
  pill and the label weight already say which tab you are on, and the
  icons stay themselves.

### Under the hood
- Colours live in one new `ICON` block in the theme rather than being
  scattered through the drawings.
- The first blue chosen for How-to-play left the ink outline at 2.77:1
  against it and the mark unreadable; it was solved for rather than
  nudged, and eight new tests hold every fill to 3:1 for its outline and
  4.5:1 for anything reversed out of it.


## v1.36.0 — 2026-08-24 · requested by David

### Added
- **Advertising, for the 1.0 App Store release.** David asked for ads
  from launch rather than a later update, and accepted delaying the
  release to get them. One interstitial after every third finished
  game — no banners, no rewarded video, nothing mid-round.
  - Counted at the end of a game but shown on the way OUT of the result
    screen, so an ad can never land on top of the victory fanfare or an
    unlock reward.
  - Quitting a battle early does not count toward an ad, and a brand-new
    player gets three clean games before the first one.
  - An ad that has not loaded is skipped, never waited for.
- Every request is child-directed, non-personalised and capped at
  G-rated creative. The game asks for no tracking permission and touches
  no advertising identifier — which is what makes the App Store privacy
  answers true rather than merely filed.
- EU users get Google's own consent form before any ad is requested, and
  a consent failure means no ads at all rather than ads anyway.
- The real AdMob interstitial unit is configured, so this build serves
  live ads rather than Google's test ones.

### Under the hood
- `src/game/ads.ts` is the only file that touches the ad SDK, the way
  `gameCenter.ts` is for Game Center — so swapping networks, or removing
  ads, stays a one-file job.
- The SDK is required lazily rather than imported. Ads are native code
  but JavaScript ships over the air to binaries built before the SDK
  existed; a top-level import would crash every one of those installs.
  13 new tests cover the interval, the child-directed flags, and that
  nothing else in the game imports the SDK.


## v1.35.0 — 2026-08-24 · requested by David

### Changed
- **The golden trophy now sits beside the Trophies count on the Ranks
  screen**, matching the coin that already sits beside the Coins count
  two cards over.


## v1.34.0 — 2026-08-24 · requested by David

### Changed
- **The trophy symbol is golden.** The drawn trophy that counts your
  trophies — in the HUD, the Inventory, the ladder prices and the Cups
  tab — was a plain ink outline; its cup is now filled gold under the
  same outline, so the game's prize looks like one.
- **The coin looks like a struck coin.** The drawn coin gained a milled
  inset ring and an embossed sparkle stamped in its face, on top of the
  raised rim and highlight it already had — a coin now, not a gold dot.


## v1.33.0 — 2026-08-24 · requested by David

### Changed
- **The home screen background is solid now.** The new paper look shipped
  with the 3D board ghosting through a translucent wash behind the home
  and round-over screens; David asked for solid. They are full paper
  pages now — the board appears only during a round and in item
  previews.
- Because nothing shows it any more, the 3D scene also stops rendering
  behind those screens instead of burning battery invisibly, the same
  rule the menu pages have always had.


## v1.32.0 — 2026-08-24 · requested by David

### Changed
- **The whole interface is redrawn in "Paper & Ink".** David picked the
  direction from mockups (light mode only, no dark mode): white cards
  with clean ink outlines and hard offset shadows on a warm paper table,
  in place of the dark purple glass the game launched with. Every screen
  is converted — home, Store, Items, Cups, Ranks, News, Settings, the
  tutorial, the battle scoreboard and callouts, the round-over screens,
  the reward popup, the opponent-finding screen, the item preview and the
  2-player split screen.
- **The emoji icons are gone.** The tab bar's 🛒 🎒 ⚔️ 🏆 🏅, the top
  buttons and the price tags are now drawn icons, so navigation looks the
  same on every phone and stops reading as a 2010 game. Emoji stay only
  where they are content: arena and cup pictures, ladder tiers, tutorial
  art and news posts.
- **Everything readable was measured, not eyeballed.** All text on the new
  paper surfaces holds at least the 4.5:1 WCAG contrast floor — including
  the two grey ink tones, which were re-derived against the darkest paper
  they sit on rather than against white.
- The title card on launch stays ink-dark on purpose: it is the one brand
  moment, and the paper-ship mark is the light-on-dark variant.
- The colours of the game itself — the six prisoner colours, the dice
  faces, the battlefields — are untouched. This is a new outfit, not a
  new game.


## v1.31.0 — 2026-08-24 · requested by AJ (bug board)

### Fixed
- **In Ultimate, two soldiers could end up standing on the same spot.**
  Rescued figures line up along the bottom of the board, and each new
  rescue stood at position "number already rescued". Ultimate is the one
  mode where a figure can LEAVE that line — matching a rescued color sends
  it back to jail — and after that the line had a gap, the count pointed
  at a spot someone was already standing on, and the next rescue landed on
  top of them. A rescue now takes the first empty spot, so the gap gets
  filled and nobody shares. Fixed in single player and in 2-player split
  screen, which had the same flaw.

## v1.30.0 — 2026-08-24 · requested by David

### Fixed
- **The News tab was eighteen releases out of date.** Its newest post was
  v1.11.0, from 19 August, while the game was on v1.29.0 — so it was
  quietly telling players nothing had changed in five days, during which
  the game changed more than in the fortnight before. Ten catch-up posts
  written: the dice materials, the snowflakes, the tutorial, rolling again
  without waiting, the rebuilt battlefields, the themed hazards, and Game
  Center on its way.

### Added
- **News can now be written on the HQ board and appears in the game.**
  A new page at `/admin/news`: write a post, tick "Show in the game", and
  it is there the next time anyone opens the tab. No release needed.
- The bundled posts are the FLOOR, not the ceiling. The tab opens
  instantly on the posts the app shipped with — no spinner, no empty state
  — and fills in from the board afterwards. Offline, on a plane, on a
  fresh install, or if the site is down, a player sees the news the game
  came with and cannot tell anything was attempted.
- A fetched post replaces a bundled one with the same id, which is what
  makes a correction possible: fix the wording on the board and the fixed
  version reaches players without shipping anything.
- The last feed successfully read is kept on the device, so a cold start
  with no network still shows what the board said yesterday.

### Under the hood
- **No key of any kind is in the app.** The game reads a plain public URL
  on the website, and the website holds the database credentials. A token
  shipped inside an app is not a token — it is a string anybody can pull
  out of the binary. Drafts are filtered out server-side for the same
  reason: an unpublished post is not reachable by guessing a query string.
- Every failure path was written as a test first: no network, a 500, a
  reply that is not JSON, JSON of the wrong shape, an empty feed, and a
  single malformed post among good ones. That last one costs only itself.
  `fetchNews` never rejects — the screen calls it without a catch, and an
  unhandled rejection inside a popup is a red screen on a device.
- A test now checks the News tab has not fallen more than three minor
  versions behind the game, so this cannot silently happen again.
- Posts are ordered by the board's own order, then the bundle. Deliberately
  not sorted by date: the dates are free text so they read properly on
  every phone, and parsing them back to sort would invent a contract the
  person writing them never agreed to.

## v1.29.0 — 2026-08-24 · requested by David

### Changed
- **The hazards belong to their battlefield now.** Both were drawn
  identically everywhere: a green grassy sphere, and a blue pool inside a
  square of cut kerbstone. That is a castle lawn and a castle moat, and it
  was being placed in a rainforest and on an orbiting station alike — a
  grass hill on a space station, as David put it. They are the most
  looked-at things on the board after the dice, because they are what you
  are trying to roll around, so drawing them the same everywhere undid a
  good deal of the work of making the arenas different.
  - **Jungle** — a lake rather than a swimming pool. The giveaway was the
    square of cut stone running round the water; nothing in a rainforest
    has that. A low soft bank of earth instead, and the water is the
    green-brown of standing water under a canopy. The bump is a mossy
    hillock.
  - **Space Station** — no grass and no water anywhere. The bump is a
    metal bulkhead dome in the deck plating, and the pit is an open hatch
    onto the drop with a lit warning strip round it.
  - **Sunset Castle** — the same castle later in the day: grass gone
    blue-green as the light leaves it, water picking up the sky instead of
    staying noon-blue.
- **The words follow the picture.** The Hard hint and the splash callout
  said "pond" on every battlefield. They now name what is actually there —
  and on the station a die does not sink at all, it falls out: "Gone! A die
  fell through the hatch!"

### Under the hood
- The PHYSICS is untouched. Same sphere in the same place, same square
  hole in the floor, on every battlefield — Hard is Hard wherever you play
  it. A test enforces that the dressing carries no dimensions at all, only
  colours and finishes, because a hazard that behaved differently by arena
  would make choosing a battlefield a way of secretly choosing a
  difficulty. The Store sells battlefields.
- The splash callout reads the arena from a ref. It fires from a callback
  created on the first render, so reading the value directly would have
  announced every lake as the castle's pond.

## v1.28.0 — 2026-08-24 · requested by David

David sent a screenshot, which changed the diagnosis completely. Three
rounds of tuning the jungle had been spent on parts of it the camera
cannot see.

### Fixed
- **The boundary is logs lying DOWN now, not standing up.** The camera
  looks down at the arena, so an upright post presents its top and almost
  nothing else — eighty-eight of them read as a ring of sawn tree stumps,
  which is exactly what the screenshot showed. Heights, lean, overlap,
  timber shades: every property tuned over the last two releases was on
  the side of the log nobody can see from up there. It is a log-cabin wall
  now — four courses of long rails stacked along each run, with a stout
  post at each corner — because what a horizontal log shows a camera above
  is its LENGTH.
- **The bright green frame around the arena is gone.** The clearing was
  drawn with a green tint multiplied over an already-green texture, so it
  came out far more saturated than the tray floor beside it and the two
  met in a hard band. Same pixels, same colour, no seam.
- **The dark smudges are gone.** The worn-earth patches reached full
  brown against green, which on a screen reads as stains rather than as
  ground wearing thin. Rarer, softer, and capped at half strength, so a
  patch is always still recognisably the ground it is part of.

### Fixed — the arena preview lag
- **Switching battlefields showed you the previous one for a moment.** Every
  procedural texture is painted pixel by pixel in JavaScript, because React
  Native has no canvas — and the jungle floor alone takes 65 to 120ms on a
  desktop, several hundred on a phone. Each arena built its own inside
  `useMemo`, which caches only for the life of one component instance: every
  switch blocked the JavaScript thread long enough for the old frame to sit
  there, and returning to an arena already viewed paid the whole cost again.
- They are cached at module level now, built once per app run. Measured in
  the suite: **75ms to paint, 0.08ms for the next twenty**. The first view
  of an arena pays once; every view after it is free.
- The jungle asks for two textures from the same painting (the tray floor
  and the clearing, at different repeats), so the painted bytes are cached
  as well as the textures.

### Under the hood
- A test now checks each log actually points the way it is meant to. A
  cylinder's axis is +Y, so a rail has to be turned onto its side, and the
  Euler order that does it is easy to get wrong in a way that lays rails
  across the middle of the arena — nothing else here looked at rotation at
  all. It fails when the rotation is swapped.
- Four more guards on the new boundary: most of it lies down and exactly
  four posts stand, the courses stack without daylight, every rail reaches
  its corner posts, and the timber stands proud of the wall the dice
  actually bounce off.

## v1.27.0 — 2026-08-24 · requested by David

### Fixed
- **The jungle is green again.** The forest floor shipped in v1.25.0 had it
  backwards: brown earth everywhere, moss in patches, and leaf litter
  scattered thickly over the lot. David's word for it was garbage dump, and
  he was right — a rainforest clearing is overwhelmingly green, and a floor
  that is mostly dirt and debris reads as mud with rubbish on it at the
  size a phone draws it. Green ground is the base now, with bare earth
  showing through only where growth has worn thin, and about a fifth as
  many leaves, blended into the grass rather than stamped on top of it.
- **The arena border was being painted in stone.** The palisade logs were
  drawn with `MOSS_STONE` and `MOSS_STONE_DARK` — the two greens the temple
  ruins are built from — so eighty-eight posts of varying height stood
  around the arena in grey-green and never read as timber at all. They are
  wood now, five shades of it, picked per log.
- **And it was built like a heap rather than a wall.** Three things at
  once: heights ran from 0.86 to 1.36 of the wall, so the top edge was
  jagged; each post chose its lean independently, up to five degrees either
  way, so neighbours fell against each other; and the logs were narrower
  than half their spacing, so there was daylight between them. Now they
  overlap into a solid run, the whole rank leans together in a slow wave
  under two and a half degrees, and the tops vary by a quarter of the wall
  height instead of half. Every log also stands at least as tall as the
  invisible wall the dice bounce off — some used to be shorter, which made
  a die look like it had stopped against nothing.

### Under the hood
- The test guarding the palisade had only a LOWER bound on how much the
  tops vary, so "more ragged" always passed and the boundary drifted into a
  pile of sticks with the suite green. It is bounded at both ends now, and
  joined by four more: every log clears the wall, no two neighbours leave
  daylight, no post leans more than four degrees, and the logs are not
  painted with the temple's stone. All five fail on the old palisade.
- One of those tests was written wrong first and caught in the writing: it
  filed each log onto a wall by whichever coordinate was larger, which
  misfiles every log near a corner and silently compares posts on different
  walls. It keys off the coordinate pinned to the boundary instead.

## v1.26.0 — 2026-08-24 · requested by David

### Changed
- **Rolling again no longer waits at all.** This was asked for twice and
  the first version only half did it: a swipe mid-roll was remembered, but
  the roll was still not called until BOTH dice happened to be moving
  slowly and lying within about 20 degrees of flat. That wait is most of
  the wait. Median time from swiping to the roll being called has gone from
  **1483ms to 17ms** — one frame.
  - The wait existed for a real reason: reading a colour off a die balanced
    on an edge is picking one of two faces at random. That is solved now by
    SNAPPING the die onto the face it was already nearest instead of
    waiting for it to get there, so the colour counted is the colour shown.
  - A roll is still binding. It is counted, never cancelled — in Ultimate a
    matched colour sends a rescued prisoner back to jail, so a roll you can
    throw away mid-air is a rule you can opt out of. Hurrying reads the
    roll sooner; it cannot dodge it.
- **Frost is classic snowflakes.** The last attempt grew branches but still
  read as stars, and rendering it at ten times size showed exactly why: the
  one flake that happened to sit axis-aligned looked fine, and every
  rotated one had been shredded into disconnected stair-steps. A one-pixel
  arm cannot survive rotation on a 64-pixel grid when each pixel is either
  ink or not. The shape is supersampled now — sampled on a 4x4 grid inside
  every pixel — which holds the thin diagonal arms together. Six arms,
  three pairs of dendrites, a bar across each tip, a hexagonal heart.
- **The tab bar is gone after a game.** It was hidden for the battle and
  the countdown but left up over the victory, defeat and tie screens, so
  the tabs sat under a result and invited you into the Store from a match
  that had just finished. It is the home screen's bar now, and only the
  home screen's. Those screens keep their own PLAY AGAIN and HOME.

### Under the hood
- `isReadable` is deleted rather than left behind. It answered "has this
  die landed flat enough to read?", which is the question snapping makes
  moot, and a safety check that no longer guards anything is worse than no
  check at all.
- Two tests went with it and were replaced by the invariant that is now
  load-bearing: after a hurried call every die is lying flat, and snapping
  never changes which colour is up — checked over 400 orientations,
  including the awkward ones balanced on an edge and on a corner. If
  snapping could turn a die onto a different face, hurrying would be
  changing results rather than reading them sooner.
- One screen test matched an exact source line rather than behaviour and
  failed the moment the guard in front of the tab bar grew a second clause.
  It reads the guard now.

## v1.25.0 — 2026-08-24 · requested by David

### Changed
- **Frost is snowflakes now.** It was three needles crossed through a
  point — a six-armed asterisk, which is a star with nothing on it, and at
  a glance it read as a sparkle rather than as snow. A snowflake is
  six-fold symmetric with DENDRITES: shorter arms angled forward off each
  spine, longest near the middle and shortest near the tip. Those branches
  are the whole silhouette. Every flake gets its own size and its own spin
  so no two in view are the same one.
- **The jungle rolls on ground instead of on the castle's floor.** Jungle
  Clearing was using the castle's flagstone texture tinted green — laid
  slabs, grout and all. That is the surface the camera is centred on and
  the dice come to rest on, so of everything in the arena it was doing the
  most to make the jungle look like the castle repainted. It is a forest
  floor now: damp earth mottled at two scales, moss in patches with soft
  edges, and fallen leaves scattered where they fell, each one turned to
  its own angle with a darker midrib. The clearing around the tray gets it
  too — that was one flat green plane, 34 by 40, the biggest unbroken
  surface in the arena.

### Tutorial
- Slide 2 says **swipe** rather than flick. (The physics code still calls
  it a flick internally; this is the word a player reads.)
- Slide 3's heading is **"Match two colours to free a prisoner"**. It read
  "Two the same frees one", which needs you to already know what "two" and
  "one" refer to — on the page that teaches the only rule in the game.
- Slide 4 is **"It's a race"**.

### Under the hood
- The new floor is deterministic, unlike the flagstone it replaces, which
  used `Math.random` and so was different on every launch and could not be
  checked at all. It is measured instead: no row is dark enough to be a
  grout line, it meets itself no worse at the wrap than anywhere inside
  the tile, and it is identical between builds.
- The moss needed three octaves of noise. One octave is interpolated
  across an 8x8 grid, and the blend between cells leaves diamond and
  square corners on every patch — the moss came out looking like
  camouflage.
- Two frost tests were written that passed on nothing: they thresholded
  ink at a fixed brightness, and frost's shell is a very pale blue that
  fell on the ink side of it, so the whole texture counted as ink. The
  threshold comes from the painter's own tone range now. Both fail on the
  old asterisk.

## v1.24.0 — 2026-08-24 · requested by David

### Changed
- **Timber, Marble and Granite are smooth now.** All three picked their
  tone from a ladder of thresholds, so a whole 64x64 face was painted in
  five tones and every threshold crossing was a hard cliff — the blocky,
  staircased edges that made the wood read as corduroy and the marble as
  cut paper. They ramp between the same tones instead. Wood went from 5
  distinct tones to 63, marble 5 to 95, granite 7 to 69.
  - **Timber**: one continuous fade from pale early wood into the dark
    late-wood ring, and the fine grain fibres halved — at their old
    strength they chewed a ragged edge into every ring, which was most of
    what made the plank look coarse.
  - **Marble**: the vein and the halo it bleeds into the stone are one
    falloff rather than a sharp line inside a second hard band. That pair
    of edges was what made the veins look drawn on with a pen and a
    highlighter.
  - **Granite**: the flecks were jumping most of the full range per pixel,
    which at this size is television static rather than stone. They are a
    third of that now, over two smooth scales of mottling.
- **Silver is the silver version of Gold.** It was brushed — thousands of
  fine scratches running one way — deliberately a different SHAPE from
  gold so the two could never be one picture in two tints. David asked for
  them to match, so silver is a polished sweep of light now. It is still
  not gold repainted: silver is a harder, cooler mirror, so the bar of
  light is tighter and brighter and the catch off the far edge is
  stronger. Gold spreads its highlight; silver snaps it.

### Under the hood
- The rule that no two skins may share a pattern is deliberately overruled
  for these two, and the test that enforced it now says so. It still
  passes — they are separate painters with separate ids — but it passes on
  a technicality, and anyone tightening it to compare pixels needs to know
  gold and silver are meant to match.
- The granite test used to require 200 pixel-to-pixel jumps of more than
  25 tone, and granite obligingly produced 1258 of them. A guard written
  to protect one quality had quietly mandated the fault David was looking
  at. It now checks both ends: enough gentle flecks that granite is not
  fog, few enough harsh ones that it cannot go back to static.
- A new test counts how many distinct tones each material paints, which is
  the one number that separates a ramp from a staircase. It fails on the
  old painters.

## v1.23.0 — 2026-08-23 · requested by David

### Added
- **Game Center.** The Ranks page has had a "Not live yet" note on it since
  the beginning; it is live now. Trophies and battles won go onto two real
  leaderboards, ten achievements are reported as you earn them, and two
  buttons open Apple's own world-ranking and achievement screens. It uses
  the phone's Apple account, so there is still no login, no password and
  nothing personal stored by this game.
- The ten achievements: First Victory, Ten Battles, Fifty Battles, The Hard
  Way, Every Way to Play, one for each of the four arena unlocks (Sunset
  Castle, Jungle Clearing, Space Station, Midnight), and Collector for
  owning ten sets of dice. 500 points of Apple's 1000, leaving room for new
  achievements when new dice and arenas ship.

### Changed
- **Collector is ten sets, not every set.** It was going to be "own every
  set of dice", which quietly changes meaning every time a die is added —
  a moving finish line, worth less to whoever got there first. A fixed
  number means the same thing in five years. New dice get their own
  achievement out of the spare 500 points instead of stretching this one.
- **A save with a typed-in number stays off the shared board.** The trophy
  and coin codes set a count to whatever you type, which is right for
  looking at a locked arena on your own phone and wrong for a ranking that
  puts you above people who actually played. Such a save keeps every local
  reward, every unlock and every record, and simply does not post. Family
  tester mode does NOT count: it unlocks cosmetics and invents no number,
  so testing an arena never costs you your place.

### Under the hood
- Everything Game Center is told is a QUESTION ABOUT THE CURRENT SAVE
  ("does this player have ten sets?"), never an event ("a set was just
  bought"). Event-shaped reporting loses an achievement for good if the one
  moment it could fire happens offline; asking again after the next battle
  heals itself.
- A report is only remembered as sent once Apple has accepted it. Marking
  it at the point of sending looks equivalent and silently destroys the
  retry — a report lost to a dropped connection would be remembered as
  delivered and never tried again. That bug was written and then caught by
  a test that fails when it is reintroduced.
- Nothing outside `src/game/gameCenter.ts` imports the Game Center package,
  which still reports scores through `GKScore` — soft-deprecated by Apple
  in iOS 14. Replacing it is a one-file job.
- The achievement identifiers are checked in the test suite against the
  ones read back from Apple's own API. They are the one part of this that
  can never be fixed later: an identifier cannot be renamed or deleted once
  it has shipped, so a typo would be a dead achievement for the life of the
  app.
- The Game Center entitlement is set directly in `app.json` rather than
  through the package's config plugin, which Expo cannot resolve (no
  `app.plugin.js` at its root). All the plugin did was set that one key.

### Needs a new build
- This is the first change in a long while that an over-the-air update
  cannot deliver. Apple bakes entitlements into the binary, so Game Center
  does nothing until a new build reaches TestFlight. On the current build
  the code detects there is no Game Center and quietly does nothing.

## v1.22.0 — 2026-08-23 · requested by David

### Changed
- **The battlefields stop being the same building.** David said the themes
  all just looked like the castle in different colours, and he was right:
  every arena was four full-height box walls at the tray edge with a
  different ornament on top — merlons on one, light strips on another,
  cracked slabs on a third — and four round corner towers. The props
  differed (palms, solar panels, tiki parasols) but the SKYLINE did not,
  and a skyline is what you recognise a place by.
  - **Jungle Clearing** is now ringed by a log palisade driven into a low
    earth bank: 88 logs, every one a different height and lean, cut to a
    point, bound with vine lashings. The corners are buttress trees that
    flare into roots and carry a canopy well above the wall, instead of
    round towers with a cap.
  - **Space Station** is mostly open. The hull is knee-high now, and what
    stops the dice above it is a see-through containment field hung
    between emitter studs — so you look out across the deck rather than
    standing in a grey keep. The corner pylons are thin masts on small
    bases rather than towers.
- The physics boundary has not moved on either. The tray walls are the
  same invisible full-height boxes they always were; only what is drawn in
  front of them changed. The field panel spans the full height on purpose,
  so a die still visibly stops where it always did.
- The jungle's palisade lives in `src/arena/palisade.ts` as data rather
  than inside the component, so its shape can be measured. Nothing in this
  project can render a 3D scene to look at, which is exactly how a
  palisade could quietly become an even picket fence with every test still
  green. The suite now checks it has enough logs to be a palisade, that
  the tops are ragged rather than level, that some clear the wall the dice
  actually bounce off, and that it is identical between builds.

## v1.21.0 — 2026-08-23 · requested by David

### Added
- **How to play.** Six short pages: the six prisoners, how to throw, the
  one rule the whole game is built on (both dice the same frees that
  prisoner), that it is a race, the four modes, and what trophies and
  coins are for. It opens by itself the first time the game is ever
  launched, and after that it lives behind a ❓ next to the gear — because
  the person who most needs it is whoever gets handed the phone in six
  months.
- Each page has a picture, which for a game whose signal is COLOUR does
  more work than the words. If colourblind mode is on, those pictures wear
  the shapes too — teaching somebody the colours-only game when they have
  asked for shapes would be teaching a game they are not going to see.
- The words live in `src/game/tutorial.ts` rather than inside the screen,
  so the test suite can check them against the rules the game actually
  implements. A tutorial is the one part of a game that can be WRONG
  rather than broken: nothing crashes when it describes a rule that has
  changed, it just quietly misleads the one person who cannot tell. The
  suite now fails if a mode exists that the tutorial never mentions, if
  the matching rule stops being stated, or if the palette stops having six
  colours in it while a page says "six".
- Measured on an iPhone SE with the real layout engine: the page gets
  389pt and the Back / Let's play buttons keep their full height. A
  first-time player who could not reach the button that closes the
  tutorial would be stuck in it.

## v1.20.0 — 2026-08-23 · requested by David

### Added
- **Dice made of real materials.** Three new sets in the Store — Marble
  (500), Granite (550) and Silver (650) — and two existing sets rebuilt:
  - **Gold** was a flat yellow cube. It now has a sweep of light rolling
    across it like polished metal.
  - **Silver** is brushed rather than polished: thousands of fine
    scratches running one way, each catching the light differently.
  - **Marble** has veins that wander, each with the soft halo where the
    mineral bled into the stone — leaving that off is what makes marble
    look drawn on with a pen.
  - **Granite** is mottled rock under a scatter of quartz and mica flecks.
  - **Timber** has growth rings that bend and vary in spacing, instead of
    the even wavy bands it had, which read as a painted pattern.

### Changed
- Shell textures can now darken as well as tint. The dice are drawn unlit
  on purpose (two dice under real lights once rendered as different whites
  on a phone), so nothing on a shell gets a highlight or a shadow from the
  scene — it has to be painted in. Being able to go both ways from one ink
  colour is what lets gold have a bright band and the dark trough beside
  it. Every pattern written before this is untouched.
- Silver deliberately does not share gold's pattern. Two skins that are
  one picture in two tints is what made Frost and Starry indistinguishable,
  and the suite refuses it — so silver is a different SURFACE, not a
  different metal.

## v1.19.0 — 2026-08-23 · requested by David

### Changed
- **Tapping again while the dice are still rolling now speeds the roll up
  instead of just queueing behind it.** The moment both dice are down and
  lying flat, the roll is called and the next throw goes out — measured
  over 240 rolls per difficulty, tap-to-tap drops from about 1.5s to about
  1.25s, and the slow rolls (95th percentile) from 2.0s to 1.8s. The pause
  after a result is 60ms rather than 130ms when you have already tapped,
  because you have seen the result and are waiting.
- The roll is still binding. Hurrying it changes WHEN it is counted, never
  whether — a roll you could throw away mid-air would make Ultimate's
  "matching a rescued colour sends that prisoner back to jail" a rule you
  could opt out of by tapping.
- The safety is that a roll is only ever called early on dice that are
  down, slow, AND lying within about 20° of flat. A die balanced on an
  edge has two faces it could fall onto, and picking one would be a rigged
  roll rather than a fast one. Tested by throwing a die and checking it
  reads as unsettled one physics step in, while airborne.
- **"Moat" is now "pond"** in the splash message on Hard. The difficulty
  hint already said pond; this was the last place using the other word.

## v1.18.0 — 2026-08-23 · requested by David

### Changed
- **Coins are spent in the Store and nowhere else.** Previewing a Store
  die from your Inventory now says "In the Store for 300" and cannot be
  pressed, instead of quietly selling it to you. The Inventory is the
  cupboard: it should show what a die costs without putting a child one
  tap away from having spent 450 coins they meant to look at.
- Whether you can afford it is checked *after* where you are standing, not
  before — otherwise a rich player could buy from the cupboard and a poor
  one could not, which is the version of this bug that would have looked
  like it worked.
- **Buying closes the preview and shows the PURCHASED popup.** The button
  used to flip from "Buy for 300" to "Use this one" in place, so the
  biggest thing that happens in this game — spending coins you played for
  — passed with nothing to mark it. It gets the same moment as earning an
  unlock now, and the popup says to tap the die again to put it on.

## v1.17.1 — 2026-08-23 · requested by David

### Fixed
- **A preview now shows the item and nothing else.** The tab bar and the
  trophy and coin pills were already stepping aside for it, but the home
  screen itself was not — so the mode picker, the difficulty picker, the
  next-unlock line and the START button all stayed sitting across the very
  thing the preview existed to show. All of it goes away now; you get the
  battlefield, the item on it, its name, and the one button.
- The test for this asks the general question rather than listing the
  pieces that happened to be wrong: every part of the screen drawn on the
  home screen must be hidden during a preview. Adding a new control to the
  home screen and forgetting it now fails before it ships.

## v1.17.0 — 2026-08-21 · requested by David

### Changed
- **Every item opens as a preview now, and that is where you buy and equip
  it.** Tapping a card in the Store or the Inventory no longer changes
  anything — it puts that item out on the real battlefield at full size,
  with the buy or use button underneath. A 58pt thumbnail was never enough
  to choose from, and it was certainly not enough to tell Frost from
  Starry.
- The preview is not a picture of the game, it IS the game: the board is
  already on screen, so opening a preview steps the menu aside and swaps
  the previewed dice or battlefield into the scene you were already
  looking at. Nothing is drawn twice, so nothing can disagree with the
  table. Locked items open too — seeing the battlefield you are saving for
  is the reason a locked card is shown at all.
- The button says one of five things and only two of them can be pressed:
  use it, buy it, or how many coins or trophies you still need. Coins and
  trophies stay separate on purpose — one means keep saving, the other
  means keep playing, and telling a five-year-old the wrong one is worse
  than saying nothing.
- **New wording for the dice in the Store**, which used to talk only about
  how coins are earned and never about the dice themselves.
- **The colourblind setting keeps its shape icon when it is off.** It used
  to swap to a blank white square, which read as a second empty checkbox
  beside the real one — and a setting about shapes losing its shape is the
  one state where the icon has nothing to say.

### Fixed
- A dice skin that was locked again (after family tester mode went off)
  drew as ivory wearing the locked skin's pattern. The board took the
  shell colour from a resolver that falls back and the pattern straight
  from the stored id, which does not. One resolved skin now feeds both.

### Caught before release
Both of these were found by testing the preview rather than by playing it,
and neither would have been obvious until somebody hit it:
- **A tap on the see-through middle of a preview started a real battle.**
  The menu pages used to be opaque and swallowed every touch; a preview
  takes that away on purpose, and the throw gesture underneath had no idea
  a preview was open. It now refuses the touch outright, and a preview is
  closed by anything that moves the game off the home screen — otherwise
  its buy button would have stayed live on top of the match.
- **"3 more trophies to go" could not be read.** That button was a white
  wash over the live board with white text on it, which on the sunlit
  castle floor came out at 1.65:1. It is dark-backed now, like the title
  and the hint, and reads at better than 15:1 on every battlefield.

## v1.16.1 — 2026-08-21 · requested by David

### Fixed
- **Every price now shows the drawn gold coin.** The HUD had been drawing
  its own coin for a while — three circles, guaranteed gold — while every
  price tag in the Store and the Inventory still printed the coin emoji,
  which renders silver on some phones and a flat disc on others. The same
  currency wore two different faces one tab apart. Prices, Your Records and
  the Settings message all use the drawn one now, through a single
  `CoinLabel` so there is only one way to show coins.
- **The Inventory lists dice cheapest first.** It was reading the raw list
  in the order the dice were written down, and the Store prices were typed
  out of sequence — 250, 300, 450, 400, 350 — so a 450-coin die sat above a
  350-coin one. Trophy dice come first, cheapest up, then the coin dice,
  cheapest up. The Store already sorted its own shelf; the Inventory never
  did. The tests now pin both, and that every die is still listed exactly
  once after sorting.

## v1.16.0 — 2026-08-21 · requested by David

### Changed
- **MONEY is gone; the coin code is now "X COIN".** Type `500 COIN` and
  you have exactly 500 coins — the same way `500 TROPHY` sets the trophy
  count. The word can go either side of the number (`COIN 500` works too),
  and case and spacing do not matter.
- Setting rather than adding is the point: the old code only ever handed
  over another 10,000, so once you were rich there was no way back down to
  see how the Store looks to a player who is not. Now there is.
- Coins stop at 999,999 — past that the number stops fitting the pill in
  the corner. Anything you already bought stays bought, even if you set
  yourself to zero.

## v1.15.1 — 2026-08-21 · requested by David

### Fixed
- **The Settings rows no longer run to the edges of the panel.** They had
  no horizontal inset at all, so every slider, toggle and button pressed
  against the rounded border while the title sat neatly inside it. All of
  it now shares the title's inset, including the version line — which sits
  outside the scrolling area and so needed telling separately.
- Narrowing the sliders is safe because each reads its live width and
  screen position when it lays out, rather than assuming either, so the
  touch maths follows the new size. The test suite now asserts those two
  reads still exist: losing them is what would make this break quietly
  later rather than loudly now.

## v1.15.0 — 2026-08-20 · requested by David

### Changed
- **Settings and News have left the bottom bar.** They are two small icon
  buttons at the top right of the home screen now, level with the trophy
  and coin pills. Neither is somewhere you go during play, so neither was
  earning its place among the things you move between constantly.
- **The bar is five tabs**: Store, Items, Battle, Cups, Ranks — Battle dead
  centre. Five cells leave about 75pt each on a small phone where seven
  left 53, so the labels go back up to a readable size.
- **Settings and News open as popups over the game**, dimmed but still
  visible behind, so it is obvious you have not gone anywhere. Two ways
  out: the ✕, and tapping the dim.

### Fixed before release
Two bugs were caught by the test agent before this shipped, both flexbox
arithmetic that the typechecker and 247 existing tests all passed happily:
- **The Settings popup rendered its whole body at zero height** — every
  slider, the toggle, the code box and the Report a Bug button, gone. A
  `flex: 1` scrolling area means "grow into space my parent proves it
  has", and a panel capped by `maxHeight` with no height of its own can
  never prove any.
- **The News popup clipped its older entries** with no way to scroll to
  them, and would have quietly lost one more with every entry added.
- Notably this is the OPPOSITE of the right answer three releases ago,
  when the same two properties were swapped the other way. What changed is
  whether the parent's height is known.

### Added
- **A test suite that runs the real layout engine.** Everything else here
  reads the source as text, which is why neither bug above was caught —
  a regex can see that a style exists, never what it resolves to. The new
  suite builds the actual popup trees in Yoga (the same algorithm React
  Native ships) and asserts the scrolling area comes out with real height,
  in the same spirit as the physics suite running real cannon-es.

## v1.14.2 — 2026-08-20 · requested by David

### Changed
- **The scroll bar in Settings is hidden again.** It draws over the
  right-hand edge of whatever it passes, and on a page of sliders and
  toggles that means sitting on top of the controls.
- The rubber-band bounce stays, which is the part that actually tells you
  the page can move. It was the missing bounce, not the missing bar, that
  made this page feel like a dead end back in v1.13.5 — and the page no
  longer runs underneath the tab bar, so there is nothing hidden down
  there for an indicator to hint at.

## v1.14.1 — 2026-08-20 · requested by David

### Fixed
- **The bottom of Ranks, Items and Settings is reachable again.** The tab
  bar was drawn ON TOP of every page, which left each page responsible for
  remembering to pad around it. Store, Inventory and Leaderboard used a
  flat 24pt with no allowance at all, so the bar sat over the last stretch
  of those pages and you could not scroll past it.
- **The bar is now its own section of the screen.** Every menu page ends
  where the bar begins, rather than running underneath it and hoping. That
  turns "remember to leave room" into something that cannot go wrong: there
  is no room down there for a page to lose. A page's own bottom padding is
  breathing room again, not clearance.
- Settings, News and Cups had been padding by the bar's height themselves;
  that allowance is gone, since keeping it would now leave a dead strip the
  size of the bar at the bottom of each.

## v1.14.0 — 2026-08-20 · requested by David

All three of David's reports from a real iPhone 15 turned out to share one
cause: nothing in the app knew that modern iPhones reserve a strip at the
bottom of the screen for the home indicator — the bar you swipe up on.

### Fixed
- **The bottom row of tabs now fits.** It was drawn with a flat 18pt of
  padding against the 34pt an iPhone 15 needs, so the labels sat inside
  the home indicator strip. The bar reserves the real inset now, and each
  label holds one line regardless of the phone's text-size setting — seven
  cells across the narrowest iPhone is about 53pt each, and a player who
  has turned iOS text up should not be the one who breaks the row.
- **The version number in Settings is always visible.** It only appeared
  if you tapped the secret-code box: it was still inside the flex layout,
  the scrolling area was taking the space, and opening the keyboard
  squeezed the panel just enough to reveal it. It is now positioned
  absolutely, outside both the flex flow and the keyboard-avoiding view,
  anchored above the tab bar where nothing can move it.
- **A bug report can be abandoned without sending it.** The Cancel button
  existed but sat under the keyboard, because the box takes focus as the
  screen opens and the panel is centred. The panel lifts clear now, and
  tapping the dimmed area behind it closes it too. Taps inside the panel
  are ignored, so missing a button by a few points does not throw away
  what you typed.

### Fixed (found by the smoke test, not reported)
- **The Done button on Store, Inventory and Leaderboard never worked.**
  All three drew it underneath the tab bar, which is opaque and sits on
  top — so it was invisible, and a tap there hit whichever tab was over
  it. It has been removed rather than moved: the tab bar is the way out of
  these pages, as it already is on Settings and Cups. The unused `onClose`
  wiring went with it.
- The in-battle HUD's distance from the bottom edge was a hardcoded 34 —
  right on a Face ID iPhone only because that happens to be the inset, and
  34pt of wasted board on a phone with a home button. It is derived now.
- The report panel's keyboard lift is deterministic rather than settling
  over several layout passes; centring moved inside the keyboard-avoiding
  view, which is where it belongs when the view grows its own box.

## v1.13.5 — 2026-08-20 · requested by David

### Fixed
- **The Settings page now behaves like the scrolling page it is.** It has
  always scrolled, but two flags hid every sign of it: `bounces={false}`
  meant pulling at the page did nothing, and the scroll indicator was
  hidden, so there was no bar to say anything sat below the fold. A page
  taller than the phone read as a dead end — which is the real reason the
  version line at the bottom read as missing rather than as further down.
- Both cues are on now. The indicator fades away by itself when you stop,
  so it costs nothing at rest.

## v1.13.4 — 2026-08-20 · requested by David

### Fixed
- **The version number is back, and now actually visible.** v1.13.3 pinned
  it below the scrolling area, which was the right move but made it vanish
  outright.

  The cause was a flexbox default. `settingsScroll` carried
  `flexGrow: 1, flexShrink: 1` and no `flexBasis`, which leaves flexBasis
  at `auto` — and for a ScrollView, `auto` means it starts out as tall as
  ALL of its content, hundreds of points of sliders and sections. With
  nothing beneath it that never showed. The moment the version line became
  a sibling underneath, the scroll started from that enormous basis,
  claimed the whole panel, and pushed the line off the bottom.

  `flex: 1` sets flexBasis to 0, so the scroll takes only what is left
  after the pinned footer — which is the entire point of pinning one.
- A test now fails if that basis is ever lost again, verified by
  reintroducing the exact bug and watching it go red.

## v1.13.3 — 2026-08-20 · requested by David

### Fixed
- **The version number in Settings is now pinned in place**, below the
  scrolling area instead of inside it. v1.13.2 gave it more breathing room,
  which did not help: the real problem was that it was the last thing in a
  scrolling list, so it only appeared once you had scrolled all the way
  down — and `bounces={false}` gives no hint there is anything below the
  fold, so it read as cut off.
- As a fixed footer it is on screen at every phone height, rather than at
  whichever height it happened to be measured against. `flexShrink: 0`
  keeps a short screen from squeezing it away.

## v1.13.2 — 2026-08-20 · requested by David

### Fixed
- **The version number at the bottom of Settings was clipped.** The scroll
  area ended exactly where its last row did, so the final line sat flush
  against the edge — and `bounces={false}` meant you could not even drag it
  into view to see what was cut. There is room under it now.
- The padding sits on the scroll container rather than on the version line,
  so anything added below it later gets the same clearance instead of
  inheriting the same fault.

## v1.13.1 — 2026-08-20 · requested by David

### Fixed
- **The keyboard no longer covers the secret-code box.** Tapping it opened
  the keyboard straight over the thing you were typing into. The Settings
  page now shrinks by the keyboard's height and scrolls the box up into
  what is left, so you can see what you type.
- Two details that matter for it working on a real phone: the scroll waits
  for the keyboard to finish appearing rather than firing on tap — at tap
  time its height is not known yet, so the scroll lands short, and by a
  different amount depending on whether the autocorrect bar is showing. And
  the position is measured rather than assumed, so it keeps working if
  anything is ever added below the box.

## v1.13.0 — 2026-08-20 · requested by David

### Added
- **A new secret code: "500 TROPHY".** Any number followed by the word
  sets the trophy count to exactly that — `137 TROPHY` gives you 137. The
  word can go either side of the number, so `TROPHY 137` works too; a
  child typing a cheat code should not have to remember the order.
- It **sets** rather than adds, so it goes down as readily as up. Standing
  at a chosen rung of the ladder and seeing what is unlocked there is the
  point, and that needs both directions. Going down relocks things; the
  equipped dice and arena already fall back on their own when they are no
  longer owned.
- Crossing a tier shows the usual unlock popup, so the reward moment can be
  tested without grinding for it.
- Wins are deliberately left untouched. They are a record of what was
  actually played, and a cheat that rewrote history would make Your
  Records lie.
- Numbers past 99,999 are capped, and it says so rather than pretending.

## v1.12.2 — 2026-08-20 · requested by David

### Fixed
- **Difficulty now applies in 2-player split screen.** It never did: the
  split screen passed an empty courtyard regardless, so picking Hard and
  handing the phone over quietly put both players back on Easy. Difficulty
  in this game IS the obstacles you roll on rather than how the opponent
  plays, which is exactly why it carries to a human opponent unchanged.
  The chosen difficulty now rides across from the start screen the same
  way the mode already did, and both the button and each zone's scoreline
  name it.
- Both players roll on **one shared layout**. Obstacle positions are rolled
  at random, so generating them per zone would have put the hill — and on
  Hard the pond — somewhere different for each player. In a head-to-head on
  one table that is not variety, it is one player getting the easier
  courtyard.
- A rematch rebuilds each zone's physics world around the new obstacles.
  The scene builds its world once per mount, so without this the dice would
  have collided with the previous match's hill while the new one was drawn
  somewhere else.

### Changed
- **"Shapes on the dice" is now "Colorblind mode"** in Settings, and in the
  news entry that introduced it. It stopped being only about the dice when
  the shapes went onto the prisoners too, and naming the setting after what
  it is for makes it findable by someone who needs it.

## v1.12.1 — 2026-08-20 · requested by David (reported on the ideas board)

### Fixed
- **Sunset Castle now actually looks like sunset.** It was the day castle
  with seven colours swapped — roof, grass, hills, water, clouds and two
  umbrellas — and nothing else. It cost 100 trophies and then looked like
  the arena you already had.

  The reason it could never work: **lighting was global to the scene and
  identical for every arena.** A high white sun stayed overhead no matter
  which battlefield you picked, and no amount of repainting says "evening"
  underneath a midday sun.

  Lighting now belongs to the arena (`ArenaLighting` in
  `src/arena/arenas.tsx`). Sunset Castle gets a low amber sun raking in
  from one side, cool blue skylight filling the other, and less light
  overall — evening is darker as well as warmer. Because the lights are
  global they fall on the dice and the prisoners too, so the whole table
  changes hour, not just the scenery.

  On top of that: a real gradient sky dome (gold at the horizon through
  pink to deep indigo overhead), the sun itself sitting low behind the
  hills on the same side the light comes from, lit windows in the corner
  towers, and a dusk landscape — trees near silhouette, hills and meadow
  gone deep, mountains a dusty violet.

### Fixed (found while building the above)
- The sky gradient was writing linear-light values into a texture declared
  as sRGB, so the GPU decoded them a second time and the whole sky came out
  far too dark. Caught by a test comparing the stored bytes against the
  colours asked for.

## v1.12.0 — 2026-08-20 · requested by David

### Added
- **The version number now shows in Settings**, under Report a Bug — so
  when someone reports something, the release it came from is one look
  away rather than a guess.

### Fixed
- **Bug reports were stamped with the wrong version, and had been for
  eleven releases.** They sent `app.json`'s native version, which sat at
  1.0.0 since the first build — an over-the-air update cannot change it,
  and almost every release has been over-the-air. Reports now carry the
  game version from the bundle (right the moment an update lands) as
  well as the native build number.
- The version lives in `src/game/version.ts`, and `npm test` fails if it
  does not match the newest heading in this file — a release that forgets
  to move it cannot go out.

## v1.11.8 — 2026-08-20 · requested by David

### Fixed
- **The menu no longer moves when you pick a difficulty.** Easy's hint
  wraps to two lines where Medium's and Hard's fit on one, so the stakes
  line and everything under it shifted between taps — the same fault the
  mode rules had. Both now reserve their height.
- The next-unlock line is held to one line as well, since arena names
  differ in length and it sits above the whole picker.

## v1.11.7 — 2026-08-20 · requested by David

### Added
- **The studio mark, from the design handoff**, in all three places it
  belongs: the game's title card (reversed variant, since that card is
  near-black), the website header and footer, and the admin header —
  which was a 🛠️ emoji. The site also gets a favicon, which it never had.
- **Colourblind shapes now sit on the prisoners as well as the dice.**
  The move is matching a rolled colour to a PRISONER, so shapes on one
  side left the other half of that judgement on colour. Split screen
  gets them too.

### Changed
- The mark's geometry is the handoff's: a short front sail and a tall
  main sail, where the old one drew both the same height.
- **No Done button in Settings** — it is a tab now, so you leave by
  tapping another one.

## v1.11.6 — 2026-08-20 · requested by David

### Changed
- **Settings is a page of its own**, like every other tab. It was still
  opening as a translucent card over the home screen; it is now solid,
  full height, and matches Store, Cups, Items, Ranks and News. Done
  returns you to Battle.

## v1.11.5 — 2026-08-20 · requested by David

### Changed
- **Color War stands both sides along the bottom row** — yours on the
  left three spots, your opponent's on the right three. Theirs used to be
  paraded on the far battlement instead. Scores are now counted by colour
  rather than by where a figure stands, since the two share a row.
- **The Store and Inventory show the real dice.** They showed a flat
  colour square with an emoji on it — 🦓 on white for Zebra — which told
  you nothing about what you were buying. The picture is generated by the
  same painter that builds the 3D shell, so the shelf and the table
  cannot disagree.
- **Settings is a tab on the bottom bar**, and Battle sits dead centre of
  the seven. Settings still opens as a popup over the game rather than
  becoming a page of its own; the floating gear is gone, since the bar
  reaches the same place.

## v1.11.4 — 2026-08-20 · requested by David

### Added
- **RESET code** in Settings: forgets everything bought with coins so the
  Store can be walked through from scratch. Coins are deliberately NOT
  refunded — the point is to buy the items again. If the wiped skin was
  the equipped one, the loadout goes back to Ivory.

### Fixed
- **Family tester mode now covers the Store.** It opened the trophy
  ladder and the arenas but stopped at anything with a coin price, so a
  playtester still had to grind for half the dice. Nothing is bought by
  the code — the items simply become usable while it is on, and cost
  coins again the moment it goes off.

## v1.11.3 — 2026-08-20 · requested by David

### Fixed
- **The game-name bar across the top is gone.** It spanned the full width
  at y58 while the trophy and coin pills sit at y52 on the left, so the
  two ran into each other. The name was already on the launch card and
  again in the heading below it, so nothing is lost.
- The trophy and coin pills now show only on the home screen and the
  menus. They also appeared on the result screen, where the centred
  scoreboard would have collided with them the same way — that screen
  reports what you won in its own text.

## v1.11.2 — 2026-08-20 · requested by David

### Fixed
- **The trophies, coins, settings gear and bottom menu no longer show
  through the title card.** They carried a zIndex (30, 5 and 35) and the
  card carried none, so tree order counted for nothing and all four
  punched through it on launch.
- **Menu pages are solid.** They sat at 96% opacity, so the arena showed
  faintly behind the Store, Cups, Items, Ranks and News. Settings stays
  translucent on purpose — it is a popup over the game, not its own page.
- **The board stops rendering behind a menu** rather than running unseen.

### Changed
- **The coin icon is a drawn gold coin** instead of 🪙, which renders
  silver or flat depending on the phone.
- The studio name sits a little higher on the title card.

## v1.11.1 — 2026-08-20 · requested by David

### Fixed
- **The title card now comes before the loading, not after it.** The game
  was rendered on the very first render with the card drawn on top, so the
  GL canvas, physics world, audio players and four storage reads all ran
  before React could paint anything — the card arrived once the slow part
  was already over. The card renders alone now and the game mounts a beat
  later, underneath it.

### Added
- **A sound on the title card** — a rising note, once per launch. It waits
  for the saved volume settings first, so a muted phone stays muted.

## v1.11.0 — 2026-08-19 · requested by Marc and David

A bottom menu bar, tournaments, news, and a long list of fixes.

### Added
- **Bottom navigation.** Store, Leaderboard and Inventory were buttons on
  the home screen that opened modals. They are tabs now, alongside two new
  ones, on a fixed bar — the Clash Royale shape Marc asked for.
- **Cups.** Three knockout brackets against the AI roster: Courtyard Cup
  (free, 4 players), Castle Classic (50 coins, 4) and Grand Championship
  (150 coins, 8). Win every round to take the prize; one loss ends the run.
  Offline by design — real bracket play needs accounts and a server.
- **News tab.** What changed, in plain words, bundled with each update.
- **Title card on launch** with the game's name and Paper Ship Studio.
- **Opponent reveal** before each round — names shuffle, then the rival you
  actually face is shown.
- **Colourblind mode** (Settings): every colour also gets a shape.
- **All four modes in split screen**, not just Color Rush.
- **Sounds** for button presses and equipping an item.
- **Unlock and purchase popups**, both saying where to go to equip.
- **MONEY** code in Settings adds 10,000 coins for testing.

### Changed
- The app is **Dice Battles: Color Rush** everywhere now; the phone used to
  show the short name deliberately, and no longer does.
- **Classic → Color Rush**, **Standings → Leaderboard**, "wandering moat" →
  "pond".
- The **"❓ Mystery Arena"** placeholder is gone — every tier shows its real
  name from the start.
- **Rewards vary** within a band instead of paying a fixed number. An easy
  win is 10–20 coins. Losing still never costs coins.
- **The ladder starts closer**: the first reward cost 100 trophies, now 40,
  with gaps widening the whole way up. Ivory Dice joins it at 0.
- **Color War** splits the jail into sides — your three on the left.
- Your Records gained the trophy count and wins by mode.

### Fixed
- **The dice now follow your finger.** A flick that ended with a moment's
  hesitation was read as a tap, because the throw used a whole-gesture
  average; it measures the last 90ms now.
- **Skirmish figures no longer stand inside the corner towers.**
- **The volume sliders** stopped jumping about and no longer hang off the
  edge of the panel.
- **The scoreboard** no longer sits on top of the prisoners.
- **The mode picker** stopped jumping when Color War is selected.
- **Starry and Frost** were the same picture in two colours; Frost is ice
  crystals now, and Starry's stars were blobs rather than stars.
- **Bubbles** looks like bubbles rather than polka dots.
- Coins and trophies no longer collide with the settings gear in the menus.
- Website: passwords have a Show button, and long words wrap instead of
  running out through the side of their card.


Every published update gets a version here, with **who asked for it**, so
any change can be traced back and rolled back on request.

Versions are for the over-the-air updates players actually receive. The
native build they run is listed separately — a new native build is only
needed when native code changes (ads SDK, in-app purchases, networking).

**Who's who:** David Sutton owns the game and made every request up to
v1.4.0. From **v1.5.0 onward, Marc (David's son)** is directing the work.

To roll back: every version below maps to a git commit on
`claude/game-development-51x4zl`. Ask for a version number and it can be
restored.

---

## v1.10.1 — 2026-08-19 · *requested by David*

Native build: 1.0.0 (build 5)

- **A prisoner sent back to jail mid-rescue no longer rockets off the
  top of the screen.** In Ultimate mode a rescued prisoner can be
  matched again and sent straight back while still in the air. Each leap
  arcs 3.4 above wherever the figure IS, so the second one stacked on top
  of the first and threw the figure to y 6.2 — brushing the invisible
  ceiling at 6.5 and well outside the camera's framing. A leap now only
  gets whatever headroom is left below an apex of 4.6, so interrupting
  one can never send a figure higher than an ordinary leap does. Ordinary
  leaps are untouched: still 4.0.
- A leap can no longer be handed a nonsense time by the render clock. If
  a backgrounded app or a re-mounted canvas produced a negative or wild
  value, the smoothstep turned it into a figure flung far outside the
  arena; the position is now clamped to the two ends of the leap.
- 103 tests now (9 new), including one that walks the whole flight path
  and asserts a figure never dips into the dice while crossing the tray —
  interrupted at any of twenty moments, in either direction.
- What the screenshot showed is most likely the animation working
  normally: an ordinary leap clears the dice by 2.5 units, but from the
  near-top-down camera a figure passing overhead sits right on top of
  them on screen. That is not a collision, and this release does not
  claim to have fixed it — see the note on the board.

## v1.10.0 — 2026-08-19 · *requested by David*

Native build: 1.0.0 (build 5)

- **🐞 Report a Bug**, in Settings. One box, one Send button — your
  device, OS, and app version are attached automatically so nobody has
  to type them. A report lands straight on the work board as an
  already-approved bug, the same way a repair reported in the HQ does,
  so it can be looked at without waiting on anyone's approval.
- This is the game's first network call outside its own update
  mechanism — the privacy policy was rewritten in this same update to
  say exactly that, before it shipped rather than after: what a bug
  report sends, that it only sends when you tap Send, and that nothing
  in one can be tied back to a person unless you put your name in the
  message yourself.
- 94 tests now (6 new) covering what a report is allowed to say — too
  short is rejected, too long is capped rather than dropped, and the
  title shown on the board never cuts a message off mid-word.

## The family settled two votes — 2026-08-17 · *requested by David*

- **Company name: Paper Ship Studio.** Settled by family vote over Sutton
  & Sons Studio, Good Noise Studio, Three Suttons Studio and Wild Table
  Studio. The website now names it as who makes the game, alongside
  David Sutton as the actual legal party — no company is incorporated
  yet, so the legal pages still name him, with Paper Ship Studio
  introduced as the name he makes it under.
- **App icon: Perfect Match** — two dice, both landed on red, the six
  game colours along the bottom. Settled over Colour Cube, Crossed
  Swords and Colour Rush. `assets/icon.png` is updated and committed,
  but an app icon is baked into the compiled app rather than delivered
  over the air, so it will not reach a phone until the next native
  build. That build is deliberately being held: Apple only reviews one
  TestFlight build per version at a time, and build 5 — the one Marc and
  AJ are waiting on — is still in that queue. Shipping the icon now
  would mean expiring build 5 and restarting their wait from zero, so
  the icon goes out in whichever build follows once build 5 clears.

## HQ voting — 2026-08-17 · *requested by David*

Not a game change.

- **🗳️ Vote** in the HQ. Where the ideas board is one person wanting
  something and David saying yes or no, this is for questions with more
  than one good answer — everybody votes, David settles it. Votes are
  open, not secret: you can see who picked what, which is the point.
- Claude raises the questions and reads the result, and deliberately
  cannot vote or settle one.
- **First vote up: four app icons** — Perfect Match, Colour Cube, Crossed
  Swords, Colour Rush. Each is shown large and again at 56px, because the
  small one is the honest test for an icon.

## Website and HQ — 2026-08-17 · *requested by David*

Not a game change — the game itself is untouched, and still has no web
build target.

- **A public website** in `hq/`: what the game is, plus the Privacy
  Policy, Terms of Use and Support pages Apple requires live URLs for.
  The privacy policy says the true thing — the game collects nothing —
  and commits to being rewritten *before* anything like ads ships.
- **A private HQ** at `/hq` for the family: put up ideas, David approves
  or parks them, approved ones get sorted into phases, and that is the
  timeline. Sign-in is a link emailed to invited addresses only — no
  passwords, which matters when half the team are children.
- **The approved list is the work queue.** Claude reads it, builds the
  top item, and marks it shipped with the version it went out in, so the
  board and this changelog always agree. Claude cannot approve anything.
- Deliberately built on personal accounts, never the employer-linked
  Supabase or Vercel accounts that were already connected.

## App Store setup — 2026-08-17 · *requested by David*

Not a game change — nothing players have installed is different.

- The game is registered with Apple as **Dice Battles: Color Rush**.
  Plain "Dice Battles" was already taken by another app, and David picked
  the new name from a list of options.
- The name under the icon on the phone is unchanged: **Dice Battles**.
  Apple only requires the *listing* name to be unique, so the two are
  deliberately different.
- App Store Connect ID `6802287913`, SKU `DICEBATTLES001`. The bundle ID
  did not change, so no signing or code changes were needed.
- Build 1.0.0 (2) was uploaded to TestFlight — the first time the game has
  reached Apple rather than Expo Go.

## v1.9.0 — 2026-08-17 · *requested by Marc*

Native build: 1.0.0 (build 1)

- **🔊 Volume sliders.** Settings had three ON/OFF switches; it now has four
  sliders — Everything, Sound effects, Music and Announcer — each from OFF
  to 100%. "Everything" scales the other three, so one drag quietens the
  whole game without losing the balance you set underneath it.
- All the way down is genuinely off: a muted channel loads nothing, plays
  nothing, and the music loop is paused rather than played silently.
- Move the music slider mid-battle and the loop follows it immediately —
  it does not wait for the next track or restart the one playing.
- Anyone who had a sound switched off before this update keeps it off; the
  old switches become the two ends of the new sliders.
- The sliders are drawn in the game's own code rather than pulled from a
  package with native code in it, so they reach players as an ordinary
  update instead of waiting for a new App Store build.
- Settings scrolls if the panel is taller than the phone, with Done pinned
  so it is always reachable.

## v1.8.0 — 2026-08-17 · *requested by Marc*

Native build: 1.0.0 (build 1)

- **🪙 Coins.** Earned every battle — 20/40/75 for a win on
  Easy/Medium/Hard, and 5/10/15 even for a loss, so a losing streak still
  builds toward something. Coins only ever go up; trophies remain the
  thing that rises and falls with your rank.
- **🛒 Store.** Spend coins on five new PATTERNED dice: Zebra, Bubbles,
  Starry, Timber and Frost, drawn with generated stripe/spot/star/grain
  textures. Patterns paint the shell only — the six face colours are
  untouched, and the suite checks each pattern colour stays clear of all
  six so a face can never be crowded.
- **🏅 Standings.** Your league on the trophy ladder, your record per
  difficulty, coins, and the full ladder with your position marked.
- Real-money purchases and world rankings are shown as not-yet-available
  rather than faked. Both need the app installed properly (not through
  Expo Go) plus, for money, the App Store payment setup.

## v1.7.1 — 2026-08-17 · *requested by Marc*

Native build: 1.0.0 (build 1)

- Skirmish rules said "before Sir Rollsalot", who is only one of eight
  opponents. Now reads "before your opponent".
- The Battlefields section of the Inventory has a description, like the
  Dice section does: it explains that every battlefield plays the same and
  that hazards come from the difficulty, not the arena.

## v1.7.0 — 2026-08-17 · *requested by Marc*

Native build: 1.0.0 (build 1)

- **Freed prisoners no longer run off the sides of the screen.** The
  retreat row was 6.6 units wide and framed by the figures' centres, so
  the outermost two hung over the edge. The row is narrower now and the
  camera frames the figures by their EDGES.
- **Nothing stands on top of the freed prisoners any more.** The parasols
  sat directly over the figures at x ±2.4 with a canopy wide enough to
  swallow them, and the pool rim clipped the outermost one. Posts now
  flank the row from further out and back, and the pool moved clear.
- All three battlefields (Castle, Jungle, Space) now read the retreat
  positions from one shared source instead of repeating the numbers,
  which is what let them drift out of alignment in the first place.

## v1.6.0 — 2026-08-17 · *requested by Marc*

Native build: 1.0.0 (build 1)

- **No gendered language.** Opponents are "your opponent" or "them"
  everywhere — the Color War callout, the Color War rules, and the Easy
  battlefield hint all referred to the opponent as "he"/"him".
- **Difficulty is the battlefield now, not the opponent's speed.** Every
  opponent rolls at the same human pace (2s per roll). Easy is a clear
  courtyard, Medium adds the hill, Hard adds the moat as well. Speed-based
  difficulty could not survive online play — a real opponent rolls at
  whatever pace they roll, so a difficulty built on their speed would mean
  nothing. Trophy stakes still scale with difficulty.

## v1.5.2 — 2026-08-17 · *requested by Marc*

Native build: 1.0.0 (build 1)

- Home screen no longer scrolls when everything already fits — it used to
  rubber-band with nothing to scroll to. Scrolling still switches on
  automatically on smaller screens where the content genuinely overflows,
  so the START button stays reachable.
- Title reads **⚔️ DICE BATTLES ⚔️**, swords on both sides.

## v1.5.1 — 2026-08-17 · *requested by Marc*

Native build: 1.0.0 (build 1)

- Home screen button now reads just **🎒 INVENTORY**; the equipped
  battlefield name no longer trails after it.

## v1.5.0 — 2026-08-17 · *requested by Marc*

Native build: 1.0.0 (build 1)

- Versioning started. Each update from here carries a version number and
  a note of who requested it, so changes can be rolled back individually.
- Two-player button renamed from "Pass & Play" to **"Split Screen"** — it
  was never turn-based; both players roll simultaneously on one phone.

## v1.4.0 — 2026-08-17 · *requested by David*

Native build: 1.0.0 (build 1)

- **Dice feel restored to the original.** Physics had drifted a long way
  while chasing shorter rolls: 2.5× the linear damping, 4× the angular
  damping, more friction, less bounce, plus a "settle assist" that bled
  speed off dice mid-roll and a throw that teleported them to a fixed
  spot. Reverted to the original values and the original throw — dice are
  thrown from wherever they lie, and nothing touches them while they roll.
- Kept from the rework: flick throws fire on release so they carry your
  hand's speed and direction, and a roll is called the moment the dice are
  still.
- Trade-off, deliberate: median roll ~1.5s rather than ~1.0s.
- **Moat fixes.** A drowned die no longer gets frozen mid-bounce after
  being fished out, is placed back gently instead of dropped, and can only
  be swallowed once per roll (it used to be knocked back in repeatedly,
  stretching rolls past nine seconds).

## v1.3.0 — 2026-08-17 · *requested by David*

- **🎒 Inventory** menu: equip battlefields and dice colours in one place,
  with locked items shown alongside their trophy price.
- **Dice skins**: Ivory, Gold, Mint, Bubblegum, Midnight. Skins colour the
  die shell only — the six face colours never change, so nothing bought
  can affect how a roll reads.
- Trophy ladder now alternates arenas and dice: Gold 100, Sunset 250,
  Mint 325, Jungle 400, Bubblegum 475, Treasure 550, Mystery 700,
  Midnight 850.
- The battlefield you last used is remembered between launches.

## v1.2.0 — 2026-08-16 · *requested by David*

- **Play Again / Home buttons** after every round, in both solo and
  split screen. A stray tap can no longer start a fresh round.
- Hill and moat can never overlap on Hard.

## v1.1.0 — 2026-08-16 · *requested by David*

- **Jungle Clearing** and **Space Station** arenas; the Mystery Arena at
  700 🏆 is real and keeps its identity secret until earned.
- **Family tester code** in Settings unlocks everything for playtesting.
- Test suite added (57 tests) plus an automatic check after every change.

## v1.0.0 — 2026-08-16 · *requested by David*

First TestFlight build. Four game modes, two-player split screen, trophy
ladder, AI roster, recorded audio and announcer, obstacles per difficulty.
