import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import {
  CAR, CARS, GANTRY, gridLane, gridX, jit, LAMPS, lampsAt, lampsGlow, lampsGo, MARSHAL, RACE, raceWinner, SHOW, showNow, TOWER_DECK, TRACK, trackAt,
} from './speedwayPlace';
import type { ArenaTheme } from './themeData';

/*
  The Speedway's own pieces (coin shop, built 14 Dec 2026): the crash
  barrier round the tray with a row of tires laid flat along its top,
  the ribbon of track that runs all the way round outside it, the start
  lights on a gantry over the front straight and the marshal's stand
  beside them, the timing tower on one far corner, the spare
  wheel on each of the retreat's posts, and what stands on the grass:
  benches full of people, the winners' steps, heaps of tires, cones and
  flags. The cars and the marshal are the life's (speedwayLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a tire is a ring, a wheel is a ring with a rim in it, a
  crowd is rows of heads, a cone is a dot on a square foot.

  Everything that stands still is fused into one geometry per piece
  with its colours on the vertices, so a piece is one draw call; the
  tires along the wall are one instanced mesh. Placed from a hash of
  where it stands, never Math.random, so the board is the same every
  round.

  Colours: paint white, tire black, a coral that is paler and duller
  than the Red and Orange faces, a teal well away from the Green face, a
  navy far darker than the Blue face and a butter yellow duller than the
  Yellow one. No lettering, no numbers and no badges anywhere.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
const GROUND = -0.12;

export const WHITE = '#f4f1e6';
export const CORAL = '#e2725b';
export const TEAL = '#2f9c95';
export const NAVY = '#27375e';
export const BUTTER = '#f2c94c';
export const RUBBER = '#2d323c';
export const STEEL = '#b9c0c9';
export const TARMAC = '#7b838f';
export const GOLD = '#d9b04a';
/** The top of the barrier: a mid grey, so that a white tire lying on it is as plain as a black one. */
const CAP = '#959ba5';

const tmpColor = new THREE.Color();
/** A colour a shade lighter or darker, by a hash: no two panels are painted quite alike. */
export function tone(hex: string, seed: number, spread = 0.06): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}

function Fused({ geo, rough = 0.75 }: { geo: THREE.BufferGeometry; rough?: number }) {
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

/** A flat board lying face up, `nx` by `nz` squares, every other one `a` and the rest `b`. */
export function chequer(w: number, d: number, nx: number, nz: number, a: string, b: string): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d, nx, nz);
  g.rotateX(-Math.PI / 2);
  return paintByFace(g, (x, _y, z) => ((Math.floor((x + w / 2) / (w / nx) + 1e-4) + Math.floor((z + d / 2) / (d / nz) + 1e-4)) % 2 === 0 ? a : b));
}

/** A traffic cone standing on the origin: a square foot, the cone, a white band round it. `h` is how tall. */
export function coneParts(h: number, at: V3 = [0, 0, 0], lean: V3 = [0, 0, 0]): Part[] {
  const g = fuse([
    { g: box(h * 0.72, h * 0.07, h * 0.72), p: [0, h * 0.035, 0], c: CORAL },
    { g: cyl(h * 0.06, h * 0.29, h * 0.95, 12), p: [0, h * 0.53, 0], c: CORAL },
    { g: cyl(h * 0.155, h * 0.215, h * 0.24, 12), p: [0, h * 0.5, 0], c: WHITE },
  ]);
  return [{ g, p: at, r: lean }];
}

/** A tire lying flat on the origin's level, its tread round the outside and a paler side wall. */
export function tire(r: number, tube: number, hue = RUBBER): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 8, 20);
  g.rotateX(Math.PI / 2);
  const dark = hue === RUBBER;
  tmpColor.set(hue);
  const side = `#${tmpColor.clone().lerp(new THREE.Color(dark ? '#6a7282' : '#9aa0a8'), dark ? 0.3 : 0.12).getHexString()}`;
  return paintByFace(g, (x, y, z) => (y > tube * 0.45 && Math.abs(Math.hypot(x, z) - r) < tube * 0.6 ? side : hue));
}

/* ── the crash barrier ────────────────────────────────────────────── */

/**
 * The four walls, along the middle of the wall top. The long walls own
 * the corners; the short ones fill between the long walls' inner faces.
 * `n` points out of the tray, `t` along the wall.
 */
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

const RUNS: Run[] = [
  { id: 0, ax: -CX, az: -OUT_Z, tx: 0, tz: 1, nx: -1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 1, ax: CX, az: -OUT_Z, tx: 0, tz: 1, nx: 1, nz: 0, len: OUT_Z * 2, long: true },
  { id: 2, ax: -halfW, az: -CZ, tx: 1, tz: 0, nx: 0, nz: -1, len: innerWidth, long: false },
  { id: 3, ax: -halfW, az: CZ, tx: 1, tz: 0, nx: 0, nz: 1, len: innerWidth, long: false },
];

const on = (run: Run, s: number, o: number, y: number): V3 => [run.ax + run.tx * s + run.nx * o, y, run.az + run.tz * s + run.nz * o];

/** How many panels of barrier a long wall and a short wall are made of. */
const SECTIONS_LONG = 12;
const SECTIONS_SHORT = 6;
/** What the panels are painted, by turns: every other one white. */
const PANELS = [CORAL, WHITE, TEAL, WHITE, NAVY, WHITE, BUTTER, WHITE];

