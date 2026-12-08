import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, assertEqual, suite, test } from './harness';
import { PRISONER_COLORS, type ColorDef } from '../src/game/colors';
import { MOAT, MOUND } from '../src/game/obstacles';
import { TUNING } from '../src/game/tuning';
import {
  applyTarget,
  inTarget,
  pickTargetSpot,
  targetBounds,
  type TargetSpot,
} from '../src/game/targetSpot';
import { isTestFlightBuild, setTestFlightForTest, TESTFLIGHT_CHANNEL } from '../src/game/testflight';

/**
 * The target spot (David, 8 Dec 2026: "Build the target spot idea just
 * for TestFlight"). A die resting in the ring is wild. These check the
 * rule, where the ring may go, and that only a TestFlight build sees it.
 */

const root = join(__dirname, '..');
const [red, blue, green] = PRISONER_COLORS;
const spot: TargetSpot = { x: 0, z: -2, radius: 0.6 };
const IN = { x: 0.1, z: -2.1 };
const OUT = { x: 1.8, z: 3 };

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

suite('Target spot', () => {
  test('no ring, or neither die in it: the throw counts as rolled', () => {
    const faces = [red, blue];
    assertEqual(applyTarget(faces, [IN, OUT], null, () => true, PRISONER_COLORS).faces, faces, 'no ring');
    const r = applyTarget(faces, [OUT, OUT], spot, () => true, PRISONER_COLORS);
    assertEqual(r.faces === faces, true, 'both outside');
    assertEqual(r.wild, false, 'not wild');
  });

  test('one die in the ring copies the other die, when that colour helps', () => {
    const r = applyTarget([red, blue], [IN, OUT], spot, () => true, PRISONER_COLORS);
    assertEqual(r.faces.map((f) => f.id).join(), [blue.id, blue.id].join(), 'die 0 in the ring takes blue');
    assert(r.wild, 'wild');
    const r2 = applyTarget([red, blue], [OUT, IN], spot, () => true, PRISONER_COLORS);
    assertEqual(r2.faces.map((f) => f.id).join(), [red.id, red.id].join(), 'die 1 in the ring takes red');
  });

  test('one die in the ring never copies a colour that does not help (Ultimate send-back)', () => {
    const helps = (c: ColorDef) => c.id !== blue.id; // blue already freed
    const r = applyTarget([red, blue], [IN, OUT], spot, helps, PRISONER_COLORS.filter(helps));
    assertEqual(r.faces.map((f) => f.id).join(), [red.id, blue.id].join(), 'unchanged');
    assertEqual(r.wild, false, 'not wild');
  });

  test('both dice in the ring: a colour still needed, preferring one showing', () => {
    const helps = (c: ColorDef) => c.id === blue.id || c.id === green.id;
    const r = applyTarget([red, blue], [IN, IN], spot, helps, [green, blue]);
    assertEqual(r.faces.map((f) => f.id).join(), [blue.id, blue.id].join(), 'blue, already showing');
    const r2 = applyTarget([red, red], [IN, IN], spot, (c) => c.id === green.id, [green]);
    assertEqual(r2.faces.map((f) => f.id).join(), [red.id, red.id].join(), 'a real match is left alone');
    const r3 = applyTarget([red, blue], [IN, IN], spot, (c) => c.id === green.id, [green]);
    assertEqual(r3.faces.map((f) => f.id).join(), [green.id, green.id].join(), 'green when neither showing helps');
    const r4 = applyTarget([red, blue], [IN, IN], spot, () => false, []);
    assertEqual(r4.wild, false, 'nothing needed, nothing changes');
  });

  test('inTarget is the die centre inside the radius', () => {
    assert(inTarget(spot, { x: 0.6, z: -2 }), 'on the edge counts');
    assert(!inTarget(spot, { x: 0.61, z: -2 }), 'just outside does not');
  });

  test('the ring always sits inside the walls, ahead of the dice, clear of the hazards', () => {
    const b = targetBounds();
    const layouts = [
      { mound: null, moat: null },
      { mound: { x: -0.8, z: -1.5 }, moat: null },
      { mound: null, moat: { x: 0.5, z: -2.2 } },
      { mound: { x: 1, z: -3 }, moat: { x: -0.6, z: -0.5 } },
    ];
    for (const [li, layout] of layouts.entries()) {
      const rand = seeded(li + 7);
      let prev: TargetSpot | null = null;
      for (let i = 0; i < 300; i++) {
        const s = pickTargetSpot(layout, rand, prev);
        assert(s.x >= b.minX && s.x <= b.maxX && s.z >= b.minZ && s.z <= b.maxZ, `layout ${li}: inside bounds`);
        assert(Math.abs(s.x) + s.radius <= TUNING.tray.innerWidth / 2, `layout ${li}: inside the side walls`);
        assert(s.z <= TUNING.targetSpot.farthestZ, `layout ${li}: ahead of the dice`);
        if (layout.mound) {
          const d = Math.hypot(s.x - layout.mound.x, s.z - layout.mound.z);
          assert(d >= MOUND.radius + s.radius, `layout ${li}: clear of the mound`);
        }
        if (layout.moat) {
          const half = MOAT.size / 2;
          const dx = Math.max(Math.abs(s.x - layout.moat.x) - half, 0);
          const dz = Math.max(Math.abs(s.z - layout.moat.z) - half, 0);
          assert(Math.hypot(dx, dz) >= s.radius, `layout ${li}: clear of the moat`);
        }
        prev = s;
      }
    }
  });

  test('the ring moves after a throw', () => {
    const rand = seeded(3);
    const layout = { mound: null, moat: null };
    let prev = pickTargetSpot(layout, rand);
    for (let i = 0; i < 200; i++) {
      const next = pickTargetSpot(layout, rand, prev);
      assert(Math.hypot(next.x - prev.x, next.z - prev.z) >= next.radius, 'moved at least a ring width');
      prev = next;
    }
  });

  test('only a build on the testflight channel sees it', () => {
    setTestFlightForTest(null);
    assertEqual(isTestFlightBuild(), false, 'no expo-updates channel in node: the App Store game');
    setTestFlightForTest(null);
    const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));
    assertEqual(eas.build.production.channel, 'main', 'the App Store build stays on main');
    assertEqual(eas.build.testflight?.channel, TESTFLIGHT_CHANNEL, 'a testflight build profile on the testflight channel');
    const screen = readFileSync(join(root, 'src/demo/DiceDemoScreen.tsx'), 'utf8');
    assert(
      screen.includes('isTestFlightBuild() && !live ? pickTargetSpot('),
      'the battle screen draws a ring only in a TestFlight build, and never against a person',
    );
    const two = readFileSync(join(root, 'src/demo/TwoPlayerScreen.tsx'), 'utf8');
    assert(!two.includes('targetSpot='), 'the two-player screen has no ring');
  });
});
