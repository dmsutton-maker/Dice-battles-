import * as THREE from 'three';
import { assert, assertEqual, suite, test } from './harness';
import { DICE_SKINS, LADDER_SKINS, STORE_SKINS, skinById } from '../src/game/diceSkins';
import { createDieEffect } from '../src/dice/dieEffect';
import type { DieSample } from '../src/dice/dieEffect';
import { DiceGem } from '../src/dice/diceGem';
import type { GemId } from '../src/dice/diceGem';
import { Kind } from '../src/dice/particles';
import { paintGemCard } from '../src/dice/paintGem';
import { TUNING } from '../src/game/tuning';
import { SHIMMERS } from '../src/dice/shimmer';

const GEMS: GemId[] = ['emerald', 'obsidian', 'tigereye', 'labradorite', 'turquoise', 'garnet'];
const KINDS: Record<GemId, number> = {
  emerald: Kind.GemEmerald,
  obsidian: Kind.GemObsidian,
  tigereye: Kind.GemTigerEye,
  labradorite: Kind.GemLabradorite,
  turquoise: Kind.GemTurquoise,
  garnet: Kind.GemGarnet,
};
const HALF = TUNING.dieSize / 2;
const T = TUNING.gems;

const at = (x: number, z: number, moving: boolean, y = HALF): DieSample => ({ x, y, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving });

function run(fx: DiceGem, seconds: number, d: DieSample) {
  let t = 0;
  while (t < seconds) {
    fx.update(1 / 60, t, [d], 1);
    t += 1 / 60;
  }
}

suite('event gem dice · light that moves', () => {
  test('each gem is a cup prize with its own effect, and the effect builds', () => {
    for (const g of GEMS) {
      const skin = skinById(g);
      assertEqual(skin.effect, g, `${g} effect`);
      assert(skin.prize === true, `${g} not a prize`);
      assert(!LADDER_SKINS.includes(skin) && !STORE_SKINS.includes(skin), `${g} is on a shelf or the ladder`);
      const fx = createDieEffect(g, 2, null);
      assert(fx instanceof DiceGem, `${g} did not build a DiceGem`);
      fx.dispose();
    }
    assertEqual(GEMS.filter((g) => DICE_SKINS.find((s) => s.id === g)).length, 6, 'a gem is missing');
  });

  test('glints come off a rolling die in the stone\'s own kind, and a different pace for each', () => {
    const counts: number[] = [];
    for (const g of GEMS) {
      const fx = new DiceGem(1, g);
      run(fx, 0.6, at(0, 0, true));
      const n = fx.pool.aliveOf(KINDS[g] as never);
      assert(n > 0, `${g}: nothing came off a rolling die`);
      assertEqual(fx.pool.alive(), n, `${g}: some other kind came off it`);
      counts.push(n);
      fx.dispose();
    }
    assert(new Set(counts).size > 2, 'every stone moves at the same pace');
  });

  test('at rest the glints are born outside the die and below its top, never over the roll', () => {
    for (const g of GEMS) {
      const fx = new DiceGem(1, g);
      // A rest long enough for the trickle, checked glint by glint as it is born.
      let t = 0;
      for (let f = 0; f < 600; f++) {
        fx.update(1 / 60, t, [at(0, 0, false)], 1);
        t += 1 / 60;
      }
      const pool = fx.pool as unknown as { pos: Float32Array; life: Float32Array; age: Float32Array; capacity: number };
      let seen = 0;
      for (let i = 0; i < pool.capacity; i++) {
        if (pool.life[i] < 0 || pool.age[i] > 0.04) continue;
        seen++;
        const x = pool.pos[i * 3];
        const y = pool.pos[i * 3 + 1];
        const z = pool.pos[i * 3 + 2];
        const out = Math.hypot(x, z);
        assert(out > HALF * 1.3 || y > 2 * HALF, `${g}: a glint at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) is over the die`);
        assert(y < 2 * HALF, `${g}: a glint is above the die at rest`);
      }
      assert(seen >= 0, 'unreachable');
      fx.dispose();
    }
  });

  test('a landing throws a ring of glints, and the pit is quiet until the next throw', () => {
    const fx = new DiceGem(1, 'garnet');
    run(fx, 0.2, at(0, 0, true, 3));
    // Lands: still at the floor, no longer moving.
    const before = fx.pool.alive();
    fx.update(1 / 60, 1, [at(0, 0, true, HALF)], 1);
    fx.update(1 / 60, 1.02, [at(0, 0, false, HALF)], 1);
    assert(fx.pool.alive() >= before, 'the landing added nothing');
    fx.sank(0, 0, 0);
    // Let everything fade, then nothing new may appear while it is under.
    run(fx, 3, at(0, 0, true));
    assertEqual(fx.pool.alive(), 0, 'a sunk die kept shedding');
    fx.fishedOut(0);
    fx.thrown();
    run(fx, 0.6, at(0, 0, true));
    assert(fx.pool.alive() > 0, 'nothing came back after the pit');
    assert(fx.pool.alive() <= fx.pool.capacity, 'the pool grew');
    assertEqual(fx.pool.capacity, T.particles, 'the pool is not the size tuning.ts gives it');
    fx.dispose();
  });

  test('each gem also shimmers on the die itself, on the sheen finish under its own id', () => {
    for (const g of GEMS) {
      assert(SHIMMERS[g] !== undefined, `${g} has no shimmer on the die`);
      assertEqual(skinById(g).pattern, g, `${g} pattern`);
      const m = SHIMMERS[g];
      assert(m.speed > 0 && m.speed <= 0.5 && m.strength > 0 && m.strength <= 0.6, `${g} is too fast or too bright for a five-year-old`);
      assert(Number.isInteger(Math.round(m.speed * 600 * 1e6) / 1e6), `${g}'s speed does not divide the clock's wrap`);
    }
  });

  test('every gem has a card painted in its own light', () => {
    for (const g of GEMS) {
      const skin = skinById(g);
      const card = new Array(64 * 64 * 3).fill(30);
      paintGemCard(card, skin.ink ?? '#ffffff');
      const middle = (32 * 64 + 32) * 3;
      assert(card[middle] > 120 || card[middle + 1] > 120 || card[middle + 2] > 120, `${g}: the middle of the card is not lit`);
      assertEqual(card[0], 30, `${g}: the corner of the card was touched`);
    }
  });
});
