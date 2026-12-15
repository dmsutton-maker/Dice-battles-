import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { domeTentParts, fenceParts, floorParts, pineParts, postSpots, ridgeTentParts, stringParts } from '../src/arena/campsiteBoard';
import { hotDogParts, owlBodyParts, owlHeadParts, owlWingParts, raccoonParts, raccoonTailParts } from '../src/arena/campsiteLife';
import {
  CANOE, canoeAt, FIREFLIES, fireflyAt, fireflyGlow, LANE_POINTS, OWL, owlBlink, owlTurn, OWL_SECONDS, OWL_TURN, PADDLE, PADDLE_LENGTH, RACCOON,
  raccoonAt, raccoonLap, raccoonSniff, RACCOON_LENGTH, RACCOON_SIZE, RACCOON_STOP, SAND, shoreZ, STRINGS,
  FOOD, foodOnTable, foodX, GROUND, OWL_FLIGHT, OWL_GATES, OWL_PERCHES, OWL_POSE, OWL_SKY, owlFlightNumber, owlFlightSeconds, owlPerch, owlPose, owlRoute,
  RACCOON_PERIOD, RACCOON_POSE, RACCOON_ROUNDS_SECONDS, raccoonPose, RAID, RAID_BACK, RAID_GONE, RAID_GRAB, RAID_SECONDS, raidFood, raidNumber, raidTime, TABLE,
} from '../src/arena/campsitePlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Campsite's own tests (a coin-shop battlefield, 14 Dec 2026), from
  the season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.
*/
const WHAT = {
  id: 'campsite',
  name: 'Campsite',
  price: 2550,
  structure: 'logFence',
  jail: 'camperVan',
  mound: 'fireRing',
  pit: 'fishingHole',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'fishing hole', mound: 'campfire', sink: 'Plop! A dice fell in the fishing hole!' },
  blurb: 'A cozy lakeside camp under the first stars.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/campsiteLife.tsx',
  lifeComponent: 'CampsiteLife',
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

