import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { ARENAS } from '../src/arena/arenas';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildJail } from '../src/arena/jails';
import { buildMound, buildPit, isWaterPit } from '../src/arena/hazardShapes';
import { surfacePixels } from '../src/arena/groundTexture';
import { ARENA_THEMES, THEMED_ARENA_META } from '../src/arena/themeData';
import { fishShape, glassGeometry, hallParts, jellyParts, lampSpots, poolGeometry, portholeFishParts, portholeParts, tankParts, TANKS_LONG, TANKS_SHORT, tankScene, tubeBubbleAt } from '../src/arena/aquariumBoard';
import { fishGeometry, flipperParts, rayParts, SHOULDER, STROKE, turtleBodyParts, visitorBodyParts } from '../src/arena/aquariumLife';
import {
  BOWL, bubbleAt, BUBBLE_STREAMS, BUBBLES_EACH, FISH, FISH_COUNT, fishAt, GLASS, GROUND, JELLIES, JELLY_SWIM, JELLY_TANK, jellyAt, LANE_POINTS, LIGHT_BANDS,
  PORTHOLE, RAY, rayAt, SCHOOLS, strokeAt, TANK, TUBE, TURTLE, turtleAt, VISITOR, visitorAt, WALL_X, WALL_Z,
} from '../src/arena/aquariumPlace';
import { fuse } from '../src/arena/fairKit';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_BLURBS, BLURB_MAX } from '../src/game/itemBlurbs';
import { ARENA_PRICES, ARENA_UNLOCKS, PASS_ARENAS, STORE_ARENAS } from '../src/game/loadout';
import { TUNING } from '../src/game/tuning';

/*
  The Aquarium's own tests (a coin-shop battlefield, 14 Dec 2026), from
  the season builders' template: what is specific to this one board.
  The rules every board shares are in arenaShape, hazards, arena, water,
  itemBlurbs and memory. Its price is a placeholder until the whole
  shelf is priced in one pass, so nothing here names a number of coins.
*/
const WHAT = {
  id: 'aquarium',
  name: 'Aquarium',
  structure: 'tankGlass',
  jail: 'viewingTank',
  mound: 'clamShell',
  pit: 'touchPool',
  /** True when the pit is real water (WATER_PITS + `water: true` on the theme). */
  water: true,
  words: { pit: 'touch pool', mound: 'giant clam', sink: 'Splash! A dice fell in the touch pool!' },
  blurb: 'Glowing tanks, a sea turtle and jellyfish.',
  /** The life file, and the component boardKits.tsx mounts from it. */
  lifeFile: 'src/arena/aquariumLife.tsx',
  lifeComponent: 'AquariumLife',
  /** Where the life outside the walls is, as world points to project through the game's camera (aquariumPlace.ts). */
  lane: LANE_POINTS.map(([x, z]) => [x, z] as [number, number]),
} as const;
const OWN_FILES = ['src/arena/aquariumLife.tsx', 'src/arena/aquariumBoard.tsx', 'src/arena/aquariumPlace.ts'];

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
/** The difference between two angles, the short way round. */
const turned = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

