import type { ThemedArenaId } from './themeData';

/**
 * What each battlefield's jail is — one kind per board, no two alike.
 *
 * The board redesign (docs/board-redesign.md, 18 Oct 2026) found the jail
 * was "essentially the same thin dark railing" on all twenty boards: nine
 * bars behind the far wall of a coral reef and a rooftop alike. The rule
 * for every board is that you can tell which one it is with the colour
 * turned off, and the jail is one of the four big pieces that has to
 * carry that.
 *
 * Keyed by ARENA ID, deliberately not by `ArenaTheme.structure`. The
 * structure says what the WALLS are built of, and walls get rebuilt —
 * two boards were being given new wall structures in the same week this
 * was written. A jail that followed the walls would change shape every
 * time somebody retiled a wall, and two boards that came to share a wall
 * kind would quietly start sharing a jail too.
 *
 * This file is free of React and three.js so the test suite can check
 * that every board has one and that none of them repeat.
 */
export type JailKind =
  | 'portcullis'    // castle: stone gatehouse, iron portcullis with spikes
  | 'stockade'      // sunset castle: pointed log palisade, plank gate, two torches
  | 'bambooCage'    // jungle: bamboo poles, vine knots, leaves
  | 'forceField'    // space: emitter frame, shimmering field, glowing bars
  | 'adobeHut'      // desert: mud wall, flat roof on vigas, timber-barred windows
  | 'logCabin'      // autumn: stacked logs, cut ends, shingled roof
  | 'icicleCage'    // frozen lights: ice beams hung with icicles
  | 'crystalCage'   // crystal cavern: glowing violet and teal shards
  | 'birdcage'      // sky kingdom: gold wire dome, ring on top
  | 'airlockPod'    // moon base: ribbed hull shell, round hatch, portholes
  | 'igloo'         // snowy hollow: cut-away snow-block dome
  | 'obsidianCage'  // volcano: black glassy bars, embers at their feet
  | 'chickenCoop'   // farm: red coop, white trim, chicken wire, ramp
  | 'treasureChest' // beach: wooden chest, gold bands, domed lid open
  | 'gingerbread'   // candy: gingerbread house, icing, gumdrops, candy canes
  | 'willowCage'    // glow glade: woven roots, glowing spores
  | 'brig'          // pirate cove: plank bulkhead, iron bars, swinging lantern
  | 'giantClam'     // coral reef: open clam, pearl
  | 'fireEscape'    // rooftop city: brick wall, lit windows, railing, grating
  | 'toyChest'      // toy room: painted chest, flat lid, blocks and a ball
  | 'boneCage'      // dino valley: bars of bone with knobbed ends, a horned skull
  | 'sunShrine'     // sun temple: sandstone pillars, a carved lintel with a gold sun, braziers
  | 'toriiGate'     // moon garden: a torii gate over a bamboo fence, paper lanterns swinging
  | 'biscuitPen'    // gingerbread village: a biscuit pen behind candy-stick bars, iced, gumdrops
  | 'marketStall'   // twinkle market: a stall with a striped awning, wooden bars, a lantern swinging
  | 'flowerStand'   // butterfly house: a white wire flower stand shaped like a bird cage, pots of flowers on its tiers
  | 'lobsterPot'    // lighthouse point: a giant lobster pot on a rock, bent hoops and netting, a float on a line
  | 'vineCage'      // rainforest falls: living vines woven over a mossy slab between two buttress roots, a bloom or two, a loop swinging
  | 'groveCage'     // panda grove: a lattice of crossed green bamboo tied with dark rope, a thatched ridge along its top, a bamboo wind chime swinging
  | 'lanternCage'   // lotus pond: a barrel-vaulted cage of red lacquer ribs on a pier, glowing paper between them, lanterns and tassels swinging
  | 'woodenStocks'  // jousting field: a wooden stocks frame across the back, bunting strung between its posts, a bucket of sponges
  | 'quartzCage'    // dragon's peak: a cage of pale quartz, six-sided columns for bars grown out of a rocky sill, coins and a crown left on it
  | 'picnicBasket'  // kite hill: a wicker picnic hamper, its lid propped open behind as the bars, leather straps, a checked cloth over the front
  | 'circusWagon'   // big top: an empty circus wagon, gilded bars along the back under a scalloped roof board, big spoked wheels, its barred door standing open and swinging
  | 'pitGarage'     // speedway: the pit garage, three roller doors along the back under a striped fascia, one of them rolling up and down, tire stacks and a tool chest at the ends
  | 'coconutShy'    // seaside fair: the coconut shy, a striped canvas back under a scalloped awning, coconuts on their cups along the back, a tub of wooden balls, one coconut rocking
  | 'clubCubby'     // treehouse: the club's cubby, a back wall of mismatched painted planks under a shingled eave, a round window, the club's acorn badge on a board, a plank door at one end swinging on its hinges, jam-jar lanterns
  | 'camperVan'     // campsite: the family's camper van parked along the back, teal below and cream above, lit windows, a roof that pops up and down, a striped awning rolled out, firewood and a lantern at the ends
  | 'clubKiosk'     // mini golf: the clubhouse kiosk, a weatherboard back wall under a shingled roof with a striped awning over the scorecard hatch, shutters folded back, putters in a rack at one end and a basket of balls at the other, a round sign swinging on its bracket
  | 'viewingTank'   // aquarium: the big viewing window, a tank the width of the pen behind steel mullions with sand, coral and sea grass along its bed and a friendly octopus bobbing in it, a diver's helmet on a plinth at one end and a treasure chest at the other
  | 'breadBasket'   // bakery: a big wicker bread basket, a gingham cloth in the bottom of it, a woven back with a plaited rim, the handle arching over, baguettes stood against the weave, a brass bell hung from the handle and swinging
  | 'ticketOffice'  // train station: the ticket office, a cream weatherboard front with two ticket windows under a striped canopy on iron columns, a clock in its gable whose hand goes round
  | 'skateHut'      // skate park: the skate hut, a seafoam weatherboard kiosk with its steel shutter rolled half up over the counter, a rack of boards one side and a shelf of helmets the other, a giant skateboard for a sign on its roof and a wheel turning on a post
  | 'shoeCounter'   // bowling alley: the shoe counter, a wall of cubbyholes with a pair of two-tone shoes in most of them, more pairs on the shelf above, a low counter at each end, a chrome foot rail, and a mirror ball turning over the middle
  | 'prizeCounter'  // arcade: the prize counter, two shelves of soft toys stepped one behind the other, lamps along the top that swell and fade by turns, a low counter at each end with a cup of tokens on one and the big roll of tickets turning on the other
  | 'gardenGazebo'  // hedge maze: the garden gazebo, a screen of cream lattice before a clipped hedge with roses climbing it, a copper dome over the middle of it, low lattice rails down the ends and a basket of flowers hung in it that swings
  | 'skateRental'   // ice rink: the skate rental booth, a plum board wall hung with two rows of skates on pegs, pairs of every color, a wooden counter under them with a bell on it, benches of rubber matting at each end and a big skate for a sign that swings from a bracket
  | 'cabanaRow'     // swimming pool: a row of changing cabanas, striped canvas in coral and cream under peaked roofs with a scalloped edge, a towel line strung between two posts and swaying, a lifebuoy hung on each end
  | 'siteOffice'    // construction site: the site office, a portable cabin seen from the front and above, its ribbed roof with a hatch, two hard hats and a breathing lamp on it, a window with a blind, a door and a row of hats on pegs, a steel stair at one end and a rack of plans at the other
  | 'brigCell'   // sunken galleon: the ship's brig, a cell of barnacled planks and iron bars with a lit porthole in the back wall and a lantern swinging in its own bubble of light
  | 'netPen'   // kelp forest: a fisher's net pen, driftwood posts with a net hung across the back and down the sides, glass floats along the top and a little lantern fish swinging
  | 'clockCage'   // clock tower: a brass-barred cage with a clock face on the back wall and a pendulum swinging at the front corner
  | 'pencilCup'   // crayon valley: a fence of tall coloured pencils, pointed ends up, round a paper floor, with a paper star on a string swinging at the front corner
  | 'cornCrib'   // pumpkin patch: a slatted wooden corn crib with ears of corn hanging in it and a lit jack-o'-lantern swinging at the front corner
  | 'manorGate'   // haunted manor: a wrought-iron gate of spiked bars with a little bat on the top rail and a candle lantern swinging at the front corner
  | 'mineCell'   // gold mine: a timber stockade of upright logs across a rock wall, a pickaxe leaning on it and a lantern swinging at the front corner
  | 'sheriffCell'   // frontier town: a sheriff's jail of iron bars across a plank wall with a silver star on it and a lantern swinging at the front corner
  | 'spindleGate'   // fireside lodge: a gate of turned wooden spindles across a log wall, with a woolly stocking swinging at the front corner
  | 'skiRackCage'   // ski slope: a cage made from rows of upright skis in bright colours with a rail on top and a pennant fluttering at the front corner
  // New members go ABOVE this comment, one per line, so six seasons can
  // be built side by side and merge cleanly. The ; stays on its own line.
  ;

