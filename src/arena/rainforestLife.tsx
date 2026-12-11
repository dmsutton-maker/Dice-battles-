import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Instanced, Placement } from './Instanced';
import { useSceneryTick } from './sceneryClock';
import {
  ball,
  BARK,
  blade,
  boulder,
  cyl,
  EAR,
  fuse,
  LANCE,
  LEAF,
  mossCushion,
  Part,
  RIB,
  rod,
  STONE,
  texture,
  useFused,
  V3,
} from './rainforestBoard';
import {
  BOUGH,
  BUTTERFLIES,
  FROG_HOP,
  FROG_SCALE,
  FROGS,
  jit,
  LILY_BLOOMS,
  LILY_PADS,
  LIMB_RADIUS,
  limbX,
  limbY,
  OUT_X,
  OUT_Z,
  PERCH,
  PLUNGE,
  POND,
  POND_BLEND,
  POND_Y,
  rainAt,
  TOUCAN,
  WALL_TOP,
} from './rainforestPlace';

/*
  The life of Rainforest Falls, Season 3 of the pass, Rumble & Rain
  (built 11 Dec 2026): what moves, and the water it moves on.

  - The lily pond the waterfall feeds: a basin at the foot of the falls,
    beside the jail, and a long pond behind the jail running off to the
    right. White water where the falls land, rings where the rain does.
  - Rain: streaks coming down in the strips and beyond the far wall,
    never over the tray, and a ring on the ground or the wall top where
    each one lands. It eases off for a while every minute and comes back
    (rainAt in rainforestPlace.ts).
  - A toucan hopping along its bough over the right strip, there and
    back, looking about between hops.
  - Three tree frogs hopping between lily pads.
  - Four butterflies sitting the rain out under the big leaves with
    their wings shut, and flying when it eases.
  - Mist lying on the water at the foot of the falls.

  Everything is on the scenery clock (sceneryClock.ts), a tick each, and
  no tick allocates. Nothing here knows what the dice are doing: scenery
  is given no game state, so the rain easing and the butterflies coming
  out are on a slow clock of their own.
*/

/* ── the pond ─────────────────────────────────────────────────────── */

const POND_VERTEX = `
  varying vec2 vPos;
  void main() {
    vPos = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const POND_FRAGMENT = `
  uniform float uTime;
  uniform float uRain;
  uniform vec4 uOvals[${POND.length}];
  uniform vec2 uPlunge;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  uniform vec3 uBank;
  uniform vec3 uMoss;
  varying vec2 vPos;

  float hash1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), f.x), mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // How far inside the water's edge: the same sum as pondDepth in rainforestPlace.ts.
  float depth(vec2 p) {
    float sum = 0.0;
    for (int i = 0; i < ${POND.length}; i++) {
      vec4 o = uOvals[i];
      float e = (1.0 - length((p - o.xy) / o.zw)) * min(o.z, o.w);
      sum += exp(e * ${POND_BLEND.toFixed(1)});
    }
    return log(sum) / ${POND_BLEND.toFixed(1)};
  }
  // Light caught by ripples: the thin bright lines between drifting cells.
  float cells(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = 0.5 + 0.3 * sin(t * 0.9 + 6.2831 * hash2(i + g));
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
    return sqrt(d2) - sqrt(d1);
  }
  // Where the rain lands: one drop to a square, each in its own time, two
  // rings going out from it and fading. Fewer squares have one as it eases.
  float drops(vec2 p, float cell, float seed) {
    vec2 g = floor(p / cell);
    vec2 f = p / cell - g;
    vec2 h = hash2(g + seed);
    if (h.x > uRain * 0.8) return 0.0;
    vec2 c = 0.32 + 0.36 * hash2(g + seed + 17.0);
    float age = fract(uTime * (0.42 + 0.22 * h.y) + h.x * 9.0);
    float r = length(f - c) * cell;
    float reach = age * cell * 0.3;
    float ring = smoothstep(0.024, 0.005, abs(r - reach)) + smoothstep(0.02, 0.004, abs(r - reach * 0.5)) * 0.6;
    return ring * (1.0 - age) * (1.0 - age);
  }
  void main() {
    vec2 p = vPos;
    float t = uTime;
    float d = depth(p) + (vnoise(p * 2.6) - 0.5) * 0.14 + (vnoise(p * 9.0) - 0.5) * 0.035;
    if (d < -0.26) discard;

    // The bank: moss running down to dark wet earth at the water's edge.
    vec3 bank = mix(uMoss, uBank, smoothstep(-0.2, -0.05, d)) * (0.86 + 0.28 * vnoise(p * 13.0));

    // The water, moving slowly toward the stream that takes it away.
    vec2 q = p - vec2(0.11, 0.025) * t;
    vec3 col = mix(uShallow, uDeep, smoothstep(0.03, 0.4, d));
    col = mix(col, uShallow, (0.5 + 0.5 * sin(q.x * 2.1 + t * 0.7 + sin(q.y * 3.0))) * 0.2);
    // Long soft streaks of lighter water drawn out the way it runs, and
    // only a faint glint where the ripples meet: a stream, not a net of cells.
    col = mix(col, uShallow, smoothstep(0.48, 0.8, vnoise(vec2(q.x * 2.4, q.y * 11.0 + 3.0))) * 0.34);
    col = mix(col, vec3(1.0), (1.0 - smoothstep(0.0, 0.08, cells(q * 2.4, t))) * 0.07);

    // The falls: white water where they land, and rings going out from it.
    float r = length(p - uPlunge);
    float churn = smoothstep(0.6, 0.1, r + (vnoise(p * 7.0 + vec2(0.0, -t * 1.6)) - 0.5) * 0.34);
    float wave = (0.5 + 0.5 * sin(r * 15.0 - t * 4.0)) * smoothstep(1.5, 0.5, r) * smoothstep(0.2, 0.5, r);
    col = mix(col, uFoam, clamp(churn * 0.96 + wave * 0.34, 0.0, 1.0));

    // The rain.
    float rain = drops(p, 0.46, 3.0) + drops(p + vec2(0.21, 0.13), 0.33, 11.0);
    col = mix(col, uFoam, clamp(rain, 0.0, 1.0) * 0.8);

    // The water lapping at the bank.
    float lap = 0.035 + 0.015 * sin(t * 1.4 + (p.x + p.y) * 7.0);
    col = mix(col, uFoam, (1.0 - smoothstep(lap * 0.3, lap, d)) * 0.34);

    gl_FragColor = vec4(mix(bank, col, smoothstep(-0.012, 0.012, d)), smoothstep(-0.26, -0.1, d));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The sheet the pond is drawn on: a little more than the ovals cover. */
function pondSheet(): THREE.BufferGeometry {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [cx, cz, rx, rz] of POND) {
    x0 = Math.min(x0, cx - rx);
    x1 = Math.max(x1, cx + rx);
    z0 = Math.min(z0, cz - rz);
    z1 = Math.max(z1, cz + rz);
  }
  const m = 0.4;
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([x0 - m, POND_Y, z1 + m, x1 + m, POND_Y, z1 + m, x1 + m, POND_Y, z0 - m, x0 - m, POND_Y, z0 - m]),
      3,
    ),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

