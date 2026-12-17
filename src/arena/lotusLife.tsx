import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { fuse, lampSpots, type Part } from './lotuspondBoard';
import { KOI_LENGTH, KOI_WIDTH, KOI_Y, koiGeometry, koiLoop, lotusPads, lotusSeed, PAD_Y, POND_BED, POND_SURFACE } from './lotusPlace';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import { ARENA_THEMES } from './themeData';

/*
  Lotus Pond's life (Bamboo & Blossom, built 13 Dec 2026).

  Koi swim slow loops under the water beside the deck and behind the
  lantern cage: long loops with round ends, each fish with a slow weave
  to its body, so one is caught mid-turn on whatever frame the board
  rests on. Three frogs sit on the lotus leaves and, every so often,
  hop to the next leaf and back; a ring spreads on the water where one
  lands. Dragonflies hang still over the water and then dart, the way
  they do. And round every lantern lies a pool of warm light that
  swells and sinks, slowly, as the dusk comes on.

  Nothing here knows about the game: the frogs hop on a clock, not at a
  die. Nothing crosses the tray. A tick allocates nothing, and every
  piece is put in place before the first frame.
*/

const THEME = ARENA_THEMES.lotuspond;
const P = new THREE.Vector3();
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();
const E = new THREE.Euler();
const C = new THREE.Color();

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** A geometry built by hand for as long as its component is mounted, and freed with it. */
function useGeometry(build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const g = useMemo(build, []);
  useEffect(() => () => g.dispose(), [g]);
  return g;
}

/** A square lying on the ground, one unit across. */
const flatPlane = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/* ── the koi ──────────────────────────────────────────────────────── */

/**
 * Each koi: which kind, the middle of its loop, how wide and how long
 * the loop is, whether it lies across the board, laps a second, where
 * on the loop it starts, and its size. The loops beside the deck keep
 * between the lantern posts and the edge of an iPhone 15's frame; the
 * loop behind the cage lies across.
 */
export const KOI: readonly (readonly [number, number, number, number, number, boolean, number, number, number])[] = [
  [0, -3.5, -2.9, 0.44, 3.0, false, 0.031, 0.0, 1.0],
  [1, -3.5, -2.9, 0.44, 3.0, false, 0.031, 0.52, 0.86],
  [2, -3.42, 1.25, 0.3, 2.3, false, -0.036, 0.3, 0.95],
  [1, 3.5, -2.3, 0.44, 3.1, false, -0.03, 0.15, 1.0],
  [0, 3.42, 1.6, 0.3, 1.9, false, 0.037, 0.7, 0.9],
  [2, 3.42, 1.6, 0.3, 1.9, false, 0.037, 0.22, 0.8],
  [0, 0.0, -8.3, 0.56, 4.4, true, 0.028, 0.1, 1.05],
  [1, 0.0, -8.3, 0.56, 4.4, true, 0.028, 0.6, 0.92],
];

function Koi({ index }: { index: number }) {
  const [kind, cx, cz, across, along, sideways, speed, start, size] = KOI[index];
  const ref = useRef<THREE.Mesh | null>(null);
  const geo = useGeometry(() => koiGeometry(kind));
  const tick = useMemo(
    () => (t: number) => {
      const m = ref.current;
      if (!m) return;
      const heading = koiLoop(start + t * speed, cx, cz, across, along, sideways, P);
      // The weave of a fish swimming: its nose swings a little either side of where it is going.
      const weave = Math.sin(t * 2.1 + index * 1.7) * 0.16;
      m.position.set(P.x, KOI_Y, P.z);
      m.rotation.set(0, heading + (speed < 0 ? Math.PI : 0) + weave, 0);
    },
    [across, along, cx, cz, index, sideways, speed, start],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh ref={ref} geometry={geo} scale={[size * 1.3, 0.3, size * 1.3]}>
      <meshStandardMaterial vertexColors roughness={0.5} side={THREE.DoubleSide} />
    </mesh>
  );
}

/**
 * The koi's shadows on the bed of the pond, seen through the water: it
 * is the shadow, a little way off down-light, that puts a fish IN the
 * water and not on it. One draw call for all of them.
 */
