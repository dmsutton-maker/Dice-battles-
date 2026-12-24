import { troughOf, WaterSurface } from './water';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import {
  CORNER_TOWERS,
  RETREAT_POOL,
  RETREAT_POOL_RADIUS,
  RETREAT_POST_XS,
  RETREAT_POST_Z,
  RETREAT_PROPS,
  RETREAT_XS,
  RETREAT_Z,
} from '../game/stations';
import {
  createGroundSurface,
  createTraySurface,
  QUICK_DENSITY,
  startGroundSurface,
  startTraySurface,
  surfaceExtras,
} from './groundTexture';
import { cachedTexture, paintInBackground, progressiveTexture, surfaceJob } from './textureCache';
import { useSceneryTick } from './sceneryClock';
import { ArenaStructure, ArenaTheme, PropPlacement, ThemedArenaId } from './themeData';
import { ARENA_JAILS } from './jailKinds';
import { Jail } from './jails';
import { buildRim, RimSpot } from './rim';
import { ArenaProps } from './arenaProps';
import { Campfire, Crate, Duel, Signpost } from './sceneryProps';
import { Buoy, Creels, LifeboatShelter, RopeCoil, SeaGrass, SeaRock } from './lighthouseBoard';
import { bedWall, BorderBed, GlasshouseShelter, HangingBasket, Orchid, WateringCan } from './butterflyhouseBoard';
import { BigLeaf, Falls, GiantFern, MushroomLog, StiltHut, VinePost } from './rainforestBoard';
import { BambooClump, Footbridge, PandaPavilion, RiverStones } from './pandagroveBoard';
import { BaleStack, HillCastle, LanceRack, Pavilion, TourneyBanner, ViewingStand } from './joustBoard';
import { LotusBloom, MoonGateShelter, PaperLantern, RockLantern, WillowTree } from './lotuspondBoard';
import { CaveMouth, CoinHeap, HoardChest, PeakCrystal, PeakRock } from './dragonpeakBoard';
import { Dandelions, HillWindmill, OakTree, PicnicRug, SaplingShelter, WindSock } from './kitehillBoard';
import { CircusBall, HoopStack, JugglingPins, PopcornCart, RingStand, StarTub, TentPole, Unicycle } from './bigtopBoard';
import { BalloonBunch, Deckchairs, FlossStall, IceCreamKiosk, PierLamp, RowBoat } from './seasidefairBoard';
import { ConeCluster, FlagPole, Grandstand, PitBoard, StrawBales, TireHeap, WinnersPodium } from './speedwayBoard';
import { AcornBasket, BirdHouse, BirdNest, BirdTable, RopeBridge, TireSwing } from './treehouseBoard';
import { CampChairs, CampCooler, CampJetty, CampLantern, LogStack, OwlStump, PackPile, PicnicTable, TallPine } from './campsiteBoard';
import { BallPail, FlowerTub, FountainPond, GolfCastle, ParkBench, ScoreFlag } from './minigolfBoard';
import { BubbleTube, FishBowl, FishSign, HallBench, RopePosts } from './aquariumBoard';
import { BaguetteBasket, BakeryShelter, CatStool, CoolingRack, CounterBell, FlourSacks, JarShelf, KneadTable, LoafChalkboard, RollingPins } from './bakeryBoard';
import { BallRack, BowlingShelter, Jukebox, LaneSeats, PrizeShelf, SnackTable } from './bowlingalleyBoard';
import { BrickPallet, CableDrum, CementBags, CulvertRings, PipeStack, RoadRoller, SiteShelter, SiteSkip } from './constructionsiteBoard';
import { SkiPair, SnowPine, SlopeFlag, SledProp, SnowDrift, SlopeShelter } from './skislopeBoard';
import { CosyArmchair, FirewoodRack, CocoaMug, LodgeLamp, WoolBlanket, LodgeShelter } from './firesidelodgeBoard';
import { Saguaro, WoodBarrel, HitchPost, WagonWheel, WaterTrough, TownShelter } from './frontiertownBoard';
import { MineCart, OreBucket, PickAxe, MinerLamp, AmberCluster, MineShelter } from './goldmineBoard';
import { Candelabra, BookStack, ManorCauldron, JackLantern, BatFigure, ManorShelter } from './hauntedmanorBoard';
import { BigPumpkin, CornStalk, FieldHayBale, FieldScarecrow, SquashVine, PumpkinShelter } from './pumpkinpatchBoard';
import { BigCrayon, PaintPot, ScribbleTree, PaperHouse, PaperStar, CrayonShelter } from './crayonvalleyBoard';
import { BigCog, CoilSpring, Pendulum, SmallBell, GearStack, ClockShelter } from './clocktowerBoard';
import { KelpStalk, SeaUrchin, AnemoneClump, StarfishRock, ClamShell, KelpShelter } from './kelpforestBoard';
import { WreckAnchor, WreckCannon, WreckBarrel, MastStump, WreckChest, WreckShelter } from './galleonBoard';
import { PalmTub, PoolParasol, PoolShelter, ShowerPost, SunLounger, TowelRack } from './swimmingpoolBoard';
import { AirHockey, ArcadeShelter, ArcadeStools, ChangeMachine, PinballTable, PlayCabinet, SnackCounter, TicketMachine } from './arcadeBoard';
import { CrossingSign, GoodsWagon, LuggageCart, MilkChurns, RailPlanter, StationBench, StationShelter } from './trainstationBoard';
import { BikeRack, Boombox, ConeRow, DrinkFountain, GrindLedge, MiniRamp, ParkTree, SkateBench, SkateShelter } from './skateparkBoard';
import { BirdBath, GardenBench, GateArch, HedgeShelter, RoseTub, StoneUrn, TopiaryTub, Wheelbarrow } from './hedgemazeBoard';
import { AidRack, RinkBanner, RinkBench, RinkLockers, RinkShelter } from './icerinkBoard';
import { StoreBackdrop, StoreCorner, StoreCrest } from './storeBoards';
import {
  AdobeCorner,
  AdobeCrest,
  BasaltCorner,
  BasaltCrest,
  BOARD_KITS,
  BoardScenery,
  floorBreath,
  IceCorner,
  IceCrest,
  IceShelter,
  LogCorner,
  LogCrest,
  MoonCorner,
  MoonCrest,
  SkyCorner,
  SkyCrest,
  SkyShelter,
  SnowCorner,
  SnowCrest,
  StalagmiteCorner,
  StalagmiteCrest,
  useBoardLive,
} from './boardKits';

/**
 * One renderer for all sixteen themed battlefields.
 *
 * The four original arenas are bespoke five-hundred-line scenes; this
 * component is what lets the other sixteen exist at all. It draws the
 * same furniture every arena must have — the tray, its walls and towers,
 * the jail pen behind the far wall, the retreat row on the player's
 * side, and the ground it all stands on — from an ArenaTheme
 * (themeData.ts), which is pure data.
 *
 * Everything is placed with the shared constants in src/game/stations.ts,
 * for the same reason those constants exist: the prisoner figures stand
 * at fixed world positions in EVERY arena, and scenery that ignored them
 * would intersect a figure. The Skirmish-prisoners-in-the-scenery bug was
 * exactly this, once, in a hand-built arena.
 *
 * Props are deliberately simple shapes — a pine is two cones on a
 * cylinder. The originals set that style: this is a toy diorama, and a
 * highly modelled tree beside a four-box castle would look wrong, not
 * better. Each prop is unconditionally cheap because sixteen arenas
 * multiply everything.
 */

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;

/**
 * How far the ground plane reaches.
 *
 * Cut from 70 to 26: the camera cannot see past z -10.5 or |x| 4.5, so
 * the other 44 units were a very large quad rendered for nobody.
 */
const GROUND_SPAN = 26;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;


/* ── the prop library ─────────────────────────────────────────────── */