/**
 * The lily pads' greens, deep and a little blue, and the darker rim every
 * pad has: a frog is a bright lime and has to be the lighter thing on the
 * water, which the pale greens the pads first had did not allow.
 */
export const PAD_COLORS = ['#2f6a3a', '#2b6240', '#35744a'] as const;
export const PAD_RIM = '#1f4d30';

/**
 * The lily pond: the water (one sheet, one shader), the pads on it, the
 * flowers on four of the pads, and what stands on its banks: stones,
 * and rushes in three clumps.
 */
function LilyPond() {
  const sheet = useFused(pondSheet, []);
  const water = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uRain: { value: 1 },
          uOvals: { value: POND.map(([x, z, rx, rz]) => new THREE.Vector4(x, z, rx, rz)) },
          uPlunge: { value: new THREE.Vector2(PLUNGE[0], PLUNGE[1]) },
          uShallow: { value: new THREE.Color('#5fb8aa') },
          uDeep: { value: new THREE.Color('#2f7f78') },
          uFoam: { value: new THREE.Color('#f4fcf8') },
          uBank: { value: new THREE.Color('#4a4a38') },
          uMoss: { value: new THREE.Color('#4f8a4a') },
        },
        vertexShader: POND_VERTEX,
        fragmentShader: POND_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => water.dispose(), [water]);
  const tick = useMemo(
    () => (t: number) => {
      water.uniforms.uTime.value = t;
      water.uniforms.uRain.value = rainAt(t);
    },
    [water],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);

  const pads = useMemo(() => {
    const out: Placement[] = [];
    LILY_PADS.forEach(([x, z, r, turn], i) => {
      // A darker leaf a shade bigger under each, so the pad has an edge. The
      // pads are a deep blue-green, because a frog is a bright lime and has
      // to be the lighter thing on the water.
      out.push({ position: [x, POND_Y + 0.012, z], rotation: [-Math.PI / 2, 0, turn], scale: r * 1.1, color: PAD_RIM });
      out.push({ position: [x, POND_Y + 0.02, z], rotation: [-Math.PI / 2, 0, turn], scale: r, color: PAD_COLORS[i % 3] });
    });
    return out;
  }, []);

  const dressing = useFused(() => {
    const parts: Part[] = [];
    // The flowers: two rings of petals round a yellow heart.
    for (const [pad, color] of LILY_BLOOMS) {
      const [x, z, r] = LILY_PADS[pad];
      const fx = x + r * 0.25;
      const fz = z - r * 0.2;
      for (let k = 0; k < 12; k++) {
        const inner = k >= 7;
        const a = (k / (inner ? 5 : 7)) * Math.PI * 2 + (inner ? 0.4 : 0);
        const reach = inner ? 0.03 : 0.058;
        parts.push({
          g: ball(1, 6, 4),
          p: [fx + Math.cos(a) * reach, POND_Y + (inner ? 0.07 : 0.045), fz - Math.sin(a) * reach],
          r: [0, a, inner ? 0.9 : 0.4],
          s: [0.04, 0.012, 0.02],
          c: color,
        });
      }
      parts.push({ g: ball(0.022, 6, 5), p: [fx, POND_Y + 0.07, fz], c: '#e8c25a' });
    }
    // Stones on the banks: [x, z, size, tone].
    const stones: [number, number, number, number][] = [
      [-4.3, -5.98, 0.2, 0], [-4.42, -6.5, 0.13, 2], [-2.56, -5.8, 0.13, 1], [-3.96, -7.3, 0.16, 3],
      [-0.42, -7.08, 0.13, 2], [0.52, -7.2, 0.1, 0], [1.86, -8.66, 0.17, 1], [3.5, -8.16, 0.19, 0],
      [3.74, -6.9, 0.14, 2], [-2.56, -8.42, 0.15, 3], [-0.2, -8.5, 0.11, 1],
    ];
    stones.forEach(([x, z, size, tone], i) => {
      parts.push({ g: boulder(200 + i * 13), p: [x, size * 0.32, z], r: [0, i * 1.7, 0], s: [size * 1.2, size * 0.62, size], c: STONE[tone], flat: true });
      if (i % 3 === 0) mossCushion(parts, x - size * 0.2, size * 0.66, z + size * 0.1, size * 0.6, 300 + i);
    });
    // Rushes at the water's edge, in clumps: thin blades standing, a few bent over.
    const clumps: [number, number, number][] = [[-1.0, -8.42, 0], [2.5, -8.2, 2.2], [-4.36, -6.92, 4.1], [3.1, -8.3, 1.1]];
    clumps.forEach(([x, z, turn], c) => {
      for (let k = 0; k < 9; k++) {
        const a = turn + k * 2.4;
        const out = 0.03 + jit(c * 9 + k, 1) * 0.13;
        const tall = 0.42 + jit(c * 9 + k, 2) * 0.34;
        parts.push({
          g: blade({ len: tall, width: 0.045, outline: LANCE, rise: 1.25 - jit(c * 9 + k, 3) * 0.5, droop: 0.16 + jit(c * 9 + k, 4) * 0.5, fold: 0.3, n: 3, rib: '#b5c878', edge: k % 3 ? '#6f9a4a' : '#8aa85a' }),
          p: [x + Math.cos(a) * out, 0.01, z - Math.sin(a) * out],
          r: [0, a, 0],
        });
      }
    });
    return fuse(parts);
  }, []);

  return (
    <group>
      <mesh geometry={sheet} material={water} renderOrder={1} />
      <Instanced items={pads}>
        <circleGeometry args={[1, 16, 0.32, Math.PI * 2 - 0.64]} />
        <meshStandardMaterial color="#ffffff" roughness={0.55} side={THREE.DoubleSide} />
      </Instanced>
      <mesh geometry={dressing}>
        <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ── mist ─────────────────────────────────────────────────────────── */

/** Where the mist lies: [x, y, z, size, how far it drifts]. On the water, never over the board or the jail. */
export const MIST: readonly (readonly [number, number, number, number, number])[] = [
  [PLUNGE[0] - 0.3, 0.5, PLUNGE[1] + 0.05, 1.7, 0.24],
  [PLUNGE[0] - 0.1, 1.1, PLUNGE[1] - 0.8, 1.15, 0.16],
  [-4.0, 0.4, -6.3, 1.2, 0.3],
  [-1.5, 0.32, -7.9, 1.5, 0.45],
  [1.3, 0.3, -8.1, 1.6, 0.5],
  [3.3, 0.3, -8.45, 1.1, 0.3],
];

/** A soft white puff, thinning from the middle. */
function mistTexture(): THREE.Texture {
  return texture('mist', 48, 48, (x, y) => {
    const d = Math.hypot(x - 23.5, y - 23.5) / 23.5;
    const a = Math.max(0, 1 - d);
    const lump = 0.75 + 0.25 * Math.sin(x * 0.5 + y * 0.3) * Math.sin(y * 0.4 - x * 0.2);
    return [255, 255, 255, Math.round(a * a * (3 - 2 * a) * lump * 255)];
  });
}

/**
 * Mist on the water: six soft puffs lying flat, as this camera sees them
 * from above, drifting a little way and back and swelling as they go.
 */
function Mist() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const map = mistTexture();
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < MIST.length; i++) {
        // Read by index, not pulled apart: a tick makes nothing, not even an iterator.
        const puff = MIST[i];
        const drift = puff[4];
        const a = t * (0.11 + i * 0.013) + i * 2.1;
        o.position.set(puff[0] + Math.sin(a) * drift, puff[1] + 0.05 * Math.sin(a * 1.7), puff[2] + Math.cos(a * 0.8) * drift * 0.4);
        o.rotation.set(-Math.PI / 2, 0, a * 0.2 + i);
        o.scale.setScalar(puff[3] * (0.9 + 0.14 * Math.sin(a * 1.3)));
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [o],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MIST.length]} frustumCulled={false} renderOrder={4}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color="#f4fcf8" map={map} transparent opacity={0.6} depthWrite={false} />
    </instancedMesh>
  );
}

