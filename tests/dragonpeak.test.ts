import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { BIRDS, EYE, EAR_REACH, eyeOpen, HEAD, HEAD_HALF, HOARD, LIFE_REACH, SMOKE, SPINE, TAIL, TAIL_SWISH, TAIL_X } from '../src/arena/dragonPlace';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { isWaterPit } from '../src/arena/hazardShapes';
import { PIT_MODES } from '../src/arena/pitShader';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { JAIL_SLOTS } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  Dragon's Peak, Season 4 of the pass, Shield & Scale (built 13 Dec
  2026): one season-pass battlefield's own tests. Everything here is
  specific to this one board; the rules every board shares are in
  arenaShape, hazards, arena, water, itemBlurbs and memory.

  The board's life is a dragon that lies still round the far end, so
  there is no lane of walkers to keep clear. What has to be kept is
  different: the dragon off the tray, off the wall and off the jail, the
  props out of the dragon, the tail's swish inside a phone's frame, and
  the eye shut most of the time (it is asleep).
*/
const WHAT = {
  id: 'dragonpeak',
  name: "Dragon's Peak",
  structure: 'hoardRock',
  jail: 'quartzCage',
  mound: 'goldHeap',
  pit: 'treasureHole',
  water: false,
  words: { pit: 'treasure hole', mound: 'gold heap', sink: "Clink! A dice fell in the dragon's treasure!" },
  blurb: 'A sleepy dragon guards its gold.',
  lifeFile: 'src/arena/dragonLife.tsx',
  lifeComponent: 'DragonLife',
} as const;

type Id = keyof typeof ARENA_THEMES;
const id = WHAT.id as Id;

const OUT_X = TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness;
const OUT_Z = TUNING.tray.innerDepth / 2 + TUNING.tray.wallThickness;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

