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
import { FLYERS, KITE_SPAN, KITE_SWING, KITE_DOWNWIND, MILL, OAK, TRAY_EDGE_X, TUFTS, WIND_X, WIND_Z, kiteAt, meadowSpots } from '../src/arena/kitehillPlace';
import type { KitePose } from '../src/arena/kitehillPlace';
import { PIT_MODES } from '../src/arena/pitShader';
import { DIE_FACE_COLORS } from '../src/game/colors';

/*
  Kite Hill, Season 5 of the pass, Wind & Wings (built 13 Dec 2026).
  Everything here is specific to this one board; the rules every board
  shares are in arenaShape, hazards, arena, water, itemBlurbs and memory.

  What is its own: six children fly six kites over the walls, and a
  kite is a big bright thing in the air beside a tray of dice. So the
  tests that matter most here hold the kites OFF the tray, clear of the
  wall under them and inside the frame, for every moment of their
  flight; and hold the children inside the frame and clear of what
  stands against the wall.
*/
const WHAT = {
  id: 'kitehill',
  name: 'Kite Hill',
  structure: 'dryStone',
  jail: 'picnicBasket',
  mound: 'molehill',
  pit: 'rabbitHole',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'rabbit hole', mound: 'molehill', sink: 'Whoops! A dice fell down a rabbit hole!' },
  blurb: 'Kites swooping over a windy hill.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/kiteLife.tsx',
  lifeComponent: 'KiteLife',
  /**
   * Nothing walks round this board. What stands in the strips is the six
   * children, and these are the outside edges of where they stand, as
   * world points to project through the game's camera (each is checked
   * at y 0 and y 0.7; the test further down checks the hats).
   */
  lane: FLYERS.map((f) => [f.x + f.side * 0.26, f.z] as [number, number]),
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

/* ── what is this board's own ─────────────────────────────────────── */

