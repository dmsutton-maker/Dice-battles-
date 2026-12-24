import { ObstacleLook } from './obstacleLooks';
import type { ArenaLighting } from './arenas';

/**
 * The sixteen themed battlefields, as DATA.
 *
 * David asked on 26 Aug 2026 for "about 15-20 new arenas", some bought
 * with coins and some earned with trophies. The four originals are each a
 * five-hundred-line bespoke scene; sixteen more at that size would be
 * eight thousand lines that nobody could keep visually consistent — and
 * consistency is what an arena SET needs, because every one of them has
 * to hold the same tray, the same jail, the same retreat and the same
 * hazards in the same places (src/game/stations.ts) or the figures stand
 * inside the scenery.
 *
 * So the sixteen share one renderer (ThemedArena.tsx) and differ only in
 * this file: colours, materials, which props stand where, what the sky
 * holds, what the hazards look like and what they are called. A theme is
 * ~40 lines a designer can read top to bottom.
 *
 * This file is deliberately free of React and three.js, so the test suite
 * can check every theme — palette contrast, prop placement against the
 * figure slots, economy routes — without a renderer.
 *
 * DISTINCTNESS RULE, learned the hard way twice (the Sunset Castle bug,
 * the Cups icon): no two themes may share a biome. One snow, one desert,
 * one lava. Where two lean on similar hues (autumn's orange and the
 * volcano's) the difference is carried by VALUE as well — autumn is a
 * bright day, the volcano is night lit from below.
 */

/** What kind of standing prop to draw. Each is ~15 lines of ThemedArena. */
export type PropKind =
  | 'pine'          // conical tree; snowCap tints the tips
  | 'roundTree'     // trunk + sphere canopy (autumn/farm woods)
  | 'palm'
  | 'cactus'
  | 'rock'
  | 'crystal'       // emissive shard cluster
  | 'mushroom'      // stem + glowing cap
  | 'snowman'
  | 'lollipop'      // candy stick + disc
  | 'umbrella'      // beach parasol
  | 'shipMast'      // hull + mast + sail, for the cove
  | 'barn'          // box + gable roof
  | 'hayBale'
  | 'coral'         // branching cones
  | 'seaweed'       // wavy emissive ribbons
  | 'lavaPool'      // emissive disc in dark rock
  | 'cityTower'     // dark slab + lit window texture
  | 'cloudIsle'     // floating cloud puff platform
  | 'toyBlock'      // big coloured cube
  | 'balloon'
  | 'moonRock'      // pale crater boulder
  | 'lantern'       // post + warm glow head
  // Added 26 Aug 2026 when David asked for "some extra decorations on
  // them to make them look better". All cheap; sixteen arenas multiply.
  | 'flowers'       // a little clump of stems with coloured heads
  | 'bush'          // rounded shrub, optionally berried
  | 'pebbles'       // a low scatter of stones
  | 'torch'         // post with a flame, for the fiery and the dark
  | 'banner'        // pole and hanging cloth
  /*
    Added 25 Sep 2026. David: "make the surroundings of all arenas on all
    the maps more decorative and maybe put like people fighting on some
    of them."

    `duel` answers the second half and goes on six of the sixteen — the
    ones where a fight belongs, not all of them. The other three are the
    kind of small furniture that reads as somebody LIVING there rather
    than as landscape, which is what most of these arenas were short of:
    a camp, a dock, a road.
  */
  | 'duel'          // two little figures mid-fight, blades crossed
  | 'crate'         // stacked boxes, for a camp or a dock
  | 'signpost'      // post with a crossed board
  | 'campfire'      // ring of stones with a flame
  // Season 2 of the pass (21 Oct 2026): the Sun Temple's obelisks and
  // the Moon Garden's stone lanterns.
  | 'obelisk'       // a tall sandstone needle with a gold tip
  | 'stoneLantern'  // a stone garden lantern, its window lit
  | 'borderBed' | 'hangingBasket' | 'wateringCan' | 'orchid' // butterfly house (Wind & Wings)
  | 'ropeCoil' | 'creels' | 'buoy' | 'seaGrass' | 'seaRock' // lighthouse point (Rumble & Rain)
  | 'falls' | 'giantFern' | 'bigLeaf' | 'mushroomLog' | 'vinePost' // rainforest falls (Rumble & Rain)
  | 'bambooClump' | 'riverStones' | 'footbridge' // panda grove (Bamboo & Blossom)
  | 'paperLantern' | 'lotusBloom' | 'rockLantern' | 'willowTree' // lotus pond (Bamboo & Blossom)
  | 'pavilion' | 'lanceRack' | 'tourneyBanner' | 'baleStack' | 'hillCastle' // jousting field (Shield & Scale)
  | 'coinHeap' | 'hoardChest' | 'peakCrystal' | 'peakRock' // dragon's peak (Shield & Scale)
  | 'windSock' | 'oakTree' | 'picnicRug' | 'dandelions' | 'hillWindmill' // kite hill (Wind & Wings)
  | 'tentPole' | 'jugglingPins' | 'circusBall' | 'unicycle' | 'hoopStack' | 'starTub' | 'popcornCart' // big top (Big Top & Boardwalk)
  | 'balloonBunch' | 'pierLamp' | 'deckchairs' | 'flossStall' | 'rowBoat' // seaside fair (Big Top & Boardwalk)
  | 'grandstand' | 'coneCluster' | 'tireHeap' | 'flagPole' | 'winnersPodium' | 'strawBales' // speedway (coin shop, 14 Dec 2026)
  | 'tireSwing' | 'birdNest' | 'birdHouse' | 'ropeBridge' | 'acornBasket' // treehouse (coin shop, 14 Dec 2026)
  | 'tallPine' | 'picnicTable' | 'campCooler' | 'logStack' | 'owlStump' | 'campChairs' | 'packPile' | 'campJetty' // campsite (coin shop, 14 Dec 2026)
  | 'flowerTub' | 'parkBench' | 'golfCastle' | 'fountainPond' | 'scoreFlag' // mini golf (coin shop, 14 Dec 2026)
  | 'hallBench' | 'ropePosts' | 'fishSign' | 'bubbleTube' // aquarium (coin shop, 14 Dec 2026)
  | 'flourSacks' | 'kneadTable' | 'coolingRack' | 'catStool' | 'loafChalkboard' | 'jarShelf' | 'counterBell' | 'baguetteBasket' | 'rollingPins' // bakery (coin shop, 14 Dec 2026)
  | 'stationBench' | 'luggageCart' | 'railPlanter' | 'milkChurns' | 'goodsWagon' | 'crossingSign' // train station (coin shop, 14 Dec 2026)
  | 'miniRamp' | 'grindLedge' | 'skateBench' | 'drinkFountain' | 'bikeRack' | 'parkTree' | 'coneRow' | 'boombox' // skate park (coin shop, 14 Dec 2026)
  | 'ballRack' | 'laneSeats' | 'snackTable' | 'prizeShelf' | 'jukebox' // bowling alley (coin shop, 14 Dec 2026)
  | 'airHockey' | 'arcadeStools' | 'changeMachine' | 'ticketMachine' | 'playCabinet' | 'pinballTable' | 'snackCounter' // arcade (coin shop, 14 Dec 2026)
  | 'gateArch' | 'gardenBench' | 'wheelbarrow' | 'stoneUrn' | 'topiaryTub' | 'roseTub' | 'birdBath' // hedge maze (coin shop, 14 Dec 2026)
  | 'rinkBench' | 'aidRack' | 'rinkLockers' | 'rinkBanner' // ice rink (coin shop, 14 Dec 2026)
  | 'sunLounger' | 'poolParasol' | 'towelRack' | 'showerPost' | 'palmTub' // swimming pool (coin shop, 14 Dec 2026)
  | 'brickPallet' | 'cementBags' | 'pipeStack' | 'cableDrum' | 'siteSkip' | 'roadRoller' | 'culvertRings' // construction site (coin shop, 14 Dec 2026)
  | 'wreckAnchor' | 'wreckCannon' | 'wreckBarrel' | 'mastStump' | 'wreckChest' // sunken galleon (Reef & Deep, 24 Dec 2026)
  | 'kelpStalk' | 'seaUrchin' | 'anemoneClump' | 'starfishRock' | 'clamShell' // kelp forest (Reef & Deep, 24 Dec 2026)
  | 'bigCog' | 'coilSpring' | 'pendulum' | 'smallBell' | 'gearStack' // clock tower (Tick & Doodle, 24 Dec 2026)
  | 'bigCrayon' | 'paintPot' | 'scribbleTree' | 'paperHouse' | 'paperStar' // crayon valley (Tick & Doodle, 24 Dec 2026)
  | 'bigPumpkin' | 'cornStalk' | 'fieldBale' | 'fieldScarecrow' | 'squashVine' // pumpkin patch (Harvest & Haunt, 24 Dec 2026)
  | 'candelabra' | 'bookStack' | 'manorCauldron' | 'jackLantern' | 'batFigure' // haunted manor (Harvest & Haunt, 24 Dec 2026)
  | 'mineCart' | 'oreBucket' | 'pickAxe' | 'minerLamp' | 'amberCluster' // gold mine (Frontier & Fortune, 24 Dec 2026)
  | 'saguaro' | 'woodBarrel' | 'hitchPost' | 'wagonWheel' | 'waterTrough' // frontier town (Frontier & Fortune, 24 Dec 2026)
  | 'cosyArmchair' | 'firewoodRack' | 'cocoaMug' | 'lodgeLamp' | 'woolBlanket' // fireside lodge (Fireside & Flurry, 24 Dec 2026)
  | 'skiPair' | 'snowPine' | 'slopeFlag' | 'sledProp' | 'snowDrift' // ski slope (Fireside & Flurry, 24 Dec 2026)
  // New members go ABOVE this comment, one per line, so six seasons can
  // be built side by side and merge cleanly. The ; stays on its own line.
  // Sugar & Snow (8 Nov 2026): the Gingerbread Village and Twinkle Market.
  | 'cottage' | 'gumdrop' | 'stall' | 'parcels' | 'yuleTree'
  ;

export interface PropPlacement {
  kind: PropKind;
  /** World position; y is ground level unless the prop floats. */
  x: number;
  z: number;
  /** Uniform scale, default 1. */
  scale?: number;
  /** Optional per-prop colour override (balloon skins, toy blocks…). */
  color?: string;
}

/**
 * What the tray is BUILT of — one kind per battlefield, no two alike.
 *
 * David asked on 26 Aug 2026 for arenas that were not all castles: "they
 * can be something that makes sense for the arena name, like how the
 * space station doesn't look like a castle." The first answer to that
 * gave them four shared kinds — battlement, rocks, posts, hull — and he
 * came straight back: "you just used the same like 4 different templates
 * for the arenas now, make them all unique."
 *
 * He is right, and the reason four was not enough is the same reason one
 * was not: a SKYLINE is what you recognise a place by, so four skylines
 * across sixteen battlefields means four places wearing sixteen coats of
 * paint rather than one. So there are sixteen now, one each, named after
 * what the place would actually be built of.
 *
 * The physics tray underneath is identical in every one of them. Only
 * the crest along the wall top and the four corner pieces change, which
 * is the same bargain the hazards make — the suite asserts that the wall
 * geometry never reads this field.
 *
 * Two of the sixteen were still not their own building, and the board
 * redesign of 18 Oct 2026 (docs/board-redesign.md) named them: Frozen
 * Lights wore the Space Station's panelled hull and Sky Kingdom the
 * castle's merlons. They are 'iceBlocks' and 'cloudBalustrade' now, and
 * there is no castle among the sixteen at all — the request was
 * precisely "don't just make different color castles".
 */
export type ArenaStructure =
  | 'snowFence'    // snow: a snowbank with a slatted snow-fence in it
  | 'adobe'        // desert: round-topped adobe parapet, beam ends through it
  | 'basalt'       // volcano: clustered basalt columns, a smoking cone per corner
  | 'logPile'      // autumn: zigzag split-rail fence, stump and pumpkin corners
  | 'iceBlocks'    // aurora: stacked ice blocks, ice obelisks at the corners
  | 'stalagmite'   // cavern: rows of dripstone, crystal clusters among them
  | 'cloudBalustrade' // sky: a gold balustrade standing on cloud
  | 'airlock'      // moon: a regolith berm with habitat modules, dome corners
  | 'driftwood'    // beach: leaning weathered planks, parasols
  | 'gingerbread'  // candy: piped icing scallops, candy swirls
  | 'mossStone'    // glade: mossy boulders, giant toadstools
  | 'shipHull'     // cove: strake planking, barrels and a lantern
  | 'picket'       // farm: pointed pickets, a lantern on the gatepost
  | 'coralRim'     // reef: branching coral heads, anemones
  | 'parapet'      // city: concrete parapet, railing, aerial masts
  | 'blocks'       // toybox: alternating wooden bricks, block towers
  | 'fernRock'     // dino: mossy boulders and ferns, fossil ribs at the corners
  | 'sunstone'     // sun temple: courses of cut sandstone, sun medallions and braziers along them
  | 'lanternWall' // moon garden: a low wall of dark stone, paper lanterns on posts, bamboo
  | 'icedBiscuit' // gingerbread village: gingerbread slabs under an icing cap, gumdrops along it
  | 'stringLights' // twinkle market: low snowy stone strung with warm bulbs between posts
  | 'ironGlass' // butterfly house: white-painted iron glazing bars and glass panes, a little glazed roof along the top
  | 'whitewash' // lighthouse point: whitewashed stone under a navy coping, a rope lying along it through iron cleats
  | 'mossLogs' // rainforest falls: big fallen logs laid end to end, moss along their tops, bracket fungus and ferns
  | 'bambooFence' // panda grove: a fence of green bamboo poles under a lashed top rail, tied with dark rope at every post
  | 'lacquerRail' // lotus pond: a low red-lacquer deck rail, round gold-capped posts, a lower rail and slim balusters between them, a pagoda on each far corner
  | 'listsFence' // jousting field: a post-and-rail fence of painted boards, cream and navy by the panel, gold-capped posts, shields leaned against it, a striped tent on each far corner
  | 'hoardRock' // dragon's peak: rough mountain rock piled round the ledge, gold coins wedged in its cracks, a stone spire on each far corner
  | 'dryStone' // kite hill: a dry-stone wall, flat field stones laid without mortar under a row of cope stones set on edge, lichen and daisies along it, a windmill on each far corner
  | 'ringKerb' // big top: the circus ring's kerb, padded sections painted cream with a navy star on each, a raspberry band at every joint, a row of bulbs along its outer edge, a drum on a striped podium on each far corner
  | 'pierRail' // seaside fair: a boarded wall painted like a row of beach huts, its top in bays of cream, coral and aqua, a white hand rail on turned posts along it, lifebelts leaned on the rail, bunting strung outside, a helter-skelter on each far corner
  | 'tireBarrier' // speedway: a white concrete crash barrier, its faces in painted panels of coral, teal and navy, a row of tires laid flat along its top, a start-light gantry on one far corner and a timing tower on the other
  | 'plankRailing' // treehouse: a railing of mismatched painted planks, a board cap along its top, a rope hand rail on posts, sprigs of oak leaves poking through, a lookout hut on one far corner and a crow's nest on the other
  | 'logFence' // campsite: a fence of split logs, two rails laid along its top and lashed to a post at every joint, a camp lantern lit on every other post, a ridge tent on one far corner and a dome tent on the other, both glowing from inside
  | 'brickKerb' // mini golf: a kerb of terracotta brick laid in courses, a cream bumper board along its foot, cream coping stones along its top with a soldier course of bricks outside them and a little plain flag on every third stone, a toy windmill on one far corner and a striped lighthouse on the other
  | 'tankGlass' // aquarium: four long fish tanks, a lit glass front to each under a brushed steel rail, steel mullions between the panes, and an open top of moving water between two rails with fish in it
  | 'glassCase' // bakery: a row of glass display cases, trays of bread and pastries under the glass of their tops and on the shelves behind their glass fronts, a painted kick board with a brass strip, a brass hand rail on posts along the top, a brick oven on one far corner and a tiered cake stand on the other
  | 'paintedIron' // train station: the platform's edge, cream stone coping with a low fence of green iron pickets along it, lamp posts with two lit globes each, troughs of flowers between them, and green ironwork crossed on the cream faces
  | 'quarterPipe' // skate park: quarter pipes, a deck of pale concrete along the top of each with a steel coping on the inside edge and a painted tube rail on the outside, boards and helmets left lying on the decks, and the curve inside painted with stars, rings and zigzags
  | 'laneWood' // bowling alley: bowling lanes, the two long walls each a lane of maple and pine boards with a gutter each side, arrows, a foul line and ten pins at the far end, the near wall a rack of house balls either side of a hood, the far wall a score desk with screens of shapes, a pinsetter on one far corner and a star sign in glowing tube on the other
  | 'cabinetRow' // arcade: rows of game cabinets, each seen from above as a dark deck with a stick and buttons, a lit screen leaned back and a lit marquee with lamps along its top, a pinball table lying among them here and there and a lane that balls are rolled up into rings in the middle of each long wall, coin doors and painted shapes on the fronts that face the board
  | 'boxHedge' // hedge maze: clipped box hedges, rounded along the top with the lighter new growth showing, a stone plinth along the foot of the faces that look onto the board and roses climbing them, one piece of topiary on every stretch of the top, a topiary peacock on one far corner and an urn fountain on the other
  | 'dasherBoard' // ice rink: rink boards of gray cream panels with a rose rail along the top of the inside edge and a gold kick plate at the foot, a ledge of slats along the top with what skaters leave on it, and a string of colored lamps on short posts along the outside
  | 'poolCoping' // swimming pool: the tiled walls of a pool, bands of aqua tile with a navy wave along them, a coping of cream stone slabs round the top with a candy-striped lane rope laid along its outer edge, chrome ladder rails arching over it, and lifebuoys, kickboards, pool noodles and towels left lying on it
  | 'blockFormwork' // construction site: a course of concrete blocks under a scaffold deck, boards on putlogs with a guard rail of steel tube along the outside and a strip of black and ochre chevrons along the inside, one thing a builder left on every bay of it; a tower crane on one far corner and a cement mixer on the other
  | 'barnacleHull' // sunken galleon: the hull timbers of a wreck, each plank crusted with barnacles, seaweed streaming from the top, a belaying pin and a coil of rope here and there; a ship's wheel on one far corner and a spilled treasure chest on the other
  | 'kelpRocks' // kelp forest: a low rock wall with blades of kelp streaming from it and strings of gold air bladders, a giant clam on one far corner and a cairn of starfish on the other
  | 'gearWall' // clock tower: oak walls banded in brass with a cog set into them here and there, a big cog on one far corner and a brass bell on the other
  | 'paperFence' // crayon valley: a fence of crayons standing on a strip of paper, an open box of crayons on one far corner and a pot of paint on the other
  | 'railFence' // pumpkin patch: a split-rail fence with a small pumpkin or an ear of corn here and there, a giant pumpkin on one far corner and a barrow of pumpkins on the other
  | 'manorStone' // haunted manor: purple stone walls with a candle on them here and there, a bubbling cauldron on one far corner and a stack of books with a candle on the other
  | 'mineBeams' // gold mine: low rock walls braced with timber posts and beams, a nugget of gold in the rock here and there, a cart of gold on one far corner and a heap of ore buckets on the other
  | 'hitchRail' // frontier town: a hitching rail of weathered boards with a post here and there, a water trough and a cactus on one far corner and a barrel and wagon wheel on the other
  | 'logWall' // fireside lodge: a low wall of stacked logs with a string of little lights, a stone fireplace on one far corner and an armchair with a blanket on the other
  | 'slopeFence' // ski slope: a safety fence of orange netting on poles with a bright flag now and then, a snowy pine on one far corner and a red sled on the other
  // New members go ABOVE this comment, one per line, so six seasons can
  // be built side by side and merge cleanly. The ; stays on its own line.
  ;

export interface ArenaTheme {
  /** What the walls and corners are made of. */
  structure: ArenaStructure;
  /** Ground plane outside the tray. */
  meadow: string;
  /** Soft mounds on that ground. */
  hill: string;
  /** Distant cones on the horizon; null for flat worlds. */
  mountain: string | null;
  /** Cloud puffs; null for clear or starry skies. */
  cloud: string | null;

  /** Tray floor: two tones painted as offset flagstones. */
  floor: { a: string; b: string };
  /** Tray walls and the merlon caps along them. */
  wall: { color: string; cap: string; metalness?: number };
  /** Corner tower body + roof cone. */
  tower: { body: string; roof: string };

  /** Jail pen: platform and bars, themed so the cage belongs to the place. */
  jail: { platform: string; bars: string };
  /** Retreat: pad colours alternate, posts carry canopies, pool liquid. */
  retreat: { padA: string; padB: string; post: string; canopy: string; pool: string };

  /**
   * Sky dressing. `sun` draws a disc (null for none); `stars` scatters
   * unlit points, for night worlds; `body` is one big celestial feature —
   * a planet, a moon, an aurora hue — drawn behind everything.
   */
  sky: {
    sun: { color: string; size: number } | null;
    stars: boolean;
    body: { kind: 'moon' | 'planet' | 'aurora' | 'rainbow' | 'earth'; color: string } | null;
  };

  /** Standing scenery, placed by hand around the shared stations. */
  props: PropPlacement[];

  /** How the two hazards dress in this world, and what they are called. */
  look: ObstacleLook;
  /** Scene lighting; null uses the shared daylight rig. */
  lighting: ArenaLighting | null;
}

/** Ids of the sixteen themed arenas. The four originals are not here. */
export type ThemedArenaId =
  | 'snow' | 'desert' | 'volcano' | 'beach'
  | 'candy' | 'glade' | 'autumn' | 'cove'
  | 'farm' | 'aurora' | 'reef' | 'cavern'
  | 'city' | 'sky' | 'moon' | 'toybox'
  | 'dino'
  | 'suntemple' | 'moongarden'
  | 'gingerbread' | 'twinklemarket'
  | 'butterflyhouse'
  | 'lighthouse'
  | 'rainforest'
  | 'pandagrove'
  | 'lotuspond'
  | 'joust'
  | 'dragonpeak'
  | 'kitehill'
  | 'bigtop'
  | 'seasidefair'
  | 'speedway'
  | 'treehouse'
  | 'campsite'
  | 'minigolf'
  | 'aquarium'
  | 'bakery'
  | 'trainstation'
  | 'skatepark'
  | 'bowlingalley'
  | 'arcade'
  | 'hedgemaze'
  | 'icerink'
  | 'swimmingpool'
  | 'constructionsite'
  | 'galleon'
  | 'kelpforest'
  | 'clocktower'
  | 'crayonvalley'
  | 'pumpkinpatch'
  | 'hauntedmanor'
  | 'goldmine'
  | 'frontiertown'
  | 'firesidelodge'
  | 'skislope'
  // New members go ABOVE this comment, one per line, so six seasons can
  // be built side by side and merge cleanly. The ; stays on its own line.
  ;

/** Shared daylight, matching the rig the originals use. */
const DAY: ArenaLighting | null = null;

/**
 * A rig for the night worlds — moodier than daylight, but still LIT.
 *
 * It used to be a third dimmer than this (0.55 / 1.6 / 0.5 against
 * daylight's 1.0 / 2.4 / 0.7), and rendering the sixteen showed what
 * that cost: Rooftop City came out at 0.26 mean brightness with 54% of
 * the board in deep shadow, and the volcano at 0.28 with 78%. The
 * palettes had already been lifted once for exactly this complaint; it
 * was the lighting undoing them, and the scene's filmic tone mapping
 * compressing what was left.
 *
 * The moodiness now comes from the COLOUR of the light rather than from
 * how little of it there is, which is what it should have been doing all
 * along — a volcano at night is not dark, it is orange.
 */
const night = (skyTint: string, groundTint: string, key: string): ArenaLighting => ({
  hemisphere: { sky: skyTint, ground: groundTint, intensity: 0.95 },
  key: { position: [4, 12, 6], intensity: 2.2, color: key },
  fill: { position: [-6, 8, -4], intensity: 0.7, color: skyTint },
});

const look = (
  mound: ObstacleLook['mound'],
  pit: ObstacleLook['pit'],
  pitWord: string,
  moundWord: string,
  sink: string,
): ObstacleLook => ({
  mound,
  pit,
  words: { pit: pitWord, mound: moundWord, sink },
});

