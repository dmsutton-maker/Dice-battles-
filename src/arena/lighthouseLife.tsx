import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Instanced, Placement } from './Instanced';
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
 *   halo swells as it comes round. That is the "warm pulse".
 * - The lightning is light on the water, from beyond the top of the
 *   frame, rising in a tenth of a second and dying away over two: slow
 *   enough for twenty frames a second, and nothing flashes white.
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

/** Radians of wave per unit of distance from the shore, and per second. */
const SWELL_K = 3.3;
const SWELL_W = 0.66;

/**
 * Where the swell is in its cycle at a spot on the shore: 0 as a crest
 * arrives. The shader works out the same sum, so the spray goes up
 * where and when the water goes white.
 */
function swellTurn(x: number, z: number, t: number): number {
  const phase = t * SWELL_W + 0.9 * Math.sin(x * 0.7 + 1.3) + 0.7 * Math.sin(z * 0.9 - x * 0.4);
  const turn = phase / (Math.PI * 2);
  return turn - Math.floor(turn);
}

/* ── lightning ────────────────────────────────────────────────────── */

const FLASH_EVERY = 27;

function pulse(d: number): number {
  return d < 0 ? 0 : (1 - Math.exp(-d * 9)) * Math.exp(-d * 2.4);
}

/** How bright the far-off lightning is at `t`, 0 to 1: a soft double flicker now and then. */
export function lightningAt(t: number): number {
  const k = Math.floor(t / FLASH_EVERY);
  const dt = t - (k * FLASH_EVERY + 4 + jit(k, 3) * 15);
  if (dt < 0 || dt > 3.2) return 0;
  return Math.min(1, (pulse(dt) + 0.55 * pulse(dt - 0.6)) * 1.6);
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
  .map((p) => [p.x, p.z, (p.kind === 'buoy' ? 0.2 : 0.4) * (p.scale ?? 1)]);

const quad = (x0: number, x1: number, z0: number, z1: number): number[] => [
  x0, 0, z0, x0, 0, z1, x1, 0, z1,
  x0, 0, z0, x1, 0, z1, x1, 0, z0,
];

/** The band beyond the far wall and a strip down each side: nothing under the tray. */
const SEA_SHEET = new Float32Array([
  ...quad(-9, 9, -13.2, -6.4),
  ...quad(-9, -3.0, -6.4, 6.2),
  ...quad(3.0, 9, -6.4, 6.2),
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
  ${SEA_COAST_GLSL}

  void main() {
    vec2 p = vP;
    float t = uTime;
    float d = shore(p);
    // The rocks that stand in the water turn the swell as the shore does.
    for (int i = 0; i < 6; i++) {
      float r = length(p - uRocks[i].xy) - uRocks[i].z;
      float h = clamp(0.5 + 0.5 * (r - d) / 0.3, 0.0, 1.0);
      d = mix(r, d, h) - 0.3 * h * (1.0 - h);
    }
    if (d < -0.2) discard;

    // Pale and green over the shelf, slate further out, mottled by the chop.
    float chop = vnoise(p * 1.4 + vec2(t * 0.05, -t * 0.08));
    float fine = vnoise(p * 4.3 - vec2(t * 0.09, t * 0.05) + 5.0);
    vec3 col = mix(uDeep, uShelf, smoothstep(2.0, 0.0, d) * 0.8 + (chop - 0.5) * 0.35);
    col *= 0.9 + 0.2 * fine;

    // The swell: crests running in to the shore, each with a sharp
    // front and foam trailing off behind it, in broken lengths.
    float bend = 0.9 * sin(p.x * 0.7 + 1.3) + 0.7 * sin(p.y * 0.9 - p.x * 0.4);
    float turn = fract((d * ${SWELL_K.toFixed(2)} + t * ${SWELL_W.toFixed(2)} + bend) / 6.2832);
    float crest = smoothstep(0.0, 0.035, turn) * pow(1.0 - smoothstep(0.035, 0.42, turn), 2.0);
    float length_ = smoothstep(0.3, 0.62, vnoise(p * vec2(0.9, 0.7) + vec2(3.0, t * 0.04)));
    float near = smoothstep(2.4, 0.35, d);
    col *= 1.0 - 0.16 * smoothstep(0.6, 0.98, turn);
    col = mix(col, uFoam, crest * length_ * (0.2 + 0.72 * near) * (0.75 + 0.25 * fine));
    // A second, smaller set across the first, so the water is not ruled.
    float turn2 = fract((d * 6.1 + (p.x + p.y) * 0.8 + t * 0.9) / 6.2832);
    col = mix(col, uFoam, smoothstep(0.0, 0.05, turn2) * (1.0 - smoothstep(0.05, 0.22, turn2)) * 0.1 * chop);

    // Surf: where a crest has just reached the rocks the white runs
    // further out, then draws back. Lace in it, and spent foam beyond.
    float arrived = fract((t * ${SWELL_W.toFixed(2)} + bend) / 6.2832);
    float surge = smoothstep(0.0, 0.06, arrived) * pow(1.0 - arrived, 2.0);
    float reach = 0.1 + 0.36 * surge + 0.08 * chop;
    float lace = smoothstep(0.22, 0.62, vnoise(p * 7.5 + vec2(t * 0.22, -t * 0.1)));
    float surf = 1.0 - smoothstep(reach * 0.4, reach, d);
    col = mix(col, uFoam, surf * (0.6 + 0.4 * lace));
    float spent = smoothstep(0.5, 0.8, vnoise(p * 2.3 + vec2(-t * 0.06, t * 0.03) + 9.0)) * smoothstep(1.5, 0.25, d);
    col = mix(col, uFoam, spent * lace * 0.4);

    // Lightning far out: light on the water, strongest toward the horizon.
    float far = smoothstep(-6.0, -11.5, p.y);
    col += vec3(0.6, 0.74, 1.0) * uFlash * (0.18 + 0.5 * far) * exp(-abs(p.x - uFlashX) * 0.11) * (0.7 + 0.5 * crest);

    // The rim of the land: wet rock, darker than the turf above it.
    float land = 1.0 - smoothstep(-0.05, 0.0, d);
    col = mix(col, uWet * (0.85 + 0.3 * fine), land);
    float alpha = mix(1.0, smoothstep(-0.2, -0.07, d) * 0.9, land);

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
        uDeep: { value: new THREE.Color('#3f6475') },
        uShelf: { value: new THREE.Color('#7fb0a8') },
        uFoam: { value: new THREE.Color('#f3f8f6') },
        uWet: { value: new THREE.Color('#474d52') },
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
const BEAM_WIDTH = 3.3;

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
        const along = Math.pow(1 - u, 1.5) * Math.min(1, u / 0.03);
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

function Beam() {
  const turn = useRef<THREE.Group | null>(null);
  const halo = useRef<THREE.MeshBasicMaterial | null>(null);
  const small = useRef<THREE.MeshBasicMaterial | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const a = (t / BEAM_TURN) * Math.PI * 2;
      if (turn.current) turn.current.rotation.y = a;
      // The halo swells as either beam comes round to the board.
      const c = Math.cos(a - TO_BOARD);
      if (halo.current) halo.current.opacity = 0.34 + 0.4 * Math.pow(c * c, 6);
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
  return (
    <group>
      <group ref={turn} position={[LAMP[0], LAMP[1], LAMP[2]]}>
        {[0, Math.PI].map((flip) => (
          <group key={flip} rotation={[0, flip, 0]}>
            <mesh position={[BEAM_LENGTH / 2 + 0.16, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
              <planeGeometry args={[BEAM_LENGTH, BEAM_WIDTH]} />
              <meshBasicMaterial
                color="#ffefc0"
                map={beam}
                transparent
                opacity={0.42}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        ))}
      </group>
      <mesh position={[LAMP[0], LAMP[1] + 0.03, LAMP[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <planeGeometry args={[1.9, 1.9]} />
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
 * wall. `ax` and `az` are how far it slides about its place. The last
 * two are sitting down: one on the pots, one on a rock in the sea.
 */
const GULLS: { x: number; y: number; z: number; ax: number; az: number; sits?: true }[] = [
  { x: -3.2, y: 1.78, z: -1.5, ax: 0.07, az: 0.75 },
  { x: 3.22, y: 1.7, z: 1.1, ax: 0.07, az: 0.9 },
  { x: 1.6, y: 0.95, z: -8.15, ax: 0.9, az: 0.22 },
  { x: -1.2, y: 0.8, z: -8.5, ax: 0.75, az: 0.2 },
];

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
    piece(root, [0, 0, 0], [0.058, 0.05, 0.155]),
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
    grey.push(piece(shoulder, [side * 0.085, 0, 0], [0.17, 0.013, 0.105]));
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.165, 0, 0.005);
    shoulder.add(elbow);
    grey.push(piece(elbow, [side * 0.085, 0, 0], [0.17, 0.011, 0.08]));
    dark.push(piece(elbow, [side * 0.195, 0, -0.004], [0.07, 0.012, 0.052]));
    shoulders.push(shoulder);
    elbows.push(elbow);
  }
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

/* ── the lot ──────────────────────────────────────────────────────── */

export function LighthouseLife() {
  return (
    <group>
      <Sea />
      <ShoreRocks />
      <Spray />
      <Beam />
      <Gulls />
    </group>
  );
}
