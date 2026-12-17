import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import {
  DiceKite, gustAt, LEAN_FORE, LEAN_SIDE, ribbonClothAt,
  RIBBON_AFLOAT, RIBBON_OFF, RIBBON_SETTLING, RIBBON_STREAMING,
} from '../src/dice/diceKite';
import { LEAN_FORE as BUTTERFLY_FORE, LEAN_SIDE as BUTTERFLY_SIDE } from '../src/dice/diceButterfly';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { dieFacePixels, FACE_FRAMES, patternPixels } from '../src/dice/patterns';
import { KITE_DOWN, KITE_UP, KITE_WIDE, kiteSpine, paintKiteCard } from '../src/dice/paintKite';
import { DIE_BLURBS } from '../src/game/itemBlurbs';
import { TUNING } from '../src/game/tuning';

/*
  The Kite dice, the level 12 Gold die of "Wind & Wings". One file per
  die, so two dice built side by side never edit the same test file.
*/

const ID = 'kite';
const T = TUNING.kite;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;
const JOINTS = T.ribbonJoints;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

function run(fx: DieEffect, dice: DieSample[], seconds: number, from = 0, each?: () => void): void {
  for (let t = from; t < from + seconds; t += FRAME) {
    fx.update(FRAME, t, dice, 1000);
    each?.();
  }
}

/** Roll die `i` along the floor (or through the air at `y`) for `seconds`, at `vx`, `vz`. */
function roll(fx: DieEffect, dice: DieSample[], i: number, seconds: number, vx: number, vz: number, y = HALF, each?: () => void): void {
  const d = dice[i];
  d.moving = true;
  d.vx = vx;
  d.vz = vz;
  d.y = y;
  for (let t = 0; t < seconds; t += FRAME) {
    d.x += vx * FRAME;
    d.z += vz * FRAME;
    fx.update(FRAME, t, dice, 1000);
    each?.();
  }
}

/** Drop die 0 from a height onto (x, z), one frame at a time, drifting the way it is thrown (away from the camera). */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number): void {
  const d = dice[0];
  d.moving = true;
  d.vx = 0;
  d.vz = -3;
  let at = z + 3 * FRAME * 17;
  for (let y = 2.5; y > HALF; y -= 0.15) {
    d.x = x;
    d.z = at;
    d.y = y;
    d.vy = -8;
    at -= 3 * FRAME;
    fx.update(FRAME, 0, dice, 1000);
  }
  d.z = z;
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

/** Every point of every ribbon that is being drawn, as [x, y, z]: read from the strips themselves, both edges. */
function drawn(fx: DiceKite): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const r of fx.ribbons) {
    if (r.mode === RIBBON_OFF || !r.mesh.visible) continue;
    for (let v = 0; v < JOINTS * 2; v++) {
      if (r.color.getW(v) <= 0.03) continue;
      out.push([r.position.getX(v), r.position.getY(v), r.position.getZ(v)]);
    }
  }
  return out;
}

/**
 * How many points come between the battle camera and the top face of a
 * die at rest at (cx, cz): higher than its top, and with a line of
 * sight (leaning by up to LEAN_FORE toward +z and LEAN_SIDE to either
 * side for each unit of height) that comes down on the face.
 */
