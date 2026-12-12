import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { DiceRaindrop, LEAN_FORE, LEAN_SIDE, rippleAt } from '../src/dice/diceRaindrop';
import { fitCamera, menuCamera } from '../src/demo/cameraFit';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { MOAT } from '../src/game/obstacles';
import { Kind, ParticlePool } from '../src/dice/particles';
import { FACE_FRAMES, patternPixels } from '../src/dice/patterns';
import { buildRain, LIGHT, paintRaindropCard, RING_OUT, shadeDrop } from '../src/dice/paintRaindrop';
import { TUNING } from '../src/game/tuning';

/*
  The Raindrop dice: the level 20 FREE die of the season "Rumble & Rain"
  (docs/seasons-3-to-8.md), built 11 Dec 2026. One file per die, so two
  dice built side by side never edit the same test file.

  Rain on a window, painted on a die: beads of water on a pane of
  rain-grey glass, a big one on every corner, and trickles running over
  the edges (paintRaindrop.ts). A fine spray of drops is flicked off it
  as it rolls, and where it lands ripples spread on the floor, a crown
  of drops is thrown out low and two big drops bounce (diceRaindrop.ts).
*/

const ID = 'raindrop';
const T = TUNING.raindrop;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

function run(fx: DieEffect, dice: DieSample[], seconds: number, from = 0): number {
  let t = from;
  for (; t < from + seconds; t += FRAME) fx.update(FRAME, t, dice, 1000);
  return t;
}

/**
 * Drop die 0 from a height onto (x, z), one frame at a time. `tumbling`
 * says whether it is shedding spray on the way down; a test of what the
 * LANDING does wants it dry, so the spray of the fall is not in the way.
 */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number, tumbling = true): void {
  const d = dice[0];
  d.x = x;
  d.z = z;
  d.moving = tumbling;
  for (let y = 2.5; y > HALF; y -= 0.15) {
    d.y = y;
    d.vy = -8;
    fx.update(FRAME, 0, dice, 1000);
  }
  d.y = HALF;
  d.vy = 0;
  fx.update(FRAME, 0, dice, 1000);
}

type PoolView = { capacity: number; life: Float32Array; kind: Uint8Array; pos: Float32Array; color: Float32Array };

