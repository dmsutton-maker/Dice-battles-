import { ArenaId } from './arenas';
import { ARENA_THEMES, ThemedArenaId } from './themeData';

/** Every themed arena's look, read out of its theme. */
function themedLooks(): Record<ThemedArenaId, ObstacleLook> {
  const out = {} as Record<ThemedArenaId, ObstacleLook>;
  for (const id of Object.keys(ARENA_THEMES) as ThemedArenaId[]) {
    out[id] = ARENA_THEMES[id].look;
  }
  return out;
}

/**
 * What the two hazards LOOK like, and what they are called, in each
 * battlefield.
 *
 * Both were drawn identically everywhere: a green grassy sphere and a blue
 * pool with a cut-stone rim around it. That is a castle moat and a castle
 * lawn, and it was being placed in a rainforest and on an orbiting station
 * alike — a grass hill on a space station, as David put it. The hazards are
 * the most-looked-at things on the board after the dice, because they are
 * what you are trying to roll around, so drawing them the same everywhere
 * undid a good deal of the work of making the arenas different.
 *
 * The PHYSICS never changes. Same sphere in the same place, same square
 * hole in the floor — Hard is Hard whichever battlefield you are on, and
 * a hazard that behaved differently by arena would make the choice of
 * arena a choice of difficulty. Only the dressing and the words change.
 */

/**
 * What the bump IS on each board — drawn by src/arena/hazardShapes.ts. One per
 * board, from the table in docs/board-redesign.md.
 */
