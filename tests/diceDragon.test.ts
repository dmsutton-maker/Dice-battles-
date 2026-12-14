import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { DiceDragon, LEAN_FORE, LEAN_SIDE } from '../src/dice/diceDragon';
import { LEAN_FORE as RAINDROP_FORE, LEAN_SIDE as RAINDROP_SIDE } from '../src/dice/diceRaindrop';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { cubeNoise, dieFacePixels, dieFaceSampler, FACE_FRAMES, patternPixels, sheetToCube, STICKER_FRACTION } from '../src/dice/patterns';
import {
  DRAGON_ACROSS,
  dragonCorner,
  dragonLight,
  dragonRidgeAt,
  dragonScaleAt,
  dragonTeal,
  paintDragonCard,
} from '../src/dice/paintDragon';
import {
  DRAGON_RIPPLE,
  DRAGON_ROLL,
  DRAGON_TICK,
  DRAGON_TURN,
  dragonGlowTexture,
  dragonHueAt,
  dragonLanded,
  dragonRippleAt,
  dragonRippleFront,
  dragonRolling,
  glowingDragonMaterials,
} from '../src/dice/dragonGlow';
import { TUNING } from '../src/game/tuning';

/*
  The Dragon dice: the level 20 FREE die of the season "Shield & Scale"
  (docs/seasons-3-to-8.md), built 13 Dec 2026. One file per die, so two
  dice built side by side never edit the same test file.

  A dragon's hide of big overlapping scales, with a ridge of ivory
  plates down its back (paintDragon.ts); the scales shift between
  emerald and teal with the angle they are seen from, and one shimmer
  ripples over them from corner to corner where a die lands
  (dragonGlow.ts); two thin wisps of smoke trail behind a rolling die,
  and a smoke ring puffs out round the foot of one that lands
  (diceDragon.ts). Smoke, never fire.
*/

const ID = 'dragon';
const T = TUNING.dragon;
const H = 32;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

let clock = 1000;
/** Run the effect (if any) and the shell's clock together, as the board does. */
function run(fx: DieEffect | null, dice: DieSample[], seconds: number): void {
  for (let t = 0; t < seconds; t += FRAME) {
    fx?.update(FRAME, clock, dice, 1000);
    clock += FRAME;
    DRAGON_TICK(clock);
  }
}

/** Let everything on the shell die away. */
function calm(): void {
  run(null, [], Math.max(T.rippleSeconds, T.calmSeconds) + 0.2);
}

/** Drop die 0 from a height onto (x, z), one frame at a time. */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number, i = 0): void {
  const d = dice[i];
  d.x = x;
  d.z = z;
  d.moving = true;
  for (let y = 2.5; y > HALF; y -= 0.15) {
    d.y = y;
    d.vy = -8;
    fx.update(FRAME, clock, dice, 1000);
  }
  d.y = HALF;
  d.vy = 0;
  fx.update(FRAME, clock, dice, 1000);
}

/** Roll die `i` along the floor in a straight line for `seconds`. */
function rollAlong(fx: DieEffect, dice: DieSample[], i: number, vx: number, vz: number, seconds: number): void {
  const d = dice[i];
  d.moving = true;
  d.vx = vx;
  d.vz = vz;
  for (let t = 0; t < seconds; t += FRAME) {
    d.x += vx * FRAME;
    d.z += vz * FRAME;
    fx.update(FRAME, clock, dice, 1000);
    clock += FRAME;
  }
}

interface Speck { x: number; y: number; z: number; kind: number; slot: number }

/** Live particles, of one kind or of every kind, read straight out of the pool. */
function live(pool: ParticlePool, kind?: Kind): Speck[] {
  const p = pool as unknown as { capacity: number; life: Float32Array; kind: Uint8Array; pos: Float32Array };
  const out: Speck[] = [];
  for (let i = 0; i < p.capacity; i++) {
    if (p.life[i] >= 0 && (kind === undefined || p.kind[i] === kind)) {
      out.push({ x: p.pos[i * 3], y: p.pos[i * 3 + 1], z: p.pos[i * 3 + 2], kind: p.kind[i], slot: i });
    }
  }
  return out;
}

/** Anything sitting over the face on top of a die at rest at (x, z). */
function overTheTop(points: Speck[], x = 0, z = 0): number {
  return points.filter((p) => Math.hypot(p.x - x, p.z - z) < HALF * 0.9 && p.y > HALF + 0.02).length;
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
const labOf = (r: number, g: number, b: number) => toLab(`#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`);
const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The twelve edges of the die: a point on each, the way along it, and the way in from it on each of its two sides. */
const EDGES: { at: number[]; run: number[]; in1: number[]; in2: number[] }[] = [];
for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
  for (const sa of [-1, 1]) {
    for (const sb of [-1, 1]) {
      const at = [0, 0, 0];
      at[a] = sa * H;
      at[b] = sb * H;
      const run = [0, 0, 0];
      run[c] = 1;
      const in1 = [0, 0, 0];
      in1[a] = -sa;
      const in2 = [0, 0, 0];
      in2[b] = -sb;
      EDGES.push({ at, run, in1, in2 });
    }
  }
}

