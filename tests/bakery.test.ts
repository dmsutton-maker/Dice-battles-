import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  BAYS_LONG, BAYS_SHORT, breadBoardParts, cakeStandParts, caseParts, chalkboardParts, CHALK_LEAN, cookiePlateParts, glassParts, ICINGS, MOUTH_TILT,
  TRAY_KINDS,
} from '../src/arena/bakeryBoard';
import { armParts, bakerParts, catParts, PUSH_LEAN, PUSH_REACH, SHOULDER, TAIL, TAIL_SWING, tailTipParts } from '../src/arena/bakeryLife';
import { PIT_MODES } from '../src/arena/pitShader';
import {
  BAKER, BAKER_AT, BAKER_SCALE, breathAt, CAT_SCALE, CAT_SECONDS, DOUGH, DUST_AT, DUST_SECONDS, dustAt, earAt, glowAt, GROUND, HOT_LOAVES,
  KNEAD_SECONDS, LANE_POINTS, OVEN, PUFF_RISE, PUFF_SECONDS, puffAt, PUFFS, PUSH_SECONDS, pushAt, PUSHES, RACK, STOOL, STRIP_X, TABLE, tailAt, throwAt,
  WISP_RISE, WISP_SECONDS, wispAt, wispCurl, WISPS, wispSize,
} from '../src/arena/bakeryPlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Bakery's own tests (a coin-shop battlefield, 14 Dec 2026), from the
  season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'bakery',
  name: 'Bakery',
  structure: 'glassCase',
  jail: 'breadBasket',
  mound: 'domedLoaf',
  pit: 'mixingBowl',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'mixing bowl', mound: 'giant loaf', sink: 'Plop! A dice fell in the batter!' },
  blurb: 'Fresh loaves, a warm oven and a sleepy cat.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/bakeryLife.tsx',
  lifeComponent: 'BakeryLife',
  /** Where the life is, as world points to project through the game's camera (bakeryPlace.ts). */
  lane: LANE_POINTS.map(([x, z, h]) => [x, z, h] as [number, number, number]),
} as const;

