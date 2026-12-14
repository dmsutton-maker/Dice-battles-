import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  airHockeyParts, ALL_BAYS, AMBER, AQUA, BAYS_LONG, BAYS_SHORT, cabinetParts, CABINETS, changeMachineParts, CRANE, craneParts, FINGER_SWING, GLOBE, gumballParts,
  lampsOf, LILAC, marqueeOf, PINK, pinballParts, PLAYED_KIND, plushParts, popcornBoxParts, postCupParts, postStickParts, SCREEN_LOOKS, screenOf, SHAPE, ROLLER,
  rollerParts, snackCounterParts, SOFT, standCabinetParts, standScreen, stoolParts, STRIPE, stripeGeometry, ticketMachineParts, ticketParts, tokenParts, TRIMS, unitOf,
  aisleParts, propSeed, screenParts, standingParts,
} from '../src/arena/arcadeBoard';
import { armParts, HAND, kidParts, malletParts, OUTFITS, puckParts, SHOULDER, TAP_SWING } from '../src/arena/arcadeLife';
import { PIT_MODES } from '../src/arena/pitShader';
import {
  CLAW, CLAW_HOME, CLAW_SECONDS, CLAW_SPOTS, clawDown, clawGrip, clawOut, clawSpot, GROUND, HEAP_OUT, HOCKEY, HOCKEY_KID, KID, KID_SCALE, lampAt, LAMPS, LANE_POINTS,
  MALLET_IN, MALLET_R, malletX, PLAY_KID, PLAY_SECONDS, PLAYED, popAt, popHeight, POPS, popSize, PUCK_REACH, puckX, puckZ, SCREEN_KINDS, rollerAt, ROLLER_SECONDS, rollerSize, SNACKS, SPRITE,
  spriteAt, SPRITES, STEP_SECONDS, stickAt, STRIP_X, tapAt, TICKET_LENGTH, TICKET_SECONDS, ticketAt, ticketFall, ticketOut, TICKETS, TICKETS_AT, ticketSize,
} from '../src/arena/arcadePlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Arcade's own tests (a coin-shop battlefield, 14 Dec 2026), from the
  season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'arcade',
  name: 'Arcade',
  structure: 'cabinetRow',
  jail: 'prizeCounter',
  mound: 'pushButton',
  pit: 'tokenChute',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'token chute', mound: 'giant button', sink: 'Clink! A dice dropped down the token chute!' },
  blurb: 'A claw machine, air hockey and popcorn.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/arcadeLife.tsx',
  lifeComponent: 'ArcadeLife',
  /** Where the life is, as world points to project through the game's camera (arcadePlace.ts). */
  lane: LANE_POINTS.map(([x, z, h]) => [x, z, h] as [number, number, number]),
} as const;

const BOARD_FILE = 'src/arena/arcadeBoard.tsx';
const OWN_FILES = [WHAT.lifeFile, BOARD_FILE, 'src/arena/arcadePlace.ts'];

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

const inX = TUNING.tray.innerWidth / 2;
const inZ = TUNING.tray.innerDepth / 2;
const outX = inX + TUNING.tray.wallThickness;
const outZ = inZ + TUNING.tray.wallThickness;
const WH = TUNING.tray.wallHeight;
/** The middle of each far corner of the wall. */
const CX = inX + TUNING.tray.wallThickness / 2;
const CZ = inZ + TUNING.tray.wallThickness / 2;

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

  test('what stands in an aisle stands on its one line; the rest is beyond the prize counter', () => {
    /*
      An aisle shows a phone under a unit of carpet. Everything in one
      is small and stands on the line down its middle.
    */
    const props = ARENA_THEMES[id].props;
    for (const p of props) {
      const inStrip = p.z > -5.2 && p.z < 4;
      const onLine = Math.abs(Math.abs(p.x) - STRIP_X) <= 0.12;
      const farBand = p.z <= -8.7 && Math.abs(p.x) <= 2;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      assert((inStrip && onLine) || farBand || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is in nobody's place`);
    }
    // The air hockey, the played cabinet, the ticket machine and the snack counter are where the life expects them.
    const at = (kind: string, side: number) => props.find((p) => p.kind === kind && p.z > -8 && Math.sign(p.x) === side)!;
    const here = (kind: string, side: number, spot: { x: number; z: number }) => {
      const p = at(kind, side);
      assert(p !== undefined && p.x === spot.x && p.z === spot.z && (p.scale ?? 1) === 1, `the ${kind} is not where its life is`);
    };
    here('airHockey', -1, HOCKEY);
    here('playCabinet', 1, PLAYED);
    here('ticketMachine', -1, TICKETS_AT);
    here('snackCounter', 1, SNACKS);
    // Everything the brief asked for is somewhere in the arcade.
    for (const kind of ['airHockey', 'arcadeStools', 'changeMachine', 'snackCounter', 'ticketMachine', 'playCabinet', 'pinballTable']) {
      assert(props.some((p) => p.kind === kind), `no ${kind} anywhere`);
    }
    // Nothing stands where a kid stands, where the strip of tickets lies, or in the lane across the front.
    for (const p of props) {
      if (p.x < -2.9 && p.z > -5.2 && p.kind !== 'airHockey') assert(Math.abs(p.z - HOCKEY_KID.z) > 0.7, `a ${p.kind} stands on the kid at the air hockey`);
      if (p.x > 2.9 && p.z > -5.2 && p.kind !== 'playCabinet') assert(Math.abs(p.z - PLAY_KID.z) > 0.7, `a ${p.kind} stands on the kid at the cabinet`);
      if (p.x < -2.9 && p.z > TICKETS_AT.z) assert(p.z - TICKETS_AT.z > TICKETS_AT.front + HEAP_OUT + 0.4, `a ${p.kind} stands on the tickets`);
      assert(p.z < STRIPE.near - 1.4, `a ${p.kind} stands in the lane across the front`);
    }
  });
});