/* ── rain ─────────────────────────────────────────────────────────── */

export const DROPS = 130;
/** How high a streak starts, how fast it comes down, how long it is. */
export const RAIN_TOP = 4.4;
const RAIN_SPEED = 5.2;
const STREAK = 0.5;
/** How long the ring where it lands goes on spreading, and how long before the next streak. */
const RING_SECONDS = 0.34;
const RAIN_GAP = 0.9;
/**
 * The rain comes in on a slant, from beyond the far wall toward the
 * player: this far along z for each unit it falls. A streak seen from
 * straight above is a dot; on the slant it is a line. Along z and not
 * across, so that a streak bound for a strip stays over that strip all
 * the way down and never crosses the tray.
 */
export const RAIN_SLANT = 0.42;
const SLANTED = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, -RAIN_SLANT).normalize());

/**
 * Rain. A hundred or so streaks, each with its own place to land: in the
 * strips beside the walls, on the tops of the two long log walls, and on
 * the ground and the water beyond the far wall. None over the tray or
 * in front of the jail, where it could be taken for something happening
 * in the game. Where a streak lands a small ring spreads and fades. How
 * many are falling follows the rain's clock (rainAt): each streak has its
 * own point at which it stops as the rain eases, so the rain thins out
 * and does not switch off. Two instanced meshes; the tick writes numbers
 * into them and allocates nothing.
 */
