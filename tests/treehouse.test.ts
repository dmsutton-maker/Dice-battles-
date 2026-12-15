import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { bucketParts, bulbSpots, crownLeaves, leafGeometry, PORCH, propRoom, railingParts } from '../src/arena/treehouseBoard';
import { bluebirdBody, bluebirdWing, FALLING, fallColumn, smallWing, squirrelBody, squirrelTail } from '../src/arena/treehouseLife';
import { birdParts } from '../src/arena/treehouseBoard';
import {
  BIRD, birdAcross, birdAt, birdFlies, BUCKET, bucketUp, bucketY, bucketZ, COIL, HOUSE, houseTurn, jit as placeJit, LANE_POINTS, lineY, SMALL_BIRD, SMALL_BIRDS,
  smallBirdAt, smallBirdFlies, smallBirdLeaves, smallBirdReturns, smallBirdWings, SQUIRREL, squirrelAlong, squirrelGo, squirrelHeading, squirrelLift, squirrelPitch,
  squirrelReach, squirrelRuns, squirrelStride, squirrelTailAngle, squirrelZ,
  SWING, swingAngle,
} from '../src/arena/treehousePlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Treehouse's own tests (a coin-shop battlefield, 14 Dec 2026), from
  the season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.
*/
const WHAT = {
  id: 'treehouse',
  name: 'Treehouse',
  price: 3850,
  structure: 'plankRailing',
  jail: 'clubCubby',
  mound: 'cushionPile',
  pit: 'ladderHatch',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'trapdoor', mound: 'cushion pile', sink: 'Whoops! A dice fell through the trapdoor!' },
  blurb: 'A clubhouse hideout high in the leaves.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/treehouseLife.tsx',
  lifeComponent: 'TreehouseLife',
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
const WH = TUNING.tray.wallHeight;

