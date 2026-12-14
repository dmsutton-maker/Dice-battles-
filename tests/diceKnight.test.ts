import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { DiceKnight } from '../src/dice/diceKnight';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { dieFacePixels, dieFaceSampler, FACE_FRAMES, patternPixels, sheetToCube, STICKER_FRACTION } from '../src/dice/patterns';
import {
  BELT_HALF,
  fleurAt,
  KNIGHT_LIPS,
  KNIGHT_RIVET,
  knightBeltAt,
  knightGoldAt,
  knightOnDie,
  knightRivets,
  paintKnightCard,
} from '../src/dice/paintKnight';
import {
  glowingKnightMaterials,
  KNIGHT_ROLL,
  KNIGHT_SHINE,
  KNIGHT_SWEEP,
  KNIGHT_TICK,
  knightAcross,
  knightFlash,
  knightFlashed,
  knightGlowTexel,
  knightGlowTexture,
  knightLanded,
  knightLap,
  knightRolling,
  knightShineAt,
  knightShineGain,
  knightStreakAt,
} from '../src/dice/knightGlow';
import { TUNING } from '../src/game/tuning';

/*
  The Knight dice: the level 12 Gold die of the season "Shield & Scale"
  (docs/seasons-3-to-8.md), built 13 Dec 2026. One file per die, so two
  dice built side by side never edit the same test file.

  A suit of armor: steel plates laid one over the next, riveted, with a
  belt of antique gold round the die's waist that carries a golden
  fleur-de-lis on every side (paintKnight.ts). The steel catches the
  light in flashes while a die rolls, and where it lands a shine runs
  once round the belt (knightGlow.ts); a rolling die stands a glint off
  itself at every flash, and one that lands strikes a small spark of
  gold off the floor (diceKnight.ts).
*/

const ID = 'knight';
const T = TUNING.knight;
const H = 32;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;
/** Where a sticker ends, and where the collar the painter puts round it ends, in texels from the middle of a side. */
const STICKER = STICKER_FRACTION * 64;
const COLLAR = STICKER + 4.4;
/** The pieces a die owns: two steel glints, then one gold spark. */
const EACH = 3;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

/** The board's clock, kept running across the tests: the tick only cares how far it has moved. */
let clock = 1000;

/** Run the effect, and the shell's own tick beside it, as the scene does each frame. */
function run(fx: DieEffect | null, dice: DieSample[], seconds: number): void {
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    clock += FRAME;
    KNIGHT_TICK(clock);
    fx?.update(FRAME, clock, dice, 1000);
  }
}

/** Let the shell go quiet, so one test's light is not still on the next one's die. */
function calm(): void {
  run(null, [], 2);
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
    run(fx, dice, FRAME);
  }
  d.y = HALF;
  d.vy = 0;
  run(fx, dice, FRAME);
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

/** The pieces of an effect that are showing: which die's, steel or gold, where, and how big. */
function stars(fx: DiceKnight): { die: number; gold: boolean; at: THREE.Vector3; size: number; opacity: number }[] {
  return fx.stars
    .map((m, k) => ({
      die: Math.floor(k / EACH),
      gold: k % EACH === EACH - 1,
      at: m.position.clone(),
      size: m.scale.x,
      opacity: (m.material as THREE.MeshBasicMaterial).opacity,
      visible: m.visible,
    }))
    .filter((s) => s.visible);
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
const fromFaces = (hex: string) =>
  Math.min(...PRISONER_COLORS.map((face) => {
    const a = toLab(hex);
    const b = toLab(face.hex);
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }));
const hexOf = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

/** The point at texel-centre (u, v) of a side, in texels from the die's centre. */
const onSide = (f: number, u: number, v: number) => {
  const F = FACE_FRAMES[f];
  return [0, 1, 2].map((i) => F.n[i] * H + F.u[i] * u + F.v[i] * v);
};
/** Which side a point is on, and how far from that side's middle, in texels. */
const sideOf = (P: readonly number[]) => {
  let f = 0;
  let best = -Infinity;
  FACE_FRAMES.forEach((F, i) => {
    const along = P[0] * F.n[0] + P[1] * F.n[1] + P[2] * F.n[2];
    if (along > best) {
      best = along;
      f = i;
    }
  });
  const F = FACE_FRAMES[f];
  const u = P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2];
  const v = P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2];
  return { f, fromMiddle: Math.hypot(u, v) };
};
const lum = (px: ArrayLike<number>, i: number) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
/** Is this pixel the gold of the belt or the crest, rather than steel? */
const golden = (px: ArrayLike<number>, i: number) => px[i] > 90 && px[i] - px[i + 2] > 40;
/** The point of the die that texel (x, y) of a side's picture shows: the die's own unfolding. */
const texelPoint = (f: number) => dieFaceSampler((sx, sy) => sheetToCube(sx, sy), f);
/** Every texel centre of the die, with the side it is on. */
function everyTexel(each: (P: number[], f: number, u: number, v: number) => void): void {
  for (let f = 0; f < 6; f++) {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) each(onSide(f, x + 0.5 - H, y + 0.5 - H), f, x + 0.5 - H, y + 0.5 - H);
  }
}
/** The twelve edges of the die, as pairs of sides that meet. */
const EDGES: [number, number][] = [];
for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) if (a >> 1 !== b >> 1) EDGES.push([a, b]);