function KoiShadows() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const disc = useGeometry(() => new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2));
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < KOI.length; i++) {
        const [, cx, cz, across, along, sideways, speed, start, size] = KOI[i];
        const heading = koiLoop(start + t * speed, cx, cz, across, along, sideways, P) + (speed < 0 ? Math.PI : 0);
        // The middle of the fish, tail and all, is a little behind the middle of its body.
        const back = KOI_LENGTH * 0.14 * size;
        P.set(P.x - Math.sin(heading) * back - 0.07, POND_BED + 0.006, P.z - Math.cos(heading) * back - 0.06);
        M.compose(P, Q.setFromEuler(E.set(0, heading, 0)), S.set(KOI_WIDTH * 0.62 * size * 1.3, 1, KOI_LENGTH * 0.66 * size * 1.3));
        mesh.setMatrixAt(i, M);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[disc, undefined, KOI.length]} frustumCulled={false}>
      <meshBasicMaterial color="#123c44" />
    </instancedMesh>
  );
}

/* ── the frogs ────────────────────────────────────────────────────── */

/** A frog seen from above, nose toward +z, sitting on y 0: a fat green body, two big eyes on top, back legs folded out to the sides. */
function frogGeometry(): THREE.BufferGeometry {
  const ball = (r: number) => new THREE.SphereGeometry(r, 10, 7);
  const green = '#6cc63e';
  const dark = '#3f8a2c';
  const parts: Part[] = [
    { g: ball(1), p: [0, 0.05, -0.01], s: [0.085, 0.05, 0.11], c: green },
    { g: ball(1), p: [0, 0.055, 0.075], s: [0.07, 0.04, 0.06], c: '#74c64a' },
    // A pale stripe down the back, and two dark spots.
    { g: ball(1), p: [0, 0.092, -0.02], s: [0.016, 0.01, 0.07], c: '#b6e07a' },
    { g: ball(1), p: [0.045, 0.085, -0.04], s: [0.02, 0.008, 0.026], c: dark },
    { g: ball(1), p: [-0.042, 0.085, -0.0], s: [0.018, 0.008, 0.022], c: dark },
  ];
  for (const s of [-1, 1]) {
    // The eye: a pale ball with a black middle, standing up out of the head.
    parts.push({ g: ball(0.04), p: [s * 0.048, 0.092, 0.07], c: '#fbf7cf' });
    parts.push({ g: ball(0.022), p: [s * 0.052, 0.122, 0.074], s: [1, 0.6, 1], c: '#1c2418' });
    // The back leg, folded: thigh out and back, shin forward again, a long foot.
    parts.push({ g: ball(1), p: [s * 0.1, 0.03, -0.06], s: [0.05, 0.03, 0.07], r: [0, s * 0.5, 0], c: dark });
    parts.push({ g: ball(1), p: [s * 0.135, 0.02, -0.02], s: [0.024, 0.018, 0.07], r: [0, -s * 0.3, 0], c: green });
    parts.push({ g: ball(1), p: [s * 0.15, 0.01, 0.045], s: [0.03, 0.008, 0.04], r: [0, s * 0.4, 0], c: '#8ad05a' });
    // The front leg and its hand.
    parts.push({ g: ball(1), p: [s * 0.085, 0.022, 0.085], s: [0.02, 0.018, 0.045], r: [0, s * 0.7, 0], c: green });
    parts.push({ g: ball(1), p: [s * 0.105, 0.01, 0.12], s: [0.026, 0.008, 0.026], c: '#8ad05a' });
  }
  return fuse(parts);
}

/** Which lotus plants have a frog: the index of the plant among the board's lotus props. */
const FROG_PLANTS = [1, 2, 3] as const;
/** How long a frog's whole round takes (sit, hop, sit, hop back), and how long a hop is, in seconds. */
const FROG_ROUND = 11;
const FROG_HOP = 0.9;
const FROG_SIZE = 1.75;

/** The two leaves each frog hops between, in the world: [ax, az, bx, bz]. */
export function frogLeaves(): [number, number, number, number][] {
  const plants = THEME.props.filter((p) => p.kind === 'lotusBloom');
  return FROG_PLANTS.map((i) => {
    const p = plants[i];
    const s = p.scale ?? 1;
    const pads = lotusPads(lotusSeed(p.x, p.z), p.x < 0 ? -1 : 1);
    return [p.x + pads[1].x * s, p.z + pads[1].z * s, p.x + pads[2].x * s, p.z + pads[2].z * s];
  });
}

