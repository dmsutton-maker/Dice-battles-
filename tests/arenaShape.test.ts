import * as THREE from 'three';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { palisadeLogs, palisadeTopHeight } from '../src/arena/palisade';
import { buildRim, RIM_PITCH, RimSpot } from '../src/arena/rim';
import { TUNING } from '../src/game/tuning';
import { ARENA_THEMES, ThemedArenaId } from '../src/arena/themeData';
import { createGroundSurface, createTraySurface, surfacePixels } from '../src/arena/groundTexture';

/** Every structure in the set, from the themes themselves. */
const ARENA_STRUCTURES = [
  ...new Set(Object.values(ARENA_THEMES).map((t) => t.structure)),
];
import { FIGURE_RADIUS, JAIL_SLOTS, RETREAT_SLOTS } from '../src/game/stations';
import { EXTRA_SPOTS } from '../src/arena/sceneryProps';
import { CREST_PIECES } from '../src/arena/boardKits';
import { fitCamera } from '../src/demo/cameraFit';
import { ARENA_JAILS } from '../src/arena/jailKinds';
import { buildJail, JAIL_ORIGIN } from '../src/arena/jails';
import { ARENAS } from '../src/arena/arenas';
import { assert, assertEqual, note, suite, test } from './harness';

/**
 * Every battlefield used to be the same building.
 *
 * Four full-height box walls at the tray edge, an ornament along the top,
 * and a round tower at each corner — merlons on one, light strips on
 * another, cracked slabs on a third. The props between them differed
 * (palms, solar panels, tiki parasols) but the SKYLINE did not, and a
 * skyline is what you actually recognise a place by. So all three read as
 * the castle in a different colour, which is exactly what David said.
 *
 * These measure the shape vocabulary each arena builds its boundary from.
 * They cannot tell whether it looks GOOD — nothing here can render, so
 * that judgement needs eyes on a device — but they can tell whether two
 * arenas are the same shape, which is the thing that went wrong.
 */

const ARENA_FILES = readdirSync('src/arena').filter(
  (f) => f.endsWith('Arena.tsx'),
);

suite('arenas · no two battlefields are the same building', () => {
  test('there is more than one arena to compare', () => {
    assert(ARENA_FILES.length >= 3, `only ${ARENA_FILES.length} arenas found`);
    note(ARENA_FILES.join(', '));
  });

  /*
   * There were two tests here that compared which three.js primitives each
   * arena file uses, on the theory that two arenas sharing a vocabulary
   * are one model repainted.
   *
   * They were wrong, and usefully so: the castle and the jungle both use
   * boxes, cylinders, cones, spheres, circles and planes, because those
   * are the only shapes there ARE. What separates a palisade from a
   * battlement is not which primitives but how many, how tall, and where —
   * so the palisade moved out into ./palisade.ts as data and is measured
   * properly below. Counting primitive types was a measure that happened
   * to be easy rather than one that meant anything.
   */

  test('the jungle boundary is a palisade, not a wall', () => {
    const logs = palisadeLogs();
    note(`${logs.length} logs around the jungle boundary`);
    // One box is a wall. A palisade is many separate pieces of timber.
    assert(logs.length >= 16, `only ${logs.length} logs — that is not a built wall`);
  });

  test('the logs lie down, because the camera looks down', () => {
    // The whole reason the boundary was rebuilt. An upright log presents
    // its TOP to a camera above, so eighty-eight of them read as a ring of
    // sawn stumps — which is what the screenshot showed. A log on its side
    // presents its length.
    const logs = palisadeLogs();
    const upright = logs.filter((l) => l.upright);
    const rails = logs.filter((l) => !l.upright);
    note(`${rails.length} rails lying down, ${upright.length} upright corner posts`);
    assert(rails.length > upright.length * 2, 'most of the boundary is still standing on end');
    // The corners are the exception, and there are exactly four of them.
    assertEqual(upright.length, 4, 'the corner posts are not four');
  });

  test('every log actually points the way it is meant to', () => {
    // A cylinder's axis is +Y, so a rail has to be TURNED onto its side —
    // and the Euler order that does it is easy to get wrong in a way
    // nothing else would catch. A rail rotated wrongly lies across the
    // middle of the arena instead of along its edge, and no other test
    // here looks at rotation at all.
    for (const log of palisadeLogs()) {
      const axis = new THREE.Vector3(0, 1, 0)
        .applyEuler(new THREE.Euler(...log.rotation))
        .round();
      const [x, , z] = log.position;
      if (log.upright) {
        assertEqual(Math.abs(axis.y), 1, 'a corner post is not standing up');
      } else if (x === 0) {
        // A rail on the front or back run: it must lie along X.
        assertEqual(Math.abs(axis.x), 1, `a rail at z ${z} does not lie along its run`);
      } else {
        assertEqual(Math.abs(axis.z), 1, `a rail at x ${x} does not lie along its run`);
      }
    }
  });

  test('the timber stands proud of the wall the dice bounce off', () => {
    // A boundary drawn shorter than the invisible collision wall makes a
    // die look like it stopped against nothing.
    const { wallHeight } = TUNING.tray;
    const top = palisadeTopHeight();
    note(`palisade stands ${top.toFixed(2)} against a ${wallHeight} wall`);
    assert(top >= wallHeight, `timber only reaches ${top.toFixed(2)} of a ${wallHeight} wall`);
    // But not so tall it walls the player out of their own arena.
    assert(top < wallHeight * 1.6, `timber towers ${top.toFixed(2)} over a ${wallHeight} wall`);
  });

  test('the courses stack without daylight between them', () => {
    // Gaps between the rails would show the dark ground straight through
    // the wall, which is worse than a fence.
    const rails = palisadeLogs().filter((l) => !l.upright);
    const bySide = new Map<string, typeof rails>();
    for (const rail of rails) {
      const [x, , z] = rail.position;
      const key = rail.rotation[0] === 0 ? `alongX${z > 0 ? '+' : '-'}` : `alongZ${x > 0 ? '+' : '-'}`;
      if (!bySide.has(key)) bySide.set(key, []);
      bySide.get(key)!.push(rail);
    }
    assertEqual(bySide.size, 4, 'the boundary is not four runs of rails');
    let worst = -Infinity;
    for (const run of bySide.values()) {
      run.sort((a, b) => a.position[1] - b.position[1]);
      for (let i = 1; i < run.length; i++) {
        worst = Math.max(
          worst,
          run[i].position[1] - run[i - 1].position[1] - run[i].radius - run[i - 1].radius,
        );
      }
    }
    note(`palisade: worst gap between courses ${worst.toFixed(3)} (negative means overlapping)`);
    assert(worst < 0, `${worst.toFixed(2)} of daylight between two courses`);
  });

  test('every run reaches its corner posts', () => {
    // A rail short of the corner leaves a notch of daylight at each end.
    const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
    for (const rail of palisadeLogs().filter((l) => !l.upright)) {
      const alongX = rail.rotation[0] === 0;
      const span = alongX ? innerWidth + wallThickness * 2 : innerDepth + wallThickness * 2;
      assert(
        rail.length >= span,
        `a rail spans ${rail.length.toFixed(2)} of a ${span.toFixed(2)} run`,
      );
    }
  });

  test('the logs are timber, not the temple stone', () => {
    // They were drawn in the two mossy-stone greens the ruins are built
    // from, so the whole boundary was grey-green posts. That is most of
    // why it did not read as a wall of logs at all.
    const source = readFileSync(join('src', 'arena', 'JungleArena.tsx'), 'utf8');
    const at = source.indexOf('The palisade: rails lying along each run');
    assert(at > 0, 'the palisade is gone');
    const block = source.slice(at, at + 1200);
    for (const stone of ['MOSS_STONE', 'wallMaterial', 'slabMaterial']) {
      assert(
        !block.includes(stone),
        `the palisade is still being painted with ${stone} — that is the temple's stone`,
      );
    }
    assert(block.includes('logMaterials'), 'the palisade is not using timber shades');
  });

  test('no two neighbouring rails are identical', () => {
    // Repeating pairs would read as a manufactured panel rather than
    // something somebody cut and stacked.
    //
    // Rails only. The four corner posts are deliberately the same as each
    // other — matching posts at the corners is what a built structure
    // looks like, and this test failed on them until it said so.
    const rails = palisadeLogs().filter((l) => !l.upright);
    let identical = 0;
    for (let i = 1; i < rails.length; i++) {
      if (Math.abs(rails[i].radius - rails[i - 1].radius) < 1e-6) identical++;
    }
    assert(identical === 0, `${identical} neighbouring rails are exactly the same thickness`);
  });

  test('the palisade is stable between builds', () => {
    // Hashed, not random. A boundary that reshuffled every launch would
    // make the arena feel like it was flickering.
    const a = palisadeLogs();
    const b = palisadeLogs();
    assert(
      a.every(
        (log, i) =>
          log.length === b[i].length &&
          log.radius === b[i].radius &&
          log.position[0] === b[i].position[0],
      ),
      'the palisade is different every time it is built',
    );
  });

  test('the space station is mostly open, not walled', () => {
    const source = readFileSync('src/arena/SpaceArena.tsx', 'utf8');
    assert(
      source.includes('RIM_HEIGHT'),
      'the station has gone back to full-height hull walls',
    );
    assert(
      /transparent:\s*true/.test(source),
      'the containment field is no longer see-through, so the deck is walled in again',
    );
  });

  test('every arena still reaches the physics boundary', () => {
    /*
     * Whatever shape an arena's edge takes, SOMETHING has to be drawn up
     * to the tray wall height, or a die bouncing high stops dead against
     * an invisible wall with nothing there to explain it. The space
     * station is the one at risk — its hull is knee-high now — which is
     * why the field panel spans the rest rather than the rim being the
     * whole of it.
     */
    for (const file of ARENA_FILES) {
      const own = readFileSync(join('src/arena', file), 'utf8');
      /*
        An arena may draw its walls in a file of its own (the castle's are
        in castleParts.tsx and ruinParts.tsx since October 2026), so read
        the arena together with the local scenery modules it imports —
        code, not comments, since a comment naming the wall height draws
        nothing.
      */
      const locals = [...own.matchAll(/from '\.\/(\w+)'/g)].map((m) => m[1]);
      const source = [own, ...locals.map((name) => {
        for (const ext of ['.tsx', '.ts']) {
          try {
            return readFileSync(join('src/arena', name + ext), 'utf8');
          } catch {
            // try the next extension
          }
        }
        return '';
      })]
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      assert(
        source.includes('wallHeight'),
        `${file} never references the tray wall height — dice will stop at nothing`,
      );
    }
  });
});