export type MoundKind =
  | 'hill' | 'rubble' | 'stump' | 'bulkhead' | 'dune'
  | 'leafPile' | 'iceBoulder' | 'crystals' | 'cloud' | 'boulder'
  | 'snowman' | 'smokingRock' | 'haystack' | 'sandcastle' | 'gumdrop'
  | 'mushroom' | 'treasure' | 'anemone' | 'acUnit' | 'beachBall'
  | 'eggNest'
  // Season 2 of the pass (21 Oct 2026): the Sun Temple's altar and the
  // Moon Garden's stone lantern.
  | 'sunAltar' | 'moonLantern'
  // Sugar & Snow (8 Nov 2026): a drift of sugar snow; a heap of wrapped parcels.
  | 'sugarDrift' | 'parcelPile'
  // Wind & Wings (11 Dec 2026): the Butterfly House's round bed of flowers.
  | 'flowerBed'
  // Rumble & Rain (11 Dec 2026): Lighthouse Point's coil of thick rope.
  | 'ropePile'
  // Rumble & Rain (11 Dec 2026): Rainforest Falls' fallen log, broken over a hummock of moss.
  | 'mossyLog'
  // Bamboo & Blossom (11 Dec 2026): Panda Grove's heap of swept bamboo leaves, a chewed stalk left on top.
  | 'bambooLeaves'
  // Bamboo & Blossom (11 Dec 2026): Lotus Pond's heap of round stepping stones, moss between them, a lotus bud on the top one.
  | 'steppingStones'
  // Shield & Scale (11 Dec 2026): the Jousting Field's heap of loose hay, a knight's helmet dropped on top.
  | 'hayPile'
  // Shield & Scale (13 Dec 2026): Dragon's Peak's heap of gold coins, a crown on top and a goblet tipped over in it.
  | 'goldHeap'
  // Wind & Wings (13 Dec 2026): Kite Hill's molehill, fresh crumbly earth with the mole looking out of the top.
  | 'molehill'
  // Big Top & Boardwalk (13 Dec 2026): the Big Top's cannon, the human-cannonball cannon on its striped carriage, its barrel pointing up out of the top.
  | 'circusCannon'
  // Big Top & Boardwalk (13 Dec 2026): the Seaside Fair's sandcastle, a heap of sand tipped out of a pail and patted round, shells pressed into it, a paper windmill stuck in the top.
  | 'pailCastle'
  // Coin shop (14 Dec 2026): the Speedway's stack of tires, painted rings one on another, a traffic cone stood in the top.
  | 'tireStack'
  // Coin shop (14 Dec 2026): the Treehouse's pile of cushions, a patchwork quilt heaped over pillows with a teddy bear sat on top.
  | 'cushionPile'
  // Coin shop (14 Dec 2026): the Campsite's campfire, a ring of stones round split logs and a low flame, marshmallows on sticks leaned in over it.
  | 'fireRing'
  // Coin shop (14 Dec 2026): Mini Golf's giant golf ball, white and dimpled all over, sat in the cup of a coral tee.
  | 'golfBall'
  // Coin shop (14 Dec 2026): the Aquarium's giant clam, shut, its two ribbed shells meeting in a wavy line with a ribbon of turquoise showing between them.
  | 'clamShell'
  // Coin shop (14 Dec 2026): the Bakery's giant round loaf, a dome of crust scored with an ear of wheat, sat in the linen it proved in.
  | 'domedLoaf'
  // Coin shop (14 Dec 2026): the Train Station's stack of travel trunks and suitcases, strapped and brass cornered, a hat box on the top of it.
  | 'trunkStack'
  // Coin shop (14 Dec 2026): the Skate Park's pump bump, a rounded mogul of concrete with rings painted round it and arrows over its top.
  | 'pumpBump'
  // Coin shop (14 Dec 2026): the Bowling Alley's giant bowling ball, polished teal with a paler swirl through it, its three holes in the top, sat in a pale ring.
  | 'giantBowlingBall'
  // Coin shop (14 Dec 2026): the Arcade's giant push button, a glossy aqua cap in a steel collar in a dark ring.
  | 'pushButton'
  // Coin shop (14 Dec 2026): the Hedge Maze's sundial, a round stone plinth in two steps with a bronze dial on it, plain ticks round the dial and a gnomon standing in the middle.
  | 'sundial'
  // Coin shop (14 Dec 2026): the Ice Rink's giant curling stone, polished speckled granite with a pale striking band round it and a teal handle on top.
  | 'curlingStone'
  // Coin shop (14 Dec 2026): the Swimming Pool's giant swim ring, a fat inflatable ring in coral and cream stripes with a beach ball in pastel panels sat in the middle of it.
  | 'swimRing'
  // Coin shop (14 Dec 2026): the Construction Site's heap of sand, raked in rings with gravel through it, a shovel stuck in the top and a little survey flag beside it.
  | 'sandHeap'
  // Reef & Deep (24 Dec 2026): the Sunken Galleon's heap of gold coins and gems spilling from a tipped chest.
  | 'treasurePile'
  // Reef & Deep (24 Dec 2026): the Kelp Forest's heap of grey rock covered in purple sea urchins, a starfish on top.
  | 'urchinReef'
  // Tick & Doodle (24 Dec 2026): the Clock Tower's heap of loose brass cogs and gears piled in a mound.
  | 'cogHeap'
  // Tick & Doodle (24 Dec 2026): Crayon Valley's heap of pencil shavings, curls of yellow, pink and blue with a rubber on the top.
  | 'shavingHeap'
  // Harvest & Haunt (24 Dec 2026): the Pumpkin Patch's heap of little pumpkins and gourds in orange, cream and green.
  | 'gourdHeap'
  // Harvest & Haunt (24 Dec 2026): the Haunted Manor's heap of wrapped sweets in purple, orange and green, a lollipop on the top.
  | 'treatHeap'
  // Frontier & Fortune (24 Dec 2026): the Gold Mine's heap of broken rock studded with gold nuggets, one big nugget on the top.
  | 'oreHeap'
  // Frontier & Fortune (24 Dec 2026): Frontier Town's heap of tumbleweeds, tangled round balls of dry straw piled in a mound.
  | 'tumbleHeap'
  // Fireside & Flurry (24 Dec 2026): the Fireside Lodge's heap of cushions and folded blankets, a knitted hat with a pompom on the top.
  | 'blanketHeap'
  // Fireside & Flurry (24 Dec 2026): the Ski Slope's snow mogul, a smooth white bump with ski tracks over it and a little flag on the top.
  | 'mogulBump'
  // New members go ABOVE this comment, one per line, so six seasons can
  // be built side by side and merge cleanly. The ; stays on its own line.
  ;

/**
 * What the pit IS on each board. The physics is the same square hole for
 * all of them; see src/arena/hazardShapes.ts for how each is dressed round it.
 */