/**
 * The barrier: a white concrete wall in panels. On both faces every
 * panel is painted (coral, teal, navy and butter by turns with a white
 * one between each) above a grey skirting, a white stripe across it,
 * and a steel guard rail bolted along the top of the face with a post
 * at every joint. The top is a pale cap with a white line along each
 * edge, and the tires lie on that (tireSpots).
 *
 * The boards on the inner faces stand under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function barrierParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = Math.atan2(-run.tz, run.tx);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const n = run.long ? SECTIONS_LONG : SECTIONS_SHORT;
    const pl = (to - from) / n;
    for (let k = 0; k < n; k++) {
      const q = run.id * 100 + k * 7.3;
      const s0 = from + k * pl;
      const mid = s0 + pl / 2;
      const paint = PANELS[(k + run.id * 3) % PANELS.length];
      // The cap, and a white line along each edge of it.
      parts.push({ g: box(pl - 0.03, 0.05, T + 0.008), p: on(run, mid, 0, WH + 0.025), r: [0, yaw, 0], c: tone(CAP, q, 0.03) });
      for (const o of [-1, 1]) parts.push({ g: box(pl - 0.03, 0.02, 0.05), p: on(run, mid, o * (T / 2 - 0.021), WH + 0.056), r: [0, yaw, 0], c: WHITE });
      // The joint between one panel and the next: a dark line across the cap.
      if (k > 0) parts.push({ g: box(0.03, 0.052, T + 0.01), p: on(run, s0, 0, WH + 0.025), r: [0, yaw, 0], c: '#737984' });
      for (const face of [-1, 1]) {
        const o = face * (T / 2 + 0.002);
        // The painted panel, its skirting, and the stripe across it.
        parts.push({ g: box(pl - 0.012, WH - 0.02, 0.008), p: on(run, mid, o, WH / 2), r: [0, yaw, 0], c: tone(paint, q + face * 11, 0.04) });
        parts.push({ g: box(pl - 0.012, 0.2, 0.011), p: on(run, mid, o, 0.11), r: [0, yaw, 0], c: tone('#8f949c', q + face * 13, 0.05) });
        parts.push({ g: box(pl - 0.012, 0.09, 0.011), p: on(run, mid, o, 0.56), r: [0, yaw, 0], c: paint === WHITE ? tone(CORAL, q, 0.04) : WHITE });
        // The guard rail: two steel ribs along the top of the face.
        parts.push({ g: box(pl + 0.002, 0.12, 0.014), p: on(run, mid, o, 1.02), r: [0, yaw, 0], c: tone(STEEL, q + face * 17, 0.05) });
        parts.push({ g: box(pl + 0.002, 0.12, 0.014), p: on(run, mid, o, 1.2), r: [0, yaw, 0], c: tone(STEEL, q + face * 19, 0.05) });
        parts.push({ g: box(pl + 0.002, 0.03, 0.01), p: on(run, mid, o, 1.11), r: [0, yaw, 0], c: '#7f8791' });
        // Its post, at the joint.
        if (k > 0) parts.push({ g: box(0.07, 0.5, 0.016), p: on(run, s0, o, 1.1), r: [0, yaw, 0], c: '#8a919b' });
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). Their tops are painted in chequers: flat,
  // because these are right under the camera.
  for (const side of [-1, 1]) {
    const top = WH + 0.25;
    // On the post, which stands on the tray's outer corner (ThemedArena.tsx), not on the middle of the wall
    // top: there they hung off the post's inner corner, over the end of the tire wall.
    const px = side * (halfW + wallThickness);
    parts.push({ g: box(0.66, 0.02, 0.66), p: [px, top + 0.01, OUT_Z], c: NAVY });
    parts.push({ g: chequer(0.56, 0.56, 4, 4, WHITE, NAVY), p: [px, top + 0.024, OUT_Z] });
  }
  // Bunting along the outside of the near wall, from corner post to corner post: a sagging string and a
  // little flag every hand's width, blown out toward the player so that each is a triangle from overhead.
  {
    const z = OUT_Z + 0.07;
    const sag = (x: number) => WH + 0.16 - 0.24 * (1 - (x / 2.3) * (x / 2.3));
    const pts = [-2.3, -1.5, -0.75, 0, 0.75, 1.5, 2.3];
    for (let i = 0; i + 1 < pts.length; i++) parts.push(rod([pts[i], sag(pts[i]), z], [pts[i + 1], sag(pts[i + 1]), z], 0.007, '#dcd8c8', 0.007, 4));
    const hues = [CORAL, WHITE, TEAL, BUTTER, WHITE, NAVY];
    for (let i = 0; i < 17; i++) {
      const x = -2.16 + i * 0.27 + (jit(i, 31) - 0.5) * 0.05;
      const s = new THREE.Shape();
      s.moveTo(-0.085, 0);
      s.lineTo(0.085, 0);
      s.lineTo(0, -0.21);
      const g = new THREE.ShapeGeometry(s);
      g.rotateX(-(0.85 + jit(i, 32) * 0.4));
      g.rotateY((jit(i, 33) - 0.5) * 0.5);
      parts.push({ g, p: [x, sag(x) - 0.004, z], c: hues[i % hues.length] });
    }
  }
  return parts;
}

/** How big a tire on the wall is: the ring's radius and how thick the rubber is. */
export const WALL_TIRE = { r: 0.143, tube: 0.066 } as const;

