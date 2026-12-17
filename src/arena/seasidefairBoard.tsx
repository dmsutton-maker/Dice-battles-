import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cone, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { GROUND, jit } from './seasidefairPlace';
import type { ArenaTheme } from './themeData';

/*
  The Seaside Fair's own pieces, Big Top & Boardwalk (built 13 Dec
  2026): the pier railing round the tray, its top painted in beach-hut
  bays with a white rail along it and bunting strung outside; a
  helter-skelter on each far corner; an ice-cream kiosk on the retreat's
  two posts; and what stands round the board: bunches of balloons, pier
  lamps, deckchairs, the candyfloss stall and a
  rowing boat on the water. The Ferris wheel, the carousel, the walkers,
  the gulls and the sea are the life's (fairLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a helter-skelter is a spiral, a deckchair is a striped
  sling, a boat is a boat shape with its oars shipped.

  Everything that stands still is fused into one geometry per piece with
  its colours on the vertices (fairKit.ts's `fuse`), so a piece is one
  draw call. Placed from a hash of where it stands, never Math.random.

  Colours: cream, a soft coral well away from the Red and Orange faces,
  a sea teal far duller than the Green face, butter gold and sky blue.
  Nothing here is one of the six face colours.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const T = wallThickness;

export const CREAM = '#efe7d3';
export const WHITE = '#f8f5ec';
export const CORAL = '#e37f76';
export const TEAL = '#2f8f8a';
export const AQUA = '#8fd0c6';
export const BUTTER = '#efc45c';
export const SKY = '#86c6e6';
export const PINK = '#f2a6b8';
export const TIMBER = '#b89a72';
export const DARK_TIMBER = '#75604a';
export const IRON = '#3d5a60';
/** Balloon, bunting and gondola colours: soft, none of them a face colour. */
export const PARTY = [CORAL, BUTTER, AQUA, PINK, SKY, CREAM] as const;

const tmp = new THREE.Color();
/** A colour a shade lighter or darker, by a hash. */
export function tint(hex: string, seed: number, spread = 0.06): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmp.set(hex).multiplyScalar(k);
  return `#${tmp.getHexString()}`;
}

export function Fused({ geo, rough = 0.75 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Which side of the board a piece has been put on, read from the group it is mounted in. */
function useLeft(): [React.RefObject<THREE.Group | null>, boolean | null] {
  const ref = useRef<THREE.Group | null>(null);
  const [left, setLeft] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parent;
    setLeft(parent ? parent.position.x < 0 : false);
  }, []);
  return [ref, left];
}

/** One flat triangle through three points, for a flag. */
function tri(a: V3, b: V3, c: V3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3));
  g.computeVertexNormals();
  return g;
}

/** Which of `n` wedges round the y axis a point is in. */
const wedge = (x: number, z: number, n: number) => Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * n + 1e-4) % n;

/** A lifebelt lying flat on the origin's level: white and coral by quarters. */
export function lifebelt(r: number, tube: number): THREE.BufferGeometry {
  return paintByFace(hoop(r, tube, 24, 8), (x, _y, z) => (wedge(x, z, 8) % 2 === 0 ? WHITE : CORAL));
}

/** A row of stripes: a flat awning `w` by `d`, its stripes running along z, on the origin's level. */
function stripes(w: number, d: number, n: number, a: string, b: string, y: number, thick = 0.03): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < n; i++) out.push({ g: box(w / n + 0.001, thick, d), p: [-w / 2 + (i + 0.5) * (w / n), y, 0], c: i % 2 === 0 ? a : b });
  return out;
}

/* ── the railing ──────────────────────────────────────────────────── */

interface Run {
  id: number;
  ax: number;
  az: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  len: number;
  long: boolean;
}

/** The four walls, along the middle of the wall top. `n` points out of the tray, `t` along the wall. */
const RUNS: Run[] = [
  { id: 0, ax: -CX, az: -OUT_Z, tx: 0, tz: 1, nx: -1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 1, ax: CX, az: -OUT_Z, tx: 0, tz: 1, nx: 1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 2, ax: -halfW, az: -CZ, tx: 1, tz: 0, nx: 0, nz: -1, len: innerWidth, long: false },
  { id: 3, ax: -halfW, az: CZ, tx: 1, tz: 0, nx: 0, nz: 1, len: innerWidth, long: false },
];