suite('dragon dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assertEqual(skin.body, '#1f4a3a', 'not the deep emerald of the plan');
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
    const hexes = [...new Set(readFileSync('src/dice/paintDragon.ts', 'utf8').match(/#[0-9a-f]{6}/g) ?? [])];
    assert(hexes.length >= 12, `only ${hexes.length} colours found in the painter: the scan is broken`);
    let tightest = Infinity;
    for (const hex of hexes) {
      for (const face of PRISONER_COLORS) {
        const d = apart(toLab(hex), toLab(face.hex));
        tightest = Math.min(tightest, d);
        assert(d > 12, `the painter mixes ${hex}, only ΔLab ${d.toFixed(1)} from the ${face.label} face`);
      }
    }
    note(`dragon dice: ${hexes.length} painted colours, the tightest ΔLab ${tightest.toFixed(1)} from a face`);
  });

  test('a Green sticker cannot be lost on the green hide: every texel round a sticker is far from the Green face', () => {
    /*
      The one face this die could swallow is Green. Not only the hexes
      written in the painter but every colour it MIXES from them, on
      every side, in the band a sticker's edge is read against.
    */
    const green = toLab(PRISONER_COLORS.find((c) => c.label === 'Green')!.hex);
    const rim = STICKER_FRACTION * 64;
    let tightest = Infinity;
    let tightestAnywhere = Infinity;
    for (let face = 0; face < 6; face++) {
      const px = dieFacePixels(ID as never, '#1f4a3a', '#1f4a3a', face);
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const d = Math.hypot(x + 0.5 - 32, y + 0.5 - 32);
          if (d < rim) continue;
          const i = (y * 64 + x) * 3;
          const off = apart(labOf(px[i], px[i + 1], px[i + 2]), green);
          tightestAnywhere = Math.min(tightestAnywhere, off);
          if (d < rim * 1.2) tightest = Math.min(tightest, off);
        }
      }
    }
    assert(tightest > 45, `the rim round a sticker comes within ΔLab ${tightest.toFixed(1)} of the Green face`);
    assert(tightestAnywhere > 22, `a texel of the hide comes within ΔLab ${tightestAnywhere.toFixed(1)} of the Green face`);
    note(`dragon dice: the hide's nearest texel to Green is ΔLab ${tightestAnywhere.toFixed(1)}; the rim round a sticker ${tightest.toFixed(1)}`);
  });

  test('the shelf card has the dragon in the middle: a green head, a pale eye, and smoke at its nose', () => {
    const skin = skinById(ID);
    const shell = patternPixels(skin.pattern as never, skin.body, skin.body);
    const card = shell.slice();
    paintDragonCard(card);
    const light = (px: number[], x: number, y: number) => {
      const i = (y * 64 + x) * 3;
      return 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    };
    let before = 0;
    let after = 0;
    for (let y = 22; y < 42; y++) for (let x = 22; x < 42; x++) {
      before += light(shell, x, y);
      after += light(card, x, y);
    }
    assert((after - before) / 400 > 40, 'the card paints nothing in the middle: a ring round nothing');
    // The eye is pale with a dark pupil; the head round it is green.
    const at = (x: number, y: number) => {
      const i = ((32 + y) * 64 + 32 + x) * 3;
      return [card[i], card[i + 1], card[i + 2]];
    };
    const pupil = at(2, -5);
    const white = at(-1, -6);
    const head = at(-4, 0);
    const smoke = at(14, -14);
    assert(pupil[0] + pupil[1] + pupil[2] < 200, 'the eye has no pupil');
    assert(white[0] > 200 && white[1] > 200 && white[2] > 190, 'the eye has no white');
    assert(head[1] > head[0] + 50 && head[1] > head[2] + 20, 'the head is not green');
    assert(Math.abs(smoke[0] - smoke[2]) < 25 && smoke[0] > 130, 'no puff of grey smoke at its nose');
    // Nothing on the card is red, orange or yellow: it breathes smoke, not fire.
    for (let i = 0; i < card.length; i += 3) {
      assert(!(card[i] > 170 && card[i + 2] < 110), 'something on the card is the colour of fire');
    }
    // The card is turned the right way up: its scales hang tip down, so
    // the pale lip of a scale has the dark seam BELOW it.
    let down = 0;
    let up = 0;
    for (let y = 1; y < 63; y++) for (let x = 0; x < 64; x++) {
      if (Math.hypot(x - 31.5, y - 31.5) < 27) continue;
      const here = light(card, x, y);
      if (here < 150) continue;
      if (light(card, x, y + 1) < here - 60) down++;
      if (light(card, x, y - 1) < here - 60) up++;
    }
    assert(down > up * 1.5, `the scales on the card hang tip up (${down} lips with the seam below, ${up} above)`);
  });
});