suite('knight dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.name, 'Knight', 'its name');
    assertEqual(skin.body, '#7d8794', "the plan's brushed steel");
    assertEqual(skin.effect, ID, 'the wrong effect');
    assert(skin.pass === true, 'not a pass die');
    assertEqual(skin.price, undefined, 'for sale');
    assert(PASS_SKINS.includes(skin), 'not listed with the pass dice');
    assert(!STORE_SKINS.includes(skin) && !LADDER_SKINS.includes(skin), 'on the shelf or the ladder');
  });

  test('no color its painter mixes could be mistaken for a face, and the gold is antique, not Yellow', () => {
    /*
      screen.test.ts reads every hex between COLOR_PAINTERS and COLOR_IDS
      in patterns.ts. This painter lives in its own file, which that scan
      never opens, so the same rule (ΔLab over 12 from all six faces) is
      held here.
    */
    const source = readFileSync('src/dice/paintKnight.ts', 'utf8');
    const hexes = [...new Set(source.match(/#[0-9a-f]{6}/g) ?? [])];
    assert(hexes.length >= 10, `only ${hexes.length} colors found in the painter: the scan is broken`);
    let tightest = Infinity;
    for (const hex of hexes) {
      const d = fromFaces(hex);
      tightest = Math.min(tightest, d);
      assert(d > 12, `the painter mixes ${hex}, only ΔLab ${d.toFixed(1)} from a face`);
    }
    assert(hexes.includes('#b08a3a'), "the plan's antique gold is not in the painter");
    // Gold is the one color here with a face near it: every gold keeps well clear of Yellow and Orange.
    for (const hex of hexes) {
      const n = parseInt(hex.slice(1), 16);
      if (((n >> 16) & 255) - (n & 255) < 60) continue;
      assert(fromFaces(hex) > 35, `the gold ${hex} is only ΔLab ${fromFaces(hex).toFixed(1)} from a face`);
    }
    // And what is actually painted, mixed: no texel of any side is near a face either.
    const skin = skinById(ID);
    let nearest = Infinity;
    for (let f = 0; f < 6; f++) {
      const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, f);
      for (let i = 0; i < px.length; i += 3 * 7) nearest = Math.min(nearest, fromFaces(hexOf(px[i], px[i + 1], px[i + 2])));
    }
    assert(nearest > 25, `a painted texel is only ΔLab ${nearest.toFixed(1)} from a face`);
    note(`knight dice: ${hexes.length} painted colors, the tightest ΔLab ${tightest.toFixed(1)} from a face; the nearest painted texel ${nearest.toFixed(1)}`);
  });

  test('the shelf card has the crest in the middle: a gold fleur-de-lis, tip up', () => {
    const skin = skinById(ID);
    const shell = patternPixels(skin.pattern as never, skin.body, skin.body);
    const card = shell.slice();
    paintKnightCard(card);
    let changed = 0;
    for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) if (Math.abs(lum(card, (y * 64 + x) * 3) - lum(shell, (y * 64 + x) * 3)) > 25) changed++;
    assert(changed > 120, `the card paints nothing in the middle (${changed} of 256 pixels changed): a collar round nothing`);
    // Gold pixels in a box of the card, given in the fleur's own terms: x across from its middle, y up.
    const gold = (x0: number, x1: number, y0: number, y1: number) => {
      let n = 0;
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const lx = Math.abs(x + 0.5 - H);
          const ly = H - (y + 0.5);
          if (lx >= x0 && lx < x1 && ly >= y0 && ly < y1 && golden(card, (y * 64 + x) * 3)) n++;
        }
      }
      return n;
    };
    // The spear stands alone above the side petals; the side petals curl out at its shoulders; the feet splay below.
    assert(gold(0, 3, 12, 17) >= 6, 'the spear of the fleur is missing from the top of the card');
    assertEqual(gold(5, 10, 12.5, 18), 0, 'there is gold beside the tip of the spear: the fleur is upside down, or is not one');
    assert(gold(8, 18, 2, 10) >= 30, 'the side petals do not curl out at the shoulders');
    assert(gold(5, 12, -15, -9) >= 12, 'the feet do not splay out at the bottom');
    // Outside the boss the card is the side of the die, untouched.
    let same = 0;
    let outside = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        if (Math.hypot(x - 31.5, y - 31.5) < 26) continue;
        outside++;
        const i = (y * 64 + x) * 3;
        if (card[i] === shell[i] && card[i + 1] === shell[i + 1] && card[i + 2] === shell[i + 2]) same++;
      }
    }
    assertEqual(same, outside, 'the card repaints the armor round the crest');
  });
});

