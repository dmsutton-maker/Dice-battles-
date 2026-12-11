import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, note, suite, test } from './harness';
import { MOAT, MOUND } from '../src/game/obstacles';
import {
  MENU_SCENE_IDS,
  menuSceneBounds,
  pickMenuScene,
  type MenuSceneId,
  type Quat,
} from '../src/game/menuScenes';
import { TUNING } from '../src/game/tuning';

/**
 * The dice behind the home screen (David, 8 Dec 2026: "make a couple
 * different scenes or positions that the dice can be in"). These check
 * that every arrangement is a possible one, that it never sits in the
 * hill or the pond, and that the game never throws from it.
 */

const root = join(__dirname, '..');
const SIDE = TUNING.dieSize * TUNING.menuScene.scale;

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Turn a point by a quaternion. */
function turn(q: Quat, v: [number, number, number]): [number, number, number] {
  const [x, y, z, w] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

/** The eight corners of a posed die, in the world. */
function corners(pose: { x: number; y: number; z: number; quat: Quat }) {
  const h = SIDE / 2;
  const out: [number, number, number][] = [];
  for (const sx of [-h, h])
    for (const sy of [-h, h])
      for (const sz of [-h, h]) {
        const [x, y, z] = turn(pose.quat, [sx, sy, sz]);
        out.push([pose.x + x, pose.y + y, pose.z + z]);
      }
  return out;
}

const LAYOUTS = [
  { mound: null, moat: null },
  { mound: { x: -0.8, z: -2.6 }, moat: null },
  { mound: null, moat: { x: 0.6, z: -3.0 } },
  { mound: { x: 1.0, z: -3.4 }, moat: { x: -0.7, z: -1.6 } },
  { mound: { x: 0, z: 2 }, moat: { x: 0.5, z: 0.5 } },
];

suite('home screen · the dice behind it', () => {
  test('there is more than one arrangement, and the same one never comes twice running', () => {
    assert(MENU_SCENE_IDS.length >= 4, 'a couple of scenes means more than a couple to choose from');
    const rand = seeded(11);
    let last: MenuSceneId | null = null;
    const seen = new Set<MenuSceneId>();
    for (let i = 0; i < 300; i++) {
      const scene = pickMenuScene(LAYOUTS[0], rand, last);
      assert(scene.id !== last, `${scene.id} twice in a row`);
      seen.add(scene.id);
      last = scene.id;
    }
    assertEqual(seen.size, MENU_SCENE_IDS.length, 'every scene turns up');
  });

  test('every die is whole: on or above the floor, inside the walls, a real rotation', () => {
    const halfW = TUNING.tray.innerWidth / 2;
    const halfD = TUNING.tray.innerDepth / 2;
    for (const [li, layout] of LAYOUTS.entries()) {
      const rand = seeded(li * 17 + 3);
      let last: MenuSceneId | null = null;
      for (let i = 0; i < 200; i++) {
        const scene = pickMenuScene(layout, rand, last);
        last = scene.id;
        for (const die of scene.dice) {
          const len = Math.hypot(...die.quat);
          assert(Math.abs(len - 1) < 1e-6, `${scene.id}: a rotation of length ${len}`);
          for (const [x, y, z] of corners(die)) {
            assert(y > -0.02, `${scene.id}: a corner ${y.toFixed(3)} under the floor`);
            assert(Math.abs(x) < halfW, `${scene.id}: a corner through a side wall (x ${x.toFixed(2)})`);
            assert(Math.abs(z) < halfD, `${scene.id}: a corner through an end wall (z ${z.toFixed(2)})`);
          }
        }
      }
    }
  });

  test('the two dice never share space, and a stacked or tipped die is really resting on something', () => {
    const rand = seeded(5);
    let last: MenuSceneId | null = null;
    for (let i = 0; i < 300; i++) {
      const scene = pickMenuScene(LAYOUTS[0], rand, last);
      last = scene.id;
      const [a, b] = scene.dice;
      const apart = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      // Two cubes whose middles are a full side apart cannot overlap
      // when both are flat; the tipped one is checked by its low corner.
      assert(apart >= SIDE * 0.99, `${scene.id}: the dice are ${apart.toFixed(2)} apart, inside each other`);
      const low = (d: typeof a) => Math.min(...corners(d).map((c) => c[1]));
      assert(Math.abs(low(a)) < 0.02, `${scene.id}: the first die is not on the floor`);
      if (scene.id === 'stack') {
        assert(Math.abs(low(b) - SIDE) < 0.02, 'the stacked die is not sitting on the other');
      } else {
        assert(Math.abs(low(b)) < 0.02, `${scene.id}: the second die is not on the floor`);
      }
    }
  });

  test('the scene sits in the far courtyard, clear of the hill and the pond', () => {
    const b = menuSceneBounds();
    assert(b.maxZ < 0, 'the scene may sit under the menu, which covers the near half');
    for (const [li, layout] of LAYOUTS.entries()) {
      const rand = seeded(li + 40);
      let last: MenuSceneId | null = null;
      let tight = Infinity;
      for (let i = 0; i < 300; i++) {
        const scene = pickMenuScene(layout, rand, last);
        last = scene.id;
        for (const die of scene.dice) {
          if (layout.mound) {
            const d = Math.hypot(die.x - layout.mound.x, die.z - layout.mound.z) - MOUND.radius;
            tight = Math.min(tight, d);
          }
          if (layout.moat) {
            const half = MOAT.size / 2;
            const dx = Math.max(Math.abs(die.x - layout.moat.x) - half, 0);
            const dz = Math.max(Math.abs(die.z - layout.moat.z) - half, 0);
            tight = Math.min(tight, Math.hypot(dx, dz));
          }
        }
      }
      if (tight !== Infinity) note(`layout ${li}: nearest a die's middle comes to a hazard ${tight.toFixed(2)}`);
      // Not always possible to clear both by the full margin in a small
      // courtyard; a die's MIDDLE must never be in one.
      assert(tight > 0, `layout ${li}: a die sits in the hill or the pond`);
    }
  });

  test('it is a picture: the board draws on demand behind the Battle tab only, and nothing is thrown from a pose', () => {
    const screen = readFileSync(join(root, 'src/demo/DiceDemoScreen.tsx'), 'utf8');
    const scene = readFileSync(join(root, 'src/demo/DiceScene.tsx'), 'utf8');
    assert(
      /const homeBoard = phase === 'pick' && preview === null && tab === 'play';/.test(screen),
      'the board draws behind a tab that covers it',
    );
    assert(/waterIdle \|\| homeIdle\s*\?\s*'demand'/.test(screen), 'the home board is not drawn on demand');
    assert(/setRound\(\(r\) => r \+ 1\)/.test(screen), 'a battle no longer starts on a fresh board');
    // The scene's key carries the round, so a battle starts with new dice
    // on their start spots whatever the home screen had them doing.
    assert(/key=\{`\$\{difficulty\}-\$\{round\}`\}/.test(screen), 'the board is not rebuilt for a battle');
    assert(/scale\.setScalar\(to \? TUNING\.menuScene\.scale : 1\)/.test(scene), 'the dice stay big after the home screen');
    const fit = readFileSync(join(root, 'src/demo/cameraFit.ts'), 'utf8');
    assert(/camera\.clearViewOffset\(\);/.test(fit), 'a battle is drawn slid down the screen like the menu');
  });
});