function Pine({ color = '#2f6b34', snow }: { color?: string; snow?: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.14, 0.18, 0.6, 8]} />
        <meshStandardMaterial color="#6b4a2c" roughness={0.9} />
      </mesh>
      {[0.9, 1.5, 2.05].map((y, i) => (
        <mesh key={y} position={[0, y, 0]}>
          <coneGeometry args={[0.85 - i * 0.22, 0.9, 8]} />
          <meshStandardMaterial color={snow && i === 2 ? '#eef5fa' : color} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function RoundTree({ color = '#5c9e3d' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.16, 0.22, 0.9, 8]} />
        <meshStandardMaterial color="#6b4a2c" roughness={0.9} />
      </mesh>
      {/*
        Three overlapping clumps rather than one sphere. Seen from almost
        directly overhead — which is the only way this is ever seen — a
        sphere projects to a plain circle, and a row of plain circles
        down the side of the board reads as coloured dots rather than as
        trees.
      */}
      {([[0, 1.4, 0, 0.66], [0.42, 1.18, 0.2, 0.5], [-0.36, 1.24, -0.24, 0.46]] as const).map(
        ([cx, cy, cz, r], i) => (
          <mesh key={i} position={[cx, cy, cz]} scale={[1, 0.88, 1]}>
            <sphereGeometry args={[r, 10, 8]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
        ),
      )}
    </group>
  );
}

function Palm() {
  return (
    <group>
      <mesh position={[0, 0.9, 0]} rotation={[0, 0, 0.12]}>
        <cylinderGeometry args={[0.12, 0.2, 1.8, 8]} />
        <meshStandardMaterial color="#8a6338" roughness={0.9} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={i}
          position={[0.2, 1.85, 0]}
          rotation={[0.5, (i * Math.PI * 2) / 5, 0]}
        >
          <coneGeometry args={[0.16, 1.2, 4]} />
          <meshStandardMaterial color="#3a8a4a" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

function Cactus() {
  return (
    <group>
      <mesh position={[0, 0.75, 0]}>
        <cylinderGeometry args={[0.28, 0.32, 1.5, 8]} />
        <meshStandardMaterial color="#4a8f4f" roughness={0.85} />
      </mesh>
      <mesh position={[0.42, 0.95, 0]} rotation={[0, 0, -0.5]}>
        <cylinderGeometry args={[0.14, 0.16, 0.7, 8]} />
        <meshStandardMaterial color="#4a8f4f" roughness={0.85} />
      </mesh>
      <mesh position={[-0.4, 0.75, 0]} rotation={[0, 0, 0.5]}>
        <cylinderGeometry args={[0.13, 0.15, 0.6, 8]} />
        <meshStandardMaterial color="#4a8f4f" roughness={0.85} />
      </mesh>
    </group>
  );
}

function Rock({ color = '#8a8e99' }: { color?: string }) {
  return (
    <mesh position={[0, 0.32, 0]} scale={[1, 0.7, 0.85]} rotation={[0, 0.6, 0]}>
      <dodecahedronGeometry args={[0.55, 0]} />
      <meshStandardMaterial color={color} roughness={1} />
    </mesh>
  );
}

function Crystal({ color = '#b06ee8' }: { color?: string }) {
  return (
    <group>
      {[[0, 0, 1.4], [0.35, 0.4, 0.9], [-0.32, -0.3, 0.7]].map(([x, r, h], i) => (
        <mesh key={i} position={[x, h / 2, x * 0.4]} rotation={[0, r, x * 0.3]}>
          <coneGeometry args={[0.22, h, 5]} />
          {/* Emissive so it glows in the dark worlds it decorates. */}
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function GlowMushroom({ color = '#4fd0c9' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.13, 0.2, 0.9, 8]} />
        <meshStandardMaterial color="#d9d2c2" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.95, 0]} scale={[1, 0.62, 1]}>
        <sphereGeometry args={[0.55, 12, 8]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} roughness={0.5} />
      </mesh>
    </group>
  );
}

function Snowman() {
  return (
    <group>
      {[[0.42, 0.4], [0.3, 1.0], [0.2, 1.42]].map(([r, y], i) => (
        <mesh key={i} position={[0, y, 0]}>
          <sphereGeometry args={[r, 12, 10]} />
          <meshStandardMaterial color="#f7fafc" roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, 1.44, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.05, 0.24, 6]} />
        <meshStandardMaterial color="#fc8403" roughness={0.7} />
      </mesh>
    </group>
  );
}

function Lollipop({ color = '#ff6e6e' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 1.8, 6]} />
        <meshStandardMaterial color="#f7f0e0" roughness={0.6} />
      </mesh>
      <mesh position={[0, 2.05, 0]}>
        <sphereGeometry args={[0.5, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Umbrella({ color = '#ff6e6e' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 1.6, 6]} />
        <meshStandardMaterial color="#e8e0d0" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.62, 0]}>
        <coneGeometry args={[0.9, 0.45, 10]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
    </group>
  );
}

function ShipMast() {
  return (
    <group>
      <mesh position={[0, 0.5, 0]} scale={[1, 0.55, 0.5]}>
        <sphereGeometry args={[1.4, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color="#6b4a2c" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.6, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 2.4, 6]} />
        <meshStandardMaterial color="#4a3823" roughness={0.9} />
      </mesh>
      <mesh position={[0.42, 1.9, 0]}>
        <boxGeometry args={[0.8, 1.1, 0.04]} />
        <meshStandardMaterial color="#e9e4d8" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Barn() {
  return (
    <group>
      <mesh position={[0, 0.7, 0]}>
        <boxGeometry args={[1.8, 1.4, 1.4]} />
        <meshStandardMaterial color="#c23b3b" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.62, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.35, 0.9, 4]} />
        <meshStandardMaterial color="#8a8e99" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.5, 0.71]}>
        <boxGeometry args={[0.6, 1, 0.02]} />
        <meshStandardMaterial color="#f0e6c4" roughness={0.9} />
      </mesh>
    </group>
  );
}

function HayBale() {
  return (
    <mesh position={[0, 0.4, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.4, 0.4, 0.7, 12]} />
      <meshStandardMaterial color="#dfc060" roughness={1} />
    </mesh>
  );
}

function Coral({ color = '#ff8a5c' }: { color?: string }) {
  return (
    <group>
      {[[-0.25, 0.1, 0.9], [0, -0.15, 1.3], [0.28, 0.25, 0.8]].map(([x, tilt, h], i) => (
        <mesh key={i} position={[x, h / 2, x * 0.5]} rotation={[0, 0, tilt]}>
          <coneGeometry args={[0.18, h, 6]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function Seaweed() {
  return (
    <group>
      {[-0.25, 0, 0.25].map((x, i) => (
        <mesh key={i} position={[x, 0.7 + i * 0.12, 0]} rotation={[0, 0, x * 0.5]}>
          <cylinderGeometry args={[0.05, 0.09, 1.4 + i * 0.25, 6]} />
          <meshStandardMaterial color="#2a9a6e" emissive="#1a5c42" emissiveIntensity={0.3} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function LavaPool() {
  return (
    <group>
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1, 16]} />
        <meshBasicMaterial color="#ff8c2e" />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1, 1.25, 16]} />
        <meshStandardMaterial color="#241d23" roughness={1} />
      </mesh>
    </group>
  );
}

/**
 * A neighbouring tower, coming up past the roof.
 *
 * 19 Oct 2026. These were dark boxes with eight window squares on one
 * side and a flat lit lid, and from the camera the lids read as a grid
 * of grey tiles. Now every side wears a painted grid of windows — lit
 * amber, lit cool, or dark, by a hash so no two towers match — the roof
 * is a dark slab with a water tank or an aerial on it, and the tallest
 * carry a red aviation beacon that blinks on the board's own clock.
 * One picture per variant, cached app-wide, so the seventeen towers on
 * the board cost three small textures between them.
 */
const TOWER_W = 16;
const TOWER_H = 48;

function cityTowerWindows(variant: number): THREE.Texture {
  return cachedTexture(`city-tower-windows-${variant}`, () => {
    const data = new Uint8Array(TOWER_W * TOWER_H * 4);
    for (let y = 0; y < TOWER_H; y++) {
      for (let x = 0; x < TOWER_W; x++) {
        // Rows of windows every four texels, three tall; columns every
        // four, two wide. The gaps are the wall.
        const col = Math.floor(x / 4);
        const row = Math.floor(y / 4);
        const inWindow = x % 4 < 2 && y % 4 < 3 && y < TOWER_H - 2;
        const h = Math.abs((Math.sin(col * 127.1 + row * 311.7 + variant * 53.3) * 43758.5453) % 1);
        // Darker toward the street: the haze a long way down.
        const deep = 1 - (y / TOWER_H) * 0.35;
        let c: [number, number, number] = [62 * deep, 66 * deep, 90 * deep];
        if (inWindow) {
          c = h < 0.42 ? [255, 212, 128] : h < 0.6 ? [150, 172, 214] : [40, 44, 64];
        }
        const i = (y * TOWER_W + x) * 4;
        data[i] = Math.round(c[0]);
        data[i + 1] = Math.round(c[1]);
        data[i + 2] = Math.round(c[2]);
        data[i + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, TOWER_W, TOWER_H);
    t.colorSpace = THREE.SRGBColorSpace;
    // Crisp: a blurred window is a smear, and these are tiny on screen.
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  });
}

function CityTower({ seed = 0 }: { seed?: number }) {
  const h = Math.abs((Math.sin(seed * 12.9898) * 43758.5453) % 1);
  const variant = Math.floor(h * 3);
  const height = 3.0 + h * 1.4;
  const tall = height > 3.9;
  const sides = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({ map: cityTowerWindows(variant), roughness: 0.7 });
    const roof = new THREE.MeshStandardMaterial({ color: '#2e3248', roughness: 0.8 });
    // three's box order: +x, -x, +y, -y, +z, -z.
    return [side, side, roof, roof, side, side];
  }, [variant]);
  useEffect(() => () => sides.forEach((m) => m.dispose()), [sides]);

  // The beacon blinks: on for a beat, off for two, each tower to its own
  // phase. The tick writes one flag and allocates nothing.
  const beacon = useRef<THREE.Mesh>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (beacon.current) beacon.current.visible = Math.sin(t * 2.4 + seed) > 0.35;
    },
    [seed],
  );
  useSceneryTick(tall ? tick : null);

  return (
    <group>
      <mesh position={[0, height / 2, 0]} material={sides}>
        <boxGeometry args={[1.15, height, 1.15]} />
      </mesh>
      {/* A lit parapet round the roof edge, so the roof reads as a top. */}
      <mesh position={[0, height + 0.03, 0]}>
        <boxGeometry args={[1.21, 0.06, 1.21]} />
        <meshStandardMaterial color="#6a7090" roughness={0.7} />
      </mesh>
      <mesh position={[0, height + 0.035, 0]}>
        <boxGeometry args={[1.05, 0.07, 1.05]} />
        <meshStandardMaterial color="#2e3248" roughness={0.85} />
      </mesh>
      {h > 0.5 ? (
        // A water tank on stilts.
        <group position={[0.25, height, -0.2]}>
          <mesh position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.34, 10]} />
            <meshStandardMaterial color="#6e5641" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.52, 0]}>
            <coneGeometry args={[0.23, 0.14, 10]} />
            <meshStandardMaterial color="#3f3328" roughness={0.9} />
          </mesh>
        </group>
      ) : (
        // An aerial mast.
        <mesh position={[-0.2, height + 0.35, 0.2]}>
          <cylinderGeometry args={[0.015, 0.025, 0.7, 6]} />
          <meshStandardMaterial color="#8f96a8" roughness={0.4} metalness={0.6} />
        </mesh>
      )}
      {tall && (
        <mesh ref={beacon} position={[-0.2, height + 0.74, 0.2]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshBasicMaterial color="#ff5a5a" />
        </mesh>
      )}
    </group>
  );
}

function CloudIsle() {
  return (
    <group position={[0, 0.5, 0]}>
      {[[0, 0, 0.8], [0.7, -0.1, 0.55], [-0.7, -0.12, 0.5]].map(([x, y, r], i) => (
        <mesh key={i} position={[x, y, 0]} scale={[1, 0.55, 1]}>
          <sphereGeometry args={[r, 12, 8]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}
    </group>
  );
}

function ToyBlock({ color = '#c23b3b' }: { color?: string }) {
  return (
    <group rotation={[0, 0.4, 0]}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.1, 1.1, 1.1]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.16, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.12, 12]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
    </group>
  );
}

function Balloon({ color = '#ff6e6e' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 1.4, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 2.4, 4]} />
        <meshStandardMaterial color="#8a8e99" roughness={0.8} />
      </mesh>
      <mesh position={[0, 2.85, 0]} scale={[1, 1.15, 1]}>
        <sphereGeometry args={[0.45, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
    </group>
  );
}

function MoonRock() {
  return (
    <group>
      <mesh position={[0, 0.4, 0]} scale={[1, 0.65, 0.9]}>
        <dodecahedronGeometry args={[0.7, 0]} />
        <meshStandardMaterial color="#c9ccd4" roughness={1} />
      </mesh>
      <mesh position={[0.2, 0.72, 0.3]}>
        <sphereGeometry args={[0.14, 8, 6]} />
        <meshStandardMaterial color="#9a9eaa" roughness={1} />
      </mesh>
    </group>
  );
}

function Lantern({ color = '#ffc95c' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.05, 0.07, 1.4, 6]} />
        <meshStandardMaterial color="#3d3730" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.5, 0]}>
        <sphereGeometry args={[0.22, 10, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

/** The Sun Temple's obelisk: a sandstone needle on a plinth, gold-tipped. */
function Obelisk() {
  return (
    <group>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[0.5, 0.24, 0.5]} />
        <meshStandardMaterial color="#c8a264" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.1, 0.17, 1.6, 4]} />
        <meshStandardMaterial color="#e8d0a0" roughness={0.85} />
      </mesh>
      {/* Unlit gold, so the tip catches the sun whatever the rig does. */}
      <mesh position={[0, 1.95, 0]}>
        <coneGeometry args={[0.1, 0.3, 4]} />
        <meshBasicMaterial color="#f0b240" />
      </mesh>
    </group>
  );
}

/**
 * The Moon Garden's stone lantern, its window lit. Slate blue unless the
 * board says its stone is another colour (Panda Grove's is mossy grey).
 */
function StoneLantern({ color }: { color?: string }) {
  const stone = color ?? '#8a93a8';
  const dark = color ? `#${new THREE.Color(color).multiplyScalar(0.78).getHexString()}` : '#6c758c';
  return (
    <group>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.2, 0.24, 0.2, 8]} />
        <meshStandardMaterial color={stone} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.08, 0.1, 0.6, 8]} />
        <meshStandardMaterial color={stone} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <boxGeometry args={[0.34, 0.3, 0.34]} />
        <meshStandardMaterial color={dark} roughness={0.9} />
      </mesh>
      {/* The window, unlit so it is a light in a dark world, not paint. */}
      <mesh position={[0, 0.98, 0]}>
        <boxGeometry args={[0.36, 0.2, 0.26]} />
        <meshBasicMaterial color="#ffe9b0" />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <boxGeometry args={[0.26, 0.2, 0.36]} />
        <meshBasicMaterial color="#ffe9b0" />
      </mesh>
      <mesh position={[0, 1.22, 0]}>
        <coneGeometry args={[0.32, 0.2, 4]} />
        <meshStandardMaterial color={stone} roughness={0.95} />
      </mesh>
      {/* A lit finial: from above the roof hides the window, and this says it is lit. */}
      <mesh position={[0, 1.36, 0]}>
        <sphereGeometry args={[0.065, 8, 6]} />
        <meshBasicMaterial color="#ffe9b0" />
      </mesh>
    </group>
  );
}

