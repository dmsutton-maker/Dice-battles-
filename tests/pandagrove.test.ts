import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { buildJail } from '../src/arena/jails';
import { CUB_TIMING } from '../src/arena/pandaLife';
import { caneGeometry, clumpPlacements, fencePlacements, leafGeometry } from '../src/arena/pandagroveBoard';
import {
  BIG_PANDA,
  BRIDGE,
  bridgeLift,
  BROOK,
  BROOK_WIDTH,
  CUB_PATH,
  CUB_PATH_LENGTH,
  cubAt,
  CubSpot,
  distanceToCubPath,
  SEAT_CLEAR,
  SMALL_PANDA,
} from '../src/arena/pandaPlace';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { CORNER_TOWERS } from '../src/game/stations';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  Panda Grove's own tests (Season 6 of the pass, Bamboo & Blossom, built
  11 Dec 2026). Everything here is specific to this one board; the
  rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory.

  What is particular to this board is that three things have to agree
  about where they are: the props (themeData.ts), the two pandas and
  the cub's path (pandaPlace.ts), and the bridge the path goes over.
*/
const WHAT = {
  id: 'pandagrove',
  name: 'Panda Grove',
  structure: 'bambooFence',
  jail: 'groveCage',
  mound: 'bambooLeaves',
  pit: 'brook',
  water: true,
  words: { pit: 'stream', mound: 'leaf pile', sink: 'Splash! A dice fell in the stream!' },
  blurb: 'Pandas munching bamboo in the mist.',
  lifeFile: 'src/arena/pandaLife.tsx',
  lifeComponent: 'PandaLife',
  ownFiles: ['src/arena/pandaLife.tsx', 'src/arena/pandagroveBoard.tsx', 'src/arena/pandaPlace.ts'],
} as const;

type Id = keyof typeof ARENA_THEMES;
const id = WHAT.id as Id;

/** Source with its comments removed, so a phrase in an explanation cannot pass for code. */
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

const outX = TUNING.tray.innerWidth / 2 + TUNING.tray.wallThickness;
const outZ = TUNING.tray.innerDepth / 2 + TUNING.tray.wallThickness;

/** How much ground each kind of prop takes up round its middle, before its scale. */
const FOOTPRINT: Record<string, number> = { bambooClump: 0.3, riverStones: 0.36, stoneLantern: 0.26 };

/** The cub's path, a point every ten centimetres. */
function walk(): CubSpot[] {
  const out: CubSpot[] = [];
  for (let d = 0; d <= CUB_PATH_LENGTH; d += 0.1) out.push(cubAt(d, { x: 0, y: 0, z: 0, heading: 0 }));
  out.push(cubAt(CUB_PATH_LENGTH, { x: 0, y: 0, z: 0, heading: 0 }));
  return out;
}

suite(`${WHAT.name} · a pass battlefield with a kit of its own`, () => {
  test('it is won on the pass and nowhere else', () => {
    assert(THEMED_ARENA_META[id].pass === true, 'not a pass battlefield');
    assertEqual(THEMED_ARENA_META[id].name, WHAT.name, 'its name');
    assertEqual(THEMED_ARENA_META[id].short, 'Pandas', 'its short name');
    assertEqual(THEMED_ARENA_META[id].skyColor, '#cfe8d8', 'its sky');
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
  });

  // The plan's pale gravel (#d8d0b8 / #c8c0a8) sat 20 Lab from a white
  // die in the picture and read washed out; since 13 Dec 2026 it is a
  // deeper warm grey, 47 from the die.
  test('the floor is gravel deep enough for a white die to show on', () => {
    const t = ARENA_THEMES[id];
    assertEqual(t.floor.a, '#82786a', 'the gravel');
    assertEqual(t.floor.b, '#62594e', "the rake's grooves in it");
  });

  test('its line in the preview is the one agreed, and fits', () => {
    assertEqual(ARENA_BLURBS[id], WHAT.blurb, 'the blurb');
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('the stream has leaves afloat on it and a spout standing over its bank', () => {
    const built = buildPit(ARENA_THEMES[id].look.pit);
    let afloat = 0;
    let tallest = 0;
    built.group.updateMatrixWorld(true);
    built.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if ((o.userData.hazard ?? {}).float) afloat += o instanceof THREE.InstancedMesh ? o.count : 1;
      const box = new THREE.Box3().setFromObject(o);
      tallest = Math.max(tallest, box.max.y);
    });
    built.dispose();
    assert(afloat >= 3, `only ${afloat} leaves on the water`);
    assert(tallest > 0.4 && tallest < 0.6, `the spout stands ${tallest.toFixed(2)} high`);
  });

  test('the cage is low in the middle, so the cub is seen going by behind it', () => {
    let middle = 0;
    let posts = 0;
    for (const layer of buildJail(ARENA_JAILS[id])) {
      for (const m of layer.meshes) {
        const pos = m.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i) + layer.pivot[0];
          const y = pos.getY(i) + layer.pivot[1];
          if (Math.abs(x) < 2.1) middle = Math.max(middle, y);
          else posts = Math.max(posts, y);
        }
        m.geometry.dispose();
      }
    }
    note(`${WHAT.name}: the cage's lattice reaches ${middle.toFixed(2)}, its posts ${posts.toFixed(2)}`);
    assert(middle <= 1.2, `the lattice is ${middle.toFixed(2)} high`);
    assert(posts > middle, 'the posts are no taller than the lattice');
  });
});

