# Where things stand

A map of the project as it actually is, so a session can get oriented in
one read instead of reconstructing it from conversation history. Keep it
current — a stale map is worse than none. `AGENTS.md` holds the *rules*;
this holds the *facts*.

Last updated: 4 November 2026.

## The two things being built

| | The game | The website + admin |
|---|---|---|
| Where | repo root (`src/`, `assets/`) | `hq/` |
| What | Expo / React Native, iOS-first | Next.js 16 on Vercel |
| Ships via | EAS Build + EAS Update (OTA) | `npx vercel deploy --prod` from `hq/` |
| Live at | TestFlight (build 5, approved) | https://papershipstudio.com |

Metro is told to ignore `hq/`. The game never imports from it.

### Deploying the website — read this before changing Vercel's Git settings

**`main` does not contain `hq/`.** The whole website — public site and
admin — lives only on `claude/game-development-51x4zl`, which is ~84
commits ahead of `main`. PR #1 has never been merged.

So if the Vercel GitHub app is ever connected, its **Production Branch
must be set to `claude/game-development-51x4zl`**, not `main`, and Root
Directory to `hq`. Pointing it at `main` builds a repo with no Next.js
app in it and takes the live site down.

The cleaner long-term fix is to merge PR #1 so `main` is the truth
again — that is David's call, not something to do unasked.

**A fresh container has no `hq/.vercel/` link** (it is gitignored). A
plain `npx vercel deploy --prod` from `hq/` then does NOT fail: it
quietly creates a NEW Vercel project named `hq` and deploys there,
leaving the live site untouched. That happened on 18 Oct 2026 (project
`hq`, `prj_OBirL7Po9…`, created by mistake). Link first, every time:
`npx vercel link --yes --project dice-battles-hq --scope suttonsteam`,
then deploy. `link` also writes `hq/.env.local`; it is gitignored, but
delete it after the deploy. Production is aliased to
https://papershipstudio.com.

As of 19 Aug 2026 the Vercel personal token in use had expired (`404
User not found`) and the Vercel MCP connector could see the team but no
projects, so neither could deploy.

## Live URLs

- **papershipstudio.com** — public site (Home, Apps, the Dice Battles app
  page, Support, Privacy, Terms)
- **papershipstudio.com/admin** — private board. Login-gated, unlinked
  from public navigation. Was `/hq` until 18 Aug 2026.
- **dice-battles-hq.vercel.app** — the same deployment, original domain,
  still works

## Accounts and who owns what

All on David's personal accounts. Never employer-linked.

- **Vercel** — team `suttonsteam` ("Paper Ship Studio"), project
  `dice-battles-hq` (`prj_1i6PYVBjBnspKmWTLBsISG56LwRd`)
- **Supabase** — project `eqdbvpnckriscvzalwix`
- **Cloudflare** — owns `papershipstudio.com` DNS and inbound email
  routing. Account `57184310defde48386d397cef060b993`, zone
  `f2da252289d9e70c3e3380ac8fbe72d8`
- **Apple** — App Store Connect app `6802287913`, SKU `DICEBATTLES001`,
  bundle `com.dmsutton.dicebattles`, team `K3N9FG8NKD`
- **GitHub** — `dmsutton-maker/Dice-battles-`, branch
  `claude/game-development-51x4zl`. **Public repo — no secrets, ever.**

## Email

- **Inbound works.** `hello@`, `support@` → dmsutton@gmail.com via
  Cloudflare Email Routing. `aj@` is configured but blocked until AJ
  confirms his destination address.
- **Outbound does not exist yet.** Cloudflare only forwards; it cannot
  send. Support ticket replies save and display but are not emailed until
  a `RESEND_API_KEY` is set in the Vercel project. The code already
  handles both cases and says honestly which happened.

## The admin, page by page

`/admin` · Ideas board — bugs and features, per app, with priority and dates
`/admin/vote` · Family votes on open questions
`/admin/content` · Every editable word on the public site
`/admin/schedule`, `/admin/timeline` · Dated and phased work
`/admin/people` · Who can sign in; change passwords and email addresses
`/admin/support` · Support tickets, with draft-and-approve replies
`/admin/automation` · What runs on its own, and what it has actually done
`/admin/activity` · Full history

## The game's look — Game Night (since v1.184.0, 9 Dec 2026)

v1.184.0 went out as update group `b237dc0a`, v1.185.0 (the fixes below
and the free chest) as `24498313`, v1.186.0 (the chest's midnight) as
`fcb33105`, v1.187.0 (the 3D chest) as `4ff3cfc4`, v1.188.0 (every
player-facing sentence reworded: contractions, no long dashes, American
usage; the restore button is "Restore purchases") as `067e6d7b`,
v1.189.0 (the lettering, the score-sheet Records, trimmed menus, the
pause and walk-out cheats closed, ladder items kept, split-screen
touches) as `6972db7b`, v1.190.0 (no white card behind the studio's
logo on the loading screen; the reversed ship) as `a6841369`, v1.191.0
(split screen: v1.189.0's one-handler touch code threw nothing on a
clean tap on a phone, because the plain view over each 3D canvas was
flattened away and the canvas's own touch layer took the touch; fixed
with `collapsable={false}`, the canvas's `pointerEvents="none"` and
walking `changedTouches`) as `f2398e3a`, all runtime 4.0.0. A plain
`<View style={absoluteFill} />` over a Canvas does NOT exist on a
phone: give it a handler or `collapsable={false}`. To go back to the
old look: `eas update:republish` of group `6149c83b` (v1.183.0).

David, 8 Dec 2026: "Make the UI look less AI and more like it was made by
a human." He chose direction A of three mock-ups
(https://claude.ai/artifact/183SpTEMKsp9hMdfELKYiA) and asked for the
equipped battlefield and dice behind the home screen and for every
existing icon to stay. It replaced Paper & Ink (v1.32.0, 24 Aug 2026:
cream ground, 2px ink outline, hard black shadow, burnt-orange button),
which is exactly the style he meant.

- **Where it is decided.** `src/ui/theme.ts` (colours, shapes, type, and
  the on-ground text styles `PAGE_TITLE`, `GROUND_SECTION`, `GROUND_NOTE`),
  `src/ui/Card.tsx` (a face and a lip in a darker shade of its own colour,
  `lipOf`), `src/ui/Icon.tsx` (unchanged: ink, for light backgrounds).
- **The rules of it.** Deep blue ground. Nothing outlined: a lip instead,
  never black. Cards white with dark text, so the icons keep working (the bottom bar
  is the one blue surface with icons on it, and draws their line white). The
  primary button green. Text written straight on the ground is
  `onGround` / `onGroundSoft`, never `ink`. A button that sits ON a white
  card is the pale `tile` colour, or it has no visible edge.
  `tests/look.test.ts` holds these.
- **v1.185.0, the same day, after David saw it on his phone:** the bottom
  bar is blue (icons unchanged, drawn in a white line there); the name is
  white with a black outline and no tilt; a tap on the board behind the
  menu no longer starts a battle (it did: see CHANGELOG).
- **The free chest** (v1.185.0; v1.186.0 made it one per NEW YORK DAY,
  turning at midnight there, David: "it should be from midnight est"):
  top of the Shop, 25 / 50 / 75 / 100 / 250 coins at 50 / 30 / 14 / 5 / 1
  in a hundred, three taps to open. Since v1.187.0 the chest is a 3D
  model drawn to six pictures (`tools/chest-art`, `assets/chest/`,
  `src/ui/ChestArt.tsx`), after David: "more 3d and less AI". `src/game/dailyChest.ts`, `src/demo/DailyChest.tsx`. Free by
  rule; the last-opened time is on the phone only.
- **The home screen is the board** (`src/demo/HomeMenu.tsx`): the live
  canvas draws behind the Battle tab at twenty frames a second on demand,
  the dice are set out in one of five arrangements
  (`src/game/menuScenes.ts`), drawn 1.5 times as big and with the picture
  slid down the screen (`menuCamera` in `cameraFit.ts`). All of that is
  undone for a preview or a battle.
- **Still the old paper colour: the native splash, the root view and the
  Android icon background.** They are in app.json, which is in the binary.
  `NATIVE_GROUND` in theme.ts is that colour, the launch card glides from
  it to blue, and three tests hold app.json to it. AT THE NEXT BUILD:
  change app.json's three `#fdf6ec` to `THEME.ground` and `NATIVE_GROUND`
  with them.
- **The lettering is Lilita One since v1.189.0** (10 Dec 2026), for
  anything at weight 800 or 900 and 13 points or more; sentences, the
  clock and small tags stay in the phone's font. `src/ui/gameFont.ts`
  loads it through `ExpoFontLoader`, looked up with
  `requireOptionalNativeModule` (never import `expo-font`: it throws at
  module scope); `src/ui/Text.tsx` is the game's Text and adds the font
  only once it has loaded; `src/ui/lettering.ts` is the rule. NOT YET
  SEEN ON A PHONE: if a phone shows the old font, the loader failed
  safely and the reason needs finding; `GAME_FONT_ON = false` turns it
  off. Records is a ruled score sheet, not stat tiles, and the menus no
  longer carry a sentence under every heading.
- **Not done yet.**
  The store screenshots: three of the six show the old menus and must be
  redone before the next App Store or Play submission
  (`tools/store-shots`). Nobody had seen v1.184.0 on a phone when it
  shipped; it was checked in a browser.
- **Looking at it.** `tools/screen-preview/look.tsx` draws every menu page
  and the common popups, one phone-sized picture each
  (`look-shoot.js`); `tools/arena-preview` with `?menu=pair` (or `stack`,
  `tipped`, `apart`, `diamonds`) draws the board as the home screen shows
  it, and that picture can be put behind the `home` frame with `Q=bg=`.

## The five unbuilt seasons: being BUILT (resumed 11 Dec 2026)

David, 10 Dec 2026: "Build every dice and arena for every season that
hasn't been built yet and use Fable 5.2 Ultracode", and an hour later:
"I want you to stop and pause all the dice and arena building at exactly
11:30 PM EST tonight". It was stopped at 11:30:00. On 11 Dec he said
"Continue working now", and the two workflows were started again against
the second working copy. **Nothing from it is published, and nothing is
to be until all twenty items are built, reviewed and wired in, the whole
suite passes, and David has seen the pictures.**

- **What is to be built:** Rumble & Rain, Shield & Scale, Wind & Wings,
  Bamboo & Blossom and Big Top & Boardwalk, two dice and two battlefields
  each, all specified in `docs/seasons-3-to-8.md`.
- **What existed at the pause: nothing finished.** After one hour four
  items were mid-build, none reviewed: Lighthouse Point (an early
  skeleton), Butterfly House (well along: tiled floor, glass walls, lily
  pool, flower bed, butterflies), and the Thunder and Butterfly dice
  (written and copied into the tree, not yet checked). The resumed
  builders were told to carry on from those. How far it has got since is
  in the commits of `season-build`, one checkpoint an hour or so.
- **Where it is:** commit `b80dc3f` on this branch is the snapshot. The
  commit after it puts `src`, `assets` and `tests` back to v1.191.0, so
  THIS checkout is the published game and passes its tests. The work
  itself is on the local branch `season-build`, checked out in a second
  working copy at `<scratchpad>/season-wt` with its own `node_modules`
  (the picture tools' `react-dom` and `react-native-web` are installed
  there and nowhere else).
- **Why a second working copy.** The build was started in this checkout
  and that was a mistake: every turn ends with the whole suite being run
  here, and a half-built battlefield fails it for hours. A season is
  built in the second copy and brought over when it is green.
- **The playbooks and tools** are in `tools/season-build/`: how to build
  one die and one battlefield, step by step, proven on Sugar & Snow; a
  tool that pictures a die rolling, landing and at rest (nothing in the
  repo could); the two workflow scripts that are running (`workflows/`,
  the resumed versions: they point at the second working copy, tell
  every builder that its shell starts in THIS checkout and must never
  work here, and tell the builders of the four items above that somebody
  was cut off partway). The playbooks still carry the scratch paths they
  were proven with; `prepare-season-tools.sh` copies them and re-points
  them at the second working copy (proved: a battlefield picture, a die
  sheet and a test file all ran from there).
- **If it stops again** (a new container, a limit): the work is in the
  latest commit of `season-build`. If the container is new and that
  branch is gone, the last copy that reached GitHub is whichever
  `season-build` commit this branch last recorded (see "Kept safe"
  below). `git worktree add <dir> -b season-build <that commit>`,
  `npm ci` there, then `npm i --no-save --legacy-peer-deps
  react-dom@19.1.0 react-native-web@0.19.13` there; run
  `prepare-season-tools.sh`; start the two workflows again against that
  copy with the finished items taken out of their lists.
- **Kept safe:** a scratch folder does not survive a new container, so
  at each checkpoint this branch records the tip of `season-build` with
  `git merge -s ours` (a merge that changes no file here) and is pushed.
  The season's commits are then on GitHub, reachable from this branch,
  while this checkout stays the published game.
- **To bring it home when it is done:** NOT with a merge. This branch
  already holds the season's commits (the first snapshot, then the
  recorded checkpoints) and deliberately none of their files, so a merge
  would say "already up to date" and bring nothing. Copy the finished
  tree over instead: `git checkout season-build -- src assets tests`
  (the season touches nothing else; check with `git diff --stat
  HEAD season-build`, and leave `tools/season-build` alone, which is
  newer here), then run everything here before committing. If a game
  update shipped from this branch in the meantime, merge this branch
  into `season-build` first so the season is built on top of it.
- **Decided without David, to tell him:** the month order (February
  Rumble & Rain, March Shield & Scale, April Wind & Wings, May Bamboo &
  Blossom, Big Top & Boardwalk in July, after Sun & Moon); no new sounds
  (no Bamboo "tok", no drum-roll); "armor" in the Knight blurb; tall
  landmarks fitted to what the camera shows; "reacts when a die lands"
  becomes a timed cycle.
- **Found on the way:** the Snow Globe's shop card draws its corner
  cottages and trees upside down (shipped; not yet fixed).

## Rumble & Rain: SHIPPED hidden in v1.194.0 (13 Dec 2026)

Season 3 for `2027-02`: Lighthouse Point, Thunder dice, Raindrop dice,
Rainforest Falls. Update group `7e65adf7-2b41-455f-880a-70895adaebdf`.
Hidden until 1 February (`tests/rumbleRain.test.ts`). David, 13 Dec: "The
dice look good and so does rainforest falls", and "I do not like how
lighthouse point looks, the water and the arena floor are not good".
Lighthouse Point's sea and floor were reworked (darker sea, worn
compass) and David said "It's good, put it in": v1.195.0, update group
`8d6b912c-101b-4ab1-ad8f-fe0d54313e6b`. March 2027 is the first month with nothing
built. The other four seasons stay paused on branch `season-build`
(scratchpad worktree `season-wt`); that branch also holds these four
items in an older form, so when work resumes there, merge the dev branch
into it first.

