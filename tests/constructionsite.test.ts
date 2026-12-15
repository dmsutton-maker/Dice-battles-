import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  BAYS, bedParts, boomParts, BRICKS, brickPalletParts, bucketParts, cableDrumParts, cementBagParts, coneTrayParts, CORAL, craneBaseParts, craneJibParts,
  craneLoadParts, CRANE_HUE, culvertParts, DENIM, DIGGER_HUE, DRUM, drumGeometry, FENCE, hatTrayParts, houseParts, LAMP_AT, loadParts, mixerFrameParts, MOSS, OCHRE,
  PADDLE, paddleArmParts, PIPES, pipeStackParts, RINGS, ROAD_CONES, roadGeometry, rollerParts, RUST, skipParts, stickParts, TEAL, tracksParts, TRUCK_HUES, truckParts,
  wallParts, workerParts, yardParts,
} from '../src/arena/constructionsiteBoard';
import { HEAP_PIECES, HEAP_TINTS, heapGeometry, PADDLE_UP } from '../src/arena/constructionsiteLife';
import {
  beaconAt, BED_LIFT, bedAt, bucketAt, clodAt, CLODS, CRANE, DIGGER, diggerAt, DRUM_TURN, EARTH_MOVES, FLAG_PASS, FLAGGER, flaggerAt, forTruck, GRATE, GROUND, HEAP_FROM, HEAP_TO, heapAt, HEAPS, heapSize, LAP_SECONDS, LIFE_POINTS, LOAD_D, LOAD_SECONDS, LOAD_Z, loadAt, RAMP_SECONDS, ROAD, ROAD_LENGTH, roadAt, SCOOP, SCOOP_SECONDS, scoopKind, SCOOPS, SHUTTLE, SLEW, slewAt, swayAt, TIP_D, TIP_SECONDS, TIP_Z, TRENCH, TRUCK, TRUCK_SPEED, truckAt, WHEN, WORKER,
} from '../src/arena/constructionsitePlace';
import { PIT_MODES } from '../src/arena/pitShader';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { JAIL_SLOTS, RETREAT_POST_XS, RETREAT_POST_Z, RETREAT_SLOTS } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  The Construction Site's own tests (a coin-shop battlefield, 14 Dec
  2026), from the season builders' template: what is specific to this
  one board. The rules every board shares are in arenaShape, hazards,
  arena, water, itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'constructionsite',
  name: 'Construction Site',
  structure: 'blockFormwork',
  jail: 'siteOffice',
  mound: 'sandHeap',
  pit: 'shoredDig',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'dig', mound: 'sand heap', sink: 'Thunk! A dice fell in the dig!' },
  blurb: 'A digger, a dump truck and a tall crane.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/constructionsiteLife.tsx',
  lifeComponent: 'ConstructionsiteLife',
} as const;

const OWN_FILES = [WHAT.lifeFile, 'src/arena/constructionsiteBoard.tsx', 'src/arena/constructionsitePlace.ts'];

type Id = keyof typeof ARENA_THEMES;
const id = WHAT.id as Id;
const theme = ARENA_THEMES[id];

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
/** How near any of the six face colors a color is, in Lab. */
const nearestFace = (h: string) => Math.min(...Object.values(FACES).map((f) => apart(hex(h), hex(f))));

const inX = TUNING.tray.innerWidth / 2;
const inZ = TUNING.tray.innerDepth / 2;
const outX = inX + TUNING.tray.wallThickness;
const outZ = inZ + TUNING.tray.wallThickness;
const WH = TUNING.tray.wallHeight;

/** The size of a list of parts fused into one piece; the piece is freed. */
function measure(parts: Parameters<typeof fuse>[0]) {
  const g = fuse(parts);
  g.computeBoundingBox();
  const box = g.boundingBox!.clone();
  const count = g.getAttribute('position').count;
  g.dispose();
  return { box, count };
}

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
    // A hazard's name follows "a": neither may start with a vowel.
    for (const word of [t.look.words.pit, t.look.words.mound]) assert(!/^[aeiou]/i.test(word), `"${word}" starts with a vowel`);
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX && WHAT.blurb.length < 45, `the blurb is ${WHAT.blurb.length} characters`);
  });

  test('nothing stands on the haul road, by the excavator or by the grate; what stands about is out beyond the road', () => {
    const P: [number, number] = [0, 0];
    for (const p of theme.props) {
      // How near the middle of the road it stands.
      let near = 99;
      for (let d = 0; d < ROAD_LENGTH; d += 0.05) {
        roadAt(d, P);
        near = Math.min(near, Math.hypot(p.x - P[0], p.z - P[1]));
      }
      // (A prop is about a unit across before its scale; the ones in the strips are drawn at three fifths.)
      const half = p.z > -8 ? 0.3 : 0.5;
      assert(near >= TRUCK.wide / 2 + half * (p.scale ?? 1), `a ${p.kind} at (${p.x}, ${p.z}) is ${near.toFixed(2)} from the middle of the road`);
      // Outside the road, never between it and the wall, and never in the near half of a strip, where a phone shows a finger of ground.
      const inBand = p.z <= -8.7 && Math.abs(p.x) <= 3.9;
      const inPocket = Math.abs(p.x) >= ROAD.half + 0.45 && p.z <= -5.9 && p.z >= -7.3;
      assert(inBand || inPocket, `a ${p.kind} at (${p.x}, ${p.z}) is neither beyond the road at the far end nor in a far pocket of a strip`);
      // Clear of the excavator and its two heaps, and of the grate and the worker.
      assert(Math.hypot(p.x - DIGGER.x, p.z - HEAP_TO.z) > HEAP_TO.r + 0.4, `a ${p.kind} is on the excavator's far heap`);
      assert(Math.hypot(p.x - GRATE.x, p.z - GRATE.z) > 1, `a ${p.kind} is on the grate`);
    }
    assertEqual(theme.props.filter((p) => p.x < -2.9).length >= 3 && theme.props.filter((p) => p.x > 2.9).length >= 3, true, 'three a side');
  });
});