export const ARENA_THEMES: Record<ThemedArenaId, ArenaTheme> = {
  /* ── TROPHY LADDER ─────────────────────────────────────────────── */

  snow: {
    // A hollow in the woods: a snowbank round it with a wooden
    // snow-fence standing in the drift. Not a fortress.
    structure: 'snowFence',
    // The hill and floor.b tones sit a real step bluer than their pale
    // partners — the 31 Aug 2026 skin review found the old pair so
    // close that the drift painter showed nothing and the whole floor
    // read as flat plaster rather than snow.
    meadow: '#e7f0f6', hill: '#c8d9e8', mountain: '#b9c9d8', cloud: '#ffffff',
    floor: { a: '#e3edf4', b: '#c2d3e6' },
    /*
      Five roles (docs/board-redesign.md): base the floor pair, surface
      the packed-snow wall, accent the marker poles' red, glow and shadow
      in boardKits.tsx (a low winter sun; snow-shadow blue). The cap is
      the snow-fence's timber, the one dark thing on the rim.
    */
    wall: { color: '#d3dfea', cap: '#7d5b3c' },
    tower: { body: '#d3dfea', roof: '#c4473d' },
    jail: { platform: '#9dafbe', bars: '#4b5866' },
    retreat: { padA: '#f3f8fb', padB: '#d8e6f0', post: '#8a5a34', canopy: '#d95f5f', pool: '#9fd3f0' },
    sky: { sun: { color: '#fff6d8', size: 1.6 }, stars: false, body: null },
    props: [
      { kind: 'pine', x: -3.44, z: -7.4, scale: 0.62 },
      { kind: 'pine', x: -3.38, z: -3.3, scale: 0.55 },
      { kind: 'bush', x: -3.46, z: -0.9, scale: 0.9, color: '#9db8a8' },
      { kind: 'pine', x: -3.4, z: 1.6, scale: 0.58 },
      { kind: 'pebbles', x: -3.46, z: 3.6, scale: 0.9, color: '#c7d6e2' },
      // The snowman that stood at (3.42, -7.4) is built there now, over
      // and over, by a child (snowLife.tsx, 19 Oct 2026).
      { kind: 'pine', x: 3.38, z: -3.3, scale: 0.6 },
      { kind: 'rock', x: 3.46, z: -0.9, scale: 0.7, color: '#c7d6e2' },
      { kind: 'pine', x: 3.4, z: 1.6, scale: 0.52 },
      { kind: 'bush', x: 3.46, z: 3.6, scale: 0.85, color: '#9db8a8' },
      { kind: 'pine', x: -2.4, z: -8.8, scale: 0.5 },
      { kind: 'pebbles', x: 0.1, z: -9, scale: 0.9, color: '#c7d6e2' },
      { kind: 'pine', x: 2.5, z: -8.8, scale: 0.46 },
      { kind: 'duel', x: -3.75, z: -5.6, scale: 1.0, color: '#c23b3b' },
      { kind: 'campfire', x: -3.95, z: -9.15, scale: 0.85 },
      { kind: 'pine', x: 3.75, z: -5.6, scale: 0.46 },
      { kind: 'signpost', x: 3.95, z: -9.15, scale: 0.8, color: '#8a6a4a' },
      { kind: 'bush', x: -3.05, z: 0.35, scale: 0.8, color: '#9db8a8' },
      { kind: 'pine', x: -3.05, z: -4.55, scale: 0.52 },
      { kind: 'pebbles', x: -3.05, z: -2.1, scale: 0.85, color: '#c7d6e2' },
      { kind: 'snowman', x: 3.05, z: 0.35, scale: 0.5 },
      { kind: 'pine', x: 3.05, z: -4.55, scale: 0.48 },
      { kind: 'bush', x: 3.05, z: -2.1, scale: 0.75, color: '#9db8a8' },
    ],
    look: look(
      { kind: 'snowman', color: '#eef5fa', roughness: 0.6, metalness: 0 },
      { kind: 'frozenPond', depths: '#6aa8cc', surface: '#bfe2f2', surfaceOpacity: 0.8, surfaceRoughness: 0.05,
        edge: '#f6fbff', border: { kind: 'bank', color: '#dae7f0' } },
      'frozen pond', 'snowman', 'Crack! A dice slid into the frozen pond!',
    ),
    lighting: DAY,
  },

  desert: {
    // An adobe pueblo wall, rounded over by hand, beam ends through it;
    // a round tower with a domed roof at each corner.
    structure: 'adobe',
    // `mountain` is the shaded face of a dune in the ground painter.
    meadow: '#e8c987', hill: '#dcb968', mountain: '#b98448', cloud: null,
    floor: { a: '#e6c78c', b: '#d0a865' },
    // Base the sand, surface sun-baked adobe a step redder than the sand
    // so the wall does not melt into the floor, accent the terracotta
    // domes; glow (white sun) and shadow (lee-side brown) in boardKits.
    wall: { color: '#cf9a62', cap: '#bf8853' },
    tower: { body: '#cf9a62', roof: '#b0623a' },
    jail: { platform: '#b08a48', bars: '#5e4426' },
    retreat: { padA: '#f0dfb4', padB: '#dfc78e', post: '#8a5a34', canopy: '#d97f38', pool: '#58b7c9' },
    sky: { sun: { color: '#fff1b8', size: 2 }, stars: false, body: null },
    props: [
      { kind: 'cactus', x: -3.44, z: -7.3, scale: 0.7 },
      { kind: 'rock', x: -3.38, z: -3.4, scale: 0.75, color: '#c4924e' },
      { kind: 'cactus', x: -3.46, z: -0.8, scale: 0.6 },
      { kind: 'pebbles', x: -3.4, z: 1.5, scale: 0.95, color: '#c4924e' },
      { kind: 'flowers', x: -3.46, z: 3.5, scale: 0.95, color: '#e85c7a' },
      { kind: 'cactus', x: 3.42, z: -7.3, scale: 0.62 },
      { kind: 'bush', x: 3.38, z: -3.4, scale: 0.8, color: '#93a35c' },
      { kind: 'rock', x: 3.46, z: -0.8, scale: 0.8, color: '#b08549' },
      { kind: 'cactus', x: 3.4, z: 1.5, scale: 0.68 },
      { kind: 'pebbles', x: 3.46, z: 3.5, scale: 0.9, color: '#b08549' },
      { kind: 'rock', x: -2.4, z: -8.8, scale: 0.7, color: '#c4924e' },
      { kind: 'cactus', x: 0.1, z: -9, scale: 0.5 },
      { kind: 'pebbles', x: 2.5, z: -8.8, scale: 0.85, color: '#c4924e' },
      { kind: 'duel', x: -3.75, z: -5.6, scale: 1.0, color: '#c98a4a' },
      { kind: 'campfire', x: -3.95, z: -9.15, scale: 0.85 },
      { kind: 'crate', x: 3.75, z: -5.6, scale: 0.85, color: '#b08549' },
      { kind: 'signpost', x: 3.95, z: -9.15, scale: 0.8, color: '#b08549' },
      { kind: 'cactus', x: -3.05, z: -2.1, scale: 0.6 },
      { kind: 'rock', x: -3.05, z: -4.6, scale: 0.65, color: '#c4924e' },
      { kind: 'pebbles', x: -3.05, z: 0.35, scale: 0.85, color: '#b08549' },
      { kind: 'cactus', x: 3.05, z: -2.1, scale: 0.55 },
      { kind: 'bush', x: 3.05, z: -4.6, scale: 0.7, color: '#93a35c' },
      { kind: 'rock', x: 3.05, z: 0.35, scale: 0.6, color: '#b08549' },
    ],
    look: look(
      { kind: 'dune', color: '#d9b268', roughness: 1, metalness: 0 },
      { kind: 'quicksand', depths: '#7a5a2e', surface: '#d4b073', surfaceOpacity: 0.9, surfaceRoughness: 0.9,
        edge: '#f4e4bc', border: null },
      'quicksand pit', 'sand dune', 'Floomp! A dice sank in the quicksand!',
    ),
    lighting: DAY,
  },

  volcano: {
    /*
      Basalt boulders, not battlements. The palette was lifted on 26 Aug
      2026 — David: "a lot of these new maps are way too dark and you
      can't really tell what it is." It was 53% of its pixels below a
      third brightness. It is still NIGHT and still lit from below; the
      rock is now warm grey-plum rather than near-black, which is what
      rock beside an open lava flow actually looks like.
    */
    structure: 'basalt',
    /*
      October 2026: the spec asks for BLACK basalt with glowing seams, and
      the 26 Aug note above asks for nothing too dark to read. Both hold
      because the light now comes from the rock itself: the floor and
      ground are a dark warm grey (a good step brighter than true basalt;
      the painter darkens the ground outside, so the meadow and hill the
      shelf picture is drawn from stay as they were),
      and the lava in their seams is an emissive map that shines under
      the night rig. Base and surface are the two greys; accent and glow
      are the lava; shadow is the crust in the cracks (boardKits.tsx).
    */
    meadow: '#6b4a48', hill: '#573b3d', mountain: '#7d4a48', cloud: '#8a5450',
    floor: { a: '#5c5254', b: '#474043' },
    wall: { color: '#5c4b4e', cap: '#433538' },
    tower: { body: '#5c4b4e', roof: '#ff7a2a' },
    jail: { platform: '#6e4e4c', bars: '#33232a' },
    retreat: { padA: '#94706a', padB: '#7a5a54', post: '#4a3336', canopy: '#ff6b2b', pool: '#ff7a2f' },
    sky: { sun: null, stars: false, body: null },
    /*
      No fighters here since 19 Oct 2026 (David: "take away the fighting
      people"), and the torches and the far crate sit a step in from
      the edge, on the near bank of the lava river that now runs round
      the outside of the rim (volcanoLife.tsx). Rocks and lava pools
      stay where they were; a rock in a lava river is a rock in a lava
      river.
    */
    props: [
      { kind: 'torch', x: -3.3, z: -7.3, scale: 0.75, color: '#ff9440' },
      { kind: 'rock', x: -3.38, z: -3.4, scale: 0.8, color: '#5c4042' },
      { kind: 'lavaPool', x: -3.5, z: -0.8, scale: 0.42 },
      { kind: 'rock', x: -3.4, z: 1.6, scale: 0.65, color: '#4a3336' },
      { kind: 'torch', x: -3.3, z: 3.5, scale: 0.7, color: '#ff9440' },
      { kind: 'rock', x: 3.42, z: -7.3, scale: 0.75, color: '#67494a' },
      { kind: 'torch', x: 3.3, z: -3.4, scale: 0.75, color: '#ff9440' },
      { kind: 'lavaPool', x: 3.5, z: -0.8, scale: 0.42 },
      { kind: 'pebbles', x: 3.4, z: 1.6, scale: 0.95, color: '#573b3d' },
      { kind: 'rock', x: 3.46, z: 3.5, scale: 0.7, color: '#5c4042' },
      { kind: 'rock', x: -2.4, z: -8.8, scale: 0.65, color: '#4a3336' },
      { kind: 'lavaPool', x: 0.1, z: -9, scale: 0.4 },
      { kind: 'rock', x: 2.5, z: -8.8, scale: 0.6, color: '#67494a' },
      { kind: 'torch', x: -3.3, z: -9.0, scale: 0.85, color: '#ff9440' },
      { kind: 'rock', x: 3.75, z: -5.6, scale: 0.7, color: '#5c4042' },
      { kind: 'crate', x: 3.3, z: -9.0, scale: 0.8, color: '#4a3336' },
      { kind: 'lavaPool', x: -3.05, z: -2.1, scale: 0.7 },
      { kind: 'rock', x: -3.05, z: 0.4, scale: 0.6, color: '#67494a' },
      { kind: 'pebbles', x: -3.05, z: -4.6, scale: 0.85, color: '#573b3d' },
      { kind: 'torch', x: 3.05, z: -2.1, scale: 0.8, color: '#ff9440' },
      { kind: 'rock', x: 3.05, z: 0.4, scale: 0.65, color: '#4a3336' },
      { kind: 'pebbles', x: 3.05, z: -4.6, scale: 0.85, color: '#573b3d' },
    ],
    look: look(
      { kind: 'smokingRock', color: '#4a3a3a', roughness: 1, metalness: 0 },
      { kind: 'lava', depths: '#3a0c00', surface: '#ff7a2a', surfaceOpacity: 0.85, surfaceRoughness: 0.3,
        edge: '#ffd23f', border: { kind: 'stone', color: '#4a3336' } },
      'lava pool', 'smoking rock', 'Sssss! A dice fell in the lava!',
    ),
    lighting: night('#9e4a54', '#5c3038', '#ffb070'),
  },

  autumn: {
    // A zigzag split-rail fence round a clearing in the woods.
    structure: 'logPile',
    meadow: '#c98d4a', hill: '#b3763c', mountain: '#8a6a52', cloud: '#f2ede4',
    /*
      The floor is EARTH now, a forest-floor brown, and the leaves are
      drawn on it (groundTexture.ts). Base the earth, surface the dark wall
      the rails stand on, accent the pumpkins; glow (low gold sun) and
      shadow (leaf shadow brown) in boardKits.tsx. The earth is well below
      the ivory dice in value and well away from the dice colours in
      saturation — and a step darker than Pirate Cove's deck, which a
      lighter earth matched almost exactly in colour (0.11 apart on the
      suite's histogram, against a floor of 0.1).
    */
    floor: { a: '#7f654a', b: '#957756' },
    wall: { color: '#6e5238', cap: '#8f7558' },
    tower: { body: '#6e5238', roof: '#d4742e' },
    jail: { platform: '#7d6140', bars: '#3e3020' },
    retreat: { padA: '#e3c89a', padB: '#cfae76', post: '#6e4a28', canopy: '#c9622e', pool: '#7fa8c9' },
    sky: { sun: { color: '#fff3cf', size: 1.4 }, stars: false, body: null },
    props: [
      { kind: 'roundTree', x: -3.44, z: -7.4, scale: 0.62, color: '#d0642e' },
      { kind: 'roundTree', x: -3.38, z: -3.3, scale: 0.55, color: '#c9903a' },
      { kind: 'bush', x: -3.46, z: -0.9, scale: 0.9, color: '#a8422e' },
      { kind: 'roundTree', x: -3.4, z: 1.6, scale: 0.58, color: '#b3492e' },
      { kind: 'flowers', x: -3.46, z: 3.6, scale: 0.95, color: '#e8a33a' },
      { kind: 'roundTree', x: 3.42, z: -7.4, scale: 0.6, color: '#c9903a' },
      { kind: 'hayBale', x: 3.38, z: -3.3, scale: 0.85 },
      { kind: 'roundTree', x: 3.46, z: -0.9, scale: 0.56, color: '#d0642e' },
      { kind: 'bush', x: 3.4, z: 1.6, scale: 0.85, color: '#a8422e' },
      { kind: 'roundTree', x: 3.46, z: 3.6, scale: 0.5, color: '#c9903a' },
      { kind: 'pebbles', x: -2.4, z: -8.8, scale: 0.9, color: '#8a6a52' },
      { kind: 'roundTree', x: 0.1, z: -9, scale: 0.46, color: '#b3492e' },
      { kind: 'hayBale', x: 2.5, z: -8.8, scale: 0.8 },
      { kind: 'campfire', x: -3.75, z: -5.6, scale: 0.85 },
      { kind: 'roundTree', x: -3.95, z: -9.15, scale: 0.6, color: '#c9903a' },
      { kind: 'signpost', x: 3.75, z: -5.6, scale: 0.8, color: '#8a6a52' },
      { kind: 'bush', x: 3.95, z: -9.15, scale: 0.8, color: '#a8422e' },
      { kind: 'roundTree', x: -3.05, z: 0.35, scale: 0.55, color: '#d0642e' },
      { kind: 'flowers', x: -3.05, z: -4.55, scale: 0.85, color: '#e8a33a' },
      { kind: 'pebbles', x: -3.05, z: -2.1, scale: 0.85, color: '#8a6a52' },
      { kind: 'roundTree', x: 3.05, z: 0.35, scale: 0.58, color: '#b3492e' },
      { kind: 'bush', x: 3.05, z: -4.55, scale: 0.75, color: '#a8422e' },
      { kind: 'hayBale', x: 3.05, z: -2.1, scale: 0.7 },
    ],
    look: look(
      { kind: 'leafPile', color: '#a5772f', roughness: 1, metalness: 0 },
      { kind: 'puddle', water: true, depths: '#1e2a2a', surface: '#7b97a6', surfaceOpacity: 0.75, surfaceRoughness: 0.1,
        edge: '#dfe8ea', border: { kind: 'bank', color: '#6e4a28' } },
      'puddle', 'leaf pile', 'Splash! A dice fell in the puddle!',
    ),
    lighting: DAY,
  },

  aurora: {
    /*
      A frozen lake under the lights, walled in ice. Before October 2026
      it was a polar station wearing the Space Station's panelling, and
      before that a castle standing on
      near-black ice, 69% of it below a third brightness and unreadable
      at thumbnail size. The ground is now SNOW, which is what ground
      under an aurora is, and the dark is kept where it belongs: the sky.
      The contrast between pale ground and green curtains is the whole
      picture.
    */
    structure: 'iceBlocks',
    // Floor, wall, meadow and hill all used to sit in one narrow value
    // band under the night rig — exactly the fault the glade's own note
    // warns about — so the whole arena read flat and foggy. The outside
    // is pulled DOWN out of that band and the board stays pale, so it
    // reads as a lit clearing in a dark snowfield.
    meadow: '#6e93a0', hill: '#5d818e', mountain: '#4e6f7c', cloud: null,
    /*
      October 2026: the board is a frozen LAKE now — cracked pale ice with
      the lights lying faint across it — walled in stacked ice blocks
      rather than the Space Station's panelling. Base the ice, surface the
      block blue (also their inner glow), accent the aurora green; glow
      and shadow (deep-ice blue) in boardKits.tsx. The ice stays pale:
      the contrast between a pale board and a dark sky is the picture.
    */
    floor: { a: '#cde5ee', b: '#a8cddd' },
    wall: { color: '#9cc9da', cap: '#d4f1fa' },
    tower: { body: '#9cc9da', roof: '#5ef0b4' },
    jail: { platform: '#7a9daa', bars: '#2c4450' },
    retreat: { padA: '#c9e2e8', padB: '#aecfd8', post: '#4a6470', canopy: '#57e8a9', pool: '#57c9e8' },
    sky: { sun: null, stars: true, body: { kind: 'aurora', color: '#4fe89a' } },
    props: [
      // Pines a saturated deep green and crystals two steps brighter —
      // at the old values both rendered as near-black blobs under the
      // night rig (skin review, 31 Aug 2026).
      { kind: 'pine', x: -3.44, z: -7.4, scale: 0.6, color: '#2d8a62' },
      { kind: 'crystal', x: -3.38, z: -3.3, scale: 0.7, color: '#7df5c2' },
      { kind: 'pebbles', x: -3.46, z: -0.9, scale: 0.95, color: '#7ba2b0' },
      { kind: 'pine', x: -3.4, z: 1.6, scale: 0.55, color: '#247550' },
      { kind: 'crystal', x: -3.46, z: 3.6, scale: 0.6, color: '#a8ecf8' },
      { kind: 'crystal', x: 3.42, z: -7.4, scale: 0.75, color: '#7df5c2' },
      { kind: 'pine', x: 3.38, z: -3.3, scale: 0.58, color: '#2d8a62' },
      { kind: 'rock', x: 3.46, z: -0.9, scale: 0.75, color: '#7ba2b0' },
      { kind: 'bush', x: 3.4, z: 1.6, scale: 0.85, color: '#3f8068' },
      { kind: 'crystal', x: 3.46, z: 3.6, scale: 0.55, color: '#a8ecf8' },
      { kind: 'pebbles', x: -2.4, z: -8.8, scale: 0.9, color: '#7ba2b0' },
      { kind: 'crystal', x: 0.1, z: -9, scale: 0.5, color: '#7df5c2' },
      { kind: 'pine', x: 2.5, z: -8.8, scale: 0.46, color: '#247550' },
      { kind: 'lantern', x: -3.75, z: -5.6, scale: 0.85, color: '#7df5c2' },
      { kind: 'pine', x: -3.95, z: -9.15, scale: 0.5, color: '#2d8a62' },
      { kind: 'crystal', x: 3.75, z: -5.6, scale: 0.7, color: '#a8ecf8' },
      { kind: 'pebbles', x: 3.95, z: -9.15, scale: 0.85, color: '#7ba2b0' },
      { kind: 'pine', x: -3.05, z: 0.35, scale: 0.48, color: '#247550' },
      { kind: 'crystal', x: -3.05, z: -4.55, scale: 0.65, color: '#7df5c2' },
      { kind: 'bush', x: -3.05, z: -2.1, scale: 0.75, color: '#3f8068' },
      { kind: 'pine', x: 3.05, z: 0.35, scale: 0.52, color: '#2d8a62' },
      { kind: 'rock', x: 3.05, z: -4.55, scale: 0.6, color: '#7ba2b0' },
      { kind: 'crystal', x: 3.05, z: -2.1, scale: 0.6, color: '#a8ecf8' },
    ],
    look: look(
      { kind: 'iceBoulder', color: '#a9d3e0', roughness: 0.7, metalness: 0 },
      { kind: 'iceHole', water: true, depths: '#04141a', surface: '#1d5a6e', surfaceOpacity: 0.7, surfaceRoughness: 0.1,
        edge: '#7fe8c0', border: { kind: 'bank', color: '#93b8c4' } },
      'fishing hole', 'frozen boulder', 'Brrr! A dice fell through the ice!',
    ),
    lighting: night('#5a9aa0', '#8aabb8', '#dff8ec'),
  },

  cavern: {
    /*
      Heaped rock underground — a cave has no battlements. Lifted out of
      near-black on 26 Aug 2026 for the same reason as the volcano: at
      55% of pixels below a third brightness, the amethyst read as one
      dark smudge. The stone is now lit violet-grey; the crystals still
      glow, and now they glow against something.
    */
    structure: 'stalagmite',
    meadow: '#4a3d5c', hill: '#3d3350', mountain: '#584a6e', cloud: null,
    /*
      October 2026: dark rock with glowing crystal veins. Marc's cut slabs
      are still the floor; the crystal moved from their faces into the
      seams, where it glows. Base the slab rock, surface the cave wall,
      accent the amethyst; the cap is the paler dripstone the stalagmites
      are made of. Glow and shadow in boardKits.tsx.
    */
    floor: { a: '#5a4e6c', b: '#473d58' },
    wall: { color: '#6a5d7e', cap: '#8f7fa2' },
    tower: { body: '#6a5d7e', roof: '#c98aff' },
    jail: { platform: '#63537a', bars: '#2a2138' },
    retreat: { padA: '#6e5f88', padB: '#5e5075', post: '#3d3350', canopy: '#c98aff', pool: '#7fd4e8' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'crystal', x: -3.44, z: -7.3, scale: 0.95, color: '#c98aff' },
      { kind: 'crystal', x: -3.28, z: -5.4, scale: 0.6, color: '#8ad4e8' },
      { kind: 'crystal', x: -3.38, z: -3.4, scale: 0.75, color: '#a37ae8' },
      { kind: 'mushroom', x: -3.46, z: -1.4, scale: 0.7, color: '#7fd4e8' },
      { kind: 'crystal', x: -3.3, z: 0.5, scale: 0.8, color: '#dcaeff' },
      { kind: 'crystal', x: -3.44, z: 2.2, scale: 0.62, color: '#f0d68a' },
      { kind: 'rock', x: -3.46, z: 3.7, scale: 0.75, color: '#584a6e' },
      { kind: 'torch', x: 3.42, z: -7.3, scale: 0.75, color: '#ffb04a' },
      { kind: 'crystal', x: 3.3, z: -5.4, scale: 0.85, color: '#c98aff' },
      { kind: 'crystal', x: 3.38, z: -3.4, scale: 0.65, color: '#dcaeff' },
      { kind: 'crystal', x: 3.46, z: -1.4, scale: 0.9, color: '#a37ae8' },
      { kind: 'mushroom', x: 3.3, z: 0.5, scale: 0.68, color: '#7fd4e8' },
      { kind: 'crystal', x: 3.4, z: 2.2, scale: 0.7, color: '#f0d68a' },
      { kind: 'torch', x: 3.46, z: 3.7, scale: 0.7, color: '#ffb04a' },
      { kind: 'crystal', x: -2.5, z: -8.8, scale: 0.72, color: '#a37ae8' },
      { kind: 'crystal', x: 0.1, z: -9.1, scale: 0.6, color: '#c98aff' },
      { kind: 'crystal', x: 2.5, z: -8.8, scale: 0.68, color: '#dcaeff' },
      { kind: 'duel', x: -3.95, z: -9.15, scale: 1.0, color: '#a37ae8' },
      { kind: 'torch', x: -3.8, z: -6.3, scale: 0.85, color: '#ffb04a' },
      { kind: 'crystal', x: 3.95, z: -9.15, scale: 0.7, color: '#dcaeff' },
      { kind: 'rock', x: 3.8, z: -6.3, scale: 0.65, color: '#584a6e' },
      { kind: 'crystal', x: -3.05, z: -2.4, scale: 0.65, color: '#8ad4e8' },
      { kind: 'mushroom', x: -3.7, z: -4.4, scale: 0.7, color: '#7fd4e8' },
      { kind: 'pebbles', x: -3.05, z: -0.5, scale: 0.85, color: '#584a6e' },
      { kind: 'crystal', x: 3.05, z: -2.4, scale: 0.6, color: '#f0d68a' },
      { kind: 'torch', x: 3.7, z: -4.4, scale: 0.8, color: '#ffb04a' },
      { kind: 'rock', x: 3.05, z: -0.5, scale: 0.6, color: '#584a6e' },
    ],
    look: look(
      { kind: 'crystals', color: '#5e5075', roughness: 0.9, metalness: 0 },
      { kind: 'chasm', depths: '#08050e', surface: '#5f4fa8', surfaceOpacity: 0.5, surfaceRoughness: 0.2,
        edge: '#c98aff', border: { kind: 'stone', color: '#4e4263' } },
      'glowing chasm', 'crystal cluster', 'Whoosh! A dice fell down the chasm!',
    ),
    lighting: night('#7d5eb8', '#3f3054', '#e0c8ff'),
  },

  sky: {
    /*
      A palace in the air: a gold balustrade standing on cloud. It was
      "the one real castle" until October 2026 — merlons and cone roofs —
      and a castle in different colours is exactly what the redesign
      request said not to make.
    */
    structure: 'cloudBalustrade',
    /*
      Repainted 31 Aug 2026 off a two-lens review that scored the old
      white-on-white 4 and 3. The ground pair is now open SKY — the
      painter draws cumulus on it, not tiles — with `mountain` carrying
      the blue-grey of a cloud's shaded belly. The floor pair spans a
      real value range so the marble blocks differ from one another,
      and the wall is a mid-blue so the one real castle in the set has
      a silhouette instead of vanishing into its own floor.
    */
    meadow: '#9fd0f2', hill: '#5b9fd8', mountain: '#8fa9c6', cloud: '#ffffff',
    /*
      Base the ivory paving, surface the cloud the balustrade stands on
      (the wall body is the cloud bank's shaded face, a soft blue so the
      board keeps its edge), accent the gold; glow and shadow (cloud-belly
      blue) in boardKits.tsx. Gold, not #ffd21f: a near-primary yellow
      the length of a balustrade is the yellow die's colour.
    */
    floor: { a: '#f7f3e8', b: '#cbd8e6' },
    wall: { color: '#a9c4e0', cap: '#d9b25a' },
    tower: { body: '#f6f1e2', roof: '#e3b84e' },
    jail: { platform: '#aecbe3', bars: '#5c7d99' },
    retreat: { padA: '#ffffff', padB: '#e3eff8', post: '#c9a05c', canopy: '#ff8ab0', pool: '#8fd0f0' },
    sky: { sun: { color: '#fff6d8', size: 1.8 }, stars: false, body: { kind: 'rainbow', color: '#ff6e6e' } },
    props: [
      { kind: 'cloudIsle', x: -3.46, z: -7.4, scale: 0.5 },
      { kind: 'cloudIsle', x: -3.2, z: -5.6, scale: 0.34 },
      { kind: 'banner', x: -3.38, z: -3.3, scale: 0.75, color: '#ff8ab0' },
      // Balloons pulled in from the far corners to the mid-walls, where
      // the camera actually looks — they were the only pigment on the
      // board and all of it was at the edges of the frame.
      { kind: 'balloon', x: -3.1, z: -1.6, scale: 0.6, color: '#33cc6b' },
      { kind: 'cloudIsle', x: -3.3, z: 0.2, scale: 0.3 },
      { kind: 'flowers', x: -3.4, z: 2, scale: 0.95, color: '#ff6e6e' },
      { kind: 'balloon', x: -3.46, z: 3.6, scale: 0.6, color: '#ff6e6e' },
      { kind: 'balloon', x: 3.42, z: -7.4, scale: 0.62, color: '#57c9e8' },
      { kind: 'cloudIsle', x: 3.44, z: -5.6, scale: 0.46 },
      { kind: 'banner', x: 3.46, z: -3.3, scale: 0.75, color: '#ffd21f' },
      { kind: 'balloon', x: 3.1, z: -1.6, scale: 0.58, color: '#ff8ab0' },
      { kind: 'cloudIsle', x: 3.28, z: 0.4, scale: 0.32 },
      { kind: 'balloon', x: 3.15, z: 2.2, scale: 0.62, color: '#cc79fc' },
      { kind: 'flowers', x: 3.46, z: 3.8, scale: 0.9, color: '#ff8ab0' },
      { kind: 'cloudIsle', x: -2.6, z: -8.9, scale: 0.42 },
      { kind: 'balloon', x: 0.1, z: -9, scale: 0.5, color: '#ffd21f' },
      { kind: 'cloudIsle', x: 2.6, z: -8.9, scale: 0.4 },
      { kind: 'cloudIsle', x: -1.1, z: -9.4, scale: 0.3 },
      { kind: 'cloudIsle', x: 1.4, z: -9.5, scale: 0.34 },
      { kind: 'banner', x: -3.95, z: -9.15, scale: 0.85, color: '#57c9e8' },
      { kind: 'cloudIsle', x: -3.8, z: -6.45, scale: 0.7 },
      { kind: 'balloon', x: 3.95, z: -9.15, scale: 0.7, color: '#ffd21f' },
      { kind: 'flowers', x: 3.8, z: -6.5, scale: 0.85, color: '#ff8ab0' },
      { kind: 'balloon', x: -3.7, z: -4.5, scale: 0.65, color: '#33cc6b' },
      { kind: 'lantern', x: 3.05, z: -4.45, scale: 0.8, color: '#ffd21f' },
      { kind: 'flowers', x: 3.5, z: -0.65, scale: 0.8, color: '#ff6e6e' },
    ],
    look: look(
      { kind: 'cloud', color: '#e9f3fa', roughness: 0.8, metalness: 0 },
      { kind: 'cloudGap', depths: '#5a8fc0', surface: '#cfe8fa', surfaceOpacity: 0.55, surfaceRoughness: 0.3,
        edge: '#ffffff', border: null },
      'cloud gap', 'puffy cloud', 'Wheee! A dice fell through the clouds!',
    ),
    lighting: DAY,
  },

  moon: {
    // A base. David's own example of the rule: "like how the space
    // station doesn't look like a castle." Dug in, since October 2026:
    // the walls are bulldozed regolith with habitat modules on them.
    structure: 'airlock',
    meadow: '#b9bcc4', hill: '#a3a7b0', mountain: '#8a8e99', cloud: null,
    /*
      Base the regolith, surface the berm (dust, so no metalness), accent
      the warm window light; the cap is the modules' white. Glow and
      shadow (the black of space past the horizon) in boardKits.tsx.
    */
    floor: { a: '#c6c9d0', b: '#adb1ba' },
    wall: { color: '#8f939c', cap: '#e8eaee' },
    tower: { body: '#e8eaee', roof: '#ffc845' },
    jail: { platform: '#838794', bars: '#3d404a' },
    retreat: { padA: '#d4d7de', padB: '#bcc0c9', post: '#6e7280', canopy: '#ffd21f', pool: '#57c9e8' },
    sky: { sun: null, stars: true, body: { kind: 'earth', color: '#3f7fd0' } },
    props: [
      { kind: 'moonRock', x: -3.44, z: -7.3, scale: 0.7 },
      { kind: 'moonRock', x: -3.28, z: -5.4, scale: 0.45 },
      { kind: 'lantern', x: -3.38, z: -3.4, scale: 0.85, color: '#ffd21f' },
      { kind: 'moonRock', x: -3.46, z: -1.4, scale: 0.55 },
      { kind: 'pebbles', x: -3.3, z: 0.5, scale: 0.95, color: '#a3a7b0' },
      { kind: 'moonRock', x: -3.44, z: 2.2, scale: 0.6 },
      { kind: 'banner', x: -3.46, z: 3.7, scale: 0.75, color: '#3f7fd0' },
      { kind: 'lantern', x: 3.42, z: -7.3, scale: 0.85, color: '#ffd21f' },
      { kind: 'moonRock', x: 3.3, z: -5.4, scale: 0.62 },
      { kind: 'moonRock', x: 3.38, z: -3.4, scale: 0.48 },
      { kind: 'pebbles', x: 3.46, z: -1.4, scale: 0.9, color: '#9a9eaa' },
      { kind: 'moonRock', x: 3.3, z: 0.5, scale: 0.55 },
      { kind: 'moonRock', x: 3.4, z: 2.2, scale: 0.4 },
      { kind: 'lantern', x: 3.46, z: 3.7, scale: 0.8, color: '#ffd21f' },
      { kind: 'moonRock', x: -2.5, z: -8.8, scale: 0.6 },
      { kind: 'pebbles', x: 0.1, z: -9.1, scale: 0.9, color: '#a3a7b0' },
      { kind: 'moonRock', x: 2.5, z: -8.8, scale: 0.55 },
      { kind: 'crate', x: -3.95, z: -9.15, scale: 0.85, color: '#9a9eaa' },
      { kind: 'moonRock', x: -3.8, z: -6.3, scale: 0.7 },
      { kind: 'lantern', x: 3.95, z: -9.15, scale: 0.85, color: '#ffd21f' },
      { kind: 'pebbles', x: 3.8, z: -6.3, scale: 0.85, color: '#a3a7b0' },
      { kind: 'moonRock', x: -3.05, z: -2.4, scale: 0.6 },
      { kind: 'crystal', x: -3.7, z: -4.4, scale: 0.6, color: '#8ad4e8' },
      { kind: 'pebbles', x: -3.05, z: -0.5, scale: 0.85, color: '#9a9eaa' },
      { kind: 'moonRock', x: 3.05, z: -2.4, scale: 0.65 },
      { kind: 'lantern', x: 3.7, z: -4.4, scale: 0.8, color: '#ffd21f' },
      { kind: 'banner', x: 3.05, z: -0.5, scale: 0.8, color: '#3f7fd0' },
    ],
    look: look(
      { kind: 'boulder', color: '#b3b7c0', roughness: 1, metalness: 0 },
      { kind: 'crater', depths: '#14161d', surface: '#9a9ea8', surfaceOpacity: 0.35, surfaceRoughness: 0.9,
        edge: '#e4e6ec', border: { kind: 'bank', color: '#a3a7b1' } },
      'crater', 'moon boulder', 'Gone! A dice fell into the crater!',
    ),
    lighting: night('#3d445f', '#2a2e3a', '#f2f4fa'),
  },

  /* ── BOUGHT IN THE STORE ───────────────────────────────────────── */

  beach: {
    /*
      A sand berm fenced with driftwood stakes and a sagging rope, the
      sea breaking at the top of the board (storeBoards.tsx).

      Palette, 18 Oct 2026 (docs/board-redesign.md): base the dry sand,
      surface the berm, accent the life-ring coral, glow the shallow
      turquoise, shadow the wet sand. The floor's second tone was
      lifted a real step apart from the first; at a whisker apart the
      ripples and the footprints painted nothing.
    */
    structure: 'driftwood',
    meadow: '#f0dfa8', hill: '#e6d090', mountain: null, cloud: '#ffffff',
    floor: { a: '#eedcae', b: '#d2b986' },
    wall: { color: '#d8c38e', cap: '#9a8e7a' },
    tower: { body: '#a99c86', roof: '#ef7d6a' },
    jail: { platform: '#c2a865', bars: '#6e5a34' },
    retreat: { padA: '#fff3d0', padB: '#efe0ae', post: '#8a5a34', canopy: '#ff6e6e', pool: '#4fd0c9' },
    sky: { sun: { color: '#fff6d8', size: 1.7 }, stars: false, body: null },
    props: [
      { kind: 'palm', x: -3.46, z: -7.3, scale: 0.62 },
      { kind: 'rock', x: -3.38, z: -3.4, scale: 0.7, color: '#c2a865' },
      { kind: 'palm', x: -3.5, z: -0.8, scale: 0.55 },
      { kind: 'pebbles', x: -3.4, z: 1.6, scale: 0.95, color: '#d9c08a' },
      // Was a beach umbrella; at the bottom of the screen it sat over the pads.
      { kind: 'rock', x: -3.46, z: 3.5, scale: 0.6, color: '#c2a865' },
      { kind: 'umbrella', x: 3.44, z: -7.3, scale: 0.58, color: '#ff6e6e' },
      { kind: 'palm', x: 3.42, z: -3.4, scale: 0.6 },
      { kind: 'bush', x: 3.46, z: -0.8, scale: 0.85, color: '#3a8a4a' },
      { kind: 'palm', x: 3.5, z: 1.6, scale: 0.52 },
      { kind: 'flowers', x: 3.46, z: 3.5, scale: 0.95, color: '#ff6e9e' },
      // Behind the jail is the surf now (storeBoards.tsx), so what stands
      // there is what stands in surf: rocks, and the palms and the sign
      // moved up onto the wet sand.
      { kind: 'rock', x: -2.4, z: -8.8, scale: 0.65, color: '#a99c86' },
      { kind: 'rock', x: 0.3, z: -9.2, scale: 0.45, color: '#9a8f7c' },
      { kind: 'rock', x: 2.5, z: -8.9, scale: 0.55, color: '#a99c86' },
      { kind: 'campfire', x: -3.75, z: -5.6, scale: 0.85 },
      { kind: 'palm', x: -3.9, z: -7.9, scale: 0.55 },
      { kind: 'crate', x: 3.75, z: -5.6, scale: 0.85, color: '#c2a865' },
      { kind: 'signpost', x: 3.85, z: -7.9, scale: 0.8, color: '#c2a865' },
      { kind: 'umbrella', x: -3.05, z: -2.1, scale: 0.7, color: '#ff6e6e' },
      { kind: 'pebbles', x: -3.05, z: 0.4, scale: 0.85, color: '#d9c08a' },
      { kind: 'bush', x: -3.05, z: -4.6, scale: 0.75, color: '#3a8a4a' },
      { kind: 'palm', x: 3.05, z: -2.1, scale: 0.5 },
      { kind: 'flowers', x: 3.05, z: 0.4, scale: 0.85, color: '#ff6e9e' },
      { kind: 'rock', x: 3.05, z: -4.6, scale: 0.6, color: '#c2a865' },
    ],
    look: look(
      { kind: 'sandcastle', color: '#e6d090', roughness: 1, metalness: 0 },
      { kind: 'tidePool', water: true, depths: '#0a4a52', surface: '#3fc9c2', surfaceOpacity: 0.65, surfaceRoughness: 0.1,
        edge: '#fff3d0', border: null },
      'tide pool', 'sandcastle', 'Splash! A dice fell in the tide pool!',
    ),
    lighting: DAY,
  },

  candy: {
    /*
      A bar of milk chocolate in a frosting meadow, fenced with candy
      canes and gumdrops on a piped-icing wall.

      The floor was pale pink squares — "pink bathroom tiles" in the
      18 Oct 2026 review — and is chocolate now: base the milk
      chocolate, surface the pink frosting, accent the cane red, glow
      the mint, shadow the dark chocolate in the moulding. Pink stays
      outside the tray, where the meadow is, so the board itself is the
      one brown thing in a pink world and every die sits on it clearly.
    */
    structure: 'gingerbread',
    meadow: '#f4b5d6', hill: '#e89cc6', mountain: '#d086b4', cloud: '#ffe8f4',
    floor: { a: '#8f5f40', b: '#6a4029' },
    wall: { color: '#eea4c4', cap: '#fff2f7' },
    tower: { body: '#eea4c4', roof: '#8ae0c0' },
    jail: { platform: '#d68cb8', bars: '#8a4a6e' },
    retreat: { padA: '#fff0f7', padB: '#f7d6e8', post: '#a8624a', canopy: '#8ae0c0', pool: '#8ad4e8' },
    sky: { sun: { color: '#fff6d8', size: 1.4 }, stars: false, body: null },
    props: [
      { kind: 'lollipop', x: -3.44, z: -7.3, scale: 0.7, color: '#ff6e6e' },
      { kind: 'flowers', x: -3.38, z: -3.4, scale: 0.95, color: '#ff8ab0' },
      { kind: 'lollipop', x: -3.46, z: -0.8, scale: 0.6, color: '#8ae0c0' },
      { kind: 'rock', x: -3.4, z: 1.6, scale: 0.65, color: '#f7f0e0' },
      { kind: 'banner', x: -3.46, z: 3.5, scale: 0.75, color: '#ff6e6e' },
      { kind: 'lollipop', x: 3.42, z: -7.3, scale: 0.72, color: '#ffd21f' },
      { kind: 'rock', x: 3.38, z: -3.4, scale: 0.6, color: '#f7f0e0' },
      { kind: 'lollipop', x: 3.46, z: -0.8, scale: 0.62, color: '#b06ee8' },
      { kind: 'flowers', x: 3.4, z: 1.6, scale: 0.9, color: '#8ae0c0' },
      { kind: 'lollipop', x: 3.46, z: 3.5, scale: 0.55, color: '#ff6e6e' },
      { kind: 'flowers', x: -2.4, z: -8.8, scale: 0.9, color: '#ff8ab0' },
      { kind: 'lollipop', x: 0.1, z: -9, scale: 0.5, color: '#8ae0c0' },
      { kind: 'flowers', x: 2.5, z: -8.8, scale: 0.85, color: '#ffd21f' },
      { kind: 'lollipop', x: -3.75, z: -5.6, scale: 0.7, color: '#8ae0c0' },
      { kind: 'flowers', x: -3.95, z: -9.15, scale: 0.85, color: '#ff8ab0' },
      { kind: 'lollipop', x: 3.75, z: -5.6, scale: 0.65, color: '#b06ee8' },
      { kind: 'banner', x: 3.95, z: -9.15, scale: 0.8, color: '#ff6e6e' },
      { kind: 'lollipop', x: -3.05, z: -2.1, scale: 0.7, color: '#ffd21f' },
      { kind: 'flowers', x: -3.05, z: 0.4, scale: 0.8, color: '#8ae0c0' },
      { kind: 'rock', x: -3.05, z: -4.6, scale: 0.6, color: '#f7f0e0' },
      { kind: 'lollipop', x: 3.05, z: -2.1, scale: 0.68, color: '#ff6e6e' },
      { kind: 'flowers', x: 3.05, z: 0.4, scale: 0.85, color: '#ffd21f' },
      { kind: 'rock', x: 3.05, z: -4.6, scale: 0.55, color: '#f7f0e0' },
    ],
    look: look(
      { kind: 'gumdrop', color: '#e2609a', roughness: 0.35, metalness: 0 },
      { kind: 'chocolate', depths: '#3a1d12', surface: '#7a4428', surfaceOpacity: 0.7, surfaceRoughness: 0.2,
        edge: '#e8c9a8', border: { kind: 'stone', color: '#e88ab4' } },
      'chocolate pool', 'gumdrop', 'Gloop! A dice fell in the chocolate!',
    ),
    lighting: DAY,
  },

  glade: {
    /*
      Mossy boulders round a clearing. Was a blue-black castle at 70%
      below a third brightness; it is now a MOSSY green glade under a
      moon, which is both brighter and further from the reef — the two
      were the closest pair of teals in the set.
    */
    structure: 'mossStone',
    /*
      Three value bands on purpose, after a 31 Aug 2026 review found
      everything living in one: the tray is a LIGHT mown clearing, the
      ground outside is DARK dusk moss pulled toward the teal sky, and
      the wall between them is warm earth-and-stone brown so the border
      belongs to neither green. Collapse any of these back together and
      the arena edge disappears again.
    */
    meadow: '#2b5747', hill: '#1e453c', mountain: '#3c7a64',
    cloud: null,
    /*
      Dark moss now, as the 18 Oct 2026 brief asks — and still apart from
      the green die by LIGHTNESS, which is what the old note here was
      protecting. The lawn it replaces was paler than the die (#a3c9a5);
      this is two value steps darker than it and pulled toward blue, so
      #33cc6b reads as the brightest green on the board instead of
      dissolving into it. At the old mid-green #74b183 the die vanished;
      neither side of that value is the problem, the middle was.

      Palette: base the moss, surface the dark stone of the wall, accent
      the lichen grey on the boulders, glow the cyan and lime spores,
      shadow the crevices between the cushions.
    */
    floor: { a: '#4a7d66', b: '#2f5747' },
    wall: { color: '#4f4c45', cap: '#7c776a' },
    tower: { body: '#4f4c45', roof: '#7ff0dc' },
    jail: { platform: '#2f5a48', bars: '#152e22' },
    retreat: { padA: '#5f9c78', padB: '#4a8562', post: '#33684a', canopy: '#4fd0c9', pool: '#4fd0c9' },
    sky: { sun: null, stars: true, body: { kind: 'moon', color: '#e9f0f7' } },
    props: [
      // Toadstool caps in the two spore colours — cyan and yellow-green
      // — so the glow on the ground has lamps standing over it.
      { kind: 'mushroom', x: -3.44, z: -7.3, scale: 0.6, color: '#4fe8d6' },
      { kind: 'mushroom', x: -3.28, z: -5.5, scale: 0.42, color: '#c9f26e' },
      { kind: 'pine', x: -3.38, z: -3.4, scale: 0.58, color: '#245c40' },
      { kind: 'mushroom', x: -3.46, z: -1.4, scale: 0.5, color: '#c9f26e' },
      { kind: 'flowers', x: -3.3, z: 0.4, scale: 0.95, color: '#8ad4e8' },
      { kind: 'mushroom', x: -3.44, z: 2.1, scale: 0.46, color: '#4fe8d6' },
      { kind: 'bush', x: -3.46, z: 3.6, scale: 0.9, color: '#2f6b4a' },
      { kind: 'pine', x: 3.42, z: -7.3, scale: 0.6, color: '#245c40' },
      { kind: 'mushroom', x: 3.3, z: -5.5, scale: 0.55, color: '#4fe8d6' },
      { kind: 'mushroom', x: 3.38, z: -3.4, scale: 0.48, color: '#4fe8d6' },
      { kind: 'pebbles', x: 3.46, z: -1.4, scale: 0.95, color: '#8a7f6d' },
      { kind: 'mushroom', x: 3.3, z: 0.5, scale: 0.52, color: '#c9f26e' },
      { kind: 'flowers', x: 3.4, z: 2.2, scale: 0.9, color: '#8ad4e8' },
      { kind: 'bush', x: 3.46, z: 3.7, scale: 0.85, color: '#2f6b4a' },
      { kind: 'mushroom', x: -2.5, z: -8.8, scale: 0.5, color: '#c9f26e' },
      { kind: 'pebbles', x: 0.1, z: -9.1, scale: 0.9, color: '#8a7f6d' },
      { kind: 'pine', x: 2.5, z: -8.8, scale: 0.46, color: '#245c40' },
      { kind: 'mushroom', x: -3.95, z: -9.15, scale: 0.75, color: '#c9f26e' },
      { kind: 'lantern', x: -3.4, z: -8.3, scale: 0.8, color: '#4fe8d6' },
      { kind: 'pine', x: 3.95, z: -9.15, scale: 0.5, color: '#245c40' },
      { kind: 'pebbles', x: 3.4, z: -8.3, scale: 0.85, color: '#8a7f6d' },
      { kind: 'mushroom', x: -3.7, z: -4.45, scale: 0.7, color: '#4fe8d6' },
      { kind: 'bush', x: -3.05, z: -2.4, scale: 0.75, color: '#2f6b4a' },
      { kind: 'flowers', x: 3.7, z: -4.45, scale: 0.85, color: '#8ad4e8' },
      { kind: 'mushroom', x: 3.05, z: -2.4, scale: 0.65, color: '#c9f26e' },
      { kind: 'pine', x: 3.05, z: -0.5, scale: 0.48, color: '#245c40' },
    ],
    look: look(
      { kind: 'mushroom', color: '#3a7f86', roughness: 0.6, metalness: 0 },
      { kind: 'spring', water: true, depths: '#0a2418', surface: '#2fb8a0', surfaceOpacity: 0.7, surfaceRoughness: 0.15,
        edge: '#8ff5e0', border: { kind: 'bank', color: '#33684a' } },
      'glowing spring', 'glowing mushroom', 'Ploop! A dice fell in the glowing spring!',
    ),
    lighting: night('#4a9a7e', '#2c5a44', '#b8f0e0'),
  },

  cove: {
    /*
      A ship tied up at a quay: the board is her deck, the walls are her
      bulwarks with a railing, cannon and boarding nets, and the sea is
      on three sides of her (storeBoards.tsx). It used to be a hull
      beached on sand, which from above is a wooden box in a sandpit.

      Palette: base the honey deck, surface the dark hull, accent the
      brass, glow the lanterns, shadow the tar in the seams.
    */
    structure: 'shipHull',
    meadow: '#c9b382', hill: '#b89e68', mountain: '#6e7d8a', cloud: '#e9e4d8',
    floor: { a: '#c19763', b: '#94693e' },
    wall: { color: '#5a3b27', cap: '#3d281a' },
    tower: { body: '#5a3b27', roof: '#ffd27a' },
    jail: { platform: '#66492c', bars: '#33241a' },
    retreat: { padA: '#d9c799', padB: '#c2ab78', post: '#66492c', canopy: '#c23b3b', pool: '#2a7a9e' },
    sky: { sun: { color: '#fff0c0', size: 1.4 }, stars: false, body: null },
    /*
      Everything round the ship is sea now, so the scenery is what floats
      or stands in it: other ships at anchor, rocks, drifting cargo and
      kelp. The hay bales, the bush and the campfire were standing on the
      water. Kept off the cannon (z -3.0, -0.4, 2.2) so the guns show.
    */
    props: [
      { kind: 'shipMast', x: -3.6, z: -7.3, scale: 0.42 },
      { kind: 'rock', x: -3.55, z: -4.3, scale: 0.55, color: '#6e7d8a' },
      { kind: 'seaweed', x: -3.5, z: -1.7, scale: 0.7 },
      { kind: 'crate', x: -3.6, z: 0.9, scale: 0.7, color: '#6e5a3d' },
      { kind: 'rock', x: -3.5, z: 3.4, scale: 0.6, color: '#5c6a78' },
      { kind: 'shipMast', x: 3.6, z: -6.9, scale: 0.4 },
      { kind: 'crate', x: 3.55, z: -4.3, scale: 0.75, color: '#6e5a3d' },
      { kind: 'rock', x: 3.55, z: -1.6, scale: 0.65, color: '#5c6a78' },
      { kind: 'seaweed', x: 3.5, z: 0.8, scale: 0.75 },
      { kind: 'rock', x: 3.55, z: 3.3, scale: 0.55, color: '#6e7d8a' },
      { kind: 'rock', x: -2.4, z: -8.8, scale: 0.7, color: '#6e7d8a' },
      { kind: 'shipMast', x: 0.4, z: -9.3, scale: 0.36 },
      { kind: 'crate', x: 2.5, z: -8.7, scale: 0.7, color: '#6e5a3d' },
      { kind: 'rock', x: -3.95, z: -9.15, scale: 0.6, color: '#5c6a78' },
      { kind: 'seaweed', x: 3.95, z: -9.15, scale: 0.7 },
    ],
    look: look(
      { kind: 'treasure', color: '#d9a845', roughness: 0.35, metalness: 0.7 },
      { kind: 'cargoHatch', depths: '#0b3550', surface: '#7a5a3a', surfaceOpacity: 0.7, surfaceRoughness: 0.12,
        edge: '#3f8fb0', border: { kind: 'hull', color: '#6e4a2a' } },
      'cargo hatch', 'treasure pile', 'Splash! A dice fell through the cargo hatch!',
    ),
    lighting: DAY,
  },

  farm: {
    /*
      A white picket fence on a grassy bank round a ploughed field.

      It was meant to be a fence all along, and from above it read as a
      wrestling ring: a thick brown wall with white diamonds on it and a
      grey knob on every corner post (18 Oct 2026 review). From almost
      straight down a fence is its PICKETS — a close white dashed line —
      so the bank is green, the pickets are many, thin and white, and
      the corners are gateposts with a sunflower.

      Palette: base the ploughed earth, surface the grass bank, accent
      the fence white, glow the sunflower, shadow the furrows.
    */
    structure: 'picket',
    meadow: '#a8c45c', hill: '#93b34a', mountain: '#7d9958', cloud: '#ffffff',
    floor: { a: '#a8805a', b: '#7a5739' },
    wall: { color: '#7ea650', cap: '#efeadc' },
    tower: { body: '#c23b3b', roof: '#f0c040' },
    jail: { platform: '#8f6c44', bars: '#4a3823' },
    retreat: { padA: '#f0e6c4', padB: '#dfd0a0', post: '#8f6c44', canopy: '#c23b3b', pool: '#57b0e8' },
    sky: { sun: { color: '#fff6d8', size: 1.6 }, stars: false, body: null },
    props: [
      { kind: 'barn', x: -3.5, z: -7.3, scale: 0.5 },
      { kind: 'hayBale', x: -3.3, z: -5.4, scale: 0.8 },
      { kind: 'roundTree', x: -3.38, z: -3.4, scale: 0.58, color: '#5c9e3d' },
      { kind: 'flowers', x: -3.44, z: -1.5, scale: 0.9, color: '#ffffff' },
      { kind: 'hayBale', x: -3.46, z: 0.3, scale: 0.9 },
      { kind: 'flowers', x: -3.4, z: 2, scale: 0.95, color: '#ffd21f' },
      { kind: 'bush', x: -3.46, z: 3.6, scale: 0.9, color: '#5c9e3d' },
      { kind: 'roundTree', x: 3.42, z: -7.3, scale: 0.6, color: '#6eb34a' },
      { kind: 'hayBale', x: 3.3, z: -5.4, scale: 0.85 },
      { kind: 'hayBale', x: 3.38, z: -3.4, scale: 0.75 },
      { kind: 'roundTree', x: 3.46, z: -1.4, scale: 0.52, color: '#5c9e3d' },
      { kind: 'flowers', x: 3.32, z: 0.4, scale: 0.9, color: '#ff6e6e' },
      { kind: 'bush', x: 3.4, z: 2.1, scale: 0.85, color: '#6eb34a' },
      { kind: 'hayBale', x: 3.46, z: 3.7, scale: 0.8 },
      { kind: 'bush', x: -2.5, z: -8.8, scale: 0.85, color: '#6eb34a' },
      { kind: 'hayBale', x: 0.1, z: -9.1, scale: 0.8 },
      { kind: 'roundTree', x: 2.5, z: -8.8, scale: 0.46, color: '#5c9e3d' },
      { kind: 'signpost', x: -3.95, z: -9.15, scale: 0.85, color: '#8a5a34' },
      { kind: 'hayBale', x: -3.8, z: -6.3, scale: 0.7 },
      { kind: 'roundTree', x: 3.95, z: -9.15, scale: 0.6, color: '#5c9e3d' },
      { kind: 'crate', x: 3.8, z: -6.3, scale: 0.85, color: '#8a5a34' },
      { kind: 'flowers', x: -3.7, z: -4.4, scale: 0.85, color: '#ffd21f' },
      { kind: 'bush', x: -3.05, z: -2.45, scale: 0.75, color: '#6eb34a' },
      { kind: 'flowers', x: -3.05, z: -0.6, scale: 0.8, color: '#ffffff' },
      { kind: 'roundTree', x: 3.05, z: -2.4, scale: 0.58, color: '#6eb34a' },
      { kind: 'hayBale', x: 3.7, z: -4.4, scale: 0.65 },
    ],
    look: look(
      { kind: 'haystack', color: '#d9b45a', roughness: 1, metalness: 0 },
      { kind: 'mud', depths: '#3d2a16', surface: '#7a5634', surfaceOpacity: 0.85, surfaceRoughness: 0.7,
        edge: '#d9c799', border: { kind: 'bank', color: '#6e5433' } },
      'mud puddle', 'haystack', 'Squelch! A dice fell in the mud!',
    ),
    lighting: DAY,
  },

  reef: {
    /*
      Coral heads heaped round the rim. Nothing on a reef is squared off.

      18 Oct 2026: the wall is now live rock carrying five KINDS of coral
      — brain domes, table plates, staghorn, tube sponges, anemones — not
      one repeated blob, and the floor is open sea-floor sand with light
      moving over it (storeBoards.tsx). The tray was teal water-on-teal;
      sand is what a reef stands on and what a dice is easy to see on.

      Palette: base the pale sand, surface the violet live rock, accent
      the coral, glow the caustic light, shadow the deep water beyond.
    */
    structure: 'coralRim',
    meadow: '#1a6673', hill: '#125460', mountain: '#0d4550', cloud: null,
    floor: { a: '#d6c9a2', b: '#a2977a' },
    wall: { color: '#7a6f95', cap: '#5f5679' },
    tower: { body: '#625878', roof: '#ff8a5c' },
    jail: { platform: '#26858f', bars: '#0a333a' },
    retreat: { padA: '#3fbccc', padB: '#2a9aa8', post: '#c26e3d', canopy: '#ff8a5c', pool: '#0d4550' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'coral', x: -3.44, z: -7.3, scale: 0.85, color: '#ff8a5c' },
      { kind: 'coral', x: -3.3, z: -5.5, scale: 0.6, color: '#b884d8' },
      { kind: 'seaweed', x: -3.38, z: -3.4, scale: 0.8 },
      { kind: 'coral', x: -3.46, z: -1.4, scale: 0.7, color: '#ff6e9e' },
      { kind: 'coral', x: -3.3, z: 0.4, scale: 0.55, color: '#5ce0b0' },
      { kind: 'pebbles', x: -3.4, z: 2, scale: 0.95, color: '#125460' },
      { kind: 'coral', x: -3.46, z: 3.6, scale: 0.65, color: '#8ad4e8' },
      { kind: 'coral', x: 3.42, z: -7.3, scale: 0.8, color: '#ffc95c' },
      { kind: 'coral', x: 3.3, z: -5.5, scale: 0.58, color: '#5ce0b0' },
      { kind: 'coral', x: 3.38, z: -3.4, scale: 0.72, color: '#b884d8' },
      { kind: 'seaweed', x: 3.46, z: -1.4, scale: 0.85 },
      { kind: 'coral', x: 3.32, z: 0.4, scale: 0.62, color: '#ff8a5c' },
      { kind: 'coral', x: 3.4, z: 2.1, scale: 0.7, color: '#ff6e9e' },
      { kind: 'seaweed', x: 3.46, z: 3.7, scale: 0.75 },
      { kind: 'coral', x: -2.5, z: -8.8, scale: 0.6, color: '#ff6e9e' },
      { kind: 'coral', x: 0.1, z: -9.1, scale: 0.55, color: '#ffc95c' },
      { kind: 'coral', x: 2.5, z: -8.8, scale: 0.58, color: '#8ad4e8' },
      { kind: 'coral', x: -3.95, z: -9.15, scale: 0.7, color: '#5ce0b0' },
      { kind: 'seaweed', x: -3.4, z: -8.3, scale: 0.8 },
      { kind: 'coral', x: 3.95, z: -9.15, scale: 0.65, color: '#ffc95c' },
      { kind: 'pebbles', x: 3.4, z: -8.3, scale: 0.85, color: '#125460' },
      { kind: 'coral', x: -3.7, z: -4.45, scale: 0.68, color: '#ff8a5c' },
      { kind: 'seaweed', x: -3.05, z: -2.4, scale: 0.75 },
      { kind: 'coral', x: 3.7, z: -4.45, scale: 0.6, color: '#b884d8' },
      { kind: 'coral', x: 3.05, z: -2.4, scale: 0.7, color: '#ff6e9e' },
    ],
    look: look(
      { kind: 'anemone', color: '#5c5a7a', roughness: 0.8, metalness: 0 },
      { kind: 'whirlpool', water: true, depths: '#041e24', surface: '#1a7a8a', surfaceOpacity: 0.6, surfaceRoughness: 0.3,
        edge: '#bff4fa', border: { kind: 'stone', color: '#125460' } },
      'whirlpool', 'sea anemone', 'Swoosh! A dice got sucked into the whirlpool!',
    ),
    // The key is a paler sea-light than it was (#9fe0f0), so the sand reads
    // as sand and the coral keeps its warm colours under the water.
    lighting: night('#3a9cb4', '#1a5662', '#d6f2f6'),
  },

  city: {
    /*
      A ROOFTOP: panelled parapet, a lit strip along it, aerial masts at
      the corners. It was the darkest picture in the set by a distance —
      88% of its pixels below a third brightness, which is why David
      could not tell what it was. It is now DUSK rather than midnight,
      the concrete is lit from the streets below, and the skyline behind
      still reads as night because the sky and the towers carry that.
    */
    /*
      18 Oct 2026: the roof is tarred felt with gravel, sealant and
      drains, the parapet carries what a real roof does — air
      conditioners, vents, a pipe run, aerials and a dish — the corners
      are water towers, and the ground outside is the street grid a long
      way down rather than more roof (storeBoards.tsx, groundTexture.ts).

      Palette: base the tar felt, surface the concrete parapet, accent
      the lit windows, glow the street lamps, shadow the streets.
    */
    /*
      19 Oct 2026, David: "Keep the same night time city aesthetic but
      make it look better." Still night, but a night with light in it:
      the tar is moonlit blue-grey rather than wet cement, the parapet is
      a shade cooler and darker so the fittings on it read, the roofs
      below are lighter so the street grid shows as a grid of buildings
      rather than a void with dots in it, and the lighting is split the
      way a city night is — sodium-warm key, blue fill — so lit faces go
      amber and shadows go blue instead of everything going grey.
    */
    structure: 'parapet',
    meadow: '#7a82a8', hill: '#585f86', mountain: null, cloud: '#565d80',
    floor: { a: '#6b7290', b: '#4f5570' },
    wall: { color: '#777d96', cap: '#9fa5ba', metalness: 0.1 },
    tower: { body: '#777d96', roof: '#ffc95c' },
    jail: { platform: '#717691', bars: '#2c2f42' },
    retreat: { padA: '#8a90ab', padB: '#747a97', post: '#4c5170', canopy: '#ffc95c', pool: '#57c9e8' },
    sky: { sun: null, stars: true, body: { kind: 'moon', color: '#f2ecd8' } },
    /*
      Neighbouring towers, and nothing else. The ground outside the
      parapet is the street a long way down now, and the lanterns,
      bushes, banners and signposts that used to stand on it read as
      giants on the pavement. Towers of different heights coming up past
      the roof are the one thing that belongs there — and they are what
      makes the drop.
    */
    props: [
      { kind: 'cityTower', x: -3.5, z: -7.3, scale: 0.46 },
      { kind: 'cityTower', x: -3.35, z: -5.4, scale: 0.32 },
      { kind: 'cityTower', x: -3.45, z: -3.4, scale: 0.4 },
      { kind: 'cityTower', x: -3.35, z: -1.5, scale: 0.3 },
      { kind: 'cityTower', x: -3.5, z: 0.4, scale: 0.38 },
      { kind: 'cityTower', x: -3.35, z: 2.1, scale: 0.3 },
      { kind: 'cityTower', x: -3.45, z: 3.7, scale: 0.4 },
      { kind: 'cityTower', x: 3.5, z: -7.3, scale: 0.5 },
      { kind: 'cityTower', x: 3.35, z: -5.4, scale: 0.34 },
      { kind: 'cityTower', x: 3.4, z: -3.4, scale: 0.36 },
      { kind: 'cityTower', x: 3.5, z: -1.4, scale: 0.44 },
      { kind: 'cityTower', x: 3.4, z: 0.5, scale: 0.36 },
      { kind: 'cityTower', x: 3.35, z: 2.2, scale: 0.3 },
      { kind: 'cityTower', x: 3.45, z: 3.7, scale: 0.4 },
      { kind: 'cityTower', x: -2.5, z: -8.8, scale: 0.42 },
      { kind: 'cityTower', x: 0.1, z: -9.1, scale: 0.3 },
      { kind: 'cityTower', x: 2.5, z: -8.8, scale: 0.4 },
    ],
    look: look(
      { kind: 'acUnit', color: '#9aa0b8', roughness: 0.5, metalness: 0.3 },
      { kind: 'skylight', depths: '#b0743e', surface: '#f0d9a8', surfaceOpacity: 0.4, surfaceRoughness: 0.6,
        edge: '#ffc95c', border: { kind: 'hull', color: '#717691' } },
      'skylight', 'rooftop air conditioner', 'Clang! A dice fell through the skylight!',
    ),
    lighting: night('#7d8ac4', '#363a56', '#ffd39a'),
  },

  toybox: {
    /*
      A playmat on the floorboards, walled with interlocking bricks.

      18 Oct 2026: the wall is now a real brick wall — courses of
      two-, three- and four-stud bricks, staggered, studs on top — where
      it was a row of small cubes, and the floor is a soft mint playmat
      with a road printed round its edge instead of yellow checks
      (storeBoards.tsx, groundTexture.ts). Mint because none of the six
      dice is mint, and ivory dice read on it at a glance.

      Palette: base the mint mat, surface the brick, accent the mustard
      and cream bricks, glow the beach ball, shadow the mat's binding.
    */
    structure: 'blocks',
    meadow: '#d9a05c', hill: '#c98d4a', mountain: null, cloud: null,
    floor: { a: '#93c9bf', b: '#6ba69c' },
    // The cap and roof are OFF the dice palette. The crest cycles
    // [wall.color, cap, accent], and at #c23b3b / #3f7fd0 / #ffd21f that
    // put 48 red, blue and yellow cubes the size and colour of dice
    // along the rim — so the wall looked like a row of dice and you had
    // to look twice to find the real ones. It is the last arena a
    // player unlocks, at 3350 coins, and it should be the clearest.
    // Red toy frame stays; the rim goes mint and cream. The bricks
    // themselves (storeBoards.tsx) keep to the same rule: coral, teal,
    // mustard, periwinkle, cream and sage, none of them a die's colour,
    // and long with studs so none of them is a die's shape either.
    wall: { color: '#d06a5e', cap: '#f1e6cf' },
    tower: { body: '#5aa7a8', roof: '#e7b84f' },
    jail: { platform: '#9e2f2f', bars: '#4a2a1a' },
    retreat: { padA: '#f0dfb4', padB: '#e0c98e', post: '#8a5a34', canopy: '#3fa35c', pool: '#57c9e8' },
    sky: { sun: { color: '#fff6d8', size: 1.4 }, stars: false, body: null },
    props: [
      // Blocks in the wall's own muted colours: a red, blue or yellow cube
      // beside the board is a die you have to look at twice.
      { kind: 'toyBlock', x: -3.46, z: -7.3, scale: 0.5, color: '#d06a5e' },
      { kind: 'balloon', x: -3.38, z: -3.4, scale: 0.6, color: '#ff6e6e' },
      { kind: 'toyBlock', x: -3.46, z: -0.8, scale: 0.45, color: '#93c27e' },
      { kind: 'flowers', x: -3.4, z: 1.6, scale: 0.95, color: '#ff6e6e' },
      { kind: 'toyBlock', x: -3.46, z: 3.5, scale: 0.42, color: '#b79ad8' },
      { kind: 'toyBlock', x: 3.44, z: -7.3, scale: 0.5, color: '#7c95d6' },
      { kind: 'banner', x: 3.38, z: -3.4, scale: 0.75, color: '#7c95d6' },
      { kind: 'toyBlock', x: 3.46, z: -0.8, scale: 0.46, color: '#e7b84f' },
      { kind: 'balloon', x: 3.4, z: 1.6, scale: 0.58, color: '#57c9e8' },
      { kind: 'toyBlock', x: 3.46, z: 3.5, scale: 0.42, color: '#d06a5e' },
      { kind: 'toyBlock', x: -2.4, z: -8.8, scale: 0.44, color: '#e7b84f' },
      { kind: 'pebbles', x: 0.1, z: -9, scale: 0.9, color: '#c98d4a' },
      { kind: 'toyBlock', x: 2.5, z: -8.8, scale: 0.42, color: '#93c27e' },
      { kind: 'duel', x: -3.75, z: -5.6, scale: 1.0, color: '#7c95d6' },
      { kind: 'crate', x: -3.95, z: -9.15, scale: 0.85, color: '#c98d4a' },
      { kind: 'toyBlock', x: 3.75, z: -5.6, scale: 0.6, color: '#93c27e' },
      { kind: 'balloon', x: 3.95, z: -9.15, scale: 0.7, color: '#e7b84f' },
      { kind: 'toyBlock', x: -3.05, z: -2.1, scale: 0.58, color: '#b79ad8' },
      { kind: 'balloon', x: -3.05, z: 0.4, scale: 0.65, color: '#57c9e8' },
      { kind: 'flowers', x: -3.05, z: -4.6, scale: 0.85, color: '#ff6e6e' },
      { kind: 'toyBlock', x: 3.05, z: -2.1, scale: 0.55, color: '#d06a5e' },
      { kind: 'toyBlock', x: 3.05, z: 0.4, scale: 0.6, color: '#7c95d6' },
      { kind: 'pebbles', x: 3.05, z: -4.6, scale: 0.85, color: '#c98d4a' },
    ],
    look: look(
      { kind: 'beachBall', color: '#3fa35c', roughness: 0.5, metalness: 0 },
      { kind: 'toyBox', depths: '#e8d6b0', surface: '#f2c98a', surfaceOpacity: 0.8, surfaceRoughness: 0.5,
        edge: '#f2c14e', border: { kind: 'stone', color: '#b8403a' } },
      'toy box', 'beach ball', 'Boing! A dice fell in the toy box!',
    ),
    lighting: DAY,
  },

  dino: {
    /*
      Dino Valley, the first battlefield sold for real money ($2.99),
      20 Oct 2026. David: "give me a cool arena worth 3 dollars ... it
      can be a completely different theme", then "Yes, do those things.
      Also make the dinosaurs move around the surroundings." A clearing in a prehistoric valley: packed red
      earth with dinosaur footprints pressed into it, a rim of mossy
      boulders and ferns, giant fossil ribs arching at the corners, a
      tar pit, and dinosaurs going about their day around it.
    */
    structure: 'fernRock',
    meadow: '#79a845', hill: '#638f38', mountain: '#7a6650', cloud: '#ffffff',
    floor: { a: '#c09062', b: '#956a42' },
    wall: { color: '#857a68', cap: '#9a8c74' },
    tower: { body: '#ece0c4', roof: '#4f8a30' },
    jail: { platform: '#857a68', bars: '#ece0c4' },
    retreat: { padA: '#efe2c0', padB: '#dcc89a', post: '#7a5636', canopy: '#c9a25a', pool: '#5fb8c8' },
    sky: { sun: { color: '#fff3c8', size: 1.8 }, stars: false, body: null },
    /*
      Few props, and none on the strips beside the walls: that is where
      the dinosaurs walk (dinoLife.tsx). A few stand just inside their
      path, at x ±3.05, and the far corners keep a tree and a bush,
      outside the loop the walkers take round the back.
    */
    props: [
      { kind: 'roundTree', x: -3.05, z: -2.1, scale: 0.5, color: '#3f7a28' },
      { kind: 'bush', x: 3.05, z: -2.1, scale: 0.8, color: '#5f9a3a' },
      { kind: 'rock', x: -3.05, z: 0.4, scale: 0.6, color: '#857a68' },
      { kind: 'roundTree', x: 3.05, z: 0.4, scale: 0.48, color: '#5f9a3a' },
      { kind: 'pebbles', x: -3.05, z: 2.8, scale: 0.85, color: '#9a8c74' },
      { kind: 'bush', x: 3.05, z: 2.8, scale: 0.75, color: '#4f8a30' },
      { kind: 'bush', x: -3.05, z: -4.6, scale: 0.75, color: '#4f8a30' },
      { kind: 'rock', x: 3.05, z: -4.6, scale: 0.65, color: '#9a8c74' },
      { kind: 'bush', x: -3.95, z: -9.15, scale: 0.8, color: '#4f8a30' },
      { kind: 'roundTree', x: 3.95, z: -9.15, scale: 0.5, color: '#3f7a28' },
    ],
    look: look(
      { kind: 'eggNest', color: '#a07a48', roughness: 1, metalness: 0 },
      { kind: 'tarPit', depths: '#0b0908', surface: '#2a221e', surfaceOpacity: 0.95, surfaceRoughness: 0.1,
        edge: '#9fb0b8', border: { kind: 'bank', color: '#5a4a3a' } },
      'tar pit', 'nest of eggs', 'Gloop! A dice sank in the tar pit!',
    ),
    lighting: DAY,
  },

  /* ── SEASON 2 OF THE PASS: SUN & MOON ──────────────────────────── */

  suntemple: {
    /*
      Sun Temple, season 2 of the pass (21 Oct 2026). David, on the pass
      rotating monthly: "Make 2 new dice and 2 new arenas every month
      normally going on with a theme like how this one is fire and ice."
      A temple clearing at golden hour: sandstone paving with a great
      sun carved into the middle of it, walls of cut sandstone with sun
      medallions and braziers along them, a stepped shrine at each far
      corner, obelisks and palms round about, a well of sunlit water,
      and a procession of priests carrying the sun round the temple
      while a phoenix circles overhead (templeLife.tsx).

      Few props on the strips beside the walls: that is where the
      procession walks. The ones there stand against the wall, at
      x ±2.95, inside its path.
    */
    structure: 'sunstone',
    /*
      The ground is red earth with dry olive scrub (mountain is the
      scrub's colour); the paving is paler than it and the walls darker,
      so the tray reads as a tray. The first render had floor, walls and
      ground in one beige, and the board vanished into it.
    */
    meadow: '#b9803f', hill: '#9a6530', mountain: '#7f8a3c', cloud: null,
    floor: { a: '#e6c88e', b: '#cfa868' },
    wall: { color: '#a8743c', cap: '#e6c98a' },
    tower: { body: '#e8d0a0', roof: '#f0b240' },
    jail: { platform: '#b8894a', bars: '#6b4a2a' },
    retreat: { padA: '#efdcb0', padB: '#dcc08a', post: '#8a5a34', canopy: '#f0b240', pool: '#5fb8c8' },
    sky: { sun: { color: '#fff0b0', size: 2 }, stars: false, body: null },
    props: [
      { kind: 'palm', x: -2.95, z: -4.6, scale: 0.62 },
      { kind: 'torch', x: -2.95, z: -2.1, scale: 0.9, color: '#ffb347' },
      { kind: 'rock', x: -2.95, z: 0.4, scale: 0.6, color: '#c8a264' },
      { kind: 'palm', x: -2.95, z: 2.8, scale: 0.58 },
      { kind: 'palm', x: 2.95, z: -4.6, scale: 0.6 },
      { kind: 'torch', x: 2.95, z: -2.1, scale: 0.9, color: '#ffb347' },
      { kind: 'pebbles', x: 2.95, z: 0.4, scale: 0.9, color: '#c8a264' },
      { kind: 'palm', x: 2.95, z: 2.8, scale: 0.56 },
      { kind: 'obelisk', x: -2.5, z: -8.8, scale: 0.9 },
      { kind: 'flowers', x: 0.1, z: -9.0, scale: 1.0, color: '#f0b240' },
      { kind: 'obelisk', x: 2.5, z: -8.8, scale: 0.9 },
      { kind: 'palm', x: -3.95, z: -9.15, scale: 0.7 },
      { kind: 'banner', x: 3.95, z: -9.15, scale: 0.8, color: '#f0b240' },
    ],
    look: look(
      { kind: 'sunAltar', color: '#d9b878', roughness: 0.85, metalness: 0 },
      { kind: 'sunWell', depths: '#3a2a10', surface: '#d4a85a', surfaceOpacity: 0.9, surfaceRoughness: 0.6,
        edge: '#fff0b0', border: { kind: 'stone', color: '#c8a264' } },
      'sun well', 'sun altar', 'Splash! A dice fell down the sun well!',
    ),
    // Golden hour: a low warm sun off to one side, cool skylight filling.
    lighting: {
      hemisphere: { sky: '#ffd9a0', ground: '#7a5a3a', intensity: 0.95 },
      key: { position: [6, 8, 5], intensity: 2.3, color: '#ffd27a' },
      fill: { position: [-6, 8, -4], intensity: 0.6, color: '#9fb8e0' },
    },
  },

  moongarden: {
    /*
      Moon Garden, season 2 of the pass: a garden at night under a big
      moon. Raked gravel with stepping stones and fallen petals for the
      board, a low wall of dark stone with paper lanterns on posts along
      it and a stone lantern at each far corner, a torii gate over the
      jail, a still pond holding the moon, moonflowers glowing in the
      moss outside, fireflies, and moths drifting round the lanterns
      (gardenLife.tsx). Lit, not dark: moonlight is blue, not black.
    */
    structure: 'lanternWall',
    meadow: '#36465e', hill: '#2c3a50', mountain: '#56688a', cloud: null,
    floor: { a: '#8a93a8', b: '#6c758c' },
    wall: { color: '#555e72', cap: '#9aa3b8' },
    tower: { body: '#4a4f5e', roof: '#ffd9a0' },
    jail: { platform: '#5a6274', bars: '#2e2a3a' },
    retreat: { padA: '#c9d0de', padB: '#aab2c4', post: '#4a3f3a', canopy: '#ffe2a8', pool: '#3f6f9a' },
    sky: { sun: null, stars: true, body: { kind: 'moon', color: '#f4f0e0' } },
    props: [
      { kind: 'stoneLantern', x: -3.05, z: -4.6, scale: 0.9 },
      { kind: 'bush', x: -3.05, z: -2.1, scale: 0.8, color: '#2e4a3a' },
      { kind: 'flowers', x: -3.05, z: 0.4, scale: 1.0, color: '#f4f4ff' },
      { kind: 'pine', x: -3.05, z: 2.8, scale: 0.55, color: '#2f5a3e' },
      { kind: 'pine', x: 3.05, z: -4.6, scale: 0.52, color: '#2f5a3e' },
      { kind: 'flowers', x: 3.05, z: -2.1, scale: 1.0, color: '#f4f4ff' },
      { kind: 'stoneLantern', x: 3.05, z: 0.4, scale: 0.9 },
      { kind: 'rock', x: 3.05, z: 2.8, scale: 0.6, color: '#6c758c' },
      { kind: 'pine', x: -2.5, z: -8.8, scale: 0.5, color: '#2f5a3e' },
      { kind: 'stoneLantern', x: 0.1, z: -9.0, scale: 0.95 },
      { kind: 'pine', x: 2.5, z: -8.8, scale: 0.46, color: '#2f5a3e' },
      { kind: 'rock', x: -3.95, z: -9.15, scale: 0.7, color: '#56688a' },
      { kind: 'bush', x: 3.95, z: -9.15, scale: 0.8, color: '#2e4a3a' },
    ],
    look: look(
      { kind: 'moonLantern', color: '#4f6a4a', roughness: 0.95, metalness: 0 },
      { kind: 'moonPond', water: true, depths: '#0c1428', surface: '#3f6f9a', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#dfe8ff', border: { kind: 'stone', color: '#6c758c' } },
      'moon pond', 'stone lantern', 'Splash! A dice fell in the moon pond!',
    ),
    lighting: night('#4a5a90', '#1e2240', '#dfe8ff'),
  },

  gingerbread: {
    /*
      Gingerbread Village, Season 1 of the pass, Sugar & Snow (December
      2026; built 8 Nov; docs/seasons-3-to-8.md). Winter treats by day: a
      big biscuit tray with white icing piped round its edge, walls of
      gingerbread slabs under an icing cap studded with gumdrops,
      gingerbread cottages with icing-snow roofs at the corners, a cocoa
      pond and a sugar drift, snow all round, and a little train of
      sweets running round the village while chimneys smoke and snow
      falls (gingerbreadLife.tsx).

      The strips beside the walls hold the cottages and the lamp posts
      at x ±3.05, inside the train's track at ±3.72.
    */
    structure: 'icedBiscuit',
    meadow: '#eef3f8', hill: '#d6e2ee', mountain: '#c4d2e0', cloud: '#ffffff',
    floor: { a: '#c98a4b', b: '#b87a3e' },
    wall: { color: '#9a5a2a', cap: '#fff8f0' },
    tower: { body: '#9a5a2a', roof: '#fff8f0' },
    jail: { platform: '#c98a4b', bars: '#f4e6d0' },
    retreat: { padA: '#fff4ea', padB: '#f6e1cc', post: '#8a5a34', canopy: '#fff8f0', pool: '#6b3a22' },
    sky: { sun: { color: '#fff8f0', size: 1.4 }, stars: false, body: null },
    props: [
      { kind: 'cottage', x: -3.05, z: -4.6, scale: 0.7, color: '#f2a4c6' },
      { kind: 'lollipop', x: -3.05, z: -2.1, scale: 0.55, color: '#a6e3cc' },
      { kind: 'pine', x: -3.05, z: 0.4, scale: 0.55 },
      { kind: 'cottage', x: -3.05, z: 2.8, scale: 0.62, color: '#a6e3cc' },
      { kind: 'pine', x: 3.05, z: -4.6, scale: 0.52 },
      { kind: 'cottage', x: 3.05, z: -2.1, scale: 0.68, color: '#f5df96' },
      { kind: 'lollipop', x: 3.05, z: 0.4, scale: 0.55, color: '#f2a4c6' },
      { kind: 'snowman', x: 3.05, z: 2.8, scale: 0.5 },
      { kind: 'gumdrop', x: -2.5, z: -8.8, scale: 1.0, color: '#f2a4c6' },
      { kind: 'cottage', x: 0.1, z: -9.0, scale: 0.75, color: '#a6e3cc' },
      { kind: 'gumdrop', x: 2.5, z: -8.8, scale: 1.0, color: '#a6e3cc' },
      { kind: 'pine', x: -3.95, z: -9.15, scale: 0.6 },
      { kind: 'gumdrop', x: 3.95, z: -9.15, scale: 1.1, color: '#f5df96' },
    ],
    look: look(
      { kind: 'sugarDrift', color: '#fbf8f2', roughness: 0.9, metalness: 0 },
      { kind: 'cocoaPond', depths: '#3a1d12', surface: '#6b3a22', surfaceOpacity: 0.85, surfaceRoughness: 0.25,
        edge: '#f4e6d0', border: { kind: 'stone', color: '#c98a4b' } },
      'cocoa pond', 'sugar drift', 'Splash! A dice fell in the cocoa pond!',
    ),
    // A soft white winter morning: cool skylight, a warm bounce off the biscuit.
    lighting: {
      hemisphere: { sky: '#dfeeff', ground: '#8a6a4a', intensity: 1.0 },
      key: { position: [4, 12, 6], intensity: 2.3, color: '#fff6e8' },
      fill: { position: [-6, 8, -4], intensity: 0.75, color: '#bcd4f0' },
    },
  },

  twinklemarket: {
    /*
      Twinkle Market, Season 1 of the pass: a town square on a clear
      winter night. Frosted cobbles for the board, low snowy stone walls
      strung with warm bulbs, a market stall with a striped awning at
      each corner, a stall for the jail, a bandstand for the retreat, a
      tall decorated tree at the far end, parcels and lanterns; skaters
      on a pond beyond the far wall, shoppers in bobble hats strolling
      the strips, the lights chasing in slow waves and snow drifting down
      (marketLife.tsx). Lit, not dark: the tray stays bright enough that
      the face colours read true, as Moon Garden does.
    */
    structure: 'stringLights',
    meadow: '#aeb8cc', hill: '#95a0b8', mountain: '#6e7a96', cloud: null,
    floor: { a: '#a66e54', b: '#8a4e3e' },
    wall: { color: '#3f4656', cap: '#9aa3b8' },
    tower: { body: '#7a5a3c', roof: '#d9c9a8' },
    jail: { platform: '#5a6274', bars: '#6b4a30' },
    retreat: { padA: '#d9dee8', padB: '#bfc7d6', post: '#4a3a2e', canopy: '#ffe2a8', pool: '#6a8fb8' },
    sky: { sun: null, stars: true, body: null },
    props: [
      // The two props nearest the camera are the thin lantern posts: the
      // shoppers step round every prop (marketPath.ts), and a stall at
      // the near end would push them out of an iPhone's frame.
      { kind: 'stall', x: -3.05, z: -4.6, scale: 0.7, color: '#b84a5c' },
      { kind: 'stall', x: -3.05, z: -2.1, scale: 0.75, color: '#3a8a8f' },
      { kind: 'parcels', x: -3.05, z: 0.4, scale: 0.9 },
      { kind: 'lantern', x: -3.05, z: 2.8, scale: 0.9, color: '#ffe2a8' },
      { kind: 'stall', x: 3.05, z: -4.6, scale: 0.72, color: '#b84a5c' },
      { kind: 'parcels', x: 3.05, z: -2.1, scale: 0.9 },
      { kind: 'stall', x: 3.05, z: 0.4, scale: 0.75, color: '#3a8a8f' },
      { kind: 'lantern', x: 3.05, z: 2.8, scale: 0.9, color: '#ffe2a8' },
      { kind: 'pine', x: -2.5, z: -8.8, scale: 0.5 },
      { kind: 'yuleTree', x: 0.1, z: -9.0, scale: 1.0 },
      { kind: 'pine', x: 2.5, z: -8.8, scale: 0.46 },
      { kind: 'parcels', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'lantern', x: 3.95, z: -9.15, scale: 0.9, color: '#ffe2a8' },
    ],
    look: look(
      { kind: 'parcelPile', color: '#e8edf5', roughness: 0.9, metalness: 0 },
      { kind: 'skatingPond', water: true, depths: '#1a2c4a', surface: '#5a86b8', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#e8f2ff', border: { kind: 'stone', color: '#dfe6f0' } },
      'skating pond', 'parcel pile', 'Whoosh! A dice slid into the skating pond!',
    ),
    lighting: night('#4a5a90', '#202640', '#ffe6c0'),
  },

  butterflyhouse: {
    /*
      Butterfly House, Season 5 of the pass, Wind & Wings (April 2027;
      built 11 Dec 2026; docs/seasons-3-to-8.md). A Victorian glasshouse:
      terracotta quarry tiles for the board, walls of white-painted iron
      glazing bars and glass with a little glazed roof along their tops,
      a potted palm on each far corner, a white wire flower stand shaped
      like a bird cage for the jail, a lily pool and a flower bed, and
      butterflies everywhere while a gardener waters the beds
      (butterflyLife.tsx).

      The strips beside the walls hold the long border beds at x ±3.0,
      built up against the wall; the gardener's path runs outside them
      at ±3.36 and has to stay inside an iPhone's frame, so nothing in
      a strip may stand further out than a bed does.
    */
    structure: 'ironGlass',
    // No mountain: the ground painter's accent (the daisies) is then the
    // wall's white, and the shop picture draws no peaks behind a glasshouse.
    meadow: '#86b86c', hill: '#6fa45c', mountain: null, cloud: null,
    floor: { a: '#ad7568', b: '#985e52' },
    wall: { color: '#cfe6dc', cap: '#f4f6f2' },
    tower: { body: '#b8623c', roof: '#4f9a4a' },
    jail: { platform: '#5c7468', bars: '#f4f6f2' },
    retreat: { padA: '#f1ede2', padB: '#e2dccb', post: '#eef0ea', canopy: '#e88aa8', pool: '#6fb7c4' },
    sky: { sun: { color: '#fffbe8', size: 1.6 }, stars: false, body: null },
    props: [
      // Set out by eye, not on a grid: no two beds the same length, and
      // nothing on one side of the board level with its like on the other.
      // The first thing down each long wall starts clear of the pier the
      // palm stands on, which comes 0.3 out of the wall as far as z -4.76.
      { kind: 'borderBed', x: -3.0, z: -3.9, scale: 1.05, color: '#e88aa8' },
      { kind: 'hangingBasket', x: -3.04, z: -2.4, scale: 0.95, color: '#b9a0e0' },
      { kind: 'borderBed', x: -3.02, z: 0.1, scale: 0.9, color: '#f3d98a' },
      { kind: 'orchid', x: -3.03, z: 2.95, scale: 0.85 },
      { kind: 'orchid', x: 3.0, z: -4.2, scale: 0.94 },
      { kind: 'borderBed', x: 3.0, z: -2.65, scale: 0.95, color: '#f29a7a' },
      { kind: 'wateringCan', x: 3.02, z: 0.75, scale: 0.9 },
      { kind: 'borderBed', x: 3.0, z: 2.5, scale: 1.05, color: '#b9a0e0' },
      { kind: 'orchid', x: -2.3, z: -8.75, scale: 1.2 },
      { kind: 'hangingBasket', x: 0.45, z: -9.0, scale: 1.1, color: '#e88aa8' },
      { kind: 'orchid', x: 2.75, z: -8.9, scale: 1.05, color: '#f6ecc0' },
      { kind: 'hangingBasket', x: -3.95, z: -9.15, scale: 1.0, color: '#f29a7a' },
      { kind: 'borderBed', x: 3.95, z: -9.15, scale: 1.0, color: '#e88aa8' },
    ],
    look: look(
      { kind: 'flowerBed', color: '#6b4a34', roughness: 0.95, metalness: 0 },
      { kind: 'lilyPool', water: true, depths: '#1f4a4a', surface: '#5fb0a8', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#eaf6ee', border: { kind: 'stone', color: '#e9e4d6' } },
      'lily pool', 'flower bed', 'Splash! A dice fell in the lily pool!',
    ),
    // Soft, bright, diffused glasshouse light: a strong pale sky, a gentle key.
    lighting: {
      hemisphere: { sky: '#f4fff6', ground: '#b8a888', intensity: 1.15 },
      key: { position: [4, 12, 6], intensity: 1.9, color: '#fff8e6' },
      fill: { position: [-6, 8, -4], intensity: 0.9, color: '#dff0e6' },
    },
  },

  lighthouse: {
    /*
      Lighthouse Point, Season 3 of the pass, Rumble & Rain (built
      11 Dec 2026; docs/seasons-3-to-8.md). A pier deck on a rocky point
      with a rough sea on three sides: weathered planks for the board,
      whitewashed stone walls under a navy coping with a rope lying
      along it, the tall lighthouse on the far left corner and a small
      harbour light on the far right, a lobster-pot cage on a rock for
      the jail, a rock pool and a rope pile, and a sea that rolls in and
      breaks on the rocks while gulls hang in the wind, the beam sweeps
      round and lightning flickers far out (lighthouseLife.tsx).

      The strips beside the walls hold pots, rope, grass and rocks at
      x ±3.0 to ±3.1; the sea starts just outside them. What stands at
      z -8.7 and beyond stands in the sea.
    */
    structure: 'whitewash',
    meadow: '#84a45c', hill: '#6c8c4c', mountain: null, cloud: '#c9d2dc',
    floor: { a: '#b08a60', b: '#93704c' },
    wall: { color: '#d8dcdc', cap: '#2c3e5c' },
    tower: { body: '#9a4a3a', roof: '#f1f2ee' },
    jail: { platform: '#70767a', bars: '#8a6a48' },
    retreat: { padA: '#dcd8ca', padB: '#c6c2b2', post: '#6b5a48', canopy: '#2c3e5c', pool: '#4f8794' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'seaGrass', x: -3.08, z: -3.6, scale: 0.9 },
      { kind: 'creels', x: -3.1, z: -1.8, scale: 0.8 },
      { kind: 'ropeCoil', x: -3.06, z: 0.9, scale: 0.85 },
      { kind: 'seaGrass', x: -3.1, z: 3.1, scale: 0.75 },
      { kind: 'seaRock', x: 3.04, z: -3.9, scale: 0.8 },
      { kind: 'seaGrass', x: 3.1, z: -2.3, scale: 0.85 },
      { kind: 'ropeCoil', x: 3.02, z: -0.2, scale: 0.8 },
      { kind: 'creels', x: 3.1, z: 2.3, scale: 0.85 },
      { kind: 'seaRock', x: 3.0, z: 3.9, scale: 0.65 },
      { kind: 'seaRock', x: -2.1, z: -8.8, scale: 1.0 },
      { kind: 'buoy', x: 0.55, z: -8.9, scale: 0.95 },
      { kind: 'seaRock', x: 2.7, z: -8.75, scale: 0.85 },
      { kind: 'buoy', x: -3.95, z: -9.2, scale: 0.9, color: '#3f6a5c' },
      { kind: 'seaRock', x: 3.95, z: -9.15, scale: 1.1 },
    ],
    look: look(
      { kind: 'ropePile', color: '#dcc792', roughness: 0.95, metalness: 0 },
      { kind: 'rockPool', water: true, depths: '#10262e', surface: '#3f7582', surfaceOpacity: 0.9, surfaceRoughness: 0.1,
        edge: '#eef6f4', border: { kind: 'stone', color: '#5f666c' } },
      'rock pool', 'rope pile', 'Splash! A dice washed into the rock pool!',
    ),
    // A cool grey light from high overhead: a storm sky, but a bright one.
    lighting: {
      hemisphere: { sky: '#e6eef6', ground: '#8a9096', intensity: 1.05 },
      key: { position: [3, 13, 5], intensity: 2.2, color: '#f2f5fa' },
      fill: { position: [-6, 8, -4], intensity: 0.75, color: '#cfdcea' },
    },
  },

  rainforest: {
    /*
      Rainforest Falls, Season 3 of the pass, Rumble & Rain (built
      11 Dec 2026; docs/seasons-3-to-8.md). A paved clearing at the foot
      of a waterfall, in the rain: mossy flagstones for the board, walls
      of big fallen logs with moss along their tops, a tree stump under
      giant leaves on each far corner, a bower of living vines for the
      jail, a plunge pool with a little fall of its own and a mossy log.
      The waterfall comes down in two leaps beyond the far left corner
      into a basin beside the jail, and the water runs on as a lily pond
      behind the jail and away to the right. It rains, eases off and
      rains again; a toucan hops along a bough over the right strip, tree
      frogs hop between the lily pads, butterflies sit the rain out under
      the big leaves and fly when it eases, and mist lies on the water
      (rainforestLife.tsx).

      Nothing walks round this board, so the strips are not a lane; but
      what stands in them still stands against the wall, at x ±3.0 to
      ±3.1, so that the rain has somewhere to land and the board is not
      crowded. The ground is a deeper green than the paving, so the tray
      reads as the lightest thing in the clearing.
    */
    structure: 'mossLogs',
    meadow: '#508c58', hill: '#417849', mountain: '#6f9a80', cloud: '#dfeee4',
    floor: { a: '#7a8a5a', b: '#6b7a4e' },
    wall: { color: '#7a5e40', cap: '#86a94f' },
    tower: { body: '#8a6c4a', roof: '#3f8f46' },
    jail: { platform: '#7d8468', bars: '#5f6f3a' },
    retreat: { padA: '#dfe6cf', padB: '#cbd6b6', post: '#6b5238', canopy: '#c9b46a', pool: '#4fa6a0' },
    sky: { sun: { color: '#fff6d0', size: 1.2 }, stars: false, body: null },
    props: [
      // Set out by eye. The waterfall stands beyond the far left corner
      // (rainforestPlace.ts has it, and the pond it feeds); nothing on one
      // side of the board is level with its like on the other.
      { kind: 'bigLeaf', x: -3.06, z: -3.3, scale: 1.0 },
      { kind: 'mushroomLog', x: -3.1, z: -0.75, scale: 0.95 },
      { kind: 'giantFern', x: -3.04, z: 1.45, scale: 0.95 },
      { kind: 'vinePost', x: -3.08, z: 3.45, scale: 0.85 },
      { kind: 'giantFern', x: 3.03, z: -3.2, scale: 0.8 },
      { kind: 'bigLeaf', x: 3.06, z: 0.45, scale: 0.95 },
      { kind: 'mushroomLog', x: 3.1, z: 2.15, scale: 0.9 },
      { kind: 'vinePost', x: 3.08, z: 3.95, scale: 0.8 },
      { kind: 'falls', x: -3.1, z: -7.5, scale: 0.92 },
      { kind: 'giantFern', x: -0.9, z: -9.0, scale: 1.1 },
      { kind: 'bigLeaf', x: 1.15, z: -8.95, scale: 1.1 },
      { kind: 'giantFern', x: 2.7, z: -8.85, scale: 0.9 },
      { kind: 'bigLeaf', x: 3.95, z: -9.15, scale: 1.0 },
    ],
    look: look(
      { kind: 'mossyLog', color: '#6f9a48', roughness: 0.95, metalness: 0 },
      { kind: 'plungePool', water: true, depths: '#163f3c', surface: '#4fa6a0', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#f2fbf6', border: { kind: 'stone', color: '#6f756a' } },
      'plunge pool', 'mossy log', 'Splash! A dice went over the waterfall!',
    ),
    // Soft daylight that has come down through leaves: a pale green sky, a warm sun.
    lighting: {
      hemisphere: { sky: '#e9f7e4', ground: '#6f8060', intensity: 1.05 },
      key: { position: [4, 12, 6], intensity: 2.1, color: '#fff3d4' },
      fill: { position: [-6, 8, -4], intensity: 0.8, color: '#cfe8d6' },
    },
  },

  pandagrove: {
    /*
      Panda Grove, Season 6 of the pass, Bamboo & Blossom (May 2027;
      built 11 Dec 2026; docs/seasons-3-to-8.md). A clearing in a bamboo
      forest on a misty morning: a dry garden of raked warm-grey gravel
      round an island of moss and two stepping stones (repainted
      13 Dec 2026: the first floor was pale sand close to the ivory of
      the dice, and the ground outside a pale green), a fence of green
      bamboo tied with dark rope, a thatched watchtower on each far
      corner, a bamboo cage for the jail,
      a stream and a pile of swept leaves, and two pandas sitting in the
      strips munching bamboo while a cub tumbles from one to the other
      (pandaLife.tsx).

      The strips beside the walls hold the bamboo, the stones and the
      lanterns at x ±3.0 to ±3.1; the pandas sit outside them and the
      cub's path runs round the far end, over the little bridge.
    */
    structure: 'bambooFence',
    meadow: '#5a8750', hill: '#447249', mountain: '#9fc4ac', cloud: '#eef6f0',
    floor: { a: '#82786a', b: '#62594e' },
    wall: { color: '#6f8448', cap: '#c9b877' },
    tower: { body: '#a8b86a', roof: '#c9a85a' },
    jail: { platform: '#76825a', bars: '#9ab060' },
    retreat: { padA: '#ece6d2', padB: '#dcd4bc', post: '#7d6a4a', canopy: '#5f7f6a', pool: '#6fb3a8' },
    sky: { sun: { color: '#fff8e0', size: 1.2 }, stars: false, body: null },
    props: [
      // Set out by eye: nothing on one side of the board is level with
      // its like on the other. The pandas sit at z -0.85 on the left and
      // -3.0 on the right, the rake leans on the right-hand wall at z 3.5,
      // and the cub's path runs outside all of it (pandaPlace.ts, which
      // also says where the bridge is: tests/pandagrove.test.ts holds
      // the two to each other).
      { kind: 'bambooClump', x: -3.05, z: -4.0, scale: 1.0 },
      { kind: 'riverStones', x: -3.06, z: -2.65, scale: 0.8 },
      { kind: 'stoneLantern', x: -3.04, z: 1.15, scale: 0.85, color: '#a9ab96' },
      { kind: 'bambooClump', x: -3.06, z: 3.25, scale: 0.85 },
      { kind: 'stoneLantern', x: 3.05, z: -4.0, scale: 0.8, color: '#9fa38e' },
      { kind: 'bambooClump', x: 3.04, z: -1.3, scale: 0.95 },
      { kind: 'riverStones', x: 3.07, z: 0.4, scale: 0.95 },
      { kind: 'bambooClump', x: 3.05, z: 1.9, scale: 0.8 },
      { kind: 'footbridge', x: 3.1, z: -7.5, scale: 1.0 },
      { kind: 'bambooClump', x: -2.5, z: -9.15, scale: 1.1 },
      { kind: 'bambooClump', x: 0.4, z: -9.25, scale: 0.95 },
      { kind: 'riverStones', x: 2.6, z: -9.05, scale: 1.0 },
      { kind: 'bambooClump', x: -3.95, z: -9.1, scale: 1.05 },
      { kind: 'bambooClump', x: -4.12, z: -6.85, scale: 0.9 },
    ],
    look: look(
      { kind: 'bambooLeaves', color: '#a9b06a', roughness: 0.9, metalness: 0 },
      { kind: 'brook', water: true, depths: '#1f4a44', surface: '#62b3a6', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#f0faf4', border: { kind: 'stone', color: '#8f948c' } },
      'stream', 'leaf pile', 'Splash! A dice fell in the stream!',
    ),
    // Soft misty morning light: a pale green-white sky all round, a gentle warm sun.
    lighting: {
      hemisphere: { sky: '#f0faf2', ground: '#9aa88a', intensity: 1.1 },
      key: { position: [4, 12, 6], intensity: 1.95, color: '#fff6e0' },
      fill: { position: [-6, 8, -4], intensity: 0.9, color: '#d8eee0' },
    },
  },

  lotuspond: {
    /*
      Lotus Pond, Season 6 of the pass, Bamboo & Blossom (May 2027;
      built 11 Dec 2026; docs/seasons-3-to-8.md). A wooden deck out over
      a pond at dusk: wide boards for the board, a low red-lacquer rail
      round it on round gold-capped posts, a small pagoda on each far
      corner, a lantern cage for the jail, a koi pond and a heap of
      stepping stones for the hazards. Everything outside the rail is
      water: lotus leaves and blossoms floating on it, paper lanterns on
      mooring posts, stone lanterns on little rocks, a willow dipping its
      branches in at the far left. Koi swim slow loops under the
      water beside the deck, frogs sit on the lily pads and hop, the
      lanterns swell with light as it gets dark and dragonflies dart
      (lotusLife.tsx). The retreat is a landing at the near end, under
      two moon gates with a bench each.

      Everything that stands in the strips stands against the rail, at
      x ±3.0 to ±3.1; the koi use the water between and beyond.
    */
    structure: 'lacquerRail',
    meadow: '#3d7c7a', hill: '#58968e', mountain: null, cloud: '#f6d9c8',
    floor: { a: '#b89a78', b: '#a88a6a' },
    // The cap is what the shared near corner posts and the rim of the retreat's pool are painted: lacquer, like the rail (tan, they sat oddly on a wooden jetty).
    wall: { color: '#7a2a2a', cap: '#8f3330' },
    tower: { body: '#8a2f2c', roof: '#4f6676' },
    jail: { platform: '#6a4a3a', bars: '#8f3330' },
    retreat: { padA: '#dccaa4', padB: '#cbb48c', post: '#5a3a2c', canopy: '#f2b45a', pool: '#5a9a92' },
    sky: { sun: { color: '#ffc89a', size: 1.3 }, stars: false, body: null },
    props: [
      // Set out by eye: no two sides alike, and nothing on one side is
      // level with its like on the other.
      { kind: 'lotusBloom', x: -3.08, z: -3.9, scale: 1.0 },
      { kind: 'paperLantern', x: -3.04, z: -1.85, scale: 0.9 },
      { kind: 'lotusBloom', x: -3.1, z: 0.7, scale: 0.9 },
      { kind: 'rockLantern', x: -3.05, z: 2.95, scale: 0.85 },
      { kind: 'paperLantern', x: 3.06, z: -4.3, scale: 0.95 },
      { kind: 'lotusBloom', x: 3.1, z: -2.1, scale: 1.0 },
      { kind: 'rockLantern', x: 3.04, z: 0.1, scale: 0.8 },
      { kind: 'lotusBloom', x: 3.08, z: 2.5, scale: 0.9 },
      { kind: 'lotusBloom', x: -0.9, z: -8.95, scale: 1.1 },
      { kind: 'paperLantern', x: 0.75, z: -8.9, scale: 0.95 },
      { kind: 'lotusBloom', x: 2.3, z: -9.0, scale: 1.0 },
      { kind: 'willowTree', x: -3.05, z: -8.8, scale: 0.95 },
      { kind: 'rockLantern', x: 3.55, z: -8.75, scale: 0.9 },
    ],
    look: look(
      { kind: 'steppingStones', color: '#bdbfb0', roughness: 0.95, metalness: 0 },
      { kind: 'koiPond', water: true, depths: '#123a3f', surface: '#4a9a96', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#f0f8f2', border: { kind: 'stone', color: '#9a9a8c' } },
      'koi pond', 'stepping stones', 'Splash! A dice fell in with the koi!',
    ),
    // A warm dusk key light on a peach sky, a cool violet fill from the other side.
    lighting: {
      hemisphere: { sky: '#ffe6d6', ground: '#6f8a86', intensity: 1.05 },
      key: { position: [4, 12, 6], intensity: 2.2, color: '#ffdcb4' },
      fill: { position: [-6, 8, -4], intensity: 0.8, color: '#cbc0ea' },
    },
  },

  joust: {
    /*
      The Jousting Field, Season 4 of the pass, Shield & Scale (March
      2027; built 11 Dec 2026; docs/seasons-3-to-8.md). A tournament
      ground on a bright spring day: mown turf with a chalk tilting line
      down the middle, a post-and-rail fence round it painted cream and
      navy a panel at a time, a striped tent with a pennant on each far
      corner, a set of wooden stocks hung with bunting for the jail, a
      horse trough and a heap of hay for the hazards. A small castle
      stands on its hill beyond the left strip and a herald waits with
      his trumpet beyond the right; two knights on hobby horses trot up
      and down the strips, wave their lances at each end, and the
      pennants stir (joustLife.tsx). The retreat is the royal viewing
      stand, a little crowd under a striped awning.

      What stands in the strips stands against the fence, at x 3.0 to
      3.1 and no wider than 0.62, so the knights have the lane outside
      it (the two wider things, a tent and the rack of lances, stand
      nearer the player than the knights ride). The turf is green and
      nothing else on purpose: the dice and the six face colours have to
      read on it, and the busy things (stripes, tents, shields) are all
      round the edge.
    */
    structure: 'listsFence',
    meadow: '#62a04e', hill: '#508c40', mountain: '#8fbf6a', cloud: '#ffffff',
    floor: { a: '#8fbf6a', b: '#7fae5c' },
    wall: { color: '#2f3d6b', cap: '#efe8d2' },
    tower: { body: '#efe6cf', roof: '#26345f' },
    jail: { platform: '#7a5a3a', bars: '#5b432e' },
    retreat: { padA: '#f1ead4', padB: '#d3dcec', post: '#5b432e', canopy: '#26345f', pool: '#6ba7d2' },
    sky: { sun: { color: '#fff6d8', size: 1.4 }, stars: false, body: null },
    props: [
      // Set out by eye: nothing on one side is level with its like on the other.
      { kind: 'tourneyBanner', x: -3.05, z: -4.25, scale: 0.85, color: '#26345f' },
      { kind: 'baleStack', x: -3.06, z: -2.05, scale: 0.95 },
      { kind: 'lanceRack', x: -3.04, z: 1.75, scale: 1.0 },
      { kind: 'pavilion', x: -3.04, z: 3.6, scale: 0.8, color: '#26345f' },
      { kind: 'baleStack', x: 3.05, z: -3.85, scale: 1.0 },
      { kind: 'baleStack', x: 3.05, z: -1.15, scale: 0.85 },
      { kind: 'pavilion', x: 3.04, z: 1.55, scale: 0.85, color: '#efe6cf' },
      { kind: 'tourneyBanner', x: 3.06, z: 3.35, scale: 0.85, color: '#efe6cf' },
      { kind: 'hillCastle', x: -3.1, z: -7.6, scale: 1.25 },
      { kind: 'tourneyBanner', x: -1.15, z: -8.95, scale: 0.8, color: '#efe6cf' },
      { kind: 'baleStack', x: 1.1, z: -9.0, scale: 0.9 },
      { kind: 'pavilion', x: -3.95, z: -9.15, scale: 0.8, color: '#26345f' },
      { kind: 'tourneyBanner', x: 3.95, z: -9.15, scale: 0.85, color: '#26345f' },
    ],
    look: look(
      { kind: 'hayPile', color: '#d6b45e', roughness: 1, metalness: 0 },
      { kind: 'horseTrough', water: true, depths: '#1d4560', surface: '#5aa0c8', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#e8f4ff', border: { kind: 'hull', color: '#8a6440' } },
      'horse trough', 'hay pile', 'Splash! A dice fell in the horse trough!',
    ),
    // Clear, bright midday sun: the shared daylight rig.
    lighting: DAY,
  },
  dragonpeak: {
    /*
      Dragon's Peak, Season 4 of the pass, Shield & Scale (March
      2027; built 13 Dec 2026; docs/seasons-3-to-8.md), the season's big
      prize. A ledge high on a mountain at sunset: a floor of dark cleft
      slate, a wall of rough rock piled round it with gold coins wedged
      in the cracks, a stone spire on each far corner, a cage of quartz
      for the jail, a hole full of coins and a heap of gold for the
      hazards. A big friendly green dragon lies curled round the far end
      of the board, asleep with its chin on its hoard: its head down the
      left strip, its back behind the jail, its tail down the right
      strip. The tail swishes, the back rises and falls, smoke rings
      puff from its nose, one eye opens now and then, and small birds
      circle (dragonLife.tsx). The retreat is a cave mouth with a
      lantern.

      The dragon has the far half of both strips (dragonPlace.ts), so
      the props stand against the wall in the near half and in the far
      corners. The slate is dark on purpose, as the plan has it, and lit
      warm: ivory dice and the six face colours read on it better than
      on any pale floor.
    */
    structure: 'hoardRock',
    meadow: '#9b939f', hill: '#857d8d', mountain: '#d8b890', cloud: '#ffd9c0',
    floor: { a: '#5a5560', b: '#4e4954' },
    wall: { color: '#6a5e6c', cap: '#a3939c' },
    tower: { body: '#8d7f8a', roof: '#e2b23c' },
    jail: { platform: '#6e6272', bars: '#cfe9f2' },
    retreat: { padA: '#b9a9ae', padB: '#a2929c', post: '#6b5648', canopy: '#7d7080', pool: '#b7a7a6' },
    sky: { sun: { color: '#ffd08a', size: 1.7 }, stars: false, body: null },
    props: [
      // Set out by eye. The far half of each strip is the dragon's.
      { kind: 'peakCrystal', x: -3.2, z: 0.55, scale: 1.25 },
      { kind: 'coinHeap', x: -3.3, z: 2.1, scale: 1.2 },
      { kind: 'peakRock', x: -3.2, z: 3.65, scale: 1.15 },
      { kind: 'coinHeap', x: 3.3, z: -0.45, scale: 1.2 },
      { kind: 'hoardChest', x: 3.24, z: 1.35, scale: 1.35 },
      { kind: 'peakCrystal', x: 3.2, z: 3.2, scale: 1.15 },
      { kind: 'peakCrystal', x: -3.95, z: -9.15, scale: 1.1 },
      { kind: 'peakRock', x: 3.95, z: -9.15, scale: 1.1 },
    ],
    look: look(
      { kind: 'goldHeap', color: '#e2b23c', roughness: 0.4, metalness: 0.5 },
      { kind: 'treasureHole', depths: '#2c2630', surface: '#e2b23c', surfaceOpacity: 1, surfaceRoughness: 0.4,
        edge: '#fff0b0', border: { kind: 'stone', color: '#7d7080' } },
      'treasure hole', 'gold heap', "Clink! A dice fell in the dragon's treasure!",
    ),
    // Sunset on a mountain: a low warm sun off to one side, cool purple in the shade.
    lighting: {
      hemisphere: { sky: '#ffe9d8', ground: '#7c6f92', intensity: 1.05 },
      key: { position: [6, 9, 5], intensity: 2.3, color: '#ffdaa8' },
      fill: { position: [-6, 8, -4], intensity: 0.8, color: '#b4a6ee' },
    },
  },

  kitehill: {
    /*
      Kite Hill, Season 5 of the pass, Wind & Wings (April 2027; built
      13 Dec 2026; docs/seasons-3-to-8.md). The top of a grassy hill on
      a breezy spring day: short grass with daisies for the board, the
      wind combed through it, a dry-stone wall round it, a little
      windmill on each far corner with its sails turning, a picnic
      hamper for the jail with its lid propped up as the bars, a rabbit
      hole and a molehill. Six children stand in the strips flying six
      kites, no two the same shape, over the walls; a big windmill turns
      beside the jail and an oak stands on the other side; dandelion
      seeds drift across, the long grass ripples and cloud shadows slide
      over the hill (kiteLife.tsx).

      The children stand in the strips between the things that are
      against the walls, and the kites fly over the walls, never over
      the tray (kitehillPlace.ts; tests/kitehill.test.ts holds both). The ground is a deeper green than the board, so the
      board is the sunlit crown of the hill.
    */
    structure: 'dryStone',
    // No peaks: this IS the top of the hill. (So the ground painter's third colour is the wall's pale cope stone.)
    meadow: '#4f9442', hill: '#43823a', mountain: null, cloud: '#ffffff',
    floor: { a: '#a8d07a', b: '#98c06c' },
    wall: { color: '#8f8a7e', cap: '#c4bdaa' },
    tower: { body: '#f1ece0', roof: '#a8604a' },
    jail: { platform: '#c9a468', bars: '#8a6238' },
    retreat: { padA: '#f6f1e2', padB: '#e6dfc8', post: '#7a5a3c', canopy: '#5f9a4a', pool: '#6fb7d6' },
    sky: { sun: { color: '#fff6d0', size: 1.2 }, stars: false, body: null },
    props: [
      // Tall things (the wind socks) stand at the near end, where no kite
      // flies; the dandelions stand between the children, under the kites; a rug lies at the feet of the
      // nearest child on each side, short of where that child's kite is seen (a kite over a rug was a muddle). kitehillPlace.ts has
      // where the children stand and the kites fly.
      { kind: 'dandelions', x: -3.06, z: -3.4, scale: 0.9 },
      { kind: 'dandelions', x: -3.05, z: -0.9, scale: 0.75 },
      { kind: 'picnicRug', x: -3.1, z: 2.45, scale: 0.7 },
      { kind: 'windSock', x: -3.05, z: 4.75, scale: 0.8 },
      { kind: 'dandelions', x: 3.06, z: -3.5, scale: 0.9 },
      { kind: 'dandelions', x: 3.06, z: -0.9, scale: 0.8 },
      { kind: 'picnicRug', x: 3.1, z: 2.35, scale: 0.7 },
      { kind: 'windSock', x: 3.05, z: 4.75, scale: 0.8 },
      { kind: 'hillWindmill', x: -3.1, z: -7.9, scale: 1.0 },
      { kind: 'oakTree', x: 3.1, z: -7.4, scale: 0.85 },
      { kind: 'dandelions', x: -0.9, z: -8.9, scale: 1.1 },
      { kind: 'picnicRug', x: 0.9, z: -8.85, scale: 1.0 },
      { kind: 'dandelions', x: 3.95, z: -9.15, scale: 1.0 },
    ],
    look: look(
      { kind: 'molehill', color: '#6b4a32', roughness: 1, metalness: 0 },
      { kind: 'rabbitHole', depths: '#2a1c12', surface: '#8a6a48', surfaceOpacity: 1, surfaceRoughness: 1,
        edge: '#f4efe6', border: { kind: 'bank', color: '#7a5a3c' } },
      'rabbit hole', 'molehill', 'Whoops! A dice fell down a rabbit hole!',
    ),
    // Bright spring sun, high and a little to one side; a clear blue sky filling the shade.
    lighting: {
      hemisphere: { sky: '#eaf6ff', ground: '#86a86a', intensity: 1.08 },
      key: { position: [4, 13, 6], intensity: 2.3, color: '#fff6dc' },
      fill: { position: [-6, 8, -4], intensity: 0.75, color: '#cfe6f6' },
    },
  },
  bigtop: {
    /*
      The Big Top, Season 8 of the pass, Big Top & Boardwalk (July 2027; built
      13 Dec 2026; docs/seasons-3-to-8.md). The circus ring inside the
      tent: clean sawdust with three painted rings on it and a star in
      the middle one, the ring kerb round it painted cream with a navy
      star on every section and a row of bulbs along its outer edge, a
      drum on a striped podium on each far corner, an empty circus
      wagon with its door standing open for the jail (no animals), a
      trap door and the cannon for the hazards. Outside the kerb the
      tent floor is a deep plum carpet with gold stars woven in. An
      acrobat swings on a trapeze over the left strip, a juggler keeps
      five balls up on the right, a performer walks a big ball across
      the front and the ringmaster sweeps off his hat and bows beside
      the jail, each in a follow-spot's pool of light (circusLife.tsx).
      The retreat is the ringmaster's stand, his hat and megaphone left
      on it.

      What stands in the strips stands against the kerb, at x 3.0 to
      3.1 and no wider than 0.62, and none of it under the trapeze or
      beside the juggler (bigtopPlace.ts). The sawdust is a quiet tan
      and nothing else on purpose: the dice and the six face colours
      have to read on it, and the strong colours (navy, raspberry,
      gold) are thin painted lines on it and everything round the edge.
    */
    structure: 'ringKerb',
    meadow: '#6b3460', hill: '#59294f', mountain: '#c9a23d', cloud: null,
    floor: { a: '#e0c890', b: '#d0b880' },
    wall: { color: '#e8dfc6', cap: '#efe6cf' },
    tower: { body: '#efe6cf', roof: '#a01e64' },
    jail: { platform: '#8a6440', bars: '#c9a23d' },
    retreat: { padA: '#f1ead4', padB: '#e6d6dc', post: '#22305a', canopy: '#a01e64', pool: '#24626c' },
    sky: { sun: null, stars: false, body: null },
    props: [
      // Set out by eye: nothing on one side is level with its like on the other. The trapeze swings over the
      // left strip from z -4.3 to -1.1 and the juggler stands on the right at z -2.55, so nothing wide is there.
      // The kerb's top hides the carpet out to about x 3.0 from the camera, so what lies flat is set out in
      // the middle of what shows of each strip (x 3.4); only the poles stand against the kerb.
      { kind: 'tentPole', x: -3.04, z: -4.7, scale: 0.9 },
      { kind: 'hoopStack', x: -3.42, z: 0.15, scale: 1.0 },
      { kind: 'starTub', x: -3.4, z: 1.95, scale: 1.05, color: '#a01e64' },
      { kind: 'unicycle', x: -3.36, z: 3.75, scale: 0.95 },
      { kind: 'tentPole', x: 3.04, z: -4.55, scale: 0.9 },
      { kind: 'jugglingPins', x: 3.42, z: -0.55, scale: 1.05 },
      { kind: 'circusBall', x: 3.4, z: 1.45, scale: 0.95, color: '#a01e64' },
      { kind: 'hoopStack', x: 3.36, z: 3.6, scale: 0.95 },
      { kind: 'popcornCart', x: -3.1, z: -7.55, scale: 1.15 },
      { kind: 'circusBall', x: -1.15, z: -8.95, scale: 0.85, color: '#22305a' },
      { kind: 'starTub', x: 1.1, z: -9.0, scale: 1.0 },
      { kind: 'tentPole', x: -3.95, z: -9.15, scale: 0.55 },
      { kind: 'tentPole', x: 3.95, z: -9.15, scale: 0.55 },
    ],
    look: look(
      { kind: 'circusCannon', color: '#a01e64', roughness: 0.6, metalness: 0 },
      { kind: 'trapDoor', depths: '#2a1e3a', surface: '#efe6cf', surfaceOpacity: 1, surfaceRoughness: 1,
        edge: '#c9a23d', border: { kind: 'hull', color: '#8a6440' } },
      'trap door', 'cannon', 'Ta-da! A dice vanished through the trap door!',
    ),
    // The inside of the tent is dark, but the ring is under the spotlights: as bright as a day board, the
    // light warm, the shade filled with a little of the tent's plum.
    lighting: {
      hemisphere: { sky: '#fff3e0', ground: '#7a5a78', intensity: 1.05 },
      key: { position: [4, 13, 6], intensity: 2.3, color: '#fff1d6' },
      fill: { position: [-6, 8, -4], intensity: 0.75, color: '#ecd6f0' },
    },
  },
  seasidefair: {
    /*
      The Seaside Fair, Season 8 of the pass, Big Top & Boardwalk (July 2027; built
      13 Dec 2026; docs/seasons-3-to-8.md), the season's big prize. A
      fairground on a pier on a summer afternoon. The board is a games
      court painted on the deck: herringbone boards in sea teal, a cream
      line round them and a big painted beach ball in the middle. The
      walls are boarded and painted like a row of beach huts, a white
      hand rail along the top and bunting strung outside; a
      helter-skelter stands on each far corner; the jail is the coconut
      shy; the bump is a sandcastle somebody has tipped out of a pail,
      a paper windmill stuck in the top, and the pit is a gap in the
      boards with the sea below.

      Outside the walls is the pier's own sun-bleached deck, the plan's
      two plank colours, and beyond its edge a clear turquoise sea that
      glitters and breaks white round every pile. The pier widens
      beside the jail to carry the Ferris wheel on the left (tipped
      back, so that it is a wheel from overhead) and the carousel on
      the right, and ends in a round platform with deckchairs and the
      candyfloss stall on it. People in sun hats walk the deck from the
      wheel round the front of the board to the carousel, with balloons
      and ice creams, and gulls glide over the water (fairLife.tsx).

      The walkers use the whole of what shows of each strip, so what
      stands there is thin and stands against the wall at x 3.04:
      bunches of balloons and pier lamps. What stands at z -8.7 and
      beyond is on the end platform or afloat (seasidefairPlace.ts).

      The plan's floor is the pale pier boards. Those are nearly the
      dice's own ivory, so they are the deck outside, and the board
      itself is painted a teal a good deal darker than the dice and
      far duller than the Green and Blue faces.
    */
    structure: 'pierRail',
    meadow: '#c8b090', hill: '#b8a080', mountain: null, cloud: '#ffffff',
    floor: { a: '#3b828a', b: '#30717a' },
    wall: { color: '#e6dfcc', cap: '#f1e9d6' },
    tower: { body: '#f4ecd8', roof: '#e37f76' },
    jail: { platform: '#b89a72', bars: '#e37f76' },
    retreat: { padA: '#f3ecd9', padB: '#e9dcc6', post: '#f8f5ec', canopy: '#e37f76', pool: '#49c0c4' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'balloonBunch', x: -3.04, z: -3.7, scale: 1.0 },
      { kind: 'pierLamp', x: -3.04, z: -1.3, scale: 1.0 },
      { kind: 'pierLamp', x: -3.04, z: 1.2, scale: 1.0 },
      { kind: 'pierLamp', x: -3.04, z: 3.6, scale: 1.0 },
      { kind: 'pierLamp', x: 3.04, z: -3.5, scale: 1.0 },
      { kind: 'pierLamp', x: 3.04, z: -1.0, scale: 1.0 },
      { kind: 'balloonBunch', x: 3.04, z: 1.4, scale: 1.0 },
      { kind: 'pierLamp', x: 3.04, z: 3.7, scale: 1.0 },
      { kind: 'deckchairs', x: -0.6, z: -8.75, scale: 1.15 },
      { kind: 'flossStall', x: 0.5, z: -8.82, scale: 1.0 },
      { kind: 'rowBoat', x: -2.75, z: -8.85, scale: 0.95 },
      { kind: 'rowBoat', x: 2.65, z: -8.95, scale: 0.9, color: '#efc45c' },
      { kind: 'buoy', x: -3.95, z: -9.2, scale: 0.85, color: '#2f8f8a' },
      { kind: 'buoy', x: 3.95, z: -9.15, scale: 0.85, color: '#e37f76' },
    ],
    look: look(
      { kind: 'pailCastle', color: '#e6cf98', roughness: 1, metalness: 0 },
      // The water in the gap is the sea's own (fairLife.tsx's uMid and uDeep), and its edge is not foam but
      // the shade under the deck.
      { kind: 'pierGap', water: true, depths: '#0f5a8c', surface: '#1a94bc', surfaceOpacity: 0.92, surfaceRoughness: 0.08,
        edge: '#0f587c', border: { kind: 'hull', color: '#8a7458' } },
      'gap in the boards', 'sandcastle', 'Splash! A dice fell through the pier!',
    ),
    // Bright warm summer sun, high and a little to the right, the shade filled with sky.
    lighting: {
      hemisphere: { sky: '#fff6e2', ground: '#9cc4c8', intensity: 1.1 },
      key: { position: [4, 13, 6], intensity: 2.4, color: '#fff2d2' },
      fill: { position: [-6, 8, -4], intensity: 0.75, color: '#d8eef6' },
    },
  },
  speedway: {
    /*
      The Speedway, a coin-shop battlefield (built 14 Dec 2026; David:
      "Make another 10 dice and 4 arenas for the shop"). A toy race
      track on a sunny race day. The board is the start straight: smooth
      slate tarmac, a coral and white rumble strip all the way round it,
      a chequered finish line across the middle and a start grid painted
      toward it from each end. The walls are white crash barriers, their
      faces in painted panels, with a row of tires laid flat along the
      top; the start lights stand on one far corner and the timing
      tower on the other, a marshal on its roof with the chequered flag.
      The jail is the pit garage, its roller doors half up; the bump is
      a stack of tires with a cone on top and the pit is a pothole with
      roadworks boards round it.

      Outside the walls a ribbon of pale track runs all the way round
      the tray, a kerb along its outer edge, and four little cars lap
      it (speedwayLife.tsx), out of sight for a moment behind the pit
      garage. Beyond the kerb is mown grass. Nothing stands in the
      strips, because the strips ARE the track (speedwayPlace.ts): what
      stands still is on the grass beyond the kerb in the far half,
      where a phone shows enough of it, or in the band beyond the
      garage.

      No lettering, no numbers and no badges anywhere: the panels are
      plain colour and the cars are told apart by their paint.
    */
    structure: 'tireBarrier',
    meadow: '#3f8f4c', hill: '#347f42', mountain: '#9cc4b0', cloud: '#ffffff',
    floor: { a: '#414a5a', b: '#343c4a' },
    wall: { color: '#e6e3d8', cap: '#f4f1e6' },
    tower: { body: '#f4f1e6', roof: '#e2725b' },
    jail: { platform: '#8f949c', bars: '#c6ccd4' },
    retreat: { padA: '#f1eee4', padB: '#dcdfe2', post: '#394150', canopy: '#e2725b', pool: '#3f93b4' },
    sky: { sun: { color: '#fff4c8', size: 1.6 }, stars: false, body: null },
    props: [
      // Outside the track, on the grass. A phone shows grass beyond the kerb only in the far half of each strip,
      // and only half a unit of it: room for tires, cones, bales and the winners' steps, not for a stand.
      { kind: 'strawBales', x: -3.85, z: -5.9, scale: 0.9 },
      { kind: 'tireHeap', x: -3.76, z: -4.3, scale: 0.9 },
      { kind: 'coneCluster', x: -3.74, z: -3.0, scale: 0.9 },
      { kind: 'strawBales', x: 3.85, z: -5.9, scale: 0.9 },
      { kind: 'tireHeap', x: 3.76, z: -4.5, scale: 0.85 },
      { kind: 'winnersPodium', x: 3.87, z: -3.2, scale: 0.85 },
      // Beyond the track's far corners: a stand of benches each side, full of people. As near as the track's
      // corner lets them come, which keeps the top of each below the band the title lies over in a battle
      // (the middle of that band, beyond the garage, is hidden behind the garage or under the title).
      { kind: 'grandstand', x: -3.5, z: -8.3, scale: 0.95, color: '#2f9c95' },
      { kind: 'grandstand', x: 3.5, z: -8.3, scale: 0.95, color: '#e2725b' },
      // The band beyond the pit garage, under the title in a battle: flags and cones, nothing that matters.
      { kind: 'flagPole', x: -1.5, z: -9.0, scale: 0.85, color: '#e2725b' },
      { kind: 'coneCluster', x: 0.0, z: -8.9, scale: 0.9 },
      { kind: 'flagPole', x: 1.5, z: -9.0, scale: 0.85, color: '#2f9c95' },
    ],
    look: look(
      { kind: 'tireStack', color: '#343a46', roughness: 0.85, metalness: 0 },
      { kind: 'pothole', depths: '#3a414e', surface: '#8f6a48', surfaceOpacity: 1, surfaceRoughness: 1,
        edge: '#a9c4d0', border: { kind: 'stone', color: '#727986' } },
      'pothole', 'tire stack', 'Clunk! A dice dropped into the pothole!',
    ),
    lighting: DAY,
  },
  treehouse: {
    /*
      The Treehouse, a coin-shop battlefield (built 14 Dec 2026; David:
      "Make another 10 dice and 4 arenas for the shop"). A children's
      clubhouse high in a big oak. The board is the clubhouse deck:
      honey boards laid ring inside ring round the middle and mitred at
      the corners the way a deck is built round a trunk, a band of
      forest-green paint round it with a rope laid along its inner
      edge, and the club's badge painted in the middle, an acorn in a
      ring, with an oak leaf toward each end. The walls are a railing
      of mismatched painted planks with a board cap, a rope hand rail
      on posts along it and sprigs of oak poking through; a lookout
      hut with a flag stands on one far corner and a crow's nest with
      a brass telescope on the other. The jail is the club's cubby,
      its plank door swinging; the bump is a pile of cushions under a
      patchwork quilt with a teddy bear on top, and the pit is the
      open hatch with the rope ladder going down through the leaves.

      Outside the railing there is no ground: it is the oak's crown
      seen from above (treehouseBoard.tsx), big boughs running out
      from under the deck, leaves in clumps over them with the dark of
      the tree between, a rope bridge off one side, nests, bird
      houses, baskets of acorns, a tire swing, a porch for the
      retreat's pads and a string of lights along the near railing.
      The life is treehouseLife.tsx: a squirrel runs along a bough and
      back, a bucket rides up and down a sloping haul line, the swing
      swings, a bluebird flies from one bird house to another beyond
      the cubby, leaves drift down. All on timers.

      No lettering anywhere: the club's sign is its acorn badge.
    */
    structure: 'plankRailing',
    meadow: '#3c7a3c', hill: '#2c5f33', mountain: '#7fae4a', cloud: '#ffffff',
    floor: { a: '#a8783a', b: '#8c6030' },
    wall: { color: '#8a6238', cap: '#efe3c2' },
    tower: { body: '#b98a54', roof: '#5a8f8a' },
    jail: { platform: '#9a7446', bars: '#6f4c2c' },
    retreat: { padA: '#e9dcb8', padB: '#d3c193', post: '#6f4c2c', canopy: '#5a8f8a', pool: '#4f9fb8' },
    sky: { sun: { color: '#fff1c4', size: 1.5 }, stars: false, body: null },
    props: [
      // The left of the tree: the tire swing, the rope bridge to the next tree, a basket of acorns. (The bucket's hoist is between: treehouseLife.tsx.)
      { kind: 'tireSwing', x: -3.47, z: -4.45, scale: 1.0 },
      { kind: 'ropeBridge', x: -3.62, z: 1.2, scale: 1.0 },
      { kind: 'acornBasket', x: -3.36, z: 3.5, scale: 0.9 },
      // The right: the squirrel's basket at the far end of its bough (treehouseLife.tsx), and a nest.
      { kind: 'acornBasket', x: 3.3, z: -5.0, scale: 1.0 },
      { kind: 'birdNest', x: 3.32, z: 3.4, scale: 0.9 },
      // Beyond the cubby: the bluebird's two perches (treehousePlace.ts, BIRD), a nest, another house.
      { kind: 'birdHouse', x: -3.1, z: -7.9, scale: 1.0, color: '#5a8f8a' },
      { kind: 'birdHouse', x: 3.1, z: -7.9, scale: 1.0, color: '#e2bd5a' },
      { kind: 'birdNest', x: -1.3, z: -8.95, scale: 1.0 },
      { kind: 'birdHouse', x: 1.4, z: -8.95, scale: 1.0, color: '#b5564a' },
      { kind: 'birdNest', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'acornBasket', x: 3.95, z: -9.15, scale: 1.0 },
    ],
    look: look(
      { kind: 'cushionPile', color: '#d9bd8c', roughness: 0.95, metalness: 0 },
      { kind: 'ladderHatch', depths: '#22381f', surface: '#4f8f3f', surfaceOpacity: 1, surfaceRoughness: 1,
        edge: '#e8d9a8', border: { kind: 'hull', color: '#7a5632' } },
      'trapdoor', 'cushion pile', 'Whoops! A dice fell through the trapdoor!',
    ),
    lighting: DAY,
  },
  campsite: {
    /*
      The Campsite, a coin-shop battlefield (built 14 Dec 2026; David:
      "Make another 10 dice and 4 arenas for the shop"). A family
      campsite by a lake at dusk. The board is the camp blanket spread
      on the ground: a dark plaid of forest green crossed with navy, a
      thin cream line through it, a cream whipstitched hem along the
      sides and a fringe at each end, and a round patch sewn in the
      middle with a pine tree on it. The walls are a fence of split
      logs with a lantern on every other post. A little ridge tent
      stands on one far corner and a dome tent on the other, both lit
      from inside. The jail is the family's camper van, its roof
      popping up and down; the bump is the campfire in its ring of
      stones, marshmallows on sticks round it, and the pit is a fishing
      hole.

      Outside the fence is the forest floor: pines seen from above, a
      picnic table, a cooler, camp chairs, a stack of firewood. Beyond
      the van the lake comes in, with a soft sandy shore, and round
      into a bay on the right, where a jetty goes out with a canoe tied
      to it (campsiteBoard.tsx). campsiteLife.tsx: an owl on a stump
      turns its head, a raccoon trots out from under the picnic table
      to sniff at the cooler and back, somebody paddles a canoe across
      the lake, and fireflies blink. All of it on a timer: scenery is
      told nothing about the game.

      It is dusk by the COLOUR of the light, not by the lack of it: a
      warm low key and a cool fill, as bright as any daytime board.
    */
    structure: 'logFence',
    meadow: '#3f6f5b', hill: '#6e5c48', mountain: '#b08a58', cloud: null,
    floor: { a: '#34684f', b: '#2b4470' },
    wall: { color: '#6a4a33', cap: '#d9c49c' },
    tower: { body: '#d6a13c', roof: '#3f8f9c' },
    jail: { platform: '#7d6a55', bars: '#3f8f9c' },
    retreat: { padA: '#eadcc0', padB: '#d8c8a6', post: '#5a4030', canopy: '#d6a13c', pool: '#3a6f9a' },
    sky: { sun: null, stars: true, body: null },
    props: [
      // The left: a pine, the picnic table the raccoon keeps under, the cooler it comes out to sniff at, firewood.
      { kind: 'tallPine', x: -3.3, z: -4.8, scale: 0.9 },
      { kind: 'picnicTable', x: -3.3, z: -2.55, scale: 1.0 },
      { kind: 'campCooler', x: -3.22, z: -0.55, scale: 1.0, color: '#3f8f9c' },
      { kind: 'logStack', x: -3.12, z: 1.7, scale: 0.9 },
      // Beside the van on the left: the stump the owl sits on (campsiteLife.tsx), and two pines by the water.
      { kind: 'owlStump', x: -3.4, z: -6.35, scale: 1.0 },
      { kind: 'tallPine', x: -3.75, z: -8.5, scale: 1.0 },
      { kind: 'tallPine', x: -2.95, z: -8.9, scale: 0.85 },
      // The right: a pine, two camp chairs, firewood, the family's backpacks.
      { kind: 'tallPine', x: 3.3, z: -3.75, scale: 0.9 },
      { kind: 'campChairs', x: 3.2, z: -1.7, scale: 1.0, color: '#d6a13c' },
      { kind: 'logStack', x: 3.12, z: 0.45, scale: 0.9 },
      { kind: 'packPile', x: 3.14, z: 2.5, scale: 0.9 },
      // The bay on the right: the jetty, a canoe tied to it.
      { kind: 'campJetty', x: 3.55, z: -6.3, scale: 1.0 },
    ],
    look: look(
      { kind: 'fireRing', color: '#8f8c84', roughness: 0.95, metalness: 0 },
      { kind: 'fishingHole', water: true, depths: '#123a56', surface: '#3f86a8', surfaceOpacity: 0.9, surfaceRoughness: 0.1,
        edge: '#dff0f4', border: { kind: 'stone', color: '#9a9488' } },
      'fishing hole', 'campfire', 'Plop! A dice fell in the fishing hole!',
    ),
    // Dusk: a low warm sun off to the right and toward the player, the blue of the evening filling the shade.
    lighting: {
      hemisphere: { sky: '#ffe2c4', ground: '#5a6c80', intensity: 1.05 },
      key: { position: [5, 11, 6], intensity: 2.3, color: '#ffd6a6' },
      fill: { position: [-6, 8, -4], intensity: 0.7, color: '#aab8e8' },
    },
  },
  minigolf: {
    /*
      Mini Golf, a coin-shop battlefield (built 14 Dec 2026; David:
      "Make another 10 dice and 4 arenas for the shop"). A cheerful
      crazy-golf course on a sunny afternoon. The board is one hole's
      putting green: smooth deep-green felt inside a crisp kerb of
      cream brick, an inlay of big diamonds in a second, closer green,
      a dark rubber tee mat at the near end and a worn dotted putting
      line curving from it to a painted target ring at the far end.
      The walls are a kerb of terracotta brick with cream coping
      stones, a bumper board along the foot and little plain flags
      along the top. A toy windmill stands on one far corner, its
      sails turning, and a striped lighthouse on the other. The jail
      is the clubhouse kiosk, its scorecard hatch open and the putters
      in their rack; the bump is a giant golf ball on a tee and the
      pit is the cup, oversized, with its flag beside it.

      Outside the walls is crazy paving, and the course goes on: the
      next hole runs down each strip (minigolfBoard.tsx), a ribbon of
      felt in a brick kerb with a golfer at its tee. Each putts on a
      timer (minigolfLife.tsx): the ball rolls toward the player,
      through a hollow log on the left and through a big toy frog on
      the right, whose mouth opens to let it out, and drops into the
      cup. Beyond the kiosk are the castle hole and a pond with a
      fountain; tubs of flowers, benches and strings of bulbs stand
      about (minigolfPlace.ts says where everything is).

      No lettering and no numbers anywhere: every flag is a plain
      color.
    */
    structure: 'brickKerb',
    meadow: '#c2a078', hill: '#b08c64', mountain: '#7f9460', cloud: '#ffffff',
    floor: { a: '#22704c', b: '#1a5e40' },
    wall: { color: '#b96f52', cap: '#f3ecd8' },
    tower: { body: '#fbf8ee', roof: '#e8806a' },
    jail: { platform: '#c9b594', bars: '#3f8f8a' },
    // The round basin by the pads is a practice green, felt in the wall's cream coping: a flat blue disc
    // there was the one piece of still, flat water on the board (review, 14 Dec 2026).
    retreat: { padA: '#f6f0de', padB: '#e9e0c8', post: '#8a5a40', canopy: '#e8806a', pool: '#2f8058' },
    sky: { sun: { color: '#fff4c8', size: 1.6 }, stars: false, body: null },
    props: [
      // The left: flowers out beyond the windmill, and a tub and a bench beyond the hole's cup.
      { kind: 'flowerTub', x: -3.98, z: -5.95, scale: 0.95, color: '#f2cc5c' },
      { kind: 'flowerTub', x: -3.36, z: 3.25, scale: 0.85, color: '#e8806a' },
      { kind: 'parkBench', x: -3.36, z: 4.2, scale: 0.9 },
      // The right: flowers out beyond the lighthouse, and a bench and a tub beyond the hole's cup.
      { kind: 'flowerTub', x: 3.98, z: -5.95, scale: 0.95, color: '#fbf8ee' },
      { kind: 'parkBench', x: 3.36, z: 2.75, scale: 0.9 },
      { kind: 'flowerTub', x: 3.3, z: 4.0, scale: 0.9, color: '#b79ad6' },
      // Beyond the kiosk: the castle hole on the left and the pond with its fountain on the right, flags between.
      { kind: 'golfCastle', x: -3.3, z: -8.3, scale: 1.0 },
      { kind: 'scoreFlag', x: -1.35, z: -8.9, scale: 0.9, color: '#4aa3b0' },
      { kind: 'flowerTub', x: 0.0, z: -8.95, scale: 0.9, color: '#f2cc5c' },
      { kind: 'scoreFlag', x: 1.35, z: -8.9, scale: 0.9, color: '#e8806a' },
      { kind: 'fountainPond', x: 3.3, z: -8.25, scale: 1.0 },
    ],
    look: look(
      { kind: 'golfBall', color: '#f4f1e8', roughness: 0.38, metalness: 0 },
      { kind: 'golfCup', depths: '#15201c', surface: '#1f6646', surfaceOpacity: 1, surfaceRoughness: 1,
        edge: '#f3ecd8', border: { kind: 'stone', color: '#f3ecd8' } },
      'cup', 'giant golf ball', 'Plop! A dice rolled into the cup!',
    ),
    lighting: DAY,
  },
  aquarium: {
    /*
      The Aquarium, a coin-shop battlefield (built 14 Dec 2026; David:
      more battlefields for the shop). The walk-through hall of a
      family-day-out aquarium, lights low so the tanks glow. The board
      is the visitors' floor: deep teal tiles with the rippled light
      the tanks throw lying over them, a paler spill of it along the
      foot of every wall, and in the middle a round inlay, a compass
      whose ring is eight fish swimming nose to tail.

      The walls ARE the tanks. Each has a lit glass front (sand, coral,
      sea grass and far-off fish behind it, a brushed steel rail above
      and mullions between the panes) and an open top, where the camera
      looks straight down into moving water between two rails and
      schools of fish lap slowly round (aquariumBoard.tsx,
      aquariumLife.tsx). A ray glides along the far tank, a sea turtle
      crosses its glass and bubbles go up it. On one far corner stands
      a tall cylinder of moon jellies, glowing, and on the other a
      round porthole tank with two fish going round in it. The jail is
      the big viewing window with a friendly octopus behind it; the
      bump is a giant clam, shut, and the pit is the touch pool: real
      water in a rim of smooth stones, starfish on it and a ray under.

      Outside is the hall: dark carpet, the tanks' blue light lying along it,
      benches, rope barriers, bubble lamps and round signs in planters,
      each a picture (a fish, a starfish, a jellyfish) and never a word.
      A child walks along the right-hand tank and stops to point
      (aquariumPlace.ts says where everything is).

      No lettering and no numbers anywhere.
    */
    structure: 'tankGlass',
    meadow: '#2a3c5c', hill: '#22324e', mountain: '#5677a2', cloud: null,
    floor: { a: '#1f5c6c', b: '#164254' },
    wall: { color: '#23505f', cap: '#aebcc6' },
    tower: { body: '#28505f', roof: '#c2a468' },
    jail: { platform: '#35566a', bars: '#aebcc6' },
    retreat: { padA: '#d6e6ea', padB: '#bfd4da', post: '#8496a2', canopy: '#63d8ea', pool: '#2f9fb4' },
    sky: { sun: null, stars: false, body: null },
    props: [
      // The left: a bubble lamp out beyond the jellyfish, then a sign, a bench and the rope.
      { kind: 'bubbleTube', x: -3.98, z: -5.95, scale: 1.0 },
      { kind: 'fishSign', x: -3.42, z: -3.1, scale: 0.95, color: '#d58c7c' },
      { kind: 'hallBench', x: -3.42, z: -0.5, scale: 0.95 },
      { kind: 'ropePosts', x: -3.4, z: 2.6, scale: 0.9 },
      // The right: a bubble lamp out beyond the porthole; the child walks the far half of this strip, so the sign, the bench and the rope are nearer the player.
      { kind: 'bubbleTube', x: 3.98, z: -5.95, scale: 1.0 },
      { kind: 'fishSign', x: 3.42, z: 0.9, scale: 0.95, color: '#2f8fb0' },
      { kind: 'hallBench', x: 3.42, z: 2.4, scale: 0.95 },
      { kind: 'ropePosts', x: 3.4, z: 4.0, scale: 0.9 },
      // Beyond the big window: the way in. A bubble lamp, the ticket rope either side of a sign, a bench.
      { kind: 'bubbleTube', x: -3.3, z: -8.3, scale: 1.0 },
      { kind: 'ropePosts', x: -1.5, z: -8.9, scale: 1.0 },
      { kind: 'fishSign', x: 0.0, z: -8.9, scale: 1.1, color: '#8a7cc4' },
      { kind: 'ropePosts', x: 1.5, z: -8.9, scale: 1.0 },
      { kind: 'hallBench', x: 3.3, z: -8.3, scale: 1.0 },
    ],
    look: look(
      { kind: 'clamShell', color: '#e8dfca', roughness: 0.62, metalness: 0 },
      { kind: 'touchPool', water: true, depths: '#0b2e40', surface: '#35a8be', surfaceOpacity: 0.9, surfaceRoughness: 0.1,
        edge: '#e6fbff', border: { kind: 'stone', color: '#b9b4a6' } },
      'touch pool', 'giant clam', 'Splash! A dice fell in the touch pool!',
    ),
    // Indoors with the lights low: the light is the tanks' own, cool and from all round, with a white lamp over the floor so the dice are plainly lit.
    lighting: {
      hemisphere: { sky: '#c4ecf4', ground: '#2a5670', intensity: 1.0 },
      key: { position: [4, 12, 6], intensity: 2.3, color: '#eaf8ff' },
      fill: { position: [-6, 8, -4], intensity: 0.75, color: '#86d4e4' },
    },
  },
  bakery: {
    /*
      The Bakery, a coin-shop battlefield (built 14 Dec 2026, the
      second round of shop items). A cozy corner bakery seen from
      above, and the board is the baker's work counter: a butcher
      block of dark walnut laid end grain up, a juice groove routed
      round it, a round pastry board of slate let into the middle in a
      ring of brass with an ear of wheat etched on it, and a low
      dusting of flour drifted against the foot of the walls. The
      walls are glass display cases, trays of bread and pastries under
      the glass of their tops and on the shelves behind their fronts,
      a brass hand rail along them. A brick oven stands on one far
      corner, its mouth glowing and breathing, and a tiered cake stand
      on the other. The jail is a big wicker bread basket lined with
      gingham; the bump is a giant round loaf scored with an ear of
      wheat and the pit is a steel mixing bowl sunk in the counter, a
      thick swirl of batter in it.

      Outside the walls is the shop floor, checkered tiles in cream
      and sage. The baker kneads at a floured table in one strip
      (bakeryLife.tsx); in the other, steam curls off the loaves on a
      cooling rack and a cat is asleep on a stool, its tail flicking.
      Flour sacks, rolling pins, a basket of baguettes, shelves of
      jars, the counter with its bell and a chalkboard stand about
      (bakeryPlace.ts says where everything is).

      No lettering and no numbers anywhere: the chalkboard has loaves
      drawn on it in chalk and nothing else.
    */
    structure: 'glassCase',
    meadow: '#e3d9c3', hill: '#a9b9b0', mountain: '#a59e8e', cloud: null,
    floor: { a: '#684a38', b: '#49322a' },
    wall: { color: '#4f7f78', cap: '#f3ead6' },
    tower: { body: '#b5694c', roof: '#fbf8f0' },
    jail: { platform: '#f1e6d0', bars: '#c49a5e' },
    // The round basin by the pads is a table top of bread-board wood: there is no water in a bakery.
    retreat: { padA: '#f6f0de', padB: '#e9e0c8', post: '#6b4a34', canopy: '#c9a24e', pool: '#c79a64' },
    sky: { sun: null, stars: false, body: null },
    props: [
      // The left: flour sacks beyond the baker, the kneading table, rolling pins, a basket of baguettes, more sacks.
      { kind: 'flourSacks', x: -3.36, z: -4.6, scale: 0.9 },
      { kind: 'kneadTable', x: -3.32, z: -2.02, scale: 1.0 },
      { kind: 'rollingPins', x: -3.34, z: -0.2, scale: 0.9 },
      { kind: 'baguetteBasket', x: -3.34, z: 1.5, scale: 0.9 },
      { kind: 'flourSacks', x: -3.32, z: 3.1, scale: 0.72 },
      // The right: a basket of baguettes, the cooling rack, flour sacks, the cat's stool, the chalkboard.
      { kind: 'baguetteBasket', x: 3.36, z: -4.55, scale: 0.9 },
      { kind: 'coolingRack', x: 3.32, z: -2.55, scale: 1.0 },
      { kind: 'flourSacks', x: 3.34, z: -0.75, scale: 0.8 },
      { kind: 'catStool', x: 3.24, z: 1.15, scale: 1.0 },
      { kind: 'loafChalkboard', x: 3.28, z: 3.2, scale: 0.9 },
      // Beyond the basket: shelves of jars either side of the counter with its bell, sacks and loaves in the corners.
      { kind: 'flourSacks', x: -3.95, z: -9.15, scale: 0.95 },
      { kind: 'jarShelf', x: -1.75, z: -8.9, scale: 1.0 },
      { kind: 'counterBell', x: 0.0, z: -8.95, scale: 1.0 },
      { kind: 'jarShelf', x: 1.75, z: -8.9, scale: 1.0 },
      { kind: 'baguetteBasket', x: 3.95, z: -9.15, scale: 1.0 },
    ],
    look: look(
      { kind: 'domedLoaf', color: '#ad6e36', roughness: 0.82, metalness: 0 },
      { kind: 'mixingBowl', depths: '#5f4433', surface: '#f2dea6', surfaceOpacity: 1, surfaceRoughness: 0.4,
        edge: '#cfd5da', border: { kind: 'stone', color: '#c9a24e' } },
      'mixing bowl', 'giant loaf', 'Plop! A dice fell in the batter!',
    ),
    // A shop on a bright morning: warm light through the window, the shade a little warm too.
    lighting: {
      hemisphere: { sky: '#fff3e0', ground: '#7a6a5c', intensity: 1.0 },
      key: { position: [4, 12, 6], intensity: 2.35, color: '#fff0d6' },
      fill: { position: [-6, 8, -4], intensity: 0.7, color: '#ffe2c0' },
    },
  },
  trainstation: {
    /*
      The Train Station, a coin-shop battlefield (built 14 Dec 2026, the
      second round of shop items). A small-town railway station out of
      a toy box, seen from above, and the board is its platform: slate
      blue bricks laid in a herringbone, a dull gold band of studs just
      inside the edge the way a platform has one, and a round let into
      the middle with a little steam engine on it in brass. The walls
      are the platform's edge: cream stone coping, a green iron fence
      along it, lamp posts with two lit globes each and troughs of
      flowers between. A signal box stands on one far corner, its
      semaphore arm out over the line, and a water tower on the other.
      The jail is the ticket office under its striped canopy; the bump
      is a stack of travel trunks with a hat box on top and the pit is
      a length of the track bed, sunk, with its sleepers and rails.

      Outside the walls a single line runs all the way round on
      sleepers and ballast, and a little steam train goes round it
      (trainstationLife.tsx): it slows into the station in front of the
      player, stands there and pulls out again. A road crosses the line
      on the left, and its gate comes down when the train is coming. A
      bench, a luggage cart, tubs of flowers, milk churns and a goods
      wagon on a siding stand on the grass (trainstationPlace.ts says
      where everything is).

      No lettering and no numbers anywhere: the clock and the watch
      have plain ticks, the crossing sign is a blank cross.
    */
    structure: 'paintedIron',
    meadow: '#62a058', hill: '#4f8f4c', mountain: '#8dba78', cloud: '#ffffff',
    floor: { a: '#51688e', b: '#3d5072' },
    wall: { color: '#e9dfc4', cap: '#d8caa4' },
    tower: { body: '#a8644c', roof: '#3f7a62' },
    jail: { platform: '#cfc09c', bars: '#3f7a62' },
    retreat: { padA: '#f3ecd8', padB: '#e2d8be', post: '#2f5f4c', canopy: '#c9a24e', pool: '#4f9ab8' },
    sky: { sun: { color: '#fff3c4', size: 1.5 }, stars: false, body: null },
    props: [
      // The left: a tub of flowers, the sign at the crossing (the road comes in between them), milk churns.
      { kind: 'railPlanter', x: -3.84, z: -2.7, scale: 0.9 },
      { kind: 'crossingSign', x: -3.76, z: -4.28, scale: 1.0 },
      { kind: 'milkChurns', x: -3.88, z: -5.6, scale: 0.9 },
      // The right: a bench that faces the line, the porter's cart, a tub of flowers.
      { kind: 'stationBench', x: 3.84, z: -2.85, scale: 0.95 },
      { kind: 'luggageCart', x: 3.86, z: -4.35, scale: 0.9 },
      { kind: 'railPlanter', x: 3.9, z: -5.8, scale: 0.9 },
      // Beyond the ticket office: a goods wagon on a siding, flowers, a bench, and churns and a cart in the corners.
      { kind: 'milkChurns', x: -3.95, z: -9.15, scale: 0.95 },
      { kind: 'goodsWagon', x: -1.75, z: -8.85, scale: 1.0 },
      { kind: 'railPlanter', x: 0.15, z: -8.85, scale: 1.0 },
      { kind: 'stationBench', x: 1.8, z: -8.9, scale: 1.0 },
      { kind: 'luggageCart', x: 3.95, z: -9.15, scale: 0.95 },
    ],
    look: look(
      { kind: 'trunkStack', color: '#a8744a', roughness: 0.75, metalness: 0 },
      { kind: 'trackBed', depths: '#4a4f5c', surface: '#a59a88', surfaceOpacity: 1, surfaceRoughness: 1,
        edge: '#b9bfc7', border: { kind: 'stone', color: '#d8caa4' } },
      'track bed', 'luggage stack', 'Clunk! A dice fell onto the tracks!',
    ),
    lighting: DAY,
  },
  skatepark: {
    /*
      The Skate Park, a coin-shop battlefield (built 14 Dec 2026, the
      second round of shop items). A sunny neighborhood skate park
      seen from above, and the board is the smooth floor of its bowl:
      poured concrete tinted a deep plum grey (review, 14 Dec 2026: the
      blue grey it was first poured in sat beside the Speedway's tarmac
      and the Train Station's bricks as a third of the same), floated
      with a trowel, sawn into slabs, with one flow line painted the
      length of it in seafoam and coral, a skateboard wheel painted in
      the middle, and a faded star and ring in two of its corners.
      The walls are quarter pipes: the floor turns up into them, a
      steel coping runs along the top of each curve and a painted tube
      rail along the back of each deck, and what skaters leave lies on
      the decks: boards, helmets, a cone. The curves are painted with
      stars, rings and zigzags. The vert ramp's deck stands on one far
      corner with a flag on it and a kid waiting a turn; a park lamp
      stands on the other, a pair of sneakers thrown over its wire.
      The jail is the skate hut, its shutter rolled half up, a rack of
      boards one side and helmets the other; the bump is a pump bump
      with rings painted round it and the pit is a drained mini bowl,
      tiled under its coping, a drain at the bottom and somebody's
      board left in it.

      Outside the walls is the park: mown grass, and paths of pale
      slabs down each side and across the front. A kid rolls the mini
      ramp in one strip and another slides the rail of the grind
      ledge in the other; a kid on a scooter pushes along the front
      path and back, and a dog sitting by the cones turns its head to
      watch (skateparkLife.tsx). A drinking fountain, a bike rack with
      a bike lying by it, a bench, a boombox with notes drifting up
      from it and trees with round crowns stand about
      (skateparkPlace.ts says where everything is).

      No lettering and no numbers anywhere: what is painted on the
      ramps is shapes.
    */
    structure: 'quarterPipe',
    meadow: '#8dbb6c', hill: '#78a85e', mountain: '#d6d3c8', cloud: '#ffffff',
    floor: { a: '#655579', b: '#4b3d61' },
    wall: { color: '#8e9aa8', cap: '#dfe5ea' },
    tower: { body: '#8e9aa8', roof: '#d2bb92' },
    jail: { platform: '#c3cad1', bars: '#46525e' },
    // The round basin by the pads is the park's paddling pool, shallow and pale.
    retreat: { padA: '#e9edf0', padB: '#d3d9df', post: '#46525e', canopy: '#d9806c', pool: '#8fd0de' },
    sky: { sun: { color: '#fff3c4', size: 1.6 }, stars: false, body: null },
    props: [
      // The left: a tree beyond the mini ramp, the ramp, the drinking fountain, the cones (the dog sits beyond them).
      { kind: 'parkTree', x: -3.3, z: -4.72, scale: 0.72 },
      { kind: 'miniRamp', x: -3.26, z: -2.55, scale: 1.0 },
      { kind: 'drinkFountain', x: -3.3, z: -0.2, scale: 0.95 },
      { kind: 'coneRow', x: -3.26, z: 0.95, scale: 1.0 },
      // The right: the bike rack, the grind ledge, the boombox, a bench.
      { kind: 'bikeRack', x: 3.34, z: -4.85, scale: 0.9 },
      { kind: 'grindLedge', x: 3.26, z: -1.95, scale: 1.0 },
      { kind: 'boombox', x: 3.26, z: 1.25, scale: 1.0 },
      { kind: 'skateBench', x: 3.24, z: 2.95, scale: 0.85 },
      // Beyond the hut: trees either side of a bench, a tree in one corner and a bike rack in the other.
      { kind: 'parkTree', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'parkTree', x: -1.8, z: -8.9, scale: 0.9 },
      { kind: 'skateBench', x: 0.0, z: -8.95, scale: 1.0 },
      { kind: 'parkTree', x: 1.8, z: -8.9, scale: 0.95 },
      { kind: 'parkTree', x: 3.95, z: -9.15, scale: 0.9 },
    ],
    look: look(
      { kind: 'pumpBump', color: '#aab6c2', roughness: 0.8, metalness: 0 },
      { kind: 'miniBowl', depths: '#584a6d', surface: '#9aa8b6', surfaceOpacity: 1, surfaceRoughness: 0.8,
        edge: '#e4e9ee', border: { kind: 'stone', color: '#5f9fb0' } },
      'mini bowl', 'pump bump', 'Whoa! A dice dropped into the bowl!',
    ),
    // A sunny afternoon: a warm key, a cool sky in the shade.
    lighting: {
      hemisphere: { sky: '#eaf6ff', ground: '#74806f', intensity: 1.0 },
      key: { position: [4, 12, 6], intensity: 2.4, color: '#fff4dc' },
      fill: { position: [-6, 8, -4], intensity: 0.7, color: '#d6ecff' },
    },
  },
  bowlingalley: {
    /*
      The Bowling Alley, a coin-shop battlefield (built 14 Dec 2026,
      the second round of shop items). A retro family bowling alley
      seen from above, and the board is its approach floor: a deep wine
      carpet set all over with small boomerangs, stars and squiggles in
      muted teal, mustard and rose, and a round of polished lane wood
      let into the middle with a pin and a ball inlaid in it. The walls
      are lanes: the two long ones run from an approach by the player
      down maple and pine boards, a gutter each side, to ten pins by
      the far corner; the near one is the ball rack, the house balls
      waiting on its rails; the far one is the score desk, shapes on
      its screens and nothing written. The pinsetter stands on one far
      corner with the next rack of pins in it, and a star sign in
      glowing tube on the other. The jail is the shoe counter, a wall
      of cubbyholes with two-tone shoes in them and a mirror ball
      turning over it; the bump is a giant bowling ball and the pit is
      the mouth of the ball return, a ball waiting on its rollers.

      Outside the walls the strip each side is one more lane, and a
      game is going on in each (bowlingalleyLife.tsx): a kid lets a
      ball go, it rolls down the boards, the pins go over, the kid
      hops, the sweep bar draws the pins away, ten more are set and the
      ball comes back up the ball return. Lamps chase slowly along the
      walls. Plastic seats, a snack table with a pizza on it, racks of
      house balls, the prize shelf and a jukebox stand about
      (bowlingalleyPlace.ts says where everything is).

      No lettering and no numbers anywhere: the score screens show
      stars, rounds and blocks.
    */
    structure: 'laneWood',
    meadow: '#1f5257', hill: '#1a444a', mountain: '#b8963e', cloud: null,
    // Wine, not plum (review, 14 Dec 2026): the Skate Park's concrete and the Crystal Cavern are the plum floors.
    floor: { a: '#662a40', b: '#47192c' },
    wall: { color: '#a87a48', cap: '#c2965c' },
    tower: { body: '#2c7f82', roof: '#e6dcc4' },
    jail: { platform: '#522438', bars: '#6b452e' },
    // The round basin by the pads is a table top: there is no water in a bowling alley.
    retreat: { padA: '#e3d9c0', padB: '#d0c4a8', post: '#8a9098', canopy: '#c29a3c', pool: '#2c7f82' },
    sky: { sun: null, stars: false, body: null },
    props: [
      // The left: house balls out beyond the lane's hood; nearer the player, behind the kid, seats and the snack table.
      { kind: 'ballRack', x: -3.78, z: -6.0, scale: 0.66 },
      { kind: 'laneSeats', x: -3.27, z: 3.25, scale: 0.92 },
      { kind: 'snackTable', x: -3.27, z: 4.15, scale: 0.58 },
      // The right: the same, the table and the seats changed about.
      { kind: 'ballRack', x: 3.78, z: -6.0, scale: 0.66 },
      { kind: 'snackTable', x: 3.27, z: 3.3, scale: 0.58 },
      { kind: 'laneSeats', x: 3.27, z: 4.2, scale: 0.92 },
      // Beyond the shoe counter: the prize shelf, a snack table, the jukebox, and seats and house balls in the corners.
      { kind: 'laneSeats', x: -3.72, z: -9.1, scale: 0.95 },
      { kind: 'prizeShelf', x: -1.8, z: -8.9, scale: 1.0 },
      { kind: 'snackTable', x: 0.05, z: -8.85, scale: 0.95 },
      { kind: 'jukebox', x: 1.75, z: -8.85, scale: 1.05 },
      { kind: 'ballRack', x: 3.68, z: -9.1, scale: 0.85 },
    ],
    look: look(
      { kind: 'giantBowlingBall', color: '#2c8a8c', roughness: 0.22, metalness: 0.1 },
      { kind: 'ballReturn', depths: '#453a52', surface: '#b06050', surfaceOpacity: 1, surfaceRoughness: 0.3,
        edge: '#c3c9d2', border: { kind: 'stone', color: '#b4bbc4' } },
      'ball return', 'giant bowling ball', 'Rumble! A dice rolled down the ball return!',
    ),
    // Indoors with the house lights low and the colored ones on: a white lamp over the floor so the dice are plainly lit, the shade a soft rose.
    lighting: {
      hemisphere: { sky: '#f6eef0', ground: '#5a3f4a', intensity: 1.0 },
      key: { position: [4, 12, 6], intensity: 2.3, color: '#fff4e6' },
      fill: { position: [-6, 8, -4], intensity: 0.75, color: '#e6c0cc' },
    },
  },
  arcade: {
    /*
      The Arcade, a coin-shop battlefield (built 14 Dec 2026, the
      second round of shop items). A friendly retro game arcade seen
      from above, and the board is the carpet in the middle of it: a
      charcoal carpet drawn all over in thin lines of aqua, amber and
      pink (zigzags, triangles, dashes, half rings), a row of little
      floor lamps let into it round the edge, and in the middle a round
      plate of dark metal with a ring of lamps round it and a stick
      with its eight arrows inlaid in it. The walls are rows of game
      cabinets, each seen from above as a deck of buttons, a lit
      screen and a lit marquee with lamps along it, a pinball table
      lying among them here and there and a lane that balls are rolled
      up into rings in the middle of each long wall; the games on the
      screens move a step at a time and a wave of light runs along the
      lamps. A claw
      machine full of soft toys stands on one far corner, its claw
      going out and down and back, and a gumball machine on the other.
      The jail is the prize counter, soft toys along its shelves and a
      roll of tickets turning; the bump is a giant push button and the
      pit is the token chute, a steel hopper sloping to a slot.

      Outside the walls are the aisles, an ink blue carpet with wavy
      ribbons in it and a line let into it to follow round the whole
      arcade. In one aisle a kid plays air hockey, the puck sliding
      about the table, and a strip of tickets feeds out of the ticket
      machine; in the other a kid stands at a cabinet tapping its
      buttons and popcorn hops in the kettle at the snack counter
      (arcadeLife.tsx). Stools, change machines, pinball tables and
      more cabinets stand about (arcadePlace.ts says where everything
      is).

      Every machine is made up: nothing depicts or resembles a game,
      a character or a maker that exists. No lettering and no numbers
      anywhere: screens, marquees and tickets show shapes only.
    */
    structure: 'cabinetRow',
    meadow: '#282c4a', hill: '#1e223c', mountain: '#c9963f', cloud: null,
    floor: { a: '#36423d', b: '#252e2b' },
    wall: { color: '#2c313b', cap: '#4a525e' },
    tower: { body: '#6a3556', roof: '#20242b' },
    jail: { platform: '#2f4a54', bars: '#b05582' },
    // The round basin by the pads is a round rug: there is no water in an arcade.
    retreat: { padA: '#a4acba', padB: '#9099a8', post: '#3b414c', canopy: '#e58fbe', pool: '#2a5a60' },
    sky: { sun: null, stars: false, body: null },
    props: [
      // The left: a change machine beyond the air hockey, the air hockey (a kid plays at its near end), stools, a pinball table, the ticket machine, stools.
      { kind: 'changeMachine', x: -3.3, z: -4.7, scale: 0.9 },
      { kind: 'airHockey', x: -3.3, z: -2.75, scale: 1.0 },
      { kind: 'arcadeStools', x: -3.3, z: -0.85, scale: 0.9 },
      { kind: 'pinballTable', x: -3.3, z: 0.5, scale: 0.9 },
      { kind: 'ticketMachine', x: -3.24, z: 1.85, scale: 1.0 },
      { kind: 'arcadeStools', x: -3.3, z: 3.4, scale: 0.72 },
      // The right: stools, the cabinet somebody is playing, a pinball table, the snack counter, a change machine.
      { kind: 'arcadeStools', x: 3.3, z: -4.7, scale: 0.85 },
      { kind: 'playCabinet', x: 3.3, z: -3.05, scale: 1.0 },
      { kind: 'pinballTable', x: 3.3, z: -0.75, scale: 0.9 },
      { kind: 'snackCounter', x: 3.24, z: 1.45, scale: 1.0 },
      { kind: 'changeMachine', x: 3.2, z: 3.3, scale: 0.72 },
      // Beyond the prize counter: a cabinet either side of a pinball table lying across, stools in one corner and a change machine in the other.
      { kind: 'arcadeStools', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'playCabinet', x: -1.75, z: -8.9, scale: 1.0 },
      { kind: 'pinballTable', x: 0.0, z: -8.95, scale: 1.0 },
      { kind: 'playCabinet', x: 1.75, z: -8.9, scale: 1.0 },
      { kind: 'changeMachine', x: 3.95, z: -9.15, scale: 1.0 },
    ],
    look: look(
      { kind: 'pushButton', color: '#35b4c6', roughness: 0.22, metalness: 0 },
      { kind: 'tokenChute', depths: '#14161a', surface: '#667180', surfaceOpacity: 1, surfaceRoughness: 0.35,
        edge: '#d9aa3c', border: { kind: 'stone', color: '#9aa3ae' } },
      'token chute', 'giant button', 'Clink! A dice dropped down the token chute!',
    ),
    // Indoors with the house lights low: a white lamp over the floor so the dice are plainly lit, the shade a soft pink off the machines.
    lighting: {
      hemisphere: { sky: '#ece8ff', ground: '#3c3a56', intensity: 1.0 },
      key: { position: [4, 12, 6], intensity: 2.35, color: '#fff3e4' },
      fill: { position: [-6, 8, -4], intensity: 0.75, color: '#e6a6d2' },
    },
  },
  hedgemaze: {
    /*
      The Hedge Maze, a coin-shop battlefield (built 14 Dec 2026, the
      second round of shop items). The heart of a formal garden's
      hedge maze on a golden afternoon, seen from above, and the board
      is the paved court at its center: small setts of terracotta laid
      in rings, one in ten fired ochre, a walking labyrinth drawn on
      them in lines of paler setts, and in the very middle a mosaic
      compass sun of sixteen rays. The walls are clipped box hedges,
      rounded along the top with the lighter new growth showing there,
      a stone plinth along the foot of the faces that look onto the
      court and roses climbing them in cream and blush; on every
      stretch of the top stands one piece of topiary: a ball, a
      spiral, a cone, a tiered tree, an urn or a mound of roses. A
      topiary peacock stands on one far corner, its tail fanned, and a
      stone urn fountain on the other, its water spilling into a basin.
      The jail is the garden gazebo, a screen of cream lattice under a
      copper dome with a basket of flowers hung in it; the bump is a
      sundial on a round stone plinth and the pit is the wishing well,
      a frog on its rim and the coins that missed lying on its stones.

      Outside the walls is more maze: gravel paths between clipped
      hedges, in every direction. The strip each side of the board is
      one corridor of it. In the left-hand one two children walk
      toward each other from its two ends and both come up against the
      same hedge across the path, a dead end; they wave to each other
      over it and go back the way they came. In the right-hand one the
      gardener clips a ball of box in a tub, the wheelbarrow standing
      by. A rabbit comes out from under the near hedge, hops along the
      gravel across the front and goes back in, and butterflies keep
      to the roses (hedgemazeLife.tsx). A gate arch grown over with
      roses, benches, stone urns, tubs of roses and a bird bath stand
      about (hedgemazePlace.ts says where everything is).

      No lettering and no numbers anywhere: the sundial has plain
      ticks.
    */
    structure: 'boxHedge',
    meadow: '#b5a17a', hill: '#9c8862', mountain: '#e4ada2', cloud: '#ffffff',
    floor: { a: '#8f5a3e', b: '#683f2d' },
    wall: { color: '#2e5c38', cap: '#b3a688' },
    tower: { body: '#2e5c38', roof: '#b3a688' },
    jail: { platform: '#bdb094', bars: '#e6dcc6' },
    // The round basin by the pads is a lily pond in a ring of stone: its water moves, as the well's does.
    retreat: { padA: '#e4dac5', padB: '#d3c8b0', post: '#3b4843', canopy: '#e4ada2', pool: '#6fb3ba' },
    sky: { sun: { color: '#ffe2a8', size: 1.7 }, stars: false, body: null },
    props: [
      // The left-hand corridor is the children's: a stone urn beyond the far end of their walk, and by the player's end a bird bath and a tub of roses.
      { kind: 'stoneUrn', x: -3.2, z: -5.6, scale: 0.9 },
      { kind: 'birdBath', x: -3.18, z: 3.25, scale: 0.9 },
      { kind: 'roseTub', x: -3.16, z: 4.45, scale: 0.85 },
      // The right-hand one is the gardener's: the tub of box being clipped, the wheelbarrow, a bench, a tub of roses.
      { kind: 'topiaryTub', x: 3.26, z: -3.3, scale: 1.0 },
      { kind: 'wheelbarrow', x: 3.28, z: -1.2, scale: 0.9 },
      { kind: 'gardenBench', x: 3.26, z: 1.0, scale: 0.82 },
      { kind: 'roseTub', x: 3.2, z: 3.3, scale: 0.85 },
      // Beyond the gazebo: the gate arch before the gap in the hedge, a bench and an urn either side, a tub in each far corner.
      { kind: 'topiaryTub', x: -3.95, z: -9.15, scale: 0.95 },
      { kind: 'gardenBench', x: -1.75, z: -8.85, scale: 1.0 },
      { kind: 'gateArch', x: 0.0, z: -8.9, scale: 1.0 },
      { kind: 'stoneUrn', x: 1.75, z: -8.85, scale: 1.0 },
      { kind: 'roseTub', x: 3.95, z: -9.15, scale: 0.95 },
    ],
    look: look(
      { kind: 'sundial', color: '#a99d82', roughness: 0.9, metalness: 0 },
      { kind: 'wishingWell', water: true, depths: '#1d4a52', surface: '#4f9aa2', surfaceOpacity: 0.92, surfaceRoughness: 0.1,
        edge: '#e6f4f2', border: { kind: 'stone', color: '#b3a688' } },
      'wishing well', 'sundial', 'Splash! A dice fell in the wishing well!',
    ),
    // A golden afternoon: a warm low key, a soft cool sky in the shade.
    lighting: {
      hemisphere: { sky: '#fff3dc', ground: '#7a7a5c', intensity: 1.0 },
      key: { position: [4, 12, 6], intensity: 2.4, color: '#ffe8c0' },
      fill: { position: [-6, 8, -4], intensity: 0.7, color: '#dde8f2' },
    },
  },
  swimmingpool: {
    /*
      The Swimming Pool, a coin-shop battlefield (built 14 Dec 2026,
      the second round of shop items). A sunny backyard pool seen from
      above. The board is a tiled basin in the middle of it: a floor of
      small mosaic tiles in deep cobalt and navy, a paler band of waves
      inlaid round it and a sun in mosaic in the middle. Its walls are
      a pool's walls: aqua tile with a navy wave along it, a coping of
      warm sandstone round the top, a candy-striped lane rope along the
      coping's outer edge, chrome ladder rails arching over it, and
      what swimmers leave lying about: lifebuoys, kickboards, pool
      noodles, towels and flip-flops. A lifeguard's chair under a sun
      shade stands on one far corner and a spiral water slide on the
      other. The jail is a row of changing cabanas; the bump is a
      giant swim ring with a beach ball in it and the pit is the hot
      tub, real water.

      The WATER is all around the board: a lap pool in the strip each
      side (swimmingpoolLife.tsx), real moving water over a tiled
      bottom with a lane line on it, a lane rope down it, swimmers
      doing lengths with a kick of white water behind them, a child
      coming down the slide and landing with a splash, a swim ring
      adrift, and the sun glinting on the water. Beyond the pools is
      warm stone paving, sun loungers with towels on them, parasols, a
      towel rack, a shower and palms in tubs (swimmingpoolPlace.ts
      says where everything is).

      No lettering and no numbers anywhere.
    */
    structure: 'poolCoping',
    meadow: '#b3946a', hill: '#987852', mountain: '#8f563f', cloud: null,
    // Cobalt going to navy: a long way darker and bluer than the Aquarium's teal, and nothing like the Train Station's blue gray.
    floor: { a: '#1f3f9c', b: '#141f5a' },
    wall: { color: '#3f8fb4', cap: '#cfb484' },
    tower: { body: '#e3c05c', roof: '#da7e6a' },
    jail: { platform: '#a07a50', bars: '#da7e6a' },
    retreat: { padA: '#e6dcc4', padB: '#d6caae', post: '#b4bcc6', canopy: '#da7e6a', pool: '#2590b8' },
    sky: { sun: { color: '#fff2c0', size: 1.6 }, stars: false, body: null },
    props: [
      // The left: a lounger beside the cabanas, beyond the pool's far end; a palm and the shower on the paving at its near end.
      { kind: 'sunLounger', x: -3.62, z: -6.45, scale: 0.9, color: '#da7e6a' },
      { kind: 'palmTub', x: -3.15, z: 3.98, scale: 0.8 },
      { kind: 'showerPost', x: -3.2, z: 4.72, scale: 0.85 },
      // The right: the same the other way about, the towel rack for the shower.
      { kind: 'sunLounger', x: 3.62, z: -6.45, scale: 0.9, color: '#5fb0a4' },
      { kind: 'towelRack', x: 3.1, z: 3.98, scale: 0.85 },
      { kind: 'palmTub', x: 3.14, z: 4.72, scale: 0.7 },
      // Beyond the cabanas: loungers under two parasols, a towel rack between, a palm in each corner.
      { kind: 'palmTub', x: -3.9, z: -9.15, scale: 0.95 },
      { kind: 'sunLounger', x: -2.75, z: -8.75, scale: 1.0, color: '#5fb0a4' },
      { kind: 'poolParasol', x: -1.75, z: -8.8, scale: 1.0, color: '#da7e6a' },
      { kind: 'sunLounger', x: -0.75, z: -8.75, scale: 1.0, color: '#e3c05c' },
      { kind: 'towelRack', x: 0.3, z: -8.8, scale: 1.0 },
      { kind: 'sunLounger', x: 1.3, z: -8.75, scale: 1.0, color: '#da7e6a' },
      { kind: 'poolParasol', x: 2.3, z: -8.8, scale: 1.0, color: '#5fb0a4' },
      { kind: 'palmTub', x: 3.9, z: -9.15, scale: 0.95 },
    ],
    look: look(
      { kind: 'swimRing', color: '#da7e6a', roughness: 0.35, metalness: 0 },
      { kind: 'hotTub', water: true, depths: '#0e3a5c', surface: '#2496c0', surfaceOpacity: 0.9, surfaceRoughness: 0.08,
        edge: '#f0fbff', border: { kind: 'stone', color: '#cfb484' } },
      'hot tub', 'swim ring', 'Splash! A dice dove into the hot tub!',
    ),
    // A sunny afternoon.
    lighting: DAY,
  },
  icerink: {
    /*
      The Ice Rink, a coin-shop battlefield (built 14 Dec 2026, the
      second round of shop items). A family skating rink at night,
      seen from above, and the board is the ice: not pale (the game
      has three snowy boards, and a pale floor hides the dice) but
      evening ice under a darkened hall, a deep indigo navy at the
      player's end going to a cold ice blue at the far end, the
      color of the lamps lying in it along the boards, scored all over
      with the fine pale arcs skates leave, and under it the rink's
      painted lines: a circle in the middle with a snowflake in it, a
      line across, a spot in a ring toward each end.
      The walls are rink boards, gray cream with a gold kick plate
      along the foot, a rose rail along the top and a panel of color
      with a shape on it on every board (a snowflake, a mug, a mitten,
      a skate: never a word). Along their tops is a ledge of slats and
      rubber mats with what skaters leave lying on it, skates on their
      sides, scarves, mittens, trays of hot chocolate, bobble hats,
      and strings of colored lamps on short posts along the outside.
      The hot-chocolate hut stands on one far corner, its urn
      steaming, and the ice-resurfacing machine is parked in its bay
      on the other. The jail is the skate rental, two rows of skates
      hung on pegs; the bump is a giant curling stone and the pit is a
      hole sawn in the ice, dark water moving in it.

      Outside the boards is rubber matting, and round the rink on it a
      ribbon of ice between two banks of shaved snow: the public
      skating loop. Four skaters go round it at one pace, a quarter of
      a lap apart: one with a long scarf out behind, a child pushing a
      skating aid, one turning a slow spin while gliding on, one with
      hands clasped behind (icerinkLife.tsx). Benches with skates on
      them and shoes under, a rack of skating aids, lockers and
      banners stand about on the matting (icerinkPlace.ts says where
      everything is).

      No lettering and no numbers anywhere: what is on the boards and
      the banners is shapes.
    */
    structure: 'dasherBoard',
    meadow: '#514659', hill: '#40384a', mountain: '#c9a04e', cloud: null,
    floor: { a: '#2a3874', b: '#1a608a' },
    wall: { color: '#aeaba3', cap: '#a9c2e4' },
    tower: { body: '#aeaba3', roof: '#b9577a' },
    jail: { platform: '#57495f', bars: '#3a3346' },
    // The round basin by the pads is a little round of ice for whoever is learning.
    retreat: { padA: '#dfe6f0', padB: '#c9d3e2', post: '#5d6676', canopy: '#b9577a', pool: '#5f8fc6' },
    sky: { sun: null, stars: true, body: null },
    props: [
      // The left, outside the loop: a bench, a banner, the rack of skating aids.
      { kind: 'rinkBench', x: -3.8, z: -3.2, scale: 0.9 },
      { kind: 'rinkBanner', x: -3.82, z: -4.6, scale: 0.8 },
      { kind: 'aidRack', x: -3.84, z: -5.95, scale: 0.9 },
      // The right, outside the loop: the same, a step further along.
      { kind: 'rinkBench', x: 3.8, z: -3.35, scale: 0.9 },
      { kind: 'rinkBanner', x: 3.82, z: -4.75, scale: 0.8 },
      { kind: 'aidRack', x: 3.84, z: -6.05, scale: 0.9 },
      // Beyond the skate rental: lockers, a bench, a banner, and lockers and a rack in the corners.
      { kind: 'rinkLockers', x: -3.95, z: -9.15, scale: 0.95 },
      { kind: 'rinkBench', x: -1.85, z: -8.9, scale: 1.0 },
      { kind: 'rinkBanner', x: 0.0, z: -8.85, scale: 1.0 },
      { kind: 'rinkLockers', x: 1.85, z: -8.9, scale: 1.0 },
      { kind: 'rinkBench', x: 3.95, z: -9.15, scale: 0.95 },
    ],
    look: look(
      { kind: 'curlingStone', color: '#8f96a3', roughness: 0.32, metalness: 0 },
      { kind: 'iceCut', depths: '#103a52', surface: '#2a86a0', surfaceOpacity: 1, surfaceRoughness: 0.2,
        edge: '#bcd4f0', border: { kind: 'stone', color: '#a9c7e6' } },
      'hole in the ice', 'curling stone', 'Brrr! A dice slipped under the ice!',
    ),
    // Night under the rink's lamps: a violet sky in the shade, and a warm bright key so that ivory stays ivory.
    lighting: {
      hemisphere: { sky: '#9aa2ea', ground: '#3a3458', intensity: 0.95 },
      key: { position: [4, 12, 6], intensity: 2.4, color: '#fff1dc' },
      fill: { position: [-6, 8, -4], intensity: 0.7, color: '#c7a6e0' },
    },
  },
  constructionsite: {
    /*
      The Construction Site, a coin-shop battlefield (built 14 Dec
      2026, the second round of shop items). A friendly building site
      out of a picture book of diggers, seen from above, and the board
      is the foundation slab, poured that morning and troweled smooth:
      a deep graphite green, with the plan of the house chalked on it
      in fine blue line (rooms, the swing of every door, dimension
      lines with a tick at each end and nothing written on them), the
      steel mesh still showing in a few squares along the edges, and a
      surveyor's mark in ochre at the middle, a compass rose with a
      plumb bob hanging in it. The walls are a course of concrete
      blocks under a scaffold deck: boards, a guard rail of tube, black
      and ochre chevrons along the inside edge, and on every bay one
      thing a builder left there. A tower crane stands on one far
      corner, its jib slewing slowly over the yard with a bundle of
      boards on its hook, and a cement mixer on the other, its drum
      turning. The jail is the site office, a portable cabin; the bump
      is a heap of sand with a shovel stuck in it and a little flag,
      and the pit is the dig, a square excavation with timber sides, a
      ladder, two pipes across the bottom and a puddle.

      Outside the walls a haul road of beaten earth goes right round
      the tray, and a dump truck goes round it (constructionsiteLife.tsx):
      it is loaded by the excavator on the left, two buckets, drives
      round the near end, tips its load down the grate on the right
      and comes back round the far end. While it is away the excavator
      moves earth from one heap to another. A worker holds a paddle up
      as the truck comes and waves it on. Pallets of bricks, bags of
      cement, pipes, a cable drum, a skip, a road roller and concrete
      rings stand about (constructionsitePlace.ts says where
      everything is).

      No lettering and no numbers anywhere, and no machine is painted
      the way any real maker paints theirs: the excavator is teal, the
      truck coral and slate, the roller denim, the crane ochre.
    */
    structure: 'blockFormwork',
    meadow: '#7b6048', hill: '#69503b', mountain: '#94785a', cloud: null,
    floor: { a: '#34473f', b: '#23322d' },
    wall: { color: '#8d8c85', cap: '#73726c' },
    tower: { body: '#b8862e', roof: '#2f8a86' },
    jail: { platform: '#66655f', bars: '#4f7396' },
    // The round basin by the pads is a tub of wet concrete: there is no pond on a building site.
    retreat: { padA: '#d9d3c2', padB: '#c6bfab', post: '#98a1a9', canopy: '#b8862e', pool: '#8f9590' },
    sky: { sun: { color: '#fff4d2', size: 1.6 }, stars: false, body: null },
    props: [
      // The left: beyond the excavator, in the wide of the strip, bricks and cement.
      { kind: 'brickPallet', x: -3.8, z: -6.2, scale: 0.6 },
      { kind: 'cementBags', x: -3.8, z: -7.05, scale: 0.6 },
      // The right: the same place the other side, pipes and a cable drum.
      { kind: 'pipeStack', x: 3.8, z: -6.2, scale: 0.6 },
      { kind: 'cableDrum', x: 3.8, z: -7.05, scale: 0.72 },
      // Beyond the haul road, behind the site office: the road roller, the skip, the concrete rings, and more in the corners.
      { kind: 'pipeStack', x: -3.8, z: -9.05, scale: 0.85 },
      { kind: 'roadRoller', x: -1.95, z: -8.9, scale: 1.2 },
      { kind: 'siteSkip', x: 0.05, z: -8.9, scale: 0.9 },
      { kind: 'culvertRings', x: 2.0, z: -8.9, scale: 0.95 },
      { kind: 'brickPallet', x: 3.8, z: -9.05, scale: 0.85 },
    ],
    look: look(
      { kind: 'sandHeap', color: '#987846', roughness: 0.95, metalness: 0 },
      { kind: 'shoredDig', depths: '#4a3828', surface: '#5f7c8c', surfaceOpacity: 1, surfaceRoughness: 0.3,
        edge: '#a8824e', border: { kind: 'bank', color: '#a8824e' } },
      'dig', 'sand heap', 'Thunk! A dice fell in the dig!',
    ),
    // A bright working morning: a warm key, a cool sky in the shade.
    lighting: {
      hemisphere: { sky: '#eaf4fb', ground: '#7a7568', intensity: 1.0 },
      key: { position: [4, 12, 6], intensity: 2.4, color: '#fff3dc' },
      fill: { position: [-6, 8, -4], intensity: 0.7, color: '#d6e6f4' },
    },
  },
  galleon: {
    /*
      The Sunken Galleon, Season 9 of the pass, Reef & Deep (August 2027;
      built 24 Dec 2026). The main deck of a wrecked galleon on the
      seabed: weathered planks, green with algae, light rippling over
      them from far above. Hull timbers crusted with barnacles round the
      tray, weed streaming from the top, a ship's wheel on one far
      corner and a spilled treasure chest on the other. A brig for the
      jail, a hole in the deck for the pit and a heap of gold for the
      bump. Everything outside is open sea floor: ripples of sand, a
      cannon, an anchor, a barrel and a stump of mast against the
      wall, and two schools of fish going round (galleonLife.tsx).
      The retreat has a lifebuoy and a conch on its posts.

      Everything that stands in the strips stands against the hull, at
      x ±3.0 to ±3.1; the fish use the water between and beyond.
    */
    structure: 'barnacleHull',
    meadow: '#4d8f94', hill: '#3b7a82', mountain: '#d2c28e', cloud: null,
    floor: { a: '#8c7a5e', b: '#6a5b45' },
    wall: { color: '#4a3b2e', cap: '#6b5a44' },
    tower: { body: '#5a4632', roof: '#cfd2c4' },
    jail: { platform: '#4a3c30', bars: '#3a3a3c' },
    retreat: { padA: '#dccfb2', padB: '#c9ba96', post: '#4a3b2e', canopy: '#7fc2b8', pool: '#2f8f9a' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'wreckCannon', x: -3.05, z: -4.5, scale: 0.9 },
      { kind: 'wreckBarrel', x: -3.05, z: -2.0, scale: 0.85 },
      { kind: 'wreckChest', x: -3.05, z: 0.5, scale: 0.8 },
      { kind: 'wreckAnchor', x: -3.05, z: 2.9, scale: 0.95 },
      { kind: 'wreckBarrel', x: 3.05, z: -4.4, scale: 0.8 },
      { kind: 'wreckAnchor', x: 3.05, z: -2.1, scale: 0.85 },
      { kind: 'wreckCannon', x: 3.05, z: 0.3, scale: 0.9 },
      { kind: 'wreckChest', x: 3.05, z: 2.8, scale: 0.75 },
      { kind: 'mastStump', x: -2.4, z: -8.8, scale: 0.9 },
      { kind: 'wreckBarrel', x: -0.2, z: -9.0, scale: 0.8 },
      { kind: 'wreckAnchor', x: 2.3, z: -8.85, scale: 0.9 },
      { kind: 'mastStump', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'wreckCannon', x: 3.95, z: -9.15, scale: 0.9 },
    ],
    look: look(
      { kind: 'treasurePile', color: '#d9b04a', roughness: 0.45, metalness: 0.3 },
      { kind: 'brokenDeck', depths: '#020e14', surface: '#04202c', surfaceOpacity: 0.98, surfaceRoughness: 0.2,
        edge: '#2f7f8c', border: { kind: 'stone', color: '#5a4a38' } },
      'broken deck', 'treasure pile', 'Splash! A dice fell through the broken deck!',
    ),
    // Sea light: a cool green-blue from above, a paler shaft for the key.
    lighting: night('#7fc8d4', '#1f4f5a', '#e2f8f2'),
  },
  kelpforest: {
    /*
      The Kelp Forest, Season 9 of the pass, Reef & Deep (August 2027;
      built 24 Dec 2026). A sandy clearing among the kelp: rippled
      sand with pebbles and starfish, a low rock wall round it with
      kelp streaming from it, gold air bladders strung along the
      blades, a giant clam on one far corner and a cairn of starfish
      on the other. A fisher's net pen for the jail, a whirlpool in
      the sand for the pit and a reef of purple urchins for the bump.
      Silver fish go round outside the rocks and loose kelp turns in
      the far band (kelpforestLife.tsx).

      Everything that stands in the strips stands against the rocks, at
      x ±3.0 to ±3.1; the fish use the water between and beyond.
    */
    structure: 'kelpRocks',
    meadow: '#3f8a6a', hill: '#2f7658', mountain: '#7ab88a', cloud: null,
    floor: { a: '#c0b184', b: '#9d8f66' },
    wall: { color: '#4f5c44', cap: '#6f7f52' },
    tower: { body: '#5a6a58', roof: '#d8a8b4' },
    jail: { platform: '#5a4a38', bars: '#8a6a44' },
    retreat: { padA: '#e0d6b4', padB: '#cfc39a', post: '#5a4a38', canopy: '#7fb88a', pool: '#2f8f8a' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'kelpStalk', x: -3.05, z: -4.5, scale: 1.0 },
      { kind: 'seaUrchin', x: -3.05, z: -2.0, scale: 0.9 },
      { kind: 'starfishRock', x: -3.05, z: 0.5, scale: 0.9 },
      { kind: 'anemoneClump', x: -3.05, z: 2.9, scale: 0.85 },
      { kind: 'clamShell', x: 3.05, z: -4.4, scale: 0.8 },
      { kind: 'kelpStalk', x: 3.05, z: -2.1, scale: 0.9 },
      { kind: 'anemoneClump', x: 3.05, z: 0.3, scale: 0.9 },
      { kind: 'starfishRock', x: 3.05, z: 2.8, scale: 0.8 },
      { kind: 'kelpStalk', x: -2.4, z: -8.8, scale: 1.1 },
      { kind: 'seaUrchin', x: -0.2, z: -9.0, scale: 0.9 },
      { kind: 'anemoneClump', x: 2.3, z: -8.85, scale: 0.9 },
      { kind: 'kelpStalk', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'clamShell', x: 3.95, z: -9.15, scale: 0.85 },
    ],
    look: look(
      { kind: 'urchinReef', color: '#6f7f78', roughness: 0.95, metalness: 0 },
      { kind: 'kelpWhirl', depths: '#0a3a40', surface: '#3f9aa0', surfaceOpacity: 0.95, surfaceRoughness: 0.2,
        edge: '#d8f4ee', border: { kind: 'stone', color: '#8a8470' } },
      'whirlpool', 'spiny reef', 'Whoosh! A dice was swept into the whirlpool!',
    ),
    // Green water light from above, a warm bounce off the sand.
    lighting: night('#8fd8c0', '#3a6a50', '#effae6'),
  },
  clocktower: {
    /*
      The Clock Tower, Season 10 of the pass, Tick & Doodle (September
      2027; built 24 Dec 2026). The room behind a great clock face: an
      oak floor of long boards with brass rivets, oak walls banded in
      brass with a cog set into them here and there, a big cog on one
      far corner and a bell on the other. A brass cage for the jail, a
      gear shaft for the pit and a heap of loose cogs for the bump.
      Cogs, sparks, dust and pigeons go round outside (clocktowerLife.tsx).

      Everything that stands in the strips stands against the walls, at
      x ±3.0 to ±3.1.
    */
    structure: 'gearWall',
    meadow: '#8a7a5a', hill: '#6f5f44', mountain: '#b8a47a', cloud: null,
    floor: { a: '#9a7650', b: '#6a4a2e' },
    wall: { color: '#4a3220', cap: '#c8a45a' },
    tower: { body: '#6a4a2a', roof: '#c8a45a' },
    jail: { platform: '#4a3220', bars: '#c8a45a' },
    retreat: { padA: '#d8c9a0', padB: '#c6b688', post: '#4a3220', canopy: '#c8a45a', pool: '#6a8fa0' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'bigCog', x: -3.05, z: -4.5, scale: 1.0 },
      { kind: 'coilSpring', x: -3.05, z: -2.0, scale: 0.9 },
      { kind: 'pendulum', x: -3.05, z: 0.5, scale: 0.9 },
      { kind: 'smallBell', x: -3.05, z: 2.9, scale: 0.9 },
      { kind: 'gearStack', x: 3.05, z: -4.4, scale: 0.9 },
      { kind: 'bigCog', x: 3.05, z: -2.1, scale: 0.8 },
      { kind: 'smallBell', x: 3.05, z: 0.3, scale: 0.85 },
      { kind: 'coilSpring', x: 3.05, z: 2.8, scale: 0.8 },
      { kind: 'gearStack', x: -2.4, z: -8.8, scale: 1.0 },
      { kind: 'pendulum', x: -0.2, z: -9.0, scale: 0.9 },
      { kind: 'bigCog', x: 2.3, z: -8.85, scale: 0.9 },
      { kind: 'smallBell', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'gearStack', x: 3.95, z: -9.15, scale: 0.85 },
    ],
    look: look(
      { kind: 'cogHeap', color: '#8a6a3a', roughness: 0.55, metalness: 0.3 },
      { kind: 'gearShaft', depths: '#0a0806', surface: '#2a1f14', surfaceOpacity: 0.95, surfaceRoughness: 0.4,
        edge: '#e6d6a8', border: { kind: 'stone', color: '#c8a45a' } },
      'gear shaft', 'cog heap', 'Clang! A dice fell down the gear shaft!',
    ),
    // Warm lamp light from above, brass bouncing off the oak.
    lighting: night('#ffd98a', '#7a5a34', '#fff1d0'),
  },
  crayonvalley: {
    /*
      Crayon Valley, Season 10 of the pass, Tick & Doodle (September
      2027; built 24 Dec 2026). A valley drawn on paper: a cream page
      with pale crayon hatching and little drawn flowers, a fence of
      crayons standing round it, an open box of crayons on one far
      corner and a pot of paint on the other. A fence of tall coloured
      pencils for the jail, a spill of purple paint for the pit and a
      heap of pencil shavings for the bump. Paper birds, butterflies,
      leaves and sparkles go round outside (crayonvalleyLife.tsx).

      Everything that stands in the strips stands against the fence, at
      x ±3.0 to ±3.1.
    */
    structure: 'paperFence',
    meadow: '#8ad060', hill: '#6ab850', mountain: '#ffc0d0', cloud: null,
    floor: { a: '#f6efd8', b: '#d9cba4' },
    wall: { color: '#d9cba4', cap: '#f4ecd6' },
    tower: { body: '#e87aaa', roof: '#e0524a' },
    jail: { platform: '#d9cba4', bars: '#f2d64a' },
    retreat: { padA: '#fff4c8', padB: '#ffe9a0', post: '#8a5a34', canopy: '#e87aaa', pool: '#6ab8e8' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'bigCrayon', x: -3.05, z: -4.5, scale: 1.0 },
      { kind: 'paintPot', x: -3.05, z: -2.0, scale: 0.9 },
      { kind: 'scribbleTree', x: -3.05, z: 0.5, scale: 1.0 },
      { kind: 'paperHouse', x: -3.05, z: 2.9, scale: 0.9 },
      { kind: 'paperStar', x: 3.05, z: -4.4, scale: 1.0 },
      { kind: 'scribbleTree', x: 3.05, z: -2.1, scale: 0.9 },
      { kind: 'bigCrayon', x: 3.05, z: 0.3, scale: 0.9 },
      { kind: 'paperHouse', x: 3.05, z: 2.8, scale: 0.85 },
      { kind: 'paintPot', x: -2.4, z: -8.8, scale: 1.0 },
      { kind: 'paperStar', x: -0.2, z: -9.0, scale: 1.0 },
      { kind: 'scribbleTree', x: 2.3, z: -8.85, scale: 1.0 },
      { kind: 'paperHouse', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'bigCrayon', x: 3.95, z: -9.15, scale: 1.0 },
    ],
    look: look(
      { kind: 'shavingHeap', color: '#f2d64a', roughness: 0.8, metalness: 0 },
      { kind: 'paintSpill', depths: '#3a1458', surface: '#8a3fb8', surfaceOpacity: 0.97, surfaceRoughness: 0.15,
        edge: '#e8c8ff', border: { kind: 'stone', color: '#d9cba4' } },
      'paint spill', 'shaving heap', 'Splat! A dice slipped into the paint!',
    ),
    lighting: DAY,
  },
  pumpkinpatch: {
    /*
      The Pumpkin Patch, Season 11 of the pass, Harvest & Haunt (October
      2027; built 24 Dec 2026). A field on an autumn afternoon: dark
      tilled soil in rows with fallen leaves and little pumpkins on it,
      a split-rail fence round the tray with a pumpkin or an ear of corn
      on it here and there, a giant pumpkin on one far corner and a
      barrow of pumpkins on the other. A corn crib for the jail, a pit
      of pumpkin mush and a heap of little gourds for the bump. Leaves,
      crows, fireflies and moths go round outside (pumpkinpatchLife.tsx).

      Everything that stands in the strips stands against the fence, at
      x ±3.0 to ±3.1.
    */
    structure: 'railFence',
    meadow: '#c8a850', hill: '#a8883a', mountain: '#e8a060', cloud: null,
    floor: { a: '#7a5636', b: '#4e3420' },
    wall: { color: '#8a5a34', cap: '#a8743e' },
    tower: { body: '#a8743e', roof: '#e8872a' },
    jail: { platform: '#6a4a2a', bars: '#c8a050' },
    retreat: { padA: '#e8d0a0', padB: '#d8be88', post: '#6a4326', canopy: '#e8872a', pool: '#6a98b0' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'bigPumpkin', x: -3.05, z: -4.5, scale: 1.0 },
      { kind: 'cornStalk', x: -3.05, z: -2.0, scale: 1.0 },
      { kind: 'fieldBale', x: -3.05, z: 0.5, scale: 0.9 },
      { kind: 'fieldScarecrow', x: -3.05, z: 2.9, scale: 0.9 },
      { kind: 'squashVine', x: 3.05, z: -4.4, scale: 1.0 },
      { kind: 'bigPumpkin', x: 3.05, z: -2.1, scale: 0.8 },
      { kind: 'cornStalk', x: 3.05, z: 0.3, scale: 1.0 },
      { kind: 'fieldBale', x: 3.05, z: 2.8, scale: 0.85 },
      { kind: 'fieldScarecrow', x: -2.4, z: -8.8, scale: 1.0 },
      { kind: 'bigPumpkin', x: -0.2, z: -9.0, scale: 0.9 },
      { kind: 'cornStalk', x: 2.3, z: -8.85, scale: 1.1 },
      { kind: 'squashVine', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'fieldBale', x: 3.95, z: -9.15, scale: 1.0 },
    ],
    look: look(
      { kind: 'gourdHeap', color: '#c8661e', roughness: 0.8, metalness: 0 },
      { kind: 'mushPit', depths: '#5a2a0a', surface: '#d8741e', surfaceOpacity: 0.97, surfaceRoughness: 0.5,
        edge: '#f6c05a', border: { kind: 'stone', color: '#6a4326' } },
      'pumpkin mush', 'gourd heap', 'Squish! A dice fell into the pumpkin mush!',
    ),
    // Low gold sun, long warm light.
    lighting: night('#ffc878', '#6a4a2a', '#fff0d0'),
  },
  hauntedmanor: {
    /*
      The Haunted Manor, Season 11 of the pass, Harvest & Haunt (October
      2027; built 24 Dec 2026), the friendly kind. A hall by candlelight:
      a floor of dark and plum marble squares, purple stone walls with a
      candle on them here and there, a bubbling cauldron on one far
      corner and a stack of books with a candle on the other. An
      iron gate with a little bat on it for the jail, a pit of glowing
      green slime and a heap of wrapped sweets for the bump. Ghosts,
      bats, wisps and moths go round outside (hauntedmanorLife.tsx).

      Everything that stands in the strips stands against the walls, at
      x ±3.0 to ±3.1.
    */
    structure: 'manorStone',
    meadow: '#5a4a82', hill: '#463868', mountain: '#8a6ac0', cloud: null,
    floor: { a: '#5a4670', b: '#2e2442' },
    wall: { color: '#6a5a82', cap: '#8a7aa2' },
    tower: { body: '#6a5a82', roof: '#3a2a52' },
    jail: { platform: '#3a2e52', bars: '#5a5470' },
    retreat: { padA: '#a898c8', padB: '#8f7fb4', post: '#3a3446', canopy: '#8a5ac0', pool: '#4aa86a' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'candelabra', x: -3.05, z: -4.5, scale: 1.0 },
      { kind: 'bookStack', x: -3.05, z: -2.0, scale: 0.9 },
      { kind: 'manorCauldron', x: -3.05, z: 0.5, scale: 0.8 },
      { kind: 'jackLantern', x: -3.05, z: 2.9, scale: 0.9 },
      { kind: 'batFigure', x: 3.05, z: -4.4, scale: 1.0 },
      { kind: 'candelabra', x: 3.05, z: -2.1, scale: 0.9 },
      { kind: 'jackLantern', x: 3.05, z: 0.3, scale: 0.85 },
      { kind: 'bookStack', x: 3.05, z: 2.8, scale: 0.85 },
      { kind: 'manorCauldron', x: -2.4, z: -8.8, scale: 0.9 },
      { kind: 'batFigure', x: -0.2, z: -9.0, scale: 0.9 },
      { kind: 'candelabra', x: 2.3, z: -8.85, scale: 1.0 },
      { kind: 'jackLantern', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'bookStack', x: 3.95, z: -9.15, scale: 1.0 },
    ],
    look: look(
      { kind: 'treatHeap', color: '#6a4a8a', roughness: 0.7, metalness: 0 },
      { kind: 'slimePit', depths: '#0a3a14', surface: '#5ad04a', surfaceOpacity: 0.97, surfaceRoughness: 0.2,
        edge: '#d8ffb0', border: { kind: 'stone', color: '#6a5a82' } },
      'slime pit', 'treat heap', 'Splosh! A dice fell into the green slime!',
    ),
    // Violet moonlight, warm candles.
    lighting: night('#a88ae0', '#3a2a58', '#fff0d8'),
  },
  goldmine: {
    /*
      The Gold Mine, Season 12 of the pass, Frontier & Fortune (November
      2027; built 24 Dec 2026). A tunnel lit by lanterns: a packed-earth
      floor with a pair of rails and sleepers down it, flecks of gold in
      the dirt, rock walls braced with timber and a nugget in the rock
      here and there, a cart of gold on one far corner and a heap of ore
      buckets on the other. A timber stockade for the jail, a shaft for
      the pit and a heap of broken rock and nuggets for the bump. Bats,
      gold glints, dust and amber sparks go round outside
      (goldmineLife.tsx).

      Everything that stands in the strips stands against the walls, at
      x ±3.0 to ±3.1.
    */
    structure: 'mineBeams',
    meadow: '#7a6650', hill: '#5a4a3a', mountain: '#9a8466', cloud: null,
    floor: { a: '#a88458', b: '#6a5038' },
    wall: { color: '#6a5848', cap: '#7a5a36' },
    tower: { body: '#6a5848', roof: '#7a5a36' },
    jail: { platform: '#54402e', bars: '#7a5a36' },
    retreat: { padA: '#c8b088', padB: '#b89c70', post: '#5a4026', canopy: '#7a5a36', pool: '#e0b030' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'mineCart', x: -3.05, z: -4.5, scale: 1.0 },
      { kind: 'oreBucket', x: -3.05, z: -2.0, scale: 1.0 },
      { kind: 'pickAxe', x: -3.05, z: 0.5, scale: 1.0 },
      { kind: 'minerLamp', x: -3.05, z: 2.9, scale: 0.9 },
      { kind: 'amberCluster', x: 3.05, z: -4.4, scale: 1.0 },
      { kind: 'oreBucket', x: 3.05, z: -2.1, scale: 0.9 },
      { kind: 'minerLamp', x: 3.05, z: 0.3, scale: 0.9 },
      { kind: 'pickAxe', x: 3.05, z: 2.8, scale: 0.9 },
      { kind: 'mineCart', x: -2.4, z: -8.8, scale: 0.9 },
      { kind: 'amberCluster', x: -0.2, z: -9.0, scale: 1.0 },
      { kind: 'oreBucket', x: 2.3, z: -8.85, scale: 1.0 },
      { kind: 'minerLamp', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'mineCart', x: 3.95, z: -9.15, scale: 0.9 },
    ],
    look: look(
      { kind: 'oreHeap', color: '#6a5848', roughness: 0.9, metalness: 0 },
      { kind: 'mineShaft', depths: '#050403', surface: '#1a1410', surfaceOpacity: 0.97, surfaceRoughness: 0.5,
        edge: '#e0b030', border: { kind: 'stone', color: '#7a5a36' } },
      'mine shaft', 'rock heap', 'Clunk! A dice fell down the mine shaft!',
    ),
    // Lantern light: warm gold from above, rock-brown bounce.
    lighting: night('#ffd890', '#a08060', '#fff0c8'),
  },
  frontiertown: {
    /*
      Frontier Town, Season 12 of the pass, Frontier & Fortune
      (November 2027; built 24 Dec 2026). The main street of a dusty
      little town in the sun: a floor of packed dust with two wagon ruts
      down it and hoof prints, a hitching rail of weathered boards round
      it, a water trough and a cactus on one far corner and a barrel and
      a wagon wheel on the other. A sheriff's jail of iron bars with a
      silver star for the jail, a sinkhole for the pit and a heap of
      tumbleweeds for the bump. Tumbleweeds, hawks, dust and embers go
      round outside (frontiertownLife.tsx).

      Everything that stands in the strips stands against the rail, at
      x ±3.0 to ±3.1.
    */
    structure: 'hitchRail',
    meadow: '#e8c888', hill: '#d0a468', mountain: '#d89868', cloud: null,
    floor: { a: '#dcc08a', b: '#b8925a' },
    wall: { color: '#a07848', cap: '#c09860' },
    tower: { body: '#a07848', roof: '#7a5a34' },
    jail: { platform: '#8a6a44', bars: '#4a4a52' },
    retreat: { padA: '#f0dcae', padB: '#e0c890', post: '#7a5a34', canopy: '#c44a3a', pool: '#6ab0d0' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'saguaro', x: -3.05, z: -4.5, scale: 1.1 },
      { kind: 'woodBarrel', x: -3.05, z: -2.0, scale: 0.9 },
      { kind: 'hitchPost', x: -3.05, z: 0.5, scale: 0.9 },
      { kind: 'wagonWheel', x: -3.05, z: 2.9, scale: 0.9 },
      { kind: 'waterTrough', x: 3.05, z: -4.4, scale: 0.9 },
      { kind: 'saguaro', x: 3.05, z: -2.1, scale: 0.9 },
      { kind: 'woodBarrel', x: 3.05, z: 0.3, scale: 0.85 },
      { kind: 'hitchPost', x: 3.05, z: 2.8, scale: 0.85 },
      { kind: 'wagonWheel', x: -2.4, z: -8.8, scale: 1.0 },
      { kind: 'saguaro', x: -0.2, z: -9.0, scale: 1.0 },
      { kind: 'woodBarrel', x: 2.3, z: -8.85, scale: 0.95 },
      { kind: 'waterTrough', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'saguaro', x: 3.95, z: -9.15, scale: 0.9 },
    ],
    look: look(
      { kind: 'tumbleHeap', color: '#c8a868', roughness: 0.95, metalness: 0 },
      { kind: 'sinkhole', depths: '#2a1a0a', surface: '#8a6a3e', surfaceOpacity: 0.97, surfaceRoughness: 0.9,
        edge: '#f0d8a0', border: { kind: 'stone', color: '#a07848' } },
      'sinkhole', 'tumbleweed heap', 'Whoomp! A dice fell down the sinkhole!',
    ),
    lighting: DAY,
  },
  firesidelodge: {
    /*
      The Fireside Lodge, Season 13 of the pass, Fireside & Flurry
      (December 2027; built 24 Dec 2026). A log cabin on a snowy night:
      a plank floor with a woven rug down the middle, a wall of stacked
      logs with a string of lights, a stone fireplace on one far corner
      and an armchair with a blanket on the other. A gate of spindles
      for the jail, a pool of hot cocoa for the pit and a heap of
      blankets and cushions for the bump. Snowflakes, embers, robins
      and warm dust go round outside (firesidelodgeLife.tsx).

      Everything that stands in the strips stands against the wall, at
      x ±3.0 to ±3.1.
    */
    structure: 'logWall',
    meadow: '#5a3a2a', hill: '#4a2e22', mountain: '#6a4a38', cloud: null,
    floor: { a: '#b8845a', b: '#8a5a38' },
    wall: { color: '#8a5a34', cap: '#a87a4a' },
    tower: { body: '#8a5a34', roof: '#b04a3a' },
    jail: { platform: '#8a5a38', bars: '#d8b27a' },
    retreat: { padA: '#e8dcc8', padB: '#d8c8a8', post: '#6a4326', canopy: '#b04a3a', pool: '#6a3a22' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'firewoodRack', x: -3.05, z: -4.5, scale: 1.0 },
      { kind: 'cocoaMug', x: -3.05, z: -2.0, scale: 1.0 },
      { kind: 'cosyArmchair', x: -3.05, z: 0.5, scale: 0.9 },
      { kind: 'lodgeLamp', x: -3.05, z: 2.9, scale: 0.9 },
      { kind: 'woolBlanket', x: 3.05, z: -4.4, scale: 1.0 },
      { kind: 'cocoaMug', x: 3.05, z: -2.1, scale: 0.9 },
      { kind: 'lodgeLamp', x: 3.05, z: 0.3, scale: 0.9 },
      { kind: 'firewoodRack', x: 3.05, z: 2.8, scale: 0.9 },
      { kind: 'cosyArmchair', x: -2.4, z: -8.8, scale: 0.9 },
      { kind: 'lodgeLamp', x: -0.2, z: -9.0, scale: 1.0 },
      { kind: 'woolBlanket', x: 2.3, z: -8.85, scale: 1.0 },
      { kind: 'firewoodRack', x: -3.95, z: -9.15, scale: 1.0 },
      { kind: 'cosyArmchair', x: 3.95, z: -9.15, scale: 0.9 },
    ],
    look: look(
      { kind: 'blanketHeap', color: '#b04a3a', roughness: 0.95, metalness: 0 },
      { kind: 'cocoaPool', depths: '#2a140a', surface: '#6a3a22', surfaceOpacity: 0.97, surfaceRoughness: 0.35,
        edge: '#fff4e4', border: { kind: 'stone', color: '#8a8078' } },
      'cocoa pool', 'blanket heap', 'Glug! A dice fell in the hot cocoa!',
    ),
    // Firelight: warm orange from the hearth, soft cream bounce.
    lighting: night('#ffb070', '#8a6048', '#ffe0b0'),
  },
  skislope: {
    /*
      The Ski Slope, Season 13 of the pass, Fireside & Flurry (December
      2027; built 24 Dec 2026). A bright day on the mountain: a snowy
      floor with ski tracks down it, a safety fence of orange netting
      on poles with a flag now and then, a snowy pine on one far corner
      and a red sled on the other. A cage of upright skis for the jail,
      a crevasse for the pit and a snow mogul for the bump. Snowflakes,
      snow birds, sparkles and powder go round outside
      (skislopeLife.tsx).

      Everything that stands in the strips stands against the fence, at
      x ±3.0 to ±3.1.
    */
    structure: 'slopeFence',
    meadow: '#eef4fb', hill: '#d4e2f2', mountain: '#9ab4d4', cloud: null,
    floor: { a: '#e4f0fc', b: '#8fb4de' },
    wall: { color: '#f07a2a', cap: '#d8d8e0' },
    tower: { body: '#f07a2a', roof: '#3a8ad8' },
    jail: { platform: '#c8d8ec', bars: '#3a8ad8' },
    retreat: { padA: '#e8f0fa', padB: '#d4e2f2', post: '#6a6a74', canopy: '#3a8ad8', pool: '#7ac0e8' },
    sky: { sun: null, stars: false, body: null },
    props: [
      { kind: 'snowPine', x: -3.05, z: -4.5, scale: 1.1 },
      { kind: 'skiPair', x: -3.05, z: -2.0, scale: 1.0 },
      { kind: 'slopeFlag', x: -3.05, z: 0.5, scale: 1.0 },
      { kind: 'snowDrift', x: -3.05, z: 2.9, scale: 0.9 },
      { kind: 'sledProp', x: 3.05, z: -4.4, scale: 1.0 },
      { kind: 'skiPair', x: 3.05, z: -2.1, scale: 0.95 },
      { kind: 'slopeFlag', x: 3.05, z: 0.3, scale: 1.0 },
      { kind: 'snowPine', x: 3.05, z: 2.8, scale: 0.9 },
      { kind: 'snowDrift', x: -2.4, z: -8.8, scale: 1.0 },
      { kind: 'snowPine', x: -0.2, z: -9.0, scale: 1.1 },
      { kind: 'skiPair', x: 2.3, z: -8.85, scale: 1.0 },
      { kind: 'snowPine', x: -3.95, z: -9.15, scale: 1.1 },
      { kind: 'sledProp', x: 3.95, z: -9.15, scale: 0.9 },
    ],
    look: look(
      { kind: 'mogulBump', color: '#f4f8ff', roughness: 0.7, metalness: 0 },
      { kind: 'iceCrevasse', depths: '#0a1a3a', surface: '#2a5a9a', surfaceOpacity: 0.97, surfaceRoughness: 0.2,
        edge: '#cfeaff', border: { kind: 'stone', color: '#b8d4ee' } },
      'crevasse', 'snow mogul', 'Whoosh! A dice slid down the crevasse!',
    ),
    lighting: DAY,
  },
};

