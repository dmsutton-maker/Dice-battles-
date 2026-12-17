import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  boardTrayParts, BUOY, buoyTrayParts, chairParts, CHAIR, COPING, flumeGeometry, fringeParts, guardHeadParts, LADDER, LADDERS, lifebuoyParts, LOUNGER,
  duckParts, loungerParts, PALM, palmParts, PARASOL, parasolParts, POOL_ROPE, poolParts, RACK_TOWELS, ROPE, ROSETTES, showerParts, slideParts, STONE, towelRackParts, TOYS,
  TRIM, wallParts,
} from '../src/arena/swimmingpoolBoard';
import {
  driftRingGeometry, FOAM_HUE, FOAM_PIECES, foamGeometry, GLINT_SIZE, glintGeometry, HIP, legParts, RIDER_SCALE, RIDER_TIPS, riderParts, RIDES, ROLL, SHOULDER, splashParts, swimmerArmParts, swimmerBodyParts, WATER_Y,
} from '../src/arena/swimmingpoolLife';
import {
  ADRIFT, driftAt, farTurnEnds, FLOW, FOAM, foamAt, fringeAt, GLINT_SECONDS, glintAt, GLINTS_EACH, GROUND, KICK, kickPhase, LANE, LANE_POINTS, legAt, loopLength, PADDLING, PASS_GAP, POOL, POOL_LONG, POOL_WIDE, RIDE, rideAt, RIDER_SITS, riderAt, SLIDE, SLIDE_BEND, SLIDE_CORNER, SLIDE_LENGTH, slideAt, slidePitch, SPLASH, SPLASH_AT, STROKE, strokeAt, SWIM_SPEED, swimAt, SWIMMER, SWIMMERS, watchAt,
} from '../src/arena/swimmingpoolPlace';
import { BOTTOM_TILE, createPoolWaterMaterial, POOL_WATER, SUN_NET, TUB_WATER } from '../src/arena/swimmingpoolWater';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { CORNER_TOWERS } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  The Swimming Pool's own tests (a coin-shop battlefield, 14 Dec 2026),
  from the season builders' template: what is specific to this one
  board. The rules every board shares are in arenaShape, hazards, arena,
  water, itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'swimmingpool',
  name: 'Swimming Pool',
  structure: 'poolCoping',
  jail: 'cabanaRow',
  mound: 'swimRing',
  pit: 'hotTub',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'hot tub', mound: 'swim ring', sink: 'Splash! A dice dove into the hot tub!' },
  blurb: 'Laps, a water slide and a sunny deck.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/swimmingpoolLife.tsx',
  lifeComponent: 'SwimmingpoolLife',
  /** Where the life is, as world points to project through the game's camera (swimmingpoolPlace.ts). */
  lane: LANE_POINTS.map(([x, z, h]) => [x, z, h] as [number, number, number]),
} as const;