/**
 * Where the tires lie along the top of the wall, all the way round, and
 * what each is painted: black rubber, with every fourth one coral and
 * every fourth white the way a tire barrier is painted. They stop short
 * of the corners, where the corner pieces and the near posts stand.
 */
export function tireSpots(): { p: V3; c: string; turn: number }[] {
  const out: { p: V3; c: string; turn: number }[] = [];
  const T = wallThickness;
  const hues = [RUBBER, CORAL, RUBBER, WHITE];
  for (const run of RUNS) {
    const from = run.long ? T + 0.14 : 0.1;
    const to = run.len - from;
    const n = Math.round((to - from) / 0.4);
    for (let k = 0; k < n; k++) {
      const s = from + ((k + 0.5) / n) * (to - from);
      const q = run.id * 50 + k;
      out.push({ p: on(run, s, (jit(q, 1) - 0.5) * 0.02, WH + 0.05 + WALL_TIRE.tube), c: hues[(k + run.id) % hues.length], turn: jit(q, 2) * 6 });
    }
  }
  return out;
}

/* ── the track outside ────────────────────────────────────────────── */

/**
 * The ribbon of track round the tray, flat on the grass: pale tarmac, a
 * white line along its inner edge, and a kerb of coral and white blocks
 * along its outer edge all the way round. On the front straight, where
 * it passes under the player's nose, a chequered line is painted
 * across it with the four grid boxes behind, each the size of a car,
 * in two staggered columns (speedwayPlace.ts, gridX and gridLane).
 */
export function trackGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const hue: number[] = [];
  const c = new THREE.Color();
  /** One triangle lying flat at height `y`, wound so that it faces up whichever way round it was given. */
  const tri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, y: number) => {
    const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (up >= 0) pos.push(ax, y, az, bx, y, bz, cx, y, cz);
    else pos.push(ax, y, az, cx, y, cz, bx, y, bz);
    for (let i = 0; i < 3; i++) hue.push(c.r, c.g, c.b);
  };
  const quad = (x0: number, z0: number, x1: number, z1: number, x2: number, z2: number, x3: number, z3: number, y: number, color: string) => {
    c.set(color);
    tri(x0, z0, x1, z1, x2, z2, y);
    tri(x0, z0, x2, z2, x3, z3, y);
  };
  const N = 328;
  const a0 = new THREE.Vector3();
  const a1 = new THREE.Vector3();
  const b0 = new THREE.Vector3();
  const b1 = new THREE.Vector3();
  const band = (from: number, to: number, y: number, color: (i: number) => string) => {
    for (let i = 0; i < N; i++) {
      trackAt(i / N, a0, from);
      trackAt(i / N, a1, to);
      trackAt((i + 1) / N, b0, from);
      trackAt((i + 1) / N, b1, to);
      quad(a0.x, a0.z, a1.x, a1.z, b1.x, b1.z, b0.x, b0.z, y, color(i));
    }
  };
  const hw = TRACK.halfWidth;
  const y = GROUND + 0.012;
  band(-hw, hw, y, () => TARMAC);
  band(-hw, -hw + 0.035, y + 0.004, () => WHITE);
  band(hw - 0.03, hw, y + 0.004, () => '#5f6772');
  band(hw, hw + TRACK.kerb, y + 0.006, (i) => (Math.floor(i / 2) % 2 === 0 ? CORAL : WHITE));

  // The chequered line across the front straight: the start and the finish (the cars come from -x).
  const z0 = TRACK.zNear - hw + 0.035;
  const z1 = TRACK.zNear + hw - 0.03;
  const rows = 6;
  const sq = (z1 - z0) / rows;
  const sx = RACE.lineWidth / 2;
  for (let col = 0; col < 2; col++) {
    for (let row = 0; row < rows; row++) {
      const x = RACE.lineX + col * sx;
      const z = z0 + row * sq;
      quad(x, z, x + sx, z, x + sx, z + sq, x, z + sq, y + 0.006, (col + row) % 2 === 0 ? WHITE : '#3a4150');
    }
  }
  // The grid behind it: a box for each car, the size of a car, in two staggered columns. Each is a bar
  // across at the nose and a short line down each side, open at the back.
  const mark = (xa: number, za: number, xb: number, zb: number) => quad(xa, za, xb, za, xb, zb, xa, zb, y + 0.006, WHITE);
  for (let k = 0; k < CARS.length; k++) {
    const nose = gridX(k) + CAR.length / 2 + 0.03;
    const zc = TRACK.zNear + gridLane(k);
    const side = CAR.width / 2 + 0.028;
    mark(nose, zc - side, nose + 0.03, zc + side);
    mark(nose - 0.3, zc - side, nose, zc - side + 0.022);
    mark(nose - 0.3, zc + side - 0.022, nose, zc + side);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hue), 3));
  const normal = new Float32Array(pos.length);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return g;
}

/**
 * What lies on the grass beyond the kerb: daisies, in drifts. Flat, a
 * finger above the turf, and only where a phone shows grass.
 */
