import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  APPROACH_BALL_R, ballCupParts, ballParts, ballRackParts, BALLS, HOUSE_BALLS, jukeboxParts, LANE_BOARDS, laneBedParts, MURAL_PIN, neonParts, PIN_BAND,
  PIN_PROFILE, PIN_WHITE, pinGeometry, pinsetterParts, prizeShelfParts, RACK_BALLS, SCREEN_LEAN, SCREENS, SEAT_ROW, seatParts, SEATS, SETTER_PIN,
  shineParts, shoeParts, shoeTrayParts, SIGN_AT, SIGN_LEAN, SIGN_R, signBoardParts, snackTableParts, SPARE_Z, WALL_BOARDS, WALL_LANE, WALL_PIN, wallParts,
} from '../src/arena/bowlingalleyBoard';
import { armParts, CHEER_UP, kidParts, KIDS, LAMP_HUES, lampAt } from '../src/arena/bowlingalleyLife';
import { PIT_MODES } from '../src/arena/pitShader';
import {
  ARM, BALL_R, ballAt, BULBS, CHASE_SECONDS, chaseAt, CHEER_SMALL, cheerAt, GAIT, GROUND, handOf, HEAD_PIN_Z, HOLD, HOOK_FROM, HOP_HIGH, HOP_SMALL, hopAt,
  isStrike, KID, KID_AT, KID_PICK, KID_SCALE, kidAt, LANE, LANE_POINTS, LEAN_RELEASE, MIRROR_TURN, nearestStanding, neonAt, PICK_POSE, PIN, PIN_CLEAR, PIN_EDGE, PIN_GO, PIN_PITCH,
  PIN_SPOTS, pinAt, pinFalls, pinRocks, pinSpin, PLAYS, playOf, type Pose, REACH, RELEASE, RETURN, ROLL_SPEED, stillAt, struckAt, SWEEP, sweepY, sweepZ,
  TURN_SECONDS, turnAt, turnNumber, UNDER_HOOD_Z, WHEN, WHEN_GONE,
} from '../src/arena/bowlingalleyPlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Bowling Alley's own tests (a coin-shop battlefield, 14 Dec 2026),
  from the season builders' template: what is specific to this one
  board. The rules every board shares are in arenaShape, hazards, arena,
  water, itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'bowlingalley',
  name: 'Bowling Alley',
  structure: 'laneWood',
  jail: 'shoeCounter',
  mound: 'giantBowlingBall',
  pit: 'ballReturn',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'ball return', mound: 'giant bowling ball', sink: 'Rumble! A dice rolled down the ball return!' },
  blurb: 'Rolling balls, tumbling pins and pizza.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/bowlingalleyLife.tsx',
  lifeComponent: 'BowlingalleyLife',
  /** Where the life is, as world points to project through the game's camera (bowlingalleyPlace.ts). */
  lane: LANE_POINTS.map(([x, z, h]) => [x, z, h] as [number, number, number]),
} as const;