const on = (run: Run, s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];

export const BAYS_LONG = 12;
export const BAYS_SHORT = 6;
/** The hand rail and its posts: a deep sea green, so that it is a line on the stripes from overhead. */
export const RAIL_PAINT = '#2a7f84';
/** How high the rail stands above the wall top. */
const RAIL = 0.2;

/**
 * The pier railing. The wall is boarded and painted like a row of beach
 * huts: its top in bays of cream, coral and aqua, a white hand rail on
 * turned posts down the middle of it, upright boards down both faces
 * (cream inside the tray, over a teal skirting; the hut colours
 * outside). Lifebelts lean on the rail here and there. Bunting is
 * strung from mast to mast along the outside of the two long walls and
 * the near wall; the far wall has none, because flags there would hang
 * in front of the jail.
 *
 * The boards on the inner faces stand a few millimetres proud of the
 * wall the dice bounce off, no more.
 */
export function railParts(): Part[] {
  const parts: Part[] = [];
  for (const run of RUNS) {
    const yaw = Math.atan2(-run.tz, run.tx);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const n = run.long ? BAYS_LONG : BAYS_SHORT;
    const pl = (to - from) / n;
    for (let k = 0; k < n; k++) {
      const q = run.id * 100 + k * 7.3;
      const s0 = from + k * pl;
      const mid = s0 + pl / 2;
      // The bay's top: two stripes, coral and cream, each two boards laid across the wall.
      for (let b = 0; b < 4; b++) {
        const paint = b < 2 ? CORAL : CREAM;
        parts.push({ g: box(pl / 4 - 0.008, 0.05, T + 0.016), p: on(run, s0 + (b + 0.5) * (pl / 4), 0, WH + 0.025), r: [0, yaw, 0], c: tint(paint, q + b, 0.025) });
      }
      // The rail: a post at the joint with a ball on it, a rounded top rail, a lower rail and two slim balusters.
      parts.push({ g: box(0.075, RAIL + 0.02, 0.075), p: on(run, s0, 0, WH + 0.05 + (RAIL + 0.02) / 2), r: [0, yaw, 0], c: RAIL_PAINT });
      parts.push({ g: ball(0.055, 8, 6), p: on(run, s0, 0, WH + 0.05 + RAIL + 0.05), c: BUTTER });
      parts.push({ g: box(pl, 0.035, 0.07), p: on(run, mid, 0, WH + 0.05 + RAIL), r: [0, yaw, 0], c: RAIL_PAINT });
      parts.push({ g: box(pl, 0.02, 0.03), p: on(run, mid, 0, WH + 0.05 + RAIL * 0.45), r: [0, yaw, 0], c: RAIL_PAINT });
      for (const f of [0.33, 0.67]) parts.push({ g: box(0.025, RAIL, 0.025), p: on(run, s0 + pl * f, 0, WH + 0.05 + RAIL / 2), r: [0, yaw, 0], c: RAIL_PAINT });
      // Down both faces: upright boards, four to a bay. Cream over a teal skirting inside; the stripes carried down outside.
      for (const face of [-1, 1]) {
        const o = face * (T / 2 + 0.003);
        for (let b = 0; b < 4; b++) {
          const at = s0 + (b + 0.5) * (pl / 4);
          const hue = face < 0 ? CREAM : b < 2 ? CORAL : CREAM;
          parts.push({ g: box(pl / 4 - 0.008, WH - 0.01, 0.006), p: on(run, at, o, WH / 2), r: [0, yaw, 0], c: tint(hue, q + b * 3 + face, 0.035) });
        }
        if (face < 0) {
          parts.push({ g: box(pl - 0.004, 0.26, 0.01), p: on(run, mid, o, 0.14), r: [0, yaw, 0], c: tint(TEAL, q + 9, 0.05) });
          parts.push({ g: box(pl - 0.004, 0.03, 0.012), p: on(run, mid, o, 0.285), r: [0, yaw, 0], c: WHITE });
        }
      }
    }
    // The last post of the run.
    parts.push({ g: box(0.075, RAIL + 0.02, 0.075), p: on(run, to, 0, WH + 0.05 + (RAIL + 0.02) / 2), c: RAIL_PAINT });
    parts.push({ g: ball(0.055, 8, 6), p: on(run, to, 0, WH + 0.05 + RAIL + 0.05), c: BUTTER });

    // A lifebelt leaning on the rail, two to a long wall, one on each short wall.
    const belts = run.long ? [2.5, 8.5] : [3.5];
    belts.forEach((bay, i) => {
      const g = lifebelt(0.14, 0.045);
      g.rotateX(0.95);
      g.rotateY(Math.atan2(run.nx, run.nz));
      parts.push({ g, p: on(run, from + (bay + (jit(run.id, i) - 0.5) * 0.2) * pl, 0.13, WH + 0.17) });
    });

    // Bunting, outside the wall: a mast at every other joint, a sagging line between them, and flags
    // blown out away from the board so that each is a triangle from overhead.
    if (run.id !== 2) {
      const out = T / 2 + 0.03;
      const top = WH + 0.62;
      const masts: number[] = [];
      for (let k = 0; k <= n; k += 2) masts.push(from + k * pl);
      for (const s of masts) {
        parts.push(rod(on(run, s, out, WH - 0.2), on(run, s, out, top), 0.016, WHITE, 0.012, 6));
        parts.push({ g: ball(0.03, 8, 6), p: on(run, s, out, top + 0.02), c: BUTTER });
      }
      for (let m = 0; m + 1 < masts.length; m++) {
        const a = masts[m];
        const b = masts[m + 1];
        const sag = (f: number) => top - 0.2 * (1 - (2 * f - 1) * (2 * f - 1));
        const steps = 6;
        for (let i = 0; i < steps; i++) {
          const f0 = i / steps;
          const f1 = (i + 1) / steps;
          parts.push(rod(on(run, a + (b - a) * f0, out, sag(f0)), on(run, a + (b - a) * f1, out, sag(f1)), 0.006, '#d8ccb0', 0.006, 4));
        }
        // Along the near wall the flags fly over bare deck, in every colour. Down the two long walls they
        // hang over the strips the walkers use, so there they are fewer, shorter and in the wall's own
        // two colours: a trim on the wall, not confetti on the people.
        const flags = run.long ? 5 : 7;
        for (let i = 0; i < flags; i++) {
          const f = (i + 0.5) / flags;
          const s = a + (b - a) * f;
          const y = sag(f) - 0.004;
          const reach = (run.long ? 0.1 : 0.2) + jit(run.id * 31 + m * 7 + i, 2) * 0.04;
          const drop = 0.05 + jit(run.id * 31 + m * 7 + i, 4) * 0.06;
          const p0 = on(run, s - 0.075, out, y);
          const p1 = on(run, s + 0.075, out, y);
          const p2 = on(run, s + (jit(i + m, 6) - 0.5) * 0.05, out + reach, y - drop);
          parts.push({ g: tri(p0, p1, p2), c: run.long ? (i % 2 === 0 ? CORAL : WHITE) : PARTY[(i + m * 2 + run.id) % PARTY.length] });
        }
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx): a lifebelt lies flat on each, on a
  // painted top. Flat, because these are right under the camera.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    parts.push({ g: box(0.64, 0.02, 0.64), p: [side * CX, top + 0.01, CZ], c: RAIL_PAINT });
    parts.push({ g: box(0.5, 0.02, 0.5), p: [side * CX, top + 0.018, CZ], c: CREAM });
    parts.push({ g: lifebelt(0.17, 0.055), p: [side * CX, top + 0.06, CZ], r: [0, side * 0.5, 0] });
  }
  return parts;
}

/** The railing round the tray. One draw call. */
export function PierRail() {
  const geo = useBuilt(() => fuse(railParts()));
  return <Fused geo={geo} rough={0.7} />;
}

/* ── the helter-skelters ──────────────────────────────────────────── */

/**
 * A helter-skelter on a far corner: a tapering tower painted in a
 * barber's-pole spiral of cream and coral, a butter-yellow slide winding
 * down round it, a little teal roof and a pennant. From overhead it is a
 * spiral, which is what says "helter-skelter". The left one winds one
 * way and the right one the other.
 */
export function HelterSkelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <Skelter theme={theme} left={left} />}</group>;
}