export function grassParts(): Part[] {
  const parts: Part[] = [];
  const drifts: [number, number][] = [
    [-4.05, -3.4], [-3.95, -1.3], [4.1, -3.1], [4.0, -5.2], [-4.15, -5.4], [-2.2, -8.35], [2.3, -8.4], [0.1, -8.5], [-1.3, 7.35], [1.6, 7.4],
    [0.3, 7.2], [-2.5, 7.3], [2.7, 7.2], [-4.2, -7.6], [4.25, -7.7],
  ];
  drifts.forEach(([cx, cz], k) => {
    const count = 5 + Math.floor(jit(k, 1) * 5);
    for (let i = 0; i < count; i++) {
      const a = jit(k, i + 2) * Math.PI * 2;
      const d = Math.sqrt(jit(k, i + 40)) * 0.34;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d * 0.8;
      const size = 0.05 + jit(k, i + 22) * 0.02;
      parts.push({ g: cyl(size, size, 0.004, 7), p: [x, GROUND + 0.012, z], c: jit(k, i + 60) > 0.25 ? '#f8f6ee' : '#f6e7a8' });
      parts.push({ g: cyl(size * 0.4, size * 0.4, 0.005, 6), p: [x, GROUND + 0.015, z], c: '#e9bd4a' });
    }
  });
  return parts;
}

/**
 * The barrier, the track round it, the start gantry and the marshal's
 * stand, and the tires along the wall's top. All that stands still is
 * one geometry; the tires are one instanced mesh, each tinted its own
 * colour, and the gantry's five lamps another.
 */
export function TireBarrier() {
  const geo = useBuilt(() => fuse([...barrierParts(), ...grassParts(), ...gantryParts(), { g: trackGeometry() }]));
  const spots = useMemo(() => tireSpots(), []);
  const tireGeo = useBuilt(() => {
    const g = new THREE.TorusGeometry(WALL_TIRE.r, WALL_TIRE.tube, 8, 18);
    g.rotateX(Math.PI / 2);
    // White, to be tinted: the side wall is left a little paler than the tread.
    return paintByFace(g, (x, y2, z) => (y2 > WALL_TIRE.tube * 0.4 && Math.abs(Math.hypot(x, z) - WALL_TIRE.r) < WALL_TIRE.tube * 0.62 ? '#ffffff' : '#c8c8c8'));
  });
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    const tint = new THREE.Color();
    spots.forEach((spot, i) => {
      mesh.setMatrixAt(i, m.compose(p.set(spot.p[0], spot.p[1], spot.p[2]), q.setFromEuler(e.set(0, spot.turn, 0)), s));
      // Black rubber is not black: it is lifted so that the ring reads on the pale cap in the sun.
      mesh.setColorAt(i, tint.set(spot.c === RUBBER ? '#454b57' : spot.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [spots]);
  return (
    <group>
      <Fused geo={geo} rough={0.8} />
      <instancedMesh ref={ref} args={[tireGeo, undefined, spots.length]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </instancedMesh>
      <StartLamps />
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the barrier itself, painted as the rest of it is, with a navy cap. Its top is at WH + 0.05. */
function cornerBlock(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: WHITE },
    { g: box(0.635, 0.2, 0.635), p: [0, 0.11, 0], c: '#8f949c' },
    { g: box(0.635, 0.12, 0.635), p: [0, 1.02, 0], c: STEEL },
    { g: box(0.635, 0.12, 0.635), p: [0, 1.2, 0], c: STEEL },
    { g: box(0.66, 0.05, 0.66), p: [0, WH + 0.025, 0], c: NAVY },
  ];
}

const LAMP_RED = new THREE.Color('#ff5647');
const LAMP_GO = new THREE.Color('#7df29b');
const LAMP_OFF = new THREE.Color('#473f3a');
/** What the lamps glow for each car when it has won: its body colour and its stripe. */
const LAMP_BODY = CARS.map((car) => new THREE.Color(car.body));
const LAMP_TRIM = CARS.map((car) => new THREE.Color(car.trim));

/**
 * The start gantry and the marshal's stand, as pieces to be fused into
 * the barrier's one geometry (speedwayPlace.ts, GANTRY and MARSHAL).
 *
 * The gantry is where the grid is, on the front straight just beyond
 * the line (David, 15 Dec 2026: "the start lights should be there, not
 * at the top left"): a short pylon on top of the near wall and a dark
 * bar reaching from it out over the track, higher than the bunting,
 * with five lamps in a row along its top, facing straight up at the
 * camera. The cars go under it. The stand is a small navy deck on the
 * wall at the line. Both are over the wall or the track, never over
 * the tray.
 */
export function gantryParts(): Part[] {
  const { x, y, zFrom, zTo, w, lampZ, lampGap, lamp } = GANTRY;
  const top = WH + 0.05;
  const len = zTo - zFrom;
  const mid = (zFrom + zTo) / 2;
  const parts: Part[] = [
    // The pylon, standing on the wall, and its foot.
    { g: box(0.17, y - top, 0.17), p: [x, (y + top) / 2, zFrom + 0.1], c: NAVY },
    { g: box(0.3, 0.04, 0.3), p: [x, top + 0.02, zFrom + 0.1], c: WHITE },
    // The bar, a coral lip along one edge of it and a white one along the other.
    { g: box(w, 0.05, len), p: [x, y, mid], c: '#262a34' },
    { g: box(0.03, 0.03, len + 0.02), p: [x + w / 2, y + 0.03, mid], c: CORAL },
    { g: box(0.03, 0.03, len + 0.02), p: [x - w / 2, y + 0.03, mid], c: WHITE },
    { g: box(w + 0.03, 0.03, 0.03), p: [x, y + 0.03, zTo], c: WHITE },
  ];
  // A steel ring round each lamp.
  for (let i = 0; i < LAMPS; i++) parts.push({ g: hoop(lamp + 0.01, 0.011, 14, 5), p: [x, y + 0.032, lampZ + i * lampGap], c: STEEL });
  // The marshal's stand: a navy deck with a white edge, on two feet on the wall top.
  parts.push({ g: box(0.44, 0.03, 0.36), p: [MARSHAL.x, MARSHAL.y - 0.045, MARSHAL.z], c: WHITE });
  parts.push({ g: box(0.4, 0.03, 0.32), p: [MARSHAL.x, MARSHAL.y - 0.015, MARSHAL.z], c: NAVY });
  for (const dx of [-0.15, 0.15]) parts.push({ g: box(0.06, MARSHAL.y - 0.06 - top, 0.06), p: [MARSHAL.x + dx, (MARSHAL.y - 0.06 + top) / 2, MARSHAL.z - 0.08], c: STEEL });
  return parts;
}

/**
 * The gantry's five lamps: one instanced mesh, each lamp given its
 * colour on the scenery tick from the second of the show
 * (speedwayPlace.ts: lampsAt, lampsGo, lampsGlow). Dark; then red one
 * at a time through the last five seconds before the start; green all
 * together at the moment the cars go; dark through the race; and after
 * the finish the winner's two colours, turn about, for a few seconds.
 */
function StartLamps() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      showNow(t);
      const s = SHOW.s;
      const lit = lampsAt(s);
      const go = lampsGo(s);
      const glow = lampsGlow(s);
      const winner = glow < 0 ? 0 : raceWinner(SHOW.to);
      for (let i = 0; i < LAMPS; i++) {
        mesh.setColorAt(i, go ? LAMP_GO : i < lit ? LAMP_RED : glow < 0 ? LAMP_OFF : (i + glow) % 2 === 0 ? LAMP_BODY[winner] : LAMP_TRIM[winner]);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    [],
  );
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 0.5, 1);
    for (let i = 0; i < LAMPS; i++) mesh.setMatrixAt(i, m.compose(p.set(GANTRY.x, GANTRY.y + 0.035, GANTRY.lampZ + i * GANTRY.lampGap), q, sc));
    mesh.instanceMatrix.needsUpdate = true;
    tick(0);
  }, [tick]);
  useSceneryTick(tick);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, LAMPS]} frustumCulled={false}>
      <sphereGeometry args={[GANTRY.lamp, 10, 8]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

/**
 * The far left corner: the corner of the barrier with a navy locker on
 * it and a short mast flying a pennant. The start lights stood here
 * until 15 Dec 2026; they are on the gantry at the grid now.
 */
function CornerPost() {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      ...cornerBlock(),
      { g: box(0.34, 0.16, 0.34), p: [0, WH + 0.13, 0], c: WHITE },
      { g: box(0.36, 0.03, 0.36), p: [0, WH + 0.225, 0], c: CORAL },
      rod([0, WH + 0.2, 0], [0, WH + 0.95, 0], 0.016, STEEL, 0.013, 6),
      { g: ball(0.032, 8, 6), p: [0, WH + 0.97, 0], c: GOLD },
    ];
    const flag = new THREE.Shape();
    flag.moveTo(0, 0.09);
    flag.lineTo(0, -0.09);
    flag.lineTo(0.3, 0);
    const g = new THREE.ShapeGeometry(flag);
    g.rotateX(-1.1);
    g.rotateY(-2.4);
    parts.push({ g, p: [0, WH + 0.88, 0], c: BUTTER });
    return fuse(parts);
  });
  return <Fused geo={geo} rough={0.7} />;
}

