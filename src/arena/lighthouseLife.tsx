import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Instanced, Placement } from './Instanced';
import { CREEL_HEIGHT, CREEL_TOP } from './lighthouseBoard';
import { HARBOUR_LAMP, LAMP, POINT_END_Z, POINT_HALF_WIDTH, shoreDistance, SPUR } from './lighthousePlace';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import { ARENA_THEMES } from './themeData';

/**
 * Lighthouse Point's life, Season 3 of the pass, Rumble & Rain (built
 * 11 Dec 2026): a rough sea round three sides of the point, its swell
 * running in to break white on the rocks; gulls hanging in the wind;
 * the tall light's beam turning; and now and then lightning far out,
 * with no sound at all.
 *
 * What the plan asked for and what this camera allows (it looks almost
 * straight down, and scenery is told nothing about the dice):
 *
 * - The sea is flat, a sliver down each side of the board and the band
 *   beyond the far wall, drawn by one shader on one mesh. The shore is
 *   the same line the rocks stand along (lighthousePlace.ts).
 * - The beam is a pale wedge of light turning about the lamp, level
 *   with it, never a lamp of its own: the rig is three fixed lights.
 *   It passes over the board once every seven seconds, and the lamp's
 *   halo swells as it comes round. That is the "warm pulse". Over the
 *   floor and the jail it is held to a faint wash (BEAM_ON_BOARD), so
 *   that a face or a figure under it keeps its own colour.
 * - The lightning is light on the water, from beyond the top of the
 *   frame, rising over a quarter of a second and dying away over two:
 *   slow enough for twenty frames a second, and nothing flashes white.
 * - The gulls keep over the strips and the sea, never over the tray.
 *
 * Everything moves on scenery ticks that allocate nothing
 * (sceneryClock.ts).
 */

/** A repeatable 0..1 jitter. Never random. */
const jit = (i: number, k: number): number => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/* ── the swell ────────────────────────────────────────────────────── */

/** Radians of wave per unit of distance, and per second. */
const SWELL_K = 4.2;
const SWELL_W = 0.72;
/** The way the swell runs: in from the open sea beyond the far wall, a little across. */
const SWELL_DIR: readonly [number, number] = [0.24, 0.97];

/**
 * Where the swell is in its cycle at a spot: 0 as a crest arrives. The
 * shader works out the same sum, so the spray goes up where and when
 * the water goes white.
 */
function swellTurn(x: number, z: number, t: number): number {
  const phase =
    t * SWELL_W - SWELL_K * (x * SWELL_DIR[0] + z * SWELL_DIR[1]) + 0.9 * Math.sin(x * 0.7 + 1.3) + 0.7 * Math.sin(z * 0.9 - x * 0.4);
  const turn = phase / (Math.PI * 2);
  return turn - Math.floor(turn);
}

/* ── lightning ────────────────────────────────────────────────────── */

const FLASH_EVERY = 27;

function pulse(d: number): number {
  return d < 0 ? 0 : (1 - Math.exp(-d * 4.5)) * Math.exp(-d * 2.4);
}

/** How bright the far-off lightning is at `t`, 0 to 1: a soft double flicker now and then. */
export function lightningAt(t: number): number {
  const k = Math.floor(t / FLASH_EVERY);
  const dt = t - (k * FLASH_EVERY + 4 + jit(k, 3) * 15);
  if (dt < 0 || dt > 3.2) return 0;
  return Math.min(1, (pulse(dt) + 0.55 * pulse(dt - 0.6)) * 1.9);
}

/** Where along the horizon this flash is. */
function lightningX(t: number): number {
  return (jit(Math.floor(t / FLASH_EVERY), 5) - 0.5) * 8;
}

/* ── the sea ──────────────────────────────────────────────────────── */

/** The rocks and buoys that stand in the sea, from the theme's own prop list: [x, z, radius]. */
const IN_THE_SEA: [number, number, number][] = ARENA_THEMES.lighthouse.props
  .filter((p) => shoreDistance(p.x, p.z) > 0.15)
  .slice(0, 6)
  .map((p) => [p.x, p.z, (p.kind === 'buoy' ? 0.2 : 0.3) * (p.scale ?? 1)]);

const quad = (x0: number, x1: number, z0: number, z1: number): number[] => [
  x0, 0, z0, x0, 0, z1, x1, 0, z1,
  x0, 0, z0, x1, 0, z1, x1, 0, z0,
];

/**
 * The band beyond the far wall and a strip down each side: nothing under
 * the tray. It runs well past what a phone shows, because the sea must
 * not stop at a ruled line inside any frame the game draws. An iPad's
 * frame is half as wide again as a phone's (to x 7.3 at the far end);
 * and with two players on an iPad each half of the screen is a board of
 * its own, half as tall and so twice as wide again (to x 14.6, or 15.6
 * if anything is taken off its height). At 12 the water stopped short
 * there with a band of flat turf beyond it, down both sides of both
 * halves. What is over the land is thrown away by the shader, and what
 * is off the screen is never drawn, so the width costs a phone nothing.
 * It is also wider than the ground under it (ThemedArena's GROUND_SPAN,
 * 13 either side), so the edge of that is under water too.
 */