## Latest, 14 Dec 2026

- **v1.197.0 shipped** (update group `a6c9a184-e23f-48c9-836b-196a010cca7f`):
  players never see the word "die"; it is "a dice" (David's rule, now in
  AGENTS.md and held by `tests/launchFixes.test.ts`).
- **v1.198.0 shipped** (update group
  `9e1ab034-1a5c-4c03-8b75-beb15e8ebb8b`): the new Shop. Wood, Silver
  and Gold mystery boxes (odds shown, no trophies), four rarities,
  Today's Six, raised coin prices, the Index sub-tab, ten new shop dice
  and four shop battlefields, glows and opening sounds. One major News
  post, approved by David in chat. Every number: `docs/mystery-boxes.md`.
  Checked: tsc, full suite 2484/0, both Metro exports. NOT seen on a
  phone: the animations, the glow on Android, the three new sounds.
  STILL OWED before any store submission: David answers Yes to "random
  items for purchase" on Apple's age-rating form and Google Play's
  content rating. Open for David: Treasure Beach, Candy Meadow and Glow
  Glade rose less than the rest.
- **v1.199.0 shipped** (update group
  `a33bbd64-3059-413d-b8e1-97c0941c99e8`): coin packs give more for the
  same money (650 / 4,000 / 9,500; starter pack 2,000), David's ask
  after the prices rose. If a product description in App Store Connect
  or Google Play states a coin amount, it must be changed there by hand;
  that cannot be read from this repo.
- **v1.200.0 shipped** (update group
  `590744b3-ede0-4034-b609-6cdd08d3c2c2`), built overnight on David's
  word ("another 20 dice and 10 arenas ... do whatever you need to do to
  make the game better", then "make some special event or holiday themed
  dice"): ten coin-shop battlefields (Bakery, Skate Park, Hedge Maze,
  Aquarium, Swimming Pool, Train Station, Construction Site, Bowling
  Alley, Arcade, Ice Rink), fifteen coin-shop dice, six holiday dice
  (Fireworks, Sweetheart, Lucky Clover, Easter Egg, Stars, Pumpkin) sold
  only in their holiday window from a LIMITED TIME shelf
  (`src/game/holidays.ts`, `docs/holiday-items.md`), and nine Shop fixes
  from a read-through. Coin shop: 60 dice, 22 battlefields, 143,800 to
  buy outright. Checked: tsc, full suite 2906/0, both Metro exports.
  NOT seen on a phone, and David had not seen the pictures when it went
  out. No news post. OPEN FOR DAVID: (1) the battlefield ladder test
  ("every step bigger than the last") with 22 rungs made eleven existing
  battlefields change price (several cheaper, Toy Room 7,025) and five
  Legendary; relaxing it to "steps never shrink" would restore the old
  prices; (2) the coin packs are now a fifteenth of the shop at most;
  (3) Gold Boxes alone are about 3% cheaper than buying everything;
  (4) holiday dates and words, the Lucky Clover's lost horseshoe, the
  red stars on Stars; (5) Construction Site's machines are small, a
  bigger truck needs a new road; (6) Google Play's product descriptions were updated to the new pack
  sizes on 14 Dec (workflow run 49398819945, action `products`); App
  Store Connect's four (coins_pouch, coins_chest, coins_vault,
  starter_pack) still say 500 / 3,000 / 7,000 / "1,500 coins and the
  Supporter die": the API answers 409 "Cannot edit
  InAppPurchaseLocalization when it is in ACTIVE state", so they need
  editing on the App Store Connect website (new text is in
  `src/game/products.ts`); `store/iap-review-screenshot.png` still
  shows the old Shop;
  Google Play's screenshots 04-06 (phone and tablets) now show the new
  Home, Shop and Mystery Box/Index (run 49408683414, action `listing`,
  14 Dec); the App Store set in `store/screenshots/` is updated in the
  repo; on 15 Dec they were uploaded to the 1.61.0 draft (all 12 COMPLETE),
  but the live 1.60.0 page keeps the old ones until 1.61.0 is approved
  (build 22, 1.61.0, is valid in App Store Connect and could be attached);
  (7) a News post about all this needs his or Marc's yes.
  Build worktree: scratchpad `season-wt`, branch `season-build`, now
  level with dev (a true merge this time, not `-s ours`).

- **v1.201.0 shipped** (update group
  `03730041-3309-439f-af94-cc93ffdfbdd6`, 15 Dec): battlefield ladder
  respaced, 1,250 to 5,400, "steps never shrink" (David: "The prices are
  whatever you think they should be"). Table in `docs/mystery-boxes.md`.
  tsc, full suite 2906/0, both exports. This container had no
  node_modules: `npm ci` in the root AND in `hq/` before checks.
- **v1.202.0 shipped** (update group
  `f1bd234c-a2e1-405a-8117-e8c61dadd456`, 15 Dec): Inventory and Index
  sorting (Rarity, Obtained, Name, Price, either way), David's ask.
  tsc, full suite 2920/0, both exports.
- **v1.203.0 shipped** (update group
  `1ad740ec-aa75-45c5-b0e2-3993ed2d3fef`): Lotus dice petals no longer lie
  on the pit's water (a real flaw the pit test caught about 1 run in 80;
  6,000 repeats clean after). Note: the Butterfly side-by-side test was
  seeded on 14 Dec for the same kind of rare failure.
- **v1.204.0 shipped** (update group
  `d4e07d7d-7fca-41aa-9639-a109f4504540`, 15 Dec): David's list of
  scenery faults on ten battlefields fixed (Mini Golf, Skate Park, Hedge
  Maze, Campsite, Swimming Pool, Train Station, Construction Site,
  Bowling Alley, Treehouse, Speedway: a real 90 s race keyed to the
  battle clock through new `src/arena/roundClock.ts`), and holiday cups
  (`src/game/holidayCups.ts`, six cups, the holiday's dice as prize,
  two-cup rule kept; calendar proved to end of 2028; first is the New
  Year's Cup with Fireworks, 26 Dec 2026). tsc, full suite 2969/0, both
  exports. Judged from stills, NOT seen moving on a phone. Open points
  for David: Bowling walk is short (ball return sits by the foul line),
  Speedway cars are small, the Treehouse robin moved to the rope coil,
  golfers 5% smaller. No holiday BATTLEFIELDS exist; what one would
  need is listed in `docs/holiday-items.md`.
- **v1.205.0 shipped** (update group
  `d945b56f-f693-4c3d-9302-6b857f718a4c`, 15 Dec): three dice repainted
  from David's design-board picks: Fireworks "Grand Finale" (glowing
  night sky, six different sides, glow map in `src/dice/fireworksGlow.ts`;
  still hidden until 26 Dec), Ladybug "On a Leaf" plus a quality pass,
  Pretzel "Pretzel Stand". Dice textures are fixed at 64 px a side in
  `src/dice/patterns.ts`, so quality comes from anti-aliased drawing,
  not resolution. tsc, full suite 2985/0, both exports. Not yet seen on
  a phone.
