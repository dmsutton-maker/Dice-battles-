/**
 * Run one or a few test files without the whole suite.
 *
 *   cd /home/user/Dice-battles- && npx tsx <this file> sugarSnow fire memory
 *
 * Each argument is a file name in tests/ without ".test.ts". The files
 * register their tests when imported (tests/harness.ts), exactly as
 * tests/run.ts does for all of them, and runAll() runs what registered.
 *
 * The working directory is set to the repository root: several suites
 * read source files by a path relative to it (readFileSync('src/...')).
 *
 * ORDER MATTERS for a few suites. fastStart measures painting from a cold
 * cache, so it must come before preview, textures, continuity, warmup and
 * memory, as it does in tests/run.ts. Give the names in tests/run.ts's
 * order (the playbook's command does) or run fastStart on its own.
 */
const REPO = process.env.REPO ?? '/home/user/Dice-battles-';

async function main(): Promise<void> {
  const names = process.argv.slice(2);
  if (names.length === 0) {
    console.error('usage: npx tsx run-tests.ts <name> [<name> ...]   e.g. sugarSnow fire');
    process.exit(2);
  }
  process.chdir(REPO);
  for (const name of names) await import(`${REPO}/tests/${name}.test.ts`);
  const { runAll } = await import(`${REPO}/tests/harness.ts`);
  process.exit(await runAll());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
