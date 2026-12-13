import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { MOAT } from '../src/game/obstacles';
import { fitCamera, menuCamera } from '../src/demo/cameraFit';
import { createDieEffect } from '../src/dice/dieEffect';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { DiceLotus, FLOWER_OUTER_PETALS, FLOWER_STRIPS, LEAN_FORE, LEAN_SIDE, PETAL_AFLOAT, PETAL_FLYING } from '../src/dice/diceLotus';
import {
  LOTUS_ATLAS,
  lotusAtlas,
  lotusAtlasesPaintedForTests,
  PETAL_HALF_WIDTH,
  petalAt,
  petalCover,
  petalHalfWidth,
  resetLotusAtlasForTests,
} from '../src/dice/lotusPetal';
import { paintLotusCard } from '../src/dice/paintLotus';
import { dieFacePixels, patternPixels, STICKER_FRACTION } from '../src/dice/patterns';
import { TUNING } from '../src/game/tuning';

/*
  The Lotus dice, the level 20 Free-row die of the season "Bamboo &
  Blossom" (docs/seasons-3-to-8.md). One file per die, so two dice built
  side by side never edit the same test file.
*/

const ID = 'lotus';
const T = TUNING.lotus;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;
const S = 64;
/** The floor of the board, from its middle to the inside of a wall. */
const HALF_W = TUNING.tray.innerWidth / 2;
const HALF_D = TUNING.tray.innerDepth / 2;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

function run(fx: DieEffect, dice: DieSample[], seconds: number, from = 0, each?: () => void): void {
  for (let t = from; t < from + seconds; t += FRAME) {
    fx.update(FRAME, t, dice, 1000);
    each?.();
  }
}

