import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { AQUA, BUTTER, CORAL, CREAM, DARK_TIMBER, Fused, IRON, PARTY, PINK, SKY, TEAL, TIMBER, WHITE, tint } from './seasidefairBoard';
import {
  BOOTHS, CAROUSEL, DECK_END, DECK_HALF, edgeSpots, END_PILES, GROUND, GULLS, gullAt, PILE_OUT, PILE_STEP, pileSpots, RIDE_DECKS, RIDE_PILES,
  ROUND_END, seaDistance, walkAt, WALKER_SCALE, walkerU, WALKERS, WHEEL,
} from './seasidefairPlace';
import type { WalkSpot } from './seasidefairPlace';
import { ARENA_THEMES } from './themeData';

/**
 * The Seaside Fair's life, Big Top & Boardwalk (built 13 Dec 2026): a
 * sunny sea round the pier, glittering; the Ferris wheel turning; the
 * carousel going round with its horses rising and falling; people in
 * sun hats walking the deck with balloons and ice creams; gulls gliding.
 *
 * What the plan asked for and what this camera allows (it looks almost
 * straight down, and scenery is told nothing about the dice):
 *
 * - "A big Ferris wheel at the far end" is a wheel on the pier head
 *   beside the jail, tipped well back so that it is a wheel from
 *   overhead and not a line, and small enough to be inside the frame.
 * - The carousel's horses ride outside its canopy, where the camera
 *   can see them.
 * - The walkers go one way, from the wheel's ticket awning round the
 *   front of the board to the carousel's, and are drawn half as big
 *   again as life: a figure a hand high is a dot from up here.
 * - The gulls keep over the sea and the strips, never over the tray.
 * - The sea is flat: one shader on one sheet, beside and beyond the
 *   pier. Its colour deepens away from the pier, pale sandbanks show
 *   through near it, the water breaks white round every pile and boat,
 *   and the pier's shadow lies on it. It covers a quarter of the screen,
 *   so it is kept to four two-octave noises and four one-octave ones a
 *   pixel, and the foam is only drawn round a pile that is really there.
 *
 * Everything moves on scenery ticks that allocate nothing
 * (sceneryClock.ts).
 */

const TAU = Math.PI * 2;
const DUMMY = new THREE.Object3D();
const SPOT: WalkSpot = { x: 0, z: 0, heading: 0 };
const AT = { x: 0, y: 0, z: 0 };
const HUE = new THREE.Color();

/* ── the sea ──────────────────────────────────────────────────────── */

/** The boats and buoys that ride on the sea, from the theme's own prop list: [x, z, radius]. */
const ON_THE_SEA: [number, number, number][] = ARENA_THEMES.seasidefair.props
  .filter((p) => seaDistance(p.x, p.z) > 0.15)
  .slice(0, 4)
  .map((p) => [p.x, p.z, (p.kind === 'buoy' ? 0.22 : 0.36) * (p.scale ?? 1)]);

const quad = (x0: number, x1: number, z0: number, z1: number): number[] => [
  x0, 0, z0, x0, 0, z1, x1, 0, z1,
  x0, 0, z0, x1, 0, z1, x1, 0, z0,
];

/**
 * The band beyond the pier head and a strip down each side: nothing
 * under the tray. It runs well past what a phone shows (an iPad with two
 * players is four times as wide), and past the ground under it. What is
 * over the deck is thrown away by the shader.
 */
export const SEA_REACH = { x: 17, far: -14, near: 9.6 } as const;
const SEA_SHEET = new Float32Array([
  ...quad(-SEA_REACH.x, SEA_REACH.x, SEA_REACH.far, DECK_END + 1.6),
  ...quad(-SEA_REACH.x, -DECK_HALF + 0.2, DECK_END + 1.6, SEA_REACH.near),
  ...quad(DECK_HALF - 0.2, SEA_REACH.x, DECK_END + 1.6, SEA_REACH.near),
]);

const SEA_VERTEX = `
  varying vec2 vP;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vP = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const f = (n: number) => n.toFixed(3);

/** The pier, as seasidefairPlace.ts's seaDistance works it out, and the piles as pileSpots does. */
const SEA_PIER_GLSL = `
  float sdBox(vec2 p, vec2 c, vec2 h) {
    vec2 q = abs(p - c) - h;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }
  float pier(vec2 p) {
    float d = sdBox(p, vec2(0.0, ${f(DECK_END + 20)}), vec2(${f(DECK_HALF)}, 20.0));
    d = min(d, length(p - vec2(${f(ROUND_END[0])}, ${f(ROUND_END[1])})) - ${f(ROUND_END[2])});
    d = min(d, length(p - vec2(${f(RIDE_DECKS[0][0])}, ${f(RIDE_DECKS[0][1])})) - ${f(RIDE_DECKS[0][2])});
    d = min(d, length(p - vec2(${f(RIDE_DECKS[1][0])}, ${f(RIDE_DECKS[1][1])})) - ${f(RIDE_DECKS[1][2])});
    return d;
  }
  // The piles round a round deck: n of them, the first on its far side.
  float ringPiles(vec2 q, float r, float n) {
    float step_ = 6.2832 / n;
    float a = atan(q.x, -q.y);
    float cell = (mod(a + step_ * 0.5, step_) - step_ * 0.5) * r;
    return length(vec2(cell, length(q) - r));
  }
  // The same, but only where pileSpots() really stands a pile: one that would be under another
  // part of the pier is left out there, and water must not break round a pile that is not there.
  float ringAt(vec2 p, vec2 c, float r, float n) {
    vec2 q = p - c;
    float step_ = 6.2832 / n;
    float a = floor(atan(q.x, -q.y) / step_ + 0.5) * step_;
    vec2 at = c + vec2(sin(a), -cos(a)) * r;
    return pier(at) > 0.03 ? ringPiles(q, r, n) : 1000.0;
  }
  float piles(vec2 p) {
    float d = 1000.0;
    float row = floor((p.y + 0.3) / ${f(PILE_STEP)}) * ${f(PILE_STEP)} + ${f(PILE_STEP / 2 - 0.3)};
    vec2 side = vec2(sign(p.x) * ${f(DECK_HALF + PILE_OUT)}, row);
    if (row > ${f(DECK_END)} && pier(side) > 0.03) d = length(p - side);
    d = min(d, ringAt(p, vec2(${f(ROUND_END[0])}, ${f(ROUND_END[1])}), ${f(ROUND_END[2] + PILE_OUT)}, ${f(END_PILES)}));
    d = min(d, ringAt(p, vec2(${f(RIDE_DECKS[0][0])}, ${f(RIDE_DECKS[0][1])}), ${f(RIDE_DECKS[0][2] + PILE_OUT)}, ${f(RIDE_PILES)}));
    d = min(d, ringAt(p, vec2(${f(RIDE_DECKS[1][0])}, ${f(RIDE_DECKS[1][1])}), ${f(RIDE_DECKS[1][2] + PILE_OUT)}, ${f(RIDE_PILES)}));
    return d - 0.08;
  }
