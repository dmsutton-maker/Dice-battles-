import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  aidParts, aidRackParts, bannerParts, BAYS_LONG, BAYS_SHORT, bayParts, benchParts, BOARD, boardParts, CREAM, HUT, hutParts, KICK, KICK_H, lampSpots, LEDGE_THINGS,
  lockerParts, LONG_THINGS, loopGeometry, machineParts, MUSTARD, PAINTS, PANEL_SHAPES, PLUM, postMittenParts, postMugParts, RAIL_R, ROSE, SEAFOAM, skateParts, SKY,
  snowflakeParts,
} from '../src/arena/icerinkBoard';
import { KITS, LAMP_HUES, LAMP_R, scarfTailParts, SCARF_PART, skaterParts } from '../src/arena/icerinkLife';
import {
  AID, CHILD_SCALE, GROUND, LAMP_SETS, LAMPS, LANE_POINTS, LAP_SECONDS, lapAt, LOOP, LOOP_LENGTH, loopAt, NEAR_SWING, nearCornerAt, PUFF_RISE, PUFF_SECONDS, puffAt, PUFFS, puffSize, scarfAt,
  SKATER, SKATER_SCALE, SKATERS, SPIN_SECONDS, spinAt, STRIDE_SECONDS, strideAt, twinkleAt, URN,
} from '../src/arena/icerinkPlace';
import { PIT_MODES } from '../src/arena/pitShader';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { RETREAT_POST_XS, RETREAT_POST_Z } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  The Ice Rink's own tests (a coin-shop battlefield, 14 Dec 2026), from
  the season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'icerink',
  name: 'Ice Rink',
  structure: 'dasherBoard',
  jail: 'skateRental',
  mound: 'curlingStone',
  pit: 'iceCut',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: false,
  words: { pit: 'hole in the ice', mound: 'curling stone', sink: 'Brrr! A dice slipped under the ice!' },
  blurb: 'Night ice, string lights and hot chocolate.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/icerinkLife.tsx',
  lifeComponent: 'IcerinkLife',
  /** Where the life is, as world points to project through the game's camera (icerinkPlace.ts). */
  lane: LANE_POINTS.map(([x, z, h]) => [x, z, h] as [number, number, number]),
} as const;

const OWN_FILES = [WHAT.lifeFile, 'src/arena/icerinkBoard.tsx', 'src/arena/icerinkPlace.ts'];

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
const nearestFace = (c: readonly number[]) => Math.min(...Object.values(FACES).map((f) => apart(c, hex(f))));

