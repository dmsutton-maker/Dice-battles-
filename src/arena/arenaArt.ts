import type { ImageSourcePropType } from 'react-native';
import type { ArenaId } from './arenas';

/**
 * A drawn picture of each battlefield, for the Inventory.
 *
 * These were emoji — 🏰 🌅 🌴 🚀 — the last four left in the interface
 * after the Paper & Ink pass took them out of everywhere else. David
 * asked on 26 Aug 2026 for hand-drawn pictures with colour and enough
 * detail to be "distinct and accurate", and the emoji failed both halves:
 * 🏰 and 🌅 are the SAME building in the game, so the two castles were
 * telling a player nothing about which was which, and every one of them
 * renders differently on every phone.
 *
 * ACCURATE. Every colour in these is lifted out of the arena it draws
 * (see src/arena/*.tsx and assets/arenas/make-arenas.py), so the picture
 * in the menu is made from the same paint as the place it opens. The
 * castle's coral roofs are #ff7f66 because that is what the roofs are.
 *
 * DISTINCT. The hard half, and one this project has already been caught
 * by: the Sunset Castle was reported as "doesn't really look any
 * different from the regular castle" and had to be rebuilt once already.
 * Since the 18 Oct 2026 redesign they no longer even share a building:
 * the Sunset Castle is a ruin at dusk, and its picture shows roofless
 * tower stumps, a broken wall, ivy and two lit braziers under a low sun.
 *
 * ── WHY THIS FILE EXISTS SEPARATELY FROM arenas.tsx ──
 *
 * It would read better on the ArenaDef beside `emoji` and `skyColor`. It
 * cannot go there: `arenas.tsx` is imported directly by the headless test
 * suite, which is plain node with no bundler, and `require()` of a PNG
 * throws there. Keeping the images in their own module means the arena
 * definitions stay importable and the tests keep exercising real code
 * rather than a copy of it.
 */
export const ARENA_ART: Record<ArenaId, ImageSourcePropType> = {
  castle: require('../../assets/arenas/castle.png'),
  castleSunset: require('../../assets/arenas/castle-sunset.png'),
  jungle: require('../../assets/arenas/jungle.png'),
  space: require('../../assets/arenas/space.png'),
  /*
    The sixteen themed battlefields. Their pictures are painted by
    make-themed-art.py, which PARSES themeData.ts for each theme's own
    ground and sky colours — so these cannot drift from the arenas the
    way a hand-painted set would. Only the landmark in front (the
    snowman, the cactus, the volcano) is drawn by hand.

    require() needs a literal path per line — Metro resolves assets at
    build time — which is why this is a list and not a loop.
  */
  snow: require('../../assets/arenas/snow.png'),
  desert: require('../../assets/arenas/desert.png'),
  volcano: require('../../assets/arenas/volcano.png'),
  beach: require('../../assets/arenas/beach.png'),
  candy: require('../../assets/arenas/candy.png'),
  glade: require('../../assets/arenas/glade.png'),
  autumn: require('../../assets/arenas/autumn.png'),
  cove: require('../../assets/arenas/cove.png'),
  farm: require('../../assets/arenas/farm.png'),
  aurora: require('../../assets/arenas/aurora.png'),
  reef: require('../../assets/arenas/reef.png'),
  cavern: require('../../assets/arenas/cavern.png'),
  city: require('../../assets/arenas/city.png'),
  sky: require('../../assets/arenas/sky.png'),
  moon: require('../../assets/arenas/moon.png'),
  toybox: require('../../assets/arenas/toybox.png'),
  dino: require('../../assets/arenas/dino.png'),
  // Season 2 of the pass, Sun & Moon (21 Oct 2026).
  suntemple: require('../../assets/arenas/suntemple.png'),
  moongarden: require('../../assets/arenas/moongarden.png'),
  // Season 1 of the pass, Sugar & Snow (8 Nov 2026).
  gingerbread: require('../../assets/arenas/gingerbread.png'),
  twinklemarket: require('../../assets/arenas/twinklemarket.png'),
  lighthouse: require('../../assets/arenas/lighthouse.png'),
  butterflyhouse: require('../../assets/arenas/butterflyhouse.png'),
  rainforest: require('../../assets/arenas/rainforest.png'),
  pandagrove: require('../../assets/arenas/pandagrove.png'),
  lotuspond: require('../../assets/arenas/lotuspond.png'),
  joust: require('../../assets/arenas/joust.png'),
  dragonpeak: require('../../assets/arenas/dragonpeak.png'),
  kitehill: require('../../assets/arenas/kitehill.png'),
  bigtop: require('../../assets/arenas/bigtop.png'),
  seasidefair: require('../../assets/arenas/seasidefair.png'),
  speedway: require('../../assets/arenas/speedway.png'),
  treehouse: require('../../assets/arenas/treehouse.png'),
  campsite: require('../../assets/arenas/campsite.png'),
  minigolf: require('../../assets/arenas/minigolf.png'),
  bakery: require('../../assets/arenas/bakery.png'),
  bowlingalley: require('../../assets/arenas/bowlingalley.png'),
  constructionsite: require('../../assets/arenas/constructionsite.png'),
  skislope: require('../../assets/arenas/skislope.png'),
  firesidelodge: require('../../assets/arenas/firesidelodge.png'),
  frontiertown: require('../../assets/arenas/frontiertown.png'),
  goldmine: require('../../assets/arenas/goldmine.png'),
  hauntedmanor: require('../../assets/arenas/hauntedmanor.png'),
  pumpkinpatch: require('../../assets/arenas/pumpkinpatch.png'),
  crayonvalley: require('../../assets/arenas/crayonvalley.png'),
  clocktower: require('../../assets/arenas/clocktower.png'),
  kelpforest: require('../../assets/arenas/kelpforest.png'),
  galleon: require('../../assets/arenas/galleon.png'),
  swimmingpool: require('../../assets/arenas/swimmingpool.png'),
  trainstation: require('../../assets/arenas/trainstation.png'),
  skatepark: require('../../assets/arenas/skatepark.png'),
  arcade: require('../../assets/arenas/arcade.png'),
  icerink: require('../../assets/arenas/icerink.png'),
  aquarium: require('../../assets/arenas/aquarium.png'),
  hedgemaze: require('../../assets/arenas/hedgemaze.png'),
};