/** The Gingerbread Village's cottage: gingerbread walls, an icing roof, a lit window, a gumdrop door. */
function Cottage({ color = '#f2a4c6' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[1.0, 1.0, 0.9]} />
        <meshStandardMaterial color="#9a5a2a" roughness={0.85} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.28, 1.22, 0]} rotation={[0, 0, side * -0.7]}>
          <boxGeometry args={[0.7, 0.08, 1.05]} />
          <meshStandardMaterial color="#fff8f0" roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0, 1.46, 0]}>
        <boxGeometry args={[0.1, 0.07, 1.07]} />
        <meshStandardMaterial color="#fff8f0" roughness={0.55} />
      </mesh>
      {[-0.56, 0.56].map((x) =>
        [-0.35, -0.12, 0.12, 0.35].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 1.0, z]}>
            <sphereGeometry args={[0.07, 8, 6]} />
            <meshStandardMaterial color="#fff8f0" roughness={0.55} />
          </mesh>
        )),
      )}
      {/* The window, lit, and the door with a gumdrop knob. */}
      <mesh position={[0.22, 0.62, 0.455]}>
        <boxGeometry args={[0.26, 0.24, 0.02]} />
        <meshBasicMaterial color="#ffd98a" />
      </mesh>
      <mesh position={[-0.22, 0.32, 0.455]}>
        <boxGeometry args={[0.3, 0.55, 0.02]} />
        <meshStandardMaterial color="#6e3c14" roughness={0.85} />
      </mesh>
      <mesh position={[-0.1, 0.32, 0.47]}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      {/* The chimney (its smoke is the life's), and gumdrops along the ridge. */}
      <mesh position={[0.3, 1.5, -0.25]}>
        <boxGeometry args={[0.2, 0.4, 0.2]} />
        <meshStandardMaterial color="#7e4620" roughness={0.85} />
      </mesh>
      <mesh position={[0.3, 1.71, -0.25]}>
        <boxGeometry args={[0.24, 0.05, 0.24]} />
        <meshStandardMaterial color="#fff8f0" roughness={0.55} />
      </mesh>
      {[-0.35, 0, 0.35].map((z, i) => (
        <mesh key={z} position={[0, 1.52, z]} scale={[1, 0.75, 1]}>
          <sphereGeometry args={[0.085, 10, 7]} />
          <meshStandardMaterial color={['#a6e3cc', color, '#f5df96'][i]} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/** A gumdrop the size of a bush: a squashed dome of jelly with sugar on it. */
function Gumdrop({ color = '#f2a4c6' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.26, 0]} scale={[1, 0.72, 1]}>
        <sphereGeometry args={[0.42, 14, 10]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((k) => {
        const a = k * 1.05;
        return (
          <mesh key={k} position={[Math.cos(a) * 0.26, 0.42 + Math.sin(k * 2.3) * 0.06, Math.sin(a) * 0.26]} rotation={[0.3, a, 0.2]}>
            <boxGeometry args={[0.04, 0.04, 0.04]} />
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </mesh>
        );
      })}
    </group>
  );
}

/** The Twinkle Market's stall: a wooden counter under a striped awning, parcels on it, a lantern under the eave. */
function Stall({ color = '#3a8a8f' }: { color?: string }) {
  return (
    <group>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * 0.5, 0.75, sz * 0.4]}>
            <cylinderGeometry args={[0.04, 0.05, 1.5, 6]} />
            <meshStandardMaterial color="#7a5a3c" roughness={0.85} />
          </mesh>
        )),
      )}
      <mesh position={[0, 0.62, 0]}>
        <boxGeometry args={[1.1, 0.08, 0.9]} />
        <meshStandardMaterial color="#7a5a3c" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[1.02, 0.56, 0.82]} />
        <meshStandardMaterial color="#4a3a2e" roughness={0.85} />
      </mesh>
      {[0, 1, 2, 3, 4, 5, 6].map((k) => (
        <mesh key={k} position={[-0.54 + k * 0.18, 1.55, 0.05]} rotation={[0.18, 0, 0]}>
          <boxGeometry args={[0.18, 0.05, 1.15]} />
          <meshStandardMaterial color={k % 2 ? color : '#f0e6d2'} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 1.62, -0.1]} rotation={[0.18, 0, 0]}>
        <boxGeometry args={[1.3, 0.05, 0.6]} />
        <meshStandardMaterial color="#eef3f8" roughness={0.9} />
      </mesh>
      {([
        [-0.3, 0.1, '#b84a5c', 0.24],
        [0.1, -0.15, '#f0e6d2', 0.18],
        [0.32, 0.2, color, 0.2],
      ] as const).map(([x, z, c, h], i) => (
        <group key={i} position={[x, 0.66 + h / 2, z]}>
          <mesh>
            <boxGeometry args={[0.26, h, 0.26]} />
            <meshStandardMaterial color={c} roughness={0.6} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.27, h + 0.005, 0.05]} />
            <meshStandardMaterial color="#e8c25a" roughness={0.4} metalness={0.4} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.3, 0.55]}>
        <boxGeometry args={[0.14, 0.16, 0.14]} />
        <meshBasicMaterial color="#ffe2a8" />
      </mesh>
    </group>
  );
}

/** A stack of wrapped parcels with gold ribbon, snow on the top one. */
function Parcels() {
  return (
    <group>
      {([
        [0, 0.17, 0, 0.6, 0.34, 0.5, '#b84a5c'],
        [-0.05, 0.47, 0.03, 0.42, 0.26, 0.38, '#3a8a8f'],
        [0.02, 0.7, -0.02, 0.26, 0.2, 0.26, '#f0e6d2'],
      ] as const).map(([x, y, z, w, h, d, c], i) => (
        <group key={i} position={[x, y, z]} rotation={[0, i * 0.3, 0]}>
          <mesh>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={c} roughness={0.6} />
          </mesh>
          <mesh>
            <boxGeometry args={[w + 0.01, h + 0.01, 0.07]} />
            <meshStandardMaterial color="#e8c25a" roughness={0.4} metalness={0.4} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.07, h + 0.01, d + 0.01]} />
            <meshStandardMaterial color="#e8c25a" roughness={0.4} metalness={0.4} />
          </mesh>
        </group>
      ))}
      <mesh position={[0.02, 0.82, -0.02]} scale={[1, 0.4, 1]}>
        <sphereGeometry args={[0.15, 10, 7]} />
        <meshStandardMaterial color="#eef3f8" roughness={0.9} />
      </mesh>
      <mesh position={[0.02, 0.88, -0.02]}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <meshStandardMaterial color="#e8c25a" roughness={0.4} metalness={0.4} />
      </mesh>
    </group>
  );
}

/** The Twinkle Market's tree: a tall snowy fir hung with baubles and lights, a gold star on top. */
function YuleTree() {
  const baubles: [number, number, number, string][] = [];
  for (let k = 0; k < 14; k++) {
    const t = k / 14;
    const y = 0.75 + t * 1.75;
    const r = 0.95 - t * 0.78;
    const a = k * 2.4;
    baubles.push([Math.cos(a) * r * 0.9, y, Math.sin(a) * r * 0.9, ['#b84a5c', '#e8c25a', '#3a8a8f', '#ffe2a8'][k % 4]]);
  }
  return (
    <group>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.14, 0.18, 0.6, 8]} />
        <meshStandardMaterial color="#6b4a2c" roughness={0.9} />
      </mesh>
      {[0.95, 1.6, 2.2, 2.7].map((y, i) => (
        <mesh key={y} position={[0, y, 0]}>
          <coneGeometry args={[1.0 - i * 0.22, 1.0, 9]} />
          <meshStandardMaterial color={i === 3 ? '#eef3f8' : '#2f5a3e'} roughness={0.9} />
        </mesh>
      ))}
      {baubles.map(([x, y, z, c], k) => (
        <mesh key={k} position={[x, y, z]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshBasicMaterial color={c} />
        </mesh>
      ))}
      <mesh position={[0, 3.3, 0]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.22, 0.22, 0.06]} />
        <meshBasicMaterial color="#ffe9b0" />
      </mesh>
      <mesh position={[0, 3.3, 0]}>
        <boxGeometry args={[0.22, 0.22, 0.06]} />
        <meshBasicMaterial color="#ffe9b0" />
      </mesh>
    </group>
  );
}

function Flowers({ color = '#ff6e6e' }: { color?: string }) {
  return (
    <group>
      {([[-0.22, 0.34, 0.1], [0, 0.46, -0.12], [0.24, 0.38, 0.14]] as const).map(([x, h, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]}>
            <cylinderGeometry args={[0.025, 0.03, h, 5]} />
            <meshStandardMaterial color="#4a8f4f" roughness={0.9} />
          </mesh>
          <mesh position={[0, h, 0]}>
            <sphereGeometry args={[0.11, 8, 6]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Bush({ color = '#3f7a4a' }: { color?: string }) {
  return (
    <group>
      {([[0, 0.34, 0, 0.42], [0.3, 0.26, 0.1, 0.32], [-0.28, 0.28, -0.08, 0.34]] as const).map(
        ([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} scale={[1, 0.82, 1]}>
            <sphereGeometry args={[r, 10, 8]} />
            <meshStandardMaterial color={color} roughness={0.95} />
          </mesh>
        ),
      )}
    </group>
  );
}

function Pebbles({ color = '#8a8e99' }: { color?: string }) {
  return (
    <group>
      {([[0, 0, 0.26], [0.42, 0.18, 0.18], [-0.34, -0.22, 0.15], [0.12, -0.4, 0.12]] as const).map(
        ([x, z, r], i) => (
          <mesh key={i} position={[x, r * 0.5, z]} scale={[1, 0.6, 0.9]} rotation={[0, i * 0.9, 0]}>
            <dodecahedronGeometry args={[r, 0]} />
            <meshStandardMaterial color={color} roughness={1} />
          </mesh>
        ),
      )}
    </group>
  );
}

function Torch({ color = '#ff9440' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 1.2, 6]} />
        <meshStandardMaterial color="#4a3823" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.28, 0]}>
        <cylinderGeometry args={[0.17, 0.11, 0.26, 8]} />
        <meshStandardMaterial color="#33281f" roughness={0.9} />
      </mesh>
      {/* Basic material, so the flame is the same brightness in a dark
          world as the lava is — a lit thing, not a lit-up thing. */}
      <mesh position={[0, 1.6, 0]} scale={[1, 1.5, 1]}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

function Banner({ color = '#c23b3b' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.05, 0.06, 2.2, 6]} />
        <meshStandardMaterial color="#6b4a2c" roughness={0.9} />
      </mesh>
      <mesh position={[0.36, 1.64, 0]}>
        <boxGeometry args={[0.72, 1, 0.03]} />
        <meshStandardMaterial color={color} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      {/* The swallowtail, so it reads as cloth and not a signboard. */}
      <mesh position={[0.36, 1.04, 0]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.26, 0.26, 0.03]} />
        <meshStandardMaterial color={color} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 2.24, 0]}>
        <sphereGeometry args={[0.09, 8, 6]} />
        <meshStandardMaterial color="#e8c76e" roughness={0.4} metalness={0.5} />
      </mesh>
    </group>
  );
}

