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
  forkBloom,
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
  THUNDER_GAIN,
  THUNDER_ROLL,
  THUNDER_SINCE,
  THUNDER_TICK,
  thunderFlashAt,
  thunderGlowTexture,
  thunderLanded,
  thunderPhase,
  thunderRolling,
  thunderStrike,
  thunderStrikeAt,
  thunderStruck,
} from '../src/dice/thunderGlow';
import { TUNING } from '../src/game/tuning';

/*
  The Thunder dice: the level 12 Gold die of the season "Rumble & Rain"
  (docs/seasons-3-to-8.md), built 11 Dec 2026. One file per die, so two
  dice built side by side never edit the same test file.

  A storm cloud with forks of lightning painted through it; the forks
  are lit on the shell by the GPU while a die rolls and flash where it
  lands (thunderGlow.ts); a rolling die throws a small bolt at every
  strike, and a grey cloud puffs out round the foot of one that lands
  (diceThunder.ts).
*/

const ID = 'thunder';
const T = TUNING.thunder;
const H = 32;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;
/** Billows in the cloud of one landing. */
const BILLOWS = T.puffClumps * T.puffBillows;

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

/** The cloud alone: its dark undersides and its pale crowns. */
function cloud(pool: ParticlePool): [number, number, number][] {
  return [...live(pool, Kind.Storm), ...live(pool, Kind.StormLit)];
}

/** The bolts of an effect: which are showing, and where each one starts and ends. */
function bolts(fx: DiceThunder): { from: THREE.Vector3; to: THREE.Vector3; opacity: number }[] {
  const meshes = (fx as unknown as { bolts: THREE.Mesh[] }).bolts;
  return meshes
    .filter((m) => m.visible)
    .map((m) => ({
      from: new THREE.Vector3(0, 0, 0).applyMatrix4(m.matrix),
      to: new THREE.Vector3(0, -1, 0).applyMatrix4(m.matrix),
      opacity: (m.material as THREE.MeshBasicMaterial).opacity,
    }));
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
      paint for cloud (cloudFrom and cloudTo in tuning.ts, as the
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
    const from = T.cloudFrom;
    const to = T.cloudTo;
    assert(from > 0 && to > from, 'the shader has lost its two measures of cloud');
    const glow = readFileSync('src/dice/thunderGlow.ts', 'utf8');
    assert(/smoothstep\(\$\{f\(T\.cloudFrom\)\}, \$\{f\(T\.cloudTo\)\}, pale\)/.test(glow), 'the shader no longer measures cloud by those two numbers');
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
          // two forks would light one with the other's strike along
          // the join. The light of each gives way before they meet.
          const lit = img.data[i + 2] > 0 || img.data[i + 3] > 0;
          for (const [dx, dy] of [[1, 0], [0, 1]]) {
            if (x + dx > 63 || y + dy > 63) continue;
            const j = ((y + dy) * 64 + x + dx) * 4;
            if (img.data[j + 1] === img.data[i + 1]) continue;
            if (lit) {
              // A lit texel beside one that names no fork at all would be
              // blended toward "fork 0" by the GPU: the name is written
              // further out than the light for exactly that.
              assert(img.data[j + 1] !== 0, `side ${f}: the light at (${x}, ${y}) runs to the end of where its fork is named`);
              assert(false, `side ${f}: two forks meet in the light at (${x}, ${y})`);
            }
            assert(img.data[j + 2] === 0 && img.data[j + 3] === 0, `side ${f}: two forks meet in the light at (${x + dx}, ${y + dy})`);
          }
        }
      }
    }
    // A strike has to light an AREA: at the size of a die on a phone, a
    // line that only turns paler is not seen. Wide, but a fork's light
    // must not reach across a side to the sticker's far rim.
    assert(FORK_REACH >= 8 && FORK_REACH <= 11, 'the reach of a fork has been changed without looking at this test');
    const on = { off: 0, half: 1, along: 0, fork: 0, clear: Infinity };
    assertEqual(forkBloom(on), 1, 'the light is not whole on the middle of a fork');
    assert(forkBloom({ ...on, off: FORK_REACH * 0.5 }) > 0.2, 'the light of a strike does not spread: it is a line again');
    assertEqual(forkBloom({ ...on, off: FORK_REACH }), 0, 'the light does not end where it says it does');
    assertEqual(forkBloom({ ...on, clear: 1.5 }), 0, 'the light does not give way where another fork is as near');
  });
});

