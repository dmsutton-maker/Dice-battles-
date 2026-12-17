/**
 * How long a die takes to paint, in node on this machine: its six sides
 * (what the table needs) and its shelf card. A phone is several times
 * slower. For scale, measured the same way: most dice 100-300 ms for six
 * sides, and Pizza, the slowest the game ships, about 1,000 ms.
 *
 *   cd /home/user/Dice-battles- && npx tsx <this file> gingerbread snowglobe pizza
 */
const REPO = process.env.REPO ?? '/home/user/Dice-battles-';

async function main(): Promise<void> {
  const { DICE_SKINS } = await import(`${REPO}/src/game/diceSkins.ts`);
  const { dieFacePixels } = await import(`${REPO}/src/dice/patterns.ts`);
  const { shellPreviewUri } = await import(`${REPO}/src/dice/preview.ts`);
  for (const id of process.argv.slice(2)) {
    const skin = DICE_SKINS.find((s: { id: string }) => s.id === id);
    if (!skin) throw new Error(`no skin "${id}"`);
    // Once to warm the lattices and sticker sheets every painter shares, then the measure.
    dieFacePixels(skin.pattern, skin.body, skin.ink ?? skin.body, 4);
    const t0 = performance.now();
    for (let f = 0; f < 6; f++) dieFacePixels(skin.pattern, skin.body, skin.ink ?? skin.body, f);
    const t1 = performance.now();
    shellPreviewUri(skin);
    const t2 = performance.now();
    console.log(`${id.padEnd(14)} six sides ${(t1 - t0).toFixed(0).padStart(5)} ms   shelf card ${(t2 - t1).toFixed(0).padStart(4)} ms`);
  }
}

main().catch((error) => {
  console.error(String(error instanceof Error ? error.message : error));
  process.exit(1);
});