suite(`${WHAT.name} · the life`, () => {
  const life = code(WHAT.lifeFile);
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
  const P: [number, number] = [0, 0];
  const Q: [number, number] = [0, 0];
  const D: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  const F: [number, number, number] = [0, 0, 0];
  const STEP = 0.05;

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
    const ticks = [life, code('src/arena/constructionsiteBoard.tsx')].flatMap((src) => src.match(/\(t: number\) => \{[\s\S]*?\n    \},\n/g) ?? []);
    assert(ticks.length >= 6, `only ${ticks.length} ticks found`);
    for (const tick of ticks) {
      assert(!/\bnew\b/.test(tick), 'a tick makes something new every frame');
      assert(!/=\s*\[|=\s*\{/.test(tick), 'a tick builds an array or an object every frame');
    }
    // What a tick asks the place for writes into what it is handed.
    const place = code('src/arena/constructionsitePlace.ts');
    for (const name of ['roadAt', 'diggerAt', 'flaggerAt', 'swayAt', 'truckAt', 'bedAt', 'loadAt', 'heapAt', 'heapSize', 'bucketAt', 'clodAt']) {
      const body = place.slice(place.indexOf(`export function ${name}(`)).split('\n}\n')[0];
      assert(body.length > 40, `no ${name}`);
      assert(!/\bnew\b/.test(body) && !/=\s*\[/.test(body) && !/return \[/.test(body), `${name} makes something new every time it is asked`);
    }
  });

  test('every texture it builds goes through the app-wide cache', () => {
    for (const file of OWN_FILES) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('the haul road is one lane right round the tray: off the tray, clear of the jail and the pads, through the gate at each near corner', () => {
    const half = TRUCK.wide / 2;
    let length = 0;
    let turned = 0;
    let before = roadAt(0, P);
    let px = P[0];
    let pz = P[1];
    const n = Math.round(ROAD_LENGTH / 0.01);
    for (let i = 1; i <= n; i++) {
      const h = roadAt((i / n) * ROAD_LENGTH, P);
      length += Math.hypot(P[0] - px, P[1] - pz);
      let dh = h - before;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      assert(Math.abs(dh) < 0.06, `the road turns ${dh.toFixed(2)} in a hundredth of a unit at (${P[0].toFixed(2)}, ${P[1].toFixed(2)})`);
      turned += dh;
      before = h;
      px = P[0];
      pz = P[1];
      // Off the tray and its walls, by the truck's own half width and more.
      const out = Math.max(Math.abs(P[0]) - outX, Math.abs(P[1]) - outZ);
      assert(out >= half + 0.04, `the truck touches the wall at (${P[0].toFixed(2)}, ${P[1].toFixed(2)})`);
      // Clear of the pen behind the far wall, and of the pads the figures retreat to.
      for (const s of JAIL_SLOTS) assert(Math.hypot(P[0] - s.x, P[1] - s.z) > 1.2, 'the road goes through the pen');
      for (const s of RETREAT_SLOTS) assert(Math.abs(P[1] - s.z) > 0.31 + half + 0.05 || Math.abs(P[0] - s.x) > 0.31 + half + 0.05, 'the road goes over a pad');
      // The posts of the retreat stand at the near corners: the middle of the lane passes inside each, by the truck's half width and the post's own.
      for (const x of RETREAT_POST_XS) {
        assert(Math.hypot(P[0] - x, P[1] - RETREAT_POST_Z) >= half + 0.07, `the truck's middle is ${Math.hypot(P[0] - x, P[1] - RETREAT_POST_Z).toFixed(3)} from a post`);
      }
    }
    // It closes, it is as long as it says, and it goes once round, one way.
    roadAt(0, P);
    roadAt(ROAD_LENGTH, Q);
    assert(Math.hypot(P[0] - Q[0], P[1] - Q[1]) < 1e-3, 'the road does not close');
    assert(Math.abs(length - ROAD_LENGTH) < 0.02, `the road is ${length.toFixed(2)} long, not ${ROAD_LENGTH.toFixed(2)}`);
    assert(Math.abs(Math.abs(turned) - Math.PI * 2) < 0.05, `the road turns ${turned.toFixed(2)} in all`);
    // Down each side the lane is out where a phone shows it: clear of what the wall's own top hides.
    assert(ROAD.half - half >= outX + 0.25, 'the lane runs under the wall');
    // The stops are where they say: beside the excavator, and with the tail over the grate.
    roadAt(LOAD_D, P);
    assert(Math.abs(P[0] + ROAD.half) < 1e-3 && Math.abs(P[1] - LOAD_Z) < 0.01, `the loading place is at (${P[0].toFixed(2)}, ${P[1].toFixed(2)})`);
    const hLoad = roadAt(LOAD_D, P);
    assert(Math.abs(hLoad) < 0.01, 'the truck is not headed toward the player where it is loaded');
    const hTip = roadAt(TIP_D, P);
    assert(Math.abs(P[0] - ROAD.half) < 1e-3 && Math.abs(P[1] - TIP_Z) < 0.01, `the tipping place is at (${P[0].toFixed(2)}, ${P[1].toFixed(2)})`);
    assert(Math.abs(Math.abs(hTip) - Math.PI) < 0.01, 'the truck is not headed away from the player where it tips');
    // Its tail, which is toward the player there, is over the grate.
    assert(Math.abs(TIP_Z + TRUCK.long / 2 - GRATE.z) < GRATE.wide / 2 && Math.abs(GRATE.x - ROAD.half) < 1e-6, 'the tail is not over the grate');
  });

  test('the truck goes round once a lap at one steady speed, and stands still only to be loaded and to tip', () => {
    assert(Math.abs(truckAt(LAP_SECONDS - 1e-9) - truckAt(0) - ROAD_LENGTH) < 1e-6, 'a lap of the clock is not a lap of the road');
    assert(TRUCK_SPEED > 0.4 && TRUCK_SPEED < 0.8, `the truck goes ${TRUCK_SPEED.toFixed(2)} a second`);
    let cruising = 0;
    let stood = 0;
    // (How far along it is starts again from the excavator at the end of a lap: the truck is in the same place.)
    for (let t = 0; t < LAP_SECONDS - STEP * 1.5; t += STEP) {
      const v = (truckAt(t + STEP) - truckAt(t)) / STEP;
      // It never goes backward, never faster than its one speed, and never jumps.
      assert(v > -1e-6 && v <= TRUCK_SPEED * 1.001, `the truck does ${v.toFixed(2)} at ${t.toFixed(1)}s`);
      if (Math.abs(v - TRUCK_SPEED) < 1e-6) cruising += STEP;
      if (v < 1e-6) stood += STEP;
    }
    // All the time it is not standing or pulling away or pulling up, it is at its one speed.
    assert(Math.abs(cruising - (LAP_SECONDS - LOAD_SECONDS - TIP_SECONDS - 4 * RAMP_SECONDS)) < 0.5, `it is at its one speed for ${cruising.toFixed(1)}s`);
    assert(Math.abs(stood - (LOAD_SECONDS + TIP_SECONDS)) < 0.5, `it stands for ${stood.toFixed(1)}s`);
    assert(Math.abs(truckAt(WHEN.tip + 1) - TIP_D - ROAD_LENGTH) < 1e-6 && Math.abs(truckAt(WHEN.load + 1) - LOAD_D - ROAD_LENGTH) < 1e-6, 'it stops somewhere else');
    // The bed goes up only while it stands over the grate, right up, and is down again before it leaves.
    let highest = 0;
    for (let t = 0; t < LAP_SECONDS; t += STEP) {
      const lift = bedAt(t);
      highest = Math.max(highest, lift);
      if (t < WHEN.tip || t > WHEN.tipEnd) assert(lift === 0, `the bed is up at ${t.toFixed(1)}s, on the road`);
      assert(Math.abs(bedAt(t + STEP) - lift) < 0.06, 'the bed jerks');
      assert(Math.abs(loadAt(t + STEP) - loadAt(t)) < 0.07, 'the load jumps');
    }
    assert(highest > 0.98 && BED_LIFT > 0.6 && BED_LIFT < 1.1, 'the bed does not go right up');
    // Loaded all the way from the excavator to the grate, empty all the way back, and filled a bucket at a time.
    for (let t = 0.5; t < WHEN.tip; t += 1) assert(loadAt(t) === 1, `the truck is not full at ${t}s`);
    for (let t = WHEN.tipEnd; t < WHEN.load; t += 1) assert(loadAt(t) === 0, `the truck is not empty at ${t.toFixed(1)}s`);
    assert(Math.abs(loadAt(WHEN.load + SCOOP_SECONDS) - 0.5) < 0.01 && loadAt(LAP_SECONDS - 0.01) > 0.99, 'it is not loaded a bucket at a time');
  });

  test('the excavator fills twelve buckets a lap: five from the near heap to the far one, the same five back, and two out of the trench into the truck', () => {
    assertEqual(SCOOPS, 12, 'buckets to a lap');
    assertEqual(SHUTTLE, 5, 'buckets moved over and back');
    assert(Math.abs(LAP_SECONDS - WHEN.load - 2 * SCOOP_SECONDS) < 1e-6, 'the truck does not stand for just two buckets');
    const reachOf = (d: readonly number[]) => (DIGGER.hingeZ + Math.cos(d[1]) * DIGGER.boom + Math.cos(d[2] - d[1]) * DIGGER.stick) * DIGGER.scale;
    const B3: [number, number, number] = [0, 0, 0];
    /** What each kind of bucket is dug out of and tipped on: how far the house is turned, and how far out the place is. */
    const digs = [{ turn: 0, out: HEAP_FROM.z - DIGGER.z, r: HEAP_FROM.r }, { turn: Math.PI, out: DIGGER.z - HEAP_TO.z, r: HEAP_TO.r }, { turn: 0, out: TRENCH.z - DIGGER.z, r: TRENCH.long }];
    const tips = [{ turn: Math.PI, out: DIGGER.z - HEAP_TO.z, r: HEAP_TO.r }, { turn: 0, out: HEAP_FROM.z - DIGGER.z, r: HEAP_FROM.r }, { turn: Math.PI / 2, out: Math.abs(DIGGER.x) - ROAD.half, r: TRUCK.wide / 2 }];
    for (let k = 0; k < SCOOPS; k++) {
      const t0 = k * SCOOP_SECONDS;
      const truck = forTruck(t0 + 0.1);
      assertEqual(truck, k >= SCOOPS - 2, `whether bucket ${k} is the truck's`);
      const kind = scoopKind(k);
      assertEqual(kind, k < 5 ? 0 : k < 10 ? 1 : 2, `what bucket ${k} is`);
      assertEqual(kind === 2, truck, `whether bucket ${k} is dug out of the trench`);
      // Empty reaching in, full when it has been drawn through what it digs, still full when it has swung, empty when it has tipped.
      assert(diggerAt(t0 + 0.2, D)[4] === 0 && diggerAt(t0 + SCOOP.dug, D)[4] > 0.99, `bucket ${k} is not filled as it digs`);
      // Dug where the earth is: turned to it, and reaching it.
      diggerAt(t0 + SCOOP.dug * 0.5, D);
      assert(Math.abs(D[0] - digs[kind].turn) < 1e-6, `bucket ${k} is dug with the house turned ${D[0].toFixed(2)}`);
      assert(Math.abs(reachOf(D) - digs[kind].out) < digs[kind].r, `bucket ${k} digs ${reachOf(D).toFixed(2)} out, and what it digs is ${digs[kind].out.toFixed(2)} away`);
      bucketAt(D, B3);
      assert(B3[1] < 0.3, `bucket ${k} digs ${B3[1].toFixed(2)} up in the air`);
      diggerAt(t0 + SCOOP.swung, D);
      assert(D[4] === 1 && Math.abs(D[0] - tips[kind].turn) < 1e-6, `bucket ${k} is swung ${D[0].toFixed(2)}`);
      // Over what it tips on: the truck's bed, or the other heap.
      const reachOut = reachOf(D);
      assert(Math.abs(reachOut - tips[kind].out) < tips[kind].r, `bucket ${k} is held ${reachOut.toFixed(2)} out, and what it tips on is ${tips[kind].out.toFixed(2)} away`);
      // High enough to clear the truck's sides, and any heap.
      const high = (DIGGER.hingeY + Math.sin(D[1]) * DIGGER.boom - Math.sin(D[2] - D[1]) * DIGGER.stick) * DIGGER.scale;
      assert(high > TRUCK.floor + TRUCK.side + 0.12 && high > Math.max(HEAP_FROM.high, HEAP_TO.high) + 0.2, `the bucket is carried ${high.toFixed(2)} high`);
      assert(Math.abs(bucketAt(D, B3)[1] - high) < 1e-9, 'bucketAt and the arm disagree about how high the bucket is');
      assert(diggerAt(t0 + SCOOP.tipped, D)[4] === 0 && D[3] < 0, `bucket ${k} is not tipped out`);
      // And by the end of it the house has turned to what the NEXT bucket is dug out of.
      assert(Math.abs(diggerAt(t0 + SCOOP_SECONDS - 0.001, D)[0] - digs[scoopKind(k + 1)].turn) < 1e-3, `the excavator has not swung round after bucket ${k}`);
    }
    // bucketAt is where the arm really is: out in front of the excavator when the house faces the player, toward the road a quarter turn round.
    diggerAt(SCOOP.dug * 0.5, D);
    bucketAt(D, B3);
    assert(Math.abs(B3[2] - DIGGER.z - reachOf(D)) < 1e-9 && Math.abs(B3[0] - DIGGER.x - DIGGER.armX * DIGGER.scale) < 1e-9, 'bucketAt is not in front of the excavator');
    diggerAt(10 * SCOOP_SECONDS + SCOOP.swung, D);
    bucketAt(D, B3);
    assert(Math.abs(B3[0] - (-ROAD.half)) < TRUCK.wide / 2 && Math.abs(B3[2] - LOAD_Z) < TRUCK.bed / 2 + 0.2, `the bucket is tipped at (${B3[0].toFixed(2)}, ${B3[2].toFixed(2)}), and the truck is at (${-ROAD.half}, ${LOAD_Z})`);
    assert(/position=\{\[DIGGER\.armX, DIGGER\.hingeY, DIGGER\.hingeZ\]\}/.test(code(WHAT.lifeFile)), 'the boom is not hinged where bucketAt says');
    diggerAt(SCOOP.dug * 0.5, D);
    const digReach = reachOf(D);
    // Nothing about it jumps.
    let was = [...diggerAt(0, D)];
    for (let t = STEP; t < LAP_SECONDS + STEP; t += STEP) {
      diggerAt(t, D);
      for (let i = 0; i < 4; i++) assert(Math.abs(D[i] - was[i]) < 0.16, `the excavator jerks at ${t.toFixed(2)}s (${i}: ${was[i].toFixed(2)} to ${D[i].toFixed(2)})`);
      was = [...D];
    }
    // The truck's load arrives as each of its two buckets is tipped, not before.
    assert(loadAt(WHEN.load + SCOOP.swung) === 0 && loadAt(WHEN.load + SCOOP.tipped + 0.2) > 0.45, 'the load does not arrive with the bucket');
    // The review's rule: the excavator is THE digger, and what says so from overhead is its arm. Boom and stick together
    // are a unit long, the arm reaches a unit along the strip into the heap, and the bucket is wider than the boom twice over.
    assert((DIGGER.boom + DIGGER.stick) * DIGGER.scale >= 1.1 && digReach >= 0.95, `the arm is ${((DIGGER.boom + DIGGER.stick) * DIGGER.scale).toFixed(2)} long and digs ${digReach.toFixed(2)} out`);
    const bucket = measure(bucketParts());
    assert(bucket.box.max.x - bucket.box.min.x > 0.22 && bucket.box.max.z > 0.2, 'the bucket is a small one');
    // A long arm swings tucked in: half way round it points at the wall, and at no moment of a lap does the bucket come near it.
    let nearest = -9;
    for (let t = 0; t < LAP_SECONDS; t += 0.02) {
      diggerAt(t, D);
      const out = (DIGGER.hingeZ + Math.cos(D[1]) * DIGGER.boom + Math.cos(D[2] - D[1]) * DIGGER.stick + bucket.box.max.z) * DIGGER.scale;
      nearest = Math.max(nearest, DIGGER.x + 0.07 * DIGGER.scale * Math.cos(D[0]) + Math.sin(D[0]) * out);
    }
    note(`${WHAT.name}: the excavator's bucket comes within ${(-outX - nearest).toFixed(2)} of the wall's outer face`);
    assert(nearest < -outX - 0.12, `the bucket swings to x ${nearest.toFixed(2)}: into the wall`);
    // It stands clear of the road, with the truck beside it and not under it.
    assert(Math.abs(DIGGER.x) - 0.205 * DIGGER.scale >= ROAD.half + TRUCK.wide / 2, 'the excavator stands on the road');
  });


  test('the heaps FUNCTION: each sinks and narrows as a bucket is bitten out of it and grows as one is poured on it, and a lap ends as it began (David, 14 Dec 2026)', () => {
    const H: [number, number] = [0, 0];
    const Z: [number, number] = [0, 0];
    const start = [...heapAt(0, H)];
    assertEqual(start[0], HEAPS.most, 'buckets on the near heap as a lap begins');
    assertEqual(start[1], HEAPS.least, 'buckets on the far heap as a lap begins');
    assert(HEAPS.least >= 1 && HEAPS.most - HEAPS.least === SHUTTLE, 'the heaps hold some other amount than is moved');
    // Walk a whole lap, a fiftieth of a second at a time.
    const DT = 0.02;
    let was = [...start];
    for (let t = DT; t <= LAP_SECONDS + 1e-9; t += DT) {
      heapAt(t, H);
      const k = Math.min(SCOOPS - 1, Math.floor((t - 1e-9) / SCOOP_SECONDS));
      const s = t - k * SCOOP_SECONDS;
      const kind = scoopKind(k);
      for (let i = 0; i < 2; i++) {
        // Never below the least nor above the most, and never with a jump: a bucket is bitten out, and poured, over the best part of a second.
        assert(H[i] >= HEAPS.least - 1e-9 && H[i] <= HEAPS.most + 1e-9, `heap ${i} holds ${H[i].toFixed(2)} buckets at ${t.toFixed(2)}s`);
        assert(Math.abs(H[i] - was[i]) < 0.06, `heap ${i} pops at ${t.toFixed(2)}s (${was[i].toFixed(2)} to ${H[i].toFixed(2)})`);
        const d = H[i] - was[i];
        // Which heap this bucket is dug out of, and which it is poured on (neither, for the truck's).
        const dug = kind === 0 ? 0 : kind === 1 ? 1 : -1;
        const fed = kind === 0 ? 1 : kind === 1 ? 0 : -1;
        if (i === dug) {
          // It only ever goes down, and only while the bucket is biting into it.
          assert(d <= 1e-9, `heap ${i} grows while it is being dug, at ${t.toFixed(2)}s`);
          if (d < -1e-9) assert(s > EARTH_MOVES.bite - DT && s < EARTH_MOVES.bite + EARTH_MOVES.biting + DT && s < SCOOP.dug + DT, `heap ${i} sinks at ${s.toFixed(2)}s into a bucket, when nothing is digging it`);
        } else if (i === fed) {
          // It only ever goes up, and only once the bucket has swung over it and is pouring.
          assert(d >= -1e-9, `heap ${i} sinks while it is being poured on, at ${t.toFixed(2)}s`);
          if (d > 1e-9) assert(s > SCOOP.swung && s < SCOOP.home, `heap ${i} grows at ${s.toFixed(2)}s into a bucket, when nothing is pouring on it`);
        } else assert(Math.abs(d) < 1e-9, `heap ${i} changes at ${t.toFixed(2)}s, and this bucket is the truck's`);
      }
      // What leaves a heap is in the bucket: the heap gives up exactly what the bucket takes, as it takes it.
      if (kind !== 2 && s < SCOOP.swung) {
        const from = kind === 0 ? 0 : 1;
        const before = kind === 0 ? HEAPS.most - k : HEAPS.least + (10 - k);
        assert(Math.abs(before - H[from] - diggerAt(t, D)[4]) < 1e-9, `the bucket holds ${D[4].toFixed(2)} and the heap has given up ${(before - H[from]).toFixed(2)} at ${t.toFixed(2)}s`);
      }
      // And the earth is all somewhere: on a heap, in the bucket or in the air, never more than there is and never less.
      const all = H[0] + H[1];
      assert(all <= HEAPS.most + HEAPS.least + 1e-9 && all >= HEAPS.most + HEAPS.least - 1 - 1e-9, `there are ${all.toFixed(2)} buckets of earth on the heaps at ${t.toFixed(2)}s`);
      was = [...H];
    }
    // At the end of each bucket: down one at each of the five scoops, up one at each of the five dumps, and back where it began.
    for (let k = 0; k <= SCOOPS; k++) {
      heapAt(k * SCOOP_SECONDS - (k === SCOOPS ? 1e-6 : 0), H);
      const over = k <= 5 ? k : k <= 10 ? 10 - k : 0;
      assert(Math.abs(H[0] - (HEAPS.most - over)) < 1e-4 && Math.abs(H[1] - (HEAPS.least + over)) < 1e-4, `after ${k} buckets the heaps hold ${H[0].toFixed(2)} and ${H[1].toFixed(2)}`);
    }
    heapAt(LAP_SECONDS, H);
    assert(H[0] === start[0] && H[1] === start[1], 'a lap does not end as it began');
    heapAt(LAP_SECONDS * 7 + 31.3, H);
    const later = [...H];
    heapAt(31.3, H);
    assert(Math.abs(H[0] - later[0]) < 1e-6 && Math.abs(H[1] - later[1]) < 1e-6, 'the seventh lap is not the first');
    // Bigger with more on it, both ways, and visibly: a heap of the least is about half as wide and less than half as high as one of the most.
    let lastWide = 0;
    let lastHigh = 0;
    for (let n = HEAPS.least; n <= HEAPS.most; n += 0.25) {
      heapSize(n, Z);
      assert(Z[0] > lastWide && Z[1] > lastHigh && Z[0] <= 1 && Z[1] <= 1, `a heap of ${n} buckets is no bigger than one of less`);
      lastWide = Z[0];
      lastHigh = Z[1];
    }
    heapSize(HEAPS.least, Z);
    assert(Z[0] >= 0.4 && Z[0] <= 0.65 && Z[1] >= 0.3 && Z[1] <= 0.5, `the smallest heap is ${Z[0]} across and ${Z[1]} high of the biggest`);
    heapSize(HEAPS.most, Z);
    assert(Z[0] === 1 && Z[1] === 1, 'the biggest heap is not its full size');
    // One bucket is a step that can be seen: a tenth of the heap's width.
    heapSize(3, Z);
    const three = Z[0];
    heapSize(4, Z);
    assert(Z[0] - three > 0.08, `a bucket changes a heap's width by ${(Z[0] - three).toFixed(3)} of it`);
    // At its biggest a heap stays off the road (the truck goes by) and inside the frame; the near one is biggest as the truck leaves.
    for (const heap of [HEAP_FROM, HEAP_TO]) {
      assert(heap.r <= 0.3 && heap.high <= 0.3, 'a heap is bigger than the strip has room for');
      assert(Math.abs(DIGGER.x) - heap.r >= ROAD.half + TRUCK.wide / 2 - 0.035, 'a heap lies under the truck');
    }
    // The trench is between the excavator's tracks and the near heap, clear of both, and the bucket fits in it.
    assert(TRENCH.z - TRENCH.long / 2 - 0.035 > DIGGER.z + 0.27 * DIGGER.scale && TRENCH.z + TRENCH.long / 2 + 0.035 <= HEAP_FROM.z - HEAP_FROM.r * 0.94 + 0.01, 'the trench is under the tracks or under the heap');
    assert(TRENCH.wide > 0.23 * DIGGER.scale, 'the bucket is wider than the trench');
    const yardSrc = code('src/arena/constructionsiteBoard.tsx');
    assert(/lid\(TRENCH\.wide, TRENCH\.long\)/.test(yardSrc), 'no trench is drawn');
    assert(!/parts\.push\(moved\(heapParts\(HEAP_/.test(yardSrc), 'the heaps are still built into the yard, where they cannot change');
    // Drawn: both heaps and the falling dirt are one instanced mesh, scaled by heapSize of heapAt on the scenery clock.
    const life = code(WHAT.lifeFile);
    assert(/function Heaps\(\)[\s\S]*?<instancedMesh ref=\{ref\} args=\{\[undefined, undefined, HEAP_PIECES\]\}/.test(life) && /<Heaps \/>/.test(life), 'the heaps are not one instanced mesh, or are not mounted');
    assert(/heapAt\(t, HEAP_NOW\);/.test(life) && /heapSize\(HEAP_NOW\[i\], HEAP_BIG\);/.test(life), 'the heaps are not drawn the size of what is on them');
    assert(/HS\.set\(\(HEAP_BIG\[0\] \* heap\.r\) \/ HEAP_FROM\.r, \(HEAP_BIG\[1\] \* heap\.high\) \/ HEAP_FROM\.high, \(HEAP_BIG\[0\] \* heap\.r\) \/ HEAP_FROM\.r\);/.test(life), 'a heap is not scaled across and up by its size');
    assertEqual(HEAP_PIECES, 2 + CLODS.count, 'pieces in the heaps\' one draw call');
    const heap = heapGeometry();
    heap.computeBoundingBox();
    const count = heap.getAttribute('position').count;
    assert(count < 1200 && Math.abs(heap.boundingBox!.max.y - HEAP_FROM.high) < 0.03 && heap.boundingBox!.max.x > HEAP_FROM.r * 0.9 && heap.boundingBox!.min.y > -0.04, `a heap is ${count} vertices, ${heap.boundingBox!.max.y.toFixed(2)} high`);
    heap.dispose();
    assertEqual(HEAP_TINTS.length, 2, 'tints');
    for (const tint of HEAP_TINTS) assert(/^#[0-9a-f]{6}$/.test(tint), `${tint} is not a color`);
  });

  test('a little dirt falls from the bucket as it is tipped, onto what it is tipped on, and is nowhere the rest of the time', () => {
    const C: [number, number, number, number] = [0, 0, 0, 0];
    const H: [number, number] = [0, 0];
    assert(CLODS.count >= 3 && CLODS.count <= 8 && CLODS.size < 0.06, 'the dirt is a landslide');
    for (let k = 0; k < SCOOPS; k++) {
      const kind = scoopKind(k);
      let fell = 0;
      for (let j = 0; j < CLODS.count; j++) {
        let lastY = 99;
        let seen = 0;
        for (let s = 0; s < SCOOP_SECONDS; s += 0.01) {
          const t = k * SCOOP_SECONDS + s;
          clodAt(t, j, C);
          assert(C[3] >= 0 && C[3] <= 1, 'a clod is out of range');
          if (C[3] <= 0) continue;
          seen++;
          // Only while the bucket is pouring, and a moment after.
          assert(s > EARTH_MOVES.pour - 0.01 && s < SCOOP.back + 0.4, `a clod is in the air ${s.toFixed(2)}s into bucket ${k}`);
          // Falling, never rising; from under the bucket; never under the ground.
          assert(C[1] <= lastY + 1e-9 && C[1] > 0, `a clod rises, or is under the ground, at ${s.toFixed(2)}s`);
          lastY = C[1];
          // Over what is being tipped on: within the heap as it is at its biggest, or inside the truck's bed.
          if (kind === 2) assert(Math.abs(C[0] + ROAD.half) < TRUCK.wide / 2 && Math.abs(C[2] - LOAD_Z) < TRUCK.long / 2, `a clod misses the truck at (${C[0].toFixed(2)}, ${C[2].toFixed(2)})`);
          else {
            const heap = kind === 0 ? HEAP_TO : HEAP_FROM;
            assert(Math.hypot(C[0] - DIGGER.x, C[2] - heap.z) < heap.r, `a clod misses the heap by ${Math.hypot(C[0] - DIGGER.x, C[2] - heap.z).toFixed(2)}`);
          }
        }
        if (seen > 0) fell++;
        // It lands on the top of what is there: no lower than the truck's floor, or than most of the way up the heap just then.
        if (kind !== 2) {
          heapAt(k * SCOOP_SECONDS + SCOOP.tipped, H);
          assert(lastY < 0.3 && lastY >= 0.02, `a clod stops ${lastY.toFixed(2)} up`);
        } else assert(lastY >= TRUCK.floor && lastY < TRUCK.floor + TRUCK.side + 0.1, `a clod stops ${lastY.toFixed(2)} up, and the bed is at ${TRUCK.floor}`);
      }
      assertEqual(fell, CLODS.count, `clods that fall from bucket ${k}`);
    }
    assert(/clodAt\(t, j, CLOD\);/.test(code(WHAT.lifeFile)), 'the life does not draw the falling dirt');
  });

  test('the worker holds the paddle up as the truck comes, turns it to green and waves it on; the lamps breathe', () => {
    // The truck really is passing the worker then.
    roadAt(truckAt(FLAG_PASS), P);
    assert(Math.abs(P[1] - FLAGGER.z) < 0.05 && P[0] > 0, `the truck is at (${P[0].toFixed(2)}, ${P[1].toFixed(2)}) when it is said to pass the worker`);
    assert(flaggerAt(FLAG_PASS - 6, F)[0] > 0.99 && F[2] === 0, 'the paddle is not up and red-brown as the truck comes');
    assert(flaggerAt(FLAG_PASS, F)[0] > 0.99 && F[2] === 1, 'the paddle is not green as the truck passes');
    assert(flaggerAt(FLAG_PASS + 12, F)[0] === 0 && flaggerAt(FLAG_PASS - 20, F)[0] === 0, 'the paddle is up when no truck is near');
    let swung = 0;
    for (let t = FLAG_PASS - 12; t < FLAG_PASS + 8; t += STEP) {
      const a = [...flaggerAt(t, F)];
      flaggerAt(t + STEP, F);
      assert(Math.abs(F[0] - a[0]) < 0.12 && Math.abs(F[1] - a[1]) < 0.08 && Math.abs(F[2] - a[2]) < 0.2, 'the paddle jerks');
      swung = Math.max(swung, Math.abs(F[1]));
    }
    assert(swung > 0.3 && swung < 0.7, `the paddle is waved ${swung.toFixed(2)}`);
    // Held up and a little forward, so that the camera overhead sees its face; two plain faces, neither a face color.
    assert(PADDLE_UP > 1.8 && PADDLE_UP < 2.6, 'the paddle is not held where the camera sees its face');
    assert(nearestFace(PADDLE.wait) > 20 && nearestFace(PADDLE.go) > 30 && apart(hex(PADDLE.wait), hex(PADDLE.go)) > 40, 'the paddle is a face color, or one color both sides');
    // Beside the road, not on it, and big enough to see.
    assert(FLAGGER.x - (WORKER.width / 2) * FLAGGER.scale >= ROAD.half + TRUCK.wide / 2, 'the worker stands in the road');
    assert(WORKER.width * FLAGGER.scale >= 0.3, 'the worker is too small to see');
    // A lamp breathes: never out, never a flash, about once every three seconds.
    let lo = 1;
    let hi = 0;
    for (let t = 0; t < 6; t += 0.05) {
      const b = beaconAt(t);
      lo = Math.min(lo, b);
      hi = Math.max(hi, b);
      assert(Math.abs(beaconAt(t + 0.05) - b) < 0.05, 'a lamp flashes');
    }
    assert(lo > 0.2 && hi <= 1 && hi - lo > 0.5, `a lamp goes from ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
    assert(LAMP_AT[0] - 0.07 > ROAD.half + TRUCK.wide / 2, 'the lamp post stands in the road');
  });

  test('the crane slews slowly over the yard and never over the tray, the load on its hook swings a little, and the drum turns', () => {
    const corner = { x: -(inX + TUNING.tray.wallThickness / 2), z: -(inZ + TUNING.tray.wallThickness / 2) };
    const top = WH + 0.07 + CRANE.mast + 0.2;
    const S: [number, number] = [0, 0];
    for (let t = 0; t < SLEW.seconds; t += 0.25) {
      const a = slewAt(t);
      assert(a >= SLEW.from - 1e-6 && a <= SLEW.to + 1e-6, 'the jib leaves its swing');
      assert(Math.abs(slewAt(t + 0.25) - a) < 0.03, 'the jib is quick');
      for (const along of [CRANE.trolley, CRANE.jib]) {
        const x = corner.x - Math.cos(a) * along;
        const z = corner.z - Math.sin(a) * along;
        // Outside the tray's own floor, always.
        assert(Math.abs(x) > inX + 0.05 || Math.abs(z) > inZ + 0.05, `the jib is over the tray at ${t}s`);
        // Never over a figure in the pen: the hook is well to the left of the first of them.
        if (along === CRANE.trolley) for (const s of JAIL_SLOTS) assert(Math.hypot(x - s.x, z - s.z) > 0.45, 'the load hangs over a figure in the pen');
        for (const { label, camera } of cameras) {
          const r = reach(camera, x, top, z);
          assert(r.x <= 1 && r.y <= 1, `${label}: the jib leaves the frame at ${t}s`);
          if (label === 'iPhone 15') assert(r.x <= 0.95 && r.y <= 0.9, `the jib reaches ${(Math.max(r.x, r.y) * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
        }
      }
      swayAt(t, S);
      assert(Math.abs(S[0]) < 0.12 && Math.abs(S[1]) < 0.12, 'the load swings wide');
    }
    assert(SLEW.seconds >= 30 && CRANE.jib > CRANE.trolley && CRANE.counter < CRANE.jib / 2, 'the crane is out of proportion');
    // The review's rule: a jib long enough, and a truss stout enough, to be a crane at phone size.
    assert(CRANE.jib >= 1.35 && SLEW.to - SLEW.from > 0.8, 'the jib is short, or hardly swings');
    assert(DRUM_TURN > 0.3 && DRUM_TURN < 1.2, 'the drum spins, or stands');
    assert(DRUM.tip > 0.4 && DRUM.tip < 1, 'the drum is not tipped back for the camera to look into');
  });

  test('all of it is inside both phone frames, with room to spare on an iPhone 15', () => {
    for (const { label, camera } of cameras) {
      let worst = 0;
      for (const [x, z, h] of LIFE_POINTS) {
        for (const y of [GROUND, GROUND + h]) {
          const r = reach(camera, x, y, z);
          worst = Math.max(worst, r.x, r.y);
        }
      }
      // The truck itself, all the way round.
      for (let d = 0; d < ROAD_LENGTH; d += 0.05) {
        const h = roadAt(d, P);
        for (const e of [-1, 1]) {
          const r = reach(camera, P[0] + Math.cos(h) * e * (TRUCK.wide / 2), GROUND + TRUCK.cab, P[1] - Math.sin(h) * e * (TRUCK.wide / 2));
          worst = Math.max(worst, r.x, r.y);
        }
      }
      note(`${WHAT.name}, ${label}: the life reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the life leaves the frame`);
      // The review's rule for this round: nothing nearer the edge of an iPhone 15 than about 93 parts in a hundred.
      if (label === 'iPhone 15') assert(worst <= 0.95, `the life reaches ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    }
  });
});

suite(`${WHAT.name} · what it is built of`, () => {
  test('the walls are a scaffold deck all the way round, stay on the walls, and are light enough to draw twice', () => {
    const whole = fuse(wallParts());
    const pos = whole.getAttribute('position');
    // The review's budget for this round: a fused wall of no more than about 47,000 vertices.
    note(`${WHAT.name}: the walls are ${pos.count} vertices, ${pos.count / 3} triangles`);
    assert(pos.count <= 47000, `the walls are ${pos.count} vertices`);
    let top = 0;
    const sides = { left: 0, right: 0, far: 0, near: 0 };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // How high the walls' own tops go; the two near posts stand a hand higher and carry a bucket and a coil of rope.
      const onPost = Math.abs(x) > inX && z > inZ;
      if (onPost) assert(y < WH + 0.25 + 0.45, `what is on a near post stands ${(y - WH - 0.25).toFixed(2)} above it`);
      else top = Math.max(top, y);
      assert(Math.abs(x) < outX + 0.08 && Math.abs(z) < outZ + 0.08, `a piece of the walls is out in the yard at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      // Nothing on an inner face stands a centimetre proud of the wall the dice bounce off; nothing on a wall top hangs over the tray at all.
      const proud = Math.min(inX - Math.abs(x), inZ - Math.abs(z));
      assert(proud <= 0.0099, `a piece of the walls is ${proud.toFixed(3)} over the tray at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      if (y > WH + 0.001) assert(proud <= 0.0005, `something on a wall top hangs ${proud.toFixed(3)} over the tray at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      if (y > WH + 0.02) {
        if (x < -inX && Math.abs(z) < inZ) sides.left++;
        else if (x > inX && Math.abs(z) < inZ) sides.right++;
        else if (z < -inZ && Math.abs(x) < inX) sides.far++;
        else if (z > inZ && Math.abs(x) < inX) sides.near++;
      }
    }
    whole.dispose();
    // Low: the guard rail and a cone are the tallest things on a wall, and hide nobody in the pen behind the far wall.
    assert(top > WH + 0.25 && top < WH + 0.5, `the walls' tops reach ${(top - WH).toFixed(2)} above the wall`);
    assert(sides.left > 3000 && sides.right > 3000 && sides.far > 600 && sides.near > 600, `a wall is bare: ${JSON.stringify(sides)}`);
    // The two long walls carry the same eight things in the same bays, each the other's mirror image.
    assert(Math.abs(sides.left - sides.right) < sides.left * 0.02, `the long walls differ: ${sides.left} against ${sides.right}`);
    assertEqual(BAYS.length, 8, 'bays to a long wall');
    assertEqual(new Set(BAYS).size, BAYS.length, 'no two bays carry the same thing');
  });

  test('ochre is not the Yellow face and rust is not the Orange one; no machine is a face color, and none is the yellow of a real one', () => {
    // Darker and browner than the face each might be taken for.
    assert(apart(hex(OCHRE), hex(FACES.Yellow)) > 40 && lab(hex(OCHRE))[0] < lab(hex(FACES.Yellow))[0] - 25, 'the ochre is too near the Yellow face');
    assert(apart(hex(RUST), hex(FACES.Orange)) > 30 && lab(hex(RUST))[0] < lab(hex(FACES.Orange))[0] - 15, 'the rust is too near the Orange face');
    for (const [name, hue] of Object.entries({ excavator: DIGGER_HUE, 'truck cab': TRUCK_HUES.cab, 'truck bed': TRUCK_HUES.bed, roller: DENIM, skip: MOSS, crane: CRANE_HUE, teal: TEAL, coral: CORAL })) {
      const d = nearestFace(hue);
      note(`${WHAT.name}: the ${name} is ${d.toFixed(0)} from the nearest face color in Lab`);
      assert(d >= 28, `the ${name} is only ${d.toFixed(0)} from a face color`);
    }
    // The three machines are three different colors, and neither the excavator nor the truck is a yellow at all.
    assert(apart(hex(DIGGER_HUE), hex(TRUCK_HUES.cab)) > 40 && apart(hex(DIGGER_HUE), hex(DENIM)) > 20 && apart(hex(TRUCK_HUES.cab), hex(DENIM)) > 40, 'two machines are one color');
    for (const hue of [DIGGER_HUE, TRUCK_HUES.cab, TRUCK_HUES.bed, DENIM]) assert(apart(hex(hue), hex(OCHRE)) > 25 && apart(hex(hue), hex(FACES.Yellow)) > 60, 'a machine is yellow');
  });

  test('the machines, the worker and the corner pieces are what they say, and small enough to draw', () => {
    // The truck: a cab and a bed that fit the lane; six wheels; earth that fits in the bed.
    const truck = measure(truckParts());
    assert(truck.box.max.x - truck.box.min.x <= TRUCK.wide + 0.06 && Math.abs(truck.box.max.z - truck.box.min.z - TRUCK.long) < 0.08, 'the truck is not the size it says');
    assert(truck.box.max.y <= TRUCK.cab + 0.01, 'the cab is taller than it says');
    assertEqual((code('src/arena/constructionsiteBoard.tsx').match(/for \(const z of \[long \/ 2 - 0\.12, -long \/ 2 \+ 0\.11, -long \/ 2 \+ 0\.26\]\)/g) ?? []).length, 1, 'three axles');
    const bed = measure(bedParts());
    assert(bed.box.min.z > -0.001 && bed.box.max.z < TRUCK.bed + 0.07 && bed.box.max.x <= TRUCK.wide / 2 + 0.001, 'the bed is not built from its hinge at the tail');
    const earth = measure(loadParts());
    assert(earth.box.max.x < TRUCK.wide / 2 && earth.box.max.z < TRUCK.bed / 2, 'the load is bigger than the bed');
    // The excavator: tracks, a house, a boom and a stick of the lengths the place file moves them by, a bucket.
    const tracks = measure(tracksParts());
    assert(tracks.box.max.x - tracks.box.min.x > 0.36 && tracks.box.max.y < 0.16, 'no tracks');
    assert(measure(houseParts()).box.max.y > 0.42, 'no cab on the house');
    assert(Math.abs(measure(boomParts()).box.max.z - DIGGER.boom) < 0.05 && Math.abs(measure(stickParts()).box.max.z - DIGGER.stick) < 0.05, 'the arm is not the length it is moved by');
    assert(measure(bucketParts()).count > 150, 'no bucket');
    // The worker: a hat on top, and a paddle on a stick in one hand.
    const worker = measure(workerParts());
    assert(Math.abs(worker.box.max.y - WORKER.height) < 0.06, `the worker is ${worker.box.max.y.toFixed(2)} tall`);
    const arm = measure(paddleArmParts());
    assert(arm.box.min.y < -(WORKER.arm + PADDLE.stick + PADDLE.r) && arm.box.max.x - arm.box.min.x > PADDLE.r * 1.8, 'no paddle on the arm');
    // The crane: a mast on the corner, a jib longer than its counter jib, a load on the hook.
    const mast = measure(craneBaseParts());
    assert(Math.abs(mast.box.max.y - (WH + 0.07 + CRANE.mast + 0.02)) < 0.03 && mast.box.max.x < 0.4, 'the mast is not on its corner');
    const jib = measure(craneJibParts());
    assert(Math.abs(jib.box.min.x + CRANE.jib) < 0.05 && jib.box.max.x > CRANE.counter - 0.05 && jib.box.max.x < CRANE.jib * 0.5, 'the jib is not a jib');
    assert(measure(craneLoadParts()).box.min.y < -CRANE.drop + 0.02, 'nothing hangs from the hook');
    // The mixer: a frame on the corner and a drum bigger than a die.
    assert(measure(mixerFrameParts()).box.max.x < 0.45, 'the mixer is wider than its corner');
    const drum = drumGeometry();
    drum.computeBoundingBox();
    assert(drum.boundingBox!.max.y > DRUM.long - 0.01 && drum.boundingBox!.max.x > DRUM.r - 0.02, 'the drum is not the size it says');
    drum.dispose();
    // What is on the retreat's posts is flat and small: a hat and a cone, seen from above.
    for (const tray of [hatTrayParts(), coneTrayParts()]) {
      const m = measure(tray);
      assert(m.box.max.x - m.box.min.x < 0.62 && m.box.max.y < 0.5, 'a post piece is an umbrella');
    }
    // Everything together is light: the review's budget is about 80,000 triangles for the whole scene.
    const all = [truckParts(), bedParts(), loadParts(), tracksParts(), houseParts(), boomParts(), stickParts(), bucketParts(), workerParts(), paddleArmParts(), craneBaseParts(), craneJibParts(), craneLoadParts(), mixerFrameParts()];
    const total = all.reduce((n, parts) => n + measure(parts).count, 0);
    note(`${WHAT.name}: the machines, the worker and the corner pieces are ${total} vertices`);
    assert(total < 12000, `the moving pieces are ${total} vertices`);
  });

  test('the yard is one piece, lies outside the walls, and what stands about is what it says', () => {
    const yard = measure(yardParts());
    note(`${WHAT.name}: the yard is ${yard.count} vertices`);
    assert(yard.count < 24000, `the yard is ${yard.count} vertices`);
    assert(yard.box.min.y > GROUND - 0.05 && yard.box.max.y < GROUND + 0.75, 'the yard is not on the ground');
    const road = roadGeometry();
    const rp = road.getAttribute('position');
    for (let i = 0; i < rp.count; i++) {
      assert(Math.abs(rp.getX(i)) > outX + 0.01 || Math.abs(rp.getZ(i)) > outZ + 0.01, 'the road is drawn under the wall');
      assert(rp.getY(i) < GROUND + 0.02, 'the road stands up off the ground');
    }
    road.dispose();
    // Cones stand outside the road, never in it.
    const P: [number, number] = [0, 0];
    for (const [x, z] of ROAD_CONES) {
      let near = 9;
      for (let d = 0; d < ROAD_LENGTH; d += 0.05) {
        roadAt(d, P);
        near = Math.min(near, Math.hypot(x - P[0], z - P[1]));
      }
      assert(near > TRUCK.wide / 2 + 0.07, `a cone at (${x}, ${z}) is in the road`);
    }
    assert(FENCE.z < ROAD.far - 1 && FENCE.high < 0.5, 'the fence is in the road, or tall');
    // The props: a pallet of bricks with courses, five pipes, three rings, and nothing as tall as the wall.
    assert(BRICKS.courses >= 3 && BRICKS.along * BRICKS.across >= 10 && PIPES === 5 && RINGS.count === 3, 'a stack is not a stack');
    for (const [name, parts] of Object.entries({ bricks: brickPalletParts(1), bags: cementBagParts(1), pipes: pipeStackParts(1), drum: cableDrumParts(1), skip: skipParts(1), roller: rollerParts(), rings: culvertParts(1) })) {
      const m = measure(parts);
      assert(m.box.max.y < 0.75 && m.box.max.x - m.box.min.x < 1.9 && m.count < 4000, `the ${name} are ${m.count} vertices, ${m.box.max.y.toFixed(2)} tall`);
    }
  });

  test('the floor is a graphite green slab: dark, even, a plan chalked on it in fine blue line and an ochre mark at the middle', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // The slab itself, where no line is: by the median of a patch, which a chalk line through it does not move.
    const slab = (x: number, y: number, size: number) => {
      const cells: number[][] = [];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) cells.push(at(x + dx, y + dy));
      cells.sort((a, b) => sum(a) - sum(b));
      return cells[Math.floor(cells.length * 0.4)];
    };
    const patches = [slab(30, 20, 10), slab(70, 20, 10), slab(30, 50, 10), slab(72, 56, 10), slab(30, 110, 10), slab(74, 112, 10), slab(52, 68, 8)];
    for (const c of patches) {
      // Green: green over red and over blue. Dark. One even tone from end to end.
      assert(c[1] > c[0] + 10 && c[1] > c[2] + 4, `the slab is not green: ${c}`);
      assert(sum(c) < 210, `the slab is pale: ${c}`);
      assert(Math.abs(sum(c) - sum(patches[0])) < 26, `the slab is blotchy: ${c} against ${patches[0]}`);
      assert(apart(c, IVORY) >= 60, `the slab is only ${apart(c, IVORY).toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) assert(apart(c, hex(face)) >= 50, `the slab is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
    }
    note(`the slab is ${apart(patches[0], IVORY).toFixed(0)} from an ivory dice in Lab; nearest face ${Math.min(...Object.values(FACES).map((f) => apart(patches[0], hex(f)))).toFixed(0)}`);
    // The plan: fine blue lines, a small share of the floor, in every quarter of it, and soft (never a hard pale line).
    const isChalk = (c: number[]) => c[2] > c[0] + 22 && c[2] >= c[1] && sum(c) > 250;
    const quarters = [0, 0, 0, 0];
    let chalk = 0;
    let field = 0;
    let palest = 0;
    for (let y = 12; y < 128; y++) {
      for (let x = 12; x < 100; x++) {
        if (Math.hypot(x - 56, y - 102) < 26) continue;
        field++;
        const c = at(x, y);
        if (!isChalk(c)) continue;
        chalk++;
        palest = Math.max(palest, sum(c));
        quarters[(x < 56 ? 0 : 1) + (y < 64 ? 0 : 2)]++;
      }
    }
    note(`the plan is ${((chalk / field) * 100).toFixed(1)}% of the slab, the palest of it ${palest}; by quarters ${quarters}`);
    assert(chalk / field > 0.02 && chalk / field < 0.14, `the plan is ${((chalk / field) * 100).toFixed(1)}% of the slab`);
    assert(Math.min(...quarters) > 40, `a quarter of the slab has no plan on it: ${quarters}`);
    assert(palest < 480, `a chalk line is nearly white (${palest})`);
    // The surveyor's mark at the middle: ochre, browner and darker than the Yellow face, a steel nail in the very middle.
    let ochre = 0;
    let loud = 999;
    for (let y = 80; y < 126; y++) {
      for (let x = 34; x < 78; x++) {
        const c = at(x, y);
        if (c[0] > c[2] + 60 && c[0] > c[1] + 15 && c[1] > c[2] + 25) {
          ochre++;
          loud = Math.min(loud, apart(c, hex(FACES.Yellow)), apart(c, hex(FACES.Orange)));
        }
      }
    }
    assert(ochre > 150 && ochre < 900, `${ochre} texels of the mark are ochre`);
    assert(loud >= 40, `the mark comes within ${loud.toFixed(0)} of the Yellow or Orange face`);
    const nail = at(56, 102);
    assert(Math.abs(nail[0] - nail[2]) < 30 && sum(nail) > 150, `no nail in the middle of the mark: ${nail}`);
    // The steel mesh shows in the near right corner: rust brown bars over the blinding.
    let bars = 0;
    for (let y = 12; y < 24; y++) for (let x = 90; x < 102; x++) if (at(x, y)[0] > at(x, y)[1] + 25) bars++;
    assert(bars > 30, `no mesh showing in the corner (${bars})`);
    // Thin bars over dark gray grit (the review: broad bars over warm brown were a terracotta tile at phone size).
    const grit = [0, 0, 0];
    for (let y = 12; y < 24; y++) for (let x = 90; x < 102; x++) if (at(x, y)[0] <= at(x, y)[1] + 25) for (let k = 0; k < 3; k++) grit[k] += at(x, y)[k] / (144 - bars);
    assert(bars < 72 && grit[0] - grit[2] < 24 && sum(grit) < 260, `the mesh is a tile: ${bars} texels of bar, ${grit.map(Math.round)} between them`);
    // Nothing on the whole floor is nearly white.
    let brightest = 0;
    for (let i = 0; i < px.length; i += 3) brightest = Math.max(brightest, px[i] + px[i + 1] + px[i + 2]);
    assert(brightest < 640, `something on the floor is nearly white (${brightest})`);
  });

  test('the ground outside is compacted earth, quiet, and repeats without a seam', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    const mean = [0, 0, 0];
    let lo = 765;
    let hi = 0;
    for (let i = 0; i < px.length; i += 3) {
      for (let k = 0; k < 3; k++) mean[k] += px[i + k] / (px.length / 3);
      lo = Math.min(lo, px[i] + px[i + 1] + px[i + 2]);
      hi = Math.max(hi, px[i] + px[i + 1] + px[i + 2]);
    }
    assert(mean[0] > mean[1] + 15 && mean[1] > mean[2] + 12 && mean[0] + mean[1] + mean[2] < 330, `the ground is not earth: ${mean.map(Math.round)}`);
    assert(hi - lo < 300 && hi < 520, `the ground has glare in it (${lo} to ${hi})`);
    // Not Desert Dunes' sand: a good deal darker.
    assert(lab(mean)[0] < 50, `the ground is as pale as sand (${lab(mean)[0].toFixed(0)})`);
    // It tiles: the left edge of the picture meets the right, and the top the bottom.
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 40, `the ground has a seam where it repeats (${seam})`);
  });

  test('the bump is a heap of sand with a shovel and a flag in it, and the pit is the dig, drawn by its own shader', () => {
    const heap = buildMound(theme.look.mound);
    const dome = heap.group.children[0] as THREE.Mesh;
    const hue = dome.geometry.getAttribute('color');
    const pos = dome.geometry.getAttribute('position');
    assert(hue !== undefined && pos.count > 5000, 'the heap is not painted');
    // A dark line right round its foot, and sand above: tan, darker and browner than the Yellow face.
    let foot = 0;
    let sand = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      const light = hue.getX(i) + hue.getY(i) + hue.getZ(i);
      if (r > 0.8 && light < 0.2) foot++;
      if (r < 0.6 && hue.getX(i) > hue.getZ(i) * 1.5) sand++;
    }
    assert(foot > 100 && sand > 1500, `the heap has no dark foot (${foot}) or is not sand (${sand})`);
    // No rings round it (the review: a round with rings on it is a lid, or a hat, from overhead): going out from the top,
    // the sand gets darker by even steps and no band of it stands out from the bands either side. And it is not pale.
    const bands: number[][] = [];
    for (let i = 0; i < pos.count; i += 3) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      if (r < 0.66) (bands[Math.floor(r / 0.03)] ??= []).push(hue.getX(i) + hue.getY(i) + hue.getZ(i));
    }
    const tones = bands.filter((b) => b && b.length > 20).map((b) => b.reduce((a, c) => a + c, 0) / b.length);
    for (let i = 1; i < tones.length - 1; i++) {
      assert(Math.abs(tones[i] - (tones[i - 1] + tones[i + 1]) / 2) < 0.03, `a ring of the heap stands out from its neighbors (${tones.map((v) => v.toFixed(2)).join(' ')})`);
    }
    assert(tones[0] < 0.8 && tones[tones.length - 1] < tones[0] - 0.1, `the heap is pale, or one flat tone (${tones[0].toFixed(2)} to ${tones[tones.length - 1].toFixed(2)})`);
    assert(apart(hex(theme.look.mound.color), hex(FACES.Yellow)) > 50 && apart(hex(theme.look.mound.color), IVORY) > 30, 'the sand is too near the Yellow face, or an ivory dice');
    // The shovel and the flag are the crown: six pieces, all flagged so, none of them the dome.
    const crown = heap.group.children.filter((c) => c.userData.hazard?.crown);
    assertEqual(crown.length, 6, 'pieces of shovel and flag');
    assertEqual(heap.group.children.length, 7, 'pieces of the bump');
    heap.dispose();

    const dig = buildPit(theme.look.pit);
    assertEqual(PIT_MODES.dig, 31, "the dig's shader mode");
    assert(!isWaterPit(theme.look.pit.kind), 'the dig is drawn as water');
    assertEqual(dig.live.length, 1, 'shaders on the shared clock');
    assertEqual(dig.live[0].defines?.MODE, 31, 'the mode the pit draws in');
    let calls = 0;
    dig.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) calls++;
    });
    assert(calls <= 16, `the dig is ${calls} draw calls`);
    dig.dispose();
    // Shored sides with a ladder, pipes and a puddle that moves: all in the one mode, in the file's own shape.
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(/#elif MODE == 31\n/g) ?? []).length, 2, 'branches for mode 31');
    const bottom = shader.slice(shader.lastIndexOf('#elif MODE == 31'), shader.lastIndexOf('#elif MODE == 29'));
    assert(/uA/.test(bottom) && /fract\(t \* 0\.\d+/.test(bottom), 'the puddle does not move');
    assertEqual((shader.match(/gl_FragColor =/g) ?? []).length, 1, 'writes to gl_FragColor');
  });

  test('the site office has a lamp that breathes, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  siteOffice: {')).slice(0, 8000);
    assert(/lamp: \{ color: '#[0-9a-f]{6}', unlit: true \}/.test(design) && /live\.mats\.lamp/.test(design), 'the office has no lamp of its own');
    assert(/Math\.sin\(t \* 2\.1/.test(design), 'the lamp does not breathe at the pace of the others');
    assert(/'glass'/.test(design) && /hat\('ochre'/.test(design) && /hat\('teal'/.test(design), 'no window, or no hard hats');
    const png = readFileSync('assets/arenas/constructionsite.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/constructionsite: require\('\.\.\/\.\.\/assets\/arenas\/constructionsite\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere on the site: the tape measure has ticks and nothing else', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // The paddle's two faces are plain rounds.
    const board = code('src/arena/constructionsiteBoard.tsx');
    const paddle = board.slice(board.indexOf('export function paddleArmParts('));
    assert(/new THREE\.CircleGeometry\(PADDLE\.r, 8\)/.test(paddle), 'the paddle is not a plain board');
    // The north point on the plan on the far wall is a plain needle in a ring: an arrow head with a notch in its tail, in a ring, is a letter A.
    assert(!/quad\(\[0, -0\.1\], \[0\.035, 0\.07\], \[0, 0\.04\], \[-0\.035, 0\.07\]\)/.test(board), 'the north point is the arrow head that reads as a letter');
  });
});
