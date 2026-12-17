import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildMound, buildPit, isWaterPit, MOUND_FOOT } from '../src/arena/hazardShapes';
import { DROPS, FROG_LIME, MIST, PAD_COLORS, PAD_RIM, RAIN_SLANT, RAIN_TOP, rainHome } from '../src/arena/rainforestLife';
import { NEAR_LOG_R } from '../src/arena/rainforestBoard';
import {
  BOUGH,
  BUTTERFLIES,
  BUTTERFLY_SPAN,
  FALLS,
  fallsPoint,
  FROG_HOP,
  FROG_SCALE,
  FROGS,
  LILY_BLOOMS,
  LILY_PADS,
  LIMB_RADIUS,
  limbX,
  limbY,
  PERCH,
  PLUNGE,
  POND,
  POND_BLEND,
  pondDepth,
  RAIN,
  rainAt,
  TOUCAN,
} from '../src/arena/rainforestPlace';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fitCamera, menuCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { JAIL_SLOTS, RETREAT_SLOTS } from '../src/game/stations';
import { TUNING } from '../src/game/tuning';

/*
  Rainforest Falls, Rumble & Rain (built 11 Dec 2026): what is specific
  to this one board. The rules every board shares are in arenaShape,
  hazards, arena, water, itemBlurbs and memory.
*/
const WHAT = {
  id: 'rainforest',
  name: 'Rainforest Falls',
  structure: 'mossLogs',
  jail: 'vineCage',
  mound: 'mossyLog',
  pit: 'plungePool',
  /** The plunge pool is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'plunge pool', mound: 'mossy log', sink: 'Splash! A dice went over the waterfall!' },
  blurb: 'Rain, a waterfall and hopping frogs.',
  lifeFile: 'src/arena/rainforestLife.tsx',
  boardFile: 'src/arena/rainforestBoard.tsx',
  lifeComponent: 'RainforestLife',
} as const;

const id = WHAT.id;
const theme = ARENA_THEMES[id];
const { innerWidth, innerDepth, wallThickness, wallHeight } = TUNING.tray;
const HALF_W = innerWidth / 2;
const HALF_D = innerDepth / 2;
const OUT_X = HALF_W + wallThickness;
const OUT_Z = HALF_D + wallThickness;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

const PHONES = [['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const;

/** How far toward the frame's edge the furthest of these points lands: 1 is the edge. */
function reach(aspect: number, points: [number, number, number][], fit = fitCamera): number {
  const camera = new THREE.PerspectiveCamera();
  fit(camera, aspect);
  let worst = 0;
  for (const [x, y, z] of points) {
    const ndc = new THREE.Vector3(x, y, z).project(camera);
    worst = Math.max(worst, Math.abs(ndc.x), Math.abs(ndc.y));
  }
  return worst;
}

/** Over the floor the dice roll on. */
const overTray = (x: number, z: number) => Math.abs(x) < HALF_W && Math.abs(z) < HALF_D;

suite(`${WHAT.name} · a pass battlefield with a kit of its own`, () => {
  test('it is won on the pass and nowhere else', () => {
    assert(THEMED_ARENA_META[id].pass === true, 'not a pass battlefield');
    assertEqual(THEMED_ARENA_META[id].name, WHAT.name, 'its name');
    assertEqual(THEMED_ARENA_META[id].short, 'Rainforest', 'its short name');
    assertEqual(THEMED_ARENA_META[id].skyColor, '#7ea88a', 'its sky, a misty green');
    assertEqual(ARENA_UNLOCKS[id], undefined, 'it is on the trophy ladder');
    assertEqual(ARENA_PRICES[id], undefined, 'it is for sale');
    assert(PASS_ARENAS.includes(id), 'not listed with the pass battlefields');
    assert(!STORE_ARENAS.includes(id), 'it is on the coin shelf');
    assert(ARENAS[id] !== undefined, 'not in the registry');
  });

  test('its walls, jail, bump and pit are its own, and say what they are', () => {
    assertEqual(theme.structure, WHAT.structure, 'what it is built of');
    assertEqual(ARENA_JAILS[id], WHAT.jail, 'its jail');
    assertEqual(theme.look.mound.kind, WHAT.mound, 'its bump');
    assertEqual(theme.look.pit.kind, WHAT.pit, 'its pit');
    assertEqual(theme.look.pit.water === true, WHAT.water, 'whether the pit is water');
    assertEqual(isWaterPit(theme.look.pit.kind), WHAT.water, 'whether the pit is DRAWN as water');
    assertEqual(theme.look.words.pit, WHAT.words.pit, "the pit's name");
    assertEqual(theme.look.words.mound, WHAT.words.mound, "the bump's name");
    assertEqual(theme.look.words.sink, WHAT.words.sink, 'the message when a die falls in');
    assert(!/[—–]/.test(theme.look.words.sink), 'a long dash in the message');
  });

  test("its colours are the plan's: mossy flagstones, and no green anywhere near the Green face", () => {
    assertEqual(theme.floor.a, '#7a8a5a', 'the flagstones');
    assertEqual(theme.floor.b, '#6b7a4e', 'the flagstones, in shade');
    // Green is the one face this board could swallow (#33cc6b: strong, and
    // toward blue). The paving and the moss in its joints are dull and
    // toward yellow; hold them there.
    const face = { h: 0, s: 0, l: 0 };
    new THREE.Color('#33cc6b').getHSL(face, THREE.SRGBColorSpace);
    for (const [name, hex, limit] of [['the paving', theme.floor.a, 0.3], ['the paving in shade', theme.floor.b, 0.3], ['the moss in the joints', theme.wall.cap, 0.45]] as const) {
      const c = { h: 0, s: 0, l: 0 };
      new THREE.Color(hex).getHSL(c, THREE.SRGBColorSpace);
      assert(c.s < limit, `${name} is ${c.s.toFixed(2)} saturated, too close to a face colour`);
      assert(c.h < face.h - 0.08, `${name} has the Green face's own hue`);
    }
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('its wall and its corners are drawn, from its own file', () => {
    const walls = code('src/arena/storeBoards.tsx');
    assert(/case 'mossLogs': return <LogWall \/>;/.test(walls), 'StoreCrest never draws the log wall: the board would have a bare box for a wall');
    assert(/case 'mossLogs': return <StumpCorner theme=\{theme\} \/>;/.test(walls), 'StoreCorner never draws the stumps');
    const board = code(WHAT.boardFile);
    assert(/for \(const run of RUNS\)/.test(board), 'the logs are no longer laid by walking all four walls');
    assert(/parent\.position\.x < 0/.test(board), 'the corner no longer asks which side it is on: the two stumps would be twins');
  });
});

suite(`${WHAT.name} · the corners`, () => {
  test('the log on each near corner post covers the post, and is no wider than it', () => {
    // The post's cap is a square wallThickness + 0.25 across (ThemedArena's NearCornerPost). A round
    // log on it leaves four corners bare, and they were a flat lime tile that read as a coin on a box.
    const cap = wallThickness + 0.25;
    assert(NEAR_LOG_R * 2 <= cap + 0.001, 'the log is wider than the post it stands on');
    assert(NEAR_LOG_R * 2 >= cap - 0.03, 'the log leaves a bare strip of the cap round it');
    const board = readFileSync(WHAT.boardFile, 'utf8');
    assert(/const r = NEAR_LOG_R;/.test(board), 'the near-corner log is not drawn at the size the test checks');
    // And the cap's four corners are grown over: a cushion of moss at each, on each of the two posts.
    assert(/The four corners of the cap/.test(board), 'nothing grows over the corners the round log leaves bare');
  });
});

suite(`${WHAT.name} · the waterfall and the pond it feeds`, () => {
  test('what stands round the tray stands against a wall, or beyond the jail', () => {
    /*
      Nothing walks round this board, so the strips are not a lane. But
      the rain lands in them, and the board should not be crowded: a
      prop in a strip stands against the wall, and the rest stand beyond
      the far wall, behind the jail.
    */
    for (const p of theme.props) {
      const againstWall = Math.abs(p.x) >= 3.0 && Math.abs(p.x) <= 3.1 && Math.abs(p.z) < OUT_Z;
      const beyond = p.z <= -7.4;
      assert(againstWall || beyond, `a ${p.kind} at (${p.x}, ${p.z}) is out in a strip`);
    }
    for (const kind of ['falls', 'giantFern', 'bigLeaf', 'mushroomLog', 'vinePost']) {
      assert(theme.props.some((p) => p.kind === kind), `no ${kind} among the props`);
    }
    assertEqual(theme.props.filter((p) => p.kind === 'falls').length, 1, 'how many waterfalls');
  });

  test('the waterfall stands where everything else thinks it does', () => {
    const falls = theme.props.find((p) => p.kind === 'falls')!;
    assertEqual(falls.x, FALLS.x, "the waterfall's x, in themeData against rainforestPlace");
    assertEqual(falls.z, FALLS.z, "the waterfall's z");
    assertEqual(falls.scale ?? 1, FALLS.scale, "the waterfall's size");
    // Beyond the far left corner: left of the board's middle, behind the far wall and the jail's back.
    assert(FALLS.x < -HALF_W && FALLS.z < -(OUT_Z + TUNING.prison.depth), 'the waterfall has left the far left corner');
    // The second leap lands in the basin, clear of where the prisoners stand.
    assert(pondDepth(PLUNGE[0], PLUNGE[1]) > 0.2, 'the falls do not land in the water');
    for (const slot of JAIL_SLOTS) {
      assert(Math.hypot(PLUNGE[0] - slot.x, PLUNGE[1] - slot.z) > 1.3, 'the falls land on a prisoner');
    }
  });

  test('both leaps are in the frame, and the lower one is clear of the title', () => {
    /*
      A tall thing beyond the far wall is drawn at the very top of the
      screen. The rock is as tall as it can be and still be in the frame;
      in a battle the title sits over its top, so it is the SECOND leap,
      the one into the basin, that has to be below the title's band.
    */
    const lip = fallsPoint(0, -0.4);
    const shoulder = fallsPoint(-0.7, -0.66);
    const sill = fallsPoint(0, 0.45);
    const tops: [number, number, number][] = [[lip[0], FALLS.lip * FALLS.scale, lip[1]], [shoulder[0], 2.15 * FALLS.scale, shoulder[1]]];
    for (const [label, aspect] of PHONES) {
      const top = reach(aspect, tops);
      note(`${WHAT.name}, ${label}: the top of the waterfall reaches ${(top * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(top <= 1, `${label}: the top of the waterfall is out of the frame`);
      const camera = new THREE.PerspectiveCamera();
      fitCamera(camera, aspect);
      const lower = new THREE.Vector3(sill[0], FALLS.ledge * FALLS.scale, sill[1]).project(camera);
      assert(lower.y <= 0.86, `${label}: the second leap starts at ${lower.y.toFixed(3)}, up in the band the title sits in`);
      assert(Math.abs(lower.x) <= 0.9, `${label}: the second leap is at the very edge of the frame`);
    }
    // On the home screen all of it shows, with room over it.
    const home = new THREE.PerspectiveCamera();
    menuCamera(home, 393 / 852);
    for (const [x, y, z] of tops) {
      const ndc = new THREE.Vector3(x, y, z).project(home);
      assert(ndc.y <= 0.86 && Math.abs(ndc.x) <= 1, `the home screen cuts the top off the waterfall (${ndc.x.toFixed(2)}, ${ndc.y.toFixed(2)})`);
    }
  });

  test('the pond lies behind the jail and beside it, and nowhere it should not', () => {
    // Water where it is meant to be: the basin, behind the jail, and off to the right.
    assert(pondDepth(-3.3, -6.4) > 0.3, 'no basin at the foot of the falls');
    assert(pondDepth(0, -7.9) > 0.3, 'no pond behind the jail');
    assert(pondDepth(4.4, -7.3) > 0, 'the pond no longer runs off the right of the frame');
    // Never under the tray, its walls or the strips beside it.
    for (let x = -4.6; x <= 4.6; x += 0.2) {
      for (let z = -OUT_Z - 0.3; z <= 9; z += 0.2) {
        assert(pondDepth(x, z) < 0, `the pond reaches (${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
    }
    // Never under a prisoner, a pad of the retreat, or a prop that is not standing in it on purpose.
    for (const slot of [...JAIL_SLOTS, ...RETREAT_SLOTS]) assert(pondDepth(slot.x, slot.z) < -0.2, 'the pond comes under a figure');
    for (const p of theme.props) {
      if (p.kind !== 'falls') assert(pondDepth(p.x, p.z) < 0, `a ${p.kind} at (${p.x}, ${p.z}) stands in the pond`);
    }
  });

  test('the stream runs on past the right-hand edge of every frame', () => {
    /*
      On a phone the stream leaves the picture a little way past the
      narrows. An iPad's frame is half as wide again, and with two
      players each board is in a frame wider than it is tall: out there
      a stream that stopped would be seen to stop. The ground it lies
      on is 13 wide either side of the board, so that is as far as any
      frame can ask it to go.
    */
    const GROUND = 13;
    const end = Math.max(...POND.map(([x, , rx]) => x + rx));
    const frames = [...PHONES, ['iPad', 3 / 4], ['iPhone 15, two players', 393 / 426], ['iPad, two players', 768 / 480]] as const;
    for (const [label, aspect] of frames) {
      for (const fit of [fitCamera, menuCamera]) {
        const camera = new THREE.PerspectiveCamera();
        fit(camera, aspect);
        let edge = 0;
        while (edge < 30 && Math.abs(new THREE.Vector3(edge, 0, -7.1).project(camera).x) <= 1) edge += 0.05;
        assert(end > Math.min(edge, GROUND) + 0.3, `${label}: the frame sees to x ${edge.toFixed(1)}, and the stream stops at ${end.toFixed(1)}`);
      }
    }
    // And it is one stream all the way, not a string of puddles.
    const tail = POND.slice(3);
    for (let i = 0; i + 1 < tail.length; i++) {
      for (let k = 0; k <= 10; k++) {
        const x = tail[i][0] + ((tail[i + 1][0] - tail[i][0]) * k) / 10;
        const z = tail[i][1] + ((tail[i + 1][1] - tail[i][1]) * k) / 10;
        assert(pondDepth(x, z) > 0.08, `the stream runs dry at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
    }
  });

  test('the shader draws the same pond the pads and the frogs are placed in', () => {
    const life = code(WHAT.lifeFile);
    assert(/uOvals: \{ value: POND\.map\(/.test(life), 'the pond shader is no longer given the list of ovals');
    assert(/uOvals\[\$\{POND\.length\}\]/.test(life), 'the shader has its own idea of how many ovals there are');
    assert(/exp\(e \* \$\{POND_BLEND\.toFixed\(1\)\}\)/.test(life), 'the shader joins the ovals its own way');
    assert(/uPlunge: \{ value: new THREE\.Vector2\(PLUNGE\[0\], PLUNGE\[1\]\) \}/.test(life), 'the white water is not where the falls land');
    assert(POND.length >= 5 && POND_BLEND > 4, 'the pond is not the pond it was');
  });

  test('every lily pad lies in the water, clear of the falls and of the others', () => {
    LILY_PADS.forEach(([x, z, r], i) => {
      assert(pondDepth(x, z) >= r * 0.9, `pad ${i} at (${x}, ${z}) hangs over the bank`);
      // The shader's white water is 0.6 across from where the falls land.
      assert(Math.hypot(x - PLUNGE[0], z - PLUNGE[1]) > 0.6 + r, `pad ${i} is in the white water under the falls`);
      LILY_PADS.forEach(([ox, oz, or], k) => {
        if (k > i) assert(Math.hypot(x - ox, z - oz) > r + or, `pads ${i} and ${k} overlap`);
      });
    });
    for (const [pad] of LILY_BLOOMS) {
      assert(pad >= 0 && pad < LILY_PADS.length, 'a flower on a pad that is not there');
      assert(!FROGS.some((f) => f.pads.includes(pad)), `a frog lands on the flower on pad ${pad}`);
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
    for (const file of [WHAT.lifeFile, WHAT.boardFile]) {
      const src = code(file);
      assert(/useSceneryTick\(/.test(src), `nothing in ${file} is on the scenery clock`);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // The pond, the mist, the rain, the toucan, the frogs and the butterflies all move.
    assert((life.match(/useSceneryTick\(/g) ?? []).length >= 6, 'part of the life has stopped moving');
    // And each is put in its place before the first tick: an instanced mesh
    // nobody has placed is drawn in a heap at the middle of the board.
    assert((life.match(/tick\(0\)/g) ?? []).length >= 6, 'something is not in place until the first tick');
  });

  test('every texture it builds goes through the app-wide cache', () => {
    // The life paints its one picture (the mist) with the board file's
    // painter, which builds and caches in the same function.
    const built = (life.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
    const cached = (life.match(/cachedTexture\(/g) ?? []).length;
    assert(built <= cached, `${built} textures built, ${cached} cachedTexture calls`);
    const board = code(WHAT.boardFile);
    const painter = board.slice(board.indexOf('export function texture('), board.indexOf('function wrapNoise('));
    assert(/cachedTexture\(/.test(painter) && /new THREE\.DataTexture\(/.test(painter), 'the painter no longer builds its picture inside the cache');
    assertEqual((board.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length, 1, 'how many places the board file builds a texture');
  });

  test('what it builds by hand it frees', () => {
    // Every shader and every fused geometry is made in a hook that disposes of it on unmount.
    for (const file of [WHAT.lifeFile, WHAT.boardFile]) {
      const src = code(file);
      const shaders = (src.match(/new THREE\.ShaderMaterial\(/g) ?? []).length;
      const freed = (src.match(/(water|material)\.dispose\(\)/g) ?? []).length;
      assert(shaders >= 1 && freed >= shaders, `${file}: ${shaders} shaders made, ${freed} freed`);
    }
    assert(/useEffect\(\(\) => \(\) => geo\.dispose\(\), \[geo\]\)/.test(code(WHAT.boardFile)), 'useFused no longer frees what it fused');
  });

  test('the rain comes and goes on a slow clock, and it is raining most of the time', () => {
    assertEqual(rainAt(0), 1, 'the rain at the start of its round');
    assertEqual(rainAt((RAIN.gone + RAIN.back) / 2), 0, 'the rain in the middle of the lull');
    assertEqual(rainAt(RAIN.period + 3), rainAt(3), 'the rain one round later');
    let wet = 0;
    let last = rainAt(0);
    for (let t = 0; t <= RAIN.period; t += 0.05) {
      const now = rainAt(t);
      // Twenty frames a second is what the board gets between rolls: no jump a frame could show.
      assert(Math.abs(now - last) < 0.03, `the rain jumps at ${t.toFixed(2)}s`);
      last = now;
      if (now > 0.5) wet += 0.05;
    }
    assert(wet / RAIN.period > 0.55 && wet / RAIN.period < 0.85, `it rains for ${((wet / RAIN.period) * 100).toFixed(0)}% of the round`);
    assert(RAIN.back - RAIN.gone >= 10, 'the lull is too short for the butterflies to fly');
  });

  test('no rain falls over the tray or in front of the jail', () => {
    /*
      A streak comes down on a slant, along z: from above a streak that
      fell straight would be a dot. Along z and never across, so one bound
      for a strip is over that strip all the way down.
    */
    assert(RAIN_SLANT > 0.2 && RAIN_SLANT < 0.7, 'the rain falls straight, or flat');
    assert(/new THREE\.Vector3\(0, 1, -RAIN_SLANT\)/.test(life), 'the rain slants across the board, not along it');
    let strips = 0;
    let walls = 0;
    let beyond = 0;
    for (let i = 0; i < DROPS; i++) {
      const h = rainHome(i);
      for (let up = 0; up <= RAIN_TOP; up += 0.2) {
        const z = h.z - up * RAIN_SLANT;
        assert(!overTray(h.x, z), `streak ${i} passes over the tray at (${h.x.toFixed(2)}, ${z.toFixed(2)})`);
      }
      for (const slot of JAIL_SLOTS) {
        assert(Math.hypot(h.x - slot.x, h.z - slot.z) > 1.0, `streak ${i} lands on the jail`);
      }
      if (h.ground > 1) {
        walls++;
        assert(Math.abs(h.x) > HALF_W && Math.abs(h.x) < OUT_X && Math.abs(h.z) < OUT_Z, `streak ${i} lands in the air, not on a wall top`);
      } else if (h.z < -OUT_Z) beyond++;
      else strips++;
    }
    assert(strips > 30 && walls > 8 && beyond > 20, `the rain has left part of the board dry: ${strips} in the strips, ${walls} on the walls, ${beyond} beyond the far wall`);
  });

  test('the mist lies on the water, not on the board or the prisoners', () => {
    for (const [x, y, z, size, drift] of MIST) {
      const far = size / 2 + drift;
      assert(z + far < -OUT_Z || x + far < -OUT_X, `mist at (${x.toFixed(1)}, ${z.toFixed(1)}) drifts over the tray`);
      assert(y < 1.3, 'mist hangs higher than the wall');
      for (const slot of JAIL_SLOTS) {
        assert(Math.hypot(x - slot.x, z - slot.z) > size / 2 + drift * 0.5 + 0.3, `mist at (${x.toFixed(1)}, ${z.toFixed(1)}) drifts in front of a prisoner`);
      }
    }
  });

  test('the toucan keeps to its bough, outside the wall and inside the frame', () => {
    const zs = BOUGH.slice(1).map((p) => p[2]);
    assert(Math.min(PERCH.from, PERCH.to) >= Math.min(...zs) + 0.3 && Math.max(PERCH.from, PERCH.to) <= Math.max(...zs) - 0.3, 'the toucan hops off the end of the limb');
    const points: [number, number, number][] = [];
    for (let k = 0; k <= 20; k++) {
      const z = zs[0] + ((zs[zs.length - 1] - zs[0]) * k) / 20;
      // The limb runs along the strip: beside the wall, never over it, and above its top.
      assert(limbX(z) - LIMB_RADIUS > OUT_X + 0.1, `the limb is over the wall at z ${z.toFixed(2)}`);
      if (z >= PERCH.from && z <= PERCH.to) {
        assert(limbY(z) > wallHeight + 0.2, 'the toucan sits lower than the top of the wall');
        // The bird, beak to tail and wing to wing, at the top of a hop.
        for (const side of [-1, 1]) points.push([limbX(z) + side * 0.12 * TOUCAN.scale, limbY(z) + LIMB_RADIUS + TOUCAN.height + 0.3 * TOUCAN.scale, z + side * TOUCAN.reach * TOUCAN.scale]);
      }
    }
    assert(points.length >= 8, 'no stretch of the limb is the perch');
    for (const [label, aspect] of PHONES) {
      const r = reach(aspect, points);
      note(`${WHAT.name}, ${label}: the toucan reaches ${(r * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(r <= 0.97, `${label}: the toucan is cut off`);
    }
    assert(TOUCAN.sits >= 1.2 && TOUCAN.hop >= 0.3, 'the toucan hops too fast to be seen at twenty frames a second');
  });

  test('each frog has its own round of pads, and its hops stay in the frame', () => {
    const used = new Set<number>();
    const points: [number, number, number][] = [];
    for (const frog of FROGS) {
      assert(frog.pads.length >= 3, 'a frog with nowhere to go');
      for (const pad of frog.pads) {
        assert(pad >= 0 && pad < LILY_PADS.length, 'a frog hops to a pad that is not there');
        assert(!used.has(pad), `two frogs share pad ${pad}`);
        used.add(pad);
        // A frog is bigger than life; the pad it sits on has to be big enough to look as if it holds it.
        assert(LILY_PADS[pad][2] >= 0.17, `pad ${pad} is too small for a frog`);
        points.push([LILY_PADS[pad][0], FROG_HOP.height + 0.15, LILY_PADS[pad][1]]);
      }
      // No hop so long that it is a flight.
      frog.pads.forEach((pad, i) => {
        const next = LILY_PADS[frog.pads[(i + 1) % frog.pads.length]];
        const far = Math.hypot(next[0] - LILY_PADS[pad][0], next[1] - LILY_PADS[pad][1]);
        assert(far < 1.3, `a hop of ${far.toFixed(2)} from pad ${pad}`);
      });
    }
    assert(FROGS.length === 3 && FROG_SCALE >= 1.3, 'the frogs have gone, or shrunk to specks');
    assert(FROG_HOP.seconds >= 0.5, 'a hop is over in fewer than ten frames at twenty a second');
    for (const [label, aspect] of PHONES) {
      const r = reach(aspect, points);
      note(`${WHAT.name}, ${label}: the frogs reach ${(r * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(r <= 0.97, `${label}: a frog hops out of the frame`);
    }
  });

  test('a frog can be told from the pad it sits on, and one of them is out in the open', () => {
    // A lime frog on a pale green pad, behind a green lattice, was a smudge (review, 11 Dec 2026).
    const lightness = (hex: string) => {
      const hsl = { h: 0, s: 0, l: 0 };
      return new THREE.Color(hex).getHSL(hsl).l;
    };
    const frog = lightness(FROG_LIME);
    for (const pad of [...PAD_COLORS, PAD_RIM]) {
      assert(frog - lightness(pad) >= 0.2, `a frog (${FROG_LIME}) is too near the lightness of a pad (${pad})`);
    }
    assert(FROG_SCALE >= 1.9, 'the frogs are too small to be told from the leaves at the size of a phone');
    // The bay beside the jail's right end is clear of the jail's vines: a whole round of pads out there.
    const bay = FROGS.filter((f) => f.pads.every((p) => LILY_PADS[p][0] >= 2.9));
    assert(bay.length >= 1, 'no frog lives out in the bay where the camera sees it plainly');
    // And what stands at the water's edge does not stand over it: no rushes on the bay's near bank.
    const life = readFileSync(WHAT.lifeFile, 'utf8');
    assert(!/\[3\.2, -7\.0, 1\.1\]/.test(life), 'a clump of rushes is back on the near bank of the bay, over the frog');
  });

  test('the butterflies rest beside a plant and never fly over the tray', () => {
    const leafy = theme.props.filter((p) => p.kind === 'bigLeaf' || p.kind === 'giantFern');
    const points: [number, number, number][] = [];
    for (const fly of BUTTERFLIES) {
      const [rx, ry, rz] = fly.rest;
      assert(leafy.some((p) => Math.hypot(p.x - rx, p.z - rz) < 0.7), `a butterfly rests at (${rx}, ${rz}), by no leaf at all`);
      assert(ry < 0.6, 'a butterfly sits out the rain up in the open');
      // The whole of its loop, wing tips included.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const x = fly.fly[0] + sx * (fly.wander[0] + BUTTERFLY_SPAN);
          const z = fly.fly[2] + sz * (fly.wander[1] + BUTTERFLY_SPAN);
          assert(Math.abs(x) > OUT_X || z < -OUT_Z, `a butterfly flies over the board at (${x.toFixed(2)}, ${z.toFixed(2)})`);
          points.push([x, fly.fly[1] + 0.2, z]);
        }
      }
      // And the straight line out from where it rests to where it flies.
      for (let k = 0; k <= 10; k++) {
        const x = rx + ((fly.fly[0] - rx) * k) / 10;
        const z = rz + ((fly.fly[2] - rz) * k) / 10;
        assert(Math.abs(x) > OUT_X || z < -OUT_Z, 'a butterfly crosses the board on its way out');
      }
      // Beyond the far wall it flies behind the jail, not through it.
      if (fly.fly[2] < -OUT_Z) assert(fly.fly[2] + fly.wander[1] < JAIL_SLOTS[0].z - 1.6, 'a butterfly flies through the jail');
    }
    for (const [label, aspect] of PHONES) {
      const r = reach(aspect, points);
      note(`${WHAT.name}, ${label}: the butterflies reach ${(r * 100).toFixed(0)}% of the way to the frame's edge`);
      assert(r <= 1, `${label}: a butterfly leaves the frame`);
    }
  });
});

suite(`${WHAT.name} · the two traps`, () => {
  test('the log lies the whole way across its hummock', () => {
    /*
      The first mossy log was three short lengths, and the two that
      sloped away were let down inside the dome until only a line of
      each showed: a green ball with a stub on it. Now it is one tube
      that follows the dome, so from above it is a log from one side to
      the other.
    */
    const built = buildMound(theme.look.mound);
    let log: THREE.Mesh | null = null;
    built.group.traverse((o) => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.geometry.type === 'TubeGeometry') log = o;
    });
    assert(log !== null, 'the bump has no log on it');
    const pos = (log as unknown as THREE.Mesh).geometry.getAttribute('position');
    let reachOut = 0;
    let top = 0;
    for (let i = 0; i < pos.count; i++) {
      reachOut = Math.max(reachOut, Math.hypot(pos.getX(i), pos.getZ(i)));
      top = Math.max(top, pos.getY(i));
    }
    assert(reachOut > MOUND_FOOT * 0.82, `the log only reaches ${reachOut.toFixed(2)} of the bump's ${MOUND_FOOT.toFixed(2)}`);
    assert(top > 0.42, 'the log does not go over the top of the bump');
    built.dispose();
  });

  test('the plunge pool has a fall of its own, on the waterfall side', () => {
    const built = buildPit(theme.look.pit);
    // Two things move: the water coming over the sill, and the pool where it lands.
    assertEqual(built.live.length, 2, 'how many moving shaders the pit has');
    let strip: THREE.Mesh | null = null;
    built.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial && 'uWater' in o.material.uniforms) strip = o;
    });
    assert(strip !== null, 'no water comes over the sill');
    const pos = (strip as unknown as THREE.Mesh).geometry.getAttribute('position');
    let high = 0;
    for (let i = 0; i < pos.count; i++) {
      // It comes from the far side, which is the waterfall's end of the board.
      assert(pos.getZ(i) < -0.9, 'the fall into the pit is not on its far side');
      high = Math.max(high, pos.getY(i));
    }
    assert(high > 0.3, 'the water does not fall from any height');
    built.dispose();
  });
});
