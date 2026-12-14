import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { isWaterPit } from '../src/arena/hazardShapes';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';
import { buildPit } from '../src/arena/hazardShapes';
import { DRAGONFLY_STOPS, frogLeaves, KOI } from '../src/arena/lotusLife';
import { KOI_LENGTH, koiLoop } from '../src/arena/lotusPlace';

/*
  Lotus Pond's own tests (Bamboo & Blossom, 13 Dec 2026). Everything
  here is specific to this one board; the rules every board shares are
  in arenaShape, hazards, arena, water, itemBlurbs and memory.
*/
const WHAT = {
  id: 'lotuspond',
  name: 'Lotus Pond',
  structure: 'lacquerRail',
  jail: 'lanternCage',
  mound: 'steppingStones',
  pit: 'koiPond',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'koi pond', mound: 'stepping stones', sink: 'Splash! A dice fell in with the koi!' },
  blurb: 'Koi, lanterns and a pond at dusk.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/lotusLife.tsx',
  lifeComponent: 'LotusLife',
  /**
   * The lane the life uses, as world points to project through the
   * game's camera: far ends of whatever moves round the tray. Koi and
   * frogs are low and have tests of their own below; these are the
   * furthest the dragonflies go, checked on the water and 0.7 up.
   */
  lane: [
    [3.3, 3.4], [3.6, -4.4], [2.6, -8.6], [-2.6, -8.6], [-3.6, -4.4], [-3.3, 3.4],
  ] as [number, number][],
} as const;

type Id = keyof typeof ARENA_THEMES;
const id = WHAT.id as Id;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