suite('knight dice · the armor on the shell', () => {
  test('every side has steel plates, rivets, the gold belt and a crest that shows past it', () => {
    const skin = skinById(ID);
    const rivets = knightRivets(COLLAR);
    assert(rivets.length >= 20, `only ${rivets.length} rivets on the whole die`);
    for (let f = 0; f < 6; f++) {
      const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, f);
      let gold = 0;
      let bright = 0;
      let dark = 0;
      for (let i = 0; i < px.length; i += 3) {
        if (golden(px, i)) gold++;
        else if (lum(px, i) > 190) bright++;
        else if (lum(px, i) < 70) dark++;
      }
      const share = gold / 4096;
      assert(share > 0.05 && share < 0.3, `side ${f}: ${(share * 100).toFixed(1)}% of it is gold`);
      assert(bright > 150, `side ${f}: only ${bright} texels of steel in full light: no lips, no polish`);
      assert(dark > 500, `side ${f}: only ${dark} dark texels: no shadow under a lip, no blued plate`);
      // The crest: clear of the sticker, and most of it standing outside the belt.
      let crest = 0;
      let past = 0;
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const u = x + 0.5 - H;
          const v = y + 0.5 - H;
          if (Math.hypot(u, v) < COLLAR) continue;
          const g = knightGoldAt(onSide(f, u, v));
          if (g.crest < 0) crest++;
          if (g.crest < 0 && g.band > 0.5) past++;
        }
      }
      assert(crest >= 110, `side ${f}: the crest is only ${crest} texels clear of the sticker`);
      assert(past >= 60, `side ${f}: only ${past} texels of the crest show past the belt`);
      const here = rivets.filter((C) => sideOf(C).f === f);
      assert(here.length >= 3, `side ${f}: only ${here.length} rivets`);
    }
    // No rivet under a sticker or its collar, on the gold, or on top of another.
    for (const C of rivets) {
      assert(sideOf(C).fromMiddle > COLLAR + KNIGHT_RIVET, 'a rivet is under a sticker or its collar');
      assert(knightGoldAt(C).d > KNIGHT_RIVET + 1, 'a rivet is on the gold');
      assert(Math.max(Math.abs(C[0]), Math.abs(C[1]), Math.abs(C[2])) > H - 0.01, 'a rivet is not on the surface of the die');
      for (const D of rivets) {
        if (D === C) continue;
        assert(Math.hypot(C[0] - D[0], C[1] - D[1], C[2] - D[2]) > KNIGHT_RIVET * 2, 'two rivets are on top of each other');
      }
    }
    note(`knight dice: ${rivets.length} rivets`);
  });

  test('the belt is one band right round the die, over six edges, and never under a sticker', () => {
    const seen = new Set<number>();
    let crossings = 0;
    let last = -1;
    let nearest = Infinity;
    const STEPS = 720;
    for (let n = 0; n <= STEPS; n++) {
      // Started between two edges, so that the first and the last step are on one side.
      const P = knightOnDie(0, (n / STEPS) * Math.PI * 2 - Math.PI + 0.3);
      const belt = knightBeltAt(P);
      assert(Math.abs(belt.off) < 0.05, 'the middle line of the belt is not where the belt is painted');
      assert(knightGoldAt(P).band < -BELT_HALF + 0.1, 'the middle of the belt is not gold');
      const where = sideOf(P);
      seen.add(where.f);
      if (last >= 0 && where.f !== last) crossings++;
      last = where.f;
      nearest = Math.min(nearest, where.fromMiddle);
    }
    assertEqual(seen.size, 6, 'the belt misses a side');
    assertEqual(crossings, 6, 'the belt does not go over six edges');
    assert(nearest > STICKER + 1, `the middle of the belt comes within ${nearest.toFixed(1)} texels of the middle of a side: under the sticker`);
    assert(nearest < COLLAR + 6, 'the belt hugs the edges: the corner it leaves for the crest is too small');
    // And it is as wide on one side of an edge as on the other.
    let worst = 0;
    for (const [a, b] of EDGES) {
      const na = FACE_FRAMES[a].n;
      const nb = FACE_FRAMES[b].n;
      const free = [0, 1, 2].find((i) => na[i] === 0 && nb[i] === 0) ?? 0;
      for (let s = -28; s <= 28; s += 0.5) {
        const E = [0, 1, 2].map((i) => (i === free ? s : (na[i] + nb[i]) * H));
        const A = E.map((v, i) => v - nb[i] * 0.5);
        const B = E.map((v, i) => v - na[i] * 0.5);
        const ga = knightGoldAt(A);
        const gb = knightGoldAt(B);
        worst = Math.max(worst, Math.abs(knightBeltAt(A).q - knightBeltAt(B).q));
        if (Math.abs(ga.band) < 6) assert(Math.abs(ga.band - gb.band) < 1.2, `the belt jumps ${(ga.band - gb.band).toFixed(2)} texels over an edge`);
      }
    }
    assert(worst < 1, `the plates jump ${worst.toFixed(2)} texels over an edge`);
    note(`knight dice: the plates step at most ${worst.toFixed(2)} texels over an edge for points a texel apart`);
  });

  test('the plates lie one over the next: a bright lip, and a shadow under it on the plate below', () => {
    const skin = skinById(ID);
    /*
      Measured in bulk on one side: over every texel clear of the
      sticker, the gold and the rivets, the steel just above a lip is
      far lighter than the steel just under it.
    */
    const rivets = knightRivets(COLLAR);
    const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, 4);
    const at = texelPoint(4);
    // The picture and the die agree on where the gold is, texel for texel.
    let hit = 0;
    let counted = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const P = at(x, y);
        const g = knightGoldAt(P);
        if (sideOf(P).fromMiddle < COLLAR + 1 || Math.abs(g.d) < 1.2) continue;
        counted++;
        if ((g.d < 0) === golden(px, (y * 64 + x) * 3)) hit++;
      }
    }
    assert(hit > counted * 0.97, `the paint of +Z puts its gold where knightGoldAt says on only ${hit} of ${counted} texels`);
    let above = 0;
    let aboveN = 0;
    let under = 0;
    let underN = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const P = at(x, y);
        if (sideOf(P).fromMiddle < COLLAR + 3) continue;
        if (knightGoldAt(P).d < 4) continue;
        if (rivets.some((C) => Math.hypot(P[0] - C[0], P[1] - C[1], P[2] - C[2]) < KNIGHT_RIVET + 2)) continue;
        const q = Math.abs(knightBeltAt(P).q);
        for (const lip of KNIGHT_LIPS) {
          if (q > lip + 0.5 && q < lip + 1.8) {
            above += lum(px, (y * 64 + x) * 3);
            aboveN++;
          }
          if (q < lip - 1.6 && q > lip - 3.4) {
            under += lum(px, (y * 64 + x) * 3);
            underN++;
          }
        }
      }
    }
    assert(aboveN > 40 && underN > 40, `too little of +Z is beside a lip to measure (${aboveN}, ${underN})`);
    const lit = above / aboveN;
    const shaded = under / underN;
    assert(lit - shaded > 60, `a lip is ${lit.toFixed(0)} and the steel under it ${shaded.toFixed(0)}: the plates are flat`);
    note(`knight dice: a lip is ${lit.toFixed(0)}, the plate under it ${shaded.toFixed(0)}`);
  });

  test('the crest is a fleur-de-lis: a spear between two petals that curl out, tied, with feet', () => {
    // The same either side of its middle.
    for (let y = -8; y <= 9; y += 0.7) for (let x = 0.3; x < 9; x += 0.7) assert(Math.abs(fleurAt(x, y) - fleurAt(-x, y)) < 1e-9, 'the fleur is lopsided');
    assert(fleurAt(0, 8) < 0 && fleurAt(0, 4) < 0 && fleurAt(0, 0) < 0, 'no spear up the middle');
    assert(fleurAt(0, 9.6) > 0 && fleurAt(0, -8.4) > 0, 'the fleur has no top or no bottom');
    // The spear stands clear above the side petals...
    assert(fleurAt(5, 7.5) > 1 && fleurAt(3, 8) > 1, 'the side petals are as tall as the spear');
    // ...there is a gap between it and each of them...
    assert(fleurAt(2.5, 4.4) > 0.5, 'the side petals run into the spear: a blob, not three petals');
    // ...each curls over (gold at its top and on its outside, and a hollow inside the curl)...
    assert(fleurAt(6, 4.7) < 0 && fleurAt(7.9, 2.8) < 0 && fleurAt(7.25, 1.3) < 0, 'a side petal does not curl over and out');
    assert(fleurAt(6, 2.8) > 0.4, 'the curl of a side petal is filled in');
    // ...a band ties the three, and each has a foot below it.
    assert(fleurAt(3, -2.3) < 0 && fleurAt(0, -2.3) < 0, 'nothing ties the petals');
    assert(fleurAt(0, -6.5) < 0 && fleurAt(4.6, -6.2) < 0, 'the fleur has no feet');
    assert(fleurAt(2.6, -6.6) > 0.3, 'the feet run together');
    // On the die it points into the corner of its side: its tip is further from the middle than its tie.
    for (let f = 0; f < 6; f++) {
      let tip = 0;
      let reach = 0;
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const u = x + 0.5 - H;
          const v = y + 0.5 - H;
          if (knightGoldAt(onSide(f, u, v)).crest < 0) {
            tip = Math.max(tip, Math.hypot(u, v));
            reach = Math.max(reach, Math.min(H - Math.abs(u), H - Math.abs(v)) < 1.5 ? 1 : 0);
          }
        }
      }
      assert(tip > 37 && tip < 43.5, `side ${f}: the crest reaches ${tip.toFixed(1)} texels from the middle of a side whose corner is 45 away`);
      assertEqual(reach, 0, `side ${f}: the crest runs off the edge of its side`);
    }
  });
});

