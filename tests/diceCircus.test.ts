import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { DiceCircus, LEAN_FORE, LEAN_SIDE } from '../src/dice/diceCircus';
import { LEAN_FORE as BUTTERFLY_FORE, LEAN_SIDE as BUTTERFLY_SIDE } from '../src/dice/diceButterfly';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { dieFacePixels, FACE_FRAMES, patternPixels, STICKER_FRACTION } from '../src/dice/patterns';
import {
  CIRCUS_KNOB,
  CIRCUS_STAR,
  CIRCUS_STRIPES,
  circusPeakReach,
  circusStarAt,
  circusStars,
  circusStripeAt,
  paintCircusCard,
} from '../src/dice/paintCircus';
import { DIE_BLURBS } from '../src/game/itemBlurbs';
import { TUNING } from '../src/game/tuning';

/*
  The Big Top dice: the level 12 Gold die of the season "Big Top &
  Boardwalk" (docs/seasons-3-to-8.md), built 13 Dec 2026. One file per
  die, so two dice built side by side never edit the same test file.

  A circus tent: broad stripes of raspberry and cream fanning from a gold
  knob on one corner round to a second on the opposite corner, big gold
  stars on the raspberry, and a scalloped gold valance round every sticker
  (paintCircus.ts); a trail of confetti behind a rolling die and a
  confetti pop where one lands (diceCircus.ts).
*/

const ID = 'circus';
const BODY = '#f4ece0';
const T = TUNING.circus;
const H = 32;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;
const PAPERS: Kind[] = [Kind.ConfettiRose, Kind.ConfettiAqua, Kind.ConfettiSky];

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

let clock = 100;
function run(fx: DieEffect, dice: DieSample[], seconds: number): void {
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    fx.update(FRAME, clock, dice, 1000);
    clock += FRAME;
  }
}

/** Drop die `i` from a height onto (x, z), one frame at a time. */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number, i = 0): void {
  const d = dice[i];
  d.x = x;
  d.z = z;
  d.moving = true;
  for (let y = 2.5; y > HALF; y -= 0.15) {
    d.y = y;
    d.vy = -8;
    fx.update(FRAME, clock, dice, 1000);
    clock += FRAME;
  }
  d.y = HALF;
  d.vy = 0;
  fx.update(FRAME, clock, dice, 1000);
  clock += FRAME;
}

/** Move die `i` in a straight line, at height `d.y`, for `seconds`. */
function rollAlong(fx: DieEffect, dice: DieSample[], i: number, vx: number, vz: number, seconds: number): void {
  const d = dice[i];
  d.moving = true;
  d.vx = vx;
  d.vz = vz;
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    d.x += vx * FRAME;
    d.z += vz * FRAME;
    fx.update(FRAME, clock, dice, 1000);
    clock += FRAME;
  }
}

interface PoolView {
  capacity: number;
  life: Float32Array;
  age: Float32Array;
  kind: Uint8Array;
  pos: Float32Array;
  vel: Float32Array;
  color: Float32Array;
  s0: Float32Array;
  lift: Float32Array;
}
interface Piece { x: number; y: number; z: number; vx: number; vy: number; vz: number; kind: number; size: number; slot: number; pop: boolean }

/** Live confetti, read straight out of the pool. */
function live(pool: ParticlePool): Piece[] {
  const p = pool as unknown as PoolView;
  const out: Piece[] = [];
  for (let i = 0; i < p.capacity; i++) {
    if (p.life[i] < 0) continue;
    out.push({
      x: p.pos[i * 3], y: p.pos[i * 3 + 1], z: p.pos[i * 3 + 2],
      vx: p.vel[i * 3], vy: p.vel[i * 3 + 1], vz: p.vel[i * 3 + 2],
      kind: p.kind[i], size: p.s0[i], slot: i,
      // The pop is told from the trail by how hard it is pulled down.
      pop: p.lift[i] === Math.fround(-T.popFall),
    });
  }
  return out;
}

/** Anything sitting over the face on top of a die at rest at (x, z). */
function overTheTop(points: Piece[], x = 0, z = 0): number {
  return points.filter((p) => Math.hypot(p.x - x, p.z - z) < HALF * 0.9 && p.y > HALF + 0.02).length;
}

