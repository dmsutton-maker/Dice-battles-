import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildJail } from '../src/arena/jails';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import {
  BAYS_LONG, BAYS_SHORT, benchParts, birdBathParts, BLUSH, CLIMBERS, CREAM, FAR_TOPS, fountainParts, gateArchParts, GREENS, hedgeTop, hedgeWallParts, LONG_TOPS,
  mazeHedgeParts, mazeParts, NEAR_TOPS, peacockParts, PLINTH_HIGH, POND_PADS, rabbitRunParts, roseParts, roseTubParts, RUN_SCRAPE, stoneUrnParts, sunHatParts, TAIL, TOP_RISE, TOPIARY_HIGH,
  topiaryParts, topiaryTubParts, trugParts, TUB_BALL, wheelbarrowParts, YEW,
} from '../src/arena/hedgemazeBoard';
import {
  EAR_AT, EARS_BACK, gardenerParts, HIP, kidArmParts, kidBodyParts, kidLegParts, OUTFITS, rabbitBodyParts, rabbitEarParts, SHEARS, shearParts, SHOULDER, STRIDE, TUCK_FLAT, WAVE_LIFT,
  WING, wingParts,
} from '../src/arena/hedgemazeLife';
import {
  butterflyAt, BUTTERFLIES, butterflyHeading, clippingAt, CLIPPINGS, DEAD_END, DEAD_ENDS, dropAt, dropHigh, dropOut, DROPS, FAR_KID, FAR_WALK, farKidAt, FLUTTER, FOUNTAIN,
  GARDENER, GROUND, HEDGE_HIGH, HEDGE_WIDE, HEDGES, KID, KID_LANE, KID_SCALE, KID_STOP, LANE_POINTS, lookBack, MEET_AT, NEAR_KID, NEAR_WALK, nearKidAt, OUTER_X, PACE, PART_AT,
  RABBIT, RABBIT_SLIP, rabbitHeading, rabbitHop, rabbitHops, rabbitOut, rabbitSitUp, rabbitSize, rabbitTuck, rabbitX, rabbitZ, ROUND, SNIP_ROUND, snipAt, steady, STREAMS, STRIP_X, TOPIARY, turned, walking,
  waveUp, wingFold,
} from '../src/arena/hedgemazePlace';
import { fuse } from '../src/arena/fairKit';
import type { Part } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { JAIL_SLOTS, RETREAT_POOL, RETREAT_POOL_RADIUS, RETREAT_XS, RETREAT_Z } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  The Hedge Maze's own tests (a coin-shop battlefield, 14 Dec 2026), from
  the season builders' template: what is specific to this one board. The
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.

  Its price is a placeholder until the whole shop is priced in one pass,
  so nothing here says what it costs: only that it is bought with coins.
*/
const WHAT = {
  id: 'hedgemaze',
  name: 'Hedge Maze',
  structure: 'boxHedge',
  jail: 'gardenGazebo',
  mound: 'sundial',
  pit: 'wishingWell',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'wishing well', mound: 'sundial', sink: 'Splash! A dice fell in the wishing well!' },
  blurb: 'Clipped hedges, roses and a shy rabbit.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/hedgemazeLife.tsx',
  lifeComponent: 'HedgemazeLife',
  /** Where the life is, as world points to project through the game's camera (hedgemazePlace.ts). */
  lane: LANE_POINTS.map(([x, z, h]) => [x, z, h] as [number, number, number]),
} as const;

const BOARD_FILE = 'src/arena/hedgemazeBoard.tsx';
const OWN_FILES = [WHAT.lifeFile, BOARD_FILE, 'src/arena/hedgemazePlace.ts'];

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

/** Where every vertex of a list of parts is, once fused. */
function vertices(parts: Part[]): { points: THREE.Vector3[]; count: number; box: THREE.Box3 } {
  const g = fuse(parts);
  const pos = g.getAttribute('position');
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(pos, i));
  const box = new THREE.Box3().setFromPoints(points);
  g.dispose();
  return { points, count: pos.count, box };
}
/** The colors a list of parts is painted in, as a count of vertices by hex. */
function palette(parts: Part[]): Map<string, number> {
  const g = fuse(parts);
  const hue = g.getAttribute('color');
  const seen = new Map<string, number>();
  const c = new THREE.Color();
  for (let i = 0; i < hue.count; i++) {
    const key = `#${c.setRGB(hue.getX(i), hue.getY(i), hue.getZ(i)).getHexString()}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  g.dispose();
  return seen;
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

  test('what stands in a corridor stands on its one line; the rest is beyond the gazebo', () => {
    const props = ARENA_THEMES[id].props;
    for (const p of props) {
      const inStrip = p.z > -5.8 && p.z < 4.6;
      const onLine = Math.abs(Math.abs(p.x) - STRIP_X) <= 0.12;
      const farBand = p.z <= -8.7 && Math.abs(p.x) <= 2;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      assert((inStrip && onLine) || farBand || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is in nobody's place`);
    }
    // The tub the gardener clips is where the gardener's shears reach for it.
    const tub = props.find((p) => p.kind === 'topiaryTub' && p.z > -6)!;
    assert(tub !== undefined && tub.x === TOPIARY.x && tub.z === TOPIARY.z && (tub.scale ?? 1) === 1, 'the tub is not in front of the gardener');
    // Everything the brief asked for is somewhere in the garden.
    for (const kind of ['gateArch', 'gardenBench', 'wheelbarrow', 'stoneUrn', 'topiaryTub', 'roseTub', 'birdBath']) {
      assert(props.some((p) => p.kind === kind), `no ${kind} anywhere`);
    }
    for (const p of props) {
      // Nothing stands where the children walk, or where they stand at the hedge.
      if (p.x < -2.9 && p.z > -6) assert(p.z < FAR_KID.home - 0.6 || p.z > NEAR_KID.home + 0.6, `a ${p.kind} stands in the children's corridor`);
      // Nothing stands on the gardener, or between the gardener and the tub.
      if (p.x > 2.9 && p.kind !== 'topiaryTub' && p.z > -6) assert(Math.abs(p.z - GARDENER.z) > 0.9, `a ${p.kind} stands on the gardener`);
      // The gravel across the front is the rabbit's.
      assert(p.z < RABBIT.footZ - 0.5, `a ${p.kind} stands on the gravel across the front`);
      // No prop stands in a hedge of the maze.
      for (const [x0, x1, z0, z1] of HEDGES) assert(!(p.x > x0 - 0.1 && p.x < x1 + 0.1 && p.z > z0 - 0.1 && p.z < z1 + 0.1), `a ${p.kind} at (${p.x}, ${p.z}) stands in a hedge`);
    }
  });
});

