import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { isWaterPit } from '../src/arena/hazardShapes';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, PRIZE_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  TEMPLATE: one season-pass battlefield's own tests. Copy to
  tests/<id>.test.ts, fill in WHAT below, add one line to tests/run.ts.
  Everything here is specific to this one board; the rules every board
  shares are in arenaShape, hazards, arena, water, itemBlurbs and memory.

  The values below are the Twinkle Market's, which is how this template
  was proven to run (11 Dec 2026).
*/
const WHAT = {
  id: 'treasurevault',
  name: 'Treasure Vault',
  structure: 'safeDeposit',
  jail: 'vaultDoor',
  mound: 'coinHeap',
  pit: 'bankChute',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'chute', mound: 'coin heap', sink: 'Clunk! A dice fell down the chute!' },
  blurb: 'A bank vault of gold bars and gems.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/treasurevaultLife.tsx',
  lifeComponent: 'TreasurevaultLife',
  /**
   * The lane the life walks, as world points to project through the
   * game's camera: far ends of whatever moves round the tray. Heads are
   * about 0.7 high, so each point is checked at y 0 and y 0.7.
   */
  lane: [
    [3.5, 5.55], [3.5, -9.0], [-3.5, -9.0], [-3.5, 5.55],
  ] as [number, number][],
} as const;

type Id = keyof typeof ARENA_THEMES;
const id = WHAT.id as Id;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

suite(`${WHAT.name} · an event battlefield with a kit of its own`, () => {
  test('it is a cup prize and nothing else', () => {
    assert(THEMED_ARENA_META[id].prize === true, 'not an event battlefield');
    assertEqual(THEMED_ARENA_META[id].name, WHAT.name, 'its name');
    assertEqual(ARENA_UNLOCKS[id], undefined, 'it is on the trophy ladder');
    assertEqual(ARENA_PRICES[id], undefined, 'it is for sale');
    assert(THEMED_ARENA_META[id].pass !== true && THEMED_ARENA_META[id].paid !== true, 'it has another route');
    assert(PRIZE_ARENAS.includes(id), 'not listed with the event battlefields');
    assert(!PASS_ARENAS.includes(id), 'it is on the pass');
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

suite(`${WHAT.name} · it is a vault and not a pirate's hoard`, () => {
  test('nothing a player reads names a chest, a map or a pirate, and nothing has a number on it', () => {
    const words = [THEMED_ARENA_META[id].name, ARENA_BLURBS[id], ARENA_THEMES[id].look.words.pit, ARENA_THEMES[id].look.words.mound, ARENA_THEMES[id].look.words.sink].join(' ');
    assert(!/chest|map|pirate|skull|\bdie\b/i.test(words), `"${words}"`);
  });
});