/**
 * The timing tower, on the far right corner: a square white cabin on
 * the corner of the barrier with a band of dark window round it, a
 * coral and white awning over the window that faces the player, and a
 * flat teal roof with a white rail round it. A mast with a wind vane
 * stands at its back corner.
 */
function TimingTower() {
  const geo = useBuilt(() => {
    const base = WH + 0.05;
    const top = TOWER_DECK;
    const h = top - 0.05 - base;
    const parts: Part[] = [
      ...cornerBlock(),
      { g: box(0.52, h, 0.52), p: [0, base + h / 2, 0], c: WHITE },
      { g: box(0.535, h * 0.36, 0.535), p: [0, base + h * 0.6, 0], c: '#2c3442' },
      { g: box(0.54, 0.035, 0.54), p: [0, base + h * 0.4, 0], c: CORAL },
      // The deck, and the rail round it.
      { g: box(0.68, 0.05, 0.68), p: [0, top - 0.025, 0], c: TEAL },
      { g: box(0.58, 0.012, 0.58), p: [0, top + 0.004, 0], c: '#3fb0a8' },
    ];
    for (const s of [-1, 1]) {
      parts.push({ g: box(0.68, 0.03, 0.03), p: [0, top + 0.13, s * 0.325], c: WHITE });
      parts.push({ g: box(0.03, 0.03, 0.68), p: [s * 0.325, top + 0.13, 0], c: WHITE });
      for (const t of [-1, 1]) parts.push({ g: box(0.03, 0.14, 0.03), p: [s * 0.325, top + 0.06, t * 0.325], c: WHITE });
    }
    // The awning over the window that faces the player: five strips, coral and white by turns, sloping down.
    for (let i = 0; i < 5; i++) {
      parts.push({ g: box(0.104, 0.016, 0.2), p: [(i - 2) * 0.104, base + h * 0.84, 0.34], r: [0.5, 0, 0], c: i % 2 ? WHITE : CORAL });
    }
    // The mast at the back corner, a vane on it.
    parts.push(rod([-0.27, top, -0.27], [-0.27, top + 0.5, -0.27], 0.014, STEEL, 0.012, 6));
    parts.push({ g: ball(0.03, 8, 6), p: [-0.27, top + 0.52, -0.27], c: GOLD });
    parts.push({ g: box(0.2, 0.012, 0.05), p: [-0.2, top + 0.44, -0.24], r: [0, 0.4, 0], c: CORAL });
    return fuse(parts);
  });
  return <Fused geo={geo} rough={0.7} />;
}