export function skelterParts(body: string, roof: string, left: boolean): Part[] {
  const hand = left ? 1 : -1;
  const base = WH + 0.06;
  const H = 0.95;
  const r0 = 0.31;
  const r1 = 0.15;
  const parts: Part[] = [
    // The corner of the wall, boarded and painted as the rest of it is.
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: CREAM },
    { g: box(0.64, 0.26, 0.64), p: [0, 0.14, 0], c: TEAL },
    { g: box(0.7, 0.06, 0.7), p: [0, WH + 0.03, 0], c: RAIL_PAINT },
  ];
  // The tower: bands that climb round it.
  const tower = new THREE.CylinderGeometry(r1, r0, H, 24, 8, true);
  parts.push({
    g: paintByFace(tower, (x, y, z) => {
      const turn = Math.floor(((Math.atan2(z, x) * hand + Math.PI) / (Math.PI * 2)) * 12 + 1e-4);
      const up = Math.floor(((y + H / 2) / H) * 8 + 1e-4);
      return (turn + up * 2) % 4 < 2 ? body : roof;
    }),
    p: [0, base + H / 2, 0],
  });
  // The slide: a trough winding down from under the roof to the foot, wider as it comes down.
  const turns = 1.75;
  const steps = 34;
  for (let i = 0; i < steps; i++) {
    const f = (i + 0.5) / steps;
    const a = hand * (f * turns * Math.PI * 2) + (left ? 0.6 : 2.5);
    const y = base + H * (0.88 - f * 0.8);
    const tower_r = r1 + (r0 - r1) * (1 - (y - base) / H);
    const w = 0.13 + f * 0.05;
    const r = tower_r + w / 2 - 0.01;
    const len = ((turns * Math.PI * 2) / steps) * (r + w / 2) + 0.02;
    parts.push({ g: box(len, 0.02, w), p: [Math.cos(a) * r, y, Math.sin(a) * r], r: [0, -a + Math.PI / 2, 0], c: tint(BUTTER, i, 0.04) });
    // Its outer lip.
    parts.push({ g: box(len, 0.06, 0.02), p: [Math.cos(a) * (r + w / 2), y + 0.03, Math.sin(a) * (r + w / 2)], r: [0, -a + Math.PI / 2, 0], c: TEAL });
  }
  // The mat at the foot of the slide.
  {
    const a = hand * (turns * Math.PI * 2) + (left ? 0.6 : 2.5);
    parts.push({ g: box(0.2, 0.02, 0.16), p: [Math.cos(a) * 0.3, WH + 0.075, Math.sin(a) * 0.3], r: [0, -a + Math.PI / 2, 0], c: CORAL });
  }
  // The lookout, its roof, a gold ball and a pennant.
  const top = base + H;
  parts.push({ g: cyl(0.2, 0.2, 0.035, 16), p: [0, top, 0], c: WHITE });
  parts.push({ g: hoop(0.2, 0.014, 20, 5), p: [0, top + 0.07, 0], c: WHITE });
  parts.push({ g: cone(0.2, 0.2, 12), p: [0, top + 0.2, 0], c: TEAL });
  parts.push({ g: ball(0.035, 8, 6), p: [0, top + 0.31, 0], c: BUTTER });
  parts.push(rod([0, top + 0.3, 0], [0, top + 0.52, 0], 0.008, WHITE, 0.008, 4));
  parts.push({ g: tri([0, top + 0.52, 0], [0, top + 0.42, 0], [hand * 0.2, top + 0.44, 0.1]), c: CORAL });
  return parts;
}