const cameras = ([['iPhone 15', 393 / 852, 393], ['iPhone SE', 375 / 667, 375]] as const).map(([label, aspect, width]) => {
  const camera = new THREE.PerspectiveCamera();
  fitCamera(camera, aspect);
  return { label, camera, width };
});
/** How far toward the edge of the frame a world point is: 1 is the edge. */
const reach = (camera: THREE.PerspectiveCamera, x: number, y: number, z: number) => {
  const ndc = new THREE.Vector3(x, y, z).project(camera);
  return { x: Math.abs(ndc.x), y: Math.abs(ndc.y) };
};
/** How many points across an iPhone 15's screen a length lying along z at (x, y, z) is. */
const pointsLong = (x: number, y: number, z: number, length: number) => {
  const { camera } = cameras[0];
  const a = new THREE.Vector3(x, y, z - length / 2).project(camera);
  const b = new THREE.Vector3(x, y, z + length / 2).project(camera);
  return Math.hypot(((a.x - b.x) * 393) / 2, ((a.y - b.y) * 852) / 2);
};
const pointsWide = (x: number, y: number, z: number, width: number) => {
  const { camera } = cameras[0];
  const a = new THREE.Vector3(x - width / 2, y, z).project(camera);
  const b = new THREE.Vector3(x + width / 2, y, z).project(camera);
  return Math.abs(((a.x - b.x) * 393) / 2);
};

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
    assert(WHAT.price > ARENA_PRICES.glade! && WHAT.price < ARENA_PRICES.city!, 'it is not in the upper middle of the shelf');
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
    assert(!/^[aeiou]/i.test(t.look.words.pit) && !/^[aeiou]/i.test(t.look.words.mound), 'a hazard word starts with a vowel');
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
    assert(!/\bdie\b/i.test(WHAT.blurb), 'the blurb says "die"');
  });

  test('what stands in the tree stands clear of the deck, the cubby, the porch and whatever moves', () => {
    for (const p of ARENA_THEMES[id].props) {
      const where = `a ${p.kind} at (${p.x}, ${p.z})`;
      const beyond = p.z <= BIRD.z + 0.01;
      const strip = Math.abs(p.x) >= 3.25 && Math.abs(p.x) <= 3.7 && Math.abs(p.z) < outZ;
      assert(beyond || strip, `${where} is neither in a strip beside a long wall nor beyond the cubby`);
      // Not where the squirrel runs, and not under the bucket.
      if (p.x > 0 && strip) {
        assert(p.z < SQUIRREL.zFar - SQUIRREL.length / 2 - 0.3 || p.z > SQUIRREL.zNear + SQUIRREL.length / 2 + 0.6, `${where} is on the squirrel's run`);
      }
      // Nowhere along the bucket's haul line, pulley to stake.
      const onLine = p.x < 0 && Math.abs(p.z) < outZ && p.z > BUCKET.zPulley - BUCKET.radius - 0.5 && p.z < BUCKET.zStake + 0.5;
      assert(!onLine, `${where} is under the bucket's line`);
      // Nothing tall at the near end, where a phone shows least: a bird house on its post would be cut in half.
      if (p.z > 0) assert(p.kind !== 'birdHouse' && p.kind !== 'tireSwing', `${where} is too tall for the near end of a strip`);
    }
    // The bluebird's two perches are the two bird houses just beyond the cubby.
    const houses = ARENA_THEMES[id].props.filter((p) => p.kind === 'birdHouse' && p.z === BIRD.z).map((p) => p.x).sort((a, b) => a - b);
    assertEqual(houses.join(), [BIRD.xLeft, BIRD.xRight].join(), 'the bird houses the bluebird sits on');
    for (const p of ARENA_THEMES[id].props) {
      if (p.kind === 'birdHouse' && p.z === BIRD.z) assertEqual(p.scale ?? 1, 1, 'a perch is not the height the bird flies to');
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
    for (const file of [WHAT.lifeFile, 'src/arena/treehouseBoard.tsx', 'src/arena/treehousePlace.ts']) {
      const src = code(file);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // Everything a tick places is placed before the first frame too.
    const ticks = (life.match(/useSceneryTick\(tick\)/g) ?? []).length;
    const first = (life.match(/tick\(0\)/g) ?? []).length;
    assert(ticks >= 4 && first >= ticks, `${ticks} things tick and ${first} are put in place first`);
  });

  test('every texture it builds goes through the app-wide cache', () => {
    for (const file of [WHAT.lifeFile, 'src/arena/treehouseBoard.tsx']) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('everything that moves is off the tray and inside both phone frames, with room to spare on an iPhone 15', () => {
    for (const [x, , z, half] of LANE_POINTS) {
      assert(Math.abs(x) - half > outX || Math.abs(z) > outZ + 0.5, `(${x}, ${z}) is over the tray or the wall`);
    }
    for (const { label, camera } of cameras) {
      let worst = 0;
      for (const [x, y, z, half] of LANE_POINTS) {
        for (const s of [-1, 1]) {
          const r = reach(camera, x + s * half, y, z);
          worst = Math.max(worst, r.x);
          assert(r.y <= 0.9, `${label}: (${x}, ${y}, ${z}) is ${(r.y * 100).toFixed(0)}% of the way up the screen`);
        }
      }
      note(`${WHAT.name}, ${label}: what moves reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      // 0.93 until the review of 14 Dec 2026, which found the squirrel and the swing sitting right on it.
      assert(worst <= (label === 'iPhone 15' ? 0.91 : 1), `${label}: the life comes within ${(worst * 100).toFixed(0)}% of the frame's edge`);
    }
  });

  test('the squirrel runs its bough nose first, there and back, on a timer, and is big enough to be a squirrel', () => {
    assertEqual(squirrelAlong(0), 0, 'where it is in the first frame');
    assert(!squirrelRuns(0), 'it is already running in the first frame');
    let ran = 0;
    let sat = 0;
    const dt = 0.05;
    for (let t = 0; t < SQUIRREL.period; t += dt) {
      const z0 = squirrelZ(t);
      const z1 = squirrelZ(t + dt);
      assert(z0 <= SQUIRREL.zNear + 1e-9 && z0 >= SQUIRREL.zFar - 1e-9, 'it leaves its bough');
      const speed = Math.abs(z1 - z0) / dt;
      assert(speed < 1.4, `it runs at ${speed.toFixed(2)} a second, too fast for a board drawn 20 times a second`);
      const heading = squirrelHeading(t);
      if (speed > 0.02) {
        ran += dt;
        // A thing whose nose is its own +z, turned by `heading`, points along cos(heading) in z.
        const dot = Math.cos(heading) * Math.sign(z1 - z0);
        assert(dot > 0.995, `at ${t.toFixed(2)}s it runs ${dot.toFixed(2)} off the way it faces`);
        assert(squirrelRuns(t) || squirrelRuns(t + dt), 'it moves while it is said to sit');
      } else sat += dt;
      // It turns round on the spot, never in a jump.
      assert(Math.abs(squirrelHeading(t + dt) - heading) < 0.3 || Math.abs(Math.abs(squirrelHeading(t + dt) - heading) - Math.PI * 2) < 0.3, `it spins round at ${t.toFixed(2)}s`);
    }
    assert(ran > 8 && sat > 8, `it runs for ${ran.toFixed(0)}s and sits for ${sat.toFixed(0)}s`);
    // The bough is outside the railing, and its top is below the railing's.
    assert(SQUIRREL.x - SQUIRREL.width / 2 > outX + 0.25, 'the squirrel is against the wall');
    assert(SQUIRREL.y < WH - 0.5, 'its bough is as high as the railing');
    // What is built is the size the sums are done with.
    const g = fuse([...squirrelBody(), ...squirrelTail().map((p) => ({ ...p, p: [p.p![0], p.p![1] + 0.1, p.p![2] - 0.18] as [number, number, number] }))]);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    const k = SQUIRREL.scale;
    assert((b.max.z - b.min.z) * k <= SQUIRREL.length + 0.01, `it is ${((b.max.z - b.min.z) * k).toFixed(3)} long, over ${SQUIRREL.length}`);
    assert((b.max.x - b.min.x) * k <= SQUIRREL.width + 0.01, `it is ${((b.max.x - b.min.x) * k).toFixed(3)} wide, over ${SQUIRREL.width}`);
    assert(b.max.y * k <= SQUIRREL.height + 0.01 && b.min.y >= -0.001, `it is ${(b.max.y * k).toFixed(3)} tall, over ${SQUIRREL.height}`);
    assert(b.max.z > 0.3 && b.min.z < -0.3, 'it is not built nose to +z');
    const points = pointsLong(SQUIRREL.x, SQUIRREL.y, (SQUIRREL.zNear + SQUIRREL.zFar) / 2, (b.max.z - b.min.z) * k);
    note(`the squirrel is ${points.toFixed(0)} points long on an iPhone 15`);
    assert(points >= 35, `the squirrel is ${points.toFixed(0)} points long`);
    g.dispose();
    // Russet, not a face colour.
    for (const [name, face] of Object.entries(FACES)) assert(apart(hex('#b0633a'), hex(face)) > 30, `the squirrel could be taken for the ${name} face`);
  });

  test('the squirrel moves in one piece: nothing about it switches on or off, its bounds keep pace with the bough, and its tail follows', () => {
    // David, 15 Dec 2026: "make the squirrel's animation more fluid". Its tail and its back used to snap between two
    // poses the frame it set off and the frame it stopped, and it bounced on the spot at full height at no speed.
    const dt = 0.05;
    let highest = 0;
    let lowestTail = 0;
    for (let t = 0; t < SQUIRREL.period * 2; t += dt) {
      const now = { lift: squirrelLift(t), pitch: squirrelPitch(t), reach: squirrelReach(t), tail: squirrelTailAngle(t), go: squirrelGo(t), heading: squirrelHeading(t) };
      const next = { lift: squirrelLift(t + dt), pitch: squirrelPitch(t + dt), reach: squirrelReach(t + dt), tail: squirrelTailAngle(t + dt), go: squirrelGo(t + dt) };
      // A twentieth of a second on, nothing has moved more than a small part of how far it ever moves.
      assert(Math.abs(next.lift - now.lift) < SQUIRREL.hop * 0.45, `it pops ${(next.lift - now.lift).toFixed(3)} up at ${t.toFixed(2)}s`);
      assert(Math.abs(next.pitch - now.pitch) < 0.085, `its back snaps ${(next.pitch - now.pitch).toFixed(3)} at ${t.toFixed(2)}s`);
      assert(Math.abs(next.reach - now.reach) < 0.06, `it stretches in a jump at ${t.toFixed(2)}s`);
      assert(Math.abs(next.tail - now.tail) < 0.1, `its tail snaps ${(next.tail - now.tail).toFixed(3)} at ${t.toFixed(2)}s`);
      assert(Math.abs(next.go - now.go) < 0.12, `it is running all at once at ${t.toFixed(2)}s`);
      assert(now.go >= 0 && now.go <= 1 && now.lift >= -1e-9 && now.lift <= SQUIRREL.hop + SQUIRREL.turnHop + 1e-9, 'something is out of range');
      assert(now.reach > 1 - SQUIRREL.stretch - 1e-9 && now.reach < 1 + SQUIRREL.stretch + 1e-9, 'it stretches too far');
      // Sitting still, it is not bounding, rocking or stretched; it only flicks its tail and, turning, hops.
      const z0 = squirrelZ(t);
      const still = Math.abs(squirrelZ(t + dt) - z0) < 1e-9 && Math.abs(z0 - squirrelZ(t - dt)) < 1e-9;
      if (still) {
        assertEqual(now.go, 0, `how much it is running while it sits at ${t.toFixed(2)}s`);
        assertEqual(now.reach, 1, 'how stretched it is while it sits');
        assert(Math.abs(now.pitch + SQUIRREL.sit) < 1e-9, 'it does not sit back on its haunches');
        assert(now.lift <= SQUIRREL.turnHop + 1e-9, 'it bounces on the spot');
      }
      // It bounds no higher than its speed warrants: nothing off the bough at a crawl.
      const speed = Math.abs(squirrelZ(t + dt) - z0) / dt;
      if (speed < 0.08) assert(now.lift <= SQUIRREL.turnHop + SQUIRREL.hop * 0.3, `it is ${now.lift.toFixed(3)} off the bough at ${speed.toFixed(2)} a second`);
      highest = Math.max(highest, now.lift);
      lowestTail = Math.min(lowestTail, now.tail);
    }
    assert(highest > SQUIRREL.hop * 0.9, 'it never bounds');
    assert(lowestTail < -SQUIRREL.tailDown + 0.05, 'its tail never streams out behind it');
    // The bounds are counted off the bough, not the clock: a whole number of them each way, each a squirrel's length or less.
    assertEqual(squirrelStride(SQUIRREL.arrive) / Math.PI, SQUIRREL.bounds, 'how many bounds it makes along the bough');
    const bound = (SQUIRREL.zNear - SQUIRREL.zFar) / SQUIRREL.bounds;
    assert(bound > 0.3 && bound < SQUIRREL.length * 0.6, `a bound is ${bound.toFixed(2)} long`);
    // The tail FOLLOWS: just after it sets off the tail is still nearly up, and just after it stops the tail is still coming up.
    const off = SQUIRREL.leave + 0.45;
    assert(squirrelGo(off) > squirrelGo(off - SQUIRREL.tailLag) + 0.05, 'the tail does not lag the body');
    assert(squirrelTailAngle(SQUIRREL.leave + 0.25) > -SQUIRREL.tailDown * 0.25, 'the tail is down the moment it sets off');
    assert(squirrelTailAngle(SQUIRREL.arrive + SQUIRREL.tailLag * 0.5) < -0.01, 'the tail is up the moment it stops');
    assert(SQUIRREL.tailLag >= 0.2 && SQUIRREL.tailLag <= 0.6, 'the lag is not a lag');
    // Its route and its timing are what they were.
    assertEqual([SQUIRREL.period, SQUIRREL.leave, SQUIRREL.arrive, SQUIRREL.back, SQUIRREL.home].join(), '26,2.5,9.5,14.5,21.5', 'its timing');
    assertEqual([SQUIRREL.x, SQUIRREL.zNear, SQUIRREL.zFar].join(), '3.24,-0.2,-3.85', 'its route');
    // And the life draws it from these sums, with no pose switched by whether it "runs".
    assert(!/squirrelRuns/.test(life), 'the life still switches the squirrel between two poses');
    for (const f of ['squirrelLift', 'squirrelPitch', 'squirrelReach', 'squirrelTailAngle']) assert(life.includes(`${f}(t)`), `the life does not use ${f}`);
    void squirrelRuns;
  });

  test('every bird on the map flies: the four little ones each leave their perch and come home, one at a time, wings out only in the air', () => {
    // David, 15 Dec 2026: "Make the bird in the bottom right fly around sometimes, and also the bird in the bottom
    // left, and just every bird on the map." Four were built into what they sat on and never moved.
    assertEqual(SMALL_BIRDS.count, 4, 'how many little birds there are');
    assertEqual(SMALL_BIRD.length, SMALL_BIRDS.count, 'how many have somewhere to go');
    // None is built into the scenery any more: the board builds a bird nowhere, and the life draws them all.
    const board = code('src/arena/treehouseBoard.tsx');
    assertEqual((board.match(/birdParts\(/g) ?? []).length, 1, 'how many times the board mentions birdParts (its own definition)');
    assert(/<SmallBirds \/>/.test(life) && /birdParts\(ROBIN, ROBIN_BREAST\)/.test(life), 'the life does not draw the little birds');
    // Where they live is where the theme has a nest (three of them) and the near left corner post (the robin).
    const nests = ARENA_THEMES[id].props.filter((p) => p.kind === 'birdNest');
    assertEqual(nests.length, 3, 'how many nests there are');
    for (const n of nests) {
      const seed = n.x * 13 + n.z * 7;
      // On its rim, a fifth of a unit from its middle (the rim the board builds), at the height of the rim.
      const k = n.scale ?? 1;
      assert(
        SMALL_BIRD.some((b) => Math.abs(Math.hypot(b.home[0] - n.x, b.home[2] - n.z) - 0.2 * k) < 1e-9 && Math.abs(b.home[1] - 0.6 * k) < 1e-9 && Math.abs(Math.abs(b.home[0] - n.x) - Math.abs(Math.sin(seed)) * 0.2 * k) < 1e-9),
        `no bird lives on the nest at (${n.x}, ${n.z})`,
      );
    }
    assert(SMALL_BIRD[0].home[0] < 0 && SMALL_BIRD[0].home[2] > outZ - 0.1, 'the robin is not at the bottom left');
    assert(SMALL_BIRD[1].home[0] > 0 && SMALL_BIRD[1].home[2] > 3, 'no bird lives at the bottom right');
    assertEqual(COIL.y, WH + 0.27 + 0.076, 'the top of the coil of rope');
    // The bird house one of them calls at is where the theme has one, and its perch is where the board builds it.
    const house = ARENA_THEMES[id].props.find((p) => p.kind === 'birdHouse' && p.x === 1.4 && p.z === -8.95);
    assert(!!house && (house.scale ?? 1) === 1, 'the red bird house has moved');
    const turn = houseTurn(1.4, -8.95);
    assertEqual(turn, (placeJit(1.4 * 13 - 8.95 * 7, 1) - 0.5) * 0.5, 'how far the bird house is turned');
    const peg = SMALL_BIRD[2].away;
    const out = Math.hypot(peg[0] - 1.4, peg[2] + 8.95);
    assert(out > HOUSE.width / 2 + 0.02 && out < HOUSE.width / 2 + HOUSE.peg, `the bird lands ${out.toFixed(2)} from the middle of the bird house, off its perch`);
    assert(Math.abs(Math.atan2(peg[0] - 1.4, peg[2] + 8.95) - turn) < 1e-9, 'the bird lands beside the perch');
    assert(/HOUSE\.peg/.test(board) && /HOUSE\.pegUp/.test(board) && /\(jit\(seed, 1\) - 0\.5\) \* 0\.5/.test(board), 'the board builds the bird house from other sums');

    // What is built: a little bird with two wings, every triangle of a wing facing up, the size the sums say.
    const body = fuse(birdParts('#8a6a4a', '#d9764e'));
    const wing = fuse(smallWing());
    body.computeBoundingBox();
    wing.computeBoundingBox();
    const span = (wing.boundingBox!.max.x * 2 + 0.1) * SMALL_BIRDS.scale;
    assert(Math.abs(span - SMALL_BIRDS.wingspan) < 0.02, `its wings span ${span.toFixed(2)}, not ${SMALL_BIRDS.wingspan}`);
    const long = (body.boundingBox!.max.z - body.boundingBox!.min.z) * SMALL_BIRDS.scale;
    const wide = (body.boundingBox!.max.x - body.boundingBox!.min.x) * SMALL_BIRDS.scale;
    assert(long > 0.35 && long < 0.6 && wide < 0.3, `a little bird is ${long.toFixed(2)} long and ${wide.toFixed(2)} wide`);
    const wp = wing.getAttribute('position');
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    for (let i = 0; i < wp.count; i += 3) {
      va.fromBufferAttribute(wp, i); vb.fromBufferAttribute(wp, i + 1); vc.fromBufferAttribute(wp, i + 2);
      const up = vb.sub(va).cross(vc.sub(va));
      assert(up.y > 0 || up.length() < 1e-9, 'a triangle of the wing faces down');
    }
    body.dispose();
    wing.dispose();
    const points = pointsWide(SMALL_BIRD[1].home[0] - 0.3, 1, 4, SMALL_BIRDS.wingspan);
    note(`a little bird's wings are ${points.toFixed(0)} points across on an iPhone 15`);
    assert(points >= 20, `a little bird in flight is ${points.toFixed(0)} points across`);

    // Walk two whole rounds of the clock, twenty times a second.
    const dt = 0.05;
    const here = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const then = new THREE.Vector3();
    const blue = new THREE.Vector3();
    const flights = [0, 0, 0, 0];
    const awayFor = [0, 0, 0, 0];
    let worstX = 0;
    let worstY = 0;
    let closest = Infinity;
    for (let t = 0; t < SMALL_BIRDS.period * 2; t += dt) {
      let inAir = 0;
      for (let k = 0; k < SMALL_BIRDS.count; k++) {
        const b = SMALL_BIRD[k];
        const heading = smallBirdAt(k, t, here[k]);
        const wings = smallBirdWings(k, t);
        const flies = smallBirdFlies(k, t);
        smallBirdAt(k, t + dt, then);
        const step = then.distanceTo(here[k]);
        // No teleporting, and never quicker than a board drawn twenty times a second can show.
        assert(step / dt < 2.4, `bird ${k} moves at ${(step / dt).toFixed(2)} a second at ${t.toFixed(2)}s`);
        let turned = Math.abs(smallBirdAt(k, t + dt, then) - heading) % (Math.PI * 2);
        if (turned > Math.PI) turned = Math.PI * 2 - turned;
        assert(turned < 0.75, `bird ${k} spins ${turned.toFixed(2)} in a frame at ${t.toFixed(2)}s`);
        assert(Math.abs(smallBirdWings(k, t + dt) - wings) < 0.3, `bird ${k}'s wings snap at ${t.toFixed(2)}s`);
        assert(wings >= 0 && wings <= 1, 'the wings are out of range');
        if (flies) {
          inAir++;
          if (!smallBirdFlies(k, t - dt)) flights[k]++;
        } else {
          // Sitting: wings folded, on one of its two perches (a hop above it at most).
          assertEqual(wings, 0, `how far open bird ${k}'s wings are while it sits`);
          const onHome = Math.hypot(here[k].x - b.home[0], here[k].z - b.home[2]) < 1e-9 && here[k].y - b.home[1] >= 0 && here[k].y - b.home[1] < 0.05;
          const onAway = Math.hypot(here[k].x - b.away[0], here[k].z - b.away[2]) < 1e-9 && here[k].y - b.away[1] >= 0 && here[k].y - b.away[1] < 0.05;
          assert(onHome || onAway, `bird ${k} sits in mid air at ${t.toFixed(2)}s`);
          if (onAway) awayFor[k] += dt;
        }
        // Never over the deck: every flight goes round the outside of the railing. The body is always outside the
        // railing's outer face (or beyond the cubby); a wing tip may pass over the top of the railing's own boards,
        // which are half a unit thick, as it leaves the coil of rope on a corner post, and never reaches the deck.
        const half = 0.1 + (SMALL_BIRDS.wingspan / 2 - 0.1) * wings;
        const beyond = here[k].z < -outZ - 2;
        assert(beyond || Math.abs(here[k].x) > outX, `bird ${k} is inside the railing at ${t.toFixed(2)}s (${here[k].x.toFixed(2)}, ${here[k].z.toFixed(2)})`);
        assert(beyond || Math.abs(here[k].x) - half > inX + 0.2, `bird ${k}'s wing is over the deck at ${t.toFixed(2)}s (${here[k].x.toFixed(2)}, ${here[k].z.toFixed(2)})`);
        // Inside an iPhone 15's frame, wing tips and all, and under the title.
        for (const s of [-1, 1]) {
          const r = reach(cameras[0].camera, here[k].x + s * half, here[k].y + 0.12, here[k].z);
          if (flies) {
            worstX = Math.max(worstX, r.x);
            worstY = Math.max(worstY, r.y);
          }
          assert(r.x <= (flies ? 0.935 : 0.94) && r.y <= 0.945, `bird ${k} leaves the frame at ${t.toFixed(2)}s (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
        }
      }
      // One at a time: each has its own slot of the round, so they never all go at once.
      assert(inAir <= 1, `${inAir} little birds are in the air together at ${t.toFixed(2)}s`);
      // Clear of each other, and of the bluebird.
      birdAt(t, blue);
      for (let k = 0; k < SMALL_BIRDS.count; k++) {
        for (let j = k + 1; j < SMALL_BIRDS.count; j++) closest = Math.min(closest, here[k].distanceTo(here[j]));
        const gap = here[k].distanceTo(blue);
        assert(gap > 0.75, `bird ${k} is ${gap.toFixed(2)} from the bluebird at ${t.toFixed(2)}s`);
      }
    }
    assert(closest > 0.38, `two little birds come within ${closest.toFixed(2)} of each other`);
    for (let k = 0; k < SMALL_BIRDS.count; k++) {
      // Out and home again, twice over in two rounds; away long enough to be seen there; home at the round's end.
      assertEqual(flights[k], 4, `how many flights bird ${k} makes in two rounds`);
      assert(awayFor[k] > 30, `bird ${k} is at its other perch for ${awayFor[k].toFixed(0)}s of two rounds`);
      smallBirdAt(k, SMALL_BIRDS.period - 0.01, then);
      assert(Math.hypot(then.x - SMALL_BIRD[k].home[0], then.z - SMALL_BIRD[k].home[2]) < 1e-9, `bird ${k} is not home when the round ends`);
      // A flight is a flight: some way to go, and off its perches in the middle.
      const far = Math.hypot(SMALL_BIRD[k].away[0] - SMALL_BIRD[k].home[0], SMALL_BIRD[k].away[2] - SMALL_BIRD[k].home[2]);
      assert(far > 1.5, `bird ${k} only flies ${far.toFixed(2)}`);
      assert(far / SMALL_BIRD[k].seconds < 1.3, `bird ${k} flies at ${(far / SMALL_BIRD[k].seconds).toFixed(2)} a second on average`);
      // Its own schedule: it does not leave at the same moment in the round each time.
      const a = smallBirdLeaves(k, 0), b2 = smallBirdLeaves(k, SMALL_BIRDS.period), c = smallBirdLeaves(k, SMALL_BIRDS.period * 2);
      assert(Math.abs(a - b2) > 0.02 || Math.abs(b2 - c) > 0.02, `bird ${k} leaves on the dot every round`);
      assert(smallBirdReturns(k, 0) - smallBirdLeaves(k, 0) > 15, `bird ${k} is home again as soon as it has gone`);
    }
    assert(SMALL_BIRDS.period / SMALL_BIRDS.slots >= SMALL_BIRDS.wait + SMALL_BIRDS.dawdle + Math.max(...SMALL_BIRD.map((b) => b.seconds)), 'a flight runs on into the next bird\'s slot');
    note(`the little birds in flight reach ${(worstX * 100).toFixed(1)}% of the way to the side of an iPhone 15 and ${(worstY * 100).toFixed(1)}% of the way up it; two are never nearer than ${closest.toFixed(2)}`);
    // The tick allocates nothing: no `new`, no literals, in the birds' tick.
    const src = readFileSync(WHAT.lifeFile, 'utf8');
    const tick = src.slice(src.indexOf('function SmallBirds()'), src.indexOf('useSceneryTick(tick)', src.indexOf('function SmallBirds()')));
    const inTick = tick.slice(tick.indexOf('(t: number) =>'));
    assert(!/\bnew\s/.test(inTick) && !/=>\s*\{[^}]*=>/.test(inTick) && !/\[[^\]]*,[^\]]*\]/.test(inTick.replace(/\[k[^\]]*\]/g, '')), 'the birds\' tick allocates');
    // And the bluebird still flies too.
    let blueFlew = 0;
    for (let t = 0; t < BIRD.period; t += 0.5) if (birdFlies(t)) blueFlew++;
    assert(blueFlew > 10, 'the bluebird has stopped flying');
  });

  test('the bucket rides a sloping line up to its pulley and down again, slowly, and far enough along the wall to be seen moving', () => {
    assertEqual(bucketUp(0), 0, 'where it is in the first frame');
    let top = 0;
    let moved = 0;
    const dt = 0.05;
    for (let t = 0; t < BUCKET.period; t += dt) {
      const y = bucketY(t);
      const z = bucketZ(t);
      assert(y >= BUCKET.low - 1e-9 && y <= BUCKET.high + 1e-9, 'the bucket leaves its line');
      assert(z <= BUCKET.zLow + 1e-9 && z >= BUCKET.zHigh - 1e-9, 'the bucket runs off the end of its line');
      // Its hanger is one length the whole way: the line is always the same height above it.
      assert(Math.abs(lineY(z) - y - BUCKET.hang) < 1e-9, 'the bucket leaves the line it hangs from');
      const speed = Math.hypot(bucketY(t + dt) - y, bucketZ(t + dt) - z) / dt;
      assert(speed < 0.6, `the bucket moves at ${speed.toFixed(2)} a second`);
      if (speed > 0.01) moved += dt;
      top = Math.max(top, y);
    }
    assertEqual(top > BUCKET.high - 0.01, true, 'it never reaches the top');
    assert(moved > 8 && moved < BUCKET.period - 4, `it is on the move for ${moved.toFixed(0)}s of ${BUCKET.period}`);
    // The hanger is longer than the bucket and its handle; the line runs from a pulley beyond the top of the
    // travel down to a stake beyond the bottom of it, and the stake's end is still above the leaves.
    assert(BUCKET.hang > BUCKET.height + BUCKET.radius + 0.15, 'the bucket is hung through its own wheel');
    assert(BUCKET.zPulley < BUCKET.zHigh - 0.2 && BUCKET.zStake > BUCKET.zLow + BUCKET.radius + 0.2, 'the bucket runs into its pulley or its stake');
    assert(lineY(BUCKET.zStake) > 0.6 && lineY(BUCKET.zPulley) < WH + 0.5, 'the line is on the leaves, or its pulley is up in the title');
    assert(BUCKET.low > -0.02, 'the bucket goes under the leaves');
    assert(Math.abs(BUCKET.x) - BUCKET.radius > outX + 0.1, 'the bucket scrapes the railing');
    // At the top it is still below the cap of the railing, where the sprigs of oak lean out.
    assert(BUCKET.high + BUCKET.height < WH - 0.2, 'the bucket is hauled up into the sprigs on the railing');
    // Clear of the swing at the far end of its line.
    const swing = ARENA_THEMES[id].props.find((p) => p.kind === 'tireSwing')!;
    assert(BUCKET.zHigh - BUCKET.radius > swing.z + Math.sin(0.3) * SWING.drop + SWING.reach + 0.1, 'the bucket is hauled into the tire swing');
    const g = fuse(bucketParts());
    g.computeBoundingBox();
    const b = g.boundingBox!;
    assert(b.max.x - b.min.x <= BUCKET.radius * 2 + 0.06, `the bucket is ${(b.max.x - b.min.x).toFixed(2)} across`);
    assert(b.max.y <= BUCKET.height + BUCKET.radius + 0.04, 'its handle is taller than the sums say');
    g.dispose();
    const points = pointsWide(BUCKET.x, (BUCKET.low + BUCKET.high) / 2 + BUCKET.height, (BUCKET.zLow + BUCKET.zHigh) / 2, BUCKET.radius * 2);
    note(`the bucket is ${points.toFixed(0)} points across on an iPhone 15`);
    // 35 while it only went up and down; a little smaller now that it keeps clear of the frame's edge and is seen by its travel.
    assert(points >= 31, `the bucket is ${points.toFixed(0)} points across`);
    // What makes it read: how far it travels on the screen. Straight up and down it moved about a dozen points.
    const { camera } = cameras[0];
    const lo = new THREE.Vector3(BUCKET.x, BUCKET.low, BUCKET.zLow).project(camera);
    const hi = new THREE.Vector3(BUCKET.x, BUCKET.high, BUCKET.zHigh).project(camera);
    const travel = Math.hypot(((lo.x - hi.x) * 393) / 2, ((lo.y - hi.y) * 852) / 2);
    note(`the bucket travels ${travel.toFixed(0)} points on an iPhone 15`);
    assert(travel >= 60, `the bucket only travels ${travel.toFixed(0)} points on the screen`);
  });

  test('the bluebird flies from one bird house to the other and back, beak first, clear of the cubby and the title', () => {
    assertEqual(birdAcross(0), 0, 'where it is in the first frame');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const dt = 0.05;
    let flew = 0;
    for (let t = 0; t < BIRD.period; t += dt) {
      const heading = birdAt(t, a);
      birdAt(t + dt, b);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const step = Math.hypot(dx, dz);
      assert(step / dt < 1.6, `it flies at ${(step / dt).toFixed(2)} a second`);
      if (birdFlies(t) && birdFlies(t + dt) && step > 0.004) {
        flew += dt;
        const dot = (Math.sin(heading) * dx + Math.cos(heading) * dz) / step;
        assert(dot > 0.99, `at ${t.toFixed(2)}s it flies ${dot.toFixed(2)} off the way it faces`);
      }
      if (!birdFlies(t) && !birdFlies(t + dt)) assert(step < 1e-6, 'it slides along its perch');
      // Always beyond the cubby's back wall, and above its eave while it is over it.
      assert(a.z < -6.9, 'it flies over the cubby');
      for (const { label, camera } of cameras) {
        for (const s of [-1, 1]) {
          const r = reach(camera, a.x + (s * BIRD.wingspan) / 2, a.y + 0.2, a.z);
          assert(r.x <= 0.95 && r.y <= 0.92, `${label}: the bird leaves the frame at ${t.toFixed(1)}s (${r.x.toFixed(2)}, ${r.y.toFixed(2)})`);
        }
      }
    }
    assert(flew > 8, `it is in the air for ${flew.toFixed(0)}s`);
    // What is built is the size the sums are done with.
    const body = fuse(bluebirdBody());
    const wing = fuse(bluebirdWing());
    body.computeBoundingBox();
    wing.computeBoundingBox();
    const span = (wing.boundingBox!.max.x * 2 + 0.14) * BIRD.scale;
    const long = (body.boundingBox!.max.z - body.boundingBox!.min.z) * BIRD.scale;
    assert(Math.abs(span - BIRD.wingspan) < 0.03, `its wings span ${span.toFixed(2)}, not ${BIRD.wingspan}`);
    assert(long <= BIRD.length + 0.16, `it is ${long.toFixed(2)} long`);
    assert(body.boundingBox!.max.z > 0.2, 'it is not built beak to +z');
    // Every triangle of a wing faces up: a wing seen from above is never an edge.
    const pos = wing.getAttribute('position');
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      p0.fromBufferAttribute(pos, i);
      p1.fromBufferAttribute(pos, i + 1);
      p2.fromBufferAttribute(pos, i + 2);
      assert(Math.abs(p1.sub(p0).cross(p2.sub(p0)).normalize().y) > 0.99, 'a wing is not flat to the camera');
    }
    const points = pointsWide(0, BIRD.perch + BIRD.arc, BIRD.z, BIRD.wingspan);
    note(`the bluebird's wings are ${points.toFixed(0)} points across on an iPhone 15`);
    assert(points >= 35, `the bluebird is ${points.toFixed(0)} points across`);
    body.dispose();
    wing.dispose();
    // Sky blue and a long way from the Blue face.
    assert(apart(hex('#5f93cf'), hex(FACES.Blue)) > 40, 'the bluebird is the Blue face');
  });

  test('the swing swings along the wall, gently, and the leaves that fall never fall on the deck', () => {
    const swing = ARENA_THEMES[id].props.filter((p) => p.kind === 'tireSwing');
    assertEqual(swing.length, 1, 'how many tire swings there are');
    let most = 0;
    for (let t = 0; t < 30; t += 0.1) most = Math.max(most, Math.abs(swingAngle(t)));
    assert(most > 0.1 && most < 0.3, `it swings ${most.toFixed(2)} radians`);
    // The tire hangs 0.2 in toward the wall from where the prop stands, and swings along z only.
    const tireX = Math.abs(swing[0].x) - 0.2;
    assert(tireX - SWING.radius - SWING.tube > outX, 'the tire is against the railing');
    assert(SWING.reach >= SWING.radius + SWING.tube * 0.72 + 0.035, 'the tire reaches further than the sums say');
    // Measured where the tire really is: its outermost edge, tread and all, at the height of its top (it hangs
    // `drop` below the bough at 1.62), at both ends of its swing.
    const tireTop = 1.62 - SWING.drop + SWING.tube;
    assert(tireTop > 0.3 && tireTop < WH - 0.5, `the tire's top is at ${tireTop.toFixed(2)}: in the leaves, or as high as the railing`);
    const sway = Math.sin(most) * SWING.drop;
    for (const { label, camera } of cameras) {
      for (const dz of [-sway - SWING.reach, 0, sway + SWING.reach]) {
        const r = reach(camera, Math.sign(swing[0].x) * (tireX + SWING.reach), tireTop, swing[0].z + dz);
        if (dz === 0) note(`${WHAT.name}, ${label}: the tire swing reaches ${(r.x * 100).toFixed(0)}% of the way to the frame's edge`);
        assert(r.x <= (label === 'iPhone 15' ? 0.91 : 1), `${label}: the swing comes within ${(r.x * 100).toFixed(0)}% of the frame's edge`);
      }
    }
    const P = new THREE.Vector3();
    for (let i = 0; i < FALLING.count; i++) {
      fallColumn(i, P);
      const clear = Math.abs(P.x) - 0.14 - FALLING.size / 2 > outX || P.z + 0.1 + FALLING.size / 2 < -outZ - 1.6;
      assert(clear, `leaf ${i} falls at (${P.x.toFixed(2)}, ${P.z.toFixed(2)}), over the deck or the cubby`);
      for (const { label, camera } of cameras) {
        const r = reach(camera, P.x + Math.sign(P.x) * 0.14, 1.0, P.z);
        assert(r.x <= 1.02, `${label}: leaf ${i} falls outside the frame`);
      }
    }
    assert(FALLING.count <= 24, 'too many leaves in the air to be the odd leaf letting go');
  });
});

suite(`${WHAT.name} · the deck, the railing and the tree`, () => {
  const theme = ARENA_THEMES[id];

  test('the railing goes round all four walls, stays on them, and nothing of it leans in over the deck', () => {
    const seen = { left: 0, right: 0, far: 0, near: 0 };
    const parts = railingParts();
    const box = new THREE.Box3();
    for (const part of parts) {
      const [x, , z] = part.p ?? [0, 0, 0];
      // Measured, not assumed: where the piece really is once it has been turned and placed.
      const g = fuse([{ ...part }]);
      g.computeBoundingBox();
      box.copy(g.boundingBox!);
      g.dispose();
      const cx = (box.min.x + box.max.x) / 2;
      const cz = (box.min.z + box.max.z) / 2;
      if (cx < -inX && Math.abs(cz) < outZ) seen.left++;
      else if (cx > inX && Math.abs(cz) < outZ) seen.right++;
      else if (cz < -inZ) seen.far++;
      else if (cz > inZ) seen.near++;
      // Nothing reaches in over the floor by more than the thickness of a plank: no piece's box touches the
      // floor's own rectangle shrunk by that much.
      const LIMIT = 0.012;
      const over = box.min.x < inX - LIMIT && box.max.x > -(inX - LIMIT) && box.min.z < inZ - LIMIT && box.max.z > -(inZ - LIMIT);
      assert(!over, `a piece of the railing at (${x.toFixed(2)}, ${z.toFixed(2)}) reaches in over the deck`);
      assert(Math.abs(cx) < outX + 0.6 && Math.abs(cz) < outZ + 0.6, 'a piece of the railing is out in the tree');
    }
    assert(Math.abs(seen.left - seen.right) <= 2, `the two long walls are not built alike: ${seen.left} and ${seen.right}`);
    assert(seen.far > 60 && seen.near > 60, 'an end wall has no railing');
    note(`the railing is ${parts.length} pieces in one draw call`);
  });

  test('the leaves of the crown are one mesh of real leaves, layered, and keep off everything that must be seen', () => {
    const keep = propRoom();
    const leaves = crownLeaves(keep);
    assert(leaves.length >= 500 && leaves.length <= 1500, `${leaves.length} leaves in the crown`);
    const greens = new Set(leaves.map((l) => l.c));
    assert(greens.size > 40, 'the leaves are all one green');
    let high = 0;
    let low = 0;
    for (const { p: [x, y, z], s } of leaves) {
      const r = s / 2;
      assert(Math.abs(x) - r > outX - 0.02 || Math.abs(z) - r > outZ - 0.02, `a leaf at (${x.toFixed(2)}, ${z.toFixed(2)}) lies on the railing`);
      assert(!(Math.abs(x) < 2.4 && z < -outZ && z > -6.7), 'a leaf lies on the cubby');
      assert(!(Math.abs(x) < PORCH.x && z > outZ + 0.1 && z < PORCH.z1), 'a leaf lies on the porch');
      assert(y + r * 0.5 < WH * 0.5, 'a leaf stands as high as the railing');
      assert(y > -0.12, 'a leaf is under the painted leaves');
      assert(s >= 0.4, 'a leaf is too small to be a leaf on a phone');
      if (y > 0.12) high++;
      else low++;
      // Clear of the squirrel's run.
      assert(!(Math.abs(x - SQUIRREL.x) < 0.2 && z < SQUIRREL.zNear + 0.4 && z > SQUIRREL.zFar - 0.4), "a leaf lies on the squirrel's bough");
    }
    assert(high > 80 && low > 80, `the crown is not layered: ${high} leaves high and ${low} low`);
    // The leaf itself: lobed, folded along its rib, every triangle facing up.
    const g = leafGeometry();
    const pos = g.getAttribute('position');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    let widest = 0;
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      widest = Math.max(widest, Math.abs(a.x), Math.abs(b.x), Math.abs(c.x));
      const up = b.sub(a).cross(c.sub(a));
      assert(up.y > 0 || up.length() < 1e-9, 'a triangle of the leaf faces down');
    }
    assert(pos.count / 3 >= 16 && widest > 0.2 && widest < 0.35, 'the leaf has lost its lobes');
    g.dispose();
    note(`the crown is ${leaves.length} leaves in one draw call, ${pos.count / 3} triangles each`);
    // The string of lights hangs outside the near railing, never over the deck.
    for (const { p: [x, y, z] } of bulbSpots()) {
      assert(z > outZ + 0.05 && Math.abs(x) < outX && y < WH + 0.2, 'a bulb is not on the string along the near railing');
    }
  });

  test('the floor is a deck of deep honey boards under a green band, calm, and far from the dice and every face', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => {
      // The mean of a small patch, so one grain does not decide it.
      const c = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / 9;
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // Open boards, in eight places a long way apart.
    const open = [at(30, 40), at(80, 40), at(40, 70), at(75, 80), at(56, 30), at(28, 100), at(84, 110), at(24, 62)];
    let nearest = 999;
    for (const c of open) {
      assert(c[0] > c[1] + 25 && c[1] > c[2] + 30, `a board is not honey: ${c.map(Math.round)}`);
      const d = apart(c, IVORY);
      nearest = Math.min(nearest, d);
      assert(d >= 45, `a board is only ${d.toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 42, `a board is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    note(`the boards are at least ${nearest.toFixed(0)} from an ivory dice in Lab`);
    // Board to board the tone moves only a little: a deck, not a barcode.
    const sums = open.map(sum);
    assert(Math.max(...sums) - Math.min(...sums) < 80, `the boards are stripy: ${sums.map(Math.round)}`);
    // No light patches: nothing in the field of the deck is near the dice's own ivory but the thin painted lines.
    let pale = 0;
    let count = 0;
    for (let y = 22; y < 128; y++) {
      for (let x = 22; x < 90; x++) {
        count++;
        if (px[(y * 128 + x) * 3] + px[(y * 128 + x) * 3 + 1] + px[(y * 128 + x) * 3 + 2] > 520) pale++;
      }
    }
    assert(pale / count < 0.03, `${((pale / count) * 100).toFixed(1)}% of the deck is pale`);
    // The band of green paint at the foot of the wall, and the rope inside it.
    const band = at(14, 60);
    assert(band[1] > band[0] + 25 && band[1] > band[2] + 15 && sum(band) < 260, `no green band: ${band.map(Math.round)}`);
    assert(apart(band, hex(FACES.Green)) > 45, 'the band is the Green face');
    let rope = 0;
    for (let x = 16; x <= 20; x++) rope = Math.max(rope, px[(60 * 128 + x) * 3] + px[(60 * 128 + x) * 3 + 1] + px[(60 * 128 + x) * 3 + 2]);
    assert(rope > sum(band) + 200, 'no rope along the inside of the band');
    // The badge in the middle (x 56, y 102): the acorn's green cup above its paler nut, and neither is a light patch.
    const cup = at(56, 106);
    const nut = at(56, 97);
    assert(cup[1] > cup[0] && sum(nut) > sum(cup) + 60, `no acorn in the middle: cup ${cup.map(Math.round)}, nut ${nut.map(Math.round)}`);
    assert(apart(nut, IVORY) >= 38, `the nut is only ${apart(nut, IVORY).toFixed(0)} from an ivory dice`);
    // Ring inside ring: a seam every 5.75 units in from the wall, across the end of the deck and along its side
    // alike, and a mitre where the two meet on the diagonal from the corner.
    const raw = (x: number, y: number) => px[(y * 128 + x) * 3] + px[(y * 128 + x) * 3 + 1] + px[(y * 128 + x) * 3 + 2];
    assert(raw(56, 33) < raw(56, 30) - 60 && raw(56, 33) < raw(56, 36) - 60, 'the end of the deck is not laid in rings');
    assert(raw(33, 70) < raw(30, 70) - 60 && raw(33, 70) < raw(36, 70) - 60, 'the side of the deck is not laid in rings');
    assert(raw(26, 26) < raw(28, 25) - 60 && raw(26, 26) < raw(25, 28) - 60, 'the rings are not mitred at the corner');
  });

  test('outside is the crown of an oak: leaves in layers with the dark of the tree between, and not the Green face', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    let r = 0;
    let g = 0;
    let b = 0;
    let dark = 0;
    let bright = 0;
    for (let i = 0; i < px.length; i += 3) {
      r += px[i];
      g += px[i + 1];
      b += px[i + 2];
      const s = px[i] + px[i + 1] + px[i + 2];
      if (s < 150) dark++;
      if (s > 330) bright++;
    }
    const n = px.length / 3;
    const mean = [r / n, g / n, b / n];
    assert(mean[1] > mean[0] + 25 && mean[1] > mean[2] + 30, `the crown is not green: ${mean.map(Math.round)}`);
    assert(apart(mean, hex(FACES.Green)) > 40, 'the leaves are the Green face');
    // Depth: real shadow between the leaves, real light on the top ones, and plenty in between.
    assert(dark / n > 0.06, `only ${((dark / n) * 100).toFixed(0)}% of the crown is in shadow: a green smear`);
    assert(bright / n > 0.06, `only ${((bright / n) * 100).toFixed(0)}% of the crown is in the sun`);
    assert(dark / n < 0.45, 'the crown is mostly dark');
  });

  test('the cushion pile has its bear on top, and the hatch is a frame round one shaft with the ladder tied off beside it', () => {
    const pile = buildMound(theme.look.mound);
    const crown = pile.group.children.filter((o) => o.userData.hazard?.crown);
    assert(crown.length === 1, 'the bear is missing from the top of the pile, or is not one piece');
    assert(pile.group.children.length - crown.length >= 3, 'the pile is not a quilt over cushions');
    assert(pile.group.children.length <= 25, `the pile is ${pile.group.children.length} draw calls`);
    pile.dispose();
    const hole = buildPit(theme.look.pit);
    assertEqual(hole.live.length, 1, 'the hatch has no shaft drawn in it');
    // One fused piece for the frame, hinges, cleats and flashlight, the blown leaves, and the shaft.
    assertEqual(hole.group.children.length, 3, 'how many draw calls the hatch is');
    const most = Math.max(...hole.group.children.map((o) => (o as THREE.Mesh).geometry.getAttribute('position').count));
    assert(most > 800, 'the hatch is a bare frame');
    hole.dispose();
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assert(/treeHatch: 19,/.test(shader) && (shader.match(/#elif MODE == 19/g) ?? []).length === 2, 'the hatch has no shaft and bottom of its own in the pit shader');
  });

  test('the cubby has a door that swings, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  clubCubby: {'));
    assert(/k\.in\('door'/.test(design.slice(0, 7000)), 'the cubby has no door of its own to move');
    assert(/live\.layers\.door/.test(design.slice(0, 7000)), 'the door never swings');
    const png = readFileSync('assets/arenas/treehouse.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/treehouse: require\('\.\.\/\.\.\/assets\/arenas\/treehouse\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });
});