function Prop({ p }: { p: PropPlacement }) {
  const inner = (() => {
    switch (p.kind) {
      case 'pine': return <Pine color={p.color} snow={p.color === undefined} />;
      case 'roundTree': return <RoundTree color={p.color} />;
      case 'palm': return <Palm />;
      case 'cactus': return <Cactus />;
      case 'rock': return <Rock color={p.color} />;
      case 'crystal': return <Crystal color={p.color} />;
      case 'mushroom': return <GlowMushroom color={p.color} />;
      case 'snowman': return <Snowman />;
      case 'lollipop': return <Lollipop color={p.color} />;
      case 'umbrella': return <Umbrella color={p.color} />;
      case 'shipMast': return <ShipMast />;
      case 'barn': return <Barn />;
      case 'hayBale': return <HayBale />;
      case 'coral': return <Coral color={p.color} />;
      case 'seaweed': return <Seaweed />;
      case 'lavaPool': return <LavaPool />;
      case 'cityTower': return <CityTower seed={p.x * 13 + p.z * 7} />;
      case 'cloudIsle': return <CloudIsle />;
      case 'toyBlock': return <ToyBlock color={p.color} />;
      case 'balloon': return <Balloon color={p.color} />;
      case 'moonRock': return <MoonRock />;
      case 'lantern': return <Lantern color={p.color} />;
      case 'flowers': return <Flowers color={p.color} />;
      case 'bush': return <Bush color={p.color} />;
      case 'pebbles': return <Pebbles color={p.color} />;
      case 'torch': return <Torch color={p.color} />;
      case 'banner': return <Banner color={p.color} />;
      case 'duel': return <Duel color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'crate': return <Crate color={p.color} />;
      case 'signpost': return <Signpost color={p.color} />;
      case 'campfire': return <Campfire color={p.color} />;
      case 'obelisk': return <Obelisk />;
      case 'stoneLantern': return <StoneLantern color={p.color} />;
      // Sugar & Snow (8 Nov 2026).
      case 'cottage': return <Cottage color={p.color} />;
      case 'gumdrop': return <Gumdrop color={p.color} />;
      case 'stall': return <Stall color={p.color} />;
      case 'parcels': return <Parcels />;
      case 'yuleTree': return <YuleTree />;
      // Lighthouse Point (Rumble & Rain, 11 Dec 2026).
      case 'ropeCoil': return <RopeCoil seed={p.x * 13 + p.z * 7} />;
      case 'creels': return <Creels seed={p.x * 13 + p.z * 7} />;
      case 'buoy': return <Buoy color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'seaGrass': return <SeaGrass seed={p.x * 13 + p.z * 7} />;
      case 'seaRock': return <SeaRock color={p.color} seed={p.x * 13 + p.z * 7} />;
      // Rainforest Falls (Rumble & Rain, 11 Dec 2026).
      case 'falls': return <Falls />;
      case 'giantFern': return <GiantFern seed={p.x * 13 + p.z * 7} />;
      case 'bigLeaf': return <BigLeaf seed={p.x * 13 + p.z * 7} toward={p.x < 0 ? 1 : -1} />;
      case 'mushroomLog': return <MushroomLog seed={p.x * 13 + p.z * 7} />;
      case 'vinePost': return <VinePost seed={p.x * 13 + p.z * 7} toward={p.x < 0 ? 1 : -1} />;
      // The Butterfly House (Wind & Wings, 11 Dec 2026).
      case 'borderBed': return <BorderBed color={p.color} seed={p.x * 13 + p.z * 7} wall={bedWall(p.x)} />;
      case 'hangingBasket': return <HangingBasket color={p.color} />;
      case 'wateringCan': return <WateringCan />;
      case 'orchid': return <Orchid color={p.color} wall={bedWall(p.x, p.z)} />;
      // Panda Grove (Bamboo & Blossom, 11 Dec 2026).
      case 'bambooClump': return <BambooClump seed={p.x * 13 + p.z * 7} lean={p.x < 0 ? -1 : 1} />;
      case 'riverStones': return <RiverStones seed={p.x * 13 + p.z * 7} />;
      case 'footbridge': return <Footbridge />;
      // The Jousting Field (Shield & Scale, 11 Dec 2026). `side` is which way is away from the board, along x.
      case 'pavilion': return <Pavilion color={p.color} side={p.x < -2 ? -1 : p.x > 2 ? 1 : 0} />;
      case 'lanceRack': return <LanceRack side={p.x < 0 ? -1 : 1} seed={p.x * 13 + p.z * 7} />;
      case 'tourneyBanner': return <TourneyBanner color={p.color} side={p.x < -2 ? -1 : p.x > 2 ? 1 : 0} seed={p.x * 13 + p.z * 7} />;
      case 'baleStack': return <BaleStack side={p.x < -2 ? -1 : p.x > 2 ? 1 : 0} seed={p.x * 13 + p.z * 7} />;
      case 'hillCastle': return <HillCastle side={p.x < 0 ? -1 : 1} />;
      // Dragon's Peak (Shield & Scale, 13 Dec 2026).
      case 'coinHeap': return <CoinHeap seed={p.x * 13 + p.z * 7} />;
      case 'hoardChest': return <HoardChest side={p.x < 0 ? -1 : 1} />;
      case 'peakCrystal': return <PeakCrystal seed={p.x * 13 + p.z * 7} />;
      case 'peakRock': return <PeakRock seed={p.x * 13 + p.z * 7} />;
      // Kite Hill (Wind & Wings, 13 Dec 2026).
      case 'windSock': return <WindSock seed={p.x * 13 + p.z * 7} />;
      case 'oakTree': return <OakTree />;
      case 'picnicRug': return <PicnicRug seed={p.x * 13 + p.z * 7} side={p.x < -2 ? -1 : p.x > 2 ? 1 : 0} />;
      case 'dandelions': return <Dandelions seed={p.x * 13 + p.z * 7} />;
      case 'hillWindmill': return <HillWindmill />;
      // The Big Top (Big Top & Boardwalk, 13 Dec 2026). `side` is which way is away from the board, along x.
      case 'tentPole': return <TentPole side={p.x < 0 ? -1 : 1} seed={p.x * 13 + p.z * 7} />;
      case 'jugglingPins': return <JugglingPins seed={p.x * 13 + p.z * 7} />;
      case 'circusBall': return <CircusBall color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'unicycle': return <Unicycle seed={p.x * 13 + p.z * 7} />;
      case 'hoopStack': return <HoopStack seed={p.x * 13 + p.z * 7} />;
      case 'starTub': return <StarTub color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'popcornCart': return <PopcornCart side={p.x < 0 ? -1 : 1} />;
      // The Seaside Fair (Big Top & Boardwalk, 13 Dec 2026).
      case 'balloonBunch': return <BalloonBunch seed={p.x * 13 + p.z * 7} />;
      case 'pierLamp': return <PierLamp seed={p.x * 13 + p.z * 7} />;
      case 'deckchairs': return <Deckchairs color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'flossStall': return <FlossStall seed={p.x * 13 + p.z * 7} />;
      case 'rowBoat': return <RowBoat color={p.color} seed={p.x * 13 + p.z * 7} />;
      // The Speedway (coin shop, 14 Dec 2026).
      case 'grandstand': return <Grandstand color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'coneCluster': return <ConeCluster seed={p.x * 13 + p.z * 7} />;
      case 'tireHeap': return <TireHeap seed={p.x * 13 + p.z * 7} />;
      case 'flagPole': return <FlagPole color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'winnersPodium': return <WinnersPodium side={p.x < 0 ? -1 : 1} />;
      case 'strawBales': return <StrawBales seed={p.x * 13 + p.z * 7} />;
      // The Treehouse (coin shop, 14 Dec 2026).
      case 'tireSwing': return <TireSwing seed={p.x * 13 + p.z * 7} out={p.x < 0 ? -1 : 1} />;
      case 'birdNest': return <BirdNest seed={p.x * 13 + p.z * 7} />;
      case 'birdHouse': return <BirdHouse color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'ropeBridge': return <RopeBridge />;
      case 'acornBasket': return <AcornBasket seed={p.x * 13 + p.z * 7} />;
      // The Campsite (coin shop, 14 Dec 2026).
      case 'tallPine': return <TallPine seed={p.x * 13 + p.z * 7} />;
      case 'picnicTable': return <PicnicTable seed={p.x * 13 + p.z * 7} />;
      case 'campCooler': return <CampCooler color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'logStack': return <LogStack seed={p.x * 13 + p.z * 7} />;
      case 'owlStump': return <OwlStump seed={p.x * 13 + p.z * 7} />;
      case 'campChairs': return <CampChairs color={p.color} seed={p.x * 13 + p.z * 7} out={p.x < 0 ? -1 : 1} />;
      case 'packPile': return <PackPile seed={p.x * 13 + p.z * 7} />;
      case 'campJetty': return <CampJetty seed={p.x * 13 + p.z * 7} />;
      // Mini Golf (coin shop, 14 Dec 2026).
      case 'flowerTub': return <FlowerTub color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'parkBench': return <ParkBench seed={p.x * 13 + p.z * 7} out={p.x < 0 ? -1 : 1} />;
      case 'golfCastle': return <GolfCastle />;
      case 'fountainPond': return <FountainPond seed={p.x * 13 + p.z * 7} />;
      case 'scoreFlag': return <ScoreFlag color={p.color} seed={p.x * 13 + p.z * 7} />;
      // The Aquarium (coin shop, 14 Dec 2026).
      case 'hallBench': return <HallBench seed={p.x * 13 + p.z * 7} out={p.x < 0 ? -1 : 1} />;
      case 'ropePosts': return <RopePosts seed={p.x * 13 + p.z * 7} across={p.z < -8} />;
      case 'fishSign': return <FishSign color={p.color} picture={Math.round(Math.abs(p.z) * 10)} seed={p.x * 13 + p.z * 7} />;
      case 'bubbleTube': return <BubbleTube seed={p.x * 13 + p.z * 7} />;
      // The Bakery (coin shop, 14 Dec 2026).
      case 'flourSacks': return <FlourSacks seed={p.x * 13 + p.z * 7} out={p.x < 0 ? -1 : 1} />;
      case 'kneadTable': return <KneadTable />;
      case 'coolingRack': return <CoolingRack seed={p.x * 13 + p.z * 7} />;
      case 'catStool': return <CatStool />;
      case 'loafChalkboard': return <LoafChalkboard />;
      case 'jarShelf': return <JarShelf seed={p.x * 13 + p.z * 7} />;
      case 'counterBell': return <CounterBell seed={p.x * 13 + p.z * 7} />;
      case 'baguetteBasket': return <BaguetteBasket seed={p.x * 13 + p.z * 7} />;
      case 'rollingPins': return <RollingPins seed={p.x * 13 + p.z * 7} />;
      // The Bowling Alley (coin shop, 14 Dec 2026).
      case 'ballRack': return <BallRack seed={p.x * 13 + p.z * 7} turn={p.z > -8 ? (p.x < 0 ? Math.PI / 2 : -Math.PI / 2) : 0} />;
      case 'laneSeats': return <LaneSeats seed={p.x * 13 + p.z * 7} count={p.z > 0 ? 2 : 3} turn={p.z > 0 ? Math.PI : 0} />;
      case 'snackTable': return <SnackTable seed={p.x * 13 + p.z * 7} />;
      case 'prizeShelf': return <PrizeShelf seed={p.x * 13 + p.z * 7} />;
      case 'jukebox': return <Jukebox />;
      // The Construction Site (coin shop, 14 Dec 2026).
      case 'brickPallet': return <BrickPallet seed={p.x * 13 + p.z * 7} />;
      case 'cementBags': return <CementBags seed={p.x * 13 + p.z * 7} />;
      case 'pipeStack': return <PipeStack seed={p.x * 13 + p.z * 7} turn={p.z > -8 ? 0 : Math.PI / 2} />;
      case 'cableDrum': return <CableDrum seed={p.x * 13 + p.z * 7} />;
      case 'siteSkip': return <SiteSkip seed={p.x * 13 + p.z * 7} />;
      case 'skiPair': return <SkiPair seed={p.x * 13 + p.z * 7} />;
      case 'snowPine': return <SnowPine seed={p.x * 13 + p.z * 7} />;
      case 'slopeFlag': return <SlopeFlag seed={p.x * 13 + p.z * 7} />;
      case 'sledProp': return <SledProp seed={p.x * 13 + p.z * 7} />;
      case 'snowDrift': return <SnowDrift seed={p.x * 13 + p.z * 7} />;
      case 'cosyArmchair': return <CosyArmchair seed={p.x * 13 + p.z * 7} />;
      case 'firewoodRack': return <FirewoodRack seed={p.x * 13 + p.z * 7} />;
      case 'cocoaMug': return <CocoaMug seed={p.x * 13 + p.z * 7} />;
      case 'lodgeLamp': return <LodgeLamp seed={p.x * 13 + p.z * 7} />;
      case 'woolBlanket': return <WoolBlanket seed={p.x * 13 + p.z * 7} />;
      case 'saguaro': return <Saguaro seed={p.x * 13 + p.z * 7} />;
      case 'woodBarrel': return <WoodBarrel seed={p.x * 13 + p.z * 7} />;
      case 'hitchPost': return <HitchPost seed={p.x * 13 + p.z * 7} />;
      case 'wagonWheel': return <WagonWheel seed={p.x * 13 + p.z * 7} />;
      case 'waterTrough': return <WaterTrough seed={p.x * 13 + p.z * 7} />;
      case 'mineCart': return <MineCart seed={p.x * 13 + p.z * 7} />;
      case 'oreBucket': return <OreBucket seed={p.x * 13 + p.z * 7} />;
      case 'pickAxe': return <PickAxe seed={p.x * 13 + p.z * 7} />;
      case 'minerLamp': return <MinerLamp seed={p.x * 13 + p.z * 7} />;
      case 'amberCluster': return <AmberCluster seed={p.x * 13 + p.z * 7} />;
      case 'candelabra': return <Candelabra seed={p.x * 13 + p.z * 7} />;
      case 'bookStack': return <BookStack seed={p.x * 13 + p.z * 7} />;
      case 'manorCauldron': return <ManorCauldron seed={p.x * 13 + p.z * 7} />;
      case 'jackLantern': return <JackLantern seed={p.x * 13 + p.z * 7} />;
      case 'batFigure': return <BatFigure seed={p.x * 13 + p.z * 7} />;
      case 'bigPumpkin': return <BigPumpkin seed={p.x * 13 + p.z * 7} />;
      case 'cornStalk': return <CornStalk seed={p.x * 13 + p.z * 7} />;
      case 'fieldBale': return <FieldHayBale seed={p.x * 13 + p.z * 7} />;
      case 'fieldScarecrow': return <FieldScarecrow seed={p.x * 13 + p.z * 7} />;
      case 'squashVine': return <SquashVine seed={p.x * 13 + p.z * 7} />;
      case 'bigCrayon': return <BigCrayon seed={p.x * 13 + p.z * 7} />;
      case 'paintPot': return <PaintPot seed={p.x * 13 + p.z * 7} />;
      case 'scribbleTree': return <ScribbleTree seed={p.x * 13 + p.z * 7} />;
      case 'paperHouse': return <PaperHouse seed={p.x * 13 + p.z * 7} />;
      case 'paperStar': return <PaperStar seed={p.x * 13 + p.z * 7} />;
      case 'bigCog': return <BigCog seed={p.x * 13 + p.z * 7} />;
      case 'coilSpring': return <CoilSpring seed={p.x * 13 + p.z * 7} />;
      case 'pendulum': return <Pendulum seed={p.x * 13 + p.z * 7} />;
      case 'smallBell': return <SmallBell seed={p.x * 13 + p.z * 7} />;
      case 'gearStack': return <GearStack seed={p.x * 13 + p.z * 7} />;
      case 'kelpStalk': return <KelpStalk seed={p.x * 13 + p.z * 7} />;
      case 'seaUrchin': return <SeaUrchin seed={p.x * 13 + p.z * 7} />;
      case 'anemoneClump': return <AnemoneClump seed={p.x * 13 + p.z * 7} />;
      case 'starfishRock': return <StarfishRock seed={p.x * 13 + p.z * 7} />;
      case 'clamShell': return <ClamShell seed={p.x * 13 + p.z * 7} />;
      case 'wreckAnchor': return <WreckAnchor seed={p.x * 13 + p.z * 7} />;
      case 'wreckCannon': return <WreckCannon seed={p.x * 13 + p.z * 7} />;
      case 'wreckBarrel': return <WreckBarrel seed={p.x * 13 + p.z * 7} />;
      case 'mastStump': return <MastStump seed={p.x * 13 + p.z * 7} />;
      case 'wreckChest': return <WreckChest seed={p.x * 13 + p.z * 7} />;
      case 'roadRoller': return <RoadRoller turn={0.5} />;
      case 'culvertRings': return <CulvertRings seed={p.x * 13 + p.z * 7} />;
      // The Swimming Pool (coin shop, 14 Dec 2026).
      case 'sunLounger': return <SunLounger color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'poolParasol': return <PoolParasol color={p.color} seed={p.x * 13 + p.z * 7} />;
      case 'towelRack': return <TowelRack seed={p.x * 13 + p.z * 7} />;
      case 'showerPost': return <ShowerPost />;
      case 'palmTub': return <PalmTub seed={p.x * 13 + p.z * 7} />;
      // The Arcade (coin shop, 14 Dec 2026).
      case 'airHockey': return <AirHockey />;
      case 'arcadeStools': return <ArcadeStools seed={p.x * 13 + p.z * 7} />;
      case 'changeMachine': return <ChangeMachine seed={p.x * 13 + p.z * 7} />;
      case 'ticketMachine': return <TicketMachine seed={p.x * 13 + p.z * 7} />;
      case 'playCabinet': return <PlayCabinet seed={p.x * 13 + p.z * 7} played={p.z > -8} />;
      case 'pinballTable': return <PinballTable seed={p.x * 13 + p.z * 7} across={p.z < -8} />;
      case 'snackCounter': return <SnackCounter seed={p.x * 13 + p.z * 7} />;
      // The Train Station (coin shop, 14 Dec 2026).
      case 'stationBench': return <StationBench seed={p.x * 13 + p.z * 7} out={p.x < 0 ? 1 : -1} across={p.z < -8} />;
      case 'luggageCart': return <LuggageCart seed={p.x * 13 + p.z * 7} />;
      case 'railPlanter': return <RailPlanter seed={p.x * 13 + p.z * 7} />;
      case 'milkChurns': return <MilkChurns seed={p.x * 13 + p.z * 7} />;
      case 'goodsWagon': return <GoodsWagon seed={p.x * 13 + p.z * 7} />;
      case 'crossingSign': return <CrossingSign seed={p.x * 13 + p.z * 7} />;
      // The Skate Park (coin shop, 14 Dec 2026).
      case 'miniRamp': return <MiniRamp />;
      case 'grindLedge': return <GrindLedge />;
      case 'skateBench': return <SkateBench seed={p.x * 13 + p.z * 7} out={p.x < 0 ? 1 : -1} across={p.z < -8} />;
      case 'drinkFountain': return <DrinkFountain />;
      case 'bikeRack': return <BikeRack out={p.x < 0 ? -1 : 1} />;
      case 'parkTree': return <ParkTree seed={p.x * 13 + p.z * 7} />;
      case 'coneRow': return <ConeRow seed={p.x * 13 + p.z * 7} />;
      case 'boombox': return <Boombox />;
      // The Hedge Maze (coin shop, 14 Dec 2026).
      case 'gateArch': return <GateArch />;
      case 'gardenBench': return <GardenBench seed={p.x * 13 + p.z * 7} out={p.x < 0 ? 1 : -1} across={p.z < -8} />;
      case 'wheelbarrow': return <Wheelbarrow />;
      case 'stoneUrn': return <StoneUrn seed={p.x * 13 + p.z * 7} />;
      case 'topiaryTub': return <TopiaryTub seed={p.x * 13 + p.z * 7} />;
      case 'roseTub': return <RoseTub seed={p.x * 13 + p.z * 7} />;
      case 'birdBath': return <BirdBath />;
      // The Ice Rink (coin shop, 14 Dec 2026).
      case 'rinkBench': return <RinkBench seed={p.x * 13 + p.z * 7} out={p.x < 0 ? 1 : -1} across={p.z < -8} />;
      case 'aidRack': return <AidRack seed={p.x * 13 + p.z * 7} out={p.x < 0 ? 1 : -1} />;
      case 'rinkLockers': return <RinkLockers seed={p.x * 13 + p.z * 7} />;
      case 'rinkBanner': return <RinkBanner seed={p.x * 13 + p.z * 7} out={p.x < 0 ? 1 : -1} across={p.z < -8} />;
      // Lotus Pond (Bamboo & Blossom, 11 Dec 2026).
      case 'paperLantern': return <PaperLantern seed={p.x * 13 + p.z * 7} />;
      case 'lotusBloom': return <LotusBloom seed={p.x * 13 + p.z * 7} out={p.x < 0 ? -1 : 1} />;
      case 'rockLantern': return <RockLantern seed={p.x * 13 + p.z * 7} />;
      case 'willowTree': return <WillowTree seed={p.x * 13 + p.z * 7} />;
    }
  })();
  return (
    <group position={[p.x, 0, p.z]} scale={p.scale ?? 1}>
      {inner}
    </group>
  );
}