/** Where streak `i` lands, and how it behaves: a place of its own, from a hash of its number. */
export function rainHome(i: number): { x: number; z: number; ground: number; phase: number; eases: number; size: number } {
  const where = jit(i, 1);
  let x: number;
  let z: number;
  let ground = 0.03;
  if (where < 0.52) {
    // A strip beside a long wall.
    x = (jit(i, 2) < 0.5 ? -1 : 1) * (OUT_X + 0.12 + jit(i, 3) * jit(i, 10) * 2.6);
    z = -OUT_Z + jit(i, 4) * (OUT_Z * 2 + 1.0);
  } else if (where < 0.68) {
    // The top of a long log wall.
    ground = WALL_TOP + 0.21;
    x = (jit(i, 3) < 0.5 ? -1 : 1) * (OUT_X - 0.1 - jit(i, 5) * 0.3);
    z = -OUT_Z + 0.4 + jit(i, 4) * (OUT_Z * 2 - 0.8);
  } else {
    // Beyond the far wall: the pond, its banks, the ground behind.
    x = (jit(i, 3) - 0.5) * 10.4;
    z = -OUT_Z - 2.05 - jit(i, 4) * 2.3;
    // Left of the jail the ground comes nearer: the basin is there.
    if (x < -2.7 && jit(i, 6) < 0.6) z = -OUT_Z - 0.6 - jit(i, 4) * 1.6;
  }
  return { x, z, ground, phase: jit(i, 7) * 3, eases: 0.08 + jit(i, 8) * 0.9, size: 0.7 + jit(i, 9) * 0.6 };
}

