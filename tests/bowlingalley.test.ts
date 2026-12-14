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
  armAt, BALL_R, ballAt, BULBS, CHASE_SECONDS, chaseAt, cheerAt, GROUND, handAt, HEAD_PIN_Z, HOP_HIGH, hopAt, KID, KID_AT, KID_SCALE, LANE, LANE_POINTS,
  MIRROR_TURN, neonAt, PIN, PIN_PITCH, PIN_SPOTS, pinAt, RETURN, ROLL_SPEED, struckAt, SWEEP, sweepY, sweepZ, TIP_SECONDS, TURN_SECONDS, turnAt,
  UNDER_HOOD_Z, WHEN, WHEN_GONE,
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
  const B: [number, number, number] = [0, 0, 0];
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

  test('the ball is one ball all the way round: swung, rolled at one steady speed, gone under the hood, back up the return, picked up', () => {
    // In the hand while the arm swings back: it is where the hand is.
    for (const s of [0, 0.2, 0.44]) {
      ballAt(s, B);
      const [hy, hz] = handAt(armAt(s));
      assert(Math.abs(B[2] - (KID_AT.z + hz * KID_SCALE)) < 1e-6, `at ${s}s the ball is not in the hand`);
      assert(Math.abs(B[1] - Math.max(hy * KID_SCALE - BALL_R * 0.4, LANE.top + BALL_R)) < 1e-6, `at ${s}s the ball is not at the hand's height`);
    }
    // Let go at the foul line, on the boards, in the middle of the lane.
    ballAt(WHEN.release, B);
    assert(Math.abs(B[0]) < 1e-6 && Math.abs(B[1] - (LANE.top + BALL_R)) < 1e-6 && Math.abs(B[2] - LANE.foul) < 1e-6, 'the ball is not let go at the foul line');
    // One speed from there until it is out of sight, and it meets the head pin when the pins are struck.
    let fastest = 0;
    let slowest = Infinity;
    for (let s = WHEN.release; s + STEP < WHEN_GONE; s += STEP) {
      const z0 = ballAt(s, B)[2];
      const z1 = ballAt(s + STEP, B)[2];
      fastest = Math.max(fastest, (z0 - z1) / STEP);
      slowest = Math.min(slowest, (z0 - z1) / STEP);
      assert(B[0] === 0 && Math.abs(B[1] - (LANE.top + BALL_R)) < 1e-9, 'the ball leaves the boards as it rolls');
    }
    assert(Math.abs(fastest - ROLL_SPEED) < 1e-6 && Math.abs(slowest - ROLL_SPEED) < 1e-6, `the ball rolls at ${slowest.toFixed(3)} to ${fastest.toFixed(3)}, not one speed`);
    assert(ROLL_SPEED > 0.8 && ROLL_SPEED < 1.5, `the ball rolls at ${ROLL_SPEED.toFixed(2)} units a second`);
    ballAt(WHEN.hit, B);
    assert(Math.abs(B[2] - (HEAD_PIN_Z + BALL_R)) < 1e-6, 'the ball is not at the head pin when it is struck');
    // Out of sight: well under the hood, further in than the camera can see past its lip.
    assert(UNDER_HOOD_Z < LANE.hood - 0.3 && UNDER_HOOD_Z > LANE.hoodEnd + BALL_R, 'the ball does not go right under the hood');
    for (let s = WHEN_GONE; s < WHEN.rise; s += 0.1) assert(ballAt(s, B)[1] < -BALL_R, `at ${s.toFixed(1)}s the ball is out in the open with nowhere to be`);
    // Up out of the return's hood, along the rack to its end, and it waits there.
    ballAt(WHEN.rise, B);
    assert(B[1] <= -BALL_R + 1e-6 && Math.abs(B[0] - RETURN.dx) < 1e-6, 'the ball does not come up under the return');
    ballAt(WHEN.onRack, B);
    assert(Math.abs(B[1] - (RETURN.top + BALL_R)) < 1e-6, 'the ball is not on the rack');
    for (const s of [WHEN.rest, WHEN.pick - 0.01]) {
      ballAt(s, B);
      assert(Math.abs(B[2] - RETURN.end) < 1e-3 && Math.abs(B[0] - RETURN.dx) < 1e-6, 'the ball does not wait at the end of the rack');
    }
    // The spare ball at the end of the rack is clear of it.
    assert(SPARE_Z - RETURN.end >= BALL_R * 2, 'the ball comes to rest in the spare ball');
    // Wherever it can be seen it never jumps: the end of the turn joins the start, and the only leaps are out of sight.
    let prev = ballAt(0, B).slice();
    for (let i = 1; i <= steps; i++) {
      const s = (i * STEP) % TURN_SECONDS;
      const now = ballAt(s, B).slice();
      const moved = Math.hypot(now[0] - prev[0], now[1] - prev[1], now[2] - prev[2]);
      const seen = now[1] > -BALL_R * 0.5 && prev[1] > -BALL_R * 0.5;
      // A swing is quick (the arm comes through in half a second); everything else is a roll or a lift.
      const swung = s < WHEN.release + STEP;
      if (seen) assert(moved < (swung ? 0.1 : 0.06), `the ball jumps ${moved.toFixed(2)} at ${s.toFixed(2)}s`);
      prev = now;
    }
  });

  test('ten pins in a triangle go over away from the ball, are drawn back under the hood, and ten more are set, never at once', () => {
    assertEqual(PIN_SPOTS.length, 10, 'how many pins a lane has');
    assertEqual(PIN_SPOTS.map((p) => p[2]).join(''), '0112223333', 'the pins are not racked one, two, three, four');
    assert(PIN_SPOTS[0][0] === 0 && PIN_SPOTS.every((p) => p[1] <= PIN_SPOTS[0][1]), 'the head pin is not the one nearest the bowler');
    for (const [x, z] of PIN_SPOTS) {
      assert(Math.abs(x) + PIN.r <= LANE.half, 'a pin stands in the gutter');
      assert(z - PIN.r > LANE.deck, 'a pin stands off the end of the deck');
    }
    assert(PIN_PITCH.across > PIN.r * 2 && PIN_PITCH.along > PIN.r * 2, 'the pins stand in one another');
    for (let i = 0; i < 10; i++) {
      // Standing until it is struck, the head pin first and each row after the one in front.
      assert(struckAt(i) >= WHEN.hit && struckAt(i) < WHEN.hit + 0.6, `pin ${i} is struck at ${struckAt(i).toFixed(2)}`);
      if (i > 0) assert(struckAt(i) > struckAt(0), `pin ${i} goes over before the head pin`);
      pinAt(struckAt(i) - 0.01, i, P);
      assert(P[2] === 0 && P[4] === 1 && P[0] === PIN_SPOTS[i][0] && P[1] === PIN_SPOTS[i][1], `pin ${i} is not standing on its spot before it is struck`);
      // Over, flat, in the time it takes; back from the ball, and off to its own side.
      pinAt(struckAt(i) + TIP_SECONDS, i, P);
      assert(P[2] === 1, `pin ${i} is not down`);
      assert(Math.sin(P[3]) < 0, `pin ${i} falls toward the bowler`);
      if (PIN_SPOTS[i][0] !== 0) assert(Math.sign(Math.cos(P[3])) === Math.sign(PIN_SPOTS[i][0]), `pin ${i} falls across the ball's path`);
      assert(Math.abs(P[0]) + PIN.r <= LANE.half + 1e-9, `pin ${i} slides into the gutter`);
      // Drawn right under the hood by the time the sweep is home.
      pinAt(WHEN.sweepHome, i, P);
      assert(P[1] < LANE.hood - 0.3, `pin ${i} is left lying at ${P[1].toFixed(2)}`);
      // Set: nothing there, then a pin grown to its size on its spot, standing.
      pinAt(WHEN.setFrom, i, P);
      assert(P[4] === 0 && P[2] === 0, `pin ${i} is there at once`);
      pinAt(WHEN.setTo, i, P);
      assert(P[4] === 1 && P[2] === 0 && P[0] === PIN_SPOTS[i][0] && P[1] === PIN_SPOTS[i][1], `pin ${i} is not set`);
      pinAt(TURN_SECONDS - 0.001, i, P);
      const end = P.slice();
      pinAt(0, i, P);
      assert(end.every((v, k) => k === 3 || Math.abs(v - P[k]) < 1e-9), `pin ${i} changes as the turn comes round`);
      // Nothing about it leaps while it can be seen.
      let prev = pinAt(0, i, P).slice();
      for (let n = 1; n < steps; n++) {
        const s = n * STEP;
        const now = pinAt(s, i, P).slice();
        const hidden = now[1] < LANE.hood - 0.25 || now[4] < 0.02 || prev[4] < 0.02;
        if (!hidden) {
          assert(Math.abs(now[2] - prev[2]) < 0.12, `pin ${i} snaps over at ${s.toFixed(2)}s`);
          assert(Math.abs(now[4] - prev[4]) < 0.12, `pin ${i} pops at ${s.toFixed(2)}s`);
          assert(Math.hypot(now[0] - prev[0], now[1] - prev[1]) < 0.04, `pin ${i} jumps at ${s.toFixed(2)}s`);
        }
        prev = now;
      }
    }
  });

  test('the sweep comes out high over the fallen pins, is let down in front of them and draws them back; the two lanes are half a turn apart', () => {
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
    // It comes out after the last pin is down, and the new pins are set after it has gone home.
    assert(WHEN.sweepOut > Math.max(...PIN_SPOTS.map((_p, i) => struckAt(i))) + TIP_SECONDS, 'the sweep comes out while pins are still falling');
    assert(WHEN.setFrom >= WHEN.sweepHome, 'pins are set under the sweep');
    let prev = sweepZ(0);
    for (let n = 1; n <= steps; n++) {
      const z = sweepZ((n * STEP) % TURN_SECONDS);
      assert(Math.abs(z - prev) < 0.03, 'the sweep jumps');
      prev = z;
    }
    // Half a turn apart: when one lane's pins are struck the other's ball is on its rack.
    assert(Math.abs(turnAt(0, 1) - turnAt(0, -1)) === TURN_SECONDS / 2, 'the lanes are not half a turn apart');
    assert(Math.abs(turnAt(7.3, -1) - 7.3) < 1e-9 && turnAt(-1, -1) >= 0 && turnAt(1e5, 1) < TURN_SECONDS, 'a lane loses its place in the turn');
    assert(TURN_SECONDS >= 15 && TURN_SECONDS <= 24, `a turn takes ${TURN_SECONDS} seconds`);
  });

  test('the kid is big enough to see, whole inside an iPhone 15, swings one arm and hops twice with both arms up', () => {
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
    // On the approach, behind the foul line, with the lane's width to stand in.
    assert(KID_AT.z > LANE.foul + 0.2 && KID_AT.z < LANE.approach - 0.2, 'the kid is not on the approach');
    assert(Math.abs(KID_AT.dx) + (KID.width / 2) * KID_SCALE <= LANE.half + LANE.gutter + 0.12, 'the kid stands off the approach');
    // The ball comes to rest beside the kid, where a hand can reach it.
    assert(Math.abs(RETURN.end - KID_AT.z) < 0.8 && RETURN.dx - KID_AT.dx < KID.arm * KID_SCALE + 0.2, 'the rack is out of the kid\'s reach');
    const { camera } = cameras[0];
    for (const side of [-1, 1]) {
      for (const dx of [-1, 1]) {
        const r = reach(camera, side * (LANE.x + KID_AT.dx) + (dx * KID.width * KID_SCALE) / 2, GROUND + LANE.top + (KID.height + HOP_HIGH) * KID_SCALE, KID_AT.z);
        assert(r.x <= 0.95, `a kid's shoulder is ${(r.x * 100).toFixed(0)}% of the way to the edge of an iPhone 15`);
      }
    }
    // The swing: back, through, let go as the arm comes down the lane, and settled long before the pins go.
    assert(armAt(0.45) < -0.8, 'no backswing');
    assert(armAt(WHEN.release) > 0.7, 'the ball is let go behind the kid');
    for (let s = 3.2; s < WHEN.pick; s += 0.3) assert(armAt(s) === 0, 'the arm is not at rest while the ball is away');
    let prev = armAt(0);
    for (let n = 1; n <= steps; n++) {
      const a = armAt((n * STEP) % TURN_SECONDS);
      assert(Math.abs(a - prev) < 0.2, `the arm snaps at ${(n * STEP).toFixed(2)}s`);
      prev = a;
    }
    // The hops: two, feet on the floor before, between and after, and only once the pins are going over.
    assert(WHEN.hop > WHEN.hit && WHEN.hopEnd < WHEN.sweepDown, 'the kid hops at the wrong time');
    const mid = (WHEN.hop + WHEN.hopEnd) / 2;
    assert(hopAt(WHEN.hop) === 0 && hopAt(WHEN.hopEnd) === 0 && hopAt(mid) < 1e-6 && hopAt(0) === 0 && hopAt(12) === 0, 'the kid is in the air when it should be standing');
    let peaks = 0;
    let top = 0;
    for (let n = 1; n < steps; n++) {
      const a = hopAt((n - 1) * STEP);
      const b = hopAt(n * STEP);
      const c = hopAt((n + 1) * STEP);
      if (b > a && b >= c && b > HOP_HIGH * 0.8) peaks++;
      top = Math.max(top, b);
      assert(Math.abs(b - a) < 0.02, 'the kid leaps');
    }
    assertEqual(peaks, 2, 'how many times the kid hops');
    assert(top > HOP_HIGH * 0.98 && top <= HOP_HIGH && HOP_HIGH * KID_SCALE >= 0.15 && HOP_HIGH * KID_SCALE <= 0.3, `the hop is ${(top * KID_SCALE).toFixed(2)} high`);
    // Both arms go up for it and come down again; they are down while the ball is in the hand.
    assert(cheerAt(mid) === 1 && cheerAt(0) === 0 && cheerAt(WHEN.release) === 0 && cheerAt(WHEN.pick) === 0, 'the arms are up at the wrong time');
    assert(CHEER_UP > 2 && CHEER_UP < 3.1, 'the arms do not go up over the head');
    assert(/arm\.current\.rotation\.x = a \+ \(CHEER_UP - a\) \* cheer/.test(life) && /off\.current\.rotation\.x = CHEER_UP \* cheer/.test(life), 'the arms are not moved by the swing and the cheer');
    assert(/root\.current\.position\.y = GROUND \+ LANE\.top \+ hopAt\(s\) \* KID_SCALE/.test(life), 'the kid does not hop');
    assert(/scale=\{\[side \* KID_SCALE, KID_SCALE, KID_SCALE\]\}/.test(life), 'the kid is not the size the sums are done with, or the left one is not the mirror of the right');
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