/** How far through its hop a frog is: 0 sitting on the first leaf, 1 on the second. Allocates nothing. */
function frogPhase(t: number, index: number): number {
  const u = (((t + index * 3.7) % FROG_ROUND) + FROG_ROUND) % FROG_ROUND;
  const half = FROG_ROUND / 2;
  if (u < half) return smooth((u - (half - FROG_HOP)) / FROG_HOP);
  return 1 - smooth((u - (FROG_ROUND - FROG_HOP)) / FROG_HOP);
}

function Frog({ index, leaves }: { index: number; leaves: [number, number, number, number] }) {
  const ref = useRef<THREE.Mesh | null>(null);
  const geo = useGeometry(frogGeometry);
  const [ax, az, bx, bz] = leaves;
  const tick = useMemo(() => {
    const there = Math.atan2(bx - ax, bz - az);
    return (t: number) => {
      const m = ref.current;
      if (!m) return;
      const k = frogPhase(t, index);
      const u = (((t + index * 3.7) % FROG_ROUND) + FROG_ROUND) % FROG_ROUND;
      // Up and over: highest half way across, and stretched a little while in the air.
      const air = Math.sin(k * Math.PI);
      m.position.set(ax + (bx - ax) * k, PAD_Y + 0.004 + air * 0.34, az + (bz - az) * k);
      // It faces the way it is about to go, or has just come.
      const going = u < FROG_ROUND / 2 ? there : there + Math.PI;
      m.rotation.set(-air * 0.35, going, 0);
      // Sitting, it breathes: its sides swell a little.
      const breath = 1 + (1 - air) * 0.04 * Math.sin(t * 2.4 + index);
      m.scale.set(FROG_SIZE * breath, FROG_SIZE * (1 - air * 0.1), FROG_SIZE * (1 + air * 0.22));
    };
  }, [ax, az, bx, bz, index]);
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh ref={ref} geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.45} />
    </mesh>
  );
}

/* ── the dragonflies ──────────────────────────────────────────────── */

/** A dragonfly from above, nose toward +z: a long thin tail, a fat middle, a round head with two eyes, four pale wings held out. */
function dragonflyGeometry(body: string, tail: string): THREE.BufferGeometry {
  const ball = (r: number) => new THREE.SphereGeometry(r, 8, 6);
  const parts: Part[] = [
    { g: new THREE.CylinderGeometry(0.011, 0.016, 0.24, 6), p: [0, 0, -0.14], r: [Math.PI / 2, 0, 0], c: tail },
    { g: ball(1), p: [0, 0, 0.01], s: [0.03, 0.028, 0.06], c: body },
    { g: ball(0.03), p: [0, 0, 0.075], c: body },
    { g: ball(0.017), p: [0.02, 0.012, 0.088], c: '#243a3c' },
    { g: ball(0.017), p: [-0.02, 0.012, 0.088], c: '#243a3c' },
  ];
  for (const s of [-1, 1]) {
    // Fore and hind wing: long thin leaves, the hind one swept back a little.
    parts.push({ g: ball(1), p: [s * 0.125, 0.012, 0.035], s: [0.115, 0.003, 0.028], r: [0, -s * 0.12, 0], c: '#f4fbf6' });
    parts.push({ g: ball(1), p: [s * 0.115, 0.01, -0.025], s: [0.105, 0.003, 0.03], r: [0, s * 0.22, 0], c: '#dff2ea' });
    // The dark spot near each wing tip.
    parts.push({ g: ball(1), p: [s * 0.215, 0.015, 0.045], s: [0.014, 0.003, 0.01], c: '#5a6a66' });
  }
  return fuse(parts);
}

/**
 * Where each dragonfly hangs, in turn: [x, y, z]. Over the water beside
 * the deck and behind the cage; never over the tray, and at the near
 * end no further out than an iPhone 15 shows a thing that high.
 */
