import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { DiceThunder } from '../src/dice/diceThunder';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { Kind, ParticlePool } from '../src/dice/particles';
import { dieFacePixels, FACE_FRAMES, patternPixels, STICKER_FRACTION } from '../src/dice/patterns';
import {
  FORK_REACH,
  forkLine,
  paintThunderCard,
  THUNDER_BILLOWS,
  THUNDER_CROSSINGS,
  THUNDER_FORKS,
  thunderForkAt,
} from '../src/dice/paintThunder';
import {
  glowingThunderMaterials,
  THUNDER_FLARE,
  THUNDER_ROLL,
  THUNDER_TICK,
  THUNDER_TIME,
  thunderFlashAt,
  thunderGlowTexture,
  thunderLanded,
  thunderPhase,
  thunderRolling,
  thunderStrikeAt,
} from '../src/dice/thunderGlow';
import { TUNING } from '../src/game/tuning';

/*
  The Thunder dice: the level 12 Gold die of the season "Rumble & Rain"
  (docs/seasons-3-to-8.md), built 11 Dec 2026. One file per die, so two
  dice built side by side never edit the same test file.

  A storm cloud with forks of lightning painted through it; the forks
  are lit on the shell by the GPU while a die rolls and flash where it
  lands (thunderGlow.ts), and a grey cloud puffs out round its foot
  (diceThunder.ts).
*/

const ID = 'thunder';
const T = TUNING.thunder;
const H = 32;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

/** The board's clock, kept running across the tests: the tick only cares how far it has moved. */
let clock = 1000;

/** Run the effect, and the shell's own tick beside it, as the scene does each frame. */
function run(fx: DieEffect | null, dice: DieSample[], seconds: number): void {
  for (let t = 0; t < seconds; t += FRAME) {
    clock += FRAME;
    THUNDER_TICK(clock);
    fx?.update(FRAME, clock, dice, 1000);
  }
}

/** Let the shell go quiet, so one test's lightning is not still on the next one's die. */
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

/** The point at texel-centre (u, v) of a side, in texels from the die's centre. */
const onSide = (f: number, u: number, v: number) => {
  const F = FACE_FRAMES[f];
  return [0, 1, 2].map((i) => F.n[i] * H + F.u[i] * u + F.v[i] * v);
};
const lum = (px: ArrayLike<number>, i: number) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];

suite('thunder dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assertEqual(skin.body, '#2e3448', "not the plan's storm-cloud slate");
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
      held here. The lightning is the one that matters: white-blue, so
      it is never read as the Yellow face.
    */
    const source = readFileSync('src/dice/paintThunder.ts', 'utf8');
    const hexes = [...new Set(source.match(/#[0-9a-f]{6}/g) ?? [])];
    assert(hexes.length >= 8, `only ${hexes.length} colours found in the painter: the scan is broken`);
    assert(hexes.includes('#d8e8ff'), "the lightning is not the plan's white-blue");
    let tightest = Infinity;
    for (const hex of hexes) {
      const d = fromFaces(hex);
      tightest = Math.min(tightest, d);
      assert(d > 12, `the painter mixes ${hex}, only ΔLab ${d.toFixed(1)} from a face`);
    }
    assert(fromFaces(skinById(ID).body) > 28, 'the shell is too near a face colour');
    note(`thunder dice: ${hexes.length} painted colours, the tightest ΔLab ${tightest.toFixed(1)} from a face; the shell ${fromFaces(skinById(ID).body).toFixed(1)}`);
  });

  test('the shelf card has a bolt of lightning in the middle, point down', () => {
    const skin = skinById(ID);
    const shell = patternPixels(skin.pattern as never, skin.body, skin.body);
    const card = shell.slice();
    paintThunderCard(card);
    const middle = (px: number[]) => {
      let sum = 0;
      for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) sum += lum(px, (y * 64 + x) * 3);
      return sum / 256;
    };
    assert(middle(card) - middle(shell) > 25, 'the card paints nothing in the middle: a rim round nothing');
    // The bolt is broad at the top and comes to a point at the bottom.
    const bright = (y0: number, y1: number) => {
      let n = 0;
      for (let y = y0; y < y1; y++) for (let x = 16; x < 48; x++) if (lum(card, (y * 64 + x) * 3) > 215) n++;
      return n;
    };
    const top = bright(18, 24);
    const tip = bright(40, 46);
    assert(top > 20 && tip > 2, `no bolt to see (${top} bright pixels at its top, ${tip} at its tip)`);
    assert(top > tip * 1.8, `the bolt is upside down, or no bolt at all (${top} at the top, ${tip} at the tip)`);
    /*
      The card is the one place a die has an up. It is handed the side
      with its rows upside down (row 0 is the bottom of a side on the die
      and the top of a picture), so the card painter turns it over: the
      light is then on the tops of the clouds, as it is on the die.
    */
    let upright = 0;
    let flipped = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        if (Math.hypot(x - 31.5, y - 31.5) < 24) continue;
        const i = (y * 64 + x) * 3;
        const j = ((63 - y) * 64 + x) * 3;
        if (card[i] === shell[j] && card[i + 1] === shell[j + 1] && card[i + 2] === shell[j + 2]) upright++;
        if (card[i] === shell[i] && card[i + 1] === shell[i + 1] && card[i + 2] === shell[i + 2]) flipped++;
      }
    }
    assert(upright > flipped * 3 && upright > 600, `the card is not the side turned the right way up (${upright} texels upright, ${flipped} not)`);
  });
});