const OWN_FILES = [WHAT.lifeFile, 'src/arena/bakeryBoard.tsx', 'src/arena/bakeryPlace.ts'];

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
/** The middle of the far left corner of the wall, where the oven stands. */
const corner = { x: -(inX + TUNING.tray.wallThickness / 2), z: -(inZ + TUNING.tray.wallThickness / 2) };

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

  test('what stands in a strip stands on its one line, clear of the wall; the rest is beyond the basket', () => {
    /*
      A strip shows a phone under a unit of floor. Everything in one is
      small and stands on the line down its middle; nothing is against
      the wall, where the wall's own top would hide it.
    */
    const props = ARENA_THEMES[id].props;
    for (const p of props) {
      const inStrip = p.z > -5.2 && p.z < 4;
      const onLine = Math.abs(Math.abs(p.x) - STRIP_X) <= 0.12;
      const farBand = p.z <= -8.7 && Math.abs(p.x) <= 2;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      assert((inStrip && onLine) || farBand || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is in nobody's place`);
    }
    // The table, the rack and the stool are where the baker, the steam and the cat expect them.
    const at = (kind: string) => props.find((p) => p.kind === kind)!;
    assert(at('kneadTable').x === TABLE.x && at('kneadTable').z === TABLE.z && (at('kneadTable').scale ?? 1) === 1, 'the table is not under the dough');
    assert(at('coolingRack').x === RACK.x && at('coolingRack').z === RACK.z && (at('coolingRack').scale ?? 1) === 1, 'the rack is not under the steam');
    assert(at('catStool').x === STOOL.x && at('catStool').z === STOOL.z && (at('catStool').scale ?? 1) === 1, 'the stool is not under the cat');
    // Everything the brief asked for is somewhere in the shop.
    for (const kind of ['flourSacks', 'rollingPins', 'loafChalkboard', 'jarShelf', 'counterBell', 'baguetteBasket']) {
      assert(props.some((p) => p.kind === kind), `no ${kind} anywhere`);
    }
    // Things down a strip do not stand in one another: a unit apart at least, on each side.
    for (const side of [-1, 1]) {
      const zs = props.filter((p) => p.x * side > 0 && p.z > -5.2 && p.z < 4).map((p) => p.z).sort((a, b) => a - b);
      for (let i = 1; i < zs.length; i++) assert(zs[i] - zs[i - 1] >= 1.3, `two things in the ${side < 0 ? 'left' : 'right'} strip are ${(zs[i] - zs[i - 1]).toFixed(2)} apart`);
      // The baker stands in the gap behind the table, not in the sacks.
      if (side < 0) for (const z of zs) assert(Math.abs(z - BAKER_AT.z) > 0.9, 'something stands where the baker stands');
    }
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
    const ticks = life.match(/\(t: number\) => \{[\s\S]*?\n    \},\n/g) ?? [];
    assert(ticks.length >= 5, `only ${ticks.length} ticks found in the life`);
    for (const tick of ticks) {
      assert(!/\bnew\b/.test(tick), 'a tick makes something new every frame');
      assert(!/=\s*\[|=\s*\{/.test(tick), 'a tick builds an array or an object every frame');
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

  test('its lane is off the tray and inside both phone frames', () => {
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
      note(`${WHAT.name}, ${label}: the lane reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the life leaves the frame`);
    }
  });

  test('the baker is big enough to see, whole inside an iPhone 15, and has both hands on the dough', () => {
    // The baker that is built is the size the sums are done with.
    const body = fuse(bakerParts());
    const arms = fuse(armParts());
    body.computeBoundingBox();
    arms.computeBoundingBox();
    const b = body.boundingBox!;
    const a = arms.boundingBox!;
    assert(b.max.x - b.min.x <= BAKER.width + 0.01 && b.max.x - b.min.x >= BAKER.width - 0.04, `a baker is ${(b.max.x - b.min.x).toFixed(3)} across, not ${BAKER.width}`);
    assert(b.max.y <= BAKER.height + 0.005 && b.max.y >= BAKER.height - 0.04 && b.min.y >= -0.001, `a baker is ${b.max.y.toFixed(3)} tall, not ${BAKER.height}`);
    assert(b.min.z >= -BAKER.back - 0.001, 'the baker reaches further back than the sums allow');
    // The hands are a reach in front, and at the height of the top of the dough.
    const handZ = a.max.z + SHOULDER.z;
    assert(Math.abs(handZ - BAKER.reach) < 0.04, `the hands reach ${handZ.toFixed(3)} in front, not ${BAKER.reach}`);
    const handY = (a.min.y + SHOULDER.y) * BAKER_SCALE;
    const doughTop = TABLE.top + DOUGH.r * 0.62;
    assert(handY > TABLE.top && handY < doughTop + 0.12, `the hands are at ${handY.toFixed(2)}, the dough's top at ${doughTop.toFixed(2)}`);
    body.dispose();
    arms.dispose();
    // The hands come down on the dough, and still do at the end of a push.
    for (const push of [0, 1]) {
      const z = BAKER_AT.z + (BAKER.reach + push * PUSH_REACH) * BAKER_SCALE;
      assert(Math.abs(z - (DOUGH.z + 0.07 * push)) < DOUGH.r * 1.35 + 0.12, `at push ${push} the hands are ${(z - DOUGH.z).toFixed(2)} from the dough`);
    }
    assert(DOUGH.x === TABLE.x && Math.abs(DOUGH.z - TABLE.z) < TABLE.length / 2 - DOUGH.r, 'the dough is not on the table');
    // The baker stands behind the table: the belly at its far edge, the feet clear of it.
    assert(BAKER_AT.z < TABLE.z - TABLE.length / 2 - 0.3, 'the baker stands in the table');
    assert(BAKER_AT.z + 0.3 * BAKER_SCALE > TABLE.z - TABLE.length / 2, 'the baker cannot reach the table');
    // Forty points across the shoulders on a screen 393 wide (the tray's 5.6 units span about 320); the hat is a hat.
    const points = ((BAKER.width * BAKER_SCALE) / 5.6) * 320;
    assert(points >= 35, `the baker is ${points.toFixed(0)} points across`);
    assert(((0.22 * BAKER_SCALE) / 5.6) * 320 >= 24, 'the hat is a dot');
    let worst = 0;
    const pts: [number, number, number][] = [];
    for (const dx of [-BAKER.width / 2, BAKER.width / 2]) {
      pts.push([dx, 0, 0], [dx, SHOULDER.y, SHOULDER.z], [dx, 0.6, BAKER.reach + PUSH_REACH + 0.2]);
    }
    // The hat is narrower than the shoulders: 0.22 across.
    for (const dx of [-0.11, 0.11]) pts.push([dx, BAKER.height, 0.2], [dx, BAKER.height, -0.03]);
    for (const [dx, y, dz] of pts) {
      const r = reach(cameras[0].camera, BAKER_AT.x + dx * BAKER_SCALE, GROUND + y * BAKER_SCALE, BAKER_AT.z + dz * BAKER_SCALE);
      worst = Math.max(worst, r.x);
      assert(r.x <= 0.95, `the baker comes too near the edge of an iPhone 15's frame (${r.x.toFixed(3)})`);
      assert(r.y <= 0.86, `the baker is up in the title band (${r.y.toFixed(3)})`);
    }
    // Nothing of the baker or the table is over the tray or in the wall.
    assert(Math.abs(BAKER_AT.x) - (BAKER.width / 2) * BAKER_SCALE > outX + 0.1, 'the baker leans on the wall');
    assert(Math.abs(TABLE.x) - TABLE.width / 2 > outX + 0.15, 'the table is in the wall');
    note(`the baker is ${points.toFixed(0)} points across and comes within ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    assert(PUSH_LEAN > 0.05 && PUSH_LEAN < 0.25, 'the baker does not lean into the push, or falls into it');
  });

  test('kneading is four slow pushes, then a pinch of flour; nothing in the turn jumps', () => {
    assertEqual(pushAt(0), 0, 'the baker is already pushing in the first frame');
    assert(pushAt(PUSH_SECONDS * 0.45) > 0.98, 'a push never reaches the end of its reach');
    let pushes = 0;
    let last = { push: pushAt(0), lift: throwAt(0), dust: dustAt(0) };
    let dustFor = 0;
    for (let s = 0.05; s <= KNEAD_SECONDS + 0.001; s += 0.05) {
      const now = { push: pushAt(s), lift: throwAt(s), dust: dustAt(s) };
      for (const v of [now.push, now.lift, now.dust]) assert(v >= 0 && v <= 1, 'something is out of range');
      // Drawn twenty times a second between rolls: no value moves more than a fifth of its range in a frame.
      assert(Math.abs(now.push - last.push) < 0.2, `the push jumps at ${s.toFixed(2)}s`);
      assert(Math.abs(now.lift - last.lift) < 0.2, `the hands jump at ${s.toFixed(2)}s`);
      assert(Math.abs(now.dust - last.dust) < 0.2, `the flour blinks at ${s.toFixed(2)}s`);
      if (last.push <= 0.5 && now.push > 0.5) pushes++;
      if (now.dust > 0.3) dustFor += 0.05;
      // The hands are not thrown up in the middle of a push.
      assert(!(now.push > 0.05 && now.lift > 0.05), `the baker pushes and throws at once at ${s.toFixed(2)}s`);
      last = now;
    }
    assertEqual(pushes, PUSHES, 'how many pushes there are in a turn');
    assert(PUSHES * PUSH_SECONDS < DUST_AT - 0.7, 'the flour is thrown before the last push is done');
    assert(DUST_AT + DUST_SECONDS < KNEAD_SECONDS, 'the flour is still in the air when the next turn starts');
    // The hands are up before the puff swells, and the puff hangs a while.
    assert(throwAt(DUST_AT - 0.05) > 0.8, 'the flour appears before the hand is up');
    assertEqual(dustAt(DUST_AT - 0.01), 0, 'the flour is there before it is thrown');
    assert(dustFor > 1 && dustFor < DUST_SECONDS, `the puff of flour is there for ${dustFor.toFixed(1)}s`);
    // The turn closes on itself.
    assert(pushAt(KNEAD_SECONDS - 0.001) === 0 && throwAt(KNEAD_SECONDS - 0.001) === 0 && dustAt(KNEAD_SECONDS - 0.001) === 0, 'the turn does not close');
    assert(PUSH_SECONDS >= 1.5 && KNEAD_SECONDS >= 10, 'the kneading is too quick to be kneading');
  });

  test('steam rises off the three hot loaves and smoke from the chimney: each comes and goes by its size, never at once', () => {
    assertEqual(HOT_LOAVES.length, 3, 'how many loaves are steaming');
    for (const [x, z] of HOT_LOAVES) {
      assert(Math.abs(x) < RACK.width / 2 - 0.1 && Math.abs(z) < RACK.length / 2 - 0.12, 'a hot loaf is off the rack');
    }
    assertEqual(wispSize(0), 0, 'a wisp starts with a size');
    assertEqual(wispSize(1), 0, 'a wisp ends with a size');
    let peak = 0;
    for (let k = 0; k <= 1; k += 0.01) {
      const s = wispSize(k);
      assert(s >= 0 && s <= 1, 'a wisp has a size out of range');
      assert(Math.abs(wispSize(Math.min(1, k + 0.01)) - s) < 0.08, 'a wisp pops');
      peak = Math.max(peak, s);
      assert(Math.abs(wispCurl(k, 0.3)) < 0.1, 'a wisp curls off its loaf');
    }
    assert(peak > 0.9, 'a wisp never swells');
    assertEqual(wispCurl(0, 0.7), 0, 'a wisp starts off to one side of its loaf');
    // No two wisps of a loaf start together, and at any moment something is steaming on every loaf.
    for (let j = 0; j < HOT_LOAVES.length; j++) {
      for (let t = 0; t < WISP_SECONDS * 2; t += 0.25) {
        const ks = Array.from({ length: WISPS }, (_v, i) => wispAt(t, j, i));
        for (const k of ks) assert(k >= 0 && k < 1, 'a wisp is off its rise');
        assert(ks.some((k) => wispSize(k) > 0.45), `loaf ${j} has no steam at ${t}s`);
        for (let i = 1; i < WISPS; i++) assert(Math.abs(ks[i] - ks[0]) > 0.2 && Math.abs(ks[i] - ks[0]) < 0.8, 'two wisps rise together');
      }
    }
    assert(WISP_SECONDS >= 4 && PUFF_SECONDS >= 5, 'the steam races');
    // The steam stays over the rack, clear of the wall, and inside both phones; the smoke stays over the corner.
    for (const { label, camera } of cameras) {
      for (const [x, z] of HOT_LOAVES) {
        const r = reach(camera, RACK.x + x + 0.2, GROUND + RACK.top + 0.2 + WISP_RISE, RACK.z + z);
        assert(r.x <= 0.97 && r.y <= 0.86, `${label}: the steam leaves the frame (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
      }
      for (let i = 0; i < PUFFS; i++) {
        for (let t = 0; t < PUFF_SECONDS; t += 0.5) {
          const k = puffAt(t, i);
          const x = corner.x + OVEN.chimneyX - k * 0.1 - 0.1;
          const z = corner.z + OVEN.chimneyZ - k * 0.12;
          assert(x < -outX + 0.1 && z < -inZ, 'the smoke drifts over the tray');
          const r = reach(camera, x - 0.15, OVEN.chimneyTop + 0.03 + k * PUFF_RISE + 0.15, z);
          assert(r.x <= 0.97 && r.y <= 0.86, `${label}: the smoke leaves the frame or climbs into the title band (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
        }
      }
    }
    assert(RACK.x - RACK.width / 2 > outX + 0.15, 'the rack is in the wall');
  });

  test('the cat sleeps: its side rises and falls, its tail flicks twice and is still, an ear turns', () => {
    let flicking = 0;
    let swings = 0;
    let last = tailAt(0);
    for (let t = 0.05; t <= CAT_SECONDS + 0.001; t += 0.05) {
      const v = tailAt(t);
      assert(v >= -1 && v <= 1, 'the tail is out of range');
      assert(Math.abs(v - last) < 0.25, `the tail jumps at ${t.toFixed(2)}s`);
      if (Math.abs(v) > 0.08) flicking += 0.05;
      if (last <= 0.3 && v > 0.3) swings++;
      assert(Math.abs(earAt(t) - earAt(t - 0.05)) < 0.25, 'the ear jumps');
      // The ear waits until the tail has settled.
      assert(!(Math.abs(v) > 0.05 && earAt(t) > 0.05), 'the ear and the tail go together');
      const b = breathAt(t);
      assert(b >= 0 && b <= 1 && Math.abs(b - breathAt(t - 0.05)) < 0.06, 'the cat pants');
      last = v;
    }
    assertEqual(tailAt(0), 0, 'the tail is already moving in the first frame');
    assertEqual(swings, 2, 'how many times the tail flicks in a turn');
    assert(flicking > 1.5 && flicking < CAT_SECONDS * 0.4, `the tail is moving for ${flicking.toFixed(1)}s of ${CAT_SECONDS}: it is asleep`);
    assert(TAIL_SWING > 0.3 && TAIL_SWING < 0.9, 'the flick is too small to see, or throws the tail off the stool');
    // The cat is a curl half a unit across, whole on its cushion, with the moving end of its tail toward the player.
    const body = fuse(catParts());
    const tip = fuse(tailTipParts());
    body.computeBoundingBox();
    tip.computeBoundingBox();
    const b = body.boundingBox!;
    const across = (b.max.x - b.min.x) * CAT_SCALE;
    assert(across > 0.4 && across < STOOL.r * 2 + 0.02, `the cat is ${across.toFixed(2)} across on a cushion ${(STOOL.r * 2).toFixed(2)} wide`);
    assert((across / 5.6) * 320 >= 26, 'the cat is too small to be a cat');
    assert(b.min.y >= -0.001 && b.max.y * CAT_SCALE < 0.3, 'the cat is sunk in the cushion, or standing up');
    const hinge = [Math.cos(TAIL.hinge) * TAIL.r * 1.05, Math.sin(TAIL.hinge) * TAIL.r * 0.86];
    assert(hinge[1] > 0.1, 'the tail hinges behind the cat, where the camera cannot see it flick');
    assert(tip.boundingBox!.max.x - tip.boundingBox!.min.x > 0.12, 'the end of the tail is a stub');
    body.dispose();
    tip.dispose();
    // Grey, and nowhere near a face color.
    for (const [name, face] of Object.entries(FACES)) assert(apart(hex('#8e8b89'), hex(face)) > 40, `the cat could be taken for the ${name} face`);
    for (const { label, camera } of cameras) {
      const r = reach(camera, STOOL.x + STOOL.r + 0.05, GROUND + STOOL.top + 0.2, STOOL.z);
      assert(r.x <= (label === 'iPhone 15' ? 0.96 : 1), `${label}: the cat is at the edge of the frame (${r.x.toFixed(3)})`);
    }
    assert(STOOL.x - STOOL.r > outX + 0.1, 'the stool is against the wall');
  });

  test('the oven glows warm and breathes slowly; it stands on its corner and nothing of it is over the tray', () => {
    let lo = 1;
    let hi = 0;
    for (let t = 0; t < 30; t += 0.05) {
      const g = glowAt(t);
      assert(g >= 0 && g <= 1, 'the glow is out of range');
      // Never a flicker: a twentieth of a second changes it by a few parts in a hundred.
      assert(Math.abs(glowAt(t + 0.05) - g) < 0.04, 'the oven flickers');
      lo = Math.min(lo, g);
      hi = Math.max(hi, g);
    }
    assert(hi - lo > 0.6, 'the glow hardly changes');
    // The dome and the mouth are on the corner post (0.31 either way from its middle) on the two sides that face the tray.
    assert(OVEN.x + OVEN.r <= 0.31 && OVEN.z + OVEN.r <= 0.31, 'the dome hangs over the tray');
    assert(OVEN.z + 0.33 + 0.1 * Math.sin(MOUTH_TILT) + 0.03 <= 0.33, 'the mouth of the oven hangs over the tray');
    assert(MOUTH_TILT > 0.4 && MOUTH_TILT < 0.9, 'the mouth is edge on to the camera, or lying flat');
    // The chimney is behind the dome, away from the tray, and its top is under the title band on both phones.
    assert(OVEN.chimneyX < 0 && OVEN.chimneyZ < OVEN.z, 'the chimney is in front of the oven');
    assert(OVEN.chimneyTop > WH + 0.5 && OVEN.chimneyTop < WH + 1.1, `the chimney's top is at ${OVEN.chimneyTop}`);
    for (const { label, camera } of cameras) {
      const r = reach(camera, corner.x + OVEN.chimneyX, OVEN.chimneyTop, corner.z + OVEN.chimneyZ);
      assert(r.x <= 0.95 && r.y <= 0.86, `${label}: the chimney leaves the frame (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
    }
    // The colors the glow moves between are warm ambers, a long way from red.
    const board = code('src/arena/bakeryBoard.tsx');
    const dim = /GLOW_DIM = new THREE\.Color\('(#[0-9a-f]{6})'\)/.exec(board);
    const bright = /GLOW_BRIGHT = new THREE\.Color\('(#[0-9a-f]{6})'\)/.exec(board);
    assert(dim !== null && bright !== null, 'the glow has no colors of its own');
    for (const c of [hex(dim![1]), hex(bright![1])]) {
      assert(c[0] > 220 && c[1] > 120 && c[1] < c[0] && c[2] < c[1], `the glow is not a warm amber: ${c}`);
    }
  });
});

suite(`${WHAT.name} · the shop`, () => {
  const theme = ARENA_THEMES[id];

  test('the display cases go round all four walls, stay on them, and are set out with bread all the way round', () => {
    const seen = { left: 0, right: 0, far: 0, near: 0 };
    const parts = caseParts();
    for (const part of parts) {
      const [x, , z] = part.p ?? [0, 0, 0];
      if (part.p) {
        if (x < -inX) seen.left++;
        else if (x > inX) seen.right++;
        else if (z < -inZ) seen.far++;
        else if (z > inZ) seen.near++;
      }
      part.g.dispose();
    }
    // Vertex by vertex: nothing on an inner face stands more than a centimetre proud of the wall the dice
    // bounce off, and nothing on the wall top (a rail, a tray, a loaf) hangs over the tray.
    const whole = fuse(caseParts());
    const pos = whole.getAttribute('position');
    let proud = 0;
    let top = 0;
    const sides = { left: 0, right: 0, far: 0, near: 0 };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      top = Math.max(top, y);
      assert(Math.abs(x) < outX + 0.25 && Math.abs(z) < outZ + 0.25, 'a piece of the cases is out on the shop floor');
      if (y > WH + 0.02) {
        if (x < -inX && Math.abs(z) < inZ) sides.left++;
        else if (x > inX && Math.abs(z) < inZ) sides.right++;
        else if (z < -inZ && Math.abs(x) < inX) sides.far++;
        else if (z > inZ && Math.abs(x) < inX) sides.near++;
      }
      // The pies on the tops of the two near corner posts are as big as the posts, which are the game's
      // own and a finger wider than the wall (ThemedArena.tsx, NearCornerPost).
      if (y > WH + 0.24 && z > inZ - 0.09 && Math.abs(x) > inX - 0.09) continue;
      proud = Math.max(proud, Math.min(inX - Math.abs(x), inZ - Math.abs(z)));
    }
    // What they cost. As first built the cases were 76,848 vertices, half as many again as any other
    // board's walls, most of them the five faces nobody sees of some six hundred thin boxes; the review
    // (14 Dec 2026) made each of those one face, which is 47,646, the same as Mini Golf's kerbs and course.
    assert(pos.count < 52000, `the cases are ${pos.count} vertices: split screen builds and draws them twice`);
    note(`the cases are ${pos.count} vertices`);
    whole.dispose();
    assert(proud <= 0.0105, `a piece of the cases reaches ${proud.toFixed(3)} in over the tray`);
    assert(top < WH + 0.42, `the cases stand ${(top - WH).toFixed(2)} above the wall: a fence, not a counter`);
    assertEqual(seen.left, seen.right, 'the two long walls are not built alike');
    assert(Math.abs(sides.left - sides.right) / sides.left < 0.02, 'the two long walls are not set out alike');
    assert(sides.far > sides.left * 0.3 && sides.near > sides.left * 0.3, 'an end wall has nothing on its top');
    note(`pieces placed on the walls: left ${seen.left}, right ${seen.right}, far ${seen.far}, near ${seen.near}`);
    assert(seen.far > 20 && seen.near > 20, 'an end wall has no case');
    // Bread and pastries, bay by bay: a long wall shows more than four kinds, and no two neighbors are alike.
    assert(TRAY_KINDS.length >= 6, 'the trays are all one thing');
    const along = Array.from({ length: BAYS_LONG }, (_v, k) => TRAY_KINDS[(k * 5) % TRAY_KINDS.length]);
    assert(new Set(along).size >= 5, 'a long wall is set out with only a few kinds');
    for (let k = 1; k < BAYS_LONG; k++) assert(along[k] !== along[k - 1], 'two neighboring cases hold the same thing');
    assert(BAYS_SHORT >= 4 && BAYS_LONG >= 8, 'the cases are too few and too long to be cases');
    // The glass and the light on it lie on the wall top, over the trays, and nowhere else.
    const { panes, streaks } = glassParts();
    assertEqual(panes.length, BAYS_LONG * 2 + BAYS_SHORT * 2, 'how many panes of glass there are');
    for (const part of [...panes, ...streaks]) {
      const [x, y, z] = part.p!;
      assert(Math.abs(x) > inX + 0.1 || Math.abs(z) > inZ + 0.1, 'a pane of glass is over the tray');
      assert(y > WH + 0.15 && y < WH + 0.3, 'a pane of glass is not over the trays');
      part.g.dispose();
    }
    // Icing is pale or dull: nothing in a tray is a face color.
    for (const hue of ICINGS) {
      for (const [name, face] of Object.entries(FACES)) assert(apart(hex(hue), hex(face)) > 25, `icing ${hue} could be taken for the ${name} face`);
    }
    note(`the cases are ${parts.length} pieces in one draw call, the glass and the light on it two more`);
  });

  test('the cake stand is three plates one inside another, and what is on the posts lies flat', () => {
    const stand = fuse(cakeStandParts());
    stand.computeBoundingBox();
    const s = stand.boundingBox!;
    assert(s.max.x <= 0.345 && s.max.z <= 0.345 && s.min.x >= -0.345 && s.min.z >= -0.345, 'the cake stand is wider than its corner');
    assert(s.max.y > WH + 0.6 && s.max.y < WH + 0.95, `the cake stand's top is ${(s.max.y - WH).toFixed(2)} above the wall`);
    stand.dispose();
    for (const parts of [breadBoardParts(), cookiePlateParts()]) {
      const g = fuse(parts);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      // The two things nearest the camera: flat, and under a unit across.
      assert(b.max.y < 0.2, `something on a post stands ${b.max.y.toFixed(2)} high`);
      assert(b.max.x - b.min.x < 0.75 && b.max.z - b.min.z < 0.75, 'something on a post is a parasol');
      g.dispose();
    }
  });

  test('the floor is a butcher block: dark even walnut, a slate board let into the middle, flour only at the edges', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    /** The mean of a square patch `size` across with its near left corner at (x, y). */
    const patch = (x: number, y: number, size: number) => {
      const c = [0, 0, 0];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / (size * size);
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // Wood, in places a long way apart, each patch four blocks by four: one even tone.
    const wood = [patch(27, 27, 23), patch(61, 27, 23), patch(27, 50, 23), patch(61, 50, 23), patch(44, 38, 23)];
    for (const c of wood) {
      assert(c[0] > c[1] + 15 && c[1] > c[2] + 6, `the counter is not brown: ${c.map(Math.round)}`);
      assert(sum(c) < 290, `the counter is pale: ${c.map(Math.round)}`);
      assert(Math.abs(sum(c) - sum(wood[0])) < 22, `the counter is blotchy: ${c.map(Math.round)} against ${wood[0].map(Math.round)}`);
      const d = apart(c, IVORY);
      assert(d >= 50, `the counter is only ${d.toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 40, `the counter is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    note(`the walnut is ${apart(wood[0], IVORY).toFixed(0)} from an ivory dice in Lab; nearest face ${Math.min(...Object.values(FACES).map((f) => apart(wood[0], hex(f)))).toFixed(0)}`);
    // Square blocks, faintly chequered: a block and its neighbor differ a little, a block and the next but one hardly.
    const B = 92 / 16;
    const block = (i: number, j: number) => patch(Math.round(10 + i * B + 1.4), Math.round(10 + j * B + 1.4), 3);
    let step = 0;
    let same = 0;
    let n = 0;
    for (let j = 2; j < 8; j++) {
      for (let i = 2; i < 12; i++) {
        step += Math.abs(sum(block(i, j)) - sum(block(i + 1, j)));
        same += Math.abs(sum(block(i, j)) - sum(block(i + 2, j)));
        n++;
      }
    }
    // Faintly is the word. The first floor's every other block was a clear step lighter and the review
    // (14 Dec 2026) took it for a chessboard at a phone's distance: now a block differs from its neighbor
    // because it is another piece of wood, and the turn adds only a little to that.
    assert(step / n > 6, `the counter is one sheet, not blocks (${(step / n).toFixed(1)})`);
    assert(step / n >= same / n, `the blocks are not turned at all (${(step / n).toFixed(1)} against ${(same / n).toFixed(1)})`);
    assert(step / n < same / n + 8, `the counter is a chessboard (${(step / n).toFixed(1)} against ${(same / n).toFixed(1)})`);
    assert(step / n < 30, `the blocks are loud (${(step / n).toFixed(1)})`);
    // The pastry board: slate in the middle, bluer than it is red, darker than flour and a long way from ivory.
    const slate = patch(40, 94, 5);
    assert(slate[2] > slate[0] + 8 && Math.max(...slate) - Math.min(...slate) < 45, `no slate in the middle: ${slate.map(Math.round)}`);
    assert(apart(slate, IVORY) >= 45, 'the slate is as pale as a dice');
    // The wheat ear is etched on it: paler than the slate, but nowhere white.
    let etched = 0;
    let brightest = 0;
    for (let y = 84; y < 126; y++) {
      for (let x = 44; x < 68; x++) {
        const i = (y * 128 + x) * 3;
        const v = px[i] + px[i + 1] + px[i + 2];
        if (v > sum(slate) + 90) etched++;
        brightest = Math.max(brightest, v);
      }
    }
    assert(etched > 60, `no wheat ear on the slate (${etched} texels)`);
    assert(brightest < 560, `the etching is nearly white (${brightest})`);
    // The brass ring round it: a warm line at the slate's edge.
    const brass = patch(56 + 25, 102, 1);
    assert(brass[0] > brass[2] + 50 && brass[0] > 150, `no brass round the slate: ${brass.map(Math.round)}`);
    // Flour: nothing in the field inside the groove is lighter than a faint wisp; what there is lies at the edges.
    let fieldMax = 0;
    for (let y = 26; y < 128; y++) {
      for (let x = 26; x < 86; x++) {
        if (Math.hypot(x - 56, y - 102) < 29) continue;
        const i = (y * 128 + x) * 3;
        fieldMax = Math.max(fieldMax, px[i] + px[i + 1] + px[i + 2]);
      }
    }
    assert(fieldMax < sum(wood[0]) + 110, `something pale lies out in the middle of the counter (${fieldMax} against ${sum(wood[0]).toFixed(0)})`);
    let edgeMax = 0;
    let edgeLit = 0;
    for (let y = 11; y < 128; y++) {
      for (const x of [12, 13, 14, 97, 98, 99]) {
        const i = (y * 128 + x) * 3;
        const v = px[i] + px[i + 1] + px[i + 2];
        edgeMax = Math.max(edgeMax, v);
        if (v > sum(wood[0]) + 60) edgeLit++;
      }
    }
    assert(edgeLit > 40, `no flour against the walls (${edgeLit} texels)`);
    // Low: even where it is thickest it is nearer the wood than a dice is.
    assert(edgeMax < 520, `the flour is a white sheet (${edgeMax})`);
  });

  test('the shop floor outside is checkered tile, cream and sage, muted, and repeats without a seam', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    const at = (x: number, y: number) => [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
    // The middles of two neighboring tiles: one cream, one sage; and the next but one is the first again.
    const cream = at(8, 8);
    const sage = at(24, 8);
    const again = at(40, 8);
    assert(cream[0] + cream[1] + cream[2] > sage[0] + sage[1] + sage[2] + 60, 'the tiles are all one tone');
    assert(sage[1] >= sage[0] && cream[0] > cream[2], `the tiles are not cream and sage: ${cream} / ${sage}`);
    assert(Math.abs(again[0] - cream[0]) < 22, 'the tiles do not alternate');
    assert(apart(at(8, 24), sage) < 12, 'the tiles are stripes, not a chequer');
    // Muted: neither tile is vivid, and the two are close enough not to fight the board.
    for (const c of [cream, sage]) assert(Math.max(...c) - Math.min(...c) < 45, `a tile is a bright color: ${c}`);
    let lo = 765;
    let hi = 0;
    for (let i = 0; i < px.length; i += 3) {
      lo = Math.min(lo, px[i] + px[i + 1] + px[i + 2]);
      hi = Math.max(hi, px[i] + px[i + 1] + px[i + 2]);
    }
    assert(hi - lo < 260, `the tiles have black grout or white glare in them (${lo} to ${hi})`);
    // It tiles: the left edge of the picture meets the right, and the top the bottom.
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    // (A line of grout runs along each edge of the picture, so the two edges differ by half a line of it.)
    assert(seam < 70, `the shop floor has a seam where it repeats (${seam})`);
  });

  test('the loaf is scored with an ear of wheat, and the mixing bowl has batter in it and a whisk beside it', () => {
    const loaf = buildMound(theme.look.mound);
    const lips = loaf.group.children.find((o) => o instanceof THREE.InstancedMesh) as THREE.InstancedMesh | undefined;
    assert(lips !== undefined && lips.count === 9, `the loaf has ${lips?.count ?? 0} cuts, not a stalk and four pairs of grains`);
    assertEqual(loaf.group.children.length, 2, 'the loaf is more than a crust and its cuts');
    // Crust: brown, and browner and duller than the Orange face.
    const crust = hex(theme.look.mound.color);
    assert(crust[0] > crust[1] + 40 && crust[1] > crust[2] + 30, `the loaf is not crust: ${theme.look.mound.color}`);
    assert(apart(crust, hex(FACES.Orange)) > 30 && apart(crust, hex(FACES.Yellow)) > 40, 'the loaf could be taken for a face');
    assert(lab(crust)[0] < lab(hex(FACES.Orange))[0] - 10, 'the loaf is as bright as the Orange face');
    loaf.dispose();

    const bowl = buildPit(theme.look.pit);
    assertEqual(bowl.live.length, 1, 'the bowl has no batter drawn in it');
    assert(PIT_MODES.batter === 23, 'the batter is not on the shader mode reserved for it');
    assert(/mixingBowl: \{ mode: 'batter'/.test(code('src/arena/hazardShapes.ts')), 'the bowl is not drawn as a bowl of batter');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(new RegExp(`#elif MODE == ${PIT_MODES.batter}\\b`, 'g')) ?? []).length, 2, 'the bowl needs its sides AND its bottom');
    // The batter is not a flat slab: its surface is a height, sloped and lit, and it moves with the clock.
    const batter = shader.slice(shader.indexOf('float batterHeight'), shader.indexOf('// ---- What is at the bottom'));
    assert(/uniform|float batterHeight\(vec2 q, float t\)/.test(batter) && /t \* 0\.\d+/.test(batter), 'the batter does not move');
    const drawn = shader.slice(shader.lastIndexOf(`#elif MODE == ${PIT_MODES.batter}`));
    assert((drawn.slice(0, 5000).match(/batterHeight\(/g) ?? []).length >= 3, 'the batter is not lit across its folds');
    assert(/pow\(max\(dot\(n, hv\)/.test(drawn.slice(0, 5000)), 'the batter has no gloss');
    // Nobody else has the number.
    assertEqual(Object.values(PIT_MODES).filter((n) => n === PIT_MODES.batter).length, 1, 'two pits share a shader mode');
    // Slow: the swirl turns a radian in two seconds or more.
    const speeds = [...batter.matchAll(/t \* (0\.\d+)/g)].map((m) => Number(m[1]));
    assert(speeds.length > 0 && Math.max(...speeds) <= 0.5, `the batter churns (${speeds})`);
    // Batter: pale and creamy, not the Yellow face; the bowl is steel.
    const cream = hex(theme.look.pit.surface);
    assert(cream[0] > 220 && cream[2] > 130 && apart(cream, hex(FACES.Yellow)) > 40, `the batter is not batter: ${theme.look.pit.surface}`);
    const steel = hex(theme.look.pit.edge);
    assert(Math.max(...steel) - Math.min(...steel) < 20 && steel[0] > 180, `the bowl is not steel: ${theme.look.pit.edge}`);
    // The whisk and the rest lie outside the hole and low: nothing a dice has to get past.
    let top = 0;
    let pieces = 0;
    bowl.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.hazard?.surface) return;
      pieces++;
      top = Math.max(top, new THREE.Box3().setFromObject(o).max.y);
    });
    assert(top > 0.12 && top < 0.3, `the whisk stands ${top.toFixed(2)} high`);
    assert(pieces >= 12, 'the bowl is a bare frame');
    bowl.dispose();
  });

  test('the bread basket has a bell that swings, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  breadBasket: {')).slice(0, 9000);
    assert(/k\.in\('bell'/.test(design), 'the basket has no bell of its own to move');
    assert(/live\.layers\.bell/.test(design) && /Math\.sin\(t \* 1\.\d+\)/.test(design), 'the bell does not swing, or swings fast');
    assert(/'check'/.test(design) && /'cross'/.test(design), 'no gingham in the basket');
    const png = readFileSync('assets/arenas/bakery.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/bakery: require\('\.\.\/\.\.\/assets\/arenas\/bakery\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere in the shop: the chalkboard has loaves drawn on it', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // The chalkboard: leaned well back to be read from overhead, and drawn on in chalk strokes.
    assert(CHALK_LEAN > 0.8 && CHALK_LEAN < 1.2, 'the chalkboard is upright, or lying down');
    const parts = chalkboardParts();
    assert(parts.length >= 5, 'the chalkboard has no easel');
    const board = parts[0].g;
    assert(board.getAttribute('position').count > 60 * 36, 'nothing is drawn on the chalkboard');
    for (const part of parts) part.g.dispose();
  });
});