export const DRAGONFLY_STOPS: readonly (readonly (readonly [number, number, number])[])[] = [
  [[-3.3, 0.55, -3.2], [-3.5, 0.7, -1.0], [-3.25, 0.5, 0.3], [-3.3, 0.6, 2.3], [-3.25, 0.5, 3.4], [-3.4, 0.7, 0.9], [-3.4, 0.6, -2.0]],
  [[3.25, 0.55, 3.3], [3.28, 0.5, 1.4], [3.5, 0.7, -0.9], [3.3, 0.55, -3.0], [3.6, 0.65, -4.4], [3.4, 0.7, -1.9], [3.3, 0.5, 0.9]],
  [[-1.9, 0.5, -7.9], [-0.4, 0.62, -8.5], [1.3, 0.5, -7.8], [2.6, 0.6, -8.4], [0.6, 0.7, -8.1], [-1.1, 0.55, -8.6], [-2.1, 0.6, -8.0]],
];
/** How long a dragonfly stays at each stop, the dart to the next included, and how long the dart is. */
const DRAGONFLY_STAY = 3.4;
const DRAGONFLY_DART = 0.75;
const DRAGONFLY_COLORS: readonly (readonly [string, string])[] = [['#2fb6c4', '#1f8fa6'], ['#e2a23a', '#c9822c'], ['#58c7b0', '#2fa08e']];

function Dragonfly({ index }: { index: number }) {
  const ref = useRef<THREE.Mesh | null>(null);
  const stops = DRAGONFLY_STOPS[index];
  const [body, tail] = DRAGONFLY_COLORS[index % DRAGONFLY_COLORS.length];
  const geo = useGeometry(() => dragonflyGeometry(body, tail));
  const tick = useMemo(
    () => (t: number) => {
      const m = ref.current;
      if (!m) return;
      const at = (t + index * 1.3) / DRAGONFLY_STAY;
      const leg = Math.floor(at);
      const u = (at - leg) * DRAGONFLY_STAY;
      const a = stops[((leg % stops.length) + stops.length) % stops.length];
      const b = stops[(((leg + 1) % stops.length) + stops.length) % stops.length];
      // Still for most of its stay, then gone to the next place in one quick run.
      const k = smooth((u - (DRAGONFLY_STAY - DRAGONFLY_DART)) / DRAGONFLY_DART);
      // Hanging, it is never quite still.
      const hover = 1 - Math.sin(k * Math.PI);
      m.position.set(
        a[0] + (b[0] - a[0]) * k + hover * 0.025 * Math.sin(t * 5.1 + index),
        a[1] + (b[1] - a[1]) * k + hover * 0.02 * Math.sin(t * 3.7 + index * 2),
        a[2] + (b[2] - a[2]) * k + hover * 0.025 * Math.cos(t * 4.3 + index),
      );
      m.rotation.set(0, Math.atan2(b[0] - a[0], b[2] - a[2]), Math.sin(k * Math.PI) * 0.3);
    },
    [index, stops],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <mesh ref={ref} geometry={geo} scale={1.4}>
      <meshStandardMaterial vertexColors roughness={0.35} />
    </mesh>
  );
}

/* ── the light round the lanterns, and the rings on the water ─────── */

/** A soft round glow, brightest in the middle, gone at the edge. */
function glowTexture(): THREE.Texture {
  return cachedTexture('lotuspond:glow', () => {
    const n = 48;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const d = Math.min(1, Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2);
        const v = Math.pow(1 - d, 2.2);
        const i = (y * n + x) * 4;
        data[i] = Math.round(255 * v);
        data[i + 1] = Math.round(255 * v);
        data[i + 2] = Math.round(255 * v);
        data[i + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, n, n);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  });
}