export type PitKind =
  | 'moat' | 'candlePool' | 'lake' | 'hatch' | 'quicksand'
  | 'puddle' | 'iceHole' | 'chasm' | 'cloudGap' | 'crater'
  | 'frozenPond' | 'lava' | 'mud' | 'tidePool' | 'chocolate'
  | 'spring' | 'cargoHatch' | 'whirlpool' | 'skylight' | 'toyBox'
  | 'tarPit'
  | 'sunWell' | 'moonPond'
  // Sugar & Snow (8 Nov 2026): a pond of hot chocolate; a hole in a skating pond's ice.
  | 'cocoaPond' | 'skatingPond'
  // Wind & Wings (11 Dec 2026): the Butterfly House's lily pool.
  | 'lilyPool'
  // Rumble & Rain (11 Dec 2026): Lighthouse Point's pool of swirling sea water among the rocks.
  | 'rockPool'
  // Rumble & Rain (11 Dec 2026): Rainforest Falls' plunge pool, a little waterfall spilling into it over the rocks.
  | 'plungePool'
  // Bamboo & Blossom (11 Dec 2026): Panda Grove's stream, running between smooth river stones under a bamboo spout.
  | 'brook'
  // Bamboo & Blossom (11 Dec 2026): Lotus Pond's koi pond in a red-lacquer frame, two koi on the water.
  | 'koiPond'
  // Shield & Scale (11 Dec 2026): the Jousting Field's horse trough, a timber frame round the water, an iron horseshoe on the rim.
  | 'horseTrough'
  // Shield & Scale (13 Dec 2026): Dragon's Peak's treasure hole, a hole in the rock with the dragon's coins at the bottom.
  | 'treasureHole'
  // Wind & Wings (13 Dec 2026): Kite Hill's rabbit hole, a burrow in the turf with a rabbit looking up out of it.
  | 'rabbitHole'
  // Big Top & Boardwalk (13 Dec 2026): the Big Top's trap door in the ring, its two leaves hanging open, a crash mat and confetti down below.
  | 'trapDoor'
  // Big Top & Boardwalk (13 Dec 2026): the Seaside Fair's gap in the boards, broken planks round a hole in the pier with the sea below, a striped trestle put across the end of it.
  | 'pierGap'
  // Coin shop (14 Dec 2026): the Speedway's pothole, a hole in the tarmac with a puddle at the bottom, roadworks boards and cones round it.
  | 'pothole'
  // Coin shop (14 Dec 2026): the Treehouse's open hatch, the trapdoor in the deck thrown back on its hinges, a rope ladder going down through the leaves.
  | 'ladderHatch'
  // Coin shop (14 Dec 2026): the Campsite's fishing hole, river stones round a pool, a rod left across them with its float on the water, a pail beside it.
  | 'fishingHole'
  // Coin shop (14 Dec 2026): Mini Golf's cup, the hole itself made oversized: a round white cup sunk in a dished square of felt, a ball at the bottom, its flag stood beside it.
  | 'golfCup'
  // Coin shop (14 Dec 2026): the Aquarium's touch pool, real water in a rim of smooth stones, starfish lying on it and a ray gliding under.
  | 'touchPool'
  // Coin shop (14 Dec 2026): the Bakery's mixing bowl, a big steel bowl sunk in the counter with a thick swirl of batter in it, the whisk laid down beside it.
  | 'mixingBowl'
  // Coin shop (14 Dec 2026): the Train Station's track bed, a length of the line sunk in the platform with its ballast, sleepers and two rails.
  | 'trackBed'
  // Coin shop (14 Dec 2026): the Skate Park's mini bowl, a drained round hollow of concrete with a band of tile under its coping, a drain at the bottom and a board left in it.
  | 'miniBowl'
  // Coin shop (14 Dec 2026): the Bowling Alley's ball return, the mouth of the chute under the floor, rollers between two rails and a ball waiting on them.
  | 'ballReturn'
  // Coin shop (14 Dec 2026): the Arcade's token chute, a square hopper of brushed steel sloping in to a slot, tokens and a ticket lying on its sides and tokens that missed lying round its lip.
  | 'tokenChute'
  // Coin shop (14 Dec 2026): the Hedge Maze's wishing well, real water in two courses of cut stone, lily pads on it, a frog on the rim, the bucket on one corner and coins lying on the stones.
  | 'wishingWell'
  // Coin shop (14 Dec 2026): the Ice Rink's hole in the ice, sawn square, blue white cut sides going down to dark moving water with chips of ice afloat in it, the sawn blocks stacked beside it.
  | 'iceCut'
  // Coin shop (14 Dec 2026): the Swimming Pool's hot tub, real bubbling water in a coping of cream stone, a step down into it, a chrome rail and a small swim ring afloat.
  | 'hotTub'
  // Coin shop (14 Dec 2026): the Construction Site's dig, a square excavation with shored timber sides, a ladder down one of them, two pipes across the bottom and a puddle between them.
  | 'shoredDig'
  // Reef & Deep (24 Dec 2026): the Sunken Galleon's hole in the deck, splintered planks round the edge, a coil of rope, and the dark of the hold below.
  | 'brokenDeck'
  // Reef & Deep (24 Dec 2026): the Kelp Forest's whirlpool, a swirl in the sand ringed with kelp roots and pebbles.
  | 'kelpWhirl'
  // Tick & Doodle (24 Dec 2026): the Clock Tower's gear shaft, a deep brass-ringed well with cogs turning in the dark.
  | 'gearShaft'
  // Tick & Doodle (24 Dec 2026): Crayon Valley's spill of purple paint, a glossy pool with splashes round it and a brush lying beside.
  | 'paintSpill'
  // Harvest & Haunt (24 Dec 2026): the Pumpkin Patch's pit of orange pumpkin mush, a swirl ringed with seeds and rinds.
  | 'mushPit'
  // Harvest & Haunt (24 Dec 2026): the Haunted Manor's pit of glowing green slime, a swirl ringed with stones and bubbles.
  | 'slimePit'
  // Frontier & Fortune (24 Dec 2026): the Gold Mine's shaft, a square dark drop edged with timber planks and a coil of rope.
  | 'mineShaft'
  // Frontier & Fortune (24 Dec 2026): Frontier Town's sinkhole, a round dark hole in the dust with cracks running out from its edge.
  | 'sinkhole'
  // Fireside & Flurry (24 Dec 2026): the Fireside Lodge's pool of hot cocoa, with marshmallows floating round its rim.
  | 'cocoaPool'
  // Fireside & Flurry (24 Dec 2026): the Ski Slope's crevasse, a deep blue crack in the snow with icicles round its lip.
  | 'iceCrevasse'
  // New members go ABOVE this comment, one per line, so six seasons can
  // be built side by side and merge cleanly. The ; stays on its own line.
  ;