`;

const SEA_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uShallow;
  uniform vec3 uSand;
  uniform vec3 uFoam;
  uniform vec3 uGlint;
  uniform vec3 uThings[4];
  varying vec2 vP;

  float hash1(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), f.x),
               mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float cloud(vec2 p) {
    return vnoise(p) * 0.62 + vnoise(mat2(0.8, -0.6, 0.6, 0.8) * p * 2.07 + 3.7) * 0.38;
  }
  ${SEA_PIER_GLSL}

  void main() {
    vec2 p = vP;
    float t = uTime;
    float d = pier(p);
    if (d < -0.07) discard;

    // What stands in the water: the piles, and the boats and buoys.
    float obj = piles(p);
    for (int i = 0; i < 4; i++) obj = min(obj, length(p - uThings[i].xy) - uThings[i].z);

    // A summer sea over sand. Close in it is a clear pale turquoise,
    // further out a full turquoise and then a deep blue, and the line
    // between them wanders: the bottom is not flat. Pale sandbanks show
    // through here and there where it is shallowest.
    float lie = cloud(p * 0.34 + vec2(4.0, 1.5));
    float chop = cloud(p * 1.1 + vec2(t * 0.05, -t * 0.07));
    float out_ = d + (lie - 0.5) * 1.5 + (chop - 0.5) * 0.3;
    float depth = smoothstep(-0.25, 1.9, out_);
    vec3 col = mix(uShallow, uMid, smoothstep(0.0, 0.5, depth));
    col = mix(col, uDeep, smoothstep(0.42, 1.0, depth));
    float bank = smoothstep(0.56, 0.7, vnoise(p * 0.75 + vec2(9.0, 3.0))) * (1.0 - smoothstep(0.2, 0.75, depth));
    col = mix(col, uSand, bank * 0.45);
    col *= 0.96 + 0.08 * chop;

    // Sunlight on the bottom: a bright net that drifts, strongest in the shallows.
    float v1 = 1.0 - abs(2.0 * vnoise(p * 2.6 + vec2(-t * 0.06, t * 0.05) + 13.0) - 1.0);
    float v2 = 1.0 - abs(2.0 * vnoise(p * 3.7 + vec2(t * 0.05, t * 0.04) + 31.0) - 1.0);
    col += uGlint * pow(v1 * v2, 2.8) * 0.2 * (1.0 - depth * 0.75);

    // A lazy swell coming in from the open sea: long bands a little
    // lighter than the water between them, and a broken thread of white
    // on the back of each.
    float phase = p.y * 3.1 + 0.6 * sin(p.x * 0.8 + 1.0) + (chop - 0.5) * 1.6;
    float turn = fract((phase + t * 0.5) / 6.2832);
    float crest = smoothstep(0.0, 0.04, turn) * pow(1.0 - smoothstep(0.04, 0.13, turn), 2.0);
    float run = smoothstep(0.45, 0.68, vnoise(p * vec2(0.7, 0.55) + vec2(2.0, t * 0.02)));
    col = mix(col, uShallow, smoothstep(0.5, 0.05, turn) * 0.1);
    col = mix(col, uFoam, crest * run * 0.3);

    // The pier's shadow on the water: the sun is over the player's right shoulder.
    float shade_ = pier(p + vec2(0.34, 0.3));
    col *= 1.0 - 0.3 * smoothstep(0.06, -0.1, shade_);
    // Under the edge of the deck the water goes dark.
    col *= 1.0 - 0.3 * smoothstep(0.1, 0.0, d);

    // The water breaks round everything that stands in it: a ring of
    // white lace that swells and draws back, milky water outside it.
    float lace = vnoise(p * 5.5 + vec2(t * 0.16, -t * 0.1));
    float surge = 0.5 + 0.5 * sin(t * 0.9 + p.x * 1.7 + p.y * 1.3);
    float reach = 0.07 + 0.06 * surge;
    float milk = smoothstep(reach + 0.2, reach * 0.4, obj);
    col = mix(col, mix(uShallow, uFoam, 0.6), milk * 0.32);
    float ring = 1.0 - smoothstep(reach * 0.45, reach, obj + (lace - 0.5) * 0.09);
    col = mix(col, uFoam, ring * 0.95);

    // Glitter: points of sun that come and go, each in its own time.
    vec2 g = p * 6.0 + vec2(t * 0.03, 0.0);
    vec2 gi = floor(g);
    float h = hash1(gi);
    vec2 gf = fract(g) - 0.5 - (vec2(hash1(gi + 3.1), hash1(gi + 7.7)) - 0.5) * 0.6;
    float twinkle = smoothstep(0.55, 1.0, 0.5 + 0.5 * sin(t * (0.7 + h * 0.9) + h * 40.0));
    float star = max(0.0, 1.0 - (abs(gf.x) * abs(gf.y) * 900.0 + dot(gf, gf) * 30.0));
    col += uGlint * star * step(0.55, h) * twinkle * 0.95;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function Sea() {
  const material = useRef<THREE.ShaderMaterial | null>(null);
  const params = useMemo(
    () => ({
      vertexShader: SEA_VERTEX,
      fragmentShader: SEA_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#1672b0') },
        uMid: { value: new THREE.Color('#1c9fc4') },
        uShallow: { value: new THREE.Color('#34bcc6') },
        uSand: { value: new THREE.Color('#9be4d0') },
        uFoam: { value: new THREE.Color('#f6fcf8') },
        uGlint: { value: new THREE.Color('#fffbe2') },
        uThings: {
          value: Array.from({ length: 4 }, (_, i) => {
            const r = ON_THE_SEA[i];
            return r ? new THREE.Vector3(r[0], r[1], r[2]) : new THREE.Vector3(0, 99, 0.01);
          }),
        },
      },
      transparent: true,
      depthWrite: false,
    }),
    [],
  );
  const tick = useMemo(
    () => (t: number) => {
      const m = material.current;
      if (m) m.uniforms.uTime.value = t;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh position={[0, GROUND + 0.02, 0]} frustumCulled={false} renderOrder={-1}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[SEA_SHEET, 3]} />
      </bufferGeometry>
      <shaderMaterial ref={material} args={[params]} />
    </mesh>
  );
}

/* ── the pier's own timber ────────────────────────────────────────── */

/** A flat striped awning on four posts, `y` high: the ticket booths the walk starts and ends under. */
function boothParts(x: number, z: number, a: string): Part[] {
  const parts: Part[] = [];
  const half = 0.31;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    parts.push(rod([x + sx * (half - 0.04), GROUND, z + sz * (half - 0.04)], [x + sx * (half - 0.04), 1.3, z + sz * (half - 0.04)], 0.02, WHITE, 0.02, 5));
  }
  parts.push({ g: box(half * 2 + 0.06, 0.03, half * 2 + 0.06), p: [x, 1.3, z], c: WHITE });
  const n = 6;
  for (let i = 0; i < n; i++) parts.push({ g: box((half * 2) / n + 0.001, 0.03, half * 2), p: [x - half + (i + 0.5) * ((half * 2) / n), 1.325, z], c: i % 2 === 0 ? a : CREAM });
  // A round sign on the roof: a ticket-office clock face, plain.
  parts.push({ g: cyl(0.12, 0.12, 0.03, 16), p: [x, 1.36, z], c: BUTTER });
  parts.push({ g: cyl(0.085, 0.085, 0.034, 16), p: [x, 1.362, z], c: WHITE });
  return parts;
}

/**
 * The kerb along every edge of the deck, the piles standing in the
 * water outside it, a ladder down to the sea, and the two ticket
 * awnings. One draw call.
 */
function PierTimber() {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const y = GROUND + 0.035;
    // The kerb along every edge, in short lengths.
    edgeSpots(0.3).forEach(([x, z, heading], i) => {
      parts.push({ g: box(0.11, 0.075, 0.31), p: [x, y, z], r: [0, heading, 0], c: tint(DARK_TIMBER, Math.floor(i / 5), 0.07) });
    });
    // The piles: tarred timber, a paler top where the sun has bleached it, a rope round a few of them.
    pileSpots().forEach(([x, z], i) => {
      parts.push({ g: cyl(0.085, 0.09, 0.5, 10), p: [x, GROUND - 0.2, z], c: tint('#6a5642', i, 0.08) });
      parts.push({ g: cyl(0.07, 0.07, 0.012, 10), p: [x, GROUND + 0.054, z], c: tint('#a08a6a', i, 0.08) });
      if (i % 3 === 0) parts.push({ g: hoop(0.092, 0.014, 12, 5), p: [x, GROUND + 0.0, z], c: '#d9c9a0' });
    });
    // The round decks under the rides are painted: a coral ring and a cream one inside the kerb.
    for (const [cx, cz, r] of RIDE_DECKS) {
      parts.push({ g: hoop(r - 0.14, 0.035, 48, 4), p: [cx, GROUND + 0.004, cz], s: [1, 0.2, 1], c: CORAL });
    }
    // The ladder down to the boats, on the end platform's left.
    {
      const a = -1.05;
      const x = ROUND_END[0] + Math.sin(a) * (ROUND_END[2] + 0.03);
      const z = ROUND_END[1] - Math.cos(a) * (ROUND_END[2] + 0.03);
      for (const s2 of [-1, 1]) parts.push(rod([x + s2 * 0.07, GROUND + 0.24, z - s2 * 0.05], [x + s2 * 0.07 - 0.06, GROUND - 0.3, z - s2 * 0.05 - 0.04], 0.014, IRON, 0.014, 5));
    }
    // Left on the deck in front of the pads: a striped towel with a straw hat on it, a pair of sandals,
    // and a coil of rope by a mooring cleat. All flat: this is right under the camera.
    {
      const towel = fuse([
        { g: box(0.52, 0.012, 0.95), c: '#fbf5e6' },
        ...[-0.19, -0.065, 0.065, 0.19].map((x, i): Part => ({ g: box(0.065, 0.014, 0.95), p: [x, 0.001, 0], c: i % 2 === 0 ? TEAL : CORAL })),
        { g: cyl(0.17, 0.17, 0.016, 16), p: [0.05, 0.02, -0.2], c: '#ead9a0' },
        { g: cyl(0.09, 0.1, 0.07, 14), p: [0.05, 0.055, -0.2], c: '#ead9a0' },
        { g: cyl(0.102, 0.102, 0.022, 14), p: [0.05, 0.035, -0.2], c: CORAL },
      ]);
      towel.rotateY(0.35);
      towel.translate(0.0, GROUND + 0.008, 7.1);
      parts.push({ g: towel });
      for (const [dx, dz] of [[0.5, 6.95], [0.62, 6.98]] as const) parts.push({ g: box(0.07, 0.014, 0.17), p: [dx, GROUND + 0.008, dz], r: [0, -0.3, 0], c: PINK });
      for (let k = 0; k < 4; k++) parts.push({ g: hoop(0.07 + k * 0.045, 0.02, 20, 5), p: [-1.42, GROUND + 0.02, 7.25], c: tint('#d9c9a0', k, 0.08) });
      parts.push({ g: box(0.26, 0.05, 0.06), p: [-1.42, GROUND + 0.07, 6.98], c: IRON });
      for (const s2 of [-1, 1]) parts.push({ g: cyl(0.025, 0.03, 0.06, 6), p: [-1.42 + s2 * 0.07, GROUND + 0.03, 6.98], c: IRON });
    }
    parts.push(...boothParts(BOOTHS[0][0], BOOTHS[0][1], CORAL));
    parts.push(...boothParts(BOOTHS[1][0], BOOTHS[1][1], TEAL));
    return fuse(parts);
  });
  return <Fused geo={geo} rough={0.85} />;
}

/* ── the Ferris wheel ─────────────────────────────────────────────── */

const WHEEL_COS = Math.cos(WHEEL.tilt);
const WHEEL_SIN = Math.sin(WHEEL.tilt);

/** How far round the wheel has turned at `t`, in radians. */
export function wheelAngle(t: number): number {
  return (t / WHEEL.turn) * TAU;
}

/** Where car `i` hangs from at `t`, in the world. The wheel's top is tipped away from the player. */
export function carAt(t: number, i: number, out: { x: number; y: number; z: number }): void {
  const a = wheelAngle(t) + (i / WHEEL.cars) * TAU;
  const px = Math.cos(a) * WHEEL.radius;
  const py = Math.sin(a) * WHEEL.radius;
  out.x = WHEEL.x + px;
  out.y = WHEEL.hub + py * WHEEL_COS;
  out.z = WHEEL.z - py * WHEEL_SIN;
}

/** The wheel itself, in its own plane (x and y), its axle along z. */
function wheelParts(): Part[] {
  const R = WHEEL.radius;
  const parts: Part[] = [];
  for (const z of [-0.075, 0.075]) {
    parts.push({ g: new THREE.TorusGeometry(R, 0.022, 6, 44), p: [0, 0, z], c: WHITE });
    parts.push({ g: new THREE.TorusGeometry(R * 0.56, 0.014, 5, 36), p: [0, 0, z], c: WHITE });
    for (let i = 0; i < WHEEL.cars * 2; i++) {
      const a = (i / (WHEEL.cars * 2)) * TAU;
      parts.push(rod([0, 0, z], [Math.cos(a) * R, Math.sin(a) * R, z], 0.011, i % 2 === 0 ? WHITE : CORAL, 0.011, 4));
    }
  }
  // The bar each car hangs from, across the two rims.
  for (let i = 0; i < WHEEL.cars; i++) {
    const a = (i / WHEEL.cars) * TAU;
    parts.push(rod([Math.cos(a) * R, Math.sin(a) * R, -0.085], [Math.cos(a) * R, Math.sin(a) * R, 0.085], 0.014, IRON, 0.014, 5));
  }
  // The middle of it: a painted sunburst, coral and cream by turns, and a gold boss on the axle.
  const burst = paintByFace(new THREE.CircleGeometry(R * 0.4, 32), (x, y) => {
    const k = Math.floor(((Math.atan2(y, x) + Math.PI) / TAU) * 16 + 1e-4) % 16;
    return k % 2 === 0 ? CORAL : CREAM;
  });
  parts.push({ g: burst, p: [0, 0, 0.09] });
  parts.push({ g: new THREE.TorusGeometry(R * 0.4, 0.016, 5, 32), p: [0, 0, 0.09], c: BUTTER });
  const boss = cyl(0.075, 0.075, 0.26, 14);
  boss.rotateX(Math.PI / 2);
  parts.push({ g: boss, p: [0, 0, 0.01], c: BUTTER });
  parts.push({ g: ball(0.06, 10, 8), p: [0, 0, 0.14], c: BUTTER });
  return parts;
}

/** What holds the wheel up: an axle carried on a frame of four legs that stands behind it, and the boarding steps. */
function wheelStandParts(): Part[] {
  const parts: Part[] = [];
  // The back end of the axle: behind and below the wheel's plane.
  const back: V3 = [WHEEL.x, WHEEL.hub - WHEEL_SIN * 0.2, WHEEL.z - WHEEL_COS * 0.2];
  parts.push(rod([WHEEL.x, WHEEL.hub, WHEEL.z], back, 0.04, IRON, 0.04, 8));
  for (const [dx, dz] of [[-0.48, 0.1], [0.48, 0.1], [-0.38, -0.66], [0.38, -0.66]] as const) {
    parts.push(rod([WHEEL.x + dx, GROUND, WHEEL.z + dz], back, 0.03, TEAL, 0.024, 6));
    parts.push({ g: box(0.16, 0.04, 0.16), p: [WHEEL.x + dx, GROUND + 0.02, WHEEL.z + dz], c: IRON });
  }
  parts.push(rod([WHEEL.x - 0.44, GROUND + 0.2, WHEEL.z - 0.46], [WHEEL.x + 0.44, GROUND + 0.2, WHEEL.z - 0.46], 0.016, TEAL, 0.016, 5));
  // The boarding platform under the lowest car, with two steps up to it.
  const z = WHEEL.z + WHEEL_SIN * WHEEL.radius;
  parts.push({ g: box(0.62, 0.1, 0.34), p: [WHEEL.x, GROUND + 0.05, z + 0.04], c: TIMBER });
  parts.push({ g: box(0.56, 0.012, 0.28), p: [WHEEL.x, GROUND + 0.106, z + 0.04], c: CORAL });
  parts.push({ g: box(0.3, 0.05, 0.12), p: [WHEEL.x + 0.5, GROUND + 0.025, z + 0.04], c: TIMBER });
  return parts;
}

/** One car, hanging from the origin: a round tub under a little roof. Painted by the instance. */
function carGeometry(): THREE.BufferGeometry {
  return fuse([
    { g: cone(0.135, 0.075, 12), p: [0, -0.06, 0], c: '#ffffff' },
    { g: cyl(0.105, 0.085, 0.11, 12), p: [0, -0.235, 0], c: '#ffffff' },
    { g: hoop(0.105, 0.012, 12, 5), p: [0, -0.18, 0], c: '#fff8e8' },
    rod([-0.09, -0.09, 0], [-0.09, -0.19, 0], 0.008, '#9aa4a8', 0.008, 4),
    rod([0.09, -0.09, 0], [0.09, -0.19, 0], 0.008, '#9aa4a8', 0.008, 4),
    rod([0, 0, 0], [0, -0.04, 0], 0.012, '#9aa4a8', 0.012, 4),
  ]);
}

const CAR_HUES = [CORAL, BUTTER, TEAL, PINK, SKY, CREAM, '#f29b7a', AQUA];

function FerrisWheel() {
  const spin = useRef<THREE.Group | null>(null);
  const cars = useRef<THREE.InstancedMesh | null>(null);
  const bulbs = useRef<THREE.InstancedMesh | null>(null);
  const wheel = useBuilt(() => fuse(wheelParts()));
  const stand = useBuilt(() => fuse(wheelStandParts()));
  const car = useBuilt(carGeometry);
  const BULBS = WHEEL.cars * 3;
  useLayoutEffect(() => {
    const b = bulbs.current;
    const c = cars.current;
    if (b) {
      for (let i = 0; i < BULBS; i++) {
        const a = ((i + 0.5) / BULBS) * TAU;
        DUMMY.position.set(Math.cos(a) * WHEEL.radius, Math.sin(a) * WHEEL.radius, 0.1);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.setScalar(1);
        DUMMY.updateMatrix();
        b.setMatrixAt(i, DUMMY.matrix);
      }
      b.instanceMatrix.needsUpdate = true;
    }
    if (c) {
      for (let i = 0; i < WHEEL.cars; i++) c.setColorAt(i, HUE.set(CAR_HUES[i % CAR_HUES.length]));
      if (c.instanceColor) c.instanceColor.needsUpdate = true;
    }
  }, [BULBS]);
  const tick = useMemo(
    () => (t: number) => {
      const s = spin.current;
      const c = cars.current;
      if (!s || !c) return;
      s.rotation.z = wheelAngle(t);
      for (let i = 0; i < WHEEL.cars; i++) {
        carAt(t, i, AT);
        DUMMY.position.set(AT.x, AT.y, AT.z);
        DUMMY.rotation.set(0.05 * Math.sin(t * 0.9 + i * 1.3), i * 0.8, 0.07 * Math.sin(t * 0.7 + i * 2.1));
        DUMMY.scale.setScalar(1);
        DUMMY.updateMatrix();
        c.setMatrixAt(i, DUMMY.matrix);
      }
      c.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={stand} rough={0.6} />
      <group position={[WHEEL.x, WHEEL.hub, WHEEL.z]} rotation={[-WHEEL.tilt, 0, 0]}>
        <group ref={spin}>
          <Fused geo={wheel} rough={0.55} />
          <instancedMesh ref={bulbs} args={[undefined, undefined, BULBS]} frustumCulled={false}>
            <sphereGeometry args={[0.034, 8, 6]} />
            <meshBasicMaterial color="#fff3c4" toneMapped={false} />
          </instancedMesh>
        </group>
      </group>
      <instancedMesh ref={cars} args={[undefined, undefined, WHEEL.cars]} frustumCulled={false} geometry={car}>
        <meshStandardMaterial vertexColors roughness={0.5} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}

/* ── the carousel ─────────────────────────────────────────────────── */

/** How far round the carousel has turned at `t`. */
export function carouselAngle(t: number): number {
  return -(t / CAROUSEL.turn) * TAU;
}

/** How high horse `i` is riding at `t`, above the deck: they rise and fall by turns. */
export function horseLift(t: number, i: number): number {
  return 0.3 + 0.07 * Math.sin(t * 1.5 + i * 2.6);
}

/** What stands still: the round deck, painted in rings, and the mirrored drum in the middle. */
function carouselBaseParts(): Part[] {
  const R = CAROUSEL.deck;
  const top = paintByFace(new THREE.CircleGeometry(R, 48), (x, y) => {
    const r = Math.hypot(x, y);
    // The ring the horses ride round is a deep sea green: pale horses on a pale deck were nothing at all.
    return r > R * 0.93 ? CORAL : r > R * 0.88 ? BUTTER : r > R * 0.5 ? '#2a7f84' : r > R * 0.45 ? BUTTER : '#e9dcc0';
  });
  top.rotateX(-Math.PI / 2);
  const drum = paintByFace(new THREE.CylinderGeometry(0.19, 0.19, 0.6, 24, 1, true), (x, _y, z) => {
    const k = Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * 12 + 1e-4) % 12;
    return k % 2 === 0 ? '#cfe6ee' : BUTTER;
  });
  return [
    { g: cyl(R, R + 0.03, 0.1, 40), p: [0, GROUND + 0.05, 0], c: CORAL },
    { g: top, p: [0, GROUND + 0.102, 0] },
    { g: drum, p: [0, GROUND + 0.4, 0] },
  ];
}

/** What goes round: the striped canopy, its scalloped edge, the outer ring the poles hang from, and the poles. */
function carouselTopParts(): Part[] {
  const parts: Part[] = [];
  const y = GROUND + 0.74;
  const roof = paintByFace(new THREE.ConeGeometry(0.4, 0.2, 24, 1, true), (x, _y, z) => {
    const k = Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * 12 + 1e-4) % 12;
    return k % 2 === 0 ? CORAL : '#fbf5e6';
  });
  parts.push({ g: roof, p: [0, y + 0.12, 0] });
  const skirt = paintByFace(new THREE.CylinderGeometry(0.4, 0.41, 0.07, 24, 1, true), (x, _y, z) => {
    const k = Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * 12 + 1e-4) % 12;
    return k % 2 === 0 ? '#fbf5e6' : TEAL;
  });
  parts.push({ g: skirt, p: [0, y - 0.03, 0] });
  parts.push({ g: ball(0.06, 10, 8), p: [0, y + 0.27, 0], c: BUTTER });
  parts.push(rod([0, y + 0.3, 0], [0, y + 0.5, 0], 0.008, WHITE, 0.008, 4));
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, y + 0.5, 0, 0, y + 0.4, 0, 0.18, y + 0.42, 0.1]), 3));
  flag.computeVertexNormals();
  parts.push({ g: flag, c: TEAL });
  // The ring outside the canopy, on spokes, and a gold pole down from it for every horse.
  parts.push({ g: hoop(CAROUSEL.ring, 0.016, 36, 5), p: [0, y, 0], c: BUTTER });
  for (let i = 0; i < CAROUSEL.horses; i++) {
    const a = (i / CAROUSEL.horses) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    parts.push(rod([c * 0.38, y, s * 0.38], [c * CAROUSEL.ring, y, s * CAROUSEL.ring], 0.01, BUTTER, 0.01, 4));
    parts.push(rod([c * CAROUSEL.ring, GROUND + 0.1, s * CAROUSEL.ring], [c * CAROUSEL.ring, y, s * CAROUSEL.ring], 0.012, BUTTER, 0.012, 5));
  }
  return parts;
}

/**
 * One galloper, nose toward +z, its middle on the origin, drawn to be a
 * horse from OVERHEAD, which is where it is seen from: a long body, a
 * neck and head out in front with two ears, a gilded mane down the neck
 * and a gilded tail streaming behind, a saddle on a cloth wider than
 * the body, and all four legs flung out fore and aft at full gallop.
 * Painted by the instance.
 */
function horseGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(1, 12, 8);
  body.scale(0.082, 0.07, 0.18);
  const head = new THREE.SphereGeometry(1, 10, 7);
  head.scale(0.05, 0.05, 0.09);
  const rump = new THREE.SphereGeometry(1, 10, 7);
  rump.scale(0.086, 0.07, 0.09);
  const gilt = '#e0b04a';
  const parts: Part[] = [
    { g: body, c: '#ffffff' },
    { g: rump, p: [0, 0.005, -0.1], c: '#ffffff' },
    { g: box(0.062, 0.14, 0.075), p: [0, 0.075, 0.165], r: [0.75, 0, 0], c: '#ffffff' },
    { g: head, p: [0, 0.13, 0.27], r: [0.3, 0, 0], c: '#ffffff' },
    { g: cone(0.018, 0.05, 5), p: [-0.028, 0.185, 0.215], c: '#ffffff' },
    { g: cone(0.018, 0.05, 5), p: [0.028, 0.185, 0.215], c: '#ffffff' },
    // The mane, down the top of the neck, and the tail.
    { g: box(0.03, 0.045, 0.2), p: [0, 0.145, 0.13], r: [0.75, 0, 0], c: gilt },
    { g: cone(0.045, 0.2, 6), p: [0, 0.04, -0.27], r: [-1.75, 0, 0], c: gilt },
    // The saddle cloth, wider than the horse, and the saddle on it.
    { g: box(0.215, 0.014, 0.15), p: [0, 0.068, -0.01], c: '#f6e2a0' },
    { g: box(0.11, 0.035, 0.11), p: [0, 0.085, -0.01], c: '#d9665c' },
    { g: box(0.1, 0.012, 0.012), p: [0, 0.12, 0.3], c: '#d9665c' },
  ];
  // Legs at full stretch: the fore pair reaching out past the chest, the hind pair kicked out behind.
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.028, 0.03, 0.17), p: [s * 0.064, -0.045, 0.2], r: [0.3, s * 0.12, 0], c: '#ffffff' });
    parts.push({ g: box(0.028, 0.03, 0.17), p: [s * 0.064, -0.045, -0.2], r: [-0.3, -s * 0.12, 0], c: '#ffffff' });
    parts.push({ g: box(0.032, 0.03, 0.035), p: [s * 0.075, -0.07, 0.285], c: gilt });
    parts.push({ g: box(0.032, 0.03, 0.035), p: [s * 0.075, -0.07, -0.285], c: gilt });
  }
  return fuse(parts);
}

/** How big a galloper is drawn: about 0.8 long, four of them round a ring of 4. */
const HORSE_SCALE = 1.35;

const HORSE_HUES = ['#fffaf0', '#ffe2de', '#fff1c8', '#eaf6f3'];

function Carousel() {
  const spin = useRef<THREE.Group | null>(null);
  const horses = useRef<THREE.InstancedMesh | null>(null);
  const bulbs = useRef<THREE.InstancedMesh | null>(null);
  const base = useBuilt(() => fuse(carouselBaseParts()));
  const top = useBuilt(() => fuse(carouselTopParts()));
  const horse = useBuilt(horseGeometry);
  const BULBS = 12;
  useLayoutEffect(() => {
    const b = bulbs.current;
    const h = horses.current;
    if (b) {
      for (let i = 0; i < BULBS; i++) {
        const a = ((i + 0.5) / BULBS) * TAU;
        DUMMY.position.set(Math.cos(a) * 0.415, GROUND + 0.75, Math.sin(a) * 0.415);
        DUMMY.rotation.set(0, 0, 0);
        DUMMY.scale.setScalar(1);
        DUMMY.updateMatrix();
        b.setMatrixAt(i, DUMMY.matrix);
      }
      b.instanceMatrix.needsUpdate = true;
    }
    if (h) {
      for (let i = 0; i < CAROUSEL.horses; i++) h.setColorAt(i, HUE.set(HORSE_HUES[i % HORSE_HUES.length]));
      if (h.instanceColor) h.instanceColor.needsUpdate = true;
    }
  }, []);
  const tick = useMemo(
    () => (t: number) => {
      const s = spin.current;
      const h = horses.current;
      if (!s || !h) return;
      s.rotation.y = carouselAngle(t);
      for (let i = 0; i < CAROUSEL.horses; i++) {
        const a = (i / CAROUSEL.horses) * TAU;
        DUMMY.position.set(Math.cos(a) * CAROUSEL.ring, GROUND + horseLift(t, i), Math.sin(a) * CAROUSEL.ring);
        // Nose along the way it is going. The first build had them a half turn out, galloping backwards.
        DUMMY.rotation.set(0.1 * Math.sin(t * 1.5 + i * 2.6 + 1.2), -a, 0);
        DUMMY.scale.setScalar(HORSE_SCALE);
        DUMMY.updateMatrix();
        h.setMatrixAt(i, DUMMY.matrix);
      }
      h.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[CAROUSEL.x, 0, CAROUSEL.z]}>
      <Fused geo={base} rough={0.6} />
      <group ref={spin}>
        <Fused geo={top} rough={0.6} />
        <instancedMesh ref={horses} args={[undefined, undefined, CAROUSEL.horses]} frustumCulled={false} geometry={horse}>
          <meshStandardMaterial vertexColors roughness={0.45} side={THREE.DoubleSide} />
        </instancedMesh>
        <instancedMesh ref={bulbs} args={[undefined, undefined, BULBS]} frustumCulled={false}>
          <sphereGeometry args={[0.03, 8, 6]} />
          <meshBasicMaterial color="#fff3c4" toneMapped={false} />
        </instancedMesh>
      </group>
    </group>
  );
}

/* ── the walkers ──────────────────────────────────────────────────── */

/* Shirts strong enough to be seen on sun-bleached boards; none is a face colour. */
const SHIRTS = ['#cf5a50', '#2a7f84', '#dba02e', '#5a7fc4', '#3d5a60', '#d9648c', '#3f8a6c'];
const SKINS = ['#e9bf9a', '#c98f66', '#f1cfae', '#a8704c', '#e2b08a', '#d9a47a', '#f1cfae'];
const HATS = ['#f8f5ec', '#e37f76', '#2f8f8a', '#f8f5ec', '#efc45c', '#e37f76', '#f8f5ec'];
const HAIR = ['#4a3226', '#2e2420', '#8a5a34', '#2e2420', '#c9a05c', '#4a3226', '#6a4630'];
const BALLOONS = [CORAL, SKY, BUTTER, PINK, AQUA, CORAL, SKY];

/** Whether walker `i` is a child, carries a balloon (or else an ice cream), and wears a brimmed hat (or else a cap of hair). */
const isChild = (i: number) => i % 3 === 2;
const hasBalloon = (i: number) => i % 2 === 0;
const hasHat = (i: number) => i % 4 !== 3;

/**
 * Balls a walker is made of (head, balloon or scoop, second scoop,
 * shoulders, two arms) and cylinders (brim, crown, string or wafer).
 * From overhead a person is a head on a pair of shoulders with an arm
 * swinging either side; the first build had a sun hat wider than the
 * shoulders, and the walkers were a row of pale discs.
 */
const BALLS = 6;
const CYLS = 3;

/** The walker being posed: its size, its bounce, and the way it faces. Scratch for `place`. */
const POSE = { k: 1, bob: 0, sin: 0, cos: 1 };
/** Puts `o` at a point given as (to the walker's side, up, ahead of them), in the world. */
function place(o: THREE.Object3D, side: number, up: number, fore: number): void {
  o.position.set(
    SPOT.x + (side * POSE.cos + fore * POSE.sin) * POSE.k,
    GROUND + up * POSE.k + POSE.bob,
    SPOT.z + (-side * POSE.sin + fore * POSE.cos) * POSE.k,
  );
}

function Walkers() {
  const bodies = useRef<THREE.InstancedMesh | null>(null);
  const balls = useRef<THREE.InstancedMesh | null>(null);
  const cyls = useRef<THREE.InstancedMesh | null>(null);
  useLayoutEffect(() => {
    const b = bodies.current;
    const s = balls.current;
    const c = cyls.current;
    if (!b || !s || !c) return;
    for (let i = 0; i < WALKERS; i++) {
      b.setColorAt(i, HUE.set(SHIRTS[i % SHIRTS.length]));
      s.setColorAt(i * BALLS, HUE.set(hasHat(i) ? SKINS[i % SKINS.length] : HAIR[i % HAIR.length]));
      s.setColorAt(i * BALLS + 1, HUE.set(hasBalloon(i) ? BALLOONS[i % BALLOONS.length] : '#fbf3e0'));
      s.setColorAt(i * BALLS + 2, HUE.set(PINK));
      s.setColorAt(i * BALLS + 3, HUE.set(SHIRTS[i % SHIRTS.length]));
      s.setColorAt(i * BALLS + 4, HUE.set(SKINS[i % SKINS.length]));
      s.setColorAt(i * BALLS + 5, HUE.set(SKINS[i % SKINS.length]));
      c.setColorAt(i * CYLS, HUE.set(HATS[i % HATS.length]));
      c.setColorAt(i * CYLS + 1, HUE.set(HATS[i % HATS.length]).multiplyScalar(0.92));
      c.setColorAt(i * CYLS + 2, HUE.set(hasBalloon(i) ? '#f4efe2' : '#d6a45e'));
    }
    for (const m of [b, s, c]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  const tick = useMemo(
    () => (t: number) => {
      const b = bodies.current;
      const s = balls.current;
      const c = cyls.current;
      if (!b || !s || !c) return;
      for (let i = 0; i < WALKERS; i++) {
        const u = walkerU(t, i);
        walkAt(u, SPOT);
        // Under the awnings at either end they are out of sight, and are not drawn at all.
        const shown = Math.min(1, u / 0.012, (1 - u) / 0.012);
        const k = WALKER_SCALE * (isChild(i) ? 0.76 : 1) * (shown <= 0 ? 0 : shown);
        const step = t * (isChild(i) ? 7.5 : 6) + i * 1.7;
        const bob = Math.abs(Math.sin(step)) * 0.025 * k;
        const sway = Math.sin(step) * 0.05;
        POSE.k = k;
        POSE.bob = bob;
        POSE.sin = Math.sin(SPOT.heading);
        POSE.cos = Math.cos(SPOT.heading);

        // The body.
        place(DUMMY, 0, 0.26, 0);
        DUMMY.rotation.set(0, SPOT.heading, sway);
        DUMMY.scale.setScalar(k);
        DUMMY.updateMatrix();
        b.setMatrixAt(i, DUMMY.matrix);

        // The head, or the hair on it.
        place(DUMMY, 0, 0.6, 0);
        DUMMY.rotation.set(0, SPOT.heading, 0);
        DUMMY.scale.setScalar(0.105 * k);
        DUMMY.updateMatrix();
        s.setMatrixAt(i * BALLS, DUMMY.matrix);

        // The shoulders, in the shirt's colour, and an arm either side: the left one swings with the
        // stride, the right one is held out to whatever is being carried.
        place(DUMMY, 0, 0.485, 0);
        DUMMY.scale.set(0.155 * k, 0.07 * k, 0.092 * k);
        DUMMY.updateMatrix();
        s.setMatrixAt(i * BALLS + 3, DUMMY.matrix);
        place(DUMMY, -0.162, 0.43, Math.sin(step) * 0.075);
        DUMMY.scale.set(0.038 * k, 0.045 * k, 0.085 * k);
        DUMMY.updateMatrix();
        s.setMatrixAt(i * BALLS + 4, DUMMY.matrix);
        place(DUMMY, 0.16, 0.44, 0.07);
        DUMMY.updateMatrix();
        s.setMatrixAt(i * BALLS + 5, DUMMY.matrix);

        // The hat: a brim narrower than the shoulders and a low crown. Bare heads have none.
        const hat = hasHat(i) ? k : 0;
        place(DUMMY, 0, 0.675, 0);
        DUMMY.scale.set(0.128 * hat, 0.016 * hat, 0.128 * hat);
        DUMMY.updateMatrix();
        c.setMatrixAt(i * CYLS, DUMMY.matrix);
        place(DUMMY, 0, 0.715, 0);
        DUMMY.scale.set(0.08 * hat, 0.07 * hat, 0.08 * hat);
        DUMMY.updateMatrix();
        c.setMatrixAt(i * CYLS + 1, DUMMY.matrix);

        if (hasBalloon(i)) {
          // A balloon on a string from the hand, trailing a little behind and nodding.
          const lag = 0.12 + 0.04 * Math.sin(t * 0.9 + i);
          const side = 0.2 + 0.03 * Math.sin(t * 0.7 + i * 2.2);
          place(DUMMY, side, 1.12, -lag);
          DUMMY.rotation.set(0, 0, 0);
          DUMMY.scale.set(0.15 * k, 0.172 * k, 0.15 * k);
          DUMMY.updateMatrix();
          s.setMatrixAt(i * BALLS + 1, DUMMY.matrix);
          DUMMY.scale.setScalar(0);
          DUMMY.updateMatrix();
          s.setMatrixAt(i * BALLS + 2, DUMMY.matrix);
          place(DUMMY, 0.17, 0.7, -lag * 0.5);
          DUMMY.rotation.set(0, SPOT.heading, 0);
          DUMMY.scale.set(0.006 * k, 0.6 * k, 0.006 * k);
          DUMMY.updateMatrix();
          c.setMatrixAt(i * CYLS + 2, DUMMY.matrix);
        } else {
          // An ice cream held out in front: a wafer and two scoops.
          place(DUMMY, 0.14, 0.44, 0.1);
          DUMMY.rotation.set(0, SPOT.heading, 0);
          DUMMY.scale.set(0.034 * k, 0.11 * k, 0.034 * k);
          DUMMY.updateMatrix();
          c.setMatrixAt(i * CYLS + 2, DUMMY.matrix);
          place(DUMMY, 0.14, 0.52, 0.1);
          DUMMY.scale.setScalar(0.06 * k);
          DUMMY.updateMatrix();
          s.setMatrixAt(i * BALLS + 1, DUMMY.matrix);
          place(DUMMY, 0.14, 0.595, 0.1);
          DUMMY.scale.setScalar(0.048 * k);
          DUMMY.updateMatrix();
          s.setMatrixAt(i * BALLS + 2, DUMMY.matrix);
        }
      }
      b.instanceMatrix.needsUpdate = true;
      s.instanceMatrix.needsUpdate = true;
      c.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, WALKERS]} frustumCulled={false}>
        <cylinderGeometry args={[0.085, 0.125, 0.5, 12]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={balls} args={[undefined, undefined, WALKERS * BALLS]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 9]} />
        <meshStandardMaterial color="#ffffff" roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={cyls} args={[undefined, undefined, WALKERS * CYLS]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 14]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

/* ── the gulls ────────────────────────────────────────────────────── */

/** One gull gliding, beak toward +z: white body, grey wings held in a shallow M, black tips, a yellow beak. */
function gullGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(1, 10, 8);
  body.scale(0.055, 0.045, 0.15);
  const parts: Part[] = [
    { g: body, c: '#f8f8f4' },
    { g: ball(0.042, 8, 6), p: [0, 0.02, 0.15], c: '#f8f8f4' },
    { g: cone(0.016, 0.07, 6), p: [0, 0.015, 0.215], r: [Math.PI / 2, 0, 0], c: '#e2a83a' },
    { g: box(0.09, 0.01, 0.1), p: [0, 0.005, -0.18], c: '#f0f1ee' },
  ];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.2, 0.014, 0.13), p: [s * 0.13, 0.04, 0.02], r: [0, -s * 0.18, s * 0.22], c: '#b4bcc6' });
    parts.push({ g: box(0.17, 0.012, 0.1), p: [s * 0.29, 0.045, -0.02], r: [0, s * 0.42, -s * 0.2], c: '#a8b1bc' });
    parts.push({ g: box(0.07, 0.012, 0.07), p: [s * 0.385, 0.03, -0.065], r: [0, s * 0.42, -s * 0.2], c: '#2e3034' });
  }
  return fuse(parts);
}

function Gulls() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const gull = useBuilt(gullGeometry);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < GULLS.length; i++) {
        const heading = gullAt(t, i, AT);
        DUMMY.position.set(AT.x, AT.y, AT.z);
        // Banked into its turn, the nose rising and falling a little.
        DUMMY.rotation.set(0.06 * Math.sin(t * 0.5 + i), heading, (i % 2 ? 0.2 : -0.2) + 0.08 * Math.sin(t * 0.8 + i * 1.7), 'YXZ');
        DUMMY.scale.setScalar(1.05);
        DUMMY.updateMatrix();
        m.setMatrixAt(i, DUMMY.matrix);
      }
      DUMMY.rotation.order = 'XYZ';
      m.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, GULLS.length]} frustumCulled={false} geometry={gull}>
      <meshStandardMaterial vertexColors roughness={0.8} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/** Everything that moves at the Seaside Fair, and the sea it stands in. */
export function FairLife() {
  return (
    <group>
      <Sea />
      <PierTimber />
      <FerrisWheel />
      <Carousel />
      <Walkers />
      <Gulls />
    </group>
  );
}