/** The far corners: a pennant on the left, the timing tower on the right. */
export function SpeedwayCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <CornerPost /> : <TimingTower />)}</group>;
}

/* ── the spare wheel on the retreat's posts ───────────────────────── */

/** How far in toward the board, and toward the player, the wheel is set from its post, and its size. */
const WHEEL_IN = 0.36;
const WHEEL_FORE = 0.3;
const WHEEL_SIZE = 0.8;

/**
 * A spare wheel on each of the retreat's two posts, lying flat: these
 * two are the things nearest the camera, so each is a wheel seen from
 * straight above and nothing taller. Black rubber, a steel rim with
 * five round holes in it and a coloured cap in the middle (coral on the
 * left, teal on the right). Nothing lies across it and the post's own
 * top is plain steel: at the edge of the frame a thin wheel brace was a
 * white scratch and a coloured cap on the post a stray dot.
 */
export function PitBoard({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <SpareWheel hub={left ? theme.retreat.canopy : TEAL} left={left} />}</group>;
}

function SpareWheel({ hub, left }: { hub: string; left: boolean }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      { g: tire(0.29, 0.085), p: [0, 0.085, 0] },
      { g: cyl(0.215, 0.215, 0.1, 24), p: [0, 0.075, 0], c: STEEL },
      { g: hoop(0.205, 0.016, 24, 5), p: [0, 0.128, 0], c: '#e3e7ec' },
      { g: cyl(0.075, 0.075, 0.03, 16), p: [0, 0.14, 0], c: hub },
      { g: cyl(0.03, 0.03, 0.02, 10), p: [0, 0.16, 0], c: WHITE },
    ];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      parts.push({ g: cyl(0.04, 0.04, 0.008, 10), p: [Math.cos(a) * 0.14, 0.128, Math.sin(a) * 0.14], c: '#39404c' });
    }
    const wheel = fuse(parts);
    // The retreat's posts stand at the very edge of what a phone shows, and anything lifted this high is
    // pushed further out still. So the wheel is small, and is carried on a bracket in toward the board.
    const dx = left ? WHEEL_IN : -WHEEL_IN;
    wheel.scale(WHEEL_SIZE, WHEEL_SIZE, WHEEL_SIZE);
    wheel.translate(dx, 1.3, WHEEL_FORE);
    return fuse([
      { g: wheel },
      rod([0, 1.18, 0], [dx, 1.3, WHEEL_FORE], 0.03, STEEL, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: STEEL },
    ]);
  }, [hub, left]);
  return <Fused geo={geo} rough={0.6} />;
}

/* ── what stands on the grass ─────────────────────────────────────── */

const SHIRTS = ['#f6e7a8', '#f2a6b8', '#9fd0c8', '#f4f1e6', '#c9b0dc', '#f2c94c', '#8fb8e8', '#f0b48a'];
const SKINS = ['#e9bf9a', '#b98560', '#f1cfae', '#8a5a3c', '#d9a87e'];
const HAIRS = ['#4a3226', '#2a2422', '#b0773a', '#d8c08a', '#6b6f78'];

/**
 * A stand of benches, three rows, each higher than the one in front,
 * full of people: a painted side at each end, a white plank for every
 * bench, and somebody on most seats (a sun hat or a head of hair, a
 * bright shirt). It faces the board. A few have an arm up.
 */