export interface ObstacleLook {
  /** The bump the dice deflect off. */
  mound: {
    /** What it is drawn as. Never changes its size: see hazardShapes.ts. */
    kind: MoundKind;
    color: string;
    /** Rougher for earth and rock, smoother for metal. */
    roughness: number;
    metalness: number;
  };
  /** The hole in the floor that swallows a die. */
  pit: {
    /** What it is drawn as. Never changes the hole: see hazardShapes.ts. */
    kind: PitKind;
    /** The void below, which a sinking die silhouettes against. */
    depths: string;
    /** The surface: water, or something else entirely. */
    surface: string;
    surfaceOpacity: number;
    /** How reflective the surface reads. */
    surfaceRoughness: number;
    /** The ring right at the edge — foam, or a lit warning strip. */
    edge: string;
    /**
     * Real water: drawn as moving water with waves and lapping foam
     * (src/arena/water.tsx) rather than a flat surface. David, 30 Sep
     * 2026: "I wanna see the water moving in all the ponds." Left off for
     * the pits that are not water at all — lava, sand, a hatch.
     *
     * It also keeps the board drawing between rolls (DiceDemoScreen), so
     * the whirlpool carries it too even though it has its own shader.
     */
    water?: true;
    /**
     * The border's colour, and roughly what it is: `stone` a cut kerb,
     * `bank` a soft lip, `hull` a metal coaming. Which pieces are actually
     * drawn round the hole is decided by the pit's `kind` (hazardShapes.ts);
     * this carries the board's own colour for them. Null for a pit whose
     * edge is not a border at all — clouds, damp sand.
     */
    border: { kind: 'stone' | 'bank' | 'hull'; color: string } | null;
  };
  /** What to call the pit, in the difficulty hint and the splash callout. */
  words: {
    /** "the pond", "the lake", "the hatch" — used mid-sentence. */
    pit: string;
    /** What the mound is called. */
    mound: string;
    /** The callout when a die goes in. */
    sink: string;
  };
}