export const SEA_REACH = { x: 17, far: -14, near: 9.6 } as const;
const SEA_SHEET = new Float32Array([
  ...quad(-SEA_REACH.x, SEA_REACH.x, SEA_REACH.far, -6.4),
  ...quad(-SEA_REACH.x, -3.0, -6.4, SEA_REACH.near),
  ...quad(3.0, SEA_REACH.x, -6.4, SEA_REACH.near),
]);

const SEA_VERTEX = `
  varying vec2 vP;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vP = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** The shore, as lighthousePlace.ts's shoreDistance works it out. Change the two together. */
const SEA_COAST_GLSL = `
  float shore(vec2 p) {
    float half_ = ${POINT_HALF_WIDTH.toFixed(3)} + smoothstep(2.0, 5.2, p.y) * 1.7;
    float rnd = 0.7;
    float qx = abs(p.x) - (half_ - rnd);
    float qz = ${(POINT_END_Z + 0.7).toFixed(3)} - p.y;
    float strip = length(max(vec2(qx, qz), 0.0)) + min(max(qx, qz), 0.0) - rnd;
    float spur = length(p - vec2(${SPUR[0].toFixed(3)}, ${SPUR[1].toFixed(3)})) - ${SPUR[2].toFixed(3)};
    float k = 0.35;
    float h = clamp(0.5 + 0.5 * (spur - strip) / k, 0.0, 1.0);
    float land = mix(spur, strip, h) - k * h * (1.0 - h);
    return land + 0.09 * sin(p.y * 1.7 + p.x * 0.6) + 0.06 * sin(p.x * 3.1 - p.y * 2.3 + 1.0);
  }
