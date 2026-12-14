/*
  The two numbers tests/arenaShape.test.ts pins for a battlefield's floor
  ("nothing has quietly repainted a floor"), and how long the floor takes
  to paint.

    cd /home/user/Dice-battles- && npx tsx <this file> twinklemarket [more ids]

  Prints, per id, the line to paste into the FINGERPRINT table, keyed by
  the theme's STRUCTURE. Same hash, same inputs as the test.
*/
import { ARENA_THEMES, ThemedArenaId } from '/home/user/Dice-battles-/src/arena/themeData';
import { createGroundSurface, createTraySurface, surfacePixels } from '/home/user/Dice-battles-/src/arena/groundTexture';
import { TUNING } from '/home/user/Dice-battles-/src/game/tuning';

const { innerWidth, innerDepth, wallThickness } = TUNING.tray;

function fingerprint(id: ThemedArenaId, tray: boolean): number {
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
}

function best(run: () => void): number {
  for (let i = 0; i < 3; i++) run();
  let ms = Infinity;
  for (let i = 0; i < 5; i++) {
    const t0 = Date.now();
    run();
    ms = Math.min(ms, Date.now() - t0);
  }
  return ms;
}

for (const id of process.argv.slice(2) as ThemedArenaId[]) {
  const t = ARENA_THEMES[id];
  if (!t) {
    console.log(`${id}: no such theme in ARENA_THEMES`);
    process.exitCode = 1;
    continue;
  }
  console.log(`      ${t.structure}: [${fingerprint(id, true)}, ${fingerprint(id, false)}],   // ${id}`);
  const floor = best(() =>
    createTraySurface(t.structure, { a: t.floor.a, b: t.floor.b, accent: t.wall.cap }, [
      innerWidth + wallThickness * 2,
      innerDepth + wallThickness * 2,
    ]),
  );
  const ground = best(() =>
    createGroundSurface(t.structure, { a: t.meadow, b: t.hill, accent: t.mountain ?? t.wall.cap }, 4),
  );
  console.log(`      (floor paints in ${floor}ms, ground in ${ground}ms; the test's ceiling for a floor is 260ms, the slowest shipped is the reef)`);
}