const inX = TUNING.tray.innerWidth / 2;
const inZ = TUNING.tray.innerDepth / 2;
const outX = inX + TUNING.tray.wallThickness;
const outZ = inZ + TUNING.tray.wallThickness;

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
/** How many points across something is on a screen 393 wide: the tray's 5.6 units span about 320 of them. */
const points = (units: number) => (units / 5.6) * 320;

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
    for (const other of STORE_ARENAS) {
      if (other !== id) assert(ARENA_PRICES[other] !== WHAT.price, `${other} costs the same`);
    }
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
    for (const word of [t.look.words.pit, t.look.words.mound]) assert(!/^[aeiou]/i.test(word), `"${word}" starts with a vowel`);
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('what stands still is off the tray, out of the lake and out of the way of what moves', () => {
    for (const p of ARENA_THEMES[id].props) {
      assert(Math.abs(p.x) >= outX + 0.2 || Math.abs(p.z) >= outZ + 0.2, `a ${p.kind} at (${p.x}, ${p.z}) is against the tray`);
      // Only the jetty goes out over the water.
      if (p.kind !== 'campJetty') assert(p.z > shoreZ(p.x) + 0.15, `a ${p.kind} at (${p.x}, ${p.z}) is standing in the lake`);
      else assert(p.z + 0.75 > shoreZ(p.x) && p.z - 0.85 < shoreZ(p.x) - 0.5, 'the jetty does not go from the sand out over the water');
      // The raccoon's run is under the table and nowhere else.
      const onRun = Math.abs(p.x - RACCOON.x) < RACCOON.r + 0.45 && p.z > RACCOON.zFar - RACCOON.r - 0.5 && p.z < RACCOON.zNear + RACCOON.r + RACCOON_SIZE.nose;
      if (p.kind !== 'picnicTable') assert(!onRun, `a ${p.kind} at (${p.x}, ${p.z}) is on the raccoon's run`);
    }
    // The owl's stump is where the owl is.
    const stump = ARENA_THEMES[id].props.find((p) => p.kind === 'owlStump');
    assert(stump !== undefined && stump.x === OWL.x && stump.z === OWL.z, 'the owl is not on its stump');
    // The table is over the middle of the raccoon's run, and the cooler is just beyond the near end of it.
    const table = ARENA_THEMES[id].props.find((p) => p.kind === 'picnicTable')!;
    assert(Math.abs(table.x - RACCOON.x) < 0.05, 'the table is not over the run');
    assert(table.z - 0.65 > RACCOON.zFar && table.z + 0.65 < RACCOON.zNear, 'the raccoon never comes out from under the table');
    const cooler = ARENA_THEMES[id].props.find((p) => p.kind === 'campCooler')!;
    const nose = RACCOON.zNear + RACCOON_SIZE.nose;
    assert(cooler.z - 0.25 > nose && cooler.z - 0.25 < nose + 0.5, `the raccoon stops ${(cooler.z - 0.25 - nose).toFixed(2)} short of the cooler`);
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
    for (const file of [WHAT.lifeFile, 'src/arena/campsiteBoard.tsx', 'src/arena/campsitePlace.ts']) {
      const src = code(file);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
  });

  test('every texture it builds goes through the app-wide cache', () => {
    for (const file of [WHAT.lifeFile, 'src/arena/campsiteBoard.tsx']) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('everything that moves is off the tray and whole inside both phone frames, under the title band', () => {
    for (const [x, z] of LANE_POINTS) assert(Math.abs(x) > outX || Math.abs(z) > outZ, `(${x}, ${z}) is on the tray`);
    for (const { label, camera } of cameras) {
      let worst = 0;
      let high = 0;
      for (const [x, z, tall] of LANE_POINTS) {
        for (const y of [0, tall]) {
          const r = reach(camera, x, y, z);
          worst = Math.max(worst, r.x);
          high = Math.max(high, r.y);
        }
      }
      note(`${WHAT.name}, ${label}: the life reaches ${(worst * 100).toFixed(0)}% of the way to the side of the frame and ${(high * 100).toFixed(0)}% to the top`);
      assert(worst <= 0.93, `${label}: the life comes within ${(100 - worst * 100).toFixed(0)}% of the side of the frame`);
      assert(high <= 0.86, `${label}: the life is up in the title band`);
    }
  });

  test('the raccoon keeps to its run, nose first, at a trot, and stops to sniff at the cooler', () => {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (let u = 0; u < 1; u += 0.002) {
      const heading = raccoonAt(u, a);
      raccoonAt(u + 0.0005, b);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      // A thing whose nose is its own +z, turned by `heading`, points along (sin, cos).
      const dot = (Math.sin(heading) * dx + Math.cos(heading) * dz) / len;
      assert(dot > 0.99, `at ${u.toFixed(3)} of its round the raccoon points ${dot.toFixed(2)} off the way it moves`);
      assert(Math.abs(len - RACCOON_LENGTH * 0.0005) < 0.002, 'its pace jumps');
      assert(a.x < -outX - RACCOON_SIZE.width / 2, 'it is on the fence');
      for (const { label, camera } of cameras) {
        const r = reach(camera, a.x - RACCOON_SIZE.width / 2, RACCOON_SIZE.height, a.z);
        assert(r.x <= 0.93, `${label}: the raccoon leaves the frame at ${u.toFixed(3)} (${r.x.toFixed(3)})`);
      }
    }
    // Where it stops, it is on the lane that goes toward the player, pointing straight at the cooler.
    assertEqual(raccoonAt(RACCOON_STOP - 1e-6, a), 0, 'which way it faces at the cooler');
    assert(Math.abs(a.z - RACCOON.zNear) < 1e-3, 'where it stops');
    // Its time: no jump anywhere in a whole turn, a real stop, and it is out from under the table for a good part of it.
    const cycle = RACCOON.moving + RACCOON.sniffing;
    let last = raccoonLap(0);
    let stopped = 0;
    for (let t = 0.05; t <= cycle * 2; t += 0.05) {
      const u = raccoonLap(t);
      const step = (u - last + 1) % 1;
      assert(step < 0.004, `the raccoon jumps at ${t.toFixed(2)}s`);
      if (step < 1e-9) stopped += 0.05;
      last = u;
      const s = raccoonSniff(t);
      assert(s >= 0 && s <= 1, 'the sniff is out of range');
      if (s > 0.01) assert(Math.abs(u - RACCOON_STOP) < 1e-6, 'it sniffs while it is still trotting');
    }
    assert(Math.abs(stopped - RACCOON.sniffing * 2) < 0.2, `it stops for ${stopped.toFixed(1)}s in two rounds`);
    assert(RACCOON_LENGTH / RACCOON.moving < 0.5, 'it is running, not trotting');
    // Big enough to be a raccoon on a phone, and built the size the sums above are done with.
    const g = fuse([...raccoonParts(), ...raccoonTailParts().map((p) => ({ ...p, p: [p.p![0], p.p![1] + 0.13, p.p![2] - 0.24] as [number, number, number] }))]);
    g.computeBoundingBox();
    const box = g.boundingBox!;
    assert(points(box.max.z - box.min.z) >= 35, `the raccoon is ${points(box.max.z - box.min.z).toFixed(0)} points long`);
    assert(box.max.z - box.min.z <= RACCOON_SIZE.length + 0.02, `the raccoon is ${(box.max.z - box.min.z).toFixed(3)} long, over ${RACCOON_SIZE.length}`);
    assert(box.max.x - box.min.x <= RACCOON_SIZE.width + 0.01, `the raccoon is ${(box.max.x - box.min.x).toFixed(3)} wide, over ${RACCOON_SIZE.width}`);
    assert(box.max.z <= RACCOON_SIZE.nose + 0.03 && box.max.z > 0.35, 'its nose is not where the sums say');
    assert(box.max.y <= RACCOON_SIZE.height + 0.01, 'it is taller than it says');
    g.dispose();
  });

  test('the owl sits on its stump and turns its head slowly, one way and then the other, on a timer', () => {
    assertEqual(owlTurn(0), 0, 'it is not looking ahead in the first frame');
    let low = 0;
    let high = 0;
    let last = owlTurn(0);
    for (let t = 0; t <= OWL_SECONDS * 2; t += 0.05) {
      const w = owlTurn(t);
      assert(w >= -1 && w <= 1, 'the turn is out of range');
      assert(Math.abs(w - last) < 0.09, `its head jumps at ${t.toFixed(2)}s`);
      last = w;
      low = Math.min(low, w);
      high = Math.max(high, w);
      const shut = owlBlink(t);
      assert(shut >= 0 && shut <= 1, 'the blink is out of range');
    }
    assert(low === -1 && high === 1, 'it does not look both ways');
    assert(OWL_TURN > 0.8 && OWL_TURN < 1.5, 'it turns its head too little to see, or right round');
    // Big enough to be an owl on a phone: its body, and the two eyes that are what the camera sees.
    const body = fuse(owlBodyParts());
    body.computeBoundingBox();
    const wide = (body.boundingBox!.max.x - body.boundingBox!.min.x) * OWL.scale;
    assert(points(wide) >= 35, `the owl is ${points(wide).toFixed(0)} points wide`);
    assert(Math.abs(wide - OWL.width * OWL.scale) < 0.04, `the owl is ${wide.toFixed(2)} wide, and the sums say ${(OWL.width * OWL.scale).toFixed(2)}`);
    const head = fuse(owlHeadParts());
    head.computeBoundingBox();
    assert((0.5 + head.boundingBox!.max.y) * OWL.scale <= OWL.height * OWL.scale + 0.02, 'the owl is taller than the sums say');
    body.dispose();
    head.dispose();
    // It is beside the van, clear of it and of the fence.
    assert(OWL.x + (OWL.width * OWL.scale) / 2 < -2.6 && OWL.z < -outZ - 0.5, 'the owl is on the van or the fence');
  });

  test('the canoe keeps to the water all the way round, bow first, slowly', () => {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (let u = 0; u < 1; u += 0.002) {
      const heading = canoeAt(u, a);
      canoeAt(u + 0.0005, b);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const dot = (Math.sin(heading) * dx + Math.cos(heading) * dz) / len;
      assert(dot > 0.99, `at ${u.toFixed(3)} of its round the canoe points ${dot.toFixed(2)} off the way it moves`);
      assert(Math.abs(len - PADDLE_LENGTH * 0.0005) < 0.002, 'its pace jumps');
      // Every corner of it is on the water, clear of the sand.
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const lx = (sx * CANOE.width) / 2;
        const lz = (sz * CANOE.length) / 2;
        const x = a.x + lx * Math.cos(heading) + lz * Math.sin(heading);
        const z = a.z - lx * Math.sin(heading) + lz * Math.cos(heading);
        assert(z < shoreZ(x) - 0.12, `the canoe is aground at ${u.toFixed(3)} (${x.toFixed(2)}, ${z.toFixed(2)})`);
        for (const { label, camera } of cameras) {
          const r = reach(camera, x, CANOE.height, z);
          assert(r.x <= 0.93 && r.y <= 0.9, `${label}: the canoe leaves the frame at ${u.toFixed(3)} (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
        }
      }
    }
    assert(PADDLE.seconds >= 40 && PADDLE_LENGTH / PADDLE.seconds < 0.3, 'the canoe is too fast for still water');
    assert(points(CANOE.length) >= 35, `the canoe is ${points(CANOE.length).toFixed(0)} points long`);
    // It comes out where a phone can see it: the right-hand end of its round is clear of the van.
    assert(PADDLE.xRight > 2.9, 'the canoe never comes out from behind the van');
  });

  test('the fireflies keep off the tray, inside the frame, and blink slowly, each in its own time', () => {
    const p = new THREE.Vector3();
    const periods = new Set<number>();
    for (let i = 0; i < FIREFLIES; i++) {
      let lit = 0;
      let last = fireflyGlow(i, 0);
      let first = -1;
      for (let t = 0; t < 40; t += 0.05) {
        fireflyAt(i, t, p);
        assert(Math.abs(p.x) > outX + 0.05 || Math.abs(p.z) > outZ + 0.05, `firefly ${i} is over the tray`);
        assert(p.y > 0.15 && p.y < 1.3, `firefly ${i} is on the ground or over the fence`);
        const r = reach(cameras[0].camera, p.x, p.y, p.z);
        assert(r.x <= 0.97 && r.y <= 0.86, `firefly ${i} leaves the frame (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
        const g = fireflyGlow(i, t);
        assert(g >= 0 && g <= 1, 'a glow out of range');
        assert(Math.abs(g - last) < 0.12, `firefly ${i} flashes at ${t.toFixed(2)}s`);
        if (g > 0.5) lit += 0.05;
        if (first < 0 && last === 0 && g > 0) first = t;
        last = g;
      }
      assert(lit > 3 && lit < 40 * 0.4, `firefly ${i} is lit for ${lit.toFixed(1)}s in 40`);
      periods.add(Math.round(first * 10));
    }
    assert(periods.size > FIREFLIES * 0.6, 'the fireflies blink in step');
    assert(FIREFLIES >= 20 && FIREFLIES <= 40, 'too few to see, or too many to be worth their cost');
  });
});

suite(`${WHAT.name} · the owl flies and the raccoon raids the table (David, 15 Dec 2026)`, () => {
  const life = code(WHAT.lifeFile);
  const FLIGHTS = 160;
  const start = (n: number) => OWL_FLIGHT.first + n * OWL_FLIGHT.every;
  /** The owl's body as the camera has it: how far across it is, in the air. */
  const BODY = 0.42;

  test('the owl flies only now and then, from one perch to a different one, and every perch and every way of going gets its turn', () => {
    const perches = new Set<number>();
    const routes = new Set<number>();
    const pairs = new Set<string>();
    let longest = 0;
    for (let n = 0; n < FLIGHTS; n++) {
      const from = owlPerch(n);
      const to = owlPerch(n + 1);
      assert(from !== to, `flight ${n} takes off from perch ${from} and lands on it`);
      perches.add(to);
      routes.add(owlRoute(n));
      pairs.add(`${from}>${to}`);
      longest = Math.max(longest, OWL_FLIGHT.spread + owlFlightSeconds(n) + OWL_FLIGHT.fold);
      assert(owlFlightSeconds(n) > 2.5, `flight ${n} is over in ${owlFlightSeconds(n).toFixed(1)}s`);
    }
    assertEqual(owlPerch(0), 0, 'where it starts: its stump');
    assertEqual(perches.size, OWL_PERCHES.length, 'how many of its perches it ever lands on');
    assertEqual(routes.size, 3, 'how many ways it has of going');
    assert(pairs.size >= 10, `it only ever makes ${pairs.size} different flights`);
    assert(owlPerch(1) !== owlPerch(3) || owlPerch(2) !== owlPerch(4), 'its first flights are the same one over again');
    note(`${WHAT.name}: the owl is off its perch for at most ${longest.toFixed(1)}s in every ${OWL_FLIGHT.every}`);
    assert(longest < OWL_FLIGHT.every * 0.3, `it is in the air ${longest.toFixed(1)}s of every ${OWL_FLIGHT.every}: that is not "sometimes"`);
    assert(OWL_FLIGHT.first >= 10 && OWL_FLIGHT.first <= 40, 'its first flight is in the first seconds, or after most battles are over');
    assert(OWL_FLIGHT.every >= 30 && OWL_FLIGHT.every <= 75, 'it is always flying, or hardly ever');
    // Before the first flight, and between flights, it is sitting still with its wings folded.
    for (const t of [0, OWL_FLIGHT.first - 0.01, start(0) + longest + 0.01, start(1) - 0.01, start(7) - 3]) {
      const o = owlPose(t);
      assert(!o.flying && o.wings === 0 && o.sitting === 1 && o.pitch === 0 && o.size === 1, `at ${t.toFixed(2)}s it is not sitting still`);
      const perch = OWL_PERCHES[owlPerch(owlFlightNumber(t) + 1)];
      assert(o.x === perch[0] && o.y === perch[1] && o.z === perch[2], `at ${t.toFixed(2)}s it is not on its perch`);
    }
    assert(owlPose(5) === OWL_POSE && owlPose(start(0) + 2) === OWL_POSE, 'a pose is made anew each time it is asked for');
  });

  test('its perches are a tent on each far corner, a cut log on each near one and its stump: none over the blanket, none in front of the van', () => {
    const [stump, tentL, logR, tentR, logL] = OWL_PERCHES;
    assert(stump[0] === OWL.x && stump[1] === OWL.perch && stump[2] === OWL.z, 'the first perch is not its stump');
    const cx = inX + TUNING.tray.wallThickness / 2;
    const cz = inZ + TUNING.tray.wallThickness / 2;
    for (const [perch, sx, sz] of [[tentL, -1, -1], [logR, 1, 1], [tentR, 1, -1], [logL, -1, 1]] as const) {
      assert(Math.abs(perch[0] - sx * cx) < 0.2 && Math.abs(perch[2] - sz * cz) < 0.2, `the perch at (${perch[0]}, ${perch[2]}) is not on a corner`);
      assert(perch[1] > TUNING.tray.wallHeight + 0.2, 'a corner perch is down in the wall');
    }
    // A near corner's log is capped at the wall top and a quarter (ThemedArena.tsx, fenceParts).
    assert(Math.abs(logR[1] - (TUNING.tray.wallHeight + 0.29)) < 0.02 && logL[1] === logR[1], 'the owl is not standing on the cut log');
    const half = (OWL.width * OWL.scale) / 2;
    const pen = TUNING.prison;
    for (const perch of OWL_PERCHES) {
      // No part of it is over where a dice can lie.
      const dx = Math.max(0, Math.abs(perch[0]) - inX);
      const dz = Math.max(0, Math.abs(perch[2]) - inZ);
      assert(Math.hypot(dx, dz) >= half - 0.01, `sitting at (${perch[0]}, ${perch[2]}) it is ${(half - Math.hypot(dx, dz)).toFixed(2)} over the blanket`);
      for (const { label, camera } of cameras) {
        for (const sx of [-1, 1]) {
          for (const y of [perch[1], perch[1] + OWL.height * OWL.scale]) {
            const r = reach(camera, perch[0] + sx * half, y, perch[2]);
            assert(r.x <= 0.93 && r.y <= 0.86, `${label}: sitting at (${perch[0]}, ${perch[2]}) it is at ${r.x.toFixed(3)}, ${r.y.toFixed(3)} of the frame`);
          }
        }
      }
      // It is to one side of everybody in the jail, as the camera sees them.
      const camera = cameras[0].camera;
      const mine = new THREE.Vector3(perch[0] - Math.sign(perch[0]) * half, perch[1] + 0.5, perch[2]).project(camera);
      const theirs = new THREE.Vector3(Math.sign(perch[0]) * (pen.innerWidth / 2), pen.platformHeight + 0.5, -(inZ + TUNING.tray.wallThickness + pen.depth / 2)).project(camera);
      assert(Math.abs(mine.x) > Math.abs(theirs.x) + 0.01 || mine.y < theirs.y - 0.25, `sitting at (${perch[0]}, ${perch[2]}) it is in front of the jail`);
    }
  });

  test('a flight leaves its perch and comes down on the next without a jump, eased at both ends, fast in the middle, and whole inside both frames', () => {
    const tip = new THREE.Vector3();
    const reachOf = (o: typeof OWL_POSE, camera: THREE.PerspectiveCamera) => {
      const span = OWL_FLIGHT.halfSpan * OWL.scale * o.size * o.wings;
      let worst = 0;
      let high = 0;
      for (const side of [-1, 0, 1]) {
        // Its wings lie across the way it points, and a lean lifts one tip.
        tip.set(o.x + side * Math.cos(o.heading) * span, o.y + 0.3 + Math.abs(side * Math.sin(o.bank)) * span, o.z - side * Math.sin(o.heading) * span).project(camera);
        worst = Math.max(worst, Math.abs(tip.x));
        high = Math.max(high, tip.y);
      }
      return { worst, high };
    };
    let worst = 0;
    let high = 0;
    let fastest = 0;
    let spread = 0;
    let turned = 0;
    for (let n = 0; n < FLIGHTS; n++) {
      const t0 = start(n);
      const air = owlFlightSeconds(n);
      const from = OWL_PERCHES[owlPerch(n)];
      const to = OWL_PERCHES[owlPerch(n + 1)];
      const total = OWL_FLIGHT.spread + air + OWL_FLIGHT.fold;
      let o = owlPose(t0);
      assert(Math.hypot(o.x - from[0], o.y - from[1], o.z - from[2]) < 1e-6 && Math.abs(o.heading - from[3]) < 1e-6 && o.wings < 1e-6, `flight ${n} does not start as it sat`);
      let px = o.x, py = o.y, pz = o.z, ph = o.heading, pw = o.wings, pp = o.pitch, ps = o.size;
      const dt = 0.02;
      let top = 0;
      for (let q = dt; q <= total + dt; q += dt) {
        o = owlPose(t0 + q);
        const step = Math.hypot(o.x - px, o.y - py, o.z - pz);
        assert(step < OWL_FLIGHT.speed * 1.5 * dt, `flight ${n} jumps ${step.toFixed(3)} at ${q.toFixed(2)}s`);
        fastest = Math.max(fastest, step / dt);
        top = Math.max(top, step / dt);
        let dh = Math.abs(o.heading - ph) % (Math.PI * 2);
        if (dh > Math.PI) dh = Math.PI * 2 - dh;
        assert(dh < 0.3, `flight ${n} swings round ${dh.toFixed(2)} in a frame at ${q.toFixed(2)}s`);
        turned = Math.max(turned, dh / dt);
        assert(Math.abs(o.wings - pw) < 0.2 && Math.abs(o.pitch - pp) < 0.2 && Math.abs(o.size - ps) < 0.03, `flight ${n}: its wings, tilt or size jump at ${q.toFixed(2)}s`);
        assert(o.wings >= 0 && o.wings <= 1 && o.beat >= -1 && o.beat <= 1 && o.sitting >= 0 && o.sitting <= 1, 'a pose out of range');
        assert(Math.abs(o.bank) <= OWL_FLIGHT.bank + 1e-9 && o.pitch >= 0 && o.pitch <= OWL_FLIGHT.pitch + 1e-9, 'it leans or tips too far');
        spread = Math.max(spread, o.wings);
        // Its first and last moments are slow: it is not thrown off the perch, and it does not hit the next.
        if (q < 0.15 + OWL_FLIGHT.spread || q > total - OWL_FLIGHT.fold - 0.15) assert(step / dt < OWL_FLIGHT.speed * 0.6, `flight ${n} is going ${(step / dt).toFixed(1)} at a perch`);
        for (const { label, camera } of cameras) {
          const r = reachOf(o, camera);
          if (label === 'iPhone 15') { worst = Math.max(worst, r.worst); high = Math.max(high, r.high); }
          assert(r.worst <= 0.93, `${label}: flight ${n} is at ${r.worst.toFixed(3)} of the way to the side of the frame at ${q.toFixed(2)}s (${o.x.toFixed(2)}, ${o.y.toFixed(2)}, ${o.z.toFixed(2)}, wings ${o.wings.toFixed(2)})`);
          assert(r.high <= 0.86, `${label}: flight ${n} is up in the title band at ${q.toFixed(2)}s (${r.high.toFixed(3)})`);
        }
        px = o.x; py = o.y; pz = o.z; ph = o.heading; pw = o.wings; pp = o.pitch; ps = o.size;
      }
      assert(top > OWL_FLIGHT.speed * 0.85, `flight ${n} never gets up to speed (${top.toFixed(2)})`);
      assert(Math.hypot(o.x - to[0], o.y - to[1], o.z - to[2]) < 1e-6 && Math.abs(o.heading - to[3]) < 1e-6 && o.wings === 0 && !o.flying, `flight ${n} does not end sitting on its perch`);
    }
    note(`${WHAT.name}, iPhone 15: the flying owl reaches ${(worst * 100).toFixed(0)}% of the way to the side and ${(high * 100).toFixed(0)}% to the top; it goes ${fastest.toFixed(1)} units a second at most and turns ${turned.toFixed(1)} rad a second at most`);
    assert(spread > 0.99, 'its wings never come right out');
    // Its wings are really there, and wide enough to be wings: far wider than it is, both together.
    const wings = fuse(owlWingParts());
    wings.computeBoundingBox();
    const span = wings.boundingBox!.max.x - wings.boundingBox!.min.x;
    assert(span > OWL.width * 2.4 && span <= OWL_FLIGHT.halfSpan * 2 + 0.02, `its wings are ${span.toFixed(2)} across, and it is ${OWL.width} wide`);
    wings.dispose();
    assert(/owlPose\(t\)/.test(life) && /w\.visible = o\.wings > /.test(life), 'the life does not fly it, or shows its wings while it sits');
  });

  test('flying, it is high over the blanket, never rests over a dice for more than a moment, and never crosses in front of the jail', () => {
    const camera = cameras[0].camera;
    const eye = camera.position;
    const pen = TUNING.prison;
    const jailZ = -(inZ + TUNING.tray.wallThickness + pen.depth / 2);
    const jail = [-1, 1].flatMap((sx) => [0, 0.95].map((dy) => new THREE.Vector3(sx * (pen.innerWidth / 2), pen.platformHeight + dy, jailZ).project(camera)));
    const jailX = Math.max(...jail.map((v) => Math.abs(v.x)));
    const jailLow = Math.min(...jail.map((v) => v.y));
    const v = new THREE.Vector3();
    // Where a dice can lie, a hand apart, and how long the owl's body has been between the camera and the top of each.
    const xs: number[] = [];
    const zs: number[] = [];
    for (let x = -inX + 0.25; x <= inX - 0.24; x += 0.3) xs.push(x);
    for (let z = -inZ + 0.25; z <= inZ - 0.24; z += 0.3) zs.push(z);
    const over = new Float32Array(xs.length * zs.length);
    let longest = 0;
    let lowest = 99;
    let crossed = 0;
    const dt = 0.02;
    for (let n = 0; n < FLIGHTS; n++) {
      over.fill(0);
      let cut = false;
      const total = OWL_FLIGHT.spread + owlFlightSeconds(n) + OWL_FLIGHT.fold;
      for (let q = 0; q <= total; q += dt) {
        const o = owlPose(start(n) + q);
        const y = o.y + 0.3;
        if (Math.abs(o.x) < inX && Math.abs(o.z) < inZ) {
          lowest = Math.min(lowest, o.y);
          // Across the board is over the middle of it; round is along the fence (at the far end, a little in from it, to keep it off the jail).
          if (Math.abs(o.x) < inX * 0.5 && Math.abs(o.z) < inZ * 0.5) cut = true;
        }
        // Down the line of sight from the camera through its body to the height of a dice's top.
        const k = (eye.y - 0.5) / (eye.y - y);
        const gx = eye.x + (o.x - eye.x) * k;
        const gz = eye.z + (o.z - eye.z) * k;
        const r = BODY * OWL.scale * o.size * k;
        for (let i = 0; i < xs.length; i++) {
          for (let j = 0; j < zs.length; j++) {
            const at = i * zs.length + j;
            if (Math.hypot(xs[i] - gx, zs[j] - gz) < r) {
              over[at] += dt;
              longest = Math.max(longest, over[at]);
            } else over[at] = 0;
          }
        }
        // The jail: its body (a fiftieth of the screen from its middle) is never on the people in it. It passes to one side of them, or below their feet.
        v.set(o.x, y, o.z).project(camera);
        const clear = Math.abs(v.x) > jailX + 0.06 || v.y < jailLow - 0.03;
        assert(clear, `flight ${n} crosses the jail at ${q.toFixed(2)}s (${v.x.toFixed(2)}, ${v.y.toFixed(2)}; the jail is inside ${jailX.toFixed(2)} and above ${jailLow.toFixed(2)})`);
      }
      if (cut) crossed++;
    }
    note(`${WHAT.name}: the owl's body is over any one place a dice can lie for ${longest.toFixed(2)}s at the longest; over the blanket it is never lower than ${lowest.toFixed(2)}; ${crossed} flights of ${FLIGHTS} cut across the board`);
    assert(longest <= 0.5, `the owl is between the camera and a dice for ${longest.toFixed(2)}s`);
    assert(lowest >= TUNING.tray.wallHeight + 0.6, `over the blanket it comes down to ${lowest.toFixed(2)}: the fence is ${TUNING.tray.wallHeight}`);
    assert(crossed >= FLIGHTS * 0.25 && crossed <= FLIGHTS * 0.8, `${crossed} flights of ${FLIGHTS} cut across the board: it should do both, across and round`);
    // The corners of the sky it goes round are over the fence and what is under it, not out over the middle; and nothing it casts lies on the blanket.
    for (const [x, z] of OWL_SKY) assert(Math.abs(x) >= inX - 0.35 && Math.abs(z) < inZ && Math.abs(z) > inZ * 0.55, `a corner of its sky at (${x}, ${z}) is out over the board, or off it`);
    for (const g of OWL_GATES) assert(g[1] >= TUNING.tray.wallHeight + 1, 'a way in or out of a perch is down at the fence');
    assert(!/castShadow/.test(life), 'something in the life casts a shadow');
  });

  test('the raccoon trots its round most of the time, and raids the table now and then', () => {
    const cycle = RACCOON.moving + RACCOON.sniffing;
    assertEqual(RACCOON_ROUNDS_SECONDS, RAID.rounds * cycle, 'how long it trots between raids');
    assert(Math.abs(RACCOON_PERIOD - (RACCOON_ROUNDS_SECONDS + RAID_SECONDS)) < 1e-9, 'the raid is not fitted between two rounds');
    assert(RAID.rounds >= 2 && RACCOON_ROUNDS_SECONDS >= RAID_SECONDS * 1.9, 'it raids more than it trots');
    assert(RACCOON_ROUNDS_SECONDS >= 45 && RACCOON_ROUNDS_SECONDS <= 110, 'the first raid is at once, or after most battles are over');
    // On its round it is where it always was.
    const p = new THREE.Vector3();
    for (let t = 0; t < RACCOON_ROUNDS_SECONDS; t += 0.37) {
      const o = raccoonPose(t);
      const heading = raccoonAt(raccoonLap(t), p);
      assert(!o.raiding && !o.away && o.carrying === -1 && o.x === p.x && o.z === p.z && o.y === GROUND && o.heading === heading && o.sniff === raccoonSniff(t), `at ${t.toFixed(2)}s it has left its round`);
      assertEqual(raidTime(t), -1, 'a raid in the middle of a round');
    }
    assert(raccoonPose(3) === RACCOON_POSE, 'a pose is made anew each time it is asked for');
    assertEqual(raidNumber(10), -1, 'a raid before the first');
    assertEqual(raidNumber(RACCOON_ROUNDS_SECONDS + 1), 0, 'the first raid');
    assertEqual(raidNumber(RACCOON_PERIOD + 10), 0, 'the raid last made, during the next rounds');
    // The table is where the theme puts it, and the hot dogs are on it, clear of where it lands.
    const table = ARENA_THEMES[id].props.find((q) => q.kind === 'picnicTable')!;
    assert(table.x === TABLE.x && table.z === TABLE.z && (table.scale ?? 1) === 1, 'the table has moved from under the raid');
    for (let i = 0; i < FOOD.count; i++) {
      assert(Math.abs(foodX(i) - TABLE.x) + FOOD.width / 2 < TABLE.width / 2, `hot dog ${i} is off the side of the table`);
      if (i > 0) assert(foodX(i) - foodX(i - 1) >= FOOD.width + 0.01, 'two hot dogs lie in each other');
    }
    assert(FOOD.z - FOOD.length / 2 > RAID.onZ + RAID.reach + RACCOON_SIZE.nose - 0.06, 'it lands with its nose in the hot dogs');
    assert(Math.abs(FOOD.z - FOOD.length / 2 - (RAID.onZ + RAID.reach + RACCOON_SIZE.nose)) < 0.08, 'stretched out, its mouth is not at the hot dogs');
    assert(FOOD.count >= 3 && points(FOOD.length) >= 14 && points(FOOD.width) >= 6, `a hot dog is ${points(FOOD.length).toFixed(0)} points long: too small to see go`);
    const dog = fuse(hotDogParts());
    dog.computeBoundingBox();
    assert(Math.abs(dog.boundingBox!.max.z - dog.boundingBox!.min.z - FOOD.length) < 0.02 && dog.boundingBox!.max.x - dog.boundingBox!.min.x <= FOOD.width + 0.01, 'a hot dog is not the size the sums say');
    dog.dispose();
    for (const [name, c] of Object.entries(FACES)) for (const mine of ['#e2b46c', '#8a4a30']) assert(apart(hex(mine), hex(c)) > 25, `a hot dog is the ${name} face's colour`);
    assert(/c: '#e2b46c'/.test(life) && /c: '#8a4a30'/.test(life), 'the hot dog is not the colours checked here');
  });

  test('the raid: it crouches, jumps onto the table, takes a hot dog, jumps down, runs off the screen, is gone about twenty seconds and trots back with nothing', () => {
    const p = new THREE.Vector3();
    const t0 = RACCOON_ROUNDS_SECONDS;
    // It starts and ends as a round starts, so the round and the raid join.
    const heading0 = raccoonAt(0, p);
    for (const t of [t0, t0 + RAID_SECONDS - 1e-6]) {
      const o = raccoonPose(t);
      assert(Math.hypot(o.x - p.x, o.z - p.z) < 1e-3 && Math.abs(o.heading - heading0) < 1e-3 && o.y === GROUND, `the raid does not join the round at ${t.toFixed(2)}s`);
    }
    const dt = 0.01;
    let o = raccoonPose(t0);
    let px = o.x, py = o.y, pz = o.z, ph = o.heading, away = false;
    let crouched = 0, leapt = 0, highest = -9, onTable = 0, awayFor = 0, grabbedAt = -1, lowNose = 0, fastest = 0;
    const camera = cameras[0].camera;
    for (let q = dt; q < RAID_SECONDS; q += dt) {
      o = raccoonPose(t0 + q);
      assert(o.raiding, 'it is not raiding in the raid');
      if (o.away) awayFor += dt;
      if (o.away !== away) {
        // Going and coming, all of it is past the side of the screen: nose, tail and all.
        for (const reachOut of [-RACCOON_SIZE.length, RACCOON_SIZE.length]) {
          for (const cam of cameras) {
            const r = new THREE.Vector3((away ? o.x : px) + reachOut, GROUND, away ? o.z : pz).project(cam.camera);
            assert(r.x < -1.02, `${cam.label}: it ${away ? 'appears' : 'vanishes'} where a phone can see it (${r.x.toFixed(2)})`);
          }
        }
      } else if (!o.away) {
        const step = Math.hypot(o.x - px, o.y - py, o.z - pz);
        assert(step < 0.035, `it jumps ${step.toFixed(3)} at ${q.toFixed(2)}s of the raid`);
        if (o.y === GROUND && py === GROUND && o.carrying >= 0) fastest = Math.max(fastest, step / dt);
        assert(Math.abs(o.heading - ph) < 0.06, `it spins at ${q.toFixed(2)}s of the raid`);
      }
      // Up in the air only in a jump, and a crouch comes before each jump.
      if (o.leap > 0.5 && o.y > GROUND + 0.05) leapt += dt;
      crouched = Math.max(crouched, o.crouch);
      highest = Math.max(highest, o.y);
      if (o.y === TABLE.top && !o.away) {
        onTable += dt;
        assert(Math.abs(o.x - TABLE.x) < TABLE.width / 2 - 0.1 && Math.abs(o.z - TABLE.z) < TABLE.length / 2, 'it stands on the table off the table');
        // Its tail does not go into the fence when it turns round.
        const tail = o.x - Math.sin(o.heading) * (0.24 + 0.34 * Math.cos(o.curl * 1.15));
        assert(tail < -outX - 0.02, `its tail is in the fence at ${q.toFixed(2)}s (${tail.toFixed(2)})`);
      }
      if (o.carrying >= 0 && grabbedAt < 0) grabbedAt = q;
      if (q < RAID_GRAB && q > RAID_GRAB - 0.3) lowNose = Math.max(lowNose, o.pitch);
      // While a phone can see it and it is not leaving, it is inside the frame like everything else.
      if (!o.away && q < RAID_GRAB + 1.2) {
        const r = reach(camera, o.x - RACCOON_SIZE.width / 2, o.y + RACCOON_SIZE.height, o.z);
        assert(r.x <= 0.93, `it leaves the frame at ${q.toFixed(2)}s of the raid`);
      }
      px = o.x; py = o.y; pz = o.z; ph = o.heading; away = o.away;
    }
    assert(crouched > 0.95, 'it never crouches to jump');
    assert(leapt > 0.5 && leapt < 1.4, `it is in the air for ${leapt.toFixed(2)}s`);
    assert(highest > TABLE.top + 0.15, 'its jump does not clear the table');
    assert(onTable > 2 && onTable < 5, `it is on the table for ${onTable.toFixed(1)}s`);
    assert(Math.abs(grabbedAt - RAID_GRAB) < 0.02, 'it has the hot dog before or after its mouth closes on it');
    assert(lowNose > 0.2, 'it does not put its head down to take it');
    assert(Math.abs(awayFor - RAID.away) < 0.1 && RAID.away >= 18 && RAID.away <= 23, `it is away for ${awayFor.toFixed(1)}s`);
    assert(Math.abs(RAID_BACK - RAID_GONE - RAID.away) < 1e-9, 'the sums of its time away');
    assert(fastest > 1.4 && fastest < 3, `it scurries off at ${fastest.toFixed(1)} units a second`);
    // Coming back it has nothing.
    for (let q = RAID_BACK; q < RAID_SECONDS; q += 0.05) assertEqual(raccoonPose(t0 + q).carrying, -1, 'it comes back with the hot dog');
    note(`${WHAT.name}: a raid is ${RAID_SECONDS.toFixed(1)}s (${RAID_GONE.toFixed(1)} to be gone, ${RAID.away} away, ${RAID.back} back), one every ${RACCOON_PERIOD.toFixed(0)}s`);
    assert(/g\.visible = !o\.away/.test(life), 'the life draws it while it is away');
  });

  test('the hot dog it takes is gone from the table from that moment, a different one each raid, and the table is laid again only while it is away', () => {
    for (let i = 0; i < FOOD.count; i++) assert(foodOnTable(i, 0) && foodOnTable(i, RACCOON_ROUNDS_SECONDS + RAID_GRAB - 0.01), `hot dog ${i} is missing before anything took it`);
    const took = new Set<number>();
    for (let n = 0; n < FOOD.count; n++) {
      const t0 = n * RACCOON_PERIOD + RACCOON_ROUNDS_SECONDS;
      const mine = raidFood(n);
      assert(!took.has(mine), `raid ${n} takes the one raid ${n - 1} took`);
      took.add(mine);
      assert(foodOnTable(mine, t0 + RAID_GRAB - 0.001), `raid ${n}: the one it wants is not there to take`);
      assert(!foodOnTable(mine, t0 + RAID_GRAB + 1e-6), `raid ${n}: it has it in its mouth and it is still on the table`);
      assertEqual(raccoonPose(t0 + RAID_GRAB + 1e-6).carrying, mine, `raid ${n}: what is in its mouth`);
      assertEqual(raccoonPose(t0 + RAID_GONE - 0.01).carrying, mine, `raid ${n}: what it runs off with`);
    }
    assertEqual(took.size, FOOD.count, 'how many different ones it takes before the table is laid again');
    // Walk three whole turns: the number on the table only ever goes down while a phone can see the raccoon; it goes up only while it is away.
    let last: number = FOOD.count;
    let laid = 0;
    let least: number = FOOD.count;
    for (let t = 0; t < RACCOON_PERIOD * FOOD.count * 2; t += 0.05) {
      const o = raccoonPose(t);
      let count = 0;
      for (let i = 0; i < FOOD.count; i++) {
        const on = foodOnTable(i, t);
        if (on) count++;
        assert(!(on && o.carrying === i), `hot dog ${i} is on the table and in its mouth at ${t.toFixed(2)}s`);
      }
      if (count > last) {
        laid++;
        assert(o.away, `the table is laid again at ${t.toFixed(2)}s with the raccoon in sight`);
        const q = raidTime(t);
        assert(q > RAID_GONE + 5 && q < RAID_BACK - 4, `the table is laid again ${(q - RAID_GONE).toFixed(1)}s after it went: as it goes, or as it comes back`);
        assertEqual(count, FOOD.count, 'how many are put out');
      }
      if (count < last) assertEqual(last - count, 1, 'how many go at once');
      least = Math.min(least, count);
      last = count;
    }
    assertEqual(laid, 2, 'how many times the table is laid again in six raids');
    assertEqual(least, 0, 'the fewest that are ever left');
    assert(/foodOnTable\(i, t\) \? 1 : 0\.0001/.test(life), 'the life does not take the hot dog off the table');
  });
});

suite(`${WHAT.name} · the camp`, () => {
  const theme = ARENA_THEMES[id];

  test('the fence goes round all four walls, stays on them, and has a lantern on every other post', () => {
    const seen = { left: 0, right: 0, far: 0, near: 0 };
    const { solid, lit } = fenceParts();
    for (const part of solid) {
      const [x, , z] = part.p ?? [0, 0, 0];
      if (x < -inX) seen.left++;
      else if (x > inX) seen.right++;
      else if (z < -inZ) seen.far++;
      else if (z > inZ) seen.near++;
      assert(Math.abs(x) - inX > -0.012 || Math.abs(z) - inZ > -0.012, `a piece of the fence at (${x.toFixed(2)}, ${z.toFixed(2)}) is inside the tray`);
      assert(Math.abs(x) < outX + 0.3 && Math.abs(z) < outZ + 0.3, 'a piece of the fence is out in the strip');
      part.g.dispose();
    }
    assertEqual(seen.left, seen.right, 'the two long walls are not built alike');
    assert(seen.far > 40 && seen.near > 40, 'an end wall has no fence');
    const posts = postSpots();
    const count = (run: number, lamp?: boolean) => posts.filter((p) => p.run === run && (lamp === undefined || p.lamp === lamp)).length;
    assertEqual(count(0), count(1), 'the long walls have different numbers of posts');
    assertEqual(count(2), count(3), 'the end walls have different numbers of posts');
    assertEqual(count(0, true), count(1, true), 'the long walls have different numbers of lanterns');
    for (const run of [0, 1, 2, 3]) assert(count(run, true) >= 1 && count(run, false) >= 1, `wall ${run} has no lantern, or nothing but lanterns`);
    for (const { p } of posts) {
      const onLong = Math.abs(Math.abs(p[0]) - (inX + outX) / 2) < 0.01;
      const onShort = Math.abs(Math.abs(p[2]) - (inZ + outZ) / 2) < 0.01;
      assert(onLong || onShort, 'a post is not on the middle of the wall top');
    }
    // Every lantern has glass that is lit, and the lit glass is in its own unlit draw call.
    assertEqual(lit.length, posts.filter((p) => p.lamp).length * 2, 'the lit pieces and the lanterns do not match');
    for (const part of lit) part.g.dispose();
    note(`the fence is ${solid.length} pieces in one draw call, and ${lit.length} lit ones in one more`);
  });

  test('the tents are a ridge tent and a dome tent, both lit, and neither overhangs the tray', () => {
    for (const [name, tent] of [['ridge', ridgeTentParts()], ['dome', domeTentParts()]] as const) {
      assert(tent.lit.length >= 2, `the ${name} tent is dark`);
      const g = fuse([...tent.solid, ...tent.lit]);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      // Drawn about the far corner of the wall, which is a quarter of a unit outside the tray's inner faces.
      assert(b.max.z < 0.6 && b.min.z > -0.6 && b.max.x < 0.6 && b.min.x > -0.6, `the ${name} tent is ${(b.max.x - b.min.x).toFixed(2)} by ${(b.max.z - b.min.z).toFixed(2)}`);
      assert(b.max.x - b.min.x >= 0.7, `the ${name} tent is too small to read`);
      assert(b.max.y < TUNING.tray.wallHeight + 0.75, `the ${name} tent is ${b.max.y.toFixed(2)} tall`);
      g.dispose();
    }
  });

  test('the lake that is drawn is the lake the canoe and the props are kept to, and its shore is where a phone shows it', () => {
    const board = readFileSync('src/arena/campsiteBoard.tsx', 'utf8');
    const place = readFileSync('src/arena/campsitePlace.ts', 'utf8');
    // The same numbers, in the same order, in the shader and in shoreZ.
    const numbers = (src: string, from: string) => {
      const at = src.indexOf(from);
      const line = src.slice(at, src.indexOf(';', src.indexOf('return', at)));
      return (line.match(/-?\d+\.\d+/g) ?? []).map(Number);
    };
    const drawn = numbers(board, 'float shoreZ(float x)');
    const kept = numbers(place, 'export function shoreZ(x: number)');
    assert(drawn.length >= 10, 'the shader has no shore of its own');
    assertEqual(drawn.filter((n) => n !== 1).join(','), kept.filter((n) => n !== 1).join(','), 'the shore in the shader and the shore in campsitePlace.ts');
    // Behind the van the water lies straight across; on the right it comes round beside the van; on the left is dry land.
    assert(shoreZ(0) < -6.7 - 0.1 && shoreZ(0) > -8, 'the lake is not beyond the van');
    assert(shoreZ(3.6) > -6.2 && shoreZ(3.6) < -outZ - SAND, 'there is no bay on the right, or it reaches the fence');
    assert(shoreZ(-3.6) < -9.2, 'the point on the left is under water');
    for (const s of STRINGS) {
      for (const end of [s.from, s.to]) assert(Math.abs(end[0]) > outX + 0.1 || Math.abs(end[2]) > outZ, 'a string of bulbs is tied over the tray');
    }
    const strings = stringParts();
    assertEqual(strings.lit.length, STRINGS.reduce((n, s) => n + s.bulbs, 0), 'how many bulbs are lit');
    for (const part of [...strings.solid, ...strings.lit]) part.g.dispose();
  });

  test('what lies on the forest floor is small, on the ground, and nowhere something stands or moves', () => {
    const parts = floorParts(theme.props);
    assert(parts.length > 150, `only ${parts.length} pieces on the forest floor`);
    const g = fuse(parts);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    assert(b.max.y < 0.15, `something on the forest floor is ${b.max.y.toFixed(2)} tall`);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i += 7) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      assert(Math.abs(x) > outX + 0.05 || Math.abs(z) > outZ + 0.05, 'something on the forest floor is under the fence');
      assert(z > shoreZ(x) + SAND - 0.2, 'something on the forest floor is on the sand or in the lake');
    }
    g.dispose();
    // A pine reads as a pine from above: five tiers, each smaller than the one under it.
    const pine = pineParts(3);
    assert(pine.length >= 7, 'a pine has lost its tiers');
    for (const part of pine) part.g.dispose();
  });

  test('the floor is a dark plaid blanket: quiet under the dice, a hem and a fringe round it, a pine tree sewn in the middle', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number, r = 1) => {
      // The mean of a small patch, so one thread does not decide it.
      const c = [0, 0, 0];
      const n = (2 * r + 1) ** 2;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / n;
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // The whole field, well inside the hem and clear of the patch: every bit of it is dark, far from an ivory dice
    // and far from all six face colours. Thread by thread, not on the average.
    let palest = 0;
    let nearest = 999;
    let nearestFace = 999;
    let threads = 0;
    let count = 0;
    for (let y = 22; y < 80; y++) {
      for (let x = 20; x < 93; x++) {
        const c = [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
        palest = Math.max(palest, sum(c));
        const d = apart(c, IVORY);
        nearest = Math.min(nearest, d);
        count++;
        if (d < 45) threads++;
        for (const face of Object.values(FACES)) nearestFace = Math.min(nearestFace, apart(c, hex(face)));
      }
    }
    note(`the plaid at its palest thread is ${nearest.toFixed(0)} from an ivory dice in Lab, and ${nearestFace.toFixed(0)} from the nearest face colour`);
    assert(nearest >= 45 && threads === 0, `a thread of the plaid is only ${nearest.toFixed(0)} from an ivory dice (${count} looked at)`);
    assert(nearestFace >= 45, `a thread of the plaid is only ${nearestFace.toFixed(0)} from a face colour`);
    assert(palest < 480, `a thread of the plaid is pale (${palest})`);
    // The same square of the sett is the same colour wherever it comes: the cloth is even, not blotchy.
    const green = [at(56 - 24, 102 - 24), at(56 + 24, 102 - 24), at(56 - 24, 102 - 50), at(56 + 24, 102 - 50)];
    for (const c of green) {
      assert(apart(c, IVORY) >= 45, `a green square is only ${apart(c, IVORY).toFixed(0)} from an ivory dice`);
      assert(c[1] > c[0] + 25 && c[1] > c[2] + 8, `a green square is not green: ${c.map(Math.round)}`);
      assert(Math.abs(sum(c) - sum(green[0])) < 14, 'the green squares differ');
      assert(apart(c, hex(FACES.Green)) > 50, 'the green of the plaid is too near the Green face');
    }
    const navy = [at(56 - 15, 102 - 15), at(56 + 15, 102 - 15), at(56 - 15, 102 - 41), at(56 + 15, 102 - 41)];
    for (const c of navy) {
      assert(apart(c, IVORY) >= 45, `a navy square is only ${apart(c, IVORY).toFixed(0)} from an ivory dice`);
      assert(c[2] > c[0] + 25 && c[2] > c[1], `a navy square is not navy: ${c.map(Math.round)}`);
      assert(Math.abs(sum(c) - sum(navy[0])) < 14, 'the navy squares differ');
      assert(apart(c, hex(FACES.Blue)) > 50, 'the navy of the plaid is too near the Blue face');
    }
    // The two are close in value: a quiet check, not a chessboard.
    assert(Math.abs(sum(green[0]) - sum(navy[0])) < 70, 'the plaid is too strong');
    // The patch in the middle (y 102): navy, with the cream tree on it, its trunk toward the player.
    const tree = at(56, 102 + 4);
    const patch = at(56 + 12, 102 + 9);
    assert(sum(tree) > sum(patch) + 250, `no tree on the patch: ${tree.map(Math.round)} on ${patch.map(Math.round)}`);
    assert(sum(at(56, 102 - 9, 0)) > sum(patch) + 120, 'the tree has no trunk');
    assert(patch[2] > patch[1] && sum(patch) < 260, `the patch is not navy: ${patch.map(Math.round)}`);
    // The hem along the side, with its cream stitch; and the fringe at the near end, cream tassels on dark earth.
    let stitch = 0;
    for (let y = 56; y < 64; y++) for (let x = 10; x < 18; x++) stitch = Math.max(stitch, sum(at(x, y, 0)));
    assert(stitch > 430, `no cream stitch along the hem (${stitch})`);
    let tassel = 0;
    let gap = 999;
    for (let x = 30; x < 80; x++) {
      tassel = Math.max(tassel, sum(at(x, 13, 0)));
      gap = Math.min(gap, sum(at(x, 13, 0)));
    }
    assert(tassel > 520 && gap < 330, `no fringe at the end: ${tassel} and ${gap}`);
  });

  test('the ground outside is a forest floor, moss and needles, deep and even, and not the Green face', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    let lo = 765;
    let hi = 0;
    let mossy = 0;
    for (let i = 0; i < px.length; i += 3) {
      const c = [px[i], px[i + 1], px[i + 2]];
      lo = Math.min(lo, c[0] + c[1] + c[2]);
      hi = Math.max(hi, c[0] + c[1] + c[2]);
      if (c[1] > c[0] + 15) mossy++;
      assert(apart(c, hex(FACES.Green)) > 40, 'the moss is the Green face');
    }
    assert(mossy / (px.length / 3) > 0.45, 'the ground is not mostly moss');
    assert(hi - lo < 190 && hi < 470, `the ground has light patches in it (${lo} to ${hi})`);
  });

  test('the campfire has its flame and its marshmallows on top, and the fishing hole is stones round real water', () => {
    const fire = buildMound(theme.look.mound);
    const crown = fire.group.children.filter((o) => o.userData.hazard?.crown);
    assert(crown.length >= 7, 'the flame, the sticks or the smoke are missing from the top of the fire');
    assert(fire.group.children.length - crown.length >= 3, 'the fire has no hearth, stones or logs');
    assert(fire.live.length >= 2, 'the fire does not smoke');
    fire.dispose();
    const hole = buildPit(theme.look.pit);
    assertEqual(hole.live.length, 0, 'the fishing hole has a shader in it: its water is the real water');
    assert(hole.group.children.filter((o) => o.userData.hazard?.float).length >= 4, 'no float, trout or lily pads on the water');
    assert(hole.group.children.length >= 10, 'the fishing hole is a bare ring of stones');
    hole.dispose();
  });

  test('the van has a roof that pops up, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  camperVan: {'));
    assert(/k\.in\('poptop'/.test(design.slice(0, 7000)), 'the van has no pop-top of its own to move');
    const png = readFileSync('assets/arenas/campsite.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/campsite: require\('\.\.\/\.\.\/assets\/arenas\/campsite\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });
});