function Skelter({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const body = theme.tower.body;
  const roof = theme.tower.roof;
  const geo = useBuilt(() => fuse(skelterParts(body, roof, left)), [body, roof, left]);
  return <Fused geo={geo} rough={0.65} />;
}

/* ── the ice-cream kiosk ──────────────────────────────────────────── */

/**
 * The ice-cream kiosk, on each of the retreat's two posts: its striped
 * roof seen from straight above, small and flat, because these two are
 * the things nearest the camera. A giant cornet lies flat on the left
 * one, the sign every seaside kiosk has, and an ice lolly on the right:
 * each drawn side-on, as a picture of itself, on a plain roof.
 */
export function IceCreamKiosk({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <Kiosk theme={theme} left={left} />}</group>;
}

const KIOSK_IN = 0.46;
/** Forward of the post, toward the player: clear of the near corner's cap, which hid half of it. */
const KIOSK_FORE = 0.36;
const KIOSK_SIZE = 0.8;

function Kiosk({ theme, left }: { theme: ArenaTheme; left: boolean }) {
  const a = left ? theme.retreat.canopy : TEAL;
  const geo = useBuilt(() => {
    // The roof: a plain cream board in a painted frame, so that the sign on it is the only thing to read.
    const parts: Part[] = [
      { g: box(0.8, 0.04, 0.8), p: [0, 0.02, 0], c: a },
      { g: box(0.66, 0.045, 0.66), p: [0, 0.022, 0], c: '#fbf5e6' },
    ];
    if (left) {
      // An ice-cream cornet lying flat across the roof, as it is drawn on every kiosk: a wafer cone
      // with its criss-cross scored on, a pink scoop and a cream one, and a chocolate flake.
      const wafer = cone(0.15, 0.36, 14);
      wafer.rotateZ(Math.PI / 2);
      wafer.scale(1, 0.4, 1);
      parts.push({ g: wafer, p: [-0.12, 0.07, 0], r: [0, 0.6, 0], c: '#d99f52' });
      for (const k of [0, 1, 2]) parts.push({ g: box(0.02, 0.01, 0.26 - k * 0.075), p: [-0.035 - k * 0.075, 0.1, 0.024 + k * 0.05], r: [0, 0.6, 0], c: '#b9803c' });
      parts.push({ g: ball(0.16, 14, 9), p: [0.09, 0.09, -0.14], s: [1, 0.5, 1], c: PINK });
      parts.push({ g: ball(0.125, 12, 8), p: [0.215, 0.1, -0.225], s: [1, 0.55, 1], c: '#fffdf4' });
      parts.push(rod([0.13, 0.13, -0.26], [0.17, 0.15, -0.36], 0.024, '#7a4a30', 0.024, 6));
    } else {
      // An ice lolly lying flat across the roof: coral at the top with a bite out of the corner, cream
      // below, on a wooden stick.
      parts.push({ g: box(0.25, 0.08, 0.25), p: [0.12, 0.09, -0.05], r: [0, 0.4, 0], c: CORAL });
      parts.push({ g: box(0.17, 0.08, 0.25), p: [-0.073, 0.09, 0.032], r: [0, 0.4, 0], c: '#fffdf4' });
      parts.push({ g: ball(0.07, 10, 7), p: [0.27, 0.1, -0.2], s: [1, 0.7, 1], c: '#fbf5e6' });
      parts.push({ g: box(0.19, 0.03, 0.06), p: [-0.24, 0.08, 0.103], r: [0, 0.4, 0], c: '#d9b98a' });
    }
    const roof = fuse(parts);
    // The retreat's posts stand at the very edge of what a phone shows, and anything lifted this high is
    // pushed further out still. So the roof is small, and is carried on a bracket in toward the board.
    const dx = left ? KIOSK_IN : -KIOSK_IN;
    roof.scale(KIOSK_SIZE, KIOSK_SIZE, KIOSK_SIZE);
    roof.translate(dx, 1.32, KIOSK_FORE);
    return fuse([{ g: roof }, rod([0, 1.2, 0], [dx, 1.32, KIOSK_FORE], 0.03, WHITE, 0.03, 6), { g: ball(0.08, 10, 8), p: [0, 1.43, 0], c: BUTTER }]);
  }, [a, left]);
  return <Fused geo={geo} rough={0.7} />;
}

/* ── what stands round the board ──────────────────────────────────── */

/**
 * A bunch of balloons tied to a painted weight: five of them on long
 * strings, nodding together in the breeze. The plan's "balloons
 * (already a prop)" is one red ball on a stick; a fair sells them by
 * the bunch.
 */
export function BalloonBunch({ seed }: { seed: number }) {
  const body = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.1, 0.12, 0.1, 10), p: [0, GROUND + 0.05, 0], c: IRON },
      { g: ball(0.05, 8, 6), p: [0, GROUND + 0.12, 0], c: BUTTER },
    ];
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + jit(seed, i) * 0.8;
      const d = i === 0 ? 0 : 0.2 + jit(seed, i + 9) * 0.06;
      const at: V3 = [Math.cos(a) * d, 1.42 + (i === 0 ? 0.16 : jit(seed, i + 20) * 0.12), Math.sin(a) * d];
      const g = new THREE.SphereGeometry(0.17, 12, 9);
      g.scale(1, 1.14, 1);
      parts.push({ g, p: at, c: PARTY[(i + Math.floor(jit(seed, 40) * 6)) % 5] });
      parts.push({ g: cone(0.03, 0.04, 6), p: [at[0], at[1] - 0.2, at[2]], c: PARTY[(i + Math.floor(jit(seed, 40) * 6)) % 5] });
      parts.push(rod([0, GROUND + 0.12, 0], [at[0], at[1] - 0.2, at[2]], 0.005, '#f4efe2', 0.005, 4));
    }
    return fuse(parts);
  }, [seed]);
  const tick = useMemo(
    () => (t: number) => {
      const g = body.current;
      if (!g) return;
      const ph = jit(seed, 1) * 6.283;
      g.rotation.set(0.05 * Math.sin(t * 0.8 + ph), 0, 0.06 * Math.sin(t * 0.6 + ph * 1.7));
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={body}>
      <mesh geometry={geo}>
        <meshStandardMaterial vertexColors roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/**
 * A pier lamp: an iron post with a white globe under a gilt cap, and a
 * ring of iron scrollwork below it. Thin and plain, because the walkers
 * pass right beside it: the first build hung a basket of flowers either
 * side, and from overhead fourteen blooms a lamp were confetti that the
 * walkers were lost in.
 */
export function PierLamp({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: cyl(0.07, 0.09, 0.1, 10), p: [0, GROUND + 0.05, 0], c: IRON },
      { g: cyl(0.03, 0.04, 1.36, 8), p: [0, GROUND + 0.68, 0], c: IRON },
      { g: hoop(0.17, 0.014, 20, 5), p: [0, 1.22, 0], c: IRON },
      { g: ball(0.15, 12, 9), p: [0, 1.38, 0], c: '#fffaf0' },
      { g: cyl(0.05, 0.07, 0.05, 8), p: [0, 1.25, 0], c: IRON },
      { g: cyl(0.03, 0.06, 0.05, 8), p: [0, 1.535, 0], c: BUTTER },
    ];
    void seed;
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.6} />;
}