suite(`${WHAT.name} · the pandas, the cub and what stands round them`, () => {
  const props = ARENA_THEMES[id].props;

  test('beside the tray, everything that stands is against the wall', () => {
    /*
      Whatever moves on this board moves round the OUTSIDE of the tray,
      and the pandas sit there. A prop in a strip stands against the wall
      (x about ±3.05); anything else is beyond the far wall.
    */
    for (const p of props) {
      if (Math.abs(p.z) > outZ) continue;
      assert(Math.abs(p.x) >= 3.0 && Math.abs(p.x) <= 3.1, `a ${p.kind} at (${p.x}, ${p.z}) is out in the strip`);
    }
  });

  test('nothing stands in the cub\'s way, or where a panda sits', () => {
    let closest = Infinity;
    for (const p of props) {
      if (p.kind === 'footbridge') continue;
      const reach = (FOOTPRINT[p.kind] ?? 0.4) * (p.scale ?? 1);
      const gap = distanceToCubPath(p.x, p.z) - reach - CUB_TIMING.radius;
      closest = Math.min(closest, gap);
      assert(gap >= 0, `the cub rolls into the ${p.kind} at (${p.x}, ${p.z})`);
      for (const seat of [BIG_PANDA, SMALL_PANDA]) {
        assert(Math.hypot(p.x - seat.x, p.z - seat.z) >= SEAT_CLEAR + reach, `a ${p.kind} at (${p.x}, ${p.z}) is where a panda sits`);
      }
    }
    note(`${WHAT.name}: the cub clears every prop by at least ${closest.toFixed(2)}`);
  });

  test('the pandas sit in the strips, one each side, and not level with each other', () => {
    assert(BIG_PANDA.x < -outX && SMALL_PANDA.x > outX, 'a panda is not outside the wall');
    assert(Math.abs(BIG_PANDA.z) < outZ && Math.abs(SMALL_PANDA.z) < outZ, 'a panda is not beside the tray');
    assert(Math.abs(BIG_PANDA.z - SMALL_PANDA.z) > 1, 'the two pandas are level with each other');
    assert(BIG_PANDA.size > SMALL_PANDA.size, 'the two pandas are the same size');
    // Clear of the wall, which ends at 2.8 and has the poles' two centimetres on it.
    for (const seat of [BIG_PANDA, SMALL_PANDA]) {
      assert(Math.abs(seat.x) - 0.44 * seat.size >= outX + 0.02, 'a panda sits in the fence');
    }
  });

  test('the cub goes from one panda to the other, round the far end', () => {
    const [ax, az] = CUB_PATH[0];
    const [bx, bz] = CUB_PATH[CUB_PATH.length - 1];
    const fromBig = Math.hypot(ax - BIG_PANDA.x, az - BIG_PANDA.z);
    const fromSmall = Math.hypot(bx - SMALL_PANDA.x, bz - SMALL_PANDA.z);
    assert(fromBig > 0.75 && fromBig < 1.9, `it starts ${fromBig.toFixed(2)} from the big panda`);
    assert(fromSmall > 0.6 && fromSmall < 1.6, `it ends ${fromSmall.toFixed(2)} from the small one`);
    let farthest = 0;
    for (const s of walk()) {
      // Never on the tray or over its walls, never through the jail's platform.
      assert(Math.abs(s.x) > outX + CUB_TIMING.radius || s.z < -outZ, `the cub is on the tray at (${s.x.toFixed(2)}, ${s.z.toFixed(2)})`);
      const onPlatform = Math.abs(s.x) < 2.45 + CUB_TIMING.radius && s.z > -6.9 - CUB_TIMING.radius && s.z < -outZ;
      assert(!onPlatform, `the cub rolls through the jail at (${s.x.toFixed(2)}, ${s.z.toFixed(2)})`);
      farthest = Math.min(farthest, s.z);
    }
    // Behind the jail it has to be far enough back to be seen over the cage, and no further.
    assert(farthest <= -8.3 && farthest >= -8.6, `behind the jail the cub is at z ${farthest.toFixed(2)}`);
  });

  test('the bridge is where the path crosses the stream, and lies along it', () => {
    const bridge = props.find((p) => p.kind === 'footbridge');
    assert(bridge !== undefined, 'there is no bridge');
    assertEqual(bridge!.x, BRIDGE.x, "the bridge's x");
    assertEqual(bridge!.z, BRIDGE.z, "the bridge's z");
    assertEqual(bridge!.scale ?? 1, 1, "the bridge's scale");
    assert(distanceToCubPath(BRIDGE.x, BRIDGE.z) < 0.03, 'the path misses the middle of the bridge');
    // On the deck the cub is lifted by the hump; off it, not at all.
    let top = 0;
    for (const s of walk()) {
      top = Math.max(top, s.y);
      const here = Math.hypot(s.x - BRIDGE.x, s.z - BRIDGE.z);
      if (here > BRIDGE.length / 2 + 0.05) assertEqual(s.y, 0, 'the cub is off the ground away from the bridge');
      if (here < 0.3) {
        // The path runs along the bridge's length.
        const along = Math.sin(s.heading) * Math.cos(BRIDGE.yaw) - Math.cos(s.heading) * Math.sin(BRIDGE.yaw);
        assert(Math.abs(along) > 0.985, 'the path crosses the bridge at an angle');
      }
    }
    assert(Math.abs(top - (0.03 + BRIDGE.rise)) < 0.01, `the cub only climbs ${top.toFixed(2)} on the bridge`);
    assertEqual(bridgeLift(BRIDGE.x + 2, BRIDGE.z), 0, 'the deck reaches beyond the bridge');
    // The stream goes under the middle of it, square to it.
    const k = BROOK.findIndex(([x, z]) => Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < 0.01);
    assert(k > 0 && k < BROOK.length - 1, 'the stream does not go under the middle of the bridge');
    const fx = BROOK[k + 1][0] - BROOK[k - 1][0];
    const fz = BROOK[k + 1][1] - BROOK[k - 1][1];
    const across = (fx * Math.cos(BRIDGE.yaw) - fz * Math.sin(BRIDGE.yaw)) / Math.hypot(fx, fz);
    assert(Math.abs(across) < 0.2, 'the stream does not run square to the bridge');
  });

  test('away from the bridge the stream keeps off the path, and ends under the jail', () => {
    for (let i = 0; i < BROOK.length - 1; i++) {
      for (let t = 0; t <= 1; t += 0.1) {
        const x = BROOK[i][0] + (BROOK[i + 1][0] - BROOK[i][0]) * t;
        const z = BROOK[i][1] + (BROOK[i + 1][1] - BROOK[i][1]) * t;
        if (Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < BRIDGE.length / 2) continue;
        assert(distanceToCubPath(x, z) > BROOK_WIDTH / 2 + CUB_TIMING.radius, `the cub rolls through the stream at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      }
    }
    const [ex, ez] = BROOK[BROOK.length - 1];
    assert(Math.abs(ex) < 2.45 && ez > -6.9 && ez < -4.9, 'the stream does not end under the platform');
  });

  test('the somersaults come out even: the cub arrives sitting up', () => {
    assert(Math.abs(CUB_TIMING.hops * CUB_TIMING.hop - CUB_PATH_LENGTH) < 1e-9, 'the hops do not add up to the path');
    // Two turns to a hop, rolling without slipping.
    assert(Math.abs(CUB_TIMING.radius * 4 * Math.PI - CUB_TIMING.hop) < 1e-9, 'the cub slides as it rolls');
    assert(CUB_TIMING.radius > 0.16 && CUB_TIMING.radius < 0.24, `the cub is ${CUB_TIMING.radius.toFixed(2)} round`);
    note(`${WHAT.name}: the cub is ${(CUB_TIMING.radius * 2).toFixed(2)} across and takes ${CUB_TIMING.trip.toFixed(0)}s each way, ${CUB_TIMING.hops} sits on the way`);
    assert(CUB_TIMING.trip > 25 && CUB_TIMING.trip < 60, `a trip takes ${CUB_TIMING.trip.toFixed(0)} seconds`);
  });

  test('the pandas and the cub are inside both phone frames, and under the title', () => {
    for (const [label, aspect] of [['iPhone 15', 393 / 852], ['iPhone SE', 375 / 667]] as const) {
      const camera = new THREE.PerspectiveCamera();
      fitCamera(camera, aspect);
      let worst = 0;
      let highest = -1;
      const see = (x: number, y: number, z: number) => {
        const ndc = new THREE.Vector3(x, y, z).project(camera);
        worst = Math.max(worst, Math.abs(ndc.x), Math.abs(ndc.y));
        highest = Math.max(highest, ndc.y);
      };
      for (const s of walk()) {
        for (const y of [0, CUB_TIMING.radius * 2]) {
          for (const side of [-1, 1]) see(s.x + side * CUB_TIMING.radius, s.y + y, s.z);
        }
      }
      // A panda: its middle half a unit wide either side, up to the top of its head.
      for (const seat of [BIG_PANDA, SMALL_PANDA]) {
        for (const side of [-1, 1]) {
          see(seat.x + side * 0.44 * seat.size, 0.5 * seat.size, seat.z);
          see(seat.x + side * 0.3 * seat.size, 1.0 * seat.size, seat.z);
        }
      }
      note(`${WHAT.name}, ${label}: the pandas and the cub reach ${(worst * 100).toFixed(0)}% of the way to the frame's edge, ${(highest * 100).toFixed(0)}% up it`);
      assert(worst <= 1, `${label}: a panda or the cub leaves the frame`);
      // The same limit the jails are held to: above this is the title and the score.
      assert(highest <= 0.86, `${label}: the cub goes ${(highest * 100).toFixed(0)}% of the way up, into the title band`);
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
    for (const file of WHAT.ownFiles) {
      const src = code(file);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
  });

  test('everything a tick places is in place before the first tick', () => {
    // An instanced mesh or a moving group whose tick has never run sits at the origin: a white ball in the middle of the board.
    for (const file of ['src/arena/pandaLife.tsx', 'src/arena/pandagroveBoard.tsx']) {
      const src = code(file);
      const ticks = (src.match(/useSceneryTick\(tick\)/g) ?? []).length;
      const placed = (src.match(/tick\(0\)/g) ?? []).length;
      assert(ticks > 0 && placed >= ticks, `${file}: ${ticks} ticks, ${placed} of them run once on mount`);
    }
  });

  test('every texture it builds goes through the app-wide cache', () => {
    // The Twinkle Market's own leak (9 Nov 2026): a DataTexture in a bare useMemo.
    for (const file of ['src/arena/pandaLife.tsx', 'src/arena/pandagroveBoard.tsx']) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('every geometry built by hand is freed with its component', () => {
    // JSX geometry is React's to free. What is made with `new` in a component goes through useBuilt, or is disposed in a cleanup.
    for (const file of ['src/arena/pandaLife.tsx', 'src/arena/pandagroveBoard.tsx']) {
      const src = code(file);
      assert(/useBuilt\(/.test(src), `${file} builds nothing through useBuilt`);
      assert(!/useMemo\(\(\) => new THREE\.\w+Geometry/.test(src), `${file} keeps a geometry in a bare useMemo`);
    }
    const board = code('src/arena/pandagroveBoard.tsx');
    assert(/water\.dispose\(\);\s*bed\.dispose\(\);/.test(board), "the stream's two ribbons are never freed");
  });
});

suite(`${WHAT.name} · the fence, the bamboo and what they cost`, () => {
  const fence = fencePlacements();

  test('no post looks like a beetle: the lashing is hemp, and nothing sticks out of it', () => {
    /*
      The first fence tied every post with two rings of near-black rope and a
      crossed lashing whose loose ends stuck out sideways. Seen from above that
      is a pale shell, a dark body and legs, twenty-five times round the
      board (review, 11 Dec 2026). The rope is a middling brown now, and the
      only loose cords are the two straps over the near corners' caps.
    */
    const hsl = { h: 0, s: 0, l: 0 };
    for (const list of [fence.rings, fence.cords]) {
      for (const item of list) {
        new THREE.Color(item.color).getHSL(hsl, THREE.SRGBColorSpace);
        assert(hsl.l >= 0.3, `a ring or cord on the fence is nearly black (${item.color})`);
      }
    }
    assert(fence.cords.length <= 2, `${fence.cords.length} loose cords on the fence: only the two straps over the near caps are meant`);
  });

  test('no gap between the near wall\'s posts is wide enough to leave it bare', () => {
    // The wall audit found the near wall dipping where its first two posts stood 1.68 apart; the long walls and the far one pass it.
    const src = code('src/arena/pandagroveBoard.tsx');
    const table = /const POSTS[^=]*=\s*\[([\s\S]*?)\n\];/.exec(src);
    assert(table !== null, 'the post table is not where this test looks');
    const walls = [...table![1].matchAll(/\[([^\]]*)\]/g)].map((m) => m[1].split(',').map(Number));
    assertEqual(walls.length, 4, 'a set of posts for each wall');
    const near = walls[3];
    const gaps = near.map((at, i) => at - (i ? near[i - 1] : 0));
    gaps.push(TUNING.tray.innerWidth - near[near.length - 1]);
    assert(Math.max(...gaps) <= 1.6, `the near wall has a gap of ${Math.max(...gaps).toFixed(2)} between posts`);
    assert(new Set(gaps.map((g) => g.toFixed(2))).size === gaps.length, 'two gaps on the near wall are the same');
  });

  test('the bamboo and the fence stay within a budget, because split screen draws the whole board twice', () => {
    /*
      Nothing else measures what a board costs. These are today's numbers
      with a tenth in hand: a clump is two draw calls, the fence is four,
      and a leaf is twenty triangles. Raise them on purpose, having looked.
    */
    const pole = caneGeometry([0.37, 0.71], 5, false);
    const stout = caneGeometry([0.2, 0.5, 0.8], 8, true);
    const cane = caneGeometry([0.16, 0.34, 0.52, 0.69, 0.85], 5, false);
    const leaf = leafGeometry();
    const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    let leaves = 0;
    let canes = 0;
    let clumps = 0;
    let worst = 0;
    for (const p of ARENA_THEMES[id].props) {
      if (p.kind !== 'bambooClump') continue;
      const c = clumpPlacements(p.x * 13 + p.z * 7, p.x < 0 ? -1 : 1);
      clumps++;
      leaves += c.leaves.length;
      canes += c.canes.length;
      worst = Math.max(worst, c.leaves.length);
    }
    const fenceTris = fence.screen.length * tris(pole) + fence.thick.length * tris(stout);
    const bambooTris = leaves * tris(leaf) + canes * tris(cane);
    note(
      `${WHAT.name}: ${clumps} clumps of bamboo, ${leaves} leaves and ${canes} canes, ${bambooTris} triangles; the fence ${fence.screen.length + fence.thick.length + fence.rings.length + fence.cords.length} pieces, ${fenceTris} triangles; twice that in split screen`,
    );
    assert(clumps <= 8, `${clumps} clumps of bamboo`);
    assert(worst <= 200, `one clump has ${worst} leaves`);
    assert(leaves <= 1450, `${leaves} leaves across the board`);
    assert(bambooTris <= 46000, `${bambooTris} triangles of bamboo`);
    assert(fence.screen.length + fence.thick.length + fence.rings.length + fence.cords.length <= 620, 'the fence has too many pieces');
    assert(fenceTris <= 69000, `${fenceTris} triangles of fence`);
    for (const g of [pole, stout, cane, leaf]) g.dispose();
  });

  test('each watchtower finds out which corner it stands on from its parent, so the far corners must be where it looks', () => {
    // WatchtowerCorner reads its parent's x. If the corner towers ever move or are renumbered, the left tower and the right swap places.
    const far = CORNER_TOWERS.filter((t) => t.z < 0);
    assertEqual(far.length, 2, 'the far corners');
    assert(far.some((t) => t.x < 0) && far.some((t) => t.x > 0), 'the far corners are not one on each side');
    assert(/parent\.position\.x < 0/.test(code('src/arena/pandagroveBoard.tsx')), "the tower no longer reads its corner's x");
  });
});