`;

const SEA_FRAGMENT = `
  uniform float uTime;
  uniform float uFlash;
  uniform float uFlashX;
  uniform vec3 uDeep;
  uniform vec3 uShelf;
  uniform vec3 uFoam;
  uniform vec3 uWet;
  uniform vec3 uRocks[6];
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
  // Two octaves, the second turned, so nothing lines up with the axes.
  float cloud(vec2 p) {
    return vnoise(p) * 0.62 + vnoise(mat2(0.8, -0.6, 0.6, 0.8) * p * 2.07 + 3.7) * 0.38;
  }
  ${SEA_COAST_GLSL}

  void main() {
    vec2 p = vP;
    float t = uTime;
    float d = shore(p);
    if (d < -0.2) discard;
    // The rocks that stand in the water turn the swell as the shore does.
    for (int i = 0; i < 6; i++) {
      float r = length(p - uRocks[i].xy) - uRocks[i].z;
      float h = clamp(0.5 + 0.5 * (r - d) / 0.3, 0.0, 1.0);
      d = mix(r, d, h) - 0.3 * h * (1.0 - h);
    }

    // A dark, stormy blue-green out in the open water, a deep greyish
    // teal over the shelf where the bottom shows through, the line
    // between them wandering with the chop. (Repainted 13 Dec 2026: the
    // first sea was one slate grey slab scribbled all over with white.
    // The second was a holiday turquoise; David: "Darken the sea.")
    float chop = cloud(p * 0.9 + vec2(t * 0.04, -t * 0.06));
    float fine = cloud(p * 2.6 - vec2(t * 0.08, t * 0.05) + 5.0);
    float depth = smoothstep(0.0, 1.45, d + (chop - 0.5) * 0.8);
    vec3 col = mix(uShelf, uDeep, depth);
    col = mix(col, uDeep * 0.8, smoothstep(2.5, 8.0, d) * 0.55);
    col *= 0.93 + 0.14 * chop;
    // Light caught in the shallows: thin bright veins that drift.
    float vein = 1.0 - abs(2.0 * cloud(p * 1.9 + vec2(-t * 0.05, t * 0.04) + 13.0) - 1.0);
    col += uShelf * pow(vein, 9.0) * 0.3 * (1.0 - depth * 0.85);

    // The swell: long backs running in to the shore, each a band of
    // lighter water with a darker trough behind it, and a thin broken
    // line of foam on the crest that thickens as it nears the rocks.
    // They come in from the open sea, and only swing to face the
    // rocks in the last stride, as a real swell does on a point.
    float open_ = 0.9 * sin(p.x * 0.7 + 1.3) + 0.7 * sin(p.y * 0.9 - p.x * 0.4)
      - ${SWELL_K.toFixed(2)} * dot(p, vec2(${SWELL_DIR[0].toFixed(2)}, ${SWELL_DIR[1].toFixed(2)}));
    float wrap = smoothstep(0.9, 0.0, d);
    float phase = open_ + wrap * d * 3.0 + (chop - 0.5) * 1.2;
    float turn = fract((phase + t * ${SWELL_W.toFixed(2)}) / 6.2832);
    float crest = smoothstep(0.0, 0.025, turn) * pow(1.0 - smoothstep(0.025, 0.16, turn), 2.0);
    float run = smoothstep(0.42, 0.66, vnoise(p * vec2(0.8, 0.65) + vec2(3.0, t * 0.03)));
    float inshore = smoothstep(2.4, 0.3, d);
    col *= 1.0 - 0.13 * smoothstep(0.6, 0.97, turn);
    col = mix(col, uShelf, smoothstep(0.42, 0.03, turn) * 0.2);
    col = mix(col, uFoam, crest * run * (0.1 + 0.7 * inshore));

    // Surf on the rocks: a band of white all the way round the shore
    // and round every rock that stands in the water, its outer edge
    // torn into lace. Where a crest has just come in it runs further
    // out and then draws back, and some reaches take more than others.
    // Outside it the water is milky with spent foam, and one thin line
    // of an older wave is still on its way out.
    float arrived = fract((open_ + t * ${SWELL_W.toFixed(2)}) / 6.2832);
    float surge = smoothstep(0.0, 0.05, arrived) * pow(1.0 - arrived, 2.0);
    float exposed = smoothstep(0.2, 0.75, 0.5 + 0.3 * sin(p.x * 1.3 + p.y * 0.8 + 2.0) + 0.2 * sin(p.y * 2.1 - p.x * 0.7));
    float reach = 0.1 + exposed * (0.07 + 0.3 * surge);
    float lace = cloud(p * 3.4 + vec2(t * 0.16, -t * 0.08));
    float milk = smoothstep(reach + 0.75, reach * 0.5, d);
    col = mix(col, mix(uShelf, uFoam, 0.55), milk * 0.5);
    float older = smoothstep(0.09, 0.02, abs(d - reach - 0.3 - 0.14 * chop)) * smoothstep(0.38, 0.6, lace);
    col = mix(col, uFoam, older * 0.6);
    float surf = 1.0 - smoothstep(reach * 0.45, reach, d + (lace - 0.5) * 0.16);
    col = mix(col, uFoam, surf * 0.96);
    // White horses out in the open water, a few: it is blowing.
    float caps = smoothstep(0.74, 0.82, vnoise(p * 2.2 + vec2(t * 0.11, t * 0.07) + 21.0)) * smoothstep(0.45, 0.7, fine);
    col = mix(col, uFoam, caps * smoothstep(0.9, 1.8, d) * 0.32);

    // Lightning far out: light on the water, strongest toward the horizon.
    float offing = smoothstep(-6.0, -11.5, p.y);
    col += vec3(0.6, 0.74, 1.0) * uFlash * (0.05 + 0.62 * offing) * exp(-abs(p.x - uFlashX) * 0.11) * (0.7 + 0.5 * crest);

    // The rim of the land: wet rock, darker than the turf above it.
    float land = 1.0 - smoothstep(-0.04, 0.0, d);
    col = mix(col, uWet * (0.8 + 0.4 * fine), land);
    float alpha = mix(1.0, smoothstep(-0.2, -0.08, d) * 0.92, land);

    gl_FragColor = vec4(col, alpha);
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
        uFlash: { value: 0 },
        uFlashX: { value: 0 },
        uDeep: { value: new THREE.Color('#123c4b') },
        uShelf: { value: new THREE.Color('#2a7078') },
        uFoam: { value: new THREE.Color('#dfe8e6') },
        uWet: { value: new THREE.Color('#4a4f52') },
        uRocks: {
          value: Array.from({ length: 6 }, (_, i) => {
            const r = IN_THE_SEA[i];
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
      if (!m) return;
      m.uniforms.uTime.value = t;
      m.uniforms.uFlash.value = lightningAt(t);
      m.uniforms.uFlashX.value = lightningX(t);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh position={[0, -0.1, 0]} frustumCulled={false} renderOrder={-1}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[SEA_SHEET, 3]} />
      </bufferGeometry>
      <shaderMaterial ref={material} args={[params]} />
    </mesh>
  );
}

/* ── the shore ────────────────────────────────────────────────────── */

const ROCK = ['#676d73', '#5a6066', '#747a80', '#4f555b'];

/** Slide a spot to the shore line, down the slope of shoreDistance. */
function toShore(x: number, z: number): [number, number] {
  for (let i = 0; i < 5; i++) {
    const d = shoreDistance(x, z);
    const gx = (shoreDistance(x + 0.02, z) - shoreDistance(x - 0.02, z)) / 0.04;
    const gz = (shoreDistance(x, z + 0.02) - shoreDistance(x, z - 0.02)) / 0.04;
    const g2 = gx * gx + gz * gz || 1;
    x -= (d * gx) / g2;
    z -= (d * gz) / g2;
  }
  return [x, z];
}

/** The rocks along the edge of the point, no two the same, in one draw. */
function ShoreRocks() {
  const rocks = useMemo(() => {
    const out: Placement[] = [];
    // Walk round the point: up the left side, across the end, down the right.
    const guide: [number, number][] = [];
    for (let z = 3.6; z > POINT_END_Z; z -= 0.34) guide.push([-POINT_HALF_WIDTH, z]);
    for (let x = -POINT_HALF_WIDTH; x < POINT_HALF_WIDTH; x += 0.34) guide.push([x, POINT_END_Z]);
    for (let z = POINT_END_Z; z < 3.6; z += 0.34) guide.push([POINT_HALF_WIDTH, z]);
    // And round the spur under the tall light.
    for (let a = 1.9; a < 4.9; a += 0.3) guide.push([SPUR[0] + Math.cos(a) * SPUR[2], SPUR[1] + Math.sin(a) * SPUR[2]]);
    // And on down both sides to the retreat, where the point widens into
    // the land: off a phone's frame, inside an iPad's. Added last, so the
    // rocks above keep the places they were looked at in.
    for (const side of [-1, 1]) {
      for (let z = 3.94; z < 8.4; z += 0.34) {
        const u = Math.max(0, Math.min(1, (z - 2.0) / 3.2));
        guide.push([side * (POINT_HALF_WIDTH + u * u * (3 - 2 * u) * 1.7), z]);
      }
    }
    guide.forEach(([gx, gz], i) => {
      if (jit(i, 1) < 0.22) return;
      const [x, z] = toShore(gx + (jit(i, 2) - 0.5) * 0.3, gz + (jit(i, 3) - 0.5) * 0.3);
      const big = jit(i, 4) > 0.78;
      const s = big ? 0.2 + jit(i, 5) * 0.12 : 0.09 + jit(i, 5) * 0.09;
      out.push({
        position: [x, s * 0.25 - 0.06, z],
        rotation: [jit(i, 6) * 3, jit(i, 7) * 6.3, jit(i, 8) * 3],
        scale: [s * (1 + jit(i, 9) * 0.7), s * 0.7, s],
        color: ROCK[Math.floor(jit(i, 10) * ROCK.length)],
      });
    });
    return out;
  }, []);
  return (
    <Instanced items={rocks}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#ffffff" roughness={0.95} flatShading />
    </Instanced>
  );
}

/* ── spray ────────────────────────────────────────────────────────── */

/** Where the sea throws spray up: spots on the shore that the camera can see. */
const SPRAY_AT: [number, number][] = (
  [
    [3.6, -7.4], [1.3, POINT_END_Z], [-1.6, POINT_END_Z], [3.6, -3.4], [-3.6, 0.8], [3.6, 0.4], [-4.1, -6.2],
  ] as [number, number][]
).map(([x, z]) => toShore(x, z));
const DROPS = 6;

function Spray() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let s = 0; s < SPRAY_AT.length; s++) {
        const x = SPRAY_AT[s][0];
        const z = SPRAY_AT[s][1];
        // Up and over in the first sixth of the swell's turn, then nothing.
        const q = swellTurn(x, z, t) / 0.17;
        for (let k = 0; k < DROPS; k++) {
          const i = s * DROPS + k;
          const live = q < 1 ? 1 : 0;
          const a = jit(i, 1) * 6.283;
          const reach = (0.12 + jit(i, 2) * 0.3) * q;
          const rise = (0.25 + jit(i, 3) * 0.4) * 4 * q * (1 - q);
          o.position.set(x + Math.cos(a) * reach, -0.05 + rise * live, z + Math.sin(a) * reach);
          o.scale.setScalar(live * (0.035 + jit(i, 4) * 0.035) * (1.2 - q * 0.7));
          o.updateMatrix();
          m.setMatrixAt(i, o.matrix);
        }
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [o],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, SPRAY_AT.length * DROPS]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 5]} />
      <meshBasicMaterial color="#f6faf8" transparent opacity={0.92} depthWrite={false} />
    </instancedMesh>
  );
}

