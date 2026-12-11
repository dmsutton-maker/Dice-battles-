import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import {
  alongLane,
  butterflyAt,
  butterflyRounds,
  BUTTERFLIES,
  CALM,
  FEEDER,
  FLOOR_BANDS,
  FLOOR_SLANT,
  floorLight,
  FOUNTAIN,
  gardenerLegs,
  LANE,
  LANE_LENGTH,
  SPECIES,
  wateringStops,
  WING_REACH,
} from '../src/arena/butterflyLife';
import { butterflyPerches } from '../src/arena/butterflyhouseBoard';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildJail } from '../src/arena/jails';
import { isWaterPit } from '../src/arena/hazardShapes';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { FIGURE_RADIUS, JAIL_SLOTS, RETREAT_PROPS, RETREAT_SLOTS } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  Butterfly House, the level 30 Gold battlefield of Wind & Wings (built
  11 Dec 2026): what is specific to this one board. The rules every board
  shares are in arenaShape, hazards, arena, water, itemBlurbs and memory.

  The two things only this board can get wrong are both about where its
  life goes: twenty-two butterflies that must never be over the tray, and
  a gardener who must walk round the beds, stop at them, and stay inside
  a phone's frame.
*/
const WHAT = {
  id: 'butterflyhouse',
  name: 'Butterfly House',
  structure: 'ironGlass',
  jail: 'flowerStand',
  mound: 'flowerBed',
  pit: 'lilyPool',
  /** The pit is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'lily pool', mound: 'flower bed', sink: 'Splash! A die fell in the lily pool!' },
  blurb: 'A glasshouse full of butterflies.',
  lifeFile: 'src/arena/butterflyLife.tsx',
  lifeComponent: 'ButterflyLife',
  /** The far ends of the gardener's path, checked at his feet and at his hat. */
  lane: [
    [LANE.x, LANE.near], [LANE.x, LANE.far], [-LANE.x, LANE.far], [-LANE.x, LANE.near],
  ] as [number, number][],
} as const;

const id = WHAT.id;
const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
const HALF_W = innerWidth / 2;
const HALF_D = innerDepth / 2;
const OUT_X = HALF_W + wallThickness;
const OUT_Z = HALF_D + wallThickness;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