suite('dragon dice · the hide', () => {
  test('scales cover the whole die, three across a side, and every side is covered', () => {
    for (let face = 0; face < 6; face++) {
      const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
      let bare = 0;
      const scales = new Set<string>();
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const s = dragonScaleAt(at(x, y));
          if (!s.on) bare++;
          else scales.add(`${s.row}:${s.column}`);
        }
      }
      assertEqual(bare, 0, `side ${face}: texels no scale covers`);
      assert(scales.size >= 18 && scales.size <= 60, `side ${face}: ${scales.size} scales on it; a side is ${DRAGON_ACROSS} across and six rows`);
    }
    assertEqual(DRAGON_ACROSS, 3, 'not three scales across a side: more read as a texture, not as scales');
    // One row round the belt is twelve scales.
    const row = new Set<number>();
    for (let a = 0; a < 256; a++) row.add(dragonScaleAt(sheetToCube(a, 30)).column);
    assert(row.size === 12 || row.size === 24, `a line round the belt crosses ${row.size} columns of scales`);
  });

  test('a scale that hangs over an edge is one scale: the same scale, the same colour, on both sides of all twelve', () => {
    let checked = 0;
    let differ = 0;
    for (const e of EDGES) {
      for (let t = -31.6; t < 32; t += 0.37) {
        const P1 = e.at.map((v, k) => v + e.run[k] * t + e.in1[k] * 0.004);
        const P2 = e.at.map((v, k) => v + e.run[k] * t + e.in2[k] * 0.004);
        const a = { ...dragonScaleAt(P1) };
        const b = { ...dragonScaleAt(P2) };
        checked++;
        if (a.row !== b.row || a.column !== b.column) {
          differ++;
          continue;
        }
        assert(Math.abs(dragonTeal(a, cubeNoise) - dragonTeal(b, cubeNoise)) < 1e-9, 'one scale is two colours across an edge');
        assert(Math.abs(dragonCorner(a) - dragonCorner(b)) < 1e-9, 'one scale is in two places in the ripple across an edge');
        assert(Math.abs(a.edge - b.edge) < 0.05 && Math.abs(a.along - b.along) < 0.01, 'a scale is drawn differently on each side of an edge');
      }
    }
    // A point exactly on a seam between two scales may fall either way.
    assert(differ <= checked * 0.01, `${differ} of ${checked} points on the edges are on different scales on each side`);
  });

  test('on the diagonals of the top and bottom the scales meet as mirror images, and their colours agree', () => {
    for (const y of [H, -H]) {
      for (const sign of [1, -1]) {
        for (let r = 22; r < 32; r += 0.31) {
          // Either side of the diagonal x = sign * z, a hair off it.
          const P1 = [r + 0.003, y, sign * r];
          const P2 = [r, y, sign * (r + 0.003)];
          const a = { ...dragonScaleAt(P1) };
          const b = { ...dragonScaleAt(P2) };
          assertEqual(a.row, b.row, 'the rows do not meet on a diagonal of a cap');
          assert(Math.abs(a.edge - b.edge) < 0.05 && Math.abs(a.along - b.along) < 0.01, 'the scales are not mirrored on a diagonal of a cap');
          assert(Math.abs(dragonTeal(a, cubeNoise) - dragonTeal(b, cubeNoise)) < 1e-9, 'the two halves of a scale on a diagonal are two colours');
          assert(Math.abs(dragonCorner(a) - dragonCorner(b)) < 1e-9, 'the two halves of a scale on a diagonal ripple apart');
        }
      }
    }
  });

  test('the hide is emerald and teal: both are on the die, scale by scale, and none of it is a flat field', () => {
    const teals: number[] = [];
    const seen = new Set<string>();
    for (let face = 0; face < 6; face++) {
      const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
      for (let y = 0; y < 64; y += 2) {
        for (let x = 0; x < 64; x += 2) {
          const s = dragonScaleAt(at(x, y));
          const key = `${face}:${s.row}:${s.column}`;
          if (!s.on || seen.has(key)) continue;
          seen.add(key);
          teals.push(dragonTeal(s, cubeNoise));
        }
      }
    }
    const emerald = teals.filter((t) => t < 0.3).length / teals.length;
    const teal = teals.filter((t) => t > 0.7).length / teals.length;
    assert(emerald > 0.2, `only ${(emerald * 100).toFixed(0)}% of the scales are emerald`);
    assert(teal > 0.1, `only ${(teal * 100).toFixed(0)}% of the scales are teal`);
    assert(emerald > teal, 'more teal than emerald: the plan says a deep emerald die');
    // A scale is a raised thing: its keel and tip are lit, its seam is dark.
    let lit = 0;
    let dark = 0;
    const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const light = dragonLight(dragonScaleAt(at(x, y)));
      if (light > 0.7) lit++;
      if (light < 0.1) dark++;
    }
    assert(lit > 200 && dark > 400, `a side has ${lit} lit texels and ${dark} dark ones: the scales are flat`);
  });

  test('the ridge down its back is one line round the die, the same from both sides of it, and every side has plates', () => {
    // Down the two upright edges it runs: the same plate from each side.
    for (const corner of [1, -1]) {
      for (let y = -31; y < 32; y += 0.7) {
        for (const d of [0.5, 2, 4]) {
          const a = { ...dragonRidgeAt([corner * (H - d), y, corner * H])! };
          const b = { ...dragonRidgeAt([corner * H, y, corner * (H - d)])! };
          assert(Math.abs(a.off - b.off) < 1e-9 && Math.abs(a.along - b.along) < 1e-9 && Math.abs(a.edge - b.edge) < 1e-9, 'a plate is not the same on both sides of the edge it is folded over');
        }
      }
    }
    // Across the caps: the same on both sides of the diagonal.
    for (const y of [H, -H]) {
      for (let c = -30; c < 31; c += 0.9) {
        const a = { ...dragonRidgeAt([c + 2, y, c - 2])! };
        const b = { ...dragonRidgeAt([c - 2, y, c + 2])! };
        assert(Math.abs(a.along - b.along) < 1e-9 && Math.abs(a.edge - b.edge) < 1e-9, 'a plate is not the same on both sides of the diagonal it lies on');
      }
    }
    // The other two upright edges, and the middle of a side, have none.
    assertEqual(dragonRidgeAt([H, 3, -H + 1]), null, 'the ridge runs down a third edge');
    assertEqual(dragonRidgeAt([0, 5, H]), null, 'the ridge crosses the middle of a side');
    // At every corner the line turns, nothing is wide: three sides meet
    // there and no plate could be the same from all three.
    for (const corner of [1, -1]) {
      for (const y of [H - 0.3, -H + 0.3]) {
        const r = dragonRidgeAt([corner * (H - 1.5), y, corner * H])!;
        assert(r.edge < 0.5, 'a plate is wide at a corner of the die');
      }
    }
    // Every side shows ivory, outside its sticker's rim: 20 texels or more.
    const ivory = toLab('#dccf9f');
    const rim = STICKER_FRACTION * 64 * 1.24;
    for (let face = 0; face < 6; face++) {
      const px = dieFacePixels(ID as never, '#1f4a3a', '#1f4a3a', face);
      let plates = 0;
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        if (Math.hypot(x + 0.5 - 32, y + 0.5 - 32) < rim) continue;
        const i = (y * 64 + x) * 3;
        if (apart(labOf(px[i], px[i + 1], px[i + 2]), ivory) < 14) plates++;
      }
      assert(plates >= 20, `side ${face} shows only ${plates} texels of the ridge`);
    }
  });
});

