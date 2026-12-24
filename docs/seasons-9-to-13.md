# Seasons 9 to 13 (August to December 2027)

Built 24 Dec 2026 at David's ask ("think of ideas for seasons for the
rest of 2027 and then build the dice and arenas for them"). Each season
follows the pass layout: Gold arena at level 6, Gold dice at 12, Free
dice at 20, Gold arena at 30.

| # | Month | Season | Arenas | Dice (gold, free) |
|---|-------|--------|--------|-------------------|
| 9 | Aug 2027 | Reef & Deep | Galleon, Kelp Forest | Coral, Jellyfish |
| 10 | Sep 2027 | Tick & Doodle | Clock Tower, Crayon Valley | Clockwork, Chalk |
| 11 | Oct 2027 | Harvest & Haunt | Pumpkin Patch, Haunted Manor | Scarecrow, Ghost |
| 12 | Nov 2027 | Frontier & Fortune | Gold Mine, Frontier Town | Nugget, Sheriff |
| 13 | Dec 2027 | Fireside & Flurry | Fireside Lodge, Ski Slope | Knit, Snowman |

Notes
- Season 10 was first planned as "Clockwork & Crayon", but a Crayon
  dice and a Pumpkin dice already existed, so Chalk and Scarecrow took
  their places.
- Nothing here is scary: the Haunted Manor is the friendly kind.
- Not done in this change: no OTA update, no News post (needs a yes
  from David or Marc), no `changes` table row.
- Shared building blocks: `src/arena/seasonKit.tsx` (walls, corners,
  drifting life) and per-dice painter files `src/dice/paint<Name>.ts`.