function overTheTop(points: [number, number, number][], cx = 0, cz = 0): number {
  return points.filter(([x, y, z]) => {
    const above = y - TUNING.dieSize;
    if (above <= 0.02) return false;
    const dz = z - cz;
    const across = Math.max(0, Math.abs(x - cx) - above * LEAN_SIDE);
    const along = dz > 0 ? Math.max(0, dz - above * LEAN_FORE) : -dz;
    return Math.hypot(across, along) < HALF * 0.9;
  }).length;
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
const farFromFaces = (hex: string) =>
  Math.min(...PRISONER_COLORS.map((face) => {
    const a = toLab(hex);
    const b = toLab(face.hex);
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }));

suite('kite dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assertEqual(skin.pattern, ID, 'the wrong pattern');
    assert(skin.pass === true, 'not a pass die');
    assertEqual(skin.price, undefined, 'for sale');
    assert(PASS_SKINS.includes(skin), 'not listed with the pass dice');
    assert(!STORE_SKINS.includes(skin) && !LADDER_SKINS.includes(skin), 'on the shelf or the ladder');
    // The plan's kite-paper white read as a pale patchwork at phone size; the review of 13 Dec 2026 put the kites in a sky.
    assertEqual(skin.body, '#74b4e2', 'the shell is not the sky the kites fly in');
    assert(farFromFaces(skin.body) > 28, 'the shell is too near a face color');
  });

  test('its words are the plan\'s, and fit', () => {
    assertEqual(DIE_BLURBS[ID], 'Kite panels with fluttering ribbons.', 'the blurb is not the plan\'s');
    assert(DIE_BLURBS[ID].length <= 44, 'the blurb is too long for the preview');
  });

  test('no color its painter mixes, and no ribbon, could be mistaken for a face', () => {
    /*
      screen.test.ts reads every hex between COLOR_PAINTERS and COLOR_IDS
      in patterns.ts. This painter lives in its own file, which that scan
      never opens, so the same rule (ΔLab over 12 from all six faces) is
      held here; and the ribbons the effect flies are checked with it,
      since they are as big as a sticker.
    */
    let tightest = Infinity;
    for (const file of ['src/dice/paintKite.ts', 'src/dice/diceKite.ts']) {
      const hexes = [...new Set(readFileSync(file, 'utf8').match(/#[0-9a-f]{6}/g) ?? [])];
      assert(hexes.length >= 3, `only ${hexes.length} colors found in ${file}: the scan is broken`);
      for (const hex of hexes) {
        const d = farFromFaces(hex);
        tightest = Math.min(tightest, d);
        assert(d > 12, `${file} mixes ${hex}, only ΔLab ${d.toFixed(1)} from a face`);
      }
    }
    // The plan: "Check coral against Red and Orange when it is built." Held at the shell's own bar, not the detail's.
    assert(tightest > 28, `a kite color is only ΔLab ${tightest.toFixed(1)} from a face: the panels are as big as a sticker`);
    note(`kite dice: the tightest painted or ribbon color is ΔLab ${tightest.toFixed(1)} from a face`);
  });

  test('the shelf card has a kite in the middle, where the die has its color', () => {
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
    paintKiteCard(card);
    assert(Math.abs(middle(card) - middle(shell)) > 25, 'the card paints nothing in the middle: a ring round nothing');
    // And it leaves the corners of the card alone: those are the die's own.
    for (const at of [0, 63 * 3, 63 * 64 * 3, (63 * 64 + 63) * 3]) assertEqual(card[at], shell[at], 'the card painter reached a corner');
  });
});

suite('kite dice · the shell', () => {
  /** What a texel of a side is: 'sky', 'kite' (the teal or coral of a kite or a bow), or neither. */
  const kindOf = (r: number, g: number, b: number) => {
    if (b > r + 45 && b > g + 15) return 'sky';
    if ((r > 190 && r > b + 60 && g < 175) || (g > r + 50 && g > b && b > 110 && r < 120)) return 'kite';
    return 'other';
  };
  /** For each side: how much sky, and how much kite cloth in each of its four corners, outside the ring round the color. */
  const sides = () => {
    const skin = skinById(ID);
    return [0, 1, 2, 3, 4, 5].map((f) => {
      const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, f);
      let sky = 0;
      let outside = 0;
      const corners = [0, 0, 0, 0];
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        if (Math.hypot(x - 31.5, y - 31.5) < 25) continue;
        outside++;
        const i = (y * 64 + x) * 3;
        const kind = kindOf(px[i], px[i + 1], px[i + 2]);
        if (kind === 'sky') sky++;
        if (kind === 'kite') corners[(x < 32 ? 0 : 1) + (y < 32 ? 0 : 2)]++;
      }
      return { sky: sky / outside, corners };
    });
  };

  test('the die is a sky: blue is most of what shows round every color', () => {
    for (const [f, side] of sides().entries()) {
      assert(side.sky > 0.4, `side ${f} is only ${(side.sky * 100).toFixed(0)}% sky: the kites have nothing to fly in`);
    }
  });

  test('two whole kites on every side, in opposite corners, and a tail\'s bows in the other two', () => {
    for (const [f, side] of sides().entries()) {
      const c = side.corners;
      // Corners 0 and 3 are opposite, and so are 1 and 2.
      const kites = c[0] + c[3] > c[1] + c[2] ? [0, 3] : [1, 2];
      const bows = kites[0] === 0 ? [1, 2] : [0, 3];
      for (const k of kites) assert(c[k] > 35, `side ${f}: corner ${k} has ${c[k]} texels of kite cloth, not a whole kite`);
      for (const k of bows) assert(c[k] > 6, `side ${f}: corner ${k} is bare sky, with no bow of a tail in it`);
      for (const k of bows) assert(c[k] < c[kites[0]] * 0.6, `side ${f}: corner ${k} has as much cloth as a kite`);
    }
  });

  test('a kite is big enough to name: a quarter of a side wide and a third long, all on one side', () => {
    assert(KITE_WIDE * 2 >= 16, 'a kite is under a quarter of a side wide: a speck at the size of a die on a phone');
    assert(KITE_UP + KITE_DOWN >= 22, 'a kite is under a third of a side long');
    assert(KITE_DOWN > KITE_UP * 1.4, 'the sticks cross in the middle: a diamond, not a kite');
  });

  test('of the two sides that share an edge, exactly one flies a kite up to it', () => {
    for (let e = 0; e < 3; e++) {
      // An edge along `e` is shared by a side of each of the other two axes.
      const sharing = [0, 1, 2].filter((a) => a !== e);
      assertEqual(sharing.filter((a) => kiteSpine(a) === e).length, 1, `edges along axis ${e} have a kite on both sides or neither`);
    }
    for (let a = 0; a < 3; a++) assert(kiteSpine(a) !== a, 'a side flies its kites along its own normal');
  });
});

