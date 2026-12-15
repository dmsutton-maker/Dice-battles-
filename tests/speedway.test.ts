import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { barrierParts, gantryParts, tireSpots, trackGeometry, WALL_TIRE } from '../src/arena/speedwayBoard';
import { BODY_TURN, carParts, FLAG_HAND, FLAG_REACH } from '../src/arena/speedwayLife';
import { PIT_MODES } from '../src/arena/pitShader';
import {
  CAR, CAR_SCALE, CARS, COOL_PACE, finishOrder, FLAG_OUT, FLAG_REST, FLAG_SWEEP, flagOut, flagYaw, GANTRY, gridLane, gridSeed, gridX, LAMPS, lampsAt,
  lampsGlow, lampsGo, LANE_POINTS, LAP, leadAt, MARSHAL, MARSHAL_SCALE, paceAt, placeBefore, PLACED, RACE, RACE_PACE, raceAt, raceWinner, SEGMENTS, SHOW,
  SHOW_SECONDS, showNow, showSeed, TRACK, TRACK_LENGTH, waveAt,
} from '../src/arena/speedwayPlace';
import { beginRound, ROUND, seedFromText } from '../src/arena/roundClock';
import { fuse } from '../src/arena/fairKit';
import { RETREAT_POST_XS, RETREAT_POST_Z } from '../src/game/stations';
import { BATTLE_TIME_MS } from '../src/game/tuning';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Speedway's own tests (a coin-shop battlefield, 14 Dec 2026), from
  the season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.
*/
const WHAT = {
  id: 'speedway',
  name: 'Speedway',
  price: 4600,
  structure: 'tireBarrier',
  jail: 'pitGarage',
  mound: 'tireStack',
  pit: 'pothole',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'pothole', mound: 'tire stack', sink: 'Clunk! A dice dropped into the pothole!' },
  blurb: 'Little race cars zoom around the track.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/speedwayLife.tsx',
  lifeComponent: 'SpeedwayLife',
  /** Where the life is, as world points to project through the game's camera (speedwayPlace.ts). */
  lane: LANE_POINTS.map(([x, z]) => [x, z] as [number, number]),
} as const;

type Id = keyof typeof ARENA_THEMES;
const id = WHAT.id as Id;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