/** Live particles as [x, y, z], of one kind or of every kind, read straight out of the pool. */
function live(pool: ParticlePool, kind?: Kind): [number, number, number][] {
  const p = pool as unknown as PoolView;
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

/** The ring meshes on show, and how far across each is. */
function rings(fx: DiceRaindrop): number[] {
  const meshes = (fx as unknown as { ringMeshes: THREE.Mesh[] }).ringMeshes;
  return meshes.filter((m) => m.visible).map((m) => m.scale.x);
}

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toLab = (hex: string) => rgbToLab(hexToRgb(hex));
function rgbToLab(rgb: number[]): number[] {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.9505;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.089;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
/** How far a colour is from the nearest of the six faces, in ΔLab. */
function nearestFace(rgb: number[]): { d: number; label: string } {
  let best = { d: Infinity, label: '' };
  for (const face of PRISONER_COLORS) {
    const a = rgbToLab(rgb);
    const b = toLab(face.hex);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (d < best.d) best = { d, label: face.label };
  }
  return best;
}

suite('raindrop dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assertEqual(skin.pattern, ID, 'the wrong pattern');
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
      held here, and the shell colour is held to the bar of 28.
    */
    const hexes = [...new Set(readFileSync('src/dice/paintRaindrop.ts', 'utf8').match(/#[0-9a-f]{6}/g) ?? [])];
    assert(hexes.length >= 6, `only ${hexes.length} colours found in the painter: the scan is broken`);
    let tightest = Infinity;
    for (const hex of hexes) {
      const near = nearestFace(hexToRgb(hex));
      tightest = Math.min(tightest, near.d);
      assert(near.d > 12, `the painter mixes ${hex}, only ΔLab ${near.d.toFixed(1)} from the ${near.label} face`);
    }
    const shell = nearestFace(hexToRgb(skinById(ID).body));
    assert(shell.d > 28, `the shell is only ΔLab ${shell.d.toFixed(1)} from the ${shell.label} face`);
    note(`raindrop: ${hexes.length} painted colours, the tightest ΔLab ${tightest.toFixed(1)} from a face; the shell ${shell.d.toFixed(1)} from ${shell.label}`);
  });

  test('the colours of the water it throws keep off the faces too', () => {
    // A drop and its glint over their whole lives, and both lines of the ripple.
    const pool = new ParticlePool(8);
    const view = pool as unknown as PoolView;
    pool.spawn(Kind.Rain, 0, 1, 0, 0, 0, 0, 1, 0.1, 0.1, 0, 0);
    pool.spawn(Kind.RainGlint, 0, 1, 0, 0, 0, 0, 1, 0.1, 0.1, 0, 0);
    let tightest = Infinity;
    for (let step = 0; step < 18; step++) {
      pool.update(0.05, 0);
      for (let slot = 0; slot < 2; slot++) {
        const rgb = [view.color[slot * 4], view.color[slot * 4 + 1], view.color[slot * 4 + 2]].map((v) => v * 255);
        if (view.color[slot * 4 + 3] < 0.2) continue;
        const near = nearestFace(rgb);
        tightest = Math.min(tightest, near.d);
        assert(near.d > 28, `${slot === 0 ? 'a drop' : 'its glint'} is only ΔLab ${near.d.toFixed(1)} from the ${near.label} face`);
      }
    }
    for (const r of [0.7, 0.8]) {
      const { rgb } = rippleAt(r);
      const near = nearestFace(rgb.map((v) => v * 255));
      tightest = Math.min(tightest, near.d);
      assert(near.d > 28, `the ripple at ${r} is only ΔLab ${near.d.toFixed(1)} from the ${near.label} face`);
    }
    pool.dispose();
    note(`raindrop: the water's tightest ΔLab from a face is ${tightest.toFixed(1)}`);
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
    paintRaindropCard(card);
    assert(Math.abs(middle(card) - middle(shell)) > 25, 'the card paints nothing in the middle: a ring round nothing');
    assertEqual(card.length, 64 * 64 * 3, 'the card is not 64 by 64');
  });
});

suite('raindrop dice · the rain on the glass', () => {
  const rain = buildRain(FACE_FRAMES);
  const H = 32;
  const farFromSide = (f: number, p: readonly number[]) => {
    const F = FACE_FRAMES[f];
    const dot = (a: readonly number[]) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2];
    const u = Math.max(-H, Math.min(H, dot(F.u)));
    const v = Math.max(-H, Math.min(H, dot(F.v)));
    return Math.hypot(dot(F.u) - u, dot(F.v) - v, dot(F.n) - H);
  };

  test('every side has beads of water of every size, big ones on the corners, and glass left between them', () => {
    /*
      Fewer beads than the first version, on purpose: with the glass
      beaded all over there was no pane left for a trickle to run down,
      and at phone size it read as a bubbly ice cube. So a floor on each
      size, and a ceiling on the lot.
    */
    for (let f = 0; f < 6; f++) {
      const on = rain.drops.filter((d) => farFromSide(f, d.c) < d.r);
      const big = on.filter((d) => d.r >= 8).length;
      const middling = on.filter((d) => d.r >= 4.5 && d.r < 8).length;
      const small = on.filter((d) => d.r < 4.5).length;
      assert(big >= 1 && middling >= 1 && small >= 1 && middling + small >= 4, `side ${f} has ${big} big, ${middling} middling and ${small} small beads`);
    }
    const corners = rain.drops.filter((d) => d.r >= 6.5 && d.c.every((v) => Math.abs(v) > 22));
    assert(corners.length >= 8, `only ${corners.length} of the eight corners have a big bead`);
    assert(rain.drops.length <= 40, `${rain.drops.length} beads: the glass is beaded all over again`);
  });

  test('the trickles are thick enough and long enough to see on a phone, and every side has one', () => {
    // A side is about 160 pixels on a phone, 2.5 to a texel: a thread a texel wide is not there at all.
    assert(rain.trickles.length >= 4 && rain.trickles.length <= 6, `${rain.trickles.length} trickles, not 4 to 6`);
    for (const t of rain.trickles) {
      assert(t.total >= 35 && t.total <= 50, `a trickle is ${t.total.toFixed(1)} texels long, not 35 to 50`);
      assert(t.half >= 2.6 && t.half <= 3.2, `a trickle is ${t.half.toFixed(2)} texels either side, not 2.6 to 3.2`);
      // It leaves one of the big beads on the corners.
      const from = t.pieces[0].a;
      assert(rain.drops.some((d) => d.r >= 8 && Math.hypot(d.c[0] - from[0], d.c[1] - from[1], d.c[2] - from[2]) < d.r), 'a trickle does not start in a big bead');
    }
    for (let f = 0; f < 6; f++) {
      const on = rain.trickles.filter((t) => t.pieces.some((p) => farFromSide(f, p.a) < 0.01 && farFromSide(f, p.b) < 0.01));
      assert(on.length >= 1, `side ${f} has no trickle on it`);
    }
  });

  test('no bead lies under the ring round a sticker', () => {
    for (const d of rain.drops) {
      for (const F of FACE_FRAMES) {
        const to = Math.hypot(d.c[0] - F.n[0] * H, d.c[1] - F.n[1] * H, d.c[2] - F.n[2] * H);
        assert(to > RING_OUT + d.r * 0.4, `a bead of ${d.r.toFixed(1)} sits ${to.toFixed(1)} from a side's middle, where its sticker is`);
      }
    }
  });

  test('trickles run over the edges, and each ends in a bead', () => {
    assert(rain.trickles.length >= 5, `only ${rain.trickles.length} trickles`);
    const side = (p: readonly number[]) => {
      const ax = Math.abs(p[0]);
      const ay = Math.abs(p[1]);
      const az = Math.abs(p[2]);
      return ax >= ay && ax >= az ? (p[0] >= 0 ? 0 : 1) : ay >= az ? (p[1] >= 0 ? 2 : 3) : p[2] >= 0 ? 4 : 5;
    };
    let across = 0;
    for (const t of rain.trickles) {
      // Every piece lies on one side of the die: both its ends are on the cube's surface.
      for (const piece of t.pieces) {
        for (const p of [piece.a, piece.b]) assert(Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])) > 31.9, 'a trickle leaves the surface of the die');
      }
      const first = t.pieces[0].a;
      const last = t.pieces[t.pieces.length - 1].b;
      const sides = new Set(t.pieces.flatMap((p) => [side([p.a[0] * 0.999, p.a[1] * 0.999, p.a[2] * 0.999]), side([p.b[0] * 0.999, p.b[1] * 0.999, p.b[2] * 0.999])]));
      if (sides.size >= 2) across++;
      const ends = rain.drops.some((d) => Math.hypot(d.c[0] - last[0], d.c[1] - last[1], d.c[2] - last[2]) < d.r + 0.5);
      const starts = rain.drops.some((d) => Math.hypot(d.c[0] - first[0], d.c[1] - first[1], d.c[2] - first[2]) < d.r + 0.5);
      assert(ends && starts, 'a trickle starts or ends in bare glass');
    }
    assert(across >= 4, `only ${across} trickles cross an edge`);
  });

  test('a bead is lit from the one light: its glint is on the side toward it, its pool of light on the far side', () => {
    const under: [number, number, number] = [95, 143, 168];
    const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    let glint = { l: -1, s: 0 };
    let pool = { l: -1, s: 0 };
    const R = 10;
    for (let ys = -R; ys <= R; ys += 0.25) {
      for (let xs = -R; xs <= R; xs += 0.25) {
        const rho = Math.hypot(xs, ys) / R;
        if (rho >= 0.97) continue;
        const s = xs / R;
        const c = shadeDrop(under, rho, s, Math.abs(ys) / R, R);
        const l = lum(c);
        if (l > glint.l) glint = { l, s };
        // The pool of focused light: the brightest part that is not the glint's side.
        if (s < -0.1 && l > pool.l) pool = { l, s };
      }
    }
    assert(glint.s > 0.3 && glint.s < 0.7, `the glint is at ${glint.s.toFixed(2)} of the way to the light`);
    assert(pool.s < -0.2 && pool.l > lum(under) + 20, `the light a bead focuses is at ${pool.s.toFixed(2)} and only ${pool.l.toFixed(0)} bright`);
    // And the light is the one the painter says it is: up, to the left, a little toward the front.
    assert(LIGHT[0] < 0 && LIGHT[1] > 0 && Math.abs(Math.hypot(...LIGHT) - 1) < 1e-6, 'the light is not a direction up and to the left');
  });
});