suite(`${WHAT.name} · a pass battlefield with a kit of its own`, () => {
  test('it is won on the pass and nowhere else', () => {
    assert(THEMED_ARENA_META[id].pass === true, 'not a pass battlefield');
    assertEqual(THEMED_ARENA_META[id].name, WHAT.name, 'its name');
    assertEqual(THEMED_ARENA_META[id].short, 'Peak', 'its short name');
    assertEqual(THEMED_ARENA_META[id].skyColor, '#e8a878', 'its sky');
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

  test('the floor is the dark slate the plan asks for', () => {
    assertEqual(ARENA_THEMES[id].floor.a, '#5a5560', 'the first slate');
    assertEqual(ARENA_THEMES[id].floor.b, '#4e4954', 'the second slate');
  });

  test('the treasure hole is drawn by a shader of its own: coins at the bottom of a shaft', () => {
    assert('coins' in PIT_MODES, 'the pit shader has no coins mode');
    const shapes = code('src/arena/hazardShapes.ts');
    assert(/treasureHole:\s*\{\s*mode:\s*'coins'/.test(shapes), 'the treasure hole is not drawn with the coins mode');
    const shader = code('src/arena/pitShader.ts');
    assertEqual((shader.match(/MODE == 16/g) ?? []).length, 2, 'the coins mode needs a wall and a bottom, one branch each');
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('what stands in the strips stands close to the wall, in the near half the dragon leaves free', () => {
    /*
      Nothing walks round this board, so there is no lane to keep. A prop
      in a strip stands within half a pace of the wall (the heaps are wide
      and would be half inside the wall at 3.05), in the band beyond the
      far wall, or in a far corner.
    */
    for (const p of ARENA_THEMES[id].props) {
      const inBand = p.z <= -8.7;
      const byWall = Math.abs(p.x) >= 3.0 && Math.abs(p.x) <= 3.35;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      assert(inBand || byWall || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is out in the strip`);
    }
  });
});

suite(`${WHAT.name} · the dragon`, () => {
  /** How near a point is to the dragon's neck, back or tail, less their thickness: negative is inside it. */
  const clearOfDragon = (x: number, z: number): number => {
    let best = Infinity;
    for (const [sx, sz, , w] of SPINE) best = Math.min(best, Math.hypot(x - sx, z - sz) - w);
    for (const [tx, tz, r] of TAIL) best = Math.min(best, Math.hypot(x - tx, z - tz) - r - TAIL_SWISH.reach);
    best = Math.min(best, Math.hypot(x - HOARD.x, z - HOARD.z) - HOARD.r);
    return best;
  };

  test('it lies round the far end: head at the left wall, back behind the jail, tail down the right', () => {
    assert(HEAD.x < 0 && HEAD.z > -OUT_Z && HEAD.z < 0, 'the head is not along the far half of the left wall');
    const tip = TAIL[TAIL.length - 1];
    assert(tip[0] > OUT_X && tip[1] > -OUT_Z && tip[1] < 0, 'the tail does not end in the far half of the right strip');
    const behind = SPINE.filter(([x]) => Math.abs(x) < 2.4);
    assert(behind.length >= 3, 'nothing of it runs behind the jail');
    assertEqual(SPINE[SPINE.length - 1][0], TAIL[0][0], 'the tail does not start where the back ends (x)');
    assertEqual(SPINE[SPINE.length - 1][1], TAIL[0][1], 'the tail does not start where the back ends (z)');
  });

  test('none of it is on the tray, on the wall or in the jail', () => {
    const penBack = Math.min(...JAIL_SLOTS.map((s) => s.z)) - TUNING.prison.depth / 2 - 0.2;
    for (const [x, z, , w] of SPINE) {
      if (z > -OUT_Z) {
        assert(Math.abs(x) - w >= OUT_X, `the body at (${x}, ${z}) is ${w} thick and lies on the wall`);
      } else if (Math.abs(x) < TUNING.prison.innerWidth / 2 + 0.25) {
        assert(z + w <= penBack + 0.02, `the body at (${x}, ${z}) is ${w} thick and lies in the jail, whose back is at ${penBack.toFixed(2)}`);
      }
    }
    for (const [x, , r] of TAIL) assert(x - r >= OUT_X, `the tail at x ${x} is ${r} thick and lies on the wall`);
    assert(TAIL_X.min > OUT_X, `the swishing tail comes to x ${TAIL_X.min.toFixed(2)}, on to the wall at ${OUT_X}`);
    assert(Math.abs(HOARD.x) - HOARD.r >= OUT_X, 'its heap of gold lies on the wall');
  });

  test('its chin rests on top of the left wall, and nothing of its head is over the tray', () => {
    /*
      Reviewed 13 Dec 2026. On the ground in the strip the head could be
      no wider than the strip and was 45 pixels across on a phone; on the
      wall it is nearer the camera and half as big again. It may cover
      the wall. It may not reach past the wall's inside face.
    */
    const inside = TUNING.tray.innerWidth / 2;
    assert(HEAD.y >= TUNING.tray.wallHeight, 'the head is below the top of the wall, and would be in it');
    assert(HEAD.y <= TUNING.tray.wallHeight + 0.2, 'the head floats above the wall');
    assert(HEAD.x + HEAD_HALF <= -inside - 0.02, `the head reaches x ${(HEAD.x + HEAD_HALF).toFixed(2)}, over the tray, whose wall is at ${-inside}`);
    assert(HEAD.x - HEAD_HALF < -OUT_X, 'the head is narrower than the wall it lies on: it can be bigger');
    assert(HEAD.scale >= 1.5, 'the head is no bigger than it was on the ground');
    // The snout points along the wall, not across it: turned, its end would be over the tray.
    assert(Math.abs(HEAD.yaw) <= 0.06, 'the head is turned across the wall');
    // The ear on the board's side is laid back, flick and all.
    assert(HEAD.x + EAR_REACH <= -inside - 0.02, `the ear on the board's side reaches x ${(HEAD.x + EAR_REACH).toFixed(2)}`);
    // The neck comes up to it: its first ring is off the ground and under the skull.
    assert(SPINE[0][4] > 0.8 && SPINE[0][4] + SPINE[0][2] * 2 > HEAD.y, 'the neck does not come up to the head');
    assert(SPINE[SPINE.length - 1][4] === 0 && SPINE[4][4] === 0, 'the body is off the ground');
  });

  test('the smoke rings are a trail, not a bullseye', () => {
    // Rings leave a third of a life apart. Two neighbours must not overlap, whichever two.
    const size = (u: number) => SMOKE.from + (SMOKE.to - SMOKE.from) * (1 - (1 - u) * (1 - u));
    for (let k = 0; k < 20; k++) {
      const u = (k / 20) * (1 - 1 / SMOKE.rings);
      const v = u + 1 / SMOKE.rings;
      const apart = SMOKE.drift / SMOKE.rings;
      assert(apart > size(u) + size(v), `two rings ${apart.toFixed(2)} apart are ${size(u).toFixed(2)} and ${size(v).toFixed(2)} across: they overlap`);
    }
  });

  test('nothing that stands round the tray stands in the dragon', () => {
    for (const p of ARENA_THEMES[id].props) {
      const gap = clearOfDragon(p.x, p.z);
      assert(gap > 0.3 * (p.scale ?? 1), `a ${p.kind} at (${p.x}, ${p.z}) is ${gap.toFixed(2)} from the dragon`);
    }
  });

  test('it is asleep: the eye is shut most of the time, opens all the way, and shuts again', () => {
    let open = 0;
    let widest = 0;
    const steps = 2000;
    for (let i = 0; i < steps; i++) {
      const v = eyeOpen((i / steps) * EYE.every * 3);
      assert(v >= 0 && v <= 1, `the eye is ${v} open`);
      if (v > 0.02) open++;
      widest = Math.max(widest, v);
    }
    assertEqual(widest, 1, 'the eye never opens all the way');
    assert(open / steps < 0.35, `the eye is open ${Math.round((open / steps) * 100)}% of the time`);
    assert(open / steps > 0.1, 'the eye hardly ever opens');
    // Slow enough to be seen at twenty frames a second: lifting takes more than ten of them.
    assert(EYE.lift >= 0.5, 'the lid snaps open');
  });

  test('the birds go round over the strips and the dragon, never over the tray', () => {
    assert(BIRDS.length >= 2, 'the plan has small birds circling');
    for (const [x, z, rx, rz, y] of BIRDS) {
      assert(Math.abs(x) - rx > OUT_X, `a bird's round at x ${x} reaches over the wall`);
      assert(z + rz < OUT_Z && z - rz > -9, `a bird's round at z ${z} leaves the board's length`);
      assert(y > TUNING.tray.wallHeight, 'a bird flies lower than the wall top');
    }
  });

  test('nothing in it is frightening: no teeth, no fire, no bats', () => {
    const life = code(WHAT.lifeFile).toLowerCase();
    for (const word of ['teeth', 'tooth', 'fang', 'flame', 'fire', 'bat(', 'roar']) {
      assert(!life.includes(word), `${WHAT.lifeFile} mentions ${word}`);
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
      assert(!code('src/arena/dragonpeakBoard.tsx').includes(banned), `dragonpeakBoard.tsx uses ${banned}`);
    }
  });

  test('everything a tick places is placed before the first frame too', () => {
    const ticks = (life.match(/useSceneryTick\(tick\)/g) ?? []).length;
    const placed = (life.match(/useLayoutEffect\(\(\) => tick\(0\), \[tick\]\)/g) ?? []).length;
    assert(ticks >= 4, `only ${ticks} things move`);
    assertEqual(placed, ticks, 'a tick with nothing placing its things before the first frame');
  });

  test('every texture it builds goes through the app-wide cache', () => {
    for (const file of [WHAT.lifeFile, 'src/arena/dragonpeakBoard.tsx']) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('all of it is off the tray and inside both phone frames', () => {
    for (const [x, , z] of LIFE_REACH) {
      assert(Math.abs(x) > OUT_X || Math.abs(z) > OUT_Z, `(${x}, ${z}) is on the tray`);
    }
    for (const [label, aspect] of [['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const) {
      const camera = new THREE.PerspectiveCamera();
      fitCamera(camera, aspect);
      let worst = 0;
      for (const [x, y, z] of LIFE_REACH) {
        const ndc = new THREE.Vector3(x, y, z).project(camera);
        worst = Math.max(worst, Math.abs(ndc.x), Math.abs(ndc.y));
      }
      // The middle of its face, which is the thing a player has to be able to see.
      const face = new THREE.Vector3(HEAD.x, HEAD.y + 0.4 * HEAD.scale, HEAD.z + 0.4 * HEAD.scale).project(camera);
      assert(Math.abs(face.x) < 0.94, `${label}: the dragon's face is at ${(Math.abs(face.x) * 100).toFixed(0)}% of the way to the frame's edge`);
      note(`${WHAT.name}, ${label}: the life reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      // Not ON the edge either: a bird has wings and a ring has a thickness, and neither is counted here.
      assert(worst <= 0.97, `${label}: the life reaches ${(worst * 100).toFixed(1)}% of the way to the frame's edge`);
      // The sides of the dragon, at the height of its back: inside the frame with a little to spare, not on its edge.
      let side = 0;
      for (const [x, z, hh, w, lift] of SPINE) side = Math.max(side, Math.abs(new THREE.Vector3(x + Math.sign(x) * w, lift + hh, z).project(camera).x));
      for (const [x, z, r] of TAIL) side = Math.max(side, Math.abs(new THREE.Vector3(x + r, r, z).project(camera).x));
      note(`${WHAT.name}, ${label}: the dragon's sides reach ${(side * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(side <= 0.985, `${label}: the dragon's side is at ${(side * 100).toFixed(1)}% of the way to the frame's edge`);
    }
  });
});