suite('kite dice · the ribbons', () => {
  test('three ribbons stream out behind a rolling die, and none off one at rest', () => {
    const fx = new DiceKite(1);
    const dice = [die(0, 2, false)];
    fx.thrown();
    roll(fx, dice, 0, 0.6, 0, -4, 1.4);
    assertEqual(fx.showing(RIBBON_STREAMING), T.ribbons, 'a tumbling die is not trailing its three ribbons');
    for (const r of fx.ribbons) {
      const p = r.points;
      const end = (JOINTS - 1) * 3;
      const length = Math.hypot(p[end] - p[0], p[end + 1] - p[1], p[end + 2] - p[2]);
      assert(length > T.ribbonLength * 0.7, `a ribbon is only ${length.toFixed(2)} long: it has not streamed out`);
      assert(length <= T.ribbonLength + 1e-3, 'a ribbon is longer than its cloth');
      // BEHIND it: the die is going toward -z, so the free end is on the +z side of the knot.
      assert(p[end + 2] > p[2] + T.ribbonLength * 0.6, 'a ribbon is not behind its die');
    }
    assertEqual(live(fx.pool).length, 0, 'dust in the air with nothing landed');

    const still = new DiceKite(2);
    run(still, [die(0, 0, false), die(2, 0, false)], 2);
    assertEqual(still.showing(), 0, 'a die at rest from a standing start has ribbons out');
    assertEqual(drawn(still).length, 0, 'a die at rest from a standing start is drawing ribbon');
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('the three are tied at one knot and fan out from it, the middle one longest', () => {
    const fx = new DiceKite(1);
    const dice = [die(0, 2, false)];
    fx.thrown();
    roll(fx, dice, 0, 0.6, 0, -4, 1.4);
    const [a, b, c] = fx.ribbons;
    const end = (JOINTS - 1) * 3;
    // The knots: within a sixth of a die of each other. Side by side across the back of the die they read as tentacles.
    assert(Math.abs(a.points[0] - c.points[0]) < TUNING.dieSize / 6, 'the ribbons are tied side by side across the die, not at one knot');
    // The free ends: spread wider than a die is.
    assert(Math.abs(a.points[end] - c.points[end]) > TUNING.dieSize * 0.6, 'the ribbons do not fan out');
    assert(a.points[end] < b.points[end] && b.points[end] < c.points[end] || a.points[end] > b.points[end] && b.points[end] > c.points[end], 'the middle ribbon is not between the other two');
    assert(b.link > a.link && b.link > c.link, 'the middle ribbon is not the longest');
    fx.dispose();
  });

  test('a die that bounces straight back off a wall has its ribbons behind it again within a quarter of a second', () => {
    const fx = new DiceKite(1);
    const dice = [die(0, 2, false)];
    fx.thrown();
    roll(fx, dice, 0, 0.5, 0, -4);
    // Dead straight back: the blend of a direction and its opposite never turns at all.
    roll(fx, dice, 0, 0.25, 0, 3);
    assert(fx.flyers[0].headZ > 0.9, `the heading has only come round to ${fx.flyers[0].headZ.toFixed(2)}: the ribbons are still tied in front of the die`);
    roll(fx, dice, 0, 0.5, 0, 3);
    const end = (JOINTS - 1) * 3;
    for (const r of fx.ribbons) {
      assert(r.points[2] < dice[0].z, 'a knot is in front of its die');
      assert(r.points[end + 2] < r.points[2] - r.link * 4, 'a ribbon has not streamed out behind its die after the bounce');
      for (let k = 0; k < r.points.length; k++) assert(Number.isFinite(r.points[k]), 'a ribbon point is not a number');
    }
    fx.dispose();
  });

  test('a ribbon flutters: its free end swings, its knot does not', () => {
    const fx = new DiceKite(1);
    const dice = [die(0, 3, false)];
    fx.thrown();
    roll(fx, dice, 0, 0.5, 0, -4, 1.4);
    const r = fx.ribbons[0];
    const tip = (JOINTS - 1) * 2;
    let least = Infinity;
    let most = -Infinity;
    let knot = 0;
    const knotAt = r.position.getX(0);
    roll(fx, dice, 0, 0.5, 0, -4, 1.4, () => {
      // Sideways to the way it is going (x), measured off the middle of the strip at its end.
      const x = (r.position.getX(tip) + r.position.getX(tip + 1)) / 2;
      least = Math.min(least, x);
      most = Math.max(most, x);
      knot = Math.max(knot, Math.abs(r.position.getX(0) - knotAt));
    });
    assert(most - least > T.flutter, `the free end only swings ${(most - least).toFixed(3)}: nobody would see it flutter`);
    assert(knot < T.ribbonWidth, 'the knot is thrown about as much as the free end');
    fx.dispose();
  });

  test('a gust where it lands, flat on the floor round the die, with its dust kept low', () => {
    const fx = new DiceKite(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0.5, -0.5);
    assertEqual(fx.gusts.filter((g) => g.on).length, 2, 'no gust where the die came down');
    assert(live(fx.pool, Kind.Gust).length >= T.gustDust * 0.8, 'no dust blown where the die came down');
    let highest = 0;
    let nearest = Infinity;
    run(fx, dice, T.gustSeconds * 0.5, 0, () => {
      for (const [x, y, z] of live(fx.pool, Kind.Gust)) {
        highest = Math.max(highest, y);
        nearest = Math.min(nearest, Math.hypot(x - 0.5, z + 0.5));
      }
    });
    assert(highest < HALF, `the dust rose to ${highest.toFixed(2)}: as high as the middle of a die`);
    assert(nearest > HALF * 1.1, 'dust was blown in under the die, not out from it');
    run(fx, dice, T.gustSeconds + 0.3);
    assertEqual(fx.gusts.filter((g) => g.on).length, 0, 'a gust never ends');
    fx.dispose();
  });

  test('no gust is laid over the pit', () => {
    const fx = new DiceKite(1, { x: 0.5, z: -0.5 });
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0.5, -0.5);
    assertEqual(fx.gusts.filter((g) => g.on).length, 0, 'a gust was laid on the pit');
    assertEqual(live(fx.pool).length, 0, 'dust was blown across the pit');
    fx.dispose();
  });

  test('where it comes to rest the ribbons are let go, and soon gone: nothing is ever over the top face', () => {
    const fx = new DiceKite(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    // It rolls on a little way, then stops.
    roll(fx, dice, 0, 0.3, 0, -2);
    const d = dice[0];
    d.moving = false;
    d.vx = d.vz = 0;
    fx.update(FRAME, 0, dice, 1000);
    assertEqual(fx.showing(RIBBON_SETTLING), T.ribbons, 'the ribbons were not let go where the die stopped');
    let worst = 0;
    let highest = 0;
    run(fx, dice, T.settleSeconds + 0.2, 0, () => {
      const points = drawn(fx);
      worst = Math.max(worst, overTheTop(points, d.x, d.z));
      for (const p of points) highest = Math.max(highest, p[1]);
    });
    assertEqual(worst, 0, 'ribbon is drawn between the camera and the face on top, which is the roll');
    assert(highest < TUNING.dieSize, 'a ribbon that was let go rose above the die');
    assertEqual(fx.showing(), 0, 'the ribbons are still there long after the die stopped');
    assertEqual(drawn(fx).length, 0, 'ribbon is still being drawn at rest');
    run(fx, dice, 1.5);
    assertEqual(overTheTop(live(fx.pool), d.x, d.z), 0, 'dust is sitting over the face on top');
    fx.dispose();
  });

  test('a die that drops straight down does not leave its ribbons standing over itself', () => {
    // The worst case for a towed ribbon: no travel on the flat at all, so all of it is above the die as it lands.
    const fx = new DiceKite(1);
    const dice = [die(0, 0)];
    fx.thrown();
    const d = dice[0];
    d.moving = true;
    for (let y = 3; y > HALF; y -= 0.12) {
      d.y = y;
      d.vy = -7;
      fx.update(FRAME, 0, dice, 1000);
    }
    d.y = HALF;
    d.vy = 0;
    let worst = 0;
    run(fx, dice, 0.4, 0, () => { worst = Math.max(worst, overTheTop(drawn(fx))); });
    assertEqual(worst, 0, 'ribbon stands between the camera and the top of the die it is tied to, once that die is down');
    d.moving = false;
    run(fx, dice, T.settleSeconds + 0.1, 0, () => { worst = Math.max(worst, overTheTop(drawn(fx))); });
    assertEqual(worst, 0, 'ribbon is over the top face as the die comes to rest');
    fx.dispose();
  });

  test('the OTHER die\'s ribbons, flying past, are never drawn over a die that has stopped', () => {
    const fx = new DiceKite(2);
    const dice = [die(0, 0, false), die(0, 3.5, false)];
    fx.thrown();
    // Die 1 is thrown from the camera's end, low over die 0, and on past it: its ribbons are dragged right across.
    let worst = 0;
    let seen = 0;
    roll(fx, dice, 1, 1.6, 0, -4, TUNING.dieSize + HALF + 0.1, () => {
      const points = drawn(fx);
      seen = Math.max(seen, points.length);
      worst = Math.max(worst, overTheTop(points, 0, 0));
    });
    assert(seen > JOINTS, 'the passing die had no ribbons out: the test proves nothing');
    assertEqual(worst, 0, 'the other die\'s ribbons were drawn over the face on top of a die at rest');
    assertEqual(fx.showing(RIBBON_STREAMING), T.ribbons, 'the die at rest has ribbons of its own out');
    fx.dispose();
  });

  test('the camera leans as the other dice say it does', () => {
    assertEqual(LEAN_FORE, BUTTERFLY_FORE, 'the lean toward the camera is not the one diceButterfly.ts holds against cameraFit.ts');
    assertEqual(LEAN_SIDE, BUTTERFLY_SIDE, 'the lean to the sides is not the one diceButterfly.ts holds against cameraFit.ts');
  });

  test('in the pit its ribbons are left lying and it has none, until the next throw', () => {
    const fx = new DiceKite(2);
    const dice = [die(1, -1, true), die(-2, 2, false)];
    fx.thrown();
    roll(fx, dice, 0, 0.3, 0, -3, 1);
    fx.sank(0, dice[0].x, dice[0].z);
    assertEqual(fx.ribbons.filter((r) => r.die === 0 && r.mode === RIBBON_AFLOAT).length, T.ribbons, 'the ribbons were not left where it went under');
    for (const r of fx.ribbons) {
      if (r.die !== 0) continue;
      for (let k = 0; k < JOINTS; k++) assert(r.points[k * 3 + 1] < 0.1, 'a ribbon left on the pit is up in the air');
    }
    assertEqual(live(fx.pool).length, 0, 'the farewell threw dust: on other boards the pit is lava, or a rabbit hole');
    // Still "moving" as it sinks: nothing new is tied to it.
    dice[0].y = -0.3;
    run(fx, dice, T.floatSeconds + 0.2);
    assertEqual(fx.showing(), 0, 'a sunk die has ribbons out');
    fx.sank(0, 1, -1);
    assertEqual(fx.showing(), 0, 'sinking twice left a second set of ribbons');
    fx.fishedOut(0);
    fx.thrown();
    dice[0].x = 0;
    dice[0].z = 2;
    roll(fx, dice, 0, 0.4, 0, -4, 1.2);
    assertEqual(fx.showing(RIBBON_STREAMING), T.ribbons, 'thrown again, it has no ribbons');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('nothing is made while the dice roll: the same strips, and a pool that never grows', () => {
    const fx = new DiceKite(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    const meshes = fx.group.children.length;
    const strips = fx.ribbons.map((r) => r.position.array);
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      roll(fx, dice, 1, 0.1, 2, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.ribbons.length, 2 * T.ribbons, 'not three ribbons to a die');
    assertEqual(fx.group.children.length, meshes, 'the effect added something to the scene after it was built');
    fx.ribbons.forEach((r, i) => assert(r.position.array === strips[i], 'a ribbon was given a new buffer'));
    assertEqual(fx.pool.capacity, T.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= T.particles, 'the pool grew');
    // Two dice landing at once at an ordinary throw fit in it with room to spare, and it is far under the budget.
    assert(T.gustDust * 2 <= T.particles, 'two gusts at once do not fit in the pool');
    assert(T.particles <= 520, 'the pool is over the budget for both dice together');
    fx.dispose();
  });

  test('a ribbon is a kite\'s tail: a narrow band with dark hems, two bows and a notched end; the gust has a pale stroke and a dark one', () => {
    assert(ribbonClothAt(0.2, 0.34).shade < ribbonClothAt(0.2, 0.45).shade - 0.3, 'a ribbon has no dark hem: on a pale floor its edge is lost');
    assertEqual(ribbonClothAt(0.2, 0.5).a, 1, 'the middle of a ribbon is cut away');
    assertEqual(ribbonClothAt(0.2, 0.1).a, 0, 'the ribbon fills its whole strip: a strap, with no room for a bow');
    assertEqual(ribbonClothAt(0.99, 0.5).a, 0, 'the end of a ribbon is not notched');
    assertEqual(ribbonClothAt(0.99, 0.34).a, 1, 'the notch takes the whole end');
    // Two bows, each wider than the ribbon either side of its knot and no wider than the ribbon AT the knot.
    let bows = 0;
    let wasBow = false;
    for (let along = 0.05; along < 0.9; along += 0.005) {
      const isBow = ribbonClothAt(along, 0.08).a === 1;
      if (isBow && !wasBow) bows++;
      wasBow = isBow;
    }
    assertEqual(bows, 4, 'a ribbon does not have two bows of two wings each tied in it');
    let pale = 0;
    let dark = 0;
    for (let r = 0.3; r < 1; r += 0.01) {
      for (let turn = -3.1; turn < 3.1; turn += 0.05) {
        const { rgb, a } = gustAt(r, turn);
        if (a < 0.4) continue;
        if (rgb[0] > 0.8) pale++;
        if (rgb[0] < 0.45) dark++;
      }
    }
    assert(pale > 100, 'the gust has no pale stroke: it is lost on a dark floor');
    assert(dark > 100, 'the gust has no dark stroke: it is lost on a pale floor');
    assert(gustAt(0.15, 1).a < 0.02, 'the gust is painted in its middle, under the die');
    assert(gustAt(0.99, 1).a < 0.1, 'the gust runs off the edge of its square');
  });
});