suite(`${WHAT.name} · a pass battlefield with a kit of its own`, () => {
  test('it is won on the pass and nowhere else', () => {
    assert(THEMED_ARENA_META[id].pass === true, 'not a pass battlefield');
    assertEqual(THEMED_ARENA_META[id].name, WHAT.name, 'its name');
    assertEqual(THEMED_ARENA_META[id].short, 'Butterflies', 'its short name');
    assertEqual(THEMED_ARENA_META[id].skyColor, '#d8eee0', 'its sky');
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
    // The plan's own colours for the tiles.
    assertEqual(`${t.floor.a} ${t.floor.b}`, '#c88a6a #b87a5c', 'the terracotta of the floor');
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('the strips beside the walls stay clear for the life', () => {
    /*
      The gardener walks round the OUTSIDE of the tray. A prop has to
      stand against the wall, in the band beyond the far wall, or in a
      far corner; never out in the lane.
    */
    for (const p of ARENA_THEMES[id].props) {
      const inBand = p.z <= -8.7;
      const againstWall = Math.abs(p.x) >= 3.0 && Math.abs(p.x) <= 3.1;
      const farCorner = Math.abs(p.x) >= 3.9 && p.z <= -9;
      assert(inBand || againstWall || farCorner, `a ${p.kind} at (${p.x}, ${p.z}) is out in the lane`);
    }
  });

  test('the four props in the plan are all there: beds, baskets, a watering can and orchids', () => {
    const kinds = new Set(ARENA_THEMES[id].props.map((p) => p.kind));
    for (const kind of ['borderBed', 'hangingBasket', 'wateringCan', 'orchid']) {
      assert(kinds.has(kind as never), `no ${kind} anywhere on the board`);
    }
  });

  test('the jail is a flower stand with two butterflies of its own on it', () => {
    const layers = buildJail(WHAT.jail);
    const names = layers.map((l) => l.name);
    assert(names.includes('flyA') && names.includes('flyB'), `the jail's butterflies are missing (${names.join(', ')})`);
    // Each sits behind the row, never over a figure.
    for (const l of layers) {
      if (!l.name.startsWith('fly')) continue;
      for (const slot of JAIL_SLOTS) {
        const d = Math.hypot(l.pivot[0] - slot.x, l.pivot[2]);
        assert(d > 0.4, `${l.name} sits ${d.toFixed(2)} from a figure's column`);
      }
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
    }
  });

  test('every texture it builds goes through the app-wide cache', () => {
    const built = (life.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
    const cached = (life.match(/cachedTexture\(/g) ?? []).length;
    assert(built <= cached, `${built} textures built, ${cached} cachedTexture calls`);
  });

  test('the geometry it builds by hand is freed by hand', () => {
    // The butterflies' wings are the one thing not made in JSX.
    const made = (life.match(/new THREE\.ShapeGeometry\(/g) ?? []).length;
    assert(made > 0, 'the wings are no longer built here; this test wants rewriting');
    assert(/edgeGeo\.dispose\(\)/.test(life) && /panelGeo\.dispose\(\)/.test(life), 'the wing geometry is never disposed');
  });

  test('the butterflies are three draws, however many there are', () => {
    const at = life.indexOf('function Butterflies()');
    const end = life.indexOf('function LightBands()');
    const body = life.slice(at, end);
    assertEqual((body.match(/<instancedMesh\b/g) ?? []).length, 3, 'instanced meshes in Butterflies');
    assertEqual((body.match(/<mesh\b/g) ?? []).length, 0, 'loose meshes in Butterflies');
  });

  test('its lane is off the tray and inside both phone frames', () => {
    for (const [x, z] of WHAT.lane) {
      assert(Math.abs(x) > OUT_X || Math.abs(z) > OUT_Z, `(${x}, ${z}) is on the tray`);
    }
    for (const [label, aspect] of [['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const) {
      const camera = new THREE.PerspectiveCamera();
      fitCamera(camera, aspect);
      let worst = 0;
      for (const [x, z] of WHAT.lane) {
        // His hat is 0.22 across and about 0.68 up; its outer edge is what leaves first.
        for (const [dx, y] of [[0, 0], [0.22, 0.68]] as const) {
          const ndc = new THREE.Vector3(x + Math.sign(x) * dx, y, z).project(camera);
          worst = Math.max(worst, Math.abs(ndc.x), Math.abs(ndc.y));
        }
      }
      note(`${WHAT.name}, ${label}: the gardener's hat reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(worst <= 1, `${label}: the gardener leaves the frame`);
    }
  });
});

suite(`${WHAT.name} · the butterflies never cross the board`, () => {
  const rounds = butterflyRounds();

  test('there are twenty-two, and every one has flowers to go between', () => {
    assertEqual(rounds.length, BUTTERFLIES, 'how many');
    for (const [i, r] of rounds.entries()) {
      assert(r.stops.length >= 3, `butterfly ${i} has only ${r.stops.length} flowers`);
      assert(r.period > 15, `butterfly ${i} goes round in ${r.period.toFixed(1)}s`);
      assert(new Set(r.stops).size === r.stops.length, `butterfly ${i} visits one flower twice in a row`);
    }
    const sides = new Set(rounds.map((r) => r.side));
    assertEqual(sides.size, 4, 'sides of the board with butterflies on them');
  });

  test('no flower a butterfly lands on is over the tray', () => {
    const perches = butterflyPerches();
    assert(perches.length >= 30, `only ${perches.length} places to land`);
    for (const [x, y, z] of perches) {
      // Over the outer half of a wall top is allowed; over the floor is not.
      const inside = Math.abs(x) < HALF_W + wallThickness / 2 && Math.abs(z) < HALF_D + wallThickness / 2;
      assert(!inside, `a perch at (${x.toFixed(2)}, ${z.toFixed(2)}) is over the board`);
      assert(y > 0.2 && y < 3, `a perch at height ${y.toFixed(2)}`);
    }
  });

  test('walked through its whole round, none is ever over the floor', () => {
    /*
      A butterfly's wing reaches at most WING_REACH from its body (the
      test below holds every kind and size to it). Over the top of a wall
      is fine (the playbook's rule for things that fly); over the floor
      the dice roll on is not, so the body must stay a wing's reach
      outside the inner face of the walls.
    */
    const at = new THREE.Vector3();
    let closest = Infinity;
    let highest = 0;
    for (const [i, r] of rounds.entries()) {
      for (let t = 0; t < r.period; t += 0.05) {
        butterflyAt(r, i, t, at);
        const outX = Math.abs(at.x) - HALF_W;
        const outZ = Math.abs(at.z) - HALF_D;
        const clear = Math.max(outX, outZ);
        closest = Math.min(closest, clear);
        highest = Math.max(highest, at.y);
        assert(clear >= WING_REACH + 0.01, `butterfly ${i} (${r.side}) is ${clear.toFixed(2)} from the floor's edge at t=${t.toFixed(2)}: (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`);
        assert(at.y > 0.15, `butterfly ${i} is on the ground at t=${t.toFixed(2)}`);
      }
    }
    note(`${WHAT.name}: the nearest a butterfly's body comes to the floor's edge is ${closest.toFixed(2)}; the highest one flies is ${highest.toFixed(2)}`);
    assert(highest < 3.6, `a butterfly climbs to ${highest.toFixed(2)}`);
  });

  test('eight kinds of butterfly, and no wing longer than the room it is given', () => {
    assert(SPECIES.length >= 8, `only ${SPECIES.length} kinds`);
    const shapes = new Set(SPECIES.map(([, , long, deep]) => `${long}x${deep}`));
    assert(shapes.size >= 6, `only ${shapes.size} different wing shapes among ${SPECIES.length} kinds`);
    // The drawn wing's tip is 0.192 from its root (wingShapes in butterflyLife.tsx).
    const seen = new Set<number>();
    for (const [i, r] of rounds.entries()) {
      seen.add(r.species);
      const reach = 0.192 * SPECIES[r.species][2] * r.size;
      assert(reach <= WING_REACH + 1e-6, `butterfly ${i}'s wing reaches ${reach.toFixed(3)}`);
      assert(r.size >= 0.95, `butterfly ${i} is only ${r.size.toFixed(2)} of full size`);
    }
    assertEqual(seen.size, SPECIES.length, 'kinds of butterfly actually flying');
  });

  test('round the jail and the retreat only the white, pink and pale blue ones fly', () => {
    /*
      The coloured figures stand in the jail and on the pads. An orange
      or a yellow butterfly sitting beside them is one more orange or
      yellow thing where the score is read.
    */
    for (const [i, r] of rounds.entries()) {
      if (r.side !== 'far' && r.side !== 'near') continue;
      assert((CALM as readonly number[]).includes(r.species), `butterfly ${i} (${r.side}) is kind ${r.species}`);
    }
    // The calm ones really are far from the six face colours: none is strongly coloured but the blue.
    for (const k of CALM) assert(['#ffffff', '#f08ab8', '#48a8f0'].includes(SPECIES[k][0]), `kind ${k} is ${SPECIES[k][0]}`);
  });

  test('a butterfly never jumps: each moment follows from the last', () => {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (const [i, r] of rounds.entries()) {
      let worst = 0;
      butterflyAt(r, i, 0, a);
      for (let t = 0.05; t < r.period + 0.05; t += 0.05) {
        butterflyAt(r, i, t, b);
        worst = Math.max(worst, a.distanceTo(b));
        a.copy(b);
      }
      assert(worst < 0.2, `butterfly ${i} moves ${worst.toFixed(2)} in a twentieth of a second`);
    }
  });
});

suite(`${WHAT.name} · the gardener`, () => {
  /** How near the gardener's middle may come to a thing: half his width, and a little. */
  const BODY = 0.14;

  test('he waters every bed that stands against a wall, and only those', () => {
    const stops = wateringStops();
    const beds = ARENA_THEMES[id].props.filter((p) => p.kind === 'borderBed' && Math.abs(p.x) < 3.2);
    assertEqual(stops.length, beds.length, 'stops against beds');
    assert(stops.length >= 4, `only ${stops.length} beds to water`);
    const at = new THREE.Vector3();
    for (const stop of stops) {
      alongLane(stop.s, at);
      const bed = beds.find((p) => Math.abs(p.z - at.z) < 0.01 && Math.sign(p.x) === Math.sign(at.x));
      assert(bed !== undefined, `a stop at (${at.x.toFixed(2)}, ${at.z.toFixed(2)}) is beside no bed`);
      // He turns to face it: toward the wall, whichever side he is on.
      assertEqual(Math.sign(Math.sin(stop.face)), -Math.sign(at.x), 'which way he faces to water');
    }
  });

  test('his path goes round every prop, the jail and the corner piers', () => {
    const at = new THREE.Vector3();
    let tightest = Infinity;
    for (let s = 0; s <= LANE_LENGTH; s += 0.05) {
      alongLane(s, at);
      assert(Math.abs(at.x) - BODY > OUT_X || Math.abs(at.z) - BODY > OUT_Z, `he walks into the wall at (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`);
      for (const p of ARENA_THEMES[id].props) {
        const k = p.scale ?? 1;
        // Footprints, from butterflyhouseBoard.tsx: a bed is 0.4 by 1.24, the rest are round.
        const gap =
          p.kind === 'borderBed'
            ? Math.max(Math.abs(at.x - p.x) - 0.2 * k, Math.abs(at.z - p.z) - 0.62 * k)
            : Math.hypot(at.x - p.x, at.z - p.z) - (p.kind === 'hangingBasket' ? 0.12 : 0.2) * k;
        tightest = Math.min(tightest, gap);
        assert(gap >= BODY, `he walks into the ${p.kind} at (${p.x}, ${p.z})`);
      }
      // The plate of fruit on its stand, which is not a prop in the theme.
      assert(Math.hypot(at.x - FEEDER.x, at.z - FEEDER.z) - FEEDER.r >= BODY, 'he walks into the feeder');
      // The jail's platform, and the piers the palms stand on.
      const pen = TUNING.prison;
      const jail = Math.max(Math.abs(at.x) - (pen.innerWidth + 0.5) / 2, Math.abs(at.z - JAIL_SLOTS[0].z) - (pen.depth + 0.4) / 2);
      assert(jail >= BODY, 'he walks into the jail');
      const pier = Math.max(Math.abs(Math.abs(at.x) - OUT_X) - 0.34, Math.abs(at.z + OUT_Z) - 0.34);
      assert(pier >= BODY - 0.07, `he walks into a palm's pier at (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`);
    }
    note(`${WHAT.name}: the gardener passes ${tightest.toFixed(2)} from the nearest prop`);
  });

  test('his day is one unbroken walk: every leg starts where the last one ended', () => {
    const plan = gardenerLegs();
    let at = 0;
    let watering = 0;
    for (let k = 0; k < plan.count; k++) {
      const [seconds, from, to, kind] = [plan.legs[k * 5], plan.legs[k * 5 + 1], plan.legs[k * 5 + 2], plan.legs[k * 5 + 3]];
      assert(seconds > 0, `leg ${k} lasts ${seconds}s`);
      assert(Math.abs(from - at) < 1e-4, `leg ${k} starts at ${from.toFixed(2)}, the one before ended at ${at.toFixed(2)}`);
      assert(from >= 0 && to <= LANE_LENGTH + 1e-4 && to >= 0, `leg ${k} leaves the path`);
      if (kind === 1) watering += seconds;
      at = to;
    }
    assertEqual(at, 0, 'where his day ends');
    note(`${WHAT.name}: the gardener's round takes ${plan.total.toFixed(0)}s, ${watering.toFixed(0)}s of it watering`);
    assert(plan.total > 60 && plan.total < 400, `his round takes ${plan.total.toFixed(0)}s`);
    assert(watering / plan.total > 0.15, 'he hardly ever waters');
  });
});

suite(`${WHAT.name} · the retreat`, () => {
  test('the fountain stands clear of the pads, and of the tub behind it', () => {
    /*
      ThemedArena draws a box at each of RETREAT_PROPS on every board;
      here each is an orange tree's tub (butterflyLife.tsx), and one of
      them is straight behind the fountain. The first fountain stood
      with its basin a finger's width INSIDE that box.
    */
    for (const slot of RETREAT_SLOTS) {
      const gap = Math.hypot(FOUNTAIN.x - slot.x, FOUNTAIN.z - slot.z) - FOUNTAIN.r - FIGURE_RADIUS;
      assert(gap > 0.3, `the fountain is ${gap.toFixed(2)} from the figure on the pad at x ${slot.x}`);
    }
    // A tub is half a unit square with a post on each corner, and is
    // turned; 0.4 covers its furthest corner whichever way it faces.
    let nearest = Infinity;
    for (const [x, z] of RETREAT_PROPS) {
      nearest = Math.min(nearest, Math.hypot(FOUNTAIN.x - x, FOUNTAIN.z - z) - FOUNTAIN.r - 0.4);
    }
    note(`${WHAT.name}: the fountain's basin is ${nearest.toFixed(2)} clear of the nearest tub`);
    assert(nearest > 0, `the fountain's basin is ${(-nearest).toFixed(2)} inside a tub`);
    // And where the game's camera still shows all of it.
    for (const [label, aspect] of [['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const) {
      const camera = new THREE.PerspectiveCamera();
      fitCamera(camera, aspect);
      const ndc = new THREE.Vector3(FOUNTAIN.x, 0, FOUNTAIN.z + FOUNTAIN.r).project(camera);
      assert(ndc.y > -1, `${label}: the front of the fountain is off the bottom of the frame`);
    }
  });
});

suite(`${WHAT.name} · the light on the floor`, () => {
  test('the bands on the tiles never touch a wall, never pop, and stay faint', () => {
    /*
      The plan: "Light falls in through the glass panes in moving
      bands." Three of them lie on the board itself. They are light and
      nothing else, so they may be there, but a band that ran up a wall
      or blinked in at the edge would be a thing, not light.
    */
    assertEqual(FLOOR_BANDS, 3, 'bands on the floor');
    const at = new THREE.Vector4();
    const cos = Math.cos(FLOOR_SLANT);
    const sin = Math.sin(FLOOR_SLANT);
    let widest = 0;
    let deepest = 0;
    let brightest = 0;
    for (let k = 0; k < FLOOR_BANDS; k++) {
      let last = floorLight(k, 0, at);
      let lastZ = at.y;
      for (let t = 0.1; t < 400; t += 0.1) {
        const bright = floorLight(k, t, at);
        // The corners of a slanted oblong `at.z` long and `at.w` wide.
        const reachX = (at.z / 2) * cos + (at.w / 2) * sin;
        const reachZ = (at.z / 2) * sin + (at.w / 2) * cos;
        widest = Math.max(widest, Math.abs(at.x) + reachX);
        deepest = Math.max(deepest, Math.abs(at.y) + reachZ);
        brightest = Math.max(brightest, bright);
        // Where it jumps back to the far end it must already be dark.
        if (Math.abs(at.y - lastZ) > 1) assert(bright < 0.02 && last < 0.02, `band ${k} jumps while lit (${last.toFixed(2)} to ${bright.toFixed(2)})`);
        assert(Math.abs(bright - last) < 0.02, `band ${k} changes by ${Math.abs(bright - last).toFixed(3)} in a tenth of a second`);
        last = bright;
        lastZ = at.y;
      }
    }
    note(`${WHAT.name}: the light on the floor reaches x ${widest.toFixed(2)} of ${HALF_W}, z ${deepest.toFixed(2)} of ${HALF_D}, at most ${brightest.toFixed(2)} bright`);
    assert(widest < HALF_W - 0.05, `a band reaches x ${widest.toFixed(2)}: into the side wall`);
    assert(deepest < HALF_D - 0.05, `a band reaches z ${deepest.toFixed(2)}: into an end wall`);
    assert(brightest <= 0.45 + 1e-9 && brightest > 0.3, `the brightest band is ${brightest.toFixed(2)}`);
  });
});