/** Drop die `i` from a height onto (x, z), one frame at a time, moving sideways at (vx, vz) as it comes. */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number, i = 0, vx = 0, vz = 0): void {
  const d = dice[i];
  d.x = x;
  d.z = z;
  d.vx = vx;
  d.vz = vz;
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
const labDistance = (a: string, b: string) => {
  const p = toLab(a);
  const q = toLab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/** The effect, as the scene builds it, and the lotus it really is. */
function build(dice: number, moat: { x: number; z: number } | null = null): DiceLotus {
  return createDieEffect('lotus', dice, moat as never) as DiceLotus;
}

suite('lotus dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assertEqual(skin.pattern, ID, 'the wrong pattern');
    assert(skin.pass === true, 'not a pass die');
    assertEqual(skin.price, undefined, 'for sale');
    assertEqual(skin.unlock, undefined, 'unlocked some other way');
    assert(PASS_SKINS.includes(skin), 'not listed with the pass dice');
    assert(!STORE_SKINS.includes(skin) && !LADDER_SKINS.includes(skin), 'on the shelf or the ladder');
  });

  test('no colour its painter or its petal mixes could be mistaken for a face', () => {
    /*
      screen.test.ts reads every hex between COLOR_PAINTERS and COLOR_IDS
      in patterns.ts. This painter lives in its own files, which that scan
      never opens, so the same rule (ΔLab over 12 from all six faces) is
      held here, on both of them.
    */
    const hexes = [
      ...new Set(
        ['src/dice/paintLotus.ts', 'src/dice/lotusPetal.ts'].flatMap((file) => readFileSync(file, 'utf8').match(/#[0-9a-f]{6}/g) ?? []),
      ),
    ];
    assert(hexes.length >= 12, `only ${hexes.length} colours found in the painter: the scan is broken`);
    let tightest = Infinity;
    let which = '';
    for (const hex of hexes) {
      for (const face of PRISONER_COLORS) {
        const d = labDistance(hex, face.hex);
        if (d < tightest) {
          tightest = d;
          which = `${hex} and the ${face.label} face`;
        }
        assert(d > 12, `the painter mixes ${hex}, only ΔLab ${d.toFixed(1)} from the ${face.label} face`);
      }
    }
    for (const face of PRISONER_COLORS) {
      assert(labDistance(skinById(ID).body, face.hex) > 28, `the shell is too near the ${face.label} face`);
    }
    note(`lotus dice: ${hexes.length} painted colours, the tightest ΔLab ${tightest.toFixed(1)} (${which})`);
  });

  test('the shelf card has a lotus in the middle, where the die has its colour', () => {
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
    paintLotusCard(card);
    assert(Math.abs(middle(card) - middle(shell)) > 12, 'the card paints nothing in the middle: a ring round nothing');
    // The gold of the seed pod is in the very middle of it: more red than blue, and bright.
    const i = (32 * 64 + 32) * 3;
    assert(card[i] > card[i + 2] + 40, 'there is no gold seed pod in the middle of the card');
  });
});

suite('lotus dice · the shell', () => {
  test('every side wears a lotus: a ring of gold stamens round its colour, and pale petals and a deeper ground round that', () => {
    const skin = skinById(ID);
    const r = STICKER_FRACTION * S;
    const lum = (px: number[], x: number, y: number) => {
      const i = (y * S + x) * 3;
      return 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    };
    for (let f = 0; f < 6; f++) {
      const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, f);
      // Round the sticker at the collar's radius: gold all the way, which is more red than blue by a wide margin.
      let gold = 0;
      const steps = 72;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const x = Math.round(31.5 + Math.cos(a) * (r + 2.6));
        const y = Math.round(31.5 + Math.sin(a) * (r + 2.6));
        const i = (y * S + x) * 3;
        if (px[i] - px[i + 2] > 55) gold++;
      }
      assert(gold >= steps * 0.9, `side ${f} has a ring of stamens for only ${((gold / steps) * 100).toFixed(0)}% of the way round`);
      // Outside the ring: pale petals on a deeper ground, so both are there and neither is all of it.
      let light = 0;
      let total = 0;
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          if (Math.hypot(x - 31.5, y - 31.5) < r + 5) continue;
          total++;
          if (lum(px, x, y) > 205) light++;
        }
      }
      const share = light / total;
      assert(share > 0.12 && share < 0.8, `side ${f} is ${(share * 100).toFixed(0)}% pale petal outside its ring: it is not petals on a deeper ground`);
    }
  });

  test('the petals run on over every edge: a pale petal that reaches the edge of one side is seen going on into the next', () => {
    /*
      A flower's edge petals reach over the edge onto the side next door,
      where they lie under or over that side's own, so the two sides are
      one design where they meet and not two flowers touching. Walk the
      four joins of the strip (the continuity suite walks all twelve
      edges for a step in colour): where a texel beside a join is the pale
      of a petal, the texel across it is pale too, nearly always.
    */
    const skin = skinById(ID);
    const faces = [0, 1, 2, 3, 4, 5].map((f) => dieFacePixels(skin.pattern as never, skin.body, skin.body, f));
    const lum = (px: number[], x: number, y: number) => {
      const i = (y * S + x) * 3;
      return 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    };
    // The strip's own joins: side k's last column meets side k+1's first.
    const order = [4, 0, 5, 1];
    let pale = 0;
    let goes = 0;
    for (let k = 0; k < 4; k++) {
      const a = faces[order[k]];
      const b = faces[order[(k + 1) % 4]];
      for (let y = 4; y < S - 4; y++) {
        const left = lum(a, S - 1, y);
        const right = lum(b, 0, y);
        if (left > 205) {
          pale++;
          if (right > 170) goes++;
        }
        if (right > 205) {
          pale++;
          if (left > 170) goes++;
        }
      }
    }
    assert(pale >= 40, `only ${pale} pale texels lie beside a join: petals do not reach the edges`);
    assert(goes / pale > 0.85, `only ${((goes / pale) * 100).toFixed(0)}% of the pale texels beside the joins go on across them`);
  });

  test('the petal is the same petal wherever it is drawn: the picture sheet, the shell and the card ask one outline', () => {
    // Half the width of the petal at its widest is the constant, and the outline is zero at both ends.
    let widest = 0;
    for (let t = 0; t <= 1; t += 0.01) widest = Math.max(widest, petalHalfWidth(t));
    assert(Math.abs(widest - PETAL_HALF_WIDTH) < 0.01, `the widest the petal gets is ${widest.toFixed(3)}, not ${PETAL_HALF_WIDTH}`);
    assertEqual(petalHalfWidth(0), 0, 'the petal has width at its heel');
    assertEqual(petalHalfWidth(1), 0, 'the petal has width at its tip');
    // Cover and colour agree about where the petal is.
    const px = [10, 10, 10];
    assert(petalAt(0, 0.4, 0.01, 0.5, px) > 0.9, 'the middle of the petal is not covered');
    assertEqual(petalAt(0.4, 0.4, 0.01, 0.5, [0, 0, 0]), 0, 'a point far off to one side is covered');
    assert(petalCover(0, 0.4, 0.01) > 0.9, 'cover and colour disagree');
    // The picture sheet holds the petal in its own place: opaque in the middle of it, clear at its corner.
    const sheet = lotusAtlas();
    const { petal } = LOTUS_ATLAS;
    const at = (x: number, y: number) => sheet[((petal.y + y) * LOTUS_ATLAS.width + petal.x + x) * 4 + 3];
    assert(at(24, 34) > 240, 'the picture has no petal in the middle of it');
    assertEqual(at(0, 0), 0, 'the picture has a petal in its corner');
  });

  test('the picture sheet is painted once for the whole run of the app, not once for each effect', () => {
    resetLotusAtlasForTests();
    const before = lotusAtlasesPaintedForTests();
    const a = build(2);
    const b = build(2);
    const c = build(1);
    assertEqual(lotusAtlasesPaintedForTests() - before, 1, 'building three effects painted the picture more than once');
    a.dispose();
    b.dispose();
    c.dispose();
  });
});

