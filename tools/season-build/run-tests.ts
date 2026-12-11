/*
  Run a few test files without the whole suite.

    cd /home/user/Dice-battles- && npx tsx <this file> arenaShape hazards sugarSnow

  Each argument is the name of a file in tests/ without ".test.ts", or an
  absolute path to a test file anywhere (for trying one before it is
  moved into tests/). The
  files register their tests on import (tests/harness.ts), exactly as
  tests/run.ts does for all of them; runAll() then runs what was
  registered. Must be run from the repo root: the tests read source
  files by relative path.
*/
import { runAll } from '/home/user/Dice-battles-/tests/harness';

async function main(): Promise<void> {
  const names = process.argv.slice(2);
  if (names.length === 0) {
    console.log('usage: npx tsx run-tests.ts <name> [<name> ...]   e.g. arenaShape hazards');
    process.exit(2);
  }
  for (const name of names) {
    await import(name.startsWith('/') ? name : `/home/user/Dice-battles-/tests/${name}.test`);
  }
  process.exit(await runAll());
}

main();
