import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { barrierParts, tireSpots, trackGeometry, WALL_TIRE } from '../src/arena/speedwayBoard';
import { carParts, FLAG_HAND, FLAG_REACH, FLAG_SWEEP } from '../src/arena/speedwayLife';
import { PIT_MODES } from '../src/arena/pitShader';
import {
  CAR, CAR_LINE, CARS, LAMPS, lampsAt, lampsGo, LANE_POINTS, lapAt, LAP_SECONDS, LIGHTS_SECONDS, MARSHAL, MARSHAL_SCALE, TRACK, trackAt, TRACK_LENGTH,
  waveAt, WAVE_SECONDS,
} from '../src/arena/speedwayPlace';
import { fuse } from '../src/arena/fairKit';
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
  price: 2600,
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

  test('the cars keep to the track all the way round, off the tray and the pads, and whole inside an iPhone 15', () => {
    const P = new THREE.Vector3();
    let worst = 0;
    for (let u = 0; u < 1; u += 0.001) {
      const heading = trackAt(u, P, CAR_LINE);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        // A corner of the car: its own x across, its own z along, turned to its heading.
        const lx = (sx * CAR.width) / 2;
        const lz = (sz * CAR.length) / 2;
        const x = P.x + lx * Math.cos(heading) + lz * Math.sin(heading);
        const z = P.z - lx * Math.sin(heading) + lz * Math.cos(heading);
        assert(Math.abs(x) > outX - 0.001 || Math.abs(z) > outZ - 0.001, `a car is on the wall at lap ${u.toFixed(3)}`);
        assert(z < 6.4 - 0.39, `a car is on the pads at lap ${u.toFixed(3)}`);
        for (const y of [-0.1, CAR.height - 0.12]) {
          const r = reach(cameras[0].camera, x, y, z);
          worst = Math.max(worst, r.x);
          // Seven parts in a hundred of the way in from the frame's edge, all the way round (review, 14 Dec 2026).
          assert(r.x <= 0.93 && r.y <= 1, `a car comes too near the edge of an iPhone 15's frame at lap ${u.toFixed(3)} (${r.x.toFixed(3)})`);
        }
      }
    }
    note(`a car comes within ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    // The car that is built is the size the sums above are done with.
    const g = fuse(carParts('#ffffff', '#ffffff', '#ffffff'));
    g.computeBoundingBox();
    const b = g.boundingBox!;
    assert(b.max.x - b.min.x <= CAR.width + 0.005, `the car is ${(b.max.x - b.min.x).toFixed(3)} wide, over ${CAR.width}`);
    assert(b.max.z - b.min.z <= CAR.length + 0.01, `the car is ${(b.max.z - b.min.z).toFixed(3)} long, over ${CAR.length}`);
    assert(b.max.y <= CAR.height + 0.01 && b.min.y >= -0.001, 'the car is taller than it says, or under the ground');
    // Big enough to be a car on a phone: 35 points long on a screen 393 wide (the tray's 5.6 units span about 320).
    const points = (CAR.length / 5.6) * 320;
    assert(points >= 35, `a car is ${points.toFixed(0)} points long`);
    assert(b.max.z > 0.37 && b.min.z < -0.37, 'the car is not built nose to +z');
    // Bold, because it cannot be wide: it fills the width and the length it is allowed.
    assert(b.max.x - b.min.x >= CAR.width - 0.01 && b.max.z - b.min.z >= CAR.length - 0.02, 'the car does not fill its own footprint');
    g.dispose();
    // The barrier's top hides the ground beside it out to about x 3.0: no more than a sliver of a car is behind it.
    assert(TRACK.half + CAR_LINE - CAR.width / 2 >= 2.92, 'the cars drive half hidden behind the barrier');
    // Only the back straight is out of sight, behind the garage, and the cars are spread round the lap:
    // three of the four are always in view.
    const hidden = (2 * (TRACK.half - TRACK.r)) / TRACK_LENGTH;
    for (let t = 0; t < LAP_SECONDS; t += 0.25) {
      const out = CARS.filter((_c, i) => {
        const u = lapAt(t, i);
        trackAt(u, P);
        return P.z <= TRACK.zFar + 0.001 && Math.abs(P.x) <= TRACK.half - TRACK.r;
      }).length;
      assert(out <= 1, `${out} cars are behind the garage at ${t}s`);
    }
    note(`a car is behind the garage for ${(hidden * 100).toFixed(0)}% of a lap, one at a time`);
  });

  test('every car faces the way it is going, at a steady slow pace, and they never touch', () => {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (let u = 0; u < 1; u += 0.0025) {
      const heading = trackAt(u, a, CAR_LINE);
      trackAt(u + 0.0005, b, CAR_LINE);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      // A thing whose nose is its own +z, turned by `heading`, points along (sin, cos).
      const dot = (Math.sin(heading) * dx + Math.cos(heading) * dz) / len;
      assert(dot > 0.995, `at lap ${u.toFixed(3)} the car points ${dot.toFixed(2)} off the way it moves`);
      assert(Math.abs(len - TRACK_LENGTH * 0.0005) < 0.002, 'the pace jumps');
    }
    assert(LAP_SECONDS >= 30, 'a lap takes under half a minute');
    assert(TRACK_LENGTH / LAP_SECONDS < 1.4, 'the cars are too fast for a board drawn 20 times a second');
    for (let t = 0; t < LAP_SECONDS; t += 1.7) {
      const at = CARS.map((_c, i) => lapAt(t, i)).sort((p, q) => p - q);
      for (let i = 0; i < at.length; i++) {
        const gap = ((at[(i + 1) % at.length] - at[i] + 1) % 1) * TRACK_LENGTH;
        assert(gap > CAR.length * 4, `two cars are ${gap.toFixed(2)} apart at ${t.toFixed(1)}s`);
      }
    }
    assertEqual(CARS.length, 4, 'how many cars there are');
    assertEqual(new Set(CARS.map((c) => c.body)).size, CARS.length, 'two cars are painted alike');
    // None of them is painted a face colour: a car is about the size of a dice.
    for (const car of CARS) {
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(hex(car.body), hex(face)) > 18, `a car painted ${car.body} could be taken for the ${name} face`);
      }
    }
  });

  test('the marshal holds the flag still, then waves it, on a timer, over the strip and never the tray', () => {
    assertEqual(waveAt(0), 0, 'he is already waving in the first frame');
    let moving = 0;
    let last = waveAt(0);
    for (let t = 0; t < WAVE_SECONDS * 2; t += 0.05) {
      const w = waveAt(t);
      assert(w >= -1 && w <= 1, 'the wave is out of range');
      assert(Math.abs(w - last) < 0.2, `the flag jumps at ${t.toFixed(2)}s`);
      last = w;
      if (Math.abs(w) > 0.2) moving += 0.05;
    }
    assert(moving > 3 && moving < WAVE_SECONDS * 2 * 0.7, `he waves for ${moving.toFixed(1)}s of ${WAVE_SECONDS * 2}`);
    // He stands on the far right corner of the wall and faces out: the flag is always beyond the wall's inner face.
    assert(MARSHAL.x > TUNING.tray.innerWidth / 2 + 0.2 && MARSHAL.z < -TUNING.tray.innerDepth / 2 - 0.2, 'he does not stand on the corner');
    for (let a = -FLAG_SWEEP - 0.25; a <= FLAG_SWEEP + 0.251; a += 0.05) {
      for (const d of [0, FLAG_REACH]) {
        // His own +z is the world's +x, and his own +x the world's -z.
        const lx = FLAG_HAND.x + Math.sin(a) * d + (d > 0 ? Math.cos(a) * 0.31 : 0);
        const lz = FLAG_HAND.z + Math.cos(a) * d - (d > 0 ? Math.sin(a) * 0.31 : 0);
        const x = MARSHAL.x + lz * MARSHAL_SCALE;
        const z = MARSHAL.z - lx * MARSHAL_SCALE;
        const y = MARSHAL.y + (FLAG_HAND.y + 0.08) * MARSHAL_SCALE;
        assert(x > TUNING.tray.innerWidth / 2 + 0.05, `the flag is over the tray at ${a.toFixed(2)} (${x.toFixed(2)}, ${z.toFixed(2)})`);
        for (const { label, camera } of cameras) {
          const r = reach(camera, x, y, z);
          assert(r.x <= 0.95 && r.y <= 0.86, `${label}: the flag leaves the frame or climbs into the title band (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
        }
      }
    }
    // His cap, at its own height.
    for (const { label, camera } of cameras) {
      assert(reach(camera, MARSHAL.x, MARSHAL.y + 0.58 * MARSHAL_SCALE, MARSHAL.z).y <= 0.86, `${label}: the marshal is up in the title band`);
    }
  });

  test('the start lights come on one at a time, turn to go together, and go out', () => {
    let seenGo = false;
    let seenOut = false;
    for (let t = 0; t < LIGHTS_SECONDS; t += 0.25) {
      const lit = lampsAt(t);
      assert(lit >= 0 && lit <= LAMPS && Number.isInteger(lit), 'a wrong number of lamps');
      if (lampsGo(t)) {
        seenGo = true;
        assertEqual(lit, LAMPS, 'they turn to go before they are all on');
      }
      if (lit === 0) seenOut = true;
    }
    assertEqual(lampsAt(0), 1, 'the first lamp');
    assertEqual(lampsAt(LAMPS - 0.5), LAMPS, 'the last lamp');
    assert(seenGo && seenOut, 'the sequence never finishes');
    // Slow: a lamp a second. Nothing here flashes.
    assert(LIGHTS_SECONDS / (LAMPS + 2) >= 1, 'the lamps change faster than once a second');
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
