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
import { surfacePixels } from '../src/arena/groundTexture';
import { buildMound, buildPit } from '../src/arena/hazardShapes';
import { cheer, fenceParts } from '../src/arena/joustBoard';
import { fanfare, RIDE_SECONDS, rideHeading, rideWave, rideZ } from '../src/arena/joustLife';
import { HERALD, KNIGHT_HALF, KNIGHT_LANE_X, KNIGHT_SCALE, KNIGHT_Z_FAR, KNIGHT_Z_NEAR, LANE_POINTS } from '../src/arena/joustPlace';

/*
  The Jousting Field's own tests (Shield & Scale, 13 Dec 2026), from the
  season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.
*/
const WHAT = {
  id: 'joust',
  name: 'Jousting Field',
  structure: 'listsFence',
  jail: 'woodenStocks',
  mound: 'hayPile',
  pit: 'horseTrough',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'horse trough', mound: 'hay pile', sink: 'Splash! A dice fell in the horse trough!' },
  blurb: 'Knights on hobby horses at a joust.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/joustLife.tsx',
  lifeComponent: 'JoustLife',
  /** Where the life goes: the ends of the knights' ride and the herald's spot (joustPlace.ts). */
  lane: LANE_POINTS.map(([x, z]) => [x, z]) as [number, number][],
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

suite(`${WHAT.name} · the knights, the herald and the crowd`, () => {
  const theme = ARENA_THEMES[id];

  test('a knight, shield, lance and all, is inside an iPhone 15 from one end of his ride to the other', () => {
    const camera = new THREE.PerspectiveCamera();
    fitCamera(camera, 393 / 852);
    let worst = 0;
    for (const side of [-1, 1]) {
      for (const z of [KNIGHT_Z_NEAR, KNIGHT_Z_FAR]) {
        // His plume is a little over a unit up; his lance hand is the widest of him.
        for (const y of [0, 1.05]) {
          const ndc = new THREE.Vector3(side * (KNIGHT_LANE_X + KNIGHT_HALF), y, z).project(camera);
          worst = Math.max(worst, Math.abs(ndc.x));
        }
      }
    }
    note(`a knight's outside edge reaches ${(worst * 100).toFixed(0)}% of the way to an iPhone 15's edge`);
    assert(worst <= 1, 'a knight is cut off by the edge of the screen');
  });

  test('nothing wide stands where the knights ride', () => {
    /*
      "The people in twinkle market walk through the surrounding
      objects" (David). Here the knights do not go round anything: the
      stretch they ride has only narrow things against the fence, and
      the tents and the lance rack stand past the end of it.
    */
    const half: Record<string, number> = { baleStack: 0.17, tourneyBanner: 0.19 };
    // The cloth round a knight's waist is 0.19 from his middle, before he is drawn at his size.
    const inner = KNIGHT_LANE_X - 0.19 * KNIGHT_SCALE;
    let n = 0;
    for (const p of theme.props) {
      if (Math.abs(p.x) > 3.5 || p.z > KNIGHT_Z_NEAR + 0.5 || p.z < KNIGHT_Z_FAR - 0.5) continue;
      n++;
      assert(half[p.kind] !== undefined, `a ${p.kind} at (${p.x}, ${p.z}) is in the knights' way`);
      const edge = Math.abs(p.x) + half[p.kind] * (p.scale ?? 1);
      assert(edge <= inner + 0.02, `a ${p.kind} at (${p.x}, ${p.z}) reaches ${edge.toFixed(2)}, the knight comes in to ${inner.toFixed(2)}`);
    }
    assert(n >= 4, 'nothing at all stands along the ride');
    assert(Math.hypot(Math.abs(HERALD.x) - KNIGHT_LANE_X, HERALD.z - KNIGHT_Z_FAR) > 1.2, 'the knight turns on top of the herald');
  });

  test('a knight rides up, turns, rides back, turns, slowly, and waves only while he turns', () => {
    assert(RIDE_SECONDS >= 30, 'a trip up and back is quicker than half a minute');
    let last = rideZ(0);
    for (let i = 0; i <= 400; i++) {
      const u = i / 400;
      const z = rideZ(u);
      assert(z <= KNIGHT_Z_NEAR + 1e-9 && z >= KNIGHT_Z_FAR - 1e-9, `at ${u} he is off his strip (z ${z})`);
      assert(Math.abs(z - last) < 0.1, `he jumps at ${u}`);
      last = z;
      const moving = Math.abs(rideZ(u + 0.001) - z) > 1e-6;
      if (moving) assertEqual(rideWave(u), 0, `he waves on the move at ${u}`);
      // He faces the way he is going.
      if (moving) assert(Math.abs(Math.cos(rideHeading(u)) - Math.sign(rideZ(u + 0.001) - z)) < 1e-6, `he rides backwards at ${u}`);
    }
    assert(Math.abs(rideZ(1) - rideZ(0)) < 1e-9, 'the trip does not join up');
    assert(rideWave(0.45) > 0.9 && rideWave(0.95) > 0.9, 'he never waves');
    // The two set off from opposite ends: half a trip apart, one is far when the other is near.
    assert(Math.abs(rideZ(0.45) - KNIGHT_Z_FAR) < 1e-9 && Math.abs(rideZ(0.95) - KNIGHT_Z_NEAR) < 1e-9, 'the ends are not where the turns are');
  });

  test('the crowd cheers in a wave now and then, and the herald plays now and then, and both rest in between', () => {
    let up = 0;
    let resting = 0;
    for (let i = 0; i < 1100; i++) {
      const c = cheer(i / 100, 0);
      assert(c >= 0 && c <= 1, 'a cheer out of range');
      if (c > 0.05) up++;
      else resting++;
    }
    assert(up > 60 && resting > up * 2, `the crowd is up ${up} hundredths of a second in eleven`);
    assert(cheer(0.2, 0) !== cheer(0.2, 3), 'the whole row jumps as one');
    assertEqual(fanfare(8), 0, 'the trumpet is up between fanfares');
    assert(fanfare(2) > 0.95, 'the trumpet never comes up');
  });
});