/** Anything in the camera's line to the top face of a die at rest at the origin, however the camera leans. */
function inTheLine(points: Piece[]): number {
  return points.filter((p) => {
    const over = p.y - HALF * 2;
    if (over <= 0) return false;
    const across = Math.max(0, Math.abs(p.x) - over * LEAN_SIDE);
    const along = p.z > 0 ? Math.max(0, p.z - over * LEAN_FORE) : -p.z;
    return Math.hypot(across, along) < HALF;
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
const labOf = (r: number, g: number, b: number) =>
  toLab(`#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`);
const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const nearestFace = (rgb: number[]) => {
  let best = { d: Infinity, label: '' };
  for (const face of PRISONER_COLORS) {
    const d = apart(labOf(rgb[0], rgb[1], rgb[2]), toLab(face.hex));
    if (d < best.d) best = { d, label: face.label };
  }
  return best;
};

/** What a painted texel is: the gold of a star, knob or valance; the raspberry; or the cream. */
const isGold = (r: number, g: number, b: number) => r > 120 && r > b + 55 && g > b + 25;
const isRaspberry = (r: number, g: number, b: number) => r > g + 45 && b > g + 15 && g < 120;
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The texel of side `face` at (u, v) from its middle, in the side's own frame. */
function texel(px: number[], u: number, v: number): [number, number, number] {
  const x = Math.max(0, Math.min(63, Math.floor(u + H)));
  const y = Math.max(0, Math.min(63, Math.floor(v + H)));
  const i = (y * 64 + x) * 3;
  return [px[i], px[i + 1], px[i + 2]];
}
const SIDES = [0, 1, 2, 3, 4, 5].map((f) => dieFacePixels(ID as never, BODY, BODY, f));
/** The point on the cube at (u, v) of a side. */
const onSide = (f: number, u: number, v: number) => [0, 1, 2].map((k) => FACE_FRAMES[f].n[k] * H + FACE_FRAMES[f].u[k] * u + FACE_FRAMES[f].v[k] * v);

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

suite('big top dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.name, 'Big Top', 'not the name in the plan');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assertEqual(skin.body, BODY, 'not the tent cream of the plan');
    assert(skin.pass === true, 'not a pass die');
    assertEqual(skin.price, undefined, 'for sale');
    assert(PASS_SKINS.includes(skin), 'not listed with the pass dice');
    assert(!STORE_SKINS.includes(skin) && !LADDER_SKINS.includes(skin), 'on the shelf or the ladder');
    assertEqual(DIE_BLURBS[ID], 'Circus stripes and a confetti pop.', 'not the blurb in the plan');
  });

  test('no color its painter mixes could be mistaken for a face: raspberry, cream and antique gold, and no red at all', () => {
    /*
      screen.test.ts reads every hex between COLOR_PAINTERS and COLOR_IDS
      in patterns.ts. This painter lives in its own file, which that scan
      never opens, so the same rule (ΔLab over 12 from all six faces) is
      held here, and held much harder: a circus is red, yellow and blue,
      which are three of the faces, so every color here keeps over 35
      from all six.
    */
    const hexes = [...new Set(readFileSync('src/dice/paintCircus.ts', 'utf8').match(/#[0-9a-f]{6}/g) ?? [])];
    assert(hexes.length >= 10, `only ${hexes.length} colors found in the painter: the scan is broken`);
    let tightest = Infinity;
    for (const hex of hexes) {
      for (const face of PRISONER_COLORS) {
        const d = apart(toLab(hex), toLab(face.hex));
        tightest = Math.min(tightest, d);
        assert(d > 35, `the painter mixes ${hex}, only ΔLab ${d.toFixed(1)} from the ${face.label} face`);
      }
      const n = parseInt(hex.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      // A red has next to no blue in it. The raspberry has a great deal, and is held off the Red face by the ΔLab above.
      assert(!(r > 150 && g < 110 && b < r * 0.5), `${hex} is a red: red and cream is the Red face, and Candy Cane`);
    }
    note(`big top dice: ${hexes.length} painted colors, the tightest ΔLab ${tightest.toFixed(1)} from a face`);
  });

  test('every texel it paints, mixed or not, keeps off all six faces', () => {
    let tightest = { d: Infinity, label: '' };
    for (const px of SIDES) {
      for (let i = 0; i < px.length; i += 3) {
        const near = nearestFace([px[i], px[i + 1], px[i + 2]]);
        if (near.d < tightest.d) tightest = near;
      }
    }
    assert(tightest.d > 30, `a texel of the shell comes within ΔLab ${tightest.d.toFixed(1)} of the ${tightest.label} face`);
    note(`big top dice: the nearest painted texel to a face is ΔLab ${tightest.d.toFixed(1)} from ${tightest.label}`);
  });

  test('the confetti is rose, aqua and sky, and each keeps off the faces for its whole life', () => {
    const pool = new ParticlePool(8);
    const view = pool as unknown as PoolView;
    for (const kind of PAPERS) pool.spawn(kind, 0, 1, 0, 0, 0, 0, 1, 0.1, 0.1, 0, 0);
    let tightest = Infinity;
    const seen: number[][] = [];
    for (let step = 0; step < 19; step++) {
      // The clock runs too: a piece flashes its pale back as it turns, and both sides are measured.
      pool.update(0.05, step * 0.137);
      for (let slot = 0; slot < 3; slot++) {
        const rgb = [view.color[slot * 4], view.color[slot * 4 + 1], view.color[slot * 4 + 2]].map((v) => v * 255);
        if (step === 3) seen.push(rgb);
        if (view.color[slot * 4 + 3] < 0.15) continue;
        const near = nearestFace(rgb);
        tightest = Math.min(tightest, near.d);
        assert(near.d > 28, `confetti ${slot} is only ΔLab ${near.d.toFixed(1)} from the ${near.label} face`);
      }
    }
    // Three different papers, not three of one.
    assert(apart(labOf(seen[0][0], seen[0][1], seen[0][2]), labOf(seen[1][0], seen[1][1], seen[1][2])) > 40, 'rose and aqua are one color');
    assert(apart(labOf(seen[1][0], seen[1][1], seen[1][2]), labOf(seen[2][0], seen[2][1], seen[2][2])) > 20, 'aqua and sky are one color');
    assert(apart(labOf(seen[0][0], seen[0][1], seen[0][2]), labOf(seen[2][0], seen[2][1], seen[2][2])) > 40, 'rose and sky are one color');
    // Paper, not light: it covers, so it shows on a pale floor.
    const glow = (pool as unknown as { glow: Float32Array }).glow;
    assert(glow[0] < 0.2 && glow[1] < 0.2 && glow[2] < 0.2, 'the confetti glows: on a pale floor it would wash out to white');
    pool.dispose();
    note(`big top dice: the confetti's tightest ΔLab from a face is ${tightest.toFixed(1)}`);
  });

  test('the shelf card has a gold star in a raspberry roundel in the middle, point up', () => {
    const skin = skinById(ID);
    const shell = patternPixels(skin.pattern as never, skin.body, skin.body);
    const card = shell.slice();
    paintCircusCard(card);
    const at = (x: number, y: number) => {
      const i = ((32 + y) * 64 + 32 + x) * 3;
      return [card[i], card[i + 1], card[i + 2]] as [number, number, number];
    };
    assert(isGold(...at(0, 0)), 'no gold in the middle of the card');
    // Row 0 is the TOP of a picture: the star's one tip is up there, and between its two feet is raspberry.
    assert(isGold(...at(0, -11)), 'the star has no tip at the top: it is upside down or missing');
    assert(isRaspberry(...at(0, 11)), 'the star has a tip at the bottom: it is upside down');
    assert(isRaspberry(...at(-15, -12)) && isRaspberry(...at(15, -12)), 'no raspberry roundel round the star');
    let gold = 0;
    for (let y = -20; y < 20; y++) for (let x = -20; x < 20; x++) if (Math.hypot(x, y) < 18 && isGold(...at(x, y))) gold++;
    assert(gold > 180 && gold < 520, `${gold} gold texels in the roundel: not one big star`);
    // Before the card painter, the middle was the bare cream plate: a ring round nothing.
    const i = (32 * 64 + 32) * 3;
    assert(luma(shell[i], shell[i + 1], shell[i + 2]) > 200, 'the plate under the sticker is not plain cream');
  });
});

suite('big top dice · the tent', () => {
  test('six raspberry stripes and six cream go round the die, and every side has five of them fanned across it', () => {
    assertEqual(CIRCUS_STRIPES, 6, 'not six stripes of each color');
    const all = new Set<number>();
    for (let f = 0; f < 6; f++) {
      const here = new Set<number>();
      let raspberry = 0;
      for (let v = -31.5; v < 32; v++) {
        for (let u = -31.5; u < 32; u++) {
          const s = circusStripeAt(onSide(f, u, v), FACE_FRAMES[f].n);
          here.add(s.panel);
          all.add(s.panel);
          if (s.raspberry) raspberry++;
        }
      }
      assertEqual(here.size, 5, `side ${f} shows ${here.size} stripes`);
      const share = raspberry / 4096;
      assert(share > 0.4 && share < 0.6, `side ${f} is ${(share * 100).toFixed(0)}% raspberry: one color has taken it over`);
    }
    assertEqual(all.size, 12, 'not twelve stripes in all');
  });

  test('broad stripes: outside the valance no stripe on any side is thinner than a sixth of the side', () => {
    // Along the ring just outside the valance, how long each run of one stripe is.
    const r = STICKER_FRACTION * 64 * 1.145 + 3.5;
    for (let f = 0; f < 6; f++) {
      const runs: number[] = [];
      let last = -1;
      let length = 0;
      const steps = 720;
      for (let k = 0; k <= steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const P = onSide(f, Math.cos(a) * r, Math.sin(a) * r);
        // The stripes gather to a point at the peak: that is the knob's corner, not a thin stripe.
        if (circusPeakReach(P) < 26) { last = -1; length = 0; continue; }
        const panel = circusStripeAt(P, FACE_FRAMES[f].n).panel;
        if (panel !== last) {
          if (last >= 0 && length > 0) runs.push(length);
          last = panel;
          length = 0;
        }
        length += (Math.PI * 2 * r) / steps;
      }
      const whole = runs.slice(1);
      assert(whole.length >= 2, `side ${f}: no whole stripe crosses the ring`);
      assert(Math.min(...whole) > 64 / 6, `side ${f}: a stripe only ${Math.min(...whole).toFixed(1)} texels wide`);
    }
  });

  test('a stripe turns every edge as one stripe: the same stripe, at the same place across it, on both sides of all twelve', () => {
    let checked = 0;
    for (const e of EDGES) {
      const n1 = e.in2.map((v) => -v);
      const n2 = e.in1.map((v) => -v);
      for (let t = -31.6; t < 32; t += 0.37) {
        const P1 = e.at.map((v, k) => v + e.run[k] * t + e.in1[k] * 0.004);
        const P2 = e.at.map((v, k) => v + e.run[k] * t + e.in2[k] * 0.004);
        // Right at a peak the stripes gather to a point, under the gold knob.
        if (circusPeakReach(P1) < CIRCUS_KNOB) continue;
        const a = circusStripeAt(P1, n1);
        const b = circusStripeAt(P2, n2);
        checked++;
        // On the very seam between two stripes the two sides may round either way: skip the hair's breadth.
        if (Math.min(a.across, 1 - a.across) < 0.002) continue;
        assertEqual(a.panel, b.panel, `a stripe breaks at an edge (${P1.map((v) => v.toFixed(1))})`);
        assert(Math.abs(a.across - b.across) < 0.01, 'a stripe is not at the same place across itself on both sides of an edge');
      }
    }
    assert(checked > 1700, 'the edges were not walked');
  });

  test('every corner of the die is a gold knob or the middle of a raspberry stripe', () => {
    let peaks = 0;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const corner = [sx * H, sy * H, sz * H];
      if (circusPeakReach(corner) < 1) {
        peaks++;
        continue;
      }
      const s = circusStripeAt(corner, [sx, 0, 0]);
      assert(s.raspberry, `the corner ${corner} is cream: a star has nowhere dark to sit`);
      assert(Math.abs(s.across - 0.5) < 0.01, `the corner ${corner} is not on the middle of its stripe`);
    }
    assertEqual(peaks, 2, 'not two peaks, on opposite corners');
    // And painted so: each side has one gold corner and three raspberry ones.
    for (let f = 0; f < 6; f++) {
      let gold = 0;
      let raspberry = 0;
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const px = texel(SIDES[f], su * 31.5, sv * 31.5);
        if (isGold(...px)) gold++;
        else if (isRaspberry(...px)) raspberry++;
      }
      assertEqual(gold, 1, `side ${f} has ${gold} corners under a gold knob`);
      assertEqual(raspberry, 3, `side ${f} has ${raspberry} raspberry corners`);
    }
    assert(CIRCUS_KNOB >= 8, 'the knob is too small to see on a phone');
  });

  test('twelve big gold stars, every one on the middle of a raspberry stripe, clear of the valance and of the knobs', () => {
    const stars = circusStars(FACE_FRAMES);
    assertEqual(stars.length, 12, 'not twelve stars');
    assert((CIRCUS_STAR * 2) / 64 >= 0.22, 'a star is under a fifth of a side across: specks on a phone');
    const valance = STICKER_FRACTION * 64 * 1.145 + 2.9;
    const spots: number[][] = [];
    for (const s of stars) {
      const P = onSide(s.face, s.u, s.v);
      const stripe = circusStripeAt(P, FACE_FRAMES[s.face].n);
      assert(stripe.raspberry && Math.abs(stripe.across - 0.5) < 0.02, `a star at ${P} is not on the middle of a raspberry stripe`);
      assert(stripe.seam > CIRCUS_STAR * 1.2, `a star at ${P} has only ${stripe.seam.toFixed(1)} texels of raspberry each side: its arms are on the cream`);
      assert(Math.hypot(s.u, s.v) - CIRCUS_STAR * 0.8 > valance, `a star at ${P} lies under the valance`);
      assert(circusPeakReach(P) > CIRCUS_KNOB + CIRCUS_STAR * 2, `a star at ${P} is crowding a knob`);
      // Over one edge at most: a star folded over a corner has nowhere to put its third quarter.
      const du = H - Math.abs(s.u);
      const dv = H - Math.abs(s.v);
      assert(!(du < CIRCUS_STAR * 0.9 && dv < CIRCUS_STAR * 0.9), `a star at ${P} is folded over a corner`);
      for (const q of spots) assert(Math.hypot(q[0] - P[0], q[1] - P[1], q[2] - P[2]) > CIRCUS_STAR * 2.2, 'two stars overlap');
      spots.push(P);
    }
    // Six whole in the far corners, six folded squarely over an edge.
    assertEqual(stars.filter((s) => Math.max(Math.abs(s.u), Math.abs(s.v)) === H).length, 6, 'not six stars folded over an edge');
    assertEqual(new Set(stars.filter((s) => s.kind === 0).map((s) => s.face)).size, 6, 'a side has no star of its own');
  });

  test('every side shows a whole star and two halves, in gold, and the six sides carry the same weight of gold', () => {
    const valance = STICKER_FRACTION * 64 * 1.145 + 2.9;
    const counts: number[] = [];
    for (let f = 0; f < 6; f++) {
      let gold = 0;
      for (let v = -31.5; v < 32; v++) {
        for (let u = -31.5; u < 32; u++) {
          if (Math.hypot(u, v) < valance + 1.5) continue;
          if (circusPeakReach(onSide(f, u, v)) < CIRCUS_KNOB + 4) continue;
          if (isGold(...texel(SIDES[f], u, v))) gold++;
        }
      }
      counts.push(gold);
      // A whole star of this size is about 95 texels of gold; two halves the same again.
      assert(gold > 120, `side ${f}: only ${gold} texels of star`);
    }
    assert(Math.min(...counts) > Math.max(...counts) * 0.7, `the stars are not shared evenly: ${counts}`);
    // The middle of every star is gold on the die as painted.
    for (const s of circusStars(FACE_FRAMES)) {
      const u = Math.max(-31, Math.min(31, s.u));
      const v = Math.max(-31, Math.min(31, s.v));
      assert(isGold(...texel(SIDES[s.face], u, v)), `no gold where the star of side ${s.face} should be (${s.u}, ${s.v})`);
    }
  });

  test('a star is a five-pointed star, cut like a medal: five tips, five notches, each arm lit on one side', () => {
    let tips = 0;
    let notches = 0;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      if (circusStarAt(Math.cos(a) * CIRCUS_STAR * 0.9, Math.sin(a) * CIRCUS_STAR * 0.9, CIRCUS_STAR).deep > 0) tips++;
      const b = a + Math.PI / 5;
      if (circusStarAt(Math.cos(b) * CIRCUS_STAR * 0.7, Math.sin(b) * CIRCUS_STAR * 0.7, CIRCUS_STAR).deep < 0) notches++;
    }
    assertEqual(tips, 5, 'not five tips');
    assertEqual(notches, 5, 'not five notches between them');
    assert(circusStarAt(0, 0, CIRCUS_STAR).deep > 1.5, 'the middle of the star is not inside it');
    assert(circusStarAt(3, 0.6, CIRCUS_STAR).lit !== circusStarAt(3, -0.6, CIRCUS_STAR).lit, 'the two sides of an arm are lit alike: a flat star');
  });

  test('round every sticker: plain cream under it, a gold band all the way round, and no raspberry against the color', () => {
    const ring = STICKER_FRACTION * 64;
    for (let f = 0; f < 6; f++) {
      for (let k = 0; k < 90; k++) {
        const a = (k / 90) * Math.PI * 2;
        const band = texel(SIDES[f], Math.cos(a) * ring * 1.1, Math.sin(a) * ring * 1.1);
        assert(isGold(...band), `side ${f}: the gold band is broken at ${(a * 57.3).toFixed(0)} degrees`);
        const rim = texel(SIDES[f], Math.cos(a) * ring * 1.01, Math.sin(a) * ring * 1.01);
        assert(luma(...rim) > 165 && !isRaspberry(...rim), `side ${f}: something dark lies against the sticker's edge`);
      }
      // Under the sticker: nothing. The design is round the color, not under it.
      let lo = 255;
      let hi = 0;
      for (let v = -14; v < 14; v++) for (let u = -14; u < 14; u++) {
        const l = luma(...texel(SIDES[f], u, v));
        lo = Math.min(lo, l);
        hi = Math.max(hi, l);
      }
      assert(hi - lo < 25 && lo > 200, `side ${f}: the plate under the sticker is not plain cream`);
    }
  });

  test('the valance has a scalloped fringe: its outer edge rises and falls twenty times round a sticker', () => {
    const ring = STICKER_FRACTION * 64;
    // On the side of a cream stripe the fringe is gold on cream: walk round at the height of the scallops' tips.
    let most = 0;
    for (let f = 0; f < 6; f++) {
      let flips = 0;
      let last = false;
      for (let k = 0; k <= 720; k++) {
        const a = (k / 720) * Math.PI * 2;
        const now = isGold(...texel(SIDES[f], Math.cos(a) * (ring * 1.145 + 2), Math.sin(a) * (ring * 1.145 + 2)));
        if (k > 0 && now !== last) flips++;
        last = now;
      }
      most = Math.max(most, flips);
      assert(flips >= 24, `side ${f}: the fringe is a plain band (${flips} changes round it)`);
    }
    assert(most <= 56, `the fringe is ragged: ${most} changes round one sticker`);
  });

  test('light is painted in: each stripe is fuller in the middle than at its seams, in both colors, on every side', () => {
    for (let f = 0; f < 6; f++) {
      const sums = { raspberryMid: 0, raspberryEdge: 0, creamMid: 0, creamEdge: 0 };
      const counts = { raspberryMid: 0, raspberryEdge: 0, creamMid: 0, creamEdge: 0 };
      const valance = STICKER_FRACTION * 64 * 1.145 + 5;
      for (let v = -31.5; v < 32; v++) {
        for (let u = -31.5; u < 32; u++) {
          if (Math.hypot(u, v) < valance) continue;
          const P = onSide(f, u, v);
          if (circusPeakReach(P) < CIRCUS_KNOB + 5) continue;
          const px = texel(SIDES[f], u, v);
          if (isGold(...px)) continue;
          const s = circusStripeAt(P, FACE_FRAMES[f].n);
          const mid = s.across > 0.3 && s.across < 0.6;
          const edge = s.across < 0.12 && s.seam > 1.5;
          const key = s.raspberry ? (mid ? 'raspberryMid' : edge ? 'raspberryEdge' : null) : mid ? 'creamMid' : edge ? 'creamEdge' : null;
          if (!key) continue;
          sums[key] += luma(...px);
          counts[key]++;
        }
      }
      const raspberry = sums.raspberryMid / counts.raspberryMid - sums.raspberryEdge / counts.raspberryEdge;
      const cream = sums.creamMid / counts.creamMid - sums.creamEdge / counts.creamEdge;
      assert(raspberry > 12, `side ${f}: the raspberry is flat (${raspberry.toFixed(1)} levels from middle to seam)`);
      assert(cream > 25, `side ${f}: the cream is flat (${cream.toFixed(1)} levels from middle to seam)`);
    }
  });
});

suite('big top dice · the effect', () => {
  test('a rolling die trails confetti behind it, in all three papers, and never ahead of it', () => {
    const fx = new DiceCircus(1);
    const dice = [die(0, 0, true)];
    dice[0].y = 1.2;
    fx.thrown();
    rollAlong(fx, dice, 0, 6, 0, 0.4);
    const pieces = live(fx.pool);
    assert(pieces.length > 15, `a die that has flown 2.4 units trails ${pieces.length} pieces`);
    for (const kind of PAPERS) assert(pieces.some((p) => p.kind === kind), 'one of the three papers is missing from the trail');
    assert(pieces.every((p) => PAPERS.includes(p.kind as Kind)), 'something that is not confetti came off it');
    assert(pieces.every((p) => p.x < dice[0].x - HALF * 0.9), 'confetti is ahead of the die, or on it');
    fx.dispose();
  });

  test('the trail is laid by distance: the same paper for the same way gone, slow or fast', () => {
    const count = (speed: number) => {
      const fx = new DiceCircus(1);
      const dice = [die(0, 0, true)];
      dice[0].y = 1.2;
      fx.thrown();
      const view = fx.pool as unknown as { spawn: (...a: unknown[]) => void };
      const spawn = view.spawn.bind(fx.pool);
      let n = 0;
      view.spawn = (...a: unknown[]) => { n++; spawn(...a); };
      rollAlong(fx, dice, 0, speed, 0, 2.4 / speed);
      fx.dispose();
      return n;
    };
    const slow = count(3);
    const fast = count(8);
    assert(fast > 20, `only ${fast} pieces over 2.4 units at a fast throw`);
    // The slow die is in the air longer, so it sheds a few more of the slow few a tumbling die sheds.
    assert(slow >= fast && slow < fast * 1.7, `the trail thins with speed: ${slow} pieces slow, ${fast} fast`);
  });

  test('a die tumbling on the spot still sheds a little; one at rest from a standing start sheds nothing', () => {
    const fx = new DiceCircus(1);
    const spinning = [die(0, 0, true)];
    fx.thrown();
    run(fx, spinning, 0.5);
    const some = live(fx.pool).length;
    assert(some >= 3 && some <= 12, `a die tumbling on the spot for half a second shed ${some} pieces`);
    // Down on the floor, none of its paper is as high as its top.
    assert(live(fx.pool).every((p) => p.y < HALF * 2), 'a die on the floor shed paper higher than its own top');
    const still = new DiceCircus(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('where it lands: a pop of confetti all round its foot, every piece outside the die and flying outward', () => {
    const fx = new DiceCircus(1);
    const dice = [die(0, 0)];
    fx.thrown();
    // Fall straight down: what little the trail sheds on the way is told from the pop by how hard it is pulled down.
    const view = fx.pool as unknown as { spawn: (...a: number[]) => void };
    const spawn = view.spawn.bind(fx.pool);
    const born: number[][] = [];
    view.spawn = (...a: number[]) => { born.push(a); spawn(...a); };
    dropOnto(fx, dice, 0, 0);
    const pop = born.filter((a) => a[10] === -T.popFall);
    assertEqual(pop.length, T.popCount, 'the wrong number of pieces in the pop');
    for (const kind of PAPERS) {
      const share = pop.filter((a) => a[0] === kind).length;
      assert(share >= T.popCount / 3 - 1, 'the pop is not dealt evenly between the three papers');
    }
    let up = 0;
    const eighths = new Set<number>();
    for (const [, x, y, z, vx, vy, vz] of pop) {
      const r = Math.hypot(x, z);
      assert(r >= HALF * T.popStart * 0.99, 'a piece of the pop starts inside the foot of the die');
      assert(y < HALF, 'a piece of the pop starts above the middle of the die');
      const outward = (vx * x + vz * z) / r;
      const sideways = Math.abs((vx * -z + vz * x) / r);
      assert(outward > 1 && outward > sideways * 2.5, 'a piece of the pop is not thrown outward');
      if (vy > 1.5) up++;
      eighths.add(Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8) % 8);
    }
    assert(up > T.popCount * 0.5, 'the pop does not go up: it is a ring on the floor');
    assertEqual(eighths.size, 8, 'the pop is not all round the die');
    // It goes up, most of the height of the die and never over its top, and comes down again: nothing is left a
    // second and a half on.
    let highest = 0;
    for (let t = 0; t < 0.5; t += FRAME) {
      run(fx, dice, FRAME);
      for (const p of live(fx.pool)) if (p.pop) highest = Math.max(highest, p.y);
    }
    assert(highest > HALF * 1.3, `the pop only rises to ${highest.toFixed(2)}; a die is ${HALF * 2} tall`);
    assert(highest < HALF * 2, `the pop rises to ${highest.toFixed(2)}, over the top of the die, where it could cross the roll`);
    dice[0].moving = false;
    run(fx, dice, 1.2);
    assertEqual(live(fx.pool).length, 0, 'confetti is still about a second and a half after the pop');
    fx.dispose();
  });

  test('one pop a die a throw: a bounce brings no more, and the next throw pops again', () => {
    const fx = new DiceCircus(1);
    const dice = [die(0, 0)];
    const view = fx.pool as unknown as { spawn: (...a: number[]) => void };
    const spawn = view.spawn.bind(fx.pool);
    let low = 0;
    view.spawn = (...a: number[]) => { if (a[10] === -T.popFall) low++; spawn(...a); };
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    const first = low;
    assertEqual(first, T.popCount, 'no pop where it landed');
    // It bounces: up past a quarter of a unit and down again.
    for (const y of [0.6, 0.9, 1.1, 0.9, 0.6, HALF]) {
      dice[0].y = y;
      run(fx, dice, FRAME);
    }
    assertEqual(low, first, 'a bounce set off a second pop');
    dice[0].moving = false;
    run(fx, dice, 0.3);
    const settled = low;
    fx.thrown();
    dropOnto(fx, dice, 1, 1);
    assertEqual(low - settled, T.popCount, 'the next throw does not pop');
    fx.dispose();
  });

  test('a die that is slid and never leaves the floor has a small pop where it stops, kept below its top', () => {
    const fx = new DiceCircus(1);
    const dice = [die(-2, 0, true)];
    fx.thrown();
    rollAlong(fx, dice, 0, 4, 0, 0.5);
    dice[0].moving = false;
    dice[0].vx = 0;
    run(fx, dice, FRAME);
    const near = live(fx.pool).filter((p) => Math.hypot(p.x - dice[0].x, p.z - dice[0].z) < HALF * T.popStart * 1.4);
    assert(near.length >= T.popCount * 0.5, 'a die that slid to a stop has no pop');
    let highest = 0;
    for (let t = 0; t < 1.2; t += FRAME) {
      run(fx, dice, FRAME);
      for (const p of live(fx.pool)) highest = Math.max(highest, p.y);
      assertEqual(inTheLine(live(fx.pool).map((p) => ({ ...p, x: p.x - dice[0].x, z: p.z - dice[0].z }))), 0, 'the small pop crosses the roll');
    }
    assert(highest < HALF * 2, `the pop of a die at rest rises to ${highest.toFixed(2)}, above its top`);
    fx.dispose();
  });

  test('nothing over the top face once it rests, from five frames after it stops', () => {
    for (let trial = 0; trial < 12; trial++) {
      const fx = new DiceCircus(1);
      const dice = [die(0, 0)];
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      // It tumbles on for a moment where it landed, then stops: the pop is still in the air.
      run(fx, dice, 0.12 + trial * 0.03);
      dice[0].moving = false;
      run(fx, dice, T.clearSeconds + 2 * FRAME);
      for (let t = 0; t < 1.5; t += FRAME) {
        run(fx, dice, FRAME);
        const pieces = live(fx.pool);
        assertEqual(overTheTop(pieces), 0, 'confetti is sitting over the face on top, which is the roll');
        assertEqual(inTheLine(pieces), 0, 'confetti hangs between the camera and the roll');
      }
      fx.dispose();
    }
  });

  test('confetti from the other die never hangs between the camera and the roll of a die that has stopped', () => {
    /*
      The first die is at rest, showing its roll. The second flies low
      over it, trailing confetti, which hangs where it is left: for most
      of a second it would lie across the face that is the roll.
      Whatever is in the camera's line to that face is gone in five
      frames (ParticlePool.clearOver, as the Raindrop and Dragon dice do
      it), and the rest of the trail is left alone.
    */
    const fx = new DiceCircus(2);
    const dice = [die(0, 0), die(-2.5, 0.25, true)];
    dice[1].y = 1.5;
    fx.thrown();
    let passed = 0;
    for (let t = 0; t < 0.6; t += FRAME) {
      rollAlong(fx, dice, 1, 6, 0, FRAME);
      passed = Math.max(passed, inTheLine(live(fx.pool)));
    }
    assert(passed > 0, 'the test no longer flies confetti over the die at rest: it proves nothing');
    assert(live(fx.pool).length > 20, 'the die in the air trails nothing');
    rollAlong(fx, dice, 1, 6, 0, T.clearSeconds + 2 * FRAME);
    assertEqual(inTheLine(live(fx.pool)), 0, 'confetti from the other die is lying across the roll');
    assert(live(fx.pool).length > 12, 'all the confetti was cleared, not only what was over the roll');
    assert(T.clearSeconds <= 5 * FRAME, 'the roll is hidden for more than five frames');
    fx.dispose();
  });

  test('the camera lean it keeps clear of is the one the butterflies keep clear of', () => {
    assertEqual(LEAN_FORE, BUTTERFLY_FORE, 'the lean toward the camera is not the one diceButterfly.ts holds against cameraFit.ts');
    assertEqual(LEAN_SIDE, BUTTERFLY_SIDE, 'the lean to the sides is not the one diceButterfly.ts holds against cameraFit.ts');
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceCircus(1);
    fx.sank(0, 1, -1);
    const farewell = live(fx.pool).length;
    assertEqual(farewell, T.sinkPieces, 'the wrong farewell as it goes under');
    assert(T.sinkPieces <= 12, 'the farewell is a pop of its own');
    const sunk = die(1, -1, true);
    sunk.y = 0.3;
    run(fx, [sunk], 0.2);
    assertEqual(live(fx.pool).length, farewell, 'a sunk die is still shedding confetti');
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool).length, farewell, 'a die sinks twice');
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    rollAlong(fx, [d], 0, 5, 0, 0.3);
    assert(live(fx.pool).length > farewell + 5, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('every piece is big enough to be seen on a phone', () => {
    const fx = new DiceCircus(1);
    const dice = [die(0, 0, true)];
    dice[0].y = 1.2;
    fx.thrown();
    rollAlong(fx, dice, 0, 6, 0, 0.3);
    dropOnto(fx, dice, dice[0].x, 0);
    fx.sank(0, 3, 3);
    const pieces = live(fx.pool);
    assert(pieces.length > T.popCount, 'nothing to measure');
    // A die is 0.9 across. The Gingerbread crumbs, at 0.05, are close to nothing from the battle camera.
    const smallest = Math.min(...pieces.map((p) => p.size));
    assert(smallest >= 0.14, `a piece of confetti is ${smallest.toFixed(3)} across: a speck on a phone`);
    fx.dispose();
  });

  test('the pool never grows, and two dice at an ordinary throw never take a piece that is still in the air', () => {
    const fx = new DiceCircus(2);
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
    fx.dispose();

    /*
      The pool hands out its slots in turn, so a piece is lost early
      only if a whole pool's worth is asked for while it is in the air.
      An ordinary throw: both dice at half the fastest flick there is,
      flying most of a second, landing a moment apart and tumbling on.
      Counted as it happens, not worked out.
    */
    const two = new DiceCircus(2);
    const view = two.pool as unknown as { spawn: (...a: number[]) => void };
    const spawn = view.spawn.bind(two.pool);
    const asked: { at: number; until: number }[] = [];
    view.spawn = (...a: number[]) => { asked.push({ at: clock, until: clock + a[7] }); spawn(...a); };
    const pair = [die(-3, -1, true), die(-3, 1, true)];
    pair[0].y = 1.3;
    pair[1].y = 1.3;
    const speed = TUNING.throw.flickMaxSpeed / 2;
    two.thrown();
    for (let t = 0; t < 0.7; t += FRAME) {
      rollAlong(two, pair, 0, speed, 0.4, FRAME);
      pair[1].x += speed * 0.9 * FRAME;
      pair[1].z -= 0.3 * FRAME;
    }
    // Down they come, one a little after the other, and tumble on along the floor for half a second.
    pair[0].y = HALF;
    run(two, pair, 0.05);
    pair[1].y = HALF;
    for (let t = 0; t < 0.5; t += FRAME) {
      rollAlong(two, pair, 0, speed * 0.4, 0, FRAME);
      pair[1].x += speed * 0.35 * FRAME;
    }
    assert(asked.length > 2 * T.popCount + 100, `the throw asked for only ${asked.length} pieces: it is not an ordinary throw`);
    let worst = 0;
    for (let i = 0; i < asked.length; i++) {
      // How many more were asked for before this one was due to go.
      let after = 0;
      for (let j = i + 1; j < asked.length && asked[j].at < asked[i].until; j++) after++;
      worst = Math.max(worst, after);
    }
    assert(worst < T.particles, `a piece still in the air was taken: ${worst} more were asked for while it flew, of a pool of ${T.particles}`);
    note(`big top dice: an ordinary throw of two dice asks for ${asked.length} pieces; at most ${worst} while one is in the air, of a pool of ${T.particles}`);
    // And the fastest throw there is cannot ask for more in a frame than the cap.
    assert(T.trailMostAFrame <= 4, 'a fast throw can flood the pool in a few frames');
    two.dispose();
  });

  test('the confetti is paper: flat strips that turn as they fall, and lie on the floor where they come down', () => {
    const fx = new DiceCircus(1);
    assertEqual(fx.pool.sprite, 'paper', 'the confetti is soft round dots: at phone size those are soap bubbles');
    assert(/gl_PointCoord/.test(fx.pool.material.fragmentShader) && !/length\(gl_PointCoord/.test(fx.pool.material.fragmentShader), 'the paper pool draws round dots');
    assertEqual(new ParticlePool(1).sprite, 'dot', 'every other pool has become paper');
    const dice = [die(0, 0, true)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    const view = fx.pool as unknown as PoolView & { glow: Float32Array };
    // In the air a strip turns: what it shows of its width changes from frame to frame.
    const shown = new Set<number>();
    for (let n = 0; n < 12; n++) {
      run(fx, dice, FRAME);
      for (let i = 0; i < view.capacity; i++) if (view.life[i] >= 0) shown.add(Math.round((view.glow[i] % 1) * 20));
    }
    assert(shown.size > 8, 'the paper does not tip over as it falls');
    // A second on, all of it has come down, and none has gone through the floor.
    run(fx, dice, 0.9);
    const down = live(fx.pool);
    assert(down.length > T.popCount * 0.6, `only ${down.length} pieces of the pop are left a second after it: it is cut short`);
    const under = down.filter((p) => p.y < 0.025).length;
    assertEqual(under, 0, 'confetti has fallen through the floor, out of sight');
    const lying = down.filter((p) => p.y < 0.04 && Math.abs(p.vx) < 0.02 && p.vy === 0);
    assert(lying.length > down.length * 0.7, `only ${lying.length} of ${down.length} pieces are lying on the floor a second after the pop`);
    // What lies on the floor is outside the die, never under or over it.
    assert(lying.every((p) => Math.hypot(p.x, p.z) > HALF), 'paper is lying under the die');
    // And it is gone soon after: nothing is left to draw two seconds after the pop.
    dice[0].moving = false;
    run(fx, dice, 1);
    assertEqual(fx.pool.alive(), 0, 'paper is still lying about two seconds after the pop');
    // In the pit the farewell floats where the die went under: it is not snapped up to the floor.
    fx.thrown();
    fx.sank(0, 3, 3);
    run(fx, dice, 0.2);
    const afloat = live(fx.pool);
    assert(afloat.length === T.sinkPieces && afloat.every((p) => p.y > 0.04), 'the farewell in the pit has been laid on the floor: it floats where the die went under');
    fx.dispose();
  });

  test('it builds nothing but its pool, and it is silent', () => {
    const source = readFileSync('src/dice/diceCircus.ts', 'utf8');
    assert(!/new THREE\.(?!Group)/.test(source), 'the effect builds something with three.js that dispose() does not free');
    assert(!/from '[^']*(audio|sound|sfx)[^']*'/i.test(source), 'the effect plays a sound: the drum-roll is the owner\'s decision, not this file\'s');
  });
});