/* ── shared furniture, themed ─────────────────────────────────────── */

/**
 * What shelters the retreat.
 *
 * David, 26 Aug 2026: "not every arena needs to have the same castle
 * toppers on the bottom corners of the screen, make everything about
 * every arena unique."
 *
 * He is describing the retreat canopies. They sit at x ±3.3, z 5.35 —
 * the two bottom corners of the frame, the closest things to the camera
 * and among the largest — and they were one cone on one post in all
 * sixteen battlefields, repainted. A cone on a post is a turret roof, so
 * every arena had a castle turret in each bottom corner no matter what
 * the rest of it was built of.
 *
 * The same was true of the jail: nine identical iron bars behind every
 * far wall, in a coral reef and on a rooftop alike. That is jails.tsx's
 * job now, with one design per board rather than one per structure.
 */
function RetreatShelter({ theme }: { theme: ArenaTheme }) {
  const r = theme.retreat;
  switch (theme.structure) {
    case 'snowFence':
      // A lean-to board under a load of snow.
      return (
        <>
          <mesh position={[0, 1.34, 0]} rotation={[0.26, 0, 0]}>
            <boxGeometry args={[1.5, 0.08, 1.1]} />
            <meshStandardMaterial color={r.post} roughness={0.95} />
          </mesh>
          <mesh position={[0, 1.46, -0.06]} rotation={[0.26, 0, 0]} scale={[1, 0.34, 1]}>
            <sphereGeometry args={[0.72, 12, 8]} />
            <meshStandardMaterial color="#f7fafc" roughness={0.8} />
          </mesh>
        </>
      );
    case 'adobe':
      // A reed sunshade, flat and square against a vertical sun.
      return (
        <>
          <mesh position={[0, 1.4, 0]} rotation={[0, 0.3, 0]}>
            <boxGeometry args={[1.5, 0.07, 1.5]} />
            <meshStandardMaterial color={r.canopy} roughness={1} />
          </mesh>
          {([-0.45, 0, 0.45] as const).map((o, k) => (
            <mesh key={k} position={[o, 1.46, 0]} rotation={[0, 0.3, 0]}>
              <boxGeometry args={[0.09, 0.05, 1.5]} />
              <meshStandardMaterial color={r.post} roughness={1} />
            </mesh>
          ))}
        </>
      );
    case 'basalt':
      // A brazier: a bowl of embers hung off the post.
      return (
        <>
          <mesh position={[0, 1.36, 0]}>
            <cylinderGeometry args={[0.5, 0.32, 0.34, 10]} />
            <meshStandardMaterial color="#2e2226" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.52, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.44, 12]} />
            <meshBasicMaterial color={r.canopy} />
          </mesh>
        </>
      );
    case 'logPile':
      // A split-log A-frame.
      return (
        <>
          {([-1, 1] as const).map((s, k) => (
            <mesh key={k} position={[s * 0.34, 1.36, 0]} rotation={[0, 0, s * 0.55]}>
              <boxGeometry args={[0.14, 1.1, 1.2]} />
              <meshStandardMaterial color={k === 0 ? r.post : r.canopy} roughness={1} />
            </mesh>
          ))}
        </>
      );
    case 'iceBlocks':
      // A block of ice with a light frozen inside it (boardKits.tsx).
      return <IceShelter theme={theme} />;
    case 'stalagmite':
      // A crystal hung point-down, glowing.
      return (
        <mesh position={[0, 1.2, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.42, 1, 6]} />
          <meshStandardMaterial
            color={r.canopy}
            emissive={r.canopy}
            emissiveIntensity={0.4}
            roughness={0.3}
          />
        </mesh>
      );
    case 'cloudBalustrade':
      // A little cloud caught on the post, a gold ring through it.
      return <SkyShelter theme={theme} />;
    case 'airlock':
      // A landing beacon: a ring light on a short mast.
      return (
        <>
          <mesh position={[0, 1.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.52, 0.09, 8, 16]} />
            <meshStandardMaterial color={r.post} roughness={0.35} metalness={0.6} />
          </mesh>
          <mesh position={[0, 1.5, 0]}>
            <sphereGeometry args={[0.17, 10, 8]} />
            <meshBasicMaterial color={r.canopy} />
          </mesh>
        </>
      );
    case 'driftwood':
      // A sail stretched off the post as a windbreak.
      return (
        <>
          <mesh position={[0.02, 1.1, 0]} rotation={[0, 0, -0.22]}>
            <boxGeometry args={[1.3, 0.9, 0.04]} />
            <meshStandardMaterial color={r.canopy} roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 1.56, 0]}>
            <sphereGeometry args={[0.11, 8, 6]} />
            <meshStandardMaterial color={r.post} roughness={0.9} />
          </mesh>
        </>
      );
    case 'gingerbread':
      // A lollipop, because of course.
      return (
        <>
          <mesh position={[0, 1.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.4, 0.16, 8, 16]} />
            <meshStandardMaterial color={r.canopy} roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.5, 0]}>
            <sphereGeometry args={[0.26, 10, 8]} />
            <meshStandardMaterial color="#fff0f7" roughness={0.35} />
          </mesh>
        </>
      );
    case 'mossStone':
      // A cage of fireflies swinging from the post.
      return (
        <>
          <mesh position={[0, 1.24, 0]}>
            <sphereGeometry args={[0.3, 10, 8]} />
            <meshStandardMaterial
              color={r.canopy}
              emissive={r.canopy}
              emissiveIntensity={0.45}
              roughness={0.4}
            />
          </mesh>
          {([0, 1, 2, 3] as const).map((k) => (
            <mesh key={k} position={[0, 1.24, 0]} rotation={[0, (k * Math.PI) / 4, 0]}>
              <torusGeometry args={[0.33, 0.025, 6, 14]} />
              <meshStandardMaterial color={r.post} roughness={0.8} />
            </mesh>
          ))}
        </>
      );
    case 'shipHull':
      // A ship's lantern on a gallows arm.
      return (
        <>
          <mesh position={[0.22, 1.5, 0]}>
            <boxGeometry args={[0.5, 0.07, 0.07]} />
            <meshStandardMaterial color={r.post} roughness={0.9} />
          </mesh>
          <mesh position={[0.42, 1.26, 0]}>
            <cylinderGeometry args={[0.19, 0.22, 0.36, 8]} />
            <meshBasicMaterial color={r.canopy} />
          </mesh>
        </>
      );
    case 'picket':
      // A birdhouse, gable roof and all.
      return (
        <>
          <mesh position={[0, 1.26, 0]}>
            <boxGeometry args={[0.52, 0.5, 0.5]} />
            <meshStandardMaterial color="#f7f4ea" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.6, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[0.46, 0.32, 4]} />
            <meshStandardMaterial color={r.canopy} roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.28, 0.26]}>
            <cylinderGeometry args={[0.11, 0.11, 0.03, 10]} />
            <meshStandardMaterial color={r.post} roughness={0.9} />
          </mesh>
        </>
      );
    case 'coralRim':
      // A sea fan, standing edge-on in the current.
      return (
        <>
          <mesh position={[0, 1.2, 0]} scale={[1, 0.9, 0.14]}>
            <sphereGeometry args={[0.62, 10, 8]} />
            <meshStandardMaterial color={r.canopy} roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.2, 0]} scale={[0.72, 0.66, 0.2]}>
            <sphereGeometry args={[0.62, 8, 6]} />
            <meshStandardMaterial color={r.post} roughness={0.75} />
          </mesh>
        </>
      );
    case 'parapet':
      // A street lamp: a shade with the bulb glowing under it.
      return (
        <>
          <mesh position={[0, 1.44, 0]}>
            <cylinderGeometry args={[0.14, 0.5, 0.3, 10]} />
            <meshStandardMaterial color={r.post} roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[0, 1.24, 0]}>
            <sphereGeometry args={[0.2, 10, 8]} />
            <meshBasicMaterial color={r.canopy} />
          </mesh>
        </>
      );
    case 'fernRock':
      // Dino Valley: a crown of big drooping fern leaves, like a cycad.
      return (
        <>
          {([0, 1, 2, 3, 4, 5] as const).map((k) => (
            <mesh
              key={k}
              position={[Math.cos((k * Math.PI) / 3) * 0.3, 1.38, Math.sin((k * Math.PI) / 3) * 0.3]}
              rotation={[0, -(k * Math.PI) / 3, -0.45]}
              scale={[0.42, 0.05, 0.14]}
            >
              <sphereGeometry args={[1, 10, 6]} />
              <meshStandardMaterial color={k % 2 ? '#4f8a30' : '#6aa844'} roughness={0.85} />
            </mesh>
          ))}
          <mesh position={[0, 1.44, 0]}>
            <sphereGeometry args={[0.1, 8, 6]} />
            <meshStandardMaterial color={r.canopy} roughness={0.9} />
          </mesh>
        </>
      );
    case 'sunstone':
      // The Sun Temple: a sun standard on the post, a gold disc with
      // rays round it. Flat and small: a sun seen from above, not a
      // parasol.
      return (
        <>
          <mesh position={[0, 1.42, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.05, 20]} />
            <meshStandardMaterial color={r.canopy} roughness={0.35} metalness={0.5} />
          </mesh>
          <mesh position={[0, 1.43, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.07, 16]} />
            <meshBasicMaterial color="#fff0b0" />
          </mesh>
          {([0, 1, 2, 3, 4, 5, 6, 7] as const).map((k) => {
            const a = (k * Math.PI) / 4;
            return (
              <mesh key={k} position={[Math.cos(a) * 0.42, 1.42, Math.sin(a) * 0.42]} rotation={[0, -a, -Math.PI / 2]}>
                <coneGeometry args={[0.06, 0.22, 4]} />
                <meshStandardMaterial color={r.canopy} roughness={0.35} metalness={0.5} />
              </mesh>
            );
          })}
        </>
      );
    case 'lanternWall':
      // The Moon Garden: a paper lantern hung from the post.
      return (
        <>
          <mesh position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.26, 0.26, 0.42, 12]} />
            <meshBasicMaterial color={r.canopy} />
          </mesh>
          {[0.98, 1.42].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <cylinderGeometry args={[0.28, 0.28, 0.04, 12]} />
              <meshStandardMaterial color={r.post} roughness={0.8} />
            </mesh>
          ))}
          <mesh position={[0, 1.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.27, 0.012, 6, 16]} />
            <meshStandardMaterial color="#9a2f2a" roughness={0.6} />
          </mesh>
        </>
      );
    case 'icedBiscuit':
      // The Gingerbread Village: a marshmallow canopy, a fat white
      // cylinder with a rounded top, on the post.
      return (
        <>
          <mesh position={[0, 1.3, 0]}>
            <cylinderGeometry args={[0.42, 0.42, 0.3, 16]} />
            <meshStandardMaterial color={r.canopy} roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.45, 0]} scale={[1, 0.35, 1]}>
            <sphereGeometry args={[0.42, 16, 10]} />
            <meshStandardMaterial color={r.canopy} roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.58, 0]} scale={[1, 0.7, 1]}>
            <sphereGeometry args={[0.07, 8, 6]} />
            <meshStandardMaterial color="#f2a4c6" roughness={0.4} />
          </mesh>
        </>
      );
    case 'stringLights':
      // The Twinkle Market: a bandstand roof, a cone with a lit lamp
      // under it and snow on top.
      return (
        <>
          <mesh position={[0, 1.42, 0]}>
            <coneGeometry args={[0.7, 0.4, 8]} />
            <meshStandardMaterial color={r.post} roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.6, 0]}>
            <coneGeometry args={[0.5, 0.14, 8]} />
            <meshStandardMaterial color="#eef3f8" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.18, 0]}>
            <sphereGeometry args={[0.1, 10, 8]} />
            <meshBasicMaterial color={r.canopy} />
          </mesh>
          <mesh position={[0, 1.7, 0]}>
            <sphereGeometry args={[0.06, 8, 6]} />
            <meshBasicMaterial color="#e8c25a" />
          </mesh>
        </>
      );
    case 'ironGlass':
      // The Butterfly House: a basket of flowers hanging from the post.
      return <GlasshouseShelter theme={theme} />;
    case 'whitewash':
      // Lighthouse Point: the lifeboat shed's roof, a life ring on it.
      return <LifeboatShelter theme={theme} />;
    case 'mossLogs':
      // Rainforest Falls: a little hut on stilts, thatched with palm leaves.
      return <StiltHut theme={theme} />;
    case 'bambooFence':
      // Panda Grove: a little pavilion roof, its corners turned up.
      return <PandaPavilion theme={theme} />;
    case 'listsFence':
      // The Jousting Field: the royal viewing stand, a little crowd under a striped awning.
      return <ViewingStand theme={theme} />;
    case 'lacquerRail':
      // Lotus Pond: a moon gate, a round red ring on a little wall, with a bench.
      return <MoonGateShelter theme={theme} />;
    case 'hoardRock':
      // Dragon's Peak: a cave mouth in a lump of rock, a lantern hung in it.
      return <CaveMouth theme={theme} />;
    case 'dryStone':
      // Kite Hill: a young tree, its crown a few low lumps of leaf with blossom on them.
      return <SaplingShelter theme={theme} />;
    case 'ringKerb':
      // The Big Top: the ringmaster's stand, a striped round stand with his hat or his megaphone left on it.
      return <RingStand theme={theme} />;
    case 'pierRail':
      // The Seaside Fair: an ice-cream kiosk's striped roof, a giant cornet or an ice lolly lying on it.
      return <IceCreamKiosk theme={theme} />;
    case 'tireBarrier':
      // The Speedway: a pit board, a spare wheel lying flat with a chequered disc for its hub.
      return <PitBoard theme={theme} />;
    case 'plankRailing':
      // The Treehouse: a bird table on a bracket, a flat tray of seed with a bird at it.
      return <BirdTable theme={theme} />;
    case 'logFence':
      // The Campsite: a big camp lantern seen from above, a round cap with a ring of lit glass round it.
      return <CampLantern theme={theme} />;
    case 'brickKerb':
      // Mini Golf: a pail of golf balls seen from above, a ring of painted tin heaped with balls.
      return <BallPail theme={theme} />;
    case 'tankGlass':
      // The Aquarium: a fish bowl seen from above, a round rim of glass with one fish going round in it.
      return <FishBowl theme={theme} />;
    case 'glassCase':
      // The Bakery: a bread board with a cut loaf on one post and a plate of cookies on the other, both seen from above.
      return <BakeryShelter theme={theme} />;
    case 'paintedIron':
      // The Train Station: a pocket watch on one post and a conductor's cap on the other, both seen from above.
      return <StationShelter theme={theme} />;
    case 'quarterPipe':
      // The Skate Park: a helmet on one post and a skateboard lying on its back on the other, both seen from above.
      return <SkateShelter theme={theme} />;
    case 'laneWood':
      // The Bowling Alley: a pair of two-tone shoes on one post and a house ball in a ring on the other, both seen from above.
      return <BowlingShelter theme={theme} />;
    case 'cabinetRow':
      // The Arcade: a stick and three buttons on a round plate on one post and a cup of tokens on the other, both seen from above.
      return <ArcadeShelter theme={theme} />;
    case 'boxHedge':
      // The Hedge Maze: the gardener's sun hat on one post and a trug of cut roses on the other, both seen from above.
      return <HedgeShelter theme={theme} />;
    case 'poolCoping':
      // The Swimming Pool: a lifebuoy on one post and a kickboard with a pair of flip-flops on the other, both seen from above.
      return <PoolShelter theme={theme} />;
    case 'dasherBoard':
      // The Ice Rink: a pair of mittens on one post and a mug of hot chocolate on the other, both seen from above.
      return <RinkShelter theme={theme} />;
    case 'blockFormwork':
      // The Construction Site: a hard hat on one post and a traffic cone on the other, both seen from above.
      return <SiteShelter theme={theme} />;
    case 'barnacleHull':
      // The Sunken Galleon: a lifebuoy on one post and a conch shell on the other, both seen from above.
      return <WreckShelter theme={theme} />;
    case 'kelpRocks':
      // The Kelp Forest: a starfish on one post and a purple urchin on the other, both seen from above.
      return <KelpShelter theme={theme} />;
    case 'gearWall':
      // The Clock Tower: a cog on one post and a clock face on the other, both seen from above.
      return <ClockShelter theme={theme} />;
    case 'paperFence':
      // Crayon Valley: a pencil on one post and a rubber on the other, both seen from above.
      return <CrayonShelter theme={theme} />;
    case 'railFence':
      // The Pumpkin Patch: a pumpkin on one post and a fall leaf on the other, both seen from above.
      return <PumpkinShelter theme={theme} />;
    case 'manorStone':
      // The Haunted Manor: a candle on one post and a little bat on the other, both seen from above.
      return <ManorShelter theme={theme} />;
    case 'mineBeams':
      // The Gold Mine: a lantern on one post and a pickaxe on the other, both seen from above.
      return <MineShelter theme={theme} />;
    case 'hitchRail':
      // Frontier Town: a cowboy hat on one post and a horseshoe on the other, both seen from above.
      return <TownShelter theme={theme} />;
    case 'logWall':
      // The Fireside Lodge: a mug of cocoa on one post and a woolly mitten on the other, both seen from above.
      return <LodgeShelter theme={theme} />;
    case 'slopeFence':
      // The Ski Slope: a ski on one post and a pair of goggles on the other, both seen from above.
      return <SlopeShelter theme={theme} />;
    case 'blocks':
    default:
      // A pinwheel, four coloured vanes.
      return (
        <>
          {([0, 1, 2, 3] as const).map((k) => (
            <mesh
              key={k}
              position={[
                Math.cos((k * Math.PI) / 2) * 0.34,
                1.42,
                Math.sin((k * Math.PI) / 2) * 0.34,
              ]}
              rotation={[0, (k * Math.PI) / 2, 0.3]}
            >
              <boxGeometry args={[0.56, 0.05, 0.34]} />
              <meshStandardMaterial
                color={[r.canopy, r.pool, r.padA, r.post][k]}
                roughness={0.55}
              />
            </mesh>
          ))}
          <mesh position={[0, 1.42, 0]}>
            <sphereGeometry args={[0.13, 8, 6]} />
            <meshStandardMaterial color={r.post} roughness={0.6} />
          </mesh>
        </>
      );
  }
}