suite('raindrop dice · the effect', () => {
  test('spray comes off a rolling die, and nothing off one at rest from a standing start', () => {
    const fx = new DiceRaindrop(1);
    const rolling = [die(0, 0, true)];
    rolling[0].y = 1.4;
    rolling[0].vx = 2;
    fx.thrown();
    run(fx, rolling, 0.5);
    assert(live(fx.pool, Kind.Rain).length > 8, `a tumbling die flicks off only ${live(fx.pool, Kind.Rain).length} drops`);
    assert(live(fx.pool, Kind.RainGlint).length > 8, 'the drops have no glint');
    const still = new DiceRaindrop(1);
    run(still, [die(0, 0, false)], 2);
    assertEqual(live(still.pool).length, 0, 'a die at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('where it lands: ripples spread, drops are thrown out low, two big drops bounce up', () => {
    const fx = new DiceRaindrop(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0, false);
    run(fx, dice, 0.12);
    const shown = rings(fx);
    assert(shown.length >= 1, 'no ripple on the floor where the die came down');
    const early = Math.max(...shown);
    const drops = live(fx.pool, Kind.Rain);
    assert(drops.length >= T.crown * 0.8, `only ${drops.length} drops where it landed`);
    // The big drops: higher than the crown reaches, and outside the die's outline.
    run(fx, dice, 0.1);
    const high = live(fx.pool, Kind.Rain).filter(([x, y, z]) => y > 0.2 && Math.hypot(x, z) > HALF);
    assert(high.length >= T.hops, `${high.length} drops bounce up, not ${T.hops}`);
    // The ring spreads and then goes.
    run(fx, dice, 0.3);
    assert(Math.max(...rings(fx)) > early * 1.3, 'the ring does not spread');
    run(fx, dice, T.rippleSeconds + T.rippleBeat * T.ripples + 1);
    assertEqual(rings(fx).length, 0, 'a ripple is still on the floor a second after');
    // However far one spreads, it stays on the board it came from.
    assert(T.rippleReach < 2.2, 'a ripple reaches further than a die is from the next');
    fx.dispose();
  });

  test('a big drop bounces twice, the second time lower, and is gone after', () => {
    const fx = new DiceRaindrop(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0, false);
    const heights = () => live(fx.pool, Kind.Rain).filter(([x, , z]) => Math.hypot(x, z) > HALF).map(([, y]) => y);
    // First bounce: well up, and higher than the crown ever reaches.
    let t = run(fx, dice, 0.3);
    const first = Math.max(...heights());
    assert(first > 0.25, `the first bounce reaches only ${first.toFixed(2)}`);
    // The first drops have come down; now the second hop of each is in the air, lower.
    t = run(fx, dice, 0.55, t);
    const second = heights();
    assert(second.length >= 1, 'a big drop does not bounce again');
    assert(Math.max(...second) < first * 0.6, `the second bounce reaches ${Math.max(...second).toFixed(2)}, not lower than the first (${first.toFixed(2)})`);
    // And then they are gone, having come down for the last time.
    t = run(fx, dice, 1, t);
    assertEqual(heights().length, 0, 'a big drop is still in the air after its second bounce');
    assert(first < HALF * 2 * 0.9, `a drop climbs to ${first.toFixed(2)}, above the top of the die`);
    fx.dispose();
  });

  test('nothing over the top face once it rests', () => {
    const fx = new DiceRaindrop(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    dice[0].moving = false;
    // Whatever was flicked on the way down has a moment to clear; after it,
    // nothing may sit over the face that is the roll.
    let t = run(fx, dice, 0.4);
    for (let n = 0; n < 60; n++) {
      t = run(fx, dice, 1 / 30, t);
      assertEqual(overTheTop(live(fx.pool)), 0, 'a drop is sitting over the face on top, which is the roll');
    }
    fx.dispose();
  });

  test('a die that stops mid-spray has nothing over its top face five frames later', () => {
    // The roll is called a twelfth of a second after a die stops. A die
    // flicking spray as it comes to rest is the case that leaves some
    // hanging overhead, between the camera and the face.
    const fx = new DiceRaindrop(1);
    const d = die(0, 0, true);
    d.y = HALF + 0.05;
    d.vx = 2;
    d.vz = 0.4;
    fx.thrown();
    run(fx, [d], 0.6);
    d.moving = false;
    d.vx = 0;
    d.vz = 0;
    run(fx, [d], 5 * FRAME);
    const above = live(fx.pool).filter(([x, y, z]) => {
      const over = y - (HALF * 2);
      if (over <= 0) return false;
      const across = Math.max(0, Math.abs(x) - over * LEAN_SIDE);
      const along = z > 0 ? Math.max(0, z - over * LEAN_FORE) : -z;
      return Math.hypot(across, along) < HALF;
    });
    assertEqual(above.length, 0, `${above.length} drops are between the camera and the top face`);
    fx.dispose();
  });

  test('the camera leans no further than the effect allows for, on any screen', () => {
    /*
      The rule that hurries out spray between the camera and a resting
      die's top is worked from two numbers in the effect: how far the
      camera's line of sight leans toward itself, and to either side, for
      each unit of height. The effect may not read the camera, so they
      are typed there. This holds them against cameraFit.ts: for a die
      lying anywhere on the board, on every shape of screen.
    */
    const HALF_W = TUNING.tray.innerWidth / 2;
    const HALF_D = TUNING.tray.innerDepth / 2;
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
    // Not so much allowed for that spray is hurried out for nothing.
    assert(LEAN_FORE < fore * 1.5 && LEAN_SIDE < side * 2.5, `the effect allows for far more lean (${LEAN_FORE}, ${LEAN_SIDE}) than the camera has (${fore.toFixed(2)}, ${side.toFixed(2)})`);
    note(`raindrop dice: the camera leans up to ${fore.toFixed(2)} toward itself and ${side.toFixed(2)} sideways; the effect allows for ${LEAN_FORE} and ${LEAN_SIDE}`);
  });

  test('a die down on the floor sheds low, so none of its spray is ever as high as its top', () => {
    const fx = new DiceRaindrop(1);
    const d = die(0, 0, true);
    d.vx = 2.2;
    fx.thrown();
    let worst = 0;
    for (let t = 0; t < 1; t += FRAME) {
      d.x += d.vx * FRAME * 0.2;
      fx.update(FRAME, t, [d], 1000);
      for (const [x, y, z] of live(fx.pool)) if (Math.hypot(x - d.x, z) < HALF * 3) worst = Math.max(worst, y);
    }
    assert(worst < HALF * 2, `spray from a die on the floor reaches ${worst.toFixed(2)}, above its top`);
    fx.dispose();
  });

  test('two dice landing together never take a ring that is still spreading', () => {
    /*
      The rings are a fixed handful used in turn. With too few, the ring
      for one die's big drop was the ring still spreading round the other
      die, which jumped across the floor part way through. So: both dice
      down on the same frame, then at rest, and for a second and a half
      no ring that is on show goes back to the start.
    */
    const fx = new DiceRaindrop(2);
    const dice = [die(-1, 0, false), die(1, 0, false)];
    fx.thrown();
    for (let y = 2.5; y > HALF; y -= 0.15) {
      for (const d of dice) {
        d.y = y;
        d.vy = -8;
      }
      fx.update(FRAME, 0, dice, 1000);
    }
    for (const d of dice) {
      d.y = HALF;
      d.vy = 0;
    }
    let most = 0;
    const before = fx.rings.map(() => ({ showing: false, age: 0 }));
    for (let t = 0; t < 1.5; t += FRAME) {
      fx.rings.forEach((ring, i) => {
        before[i].showing = ring.on && ring.age > 0 && ring.wait <= 0;
        before[i].age = ring.age;
      });
      fx.update(FRAME, t, dice, 1000);
      fx.rings.forEach((ring, i) => {
        assert(!(before[i].showing && ring.on && ring.age < before[i].age), `ring ${i} was taken for a new ripple ${t.toFixed(2)} s in, while it was still spreading`);
      });
      most = Math.max(most, fx.rings.filter((ring) => ring.on).length);
    }
    assert(most >= 12, `only ${most} rings were ever out or waiting: the two dice did not both land`);
    assert(most <= T.rings, `${most} rings at once, more than the ${T.rings} there are`);
    note(`raindrop: two dice landing together have at most ${most} of the ${T.rings} rings out or waiting`);
    fx.dispose();
  });

  test('the crown thrown out where a die lands has no white glints in it', () => {
    // The crown is beside the stickers for half a second; the glints are kept for the spray and the big drops.
    const fx = new DiceRaindrop(1);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0, false);
    assert(live(fx.pool, Kind.Rain).length >= T.crown * 0.8, 'no crown where it landed');
    assertEqual(live(fx.pool, Kind.RainGlint).length, 0, 'the crown carries glints');
    // The big drops, a beat later, do have theirs.
    run(fx, dice, 0.2);
    assert(live(fx.pool, Kind.RainGlint).length >= T.hops, 'the big drops lost their glint too');
    fx.dispose();
  });

  test('no ring is laid over the pit', () => {
    const moat = { x: 0, z: 0 };
    const fx = new DiceRaindrop(1, moat);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, MOAT.size * 0.2, 0, false);
    run(fx, dice, 0.3);
    assertEqual(rings(fx).length, 0, 'a ripple is spreading over the pit');
    assertEqual(live(fx.pool).filter(([, y]) => y > 0.2).length, 0, 'drops bounce over the pit');
    fx.dispose();
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceRaindrop(1);
    fx.sank(0, 1, -1);
    assert(live(fx.pool, Kind.Rain).length >= T.farewell * 0.8, 'no farewell as it goes under');
    // Everything it threw up comes down; then nothing more while it is under.
    run(fx, [die(1, -1, true)], 2);
    assertEqual(live(fx.pool).length, 0, 'a sunk die is still shedding');
    const d = die(1, -1, true);
    d.y = 1.4;
    d.vx = 2;
    fx.thrown();
    run(fx, [d], 0.5);
    assert(live(fx.pool, Kind.Rain).length > 0, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('the pool never grows, whatever is asked of it', () => {
    const fx = new DiceRaindrop(2);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, 0, 0);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.pool.capacity, T.particles, 'the pool is not the size tuning.ts gives it');
    assert(fx.pool.alive() <= T.particles, 'the pool grew');
    assertEqual(fx.rings.length, T.rings, 'the rings are not the number tuning.ts gives');
    fx.dispose();
  });

  test('every drop it throws is big enough to be seen on a phone', () => {
    /*
      A die on a phone is about 60 pixels across, so a unit of the board
      is about 65: a drop under a tenth of a unit is a speck of four
      pixels or less, and the two effects that were too faint to see were
      exactly that. The big ones are over a seventh.
    */
    const source = readFileSync('src/dice/diceRaindrop.ts', 'utf8');
    const sizes = [...source.matchAll(/rand\((0\.\d+), (0\.\d+)\), *\n?\s*\);/g)].map((m) => Number(m[1]));
    assert(sizes.length >= 3, 'the size scan is broken');
    for (const s of sizes) assert(s >= 0.08, `a drop starts at ${s}, a speck`);
    assert(T.hopSize >= 0.15, 'the big drops are too small to see');
  });
});