/**
 * No two of the sixteen themed battlefields are the same building.
 *
 * David, 26 Aug 2026: "the arenas all don't have to look like castles.
 * They can be something that makes sense for the arena name, like how the
 * space station doesn't look like a castle." He was describing exactly
 * what had happened: the shared renderer put notched merlons and
 * cone-roofed corner turrets on every one of them, so a coral reef, a
 * rooftop at night and a moon base were all the same fortress in
 * different paint — the same bug the four originals had, reintroduced
 * sixteen times over by the thing that made sixteen arenas affordable.
 *
 * The tray itself is deliberately unchanged: same walls, same height,
 * same physics in all four structures. Only the crest and the corners
 * differ, which is the same bargain the hazards already make.
 */
suite('arenas · the themed sixteen are not all castles', () => {
  const themeSource = readFileSync('src/arena/themeData.ts', 'utf8');
  const rendererSource = readFileSync('src/arena/ThemedArena.tsx', 'utf8');
  const structures = [...themeSource.matchAll(/^    structure: '(\w+)',$/gm)].map(
    (m) => m[1],
  );

  test('every theme says what it is built of', () => {
    assertEqual(
      structures.length,
      Object.keys(ARENA_THEMES).length,
      'a theme is missing its structure',
    );
    for (const id of Object.keys(ARENA_THEMES) as ThemedArenaId[]) {
      assert(
        typeof ARENA_THEMES[id].structure === 'string',
        `${id} has no structure`,
      );
    }
  });

  test('every one of the sixteen is built of something different', () => {
    note(`structures: ${structures.join(', ')}`);
    /*
      David, 26 Aug 2026, on the first attempt at this — which gave the
      sixteen four shared kinds: "you just used the same like 4 different
      templates for the arenas now, make them all unique."

      He is right, and the reason four was not enough is the reason one
      was not. A SKYLINE is what you recognise a place by, so four
      skylines across sixteen battlefields is four places wearing sixteen
      coats of paint.

      This used to allow exactly one castle, the Sky Kingdom. The board
      redesign of 18 Oct 2026 asked for none — "don't just make different
      color castles" — and named the two themes still wearing a bespoke
      arena's building: Sky Kingdom the castle's merlons, Frozen Lights
      the Space Station's panelling. So the rule is tighter now, not
      looser: no themed arena is built of either.
    */
    assertEqual(
      new Set(structures).size,
      structures.length,
      `only ${new Set(structures).size} kinds of building across ${structures.length} arenas`,
    );
    for (const borrowed of ['battlement', 'station']) {
      assert(
        !structures.includes(borrowed),
        `a themed arena is built as '${borrowed}' — another arena's building in different colours`,
      );
    }
  });

  test('the renderer actually draws every structure a theme asks for', () => {
    /*
      A theme naming a structure the renderer has no branch for falls
      through to the default and silently becomes the toy bricks — which
      LOOKS like it worked, which is exactly how sixteen arenas became
      one castle in the first place. Both the crest and the corner piece
      are checked: a structure with a crest and no corner is half-built.
    */
    const crest = rendererSource.slice(
      rendererSource.indexOf('function ThemedCrest'),
      rendererSource.indexOf('function ThemedCorners'),
    );
    const corners = rendererSource.slice(rendererSource.indexOf('function ThemedCorners'));
    assert(crest.length > 500 && corners.length > 500, 'the two builders have moved');
    for (const s of new Set(structures)) {
      assert(crest.includes(`case '${s}':`), `ThemedCrest never draws '${s}'`);
      assert(corners.includes(`case '${s}':`), `ThemedCorners has no corner for '${s}'`);
    }
  });

  test('nothing about the structure reaches the tray the dice bounce in', () => {
    /*
      The crest and the corners are decoration. If the choice of
      structure changed the wall geometry, then picking a battlefield
      would change how the game PLAYS, and a player who bought the
      pirate cove with coins would be buying an advantage.
    */
    const walls = rendererSource.slice(
      rendererSource.indexOf('{/* Walls */}'),
      rendererSource.indexOf('{/* What the rim'),
    );
    assert(walls.length > 100, 'the wall block moved — re-check this test');
    assert(
      !walls.includes('structure'),
      'the tray walls now depend on the structure, so the arena changes play',
    );
  });

  test('every kind of prop a theme places is a prop the renderer knows', () => {
    // A typo'd or retired PropKind renders nothing at all: the arena
    // just quietly loses its decoration, with no error anywhere.
    const placed = new Set<string>();
    for (const theme of Object.values(ARENA_THEMES)) {
      for (const p of theme.props) placed.add(p.kind);
    }
    for (const kind of placed) {
      assert(
        rendererSource.includes(`case '${kind}':`),
        `nothing draws the '${kind}' prop`,
      );
    }
    note(`${placed.size} kinds of prop placed across the sixteen`);
  });

  test('the decorations do not stand where a figure stands', () => {
    /*
      The Skirmish-prisoners-in-the-scenery bug, which is why
      src/game/stations.ts exists at all. Every prop added on 26 Aug 2026
      is checked against every slot a figure can occupy.
    */
    const slots = [...JAIL_SLOTS, ...RETREAT_SLOTS];
    for (const [id, theme] of Object.entries(ARENA_THEMES)) {
      for (const p of theme.props) {
        for (const slot of slots) {
          const d = Math.hypot(p.x - slot.x, p.z - slot.z);
          assert(
            d > FIGURE_RADIUS + 1,
            `${id}'s ${p.kind} at (${p.x}, ${p.z}) stands on a figure`,
          );
        }
      }
    }
  });
});

/**
 * Everything a battlefield is dressed with is inside the camera.
 *
 * David, 26 Aug 2026, looking at three of the new arenas on his phone:
 * "every new map, not just these, look either unfinished, off centered,
 * or only half done."
 *
 * He was right and the cause was measurable. The board is framed almost
 * straight down (cameraFit.ts) and the visible world is a narrow box —
 * roughly x ±3.9 and z from -10.5 to 7.8 on a modern iPhone, of which
 * the tray takes x ±2.8 and z ±5.1. Every prop the sixteen themed
 * arenas placed sat at |x| between 7 and 10. Not one of them had ever
 * been on screen, on any phone, since the day they were written; nor
 * had the five hills at |x| 12, the mountains at z -19, the clouds, the
 * sun, the stars or the moon. Sixteen battlefields were a bare tray in a
 * wash of flat colour, and the work that was meant to dress them was
 * being rendered into the dark.
 *
 * This is the check that was missing. It projects every prop through the
 * real fitted camera at the two extreme phone shapes the game supports
 * and fails if it lands outside the frame. Nothing else in the suite
 * could have caught it: a prop off screen throws nothing, looks like
 * nothing, and reads in the source exactly like a prop that works.
 */