/**
 * Registry metadata for each themed arena: what it is called, how the
 * picker abbreviates it, the letterbox sky behind the canvas, and how it
 * is OBTAINED — exactly one of `tier` (a trophy-ladder unlock id) or
 * `price` (coins, bought in the Store), mirroring the rule dice skins
 * already follow.
 *
 * The split is David's ask: "some being purchasable with coins and some
 * being obtained with trophies." Ladder arenas are the grand vistas that
 * mark progress — snow to desert to the moon. Store arenas are the fun
 * ones a pocket of coins should be able to reach on any afternoon.
 *
 * The prices climb by a widening step — 25, then 50, then 75 and on to
 * 525, now there are twenty-two — rather than the flat 200 they used to,
 * which made the shelf read as a list rather than a ladder. David,
 * 26 Aug 2026: prices should "make sense scaling up higher and higher."
 * The dearest sit far above the dice deliberately: a battlefield is a
 * bigger thing to own than a die, and the dearest arena is about a
 * hundred Hard wins against the dearest die's thirty-three.
 */
export interface ThemedArenaMeta {
  name: string;
  short: string;
  skyColor: string;
  tier?: string;
  price?: number;
  /** Won on the season pass, and available no other way (seasonPass.ts). */
  pass?: true;
  /**
   * Bought with real money and available no other way (products.ts).
   * Owned through the purchase record, so Restore brings it back.
   */
  paid?: true;
}