suite(`${WHAT.name} · a coin-shop battlefield with a kit of its own`, () => {
  test('it is bought with coins and no other way', () => {
    const meta = THEMED_ARENA_META[id];
    assertEqual(meta.name, WHAT.name, 'its name');
    assert(typeof meta.price === 'number' && meta.price > 0, 'it has no price');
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
    assert(WHAT.blurb.length <= BLURB_MAX, `the blurb is ${WHAT.blurb.length} characters, over ${BLURB_MAX}`);
  });

  test('what stands about the hall is beside a wall or beyond the big window, and nothing stands where the child walks', () => {
    for (const p of ARENA_THEMES[id].props) {
      const strip = Math.abs(p.x) > outX + 0.4 && p.z > -6.5 && p.z < 4.6;
      const beyond = p.z <= -8;
      assert(strip || beyond, `a ${p.kind} at (${p.x}, ${p.z}) is against the wall, among the pads or behind the jail`);
      if (p.x > outX && p.z > -6.5) {
        assert(p.z > VISITOR.zNear + 0.9 || p.z < VISITOR.zFar - 0.9, `a ${p.kind} at (${p.x}, ${p.z}) stands in the child's way`);
      }
    }
    const kinds = new Set(ARENA_THEMES[id].props.map((p) => p.kind));
    for (const kind of ['hallBench', 'ropePosts', 'fishSign', 'bubbleTube']) assert(kinds.has(kind as never), `no ${kind} in the hall`);
    // The three signs are three different pictures (ThemedArena.tsx picks the picture from where the sign stands).
    const pictures = ARENA_THEMES[id].props.filter((p) => p.kind === 'fishSign').map((p) => Math.round(Math.abs(p.z) * 10) % 3);
    assertEqual(new Set(pictures).size, 3, 'two signs show the same picture');
    assert(/case 'fishSign': return <FishSign color=\{p\.color\} picture=\{Math\.round\(Math\.abs\(p\.z\) \* 10\)\}/.test(code('src/arena/ThemedArena.tsx')), 'the sign no longer takes its picture from where it stands');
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
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['useFrame', '@react-three/fiber', 'requestAnimationFrame', 'setInterval', 'setTimeout', 'Math.random']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
    // Everything a tick places is put in place before the first frame.
    const ticks = (life.match(/useSceneryTick\(tick\)/g) ?? []).length;
    const placed = (life.match(/tick\(0\)/g) ?? []).length;
    assert(ticks >= 5 && placed >= ticks, `${ticks} ticks, ${placed} of them run once at the start`);
  });

  test('every texture it builds goes through the app-wide cache', () => {
    for (const file of OWN_FILES) {
      const src = code(file);
      const built = (src.match(/new THREE\.(Data|Canvas)?Texture\(/g) ?? []).length;
      const cached = (src.match(/cachedTexture\(/g) ?? []).length;
      assert(built <= cached, `${file}: ${built} textures built, ${cached} cachedTexture calls`);
    }
  });

  test('the fish keep to the water in the tops of the tanks, never over the tray, and swim slowly without a jump', () => {
    assertEqual(FISH_COUNT, SCHOOLS.reduce((n, s) => n + s.count, 0), 'how many fish there are');
    assert(FISH_COUNT >= 28 && FISH_COUNT <= 48, `${FISH_COUNT} fish`);
    assert(new Set(SCHOOLS.map((s) => s.wall)).size === 3, 'a tank has no fish in it');
    const at = { x: 0, z: 0, heading: 0 };
    const was = { x: 0, z: 0, heading: 0 };
    const half = TANK.water / 2;
    let fastest = 0;
    for (let s = 0; s < SCHOOLS.length; s++) {
      const school = SCHOOLS[s];
      assert(school.lap >= 30, 'a school laps its tank too quickly');
      const body = (FISH.depth / 2) * school.size * 1.36;
      for (let k = 0; k < school.count; k++) {
        fishAt(0, s, k, was);
        for (let t = 0.05; t <= school.lap + 0.05; t += 0.05) {
          fishAt(t, s, k, at);
          // Between the rails: the widest part of the fish, its back fin, inside the water's edge.
          const across = school.wall === 2 ? Math.abs(at.z - WALL_Z) : Math.abs(Math.abs(at.x) - WALL_X);
          const along = school.wall === 2 ? Math.abs(at.x) : Math.abs(at.z);
          assert(across + body <= half + 0.002, `a fish of school ${s} is ${(across + body).toFixed(3)} from the middle of water ${half.toFixed(3)} wide`);
          assert(along + (FISH.length / 2) * school.size <= (school.wall === 2 ? inX : inZ) - 0.1, 'a fish swims into the end of its tank');
          assert(Math.abs(at.x) > inX + TANK.rail || Math.abs(at.z) > inZ + TANK.rail, 'a fish is over the tray');
          const moved = Math.hypot(at.x - was.x, at.z - was.z) / 0.05;
          fastest = Math.max(fastest, moved);
          assert(turned(at.heading, was.heading) < 0.5, `a fish of school ${s} spins round in a frame`);
          was.x = at.x;
          was.z = at.z;
          was.heading = at.heading;
        }
      }
      // A color of its own, pale, and not a face color.
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(hex(school.color), hex(face)) > 30, `a ${school.color} fish could be taken for the ${name} face`);
      }
    }
    assert(fastest < 0.75, `a fish swims at ${fastest.toFixed(2)} a second`);
    // A school never piles up: at any moment, each fish is most of its own length from the next one in its school.
    // (They swim one steady speed all the way round. Swum like a pendulum, the school stopped in a lump at each end.)
    const one = { x: 0, z: 0, heading: 0 };
    const next = { x: 0, z: 0, heading: 0 };
    let closest = Infinity;
    for (let s = 0; s < SCHOOLS.length; s++) {
      for (let t = 0; t <= SCHOOLS[s].lap; t += 0.25) {
        for (let k = 0; k + 1 < SCHOOLS[s].count; k++) {
          fishAt(t, s, k, one);
          fishAt(t, s, k + 1, next);
          closest = Math.min(closest, Math.hypot(one.x - next.x, one.z - next.z) / (FISH.length * SCHOOLS[s].size));
        }
      }
    }
    // (The nearest two come is side by side for a moment at a turn, one going each way.)
    assert(closest > 0.2, `two fish of a school come within ${closest.toFixed(2)} of a length of each other`);
    // Under the water and above the bed, lower than the rails.
    assert(TANK.fishY > TANK.bedY && TANK.fishY + 0.012 < TANK.waterY && TANK.waterY < WH + TANK.railHeight, 'the fish are not in the water');
    // A fish is a fish from above: longer than deep, a forked tail behind, an eye in front.
    const g = fishGeometry();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    assert(Math.abs(b.max.z - b.min.z - FISH.length) < 0.01 && b.max.x - b.min.x < FISH.length * 0.62, 'the fish is not the size the sums are done with');
    assert(b.max.y - b.min.y < 0.01, 'the fish does not lie flat');
    g.dispose();
    // Twelve points long on a phone at least (the tray's 5.6 units span about 320).
    const points = (FISH.length * Math.min(...SCHOOLS.map((s) => s.size)) / 5.6) * 320;
    assert(points >= 12, `the smallest fish is ${points.toFixed(0)} points long`);
    note(`${FISH_COUNT} fish in ${SCHOOLS.length} schools, the smallest ${points.toFixed(0)} points long, the fastest ${fastest.toFixed(2)} a second`);
  });

  test('the ray glides the far tank and the turtle crosses the far glass, both slowly, neither jumping', () => {
    const at = { x: 0, z: 0, heading: 0 };
    let last = { x: 0, z: 0, heading: 0 };
    rayAt(0, last);
    for (let t = 0.05; t <= RAY.lap; t += 0.05) {
      rayAt(t, at);
      assert(Math.abs(at.z + WALL_Z) + 0.16 * 1.1 <= TANK.water / 2 + 0.002 || Math.abs(Math.sin(at.heading)) > 0.5, 'the ray is across the rails');
      assert(Math.abs(at.x) + RAY.span / 2 < inX - 0.1, 'the ray swims into the end of its tank');
      assert(turned(at.heading, last.heading) < 0.55, 'the ray spins round in a frame');
      last = { ...at };
    }
    const ray = fuse(rayParts());
    ray.computeBoundingBox();
    assert(Math.abs(ray.boundingBox!.max.x - ray.boundingBox!.min.x - RAY.span) < 0.01, 'the ray is not as wide as it says');
    ray.dispose();

    // The turtle: a flat figure on the glass of the far wall's inner face.
    const where = { u: 0, v: 0, facing: 0 };
    let was = { u: 0, v: 0, facing: 0 };
    turtleAt(0, was);
    const big = (Math.max(TURTLE.length, TURTLE.span) / 2) * TURTLE.scale;
    let fastest = 0;
    for (let t = 0.05; t <= TURTLE.lap; t += 0.05) {
      turtleAt(t, where);
      assert(Math.abs(where.u) + big < inX - 0.05, 'the turtle swims out of the end of the glass');
      assert(where.v - big > GLASS.from && where.v + big < GLASS.to, `the turtle leaves the glass (${where.v.toFixed(2)})`);
      assert(turned(where.facing, was.facing) < 0.3, 'the turtle spins round in a frame');
      fastest = Math.max(fastest, Math.hypot(where.u - was.u, where.v - was.v) / 0.05);
      was = { ...where };
    }
    assert(fastest < 0.4 && TURTLE.lap >= 30, `the turtle swims at ${fastest.toFixed(2)} a second`);
    // What is built is the size the sums are done with, and thin: it lies on the glass like a sticker.
    const body = fuse(turtleBodyParts());
    const flipper = fuse(flipperParts());
    body.computeBoundingBox();
    flipper.computeBoundingBox();
    const bb = body.boundingBox!;
    const fb = flipper.boundingBox!;
    assert(bb.max.x - bb.min.x <= TURTLE.length + 0.01 && bb.max.x - bb.min.x > TURTLE.length - 0.06, `the turtle is ${(bb.max.x - bb.min.x).toFixed(3)} long`);
    assert((SHOULDER.y + fb.max.y) * 2 <= TURTLE.span + 0.06, 'its flippers reach further than the sums allow');
    const thick = (Math.max(bb.max.z, fb.max.z + 0.0015) + 0.0005) * TURTLE.scale + TURTLE.proud;
    assert(bb.min.z >= 0 && thick <= 0.017, `the turtle stands ${thick.toFixed(4)} proud of the wall the dice bounce off`);
    body.dispose();
    flipper.dispose();
    // Its flippers row, slowly: never more than the stroke either way.
    for (let t = 0; t < 10; t += 0.1) assert(Math.abs(strokeAt(t)) <= 1, 'the stroke is out of range');
    assert(STROKE > 0.2 && STROKE < 0.8, 'the stroke is not a swim');
    // Big enough to be a turtle on a phone: the far wall is the one face a phone shows whole.
    const points = ((TURTLE.length * TURTLE.scale) / 5.6) * 320;
    assert(points >= 30, `the turtle is ${points.toFixed(0)} points long`);
    // Green, but not the Green face.
    for (const [name, face] of Object.entries(FACES)) assert(apart(hex('#6f8f4e'), hex(face)) > 30, `the turtle's shell could be taken for the ${name} face`);
    note(`the turtle is ${points.toFixed(0)} points long, ${thick.toFixed(3)} proud of the wall, and swims at up to ${fastest.toFixed(2)} a second`);
  });

  test('the bubbles go up the glass and none pops into being', () => {
    const b = { rise: 0, sway: 0, size: 0 };
    for (let s = 0; s < BUBBLE_STREAMS.length; s++) {
      assert(Math.abs(BUBBLE_STREAMS[s]) + 0.08 < inX, 'a stream of bubbles is off the end of the glass');
      for (let k = 0; k < BUBBLES_EACH; k++) {
        let last = -1;
        for (let t = 0; t < 14; t += 0.05) {
          bubbleAt(t, s, k, b);
          assert(b.rise >= 0 && b.rise < 1 && b.size >= 0 && b.size <= 1 && Math.abs(b.sway) <= 0.031, 'a bubble is out of range');
          // Where it wraps from the top back to the bottom it is nothing at all.
          if (last >= 0 && b.rise < last) assert(b.size < 0.3, `a bubble pops in at size ${b.size.toFixed(2)}`);
          last = b.rise;
        }
      }
    }
    for (let i = 0; i < TUBE.bubbles; i++) {
      for (let t = 0; t < 10; t += 0.07) {
        const u = tubeBubbleAt(t, i, 0.3);
        assert(u >= 0 && u < 1, "a lamp's bubble is out of its tube");
      }
    }
  });

  test('the jellyfish stay in their tank and the porthole is never over the tray', () => {
    const j = { y: 0, squeeze: 0, around: 0 };
    // A jelly lies well over, so that from overhead it is a dome with its arms trailing and not a disc.
    assert(JELLY_SWIM.lean > 0.9 && JELLY_SWIM.lean < 1.35, 'the jellies do not lie over far enough to be seen as jellyfish from above');
    const sin = Math.sin(JELLY_SWIM.lean);
    const cos = Math.cos(JELLY_SWIM.lean);
    for (let i = 0; i < JELLIES.length; i++) {
      const jelly = JELLIES[i];
      const g = fuse(jellyParts(jelly.bell, jelly.color));
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      assert(Math.abs(bb.max.x - jelly.bell) < 0.02, 'a jelly is not the size it says');
      // Its arms trail behind the bell, and are long enough to see: at least as long as the bell is across its middle.
      assert(-bb.min.y > jelly.bell && -bb.min.y <= jelly.bell * JELLY_SWIM.arm + 0.001, `jelly ${i}'s arms are ${(-bb.min.y / jelly.bell).toFixed(2)} bells long`);
      // The farthest any point of it comes from the middle of the tank, open (wide and flat) and squeezed (narrow and long):
      // its own x is out from the middle, and lying over, its length and its depth are both along the way it swims.
      const at = g.getAttribute('position');
      let far = 0;
      for (const [wide, tall] of [[1.12, 0.86], [0.88, 1.16]]) {
        for (let v = 0; v < at.count; v++) far = Math.max(far, Math.hypot(jelly.r + at.getX(v) * wide, at.getY(v) * tall * sin + at.getZ(v) * wide * cos));
      }
      assert(far < JELLY_TANK.radius - 0.02, `jelly ${i} touches the glass (${far.toFixed(3)})`);
      let turned = 0;
      let last = 0;
      for (let t = 0; t < 60; t += 0.1) {
        jellyAt(t, i, j);
        assert(j.squeeze >= 0 && j.squeeze <= 1, 'a jelly is squeezed out of range');
        const up = bb.max.y * 1.16 * cos + jelly.bell * 1.12 * sin;
        const down = -bb.min.y * 1.16 * cos + jelly.bell * 1.12 * sin;
        assert(j.y + up < JELLY_TANK.height - 0.02 && j.y - down > 0.1, `jelly ${i} leaves the water (${j.y.toFixed(2)})`);
        if (t > 0) turned = Math.max(turned, Math.abs(j.around - last));
        last = j.around;
      }
      // Slow: a lap of the tank takes most of a minute, and nothing jumps.
      assert(turned < 0.03, `jelly ${i} turns ${turned.toFixed(3)} in a tenth of a second`);
      g.dispose();
    }
    // They start spread round the tank, so no two are ever on top of each other.
    for (let i = 0; i < JELLIES.length; i++) {
      const gap = (((JELLIES[(i + 1) % JELLIES.length].a - JELLIES[i].a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      assert(gap > 1.7, `jellies ${i} and ${(i + 1) % JELLIES.length} swim on top of each other`);
    }
    assertEqual(JELLIES.length, 3, 'how many jellies');
    // The corners are mounted on the outside corners of the wall. Top of the tank, and all of the porthole, in frame and under the title.
    const cornerX = outX;
    const cornerZ = -outZ;
    for (const { label, camera } of cameras) {
      for (let a = 0; a < Math.PI * 2; a += 0.3) {
        const r = reach(camera, -cornerX + Math.cos(a) * JELLY_TANK.radius, JELLY_TANK.foot + JELLY_TANK.height, cornerZ + Math.sin(a) * JELLY_TANK.radius);
        assert(r.x <= 0.97 && r.y <= 0.86, `${label}: the jellyfish tank leaves the frame or climbs into the title band (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
      }
    }
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const px = Math.cos(a) * (PORTHOLE.radius + 0.01);
      const py = Math.sin(a) * (PORTHOLE.radius + 0.01);
      const x = cornerX + PORTHOLE.hubX + px;
      const y = PORTHOLE.hubY + py * Math.cos(PORTHOLE.tilt);
      const z = cornerZ + PORTHOLE.hubZ + py * Math.sin(PORTHOLE.tilt);
      assert(x > inX + 0.03 || z < -inZ - 0.03, `the porthole is over the tray at ${a.toFixed(2)} (${x.toFixed(2)}, ${z.toFixed(2)})`);
      for (const { label, camera } of cameras) {
        const r = reach(camera, x, y, z);
        assert(r.x <= 0.97 && r.y <= 0.86, `${label}: the porthole leaves the frame or climbs into the title band (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
      }
    }
    assert(PORTHOLE.tilt > 0.8 && PORTHOLE.lap >= 10, 'the porthole is edge on to the camera, or its fish race');
    assert(((PORTHOLE.radius * 2) / 5.6) * 320 >= 40, 'the porthole is too small to see into');
    // Its two fish and its window are flat pieces of one drum.
    const face = fuse(portholeParts());
    const fish = fuse(portholeFishParts());
    face.computeBoundingBox();
    fish.computeBoundingBox();
    assert(face.boundingBox!.max.x <= PORTHOLE.radius + 0.01, 'the porthole is bigger than it says');
    assert(Math.max(fish.boundingBox!.max.x, fish.boundingBox!.max.y) < PORTHOLE.radius * 0.72, 'a fish swims through the brass rim');
    face.dispose();
    fish.dispose();
    // The bowls on the posts: low, and carried in toward the board.
    assert(BOWL.radius <= 0.3 && BOWL.inward > 0.2 && BOWL.lap >= 8, 'the bowls are umbrellas, or their fish race');
  });

  test('the child walks along the right-hand tank, stops to point, and stays in the frame', () => {
    const w = { along: 0, turn: 0, point: 0, step: 0 };
    let was = { along: 0, turn: 0, point: 0, step: 0 };
    visitorAt(0, was);
    let pointed = 0;
    let walked = 0;
    for (let t = 0.05; t <= VISITOR.lap * 2; t += 0.05) {
      visitorAt(t, w);
      assert(w.along >= 0 && w.along <= 1 && w.point >= 0 && w.point <= 1 && w.step >= 0 && w.step <= 1, 'the child is out of range');
      assert(Math.abs(w.along - was.along) < 0.02, `the child jumps at ${t.toFixed(2)}s`);
      assert(Math.abs(w.turn - was.turn) < 0.3 && Math.abs(w.point - was.point) < 0.25 && Math.abs(w.step - was.step) < 0.3, `the child twitches at ${t.toFixed(2)}s`);
      // Pointing only while standing still and facing the tank.
      if (w.point > 0.5) {
        pointed += 0.05;
        assert(w.step === 0 && Math.abs(w.turn + Math.PI / 2) < 0.01, 'the child points while walking');
      }
      if (w.step > 0.5) walked += 0.05;
      was = { ...w };
    }
    assert(pointed > 2 && walked > 8, `the child points for ${pointed.toFixed(1)}s and walks for ${walked.toFixed(1)}s in two laps`);
    const speed = ((VISITOR.zNear - VISITOR.zFar) * 1.5) / (VISITOR.lap * 0.34);
    assert(speed < 0.6, `the child runs (${speed.toFixed(2)} a second)`);
    // What is built is the size the sums are done with.
    const body = fuse(visitorBodyParts());
    body.computeBoundingBox();
    const b = body.boundingBox!;
    assert(Math.abs(b.max.x - b.min.x - VISITOR.width) < 0.02 && b.max.y <= VISITOR.height + 0.01, `the child is ${(b.max.x - b.min.x).toFixed(2)} across and ${b.max.y.toFixed(2)} tall`);
    body.dispose();
    const points = ((VISITOR.width * VISITOR.scale) / 5.6) * 320;
    assert(points >= 28, `the child is ${points.toFixed(0)} points across`);
    // Outside the wall, clear of it, and off the tray.
    for (const [x, z] of WHAT.lane) assert(Math.abs(x) > outX || Math.abs(z) > outZ, `(${x}, ${z}) is on the tray`);
    assert(VISITOR.x - (VISITOR.width / 2) * VISITOR.scale > outX + 0.1, 'the child walks in the wall');
    for (const { label, camera } of cameras) {
      let worst = 0;
      for (const [x, z] of WHAT.lane) {
        for (const y of [GROUND, GROUND + VISITOR.height * VISITOR.scale]) {
          const r = reach(camera, x, y, z);
          worst = Math.max(worst, r.x, r.y);
          assert(r.x <= 0.95 && r.y <= 0.86, `${label}: the child comes too near the edge of the frame (${r.x.toFixed(3)}, ${r.y.toFixed(3)})`);
        }
      }
      note(`${WHAT.name}, ${label}: the child reaches ${(worst * 100).toFixed(0)}% of the way to the frame's edge`);
    }
  });
});

suite(`${WHAT.name} · the hall`, () => {
  const theme = ARENA_THEMES[id];

  test('the tanks go round all four walls, stay on them, and the two long walls are built alike', () => {
    const seen = { left: 0, right: 0, far: 0, near: 0 };
    const parts = tankParts();
    for (const part of parts) {
      const [x, , z] = part.p ?? [0, 0, 0];
      if (x < -inX) seen.left++;
      else if (x > inX) seen.right++;
      else if (z < -inZ) seen.far++;
      else if (z > inZ) seen.near++;
      part.g.dispose();
    }
    // Alike, but not copies: what lies on the bed of each tank is its own.
    assert(Math.abs(seen.left - seen.right) < 40, `the two long walls are not built alike: ${seen.left} pieces and ${seen.right}`);
    assert(seen.left > 100 && seen.far > 50 && seen.near > 50, `a wall is bare: ${JSON.stringify(seen)}`);
    assertEqual(TANKS_LONG, 8, 'how many tanks a long wall is');
    assertEqual(TANKS_SHORT, 4, 'how many tanks an end wall is');
    // Vertex by vertex: nothing on an inner face stands more than a centimetre proud of the wall the dice
    // bounce off, and nothing on a wall top hangs over the tray.
    const check = (g: THREE.BufferGeometry, what: string) => {
      const pos = g.getAttribute('position');
      let proud = 0;
      for (let i = 0; i < pos.count; i++) {
        // The badge on the top of each near corner post is as big as the post, which is the game's own
        // and a finger wider than the wall (ThemedArena.tsx, NearCornerPost).
        if (pos.getY(i) > WH + 0.24 && pos.getZ(i) > inZ - 0.09 && Math.abs(pos.getX(i)) > inX - 0.09) continue;
        proud = Math.max(proud, Math.min(inX - Math.abs(pos.getX(i)), inZ - Math.abs(pos.getZ(i))));
      }
      g.dispose();
      assert(proud <= 0.0115, `${what} reaches ${proud.toFixed(4)} in over the tray`);
      return proud;
    };
    const steel = check(fuse(tankParts()), 'the steel of the tanks');
    // The panes are four flat sheets whose corners are on the tray's own corners: measure each from its wall's face.
    const panes = glassGeometry();
    const pp = panes.getAttribute('position');
    let glass = 0;
    for (let i = 0; i < pp.count; i++) {
      const dx = inX - Math.abs(pp.getX(i));
      const dz = inZ - Math.abs(pp.getZ(i));
      if (dx >= -1e-6 && dz >= -1e-6) glass = Math.max(glass, dx, dz);
    }
    panes.dispose();
    assert(glass > 0.002 && glass < steel, `the glass is ${glass.toFixed(4)} proud: behind the wall, or in front of its own mullions`);
    note(`the tanks are ${parts.length} pieces in one draw call; steel ${steel.toFixed(4)} and glass ${glass.toFixed(4)} proud of the wall`);
  });

  test('the glass shows a tank: lit water over deep, sand along the bottom, coral and grass on it', () => {
    const high = GLASS.to - GLASS.from;
    let coral = 0;
    let grass = 0;
    let sand = 0;
    let samples = 0;
    for (let x = 0.05; x < TUNING.tray.innerDepth; x += 0.07) {
      const top = tankScene(x, high * 0.86);
      const low = tankScene(x, high * 0.5);
      const bed = tankScene(x, 0.03);
      samples++;
      // Water: blue, never red; paler near the top than half way down.
      assert(top[2] > top[0] + 40 && top[1] > top[0] + 30, `the water is not blue at ${x.toFixed(2)}: ${top.map(Math.round)}`);
      assert(top[0] + top[1] + top[2] > 330, 'the top of the water is not lit');
      void low;
      // Sand: pale and warm (a pebble lies on it here and there).
      if (bed[0] > 150 && bed[0] > bed[2] - 30) sand++;
      for (let y = 0.14; y < 0.5; y += 0.04) {
        const c = tankScene(x, y);
        if (c[0] > c[2] + 20 && c[0] > 190) coral++;
        if (c[1] > c[2] + 25 && c[1] > c[0] + 50) grass++;
      }
      // A pure function of where the point is.
      const again = tankScene(x, high * 0.86);
      assert(again[0] === top[0] && again[1] === top[1] && again[2] === top[2], 'the picture changes between calls');
    }
    assert(sand > samples * 0.8, `the bed is sand at only ${sand} of ${samples} points`);
    assert(coral > 20 && grass > 20, `the tank is bare: ${coral} points of coral, ${grass} of grass`);
    // The four panes: one geometry, each on its own face, each showing a stretch of the picture.
    const g = glassGeometry();
    const uv = g.getAttribute('uv');
    assertEqual(g.getAttribute('position').count, 4 * 6, 'how many panes there are');
    for (let i = 0; i < uv.count; i++) assert(uv.getY(i) >= 0 && uv.getY(i) <= 1 && uv.getX(i) >= 0 && uv.getX(i) <= 1.1, 'a pane shows nothing');
    g.dispose();
    // Light on the carpet and way-finding fish: flat, off the tray, clear of the pads.
    // The light is even bands along the tanks, never separate round pools (the carpet was blotchy with those).
    assertEqual(LIGHT_BANDS.length, 3, 'how many bands of light');
    for (const band of LIGHT_BANDS) {
      const len = Math.hypot(band.to[0] - band.from[0], band.to[1] - band.from[1]);
      assert(len > 6 && band.fade * 2 < len * 0.5, 'a band of light is a blob, not a band');
      assert(band.strength > 0 && band.strength <= 1, 'a band of light is too strong');
    }
    const pools = poolGeometry();
    const at = pools.getAttribute('position');
    const hue = pools.getAttribute('color');
    assert(hue !== undefined, 'the light on the carpet has no falloff');
    let brightest = 0;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i);
      const z = at.getZ(i);
      const lit = hue.getX(i) + hue.getY(i) + hue.getZ(i);
      brightest = Math.max(brightest, lit);
      assert(at.getY(i) > GROUND && at.getY(i) < GROUND + 0.02, 'the light is not flat on the carpet');
      // Any of it that is lit is outside the walls, and well short of the pads.
      if (lit > 0.004) assert((Math.abs(x) > outX - 0.03 || z < -outZ) && z < 6.4 - 0.39 - 0.5, `light on the carpet at (${x.toFixed(2)}, ${z.toFixed(2)}) is on the tray or under the pads`);
    }
    // Added to the carpet, so it must stay a glow: the carpet with the most light on it is still a dark blue.
    assert(brightest > 0.15 && brightest < 0.5, `the light on the carpet adds ${brightest.toFixed(2)}`);
    pools.dispose();
    // A glow under every bubble lamp, and only there.
    const lamps = lampSpots();
    assertEqual(lamps.length, theme.props.filter((p) => p.kind === 'bubbleTube').length, 'how many lamps glow');
    assert(lamps.length >= 3, 'the lamps are gone');
    for (const part of hallParts()) {
      const [x, y, z] = part.p ?? [0, 0, 0];
      assert(Math.abs(x) > outX + 0.3 && y > GROUND && y < GROUND + 0.02 && z < 4.6, `a piece of the carpet's pattern at (${x.toFixed(2)}, ${z.toFixed(2)}) is in the wrong place`);
      part.g.dispose();
    }
    const fish = new THREE.ShapeGeometry(fishShape());
    fish.computeBoundingBox();
    assert(Math.abs(fish.boundingBox!.max.x - fish.boundingBox!.min.x - FISH.length) < 0.005, 'a fish is not as long as it says');
    fish.dispose();
  });

  test('the floor is deep teal tile, dark, rich and even, with a compass of fish let into the middle', () => {
    const px = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    const at = (x: number, y: number) => {
      // The mean of a small patch, so one grain does not decide it.
      const c = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let k = 0; k < 3; k++) c[k] += px[((y + dy) * 128 + x + dx) * 3 + k] / 9;
      return c;
    };
    const sum = (c: number[]) => c[0] + c[1] + c[2];
    // The middles of tiles a long way apart (a tile is 11.5 units; the field starts 15.75 in from the picture's edge).
    const tiles = [at(21, 21), at(33, 33), at(44, 21), at(56, 44), at(79, 33), at(90, 21), at(21, 56), at(33, 79), at(90, 67), at(79, 56), at(21, 113), at(90, 124)];
    for (const c of tiles) {
      assert(c[2] > c[0] + 35 && c[1] > c[0] + 25, `a tile is not teal: ${c.map(Math.round)}`);
      assert(sum(c) < 330 && sum(c) > 130, `a tile is pale, or black: ${c.map(Math.round)}`);
      assert(apart(c, IVORY) >= 45, `a tile is only ${apart(c, IVORY).toFixed(0)} from an ivory dice in Lab`);
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(c, hex(face)) >= 40, `a tile is only ${apart(c, hex(face)).toFixed(0)} from the ${name} face`);
      }
      // A long way duller and greener than the Blue face.
      assert(Math.hypot(lab(c)[1], lab(c)[2]) < Math.hypot(lab(hex(FACES.Blue))[1], lab(hex(FACES.Blue))[2]) - 60, 'a tile is as vivid as the Blue face');
    }
    const sums = tiles.map(sum);
    assert(Math.max(...sums) - Math.min(...sums) < 95, `the tiles are blotchy: ${Math.round(Math.min(...sums))} to ${Math.round(Math.max(...sums))}`);
    // The joints: darker than the tiles either side.
    assert(sum(at(27, 33)) < sum(at(33, 33)) - 12 || sum(at(27, 21)) < sum(at(21, 21)) - 12, 'no joint between the tiles');
    // The compass in the middle (56, 102): a steel boss, a ring round it, and fish on the ring, all paler than the stone they are let into.
    const stone = at(56, 84);
    assert(sum(at(56, 102)) > sum(stone) + 90, 'no boss in the middle of the compass');
    let fish = 0;
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      const c = at(Math.round(56 + Math.cos(ang) * 20.9), Math.round(102 + Math.sin(ang) * 20.9));
      if (56 + Math.cos(ang) * 20.9 < 112 && 102 + Math.sin(ang) * 20.9 < 126 && sum(c) > sum(stone) + 40) fish++;
    }
    assert(fish >= 5, `only ${fish} fish on the ring that the picture reaches`);
    // Every mark on it is inlaid steel or soft light, never white; and nothing is black.
    let brightest = 0;
    let darkest = 765;
    for (let y = 12; y < 128; y++) {
      for (let x = 12; x < 100; x++) {
        const i = (y * 128 + x) * 3;
        brightest = Math.max(brightest, px[i] + px[i + 1] + px[i + 2]);
        darkest = Math.min(darkest, px[i] + px[i + 1] + px[i + 2]);
      }
    }
    assert(brightest < 600, `a mark on the floor is nearly white (${brightest})`);
    assert(darkest > 70, `a joint is black (${darkest})`);
    note(`a tile is ${apart(tiles[0], IVORY).toFixed(0)} from an ivory dice and ${apart(tiles[0], hex(FACES.Blue)).toFixed(0)} from the Blue face in Lab; tiles ${Math.round(Math.min(...sums))} to ${Math.round(Math.max(...sums))}, marks up to ${brightest}`);
  });

  test('the ground outside is the hall carpet: dark blue, even, and it tiles', () => {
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
    assert(mean[2] > mean[0] + 30 && mean[2] > mean[1] + 15, `the carpet is not blue: ${mean.map(Math.round)}`);
    assert(hi - lo < 110, `the carpet has light patches or black lines in it (${lo} to ${hi})`);
    assert(hi < 330, 'the carpet is pale');
    // Darker than the floor the dice are on: the hall is the dark round the tanks.
    const floor = surfacePixels(theme.structure, { a: theme.floor.a, b: theme.floor.b, accent: theme.wall.cap });
    let fl = 0;
    for (let i = 0; i < floor.length; i++) fl += floor[i];
    assert(mean[0] + mean[1] + mean[2] < (fl / floor.length) * 3 + 10, 'the hall is lighter than the floor');
    let seam = 0;
    for (let k = 0; k < 128; k++) {
      for (let c = 0; c < 3; c++) {
        seam = Math.max(seam, Math.abs(px[(k * 128) * 3 + c] - px[(k * 128 + 127) * 3 + c]), Math.abs(px[k * 3 + c] - px[(127 * 128 + k) * 3 + c]));
      }
    }
    assert(seam < 40, `the carpet has a seam where it repeats (${seam})`);
  });

  test('the clam is ribbed and shut with turquoise in its lips, and the touch pool is water with a ray and starfish', () => {
    const clam = buildMound(theme.look.mound);
    assertEqual(clam.group.children.length, 1, 'the clam is more than its two shells');
    const shell = clam.group.children[0] as THREE.Mesh;
    const pos = shell.geometry.getAttribute('position');
    const hue = shell.geometry.getAttribute('color');
    let near = 0;
    let far = 1e9;
    let turquoise = 0;
    let pale = 0;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const r = v.fromBufferAttribute(pos, i).length();
      near = Math.max(near, r);
      far = Math.min(far, r);
      if (hue.getZ(i) > hue.getX(i) + 0.25 && hue.getY(i) > hue.getX(i) + 0.15) turquoise++;
      // Vertex colors are kept linear: this is a cream of about #d0c8b0 or paler.
      if (hue.getX(i) > 0.6 && hue.getY(i) > 0.55) pale++;
    }
    // Pressed in, never out: ribs and furrows are real relief, all of it inside the sphere the dice bounce off.
    assert(near <= 1.05 * 0.998 && near - far > 0.06, `the clam's relief runs from ${far.toFixed(3)} to ${near.toFixed(3)}`);
    assert(turquoise > 150, `only ${turquoise} points of turquoise between the shells`);
    assert(pale > 1000, 'the shell is not pale');
    clam.dispose();

    const pool = buildPit(theme.look.pit);
    assertEqual(pool.live.length, 0, 'the touch pool has a shader over it: it is real water');
    let floats = 0;
    let tallest = 0;
    pool.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (o.userData.hazard?.float) floats++;
      tallest = Math.max(tallest, new THREE.Box3().setFromObject(o).max.y);
    });
    assert(floats >= 4, `only ${floats} things lie on the water`);
    assert(pool.group.children.length >= 9, 'the touch pool is a bare frame');
    assert(tallest < 0.3, `something round the pool stands ${tallest.toFixed(2)} high`);
    pool.dispose();
    // Blue water, brighter than the floor round it; and the things on it are not a face color.
    const water = hex(theme.look.pit.surface);
    assert(water[2] > water[0] + 80 && water[0] + water[1] + water[2] > 380, `the pool is not bright water: ${theme.look.pit.surface}`);
    const hazards = code('src/arena/hazardShapes.ts');
    const mine = hazards.slice(hazards.indexOf('  touchPool: (kit, look) => {'));
    const block = mine.slice(0, mine.indexOf('\n  },\n'));
    for (const color of block.match(/#[0-9a-f]{6}/g) ?? []) {
      for (const [name, face] of Object.entries(FACES)) {
        assert(apart(hex(color), hex(face)) > 28, `${color} at the touch pool could be taken for the ${name} face`);
      }
    }
  });

  test('the big window has an octopus that bobs, and the shop picture is there', () => {
    const jails = readFileSync('src/arena/jails.tsx', 'utf8');
    const design = jails.slice(jails.indexOf('  viewingTank: {'));
    assert(/k\.in\('octo'/.test(design.slice(0, 9000)), 'the window has no octopus of its own to move');
    const layers = buildJail('viewingTank');
    const octo = layers.find((l) => l.name === 'octo');
    assert(octo !== undefined && octo.meshes.length === 3, 'the octopus is not a body, two eyes and a smile');
    // Everything in the tank lies against its glass, behind the row: nothing of the octopus comes forward of z -0.7.
    for (const mesh of octo!.meshes) {
      mesh.geometry.computeBoundingBox();
      const b = mesh.geometry.boundingBox!;
      assert(octo!.pivot[2] + b.max.z < -0.7, 'the octopus comes out of its tank');
      // It drifts 0.4 either way: still inside the middle pane, between the two mullions.
      assert(octo!.pivot[0] + b.max.x + 0.4 < 1.44 - 0.03 && octo!.pivot[0] + b.min.x - 0.4 > -1.44 + 0.03, 'the octopus drifts through a mullion');
    }
    for (const layer of layers) for (const mesh of layer.meshes) mesh.geometry.dispose();
    const png = readFileSync('assets/arenas/aquarium.png');
    assertEqual(png.readUInt32BE(16), 174, 'its width');
    assertEqual(png.readUInt32BE(20), 174, 'its height');
    assert(png.length > 3000 && png.length < 40000, `it is ${png.length} bytes`);
    assert(/aquarium: require\('\.\.\/\.\.\/assets\/arenas\/aquarium\.png'\)/.test(readFileSync('src/arena/arenaArt.ts', 'utf8')), 'arenaArt.ts does not name it');
  });

  test('there is no lettering and no number anywhere in the hall', () => {
    // Nothing in the board's own files draws text: no font, no text geometry, no canvas to write on.
    for (const file of OWN_FILES) {
      const src = code(file);
      for (const banned of ['TextGeometry', 'FontLoader', 'fillText', '<Text', 'CanvasTexture']) {
        assert(!src.includes(banned), `${file} uses ${banned}`);
      }
    }
  });
});
