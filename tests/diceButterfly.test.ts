import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import {
  butterflyAt,
  butterflyCover,
  resetWingPicturesForTests,
  WING_PICTURE,
  WING_STYLES,
  wingPicture,
  wingPictureJobs,
  wingTexelsPaintedForTests,
} from '../src/dice/butterflyWing';
import { fitCamera, menuCamera } from '../src/demo/cameraFit';
import { DiceButterfly, LEAN_FORE, LEAN_SIDE } from '../src/dice/diceButterfly';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { dieFacePixels, FACE_FRAMES, patternPixels, STICKER_FRACTION } from '../src/dice/patterns';
import { paintButterflyCard, PERCHES } from '../src/dice/paintButterfly';
import { TUNING } from '../src/game/tuning';

/*
  The Butterfly dice, the free-row die of the season "Wind & Wings"
  (docs/seasons-3-to-8.md). One file per die, so two dice built side by
  side never edit the same test file.
*/

const ID = 'butterfly';
const B = TUNING.butterfly;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;
const S = 64;
/** How far a flying butterfly's wing tips are from its body: the forewing reaches 0.93 of its length sideways. */
const WING_TIPS = B.wing * 0.95;
/** The floor of the board, from its middle to the inside of a wall. */
const HALF_W = TUNING.tray.innerWidth / 2;
const HALF_D = TUNING.tray.innerDepth / 2;
/** Long enough for every butterfly of a die to have left it: they go a beat apart. */
const ALL_AWAY = B.flyerBeat * 1.25 * (B.flyers - 1) + 0.1;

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

/** Live particles as [x, y, z], of one kind or of every kind, read straight out of the pool. */
function live(pool: ParticlePool, kind?: Kind): [number, number, number][] {
  const p = pool as unknown as { capacity: number; life: Float32Array; kind: Uint8Array; pos: Float32Array };
  const out: [number, number, number][] = [];
  for (let i = 0; i < p.capacity; i++) {
    if (p.life[i] >= 0 && (kind === undefined || p.kind[i] === kind)) out.push([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]);
  }
  return out;
}

/** Anything sitting over the face on top of a die at rest at (x, z). */
function overTheTop(points: [number, number, number][], x = 0, z = 0): number {
  return points.filter(([px, py, pz]) => Math.hypot(px - x, pz - z) < HALF * 0.9 && py > HALF + 0.02).length;
}

/**
 * Does the battle camera's line of sight past (px, py, pz) come down on
 * the top of die `d`? The camera stands over the near end of the board
 * (+z) and looks down and away: its line past a point carries on DOWN,
 * toward -z by `fore` for each unit of height and sideways by `side`
 * (cameraFit.ts; LEAN_FORE and LEAN_SIDE are the most of each). "On the
 * top" as the playbook's rule measures it for every effect: within 0.9
 * of half a die of its centre line, which is the colour and a margin
 * round it whichever way the die has turned.
 */
function sightMeetsTop(px: number, py: number, pz: number, d: DieSample, fore: number, side: number): boolean {
  const drop = py - (d.y + HALF);
  if (drop <= 0) return false;
  return Math.hypot(px + side * drop - d.x, pz - fore * drop - d.z) <= HALF * 0.9;
}

/** Live dust between the battle camera and the top of die `d`, whichever part of the board it lies on. */
function dustBeforeTheRoll(pool: ParticlePool, d: DieSample): number {
  let n = 0;
  for (const [px, py, pz] of live(pool)) {
    let meets = false;
    for (const fore of [0, 0.15, 0.3, 0.45, 0.6]) for (const side of [-0.2, 0, 0.2]) if (sightMeetsTop(px, py, pz, d, fore, side)) meets = true;
    if (meets) n++;
  }
  return n;
}

/** The butterflies that can be seen right now, as [x, y, z]. */
function flying(fx: DiceButterfly): [number, number, number][] {
  return fx.flyers
    .filter((f) => f.body.visible && f.material.opacity > 0.02)
    .map((f) => [f.body.position.x, f.body.position.y, f.body.position.z]);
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

/**
 * Is this texel WING rather than shell? A rose wing is far redder than
 * it is green and an aqua wing far greener than it is red; the plum
 * shell, its sheen and its scales are neither (the rosiest scale,
 * #8e4a86, is too dark to count).
 */
const isWing = (px: ArrayLike<number>, i: number) =>
  (px[i] > 160 && px[i] - px[i + 1] > 55) || (px[i + 1] > 115 && px[i + 1] - px[i] > 45);

/** Each side of the painted die, and where each of its texels is on the cube (-32..32). */
function paintedSides() {
  const skin = skinById(ID);
  return FACE_FRAMES.map((F, face) => {
    const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, face);
    const at = (tx: number, ty: number) => {
      const u = tx + 0.5 - S / 2;
      const v = ty + 0.5 - S / 2;
      return [0, 1, 2].map((k) => F.n[k] * (S / 2) + F.u[k] * u + F.v[k] * v);
    };
    return { F, px, at };
  });
}