suite('thunder dice · the storm on the shell', () => {
  test('every side has lightning on it and cloud round it, and no side is all cloud', () => {
    assertEqual(THUNDER_FORKS.length, 3, 'three forks');
    assert(THUNDER_BILLOWS >= 40, `only ${THUNDER_BILLOWS} billows of cloud on the whole die`);
    const skin = skinById(ID);
    const per: string[] = [];
    for (let f = 0; f < 6; f++) {
      let onLine = 0;
      const forks = new Set<number>();
      for (let v = -31.5; v < 32; v++) {
        for (let u = -31.5; u < 32; u++) {
          const at = thunderForkAt(onSide(f, u, v));
          if (at && forkLine(at) > 0.5) {
            onLine++;
            forks.add(at.fork);
          }
        }
      }
      assert(onLine >= 60, `side ${f} has only ${onLine} texels of lightning on it`);
      // Cloud is the pale part of the paint; the sky between is dark.
      const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, f);
      let cloud = 0;
      let seen = 0;
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          if (Math.hypot(x - 31.5, y - 31.5) < STICKER_FRACTION * 64 * 1.2) continue;
          seen++;
          const l = lum(px, (y * 64 + x) * 3);
          if (l > 78 && l < 190) cloud++;
        }
      }
      const share = cloud / seen;
      assert(share > 0.2, `side ${f}: only ${(share * 100).toFixed(0)}% of what shows round the sticker is cloud`);
      assert(share < 0.85, `side ${f}: ${(share * 100).toFixed(0)}% cloud leaves no dark sky for the lightning to show against`);
      per.push(`${onLine} lit / ${(share * 100).toFixed(0)}% cloud`);
    }
    note(`thunder dice, side by side: ${per.join(', ')}`);
  });

  test('what the landing flash takes for cloud is the cloud, and the dark sky is left dark', () => {
    /*
      The shader has no map of the clouds: it takes the PALE part of the
      paint for cloud (thunderGlow.ts, CLOUD_FROM and CLOUD_TO, as the
      brightness the shader sees). So the paint has to keep its side of
      that: the sky under the edge, both greys of the cloud over it.
    */
    const seen = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const source = readFileSync('src/dice/paintThunder.ts', 'utf8');
    const named = (name: string) => {
      const m = source.match(new RegExp(`const ${name} = rgb\\('(#[0-9a-f]{6})'\\)`));
      if (!m) throw new Error(`paintThunder.ts has no colour called ${name}`);
      return m[1];
    };
    const glow = readFileSync('src/dice/thunderGlow.ts', 'utf8');
    const from = Number(glow.match(/const CLOUD_FROM = ([0-9.]+);/)?.[1]);
    const to = Number(glow.match(/const CLOUD_TO = ([0-9.]+);/)?.[1]);
    assert(from > 0 && to > from, 'the shader has lost its two measures of cloud');
    for (const sky of ['BODY', 'DEEP', 'RIM']) {
      assert(seen(named(sky)) < from, `${sky} is pale enough for the flash to light it as if it were cloud`);
    }
    assert(seen(named('GREY_LOW')) > from, 'the flash does not reach the darker grey of the cloud at all');
    assert(seen(named('GREY_HIGH')) > to * 0.9, 'the flash only half lights the paler grey of the cloud');
    assert(seen(named('GREY_LIT')) > to, 'the flash does not wholly light the crown of a cloud');
  });

  test('a fork is one line over every edge of the die it crosses', () => {
    /*
      The paint and the light are both measured from the same line
      through space, so a point just inside one side and the point just
      over the edge from it must be on the same fork, on its line, and
      the same way along it: that is what lets a strike run from side to
      side without a jump.
    */
    const IN = 0.6;
    for (let i = 0; i < THUNDER_FORKS.length; i++) {
      const times = THUNDER_CROSSINGS.filter((c) => c.fork === i).length;
      assert(times >= 4, `fork ${i} goes over an edge only ${times} times: it is drawn on a side, not on the die`);
    }
    let worst = 0;
    for (const c of THUNDER_CROSSINGS) {
      const na = FACE_FRAMES[c.a].n;
      const nb = FACE_FRAMES[c.b].n;
      // Not at a corner of the die, where three sides meet and "over the edge" is two places.
      const free = c.p.find((_, i) => na[i] === 0 && nb[i] === 0) ?? 0;
      if (Math.abs(free) > H - 2) continue;
      const P = c.p.map((v, i) => v - nb[i] * IN);
      const Q = c.p.map((v, i) => v - na[i] * IN);
      const a = thunderForkAt(P);
      const b = thunderForkAt(Q);
      if (!a || !b) throw new Error(`a fork is lost at the edge at ${c.p.map((n) => n.toFixed(1))}`);
      assertEqual(a.fork, b.fork, `the fork changes over the edge at ${c.p.map((n) => n.toFixed(1))}`);
      assert(forkLine(a) > 0.5 && forkLine(b) > 0.5, `the line breaks at the edge at ${c.p.map((n) => n.toFixed(1))}`);
      const gap = Math.abs(a.along - b.along) * THUNDER_FORKS[a.fork];
      worst = Math.max(worst, gap);
      assert(gap <= 2 * IN + 0.4, `the fork jumps ${gap.toFixed(2)} texels along itself at the edge at ${c.p.map((n) => n.toFixed(1))}`);
    }
    note(`${THUNDER_CROSSINGS.length} edge crossings; the worst step along a fork is ${worst.toFixed(2)} texels for points ${2 * IN} apart`);
  });

  test('the lightning keeps off the stickers, and no two forks run into each other', () => {
    const r = STICKER_FRACTION * 64;
    for (let f = 0; f < 6; f++) {
      const img = (thunderGlowTexture(f) as THREE.DataTexture).image as { data: Uint8Array };
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const i = (y * 64 + x) * 4;
          const d = Math.hypot(x - 31.5, y - 31.5);
          if (d < r * 1.08) {
            assert(img.data[i + 2] === 0 && img.data[i + 3] === 0, `side ${f}: the light reaches the sticker at (${x}, ${y})`);
            const at = thunderForkAt(onSide(f, x - 31.5, y - 31.5));
            assert(!at || forkLine(at) === 0, `side ${f}: a fork is painted under the sticker at (${x}, ${y})`);
          }
          // Where the map is lit, the texel beside it is on the same
          // fork: the shader blends neighbouring texels, and blending
          // two forks' clocks would flicker along the join.
          if (img.data[i + 3] === 0) continue;
          for (const [dx, dy] of [[1, 0], [0, 1]]) {
            if (x + dx > 63 || y + dy > 63) continue;
            const j = ((y + dy) * 64 + x + dx) * 4;
            if (img.data[j + 3] === 0) continue;
            assertEqual(img.data[j + 1], img.data[i + 1], `side ${f}: two forks meet at (${x}, ${y})`);
          }
        }
      }
    }
    assert(FORK_REACH >= 4 && FORK_REACH <= 7, 'the reach of a fork has been changed without looking at this test');
  });
});