suite('dragon dice · the shimmer on the shell', () => {
  test('the colour of a scale turns with the angle it is seen from, and each scale is a little off the next', () => {
    let low = Infinity;
    let high = -Infinity;
    for (let facing = 0; facing <= 1.0001; facing += 0.02) {
      const lean = dragonHueAt(facing, 0.5, 0);
      assert(lean >= -1 && lean <= 1, 'a scale leans past emerald or past teal');
      low = Math.min(low, lean);
      high = Math.max(high, lean);
    }
    assert(low < -0.9 && high > 0.9, `turning a side from edge on to face on takes a scale only from ${low.toFixed(2)} to ${high.toFixed(2)}`);
    assert(Math.abs(dragonHueAt(0.7, 0.2, 0) - dragonHueAt(0.7, 0.8, 0)) > 0.3, 'every scale of a side is the same colour: a painted wall, not a hide');
    assert(T.viewTurn > Math.PI && T.viewTurn < Math.PI * 2, 'the colours go round less than half a turn, or more than once, between edge on and face on');
    // Both ends of the swing are made from the paint and stay dark: at
    // its most emerald a mid scale is nowhere near the Green face.
    const mid = [0x1f, 0x65, 0x48].map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4);
    const back = (c: number) => Math.round(255 * (1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055));
    const emerald = [mid[0] * T.emeraldRed, mid[1] * T.emeraldGreen, mid[2] * T.emeraldBlue].map(back);
    const teal = [mid[0] * T.tealRed, mid[1] * T.tealGreen, mid[2] + mid[1] * T.tealBlue].map(back);
    const green = toLab(PRISONER_COLORS.find((c) => c.label === 'Green')!.hex);
    const blue = toLab(PRISONER_COLORS.find((c) => c.label === 'Blue')!.hex);
    assert(apart(labOf(emerald[0], emerald[1], emerald[2]), green) > 40, 'a scale at its most emerald is too near the Green face');
    assert(apart(labOf(teal[0], teal[1], teal[2]), blue) > 40 && apart(labOf(teal[0], teal[1], teal[2]), green) > 40, 'a scale at its most teal is too near a face');
    assert(emerald[2] < emerald[1] * 0.75 && teal[2] > teal[1] * 0.85, 'the two ends of the swing are not an emerald and a teal');
  });

  test('the ripple is one band that crosses the die once, from one corner to the opposite one', () => {
    assert(dragonRippleFront(1) < -T.rippleWidth, 'the ripple starts with the first corner already alight');
    assert(dragonRippleFront(0) > 1 + T.rippleWidth, 'the ripple ends with the last corner still alight');
    assertEqual(dragonRippleAt(0, 0.5), 0, 'the die is lit with no ripple running');
    assert(dragonRippleAt(1, 0.05) < 0.05 && dragonRippleAt(1e-6, 0.95) < 0.05, 'a corner is alight at the start or the end of the ripple');
    // It travels one way: the brightest place moves steadily across.
    let last = -1;
    for (let left = 0.95; left > 0.05; left -= 0.05) {
      let best = 0;
      let where = 0;
      for (let c = 0; c <= 1.0001; c += 0.01) {
        const b = dragonRippleAt(left, c);
        if (b > best) {
          best = b;
          where = c;
        }
      }
      assert(where >= last, 'the ripple runs backwards');
      last = where;
      // And it is a band, not the whole die: most of the die is dark.
      let alight = 0;
      for (let c = 0; c <= 1.0001; c += 0.01) if (dragonRippleAt(left, c) > 0.25) alight++;
      assert(alight < 34, `${alight}% of the die is alight at once: a flash, not a ripple`);
    }
    assert(T.rippleSeconds >= 0.5 && T.rippleSeconds <= 1.2, 'the ripple is too quick to see or too slow to be one shimmer');
    assert(T.rippleWash <= 0.2, 'the ripple lifts the whole of every scale it passes: a white band, not a shimmer');
  });

  test('the sheen drifts slowly at rest, quickens while a die rolls, and ripples once when it lands', () => {
    calm();
    assertEqual(DRAGON_ROLL.value, 0, 'the sheen races with nothing rolling');
    assertEqual(DRAGON_RIPPLE.value, 0, 'the scales ripple with nothing landing');
    // At rest: a slow drift, never still.
    const turn = (seconds: number, rolling: boolean) => {
      let total = 0;
      for (let t = 0; t < seconds; t += FRAME) {
        const before = DRAGON_TURN.value;
        if (rolling) dragonRolling();
        clock += FRAME;
        DRAGON_TICK(clock);
        total += (DRAGON_TURN.value - before + Math.PI * 2) % (Math.PI * 2);
        assert(DRAGON_TURN.value >= 0 && DRAGON_TURN.value < Math.PI * 2, 'the clock of the sheen runs away');
      }
      return total;
    };
    const resting = turn(2, false);
    assert(Math.abs(resting - 2 * T.restTurn) < 0.05, `two seconds at rest turned the sheen ${resting.toFixed(2)} radians`);
    assert(T.restTurn > 0.1 && T.restTurn < 1, 'a die at rest is dead still, or restless');
    const rollingTurn = turn(2, true);
    assertEqual(DRAGON_ROLL.value, 1, 'two seconds of rolling and the sheen has not quickened');
    assert(rollingTurn > resting * 5, 'the sheen is no quicker on a rolling die');
    // Not said: it slows by itself, so nothing can leave it racing.
    run(null, [], T.calmSeconds + 0.1);
    assertEqual(DRAGON_ROLL.value, 0, 'the sheen is still racing after the dice stopped');
    // Landing: set off at once, over in rippleSeconds, never below zero.
    dragonLanded();
    assertEqual(DRAGON_RIPPLE.value, 1, 'landing does not set the ripple off');
    run(null, [], T.rippleSeconds / 2);
    assert(DRAGON_RIPPLE.value > 0.3 && DRAGON_RIPPLE.value < 0.7, `half way through, the ripple is at ${DRAGON_RIPPLE.value.toFixed(2)}`);
    // A second die coming down only winds it back a little.
    dragonLanded(false);
    assert(DRAGON_RIPPLE.value >= T.rippleJoin && DRAGON_RIPPLE.value < 1, 'a second die landing started the ripple again from the first corner');
    run(null, [], T.rippleSeconds);
    assertEqual(DRAGON_RIPPLE.value, 0, 'the ripple never ends');
    // A jump in the clock (the board starting again after a menu) is no time at all.
    dragonLanded();
    clock += 500;
    DRAGON_TICK(clock);
    assert(DRAGON_RIPPLE.value > 0.8, 'a jump in the clock ate the ripple');
    calm();
  });

  test('three still has the hooks the shimmer is spliced into, and every side shares one clock', () => {
    const frag = THREE.ShaderLib.basic.fragmentShader;
    const vert = THREE.ShaderLib.basic.vertexShader;
    assert(frag.includes('#include <map_fragment>') && frag.includes('void main() {'), 'MeshBasicMaterial lost its map chunk');
    assert(vert.includes('#include <project_vertex>') && vert.includes('void main() {'), 'MeshBasicMaterial lost the chunk the view angle is read after');
    assert(/vec4 mvPosition/.test(THREE.ShaderChunk.project_vertex), 'three no longer works out mvPosition where the view angle is read');
    const materials = glowingDragonMaterials({}, '#1f4a3a');
    assertEqual(materials.length, 6, 'six sides');
    const compiled = materials.map((m) => {
      const shader = { uniforms: {} as Record<string, { value: unknown }>, fragmentShader: frag, vertexShader: vert };
      m.onBeforeCompile(shader as never, undefined as never);
      return shader;
    });
    for (const shader of compiled) {
      // How squarely the shell faces the eye is worked out per vertex and handed on.
      assert(/varying float vDragonFacing;/.test(shader.vertexShader) && /varying float vDragonFacing;/.test(shader.fragmentShader), 'the view angle is not handed from the vertex shader to the fragment shader');
      assert(/vDragonFacing = abs\(dot\(normalize\(normalMatrix \* normal\), normalize\(-mvPosition\.xyz\)\)\);/.test(shader.vertexShader), 'the view angle is not worked out');
      assert(shader.vertexShader.indexOf('#include <project_vertex>') < shader.vertexShader.indexOf('vDragonFacing ='), 'the view angle is read before mvPosition exists');
      assert(/uniform sampler2D uDragonMap;/.test(shader.fragmentShader) && /texture2D\(uDragonMap, vMapUv\)/.test(shader.fragmentShader), 'the scale map is not read');
      assert(/sin\(vDragonFacing \* [0-9.]+ \+ dm\.g \* [0-9.]+ \+ uDragonTurn\)/.test(shader.fragmentShader), 'the colour does not turn with the view, the scale and the clock');
      assert(/uniform float uDragonRipple;/.test(shader.fragmentShader) && /exp\(-off \* off\) \* step\(0\.0001, uDragonRipple\)/.test(shader.fragmentShader), 'the ripple does not reach the shader, or lights the die when none is running');
      const block = shader.fragmentShader.slice(shader.fragmentShader.indexOf('uDragonMap, vMapUv'), shader.fragmentShader.indexOf('#endif', shader.fragmentShader.indexOf('uDragonMap, vMapUv')));
      assert(!/pow\(/.test(block), 'a power in the shimmer: a power of nought is not the same on every phone');
      assert(!/NaN|undefined/.test(shader.fragmentShader), 'a number from tuning.ts did not make it into the shader');
      // What the ripple lifts a scale to is a pale mint: more green than blue than red, and never yellow.
      const mint = block.match(/vec3\(([0-9.]+), ([0-9.]+), ([0-9.]+)\), band \* /);
      if (!mint) throw new Error('the shader no longer says what colour the ripple is');
      const [r, g, b] = mint.slice(1).map(Number);
      assert(g > b && b > r && r > 0.4, `the ripple is ${r}, ${g}, ${b}: not a pale mint`);
    }
    assert(compiled[0].uniforms.uDragonTurn === compiled[4].uniforms.uDragonTurn, 'the sides turn separately');
    assert(compiled[0].uniforms.uDragonRipple === compiled[3].uniforms.uDragonRipple, 'the sides ripple separately');
    assert(compiled[0].uniforms.uDragonMap !== compiled[1].uniforms.uDragonMap, 'two sides share one map');
    assertEqual(new Set(materials.map((m) => m.customProgramCacheKey())).size, 1, 'the six sides do not share one shader program');
  });

  test('every side has a scale map: data, never averaged, one number a scale, and empty under the sticker and on the ridge', () => {
    for (let face = 0; face < 6; face++) {
      const t = dragonGlowTexture(face) as THREE.DataTexture;
      const img = t.image as { data: Uint8Array; width: number; height: number };
      assertEqual(img.width, 64, `side ${face} map width`);
      assertEqual(t.generateMipmaps, false, `side ${face}: the map has mipmaps`);
      assertEqual(t.colorSpace, THREE.NoColorSpace, `side ${face}: the map is treated as colour`);
      assert(dragonGlowTexture(face) === t, `side ${face}: the map is painted again every time it is asked for`);
      const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
      const F = FACE_FRAMES[face];
      const byScale = new Map<string, [number, number]>();
      let hide = 0;
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const i = (y * 64 + x) * 4;
          const P = at(x, y);
          const d = Math.hypot(P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2], P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2]);
          if (d < STICKER_FRACTION * 64 * 1.2) {
            assert(img.data[i + 2] === 0 && img.data[i + 3] === 0, `side ${face}: the shimmer reaches under the sticker or onto its rim`);
            continue;
          }
          const ridge = dragonRidgeAt(P);
          if (ridge && ridge.edge > 0.5) assert(img.data[i + 3] === 0, `side ${face}: the ivory ridge turns colour with the scales`);
          if (img.data[i + 3] > 0) hide++;
          const s = dragonScaleAt(P);
          const key = `${s.row}:${s.column}`;
          const seen = byScale.get(key);
          if (!seen) byScale.set(key, [img.data[i], img.data[i + 1]]);
          else assert(seen[0] === img.data[i] && seen[1] === img.data[i + 1], `side ${face}: a scale carries two different numbers, and would be two colours`);
        }
      }
      assert(hide > 800, `side ${face}: only ${hide} texels of the map are hide`);
    }
  });

  test('the die on the board is the one that shimmers, its map is warmed, and the shop card stays a still picture', () => {
    const mesh = readFileSync('src/dice/DieMesh.tsx', 'utf8');
    assert(/pattern === 'dragon'\) return glowingDragonMaterials\(/.test(mesh), 'the Dragon die does not shimmer');
    assert(/pattern === 'dragon' \? DRAGON_TICK/.test(mesh), 'nothing moves the sheen');
    assert(/useSceneryTick\(pattern === 'fish'/.test(mesh), 'the fish are no longer first in the chain of ticks');
    const warm = readFileSync('src/dice/warmPreviews.ts', 'utf8');
    assert(/dragonGlowJob\b/.test(warm), 'the scale map is not warmed with the rest');
    assert(/die:dragon-glow:/.test(warm), 'the scale map is not kept between launches with the rest');
    const preview = readFileSync('src/dice/preview.ts', 'utf8');
    assert(!/dragonGlow/.test(preview), 'the shop card has started shimmering');
    // The painter loads nothing of the game at all: patterns.ts hands it its tools.
    const painter = readFileSync('src/dice/paintDragon.ts', 'utf8');
    const imports = [...painter.matchAll(/^import (type )?.* from '([^']+)'/gm)];
    assert(imports.length >= 1 && imports.every((m) => m[1] === 'type '), 'paintDragon.ts imports something that is not only a type');
  });
});