export function Grandstand({ color = TEAL, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const W = 1.5;
    const parts: Part[] = [];
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      const z = 0.26 - r * 0.25;
      const y = 0.12 + r * 0.14;
      // The step, and the plank on it.
      parts.push({ g: box(W, y, 0.25), p: [0, y / 2, z], c: tone('#b9bec6', seed + r, 0.04) });
      parts.push({ g: box(W - 0.06, 0.03, 0.14), p: [0, y + 0.015, z - 0.03], c: WHITE });
      const seats = 7;
      for (let i = 0; i < seats; i++) {
        const q = seed * 3.1 + r * 17 + i * 5.3;
        if (jit(q, 1) < 0.12) continue;
        const x = (i - (seats - 1) / 2) * 0.2 + (jit(q, 2) - 0.5) * 0.04;
        const shirt = SHIRTS[Math.floor(jit(q, 3) * SHIRTS.length)];
        const skin = SKINS[Math.floor(jit(q, 4) * SKINS.length)];
        // Sitting: a round body, a head, and a hat or hair on top, which is what the camera sees.
        parts.push({ g: ball(0.075, 8, 6), p: [x, y + 0.09, z - 0.03], s: [1, 1.05, 0.85], c: shirt });
        parts.push({ g: ball(0.052, 8, 6), p: [x, y + 0.2, z - 0.02], c: skin });
        if (jit(q, 5) > 0.55) {
          parts.push({ g: cyl(0.075, 0.08, 0.012, 10), p: [x, y + 0.235, z - 0.02], c: jit(q, 6) > 0.5 ? '#f3e2b0' : WHITE });
          parts.push({ g: cyl(0.04, 0.045, 0.04, 8), p: [x, y + 0.255, z - 0.02], c: jit(q, 6) > 0.5 ? '#f3e2b0' : WHITE });
        } else {
          parts.push({ g: ball(0.054, 8, 6), p: [x, y + 0.215, z - 0.03], s: [1, 0.8, 1], c: HAIRS[Math.floor(jit(q, 7) * HAIRS.length)] });
        }
        if (jit(q, 8) > 0.72) {
          // An arm up, waving.
          const sx = jit(q, 9) > 0.5 ? 1 : -1;
          parts.push(rod([x + sx * 0.06, y + 0.12, z - 0.03], [x + sx * 0.13, y + 0.27, z + 0.02], 0.018, shirt, 0.016, 5));
          parts.push({ g: ball(0.022, 6, 5), p: [x + sx * 0.13, y + 0.28, z + 0.02], c: skin });
        }
      }
    }
    // The painted ends, the back board, and a pennant on a short pole at each end.
    const top = 0.12 + (rows - 1) * 0.14;
    for (const s of [-1, 1]) {
      parts.push({ g: box(0.05, top + 0.2, 0.78), p: [s * (W / 2 + 0.025), (top + 0.2) / 2, 0.0], c: color });
      parts.push({ g: box(0.06, 0.04, 0.8), p: [s * (W / 2 + 0.025), top + 0.21, 0.0], c: WHITE });
      parts.push(rod([s * (W / 2 + 0.025), top + 0.2, -0.36], [s * (W / 2 + 0.025), top + 0.62, -0.36], 0.012, STEEL, 0.01, 5));
      const flag = new THREE.Shape();
      flag.moveTo(0, 0.07);
      flag.lineTo(0, -0.07);
      flag.lineTo(0.2, 0);
      const g = new THREE.ShapeGeometry(flag);
      g.rotateX(-1.1);
      parts.push({ g, p: [s * (W / 2 + 0.025) + 0.01, top + 0.58, -0.35], c: s < 0 ? BUTTER : WHITE });
    }
    parts.push({ g: box(W + 0.1, top + 0.26, 0.05), p: [0, (top + 0.26) / 2, -0.4], c: color });
    parts.push({ g: box(W + 0.12, 0.04, 0.07), p: [0, top + 0.27, -0.4], c: WHITE });
    return fuse(parts);
  }, [color, seed]);
  return <Fused geo={geo} rough={0.75} />;
}

/** Cones set out on the grass: three standing, one knocked over, and a striped board on two feet beside them. */
export function ConeCluster({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [
      ...coneParts(0.36, [-0.02, 0, -0.26]),
      ...coneParts(0.36, [0.05, 0, 0.02]),
      ...coneParts(0.36, [-0.04, 0, 0.3]),
      ...coneParts(0.32, [0.02, 0.09, 0.62], [Math.PI / 2 - 0.1, 0, 0.5 + jit(seed, 1)]),
    ];
    // The board: coral and white by turns, on two feet, along the strip.
    for (let i = 0; i < 6; i++) parts.push({ g: box(0.035, 0.1, 0.1), p: [0.2, 0.2, -0.47 + i * 0.1], c: i % 2 ? WHITE : CORAL });
    for (const z of [-0.42, 0.02]) {
      parts.push({ g: box(0.03, 0.2, 0.03), p: [0.2, 0.1, z], c: STEEL });
      parts.push({ g: box(0.16, 0.025, 0.05), p: [0.2, 0.0125, z], c: STEEL });
    }
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.65} />;
}

/** A heap of spare tires on the grass: a stack of three, one leaned against it and two lying beside, some painted. */
export function TireHeap({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const R = 0.16;
    const T = 0.075;
    const turn = jit(seed, 1) * 6;
    const parts: Part[] = [];
    // The stack: the top one is the painted one, because the top is what the camera sees.
    for (let i = 0; i < 3; i++) parts.push({ g: tire(R, T, i === 2 ? WHITE : RUBBER), p: [(jit(seed, i + 3) - 0.5) * 0.03, T + i * T * 1.9, -0.2 + (jit(seed, i + 6) - 0.5) * 0.03], r: [0, turn + i, 0] });
    parts.push({ g: tire(R, T, CORAL), p: [0.02, T, 0.18], r: [0, turn * 2, 0] });
    parts.push({ g: tire(R, T, RUBBER), p: [-0.02, T, 0.54], r: [0, turn * 3, 0] });
    parts.push({ g: tire(R * 0.9, T * 0.9, RUBBER), p: [0.0, T * 2.4, 0.37], r: [0.4, turn, 0] });
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.85} />;
}