/** One deckchair facing +z: a folding wooden frame and a striped canvas sling. */
function deckchairParts(stripe: string, turn: number, at: V3): Part[] {
  const local: Part[] = [];
  // The sling, from the front rail up to the top of the back: strips of two colours, sagging in the middle.
  const n = 5;
  const w = 0.36;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n);
    for (let k = 0; k < 4; k++) {
      const f0 = k / 4;
      const f1 = (k + 1) / 4;
      const pt = (f: number): V3 => [x, 0.14 + f * 0.36 - Math.sin(f * Math.PI) * 0.05, 0.26 - f * 0.5];
      const [a, b] = [pt(f0), pt(f1)];
      const len = Math.hypot(b[1] - a[1], b[2] - a[2]);
      local.push({ g: box(w / n + 0.002, 0.012, len + 0.004), p: [x, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [Math.atan2(b[1] - a[1], -(b[2] - a[2])), 0, 0], c: i % 2 === 0 ? stripe : '#fbf5e6' });
    }
  }
  // The frame: two long back rails, two legs crossing them, a rail at the front and one at the top.
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.02);
    local.push(rod([x, 0.02, 0.33], [x, 0.54, -0.27], 0.016, '#c79a62', 0.016, 5));
    local.push(rod([x, 0.02, -0.22], [x, 0.3, 0.22], 0.016, '#b98a54', 0.016, 5));
  }
  local.push(rod([-w / 2 - 0.02, 0.14, 0.26], [w / 2 + 0.02, 0.14, 0.26], 0.016, '#c79a62', 0.016, 5));
  local.push(rod([-w / 2 - 0.02, 0.5, -0.24], [w / 2 + 0.02, 0.5, -0.24], 0.016, '#c79a62', 0.016, 5));
  const g = fuse(local);
  g.rotateY(turn);
  g.translate(at[0], at[1], at[2]);
  return [{ g }];
}