/* ── the beam ─────────────────────────────────────────────────────── */

/** Seconds for the lamp to turn once. It has two beams, so one crosses the board in half this. */
export const BEAM_TURN = 14;
const BEAM_LENGTH = 9.6;
const BEAM_WIDTH = 2.5;

/** A soft round glow, white, fading from the middle. */
function glowTexture(): THREE.Texture {
  return cachedTexture('lighthouse:glow', () => {
    const n = 48;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const d = Math.hypot(x - (n - 1) / 2, y - (n - 1) / 2) / ((n - 1) / 2);
        const a = Math.max(0, 1 - d);
        data.set([255, 255, 255, Math.round(a * a * 255)], (y * n + x) * 4);
      }
    }
    const t = new THREE.DataTexture(data, n, n);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  });
}

/** The beam seen from above: narrow at the lamp, widening, soft at its edges, fading with distance. */
function beamTexture(): THREE.Texture {
  return cachedTexture('lighthouse:beam', () => {
    const w = 96;
    const h = 48;
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1);
        const v = Math.abs((y / (h - 1)) * 2 - 1);
        const half = 0.05 + 0.92 * u;
        const across = 1 - Math.min(1, Math.max(0, (v - half * 0.25) / (half * 0.75)));
        // It comes up to strength over the first pace from the lamp, not at once:
        // full strength at the glass whitened the tower's own foot and the wall beside it.
        const rise = Math.min(1, u / 0.16);
        const along = Math.pow(1 - u, 1.25) * rise * rise * (3 - 2 * rise);
        const a = across * across * (3 - 2 * across) * along;
        data.set([255, 255, 255, Math.round(a * 255)], (y * w + x) * 4);
      }
    }
    const t = new THREE.DataTexture(data, w, h);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  });
}