/** CIE Lab from 0..255 sRGB, for telling how far apart two colours look. */
function lab(c: readonly number[]): [number, number, number] {
  const lin = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const x = (lin[0] * 0.4124 + lin[1] * 0.3576 + lin[2] * 0.1805) / 0.95047;
  const y = lin[0] * 0.2126 + lin[1] * 0.7152 + lin[2] * 0.0722;
  const z = (lin[0] * 0.0193 + lin[1] * 0.1192 + lin[2] * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const apart = (a: readonly number[], b: readonly number[]) => {
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const FACES = { Red: '#cc2533', Blue: '#043fe0', Green: '#33cc6b', Yellow: '#ffe521', Purple: '#cc79fc', Orange: '#fc8403' } as const;
const IVORY = [240, 232, 214];

suite(`${WHAT.name} · a coin-shop battlefield with a kit of its own`, () => {
  test('it is bought with coins and no other way, at a price of its own', () => {
    const meta = THEMED_ARENA_META[id];
    assertEqual(meta.name, WHAT.name, 'its name');
    assertEqual(meta.price, WHAT.price, 'its price');
    assert(meta.pass === undefined && meta.paid === undefined && meta.tier === undefined, 'it can be had some other way too');
    assertEqual(ARENA_PRICES[id], WHAT.price, 'its price on the shelf');
    assertEqual(ARENA_UNLOCKS[id], undefined, 'it is on the trophy ladder');
    assert(STORE_ARENAS.includes(id), 'not on the coin shelf');
    assert(!PASS_ARENAS.includes(id), 'listed with the pass battlefields');
    assert(ARENAS[id] !== undefined, 'not in the registry');
    // In the upper middle of the shelf, and nobody else's price.
    for (const other of STORE_ARENAS) {
      if (other !== id) assert(ARENA_PRICES[other] !== WHAT.price, `${other} costs the same`);
    }
    assert(WHAT.price > ARENA_PRICES.cove! && WHAT.price < ARENA_PRICES.toybox!, 'it is not in the upper middle of the shelf');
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
    assertEqual(t.look.words.sink, WHAT.words.sink, 'the message when a dice falls in');
    assert(!/[—–]/.test(t.look.words.sink), 'a long dash in the message');
    // The owner's wording, 14 Dec 2026: a player never reads the word "die"; one of them is "a dice".
    assert(!/\bdie\b/i.test(t.look.words.sink), 'the message says "die"');
    for (const words of [t.look.words.pit, t.look.words.mound, WHAT.blurb, WHAT.name, ARENA_BLURBS[id], THEMED_ARENA_META[id].name, THEMED_ARENA_META[id].short]) {
      assert(!/\bdie\b/i.test(words), `"${words}" says "die"`);
    }
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('nothing stands on the track: what stands still is on the grass beyond the kerb, or beyond the garage', () => {
    /*
      On this board the strips beside the walls ARE the track the cars
      lap. A prop stands on the grass outside the kerb (and only in the
      far half, where a phone shows grass to stand on), or in the band
      beyond the track's back straight.
    */
    const kerbOut = TRACK.half + TRACK.halfWidth + TRACK.kerb;
    const backOut = TRACK.zFar - TRACK.halfWidth - TRACK.kerb;
    for (const p of ARENA_THEMES[id].props) {
      const beyond = p.z <= backOut - 0.3;
      const onGrass = Math.abs(p.x) >= kerbOut + 0.12 && p.z <= -2.5 && p.z > backOut;
      assert(beyond || onGrass, `a ${p.kind} at (${p.x}, ${p.z}) is on the track, or where no phone shows it`);
    }
  });
});

suite(`${WHAT.name} · the life`, () => {
  const life = code(WHAT.lifeFile);
  const outX = TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness;
  const outZ = TUNING.tray.innerDepth / 2 + TUNING.tray.wallThickness;
  const cameras = ([['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const).map(([label, aspect]) => {
    const camera = new THREE.PerspectiveCamera();
    fitCamera(camera, aspect);
    return { label, camera };
  });
  /** How far toward the edge of the frame a world point is: 1 is the edge. */
  const reach = (camera: THREE.PerspectiveCamera, x: number, y: number, z: number) => {
    const ndc = new THREE.Vector3(x, y, z).project(camera);
    return { x: Math.abs(ndc.x), y: Math.abs(ndc.y) };
  };

  test('it is mounted, by structure, in BoardScenery', () => {
    const kits = code('src/arena/boardKits.tsx');
    assert(
      new RegExp(`theme\\.structure === '${WHAT.structure}' && <${WHAT.lifeComponent}\\b`).test(kits),
      `boardKits.tsx never mounts <${WHAT.lifeComponent} /> for '${WHAT.structure}'`,
    );
  });

  test('it rides the shared clock and brings no frame loop of its own', () => {
    assert(/useSceneryTick\(/.test(life), 'nothing in it is on the scenery clock');
    for (const file of [WHAT.lifeFile, 'src/arena/speedwayBoard.tsx', 'src/arena/speedwayPlace.ts']) {
      const src = code(file);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
  });

  test('every texture it builds goes through the app-wide cache', () => {
    const built = (life.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
    const cached = (life.match(/cachedTexture\(/g) ?? []).length;
    assert(built <= cached, `${built} textures built, ${cached} cachedTexture calls`);
  });

  test('its lane is off the tray and inside both phone frames', () => {
    for (const [x, z] of WHAT.lane) {
      assert(Math.abs(x) > outX || Math.abs(z) > outZ, `(${x}, ${z}) is on the tray`);
    }
    for (const { label, camera } of cameras) {
      let worst = 0;
      for (const [x, z] of WHAT.lane) {
        for (const y of [0, CAR.height]) {
          const r = reach(camera, x, y, z);
          worst = Math.max(worst, r.x, r.y);
        }
      }
      note(`${WHAT.name}, ${label}: the lane reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the life leaves the frame`);
    }
  });

  /* ── the race (David, 15 Dec 2026) ─────────────────────────────── */

  const START = RACE.gridSeconds;
  const FINISH = RACE.gridSeconds + RACE.raceSeconds;
  const HOME = FINISH + RACE.coolSeconds;
  /** One drawn frame on a board that is idling: twenty a second (waterClock.tsx). */
  const FRAME = 0.05;
  /** Races to walk from end to end: any seeds will do, and one is the home screen's first show. */
  const RACES: [number, number][] = [1, 2, 3, 12345, 0xbeef, 987654321].map((seed) => [gridSeed(seed), seed] as [number, number]);
  RACES.push([showSeed(-1), showSeed(0)], [showSeed(0), showSeed(1)]);
  const at = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const yaw = [0, 0, 0, 0];
  const dist = [0, 0, 0, 0];
  const side = [0, 0, 0, 0];
  /** Put all four cars where they are at `s` seconds of the race. */
  const place = (s: number, from: number, to: number) => {
    for (let i = 0; i < 4; i++) {
      yaw[i] = raceAt(s, from, to, i, at[i]);
      dist[i] = PLACED.dist;
      side[i] = PLACED.side;
    }
  };
  /** The four corners of car `i` on the ground, a finger bigger all round by `grow`. */
  const corners = (i: number, grow = 0) =>
    ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sz]) => {
      const lx = sx * (CAR.width / 2 + grow);
      const lz = sz * (CAR.length / 2 + grow);
      return [at[i].x + lx * Math.cos(yaw[i]) + lz * Math.sin(yaw[i]), at[i].z - lx * Math.sin(yaw[i]) + lz * Math.cos(yaw[i])] as [number, number];
    });
  /** Whether two cars' footprints overlap (two rectangles, by their separating axes). */
  const touching = (i: number, j: number, grow: number) => {
    const a = corners(i, grow);
    const b = corners(j, grow);
    for (const h of [yaw[i], yaw[j]]) {
      for (const [ax, az] of [[Math.sin(h), Math.cos(h)], [Math.cos(h), -Math.sin(h)]]) {
        const pa = a.map(([x, z]) => x * ax + z * az);
        const pb = b.map(([x, z]) => x * ax + z * az);
        if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
      }
    }
    return true;
  };

  test('the show is as long as a battle: fifteen seconds on the grid, a race of a minute and a half, home, and it is all in RACE', () => {
    assertEqual(RACE.gridSeconds, 15, 'the race does not start 15 seconds after the round does');
    assertEqual(RACE.raceSeconds, 90, 'the race is not a minute and a half');
    assertEqual(SHOW_SECONDS * 1000, BATTLE_TIME_MS, 'the show and the battle are not the same length');
    assert(RACE.coolSeconds >= 12 && RACE.holdSeconds >= 10, 'they are not home and standing well before the battle ends');
    assert(Number.isInteger(RACE.laps) && RACE.laps >= 6, 'the race is not a whole number of laps');
    // Much faster than the parade it was (1.1 units a second, a lap in 34 seconds): a lap in nine or ten.
    const lap = RACE.raceSeconds / RACE.laps;
    note(`the race is ${RACE.laps} laps, ${lap.toFixed(1)}s each: ${RACE_PACE.toFixed(2)} units a second on a straight, ${(RACE_PACE * RACE.cornerPace).toFixed(2)} in a corner; the old cars did 1.11`);
    assert(lap <= 12, `a lap takes ${lap.toFixed(1)}s`);
    assert(RACE_PACE >= 3 * 1.11, 'the cars are not much faster than they were');
    // And not so fast that a car is a strobe at twenty frames a second: under two thirds of its own length a frame.
    assert(RACE_PACE * 1.25 * FRAME < CAR.length * 0.67, 'a car jumps most of its own length between frames');
    assert(COOL_PACE > 0.8 && COOL_PACE < RACE_PACE * 0.6, `the slowing-down lap is at ${COOL_PACE.toFixed(2)}`);
    // Braking into the corners and picking up out of them.
    assertEqual(paceAt(LAP.right + 5), 1, 'the middle of a straight is not at full pace');
    assertEqual(paceAt(LAP.farRight + 0.3), RACE.cornerPace, 'a corner is not at corner pace');
    assert(paceAt(LAP.farRight - RACE.brake / 2) < 1 && paceAt(LAP.farRight - RACE.brake / 2) > RACE.cornerPace, 'they do not brake into a corner');
    assert(paceAt(LAP.back + RACE.accel / 2) < 1 && paceAt(LAP.back + RACE.accel / 2) > RACE.cornerPace, 'they do not pick up out of a corner');
  });

  test('the cars are small enough for two side by side with a gap, the size of the grid boxes, and still a car', () => {
    // The car that is built is the size the sums are done with.
    const g = fuse(carParts('#ffffff', '#ffffff', '#ffffff'));
    g.scale(CAR_SCALE, CAR_SCALE, CAR_SCALE);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    assert(b.max.x - b.min.x <= CAR.width + 0.005, `the car is ${(b.max.x - b.min.x).toFixed(3)} wide, over ${CAR.width}`);
    assert(b.max.z - b.min.z <= CAR.length + 0.01, `the car is ${(b.max.z - b.min.z).toFixed(3)} long, over ${CAR.length}`);
    assert(b.max.y <= CAR.height + 0.01 && b.min.y >= -0.001, 'the car is taller than it says, or under the ground');
    assert(b.max.z > CAR.length / 2 - 0.03 && b.min.z < -CAR.length / 2 + 0.03, 'the car is not built nose to +z');
    assert(b.max.x - b.min.x >= CAR.width - 0.01 && b.max.z - b.min.z >= CAR.length - 0.02, 'the car does not fill its own footprint');
    g.dispose();
    assert(life.includes('g.scale(CAR_SCALE, CAR_SCALE, CAR_SCALE)'), 'the cars on the track are not brought down to CAR_SCALE');
    // Two abreast on the tarmac, clear of its painted edges, with a gap between them: on the grid and in a pass.
    // (The tarmac runs from the white line painted along its inner edge to the kerb along its outer one.)
    const inner = TRACK.halfWidth - 0.035;
    const outer = TRACK.halfWidth - 0.002;
    assert(RACE.gridLane * 2 - CAR.width >= 0.04, 'the two columns of the grid touch');
    assert(RACE.gridLane + CAR.width / 2 <= inner, 'a grid box is off the tarmac');
    assert(RACE.outside - RACE.inside - CAR.width >= 0.04, 'two cars side by side in a pass touch');
    assert(RACE.outside + CAR.width / 2 <= outer && -RACE.inside + CAR.width / 2 <= inner, 'a car in a pass is off the tarmac');
    // The barrier's top hides what is beside it out to about x 3.03 on an iPhone 15: even the inside car of a pair
    // is in view, all of it from its axles up (the sum is done at half the car's height).
    const camera = cameras[0].camera;
    const midY = -0.12 + CAR.height / 2;
    const hidden = (TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness + 0.004) * ((camera.position.y - midY) / (camera.position.y - TUNING.tray.wallHeight - 0.06));
    assert(TRACK.half + RACE.inside - CAR.width / 2 >= hidden - 0.002, `the inside car of a pair is behind the barrier (${hidden.toFixed(3)})`);
    // Still a car on a phone: 25 points long on a screen 393 wide (the tray's 4.6 units span about 264 at this camera).
    const points = (CAR.length / 4.6) * 264;
    note(`a car is ${points.toFixed(0)} points long and ${((CAR.width / 4.6) * 264).toFixed(0)} wide on an iPhone 15 (it was ${((0.84 / 4.6) * 264).toFixed(0)} by ${((0.364 / 4.6) * 264).toFixed(0)})`);
    assert(points >= 25, `a car is ${points.toFixed(0)} points long`);
    // The grid: a box each, staggered in two columns, on the front straight behind the line, a car and a bit apart.
    for (let k = 0; k < CARS.length; k++) {
      assert(gridX(k) + CAR.length / 2 < RACE.lineX, `box ${k} is over the line`);
      assert(gridX(k) - CAR.length / 2 > -TRACK.half + TRACK.r + RACE.accel, `box ${k} is back in the corner`);
      if (k > 0) {
        assertEqual(gridLane(k), -gridLane(k - 1), 'the grid is not staggered');
        assert(gridX(k - 1) - gridX(k) >= CAR.length + 0.2, 'two grid boxes overlap');
      }
    }
    assert(gridLane(0) > 0, 'pole is not on the side of the track the player sees best');
    assertEqual(CARS.length, 4, 'how many cars there are');
    assertEqual(new Set(CARS.map((c) => c.body)).size, CARS.length, 'two cars are painted alike');
    // None of them is painted a face colour.
    for (const car of CARS) {
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(hex(car.body), hex(face)) > 18, `a car painted ${car.body} could be taken for the ${name} face`);
      }
    }
    for (let i = 0; i < CARS.length; i++) for (let j = i + 1; j < CARS.length; j++) assert(apart(hex(CARS[i].body), hex(CARS[j].body)) > 25, `cars ${i} and ${j} look alike`);
  });

  test('the start lights: dark, then red one a second through the last five seconds, green at exactly 15 s, and no car moves before', () => {
    assertEqual(LAMPS, 5, 'how many lamps');
    for (let s = 0; s < START - LAMPS * RACE.lampSeconds - 0.001; s += 0.25) {
      assertEqual(lampsAt(s), 0, `a lamp is lit at ${s}s`);
      assert(!lampsGo(s), `green at ${s}s`);
    }
    for (let k = 0; k < LAMPS; k++) {
      // Lamp k + 1 comes on at 10 + k seconds, and the ones before it stay on.
      const on = START - (LAMPS - k) * RACE.lampSeconds;
      assertEqual(lampsAt(on - 0.01), k, `lamp ${k + 1} is on early`);
      assertEqual(lampsAt(on + 0.01), k + 1, `lamp ${k + 1} is not on at ${on}s`);
      assertEqual(lampsAt(on + RACE.lampSeconds - 0.01), k + 1, `lamp ${k + 1} does not stay on`);
    }
    assert(RACE.lampSeconds >= 1, 'the lamps change faster than once a second');
    // All five red and no green right up to the start; green and no red from the very start.
    assertEqual(lampsAt(START - 0.001), LAMPS, 'the reds are not all on at the start');
    assert(!lampsGo(START - 0.001), 'green before the start');
    assert(lampsGo(START) && lampsAt(START) === 0, 'the lamps do not turn green at exactly 15 s');
    assert(lampsGo(START + RACE.greenSeconds - 0.01) && !lampsGo(START + RACE.greenSeconds), 'the green does not last as long as it says');
    // Dark through the race.
    for (let s = START + RACE.greenSeconds; s < FINISH; s += 0.5) assert(lampsAt(s) === 0 && !lampsGo(s) && lampsGlow(s) < 0, `a lamp is lit in the race at ${s}s`);
    // The winner's moment: after the finish, the two patterns turn about once a second, then dark.
    assert(lampsGlow(FINISH - 0.01) < 0, 'the winner is told before the finish');
    assertEqual(lampsGlow(FINISH + 0.5), 0, 'no glow for the winner');
    assertEqual(lampsGlow(FINISH + 1.5), 1, 'the glow does not change');
    assert(lampsGlow(FINISH + RACE.glowSeconds) < 0 && lampsGlow(SHOW_SECONDS - 1) < 0, 'the glow never ends');
    const board = code('src/arena/speedwayBoard.tsx');
    assert(/raceWinner\(SHOW\.to\)/.test(board) && /LAMP_BODY\[winner\]/.test(board), 'the glow is not in the winner\'s colours');
    // Nobody moves before the green, in any race; and everybody has by a second after.
    for (const [from, to] of RACES) {
      place(0, from, to);
      const was = at.map((p) => p.clone());
      for (const s of [3, 9.99, 12.5, 14.5, START - 0.001, START]) {
        place(s, from, to);
        for (let i = 0; i < 4; i++) assert(at[i].distanceTo(was[i]) < 1e-9, `car ${i} has moved at ${s}s`);
      }
      place(START + 1, from, to);
      for (let i = 0; i < 4; i++) assert(at[i].distanceTo(was[i]) > 0.3, `car ${i} is still on the grid a second after the green`);
      // On the grid each is in a box of its own, nose to +x, in the order the grid was drawn in.
      place(0, from, to);
      const boxes = new Set<number>();
      for (let i = 0; i < 4; i++) {
        const k = placeBefore(from, to, 0, i);
        boxes.add(k);
        assert(Math.abs(at[i].x - gridX(k)) < 0.002 && Math.abs(at[i].z - (TRACK.zNear + gridLane(k))) < 0.002, `car ${i} is not in box ${k}`);
        assert(Math.abs(yaw[i] - Math.PI / 2) < 0.02, `car ${i} is not pointing down the straight`);
      }
      assertEqual(boxes.size, 4, 'two cars share a grid box');
    }
  });

  test('the race lasts exactly 90 seconds: the winner does a whole number of laps and its nose is on the line at 105 s, the rest behind in order', () => {
    for (const [from, to] of RACES) {
      const order: number[] = [];
      finishOrder(to, order);
      const winner = raceWinner(to);
      assertEqual(order[0], winner, 'the winner is not first in the finishing order');
      // A frame before, the nose is short of the line; at 105 s it is on it; a frame after, over it.
      place(FINISH - FRAME, from, to);
      assert(at[winner].x + CAR.length / 2 < RACE.lineX - 0.05, 'the winner is over the line a frame early');
      place(FINISH, from, to);
      assert(Math.abs(at[winner].x + CAR.length / 2 - RACE.lineX) < 0.003, `the winner's nose is ${(at[winner].x + CAR.length / 2 - RACE.lineX).toFixed(3)} from the line at 105 s`);
      assert(Math.abs(at[winner].z - TRACK.zNear) < 0.02, 'the winner is not on the front straight at the finish');
      for (let i = 0; i < 4; i++) if (i !== winner) assert(dist[i] < dist[winner] - CAR.length, `car ${i} is level with the winner at the line`);
      // A whole number of laps from the green to the flag (and the little way from the pole box to the line).
      const finished = dist[winner];
      place(START, from, to);
      const pole = [0, 1, 2, 3].find((i) => placeBefore(from, to, 0, i) === 0)!;
      const laps = (finished - dist[pole] - RACE.poleBack) / TRACK_LENGTH;
      assert(Math.abs(laps - RACE.laps) < 1e-6, `the winner does ${laps} laps`);
      // The others come in behind it in the order drawn, each within a couple of seconds of the one ahead.
      const line = finished;
      const cross = order.map(() => 0);
      for (let s = FINISH - 1; s < FINISH + 6; s += 0.01) {
        place(s, from, to);
        for (let k = 0; k < 4; k++) if (cross[k] === 0 && dist[order[k]] >= line) cross[k] = s;
      }
      for (let k = 0; k < 4; k++) assert(cross[k] > 0, `the car in place ${k + 1} never finishes`);
      assert(Math.abs(cross[0] - FINISH) <= 0.011, `the winner crosses the line at ${cross[0].toFixed(2)}s`);
      for (let k = 1; k < 4; k++) {
        assert(cross[k] > cross[k - 1] + 0.1, `place ${k + 1} is not behind place ${k} at the line`);
        assert(cross[k] < cross[k - 1] + 2, `place ${k + 1} is ${(cross[k] - cross[k - 1]).toFixed(1)}s behind`);
      }
    }
  });

  test('the winner is drawn by hash, every car wins its share, and it takes the lead on the last lap', () => {
    const wins = [0, 0, 0, 0];
    const poles = [0, 0, 0, 0];
    const orders = new Set<string>();
    let passes = 0;
    const order: number[] = [];
    for (let n = 1; n <= 400; n++) {
      // Seeds of every sort: small numbers, the home screen's own, a battle's id.
      const to = n % 3 === 0 ? showSeed(n) : n % 3 === 1 ? n : seedFromText(`battle-${n}`);
      const from = n % 3 === 0 ? showSeed(n - 1) : gridSeed(to);
      const winner = raceWinner(to);
      finishOrder(to, order);
      assertEqual(order[0], winner, 'raceWinner and finishOrder disagree');
      orders.add(order.join(''));
      // The race that is run ends in that order, and starts from the order the race before finished in.
      for (let k = 0; k < 4; k++) assertEqual(placeBefore(from, to, SEGMENTS, order[k]), k, `seed ${to}: place ${k + 1} at the finish`);
      finishOrder(from, order);
      for (let k = 0; k < 4; k++) assertEqual(placeBefore(from, to, 0, order[k]), k, `seed ${to}: box ${k} on the grid`);
      wins[winner]++;
      poles[order[0]]++;
      // The last lap: the winner was second going into one of its two long straights, and passed for the lead there.
      const led = [SEGMENTS - 2, SEGMENTS - 1].some((m) => placeBefore(from, to, m, winner) === 1 && placeBefore(from, to, m + 1, winner) === 0);
      assert(led, `seed ${to}: the winner does not take the lead on the last lap`);
      // Places only ever change between neighbours, one place at a time, on a straight.
      for (let m = 0; m < SEGMENTS; m++) {
        const seen = new Set<number>();
        for (let i = 0; i < 4; i++) {
          const a = placeBefore(from, to, m, i);
          const b = placeBefore(from, to, m + 1, i);
          seen.add(b);
          assert(Math.abs(a - b) <= 1, 'a car jumps two places on one straight');
          if (b < a) passes++;
        }
        assertEqual(seen.size, 4, 'two cars hold one place');
      }
    }
    note(`400 races: wins ${wins.join(', ')}; poles ${poles.join(', ')}; ${orders.size} of 24 finishing orders; ${(passes / 400).toFixed(1)} passes a race`);
    for (let i = 0; i < 4; i++) {
      assert(wins[i] >= 70 && wins[i] <= 130, `car ${i} wins ${wins[i]} of 400`);
      assert(poles[i] >= 60, `car ${i} is on pole ${poles[i]} times of 400`);
    }
    assertEqual(orders.size, 24, 'some finishing orders never happen');
    assert(passes / 400 >= 8 && passes / 400 <= 18, 'there is hardly any passing, or nothing but');
    // The winner is nothing but the seed: asked again, in any order, it is the same.
    assertEqual(raceWinner(12345), raceWinner(12345), 'the winner changes when asked twice');
    assert(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => raceWinner(n))).size === 4, 'the winner does not vary with the seed');
  });

  test('walked from end to end: no two cars ever overlap, all are on the tarmac, clear of walls, posts and pads, and whole inside an iPhone 15', () => {
    // The tarmac runs from the white line painted along its inner edge to the kerb along its outer one.
    const inner = TRACK.halfWidth - 0.035;
    const outer = TRACK.halfWidth - 0.002;
    const postR = 0.07;
    let closest = 9;
    let worst = 0;
    let abreast = 0;
    let passesSeen = 0;
    for (const [from, to] of RACES) {
      let wasAbreast = false;
      let pairs = 0;
      for (let s = 0; s <= SHOW_SECONDS + 1e-9; s += FRAME) {
        place(s, from, to);
        let level = false;
        for (let i = 0; i < 4; i++) {
          // On the tarmac, between its painted edges.
          assert(side[i] + CAR.width / 2 <= outer + 1e-6 && -side[i] + CAR.width / 2 <= inner + 1e-6, `car ${i} is ${side[i].toFixed(3)} off the middle of the track at ${s.toFixed(2)}s`);
          for (const [x, z] of corners(i)) {
            assert(Math.abs(x) > outX + 0.02 || Math.abs(z) > outZ + 0.02, `car ${i} is on the wall at ${s.toFixed(2)}s`);
            assert(z < 6.4 - 0.39 - 0.1, `car ${i} is on the pads at ${s.toFixed(2)}s`);
            assert(z > TRACK.zFar - outer - 0.01 && Math.abs(x) < TRACK.half + outer + 0.01, `car ${i} is off the track at ${s.toFixed(2)}s`);
            for (const y of [-0.1, CAR.height - 0.07]) {
              const r = reach(cameras[0].camera, x, y, z);
              worst = Math.max(worst, r.x);
              // Seven parts in a hundred of the way in from the frame's edge, all the way round (review, 14 Dec 2026).
              assert(r.x <= 0.93 && r.y <= 1, `car ${i} comes too near the edge of an iPhone 15's frame at ${s.toFixed(2)}s (${r.x.toFixed(3)})`);
            }
          }
          // Clear of the retreat's two posts, which stand in the near corners of the track.
          for (const px of RETREAT_POST_XS) {
            const dx = px - at[i].x;
            const dz = RETREAT_POST_Z - at[i].z;
            const across = Math.abs(dx * Math.cos(yaw[i]) - dz * Math.sin(yaw[i])) - CAR.width / 2;
            const along = Math.abs(dx * Math.sin(yaw[i]) + dz * Math.cos(yaw[i])) - CAR.length / 2;
            const gap = Math.hypot(Math.max(across, 0), Math.max(along, 0));
            assert(gap > postR + 0.03, `car ${i} clips a retreat post at ${s.toFixed(2)}s (${gap.toFixed(3)})`);
          }
          for (let j = i + 1; j < 4; j++) {
            // A finger of air round each: never touching, never through one another.
            assert(!touching(i, j, 0.012), `cars ${i} and ${j} overlap at ${s.toFixed(2)}s`);
            const along = Math.abs(dist[i] - dist[j]);
            const across = Math.abs(side[i] - side[j]);
            // Kept apart one way or the other at every moment: a clear length along, or a clear width across.
            assert(along >= CAR.length + 0.06 || across >= CAR.width + 0.035, `cars ${i} and ${j} are ${along.toFixed(2)} along and ${across.toFixed(2)} across at ${s.toFixed(2)}s`);
            if (along < CAR.length * 0.35 && s > START && s < FINISH) {
              level = true;
              closest = Math.min(closest, across - CAR.width);
              abreast++;
            }
          }
        }
        if (level && !wasAbreast) pairs++;
        wasAbreast = level;
      }
      assert(pairs >= 4, `only ${pairs} passes side by side in the race with seed ${to}`);
      passesSeen += pairs;
    }
    note(`${RACES.length} races walked at ${1 / FRAME} frames a second: ${passesSeen} times two cars were level, ${(closest * 100).toFixed(0)} hundredths of air between them; a car comes within ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    assert(abreast > 100 && closest >= 0.035, 'two cars are never properly side by side');
    // A pass is made where a phone shows the whole width of the track.
    const camera = cameras[0].camera;
    for (const x of [TRACK.half + RACE.outside + CAR.width / 2]) {
      assert(reach(camera, x, CAR.height - 0.07, RACE.passZ).x <= 0.93, 'the outside car of a pair is too near the edge of the frame where passing starts');
    }
  });

  test('every car faces the way it is going, never goes backwards, never jumps, and the order really changes', () => {
    const was = at.map((p) => p.clone());
    const wasDist = [0, 0, 0, 0];
    const wasYaw = [0, 0, 0, 0];
    let fastest = 0;
    for (const [from, to] of RACES) {
      place(0, from, to);
      let leader = -1;
      let leads = 0;
      const led = new Set<number>();
      for (let s = 0; s <= SHOW_SECONDS + 1e-9; s += FRAME) {
        for (let i = 0; i < 4; i++) {
          was[i].copy(at[i]);
          wasDist[i] = dist[i];
          wasYaw[i] = yaw[i];
        }
        place(s, from, to);
        let first = 0;
        for (let i = 0; i < 4; i++) {
          if (dist[i] > dist[first]) first = i;
          const step = at[i].distanceTo(was[i]);
          const speed = step / FRAME;
          fastest = Math.max(fastest, speed);
          // No teleports: well under a car's length a frame, at any moment of the show.
          assert(step < CAR.length * 0.67, `car ${i} moves ${step.toFixed(2)} in one frame at ${s.toFixed(2)}s`);
          assert(speed <= RACE_PACE * 1.3, `car ${i} does ${speed.toFixed(2)} at ${s.toFixed(2)}s`);
          assert(dist[i] >= wasDist[i] - 1e-9, `car ${i} goes backwards at ${s.toFixed(2)}s`);
          // In the race nobody stops or crawls: at least half pace once away, even in a corner while being passed.
          if (s > START + 3 && s < FINISH) assert(speed >= RACE_PACE * 0.45, `car ${i} is down to ${speed.toFixed(2)} at ${s.toFixed(2)}s`);
          if (step > 0.02) {
            // A thing whose nose is its own +z, turned by its yaw, points along (sin, cos).
            const dot = (Math.sin(yaw[i]) * (at[i].x - was[i].x) + Math.cos(yaw[i]) * (at[i].z - was[i].z)) / step;
            assert(dot > 0.97, `at ${s.toFixed(2)}s car ${i} points ${dot.toFixed(2)} off the way it moves`);
          }
          let turn = Math.abs(yaw[i] - wasYaw[i]);
          if (turn > Math.PI) turn = 2 * Math.PI - turn;
          assert(turn < 0.6, `car ${i} spins ${turn.toFixed(2)} in one frame at ${s.toFixed(2)}s`);
        }
        if (s > START && s <= FINISH && first !== leader) {
          leader = first;
          leads++;
          led.add(first);
        }
      }
      assertEqual(leader, raceWinner(to), 'the car in front at the flag is not the winner');
      assert(leads >= 3 && led.size >= 2, `the lead changes ${leads - 1} times among ${led.size} cars in the race with seed ${to}`);
    }
    note(`the fastest a car goes is ${fastest.toFixed(2)} units a second, ${(fastest * FRAME / CAR.length * 100).toFixed(0)}% of its length a frame at 20 frames a second`);
    assert(fastest > RACE_PACE * 1.05, 'nobody ever goes faster than the pack: there is no passing');
    // The leader of the line never goes back and never jumps, through the whole show.
    let last = leadAt(0);
    for (let s = 0; s <= SHOW_SECONDS; s += 0.01) {
      const now = leadAt(s);
      assert(now >= last - 1e-9 && now - last < RACE_PACE * 0.0101, `the pace jumps at ${s.toFixed(2)}s`);
      last = now;
    }
  });

  test('after the flag they slow, roll round once more and draw up on the grid in the order they finished, and stay', () => {
    const order: number[] = [];
    for (const [from, to] of RACES) {
      finishOrder(to, order);
      // Slowing at once after the flag.
      place(FINISH + 4, from, to);
      const a = at.map((p) => p.clone());
      place(FINISH + 4 + FRAME, from, to);
      for (let i = 0; i < 4; i++) assert(at[i].distanceTo(a[i]) / FRAME < RACE_PACE * 0.75, `car ${i} is still racing four seconds after the flag`);
      for (const s of [HOME, HOME + 5, SHOW_SECONDS - 0.01, SHOW_SECONDS]) {
        place(s, from, to);
        for (let k = 0; k < 4; k++) {
          const i = order[k];
          assert(Math.abs(at[i].x - gridX(k)) < 0.002 && Math.abs(at[i].z - (TRACK.zNear + gridLane(k))) < 0.002, `at ${s}s the car that came ${k + 1} is not in box ${k}`);
          assert(Math.abs(yaw[i] - Math.PI / 2) < 0.02, `car ${i} is not pointing down the straight`);
        }
      }
    }
    // The home screen's show comes round again without a jump: the end of one is the grid of the next.
    for (const n of [0, 1, 2, 7]) {
      place(SHOW_SECONDS, showSeed(n - 1), showSeed(n));
      const end = at.map((p) => p.clone());
      place(0, showSeed(n), showSeed(n + 1));
      for (let i = 0; i < 4; i++) assert(at[i].distanceTo(end[i]) < 0.002, `car ${i} jumps when show ${n} gives way to the next`);
    }
  });

  test('the race is timed from the start of the round and is the same on two phones; with no round it runs on the scenery clock', () => {
    assertEqual(ROUND.read, null, 'a round is on before anybody began one');
    // No round: the scenery clock, round and round.
    showNow(20);
    assert(SHOW.s === 20 && SHOW.to === showSeed(0) && SHOW.from === showSeed(-1), 'the first show is not the first show');
    showNow(SHOW_SECONDS * 3 + 7.5);
    assert(Math.abs(SHOW.s - 7.5) < 1e-9 && SHOW.to === showSeed(3) && SHOW.from === showSeed(2), 'the show does not come round on the home screen');
    // A round: the battle clock, whatever the scenery clock says, and the battle's own seed.
    let ms = 0;
    const seed = seedFromText('a-battle-both-phones-are-in');
    const end = beginRound(() => ms, seed);
    for (const [clock, scenery] of [[0, 999], [14_999, 3], [15_000, 0.2], [61_250, 4000], [105_000, 1], [149_000, 77]]) {
      ms = clock;
      showNow(scenery);
      assert(Math.abs(SHOW.s - clock / 1000) < 1e-9, `the show is at ${SHOW.s}s when the round is at ${clock / 1000}s`);
      assertEqual(SHOW.to, seed, 'the race is not the round\'s own');
    }
    // It does not come round again in a round: past the end the cars stay on the grid.
    ms = 400_000;
    showNow(5);
    assertEqual(SHOW.s, SHOW_SECONDS, 'the show starts again during a round');
    // Two phones: the same seed and the same clock give the same picture to the last decimal, whatever each showed before.
    const phone = (warm: number) => {
      raceAt(33, gridSeed(warm), warm, 0, at[0]);
      const out: number[] = [];
      for (const clock of [0, 15_300, 48_765, 90_010, 104_990, 118_000]) {
        ms = clock;
        showNow(warm);
        for (let i = 0; i < 4; i++) {
          const h = raceAt(SHOW.s, SHOW.from, SHOW.to, i, at[i]);
          out.push(at[i].x, at[i].z, h);
        }
      }
      return out;
    };
    const one = phone(7);
    const two = phone(424242);
    for (let k = 0; k < one.length; k++) assertEqual(one[k], two[k], 'two phones in one battle see different races');
    assertEqual(seedFromText('abc'), seedFromText('abc'), 'the seed from a battle id is not steady');
    assert(seedFromText('abc') !== seedFromText('abd'), 'two battles share a seed');
    end();
    assertEqual(ROUND.read, null, 'the round does not end');
    // The screens that run a battle hand the battle clock over, and nothing else decides the race.
    for (const screen of ['src/demo/DiceDemoScreen.tsx', 'src/demo/TwoPlayerScreen.tsx']) {
      const src = code(screen);
      assert(/beginRound\(\s*\(\) => [^;]*clockElapsed\(clockRef\.current, Date\.now\(\)\)/.test(src), `${screen} does not give the scenery the battle clock`);
    }
    assert(/seedFromText\(sharedBattleId \?\?/.test(code('src/demo/DiceDemoScreen.tsx')), 'a battle between two phones is not seeded from the id they share');
    for (const file of [WHAT.lifeFile, 'src/arena/speedwayBoard.tsx']) {
      const src = code(file);
      assert(/showNow\(t\)/.test(src), `${file} does not ask which second of the show it is`);
    }
    assert(!code('src/arena/roundClock.ts').includes('Math.random'), 'roundClock.ts uses Math.random');
  });

  test('the gantry and the marshal are at the grid, on the near side, and not at the far left; the lamps face the camera over the track', () => {
    const inZ = TUNING.tray.innerDepth / 2;
    // The gantry: over the front straight just beyond the line, from the near wall out to the far edge of the track.
    assert(GANTRY.x > RACE.lineX + RACE.lineWidth + 0.2 && GANTRY.x < TRACK.half - TRACK.r, 'the gantry is not on the front straight beyond the line');
    assert(GANTRY.x - gridX(0) < 1.5, 'the gantry is a long way from the grid');
    assert(GANTRY.zFrom > inZ + 0.05 && GANTRY.zTo < 6.4 - 0.39, 'the gantry is over the tray, or over the pads');
    assert(GANTRY.zTo >= TRACK.zNear + TRACK.halfWidth, 'the gantry does not span the track');
    // Higher than the bunting on the near wall, so the lamps are not behind a flag.
    assert(GANTRY.y > TUNING.tray.wallHeight + 0.16 + 0.1, 'the gantry is under the bunting');
    for (let i = 0; i < LAMPS; i++) {
      const z = GANTRY.lampZ + i * GANTRY.lampGap;
      assert(z - GANTRY.lamp > GANTRY.zFrom && z + GANTRY.lamp < GANTRY.zTo, `lamp ${i} is off the bar`);
      assert(z > outZ, `lamp ${i} is over the wall, not the track side`);
      for (const { label, camera } of cameras) {
        const r = reach(camera, GANTRY.x + GANTRY.lamp, GANTRY.y + 0.07, z);
        assert(r.x <= 0.93 && r.y <= 0.93, `${label}: lamp ${i} is at the edge of the frame`);
      }
    }
    assert(GANTRY.lampGap > GANTRY.lamp * 2 + 0.02, 'the lamps run together');
    // Big enough to count on a phone: each lamp seven points across.
    assert(((GANTRY.lamp * 2) / 4.6) * 264 * (19.5 / (19.5 - GANTRY.y)) >= 7, 'a lamp is too small to see');
    const parts = gantryParts();
    for (const part of parts) {
      const [x, y, z] = part.p ?? [0, 0, 0];
      assert(z > inZ + 0.05, `a piece of the gantry at (${x.toFixed(2)}, ${z.toFixed(2)}) is over the tray`);
      assert(z > 4 && Math.abs(x) < TRACK.half - TRACK.r, 'a piece of the gantry is not at the grid');
      assert(y > TUNING.tray.wallHeight, 'a piece of the gantry is down on the track, in the cars\' way');
      part.g.dispose();
    }
    const board = code('src/arena/speedwayBoard.tsx');
    assert(/\.\.\.gantryParts\(\)/.test(board) && /<StartLamps \/>/.test(board), 'the gantry is not built with the barrier');
    assert(!/left \? <StartLights/.test(board), 'the start lights are still on the far left corner');
    // The marshal: on the near wall at the line, beside the pole box.
    assert(MARSHAL.z > inZ + 0.2 && MARSHAL.z < outZ + 0.1, 'the marshal is not on the near wall');
    assert(Math.abs(MARSHAL.x - RACE.lineX) < 0.6 && MARSHAL.x < GANTRY.x - 0.6, 'the marshal is not at the line');
    assert(MARSHAL.y >= TUNING.tray.wallHeight + 0.05 + WALL_TIRE.tube * 2, 'the marshal stands in the tires');
  });

  test('the marshal keeps the flag along the wall, brings it out over the line as the winner arrives and waves it, never over the tray', () => {
    // Kept until the leader is on the last straight; out and waving as the winner crosses; put away again.
    for (let s = 0; s < FINISH - RACE.flagBefore; s += 0.5) {
      assertEqual(flagOut(s), 0, `the flag is out at ${s}s`);
      assertEqual(waveAt(s), 0, `the flag is waved at ${s}s`);
      assertEqual(flagYaw(s), FLAG_REST, 'the flag is not at rest');
    }
    assert(flagOut(FINISH - 1) > 0.99 && flagOut(FINISH + RACE.flagAfter - 0.5) > 0.99, 'the flag is not out as the cars cross the line');
    assertEqual(flagOut(FINISH + RACE.flagAfter + 2), 0, 'the flag is never put away');
    let moving = 0;
    let last = flagYaw(FINISH - RACE.flagBefore - 1);
    for (let s = FINISH - RACE.flagBefore - 1; s < FINISH + RACE.flagAfter + 3; s += 0.05) {
      const w = waveAt(s);
      assert(w >= -1 && w <= 1, 'the wave is out of range');
      const y = flagYaw(s);
      assert(Math.abs(y - last) < 0.22, `the flag jumps at ${s.toFixed(2)}s`);
      last = y;
      if (Math.abs(w) > 0.2) moving += 0.05;
    }
    assert(moving > 4, `he waves for only ${moving.toFixed(1)}s`);
    // Wherever the flag is, at rest or waved, the whole cloth is beyond the wall's inner face and inside both frames.
    const inZ = TUNING.tray.innerDepth / 2;
    const lo = FLAG_OUT - FLAG_SWEEP - BODY_TURN - 0.05;
    const hi = FLAG_REST + 0.05;
    for (let a = lo; a <= hi; a += 0.05) {
      // The stick runs out from his hand along his own +z, turned by `a`; the cloth lies beside it on his own +x.
      for (const [lx, lz] of [[0, 0], [0, FLAG_REACH], [0.31, FLAG_REACH - 0.3], [0.31, FLAG_REACH]]) {
        const x = MARSHAL.x + (FLAG_HAND.x + lx * Math.cos(a) + lz * Math.sin(a)) * MARSHAL_SCALE;
        const z = MARSHAL.z + (FLAG_HAND.z - lx * Math.sin(a) + lz * Math.cos(a)) * MARSHAL_SCALE;
        const y = MARSHAL.y + (FLAG_HAND.y + 0.08) * MARSHAL_SCALE;
        assert(z > inZ + 0.05, `the flag is over the tray at ${a.toFixed(2)} (${x.toFixed(2)}, ${z.toFixed(2)})`);
        assert(z < 6.4 - 0.3, `the flag is over the pads at ${a.toFixed(2)}`);
        for (const { label, camera } of cameras) {
          const r = reach(camera, x, y, z);
          assert(r.x <= 0.93 && r.y <= 0.93, `${label}: the flag leaves the frame (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
        }
      }
    }
    // Waved, it is over the line; kept, it is not over the track at all.
    const tip = (a: number) => MARSHAL.z + (FLAG_HAND.z + FLAG_REACH * Math.cos(a)) * MARSHAL_SCALE;
    assert(tip(FLAG_OUT) > TRACK.zNear, 'the flag does not reach out over the track');
    assert(tip(FLAG_REST) < TRACK.zNear - TRACK.halfWidth + 0.2, 'the flag is kept out over the track, on top of the grid');
    const clothX = MARSHAL.x + (FLAG_HAND.x + 0.155) * MARSHAL_SCALE;
    assert(Math.abs(clothX - (RACE.lineX + RACE.lineWidth / 2)) < 0.35, 'the flag is not waved over the line');
    // He is no taller on the wall than keeps him off the tray's floor from where the camera is.
    for (const { label, camera } of cameras) {
      const r = reach(camera, MARSHAL.x, MARSHAL.y + 0.58 * MARSHAL_SCALE, MARSHAL.z);
      assert(r.x <= 0.93 && r.y <= 0.93, `${label}: the marshal is at the edge of the frame`);
      const head = new THREE.Vector3(MARSHAL.x, MARSHAL.y + 0.46 * MARSHAL_SCALE, MARSHAL.z - 0.13 * MARSHAL_SCALE);
      const k = camera.position.y / (camera.position.y - head.y);
      const shadow = camera.position.z + (head.z - camera.position.z) * k;
      assert(shadow > inZ, `${label}: the marshal's shoulders are between the camera and the tray's floor (${shadow.toFixed(2)})`);
    }
  });
});

suite(`${WHAT.name} · the track`, () => {
  const theme = ARENA_THEMES[id];
  const inX = TUNING.tray.innerWidth / 2;
  const inZ = TUNING.tray.innerDepth / 2;
  const outX = inX + TUNING.tray.wallThickness;
  const outZ = inZ + TUNING.tray.wallThickness;

  test('the barrier goes round all four walls, stays on them, and carries a tire every hand all the way round', () => {
    const seen = { left: 0, right: 0, far: 0, near: 0 };
    const parts = barrierParts();
    for (const part of parts) {
      const [x, , z] = part.p ?? [0, 0, 0];
      if (x < -inX) seen.left++;
      else if (x > inX) seen.right++;
      else if (z < -inZ) seen.far++;
      else if (z > inZ) seen.near++;
      const reachX = Math.abs(x) - inX;
      const reachZ = Math.abs(z) - inZ;
      assert(reachX > -0.012 || reachZ > -0.012, `a piece of the barrier at (${x.toFixed(2)}, ${z.toFixed(2)}) is inside the tray`);
      assert(Math.abs(x) < outX + 0.5 && Math.abs(z) < outZ + 0.5, 'a piece of the barrier is out on the track');
      part.g.dispose();
    }
    assertEqual(seen.left, seen.right, 'the two long walls are not built alike');
    assert(seen.far > 40 && seen.near > 40, 'an end wall has no barrier');
    const tires = tireSpots();
    const sides = { left: 0, right: 0, far: 0, near: 0 };
    const reachOut = WALL_TIRE.r + WALL_TIRE.tube;
    for (const { p: [x, y, z] } of tires) {
      assert(y > TUNING.tray.wallHeight, 'a tire is below the top of the barrier');
      // Wholly on the wall top: no tire hangs over the tray or out over the track.
      const onLong = Math.abs(x) - reachOut > inX - 0.001 && Math.abs(x) + reachOut < outX + 0.001;
      const onShort = Math.abs(z) - reachOut > inZ - 0.001 && Math.abs(z) + reachOut < outZ + 0.001;
      assert(onLong || onShort, `a tire at (${x.toFixed(2)}, ${z.toFixed(2)}) hangs off the wall top`);
      if (onLong && x < 0) sides.left++;
      else if (onLong) sides.right++;
      else if (z < 0) sides.far++;
      else sides.near++;
    }
    assertEqual(sides.left, sides.right, 'the long walls have different numbers of tires');
    assertEqual(sides.far, sides.near, 'the end walls have different numbers of tires');
    assert(sides.left >= 20 && sides.far >= 10, 'the tires are too few to be a tire barrier');
    note(`the barrier is ${parts.length} pieces in one draw call, and ${tires.length} tires in one more`);
  });

  test('the track outside is one flat ribbon round the tray, facing up, clear of the wall and the pads', () => {
    const g = trackGeometry();
    const pos = g.getAttribute('position');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      assert(Math.abs(a.x) > outX || Math.abs(a.z) > outZ, 'the track runs under the wall');
      assert(a.z < 6.4 - 0.39, 'the track runs under the pads');
      assert(a.y < 0 && a.y > -0.12, 'the track is not lying on the grass');
      // Every triangle faces the camera.
      const up = b.sub(a).cross(c.sub(a)).y;
      assert(up >= 0, 'a triangle of the track faces down');
    }
    assert(pos.count / 3 > 2000, 'the track is too coarse to be round at the corners');
    g.dispose();
    // What is drawn and what is driven are one sum: the kerb is outside the tarmac the cars keep to.
    assert(CAR.width / 2 < TRACK.halfWidth - 0.08, 'a car is as wide as the track');
    assert(TRACK.half - TRACK.halfWidth > outX + 0.02, 'the track is cut into the wall');
  });

  test('the floor is a start straight: dark slate tarmac, a rumble strip round it, a chequered line across the middle', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => {
      // The mean of a small patch, so one grain does not decide it.
      const c = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / 9;
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // Open tarmac, in four places a long way apart: dark, nearly without colour, and all one tone.
    const open = [at(26, 62), at(86, 40), at(50, 80), at(88, 86)];
    for (const c of open) {
      assert(sum(c) < 270, `the tarmac is pale: ${c.map(Math.round)}`);
      assert(Math.max(...c) - Math.min(...c) < 40, `the tarmac is coloured: ${c.map(Math.round)}`);
      const d = apart(c, IVORY);
      assert(d >= 45, `the tarmac is only ${d.toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 45, `the tarmac is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    for (const c of open) assert(Math.abs(sum(c) - sum(open[0])) < 12, 'the tarmac is blotchy');
    note(`the tarmac is ${apart(open[0], IVORY).toFixed(0)} from an ivory dice in Lab`);
    // The finish line, across the middle (y 102): light and dark squares by turns, 4.6 across.
    const light = at(58, 100);
    const dark = at(63, 100);
    assert(sum(light) > sum(dark) + 250, `no chequered line: ${light.map(Math.round)} beside ${dark.map(Math.round)}`);
    assert(sum(at(58, 104)) < sum(at(63, 104)) - 250, 'the second row of squares is not set against the first');
    // The rumble strip along the foot of the wall: coral, then white, six units each.
    const coral = at(13, 102);
    const white = at(13, 108);
    assert(coral[0] > coral[2] + 70 && coral[0] > coral[1] + 50, `the rumble strip is not coral: ${coral.map(Math.round)}`);
    assert(sum(white) > 560 && Math.max(...white) - Math.min(...white) < 40, `the rumble strip has no white block: ${white.map(Math.round)}`);
    // A grid box: the white bar across at 21 from the line on one side, open tarmac inside it.
    assert(sum(at(71, 81)) > sum(at(71, 76)) + 100, 'no start grid painted toward the line');
  });

  test('the ground outside is mown grass, deep and even, and not the Green face', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    let r = 0;
    let g = 0;
    let b = 0;
    let lo = 765;
    let hi = 0;
    for (let i = 0; i < px.length; i += 3) {
      r += px[i];
      g += px[i + 1];
      b += px[i + 2];
      lo = Math.min(lo, px[i] + px[i + 1] + px[i + 2]);
      hi = Math.max(hi, px[i] + px[i + 1] + px[i + 2]);
    }
    const n = px.length / 3;
    const mean = [r / n, g / n, b / n];
    assert(mean[1] > mean[0] + 40 && mean[1] > mean[2] + 40, `the ground is not grass: ${mean.map(Math.round)}`);
    assert(apart(mean, hex(FACES.Green)) > 30, 'the grass is the Green face');
    assert(hi - lo < 120, 'the grass has light patches in it');
  });

  test('the tire stack has its cone on top, and the pothole is boards and cones round one shaft', () => {
    const stack = buildMound(theme.look.mound);
    const crown = stack.group.children.filter((o) => o.userData.hazard?.crown);
    assert(crown.length >= 3, 'the cone is missing from the top of the stack');
    assert(stack.group.children.length - crown.length >= 5, 'the stack is not four tires');
    stack.dispose();
    const hole = buildPit(theme.look.pit);
    assertEqual(hole.live.length, 1, 'the pothole has no shaft drawn in it');
    // A pothole of its own, not the Sun Temple's well with a sun in it: that was a pool (review, 14 Dec 2026).
    assert(PIT_MODES.pothole !== undefined, 'no pothole mode in the pit shader');
    assert(/pothole: \{ mode: 'pothole'/.test(code('src/arena/hazardShapes.ts')), 'the pothole is not drawn as a pothole');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(new RegExp(`#elif MODE == ${PIT_MODES.pothole}\\b`, 'g')) ?? []).length, 2, 'the pothole needs its sides AND its bottom');
    // Earth at the bottom of it, not water: brown, and nowhere near the retreat pool's blue.
    const earth = hex(theme.look.pit.surface);
    assert(earth[0] > earth[2] + 40, `the bottom of the pothole is not earth: ${theme.look.pit.surface}`);
    assert(hole.group.children.length >= 8, 'the pothole is a bare frame');
    hole.dispose();
  });

  test('the garage has a door that rolls, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  pitGarage: {'));
    assert(/k\.in\('door'/.test(design.slice(0, 6000)), 'the garage has no roller door of its own to move');
    const png = readFileSync('assets/arenas/speedway.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/speedway: require\('\.\.\/\.\.\/assets\/arenas\/speedway\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });
});
