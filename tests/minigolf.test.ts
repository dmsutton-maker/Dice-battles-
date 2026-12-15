import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { bulbSpots, courseParts, FLAG_HUES, kerbParts, logParts } from '../src/arena/minigolfBoard';
import { CHEER_LIFT, FROG_GAPE, FROG_HINGE, frogBodyParts, frogHeadParts, golferParts, putterParts, putterTurn, SHOULDER, SWING } from '../src/arena/minigolfLife';
import { PIT_MODES } from '../src/arena/pitShader';
import {
  BALL_R, ballShown, ballZ, CASTLE, cheerAt, FAIRWAY, fountainAt, FROG, GOLFER, GOLFER_SCALE, GOLFER_X, GOLFER_Z, GOLFERS, GROUND, HOLES, holeOf, hopAt,
  LANE_POINTS, LOG, MILL, mouthAt, POND, PUTT, PUTTER, RESET, ROLL_SECONDS, rollAt, SAIL_SECONDS, STRIKE, swingAt, TEE_Z, TURN_SECONDS, turnAt,
} from '../src/arena/minigolfPlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  Mini Golf's own tests (a coin-shop battlefield, 14 Dec 2026), from the
  season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.
*/
const WHAT = {
  id: 'minigolf',
  name: 'Mini Golf',
  price: 1625,
  structure: 'brickKerb',
  jail: 'clubKiosk',
  mound: 'golfBall',
  pit: 'golfCup',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'cup', mound: 'giant golf ball', sink: 'Plop! A dice rolled into the cup!' },
  blurb: 'Putt past a windmill and a hungry frog.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/minigolfLife.tsx',
  lifeComponent: 'MinigolfLife',
  /** Where the life is, as world points to project through the game's camera (minigolfPlace.ts). */
  lane: LANE_POINTS.map(([x, z]) => [x, z] as [number, number]),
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
    // In the lower middle of the shelf, and nobody else's price.
    for (const other of STORE_ARENAS) {
      if (other !== id) assert(ARENA_PRICES[other] !== WHAT.price, `${other} costs the same`);
    }
    assert(WHAT.price > ARENA_PRICES.candy! && WHAT.price < ARENA_PRICES.glade!, 'it is not in the lower middle of the shelf');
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
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('nothing stands on the two holes beside the board: what stands still is beyond a cup, or beyond the kiosk', () => {
    /*
      On this board the strips beside the walls ARE the next two holes
      of the course, and the golfers stand at their far ends. A prop
      stands beyond the near end of the fairway on its side, or beyond
      the far end of both (beside the kiosk, or in the band behind it).
    */
    for (const p of ARENA_THEMES[id].props) {
      const side = p.x < 0 ? -1 : 1;
      const beyondCup = Math.abs(p.x) > outX && p.z >= holeOf(side).zNear + FAIRWAY.kerb + 0.2;
      const beyondTee = p.z <= FAIRWAY.zFar - 1.2;
      assert(beyondCup || beyondTee, `a ${p.kind} at (${p.x}, ${p.z}) is on a fairway, or in a golfer's way`);
    }
    // The castle and the pond are where the course's own pieces expect them.
    const castle = ARENA_THEMES[id].props.find((p) => p.kind === 'golfCastle')!;
    const pond = ARENA_THEMES[id].props.find((p) => p.kind === 'fountainPond')!;
    assert(castle.x === CASTLE.x && castle.z === CASTLE.z, 'the castle is not on its green');
    assert(pond.x === POND.x && pond.z === POND.z, 'the pond is not under its fountain');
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
    for (const file of [WHAT.lifeFile, 'src/arena/minigolfBoard.tsx', 'src/arena/minigolfPlace.ts']) {
      const src = code(file);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
  });

  test('every texture it builds goes through the app-wide cache', () => {
    for (const file of [WHAT.lifeFile, 'src/arena/minigolfBoard.tsx']) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('its lane is off the tray and inside both phone frames', () => {
    for (const [x, z] of WHAT.lane) {
      assert(Math.abs(x) > outX || Math.abs(z) > outZ, `(${x}, ${z}) is on the tray`);
    }
    for (const { label, camera } of cameras) {
      let worst = 0;
      for (const [x, z] of WHAT.lane) {
        for (const y of [GROUND, GROUND + GOLFER.height * GOLFER_SCALE]) {
          const r = reach(camera, x, y, z);
          worst = Math.max(worst, r.x, r.y);
        }
      }
      note(`${WHAT.name}, ${label}: the lane reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the life leaves the frame`);
    }
  });

  /** Every corner of a fused shape, as points. */
  const cornersOf = (g: THREE.BufferGeometry) => {
    const at = g.getAttribute('position');
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < at.count; i++) out.push(new THREE.Vector3(at.getX(i), at.getY(i), at.getZ(i)));
    return out;
  };
  /** Where a point of golfer `who` is in the world: the golfer faces the board from outside its own fairway. */
  const stood = (who: (typeof GOLFERS)[number], v: THREE.Vector3) =>
    new THREE.Vector3(
      who.side * (GOLFER_X - v.z * GOLFER_SCALE),
      GROUND + 0.012 + v.y * GOLFER_SCALE,
      GOLFER_Z + who.side * v.x * GOLFER_SCALE,
    );
  /** A point of the arms and putter, turned `turn` radians about the shoulders toward the cup, measured from the golfer's feet. */
  const swung = (who: (typeof GOLFERS)[number], v: THREE.Vector3, turn: number) => {
    const a = who.side * turn;
    return new THREE.Vector3(v.x * Math.cos(a) - v.y * Math.sin(a), SHOULDER.y + v.x * Math.sin(a) + v.y * Math.cos(a), SHOULDER.z + v.z);
  };

  test('a golfer is big enough to see, whole inside an iPhone 15, and stands SIDE-ON beside the ball, off the felt', () => {
    // David, 15 Dec 2026: "that's not how you hit a golf ball". They stood astride the line, facing the player.
    const body = fuse(golferParts('#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff'));
    const arms = fuse(putterParts('#ffffff', '#ffffff', '#ffffff'));
    body.computeBoundingBox();
    arms.computeBoundingBox();
    const b = body.boundingBox!;
    const a = arms.boundingBox!;
    // The golfer that is built is the size the sums are done with.
    assert(b.max.x - b.min.x <= GOLFER.width + 0.01 && b.max.x - b.min.x >= GOLFER.width - 0.04, `a golfer is ${(b.max.x - b.min.x).toFixed(3)} across, not ${GOLFER.width}`);
    assert(b.max.y <= GOLFER.height + 0.005 && b.min.y >= -0.001, `a golfer is ${b.max.y.toFixed(3)} tall, over ${GOLFER.height}`);
    assert(b.min.z >= -GOLFER.back - 0.001, `a golfer reaches ${(-b.min.z).toFixed(3)} behind the feet, over ${GOLFER.back}`);
    // The feet are apart ALONG the putt and the shoulders lie along it: the built golfer faces +z, where the ball is.
    assert(Math.abs(b.max.x + b.min.x) < 0.01, 'the golfer is not square to the ball');
    // The putter hangs from the shoulders to the ground, and its blade is on the ball's line in front of the feet.
    assert(Math.abs(a.min.y + SHOULDER.y) < 0.012 && a.min.y + SHOULDER.y >= 0, `the putter stops ${(a.min.y + SHOULDER.y).toFixed(3)} off the ground`);
    const toe = a.max.z + SHOULDER.z;
    assert(Math.abs(toe - (GOLFER.stand + PUTTER.blade / 2)) < 0.005, `the blade's toe is ${toe.toFixed(3)} in front of the feet`);
    assertEqual(GOLFER_X, FAIRWAY.x + GOLFER.stand * GOLFER_SCALE, 'the ball is not on the line the putter hangs over');
    // Both hands together: the two arms meet at one grip on the golfer's middle line.
    const armCorners = cornersOf(arms);
    const atGrip = armCorners.filter((v) => Math.abs(v.y + 0.19) < 0.03);
    assert(atGrip.length > 20 && atGrip.every((v) => Math.abs(v.x) < 0.06), 'the hands are apart');

    // It is a PUTTER: a thin shaft and a small flat blade, not a broom.
    assert(PUTTER.shaft * 2 <= 0.025, `the shaft is ${(PUTTER.shaft * 2).toFixed(3)} thick`);
    assert(PUTTER.blade <= 0.1 && PUTTER.blade >= BALL_R / GOLFER_SCALE * 2, `the blade is ${PUTTER.blade} long`);
    assert(PUTTER.face <= PUTTER.blade / 2.5 && PUTTER.tall <= PUTTER.blade / 2.5, 'the head is a block, not a blade');
    // Nothing of the head is wider ACROSS... along the putt than the blade is thick: the old one was a 0.13 brush side-on to its sweep.
    const head = armCorners.filter((v) => v.y + SHOULDER.y < PUTTER.tall + 0.01);
    const headAlong = Math.max(...head.map((v) => v.x)) - Math.min(...head.map((v) => v.x));
    const headAcross = Math.max(...head.map((v) => v.z)) - Math.min(...head.map((v) => v.z));
    assert(headAlong <= PUTTER.face + 0.001, `the head is ${headAlong.toFixed(3)} thick along the putt`);
    assert(Math.abs(headAcross - PUTTER.blade) < 0.002, `the head is ${headAcross.toFixed(3)} from heel to toe`);
    // 34 points across the shoulders on a screen 393 wide (the tray's 5.6 units span about 320), and a hat's size of hat.
    const points = ((GOLFER.width * GOLFER_SCALE) / 5.6) * 320;
    assert(points >= 34, `a golfer is ${points.toFixed(0)} points across`);
    assert(((0.27 * GOLFER_SCALE) / 5.6) * 320 >= 28, 'the hat is a dot');

    const bodyCorners = cornersOf(body);
    let worst = 0;
    for (const who of GOLFERS) {
      // Beside the tee, the ball between the feet along the putt, the feet on the paving clear of the kerb.
      assert(Math.abs(GOLFER_Z - TEE_Z) < (GOLFER.width / 2) * GOLFER_SCALE - 0.1, 'the ball is not between the golfer\'s feet');
      assert(GOLFER_Z - (GOLFER.width / 2) * GOLFER_SCALE > FAIRWAY.zFar, 'a golfer stands off the far end of the hole');
      const toes = GOLFER_X - GOLFER.toe * GOLFER_SCALE;
      assert(toes >= FAIRWAY.x + FAIRWAY.halfWidth + FAIRWAY.kerb - 0.002, `the golfer's toes are in the kerb (${toes.toFixed(3)})`);
      assert(toes < FAIRWAY.x + FAIRWAY.halfWidth + FAIRWAY.kerb + 0.06, 'the golfer stands a stride away from the hole');
      // EVERY corner of the golfer, and of the arms and putter at address, at both ends of the putt, and all the
      // way up through the cheer, is inside the frame: seven parts in a hundred in from the edge of an iPhone 15.
      const all: THREE.Vector3[] = bodyCorners.map((v) => stood(who, v));
      for (let turn = -SWING; turn <= CHEER_LIFT + 1e-9; turn += 0.09) for (const v of armCorners) all.push(stood(who, swung(who, v, turn)));
      for (const p of all) {
        const r = reach(cameras[0].camera, p.x, p.y, p.z);
        worst = Math.max(worst, r.x);
        assert(r.x <= 0.93, `the golfer on side ${who.side} comes too near the edge of an iPhone 15's frame (${r.x.toFixed(3)})`);
        assert(r.y <= 0.86, `the golfer on side ${who.side} is up in the title band (${r.y.toFixed(3)})`);
        // Nothing of a golfer is over the tray, or in the wall, at any moment; nor under the paving.
        assert(Math.abs(p.x) > outX + 0.15, `the golfer on side ${who.side} reaches the wall (${p.x.toFixed(2)})`);
        assert(p.y > GROUND, 'the putter goes into the ground');
      }
    }
    body.dispose();
    arms.dispose();
    note(`a golfer is ${points.toFixed(0)} points across and comes within ${(worst * 100).toFixed(1)}% of the way to the edge of an iPhone 15`);
    assertEqual(GOLFERS.length, 2, 'how many golfers there are');
    assert(GOLFERS[0].shirt !== GOLFERS[1].shirt && GOLFERS[0].ball !== GOLFERS[1].ball, 'the two golfers are dressed alike');
  });

  test('the putt is a pendulum along the line: the blade meets the ball as the ball leaves, never passes through it, and stays low', () => {
    const arms = fuse(putterParts('#ffffff', '#ffffff', '#ffffff'));
    const head = cornersOf(arms).filter((v) => v.y + SHOULDER.y < PUTTER.tall + 0.01);
    arms.dispose();
    const life = readFileSync('src/arena/minigolfLife.tsx', 'utf8');
    assert(/arms\.current\.rotation\.z = who\.side \* putterTurn\(s\)/.test(life), 'the arms do not turn about the line the golfer faces along');
    assert(/rotation=\{\[0, -who\.side \* \(Math\.PI \/ 2\), 0\]\}/.test(life), 'the golfers do not face the board from outside their fairways');
    for (const who of GOLFERS) {
      const x0 = who.side * FAIRWAY.x;
      let wasBehind = true;
      let low = Infinity;
      let back = Infinity;
      let through = -Infinity;
      for (let s = 0; s <= STRIKE + PUTT.down; s += 0.01) {
        const pts = head.map((v) => stood(who, swung(who, v, putterTurn(s))));
        const front = Math.max(...pts.map((p) => p.z));
        const sole = Math.min(...pts.map((p) => p.y));
        const mid = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
        // On the ball's line the whole way: it swings ALONG the putt, not across it.
        assert(Math.abs(mid - x0) < 0.03, `the blade is ${(mid - x0).toFixed(3)} off the ball's line at ${s.toFixed(2)}s`);
        // Low: the sole is never more than a ball's width off the felt during the putt.
        assert(sole - (GROUND + 0.012) < BALL_R * 2, `the putter is ${(sole - GROUND).toFixed(3)} off the felt at ${s.toFixed(2)}s`);
        low = Math.min(low, sole);
        back = Math.min(back, front);
        through = Math.max(through, front);
        // It never reaches past the back of the ball while the ball is there to be passed.
        const ballBack = ballZ(rollAt(s), who.side) - BALL_R;
        assert(front <= ballBack + 0.012, `the blade is ${(front - ballBack).toFixed(3)} into the ball at ${s.toFixed(2)}s`);
        if (s < STRIKE - 0.011) assertEqual(rollAt(s), 0, 'the ball leaves before it is struck');
        if (wasBehind && s >= STRIKE - 1e-9) {
          // The moment of contact: the face is on the back of the ball, moving forward, and the ball goes now.
          assert(Math.abs(front - ballBack) < 0.02, `at the strike the blade is ${(ballBack - front).toFixed(3)} short of the ball`);
          assert(swingAt(s + 0.02) > swingAt(s - 0.02) + 0.05, 'the putter is not moving forward at the strike');
          assert(rollAt(s + 0.05) > 0, 'the ball waits after it is struck');
          wasBehind = false;
        }
      }
      // A short way back and as far through: a foot or so each way for a golfer this size, not a drive.
      const address = GOLFER_Z + (PUTTER.face / 2) * GOLFER_SCALE;
      assert(address - back > 0.15 && address - back < 0.45, `the putter goes ${(address - back).toFixed(2)} back`);
      assert(Math.abs(through - address - (address - back)) < 0.03, 'the follow-through is not the backswing over again');
      assert(low > GROUND, 'the putter digs in');
    }
    assertEqual(swingAt(STRIKE), 0, 'the putter is not at the ball at the strike');
  });

  test('a putt is drawn back, goes through the ball and is held; nothing in the turn jumps', () => {
    assertEqual(swingAt(0), 0, 'the putter is already moving in the first frame');
    assert(Math.abs(swingAt(STRIKE)) < 1e-9, `the putter is not at the ball when it is struck (${swingAt(STRIKE).toFixed(2)})`);
    assert(swingAt(STRIKE - PUTT.through - 0.02) < -0.99, 'the putter is never drawn back');
    assert(swingAt(STRIKE + PUTT.through + 0.1) > 0.99, 'there is no follow-through');
    assert(STRIKE + PUTT.down < STRIKE + ROLL_SECONDS, 'the putter is still up when the cheer begins');
    let last = { swing: swingAt(0), roll: rollAt(0), hop: hopAt(0), cheer: cheerAt(0), mouth: mouthAt(0), shown: ballShown(0) };
    for (let s = 0; s <= TURN_SECONDS; s += 0.05) {
      const now = { swing: swingAt(s), roll: rollAt(s), hop: hopAt(s), cheer: cheerAt(s), mouth: mouthAt(s - GOLFERS[1].offset), shown: ballShown(s) };
      assert(now.swing >= -1 && now.swing <= 1, 'the swing is out of range');
      assert(now.roll >= last.roll - 1e-9 && now.roll <= 1, 'the ball rolls backward');
      assert(now.mouth >= 0 && now.mouth <= 1 && now.shown >= 0 && now.shown <= 1 && now.cheer >= 0 && now.cheer <= 1, 'something is out of range');
      // Drawn twenty times a second between rolls: no value moves more than a third of its range in a frame.
      assert(Math.abs(now.swing - last.swing) < 0.2, `the putter jumps at ${s.toFixed(2)}s`);
      assert(Math.abs(now.roll - last.roll) < 0.03, `the ball jumps at ${s.toFixed(2)}s`);
      assert(Math.abs(now.hop - last.hop) < 0.04, `the golfer jumps at ${s.toFixed(2)}s`);
      assert(Math.abs(now.cheer - last.cheer) < 0.2, `the cheer jumps at ${s.toFixed(2)}s`);
      assert(Math.abs(now.mouth - last.mouth) < 0.2, `the frog's mouth jumps at ${s.toFixed(2)}s`);
      assert(Math.abs(now.shown - last.shown) < 0.2, `the ball blinks at ${s.toFixed(2)}s`);
      last = now;
    }
    // The turn closes on itself: the end of one is the start of the next.
    assert(Math.abs(swingAt(TURN_SECONDS - 0.001) - swingAt(0)) < 0.02 && cheerAt(TURN_SECONDS - 0.001) === 0 && hopAt(TURN_SECONDS - 0.001) === 0, 'the turn does not close');
    assert(ballShown(TURN_SECONDS - 0.001) > 0.98 && rollAt(RESET + 0.01) === 1, 'the next ball is not on the tee when the turn comes round');
    // The ball is still until it is struck, and the golfer cheers only once it is in.
    assertEqual(rollAt(STRIKE - 0.01), 0, 'the ball moves before it is struck');
    assertEqual(cheerAt(STRIKE + ROLL_SECONDS - 0.2), 0, 'the golfer cheers before the ball is in');
    assert(cheerAt(STRIKE + ROLL_SECONDS + 1) > 0.9 && hopAt(STRIKE + ROLL_SECONDS + 0.6) > 0.05, 'nobody cheers when the ball goes in');
    // Slow enough for a board drawn 20 times a second, and the two holes are never in step.
    assert(TURN_SECONDS >= 10, 'a turn is over too quickly');
    const fastest = ((HOLES.left.cupZ - TEE_Z) * 2) / ROLL_SECONDS;
    assert(fastest < 3.2, `the ball leaves the putter at ${fastest.toFixed(1)} a second`);
    const gap = Math.abs(turnAt(0, 0) - turnAt(0, 1));
    assert(gap > 4 && gap < TURN_SECONDS - 4, 'the two golfers putt together');
    assert(SWING > 0.25 && SWING < 0.5, 'the swing is not a putt');
  });

  test('each ball keeps to its fairway from the tee to its cup, off the tray, and goes through its obstacle on the way', () => {
    for (const who of GOLFERS) {
      const hole = holeOf(who.side);
      assertEqual(ballZ(0, who.side), TEE_Z, 'where the ball starts');
      assert(Math.abs(ballZ(1, who.side) - hole.cupZ) < 1e-9, 'the ball does not end in the cup');
      assert(hole.cupZ < hole.zNear - 0.2 && TEE_Z > FAIRWAY.zFar + 0.2, 'the tee or the cup is off the end of the felt');
      assert(BALL_R < FAIRWAY.halfWidth - 0.1, 'the ball is as wide as the fairway');
      for (const { label, camera } of cameras) {
        for (const u of [0, 0.5, 1]) {
          const r = reach(camera, who.side * (FAIRWAY.x + BALL_R), GROUND + BALL_R * 2, ballZ(u, who.side));
          assert(r.x <= 0.93 && r.y <= 1, `${label}: a ball comes too near the edge of the frame (${r.x.toFixed(3)})`);
        }
      }
    }
    // The fairways are clear of the wall and of the pads.
    assert(FAIRWAY.x - FAIRWAY.halfWidth - FAIRWAY.kerb > outX + 0.2, 'a fairway is cut into the wall');
    assert(HOLES.left.zNear < 6.4 - 0.39 - 2 && HOLES.right.zNear < HOLES.left.zNear, 'a fairway runs down to the pads');
    // The log and the frog lie on their fairways between the tee and the cup.
    assert(LOG.z - LOG.length / 2 > TEE_Z + 1 && LOG.z + LOG.length / 2 < HOLES.left.cupZ - 1, 'the log is not between the tee and the cup');
    assert(FROG.z - FROG.length / 2 > TEE_Z + 1 && FROG.z + FROG.length / 2 < HOLES.right.cupZ - 0.6, 'the frog is not between the tee and the cup');
    assert(LOG.radius > BALL_R * 2 && FROG.height > BALL_R * 2.5, 'the ball does not fit through');
  });

  test('the frog faces the player, opens its mouth for the ball on a timer, and yawns', () => {
    const who = 1;
    let openFor = 0;
    let wasOpenAsBallCameOut = false;
    for (let s = 0; s < TURN_SECONDS; s += 0.05) {
      const t = s - GOLFERS[who].offset;
      const z = ballZ(rollAt(s), 1);
      const m = mouthAt(t);
      if (m > 0.5) openFor += 0.05;
      // While the ball is coming out from under the frog's lip, the mouth is wide open.
      if (s > STRIKE && z > FROG.z + FROG.length * 0.2 && z < FROG.z + FROG.length / 2 + 0.25) {
        assert(m > 0.85, `the frog's mouth is shut as the ball comes out of it (${m.toFixed(2)} at ${s.toFixed(2)}s)`);
        wasOpenAsBallCameOut = true;
      }
    }
    assert(wasOpenAsBallCameOut, 'the ball never comes out of the frog');
    assertEqual(mouthAt(-GOLFERS[who].offset), 0, 'the mouth is open before anybody has putted');
    assert(mouthAt(STRIKE + ROLL_SECONDS + 0.6 - GOLFERS[who].offset) < 0.05, 'the mouth stays open after the ball has gone');
    assert(mouthAt(10.3 - GOLFERS[who].offset) > 0.6, 'the frog never yawns');
    assert(openFor > 1.5 && openFor < TURN_SECONDS * 0.5, `the mouth is open for ${openFor.toFixed(1)}s of ${TURN_SECONDS}`);
    // Built to face +z, the player: its eyes and its lip are toward the front, its back toward the tee.
    const body = fuse(frogBodyParts());
    const head = fuse(frogHeadParts());
    body.computeBoundingBox();
    head.computeBoundingBox();
    const bb = body.boundingBox!;
    const hb = head.boundingBox!;
    assert(hb.max.z + FROG_HINGE.z > 0.3 && hb.min.z + FROG_HINGE.z > -0.12, 'the head is not at the front of the frog');
    assert(bb.max.x - bb.min.x <= FROG.width + 0.22 && bb.max.z - bb.min.z <= FROG.length + 0.06, 'the frog is bigger than it says');
    // Its eyes stand up above its back: that is what the camera sees first.
    assert(Math.max(bb.max.y, hb.max.y + FROG_HINGE.y) <= FROG.height + 0.16 && hb.max.y + FROG_HINGE.y > bb.max.y + 0.08, 'the frog is taller than it says, or its eyes do not stand up');
    // Big enough to be a frog on a phone: 35 points long over its toes.
    const points = (Math.max(bb.max.z, hb.max.z + FROG_HINGE.z) - bb.min.z) / 5.6 * 320;
    assert(points >= 35, `the frog is ${points.toFixed(0)} points long`);
    body.dispose();
    head.dispose();
    assert(FROG_GAPE > 0.6 && FROG_GAPE < 1.2, 'the mouth opens too little to see, or folds right back');
    // It sits clear of the wall, and inside an iPhone 15 by the same margin as the golfers.
    assert(FAIRWAY.x - FROG.width / 2 - 0.11 > outX, 'the frog sits against the wall');
    for (const { label, camera } of cameras) {
      const r = reach(camera, FAIRWAY.x + FROG.width / 2 + 0.11, GROUND + 0.1, FROG.z);
      assert(r.x <= (label === 'iPhone 15' ? 0.95 : 1), `${label}: the frog's foot is at the edge of the frame (${r.x.toFixed(3)})`);
    }
    // Green, but not the Green face, nor anything else a dice shows.
    for (const [name, face] of Object.entries(FACES)) {
      assert(apart(hex('#8fae46'), hex(face)) > 30, `the frog could be taken for the ${name} face`);
    }
  });

  test('the windmill turns slowly, its sails never over the tray, and the fountain keeps to its pond', () => {
    assert(SAIL_SECONDS >= 6, 'the sails spin too fast to be seen at twenty frames a second');
    // The wheel: a circle of radius MILL.sail about the hub, tipped back MILL.tilt from upright.
    const corner = { x: -(inX + TUNING.tray.wallThickness / 2), z: -(inZ + TUNING.tray.wallThickness / 2) };
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      // In the wheel's own plane (x, y), then tipped back about x.
      const px = Math.cos(a) * (MILL.sail + 0.02);
      const py = Math.sin(a) * (MILL.sail + 0.02);
      const x = corner.x + MILL.hubX + px;
      const y = MILL.hubY + py * Math.cos(MILL.tilt);
      const z = corner.z + MILL.hubZ - py * Math.sin(-MILL.tilt);
      assert(x < -inX - 0.03 || z < -inZ - 0.03, `a sail is over the tray at ${a.toFixed(2)} (${x.toFixed(2)}, ${z.toFixed(2)})`);
      for (const { label, camera } of cameras) {
        const r = reach(camera, x, y, z);
        assert(r.x <= 0.95 && r.y <= 0.86, `${label}: a sail leaves the frame or climbs into the title band (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
      }
    }
    // Forty points across, tipped back far enough to be a cross from overhead and not a line.
    assert(((MILL.sail * 2) / 5.6) * 320 >= 35, 'the windmill is too small to see turn');
    assert(MILL.tilt > 0.8, 'the wheel is edge on to the camera');
    for (let t = 0; t < 12; t += 0.25) {
      const f = fountainAt(t);
      assert(f > 0.3 && f <= 1, 'the fountain stops, or overflows');
    }
    assert(0.08 + 0.42 < POND.r - 0.2, 'the fountain plays outside its pond');
  });
});

suite(`${WHAT.name} · the course`, () => {
  const theme = ARENA_THEMES[id];

  test('the kerb goes round all four walls, stays on them, and carries its flags all the way round', () => {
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
      assert(Math.abs(x) < outX + 0.5 && Math.abs(z) < outZ + 0.5, 'a piece of the kerb is out on the paving');
      part.g.dispose();
    }
    // Vertex by vertex: nothing on an inner face stands more than a centimetre proud of the wall the dice
    // bounce off, and nothing on the wall top (a coping stone, a flag blown inward) hangs over the tray.
    const whole = fuse(kerbParts());
    const pos = whole.getAttribute('position');
    let proud = 0;
    for (let i = 0; i < pos.count; i++) {
      // The paint on the tops of the two near corner posts is as big as the posts, which are the game's
      // own and a finger wider than the wall (ThemedArena.tsx, NearCornerPost).
      if (pos.getY(i) > TUNING.tray.wallHeight + 0.24 && pos.getZ(i) > inZ - 0.09 && Math.abs(pos.getX(i)) > inX - 0.09) continue;
      const over = Math.min(inX - Math.abs(pos.getX(i)), inZ - Math.abs(pos.getZ(i)));
      proud = Math.max(proud, over);
    }
    whole.dispose();
    assert(proud <= 0.0105, `a piece of the kerb reaches ${proud.toFixed(3)} in over the tray`);
    assertEqual(seen.left, seen.right, 'the two long walls are not built alike');
    assert(seen.far > 60 && seen.near > 40, 'an end wall has no kerb');
    assert(FLAG_HUES.length >= 4, 'the flags are all one color');
    // No flag is a face color: a pennant is about the size of a dice's sticker.
    for (const hue of FLAG_HUES) {
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(hex(hue), hex(face)) > 18, `a flag painted ${hue} could be taken for the ${name} face`);
      }
    }
    const bulbs = bulbSpots();
    for (const { p: [x, , z] } of bulbs) {
      assert(Math.abs(x) > outX || Math.abs(z) > outZ, 'a bulb hangs over the tray');
    }
    note(`the kerb is ${parts.length} pieces in one draw call with the holes beside it, and ${bulbs.length} bulbs in one more`);
  });

  test('the log on the left-hand hole is one whole hollow log: bark all round, both ends, and the ball goes through', () => {
    // David, 15 Dec 2026: "Make the log on the left whole." It was half a shell on its edge, open toward the board.
    const parts = logParts();
    const y0 = GROUND + 0.012 + LOG.axis;
    const pts: THREE.Vector3[] = [];
    const whole = fuse(parts);
    const at = whole.getAttribute('position');
    for (let i = 0; i < at.count; i++) pts.push(new THREE.Vector3(at.getX(i) + FAIRWAY.x, at.getY(i) - y0, at.getZ(i) - LOG.z));
    whole.dispose();
    // Twelve slices round the middle line, at each end and in the middle: bark in every one of them.
    for (const [label, z0, z1] of [['far end', -LOG.length / 2 - 0.01, -LOG.length / 2 + 0.11], ['middle', -0.11, 0.11], ['near end', LOG.length / 2 - 0.11, LOG.length / 2 + 0.01]] as const) {
      const seen = new Set<number>();
      for (const p of pts) {
        if (p.z < z0 || p.z > z1) continue;
        if (Math.hypot(p.x, p.y) < LOG.radius - 0.003) continue;
        seen.add(Math.floor(((Math.atan2(p.y, p.x) + Math.PI) / (Math.PI * 2)) * 12) % 12);
      }
      assertEqual(seen.size, 12, `how much of the way round the bark goes at the ${label}`);
    }
    // Hollow right through, with a wall of wood round the hollow: nothing inside it on the middle line.
    assert(pts.every((p) => Math.abs(p.z) > LOG.length / 2 + 0.0001 || Math.hypot(p.x, p.y) > LOG.radius - LOG.wall - 0.03), 'the log is blocked');
    assert(pts.every((p) => Math.abs(p.z) <= LOG.length / 2 + 0.02), 'the log is longer than the sums say');
    // The ball rolls along the felt and fits: the hollow is wide enough at the ball's own height, and its roof is over the ball.
    const inner = LOG.radius - LOG.wall;
    const up = BALL_R - LOG.axis;
    assert(Math.sqrt(inner * inner - up * up) > BALL_R + 0.05, 'the ball does not fit between the walls of the hollow');
    assert(LOG.axis + inner > BALL_R * 2 + 0.03, 'the ball does not fit under the roof of the hollow');
    assert(LOG.axis < inner - 0.03, 'the log is not bedded in the felt: the ball would have to climb into it');
    // And it is a log's size: it fills its fairway without leaving it.
    assert(LOG.radius * 1.06 <= FAIRWAY.halfWidth + 0.001 && LOG.radius > FAIRWAY.halfWidth * 0.8, 'the log does not fit its fairway');
    // The ball goes in at one end and out of the other on its way to the cup.
    const zs = [0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => ballZ(u, -1));
    assert(zs[0] < LOG.z - LOG.length / 2 && zs[5] > LOG.z + LOG.length / 2, 'the ball does not go through the log');
    assert(/parts\.push\(\.\.\.logParts\(\)\)/.test(code('src/arena/minigolfBoard.tsx')), 'the log is not on the course');
  });

  test('the holes beside the board lie flat on the paving, clear of the wall and the pads', () => {
    const parts = courseParts();
    for (const part of parts) {
      const [x, y, z] = part.p ?? [0, 0, 0];
      assert(Math.abs(x) > outX + 0.1 || Math.abs(z) > outZ + 0.1, `a piece of a hole at (${x.toFixed(2)}, ${z.toFixed(2)}) is in the wall`);
      assert(z < 6.4 - 0.39 - 1, 'a hole runs under the pads');
      assert(y > GROUND - 0.001, 'a piece of a hole is under the paving');
      part.g.dispose();
    }
    assert(parts.length > 150, 'the holes are bare felt');
  });

  test('the floor is a putting green: deep even felt, a diamond inlay, a cream kerb, a tee mat and a dotted line', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => {
      // The mean of a small patch, so one grain does not decide it.
      const c = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / 9;
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // Felt, in places a long way apart: the first tone, and the second tone inside the diamonds.
    const first = [at(52, 72), at(60, 80), at(62, 124), at(30, 50), at(18, 60), at(94, 60)];
    const second = [at(41, 62), at(71, 62), at(41, 88)];
    for (const c of [...first, ...second]) {
      assert(c[1] > c[0] + 50 && c[1] > c[2] + 20, `the felt is not green: ${c.map(Math.round)}`);
      assert(sum(c) < 260, `the felt is pale: ${c.map(Math.round)}`);
      const d = apart(c, IVORY);
      assert(d >= 45, `the felt is only ${d.toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 45, `the felt is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
      // A long way darker and duller than the Green face.
      assert(lab(c)[0] < lab(hex(FACES.Green))[0] - 25, 'the felt is as light as the Green face');
      assert(Math.hypot(lab(c)[1], lab(c)[2]) < Math.hypot(lab(hex(FACES.Green))[1], lab(hex(FACES.Green))[2]) - 25, 'the felt is as vivid as the Green face');
    }
    for (const c of first) assert(Math.abs(sum(c) - sum(first[0])) < 14, `the felt is blotchy: ${c.map(Math.round)} against ${first[0].map(Math.round)}`);
    for (const c of second) assert(Math.abs(sum(c) - sum(second[0])) < 8, 'the diamonds are blotchy');
    // The inlay: a second green, clearly but quietly darker than the first.
    const step = sum(first[0]) - sum(second[0]);
    assert(step > 25 && step < 70, `the diamonds are ${step.toFixed(0)} darker than the felt: invisible, or loud`);
    note(`the felt is ${apart(first[0], IVORY).toFixed(0)} from an ivory dice and ${apart(first[0], hex(FACES.Green)).toFixed(0)} from the Green face in Lab`);
    // The kerb along the foot of the wall: cream brick, far lighter than the felt and without color.
    const kerb = at(12, 64);
    assert(sum(kerb) > 560 && Math.max(...kerb) - Math.min(...kerb) < 40, `the kerb is not cream: ${kerb.map(Math.round)}`);
    // The tee mat at the near end: dark rubber, darker than the felt and nearly without color.
    const mat = at(56, 31);
    assert(sum(mat) < sum(first[0]) && Math.max(...mat) - Math.min(...mat) < 30, `no tee mat: ${mat.map(Math.round)}`);
    // The putting line and every other mark on the felt is worn to a pale green, never white.
    let brightest = 0;
    for (let y = 16; y < 128; y++) {
      for (let x = 16; x < 96; x++) {
        const i = (y * 128 + x) * 3;
        brightest = Math.max(brightest, px[i] + px[i + 1] + px[i + 2]);
      }
    }
    assert(brightest < 520, `a mark on the felt is nearly white (${brightest})`);
    assert(sum(at(56, 41)) > sum(first[0]) + 20, 'no dotted line from the tee');
  });

  test('the ground outside is crazy paving: warm stone, even, nothing like the felt', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    let r = 0;
    let g = 0;
    let b = 0;
    let lo = 765;
    let hi = 0;
    for (let i = 0; i < px.length; i += 3) {
      r += px[i];
      g += px[i + 1];
      b += px[i + 2];
      lo = Math.min(lo, px[i] + px[i + 1] + px[i + 2]);
      hi = Math.max(hi, px[i] + px[i + 1] + px[i + 2]);
    }
    const n = px.length / 3;
    const mean = [r / n, g / n, b / n];
    assert(mean[0] > mean[1] + 15 && mean[1] > mean[2] + 25, `the ground is not warm stone: ${mean.map(Math.round)}`);
    assert(hi - lo < 170, `the paving has light patches or black joints in it (${lo} to ${hi})`);
    assert(hi < 560, 'the paving is pale');
    // It tiles: the left edge of the picture meets the right, and the top the bottom.
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 70, `the paving has a seam where it repeats (${seam})`);
  });

  test('the golf ball is dimpled all over and sits in a tee, and the cup is a round hole with a flag beside it', () => {
    const ballHazard = buildMound(theme.look.mound);
    const dimples = ballHazard.group.children.find((o) => o instanceof THREE.InstancedMesh) as THREE.InstancedMesh | undefined;
    assert(dimples !== undefined && dimples.count >= 60, `the ball has ${dimples?.count ?? 0} dimples`);
    assertEqual(ballHazard.group.children.length, 2, 'the ball is more than a ball and its dimples');
    // White, like a golf ball; the tee round its foot is the only color on it.
    const white = hex(theme.look.mound.color);
    assert(Math.min(...white) > 225, `the ball is not white: ${theme.look.mound.color}`);
    ballHazard.dispose();
    const hole = buildPit(theme.look.pit);
    assertEqual(hole.live.length, 1, 'the cup has no shaft drawn in it');
    assert(PIT_MODES.golfCup !== undefined, 'no golf cup mode in the pit shader');
    assert(/golfCup: \{ mode: 'golfCup'/.test(code('src/arena/hazardShapes.ts')), 'the cup is not drawn as a cup');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(new RegExp(`#elif MODE == ${PIT_MODES.golfCup}\\b`, 'g')) ?? []).length, 2, 'the cup needs its sides AND its bottom');
    // Nobody else has the number.
    assertEqual(Object.values(PIT_MODES).filter((n) => n === PIT_MODES.golfCup).length, 1, 'two pits share a shader mode');
    // A hole in the ground, not a pool: felt round a dark bottom, and nowhere near the retreat pool's blue.
    const felt = hex(theme.look.pit.surface);
    const dark = hex(theme.look.pit.depths);
    assert(felt[1] > felt[2] + 20 && felt[1] > felt[0] + 40, `the dish is not felt: ${theme.look.pit.surface}`);
    assert(dark[0] + dark[1] + dark[2] < 110, `the bottom of the cup is not dark: ${theme.look.pit.depths}`);
    // The flag: a pole standing outside the hole's far edge, tall enough to be seen over a dice.
    let top = 0;
    hole.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.hazard?.surface) return;
      const box = new THREE.Box3().setFromObject(o);
      top = Math.max(top, box.max.y);
    });
    assert(top > 0.9 && top < 1.2, `the flag is ${top.toFixed(2)} tall`);
    assert(hole.group.children.length >= 10, 'the cup is a bare frame');
    hole.dispose();
  });

  test('the kiosk has a sign that swings, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  clubKiosk: {'));
    assert(/k\.in\('sign'/.test(design.slice(0, 9000)), 'the kiosk has no sign of its own to move');
    const png = readFileSync('assets/arenas/minigolf.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/minigolf: require\('\.\.\/\.\.\/assets\/arenas\/minigolf\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere on the course', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of ['src/arena/minigolfBoard.tsx', 'src/arena/minigolfLife.tsx']) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
  });
});