suite('thunder dice · the light on the shell', () => {
  test('a strike runs from the root of a fork to its tips, holds, and is gone before the next', () => {
    // Dark until the light has got that far along.
    assertEqual(thunderStrikeAt(T.runSeconds * 0.5, 0.9), 0, 'the tip is alight before the strike has reached it');
    assert(thunderStrikeAt(0.001, 0) > 1.2, 'the root does not light the moment the strike starts');
    assert(thunderStrikeAt(T.runSeconds + 0.001, 1) > 1.2, 'the tip does not light when the strike arrives');
    assertEqual(thunderStrikeAt(-0.01, 0), 0, 'a fork is alight before it is struck');
    // Held long enough to be seen (four frames), then fading, and dark
    // again well inside a beat: a fork that never goes dark cannot be
    // seen to be struck.
    assert(thunderStrikeAt(4 * FRAME, 0) > 0.6, 'a struck fork has faded within four frames: nobody will see it');
    assert(thunderStrikeAt(0.2, 0) < thunderStrikeAt(0.1, 0), 'a struck fork does not fade');
    const beat = 1 / T.strikesPerSecond;
    assert(thunderStrikeAt(beat * (1 - T.strikeJitter), 0) < 0.12, 'a fork is still alight when its next strike may start');
    assert(thunderStrikeAt(0.3, 1) < 0.1, 'a third of a second on, a struck fork is still alight');
    for (let c = 0; c <= 0.5; c += 0.004) {
      for (let a = 0; a <= 1; a += 0.1) {
        const v = thunderStrikeAt(c, a);
        assert(v >= 0 && v <= 1.7, `a strike of ${v.toFixed(2)} at ${c.toFixed(3)} s, ${a.toFixed(1)} along`);
      }
    }
    // The forks are set apart in time, so they do not all fire together.
    const phases = THUNDER_FORKS.map((_, i) => thunderPhase(i));
    assertEqual(new Set(phases).size, THUNDER_FORKS.length, 'two forks strike in step');
    assert(phases.every((p) => p > 0 && p < 1), 'a fork has no place on the clock');
  });

  test('a rolling die is struck four or five times a second, unevenly, and one at rest hardly at all', () => {
    /*
      When a fork is struck is worked out in JavaScript from the board's
      clock (thunderStrike), the same on every phone. Count a minute of
      it, frame by frame, as the tick does.
    */
    const count = (roll: number) => {
      const starts: number[][] = THUNDER_FORKS.map(() => []);
      const last = THUNDER_FORKS.map(() => -1);
      let strongest = 0;
      for (let s = 100; s < 160; s += FRAME) {
        for (let i = 0; i < THUNDER_FORKS.length; i++) {
          const k = thunderStrike(s, i, roll);
          // The same answer every time it is asked.
          const again = thunderStrike(s, i, roll);
          assert(again.since === k.since && again.gain === k.gain, 'a strike changes between two looks at the same moment');
          if (k.since >= 0 && k.gain > 0 && k.beat !== last[i]) {
            last[i] = k.beat;
            starts[i].push(s);
            strongest = Math.max(strongest, k.gain);
          }
        }
      }
      return { starts, strongest };
    };
    const rolling = count(1);
    const each = rolling.starts.map((list) => list.length / 60);
    const all = each.reduce((a, b) => a + b, 0);
    for (const [i, n] of each.entries()) assert(n > 0.9 && n < 2.3, `fork ${i} is struck ${n.toFixed(2)} times a second while rolling`);
    assert(all > 3.5 && all < 6, `a rolling die is struck ${all.toFixed(1)} times a second: under 3.5 it is not seen in a one-second roll, over 6 it never goes dark`);
    assertEqual(rolling.strongest, 1, 'a strike on a rolling die is not at full strength');
    // Uneven: the gaps between one fork's strikes are not all one length.
    const gaps = rolling.starts[0].slice(1).map((s, k) => s - rolling.starts[0][k]);
    const shortest = Math.min(...gaps);
    const longest = Math.max(...gaps);
    assert(longest > shortest * 2.5, `fork 0 ticks like a clock: its gaps run from ${shortest.toFixed(2)} to ${longest.toFixed(2)} s`);
    assert(shortest > 0.2, `two strikes of one fork ${shortest.toFixed(2)} s apart: the first has not faded`);
    // At rest: rare, and faint.
    const resting = count(0);
    const idle = resting.starts.reduce((a, list) => a + list.length, 0) / 60;
    assert(idle > 0.05 && idle < 0.45, `a die at rest flickers ${idle.toFixed(2)} times a second`);
    assert(resting.strongest <= T.idleGain + 1e-9 && T.idleGain < 0.6, 'a die at rest is struck as hard as one rolling');
    note(`thunder dice: struck ${all.toFixed(1)} times a second rolling (${each.map((n) => n.toFixed(2)).join(', ')} by fork), ${idle.toFixed(2)} at rest; gaps ${shortest.toFixed(2)} to ${longest.toFixed(2)} s`);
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
    // What the shader is handed: for each fork, how long ago it was
    // struck and how hard, and "long ago, not at all" between strikes.
    const before = thunderStruck();
    let lit = 0;
    let dark = 0;
    for (let k = 0; k < 120; k++) {
      thunderRolling();
      clock += FRAME;
      THUNDER_TICK(clock);
      for (let i = 0; i < THUNDER_FORKS.length; i++) {
        const since = THUNDER_SINCE.value.getComponent(i);
        const gain = THUNDER_GAIN.value.getComponent(i);
        const now = thunderStrike(clock, i, 1);
        if (now.since >= 0 && now.gain > 0) {
          lit++;
          assert(Math.abs(since - now.since) < 1e-6 && gain === now.gain, 'the shader is not handed the strike the clock says');
        } else {
          dark++;
          assert(since > 50 && gain === 0, 'a fork that is not struck is not dark');
        }
      }
    }
    assert(lit > 30 && dark > 30, `two seconds of rolling: a fork was struck on ${lit} frames and dark on ${dark}`);
    const counted = thunderStruck() - before;
    assert(counted >= 6 && counted <= 13, `${counted} strikes were counted in two seconds of rolling`);
    // Not said: it dies away by itself, so nothing can leave it stuck on.
    run(null, [], T.calmSeconds + 0.1);
    assertEqual(THUNDER_ROLL.value, 0, 'the forks are still crackling after the dice stopped');
    // The faint flicker of a die at rest is not counted: it throws no bolt.
    const resting = thunderStruck();
    run(null, [], 20);
    assertEqual(thunderStruck(), resting, 'the flicker of a die at rest is counted as a strike');
    // Landing: full at once, gone in flareSeconds, never below zero.
    thunderLanded();
    assertEqual(THUNDER_FLARE.value, 1, 'landing does not flash');
    run(null, [], T.flareSeconds / 2);
    assert(THUNDER_FLARE.value > 0.3 && THUNDER_FLARE.value < 0.7, `half way through, the flash is at ${THUNDER_FLARE.value.toFixed(2)}`);
    // A second die coming down in the same throw holds the flash; it
    // does not start it again.
    thunderLanded(false);
    assert(THUNDER_FLARE.value <= Math.max(0.7, T.flareJoin) && THUNDER_FLARE.value >= T.flareJoin, 'a second die landing started the flash again');
    assert(T.flareJoin < 0.75, 'a second die landing is a second flash');
    run(null, [], T.flareSeconds);
    assertEqual(THUNDER_FLARE.value, 0, 'the flash never ends');
    // A jump in the clock (the board starting again after a menu) is no time at all.
    thunderLanded();
    clock += 500;
    THUNDER_TICK(clock);
    assert(THUNDER_FLARE.value > 0.8, 'a jump in the clock ate the flash');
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
      assert(/uniform vec3 uThunderSince;/.test(shader.fragmentShader) && /dot\(which, uThunderSince\)/.test(shader.fragmentShader), 'the strikes do not reach the shader');
      assert(/dot\(which, uThunderGain\)/.test(shader.fragmentShader) && /uThunderFlare/.test(shader.fragmentShader), 'rolling and landing do not reach the shader');
      // The cloud is lit by how pale the paint is: by the landing flash everywhere, and by a strike where its light reaches.
      assert(/float cloud = smoothstep\(/.test(shader.fragmentShader), 'the shader no longer tells cloud from sky');
      assert(/cloud \* \(burst \* [0-9.]+ \+ bloom \* [0-9.]+\)/.test(shader.fragmentShader), 'the flash and the strike no longer light the cloud');
      // A strike lights an AREA (the map's alpha as it is); the landing flash only close round each fork (its fourth power).
      assert(/\* bloom \* [0-9.]+;/.test(shader.fragmentShader), 'a strike no longer throws light on the sky round its fork');
      assert(/tight \*= tight;/.test(shader.fragmentShader) && /flash \* [0-9.]+\)/.test(shader.fragmentShader), 'the landing flash is no longer kept close to the forks');
      assert(!/bloom \* flash|flash \* bloom|tm\.a \* flash|sqrt\(tm\.a\)/.test(shader.fragmentShader), 'the landing flash spreads as wide as a strike: the die will be a white cube');
      assert(!/pow\(/.test(shader.fragmentShader.slice(shader.fragmentShader.indexOf('uThunderMap, vMapUv'), shader.fragmentShader.indexOf('#endif', shader.fragmentShader.indexOf('uThunderMap, vMapUv')))), 'a power in the lightning: a power of nought is not the same on every phone');
      assert(!/NaN|undefined/.test(shader.fragmentShader), 'a number from tuning.ts did not make it into the shader');
      // A fork alight is the plan's white-blue, #d8e8ff: more blue than green than red, and never yellow.
      const lit = shader.fragmentShader.match(/vec3\(([0-9.]+), ([0-9.]+), ([0-9.]+)\), core \* /);
      if (!lit) throw new Error('the shader no longer says what colour a lit fork is');
      const [r, g, b] = lit.slice(1).map(Number);
      assert(b === 1 && g > r && r > 0.6 && g < 0.9, `a lit fork is ${r}, ${g}, ${b}: not the plan's white-blue`);
    }
    assert(compiled[0].uniforms.uThunderSince === compiled[4].uniforms.uThunderSince, 'the sides are struck separately');
    assertEqual(THUNDER_FORKS.length, 3, 'the shader is handed one number a fork in a vec3: three forks');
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
      assert(share > 0.15 && share < 0.75, `side ${face}: ${(share * 100).toFixed(0)}% of the map is in a fork's light`);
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
  test('a rolling die calls the lightning and sheds no cloud, and one at rest calls nothing and sheds nothing', () => {
    calm();
    const fx = new DiceThunder(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.2;
    fx.thrown();
    run(fx, rolling, 0.4);
    assertEqual(THUNDER_ROLL.value, 1, 'a tumbling die does not make the forks crackle');
    assertEqual(cloud(fx.pool).length, 0, 'a die in the air is shedding cloud: the cloud is for where it lands');
    calm();
    const still = new DiceThunder(1);
    run(still, [die(0, 0, false)], 6);
    assertEqual(THUNDER_ROLL.value, 0, 'a die at rest from a standing start is crackling');
    assertEqual(THUNDER_FLARE.value, 0, 'a die at rest from a standing start flashed');
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    assertEqual(bolts(still).length, 0, 'a die at rest from a standing start threw a bolt');
    fx.dispose();
    still.dispose();
  });

  test('every strike throws a bolt off a rolling die: out of it, away and down, with sparks where it ends', () => {
    calm();
    const fx = new DiceThunder(2);
    const dice = [die(-1.5, 0, true), die(1.5, 0, true)];
    dice[0].y = 1.3;
    dice[1].y = 1.3;
    fx.thrown();
    let seen = 0;
    let most = 0;
    let longest = 0;
    const before = thunderStruck();
    for (let k = 0; k < 180; k++) {
      run(fx, dice, FRAME);
      const out = bolts(fx);
      most = Math.max(most, out.length);
      for (const b of out) {
        seen++;
        // It leaves from the middle of one of the dice (the die hides the start of it)...
        const from = dice.find((d) => Math.hypot(b.from.x - d.x, b.from.y - d.y, b.from.z - d.z) < 1e-6);
        if (!from) throw new Error('a bolt is not on either die');
        // ...and ends outside it, never higher than it left and never under the floor.
        const away = Math.hypot(b.to.x - from.x, b.to.z - from.z);
        assert(away > HALF * 1.9, `a bolt ends ${away.toFixed(2)} from the middle of its die: inside it, or on it`);
        assert(b.to.y <= b.from.y + 1e-6 && b.to.y > 0, `a bolt ends at height ${b.to.y.toFixed(2)}`);
        assert(b.opacity > 0 && b.opacity <= 1, 'a bolt that is showing cannot be seen');
        longest = Math.max(longest, b.from.distanceTo(b.to));
      }
    }
    const strikes = thunderStruck() - before;
    assert(strikes >= 9, `only ${strikes} strikes in three seconds of rolling`);
    assert(seen >= strikes * 2 * 4, `${strikes} strikes on two dice, and a bolt was showing on only ${seen} frames`);
    assert(most <= 4, 'more bolts than were built');
    assert(longest <= Math.hypot(T.boltLength, T.boltLength * T.boltDip * 1.5) + 1e-6 && longest > HALF * 2, `the longest bolt is ${longest.toFixed(2)}`);
    // Sparks, and every one born at the end of a bolt: outside the dice.
    const sparks = live(fx.pool, Kind.Crackle);
    assert(sparks.length > 0, 'no sparks where the bolts end');
    for (const [x, y, z] of sparks) {
      const near = Math.min(...dice.map((d) => Math.hypot(x - d.x, z - d.z)));
      assert(near > HALF * 1.2 && y > -0.2, 'a spark is on a die, or under the floor');
    }
    // The dice stop: no more bolts, the last gone in a blink, the sparks soon after.
    dice[0].moving = false;
    dice[1].moving = false;
    run(fx, dice, T.boltSeconds + 2 * FRAME);
    assertEqual(bolts(fx).length, 0, 'a bolt is still out after the dice stopped');
    run(fx, dice, 0.5);
    assertEqual(live(fx.pool, Kind.Crackle).length, 0, 'sparks are still flying half a second after the dice stopped');
    run(fx, dice, 5);
    assertEqual(bolts(fx).length, 0, 'a die at rest threw a bolt');
    assertEqual(live(fx.pool).length, 0, 'a die at rest shed something');
    fx.dispose();
    calm();
  });

  test('the bolt is a picture of a bolt: a white heart, a blue sheath, nothing round it, and no colour of a face', () => {
    const fx = new DiceThunder(1);
    const t = (fx as unknown as { boltTexture: THREE.DataTexture }).boltTexture;
    const img = t.image as { data: Uint8Array; width: number; height: number };
    let heart = 0;
    let sheath = 0;
    let clear = 0;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const i = (y * img.width + x) * 4;
        const a = img.data[i + 3];
        if (x === 0 || x === img.width - 1) assertEqual(a, 0, 'the bolt runs to the side of its picture: the piece it is on will show as a square');
        if (a === 0) clear++;
        else if (img.data[i] > 225) heart++;
        else if (a > 128 && img.data[i + 2] > img.data[i] + 60) sheath++;
      }
    }
    const all = img.width * img.height;
    assert(heart > all * 0.04 && heart < all * 0.25, `${heart} texels of white heart in the bolt's picture`);
    assert(sheath > heart * 0.4, `only ${sheath} texels of blue sheath: a white bolt is lost on a pale floor`);
    assert(clear > all * 0.35, 'the bolt fills its picture: it is a bar, not a bolt');
    // Thick where it leaves the die (the last rows of the texture), a point at its tip.
    const across = (row: number) => {
      let n = 0;
      for (let x = 0; x < img.width; x++) if (img.data[(row * img.width + x) * 4] > 225 && img.data[(row * img.width + x) * 4 + 3] > 128) n++;
      return n;
    };
    assert(across(img.height - 8) > across(6) + 1, 'the bolt does not taper from the die to its tip');
    // Its colours keep off the six faces as the painted ones do.
    const source = readFileSync('src/dice/diceThunder.ts', 'utf8');
    const named = [...source.matchAll(/const BOLT_\w+ = \[0x([0-9a-f]{2}), 0x([0-9a-f]{2}), 0x([0-9a-f]{2})\];/g)];
    assertEqual(named.length, 3, "the bolt's three colours");
    for (const m of named) {
      const hex = `#${m[1]}${m[2]}${m[3]}`;
      assert(fromFaces(hex) > 28, `the bolt mixes ${hex}, only ΔLab ${fromFaces(hex).toFixed(1)} from a face`);
    }
    fx.dispose();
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
    assertEqual(dark.length, BILLOWS, 'the puffs of cloud where the die came down');
    assertEqual(pale.length, BILLOWS, 'the pale crowns: without them the cloud will not show on a dark floor');
    // Born outside the foot of the die, and low: down by the floor.
    for (const [x, y, z] of [...dark, ...pale]) {
      assert(Math.hypot(x, z) > HALF * 1.1, 'a puff is born under the die, or on it');
      assert(y < HALF * 0.6, 'a puff is born up the side of the die, in front of its colours');
    }
    // SMALL: the whole cloud starts within a die's width of the die. The
    // puffs have had one frame to drift out by the time they are read
    // (they leave at 0.62 a second at the most), so that much is allowed:
    // without it the very edge of the random spread failed one run in
    // twelve.
    const drift = 0.62 * FRAME * 1.5;
    for (const [x, , z] of dark) assert(Math.hypot(x, z) < HALF * 1.3 + T.puffSize * 0.2 + drift, 'a puff is born far from the die');
    assert(T.puffSize <= 0.65 && BILLOWS <= 14, 'the cloud is not small');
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
      for (const [, y] of cloud(fx.pool)) assert(y < HALF * 1.2, 'a puff has climbed above the die');
    }
    assertEqual(live(fx.pool).length, 0, 'a second and a half on, the cloud is still hanging about');
    fx.dispose();
  });

  test('the cloud is a few puffs, each one cloud: every underside is laid before any crown, and each crown rides on its own', () => {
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
    assertEqual(dark.length, BILLOWS, 'the undersides of the billows');
    assertEqual(pale.length, BILLOWS, 'a billow has no crown, or two');
    // The pool draws in the order it was filled. A dark underside laid
    // after a crown cuts across it, and the cloud falls apart into balls.
    assert(Math.max(...dark) < Math.min(...pale), 'an underside is laid over a crown');
    // Each crown is on its own underside: near it, a little higher, never lower.
    for (let k = 0; k < BILLOWS; k++) {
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
    // PUFFS, with floor between them, and not a ring round the die: going
    // round it, there is a clear gap after every puff.
    const round = dark.map((i) => Math.atan2(p.pos[i * 3 + 2], p.pos[i * 3])).sort((a, b) => a - b);
    const steps = round.map((a, k) => (k + 1 < round.length ? round[k + 1] - a : round[0] + Math.PI * 2 - a));
    const gaps = steps.filter((g) => g > 0.2).length;
    assert(gaps >= T.puffClumps, `only ${gaps} gaps round the die between ${T.puffClumps} puffs: the cloud is a ring`);
    fx.dispose();
    calm();
  });

  test('one flash and one cloud a die a throw: a bounce brings no more, and a second die only holds the flash', () => {
    calm();
    const fx = new DiceThunder(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    dice[1].y = 2.5;
    fx.thrown();
    dropOnto(fx, dice, -1, 0);
    assertEqual(THUNDER_FLARE.value, 1, 'no flash where the first die came down');
    assertEqual(live(fx.pool, Kind.Storm).length, BILLOWS, 'no cloud where the first die came down');
    // It bounces, high, and comes down again: the same landing.
    run(fx, dice, 0.2);
    const fading = THUNDER_FLARE.value;
    assert(fading < 0.8, 'the flash is not fading');
    dropOnto(fx, dice, -1, 0);
    assert(THUNDER_FLARE.value <= fading, 'a bounce started the flash again');
    assertEqual(live(fx.pool, Kind.Storm).length, BILLOWS, 'a bounce puffed again');
    // The second die comes down: its own cloud, and the flash held, not restarted.
    const d = dice[1];
    for (let y = 2.5; y > HALF; y -= 0.15) {
      d.y = y;
      d.vy = -8;
      run(fx, dice, FRAME);
    }
    d.y = HALF;
    d.vy = 0;
    run(fx, dice, FRAME);
    assertEqual(live(fx.pool, Kind.Storm).length, BILLOWS * 2, 'the second die has no cloud of its own');
    assert(THUNDER_FLARE.value < 0.75 && THUNDER_FLARE.value >= T.flareJoin - 0.05, `the second die left the flash at ${THUNDER_FLARE.value.toFixed(2)}`);
    // The next throw flashes afresh.
    fx.thrown();
    dropOnto(fx, dice, -1, 0);
    assertEqual(THUNDER_FLARE.value, 1, 'the next throw has no flash');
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
    assertEqual(cloud(fx.pool).length, 0, 'a die sliding along the floor is shedding cloud');
    dice[0].moving = false;
    run(fx, dice, FRAME);
    assert(THUNDER_FLARE.value > 0.9, 'a die that never left the floor came to rest with no flash');
    assertEqual(live(fx.pool, Kind.Storm).length, BILLOWS, 'and with no cloud');
    assertEqual(overTheTop(live(fx.pool)), 0, 'something is over the face on top of a die at rest');
    // Nudged and stopped again in the same throw: it has had its flash.
    run(fx, dice, 1.5);
    dice[0].moving = true;
    run(fx, dice, 0.1);
    dice[0].moving = false;
    run(fx, dice, 0.1);
    assertEqual(THUNDER_FLARE.value, 0, 'the same throw flashed twice at rest');
    assertEqual(cloud(fx.pool).length, 0, 'the same throw puffed twice at rest');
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
    // Other Thunder dice may be rolling: the strikes go on, and a sunk die throws no bolt at them.
    for (let k = 0; k < 60; k++) {
      thunderRolling();
      run(fx, [sunk], FRAME);
      assertEqual(bolts(fx).length, 0, 'a sunk die threw a bolt');
    }
    assertEqual(live(fx.pool, Kind.Crackle).length, 0, 'a sunk die threw sparks');
    calm();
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

  test('the pool never grows, whatever is asked of it, and everything built is freed', () => {
    const fx = new DiceThunder(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, T.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= T.particles, 'the pool grew');
    // Both dice landing, with a second of sparks in the air, fit without one puff pushing another out.
    assert(BILLOWS * 2 * 2 + T.sparks * 2 * 6 <= T.particles, 'two dice landing would not fit in the pool');
    // The bolts are a fixed handful of pieces sharing one shape and one picture.
    const built = fx as unknown as { bolts: THREE.Mesh[]; boltGeometry: THREE.BufferGeometry; boltTexture: THREE.Texture; boltMaterials: THREE.Material[] };
    assertEqual(built.bolts.length, 4, 'two bolts a die');
    assert(built.bolts.every((m) => m.geometry === built.boltGeometry), 'the bolts do not share one shape');
    assert(built.boltMaterials.every((m) => (m as THREE.MeshBasicMaterial).map === built.boltTexture), 'the bolts do not share one picture');
    let freed = 0;
    built.boltGeometry.addEventListener('dispose', () => freed++);
    built.boltTexture.addEventListener('dispose', () => freed++);
    built.boltMaterials.forEach((m) => m.addEventListener('dispose', () => freed++));
    fx.dispose();
    assertEqual(freed, 2 + built.boltMaterials.length, 'dispose() leaves a shape, a picture or a material of the bolts behind');
    calm();
  });
});
