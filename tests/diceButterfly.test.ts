import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { butterflyAt, butterflyCover, WING_STYLES } from '../src/dice/butterflyWing';
import { DiceButterfly } from '../src/dice/diceButterfly';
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

  test('where it lands, two butterflies lift off from beside it, one of each kind', () => {
    const fx = new DiceButterfly(2);
    // The second die is still in the air.
    const dice = [die(0, 0), die(3, 0, true)];
    dice[1].y = 2;
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    assert(live(fx.pool, Kind.WingDust).length >= B.puffCount * 0.8, 'no puff of dust where the die came down');
    run(fx, dice, 0.1);
    const up = flying(fx);
    assertEqual(up.length, B.flyers, 'the wrong number of butterflies took off');
    for (const [x, y, z] of up) {
      assert(Math.hypot(x, z) > HALF * 1.1, 'a butterfly took off from on top of the die, not from beside it');
      assert(y > 0.1 && y < 2, 'a butterfly took off from under the floor, or from the sky');
    }
    // The die that has not landed keeps its butterflies.
    assert(fx.flyers.slice(B.flyers).every((f) => f.age < 0), 'the other die lost its butterflies too');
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
    run(fx, dice, B.flightSeconds * 0.5);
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
    // The butterflies are away from the first frame. The dust shed on
    // the way down has a moment to clear.
    let over = 0;
    run(fx, dice, B.flightSeconds + 0.5, 0, () => {
      over += overTheTop(flying(fx));
    });
    assertEqual(over, 0, 'a butterfly crossed the face on top, which is the roll');
    assertEqual(overTheTop(live(fx.pool)), 0, 'dust is sitting over the face on top, which is the roll');
    fx.dispose();
  });

  test('a die still sliding does not run under its own butterflies', () => {
    // They leave to either side of the way the die is going, never ahead of it.
    for (const [vx, vz] of [[3, 0], [0, -2.5], [-2, 2]]) {
      const fx = new DiceButterfly(1);
      const dice = [die(0, 0)];
      fx.thrown();
      dropOnto(fx, dice, 0, 0, 0, vx, vz);
      const speed = Math.hypot(vx, vz);
      for (const f of fx.flyers) {
        const ahead = (f.dx * vx + f.dz * vz) / speed;
        assert(ahead < 0.05, `a butterfly left ${ahead.toFixed(2)} ahead of a sliding die`);
      }
      fx.dispose();
    }
  });

  test('off a die that came straight down they go left and right, and away from the camera', () => {
    // Such a die may lie still from the moment it lands, and the camera
    // stands on the +z side: a butterfly that set off toward it would
    // start out in front of the die.
    for (let n = 0; n < 40; n++) {
      const fx = new DiceButterfly(1);
      const dice = [die(0, 0)];
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      const [a, b] = fx.flyers;
      assert(a.dx * b.dx < 0, 'both butterflies left on the same side of the die');
      for (const f of [a, b]) {
        assert(f.dz < 0, `a butterfly set off toward the camera (${f.dz.toFixed(2)})`);
        assert(Math.abs(f.dx) > 0.6, `a butterfly set off straight up the board, not to the side (${f.dx.toFixed(2)})`);
      }
      fx.dispose();
    }
  });

  test('they do not set off toward the other die', () => {
    for (let turn = 0; turn < 24; turn++) {
      const fx = new DiceButterfly(2);
      // The other die is close by, at every bearing in turn.
      const a = (turn / 24) * Math.PI * 2;
      const other = [Math.cos(a), Math.sin(a)];
      const dice = [die(0, 0), die(other[0] * 1.5, other[1] * 1.5, true)];
      dice[1].y = 2;
      fx.thrown();
      dropOnto(fx, dice, 0, 0, 0, turn % 3 === 0 ? 2 : 0, turn % 2 === 0 ? -1.5 : 0);
      for (const f of fx.flyers.slice(0, B.flyers)) {
        const toward = f.dx * other[0] + f.dz * other[1];
        assert(toward <= 0.7, `a butterfly set off straight at the other die (${toward.toFixed(2)} of its way)`);
      }
      fx.dispose();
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
    const sightMeetsTop = (px: number, py: number, pz: number, d: DieSample, fore: number, side: number) => {
      const drop = py - HALF * 2;
      if (drop <= 0) return false;
      return Math.hypot(px + side * drop - d.x, pz - fore * drop - d.z) <= HALF * 0.9;
    };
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
      const fx = new DiceButterfly(1);
      const dice = [die(0, 0)];
      fx.thrown();
      dropOnto(fx, dice, 0, 0, 0, vx, vz);
      dice[0].moving = false;
      dice[0].vx = dice[0].vz = 0;
      run(fx, dice, 0.25);
      for (const f of fx.flyers) {
        assert(f.body.visible && f.material.opacity > 0.6, `a quarter of a second after landing a butterfly is at ${f.material.opacity.toFixed(2)}: it has not been seen leaving`);
      }
      fx.dispose();
    }
  });

  test('they go once a throw, not at every bounce, and again on the next throw', () => {
    const fx = new DiceButterfly(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    run(fx, dice, 0.3);
    const ages = fx.flyers.map((f) => f.age);
    assert(ages.every((age) => age > 0.25), 'the butterflies did not take off');
    // A bounce high enough to count as another landing.
    dropOnto(fx, dice, 0.4, 0);
    assert(fx.flyers.every((f, i) => f.age > ages[i]), 'a bounce sent the butterflies off a second time');
    run(fx, dice, B.flightSeconds);
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    run(fx, dice, 0.1);
    assertEqual(flying(fx).length, B.flyers, 'thrown again, no butterflies');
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
});