const CASTLE_DAY: ObstacleLook = {
  mound: { kind: 'hill', color: '#7fae66', roughness: 0.85, metalness: 0 },
  pit: {
    kind: 'moat',
    water: true,
    depths: '#0a2c4a',
    surface: '#2f9be2',
    surfaceOpacity: 0.62,
    surfaceRoughness: 0.12,
    edge: '#dff2ff',
    border: { kind: 'stone', color: '#8a7c66' },
  },
  words: {
    pit: 'pond',
    mound: 'hill',
    sink: 'Splash! A dice fell in the pond!',
  },
};

export const OBSTACLE_LOOKS: Record<ArenaId, ObstacleLook> = {
  ...themedLooks(),
  castle: CASTLE_DAY,

  // The same castle later in the day. Grass goes blue-green as the light
  // leaves it, and the water picks up the sky rather than staying noon-blue.
  // The courtyard of a ruin rather than a working castle (docs/board-
  // redesign.md): the hill is a heap of fallen stones under ivy, and the
  // moat a still reflecting pool with candles floating on it, catching
  // the sunset.
  castleSunset: {
    mound: { kind: 'rubble', color: '#5c8455', roughness: 0.88, metalness: 0 },
    pit: {
      kind: 'candlePool',
      water: true,
      depths: '#161036',
      surface: '#7a6cb8',
      surfaceOpacity: 0.66,
      surfaceRoughness: 0.14,
      edge: '#ffc99a',
      border: { kind: 'stone', color: '#6b5f52' },
    },
    words: {
      pit: 'reflecting pool',
      mound: 'rubble heap',
      sink: 'Splash! A dice fell in the reflecting pool!',
    },
  },

  // A lake, not a pool. The giveaway on the old one was the cut-stone kerb
  // running round it in a straight square — nothing in a rainforest has
  // that. Soft earth bank instead, and the water is the green-brown of
  // standing water under a canopy rather than swimming-pool blue.
  jungle: {
    mound: { kind: 'stump', color: '#5f7d3f', roughness: 0.95, metalness: 0 },
    pit: {
      kind: 'lake',
      water: true,
      depths: '#08251c',
      surface: '#2f8f74',
      surfaceOpacity: 0.7,
      surfaceRoughness: 0.2,
      edge: '#a9d8b6',
      border: { kind: 'bank', color: '#5c4a2e' },
    },
    words: {
      pit: 'lake',
      mound: 'mossy stump',
      sink: 'Splash! A dice fell in the lake!',
    },
  },

  // Nothing grows here and there is no water. The bump is a bulkhead dome
  // in the deck plating, and the hole is an open hatch onto the drop — a
  // die does not sink, it falls out of the station. The physics is the
  // identical square hole; only what you see round it changes.
  space: {
    mound: { kind: 'bulkhead', color: '#8d94a3', roughness: 0.4, metalness: 0.55 },
    pit: {
      kind: 'hatch',
      depths: '#04050c',
      surface: '#0b1b3a',
      // Barely there: this is a view down into the dark, not a liquid.
      surfaceOpacity: 0.22,
      surfaceRoughness: 0.9,
      edge: '#39d7ff',
      border: { kind: 'hull', color: '#5b6478' },
    },
    words: {
      pit: 'hatch',
      mound: 'bulkhead dome',
      sink: 'Gone! A dice fell through the hatch!',
    },
  },
};

export function obstacleLook(arenaId: ArenaId): ObstacleLook {
  return OBSTACLE_LOOKS[arenaId] ?? CASTLE_DAY;
}

/*
 * The sixteen themed arenas carry their look INSIDE their theme
 * (themeData.ts), because a theme without hazard dressing is exactly how
 * the grass-hill-on-a-space-station bug happened. They are merged into
 * the record below.
 */