suite(`${WHAT.name} · the life`, () => {
  const life = code(WHAT.lifeFile);
  const board = code(BOARD_FILE);
  /** Something that stands still, as the corners of its triangles, nine numbers a triangle. */
  type Standing = { name: string; t: Float32Array };
  /**
   * Everything that stands still and that somebody in a corridor could
   * be behind, or be drawn over: the board's four walls and the hedge on
   * them, the two far corners, the hedges of the maze, and what stands
   * in the corridors. Where the game draws each (ThemedArena.tsx,
   * storeBoards.tsx, hedgemazeLife.tsx).
   */
  const standing = (): Standing[] => {
    const out: Standing[] = [];
    const add = (name: string, g: THREE.BufferGeometry, m: THREE.Matrix4) => {
      const flat = g.index ? g.toNonIndexed() : g;
      flat.applyMatrix4(m);
      out.push({ name, t: Float32Array.from(flat.getAttribute('position').array) });
      flat.dispose();
      if (flat !== g) g.dispose();
    };
    const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
    for (const [x0, x1, z0, z1] of [[-outX, -inX, -outZ, outZ], [inX, outX, -outZ, outZ], [-outX, outX, -outZ, -inZ], [-outX, outX, inZ, outZ]]) {
      add('board\'s hedge', new THREE.BoxGeometry(x1 - x0, WH, z1 - z0), at((x0 + x1) / 2, WH / 2, (z0 + z1) / 2));
    }
    add('top of the board\'s hedge', fuse(hedgeWallParts()), at(0, 0, 0));
    const T = TUNING.tray.wallThickness;
    add('pier and the peacock on it', fuse(peacockParts()), at(-(inX + T / 2), 0, -(inZ + T / 2)));
    add('pier and the fountain on it', fuse(fountainParts()), at(inX + T / 2, 0, -(inZ + T / 2)));
    add('maze\'s hedges', fuse(mazeParts()), at(0, GROUND, 0));
    const kinds: Record<string, (seed: number) => Part[]> = {
      stoneUrn: stoneUrnParts, topiaryTub: topiaryTubParts, roseTub: roseTubParts, birdBath: () => birdBathParts(), wheelbarrow: () => wheelbarrowParts(), gardenBench: benchParts,
    };
    for (const p of ARENA_THEMES[id].props) {
      if (!(Math.abs(p.x) > 2.9 && p.z > -6)) continue;
      assert(kinds[p.kind] !== undefined, `a ${p.kind} stands in a corridor and nothing here knows its shape`);
      const s = p.scale ?? 1;
      add(p.kind, fuse(kinds[p.kind](p.x * 13 + p.z * 7)), at(p.x, 0, p.z).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(at(0, GROUND, 0)));
    }
    return out;
  };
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
    // The maze's own hedges come with the life: without them the corridors are bare gravel.
    assert(/<MazeGrounds \/>/.test(life), 'the life does not put up the hedges of the maze');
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
    const ticks = [...life.matchAll(/\(t: number\) => \{[\s\S]*?\n    \},\n/g), ...code(BOARD_FILE).matchAll(/\(t: number\) => \{[\s\S]*?\n    \},\n/g)].map((m) => m[0]);
    assert(ticks.length >= 5, `only ${ticks.length} ticks found in the life`);
    for (const tick of ticks) {
      assert(!/\bnew\b/.test(tick), 'a tick makes something new every frame');
      assert(!/=\s*\[|=\s*\{/.test(tick), 'a tick builds an array or an object every frame');
    }
    // Everything a tick places is put in place before the first frame too.
    assertEqual((life.match(/useLayoutEffect\(/g) ?? []).length, (life.match(/useSceneryTick\(/g) ?? []).length, 'a tick with no first placing');
    assert(/useSceneryTick\(tick\);\n  useLayoutEffect\(\(\) => tick\(0\), \[tick\]\);/.test(code(BOARD_FILE)), 'the fountain\'s water is not placed before the first frame');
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
    // The butterflies too, at the widest of their rounds.
    for (const { label, camera } of cameras) {
      for (const [x, y, z] of BUTTERFLIES) {
        const r = reach(camera, x + Math.sign(x) * FLUTTER.x, y + FLUTTER.y, z);
        assert(r.x <= (label === 'iPhone 15' ? 0.93 : 1) && r.y <= 0.97, `${label}: a butterfly at (${x}, ${z}) leaves the frame`);
      }
    }
  });

  test('whoever walks keeps a steady pace: no dawdling into a stop, nothing started or stopped in a frame', () => {
    /*
      The review of 14 Dec 2026: "things that move should keep steady
      speed and spacing". A walk here is a straight run at one speed
      with a short ease into and out of it.
    */
    assert(steady(0) === 0 && Math.abs(steady(1) - 1) < 1e-9 && Math.abs(steady(0.5) - 0.5) < 1e-9, 'a walk does not go from one end to the other');
    let fastest = 0;
    let slowestInside = 9;
    for (let k = 0; k < 1; k += 0.001) {
      const v = (steady(k + 0.001) - steady(k)) / 0.001;
      fastest = Math.max(fastest, v);
      if (k > 0.11 && k < 0.889) slowestInside = Math.min(slowestInside, v);
    }
    assert(fastest < 1.13 && slowestInside > 1.1, `a walk's pace is uneven: ${slowestInside.toFixed(2)} to ${fastest.toFixed(2)} of its average`);
    // Both children walk at the same pace, and it is a walk.
    for (const [kid, walk] of [[FAR_KID, FAR_WALK], [NEAR_KID, NEAR_WALK]] as const) {
      assert(Math.abs(Math.abs(kid.end - kid.home) / walk - PACE) < 1e-9, 'the two children do not walk at one pace');
    }
    assert(PACE >= 0.3 && PACE <= 0.55, `the children go at ${PACE} units a second`);
    for (const at of [farKidAt, nearKidAt]) assert(jump(at, ROUND) < PACE * 0.05 * 1.2, 'a child jumps along the corridor in a frame');
    assert(MEET_AT - FAR_WALK >= 0 && PART_AT + FAR_WALK < ROUND - 1.5, 'the far child has no time to turn round at home');
  });

  test('the two children come up against the same hedge from its two sides at the same moment, wave over it, and go back', () => {
    // The dead end is a hedge right across the left-hand corridor, from the board's own hedge to the next one of the maze.
    const [x0, x1, z0, z1] = DEAD_END;
    assert(x0 <= -OUTER_X && x1 >= -(outX + 0.1) && x1 < -outX + 0.01, `the hedge does not close the corridor: x ${x0} to ${x1}`);
    assert(HEDGES.includes(DEAD_END), 'the dead end is not one of the maze\'s hedges');
    assert(z1 - z0 > 0.3 && z1 - z0 < 0.6, 'the hedge across the corridor is not a hedge thick');
    // Low enough to see over: a child's shoulders are above it.
    assert(HEDGE_HIGH < SHOULDER.y * KID_SCALE - 0.05, `a hedge ${HEDGE_HIGH} high hides a child whose shoulders are at ${(SHOULDER.y * KID_SCALE).toFixed(2)}`);
    // Each walks on the corridor's line, on its own side of the hedge, and never into it.
    for (let t = 0; t < ROUND; t += 0.05) {
      assert(farKidAt(t) <= z0 - 0.2 && farKidAt(t) >= FAR_KID.home - 1e-9, `the far child is in the hedge at ${t.toFixed(2)}`);
      assert(nearKidAt(t) >= z1 + 0.2 && nearKidAt(t) <= NEAR_KID.home + 1e-9, `the near child is in the hedge at ${t.toFixed(2)}`);
    }
    // (A little out from the corridor's own line: the board's hedge leans out over the corridor from the camera.)
    assertEqual(FAR_KID.x, KID_LANE, 'the far child\'s line');
    assertEqual(NEAR_KID.x, KID_LANE, 'the near child\'s line');
    assert(KID_LANE < -STRIP_X && KID_LANE > -STRIP_X - 0.12, 'the children\'s line is not the corridor\'s');
    // They arrive together, and stand there together until they part.
    for (const t of [MEET_AT + 0.01, (MEET_AT + PART_AT) / 2, PART_AT - 0.01]) {
      assert(Math.abs(farKidAt(t) - FAR_KID.end) < 1e-6 && Math.abs(nearKidAt(t) - NEAR_KID.end) < 1e-6, `they are not both at the hedge at ${t.toFixed(2)}`);
    }
    assert(Math.abs(farKidAt(MEET_AT - 0.4) - FAR_KID.end) > 0.02 && Math.abs(nearKidAt(MEET_AT - 0.4) - NEAR_KID.end) > 0.02, 'one of them is there early');
    // The wave: up only while both stand at the hedge, and down again before either turns to go.
    for (let t = 0; t < ROUND; t += 0.05) {
      if (waveUp(t) > 0.02) assert(t > MEET_AT && t < PART_AT - 1, `somebody waves at ${t.toFixed(2)}, with nobody to wave to`);
    }
    assert(waveUp((MEET_AT + PART_AT) / 2 - 0.5) > 0.98, 'nobody waves');
    assert(jump(waveUp, ROUND) < 0.3, 'an arm goes up in a frame');
    assert(WAVE_LIFT > 2 && WAVE_LIFT < 3, 'a waving arm is not up over the head');
    // Each faces the hedge while it stands there (0), and home once it has turned (1); the turn takes a second.
    for (const walk of [FAR_WALK, NEAR_WALK]) {
      const leave = MEET_AT - walk;
      const f = (t: number) => turned(t, ROUND, leave, walk, PART_AT);
      assertEqual(f(MEET_AT + 0.5), 0, 'a child has its back to the hedge it is waving over');
      assertEqual(f(PART_AT + 0.5), 1, 'a child walks home backward');
      assert(Math.abs(f(leave + walk / 2)) < 1e-9, 'a child walks out backward');
      assert(jump(f, ROUND) < 0.2, 'a child turns round in a frame');
      // And its legs go only while it walks.
      assertEqual(walking(MEET_AT + 1, ROUND, leave, walk, PART_AT), 0, 'a child walks on the spot at the hedge');
      assertEqual(walking(leave + walk / 2, ROUND, leave, walk, PART_AT), 1, 'a child slides along without walking');
    }
    assert(STRIDE > 0.3 && STRIDE < 0.8, 'a stride is a shuffle or a goose step');
  });

  test('nobody who walks touches a hedge, a pier, a topiary or a prop, as the game\'s camera sees them (David, 15 Dec 2026)', () => {
    /*
      "The person on the top left overlaps with the bush when she walks
      to the top." The camera looks down from over the middle of the
      board and leans, so what stands tall leans out over the corridors
      from it: the board's own hedge, the pier and the peacock on the
      far corner, the hedges of the maze. Beside the pier the far child
      stood under it.

      So this looks the way the camera does. A line from the camera
      through a point of somebody and on down to the gravel must meet
      nothing that stands: not before it reaches them (they would be
      hidden) and not after (they would be drawn over it). Every point
      is tried with a hand of room round it, at every step of each
      walk, and turned every way where a walker turns round.
    */
    const ROOM = 0.04;
    const still = standing();
    const eye = cameras[0].camera.position;
    for (const { label, camera } of cameras) assert(camera.position.distanceTo(eye) < 1e-6, `${label} looks from somewhere else: walk it too`);
    /** What a line from the camera through (x, y, z) meets on its way down to the gravel, if anything. */
    const meets = (near: Standing[], x: number, y: number, z: number): string | null => {
      const dx = x - eye.x;
      const dy = y - eye.y;
      const dz = z - eye.z;
      // As far as the gravel, less a finger: the beds of earth the hedges stand in are gravel too.
      const far = (GROUND + 0.02 - eye.y) / dy;
      for (const { name, t } of near) {
        for (let i = 0; i < t.length; i += 9) {
          const e1x = t[i + 3] - t[i];
          const e1y = t[i + 4] - t[i + 1];
          const e1z = t[i + 5] - t[i + 2];
          const e2x = t[i + 6] - t[i];
          const e2y = t[i + 7] - t[i + 1];
          const e2z = t[i + 8] - t[i + 2];
          const px = dy * e2z - dz * e2y;
          const py = dz * e2x - dx * e2z;
          const pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-12) continue;
          const tx = eye.x - t[i];
          const ty = eye.y - t[i + 1];
          const tz = eye.z - t[i + 2];
          const u = (tx * px + ty * py + tz * pz) / det;
          if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y;
          const qy = tz * e1x - tx * e1z;
          const qz = tx * e1y - ty * e1x;
          const v = (dx * qx + dy * qy + dz * qz) / det;
          if (v < 0 || u + v > 1) continue;
          const at = (e2x * qx + e2y * qy + e2z * qz) / det;
          if (at > 1e-4 && at < far) return `${at < 1 ? 'is behind' : 'is drawn over'} the ${name}`;
        }
      }
      return null;
    };
    /** Somebody standing at (x, z), turned `yaw`: every point of them against everything that stands near. */
    const clear = (who: string, points: readonly (readonly [number, number, number])[], x: number, z: number, yaw: number) => {
      const near = still
        .map(({ name, t }) => {
          const kept: number[] = [];
          for (let i = 0; i < t.length; i += 9) {
            const cx = (t[i] + t[i + 3] + t[i + 6]) / 3;
            const cz = (t[i + 2] + t[i + 5] + t[i + 8]) / 3;
            if (Math.abs(cx - x) < 1.6 && cz > z - 2.2 && cz < z + 1.6) kept.push(...t.subarray(i, i + 9));
          }
          return { name, t: Float32Array.from(kept) };
        })
        .filter(({ t }) => t.length > 0);
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      for (const [px, py, pz] of points) {
        const wx = x + px * cos + pz * sin;
        const wz = z - px * sin + pz * cos;
        for (const [ox, oz] of [[0, 0], [ROOM, 0], [-ROOM, 0], [0, ROOM], [0, -ROOM]]) {
          const what = meets(near, wx + ox, GROUND + py, wz + oz);
          assert(what === null, `the ${who}, at z ${z.toFixed(2)} and turned ${yaw.toFixed(1)}, ${what}`);
        }
      }
    };
    /** Every third corner of a figure standing at rest, scaled: the body, and whatever hangs from it. */
    const figure = (scale: number, body: Part[], hung: [Part[], number, number, number][] = [], keep: (v: THREE.Vector3) => boolean = () => true) => {
      const out: [number, number, number][] = [];
      const take = (parts: Part[], dx: number, dy: number, flip: number) => {
        vertices(parts).points.forEach((v, i) => {
          if (i % 3 === 0 && keep(v)) out.push([(v.x * flip + dx) * scale, (v.y + dy) * scale, v.z * scale]);
        });
      };
      take(body, 0, 0, 1);
      for (const [parts, dx, dy, flip] of hung) take(parts, dx, dy, flip);
      return out;
    };
    const child = (which: 'far' | 'near') =>
      figure(KID_SCALE, kidBodyParts(OUTFITS[which]), [
        [kidArmParts(OUTFITS[which]), SHOULDER.x, SHOULDER.y, 1],
        [kidArmParts(OUTFITS[which]), -SHOULDER.x, SHOULDER.y, -1],
        [kidLegParts(OUTFITS[which]), HIP.x, HIP.y, 1],
        [kidLegParts(OUTFITS[which]), -HIP.x, HIP.y, 1],
      ]);
    const TURNS = [0, Math.PI / 4, Math.PI / 2, (Math.PI * 3) / 4];
    for (const [who, kid, points] of [['far child', FAR_KID, child('far')], ['near child', NEAR_KID, child('near')]] as const) {
      assert(points.length > 150, `the ${who} is measured by ${points.length} points`);
      const lo = Math.min(kid.home, kid.end);
      const hi = Math.max(kid.home, kid.end);
      // All along the walk, facing along it; and turned every way at each end, where it turns round.
      for (let z = lo; z <= hi + 1e-9; z += (hi - lo) / 14) clear(who, points, kid.x, z, 0);
      for (const z of [kid.home, kid.end]) for (const yaw of TURNS) clear(who, points, kid.x, z, yaw);
    }
    /*
      The gardener's business is with the ball of box: the arms and the
      shears reach over it. The gardener's own hat, body and legs do not:
      the hat stays on the gravel short of the tub, standing at the tub
      and standing back from it.
    */
    const gardener = figure(GARDENER.scale, gardenerParts(), [], (v) => v.z < 0.09 || v.y > 0.47);
    assert(gardener.length > 100, `the gardener is measured by ${gardener.length} points`);
    for (const back of [0, 0.1]) clear('gardener', gardener, GARDENER.x, GARDENER.z + back, Math.PI);
    // In plan too: nobody's place is within a body's width of a hedge of the maze.
    for (const [who, x, z0, z1, half] of [
      ['far child', FAR_KID.x, FAR_KID.home, FAR_KID.end, (KID.span / 2) * KID_SCALE],
      ['near child', NEAR_KID.x, NEAR_KID.end, NEAR_KID.home, (KID.span / 2) * KID_SCALE],
      ['gardener', GARDENER.x, GARDENER.z, GARDENER.z + 0.1, 0.15 * GARDENER.scale],
    ] as const) {
      for (const [hx0, hx1, hz0, hz1] of HEDGES) {
        const overX = x + half + 0.03 > hx0 && x - half - 0.03 < hx1;
        const overZ = z1 + half + 0.03 > hz0 && z0 - half - 0.03 < hz1;
        assert(!(overX && overZ), `the ${who} walks into the hedge at (${hx0}, ${hz0})`);
      }
    }
    // The far child turns round short of the pier on the far corner, by her own height and more.
    assert(FAR_KID.home > -(inZ + TUNING.tray.wallThickness / 2) + 0.35 + KID.height * KID_SCALE * 0.6, `the far child goes up beside the corner pier, to z ${FAR_KID.home}`);
    // And each stops short of the hedge between them by more than half its own width, with room to turn.
    assert(KID_STOP.far > (KID.span / 2) * KID_SCALE + 0.25 && KID_STOP.near > (KID.span / 2) * KID_SCALE + 0.25, 'a child stops against the hedge');
    assertEqual(FAR_KID.end, DEAD_END[2] - KID_STOP.far, 'where the far child stops');
    assertEqual(NEAR_KID.end, DEAD_END[3] + KID_STOP.near, 'where the near child stops');
  });

  test('a child is a hat or a head of hair, two shoulders, two arms and two legs, and big enough to see', () => {
    for (const which of ['far', 'near'] as const) {
      const outfit = OUTFITS[which];
      const body = vertices(kidBodyParts(outfit));
      // From above: the shoulders are the widest thing, wider than the head; the hat is wider than the head it is on.
      assert(Math.abs(body.box.max.x - body.box.min.x - KID.span) < 0.03, `the ${which} child is ${(body.box.max.x - body.box.min.x).toFixed(2)} across, not ${KID.span}`);
      assert(Math.abs(body.box.max.y - KID.height) < 0.04, `the ${which} child is ${body.box.max.y.toFixed(2)} tall, not ${KID.height}`);
      const arm = vertices(kidArmParts(outfit));
      const leg = vertices(kidLegParts(outfit));
      assert(arm.box.min.y < -0.14 && arm.box.max.y < 0.04, 'an arm does not hang from its shoulder');
      assert(Math.abs(leg.box.min.y + HIP.y) < 0.02, `a leg ends ${(leg.box.min.y + HIP.y).toFixed(2)} off the ground`);
      // No two wear the same thing, and nothing either wears is a face color.
      for (const c of [outfit.top, outfit.bottom]) {
        for (const [name, face] of Object.entries(FACES)) assert(apart(hex(c), hex(face)) >= 28, `the ${which} child's ${c} is ${apart(hex(c), hex(face)).toFixed(0)} from the ${name} face`);
      }
    }
    assert(OUTFITS.far.hat && !OUTFITS.near.hat && OUTFITS.far.top !== OUTFITS.near.top, 'the two children cannot be told apart from above');
    // On the ground: a child stands about as high as the board's own hedge is thick, bigger than life beside the benches.
    assert(KID.height * KID_SCALE > 0.75 && KID.height * KID_SCALE < 1.0, `a child stands ${(KID.height * KID_SCALE).toFixed(2)} high`);
  });

  test('the gardener snips four times, stands back to look, and never clips anything but the ball of box', () => {
    // Four snips, each open and shut, then the shears held nearly shut while the gardener looks.
    let snips = 0;
    let open = false;
    for (let t = 0; t < SNIP_ROUND; t += 0.01) {
      const now = snipAt(t) > 0.6;
      if (now && !open) snips++;
      open = now;
    }
    assertEqual(snips, 4, 'the snips in a round');
    assert(jump(snipAt, SNIP_ROUND) < 0.3 && jump(lookBack, SNIP_ROUND) < 0.25, 'the shears or the gardener move in a frame');
    for (let t = 0; t < SNIP_ROUND; t += 0.05) {
      assert(snipAt(t) >= 0 && snipAt(t) <= 1 && lookBack(t) >= 0 && lookBack(t) <= 1, 'the shears open past their hinge');
      if (lookBack(t) > 0.5) assert(snipAt(t) < 0.5, 'the gardener snips at the air while standing back');
    }
    assert(lookBack(5.3) > 0.9 && lookBack(2) === 0, 'the gardener never stands back to look');
    // The gardener stands on the corridor's line facing the tub, the shears reaching the ball and no further than its middle.
    assertEqual(GARDENER.x, TOPIARY.x, 'the gardener is not in line with the tub');
    const tip = GARDENER.z - (SHEARS.z + SHEARS.blade) * GARDENER.scale;
    const pivot = GARDENER.z - SHEARS.z * GARDENER.scale;
    assert(tip < TOPIARY.z + TUB_BALL.r && tip > TOPIARY.z, `the shears stop ${(tip - TOPIARY.z - TUB_BALL.r).toFixed(2)} short of the ball, or go through it`);
    assert(pivot > TOPIARY.z + TUB_BALL.r * 0.75, 'the gardener\'s hands are inside the ball');
    assert(Math.abs(SHEARS.y * GARDENER.scale - TUB_BALL.y) < TUB_BALL.r, 'the shears are held over the ball or under it');
    // A wide straw hat is most of what the camera sees; the arms and the shears show beyond its brim.
    const body = vertices(gardenerParts());
    const hat = vertices(sunHatParts(0.15));
    assert(body.box.max.z > hat.box.max.x + 0.05, 'the gardener\'s arms do not show beyond the hat');
    assert(vertices(shearParts()).box.max.z > SHEARS.blade * 0.95, 'the shears have no blades');
    assert(SHEARS.open > 0.3 && SHEARS.open < 0.8, 'the shears do not open, or open flat');
    // The clippings: each grows out of nothing and thins to nothing, and no two fall together.
    for (let i = 0; i < CLIPPINGS; i++) {
      for (let t = 0; t < 5; t += 0.05) assert(clippingAt(t, i) >= 0 && clippingAt(t, i) < 1, 'a clipping is nowhere');
      for (let j = 0; j < i; j++) assert(Math.abs(clippingAt(1, i) - clippingAt(1, j)) > 0.2, 'two clippings fall together');
    }
    assert(/Math\.sin\(Math\.min\(1, k \* 1\.2\) \* PI\)/.test(life), 'a clipping appears or goes in a frame');
  });

  test('the rabbit slips out from under the near hedge, hops along the gravel, sits up, and slips back under where it came out: never there or gone in the open', () => {
    /*
      David, 15 Dec 2026: "The animal on bottom just disappears." It
      used to shrink to nothing on the gravel in front of the hedge.
      Now it lies up inside the hedge's own thickness, behind the
      hedge's face and under its top from any camera, and whenever any
      of it is outside the hedge it is its tucked size or bigger.
    */
    const body = vertices(rabbitBodyParts());
    const ear = vertices(rabbitEarParts());
    let seen = 0;
    let n = 0;
    let inside = 0;
    let halfway = 0;
    let lowest = 9;
    for (let t = 0; t < RABBIT.round; t += 0.01) {
      const k = rabbitOut(t);
      const size = rabbitSize(t);
      n++;
      if (size > 0.5) seen++;
      const x = rabbitX(k);
      const z = rabbitZ(k);
      const yaw = rabbitHeading(t);
      const tuck = rabbitTuck(k);
      assert(size >= 0 && size <= 1 && tuck >= 0 && tuck <= 1, 'the rabbit is bigger than itself');
      assert(Math.abs(x) < inX, `the rabbit is at x ${x.toFixed(2)}`);
      assert(rabbitHop(k) >= 0 && rabbitHop(k) <= 0.14, 'the rabbit leaps');
      // Where all of it is, as the life draws it: turned, tucked flat, its ears laid back.
      let zLo = 9;
      let zHi = -9;
      let top = 0;
      const lean = -0.5 - EARS_BACK * tuck;
      const put = (px: number, py: number, pz: number) => {
        const s = RABBIT.scale * size;
        const wz = z + s * (-px * Math.sin(yaw) + pz * Math.cos(yaw));
        zLo = Math.min(zLo, wz);
        zHi = Math.max(zHi, wz);
        top = Math.max(top, s * py * (1 - TUCK_FLAT * tuck));
      };
      for (const v of body.points) put(v.x, v.y, v.z);
      for (const side of [-1, 1]) for (const v of ear.points) put(side * EAR_AT.x + v.x, EAR_AT.y + v.y * Math.cos(lean) - v.z * Math.sin(lean), EAR_AT.z + v.y * Math.sin(lean) + v.z * Math.cos(lean));
      // Never through the hedge and onto the board, and never among the pads.
      assert(zLo > inZ + 0.01, `the rabbit comes through the hedge onto the board at ${t.toFixed(2)} (z ${zLo.toFixed(2)})`);
      assert(zHi < RETREAT_Z - 0.3, `the rabbit is among the pads at ${t.toFixed(2)}`);
      lowest = Math.min(lowest, zLo);
      const hidden = zHi < outZ - 0.003 && top < WH - 0.2;
      // THE POINT: with any of it outside the hedge, it is a whole rabbit, tucked or full size. It is less only inside.
      if (!hidden) assert(size >= RABBIT.tucked - 1e-9, `the rabbit is ${(size * 100).toFixed(0)}% of itself out in the open at ${t.toFixed(2)}`);
      if (size < RABBIT.tucked - 1e-9) {
        assert(hidden && k === 0, `the rabbit shrinks away where it can be seen, at ${t.toFixed(2)}`);
        assert(Math.abs(x - RABBIT.burrowX) < 1e-9 && Math.abs(z - RABBIT.burrowZ) < 1e-9, 'the rabbit vanishes somewhere other than under the hedge');
      }
      if (hidden) inside++;
      else if (zLo < outZ) halfway++;
      // Clear of the hedge it is full size, on the ground between hops, and not tucked.
      if (zLo > outZ + 0.02 && k >= RABBIT_SLIP) assert(size === 1 && tuck === 0, 'the rabbit is tucked, or small, out on the gravel');
      // Under the hedge, and half under it, it goes straight in or straight out, flat to the ground: no hop, no turn.
      if (zLo < outZ) {
        assert(rabbitHop(k) === 0, 'the rabbit hops into the hedge');
        if (size > 0.01) assert(Math.abs(Math.sin(yaw)) < 1e-9, 'the rabbit goes under the hedge sideways');
      }
    }
    note(`${WHAT.name}: the rabbit is out ${((seen / n) * 100).toFixed(0)}% of the time, wholly under the hedge ${((inside / n) * 100).toFixed(0)}%, half under ${((halfway / n) * 100).toFixed(0)}%; it never comes nearer the board than ${(lowest - inZ).toFixed(2)} inside the hedge`);
    assert(seen / n > 0.6 && seen / n < 0.9, `the rabbit is out ${((seen / n) * 100).toFixed(0)}% of the time`);
    // Going under takes long enough to watch, twice a round: a moment or more each way with the hedge's face across its back.
    assert(halfway * 0.01 > 0.8 && halfway * 0.01 < 3, `the rabbit is half under the hedge for ${(halfway * 0.01).toFixed(2)} s of a round`);
    assert(inside * 0.01 > 1.5, 'the rabbit is never away');
    // Nothing happens in a frame: not its size, not where it is.
    assert(jump(rabbitSize, RABBIT.round) < 0.25, 'the rabbit appears in a frame');
    assert(jump((t) => rabbitX(rabbitOut(t)), RABBIT.round) < 0.04 && jump((t) => rabbitZ(rabbitOut(t)), RABBIT.round) < 0.05, 'the rabbit jumps along the gravel in a frame');
    assert(jump((t) => rabbitTuck(rabbitOut(t)), RABBIT.round) < 0.35, 'the rabbit tucks down in a frame');
    // It lies up inside the hedge, and comes out and goes in at the hedge's foot, where its run is worn.
    assert(RABBIT.burrowZ > inZ + 0.1 && RABBIT.burrowZ < outZ - 0.1, 'the rabbit does not lie up inside the hedge');
    assert(RABBIT.footZ > outZ + 0.2 && RABBIT.footZ < RABBIT.laneZ, 'the rabbit is not clear of the hedge when it starts to hop');
    assert(RABBIT.tucked >= 0.65 && RABBIT.tucked < 0.85, `under the hedge the rabbit is ${RABBIT.tucked} of itself: a speck, or too big to fit`);
    assert(Math.abs(RABBIT.laneZ - (outZ + RETREAT_Z - 0.3) / 2) < 0.25, 'the rabbit does not keep to the middle of the gravel');
    const run = vertices(rabbitRunParts());
    assert(Math.abs((run.box.min.x + run.box.max.x) / 2 - RABBIT.burrowX) < 0.01 && run.box.max.x - run.box.min.x >= 0.4, 'the worn run is not where the rabbit goes in');
    assert(run.box.min.z >= outZ - 1e-6 && run.box.max.z <= outZ + RUN_SCRAPE.out + 1e-6 && run.box.max.y < 0.2 && run.count < 150, 'the worn run is not a scrape at the hedge\'s foot');
    assert(mazeParts().length > HEDGES.length * 5 + 3 && /\[\.\.\.rabbitRunParts\(\)\]/.test(board), 'the run is not drawn with the maze');
    // The life draws it the size, the tuck and the lie of ears measured here.
    assert(/RABBIT\.scale \* rabbitSize\(t\)/.test(life) && /scale\.y = 1 - TUCK_FLAT \* tuck/.test(life) && /-0\.5 \+ up \* 0\.35 - EARS_BACK \* tuck/.test(life), 'the life does not tuck the rabbit under the hedge');
    // One arc to a hop along the gravel, down on the ground between: six of them, and none under the hedge.
    let hops = 0;
    let up = false;
    for (let k = 0; k <= 1; k += 0.001) {
      const now = rabbitHop(k) > 0.06;
      if (now && !up) hops++;
      up = now;
      if (k < RABBIT_SLIP) assert(rabbitHop(k) === 0 && rabbitHops(k) === 0, 'the rabbit hops under the hedge');
    }
    assertEqual(hops, RABBIT.hops, 'the hops on the way out');
    // It sits up only while it is stopped at the far end of its run.
    for (let t = 0; t < RABBIT.round; t += 0.05) if (rabbitSitUp(t) > 0.05) assert(rabbitOut(t) === 1, `the rabbit sits up in the middle of a hop at ${t.toFixed(2)}`);
    assert(rabbitSitUp(RABBIT.start + RABBIT.walk + RABBIT.sit / 2) > 0.95, 'the rabbit never sits up');
    // It faces the way it is going, and never spins round in a frame while it is out.
    for (let t = 0; t < RABBIT.round; t += 0.05) {
      if (rabbitSize(t) < 0.01 || rabbitSize(t + 0.05) < 0.01) continue;
      assert(Math.abs(rabbitHeading(t + 0.05) - rabbitHeading(t)) < 0.5, `the rabbit spins round in a frame at ${t.toFixed(2)}`);
    }
    const out = RABBIT.start + RABBIT.walk / 2;
    const home = RABBIT.start + RABBIT.walk + RABBIT.sit + RABBIT.walk / 2;
    assert(Math.abs(rabbitHeading(out) + Math.PI / 2) < 1e-6 && Math.abs(rabbitHeading(home) - Math.PI / 2) < 1e-6, 'the rabbit hops sideways or backward');
    // Out from under the hedge nose first, facing the player; back under it nose first, facing the hedge: never backward.
    assert(Math.abs(rabbitHeading(RABBIT.start + 0.3)) < 1e-9 && Math.abs(rabbitHeading(RABBIT.start + RABBIT.walk * 2 + RABBIT.sit - 0.3) - Math.PI) < 1e-9, 'the rabbit goes into the hedge backward');
    // A rabbit: a body longer than it is wide, and two ears as long as its head is high.
    assert(body.box.max.z - body.box.min.z > (body.box.max.x - body.box.min.x) * 1.6, 'the rabbit is a ball');
    assert(ear.box.max.y - ear.box.min.y > 0.12, 'the rabbit has no ears to speak of');
    assert(body.box.max.y * RABBIT.scale < 0.35, 'the rabbit is the size of a dog');
  });

  test('the butterflies keep to the roses and never cross the board', () => {
    const at = { x: 0, y: 0, z: 0 };
    assert(BUTTERFLIES.length >= 5 && BUTTERFLIES.length <= 8, `${BUTTERFLIES.length} butterflies`);
    for (let i = 0; i < BUTTERFLIES.length; i++) {
      for (let t = 0; t < 120; t += 0.21) {
        butterflyAt(t, i, at);
        // Over a wall's top or beyond it, never over the floor the dice are on; and above the top of the walls' roses or beyond the far wall.
        assert(Math.abs(at.x) > inX + 0.25 || Math.abs(at.z) > inZ + 0.05, `butterfly ${i} is over the board at (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`);
        assert(at.y > 1.0 && at.y < 2.0, `butterfly ${i} is ${at.y.toFixed(2)} high`);
        assert(wingFold(t, i) >= 0 && wingFold(t, i) <= 1, 'a wing folds through the other');
      }
      const round = (t: number) => {
        butterflyAt(t, i, at);
        return at.x + at.z;
      };
      assert(jump(round, 40) < 0.05, `butterfly ${i} darts`);
      assert(Number.isFinite(butterflyHeading(3, i)), 'a butterfly has no heading');
    }
    // Small, and nothing like a dice: two wings, each a fore wing and a hind wing.
    const wing = vertices(wingParts());
    assert(wing.box.max.x <= WING.reach * 1.15 && wing.box.min.x >= -WING.reach * 0.15, 'a wing crosses the butterfly\'s own middle');
    assert(WING.reach >= 0.1 && WING.reach <= 0.2, `a wing is ${WING.reach} long`);
    assert(/instancedMesh ref=\{ref\} args=\{\[undefined, undefined, BUTTERFLIES\.length \* 2\]\}/.test(life), 'the butterflies are not one instanced mesh');
  });

  test('the fountain\'s water is real: moving water in the basin, and drops that spill from the urn into it and never out of it', () => {
    const board = code(BOARD_FILE);
    assert(/<WaterSurface look=\{BASIN_WATER\} shape="round"/.test(board), 'the basin\'s water is a flat disc');
    assert(/<instancedMesh ref=\{ref\} args=\{\[undefined, undefined, STREAMS \* DROPS\]\}/.test(board), 'the spill is not one instanced mesh');
    assert(STREAMS >= 5 && DROPS >= 3, 'the spill is a dribble');
    for (let s = 0; s < STREAMS; s++) {
      for (let j = 0; j < DROPS; j++) {
        for (let t = 0; t < 4; t += 0.05) {
          const k = dropAt(t, s, j);
          assert(k >= 0 && k < 1, 'a drop is nowhere');
          // Out from the urn's lip and down, landing inside the basin's rim.
          assert(dropOut(k) >= FOUNTAIN.urn - 1e-9 && dropOut(k) < FOUNTAIN.basin - 0.08, `a drop lands ${dropOut(k).toFixed(2)} out, on the rim or beyond it`);
          assert(dropHigh(k) >= -1e-9 && dropHigh(k) <= FOUNTAIN.lip - FOUNTAIN.water + 0.05, 'a drop goes up, or under the water');
        }
        for (let other = 0; other < j; other++) assert(Math.abs(dropAt(1, s, j) - dropAt(1, s, other)) > 0.2, 'two drops of a stream fall together');
      }
    }
    assert(dropHigh(0) > dropHigh(0.5) && dropHigh(0.5) > dropHigh(0.999), 'the water does not fall');
    assert(/Math\.sin\(Math\.min\(1, k \* 1\.15\) \* PI\)/.test(board), 'a drop appears or goes in a frame');
    // The basin stands on its corner and nothing of it is over the board.
    assert(FOUNTAIN.basin <= Math.hypot(TUNING.tray.wallThickness / 2, TUNING.tray.wallThickness / 2) + 1e-9, 'the basin hangs over the corner of the board');
  });
});

suite(`${WHAT.name} · what it is built of`, () => {
  const theme = ARENA_THEMES[id];

  test('the hedges go round all four walls, stay on them, and stand under a centimetre proud inside', () => {
    const { points, count } = vertices(hedgeWallParts());
    // The review of 14 Dec 2026: a wall is one mesh of about 47,000 vertices and no more.
    note(`${WHAT.name}: the hedges are ${count} vertices`);
    assert(count > 30000 && count <= 48200, `the hedges are ${count} vertices`);
    const walls = { left: 0, right: 0, far: 0, near: 0 };
    for (const p of points) {
      // On a wall's top, or on the face of it: never further into the board than a centimetre.
      const inside = Math.min(inX - Math.abs(p.x), inZ - Math.abs(p.z));
      assert(inside < 0.0101, `a piece of the hedge is ${inside.toFixed(3)} into the board at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
      // And never out beyond the wall's outside face, or below the floor.
      assert(Math.abs(p.x) <= outX + 0.02 && Math.abs(p.z) <= outZ + 0.02 && p.y >= -1e-6, 'a piece of the hedge is off the wall');
      if (p.y > WH) {
        if (p.x < -inX) walls.left++;
        if (p.x > inX) walls.right++;
        if (p.z < -inZ) walls.far++;
        if (p.z > inZ) walls.near++;
      }
    }
    assert(Math.abs(walls.left - walls.right) < walls.left * 0.1, `the long walls are not alike: ${walls.left} and ${walls.right}`);
    assert(walls.far > 3000 && walls.near > 3000, `an end wall is bare: ${walls.far} and ${walls.near}`);
    // The near wall's face is never seen, so nothing is spent on it: nothing of the near wall is below its top but the wall itself.
    assert(!points.some((p) => p.y < WH - 0.01 && p.z > inZ - 0.02 && Math.abs(p.x) < inX - 0.02), 'something is drawn on the near wall\'s face, which nobody sees');
  });

  test('a hedge is rounded along its top, lighter there, and its edges lie on the wall', () => {
    const g = hedgeTop(4, 0.5, TOP_RISE, 3);
    const pos = g.getAttribute('position');
    const hue = g.getAttribute('color');
    let crown = 0;
    let crownLight = 0;
    let edge = 0;
    let edgeLight = 0;
    const c = new THREE.Color();
    const light = (i: number) => {
      const key = `#${c.setRGB(hue.getX(i), hue.getY(i), hue.getZ(i)).getHexString()}`;
      return key === GREENS[3] || key === GREENS[4];
    };
    for (let i = 0; i < pos.count; i++) {
      assert(Math.abs(pos.getZ(i)) <= 0.25 + 1e-6, 'the top is wider than its hedge');
      assert(pos.getY(i) >= -1e-6 && pos.getY(i) < TOP_RISE + 0.04, `the top is ${pos.getY(i).toFixed(2)} high`);
      if (Math.abs(Math.abs(pos.getZ(i)) - 0.25) < 1e-6) assert(Math.abs(pos.getY(i)) < 1e-6, 'the top\'s edge is off the wall');
      if (Math.abs(pos.getZ(i)) < 0.07) {
        crown++;
        if (light(i)) crownLight++;
      } else if (Math.abs(pos.getZ(i)) > 0.2) {
        edge++;
        if (light(i)) edgeLight++;
      }
    }
    assert(crownLight / crown > 0.6, `the new growth is not along the crown: ${crownLight} of ${crown}`);
    assert(edgeLight / edge < 0.15, `the hedge is light all over: ${edgeLight} of ${edge} at its edges`);
    g.dispose();
    assert(TOP_RISE >= 0.1 && TOP_RISE <= 0.2, 'the hedge is flat on top, or a roof');
  });

  test('every stretch of wall top has one piece of topiary on it, and the far wall\'s are low', () => {
    assertEqual(LONG_TOPS.length, BAYS_LONG, 'the pieces along a long wall');
    assertEqual(FAR_TOPS.length, BAYS_SHORT, 'the pieces along the far wall');
    assertEqual(NEAR_TOPS.length, BAYS_SHORT, 'the pieces along the near wall');
    // Balls, spirals, cones, tiered trees, urns and mounds of roses: at least five kinds round the board, and no two the same side by side.
    assert(new Set([...LONG_TOPS, ...FAR_TOPS, ...NEAR_TOPS]).size >= 6, 'the topiary is all one shape');
    for (const row of [LONG_TOPS, FAR_TOPS, NEAR_TOPS]) for (let i = 1; i < row.length; i++) assert(row[i] !== row[i - 1], `two of the same side by side: ${row[i]}`);
    // In two of the game's modes captured figures are stood along the far wall: nothing there stands high.
    for (const kind of FAR_TOPS) assert(TOPIARY_HIGH[kind] <= 0.3, `a ${kind} on the far wall is ${TOPIARY_HIGH[kind]} high`);
    for (const kind of Object.keys(TOPIARY_HIGH) as (keyof typeof TOPIARY_HIGH)[]) {
      const { box, count } = vertices(topiaryParts(kind, 3));
      assert(box.max.y <= TOPIARY_HIGH[kind] + 0.02 && box.max.y > TOPIARY_HIGH[kind] * 0.55, `a ${kind} stands ${box.max.y.toFixed(2)}, not ${TOPIARY_HIGH[kind]}`);
      // On the wall, which is half a unit thick: nothing overhangs the board.
      if (kind !== 'roses') assert(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) <= 0.26, `a ${kind} is wider than the wall it stands on`);
      assert(count < 1300, `a ${kind} is ${count} vertices`);
    }
    // The topiary is yew, darker and cooler than the box under it, so each piece shows from above.
    const ball = palette(topiaryParts('ball', 3));
    assert([...ball.keys()].some((k) => (YEW as readonly string[]).includes(k)), 'the ball is the hedge\'s own green');
    assert(lab(hex(YEW[1]))[0] < lab(hex(GREENS[3]))[0] - 12, 'the yew is no darker than the box');
  });

  test('roses climb the far hedge and trail along the tops, in cream and blush and no face color', () => {
    for (const [name, c] of [['cream', CREAM], ['blush', BLUSH]] as const) {
      for (const [face, f] of Object.entries(FACES)) assert(apart(hex(c), hex(f)) >= 30, `the ${name} of the roses is ${apart(hex(c), hex(f)).toFixed(0)} from the ${face} face`);
      // Not white: nothing on a wall is the brightest thing on the screen.
      assert(lab(hex(c))[0] < 91, `the ${name} is nearly white`);
    }
    const wall = palette(hedgeWallParts());
    const cream = wall.get(CREAM) ?? 0;
    const blush = wall.get(BLUSH) ?? 0;
    assert(cream > 1500 && blush > 1500, `the roses are ${cream} vertices of cream and ${blush} of blush`);
    assert(Math.abs(cream - blush) < Math.max(cream, blush) * 0.5, 'the roses are nearly all one color');
    assert(CLIMBERS >= 4, 'hardly a rose climbs the far hedge');
    // A rose is three flat faces, never a ball: a round of petals, a deeper ring, a heart.
    const rose = vertices(roseParts(0.06, true, [0, 0, 0]));
    assert(rose.count <= 60 && rose.box.max.z - rose.box.min.z < 0.02, `a rose is ${rose.count} vertices and ${(rose.box.max.z - rose.box.min.z).toFixed(3)} thick`);
    // Along the foot of the faces that are seen: a plinth of stone.
    assert(PLINTH_HIGH > 0.15 && PLINTH_HIGH < 0.4, 'the plinth is a line, or half the wall');
    assert(/STONE_LIGHT/.test(code(BOARD_FILE)) && /PlaneGeometry\(L, PLINTH_HIGH, blocks, 1\)/.test(code(BOARD_FILE)), 'the plinth is not laid in blocks');
  });

  test('the greens are clipped box: darker and duller than the Green face', () => {
    for (const g of [...GREENS, ...YEW]) {
      const c = hex(g);
      assert(apart(c, hex(FACES.Green)) >= 30, `${g} is ${apart(c, hex(FACES.Green)).toFixed(0)} from the Green face`);
      assert(c[1] > c[0] && c[1] > c[2], `${g} is not a green`);
      assert(lab(c)[0] < 62, `${g} is a pale green`);
    }
    // From the shade inside the hedge to the new growth on top: each lighter than the last.
    for (let i = 1; i < GREENS.length; i++) assert(lab(hex(GREENS[i]))[0] > lab(hex(GREENS[i - 1]))[0] + 3, 'the greens do not run from dark to light');
  });

  test('a peacock stands on one far corner and an urn fountain on the other, and nothing of either is over the board', () => {
    for (const [name, parts] of [['peacock', peacockParts()], ['fountain', fountainParts()]] as const) {
      const { points, box, count } = vertices(parts);
      // Measured from the middle of the corner of the wall: the board's own corner is a quarter of a unit in each way.
      for (const p of points) {
        if (p.y > WH + 0.06) assert(!(Math.abs(p.x) > 0.26 && p.z > 0.26 && name === 'fountain'), 'the fountain overhangs the board');
      }
      assert(box.max.y > WH + 0.45 && box.max.y < WH + 1.3, `the ${name} stands ${(box.max.y - WH).toFixed(2)} above the wall`);
      assert(box.max.x - box.min.x < 1.15 && box.max.z < 0.5, `the ${name} is ${(box.max.x - box.min.x).toFixed(2)} across`);
      assert(count < 4000, `the ${name} is ${count} vertices`);
    }
    // The peacock: nothing of it comes forward and inward of the corner both at once (the board is that way), on either side.
    for (const p of vertices(peacockParts()).points) if (p.y > WH + 0.06) assert(!(p.z > 0.25 && Math.abs(p.x) > 0.25), 'the peacock overhangs the board');
    // Its tail is fanned and leaned well back, so that the camera overhead looks at the face of it; an eye to every feather.
    assert(TAIL.lean > 0.6 && TAIL.lean < 1.2, `the tail leans back ${TAIL.lean}`);
    assert(TAIL.eyes >= 5 && TAIL.reach > 0.35, 'the tail is a stump');
    const bird = palette(peacockParts());
    assert((bird.get(CREAM) ?? 0) >= TAIL.eyes * 20, 'the tail has no eyes in it');
    assert([...bird.keys()].some((k) => (YEW as readonly string[]).includes(k)), 'the bird cannot be told from its own tail');
    // The fountain is stone: nothing on it is whiter than its own rim.
    const stone = palette(fountainParts());
    for (const key of stone.keys()) assert(lab(hex(key))[0] < 93, `${key} on the fountain is white`);
  });

  test('what is on the posts lies flat, and what stands about is small enough for its corridor', () => {
    for (const [name, parts] of [['sun hat', sunHatParts()], ['trug', trugParts()]] as const) {
      const { box } = vertices(parts);
      assert(box.max.y < 0.17, `the ${name} stands ${box.max.y.toFixed(2)} high over the pads`);
      assert(box.max.x - box.min.x < 0.9 && box.max.z - box.min.z < 0.9, `the ${name} is an umbrella`);
    }
    const props: [string, Part[], number][] = [
      ['bench', benchParts(1), 0.34],
      ['wheelbarrow', wheelbarrowParts(), 0.4],
      ['stone urn', stoneUrnParts(1), 0.3],
      ['tub of box', topiaryTubParts(1), 0.32],
      ['tub of roses', roseTubParts(1), 0.32],
      ['bird bath', birdBathParts(), 0.34],
    ];
    for (const [name, parts, half] of props) {
      const { box, count } = vertices(parts);
      // Half a unit of ground is all a corridor shows: what stands in one is narrow across it.
      assert(Math.max(-box.min.x, box.max.x) <= half + 0.06 || Math.max(-box.min.z, box.max.z) <= half + 0.06, `the ${name} is ${(box.max.x - box.min.x).toFixed(2)} by ${(box.max.z - box.min.z).toFixed(2)}`);
      assert(box.max.y < 1.0, `the ${name} is ${box.max.y.toFixed(2)} high`);
      assert(box.min.y > -0.01, `the ${name} is sunk in the ground`);
      assert(count < 2400, `the ${name} is ${count} vertices`);
    }
    // The gate arch: tall enough to walk under, and low enough to be in the picture beyond the gazebo.
    const arch = vertices(gateArchParts());
    assert(arch.box.max.y > 0.9 && arch.box.max.y < 1.4, `the gate arch is ${arch.box.max.y.toFixed(2)} high`);
    assert(arch.box.max.x - arch.box.min.x < 1.5 && arch.count < 4500, 'the gate arch is a building');
    // The ball in the gardener's tub is where the shears expect it.
    const tub = vertices(topiaryTubParts(1));
    assert(tub.box.max.y > TUB_BALL.y + TUB_BALL.r - 0.05, 'the ball in the tub is not where the gardener clips');
    assert((theme.props.find((p) => p.kind === 'topiaryTub' && p.z > -6)!.scale ?? 1) === 1, 'the tub has been scaled away from the shears');
  });

  test('outside is more maze: hedges a child can see over, a corridor down each side, a hedge across with a gap for the gate', () => {
    assert(HEDGES.length >= 20, `only ${HEDGES.length} hedges`);
    let length = 0;
    for (const [x0, x1, z0, z1] of HEDGES) {
      assert(x1 > x0 && z1 > z0, 'a hedge is inside out');
      length += Math.max(x1 - x0, z1 - z0);
      const thick = Math.min(x1 - x0, z1 - z0);
      assert(thick > 0.4 && thick < 0.7, `a hedge is ${thick.toFixed(2)} thick`);
      // Off the board and its walls; off the gazebo's floor; clear of the pads and of whoever stands on them.
      assert(!(x0 < outX && x1 > -outX && z0 < outZ && z1 > -outZ), `a hedge at (${x0}, ${z0}) stands on the board`);
      const penBack = -(outZ + TUNING.prison.depth + 0.2);
      assert(!(x0 < TUNING.prison.innerWidth / 2 + 0.3 && x1 > -(TUNING.prison.innerWidth / 2 + 0.3) && z1 > penBack && z0 < -outZ), 'a hedge stands in the gazebo');
      for (const x of RETREAT_XS) assert(!(x > x0 - 0.5 && x < x1 + 0.5 && RETREAT_Z > z0 - 0.75 && RETREAT_Z < z1 + 0.75), 'a hedge crowds the pads');
      // Clear of the round pond.
      const nx = Math.max(x0, Math.min(RETREAT_POOL[0], x1));
      const nz = Math.max(z0, Math.min(RETREAT_POOL[1], z1));
      assert(Math.hypot(nx - RETREAT_POOL[0], nz - RETREAT_POOL[1]) > RETREAT_POOL_RADIUS + 0.26, 'a hedge stands in the pond');
      // Clear of the figures in the gazebo.
      for (const slot of JAIL_SLOTS) assert(!(slot.x > x0 - 0.4 && slot.x < x1 + 0.4 && slot.z > z0 - 0.4 && slot.z < z1 + 0.4), 'a hedge stands on a prisoner');
    }
    note(`${WHAT.name}: ${HEDGES.length} hedges outside the walls, ${length.toFixed(0)} units of them`);
    // Each corridor: gravel down its line from beyond the gazebo to the player's end, but for the one hedge across the left-hand one.
    for (const side of [-1, 1]) {
      for (let z = -9; z < 5; z += 0.1) {
        const blocked = HEDGES.filter(([x0, x1, z0, z1]) => side * STRIP_X > x0 && side * STRIP_X < x1 && z > z0 && z < z1);
        assert(blocked.length === 0 || (blocked.length === 1 && DEAD_ENDS.includes(blocked[0])), `a hedge stands on the ${side < 0 ? 'left' : 'right'} corridor's line at z ${z.toFixed(1)}`);
      }
      /*
        The review of 14 Dec 2026: with one hedge across one corridor the
        strips read as a garden path. Each corridor has dead ends in it,
        two or more, right across from the board's own hedge to the next
        one of the maze, and every stretch between two of them has an
        opening in the outer hedge.
      */
      const ends = DEAD_ENDS.filter(([x0, x1]) => (x0 + x1) * side > 0).sort((a, b) => a[2] - b[2]);
      assert(ends.length >= 2, `the ${side < 0 ? 'left' : 'right'} corridor has ${ends.length} dead ends`);
      for (const [x0, x1, z0, z1] of ends) {
        assert(Math.min(Math.abs(x0), Math.abs(x1)) <= outX + 0.1 && Math.max(Math.abs(x0), Math.abs(x1)) >= OUTER_X, 'a dead end does not close its corridor');
        assert(z1 - z0 > 0.3 && z1 - z0 < 0.6, 'a dead end is not a hedge thick');
        // Clear of what stands in the corridor, by the half of the widest prop and a hand more.
        for (const p of theme.props) if (p.x * side > 2.9 && p.z > -6) assert(p.z < z0 - 0.5 || p.z > z1 + 0.5, `a dead end at z ${z0} stands on a ${p.kind}`);
      }
      const walls = [-9, ...ends.flatMap(([, , z0, z1]) => [z0, z1]), 5];
      for (let i = 0; i < walls.length; i += 2) {
        const open = (z: number) => !HEDGES.some(([x0, x1, z0, z1]) => Math.abs((x0 + x1) / 2 - side * (OUTER_X + HEDGE_WIDE / 2)) < 0.01 && z > z0 && z < z1);
        let gap = 0;
        for (let z = walls[i] + 0.05; z < walls[i + 1]; z += 0.05) if (open(z)) gap += 0.05;
        assert(gap > 0.5, `the ${side < 0 ? 'left' : 'right'} corridor is walled in between z ${walls[i]} and ${walls[i + 1]}`);
      }
      // Nobody walks into one: the gardener stands clear of them, and the children's two ends are at theirs.
      if (side > 0) for (const [, , z0, z1] of ends) assert(GARDENER.z < z0 - 0.4 || GARDENER.z > z1 + 0.4, 'a dead end stands on the gardener');
      else for (const end of ends) if (end !== DEAD_END) assert(end[2] > NEAR_KID.home + 0.3 || end[3] < FAR_KID.home - 0.3, 'a dead end stands in the children\'s walk');
      // And a hedge beyond it on its far side, with an opening or two in it: a corridor, not a lawn.
      const outer = HEDGES.filter(([x0, x1]) => Math.abs((x0 + x1) / 2 - side * (OUTER_X + HEDGE_WIDE / 2)) < 0.01);
      assert(outer.length >= 3, `the ${side < 0 ? 'left' : 'right'} corridor has no openings in its outer hedge`);
      for (const [x0, x1] of outer) assert(Math.min(Math.abs(x0), Math.abs(x1)) >= STRIP_X + 0.45, 'the outer hedge is on the corridor\'s line');
    }
    // The gravel across the front is clear from side to side.
    for (const [x0, x1, z0, z1] of HEDGES) assert(!(z0 < RETREAT_Z - 0.4 && z1 > outZ && x0 < outX && x1 > -outX), `a hedge stands on the gravel across the front (${x0}, ${z0})`);
    // Beyond the gazebo: a hedge across, with a gap in the middle of it, where the gate arch stands.
    const gate = theme.props.find((p) => p.kind === 'gateArch')!;
    const across = HEDGES.filter(([x0, x1, z0, z1]) => x1 - x0 > 2 && z1 - z0 < 0.7 && z1 < gate.z && z1 > gate.z - 1.2);
    assertEqual(across.length, 2, 'the hedges across, beyond the gate arch');
    assert(across.every(([x0, x1]) => x0 > gate.x + 0.5 || x1 < gate.x - 0.5), 'there is no gap in the hedge behind the gate arch');
    // A child can see over a hedge, and so can the camera: nobody is hidden in the maze.
    assert(HEDGE_HIGH >= 0.4 && HEDGE_HIGH <= 0.6, `the maze's hedges are ${HEDGE_HIGH} high`);
    // One hedge is a bed of earth, four faces and a rounded top, and stands on the ground it is given.
    const run = DEAD_END;
    const one = vertices(mazeHedgeParts(run, 1, true));
    assert(Math.abs(one.box.max.y - HEDGE_HIGH) < 0.05 && one.box.min.y >= 0, `a hedge is ${one.box.max.y.toFixed(2)} high`);
    assert(one.box.min.x >= run[0] - 0.06 && one.box.max.x <= run[1] + 0.06 && one.box.min.z >= run[2] - 0.06 && one.box.max.z <= run[3] + 0.06, 'a hedge is not on its own ground');
    // All of it is one mesh, and not a heavy one.
    const all = vertices(mazeParts());
    note(`${WHAT.name}: the maze outside the walls is ${all.count} vertices`);
    assert(all.count < 24000, `the maze outside is ${all.count} vertices`);
    // Lily pads lie on the round pond by the pads, inside its rim.
    for (const [x, z, r] of POND_PADS) assert(Math.hypot(x, z) + r < RETREAT_POOL_RADIUS, 'a lily pad lies on the pond\'s rim');
    assert(/<MazeGrounds \/>/.test(code(WHAT.lifeFile)), 'the maze is never put up');
  });

  test('the floor is terracotta setts laid in rings: deep, even, browner and darker than the Orange and Red faces, never green', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => [px[(y * 128 + x) * 3], px[(y * 128 + x) * 3 + 1], px[(y * 128 + x) * 3 + 2]];
    /** The mean of a square patch `size` across with its near left corner at (x, y). */
    const patch = (x: number, y: number, size: number) => {
      const c = [0, 0, 0];
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / (size * size);
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // The setts, in places a long way apart, inside the labyrinth and beyond it: one deep terracotta all over.
    // (The picture the test is given is the 128 units of the court nearest the player: the middle of the court is at 56, 102.)
    const setts = [patch(24, 30, 12), patch(74, 30, 12), patch(20, 66, 10), patch(82, 66, 10), patch(22, 96, 10), patch(80, 96, 10), patch(50, 60, 12), patch(50, 18, 12)];
    for (const c of setts) {
      assert(c[0] > c[1] + 25 && c[1] > c[2] + 8, `the floor is not terracotta: ${c.map(Math.round)}`);
      assert(c[1] < c[0] * 0.75, `the floor is green or yellow: ${c.map(Math.round)}`);
      assert(sum(c) < 330, `the floor is pale: ${c.map(Math.round)}`);
      assert(sum(c) > 200, `the floor is nearly black: ${c.map(Math.round)}`);
      // (A patch inside the labyrinth has its ochre lines in it, and is that much paler than one outside.)
      assert(Math.abs(sum(c) - sum(setts[0])) < 38, `the floor is blotchy: ${c.map(Math.round)} against ${setts[0].map(Math.round)}`);
      const d = apart(c, IVORY);
      assert(d >= 48, `the floor is only ${d.toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 38, `the floor is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
      // Browner and darker than the two faces it is nearest in hue.
      assert(lab(c)[0] < lab(hex(FACES.Red))[0] - 4 && lab(c)[0] < lab(hex(FACES.Orange))[0] - 25, `the floor is as light as a face: ${c.map(Math.round)}`);
      assert(Math.hypot(lab(c)[1], lab(c)[2]) < Math.hypot(lab(hex(FACES.Red))[1], lab(hex(FACES.Red))[2]) * 0.6, `the floor is as strong a color as the Red face: ${c.map(Math.round)}`);
    }
    note(`the setts are ${apart(setts[0], IVORY).toFixed(0)} from an ivory dice in Lab; nearest face ${Math.min(...Object.values(FACES).map((f) => apart(setts[0], hex(f)))).toFixed(0)}`);
    // Laid in rings about the middle: along a ring the joints come and go; nothing runs straight across the floor.
    let joints = 0;
    let wasJoint = false;
    for (let y = 20; y < 90; y++) {
      const joint = sum(at(56, y)) < sum(setts[0]) - 60;
      if (joint && !wasJoint) joints++;
      wasJoint = joint;
    }
    assert(joints >= 4, `only ${joints} joints crossed between the near wall and the middle`);
    // The labyrinth's lines are ochre and soft: paler than the setts they lie between, but nowhere near as pale as a dice.
    let palest = 0;
    for (let y = 108; y < 127; y++) palest = Math.max(palest, sum(at(56, y)));
    assert(palest > sum(setts[0]) + 60, 'there is no labyrinth on the floor');
    assert(palest < 500, `the labyrinth's lines are stripes: ${palest}`);
    // The mosaic in the very middle: gold rays on deep brown, a round of verdigris at its heart.
    const heart = at(58, 102);
    assert(heart[1] > heart[0] + 15 && heart[2] > heart[0] + 10, `no verdigris at the mosaic's heart: ${heart}`);
    let gold = 0;
    let deep = 0;
    for (let y = 88; y < 117; y++) {
      for (let x = 42; x < 71; x++) {
        const c = at(x, y);
        if (Math.hypot(x - 56, y - 102) > 13) continue;
        if (c[0] > 140 && c[1] > 100 && c[0] > c[2] + 50) gold++;
        if (sum(c) < 190) deep++;
      }
    }
    assert(gold > 110 && deep > 110, `the mosaic is ${gold} of gold and ${deep} of deep brown`);
    for (const g of [at(56, 93), at(65, 102)]) {
      for (const [name, face] of Object.entries(FACES)) assert(apart(g, hex(face)) >= 28, `the mosaic's gold is ${apart(g, hex(face)).toFixed(0)} from the ${name} face`);
    }
    // It is nobody else's floor: the Twinkle Market's brick, the Bakery's walnut and the Sun Temple's stone are all some way off.
    for (const other of ['twinklemarket', 'bakery', 'suntemple', 'minigolf', 'trainstation', 'skatepark'] as const) {
      const theirs = ARENA_THEMES[other];
      const opx = surfacePixels(theirs.structure, { a: theirs.floor.a, b: theirs.floor.b, accent: theirs.wall.cap });
      const mean = (p: number[]) => {
        const c = [0, 0, 0];
        for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) c[k] += p[i + k] / (p.length / 3);
        return c;
      };
      const d = apart(mean(px), mean(opx));
      assert(d > 7, `the floor could be the ${other}'s (${d.toFixed(1)} apart in Lab)`);
    }
  });

  test('outside is raked gravel, not a lawn, and it repeats without a seam', () => {
    const px = surfacePixels(theme.structure, { a: theme.meadow, b: theme.hill, accent: theme.mountain ?? theme.wall.cap }, false);
    const mean = [0, 0, 0];
    for (let i = 0; i < px.length; i += 3) for (let k = 0; k < 3; k++) mean[k] += px[i + k] / (px.length / 3);
    // Biscuit: warm, and no green in it. Every lawn in the game is the other way about.
    assert(mean[0] > mean[1] + 10 && mean[1] > mean[2] + 25, `the ground is not gravel: ${mean.map(Math.round)}`);
    assert(apart(mean, hex(FACES.Green)) > 45, 'the ground is a lawn');
    // Paler than the court, so the board is the deepest thing in the picture, but not white.
    assert(mean[0] + mean[1] + mean[2] < 520 && mean[0] + mean[1] + mean[2] > 380, `the gravel is ${mean.map(Math.round)}`);
    // Leaves and petals lie on it: a little green and a little blush, and no more than a little.
    let leaves = 0;
    let petals = 0;
    for (let i = 0; i < px.length; i += 3) {
      if (px[i + 1] > px[i] + 12) leaves++;
      else if (px[i] > 215 && px[i + 2] > 150) petals++;
    }
    assert(leaves > 12 && leaves < 900, `${leaves} texels of leaf on the gravel`);
    assert(petals > 8 && petals < 900, `${petals} texels of petal on the gravel`);
    // It tiles: the left edge of the picture meets the right, and the top the bottom.
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 80, `the ground has a seam where it repeats (${seam})`);
  });

  test('the sundial has plain ticks, a gnomon and a dark foot, and the wishing well is real water with a frog on its rim', () => {
    const bump = buildMound(theme.look.mound);
    assertEqual(bump.group.children.length, 2, 'the sundial is its plinth and its gnomon');
    const dome = bump.group.children[0] as THREE.Mesh;
    const hue = dome.geometry.getAttribute('color');
    const where = dome.geometry.getAttribute('position');
    let bronze = 0;
    let ticks = 0;
    let stone = 0;
    let foot = 0;
    let footDark = 0;
    for (let i = 0; i < hue.count; i++) {
      const r = hue.getX(i);
      const g = hue.getY(i);
      const b = hue.getZ(i);
      const out = Math.hypot(where.getX(i), where.getZ(i));
      if (out < 0.45) {
        // The dial: bronze, with dark ticks on it.
        if (r > b * 1.6 && r > 0.3) bronze++;
        else if (r + g + b < 0.5) ticks++;
      } else if (out < 0.8 && Math.abs(r - b) < 0.3 && r > 0.25) stone++;
      // The foot: the lowest rings of the dome are dark all the way round, so the bump has an edge from overhead.
      if (out > 0.865) {
        foot++;
        if (r + g + b < 0.45) footDark++;
      }
    }
    assert(bronze > 1500 && ticks > 60 && stone > 3000, `the sundial is ${bronze} of bronze, ${ticks} of ticks and ${stone} of stone`);
    assert(foot > 100 && footDark > foot * 0.9, `the sundial has no dark foot: ${footDark} of ${foot}`);
    // Twelve plain ticks, by the dome's own wedges: no numerals, nothing written.
    const src = code('src/arena/hazardShapes.ts');
    const drawn = src.slice(src.indexOf('  sundial: (kit, look) => {')).slice(0, 4200);
    assert(/wedge % \(AROUND \/ 12\) === 0/.test(drawn) && /wedge % \(AROUND \/ 4\) === 0/.test(drawn), 'the dial has no ticks, or not twelve');
    for (const banned of ['TextGeometry', 'fillText', 'numeral']) assert(!drawn.includes(banned), `the sundial has ${banned} on it`);
    // The gnomon stands in the middle of the dial, where no dice reaches.
    const gnomon = bump.group.children[1] as THREE.Mesh;
    assert(gnomon.userData.hazard?.crown === true, 'the gnomon is not marked as the crown');
    const reachOf = new THREE.Box3().setFromObject(gnomon);
    assert(Math.max(-reachOf.min.x, reachOf.max.x, -reachOf.min.z, reachOf.max.z) < 0.3, 'the gnomon reaches out over the plinth');
    // Stone, paler than the court it stands on.
    assert(lab(hex(theme.look.mound.color))[0] > lab(hex(theme.floor.a))[0] + 18, 'the sundial is the floor\'s own shade: it would not show');
    bump.dispose();

    const well = buildPit(theme.look.pit);
    // Real water: nothing of the well's own is drawn over the hole but what floats on it.
    assertEqual(well.live.length, 0, 'the well has a shader of its own: it is drawn as water');
    assert(/'wishingWell',/.test(src.slice(src.indexOf('export const WATER_PITS'), src.indexOf('export function isWaterPit'))), 'the well is not among the water pits');
    let pieces = 0;
    let top = 0;
    well.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      pieces++;
      if (!o.userData.hazard?.float) top = Math.max(top, new THREE.Box3().setFromObject(o).max.y);
    });
    assert(pieces >= 6, 'the well is a bare frame');
    assert(top > 0.25 && top < 0.5, `the well's rim and what is on it stand ${top.toFixed(2)} high`);
    const pit = src.slice(src.indexOf('  wishingWell: (kit, look) => {')).slice(0, 6500);
    for (const word of ['frog', 'bucket', 'coins', 'lilyPads', 'moss']) assert(pit.includes(word), `the well has no ${word}`);
    well.dispose();
  });

  test('the gazebo has a dome, a lattice screen and a basket that swings, and the shop picture is there', () => {
    const layers = buildJail('gardenGazebo');
    const basket = layers.find((l) => l.name === 'basket');
    assert(basket !== undefined && basket.meshes.length >= 2, 'the gazebo has no basket of its own to move');
    // The basket hangs between two prisoners and behind them: never within a figure's own width of one.
    for (const slot of JAIL_SLOTS) assert(Math.hypot(slot.x - basket!.pivot[0], basket!.pivot[2]) > 0.45, 'the basket hangs over a prisoner');
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  gardenGazebo: {')).slice(0, 7000);
    const swing = /live\.layers\.basket[\s\S]*?rotation\.z = (0\.\d+) \* Math\.sin\(t \* (\d\.\d+)\)/.exec(design);
    assert(swing !== null && Number(swing[1]) <= 0.15 && Number(swing[2]) <= 2, 'the basket does not swing, or swings wildly');
    for (const word of ['lattice', 'dome', 'hedge', 'rose', 'urn']) assert(design.includes(word), `the gazebo has no ${word}`);
    for (const l of layers) for (const m of l.meshes) m.geometry.dispose();
    const png = readFileSync('assets/arenas/hedgemaze.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/hedgemaze: require\('\.\.\/\.\.\/assets\/arenas\/hedgemaze\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere in the garden', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
  });
});