/**
 * Two deckchairs set out side by side, turned a little toward each
 * other, a bucket and spade between them and a folded newspaper on one.
 */
export function Deckchairs({ color = CORAL, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      ...deckchairParts(color, 0.22, [-0.27, GROUND, 0]),
      ...deckchairParts(jit(seed, 2) > 0.5 ? TEAL : SKY, -0.18, [0.27, GROUND, 0.03]),
      // The bucket, and the spade stuck in the sand in it.
      { g: cyl(0.065, 0.05, 0.1, 10), p: [0, GROUND + 0.05, 0.3], c: BUTTER },
      rod([0.01, GROUND + 0.08, 0.3], [0.05, GROUND + 0.28, 0.27], 0.01, CORAL, 0.01, 5),
      { g: box(0.05, 0.02, 0.05), p: [0.055, GROUND + 0.3, 0.268], c: CORAL },
      // The newspaper.
      { g: box(0.14, 0.012, 0.1), p: [-0.25, GROUND + 0.22, 0.12], r: [0.5, 0.3, 0], c: '#f4f0e4' },
    ];
    return fuse(parts);
  }, [color, seed]);
  return <Fused geo={geo} rough={0.85} />;
}

/**
 * The candyfloss stall: a painted barrow under a striped awning, a big
 * stick of pink candyfloss lying on the roof for a sign, and a rack of
 * finished ones standing beside it in pink and pale blue.
 */