suite('dragon dice · the effect', () => {
  test('a rolling die trails two thin wisps of smoke behind it, one each side of its path', () => {
    calm();
    const fx = new DiceDragon(1);
    const dice = [die(-3, 0, true)];
    fx.thrown();
    // Rolling along +x at a walking pace for half a second.
    rollAlong(fx, dice, 0, 4, 0, 0.5);
    const smoke = live(fx.pool);
    assert(smoke.length > 40, `a rolling die left only ${smoke.length} specks of smoke`);
    const d = dice[0];
    // All of it is BEHIND the die, and none of it over the die.
    for (const p of smoke) {
      assert(p.x < d.x - HALF * 0.9, 'smoke ahead of the die, or on it: a wisp trails behind');
    }
    // Two threads: the smoke is to one side of the path or the other, not along its middle.
    const left = smoke.filter((p) => p.z < -0.08).length;
    const right = smoke.filter((p) => p.z > 0.08).length;
    assert(left > smoke.length * 0.3 && right > smoke.length * 0.3, `the smoke is one trail, not two (${left} to one side, ${right} to the other, of ${smoke.length})`);
    // Thin: no speck strays far from its thread.
    for (const p of smoke) assert(Math.abs(Math.abs(p.z) - HALF * T.wispApart) < 0.3, 'a wisp is as wide as a cloud');
    // Even: laid by distance, so a thread has no gaps wider than a puff.
    // (Over the youngest stretch of it: further back the oldest puffs are already going out.)
    const xs = smoke.filter((p) => p.kind === Kind.DragonSmoke && p.z > 0 && p.x > d.x - 1.2).map((p) => p.x).sort((a, b) => a - b);
    assert(xs.length > 8, 'hardly any smoke in the youngest stretch of a wisp');
    for (let i = 1; i < xs.length; i++) assert(xs[i] - xs[i - 1] < T.wispSize * 1.6, 'a wisp is a string of beads: a gap wider than a puff');
    assert(DRAGON_ROLL.value >= 0, 'the shell was not told');
    fx.dispose();
  });

  test('a die turning on the spot still breathes; one at rest from a standing start sheds nothing; and it is smoke, never fire', () => {
    const fx = new DiceDragon(1);
    const spinning = [die(0, 0, true)];
    spinning[0].y = 1.2;
    fx.thrown();
    run(fx, spinning, 0.5);
    assert(live(fx.pool).length > 5, 'a tumbling die breathes nothing');
    // The shell is told a die is rolling, every frame one is.
    assert(DRAGON_ROLL.value > 0.9, 'the shell is not told a die is rolling');
    // Every speck is one of the two halves of a puff of smoke.
    for (const p of live(fx.pool)) {
      assert(p.kind === Kind.DragonSmoke || p.kind === Kind.DragonPuff, 'the Dragon dice shed something that is not their smoke');
    }
    const still = new DiceDragon(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    // Neither half of a puff glows, and neither is the colour of fire.
    const particles = readFileSync('src/dice/particles.ts', 'utf8');
    for (const kind of ['DragonSmoke', 'DragonPuff']) {
      const from = particles.indexOf(`k === Kind.${kind}`);
      const look = particles.slice(from, particles.indexOf('} else if', from));
      const glow = look.match(/glow = ([0-9.]+);/);
      assert(glow !== null && Number(glow[1]) <= 0.05, `${kind} glows: smoke covers`);
      const rgbs = [...look.matchAll(/([rgb]) = lerp\(([0-9.]+), ([0-9.]+), t\)/g)];
      assertEqual(rgbs.length, 3, `${kind}: its colour is no longer three plain ramps`);
      const [r, g, b] = rgbs.map((m) => Number(m[2]));
      assert(Math.abs(r - g) < 0.06 && Math.abs(g - b) < 0.06, `${kind} is coloured: smoke is grey`);
    }
    fx.dispose();
    still.dispose();
    calm();
  });

  test('where it lands: one smoke ring round its foot, evenly round, with the die in the hole, and the scales ripple', () => {
    calm();
    const fx = new DiceDragon(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    assertEqual(DRAGON_RIPPLE.value, 1, 'landing did not set the ripple off');
    const low = (kind: Kind) => live(fx.pool, kind).filter((p) => p.y < 0.2);
    const under = low(Kind.DragonSmoke);
    const crowns = low(Kind.DragonPuff);
    assertEqual(under.length, T.ringPuffs, 'the ring has the wrong number of puffs');
    assertEqual(crowns.length, T.ringPuffs, 'a puff of the ring has no crown');
    // Every underside of the ring is laid before any crown, so the
    // crowns run together into one pale ring.
    assert(Math.max(...under.map((p) => p.slot)) < Math.min(...crowns.map((p) => p.slot)), 'a dark underside is laid over a pale crown: the ring falls apart into balls');
    // Outside the foot of the die, all the way round, with no gap.
    const angles = under.map((p) => Math.atan2(p.z, p.x)).sort((a, b) => a - b);
    let widest = angles[0] + Math.PI * 2 - angles[angles.length - 1];
    for (let i = 1; i < angles.length; i++) widest = Math.max(widest, angles[i] - angles[i - 1]);
    assert(widest < ((Math.PI * 2) / T.ringPuffs) * 1.5, 'the ring has a gap in it');
    for (const p of [...under, ...crowns]) {
      // Further out than the corners of the die, whichever way it has come down.
      assert(Math.hypot(p.x, p.z) > HALF * Math.SQRT2, 'the ring starts under the die, or on it');
    }
    // Close enough to run together: the step from one puff to the next is under the size of a puff.
    assert(((Math.PI * 2 * HALF * T.ringStart) / T.ringPuffs) < T.ringSize * 0.6, 'the puffs of the ring are too far apart to be one ring');
    // It rolls outward as one ring: a quarter of a second on, every puff is further out, and all about as far.
    dice[0].moving = false;
    run(fx, dice, 0.25);
    const later = low(Kind.DragonSmoke).map((p) => Math.hypot(p.x, p.z));
    assert(Math.min(...later) > HALF * T.ringStart + 0.12, 'the ring does not roll outward');
    assert(Math.max(...later) - Math.min(...later) < 0.12, 'the ring breaks up: its puffs travel at different speeds');
    // Whatever was shed on the way down has a moment to clear; after it,
    // nothing may sit over the face that is the roll.
    run(fx, dice, 1.25);
    assertEqual(overTheTop(live(fx.pool)), 0, 'something is sitting over the face on top, which is the roll');
    assertEqual(live(fx.pool).length, 0, 'smoke is still hanging round a die a second and a half after it landed');
    fx.dispose();
    calm();
  });

  test('one ring and one ripple a die a throw: a bounce brings no more, and a second die only winds the ripple back', () => {
    calm();
    const fx = new DiceDragon(2);
    const dice = [die(-1.5, 0), die(1.5, 0, true)];
    // The second die is still in the air while the first comes down.
    dice[1].y = 2.5;
    fx.thrown();
    dropOnto(fx, dice, -1.5, 0, 0);
    const ring = () => live(fx.pool, Kind.DragonSmoke).filter((p) => p.y < 0.2).length;
    assertEqual(ring(), T.ringPuffs, 'the first die has no ring');
    // It bounces: up and down again.
    dice[0].y = HALF + 0.5;
    fx.update(FRAME, clock, dice, 1000);
    dice[0].y = HALF;
    fx.update(FRAME, clock, dice, 1000);
    assertEqual(ring(), T.ringPuffs, 'a bounce puffed a second ring');
    run(null, [], T.rippleSeconds * 0.5);
    const left = DRAGON_RIPPLE.value;
    dropOnto(fx, dice, 1.5, 0, 1);
    assert(DRAGON_RIPPLE.value < 1 && DRAGON_RIPPLE.value >= Math.min(left, T.rippleJoin), 'the second die started the ripple again');
    assertEqual(ring(), T.ringPuffs * 2, 'the second die has no ring of its own');
    fx.dispose();
    calm();
  });

  test('a die that is slid and never leaves the floor still has its ring, once, where it stops', () => {
    calm();
    const fx = new DiceDragon(1);
    const dice = [die(0, 0, true)];
    fx.thrown();
    rollAlong(fx, dice, 0, 3, 0, 0.3);
    assertEqual(DRAGON_RIPPLE.value, 0, 'a die sliding along the floor ripples before it stops');
    dice[0].moving = false;
    dice[0].vx = 0;
    fx.update(FRAME, clock, dice, 1000);
    assertEqual(DRAGON_RIPPLE.value, 1, 'a slid die has no ripple where it stops');
    const ringed = live(fx.pool, Kind.DragonSmoke).filter((p) => p.y < 0.2 && Math.abs(Math.hypot(p.x - dice[0].x, p.z - dice[0].z) - HALF * T.ringStart) < 0.06).length;
    assertEqual(ringed, T.ringPuffs, 'a slid die has no ring where it stops');
    fx.dispose();
    calm();
  });

  test('smoke from the other die never hangs between the camera and the roll of a die that has stopped', () => {
    /*
      The first die is at rest, showing its roll. The second flies low
      over it, trailing its wisps, which hang where they are left: for
      half a second they would lie across the face that is the roll.
      Whatever is in the camera's line to that face is gone in five
      frames (ParticlePool.clearOver, as the Raindrop dice do it).
    */
    calm();
    const fx = new DiceDragon(2);
    const dice = [die(0, 0), die(-2.5, 0.25, true)];
    dice[1].y = 1.5;
    fx.thrown();
    const between = () => live(fx.pool).filter((p) => {
      const over = p.y - HALF * 2;
      if (over <= 0) return false;
      const across = Math.max(0, Math.abs(p.x) - over * LEAN_SIDE);
      const along = p.z > 0 ? Math.max(0, p.z - over * LEAN_FORE) : -p.z;
      return Math.hypot(across, along) < HALF;
    }).length;
    let passed = 0;
    // The second die crosses over the first, a frame at a time.
    for (let t = 0; t < 0.6; t += FRAME) {
      rollAlong(fx, dice, 1, 6, 0, FRAME);
      passed = Math.max(passed, between());
    }
    assert(passed > 0, 'the test no longer flies smoke over the die at rest: it proves nothing');
    assert(live(fx.pool).length > 40, 'the die in the air trails no smoke');
    // It flies on; a tenth of a second later the face is clear, with the wisps still in the air elsewhere.
    rollAlong(fx, dice, 1, 6, 0, T.wispClear + 2 * FRAME);
    assertEqual(between(), 0, 'smoke from the other die is lying across the roll');
    assert(live(fx.pool).length > 20, 'all the smoke was cleared, not only what was over the roll');
    fx.dispose();
    calm();
  });

  test('the camera lean it keeps clear of is the one the raindrops keep clear of', () => {
    // tests/diceRaindrop.test.ts holds those two numbers against cameraFit.ts itself, on every shape of screen.
    assertEqual(LEAN_FORE, RAINDROP_FORE, 'the lean toward the camera is not the one diceRaindrop.ts holds against cameraFit.ts');
    assertEqual(LEAN_SIDE, RAINDROP_SIDE, 'the lean to the sides is not the one diceRaindrop.ts holds against cameraFit.ts');
  });

  test('in the moat it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceDragon(1);
    fx.sank(0, 1, -1);
    const farewell = live(fx.pool).length;
    assertEqual(farewell, T.sinkPuffs * 2, 'the wrong farewell as it goes under');
    const sunk = die(1, -1, true);
    sunk.y = 0.3;
    run(fx, [sunk], 0.2);
    assertEqual(live(fx.pool).length, farewell, 'a sunk die is still breathing smoke');
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, farewell, 'a die sinks twice');
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    run(fx, [d], 0.5);
    assert(live(fx.pool).length > farewell * 0 + 5, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the moat: only the ice does that');
    fx.dispose();
    calm();
  });

  test('the pool never grows, whatever is asked of it, and nothing is built that is not freed', () => {
    const fx = new DiceDragon(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      rollAlong(fx, dice, 0, 14, 0, 0.1);
      rollAlong(fx, dice, 1, 0, -14, 0.1);
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, T.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= T.particles, 'the pool grew');
    assert(T.particles <= 520, 'a bigger pool than any other pass die');
    // The fastest throw there is cannot ask for more smoke in a frame than the cap.
    assert(T.wispMostAFrame * 4 * 60 * T.wispSeconds < T.particles * 1.2, 'two dice at full speed would overrun the pool many times over');
    // An ordinary throw, both dice at half the fastest flick there is, fits the pool with a ring to spare: four
    // specks for every wispGap a die travels, each lasting wispSeconds, a crown a little less. (At the very
    // fastest flick the two dice ask for about 750: the pool then recycles the oldest, faded end of each wisp,
    // which only shortens it. Thinning the wisps to fit, wispGap 0.1, was tried and turned them into beads.)
    const asked = 2 * ((TUNING.throw.flickMaxSpeed / 2) / T.wispGap) * 4 * T.wispSeconds * 0.94 + T.ringPuffs * 2;
    assert(asked <= T.particles, `two dice at an ordinary speed ask for ${Math.round(asked)} specks of a pool of ${T.particles}: the ring of the first to land is eaten by the wisps of the second`);
    // The effect builds nothing but its pool.
    const source = readFileSync('src/dice/diceDragon.ts', 'utf8');
    assert(!/new THREE\.(?!Group)/.test(source), 'the effect builds something with three.js that dispose() does not free');
    fx.dispose();
    calm();
  });
});