const phones = [['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const;

function cameraFor(aspect: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera();
  fitCamera(camera, aspect);
  return camera;
}

/** Every moment of ten minutes of flying, five times a second. */
function eachMoment(visit: (i: number, pose: KitePose, t: number) => void): void {
  const pose: KitePose = { x: 0, y: 0, z: 0, lean: 0, pitch: 0 };
  for (let i = 0; i < FLYERS.length; i++) {
    for (let t = 0; t < 600; t += 0.2) visit(i, kiteAt(i, t, pose), t);
  }
}

suite(`${WHAT.name} · six children and six kites`, () => {
  const { innerWidth, wallThickness, wallHeight } = TUNING.tray;

  test('there are six, three a side, and no two kites are the same shape', () => {
    assertEqual(FLYERS.length, 6, 'how many children');
    assertEqual(new Set(FLYERS.map((f) => f.shape)).size, 6, 'different kite shapes');
    assertEqual(FLYERS.filter((f) => f.side < 0).length, 3, 'children on the left');
    for (const f of FLYERS) assert(Math.sign(f.x) === f.side, `the child at (${f.x}, ${f.z}) is on the wrong side`);
  });

  test('nothing a child wears or flies could be taken for the colour of a die face', () => {
    const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    assertEqual(DIE_FACE_COLORS.length, 6, 'the face colours');
    let nearest = Infinity;
    for (const f of FLYERS) {
      for (const c of [f.a, f.b, f.hat, f.top]) {
        for (const face of DIE_FACE_COLORS) {
          const [r, g, b] = rgb(c);
          const [fr, fg, fb] = rgb(face.hex);
          const far = Math.hypot(r - fr, g - fg, b - fb);
          nearest = Math.min(nearest, far);
          assert(far >= 60, `${c} on the ${f.shape} kite's child is ${far.toFixed(0)} from ${face.label}`);
        }
      }
    }
    note(`${WHAT.name}: the nearest any kite or hat comes to a face colour is ${nearest.toFixed(0)} (of 441)`);
  });

  test('no kite is ever over the tray', () => {
    assertEqual(TRAY_EDGE_X, innerWidth / 2, 'where the tray ends');
    let closest = Infinity;
    eachMoment((i, pose) => {
      // Its whole span, whichever way it is turned.
      closest = Math.min(closest, Math.abs(pose.x) - KITE_SPAN / 2 - TRAY_EDGE_X);
    });
    note(`${WHAT.name}: the nearest any kite's edge comes to the tray is ${closest.toFixed(2)} outside it`);
    assert(closest > 0, `a kite's edge comes ${(-closest).toFixed(2)} over the tray`);
  });

  test('no kite dips into the stones on top of the wall', () => {
    // The tallest cope stands 0.44 above the wall (kitehillBoard.tsx: 0.06 + 0.29 + 0.09).
    const copes = wallHeight + 0.44;
    let lowest = Infinity;
    eachMoment((i, pose) => {
      // Its tail end is its lowest point: half its length down the slope it flies at.
      lowest = Math.min(lowest, pose.y - (KITE_SPAN / 2) * Math.sin(pose.pitch));
    });
    note(`${WHAT.name}: the lowest any kite's tail comes is ${lowest.toFixed(2)}; the copes reach ${copes.toFixed(2)}`);
    assert(lowest > copes, `a kite's tail comes down to ${lowest.toFixed(2)}, into the copes at ${copes.toFixed(2)}`);
  });

  test('every kite stays inside the frame, on both phones', () => {
    for (const [label, aspect] of phones) {
      const camera = cameraFor(aspect);
      let worst = 0;
      const p = new THREE.Vector3();
      eachMoment((i, pose) => {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            p.set(pose.x + (sx * KITE_SPAN) / 2, pose.y, pose.z + (sz * KITE_SPAN) / 2).project(camera);
            worst = Math.max(worst, Math.abs(p.x), Math.abs(p.y));
          }
        }
      });
      note(`${WHAT.name}, ${label}: the kites reach ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 0.99, `${label}: a kite leaves the frame (${worst.toFixed(3)})`);
    }
  });

  test('every child, hat and all, is inside the frame with room to spare', () => {
    for (const [label, aspect] of phones) {
      const camera = cameraFor(aspect);
      let worst = 0;
      for (const f of FLYERS) {
        // The hat is the widest and highest thing about a child: 0.3 out from the middle, 1.0 up.
        for (const y of [0, 1.0]) {
          const p = new THREE.Vector3(f.x + f.side * 0.3, y, f.z + 0.3).project(camera);
          worst = Math.max(worst, Math.abs(p.x), Math.abs(p.y));
        }
      }
      note(`${WHAT.name}, ${label}: the children reach ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 0.97, `${label}: a child is at the very edge of the frame (${worst.toFixed(3)})`);
    }
  });

  test('a child stands outside the wall, and not on anything that stands against it', () => {
    const outX = innerWidth / 2 + wallThickness;
    for (const f of FLYERS) {
      assert(Math.abs(f.x) - 0.2 > outX, `the child at (${f.x}, ${f.z}) is in the wall`);
      for (const p of ARENA_THEMES[id].props) {
        if (Math.sign(p.x) !== f.side || Math.abs(p.z) > 6) continue;
        const gap = Math.abs(p.z - f.z);
        assert(gap >= 0.5, `the child at z ${f.z} stands on the ${p.kind} at z ${p.z}`);
      }
    }
  });

  test('no kite is drawn over the next child', () => {
    /*
      From overhead a kite 2.3 up looks about 0.65 further up the board
      than it is. So a kite is seen between (z - downwind - swing - 0.65)
      and (z - downwind + swing) of its own child, half its span either
      way, and the next child up the board has to stand beyond that.
    */
    const reach = KITE_DOWNWIND + KITE_SWING + 0.65 + KITE_SPAN / 2;
    for (const side of [-1, 1]) {
      const zs = FLYERS.filter((f) => f.side === side).map((f) => f.z).sort((a, b) => b - a);
      for (let k = 1; k < zs.length; k++) {
        assert(zs[k - 1] - zs[k] >= reach - 0.45, `children at z ${zs[k - 1]} and ${zs[k]} are too close: the kite reaches ${reach.toFixed(2)}`);
      }
    }
  });

  test('the wind socks stand where no kite flies', () => {
    for (const p of ARENA_THEMES[id].props) {
      if (p.kind !== 'windSock') continue;
      for (const f of FLYERS) {
        if (Math.sign(p.x) !== f.side) continue;
        assert(p.z > f.z + 1, `the wind sock at z ${p.z} is under the kite flown from z ${f.z}`);
      }
    }
  });

  test('the windmill and the oak stand where the life thinks they do', () => {
    const at = (kind: string) => ARENA_THEMES[id].props.find((p) => p.kind === kind);
    const mill = at('hillWindmill');
    const oak = at('oakTree');
    assert(mill !== undefined && oak !== undefined, 'no windmill or no oak');
    assertEqual(`${mill?.x},${mill?.z}`, `${MILL.x},${MILL.z}`, 'the windmill');
    assertEqual(`${oak?.x},${oak?.z}`, `${OAK.x},${OAK.z}`, 'the oak');
  });
});

