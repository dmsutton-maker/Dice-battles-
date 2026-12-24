import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert, suite, test } from './harness';
import { CLOCK_WRAP, MAX_SPEED, MAX_STRENGTH, SHIMMERS } from '../src/dice/shimmer';
import { DICE_SKINS } from '../src/game/diceSkins';

/*
  David, 24 Dec 2026: "for any new dice you create if there is a way to
  add moving graphics of any kind like you did for the fire or the fish."
  The ten dice of Seasons 9 to 13 shimmer on the dice itself (shimmer.ts),
  on top of the particles they already shed.
*/
const TEN = ['coral', 'jellyfish', 'clockwork', 'chalk', 'scarecrow', 'ghost', 'nugget', 'sheriff', 'knit', 'snowman'];

suite('season dice · they move on the dice', () => {
  test('every one of the ten has a shimmer, and it is a real dice', () => {
    for (const id of TEN) {
      assert(SHIMMERS[id] !== undefined, `${id} has no shimmer`);
      assert(DICE_SKINS.some((s) => s.id === id && s.pass), `${id} is not a pass dice`);
    }
  });

  test('slow and soft: nothing strobes, nothing is bright enough to hide a color', () => {
    for (const [id, s] of Object.entries(SHIMMERS)) {
      assert(s.speed > 0 && s.speed <= MAX_SPEED, `${id} runs at ${s.speed} cycles a second`);
      assert(s.strength > 0 && s.strength <= MAX_STRENGTH, `${id} adds ${s.strength} of light`);
      assert(Number.isInteger(Math.round(s.speed * CLOCK_WRAP * 1e6) / 1e6), `${id}'s speed does not divide the clock's wrap, so the wrap would jump`);
      assert(/^#[0-9a-f]{6}$/i.test(s.accent) && /^#[0-9a-f]{6}$/i.test(s.glow), `${id} has a bad color`);
      assert(s.reach > 0 && s.reach < 0.5, `${id}'s reach is ${s.reach}`);
    }
  });

  test('the dice drawing uses it, on the board clock', () => {
    const src = readFileSync(join(__dirname, '..', 'src', 'dice', 'DieMesh.tsx'), 'utf8');
    assert(src.includes('shimmeringMaterials('), 'DieMesh does not build shimmering materials');
    assert(src.includes('SHIMMER_TICK'), 'DieMesh does not run the shimmer clock');
    const shader = readFileSync(join(__dirname, '..', 'src', 'dice', 'shimmer.ts'), 'utf8');
    assert(!/\bpow\(/.test(shader), 'a power in the shader: write it as a product');
    assert(!/Math\.random|Date\.now/.test(shader), 'the shimmer must run on the board clock, not its own');
  });
});