suite('thunder dice · the light on the shell', () => {
  test('a strike runs from the root of a fork to its tips, and fades behind', () => {
    // Dark until the light has got that far along.
    assertEqual(thunderStrikeAt(0.05, 0.9), 0, 'the tip is alight before the strike has reached it');
    assert(thunderStrikeAt(0.001, 0) > 1.2, 'the root does not light the moment the strike starts');
    assert(thunderStrikeAt(T.runShare + 0.001, 1) > 1.2, 'the tip does not light when the strike arrives');
    assert(thunderStrikeAt(T.runShare * 0.5, 1) === 0, 'the tip lights before the strike arrives');
    // Fading, and all but gone before the next strike.
    assert(thunderStrikeAt(0.3, 0) < thunderStrikeAt(0.05, 0), 'a struck fork does not fade');
    assert(thunderStrikeAt(0.95, 0) < 0.03, 'a fork is still alight when its next strike starts');
    for (let c = 0; c <= 1; c += 0.01) {
      for (let a = 0; a <= 1; a += 0.1) {
        const v = thunderStrikeAt(c, a);
        assert(v >= 0 && v <= 1.6, `a strike of ${v.toFixed(2)} at ${c.toFixed(2)}, ${a.toFixed(1)}`);
      }
    }
    // The forks are set apart in time, so they do not all fire together.
    const phases = THUNDER_FORKS.map((_, i) => thunderPhase(i));
    assertEqual(new Set(phases).size, THUNDER_FORKS.length, 'two forks strike in step');
    assert(phases.every((p) => p > 0 && p < 1), 'a fork has no place on the clock');
  });

  test('the landing flash is on every fork at once, and a bead of light runs out along it', () => {
    for (let a = 0; a <= 1; a += 0.05) {
      assert(thunderFlashAt(1, a) >= 0.75, `the flash misses the fork at ${a.toFixed(2)} along`);
      assertEqual(thunderFlashAt(0, a), 0, 'a fork is still flashing after the flash has gone');
    }
    const brightestAt = (flare: number) => {
      let best = 0;
      let at = 0;
      for (let a = 0; a <= 1; a += 0.01) {
        const v = thunderFlashAt(flare, a);
        if (v > best) {
          best = v;
          at = a;
        }
      }
      return at;
    };
    assert(brightestAt(0.9) < brightestAt(0.5), 'the bead of light does not run out from the root');
    assert(thunderFlashAt(1, 0) <= 1.5, 'the flash is brighter than the shader allows');
  });

  test('the forks crackle while a die rolls, sleep when it stops, and flash once when it lands', () => {
    calm();
    assertEqual(THUNDER_ROLL.value, 0, 'the forks crackle with nothing rolling');
    assertEqual(THUNDER_FLARE.value, 0, 'the forks flash with nothing landing');
    // Rolling: said every frame, the crackle comes up fast.
    for (let k = 0; k < 20; k++) {
      thunderRolling();
      clock += FRAME;
      THUNDER_TICK(clock);
    }
    assertEqual(THUNDER_ROLL.value, 1, 'a third of a second of rolling and the forks are not crackling');
    // Not said: it dies away by itself, so nothing can leave it stuck on.
    run(null, [], T.calmSeconds + 0.1);
    assertEqual(THUNDER_ROLL.value, 0, 'the forks are still crackling after the dice stopped');
    // Landing: full at once, gone in flareSeconds, never below zero.
    thunderLanded();
    assertEqual(THUNDER_FLARE.value, 1, 'landing does not flash');
    run(null, [], T.flareSeconds / 2);
    assert(THUNDER_FLARE.value > 0.3 && THUNDER_FLARE.value < 0.7, `half way through, the flash is at ${THUNDER_FLARE.value.toFixed(2)}`);
    run(null, [], T.flareSeconds);
    assertEqual(THUNDER_FLARE.value, 0, 'the flash never ends');
    // A jump in the clock (the board starting again after a menu) is no time at all.
    thunderLanded();
    clock += 500;
    THUNDER_TICK(clock);
    assert(THUNDER_FLARE.value > 0.8, 'a jump in the clock ate the flash');
    assert(THUNDER_TIME.value >= 0 && THUNDER_TIME.value < 512, 'the clock the shader reads is not kept small');
    calm();
  });

  test('three still has the hooks the lightning is spliced into, and every side shares one clock', () => {
    const frag = THREE.ShaderLib.basic.fragmentShader;
    assert(frag.includes('#include <map_fragment>'), 'MeshBasicMaterial lost its map chunk');
    const materials = glowingThunderMaterials({}, '#2e3448');
    assertEqual(materials.length, 6, 'six sides');
    const compiled = materials.map((m) => {
      const shader = { uniforms: {} as Record<string, { value: unknown }>, fragmentShader: frag, vertexShader: '' };
      m.onBeforeCompile(shader as never, undefined as never);
      return shader;
    });
    for (const shader of compiled) {
      assert(/uniform sampler2D uThunderMap;/.test(shader.fragmentShader), 'the fork map is not declared');
      assert(/texture2D\(uThunderMap, vMapUv\)/.test(shader.fragmentShader), 'the fork map is not read');
      assert(/uThunderTime \* /.test(shader.fragmentShader), 'the clock does not move the strikes');
      assert(/uThunderRoll/.test(shader.fragmentShader) && /uThunderFlare/.test(shader.fragmentShader), 'rolling and landing do not reach the shader');
      // The landing flash turns the CLOUD pale, by how pale the paint is; a lift of the whole shell alone was not seen.
      assert(/float cloud = smoothstep\(/.test(shader.fragmentShader), 'the shader no longer tells cloud from sky');
      assert(/cloud \* burst \* /.test(shader.fragmentShader), 'the landing flash no longer lights the cloud');
      assert(!/NaN|undefined/.test(shader.fragmentShader), 'a number from tuning.ts did not make it into the shader');
      // A fork alight is the plan's white-blue, #d8e8ff: more blue than green than red, and never yellow.
      const lit = shader.fragmentShader.match(/vec3\(([0-9.]+), ([0-9.]+), ([0-9.]+)\), core \* /);
      if (!lit) throw new Error('the shader no longer says what colour a lit fork is');
      const [r, g, b] = lit.slice(1).map(Number);
      assert(b === 1 && g > r && r > 0.6 && g < 0.9, `a lit fork is ${r}, ${g}, ${b}: not the plan's white-blue`);
    }
    assert(compiled[0].uniforms.uThunderTime === compiled[4].uniforms.uThunderTime, 'the sides run on different clocks');
    assert(compiled[0].uniforms.uThunderFlare === compiled[3].uniforms.uThunderFlare, 'the sides flash separately');
    assert(compiled[0].uniforms.uThunderMap !== compiled[1].uniforms.uThunderMap, 'two sides share one map');
    assertEqual(new Set(materials.map((m) => m.customProgramCacheKey())).size, 1, 'the six sides do not share one shader program');
  });

  test('every side has a fork map, written as data and never averaged', () => {
    for (let face = 0; face < 6; face++) {
      const t = thunderGlowTexture(face) as THREE.DataTexture;
      const img = t.image as { data: Uint8Array; width: number; height: number };
      assertEqual(img.width, 64, `side ${face} map width`);
      let lit = 0;
      let line = 0;
      for (let i = 0; i < img.data.length; i += 4) {
        if (img.data[i + 3] > 0) lit++;
        if (img.data[i + 2] > 128) line++;
      }
      const share = lit / (img.width * img.height);
      assert(share > 0.04 && share < 0.45, `side ${face}: ${(share * 100).toFixed(0)}% of the map is in a fork's light`);
      assert(line >= 50, `side ${face}: only ${line} texels of the map are on a fork`);
      assertEqual(t.generateMipmaps, false, `side ${face}: the map has mipmaps`);
      assertEqual(t.colorSpace, THREE.NoColorSpace, `side ${face}: the map is treated as colour`);
      assert(thunderGlowTexture(face) === t, `side ${face}: the map is painted again every time it is asked for`);
    }
  });

  test('the die on the board is the one that crackles, its map is warmed, and the shop card stays a still picture', () => {
    const mesh = readFileSync('src/dice/DieMesh.tsx', 'utf8');
    assert(/pattern === 'thunder'\) return glowingThunderMaterials\(/.test(mesh), 'the Thunder die does not light up');
    assert(/pattern === 'thunder' \? THUNDER_TICK/.test(mesh), 'nothing moves the lightning');
    const warm = readFileSync('src/dice/warmPreviews.ts', 'utf8');
    assert(/thunderGlowJob\b/.test(warm), 'the fork map is not warmed with the rest');
    assert(/die:thunder-glow:/.test(warm), 'the fork map is not kept between launches with the rest');
    const preview = readFileSync('src/dice/preview.ts', 'utf8');
    assert(!/thunderGlow/.test(preview), 'the shop card has started crackling');
    // The painter loads nothing of the game at all: patterns.ts hands it its tools.
    const painter = readFileSync('src/dice/paintThunder.ts', 'utf8');
    const imports = [...painter.matchAll(/^import (type )?.* from '([^']+)'/gm)];
    assert(imports.every((m) => m[1] === 'type '), 'paintThunder.ts imports something that is not only a type');
  });
});

suite('thunder dice · the effect', () => {
  test('a rolling die calls the lightning, and one at rest calls nothing and sheds nothing', () => {
    calm();
    const fx = new DiceThunder(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    fx.thrown();
    run(fx, rolling, 0.4);
    assertEqual(THUNDER_ROLL.value, 1, 'a tumbling die does not make the forks crackle');
    assertEqual(live(fx.pool).length, 0, 'a die in the air is shedding cloud: the cloud is for where it lands');
    calm();
    const still = new DiceThunder(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(THUNDER_ROLL.value, 0, 'a die at rest from a standing start is crackling');
    assertEqual(THUNDER_FLARE.value, 0, 'a die at rest from a standing start flashed');
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('a flash and a cloud where it lands, and nothing over the top face once it rests', () => {
    calm();
    const fx = new DiceThunder(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    assert(THUNDER_FLARE.value > 0.9, 'no flash where the die came down');
    const dark = live(fx.pool, Kind.Storm);
    const pale = live(fx.pool, Kind.StormLit);
    assert(dark.length >= T.puffCount * 0.9, `only ${dark.length} puffs of cloud where the die came down`);
    assert(pale.length >= T.puffCount * 0.9, `only ${pale.length} pale crowns: the cloud will not show on a dark floor`);
    // Born outside the foot of the die, and low: down by the floor.
    for (const [x, y, z] of [...dark, ...pale]) {
      assert(Math.hypot(x, z) > HALF * 1.1, 'a puff is born under the die, or on it');
      assert(y < HALF * 0.6, 'a puff is born up the side of the die, in front of its colours');
    }
    // While the cloud is out, and once the die is at rest, nothing may
    // sit over the face that is the roll; and coming to rest sheds
    // nothing new, so the cloud is gone soon after.
    dice[0].moving = false;
    const landed = live(fx.pool).length;
    for (let k = 0; k < 90; k++) {
      run(fx, dice, FRAME);
      const now = live(fx.pool);
      assert(now.length <= landed, 'a die coming to rest puffed again');
      assertEqual(overTheTop(now), 0, `something is over the face on top ${k} frames after landing, which is the roll`);
      for (const [, y] of now) assert(y < HALF * 1.2, 'a puff has climbed above the die');
    }
    assertEqual(live(fx.pool).length, 0, 'a second and a half on, the cloud is still hanging about');
    fx.dispose();
  });

  test('the cloud is one cloud: every underside is laid before any crown, and each crown rides on its own', () => {
    calm();
    const fx = new DiceThunder(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    const p = fx.pool as unknown as { capacity: number; life: Float32Array; kind: Uint8Array; pos: Float32Array };
    const dark: number[] = [];
    const pale: number[] = [];
    for (let i = 0; i < p.capacity; i++) {
      if (p.life[i] < 0) continue;
      if (p.kind[i] === Kind.Storm) dark.push(i);
      if (p.kind[i] === Kind.StormLit) pale.push(i);
    }
    assertEqual(dark.length, T.puffCount, 'the undersides of the billows');
    assertEqual(pale.length, T.puffCount, 'a billow has no crown, or two');
    // The pool draws in the order it was filled. A dark underside laid
    // after a crown cuts across it, and the cloud falls apart into balls.
    assert(Math.max(...dark) < Math.min(...pale), 'an underside is laid over a crown');
    // Each crown is on its own underside: near it, a little higher, never lower.
    for (let k = 0; k < T.puffCount; k++) {
      const a = dark[k] * 3;
      const b = pale[k] * 3;
      const apart = Math.hypot(p.pos[b] - p.pos[a], p.pos[b + 2] - p.pos[a + 2]);
      assert(apart < T.puffSize * 0.3, `crown ${k} has drifted ${apart.toFixed(2)} from its underside`);
      assert(p.pos[b + 1] > p.pos[a + 1], `crown ${k} is under its underside`);
    }
    // Uneven: no two billows the same size, and the biggest well over the smallest.
    const sizes = dark.map((i) => (fx.pool as unknown as { s0: Float32Array }).s0[i]);
    assert(Math.max(...sizes) > Math.min(...sizes) * 1.25, 'the billows are all one size: a ring of beads');
    assert(Math.max(...sizes) <= T.puffSize + 1e-6, 'a billow is bigger than tuning.ts allows');
    fx.dispose();
    calm();
  });

  test('a die that is slid and never leaves the floor still has its flash, once, where it stops', () => {
    calm();
    const fx = new DiceThunder(1);
    const dice = [die(0, 0, true)];
    fx.thrown();
    run(fx, dice, 0.3);
    assertEqual(THUNDER_FLARE.value, 0, 'a die sliding along the floor flashed before it stopped');
    assertEqual(live(fx.pool).length, 0, 'a die sliding along the floor is shedding cloud');
    dice[0].moving = false;
    run(fx, dice, FRAME);
    assert(THUNDER_FLARE.value > 0.9, 'a die that never left the floor came to rest with no flash');
    assertEqual(live(fx.pool, Kind.Storm).length, T.puffCount, 'and with no cloud');
    assertEqual(overTheTop(live(fx.pool)), 0, 'the cloud of a die at rest is over the face on top');
    // Nudged and stopped again in the same throw: it has had its flash.
    run(fx, dice, 1.5);
    dice[0].moving = true;
    run(fx, dice, 0.1);
    dice[0].moving = false;
    run(fx, dice, 0.1);
    assertEqual(THUNDER_FLARE.value, 0, 'the same throw flashed twice at rest');
    assertEqual(live(fx.pool).length, 0, 'the same throw puffed twice at rest');
    fx.dispose();
    calm();
  });

  test('in the moat it goes quiet, and the next throw starts it again', () => {
    calm();
    const fx = new DiceThunder(1);
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool, Kind.Storm).length, T.sinkPuffs, 'no cloud left on the water');
    fx.sank(0, 1, -1);
    assertEqual(live(fx.pool, Kind.Storm).length, T.sinkPuffs, 'sinking twice leaves two clouds');
    const sunk = die(1, -1, true);
    run(fx, [sunk], 0.5);
    assertEqual(THUNDER_ROLL.value, 0, 'a sunk die is still calling the lightning');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the moat: only the ice does that');
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1;
    run(fx, [d], 0.3);
    assertEqual(THUNDER_ROLL.value, 1, 'thrown again, it stays quiet');
    fx.fishedOut(0);
    fx.dispose();
    calm();
  });

  test('the pool never grows, whatever is asked of it', () => {
    const fx = new DiceThunder(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, T.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= T.particles, 'the pool grew');
    // Both dice landing, bouncing and landing again fit without one puff pushing another out.
    assert(T.puffCount * 2 * 2 * 2 <= T.particles, 'two dice landing twice would not fit in the pool');
    fx.dispose();
    calm();
  });
});