suite(`${WHAT.name} · the fence, the floor and the traps`, () => {
  const theme = ARENA_THEMES[id];

  test('the fence goes round all four walls and stays on them', () => {
    const outX = TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness;
    const outZ = TUNING.tray.innerDepth / 2 + TUNING.tray.wallThickness;
    const inX = TUNING.tray.innerWidth / 2;
    const inZ = TUNING.tray.innerDepth / 2;
    const seen = { left: 0, right: 0, far: 0, near: 0 };
    const box = new THREE.Box3();
    const parts = fenceParts();
    for (const part of parts) {
      const [x, , z] = part.p ?? [0, 0, 0];
      if (x < -inX) seen.left++;
      else if (x > inX) seen.right++;
      else if (z < -inZ) seen.far++;
      else if (z > inZ) seen.near++;
      part.g.computeBoundingBox();
      box.copy(part.g.boundingBox!);
      // Nothing of it reaches more than a centimetre into the tray, where a die would seem to pass through it.
      const reach = Math.max(Math.abs(x), 0) - inX;
      const reachZ = Math.abs(z) - inZ;
      assert(reach > -0.012 || reachZ > -0.012, `a piece of the fence at (${x.toFixed(2)}, ${z.toFixed(2)}) is inside the tray`);
      assert(Math.abs(x) < outX + 0.5 && Math.abs(z) < outZ + 0.5, 'a piece of the fence is out on the grass');
      part.g.dispose();
    }
    assert(Math.abs(seen.left - seen.right) <= 2, `the long walls differ: ${seen.left} pieces and ${seen.right}`);
    assert(seen.far > 40 && seen.near > 40, 'an end wall has no fence');
    note(`the fence is ${parts.length} pieces in one draw call: ${seen.left} left, ${seen.right} right, ${seen.far} far, ${seen.near} near`);
  });

  test('the floor is a tiltyard: green turf, a cream tilt down the middle, a sand lane either side', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => {
      // The mean of a small patch, so one speck does not decide it.
      const c = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / 9;
      return c;
    };
    // Three rows clear of the shield and its ring, which are painted at the middle (y 102, out to 11).
    for (const y of [50, 80, 125]) {
      const chalk = at(56, y);
      const turf = at(50, y);
      const edge = at(14, y);
      assert(chalk[0] + chalk[1] + chalk[2] > turf[0] + turf[1] + turf[2] + 120, `no chalk line at y ${y}`);
      assert(turf[1] > turf[0] + 25 && turf[1] > turf[2] + 25, `the turf beside the line is not green at y ${y}`);
      assert(edge[1] > edge[0] + 25, `the turf by the fence is not green at y ${y}`);
      for (const x of [38, 74]) {
        const earth = at(x, y);
        assert(earth[0] > earth[1] - 6, `no earth in the lane at (${x}, ${y}): ${earth.map(Math.round)}`);
      }
      // Nothing on it is bright or saturated but the chalk: dice and six face colours have to read on it.
      assert(turf[0] + turf[1] + turf[2] < 420, 'the turf is pale');
    }
  });

  test('the hay pile is not the farm haystack again, and the trough is timber round real water', () => {
    const hay = buildMound(theme.look.mound);
    const stack = buildMound(ARENA_THEMES.farm.look.mound);
    const count = (g: THREE.Object3D) => {
      let n = 0;
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) n += m.geometry.getAttribute('position').count * ((o as THREE.InstancedMesh).count ?? 1);
      });
      return n;
    };
    assert(count(hay.group) !== count(stack.group), 'the hay pile is drawn exactly as the haystack is');
    assert(hay.group.children.some((o) => o.userData.hazard?.crown), 'nothing has been left on top of the hay');
    hay.dispose();
    stack.dispose();
    const trough = buildPit(theme.look.pit);
    assertEqual(trough.live.length, 0, 'the trough draws a shader of its own over the water');
    assert(trough.group.children.length >= 6, 'the trough is a bare frame');
    trough.dispose();
  });

  test('the shop picture is there, at the size the Inventory draws from', () => {
    const png = readFileSync('assets/arenas/joust.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 5000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/joust: require\('\.\.\/\.\.\/assets\/arenas\/joust\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });
});