suite('arenas · the scenery is where the camera is pointing', () => {
  const ASPECTS: [string, number][] = [
    ['iPhone 15 portrait', 393 / 852],
    ['iPhone SE portrait', 375 / 667],
  ];

  /** Screen position of a world point through the fitted camera. */
  function project(aspect: number, x: number, y: number, z: number): THREE.Vector3 {
    const camera = new THREE.PerspectiveCamera();
    fitCamera(camera, aspect);
    return new THREE.Vector3(x, y, z).project(camera);
  }

  test('every prop in every theme is on screen', () => {
    for (const [label, aspect] of ASPECTS) {
      let worst = 0;
      let worstLabel = '';
      for (const [id, theme] of Object.entries(ARENA_THEMES)) {
        for (const p of theme.props) {
          // A prop's base. Tops are allowed to crop — a tree leaning over
          // the wall is fine — but if the FOOT of it is outside the
          // frame the whole prop is somewhere nobody will ever look.
          const ndc = project(aspect, p.x, 0, p.z);
          const off = Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
          if (off > worst) {
            worst = off;
            worstLabel = `${id}'s ${p.kind} at (${p.x}, ${p.z})`;
          }
        }
      }
      note(`${label}: furthest prop reaches ${worst.toFixed(2)} of the frame (${worstLabel})`);
      assert(
        worst <= 1,
        `${worstLabel} is off screen on ${label} — it is being rendered for nobody`,
      );
    }
  });

  test('the four bespoke arenas put their scenery somewhere it can be seen', () => {
    /*
      David, 25 Sep 2026: "make the surroundings of all arenas on all the
      maps more decorative." ALL of them is twenty, not sixteen — the
      castle, the sunset castle, the jungle and the station are
      hand-written scenes that cannot reach into themeData, so their
      extra props share one exported list of spots (EXTRA_SPOTS) rather
      than repeating eight coordinate pairs across three files where
      nothing could check them.

      The fifth rule here is the one the suite could not see before.
      Every other test asks whether a prop is inside the FRAME; none of
      them asks whether something is standing in front of it. The jail
      pen's platform is 1.15 high and sits directly between the camera
      and the middle of the back wall, so a prop behind it is inside the
      frame and behind a wall. The first attempt put a sword fight
      exactly there.
    */
    const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
    const outerX = innerWidth / 2 + wallThickness;
    const outerZ = innerDepth / 2 + wallThickness;
    const penHalf = TUNING.prison.innerWidth / 2 + 0.25;
    const slots = [...JAIL_SLOTS, ...RETREAT_SLOTS];
    for (const [x, z] of EXTRA_SPOTS) {
      assert(
        Math.abs(x) > outerX || Math.abs(z) > outerZ,
        `the shared prop spot (${x}, ${z}) is inside the tray`,
      );
      for (const slot of slots) {
        assert(
          Math.hypot(x - slot.x, z - slot.z) > FIGURE_RADIUS + 0.9,
          `the shared prop spot (${x}, ${z}) stands on a figure`,
        );
      }
      if (z < -outerZ) {
        assert(
          Math.abs(x) > penHalf,
          `the shared prop spot (${x}, ${z}) is hidden behind the jail pen`,
        );
      }
      for (const [label, aspect] of ASPECTS) {
        const ndc = project(aspect, x, 0, z);
        assert(
          Math.max(Math.abs(ndc.x), Math.abs(ndc.y)) <= 1,
          `the shared prop spot (${x}, ${z}) is off screen on ${label}`,
        );
      }
    }
    note(`${EXTRA_SPOTS.length} shared spots, on screen and out of the pen's shadow`);
  });

  test('the props are spread around the board, not stacked in one place', () => {
    /*
      The other way to pass the test above is to put all thirteen props
      in a heap at the origin. Each theme has to reach down both sides
      and across the back.
    */
    for (const [id, theme] of Object.entries(ARENA_THEMES)) {
      const left = theme.props.filter((p) => p.x < -2.9).length;
      const right = theme.props.filter((p) => p.x > 2.9).length;
      const back = theme.props.filter((p) => p.z < -8).length;
      assert(left >= 3, `${id} has only ${left} props down its left side`);
      assert(right >= 3, `${id} has only ${right} props down its right side`);
      assert(back >= 2, `${id} has only ${back} props behind the jail`);
    }
  });

  test('no prop stands inside the tray or on a figure', () => {
    const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
    const outerX = innerWidth / 2 + wallThickness;
    const outerZ = innerDepth / 2 + wallThickness;
    const slots = [...JAIL_SLOTS, ...RETREAT_SLOTS];
    for (const [id, theme] of Object.entries(ARENA_THEMES)) {
      for (const p of theme.props) {
        assert(
          Math.abs(p.x) > outerX || Math.abs(p.z) > outerZ,
          `${id}'s ${p.kind} at (${p.x}, ${p.z}) is standing in the tray`,
        );
        for (const slot of slots) {
          assert(
            Math.hypot(p.x - slot.x, p.z - slot.z) > FIGURE_RADIUS + 0.9,
            `${id}'s ${p.kind} at (${p.x}, ${p.z}) stands on a figure`,
          );
        }
      }
    }
  });

  test('the renderer stopped building the sky nobody can see', () => {
    /*
      Pinned, because it is the kind of thing that gets "restored" by
      someone reading the theme data and noticing the renderer ignores
      half of it. ArenaTheme still DESCRIBES a sky, and correctly — the
      Inventory thumbnails are drawn wide and do show the sun, the stars
      and the aurora (assets/arenas/make-themed-art.py reads those very
      fields). What was wrong was hanging it in a 3D scene whose camera
      cannot include it.
    */
    const source = readFileSync('src/arena/ThemedArena.tsx', 'utf8');
    assert(!/<ThemedSky/.test(source), 'the invisible sky is back in the 3D scene');
    assert(
      !/coneGeometry args=\{\[r, h, 10\]\}/.test(source),
      'the mountains at z -19 are back',
    );
  });
});

/**
 * The floor under the dice is a different floor in every battlefield.
 *
 * It was not. The renderer called `createFlagstoneTexture(theme.floor.a)`
 * — one colour, one painter — so all sixteen themed arenas rolled on the
 * same grey eight-by-eight stone grid, and `theme.floor.b` was declared,
 * documented and never read by anything at all. The floor is the largest
 * thing on screen by a wide margin under this camera, so one floor
 * sixteen times is most of what "unfinished" meant.
 */
suite('arenas · every battlefield has its own surface', () => {
  const IDS = Object.keys(ARENA_THEMES) as ThemedArenaId[];

  /** A 4x4x4 histogram over the colour cube, as the thumbnails use. */
  function histogram(px: number[]): number[] {
    const bins = new Array(64).fill(0);
    for (let i = 0; i < px.length; i += 3) {
      bins[Math.floor(px[i] / 64) * 16 + Math.floor(px[i + 1] / 64) * 4 + Math.floor(px[i + 2] / 64)]++;
    }
    const total = px.length / 3;
    return bins.map((b) => b / total);
  }

  const floors = Object.fromEntries(
    IDS.map((id) => {
      const t = ARENA_THEMES[id];
      return [
        id,
        surfacePixels(t.structure, { a: t.floor.a, b: t.floor.b, accent: t.wall.cap }),
      ];
    }),
  ) as Record<ThemedArenaId, number[]>;

  test('no floor is a flat wash', () => {
    // The failure this replaces was the opposite — all detail, no
    // variety — but a painter that returns one colour would pass the
    // distinctness test below on palette alone.
    for (const id of IDS) {
      const px = floors[id];
      const tones = new Set<number>();
      for (let i = 0; i < px.length; i += 3) {
        tones.add(Math.round((px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722) / 3));
      }
      note(`${id}: ${tones.size} tone steps in its floor`);
      assert(tones.size >= 8, `${id}'s floor paints only ${tones.size} tones — it is a flat colour`);
    }
  });

  test('both floor tones are used, not just the first', () => {
    /*
      The specific bug. `floor.b` existed on all sixteen themes and was
      dead — so changing it changed nothing, and a designer adjusting a
      floor would have seen no effect and had no way to find out why.
    */
    for (const id of IDS) {
      const t = ARENA_THEMES[id];
      const withB = surfacePixels(t.structure, {
        a: t.floor.a,
        b: t.floor.b,
        accent: t.wall.cap,
      });
      const swapped = surfacePixels(t.structure, {
        a: t.floor.a,
        b: '#ff00ff',
        accent: t.wall.cap,
      });
      let changed = 0;
      for (let i = 0; i < withB.length; i++) if (withB[i] !== swapped[i]) changed++;
      assert(
        changed > withB.length * 0.05,
        `${id}'s floor ignores floor.b — changing it moved only ${changed} of ${withB.length} channels`,
      );
    }
  });

  test('no two battlefields roll on the same floor', () => {
    const hists = Object.fromEntries(IDS.map((id) => [id, histogram(floors[id])]));
    const pairs: { d: number; label: string }[] = [];
    for (let i = 0; i < IDS.length; i++) {
      for (let j = i + 1; j < IDS.length; j++) {
        const a = hists[IDS[i]];
        const b = hists[IDS[j]];
        pairs.push({
          d: a.reduce((sum, v, k) => sum + Math.abs(v - b[k]), 0) / 2,
          label: `${IDS[i]} vs ${IDS[j]}`,
        });
      }
    }
    pairs.sort((a, b) => a.d - b.d);
    for (const p of pairs.slice(0, 3)) note(`closest floors: ${p.label} ${p.d.toFixed(2)} apart`);
    /*
      A low bar, and deliberately. This measures COLOUR only, and the
      closest pair — the snowfield and the Sky Kingdom — are both meant
      to be very nearly white; no palette bar can separate two pale
      arenas without banning pale arenas. What separates those two is
      their pattern, which is covered by the structures being unique
      (every structure has its own painter) and by the tone-step test
      above. This one is here to catch two arenas sharing a palette
      outright.
    */
    assert(
      pairs[0].d > 0.1,
      `${pairs[0].label} roll on the same floor (${pairs[0].d.toFixed(2)} apart)`,
    );
  });

  test('the flagstone painter is no longer wired to the themed arenas', () => {
    const source = readFileSync('src/arena/ThemedArena.tsx', 'utf8');
    // The import, not the name: the comment explaining what went wrong
    // names the old painter, and should.
    assert(
      !/from '\.\/flagstoneTexture'/.test(source),
      'ThemedArena is back on the one shared stone floor',
    );
    assert(
      /createTraySurface/.test(source) && /createGroundSurface/.test(source),
      'ThemedArena has stopped painting its own floor or its own ground',
    );
  });
});