/** The retreat row on the player's side, at the shared coordinates. */
function ThemedRetreat({
  theme,
  padColors,
}: { theme: ArenaTheme } & ArenaProps) {
  const r = theme.retreat;
  return (
    <group>
      {/*
        Two meshes per pad, not one, and the reason is the sixteen themes.

        The pad TOP is the lane's prisoner colour — that is the whole
        point of it: your red soldier walks out to the red square. But
        sixteen battlefields painting the same six squares would rub out
        most of what tells snow from sand from deck plating down here. So
        the theme's own stone keeps the row, as a slightly wider base the
        colour sits on, and shows as a rim around every pad.

        Falls back to the theme's two-tone row when no round is being
        played (see ArenaProps), which is also what makes this safe to
        render before the units exist.
      */}
      {RETREAT_XS.map((x, i) => {
        const themed = i % 2 === 0 ? r.padA : r.padB;
        const lane = padColors?.[i] ?? null;
        return (
          <group key={`pad-${i}`} position={[x, 0, RETREAT_Z]}>
            <mesh position={[0, 0.014, 0]}>
              <boxGeometry args={[0.78, 0.028, 0.78]} />
              <meshStandardMaterial color={themed} roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.015, 0]}>
              <boxGeometry args={[0.62, 0.03, 0.62]} />
              <meshStandardMaterial color={lane ?? themed} roughness={0.9} />
            </mesh>
          </group>
        );
      })}
      {RETREAT_POST_XS.map((x, i) => (
        <group key={`post-${i}`} position={[x, 0, RETREAT_POST_Z]}>
          <mesh position={[0, 0.7, 0]}>
            <cylinderGeometry args={[0.06, 0.07, 1.4, 8]} />
            <meshStandardMaterial color={r.post} roughness={0.7} />
          </mesh>
          <RetreatShelter theme={theme} />
        </group>
      ))}
      <group position={[RETREAT_POOL[0], 0, RETREAT_POOL[1]]}>
        <mesh position={[0, 0.09, 0]}>
          <cylinderGeometry args={[RETREAT_POOL_RADIUS + 0.18, RETREAT_POOL_RADIUS + 0.24, 0.18, 16]} />
          <meshStandardMaterial color={theme.wall.cap} roughness={0.9} />
        </mesh>
        {theme.look.pit.water ? (
          // A water world's pool moves like its moat does.
          <WaterSurface
            look={{ shallow: r.pool, deep: troughOf(r.pool), foam: '#f2fbff', opacity: 1 }}
            shape="round"
            size={[RETREAT_POOL_RADIUS * 2, RETREAT_POOL_RADIUS * 2]}
            flow={[0.05, 0.03]}
            position={[0, 0.19, 0]}
          />
        ) : (
          <mesh position={[0, 0.19, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[RETREAT_POOL_RADIUS, 16]} />
            <meshStandardMaterial color={r.pool} roughness={0.2} />
          </mesh>
        )}
      </group>
      {RETREAT_PROPS.map(([x, z], i) => (
        <mesh key={`crate-${i}`} position={[x, 0.26, z]} rotation={[0, i * 0.5, 0]}>
          <boxGeometry args={[0.5, 0.5, 0.5]} />
          <meshStandardMaterial color={r.post} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/*
  The sky component used to live here: a sun disc at (9, 13, -22), sixty
  stars at z -24, and one big celestial body — a moon, the Earth, an
  aurora, a rainbow — at z -23.

  It is gone because none of it was ever visible. The camera looks almost
  straight down from (0, 19.5, 5.8) with a 17-degree tilt and a 46-degree
  lens; anything past z -10.5 falls outside that cone no matter how high
  it is hung, because height moves a distant object further UP the frame
  and out of it rather than into view. Sixteen arenas were each building
  a sky nobody could see.

  The theme data still describes one (ArenaTheme.sky), and deliberately:
  the Inventory thumbnails are drawn wide and DO show the sun, the stars
  and the aurora — see assets/arenas/make-themed-art.py, which reads
  those very fields. What was wrong was rendering it in 3D.
*/

/* ── what the tray is BUILT of ────────────────────────────────────── */

/** Where the crest ring turns, i.e. the outside face of the wall. */
const RIM_END_X = halfW + wallThickness / 2;
const RIM_END_Z = halfD + wallThickness / 2;

/**
 * A thin bar along each wall, corner to corner.
 *
 * Not WALL_RUNS scaled down: those carry the wall's own width, so a bar
 * cut from them is as broad as the wall is thick and hides whatever
 * stands on the coping underneath it. These are 0.12 across and reach
 * the true corners, so a handrail looks like a handrail.
 */
const RAIL_RUNS: [number, number, number, number][] = [
  [-RIM_END_X, 0, 0.12, RIM_END_Z * 2],
  [RIM_END_X, 0, 0.12, RIM_END_Z * 2],
  [0, -RIM_END_Z, RIM_END_X * 2, 0.12],
  [0, RIM_END_Z, RIM_END_X * 2, 0.12],
];

/** The four wall runs, as [centreX, centreZ, width, depth]. */
const WALL_RUNS: [number, number, number, number][] = [
  [-(halfW + wallThickness / 2), 0, wallThickness, innerDepth + wallThickness * 2],
  [halfW + wallThickness / 2, 0, wallThickness, innerDepth + wallThickness * 2],
  [0, -(halfD + wallThickness / 2), innerWidth, wallThickness],
  [0, halfD + wallThickness / 2, innerWidth, wallThickness],
];

/**
 * The rim of the tray, in whatever this world is actually built of.
 *
 * David, 26 Aug 2026, twice. First: "the arenas all don't have to look
 * like castles. They can be something that makes sense for the arena
 * name, like how the space station doesn't look like a castle." That got
 * four shared kinds. Then, straight back: "you just used the same like 4
 * different templates for the arenas now, make them all unique."
 *
 * He is right both times, and for the same reason: a SKYLINE is what you
 * recognise a place by. One skyline across sixteen arenas is one place in
 * sixteen colours; four skylines is four. So there are sixteen, and no
 * two battlefields share a crest or a corner piece.
 *
 * Nothing here may affect play and nothing here does — the tray the dice
 * bounce in is byte-for-byte identical under all sixteen, and the suite
 * asserts the wall geometry never reads this field.
 */
function ThemedCrest({ theme, rim }: { theme: ArenaTheme; rim: RimSpot[] }) {
  const cap = theme.wall.cap;
  const accent = theme.tower.roof;

  switch (theme.structure) {
    /* ── ladder (and the two season-pass boards) ─────────────────── */

    /*
      These eight are built in boardKits.tsx since the October 2026 board
      redesign, each from its own shape language and each with its
      repeated pieces instanced. The cases stay here, one per board, so
      this switch still shows at a glance that every structure has a
      crest of its own.
    */
    case 'snowFence':
      return <SnowCrest theme={theme} rim={rim} />;
    case 'adobe':
      return <AdobeCrest theme={theme} rim={rim} />;
    case 'basalt':
      return <BasaltCrest theme={theme} rim={rim} />;
    case 'logPile':
      return <LogCrest theme={theme} rim={rim} />;
    case 'iceBlocks':
      return <IceCrest theme={theme} rim={rim} />;
    case 'stalagmite':
      return <StalagmiteCrest theme={theme} rim={rim} />;
    case 'cloudBalustrade':
      return <SkyCrest theme={theme} rim={rim} />;
    case 'airlock':
      return <MoonCrest theme={theme} rim={rim} />;

    /* ── store ───────────────────────────────────────────────────── */

    /*
      The eight store boards build their walls in storeBoards.tsx, one
      component each, from instanced parts — a picket fence is a hundred
      and fifty pickets and a brick wall two hundred bricks, which is one
      draw call there and would be hundreds here. The board redesign
      (18 Oct 2026, docs/board-redesign.md) is what they answer; the
      history of each one's earlier crest is in git.
    */
    case 'driftwood':
    case 'gingerbread':
    case 'mossStone':
    case 'shipHull':
    case 'picket':
    case 'coralRim':
    case 'parapet':
    case 'blocks':
    // Dino Valley, the first money-only board (20 Oct 2026).
    case 'fernRock':
    // Season 2 of the pass, Sun & Moon (21 Oct 2026).
    case 'sunstone':
    case 'lanternWall':
    // Sugar & Snow (8 Nov 2026).
    case 'icedBiscuit':
    case 'stringLights':
    // Wind & Wings (11 Dec 2026): the Butterfly House.
    case 'ironGlass':
    // Rumble & Rain (11 Dec 2026): Lighthouse Point.
    case 'whitewash':
    // Rumble & Rain (11 Dec 2026): Rainforest Falls.
    case 'mossLogs':
    // Bamboo & Blossom (11 Dec 2026): Panda Grove.
    case 'bambooFence':
    // Bamboo & Blossom (11 Dec 2026): Lotus Pond.
    case 'lacquerRail':
    // Shield & Scale (11 Dec 2026): the Jousting Field.
    case 'listsFence':
    // Shield & Scale (13 Dec 2026): Dragon's Peak.
    case 'hoardRock':
    // Wind & Wings (13 Dec 2026): Kite Hill.
    case 'dryStone':
    // Big Top & Boardwalk (13 Dec 2026): the Big Top.
    case 'ringKerb':
    // Big Top & Boardwalk (13 Dec 2026): the Seaside Fair.
    case 'pierRail':
    // Coin shop (14 Dec 2026): the Speedway.
    case 'tireBarrier':
    // Coin shop (14 Dec 2026): the Treehouse.
    case 'plankRailing':
    // Coin shop (14 Dec 2026): the Campsite.
    case 'logFence':
    // Coin shop (14 Dec 2026): Mini Golf.
    case 'brickKerb':
    // Coin shop (14 Dec 2026): the Aquarium.
    case 'tankGlass':
    // Coin shop (14 Dec 2026): the Bakery.
    case 'glassCase':
    // Coin shop (14 Dec 2026): the Train Station.
    case 'paintedIron':
    // Coin shop (14 Dec 2026): the Skate Park.
    case 'quarterPipe':
    // Coin shop (14 Dec 2026): the Bowling Alley.
    case 'laneWood':
    // Coin shop (14 Dec 2026): the Arcade.
    case 'cabinetRow':
    // Coin shop (14 Dec 2026): the Hedge Maze.
    case 'boxHedge':
    // Coin shop (14 Dec 2026): the Swimming Pool.
    case 'poolCoping':
    // Coin shop (14 Dec 2026): the Ice Rink.
    case 'dasherBoard':
    // Coin shop (14 Dec 2026): the Construction Site.
    case 'blockFormwork':
    case 'barnacleHull':
    case 'kelpRocks':
    case 'gearWall':
    case 'paperFence':
    case 'railFence':
    case 'manorStone':
    case 'mineBeams':
    case 'hitchRail':
    case 'logWall':
    case 'slopeFence':
    default:
      return <StoreCrest theme={theme} />;
  }
}

/** What stands at the four corners — one piece per world, like the crest. */
function ThemedCorners({
  theme,
  wallMaterial,
}: {
  theme: ArenaTheme;
  wallMaterial: THREE.Material;
}) {
  const roof = theme.tower.roof;
  const cap = theme.wall.cap;

  const piece = (s: ArenaStructure) => {
    switch (s) {
      // The eight redesigned boards: boardKits.tsx, one corner each.
      case 'snowFence':
        return <SnowCorner theme={theme} wallMaterial={wallMaterial} />;
      case 'adobe':
        return <AdobeCorner theme={theme} wallMaterial={wallMaterial} />;
      case 'basalt':
        return <BasaltCorner theme={theme} wallMaterial={wallMaterial} />;
      case 'logPile':
        return <LogCorner theme={theme} wallMaterial={wallMaterial} />;
      case 'iceBlocks':
        return <IceCorner theme={theme} wallMaterial={wallMaterial} />;
      case 'stalagmite':
        return <StalagmiteCorner theme={theme} wallMaterial={wallMaterial} />;
      case 'cloudBalustrade':
        return <SkyCorner theme={theme} wallMaterial={wallMaterial} />;
      case 'airlock':
        return <MoonCorner theme={theme} wallMaterial={wallMaterial} />;
      // The store boards' corners live with their walls, in storeBoards.tsx.
      case 'driftwood':
      case 'gingerbread':
      case 'mossStone':
      case 'shipHull':
      case 'picket':
      case 'coralRim':
      case 'parapet':
      case 'blocks':
      case 'fernRock':
      case 'sunstone':
      case 'lanternWall':
      case 'icedBiscuit':
      case 'stringLights':
      case 'ironGlass':
      case 'whitewash':
      case 'mossLogs':
      case 'bambooFence':
      case 'lacquerRail':
      case 'listsFence':
      case 'hoardRock':
      case 'dryStone':
      case 'ringKerb':
      case 'pierRail':
      case 'tireBarrier':
      case 'plankRailing':
      case 'logFence':
      case 'brickKerb':
      case 'tankGlass':
      case 'glassCase':
      case 'paintedIron':
      case 'quarterPipe':
      case 'laneWood':
      case 'cabinetRow':
      case 'boxHedge':
      case 'poolCoping':
      case 'dasherBoard':
      case 'blockFormwork':
      case 'barnacleHull':
      case 'kelpRocks':
      case 'gearWall':
      case 'paperFence':
      case 'railFence':
      case 'manorStone':
      case 'mineBeams':
      case 'hitchRail':
      case 'logWall':
      case 'slopeFence':
      default:
        return <StoreCorner theme={theme} />;
    }
  };

  return (
    <group>
      {CORNER_TOWERS.map(({ x, z }, i) => (
        <group key={`corner-${i}`} position={[x, 0, z]}>
          {/*
            The NEAR pair (bottom of the screen) is a low capped post in
            the board's own wall, not the full corner piece. Domes, water
            tanks, roofs and lollipops that close to an almost-overhead
            camera are big discs over the pads — they read as umbrellas
            (David, 18 Oct 2026: "get rid of the umbrellas at the bottom
            of the arenas where it's unnecessary"). The far pair keeps the
            board's real corner, small and at the top where it reads.
          */}
          {z > 0 ? <NearCornerPost theme={theme} wallMaterial={wallMaterial} /> : piece(theme.structure)}
        </group>
      ))}
    </group>
  );
}

/** The near corner: a squared post at wall height with the board's cap. */
function NearCornerPost({ theme, wallMaterial }: { theme: ArenaTheme; wallMaterial: THREE.Material }) {
  const side = wallThickness + 0.125;
  return (
    <>
      <mesh material={wallMaterial} position={[0, (wallHeight + 0.125) / 2, 0]}>
        <boxGeometry args={[side, wallHeight + 0.125, side]} />
      </mesh>
      <mesh position={[0, wallHeight + 0.125 + 0.0625, 0]}>
        <boxGeometry args={[side + 0.125, 0.125, side + 0.125]} />
        <meshStandardMaterial color={theme.wall.cap} roughness={0.85} />
      </mesh>
    </>
  );
}

/**
 * A themed board's floor picture, from the cache or painted now.
 *
 * A function rather than inline in the component so the background
 * warm-up (warmArenas.ts) asks for EXACTLY the same key: everything the
 * picture is built from is in it, so repainting a theme's colours can
 * never hand back the old picture.
 */
export function themedFloorTexture(id: string, theme: ArenaTheme): THREE.Texture {
  const f = floorSpec(theme);
  return cachedTexture(floorKey(id, theme), () => createTraySurface(theme.structure, f.paint, f.world));
}

/** A themed board's ground picture, the same way. */
export function themedGroundTexture(id: string, theme: ArenaTheme): THREE.Texture {
  const g = groundSpec(theme);
  return cachedTexture(groundKey(id, theme), () => createGroundSurface(theme.structure, g.paint, g.repeat));
}

const floorSpec = (theme: ArenaTheme) => ({
  paint: { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap },
  world: [innerWidth + wallThickness * 2, innerDepth + wallThickness * 2] as [number, number],
});
const groundSpec = (theme: ArenaTheme) => ({
  paint: { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap },
  repeat: GROUND_SPAN / 6.5,
});

export function floorKey(id: string, theme: ArenaTheme): string {
  const { world } = floorSpec(theme);
  return (
    `themed-floor-${id}-${theme.structure}-${theme.floor.a}-${theme.floor.b}` +
    `-${theme.wall.cap}-${world[0]}x${world[1]}`
  );
}

export function groundKey(id: string, theme: ArenaTheme): string {
  return (
    `themed-ground-${id}-${theme.structure}-${theme.meadow}-${theme.hill}` +
    `-${theme.mountain ?? theme.wall.cap}`
  );
}

/**
 * Paint a themed board's floor and ground in the background, a slice at
 * a time, under the keys the board reads. For the warm-up.
 */
export function paintThemedSurfaces(
  id: string,
  theme: ArenaTheme,
  schedule: (run: () => void) => void,
  onDone: () => void,
): void {
  const f = floorSpec(theme);
  const g = groundSpec(theme);
  paintInBackground(floorKey(id, theme), () => startTraySurface(theme.structure, f.paint, f.world), schedule, () =>
    paintInBackground(groundKey(id, theme), () => startGroundSurface(theme.structure, g.paint, g.repeat), schedule, onDone),
  );
}

/**
 * A themed board's floor and ground as jobs, for the loading screen: the
 * equipped board is painted under the title card, under the same keys
 * the board reads, so it opens on its real floor rather than a stand-in.
 */
export function themedSurfaceJobs(id: string, theme: ArenaTheme): { step(): boolean }[] {
  const f = floorSpec(theme);
  const g = groundSpec(theme);
  return [
    surfaceJob(floorKey(id, theme), () => startTraySurface(theme.structure, f.paint, f.world)),
    surfaceJob(groundKey(id, theme), () => startGroundSurface(theme.structure, g.paint, g.repeat)),
  ].filter((job): job is { step(): boolean } => job !== null);
}

/**
 * The floor and ground to draw NOW, and the real ones when they are
 * painted.
 *
 * David, 21 Oct 2026: "I want the arenas to load much faster when you
 * click on them to view them." Opening a board whose floor the warm-up
 * had not reached painted it on the tap — up to 360ms on a desktop, a
 * second on a phone. Now the tap gets a quick low-detail floor at once
 * (a sixteenth of the work) while the real one is painted between
 * frames, and the board swaps it in a moment later; a board whose
 * pictures are cached gets them straight away as before.
 */
function useProgressiveSurface(key: string, quick: () => THREE.Texture, start: () => import('./groundTexture').SurfaceJob): THREE.Texture {
  const first = useMemo(() => progressiveTexture(key, quick, start), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [texture, setTexture] = useState(first.texture);
  useEffect(() => {
    let alive = true;
    setTexture(first.texture);
    first.ready?.then((t) => {
      if (alive) setTexture(t);
    });
    return () => {
      alive = false;
    };
  }, [first]);
  return texture;
}

/* ── the arena itself ─────────────────────────────────────────────── */

export function ThemedArena({
  theme,
  id,
  padColors,
}: { theme: ArenaTheme; id: string } & ArenaProps) {
  /*
    The tray floor, painted for THIS battlefield.

    It used to be `createFlagstoneTexture(theme.floor.a)` — one colour,
    one painter — so all sixteen arenas rolled their dice on the same
    grey eight-by-eight grid, and `theme.floor.b` was never read by
    anything. That grid is most of what is on screen, which is a large
    part of why David called the new maps unfinished.
  */
  const f = floorSpec(theme);
  const floorTexture = useProgressiveSurface(
    floorKey(id, theme),
    () => createTraySurface(theme.structure, f.paint, f.world, QUICK_DENSITY),
    () => startTraySurface(theme.structure, f.paint, f.world),
  );

  /* The ground outside it, in the same material family a shade duller. */
  const g = groundSpec(theme);
  const groundTexture = useProgressiveSurface(
    groundKey(id, theme),
    () => createGroundSurface(theme.structure, g.paint, g.repeat, QUICK_DENSITY),
    () => startGroundSurface(theme.structure, g.paint, g.repeat),
  );

  const wallMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: theme.wall.color,
        roughness: 0.85,
        metalness: theme.wall.metalness ?? 0,
      }),
    [theme.wall.color, theme.wall.metalness],
  );

  const rim = useMemo(() => buildRim(), []);

  /*
    Relief and glow, for the surfaces that paint them (groundTexture.ts,
    SIDE): a bump map the key light rakes, and an emissive map for lava,
    crystal and aurora that shines whatever the rig. Null everywhere
    else, so the other boards draw exactly as before.
  */
  const kit = BOARD_KITS[theme.structure];
  const floorExtras = surfaceExtras(floorTexture);
  const groundExtras = surfaceExtras(groundTexture);
  const floorRef = useRef<THREE.Mesh>(null);
  const groundRef = useRef<THREE.Mesh>(null);
  const breath = useMemo(() => floorBreath(theme.structure), [theme.structure]);
  useBoardLive(floorRef, floorExtras.glow ? breath : undefined);
  useBoardLive(groundRef, groundExtras.glow ? breath : undefined);

  return (
    <group>
      {/* Tray floor */}
      <mesh ref={floorRef} position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[innerWidth + wallThickness * 2, innerDepth + wallThickness * 2]} />
        <meshStandardMaterial
          map={floorTexture}
          roughness={0.95}
          bumpMap={floorExtras.bump}
          bumpScale={kit?.relief ?? 1}
          emissiveMap={floorExtras.glow}
          emissive={floorExtras.glow ? '#ffffff' : '#000000'}
        />
      </mesh>

      {/*
        The world's ground.

        Everything that used to stand on it — five hills at |x| 12, three
        mountain cones at z -19, clouds at z -13, the sun, the stars and
        the one big sky body — is gone, and its going is the point rather
        than a saving. The camera (cameraFit.ts) frames x ±3.9 and z from
        -10.5 to 7.8. Not one of those things was ever inside that box on
        any phone, so all of them were cost with no picture: the arenas
        really were a tray in a wash of flat colour, which is what David
        was looking at.

        What replaces them is a textured ground and a bank at the very
        back — both of which ARE in frame.
      */}
      <mesh ref={groundRef} position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[GROUND_SPAN, GROUND_SPAN]} />
        <meshStandardMaterial
          map={groundTexture}
          roughness={1}
          bumpMap={groundExtras.bump}
          bumpScale={kit?.relief ?? 1}
          emissiveMap={groundExtras.glow}
          emissive={groundExtras.glow ? '#ffffff' : '#000000'}
        />
      </mesh>

      {/*
        What lies past the ground on a store board — the sea, the reef's
        drop-off, fireflies. Flat or small, never a bank; see below.
      */}
      <StoreBackdrop theme={theme} />

      {/*
        There is no horizon bank here, and there must not be one.

        A previous version put a squashed sphere of radius 7.5 at z -10.4
        "to give the world an edge to end at". A sphere of radius 7.5 at
        z -10.4 reaches forward to z -2.9 — past the far wall of the tray
        at -5.1 — and stood 3.3 high against a wall 1.4 high. It did not
        read as a horizon. It filled the top third of the screen with a
        featureless dome sitting on top of the jail, and David's whole
        reaction to it was "what is this giant blob".

        The lesson is the one this file keeps relearning: the camera is
        near top-down and very tight, so anything placed BEHIND the board
        is not far away, it is directly above the part of the board you
        care about. The ground plane and its texture are the backdrop.
        Nothing else belongs back there.
      */}

      {/*
        The jail is chosen by the arena's id, not its structure: the
        structure is what the WALLS are made of, and walls get rebuilt.
        See jailKinds.ts.
      */}
      <Jail
        kind={ARENA_JAILS[id as ThemedArenaId]}
        platform={theme.jail.platform}
        bars={theme.jail.bars}
      />
      <ThemedRetreat theme={theme} padColors={padColors} />

      {/* Standing scenery. */}
      {theme.props.map((p, i) => (
        <Prop key={`prop-${i}`} p={p} />
      ))}

      {/* The far haze and the idle life, for the boards that have them. */}
      <BoardScenery theme={theme} />

      {/* Walls */}
      <mesh material={wallMaterial} position={[-(halfW + wallThickness / 2), wallHeight / 2, 0]}>
        <boxGeometry args={[wallThickness, wallHeight, innerDepth + wallThickness * 2]} />
      </mesh>
      <mesh material={wallMaterial} position={[halfW + wallThickness / 2, wallHeight / 2, 0]}>
        <boxGeometry args={[wallThickness, wallHeight, innerDepth + wallThickness * 2]} />
      </mesh>
      <mesh material={wallMaterial} position={[0, wallHeight / 2, -(halfD + wallThickness / 2)]}>
        <boxGeometry args={[innerWidth, wallHeight, wallThickness]} />
      </mesh>
      <mesh material={wallMaterial} position={[0, wallHeight / 2, halfD + wallThickness / 2]}>
        <boxGeometry args={[innerWidth, wallHeight, wallThickness]} />
      </mesh>

      {/* What the rim and the corners are made of — merlons only where
          the place is actually a castle. */}
      <ThemedCrest theme={theme} rim={rim} />
      <ThemedCorners theme={theme} wallMaterial={wallMaterial} />
    </group>
  );
}