/**
 * A flag on a pole: a white pole on a round foot with a gold ball on
 * top, and a long pennant blown toward the player and tipped up, so
 * that from overhead it is a pennant and not a line.
 */
export function FlagPole({ color = CORAL, seed }: { color?: string; seed: number }) {
  const geo = useBuilt(() => {
    const H = 1.25;
    const parts: Part[] = [
      { g: cyl(0.12, 0.14, 0.05, 12), p: [0, 0.025, 0], c: '#b9bec6' },
      { g: cyl(0.022, 0.028, H, 8), p: [0, H / 2, 0], c: WHITE },
      { g: ball(0.045, 8, 6), p: [0, H + 0.03, 0], c: GOLD },
    ];
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.3, 0);
    s.lineTo(0.3, -0.5);
    s.lineTo(0.15, -0.38);
    s.lineTo(0, -0.5);
    const g = paintByFace(new THREE.ShapeGeometry(s), (x) => (x < 0.1 ? WHITE : x < 0.2 ? color : WHITE));
    g.translate(-0.15, 0, 0);
    g.rotateX(-(1.0 + jit(seed, 1) * 0.2));
    g.rotateY((jit(seed, 2) - 0.5) * 0.5);
    parts.push({ g, p: [0, H - 0.04, 0.02] });
    return fuse(parts);
  }, [color, seed]);
  return <Fused geo={geo} rough={0.7} />;
}

/**
 * The winners' steps: three white boxes side by side, the middle one
 * tallest, each with a painted front and a painted top (butter in the
 * middle, coral and teal either side: colour, never a number), a gold
 * cup with two handles on the top step and a wreath laid on each of
 * the others. `side` (-1 left, 1 right) turns it to face the board
 * from the grass beside the track.
 */
export function WinnersPodium({ side = 0 }: { side?: number }) {
  const geo = useBuilt(() => {
    const steps: [number, number, string][] = [[-0.34, 0.22, CORAL], [0, 0.36, BUTTER], [0.34, 0.15, TEAL]];
    const parts: Part[] = [{ g: box(1.14, 0.03, 0.5), p: [0, 0.015, 0], c: '#b9bec6' }];
    for (const [x, h, hue] of steps) {
      parts.push({ g: box(0.34, h, 0.4), p: [x, h / 2, 0], c: WHITE });
      parts.push({ g: box(0.26, 0.012, 0.32), p: [x, h + 0.006, 0], c: hue });
      parts.push({ g: box(0.26, h * 0.6, 0.012), p: [x, h * 0.5, 0.203], c: hue });
      if (x !== 0) {
        // A wreath: a ring of leaves, lying on the step.
        parts.push({ g: hoop(0.085, 0.022, 14, 5), p: [x, h + 0.03, 0], c: '#4f9a54' });
      }
    }
    // The cup.
    const top = 0.36;
    parts.push({ g: cyl(0.06, 0.075, 0.03, 12), p: [0, top + 0.027, 0], c: GOLD });
    parts.push({ g: cyl(0.02, 0.03, 0.07, 8), p: [0, top + 0.075, 0], c: GOLD });
    parts.push({ g: cyl(0.095, 0.04, 0.13, 14), p: [0, top + 0.175, 0], c: GOLD });
    parts.push({ g: hoop(0.095, 0.012, 16, 5), p: [0, top + 0.24, 0], c: '#f0d27a' });
    parts.push({ g: cyl(0.08, 0.08, 0.006, 14), p: [0, top + 0.236, 0], c: '#8a6a22' });
    for (const s of [-1, 1]) {
      const g = new THREE.TorusGeometry(0.045, 0.011, 5, 10, Math.PI);
      g.rotateZ(s > 0 ? -Math.PI / 2 : Math.PI / 2);
      parts.push({ g, p: [s * 0.085, top + 0.175, 0], r: [0.9, 0, 0], c: GOLD });
    }
    const g = fuse(parts);
    g.rotateY(-side * (Math.PI / 2));
    return g;
  }, [side]);
  return <Fused geo={geo} rough={0.55} />;
}

/** Bales of straw along the outside of the track, where a car might run wide: three end to end and one on top. */
export function StrawBales({ seed }: { seed: number }) {
  const geo = useBuilt(() => {
    const parts: Part[] = [];
    const bale = (p: V3, turn: number) => {
      parts.push({ g: box(0.24, 0.2, 0.42), p, r: [0, turn, 0], c: tone('#dcc070', p[2] * 9 + seed, 0.08) });
      for (const dz of [-0.12, 0.12]) parts.push({ g: box(0.25, 0.205, 0.02), p: [p[0] + Math.sin(turn) * dz, p[1], p[2] + Math.cos(turn) * dz], r: [0, turn, 0], c: '#a8894a' });
    };
    bale([0, 0.1, -0.46], (jit(seed, 1) - 0.5) * 0.2);
    bale([0.01, 0.1, 0], (jit(seed, 2) - 0.5) * 0.2);
    bale([-0.01, 0.1, 0.46], (jit(seed, 3) - 0.5) * 0.2);
    bale([0, 0.3, -0.2], 0.25 + (jit(seed, 4) - 0.5) * 0.3);
    return fuse(parts);
  }, [seed]);
  return <Fused geo={geo} rough={0.95} />;
}