const inX = TUNING.tray.innerWidth / 2;
const inZ = TUNING.tray.innerDepth / 2;
const outX = inX + TUNING.tray.wallThickness;
const outZ = inZ + TUNING.tray.wallThickness;
const WH = TUNING.tray.wallHeight;
/** The middle of each far corner of the wall. */
const CX = inX + TUNING.tray.wallThickness / 2;
const CZ = inZ + TUNING.tray.wallThickness / 2;
const theme = ARENA_THEMES[id];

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

  test('nothing stands on the skating loop: what stands still is outside it in the far half, or beyond the booth', () => {
    /*
      The strips are the loop. A phone shows under a unit of ground
      beside the wall and the ice takes all of it, so whatever stands in
      a strip stands outside the ice's outer bank, and only in the far
      half of the board, where a phone shows enough matting to stand on.
    */
    const props = theme.props;
    const bank = LOOP.half + LOOP.halfWidth + 0.05;
    for (const p of props) {
      const scale = p.scale ?? 1;
      const beside = p.z > -6.6 && p.z < -2.5 && Math.abs(p.x) - (p.kind === 'rinkBanner' ? 0.2 : 0.24) * scale >= bank - 0.02;
      const farBand = p.z <= -8.7 && Math.abs(p.x) <= 2;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      assert(beside || farBand || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is in nobody's place`);
      // And nothing where the skaters go, anywhere round the loop.
      const P = new THREE.Vector3();
      for (let i = 0; i < 200; i++) {
        loopAt(i / 200, P);
        assert(Math.hypot(P.x - p.x, P.z - p.z) > LOOP.halfWidth + 0.2, `a ${p.kind} at (${p.x}, ${p.z}) stands in the loop`);
      }
    }
    // Everything the brief asked for is somewhere at the rink.
    for (const kind of ['rinkBench', 'aidRack', 'rinkLockers', 'rinkBanner']) {
      assert(props.some((p) => p.kind === kind), `no ${kind} anywhere`);
    }
    // The two strips are furnished alike.
    const side = (s: number) => props.filter((p) => p.x * s > 2.9 && p.z > -8).map((p) => p.kind).join(',');
    assertEqual(side(-1), side(1), 'the two strips are furnished differently');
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
    const ticks = [...life.matchAll(/\(t: number\) => \{[\s\S]*?\n    \},\n/g)].map((m) => m[0]);
    assertEqual(ticks.length, 3, 'the ticks found in the life (the skaters, the lamps, the steam)');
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

  test('the skaters are off the tray, inside an iPhone SE and inside 93 parts in a hundred of an iPhone 15', () => {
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
      note(`${WHAT.name}, ${label}: the skaters reach ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      // The review of 14 Dec 2026: keep everything inside about 93% of an iPhone 15's frame.
      assert(worst <= (label === 'iPhone 15' ? 0.93 : 1), `${label}: the life reaches ${(worst * 100).toFixed(0)}% of the frame`);
      // The lamps and the steam too.
      for (const l of lampSpots()) {
        const r = reach(camera, l.p[0], l.p[1], l.p[2]);
        assert(Math.max(r.x, r.y) < 0.9, `${label}: a lamp is at ${(Math.max(r.x, r.y) * 100).toFixed(0)}% of the frame`);
      }
      const steam = reach(camera, -CX + URN.x - 0.16, URN.top + 0.07 + PUFF_RISE + 0.14, -CZ + URN.z - 0.12);
      assert(Math.max(steam.x, steam.y) < 0.93, `${label}: the steam rises out of the frame`);
    }
  });

  test('the loop is one closed ribbon round the rink, clear of the boards, and the ice drawn is the ice skated', () => {
    const P = new THREE.Vector3();
    const Q = new THREE.Vector3();
    // Closed, and no step anywhere in it: a thousandth of a lap is a thousandth of its length, all the way round.
    const step = LOOP_LENGTH / 1000;
    let last = loopAt(0, P);
    for (let i = 1; i <= 1000; i++) {
      const heading = loopAt(i / 1000, Q);
      const d = Math.hypot(Q.x - P.x, Q.z - P.z);
      assert(Math.abs(d - step) < step * 0.03, `the loop is uneven at ${i}: a step of ${d.toFixed(4)} against ${step.toFixed(4)}`);
      let turn = heading - last;
      turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
      // (Round a corner a step turns it by the step over the corner's radius, and never more.)
      assert(Math.abs(turn) < (step / LOOP.r) * 1.05, `the loop has a corner in it at ${i}`);
      // Off the tray, clear of the boards' outside face all the way round, their corners too.
      const clear = Math.hypot(Math.max(Math.abs(Q.x) - outX, 0), Math.max(Math.abs(Q.z) - outZ, 0));
      assert(clear > 0.21, `the loop is ${clear.toFixed(2)} from the boards at ${i}`);
      // The heading is the way it goes.
      if (d > 0) {
        let off = Math.atan2(Q.x - P.x, Q.z - P.z) - heading;
        off -= Math.round(off / (Math.PI * 2)) * Math.PI * 2;
        assert(Math.abs(off) < (step / LOOP.r) * 1.05, `a skater would go sideways at ${i}`);
      }
      P.copy(Q);
      last = heading;
    }
    loopAt(1, Q);
    loopAt(0, P);
    assert(P.distanceTo(Q) < 1e-9, 'the loop does not close');
    // It goes behind the booth, across the front between the boards and the pads, and down both sides.
    assert(LOOP.zFar < -6.9 && LOOP.zNear > outZ + LOOP.halfWidth && LOOP.zNear < 5.75, 'the loop is not round the rink');
    assert(LOOP.half - LOOP.halfWidth - 0.05 <= outX && LOOP.half - LOOP.halfWidth > inX, 'the ice does not come up to the boards');
    // The ribbon that is drawn lies on the same line: every bit of it within the ice's width of the middle line, on the ground.
    const ice = loopGeometry();
    const pos = ice.getAttribute('position');
    const mid: [number, number][] = [];
    for (let i = 0; i < 600; i++) {
      loopAt(i / 600, P);
      mid.push([P.x, P.z]);
    }
    for (let i = 0; i < pos.count; i += 7) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let best = 9;
      for (const [mx, mz] of mid) best = Math.min(best, Math.hypot(x - mx, z - mz));
      assert(best < LOOP.halfWidth + 0.07, `a piece of the ice is ${best.toFixed(2)} from the loop`);
      assert(pos.getY(i) > GROUND && pos.getY(i) < GROUND + 0.04, 'the ice is not lying on the ground');
    }
    assert(pos.count < 12000, `the loop is ${pos.count} vertices`);
    ice.dispose();
  });

  test('four skaters go round at one pace, a quarter of a lap apart, for ever', () => {
    /*
      The review of 14 Dec 2026: "things that move in a loop should keep
      steady speed and spacing". Everybody on the loop is on the one
      clock at the one pace, so the gaps between them cannot change.
    */
    assertEqual(SKATERS.length, 4, 'how many are on the loop');
    assert(new Set(SKATERS).size === 4 && SKATERS.includes('learner') && SKATERS.includes('spinner'), 'the child with the aid or the spinner is missing');
    for (const t of [0, 7.3, 191.2, 4000.5]) {
      for (let i = 0; i < SKATERS.length; i++) {
        let gap = lapAt(t, (i + 1) % SKATERS.length) - lapAt(t, i);
        gap -= Math.floor(gap);
        assert(Math.abs(gap - (i === SKATERS.length - 1 ? 0.25 : 0.25)) < 1e-9, `the gap after skater ${i} is ${gap.toFixed(3)} of a lap at ${t}s`);
      }
    }
    // Steady: the same way round in every frame, and a lap takes about three quarters of a minute.
    const frame = 0.05 / LAP_SECONDS;
    for (let t = 0; t < LAP_SECONDS * 2; t += 0.05) {
      let d = lapAt(t + 0.05, 2) - lapAt(t, 2);
      d -= Math.floor(d);
      assert(Math.abs(d - frame) < 1e-9, 'a skater speeds up or slows down');
    }
    assert(LAP_SECONDS >= 30 && LAP_SECONDS <= 70, `a lap takes ${LAP_SECONDS}s`);
    const pace = LOOP_LENGTH / LAP_SECONDS;
    note(`${WHAT.name}: a lap of ${LOOP_LENGTH.toFixed(1)} units in ${LAP_SECONDS}s, ${(pace * 0.05).toFixed(3)} a frame at 20 a second`);
    assert(pace * 0.05 < 0.05, 'a skater jumps along the loop between frames');
    // The stride and the scarves are slow enough for 20 frames a second, and never still for long.
    assert(jump((t) => strideAt(t, 0), STRIDE_SECONDS) < 0.2, 'the stride snaps');
    assert(jump((t) => scarfAt(t, 0, 1), 20) < 0.06, 'a scarf flaps too fast');
    let lo = 9;
    let hi = -9;
    for (let t = 0; t < 20; t += 0.05) {
      lo = Math.min(lo, scarfAt(t, 1, 0));
      hi = Math.max(hi, scarfAt(t, 1, 0));
    }
    assert(hi > 0.25 && lo < -0.25 && hi < 0.5, `a scarf swings ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
    // The spinner turns steadily and slowly, the whole way round, while going round the loop with the rest.
    assert(SPIN_SECONDS >= 5 && SPIN_SECONDS <= 12, `a turn takes ${SPIN_SECONDS}s`);
    for (let t = 0.02; t < SPIN_SECONDS - 0.06; t += 0.05) assert(Math.abs(spinAt(t + 0.05) - spinAt(t) - (0.05 / SPIN_SECONDS) * Math.PI * 2) < 1e-9, 'the spin is not steady');
    assert(/kind === 'spinner' \? spinAt\(t\)/.test(life) && /loopAt\(lapAt\(t, index\)/.test(life), 'the spinner does not turn while gliding on');
  });

  test('round the two near corners a skater swings out and goes between the boards\' corner post and the shelter\'s post', () => {
    /*
      The review of 14 Dec 2026: on the loop's middle line a skater's
      coat went through the corner of the boards' near corner post
      (0.13 away, and a coat is 0.17 round). The gap there, between
      that post and the post the shelter stands on, is under half a
      unit, so skaters swing out to the middle of it and stop weaving.
    */
    const P = new THREE.Vector3();
    const coat = 0.105 * SKATER_SCALE;
    // The near corner post: a squared post of the wall's thickness and an eighth, about the middle of the corner (ThemedArena.tsx).
    const post = (TUNING.tray.wallThickness + 0.125) / 2;
    const cornerX = TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness / 2;
    const cornerZ = TUNING.tray.innerDepth / 2 + TUNING.tray.wallThickness / 2;
    let nearPost = 9;
    let nearPole = 9;
    let last = nearCornerAt(0);
    for (let i = 1; i <= 4000; i++) {
      const u = i / 4000;
      const k = nearCornerAt(u);
      assert(k >= 0 && k <= 1, `the swing is ${k} at ${u}`);
      // Eased in and out: a skater never steps sideways.
      assert(Math.abs(k - last) * NEAR_SWING < 0.002, `a skater steps sideways at ${u}`);
      last = k;
      for (const weave of [-1, 1]) {
        loopAt(u, P, weave * 0.05 * (1 - k) + NEAR_SWING * k);
        if (P.z < 3) continue;
        const ax = Math.abs(P.x);
        nearPost = Math.min(nearPost, Math.hypot(Math.max(Math.abs(ax - cornerX) - post, 0), Math.max(Math.abs(P.z - cornerZ) - post, 0)));
        nearPole = Math.min(nearPole, Math.hypot(ax - RETREAT_POST_XS[1], P.z - RETREAT_POST_Z) - 0.07);
      }
    }
    note(`${WHAT.name}: a skater passes ${nearPost.toFixed(2)} from the near corner post and ${nearPole.toFixed(2)} from the shelter's post; a coat is ${coat.toFixed(2)} round`);
    assert(nearPost > coat + 0.02, `a skater's coat goes through the near corner post: ${nearPost.toFixed(3)} away`);
    assert(nearPole > coat + 0.02, `a skater's coat goes through the shelter's post: ${nearPole.toFixed(3)} away`);
    // Only there: down the sides, behind the booth and across the front the skaters are on the middle line, weaving.
    for (const u of [0.1, 0.3, 0.4, 0.5, 0.7, 0.9]) assertEqual(nearCornerAt(u), 0, `the skaters swing out at ${u} of the way round`);
    assert(/nearCornerAt\(lapAt\(t, index\)\)/.test(life) && /NEAR_SWING \* tight/.test(life), 'the skaters do not take the swing');
  });

  test('a skater is a bobble hat, two shoulders, two mittens and two blades, and big enough to see', () => {
    for (const kind of SKATERS) {
      const geo = fuse(skaterParts(kind));
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      // Skates on the ice, and a hat (or a helmet) on top.
      assert(Math.abs(b.min.y) < 0.012, `the ${kind}'s skates are off the ice`);
      assert(b.max.y > 0.48 && b.max.y <= SKATER.height + 0.005, `the ${kind} is ${b.max.y.toFixed(2)} tall`);
      assert(b.max.x - b.min.x <= (kind === 'spinner' ? 0.5 : SKATER.span + 0.03), `the ${kind} is ${(b.max.x - b.min.x).toFixed(2)} across`);
      assert(geo.getAttribute('position').count < 4000, `the ${kind} is ${geo.getAttribute('position').count} vertices`);
      geo.dispose();
      // Nobody wears a color a dice face has.
      for (const [part, color] of Object.entries(KITS[kind])) {
        if (part === 'skin' || part === 'legs') continue;
        assert(nearestFace(hex(color)) >= 30, `the ${kind}'s ${part} is ${nearestFace(hex(color)).toFixed(0)} from a face color`);
      }
    }
    // On a phone a unit of the world is about 85 points wide: a skater is a good 40 points tall and 25 across.
    assert(SKATER_SCALE >= 1.4 && SKATER_SCALE <= 1.8, 'the skaters are specks, or giants');
    assert(SKATER.height * SKATER_SCALE > 0.8 && SKATER.span * SKATER_SCALE > 0.5, 'a skater is too small to make out');
    // The child is smaller, and the aid is in front of the child, its bar at the child's mittens.
    assert(CHILD_SCALE > 0.7 && CHILD_SCALE < 0.9, 'the child is as big as the others, or a doll');
    const aid = fuse(aidParts(ROSE, AID.width, AID.length, AID.height));
    aid.computeBoundingBox();
    assert(Math.abs(aid.boundingBox!.max.y - AID.height) < 0.03 && aid.boundingBox!.min.y > -0.001, 'the aid is not the height it says');
    assert(aid.boundingBox!.max.x - aid.boundingBox!.min.x > 0.28 && aid.boundingBox!.max.z - aid.boundingBox!.min.z > 0.25, 'the aid is too slight to be seen from above');
    aid.dispose();
    assert(AID.ahead > AID.length / 2 + 0.08 && /aid\.translate\(0, 0, AID\.ahead\)/.test(life), 'the aid is not out in front of the child');
    // A scarf's tail lies out behind, in two halves, striped.
    const tail = fuse(scarfTailParts(KITS.glider, true));
    tail.computeBoundingBox();
    assert(tail.boundingBox!.max.z < 0.02 && tail.boundingBox!.min.z < -SCARF_PART, 'a scarf does not trail behind');
    tail.dispose();
    assert(new Set(Object.values(KITS).map((k) => k.coat)).size === 4 && new Set(Object.values(KITS).map((k) => k.scarf)).size === 4, 'two skaters are dressed alike');
  });

  test('the lamps twinkle without ever going out, and hang along the outside of the boards', () => {
    const lamps = lampSpots();
    assertEqual(lamps.length, (2 * LAMPS.spansLong + 2 * LAMPS.spansShort) * LAMPS.perSpan, 'how many lamps');
    assert(lamps.length >= 60 && lamps.length <= 120, `there are ${lamps.length} lamps`);
    for (const l of lamps) {
      // On the outer half of a wall's top, above it, never over the floor and never out over the loop.
      const overX = Math.abs(l.p[0]);
      const overZ = Math.abs(l.p[2]);
      assert(overX > CX || overZ > CZ, `a lamp hangs over the floor at (${l.p[0].toFixed(2)}, ${l.p[2].toFixed(2)})`);
      assert(overX < outX + 0.001 && overZ < outZ + 0.001, 'a lamp hangs out over the loop');
      assert(l.p[1] > WH + 0.2 && l.p[1] < WH + LAMPS.rise, `a lamp hangs at ${l.p[1].toFixed(2)}`);
      assert(l.set >= 0 && l.set < LAMP_SETS && l.hue >= 0 && l.hue < LAMP_HUES.length, 'a lamp is in no set, or has no color');
    }
    for (let k = 0; k < LAMP_SETS; k++) assert(lamps.filter((l) => l.set === k).length >= lamps.length / LAMP_SETS - 1, `set ${k} is short of lamps`);
    for (let h = 0; h < LAMP_HUES.length; h++) assert(lamps.some((l) => l.hue === h), `no lamp is ${LAMP_HUES[h]}`);
    // Each set swells and fades in its own time: never off, never a flash, and no two sets together.
    for (let k = 0; k < LAMP_SETS; k++) {
      let lo = 9;
      let hi = 0;
      for (let t = 0; t < 60; t += 0.05) {
        lo = Math.min(lo, twinkleAt(t, k));
        hi = Math.max(hi, twinkleAt(t, k));
      }
      assert(lo >= 0.6 && hi <= 1.0001 && hi - lo > 0.3, `set ${k} goes from ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
      assert(jump((t) => twinkleAt(t, k), 60) < 0.02, `set ${k} flickers`);
    }
    assert(Math.abs(twinkleAt(3, 0) - twinkleAt(3, 1)) > 0.01 || Math.abs(twinkleAt(9, 0) - twinkleAt(9, 1)) > 0.01, 'two sets twinkle together');
    assert(LAMP_R >= 0.035 && LAMP_R <= 0.06, 'a lamp is a pinprick, or a balloon');
    // Three draw calls for all of them, and no pool of light on the ground (the review: additive discs read as blotches).
    assertEqual((life.match(/<instancedMesh/g) ?? []).length, 2, 'the lamps and the steam are not instanced');
    assert(!/AdditiveBlending/.test(life) && !/AdditiveBlending/.test(code('src/arena/icerinkBoard.tsx')), 'there is a pool of light somewhere');
  });

  test('the steam swells out of the urn, drifts up and away from the board, and thins to nothing', () => {
    assert(PUFFS >= 3 && PUFFS <= 6, 'the urn has no steam, or a cloud of it');
    for (let i = 0; i < PUFFS; i++) for (let j = i + 1; j < PUFFS; j++) assert(Math.abs(puffAt(1.3, i) - puffAt(1.3, j)) > 0.5 / PUFFS, 'two puffs start together');
    assert(puffSize(0) === 0 && puffSize(1) === 0, 'a puff appears, or goes, at once');
    let biggest = 0;
    for (let k = 0; k <= 1; k += 0.01) {
      biggest = Math.max(biggest, puffSize(k));
      assert(Math.abs(puffSize(k + 0.01) - puffSize(k)) < 0.08, 'a puff pops');
    }
    assert(biggest > 0.9, 'a puff never fills out');
    assert(PUFF_SECONDS >= 3 && PUFF_SECONDS <= 9 && PUFF_RISE > 0.3 && PUFF_RISE < 0.8, 'the steam shoots up, or hangs');
    // It leaves from the urn's lid, which is where the hut's urn really is, and goes away from the floor.
    const hut = fuse(hutParts());
    const pos = hut.getAttribute('position');
    let lid = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.hypot(pos.getX(i) - URN.x, pos.getZ(i) - URN.z) < 0.04) lid = Math.max(lid, pos.getY(i));
    }
    hut.dispose();
    assert(Math.abs(lid - URN.top) < 0.04, `the urn's lid is at ${lid.toFixed(2)}, the steam leaves from ${URN.top}`);
    assert(/V\.set\(-CX \+ URN\.x - k \* 0\.\d+/.test(life) && /-CZ \+ URN\.z - k \* 0\.\d+/.test(life), 'the steam drifts in over the floor');
  });
});

suite(`${WHAT.name} · the boards, the corners and what stands about`, () => {
  test('the boards go round all four walls, stay on them, and stand under a centimetre proud inside', () => {
    const whole = fuse(boardParts());
    const pos = whole.getAttribute('position');
    let top = 0;
    const sides = { left: 0, right: 0, far: 0, near: 0 };
    const faces = { left: 0, right: 0, far: 0, near: 0 };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      top = Math.max(top, y);
      assert(Math.abs(x) < outX + 0.02 && Math.abs(z) < outZ + 0.02, 'a piece of the boards is out over the loop');
      // Nothing hangs over the tray: on an inner face it is under a centimetre proud, at any height.
      assert(Math.abs(x) > inX - 0.0101 || Math.abs(z) > inZ - 0.0101, `a piece of the boards is ${(inX - Math.abs(x)).toFixed(3)} out over the floor`);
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
    note(`${WHAT.name}: the boards are ${pos.count} vertices in one draw call (on the wall tops: left ${sides.left}, right ${sides.right}, far ${sides.far}, near ${sides.near})`);
    // The review of 14 Dec 2026: keep wall geometry near 47,000 vertices.
    assert(pos.count <= 47000, `the walls are ${pos.count} vertices`);
    assert(pos.count > 6000, 'the walls are bare');
    for (const [side, n] of Object.entries(sides)) assert(n > 400, `the ${side} wall's ledge is bare (${n})`);
    // The two long walls are set out alike.
    assert(Math.abs(sides.left - sides.right) < sides.left * 0.25, `the long walls differ: ${sides.left} and ${sides.right}`);
    // The panels are on the three faces a player sees, and not on the one nobody does.
    assert(faces.left > 100 && faces.right > 100 && faces.far > 60, `a seen face has no panels on it: ${JSON.stringify(faces)}`);
    assertEqual(faces.near, 0, 'something is drawn on the face nobody sees');
    assert(Math.abs(faces.left - faces.right) < faces.left * 0.25, 'the two long walls are panelled differently');
    // The lamp posts are the tallest things on a wall, and low.
    assert(top > WH + LAMPS.rise - 0.01 && top < WH + LAMPS.rise + 0.06, `the top of the walls is ${top.toFixed(2)}`);
    assert(RAIL_R > 0.025 && RAIL_R < 0.055, 'the rail is a thread, or a drainpipe');
    assert(KICK_H > 0.12 && KICK_H < 0.3, 'the kick plate is a line, or half the board');
    whole.dispose();
    assert(BAYS_LONG === 10 && BAYS_SHORT === 5, 'the walls are not ten boards and five');
  });

  test('the ledge is lived on: one big thing left on every board of it', () => {
    assertEqual(LONG_THINGS.length, BAYS_LONG - 1, 'a board of a long wall has nothing on it (the first is under the hut or the bay)');
    assert(new Set(LEDGE_THINGS).size >= 7, 'the same few things lie everywhere');
    for (const thing of ['skates', 'scarf', 'mittens', 'cocoa', 'hat', 'bottles']) assert(LEDGE_THINGS.includes(thing as (typeof LEDGE_THINGS)[number]), `no ${thing} on the ledge`);
    // No two boards in a row carry the same thing.
    for (let i = 1; i < LONG_THINGS.length; i++) assert(LONG_THINGS[i] !== LONG_THINGS[i - 1], 'two boards in a row carry the same thing');
    // A family rink: nothing of a hockey game is left lying.
    const board = code('src/arena/icerinkBoard.tsx');
    for (const word of ['stick', 'puck', 'goal', 'penguin', 'mascot']) assert(!new RegExp(`\\b${word}`, 'i').test(board), `the boards have a ${word}`);
    // A skate lies on its side, so that from above it is a boot and a blade: flat, longer than tall.
    const skate = fuse(skateParts(CREAM));
    skate.computeBoundingBox();
    const b = skate.boundingBox!;
    assert(b.max.y < 0.05 && b.max.x - b.min.x > 0.28 && b.max.z - b.min.z > 0.24, 'a skate is not lying on its side');
    skate.dispose();
    // A snowflake has six arms.
    const flake = fuse(snowflakeParts(0.2, CREAM));
    flake.computeBoundingBox();
    assert(Math.abs(flake.boundingBox!.max.z - 0.2) < 0.02 && flake.boundingBox!.max.x > 0.15 && flake.boundingBox!.max.x < 0.2, 'the snowflake is not six-armed');
    flake.dispose();
  });

  test('the paints are the rink\'s own, and the boards are not white', () => {
    for (const paint of [...PAINTS, KICK]) {
      assert(nearestFace(hex(paint)) >= 38, `${paint} is ${nearestFace(hex(paint)).toFixed(0)} from a face color`);
    }
    assertEqual(new Set(PAINTS).size, 5, 'the paints');
    for (const p of [ROSE, SEAFOAM, MUSTARD, PLUM, SKY]) assert(PAINTS.includes(p), `${p} is not one of the paints`);
    // The review of 14 Dec 2026: a near-white surface becomes the brightest thing on the screen. Rink boards
    // are white; these are toned to a gray cream well under an ivory dice.
    const boardL = lab(hex(BOARD))[0];
    assert(boardL < lab(IVORY)[0] - 14 && boardL > 62, `the boards are L ${boardL.toFixed(0)}`);
    assert(apart(hex(BOARD), IVORY) >= 15, 'the boards are the dice\'s own ivory');
    // The panels are shapes, eight of them.
    assert(new Set(PANEL_SHAPES).size >= 7, 'the panels are one shape');
  });

  test('the hut and the resurfacer stand on their corners, and nothing of them is over the tray', () => {
    const pieces: [string, THREE.BufferGeometry, number][] = [['hut', fuse(hutParts()), -1], ['resurfacer\'s bay', fuse(bayParts()), 1]];
    for (const [name, geo, side] of pieces) {
      const pos = geo.getAttribute('position');
      let top = 0;
      for (let i = 0; i < pos.count; i++) {
        const x = side * CX + pos.getX(i);
        const z = -CZ + pos.getZ(i);
        top = Math.max(top, pos.getY(i));
        // (A corner's slab and what stands on it come a hand over the tray's own corner, as every board's corner piece does, well above any dice.)
        assert(Math.abs(x) > inX - 0.115 || z < -inZ + 0.115, `the ${name} hangs over the floor`);
        // Below the wall's top only the pier's own corner is there, as it is on every board.
        if (Math.abs(x) < inX - 0.07 || z > -inZ + 0.07) assert(Math.abs(x) > inX - 0.02 || z < -inZ + 0.02 || pos.getY(i) > WH - 0.001, `the ${name} comes down into the tray`);
        assert(Math.abs(x) < outX + 0.2 && z > -outZ - 0.24, `the ${name} is off its corner`);
      }
      assert(top > WH + 0.5 && top < 2.5, `the ${name} is ${top.toFixed(2)} tall`);
      assert(pos.count < 9000, `the ${name} is ${pos.count} vertices`);
      geo.dispose();
    }
    assert(HUT.awning - WH < 1.05 && HUT.counter - WH > 0.25, 'the hut is a tower, or has no counter');
    // The machine is a plain box of a thing: a tank in front, a bench behind, four wheels, and nobody's name on it.
    const machine = fuse(machineParts());
    machine.computeBoundingBox();
    const m = machine.boundingBox!;
    assert(m.max.z - m.min.z > (m.max.x - m.min.x) * 1.4 && m.max.y < 0.6, 'the machine is not long and low');
    machine.dispose();
    const board = code('src/arena/icerinkBoard.tsx');
    assert(/left \? <Hut \/> : <Bay \/>/.test(board), 'the corners are not the hut and the bay');
  });

  test('what is on the posts lies flat, and what stands about is small enough for where it stands', () => {
    for (const [name, parts] of [['mittens', postMittenParts()], ['mug', postMugParts()]] as const) {
      const geo = fuse(parts);
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(b.max.y < 0.27, `the ${name} on its post stands ${b.max.y.toFixed(2)} high`);
      assert(b.max.x - b.min.x <= 0.9 && b.max.z - b.min.z <= 0.9, `the ${name} on its post is over 0.9 across`);
      geo.dispose();
    }
    const props: [string, THREE.BufferGeometry, number, number][] = [
      ['bench', fuse(benchParts(3)), 0.9, 0.55],
      ['rack of aids', fuse(aidRackParts(3)), 0.5, 1.25],
      ['lockers', fuse(lockerParts(3)), 1.0, 0.4],
      ['banner', fuse(bannerParts(3)), 0.95, 0.5],
    ];
    for (const [name, geo, wide, long] of props) {
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      assert(b.max.x - b.min.x <= wide + 0.001, `the ${name} is ${(b.max.x - b.min.x).toFixed(2)} wide`);
      assert(b.max.z - b.min.z <= long + 0.001, `the ${name} is ${(b.max.z - b.min.z).toFixed(2)} long`);
      assert(b.min.y > -0.011 && b.max.y < 0.8, `the ${name} is in the ground, or ${b.max.y.toFixed(2)} tall`);
      assert(geo.getAttribute('position').count < 6000, `the ${name} is ${geo.getAttribute('position').count} vertices`);
      geo.dispose();
    }
  });
});

suite(`${WHAT.name} · the ice, the matting, the stone and the hole`, () => {
  test('the floor is evening ice: dark, an indigo navy going to ice blue, even, and a dice of any color shows on it', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
    /** The mean of a square patch `size` across with its near left corner at (x, y). */
    const patch = (x: number, y: number, size: number) => {
      const c = [0, 0, 0];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / (size * size);
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // Open ice, from the player's end to the middle of the rink and from side to side.
    const spots: [number, number][] = [[20, 20], [50, 20], [84, 20], [20, 50], [50, 52], [84, 50], [30, 82], [80, 82], [30, 118], [80, 118]];
    const ice = spots.map(([x, y]) => patch(x, y, 8));
    let worstIvory = 999;
    let worstFace = 999;
    ice.forEach((c, i) => {
      // Not pale (the owner turns down pale floors, and three boards are snow already), and not a black one either.
      assert(sum(c) < 300, `the ice is pale at ${spots[i]}: ${c.map(Math.round)}`);
      assert(sum(c) > 205, `the ice is nearly black at ${spots[i]}: ${c.map(Math.round)}`);
      // Blue first, and a color, not a gray.
      assert(c[2] > c[0] + 45 && c[2] > c[1] + 25, `the ice is not blue at ${spots[i]}: ${c.map(Math.round)}`);
      assert(lab(c)[0] > 22 && lab(c)[0] < 44, `the ice is L ${lab(c)[0].toFixed(0)} at ${spots[i]}`);
      // Ivory dice, and every face of them, read on it: Blue and Purple most of all on a blue floor.
      worstIvory = Math.min(worstIvory, apart(c, IVORY));
      worstFace = Math.min(worstFace, nearestFace(c));
      assert(apart(c, IVORY) >= 60, `the ice is only ${apart(c, IVORY).toFixed(0)} from an ivory dice at ${spots[i]}`);
      for (const [name, face] of Object.entries(FACES)) {
        // (The review of 14 Dec 2026: the floor was a blue violet 49 from the Purple face and 51 from the Blue. It is navy now, and further.)
        assert(apart(c, hex(face)) >= 54, `the ice is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face at ${spots[i]}`);
      }
    });
    note(`${WHAT.name}: the ice is at least ${worstIvory.toFixed(0)} from an ivory dice in Lab and ${worstFace.toFixed(0)} from the nearest face color`);
    // One gradient: indigo navy at the player's end (blue well over green, and not the violet it was: red under green),
    // lighter and greener toward the far end but blue still, never the Aquarium's teal; no patch out of step with its neighbors.
    assert(ice[1][2] > ice[1][1] + 50 && ice[1][0] < ice[1][1] - 8, `the player's end is not an indigo navy: ${ice[1].map(Math.round)}`);
    assert(ice[8][1] > ice[8][0] + 25 && ice[8][1] > ice[1][1] + 12 && ice[8][2] > ice[8][1] + 40, `the ice does not go to an ice blue: ${ice[8].map(Math.round)}`);
    const farEnd = hex(theme.floor.b);
    assert(farEnd[2] > farEnd[1] + 30, `the far end of the ice is teal, which is the Aquarium's floor: ${theme.floor.b}`);
    for (const [a, b] of [[0, 3], [3, 6], [6, 8], [2, 5], [5, 7], [7, 9], [0, 1], [1, 2], [3, 4], [4, 5]]) {
      assert(Math.abs(sum(ice[a]) - sum(ice[b])) < 26, `the ice is blotchy between ${spots[a]} and ${spots[b]}`);
      assert(apart(ice[a], ice[b]) < 16, `the gradient jumps between ${spots[a]} and ${spots[b]}`);
    }
    // The lamps' color lies in it along the boards as a gradient: redder by the left-hand boards than the right.
    assert(patch(13, 60, 5)[0] > patch(94, 60, 5)[0] + 12, 'no rose from the left-hand lamps');
    // The painted lines, under the ice: a seafoam circle with a pale snowflake in it, a rose line across, a rose spot in a seafoam ring.
    const circle = at(73, 102);
    const centre = at(56, 102);
    const arm = at(56, 94);
    const line = at(25, 102);
    const spot = at(56, 38);
    const ring = at(63, 38);
    assert(circle[1] > circle[0] + 40 && circle[2] > circle[0] + 40, `no seafoam circle: ${circle}`);
    assert(sum(centre) > sum(ice[4]) + 160 && sum(arm) > sum(ice[4]) + 160, `no snowflake in the circle: ${centre} / ${arm}`);
    assert(line[0] > line[1] + 25 && spot[0] > spot[1] + 35, `no rose line, or no rose spot: ${line} / ${spot}`);
    assert(ring[1] > ring[0] + 30, `no ring round the spot: ${ring}`);
    // Muted: nothing painted on the ice is near a face color, and the snowflake is not white.
    for (const paint of [circle, line, spot, ring, centre]) {
      assert(nearestFace(paint) >= 38, `a painted line is ${nearestFace(paint).toFixed(0)} from a face color`);
      assert(sum(paint) < 520, `a painted line is nearly white: ${paint}`);
    }
    // The marks of skates: fine, pale, and not everywhere. Counted as pixels clearly lighter than what is round them.
    let marks = 0;
    let n = 0;
    for (let y = 14; y < 120; y++) {
      for (let x = 14; x < 98; x++) {
        const c = at(x, y);
        if (sum(c) > sum(patch(x - 3, y - 3, 7)) + 14) marks++;
        n++;
      }
    }
    note(`${WHAT.name}: ${((marks / n) * 100).toFixed(0)}% of the ice is a mark or a line`);
    assert(marks / n > 0.05 && marks / n < 0.25, `${((marks / n) * 100).toFixed(0)}% of the ice is marks`);
    const shader = readFileSync('src/arena/groundTexture.ts', 'utf8');
    assert(/dasherBoard: nightIce/.test(shader) && /dasherBoard: \{ bump: true, glow: false \}/.test(shader), 'the ice is not painted by its painter, or it glows');
  });

  test('outside is rubber matting: dark, studded, a joint between its tiles, and it repeats without a seam', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    const mean = [0, 0, 0];
    let pale = 0;
    for (let i = 0; i < px.length; i += 3) {
      for (let k = 0; k < 3; k++) mean[k] += px[i + k] / (px.length / 3);
      if (px[i] + px[i + 1] + px[i + 2] > 420) pale++;
    }
    // A dark mulberry: neither the ice's blue nor the Aquarium's navy.
    assert(mean[0] > mean[1] + 4 && mean[2] > mean[1] + 8 && mean[0] + mean[1] + mean[2] < 270, `the matting is ${mean.map(Math.round)}`);
    assert(mean[0] + mean[1] + mean[2] > 170, 'the matting is black');
    assert(pale < px.length / 3 / 200, 'the matting has pale patches in it');
    // The tiles are sixteen units square: along a joint it is darker than in the middle of a tile.
    const row = (y: number) => {
      let s = 0;
      for (let x = 0; x < 128; x++) s += px[(y * 128 + x) * 3] + px[(y * 128 + x) * 3 + 1] + px[(y * 128 + x) * 3 + 2];
      return s / 128;
    };
    assert(row(0) < row(8) - 20 && row(16) < row(24) - 20, 'no joint between the tiles');
    // It tiles: the left edge of the picture meets the right, and the top the bottom.
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 80, `the ground has a seam where it repeats (${seam})`);
  });

  test('the curling stone is speckled granite with a dark foot and a teal handle, and the hole is cut ice over water that moves', () => {
    const bump = buildMound(theme.look.mound);
    assertEqual(bump.group.children.length, 2, 'the stone is not its dome and its handle');
    const dome = bump.group.children[0] as THREE.Mesh;
    const hue = dome.geometry.getAttribute('color');
    const where = dome.geometry.getAttribute('position');
    let teal = 0;
    let dark = 0;
    let pale = 0;
    let foot = 0;
    let footDark = 0;
    for (let i = 0; i < hue.count; i++) {
      const r = hue.getX(i);
      const g = hue.getY(i);
      const b = hue.getZ(i);
      const out = Math.hypot(where.getX(i), where.getZ(i));
      if (g > r * 1.6 && b > r * 1.4) {
        teal++;
        assert(out < 0.36, 'the handle\'s plate is not in the middle of the stone');
      } else if (out < 0.8 && r + g + b < 0.3) dark++;
      else if (out < 0.8 && r > 0.5 && g > 0.5) pale++;
      // The foot: the lowest rings of the dome are dark all the way round, so the stone has an edge from overhead.
      if (out > 0.86) {
        foot++;
        if (r + g + b < 0.12) footDark++;
      }
    }
    assert(teal > 300 && dark > 200 && pale > 200, `the stone has ${teal} of plate, ${dark} dark specks and ${pale} pale ones`);
    assert(foot > 100 && footDark > foot * 0.9, `the stone has no dark foot: ${footDark} of ${foot}`);
    // The handle stands on the very top, within a dice's reach of nothing: a neck and a grip.
    const handle = bump.group.children[1] as THREE.Mesh;
    assert(handle.userData.hazard?.crown === true, 'the handle is not the stone\'s crown');
    const box = new THREE.Box3().setFromObject(handle);
    assert(Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)) < 0.3, 'the handle reaches out over the stone\'s shoulder');
    assert(box.max.z - box.min.z > (box.max.x - box.min.x) * 2, 'the handle is a knob, not a grip');
    // Teal, because a curling stone's handle is red or yellow and those are faces of the dice.
    assert(nearestFace(hex('#2fa59c')) >= 45, 'the handle is a face color');
    assert(/const HANDLE = '#2fa59c'/.test(readFileSync('src/arena/hazardShapes.ts', 'utf8')), 'the handle is not the teal that was checked');
    // Granite: gray, polished, and well lighter than the ice it sits in.
    const stone = hex(theme.look.mound.color);
    assert(Math.max(...stone) - Math.min(...stone) < 30, `the stone is not gray: ${theme.look.mound.color}`);
    assert(lab(stone)[0] > lab(hex(theme.floor.a))[0] + 25 && theme.look.mound.roughness < 0.45, 'the stone is the ice\'s own shade, or dull');
    bump.dispose();

    const hole = buildPit(theme.look.pit);
    assertEqual(hole.live.length, 1, 'the hole has nothing drawn in it');
    assert(PIT_MODES.iceCut === 29, 'the hole is not on the shader mode reserved for it');
    assertEqual(Object.values(PIT_MODES).filter((n) => n === PIT_MODES.iceCut).length, 1, 'two pits share a shader mode');
    assert(/iceCut: \{ mode: 'iceCut'/.test(code('src/arena/hazardShapes.ts')), 'the hole is not drawn as a hole in the ice');
    const shader = readFileSync('src/arena/pitShader.ts', 'utf8');
    assertEqual((shader.match(new RegExp(`#elif MODE == ${PIT_MODES.iceCut}\\b`, 'g')) ?? []).length, 2, 'the hole needs its sides AND its water');
    const sides = shader.slice(shader.indexOf(`#elif MODE == ${PIT_MODES.iceCut}`)).slice(0, 1400);
    const water = shader.slice(shader.lastIndexOf(`#elif MODE == ${PIT_MODES.iceCut}`)).slice(0, 2200);
    // Sawn sides you look down: deep enough to see, with the saw's strokes in them.
    assert(/iceCut: 0\.(4|5|6)\d*,/.test(shader), 'the hole is too shallow for its cut sides to show, or a well');
    assert(sides.includes('saw') && sides.includes('bed'), 'the sides are a flat color');
    // The water moves (never a flat slab): its swell and its glints run on the clock, and chips of ice drift on it.
    assert((water.match(/\bt \* 0\.\d+/g) ?? []).length >= 5, 'the water does not move');
    assert(water.includes('swell') && water.includes('crest') && /for \(int i = 0; i < 3; i\+\+\)/.test(water), 'the water has no swell, no glints or no ice adrift');
    // Dark water, and ice paler than it.
    const depths = lab(hex(theme.look.pit.depths))[0];
    assert(depths < 26 && lab(hex(theme.look.pit.edge))[0] > 75 && lab(hex(theme.look.pit.surface))[0] < 55, 'the water is pale, or the ice is dark');
    // What lies round it is outside the hole and low: nothing a dice has to get past but a cane.
    let pieces = 0;
    hole.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.hazard?.surface) return;
      pieces++;
      const b = new THREE.Box3().setFromObject(o);
      const over = b.min.x < 0.99 && b.max.x > -0.99 && b.min.z < 0.99 && b.max.z > -0.99;
      assert(!over || b.max.y < 0.06 || (b.max.x - b.min.x > 1.9 || b.max.z - b.min.z > 1.9), 'something stands in the hole');
      assert(b.max.y < 0.55, 'something round the hole is tall');
    });
    assert(pieces >= 10, 'the hole is a bare frame');
    for (const word of ['saw', 'blocks', 'ridge', 'flag']) assert(readFileSync('src/arena/hazardShapes.ts', 'utf8').slice(readFileSync('src/arena/hazardShapes.ts', 'utf8').indexOf('  iceCut: (kit, look) => {') - 900).slice(0, 5200).includes(word), `no ${word} by the hole`);
    hole.dispose();
  });

  test('the skate rental has skates on its pegs and a sign that swings slowly, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  skateRental: {')).slice(0, 8000);
    assert(/k\.in\('sign'/.test(design), 'the booth has no sign of its own to move');
    const swing = /live\.layers\.sign[\s\S]*?rotation\.z = (0\.\d+) \* Math\.sin\(t \* (\d\.\d+)\)/.exec(design);
    assert(swing !== null && Number(swing[1]) <= 0.2 && Number(swing[2]) <= 2, 'the sign does not swing, or thrashes');
    // Two rails of pegs, eight skates to a rail.
    assert(/\[0\.88, 0\.54\]\.forEach\(\(y, row\)/.test(design) && /span\(-1\.9, 1\.3, 8\)\.forEach/.test(design), 'the booth is not two rows of skates');
    for (const word of ['pegs', 'counter', 'bell', 'bench']) assert(design.includes(word), `the booth has no ${word}`);
    const png = readFileSync('assets/arenas/icerink.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/icerink: require\('\.\.\/\.\.\/assets\/arenas\/icerink\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere at the rink: what is on the boards is shapes', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // The panels are a snowflake, a mug, mountains, a mitten, a skate, a hat, chevrons and a star, and nothing else.
    for (const shape of PANEL_SHAPES) assert(['snowflake', 'mug', 'mountains', 'mitten', 'skate', 'hat', 'chevrons', 'star'].includes(shape), `the panels have a ${shape} on them`);
  });
});
