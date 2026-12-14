import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { buildJail } from '../src/arena/jails';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  armParts, BAYS_LONG, BAYS_SHORT, BLOOMS, capParts, fenceParts, GLOBE_R, globeSpots, LAMP_HEIGHT, lampSpots, signalBoxParts, trackGeometry, TRUNK_HUES,
  watchParts, waterTowerParts,
} from '../src/arena/trainstationBoard';
import {
  chimneyAt, FLAG_HAND, FLAG_REACH, FLAG_REST, FLAG_SWEEP, GATE_PIVOT, GATE_SWING, gateArmParts, masterParts, vehicleAt, vehicleParts,
} from '../src/arena/trainstationLife';
import { PIT_MODES } from '../src/arena/pitShader';
import {
  CARRIAGE, CARRIAGES, COUPLING, CROSSING, crossingLampAt, DWELL_SECONDS, ENGINE, ENGINE_PAINT, flagLiftAt, flagWaveAt, GATE_SHUT, gateAt, goneAt, GROUND,
  headAt, LANE_POINTS, LAP_SECONDS, MASTER, MASTER_SCALE, PACE, paceAt, PUFF_RISE, PUFF_SECONDS, puffAt, PUFFS, puffSize, RAMP_SECONDS, SEMAPHORE,
  SIGNAL_RAISE, signalAt, sinceStop, STOP, TRACK, trackAt, TRACK_LENGTH, TRAIN_LENGTH, vehicleBehind, vehicleLength, VEHICLES, WALL_TOP,
} from '../src/arena/trainstationPlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Train Station's own tests (a coin-shop battlefield, 14 Dec 2026),
  from the season builders' template: what is specific to this one
  board. The rules every board shares are in arenaShape, hazards, arena,
  water, itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'trainstation',
  name: 'Train Station',
  structure: 'paintedIron',
  jail: 'ticketOffice',
  mound: 'trunkStack',
  pit: 'trackBed',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'track bed', mound: 'luggage stack', sink: 'Clunk! A dice fell onto the tracks!' },
  blurb: 'A little steam train circles the platform.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/trainstationLife.tsx',
  lifeComponent: 'TrainstationLife',
  /** Where the life is, as world points to project through the game's camera (trainstationPlace.ts). */
  lane: LANE_POINTS.map(([x, z, h]) => [x, z, h] as [number, number, number]),
} as const;

const OWN_FILES = [WHAT.lifeFile, 'src/arena/trainstationBoard.tsx', 'src/arena/trainstationPlace.ts'];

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

const inX = TUNING.tray.innerWidth / 2;
const inZ = TUNING.tray.innerDepth / 2;
const outX = inX + TUNING.tray.wallThickness;
const outZ = inZ + TUNING.tray.wallThickness;
const WH = TUNING.tray.wallHeight;
/** The middle of the far left corner of the wall, where the signal box stands. */
const corner = { x: -(inX + TUNING.tray.wallThickness / 2), z: -(inZ + TUNING.tray.wallThickness / 2) };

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