suite('lotus dice · petals off a rolling die', () => {
  test('petals come off a rolling die and nothing off one at rest from a standing start', () => {
    const fx = build(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    rolling[0].vx = 2;
    rolling[0].vy = -1;
    fx.thrown();
    run(fx, rolling, 0.6);
    assert(fx.showing(PETAL_FLYING) >= 2, `a tumbling die has shed ${fx.showing(PETAL_FLYING)} petals`);
    const still = build(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(still.showing(), 0, 'a die at rest from a standing start is shedding');
    assertEqual(still.flowers(), 0, 'a die at rest from a standing start has opened a flower');
    fx.dispose();
    still.dispose();
  });

  test('a slow die sheds fewer than a fast one', () => {
    const count = (speed: number) => {
      const fx = build(1);
      const d = die(0, 0, true);
      d.y = 1.2;
      d.vx = speed;
      fx.thrown();
      let total = 0;
      // Counted as they are made, not as they stand: the pool is smaller than a long run's worth.
      for (let t = 0; t < 4; t += FRAME) {
        const before = fx.showing();
        fx.update(FRAME, t, [d], 1000);
        total += Math.max(0, fx.showing() - before);
      }
      fx.dispose();
      return total;
    };
    assert(count(0.4) < count(3), 'a die at a crawl sheds as many petals as one at full speed');
  });

  test('the petals drift down and fade: none is left in the air a few seconds after the die has stopped', () => {
    const fx = build(1);
    const dice = [die(0, 0, true)];
    dice[0].y = 1.2;
    dice[0].vx = 2;
    fx.thrown();
    run(fx, dice, 1);
    dice[0].moving = false;
    dice[0].vx = 0;
    run(fx, dice, T.shedSeconds * 1.2 + 0.3, 1);
    assertEqual(fx.showing(PETAL_FLYING), 0, 'petals are still in the air');
    fx.dispose();
  });
});

suite('lotus dice · where it lands', () => {
  test('a flower opens beside the die, never under it, in from the walls, and no higher than half the die', () => {
    for (const where of [[0, 0], [-1.7, 1.1], [1.8, -1.2], [0, 1.9], [-1.9, -1.4]]) {
      const fx = build(1);
      const dice = [die(where[0], where[1])];
      fx.thrown();
      dropOnto(fx, dice, where[0], where[1]);
      dice[0].moving = false;
      assertEqual(fx.flowers(), 1, 'a die that lands does not open exactly one flower');
      const b = fx.blooms.find((o) => o.active)!;
      const away = Math.hypot(b.x - where[0], b.z - where[1]);
      assert(away > HALF * 1.5, `the flower opened ${away.toFixed(2)} from the die: under it`);
      assert(away < HALF * 4, `the flower opened ${away.toFixed(2)} from the die: not beside it`);
      assert(Math.abs(b.x) < HALF_W && Math.abs(b.z) < HALF_D, 'the flower opened outside the board');
      run(fx, dice, T.bloomOpen + 0.3);
      assert(fx.highestStrip(true) < HALF * 1.1, `the flower stands ${fx.highestStrip(true).toFixed(2)} high, higher than half the die`);
      fx.dispose();
    }
  });

  test('the flower opens: its outer petals stand up shut at the start, and lie out flat by the end of its time to open', () => {
    const fx = build(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    dice[0].moving = false;
    // The mean height and the mean reach from the flower's middle of its eight outer petals.
    const outer = () => {
      const b = fx.blooms.find((o) => o.active)!;
      const strips = fx.visibleStrips(true).filter((s) => {
        const within = (s.q - fx.petalStripCount() + FLOWER_STRIPS * fx.blooms.length) % FLOWER_STRIPS;
        return within >= 1 && within <= FLOWER_OUTER_PETALS;
      });
      assertEqual(strips.length, FLOWER_OUTER_PETALS, 'a flower does not have all its outer petals out');
      const height = strips.reduce((n, s) => n + s.y, 0) / strips.length;
      const reach = strips.reduce((n, s) => n + Math.hypot(s.x - b.x, s.z - b.z), 0) / strips.length;
      return { height, reach };
    };
    // The very frame it opens in: shut.
    const shut = outer();
    run(fx, dice, T.bloomOpen + 0.1);
    const open = outer();
    assert(shut.height > open.height * 1.6, `its outer petals are ${shut.height.toFixed(2)} high shut and ${open.height.toFixed(2)} open: it has not opened`);
    assert(open.reach > shut.reach * 1.5, `its outer petals reach ${shut.reach.toFixed(2)} shut and ${open.reach.toFixed(2)} open: it has not spread`);
    assert(fx.highestStrip(true) < 0.5, `an open flower is still ${fx.highestStrip(true).toFixed(2)} high`);
    fx.dispose();
  });

  test('it lies there and fades: gone once its time is up, and the buffer is left clear', () => {
    const fx = build(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    dice[0].moving = false;
    run(fx, dice, T.bloomOpen + T.bloomHold * 0.5);
    assertEqual(fx.flowers(), 1, 'the flower has gone before it has lain a while');
    assert(fx.visibleStrips().length >= 14, `only ${fx.visibleStrips().length} strips are drawn of a whole flower`);
    run(fx, dice, T.bloomOpen + T.bloomHold + T.bloomFade, T.bloomOpen);
    assertEqual(fx.flowers(), 0, 'the flower has not gone');
    assertEqual(fx.visibleStrips().length, 0, 'something is still drawn after the flower has gone');
    fx.dispose();
  });

  test('a die that slides on to rest somewhere else still ends with a flower beside it', () => {
    const fx = build(1);
    const dice = [die(-1.2, 0)];
    fx.thrown();
    dropOnto(fx, dice, -1.2, 0, 0, 3, 0);
    // It slides two units on while the first flower opens, and stops.
    for (let k = 0; k < 90; k++) {
      dice[0].x += 0.03;
      fx.update(FRAME, 0, dice, 1000);
    }
    dice[0].vx = 0;
    dice[0].moving = false;
    run(fx, dice, 0.1);
    const beside = fx.blooms.filter((b) => b.active && Math.hypot(b.x - dice[0].x, b.z - dice[0].z) < T.bloomKeep);
    assert(beside.length >= 1, 'no flower lies beside the die where it stopped');
    fx.dispose();
  });

  test('it never opens a flower over the pit, or under the other die', () => {
    const moat = { x: 0.4, z: 0.2 };
    for (const at of [[-0.5, 0.2], [0.4, 1.0], [0.4, -0.7], [1.3, 0.2]]) {
      const fx = build(2, moat);
      const dice = [die(at[0], at[1]), die(-2, 1.5)];
      fx.thrown();
      dropOnto(fx, dice, at[0], at[1]);
      dice[0].moving = false;
      for (const b of fx.blooms) {
        if (!b.active) continue;
        const over = Math.abs(b.x - moat.x) < MOAT.size / 2 + 0.2 && Math.abs(b.z - moat.z) < MOAT.size / 2 + 0.2;
        assert(!over, `a flower opened over the pit at (${b.x.toFixed(2)}, ${b.z.toFixed(2)}) beside a die at (${at})`);
        assert(Math.hypot(b.x - dice[1].x, b.z - dice[1].z) > HALF * 1.3, 'a flower opened under the other die');
      }
      fx.dispose();
    }
  });

  test('two flowers to a die at most, and the third hurries the first away', () => {
    const fx = build(1);
    const dice = [die(0, 0)];
    for (let n = 0; n < 4; n++) {
      fx.thrown();
      dropOnto(fx, dice, rand(n), rand(n + 9));
      dice[0].moving = false;
      run(fx, dice, 0.2);
      // Thrown again at once: what lay there is hurried out, so only the newest is a flower to speak of.
    }
    const standing = fx.blooms.filter((b) => b.active && b.age < b.life - 0.3);
    assert(standing.length <= T.blooms, `${standing.length} flowers stand for one die`);
    fx.dispose();
  });
});

/** A repeatable stand-in for a place on the floor. */
const rand = (n: number) => Math.sin(n * 12.9898) * 1.4;

suite('lotus dice · found in review, 13 Dec 2026', () => {
  test('a die that stops in a flower, its own or the other die\'s, is not left standing in it', () => {
    /*
      A flower opens clear of both dice as they stand at that moment. The
      other die can roll in afterwards and stop on it, and the die it
      belongs to can slide back into it: the petals then stood through the
      sides of the die. Whichever die it is, the flower is hurried out.
    */
    for (const who of [0, 1]) {
      for (let n = 0; n < 12; n++) {
        const fx = build(2);
        const dice = [die(0, 0), die(-2.4, 2.4)];
        fx.thrown();
        dropOnto(fx, dice, 0, 0);
        dice[0].moving = false;
        run(fx, dice, 0.4);
        const flower = fx.blooms.find((b) => b.active);
        assert(!!flower, 'no flower opened beside the die that landed');
        if (!flower) continue;
        // The die rolls in along the floor and stops in the flower.
        const d = dice[who];
        d.moving = true;
        d.x = flower.x + rand(n) * 0.15;
        d.z = flower.z + rand(n + 4) * 0.15;
        run(fx, dice, 0.15);
        d.moving = false;
        run(fx, dice, 0.4);
        for (const strip of fx.visibleStrips(true)) {
          const inside = Math.max(Math.abs(strip.x - d.x), Math.abs(strip.z - d.z)) < HALF;
          assert(!inside, `die ${who} came to rest in a flower and it was left lying under it`);
        }
        // Its own die still ends with a flower by its side.
        if (who === 0) assert(fx.blooms.some((f) => f.active && f.age < f.life - f.fade), 'the die that slid into its own flower has none beside it now');
        fx.dispose();
      }
    }
  });

  test('a flower lies clear of the die it opened beside: no petal of it reaches into the die', () => {
    let nearest = Infinity;
    for (let n = 0; n < 40; n++) {
      const fx = build(1);
      const dice = [die(0, 0)];
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      dice[0].moving = false;
      run(fx, dice, T.bloomOpen + 0.5);
      const geometry = (fx.group.children[0] as THREE.Mesh).geometry;
      const pos = geometry.attributes.position.array as Float32Array;
      const col = geometry.attributes.color.array as Float32Array;
      // The first strip of a flower is its shadow, which lies flat on the floor and may run under anything.
      const first = T.petals;
      for (let q = first; q < fx.petalStripCount(); q++) {
        if ((q - first) % FLOWER_STRIPS === 0 || col[q * 24 + 3] <= 0.01) continue;
        for (let v = 0; v < 6; v++) nearest = Math.min(nearest, Math.max(Math.abs(pos[(q * 6 + v) * 3]), Math.abs(pos[(q * 6 + v) * 3 + 2])));
      }
      fx.dispose();
    }
    assert(nearest > HALF, `a petal of the flower reaches ${(HALF - nearest).toFixed(2)} into the die it opened beside`);
  });

  test('two dice thrown hard never run out of petals: none is cut off in the air to make another', () => {
    let peak = 0;
    for (let n = 0; n < 30; n++) {
      const fx = build(2);
      const dice = [die(-0.6, 3), die(0.6, 3)];
      fx.thrown();
      const speed = 5 + (n % 4);
      for (let t = 0; t < 3; t += FRAME) {
        dice.forEach((d, i) => {
          if (t < 0.7) {
            d.moving = true;
            d.vz = -speed;
            d.vy = 3 - 9 * t;
            d.y = Math.max(HALF, HALF + 1.2 + 3 * t - 4.5 * t * t);
          } else if (t < 1.6 + i * 0.2) {
            const k = (t - 0.7) / (0.9 + i * 0.2);
            d.vz = -speed * (1 - k) * 0.8;
            d.vy = 0;
            d.y = HALF + Math.abs(Math.sin(k * 6)) * 0.25 * (1 - k);
          } else {
            d.moving = false;
            d.vx = d.vz = d.vy = 0;
            d.y = HALF;
          }
          d.z = Math.max(-3, d.z + d.vz * FRAME);
        });
        fx.update(FRAME, t, dice, 1000);
        peak = Math.max(peak, fx.showing());
      }
      fx.dispose();
    }
    note(`lotus dice: at most ${peak} of ${T.petals} petals out at once over 30 hard throws of two dice`);
    assert(peak < T.petals, `all ${T.petals} petals were out at once: the oldest is being cut off in the air`);
  });
});


suite('lotus dice · nothing over the top face', () => {
  test('once a die is down, nothing is drawn between the camera and its top', () => {
    /*
      Petals drift off and kicked up round a die all the way down, and
      for a while after it has stopped. None may be drawn where it would
      come between a camera standing over the board and the face on top
      of a die that is down: the camera leans away from +z by up to
      LEAN_FORE for each unit of height and to the side by up to
      LEAN_SIDE. A strip here is drawn only if its middle is a petal's
      reach from that line.
    */
    const fx = build(2);
    const dice = [die(-0.9, 0.3), die(0.9, -0.2)];
    let worst = Infinity;
    fx.thrown();
    for (let throwNo = 0; throwNo < 5; throwNo++) {
      fx.thrown();
      for (const d of dice) {
        d.moving = true;
        d.y = 1.6;
        d.vx = (throwNo - 2) * 1.2;
        d.vz = -1.5;
      }
      for (let k = 0; k < 40; k++) {
        for (const d of dice) {
          d.y = Math.max(HALF, d.y - 0.03);
          d.x += d.vx * FRAME * 0.2;
        }
        fx.update(FRAME, k * FRAME, dice, 1000);
      }
      for (const d of dice) {
        d.y = HALF;
        d.moving = false;
        d.vx = d.vz = 0;
      }
      for (let k = 0; k < 150; k++) {
        fx.update(FRAME, 0, dice, 1000);
        for (const strip of fx.visibleStrips()) {
          // A flower lies below half a die; only a drifting petal can be higher than the top of a die.
          if (strip.y < HALF * 2) continue;
          for (const d of dice) {
            const above = strip.y - HALF * 2;
            const dz = strip.z - d.z;
            const across = Math.max(0, Math.abs(strip.x - d.x) - above * LEAN_SIDE);
            const along = dz > 0 ? Math.max(0, dz - above * LEAN_FORE) : -dz;
            worst = Math.min(worst, Math.hypot(across, along) - HALF * 0.9);
          }
        }
      }
    }
    assert(worst > -0.01, `a petal was drawn ${(-worst).toFixed(2)} over the top face of a die that was down`);
    fx.dispose();
  });

  test('a flower is below the top of the die and beyond its sides, wherever the die lies', () => {
    const fx = build(2);
    const dice = [die(-0.9, 0.3), die(0.9, -0.2)];
    fx.thrown();
    dropOnto(fx, dice, -0.9, 0.3, 0);
    dropOnto(fx, dice, 0.9, -0.2, 1);
    for (const d of dice) d.moving = false;
    run(fx, dice, T.bloomOpen + 0.4);
    for (const strip of fx.visibleStrips(true)) {
      assert(strip.y < HALF * 1.1, 'a strip of a flower is drawn higher than half a die while flowers lie open');
      for (const d of dice) {
        const inside = Math.hypot(strip.x - d.x, strip.z - d.z) < HALF * 0.9 && strip.y > HALF + 0.02;
        assert(!inside, 'a strip is over the face on top of a die at rest');
      }
    }
    fx.dispose();
  });

  test('the camera leans no further than the effect allows for, on any screen', () => {
    /*
      The rule that hides a petal between the camera and a resting die's
      top is worked from two numbers in the effect: how far the camera's
      line of sight leans toward itself, and to either side, for each
      unit of height. The effect may not read the camera, so they are
      typed there. This holds them against cameraFit.ts: for a die lying
      anywhere on the board, on every shape of screen.
    */
    let fore = 0;
    let side = 0;
    let nearest = Infinity;
    for (const aspect of [393 / 852, 375 / 667, 820 / 1180, 1, 1180 / 820]) {
      for (const fit of [fitCamera, menuCamera]) {
        const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
        fit(camera, aspect);
        const up = camera.position.y - HALF * 2;
        for (const x of [-(HALF_W - HALF), 0, HALF_W - HALF]) {
          for (const z of [-(HALF_D - HALF), 0, HALF_D - HALF]) {
            fore = Math.max(fore, (camera.position.z - z) / up);
            nearest = Math.min(nearest, (camera.position.z - z) / up);
            side = Math.max(side, Math.abs(camera.position.x - x) / up);
          }
        }
      }
    }
    assert(nearest >= 0, 'the camera stands over the board, not beyond its near end: the rule takes every line of sight to lean away from +z');
    assert(fore <= LEAN_FORE, `the camera leans ${fore.toFixed(2)} toward itself at the far end of the board and the effect allows for ${LEAN_FORE}`);
    assert(side <= LEAN_SIDE, `the camera leans ${side.toFixed(2)} sideways at a wall and the effect allows for ${LEAN_SIDE}`);
  });
});

suite('lotus dice · the pit, and the cost', () => {
  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = build(1, { x: 1, z: -1 });
    fx.sank(0, 1, -1);
    assertEqual(fx.showing(PETAL_AFLOAT), T.farewell, 'a die that goes under leaves no farewell');
    const before = fx.showing();
    run(fx, [die(1, -1, true)], 1);
    assert(fx.showing() <= before, 'a sunk die is still shedding');
    assertEqual(fx.showing(PETAL_FLYING), 0, 'a sunk die throws petals into the air');
    // And a die that lands in it opens no flower.
    const landing = [die(1, -1)];
    dropOnto(fx, landing, 1, -1);
    assertEqual(fx.flowers(), 0, 'a sunk die has opened a flower');
    fx.fishedOut(0);
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    d.vx = 2;
    run(fx, [d], 0.8);
    assert(fx.showing(PETAL_FLYING) > 0, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the moat: only the ice does that');
    fx.dispose();
  });

  test('nothing the effect draws is ever over the pit: a petal that comes down on it is gone', () => {
    const moat = { x: 0, z: 0 };
    const fx = build(1, moat);
    const dice = [die(1.0, 0, true)];
    dice[0].y = 1.2;
    dice[0].vx = -1.5;
    fx.thrown();
    for (let k = 0; k < 240; k++) {
      dice[0].x -= 0.004;
      fx.update(FRAME, k * FRAME, dice, 1000);
      for (const strip of fx.visibleStrips()) {
        const over = Math.abs(strip.x - moat.x) < MOAT.size / 2 && Math.abs(strip.z - moat.z) < MOAT.size / 2 && strip.y < 0.06;
        assert(!over, 'a petal is lying on the pit');
      }
    }
    fx.dispose();
  });

  test('the strips never grow, whatever is asked of it', () => {
    const fx = build(2);
    const strips = fx.petalStripCount();
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, rand(n), rand(n + 3), 0, 1, 0);
      dropOnto(fx, dice, rand(n + 5), rand(n + 7), 1, -1, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.petalStripCount(), strips, 'the buffer is not the size it was built at');
    assert(fx.drifts.length === T.petals, 'the drifting petals grew');
    assert(fx.blooms.length === 2 * (T.blooms + 1), 'the flowers grew');
    assert(fx.flowers() <= 2 * T.blooms + 2, 'more flowers are out than there are places for them');
    fx.dispose();
  });

  test('one mesh, one material and one texture: a single draw call', () => {
    const fx = build(2);
    let meshes = 0;
    fx.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    assertEqual(meshes, 1, 'the effect draws with more than one mesh');
    fx.dispose();
  });

  test('it is built from the tuning numbers and the effect is looks only', () => {
    const source = readFileSync('src/dice/diceLotus.ts', 'utf8');
    const pure = readFileSync('src/dice/lotusPetal.ts', 'utf8');
    assert(!/import\s/.test(pure.replace(/^\s*\*.*$/gm, '')), 'lotusPetal.ts imports something: it is meant to be pure arithmetic');
    assert(!/audio|sound|Audio/.test(source.replace(/^\s*\/?\*.*$/gm, '')), 'the effect reaches for a sound');
    assert(/TUNING\.lotus/.test(source), 'the effect does not read its numbers from tuning.ts');
  });
});