/** Which way the board lies from the lamp, as the beam's own angle. */
const TO_BOARD = Math.atan2(-(0 - LAMP[2]), 0 - LAMP[0]);

/**
 * The most the beam may add to what lies under it on the board, of full
 * white. Over the sea and the turf it is as bright as it likes; over the
 * floor the dice lie on and the pen the figures stand in it is held to
 * this, because it is warm light laid over colours that have to be read:
 * at full strength it turned an Orange face halfway to Yellow and a Blue
 * prisoner to sky blue for the half second it was on them.
 */
export const BEAM_ON_BOARD = 0.09;
/**
 * Where that holds: the floor, the walls and the pen behind them, and a
 * margin for the figures' heads, which this camera sees a little beyond
 * the pen they stand in. [middle z, half width, half depth].
 */
const BOARD_UNDER_BEAM: readonly [number, number, number] = [-1.4, 2.55, 6.2];

const BEAM_VERTEX = `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const BEAM_FRAGMENT = `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    float lit = texture2D(uMap, vUv).a * uOpacity;
    // The spot on the ground this part of the beam is seen over, from wherever the camera is.
    float drop = cameraPosition.y / max(0.5, cameraPosition.y - vWorld.y);
    vec2 ground = cameraPosition.xz + (vWorld.xz - cameraPosition.xz) * drop;
    vec2 q = abs(ground - vec2(0.0, ${BOARD_UNDER_BEAM[0].toFixed(2)})) - vec2(${BOARD_UNDER_BEAM[1].toFixed(2)}, ${BOARD_UNDER_BEAM[2].toFixed(2)});
    float outside = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float onBoard = 1.0 - smoothstep(-0.15, 0.5, outside);
    lit = mix(lit, min(lit, ${BEAM_ON_BOARD.toFixed(2)}), onBoard);
    gl_FragColor = vec4(uColor, lit);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function Beam() {
  const turn = useRef<THREE.Group | null>(null);
  const halo = useRef<THREE.MeshBasicMaterial | null>(null);
  const small = useRef<THREE.MeshBasicMaterial | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      // It starts where a still picture of the board shows it best: just coming on to the far end.
      const a = (t / BEAM_TURN) * Math.PI * 2 + 2.24;
      if (turn.current) turn.current.rotation.y = a;
      // The halo swells as either beam comes round to the board.
      const c = Math.cos(a - TO_BOARD);
      if (halo.current) halo.current.opacity = 0.3 + 0.45 * Math.pow(c * c, 6);
      // The harbour light keeps its own slow time: on, on, off.
      const s = Math.sin(t * 0.9) * 0.5 + 0.5;
      if (small.current) small.current.opacity = 0.12 + 0.4 * s * s * (3 - 2 * s);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const beam = beamTexture();
  const glow = glowTexture();
  // One set of settings for both beams; React makes and frees the two materials.
  const light = useMemo(
    () => ({
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      uniforms: {
        uMap: { value: beam },
        uColor: { value: new THREE.Color('#ffdc96') },
        uOpacity: { value: 0.66 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
    [beam],
  );
  return (
    <group>
      <group ref={turn} position={[LAMP[0], LAMP[1], LAMP[2]]}>
        {[0, Math.PI].map((flip) => (
          <group key={flip} rotation={[0, flip, 0]}>
            <mesh position={[BEAM_LENGTH / 2 + 0.16, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
              <planeGeometry args={[BEAM_LENGTH, BEAM_WIDTH]} />
              <shaderMaterial args={[light]} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh position={[LAMP[0], LAMP[1] + 0.03, LAMP[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <planeGeometry args={[1.25, 1.25]} />
        <meshBasicMaterial ref={halo} color="#ffe9a8" map={glow} transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh position={[HARBOUR_LAMP[0], HARBOUR_LAMP[1] + 0.02, HARBOUR_LAMP[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <planeGeometry args={[1.0, 1.0]} />
        <meshBasicMaterial ref={small} color="#ffe9a8" map={glow} transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

/* ── gulls ────────────────────────────────────────────────────────── */

/**
 * Where each gull hangs: over a strip, or over the sea beyond the far
 * wall. `ax` and `az` are how far it slides about its place; the two
 * over the sea keep to either side of the buoy there, so that neither
 * is ever drawn on top of it. The last two are sitting down: one on
 * the pots, one on a rock in the sea.
 *
 * The first one hangs over the grass up by the tall light, and no
 * nearer: a thing in the air is drawn further up the screen than the
 * ground under it, and from where it first hung it slid over the
 * lobster pots in the left strip for part of every pass and hid them.
 * A test keeps it off them.
 */
export const GULLS: { x: number; y: number; z: number; ax: number; az: number; sits?: true }[] = [
  { x: -3.0, y: 1.72, z: -2.95, ax: 0.05, az: 0.5 },
  { x: 3.0, y: 1.68, z: -0.9, ax: 0.05, az: 0.8 },
  { x: 2.1, y: 0.95, z: -8.2, ax: 0.42, az: 0.2 },
  { x: -1.05, y: 0.8, z: -8.45, ax: 0.6, az: 0.18 },
  ...perches(),
];

/** The two that are sitting: found from the theme's props, so they move if the props do. */
function perches(): { x: number; y: number; z: number; ax: number; az: number; sits: true }[] {
  const props = ARENA_THEMES.lighthouse.props;
  const pots = props.find((p) => p.kind === 'creels' && p.x > 0);
  const rock = props.find((p) => p.kind === 'seaRock' && p.z < -8 && Math.abs(p.x) < 3.5 && p.x > 0);
  const out: { x: number; y: number; z: number; ax: number; az: number; sits: true }[] = [];
  if (pots) {
    // On the pot thrown on top of the stack, wherever lighthouseBoard.tsx puts that.
    const s = pots.scale ?? 1;
    out.push({ x: pots.x + CREEL_TOP[0] * s, y: (CREEL_TOP[1] + CREEL_HEIGHT + 0.045) * s, z: pots.z + CREEL_TOP[2] * s, ax: 0, az: 0, sits: true });
  }
  if (rock) out.push({ x: rock.x, y: 0.47 * (rock.scale ?? 1), z: rock.z, ax: 0, az: 0, sits: true });
  return out;
}

/** How big a gull is drawn, and how far a wing tip reaches from its middle at that size. */
const GULL_SCALE = 1.1;
export const GULL_REACH = 0.44 * GULL_SCALE;

/** A gull's joints, built once and posed for each bird in turn; never drawn itself. */
function gullRig() {
  const root = new THREE.Group();
  const piece = (parent: THREE.Object3D, p: [number, number, number], s: [number, number, number]) => {
    const o = new THREE.Object3D();
    o.position.set(p[0], p[1], p[2]);
    o.scale.set(s[0], s[1], s[2]);
    parent.add(o);
    return o;
  };
  const neck = new THREE.Group();
  neck.position.set(0, 0.022, 0.125);
  root.add(neck);
  const white = [
    piece(root, [0, 0, 0], [0.062, 0.052, 0.16]),
    piece(neck, [0, 0.012, 0.04], [0.042, 0.04, 0.048]),
    piece(root, [0, 0.004, -0.18], [0.05, 0.012, 0.075]),
  ];
  const beak = [piece(neck, [0, 0.004, 0.1], [0.017, 0.015, 0.05])];
  const grey: THREE.Object3D[] = [];
  const dark: THREE.Object3D[] = [];
  const shoulders: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.04, 0.022, 0.035);
    root.add(shoulder);
    grey.push(piece(shoulder, [side * 0.09, 0, 0], [0.19, 0.014, 0.135]));
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.175, 0, 0.012);
    shoulder.add(elbow);
    grey.push(piece(elbow, [side * 0.09, 0, 0], [0.19, 0.012, 0.105]));
    dark.push(piece(elbow, [side * 0.215, 0, -0.006], [0.085, 0.013, 0.075]));
    shoulders.push(shoulder);
    elbows.push(elbow);
  }
  root.scale.setScalar(GULL_SCALE);
  return { root, neck, white, beak, grey, dark, shoulders, elbows };
}

function Gulls() {
  const white = useRef<THREE.InstancedMesh | null>(null);
  const grey = useRef<THREE.InstancedMesh | null>(null);
  const dark = useRef<THREE.InstancedMesh | null>(null);
  const beak = useRef<THREE.InstancedMesh | null>(null);
  const rig = useMemo(gullRig, []);
  const tick = useMemo(
    () => (t: number) => {
      const w = white.current;
      const g = grey.current;
      const d = dark.current;
      const b = beak.current;
      if (!w || !g || !d || !b) return;
      for (let i = 0; i < GULLS.length; i++) {
        const gull = GULLS[i];
        const ph = i * 2.4;
        if (gull.sits) {
          rig.root.position.set(gull.x, gull.y, gull.z);
          rig.root.rotation.set(-0.22, 2.6 + i, 0);
          // Looking about: left, ahead, right, in no hurry.
          rig.neck.rotation.set(0, 0.9 * Math.sin(t * 0.35 + ph) * Math.sin(t * 0.13 + ph), 0);
          for (let s = 0; s < 2; s++) {
            const side = s === 0 ? -1 : 1;
            rig.shoulders[s].rotation.set(0, side * 1.42, 0);
            rig.elbows[s].rotation.set(0, 0, 0);
          }
        } else {
          // Hanging on the wind: sliding along its place and back, a
          // slower drift across it, rising and sinking a little.
          const along = Math.sin(t * 0.21 + ph);
          const across = Math.sin(t * 0.33 + ph * 1.7);
          const lateral = gull.ax >= gull.az ? gull.ax * 0.21 * Math.cos(t * 0.21 + ph) : gull.ax * 0.33 * Math.cos(t * 0.33 + ph * 1.7);
          rig.root.position.set(
            gull.x + (gull.ax >= gull.az ? along : across) * gull.ax,
            gull.y + 0.07 * Math.sin(t * 0.7 + ph),
            gull.z + (gull.ax >= gull.az ? across : along) * gull.az,
          );
          // Head to the wind, which comes off the sea; banking into each slide.
          rig.root.rotation.set(0.05 * Math.sin(t * 0.5 + ph), Math.PI + 0.22 * Math.sin(t * 0.27 + ph) + (i % 2 ? 0.2 : -0.14), -lateral * 2.6);
          rig.neck.rotation.set(0, 0.25 * Math.sin(t * 0.4 + ph), 0);
          // Wings held out in a shallow M, flexing as the gusts come.
          const lift = 0.16 + 0.11 * Math.sin(t * 1.3 + ph) + 0.05 * Math.sin(t * 2.9 + ph * 3);
          for (let s = 0; s < 2; s++) {
            const side = s === 0 ? -1 : 1;
            rig.shoulders[s].rotation.set(0, -side * 0.3, side * lift);
            rig.elbows[s].rotation.set(0, side * 0.78, -side * lift * 1.7);
          }
        }
        rig.root.updateMatrixWorld(true);
        for (let k = 0; k < 3; k++) w.setMatrixAt(i * 3 + k, rig.white[k].matrixWorld);
        for (let k = 0; k < 4; k++) g.setMatrixAt(i * 4 + k, rig.grey[k].matrixWorld);
        for (let k = 0; k < 2; k++) d.setMatrixAt(i * 2 + k, rig.dark[k].matrixWorld);
        b.setMatrixAt(i, rig.beak[0].matrixWorld);
      }
      w.instanceMatrix.needsUpdate = true;
      g.instanceMatrix.needsUpdate = true;
      d.instanceMatrix.needsUpdate = true;
      b.instanceMatrix.needsUpdate = true;
    },
    [rig],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const n = GULLS.length;
  return (
    <group>
      <instancedMesh ref={white} args={[undefined, undefined, n * 3]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#f6f7f4" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={grey} args={[undefined, undefined, n * 4]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#aab3bd" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={dark} args={[undefined, undefined, n * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#2b2d31" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={beak} args={[undefined, undefined, n]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#d9a441" roughness={0.6} />
      </instancedMesh>
    </group>
  );
}

/* ── the wind ─────────────────────────────────────────────────────── */

/** Where the signal mast stands: on the point's far right corner, beside the jail. */
export const MAST: readonly [number, number] = [3.04, -6.78];
/**
 * Which way the pennant streams, as a turn from straight downwind (+z)
 * toward +x. The wind is a point or two off the swell's own line, and
 * it has to be: this camera draws a pole standing behind the board as a
 * line running straight up the screen, and a pennant streaming straight
 * back down it was a striped pole and nothing else.
 */
export const PENNANT_YAW = 0.64;
/** How far either side of that it swings as the wind backs and veers. */
export const PENNANT_SWAY = 0.2;
/** How high up the mast the pennant is bent on, and how long it is, hinge to tip. */
export const PENNANT_Y = 1.66;
export const PENNANT_LENGTH = 0.27 + 0.25 + 0.23 + 0.2;

/**
 * The station's signal mast: a white pole with a navy truck, stayed to
 * the ground, and a long pennant streaming from it on the wind that
 * comes off the sea. The pennant is four lengths hinged end to end, so
 * a ripple can run down it; it never hangs still. It is blown out flat,
 * which is also how this camera, looking down, can see it at all.
 */
function Mast() {
  const hinges = useRef<(THREE.Group | null)[]>([]);
  const tick = useMemo(
    () => (t: number) => {
      for (let i = 0; i < 4; i++) {
        const h = hinges.current[i];
        if (!h) continue;
        // The first length sets the way it streams; the rest ripple after it.
        const ripple = Math.sin(t * 2.2 - i * 1.1) * (0.16 + i * 0.07);
        h.rotation.set(
          (i === 0 ? 0.14 : 0) + ripple * 0.8,
          (i === 0 ? PENNANT_SWAY * Math.sin(t * 0.4) : 0) + ripple * 0.5,
          i === 0 ? 0.35 + 0.25 * Math.sin(t * 0.9) : 0.12 * Math.sin(t * 1.7 - i),
        );
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const length = [0.27, 0.25, 0.23, 0.2];
  const width = [0.2, 0.165, 0.13, 0.095];
  const cloth = ['#f1f2ee', '#27344a', '#f1f2ee', '#27344a'];
  // Each length hangs from the end of the one before, out along +z, downwind.
  const tail = (i: number): React.ReactNode =>
    i >= 4 ? null : (
      <group
        ref={(g) => {
          hinges.current[i] = g;
        }}
        position={[0, 0, i === 0 ? 0.03 : length[i - 1]]}
      >
        <mesh position={[0, 0, length[i] / 2]}>
          <boxGeometry args={[width[i], 0.012, length[i] + 0.01]} />
          <meshStandardMaterial color={cloth[i]} roughness={0.9} />
        </mesh>
        {tail(i + 1)}
      </group>
    );
  return (
    <group position={[MAST[0], 0, MAST[1]]}>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.022, 0.035, 1.8, 7]} />
        <meshStandardMaterial color="#eef0ee" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.83, 0]}>
        <sphereGeometry args={[0.045, 8, 6]} />
        <meshStandardMaterial color="#27344a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.1, 0.13, 0.1, 8]} />
        <meshStandardMaterial color="#8d9094" roughness={0.95} />
      </mesh>
      {/* Two stays, to pegs in the turf. */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.2, 0.62, -0.18]} rotation={[0.27, 0, side * 0.31]}>
          <cylinderGeometry args={[0.006, 0.006, 1.34, 4]} />
          <meshStandardMaterial color="#3a3f46" roughness={0.7} />
        </mesh>
      ))}
      <group position={[0, PENNANT_Y, 0]} rotation={[0, PENNANT_YAW, 0]}>{tail(0)}</group>
    </group>
  );
}

/* ── on the near posts ────────────────────────────────────────────── */

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
/** The top of the capped post at each near corner of the tray (ThemedArena's NearCornerPost). */
const POST = { x: innerWidth / 2 + wallThickness, y: wallHeight + 0.25, z: innerDepth / 2 + wallThickness };

/**
 * What the keeper left on the two posts by the retreat, both low and
 * small: a storm lantern, lit, on the left one; on the right one a
 * heaving line coiled flat the way a sailor leaves it, in a neat spiral.
 */
function PostThings() {
  const glow = glowTexture();
  return (
    <group>
      <group position={[-POST.x - 0.06, POST.y, POST.z + 0.04]}>
        <mesh position={[0, 0.015, 0]}>
          <cylinderGeometry args={[0.075, 0.085, 0.03, 10]} />
          <meshStandardMaterial color="#2b2e34" roughness={0.6} metalness={0.4} />
        </mesh>
        {/* The globe is wider than the cap over it: from above, a ring of light round a dark middle. */}
        <mesh position={[0, 0.095, 0]} scale={[1, 0.8, 1]}>
          <sphereGeometry args={[0.088, 12, 8]} />
          <meshBasicMaterial color="#ffdc96" />
        </mesh>
        <mesh position={[0, 0.175, 0]}>
          <coneGeometry args={[0.052, 0.05, 10]} />
          <meshStandardMaterial color="#2b2e34" roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.215, 0]}>
          <torusGeometry args={[0.034, 0.008, 4, 10]} />
          <meshStandardMaterial color="#2b2e34" roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
          <planeGeometry args={[0.7, 0.7]} />
          <meshBasicMaterial color="#ffd27a" map={glow} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
      <group position={[POST.x + 0.04, POST.y, POST.z + 0.02]} rotation={[0, 0.7, 0]}>
        {[0.215, 0.15, 0.085].map((r, i) => (
          <mesh key={r} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, i * 1.3]}>
            <torusGeometry args={[r, 0.032, 6, 22, Math.PI * 2 - (i === 0 ? 0.35 : 0)]} />
            <meshStandardMaterial color={i % 2 ? '#cdbf98' : '#dccfa6'} roughness={1} />
          </mesh>
        ))}
        <mesh position={[0, 0.03, 0]}>
          <sphereGeometry args={[0.04, 8, 6]} />
          <meshStandardMaterial color="#dccfa6" roughness={1} />
        </mesh>
      </group>
    </group>
  );
}

/* ── the lot ──────────────────────────────────────────────────────── */

export function LighthouseLife() {
  return (
    <group>
      <Sea />
      <ShoreRocks />
      <Spray />
      <Beam />
      <Gulls />
      <Mast />
      <PostThings />
    </group>
  );
}