- **Store state, 15 Dec (from Claude in Chrome, David's browser):**
  App Store Connect: all four coin purchases have new descriptions saved
  as "Prepare for Submission", not sent; Review Notes still give the old
  amounts. Apple age rating can only change with a NEW VERSION (1.60.0
  is live; the questionnaire is read-only); the question is Step 6
  "Loot Boxes", currently No; current rating 4+, Advertising Yes,
  Simulated Gambling None. Draft version 1.61.0 now exists (no build)
  with Loot Boxes = Yes saved: Apple calculates 9+ (171 regions), 12+
  Vietnam, 16+ Australia, 18+ Brazil, Korea needs an RCN. Live 1.60.0
  still shows 4+. DAVID DECIDED (15 Dec): "Leave the boxes as they are";
  so the ratings go up (Apple 9+, Australia 16+, Brazil 18+ from the next
  version; Google's questionnaire answered Yes to random items too). Google Play: content rating could not be
  edited, only a new blank questionnaire (a blank draft now shows "Need
  attention"); current ratings ESRB Everyone, PEGI 3, IARC 3+, all with
  "In-Game Purchases"; target audience is ALL age groups including 5 and
  under (Families policy applies; not Teacher Approved). Google's
  Families policy has no child-specific loot-box rule; Payments policy
  item 7 requires odds shown before purchase (the game does).

## Seasons 4, 5, 6 and 8: SHIPPED hidden in v1.196.0 (14 Dec 2026)

David, 13 Dec: "Build the seasons in the order that they are in", and
14 Dec: "do whatever you think is best and then put them into the game".
Update group `3eaf836e-36bb-4e52-90e8-f312e1f57f6f`. Shield & Scale
(March), Wind & Wings (April), Bamboo & Blossom (May), Big Top &
Boardwalk (July, Season 8, after June's Sun & Moon). All twenty planned
items are now in the game. (24 Dec 2026, v1.208.0 to v1.212.0: Seasons 9
to 13 are built too, August to December 2027, ten dice and ten arenas,
on branch claude/project-thread-1p7dpb, draft PR 35; January 2028 is now
the first month with nothing built.) Suite 2261 passed, both exports clean. NOTHING has been seen on a
phone: the Dragon dice's view-angle shimmer, pit shader modes 16 to 18,
the Lotus Pond and Seaside Fair water sheets and the carousel bulb chase
have only run in the browser preview, so look at them in TestFlight well
before their months.

Calls Claude made for David (he left them open): Kite dice sky blue, Big
Top dice raspberry, dragon's chin on the wall, Panda Grove's raked
gravel, months as above. **Carousel dice shipped as built; they read as
fairground lights more than a carousel at phone size. A redesign with
bigger horses (dropping the edge mirrors) is worth doing before July.**

How they were built: ordinary agents at medium effort, up to four at a
time, in scratchpad worktree `season-wt` (branch `season-build`); each
item built, then reviewed and fixed by a second agent from its own
pictures; each season then ported alone to a clean copy stacked on the
last (`shield-wt`, `wind-wt`, `bamboo-wt`, `bigtop-wt`), wired, full
suite. Briefs: scratchpad `briefs/`. Running more than about three
builders at once makes wall-clock tests (arenaSpeed, fastStart) fail
from load alone.

WARNING learned the hard way: the dev branch records the season branch
with `merge -s ours`, so `git merge <dev>` INSIDE season-wt fast-forwards
and silently drops every unfinished item from the working tree. To level
it, use `git merge-recursive <last common published commit> -- HEAD
<season tip>` instead (done on 13 Dec, base `9e1e771`). The `-s ours`
recording itself continues, because it is the only way the unfinished
work survives a lost container.

## The launch plan, 11 Dec 2026

David asked for everything in the launch plan (Docs artifact "Dice
Battles launch plan") to be done.

- **Featuring nomination for Fire & Ice: SUBMITTED** 11 Dec 2026 through
  the App Store Connect API (`POST /v1/nominations`, NEW_CONTENT, publish
  1 Jan 2027 05:00 UTC), id `2191a9c8-3ed4-45ea-9679-606116cb8d7d`. The
  API works with the existing key; asc.py has no command for it yet.
  The February season's nomination is due about 10 Jan.
- **v1.192.0 shipped the three fixes** (update group `d3a13db2-a70a-49bf-a7da-5287edc3395e`): Easy rival 3 s, typed names for
  players Game Center has not named, real-money shelf under the chest.
  **v1.193.0 put the real-money shelf back at the bottom** (David: "it
  feels like we're being money hungry", update group
  `bfe6d5b8-c0e1-48ab-9a6a-9e67e31ef71e`). Keep it last.
- **Subtitle and keywords** are changed in `store/` and wait for the next
  App Store version (no editable version exists; 1.60.0 is the live one).
  That is a submission, so the full test on Fable comes first.
- **Fire & Ice In-App Event: SUBMITTED for review 12 Dec 2026** (id
  `6846191513`, 1 to 31 Jan 2027, USA, shown from 18 Dec; pictures from
  the game's own renders). Apple requires a deep link; it uses
  `dicebattles://cups`, copied from the Weekly Cup event. The game has no
  handler for that path, so the link just opens the game. David said "Submit the fire and ice stuff".
- **Post drafts** are in the Docs artifact "Dice Battles post drafts".
- **Not done by Claude, needs a person:** filming clips, posting in
  family and parent groups, sending press emails, the Product Hunt day.
  Claude drafts; David or Marc posts and sends.
- Still open from the same list: quitting mid-battle escapes a loss; the
  server should run the same name filter once `hq/` can deploy.

## Found on 10 Dec 2026, waiting on David

v1.189.0 (update group in the look section above) fixed what was plainly
broken. These were found by the same read-through and NOT changed,
because each one changes what the game is:

- **FIXED in v1.192.0 (Easy's rival now 3 s).** Easy is not easier than Medium. The rival rolls every 2 s on every
  difficulty (deliberate: ai.ts), and the hill barely slows anybody, so
  only Hard's pit matters. A simulation with the game's own physics gave
  an attentive player 47% wins on Easy AND on Medium, and somebody who
  takes most of a second to tap again (a five-year-old, a grandparent)
  33%: they lose Easy more often than they win. Medium pays 25 to 45
  trophies for the same odds as Easy's 10 to 20. A slower rival on Easy
  only would fix it; it was David's rule that pace is the same.
- **Swiping the app away mid-battle escapes a loss** against the
  computer (only online matches are written down as pending), so
  "8 in a row" can be "8 wins, quit when losing". Charging a loss at the
  next launch would also charge a crash or a phone call.
- **Online: two phones can trade wins**, and switching apps for about 40
  seconds can turn a loss into a win for both. Server work (hq/).
- **Seven of the ten cups cannot realistically be won in their week**
  (8 in a row on Hard is about 500 battles at even odds). By design so
  far; the number is one field per cup.
- **FIXED in v1.192.0 (typed names, nameFilter.ts).** Android players were all called "New Player" and cannot change it
  (names come from Game Center). Needs a decision about names.
- **Android: a Gold Pass bought before a reinstall cannot be restored**
  (it is consumed there). Needs a decision, not wording.
- **Moving the phone's clock forward** opens chests, repeats quests and
  starts future seasons; moving it back afterwards can wipe a season's
  XP. A "latest time ever seen" stamp would close most of it.
- **Dice are counted while visibly tilted** on 13 to 23% of Medium rolls
  (propped on the hill). David accepted "count what's on top" on 10 Sep;
  the rate is the new information.
- A throw still in the air at 0:00 does not count; each phone in an
  online battle has its own obstacle layout; a win because the other
  player left says only "Victory!".

## The App Store listing, as of 30 Aug 2026

`tools/appstoreconnect/asc.py` talks to the live App Store Connect
record — David supplied the issuer id on 30 Aug 2026 (it stays in the
environment, never in this repo). First live run confirmed the record,
and the same day the listing was brought up to date:

- **Screenshots: uploaded and live.** The six designed shots in
  `store/screenshots/`, both device sets — 6.7" iPhone (1290×2796) and
  12.9" iPad (2048×2732) — all `COMPLETE`. They replaced twelve raw
  phone captures, seven of which had been stuck in `AWAITING_UPLOAD`
  since a manual attempt.
- **Text: verified matching.** Description, keywords, subtitle and
  promotional text on the listing are character-for-character the
  `store/*.txt` files. `set-listing` diffs and pushes them if they ever
  drift.
- **Right already:** category Games → Board + Family (not Kids),
  age rating 4+, privacy policy at papershipstudio.com/privacy (live),
  support and marketing URLs live, copyright "2026 Paper Ship Studio".
- **App Review contact: set** (30 Aug 2026, details from David in
  chat). `demoAccountRequired` false — the app has no accounts.
- **Still missing before any submission:** a build attached to
  version 1.0.
- **In-app purchases: the family decided (31 Aug 2026).** David, with
  Marc and AJ, settled the product list. Prices are Apple tiers.
  - **Remove Ads** — David picked it at **$3.99**, the price on the
    options page. An earlier note here said $5.99 "so Dice Club's maths
    works"; that was never asked for, and is flagged to David as a
    suggestion rather than recorded as his decision. The tension is
    real — a $4.99/month club that includes no-ads is undercut by a
    $3.99 forever version — but which way to resolve it is his call.
    Interstitials off forever.
  - **Premium dice sets** — $1.99 each, money-only, cosmetic.
  - **Premium arenas** — $2.99 each, money-only.
  - **Starter Pack** — $4.99, offered ONLY in the first 48 hours after
    install (a client-side window; the product itself always exists).
    Contents to be confirmed — proposed: an exclusive golden die plus a
    pile of coins.
  - **Coin packs** — Pouch $0.99, Chest $4.99, Vault $9.99.
  - **Dice Club** — REMOVED 5 Oct 2026. David: "take Dice Club out for
    now, I don't think we can keep up with that yet" (a monthly charge
    is a promise of new content every month). Was: $4.99/month subscription, the everything tier: no
    ads while subscribed, Season Pass included, daily coin bonus, and a
    members-only die that changes monthly.
  - **Season Pass** — $2.99 per season, implemented as an XP reward
    track of ~30 tiers: everyone earns XP and climbs the FREE track
    (coins, occasional dice); pass holders also unlock the PAID track
    alongside (exclusive arenas and dice). Resets each season. This is
    a second progression next to trophies, so the design must keep the
    two from confusing each other.
  - Paid Applications agreement: ACTIVE (David confirmed 31 Aug).
  - Still needed: product IDs chosen (permanent, never reusable —
    name them carefully), products created on the App Store record,
    StoreKit code (native — must ride the same binary as the ads SDK to
    avoid a second build), and the XP/season system itself (pure JS,
    can ship and iterate over the air).
  - The submission itself still sits behind the full-test-on-Fable gate
    in AGENTS.md.

## App Store page assets (6 Nov 2026)

- The 12 screenshots in `store/screenshots/` (rebuilt 5 Nov: closer
  boards; order battle, online, collecting, season, cups, two players;
  no retired dice) replaced the old ones on version 1.60.0 through the
  API, all COMPLETE. Screenshot 04 shows Fire & Ice: rebuild it with the
  running season's items for any submission after 30 Nov.
- `store/videos/header-3840x1646.mp4` (21:9 looping header, iOS 27+) was
  uploaded 6 Nov 2026 by hand through App Store Connect (the API has no
  header endpoint). It replaced the 16:9 header picture in the one header
  slot; the Search Results tab keeps the 16:9 picture (5244x2950).
- The two rendered app previews in `store/videos/` are NOT for upload:
  they use cinematic cameras, and guideline 2.3.4 allows only screen
  captures of the app. `preview-real-iphone-886x1920.mp4` (8 Nov 2026) is
  David's own screen recording of a battle, scaled to 886x1920 at 30 fps,
  status bar blurred, game sound kept, 24.7 s. Uploaded 8 Nov 2026 as
  the iPhone 6.7" preview (set `IPHONE_67`, poster frame at 6 s), state COMPLETE.

## The battle songs are the length of a battle (v1.183.0, 8 Dec 2026)

David: "Make sure all the songs fit the game length". The three battle
tracks were 42 to 51 second loops; each is now one 2:30 piece (the two
renders of each, plain and hot, the same length) that starts with the
battle clock, stops with it and does not loop (`setBattleMusicClock` in
`src/audio/sounds.ts`; generator in `tools/music`, `BATTLE_SECONDS`).

- **If `BATTLE_TIME_MS` ever changes, the music has to be re-rendered**
  to the new length. `tests/music.test.ts` fails until it is.
- The search for an opponent keeps the lobby music; the countdown has
  only the announcer; the song starts at "BATTLE!".
- Cost: all the sound is 6.5 MB, 3.3 MB more than before, with the six
  battle files at 48 kbps. `tests/downloadSize.test.ts` carries the new
  limits and why. If David wants the download back down, 40 kbps saves
  another 0.9 MB.
- **Nobody had heard it on a phone when it shipped.** It was checked by
  measurement (length, loudness by section, no gaps). David was sent
  the three files to listen to. Roll back with `eas update:republish`
  of group `7d617481` (v1.182.0) if it sounds wrong.

## TestFlight-only features: the `testflight` channel (8 Dec 2026)

David, 8 Dec 2026: "Build the target spot idea just for TestFlight".

- **Two iPhone binaries, one JavaScript.** The App Store build is profile
  `production`, channel `main`. TestFlight builds from now on are profile
  `testflight` (eas.json), channel `testflight`, and the EAS channel
  `testflight` is pointed at the branch `main`, so testers get every
  `eas update --branch main` exactly as the App Store does. Publishing is
  unchanged: one update, to `main`.
- **The gate** is `isTestFlightBuild()` in `src/game/testflight.ts`:
  `Updates.channel === 'testflight'`, read from the binary. A feature
  behind it ships to everybody's phone over the air and only turns on in
  the TestFlight build.
- **NEVER attach a `testflight`-profile build to an App Store version.**
  Every player would get the TestFlight features. App Store releases are
  built with `--profile production`, as before.
- First feature behind it: the **target spot** (v1.181.0,
  `src/game/targetSpot.ts`), only in battles against the computer and in
  practice. Build 21 (EAS `4bcdde60-135f-41c8-9cbb-97c77bb311e5`) was
  REFUSED by Apple (ITMS-90186/90062): version 1.60.0 is approved and
  its train is closed, so every new binary needs a higher marketing
  version. `app.json` is now **1.61.0** (runtime still 4.0.0); build 22
  is the first `testflight` build that reaches TestFlight. The next App
  Store version record must be 1.61.0 or higher too.
- To make it an App Store feature: drop the `isTestFlightBuild()` check
  at the countdown in `DiceDemoScreen.tsx` (and its test), as an ordinary
  over-the-air update. No build needed.

## HOLD WEBSITE DEPLOYS until Vector Faces 1.2 is released (8 Dec 2026)

PR #24 (Vector Faces page: free with six faces, Unlock Every Face $1.99)
was merged into claude/game-development-51x4zl on 8 Dec at David's word,
but Vector Faces 1.2 was still WAITING_FOR_REVIEW and the App Store still
sells the app at $1.99 with every face. Any `vercel deploy --prod` from
this branch now publishes the "free" wording. Do not deploy the site until
1.2 is live and the price is set to Free (release-day order: price to
Free, release 1.2, then deploy). If a Dice Battles site change must ship
first, deploy it from a branch without PR #24 and say so in chat. Delete
this section once the site has been deployed after 1.2's release.

## LIVE ON BOTH STORES (2 Dec 2026)

Apple approved 1.60.0 (20) on 2 Dec with ALL NINE items (version, seven
IAPs, the Weekly Cup event) after two information rounds: 2.3.3
screenshots (fixed 23-24 Nov with real captures) and 2.1(b) "cannot
locate the In-App Purchases" (answered 2 Dec: they are at the bottom of
the Shop under WITH REAL MONEY; reply text in
store/app-review-reply-2.1b.txt). Release was automatic;
https://apps.apple.com/app/id6802287913 is live, all 174 territories
AVAILABLE. APP_STORE_LIVE=true deployed - papershipstudio.com shows
both store buttons and the Smart App Banner. AdMob iOS store link
added by David (verification pending the app-ads.txt recrawl, same as
Android's was; the live file is correct). News post skipped on David's
call. Consider later: move the WITH REAL MONEY shelf higher in the
Shop. NOTE: a mislinked deploy created a stray empty Vercel project
named "hq" on suttonsteam - delete it when David says so.

## LIVE ON GOOGLE PLAY (24 Nov 2026)

Google approved build 11 while Apple's re-review was still waiting - the
game's FIRST store launch. The page is public:
https://play.google.com/store/apps/details?id=com.dmsutton.dicebattles
(production track, full rollout, real screenshots). Launch-day steps:
the site's "Get it on Google Play" button is `PLAY_STORE_LIVE` in
`hq/src/lib/appStore.ts` (true; its own switch, APP_STORE_LIVE stays
false until Apple approves) - deploy the site to show it. Still needing
David in Chrome: paste the Play Store link into the ANDROID app in
AdMob (ads are no-fill until the store link is reviewed there). A News
post about the launch would need David/Marc approval and an OTA update.

## The 2.3.3 rejection and the resubmission (23-24 Nov 2026)

- Apple rejected 1.60.0 (20) on 23 Nov, Guideline 2.3.3: the marketing-art
  screenshots "do not show the app in use" (reviewed on an iPad). Fixed the
  same night: all 12 store screenshots are now real screens David captured
  on his iPhone (fitted to 1290x2796) and iPad (2048x2732, untouched), in
  `store/screenshots/`, and the Google Play phone/tablet sets were rebuilt
  from the same captures and saved to Play (PR #18). The rendered preview
  video was deleted and David's real screen recording re-uploaded.
- The old review submission 14d87fe4 could not be revived (409 on every
  path), so it was CANCELED and replaced by ba03a86f-5239-4f03-9225-d3a65c144a03.
- Apple then blocked ALL new submissions over the two China-mainland
  compliance forms (codes SECURITYASF395E security assessment and
  AIGENERATEFD1DE AIGC declaration, "PENDING_COLLECT.NEW_APP_SUBMISSION_BLOCK").
  David: "Remove the China. I want fastest path to launch" - China mainland
  removed on 24 Nov, 174 territories now. The API cannot write availability
  (POST /v2/appAvailabilities 409s "already exists"); David did it in the
  ASC UI, which is now App Availability -> Manage, not Pricing and
  Availability -> Edit.
- The Weekly Cup event's dates had passed; moved via API to publish
  26 Nov, run 30 Nov - 21 Dec 2026 (still Mondays, 05:00Z = midnight EST).
- IAPs cannot be attached to a review submission by the API at all
  (reviewSubmissionItems knows no IAP relationship). Claude in Chrome
  added each from its own page: "Add for Review" -> Draft iOS Submission.
  Gold Pass (non-renewing subscription) hides under Monetization ->
  Subscriptions -> Non-Renewing Subscriptions -> Manage.
- Final pass re-ran on Fable before the submission (24 Nov): tsc 0,
  1663 tests 0 failed, Metro export exit 0, ASC read-back clean.
- **Submitted 24 Nov 02:57Z, WAITING_FOR_REVIEW, 9 items**: version
  1.60.0 (20), the event, 7 IAPs (no dino_valley). Expedite re-request
  text handed to David (the old grant was on the canceled submission).
  The App Review reply text is `store/app-review-reply-2.3.3.txt`.

## Ads: why none were ever requested, and the fix (5 Nov 2026)

- AdMob's reports showed ZERO ad requests in 30 days. v1.167.0's status
  line (hold the version line in Settings) gave the reason: the consent
  SDK (UMP) failed with "Failed to read publisher's account
  configuration; no form(s) configured for the input app ID", and
  `ads.ts` treats any consent failure as no ads.
- Fixed in AdMob, not in code: a European regulations (GDPR) message was
  published under Privacy & messaging for Dice Battles: Color Rush (iOS),
  with "Do not consent" on. David's phone then showed "Ads: ready".
- Confirmed on David's phone 6 Nov 2026 (v1.171.1): "asked Google 4 times
  since opening", every answer "[googleMobileAds/no-fill] No ad to show".
  The game requests correctly; Google serves nothing to an app that is
  "Requires review" / "Limited ad serving". Expected to fill once the app
  is live and its App Store page is linked in AdMob (launch-day step).
  Child-directed, non-personalised, G-rated requests fill below average.

## Build 20, runtime 4.0.0 (5 Nov 2026): iCloud for a new iPhone

- Build 20 (EAS `a5ee8874-9b6e-4794-a2b7-1c67832f7ac4`, ASC build
  `8c20ad92-ecc5-4b09-8936-9195a7246626`) adds the local module
  `modules/icloud-store`. It is the build on App Store version 1.60.0
  (it replaced 18), and the Family TestFlight group gets it on its own.
- What uses it: v1.164.0's "Is this you?" (`icloudAccount.ts`), which
  carries the ACCOUNT to a new iPhone; Marc's server backup
  (`cloudSave.ts`, v1.162.0) then restores the progress. The full iCloud
  save first built into build 20's own bundle was replaced by this before
  it was ever published: an over-the-air update newer than the build
  replaces the built-in JavaScript on first launch.
- Runtime stays 4.0.0: the JavaScript finds the module with
  `requireOptionalNativeModule`, so build 18 just lacks the feature.
- iCloud (ICLOUD, Xcode 6) was switched on for bundle ID `YP486623YL`
  through the API; that invalidated the old App Store profile, and EAS
  made a new one, `4H9976625H`. Build 19 was cancelled because it was
  still signed with the old profile.
- How builds and submits run from a session now: `eas build` with
  `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID`, `EXPO_ASC_ISSUER_ID`,
  `EXPO_APPLE_TEAM_ID=K3N9FG8NKD` and `EXPO_APPLE_TEAM_TYPE=INDIVIDUAL`
  set (EAS can then fix the profile itself); `eas submit` still needs the
  three `ascApiKey*` fields added to eas.json for the run, then removed.
- Tried on a phone 5 Nov 2026: David deleted and reinstalled build 20 and
  was welcomed back with his progress. The new-iPhone question ("Is this
  you?") has not been tried on a second device yet.

## Build 18, runtime 4.0.0 (2 Nov 2026)

v1.156.0 adds Apple's star prompt (`expo-store-review`, behind
`src/game/storeReviewSdk.ts`) and Google's 50 SKAdNetwork IDs, so
`runtimeVersion` went 3.0.0 -> 4.0.0. EAS build
`62a8cdc9-3590-46b0-996b-0cd2faf77d40` (1.60.0, build 18) was built and
submitted from a session, processed VALID, and **is now the build on App
Store version 1.60.0** (build 17 is no longer attached).

- From v1.156.0 on, every `eas update` reaches build 18 only. Builds 16
  and 17 stay on the last 3.0.0 update. Marc was emailed on 2 Nov to
  merge PR #2 before publishing again; his next version is v1.157.0.
- TestFlight: the internal "Family" group has every build (18 included).
  The external "Family & Friends" group only has builds 3 and 5; adding
  18 needs Beta App Review.
- Neon dice is $0.99 in the game since v1.154.0; App Store Connect still
  said $1.99 on 2 Nov and is being changed by hand.

## Credentials a session can use (set 1 Nov 2026)

David saved these in the Claude Code cloud environment's variables, so
every new session has them. NAMES ONLY here; this repo is public.

- `EXPO_TOKEN`: Expo access token (EAS builds, submits, OTA updates).
- `VERCEL_TOKEN`: Vercel token, no expiry, scope suttonsteam
  (`npx vercel deploy --prod` from `hq/`, after `vercel link`).
- `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY_B64`: the App Store
  Connect API key (Admin). The private key is the `.p8` file
  base64-encoded onto one line; decode it to a file outside the repo
  before use, e.g.
  `echo "$ASC_PRIVATE_KEY_B64" | base64 -d > ~/.appstoreconnect/private_keys/AuthKey_$ASC_KEY_ID.p8`.
  This key cannot set in-app purchase prices (403); prices are set on
  screen.

## App Store Connect, as seen live on 1 Nov 2026

Read and written through the API with a new Admin key David made that
day. Neither its ids nor its `.p8` are in this repo; they were only ever
in the conversation and the session's upload folder.

- **Version record is now `1.60.0`** (was `1.0`), still
  `PREPARE_FOR_SUBMISSION`. David chose this over renumbering the build.
- **Builds in App Store Connect (morning): 16, 9, 6, 5, 3, 2.** Build 16 (1.60.0,
  13 Oct) is VALID and attachable. **Build 17 was never uploaded**: it
  exists only on EAS (`aa12c880-…`) and needs `eas submit` or the
  expo.dev Submit button, which needs an Expo login.
- **All eight in-app purchases now exist**, each with an en-US name,
  description, review note and review screenshot: `remove_ads`,
  `coins_pouch`, `coins_chest`, `coins_vault`, `starter_pack`,
  `neon_dice`, `dino_valley` (all as in `products.ts`) and `gold_pass`
  (NON_RENEWING_SUBSCRIPTION). All show `MISSING_METADATA`, because
  two steps were refused:
  - **Price:** `POST /v1/inAppPurchasePriceSchedules` returns 403 "The
    API key in use does not allow this request", with Apple's
    documented body, even though the same key can list users.
  - **Countries:** `POST /v1/inAppPurchaseAvailabilities` returns 500
    from Apple every time.
  Both still need setting, by hand on each product or by the API once
  the cause is found. Not yet attached to the version.
- **Build 16 is attached to version 1.60.0** (swap to 17 is possible
  until submission). Its export-compliance answer is already "no
  non-exempt encryption".
- **App Review notes written** (no login; child-directed,
  non-personalised ads; what each purchase is; Game Center only, no
  free text). Contact details were already set.
- **Checked and already right:** age rating 4+ with advertising yes,
  user-generated content no, messaging no; Game Center enabled on the
  version; app price Free; available in new territories; content rights
  "does not use third-party content"; release set to automatic after
  approval.
- **Still only on David's screen:** App Privacy (no API), Business →
  Agreements, AdMob.
- **Later the same day (via Claude in Chrome, on David's screen):**
  - **Paid Apps Agreement: Active**, effective 1 Nov 2026, nothing pending.
  - **All eight purchases priced and in all 175 countries**, US base:
    remove_ads $3.99, coins_pouch $0.99, coins_chest $4.99, coins_vault
    $9.99, starter_pack $4.99, neon_dice $1.99, dino_valley $2.99,
    gold_pass $2.99. The API reads every one as `READY_TO_SUBMIT`
    (the website labels that "Prepare for Submission"). The key is
    still refused on prices even with the agreement active.
  - **App Privacy PUBLISHED**: data collected, 11 types, NONE used for
    tracking. Name, User ID, Gameplay Content, Other User Content,
    Other Diagnostic Data, Device ID (App Functionality; Device ID also
    Third-Party Advertising and Analytics), and from Google's AdMob
    disclosure page Coarse Location, Product Interaction, Advertising
    Data, Performance Data, Crash Data. All linked to the user except
    Crash Data. These answers stay true only while the child-directed,
    non-personalised ad flags are on (AGENTS.md).
  - The version page has no "In-App Purchases and Subscriptions"
    section; the purchases have not yet been put in a submission.
- **Build 17 uploaded** from the session (EAS Submit, Apple key in a
  temporary `eas.json` edit that was reverted), processed `VALID`, and
  is now the build on version 1.60.0, with encryption answered "no".
- **The eight purchases are in a DRAFT review submission** (Apple's
  newer flow: "Add for Review" on each purchase; the version page has no
  purchases section). Not sent. Version 1.60.0 is not in it yet; adding
  it and pressing Submit to App Review is the last step, after the gate.
- **AdMob, checked 1 Nov:** iOS app and interstitial `…/5594525845` (the
  one `ads.ts` uses) present; a second unused unit with the same name,
  `…/2079998267`. "Requires review / Limited ad serving" until the App
  Store page is linked after launch. app-ads.txt: no requests yet
  (expected before launch). Payments: W-9 and address on file, no payment
  method yet (Google asks at the threshold). **Account max ad content
  rating changed from MA to G**, matching the per-request G cap in code.
- **Push notifications WORK (1 Nov).** APNs key `TH96G837ND` (team
  K3N9FG8NKD) made and uploaded to EAS for com.dmsutton.dicebattles. A
  test through `/api/push/announce` reached David's phone; two phones
  were registered. The game only asks when someone taps "Tell me about
  updates" in its Settings (builds 16 and 17), never at launch.
- **Support emails WORK (1 Nov).** Resend account with
  papershipstudio.com verified; `RESEND_API_KEY` saved in Vercel as
  Sensitive (Production). A test reply from /admin/support reached
  David's Gmail from support@papershipstudio.com.
- **Website deployed twice on 1 Nov** from this branch (privacy wording,
  then the Resend key). Before deploying, the live source was compared
  file by file: identical apart from the privacy sentence. Earlier
  deploys titled "Add software factory" came from commits that are not
  on GitHub. Vercel flags `HQ_API_TOKEN` and `SUPABASE_SERVICE_ROLE_KEY`
  "Needs Attention" (not yet Sensitive); lock them after launch, saving
  the HQ token first.

## iOS builds can run from a session again (9 Oct 2026)

Build 16 (1.60.0, runtime 3.0.0 — purchases and push on) was built from
a session. EAS now holds the iOS credentials itself: a new distribution
certificate (serial B252B6FD…, expires 9 Oct 2027) and an App Store
provisioning profile (2AC398XUY6) carrying Game Center, In-App Purchase,
Associated Domains and Push Notifications. So
`eas build --platform ios --profile production --non-interactive` works
from any session with EXPO_TOKEN set — no Apple login, no Node on
David's side. The older certificate 53S59K9KFQ was left untouched.

Build 17 (1.60.0, runtime 3.0.0, JS v1.151.0) was built the same way on
23 Oct 2026: EAS build `aa12c880-c77c-4339-bcda-631342fa903d`. It carries
the "Perfect Match" icon set and the smaller sound. Uploading it to App
Store Connect (`eas submit`) was NOT done from the session; it needs
running by a person.

Still missing: an APNs push key on EAS. Pushes cannot be delivered until
one is added; it does not need a new build.

## Known-open, as of the last update

- **17 Nov 2026: Dice Battles is in Google Play review** (package
  com.dmsutton.dicebattles, Play app id 4974007261362660244, Paper Ship
  Studio LLC organization account, D-U-N-S 150077227). Production release
  versionCode 11 (1.60.0, runtime 4.0.0), full rollout, 178 countries plus
  rest of world; listing, Families target audience (all ages), content
  rating (Everyone / PEGI 3; Brazil 14+ for purchases), Data safety, trader
  status with papershipstudio.com/terms. Managed publishing could not be
  switched on before the first submission (Google blocks it on a draft app);
  with it off, the app goes live when Google approves. Payments profile
  linked (PAPER SHIP STUDIO LLC, 4852-5225-8597). The payout bank account
  was verified on 18 Nov 2026; the W-9 and the street address
  (7 Shadowlawn Dr) in Google Payments are the remaining checks before payouts.
  **Enrolled in Google Play's 15% service fee on 17 Nov 2026** (account
  group Paper Ship Studio); the Paper Ship Studio Sales dashboard already
  estimates Google Play earnings at 15% and now says so in its sources.
  **The seven one-time products are created and active by API**
  (remove_ads 3.99, coins_pouch 0.99, coins_chest 4.99, coins_vault 9.99,
  starter_pack 4.99, neon_dice 0.99, gold_pass 2.99; 174 countries priced by
  Google's conversion; regions version 2026/01). How the Play API works here:
  service account claude-play-publisher@paper-ship-studio-play (account-level
  permissions, no Admin); its key is (a) on Expo for `eas submit -p android`
  (eas.json submit profile, Internal testing) and (b) the GitHub secret
  PLAY_SERVICE_ACCOUNT_JSON for `.github/workflows/google-play.yml`
  (tools/google-play/google_play.py: check, preview, listing, products,
  release), the same arrangement as LeaseDash. Saving listing changes by API
  was refused (403) while the app had never been submitted, so the first
  listing went in through Play Console; later listing updates go through the
  script. Builds 9 and 11 were uploaded to Internal testing; build 11 blocks
  AD_ID, the Privacy Sandbox ad permissions, the microphone,
  FOREGROUND_SERVICE_MEDIA_PLAYBACK, overlay, storage and biometrics (checked
  in the .aab manifest).

- **9 Nov 2026 01:39 UTC: SUBMITTED FOR REVIEW.** Review submission
  14d87fe4 went from READY_FOR_REVIEW to WAITING_FOR_REVIEW with nine items:
  version 1.60.0 (build 20) d675bc4c, seven in-app purchases (coins ×3,
  gold_pass, neon_dice, remove_ads, starter_pack; dino_valley stays out,
  hidden in the Shop) and the Weekly Cup in-app event, which needed a
  `deepLink` to be reviewable (`dicebattles://cups`; the game opens, the
  link handler ignores a non-invite URL). The Season 1 event stays a draft:
  it has no event card or details picture, so Apple will not take it; add
  the two pictures and submit it on its own later. The final pass ran on
  Fable on the frozen tree 663a793 (identical bundle to 760786e): tsc 0,
  1645 tests passed, Metro export exit 0, hq tsc + build exit 0; App Store
  Connect read back: 1.60.0 PREPARE_FOR_SUBMISSION → build 20 VALID,
  copyright "2026 Paper Ship Studio LLC", description and keywords and
  promo text identical to `store/`, subtitle "Match the colors, free them",
  6 + 6 screenshots, one iPhone preview, 175 territories, price schedule
  present, age rating "advertising" only (4+), Games / Board / Family, no
  Kids band, review contact David with 1,378 chars of notes, release
  AFTER_APPROVAL. App Privacy cannot be read by the API: last confirmed on
  David's screen 1 Nov. After approval: paste the App Store link into
  AdMob (ads are no-fill until then), flip `APP_STORE_LIVE` on the site,
  deploy the website (see below), consider "Ages 4+" vs the "5+" framing.

- **9 Nov 2026 (v1.177.0, iOS update 01a1bdeb, group 3a534b4c): the final
  pass before the App Store submission, on Fable**, David: "Run final test
  ... Memory and leaks. File size and bloating. Security ... Fix everything
  you can in the game and on App Store Connect. Then when all is done submit
  it for launch." Five audits ran in parallel worktrees (website links,
  pages and security; game copy and purchases; dead code; rendering, iPhone
  Duo layouts and music; memory and leaks) and everything they fixed is in
  v1.177.0: the Twinkle Market's string-light glow texture leaked one GPU
  texture per battle (now cached; `tests/memory.test.ts`), Gold Pass card
  says "This season's", restore wording and American spellings, dead code
  (`flagstoneTexture.ts`, nine exports, `assets/icon.png`), website security
  headers + `/hq` redirect + no database text in API errors + one
  `hqToken.ts` + canonical/link cards/favicon/AA contrast/44 px taps + Next
  and sharp patched + poll indexes. Checks on commit 760786e: tsc 0 errors,
  1645 tests passed, Metro export exit 0 (6.4 MB Hermes bundle), hq tsc and
  `next build` exit 0. **The website deploy of these changes was blocked by
  the session's permission classifier** (production deploy): live is still
  dpl_BTU3aFwB4yT28WuhdfnZ5a6D5g8s at 431469c until David said "Deploy" at
  01:46 UTC; live is now dpl_DzxpURyubKeFru7HTU6pQ9aPUPU7 at e8f7663 (security
  headers, favicon and the /hq → /admin redirect verified on papershipstudio.com).
  **11 Nov 2026:** live is dpl_2jMuBe48QfssQ9NEEUcM9U3c58zq at 7088969
  (branch `claude/pensive-bell-squkg9`, which contains everything above): adds
  `/apps/vector-faces` for David's Apple Watch app (shown as coming soon while
  `VECTOR_FACES_LIVE` is false in `lib/appStore.ts`), its card on Games and the home
  page, its FAQ on Support, and Vector Faces sections in the Privacy Policy and Terms.
  Security headers re-checked on papershipstudio.com after the deploy.
  Then live is dpl_BWVvLAHx1mnPEWTMqgXeT12RwSMM at defd996 (16:20 UTC): adds a gallery of
  every Vector Faces face under the highlights, grouped as the app groups them
  (`lib/vectorFacesGallery.ts` and `public/images/vector-faces/gallery/`, both generated by
  the watch app's `Tools/Store/make_gallery.sh`; regenerate rather than edit by hand).
  Then dpl_BKbYAn6xxzmtaMC8SFGvU6pRX6e6 at 4e29899 (19:24 UTC): the same pictures redrawn in
  the app's new colors (no face offers two look-alike color schemes any more).
  **13 Nov 2026, 01:3x UTC: Vector Faces 1.0 is on sale** (App Store Connect said
  READY_FOR_SALE at 01:34 UTC; https://apps.apple.com/us/app/vector-faces/id6832990414).
  `VECTOR_FACES_LIVE` is now true and live is dpl_5FTSgPjqHECU7NShPRnMS4DWAJbW (branch
  `claude/pensive-bell-squkg9`): the Vector Faces page shows "Download on the App Store",
  checked on papershipstudio.com and dice-battles-hq.vercel.app. The page still says "Tap a
  face to change its colors"; the press-and-hold wording comes back with the December 1.1
  update by reverting f0fb586. `changes` row cfcd124e added.
  Then (13 Nov, about 04:00 UTC) the gallery shows all 118 faces, the 68 from the December 1.1
  update tagged "Coming soon" (`soon: true` in `lib/vectorFacesGallery.ts`, written by the watch
  app's `Tools/Store/gallery_ts.py --soon-from 50`; whole new groups get the tag on their heading
  and "· Soon" on their chip, and the intro says they arrive in a free update in December).
  Checked locally with the site-check skill at phone, tablet and desktop (no new findings; the
  4px `nav.psg-nav` overflow is the same on the live site) and on papershipstudio.com after the
  deploy. When 1.1 is out, regenerate without `--soon-from` so the tags go.
  Then (13 Nov, about 13:00 UTC) the gallery has 121 faces: David added three Live faces to 1.1
  (ISS Tracker, Satellites, Earthquakes, also "Coming soon"), and the Privacy Policy and Terms
  (`lib/legalCopy.ts`, `written` 2026-11-13) say those faces download public orbits from
  CelesTrak and the last day's earthquakes from the USGS, without the user's location, and that
  the information is for interest only. Checked live on papershipstudio.com.
  Then (13 Nov, about 17:00 UTC) the faces MOVE: every gallery face and the nine highlights play a
  3-second loop, `public/images/vector-faces/gallery/<key>.loop.webp` (animated WebP, 316x385,
  10 fps, about 92 KB each, 11 MB for 121) beside each still `<key>.webp`, made by the watch app's
  `Tools/Store/make_gallery.sh --animate` (`gallery_ts.py` marks `loop: true` only where the loop
  file exists). Each is a `<picture>` whose loop source applies only under
  `prefers-reduced-motion: no-preference`, so reduced-motion visitors get stills. A "Pause motion"
  button (`apps/vector-faces/FaceMotion.tsx`, remembered in localStorage `vectorFaces.motion`)
  freezes them for WCAG 2.2.2; it appears only with JavaScript and is hidden under reduced motion.
  Checked locally with site-check and in Chromium, then live.
  Then (13 Nov, about 17:45 UTC) the gallery has 123 faces: GPS (Live) and My Photo (Art and Fun)
  joined, still "Coming soon", and the descriptions of Buddy, Bot, Alien, Good Dog, Laser Cat,
  Cockpit, Reels and Tuner mention what a tap or the wrist now does. The Privacy Policy adds the
  GPS face (precise GPS, on the watch only), the Cockpit's motion sensors and altimeter (on the
  watch only) and the iPhone's Photo to Vector tool (traced on the phone; only the drawing goes,
  to your own watch). Checked live.
  Then (13 Nov, about 19:00 UTC, dpl_HMK82Q8NBW2hBmvXTUhxuJ3A9vRB) David's changes after watching
  the loops: nineteen 1.1 faces redrawn (taps that stay on the Menorah, Dreidel, Shifter and LCD;
  tap reactions on Good Dog, Frog, Rescue Helicopter, Snow Globe; the Dashboard's GPS speed; the
  Fuel Gauge as the battery; and faces moving every second), their gallery loops starting at the
  moment that shows the change and running 5 to 8 seconds where it needs it (`extra` and
  `loop_seconds` in the watch app's `Tools/Store/make_gallery.sh`). LCD and Console are 1.0 faces,
  so the site keeps their 1.0 pictures and wording (restored by hand from the previous deploy)
  until 1.1 is out and the gallery is regenerated without `--soon-from`. The Privacy Policy says
  the GPS and Dashboard faces use the watch's GPS. Checked live.
  Then (15 Nov 2026, about 22:40 UTC) the gallery has 188 faces: 65 new 1.1 faces in three new
  groups, Sports, Score and Timers, and Tools (David: "make them all and update paper ship website
  so I can see them all"), all "Coming soon" and moving, the tool faces shown at work
  (`--sample-tool`) and the games at their goal. Hourglass is a 1.0 face that becomes a tap timer
  in 1.1, so like LCD and Console it keeps its 1.0 picture and wording here until 1.1 is out. The
  twelve Companions (creatures you tap to talk to) are left off until they are drawn. The Privacy
  Policy (`written` 2026-11-15) adds the Tides face (NOAA's station list with no location, then the
  nearest station's tide times by its number), the new GPS tool faces, Climb's altimeter and Heart
  Zones. `changes` row 7d776308 added. Checked live.
  Then (15 Nov, about 23:15 UTC) the gallery has all 200 faces: the twelve Companions joined
  (a 17th group, tapped in their loops so they listen, think and say the time, 9 to 12 seconds),
  still "Coming soon". Checked live.
  Then (13 Nov, about 21:00 UTC) App Store sales are tracked on the back end, for every studio
  app: `app_sales` (one row per line of Apple's daily Sales and Trends summary report, Vector Faces
  and Dice Battles only; LeaseDash, on the same Apple account, is left out) and `app_sales_syncs`
  (each copy, whether it worked), migration `20261113_app_sales.sql`, RLS on with no policies.
  `/api/cron/app-sales` (vercel.json, daily at 14:17 UTC, `Authorization: Bearer $CRON_SECRET`,
  `?days=` to read further back) re-reads the last week from Apple and replaces each day whole
  (`replace_app_sales_day`). Vercel holds ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY_B64 (David chose
  the existing App Store Connect key over a new Sales-only one), ASC_VENDOR_NUMBER and CRON_SECRET.
  `/admin/sales` shows it, owner only (the 💵 Sales button shows only to the owner), and the
  Automation page lists the job. Filled in from 1 Nov 2026; a run by hand on the live site read 14
  days. David's live sales dashboard (a Claude Data artifact) reads the same tables through his
  Supabase connector.
  Then (17 Nov, about 12:20 UTC) App Store rankings are kept too, by the same daily job (no new
  cron): `app_rankings` (migration `20261117_app_rankings.sql`, RLS on with no policies; key
  `day, app_apple_id, kind, name, country`; `kind` 'chart' or 'search', `name` 'Top Paid' /
  'Top Free' / the search words, `rank` null when not in the list, `list_length` how long Apple's
  list was), filled by `hq/src/lib/appRankings.ts` before the sales copy. Only apps Apple's
  Lookup API finds on the US store are recorded (Dice Battles starts on its own at launch). Charts
  are Apple's overall top 100 (rss.marketingtools.apple.com; the old per-category feed now
  answers 403, so there is no Utilities chart); searches are the iTunes Search API, the search
  words per app in `SEARCH_WORDS`. The chart feed sometimes answers 502 or hangs, so charts get
  three tries and the lookup two. A failed read skips its row and is named at the end of the
  `app_sales_syncs` message ("Rankings: 8 read ..."); it never makes a sales run fail. First
  live run, 17 Nov: Vector Faces #1 for "vector faces", not in the top ~175 for the five watch-face
  searches, not in either top 100. CRON_SECRET is a Sensitive variable in Vercel (`env pull` gives
  a placeholder), so a run by hand is `npx vercel crons run /api/cron/app-sales --scope suttonsteam`
  from `hq/`. `changes` row ae62c118 added.
  Then (17 Nov, about 19:30 UTC, David: "can the paper ship studio artifact also track google play
  and also track downloads for lease dash ... and for dice battles i want to see income from in app
  purchases as well"): LeaseDash CRM (App Store id 6829804688, SKU leasedash-ios, same Apple
  account) is in `STUDIO_APPS`, so its App Store downloads are copied too (4 since 7 Nov), and
  `/api/cron/app-sales` now reads 14 days by default (was 7) so a newly added app fills in without
  a run by hand. Google Play is read by a new daily job, `/api/cron/play-reports` (vercel.json,
  14:43 UTC), into `play_installs` (one row per app per day, Google's "Daily User Installs" as
  downloads), `play_sales` (one row per order line of the monthly estimated sales report, buyer's
  currency, `est_proceeds` = price before tax less Google's 15%) and `play_report_syncs`; migration
  `20261117_play_reports.sql`, RLS on with no policies. It signs in with NO key: Vercel's OIDC
  token (`x-vercel-oidc-token`; iss https://oidc.vercel.com/suttonsteam, aud
  https://vercel.com/suttonsteam, sub owner:suttonsteam:project:dice-battles-hq:environment:production)
  is exchanged at Google STS through a Workload Identity provider for the read-only service account
  that Play Console lets read the account's reports bucket. Vercel holds PLAY_REPORTS_BUCKET,
  PLAY_REPORTS_WIF_PROVIDER and PLAY_REPORTS_ACCOUNT once David's Google Cloud and Play Console
  steps are done; until then each run records "not set up" (with the identity above) and the
  dashboard says Google Play is not connected yet. David did those steps the same evening:
  service account play-reports@paper-ship-play (no roles), pool `vercel` / OIDC provider
  `papershipstudio` (condition: that sub only), impersonation granted to that subject only, and
  play-reports invited in Play Console with account-level "View app information and download
  bulk reports" and "View financial data". The first run signed in to Google fine. Play Console
  had no monthly report yet, so no "Copy Cloud Storage URI"; PLAY_REPORTS_BUCKET holds three
  guesses tried in turn, and `pubsite_prod_4972982494017535131` (no `_rev_`; the developer
  account id) is the one that exists: it answered "permission denied" while the new Play
  Console access switched on (Google says up to a day), the `_rev_` names "does not exist". David's sales dashboard has an app picker with
  LeaseDash, a store picker, Downloads and In-app purchase income tiles, and a Downloads/Paid
  sales switch on the daily chart. Tests: `tests/playReports.test.ts`.
  **24 Nov 2026 (David: "the total dollars should be global money ... if money came in from other
  country just convert to usd ... can the dice battles also check revenue that comes from ads"):**
  migration `20261124_fx_and_admob.sql` (applied live) adds `fx_rates` + `to_usd(amount, currency,
  day)` (ECB rate of that day or the last working day before), `admob_earnings`, `admob_syncs` and
  `studio_secrets` (server only). The `http` extension was enabled and used once to backfill ECB
  rates (ILS, 23 Oct - 23 Nov); after that `lib/fxRates.ts` keeps them current from both daily
  jobs and whenever the owner opens /admin/sales. `lib/admob.ts` reads AdMob's network report
  (USD, per app/platform/day, 35 days back) in `/api/cron/app-sales`; AdMob only accepts a
  person's OAuth sign-in, so it is connected once from /admin/sales ("Connect AdMob",
  `/api/admob/connect` -> `/api/admob/callback`). NOT DEPLOYED YET from the session (no Vercel
  token there): run `npx vercel deploy --prod` from hq/. Before Connect works David needs a
  Google Cloud OAuth client (Web application) with redirect URI
  https://papershipstudio.com/api/admob/callback, the AdMob API enabled, the consent screen
  published "In production" (Testing tokens expire in 7 days), and ADMOB_CLIENT_ID /
  ADMOB_CLIENT_SECRET in Vercel. The Paper Ship Studio Sales dashboard (artifact
  5ba9e5bc-ef57-49c2-803e-1921f8b71ab2) was rebuilt the same day: every figure in USD, Sales
  (what buyers paid) vs Your income (store payout + ads), Day/Week/Month/Year/All time picker
  with a stepper, a chart bucketed the same way, AdMob freshness line.
  Reported, not fixed: `fanfare-brass.m4a` true peak +3.3 dBTP (the mono
  downmix in `tools/music` happens after the limiter; fix is downmix before
  `loudnorm`, re-render — a new take for Marc to hear), `music-brass-hot`
  +2.1 dBTP (inaudible under MIX.music 0.4), Pixel fanfare 2 LU louder than
  Brass; per-mount materials in DieMesh/Jungle/Space/ThemedArena never
  disposed (bounded, programs shared). Contact sheets of every die, board,
  screen and Duo layout were rendered for the audit (scratchpad only). Two
  "AUDIT TEST, ignore" rows the website audit left (`messages`
  27f3f9f6…, `ideas` 64f6ac0f…) could not be deleted (the delete needed a
  confirmation); harmless, David or Marc can delete them from the board.
  Instruments on a real phone after launch: GPU memory over 30 Twinkle
  Market battles, effect skins ×20 battles, audio after 10 lobby↔battle
  hot fades, background/foreground ×10, Share ×10 (Caches/GLView ≤ 2).

- **9 Nov 2026 (v1.176.0, update 01a1bdaa, group d8b721bc): the Snow Globe dice is Season 1's free-row die at
  level 20**, David's pick ("Do the village globe but put the houses and trees
  on the design at the corners of the dice"). `snowglobe` in diceSkins.ts /
  patterns.ts, effect `diceSnowGlobe.ts` (snow swirls while rolling, flurry on
  landing, settles at rest, bubbles in the moat). Not seen on a phone: Marc
  should roll it once. Four Twinkle Market FLOOR trials (snow with sleigh
  tracks, woven brick, frozen lake, boardwalk) were rendered for David from
  the scratch worktree; he picked the brick ("I like the brick one, do that"),
  so `marketBrick` replaced `marketCobbles` in the same update and the
  `stringLights` floor fingerprint is re-pinned. Marc should look at the
  market floor on a phone once.
- **8 Nov 2026 (v1.175.0, update 01a1bd9b, group 6e040bb9): the Bauble dice is DELETED and Season 1's level 20
  (free row) is EMPTY** until David picks its replacement. He likes the Snow
  Globe idea; three versions were painted for real and rendered for him
  (Village, Midnight, Blizzard: scratch worktree, not in the tree). The one
  he picks is built as a proper pass die with its own effect, goes into
  `SEASONS` at level 20, and the table-change rule pays it to everyone already
  past 20. The Twinkle Market shoppers now walk round the stalls, parcels and
  lantern posts (`src/arena/marketPath.ts`); the two props nearest the camera
  became lantern posts so the detour fits an iPhone 15's frame.
- **8 Nov 2026 (v1.174.0, update 01a1bc89, group 1713b033): the News tab is
  EMPTY**, at David's request, after the v1.173.0 season-swap post popped up
  on his phone. A post now disappears by itself a month after its date
  (`recentNews` in news.ts, bundled and board alike), and any new or changed
  post is put in chat and waits for a yes from David or Marc before it ships
  (AGENTS.md, Releasing). Phones that already saw the swap popup keep nothing
  of it: the post is gone from the tab.
- **8 Nov 2026 (v1.173.0, update 01a1bbca, group 938375e1): the seasons SWAPPED.**
  David: "swap around season one and season two, so season 2 is the current
  season, but obviously call it season 1 ... go until the end of December, and
  for fire and ice to start on January first." Season 1 is Sugar & Snow,
  Oct–Dec 2026 (`months: 3`); Season 2 is Fire & Ice, Jan 2027 (`earnedFrom:
  '2026-10'`, so Fire/Ice items won in October stay visible and counted); Sun &
  Moon is Season 7 by the numbering rule, so **Feb–May holds only four of the
  five planned seasons — David has to pick which one drops or moves** (see
  docs/seasons-3-to-8.md). Saves from before the swap keep their XP and are
  paid the Sugar & Snow items at the levels already climbed, once per row
  (`SeasonState.table`/`goldTable`). Not yet seen on a phone: Marc should open
  the game, check the pass shows "Season 1 · Sugar & Snow" to 31 Dec, that the
  owed items arrive after one battle, and that his Fire dice are still there.
  Season 3 (February) now has to be built by 15 January.
- **8 Nov 2026 (v1.172.0, update d8394194): Sugar & Snow is BUILT**
  (`SEASONS` in seasonPass.ts; Season 1 since v1.173.0): Gingerbread Village (`gingerbread`,
  structure `icedBiscuit`), the Gingerbread dice, the Bauble dice (free row) and
  the Twinkle Market (`twinklemarket`, `stringLights`), with their own kits,
  jails, hazards, floors, card art and life (gingerbreadLife.tsx,
  marketLife.tsx, snowfall.tsx). Looked at in the browser renderer only, not
  on a phone: Marc should play a battle on each board (they are the running
  season's now) and check the train, the skaters and the dice effects.
- **5 Nov 2026 (v1.170.0, update 74235d88):** share card's board was white on
  iPhone: the capture now has three redraw the scene into a render target
  (`drawBoard`, isXRRenderTarget + RGBA8) instead of blitting the view's MSAA
  buffer. v1.168.0's three-drawn card art is confirmed working on Marc's phone;
  the board half is still to be seen there. Play no longer pays the ad wait
  again after one came up empty (one 6 s deadline, once a session).
- **5 Nov 2026 (v1.169.0, update 2270020c):** friend-code invite on iOS no
  longer puts the link in the text as well as in `url` (Messages drew two cards).
- **5 Nov 2026 (v1.168.0, update 7436920f):** the share card is drawn by three
  (render target + planes, pictures via `{ data: { localUri } }` like fiber's
  native TextureLoader), after the raw-GL card came out blank on Marc's
  iPhone. Confirmed on Marc's phone: the art draws. Ads: tester mode (the admin code) counts as ads removed, so a
  tester never sees one; real ads also need the app live and approved in AdMob.
- **5 Nov 2026 (v1.167.0, update 88bfca8b):** fixed the battle after a win
  drawing with no floor, walls, gatehouse, water or dice (Marc's screenshot).
  three's `resetState()` threw on a phone, because expo-gl's context has no
  `gl.canvas`, and left the depth test off for the session. `src/share/glReset.ts`
  gives the context a canvas. The same throw meant "Share your win" never once
  appeared on a phone, so v1.167.0 is its first real run: check the picture.
- **5 Nov 2026 (v1.166.0, update 543f7baf):** "Share your win" on the victory screen
  (`src/share/`): board captured at the win via expo-gl (MSAA blit first),
  card composed in GL on the tap, shared with React Native's Share. Never run
  on a device before shipping: first check on a phone that the picture is
  upright and not black. `BOARD_ANCHOR` in shareCard.ts tunes which band of the
  board shows. iOS only (Android's Share ignores `url`).
- **5 Nov 2026 (v1.165.0, update 2228ab4b):** all music and jingles are our own (`tools/music/`,
  `assets/sounds/CREDITS.md`): battle tracks pixel/brass/neon in rotation
  (`musicRotation.ts`), each crossfading into its `-hot` version when either
  side is one rescue from winning (`musicIntensity.ts`), a lobby theme on the
  menus, our fanfares, sting, purchase sound, cheer and equip bloop. No credit
  is owed to anyone now; Settings has no credits block. Only judged by
  measurement and on node: Marc should listen on a phone to the build-up
  switch and the lobby level (`MIX.lobby` 0.35). Still pending: the announcer
  voices (Kenney CC0 today), and the share-your-win picture (branch
  feature/share-win).
- **4 Nov 2026 (v1.159.0, update 58345c1d, website deployed):** online
  battles, Practice in Settings, seven dice redrawn, Store renamed Shop,
  the trophy ladder topped at 8,000, Dino Valley hidden (`hidden` in
  products.ts), the Gold Pass mark. Shipped before the App Store
  submission at Marc's request, so the pre-submission pass is re-run on
  this state. **Online battles are ON**: the database half,
  `hq/supabase/migrations/20261104_matchmaking.sql`, was applied on
  4 Nov 2026 through the Supabase connector (`match_queue`,
  `battles.kind`, `claim_match()` service-role only). Below
  100 trophies it is always a rival (`BOT_ONLY_BELOW_TROPHIES`). Done
  in App Store Connect on 4 Nov 2026: `dino_valley` is out of the draft
  submission and removed from sale (the product still exists), the
  draft holds the other 7 purchases, and the coin packs say "Shop".
  The privacy policy, terms and App Review notes describe online play
  since 4 Nov 2026 (website deployed 14:25 UTC, `dpl_8Q2GCdByL4UFJXeb8Ksm26bbzSG4`).
  Still open: online wins are paid on the phone's own word.
- **5 Nov 2026 (v1.163.0, update 67f8d5a3):** the real-player search shows from the first
  frame (`showsSearch` includes `asking`); no computer rival's name before
  the 15 seconds are up (Marc).
- **5 Nov 2026 (v1.162.0, update 8a9c042b, website deployed `dpl_EhzpwSMePjwnYmhWUqH37LDc7r8J`):** Marc's second batch. A reinstall restores
  everything (`src/game/cloudSave.ts`, `POST /api/players/save`, table
  `player_saves`; the keychain keys had a slash and had NEVER been written
  since 7 Sep: fixed, so only a phone that opens v1.162.0 once before being
  deleted keeps its identity). "Play again" after a live battle is a rematch
  invite both must accept (`battle_invites.rematch_of`). News posts
  collapse and expand; a `major` post pops up once after an update
  (`src/game/whatsNew.ts`). Matchmaking no longer latches off for the
  session; a graze during a roll is not a throw; painting pauses behind a
  popup. Migrations `20261105_rematch.sql` and `20261105_player_saves.sql`
  applied through the Supabase connector before the website deploy and the
  OTA update. To test on a phone: open v1.162.0 once, delete, reinstall:
  "Welcome back" card, same friend code. Open: no confirm dialog when both
  the phone and the server have progress (the phone wins); board posts
  cannot be `major` (the feed does not send it).
- **5 Nov 2026 (v1.161.0, update f22413b5, website deployed `dpl_EEcqcXLBsfpwPKjTX1yiud5YjWJ3`):** Marc's four requests of the day. Shop and
  Inventory cards show a sweep of light until their picture lands and the
  open tab's cards paint first (`src/dice/previewLoad.ts`,
  `PreviewLoading.tsx`, `SHELF_SLICE_MS`); a preview never paints on the
  render path. The Tiger, Chicken and Waffles and Watermelon cards are
  composed for the card (`CARD_SAMPLERS` in patterns.ts). Leopard and
  Tiger paint 8x and 6x faster, and `wrappedNoise` reads a lattice table
  (same pixels). Tennis Ball retired like the six ball dice (395 coins
  refunded once). Paper Ship Studio LLC in the About text, the site
  footer and the legal pages (website deployed). Measured only in node:
  Marc should open the Shop with everything unlocked right after an
  update and tap Leopard, Pizza and an arena to see the loading states.
- **4 Nov 2026 (v1.160.0, update f9099fe4):** the Ocean dice flow on
  one 1.8 s clock (`src/dice/oceanFlow.ts`) and splash when they land
  (`src/dice/diceOcean.ts`, effect `ocean`). Marc may want the flow
  slower or faster: `TUNING.ocean.flowSeconds`, an OTA update.
- **4 Nov 2026 (v1.158.0):** the title card is a LOADING screen
  (`src/game/launchReady.ts`: min 0.8 s, cap 12 s) and every picture is
  painted in slices. Shelf pictures and the equipped die are kept
  between launches per `GAME_VERSION`, so every update MUST bump
  `GAME_VERSION` (the release rule already) or players see stale
  pictures. Measured only in node: Marc should try a cold launch twice,
  with everything unlocked and the Pizza or Fish die, and backgrounding
  during loading. The six ball dice are retired (admin mode only; old
  price refunded once). Shipped before the App Store submission at
  Marc's request: the pre-submission pass is re-run on this state.
- **3 Nov 2026 (v1.157.0):** shipped to build 18 BEFORE the App Store
  submission, at Marc's request, so the pre-submission pass on 87adf8e
  no longer counts; it is re-run on the final state. The secret codes
  are fourteen characters from this version; the ten-character ones are
  dead. A speed/loading-screen change (branch feature/fast-start) follows.
- **1 Nov 2026 (v1.155.0):** friend battles were rebuilt (waiting
  room, the friend kept as the opponent, live progress callouts, "On
  now" in the Friends list). Verified against the live API with two
  test players by script, not on two phones: the first family
  two-phone run is the real test. If something is off, the server
  side is `hq/src/app/api/battles/*` and the game side
  `FriendlyWaitOverlay.tsx` and the live beat in DiceDemoScreen.tsx.
- **1 Nov 2026 (v1.154.0):** the migration
  `hq/supabase/migrations/20261101_battle_clock.sql` (a check that a
  battle's winner is a player or 'tie') was applied on 4 Nov 2026,
  once the Supabase connector reached the Dice Battles org again.
  The `changes` table was caught up the same day (v1.142.0 to v1.160.0).
- Neon dice are $0.99 in the game and in App Store Connect (Claude in
  Chrome set the price on 2 Nov 2026).

- **Audit of 17-18 Oct 2026 (v1.110.0).** Game, website and admin
  fixes are live. Still open from it:
  - The database half was applied on 18 Oct 2026 once Supabase was
    reconnected: approvals can only come from David, history rows carry
    the real author, votes are tied to their question and only accepted
    while it is open, a raised question with votes can no longer be
    deleted by whoever raised it, and `/api/bug-report` now files through
    the atomic `report_bug()`. `schema.sql` now also lists `battles`,
    `battle_invites`, `game_news` and `player_profiles.last_seen`.
  - **The Supabase connector holds DROP, UPDATE and DELETE statements
    for a person's approval** and the call times out after 60 s if
    nobody answers; inserts, `create`, `alter policy` and reads go
    straight through. Plan writes around that, or ask David to approve.
  - Auth's leaked-password protection is off (Supabase dashboard →
    Authentication → Passwords). A `wicked` schema shares this database;
    it is not Dice Battles and was left alone.
  - Privacy policy and Terms were rewritten on 23 Oct 2026 at David's
    request to cover purchases, the Gold Pass, friend battles, update
    notifications and Game Center. The copy lives in
    `hq/src/lib/legalCopy.ts`; a `site_content` save only wins if it is
    newer than that copy's `written` date.
  - `schema.sql` is missing `game_news`, `battles`, `battle_invites`
    and `player_profiles.last_seen`, which exist live.
  - Music (6 MB, 96 kHz AAC) and the WAV voice lines could be
    re-encoded for about 3 MB less; needs a listen test first.

- **Invite links need a BUILD before they open the game** (v1.92.0,
  17 Sep 2026). Sharing a friend code works over the air today: the
  share sheet, the written message, and the preview card with the
  game's logo on it. The last step does not, and cannot until Apple
  bakes it in — `app.json` now carries `scheme: "dicebattles"` and
  `ios.associatedDomains`, and neither reaches a phone through
  `eas update`. Until a new build ships, a tapped link opens
  `papershipstudio.com/add/<code>`, which shows the code big enough to
  type into the game by hand.

  The website half is already live: the page, its Open Graph tags, the
  1200×630 card at `hq/public/images/dice-battles-card.png`, and
  `/.well-known/apple-app-site-association` (served as
  `application/json` by a rule in `hq/next.config.ts` — Apple refuses
  any other content type, silently).

  **The build cannot be run from a fresh session, and it is worse than
  a missing file.** Checked properly on 18 Sep 2026 rather than assumed:

  - `eas.json`'s production profile is `credentialsSource: "local"`, and
    `credentials.json` is not in a fresh container — nor are
    `~/.dice-battles-credentials/` or `~/.appstoreconnect/private_keys/`,
    which live outside the repo on purpose.
  - Switching that profile to `remote` does NOT help. Tried it:
    *"Distribution Certificate is not validated for non-interactive
    builds. Credentials are not set up."* EAS holds no iOS credentials
    for this project on its servers — every build so far has used local
    ones.
  - **And the old credentials would not be enough anyway.** Universal
    links need the **Associated Domains** capability enabled on the App
    ID *and* a provisioning profile that carries it (Apple's own
    requirement — see "Supporting associated domains"). The profile
    build 9 used predates the entitlement, so restoring the old files
    and rebuilding would produce a binary whose links silently do
    nothing. The capability has to be enabled and the profile
    regenerated, which needs an Apple login.

  **Done on 20 Sep 2026, with an App Store Connect API key David
  supplied** (key `6RT224Y3XP`; the issuer id is unchanged and the key
  has Admin access, both verified against the live API):

  - **`ASSOCIATED_DOMAINS` is now enabled on the App ID.** It was not
    before — the App ID carried only `GAME_CENTER` and
    `IN_APP_PURCHASE`. This was the one step that genuinely required
    Apple account access, and it is the step that makes a universal
    link possible at all.
  - **Both existing provisioning profiles went `INVALID` as a result**,
    which is what Apple does to every profile for an App ID whose
    capabilities change. They were `IOS_APP_STORE` profiles expiring
    2027-08-17. A new profile has to be issued; this is expected, not a
    fault.
  - `eas.json`'s production profile is now `credentialsSource:
    "remote"`, so EAS will generate the certificate and profile itself.

  **What is still not done: the build.** `eas build --non-interactive`
  only VALIDATES credentials, it never creates them — *"Distribution
  Certificate is not validated for non-interactive builds. Run this
  command again in interactive mode."* Creating them by hand through
  the API instead (generate a key, POST /v1/certificates, POST
  /v1/profiles) is blocked in this environment as a secret-store write,
  which is a fair guard: it mints a new signing identity on a personal
  Apple account.

  There is exactly one distribution certificate on the account
  (`53S59K9KFQ`, expires 2027-08-17) and this repo does not have its
  private key.

  So the build needs one interactive run, from any computer with Node —
  **not a Mac; EAS builds iOS in the cloud**:

  ```
  npx eas-cli login
  npx eas-cli build --platform ios --profile production
  ```

  EAS then offers to make the certificate and profile, and the profile
  it makes will carry the Associated Domains entitlement because the
  capability is already on the App ID.

  Side note: probing this incremented EAS's stored `buildNumber` from 9
  to 11 without producing a build. Harmless — it only has to increase.
- **Resend not connected** — ticket replies cannot email anyone yet
- **The hourly bug-watch routine is unproven** — created, but whether it
  keeps database and email access when it fires automatically is not yet
  confirmed. `/admin/automation` shows nothing under "what has actually
  happened" if it silently failed.
- **The icon set is settled, and reaches phones in the next build.** The
  three files `app.json` actually points at are
  `assets/icon/light.png`, `dark.png` and `tinted.png` — the "Perfect
  Match" design in the three appearances iOS 18 asks for.
  The old single `assets/icon.png` was a superseded orphan that nothing
  referenced; it was deleted in the 9 Nov 2026 audit. An icon is compiled in rather than sent
  over the air, so what is on a phone today is whatever build 5 carried.
- **Android now has a build, but has never shipped to a store.** The
  first Android APK was built 20 Aug 2026 (`eas build --platform android
  --profile adhoc`), on the `main` channel, so it receives every
  `eas update` exactly as the TestFlight build does. There is still no
  Play Console account (that is $25 once, against Apple's $99 a year).

  The APK matters beyond Android itself: it installs from a link with no
  developer account, no device registration and **no age check**, which
  is the wall that stops under-13s using TestFlight. If testers under 13
  need the real app, Android is the only route that does not require
  Apple's permission.

  Nobody has yet played it on Android. Expect rough edges; the app has
  only ever been exercised on iOS.

  Note for whoever builds next: the first attempt failed with
  `Connection reset` while EAS downloaded Gradle itself. That is Expo's
  network, not this repo — retry rather than change anything.
- **Paper Ship Studio LLC** since 5 Nov 2026 (Marc). The game's
  copyright line, the site footer and the legal pages name the LLC; the
  Apple developer account is still Individual until David converts it.
  NJ entity ID 0451555924 (filed 4 Nov 2026). **D-U-N-S number
  150077227**, created by Dun & Bradstreet on 12 Nov 2026 (case
  11240519, after a phone call; the record says "available in 24-48
  hours", so Google's and Apple's lookups may fail until 14 Nov). The
  D&B record spells the name PAPER SHIP STUDIO LLC, Oakhurst NJ, legal
  form "Corporation"; Google Play and Apple match the name and address
  against it exactly. papershipstudio.com is verified in Google Search
  Console (DNS TXT at Cloudflare, 12 Nov; keep the record) for the Play
  Console organization change, which is in progress.

- **Google Play, live since late November 2026:** Dice Battles: Color Rush
  (com.dmsutton.dicebattles, phones and tablets) and Vector Faces for Wear OS
  (com.papershipstudio.vectorfaces). Both store pages answer publicly. The
  website shows "Get it on Google Play" on /apps/dice-battles-color-rush and
  "Wear OS watch? Get it on Google Play" on /apps/vector-faces, switched by
  `PLAY_STORE_LIVE` and `VECTOR_FACES_GOOGLE_PLAY_LIVE` in
  `hq/src/lib/appStore.ts` (plain text in the site's style, not Google's badge).
  **Deploy the website only from a branch that has the Vector Faces pages**
  (PR #14, `claude/pensive-bell-squkg9`) until that PR is merged into the
  default branch. On 25 Nov a deploy from `claude/app-store-launch-backend-pxkfnb`
  (which lacked them) took /apps/vector-faces, the sales and Google Play cron
  jobs and the newer privacy policy off the live site until it was redeployed
  from the merged branch on 26 Nov.

## Conventions worth not rediscovering

- Every OTA update gets a `CHANGELOG.md` version recording **who asked
  for it**, and the same version goes in the `eas update --message`.
- The game's test suite is headless (`tests/`, tsx-based, no jest).
  Logic that needs testing gets split out of React Native-touching files
  — see `settle.ts`, `slider.ts`, `bugReportValidation.ts`.
- Public site pages are `force-dynamic` because they read editable copy
  from `site_content` on every request. Each has a code-level fallback so
  a missing row can never blank a page.
- The public pages read content through the **service role**, not an
  anonymous browser key — a visitor is never signed in.

## Sales dashboard money (3 Dec 2026)

- **AdMob is connected.** Google Cloud project paper-ship-play: AdMob API on, Google Auth Platform
  set up (External, published In production, branding papershipstudio.com), web client
  "Sales dashboard AdMob" with redirect https://papershipstudio.com/api/admob/callback.
  ADMOB_CLIENT_ID and ADMOB_CLIENT_SECRET are in Vercel (production); David connected his account
  from /admin/sales, and the first read stored 7 app-days ($0.08). `/api/cron/app-sales` reads it
  every morning into `admob_earnings`.
- **Apple 5xx:** on 3 Dec Apple answered "An unexpected error occurred on the server side" for
  2 Dec; re-running the cron (Vercel > Cron Jobs > Run) filled it. Commit 9859c11 retries a day up
  to three times; it is pushed but NOT DEPLOYED yet (needs `npx vercel deploy --prod` from hq/ in a
  session with VERCEL_TOKEN; a Vercel "Redeploy" reuses the old files). Until then a missed day
  fills itself in the next morning, since every run re-reads 14 days.
