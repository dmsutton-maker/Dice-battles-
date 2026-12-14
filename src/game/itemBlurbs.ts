import type { ArenaId } from '../arena/arenas';

/**
 * One short line about every die and every battlefield, shown under its
 * name when it is opened to look at.
 *
 * David, 20 Oct 2026: "Shorten and simplify the descriptions of
 * everything. Add short descriptions of all the dice and arenas." Before
 * this every die said the same sentence about shells and face colours,
 * and every battlefield the same one about the view.
 *
 * Kept short on purpose: the line sits under the name in a two-line
 * space over the live board, and is read by five-year-olds and
 * grandparents alike. `tests/itemBlurbs.test.ts` holds every one to
 * BLURB_MAX characters and checks no die or battlefield is missing.
 */
export const BLURB_MAX = 44;

export const DIE_BLURBS: Record<string, string> = {
  ivory: 'Plain white. The classic.',
  gold: 'Shiny gold.',
  mint: 'Soft mint green.',
  bubblegum: 'Bubblegum pink.',
  midnight: 'Deep midnight blue.',
  zebra: 'Black and white stripes.',
  bubbles: 'Pale blue, full of bubbles.',
  starry: 'A night sky full of stars.',
  timber: 'Polished wood grain.',
  frost: 'Icy frost patterns.',
  marble: 'White marble with gray veins.',
  granite: 'Speckled gray stone.',
  silver: 'Shiny silver.',
  ruby: 'Deep red, like a jewel.',
  ocean: 'Waves that roll, and a splash when it lands.',
  lavender: 'Soft purple lavender.',
  slate: 'Dark gray slate.',
  blossom: 'Pink blossom petals.',
  copper: 'Shiny copper.',
  paws: 'Paw prints all over.',
  cow: 'Black and white cow patches.',
  bee: 'Bumblebee stripes.',
  turtle: 'A turtle shell.',
  fish: 'Fish swimming all around it.',
  snake: 'Snakeskin scales.',
  leopard: 'Big rosettes on bright gold fur.',
  tiger: 'Big stripes on orange fur.',
  giraffe: 'Giraffe patches.',
  peacock: 'Peacock feathers.',
  golf: 'A dimpled golf ball.',
  tennis: 'A fuzzy tennis ball.',
  baseball: 'A baseball with red stitches.',
  soccer: 'A soccer ball.',
  basketball: 'A basketball.',
  football: 'A football with white laces.',
  bowling: 'A shiny bowling ball.',
  volleyball: 'A volleyball.',
  cookie: 'A chocolate chip cookie.',
  candycane: 'Red and white candy cane.',
  lemon: 'Lemon slices.',
  chocolate: 'A bar of chocolate.',
  strawberry: 'A juicy strawberry.',
  honeycomb: 'Golden honeycomb.',
  waffles: 'Chicken and waffles.',
  watermelon: 'A striped watermelon.',
  pizza: 'Pizza on every side.',
  donut: 'Pink frosting and rainbow sprinkles.',
  denim: 'Blue jeans.',
  camo: 'Green camouflage.',
  tartan: 'Red plaid.',
  circuit: 'A glowing circuit board.',
  rainbow: 'A rainbow wrapped around it.',
  galaxy: 'Swirling purple galaxies.',
  fire: 'Glowing embers that burst into flame.',
  ice: 'Clear ice that leaves frost behind.',
  sun: 'Blazing gold, with a sunburst on landing.',
  moon: 'A silver moon and stars in the night.',
  gingerbread: 'Iced gingerbread, with a puff of sugar.',
  snowglobe: 'A snow globe village, shaken every roll.',
  thunder: 'Storm clouds with crackling lightning.',
  butterfly: 'Butterfly wings, and two fly away.',
  bamboo: 'Bamboo stalks and spinning leaves.',
  raindrop: 'Raindrops on glass, with a splash.',
  lotus: 'Lotus petals that bloom where it lands.',
  knight: 'Shining armor with a golden crest.',
  dragon: 'Shimmering scales and a puff of smoke.',
  kite: 'Kite panels with fluttering ribbons.',
  circus: 'Circus stripes and a confetti pop.',
  carousel: 'Carousel lights that chase as it rolls.',
  ladybug: 'Red wings, black spots, good luck.',
  dalmatian: 'A white coat with a hundred and one spots.',
  panda: 'Black and white, with bamboo for lunch.',
  cactus: 'Prickly ribs with a pink flower on top.',
  checkered: 'The race flag, waving at the finish.',
  sprinkles: 'Swirled frosting with sprinkles on top.',
  popcorn: 'A striped box spilling over with popcorn.',
  sushi: 'Rice, seaweed, salmon and roe.',
  patchwork: 'A cozy quilt stitched from fabric scraps.',
  treasuremap: 'An old map. X marks the spot.',
  amethyst: 'A deep purple gem.',
  supporter: 'A gold compass on teal.',
  neon: 'Glowing lights and a trail behind it.',
};

export const ARENA_BLURBS: Record<ArenaId, string> = {
  castle: 'Knights fighting in a sunny courtyard.',
  castleSunset: 'A ruined castle at dusk.',
  jungle: 'A clearing deep in the jungle.',
  space: 'Spaceships fighting below the deck.',
  snow: 'Snowball fights and walking snowmen.',
  desert: 'Sand dunes, quicksand and camels.',
  volcano: 'A river of lava all around.',
  autumn: 'Falling leaves and muddy puddles.',
  aurora: 'Northern lights over the ice.',
  cavern: 'Glowing crystals deep underground.',
  sky: 'High up in the clouds.',
  moon: 'Aliens wandering a moon base.',
  beach: 'Surfers, sandcastles and tide pools.',
  candy: 'Gumdrops and a chocolate pool.',
  glade: 'Glowing mushrooms in the woods at night.',
  cove: 'A pirate ship and a hungry shark.',
  farm: 'Cows, sheep and chickens.',
  reef: 'Fish swimming over the coral.',
  city: 'Helicopters over the rooftops.',
  toybox: 'A toy train circling the playroom.',
  dino: 'Dinosaurs roaming around a tar pit.',
  suntemple: 'Priests carrying the sun around a temple.',
  moongarden: 'Lanterns and moths in a night garden.',
  gingerbread: 'A gingerbread village with a sweet train.',
  twinklemarket: 'A night market of lights and skaters.',
  lighthouse: 'A stormy cliff with a sweeping light.',
  butterflyhouse: 'A greenhouse full of butterflies.',
  rainforest: 'Rain, a waterfall and hopping frogs.',
  pandagrove: 'Pandas munching bamboo in the mist.',
  lotuspond: 'Koi, lanterns and a pond at dusk.',
  joust: 'Knights on hobby horses at a joust.',
  dragonpeak: 'A sleepy dragon guards its gold.',
  kitehill: 'Kites swooping over a windy hill.',
  bigtop: 'Acrobats and clowns under the big top.',
  seasidefair: 'A Ferris wheel and a carousel on a pier.',
  speedway: 'Little race cars zoom around the track.',
  treehouse: 'A clubhouse hideout high in the leaves.',
  campsite: 'A cozy lakeside camp under the first stars.',
  minigolf: 'Putt past a windmill and a hungry frog.',
};

export function dieBlurb(id: string): string {
  return DIE_BLURBS[id] ?? '';
}

export function arenaBlurb(id: ArenaId): string {
  return ARENA_BLURBS[id] ?? '';
}
