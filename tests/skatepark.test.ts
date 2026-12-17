import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  BAYS_LONG, BAYS_SHORT, FAR_THINGS, kickerParts, LONG_THINGS, NEAR_THINGS, packParts, padsParts, SLAB_FINISH, SNEAKER_SCALE, benchParts, bikeRackParts, boardParts, boomboxParts, coneRowParts, COPING_R, CURVE_SHADES, DECK_THINGS, FLAG, fountainParts,
  grindLedgeParts, helmetParts, lampParts, miniRampParts, MURAL_SHAPES, PAINTS, parkTreeParts, pipeParts, postBoardParts, postHelmetParts, RAIL_Y,
  rampProfile, SNEAKERS_AT, vertDeckParts, WIRE,
} from '../src/arena/skateparkBoard';
import {
  DECK_TOP, DOG_FACING, dogBodyParts, dogHeadParts, FOOT_OUT, FOOT_SIDE, HIP, kickLegParts, KICK_SWING, KITS, noteParts, SCOOT_WHEEL_WIDE, scooterParts, skaterParts, SLIDE_TURN, WAIT_SCALE,
} from '../src/arena/skateparkLife';
import { PIT_MODES } from '../src/arena/pitShader';
import {
  BOARD, BOOMBOX, COPING, DOG, dogLook, flagAt, GRIND_DRAG, GRIND_REACH, GRIND_SECONDS, GRIND_STOP, goingAt, grindAt, grindHeight, grindSpeed, GROUND, HOP, hopAt, KID,
  KID_SCALE, kickAt, LANE_POINTS, LEDGE, NOTE_RISE, NOTE_SECONDS, noteAt, NOTES, noteSize, PACE_STEPS, paceAt, paceTable, RAIL, RAMP, RAMP_HALF, RAMP_LIP,
  RAMP_REACH, RAMP_ROLL, RAMP_SECONDS, RAMP_SKIN, RAMP_STALL, RAMP_TOP, rampAt, rampHeight, rampPitch, rampRide, rampSpeed, ROCK_TIP, rockAt, rockLift, ROLL_Y,
  SCOOT, scootAt, scootHeading, SLIDE_Y, STRIP_X, surgeAt, thereAndBack, turnedAcross, turnPace, VERT, wagAt,
} from '../src/arena/skateparkPlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { RETREAT_Z } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  The Skate Park's own tests (a coin-shop battlefield, 14 Dec 2026), from
  the season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'skatepark',
  name: 'Skate Park',
  structure: 'quarterPipe',
  jail: 'skateHut',
  mound: 'pumpBump',
  pit: 'miniBowl',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'mini bowl', mound: 'pump bump', sink: 'Whoa! A dice dropped into the bowl!' },
  blurb: 'Ramps, rails, a scooter and a watchful dog.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/skateparkLife.tsx',
  lifeComponent: 'SkateparkLife',
  /** Where the life is, as world points to project through the game's camera (skateparkPlace.ts). */
  lane: LANE_POINTS.map(([x, z, h]) => [x, z, h] as [number, number, number]),
} as const;