export function FlossStall({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      // The barrow: a cream body with a coral panel, two wheels, the drum the floss is spun in.
      { g: box(0.74, 0.34, 0.42), p: [0, GROUND + 0.3, 0], c: CREAM },
      { g: box(0.6, 0.18, 0.43), p: [0, GROUND + 0.3, 0], c: CORAL },
      { g: box(0.8, 0.03, 0.5), p: [0, GROUND + 0.485, 0], c: WHITE },
      { g: cyl(0.14, 0.14, 0.06, 14), p: [-0.14, GROUND + 0.53, 0.02], c: '#cfd6da' },
      { g: ball(0.1, 10, 7), p: [-0.14, GROUND + 0.58, 0.02], s: [1, 0.6, 1], c: PINK },
    ];
    for (const s of [-1, 1]) {
      const wheel = cyl(0.13, 0.13, 0.04, 14);
      wheel.rotateZ(Math.PI / 2);
      parts.push({ g: wheel, p: [s * 0.4, GROUND + 0.13, 0.05], c: IRON });
    }
    // Four posts and the awning: pink and cream stripes, a scalloped edge to the front.
    for (const [x, z] of [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]] as const) parts.push(rod([x, GROUND + 0.48, z], [x, 1.0, z * 1.1], 0.014, WHITE, 0.014, 5));
    const roof = fuse(stripes(0.96, 0.66, 8, PINK, '#fbf5e6', 0, 0.03));
    roof.rotateX(0.14);
    roof.translate(0, 1.02, 0);
    parts.push({ g: roof });
    for (let i = 0; i < 8; i++) parts.push({ g: cyl(0.06, 0.06, 0.02, 10), p: [-0.42 + i * 0.12, 0.975, 0.335], c: i % 2 === 0 ? PINK : '#fbf5e6' });
    // The sign on the roof: a giant stick of candyfloss, lying down.
    const puff = (x: number, y: number, z: number, r: number, c: string) => {
      for (let i = 0; i < 4; i++) {
        parts.push({ g: ball(r * (0.72 + jit(seed + x * 9, i) * 0.2), 9, 7), p: [x + (jit(seed + z, i) - 0.5) * r * 0.9, y + (jit(seed, i + 3) - 0.5) * r * 0.3, z + (jit(seed + x, i + 6) - 0.5) * r * 0.9], c: tint(c, i + x * 7, 0.04) });
      }
    };
    puff(0.14, 1.16, -0.05, 0.17, PINK);
    const stick = cone(0.035, 0.34, 8);
    stick.rotateZ(-Math.PI / 2);
    parts.push({ g: stick, p: [-0.16, 1.1, -0.02], c: '#fbf5e6' });
    // The rack beside the barrow: three on their sticks.
    parts.push({ g: box(0.5, 0.06, 0.12), p: [0.05, GROUND + 0.03, 0.5], c: TIMBER });
    [[-0.12, PINK], [0.05, SKY], [0.22, PINK]].forEach(([x, c], i) => {
      parts.push(rod([x as number, GROUND + 0.04, 0.5], [x as number, GROUND + 0.36, 0.5], 0.008, '#fbf5e6', 0.008, 4));
      puff(x as number, GROUND + 0.44 + i * 0.01, 0.5, 0.085, c as string);
    });
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.8} />;
}

