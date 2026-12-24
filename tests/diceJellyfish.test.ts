import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { DiceJellyfish } from '../src/dice/diceJellyfish';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { patternPixels } from '../src/dice/patterns';
import { paintJellyfishCard } from '../src/dice/paintJellyfish';
import { TUNING } from '../src/game/tuning';

/*
  The Jellyfish dice. One file per die, so two dice built side by side never
  edit the same test file.
*/

const ID = 'jellyfish';
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

function run(fx: DieEffect, dice: DieSample[], seconds: number, from = 0): void {
  for (let t = from; t < from + seconds; t += FRAME) fx.update(FRAME, t, dice, 1000);
}

/** Drop die 0 from a height onto (x, z), one frame at a time. */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number): void {
  const d = dice[0];
  d.x = x;
  d.z = z;
  d.moving = true;
  for (let y = 2.5; y > HALF; y -= 0.15) {
    d.y = y;
    d.vy = -8;
    fx.update(FRAME, 0, dice, 1000);
  }
  d.y = HALF;
  d.vy = 0;
  fx.update(FRAME, 0, dice, 1000);
}

/** Live particles as [x, y, z], of one kind or of every kind, read straight out of the pool. */
function live(pool: ParticlePool, kind?: Kind): [number, number, number][] {
  const p = pool as unknown as { capacity: number; life: Float32Array; kind: Uint8Array; pos: Float32Array };
  const out: [number, number, number][] = [];
  for (let i = 0; i < p.capacity; i++) {
    if (p.life[i] >= 0 && (kind === undefined || p.kind[i] === kind)) out.push([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]);
  }
  return out;
}

/** Anything sitting over the face on top of a die at rest at the origin. */
function overTheTop(points: [number, number, number][]): number {
  return points.filter(([x, y, z]) => Math.hypot(x, z) < HALF * 0.9 && y > HALF + 0.02).length;
}

const toLab = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.9505;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.089;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
};

suite('jellyfish dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assert(skin.pass === true, 'not a pass die');
    assertEqual(skin.price, undefined, 'for sale');
    assert(PASS_SKINS.includes(skin), 'not listed with the pass dice');
    assert(!STORE_SKINS.includes(skin) && !LADDER_SKINS.includes(skin), 'on the shelf or the ladder');
  });

  test('no colour its painter mixes could be mistaken for a face', () => {
    /*
      screen.test.ts reads every hex between COLOR_PAINTERS and COLOR_IDS
      in patterns.ts. This painter lives in its own file, which that scan
      never opens, so the same rule (ΔLab over 12 from all six faces) is
      held here.
    */
    const hexes = [...new Set(readFileSync('src/dice/paintJellyfish.ts', 'utf8').match(/#[0-9a-f]{6}/g) ?? [])];
    assert(hexes.length >= 3, `only ${hexes.length} colours found in the painter: the scan is broken`);
    let tightest = Infinity;
    for (const hex of hexes) {
      for (const face of PRISONER_COLORS) {
        const a = toLab(hex);
        const b = toLab(face.hex);
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        tightest = Math.min(tightest, d);
        assert(d > 12, `the painter mixes ${hex}, only ΔLab ${d.toFixed(1)} from the ${face.label} face`);
      }
    }
    note(`jellyfish dice: ${hexes.length} painted colours, the tightest ΔLab ${tightest.toFixed(1)} from a face`);
  });

  test('the shelf card has something in the middle, where the die has its colour', () => {
    const skin = skinById(ID);
    const middle = (px: number[]) => {
      let sum = 0;
      for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) {
        const i = (y * 64 + x) * 3;
        sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      }
      return sum / 256;
    };
    const shell = patternPixels(skin.pattern as never, skin.body, skin.body);
    const card = shell.slice();
    paintJellyfishCard(card);
    assert(Math.abs(middle(card) - middle(shell)) > 25, 'the card paints nothing in the middle: a ring round nothing');
  });
});

suite('jellyfish dice · the effect', () => {
  test('something comes off a rolling die and nothing off one at rest', () => {
    const fx = new DiceJellyfish(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    fx.thrown();
    run(fx, rolling, 0.5);
    assert(live(fx.pool, Kind.Plankton).length > 5, 'a tumbling die trails nothing');
    const still = new DiceJellyfish(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('a burst where it lands, and nothing over the top face once it rests', () => {
    const fx = new DiceJellyfish(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    assert(live(fx.pool, Kind.Plankton).length >= TUNING.jellyfish.moteCount * 0.8, 'nothing where the die came down');
    assert(live(fx.pool, Kind.JellyPulse).length >= 1, 'no pulse of light where it landed');
    dice[0].moving = false;
    // Whatever was shed on the way down has a moment to clear; after it,
    // nothing may sit over the face that is the roll.
    run(fx, dice, 1.5);
    assertEqual(overTheTop(live(fx.pool)), 0, 'something is sitting over the face on top, which is the roll');
    fx.dispose();
  });

  test('in the moat it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceJellyfish(1);
    fx.sank(0, 1, -1);
    // The farewell lives under a second; a die that is still shed would leave more.
    run(fx, [die(1, -1, true)], 1.2);
    assertEqual(live(fx.pool, Kind.Plankton).length, 0, 'a sunk die is still trailing');
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    run(fx, [d], 0.5);
    assert(live(fx.pool, Kind.Plankton).length > 0, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the moat: only the ice does that');
    fx.dispose();
  });

  test('the pool never grows, whatever is asked of it', () => {
    const fx = new DiceJellyfish(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, TUNING.jellyfish.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= TUNING.jellyfish.particles, 'the pool grew');
    fx.dispose();
  });
});
