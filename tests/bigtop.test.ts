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
import { bulbSpots, kerbParts } from '../src/arena/bigtopBoard';
import {
  ACROBAT_AFT, ACROBAT_FORE, ACROBAT_HALF, ballAt, bowAt, riderHeading, riderX, spotAt, swingAngle, WALK_BALL, WALKER_HALF,
} from '../src/arena/circusLife';
import {
  ACROBAT_SCALE, BOW_SECONDS, JUGGLER, JUGGLER_SCALE, LANE_POINTS, RIDE, RIDE_SECONDS, RIDER_SCALE, RINGMASTER, RINGMASTER_SCALE, SPOTS,
  TRAPEZE, TRAPEZE_SWEEP,
} from '../src/arena/bigtopPlace';

/*
  The Big Top's own tests (Big Top & Boardwalk, 13 Dec 2026), from the
  season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.
*/
const WHAT = {
  id: 'bigtop',
  name: 'Big Top',
  structure: 'ringKerb',
  jail: 'circusWagon',
  mound: 'circusCannon',
  pit: 'trapDoor',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'trap door', mound: 'cannon', sink: 'Ta-da! A dice vanished through the trap door!' },
  blurb: 'Acrobats and clowns under the big top.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/circusLife.tsx',
  lifeComponent: 'CircusLife',
  /** Where the life is, as world points to project through the game's camera (bigtopPlace.ts). */
  lane: LANE_POINTS.map(([x, z]) => [x, z] as [number, number]),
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

  test('what stands in the strips is where the camera can see it, and clear of the performers', () => {
    /*
      The kerb's top hides the carpet from the camera out to about x 3.0,
      so what lies flat is set out at x 3.3 to 3.45, in the middle of
      what shows of each strip; only the poles stand against the kerb.
      Nothing stands under the trapeze but a pole against the kerb, and
      nothing beside the juggler or where the ringmaster bows.
    */
    const sweep = TRAPEZE_SWEEP + Math.max(ACROBAT_FORE, ACROBAT_AFT) * ACROBAT_SCALE;
    for (const p of ARENA_THEMES[id].props) {
      const inBand = p.z <= -8.7;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      const againstKerb = Math.abs(p.x) >= 3.0 && Math.abs(p.x) <= 3.1;
      const inStrip = Math.abs(p.x) >= 3.3 && Math.abs(p.x) <= 3.45;
      assert(inBand || farCorner || againstKerb || inStrip, `a ${p.kind} at (${p.x}, ${p.z}) is neither against the kerb nor where it can be seen`);
      if (p.kind !== 'tentPole' && p.kind !== 'popcornCart' && !inBand) assert(inStrip, `a ${p.kind} at (${p.x}, ${p.z}) lies under the kerb's edge, half hidden`);
      if (p.x < 0 && !inBand && !farCorner) {
        const under = Math.abs(p.z - TRAPEZE.z) < sweep + 0.35;
        assert(!under, `a ${p.kind} at (${p.x}, ${p.z}) stands under the trapeze`);
      }
      assert(Math.hypot(p.x - JUGGLER.x, p.z - JUGGLER.z) > 1.2, `a ${p.kind} stands on the juggler`);
      assert(Math.hypot(p.x - RINGMASTER.x, p.z - RINGMASTER.z) > 1.2, `a ${p.kind} stands where the ringmaster bows`);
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

suite(`${WHAT.name} · the circus`, () => {
  const theme = ARENA_THEMES[id];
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

  test('the acrobat is over the strip, never the tray, and inside both phones the whole swing through', () => {
    const half = ACROBAT_HALF * ACROBAT_SCALE;
    assert(TRAPEZE.x + half < -outX - 0.1, 'her hand is over the kerb');
    assert(TRAPEZE.mastX < -outX - 0.15, 'the mast stands in the kerb');
    let worst = 0;
    for (let t = 0; t < 14; t += 0.1) {
      const a = swingAngle(t);
      assert(Math.abs(a) <= TRAPEZE.reach + 1e-9, 'the swing goes further than it says');
      const y = TRAPEZE.top - Math.cos(a) * TRAPEZE.rope;
      const z = TRAPEZE.z + Math.sin(a) * TRAPEZE.rope;
      assert(y > 0.6, `the acrobat is ${y.toFixed(2)} off the carpet: she would brush what stands there`);
      for (const { label, camera } of cameras) {
        for (const dz of [-ACROBAT_FORE * ACROBAT_SCALE, ACROBAT_AFT * ACROBAT_SCALE]) {
          const r = reach(camera, TRAPEZE.x - half, y + 0.15, z + dz);
          worst = Math.max(worst, r.x);
          assert(r.x <= 0.985 && r.y <= 1, `${label}: the acrobat leaves the frame at ${t.toFixed(1)}s (${r.x.toFixed(3)})`);
        }
      }
    }
    // The boom she hangs from, at its own height.
    for (const { label, camera } of cameras) assert(reach(camera, TRAPEZE.x - 0.24, TRAPEZE.top, TRAPEZE.z).x <= 0.985, `${label}: the boom leaves the frame`);
    // Slow: one swing there and back takes about six seconds.
    assert((Math.PI * 2) / TRAPEZE.rate > 5, 'the trapeze swings faster than once in five seconds');
    note(`the acrobat reaches ${(worst * 100).toFixed(0)}% of the way to the edge of the frame`);
  });

  test('the juggler keeps five balls over the strip, off the kerb, and inside both phones', () => {
    assert(JUGGLER.x > outX + 0.4, 'the juggler stands in the kerb');
    const p = new THREE.Vector3();
    let high = 0;
    for (let t = 0; t < 12; t += 0.07) {
      for (let i = 0; i < 5; i++) {
        ballAt(t, i, p);
        // He faces the ring: his own +z is the world's -x, his own x runs along the strip.
        const x = JUGGLER.x - p.z * JUGGLER_SCALE;
        const y = p.y * JUGGLER_SCALE;
        const z = JUGGLER.z + p.x * JUGGLER_SCALE;
        high = Math.max(high, y);
        assert(x > outX + 0.25, `a ball is over the kerb at ${t.toFixed(2)}s`);
        for (const { label, camera } of cameras) assert(reach(camera, x + 0.1, y, z).x <= 0.985, `${label}: a ball leaves the frame`);
      }
    }
    for (const { label, camera } of cameras) assert(reach(camera, JUGGLER.x + 0.17 * JUGGLER_SCALE, 0.5 * JUGGLER_SCALE, JUGGLER.z).x <= 0.985, `${label}: the juggler's back leaves the frame`);
    note(`the balls go ${high.toFixed(2)} high`);
  });

  test('the ringmaster stands, then bows on a timer, and all of him is in the frame', () => {
    assertEqual(bowAt(0), 0, 'he is already bowing in the first frame');
    let down = 0;
    for (let t = 0; t < BOW_SECONDS * 2; t += 0.05) {
      const b = bowAt(t);
      assert(b >= 0 && b <= 1, 'the bow is out of range');
      if (b > 0.5) down += 0.05;
    }
    assert(down > 3 && down < BOW_SECONDS * 2 * 0.5, `he is bowed for ${down.toFixed(1)}s of ${BOW_SECONDS * 2}`);
    assert(RINGMASTER.x > TUNING.prison.innerWidth / 2 + 0.6, 'the ringmaster stands on the jail');
    for (const { label, camera } of cameras) {
      for (const dx of [-0.5, 0.5]) {
        const r = reach(camera, RINGMASTER.x + dx * RINGMASTER_SCALE, 0.6 * RINGMASTER_SCALE, RINGMASTER.z);
        assert(r.x <= 0.985 && r.y <= 1, `${label}: the ringmaster leaves the frame (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
      }
    }
  });

  test('the ball walker crosses the front between the kerb and the pads, slowly, and turns at each end', () => {
    const half = WALKER_HALF * RIDER_SCALE;
    assert(RIDE.z - half > outZ, 'a fan reaches over the near kerb');
    assert(RIDE.z + half < 6.4 - 0.39, 'a fan reaches over the pads');
    assert(RIDE.half + WALK_BALL * RIDER_SCALE < 3.3 - 0.45, 'the ball rolls into the stand on the retreat post');
    let last = riderX(0);
    let far = 0;
    for (let u = 0; u <= 1.0001; u += 0.002) {
      const x = riderX(u);
      assert(Math.abs(x) <= RIDE.half + 1e-9, 'the walker leaves her lane');
      far = Math.max(far, Math.abs(x - last));
      last = x;
      const heading = riderHeading(u);
      assert(Number.isFinite(heading), 'the heading is not a number');
    }
    // No more than a pace a second, and never a jump.
    assert((far / 0.002 / RIDE_SECONDS) < 1.0, `the ball rolls at ${(far / 0.002 / RIDE_SECONDS).toFixed(2)} units a second`);
    assert(RIDE_SECONDS >= 30, 'a trip across and back takes under half a minute');
    assertEqual(riderX(0.46), RIDE.half, 'she does not wait at the far end to turn');
    for (const { label, camera } of cameras) {
      for (const x of [-RIDE.half, RIDE.half]) {
        const r = reach(camera, x, 1.1 * RIDER_SCALE, RIDE.z + half);
        assert(r.x <= 1 && r.y <= 1, `${label}: the ball walker leaves the frame`);
      }
    }
  });

  test('the follow-spots stay on the tent floor under their acts and never fall on the ring', () => {
    const p = new THREE.Vector3();
    for (let i = 0; i < SPOTS.length; i++) {
      for (let t = 0; t < 120; t += 0.5) {
        spotAt(t, i, p);
        assert(p.y < 0, 'a pool of light lies above the level of the ring floor');
        const offX = Math.abs(p.x) - outX;
        const offZ = Math.abs(p.z) - outZ;
        assert(offX > 0.3 || offZ > 0.3, `the middle of pool ${i} is on the ring at ${t}s`);
      }
    }
  });

  test('the kerb goes round all four walls, stays on them, and carries a bulb every hand all the way round', () => {
    const inX = TUNING.tray.innerWidth / 2;
    const inZ = TUNING.tray.innerDepth / 2;
    const seen = { left: 0, right: 0, far: 0, near: 0 };
    const parts = kerbParts();
    for (const part of parts) {
      const [x, , z] = part.p ?? [0, 0, 0];
      if (x < -inX) seen.left++;
      else if (x > inX) seen.right++;
      else if (z < -inZ) seen.far++;
      else if (z > inZ) seen.near++;
      const reachX = Math.abs(x) - inX;
      const reachZ = Math.abs(z) - inZ;
      assert(reachX > -0.012 || reachZ > -0.012, `a piece of the kerb at (${x.toFixed(2)}, ${z.toFixed(2)}) is inside the tray`);
      assert(Math.abs(x) < outX + 0.5 && Math.abs(z) < outZ + 0.5, 'a piece of the kerb is out on the carpet');
      part.g.dispose();
    }
    assertEqual(seen.left, seen.right, 'the two long walls are not built alike');
    assert(seen.far > 40 && seen.near > 40, 'an end wall has no kerb');
    const bulbs = bulbSpots();
    const sides = { left: 0, right: 0, far: 0, near: 0 };
    for (const [x, y, z] of bulbs) {
      assert(y > TUNING.tray.wallHeight, 'a bulb is below the top of the kerb');
      assert(Math.abs(x) > inX + 0.2 || Math.abs(z) > inZ + 0.2, 'a bulb hangs over the ring');
      if (x < -inX - 0.2) sides.left++;
      else if (x > inX + 0.2) sides.right++;
      else if (z < 0) sides.far++;
      else sides.near++;
    }
    assertEqual(sides.left, sides.right, 'the long walls have different numbers of bulbs');
    assertEqual(sides.far, sides.near, 'the end walls have different numbers of bulbs');
    assert(sides.left >= 30 && sides.far >= 15, 'the bulbs are too few to be a row of lights');
    note(`the kerb is ${parts.length} pieces in one draw call, and ${bulbs.length} bulbs in two`);
  });

  test('the floor is a circus ring: tan sawdust, a cream ring painted on it, a navy star in the middle', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => {
      // The mean of a small patch, so one shaving does not decide it.
      const c = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / 9;
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // The middle ring is 33 out from the middle of the board (56, 102); the near ring is 21 out from (56, 40).
    const inside = at(56 + 26, 102);
    const band = at(56 + 33, 102);
    const outside = at(56 + 40, 102);
    assert(sum(band) > sum(inside) + 60, `no painted ring: ${band.map(Math.round)} against ${inside.map(Math.round)}`);
    assert(sum(inside) > sum(outside) + 12, 'the sawdust inside the ring is no lighter than the sawdust round it');
    const nearBand = at(56, 40 + 21);
    assert(sum(nearBand) > sum(at(56, 40 + 14)) + 60, 'no ring at the near end');
    const starMiddle = at(56, 102);
    assert(starMiddle[2] > starMiddle[0] + 25 && sum(starMiddle) < 240, `no navy star in the middle: ${starMiddle.map(Math.round)}`);
    // Sawdust: a warm tan, well under the dice's ivory and nowhere near the Yellow face.
    for (const c of [inside, outside, at(30, 20), at(18, 76)]) {
      assert(c[0] > c[1] && c[1] > c[2] + 30, `the sawdust is not tan: ${c.map(Math.round)}`);
      assert(sum(c) < 520, `the sawdust is pale: ${c.map(Math.round)}`);
      assert(c[0] - c[2] < 110, `the sawdust is yellow: ${c.map(Math.round)}`);
    }
    // Even: two patches of open sawdust a long way apart are the same tone.
    assert(Math.abs(sum(at(22, 70)) - sum(at(90, 126))) < 12, 'the sawdust is blotchy');
  });

  test('the carpet outside is plum, and nothing on it is a face colour', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < px.length; i += 3) {
      r += px[i];
      g += px[i + 1];
      b += px[i + 2];
    }
    const n = px.length / 3;
    assert(r / n > g / n + 25 && b / n > g / n + 15, `the carpet is not plum: ${[r / n, g / n, b / n].map(Math.round)}`);
    assert((r + g + b) / n < 330, 'the carpet is pale');
  });

  test('the cannon stands in the top of its drum, and the trap door is a frame round one shaft', () => {
    const cannon = buildMound(theme.look.mound);
    const crown = cannon.group.children.filter((o) => o.userData.hazard?.crown);
    assert(crown.length >= 5, 'the cannon is missing from the top of the bump');
    cannon.dispose();
    const door = buildPit(theme.look.pit);
    assertEqual(door.live.length, 1, 'the trap door has no shaft drawn in it');
    assert(door.group.children.length >= 8, 'the trap door is a bare frame');
    door.dispose();
    assertEqual(isWaterPit(theme.look.pit.kind), false, 'the trap door is drawn as water');
  });

  test('nobody is shut in the wagon, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  circusWagon: {'));
    assert(/k\.in\('door'/.test(design.slice(0, 6000)), 'the wagon has no door standing open');
    const png = readFileSync('assets/arenas/bigtop.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 5000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/bigtop: require\('\.\.\/\.\.\/assets\/arenas\/bigtop\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });
});