/**
 * A rowing boat riding at its mooring: a painted hull with a pointed
 * bow, pale boards inside, two thwarts, and its oars shipped across
 * them. It lifts and settles with the water.
 */
export function RowBoat({ color = CORAL, seed }: { color?: string; seed: number }) {
  const body = useRef<THREE.Group | null>(null);
  const geo = useBuilt(() => {
    const outline = (half: number, len: number) => {
      const s = new THREE.Shape();
      s.moveTo(-half * 0.72, -len * 0.48);
      s.lineTo(half * 0.72, -len * 0.48);
      s.quadraticCurveTo(half * 1.25, -len * 0.05, half * 0.62, len * 0.28);
      s.quadraticCurveTo(half * 0.3, len * 0.46, 0, len * 0.52);
      s.quadraticCurveTo(-half * 0.3, len * 0.46, -half * 0.62, len * 0.28);
      s.quadraticCurveTo(-half * 1.25, -len * 0.05, -half * 0.72, -len * 0.48);
      return s;
    };
    const solid = (half: number, len: number, depth: number) => {
      const g = new THREE.ExtrudeGeometry(outline(half, len), { depth, bevelEnabled: false, curveSegments: 8 });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    const parts: Part[] = [
      { g: solid(0.24, 0.98, 0.17), p: [0, -0.05, 0], c: color },
      { g: solid(0.255, 1.0, 0.025), p: [0, 0.12, 0], c: WHITE },
      { g: solid(0.2, 0.9, 0.02), p: [0, 0.125, 0], c: '#d9bc8c' },
      { g: box(0.44, 0.03, 0.1), p: [0, 0.16, 0.08], c: '#c39a62' },
      { g: box(0.4, 0.03, 0.1), p: [0, 0.16, -0.26], c: '#c39a62' },
      rod([-0.34, 0.2, 0.34], [0.12, 0.19, -0.42], 0.014, '#e9dcc0', 0.014, 5),
      { g: box(0.07, 0.012, 0.2), p: [0.15, 0.19, -0.47], r: [0, -0.55, 0], c: color },
      rod([0.34, 0.2, 0.3], [-0.1, 0.19, -0.4], 0.014, '#e9dcc0', 0.014, 5),
      { g: box(0.07, 0.012, 0.2), p: [-0.13, 0.19, -0.45], r: [0, 0.55, 0], c: color },
    ];
    const g = fuse(parts);
    g.rotateY(jit(seed, 1) * 6.283);
    return g;
  }, [color, seed]);
  const tick = useMemo(
    () => (t: number) => {
      const g = body.current;
      if (!g) return;
      const ph = jit(seed, 2) * 6.283;
      g.position.y = GROUND + 0.03 + 0.025 * Math.sin(t * 0.9 + ph);
      g.rotation.set(0.06 * Math.sin(t * 0.7 + ph), 0.1 * Math.sin(t * 0.21 + ph), 0.07 * Math.sin(t * 0.55 + ph * 1.7));
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={body}>
      <Fused geo={geo} rough={0.6} />
    </group>
  );
}