suite(`${WHAT.name} · a coin-shop battlefield with a kit of its own`, () => {
  test('it is bought with coins and no other way', () => {
    const meta = THEMED_ARENA_META[id];
    assertEqual(meta.name, WHAT.name, 'its name');
    assert(typeof meta.price === 'number' && meta.price > 0, 'it has no price in coins');
    assert(meta.pass === undefined && meta.paid === undefined && meta.tier === undefined, 'it can be had some other way too');
    assertEqual(ARENA_PRICES[id], meta.price, 'its price on the shelf');
    assertEqual(ARENA_UNLOCKS[id], undefined, 'it is on the trophy ladder');
    assert(STORE_ARENAS.includes(id), 'not on the coin shelf');
    assert(!PASS_ARENAS.includes(id), 'listed with the pass battlefields');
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
    assertEqual(t.look.words.sink, WHAT.words.sink, 'the message when a dice falls in');
    assert(!/[—–]/.test(t.look.words.sink), 'a long dash in the message');
    // The owner's wording, 14 Dec 2026: a player never reads the word "die"; one of them is "a dice".
    for (const words of [t.look.words.sink, t.look.words.pit, t.look.words.mound, WHAT.blurb, WHAT.name, ARENA_BLURBS[id], THEMED_ARENA_META[id].name, THEMED_ARENA_META[id].short]) {
      assert(!/\bdie\b/i.test(words), `"${words}" says "die"`);
    }
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('nothing stands on the line or the road: what stands still is on the grass beyond the ballast, or beyond the ticket office', () => {
    /*
      On this board the strips beside the walls ARE the railway. A prop
      stands on the grass outside the ballast (and only in the far
      half, where a phone shows grass to stand on), or in the band
      beyond the line's back straight; and never on the road that comes
      in to the crossing.
    */
    const ballastOut = TRACK.half + TRACK.halfWidth + 0.03;
    const backOut = TRACK.zFar - TRACK.halfWidth - 0.03;
    for (const p of ARENA_THEMES[id].props) {
      const beyond = p.z <= backOut - 0.3;
      const onGrass = Math.abs(p.x) >= ballastOut + 0.2 && p.z <= -2.5 && p.z > backOut;
      assert(beyond || onGrass, `a ${p.kind} at (${p.x}, ${p.z}) is on the line, or where no phone shows it`);
      const onRoad = p.x < 0 && p.z > backOut && Math.abs(p.z - CROSSING.z) < CROSSING.roadHalf + 0.25;
      assert(!onRoad, `a ${p.kind} at (${p.x}, ${p.z}) stands in the road`);
    }
  });
});

suite(`${WHAT.name} · the life`, () => {
  const life = code(WHAT.lifeFile);
  const P = new THREE.Vector3();

  test('it is mounted, by structure, in BoardScenery', () => {
    const kits = code('src/arena/boardKits.tsx');
    assert(
      new RegExp(`theme\\.structure === '${WHAT.structure}' && <${WHAT.lifeComponent}\\b`).test(kits),
      `boardKits.tsx never mounts <${WHAT.lifeComponent} /> for '${WHAT.structure}'`,
    );
  });

  test('it rides the shared clock and brings no frame loop of its own', () => {
    assert(/useSceneryTick\(/.test(life), 'nothing in it is on the scenery clock');
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // A tick allocates nothing: everything a tick writes through is made once, outside it.
    for (const file of [WHAT.lifeFile, 'src/arena/trainstationBoard.tsx']) {
      const ticks = code(file).match(/\(t: number\) => \{[\s\S]*?\n    \},\n/g) ?? [];
      assert(ticks.length >= (file === WHAT.lifeFile ? 4 : 1), `only ${ticks.length} ticks found in ${file}`);
      for (const tick of ticks) {
        assert(!/\bnew\b/.test(tick), 'a tick makes something new every frame');
        assert(!/=\s*\[|=\s*\{/.test(tick), 'a tick builds an array or an object every frame');
      }
    }
    // Whatever a tick places is in place from the first frame.
    assert((life.match(/useLayoutEffect\(\(\) => tick\(0\), \[tick\]\)/g) ?? []).length >= 4, 'something in the life waits for its first tick at the origin');
  });

  test('every texture it builds goes through the app-wide cache', () => {
    for (const file of OWN_FILES) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('its lane is off the tray and inside both phone frames', () => {
    for (const [x, z] of WHAT.lane) {
      assert(Math.abs(x) > outX || Math.abs(z) > inZ, `(${x}, ${z}) is on the tray`);
    }
    for (const { label, camera } of cameras) {
      let worst = 0;
      for (const [x, z, h] of WHAT.lane) {
        for (const y of [GROUND, GROUND + h]) {
          const r = reach(camera, x, y, z);
          worst = Math.max(worst, r.x, r.y);
        }
      }
      note(`${WHAT.name}, ${label}: the lane reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the life leaves the frame`);
    }
  });

  test('the train keeps to the line all the way round, off the wall, the pads and the posts, and whole inside an iPhone 15', () => {
    let worst = 0;
    let nearPost = 9;
    for (let t = 0; t < LAP_SECONDS; t += 0.04) {
      for (let i = 0; i < VEHICLES; i++) {
        const heading = vehicleAt(t, i, P);
        const W = i === 0 ? ENGINE.width : CARRIAGE.width;
        const H = i === 0 ? ENGINE.height : CARRIAGE.height;
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          // A corner of the vehicle: its own x across, its own z along, turned to its heading.
          const lx = (sx * W) / 2;
          const lz = (sz * vehicleLength(i)) / 2;
          const x = P.x + lx * Math.cos(heading) + lz * Math.sin(heading);
          const z = P.z - lx * Math.sin(heading) + lz * Math.cos(heading);
          assert(Math.abs(x) > outX - 0.001 || Math.abs(z) > outZ - 0.001, `vehicle ${i} is on the wall at ${t.toFixed(2)}s`);
          assert(z < 6.4 - 0.39, `vehicle ${i} is on the pads at ${t.toFixed(2)}s`);
          // The retreat's two posts stand right beside the line at the near corners.
          nearPost = Math.min(nearPost, Math.hypot(Math.abs(x) - 3.3, z - 5.35));
          for (const y of [GROUND, GROUND + H - 0.1]) {
            const r = reach(cameras[0].camera, x, y, z);
            worst = Math.max(worst, r.x);
            // Seven parts in a hundred of the way in from the frame's edge, all the way round, as the Speedway's cars are held.
            assert(r.x <= 0.93 && r.y <= 1, `vehicle ${i} comes too near the edge of an iPhone 15's frame at ${t.toFixed(2)}s (${r.x.toFixed(3)})`);
          }
        }
      }
    }
    note(`the train comes within ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15, and ${nearPost.toFixed(2)} from the middle of a post`);
    assert(nearPost > 0.08, `the train runs through a post of the retreat (${nearPost.toFixed(3)})`);
    // What is built is the size the sums above are done with, nose to +z, standing on the rails.
    for (let i = 0; i < VEHICLES; i++) {
      const g = fuse(vehicleParts(i));
      g.computeBoundingBox();
      const b = g.boundingBox!;
      const W = i === 0 ? ENGINE.width : CARRIAGE.width;
      const H = i === 0 ? ENGINE.height : CARRIAGE.height;
      assert(b.max.x - b.min.x <= W + 0.005, `vehicle ${i} is ${(b.max.x - b.min.x).toFixed(3)} wide, over ${W}`);
      assert(b.max.z - b.min.z <= vehicleLength(i) + 0.01, `vehicle ${i} is ${(b.max.z - b.min.z).toFixed(3)} long, over ${vehicleLength(i)}`);
      assert(b.max.y <= H + 0.01 && b.min.y >= -0.001, `vehicle ${i} is ${b.max.y.toFixed(3)} tall, or under the rails`);
      // Bold, because it cannot be wide: it fills the footprint it is allowed.
      assert(b.max.x - b.min.x >= W - 0.03 && b.max.z - b.min.z >= vehicleLength(i) - 0.05, `vehicle ${i} does not fill its own footprint`);
      g.dispose();
    }
    // Big enough to be a train on a phone: 100 points from buffer to buffer on a screen 393 wide (the tray's 5.6 units span about 320).
    const points = (TRAIN_LENGTH / 5.6) * 320;
    assert(points >= 100, `the train is ${points.toFixed(0)} points long`);
    // The wall's top hides the ground beside it out to about x 3.0: no more than a sliver of the train is behind it.
    assert(TRACK.half - ENGINE.width / 2 >= 2.92, 'the train runs half hidden behind the wall');
    assert(TRACK.half - TRACK.halfWidth > outX + 0.02, 'the ballast is cut into the wall');
  });

  test('every vehicle faces the way it is going and follows the one in front, a coupling apart, round every corner', () => {
    const Q = new THREE.Vector3();
    for (let t = 0; t < LAP_SECONDS; t += 0.11) {
      if (paceAt(t) < 0.2) continue;
      for (let i = 0; i < VEHICLES; i++) {
        const heading = vehicleAt(t, i, P);
        const x0 = P.x;
        const z0 = P.z;
        vehicleAt(t + 0.02, i, Q);
        const dx = Q.x - x0;
        const dz = Q.z - z0;
        const len = Math.hypot(dx, dz);
        // A thing whose nose is its own +z, turned by `heading`, points along (sin, cos).
        const dot = (Math.sin(heading) * dx + Math.cos(heading) * dz) / len;
        assert(dot > 0.985, `vehicle ${i} points ${dot.toFixed(3)} off the way it moves at ${t.toFixed(2)}s`);
        if (i === 0) continue;
        // The back buffer of the one in front and the front buffer of this one: never overlapping, never pulled apart.
        const ha = vehicleAt(t, i - 1, Q);
        const ax = Q.x - (Math.sin(ha) * vehicleLength(i - 1)) / 2;
        const az = Q.z - (Math.cos(ha) * vehicleLength(i - 1)) / 2;
        const hb = vehicleAt(t, i, Q);
        const bx = Q.x + (Math.sin(hb) * vehicleLength(i)) / 2;
        const bz = Q.z + (Math.cos(hb) * vehicleLength(i)) / 2;
        const gap = Math.hypot(ax - bx, az - bz);
        assert(gap > COUPLING * 0.4 && gap < COUPLING * 1.9, `the coupling between ${i - 1} and ${i} is ${gap.toFixed(3)} at ${t.toFixed(2)}s`);
      }
    }
    assertEqual(VEHICLES, 4, 'how many vehicles there are');
    assertEqual(vehicleBehind(0), 0, 'the engine is not at the head');
    assert(Math.abs(vehicleBehind(VEHICLES - 1) + CARRIAGE.length / 2 + ENGINE.length / 2 - TRAIN_LENGTH) < 1e-9, 'the train is not as long as it says');
  });

  test('it slows into the station in front of the player, stands there, and pulls away: its pace never jumps', () => {
    // Standing: in the middle of the front straight, the whole train between the corners.
    assertEqual(goneAt(0), 0, 'it is not at the station when it has just stopped');
    assertEqual(goneAt(DWELL_SECONDS - 0.01), 0, 'it creeps while it stands');
    assert(Math.abs(goneAt(LAP_SECONDS - 1e-6) - TRACK_LENGTH) < 1e-4, 'a lap does not bring it back to the station');
    let stood = 0;
    let last = headAt(0);
    let fastest = 0;
    let lastStep = -1;
    for (let t = 0.02; t <= LAP_SECONDS * 2; t += 0.02) {
      const h = headAt(t);
      let step = h - last;
      if (step < -TRACK_LENGTH / 2) step += TRACK_LENGTH;
      assert(step >= -1e-9, `the train goes backward at ${t.toFixed(2)}s`);
      assert(step <= PACE * 0.02 * 1.02, `the train leaps at ${t.toFixed(2)}s (${step.toFixed(4)})`);
      // Its speed changes by a hair at a time: no jerk on arriving or leaving.
      if (lastStep >= 0) assert(Math.abs(step - lastStep) < PACE * 0.02 * 0.02, `the train jerks at ${t.toFixed(2)}s`);
      lastStep = step;
      fastest = Math.max(fastest, step / 0.02);
      if (step < 1e-9) stood += 0.02;
      last = h;
    }
    assert(Math.abs(stood / 2 - DWELL_SECONDS) < 0.5, `it stands ${(stood / 2).toFixed(1)}s a lap, not ${DWELL_SECONDS}`);
    assert(DWELL_SECONDS >= 5 && RAMP_SECONDS >= 3, 'it barely stops, or stops dead');
    assert(LAP_SECONDS >= 30, 'a lap takes under half a minute');
    assert(fastest < 1.4 && Math.abs(fastest - PACE) < 0.01, `the train is too fast for a board drawn 20 times a second (${fastest.toFixed(2)})`);
    // Where it stands: the front straight, centered on the player.
    const still = -sinceStop(0) + LAP_SECONDS + DWELL_SECONDS / 2;
    assertEqual(paceAt(still), 0, 'it is moving when it should be standing');
    const front = vehicleAt(still, 0, P);
    assert(Math.abs(front - Math.PI / 2) < 1e-6 && Math.abs(P.z - TRACK.zNear) < 1e-6, 'it does not stand on the front straight');
    const nose = P.x + ENGINE.length / 2;
    vehicleAt(still, VEHICLES - 1, P);
    const tail = P.x - CARRIAGE.length / 2;
    assert(Math.abs(nose + tail) < 0.02, `the standing train is off the middle: ${tail.toFixed(2)} to ${nose.toFixed(2)}`);
    assert(nose < TRACK.half - TRACK.r - 0.05 && tail > -(TRACK.half - TRACK.r) + 0.05, 'the standing train is round a corner');
    assert(Math.abs(STOP.x - (nose - ENGINE.length / 2)) < 1e-6, 'STOP is not where it stops');
    // In the first frame it is in plain view, coming up the left-hand side.
    vehicleAt(0, 0, P);
    assert(P.x < -3 && P.z > -3 && P.z < 2, `the first frame has the engine at (${P.x.toFixed(2)}, ${P.z.toFixed(2)})`);
    // Only the back straight is out of sight, behind the ticket office.
    const hidden = (2 * (TRACK.half - TRACK.r) + TRAIN_LENGTH) / PACE;
    note(`a lap is ${LAP_SECONDS}s at ${PACE.toFixed(2)} a second; the train is behind the ticket office for about ${hidden.toFixed(0)}s of it`);
    assert(hidden < LAP_SECONDS * 0.2, 'the train is out of sight for too much of the lap');
  });

  test('the engine and its three carriages are each their own color, and none could be taken for a dice face', () => {
    const paints = [ENGINE_PAINT.body, ...CARRIAGES.map((c) => c.body), ...CARRIAGES.map((c) => c.roof)];
    assertEqual(new Set([ENGINE_PAINT.body, ...CARRIAGES.map((c) => c.body)]).size, VEHICLES, 'two vehicles are painted alike');
    assertEqual(CARRIAGES.map((c) => c.kind).join(), 'coach,wagon,van', 'what the engine pulls');
    for (const paint of paints) {
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(hex(paint), hex(face)) > 22, `a vehicle painted ${paint} could be taken for the ${name} face (${apart(hex(paint), hex(face)).toFixed(0)})`);
      }
    }
    // The engine is a steam engine from above: a chimney at the front, a cab at the back, brass on the boiler.
    const g = fuse(vehicleParts(0));
    const pos = g.getAttribute('position');
    const hue = g.getAttribute('color');
    let chimney = 0;
    let brass = 0;
    const want = new THREE.Color(ENGINE_PAINT.brass);
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > ENGINE.height - 0.05 && pos.getZ(i) > 0.2) chimney++;
      if (Math.abs(hue.getX(i) - want.r) < 0.01 && Math.abs(hue.getY(i) - want.g) < 0.01 && Math.abs(hue.getZ(i) - want.b) < 0.01) brass++;
    }
    assert(chimney > 10, 'the engine has no chimney at its front');
    assert(brass > 200, 'the engine has no brass on it');
    g.dispose();
  });

  test('steam leaves the chimney puff by puff and stays where it was let go: each comes and goes by its size, never at once', () => {
    assert(PUFFS >= 5, 'too few puffs to be a trail of steam');
    assertEqual(puffSize(0), 0, 'a puff appears at full size');
    assertEqual(puffSize(1), 0, 'a puff vanishes at full size');
    let last = puffSize(0);
    let peak = 0;
    for (let k = 0; k <= 1.0001; k += 0.01) {
      const s = puffSize(k);
      assert(s >= 0 && s <= 1 && Math.abs(s - last) < 0.12, `a puff jumps at ${k.toFixed(2)}`);
      peak = Math.max(peak, s);
      last = s;
    }
    assert(peak > 0.9, 'a puff never fills out');
    // No two leave together.
    const ages = Array.from({ length: PUFFS }, (_v, i) => puffAt(3.3, i)).sort((a, b) => a - b);
    for (let i = 1; i < PUFFS; i++) assert(ages[i] - ages[i - 1] > 0.5 / PUFFS, 'two puffs leave the chimney together');
    assert(PUFF_SECONDS >= 2.5, 'the steam flickers');
    // A puff is born at the top of the chimney, over the line, and never rises as high as the wall's top.
    const C = new THREE.Vector3();
    for (let t = 0; t < LAP_SECONDS; t += 0.9) {
      chimneyAt(t, C);
      const heading = vehicleAt(t, 0, P);
      const ahead = (C.x - P.x) * Math.sin(heading) + (C.z - P.z) * Math.cos(heading);
      assert(ahead > 0.2 && ahead < ENGINE.length / 2, `the chimney is ${ahead.toFixed(2)} ahead of the middle of the engine`);
      assert(Math.abs(C.x) > outX + 0.1 || Math.abs(C.z) > outZ + 0.1, 'the steam is over the tray');
      assert(C.y + 0.03 + PUFF_RISE + 0.2 < WH, 'the steam rises over the wall');
    }
  });

  test('the crossing gate is down before the engine reaches the road and up again when the last buffer is clear', () => {
    let last = gateAt(0);
    let down = 0;
    let seenUp = false;
    for (let t = 0; t <= LAP_SECONDS; t += 0.02) {
      const g = gateAt(t);
      assert(g >= 0 && g <= 1, 'the gate is out of range');
      assert(Math.abs(g - last) < 0.03, `the gate jumps at ${t.toFixed(2)}s`);
      last = g;
      if (g > 0.5) down += 0.02;
      if (g === 0) seenUp = true;
      // Any part of the train on the road: the gate is right down.
      for (let i = 0; i < VEHICLES; i++) {
        vehicleAt(t, i, P);
        const onRoad = P.x < -TRACK.half + 0.01 && Math.abs(P.z - CROSSING.z) < CROSSING.roadHalf + vehicleLength(i) / 2;
        if (onRoad) assert(g > 0.999, `vehicle ${i} is on the crossing with the gate ${(g * 100).toFixed(0)}% down at ${t.toFixed(2)}s`);
      }
      // The lamps take turns while it is down, and are dark when it is up.
      const a = crossingLampAt(t, 0);
      const b = crossingLampAt(t, 1);
      assert(a >= 0 && a <= 1 && b >= 0 && b <= 1 && Math.abs(a + b - g) < 1e-9, 'the two lamps are not taking turns');
    }
    assert(seenUp && down > 3 && down < LAP_SECONDS * 0.3, `the gate is down for ${down.toFixed(1)}s of a lap`);
    assert(GATE_SHUT / PACE > 1.2, 'the gate shuts only as the engine arrives');
    // Slow lamps: a turn each in more than a second and a half. Nothing here flashes.
    assert(/Math\.sin\(t \* 3\.6/.test(code('src/arena/trainstationPlace.ts')), 'the lamps are not on the slow turn agreed');
    // The gate: outside the ballast, on the grass, its arm as long as the road is wide; up is nearly upright.
    assert(-CROSSING.postX > TRACK.half + TRACK.halfWidth + 0.1, 'the gate post stands in the ballast');
    assert(CROSSING.arm >= CROSSING.roadHalf * 2 && CROSSING.arm < CROSSING.roadHalf * 2 + 0.15, 'the arm does not span the road');
    assert(GATE_SWING > 1.2 && GATE_SWING < Math.PI / 2 && GATE_PIVOT < 0.5, 'the gate does not swing up out of the way');
    const arm = fuse(gateArmParts());
    arm.computeBoundingBox();
    assert(arm.boundingBox!.min.z < -CROSSING.arm + 0.02 && arm.boundingBox!.max.z < 0.2, 'the arm is not built lying along -z from its pivot');
    arm.dispose();
    // Whole inside an iPhone 15, up and down.
    for (const [y, z] of [[GATE_PIVOT + CROSSING.arm, CROSSING.z + CROSSING.roadHalf], [GATE_PIVOT, CROSSING.z - CROSSING.roadHalf]] as const) {
      const r = reach(cameras[0].camera, CROSSING.postX - 0.13, GROUND + y, z);
      assert(r.x <= 0.97, `the gate leaves an iPhone 15's frame (${r.x.toFixed(3)})`);
    }
  });

  test('the semaphore is level until the train is due away, goes up for it, and drops when it has gone', () => {
    const still = -sinceStop(0) + LAP_SECONDS;
    assertEqual(signalAt(still + 0.5), 0, 'the signal is off as the train arrives');
    assert(signalAt(still + DWELL_SECONDS) > 0.99, 'the signal is not clear when the train leaves');
    assertEqual(signalAt(still + LAP_SECONDS / 2 + DWELL_SECONDS), 0, 'the signal is still up half a lap later');
    let last = signalAt(0);
    let up = 0;
    for (let t = 0; t <= LAP_SECONDS; t += 0.02) {
      const s = signalAt(t);
      assert(s >= -1e-9 && s <= 1 + 1e-9 && Math.abs(s - last) < 0.04, `the arm jumps at ${t.toFixed(2)}s`);
      if (s > 0.5) up += 0.02;
      last = s;
    }
    assert(up > 6 && up < LAP_SECONDS / 2, `the arm is up for ${up.toFixed(1)}s of a lap`);
    assert(SIGNAL_RAISE > 0.6 && SIGNAL_RAISE < 1.1, 'the arm barely moves, or stands on end');
    // The arm lies out over the line, away from the board, and is whole inside both phones at its highest.
    const arm = fuse(armParts());
    arm.computeBoundingBox();
    const b = arm.boundingBox!;
    assert(b.min.x < -SEMAPHORE.arm + 0.01 && b.max.x < 0.15, 'the arm is not built lying along -x from its pivot');
    arm.dispose();
    const px = corner.x + SEMAPHORE.x;
    assert(px + b.max.x < -inX - 0.05, 'the semaphore is over the tray');
    for (const { label, camera } of cameras) {
      for (const a of [0, SIGNAL_RAISE]) {
        const r = reach(camera, px - Math.cos(a) * SEMAPHORE.arm, SEMAPHORE.y + Math.sin(a) * SEMAPHORE.arm + 0.06, corner.z + SEMAPHORE.z);
        assert(r.x <= 0.97 && r.y <= 0.86, `${label}: the semaphore leaves the frame or climbs into the title band (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
      }
    }
    assert(/rotation\.z = -signalAt\(t\) \* SIGNAL_RAISE/.test(code('src/arena/trainstationBoard.tsx')), 'the arm is not on the clock');
  });

  test('the station master holds his flag down, raises it before the train is due away, and waves it off: over the line, never the tray', () => {
    const still = -sinceStop(0) + LAP_SECONDS;
    assertEqual(flagLiftAt(still + 1), 0, 'the flag is up as the train arrives');
    assert(flagLiftAt(still + DWELL_SECONDS - 0.5) > 0.99, 'the flag is not up when the train is due away');
    assertEqual(flagLiftAt(still + DWELL_SECONDS + 8), 0, 'he is still waving when the train has gone');
    let last = flagWaveAt(0);
    let waving = 0;
    for (let t = 0; t <= LAP_SECONDS; t += 0.02) {
      const w = flagWaveAt(t);
      const lift = flagLiftAt(t);
      assert(lift >= -1e-9 && lift <= 1 + 1e-9 && w >= -1 && w <= 1, 'the flag is out of range');
      assert(Math.abs(w - last) < 0.08, `the flag jumps at ${t.toFixed(2)}s`);
      last = w;
      if (lift > 0.5) waving += 0.02;
    }
    assert(waving > 3 && waving < 10, `he waves for ${waving.toFixed(1)}s of a lap`);
    // He stands on the near wall's coping and faces out: the flag is always beyond the wall's inner face.
    assertEqual(MASTER.y, WALL_TOP, 'he does not stand on the coping');
    assert(Math.abs(MASTER.z) > inZ + 0.2 && Math.abs(MASTER.z) < outZ - 0.1 && Math.abs(MASTER.x) < inX - 0.3, 'he does not stand on the near wall');
    for (const lift of [0, 0.5, 1]) {
      for (let a = -FLAG_SWEEP - 0.2; a <= FLAG_SWEEP + 0.201; a += 0.1) {
        for (const d of [0, FLAG_REACH]) {
          // The stick, from his hand: down by FLAG_REST when at rest, level when up; swung by `a` about the upright.
          const down = (1 - lift) * FLAG_REST;
          const fz = Math.cos(down) * d;
          const fy = -Math.sin(down) * d;
          const lx = FLAG_HAND.x + Math.sin(a) * fz + (d > 0 ? Math.cos(a) * 0.26 : 0);
          const lz = FLAG_HAND.z + Math.cos(a) * fz - (d > 0 ? Math.sin(a) * 0.26 : 0);
          const x = MASTER.x + lx * MASTER_SCALE;
          const z = MASTER.z + lz * MASTER_SCALE;
          const y = MASTER.y + (FLAG_HAND.y + fy) * MASTER_SCALE;
          assert(z > inZ + 0.05, `the flag is over the tray (${x.toFixed(2)}, ${z.toFixed(2)})`);
          assert(y > ENGINE.height + GROUND + 0.1, 'the flag is down among the carriages');
          for (const { label, camera } of cameras) {
            const r = reach(camera, x, y, z);
            assert(r.x <= 0.95 && r.y <= 0.95, `${label}: the flag leaves the frame (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
          }
        }
      }
    }
    // He is a station master from above: a cap, wide shoulders, brass on him; and big enough to see.
    const g = fuse(masterParts());
    g.computeBoundingBox();
    const b = g.boundingBox!;
    assert(b.max.y > 0.58 && b.max.y < 0.66 && b.max.x - b.min.x > 0.26, 'he is not a figure with shoulders');
    assert(((b.max.x - b.min.x) * MASTER_SCALE) / 5.6 * 320 >= 20, 'he is under twenty points across the shoulders');
    assert((b.max.x - b.min.x) * MASTER_SCALE < TUNING.tray.wallThickness, 'he is wider than the wall he stands on');
    g.dispose();
  });
});

suite(`${WHAT.name} · the station`, () => {
  const theme = ARENA_THEMES[id];

  test('the fence goes round all four walls, stays on them, and carries lamps and flowers all the way round', () => {
    const seen = { left: 0, right: 0, far: 0, near: 0 };
    const parts = fenceParts();
    for (const part of parts) {
      part.g.computeBoundingBox();
      const b = part.g.boundingBox!;
      const [px, , pz] = part.p ?? [0, 0, 0];
      // A piece is either placed by `p` or already moved into place.
      const x = part.p ? px : (b.min.x + b.max.x) / 2;
      const z = part.p ? pz : (b.min.z + b.max.z) / 2;
      if (x < -inX) seen.left++;
      else if (x > inX) seen.right++;
      else if (z < -inZ) seen.far++;
      else if (z > inZ) seen.near++;
      const reachX = Math.abs(x) - inX;
      const reachZ = Math.abs(z) - inZ;
      // Under a centimetre proud of the wall the dice bounce off.
      assert(reachX > -0.01 || reachZ > -0.01, `a piece of the fence at (${x.toFixed(2)}, ${z.toFixed(2)}) is inside the tray`);
      assert(Math.abs(x) < outX + 0.12 && Math.abs(z) < outZ + 0.12, `a piece of the fence at (${x.toFixed(2)}, ${z.toFixed(2)}) is out over the line`);
      part.g.dispose();
    }
    assertEqual(seen.left, seen.right, 'the two long walls are not built alike');
    assertEqual(seen.far, seen.near, 'the two end walls are not built alike');
    assert(seen.left > 150 && seen.far > 70, `the fence is too little to be a fence (${seen.left}, ${seen.far})`);
    assert(BAYS_LONG === 10 && BAYS_SHORT === 5, 'the bays');
    // The lamps: on the coping of every wall, the same on opposite walls, two lit globes to each, and none over the tray.
    const lamps = lampSpots();
    const sides = { left: 0, right: 0, far: 0, near: 0 };
    for (const { p: [x, y, z] } of lamps) {
      assert(Math.abs(y - WALL_TOP) < 1e-6, 'a lamp post does not stand on the coping');
      if (x < -inX) sides.left++;
      else if (x > inX) sides.right++;
      else if (z < 0) sides.far++;
      else sides.near++;
    }
    assert(sides.left === 3 && sides.right === 3 && sides.far === 2 && sides.near === 2, `the lamps are ${JSON.stringify(sides)}`);
    const globes = globeSpots();
    assertEqual(globes.length, lamps.length * 2, 'two globes to a lamp');
    for (const [x, y, z] of globes) {
      assert(Math.abs(x) - GLOBE_R > inX - 0.001 || Math.abs(z) - GLOBE_R > inZ - 0.001, `a globe at (${x.toFixed(2)}, ${z.toFixed(2)}) hangs over the tray`);
      assert(y > WALL_TOP + LAMP_HEIGHT - 0.1, 'a globe is not up on its post');
      for (const { label, camera } of cameras) {
        const r = reach(camera, x, y + GLOBE_R, z);
        assert(r.x <= 1 && r.y <= 0.86, `${label}: a lamp leaves the frame or climbs into the title band`);
      }
    }
    // The station master does not stand in a lamp post.
    for (const { p: [x, , z] } of lamps) assert(Math.hypot(x - MASTER.x, z - MASTER.z) > 0.5, 'the station master stands in a lamp post');
    note(`the platform's edge is ${parts.length} pieces in one draw call, and ${globes.length} lit globes in one more`);
    // Lit: the globes are drawn unlit, so they shine in any light.
    assert(/<meshBasicMaterial color=\{GLOBE\}/.test(code('src/arena/trainstationBoard.tsx')), 'the globes are not lit');
    // The flowers are pale, never a face color.
    for (const bloom of BLOOMS) {
      for (const [name, face] of Object.entries(FACES)) assert(apart(hex(bloom), hex(face)) > 30, `a flower painted ${bloom} could be taken for the ${name} face`);
    }
    for (const hue of TRUNK_HUES) {
      for (const [name, face] of Object.entries(FACES)) assert(apart(hex(hue), hex(face)) > 30, `a trunk covered in ${hue} could be taken for the ${name} face`);
    }
  });

  test('the line outside is one flat bed of ballast round the tray with sleepers and two rails, a road across it, clear of the wall and the pads', () => {
    const g = trackGeometry();
    const pos = g.getAttribute('position');
    const hue = g.getAttribute('color');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    let rails = 0;
    let timber = 0;
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      // (At each corner a finger of the ballast's inner shoulder passes under the wall's corner post, which hides it: the corners are wide so that the train clears the retreat's posts.)
      assert(Math.abs(a.x) > outX - 0.09 || Math.abs(a.z) > outZ - 0.09, 'the line runs under the wall');
      assert(a.z < 6.4 - 0.39, 'the line runs under the pads');
      assert(a.y < 0 && a.y > GROUND, 'the line is not lying on the grass');
      // Every triangle faces the camera.
      assert(b.clone().sub(a).cross(c.clone().sub(a)).y >= 0, 'a triangle of the line faces down');
      const r = hue.getX(i);
      const gr = hue.getY(i);
      const bl = hue.getZ(i);
      // Steel: grey, a touch blue. Timber: brown.
      if (bl > r && bl > 0.2 && Math.abs(r - gr) < 0.05) rails++;
      if (r > bl * 1.5 && r < 0.3) timber++;
    }
    // Two rails, each a dark length and a polished line on it, all the way round: one length to a straight and fourteen to a corner (the review cut the
    // straights from eighty-odd lengths each to one, since a rail is one color from end to end).
    assert(rails >= 4 * 2 * (4 + 4 * 14), `no rails (${rails})`);
    assert(timber > 300, `no sleepers (${timber})`);
    assert(pos.count / 3 > 4000, 'the line is too coarse to be round at the corners');
    g.dispose();
    // What is drawn and what is driven are one sum: the rails are under the wheels, the ballast wider than the train.
    assert(ENGINE.width / 2 < TRACK.halfWidth - 0.05 && TRACK.gauge < CARRIAGE.width / 2, 'the train does not sit on its rails');
    assert(Math.round(TRACK_LENGTH / TRACK.sleeper) > 150, 'too few sleepers to be a railway');
    // The same sum as the life's: the line passes through its own corners.
    const P = new THREE.Vector3();
    trackAt(0, P);
    assert(Math.abs(P.x - TRACK.half) < 1e-9 && Math.abs(P.z - (TRACK.zNear - TRACK.r)) < 1e-9, 'the line does not start where it says');
    let lastX = P.x;
    let lastZ = P.z;
    for (let u = 0.0005; u <= 1.00001; u += 0.0005) {
      trackAt(u, P);
      assert(Math.abs(Math.hypot(P.x - lastX, P.z - lastZ) - TRACK_LENGTH * 0.0005) < 0.001, `the line breaks at ${u.toFixed(4)}`);
      lastX = P.x;
      lastZ = P.z;
    }
    // The road is in sight on an iPhone 15, and crosses the left-hand line.
    assert(reach(cameras[0].camera, -(TRACK.half + TRACK.halfWidth + 0.3), GROUND, CROSSING.z).x < 0.95, 'the road is off the picture');
    assert(CROSSING.z > TRACK.zFar + TRACK.r + 1 && CROSSING.z < -1, 'the crossing is not on the far half of the left-hand straight');
  });

  test('the signal box and the water tower stand on their corners, below the title band, and what is on the posts lies flat', () => {
    for (const [name, build, minTop] of [['signal box', signalBoxParts, 2.3], ['water tower', waterTowerParts, 2.3]] as const) {
      const g = fuse(build());
      g.computeBoundingBox();
      const b = g.boundingBox!;
      assert(b.min.y >= -0.001 && b.max.y > minTop && b.max.y < 3.1, `the ${name} is ${b.max.y.toFixed(2)} tall`);
      // On the corner: nothing of it is over the tray. (Each is built for its own corner: the signal box's is the left.)
      const inward = name === 'signal box' ? b.max.x : -b.min.x;
      // A corner piece is at most 0.9 across (the playbook's rule): its eaves, high over the corner, are the only part past the wall's inner face.
      assert(inward <= 0.45, `the ${name} reaches ${inward.toFixed(2)} in over the tray`);
      assert(b.max.z <= 0.45, `the ${name} reaches ${b.max.z.toFixed(2)} toward the player over the tray`);
      for (const { label, camera } of cameras) {
        const sx = name === 'signal box' ? -1 : 1;
        const r = reach(camera, sx * (-corner.x + (name === 'signal box' ? -b.min.x : b.max.x)), b.max.y, corner.z);
        assert(r.x <= 1 && r.y <= 0.86, `${label}: the ${name} leaves the frame or climbs into the title band (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
      }
      g.dispose();
    }
    for (const [name, build] of [['watch', watchParts], ['cap', capParts]] as const) {
      const g = fuse(build());
      g.computeBoundingBox();
      const b = g.boundingBox!;
      assert(b.max.y < 0.2, `the ${name} stands ${b.max.y.toFixed(2)} high: the posts are the nearest things to the camera`);
      assert(b.max.x - b.min.x < 0.62, `the ${name} is ${(b.max.x - b.min.x).toFixed(2)} across`);
      g.dispose();
    }
    // The watch: twelve ticks and two hands, and nothing else on its face.
    const ticks = watchParts().filter((p) => p.c === '#3a342e');
    assertEqual(ticks.length, 12, 'the watch does not have twelve plain ticks');
    for (const part of [...watchParts(), ...capParts()]) part.g.dispose();
    for (const t of ticks) t.g.dispose();
  });

  test('the floor is a platform: slate blue brick in a herringbone, even, a gold band of studs inside the edge, an engine in brass in the middle', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    /** The mean of a square patch `size` across with its near left corner at (x, y). */
    const patch = (x: number, y: number, size: number) => {
      const c = [0, 0, 0];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / (size * size);
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // Brick, in places a long way apart, each patch several bricks across: one even slate blue.
    const brick = [patch(22, 22, 20), patch(70, 22, 20), patch(22, 48, 20), patch(70, 48, 20), patch(46, 36, 20)];
    for (const c of brick) {
      assert(c[2] > c[0] + 25 && c[2] > c[1] + 12, `the platform is not blue: ${c.map(Math.round)}`);
      assert(c[2] - c[0] < 90, `the platform is a loud blue, not slate: ${c.map(Math.round)}`);
      assert(sum(c) < 400, `the platform is pale: ${c.map(Math.round)}`);
      assert(Math.abs(sum(c) - sum(brick[0])) < 18, `the platform is blotchy: ${c.map(Math.round)} against ${brick[0].map(Math.round)}`);
      const d = apart(c, IVORY);
      assert(d >= 45, `the platform is only ${d.toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 40, `the platform is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    note(`the brick is ${apart(brick[0], IVORY).toFixed(0)} from an ivory dice in Lab; nearest face ${Math.min(...Object.values(FACES).map((f) => apart(brick[0], hex(f)))).toFixed(0)}`);
    // Not stripy: no row and no column of the open floor is lighter or darker than the rest by more than a hair.
    const rows: number[] = [];
    const cols: number[] = [];
    // (A band two bricks deep at a time: a herringbone's joints do line up, and one texel of joint is not a stripe.)
    for (let k = 0; k < 5; k++) {
      let row = 0;
      for (let x = 20; x < 92; x++) row += sum(patch(x, 20 + k * 8, 8)) / 72;
      rows.push(row);
      let col = 0;
      for (let y = 20; y < 68; y++) col += sum(patch(20 + k * 8, y, 8)) / 48;
      cols.push(col);
    }
    for (const line of [rows, cols]) {
      const mean = line.reduce((p, q) => p + q, 0) / line.length;
      for (const v of line) assert(Math.abs(v - mean) < 9, `the platform is striped: a band of it is ${(v - mean).toFixed(0)} off the rest`);
    }
    // Low contrast from brick to brick: single texels of the open floor stay inside a narrow band.
    let lo = 765;
    let hi = 0;
    for (let y = 20; y < 70; y += 1) {
      for (let x = 20; x < 92; x += 1) {
        const v = sum(patch(x, y, 1));
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    assert(hi - lo < 190, `the bricks and their joints are ${hi - lo} apart: too much for a floor to roll dice on`);
    // The band of studs: dull gold, five units in from the wall, right round. Not the Yellow or the Orange face.
    for (const c of [patch(14, 60, 2), patch(96, 60, 2), patch(50, 14, 2)]) {
      assert(c[0] > c[2] + 50 && c[0] > c[1] + 10 && c[1] > c[2] + 25, `the band at the edge is not gold: ${c.map(Math.round)}`);
      assert(apart(c, hex(FACES.Yellow)) > 35 && apart(c, hex(FACES.Orange)) > 35, 'the band could be taken for a face');
    }
    // The kerb against the wall: pale stone.
    const kerb = patch(11, 60, 2);
    assert(sum(kerb) > sum(patch(14, 60, 2)) && Math.max(...kerb) - Math.min(...kerb) < 70, `no pale kerb against the wall: ${kerb.map(Math.round)}`);
    // The round in the middle (the middle of the tray is 56, 102): darker than the brick, a brass ring round it, brass on it.
    const slate = patch(55, 120, 2);
    assert(sum(slate) < sum(brick[0]) - 60, `the round in the middle is not darker than the brick: ${slate.map(Math.round)}`);
    let ring = 0;
    let engine = 0;
    for (let y = 76; y < 128; y++) {
      for (let x = 30; x < 82; x++) {
        const c = patch(x, y, 1);
        const gold = c[0] > c[2] + 60 && c[0] > 150;
        const r = Math.hypot(x + 0.5 - 56, y + 0.5 - 102);
        if (gold && Math.abs(r - 24) < 1.5) ring++;
        if (gold && r < 19) engine++;
      }
    }
    assert(ring > 100, `no brass ring round the middle (${ring})`);
    assert(engine > 150 && engine < 900, `no engine in brass in the middle, or a blob of it (${engine})`);
    // The boiler is brass and the cab's window is cut out of it: the engine is a picture, not a shape.
    const boiler = patch(56, 102, 2);
    assert(boiler[0] > boiler[2] + 60, `the middle of the round is not the engine's boiler: ${boiler.map(Math.round)}`);
  });

  test('the ground outside is mown grass, deep and even, not the Green face, and repeats without a seam', () => {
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
    assert(mean[1] > mean[0] + 30 && mean[1] > mean[2] + 40, `the ground is not grass: ${mean.map(Math.round)}`);
    assert(apart(mean, hex(FACES.Green)) > 30, 'the grass is the Green face');
    assert(hi - lo < 130, 'the grass has light patches in it');
    // The left edge meets the right, and the top the bottom: a column and its neighbor across the seam are as alike as two neighbors anywhere.
    let seam = 0;
    let inside = 0;
    for (let y = 0; y < 128; y++) {
      for (let k = 0; k < 3; k++) {
        seam += Math.abs(px[(y * 128 + 127) * 3 + k] - px[(y * 128) * 3 + k]) + Math.abs(px[(127 * 128 + y) * 3 + k] - px[y * 3 + k]);
        inside += Math.abs(px[(y * 128 + 64) * 3 + k] - px[(y * 128 + 63) * 3 + k]) + Math.abs(px[(64 * 128 + y) * 3 + k] - px[(63 * 128 + y) * 3 + k]);
      }
    }
    assert(seam < inside * 1.6 + 200, `the grass shows a seam where it repeats (${seam} against ${inside})`);
  });

  test('the luggage stack is trunks heaped under a hat box, and the track bed has sleepers and rails in it and a lamp beside it', () => {
    const stack = buildMound(theme.look.mound);
    const crown = stack.group.children.filter((o) => o.userData.hazard?.crown);
    assertEqual(crown.length, 1, 'the case, hat box and umbrella on top are not one piece');
    const heap = stack.group.children.find((o) => o instanceof THREE.InstancedMesh) as THREE.InstancedMesh | undefined;
    assert(heap !== undefined && heap.count >= 9, `the stack is ${heap?.count ?? 0} trunks`);
    assertEqual(stack.group.children.length, 3, 'the stack is more than a tarpaulin, the trunks and what is on top');
    // No two trunks next to each other in the ring are the same color.
    const tint = new THREE.Color();
    const seen: string[] = [];
    for (let i = 0; i < heap!.count; i++) {
      heap!.getColorAt(i, tint);
      seen.push(tint.getHexString());
    }
    for (let i = 1; i < 7; i++) assert(seen[i] !== seen[i - 1], 'two trunks side by side are covered alike');
    assert(new Set(seen).size >= 5, 'the trunks are all one or two colors');
    // Leather, and no face color.
    const leather = hex(theme.look.mound.color);
    assert(leather[0] > leather[1] + 30 && leather[1] > leather[2] + 20, `the stack is not leather: ${theme.look.mound.color}`);
    assert(apart(leather, hex(FACES.Orange)) > 30, 'the stack could be taken for the Orange face');
    // The hat box's ribbon is one band and a bow: never a cross, which reads as a first aid box.
    const shapes = readFileSync('src/arena/hazardShapes.ts', 'utf8');
    const stackCode = shapes.slice(shapes.indexOf('  trunkStack: (kit, look) => {'), shapes.indexOf('  trunkStack: (kit, look) => {') + 7000);
    assertEqual((stackCode.match(/c: RIBBON \}/g) ?? []).length, 3, 'the ribbon is not one band and two loops of a bow');
    stack.dispose();

    const bed = buildPit(theme.look.pit);
    assertEqual(bed.live.length, 1, 'the track bed has nothing drawn in it');
    assertEqual(PIT_MODES.trackBed, 24, 'the track bed is not on the shader mode reserved for it');
    assertEqual(Object.values(PIT_MODES).filter((n) => n === PIT_MODES.trackBed).length, 1, 'two pits share a shader mode');
    assert(/trackBed: \{ mode: 'trackBed'/.test(code('src/arena/hazardShapes.ts')), 'the track bed is not drawn as a track bed');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(new RegExp(`#elif MODE == ${PIT_MODES.trackBed}\\b`, 'g')) ?? []).length, 2, 'the track bed needs its sides AND its bottom');
    const drawn = shader.slice(shader.lastIndexOf(`#elif MODE == ${PIT_MODES.trackBed}`)).slice(0, 2600);
    assert(/timber/.test(drawn) && /rail/.test(drawn) && /cells\(/.test(drawn), 'the bottom of the track bed has no ballast, sleepers or rails');
    // It is not water and never moves: nothing in it reads the clock.
    assert(!/\bt\b \*/.test(drawn.slice(0, drawn.indexOf('#else'))), 'the track bed moves');
    // Ballast: a warm grey, nowhere near the retreat pool's blue. Rails: steel.
    const ballast = hex(theme.look.pit.surface);
    assert(ballast[0] >= ballast[2] + 15 && Math.max(...ballast) - Math.min(...ballast) < 50, `the bottom of the track bed is not ballast: ${theme.look.pit.surface}`);
    const steel = hex(theme.look.pit.edge);
    assert(Math.max(...steel) - Math.min(...steel) < 20 && steel[0] > 160, `the rails are not steel: ${theme.look.pit.edge}`);
    // What stands round it is outside the hole and low: nothing a dice has to get past.
    let top = 0;
    let pieces = 0;
    bed.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.hazard?.surface) return;
      pieces++;
      top = Math.max(top, new THREE.Box3().setFromObject(o).max.y);
    });
    assert(top > 0.12 && top < 0.3, `the tallest thing by the track bed stands ${top.toFixed(2)} high`);
    assert(pieces >= 12, 'the track bed is a bare frame');
    bed.dispose();
  });

  test('the ticket office has a striped canopy and a clock whose hand goes round, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  ticketOffice: {')).slice(0, 9000);
    assert(/k\.in\('hand'/.test(design), 'the clock has no hand of its own to move');
    assert(/live\.layers\.hand/.test(design) && /rotation\.z = -t \* 0\.\d+/.test(design), 'the hand does not go round');
    // Slowly: once round in half a minute or more.
    const turn = Number(/rotation\.z = -t \* (0\.\d+)/.exec(design)?.[1]);
    assert((Math.PI * 2) / turn >= 30, `the hand goes round in ${((Math.PI * 2) / turn).toFixed(0)}s`);
    assert(/const stripes = 17/.test(design) && /i % 2 \? 'trim' : 'wall'/.test(design), 'the canopy is not striped');
    // Twelve plain ticks and no numbers; the canopy stands clear of where a figure is lifted out.
    assert(/for \(let i = 0; i < 12; i\+\+\)/.test(design), 'the clock does not have twelve ticks');
    const layers = buildJail('ticketOffice');
    assertEqual(layers.length, 2, 'the ticket office is not a building and one moving hand');
    let canopyTop = -9;
    for (const layer of layers) {
      for (const mesh of layer.meshes) {
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          // The canopy is the striped part between the columns' tops and the roof, in front of the wall.
          if (layer.name === 'base' && pos.getZ(i) > -0.7 && pos.getY(i) > 0.8) canopyTop = Math.max(canopyTop, pos.getZ(i));
        }
        mesh.geometry.dispose();
      }
    }
    assert(canopyTop > -0.5 && canopyTop < -0.3, `the canopy reaches ${canopyTop.toFixed(2)}: not out over the platform, or over a figure's head`);
    const png = readFileSync('assets/arenas/trainstation.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/trainstation: require\('\.\.\/\.\.\/assets\/arenas\/trainstation\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere at the station', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // American spelling in what a player reads.
    for (const words of [WHAT.blurb, WHAT.words.sink, WHAT.words.pit, WHAT.words.mound, WHAT.name]) {
      assert(!/colour|centre|grey\b|\bround the\b/i.test(words), `"${words}" is not in American spelling`);
    }
    assert(WHAT.words.sink.endsWith('!') && /^[A-Z][a-z]+! A dice /.test(WHAT.words.sink), 'the sink message is not in the house style');
  });
});