/**
 * Nothing decorative is big enough to loom over the board.
 *
 * David, 26 Aug 2026, on a screenshot with the top third of it filled by
 * a featureless brown dome: "what is this giant blob".
 *
 * It was a "horizon bank" — a squashed sphere of radius 7.5 placed at
 * z -10.4 to give the world an edge to end at. The arithmetic nobody did:
 * a sphere of radius 7.5 centred at z -10.4 reaches FORWARD to z -2.9,
 * which is past the tray's own far wall at -5.1, and it stood 3.3 high
 * against a wall 1.4 high. So it was not a distant horizon at all. It
 * was a dome sitting directly on top of the jail.
 *
 * That is the mistake this file keeps making in different clothes. The
 * camera is near top-down and very tight (cameraFit.ts), so "far behind
 * the board" and "directly above the board" are the same place on
 * screen. Scenery has to be SMALL, and it has to be beside the tray
 * rather than behind it.
 */
suite('arenas · nothing looms over the board', () => {
  const source = readFileSync('src/arena/ThemedArena.tsx', 'utf8');

  test('no piece of scenery is bigger than the tray wall is tall', () => {
    /*
      A blunt rule, and blunt is what is wanted: the tray wall is 1.4
      high, and a decorative solid whose FIRST dimension is more than
      about twice that is not decoration, it is a landmass. The ground
      plane is exempt — it is flat, at y -0.12, and a flat thing cannot
      loom over anything.
    */
    const limit = TUNING.tray.wallHeight * 2;
    const offenders: string[] = [];
    for (const m of source.matchAll(
      /<(sphere|cone|cylinder|box|dodecahedron|torus)Geometry args=\{\[([\d.]+)/g,
    )) {
      const size = Number(m[2]);
      if (size > limit) offenders.push(`${m[1]}Geometry at ${size}`);
    }
    note(`largest decorative solid allowed: ${limit}; found ${offenders.length} over it`);
    assert(
      offenders.length === 0,
      `ThemedArena builds something the size of a landscape: ${offenders.join(', ')}`,
    );
  });

  test('nothing is built behind the jail at all', () => {
    /*
      The other half of the same rule. Behind the jail is not "the
      distance" under this camera — the jail's own back wall is at
      z -8.1 and the frame ends at -10.5, so there is about two units of
      ground back there and no room for a scene. Props are allowed (they
      sit ON that ground and the camera test frames them); solid
      landscape is not.
    */
    const scene = source.slice(source.indexOf('export function ThemedArena'));
    for (const m of scene.matchAll(/position=\{\[\s*[-\d.]+,\s*[-\d.]+,\s*(-[\d.]+)\s*\]\}/g)) {
      const z = Number(m[1]);
      assert(
        z > -9.5,
        `something is placed at z ${z}, behind the jail where the camera has no room for it`,
      );
    }
  });
});

/**
 * The eight boards rebuilt in October 2026 (boardKits.tsx) draw their wall
 * crests as instanced meshes — one draw call per kind of piece instead of
 * one per piece — and an instanced piece is sized and placed by a matrix,
 * where neither the source scans above nor anything else can read it.
 *
 * So the pieces are built as plain data first (CREST_PIECES), and this
 * measures the data: every piece stands on the wall rather than in the
 * tray or out in the scenery, nothing on a wall top is tall enough to
 * loom, and every board dresses all four walls in matching measure —
 * the "it only goes round half of it" fault Marc found on 27 Aug 2026,
 * checked before a render rather than after. audit.js still reads the
 * render; this catches the same fault without one.
 */
suite('arenas · the instanced crests stand on the wall, all the way round', () => {
  const rim = buildRim();
  const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
  const outerX = innerWidth / 2 + wallThickness;
  const outerZ = innerDepth / 2 + wallThickness;
  const built = (Object.keys(ARENA_THEMES) as ThemedArenaId[]).filter(
    (id) => CREST_PIECES[ARENA_THEMES[id].structure],
  );
  const piecesOf = (id: ThemedArenaId) => {
    const t = ARENA_THEMES[id];
    return CREST_PIECES[t.structure]!(t, rim);
  };
  /** Which wall a piece belongs to: whichever edge of the tray it is nearer. */
  const wallOf = (x: number, z: number) =>
    Math.abs(x) - innerWidth / 2 > Math.abs(z) - innerDepth / 2
      ? x < 0 ? 'left' : 'right'
      : z < 0 ? 'jail' : 'near';

  test('the eight redesigned boards build their crests as data', () => {
    note(`crests as data: ${built.join(', ')}`);
    assertEqual(built.length, 8, 'a redesigned board has lost its crest data');
  });

  test('every crest piece stands on the wall, not in the tray or the scenery', () => {
    for (const id of built) {
      for (const [kind, list] of Object.entries(piecesOf(id))) {
        for (const { p } of list) {
          const [x, y, z] = p;
          assert(
            Math.abs(x) <= outerX + 0.5 && Math.abs(z) <= outerZ + 0.5,
            `${id}'s ${kind} at (${x.toFixed(2)}, ${z.toFixed(2)}) is off the wall, out in the scenery`,
          );
          assert(
            Math.abs(x) >= innerWidth / 2 - 0.5 || Math.abs(z) >= innerDepth / 2 - 0.5,
            `${id}'s ${kind} at (${x.toFixed(2)}, ${z.toFixed(2)}) stands in the tray where the dice roll`,
          );
          assert(
            y <= wallHeight + 1.2,
            `${id}'s ${kind} is centred ${(y - wallHeight).toFixed(2)} above the wall — that is a tower, not a crest`,
          );
        }
      }
    }
  });

  test('every crest dresses all four walls, the long ones alike', () => {
    for (const id of built) {
      const counts: Record<string, number> = { left: 0, right: 0, jail: 0, near: 0 };
      for (const list of Object.values(piecesOf(id))) {
        for (const { p } of list) counts[wallOf(p[0], p[2])]++;
      }
      for (const [wall, n] of Object.entries(counts)) {
        assert(n >= 8, `${id}'s crest puts only ${n} pieces on the ${wall} wall`);
      }
      // The two long walls are mirror images; so, nearly, are the ends —
      // the jail end keeps low where prisoners stand, which may thin it.
      const sides = Math.min(counts.left, counts.right) / Math.max(counts.left, counts.right);
      const ends = Math.min(counts.jail, counts.near) / Math.max(counts.jail, counts.near);
      note(`${id}: left ${counts.left}, right ${counts.right}, jail ${counts.jail}, near ${counts.near}`);
      assert(sides >= 0.9, `${id}'s long walls are dressed unequally (${counts.left} against ${counts.right})`);
      assert(ends >= 0.6, `${id}'s end walls are dressed unequally (${counts.jail} against ${counts.near})`);
    }
  });

  test('nothing in the kits is the size of a landscape either', () => {
    // The same blunt rule the renderer is held to above, for the file the
    // eight boards' scenery moved into.
    const source = readFileSync('src/arena/boardKits.tsx', 'utf8');
    const limit = TUNING.tray.wallHeight * 2;
    const offenders: string[] = [];
    for (const m of source.matchAll(
      /<(sphere|cone|cylinder|box|dodecahedron|torus|icosahedron)Geometry args=\{\[([\d.]+)/g,
    )) {
      if (Number(m[2]) > limit) offenders.push(`${m[1]}Geometry at ${m[2]}`);
    }
    assert(offenders.length === 0, `boardKits builds something the size of a landscape: ${offenders.join(', ')}`);
    for (const id of built) {
      for (const [kind, list] of Object.entries(piecesOf(id))) {
        for (const { s } of list) {
          const big = s ? Math.max(...s) : 1;
          assert(
            big <= innerDepth + wallThickness * 2 + 0.01,
            `${id}'s ${kind} is scaled to ${big.toFixed(2)}, longer than the tray`,
          );
        }
      }
    }
  });
});

/**
 * The furniture every battlefield has to carry is different in each one.
 *
 * David, 26 Aug 2026: "not every arena needs to have the same castle
 * toppers on the bottom corners of the screen, make everything about
 * every arena unique."
 *
 * The toppers were the retreat canopies. They stand at x ±3.3, z 5.35 —
 * the two bottom corners of the frame, the closest things to the camera
 * and among the biggest — and they were one cone on one post in all
 * sixteen, repainted. A cone on a post is a turret roof, so every
 * battlefield had a castle turret in each bottom corner however it was
 * built. The jail was the same story: nine identical iron bars behind
 * the far wall of a coral reef and a rooftop alike.
 *
 * This is the third round of the same fault — one crest for sixteen,
 * then four, then one canopy for sixteen. Every SHARED piece of
 * furniture is a place it can happen again, so the check is on the
 * pattern rather than on the particular piece.
 */
suite('arenas · the shared furniture is not shared', () => {
  const source = readFileSync('src/arena/ThemedArena.tsx', 'utf8');
  const structures = [...source.matchAll(/case '(\w+)':/g)].map((m) => m[1]);

  test('the retreat shelter is chosen per battlefield', () => {
    const shelter = source.slice(
      source.indexOf('function RetreatShelter'),
      source.indexOf('function ThemedRetreat'),
    );
    assert(shelter.length > 500, 'RetreatShelter has moved or gone');
    for (const s of new Set(ARENA_STRUCTURES)) {
      assert(shelter.includes(`case '${s}':`), `no retreat shelter for '${s}'`);
    }
    assert(
      !/coneGeometry args=\{\[0\.85, 0\.5, 10\]\}/.test(
        source.slice(source.indexOf('function ThemedRetreat')),
      ),
      'the shared turret-roof parasol is back on every retreat',
    );
  });

  test('the jail is caged in something that belongs to the place', () => {
    /*
      The same intent as before, moved with the code. The jail used to be
      chosen here by `jailBarShape(structure)` — one bar shape per wall
      kind, nine bars per pen — and the board redesign (18 Oct 2026)
      found that still read as "the same thin dark railing" on every
      board. It is now one whole design per board in jails.tsx, chosen by
      arena id; the suite 'every board has its own jail' below checks
      the designs. What is checked HERE is that this renderer hands the
      choice over rather than drawing a pen of its own.
    */
    assert(!source.includes('function ThemedJailPen'), 'the shared themed jail pen is back');
    assert(!source.includes('function jailBarShape'), 'jail bars are being picked by wall structure again');
    const jail = source.slice(source.indexOf('<Jail'), source.indexOf('/>', source.indexOf('<Jail')));
    assert(jail.length > 0, 'ThemedArena no longer draws a jail');
    assert(/kind=\{ARENA_JAILS\[id/.test(jail), 'the jail is not chosen by arena id');
    assert(!jail.includes('structure'), 'the jail is following the walls again');
  });

  test('nothing that is drawn for every arena is drawn the same way', () => {
    /*
      The general form of the fault, stated once. Anything a battlefield
      MUST have — the crest, the corners, the retreat shelter, the jail —
      is a place where one implementation can quietly serve sixteen
      places, and each time it has, David has spotted it before any test
      did.
    */
    for (const [what, from, to] of [
      ['the retreat shelter', 'function RetreatShelter', 'function ThemedRetreat'],
      ['the wall crest', 'function ThemedCrest', 'function ThemedCorners'],
      ['the corner pieces', 'function ThemedCorners', 'export function ThemedArena'],
    ] as const) {
      const block = source.slice(source.indexOf(from), source.indexOf(to));
      const branches = new Set([...block.matchAll(/case '(\w+)':/g)].map((m) => m[1]));
      note(`${what}: ${branches.size} branches`);
      assert(
        branches.size >= ARENA_STRUCTURES.length - 1,
        `${what} has only ${branches.size} branches for ${ARENA_STRUCTURES.length} battlefields`,
      );
    }
    assert(structures.length > 40, 'the structure switches have collapsed');
  });
});


/**
 * Every board has its own jail.
 *
 * Board redesign, 18 Oct 2026 (docs/board-redesign.md): "the jail — the
 * pen at the top where prisoners wait. Never the shared black railing
 * again." Twenty boards, twenty jails, from a portcullis gatehouse to a
 * giant clam.
 *
 * The jail is also where the score stands. So besides being different,
 * every design is measured against the two things that would make it
 * worse than the railing it replaced: standing where a figure stands
 * (or where a rescued one rises from), and climbing up into the band at
 * the top of the screen the title sits in.
 */
suite('arenas · every board has its own jail', () => {
  const kinds = Object.values(ARENA_JAILS);
  const boards = Object.keys(ARENAS).sort();

  test('every board in the registry has a jail, and no two share one', () => {
    assertEqual(Object.keys(ARENA_JAILS).sort().join(','), boards.join(','), 'the boards with a jail are not the boards in the registry');
    const repeated = kinds.filter((k, i) => kinds.indexOf(k) !== i);
    note(`${new Set(kinds).size} different jails across ${boards.length} boards`);
    assert(repeated.length === 0, `two boards share a jail: ${repeated.join(', ')}`);
  });

  test('every jail is drawn, and no two are drawn alike', () => {
    // A design that quietly fell back to another's build would pass the
    // test above; this one compares what is actually BUILT.
    const seen = new Map<string, string>();
    for (const kind of kinds) {
      const layers = buildJail(kind);
      let verts = 0;
      const mats = new Set<string>();
      for (const l of layers)
        for (const m of l.meshes) {
          verts += m.geometry.getAttribute('position').count;
          mats.add(m.mat);
        }
      assert(verts > 200, `${kind} draws next to nothing`);
      const shape = `${[...mats].sort().join('+')}|${verts}`;
      assert(!seen.has(shape), `${kind} is built the same as ${seen.get(shape)}`);
      seen.set(shape, kind);
    }
  });

  test('the jail follows the board, not the walls', () => {
    // Walls get rebuilt; a jail keyed on the wall structure would change
    // with them, and two boards given one wall kind would share a jail.
    const bespoke: [string, string[]][] = [
      ['CastleArena.tsx', ['ARENA_JAILS.castle}', 'ARENA_JAILS.castleSunset}']],
      ['JungleArena.tsx', ['ARENA_JAILS.jungle}']],
      ['SpaceArena.tsx', ['ARENA_JAILS.space}']],
    ];
    for (const [file, uses] of bespoke) {
      const src = readFileSync(join('src/arena', file), 'utf8');
      for (const u of uses) assert(src.includes(`kind={${u}`), `${file} does not draw its own jail (${u})`);
      assert(!/function \w*JailPen\b/.test(src), `${file} still builds its old railing pen`);
    }
  });

  /** Every vertex of a jail, in world space. */
  function* jailPoints(kind: (typeof kinds)[number]): Generator<THREE.Vector3> {
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    for (const layer of buildJail(kind)) {
      m.compose(
        new THREE.Vector3(...layer.pivot),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...layer.rotation)),
        new THREE.Vector3(1, 1, 1),
      );
      for (const mesh of layer.meshes) {
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m);
          v.y += JAIL_ORIGIN.y;
          v.z += JAIL_ORIGIN.z;
          yield v;
        }
      }
    }
  }

  test('no jail stands where a prisoner stands, or rises from', () => {
    /*
      A figure is FIGURE_RADIUS round, and a rescue lifts it nearly
      straight up before it moves forward (flight.ts eases z, not y), so
      the whole column over each slot is kept clear. Floor dressing under
      a figure's base — straw, coins, deck seams — is allowed.
    */
    const floor = TUNING.prison.platformHeight + 0.06;
    for (const kind of kinds) {
      for (const p of jailPoints(kind)) {
        if (p.y <= floor) continue;
        for (const slot of JAIL_SLOTS) {
          const d = Math.hypot(p.x - slot.x, p.z - slot.z);
          assert(
            d >= FIGURE_RADIUS,
            `${kind} has a piece at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}), inside the figure at x ${slot.x.toFixed(2)}`,
          );
        }
      }
    }
  });

  test('no jail climbs into the band the title sits in', () => {
    /*
      cameraFit.ts frames the old bar tops at 0.82 of the way up the
      screen, and the title sits above that. A jail's back may reach a
      little past where those bars stood — the redesign is allowed to be
      taller than a railing — but not up behind the HUD.
    */
    const LIMIT = 0.86;
    const aspects = [393 / 852, 375 / 667, 3 / 4];
    const cameras = aspects.map((a) => {
      const c = new THREE.PerspectiveCamera();
      fitCamera(c, a);
      return c;
    });
    let worst = 0;
    let worstKind = '';
    const ndc = new THREE.Vector3();
    for (const kind of kinds) {
      for (const p of jailPoints(kind)) {
        for (const c of cameras) {
          const y = ndc.copy(p).project(c).y;
          if (y > worst) {
            worst = y;
            worstKind = kind;
          }
        }
      }
    }
    note(`highest point of any jail: ${worst.toFixed(3)} of the screen (${worstKind}); limit ${LIMIT}`);
    assert(worst <= LIMIT, `${worstKind} reaches ${worst.toFixed(3)}, up into the title band`);
  });

  test('a jail is a handful of draw calls', () => {
    // Merged per material per moving part (jails.tsx). Twenty-odd meshes
    // per jail would be twenty-odd draw calls for one piece of scenery.
    for (const kind of kinds) {
      const layers = buildJail(kind);
      const calls = layers.reduce((n, l) => n + l.meshes.length, 0);
      const verts = layers.reduce((n, l) => n + l.meshes.reduce((m, x) => m + x.geometry.getAttribute('position').count, 0), 0);
      assert(calls <= 12, `${kind} takes ${calls} draw calls`);
      assert(verts <= 8000, `${kind} has ${verts} vertices`);
      for (const l of layers) for (const m of l.meshes) m.geometry.dispose();
    }
  });
});

/**
 * The crest runs round the whole wall, whichever pieces it picks.
 *
 * Marc, 27 Aug 2026: "on frozen lights the nobs at the top of the wall
 * still don't go around the entire wall." A previous version had already
 * fixed the POSITIONS — the ring was continuous and every corner filled.
 * What was still wrong was the ORDER they were listed in. The list was
 * built a wall at a time, pushing the left-hand spot and the right-hand
 * spot of each step together, so every even index sat on the left wall
 * and every odd index on the right. Almost every crest picks its pieces
 * with `i % 2` or `i % 4`; the polar station's ribs therefore landed
 * nine on one wall and none on the wall opposite.
 *
 * A test on the positions alone cannot see that, because the positions
 * were never wrong. So the check is on what the crests actually READ:
 * take the ring, apply the same filters the renderer applies, and insist
 * that what survives still touches all four walls.
 */
suite('arenas · the crest goes all the way round', () => {
  const rim = buildRim();
  const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
  const endX = innerWidth / 2 + wallThickness / 2;
  const endZ = innerDepth / 2 + wallThickness / 2;

  /** Which of the four walls a spot sits on. A corner counts as its long wall. */
  const wallOf = (s: RimSpot) =>
    s.alongX ? (s.pos[2] > 0 ? 'far' : 'near') : s.pos[0] < 0 ? 'left' : 'right';

  test('the ring is unbroken and sits on the wall', () => {
    note(`${rim.length} crest spots round the tray`);
    assert(rim.length >= 40, `only ${rim.length} crest spots for the whole perimeter`);
    for (const s of rim) {
      const onSide = Math.abs(Math.abs(s.pos[0]) - endX) < 1e-6 && Math.abs(s.pos[2]) <= endZ + 1e-6;
      const onEnd = Math.abs(Math.abs(s.pos[2]) - endZ) < 1e-6 && Math.abs(s.pos[0]) <= endX + 1e-6;
      assert(onSide || onEnd, `a crest spot floats off the wall at ${s.pos.join(', ')}`);
    }
    // Every corner is occupied, or the crest has a hole at each turn.
    for (const cx of [-endX, endX])
      for (const cz of [-endZ, endZ])
        assert(
          rim.some((s) => Math.abs(s.pos[0] - cx) < 1e-6 && Math.abs(s.pos[2] - cz) < 1e-6),
          `nothing on the corner at ${cx}, ${cz}`,
        );
  });

  test('walking the list walks the wall', () => {
    /*
      The fault itself. Consecutive entries must be NEIGHBOURS: if index
      i and index i + 1 are on opposite walls, then `i % 2` is not "every
      other piece", it is "one whole side of the arena".
    */
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i].pos;
      const b = rim[(i + 1) % rim.length].pos;
      const gap = Math.hypot(a[0] - b[0], a[2] - b[2]);
      assert(
        gap <= RIM_PITCH * 1.6,
        `the crest list jumps ${gap.toFixed(2)} between spot ${i} and ${i + 1} — ` +
          'it is not in the order you would walk the wall',
      );
    }
  });

  test('every other piece is still every wall', () => {
    for (const n of [2, 3, 4]) {
      const counts: Record<string, number> = { left: 0, right: 0, near: 0, far: 0 };
      rim.forEach((s, i) => {
        if (i % n === 0) counts[wallOf(s)]++;
      });
      note(`i % ${n}: left ${counts.left}, right ${counts.right}, near ${counts.near}, far ${counts.far}`);
      for (const [wall, count] of Object.entries(counts))
        assert(count > 0, `a crest that draws every ${n}${n === 2 ? 'nd' : 'rd'} piece puts none on the ${wall} wall`);
      // And in matching numbers, or one wall is dressed and its opposite bare.
      assertEqual(counts.left, counts.right, `the two long walls get different numbers of pieces at i % ${n}`);
      assertEqual(counts.near, counts.far, `the two short walls get different numbers of pieces at i % ${n}`);
    }
  });

  test('a repeating pattern closes up at the corner it started from', () => {
    // 2, 3 and 4 all divide the ring, so a striped crest has no seam.
    for (const n of [2, 3, 4])
      assertEqual(rim.length % n, 0, `a crest repeating every ${n} pieces breaks where the ring closes`);
  });

  test('the renderer uses the measured ring and nothing else', () => {
    const source = readFileSync('src/arena/ThemedArena.tsx', 'utf8');
    assert(source.includes('buildRim()'), 'ThemedArena has stopped using the measured crest ring');
    assert(
      !/const rim = useMemo\(\(\) => \{/.test(source),
      'ThemedArena is building its own crest ring again, where no test can see it',
    );
  });
});

/**
 * The floor is one picture.
 *
 * Marc, 27 Aug 2026: "make the floor of every arena one continuous
 * picture and design because you can see the line in the middle where
 * it's cut."
 *
 * There was a line, in the same place on all sixteen. The floor was a
 * square 128x128 picture laid down with `repeat` set to the tray's size
 * over 6.4 world units — [0.875, 1.594]. Across the tray that is under
 * one copy, so nothing shows; DOWN it the picture ran out at 1.0 and
 * started again, and the join was a hard cut about six-tenths along,
 * right where the dice land.
 *
 * A square picture cannot cover a 5.6 x 10.2 tray without repeating or
 * being stretched, so the shape of the picture is the thing to hold.
 */
suite('arenas · the floor is not cut in half', () => {
  const { innerWidth, innerDepth, wallThickness } = TUNING.tray;
  const floorW = innerWidth + wallThickness * 2;
  const floorD = innerDepth + wallThickness * 2;

  const trayFor = (id: ThemedArenaId) => {
    const t = ARENA_THEMES[id];
    return createTraySurface(
      t.structure,
      { a: t.floor.a, b: t.floor.b, accent: t.wall.cap },
      [floorW, floorD],
    );
  };

  test('every tray floor is laid down exactly once', () => {
    for (const id of Object.keys(ARENA_THEMES) as ThemedArenaId[]) {
      const t = trayFor(id);
      assertEqual(t.repeat.x, 1, `${id}'s floor repeats across the tray`);
      assertEqual(t.repeat.y, 1, `${id}'s floor repeats down the tray`);
    }
  });

  test('and cannot wrap round even if something asked it to', () => {
    // Clamped, not repeating: with the picture covering the floor once,
    // a wrapping filter samples the far edge along all four sides.
    const t = trayFor('cavern');
    assertEqual(t.wrapS, THREE.ClampToEdgeWrapping, 'the floor wraps across');
    assertEqual(t.wrapT, THREE.ClampToEdgeWrapping, 'the floor wraps down');
  });

  test('the picture is the shape of the tray, so nothing is stretched', () => {
    /*
      The real check. Repeat [1, 1] on a square picture would remove the
      join by squashing the floor instead — circles into ellipses. The
      texels have to stay square in WORLD space, which means the
      picture's proportions have to match the tray's.
    */
    const want = floorD / floorW;
    for (const id of Object.keys(ARENA_THEMES) as ThemedArenaId[]) {
      const t = trayFor(id);
      const got = t.image.height / t.image.width;
      assert(
        Math.abs(got - want) < 0.02,
        `${id}'s floor is ${t.image.width}x${t.image.height}, ` +
          `a ratio of ${got.toFixed(3)} against the tray's ${want.toFixed(3)}`,
      );
    }
    const one = trayFor('sky');
    note(`tray floor ${one.image.width}x${one.image.height} for ${floorW}x${floorD} world units`);
  });

  test('the ground outside still tiles, because it should', () => {
    /*
      Not everything wants to be one picture. The ground reaches 26 world
      units where the tray reaches ten, it is mostly behind scenery, and
      one picture that size would be either enormous to paint or blurred
      to nothing. Its painters wrap at SIZE, so its joins really are
      seamless — which is what the tray's could never be at 1.594.
    */
    const t = ARENA_THEMES.moon;
    const g = createGroundSurface(
      t.structure,
      { a: t.meadow, b: t.hill, accent: t.mountain ?? t.wall.cap },
      4,
    );
    assertEqual(g.repeat.x, 4, 'the ground has stopped tiling');
    assertEqual(g.image.width, g.image.height, 'the ground is no longer square');
  });

  test('nothing has quietly repainted a floor', () => {
    /*
      A fingerprint of every floor's pixels, and the reason it exists is
      a mistake this file nearly shipped.

      `noise` is the hottest function in the surface painters, and the
      obvious way to speed it up is to precompute its hashes into a table
      — it only ever hashes lattice points. That is wrong here: `hash` is
      a fract-of-a-sine over its arguments rather than a lookup, and the
      painters pass FRACTIONAL periods (SIZE / 3 is 42.667), so the
      coordinates it hashes are a continuum, not a grid. The table was
      written, it was three times faster, it passed every test in this
      suite — and it silently repainted five of the sixteen floors.

      Nothing else here could see that. The tone-step and
      distinct-surface tests measure a floor's CHARACTER, which survives
      being redrawn with different noise. So this measures identity: any
      change to a floor's pixels, deliberate or not, fails here and has
      to be looked at and re-pinned on purpose.
    */
    /*
      Two numbers per structure: the tray floor, then the ground outside.
      A painter can now draw the two differently — the Crystal Cavern's
      floor is a bed of cut facets while its ground stays rock — so
      pinning only the floor would leave half of every painter unwatched,
      which is the very gap this test exists to close.

      Re-pinned 7 Sep 2026 for the art pass: the reef's floor opened
      into pale sand, Pirate Cove's planks turned along the tray and
      its ground became a shore, Rooftop City's fittings stopped being
      printed on the outside ground, Frozen Lights' curtains and
      snowfield split by surface, Glow Glade's lawn lost its stripes,
      the Crystal Cavern's gems sank into the rock, Autumn Woods'
      litter thinned on the board, and Toy Room's rim came off the dice
      palette. Every one of those was looked at as a render first.

      Re-pinned 18 Oct 2026 for the board redesign, the eight store
      boards only: sand with shells and footprints, a chocolate bar in a
      frosting meadow, dark moss, a nailed deck beside a quay, ploughed
      rows inside a mown meadow, rippled sea-floor sand, tarred felt over
      the city far below, a playmat on floorboards. Glow Glade's and
      Coral Reef's GROUNDS are unchanged — their numbers did not move,
      which is the check that the surround code was carried over intact.

      Re-pinned 18 Oct 2026 for the board redesign, eight of them, each
      looked at in the arena preview first: Snowy Hollow's sled tracks,
      Desert Dunes' lopsided ripples and lit dunes, Volcano Rim's
      hexagonal basalt with lava seams and its darker ground, Autumn
      Woods' shadowed leaves (ovals only on the board), Frozen Lights'
      cracked lake ice, Crystal Cavern's veins moving into the seams,
      Sky Kingdom's gilded paving and fields below the clouds, and Moon
      Base's side-lit craters, bootprints and rover tracks. Frozen
      Lights' GROUND did not change — its number below is the old one.

      Re-pinned 19 Oct 2026 for Rooftop City alone, looked at in the
      arena preview first: moonlit blue-grey tar with a painted safety
      line and two puddles holding the sky, and streets below with lamp
      pools and traffic streaks. David: "Keep the same night time city
      aesthetic but make it look better."
    */
    const FINGERPRINT: Record<string, [number, number]> = {
      snowFence: [879933628, 1748098948], adobe: [2821043458, 3900606433],
      basalt: [2690871555, 806594499], logPile: [1225568642, 4050140699],
      iceBlocks: [1365271429, 3018566527], stalagmite: [4037918524, 2535224425],
      cloudBalustrade: [3074522939, 2797275688], airlock: [3016314491, 823697198],
      driftwood: [2983235352, 4266106918], gingerbread: [1955536324, 1994353482],
      mossStone: [2989868690, 1696864712], shipHull: [1382161784, 3572424677],
      picket: [3035480390, 987699253], coralRim: [491381298, 2615557615],
      parapet: [1537814120, 972724624], blocks: [3509681399, 678744908],
      // Dino Valley, pinned 20 Oct 2026 after it was looked at in the
      // arena preview: packed earth with two dinosaur trackways, and a
      // jungle floor of leaves outside.
      fernRock: [1095928635, 3950926147],
      // Season 2 of the pass (21 Oct 2026), pinned after both were looked
      // at in the arena preview: the Sun Temple's sandstone paving with
      // its carved sun, and red earth with scrub outside; the Moon
      // Garden's raked gravel with stepping stones and petals, and moss
      // with moonflowers outside.
      sunstone: [3442838687, 2785190741],
      lanternWall: [1320850189, 1400482458],
      // Sugar & Snow (8 Nov 2026), pinned after both were looked at in
      // the arena preview: the Gingerbread Village's biscuit with icing
      // loops, dots and sprinkles, and snow with footprints outside; the
      // Twinkle Market's frosted cobbles, and trodden snow with pools of
      // lamplight outside.
      icedBiscuit: [3335081257, 1706511981],
      stringLights: [1437153515, 1271768654], // brick, 9 Nov 2026
      // Lighthouse Point, pinned 11 Dec 2026 after it was looked at in the arena preview: weathered pier planks with a worn compass rose, wind-combed turf outside.
      whitewash: [1147842412, 2995607438], // repinned 13 Dec 2026, twice: warm oiled planks, a painted border, greener turf with tufts and flowers; then the compass rose worn into the deck and the border softened
      // Rainforest Falls, pinned 11 Dec 2026 after it was looked at in the arena preview: mossy flagstones of no two shapes round one dressed stone with a spiral cut in it, rain lying in the hollows with rings on it, fallen leaves; outside, a forest floor of deep and bright moss with ferns, russet leaves and twigs lying on it, sun coming through in patches, and standing rain.
      // (Re-pinned 11 Dec 2026 after a review: the puddles are a shade darker and bluer, so that a die's white body reads when it rests on one.)
      mossLogs: [1328079293, 392179019],
      // Butterfly House, pinned 13 Dec 2026 after the floor was repainted and
      // looked at in the arena preview: eight-sided tiles in two rosy clays
      // with cream squares at their corners, a darker edge course inside a
      // cream line, a star rosette in the middle, no light patches; low
      // planting with daisies outside.
      ironGlass: [3526188037, 4143615506],
      // Panda Grove, pinned 13 Dec 2026 after the floor was repainted and looked at in the arena preview (game camera at 1x
      // and 2x, home screen with dice, hazards and prisoners): warm grey gravel raked in straight lines down the court, rings
      // round an island of moss with three flat stones and round two stepping stones, two rake lines round the edge inside a
      // bamboo edging and a course of dark slate; outside, deep green grove floor with moss cushions, leaf shadows and a
      // path of stepping stones. (The numbers here before were the first build's pale sand, never pinned on purpose.)
      bambooFence: [2655977471, 3244131991],
      // Lotus Pond, pinned 13 Dec 2026 after it was looked at in the arena preview: six wide deck boards pegged at their ends, a few
      // petals; outside, only the soft bed of the pond (the water, the pads and the koi are real things over it).
      // Re-pinned 13 Dec 2026 by the review: the boards oiled a warmer teak, the pale worn middle and the blotchy damp gone.
      lacquerRail: [2866159993, 4221114],
      // Jousting Field, re-pinned 13 Dec 2026 after its third floor was looked at in the arena preview: a short lawn mown in
      // faint squares, a thin painted border, a cream tilt rail edged in navy with end bars, two straight lanes of raked sand
      // with horseshoe prints, a shield in a ring at the middle.
      listsFence: [1108701630, 4037314978],
      // Dragon's Peak (Shield & Scale), re-pinned 13 Dec 2026 by its reviewer after it was looked at in the arena preview: plates of dark cleft slate, each one clean face and half of them cleft once along a straight line (the layers in patches read as blotches), fine cracks between, claw marks, a spill of gold in the far left corner; slabs of paler bedrock with grass and edelweiss outside (the painted scree came out as smudges and is real stones now).
      hoardRock: [3640549088, 1810232520],
      // Kite Hill (Wind & Wings), re-pinned 13 Dec 2026 by its reviewer after it was looked at in the arena preview at 1x and 2x: one even, deep green lawn with only a breath of the tufts in it (at full strength they were a cobbled, gritty floor), daisies in drifts, and a great kite mown short into it with a clean edge (a diamond in four panels at two heights, its spars left standing, a tail with three bows); a deeper meadow in clumps outside.
      dryStone: [1490731450, 582681979],
      // Big Top (Big Top & Boardwalk), pinned 13 Dec 2026 after it was looked at in the arena preview at 1x and 2x: even tan sawdust, three rings painted on it in cream between thin navy lines, a navy star edged in gold in the middle one and the outline of a star in each end ring, a thin navy line round the floor and a small gold star in each corner; outside, a plum carpet woven in big diamonds with a gold thread and small gold stars.
      // Re-pinned the same day by its reviewer: the sawdust deepened to a warm caramel tan, 48 from an ivory die in Lab where the first stood 37.
      ringKerb: [329977174, 2590319387],
      // Seaside Fair (Big Top & Boardwalk), pinned 13 Dec 2026 after it was looked at in the arena preview at 1x and 2x: herringbone boards painted sea teal, a cream border with corner fans, a beach ball and two starfish in line; the pier's planks outside.
      // Re-pinned the same day by its reviewer: the four corner fans taken out, so the court is a border, a ball and two starfish and no more.
      pierRail: [1686063076, 660476249],
      // Speedway (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: even slate tarmac, a coral and white rumble strip round it with rounded corners, a thin white edge line, a chequered finish line across the middle, a start grid of open boxes toward it from each end and a broken line down the middle; mown grass in big squares outside.
      // Re-pinned 14 Dec 2026 by its reviewer, after a look at 1x and 2x: the kerb's coral made a paler salmon (it was 27 from the Red face in Lab, now 41), and the grid boxes and the middle line worn greyer than the edge line.
      tireBarrier: [2983034271, 3807262489],
      // Treehouse (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: honey boards laid ring inside ring and mitred at the corners, a forest-green band with a rope along its inner edge, the club's acorn in a double ring in the middle and an oak leaf toward each end; the oak's crown outside, leaves in three layers.
      plankRailing: [3596695702, 672053712],
      // Campsite (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: a dark plaid blanket, forest green crossed with navy, a thin cream and a thin gold thread through it, a stitched hem, a fringe at each end and a round navy patch in the middle with a cream pine tree; outside, moss with drifts of brown needles.
      logFence: [2269486595, 884332030],
      // Mini Golf (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: deep-green felt, a kerb of cream brick round it, a thin inlaid line, a panel of big diamonds in a second green with a line of stitching through each, a rubber tee mat at the near end and a worn dotted putting line curving to a target ring; crazy paving outside.
      brickKerb: [2799365895, 2101447243],
      // Bakery (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: a butcher block of dark walnut laid end grain up in square blocks, faintly chequered, a juice groove routed round it, a round slate pastry board in a brass ring with an ear of wheat etched on it, flour drifted in the corners; cream and sage checkered tiles outside.
      // Re-pinned the same day by the review: the chequer turned down from a clear step to a faint one (it read as a chessboard on a phone), and the flour tidied from drifts and wisps into one thin even dusting between the groove and the walls.
      glassCase: [138439251, 2595539231],
      // Bowling Alley (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: a deep plum carpet with a fine pile, set all over with small boomerangs, stars, triangles, rings and squiggles in muted teal, mustard and coral, a plain bound edge inside two thin lines, and a round of maple lane boards let into the middle in a ring of walnut and brass with a pin and a ball inlaid in it; outside, a deep teal carpet with a small mustard diamond and a dark cross turn about.
      // Re-pinned the same day by the review: the carpet turned from plum to a deep wine (beside the Skate Park's plum gray concrete the two floors looked alike at a glance), its coral shapes to a dusty rose further from the Red face, and the round of lane wood toned down a step.
      laneWood: [4194921385, 2238940059],
      // Construction Site (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: a deep graphite green slab with the sweeps of a trowel in it, the plan of a house chalked on it in fine blue line, steel mesh showing in three places along the edges and an ochre surveyor's mark at the middle; outside, compacted earth with tread prints and small stones.
      // (Re-pinned the same day by the review, after it was looked at again at 1x and 2x: the three squares of steel mesh are now thin rust bars over dark gray grit; they were broad bars over warm brown, and read as terracotta tiles.)
      blockFormwork: [2494664531, 3877859999],
      // Swimming Pool (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: a mosaic of small cobalt and navy tiles, forty across, a band of paler blue with a stepped wave round the edge and a sun of ochre and dull coral in a medallion in the middle; outside, square pavers of warm stone with a terracotta diamond where four meet.
      // Re-pinned by its review the same day: the wave band a step less pale and the field a step more even; the paving a deeper, warmer sandstone.
      poolCoping: [2671126498, 3839972329],
      // Arcade (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: a charcoal carpet drawn all over in thin lines of aqua, amber and pink, floor lamps round its edge, a dark metal plate in the middle with a ring of lamps and a stick with eight arrows; outside, ink blue carpet with wavy ribbons.
      cabinetRow: [2933366544, 3039387891],
      // Ice Rink (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: evening ice, a blue violet going through indigo to teal, scored with the pale arcs of skates, a seafoam circle with a snowflake in it and thin rose and seafoam lines under the ice; outside, dark mulberry rubber matting, studded and flecked.
      // (Re-pinned 14 Dec 2026 by its review, after a look at 1x and 2x: the ice went from a blue violet going to teal to an indigo navy going to ice blue, further from the Blue and Purple faces and from the Aquarium's teal. The ground did not change.)
      dasherBoard: [1390088404, 1542235440],
      // Train Station (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: slate blue paving brick laid in a herringbone, a dull gold band of studs inside a pale stone kerb, a round of dark slate in a brass ring in the middle with a steam engine on it in brass; mown grass with clover outside.
      // Re-pinned the same day by the review: the kerb's stone (the wall's cap color) a shade deeper, sandstone and no longer the palest thing on the board. The bricks, the studs and the engine are untouched.
      paintedIron: [3949466881, 131678727],
      // The Skate Park, pinned 14 Dec 2026 after it was looked at in the arena preview: poured concrete in a deep blue grey, two flow lines and a wheel painted on it; grass and slab paths outside.
      // Re-pinned the same day by the review: the concrete is tinted a deep plum grey (blue grey sat beside the Speedway and the Train Station as a third of the same), one flow line in place of two that crossed, a faded star and ring in two corners, the trowel's sweeps a shade fainter. The ground outside is untouched.
      quarterPipe: [145393781, 1744403239],
      // Aquarium (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: deep teal tiles seven across and fifteen down inside a border of darker stone and a thin steel line, a soft net of the tanks' light over them and a paler spill of it along the walls, and a compass in the middle whose ring is eight fish; dark blue carpet woven with bubbles outside.
      tankGlass: [807865753, 752719748],
      // The Hedge Maze (coin shop), pinned 14 Dec 2026 after it was looked at in the arena preview at 1x and 2x: terracotta setts laid in rings, a walking labyrinth drawn on them in lines of ochre setts, a mosaic compass sun in the middle; raked gravel outside.
      // Re-pinned the same day by its reviewer: the way through each ring of the labyrinth is twice as wide, so it shows from the game's camera, and the odd ochre sett is quieter.
      boxHedge: [3164648910, 1310966433],
      // The Sunken Galleon (Reef & Deep), pinned 24 Dec 2026 after it was looked at in the arena preview: the main deck of a wreck, six weathered planks across with staggered joints and nail heads, algae in patches and caustic light over them; rippled sand outside.
      barnacleHull: [1737034163, 3756207373],
      kelpRocks: [2997414069, 591750225],
      gearWall: [2624053977, 987656161],
      paperFence: [4118309625, 3314294184],
      railFence: [3830146775, 2332770866],
      manorStone: [2169829302, 2821513282],
      mineBeams: [1950697447, 1782463312],
      hitchRail: [2540698267, 1704551619],
      logWall: [2819380974, 645154857],
      slopeFence: [1081207463, 3675140790],
    };
    const fingerprint = (id: ThemedArenaId, tray: boolean) => {
      const t = ARENA_THEMES[id];
      const px = surfacePixels(
        t.structure,
        tray
          ? { a: t.floor.a, b: t.floor.b, accent: t.wall.cap }
          : { a: t.meadow, b: t.hill, accent: t.mountain ?? t.wall.cap },
        tray,
      );
      let h = 2166136261 >>> 0;
      for (let i = 0; i < px.length; i++) {
        h ^= px[i] & 255;
        h = Math.imul(h, 16777619) >>> 0;
      }
      return h;
    };
    const changed: string[] = [];
    for (const id of Object.keys(ARENA_THEMES) as ThemedArenaId[]) {
      const want = FINGERPRINT[ARENA_THEMES[id].structure];
      const floor = fingerprint(id, true);
      const ground = fingerprint(id, false);
      if (want[0] !== floor) changed.push(`${ARENA_THEMES[id].structure} floor (${floor})`);
      if (want[1] !== ground) changed.push(`${ARENA_THEMES[id].structure} ground (${ground})`);
    }
    assertEqual(
      changed.join(', '),
      '',
      'a surface is not the surface it was — re-pin the fingerprint if you meant it',
    );
    note(`${Object.keys(FINGERPRINT).length} structures match their pinned pixels, floor and ground`);
  });

  test('a floor still paints fast enough not to be seen', () => {
    /*
      A floor that takes a quarter of a second is a stall a player sees
      the first time an arena opens, and avoiding that stall is the whole
      reason textureCache.ts exists.

      Measured as the BEST of several runs, not the average. The first
      version of this test took a mean and failed on a machine that
      happened to be busy — 310ms for a floor that really costs 33ms —
      which is a test failing by weather rather than by regression. The
      minimum is the run least contaminated by whatever else was
      happening, so it tracks the real cost and cannot be pushed over the
      line by load. The ceiling is unchanged.
    */
    // Warms the JIT, not a cache — createTraySurface has none.
    for (let i = 0; i < 3; i++) trayFor('reef');
    let best = Infinity;
    for (let i = 0; i < 5; i++) {
      const start = Date.now();
      trayFor('reef');
      best = Math.min(best, Date.now() - start);
    }
    note(`the reef's floor — the slowest — paints in ${best}ms`);
    assert(best < 260, `a floor takes ${best}ms to paint`);
  });
});