suite('butterfly dice · the skin', () => {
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
      in patterns.ts. This painter lives in its own two files, which that
      scan never opens, so the same rule (ΔLab over 12 from all six
      faces) is held here, for the shell and for the butterflies on it.
    */
    const source = readFileSync('src/dice/paintButterfly.ts', 'utf8') + readFileSync('src/dice/butterflyWing.ts', 'utf8');
    const hexes = [...new Set(source.match(/#[0-9a-f]{6}/g) ?? [])];
    assert(hexes.length >= 12, `only ${hexes.length} colours found in the painter: the scan is broken`);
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
    note(`butterfly dice: ${hexes.length} painted colours, the tightest ΔLab ${tightest.toFixed(1)} from a face`);
  });

  test('the shelf card has a butterfly in the middle, where the die has its colour', () => {
    const skin = skinById(ID);
    const shell = patternPixels(skin.pattern as never, skin.body, skin.body);
    const card = shell.slice();
    paintButterflyCard(card);
    let wing = 0;
    for (let y = 16; y < 48; y++) for (let x = 12; x < 52; x++) if (isWing(card, (y * S + x) * 3)) wing++;
    assert(wing > 250, `the card has ${wing} texels of wing in its middle: a ring round nothing`);
    // And it is the right way up. A rose butterfly's only aqua is the
    // heart of the eyespot on each forewing, and a butterfly drawn the
    // right way up has its forewings above its hindwings.
    let above = 0;
    let below = 0;
    for (let y = 10; y < 54; y++) for (let x = 10; x < 54; x++) {
      const i = (y * S + x) * 3;
      if (Math.hypot(x - 32, y - 32) > 20 || !(card[i + 1] - card[i] > 45)) continue;
      if (y < 32) above++;
      else below++;
    }
    assert(above >= 8, `the card's butterfly has no eyespots on its forewings (${above} texels)`);
    assertEqual(below, 0, 'the card\'s butterfly is upside down: its eyespots are below its middle');
  });
});

suite('butterfly dice · butterflies on every corner', () => {
  test('one to a corner, every one looking in at a colour, and every side is home to one', () => {
    const corners = new Set(PERCHES.map((p) => p.corner.join()));
    assertEqual(corners.size, 8, 'two butterflies share a corner, or a corner has none');
    for (const p of PERCHES) {
      const F = FACE_FRAMES[p.face];
      const k = F.n.findIndex((v) => v !== 0);
      assertEqual(F.n[k], p.corner[k], `the butterfly at ${p.corner.join()} is on a side that does not touch its corner`);
      assert(p.style >= 0 && p.style < WING_STYLES.length, 'a butterfly of no known kind');
      // Big enough to read on a phone: the Supporter die's sixteen
      // little boats "read as yellow smudges at die size".
      assert(p.size >= 14, `the butterfly at ${p.corner.join()} has a forewing of ${p.size} texels: too small to read`);
    }
    // Every one looks in at a colour. (Two used to look out over the point
    // of their corner, and folded round it into a pale hook.)
    for (const p of PERCHES) {
      assert(Math.abs(p.turn) <= 12, `the butterfly at ${p.corner.join()} is turned ${p.turn} degrees away from its colour`);
    }
    // Every side is home to one. Eight corners and six sides: two sides
    // are home to two, and those two face each other across the colour
    // from opposite corners, one of each kind.
    let pairs = 0;
    for (let face = 0; face < 6; face++) {
      const home = PERCHES.filter((p) => p.face === face);
      assert(home.length === 1 || home.length === 2, `side ${face} is home to ${home.length} butterflies`);
      if (home.length < 2) continue;
      pairs++;
      const apart = home[0].corner.filter((c, k) => c !== home[1].corner[k]).length;
      assertEqual(apart, 2, `the two butterflies at home on side ${face} are not on opposite corners of it`);
      assert(home[0].style !== home[1].style, `the two butterflies at home on side ${face} are the same kind`);
    }
    assertEqual(pairs, 2, 'eight butterflies on six sides should leave two sides with a pair');
    // Placed by hand, not stamped: no two the same size and turn.
    const looks = new Set(PERCHES.map((p) => `${p.size}/${p.turn}`));
    assertEqual(looks.size, PERCHES.length, 'two butterflies are the same size turned the same way');
    for (let style = 0; style < WING_STYLES.length; style++) {
      assertEqual(PERCHES.filter((p) => p.style === style).length, 4, 'the butterflies are not half rose and half aqua');
    }
  });

  test('every wing crosses an edge: each butterfly shows on all three sides of its corner', () => {
    const sides = paintedSides();
    let fewest = Infinity;
    for (const p of PERCHES) {
      const corner = p.corner.map((c) => c * (S / 2));
      for (let face = 0; face < 6; face++) {
        const { F, px, at } = sides[face];
        const k = F.n.findIndex((v) => v !== 0);
        if (F.n[k] !== p.corner[k]) continue; // not one of the three sides at this corner
        let wing = 0;
        for (let ty = 0; ty < S; ty++) for (let tx = 0; tx < S; tx++) {
          const P = at(tx, ty);
          if (Math.hypot(P[0] - corner[0], P[1] - corner[1], P[2] - corner[2]) > 22) continue;
          if (isWing(px, (ty * S + tx) * 3)) wing++;
        }
        if (face === p.face) {
          assert(wing > 50, `the butterfly at corner ${p.corner.join()} is hardly on its own side (${wing} texels)`);
          continue;
        }
        fewest = Math.min(fewest, wing);
        assert(
          wing >= 15,
          `the butterfly at corner ${p.corner.join()} shows only ${wing} texels of wing on side ${face}: it does not cross that edge`,
        );
      }
    }
    note(`butterfly dice: the least wing a butterfly shows on a side next to its own is ${fewest} texels`);
  });

  test('no wing lies under a colour sticker', () => {
    const sides = paintedSides();
    const r = STICKER_FRACTION * S;
    for (let face = 0; face < 6; face++) {
      let under = 0;
      for (let ty = 0; ty < S; ty++) for (let tx = 0; tx < S; tx++) {
        if (Math.hypot(tx + 0.5 - S / 2, ty + 0.5 - S / 2) > r) continue;
        if (isWing(sides[face].px, (ty * S + tx) * 3)) under++;
      }
      assertEqual(under, 0, `side ${face} has wing under its sticker, where nobody will see it`);
    }
  });

  test('the butterfly is one picture: whole, two-sided, and the same for the shell, the card and the air', () => {
    // Mirror-symmetric about its body, and covered wherever it is coloured.
    const a = [0, 0, 0];
    const b = [0, 0, 0];
    let area = 0;
    for (let y = -0.9; y < 1; y += 0.05) {
      for (let x = 0.025; x < 1; x += 0.05) {
        a.fill(0);
        b.fill(0);
        const right = butterflyAt(x, y, WING_STYLES[0], 0.02, true, a, 0, 0);
        const left = butterflyAt(-x, y, WING_STYLES[0], 0.02, true, b, 0, 0);
        assert(Math.abs(right - left) < 1e-9, 'the two wings of a butterfly are not the same shape');
        // Its shadow is its own outline, the feelers aside (too fine to throw one).
        if (y < 0.4) assert(Math.abs(butterflyCover(x, y, 0.02) - right) < 0.3, 'the shadow is not the shape of the butterfly');
        if (right > 0.5) area++;
      }
    }
    // Four wings and a body fill a good half of the square they sit in.
    assert(area > 250 && area < 620, `a butterfly covers ${area} of 760 samples: not a butterfly's outline`);
  });
});

suite('butterfly dice · the outline everybody draws', () => {
  test('a butterfly is wider than it is tall, and widest at its forewing tips', () => {
    // Its first shape was as tall as it was wide, with the forewings
    // held up like ears and an eyespot high on each: a face, not a
    // butterfly. Wings and body only; the feelers are not outline.
    let widest = 0;
    let widestAt = 0;
    let top = -Infinity;
    let bottom = Infinity;
    for (let y = -0.9; y < 1; y += 0.01) {
      for (let x = 0; x < 1.05; x += 0.01) {
        if (butterflyCover(x, y, 0.005) < 0.5) continue;
        if (x > widest) {
          widest = x;
          widestAt = y;
        }
        top = Math.max(top, y);
        bottom = Math.min(bottom, y);
      }
    }
    const span = widest * 2;
    const tall = top - bottom;
    assert(span > tall * 1.25, `a butterfly ${span.toFixed(2)} across and ${tall.toFixed(2)} tall is not wider than it is tall`);
    assert(widestAt > 0.35 && widestAt < top - 0.05, `its widest point is at ${widestAt.toFixed(2)}: not a forewing tip pointing out and up`);
    // The eyespots sit out on the wings, well apart: not two eyes side by side.
    const px = [0, 0, 0];
    let eyeX = 0;
    let eyes = 0;
    for (let y = 0.1; y < 0.9; y += 0.01) {
      for (let x = 0.05; x < 1; x += 0.01) {
        px[0] = px[1] = px[2] = 0;
        butterflyAt(x, y, WING_STYLES[0], 0.005, false, px, 0, 0);
        // The heart of a rose butterfly's eyespot is its only aqua.
        if (px[1] > px[0] + 60) {
          eyeX += x;
          eyes++;
        }
      }
    }
    assert(eyes > 20, 'a forewing has no eyespot');
    assert(eyeX / eyes > 0.5, `the eyespots are ${((eyeX / eyes) * 2).toFixed(2)} forewings apart: close enough to read as a pair of eyes`);
    note(`butterfly dice: a butterfly is ${span.toFixed(2)} forewings across and ${tall.toFixed(2)} tall`);
  });
});

suite('butterfly dice · the effect', () => {
  test('wing dust comes off a rolling die and nothing off one at rest', () => {
    const fx = new DiceButterfly(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    rolling[0].vx = 3;
    fx.thrown();
    run(fx, rolling, 0.5);
    assert(live(fx.pool, Kind.WingDust).length > 20, 'a tumbling die trails no dust');
    // A die that has all but stopped sheds all but none: nothing is left
    // hanging over it by the time it lies still.
    const slowing = new DiceButterfly(1);
    const slow = [die(0, 0, true)];
    slow[0].vx = 0.1;
    slowing.thrown();
    run(slowing, slow, 0.5);
    assert(live(slowing.pool, Kind.WingDust).length <= 4, 'a die that is hardly moving is still shedding');
    slowing.dispose();
    const still = new DiceButterfly(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    assertEqual(flying(still).length, 0, 'a butterfly took off from a die nobody threw');
    fx.dispose();
    still.dispose();
  });

  test('where it lands, two butterflies lift off from beside it, one after the other, one of each kind', () => {
    const fx = new DiceButterfly(2);
    // The second die is still in the air.
    const dice = [die(0, 0), die(3, 0, true)];
    dice[1].y = 2;
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    assert(live(fx.pool, Kind.WingDust).length >= B.puffCount * 0.8, 'no puff of dust where the die came down');
    // The first is away the frame the die comes down; the next a beat after it.
    assertEqual(fx.flyers.filter((f) => f.age >= 0).length, 1, 'the first butterfly did not leave as the die came down, or they all left at once');
    let left = 1;
    run(fx, dice, ALL_AWAY, 0, () => {
      const up = fx.flyers.filter((f) => f.age >= 0).length;
      assert(up - left <= 1, 'two butterflies left the die in the same frame');
      left = up;
    });
    const up = flying(fx);
    assertEqual(up.length, B.flyers, 'the wrong number of butterflies took off');
    for (const [, y] of up) assert(y > 0.1 && y < 2, 'a butterfly took off from under the floor, or from the sky');
    for (const f of fx.flyers.slice(0, B.flyers)) {
      assert(Math.hypot(f.x, f.z) > HALF * 1.1, 'a butterfly took off from on top of the die, not from beside it');
      assert(f.y < HALF * 2, 'a butterfly took off from higher than the top of the die');
    }
    // The die that has not landed keeps its butterflies.
    assert(fx.flyers.slice(B.flyers).every((f) => f.age < 0 && f.due < 0), 'the other die lost its butterflies too');
    const maps = new Set(fx.flyers.slice(0, B.flyers).map((f) => f.material.map));
    assertEqual(maps.size, Math.min(B.flyers, WING_STYLES.length), 'the two butterflies are the same kind');
    fx.dispose();
  });

  test('they flutter up and away, beat their wings, and fade', () => {
    const fx = new DiceButterfly(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    const f = fx.flyers[0];
    let far = 0;
    let high = 0;
    let lifts = 0;
    let last = f.right.rotation.z;
    let rising = true;
    let seen = 0;
    run(fx, dice, B.flightSeconds * 0.6, 0, () => {
      const p = f.body.position;
      const d = Math.hypot(p.x, p.z);
      assert(d >= far - 0.06, 'a butterfly turned back toward the die');
      far = Math.max(far, d);
      high = Math.max(high, p.y);
      // A wing beat: the wing's lift turning from rising to falling.
      const lift = f.right.rotation.z;
      if (rising && lift < last) lifts++;
      rising = lift >= last;
      last = lift;
      assertEqual(f.left.rotation.z, -lift, 'the two wings are not beating together');
      if (f.material.opacity > 0.9) seen++;
    });
    assert(far > 1.2, `a butterfly got only ${far.toFixed(2)} from the die`);
    assert(high > HALF * 2 + 0.3, `a butterfly rose only to ${high.toFixed(2)}`);
    assert(lifts >= 5, `only ${lifts} wing beats in ${(B.flightSeconds * 0.6).toFixed(1)} s: nobody will see it flutter`);
    assert(seen > 30, 'a butterfly is never fully there to be seen');
    run(fx, dice, B.flightSeconds * 0.5 + ALL_AWAY);
    assertEqual(flying(fx).length, 0, 'a butterfly never faded');
    assert(fx.flyers.every((g) => !g.body.visible && g.material.opacity === 0), 'a faded butterfly is still being drawn');
    fx.dispose();
  });

  test('nothing over the top face once it rests: not dust, not a butterfly', () => {
    const fx = new DiceButterfly(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    dice[0].moving = false;
    // The butterflies are away from the first frame, and the dust shed on
    // the way down is gone from over the die before the roll is called.
    let over = 0;
    let frame = 0;
    run(fx, dice, B.flightSeconds + 0.5, 0, () => {
      over += overTheTop(flying(fx));
      if (++frame >= TUNING.settle.stillFrames) {
        assertEqual(dustBeforeTheRoll(fx.pool, dice[0]), 0, `dust is over the face on top ${frame} frames after the die stopped: the roll is called at ${TUNING.settle.stillFrames}`);
      }
    });
    assertEqual(over, 0, 'a butterfly crossed the face on top, which is the roll');
    fx.dispose();
  });

  test('down on the floor a die sheds low: none of that dust is ever as high as its top', () => {
    // A die tumbling along the floor rides up on its edges and corners.
    for (const ride of [0, 0.15, 0.3]) {
      const fx = new DiceButterfly(1);
      const d = die(0, 0, true);
      d.y = HALF + ride;
      d.vx = 2.5;
      const axis = new THREE.Vector3(0.3, 0.2, -0.9).normalize();
      const turn = new THREE.Quaternion().setFromAxisAngle(axis, 6 * FRAME);
      let shed = 0;
      let highest = 0;
      fx.thrown();
      run(fx, [d], 1, 0, () => {
        d.x += d.vx * FRAME;
        d.quaternion.multiply(turn);
        const grains = live(fx.pool, Kind.WingDust);
        shed = Math.max(shed, grains.length);
        for (const [, y] of grains) highest = Math.max(highest, y);
      });
      assert(shed > 40, `a die rolling along the floor trails only ${shed} grains: no shimmer`);
      assert(highest < HALF * 2, `a die riding ${ride} off the floor shed dust as high as ${highest.toFixed(2)}: its top is at ${(HALF * 2).toFixed(2)}`);
      fx.dispose();
    }
  });

  test('when the roll is called there is no dust between the camera and the face on top', () => {
    /*
      The roll is called `stillFrames` frames (83 ms) after the dice stop.
      Two throws: one that flies, comes down and rolls to a stop over 0.7 s
      (the reviewer's case: three grains used to hang over the top when it
      did, against one for the Snow Globe and none for Gingerbread), and
      one that drops out of the air and stops dead under its own dust,
      which is the hardest there is. Counted along the camera's own line
      of sight, not only straight above.
    */
    let atStop = 0;
    const runs = 40;
    for (let n = 0; n < runs * 2; n++) {
      const rolls = n < runs;
      const fx = new DiceButterfly(1);
      const d = die(0, 0, true);
      const axis = new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize();
      const turn = new THREE.Quaternion();
      fx.thrown();
      let t = 0;
      for (let s = 0; s < 0.5; s += FRAME) {
        d.y = HALF + 1.5 * (1 - s / 0.5);
        d.vy = -3;
        d.vx = rolls ? 3 : 0.3;
        d.x += d.vx * FRAME;
        d.quaternion.multiply(turn.setFromAxisAngle(axis, 8 * FRAME));
        fx.update(FRAME, t, [d], 1000);
        t += FRAME;
      }
      d.y = HALF;
      d.vy = 0;
      for (let s = 0; rolls && s < 0.7; s += FRAME) {
        d.vx = 3 * (1 - s / 0.7);
        d.x += d.vx * FRAME;
        d.quaternion.multiply(turn.setFromAxisAngle(axis, d.vx * 2.2 * FRAME));
        fx.update(FRAME, t, [d], 1000);
        t += FRAME;
      }
      d.vx = 0;
      d.moving = false;
      if (rolls) atStop += overTheTop(live(fx.pool), d.x, d.z);
      for (let frame = 1; frame <= 30; frame++) {
        fx.update(FRAME, t, [d], 1000);
        t += FRAME;
        if (frame < TUNING.settle.stillFrames) continue;
        assertEqual(
          dustBeforeTheRoll(fx.pool, d), 0,
          `${rolls ? 'a die that rolled to a stop' : 'a die that dropped and stopped dead'} has dust between the camera and its top ${frame} frames on`,
        );
      }
      fx.dispose();
    }
    // And few enough at the very frame it stops that nothing is seen to go.
    assert(atStop / runs <= 1, `${(atStop / runs).toFixed(2)} grains hang over the top the frame a rolling die stops: the Snow Globe has 1, Gingerbread 0.1`);
    note(`butterfly dice: ${(atStop / runs).toFixed(2)} grains over the top the frame a rolling die stops, none when the roll is called`);
  });

  test('a die still sliding does not run under its own butterflies', () => {
    // With room to choose, they leave to either side of the way the die
    // is going or behind it, never out in front of it.
    for (let n = 0; n < 30; n++) {
      const [vx, vz] = [[3, 0], [0, -2.5], [-2, 2]][n % 3];
      const fx = new DiceButterfly(1);
      const dice = [die(0, 0)];
      fx.thrown();
      dropOnto(fx, dice, 0, 0, 0, vx, vz);
      run(fx, dice, ALL_AWAY);
      const speed = Math.hypot(vx, vz);
      for (const f of fx.flyers) {
        assert(f.age >= 0, 'a butterfly never left');
        const ahead = (f.dx * vx + f.dz * vz) / speed;
        assert(ahead < 0.35, `a butterfly left ${ahead.toFixed(2)} ahead of a sliding die`);
      }
      fx.dispose();
    }
  });

  test('off a die that came straight down they go left and right, and away from the camera', () => {
    // Such a die may lie still from the moment it lands, and the camera
    // stands on the +z side: with the board open all round it, neither
    // butterfly starts out in front of the die.
    for (let n = 0; n < 40; n++) {
      const fx = new DiceButterfly(1);
      const dice = [die(0, 0)];
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      dice[0].moving = false;
      run(fx, dice, ALL_AWAY);
      const [a, b] = fx.flyers;
      assert(a.age >= 0 && b.age >= 0, 'a butterfly never left');
      assert(a.dx * b.dx < 0, 'both butterflies left on the same side of the die');
      for (const f of [a, b]) {
        assert(f.dz < 0, `a butterfly set off toward the camera (${f.dz.toFixed(2)})`);
        assert(Math.abs(f.dx) > 0.35, `a butterfly set off straight up the board, not to the side (${f.dx.toFixed(2)})`);
      }
      fx.dispose();
    }
  });

  test('they do not fly at the other die', () => {
    let nearest = Infinity;
    for (let turn = 0; turn < 48; turn++) {
      const fx = new DiceButterfly(2);
      // The other die lies close by, at every bearing in turn: its colour is being read too.
      const a = (turn / 24) * Math.PI * 2;
      const other = die(Math.cos(a) * 1.5, Math.sin(a) * 1.5, false);
      const dice = [die(0, 0), other];
      fx.thrown();
      dropOnto(fx, dice, 0, 0, 0, turn % 3 === 0 ? 2 : 0, turn % 2 === 0 ? -1.5 : 0);
      if (turn >= 24) dice[0].moving = false;
      run(fx, dice, B.flightSeconds * 0.8, 0, () => {
        for (const f of fx.flyers.slice(0, B.flyers)) {
          if (f.age < 0) continue;
          const p = f.body.position;
          nearest = Math.min(nearest, Math.hypot(p.x - other.x, p.z - other.z));
        }
      });
      for (const f of fx.flyers.slice(0, B.flyers)) {
        const toward = (f.dx * other.x + f.dz * other.z) / 1.5;
        assert(toward <= 0.8, `a butterfly set off straight at the other die (${toward.toFixed(2)} of its way)`);
      }
      fx.dispose();
    }
    // Not even a wing tip over it.
    assert(nearest > HALF + WING_TIPS, `a butterfly came within ${nearest.toFixed(2)} of the middle of the other die`);
  });

  test('they keep to the air over the board, wherever the die comes down, and still get away', () => {
    /*
      The board is 4.6 wide and its walls 1.4 high, with battlements on
      top. Butterflies off a die that came down near a side wall used to
      fly into it and be cut in half, or be born inside it. Now none
      goes within a wing's reach of a wall at any height, and each still
      finds somewhere to go: the far end of the board and its corners,
      where dice really come down, included.
    */
    let least = Infinity;
    for (const x of [0, 1.2, -1.2, 1.8, -1.8]) {
      for (const z of [0, -3.9, 3.9]) {
        for (const [vx, vz] of [[0, 0], [0, -3], [2.5, 1], [-1, 0.5]]) {
          for (let n = 0; n < 3; n++) {
            const fx = new DiceButterfly(1);
            const dice = [die(x, z)];
            fx.thrown();
            dropOnto(fx, dice, x, z, 0, vx, vz);
            // As a real die does, it stops within a couple of tenths of a second.
            if (n > 0) {
              dice[0].moving = false;
              dice[0].vx = dice[0].vz = 0;
            }
            const far = fx.flyers.map(() => 0);
            run(fx, dice, B.flightSeconds + ALL_AWAY, 0, () => {
              fx.flyers.forEach((f, k) => {
                if (f.age < 0) return;
                const p = f.body.position;
                assert(
                  Math.abs(p.x) + WING_TIPS <= HALF_W + 1e-6 && Math.abs(p.z) + WING_TIPS <= HALF_D + 1e-6,
                  `off a die at (${x}, ${z}) a butterfly is at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}), ${p.y.toFixed(2)} up: its wing is in a wall`,
                );
                far[k] = Math.max(far[k], Math.hypot(p.x - f.x, p.z - f.z));
              });
            });
            for (const d of far) {
              least = Math.min(least, d);
              assert(d > 1.2, `off a die at (${x}, ${z}) moving (${vx}, ${vz}) a butterfly got only ${d.toFixed(2)} from where it left: it flew at a wall`);
            }
            fx.dispose();
          }
        }
      }
    }
    note(`butterfly dice: the shortest flight off a die anywhere on the board is ${least.toFixed(2)} long`);
  });

  test('four butterflies stay four: two dice side by side do not send theirs into each other', () => {
    /*
      Two dice thrown together come down side by side. Their inner
      butterflies used to turn away from the other die the same way
      round, meet on the line between the dice and fly on top of each
      other: four read as three, one of them a clump of wings.
    */
    const together = (dice: DieSample[], fx: DiceButterfly, moveOn: (t: number) => void) => {
      let pair = 0;
      let mates = 0;
      let t = 0;
      run(fx, dice, B.flightSeconds + ALL_AWAY, 0, () => {
        moveOn(t);
        t += FRAME;
        const seen = fx.flyers.map((f, k) => ({ f, die: Math.floor(k / B.flyers) })).filter(({ f }) => f.age >= 0 && f.body.visible && f.material.opacity > 0.25);
        let close = false;
        let mate = false;
        for (const a of seen) for (const b of seen) {
          if (a === b) continue;
          const gap = Math.hypot(a.f.body.position.x - b.f.body.position.x, a.f.body.position.z - b.f.body.position.z);
          if (a.die < b.die && gap < B.wing * 1.5) close = true;
          if (a.die === b.die && gap < B.wing * 1.2) mate = true;
        }
        if (close) pair++;
        if (mate) mates++;
      });
      return [pair * FRAME, mates * FRAME];
    };
    // The effect draws its turns from Math.random, so unseeded this
    // failed about one run in several hundred by a frame or two (0.12 s
    // against 0.1, 14 Dec 2026). Seeded like the Bamboo and Snow Globe
    // tests: the same ninety throws every run, the same bar.
    const realRandom = Math.random;
    let seed = 20261214;
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let r = seed;
      r = Math.imul(r ^ (r >>> 15), r | 1);
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
    try {
    for (const gap of [1.2, 1.6, 2.2]) {
      for (let n = 0; n < 30; n++) {
        const fx = new DiceButterfly(2);
        // (a) both sliding up the middle of the board, as the reviewer's
        // case; (b) both down for good near the far wall, where real dice
        // end up; (c) the same, one landing a quarter of a second after
        // the other.
        const kind = n % 3;
        const z = kind === 0 ? 0 : -3.7;
        const dice = [die(-gap / 2, z, true), die(gap / 2, z, true)];
        dice[1].y = 2;
        fx.thrown();
        dropOnto(fx, dice, -gap / 2, z, 0, 0, kind === 0 ? -3 : -1);
        if (kind === 2) run(fx, dice, 0.25);
        dropOnto(fx, dice, gap / 2, z, 1, 0, kind === 0 ? -3 : -1);
        const [pair, mates] = together(dice, fx, (t) => {
          for (const d of dice) {
            if (kind === 0) d.z += d.vz * FRAME * Math.max(0, 1 - t);
            else if (t > 0.1) {
              d.moving = false;
              d.vx = d.vz = 0;
            }
          }
        });
        assert(pair <= 0.1, `dice ${gap} apart (case ${kind}): two butterflies from different dice flew on top of each other for ${pair.toFixed(2)} s`);
        assert(mates <= 0.1, `dice ${gap} apart (case ${kind}): the two butterflies of one die flew on top of each other for ${mates.toFixed(2)} s`);
        fx.dispose();
      }
    }
    } finally {
      Math.random = realRandom;
    }
  });

  test('a butterfly is never drawn over another die that lies still', () => {
    let hidden = 0;
    for (let turn = 0; turn < 12; turn++) {
      const fx = new DiceButterfly(2);
      const dice = [die(0, 0), die(9, 9, true)];
      dice[1].y = 2;
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      // The second die comes to rest right in the first butterfly's way.
      const f = fx.flyers[0];
      const ahead = 1.3 + (turn % 4) * 0.25;
      dice[1] = die(f.x + f.dx * ahead, f.z + f.dz * ahead, false);
      run(fx, dice, B.flightSeconds, 0, () => {
        for (const g of fx.flyers.slice(0, B.flyers)) {
          if (g.age < 0) continue;
          const p = g.body.position;
          const away = Math.hypot(p.x - dice[1].x, p.z - dice[1].z);
          // One that can be seen at all keeps even its WING TIPS off the
          // colour, seen from straight above (the next test is the battle
          // camera's own line of sight).
          if (g.body.visible && g.material.opacity > 0.25) {
            assert(
              away - WING_TIPS > STICKER_FRACTION * HALF * 2,
              `a butterfly's wing is over the colour of a die at rest (${away.toFixed(2)} away, ${p.y.toFixed(2)} up)`,
            );
          }
          if (away >= HALF * 0.95) continue;
          hidden++;
          assert(!g.body.visible || g.material.opacity < 0.02, 'a butterfly was drawn over the colour of a die at rest');
        }
      });
      fx.dispose();
    }
    assert(hidden > 0, 'no butterfly ever flew over the second die: this test is not testing anything');
  });

  test('nor between the battle camera and the face on top, from wherever on the board it is seen', () => {
    // The battle camera stands over the near end of the board (+z) and
    // looks down and away: its line of sight past a point carries on
    // DOWN, toward -z by up to 0.6 for each unit of height, and to
    // either side by up to 0.2 (cameraFit.ts). A butterfly hides the
    // roll when that line, carried on past any part of it, comes down
    // on the top of a die.
    // "On the top" as the playbook's rule measures it for every effect:
    // within 0.9 of half a die of its centre line, which is the colour
    // and a margin round it whichever way the die has turned.
    let dimmed = 0;
    for (let turn = 0; turn < 48; turn++) {
      const fx = new DiceButterfly(2);
      const dice = [die(0, 0), die(9, 9, true)];
      dice[1].y = 2;
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      // The second die comes to rest beside the first butterfly's way:
      // on it, north of it (so the butterfly passes in front), either side.
      const f = fx.flyers[0];
      const ahead = 0.9 + (turn % 4) * 0.35;
      const north = [0, 0.4, 0.8, 1.2][Math.floor(turn / 4) % 4];
      const aside = [0, 0.35, -0.35][Math.floor(turn / 16)];
      dice[1] = die(f.x + f.dx * ahead + aside, f.z + f.dz * ahead - north, false);
      run(fx, dice, B.flightSeconds, 0, () => {
        for (const g of fx.flyers.slice(0, B.flyers)) {
          if (g.age < 0) continue;
          const p = g.body.position;
          let meets = false;
          // Its body, and its wings out to four fifths of their reach, level and lifted.
          for (const [ox, oy, oz] of [[0, 0, 0], [0.8, 0, 0], [-0.8, 0, 0], [0, 0, 0.8], [0, 0, -0.8], [0.6, 0.6, 0], [-0.6, 0.6, 0], [0, 0.6, 0.6], [0, 0.6, -0.6]]) {
            for (const fore of [0, 0.15, 0.3, 0.45, 0.6]) {
              for (const side of [-0.2, 0, 0.2]) {
                if (sightMeetsTop(p.x + ox * WING_TIPS, p.y + oy * WING_TIPS, p.z + oz * WING_TIPS, dice[1], fore, side)) meets = true;
              }
            }
          }
          if (!meets) continue;
          dimmed++;
          assert(
            !g.body.visible || g.material.opacity <= 0.25,
            `a butterfly at (${(p.x - dice[1].x).toFixed(2)}, ${p.y.toFixed(2)}, ${(p.z - dice[1].z).toFixed(2)}) from a die at rest is drawn between its top and the camera`,
          );
        }
      });
      fx.dispose();
    }
    assert(dimmed > 50, `only ${dimmed} frames had a butterfly over the second die: this test is hardly testing anything`);
  });

  test('off a die that stops dead where it lands, they are seen leaving it', () => {
    // Keeping clear of the SIDES of a die at rest too would hide them
    // for most of a second here: they would appear out of the air.
    for (const [vx, vz] of [[0, -3], [0, 0], [2, -2], [-3, 0]]) {
      for (const [x, z] of [[0, 0], [1.3, -3.8], [-1.8, -2]]) {
        const fx = new DiceButterfly(1);
        const dice = [die(x, z)];
        fx.thrown();
        dropOnto(fx, dice, x, z, 0, vx, vz);
        dice[0].moving = false;
        dice[0].vx = dice[0].vz = 0;
        const seen = fx.flyers.map(() => false);
        run(fx, dice, ALL_AWAY + 0.3, 0, () => {
          fx.flyers.forEach((f, k) => {
            // A quarter of a second after each one leaves.
            if (seen[k] || f.age < 0.25) return;
            seen[k] = true;
            assert(f.body.visible && f.material.opacity > 0.6, `a quarter of a second after leaving a die at (${x}, ${z}) a butterfly is at ${f.material.opacity.toFixed(2)}: it has not been seen leaving`);
          });
        });
        assert(seen.every(Boolean), 'a butterfly never left');
        fx.dispose();
      }
    }
  });

  test('they go once a throw, not at every bounce, and again on the next throw', () => {
    const fx = new DiceButterfly(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    run(fx, dice, ALL_AWAY + 0.1);
    const ages = fx.flyers.map((f) => f.age);
    assert(ages.every((age) => age > 0.05), 'the butterflies did not take off');
    // A bounce high enough to count as another landing.
    dropOnto(fx, dice, 0.4, 0);
    assert(fx.flyers.every((f, i) => f.age > ages[i]), 'a bounce sent the butterflies off a second time');
    run(fx, dice, B.flightSeconds);
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    run(fx, dice, ALL_AWAY);
    assertEqual(flying(fx).length, B.flyers, 'thrown again, no butterflies');
    // And one that was still waiting its turn when the dice were picked up stays on the die.
    run(fx, dice, B.flightSeconds);
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    fx.thrown();
    run(fx, dice, ALL_AWAY);
    assertEqual(fx.flyers.filter((f) => f.age >= 0).length, 1, 'a butterfly left a die that had been picked up and thrown again');
    fx.dispose();
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceButterfly(1);
    fx.sank(0, 1, -1);
    const before = live(fx.pool, Kind.WingDust).length;
    assert(before > 0 && before <= B.farewell, 'no farewell, or a big one');
    const under = die(1, -1, true);
    under.vy = -1.6;
    run(fx, [under], 1);
    assert(live(fx.pool, Kind.WingDust).length <= before, 'a sunk die is still shedding dust');
    dropOnto(fx, [under], 1, -1);
    run(fx, [under], ALL_AWAY);
    assertEqual(flying(fx).length, 0, 'butterflies took off from a die that is under the water');
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    d.vz = -3;
    run(fx, [d], 0.5);
    assert(live(fx.pool, Kind.WingDust).length > before, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('the pool never grows, the butterflies are a fixed handful, and all of it is freed', () => {
    const fx = new DiceButterfly(2);
    const built = fx.group.children.length;
    assertEqual(fx.flyers.length, 2 * B.flyers, 'not the number of butterflies tuning.ts gives each die');
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, -1, 0, 0);
      dropOnto(fx, dice, 1, 0, 1);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, B.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= B.particles, 'the pool grew');
    assertEqual(fx.group.children.length, built, 'landing built something new: it must all be made once');
    // Everything with GPU memory of its own is let go.
    const owned = new Set<{ dispose(): void }>();
    for (const f of fx.flyers) {
      owned.add(f.material).add(f.right.geometry);
      if (f.material.map) owned.add(f.material.map);
    }
    let freed = 0;
    for (const o of owned) (o as unknown as THREE.EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => freed++);
    fx.dispose();
    assertEqual(freed, owned.size, 'dispose() left a wing, a picture or a material behind');
  });

  test('a wing is a picture with an outline: wing in the middle, nothing at the far corners', () => {
    const fx = new DiceButterfly(1);
    const map = fx.flyers[0].material.map as THREE.DataTexture;
    const { data, width, height } = map.image as { data: Uint8Array; width: number; height: number };
    let solid = 0;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 250) solid++;
      else if (data[i] < 5) clear++;
    }
    const all = width * height;
    assert(solid > all * 0.3, `only ${((solid / all) * 100).toFixed(0)}% of the wing picture is wing`);
    assert(clear > all * 0.15, 'the wing picture is a solid rectangle: it has no outline');
    // The far top and bottom corners are outside any wing.
    assertEqual(data[(width - 1) * 4 + 3], 0, 'the wing picture is solid at its bottom outer corner');
    assertEqual(data[((height - 1) * width + width - 1) * 4 + 3], 0, 'the wing picture is solid at its top outer corner');
    fx.dispose();
  });

  test('the wing pictures are painted once for the whole run, not every time a board is built', () => {
    /*
      DiceScene builds the effect in the middle of drawing the board,
      every battle and every Store preview. Painting the two wings there
      took 16 ms on a desktop, several times that on a phone, on the
      thread that answers taps, each time.
    */
    const all = WING_STYLES.length * WING_PICTURE.width * WING_PICTURE.height;
    resetWingPicturesForTests();
    const before = wingTexelsPaintedForTests();
    const first = new DiceButterfly(2);
    assertEqual(wingTexelsPaintedForTests() - before, all, 'the first effect did not paint each wing exactly once');
    const second = new DiceButterfly(2);
    assertEqual(wingTexelsPaintedForTests() - before, all, 'a second effect painted the wings again');
    const a = first.flyers.map((f) => f.material.map as THREE.DataTexture);
    const b = second.flyers.map((f) => f.material.map as THREE.DataTexture);
    a.forEach((map, k) => {
      assert(map !== b[k], 'two effects share one texture: disposing of one would take it from the other');
      assert(map.image.data === b[k].image.data, 'two effects hold two copies of the same wing picture');
      assertEqual(map.image.width * map.image.height * 4, (map.image.data as Uint8Array).length, 'the picture is not the size its texture says');
    });
    // Throwing one effect away leaves the other its pictures.
    first.dispose();
    const kept = b[0].image.data as Uint8Array;
    let wing = 0;
    for (let i = 3; i < kept.length; i += 4) if (kept[i] > 250) wing++;
    assert(wing > kept.length / 4 / 4, 'disposing of one effect emptied the wing picture the other is using');
    second.dispose();
  });

  test('the warm-up paints the wings a few rows a step, and then building the effect paints nothing', () => {
    resetWingPicturesForTests();
    const whole = WING_STYLES.map((_, style) => wingPicture(style).slice());
    resetWingPicturesForTests();
    const jobs = wingPictureJobs();
    assertEqual(jobs.length, WING_STYLES.length, 'not one job to a wing picture');
    let steps = 0;
    let most = 0;
    for (const job of jobs) {
      for (;;) {
        const before = wingTexelsPaintedForTests();
        const done = job.step();
        steps++;
        most = Math.max(most, wingTexelsPaintedForTests() - before);
        if (done) break;
        assert(steps < 1000, 'a wing job never finishes');
      }
    }
    // About a millisecond a step on a desktop: a tenth of one picture at most.
    assert(most <= (WING_PICTURE.width * WING_PICTURE.height) / 10, `one step painted ${most} texels: too much to slip between two frames`);
    assertEqual(wingPictureJobs().length, 0, 'the wings are painted and the warm-up still has jobs for them');
    const before = wingTexelsPaintedForTests();
    const fx = new DiceButterfly(2);
    assertEqual(wingTexelsPaintedForTests(), before, 'the effect painted wings the warm-up had already painted');
    WING_STYLES.forEach((_, style) => {
      assert(Buffer.from(wingPicture(style)).equals(Buffer.from(whole[style])), 'the warm-up paints a different wing from the one painted in one go');
    });
    fx.dispose();
    note(`butterfly dice: the two wing pictures are painted in ${steps} warm-up steps of ${most} texels at most`);
  });

  test('the camera leans no further than the effect allows for, on any screen', () => {
    /*
      The rule that hides a butterfly, or dust, between the camera and a
      resting die's top is worked from two numbers in the effect: how far
      the camera's line of sight leans toward itself, and to either side,
      for each unit of height. The effect may not read the camera, so
      they are typed there. This holds them against cameraFit.ts: for a
      die lying anywhere on the board, on every shape of screen.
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
    // Not so much allowed for that butterflies are hidden for nothing.
    assert(LEAN_FORE < fore * 1.5 && LEAN_SIDE < side * 2.5, `the effect allows for far more lean (${LEAN_FORE}, ${LEAN_SIDE}) than the camera has (${fore.toFixed(2)}, ${side.toFixed(2)})`);
    note(`butterfly dice: the camera leans up to ${fore.toFixed(2)} toward itself and ${side.toFixed(2)} sideways; the effect allows for ${LEAN_FORE} and ${LEAN_SIDE}`);
  });
});
