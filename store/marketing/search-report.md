# Store search: what was measured, and what changed (14 Dec 2026)

David: "Start store search." The game had 28 iPhone downloads and 1 Google Play
download since launch (2 Dec). His own social accounts are not an option, and
family and friends already have the link.

## How the two stores search

- **Apple** searches only the app's **name, subtitle and keyword list** (plus
  in-app purchase names). The long description does not count. The subtitle
  and keywords can only change with a **new App Store version**.
- **Google Play** reads the name, the short description and the **long
  description**, and ranks heavily on installs. The listing can change any day.

## Where the game stood (US, measured 14 Dec 2026)

App Store: #2 for "dice battles", #1 for "dice battles color rush", #63 for
"color dice". **Not in the top 200 for any family or dice search**: "dice game",
"family games", "family board game", "two player games", "kids dice game",
"games for kids and grandparents", and more.

Google Play: found only by the full name "dice battles color rush"; shows "1+"
downloads.

## Where a new game can win

The median number of ratings among the top 10 results, from Apple's own
search (lower = easier to break into):

| Search | Median ratings, top 10 |
|---|---|
| colorblind games | 6 |
| jail break game | 192 |
| dice race | 482 |
| family board game | 1,045 |
| kids dice game / dice game for kids | 1,755 |
| matching dice game | 1,845 |
| free the prisoners | 1,962 |
| games for kids and adults | 2,203 |
| family dice game | 3,274 |
| dice game (for comparison) | 21,286 |
| board games (for comparison) | 191,300 |

## What changed

| Where | Before | Now |
|---|---|---|
| Apple subtitle (`subtitle.txt`) | Match the colors, free them (live) | Family Dice Game for All Ages |
| Apple keywords (`keywords.txt`) | colour,match,family,board,2,player,split,screen,colorblind,offline,party,roll,trophy,online (live) | kids,board,colorblind,jail,break,prisoner,race,match,grandparents,grandkids,2,player,offline,party |
| Play short description | Roll two dice, match the colors, free the prisoners. A dice game for everyone. | Family dice game for all ages: roll two dice, match colors, free your prisoners! |
| Description (both stores) | — | One new line: "A family dice game for all ages: kids, parents and grandparents playing the same board game together, on one phone or online." |
| Website game page | Title "Dice Battles: Color Rush — Paper Ship Studio" | "Dice Battles: Color Rush — a free family dice game for all ages", and the description starts "A free family dice game for iPhone, iPad and Android." |

The subtitle and keywords together, with "Dice" in the name, let Apple match
"family dice game", "kids dice game", "dice game for kids", "family board game",
"colorblind games", "dice race", "jail break game", "games for grandparents" and
"2 player dice game". Keywords skip every word already in the name or subtitle,
because Apple counts each word once.

## When each goes live

- **Website:** with the next deploy.
- **Google Play:** with the next listing upload (`google-play.yml`, action
  `listing`), or pasted in Play Console → Main store listing.
- **App Store subtitle and keywords:** with the next App Store version
  submission. They are staged in `store/` for it.

Measure again two weeks after each goes live, with the same searches.
