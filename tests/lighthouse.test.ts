import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { isWaterPit } from '../src/arena/hazardShapes';
import {
  BEAM_ON_BOARD,
  BEAM_TURN,
  GULL_REACH,
  GULLS,
  lightningAt,
  MAST,
  PENNANT_LENGTH,
  PENNANT_SWAY,
  PENNANT_Y,
  PENNANT_YAW,
  SEA_REACH,
} from '../src/arena/lighthouseLife';
import { CREEL_HEIGHT, CREEL_ROW, CREEL_SIZE, CREEL_TOP, CREEL_TURN } from '../src/arena/lighthouseBoard';
import { HARBOUR_LAMP, LAMP, POINT_END_Z, POINT_HALF_WIDTH, POINT_LIGHT, shoreDistance, SPUR } from '../src/arena/lighthousePlace';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fitCamera, menuCamera } from '../src/demo/cameraFit';
import { PRISONER_COLORS } from '../src/game/colors';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { JAIL_SLOTS } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  Lighthouse Point, Rumble & Rain (built 11 Dec 2026): what is specific
  to this one board. The rules every board shares are in arenaShape,
  hazards, arena, water, itemBlurbs and memory.
*/
const WHAT = {
  id: 'lighthouse',
  name: 'Lighthouse Point',
  structure: 'whitewash',
  jail: 'lobsterPot',
  mound: 'ropePile',
  pit: 'rockPool',
  /** The rock pool is real sea water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'rock pool', mound: 'rope pile', sink: 'Splash! A dice washed into the rock pool!' },
  blurb: 'A stormy cliff with a sweeping light.',
  lifeFile: 'src/arena/lighthouseLife.tsx',
  lifeComponent: 'LighthouseLife',
} as const;

const id = WHAT.id;
const theme = ARENA_THEMES[id];
const { innerWidth, innerDepth, wallThickness, wallHeight } = TUNING.tray;
const OUT_X = innerWidth / 2 + wallThickness;
const OUT_Z = innerDepth / 2 + wallThickness;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

const PHONES = [['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const;

/** How far toward the frame's edge a point lands: 1 is the edge. */
function reach(aspect: number, points: [number, number, number][]): number {
  const camera = new THREE.PerspectiveCamera();
  fitCamera(camera, aspect);
  let worst = 0;
  for (const [x, y, z] of points) {
    const ndc = new THREE.Vector3(x, y, z).project(camera);
    worst = Math.max(worst, Math.abs(ndc.x), Math.abs(ndc.y));
  }
  return worst;
}

suite(`${WHAT.name} · a pass battlefield with a kit of its own`, () => {
  test('it is won on the pass and nowhere else', () => {
    assert(THEMED_ARENA_META[id].pass === true, 'not a pass battlefield');
    assertEqual(THEMED_ARENA_META[id].name, WHAT.name, 'its name');
    assertEqual(THEMED_ARENA_META[id].short, 'Lighthouse', 'its short name');
    assertEqual(THEMED_ARENA_META[id].skyColor, '#4a5a6e', 'its sky, the grey of a storm');
    assertEqual(ARENA_UNLOCKS[id], undefined, 'it is on the trophy ladder');
    assertEqual(ARENA_PRICES[id], undefined, 'it is for sale');
    assert(PASS_ARENAS.includes(id), 'not listed with the pass battlefields');
    assert(!STORE_ARENAS.includes(id), 'it is on the coin shelf');
    assert(ARENAS[id] !== undefined, 'not in the registry');
  });

  test('its walls, jail, bump and pit are its own, and say what they are', () => {
    assertEqual(theme.structure, WHAT.structure, 'what it is built of');
    assertEqual(ARENA_JAILS[id], WHAT.jail, 'its jail');
    assertEqual(theme.look.mound.kind, WHAT.mound, 'its bump');
    assertEqual(theme.look.pit.kind, WHAT.pit, 'its pit');
    assertEqual(theme.look.pit.water === true, WHAT.water, 'whether the pit is water');
    assertEqual(isWaterPit(theme.look.pit.kind), WHAT.water, 'whether the pit is DRAWN as water');
    assertEqual(theme.look.words.pit, WHAT.words.pit, "the pit's name");
    assertEqual(theme.look.words.mound, WHAT.words.mound, "the bump's name");
    assertEqual(theme.look.words.sink, WHAT.words.sink, 'the message when a die falls in');
    assert(!/[—–]/.test(theme.look.words.sink), 'a long dash in the message');
  });

  test('its colours are the plan\'s: planks, whitewash, navy, and a brick that is not the Red face', () => {
    // The plan's planks were #b8a68a / #a39276. Repainted 13 Dec 2026, after
    // David saw the board ("the water and the arena floor are not good"):
    // under this bright rig they came out nearly as pale as the ivory dice.
    assertEqual(theme.floor.a, '#b08a60', 'the planks');
    assertEqual(theme.floor.b, '#93704c', 'the planks, the darker ones');
    assertEqual(theme.wall.color, '#d8dcdc', 'the whitewash');
    assertEqual(theme.tower.body, '#9a4a3a', 'the lighthouse brick');
    // Muted: nowhere near as strong as the Red face (#cc2533).
    const c = new THREE.Color(theme.tower.body);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl, THREE.SRGBColorSpace);
    assert(hsl.s < 0.5, `the brick is ${hsl.s.toFixed(2)} saturated, too close to a face colour`);
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });
});