suite(`${WHAT.name} · the life`, () => {
  const life = code(WHAT.lifeFile);
  const board = code(BOARD_FILE);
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
  /** The biggest change in `f` over one frame at the 20 frames a second the board idles at, across `seconds`. */
  const jump = (f: (t: number) => number, seconds: number) => {
    let worst = 0;
    for (let t = 0; t < seconds; t += 0.05) worst = Math.max(worst, Math.abs(f(t + 0.05) - f(t)));
    return worst;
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
    const ticks = [...life.matchAll(/\(t: number\) => \{[\s\S]*?\n    \},\n/g), ...board.matchAll(/\(t: number\) => \{[\s\S]*?\n    \},\n/g)].map((m) => m[0]);
    assert(ticks.length >= 8, `only ${ticks.length} ticks found in the life`);
    for (const tick of ticks) {
      assert(!/\bnew\b/.test(tick), 'a tick makes something new every frame');
      assert(!/=\s*\[|=\s*\{/.test(tick), 'a tick builds an array or an object every frame');
    }
    // Everything a tick places is put in place before the first frame too.
    assertEqual((life.match(/useLayoutEffect\(/g) ?? []).length, (life.match(/useSceneryTick\(/g) ?? []).length, 'a tick with no first placing');
    assert((board.match(/useLayoutEffect\(/g) ?? []).length >= (board.match(/useSceneryTick\(/g) ?? []).length + 1, 'a tick in the board with no first placing');
  });

  test('every texture it builds goes through the app-wide cache', () => {
    for (const file of OWN_FILES) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('its lane is off the tray, inside an iPhone SE and inside 93 parts in a hundred of an iPhone 15', () => {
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
      // The line let into the carpet goes round the whole arcade: its outer edge too.
      for (const [x, z] of [[STRIPE.x + 0.05, STRIPE.near - STRIPE.corner], [STRIPE.x - STRIPE.corner, STRIPE.near + 0.05], [STRIPE.x + 0.05, 0]]) {
        const r = reach(camera, x, GROUND, z);
        worst = Math.max(worst, r.x, r.y);
      }
      note(`${WHAT.name}, ${label}: the lane reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      // The review of 14 Dec 2026: keep everything inside about 93% of an iPhone 15's frame.
      assert(worst <= (label === 'iPhone 15' ? 0.93 : 1), `${label}: the life reaches ${(worst * 100).toFixed(0)}% of the frame`);
    }
  });

  test('the puck slides at one steady speed, stays on the table and is met by a mallet at each end', () => {
    /*
      The review of 14 Dec 2026: "things that move in a loop should keep
      steady speed and spacing, not bunch at the ends". The puck is on
      two triangle waves: its speed never changes, only its direction.
    */
    let slow = Infinity;
    let fast = 0;
    for (let t = 0; t < 120; t += 0.05) {
      const x = puckX(t);
      const z = puckZ(t);
      assert(Math.abs(x) <= HOCKEY.width / 2 - 0.04 - HOCKEY.puck + 1e-6, `the puck is in the side rail at ${t.toFixed(2)}`);
      assert(Math.abs(z) <= HOCKEY.length / 2 - MALLET_IN - MALLET_R - HOCKEY.puck + 1e-6, `the puck is through a mallet at ${t.toFixed(2)}`);
      // Away from a turn, where a frame straddles a bounce, the step is always the same length.
      const step = Math.hypot(puckX(t + 0.05) - x, puckZ(t + 0.05) - z);
      const turning = Math.abs(Math.abs(x) - PUCK_REACH.x) < 0.012 || Math.abs(Math.abs(z) - PUCK_REACH.z) < 0.012 || Math.abs(Math.abs(puckX(t + 0.05)) - PUCK_REACH.x) < 0.012 || Math.abs(Math.abs(puckZ(t + 0.05)) - PUCK_REACH.z) < 0.012;
      if (!turning) {
        slow = Math.min(slow, step);
        fast = Math.max(fast, step);
      }
      for (const end of [-1, 1]) assert(Math.abs(malletX(t, end)) <= HOCKEY.width / 2 - 0.04 - MALLET_R, 'a mallet is in the rail');
    }
    assert(fast - slow < 1e-6, `the puck's speed changes: ${slow.toFixed(4)} to ${fast.toFixed(4)} a frame`);
    assert(fast > 0.006 && fast < 0.02, `the puck moves ${fast.toFixed(4)} a frame: it crawls, or it is a blur at 20 frames a second`);
    // It reaches both ends of its run and both sides: it does not hang about in the middle.
    let lo = 1;
    let hi = -1;
    for (let t = 0; t < 60; t += 0.05) {
      lo = Math.min(lo, puckZ(t) / PUCK_REACH.z);
      hi = Math.max(hi, puckZ(t) / PUCK_REACH.z);
    }
    assert(lo < -0.98 && hi > 0.98, 'the puck never reaches an end of the table');
    // The kid stands at the near end, clear of the table, and can reach the mallet.
    assert(HOCKEY_KID.z - (HOCKEY.z + HOCKEY.length / 2) > 0.1, 'the kid stands in the table');
    const toMallet = HOCKEY_KID.z - (HOCKEY.z + HOCKEY.length / 2 - MALLET_IN);
    assert(toMallet < (HAND.z + 0.09) * KID_SCALE && toMallet > HAND.z * KID_SCALE * 0.8, `the mallet is ${toMallet.toFixed(2)} from the kid: out of reach, or under their chin`);
    assert(Math.abs((SHOULDER.y + HAND.y) * KID_SCALE - (HOCKEY.top + 0.05)) < 0.08, 'the kid\'s hand is not at the height of the mallet');
  });

  test('the kid at the cabinet taps and works the stick, in bursts, and nothing snaps', () => {
    for (const which of [0, 1]) {
      let top = 0;
      let low = 1;
      for (let t = 0; t < PLAY_SECONDS * 2; t += 0.01) {
        const k = tapAt(t, which);
        assert(k >= 0 && k <= 1.0001, 'a tap goes past the button');
        top = Math.max(top, k);
        low = Math.min(low, k);
      }
      assert(top > 0.95 && low < 0.2, 'a hand never comes down, or never lifts');
    }
    // A burst, then a breath: the hands are still for the last third of every turn.
    for (let t = PLAY_SECONDS * 0.7; t < PLAY_SECONDS; t += 0.05) {
      assert(Math.abs(tapAt(t, 0) - 0.15) < 1e-6 && Math.abs(stickAt(t)) < 0.02, 'the kid never stops');
    }
    assert(jump(stickAt, PLAY_SECONDS * 2) < 0.2, 'the stick snaps from side to side');
    assert(TAP_SWING > 0.15 && TAP_SWING < 0.5, 'a tap is a twitch, or a wave');
    // The kid faces the cabinet, a step from its front, and their hands are over its deck, at its height.
    const front = PLAYED.z + PLAYED.depth / 2;
    assert(PLAY_KID.z - front > KID.back * KID_SCALE && PLAY_KID.z - front < 0.4, 'the kid stands in the cabinet, or across the aisle from it');
    const hands = PLAY_KID.z - HAND.z * KID_SCALE - SHOULDER.z * KID_SCALE;
    assert(hands < front && hands > front - PLAYED.depth * 0.5, `the kid's hands are at ${hands.toFixed(2)}, not over the deck`);
    assert(Math.abs((SHOULDER.y + HAND.y) * KID_SCALE - PLAYED.deck) < 0.07, 'the kid\'s hands are not at the height of the deck');
    assert(/rotation=\{\[0, PI, 0\]\}/.test(life), 'the kids do not face away from the player, toward their machines');
    // The game in front of them is the one that is drawn as being played.
    assert(/PLAYED_KIND/.test(life) && SCREEN_KINDS[PLAYED_KIND] === 'bounce', 'the played cabinet shows another game');
  });

  test('a kid is a cap with a brim, two shoulders and two arms held out, and big enough to see', () => {
    for (const outfit of Object.values(OUTFITS)) {
      const geo = fuse([...kidParts(outfit)]);
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(Math.abs(b.max.y - KID.height) < 0.03, `a kid is ${b.max.y.toFixed(2)} tall before scaling`);
      assert(Math.abs(b.max.x - b.min.x - KID.width) < 0.03, `a kid is ${(b.max.x - b.min.x).toFixed(2)} across the shoulders`);
      assert(-b.min.z <= KID.back + 0.005, 'a kid\'s heels are further back than the place says');
      // The brim is to the front, past the shirt.
      assert(b.max.z > 0.11, 'the cap has no brim');
      assert(geo.getAttribute('position').count < 2500, `a kid is ${geo.getAttribute('position').count} vertices`);
      geo.dispose();
      const arm = fuse(armParts(outfit));
      arm.computeBoundingBox();
      assert(Math.abs(arm.boundingBox!.max.z - (HAND.z + 0.03)) < 0.02, 'a hand is not where the place says');
      arm.dispose();
      // What a kid wears is nobody's face color.
      for (const c of [outfit.cap, outfit.shirt]) {
        for (const [name, face] of Object.entries(FACES)) assert(apart(hex(c), hex(face)) >= 28, `a kid wears ${c}, ${apart(hex(c), hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    assert(OUTFITS.hockey.cap !== OUTFITS.play.cap && OUTFITS.hockey.shirt !== OUTFITS.play.shirt, 'the two kids are dressed alike');
    assert(KID.width * KID_SCALE >= 0.44 && KID.width * KID_SCALE <= 0.6, `a kid is ${(KID.width * KID_SCALE).toFixed(2)} across: a dot, or as wide as the aisle`);
    for (const parts of [malletParts('#c9608f'), puckParts()]) {
      const g = fuse(parts);
      g.computeBoundingBox();
      assert(g.boundingBox!.max.y < 0.1 && g.boundingBox!.min.y > -0.001, 'a mallet or the puck is not a low thing on the table');
      g.dispose();
    }
  });

  test('the games on the screens are six made-up ones, move a step at a time, and stay on their screens', () => {
    assertEqual(SCREEN_KINDS.length, 6, 'how many games there are');
    assertEqual(new Set(SCREEN_KINDS).size, 6, 'two games are the same');
    for (const kind of SCREEN_KINDS) {
      const look = SCREEN_LOOKS[kind];
      // A dark tube, and what is on it bright against it.
      assert(lab(hex(look.bg))[0] < 22, `the ${kind} screen is not dark`);
      for (const hue of look.hues) assert(lab(hex(hue))[0] > 60, `the ${kind} screen draws in the dark`);
      assert(lab(hex(look.dim))[0] > lab(hex(look.bg))[0] + 6 && lab(hex(look.dim))[0] < 45, `what stands still on the ${kind} screen is lost, or as bright as what moves`);
    }
    for (let kind = 0; kind < SCREEN_KINDS.length; kind++) {
      const seen = new Set<string>();
      for (const seed of [0, 7.3, 41, 273.3]) {
        for (let i = 0; i < SPRITES; i++) {
          let moved = 0;
          let last = '';
          for (let t = 0; t < 60; t += 0.05) {
            spriteAt(kind, i, t, seed);
            assert(Math.abs(SPRITE.u) <= 0.44 && SPRITE.v >= 0.08 && SPRITE.v <= 0.93, `a thing on the ${SCREEN_KINDS[kind]} screen is off it: (${SPRITE.u.toFixed(2)}, ${SPRITE.v.toFixed(2)})`);
            assert(SPRITE.s >= 0.05 && SPRITE.s <= 0.18, `a thing on the ${SCREEN_KINDS[kind]} screen is ${SPRITE.s.toFixed(2)} across`);
            assert(SPRITE.hue >= 0 && SPRITE.hue < 3, 'a thing is drawn in a color the screen has not got');
            const now = `${SPRITE.u.toFixed(4)},${SPRITE.v.toFixed(4)},${SPRITE.s.toFixed(4)}`;
            if (now !== last) moved++;
            last = now;
            if (seed === 0 && i === 0) seen.add(now);
          }
          // A step at a time: it holds still between steps (so a frame caught anywhere is a whole picture), and it is never frozen.
          assert(moved <= 60 / STEP_SECONDS + 2, `a thing on the ${SCREEN_KINDS[kind]} screen moves between steps`);
          assert(moved >= 8, `a thing on the ${SCREEN_KINDS[kind]} screen never moves`);
        }
      }
      assert(seen.size >= 4, `the ${SCREEN_KINDS[kind]} game has ${seen.size} places in it`);
    }
    assert(STEP_SECONDS >= 0.3 && STEP_SECONDS <= 0.8, 'the games flicker, or stand still');
    // Nothing here is a game that exists: no bricks to break, no maze, no falling pieces to fit, no bats and ball.
    for (const word of ['paddle', 'brick', 'maze', 'ghost', 'invader', 'tetromino', 'alien', 'pellet']) {
      for (const file of OWN_FILES) assert(!new RegExp(word, 'i').test(code(file)), `${file} has a ${word} in it`);
    }
  });

  test('the lamps run in a soft wave, the claw goes out, down, shuts and comes back, and never jumps', () => {
    assertEqual(LAMPS, 4, 'lamps to a marquee');
    let lit = 0;
    for (let i = 0; i < 4; i++) {
      assert(jump((t) => lampAt(t, i), 12) < 0.1, 'a lamp flashes');
      lit += lampAt(3.3, i);
    }
    // About one in four is bright at any moment, and its neighbors are dimmer: a wave, not a blink.
    assert(lit > 1 && lit < 2, `the lamps are all on, or all off: ${lit.toFixed(2)}`);
    for (const f of [clawOut, clawDown, clawGrip]) {
      assert(jump(f, CLAW_SECONDS * 2) < 0.05, 'the claw jumps');
      for (let t = 0; t < CLAW_SECONDS; t += 0.1) assert(f(t) >= 0 && f(t) <= 1, 'the claw goes past its stops');
    }
    for (let t = 0; t < CLAW_SECONDS; t += 0.05) {
      // It lets itself down only when it has arrived, shuts only when it is down or on its way home, and travels only when it is up.
      if (clawDown(t) > 0.01) assert(clawOut(t) > 0.999, 'the claw goes down on the way');
      if (clawOut(t) > 0.001 && clawOut(t) < 0.999) assert(clawDown(t) < 0.01, 'the claw travels while it is down');
      if (clawGrip(t) > 0.01 && clawOut(t) > 0.999 && clawDown(t) < 0.9 && t < 8) assert(false, 'the claw shuts before it is down');
    }
    assert(clawOut(0) === 0 && clawOut(CLAW_SECONDS - 0.1) === 0 && clawGrip(CLAW_SECONDS - 0.1) === 0, 'the claw does not start and end at home, open');
    // It goes to a different toy each go, and no go's start is a jump from the last one's end (both are at home).
    assertEqual(new Set([0, 1, 2, 3].map((n) => clawSpot(n * CLAW_SECONDS + 1))).size, CLAW_SPOTS.length, 'the claw goes to the same toy every time');
    for (const [x, z] of [...CLAW_SPOTS, CLAW_HOME]) assert(Math.abs(x) <= 1 && Math.abs(z) <= 1, 'the claw is sent outside its rails');
    // It stays inside the glass, and above the toys.
    assert(CLAW.reach + 0.11 < CRANE.half, 'the claw reaches through the glass');
    assert(CLAW.top < CRANE.rail && CLAW.top - CLAW.drop - 0.1 > CRANE.bed, 'the claw hangs above its rails, or goes down through the bed');
    assert(CLAW_SECONDS >= 12, 'the claw is in a hurry');
    assert(FINGER_SWING > 0.4 && FINGER_SWING < 1.1, 'the claw hardly shuts, or folds up');
    // The claw comes back to wait over the chute.
    assert(CLAW_HOME[0] < -0.5 && CLAW_HOME[1] > 0.5, 'the claw does not wait over the chute');
  });

  test('the tickets come out at one pace for ever, and the popcorn hops: nothing appears or goes in a frame', () => {
    // The strip: every ticket a ticket's length behind the one in front, all moving together.
    for (let t = 0; t < TICKET_SECONDS * 3; t += 0.05) {
      for (let i = 1; i < TICKETS; i++) assert(Math.abs(ticketAt(t, i) - ticketAt(t, i - 1) - 1) < 1e-9, 'the tickets bunch');
    }
    assert(Math.abs(ticketAt(TICKET_SECONDS * 0.5, 0) - 0.5) < 1e-9, 'a ticket does not take its own time to come out');
    assert(TICKET_LENGTH / TICKET_SECONDS < 0.12, 'the tickets shoot out');
    // The newest starts inside the slot; the oldest has thinned to nothing by the time it wraps round.
    const end = TICKETS * TICKET_LENGTH;
    assert(ticketSize(end) < 0.001 && ticketSize(end - 0.25) > 0.999, 'the last ticket goes in a frame, or the strip thins all along');
    assert(ticketOut(0) === 0 && ticketFall(0) === 0 && Math.abs(ticketFall(end) - (TICKETS_AT.slot - 0.012)) < 1e-9, 'the strip does not run from the slot to the carpet');
    for (let d = 0; d < end; d += 0.01) {
      assert(ticketOut(d + 0.01) > ticketOut(d) && ticketFall(d + 0.01) >= ticketFall(d), 'the strip doubles back');
      assert(ticketOut(d + 0.01) - ticketOut(d) < 0.0101 && ticketFall(d + 0.01) - ticketFall(d) < 0.02, 'the strip has a break in it');
    }
    assert(Math.abs(HEAP_OUT - ticketOut(end)) < 0.06, 'the heap is not where the strip ends');
    // The popcorn: each kernel swells out of nothing, hops, and is gone as it lands; no two start together.
    assert(popSize(0) === 0 && popSize(1) === 0 && popSize(0.5) === 1, 'a kernel appears or goes at once');
    assert(popHeight(0) === 0 && popHeight(0.4) > 0.1 && popHeight(1) < -0.1, 'a kernel does not hop up and fall into the heap');
    const starts = Array.from({ length: POPS }, (_v, i) => popAt(0, i)).sort();
    for (let i = 1; i < POPS; i++) assert(starts[i] - starts[i - 1] > 0.08, 'two kernels hop together');
    assert(jump((t) => popSize(popAt(t, 0)), 12) < 0.25, 'a kernel pops in');
    // The kettle is over the snack counter's own machine.
    assert(Math.abs(SNACKS.kettleX) < 0.1 && Math.abs(SNACKS.kettleZ) < 0.25 && SNACKS.kettleY > 0.7 && SNACKS.kettleY < 1.0, 'the kettle is not in the popcorn machine');
    // A ball is rolled up each rolling lane at a steady pace, drops into a ring, and the next is a while coming.
    assert(ROLLER_SECONDS >= 8, 'the balls are thrown, not rolled');
    for (const lane of [0, 1]) {
      assert(jump((t) => rollerAt(t, lane), ROLLER_SECONDS * 2) < 0.06, 'a ball jumps');
      assert(jump((t) => rollerSize(t, lane), ROLLER_SECONDS * 2) < 0.2, 'a ball appears or goes in a frame');
      let top = 0;
      for (let t = 0; t < ROLLER_SECONDS; t += 0.05) {
        const k = rollerAt(t, lane);
        assert(k >= 0 && k <= 1, 'a ball leaves its lane');
        top = Math.max(top, k);
        // It is only ever carried back down the lane while it is out of sight in a ring.
        if (rollerAt(t + 0.05, lane) < k - 1e-9) assert(rollerSize(t, lane) < 0.001, 'a ball rolls back down the lane in plain sight');
      }
      assert(top > 0.99, 'a ball never reaches the rings');
    }
    assert(Math.abs(rollerAt(1, 0) - rollerAt(1, 1)) > 0.1, 'the two balls roll in step');
  });
});

suite(`${WHAT.name} · the rows of cabinets`, () => {
  test('the machines go round all four walls, stay on them, and stand under a centimetre proud inside', () => {
    const parts = cabinetParts();
    const whole = fuse(parts.solid);
    const lit = fuse(parts.lit);
    let top = 0;
    const sides = { left: 0, right: 0, far: 0, near: 0 };
    const faces = { left: 0, right: 0, far: 0, near: 0 };
    for (const geo of [whole, lit]) {
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        top = Math.max(top, y);
        assert(Math.abs(x) < outX + 0.1 && Math.abs(z) < outZ + 0.1, 'a piece of a machine is out in the aisle');
        // Nothing hangs over the tray: on an inner face it is under a centimetre proud, at any height.
        assert(Math.abs(x) > inX - 0.0101 || Math.abs(z) > inZ - 0.0101, `a piece of a machine is ${(inX - Math.abs(x)).toFixed(3)} out over the floor`);
        if (y > WH + 0.02) {
          if (x < -inX && Math.abs(z) < inZ) sides.left++;
          else if (x > inX && Math.abs(z) < inZ) sides.right++;
          else if (z < -inZ && Math.abs(x) < inX) sides.far++;
          else if (z > inZ && Math.abs(x) < inX) sides.near++;
        } else if (y < WH - 0.03 && y > 0.2) {
          if (x > -inX - 0.011 && x < -inX + 0.011 && Math.abs(z) < inZ) faces.left++;
          else if (x < inX + 0.011 && x > inX - 0.011 && Math.abs(z) < inZ) faces.right++;
          else if (z > -inZ - 0.011 && z < -inZ + 0.011 && Math.abs(x) < inX) faces.far++;
          else if (z < inZ + 0.011 && z > inZ - 0.011 && Math.abs(x) < inX) faces.near++;
        }
      }
    }
    const count = whole.getAttribute('position').count;
    note(`${WHAT.name}: the cabinets are ${count} vertices in one draw call and ${lit.getAttribute('position').count} of light in a second (on the wall tops: left ${sides.left}, right ${sides.right}, far ${sides.far}, near ${sides.near})`);
    // The review of 14 Dec 2026: keep wall geometry near 47,000 vertices.
    assert(count <= 47000, `the walls are ${count} vertices`);
    assert(count > 12000, 'the walls are bare');
    for (const [side, n] of Object.entries(sides)) assert(n > 1500, `the ${side} wall's top is bare (${n})`);
    // The two long walls are set out alike.
    assert(Math.abs(sides.left - sides.right) < sides.left * 0.05, `the long walls differ: ${sides.left} and ${sides.right}`);
    // Cabinet fronts on the three faces a player sees, and only a plain back on the one nobody does.
    assert(faces.left > 300 && faces.right > 300 && faces.far > 150, `a seen face has nothing on it: ${JSON.stringify(faces)}`);
    assert(faces.near <= 12, `something is drawn on the face nobody sees (${faces.near})`);
    assert(Math.abs(faces.left - faces.right) < faces.left * 0.05, 'the two long walls are painted differently');
    // Low: a hood is a hand and a half above the wall's top, so the far row hides nobody at the prize counter.
    assert(top > WH + SHAPE.marqueeTop - 0.01 && top < WH + 0.42, `the top of the walls is ${top.toFixed(2)}`);
    whole.dispose();
    lit.dispose();
  });

  test('every slab has one big thing on it: a cabinet with its own game, a pinball table, or the rolling lane', () => {
    assert(BAYS_LONG === 10 && BAYS_SHORT === 5, 'the walls are not ten machines and five');
    assertEqual(ALL_BAYS.length, 30, 'how many places there are');
    const long = [ALL_BAYS.filter((b) => b.run === 0), ALL_BAYS.filter((b) => b.run === 1)];
    for (let k = 0; k < BAYS_LONG; k++) {
      // The two long walls match, machine for machine.
      for (const key of ['what', 'kind', 'cab', 'trim'] as const) assertEqual(long[0][k][key], long[1][k][key], `the long walls differ at place ${k}`);
    }
    for (const row of long) {
      assertEqual(row.filter((b) => b.what === 'pinball').length, 2, 'pinball tables on a long wall');
      assertEqual(row.filter((b) => b.what === 'roller').length, 2, 'places the rolling lane takes on a long wall');
      assert(row[ROLLER.first].what === 'roller' && row[ROLLER.first + 1].what === 'roller', 'the rolling lane is not two places side by side');
      const games = row.filter((b) => b.what === 'cabinet');
      assertEqual(games.length, 6, 'cabinets on a long wall');
      // No two cabinets side by side show the same game or are the same color.
      for (let i = 1; i < row.length; i++) {
        if (row[i].what === 'cabinet' && row[i - 1].what === 'cabinet') assert(row[i].kind !== row[i - 1].kind, 'two cabinets side by side show the same game');
        assert(row[i].cab !== row[i - 1].cab, 'two machines side by side are the same color');
      }
      assert(new Set(games.map((b) => b.kind)).size >= 5, 'a long wall has the same few games over and over');
    }
    // The far wall is five cabinets facing the player, five different games on them.
    const far = ALL_BAYS.filter((b) => b.run === 2);
    assert(far.every((b) => b.what === 'cabinet') && new Set(far.map((b) => b.kind)).size === 5, 'the far wall is not five cabinets with five games');
    assertEqual(ALL_BAYS.filter((b) => b.run === 3 && b.what === 'pinball').length, 1, 'pinball tables on the near wall');
    // A screen is leaned back so the camera overhead reads it, and is big enough to: most of its slab.
    for (const bay of ALL_BAYS.filter((b) => b.what === 'cabinet')) {
      const s = screenOf(bay);
      assert(s.n[1] > 0.6 && s.n[1] < 0.93, `a screen is leaned ${Math.acos(s.n[1]).toFixed(2)} from lying flat`);
      // It leans back away from the board: its face is turned toward the middle.
      assert(s.n[0] * s.c[0] + s.n[2] * (Math.abs(s.c[2]) > inZ ? s.c[2] : 0) <= 0.001, 'a screen faces out of the arcade');
      assert(s.w > 0.7 && s.h > 0.25 && unitOf(s) > 0.38, `a screen is ${s.w.toFixed(2)} by ${s.h.toFixed(2)}`);
      const m = marqueeOf(bay);
      assert(m.w > s.w && m.h > 0.07 && m.c[1] > s.c[1], 'the marquee is not a band above the screen');
      const lamps = lampsOf(bay);
      assertEqual(lamps.length, LAMPS, 'lamps on a marquee');
      for (const p of lamps) assert(p[1] > m.c[1] && Math.abs(p[0]) < outX && Math.abs(p[2]) < outZ, 'a lamp is not along the top of its marquee');
    }
    assert(CABINETS.length >= 5 && TRIMS.length >= 4, 'the cabinets are all one color');
  });

  test('the cabinets\' colors are muted, and the trims and lights are nobody\'s face color', () => {
    for (const c of CABINETS) {
      const [l] = lab(hex(c));
      assert(l > 18 && l < 45, `a cabinet is ${c}: black, or bright`);
      for (const [name, face] of Object.entries(FACES)) assert(apart(hex(c), hex(face)) >= 40, `a cabinet is ${apart(hex(c), hex(face)).toFixed(0)} from the ${name} face`);
    }
    for (const c of [...TRIMS, PINK, AQUA, AMBER, LILAC, ...SOFT]) {
      for (const [name, face] of Object.entries(FACES)) assert(apart(hex(c), hex(face)) >= 26, `${c} is ${apart(hex(c), hex(face)).toFixed(0)} from the ${name} face`);
      // Nothing near white: a white edge is the brightest thing on a dark board.
      assert(lab(hex(c))[0] < 93, `${c} is nearly white`);
    }
  });

  test('a pinball table is a playfield with three lit bumpers, two flippers and a back box, and the rolling lane ends in rings', () => {
    const table = pinballParts(1, 0.52, CABINETS[0], TRIMS[0], 3);
    const solid = fuse(table.solid);
    const lit = fuse(table.lit);
    solid.computeBoundingBox();
    const b = solid.boundingBox!;
    assert(b.max.x - b.min.x > 1 && b.max.x - b.min.x < 1.1 && b.max.z - b.min.z < 0.56, 'the table is not a long narrow one');
    // The back box stands at the -x end, the tallest part of the table.
    const pos = solid.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0.2) assert(pos.getX(i) < -0.3, 'the back box is not at the head of the table');
    assert(lit.getAttribute('position').count >= 3 * 24 + 6 + 9, 'the bumpers, the slingshots or the glass are not lit');
    solid.dispose();
    lit.dispose();
    assert(ROLLER.length > 1.6 && ROLLER.length < 1.9, `the rolling lane is ${ROLLER.length.toFixed(2)} long: not two places`);
    const lane = rollerParts(ROLLER.length, 0.45, CABINETS[1], TRIMS[1]);
    const laneGeo = fuse(lane.solid);
    laneGeo.computeBoundingBox();
    assert(laneGeo.boundingBox!.max.x - laneGeo.boundingBox!.min.x > 1.6, 'the rolling lane is as short as a cabinet');
    assert(laneGeo.boundingBox!.max.y < 0.4, 'the rolling lane\'s board is taller than a cabinet');
    assert(ROLLER.rings >= 3 && lane.lit.length >= ROLLER.rings, 'the rolling lane has no rings to roll into');
    laneGeo.dispose();
    for (const part of lane.lit) part.g.dispose();
  });
});

suite(`${WHAT.name} · the corners, the posts and what stands about`, () => {
  test('the claw machine and the gumball machine stand on their corners, and nothing of them is over the tray', () => {
    const pieces: [string, THREE.BufferGeometry, number][] = [['claw machine', fuse(craneParts()), -1], ['gumball machine', fuse(gumballParts()), 1]];
    for (const [name, geo, side] of pieces) {
      const pos = geo.getAttribute('position');
      let top = 0;
      for (let i = 0; i < pos.count; i++) {
        const x = side * CX + pos.getX(i);
        const z = -CZ + pos.getZ(i);
        top = Math.max(top, pos.getY(i));
        // (A corner's slab and what stands on it come a hand over the tray's own corner, as every board's corner piece does, well above any dice.)
        assert(Math.abs(x) > inX - 0.11 || z < -inZ + 0.11, `the ${name} hangs over the floor`);
        // Below the wall's top only the pier's own corner is there, as it is on every board.
        if (Math.abs(x) < inX - 0.07 || z > -inZ + 0.07) assert(Math.abs(x) > inX - 0.02 || z < -inZ + 0.02 || pos.getY(i) > WH - 0.001, `the ${name} comes down into the tray`);
        assert(Math.abs(x) < outX + 0.14 && z > -outZ - 0.14, `the ${name} is off its corner`);
      }
      assert(top > WH + 0.7 && top < WH + 1.3, `the ${name} is ${top.toFixed(2)} tall`);
      assert(pos.count < 16000, `the ${name} is ${pos.count} vertices`);
      geo.dispose();
    }
    const board = code(BOARD_FILE);
    assert(/left \? <ClawMachine \/> : <GumballMachine \/>/.test(board), 'the corners are not the claw machine and the gumball machine');
    // The gumballs are inside the glass.
    assert(GLOBE.r > 0.2 && GLOBE.r < 0.31, 'the globe is a marble, or wider than its corner');
    // A soft toy is a round thing with two ears and two eyes on top: no toy that exists.
    const toy = fuse(plushParts(SOFT[0], 0.12, 1));
    toy.computeBoundingBox();
    assert(toy.boundingBox!.max.y > 0.14 && toy.boundingBox!.max.y < 0.2, 'a soft toy is not a small sitting thing');
    toy.dispose();
  });

  test('what is on the posts lies flat, and what stands about is small enough for its aisle', () => {
    for (const [name, parts] of [['stick', postStickParts()], ['cup of tokens', postCupParts()]] as const) {
      const geo = fuse(parts);
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(b.max.y < 0.24, `the ${name} on its post stands ${b.max.y.toFixed(2)} high`);
      assert(b.max.x - b.min.x <= 0.9 && b.max.z - b.min.z <= 0.9, `the ${name} on its post is over 0.9 across`);
      geo.dispose();
    }
    const stand = standCabinetParts(PLAYED.width, PLAYED.depth, PLAYED.deck, CABINETS[0], TRIMS[0], PLAYED_KIND, 1);
    const table = pinballParts(1, 0.52, CABINETS[0], TRIMS[0], 3);
    for (const part of [...stand.lit, ...table.lit, ...changeMachineParts(1).lit, ...ticketMachineParts(1).lit]) part.g.dispose();
    const props: [string, THREE.BufferGeometry, number, number, number][] = [
      ['air hockey', fuse(airHockeyParts()), HOCKEY.width + 0.02, HOCKEY.length + 0.02, 0.6],
      ['stool', fuse(stoolParts('#b05582', 1)), 0.32, 0.32, 0.45],
      ['change machine', fuse(changeMachineParts(1).solid), 0.56, 0.6, 0.9],
      ['ticket machine', fuse(ticketMachineParts(1).solid), 0.5, 1.2, 0.75],
      ['cabinet', fuse(stand.solid), PLAYED.width + 0.01, PLAYED.depth + 0.04, 1.05],
      ['pinball table', fuse(table.solid), 1.1, 0.56, 0.4],
      ['snack counter', fuse(snackCounterParts(1)), 0.62, 0.92, 1.1],
      ['box of popcorn', fuse(popcornBoxParts(1)), 0.16, 0.16, 0.22],
    ];
    for (const [name, geo, wide, long, tall] of props) {
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(b.max.x - b.min.x <= wide + 0.001, `the ${name} is ${(b.max.x - b.min.x).toFixed(2)} wide`);
      assert(b.max.z - b.min.z <= long + 0.001, `the ${name} is ${(b.max.z - b.min.z).toFixed(2)} long`);
      assert(b.min.y > -0.001 && b.max.y < tall, `the ${name} is in the ground, or ${b.max.y.toFixed(2)} tall`);
      assert(geo.getAttribute('position').count < 9000, `the ${name} is ${geo.getAttribute('position').count} vertices`);
      geo.dispose();
    }
    // The played cabinet's screen is leaned back and faces the player.
    const screen = standScreen(PLAYED.width, PLAYED.depth, PLAYED.deck);
    assert(screen.n[1] > 0.4 && screen.n[2] > 0.5, 'the played cabinet\'s screen does not face the player');
    // A token has a diamond struck in it and a ticket a diamond printed on it: shapes, not numbers.
    for (const [name, g] of [['token', fuse(tokenParts(0.05, 1))], ['ticket', fuse(ticketParts(0.085, 0.055))]] as const) {
      assert(g.getAttribute('position').count >= 6 * 3, `a ${name} is a blank`);
      g.dispose();
    }
  });

  test('the line let into the carpet goes round the whole arcade, flat, down the middle of each aisle', () => {
    const geo = stripeGeometry();
    const pos = geo.getAttribute('position');
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    assert(b.max.y - b.min.y < 0.004 && b.min.y > GROUND && b.max.y < GROUND + 0.02, 'the line is not flat on the carpet');
    assert(Math.abs(STRIPE.x - STRIP_X) < 0.01, 'the line is not down the middle of the aisles');
    assert(b.max.x > STRIP_X + 0.03 && b.max.x < STRIP_X + 0.08 && b.max.z > STRIPE.near && b.min.z < STRIPE.far, 'the line does not go all the way round');
    // It keeps off the tray, the pads and the prize counter.
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      assert(Math.abs(x) > outX + 0.3 || z > outZ + 0.3 || z < -6.9, 'the line runs under the tray or the prize counter');
      assert(z < 5.8, 'the line runs under the pads');
    }
    geo.dispose();
    // Drawn, not lit: a plain material with no blending of light into what is under it.
    const board = code(BOARD_FILE);
    assert(!/AdditiveBlending/.test(board) && !/AdditiveBlending/.test(code(WHAT.lifeFile)), 'something in the arcade is an additive light');
  });
});

suite(`${WHAT.name} · the floor`, () => {
  const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
  const at = (x: number, y: number) => [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
  const sum = (c: number[]) => c[0] + c[1] + c[2];

  test('the carpet is charcoal with a little green in it: dark, even, and a long way from the dice', () => {
    // The carpet between the shapes: the darkest pixels of patches a long way apart.
    const bare = (x0: number, y0: number) => {
      const tones: number[][] = [];
      for (let dy = 0; dy < 12; dy++) for (let dx = 0; dx < 12; dx++) tones.push(at(x0 + dx, y0 + dy));
      tones.sort((a, b) => sum(a) - sum(b));
      // The median of the darker half: carpet, with no line of the pattern in it.
      return tones[Math.floor(tones.length / 4)];
    };
    const spots = [bare(22, 22), bare(70, 22), bare(22, 60), bare(80, 56), bare(18, 100), bare(84, 104)];
    for (const c of spots) {
      assert(c[1] >= c[0] + 4 && c[1] >= c[2] + 2, `the carpet is not green-tinted: ${c}`);
      assert(c[1] - c[0] < 28 && c[1] - c[2] < 24, `the carpet is green, not charcoal: ${c}`);
      assert(sum(c) < 190, `the carpet is not dark: ${c}`);
      assert(sum(c) > 96, `the carpet is black: ${c}`);
      assert(Math.abs(sum(c) - sum(spots[0])) < 20, `the carpet is blotchy: ${c} against ${spots[0]}`);
      assert(apart(c, IVORY) >= 60, `the carpet is only ${apart(c, IVORY).toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) assert(apart(c, hex(face)) >= 45, `the carpet is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
    }
    note(`the carpet is ${apart(spots[0], IVORY).toFixed(0)} from an ivory dice in Lab; nearest face ${Math.min(...Object.values(FACES).map((f) => apart(spots[0], hex(f)))).toFixed(0)}`);
    // It is not the Bowling Alley's plum, the Aquarium's teal or any of the blue greys: neither red nor blue leads.
    const bowling = hex(ARENA_THEMES.bowlingalley.floor.a);
    assert(apart(spots[0], bowling) > 18 && spots[0][1] > spots[0][2], 'the carpet could be the Bowling Alley\'s');
    for (const other of ['aquarium', 'trainstation', 'skatepark', 'bakery'] as const) assert(apart(spots[0], hex(ARENA_THEMES[other].floor.a)) > 14, `the carpet could be the ${other}'s floor`);
  });

  test('the pattern is drawn in thin lines of three muted colors, the same weight everywhere, and none is a face color', () => {
    // Count what is drawn, color by color, in four quarters of the open carpet.
    const quarters = [[20, 20, 54, 54], [58, 20, 92, 54], [20, 60, 30, 124], [82, 60, 92, 124]];
    const drawn: number[] = [];
    const hues = { aqua: 0, amber: 0, pink: 0 };
    const samples: number[][] = [];
    for (const [x0, y0, x1, y1] of quarters) {
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const c = at(x, y);
          if (Math.max(...c) - Math.min(...c) < 50) continue;
          n++;
          samples.push(c);
          if (c[1] > c[0] + 30 && c[2] > c[0] + 20) hues.aqua++;
          else if (c[0] > c[2] + 60 && c[1] > c[2] + 30) hues.amber++;
          else if (c[0] > c[1] + 40 && c[2] > c[1] + 10) hues.pink++;
        }
      }
      drawn.push(n / ((x1 - x0) * (y1 - y0)));
    }
    // Lines, not fills: between a twentieth and a fifth of the carpet is drawn on, and every quarter about alike.
    for (const part of drawn) assert(part > 0.045 && part < 0.2, `the pattern covers ${(part * 100).toFixed(0)}% of a quarter of the carpet`);
    assert(Math.max(...drawn) < Math.min(...drawn) * 1.9, `the pattern is heavier in one place than another: ${drawn.map((d) => d.toFixed(3))}`);
    const total = hues.aqua + hues.amber + hues.pink;
    for (const [name, n] of Object.entries(hues)) assert(n > total * 0.2, `there is hardly any ${name} in the pattern (${n} of ${total})`);
    for (const c of samples) {
      for (const [name, face] of Object.entries(FACES)) assert(apart(c, hex(face)) >= 30, `a line of the pattern (${c}) is ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      // Muted: dimmer than any face color.
      assert(Math.max(...c) < 215, `a line of the pattern is bright: ${c}`);
    }
    // Every other row is set half a place along, like bricks: no line of shapes runs straight up the board.
    const floor = readFileSync('src/arena/groundTexture.ts', 'utf8');
    const painter = floor.slice(floor.indexOf('function arcadeCarpet('), floor.indexOf('const PAINTERS'));
    assert(/\(\(\(row % 2\) \+ 2\) % 2\) \* \(G \/ 2\)/.test(painter), 'the rows are not set half a place along');
    for (const shape of ['zigzag', 'triangle', 'dashes', 'ring']) assert(painter.toLowerCase().includes(shape), `the pattern has no ${shape}`);
    // Nothing on the floor is a disc of light blended over it: the glow is in the picture itself, and faint.
    const glows = [...painter.matchAll(/glowAt\(([a-zA-Z]+) \* (0\.\d+)/g)].map((m) => Number(m[2]));
    assert(glows.length >= 3 && Math.max(...glows) <= 0.5, `the floor glows at ${glows}`);
  });

  test('floor lamps run round the edge, and in the middle is a dark plate with a ring of lamps and a stick with eight arrows', () => {
    // The lamps round the edge: along the near end, a hand apart, in three colors.
    let lamps = 0;
    let wasLamp = false;
    const lampHues = new Set<string>();
    for (let x = 12; x < 100; x++) {
      const c = at(x, 14);
      const lamp = Math.max(...c) > 150;
      if (lamp && !wasLamp) lamps++;
      if (lamp) lampHues.add(c[1] > c[0] ? 'aqua' : c[2] > c[1] ? 'pink' : 'amber');
      wasLamp = lamp;
    }
    assert(lamps >= 15 && lamps <= 21, `${lamps} lamps along the near edge`);
    assertEqual(lampHues.size, 3, 'colors of lamp');
    // The plate: its middle is 56 across and 102 along. Dark metal, a hair blue, where no arrow is.
    const plate = at(56 + 12, 102 + 5);
    assert(sum(plate) < 240 && plate[2] >= plate[0], `no dark plate in the middle: ${plate}`);
    // The ball of the stick, in the middle: pink.
    const ball = at(57, 101);
    assert(ball[0] > ball[1] + 50 && ball[2] > ball[1] + 15, `no pink ball on the stick: ${ball}`);
    // The four long arrows are amber, the four between them are aqua.
    for (const [dx, dy] of [[13, 0], [-13, 0], [0, 13], [0, -13]]) {
      const c = at(56 + dx, 102 + dy);
      assert(c[0] > c[2] + 70 && c[1] > c[2] + 40, `no amber arrow at (${dx}, ${dy}): ${c}`);
    }
    for (const [dx, dy] of [[9, 9], [-9, 9], [9, -9], [-9, -9]]) {
      const c = at(56 + dx, 102 + dy);
      assert(c[1] > c[0] + 40 && c[2] > c[0] + 30, `no aqua arrow at (${dx}, ${dy}): ${c}`);
    }
    // The ring of lamps round it: warm and bright at every sixteenth of a turn, dark between.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = Math.round(56 + Math.cos(a) * 21.7);
      const y = Math.round(102 + Math.sin(a) * 21.7);
      if (y > 127) continue;
      const c = at(x, y);
      assert(sum(c) > 520 && c[0] > c[2], `no lamp at ${i} of 16 round the plate: ${c}`);
      const b = (((i + 0.5) / 16) * Math.PI * 2);
      const bx = Math.round(56 + Math.cos(b) * 21.7);
      const by = Math.round(102 + Math.sin(b) * 21.7);
      if (by <= 127) assert(sum(at(bx, by)) < 160, 'the ring of lamps is one band of light');
    }
  });

  test('outside is the aisles\' carpet, ink blue with wavy ribbons, quiet, and it repeats without a seam', () => {
    const out = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    let seam = 0;
    let bright = 0;
    const mean = [0, 0, 0];
    for (let i = 0; i < 128 * 128; i++) {
      for (let k = 0; k < 3; k++) mean[k] += out[i * 3 + k] / (128 * 128);
      bright = Math.max(bright, out[i * 3] + out[i * 3 + 1] + out[i * 3 + 2]);
    }
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(out[(k * 128) * 3 + c] - out[(k * 128 + 127) * 3 + c]), Math.abs(out[k * 3 + c] - out[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 60, `the aisles have a seam where they repeat (${seam})`);
    // Ink blue: blue leads, and it is dark. Quieter than the board: nothing in it is as bright as a line of the board's pattern.
    assert(mean[2] > mean[0] + 15 && mean[2] > mean[1] + 10 && sum(mean) < 200, `the aisles are not a dark ink blue: ${mean.map(Math.round)}`);
    assert(bright < 400, `something in the aisles' carpet is bright (${bright})`);
    // Its own carpet, not the board's: the board is charcoal with green in it, the aisles are blue.
    const boardTone = hex(theme.floor.a);
    assert(apart(mean, boardTone) > 12, 'the aisles are the board\'s own carpet');
  });
});

suite(`${WHAT.name} · the button, the chute, the counter and the picture`, () => {
  test('the giant button is one glossy color, far from the dice, in a steel collar with a dark foot', () => {
    const bump = buildMound(theme.look.mound);
    assertEqual(bump.group.children.length, 1, 'the button is more than its painted dome');
    const dome = bump.group.children[0] as THREE.Mesh;
    const hue = dome.geometry.getAttribute('color');
    const where = dome.geometry.getAttribute('position');
    let cap = 0;
    let foot = 0;
    let footDark = 0;
    let steel = 0;
    for (let i = 0; i < hue.count; i++) {
      const r = hue.getX(i);
      const g = hue.getY(i);
      const b = hue.getZ(i);
      const out = Math.hypot(where.getX(i), where.getZ(i));
      if (out < 0.6) {
        cap++;
        assert(b > r * 1.2 && g > r * 1.2, 'the cap is not all one aqua');
      }
      if (out > 0.86) {
        foot++;
        if (r + g + b < 0.12) footDark++;
      }
      if (Math.abs(r - g) < 0.07 && Math.abs(g - b) < 0.09 && r > 0.4 && out > 0.7) steel++;
    }
    assert(cap > 3000, 'the button has no cap');
    assert(foot > 100 && footDark > foot * 0.9, `the button has no dark foot: ${footDark} of ${foot}`);
    assert(steel > 200, 'the button has no steel collar');
    const c = hex(theme.look.mound.color);
    for (const [name, face] of Object.entries(FACES)) assert(apart(c, hex(face)) >= 45, `the button is ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
    assert(apart(c, IVORY) >= 40, 'the button is the color of a dice');
    assert(theme.look.mound.roughness <= 0.3, 'the button is not glossy');
    bump.dispose();
  });

  test('the token chute is a real hopper on its own shader mode, with tokens and tickets at its rim', () => {
    const chute = buildPit(theme.look.pit);
    assertEqual(chute.live.length, 1, 'the chute has nothing drawn in it');
    assert(PIT_MODES.tokenChute === 27, 'the chute is not on the shader mode reserved for it');
    assertEqual(Object.values(PIT_MODES).filter((n) => n === PIT_MODES.tokenChute).length, 1, 'two pits share a shader mode');
    assert(/tokenChute: \{ mode: 'tokenChute'/.test(code('src/arena/hazardShapes.ts')), 'the chute is not drawn as a chute');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    const drawn = shader.slice(shader.indexOf('#if MODE == 27'), shader.indexOf('void main() {\n    vec2 p = vWorld.xz'));
    // Four sides followed down as real planes, so the hopper turns with the camera, lit across each side.
    assert((drawn.match(/if \(den < 0\.0 && s < best\)/g) ?? []).length === 4, 'the hopper has not four sloping sides');
    assert(/vec3 n;/.test(drawn) && /dot\(n, l\)/.test(drawn) && /reflect\(rd, n\)/.test(drawn), 'the hopper is not lit as metal');
    for (const word of ['slot', 'Brushed', 'token', 'ticket', 'lip']) assert(drawn.includes(word), `the chute has no ${word}`);
    // One token slides down, and it swells in and shrinks out: it never appears in a frame.
    assert(/fract\(t \* 0\.\d+\)/.test(drawn) && /smoothstep\(0\.0, 0\.07, k\) \* \(1\.0 - smoothstep\(0\.9, 1\.0, k\)\)/.test(drawn), 'no token slides down the chute');
    // Brushed steel: a mid grey, not the brightest thing on the board (the review of 14 Dec 2026).
    const steel = hex(theme.look.pit.surface);
    assert(Math.max(...steel) - Math.min(...steel) < 40 && lab(steel)[0] > 45 && lab(steel)[0] < 72, `the hopper is ${theme.look.pit.surface}: not a mid grey steel`);
    // What lies round it is outside the hole and low.
    let top = 0;
    let pieces = 0;
    const half = 1.0;
    chute.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.hazard?.surface) return;
      pieces++;
      const box = new THREE.Box3().setFromObject(o);
      top = Math.max(top, box.max.y);
      if (!(o instanceof THREE.InstancedMesh)) assert(Math.abs(box.min.x) >= half - 0.001 || Math.abs(box.max.x) >= half - 0.001 || Math.abs(box.min.z) >= half - 0.001 || Math.abs(box.max.z) >= half - 0.001, 'something lies over the hole');
    });
    assert(top > 0.02 && top < 0.12, `what lies round the chute stands ${top.toFixed(2)} high`);
    assert(pieces >= 10, 'the chute is a bare frame');
    chute.dispose();
  });

  test('the prize counter has soft toys on two shelves, lamps that swell and fade and a roll of tickets that turns', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  prizeCounter: {')).slice(0, 9000);
    assert(/k\.in\('roll'/.test(design), 'the counter has no roll of its own to move');
    const speed = /roll\.rotation\.x = t \* (0\.\d+)/.exec(design);
    assert(speed !== null && Number(speed[1]) <= 0.5, 'the roll does not turn, or spins');
    assert(/bulbA\.color\.setRGB/.test(design) && /bulbB\.color\.setRGB/.test(design) && /Math\.sin\(t \* 1\.\d+\)/.test(design), 'the lamps do not swell and fade by turns');
    for (const word of ['shelf', 'plush', 'ticket', 'tokens', 'lamps']) assert(design.includes(word), `the counter has no ${word}`);
    const png = readFileSync('assets/arenas/arcade.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/arcade: require\('\.\.\/\.\.\/assets\/arenas\/arcade\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere in the arcade: what is shown is shapes', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // Nothing is named for a game, a maker or a character that exists.
    const all = OWN_FILES.map((f) => readFileSync(f, 'utf8')).join('\n').toLowerCase();
    for (const name of ['pac-man', 'pacman', 'mario', 'sonic', 'tetris', 'pong', 'galaga', 'zelda', 'atari', 'nintendo', 'sega', 'namco', 'kong', 'frogger', 'asteroids', 'skee']) {
      assert(!new RegExp(`\\b${name}\\b`).test(all), `the arcade names "${name}"`);
    }
  });
});

suite('Arcade · what the review of 14 Dec 2026 changed', () => {
  test('everything that stands still in the aisles is one draw call, and its lights ride in the cabinets\' own', () => {
    // Every piece the theme places is built by the board's own file, where the theme puts it.
    const still = theme.props.map((p) => ({ p, parts: standingParts(p) }));
    for (const { p, parts } of still) {
      assert(parts !== null, `nothing draws the ${p.kind} at (${p.x}, ${p.z})`);
      const geo = fuse(parts!.solid);
      for (const part of parts!.lit) part.g.dispose();
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(b.max.x - b.min.x < 1.3 && b.max.z - b.min.z < 1.3 && b.min.y > -0.03, `the ${p.kind} is not a small thing standing on its own origin (${(b.max.x - b.min.x).toFixed(2)} by ${(b.max.z - b.min.z).toFixed(2)}, foot ${b.min.y.toFixed(3)})`);
      geo.dispose();
    }
    const aisles = aisleParts();
    assertEqual(aisles.solid.length, theme.props.length, 'pieces standing about');
    // Each is set down where the theme says, on the carpet (a hand below the tray's zero), at the theme's own scale.
    aisles.solid.forEach((part, i) => {
      const p = theme.props[i];
      part.g.computeBoundingBox();
      const b = part.g.boundingBox!;
      assert(Math.abs((b.min.x + b.max.x) / 2 - p.x) < 0.3 && Math.abs((b.min.z + b.max.z) / 2 - p.z) < 0.45, `the ${p.kind} is not where the theme puts it`);
      assert(Math.abs(b.min.y - GROUND * (p.scale ?? 1)) < 0.03, `the ${p.kind} at (${p.x}, ${p.z}) floats, or is sunk: its foot is at ${b.min.y.toFixed(3)}`);
      assert(Math.abs(b.min.x) > outX - 0.02 || b.max.z < -outZ, `the ${p.kind} at (${p.x}, ${p.z}) is over the tray`);
    });
    const lit = aisles.lit.length;
    assert(lit >= 8, `only ${lit} of the machines standing about are lit`);
    const whole = fuse(aisles.solid);
    const glow = fuse(aisles.lit);
    note(`Arcade: what stands in the aisles is ${whole.getAttribute('position').count} vertices in one draw call, and ${glow.getAttribute('position').count} of light in the cabinets' own`);
    assert(whole.getAttribute('position').count < 60000, 'the aisles are too heavy');
    whole.dispose();
    glow.dispose();
    // The same number sets one piece apart from the next here as in ThemedArena.tsx, and the same two rules say which cabinet is played and which table lies across.
    const arena = code('src/arena/ThemedArena.tsx');
    assert(arena.includes("case 'playCabinet': return <PlayCabinet seed={p.x * 13 + p.z * 7} played={p.z > -8} />;"), 'ThemedArena.tsx mounts the cabinets differently');
    assertEqual(propSeed({ x: 2, z: 3 }), 2 * 13 + 3 * 7, 'the seed of a piece');
    // Nothing draws a piece a second time: the components the theme mounts are empty (the snack counter keeps its glass).
    const board = code(BOARD_FILE);
    for (const name of ['AirHockey', 'ArcadeStools', 'ChangeMachine', 'TicketMachine', 'PlayCabinet', 'PinballTable']) {
      const at = board.indexOf(`export function ${name}(`);
      assert(at >= 0 && /^[^{]*\{[^{}]*\}\) \{\s*return null;\s*\}|^[^{]*\(\) \{\s*return null;\s*\}/.test(board.slice(at, at + 200)), `${name} draws itself as well`);
    }
    assert(/<Fused geo=\{stock\}/.test(board) && /fuse\(\[\.\.\.parts\.lit, \.\.\.aisles\.lit\]\)/.test(board), 'the aisles are not drawn with the cabinets');
  });

  test('no door is a face and no screen is a shooting game', () => {
    const board = code(BOARD_FILE);
    // One lit slot to a coin door, at one side of it: never a row of them, never a pair.
    assert(!/for \([^)]*\) lit\.push\(\{ g: card\(0\.0\d+, 0\.0\d+\), p: F\(/.test(board), 'a cabinet front has a row of lit slots');
    assert(!/for \(const s of \[-1, 1\]\) lit\.push\(\{ g: card\(/.test(board), 'a cabinet front has a pair of lit slots');
    assert(/lit\.push\(\{ g: card\(0\.034, 0\.13\), p: F\(-W \* 0\.11,/.test(board), 'the coin door has no slot at one side');
    // Nothing that stands still on any screen is a pointed thing at the foot of it with the rest above.
    const panel = screenOf(ALL_BAYS.find((bay) => bay.what === 'cabinet')!);
    for (let kind = 0; kind < SCREEN_KINDS.length; kind++) {
      const parts = screenParts(panel, kind, 7.3);
      if (SCREEN_KINDS[kind] !== 'road') assert(parts.every((part) => part.g.getAttribute('position').count !== 3), `the ${SCREEN_KINDS[kind]} screen has a triangle standing on it`);
      for (const part of parts) part.g.dispose();
    }
  });

  test('the chute is drawn in the shader\'s ordinary branch shape: one color, written once', () => {
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    const main = shader.slice(shader.indexOf('void main() {\n    vec2 p = vWorld.xz'), shader.indexOf('/** How far below the floor'));
    assert(!/return;/.test(main), 'the shader leaves main early');
    assertEqual((main.match(/gl_FragColor = /g) ?? []).length, 1, 'how many times the color is written');
    assertEqual((main.match(/#include <tonemapping_fragment>/g) ?? []).length, 1, 'how many times the tone is mapped');
    assert(/#if MODE == 27\s*\/\/[^\n]*\n\s*col = hopper\(p, rd, t\);\s*#else/.test(main), 'the chute is not a branch of main');
  });
});