export const THEMED_ARENA_META: Record<ThemedArenaId, ThemedArenaMeta> = {
  // Trophy ladder, in climbing order. Tier thresholds live in progress.ts.
  desert: { name: 'Desert Dunes', short: 'Desert', skyColor: '#ffe8b0', tier: 'desert-arena' },
  autumn: { name: 'Autumn Woods', short: 'Autumn', skyColor: '#d8e2ea', tier: 'autumn-arena' },
  aurora: { name: 'Frozen Lights', short: 'Aurora', skyColor: '#16394a', tier: 'aurora-arena' },
  cavern: { name: 'Crystal Cavern', short: 'Cavern', skyColor: '#3a2552', tier: 'cavern-arena' },
  sky: { name: 'Sky Kingdom', short: 'Sky', skyColor: '#7fc4f0', tier: 'sky-arena' },
  moon: { name: 'Moon Base', short: 'Moon', skyColor: '#0a0c16', tier: 'moon-arena' },

  // Won on the season pass only — moved off the ladder on 30 Sep 2026.
  snow: { name: 'Snowy Hollow', short: 'Snow', skyColor: '#b6dbf2', pass: true },
  volcano: { name: 'Volcano Rim', short: 'Volcano', skyColor: '#5c2430', pass: true },

  // Bought with coins, cheapest first: in Today's Six on its day, or
  // from a Mystery Box. Raised with the dice on 14 Dec 2026 (900-3,350
  // before): Common +40%, Rare +45%, Epic +50%, Legendary +60%, give or
  // take a little so each step up is still wider than the one below.
  // Repriced the same day when Mini Golf, Campsite, Treehouse and
  // Speedway (further down this list) joined the shelf: twelve rungs
  // cannot widen at every step where eight did, so Treasure Beach, Candy
  // Meadow and Glow Glade came down a little (1,550, 1,900, 2,350) and
  // Coral Reef and Rooftop City went up (3,550, 4,300). No battlefield
  // costs what a dice costs either. tests/screen.test.ts, shop.test.ts.
  // Repriced again that night when ten more joined (Aquarium to
  // Construction Site, at the foot of this list): twenty-two rungs, each
  // step wider than the last and every price a 25, cannot start at 1,250
  // and stop short of 7,025, so the steps are the smallest there are
  // (25, 50, 75 ... 525) and all eleven above Sunny Farm moved. Glow
  // Glade is Common now, Pirate Cove Epic, Speedway and Rooftop City
  // Legendary. docs/mystery-boxes.md, "Thirty-one more".
  farm: { name: 'Sunny Farm', short: 'Farm', skyColor: '#bfe0f5', price: 1250 },
  beach: { name: 'Treasure Beach', short: 'Beach', skyColor: '#8fd8f0', price: 1325 },
  candy: { name: 'Candy Meadow', short: 'Candy', skyColor: '#ffabd6', price: 1400 },
  glade: { name: 'Glow Glade', short: 'Glade', skyColor: '#1d4450', price: 1950 },
  cove: { name: 'Pirate Cove', short: 'Cove', skyColor: '#a8c9d8', price: 3175 },
  reef: { name: 'Coral Reef', short: 'Reef', skyColor: '#0e4e5c', price: 4100 },
  city: { name: 'Rooftop City', short: 'City', skyColor: '#2e3352', price: 5125 },
  toybox: { name: 'Toy Room', short: 'Toys', skyColor: '#f2e2c4', price: 5400 },
  // Bought with real money only: $2.99, the `dino_valley` product.
  dino: { name: 'Dino Valley', short: 'Dino', skyColor: '#cfe8c0', paid: true },

  // Season 2 of the pass, Sun & Moon (21 Oct 2026): won on the pass only.
  suntemple: { name: 'Sun Temple', short: 'Temple', skyColor: '#ffd9a0', pass: true },
  moongarden: { name: 'Moon Garden', short: 'Garden', skyColor: '#1c2252', pass: true },
  // Season 1 of the pass, Sugar & Snow (October to December 2026; built 8 Nov): won on the pass only.
  gingerbread: { name: 'Gingerbread Village', short: 'Village', skyColor: '#cfe4f2', pass: true },
  twinklemarket: { name: 'Twinkle Market', short: 'Market', skyColor: '#1a2448', pass: true },
  // Season 5 of the pass, Wind & Wings (April 2027; built 11 Dec 2026): won on the pass only.
  butterflyhouse: { name: 'Butterfly House', short: 'Butterflies', skyColor: '#d8eee0', pass: true },
  // Season 3 of the pass, Rumble & Rain (built 11 Dec 2026): won on the pass only.
  lighthouse: { name: 'Lighthouse Point', short: 'Lighthouse', skyColor: '#4a5a6e', pass: true },
  rainforest: { name: 'Rainforest Falls', short: 'Rainforest', skyColor: '#7ea88a', pass: true },
  // Season 6 of the pass, Bamboo & Blossom (May 2027; built 11 Dec 2026): won on the pass only.
  pandagrove: { name: 'Panda Grove', short: 'Pandas', skyColor: '#cfe8d8', pass: true },
  lotuspond: { name: 'Lotus Pond', short: 'Lotus', skyColor: '#f0d8c8', pass: true },
  // Season 4 of the pass, Shield & Scale (March 2027; built 11 Dec 2026): won on the pass only.
  joust: { name: 'Jousting Field', short: 'Joust', skyColor: '#a8d0f0', pass: true },
  // Season 4 of the pass, Shield & Scale (March 2027; built 13 Dec 2026): won on the pass only, the season's big prize.
  dragonpeak: { name: "Dragon's Peak", short: 'Peak', skyColor: '#e8a878', pass: true },
  // Season 5 of the pass, Wind & Wings (April 2027; built 13 Dec 2026): won on the pass only.
  kitehill: { name: 'Kite Hill', short: 'Kites', skyColor: '#8fcff5', pass: true },
  // Season 8 of the pass, Big Top & Boardwalk (July 2027; built 13 Dec 2026): won on the pass only.
  bigtop: { name: 'Big Top', short: 'Circus', skyColor: '#2a1e3a', pass: true },
  // Season 8 of the pass, Big Top & Boardwalk (July 2027; built 13 Dec 2026): won on the pass only, the season's big prize.
  seasidefair: { name: 'Seaside Fair', short: 'Fair', skyColor: '#9ad4f5', pass: true },
  // Bought in the Store with coins (built 14 Dec 2026): a toy race track on race day.
  speedway: { name: 'Speedway', short: 'Speedway', skyColor: '#a4d6f2', price: 4600 },
  // Bought in the Store with coins (built 14 Dec 2026): a clubhouse high in a big oak.
  treehouse: { name: 'Treehouse', short: 'Treehouse', skyColor: '#a9d8ee', price: 3850 },
  // Bought in the Store with coins (built 14 Dec 2026): a family campsite by a lake at dusk.
  campsite: { name: 'Campsite', short: 'Camp', skyColor: '#7f7fb8', price: 2550 },
  // Bought in the Store with coins (built 14 Dec 2026): a cheerful crazy-golf course.
  minigolf: { name: 'Mini Golf', short: 'Golf', skyColor: '#a6daf2', price: 1625 },
  // Bought in the Store with coins (built 14 Dec 2026): the walk-through hall of an aquarium, its walls the tanks.
  aquarium: { name: 'Aquarium', short: 'Aquarium', skyColor: '#1d5f7c', price: 2350 },
  // Bought in the Store with coins (built 14 Dec 2026): a corner bakery, the board its work counter.
  bakery: { name: 'Bakery', short: 'Bakery', skyColor: '#f0dcc0', price: 1500 },
  // Bought in the Store with coins (built 14 Dec 2026): a small-town railway station, the board its platform.
  trainstation: { name: 'Train Station', short: 'Station', skyColor: '#a8d8f0', price: 2950 },
  // Bought in the Store with coins (built 14 Dec 2026): a sunny neighborhood skate park, the board the floor of its bowl.
  skatepark: { name: 'Skate Park', short: 'Skate', skyColor: '#9fd4f2', price: 1775 },
  // Bought in the Store with coins (built 14 Dec 2026): a retro family bowling alley, the board its approach floor.
  bowlingalley: { name: 'Bowling Alley', short: 'Bowling', skyColor: '#4a2236', price: 3625 },
  // Bought in the Store with coins (built 14 Dec 2026): a retro game arcade, the board the carpet in the middle of it.
  arcade: { name: 'Arcade', short: 'Arcade', skyColor: '#2b2550', price: 4350 },
  // Bought in the Store with coins (built 14 Dec 2026): the heart of a hedge maze, the board the paved court at its center.
  hedgemaze: { name: 'Hedge Maze', short: 'Maze', skyColor: '#f2d9a6', price: 2150 },
  // Bought in the Store with coins (built 14 Dec 2026): a sunny backyard pool, the board its tiled basin with the water all around it.
  swimmingpool: { name: 'Swimming Pool', short: 'Pool', skyColor: '#8fd3ee', price: 2750 },
  // Bought in the Store with coins (built 14 Dec 2026): a family skating rink at night, the board its ice.
  icerink: { name: 'Ice Rink', short: 'Rink', skyColor: '#232a5c', price: 4850 },
  // Bought in the Store with coins (built 14 Dec 2026): a picture-book building site, the board a freshly poured slab with the plan chalked on it.
  constructionsite: { name: 'Construction Site', short: 'Site', skyColor: '#a6d4ee', price: 3400 },
  // Season 9 of the pass, Reef & Deep (August 2027; built 24 Dec 2026): won on the pass only.
  galleon: { name: 'Sunken Galleon', short: 'Galleon', skyColor: '#1f6f86', pass: true },
  // Season 9 of the pass, Reef & Deep (August 2027; built 24 Dec 2026): won on the pass only.
  kelpforest: { name: 'Kelp Forest', short: 'Kelp', skyColor: '#2a8a7a', pass: true },
  // Season 10 of the pass, Tick & Doodle (September 2027; built 24 Dec 2026): won on the pass only.
  clocktower: { name: 'Clock Tower', short: 'Clock', skyColor: '#d8c28a', pass: true },
  // Season 10 of the pass, Tick & Doodle (September 2027; built 24 Dec 2026): won on the pass only.
  crayonvalley: { name: 'Crayon Valley', short: 'Crayon', skyColor: '#bfe6ff', pass: true },
  // Season 11 of the pass, Harvest & Haunt (October 2027; built 24 Dec 2026): won on the pass only.
  pumpkinpatch: { name: 'Pumpkin Patch', short: 'Pumpkins', skyColor: '#f2b66a', pass: true },
  // Season 11 of the pass, Harvest & Haunt (October 2027; built 24 Dec 2026): won on the pass only.
  hauntedmanor: { name: 'Haunted Manor', short: 'Manor', skyColor: '#4a3a72', pass: true },
  // Season 12 of the pass, Frontier & Fortune (November 2027; built 24 Dec 2026): won on the pass only.
  goldmine: { name: 'Gold Mine', short: 'Mine', skyColor: '#4a3a2c', pass: true },
  // Season 12 of the pass, Frontier & Fortune (November 2027; built 24 Dec 2026): won on the pass only.
  frontiertown: { name: 'Frontier Town', short: 'Frontier', skyColor: '#8ad0f0', pass: true },
  // Season 13 of the pass, Fireside & Flurry (December 2027; built 24 Dec 2026): won on the pass only.
  firesidelodge: { name: 'Fireside Lodge', short: 'Lodge', skyColor: '#3a2a2a', pass: true },
  // Season 13 of the pass, Fireside & Flurry (December 2027; built 24 Dec 2026): won on the pass only.
  skislope: { name: 'Ski Slope', short: 'Slope', skyColor: '#a8d8f8', pass: true },
};