/** A thin bright ring, for a ripple. */
function ringTexture(): THREE.Texture {
  return cachedTexture('lotuspond:ring', () => {
    const n = 64;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const d = Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2;
        const v = Math.max(0, 1 - Math.abs(d - 0.84) / 0.1) + 0.5 * Math.max(0, 1 - Math.abs(d - 0.5) / 0.08);
        const i = (y * n + x) * 4;
        const b = Math.round(255 * Math.min(1, v));
        data[i] = b;
        data[i + 1] = b;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, n, n);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * The lantern light: under every lamp a pool of warm light on the
 * water, and round the lamp itself a smaller halo. Both swell and sink
 * together, slowly, no two lamps quite in step. One draw call.
 */
function LanternLight() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const lamps = useMemo(() => lampSpots(THEME), []);
  const map = glowTexture();
  const plane = useGeometry(flatPlane);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      Q.identity();
      for (let i = 0; i < lamps.length; i++) {
        const [x, y, z, size] = lamps[i];
        // The dusk coming on: a long slow swell, and a lamp's own small flutter on top of it.
        const dusk = 0.5 + 0.5 * Math.sin(t * 0.42 + i * 0.35);
        const glow = 0.5 + 0.5 * dusk + 0.05 * Math.sin(t * 2.3 + i * 1.9);
        // The pool on the water, down-light of the lamp.
        const pool = size * (1.15 + 0.5 * dusk);
        M.compose(P.set(x, POND_SURFACE + 0.012, z), Q, S.set(pool, 1, pool));
        mesh.setMatrixAt(i * 2, M);
        mesh.setColorAt(i * 2, C.setRGB(0.5 * glow, 0.3 * glow, 0.1 * glow));
        // The halo round the lamp.
        const halo = size * (0.62 + 0.22 * dusk);
        M.compose(P.set(x, y + 0.2 * size, z), Q, S.set(halo, 1, halo));
        mesh.setMatrixAt(i * 2 + 1, M);
        mesh.setColorAt(i * 2 + 1, C.setRGB(0.34 * glow, 0.2 * glow, 0.08 * glow));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    [lamps],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[plane, undefined, lamps.length * 2]} frustumCulled={false} renderOrder={4}>
      <meshBasicMaterial map={map} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

/** Where a ring spreads on the water with nothing to make it but a fish coming up: [x, z, how often in seconds, when]. */
const RISES: readonly (readonly [number, number, number, number])[] = [
  [-3.5, -1.6, 13, 2], [3.45, 2.2, 17, 9], [1.5, -8.2, 15, 5], [-3.45, 1.9, 19, 12], [3.5, -3.6, 16, 0],
];
const RING_LIFE = 3.6;

/**
 * Rings on the water: one where each frog comes down, each time it
 * lands, and one now and then where a koi has come up. A ring grows
 * and fades over a few seconds. One draw call.
 */
function Rings({ leaves }: { leaves: [number, number, number, number][] }) {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const map = ringTexture();
  const plane = useGeometry(flatPlane);
  const count = leaves.length * 2 + RISES.length;
  const tick = useMemo(() => {
    const put = (mesh: THREE.InstancedMesh, i: number, x: number, z: number, age: number) => {
      // `age` is seconds since whatever touched the water; a ring that has not started, or is over, is drawn black (nothing, in additive light).
      const k = age < 0 || age > RING_LIFE ? 0 : age / RING_LIFE;
      const r = 0.16 + k * 0.5;
      const light = k === 0 ? 0 : (1 - k) * (1 - k) * 0.5;
      E.set(0, 0, 0);
      M.compose(P.set(x, POND_SURFACE + 0.016, z), Q.setFromEuler(E), S.set(r * 2, 1, r * 2));
      mesh.setMatrixAt(i, M);
      mesh.setColorAt(i, C.setRGB(light, light, light * 0.95));
    };
    return (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      const half = FROG_ROUND / 2;
      for (let f = 0; f < leaves.length; f++) {
        const u = (((t + f * 3.7) % FROG_ROUND) + FROG_ROUND) % FROG_ROUND;
        // It lands on the second leaf at `half`, and back on the first at the end of the round.
        put(mesh, f * 2, leaves[f][2], leaves[f][3], u - half);
        put(mesh, f * 2 + 1, leaves[f][0], leaves[f][1], u < half ? u : -1);
      }
      for (let i = 0; i < RISES.length; i++) {
        const [x, z, every, when] = RISES[i];
        const u = (((t - when) % every) + every) % every;
        put(mesh, leaves.length * 2 + i, x, z, u);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
  }, [leaves]);
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={ref} args={[plane, undefined, count]} frustumCulled={false} renderOrder={3}>
      <meshBasicMaterial map={map} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

/* ── all of it ────────────────────────────────────────────────────── */

export function LotusLife() {
  const leaves = useMemo(frogLeaves, []);
  return (
    <group>
      {KOI.map((_, i) => (
        <Koi key={`koi-${i}`} index={i} />
      ))}
      <KoiShadows />
      {leaves.map((l, i) => (
        <Frog key={`frog-${i}`} index={i} leaves={l} />
      ))}
      {DRAGONFLY_STOPS.map((_, i) => (
        <Dragonfly key={`fly-${i}`} index={i} />
      ))}
      <Rings leaves={leaves} />
      <LanternLight />
    </group>
  );
}