const OWN_FILES = [WHAT.lifeFile, 'src/arena/swimmingpoolBoard.tsx', 'src/arena/swimmingpoolPlace.ts', 'src/arena/swimmingpoolWater.ts'];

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

  test('nothing stands in the water: what is in a strip is on the paving beyond an end of its pool, or beyond the cabanas', () => {
    const props = theme.props;
    for (const p of props) {
      const reach = 0.6 * (p.scale ?? 1);
      const inPool = Math.abs(p.x) > POOL.inner - POOL.kerb - reach && p.z > POOL.far - POOL.kerb - reach && p.z < POOL.near + POOL.kerb + 0.3;
      assert(!inPool, `a ${p.kind} at (${p.x}, ${p.z}) stands in a pool`);
      const nearEnd = p.z >= POOL.near + POOL.kerb + 0.3 && p.z <= 4.8 && Math.abs(p.x) >= 3.1 && Math.abs(p.x) <= 3.5 && (p.scale ?? 1) <= 0.9;
      const farEnd = p.z <= POOL.far - POOL.kerb - reach && p.z >= -6.8 && Math.abs(p.x) >= 3.5 && Math.abs(p.x) <= 3.9;
      const farBand = p.z <= -8.7 && Math.abs(p.x) <= 3;
      const farCorner = Math.abs(p.x) >= 3.6 && p.z <= -9;
      assert(nearEnd || farEnd || farBand || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is in nobody's place`);
    }
    // Everything the brief asked for is somewhere round the pool.
    for (const kind of ['sunLounger', 'poolParasol', 'towelRack', 'showerPost', 'palmTub']) {
      assert(props.some((p) => p.kind === kind), `no ${kind} anywhere`);
    }
    // No parasol near the player: a round shade that close to the camera is a lid over the pads.
    for (const p of props) if (p.kind === 'poolParasol') assert(p.z <= -8.7, 'a parasol stands near the player');
    // What is given a color is given one of the pool's own, none of them near a face color.
    for (const p of props) if (p.color) assert(nearestFace(p.color) >= 30, `a ${p.kind} is ${nearestFace(p.color).toFixed(0)} from a face color`);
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
  const A = { x: 0, z: 0, heading: 0 };
  const B = { x: 0, z: 0, heading: 0 };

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
    const ticks = [life, code('src/arena/swimmingpoolBoard.tsx')].flatMap((src) => src.match(/\(t: number\) => \{[\s\S]*?\n    \},\n/g) ?? []);
    assert(ticks.length >= 6, `only ${ticks.length} ticks found`);
    for (const tick of ticks) {
      assert(!/\bnew\b/.test(tick), 'a tick makes something new every frame');
      assert(!/=\s*\[|=\s*\{/.test(tick), 'a tick builds an array or an object every frame');
    }
    // What a tick asks the place for writes into what it is handed.
    const place = code('src/arena/swimmingpoolPlace.ts');
    for (const name of ['swimAt', 'slideAt', 'rideAt', 'riderAt', 'foamAt', 'foamOut', 'legAt', 'driftAt', 'glintAt']) {
      const body = place.slice(place.indexOf(`function ${name}(`)).split('\n}\n')[0];
      assert(place.includes(`function ${name}(`) && body.length > 40, `no ${name}`);
      assert(!/\bnew\b/.test(body) && !/=\s*\[/.test(body) && !/return \[/.test(body) && !/return \{/.test(body), `${name} makes something new every time it is asked`);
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

  test('what moves is off the tray and inside both phone frames, with room to spare on an iPhone 15', () => {
    for (const [x, z] of WHAT.lane) {
      assert(Math.abs(x) > outX + 0.1 || Math.abs(z) > outZ + 0.1, `(${x}, ${z}) is on the tray`);
    }
    for (const { label, camera } of cameras) {
      let worst = 0;
      for (const [x, z, h] of WHAT.lane) {
        for (const y of [GROUND, GROUND + h]) {
          const r = reach(camera, x, y, z);
          worst = Math.max(worst, r.x, r.y);
        }
      }
      note(`${WHAT.name}, ${label}: the life reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the life leaves the frame`);
      // The review's rule for this round: nothing nearer the edge of an iPhone 15 than about 93 parts in a hundred.
      if (label === 'iPhone 15') assert(worst <= 0.94, `the life reaches ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    }
  });

  test('the two pools are real moving water beside the walls, a tiled bottom under it, a kerb and a lane rope', () => {
    // Beside the walls, clear of them, and short of the retreat's posts and of the cabanas.
    assert(POOL.inner - POOL.kerb >= outX - 0.001, 'a pool is cut into the wall');
    assert(POOL.near + POOL.kerb < 5.35 - 1.5 && POOL.far > -6.7 + 0.5, 'a pool runs into the posts or past the cabanas');
    assert(POOL_LONG > 8 && POOL_WIDE > 1.4, 'a pool is a puddle');
    /*
      Water: the pool's OWN (swimmingpoolWater.ts), not the shared pond
      shader, whose net of white light was the palest and busiest thing
      on the screen at this size (the review, 14 Dec 2026). Clear: the
      tiled bottom and its lane lines are seen through it, it is deep
      toward the middle, and the net of sun on the bottom is fine and
      faint. On the scene's one clock while it is mounted, and freed.
    */
    assert(/createPoolWaterMaterial\(POOL_WATER/.test(life) && !/<WaterSurface\b/.test(life), 'the pools are not the pool\'s own water');
    assert(/LIVE\.add\(material\)/.test(life) && /LIVE\.delete\(material\);\s*material\.dispose\(\);/.test(life), 'the pools\' water is not on the shared clock, or is never freed');
    assert(/flow: round \? 0\.04 : FLOW/.test(life) && FLOW > 0.04 && FLOW < 0.2, 'the water does not drift, or races');
    assert(WATER_Y > GROUND + POOL.bottomY + 0.02 && WATER_Y < GROUND + POOL.kerbTop, 'the water is not between the bottom and the top of the kerb');
    const water = createPoolWaterMaterial(POOL_WATER, [POOL_WIDE, POOL_LONG], { lanes: [-0.5, 0.42], flow: FLOW });
    assert(water.uniforms.uTime !== undefined && water.uniforms.uTime.value === 0, 'the water has no clock to be moved by');
    assert(!water.transparent, 'the water is see-through: the pond under it would show its white net again');
    assertEqual(water.uniforms.uLanes.value.x, -0.5, 'where the first lane line is');
    for (const word of ['uDeep', 'uShallow', 'uLanes', 'cells(', 'bend', 'grout']) assert(water.fragmentShader.includes(word), `the water's shader has no ${word}`);
    assert(!/vec3\(1\.0\)/.test(water.fragmentShader), 'something in the water is pure white');
    water.dispose();
    // Fine and faint: tiles a fifth of a unit, the net of sun never more than a quarter of the way to its own pale aqua.
    assert(BOTTOM_TILE > 0.12 && BOTTOM_TILE < 0.3 && SUN_NET > 0.08 && SUN_NET <= 0.25, 'the bottom\'s tiles are the wrong size, or the net of sun is a net of white lines again');
    for (const look of [POOL_WATER, TUB_WATER]) {
      const l = hex(look.light);
      assert(l[0] + l[1] + l[2] < 700 && l[2] > l[0] + 40, `${look.light} is white`);
      assert(lab(hex(look.deep))[0] < lab(hex(look.shallow))[0] - 15, 'the water is no deeper in the middle than at its edge');
    }
    // The same water lies on the paddling pool by the pads, over the pond every battlefield has there.
    assert(/<PoolWater round /.test(life) && PADDLING.y > 0.19 && PADDLING.y < 0.25 && PADDLING.r > 1 && PADDLING.x < -3 && PADDLING.z > 7, 'the paddling pool is the shared pond');
    // Aqua, a long way from the board's own cobalt, from the Blue face, and from white.
    for (const hue of [POOL_WATER.shallow, POOL_WATER.deep]) {
      const c = hex(hue);
      assert(c[2] > c[0] + 80 && c[1] > c[0] + 60, `${hue} is not aqua`);
      assert(c[0] + c[1] + c[2] < 480, `${hue} is pale`);
      assert(apart(c, hex(FACES.Blue)) > 45, `${hue} is the Blue face`);
      assert(apart(c, hex(theme.floor.a)) > 35, `${hue} is the board's own blue`);
    }
    for (const side of [-1, 1]) {
      const pool = measure(poolParts(side));
      // The basin is on its own side, outside the wall, and low: a kerb and a ladder, nothing more.
      assert(side < 0 ? pool.box.max.x < -outX + 0.03 : pool.box.min.x > outX - 0.03, 'a pool basin is under the wall');
      assert(pool.box.max.y < GROUND + 0.3 && pool.box.min.y >= GROUND, `a pool basin stands ${pool.box.max.y.toFixed(2)} high`);
      assert(pool.count > 2500 && pool.count < 6000, `a pool basin is ${pool.count} vertices`);
    }
    // The rope floats beyond the swimmers' lane, never across it.
    assert(LANE.rope > LANE.x + LANE.pass + SWIMMER.reach * SWIMMER.scale + POOL_ROPE.r + 0.02, 'the lane rope lies across the swimmers');
    assert(LANE.rope < POOL.outer - 0.3, 'the lane rope is on the kerb');
  });

  test('three swimmers do lengths at one steady speed, keep their side of the lane, and never meet', () => {
    assertEqual(SWIMMERS.length, 3, 'how many swimmers');
    const STEP = 0.05;
    SWIMMERS.forEach((s, i) => {
      const lap = loopLength(s) / SWIM_SPEED;
      // A length takes long enough to watch: the whole loop about half a minute or more.
      assert(lap > 25 && lap < 70, `swimmer ${i} laps in ${lap.toFixed(0)}s`);
      let turns = 0;
      for (let t = 0; t < lap; t += STEP) {
        swimAt(t, i, A);
        swimAt(t + STEP, i, B);
        const speed = Math.hypot(B.x - A.x, B.z - A.z) / STEP;
        assert(Math.abs(speed - SWIM_SPEED) < SWIM_SPEED * 0.03, `swimmer ${i} goes at ${speed.toFixed(3)} at ${t.toFixed(1)}s`);
        // In their own pool, in the lane, in the water, between their two walls.
        assert(A.x * s.side > 0, `swimmer ${i} is in the other pool`);
        const across = Math.abs(A.x);
        assert(across >= LANE.x - LANE.half - 0.001 && across <= LANE.x + s.pass + 0.001, `swimmer ${i} is out of the lane`);
        // Arms and all: clear of the kerb on the one side and of the lane rope on the other.
        assert(across - SWIMMER.reach * SWIMMER.scale > POOL.inner, `swimmer ${i} swims into the kerb`);
        assert(across + SWIMMER.reach * SWIMMER.scale < LANE.rope - POOL_ROPE.r, `swimmer ${i} swims into the lane rope`);
        assert(A.z >= s.far - 0.001 && A.z <= s.near + 0.001, `swimmer ${i} is past the end of a length`);
        assert(A.z - (SWIMMER.length / 2) * SWIMMER.scale > POOL.far && A.z + (SWIMMER.length / 2) * SWIMMER.scale < POOL.near, `swimmer ${i} is on the kerb`);
        // Heading the way they are going.
        const hx = Math.sin(A.heading);
        const hz = Math.cos(A.heading);
        assert(hx * (B.x - A.x) + hz * (B.z - A.z) > 0.98 * Math.hypot(B.x - A.x, B.z - A.z), `swimmer ${i} swims sideways at ${t.toFixed(1)}s`);
        // The heading never snaps.
        let d = Math.abs(B.heading - A.heading);
        if (d > Math.PI) d = Math.PI * 2 - d;
        assert(d < 0.2, `swimmer ${i} snaps round at ${t.toFixed(1)}s`);
        if (d > 0.01) turns++;
      }
      assert(turns > 10, `swimmer ${i} never turns`);
      // Going away from the player they keep to the side of the lane nearer the board; coming back, the other.
      swimAt((loopLength(s) * 0.2) / SWIM_SPEED - (s.start * loopLength(s)) / SWIM_SPEED, i, A);
      assert(Math.abs(A.x) < LANE.x && Math.abs(Math.abs(A.heading) - Math.PI) < 0.01, `swimmer ${i} is on the wrong side going out`);
      swimAt((loopLength(s) * 0.75) / SWIM_SPEED - (s.start * loopLength(s)) / SWIM_SPEED, i, A);
      assert(Math.abs(A.x) > LANE.x + LANE.half - 0.001 && Math.abs(A.heading) < 0.2, `swimmer ${i} is on the wrong side coming back`);
    });
    assert(SWIMMERS[0].side === SWIMMERS[1].side && Math.abs(Math.abs(SWIMMERS[0].start - SWIMMERS[1].start) - 0.5) < 0.001, 'the two swimmers are not half a loop apart');
  });

  test('no two swimmers ever touch: passing, there is water between their arms (David, 14 Dec 2026: "the people on the left overlap when they cross")', () => {
    /*
      A swimmer from above is as long as SWIMMER.length and, arms and
      all, SWIMMER.reach either side of their middle line. Each is
      taken here as a row of rounds of that radius down their length,
      which is a little MORE than they are; two swimmers are clear of
      one another when no round of the one comes within PASS_GAP of a
      round of the other. Walked every twentieth of a second through
      a time long enough for every way two loops can line up.
    */
    const radius = SWIMMER.reach * SWIMMER.scale;
    const half = (SWIMMER.length / 2) * SWIMMER.scale - radius;
    assert(half > 0.2, 'a swimmer is rounder than long');
    const ROUNDS = 7;
    const gapOf = (a: typeof A, b: typeof B) => {
      let least = 99;
      for (let p = 0; p < ROUNDS; p++) {
        const up = (p / (ROUNDS - 1) - 0.5) * 2 * half;
        const ax = a.x + Math.sin(a.heading) * up;
        const az = a.z + Math.cos(a.heading) * up;
        for (let q = 0; q < ROUNDS; q++) {
          const uq = (q / (ROUNDS - 1) - 0.5) * 2 * half;
          least = Math.min(least, Math.hypot(ax - (b.x + Math.sin(b.heading) * uq), az - (b.z + Math.cos(b.heading) * uq)) - 2 * radius);
        }
      }
      return least;
    };
    const span = SWIMMERS.reduce((most, s) => Math.max(most, loopLength(s) / SWIM_SPEED), 0);
    for (let i = 0; i < SWIMMERS.length; i++) {
      for (let j = i + 1; j < SWIMMERS.length; j++) {
        let least = 99;
        let when = 0;
        let abreast = 0;
        for (let t = 0; t < span * 3; t += 0.05) {
          swimAt(t, i, A);
          swimAt(t, j, B);
          const gap = gapOf(A, B);
          if (gap < least) { least = gap; when = t; }
          if (Math.abs(A.z - B.z) < 0.05 && Math.abs(A.x - B.x) < 1.5) abreast++;
        }
        note(`${WHAT.name}: swimmers ${i} and ${j} are never nearer than ${least.toFixed(3)} (arms and all), at ${when.toFixed(1)}s`);
        assert(least >= PASS_GAP, `swimmers ${i} and ${j} come within ${least.toFixed(3)} of touching at ${when.toFixed(1)}s`);
        // The two in the left-hand pool really do pass, shoulder to shoulder: the walk above went through it.
        if (SWIMMERS[i].side === SWIMMERS[j].side) assert(abreast > 2, `swimmers ${i} and ${j} never pass`);
      }
    }
    // What the rounds stand for is what is drawn: the arms no further out than `reach`, the body no longer than `length`.
    const arms = measure(swimmerArmParts('#e0b48c'));
    assert(arms.box.max.x <= SWIMMER.reach + 0.001 && -arms.box.min.x <= SWIMMER.reach + 0.001, `an arm is ${arms.box.max.x.toFixed(3)} out, and the swimmers are kept apart as if it were ${SWIMMER.reach}`);
    assert(SWIMMER.width / 2 < SWIMMER.reach, 'the back is wider than the arms');
    const whole = measure([...swimmerBodyParts('#da7e6a', '#2f6a8a', '#e0b48c'), ...swimmerArmParts('#e0b48c')]);
    assert(whole.box.max.z <= SWIMMER.length / 2 + 0.02 && -(SWIMMER.hips + HIP.leg + 0.05) >= -SWIMMER.length / 2 - 0.08, 'a swimmer is longer than they are kept apart as');
    // Nor does the one in the right-hand pool reach the swim ring, or the splash at the foot of the slide.
    const R = { x: 0, z: 0, spin: 0, bob: 0 };
    for (let t = 0; t < 400; t += 0.1) {
      swimAt(t, 2, A);
      driftAt(t, R);
      assert(Math.hypot(A.x - R.x, A.z - R.z) > (SWIMMER.length / 2) * SWIMMER.scale + ADRIFT.radius + ADRIFT.tube + 0.03, `the swimmer swims into the swim ring at ${t.toFixed(1)}s`);
    }
  });

  test('the legs kick: each one up and down from the hip a few times a second, opposite ways, in one draw call', () => {
    assert(KICK.hz >= 1.5 && KICK.hz <= 4 && KICK.swing > 0.15 && KICK.swing < 0.6, `a kick is ${KICK.hz} a second and ${KICK.swing} either way`);
    for (let i = 0; i < SWIMMERS.length; i++) {
      let ups = 0;
      let was = legAt(0, i, 0);
      let high = 0;
      for (let t = 0; t < 10; t += 0.01) {
        const left = legAt(t, i, 0);
        const right = legAt(t, i, 1);
        // One up as the other is down, always.
        assert(Math.abs(left + right) < 1e-9, 'the legs go the same way');
        assert(Math.abs(left) <= KICK.swing + 1e-9, 'a leg swings further than it says');
        assert(Math.abs(legAt(t + 0.01, i, 0) - left) < 0.08, 'a leg jerks');
        if (was <= 0 && left > 0) ups++;
        was = left;
        high = Math.max(high, left);
      }
      assert(Math.abs(ups - KICK.hz * 10) <= 1 && high > KICK.swing * 0.99, `swimmer ${i} kicks ${ups} times in ten seconds`);
    }
    assert(Math.abs(legAt(1, 0, 0) - legAt(1, 1, 0)) > 0.01, 'the swimmers kick in step');
    // A leg: from the hip back to the feet, a foot on the end, light. The body no longer has legs built into it.
    const leg = measure(legParts());
    assert(Math.abs(leg.box.max.z) < 0.04 && leg.box.min.z < -HIP.leg && leg.box.min.z > -HIP.leg - 0.06 && leg.count < 200, `a leg is ${leg.count} vertices from ${leg.box.max.z.toFixed(2)} to ${leg.box.min.z.toFixed(2)}`);
    assert(Math.abs(SWIMMER.hips + HIP.leg - SWIMMER.feet) < 1e-9 && HIP.x > 0.03 && HIP.x < SWIMMER.width / 2, 'the legs do not hang from the hips');
    // Kicked up, a foot is out of the water; kicked down, it is under it (the water hides it): that is what is seen from above.
    const footY = (swing: number) => (RIDES / SWIMMER.scale + HIP.y - 0.02 * Math.cos(swing) + HIP.leg * Math.sin(swing)) * SWIMMER.scale;
    assert(footY(KICK.swing) > 0.03 && footY(-KICK.swing) < -0.05, `a foot goes from ${footY(-KICK.swing).toFixed(3)} to ${footY(KICK.swing).toFixed(3)} about the water`);
    for (const s of SWIMMERS) {
      const body = measure(swimmerBodyParts(s.cap, s.suit, s.skin));
      assert(body.box.min.z > -SWIMMER.hips - 0.03, 'the body still has legs built into it');
    }
    assert(/function Legs\(\)[\s\S]*?<instancedMesh ref=\{ref\} args=\{\[undefined, undefined, SWIMMERS\.length \* 2\]\}/.test(life), 'the legs are not one instanced mesh');
    assert(/Q2\.setFromAxisAngle\(ACROSS, legAt\(t, i, leg\)\)/.test(life) && /<Legs \/>/.test(life), 'the legs are not turned by legAt, or not mounted');
    assert(ROLL > 0.05 && ROLL < 0.3, 'the swimmers do not roll with the stroke');
  });

  test('the white water is made by the kick and the stroke, stays where it was made, spreads and fades (David: "make the bubbles ... make more sense and aren\'t static")', () => {
    const F = { x: 0, z: 0, size: 0, bright: 0 };
    const G = { x: 0, z: 0, size: 0, bright: 0 };
    assertEqual(FOAM.each, FOAM.kicks + FOAM.hands + 1, 'pieces of foam to a swimmer');
    assertEqual(FOAM_PIECES, SWIMMERS.length * FOAM.each, 'pieces of foam in all');
    // Enough pieces for every splash that has not yet faded.
    assert(FOAM.kicks >= Math.ceil(FOAM.kick.seconds * KICK.hz * 2), 'a splash would be taken away before it had faded');
    assert(FOAM.hands >= Math.ceil((FOAM.hand.seconds * STROKE.rate) / Math.PI), 'a ring would be taken away before it had faded');
    const STEP = 0.01;
    for (let i = 0; i < SWIMMERS.length; i++) {
      const lap = loopLength(SWIMMERS[i]) / SWIM_SPEED;
      const born = new Array<number>(FOAM.each).fill(0);
      let seen = 0;
      for (let j = 0; j < FOAM.each; j++) {
        const look = j < FOAM.kicks ? FOAM.kick : j < FOAM.kicks + FOAM.hands ? FOAM.hand : FOAM.wall;
        foamAt(0, i, j, G);
        for (let t = STEP; t < lap + 3; t += STEP) {
          foamAt(t, i, j, F);
          assert(F.bright >= 0 && F.bright <= look.bright + 1e-9 && F.size >= 0 && F.size <= look.to + 1e-9, 'a piece of foam is out of range');
          if (F.bright > 0 && G.bright > 0 && Math.hypot(F.x - G.x, F.z - G.z) < 1e-9) {
            // The same piece as a moment ago: it has not moved at all, it has spread, and (once it is up) it has dimmed.
            assert(F.size >= G.size - 1e-9, `a piece of foam shrinks at ${t.toFixed(2)}s`);
            if (F.bright > G.bright) assert(F.size < look.from + (look.to - look.from) * 0.25, 'a piece of foam brightens again after it has spread');
            seen++;
          } else if (F.bright > 0) {
            // A new piece, somewhere else: the old one had faded right out first, and the new one starts small and comes up from nothing.
            assert(G.bright < look.bright * 0.06, `a piece of foam (${j}) is snatched away at ${t.toFixed(2)}s, still ${G.bright.toFixed(2)} bright`);
            assert(F.size < look.from + (look.to - look.from) * 0.1 && F.bright < look.bright * 0.5, 'a piece of foam appears full grown');
            born[j]++;
            // Where it is born: a kick's at a foot, a stroke's ahead of a shoulder, the wall's behind the feet, all within the swimmer's own length of them.
            swimAt(t, i, A);
            const fwd = (F.x - A.x) * Math.sin(A.heading) + (F.z - A.z) * Math.cos(A.heading);
            const side = Math.abs((F.x - A.x) * Math.cos(A.heading) - (F.z - A.z) * Math.sin(A.heading));
            if (j < FOAM.kicks) assert(Math.abs(fwd + SWIMMER.feet * SWIMMER.scale) < 0.03 && Math.abs(side - FOAM.footOut * SWIMMER.scale) < 0.03, `a kick's splash is born ${fwd.toFixed(2)} along and ${side.toFixed(2)} out`);
            else if (j < FOAM.kicks + FOAM.hands) assert(Math.abs(fwd - FOAM.handAhead * SWIMMER.scale) < 0.03 && Math.abs(side - FOAM.handOut * SWIMMER.scale) < 0.03, `a hand's ring is born ${fwd.toFixed(2)} along and ${side.toFixed(2)} out`);
            else assert(Math.abs(fwd + SWIMMER.feet * SWIMMER.scale) < 0.03 && side < 0.03, 'the push off the wall is not at the feet');
          }
          G.x = F.x; G.z = F.z; G.size = F.size; G.bright = F.bright;
        }
      }
      assert(seen > 1000, 'the foam is never seen');
      // A splash for every time a foot comes up, a ring for every hand, a push at each wall.
      const kicks = born.slice(0, FOAM.kicks).reduce((n, v) => n + v, 0);
      const hands = born.slice(FOAM.kicks, FOAM.kicks + FOAM.hands).reduce((n, v) => n + v, 0);
      assert(Math.abs(kicks - (lap + 3) * KICK.hz * 2) <= FOAM.kicks, `swimmer ${i}: ${kicks} splashes for ${((lap + 3) * KICK.hz * 2).toFixed(0)} kicks`);
      assert(Math.abs(hands - ((lap + 3) * STROKE.rate) / Math.PI) <= FOAM.hands, `swimmer ${i}: ${hands} rings for ${(((lap + 3) * STROKE.rate) / Math.PI).toFixed(0)} strokes`);
      assert(born[FOAM.each - 1] >= 2 && born[FOAM.each - 1] <= 3, `swimmer ${i} pushes off a wall ${born[FOAM.each - 1]} times a loop`);
    }
    // In time with the legs: a splash is born on the left as the left leg comes right up, and on the right as the right one does.
    for (let k = 0; k < 12; k++) {
      const t = ((k + 0.5) * Math.PI - 0 * KICK.apart) / (KICK.hz * Math.PI * 2);
      const leg = k % 2;
      assert(legAt(t, 0, leg) > KICK.swing * 0.999, `no foot is up at ${t.toFixed(2)}s`);
      foamAt(t + 0.03, 0, ((k % FOAM.kicks) + FOAM.kicks) % FOAM.kicks, F);
      swimAt(t, 0, A);
      const out = (F.x - A.x) * Math.cos(A.heading) - (F.z - A.z) * Math.sin(A.heading);
      assert(F.bright > 0 && F.size < FOAM.kick.from * 1.3 && (leg ? out > 0 : out < 0), `the splash at ${t.toFixed(2)}s is not at the foot that kicked`);
    }
    assert(Math.abs(kickPhase(1, 0) - kickPhase(0, 0) - KICK.hz * Math.PI * 2) < 1e-9, 'the kick is not at the rate it says');
    // A second or so, small, and never a blanket of white: the foam is dimmer than white and smaller than the swimmer is wide.
    assert(FOAM.kick.seconds > 0.7 && FOAM.kick.seconds < 1.6 && FOAM.kick.to < SWIMMER.width * SWIMMER.scale * 0.5 && FOAM.kick.bright <= 0.7, 'a kick\'s splash is a cloud');
    assert(FOAM.wall.to < 0.35 && FOAM.hand.bright < FOAM.kick.bright, 'the rings outshine the kick');
    // The foam of a turn at the wall stays in the pool.
    for (let i = 0; i < SWIMMERS.length; i++) {
      for (const d of [0.02, farTurnEnds(i) + 0.02]) {
        foamAt((d / SWIM_SPEED) - (SWIMMERS[i].start * loopLength(SWIMMERS[i])) / SWIM_SPEED + (2 * loopLength(SWIMMERS[i])) / SWIM_SPEED, i, FOAM.each - 1, F);
        assert(F.bright > 0, `no push off the wall for swimmer ${i}`);
        assert(F.z - FOAM.wall.to > POOL.far && F.z + FOAM.wall.to < POOL.near && Math.abs(F.x) - FOAM.wall.to > POOL.inner - 0.06, 'the push off the wall is on the kerb');
      }
    }
    // One draw call for all of it, added to the water's own light, nothing made on a tick; the old still foam is gone.
    const foam = foamGeometry();
    const count = foam.getAttribute('position').count;
    foam.computeBoundingBox();
    assert(count < 300 && foam.boundingBox!.max.y === 0 && Math.abs(foam.boundingBox!.max.x - 1) < 1e-6, `a piece of foam is ${count} vertices`);
    const hue = foam.getAttribute('color');
    let rim = 0;
    for (let n = 0; n < count; n++) if (Math.hypot(foam.getAttribute('position').getX(n), foam.getAttribute('position').getZ(n)) > 0.99) rim = Math.max(rim, hue.getX(n));
    assertEqual(rim, 0, 'how bright the rim of a piece of foam is');
    foam.dispose();
    assert(/function Foam\(\)[\s\S]*?<instancedMesh ref=\{ref\} args=\{\[undefined, undefined, FOAM_PIECES\]\}[\s\S]*?blending=\{THREE\.AdditiveBlending\} depthWrite=\{false\}/.test(life), 'the foam is not one instanced mesh, or is not added to the water');
    assert(/foamAt\(t, Math\.floor\(n \/ FOAM\.each\), n % FOAM\.each, BIT\)/.test(life) && /<Foam \/>/.test(life), 'the foam is not put where foamAt says, or is not mounted');
    assert(!/foamParts|kickAt/.test(life), 'the still foam that rode along behind a swimmer is still there');
    const c = hex(FOAM_HUE);
    assert(c[0] + c[1] + c[2] < 740 && c[2] >= c[0], 'the foam is pure white');
    // Arms go over without stopping, and the swimmers are not in step.
    assert(strokeAt(10, 0) > strokeAt(9, 0) && Math.abs(strokeAt(5, 0) - strokeAt(5, 1)) > 0.5, 'the arms stop, or are in step');
    // The swimmer: a cap, a suit; arms as one piece through the shoulders.
    for (const s of SWIMMERS) {
      for (const hue of [s.cap, s.suit]) assert(nearestFace(hue) >= 28, `${hue} is ${nearestFace(hue).toFixed(0)} from a face color`);
      const body = measure(swimmerBodyParts(s.cap, s.suit, s.skin));
      const leg = measure(legParts());
      assert(body.count + leg.count * 2 < 1300, `a swimmer's body is ${body.count + leg.count * 2} vertices`);
      // From the top of the head to the toes, the legs hung from the hips.
      assert(body.box.max.z - (-SWIMMER.hips + leg.box.min.z) > 0.45 && body.box.max.x - body.box.min.x <= SWIMMER.width + 0.01, 'a swimmer is not long and thin');
    }
    const arms = measure(swimmerArmParts('#e0b48c'));
    assert(arms.box.max.z > SHOULDER.arm - 0.01 && arms.box.min.z < -SHOULDER.arm + 0.01 && arms.count < 400, 'the arms do not reach forward and back');
  });

  test('a child comes down the spiral slide and lands in the right-hand pool with a splash, again and again', () => {
    const P = { x: 0, y: 0, z: 0, heading: 0 };
    const Q = { x: 0, y: 0, z: 0, heading: 0 };
    // The slide's line: one unbroken way down, never climbing, round the post more than once, out over the kerb.
    let turned = 0;
    for (let k = 0; k < 400; k++) {
      slideAt(k / 400, P);
      slideAt((k + 1) / 400, Q);
      const step = Math.hypot(Q.x - P.x, Q.y - P.y, Q.z - P.z);
      assert(step < (SLIDE_LENGTH / 400) * 1.6 && step > (SLIDE_LENGTH / 400) * 0.5, `the slide jumps at ${k}`);
      assert(Q.y <= P.y + 1e-6, `the slide climbs at ${k}`);
      let d = Q.heading - P.heading;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      assert(Math.abs(d) < 0.12, `the slide kinks at ${k}`);
      turned += Math.abs(d);
      // Nothing of it over the tray: the flume's inner edge stays outside the wall's inner face.
      const wx = SLIDE_CORNER.x + P.x;
      const wz = SLIDE_CORNER.z + P.z;
      assert(wx - SLIDE.half > inX + 0.005 || wz + SLIDE.half < -inZ - 0.005, `the flume is over the tray at ${k}`);
      // Over the wall it clears the corner's slab.
      if (wx < outX && wz > -outZ) assert(P.y > WH + 0.07 + 0.05, `the flume cuts through the corner at ${k}`);
    }
    assert(turned > Math.PI * 2 && SLIDE.turns >= 1 && SLIDE.rFoot > SLIDE.rTop + 0.15, 'the flume is not a spiral seen from above');
    assert(SLIDE_BEND > 0.4 && SLIDE_BEND < 0.8, 'the slide is all spiral or all chute');
    slideAt(1, P);
    const mouthX = SLIDE_CORNER.x + P.x;
    const mouthZ = SLIDE_CORNER.z + P.z;
    assert(mouthX > POOL.inner + 0.3 && mouthX < POOL.outer - 0.3 && mouthZ > POOL.far + 0.3 && mouthZ < POOL.near, 'the slide does not let out into the pool');
    assert(P.y > WATER_Y + 0.03 && P.y < WATER_Y + 0.2, 'the mouth of the slide is under the water, or high above it');
    assert(Math.abs(SPLASH_AT.z - mouthZ) < 0.01 && SPLASH_AT.x > mouthX && SPLASH_AT.x - mouthX < 0.2, 'the splash is not at the mouth of the slide');
    // The splash is in the water, clear of the swimmer in that pool.
    const SPLASH_R = SPLASH.from + SPLASH.grow;
    assert(SPLASH_AT.x + SPLASH_R + 0.12 < POOL.outer && SPLASH_AT.x - SPLASH_R - 0.12 > POOL.inner, 'the splash is on the kerb');
    const right = SWIMMERS.filter((s) => s.side === 1);
    for (const s of right) assert(s.far - (SWIMMER.length / 2) * SWIMMER.scale > SPLASH_AT.z + SPLASH_R + 0.4, 'a swimmer swims through the splash');
    // The flume itself: a half pipe along that line, light.
    const flume = flumeGeometry();
    const count = flume.getAttribute('position').count;
    flume.dispose();
    assert(count > 1000 && count < 3000, `the flume is ${count} vertices`);
    // The ride: on the slide all the way down, grown out of nothing at the top and gone at the mouth; then the splash; then a wait.
    const R = { u: 0, size: 0, splash: 0 };
    let lastU = -1;
    let rode = 0;
    let splashed = 0;
    let waited = 0;
    let lastSize = 0;
    let lastSplash = 0;
    for (let t = 0; t < RIDE.seconds; t += 0.02) {
      rideAt(t, R);
      assert(R.size >= 0 && R.size <= 1 && R.splash >= 0 && R.splash <= 1, 'the ride is out of range');
      assert(Math.abs(R.size - lastSize) < 0.7, `the child pops at ${t.toFixed(2)}s`);
      lastSize = R.size;
      if (R.size > 0) {
        assert(R.u >= lastU && R.splash === 0, 'the child goes back up the slide, or splashes before landing');
        lastU = R.u;
        rode++;
      } else if (R.splash > 0) {
        assert(R.splash >= lastSplash, 'the splash shrinks');
        lastSplash = R.splash;
        splashed++;
      } else waited++;
    }
    assert(rode > 250 && splashed > 100 && waited > 150, `the ride is ${rode} riding, ${splashed} splashing, ${waited} waiting`);
    // Slow enough to follow, quick enough to be a slide, and faster all the way down: they set off at a push and are going several times that at the mouth.
    const speed = SLIDE_LENGTH / (RIDE.seconds * RIDE.down);
    assert(speed > 0.3 && speed < 1.2, `the child slides at ${speed.toFixed(2)} a second`);
    let lastStep = 0;
    for (let t = 0.02; t < RIDE.seconds * RIDE.down - 0.02; t += 0.02) {
      rideAt(t, R);
      const u0 = R.u;
      rideAt(t + 0.02, R);
      assert(R.u - u0 > lastStep - 1e-9, `the child slows at ${t.toFixed(2)}s`);
      lastStep = R.u - u0;
    }
    rideAt(0.02, R);
    const first = (R.u * SLIDE_LENGTH) / 0.02;
    assert(first > 0.15 && first < speed * 0.6 && (lastStep * SLIDE_LENGTH) / 0.02 > speed * 1.4 && (lastStep * SLIDE_LENGTH) / 0.02 < 2, `the child sets off at ${first.toFixed(2)} a second and ends at ${((lastStep * SLIDE_LENGTH) / 0.02).toFixed(2)}`);
    rideAt(RIDE.seconds * RIDE.down * 0.5, R);
    assertEqual(R.size, 1, 'the child half way down');
    // The child: arms up, small; the splash: a ring and a crown of drops.
    const rider = measure(riderParts());
    assert(rider.box.max.y > 0.24 && rider.count < 1600 && RIDER_SCALE >= 1 && RIDER_SCALE < 1.6, 'the child is not a child with arms up');
    const splash = measure(splashParts());
    assert(splash.box.max.x > 1.2 && splash.box.max.y < 0.01 && splash.count < 400, 'the splash is not a flat ring with drops round it');
  });

  test('the child is IN the flume all the way down, and the splash is where the chute really ends (David, 14 Dec 2026: "the kid going down the slide is off the slide")', () => {
    /*
      The flume as it is DRAWN: flumeGeometry's own vertices, stood
      where ThemedArena.tsx stands the far right corner's piece
      (CORNER_TOWERS, by structure below). The line down the middle of
      its bed is the middle vertex of each row across it. The child as
      they are DRAWN: riderAt, which the life puts them at and nothing
      else. The one is held to the other at every moment of the ride.
    */
    const arena = code('src/arena/ThemedArena.tsx');
    assert(/CORNER_TOWERS\.map\(\(\{ x, z \}, i\) => \(\s*<group key=\{`corner-\$\{i\}`\} position=\{\[x, 0, z\]\}>/.test(arena), 'ThemedArena.tsx no longer stands the corners\' pieces at CORNER_TOWERS');
    const corner = CORNER_TOWERS[1];
    assert(corner.x > 0 && corner.z < 0, 'the second corner is not the far right one');
    assertEqual(SLIDE_CORNER.x, corner.x, 'where the slide is measured from, across');
    assertEqual(SLIDE_CORNER.z, corner.z, 'where the slide is measured from, along');
    const flume = flumeGeometry();
    const fp = flume.getAttribute('position');
    // Each strip across the flume is six faces of six corners; the first corner of the fourth face of a strip is the middle of the bed.
    const ACROSS = 6;
    const rows = fp.count / (ACROSS * 6);
    const line: [number, number, number][] = [];
    for (let i = 0; i < rows; i++) {
      const n = (i * ACROSS + 3) * 6;
      line.push([corner.x + fp.getX(n), fp.getY(n), corner.z + fp.getZ(n)]);
      // It IS the lowest corner of its row: the bottom of the trough.
      for (let j = 0; j < ACROSS; j++) assert(fp.getY((i * ACROSS + j) * 6) >= fp.getY(n) - 1e-6, 'the middle of the flume is not its lowest line');
    }
    const last = (rows - 1) * ACROSS * 6 + 3 * 6 + 1;
    line.push([corner.x + fp.getX(last), fp.getY(last), corner.z + fp.getZ(last)]);
    // The trough is as wide as it says: its lip is `half` from the middle, give or take the turn of the pipe.
    const lip = Math.hypot(fp.getX(0) - fp.getX(18), fp.getZ(0) - fp.getZ(18));
    assert(lip > SLIDE.half * 0.9 && lip <= SLIDE.half + 1e-6, `the flume's lip is ${lip.toFixed(3)} from its middle`);
    flume.dispose();
    /** How far a point is from the line down the middle of the drawn flume, and how far along that line the nearest place is (0..1). */
    const off = (x: number, y: number, z: number) => {
      let least = 99;
      let where = 0;
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, ay, az] = line[i];
        const [bx, by, bz] = line[i + 1];
        const len2 = (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2;
        const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay) + (z - az) * (bz - az)) / len2));
        const d = Math.hypot(x - ax - (bx - ax) * k, y - ay - (by - ay) * k, z - az - (bz - az) * k);
        if (d < least) { least = d; where = (i + k) / (line.length - 1); }
      }
      return { least, where };
    };
    const C = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, size: 0, splash: 0 };
    const N = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, size: 0, splash: 0 };
    let worst = 0;
    let lastWhere = -1;
    let seen = 0;
    for (let t = 0; t < RIDE.seconds; t += 0.01) {
      riderAt(t, C);
      if (C.size <= 0) continue;
      seen++;
      const { least, where } = off(C.x, C.y - RIDER_SITS, C.z);
      worst = Math.max(worst, least);
      // In the trough: far nearer the middle of the bed than its lip, at every moment.
      assert(least < SLIDE.half * 0.25, `the child is ${least.toFixed(3)} off the middle of the flume at ${t.toFixed(2)}s (the trough is ${SLIDE.half} either side)`);
      // Sitting on the bed, not through it and not hovering over it.
      assert(RIDER_SITS >= 0 && RIDER_SITS < 0.03, 'the child floats over the flume');
      // Going down it, never back up it or across the spiral from one turn to the next.
      assert(where >= lastWhere - 1e-6 && (lastWhere < 0 || where - lastWhere < 0.03), `the child jumps along the flume at ${t.toFixed(2)}s`);
      lastWhere = where;
      // Facing the way they are going, feet first, and tipped forward no further than the flume slopes.
      riderAt(t + 0.01, N);
      if (N.size > 0 && Math.hypot(N.x - C.x, N.z - C.z) > 1e-5) {
        const go = Math.atan2(N.x - C.x, N.z - C.z);
        let d = Math.abs(go - C.heading);
        if (d > Math.PI) d = Math.PI * 2 - d;
        assert(d < 0.25, `the child faces ${C.heading.toFixed(2)} and is going ${go.toFixed(2)} at ${t.toFixed(2)}s`);
        const falls = Math.atan2(C.y - N.y, Math.hypot(N.x - C.x, N.z - C.z));
        assert(C.pitch > 0 && Math.abs(C.pitch - falls) < 0.75, `the child is tipped ${C.pitch.toFixed(2)} where the flume falls ${falls.toFixed(2)} at ${t.toFixed(2)}s`);
        assert(Math.abs(N.pitch - C.pitch) < 0.05, 'the child tips over with a jerk');
      }
    }
    note(`${WHAT.name}: the child is never more than ${worst.toFixed(4)} from the middle of the drawn flume's bed`);
    assert(seen > 600 && lastWhere > 0.95, `the child is seen for ${seen} moments and gets ${lastWhere.toFixed(2)} of the way down`);
    assert(slidePitch(0.1) > 0.1 && slidePitch(0.1) < 0.6 && slidePitch(0.95) > slidePitch(0.1) + 0.3 && RIDER_TIPS > 0.4 && RIDER_TIPS <= 1, 'the child is not tipped to the flume');
    // The life puts the child exactly there, and the splash exactly at SPLASH_AT.
    assert(/riderAt\(t, RIDER\);/.test(life) && /g\.position\.set\(RIDER\.x, RIDER\.y, RIDER\.z\);/.test(life), 'the life does not put the child where riderAt says');
    assert(/g\.rotation\.set\(RIDER\.pitch \* RIDER_TIPS, RIDER\.heading, 0, 'YXZ'\);/.test(life), 'the life does not turn the child to the flume');
    assert(!/SLIDE_CORNER|slideAt/.test(life), 'the life works out the child\'s place a second way');
    assert(/position=\{\[SPLASH_AT\.x, WATER_Y \+ 0\.008, SPLASH_AT\.z\]\}/.test(life), 'the splash is not at SPLASH_AT');
    // The splash: in the water just beyond the last of the drawn flume, on its line.
    const mouth = line[line.length - 1];
    assert(Math.abs(SPLASH_AT.z - mouth[2]) < 0.01 && SPLASH_AT.x - mouth[0] > 0 && SPLASH_AT.x - mouth[0] < 0.1, `the splash is at (${SPLASH_AT.x.toFixed(2)}, ${SPLASH_AT.z.toFixed(2)}) and the chute ends at (${mouth[0].toFixed(2)}, ${mouth[2].toFixed(2)})`);
    assert(mouth[1] > WATER_Y && mouth[1] < WATER_Y + 0.2, 'the chute does not end just over the water');
    // And the last the child is seen is at the mouth.
    riderAt(RIDE.seconds * RIDE.down - 0.03, C);
    assert(C.size > 0 && Math.hypot(C.x - mouth[0], C.z - mouth[2]) < 0.2, 'the child vanishes before the mouth of the chute');
  });

  test('a swim ring drifts at the near end of the right-hand pool and the sun glints on the water, drifting with it', () => {
    const D = { x: 0, z: 0, spin: 0, bob: 0 };
    const E = { x: 0, z: 0, spin: 0, bob: 0 };
    const right = SWIMMERS.filter((s) => s.side === 1);
    let moved = 0;
    for (let t = 0; t < 300; t += 0.25) {
      driftAt(t, D);
      driftAt(t + 0.25, E);
      const out = ADRIFT.radius + ADRIFT.tube;
      assert(D.x - out > POOL.inner + 0.01 && D.x + out < LANE.rope - 0.02, `the ring is on the kerb or the rope at ${t}s`);
      assert(D.z + out < POOL.near - 0.01, `the ring is on the near kerb at ${t}s`);
      for (const s of right) assert(D.z - out > s.near + (SWIMMER.length / 2) * SWIMMER.scale * 0.5, `the ring is in the swimmer's way at ${t}s`);
      const step = Math.hypot(E.x - D.x, E.z - D.z);
      assert(step < 0.02, `the ring darts at ${t}s`);
      moved += step;
      assert(Math.abs(D.bob) < 0.02, 'the ring jumps out of the water');
    }
    assert(moved > 1.5, 'the ring never drifts');
    const ring = driftRingGeometry();
    assert(ring.getAttribute('color') !== undefined && ring.getAttribute('position').count < 1000, 'the ring is not a striped ring');
    ring.dispose();
    // The glints: on both pools, in the water a phone shows, swelling from nothing and going back to it, carried the way the water's pattern goes.
    const G = { x: 0, z: 0, size: 0 };
    const H = { x: 0, z: 0, size: 0 };
    assert(GLINTS_EACH >= 8 && GLINTS_EACH <= 24 && GLINT_SIZE > 0.08 && GLINT_SIZE < 0.25, 'too few glints, or too many, or too big');
    const lit = [0, 0];
    for (let i = 0; i < GLINTS_EACH * 2; i++) {
      for (let t = 0; t < 30; t += 0.1) {
        glintAt(t, i, G);
        assert(G.size >= 0 && G.size <= 1, 'a glint is out of range');
        const across = Math.abs(G.x);
        assert(across > POOL.inner + 0.05 && across < POOL.inner + 1.1 && G.z > POOL.far + 0.05 && G.z < POOL.near - 0.05, `a glint is out of the water at (${G.x.toFixed(2)}, ${G.z.toFixed(2)})`);
        assert((i < GLINTS_EACH) === G.x < 0, 'a glint is in the other pool');
        glintAt(t + 0.1, i, H);
        // When it moves, it is either drifting with the water or it has gone and come up elsewhere, which it only does at nothing.
        const jump = Math.hypot(H.x - G.x, H.z - G.z);
        if (jump > 0.05) assert(G.size < 0.02 || H.size < 0.02, 'a glint jumps while it is lit');
        else if (G.size > 0.1) assert(Math.abs((G.z - H.z) / 0.1 - FLOW) < 0.001, 'a glint does not drift with the water');
        if (G.size > 0.5) lit[i < GLINTS_EACH ? 0 : 1]++;
      }
    }
    assert(lit[0] > 500 && lit[1] > 500, 'a pool has no glints');
    assert(GLINT_SECONDS > 2.5, 'the glints flash');
    const star = glintGeometry();
    star.computeBoundingBox();
    assert(star.boundingBox!.max.y - star.boundingBox!.min.y < 0.001 && star.getAttribute('position').count <= 24, 'a glint is not one flat star');
    star.dispose();
  });

  test('the lifeguard looks up the pool and down it, and the parasols stir: slowly, and never still for long', () => {
    let lo = 9;
    let hi = -9;
    for (let t = 0; t < 40; t += 0.05) {
      const a = watchAt(t);
      lo = Math.min(lo, a);
      hi = Math.max(hi, a);
      assert(Math.abs(watchAt(t + 0.05) - a) < 0.03, 'the lifeguard snaps round');
      assert(Math.abs(fringeAt(t + 0.05, 3) - fringeAt(t, 3)) < 0.02 && Math.abs(fringeAt(t, 3)) < 0.12, 'a fringe whips about');
    }
    assert(hi > 0.5 && lo < -0.5 && hi < 1.2, 'the lifeguard does not look about');
    assert(Math.abs(fringeAt(1, 1) - fringeAt(1, 5)) > 0.005, 'the parasols stir in step');
  });
});

suite(`${WHAT.name} · what it is built of`, () => {
  test('the walls are a pool\'s walls all the way round, stay on the walls, and are light enough to draw twice', () => {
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
      top = Math.max(top, y);
      assert(Math.abs(x) < outX + 0.03 && Math.abs(z) < outZ + 0.03, `a piece of the walls is out over the water at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      // Nothing on an inner face stands a centimetre proud of the wall the dice bounce off; nothing above the coping hangs over the tray at all.
      const proud = Math.min(inX - Math.abs(x), inZ - Math.abs(z));
      assert(proud <= 0.0099, `a piece of the walls is ${proud.toFixed(3)} over the tray at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      if (y > WH + COPING + 0.001) assert(proud <= 0.0045, `something on a wall top hangs ${proud.toFixed(3)} over the tray at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      if (y > WH + 0.02) {
        if (x < -inX && Math.abs(z) < inZ) sides.left++;
        else if (x > inX && Math.abs(z) < inZ) sides.right++;
        else if (z < -inZ && Math.abs(x) < inX) sides.far++;
        else if (z > inZ && Math.abs(x) < inX) sides.near++;
      }
    }
    whole.dispose();
    // Low: a ladder's rails are the tallest things on a wall, and they hide nobody in the pen behind the far wall.
    assert(top > WH + 0.15 && top < WH + 0.3, `the walls' tops reach ${(top - WH).toFixed(2)} above the wall`);
    // The coping is warm sandstone, not cream: a long way from white, and from an ivory dice.
    const stone = hex(STONE);
    assert(stone[0] > stone[2] + 55 && stone[0] + stone[1] + stone[2] < 540 && apart(stone, IVORY) > 22, `the coping is pale (${STONE})`);
    // Let into it: a row of small tiles along the inner edge, inside the wall, and a rosette on every wall where nothing lies.
    assert(TRIM.tile < TRIM.pitch && TRIM.inset - TRIM.tile / 2 > 0.01 && TRIM.rosette * 1.5 < TUNING.tray.wallThickness / 2 - ROPE.inset, 'the tiles let into the coping run off it, or under the rope');
    assertEqual(ROSETTES.length, 3, 'how many kinds of wall have rosettes');
    for (const list of ROSETTES) assert(list.length >= 2, 'a wall has fewer than two rosettes');
    const duck = measure(duckParts());
    assert(duck.box.max.y < 0.2 && duck.box.max.x - duck.box.min.x < 0.16 && duck.count < 900, 'the rubber duck is big, or heavy');
    assert(sides.left > 3000 && sides.right > 3000 && sides.far > 1500 && sides.near > 1500, `a wall is bare: ${JSON.stringify(sides)}`);
    // The two long walls carry the same things at the same places, in other colors.
    assert(Math.abs(sides.left - sides.right) < sides.left * 0.02, `the long walls differ: ${sides.left} against ${sides.right}`);
    // The rope fits along the coping's outer edge; the ladders are clear of the corners and of one another.
    assert(ROPE.inset - ROPE.r > 0.01 && ROPE.pitch > ROPE.long + 0.01, 'the lane rope hangs off the wall, or its floats run together');
    assert(LADDERS.length === 2 && LADDERS[0] > 1.5 && LADDERS[1] < outZ * 2 - 1.5 && LADDERS[1] - LADDERS[0] > 2, 'the ladders are in the corners');
    assert(LADDER.r * 2 + 0.03 < TUNING.tray.wallThickness, 'a ladder\'s rails are wider than the wall');
    assert(BUOY.r + BUOY.tube < TUNING.tray.wallThickness / 2 - ROPE.inset + 0.06, 'a lifebuoy is wider than the coping it lies on');
    // A lifebuoy is a ring in two colors; the pool's toys are four, none a face color.
    const buoy = fuse(lifebuoyParts());
    const hue = buoy.getAttribute('color');
    const seen = new Set<string>();
    for (let i = 0; i < hue.count; i++) seen.add(`${hue.getX(i).toFixed(2)},${hue.getY(i).toFixed(2)},${hue.getZ(i).toFixed(2)}`);
    buoy.dispose();
    assertEqual(seen.size, 2, 'how many colors a lifebuoy is');
    assertEqual(TOYS.length, 4, 'how many colors of toy');
    for (const toy of TOYS) assert(nearestFace(toy) >= 30, `${toy} is ${nearestFace(toy).toFixed(0)} from a face color`);
  });

  test('the lifeguard\'s chair and the slide stand on the far corners, small, and nothing of either is over the tray', () => {
    const chair = measure([...chairParts(), ...guardHeadParts().map((p) => ({ ...p }))]);
    const slide = measure(slideParts());
    note(`${WHAT.name}: the chair is ${chair.count} vertices, the slide ${slide.count}`);
    assert(chair.count < 3000 && slide.count < 5000, 'a corner piece is heavy');
    // Up to about 1.3 above the wall, as the playbook asks.
    assert(chair.box.max.y < WH + 1.36 && slide.box.max.y < WH + 1.36, `a corner piece is ${(Math.max(chair.box.max.y, slide.box.max.y) - WH).toFixed(2)} above the wall`);
    // The left corner's piece is drawn about the corner at (-wall, far): toward the tray is +x and +z there. Above the wall, nothing reaches the tray.
    for (const [name, parts, towardX] of [['chair', chairParts(), 1], ['slide', slideParts(), -1]] as const) {
      const g = fuse(parts);
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) * towardX;
        const z = pos.getZ(i);
        // (The corner's own slab is a finger wider than the wall, as the near posts' caps are; what stands on it is what is measured.)
        const over = pos.getY(i) > WH + 0.08 && x > TUNING.tray.wallThickness / 2 + 0.001 && z > TUNING.tray.wallThickness / 2 + 0.001;
        assert(!over, `the ${name} is over the tray at (${pos.getX(i).toFixed(2)}, ${pos.getY(i).toFixed(2)}, ${z.toFixed(2)})`);
      }
      g.dispose();
    }
    // The shade stands outward and back of the chair, so the lifeguard is seen from above and the cabanas are not hidden.
    assert(CHAIR.shadeX < CHAIR.x - 0.08 && CHAIR.shadeZ < CHAIR.z - 0.1 && CHAIR.shadeR < 0.36, 'the shade is over the lifeguard');
    // On the posts by the player: a lifebuoy and a kickboard, flat and small.
    for (const parts of [buoyTrayParts(), boardTrayParts()]) {
      const piece = measure(parts);
      assert(piece.box.max.x - piece.box.min.x < 0.6 && piece.box.max.y < 0.16 && piece.count < 1500, 'what is on a post is big, or tall, or heavy');
    }
  });

  test('what stands on the paving is what it is from above, and light', () => {
    const lounger = measure(loungerParts('#da7e6a', 3));
    assert(Math.abs(lounger.box.max.z - lounger.box.min.z - LOUNGER.long) < 0.2 && lounger.box.max.y > 0.3 && lounger.box.max.y < 0.6 && lounger.count < 1500, 'a lounger is not a long low seat with its head raised');
    const shade = measure(parasolParts('#da7e6a'));
    assert(shade.box.max.x > PARASOL.r - 0.05 && shade.box.max.y < 1.15 && PARASOL.panels === 8, 'a parasol is not a low round shade in eight panels');
    const fringe = measure(fringeParts('#da7e6a'));
    assert(fringe.box.max.x > PARASOL.r && fringe.box.max.x < PARASOL.r + 0.14 && fringe.box.max.y <= 0.001 && fringe.count === PARASOL.fringe * 15, 'the fringe does not hang out from the rim all the way round');
    const rack = measure(towelRackParts(2));
    assert(rack.box.max.y < 0.6 && rack.count < 1500 && RACK_TOWELS === 3, 'the towel rack is tall or heavy');
    const shower = measure(showerParts());
    assert(shower.box.max.y > 0.8 && shower.box.max.y < 1.0 && shower.box.max.x < 0.35, 'the shower is not a post over a round tray');
    const palm = measure(palmParts(4));
    assert(palm.box.max.x > PALM.reach * 0.7 && palm.box.max.y < 1.0 && palm.count < 1200 && PALM.outer >= 7, 'a palm is not a rosette of fronds on a short trunk');
    // Nothing here is wider than twice the wall is high ("what is this giant blob").
    for (const piece of [lounger, shade, rack, shower, palm]) {
      assert(piece.box.max.x - piece.box.min.x < 2.8 && piece.box.max.z - piece.box.min.z < 2.8, 'a piece on the paving looms');
    }
  });

  test('the floor is a mosaic of small cobalt and navy tiles: dark, blue, even, a band of waves round it and a sun in the middle', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
    const patch = (x: number, y: number, size: number) => {
      const c = [0, 0, 0];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / (size * size);
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // The field, in places a long way apart, each patch several tiles across: one even deep blue.
    const field = [patch(32, 32, 12), patch(64, 32, 12), patch(32, 50, 12), patch(66, 52, 12), patch(48, 40, 12)];
    for (const c of field) {
      // Cobalt going to navy: blue far over green and green over red. Never the Aquarium's teal (green as strong as blue), never blue gray.
      assert(c[2] > c[1] + 55 && c[1] > c[0] + 8 && c[2] > c[0] * 2.5, `the floor is not cobalt: ${c.map(Math.round)}`);
      assert(sum(c) < 250, `the floor is pale: ${c.map(Math.round)}`);
      assert(Math.abs(sum(c) - sum(field[0])) < 22, `the floor is blotchy: ${c.map(Math.round)} against ${field[0].map(Math.round)}`);
      assert(apart(c, IVORY) >= 70, `the floor is only ${apart(c, IVORY).toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        // The Blue face is the near one: the floor is a long way darker and duller than it.
        assert(apart(c, hex(face)) >= (name === 'Blue' ? 38 : 60), `the floor is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
      assert(lab(c)[0] < lab(hex(FACES.Blue))[0] - 12, 'the floor is as light as the Blue face');
    }
    note(`the floor is ${field[0].map(Math.round)}: ${apart(field[0], IVORY).toFixed(0)} from an ivory dice in Lab, ${apart(field[0], hex(FACES.Blue)).toFixed(0)} from the Blue face`);
    // A long way from the Aquarium's teal tile and the Train Station's blue gray.
    assert(apart(field[0], hex(ARENA_THEMES.aquarium.floor.a)) > 30, 'the floor is the Aquarium\'s again');
    // Tiles: a dark joint every tile, both ways, forty tiles across the board.
    let joints = 0;
    for (let x = 12; x < 100; x++) if (sum(at(x, 41)) < sum(at(x - 1, 41)) - 25) joints++;
    assert(joints >= 20 && joints <= 44, `${joints} joints across the floor`);
    // The band of waves round the edge: paler blue, never near white.
    let wave = 0;
    for (let y = 12; y < 26; y++) for (let x = 14; x < 98; x++) if (sum(at(x, y)) > 400) wave++;
    assert(wave > 80, `no wave along the near edge (${wave})`);
    // The sun in the middle: ochre, far duller than the Yellow face, rays of ochre and dull coral.
    const sun = patch(54, 100, 4);
    assert(sun[0] > sun[2] + 30 && sun[1] > sun[2] + 15 && apart(sun, hex(FACES.Yellow)) > 30 && apart(sun, hex(FACES.Orange)) > 30, `no ochre sun in the middle: ${sun.map(Math.round)}`);
    let ochre = 0;
    let coral = 0;
    for (let y = 76; y < 128; y++) {
      for (let x = 28; x < 84; x++) {
        const [r, g, b] = at(x, y);
        if (r > b + 70 && g > b + 40) ochre++;
        else if (r > g + 50 && r > b + 50) coral++;
      }
    }
    assert(ochre > 250 && coral > 60, `the sun has no rays (ochre ${ochre}, coral ${coral})`);
    // Nothing on the whole floor is nearly white.
    let brightest = 0;
    for (let i = 0; i < px.length; i += 3) brightest = Math.max(brightest, px[i] + px[i + 1] + px[i + 2]);
    assert(brightest < 640, `something on the floor is nearly white (${brightest})`);
  });

  test('the paving outside is warm stone in square pavers with a small diamond where four meet, and repeats without a seam', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    const mean = [0, 0, 0];
    let hi = 0;
    for (let i = 0; i < px.length; i += 3) {
      for (let k = 0; k < 3; k++) mean[k] += px[i + k] / (px.length / 3);
      hi = Math.max(hi, px[i] + px[i + 1] + px[i + 2]);
    }
    // Warm, toned: neither pale nor the board's blue.
    assert(mean[0] > mean[1] + 10 && mean[1] > mean[2] + 20, `the paving is not warm stone: ${mean.map(Math.round)}`);
    assert(mean[0] + mean[1] + mean[2] < 500 && mean[0] + mean[1] + mean[2] > 340 && hi < 620, `the paving is pale, or dark (${mean.map(Math.round)}, brightest ${hi})`);
    // The diamonds: darker and redder than the stone, small.
    let diamonds = 0;
    for (let i = 0; i < px.length; i += 3) if (px[i] > px[i + 1] + 38 && px[i + 1] < 120) diamonds++;
    assert(diamonds > 200 && diamonds < 128 * 128 * 0.08, `${diamonds} texels of the paving are diamonds`);
    // It tiles: the left edge of the picture meets the right, and the top the bottom.
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 60, `the paving has a seam where it repeats (${seam})`);
  });

  test('the bump is a swim ring with a beach ball in it, and the pit is the hot tub, real water with a swim ring afloat', () => {
    const ring = buildMound(theme.look.mound);
    assertEqual(ring.group.children.length, 1, 'the swim ring is more than one painted dome');
    const mesh = ring.group.children[0] as THREE.Mesh;
    const pos = mesh.geometry.getAttribute('position');
    const hue = mesh.geometry.getAttribute('color');
    assert(hue !== undefined && pos.count > 6000, 'the swim ring is not painted');
    // From its middle outward: the ball in pale panels, a dark groove, the ring in two colors, a dark line at the floor.
    const band = (from: number, to: number) => {
      const seen = new Set<string>();
      let dark = 0;
      let all = 0;
      for (let i = 0; i < pos.count; i += 3) {
        const r = Math.hypot((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3);
        if (r < from || r >= to) continue;
        all++;
        if (hue.getX(i) + hue.getY(i) + hue.getZ(i) < 0.12) dark++;
        seen.add(`${hue.getX(i).toFixed(1)},${hue.getY(i).toFixed(1)},${hue.getZ(i).toFixed(1)}`);
      }
      return { colors: seen.size, dark: dark / Math.max(all, 1) };
    };
    assert(band(0.1, 0.3).colors >= 4 && band(0.1, 0.3).dark === 0, 'no beach ball in panels in the middle');
    assert(band(0.42, 0.45).dark > 0.9, 'no dark groove between the ball and the ring');
    assert(band(0.55, 0.72).colors >= 2 && band(0.55, 0.72).dark === 0, 'no striped ring');
    assert(band(0.86, 0.95).dark > 0.9, 'no dark line where the ring meets the floor');
    ring.dispose();

    const tub = buildPit(theme.look.pit);
    // Real water fills it (Hazards.tsx draws that); here is only what stands round it and floats on it.
    let floats = 0;
    let surfaces = 0;
    tub.group.traverse((o) => {
      const flags = o.userData.hazard as { float?: boolean; surface?: boolean } | undefined;
      if (flags?.float) floats++;
      if (flags?.surface) surfaces++;
    });
    assertEqual(surfaces, 0, 'the hot tub has a shader surface as well as water');
    assert(floats >= 3, `only ${floats} things float in the hot tub`);
    assert(tub.group.children.length <= 8, `the hot tub is ${tub.group.children.length} draw calls`);
    // Over the shared pond water lies the pool's own: one sheet of it, on the clock, flat on the surface.
    assertEqual(tub.live.length, 1, 'how many moving shaders the hot tub has');
    assert(tub.live[0].uniforms.uTub.value === 1 && tub.live[0].uniforms.uTime !== undefined, 'the hot tub\'s water is not the pool\'s own, with its bench and its jets');
    tub.dispose();
    // The water in it: aqua, not pale, not the board's blue.
    const water = hex(theme.look.pit.surface);
    assert(water[2] > water[0] + 100 && water[0] + water[1] + water[2] < 440, 'the hot tub\'s water is pale');
  });

  test('the cabanas are the jail, the shop picture is there, and there is no lettering or number anywhere', () => {
    const jails = code('src/arena/jails.tsx');
    const design = jails.slice(jails.indexOf('cabanaRow: {'));
    assert(/flagL/.test(design) && /flagR/.test(design) && /rotation\.y/.test(design.slice(0, design.indexOf('\n  },\n') + 6)), 'the pennants on the cabanas do not stir');
    assert(/quad\(/.test(design), 'the cabanas have no roofs');
    const art = readFileSync('assets/arenas/swimmingpool.png');
    assert(art.length > 6000 && art.length < 30000, `the shop picture is ${art.length} bytes`);
    assert(/swimmingpool: require\('\.\.\/\.\.\/assets\/arenas\/swimmingpool\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'the shop picture is not wired');
    for (const file of OWN_FILES) {
      const src = code(file);
      assert(!/TextGeometry|fillText|<Text\b|FontLoader/.test(src), `${file} draws lettering`);
    }
  });
});