suite(`${WHAT.name} · a pass battlefield with a kit of its own`, () => {
  test('it is won on the pass and nowhere else', () => {
    assert(THEMED_ARENA_META[id].pass === true, 'not a pass battlefield');
    assertEqual(THEMED_ARENA_META[id].name, WHAT.name, 'its name');
    assertEqual(ARENA_UNLOCKS[id], undefined, 'it is on the trophy ladder');
    assertEqual(ARENA_PRICES[id], undefined, 'it is for sale');
    assert(PASS_ARENAS.includes(id), 'not listed with the pass battlefields');
    assert(!STORE_ARENAS.includes(id), 'it is on the coin shelf');
    assert(ARENAS[id] !== undefined, 'not in the registry');
  });

  test('its walls, jail, bump and pit are its own, and say what they are', () => {
    const t = ARENA_THEMES[id];
    assertEqual(t.structure, WHAT.structure, 'what it is built of');
    assertEqual(ARENA_JAILS[id], WHAT.jail, 'its jail');
    assertEqual(t.look.mound.kind, WHAT.mound, 'its bump');
    assertEqual(t.look.pit.kind, WHAT.pit, 'its pit');
    assertEqual(t.look.pit.water === true, WHAT.water, 'whether the pit is water');
    assertEqual(isWaterPit(t.look.pit.kind), WHAT.water, 'whether the pit is DRAWN as water');
    assertEqual(t.look.words.pit, WHAT.words.pit, "the pit's name");
    assertEqual(t.look.words.mound, WHAT.words.mound, "the bump's name");
    assertEqual(t.look.words.sink, WHAT.words.sink, 'the message when a die falls in');
    assert(!/[—–]/.test(t.look.words.sink), 'a long dash in the message');
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('the strips beside the walls stay clear for the life', () => {
    /*
      Whatever moves on this board moves round the OUTSIDE of the tray. A
      prop has to stand against the wall (x about ±3.05), in the band
      beyond the far wall, or in a far corner; never out in the lane.
    */
    for (const p of ARENA_THEMES[id].props) {
      const inBand = p.z <= -8.7;
      const againstWall = Math.abs(p.x) >= 3.0 && Math.abs(p.x) <= 3.1;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      assert(inBand || againstWall || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is out in the lane`);
    }
  });
});

suite(`${WHAT.name} · the life`, () => {
  const life = code(WHAT.lifeFile);

  test('it is mounted, by structure, in BoardScenery', () => {
    const kits = code('src/arena/boardKits.tsx');
    assert(
      new RegExp(`theme\\.structure === '${WHAT.structure}' && <${WHAT.lifeComponent}\\b`).test(kits),
      `boardKits.tsx never mounts <${WHAT.lifeComponent} /> for '${WHAT.structure}'`,
    );
  });

  test('it rides the shared clock and brings no frame loop of its own', () => {
    assert(/useSceneryTick\(/.test(life), 'nothing in it is on the scenery clock');
    for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
      assert(!life.includes(banned), `${WHAT.lifeFile} uses ${banned}`);
    }
  });

  test('every texture it builds goes through the app-wide cache', () => {
    // The Twinkle Market's own leak (9 Nov 2026): a DataTexture in a bare useMemo.
    const built = (life.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
    const cached = (life.match(/cachedTexture\(/g) ?? []).length;
    assert(built <= cached, `${built} textures built, ${cached} cachedTexture calls`);
  });

  test('its lane is off the tray and inside both phone frames', () => {
    const outX = TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness;
    const outZ = TUNING.tray.innerDepth / 2 + TUNING.tray.wallThickness;
    for (const [x, z] of WHAT.lane) {
      assert(Math.abs(x) > outX || Math.abs(z) > outZ, `(${x}, ${z}) is on the tray`);
    }
    for (const [label, aspect] of [['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const) {
      const camera = new THREE.PerspectiveCamera();
      fitCamera(camera, aspect);
      let worst = 0;
      for (const [x, z] of WHAT.lane) {
        for (const y of [0, 0.7]) {
          const ndc = new THREE.Vector3(x, y, z).project(camera);
          worst = Math.max(worst, Math.abs(ndc.x), Math.abs(ndc.y));
        }
      }
      note(`${WHAT.name}, ${label}: the lane reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the life leaves the frame`);
    }
  });
});


suite(`${WHAT.name} · the koi, the frogs and the dragonflies keep to the water`, () => {
  const outX = TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness;
  const outZ = TUNING.tray.innerDepth / 2 + TUNING.tray.wallThickness;
  const iPhone15 = new THREE.PerspectiveCamera();
  fitCamera(iPhone15, 393 / 852);
  /** How far toward the edge of an iPhone 15's frame a point is: 1 is the edge. */
  const reach = (x: number, y: number, z: number) => {
    const ndc = new THREE.Vector3(x, y, z).project(iPhone15);
    return Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
  };

  test('every koi swims its whole loop in the pond, clear of the deck, the posts and the edge of the phone', () => {
    const at = new THREE.Vector3();
    const posts = ARENA_THEMES[id].props.filter((p) => p.kind === 'paperLantern' || p.kind === 'rockLantern');
    let worst = 0;
    for (const [, cx, cz, across, along, sideways, speed, start, size] of KOI) {
      const half = (KOI_LENGTH * size * 1.3) / 2;
      assert(Math.abs(speed) > 0.015 && Math.abs(speed) < 0.06, `a koi laps in ${(1 / Math.abs(speed)).toFixed(0)}s: about half a minute is the pace`);
      for (let k = 0; k < 200; k++) {
        koiLoop(start + k / 200, cx, cz, across, along, sideways, at);
        assert(Math.abs(at.x) > outX + 0.12 || Math.abs(at.z) > outZ + 1.9, `a koi swims under the deck at (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`);
        for (const p of posts) {
          assert(Math.hypot(at.x - p.x, at.z - p.z) > 0.2, `a koi swims through the ${p.kind} at (${p.x}, ${p.z})`);
        }
        worst = Math.max(worst, reach(at.x + Math.sign(at.x) * half * 0.3, 0, at.z));
      }
    }
    note(`${WHAT.name}: the koi reach ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    assert(worst < 0.97, 'a koi leaves the frame of an iPhone 15');
  });

  test('a frog hops between two leaves of one plant, both on the water and on screen', () => {
    const leaves = frogLeaves();
    assert(leaves.length >= 2, 'fewer than two frogs');
    for (const [ax, az, bx, bz] of leaves) {
      for (const [x, z] of [[ax, az], [bx, bz]]) {
        assert(Math.abs(x) > outX + 0.2, `a frog's leaf at (${x.toFixed(2)}, ${z.toFixed(2)}) is under the rail`);
        assert(reach(x + Math.sign(x) * 0.2, 0.3, z) < 1, `a frog at (${x.toFixed(2)}, ${z.toFixed(2)}) is off an iPhone 15`);
      }
      const hop = Math.hypot(bx - ax, bz - az);
      assert(hop > 0.4 && hop < 1.1, `a hop of ${hop.toFixed(2)}: too short to see or too long to believe`);
    }
  });

  test('no dragonfly hangs over the tray, or flies across it between two stops', () => {
    for (const stops of DRAGONFLY_STOPS) {
      stops.forEach(([x, y, z], i) => {
        const [nx, , nz] = stops[(i + 1) % stops.length];
        for (let k = 0; k <= 10; k++) {
          const px = x + ((nx - x) * k) / 10;
          const pz = z + ((nz - z) * k) / 10;
          assert(Math.abs(px) > outX + 0.25 || pz < -outZ - 2.2, `a dragonfly passes over the board at (${px.toFixed(2)}, ${pz.toFixed(2)})`);
        }
        assert(reach(x + Math.sign(x) * 0.32, y, z) < 1, `a dragonfly at (${x}, ${z}) is off an iPhone 15`);
      });
    }
  });

  test('the koi pond is drawn in few enough pieces', () => {
    const pit = buildPit(ARENA_THEMES[id].look.pit);
    let calls = 0;
    pit.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) calls++;
    });
    pit.dispose();
    note(`${WHAT.name}: the koi pond is ${calls} draw calls before its water`);
    assert(calls + 2 <= 25, `the koi pond is ${calls + 2} draw calls with its water`);
  });
});