function Rain() {
  const streaks = useRef<THREE.InstancedMesh | null>(null);
  const rings = useRef<THREE.InstancedMesh | null>(null);
  const homes = useMemo(() => Array.from({ length: DROPS }, (_, i) => rainHome(i)), []);
  const o = useMemo(() => new THREE.Object3D(), []);
  const tint = useMemo(() => new THREE.Color(), []);
  const tick = useMemo(
    () => (t: number) => {
      const a = streaks.current;
      const b = rings.current;
      if (!a || !b) return;
      const rain = rainAt(t);
      for (let i = 0; i < DROPS; i++) {
        const h = homes[i];
        const on = rain > h.eases;
        const fall = (RAIN_TOP - h.ground) / RAIN_SPEED;
        // Where in its round this streak is, in seconds since it started down.
        const since = (t + h.phase) % (fall + RAIN_GAP);
        // The height of its foot above where it will land.
        const up = (fall - since) * RAIN_SPEED;
        if (on && up > 0) {
          const mid = up + STREAK / 2;
          o.position.set(h.x, h.ground + mid, h.z - mid * RAIN_SLANT);
          o.quaternion.copy(SLANTED);
          o.scale.set(0.02, STREAK, 0.02);
        } else {
          o.position.set(h.x, -1, h.z);
          o.scale.setScalar(0);
        }
        o.updateMatrix();
        a.setMatrixAt(i, o.matrix);
        // The ring: from the moment the streak reaches the ground.
        const landed = (since - fall) / RING_SECONDS;
        if (on && landed > 0 && landed < 1) {
          o.position.set(h.x, h.ground + 0.012, h.z);
          o.rotation.set(-Math.PI / 2, 0, 0);
          o.scale.setScalar((0.02 + landed * 0.085) * h.size);
          tint.setScalar((1 - landed) * 0.26);
        } else {
          o.position.set(h.x, -1, h.z);
          o.scale.setScalar(0);
          tint.setScalar(0);
        }
        o.updateMatrix();
        b.setMatrixAt(i, o.matrix);
        b.setColorAt(i, tint);
      }
      a.instanceMatrix.needsUpdate = true;
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    },
    [homes, o, tint],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <instancedMesh ref={streaks} args={[undefined, undefined, DROPS]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#eef8f2" transparent opacity={0.5} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, DROPS]} frustumCulled={false} renderOrder={2}>
        <ringGeometry args={[0.78, 1, 14]} />
        <meshBasicMaterial color="#ffffff" transparent blending={THREE.AdditiveBlending} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

/* ── the toucan and its bough ─────────────────────────────────────── */

/**
 * The toucan's bough: a broken trunk outside the right wall, and the one
 * limb it still has, which runs along the strip above the top of the
 * wall. Moss along the limb, a bromeliad where it leaves the trunk,
 * lianas hanging from it with their leaves, and one slung in a loop.
 * All one geometry.
 */
function Bough() {
  const geo = useFused(() => {
    const parts: Part[] = [];
    const [foot, fork] = BOUGH;
    // The trunk: a thick foot with roots, up to the fork, and the broken top above it.
    parts.push({ g: rod([[foot[0], 0, foot[2]], [foot[0] - 0.02, 0.55, foot[2] + 0.04], [fork[0], fork[1], fork[2]], [fork[0] + 0.03, fork[1] + 0.42, fork[2] - 0.1]], 0.15, 10, 8), c: BARK[1] });
    for (const [a, reach] of [[0.4, 0.5], [1.9, 0.42], [3.3, 0.55], [4.6, 0.4], [5.5, 0.46]] as const) {
      parts.push({
        g: rod([[foot[0] + Math.cos(a) * 0.08, 0.34, foot[2] - Math.sin(a) * 0.08], [foot[0] + Math.cos(a) * 0.24, 0.12, foot[2] - Math.sin(a) * 0.24], [foot[0] + Math.cos(a) * reach, 0.01, foot[2] - Math.sin(a) * reach]], 0.06, 6, 5),
        c: BARK[a > 3 ? 0 : 3],
      });
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26;
      const h = 0.1 + jit(i, 41) * 0.18;
      parts.push({ g: new THREE.ConeGeometry(0.05, h, 4), p: [fork[0] + 0.03 + Math.cos(a) * 0.09, fork[1] + 0.42 + h / 2, fork[2] - 0.1 + Math.sin(a) * 0.09], r: [0, a, 0], c: i % 2 ? '#c4a070' : '#a8845a' });
    }
    // The limb.
    parts.push({ g: rod(BOUGH.slice(1).map(([x, y, z]) => [x, y, z] as V3), LIMB_RADIUS, 22, 7), c: BARK[2] });
    const tip = BOUGH[BOUGH.length - 1];
    parts.push({ g: rod([[tip[0], tip[1], tip[2]], [tip[0] + 0.12, tip[1] + 0.08, tip[2] + 0.3]], 0.04, 3, 5), c: BARK[0] });
    parts.push({ g: rod([[tip[0], tip[1], tip[2] - 0.1], [tip[0] - 0.14, tip[1] - 0.02, tip[2] + 0.22]], 0.035, 3, 5), c: BARK[3] });
    for (const [dx, dz, turn] of [[0.12, 0.34, 0.6], [-0.16, 0.26, 2.4], [0.02, 0.4, 1.5]] as const) {
      parts.push({ g: blade({ len: 0.22, width: 0.12, outline: EAR, rise: 0.2, droop: 0.4, fold: 0.15, n: 3, rib: RIB, edge: LEAF[Math.floor(turn) % 4] }), p: [tip[0] + dx, tip[1] + 0.06, tip[2] + dz], r: [0, turn, 0] });
    }
    // Moss along the top of the limb, clear of where the toucan lands.
    for (const z of [-4.15, -3.72, -1.22, -0.85]) mossCushion(parts, limbX(z) - 0.01, limbY(z) + LIMB_RADIUS * 0.9, z, 0.12, 500 + z * 10);
    // And a thinner green along the stretch the toucan uses, between its landing places: a black bird wants something pale under it.
    for (const z of [-3.3, -2.92, -2.52, -2.14, -1.74]) mossCushion(parts, limbX(z) + 0.02, limbY(z) + LIMB_RADIUS * 0.86, z, 0.085, 520 + z * 10);
    // A bromeliad where the limb leaves the trunk.
    for (let k = 0; k < 9; k++) {
      parts.push({
        g: blade({ len: 0.26, width: 0.075, outline: LANCE, rise: 0.75, droop: 0.5, fold: 0.3, n: 3, rib: '#9ac878', edge: k % 3 === 0 ? '#3f8a4a' : '#5aa052' }),
        p: [limbX(-4.3) - 0.02, limbY(-4.3) + 0.08, -4.3],
        r: [0, (k / 9) * Math.PI * 2, 0],
      });
    }
    parts.push({ g: new THREE.ConeGeometry(0.04, 0.12, 6), p: [limbX(-4.3) - 0.02, limbY(-4.3) + 0.15, -4.3], c: '#e88aa0' });
    // Lianas hanging from the limb: [z, how long, how far it swings out toward the lane].
    const lianas: [number, number, number][] = [[-3.95, 1.0, 0.1], [-2.62, 1.2, 0.14], [-1.0, 0.9, 0.08]];
    lianas.forEach(([z, long, out], i) => {
      const x = limbX(z);
      const y = limbY(z) - 0.06;
      parts.push({ g: rod([[x, y, z], [x + out * 0.4, y - long * 0.4, z + 0.03], [x + out, y - long * 0.8, z - 0.02], [x + out * 1.1, y - long, z + 0.02]], 0.014, 8, 4), c: '#5a6b34' });
      const n = Math.round(long * 4);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.6) / n;
        parts.push({
          g: blade({ len: 0.15, width: 0.1, outline: EAR, rise: 0.1, droop: 0.6, fold: 0.15, n: 3, rib: RIB, edge: LEAF[(i + k) % 4] }),
          p: [x + out * u, y - long * u, z],
          r: [0, k * 2.3 + i, 0],
        });
      }
    });
    // And one slung in a loop between two places on the limb, a flower on it.
    const loop: V3[] = [];
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      const z = -3.55 + u * 1.5;
      loop.push([limbX(z) + 0.1 * Math.sin(u * Math.PI), limbY(z) - 0.07 - Math.sin(u * Math.PI) * 0.55, z]);
    }
    parts.push({ g: rod(loop, 0.016, 16, 4), c: '#6b7d3c' });
    const [fx, fy, fz] = loop[4];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      parts.push({ g: ball(1, 6, 4), p: [fx + 0.03 + Math.cos(a) * 0.04, fy + 0.02, fz + Math.sin(a) * 0.04], s: [0.034, 0.012, 0.024], r: [0, -a, 0], c: '#f6ecd8' });
    }
    parts.push({ g: ball(0.02, 6, 4), p: [fx + 0.03, fy + 0.03, fz], c: '#e8c25a' });
    return fuse(parts);
  }, []);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
    </mesh>
  );
}