const OWN_FILES = [WHAT.lifeFile, 'src/arena/skateparkBoard.tsx', 'src/arena/skateparkPlace.ts'];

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

  test('what stands in a strip stands on its one line, clear of the wall; the rest is beyond the hut', () => {
    /*
      A strip shows a phone under a unit of ground. Everything in one is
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
    // The ramp, the ledge and the boombox are where the skaters and the notes expect them.
    const at = (kind: string) => props.find((p) => p.kind === kind)!;
    assert(at('miniRamp').x === RAMP.x && at('miniRamp').z === RAMP.z && (at('miniRamp').scale ?? 1) === 1, 'the mini ramp is not under its skater');
    assert(at('grindLedge').x === LEDGE.x && at('grindLedge').z === LEDGE.z && (at('grindLedge').scale ?? 1) === 1, 'the ledge is not under its skater');
    assert(at('boombox').x === BOOMBOX.x && at('boombox').z === BOOMBOX.z && (at('boombox').scale ?? 1) === 1, 'the boombox is not under its notes');
    // Everything the brief asked for is somewhere in the park.
    for (const kind of ['skateBench', 'drinkFountain', 'bikeRack', 'parkTree', 'coneRow', 'boombox']) {
      assert(props.some((p) => p.kind === kind), `no ${kind} anywhere`);
    }
    // Nothing stands where somebody rides or sits: the ramp and the ledge have their whole run to themselves,
    // the dog has its place, and the path across the front is clear from side to side.
    for (const p of props) {
      if (p.kind !== 'miniRamp' && p.x < -2.9 && p.z > -5.2) assert(Math.abs(p.z - RAMP.z) > RAMP_HALF + 0.45, `a ${p.kind} stands in the mini ramp`);
      if (p.kind !== 'grindLedge' && p.x > 2.9 && p.z > -5.2) assert(Math.abs(p.z - LEDGE.z) > GRIND_REACH + 0.45, `a ${p.kind} stands in the grinding skater's run`);
      if (p.x < -2.9) assert(Math.abs(p.z - DOG.z) > 0.9, `a ${p.kind} stands on the dog`);
      assert(p.z < SCOOT.z - 1.2, `a ${p.kind} stands on the path across the front`);
    }
  });
});

suite(`${WHAT.name} · the life`, () => {
  const life = code(WHAT.lifeFile);
  const board = code('src/arena/skateparkBoard.tsx');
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
  /** How fast `f` is changing at `t`, a second. */
  const speed = (f: (t: number) => number, t: number) => Math.abs(f(t + 0.005) - f(t - 0.005)) / 0.01;
  /** Every corner of a fused piece. */
  const corners = (g: THREE.BufferGeometry) => {
    const at = g.getAttribute('position');
    const out: [number, number, number][] = [];
    for (let i = 0; i < at.count; i++) out.push([at.getX(i), at.getY(i), at.getZ(i)]);
    return out;
  };
  /** A board lying along z, the way a skater's does (boardParts lies along x). */
  const lying = (parts: ReturnType<typeof boardParts>) => {
    const g = fuse(parts);
    g.rotateY(Math.PI / 2);
    return g;
  };
  /**
   * The underside of a board lying along z, before scaling, as points
   * close enough together that nothing as thin as the rail gets between
   * them: the whole underside of the deck, round ends and all, and all
   * round each of the four wheels. [x, y, z, 1 for a wheel].
   */
  const boardUnder = () => {
    const pts: [number, number, number, number][] = [];
    const straight = BOARD.half - BOARD.wide;
    for (let z = -BOARD.half; z <= BOARD.half + 1e-9; z += 0.005) {
      for (let x = -BOARD.wide; x <= BOARD.wide + 1e-9; x += 0.005) {
        if (Math.abs(z) <= straight || Math.hypot(Math.abs(z) - straight, x) <= BOARD.wide) pts.push([x, BOARD.under, z, 0]);
      }
    }
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        for (let a = 0; a < 48; a++) {
          const k = (a / 48) * Math.PI * 2;
          for (const w of [-1, 0, 1]) pts.push([sx * BOARD.wheelOut + w * BOARD.wheelWide, BOARD.wheel - BOARD.wheel * Math.cos(k), sz * BOARD.axle + BOARD.wheel * Math.sin(k), 1]);
        }
      }
    }
    return pts;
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
    const ticks = [...life.matchAll(/\(t: number\) => \{[\s\S]*?\n    \},\n/g), ...code('src/arena/skateparkBoard.tsx').matchAll(/\(t: number\) => \{[\s\S]*?\n    \},\n/g)].map((m) => m[0]);
    assert(ticks.length >= 8, `only ${ticks.length} ticks found in the life`);
    for (const tick of ticks) {
      assert(!/\bnew\b/.test(tick), 'a tick makes something new every frame');
      assert(!/=\s*\[|=\s*\{/.test(tick), 'a tick builds an array or an object every frame');
    }
    // Everything a tick places is put in place before the first frame too.
    assertEqual((life.match(/useLayoutEffect\(/g) ?? []).length, (life.match(/useSceneryTick\(/g) ?? []).length, 'a tick with no first placing');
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
      note(`${WHAT.name}, ${label}: the lane reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      // The review of 14 Dec 2026: keep everything inside about 93% of an iPhone 15's frame.
      assert(worst <= (label === 'iPhone 15' ? 0.93 : 1), `${label}: the life reaches ${(worst * 100).toFixed(0)}% of the frame`);
    }
  });

  test('a board is the board the riding is worked out with', () => {
    const g = lying(boardParts(PAINTS[0], 3));
    g.computeBoundingBox();
    const b = g.boundingBox!;
    assert(Math.abs(b.min.y) < 1e-6, 'a board does not stand on its wheels');
    assert(Math.abs(b.max.z - BOARD.half) < 1e-6 && Math.abs(b.min.z + BOARD.half) < 1e-6, 'a board is not as long as BOARD says');
    assert(Math.abs(b.max.x - (BOARD.wheelOut + BOARD.wheelWide)) < 1e-6, 'the wheels are not where BOARD says');
    // Nothing of a board is lower than what the riding measures: its wheels, and the underside of its deck between them.
    for (const [x, y, z] of corners(g)) {
      // Whatever is lower than the underside of the deck is a wheel, and inside the wheel BOARD describes.
      if (y < BOARD.under - 1e-6) {
        assert(Math.abs(Math.abs(x) - BOARD.wheelOut) <= BOARD.wheelWide + 1e-6, 'a wheel is not where BOARD says');
        assert(Math.hypot(Math.abs(z) - BOARD.axle, y - BOARD.wheel) <= BOARD.wheel + 1e-6, 'a wheel is bigger than BOARD says');
      } else if (Math.abs(x) > BOARD.wide + 1e-6) {
        assert(Math.abs(Math.abs(z) - BOARD.axle) <= BOARD.wheel + 1e-6, `the deck is wider than BOARD says at ${z.toFixed(3)}`);
      }
    }
    g.dispose();
    assert(KID.board === BOARD.half * 2, 'the board the lane is measured with is another length');
  });

  test('nobody goes at one speed, no two at the same pace, and no two keep step (David, 15 Dec 2026)', () => {
    /*
      "The skaters should be each of different speeds and go faster and
      slower depending on where they are on their equipment."
    */
    const riders = [
      { who: 'ramp skater', at: rampAt, seconds: RAMP_SECONDS, reach: RAMP_REACH },
      { who: 'ledge skater', at: grindAt, seconds: GRIND_SECONDS, reach: GRIND_REACH },
      { who: 'scooter', at: scootAt, seconds: SCOOT.seconds, reach: SCOOT.reach },
    ];
    const pace: number[] = [];
    for (const { who, at, seconds, reach } of riders) {
      // There and back in exactly its own time, end to end, with no jump and no standing about.
      let lo = 9;
      let hi = -9;
      let outer = 0;
      let still = 0;
      let n = 0;
      let slowest = 9;
      let fastest = 0;
      for (let t = 0; t < seconds; t += 0.005) {
        const s = at(t);
        lo = Math.min(lo, s);
        hi = Math.max(hi, s);
        const v = speed(at, t);
        if (Math.abs(s) > reach * 0.9) outer++;
        if (v < 0.04) still++;
        // Away from the ends, where nobody is turning: how uneven the pace is.
        if (Math.abs(s) < reach * 0.8) {
          slowest = Math.min(slowest, v);
          fastest = Math.max(fastest, v);
        }
        n++;
        assert(Math.abs(at(t + seconds) - s) < 1e-6, `the ${who} does not come round in its own time`);
      }
      assert(Math.abs(hi - reach) < 0.002 && Math.abs(lo + reach) < 0.002, `the ${who} goes from ${lo.toFixed(2)} to ${hi.toFixed(2)}, not its whole run`);
      assert(jump(at, seconds) < 0.12, `the ${who} jumps`);
      // A turn, or a stall at the top of the ramp, is a moment: nobody stands still for long, or hangs about at an end
      // (the review of 14 Dec 2026 stands: a plain sine spends 29 parts in a hundred of its time in the outer tenth).
      assert((still * 0.005) / 2 < 0.5, `the ${who} stands still for ${((still * 0.005) / 2).toFixed(2)} s at each end`);
      assert(outer / n < 0.27, `the ${who} spends ${((outer / n) * 100).toFixed(0)}% of its time in the outer tenth of its run`);
      // Never one speed, even well away from the ends.
      assert(fastest > slowest * 1.25, `the ${who} keeps one speed: ${slowest.toFixed(2)} to ${fastest.toFixed(2)} away from its ends`);
      pace.push((reach * 4) / seconds);
      note(`${WHAT.name}: the ${who} averages ${((reach * 4) / seconds).toFixed(2)} a second, ${slowest.toFixed(2)} to ${fastest.toFixed(2)} away from its ends, ${((outer / n) * 100).toFixed(0)}% of its time in the outer tenth`);
    }
    for (let i = 0; i < riders.length; i++) {
      for (let j = i + 1; j < riders.length; j++) {
        const [slow, fast] = pace[i] < pace[j] ? [pace[i], pace[j]] : [pace[j], pace[i]];
        assert(fast > slow * 1.15, `the ${riders[i].who} and the ${riders[j].who} go at the same pace`);
        // Never in step: no two times are the same, or as 1 to 2, 1 to 3 or 2 to 3.
        const ratio = Math.max(riders[i].seconds, riders[j].seconds) / Math.min(riders[i].seconds, riders[j].seconds);
        for (const simple of [1, 1.5, 2, 3]) assert(Math.abs(ratio / simple - 1) > 0.04, `the ${riders[i].who} and the ${riders[j].who} keep step (${ratio.toFixed(2)} to 1)`);
      }
    }

    // The ramp: speed from height. Quickest through the flat, slower the higher the board, all but still at the top.
    let last = 9;
    for (let c = 0; c <= RAMP_REACH + 1e-9; c += RAMP_REACH / 40) {
      const v = rampSpeed(c);
      assert(v <= last + 1e-9, `the ramp skater speeds up on the way up, at ${c.toFixed(2)}`);
      assert(Math.abs(v - rampSpeed(-c)) < 1e-9, 'the two curves are ridden differently');
      last = v;
    }
    assert(rampSpeed(0) === 1 && Math.abs(rampSpeed(RAMP_REACH) - RAMP_STALL) < 1e-6 && RAMP_STALL < 0.15, 'the ramp skater does not stall at the top of the curve');
    const through = speed(rampAt, 0);
    for (let t = 0; t < RAMP_SECONDS; t += 0.01) {
      const v = speed(rampAt, t);
      assert(v <= through * 1.02, 'the ramp skater is quicker somewhere than through the flat');
      // What the clock shows is what the height says, away from the very top (where a step of the clock spans the turn).
      const c = rampAt(t);
      if (Math.abs(c) < RAMP_REACH * 0.97) assert(Math.abs(v / through - rampSpeed(c)) < 0.06, `the ramp skater's speed at ${c.toFixed(2)} is not the speed its height gives`);
    }
    assert(speed(rampAt, RAMP_SECONDS / 4) < through * 0.12, 'the ramp skater does not slow to a stall at the top');

    // The ledge: in fast, slower and slower along the rail, away at what is left. Both ways.
    for (const [from, going] of [[0, 1], [GRIND_SECONDS / 2, -1]] as const) {
      let on = 0;
      let off = 0;
      let before = 9;
      for (let t = from - GRIND_SECONDS / 4; t < from + GRIND_SECONDS / 4; t += 0.005) {
        const x = grindAt(t) * going;
        const v = speed(grindAt, t);
        if (Math.abs(x) < LEDGE.length / 2 - HOP.in) {
          assert(v <= before + 1e-4, 'the skater speeds up along the rail');
          before = v;
          if (!on) on = v;
          off = v;
        }
      }
      assert(on > 0 && off < on * 0.8 && off > on * 0.4, `the rail slows the skater from ${on.toFixed(2)} to ${off.toFixed(2)}`);
    }
    assert(GRIND_DRAG > 0.4 && GRIND_DRAG < 0.8, 'the rail does not drag, or stops the skater dead');
    assert(Math.abs(grindSpeed(-LEDGE.length / 2 - 0.2) - 1) < 1e-6 && Math.abs(grindSpeed(LEDGE.length / 2 + 0.2) - GRIND_DRAG) < 1e-6, 'the skater does not ride in fast and away slower');

    // The scooter: a surge with each push, easing until the next; SCOOT.pushes of them a crossing, none in a turn.
    let surges = 0;
    let troughs = 0;
    let top = 0;
    for (let t = -SCOOT.seconds / 4; t < SCOOT.seconds / 4; t += 0.01) top = Math.max(top, speed(scootAt, t));
    // A surge takes the scooter up through three quarters of its top speed, and the easing after it back down through.
    for (let t = -SCOOT.seconds / 4 + 0.02; t < SCOOT.seconds / 4 - 0.02; t += 0.01) {
      const a = speed(scootAt, t) / top;
      const b = speed(scootAt, t + 0.01) / top;
      if (a < 0.75 && b >= 0.75) surges++;
      if (a >= 0.75 && b < 0.75) troughs++;
    }
    assertEqual(surges, SCOOT.pushes, 'the scooter does not surge once with each push');
    assertEqual(troughs, SCOOT.pushes, 'the scooter does not ease after each push');
    assert(SCOOT.glide > 0.3 && SCOOT.glide < 0.8 && SCOOT.pushes >= 3 && SCOOT.pushes <= 6, 'the pushes are too feeble, too fierce, too few or too many');
    for (let q = 0; q < 1; q += 0.01) assert(surgeAt(q) >= 0 && surgeAt(q) <= 1 && Math.abs(surgeAt(q + 0.01) - surgeAt(q)) < 0.08, 'a surge is not a swell and an easing');
    assert(surgeAt(0) === 0 && surgeAt(SCOOT.shove) === 1 && surgeAt(0.999) < 0.01 && SCOOT.shove > 0.2 && SCOOT.shove < 0.5, 'a surge does not peak as the foot leaves the ground');
    // The surge is the push: while the foot swings back the scooter is gathering speed.
    let pushing = 0;
    let gathering = 0;
    for (let t = -SCOOT.seconds / 4 + 0.3; t < SCOOT.seconds / 4 - 0.3; t += 0.01) {
      if (kickAt(t + 0.01) > kickAt(t) + 1e-6 && kickAt(t) > 0.05 && kickAt(t) < 0.9) {
        pushing++;
        // (Measured over a few steps of the written-down run: between two of its steps the pace is one number.)
        if (Math.abs(scootAt(t + 0.07) - scootAt(t)) > Math.abs(scootAt(t) - scootAt(t - 0.07))) gathering++;
      }
    }
    assert(pushing > 20 && gathering > pushing * 0.9, `the scooter gathers speed in only ${gathering} of ${pushing} moments of pushing`);

    // Written down once and read on the tick: a table, not a sum done every frame.
    assert(PACE_STEPS >= 128, 'a run is written down too coarsely to be smooth');
    const steady = paceTable(() => 1);
    for (const k of [0, 0.13, 0.5, 0.77, 1]) assert(Math.abs(paceAt(steady, k) - k) < 1e-4, 'a steady pace is not written down as one');
    const hurried = paceTable((p) => 1 + p);
    assert(paceAt(hurried, 0.5) < 0.5 && paceAt(hurried, 0) === 0 && paceAt(hurried, 1) === 1, 'a pace that quickens is not behind at half time');
    assert(thereAndBack(steady, 0, 8) === 0 && goingAt(0, 8) === 1 && Math.abs(thereAndBack(steady, 2, 8) - 1) < 1e-6 && goingAt(3, 8) === -1 && Math.abs(thereAndBack(steady, 6, 8) + 1) < 1e-6, 'there and back is not there and back');
    for (const d of [0, 0.1, 0.3, 1]) assert(turnPace(d, 0.3) > 0 && turnPace(d, 0.3) <= 1, 'a turn stops dead, or hurries');
    const place = code('src/arena/skateparkPlace.ts');
    assert(/const RAMP_PACE = paceTable\(/.test(place) && /const GRIND_PACE = paceTable\(/.test(place) && /const SCOOT_PACE = paceTable\(/.test(place), 'a pace is not written down once, when the file loads');
  });

  test('the kid on the mini ramp rides ON it: four wheels on the wood all the way, nothing in it, never to the lip', () => {
    // The ramp is a real half pipe: flat in the middle, a curve up at each end, a deck.
    assert(rampHeight(0) === 0 && rampHeight(RAMP.flat) === 0, 'the ramp has no flat');
    assert(Math.abs(rampHeight(RAMP_LIP) - RAMP.deck) < 1e-9 && rampHeight(RAMP_HALF) === RAMP.deck, 'the curve does not meet the deck');
    for (let s = -RAMP_HALF; s < RAMP_HALF; s += 0.01) {
      // (Steep at the lip, as a mini ramp is, but one curve: a hundredth along is never more than six up.)
      assert(Math.abs(rampHeight(s + 0.01) - rampHeight(s)) < 0.06, `the ramp has a step in it at ${s.toFixed(2)}`);
      assert(Math.abs(rampHeight(s) - rampHeight(-s)) < 1e-9, 'the two ends differ');
    }
    // The drawn ramp is the same curve.
    for (const [z, y] of rampProfile(20)) assert(Math.abs(y - rampHeight(z)) < 1e-9, 'the ramp drawn is not the ramp ridden');
    // A board can sit in the curve at all: the curve is a good deal wider than the board is long (it was not, until 15 Dec 2026).
    assert(RAMP.radius > KID.board * KID_SCALE * 1.2, 'the curve is tighter than the board on it is long');

    /*
      David, 15 Dec 2026: "The skaters will overlap with the equipment
      they are riding on." Walk the clock: at every moment every wheel
      and the whole underside of the deck is above the wood, each pair
      of wheels is ON it, and nothing of the board or the kid is in the
      wood, the coping or the rail at the back of a deck.
    */
    const under = boardUnder();
    const body = fuse(skaterParts(KITS.ramp));
    const kid = corners(body);
    body.dispose();
    const S = KID_SCALE;
    const wood = (z: number) => rampHeight(z) + RAMP_SKIN;
    const inSteel = (z: number, y: number, room: number) =>
      Math.hypot(Math.abs(z) - RAMP_LIP, y - (RAMP.deck + COPING.up)) < COPING.r + room || (Math.abs(z) > RAMP_HALF - 0.06 && y < RAMP.deck + 0.24);
    let lowest = 9;
    let highest = 0;
    let steepest = 0;
    let topWheel = 0;
    for (let t = 0; t < RAMP_SECONDS; t += 0.01) {
      const c = rampAt(t);
      const { z: rz, y: ry, pitch } = rampRide(c);
      const cos = Math.cos(pitch);
      const sin = Math.sin(pitch);
      steepest = Math.max(steepest, Math.abs(pitch));
      // rotation.x = -pitch, as the life turns the board.
      const place = (y: number, z: number): [number, number] => [rz + S * (z * cos - y * sin), RAMP_SKIN + RAMP_ROLL + ry + S * (y * cos + z * sin)];
      const gapOf = [9, 9];
      for (const p of under) {
        const [z, y] = place(p[1], p[2]);
        const gap = y - wood(z);
        lowest = Math.min(lowest, gap);
        assert(gap > 0.0045, `the board is ${(-gap).toFixed(3)} into the ramp at ${t.toFixed(2)} s`);
        assert(!inSteel(z, y, 0.01), `the board is in the coping or the rail at ${t.toFixed(2)} s`);
        if (p[3]) {
          const end = p[2] > 0 ? 1 : 0;
          gapOf[end] = Math.min(gapOf[end], gap);
          if (gap < 0.012) topWheel = Math.max(topWheel, wood(z) - RAMP_SKIN);
        }
      }
      // Both pairs of wheels are on the wood: no end of the board is in the air.
      assert(gapOf[0] < 0.012 && gapOf[1] < 0.012, `a pair of wheels is ${Math.max(gapOf[0], gapOf[1]).toFixed(3)} off the ramp at ${t.toFixed(2)} s`);
      highest = Math.max(highest, gapOf[0], gapOf[1]);
      // The kid stands on the board (knees bent through the flat) and leans with it: nothing of them is in the ramp either.
      const squat = 0.9 + 0.1 * Math.min(1, Math.abs(c) / RAMP_REACH);
      for (const v of kid) {
        const [z, y] = place(DECK_TOP + v[1] * squat, v[2]);
        assert(y - wood(z) > 0.05 && !inSteel(z, y, 0.02), `the kid is in the ramp at ${t.toFixed(2)} s`);
      }
      assert(Math.abs(c) <= RAMP_REACH + 1e-9, 'the skater goes further than the run');
    }
    note(`${WHAT.name}: the ramp skater's board is never nearer the wood than ${lowest.toFixed(3)}, its wheels never further than ${highest.toFixed(3)}; it tips ${steepest.toFixed(2)} at the top, its leading wheels ${topWheel.toFixed(2)} up a ${RAMP.deck} curve`);
    // Up the curves, and well short of the lip: the leading wheels climb over half the way and stop under the coping.
    assert(topWheel > RAMP.deck * 0.5 && topWheel < RAMP.deck - 0.1, `the leading wheels get ${topWheel.toFixed(2)} up the curve`);
    assert(steepest > 0.35 && steepest < 0.6, `the board tips ${steepest.toFixed(2)} at the top of the curve`);
    assert(Math.abs(rampRide(RAMP_REACH).pitch + rampRide(-RAMP_REACH).pitch) < 1e-9 && rampRide(0).pitch === 0 && Math.abs(rampRide(0).y) < 1e-9, 'the board does not tip with the slope');
    assert(RAMP_TOP > 0.5 && RAMP_TOP < rampPitch(RAMP_LIP - 1e-6) - 0.15, 'the skater does not get up the curve, or reaches the coping');
    assert(RAMP_SECONDS >= 4 && RAMP_SECONDS <= 9, 'a run of the ramp is too quick or too slow');
    // The life places the board by the ride, and nothing else.
    assert(/rampRide\(c\)/.test(life) && /GROUND \+ RAMP_SKIN \+ RAMP_ROLL \+ ride\.y, RAMP\.z \+ ride\.z/.test(life) && /rotation\.x = -ride\.pitch/.test(life), 'the life does not stand the board on the ramp');
    // The coping and the plywood are drawn where the riding thinks they are.
    assert(/RAMP\.deck \+ COPING\.up, s \* RAMP_LIP\], COPING\.r/.test(board) && /p: \[0, RAMP_SKIN, 0\]/.test(board), 'the ramp drawn is not the ramp measured');
    // The ramp fits its strip: clear of the wall, and its skater's arms inside the ramp's length.
    assert(Math.abs(RAMP.x) - RAMP.width / 2 > outX + 0.15, 'the mini ramp is against the wall');
    assert(RAMP_REACH + (KID.span / 2) * KID_SCALE < RAMP_HALF + 0.25, 'the skater hangs off the end of the ramp');
  });

  test('the kid at the ledge hops over its end onto the rail, slides ON it, hops off and lands on the wheels: nothing in the ledge, nobody falls', () => {
    // Rolling on the ground beyond each end, down on the rail along the middle.
    assert(grindHeight(GRIND_REACH) === ROLL_Y && grindHeight(-GRIND_REACH) === ROLL_Y, 'the skater is in the air at the end of the run');
    assert(Math.abs(grindHeight(0) - SLIDE_Y) < 1e-9 && hopAt(0) === 1 && turnedAcross(0) === 1, 'the skater is not on the rail in the middle');
    assert(hopAt(LEDGE.length / 2 + HOP.out + 0.01) === 0 && hopAt(LEDGE.length / 2 - HOP.in - 0.01) === 1, 'the hop is not made over the end of the ledge');
    assert(GRIND_REACH > LEDGE.length / 2 + HOP.out + 0.15, 'the skater has no room to roll in before the hop');
    let peak = 0;
    for (let s = -GRIND_REACH; s < GRIND_REACH; s += 0.005) {
      peak = Math.max(peak, grindHeight(s));
      // A hop, not a leap: no step in it, and the way down is the way up.
      assert(Math.abs(grindHeight(s + 0.005) - grindHeight(s)) < 0.02, `the skater drops at ${s.toFixed(2)}`);
      assert(Math.abs(grindHeight(s) - grindHeight(-s)) < 1e-9, 'the hop off is not the hop on');
      assert(grindHeight(s) >= ROLL_Y - 1e-9, 'the skater goes into the ground');
    }
    assert(peak <= LEDGE.rail + 0.08 && peak > SLIDE_Y + 0.04, `the top of the hop is ${peak.toFixed(2)}, the rail ${LEDGE.rail}`);
    assert(peak * 1 < 0.4, 'the rail is high enough to fall from');

    /*
      David, 15 Dec 2026: "The skaters will overlap with the equipment
      they are riding on." Walk the clock: nothing of the board or the
      kid is ever in the slab, the block or the rail; rolling, the
      wheels are on the ground; sliding, the deck is on the rail.
    */
    const under = boardUnder();
    const body = fuse(skaterParts(KITS.grind));
    const kid = corners(body);
    body.dispose();
    const S = KID_SCALE;
    const railY = LEDGE.rail - RAIL.down;
    const railEnd = LEDGE.length / 2 - RAIL.inset;
    /** How far outside the ledge a point is, measured from the ledge's middle at the ground: under 0 is inside something. */
    const clear = (x: number, y: number, z: number) => {
      let d = y - (Math.abs(x) <= LEDGE.width / 2 + 0.13 && Math.abs(z) <= LEDGE.length / 2 + 0.25 ? 0.005 : 0);
      if (Math.abs(x) <= LEDGE.width / 2 && Math.abs(z) <= LEDGE.length / 2) d = Math.min(d, y - (LEDGE.top + 0.004));
      const dz = Math.max(0, Math.abs(z) - railEnd);
      // The rail, and the posts under it.
      d = Math.min(d, Math.hypot(x, y - railY, dz) - RAIL.r);
      if (Math.abs(z) <= railEnd && y < railY) d = Math.min(d, Math.abs(x) - 0.014);
      return d;
    };
    let tightest = 9;
    let rollGap = 0;
    let slideGap = 0;
    let slid = 0;
    for (let t = 0; t < GRIND_SECONDS; t += 0.01) {
      const s = grindAt(t);
      const h = grindHeight(s);
      const turn = turnedAcross(s) * SLIDE_TURN;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      let wheels = 9;
      let deck = 9;
      for (const p of under) {
        // rotation.y = turn, as the life turns the board.
        const x = S * (p[0] * cos + p[2] * sin);
        const z = s + S * (-p[0] * sin + p[2] * cos);
        const y = h + S * p[1];
        const d = clear(x, y, z);
        tightest = Math.min(tightest, d);
        assert(d > 0, `the board is ${(-d).toFixed(3)} into the ledge at ${t.toFixed(2)} s, ${s.toFixed(2)} along`);
        if (p[3]) wheels = Math.min(wheels, y - 0.005);
        else deck = Math.min(deck, Math.hypot(x, y - railY) - RAIL.r);
      }
      if (hopAt(s) === 0) rollGap = Math.max(rollGap, wheels);
      if (hopAt(s) === 1) {
        slideGap = Math.max(slideGap, deck);
        slid++;
        // Sliding: the board is turned across, a pair of wheels hanging either side of the rail and clear of the block.
        assert(turn === SLIDE_TURN, 'the board is not turned across on the rail');
      }
      const bodyTurn = turnedAcross(s) * 0.35;
      const air = Math.sin(hopAt(s) * Math.PI);
      const squat = 1 - 0.1 * air * air - 0.08 * (1 - Math.min(1, (GRIND_REACH - Math.abs(s)) / GRIND_STOP));
      assert(squat > 0.8 && squat <= 1, 'the kid folds up');
      for (const v of kid) {
        const x = S * (v[0] * Math.cos(bodyTurn) + v[2] * Math.sin(bodyTurn));
        const z = s + S * (-v[0] * Math.sin(bodyTurn) + v[2] * Math.cos(bodyTurn));
        assert(clear(x, h + S * (DECK_TOP + v[1] * squat), z) > 0.02, `the kid is in the ledge at ${t.toFixed(2)} s`);
      }
    }
    note(`${WHAT.name}: the ledge skater's board is never nearer the ledge than ${tightest.toFixed(3)}; rolling, its wheels are ${rollGap.toFixed(3)} off the slab; sliding, its deck ${slideGap.toFixed(3)} off the rail`);
    assert(rollGap < 0.004, `the wheels are ${rollGap.toFixed(3)} off the ground`);
    assert(slid > 100 && slideGap < 0.006, `the deck is ${slideGap.toFixed(3)} off the rail`);
    assert(SLIDE_Y < LEDGE.rail && SLIDE_Y > LEDGE.top, 'the board does not sit down on the rail');
    assert(/GROUND \+ grindHeight\(s\), LEDGE\.z \+ s/.test(life) && /rotation\.y = across \* SLIDE_TURN/.test(life) && /across = turnedAcross\(s\)/.test(life), 'the life does not ride the ledge the way it is measured');
    assert(/rail - RAIL\.down, -L \/ 2 \+ RAIL\.inset\], \[0, rail - RAIL\.down, L \/ 2 - RAIL\.inset\], RAIL\.r/.test(board), 'the rail drawn is not the rail measured');
    // The run: out past each end of the ledge and back, no jump in it.
    let lo = 9;
    let hi = -9;
    for (let t = 0; t < GRIND_SECONDS; t += 0.02) {
      lo = Math.min(lo, grindAt(t));
      hi = Math.max(hi, grindAt(t));
    }
    assert(hi > LEDGE.length / 2 + 0.4 && lo < -LEDGE.length / 2 - 0.4, 'the skater never rolls out beyond the ledge');
    assert(jump(grindAt, GRIND_SECONDS) < 0.12 && jump((t) => grindHeight(grindAt(t)), GRIND_SECONDS) < 0.08, 'the skater jumps');
    assert(jump((t) => turnedAcross(grindAt(t)), GRIND_SECONDS) < 0.5, 'the board spins round in a frame');
    assert(GRIND_SECONDS >= 8 && GRIND_SECONDS <= 20, 'a run of the ledge is too quick or too slow');
    // The board turns across the rail to slide, but never right round.
    assert(SLIDE_TURN > 0.9 && SLIDE_TURN < Math.PI / 2 + 0.01, 'the board does not turn across the rail');
    // The ledge is the ledge drawn, clear of the wall.
    assert(LEDGE.rail > LEDGE.top && LEDGE.top > 0.08 && Math.abs(LEDGE.x) - LEDGE.width / 2 > outX + 0.2, 'the ledge is against the wall, or has no rail');
  });

  test('the scooter keeps to the path across the front with its wheels on it, and the dog watches it go', () => {
    // The path is between the near wall and the pads, and the scooter turns well short of the posts.
    assert(SCOOT.z > outZ + 0.35 && SCOOT.z + 0.12 + 0.36 < RETREAT_Z - 0.2, 'the scooter rides into the wall or over the pads');
    let lo = 9;
    let hi = -9;
    for (let t = 0; t < SCOOT.seconds; t += 0.02) {
      lo = Math.min(lo, scootAt(t));
      hi = Math.max(hi, scootAt(t));
      assert(kickAt(t) >= 0 && kickAt(t) <= 1, 'the pushing leg swings out of range');
      assert(Math.abs(scootHeading(t)) <= 1, 'the scooter faces further than round');
    }
    assert(hi > 2 && lo < -2 && hi < 2.6 && lo > -2.6, `the scooter rides from ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
    assert(jump(scootAt, SCOOT.seconds) < 0.1 && jump(kickAt, SCOOT.seconds) < 0.3, 'the scooter jumps, or its rider kicks in a frame');
    assert(SCOOT.seconds >= 10 && SCOOT.seconds <= 30, 'the scooter is too quick or too slow');
    // It faces the way it goes, and comes round through the turn rather than flipping.
    assert(scootHeading(0) === 1 && scootHeading(SCOOT.seconds / 2) === -1 && Math.abs(scootHeading(SCOOT.seconds / 4)) < 0.1, 'the heading does not turn with it');
    assert(jump(scootHeading, SCOOT.seconds) < 0.3, 'the heading flips in a frame');
    // A push every so often on the way, none in the turn.
    let pushes = 0;
    for (let t = 0.2; t < SCOOT.seconds / 4 - 0.6; t += 0.05) if (kickAt(t) > 0.8 && kickAt(t - 0.05) <= 0.8) pushes++;
    assert(pushes >= 1, 'the rider never pushes');
    assert(kickAt(SCOOT.seconds / 4) < 0.05, 'the rider pushes in the middle of the turn');
    assert(KICK_SWING > 0.4 && KICK_SWING < 1.1, 'the pushing leg hardly moves, or goes over the top');
    // On the path, not in it: the wheels are on the ground upright and leaned into a turn, and the pushing foot never goes into it.
    const scooter = fuse(scooterParts(KITS.scoot));
    const rig = corners(scooter);
    scooter.dispose();
    const legGeo = fuse(kickLegParts(KITS.scoot));
    const leg = corners(legGeo);
    legGeo.dispose();
    let lowest = 9;
    let off = 0;
    for (let t = 0; t < SCOOT.seconds; t += 0.02) {
      const heading = scootHeading(t);
      const lean = -0.12 * heading * (1 - Math.abs(heading)) * 4;
      assert(Math.abs(lean) < 0.13, 'the scooter leans over');
      const lift = SCOOT_WHEEL_WIDE * KID_SCALE * Math.abs(Math.sin(lean));
      let low = 9;
      // rotation.z = lean, about the foot of the wheels.
      for (const v of rig) low = Math.min(low, lift + KID_SCALE * (v[0] * Math.sin(lean) + v[1] * Math.cos(lean)));
      const swing = kickAt(t) * KICK_SWING;
      const drawnUp = FOOT_SIDE * Math.max(0, -Math.tan(lean));
      for (const v of leg) {
        const x = HIP.x + v[0];
        assert(x <= FOOT_SIDE, 'the pushing foot is further out than FOOT_SIDE');
        const y = HIP.y + drawnUp + v[1] * Math.cos(swing) - v[2] * Math.sin(swing);
        low = Math.min(low, lift + KID_SCALE * (x * Math.sin(lean) + y * Math.cos(lean)));
      }
      lowest = Math.min(lowest, low);
      off = Math.max(off, low);
    }
    assert(lowest > -1e-6, `the scooter is ${(-lowest).toFixed(4)} into the path`);
    assert(off < 0.006, `the scooter is ${off.toFixed(3)} off the path`);
    assert(/GROUND \+ SCOOT_WHEEL_WIDE \* KID_SCALE \* Math\.abs\(Math\.sin\(lean\)\)/.test(life) && /rotation\.z = lean/.test(life) && /position\.y = HIP\.y \+ FOOT_SIDE \* Math\.max\(0, -Math\.tan\(lean\)\)/.test(life), 'the life does not keep the leaning scooter on the path');
    // The dog: in the left-hand strip, its head turned toward wherever the scooter is, never snapping round.
    assert(DOG.x < -outX - 0.2 && Math.abs(DOG.z) < 4, 'the dog is not in its strip');
    for (let t = 0; t < SCOOT.seconds; t += 0.25) {
      const want = Math.atan2(scootAt(t) - DOG.x, SCOOT.z - DOG.z);
      assert(Math.abs(dogLook(t) - want) < 1e-9, 'the dog is not looking at the scooter');
      // Its head turns no further than a dog's does from the way its body faces.
      assert(Math.abs(dogLook(t) - DOG_FACING) < 0.6, `the dog's head is turned ${(dogLook(t) - DOG_FACING).toFixed(2)} round`);
    }
    const sweep = dogLook(SCOOT.seconds / 4) - dogLook((SCOOT.seconds * 3) / 4);
    assert(sweep > 0.5, `the dog's head only turns ${sweep.toFixed(2)} as the scooter goes by`);
    assert(jump(dogLook, SCOOT.seconds) < 0.05 && jump(wagAt, 12) < 0.3, 'the dog snaps its head round, or its tail jumps');
    for (let t = 0; t < 12; t += 0.1) assert(Math.abs(wagAt(t)) <= 1, 'the tail wags out of range');
  });

  test('the kid waiting on the vert deck rocks a board that stays on the deck, and stands on it', () => {
    const g = lying(boardParts(PAINTS[2], 14));
    const deck = corners(g);
    g.dispose();
    let lowest = 9;
    let off = 0;
    for (let t = 0; t < 30; t += 0.02) {
      const tip = rockAt(t) * ROCK_TIP;
      const lift = rockLift(tip);
      let low = 9;
      // rotation.x = tip, about the middle of the board at the foot of its wheels.
      for (const v of deck) low = Math.min(low, lift + v[1] * Math.cos(tip) - v[2] * Math.sin(tip));
      lowest = Math.min(lowest, low);
      off = Math.max(off, low);
      // The feet are never in the board: the kid stands at the height of its high side.
      const top = DECK_TOP + lift + FOOT_OUT * Math.abs(Math.sin(tip));
      for (const foot of [-FOOT_OUT, FOOT_OUT]) assert(top >= lift + DECK_TOP * Math.cos(tip) - foot * Math.sin(tip) - 1e-9, 'a foot is in the rocking board');
    }
    assert(lowest > -1e-6, `the rocked board is ${(-lowest).toFixed(4)} into the deck`);
    assert(off < 0.002, `the rocked board is ${off.toFixed(4)} off the deck`);
    assert(ROCK_TIP > 0.08 && ROCK_TIP < 0.3, 'the board hardly rocks, or stands on end');
    assert(/deck\.current\.position\.y = rockLift\(tip\)/.test(life) && /DECK_TOP \+ rockLift\(tip\) \+ FOOT_OUT \* Math\.abs\(Math\.sin\(tip\)\)/.test(life), 'the life does not keep the rocked board on the deck');
  });

  test('the flag ripples, the waiting kid rocks a board, and the notes come and go by their size', () => {
    for (let t = 0; t < 20; t += 0.1) {
      for (let part = 0; part < 3; part++) assert(Math.abs(flagAt(t, part)) < 0.35, 'the flag folds back on itself');
      assert(Math.abs(rockAt(t)) <= 1, 'the board rocks out of range');
    }
    // A ripple: the three parts are never all at the same angle for long, and nothing jumps.
    let together = 0;
    for (let t = 0; t < 20; t += 0.1) if (Math.abs(flagAt(t, 0) - flagAt(t, 2)) < 0.02) together++;
    assert(together < 40, 'the flag swings like a board, not a ripple');
    for (let part = 0; part < 3; part++) assert(jump((t) => flagAt(t, part), 10) < 0.08, 'the flag jumps');
    assert(jump(rockAt, 20) < 0.12, 'the board jumps under the waiting kid');
    // Leaned well back, so the camera overhead sees its face.
    assert(FLAG.lean > 0.7 && FLAG.lean < 1.3 && FLAG.part * 3 > 0.35, 'the flag is edge on to the camera, or tiny');
    // The flag pole stands on the vert deck, and its top is no higher than the bakery's chimney.
    assert(Math.hypot(VERT.poleX, VERT.poleZ) < 0.4 && VERT.poleTop < 2.45 && VERT.poleTop > WH + VERT.rise + 0.4, 'the flag pole is off the deck, or too tall');
    // The waiting kid stands on the deck, inside its rail.
    assert(Math.abs(VERT.kidX) < 0.2 && Math.abs(VERT.kidZ) < 0.2 && WAIT_SCALE <= KID_SCALE, 'the waiting kid is off the deck');
    // Notes: each is always somewhere on its way up; no two start together; none appears or goes in a frame.
    assert(NOTES >= 3, 'hardly any notes');
    for (let i = 0; i < NOTES; i++) {
      for (let t = 0; t < NOTE_SECONDS * 2; t += 0.05) {
        const k = noteAt(t, i);
        assert(k >= 0 && k < 1, 'a note is off its drift');
        const next = noteAt(t + 0.05, i);
        // Where a note starts again it is nothing, and it was nothing when it finished.
        if (next < k) assert(noteSize(k) < 0.02 && noteSize(next) < 0.02, 'a note pops in or out');
      }
      for (let j = 0; j < i; j++) assert(Math.abs(noteAt(1, i) - noteAt(1, j)) > 0.2, 'two notes start together');
    }
    assert(noteSize(0) === 0 && noteSize(1) === 0 && noteSize(0.4) > 0.95, 'a note is never full size, or never gone');
    assert(NOTE_RISE > 0.3 && NOTE_RISE < 0.9 && NOTE_SECONDS >= 3, 'the notes shoot up, or hardly move');
    // A drawn note is a shape: a head, a stem and a flag. Three flat pieces, nothing written.
    const note3 = noteParts();
    assertEqual(note3.length, 3, 'a note is not a head, a stem and a flag');
    for (const part of note3) part.g.dispose();
  });

  test('a kid is a helmet, two shoulders and two arms held out over a board, and big enough to see', () => {
    for (const [who, kit] of Object.entries(KITS)) {
      const body = fuse(who === 'scoot' ? scooterParts(kit) : skaterParts(kit));
      body.computeBoundingBox();
      const b = body.boundingBox!;
      // The helmet is the top of them, and under about a unit tall when drawn.
      const tall = b.max.y + (who === 'scoot' ? 0 : DECK_TOP);
      assert(tall > 0.44 && tall < 0.56, `the ${who} kid is ${tall.toFixed(2)} tall before scaling`);
      if (who !== 'scoot') {
        assert(Math.abs(tall - KID.height) < 0.06, `the ${who} kid is not the height the lane is measured with`);
        // Sideways on the board: arms out along it, wider that way than across.
        assert(b.max.z - b.min.z > 0.4 && b.max.z - b.min.z <= KID.span + 0.02, `the ${who} kid's arms span ${(b.max.z - b.min.z).toFixed(2)}`);
        assert(b.max.x - b.min.x < 0.26, `the ${who} kid is as wide across the board as along it`);
      } else {
        // On a scooter a kid faces the way they are going: hands apart on the bar.
        assert(b.max.x - b.min.x > 0.24 && b.max.z - b.min.z > 0.36, 'the scooter is not a deck with a bar across');
      }
      body.dispose();
      // Nobody wears a face color: helmets and shirts are the park's own paints.
      for (const part of [kit.helmet, kit.shirt]) {
        for (const [name, face] of Object.entries(FACES)) assert(apart(hex(part), hex(face)) >= 28, `the ${who} kid's ${part} is ${apart(hex(part), hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    // No two kids wear the same helmet.
    assertEqual(new Set(Object.values(KITS).map((k) => k.helmet)).size, 4, 'two kids have the same helmet');
    // Big enough: a helmet is a fifth of a unit across or more, the arm span under the ramp's length.
    assert(0.15 * KID_SCALE >= 0.28 && KID.span * KID_SCALE < 1.0, 'the kids are specks, or giants');
    const leg = fuse(kickLegParts(KITS.scoot));
    leg.computeBoundingBox();
    assert(leg.boundingBox!.min.y < -0.17 && leg.boundingBox!.min.y > -0.22, 'the pushing foot is in the ground, or in the air');
    leg.dispose();
    // The dog: a body and a head that is its own piece (it turns), two ears, a collar.
    const dog = fuse(dogBodyParts());
    const head = fuse(dogHeadParts());
    dog.computeBoundingBox();
    head.computeBoundingBox();
    assert(dog.boundingBox!.max.y < 0.3 && dog.boundingBox!.max.x - dog.boundingBox!.min.x < 0.4, 'the dog is not a small sitting dog');
    assert(head.boundingBox!.max.z > 0.1 && head.boundingBox!.max.x - head.boundingBox!.min.x > 0.17, 'the dog has no muzzle, or no ears');
    assert(DOG.scale * 0.16 > 0.24, 'the dog is a speck');
    dog.dispose();
    head.dispose();
  });
});

suite(`${WHAT.name} · the quarter pipes, the corners and what stands about`, () => {
  const theme = ARENA_THEMES[id];

  test('the quarter pipes go round all four walls, stay on them, and stand under a centimetre proud inside', () => {
    const whole = fuse(pipeParts());
    const pos = whole.getAttribute('position');
    let top = 0;
    const sides = { left: 0, right: 0, far: 0, near: 0 };
    const faces = { left: 0, right: 0, far: 0, near: 0 };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      top = Math.max(top, y);
      assert(Math.abs(x) < outX + 0.08 && Math.abs(z) < outZ + 0.08, 'a piece of the ramps is out on the grass');
      // Nothing hangs over the tray: on an inner face it is under a centimetre proud, at any height.
      assert(Math.abs(x) > inX - 0.0101 || Math.abs(z) > inZ - 0.0101, `a piece of the ramps is ${(inX - Math.abs(x)).toFixed(3)} out over the floor`);
      const inside = Math.abs(x) < inX && Math.abs(z) < inZ;
      if (y > WH + 0.005) {
        if (x < -inX && Math.abs(z) < inZ) sides.left++;
        else if (x > inX && Math.abs(z) < inZ) sides.right++;
        else if (z < -inZ && Math.abs(x) < inX) sides.far++;
        else if (z > inZ && Math.abs(x) < inX) sides.near++;
      } else if (inside || Math.abs(Math.abs(x) - inX) < 0.011 || Math.abs(Math.abs(z) - inZ) < 0.011) {
        if (x < -inX + 0.011) faces.left++;
        else if (x > inX - 0.011) faces.right++;
        else if (z < 0) faces.far++;
        else faces.near++;
      }
    }
    note(`${WHAT.name}: the quarter pipes are ${pos.count} vertices in one draw call (on the wall tops: left ${sides.left}, right ${sides.right}, far ${sides.far}, near ${sides.near})`);
    // The review of 14 Dec 2026: keep wall geometry near 47,000 vertices.
    assert(pos.count <= 47000, `the walls are ${pos.count} vertices`);
    assert(pos.count > 6000, 'the walls are bare');
    for (const [side, n] of Object.entries(sides)) assert(n > 400, `the ${side} wall's deck is bare (${n})`);
    // The two long walls are set out alike, and so are the two ends (within what is left lying on them).
    assert(Math.abs(sides.left - sides.right) < sides.left * 0.25, `the long walls differ: ${sides.left} and ${sides.right}`);
    // The curve is painted on the three faces a player sees, and not on the one nobody does.
    assert(faces.left > 100 && faces.right > 100 && faces.far > 60, `a seen face has no curve on it: ${JSON.stringify(faces)}`);
    assertEqual(faces.near, 0, 'something is drawn on the face nobody sees');
    assert(Math.abs(faces.left - faces.right) < faces.left * 0.25, 'the two long walls are painted differently');
    // The rail is the tallest thing on a wall, and low.
    assert(top > WH + RAIL_Y - 0.01 && top < WH + RAIL_Y + 0.03, `the top of the walls is ${top.toFixed(2)}`);
    assert(COPING_R > 0.025 && COPING_R < 0.05, 'the coping is a thread, or a drainpipe');
    whole.dispose();
    // A slab of deck for every bay, the curve shaded in steps from the foot up, and a mix of things left lying.
    assert(BAYS_LONG === 10 && BAYS_SHORT === 5, 'the walls are not ten slabs and five');
    assert(CURVE_SHADES.length >= 5, 'the curve is one flat shade');
    const lum = CURVE_SHADES.map((c) => lab(hex(c))[0]);
    for (let i = 1; i < lum.length; i++) assert(lum[i] > lum[i - 1], 'the curve does not get lighter as it turns up');
    assert(new Set(DECK_THINGS).size >= 6 && DECK_THINGS.includes('board') && DECK_THINGS.includes('helmet'), 'nothing is left on the decks');
    assert(new Set(MURAL_SHAPES).size >= 5, 'the mural is one shape');
  });

  test('the decks are lived on: painted slabs and checkers between the bare ones, and something big left on every slab', () => {
    // (The review of 14 Dec 2026: the wall tops were tidy and sparse, with two fifths of their budget used.)
    assertEqual(LONG_THINGS.length, BAYS_LONG - 1, 'a slab of a long wall has nothing on it (the first is kept clear for the corner piece)');
    assertEqual(FAR_THINGS.length, BAYS_SHORT, 'a slab of the far wall has nothing on it');
    assertEqual(NEAR_THINGS.length, BAYS_SHORT, 'a slab of the near wall has nothing on it');
    for (const things of [LONG_THINGS, FAR_THINGS, NEAR_THINGS]) {
      assert(things.includes('board') || things.includes('flipped'), 'a wall has no skateboard on it');
      for (let i = 1; i < things.length; i++) assert(things[i] !== things[i - 1], `two slabs running have a ${things[i]} on them`);
    }
    assert(LONG_THINGS.includes('kicker'), 'there is no second ramp anywhere: the kicker is gone from the long walls');
    // No two slabs running are finished alike, and all three finishes are used.
    for (let i = 1; i < SLAB_FINISH.length; i++) assert(SLAB_FINISH[i] !== SLAB_FINISH[i - 1], 'two slabs running are finished alike');
    assertEqual(new Set(SLAB_FINISH).size, 3, 'the decks are not bare, painted and checkered');
    assert(SLAB_FINISH.length === BAYS_LONG, 'the long walls are not finished slab by slab');
    // The things: low (under the rail), and no wider than the deck they lie on.
    const pieces: [string, THREE.BufferGeometry, number, number][] = [
      ['kicker', fuse(kickerParts(PAINTS[0])), 0.47, 0.2],
      ['pads', fuse(padsParts(PAINTS[0])), 0.36, 0.06],
      ['backpack', fuse(packParts(PAINTS[1])), 0.28, 0.15],
    ];
    for (const [name, geo, across, high] of pieces) {
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(b.max.x - b.min.x <= across + 0.001 && b.max.z - b.min.z <= across + 0.001, `the ${name} is ${(b.max.x - b.min.x).toFixed(2)} by ${(b.max.z - b.min.z).toFixed(2)}: wider than a deck`);
      assert(b.min.y > -0.001 && b.max.y <= high + 0.001 && b.max.y < RAIL_Y, `the ${name} stands ${b.max.y.toFixed(2)} high`);
      geo.dispose();
    }
    // The kicker rises one way: its high end is its back.
    const kicker = fuse(kickerParts(PAINTS[0]));
    const kp = kicker.getAttribute('position');
    let highX = 0;
    let top = 0;
    for (let i = 0; i < kp.count; i++) if (kp.getY(i) > top) { top = kp.getY(i); highX = kp.getX(i); }
    assert(top > 0.1 && highX > 0.15, 'the kicker is a flat board');
    kicker.dispose();
    // The sneakers on the lamp's wire are drawn big enough to be a pair of sneakers, and not so big they are boots.
    assert(SNEAKER_SCALE >= 1.4 && SNEAKER_SCALE <= 1.8, 'the sneakers are a few pixels, or enormous');
  });

  test('the paints are the park\'s own: none is a face color', () => {
    for (const paint of PAINTS) {
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(hex(paint), hex(face)) >= 28, `${paint} is ${apart(hex(paint), hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    assert(PAINTS.length >= 4, 'the park has hardly any paint');
  });

  test('a skateboard is a deck with round ends and four wheels, and a helmet is a round with a stripe', () => {
    for (const flipped of [false, true]) {
      const board = fuse(boardParts(PAINTS[0], 1, flipped));
      board.computeBoundingBox();
      const b = board.boundingBox!;
      const long = b.max.x - b.min.x;
      const wide = b.max.z - b.min.z;
      assert(long > 0.36 && long < 0.44 && wide > 0.1 && wide < 0.19, `a board is ${long.toFixed(2)} by ${wide.toFixed(2)}`);
      // The wheels stand out either side of the deck: from above there are four of them to see.
      assert(wide > 0.1 + 0.02, 'the wheels are hidden under the deck');
      assert(b.min.y > -0.001 && b.max.y < 0.09, 'a board is not lying on the ground');
      board.dispose();
    }
    const helmet = fuse(helmetParts(PAINTS[1]));
    helmet.computeBoundingBox();
    const h = helmet.boundingBox!;
    assert(h.max.y > 0.06 && h.max.y < 0.09 && h.max.z - h.min.z > h.max.x - h.min.x, 'a helmet is not a round a little longer than wide');
    helmet.dispose();
  });

  test('the vert deck and the lamp stand on their corners, and nothing of them is over the tray', () => {
    const pieces: [string, THREE.BufferGeometry, number][] = [['vert deck', fuse(vertDeckParts()), -1], ['lamp', fuse(lampParts()), 1]];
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
        assert(Math.abs(x) < outX + 0.12 && z > -outZ - 0.12, `the ${name} is off its corner`);
      }
      assert(top > WH + 0.7 && top < 2.5, `the ${name} is ${top.toFixed(2)} tall`);
      assert(pos.count < 9000, `the ${name} is ${pos.count} vertices`);
      geo.dispose();
    }
    // The vert ramp comes down onto the deck of the long wall, not into the tray.
    assert(VERT.rise > 0.25 && VERT.rise < 0.5, 'the vert deck is no higher than the wall, or towers over it');
    // The sneakers hang from the middle of the lamp's wire, under it, over the corner.
    assert(Math.abs(SNEAKERS_AT[0]) < 0.1 && Math.abs(SNEAKERS_AT[2]) < 0.1, 'the sneakers are not over the corner');
    assert(SNEAKERS_AT[1] < WIRE.high && SNEAKERS_AT[1] > WIRE.low - 0.05, 'the sneakers are not on the wire');
    const board = code('src/arena/skateparkBoard.tsx');
    assert(/left \? <VertDeck \/> : <ParkLamp \/>/.test(board), 'the corners are not the vert deck and the lamp');
    assert(/function Sneakers\(\)[\s\S]*?Math\.sin\(t \* 1\.\d+\)/.test(board), 'the sneakers do not swing, or swing fast');
  });

  test('what is on the posts lies flat, and what stands about is small enough for its strip', () => {
    for (const [name, parts] of [['helmet', postHelmetParts()], ['board', postBoardParts()]] as const) {
      const geo = fuse(parts);
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(b.max.y < 0.22, `the ${name} on its post stands ${b.max.y.toFixed(2)} high`);
      assert(b.max.x - b.min.x <= 0.9 && b.max.z - b.min.z <= 0.9, `the ${name} on its post is over 0.9 across`);
      geo.dispose();
    }
    const props: [string, THREE.BufferGeometry, number, number][] = [
      ['mini ramp', fuse(miniRampParts()), 0.9, RAMP_HALF * 2 + 0.2],
      ['grind ledge', fuse(grindLedgeParts()), 0.65, LEDGE.length + 0.55],
      ['bench', fuse(benchParts(3)), 0.95, 0.5],
      ['fountain', fuse(fountainParts()), 0.8, 0.8],
      ['bike rack', fuse(bikeRackParts(1)), 0.8, 1.7],
      ['tree', fuse(parkTreeParts(3)), 1.0, 1.0],
      ['cones', fuse(coneRowParts(3)), 0.5, 1.3],
      ['boombox', fuse(boomboxParts()), 0.9, 0.9],
    ];
    for (const [name, geo, wide, long] of props) {
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(b.max.x - b.min.x <= wide + 0.001, `the ${name} is ${(b.max.x - b.min.x).toFixed(2)} wide`);
      assert(b.max.z - b.min.z <= long + 0.001, `the ${name} is ${(b.max.z - b.min.z).toFixed(2)} long`);
      assert(b.min.y > -0.001 && b.max.y < 1.2, `the ${name} is in the ground, or ${b.max.y.toFixed(2)} tall`);
      assert(geo.getAttribute('position').count < 9000, `the ${name} is ${geo.getAttribute('position').count} vertices`);
      geo.dispose();
    }
  });

  test('the floor is poured concrete: a deep plum grey, even, with one flow line, a wheel in the middle and no joint down it', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
    /** The mean of a square patch `size` across with its near left corner at (x, y). */
    const patch = (x: number, y: number, size: number) => {
      const c = [0, 0, 0];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / (size * size);
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // Bare concrete, in places a long way apart: one even tone, plum grey, dark. (It was a cool blue grey
    // until the review of 14 Dec 2026: beside the Speedway and the Train Station it was a third of the same.)
    const bare = [patch(51, 66, 9), patch(64, 36, 9), patch(66, 56, 9), patch(60, 14, 9), patch(83, 95, 9), patch(20, 95, 9)];
    for (const c of bare) {
      assert(c[2] > c[0] + 12 && c[0] > c[1] + 8, `the floor is not a plum grey: ${c.map(Math.round)}`);
      assert(c[2] - c[1] < 60, `the floor is a bright purple, not a tinted concrete: ${c.map(Math.round)}`);
      assert(sum(c) < 345, `the floor is pale: ${c.map(Math.round)}`);
      assert(sum(c) > 215, `the floor is nearly black: ${c.map(Math.round)}`);
      assert(Math.abs(sum(c) - sum(bare[0])) < 24, `the floor is blotchy: ${c.map(Math.round)} against ${bare[0].map(Math.round)}`);
      const d = apart(c, IVORY);
      assert(d >= 50, `the floor is only ${d.toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 40, `the floor is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    note(`the concrete is ${apart(bare[0], IVORY).toFixed(0)} from an ivory dice in Lab; nearest face ${Math.min(...Object.values(FACES).map((f) => apart(bare[0], hex(f)))).toFixed(0)}`);
    // The trowel's sweeps are soft: within a patch of bare floor no pixel is far from the patch's own tone.
    for (let dy = 0; dy < 9; dy++) for (let dx = 0; dx < 9; dx++) assert(Math.abs(sum(at(51 + dx, 66 + dy)) - sum(bare[0])) < 34, 'the sweeps are stripes');
    // The one flow line, where it is furthest out: a band of seafoam, a thin dusty coral line riding beside it.
    const coral = at(31, 62);
    const sea = at(27, 62);
    assert(coral[0] > coral[1] + 25 && coral[0] > coral[2] + 25, `no coral line: ${coral}`);
    assert(sea[1] > sea[0] + 25 && sea[2] > sea[0] + 25, `no seafoam line: ${sea}`);
    // One line, not two: the other side of the floor, where the second line used to run, is bare concrete,
    // and no row across the floor meets paint more than once (a ribbon of stripes is what the review threw out).
    for (const y of [20, 40, 62, 71]) {
      let runs = 0;
      let inPaint = false;
      for (let x = 20; x < 93; x++) {
        const c = at(x, y);
        const paint = c[1] > c[0] + 20 || (c[0] > c[1] + 30 && c[0] > c[2] + 15);
        if (paint && !inPaint) runs++;
        inPaint = paint;
      }
      // (The seafoam band and the coral line beside it are two runs of paint, a hand apart.)
      assert(runs >= 1 && runs <= 2, `row ${y} of the floor crosses paint ${runs} times`);
    }
    assert(Math.abs(sum(at(85, 62)) - sum(bare[0])) < 24, 'there is a second flow line');
    // A faded star in the open corner the line leaves: pale, and nowhere near as bright as the wheel's ring.
    const star = at(86, 36);
    assert(sum(star) > sum(bare[0]) + 120 && sum(star) < sum(at(75, 102)), `no faded star in the corner: ${star}`);
    for (const paint of [coral, sea]) {
      for (const [name, face] of Object.entries(FACES)) assert(apart(paint, hex(face)) >= 30, `a painted line is ${apart(paint, hex(face)).toFixed(0)} from the ${name} face`);
      assert(Math.max(...paint) - Math.min(...paint) < 110, `a painted line is a bright color: ${paint}`);
    }
    // The wheel in the middle: a pale hub, a pale ring, wedges of coral and seafoam with bare floor between.
    const hub = at(59, 105);
    const ring = at(75, 102);
    assert(sum(hub) > sum(bare[0]) + 180 && sum(ring) > sum(bare[0]) + 180, `the wheel has no hub or no ring: ${hub} / ${ring}`);
    const wedgeCoral = at(67, 102);
    const wedgeSea = at(64, 110);
    const between = at(66, 106);
    assert(wedgeCoral[0] > wedgeCoral[2] + 30 && wedgeSea[1] > wedgeSea[0] + 25, `the wheel's wedges are not coral and seafoam: ${wedgeCoral} / ${wedgeSea}`);
    assert(Math.abs(sum(between) - sum(bare[0])) < 40, `there is no bare floor between the wedges: ${between}`);
    // Sawn into slabs, but never down the middle: the line where a floor was once cut in half.
    const cut = at(33, 60);
    assert(sum(cut) < sum(bare[0]) - 40, `no expansion joint: ${cut}`);
    for (const y of [20, 40, 60, 75]) assert(Math.abs(sum(at(56, y)) - sum(at(53, y))) < 45 || sum(at(56, y)) > sum(bare[0]), 'a joint runs down the middle of the floor');
    // The line crosses the long joints at a slant: where it is furthest out it is clear of them.
    assert(Math.abs(sum(at(22, 62)) - sum(bare[0])) < 24, 'the flow line runs along a joint');
    // The floor turns up into the quarter pipes: lighter against the wall than a hand out from it.
    assert(sum(patch(14, 95, 3)) > sum(patch(24, 95, 3)) + 12, 'the floor does not lighten into the curve');
  });

  test('outside is mown grass with paths of pale slabs down each side and across the front, and it repeats without a seam', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    const patch = (x: number, y: number, size: number) => {
      const c = [0, 0, 0];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / (size * size);
      return c;
    };
    // The ground's tile is 6.5 units of the world; its left edge is the middle of the board. Each strip's
    // line (x 3.32) falls 65 or 63 units in: the path down the tile's middle is the path down both strips.
    for (const x of [(STRIP_X / 6.5) * 128, 128 - (STRIP_X / 6.5) * 128]) {
      const c = patch(Math.round(x) - 3, 60, 6);
      assert(c[0] > 185 && Math.max(...c) - Math.min(...c) < 30, `no path down a strip: ${c.map(Math.round)}`);
    }
    // The path across the front is under the scooter (z 5.62 is 111 units down the tile, counted from its far edge).
    const front = patch(20, Math.round(128 - (SCOOT.z / 6.5) * 128) - 3, 6);
    assert(front[0] > 185 && Math.max(...front) - Math.min(...front) < 30, `no path across the front: ${front.map(Math.round)}`);
    // Grass everywhere else: green, but a duller and yellower green than the Green face.
    for (const [x, y] of [[20, 60], [104, 60], [20, 100], [104, 100]]) {
      const c = patch(x, y, 8);
      assert(c[1] > c[0] + 20 && c[1] > c[2] + 40, `no grass at (${x}, ${y}): ${c.map(Math.round)}`);
      assert(apart(c, hex(FACES.Green)) >= 30, `the grass is ${apart(c, hex(FACES.Green)).toFixed(0)} from the Green face`);
    }
    // It tiles: the left edge of the picture meets the right, and the top the bottom.
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 80, `the ground has a seam where it repeats (${seam})`);
  });

  test('the pump bump has rings and arrows painted on it and a dark foot, and the mini bowl is a real hollow with a board left in it', () => {
    const bump = buildMound(theme.look.mound);
    assertEqual(bump.group.children.length, 1, 'the bump is more than its painted dome');
    const dome = bump.group.children[0] as THREE.Mesh;
    const hue = dome.geometry.getAttribute('color');
    const where = dome.geometry.getAttribute('position');
    let coral = 0;
    let sea = 0;
    let pale = 0;
    let foot = 0;
    let footDark = 0;
    for (let i = 0; i < hue.count; i++) {
      const r = hue.getX(i);
      const g = hue.getY(i);
      const b = hue.getZ(i);
      const out = Math.hypot(where.getX(i), where.getZ(i));
      if (r > g * 1.25 && r > b * 1.25) {
        coral++;
        assert(out > 0.55 && out < 0.78, 'the coral ring is not round the shoulder');
      } else if (g > r * 1.15 && g > b * 1.02) {
        sea++;
        assert(out > 0.33 && out < 0.52, 'the seafoam ring is not above the coral one');
      } else if (r > 0.75 && g > 0.75 && b > 0.75 && out < 0.25) pale++;
      // The foot: the lowest ring of the dome is dark all the way round, so the bump has an edge from overhead.
      if (out > 0.86) {
        foot++;
        if (r + g + b < 0.5) footDark++;
      }
    }
    assert(coral > 300 && sea > 200 && pale > 60, `the bump has ${coral} coral, ${sea} seafoam and ${pale} of arrows`);
    assert(foot > 100 && footDark > foot * 0.9, `the bump has no dark foot: ${footDark} of ${foot}`);
    // Arrows, not a star: a star in two rings on a dome is a shield somebody owns.
    assert(/const arrows = \(x: number, z: number\)/.test(code('src/arena/hazardShapes.ts')) && !/pumpBump[\s\S]{0,400}const star = /.test(code('src/arena/hazardShapes.ts')), 'the bump has a star on it again');
    // Concrete: a pale blue grey, paler than the floor it stands on.
    const conc = hex(theme.look.mound.color);
    assert(Math.max(...conc) - Math.min(...conc) < 40 && conc[2] > conc[0], `the bump is not concrete: ${theme.look.mound.color}`);
    assert(lab(conc)[0] > lab(hex(theme.floor.a))[0] + 20, 'the bump is the floor\'s own shade: it would not show');
    bump.dispose();

    const bowl = buildPit(theme.look.pit);
    assertEqual(bowl.live.length, 1, 'the bowl has nothing drawn in it');
    assert(PIT_MODES.miniBowl === 25, 'the bowl is not on the shader mode reserved for it');
    assertEqual(Object.values(PIT_MODES).filter((n) => n === PIT_MODES.miniBowl).length, 1, 'two pits share a shader mode');
    assert(/miniBowl: \{ mode: 'miniBowl'/.test(code('src/arena/hazardShapes.ts')), 'the bowl is not drawn as a bowl');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(new RegExp(`#elif MODE == ${PIT_MODES.miniBowl}\\b`, 'g')) ?? []).length, 2, 'the bowl needs its sides AND its bottom');
    const drawn = shader.slice(shader.lastIndexOf(`#elif MODE == ${PIT_MODES.miniBowl}`)).slice(0, 6500);
    // A rounded hollow, followed down as a real one (so it turns with the camera) and lit across its curve;
    // never a flat disc. A coping, a band of tile, a drain, and the board.
    assert(/const float DEEP = 0\.\d+;/.test(drawn) && /sqrt\(max\(B \* B - 4\.0 \* A \* C/.test(drawn), 'the bowl is not followed down as a hollow');
    assert(/vec3 n = normalize\(/.test(drawn) && /dot\(n, l\)/.test(drawn), 'the bowl is not lit across its curve');
    for (const word of ['coping', 'tile', 'drain', 'board', 'wheels']) assert(drawn.includes(word), `the bowl has no ${word}`);
    // Drained: nothing in it moves.
    assert(!/\bt \*/.test(drawn.replace(/float t\b/g, '')), 'something moves in the drained bowl');
    // What lies round it is outside the hole and low: nothing a dice has to get past.
    let top = 0;
    let pieces = 0;
    bowl.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.hazard?.surface) return;
      pieces++;
      top = Math.max(top, new THREE.Box3().setFromObject(o).max.y);
    });
    assert(top > 0.1 && top < 0.3, `the cone stands ${top.toFixed(2)} high`);
    assert(pieces >= 9, 'the bowl is a bare frame');
    bowl.dispose();
  });

  test('the skate hut has a wheel that turns slowly, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  skateHut: {')).slice(0, 9500);
    assert(/k\.in\('wheel'/.test(design), 'the hut has no wheel of its own to move');
    const speed = /live\.layers\.wheel[\s\S]*?rotation\.z = t \* (0\.\d+)/.exec(design);
    assert(speed !== null && Number(speed[1]) <= 0.8, 'the wheel does not turn, or spins');
    for (const word of ['shutter', 'counter', 'rack of boards', 'helmets']) assert(design.includes(word), `the hut has no ${word}`);
    const png = readFileSync('assets/arenas/skatepark.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/skatepark: require\('\.\.\/\.\.\/assets\/arenas\/skatepark\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere in the park: what is painted is shapes', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // The mural is stars, rings, triangles, zigzags, dots and bolts, and nothing else.
    for (const shape of MURAL_SHAPES) assert(['star', 'ring', 'triangle', 'zigzag', 'dots', 'bolt'].includes(shape), `the mural has a ${shape} in it`);
  });
});
