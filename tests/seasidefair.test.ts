import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { railParts, skelterParts } from '../src/arena/seasidefairBoard';
import { carAt, carouselAngle, horseLift, wheelAngle } from '../src/arena/fairLife';
import {
  BOOTHS, CAROUSEL, DECK_HALF, edgeSpots, GULL_REACH, gullAt, GULLS, pileSpots, RIDE_DECKS, ROUND_END, seaDistance, walkAt, WALK_LENGTH, WALK_SECONDS,
  WALKER_REACH, WALKERS, walkerU, WHEEL,
} from '../src/arena/seasidefairPlace';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Seaside Fair's own tests (Big Top & Boardwalk, 13 Dec 2026), from
  the season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.
*/
const WHAT = {
  id: 'seasidefair',
  name: 'Seaside Fair',
  structure: 'pierRail',
  jail: 'coconutShy',
  mound: 'pailCastle',
  pit: 'pierGap',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'gap in the boards', mound: 'sandcastle', sink: 'Splash! A dice fell through the pier!' },
  blurb: 'A Ferris wheel and a carousel on a pier.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/fairLife.tsx',
  lifeComponent: 'FairLife',
} as const;

type Id = keyof typeof ARENA_THEMES;
const id = WHAT.id as Id;
const outX = TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness;
const outZ = TUNING.tray.innerDepth / 2 + TUNING.tray.wallThickness;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

/** How far toward the edge of a phone's frame a point is, 1 being the edge, on the two phone shapes. */
function reach(points: [number, number, number][]): { label: string; worst: number }[] {
  return ([['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const).map(([label, aspect]) => {
    const camera = new THREE.PerspectiveCamera();
    fitCamera(camera, aspect);
    let worst = 0;
    for (const [x, y, z] of points) {
      const ndc = new THREE.Vector3(x, y, z).project(camera);
      worst = Math.max(worst, Math.abs(ndc.x), Math.abs(ndc.y));
    }
    return { label, worst };
  });
}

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
    // Treasure Beach has a sandcastle too: this one must be a different kind, drawn differently.
    assert(ARENA_THEMES.beach.look.mound.kind !== t.look.mound.kind, "it borrows the beach's sandcastle");
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('what stands in the strips is thin and against the wall; the rest is on the end platform or afloat', () => {
    /*
      The walkers use the whole of what shows of each strip, so only
      lamps and balloons stand there, against the wall. Everything else
      is in the band beyond the jail: on the round end of the pier if it
      is furniture, on the water if it floats.
    */
    for (const p of ARENA_THEMES[id].props) {
      const inBand = p.z <= -8.7;
      const againstWall = Math.abs(p.x) >= 3.0 && Math.abs(p.x) <= 3.1;
      assert(inBand || againstWall, `a ${p.kind} at (${p.x}, ${p.z}) is out in the lane`);
      if (againstWall && !inBand) assert(p.kind === 'pierLamp' || p.kind === 'balloonBunch', `a ${p.kind} is too wide for the strip`);
      const afloat = p.kind === 'rowBoat' || p.kind === 'buoy';
      const d = seaDistance(p.x, p.z);
      if (afloat) assert(d > 0.4, `a ${p.kind} at (${p.x}, ${p.z}) is aground on the pier`);
      else assert(d < -0.15, `a ${p.kind} at (${p.x}, ${p.z}) is standing in the sea`);
    }
  });

  test('the floor is far darker than the dice and nowhere near a face colour', () => {
    // CIE Lab distance, from sRGB. The dice are ivory; the six faces are the game's own colours.
    const lab = (r: number, g: number, b: number): [number, number, number] => {
      const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4));
      const [R, G, B] = [lin(r), lin(g), lin(b)];
      const f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
      const [x, y, z] = [f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), f(0.2126 * R + 0.7152 * G + 0.0722 * B), f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883)];
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const far = (a: [number, number, number], b: [number, number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const t = ARENA_THEMES[id];
    const px = surfacePixels(t.structure, { a: t.floor.a, b: t.floor.b, accent: t.wall.cap }, true);
    let [r, g, b, n] = [0, 0, 0, 0];
    for (let i = 0; i < px.length; i += 4) {
      r += px[i];
      g += px[i + 1];
      b += px[i + 2];
      n++;
    }
    const mean = lab(r / n, g / n, b / n);
    const ivory = far(mean, lab(240, 234, 214));
    note(`${WHAT.name}: the floor's mean colour is ${ivory.toFixed(0)} from the dice's ivory (Lab)`);
    assert(ivory >= 45, `the floor is only ${ivory.toFixed(0)} from ivory`);
    for (const [name, hex] of [['Red', 0xcc2533], ['Blue', 0x043fe0], ['Green', 0x33cc6b], ['Yellow', 0xffe521], ['Purple', 0xcc79fc], ['Orange', 0xfc8403]] as const) {
      const d = far(mean, lab((hex >> 16) & 255, (hex >> 8) & 255, hex & 255));
      assert(d >= 40, `the floor is only ${d.toFixed(0)} from the ${name} face`);
    }
  });
});