/**
 * The toucan. Designed from above, which is where it is seen from: a
 * black back, a white rump, and a bill as long as the rest of it, gold
 * with an orange band and a dark tip. It hops along its bough a perch at
 * a time, sits, turns its head one way and the other, hops on; at the
 * end of the limb it turns round and comes back.
 */
function Toucan() {
  const bird = useRef<THREE.Group | null>(null);
  const head = useRef<THREE.Mesh | null>(null);
  const black = '#1d1d22';
  const body = useFused(() => {
    const parts: Part[] = [];
    parts.push({ g: ball(1, 12, 8), p: [0, 0.14, -0.02], r: [-0.25, 0, 0], s: [0.09, 0.085, 0.15], c: black });
    // The bib, wide enough to show either side of the neck from above; the
    // folded wings; the white rump and the tail.
    parts.push({ g: ball(1, 10, 7), p: [0, 0.15, 0.095], s: [0.092, 0.075, 0.07], c: '#f6eeb4' });
    for (const side of [-1, 1]) parts.push({ g: ball(1, 9, 6), p: [side * 0.075, 0.15, -0.05], r: [-0.25, side * 0.12, 0], s: [0.028, 0.06, 0.12], c: '#2a2c36' });
    parts.push({ g: ball(1, 8, 5), p: [0, 0.165, -0.15], s: [0.055, 0.022, 0.04], c: '#f4f4ee' });
    parts.push({ g: new THREE.BoxGeometry(0.085, 0.014, 0.2), p: [0, 0.09, -0.26], r: [0.32, 0, 0], c: black });
    for (const side of [-1, 1]) parts.push({ g: ball(1, 6, 4), p: [side * 0.04, 0.012, 0.02], s: [0.022, 0.012, 0.04], c: '#6a8aa0' });
    return fuse(parts);
  }, []);
  const headGeo = useFused(() => {
    const parts: Part[] = [];
    // Drawn about the neck, so it can turn there. A black crown over a
    // pale face that is wider than it, so the face shows from above.
    parts.push({ g: ball(1, 12, 8), p: [0, 0.07, 0.02], s: [0.06, 0.06, 0.07], c: black });
    parts.push({ g: ball(1, 10, 6), p: [0, 0.04, 0.062], s: [0.082, 0.05, 0.052], c: '#f6eeb4' });
    for (const side of [-1, 1]) {
      parts.push({ g: ball(0.022, 8, 6), p: [side * 0.058, 0.076, 0.07], c: '#6ac0e0' });
      parts.push({ g: ball(0.011, 6, 5), p: [side * 0.07, 0.084, 0.076], c: '#101012' });
    }
    // The bill: three lengths, each bent a little further down, and a ridge along the top.
    parts.push({ g: cyl(0.04, 0.052, 0.13, 9), p: [0, 0.06, 0.15], r: [Math.PI / 2 + 0.06, 0, 0], s: [0.85, 1, 1.05], c: '#f2c84a' });
    parts.push({ g: cyl(0.03, 0.04, 0.12, 9), p: [0, 0.047, 0.265], r: [Math.PI / 2 + 0.2, 0, 0], s: [0.85, 1, 1.05], c: '#f09a3c' });
    parts.push({ g: new THREE.ConeGeometry(0.03, 0.09, 9), p: [0, 0.018, 0.36], r: [Math.PI / 2 + 0.42, 0, 0], s: [0.85, 1, 1.05], c: '#6a2a22' });
    parts.push({ g: new THREE.BoxGeometry(0.014, 0.012, 0.21), p: [0, 0.1, 0.19], r: [0.14, 0, 0], c: '#fbe28a' });
    parts.push({ g: new THREE.BoxGeometry(0.07, 0.022, 0.012), p: [0, 0.064, 0.086], c: '#22222a' });
    return fuse(parts);
  }, []);
  const tick = useMemo(
    () => (t: number) => {
      const g = bird.current;
      const h = head.current;
      if (!g || !h) return;
      const step = TOUCAN.sits + TOUCAN.hop;
      const legs = PERCH.hops * 2;
      const u = ((t + TOUCAN.phase) % (legs * step) + legs * step) % (legs * step);
      const leg = Math.floor(u / step);
      const into = u - leg * step;
      // Out along the limb for the first half of the round, back for the second.
      const out = leg < PERCH.hops;
      const from = out ? leg : legs - leg;
      const to = out ? leg + 1 : legs - leg - 1;
      const f = into < TOUCAN.sits ? 0 : (into - TOUCAN.sits) / TOUCAN.hop;
      const k = (from + (to - from) * f * f * (3 - 2 * f)) / PERCH.hops;
      const z = PERCH.from + (PERCH.to - PERCH.from) * k;
      g.position.set(limbX(z), limbY(z) + LIMB_RADIUS + Math.sin(f * Math.PI) * TOUCAN.height, z);
      // It faces the way it is going, and turns round while it sits at an end.
      const ahead = (PERCH.to > PERCH.from) === out ? 0 : Math.PI;
      const turning = (leg === 0 || leg === PERCH.hops) && into < TOUCAN.sits ? Math.min(1, into / 0.8) : 1;
      const yaw = ahead - (1 - turning * turning * (3 - 2 * turning)) * Math.PI;
      g.rotation.set(-0.3 * Math.sin(f * Math.PI), yaw, 0);
      // Sitting, it looks about: one way, the other, and now and then straight up.
      const sit = f === 0 ? 1 : 0;
      h.rotation.set(sit * 0.18 * Math.sin(t * 0.5 + 1), sit * 0.75 * Math.sin(t * 1.1) * Math.sin(t * 0.37 + 2), sit * 0.2 * Math.sin(t * 0.8));
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={bird} scale={TOUCAN.scale}>
      <mesh geometry={body}>
        <meshStandardMaterial vertexColors roughness={0.6} />
      </mesh>
      <mesh ref={head} geometry={headGeo} position={[0, 0.2, 0.07]}>
        <meshStandardMaterial vertexColors roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ── frogs ────────────────────────────────────────────────────────── */

/** A red-eyed tree frog, seen from above: lime back, orange toes, two red eyes on top of its head. */
export const FROG_LIME = '#8fce3a';
function frogGeometry(): THREE.BufferGeometry {
  const lime = FROG_LIME;
  const parts: Part[] = [];
  parts.push({ g: ball(1, 11, 7), p: [0, 0.045, 0], s: [0.07, 0.042, 0.095], c: lime });
  parts.push({ g: ball(1, 10, 6), p: [0, 0.052, 0.085], s: [0.06, 0.036, 0.052], c: '#9bd648' });
  for (const side of [-1, 1]) {
    // Eye, and the dark slit in it.
    parts.push({ g: ball(0.024, 8, 6), p: [side * 0.04, 0.088, 0.098], c: '#e8562a' });
    parts.push({ g: ball(1, 6, 4), p: [side * 0.043, 0.106, 0.1], s: [0.006, 0.008, 0.014], c: '#141414' });
    // The folded hind leg and its foot; the forefoot; the blue of its flank.
    parts.push({ g: ball(1, 8, 5), p: [side * 0.075, 0.03, -0.045], r: [0, side * 0.6, 0], s: [0.034, 0.026, 0.066], c: '#7cbc30' });
    parts.push({ g: ball(1, 7, 4), p: [side * 0.11, 0.01, 0.02], r: [0, side * 0.5, 0], s: [0.034, 0.008, 0.022], c: '#f29a3c' });
    parts.push({ g: ball(1, 7, 4), p: [side * 0.062, 0.01, 0.12], r: [0, -side * 0.4, 0], s: [0.022, 0.008, 0.018], c: '#f29a3c' });
    parts.push({ g: ball(1, 6, 4), p: [side * 0.066, 0.036, 0.01], s: [0.012, 0.018, 0.05], c: '#3f7fd0' });
  }
  return fuse(parts);
}

/**
 * Three tree frogs on the lily pads. Each has a round of pads of its
 * own; it sits on one for a few seconds, gathers itself, and jumps to
 * the next in a low arc, stretched out, to land squashed and settle.
 * One instanced mesh; the tick places all three.
 */
function Frogs() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const geo = useFused(frogGeometry, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < FROGS.length; i++) {
        const frog = FROGS[i];
        const step = frog.sit + FROG_HOP.seconds;
        const round = step * frog.pads.length;
        const u = ((t + frog.phase * step) % round + round) % round;
        const k = Math.floor(u / step);
        const into = u - k * step;
        const a = LILY_PADS[frog.pads[k]];
        const b = LILY_PADS[frog.pads[(k + 1) % frog.pads.length]];
        const f = into < frog.sit ? 0 : (into - frog.sit) / FROG_HOP.seconds;
        const x = a[0] + (b[0] - a[0]) * f;
        const z = a[1] + (b[1] - a[1]) * f;
        // It turns to face the next pad during the last second of its sit.
        const last = frog.pads[(k + frog.pads.length - 1) % frog.pads.length];
        const was = Math.atan2(a[0] - LILY_PADS[last][0], a[1] - LILY_PADS[last][1]);
        const next = Math.atan2(b[0] - a[0], b[1] - a[1]);
        const turn = Math.min(1, Math.max(0, (into - (frog.sit - 1)) / 0.7));
        let swing = next - was;
        if (swing > Math.PI) swing -= Math.PI * 2;
        if (swing < -Math.PI) swing += Math.PI * 2;
        o.position.set(x, POND_Y + 0.03 + Math.sin(f * Math.PI) * FROG_HOP.height, z);
        o.rotation.set(-0.5 * Math.cos(f * Math.PI) * (f > 0 ? 1 : 0), was + swing * turn * turn * (3 - 2 * turn), 0, 'YXZ');
        // Stretched in the air; squashed for a moment before it goes, and as it lands.
        const crouch = f === 0 ? Math.max(0, 1 - Math.abs(into - (frog.sit - 0.12)) / 0.12) + Math.max(0, 1 - into / 0.18) : 0;
        const stretch = 1 + 0.32 * Math.sin(f * Math.PI) - 0.14 * crouch;
        o.scale.set(FROG_SCALE / Math.sqrt(stretch), FROG_SCALE * (1 - 0.2 * crouch), FROG_SCALE * stretch);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [o],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={mesh} args={[geo, undefined, FROGS.length]} frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.45} />
    </instancedMesh>
  );
}

/* ── butterflies ──────────────────────────────────────────────────── */

/**
 * One wing, lying flat, reaching out along +x from the body: a forewing
 * swept back to a point and a rounder hindwing under it, each a dark
 * margin with a white panel let into it (the panel takes the
 * butterfly's own colour from its instance).
 */
function wingGeometry(): THREE.BufferGeometry {
  const fore: [number, number][] = [[0.01, -0.02], [0.05, -0.13], [0.14, -0.17], [0.17, -0.12], [0.16, -0.04], [0.09, 0.01], [0.015, 0.012]];
  const hind: [number, number][] = [[0.012, 0.012], [0.09, 0.012], [0.13, 0.06], [0.11, 0.12], [0.06, 0.135], [0.022, 0.09]];
  const parts: Part[] = [];
  const panel = (outline: [number, number][], shrink: number, lift: number, c: string) => {
    const mx = outline.reduce((s, p) => s + p[0], 0) / outline.length;
    const mz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
    const shape = new THREE.Shape();
    outline.forEach(([x, z], i) => {
      const px = mx + (x - mx) * shrink;
      const pz = mz + (z - mz) * shrink;
      if (i === 0) shape.moveTo(px, -pz);
      else shape.lineTo(px, -pz);
    });
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    parts.push({ g, p: [0, lift, 0], c });
  };
  panel(fore, 1, 0, '#1c1c22');
  panel(hind, 1, 0, '#1c1c22');
  panel(fore, 0.7, 0.003, '#ffffff');
  panel(hind, 0.64, 0.003, '#e8e8e8');
  return fuse(parts);
}

/**
 * The butterflies. While it rains each sits tucked under its leaf with
 * its wings shut over its back, a thin dark sliver, opening them a crack
 * now and then. When the rain eases they come out one after another and
 * fly their loops over the strips and the ground beyond the far wall,
 * never over the tray; when it comes back they go home. Wings and bodies
 * are an instanced mesh each.
 */
function Butterflies() {
  const wings = useRef<THREE.InstancedMesh | null>(null);
  const bodies = useRef<THREE.InstancedMesh | null>(null);
  const wing = useFused(wingGeometry, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  const tint = useMemo(() => new THREE.Color(), []);
  const tick = useMemo(
    () => (t: number) => {
      const w = wings.current;
      const b = bodies.current;
      if (!w || !b) return;
      for (let i = 0; i < BUTTERFLIES.length; i++) {
        const fly = BUTTERFLIES[i];
        // Each waits a little longer than the last to be sure it has stopped.
        const dry = 1 - rainAt(t - i * 0.9);
        const out = dry * dry * (3 - 2 * dry);
        const ph = i * 1.9;
        const fx = fly.fly[0] + fly.wander[0] * Math.sin(t * 0.5 + ph);
        const fz = fly.fly[2] + fly.wander[1] * Math.sin(t * 0.37 + ph * 1.7);
        const fy = fly.fly[1] + 0.2 * Math.sin(t * 0.8 + ph);
        const x = fly.rest[0] + (fx - fly.rest[0]) * out;
        const y = fly.rest[1] + (fy - fly.rest[1]) * out;
        const z = fly.rest[2] + (fz - fly.rest[2]) * out;
        // Flying, it heads the way it is going; at rest it sits as it landed.
        const heading = Math.atan2(fly.wander[0] * 0.5 * Math.cos(t * 0.5 + ph), fly.wander[1] * 0.37 * Math.cos(t * 0.37 + ph * 1.7));
        const yaw = jit(i, 61) * 6.28 * (1 - out) + heading * out;
        // Shut over its back at rest; beating when it flies.
        const shut = 1.38 - 0.16 * Math.max(0, Math.sin(t * 1.3 + ph));
        const beat = 0.3 + 0.8 * Math.sin(t * 9 + ph);
        const lift = shut + (beat - shut) * out;
        for (let pair = 0; pair < 2; pair++) {
          const side = pair === 0 ? -1 : 1;
          o.position.set(x, y, z);
          o.rotation.set(0, yaw, side * lift, 'YZX');
          o.scale.set(side, 1, 1);
          o.updateMatrix();
          w.setMatrixAt(i * 2 + pair, o.matrix);
        }
        o.rotation.set(Math.PI / 2, yaw, 0, 'YXZ');
        o.scale.setScalar(1);
        o.updateMatrix();
        b.setMatrixAt(i, o.matrix);
      }
      w.instanceMatrix.needsUpdate = true;
      b.instanceMatrix.needsUpdate = true;
    },
    [o],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const w = wings.current;
    if (w) {
      BUTTERFLIES.forEach((fly, i) => {
        tint.set(fly.color);
        w.setColorAt(i * 2, tint);
        w.setColorAt(i * 2 + 1, tint);
      });
      if (w.instanceColor) w.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick, tint]);
  return (
    <group>
      <instancedMesh ref={wings} args={[wing, undefined, BUTTERFLIES.length * 2]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[undefined, undefined, BUTTERFLIES.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.012, 0.008, 0.13, 5]} />
        <meshStandardMaterial color="#2a2620" roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

/* ── all of it ────────────────────────────────────────────────────── */

export function RainforestLife() {
  return (
    <group>
      <LilyPond />
      <Bough />
      <Toucan />
      <Frogs />
      <Butterflies />
      <Rain />
      <Mist />
    </group>
  );
}