/** Every board in the registry: the sixteen themed ones and the four originals. */
export type JailArenaId = ThemedArenaId | 'castle' | 'castleSunset' | 'jungle' | 'space';

export const ARENA_JAILS: Record<JailArenaId, JailKind> = {
  castle: 'portcullis',
  castleSunset: 'stockade',
  jungle: 'bambooCage',
  space: 'forceField',
  desert: 'adobeHut',
  autumn: 'logCabin',
  aurora: 'icicleCage',
  cavern: 'crystalCage',
  sky: 'birdcage',
  moon: 'airlockPod',
  snow: 'igloo',
  volcano: 'obsidianCage',
  farm: 'chickenCoop',
  beach: 'treasureChest',
  candy: 'gingerbread',
  glade: 'willowCage',
  cove: 'brig',
  reef: 'giantClam',
  city: 'fireEscape',
  toybox: 'toyChest',
  dino: 'boneCage',
  // Season 2 of the pass, Sun & Moon (21 Oct 2026).
  suntemple: 'sunShrine',
  moongarden: 'toriiGate',
  // Season 1 of the pass, Sugar & Snow (8 Nov 2026).
  gingerbread: 'biscuitPen',
  twinklemarket: 'marketStall',
  butterflyhouse: 'flowerStand',
  lighthouse: 'lobsterPot',
  rainforest: 'vineCage',
  pandagrove: 'groveCage',
  lotuspond: 'lanternCage',
  joust: 'woodenStocks',
  dragonpeak: 'quartzCage',
  kitehill: 'picnicBasket',
  bigtop: 'circusWagon',
  seasidefair: 'coconutShy',
  speedway: 'pitGarage',
  treehouse: 'clubCubby',
  campsite: 'camperVan',
  minigolf: 'clubKiosk',
  aquarium: 'viewingTank',
  bakery: 'breadBasket',
  trainstation: 'ticketOffice',
  skatepark: 'skateHut',
  bowlingalley: 'shoeCounter',
  arcade: 'prizeCounter',
  icerink: 'skateRental',
  hedgemaze: 'gardenGazebo',
  swimmingpool: 'cabanaRow',
  constructionsite: 'siteOffice',
  skislope: 'skiRackCage',
  firesidelodge: 'spindleGate',
  frontiertown: 'sheriffCell',
  goldmine: 'mineCell',
  hauntedmanor: 'manorGate',
  pumpkinpatch: 'cornCrib',
  crayonvalley: 'pencilCup',
  clocktower: 'clockCage',
  kelpforest: 'netPen',
  galleon: 'brigCell',
};