suite(`${WHAT.name} · the pier`, () => {
  test('the tray, the jail, the retreat and the walk are all on the deck', () => {
    for (const [x, z] of [[outX, outZ], [-outX, -outZ], [2.45, -6.7], [-2.45, -6.7], [3.3, 5.35], [-3.3, 7.9], [3.3, 7.9]]) {
      assert(seaDistance(x, z) < 0, `(${x}, ${z}) is over the water`);
    }
    for (let i = 0; i <= 100; i++) {
      const s = walkAt(i / 100, { x: 0, z: 0, heading: 0 });
      assert(seaDistance(s.x, s.z) < -0.1, `the walk leaves the deck at (${s.x.toFixed(2)}, ${s.z.toFixed(2)})`);
    }
  });

  test('each ride stands on its own round deck, and there is open sea either side of the board', () => {
    assert(Math.hypot(WHEEL.x - RIDE_DECKS[0][0], WHEEL.z - RIDE_DECKS[0][1]) + WHEEL.radius < RIDE_DECKS[0][2] + 0.05, 'the wheel overhangs its deck');
    assert(Math.hypot(CAROUSEL.x - RIDE_DECKS[1][0], CAROUSEL.z - RIDE_DECKS[1][1]) + CAROUSEL.deck < RIDE_DECKS[1][2], 'the carousel overhangs its deck');
    assert(seaDistance(DECK_HALF + 0.3, 0) > 0.25 && seaDistance(-DECK_HALF - 0.3, 0) > 0.25, 'no water beside the board');
    assert(seaDistance(2.4, -9.2) > 0.5 && seaDistance(-2.4, -9.2) > 0.5, 'no open water beyond the pier');
    assert(seaDistance(ROUND_END[0], ROUND_END[1] - ROUND_END[2] + 0.2) < 0, 'the end platform is not deck');
  });

  test('every pile stands in the water just off the edge, and the kerb follows the edge', () => {
    const piles = pileSpots();
    assert(piles.length >= 30, `only ${piles.length} piles`);
    for (const [x, z] of piles) {
      const d = seaDistance(x, z);
      assert(d > 0 && d < 0.2, `a pile at (${x.toFixed(2)}, ${z.toFixed(2)}) is ${d.toFixed(2)} from the edge`);
    }
    const edge = edgeSpots(0.3);
    assert(edge.length > 150, 'the kerb is short');
    for (const [x, z] of edge) assert(Math.abs(seaDistance(x, z)) < 0.03, `a length of kerb at (${x.toFixed(2)}, ${z.toFixed(2)}) is not on the edge`);
  });
});

suite(`${WHAT.name} · the railing and the corners`, () => {
  test('the railing goes round all four walls and never stands into the tray', () => {
    const parts = railParts();
    const halfW = TUNING.tray.innerWidth / 2;
    const halfD = TUNING.tray.innerDepth / 2;
    const seen = { left: 0, right: 0, near: 0, far: 0 };
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    for (const part of parts) {
      const s = part.s === undefined ? new THREE.Vector3(1, 1, 1) : typeof part.s === 'number' ? new THREE.Vector3(part.s, part.s, part.s) : new THREE.Vector3(...part.s);
      m.compose(new THREE.Vector3(...(part.p ?? [0, 0, 0])), q.setFromEuler(e.set(...(part.r ?? [0, 0, 0]))), s);
      const pos = part.g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        // The near corner posts carry a cap a little wider than themselves (ThemedArena's own); what lies on it is as wide.
        if (v.y > TUNING.tray.wallHeight + 0.2 && Math.abs(v.x) > halfW - 0.08 && v.z > halfD - 0.08) continue;
        // Nothing else reaches more than a centimetre in from the wall's inner face.
        assert(Math.abs(v.x) > halfW - 0.011 || Math.abs(v.z) > halfD - 0.011, `a piece of the railing stands ${v.x.toFixed(2)}, ${v.z.toFixed(2)} into the tray`);
        if (v.y > TUNING.tray.wallHeight) {
          if (v.x < -halfW) seen.left++;
          if (v.x > halfW) seen.right++;
          if (v.z > halfD) seen.near++;
          if (v.z < -halfD) seen.far++;
        }
      }
      part.g.dispose();
    }
    for (const [wall, count] of Object.entries(seen)) assert(count > 400, `the ${wall} wall has almost nothing on it`);
    assert(Math.abs(seen.left - seen.right) < seen.left * 0.02, 'the long walls do not match');
  });

  test('a helter-skelter is about the size of a corner piece, and the two wind opposite ways', () => {
    const box = (left: boolean) => {
      const b = new THREE.Box3();
      for (const part of skelterParts('#f4ecd8', '#e37f76', left)) {
        part.g.computeBoundingBox();
        const pb = part.g.boundingBox!.clone();
        pb.translate(new THREE.Vector3(...(part.p ?? [0, 0, 0])));
        b.union(pb);
        part.g.dispose();
      }
      return b;
    };
    const b = box(true);
    assert(b.max.y - TUNING.tray.wallHeight <= 1.65, `it stands ${(b.max.y - TUNING.tray.wallHeight).toFixed(2)} above the wall`);
    assert(b.max.x - b.min.x <= 1.2 && b.max.z - b.min.z <= 1.2, 'it is wider than a corner piece');
    const left = skelterParts('#f4ecd8', '#e37f76', true);
    const right = skelterParts('#f4ecd8', '#e37f76', false);
    const at = (parts: typeof left) => parts[10].p!;
    assert(Math.sign(at(left)[0] * at(left)[2]) !== 0 && (at(left)[0] !== at(right)[0] || at(left)[2] !== at(right)[2]), 'the two slides are the same');
    for (const p of [...left, ...right]) p.g.dispose();
  });
});