suite('knight dice · the light on the shell', () => {
  test('a rolling die catches the light about three times a second, unevenly, both ways across, and one at rest hardly at all', () => {
    const starts: number[] = [];
    const ways = new Set<string>();
    let on = false;
    let weak = 0;
    for (let t = 0; t < 40; t += 1 / 240) {
      const f = knightFlash(500 + t, 1);
      if (f.gain > 0 && !on) {
        starts.push(t);
        ways.add(f.at < 0.5 ? 'out' : 'back');
        assertEqual(f.gain, 1, 'a rolling die flashes at less than full');
      }
      if (f.gain > 0) assert(f.at >= -0.31 && f.at <= 1.31, `the streak is at ${f.at}: off the die altogether`);
      on = f.gain > 0;
      const idle = knightFlash(500 + t, 0);
      if (idle.gain > 0) {
        weak++;
        assertEqual(idle.gain, T.idleGain, 'a die at rest flashes as hard as a rolling one');
      }
    }
    const rate = starts.length / 40;
    assert(rate > 2 && rate < 3.4, `${rate.toFixed(2)} flashes a second on a rolling die`);
    assertEqual(ways.size, 2, 'every flash crosses the die the same way');
    const gaps = starts.slice(1).map((s, i) => s - starts[i]);
    const even = gaps.filter((g) => Math.abs(g - 1 / T.glintsPerSecond) < 0.01).length;
    assert(even < gaps.length * 0.2, `${even} of ${gaps.length} gaps are exactly a beat: a lighthouse`);
    assert(Math.max(...gaps) < 1.5, `${Math.max(...gaps).toFixed(2)} seconds of a rolling die with no flash`);
    // At rest: a few faint ones, and most of the time nothing.
    const share = weak / (40 * 240);
    assert(share > 0.005 && share < 0.12, `a die at rest is flashing ${(share * 100).toFixed(1)}% of the time`);
    assert(T.idleGain <= 0.4, 'the glint of a die at rest is as bright as a flash');
    // A flash is over well inside its beat, so there is dark between two: never a strobe.
    assert(T.sweepSeconds + T.glintJitter / T.glintsPerSecond <= 1 / T.glintsPerSecond + 0.14, 'one flash runs into the next');
    assert(T.glintsPerSecond <= 4, 'more than four flashes a second is a strobe');
  });

  test('a flash is a streak that crosses the die, and the shine has a head, a tail behind it and nothing in front', () => {
    assertEqual(knightStreakAt(0.4, 0.4), 1, 'the middle of the streak is not full');
    assert(knightStreakAt(0.4, 0.4 + T.sweepWidth) < 0.4 && knightStreakAt(0.4, 0.4 - T.sweepWidth) < 0.4, 'the streak has no edge');
    assert(knightStreakAt(0.4, 0.4 + T.sweepWidth * 3) < 0.001, 'the streak lights the whole die');
    assert(T.sweepWidth < 0.25, 'the streak is as wide as a quarter of the die: a wash, not a streak');
    // Across the die: every corner is somewhere between 0 and 1, and two opposite corners are at the ends.
    const corners: number[] = [];
    for (const x of [-H, H]) for (const y of [-H, H]) for (const z of [-H, H]) corners.push(knightAcross([x, y, z]));
    assert(Math.min(...corners) < 0.001 && Math.max(...corners) > 0.999, 'the streak does not cross the whole die');
    assert(corners.every((c) => c >= -1e-9 && c <= 1 + 1e-9), 'a corner is off the scale');
    // Not along the plates: the streak has to cut across them to be seen moving over them.
    const along = Math.abs(knightAcross([H, H, H]) - knightAcross([-H, -H, -H]));
    assert(along < 0.75, 'the streak runs along the diagonal the plates ring: it would light one plate at a time');
    // The shine.
    assertEqual(knightShineAt(1, 1), 1, 'the head of the shine is not full');
    assert(knightShineAt(1, 1 + 0.8) === 0, 'there is shine in front of the head');
    assert(knightShineAt(1, 1 - 0.8) > 0.15 && knightShineAt(1, 1 - 0.8) < T.shineTail, 'no tail behind the head');
    assert(knightShineAt(1, 1 - 0.8) > knightShineAt(1, 1 - 1.4), 'the tail does not fade');
    assertEqual(knightShineAt(1, 1 + Math.PI), 0, 'the far side of the belt is lit');
    assert(Math.abs(knightShineAt(3, 3 - 0.5) - knightShineAt(3 - Math.PI * 2, 3 - 0.5)) < 1e-9, 'the shine jumps where the angle goes round');
    assertEqual(knightShineGain(0), 0, 'the shine starts with a bang');
    assertEqual(knightShineGain(0.3), 1, 'the shine is not full a third of the way round');
    assert(knightShineGain(0.95) > 0 && knightShineGain(0.95) < 0.5, 'the shine does not come home softly');
    assertEqual(knightShineGain(1), 0, 'the shine never ends');
  });

  test('the steel flashes while a die rolls, sleeps when it stops, and the belt shines once round when it lands', () => {
    calm();
    assertEqual(KNIGHT_ROLL.value, 0, 'the steel flashes with nothing rolling');
    assertEqual(knightLap(), 1, 'the belt shines with nothing landing');
    assertEqual(KNIGHT_SHINE.value.z, 0, 'the belt is lit with nothing landing');
    for (let k = 0; k < 20; k++) {
      knightRolling();
      clock += FRAME;
      KNIGHT_TICK(clock);
    }
    assertEqual(KNIGHT_ROLL.value, 1, 'a third of a second of rolling and the steel is not flashing');
    // What the shader is handed is what the clock says.
    const before = knightFlashed();
    let lit = 0;
    let dark = 0;
    for (let k = 0; k < 240; k++) {
      knightRolling();
      clock += FRAME;
      KNIGHT_TICK(clock);
      const now = knightFlash(clock, 1);
      if (now.gain > 0) {
        lit++;
        assert(Math.abs(KNIGHT_SWEEP.value.x - now.at) < 1e-6 && KNIGHT_SWEEP.value.y === now.gain, 'the shader is not handed the flash the clock says');
      } else {
        dark++;
        assert(KNIGHT_SWEEP.value.y === 0 && KNIGHT_SWEEP.value.x < -5, 'steel that is not flashing is not dark');
      }
    }
    assert(lit > 60 && dark > 20, `four seconds of rolling: the steel was lit on ${lit} frames and dark on ${dark}`);
    const counted = knightFlashed() - before;
    assert(counted >= 7 && counted <= 14, `${counted} flashes were counted in four seconds of rolling`);
    // Not said: it dies away by itself, so nothing can leave it stuck on.
    run(null, [], T.calmSeconds + 0.1);
    assertEqual(KNIGHT_ROLL.value, 0, 'the steel is still flashing after the dice stopped');
    // The faint glint of a die at rest is not counted: it stands no glint off the die.
    const resting = knightFlashed();
    run(null, [], 20);
    assertEqual(knightFlashed(), resting, 'the glint of a die at rest is counted as a flash');
    // Landing: the shine sets off, goes once round, and is over.
    knightLanded();
    assertEqual(knightLap(), 0, 'landing does not start the shine');
    const heads: number[] = [];
    for (let k = 0; k < Math.round(T.lapSeconds / FRAME) - 2; k++) {
      run(null, [], FRAME);
      const s = KNIGHT_SHINE.value;
      assert(Math.abs(Math.hypot(s.x, s.y) - 1) < 1e-6, 'the head of the shine is not a place on the belt');
      heads.push(Math.atan2(s.y, s.x));
      if (k > 6 && k < 30) assertEqual(s.z, 1, 'the shine is not full on its way round');
    }
    // Always onward, and right round: the turns add up to a whole circle.
    let turned = 0;
    for (let k = 1; k < heads.length; k++) {
      const step = ((heads[k] - heads[k - 1] + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      assert(step > 0, 'the shine runs backward');
      turned += step;
    }
    assert(turned > Math.PI * 1.85 && turned < Math.PI * 2, `the shine went ${(turned / Math.PI / 2).toFixed(2)} of the way round`);
    run(null, [], 0.1);
    assertEqual(knightLap(), 1, 'the shine goes round more than once');
    assertEqual(KNIGHT_SHINE.value.z, 0, 'the shine never ends');
    // A second die coming down early in the lap shares it; late, it is sent round again for that die.
    knightLanded();
    run(null, [], T.lapSeconds * T.lapAgain * 0.5);
    const early = knightLap();
    knightLanded(false);
    assertEqual(knightLap(), early, 'a second die landing straight after the first started the shine again');
    run(null, [], T.lapSeconds * 0.4);
    assert(knightLap() > T.lapAgain, 'the test is not past the point of sharing');
    knightLanded(false);
    assertEqual(knightLap(), 0, 'a second die landing late has no shine of its own');
    // A jump in the clock (the board starting again after a menu) is no time at all.
    clock += 500;
    KNIGHT_TICK(clock);
    assert(knightLap() < 0.2, 'a jump in the clock ate the shine');
    calm();
  });

  test('three still has the hooks the light is spliced into, and every side shares one clock', () => {
    const frag = THREE.ShaderLib.basic.fragmentShader;
    assert(frag.includes('#include <map_fragment>'), 'MeshBasicMaterial lost its map chunk');
    const materials = glowingKnightMaterials({}, '#7d8794');
    assertEqual(materials.length, 6, 'six sides');
    const compiled = materials.map((m) => {
      const shader = { uniforms: {} as Record<string, { value: unknown }>, fragmentShader: frag, vertexShader: '' };
      m.onBeforeCompile(shader as never, undefined as never);
      return shader;
    });
    for (const shader of compiled) {
      const src = shader.fragmentShader;
      assert(/uniform sampler2D uKnightMap;/.test(src) && /texture2D\(uKnightMap, vMapUv\)/.test(src), 'the light map is not declared or not read');
      assert(/uniform vec2 uKnightSweep;/.test(src) && /km\.b - uKnightSweep\.x/.test(src) && /uKnightSweep\.y \* exp\(/.test(src), 'the flash does not reach the shader');
      assert(/uniform vec3 uKnightShine;/.test(src) && /dot\(where, uKnightShine\.xy\)/.test(src) && /uKnightShine\.z/.test(src), 'the shine does not reach the shader');
      // Polished steel is the pale paint: the dark lines between the plates must stay dark.
      assert(/float polish = smoothstep\(/.test(src) && /polish \* [0-9.]+\)/.test(src), 'the flash no longer tells polished steel from the dark between the plates');
      // Only gold shines (green), and the steel's white is kept off it.
      assert(/float gold = km\.g \* uKnightShine\.z;/.test(src) && /\* \(1\.0 - km\.g\)/.test(src), 'the shine is no longer kept to the gold, or the white to the steel');
      const body = src.slice(src.indexOf('uKnightMap, vMapUv'), src.indexOf('#endif', src.indexOf('uKnightMap, vMapUv')));
      assert(!/pow\(/.test(body), 'a power in the light: a power of nought is not the same on every phone');
      assert(!/atan\(/.test(body), 'an angle worked out in the shader: it jumps where it goes round');
      assert(!/NaN|undefined/.test(src), 'a number from tuning.ts did not make it into the shader');
      // The gold where the shine is: pale gold. Red over green over blue, and blue far from nought, which is what Yellow is.
      const lit = src.match(/vec3\(([0-9.]+), ([0-9.]+), ([0-9.]+)\), min\(1\.0, gold \* shine/);
      if (!lit) throw new Error('the shader no longer says what color the shine is');
      const [r, g, b] = lit.slice(1).map(Number);
      assert(r > g && g > b && b > 0.3 && r > 0.85, `the shine is ${r}, ${g}, ${b}: not pale gold`);
    }
    assert(fromFaces('#f4e3ae') > 40, 'the pale gold of the shine is near a face');
    assert(compiled[0].uniforms.uKnightSweep === compiled[4].uniforms.uKnightSweep, 'the sides flash separately');
    assert(compiled[0].uniforms.uKnightShine === compiled[3].uniforms.uKnightShine, 'the sides shine separately');
    assert(compiled[0].uniforms.uKnightSweep.value === KNIGHT_SWEEP.value, 'the shader is not handed the numbers the tick writes');
    assert(compiled[0].uniforms.uKnightMap !== compiled[1].uniforms.uKnightMap, 'two sides share one map');
    assertEqual(new Set(materials.map((m) => m.customProgramCacheKey())).size, 1, 'the six sides do not share one shader program');
  });

  test('every side has a light map: gold where the paint is gold, written as data and never averaged', () => {
    const skin = skinById(ID);
    for (let face = 0; face < 6; face++) {
      const t = knightGlowTexture(face) as THREE.DataTexture;
      const img = t.image as { data: Uint8Array; width: number; height: number };
      assertEqual(img.width, 64, `side ${face} map width`);
      const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, face);
      let gold = 0;
      let full = 0;
      let agree = 0;
      const across = new Set<number>();
      for (let i = 0; i < 4096; i++) {
        const g = img.data[i * 4 + 1];
        if (g > 128) gold++;
        if (g > 240) full++;
        if (g > 240 && golden(px, i * 3)) agree++;
        across.add(img.data[i * 4 + 2] >> 4);
      }
      const share = gold / 4096;
      assert(share > 0.04 && share < 0.3, `side ${face}: ${(share * 100).toFixed(1)}% of the map is gold`);
      assert(agree > full * 0.97, `side ${face}: the map's gold is not where the paint's gold is (${agree} of ${full} texels)`);
      assert(across.size >= 8, `side ${face}: the streak would cross it in ${across.size} steps`);
      assertEqual(t.generateMipmaps, false, `side ${face}: the map has mipmaps`);
      assertEqual(t.colorSpace, THREE.NoColorSpace, `side ${face}: the map is treated as color`);
      assert(knightGlowTexture(face) === t, `side ${face}: the map is painted again every time it is asked for`);
    }
    // No gold is lit under a sticker or on its collar: the paint has the collar there.
    everyTexel((P, f, u, v) => {
      if (Math.hypot(u, v) < COLLAR) assertEqual(knightGlowTexel(P, COLLAR, FACE_FRAMES[f])[1], 0, 'gold is lit under a sticker');
    });
    // The place round the belt is written as a direction: read back, it is the angle, with no jump anywhere.
    let worst = 0;
    everyTexel((P, f) => {
      const texel = knightGlowTexel(P, COLLAR, FACE_FRAMES[f]);
      const back = Math.atan2(texel[3] / 255 - 0.5, texel[0] / 255 - 0.5);
      const off = Math.abs(((back - knightBeltAt(P).phi + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      worst = Math.max(worst, off);
    });
    assert(worst < 0.02, `the angle round the belt reads back ${worst.toFixed(3)} radians out`);
  });

  test('the light map agrees on both sides of every edge of the die', () => {
    let worstTurn = 0;
    let worstAcross = 0;
    let worstGold = 0;
    for (const [a, b] of EDGES) {
      const na = FACE_FRAMES[a].n;
      const nb = FACE_FRAMES[b].n;
      const free = [0, 1, 2].find((i) => na[i] === 0 && nb[i] === 0) ?? 0;
      for (let s = -29; s <= 29; s += 0.5) {
        const E = [0, 1, 2].map((i) => (i === free ? s : (na[i] + nb[i]) * H));
        const PA = E.map((v, i) => v - nb[i] * 0.5);
        const PB = E.map((v, i) => v - na[i] * 0.5);
        const A = knightGlowTexel(PA, COLLAR, FACE_FRAMES[a]);
        const B = knightGlowTexel(PB, COLLAR, FACE_FRAMES[b]);
        // The angle is only read where there is gold; near the two corners
        // the plates ring it turns fast, and there is no gold there.
        if (Math.min(knightGoldAt(PA).d, knightGoldAt(PB).d) < 8) worstTurn = Math.max(worstTurn, Math.abs(A[0] - B[0]), Math.abs(A[3] - B[3]));
        worstAcross = Math.max(worstAcross, Math.abs(A[2] - B[2]));
        // Compared clear of the belt's own border, where two points a texel apart rightly differ.
        if (Math.abs(knightGoldAt(PA).d) > 1.6 && Math.abs(knightGoldAt(PB).d) > 1.6) worstGold = Math.max(worstGold, Math.abs(A[1] - B[1]));
      }
    }
    assert(worstTurn <= 4, `the place round the belt steps ${worstTurn} of 255 over an edge: the shine would jump`);
    assert(worstAcross <= 4, `the place across the die steps ${worstAcross} of 255 over an edge: the streak would break`);
    assert(worstGold <= 4, `the gold steps ${worstGold} of 255 over an edge: the belt is cut there`);
    note(`knight light map over the edges: angle ${worstTurn}/255, across ${worstAcross}/255, gold ${worstGold}/255`);
  });

  test('the die on the board is the one that flashes, its map is warmed, and the shop card stays a still picture', () => {
    const mesh = readFileSync('src/dice/DieMesh.tsx', 'utf8');
    assert(/pattern === 'knight'\) return glowingKnightMaterials\(/.test(mesh), 'the Knight die does not light up');
    assert(/pattern === 'knight' \? KNIGHT_TICK/.test(mesh), 'nothing moves the light');
    assert(/useSceneryTick\(pattern === 'fish'/.test(mesh), 'the fish are no longer first in the chain of ticks');
    const warm = readFileSync('src/dice/warmPreviews.ts', 'utf8');
    assert(/knightGlowJob\b/.test(warm), 'the light map is not warmed with the rest');
    assert(/die:knight-glow:/.test(warm), 'the light map is not kept between launches with the rest');
    const preview = readFileSync('src/dice/preview.ts', 'utf8');
    assert(!/knightGlow/.test(preview), 'the shop card has started flashing');
    // The painter loads nothing of the game at all: patterns.ts hands it its tools.
    const painter = readFileSync('src/dice/paintKnight.ts', 'utf8');
    const imports = [...painter.matchAll(/^import (type )?.* from '([^']+)'/gm)];
    assert(imports.length >= 1 && imports.every((m) => m[1] === 'type '), 'paintKnight.ts imports something that is not only a type');
  });
});

suite('knight dice · the effect', () => {
  test('a rolling die calls the light and stands a glint off itself, and one at rest calls nothing and shows nothing', () => {
    calm();
    const fx = new DiceKnight(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    fx.thrown();
    let seen = 0;
    let most = 0;
    const before = knightFlashed();
    for (let k = 0; k < 120; k++) {
      run(fx, rolling, FRAME);
      const out = stars(fx);
      most = Math.max(most, out.length);
      for (const s of out) {
        seen++;
        assert(!s.gold, 'a gold spark off a die that has not landed');
        const dx = s.at.x - rolling[0].x;
        const dz = s.at.z - rolling[0].z;
        // At a shoulder of the die: its middle is outside the die's own outline, seen from above.
        assert(Math.hypot(dx, dz) >= HALF * 1.4, 'the heart of a glint sits over a face instead of out past the corner');
        assert(Math.hypot(dx, dz) <= HALF * 1.6, 'a glint is nowhere near its die');
        assert(s.size <= T.glintSize + 1e-6 && s.opacity <= 1, 'a glint is bigger than tuning.ts says');
      }
    }
    assertEqual(KNIGHT_ROLL.value, 1, 'a tumbling die does not call the light');
    assert(knightFlashed() - before >= 3, 'two seconds of rolling and the steel never caught the light');
    assert(seen > 20, `a tumbling die showed a glint on only ${seen} frames of 120`);
    assert(most <= 2, 'more than two glints off one die at once');
    assertEqual(live(fx.pool).length, 0, 'a die that is only rolling sheds something');
    fx.dispose();
    calm();
    const still = new DiceKnight(1);
    run(still, [die(0, 0, false)], 6);
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    assertEqual(stars(still).length, 0, 'a die at rest shows a glint');
    assertEqual(KNIGHT_ROLL.value, 0, 'a die at rest calls the light');
    still.dispose();
  });

  test('a die that stops puts its glint out at once', () => {
    calm();
    const fx = new DiceKnight(1);
    const dice = [die(0, 0, true)];
    dice[0].y = 1.2;
    fx.thrown();
    let k = 0;
    while (stars(fx).length === 0 && k++ < 240) run(fx, dice, FRAME);
    assert(stars(fx).length > 0, 'no glint to put out');
    dice[0].moving = false;
    dice[0].y = HALF;
    run(fx, dice, FRAME);
    assertEqual(stars(fx).filter((s) => !s.gold).length, 0, 'a glint is left standing over a die that has stopped');
    fx.dispose();
    calm();
  });

  test('the glint is a picture of a glint: a pale heart, rays, a sheath of color, nothing round it, and no color of a face', () => {
    const fx = new DiceKnight(1);
    const built = fx as unknown as { steelTexture: THREE.DataTexture; goldTexture: THREE.DataTexture };
    for (const [name, texture] of [['steel', built.steelTexture], ['gold', built.goldTexture]] as const) {
      const img = texture.image as { data: Uint8Array; width: number; height: number };
      const n = img.width;
      assertEqual(img.height, n, `${name}: the picture is not square`);
      const at = (x: number, y: number) => (y * n + x) * 4;
      const mid = at(n / 2, n / 2);
      assertEqual(img.data[mid + 3], 255, `${name}: no heart`);
      assert(lum(img.data, mid) > 215, `${name}: the heart is not pale`);
      // Nothing at the sides of the piece, so the piece has no edge to see...
      for (let i = 0; i < n; i++) {
        for (const j of [at(i, 0), at(i, n - 1), at(0, i), at(n - 1, i)]) assert(img.data[j + 3] <= 12, `${name}: the picture reaches the side of its piece`);
      }
      // ...nor in the four quarters between the long rays, away from the heart.
      for (const [x, y] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) assertEqual(img.data[at(Math.round(x * n), Math.round(y * n)) + 3], 0, `${name}: not a star, a blot`);
      // Four long rays, along the piece's own axes, further than the short ones between them.
      const quarter = Math.round(n * 0.2);
      assert(img.data[at(n / 2, quarter) + 3] > 100 && img.data[at(quarter, n / 2) + 3] > 100, `${name}: no long rays`);
      assert(img.data[at(n / 2, n - quarter) + 3] > 100 && img.data[at(n - quarter, n / 2) + 3] > 100, `${name}: the rays are on one side only`);
      // Every texel that shows keeps clear of the six faces.
      let nearest = Infinity;
      let sheath = 0;
      for (let i = 0; i < img.data.length; i += 4) {
        if (img.data[i + 3] < 100) continue;
        nearest = Math.min(nearest, fromFaces(hexOf(img.data[i], img.data[i + 1], img.data[i + 2])));
        if (lum(img.data, i) < 170) sheath++;
      }
      assert(nearest > 30, `${name}: a color in the glint is only ΔLab ${nearest.toFixed(1)} from a face`);
      // A white star alone is lost on a pale floor: there has to be darker color round it.
      assert(sheath > 40, `${name}: only ${sheath} texels of sheath: nothing to show on a pale floor`);
    }
    // The gold one is gold, and the steel one is not.
    const g = (built.goldTexture.image as { data: Uint8Array }).data;
    const s = (built.steelTexture.image as { data: Uint8Array }).data;
    const edge = (24 * 48 + 14) * 4;
    assert(g[edge] > g[edge + 2] + 40, 'the gold spark is not gold');
    assert(s[edge + 2] >= s[edge], 'the steel glint is not steel');
    fx.dispose();
  });

  test('a spark of gold at its foot and a shine round its belt where it lands, and nothing over the top face once it rests', () => {
    calm();
    const fx = new DiceKnight(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    assert(knightLap() < 0.1, 'landing does not start the shine round the belt');
    const gold = stars(fx).filter((s) => s.gold);
    assertEqual(gold.length, 1, 'no spark of gold where the die came down');
    assert(gold[0].at.y < 0.2, 'the spark is not on the floor');
    const out = Math.hypot(gold[0].at.x, gold[0].at.z);
    assert(out > HALF * 1.2 && out < HALF * 1.6, `the spark is ${(out / HALF).toFixed(2)} die halves from the middle: not at the foot`);
    assert(T.sparkSize <= 0.9, 'the spark is bigger than the die: the plan says small');
    const flecks = live(fx.pool, Kind.GoldFleck);
    assertEqual(flecks.length, T.flecks, 'the flecks of gold are missing');
    assertEqual(live(fx.pool).length, T.flecks, 'something else is shed where it lands');
    // From ONE spot at the foot, flying away from the die: never back over it.
    for (const [x, y, z] of flecks) {
      assert(Math.hypot(x, z) > HALF * 1.15, 'a fleck is born under the die');
      assert(Math.hypot(x - gold[0].at.x, z - gold[0].at.z) < 0.25, 'a fleck is born away from the spark');
      assert(y < 0.3, 'a fleck is born in the air');
    }
    dice[0].moving = false;
    for (let k = 0; k < 12; k++) {
      run(fx, dice, FRAME);
      for (const [x, , z] of live(fx.pool, Kind.GoldFleck)) assert(Math.hypot(x, z) > HALF * 1.15, 'a fleck flew back over the die');
      assertEqual(overTheTop(live(fx.pool)), 0, 'something is over the face on top');
    }
    // The spark is a flash and not a lamp: gone in a third of a second.
    run(fx, dice, T.sparkSeconds);
    assertEqual(stars(fx).length, 0, 'the spark is still showing');
    run(fx, dice, 1.5);
    assertEqual(overTheTop(live(fx.pool)), 0, 'something is sitting over the face on top, which is the roll');
    assertEqual(live(fx.pool).length, 0, 'gold is still in the air two seconds after landing');
    fx.dispose();
    calm();
  });

  test('one spark and one shine a die a throw: a bounce brings no more, and each die has its own', () => {
    calm();
    const fx = new DiceKnight(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    dice[1].y = 2;
    fx.thrown();
    dropOnto(fx, dice, -1, 0);
    assertEqual(live(fx.pool, Kind.GoldFleck).length, T.flecks, 'the first die struck no spark');
    // It bounces: up past the height that counts as airborne, and down again.
    for (const y of [0.9, 1.1, 0.9, HALF]) {
      dice[0].y = y;
      run(fx, dice, FRAME);
    }
    assert(live(fx.pool, Kind.GoldFleck).length <= T.flecks, 'a bounce struck a second spark');
    assertEqual(stars(fx).filter((s) => s.gold).length, 1, 'a bounce struck a second spark');
    // The second die comes down a moment later and has its own.
    const second = dice[1];
    for (let y = 2; y > HALF; y -= 0.15) {
      second.y = y;
      run(fx, dice, FRAME);
    }
    second.y = HALF;
    run(fx, dice, FRAME);
    assertEqual(stars(fx).filter((s) => s.gold).length, 2, 'the second die struck no spark');
    assertEqual(stars(fx).filter((s) => s.gold && s.die === 1).length, 1, 'the second spark is not the second die\'s');
    fx.dispose();
    calm();
  });

  test('a die that is slid and never leaves the floor still has its spark, once, where it stops', () => {
    calm();
    const fx = new DiceKnight(1);
    const dice = [die(0, 0, true)];
    fx.thrown();
    run(fx, dice, 0.3);
    assertEqual(live(fx.pool).length, 0, 'a die sliding along the floor strikes sparks as it goes');
    dice[0].moving = false;
    run(fx, dice, FRAME);
    assertEqual(live(fx.pool, Kind.GoldFleck).length, T.flecks, 'a slid die has no spark where it stops');
    assert(knightLap() < 0.1, 'a slid die has no shine where it stops');
    run(fx, dice, 2);
    assertEqual(live(fx.pool).length, 0, 'a die at rest goes on sparking');
    fx.dispose();
    calm();
  });

  test('in the moat it goes quiet, and the next throw starts it again', () => {
    calm();
    const fx = new DiceKnight(1);
    fx.sank(0, 1, -1);
    const farewell = live(fx.pool).length;
    assertEqual(farewell, T.sinkFlecks, 'the farewell in the moat');
    assert(T.sinkFlecks <= 10, 'the farewell is a show of its own');
    const sunk = die(1, -1, true);
    sunk.y = -0.3;
    run(fx, [sunk], 1);
    assertEqual(KNIGHT_ROLL.value, 0, 'a sunk die is still calling the light');
    assertEqual(stars(fx).length, 0, 'a sunk die shows a glint');
    assert(live(fx.pool).length <= farewell, 'a sunk die is still shedding');
    fx.sank(0, 1, -1);
    assert(live(fx.pool).length <= farewell, 'told twice that it sank, it says goodbye twice');
    fx.fishedOut(0);
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    run(fx, [d], 0.5);
    assertEqual(KNIGHT_ROLL.value, 1, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the moat: only the ice does that');
    fx.dispose();
    calm();
  });

  test('the pool never grows, whatever is asked of it, and everything built is freed', () => {
    const fx = new DiceKnight(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, T.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= T.particles, 'the pool grew');
    // Both dice landing and one sinking fit without one fleck pushing another out.
    assert(T.flecks * 2 + T.sinkFlecks * 2 <= T.particles, 'two dice landing would not fit in the pool');
    // The glints are a fixed handful of pieces sharing one shape and two pictures.
    const built = fx as unknown as {
      starGeometry: THREE.BufferGeometry;
      steelTexture: THREE.Texture;
      goldTexture: THREE.Texture;
      starMaterials: THREE.MeshBasicMaterial[];
    };
    assertEqual(fx.stars.length, 6, 'two glints and a spark a die');
    assert(fx.stars.every((m) => m.geometry === built.starGeometry), 'the pieces do not share one shape');
    assertEqual(built.starMaterials.filter((m) => m.map === built.goldTexture).length, 2, 'one gold spark a die');
    assertEqual(built.starMaterials.filter((m) => m.map === built.steelTexture).length, 4, 'two steel glints a die');
    assert(built.starMaterials.every((m) => m.depthWrite === false && m.transparent), 'a piece writes depth: it would cut a hole in what is behind it');
    let freed = 0;
    built.starGeometry.addEventListener('dispose', () => freed++);
    built.steelTexture.addEventListener('dispose', () => freed++);
    built.goldTexture.addEventListener('dispose', () => freed++);
    built.starMaterials.forEach((m) => m.addEventListener('dispose', () => freed++));
    fx.dispose();
    assertEqual(freed, 3 + built.starMaterials.length, 'dispose() leaves a shape, a picture or a material of the glints behind');
    calm();
  });
});