suite(`${WHAT.name} · the point and the sea`, () => {
  test('the strips beside the walls stay clear: props stand against the wall or out in the sea', () => {
    for (const p of theme.props) {
      const inBand = p.z <= -8.7;
      const againstWall = Math.abs(p.x) >= 3.0 && Math.abs(p.x) <= 3.1;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      assert(inBand || againstWall || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is out in the lane`);
    }
  });

  test('what stands on the land is on the land, and what floats is in the water', () => {
    for (const p of theme.props) {
      const d = shoreDistance(p.x, p.z);
      if (p.kind === 'buoy') assert(d > 0.3, `a buoy at (${p.x}, ${p.z}) is aground`);
      else if (p.z > -7) assert(d < -0.2, `a ${p.kind} at (${p.x}, ${p.z}) is in the sea, or on its very edge`);
      else assert(d > 0.3, `a ${p.kind} at (${p.x}, ${p.z}) is neither on the point nor clear of it`);
    }
    assert(theme.props.some((p) => p.kind === 'buoy'), 'no buoy');
    for (const kind of ['ropeCoil', 'creels', 'seaGrass', 'seaRock']) {
      assert(theme.props.some((p) => p.kind === kind), `no ${kind} among the props`);
    }
  });

  test('the land holds everything that has to stand on it', () => {
    // The tray, the jail pen behind it, and the retreat in front.
    const corners: [number, number][] = [[OUT_X, OUT_Z], [-OUT_X, OUT_Z], [OUT_X, -OUT_Z], [-OUT_X, -OUT_Z]];
    for (const [x, z] of corners) assert(shoreDistance(x, z) < -0.3, `the tray's corner (${x}, ${z}) is in the sea`);
    for (const slot of JAIL_SLOTS) assert(shoreDistance(slot.x, slot.z - 1) < -0.3, 'the sea comes under the jail');
    for (const x of [-3.3, 3.3]) assert(shoreDistance(x, 5.35) < -0.5, 'a retreat post stands in the sea');
    assert(shoreDistance(-3.3, 7.9) < -1, 'the retreat pool is out at sea');
    assert(shoreDistance(MAST[0], MAST[1]) < -0.2, 'the signal mast is in the water');
    // And there is sea to see: down both sides, and beyond the far wall.
    assert(shoreDistance(3.9, 0) > 0.2 && shoreDistance(-3.9, 0) > 0.2, 'no sea beside the board');
    assert(shoreDistance(0, -8.6) > 0.4, 'no sea beyond the far wall');
  });

  test('the sea runs past the edge of every frame, an iPad\'s included', () => {
    /*
      The sea is one flat sheet. On a phone its first edges were out of
      sight; an iPad's frame is half as wide again, and there the water
      stopped at a ruled line beside the retreat with turf beyond it.

      Then the same again with two players on an iPad: TwoPlayerScreen
      draws two canvases, each half the screen, so each board is in a
      frame wider than it is tall (768 by about 510), and the sea stopped
      at a ruled line down both sides of both halves. 768 by 480 is that
      frame with something taken off its height, for margin. The home
      screen slides the same views down (menuCamera), which shows more
      of the far end, so both cameras are walked.
    */
    const frames = [...PHONES, ['iPad', 3 / 4], ['iPhone 15, two players', 393 / 426], ['iPad, two players', 768 / 480]] as const;
    for (const [label, aspect] of frames) {
      for (const fit of [fitCamera, menuCamera]) {
        const camera = new THREE.PerspectiveCamera();
        fit(camera, aspect);
        camera.updateMatrixWorld(true);
        for (const [nx, ny] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
          const ray = new THREE.Vector3(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
          // The sea lies a tenth below the ground, so a frame sees a little more of it.
          const sea = camera.position.clone().addScaledVector(ray, -(camera.position.y + 0.1) / ray.y);
          assert(Math.abs(sea.x) < SEA_REACH.x - 0.5, `${label}: the frame reaches x ${sea.x.toFixed(1)}, past the sea's edge`);
          assert(sea.z > SEA_REACH.far + 0.5 && sea.z < SEA_REACH.near - 0.5, `${label}: the frame reaches z ${sea.z.toFixed(1)}, past the sea's edge`);
        }
      }
    }
    // Wider than the ground it lies over, so that never shows an edge of its own beside the water.
    assert(SEA_REACH.x > 13 + 0.5, 'the sea is narrower than the ground plane under it');
  });

  test('the shader draws the same shore the rocks stand on', () => {
    /*
      The sea's shader cannot call shoreDistance, so it carries its own
      copy of the sum. The numbers in the two have to be the same ones.
    */
    const place = code('src/arena/lighthousePlace.ts');
    const life = code(WHAT.lifeFile);
    const glsl = life.slice(life.indexOf('const SEA_COAST_GLSL'), life.indexOf('const SEA_FRAGMENT'));
    const numbers = (s: string) => (s.match(/\d+\.\d+/g) ?? []).join(' ');
    const wobble = /return land \+ ([^;]+);/;
    const a = wobble.exec(place);
    const b = wobble.exec(glsl);
    assert(a !== null && b !== null, 'the wobble of the shore is not where it was');
    assertEqual(numbers(b![1]), numbers(a![1]), 'the wobble of the shore, shader against code');
    assert(glsl.includes('POINT_HALF_WIDTH') && glsl.includes('POINT_END_Z') && glsl.includes('SPUR'), 'the shader has its own idea of where the point is');
    for (const n of ['2.0', '5.2', '1.7', '0.35']) {
      assert(place.includes(n) && glsl.includes(n), `${n} is in one copy of the shore and not the other`);
    }
    assert(POINT_HALF_WIDTH > OUT_X + 0.6 && POINT_END_Z < -(OUT_Z + TUNING.prison.depth + 0.8), 'the point has shrunk');
    assert(SPUR[2] > 0.8, 'the spur under the tall light has shrunk');
  });
});

suite(`${WHAT.name} · the two lights`, () => {
  test('the tall light stands outside the far left corner, in frame, clear of the title', () => {
    assert(LAMP[0] < -OUT_X && LAMP[2] < -OUT_Z, 'the tower hangs over the board');
    assert(LAMP[0] + 0.5 < JAIL_SLOTS[0].x - 0.6, 'the tower crowds the jail');
    const top = POINT_LIGHT.footY + POINT_LIGHT.height + 0.9;
    assert(top > wallHeight * 2.2, 'the tall light is no taller than a corner piece');
    for (const [label, aspect] of PHONES) {
      // The gallery's rim on the outside, and the tip of the rod.
      const r = reach(aspect, [[LAMP[0] - 0.46, POINT_LIGHT.footY + POINT_LIGHT.height, LAMP[2]], [LAMP[0], top, LAMP[2]]]);
      note(`${WHAT.name}, ${label}: the tall light reaches ${(r * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(r <= 0.98, `${label}: the tall light is cut off`);
    }
    const camera = new THREE.PerspectiveCamera();
    fitCamera(camera, 393 / 852);
    const tip = new THREE.Vector3(LAMP[0], top, LAMP[2]).project(camera);
    assert(tip.y <= 0.86, `the tall light climbs to ${tip.y.toFixed(3)}, into the band the title sits in`);
  });

  test('the far corners are a lighthouse and its little sister, not a matching pair', () => {
    const walls = code('src/arena/storeBoards.tsx');
    assert(/function TallLight\(/.test(walls) && /function HarbourLight\(/.test(walls), 'one of the two lights is gone');
    assert(/parent\.position\.x < 0/.test(walls), 'the corner no longer asks which side it is on');
    assert(HARBOUR_LAMP[0] === OUT_X && HARBOUR_LAMP[2] === -OUT_Z, 'the harbour light has left its corner');
    assert(HARBOUR_LAMP[1] < LAMP[1] - 0.6, 'the harbour light is as tall as the lighthouse');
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
    for (const file of [WHAT.lifeFile, 'src/arena/lighthouseBoard.tsx']) {
      const src = code(file);
      assert(/useSceneryTick\(/.test(src), `nothing in ${file} is on the scenery clock`);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // The sea, the spray, the beam, the gulls and the mast all move.
    assert((life.match(/useSceneryTick\(/g) ?? []).length >= 5, 'part of the life has stopped moving');
    assert((life.match(/useLayoutEffect\(\(\) => tick\(0\)/g) ?? []).length >= 5, 'something is not in place until the first tick');
  });

  test('every texture it builds goes through the app-wide cache', () => {
    const built = (life.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
    const cached = (life.match(/cachedTexture\(/g) ?? []).length;
    assert(built >= 1 && built <= cached, `${built} textures built, ${cached} cachedTexture calls`);
  });

  test('the gulls keep off the board and inside the frame', () => {
    assert(GULLS.filter((g) => !g.sits).length >= 3 && GULLS.some((g) => g.sits), 'the gulls have gone');
    const points: [number, number, number][] = [];
    for (const g of GULLS) {
      const span = g.sits ? 0.12 : GULL_REACH;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const x = g.x + sx * (g.ax + span);
          const z = g.z + sz * (g.az + 0.25);
          // Never over the floor the dice roll on.
          assert(Math.abs(x) > innerWidth / 2 || Math.abs(z) > innerDepth / 2, `a gull hangs over the board at (${x.toFixed(2)}, ${z.toFixed(2)})`);
          points.push([x, g.y + 0.1, z]);
        }
      }
      // Over a strip it has to be above the wall; beyond the far wall, behind the jail.
      if (!g.sits && g.z > -OUT_Z) assert(g.y > wallHeight + 0.25, 'a gull flies into the wall');
    }
    const r = reach(393 / 852, points);
    note(`${WHAT.name}, iPhone 15: the gulls reach ${(r * 100).toFixed(0)}% of the way to the frame's edge`);
    assert(r <= 1, 'a gull leaves the frame on an iPhone 15');
  });

  test('the two gulls over the sea keep to either side of the buoy there', () => {
    /*
      On the first render one of them hung straight over the buoy, and
      the pair read as one muddle. Seen from this camera a thing in the
      air is drawn further out than the ground under it, so the test is
      made on the screen, not on the map.
    */
    const camera = new THREE.PerspectiveCamera();
    fitCamera(camera, 393 / 852);
    const across = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(camera).x;
    const buoys = theme.props.filter((p) => p.kind === 'buoy' && Math.abs(p.x) < 3);
    assert(buoys.length >= 1, 'no buoy out beyond the jail');
    for (const b of buoys) {
      const half = 0.3 * (b.scale ?? 1);
      const left = across(b.x - half, 0.3, b.z);
      const right = across(b.x + half, 0.3, b.z);
      for (const g of GULLS.filter((g) => !g.sits && g.z < -OUT_Z)) {
        const from = across(g.x - g.ax - GULL_REACH, g.y, g.z);
        const to = across(g.x + g.ax + GULL_REACH, g.y, g.z);
        assert(to < left || from > right, `the gull at x ${g.x} slides over the buoy at x ${b.x}`);
      }
    }
  });

  test('the lobster pots lie along the wall, all of them outside it, and no gull hangs in front of them', () => {
    /*
      The pots are one of the plan's named props, and they hardly
      showed. Each stack was two pots side by side ACROSS the strip, so
      the inner one was inside the wall and behind its top from this
      camera; and the gull that hangs over the left strip slid over the
      one pot that was left for part of every pass.
    */
    const stacks = theme.props.filter((p) => p.kind === 'creels');
    assert(stacks.some((p) => p.x < 0) && stacks.some((p) => p.x > 0), 'a strip has lost its lobster pots');
    assert(CREEL_ROW.length === 2, 'the stack is no longer two pots and a third on top');
    // End to end: a pot's length apart along the wall, and hardly off its line across.
    assert(Math.abs(CREEL_ROW[0][1] - CREEL_ROW[1][1]) >= CREEL_SIZE[1], 'the two pots on the ground overlap');
    // The top one rests on both, so its middle is between theirs.
    assert(CREEL_TOP[2] > Math.min(CREEL_ROW[0][1], CREEL_ROW[1][1]) && CREEL_TOP[2] < Math.max(CREEL_ROW[0][1], CREEL_ROW[1][1]), 'the third pot is not on the other two');
    const camera = new THREE.PerspectiveCamera();
    fitCamera(camera, 393 / 852);
    const up = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(camera).y;
    for (const p of stacks) {
      const s = p.scale ?? 1;
      for (const [x, z, yaw] of CREEL_ROW) {
        // Its corner nearest the wall, with the pot's own turn and the stack's.
        const swing = Math.abs(yaw) + CREEL_TURN;
        const across = (CREEL_SIZE[0] / 2) * Math.cos(swing) + (CREEL_SIZE[1] / 2) * Math.sin(swing) + Math.abs(z) * Math.sin(CREEL_TURN);
        const inner = Math.abs(p.x) - (Math.abs(x) + across) * s;
        assert(inner >= OUT_X, `a lobster pot at (${p.x}, ${p.z}) reaches x ${inner.toFixed(2)}, inside the wall`);
      }
      // The whole row on the screen: from the top pot's far side to the floats off the near end.
      const top = up(p.x, (CREEL_TOP[1] + CREEL_HEIGHT) * s, p.z - 0.75 * s);
      const bottom = up(p.x, 0, p.z + 1.2 * s);
      for (const g of GULLS.filter((g) => !g.sits && g.z > -OUT_Z && Math.sign(g.x) === Math.sign(p.x))) {
        // A thing in the air is drawn further up the screen than the ground under it.
        const lowest = up(g.x, g.y, g.z + g.az + 0.25);
        const highest = up(g.x, g.y, g.z - g.az - 0.25);
        assert(lowest > top || highest < bottom, `the gull at (${g.x}, ${g.z}) slides in front of the lobster pots at (${p.x}, ${p.z})`);
      }
    }
    // And the gull that sits on them sits on the top one.
    const right = stacks.find((p) => p.x > 0)!;
    const sitter = GULLS.find((g) => g.sits && Math.abs(g.x - right.x) < 0.3 && Math.abs(g.z - right.z) < 0.3);
    assert(sitter !== undefined, 'no gull sits on the pots');
    const potTop = (CREEL_TOP[1] + CREEL_HEIGHT) * (right.scale ?? 1);
    assert(sitter!.y > potTop && sitter!.y < potTop + 0.12, `the sitting gull is at ${sitter!.y.toFixed(2)}, the top pot at ${potTop.toFixed(2)}`);
  });

  test('the pennant streams across the mast, where this camera can see it', () => {
    /*
      A pole standing behind the board is drawn as a line running up the
      screen. A pennant streaming straight downwind lay along that line
      and the two were one striped pole.
    */
    assert(PENNANT_YAW > 0.45 && PENNANT_YAW < 1.2, 'the pennant streams straight down the wind, or straight across it');
    const tipX = MAST[0] + Math.sin(PENNANT_YAW) * PENNANT_LENGTH;
    const tipZ = MAST[1] + Math.cos(PENNANT_YAW) * PENNANT_LENGTH;
    // As far toward the frame's edge as the wind ever swings it.
    const outX = MAST[0] + Math.sin(PENNANT_YAW + PENNANT_SWAY) * PENNANT_LENGTH;
    const outZ = MAST[1] + Math.cos(PENNANT_YAW + PENNANT_SWAY) * PENNANT_LENGTH;
    for (const [label, aspect] of PHONES) {
      const camera = new THREE.PerspectiveCamera();
      fitCamera(camera, aspect);
      const foot = new THREE.Vector3(MAST[0], 0, MAST[1]).project(camera);
      const head = new THREE.Vector3(MAST[0], PENNANT_Y, MAST[1]).project(camera);
      const tip = new THREE.Vector3(tipX, PENNANT_Y, tipZ).project(camera);
      // Screen directions, with the frame's own shape taken out.
      const pole = new THREE.Vector2((head.x - foot.x) * aspect, head.y - foot.y).normalize();
      const flag = new THREE.Vector2((tip.x - head.x) * aspect, tip.y - head.y).normalize();
      const angle = (Math.acos(Math.abs(pole.dot(flag))) * 180) / Math.PI;
      assert(angle > 30, `${label}: the pennant lies within ${angle.toFixed(0)} degrees of the pole's own line`);
      // Wider than the tip by half the cloth, and the ripple.
      const r = reach(aspect, [[outX + 0.1, PENNANT_Y, outZ], [MAST[0], PENNANT_Y + 0.2, MAST[1]]]);
      note(`${WHAT.name}, ${label}: the pennant reaches ${(r * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(r <= 1, `${label}: the pennant streams out of the frame`);
    }
  });

  test('the beam is held down over the board, so a face under it still reads as itself', () => {
    /*
      The beam is warm light added over whatever is under it. At the
      strength it has over the sea it turned an Orange face halfway to
      Yellow. Over the floor and the pen the shader holds it to
      BEAM_ON_BOARD; this lays that much of it over each of the six
      colours and checks the result is still far nearer its own colour
      than any other.
    */
    assert(BEAM_ON_BOARD >= 0.08 && BEAM_ON_BOARD <= 0.18, `the beam adds ${BEAM_ON_BOARD} over the board`);
    assert(/min\(lit, \$\{BEAM_ON_BOARD\.toFixed\(2\)\}\)/.test(life), 'the shader no longer holds the beam down over the board');
    assert(/cameraPosition/.test(life), 'the beam no longer works out what it is seen over');
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const light = rgb('#ffdc96');
    const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const face of PRISONER_COLORS) {
      const lit = rgb(face.hex).map((c, i) => Math.min(1, c + light[i] * BEAM_ON_BOARD));
      const own = far(lit, rgb(face.hex));
      for (const other of PRISONER_COLORS) {
        if (other.id === face.id) continue;
        const d = far(lit, rgb(other.hex));
        assert(own < d * 0.7, `under the beam ${face.label} is ${own.toFixed(2)} from itself and ${d.toFixed(2)} from ${other.label}`);
      }
    }
  });

  test('the beam turns slowly, and the lightning is soft, slow and rare', () => {
    // Two beams, so one crosses the board every half turn: "every few seconds".
    assert(BEAM_TURN / 2 >= 5 && BEAM_TURN / 2 <= 10, `a beam crosses every ${BEAM_TURN / 2}s`);
    // The rig is three fixed lights; the life adds none.
    for (const lamp of ['pointLight', 'spotLight', 'directionalLight', 'ambientLight', 'hemisphereLight']) {
      assert(!life.includes(`<${lamp}`), `the life adds a ${lamp}`);
    }
    // Lightning, sampled at the twenty frames a second the idle board draws.
    let lit = 0;
    let jump = 0;
    let peak = 0;
    let flashes = 0;
    let before = 0;
    const frames = 20 * 600;
    for (let i = 0; i < frames; i++) {
      const now = lightningAt(i / 20);
      assert(now >= 0 && now <= 1, 'the lightning is out of range');
      if (now > 0.02) lit++;
      if (before <= 0.02 && now > 0.02) flashes++;
      jump = Math.max(jump, Math.abs(now - before));
      peak = Math.max(peak, now);
      before = now;
    }
    note(`${WHAT.name}: ${flashes} flashes in ten minutes, lit ${((lit / frames) * 100).toFixed(0)}% of the time, biggest step between frames ${jump.toFixed(2)}`);
    assert(peak > 0.6, 'the lightning never shows');
    assert(jump <= 0.42, `the lightning jumps ${jump.toFixed(2)} in one frame: a flash, not a flicker`);
    assert(lit / frames < 0.14, 'the lightning is on too much of the time');
    assert(flashes >= 12 && flashes <= 30, `${flashes} flashes in ten minutes`);
  });
});