suite(`${WHAT.name} · the wind, the meadow and the burrow`, () => {
  test('everything agrees which way the wind blows', () => {
    // Up the screen and a little to the right: world -z, +x. The floor's grass is combed the same way.
    assert(WIND_Z < 0 && WIND_X > 0, 'the wind does not blow up the board');
    assert(Math.abs(Math.hypot(WIND_X, WIND_Z) - 1) < 0.01, 'the wind is not a unit vector');
    const painter = code('src/arena/groundTexture.ts');
    assert(painter.includes(`const HILL_WIND_X = ${WIND_X};`), 'the floor is combed another way across');
    assert(painter.includes(`const HILL_WIND_Y = ${-WIND_Z};`), 'the floor is combed another way along');
  });

  test('the long grass and the daisies grow only where nothing stands', () => {
    const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
    const spots = meadowSpots(TUFTS, 7, 0.08);
    assert(TUFTS <= 160, `${TUFTS} tufts: every one is a matrix rewritten twenty times a second, and they crowd the strips`);
    assert(spots.length >= 120, `only ${spots.length} tufts found room`);
    assertEqual(JSON.stringify(meadowSpots(TUFTS, 7, 0.08)), JSON.stringify(spots), 'the same meadow every time');
    for (const s of spots) {
      assert(
        Math.abs(s.x) > innerWidth / 2 + wallThickness || Math.abs(s.z) > innerDepth / 2 + wallThickness,
        `a tuft at (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) is on the tray`,
      );
      for (const f of FLYERS) assert(Math.hypot(s.x - f.x, s.z - f.z) > 0.3, 'a tuft under a child');
      for (const p of ARENA_THEMES[id].props) {
        assert(Math.hypot(s.x - p.x, s.z - p.z) > 0.2, `a tuft in the ${p.kind} at (${p.x}, ${p.z})`);
      }
    }
  });

  test('the rabbit hole has a burrow drawn down it, with the rabbit', () => {
    assert(PIT_MODES.burrow !== undefined, 'no burrow mode in the pit shader');
    assert(/rabbitHole: \{ mode: 'burrow'/.test(code('src/arena/hazardShapes.ts')), 'the rabbit hole is not drawn as a burrow');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(/#elif MODE == 17/g) ?? []).length, 2, 'the burrow needs its sides AND its bottom');
  });

  test('a tick of the life makes nothing new', () => {
    // Every tick is `(t: number) => { ... }` inside a useMemo; none may allocate.
    for (const file of [WHAT.lifeFile, 'src/arena/kitehillBoard.tsx']) {
      const src = code(file);
      const ticks = src.split('() => (t: number) => {').slice(1).map((rest) => rest.slice(0, rest.indexOf('\n    },\n')));
      assert(ticks.length > 0, `${file} has no ticks`);
      for (const body of ticks) {
        assert(!/\bnew\s/.test(body), `${file}: a tick allocates with new`);
        assert(!/=>\s*[({]/.test(body), `${file}: a tick makes a closure`);
      }
    }
  });

  test('the sails are leaned back to face the camera, and turn slowly', () => {
    const board = code('src/arena/kitehillBoard.tsx');
    const lean = Number(/const SAIL_LEAN = ([0-9.]+);/.exec(board)?.[1]);
    assert(lean > 0.7 && lean < 1.2, `the sails lean ${lean}: edge on from overhead, or flat on their backs`);
    const rate = Number(/rotation\.z = -\(t \* ([0-9.]+) \+ phase\)/.exec(board)?.[1]);
    // At twenty frames a second, a sail must move less than a quarter of the gap to the next.
    assert(rate > 0 && rate / 20 < Math.PI / 8, `the sails turn ${rate} a second`);
  });
});