suite(`${WHAT.name} · the hazards`, () => {
  test('the sandcastle and the gap in the boards build, and are cheap', () => {
    const t = ARENA_THEMES[id];
    for (const [name, built] of [['bump', buildMound(t.look.mound)], ['pit', buildPit(t.look.pit)]] as const) {
      let draws = 0;
      built.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) draws++;
      });
      note(`${WHAT.name}: the ${name} is ${draws} draw calls`);
      assert(draws > 4 && draws <= 25, `the ${name} is ${draws} draw calls`);
      built.dispose();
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
    for (const file of [WHAT.lifeFile, 'src/arena/seasidefairBoard.tsx', 'src/arena/seasidefairPlace.ts']) {
      const text = code(file);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!text.includes(banned), `${file} uses ${banned}`);
      }
    }
  });

  test('every texture it builds goes through the app-wide cache', () => {
    const built = (life.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
    const cached = (life.match(/cachedTexture\(/g) ?? []).length;
    assert(built <= cached, `${built} textures built, ${cached} cachedTexture calls`);
  });

  test('the walkers stay off the tray, clear of the retreat posts and inside both phone frames', () => {
    const spot = { x: 0, z: 0, heading: 0 };
    const points: [number, number, number][] = [];
    for (let i = 0; i <= 400; i++) {
      walkAt(i / 400, spot);
      assert(Math.abs(spot.x) > outX + 0.12 || Math.abs(spot.z) > outZ + 0.12, `the walk touches the tray at (${spot.x.toFixed(2)}, ${spot.z.toFixed(2)})`);
      for (const px of [-3.3, 3.3]) assert(Math.hypot(spot.x - px, spot.z - 5.35) > 0.2, 'the walk goes through a retreat post');
      // The pads are at z 6.4, half a pace deep.
      assert(spot.z < 5.95, 'the walk crosses the pads');
      for (const side of [-1, 1]) for (const y of [0, 1.05]) points.push([spot.x + side * WALKER_REACH * (y > 0 ? 1 : 0.6), y, spot.z]);
    }
    for (const { label, worst } of reach(points)) {
      note(`${WHAT.name}, ${label}: the walkers reach ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: a walker leaves the frame`);
    }
    assert(Math.hypot(BOOTHS[0][0] - walkAt(0, spot).x, BOOTHS[0][1] - spot.z) < 0.01, 'the walk does not start under the first awning');
    assert(Math.hypot(BOOTHS[1][0] - walkAt(1, spot).x, BOOTHS[1][1] - spot.z) < 0.01, 'the walk does not end under the second awning');
  });

  test('the walkers are spread along the walk and in no hurry', () => {
    const us = Array.from({ length: WALKERS }, (_, i) => walkerU(17, i)).sort((a, b) => a - b);
    for (let i = 1; i < us.length; i++) assert(us[i] - us[i - 1] > 0.5 / WALKERS, 'two walkers are on top of each other');
    const speed = WALK_LENGTH / WALK_SECONDS;
    assert(speed > 0.15 && speed < 0.4, `they walk at ${speed.toFixed(2)} a second`);
    assert(walkerU(5, 0) > walkerU(4, 0), 'they walk backwards');
  });

  test('the Ferris wheel is inside the frame, clear of the jail and turns slowly', () => {
    const at = { x: 0, y: 0, z: 0 };
    const points: [number, number, number][] = [];
    for (let i = 0; i < WHEEL.cars; i++) {
      for (const t of [0, 7, 19]) {
        carAt(t, i, at);
        points.push([at.x - 0.14, at.y, at.z], [at.x + 0.14, at.y, at.z]);
        assert(at.y - 0.3 > 0, 'a car drags on the deck');
        assert(at.x + 0.14 < -2.45 || at.z < -6.75, 'a car swings over the jail');
        assert(at.z < -outZ - 0.5, 'a car swings over the board');
      }
    }
    for (const { label, worst } of reach(points)) {
      note(`${WHAT.name}, ${label}: the wheel reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      // A clear margin, not just inside: the first build stood at 98% and looked cut off by the frame.
      assert(worst <= 0.93, `${label}: the wheel is hard against the frame's edge (${worst.toFixed(2)})`);
    }
    assert(WHEEL.turn >= 30, 'the wheel spins too fast');
    assert(Math.abs(wheelAngle(WHEEL.turn) - Math.PI * 2) < 1e-9, 'a turn is not a turn');
    // Tipped well back: seen from overhead its height is most of its width.
    assert(Math.sin(WHEEL.tilt) > 0.75, 'the wheel is a thin line from overhead');
  });

  test('the carousel is inside the frame and its horses rise and fall by turns', () => {
    const points: [number, number, number][] = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      points.push([CAROUSEL.x + Math.cos(a) * CAROUSEL.deck, 0, CAROUSEL.z + Math.sin(a) * CAROUSEL.deck]);
      points.push([CAROUSEL.x + Math.cos(a) * CAROUSEL.ring, 0.75, CAROUSEL.z + Math.sin(a) * CAROUSEL.ring]);
    }
    for (const { label, worst } of reach(points)) {
      note(`${WHAT.name}, ${label}: the carousel reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 0.93, `${label}: the carousel is hard against the frame's edge (${worst.toFixed(2)})`);
    }
    for (const [x, , z] of points) assert(x > 2.45 || z < -6.7, 'the carousel stands on the jail');
    const lifts = Array.from({ length: CAROUSEL.horses }, (_, i) => horseLift(3, i));
    assert(Math.max(...lifts) - Math.min(...lifts) > 0.06, 'the horses all ride level');
    for (let t = 0; t < 10; t += 0.25) for (let i = 0; i < CAROUSEL.horses; i++) assert(horseLift(t, i) > 0.2 && horseLift(t, i) < 0.4, 'a horse leaves its pole');
    assert(Math.abs(carouselAngle(CAROUSEL.turn)) > 6.28 && CAROUSEL.turn >= 20, 'the carousel spins too fast');
  });

  test('the gallopers face the way they are going', () => {
    // The deck's angle falls as time passes, so a horse at angle `a` on it is carried toward
    // (-sin a, cos a). Its nose is +z turned by the yaw it is given: (sin yaw, cos yaw).
    assert(carouselAngle(1) < carouselAngle(0), 'the deck turns the other way: check the horses again');
    const yaw = /DUMMY\.rotation\.set\([^,]+\([^)]*\),\s*(-a|-a \+ Math\.PI),\s*0\);\s*\n\s*DUMMY\.scale\.setScalar\(HORSE_SCALE\)/.exec(life);
    assert(yaw !== null, 'the line that turns a horse has changed: check which way it faces');
    assert(yaw![1] === '-a', 'the horses are a half turn out, galloping backwards');
  });

  test('neither of the season\'s two boards imports the other', () => {
    for (const file of [WHAT.lifeFile, 'src/arena/seasidefairBoard.tsx', 'src/arena/seasidefairPlace.ts']) {
      assert(!/from '\.\/(bigtop|circus)/.test(code(file)), `${file} imports the Big Top`);
    }
    for (const file of ['src/arena/bigtopBoard.tsx', 'src/arena/bigtopPlace.ts', 'src/arena/circusLife.tsx']) {
      assert(!/from '\.\/(seasidefair|fairLife)/.test(code(file)), `${file} imports the Seaside Fair`);
    }
    assert(!/from '\.\/(bigtop|circus|seasidefair|fairLife)/.test(code('src/arena/fairKit.ts')), 'the shared kit imports a board');
  });

  test('the gulls never fly over the tray, and stay in the frame', () => {
    const at = { x: 0, y: 0, z: 0 };
    const points: [number, number, number][] = [];
    for (let i = 0; i < GULLS.length; i++) {
      for (let t = 0; t < 120; t += 1.5) {
        gullAt(t, i, at);
        assert(Math.abs(at.x) - GULL_REACH > TUNING.tray.innerWidth / 2 + 0.25 || Math.abs(at.z) - GULL_REACH > outZ, `gull ${i} is over the tray at ${t}s`);
        points.push([at.x, at.y, at.z]);
      }
    }
    for (const { label, worst } of reach(points)) assert(worst <= 1.02, `${label}: a gull's middle leaves the frame (${worst.toFixed(2)})`);
  });
});