const OWN_FILES = [WHAT.lifeFile, 'src/arena/bowlingalleyBoard.tsx', 'src/arena/bowlingalleyPlace.ts'];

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

  test('nothing stands on the two outer lanes; what is in a strip is behind the kid or out beyond the hood', () => {
    /*
      Each strip is a lane from the pinsetter's hood to the end of the
      approach, and the game played on it needs all of it. A prop in a
      strip stands behind the bowler, on the lane's own line and small,
      or out beside the shoe counter beyond the hood. The rest is in
      the band beyond the shoe counter.
    */
    const props = theme.props;
    for (const p of props) {
      const reach = 0.55 * (p.scale ?? 1);
      const behindKid = p.z >= LANE.approach + 0.5 && p.z <= 4.4 && Math.abs(Math.abs(p.x) - LANE.x) <= 0.05 && (p.scale ?? 1) <= 0.95;
      const byCounter = p.z <= LANE.hoodEnd - reach - 0.15 && p.z >= -6.4 && Math.abs(p.x) >= 3.6 && Math.abs(p.x) <= 3.9;
      const farBand = p.z <= -8.7 && Math.abs(p.x) <= 2;
      const farCorner = Math.abs(p.x) >= 3.6 && p.z <= -9;
      assert(behindKid || byCounter || farBand || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is in nobody's place`);
      const onLane = Math.abs(Math.abs(p.x) - LANE.x) < LANE.half + 0.4 && p.z > LANE.hoodEnd - 0.2 && p.z < LANE.approach + 0.2;
      assert(!onLane, `a ${p.kind} at (${p.x}, ${p.z}) stands on a lane`);
    }
    // Everything the brief asked for is somewhere in the alley.
    for (const kind of ['ballRack', 'laneSeats', 'snackTable', 'prizeShelf', 'jukebox']) {
      assert(props.some((p) => p.kind === kind), `no ${kind} anywhere`);
    }
    // Both strips have seats and a snack table behind the bowler, and they do not stand in one another.
    for (const side of [-1, 1]) {
      const near = props.filter((p) => p.x * side > 0 && p.z > 0).sort((a, b) => a.z - b.z);
      assertEqual(near.map((p) => p.kind).sort().join(), 'laneSeats,snackTable', `what is behind the ${side < 0 ? 'left' : 'right'} bowler`);
      assert(near[1].z - near[0].z >= 0.8, 'the seats stand in the snack table');
      // Clear of the retreat's post, which stands at z 5.35.
      assert(near[1].z <= 4.4, 'something behind the bowler is in the post');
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
  const B: [number, number, number, number] = [0, 0, 0, 0];
  const P: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  const STEP = 0.02;
  const steps = Math.round(TURN_SECONDS / STEP);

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
    assert(ticks.length >= 4, `only ${ticks.length} ticks found in the life`);
    for (const tick of ticks) {
      assert(!/\bnew\b/.test(tick), 'a tick makes something new every frame');
      assert(!/=\s*\[|=\s*\{/.test(tick), 'a tick builds an array or an object every frame');
      assert(!/handAt\(/.test(tick), 'a tick asks for the hand as a new pair every frame');
    }
    // The two things a tick asks the place for write into what they are handed.
    const place = code('src/arena/bowlingalleyPlace.ts');
    for (const name of ['ballAt', 'pinAt']) {
      const body = place.slice(place.indexOf(`export function ${name}(`)).split('\n}\n')[0];
      assert(!/\bnew\b/.test(body) && !/=\s*\[/.test(body) && !/return \[/.test(body), `${name} makes something new every time it is asked`);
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

  test('its lanes are off the tray and inside both phone frames, with room to spare on an iPhone 15', () => {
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
      note(`${WHAT.name}, ${label}: the lanes reach ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the life leaves the frame`);
      // The review's rule for this round: nothing nearer the edge of an iPhone 15 than about 93 parts in a hundred.
      if (label === 'iPhone 15') assert(worst <= 0.95, `the lanes reach ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    }
    // The lane fits in what a strip shows: its inner gutter is clear of what the wall's own top hides.
    assert(LANE.x - LANE.half >= outX + 0.25, 'the lane runs under the wall');
  });

  test('the ball is one ball all the way round, and never crosses the air by itself: in the hand, on the lane, out of sight, or on the rack', () => {
    const onLane = LANE.top + BALL_R;
    const onRack = RETURN.top + BALL_R;
    const pose: Pose = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const H: [number, number, number] = [0, 0, 0];
    for (let play = 0; play < PLAYS.length; play++) {
      // At every moment it is in one of four places, and in the hand it is where the hand is.
      for (let i = 0; i < steps; i++) {
        const s = i * STEP;
        ballAt(s, play, B);
        if (s < WHEN.release || s >= WHEN.pick) {
          handOf(kidAt(s, play, pose), H);
          assert(Math.abs(B[0] - H[0]) < 1e-9 && Math.abs(B[1] - (H[1] - HOLD)) < 1e-9 && Math.abs(B[2] - H[2]) < 1e-9, `at ${s.toFixed(2)}s the ball is not in the hand`);
          // The hand is at the end of the kid's own arm: never further from the kid than an arm and a lean can put it.
          assert(Math.hypot(B[0] - pose[0], B[2] - pose[1]) <= (KID.shoulderX + KID.arm + KID.shoulderY * Math.sin(LEAN_RELEASE)) * KID_SCALE, `at ${s.toFixed(2)}s the ball is away from the kid`);
          assert(B[1] >= onLane - 1e-6, `at ${s.toFixed(2)}s the ball in the hand is in the floor`);
        } else if (s < WHEN_GONE) {
          assert(Math.abs(B[1] - onLane) < 1e-9 && Math.abs(B[0]) + BALL_R <= LANE.half, `at ${s.toFixed(2)}s the ball is not on the boards`);
        } else if (s < WHEN.rise) {
          assert(B[1] < -BALL_R, `at ${s.toFixed(2)}s the ball is out in the open with nowhere to be`);
        } else {
          assert(Math.abs(B[0] - RETURN.dx) < 1e-9 && B[1] <= onRack + 1e-9 && B[2] >= RETURN.mouth - 0.13 && B[2] <= RETURN.end + 1e-9, `at ${s.toFixed(2)}s the ball is not in the return or on its rack`);
        }
      }
      // Laid on the boards from the hand, just beyond the foul line: where the hand is at that moment, and nowhere else.
      ballAt(WHEN.release - 1e-7, play, B);
      assert(Math.abs(B[0] - RELEASE.x) < 1e-5 && Math.abs(B[1] - onLane) < 1e-5 && Math.abs(B[2] - RELEASE.z) < 1e-5, 'the hand is not where the ball starts to roll');
      ballAt(WHEN.release, play, B);
      assert(Math.abs(B[0] - RELEASE.x) < 1e-9 && Math.abs(B[1] - onLane) < 1e-9 && Math.abs(B[2] - RELEASE.z) < 1e-9, 'the ball does not start to roll from the hand');
      // One speed along the lane until it is out of sight; a skid straight, then a small hook in to its line, and straight through the pins.
      let fastest = 0;
      let slowest = Infinity;
      for (let s = WHEN.release; s + STEP < WHEN_GONE; s += STEP) {
        const x0 = ballAt(s, play, B)[0];
        const z0 = B[2];
        const x1 = ballAt(s + STEP, play, B)[0];
        fastest = Math.max(fastest, (z0 - B[2]) / STEP);
        slowest = Math.min(slowest, (z0 - B[2]) / STEP);
        assert(Math.abs(x1 - x0) / STEP < 0.45, `the ball swerves at ${s.toFixed(2)}s`);
        const p = (s - WHEN.release) / (WHEN.hit - WHEN.release);
        if (p <= HOOK_FROM) assert(Math.abs(x0 - RELEASE.x) < 1e-9, 'the ball hooks as soon as it is let go');
        if (s >= WHEN.hit) assert(Math.abs(x0 - PLAYS[play].x) < 1e-9, 'the ball leaves its line among the pins');
      }
      assert(Math.abs(fastest - ROLL_SPEED) < 1e-6 && Math.abs(slowest - ROLL_SPEED) < 1e-6, `the ball rolls at ${slowest.toFixed(3)} to ${fastest.toFixed(3)}, not one speed`);
      // It touches the head pin's row when the pins are struck.
      ballAt(WHEN.hit, play, B);
      assert(Math.abs(B[2] - (HEAD_PIN_Z + REACH)) < 1e-6, 'the ball is not at the head pin when it is struck');
      // Up out of the return's hood, along the rack to its end, and it waits there until the hand is on it.
      ballAt(WHEN.rise, play, B);
      assert(B[1] <= -BALL_R + 1e-6 && Math.abs(B[0] - RETURN.dx) < 1e-6, 'the ball does not come up under the return');
      ballAt(WHEN.onRack, play, B);
      assert(Math.abs(B[1] - onRack) < 1e-6, 'the ball is not on the rack');
      for (const s of [WHEN.rest, WHEN.reach, WHEN.pick - 0.01]) {
        ballAt(s, play, B);
        assert(Math.abs(B[2] - RETURN.end) < 1e-9 && Math.abs(B[0] - RETURN.dx) < 1e-9 && Math.abs(B[1] - onRack) < 1e-9, `at ${s}s the ball does not wait at the end of the rack`);
      }
      // The moment it leaves the rack the hand is on it: no gap to fly across.
      ballAt(WHEN.pick, play, B);
      const gap = Math.hypot(B[0] - RETURN.dx, B[1] - onRack, B[2] - RETURN.end);
      assert(gap < 0.004, `the ball is ${gap.toFixed(4)} from the hand when it is picked up`);
      // Wherever it can be seen it never jumps: the end of the turn joins the start, and the only leaps are out of sight.
      let prev = ballAt(0, play, B).slice();
      for (let i = 1; i <= steps; i++) {
        const s = (i * STEP) % TURN_SECONDS;
        const now = ballAt(s, play, B).slice();
        const moved = Math.hypot(now[0] - prev[0], now[1] - prev[1], now[2] - prev[2]);
        const seen = now[1] > -BALL_R * 0.5 && prev[1] > -BALL_R * 0.5;
        // A roll is quick and a swing nearly so; everything else is a carry, a lift or the rack.
        const quick = s < WHEN_GONE + STEP;
        if (seen) assert(moved < (quick ? ROLL_SPEED * STEP * 1.05 : 0.03), `the ball jumps ${moved.toFixed(3)} at ${s.toFixed(2)}s`);
        // It turns over as far as it rolls, and not at all while it is carried.
        if (seen) assert(Math.abs(now[3] - prev[3]) <= (moved / BALL_R) * 1.05 + 1e-9, `the ball spins on the spot at ${s.toFixed(2)}s`);
        prev = now;
      }
    }
    // Faster, as asked: a little over a second from the hand to the pins, where it took more than four.
    const roll = WHEN.hit - WHEN.release;
    assert(roll >= 1 && roll <= 1.4, `the ball takes ${roll.toFixed(2)}s to reach the pins`);
    assert(ROLL_SPEED > 3.2 && ROLL_SPEED < 4.7, `the ball rolls at ${ROLL_SPEED.toFixed(2)} units a second`);
    // Let go just beyond the foul line, clear of the ball return's hood (bowlingalleyBoard.tsx: 0.25 wide about RETURN.dx).
    assert(RELEASE.z < LANE.foul && RELEASE.z > LANE.foul - 0.25, `the ball is let go at ${RELEASE.z.toFixed(2)}`);
    assert(RELEASE.x + BALL_R <= RETURN.dx - 0.125 + 1e-9, 'the ball comes down through the ball return');
    assert(HOOK_FROM >= 0.3 && HOOK_FROM <= 0.7, 'the hook is not late in the roll');
    // Out of sight: well under the hood, further in than the camera can see past its lip.
    assert(UNDER_HOOD_Z < LANE.hood - 0.3 && UNDER_HOOD_Z > LANE.hoodEnd + BALL_R, 'the ball does not go right under the hood');
    assert(WHEN.rise > WHEN_GONE + 2, 'the ball is back up the return as soon as it is gone');
    // The spare ball at the end of the rack is clear of it.
    assert(SPARE_Z - RETURN.end >= BALL_R * 2, 'the ball comes to rest in the spare ball');
    assert(/roller\.current\.position\.set\(side \* \(LANE\.x \+ B\[0\]\), GROUND \+ B\[1\], B\[2\]\)/.test(life) && /spin\.current\.rotation\.x = B\[3\]/.test(life), 'the ball is not drawn where the sums put it');
  });

  test('a turn is a strike or a few pins left, by a hash of its number, and what is left is what was furthest from the ball', () => {
    let strikes = 0;
    for (let play = 0; play < PLAYS.length; play++) {
      const { x, carry } = PLAYS[play];
      // Every ball is on the boards and meets the head pin; none goes through a pin it leaves standing.
      assert(Math.abs(x) + BALL_R <= LANE.half && Math.abs(x) < REACH * 0.75, `play ${play} misses the head pin`);
      assert(carry >= REACH, `play ${play} rolls through a pin and leaves it standing`);
      const down = PIN_SPOTS.map((_p, i) => i).filter((i) => pinFalls(play, i));
      const up = PIN_SPOTS.map((_p, i) => i).filter((i) => !pinFalls(play, i));
      assertEqual(isStrike(play), up.length === 0, `whether play ${play} is a strike`);
      if (isStrike(play)) strikes++;
      // A few: one or two, never the head pin, and each of them further from the ball's line than any pin that went over.
      assert(up.length <= 2 && !up.includes(0), `play ${play} leaves ${up.join()} standing`);
      const reach = Math.max(...down.map((i) => Math.abs(PIN_SPOTS[i][0] - x)));
      for (const i of up) {
        assert(Math.abs(PIN_SPOTS[i][0] - x) > reach, `play ${play} leaves pin ${i} standing with a pin further out down`);
        assert(struckAt(i, play) === Infinity, `pin ${i} is struck in play ${play} and left standing`);
      }
      for (const i of down) assert(Number.isFinite(struckAt(i, play)), `pin ${i} goes over in play ${play} without being struck`);
    }
    assert(strikes >= 3 && strikes <= PLAYS.length - 3, `${strikes} of the ${PLAYS.length} plays are strikes`);
    assert(new Set(PLAYS.map((p) => p.x)).size === PLAYS.length, 'two plays are the same ball');
    for (const side of [-1, 1]) {
      const seen = new Set<number>();
      let struck = 0;
      const N = 400;
      for (let n = -8; n < N; n++) {
        const play = playOf(n, side);
        assert(Number.isInteger(play) && play >= 0 && play < PLAYS.length, `turn ${n} is play ${play}`);
        assertEqual(playOf(n, side), play, 'the same turn twice');
        assert(play !== playOf(n - 1, side), `turns ${n - 1} and ${n} of the ${side < 0 ? 'left' : 'right'} lane are the same play`);
        seen.add(play);
        if (n >= 0 && isStrike(play)) struck++;
      }
      assertEqual(seen.size, PLAYS.length, 'how many of the plays come up');
      assert(struck / N > 0.35 && struck / N < 0.65, `${((struck / N) * 100).toFixed(0)}% of turns are strikes`);
      // Not one order for ever: the rounds differ.
      const rounds = new Set(Array.from({ length: 12 }, (_v, r) => Array.from({ length: PLAYS.length }, (_w, j) => playOf(r * PLAYS.length + j, side)).join('')));
      assert(rounds.size >= 4, `only ${rounds.size} different rounds in twelve`);
    }
    assert(Array.from({ length: 16 }, (_v, n) => playOf(n, -1)).join() !== Array.from({ length: 16 }, (_v, n) => playOf(n, 1)).join(), 'the two lanes bowl the same game');
    // The turn's number goes up by one each turn, each lane on its own count.
    assertEqual(turnNumber(0, -1), 0, 'the first turn');
    assertEqual(turnNumber(TURN_SECONDS - 0.01, -1), 0, 'the end of the first turn');
    assertEqual(turnNumber(TURN_SECONDS, -1), 1, 'the second turn');
    assertEqual(turnNumber(TURN_SECONDS / 2, 1), 1, 'the right-hand lane, half a turn on');
    assertEqual(turnNumber(-0.01, -1), -1, 'before the clock starts');
    assert(/playOf\(turnNumber\(t, side\), side\)/.test(life), 'the life does not ask which play the turn is');
    assert(!/Math\.random/.test(life) && !/Math\.random/.test(code('src/arena/bowlingalleyPlace.ts')), 'something is left to chance');
  });

  test('the hit spreads back through the triangle, each pin thrown its own way; they lie on the deck until the sweep, and ten more are set', () => {
    assertEqual(PIN_SPOTS.length, 10, 'how many pins a lane has');
    assertEqual(PIN_SPOTS.map((p) => p[2]).join(''), '0112223333', 'the pins are not racked one, two, three, four');
    assert(PIN_SPOTS[0][0] === 0 && PIN_SPOTS.every((p) => p[1] <= PIN_SPOTS[0][1]), 'the head pin is not the one nearest the bowler');
    for (const [x, z] of PIN_SPOTS) {
      assert(Math.abs(x) + PIN.r <= LANE.half, 'a pin stands in the gutter');
      assert(z - PIN.r > LANE.deck, 'a pin stands off the end of the deck');
    }
    assert(PIN_PITCH.across > PIN.r * 2 && PIN_PITCH.along > PIN.r * 2, 'the pins stand in one another');
    assert(Math.abs(PIN_EDGE - (LANE.half + LANE.gutter)) < 1e-9, 'the pins are kept to something other than the boards and the gutters');
    let rockers = 0;
    let spinners = 0;
    for (let play = 0; play < PLAYS.length; play++) {
      const line = PLAYS[play].x;
      const down = PIN_SPOTS.map((_p, i) => i).filter((i) => pinFalls(play, i));
      // The head pin first, as the ball touches it; then each row after the one in front; all of it in a quarter of a second.
      assert(struckAt(0, play) >= WHEN.hit && struckAt(0, play) < WHEN.hit + 0.02, `the head pin is struck at ${struckAt(0, play).toFixed(3)} in play ${play}`);
      const rows = [0, 1, 2, 3].map((r) => down.filter((i) => PIN_SPOTS[i][2] === r).map((i) => struckAt(i, play)));
      for (let r = 1; r < 4; r++) {
        assert(Math.min(...rows[r]) > Math.min(...rows[r - 1]) + 0.01, `row ${r} is struck with the row in front of it in play ${play}`);
        assert(Math.min(...rows[r]) < Math.min(...rows[r - 1]) + 0.08, `row ${r} waits for the row in front of it in play ${play}`);
      }
      for (const i of down) {
        if (i > 0) assert(struckAt(i, play) > struckAt(0, play), `pin ${i} goes over before the head pin`);
        assert(struckAt(i, play) < WHEN.hit + 0.3, `pin ${i} is struck at ${struckAt(i, play).toFixed(2)}`);
      }
      // Each its own way: back from the bowler, out from the ball's line, no two alike, and both ways across the lane.
      const ways = down.map((i) => pinAt(struckAt(i, play) + 0.001, i, play, P)[3]);
      down.forEach((i, k) => {
        assert(Math.sin(ways[k]) < -0.2, `pin ${i} is thrown toward the bowler in play ${play}`);
        const dx = PIN_SPOTS[i][0] - line;
        // Out from the ball's line, in a strike. Beside a pin that is left standing it goes straighter back, or glances
        // in off it: thrown into it, it would have taken it down, so it never comes within a pin's width of one.
        if (isStrike(play)) {
          if (Math.abs(dx) > 0.04) assert(Math.sign(Math.cos(ways[k])) === Math.sign(dx), `pin ${i} is thrown across the ball's path in play ${play}`);
        } else {
          assert(nearestStanding(play, i) >= PIN_CLEAR, `pin ${i} goes through a pin left standing in play ${play}: ${nearestStanding(play, i).toFixed(3)} from it`);
        }
      });
      assert(down.filter((i, k) => Math.abs(PIN_SPOTS[i][0] - line) > 0.04 && Math.sign(Math.cos(ways[k])) === Math.sign(PIN_SPOTS[i][0] - line)).length >= down.length - 4, `the pins of play ${play} do not go out from the ball`);
      const sorted = [...ways].sort((a, b) => a - b);
      for (let k = 1; k < sorted.length; k++) assert(sorted[k] - sorted[k - 1] > 0.004, `two pins go the same way in play ${play}`);
      // (Less of a fan where pins are left standing: the pins beside them are kept off them, and a ball dead up the middle drives the rest straight back.)
      assert(sorted[sorted.length - 1] - sorted[0] > (isStrike(play) ? 1.6 : 0.7), `the pins of play ${play} all go much the same way: ${(sorted[sorted.length - 1] - sorted[0]).toFixed(2)} radians between them`);
      assert(ways.some((w) => Math.cos(w) > 0.3) && ways.some((w) => Math.cos(w) < -0.3), `the pins of play ${play} all go to one side`);
      let rocking = 0;
      for (let i = 0; i < 10; i++) {
        const spot = PIN_SPOTS[i];
        const falls = pinFalls(play, i);
        if (falls && pinRocks(i, play)) rocking++;
        if (falls && Math.abs(pinSpin(i, play)) > 1) spinners++;
        if (falls) assert(Math.abs(pinSpin(i, play)) < 2.6, `pin ${i} whirls`);
        // Standing on its spot until it is struck.
        pinAt(falls ? struckAt(i, play) - 0.001 : WHEN.sweepBack - 0.001, i, play, P);
        assert(P[2] === 0 && P[4] === 1 && P[0] === spot[0] && P[1] === spot[1], `pin ${i} is not standing on its spot before it is struck`);
        let prev = pinAt(0, i, play, P).slice();
        let most = 0;
        let lying = false;
        for (let n = 1; n < steps; n++) {
          const s = n * STEP;
          const now = pinAt(s, i, play, P).slice();
          const [x, z, tip, head, big] = now;
          const hidden = z < LANE.hood - 0.25 || big < 0.02 || prev[4] < 0.02;
          if (s < WHEN.setFrom) {
            // Whole between the gutters and its base on the deck, standing, falling or lying, until it is under the hood.
            const tipX = x + Math.cos(head) * PIN.tall * Math.sin((Math.abs(tip) * Math.PI) / 2);
            assert(Math.abs(x) + PIN.r <= PIN_EDGE + 1e-9 && Math.abs(tipX) <= PIN_EDGE + 1e-9, `pin ${i} is out of the lane at ${s.toFixed(2)}s in play ${play}`);
            if (s < WHEN.sweepBack) assert(z >= LANE.deck + PIN.r - 1e-9, `pin ${i} is off the end of the deck at ${s.toFixed(2)}s`);
            assert(z <= spot[1] + 1e-9, `pin ${i} comes up the lane at ${s.toFixed(2)}s`);
            // Once it is going over it goes over, and once it is down it stays down: no pin stands back up before the sweep has it.
            if (tip > 0.5) lying = true;
            if (lying) assert(tip >= most - 1e-9, `pin ${i} gets back up at ${s.toFixed(2)}s in play ${play}`);
            most = Math.max(most, tip);
            assert(tip >= -PIN_GO.rock - 1e-9 && tip <= 1, `pin ${i} is tipped ${tip.toFixed(2)}`);
            // A pin that rocks rocks on its spot.
            if (falls && pinRocks(i, play) && s > struckAt(i, play) && s < struckAt(i, play) + PIN_GO.wobble) assert(x === spot[0] && z === spot[1] && Math.abs(tip) <= PIN_GO.rock, `pin ${i} slides as it rocks`);
          }
          // Nothing about it leaps while it can be seen.
          if (!hidden) {
            assert(Math.abs(tip - prev[2]) < 0.12, `pin ${i} snaps over at ${s.toFixed(2)}s`);
            assert(Math.abs(big - prev[4]) < 0.12, `pin ${i} pops at ${s.toFixed(2)}s`);
            assert(Math.hypot(x - prev[0], z - prev[1]) < 0.04, `pin ${i} jumps at ${s.toFixed(2)}s`);
            if (tip > 0.05 && prev[2] > 0.05) assert(Math.abs(head - prev[3]) < 0.2, `pin ${i} whips round at ${s.toFixed(2)}s`);
          }
          prev = now;
        }
        if (falls) {
          // Flat on the deck by the time it is still, back from where it stood, and it lies there until the sweep.
          assert(stillAt(i, play) < WHEN.sweepOut, `pin ${i} is still going when the sweep comes out`);
          pinAt(stillAt(i, play), i, play, P);
          const lay = P.slice();
          assert(lay[2] === 1, `pin ${i} is not down`);
          assert(lay[1] <= spot[1] - 0.02 && Math.hypot(lay[0] - spot[0], lay[1] - spot[1]) <= 0.3, `pin ${i} lies ${Math.hypot(lay[0] - spot[0], lay[1] - spot[1]).toFixed(2)} from its spot`);
          pinAt(WHEN.sweepBack, i, play, P);
          assert(P.every((v, k) => Math.abs(v - lay[k]) < 1e-9), `pin ${i} moves before the sweep draws it`);
        } else {
          // Left standing: it goes over backward, ahead of the bar, only when the bar has come to it.
          pinAt(WHEN.sweepBack + 0.02, i, play, P);
          assert(P[2] === 0 && P[1] === spot[1], `pin ${i} goes over before the bar reaches it`);
          pinAt(WHEN.sweepHome - 0.3, i, play, P);
          assert(P[2] === 1 && Math.sin(P[3]) < -0.99 && P[1] < spot[1], `pin ${i} is not pushed over by the bar`);
        }
        // Drawn right under the hood by the time the sweep is home.
        pinAt(WHEN.sweepHome, i, play, P);
        assert(P[1] < LANE.hood - 0.3, `pin ${i} is left lying at ${P[1].toFixed(2)}`);
        // No part of it in front of the bar while the bar draws it.
        for (let s = WHEN.sweepBack; s < WHEN.sweepHome; s += 0.05) {
          pinAt(s, i, play, P);
          if (P[2] > 0.99) assert(P[1] + Math.max(0, Math.sin(P[3])) * PIN.tall <= sweepZ(s) - SWEEP.push + 1e-9, `the bar goes through pin ${i} at ${s.toFixed(2)}s`);
          else assert(P[1] <= sweepZ(s) - SWEEP.push + 1e-9 || P[1] === spot[1], `the bar goes through pin ${i} standing at ${s.toFixed(2)}s`);
        }
        // Set: nothing there, then a pin grown to its size on its spot, standing.
        pinAt(WHEN.setFrom, i, play, P);
        assert(P[4] === 0 && P[2] === 0, `pin ${i} is there at once`);
        pinAt(WHEN.setTo, i, play, P);
        assert(P[4] === 1 && P[2] === 0 && P[0] === spot[0] && P[1] === spot[1], `pin ${i} is not set`);
        // The turn comes round to ten standing pins, whichever play is next.
        pinAt(TURN_SECONDS - 0.001, i, play, P);
        const end = P.slice();
        pinAt(0, i, (play + 1) % PLAYS.length, P);
        assert(end.every((v, k) => Math.abs(v - P[k]) < 1e-9), `pin ${i} changes as the turn comes round`);
      }
      assert(rocking <= 3, `${rocking} pins rock in play ${play}`);
      rockers += rocking;
    }
    assert(rockers >= 3, `only ${rockers} pins rock before they go, in all the plays`);
    assert(spinners >= PLAYS.length, `only ${spinners} pins turn as they slide, in all the plays`);
    assert(Math.abs(PIN_CLEAR - PIN.r * 2) < 1e-9, 'a pin may lie in a standing pin');
    assert(PIN_GO.rock > 0.04 && PIN_GO.rock < 0.2 && PIN_GO.wobble > 0.2 && PIN_GO.wobble < 0.5, 'a rocking pin does not rock');
    // A pin's base is lifted as it tips, by as much as its rim would dip: it lies on the deck, not in it.
    assert(/V\.set\(side \* \(LANE\.x \+ P\[0\]\), GROUND \+ LANE\.top \+ Math\.abs\(Math\.sin\(over\)\) \* PIN\.r, P\[1\]\)/.test(life), 'a lying pin is not lifted onto the deck');
    assert(/Q\.setFromAxisAngle\(AXIS\.set\(dz, 0, -dx\)\.normalize\(\), over\)/.test(life), 'a pin is not tipped the way its head points');
  });

  test('the sweep comes out high over the pins, is let down in front of them and draws them back; the two lanes are half a turn apart', () => {
    for (const s of [0, WHEN.hit, WHEN.sweepOut, WHEN.sweepHome, WHEN.setTo, TURN_SECONDS - 0.01]) {
      assert(Math.abs(sweepZ(s) - SWEEP.home) < 1e-9, `the sweep is out at ${s}s`);
    }
    assert(SWEEP.home < LANE.hood - 0.25, 'the sweep rests where it can be seen');
    assert(SWEEP.out > HEAD_PIN_Z + PIN.tall, 'the sweep comes down on the pins');
    assert(Math.abs(sweepZ(WHEN.sweepDown) - SWEEP.out) < 1e-9 && Math.abs(sweepZ(WHEN.sweepBack) - SWEEP.out) < 1e-9, 'the sweep does not wait in front of the pins');
    // High over the pins on the way out, lying or standing; low on the way back.
    assert(SWEEP.high > PIN.tall && SWEEP.low < PIN.r * 2, 'the sweep would go through the pins, or over them');
    for (let s = WHEN.sweepOut; s < WHEN.sweepDown; s += 0.05) assert(sweepY(s) === SWEEP.high, 'the sweep is let down before it is out');
    for (let s = WHEN.sweepBack; s < WHEN.sweepHome; s += 0.05) assert(Math.abs(sweepY(s) - SWEEP.low) < 1e-9, 'the sweep is lifted before it is home');
    // It comes out after the last pin lies still, in every play, and the new pins are set after it has gone home.
    for (let play = 0; play < PLAYS.length; play++) {
      for (let i = 0; i < 10; i++) if (pinFalls(play, i)) assert(WHEN.sweepOut > stillAt(i, play), `the sweep comes out while pin ${i} is still falling in play ${play}`);
    }
    assert(WHEN.setFrom >= WHEN.sweepHome, 'pins are set under the sweep');
    let prev = sweepZ(0);
    for (let n = 1; n <= steps; n++) {
      const z = sweepZ((n * STEP) % TURN_SECONDS);
      assert(Math.abs(z - prev) < 0.03, 'the sweep jumps');
      prev = z;
    }
    // Half a turn apart: when one lane's pins are struck the other's kid is at the rack.
    assert(Math.abs(turnAt(0, 1) - turnAt(0, -1)) === TURN_SECONDS / 2, 'the lanes are not half a turn apart');
    assert(Math.abs(turnAt(7.3, -1) - 7.3) < 1e-9 && turnAt(-1, -1) >= 0 && turnAt(1e5, 1) < TURN_SECONDS, 'a lane loses its place in the turn');
    assert(TURN_SECONDS >= 15 && TURN_SECONDS <= 24, `a turn takes ${TURN_SECONDS} seconds`);
    const other = WHEN.hit + TURN_SECONDS / 2;
    assert(other > WHEN.atRack && other < WHEN.faceLane, 'both lanes have a ball rolling at once');
  });

  test('the kid is big enough to see, whole inside an iPhone 15, and its feet stay on the approach', () => {
    for (let k = 0; k < KIDS.length; k++) {
      const body = measure(kidParts(k));
      assert(Math.abs(body.box.max.x - body.box.min.x - KID.width) < 0.03, `kid ${k} is ${(body.box.max.x - body.box.min.x).toFixed(2)} across the shoulders`);
      assert(body.box.max.y > KID.height - 0.04 && body.box.max.y <= KID.height + 0.03, `kid ${k} is ${body.box.max.y.toFixed(2)} tall`);
      assert(body.box.min.y >= -1e-6, `kid ${k} stands in the floor`);
      const arm = measure(armParts(k));
      assert(Math.abs(-arm.box.min.y - KID.arm) < 0.035, `kid ${k}'s arm is ${(-arm.box.min.y).toFixed(2)} long`);
      // Shirts and caps are nobody's face color.
      for (const h of [KIDS[k].shirt, KIDS[k].hair, KIDS[k].cap].filter((v): v is string => typeof v === 'string')) {
        assert(nearestFace(h) >= 30, `${h} on a kid is ${nearestFace(h).toFixed(0)} from a face color`);
      }
    }
    assert(new Set(KIDS.map((kid) => kid.shirt as string)).size === KIDS.length && (KIDS[0].cap === null) !== (KIDS[1].cap === null), 'the two kids are the same kid');
    // Big: about a fifth of a unit of floor is all a strip shows of anything smaller.
    assert(KID.width * KID_SCALE >= 0.4, `the kid is ${(KID.width * KID_SCALE).toFixed(2)} across`);
    // At the line: toes behind the foul line. At the rack: beside its end, the arm in line with the ball. Both on the approach.
    const toes = 0.085 * KID_SCALE;
    assert(KID_AT.z - toes > LANE.foul && KID_AT.z < LANE.foul + 0.45, `the kid lets go from ${KID_AT.z.toFixed(2)}`);
    assert(KID_PICK.z + (KID.width / 2) * KID_SCALE < LANE.approach && Math.abs(KID_PICK.z + KID.shoulderX * KID_SCALE - RETURN.end) < 1e-9, 'the kid does not stand beside the end of the rack');
    for (const at of [KID_AT, KID_PICK]) assert(Math.abs(at.dx) + (KID.width / 2) * KID_SCALE <= LANE.half + LANE.gutter + 0.12, 'the kid stands off the approach');
    // The kid stands clear of the rack's rails, and the ball is within a bend and a reach.
    assert(KID_PICK.dx + 0.07 * KID_SCALE < RETURN.dx - 0.073, 'the kid stands in the rack');
    assert(RETURN.dx - KID_PICK.dx < (KID.arm + KID.shoulderY * 0.5) * KID_SCALE, 'the rack is out of the kid\'s reach');
    const { camera } = cameras[0];
    const pose: Pose = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let worst = 0;
    for (let play = 0; play < PLAYS.length; play++) {
      for (let i = 0; i < steps; i += 5) {
        kidAt(i * STEP, play, pose);
        // The head and the shoulders, wherever the kid is, whichever way it faces, however it leans.
        const fx = -Math.sin(pose[3]) * Math.sin(pose[4]);
        const fz = -Math.cos(pose[3]) * Math.sin(pose[4]);
        for (const side of [-1, 1]) {
          for (const [h, r] of [[KID.height, 0.065], [KID.shoulderY, KID.width / 2]]) {
            for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const x = pose[0] + (fx * h + ex * r) * KID_SCALE;
              const z = pose[1] + (fz * h + ez * r) * KID_SCALE;
              const q = reach(camera, side * (LANE.x + x), GROUND + LANE.top + (pose[2] + h * Math.cos(pose[4])) * KID_SCALE, z);
              worst = Math.max(worst, q.x, q.y);
            }
          }
        }
        // Its feet never leave the approach, and it never stands in the rack or the hood.
        assert(pose[1] >= KID_AT.z - 1e-9 && pose[1] <= KID_PICK.z + 1e-9 && Math.abs(pose[0] - KID_AT.dx) < 1e-9, `the kid is off its line at ${(i * STEP).toFixed(2)}s`);
      }
    }
    note(`${WHAT.name}: a kid reaches ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    assert(worst <= 0.95, `a kid is ${(worst * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
    assert(/scale=\{\[side \* KID_SCALE, KID_SCALE, KID_SCALE\]\}/.test(life), 'the kid is not the size the sums are done with, or the left one is not the mirror of the right');
    assert(/root\.current\.rotation\.order = 'YXZ'/.test(life) && /root\.current\.rotation\.set\(-POSE\[4\], side \* POSE\[3\], side \* POSE\[7\]\)/.test(life), 'the kid is not turned, leaned and rolled as the sums have it');
    assert(/root\.current\.position\.set\(side \* \(LANE\.x \+ POSE\[0\]\), GROUND \+ LANE\.top \+ POSE\[2\] \* KID_SCALE, POSE\[1\]\)/.test(life), 'the kid is not stood where the sums have it');
    assert(/arm\.current\.rotation\.set\(POSE\[5\], 0, -POSE\[8\]\)/.test(life) && /off\.current\.rotation\.x = POSE\[6\]/.test(life), 'the arms are not moved by the sums');
  });

  test('the kid walks to the line and bowls, and walks back to the rack to pick the ball up: turning round, stepping, bending, carrying', () => {
    const pose: Pose = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const H: [number, number, number] = [0, 0, 0];
    const far = KID_PICK.z - KID_AT.z;
    // A real walk: more than the kid is wide, there and back.
    assert(far >= 0.6 && far >= KID.width * KID_SCALE * 1.4, `the kid walks ${far.toFixed(2)}`);
    for (let play = 0; play < PLAYS.length; play++) {
      // Where it is at each beat of the turn.
      const at = (s: number) => kidAt(s, play, pose).slice();
      assert(at(0)[1] === KID_PICK.z && Math.abs(at(WHEN.release)[1] - KID_AT.z) < 1e-9, 'the kid does not walk from the back of the approach to the line');
      for (const s of [WHEN.hit, WHEN.hop, WHEN.turnBack, WHEN.walkBack]) assert(Math.abs(at(s)[1] - KID_AT.z) < 1e-9, `the kid has left the line at ${s}s`);
      for (const s of [WHEN.atRack, WHEN.rest, WHEN.pick, WHEN.lifted, WHEN.faceLane, TURN_SECONDS - 0.01]) assert(Math.abs(at(s)[1] - KID_PICK.z) < 1e-9, `the kid is not at the rack at ${s}s`);
      // Which way it faces: down the lane to bowl and to watch; right round to walk back; at the rack to wait and pick up; down the lane again.
      const faces = (s: number, x: number, z: number) => {
        const p = at(s);
        return Math.abs(-Math.sin(p[3]) - x) < 1e-6 && Math.abs(-Math.cos(p[3]) - z) < 1e-6;
      };
      for (const s of [0, WHEN.release, WHEN.hit, WHEN.hop, WHEN.turnBack]) assert(faces(s, 0, -1), `the kid is not facing the pins at ${s}s`);
      assert(faces(WHEN.walkBack, 0, 1) && faces(WHEN.atRack, 0, 1), 'the kid walks back without turning round');
      for (const s of [WHEN.faceRack, WHEN.rest, WHEN.reach, WHEN.pick, WHEN.lifted]) assert(faces(s, 1, 0), `the kid is not facing the rack at ${s}s`);
      for (const s of [WHEN.faceLane, TURN_SECONDS - 0.01]) assert(faces(s, 0, -1), `the kid is not lined up at ${s}s`);
      // The beats come in order, with time for each.
      const beats = [0, WHEN.release, WHEN.hit, WHEN.hop, WHEN.hopEnd, WHEN.turnBack, WHEN.walkBack, WHEN.atRack, WHEN.faceRack, WHEN.rest, WHEN.reach, WHEN.pick, WHEN.lifted, WHEN.faceLane, TURN_SECONDS];
      for (let k = 1; k < beats.length; k++) assert(beats[k] >= beats[k - 1] + 0.2, `beat ${k} of the turn has no time`);
      assert(WHEN.atRack - WHEN.walkBack >= 1.5 && WHEN.walkBack - WHEN.turnBack >= 0.4 && WHEN.pick - WHEN.reach >= 0.5 && WHEN.lifted - WHEN.pick >= 0.5, 'the walk back, the turn or the pick-up is hurried');
      assert(WHEN.rise > WHEN.walkBack && WHEN.rest < WHEN.reach, 'the ball is not there to be picked up, or is back before the kid has set off');
      // Walked through at a twentieth of a second: nothing snaps, the kid faces the way it walks, and it steps.
      let prev = at(0);
      let steps_back = 0;
      let steps_up = 0;
      let turned = 0;
      for (let i = 1; i <= steps; i++) {
        const s = (i * STEP) % TURN_SECONDS;
        const now = at(s);
        const dz = now[1] - prev[1];
        const dx = now[0] - prev[0];
        assert(Math.hypot(dx, dz) / STEP < 0.9, `the kid slides at ${(Math.hypot(dx, dz) / STEP).toFixed(2)} a second at ${s.toFixed(2)}s`);
        let turn = now[3] - prev[3];
        if (turn < -Math.PI) turn += Math.PI * 2;
        assert(Math.abs(turn) / STEP < 6.5, `the kid spins round at ${s.toFixed(2)}s`);
        turned += turn;
        assert(Math.abs(now[2] - prev[2]) < 0.02 && Math.abs(now[4] - prev[4]) < 0.06 && Math.abs(now[7] - prev[7]) < 0.03 && Math.abs(now[8] - prev[8]) < 0.03, `the kid jerks at ${s.toFixed(2)}s`);
        assert(Math.abs(now[5] - prev[5]) < 0.2 && Math.abs(now[6] - prev[6]) < 0.2, `an arm snaps at ${s.toFixed(2)}s`);
        if (Math.abs(dz) > 1e-6) {
          // Going somewhere: it faces that way (give or take the twist of the shoulders), and nowhere else does it move.
          assert(-Math.cos(now[3]) * dz > 0 && Math.abs(Math.sin(now[3])) < Math.sin(GAIT.twist) + 1e-9, `the kid walks backward or sideways at ${s.toFixed(2)}s`);
          assert(s < WHEN.release + STEP || (s > WHEN.walkBack && s < WHEN.atRack + STEP), `the kid moves at ${s.toFixed(2)}s`);
        }
        // A step is a bob: count them.
        const a = kidAt(s - STEP, play, pose)[2];
        const b = kidAt(s, play, pose)[2];
        const c = kidAt(s + STEP, play, pose)[2];
        if (b > a && b >= c && b > GAIT.bob * 0.9 && b <= GAIT.bob + 1e-9) {
          if (s < WHEN.release) steps_up++;
          else if (s > WHEN.walkBack && s < WHEN.atRack) steps_back++;
        }
        prev = now;
      }
      assertEqual(steps_up, GAIT.approachSteps, 'how many steps the kid takes to the line');
      assertEqual(steps_back, GAIT.backSteps, 'how many steps the kid takes back to the rack');
      // Once right round in a turn, always the same way.
      assert(Math.abs(turned - Math.PI * 2) < 1e-6, `the kid turns ${turned.toFixed(2)} radians in a turn`);
      // The arms swing against one another on the walk back, and the shoulders roll.
      const mid = at(WHEN.walkBack + (WHEN.atRack - WHEN.walkBack) * (0.5 + 0.5 / GAIT.backSteps));
      assert(Math.abs(mid[5]) > 0.3 && mid[5] * mid[6] < 0 && Math.abs(mid[7]) > 0.04, 'the kid glides back without swinging its arms');
      // Bending to the rack: leaned, the arm reached out and down, the hand on top of the ball. Then stood up straight, carrying it.
      const bent = at(WHEN.pick);
      assert(bent[4] > 0.08 && bent[4] < 0.6 && bent[5] > 0.4 && bent[5] < 1.3, `the kid bends ${bent[4].toFixed(2)} and reaches ${bent[5].toFixed(2)}`);
      handOf(kidAt(WHEN.pick, play, pose), H);
      assert(Math.abs(H[0] - RETURN.dx) < 0.004 && Math.abs(H[2] - RETURN.end) < 0.004 && Math.abs(H[1] - (RETURN.top + BALL_R + HOLD)) < 0.004, 'the hand is not on the ball when it is picked up');
      handOf(kidAt(WHEN.reach, play, pose), H);
      assert(Math.hypot(H[0] - RETURN.dx, H[2] - RETURN.end) > 0.2, 'the hand is on the ball before the kid has reached for it');
      assert(at(WHEN.lifted)[4] === 0 && at(WHEN.reach)[4] === 0, 'the kid does not stand up straight either side of the pick-up');
      // The swing: the ball pushed away, swung back, down and through, and laid on the boards with the arm hanging straight.
      const top = at(WHEN.release - 0.42);
      assert(top[5] - top[4] < -0.8, 'no backswing');
      const let_go = at(WHEN.release);
      assert(Math.abs(let_go[5] - let_go[4]) < 1e-9 && Math.abs(let_go[4] - LEAN_RELEASE) < 1e-9 && LEAN_RELEASE > 0.3 && LEAN_RELEASE < 0.6, 'the ball is not let go with the arm straight down');
      assert(at(WHEN.release + 0.5)[5] > 1.2, 'no follow-through');
      for (let s = WHEN.release + 1.31; s < WHEN.hop - 0.3; s += 0.1) assert(at(s)[5] === 0 && at(s)[4] === 0, 'the kid is not standing to watch the ball');
      // The cheer: a strike is two hops with both arms right up; a few pins is one small hop with the arms half up. Nothing else leaves the floor.
      const strike = isStrike(play);
      let peaks = 0;
      let high = 0;
      for (let n = 1; n < steps; n++) {
        const a = hopAt((n - 1) * STEP, play);
        const b = hopAt(n * STEP, play);
        const c = hopAt((n + 1) * STEP, play);
        if (b > a && b >= c && b > HOP_SMALL * 0.8) peaks++;
        high = Math.max(high, b);
        assert(Math.abs(b - a) < 0.02, 'the kid leaps');
        if (n * STEP <= WHEN.hop || n * STEP >= WHEN.hopEnd) assert(b === 0, 'the kid hops at the wrong time');
      }
      assertEqual(peaks, strike ? 2 : 1, `how many times the kid hops after ${strike ? 'a strike' : 'a few pins'}`);
      const want = strike ? HOP_HIGH : HOP_SMALL;
      assert(high > want * 0.98 && high <= want, `the hop is ${(high * KID_SCALE).toFixed(2)} high`);
      const cheered = Math.max(...Array.from({ length: steps }, (_v, n) => cheerAt(n * STEP, play)));
      assert(Math.abs(cheered - (strike ? 1 : CHEER_SMALL)) < 0.02, `the arms go ${cheered.toFixed(2)} of the way up`);
      assert(cheerAt(0, play) === 0 && cheerAt(WHEN.release, play) === 0 && cheerAt(WHEN.hit, play) === 0 && cheerAt(WHEN.turnBack, play) === 0 && cheerAt(WHEN.pick, play) === 0, 'the arms are up at the wrong time');
      const up = at(WHEN.hop + 0.35);
      assert(Math.abs(up[5] - CHEER_UP * cheerAt(WHEN.hop + 0.35, play)) < 1e-9 && Math.abs(up[5] - up[6]) < 1e-9, 'the two arms do not go up together');
    }
    assert(WHEN.hop > WHEN.hit && WHEN.hopEnd < WHEN.sweepDown && WHEN.hopEnd + 0.45 <= WHEN.turnBack, 'the kid hops at the wrong time');
    assert(HOP_HIGH * KID_SCALE >= 0.15 && HOP_HIGH * KID_SCALE <= 0.3 && HOP_SMALL < HOP_HIGH * 0.6 && HOP_SMALL * KID_SCALE >= 0.06, 'the hops are the wrong size');
    assert(CHEER_UP > 2 && CHEER_UP < 3.1 && CHEER_SMALL > 0.3 && CHEER_SMALL < 0.6, 'the arms do not go up over the head, or go right up for a few pins');
    assert(GAIT.bob * KID_SCALE >= 0.02 && GAIT.bob * KID_SCALE <= 0.06 && GAIT.roll <= 0.12 && GAIT.twist <= 0.2, 'the walk is a march');
    // The pose the pick-up is solved for is the one the turn uses, and the arm is a whole arm at both ends.
    assert(Math.abs(PICK_POSE.lean - kidAt(WHEN.pick, 0, pose)[4]) < 1e-9 && Math.abs(PICK_POSE.arm - pose[5]) < 1e-9 && pose[8] === 0, 'the pick-up is not the pose it was solved for');
    assert(Math.abs(kidAt(WHEN.release, 0, pose)[8] - ARM.inside) < 1e-9 && ARM.inside > 0 && ARM.inside < 0.35, 'the arm is not swung in under the body');
  });

  test('lamps chase slowly along the far wall, the near wall and each hood, on the walls and never over the tray; the star breathes', () => {
    const v = new THREE.Vector3();
    const total = BULBS.far + BULBS.near + BULBS.hood * 2;
    assert(new RegExp(`const LAMPS = BULBS\\.far \\+ BULBS\\.near \\+ BULBS\\.hood \\* 2;`).test(life), 'the lamps drawn are not the lamps counted');
    for (let i = 0; i < total; i++) {
      lampAt(i, v);
      assert(Math.abs(v.x) > inX + 0.01 || Math.abs(v.z) > inZ + 0.01, `lamp ${i} hangs over the tray`);
      if (i < BULBS.far) assert(v.z < -inZ && v.z > -outZ && Math.abs(v.x) < inX && v.y > WH && v.y < WH + 0.15, `lamp ${i} is not on the far wall`);
      else if (i < BULBS.far + BULBS.near) assert(v.z > inZ && v.z < outZ && Math.abs(v.x) < inX && v.y > WH && v.y < WH + 0.15, `lamp ${i} is not on the near wall`);
      else assert(Math.abs(Math.abs(v.x) - LANE.x) <= LANE.half + 0.03 && v.z > LANE.hood && v.z < LANE.hood + 0.08 && v.y > GROUND + LANE.hoodTop, `lamp ${i} is not on a hood`);
    }
    // One soft swell going along a row: never dark, never a flash, and slow enough for twenty frames a second.
    assert(CHASE_SECONDS >= 4, `the chase goes along a row in ${CHASE_SECONDS} seconds`);
    for (const n of [BULBS.far, BULBS.hood]) {
      for (let t = 0; t < CHASE_SECONDS; t += 0.05) {
        let bright = 0;
        for (let i = 0; i < n; i++) {
          const k = chaseAt(t, i, n);
          assert(k >= 0.2 && k <= 1, `a lamp is at ${k.toFixed(2)}`);
          assert(Math.abs(chaseAt(t + 0.05, i, n) - k) < 0.12, 'a lamp flashes');
          if (k > 0.6) bright++;
        }
        assert(bright >= 1 && bright <= Math.ceil(n * 0.45), `${bright} of ${n} lamps are lit at once`);
      }
      assert(Math.abs(chaseAt(0, 0, n) - chaseAt(CHASE_SECONDS, 0, n)) < 1e-9, 'the chase does not come round');
    }
    // It goes along: the brightest lamp a moment later is the next one.
    const brightest = (t: number) => Array.from({ length: BULBS.far }, (_v, i) => chaseAt(t, i, BULBS.far)).reduce((best, k, i, all) => (k > all[best] ? i : best), 0);
    assertEqual(brightest(CHASE_SECONDS / BULBS.far) - brightest(0), 1, 'how far the chase has gone in one lamp\'s time');
    // The lamps are warm and pale, nobody's face color.
    for (const h of LAMP_HUES) assert(nearestFace(h) >= 30, `a lamp is ${nearestFace(h).toFixed(0)} from a face color`);
    // The star's tubes breathe, slowly, and are never out.
    let lo = 1;
    let hi = 0;
    for (let t = 0; t < 30; t += 0.05) {
      lo = Math.min(lo, neonAt(t));
      hi = Math.max(hi, neonAt(t));
      assert(Math.abs(neonAt(t + 0.05) - neonAt(t)) < 0.03, 'the star flickers');
    }
    assert(lo > 0.4 && hi <= 1 && hi - lo > 0.2, `the star goes from ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
    assert(MIRROR_TURN > 0.1 && MIRROR_TURN < 0.6, 'the mirror ball spins');
  });
});

suite(`${WHAT.name} · the board's own pieces`, () => {
  test('the walls are lanes all the way round, stay on the walls, and are light enough to draw twice', () => {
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
      // How high the walls' own tops go; the two near posts stand a hand higher and carry a cup and a plate.
      const onPost = Math.abs(x) > inX && z > inZ;
      if (onPost) assert(y < WH + 0.25 + 0.45, `what is on a near post stands ${(y - WH - 0.25).toFixed(2)} above it`);
      else top = Math.max(top, y);
      // (The plates on the two near posts are a finger wider than the wall is thick; nothing else leaves the wall.)
      assert(Math.abs(x) < outX + 0.06 && Math.abs(z) < outZ + 0.06, `a piece of the walls is out on the alley floor at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      // Nothing on an inner face stands a centimetre proud of the wall the dice bounce off; nothing on a wall top hangs over the tray at all.
      const proud = Math.min(inX - Math.abs(x), inZ - Math.abs(z));
      assert(proud <= 0.0099, `a piece of the walls is ${proud.toFixed(3)} over the tray at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      if (y > WH + 0.001) assert(proud <= 0.0005, `something on a wall top hangs ${proud.toFixed(3)} over the tray at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
      if (y > WH + 0.02) {
        if (x < -inX && Math.abs(z) < inZ) sides.left++;
        else if (x > inX && Math.abs(z) < inZ) sides.right++;
        else if (z < -inZ && Math.abs(x) < inX) sides.far++;
        else if (z > inZ && Math.abs(x) < inX) sides.near++;
      }
    }
    whole.dispose();
    // Low: a house ball on the rack is the tallest thing on a wall, and it hides nobody in the pen behind the far wall.
    assert(top > WH + 0.3 && top < WH + 0.46, `the walls' tops reach ${(top - WH).toFixed(2)} above the wall`);
    assert(sides.left > 3000 && sides.right > 3000 && sides.far > 600 && sides.near > 3000, `a wall is bare: ${JSON.stringify(sides)}`);
    // The two long walls are the same lane, mirrored: the same pins, boards and arrows, a ball and a pair of shoes on each.
    assert(Math.abs(sides.left - sides.right) < sides.left * 0.02, `the long walls differ: ${sides.left} against ${sides.right}`);

    // A wall-top lane, end to end: pit, deck, pins, pine between two lengths of maple, arrows, foul line, approach.
    const W = WALL_LANE;
    assert(W.pit < W.deck && W.deck < W.headPin && W.headPin < W.pine && W.pine < W.arrows && W.arrows < W.maple && W.maple < W.foul && W.foul < W.end, 'a wall-top lane is out of order');
    assert(W.pit >= TUNING.tray.wallThickness && W.end <= outZ * 2 - TUNING.tray.wallThickness, 'a wall-top lane runs into a corner');
    assert(W.headPin - 3 * WALL_PIN.along - WALL_PIN.tall * 0.2 > W.deck, 'the back row of pins stands in the pit');
    assert(1.5 * WALL_PIN.across + WALL_PIN.tall * 0.2 <= TUNING.tray.wallThickness / 2, 'the back row of pins is wider than the wall');
    assert(WALL_BOARDS >= 8 && LANE_BOARDS >= 8, 'a lane is too few boards to be boards');
    assert(APPROACH_BALL_R * 2 < TUNING.tray.wallThickness && RACK_BALLS.r * 2 < TUNING.tray.wallThickness, 'a ball is wider than the wall it sits on');
    // The rack: four house balls each side of the hood, clear of one another and of the corners.
    assert(RACK_BALLS.each === 4 && RACK_BALLS.pitch > RACK_BALLS.r * 2 + 0.05, 'the house balls touch');
    assert(RACK_BALLS.first + (RACK_BALLS.each - 1) * RACK_BALLS.pitch + RACK_BALLS.r < inX - 0.05, 'a house ball is in the corner');
    // The score screens are leaned back to be read from overhead, and are shapes: nothing is written on them.
    assert(SCREENS >= 3 && SCREEN_LEAN > 0.7 && SCREEN_LEAN < 1.2, 'the screens are upright, or lying down');
    // The pins painted on the far wall are drawn tall and narrow, because the camera looks down that wall.
    assert(MURAL_PIN.narrow < 0.75 && MURAL_PIN.foot + MURAL_PIN.tall < WH, 'the painted pins are squat, or taller than the wall');

    // What shines lies on the walls and on the balls, a hair above them, and is thin.
    const shine = measure(shineParts());
    assert(shine.count > 100 && shine.count < 1500, `the shine is ${shine.count} vertices`);
    assert(shine.box.min.y > WH && Math.abs(shine.box.max.x) < outX && Math.abs(shine.box.min.x) < outX, 'the shine is not on the walls');
  });

  test('a pin is a pin and a ball is a ball: a white pin with a band round its neck, a marbled ball with three holes', () => {
    // The outline: a foot, a belly wider than it, a neck narrower than both, a head.
    const widths = PIN_PROFILE.map((p) => p[0]);
    const belly = Math.max(...widths);
    const bellyAt = widths.indexOf(belly);
    const neck = Math.min(...widths.slice(bellyAt, -1));
    const neckAt = widths.indexOf(neck);
    const head = Math.max(...widths.slice(neckAt));
    assert(widths[0] < belly * 0.7 && neck < belly * 0.5 && head > neck * 1.25 && head < belly, `a pin's outline is ${widths.join(' ')}`);
    assert(PIN_PROFILE[0][1] === 0 && PIN_PROFILE[PIN_PROFILE.length - 1][1] === 1 && PIN_PROFILE[PIN_PROFILE.length - 1][0] === 0, 'a pin is not closed at its crown');
    const g = pinGeometry(PIN.tall, 8);
    g.computeBoundingBox();
    assert(Math.abs(g.boundingBox!.max.y - PIN.tall) < 1e-6 && g.boundingBox!.min.y >= 0, 'a pin is not the height it is said to be');
    assert(Math.abs(g.boundingBox!.max.x - PIN.r) < 0.004, `a pin is ${g.boundingBox!.max.x.toFixed(3)} at its widest, not ${PIN.r}`);
    // Mostly white, a band of color round the neck and nowhere else.
    const pos = g.getAttribute('position');
    const hue = g.getAttribute('color');
    const band = new THREE.Color(PIN_BAND);
    let banded = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const isBand = Math.abs(hue.getX(i) - band.r) < 1e-3 && Math.abs(hue.getY(i) - band.g) < 1e-3;
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      if (isBand) {
        banded++;
        assert(y > PIN.tall * 0.55 && y < PIN.tall * 0.8, 'the band is not round the neck');
      }
    }
    assert(banded >= 16 && banded < pos.count / 3 / 3, `${banded} of a pin's ${pos.count / 3} faces are the band`);
    g.dispose();
    // The white is toned down a step from a dice's ivory, and the band is not the Red face.
    assert(lab(hex(PIN_WHITE))[0] < lab(IVORY)[0] && lab(hex(PIN_WHITE))[0] > 85, `a pin is ${PIN_WHITE}`);
    assert(apart(hex(PIN_BAND), hex(FACES.Red)) >= 30, `the band is ${apart(hex(PIN_BAND), hex(FACES.Red)).toFixed(0)} from the Red face`);

    // A ball: a sphere and three flat holes on it, all near one another, the thumb's a little bigger.
    const parts = ballParts(0.2, BALLS[0], 3, 12, 8, 0.4, 1.2);
    assertEqual(parts.length, 4, 'a ball is not a ball and three holes');
    const holes = parts.slice(1).map((p) => {
      p.g.computeBoundingSphere();
      return p.g.boundingSphere!.clone();
    });
    for (const h of holes) {
      assert(Math.abs(h.center.length() - 0.2) < 0.012, 'a hole is not on the ball');
      assert(h.center.y > 0.1, 'a hole is underneath the ball');
    }
    assert(holes[2].radius > holes[0].radius && Math.abs(holes[0].radius - holes[1].radius) < 1e-6, 'the thumb hole is not the big one');
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
      const gap = holes[a].center.distanceTo(holes[b].center);
      assert(gap > holes[a].radius + holes[b].radius && gap < 0.2 * 0.6, `two holes are ${gap.toFixed(3)} apart`);
    }
    // Marbled: three shades of its color in it.
    const shades = new Set<string>();
    const ballHue = parts[0].g.getAttribute('color');
    for (let i = 0; i < ballHue.count; i += 3) shades.add(`${ballHue.getX(i).toFixed(3)},${ballHue.getY(i).toFixed(3)}`);
    assert(shades.size === 3, `a ball has ${shades.size} shades in it`);
    for (const p of parts) p.g.dispose();
    // The house balls and the seats: muted, each some way from every face color.
    assert(new Set(BALLS).size === BALLS.length && BALLS.length >= 6, 'the house balls are not all different');
    for (const h of [...BALLS, ...SEATS]) {
      assert(nearestFace(h) >= 30, `${h} is ${nearestFace(h).toFixed(0)} from a face color`);
      // Muted: nowhere near as vivid as a face color.
      const [, a, b] = lab(hex(h));
      // (The six faces run from 70 to 130 in chroma; the mustard, the most of these, is 51.)
      assert(Math.hypot(a, b) < 58, `${h} is vivid (chroma ${Math.hypot(a, b).toFixed(0)})`);
    }
  });

  test('the pinsetter holds the next rack of ten, and the star sign is two outlines of tube leaned back on its corner', () => {
    const setter = measure(pinsetterParts());
    // On its corner: no wider than the corner pier's cap, and not looming.
    assert(setter.box.max.x <= 0.36 && setter.box.min.x >= -0.36 && setter.box.max.z <= 0.36 && setter.box.min.z >= -0.36, 'the pinsetter is wider than its corner');
    assert(setter.box.max.y > WH + 0.5 && setter.box.max.y < WH + 0.75, `the pinsetter stands ${(setter.box.max.y - WH).toFixed(2)} above the wall`);
    assert(setter.count < 8000, `the pinsetter is ${setter.count} vertices`);
    assert(3 * SETTER_PIN.pitch + SETTER_PIN.tall * 0.4 < 0.62, 'the rack of ten is wider than the machine');
    assert(/for \(let row = 0; row < 4; row\+\+\) \{\s*for \(let i = 0; i <= row; i\+\+\) \{\s*parts\.push\(pin\(SETTER_PIN\.tall/.test(code('src/arena/bowlingalleyBoard.tsx')), 'the pinsetter does not hold ten pins in a triangle');

    const board = measure(signBoardParts());
    assert(Math.abs(board.box.max.x - (SIGN_R + 0.026)) < 0.01, 'the sign is not the round it is said to be');
    const tubes = measure(neonParts());
    // The star is inside the board's rim, and stands proud of the board.
    assert(Math.hypot(tubes.box.max.x, 0) < SIGN_R - 0.04 && tubes.box.max.y < SIGN_R - 0.04 && tubes.box.min.y > -(SIGN_R - 0.04), 'the star is bigger than its board');
    assert(tubes.box.min.z > 0.005, 'the star is sunk in its board');
    // Five points each, in two outlines: twenty rods and twenty knuckles.
    assertEqual(neonParts().map((p) => (p.g.dispose(), 1)).length, 40, 'how many pieces of tube the star is');
    // Leaned well back so the camera overhead reads it; the top of it is no higher than the tallest thing on any corner this round.
    assert(SIGN_LEAN > 0.6 && SIGN_LEAN < 1.1, 'the sign is upright, or lying down');
    const top = WH + 0.07 + SIGN_AT.up + Math.cos(SIGN_LEAN) * (SIGN_R + 0.03);
    assert(top < 2.3, `the sign's top is at ${top.toFixed(2)}`);
    // Its lean carries it back over the corner, not forward over the tray.
    assert(SIGN_AT.z + Math.sin(SIGN_LEAN) * (SIGN_R + 0.03) < 0.36 && SIGN_AT.z - Math.sin(SIGN_LEAN) * (SIGN_R + 0.03) > -0.36, 'the sign leans off its corner');
    // The tubes are lit, not shaded, and breathe on the shared clock.
    const src = code('src/arena/bowlingalleyBoard.tsx');
    assert(/tubes\.current\.color\.setScalar\(neonAt\(t\)\)/.test(src) && /<meshBasicMaterial ref=\{tubes\} vertexColors toneMapped=\{false\}/.test(src), 'the star does not glow');
  });

  test('the two outer lanes are whole lanes, and what stands about is small enough for where it stands', () => {
    for (const side of [-1, 1]) {
      const bed = measure(laneBedParts(side));
      // From the end of the approach to the back of the hood, and no wider than the strip.
      assert(Math.abs(bed.box.max.z - Math.max(LANE.approach, SPARE_Z + BALL_R + 0.04)) < 0.05, `the lane ends at ${bed.box.max.z.toFixed(2)}`);
      assert(Math.abs(bed.box.min.z - LANE.hoodEnd) < 0.01, `the hood ends at ${bed.box.min.z.toFixed(2)}`);
      const inner = side < 0 ? -bed.box.max.x : bed.box.min.x;
      const outer = side < 0 ? -bed.box.min.x : bed.box.max.x;
      // (The wall's own top hides the floor out to about x 3.0; the approach may tuck a finger's width under that, the boards may not.)
      assert(inner >= outX + 0.15, `the lane's inside edge is at ${inner.toFixed(2)}, under the wall`);
      assert(outer <= LANE.x + 0.42, `the lane's outside edge is at ${outer.toFixed(2)}`);
      assert(Math.abs(bed.box.max.y - (GROUND + LANE.hoodTop)) < 0.012, 'the hood is not the height it is said to be');
      assert(bed.box.min.y >= GROUND - 1e-6, 'the lane is sunk in the floor');
    }
    // The hood hides what goes under it: tall enough for a ball and for a pin lying or standing.
    assert(LANE.hoodTop - 0.13 > Math.max(BALL_R * 2, PIN.tall) && LANE.hood - LANE.hoodEnd > 0.6, 'the hood is too small to go under');
    // The ball return: on the approach, beside the kid, its rack short.
    assert(RETURN.mouth > LANE.foul && SPARE_Z + BALL_R < LANE.approach + 0.2, 'the ball return is not on the approach');
    assert(RETURN.dx + BALL_R <= LANE.half + LANE.gutter + 0.1, 'the ball return hangs off the side of the approach');

    const rack = measure(ballRackParts(2));
    assert(rack.box.max.y < 0.62 && rack.box.max.x - rack.box.min.x < 1.1 && rack.box.max.z - rack.box.min.z < 0.52, 'a rack of house balls is big');
    assertEqual(HOUSE_BALLS, 4, 'how many balls a rail of the rack holds');
    for (const n of [SEAT_ROW.strip, SEAT_ROW.band]) {
      const seats = measure(seatParts(n, 1));
      assert(seats.box.max.x - seats.box.min.x < 0.3 * n + 0.06 && seats.box.max.y < 0.5, `a row of ${n} seats is big`);
    }
    // Two seats across fit the strip they stand in, at the size the theme stands them at.
    const strip = theme.props.filter((p) => p.kind === 'laneSeats' && p.z > 0);
    assertEqual(strip.length, 2, 'how many rows of seats are behind the bowlers');
    for (const p of strip) {
      const w = measure(seatParts(SEAT_ROW.strip, 1));
      assert(Math.abs(p.x) - ((w.box.max.x - w.box.min.x) / 2) * (p.scale ?? 1) >= outX + 0.18, 'the seats in a strip are under the wall');
    }
    const table = measure(snackTableParts(1));
    assert(table.box.max.x - table.box.min.x < 0.9 && table.box.max.y < 0.62, 'the snack table is big');
    const shelf = measure(prizeShelfParts(1));
    assert(shelf.box.max.x - shelf.box.min.x < 1.7 && shelf.box.max.y < 0.95, 'the prize shelf is big');
    const juke = measure(jukeboxParts());
    assert(juke.box.max.x - juke.box.min.x < 0.75 && juke.box.max.y < 1.0, 'the jukebox is big');
    // Nothing in the band beyond the shoe counter is taller than what a phone shows there.
    for (const p of theme.props.filter((q) => q.z < -8)) {
      const tall = { prizeShelf: shelf.box.max.y, jukebox: juke.box.max.y, snackTable: table.box.max.y, ballRack: rack.box.max.y, laneSeats: 0.5 }[p.kind as 'jukebox'];
      assert(tall * (p.scale ?? 1) <= 1.4, `the ${p.kind} beyond the counter is ${(tall * (p.scale ?? 1)).toFixed(2)} tall`);
    }
    // What is on the posts lies flat and is small: a pair of shoes on a mat, a ball in a ring.
    for (const piece of [measure(shoeTrayParts()), measure(ballCupParts())]) {
      assert(piece.box.max.x - piece.box.min.x <= 0.62 && piece.box.max.y < 0.5, 'what is on a post is big');
    }
    const shoe = measure(shoeParts('#c96a5a', '#e6dcc4', 0.26));
    assert(Math.abs(shoe.box.max.z - shoe.box.min.z - 0.26) < 0.02 && shoe.box.max.x - shoe.box.min.x < 0.12 && shoe.box.max.y < 0.1, 'a shoe is not shoe-shaped');
  });

  test('the floor is a wine carpet: dark, even, patterned all over in muted shapes, a round of lane wood in the middle', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
    /** The mean of a square patch `size` across with its near left corner at (x, y). */
    const patch = (x: number, y: number, size: number) => {
      const c = [0, 0, 0];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / (size * size);
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // Carpet, in places a long way apart, each patch two shapes by two: one even tone.
    const carpet = [patch(20, 22, 23), patch(66, 22, 23), patch(20, 46, 23), patch(66, 46, 23), patch(43, 34, 23), patch(20, 105, 12), patch(80, 105, 12)];
    for (const c of carpet) {
      // Wine: red well over blue and blue over green. Never plum (blue the most), which the Skate Park's concrete and the Crystal Cavern are,
      // and never the blue grey of the Speedway or the Train Station. (It was plum until the review of 14 Dec 2026.)
      assert(c[0] > c[2] + 18 && c[2] > c[1] + 8 && c[0] > c[1] + 35, `the carpet is not wine: ${c.map(Math.round)}`);
      assert(sum(c) < 280, `the carpet is pale: ${c.map(Math.round)}`);
      assert(Math.abs(sum(c) - sum(carpet[0])) < 20, `the carpet is blotchy: ${c.map(Math.round)} against ${carpet[0].map(Math.round)}`);
      const d = apart(c, IVORY);
      assert(d >= 60, `the carpet is only ${d.toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 50, `the carpet is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    note(`the carpet is ${apart(carpet[0], IVORY).toFixed(0)} from an ivory dice in Lab; nearest face ${Math.min(...Object.values(FACES).map((f) => apart(carpet[0], hex(f)))).toFixed(0)}`);
    // The pattern: teal, mustard and rose (counted as coral below) shapes out on the carpet, in about equal measure, and none of them a face color.
    const seen = { teal: 0, mustard: 0, coral: 0 };
    let field = 0;
    let loudest = 999;
    for (let y = 20; y < 128; y++) {
      for (let x = 20; x < 92; x++) {
        if (Math.hypot(x - 56, y - 102) < 30) continue;
        field++;
        const c = at(x, y);
        const [r, g, b] = c;
        if (g > r + 25 && b > r + 20) seen.teal++;
        else if (r > b + 55 && g > b + 30) seen.mustard++;
        else if (r > g + 45 && r > b + 45) seen.coral++;
        else continue;
        loudest = Math.min(loudest, ...Object.values(FACES).map((f) => apart(c, hex(f))));
      }
    }
    const total = seen.teal + seen.mustard + seen.coral;
    note(`the carpet's shapes cover ${((total / field) * 100).toFixed(0)}% of it: ${JSON.stringify(seen)}; the nearest any comes to a face color is ${loudest.toFixed(0)}`);
    // (Counted strictly: only the texels in the middle of a shape, where its color is clear of the wine.)
    assert(total / field > 0.035 && total / field < 0.22, `the shapes cover ${((total / field) * 100).toFixed(0)}% of the carpet`);
    for (const n of Object.values(seen)) assert(n > total * 0.2, `the three colors are not in equal measure: ${JSON.stringify(seen)}`);
    assert(loudest >= 38, `a shape on the carpet is ${loudest.toFixed(0)} from a face color`);
    // Evenly: every quarter of the field has its share of shapes.
    const share: number[] = [];
    for (const [x0, y0] of [[20, 20], [56, 20], [20, 46], [56, 46]]) {
      let n = 0;
      for (let y = y0; y < y0 + 26; y++) for (let x = x0; x < x0 + 36; x++) {
        const [r, g, b] = at(x, y);
        if ((g > r + 25 && b > r + 20) || (r > b + 55 && g > b + 30) || (r > g + 45 && r > b + 45)) n++;
      }
      share.push(n);
    }
    assert(Math.min(...share) > Math.max(...share) * 0.5, `the shapes are bunched: ${share}`);
    // The round of lane wood in the middle: maple, warm, toned down (not the brightest thing on screen), boards in it.
    const wood = patch(50, 112, 4);
    assert(wood[0] > wood[1] + 20 && wood[1] > wood[2] + 30 && sum(wood) > 380 && sum(wood) < 560, `no lane wood in the middle: ${wood.map(Math.round)}`);
    assert(lab(wood)[0] < lab(IVORY)[0] - 15, 'the wood is as pale as a dice');
    let joints = 0;
    for (let x = 40; x < 72; x++) if (sum(at(x, 118)) < sum(at(x - 1, 118)) - 12) joints++;
    assert(joints >= 8, `the round of wood is one sheet, not boards (${joints} joints)`);
    // A pin stands on it, pale against the wood with a band round its neck, and a teal ball beside it.
    let pinPale = 0;
    let band = 0;
    let ball = 0;
    for (let y = 90; y < 116; y++) {
      for (let x = 44; x < 72; x++) {
        const [r, g, b] = at(x, y);
        if (r > 215 && g > 205 && b > 180) pinPale++;
        if (r > 150 && r > g + 50 && r > b + 50 && x < 58) band++;
        if (g > r + 30 && b > r + 30) ball++;
      }
    }
    assert(pinPale > 60 && band >= 4 && ball > 70, `no pin and ball on the wood (pin ${pinPale}, band ${band}, ball ${ball})`);
    // A ring of walnut between two lines of brass round the wood.
    const walnut = patch(56 + 24, 101, 2);
    assert(walnut[0] > walnut[2] + 25 && sum(walnut) < sum(wood) - 150, `no walnut ring: ${walnut.map(Math.round)}`);
    // Nothing on the whole floor is nearly white.
    let brightest = 0;
    for (let i = 0; i < px.length; i += 3) brightest = Math.max(brightest, px[i] + px[i + 1] + px[i + 2]);
    assert(brightest < 690, `something on the floor is nearly white (${brightest})`);
  });

  test('the alley floor outside is a deep teal carpet, quiet, and repeats without a seam', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    const mean = [0, 0, 0];
    let lo = 765;
    let hi = 0;
    for (let i = 0; i < px.length; i += 3) {
      for (let k = 0; k < 3; k++) mean[k] += px[i + k] / (px.length / 3);
      lo = Math.min(lo, px[i] + px[i + 1] + px[i + 2]);
      hi = Math.max(hi, px[i] + px[i + 1] + px[i + 2]);
    }
    assert(mean[1] > mean[0] + 30 && mean[2] > mean[0] + 30 && mean[0] + mean[1] + mean[2] < 260, `the alley floor is not deep teal: ${mean.map(Math.round)}`);
    // Not the board's wine: the two carpets are plainly different rooms.
    const floor = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    assert(apart(mean, [floor[(30 * 128 + 30) * 3], floor[(30 * 128 + 30) * 3 + 1], floor[(30 * 128 + 30) * 3 + 2]]) > 30, 'the alley floor is the board\'s carpet again');
    assert(hi - lo < 420 && hi < 520, `the alley floor has glare in it (${lo} to ${hi})`);
    // A small diamond in every other square of a grid: warm, in outline.
    let warm = 0;
    // (The carpet is some fifty less red than blue; a texel a diamond's line crosses is within ten of level, or redder.)
    for (let i = 0; i < px.length; i += 3) if (px[i] > px[i + 2] - 10) warm++;
    assert(warm > 300 && warm < 128 * 128 * 0.12, `${warm} texels of the alley floor are diamonds`);
    // It tiles: the left edge of the picture meets the right, and the top the bottom.
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 40, `the alley floor has a seam where it repeats (${seam})`);
  });

  test('the bump is a giant ball with its three holes, and the pit is the ball return with a ball waiting on its rollers', () => {
    const ball = buildMound(theme.look.mound);
    assertEqual(ball.group.children.length, 1, 'the giant ball is more than a ball');
    const mesh = ball.group.children[0] as THREE.Mesh;
    const pos = mesh.geometry.getAttribute('position');
    const hue = mesh.geometry.getAttribute('color');
    assert(hue !== undefined && pos.count > 6000, 'the giant ball is not painted');
    // Three holes: dark faces on the top of the dome, in three separate places, pressed in a little.
    const dark: THREE.Vector3[] = [];
    let pale = 0;
    let glint = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const r = hue.getX(i);
      const g = hue.getY(i);
      const b = hue.getZ(i);
      const c = new THREE.Vector3((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3);
      if (r + g + b < 0.03 && Math.hypot(c.x, c.z) < 0.4) dark.push(c);
      if (Math.hypot(c.x, c.z) > 0.8 && r > 0.4 && g > 0.4) pale++;
      // (Vertex colors are kept in linear light: a pale glint on teal is about 0.7, 0.8, 0.8.)
      if (r > 0.5 && g > 0.6 && b > 0.6 && c.y > 0.5) glint++;
    }
    const groups: THREE.Vector3[][] = [];
    for (const c of dark) {
      const home = groups.find((gr) => gr[0].distanceTo(c) < 0.14);
      if (home) home.push(c);
      else groups.push([c]);
    }
    assertEqual(groups.length, 3, 'how many holes the giant ball has');
    for (const gr of groups) assert(gr.length >= 12, `a hole is ${gr.length} faces`);
    const centers = groups.map((gr) => gr.reduce((a, c) => a.add(c), new THREE.Vector3()).divideScalar(gr.length));
    centers.sort((a, b) => a.z - b.z);
    // Two for the fingers side by side, the thumb's toward the player.
    assert(Math.abs(centers[0].z - centers[1].z) < 0.03 && Math.abs(centers[0].x + centers[1].x) < 0.03 && centers[2].z > centers[0].z + 0.15 && Math.abs(centers[2].x) < 0.03, 'the holes are not a bowling ball\'s');
    // The pale cup round its foot, and the lamps lying on it.
    assert(pale > 300, `no cup round the giant ball's foot (${pale} faces)`);
    assert(glint > 20 && glint < 600, `the giant ball has ${glint} faces of glint`);
    // Polished teal: not the Green face, not the Blue.
    const teal = hex(theme.look.mound.color);
    assert(teal[1] > teal[0] + 60 && teal[2] > teal[0] + 60, `the giant ball is not teal: ${theme.look.mound.color}`);
    assert(apart(teal, hex(FACES.Green)) > 45 && apart(teal, hex(FACES.Blue)) > 60, 'the giant ball could be taken for a face');
    assert((theme.look.mound.roughness ?? 1) < 0.35, 'the giant ball is not polished');
    ball.dispose();

    const pit = buildPit(theme.look.pit);
    assertEqual(pit.live.length, 1, 'the ball return has nothing drawn in it');
    assert(PIT_MODES.ballReturn === 26, 'the ball return is not on the shader mode reserved for it');
    assertEqual(Object.values(PIT_MODES).filter((n) => n === PIT_MODES.ballReturn).length, 1, 'two pits share a shader mode');
    assert(/ballReturn: \{ mode: 'ballReturn'/.test(code('src/arena/hazardShapes.ts')), 'the ball return is not drawn as a ball return');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(new RegExp(`#elif MODE == ${PIT_MODES.ballReturn}\\b`, 'g')) ?? []).length, 2, 'the ball return needs its sides AND its bottom');
    // Each branch ends at the NEXT mode's `#elif` or the closing `#else`:
    // cutting only at `#else` ran on into the modes added after this one
    // (the Ice Rink's water, 14 Dec 2026) and read their numbers as ours.
    const branch = (from: number) => shader.slice(from + 6).split(/#elif|#else/)[0];
    const sides = branch(shader.indexOf(`#elif MODE == ${PIT_MODES.ballReturn}`));
    const bottom = branch(shader.lastIndexOf(`#elif MODE == ${PIT_MODES.ballReturn}`));
    // The tunnel's mouth is in the far side; rollers and rails along the bottom; and the ball is a real round one, lit, with holes.
    assert(/if \(n\.y > 0\.5\)/.test(sides) && /arch/.test(sides), 'no tunnel mouth in the far side of the shaft');
    assert(/barrel/.test(bottom) && /rail/.test(bottom), 'no rollers between rails at the bottom');
    assert(/float disc = bb \* bb - \(dot\(oc, oc\) - RB \* RB\)/.test(bottom) && /reflect\(rd, n\)/.test(bottom) && /hole/.test(bottom), 'the ball waiting in it is not a round, glossy ball with holes');
    // The ball waits wholly below the floor: a dice rolls over it, not into it.
    const rb = Number(/const float RB = (0\.\d+);/.exec(bottom)![1]);
    const depth = Number(/ballReturn: (0\.\d+),/.exec(shader.slice(shader.indexOf('const DEPTHS')))![1]);
    assert(depth - 2 * rb - 0.05 >= 0.05, `the ball waiting in the return stands ${(2 * rb + 0.05 - depth).toFixed(2)} above the floor`);
    // The rollers turn slowly.
    const speeds = [...bottom.matchAll(/t \* (0\.\d+)/g)].map((m) => Number(m[1]));
    assert(speeds.length > 0 && Math.max(...speeds) <= 0.3, `the rollers spin (${speeds})`);
    // The ball in it is a muted coral, and the trim is chrome.
    assert(apart(hex(theme.look.pit.surface), hex(FACES.Red)) >= 30 && apart(hex(theme.look.pit.surface), hex(FACES.Orange)) >= 30, 'the ball in the return could be taken for a face');
    const chrome = hex(theme.look.pit.edge);
    assert(Math.max(...chrome) - Math.min(...chrome) < 20 && chrome[0] > 170, `the trim is not chrome: ${theme.look.pit.edge}`);
    // What stands round the hole is outside it and low: the hood beyond the far edge, two balls in a cradle.
    let top = 0;
    let pieces = 0;
    pit.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.hazard?.surface) return;
      pieces++;
      top = Math.max(top, new THREE.Box3().setFromObject(o).max.y);
    });
    assert(top > 0.15 && top < 0.32, `what stands round the ball return is ${top.toFixed(2)} high`);
    assert(pieces >= 10, 'the ball return is a bare frame');
    pit.dispose();
  });

  test('the shoe counter has cubbyholes of two-tone shoes and a mirror ball that turns, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  shoeCounter: {')).slice(0, 9000);
    assert(/k\.in\('ball'/.test(design), 'the counter has no mirror ball of its own to move');
    assert(/live\.layers\.ball/.test(design) && /b\.rotation\.y = t \* 0\.\d+/.test(design), 'the mirror ball does not turn');
    assertEqual(Number(/b\.rotation\.y = t \* (0\.\d+)/.exec(design)![1]), MIRROR_TURN, 'how fast the mirror ball turns');
    assert(/for \(let row = 0; row < 3; row\+\+\)/.test(design) && /'hole'/.test(design), 'no rows of cubbyholes');
    assert(/const TOES = \['coral', 'teal', 'mustard'\]/.test(design) && /'cream'/.test(design), 'the shoes are not two-tone');
    const png = readFileSync('assets/arenas/bowlingalley.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/bowlingalley: require\('\.\.\/\.\.\/assets\/arenas\/bowlingalley\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere in the alley: the score screens show shapes', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // A screen is built of flat faces only: a glass, frames, and stars, rounds, triangles and diamonds in them.
    const board = code('src/arena/bowlingalleyBoard.tsx');
    const screen = board.slice(board.indexOf('function screenParts('), board.indexOf('export function wallParts('));
    for (const shape of ['starShape(5,', 'coin(0.028, 10)', 'coin(0.036, 3)', 'coin(0.034, 4)']) assert(screen.includes(shape), `no ${shape} on a score screen`);
    assert(!/box\(|cyl\(|ball\(/.test(screen), 'a score screen is built of solids, not flat faces');
  });
});
