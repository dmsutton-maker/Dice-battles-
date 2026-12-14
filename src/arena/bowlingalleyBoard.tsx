import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { ball, box, cyl, fuse, hoop, paintByFace, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import { BALL_R, GROUND, HEAD_PIN_Z, jit, LANE, neonAt, PIN, RETURN } from './bowlingalleyPlace';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';

/*
  The Bowling Alley's own pieces (coin shop, built 14 Dec 2026): the
  walls, which are bowling lanes (boards, a gutter each side, seven
  arrows, a foul line and ten pins at the far end of each long one; the
  ball rack with the house balls along the near one; the score desks
  with their screens along the far one); the pinsetter on one far
  corner and the star sign on the other; the shoes and the ball on the
  retreat's posts; the two outer lanes in the strips, with their hoods
  and ball returns; and what stands about: racks of house balls, rows
  of plastic seats, a snack table with a pizza on it, the prize shelf
  and the jukebox. What moves is the life's (bowlingalleyLife.tsx).

  The camera looks almost straight down, so everything is designed from
  above first: a lane is its boards and its gutters, a rack of pins is
  a triangle of ten white heads, a ball is a round with three holes in
  it, a seat is a scoop of colored plastic.

  Everything that stands still is fused into one geometry per piece
  with its colors on the vertices, so a piece is one draw call. Placed
  from a hash of where it stands, never the random function, so the
  alley is the same every round. Thin things (a board of the lane, an
  arrow, a finger hole) are one flat face each, never a box.

  Colors: maple and walnut, a deep teal, and the muted coral, mustard,
  plum and denim of an old alley's house balls and seats; every one is
  duller and darker than the dice's face color nearest it. No lettering
  and no numbers anywhere: the score screens show shapes.
*/

const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
const halfW = innerWidth / 2;
const halfD = innerDepth / 2;
const CX = halfW + wallThickness / 2;
const CZ = halfD + wallThickness / 2;
const OUT_Z = halfD + wallThickness;
const WH = wallHeight;
const PI = Math.PI;

// A step darker and warmer than new maple (review, 14 Dec 2026): the lanes are the biggest thing on screen after the carpet, and must not be the palest.
export const MAPLE = '#b98b52';
export const MAPLE_DEEP = '#aa7a44';
export const PINE = '#b07e3c';
export const WALNUT = '#6b452e';
export const GUTTER = '#3a3140';
export const TEAL = '#2c7f82';
export const TEAL_DEEP = '#1f5e63';
export const CREAM = '#e6dcc4';
export const CHROME = '#b4bbc4';
export const CORAL = '#c96a5a';
export const MUSTARD = '#c29a3c';
export const PLUM = '#6a4a8c';
/** A pin's white, toned down a step so that ten of them are not the brightest thing on screen, and the band round its neck. */
export const PIN_WHITE = '#e9e3d3';
export const PIN_BAND = '#b06050';
const INK = '#1c1820';
/** The house balls: muted, none a face color. */
export const BALLS = ['#2c7f82', '#b06050', '#b8923a', '#6a4a8c', '#3f6a9a', '#5f8a4a', '#8a8f98', '#a84a70'] as const;
/** The plastic seats. */
export const SEATS = [CORAL, TEAL, MUSTARD] as const;

const tmpColor = new THREE.Color();
const tmpColor2 = new THREE.Color();
/** A color a shade lighter or darker, by a hash: no two boards of a lane are quite alike. */
export function tone(hex: string, seed: number, spread = 0.06): string {
  const k = 1 + (jit(seed, 3) - 0.5) * 2 * spread;
  tmpColor.set(hex).multiplyScalar(k);
  return `#${tmpColor.getHexString()}`;
}
/** One of a list, by a whole number that may be below zero: the list goes round. */
function pick<T>(list: readonly T[], n: number): T {
  const k = Math.floor(n) % list.length;
  return list[k < 0 ? k + list.length : k];
}
/** A color part of the way to another. */
function blend(a: string, b: string, k: number): string {
  tmpColor.set(a).lerp(tmpColor2.set(b), k);
  return `#${tmpColor.getHexString()}`;
}

export function Fused({ geo, rough = 0.6, metal = 0 }: { geo: THREE.BufferGeometry; rough?: number; metal?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} metalness={metal} side={THREE.DoubleSide} />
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

/* ── flat faces ───────────────────────────────────────────────────── */

/** One flat face lying face up, `w` along x and `d` along z: a board, a line, a decal. */
function lid(w: number, d: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  return g;
}
/** One flat face standing upright, facing along z. */
const card = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
/** A flat disc standing upright, facing along z. */
const coin = (r: number, n: number) => new THREE.CircleGeometry(r, n);
/** A flat disc lying face up. */
function disc(r: number, c: string, p: V3, n = 16): Part {
  const g = new THREE.CircleGeometry(r, n);
  g.rotateX(-PI / 2);
  return { g, p, c };
}
/** A flat ring lying face up. */
function flatRing(inner: number, outer: number, n: number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, n, 1);
  g.rotateX(-PI / 2);
  return g;
}

/** Moves a list of parts as one: turned about the upright by `yaw`, then set down at `at`. */
function moved(parts: Part[], at: V3, yaw = 0, scale = 1): Part {
  const g = fuse(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  if (yaw) g.rotateY(yaw);
  g.translate(at[0], at[1], at[2]);
  return { g };
}

/** A star as a flat shape in its own upright plane: `points` points, `outer` to the tips and `inner` between them. */
export function starShape(points: number, outer: number, inner: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = PI / 2 + (i / (points * 2)) * PI * 2;
    const r = i % 2 ? inner : outer;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ShapeGeometry(s, 1);
}
/** A star lying face up. */
function starLid(points: number, outer: number, inner: number): THREE.BufferGeometry {
  const g = starShape(points, outer, inner);
  g.rotateX(-PI / 2);
  return g;
}

/** A triangle lying face up, its point toward -z: one of a lane's arrows. */
function arrowLid(w: number, l: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -l / 2, -w / 2, 0, l / 2, w / 2, 0, l / 2]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  return g;
}

/* ── a pin ────────────────────────────────────────────────────────── */

/** A pin's outline from its foot to its crown, as [how wide, how high] for a pin one unit tall. */
export const PIN_PROFILE: readonly (readonly [number, number])[] = [
  [0.105, 0],
  [0.175, 0.14],
  [0.2, 0.3],
  [0.185, 0.44],
  [0.12, 0.6],
  [0.083, 0.68],
  [0.08, 0.76],
  [0.115, 0.86],
  [0.11, 0.94],
  [0, 1],
];
/** The band round the neck lies between these heights. */
const PIN_BAND_AT: readonly [number, number] = [0.6, 0.76];

/**
 * A bowling pin standing on the origin, `tall` high: turned on a lathe
 * like a real one, a fat belly, a narrow neck with a band of color
 * round it, a round head. From overhead: a white round with a smaller
 * round inside it.
 */
export function pinGeometry(tall: number, around = 8): THREE.BufferGeometry {
  const lathe = new THREE.LatheGeometry(PIN_PROFILE.map(([r, y]) => new THREE.Vector2(r * tall, y * tall)), around);
  return paintByFace(lathe, (_x, y) => (y > PIN_BAND_AT[0] * tall && y < PIN_BAND_AT[1] * tall ? PIN_BAND : PIN_WHITE));
}
function pin(tall: number, at: V3, around = 8): Part {
  return { g: pinGeometry(tall, around), p: at };
}

/** A pin as a flat shape in its own upright plane, standing on the origin: painted on the far wall. */
function pinShape(tall: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const right = PIN_PROFILE.map(([r, y]) => [r * tall, y * tall] as const);
  s.moveTo(-right[0][0], 0);
  for (const [r, y] of right) s.lineTo(r, y);
  for (let i = right.length - 2; i >= 0; i--) s.lineTo(-right[i][0], right[i][1]);
  s.closePath();
  return new THREE.ShapeGeometry(s, 1);
}

/* ── a ball ───────────────────────────────────────────────────────── */

const DIR = new THREE.Vector3();
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const QUAT = new THREE.Quaternion();
/** Where the light falls from, for the glint on anything polished. */
const GLINT = new THREE.Vector3(0.32, 0.84, 0.44).normalize();

/** A flat disc set on a ball of radius `r` about the origin, looking out along (x, y, z). */
function onBall(r: number, size: number, x: number, y: number, z: number, n = 8): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(size, n);
  DIR.set(x, y, z).normalize();
  g.applyQuaternion(QUAT.setFromUnitVectors(AXIS_Z, DIR));
  g.translate(DIR.x * r, DIR.y * r, DIR.z * r);
  return g;
}

/**
 * A bowling ball on the origin: polished, a swirl of a paler shade
 * through it the way a house ball is marbled, and its three holes, two
 * for the fingers side by side and one for the thumb. `tilt` leans the
 * holes away from straight up and `turnTo` says which way.
 */
export function ballParts(r: number, color: string, seed: number, wide = 12, high = 8, tilt = 0.45, turnTo = jit(seed, 7) * PI * 2): Part[] {
  const pale = blend(color, '#f3ead6', 0.34);
  const deep = blend(color, '#101018', 0.28);
  const f = 2.2 / r;
  const marbled = paintByFace(new THREE.SphereGeometry(r, wide, high), (x, y, z) => {
    const w = Math.sin(x * f * 1.3 + Math.sin(z * f * 1.1 + seed) * 1.6 + y * f * 0.9 + seed * 3.1);
    return w > 0.55 ? pale : w < -0.72 ? deep : color;
  });
  const parts: Part[] = [{ g: marbled }];
  // The holes: looking out of the ball about the direction it is tilted in.
  const cx = Math.sin(tilt) * Math.cos(turnTo);
  const cz = Math.sin(tilt) * Math.sin(turnTo);
  const cy = Math.cos(tilt);
  // Two directions across the top of the ball, square to the way the holes look.
  const ux = -Math.sin(turnTo);
  const uz = Math.cos(turnTo);
  const vx = Math.cos(tilt) * Math.cos(turnTo);
  const vy = -Math.sin(tilt);
  const vz = Math.cos(tilt) * Math.sin(turnTo);
  const holes: [number, number, number][] = [
    [-0.2, -0.12, 0.135],
    [0.2, -0.12, 0.135],
    [0, 0.26, 0.155],
  ];
  for (const [a, b, size] of holes) {
    parts.push({ g: onBall(r * 1.006, r * size, cx + ux * a + vx * b, cy + vy * b, cz + uz * a + vz * b), c: INK });
  }
  return parts;
}

/** The glint on a ball of radius `r` at `at`: a soft window of light where the lamp falls on it, and a smaller one beside it. */
export function glintParts(r: number, at: V3): Part[] {
  const big = onBall(r * 1.012, r * 0.2, GLINT.x, GLINT.y, GLINT.z, 8);
  const small = onBall(r * 1.012, r * 0.085, GLINT.x + 0.34, GLINT.y - 0.1, GLINT.z - 0.2, 6);
  return [
    { g: big, p: at, c: '#8a8a8a' },
    { g: small, p: at, c: '#666666' },
  ];
}

/* ── the walls ────────────────────────────────────────────────────── */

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
const yawOf = (run: Run) => Math.atan2(-run.tz, run.tx);

/**
 * A wall-top lane, measured along a long wall from its far end: where
 * the pit behind the pins begins, where the head pin stands, where the
 * boards change from maple to pine and back, the arrows, the foul line,
 * and where the approach ends at the near post.
 */
export const WALL_LANE = { pit: 0.62, deck: 0.86, headPin: 1.5, pine: 1.9, arrows: 5.55, maple: 6.5, foul: 8.05, end: 9.68 } as const;
/** How wide the boards of a wall-top lane are, its gutters, and how many boards across. */
export const WALL_LANE_WIDE = 0.39;
export const WALL_GUTTER = 0.042;
export const WALL_BOARDS = 10;
/** How big a wall-top pin is beside the pins of the outer lanes, and how far apart they stand. */
export const WALL_PIN = { tall: PIN.tall * 1.12, across: 0.104, along: 0.1 } as const;
/** The house balls on the near wall's rack: how many each side of the hood, how big, how far apart. */
export const RACK_BALLS = { each: 4, r: 0.168, pitch: 0.43, first: 0.56 } as const;
/** The score screens along the far wall: how many, how far each is leaned back from upright. */
export const SCREENS = 4;
export const SCREEN_LEAN = 0.92;
/** The house ball left on each wall-top lane's approach. */
export const APPROACH_BALL_R = 0.135;
/** Where it lies: how far past the foul line, and how far out from the middle of the lane. */
export const APPROACH_BALL_AT = { s: 1.18, o: 0.02 } as const;
/** The pins painted on the far wall: how tall, where their feet are, and how much narrower than a real pin they are drawn. */
export const MURAL_PIN = { tall: 1.0, foot: 0.33, narrow: 0.6 } as const;
/** How far above the wall's own top the lane's boards lie. */
const LANE_Y = 0.066;

/** What is on a wall-top lane: its gutters, its boards in maple and pine, the arrows, the foul line, and ten pins on the deck. */
function wallLaneParts(run: Run): Part[] {
  const parts: Part[] = [];
  const yaw = yawOf(run);
  const W = WALL_LANE;
  const T = wallThickness;
  const L = W.end - W.pit;
  const mid = (W.end + W.pit) / 2;
  // What the gutters are cut in: one dark bed the length of the lane, a lip of walnut along each edge of the wall.
  parts.push({ g: box(L, 0.03, T - 0.012), p: on(run, mid, 0, WH + 0.015), r: [0, yaw, 0], c: GUTTER });
  for (const o of [-1, 1]) parts.push({ g: box(L, 0.075, 0.014), p: on(run, mid, o * (T / 2 - 0.007), WH + 0.0375), r: [0, yaw, 0], c: WALNUT });
  // The boards stand proud of the gutters on their own bed.
  parts.push({ g: box(W.end - W.deck, LANE_Y - 0.004, WALL_LANE_WIDE), p: on(run, (W.end + W.deck) / 2, 0, WH + (LANE_Y - 0.004) / 2), r: [0, yaw, 0], c: MAPLE_DEEP });
  // Maple where the ball lands and where the pins stand, pine between: a lane is two woods.
  const lengths: [number, number, string][] = [
    [W.deck, W.pine, MAPLE],
    [W.pine, W.maple, PINE],
    [W.maple, W.foul, MAPLE],
    [W.foul, W.end, blend(MAPLE, WALNUT, 0.14)],
  ];
  const bw = WALL_LANE_WIDE / WALL_BOARDS;
  lengths.forEach(([a, b, wood], k) => {
    for (let i = 0; i < WALL_BOARDS; i++) {
      const o = (i + 0.5) * bw - WALL_LANE_WIDE / 2;
      parts.push({ g: lid(b - a, bw - 0.004), p: on(run, (a + b) / 2, o, WH + LANE_Y), r: [0, yaw, 0], c: tone(wood, k * 13 + i * 1.7, 0.075) });
    }
  });
  // The foul line, and the splice where the woods meet.
  parts.push({ g: lid(0.03, WALL_LANE_WIDE), p: on(run, W.foul, 0, WH + LANE_Y + 0.002), r: [0, yaw, 0], c: INK });
  for (const s of [W.pine, W.maple]) parts.push({ g: lid(0.012, WALL_LANE_WIDE), p: on(run, s, 0, WH + LANE_Y + 0.002), r: [0, yaw, 0], c: MAPLE_DEEP });
  // The seven arrows: a chevron of them, the middle one furthest down the lane, all pointing at the pins.
  for (let k = -3; k <= 3; k++) {
    parts.push({ g: arrowLid(0.03, 0.15), p: on(run, W.arrows + Math.abs(k) * 0.15, k * (WALL_LANE_WIDE / 7.6), WH + LANE_Y + 0.002), c: WALNUT });
  }
  // Dots on the approach, where a bowler sets their feet.
  for (const s of [W.foul + 0.55, W.foul + 1.15]) {
    for (let k = -2; k <= 2; k++) parts.push(disc(0.013, WALNUT, on(run, s, k * (WALL_LANE_WIDE / 5.4), WH + LANE_Y + 0.002), 6));
  }
  // The range finders: four short dark bars further down the boards, where a bowler looks to see the ball's line.
  for (const k of [-3, -1.5, 1.5, 3]) {
    parts.push({ g: lid(0.2 + (Math.abs(k) > 2 ? 0 : 0.1), 0.016), p: on(run, W.pine + 1.25 + (Math.abs(k) > 2 ? 0.35 : 0), k * (WALL_LANE_WIDE / 7.6), WH + LANE_Y + 0.002), r: [0, yaw, 0], c: WALNUT });
  }
  // Left on the approach by whoever bowled last: a house ball in a rubber ring, and a pair of rented shoes.
  // The same things in the same places on both lanes, so that the two long walls are each other's mirror image;
  // only their colors differ.
  const first = run.id === 0;
  const ballAt = on(run, W.foul + APPROACH_BALL_AT.s, APPROACH_BALL_AT.o, WH + LANE_Y);
  parts.push({ g: hoop(0.085, 0.022, 14, 5), p: [ballAt[0], ballAt[1] + 0.02, ballAt[2]], c: '#3f3546' });
  parts.push(moved(ballParts(APPROACH_BALL_R, BALLS[first ? 6 : 2], 11, 14, 10, 0.4, PI * 0.55), [ballAt[0], ballAt[1] + APPROACH_BALL_R + 0.012, ballAt[2]]));
  const shoesAt = on(run, W.foul + 0.48, 0, WH + LANE_Y + 0.002);
  // (`out` is which way is outward on this wall: the pair is set down the same way round on both, mirrored.)
  const out = run.nx;
  parts.push(moved(shoeParts(first ? TEAL : MUSTARD, CREAM, 0.25), [shoesAt[0] - out * 0.07, shoesAt[1], shoesAt[2]], out * -0.25));
  parts.push(moved(shoeParts(first ? TEAL : MUSTARD, CREAM, 0.25), [shoesAt[0] + out * 0.07, shoesAt[1], shoesAt[2] + 0.04], out * 0.1));
  // The pit behind the deck, dark, and the ten pins: the head pin toward the player.
  parts.push({ g: lid(W.deck - W.pit, T - 0.03), p: on(run, (W.deck + W.pit) / 2, 0, WH + 0.032), r: [0, yaw, 0], c: INK });
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i <= row; i++) {
      parts.push(pin(WALL_PIN.tall, on(run, W.headPin - row * WALL_PIN.along, (i - row / 2) * WALL_PIN.across, WH + LANE_Y), 8));
    }
  }
  return parts;
}

/** A score screen in its own upright plane, `w` wide: a dark glass in a pale case, a row of small frames along the top with a shape in each, and a big shape under them. */
function screenParts(w: number, seed: number): Part[] {
  const h = 0.3;
  const parts: Part[] = [
    { g: card(w + 0.05, h + 0.05), c: '#d3cbb8' },
    { g: card(w, h), p: [0, 0, 0.003], c: '#23223c' },
  ];
  const cells = 5;
  const cw = (w - 0.06) / cells;
  const hues = [MUSTARD, '#e07f6c', '#58b4ae', CREAM];
  for (let i = 0; i < cells; i++) {
    const x = (i + 0.5) * cw - (w - 0.06) / 2;
    parts.push({ g: card(cw - 0.014, 0.1), p: [x, 0.08, 0.005], c: '#34365a' });
    const pick = Math.floor(jit(seed * 7 + i, 1) * 4);
    const hue = hues[(i + Math.floor(seed)) % hues.length];
    if (pick === 0) parts.push({ g: starShape(5, 0.038, 0.016), p: [x, 0.08, 0.007], c: hue });
    else if (pick === 1) parts.push({ g: coin(0.028, 10), p: [x, 0.08, 0.007], c: hue });
    else if (pick === 2) parts.push({ g: coin(0.036, 3), p: [x, 0.074, 0.007], r: [0, 0, PI / 2], c: hue });
    else parts.push({ g: coin(0.034, 4), p: [x, 0.08, 0.007], c: hue });
  }
  // Under the frames: a big star for a strike, and a bar of how the game is going, in blocks.
  parts.push({ g: starShape(5, 0.07, 0.03), p: [-w / 2 + 0.12, -0.07, 0.006], c: '#e6c268' });
  const blocks = 4 + Math.floor(jit(seed, 2) * 4);
  for (let i = 0; i < 8; i++) {
    parts.push({ g: card(0.04, 0.05), p: [-w / 2 + 0.26 + i * 0.052, -0.07, 0.006], c: i < blocks ? '#58b4ae' : '#34365a' });
  }
  return parts;
}

/**
 * The walls: what is solid. The two long walls are lanes, each running
 * from an approach by the player to ten pins by the far corner. The
 * near wall is the ball rack: a hood the balls come up through and
 * the house balls waiting on two rails either side of it. The far wall
 * is the score desk: four screens leaned back so that the camera
 * overhead reads them, shapes on them and nothing written.
 *
 * On the faces a player can see (the far wall's and the two long
 * walls' inner faces) the wall is paneled: a walnut kick board, boards
 * of maple, a band of teal with a cream line under it. The far wall's
 * teal is a mural of pins and stars.
 *
 * Everything on an inner face stands under a centimetre proud of the
 * wall the dice bounce off. Everything else is on the wall top or
 * outside it.
 */
export function wallParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const mid = (from + to) / 2;
    const L = to - from;
    if (run.long) {
      parts.push(...wallLaneParts(run));
    } else if (run.id === 2) {
      // The score desk: a low teal top with a cream line along each edge, and the screens on it.
      parts.push({ g: box(L, 0.05, T - 0.02), p: on(run, mid, 0, WH + 0.025), r: [0, yaw, 0], c: TEAL_DEEP });
      for (const o of [-1, 1]) parts.push({ g: lid(L, 0.025), p: on(run, mid, o * (T / 2 - 0.035), WH + 0.052), r: [0, yaw, 0], c: CREAM });
      for (let k = 0; k < SCREENS; k++) {
        const s = ((k + 0.5) / SCREENS) * L;
        const w = L / SCREENS - 0.3;
        const screen = fuse(screenParts(w, k + 1));
        screen.rotateX(-SCREEN_LEAN);
        const [x, , z] = on(run, s, 0.02, 0);
        parts.push({ g: screen, p: [x, WH + 0.05 + 0.115, z] });
        // What holds it up: a wedge of the desk behind the glass, and a chrome foot.
        parts.push({ g: box(w + 0.05, 0.1, 0.16), p: on(run, s, 0.1, WH + 0.1), r: [0, yaw, 0], c: TEAL });
        parts.push({ g: box(w - 0.1, 0.02, 0.05), p: on(run, s, -0.14, WH + 0.06), r: [0, yaw, 0], c: CHROME });
      }
    } else {
      // The ball rack: a dark tray, two chrome rails along it, a stop at each end, and the hood in the middle.
      parts.push({ g: box(L, 0.04, T - 0.04), p: on(run, mid, 0, WH + 0.02), r: [0, yaw, 0], c: GUTTER });
      for (const o of [-1, 1]) {
        parts.push(rod(on(run, 0.06, o * 0.105, WH + 0.085), on(run, L - 0.06, o * 0.105, WH + 0.085), 0.02, CHROME, 0.02, 6));
        parts.push({ g: lid(L, 0.02), p: on(run, mid, o * (T / 2 - 0.035), WH + 0.042), r: [0, yaw, 0], c: CREAM });
      }
      for (const s of [0.05, L - 0.05]) parts.push({ g: box(0.05, 0.16, 0.3), p: on(run, s, 0, WH + 0.08), r: [0, yaw, 0], c: CHROME });
      // The hood: half a drum of teal lying along the rack, a cream band over it, a dark mouth at each end.
      const hood = new THREE.CylinderGeometry(0.215, 0.215, 0.52, 14, 1, false, 0, PI);
      hood.rotateZ(PI / 2);
      parts.push({ g: hood, p: on(run, mid, 0, WH + 0.04), c: TEAL });
      const band = new THREE.CylinderGeometry(0.221, 0.221, 0.1, 14, 1, true, 0, PI);
      band.rotateZ(PI / 2);
      parts.push({ g: band, p: on(run, mid, 0, WH + 0.04), c: CREAM });
      for (const e of [-1, 1]) {
        const mouth = new THREE.CircleGeometry(0.17, 12, 0, PI);
        mouth.rotateY((e * PI) / 2);
        parts.push({ g: mouth, p: on(run, mid + e * 0.263, 0, WH + 0.04), c: INK });
        const rim = new THREE.TorusGeometry(0.2, 0.02, 4, 12, PI);
        rim.rotateY(PI / 2);
        parts.push({ g: rim, p: on(run, mid + e * 0.26, 0, WH + 0.04), c: CHROME });
      }
      parts.push({ g: starLid(5, 0.085, 0.036), p: on(run, mid, 0, WH + 0.04 + 0.2225), c: MUSTARD });
      // The house balls, four each side, each turned its own way so its holes are somewhere else.
      for (const e of [-1, 1]) {
        for (let i = 0; i < RACK_BALLS.each; i++) {
          const k = e < 0 ? i : i + RACK_BALLS.each;
          const s = mid + e * (RACK_BALLS.first + i * RACK_BALLS.pitch);
          const hue = BALLS[(k * 3 + 1) % BALLS.length];
          parts.push(moved(ballParts(RACK_BALLS.r, hue, k * 5 + 2, 14, 10, 0.3 + jit(k, 8) * 0.45, PI * 0.5 + (jit(k, 9) - 0.5) * 2.4), on(run, s, 0, WH + 0.062 + RACK_BALLS.r)));
        }
      }
    }

    // The faces a player ever sees: the inner faces of the far wall and of the two long walls.
    if (run.id === 3) continue;
    const proud = (d: number) => -(T / 2 + d);
    const flatOn: V3 = [0, yaw, 0];
    // Everything here is one flat face, set where the front of a thin board would be.
    parts.push({ g: card(L, WH - 0.02), p: on(run, mid, proud(0.002), WH / 2), r: flatOn, c: '#b58a55' });
    parts.push({ g: card(L, 0.24), p: on(run, mid, proud(0.0045), 0.13), r: flatOn, c: WALNUT });
    parts.push({ g: card(L, 0.02), p: on(run, mid, proud(0.007), 0.255), r: flatOn, c: CHROME });
    if (run.long) {
      // Boards of maple standing on end, a band of teal along the top with a cream line under it and a star in every bay.
      const bays = 11;
      for (let k = 1; k < bays * 3; k++) {
        parts.push({ g: card(0.012, WH - 0.52), p: on(run, from + (k / (bays * 3)) * L, proud(0.0045), 0.27 + (WH - 0.52) / 2), r: flatOn, c: '#9a7244' });
      }
      parts.push({ g: card(L, 0.23), p: on(run, mid, proud(0.0045), WH - 0.125), r: flatOn, c: TEAL });
      parts.push({ g: card(L, 0.022), p: on(run, mid, proud(0.007), WH - 0.25), r: flatOn, c: CREAM });
      for (let k = 0; k < bays; k++) {
        const s = from + ((k + 0.5) / bays) * L;
        const g = k % 2 ? coin(0.055, 4) : starShape(4, 0.075, 0.028);
        parts.push({ g, p: on(run, s, proud(0.0075), WH - 0.125), r: flatOn, c: k % 2 ? '#d98a78' : '#d9b660' });
      }
    } else {
      // The far wall: a mural on teal, five pins standing in a row and a star between each and the next.
      parts.push({ g: card(L, WH - 0.36), p: on(run, mid, proud(0.0045), 0.3 + (WH - 0.36) / 2), r: flatOn, c: TEAL });
      for (const y of [0.34, WH - 0.1]) parts.push({ g: card(L, 0.022), p: on(run, mid, proud(0.007), y), r: flatOn, c: CREAM });
      for (let k = 0; k < 5; k++) {
        const s = ((k + 0.5) / 5) * L;
        const [x, , z] = on(run, s, proud(0.007), 0);
        // Tall and narrow: the camera looks down this wall from above, which squashes whatever is painted on it.
        parts.push({ g: pinShape(MURAL_PIN.tall), p: [x, MURAL_PIN.foot, z], s: [MURAL_PIN.narrow, 1, 1], c: PIN_WHITE });
        for (const [at, deep] of [[0.63, 0.036], [0.715, 0.036]]) {
          parts.push({ g: card(0.19 * MURAL_PIN.tall * MURAL_PIN.narrow, deep * MURAL_PIN.tall), p: [x, MURAL_PIN.foot + MURAL_PIN.tall * at, z + 0.0025], c: PIN_BAND });
        }
        if (k < 4) parts.push({ g: starShape(4, 0.2, 0.065), p: [x + L / 10, 0.84 + (k % 2 ? 0.16 : -0.12), z], s: [0.6, 1.5, 1], c: '#d9b660' });
      }
    }
  }
  // The two near corners are plain capped posts (ThemedArena.tsx). On the flat top of each, right under
  // the camera: a paper cup of soda with its straw on one, a slice of pizza on a paper plate on the other.
  const top = WH + 0.25;
  const cup = (dx: number, y: number, dz: number): V3 => [-CX + dx, top + y, CZ + dz];
  parts.push(disc(0.26, '#c9bfa8', cup(0, 0.004, 0), 18));
  parts.push({ g: cyl(0.13, 0.1, 0.22, 14), p: cup(0, 0.115, 0), c: '#c96a5a' });
  parts.push({ g: cyl(0.132, 0.132, 0.04, 14), p: cup(0, 0.13, 0), c: CREAM });
  parts.push({ g: cyl(0.138, 0.138, 0.025, 14), p: cup(0, 0.235, 0), c: '#ddd4c0' });
  parts.push(rod(cup(0.03, 0.22, 0.02), cup(0.12, 0.42, -0.06), 0.014, TEAL, 0.014, 5));
  const plate = (dx: number, y: number, dz: number): V3 => [CX + dx, top + y, CZ + dz];
  parts.push(disc(0.28, '#d3c9b3', plate(0, 0.004, 0), 18));
  parts.push({ g: flatRing(0.2, 0.22, 18), p: plate(0, 0.007, 0), c: '#bdb39d' });
  parts.push(moved(sliceParts(0.4), plate(0.02, 0.008, 0.03), 0.5));
  return parts;
}

/** A slice of pizza lying on the origin, its point toward +z and its crust away: crust along the back, cheese, three rounds of pepperoni. */
function sliceParts(long: number): Part[] {
  const wedge = (r: number, c: string, y: number): Part => {
    // A wedge of a round, turned to lie flat: its point is where the round's middle was, its edge toward -z.
    const g = new THREE.CircleGeometry(r, 5, PI / 2 - 0.38, 0.76);
    g.rotateX(-PI / 2);
    return { g, p: [0, y, long / 2], c };
  };
  return [
    wedge(long, '#c98a48', 0.004),
    wedge(long * 0.9, '#e3b65a', 0.008),
    disc(long * 0.085, '#a8483e', [0, 0.012, long * 0.14], 8),
    disc(long * 0.075, '#a8483e', [-long * 0.13, 0.012, -long * 0.2], 8),
    disc(long * 0.075, '#a8483e', [long * 0.12, 0.012, -long * 0.14], 8),
  ];
}

/**
 * What shines: the long streak of the lamps on the oiled boards of each
 * wall-top lane, and the glint on every house ball. Flat faces drawn
 * over the walls, adding their light to what is under them.
 */
export function shineParts(): Part[] {
  const parts: Part[] = [];
  for (const run of RUNS) {
    if (run.long) {
      for (let i = 0; i < 3; i++) {
        const a = WALL_LANE.pine + 0.3 + i * 1.45 + jit(i, 1) * 0.4;
        const len = 0.9 + jit(i, 2) * 0.5;
        parts.push({ g: lid(0.035 + (i % 2) * 0.02, len), p: on(run, a + len / 2, (i - 1) * 0.085, WH + LANE_Y + 0.004), c: '#262420' });
      }
      const [bx, by, bz] = on(run, WALL_LANE.foul + APPROACH_BALL_AT.s, APPROACH_BALL_AT.o, WH + LANE_Y);
      parts.push(...glintParts(APPROACH_BALL_R, [bx, by + APPROACH_BALL_R + 0.012, bz]));
    } else if (run.id === 3) {
      const mid = run.len / 2;
      for (const e of [-1, 1]) {
        for (let i = 0; i < RACK_BALLS.each; i++) {
          parts.push(...glintParts(RACK_BALLS.r, on(run, mid + e * (RACK_BALLS.first + i * RACK_BALLS.pitch), 0, WH + 0.062 + RACK_BALLS.r)));
        }
      }
    }
  }
  return parts;
}

/** The light that lies on polished things: one mesh, drawn over what it lies on and added to it. */
export function Shine({ geo }: { geo: THREE.BufferGeometry }) {
  return (
    <mesh geometry={geo} renderOrder={3}>
      <meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** The walls: their solid parts in one draw call, the shine on the boards and the balls in a second. */
export function LaneWalls() {
  const geo = useBuilt(() => fuse(wallParts()));
  const shine = useBuilt(() => fuse(shineParts()));
  return (
    <group>
      <Fused geo={geo} rough={0.42} />
      <Shine geo={shine} />
    </group>
  );
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner of the wall under each far corner's piece: paneled like the walls, a maple top. Its top is at WH + 0.07. */
function pier(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: '#b58a55' },
    { g: box(0.632, 0.24, 0.632), p: [0, 0.13, 0], c: WALNUT },
    { g: box(0.634, 0.23, 0.634), p: [0, WH - 0.125, 0], c: TEAL },
    { g: box(0.636, 0.022, 0.636), p: [0, WH - 0.25, 0], c: CREAM },
    { g: box(0.68, 0.07, 0.68), p: [0, WH + 0.035, 0], c: MAPLE_DEEP },
  ];
}

/** How big the pins racked on the pinsetter are, and how far apart. */
export const SETTER_PIN = { tall: 0.25, pitch: 0.122 } as const;

/**
 * The pinsetter, on the far left corner: the machine that stands the
 * pins up, seen from above with its lid off. A teal housing with a
 * cream band and a chrome rail round its top, and in it the setting
 * table, a dark triangle with the next rack of ten pins standing in
 * it, the head pin toward the player.
 */
export function pinsetterParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pier()];
  parts.push({ g: box(0.62, 0.24, 0.6), p: [0, base + 0.12, 0], c: TEAL });
  parts.push({ g: box(0.626, 0.05, 0.606), p: [0, base + 0.15, 0], c: CREAM });
  parts.push({ g: box(0.626, 0.02, 0.606), p: [0, base + 0.045, 0], c: TEAL_DEEP });
  // The table: a dark triangle let into the top, a line of chrome round it.
  const table = new THREE.CircleGeometry(0.34, 3);
  table.rotateX(-PI / 2);
  table.rotateY(-PI / 2);
  parts.push({ g: table, p: [0, base + 0.243, -0.05], s: [0.92, 1, 1], c: INK });
  const edge = new THREE.RingGeometry(0.34, 0.375, 3, 1);
  edge.rotateX(-PI / 2);
  edge.rotateY(-PI / 2);
  parts.push({ g: edge, p: [0, base + 0.244, -0.05], s: [0.92, 1, 1], c: CHROME });
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i <= row; i++) {
      parts.push(pin(SETTER_PIN.tall, [(i - row / 2) * SETTER_PIN.pitch, base + 0.244, 0.2 - row * SETTER_PIN.pitch * 0.9], 10));
    }
  }
  // The rail round the top, on a post at each corner.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push({ g: cyl(0.016, 0.016, 0.1, 6), p: [sx * 0.285, base + 0.29, sz * 0.275], c: CHROME });
    parts.push(rod([sx * 0.285, base + 0.34, -0.275], [sx * 0.285, base + 0.34, 0.275], 0.014, CHROME, 0.014, 5));
  }
  parts.push(rod([-0.285, base + 0.34, -0.275], [0.285, base + 0.34, -0.275], 0.014, CHROME, 0.014, 5));
  return parts;
}

function Pinsetter() {
  const geo = useBuilt(() => fuse(pinsetterParts()));
  return <Fused geo={geo} rough={0.45} />;
}

/** How far the star sign is leaned back from upright, so that the camera overhead reads it. */
export const SIGN_LEAN = 0.78;
/** How far from the corner's middle the sign's own middle is, and how high above the wall's top. */
export const SIGN_AT = { z: -0.02, up: 0.5 } as const;
export const SIGN_R = 0.37;

/** The star's two outlines of tube, in the sign's own upright plane. */
export function neonParts(): Part[] {
  const parts: Part[] = [];
  const star = (outer: number, inner: number, c: string, tube: number) => {
    const at = (i: number): V3 => {
      const a = PI / 2 + (i / 10) * PI * 2;
      const r = i % 2 ? inner : outer;
      return [Math.cos(a) * r, Math.sin(a) * r, 0.03];
    };
    for (let i = 0; i < 10; i++) {
      parts.push(rod(at(i), at(i + 1), tube, c, tube, 5));
      parts.push({ g: ball(tube, 5, 4), p: at(i), c });
    }
  };
  star(0.3, 0.125, '#ff9a84', 0.019);
  star(0.17, 0.07, '#ffd77a', 0.014);
  return parts;
}

/**
 * The star sign, on the far right corner: a round board on a chrome
 * post, leaned well back, a star on it in two outlines of glowing tube
 * (coral outside, gold inside) that breathe, and a ring of little
 * lamps round its edge. Nothing is written on it.
 */
export function signBoardParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(SIGN_R, SIGN_R, 0.04, 24), r: [PI / 2, 0, 0], c: '#33264a' },
    { g: new THREE.TorusGeometry(SIGN_R, 0.026, 5, 24), c: TEAL },
    { g: new THREE.RingGeometry(SIGN_R - 0.075, SIGN_R - 0.06, 24, 1), p: [0, 0, 0.022], c: CREAM },
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2 + 0.26;
    parts.push({ g: ball(0.022, 6, 4), p: [Math.cos(a) * (SIGN_R - 0.032), Math.sin(a) * (SIGN_R - 0.032), 0.03], c: i % 2 ? '#f3e3b0' : '#e9c9a0' });
  }
  return parts;
}

function StarSign() {
  const base = WH + 0.07;
  const at: V3 = [0, base + SIGN_AT.up, SIGN_AT.z];
  const geo = useBuilt(() => {
    const board = fuse(signBoardParts());
    board.rotateX(-SIGN_LEAN);
    board.translate(at[0], at[1], at[2]);
    return fuse([
      ...pier(),
      { g: board },
      { g: cyl(0.03, 0.04, SIGN_AT.up, 8), p: [0, base + SIGN_AT.up / 2 - 0.02, SIGN_AT.z - 0.1], c: CHROME },
      { g: cyl(0.13, 0.15, 0.04, 12), p: [0, base + 0.02, SIGN_AT.z - 0.1], c: CHROME },
    ]);
  });
  const neon = useBuilt(() => {
    const g = fuse(neonParts());
    g.rotateX(-SIGN_LEAN);
    g.translate(at[0], at[1], at[2]);
    return g;
  });
  const tubes = useRef<THREE.MeshBasicMaterial | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      if (tubes.current) tubes.current.color.setScalar(neonAt(t));
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <Fused geo={geo} rough={0.5} />
      <mesh geometry={neon}>
        <meshBasicMaterial ref={tubes} vertexColors toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The far corners: the pinsetter on the left, the star sign on the right. */
export function BowlingCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <Pinsetter /> : <StarSign />)}</group>;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

/**
 * A bowling shoe lying on the origin, its toe toward -z: the two-tone
 * shoe every alley rents out, a toe cap and a heel of one color and a
 * saddle of another, cream laces, a dark sole showing round the edge.
 */
export function shoeParts(a: string, b: string, long = 0.26): Part[] {
  const k = long / 0.26;
  const parts: Part[] = [
    { g: ball(0.5, 10, 5), p: [0, 0.018 * k, 0], s: [0.105 * k, 0.036 * k, long], c: '#2f2a30' },
    { g: ball(0.5, 9, 5), p: [0, 0.04 * k, 0.045 * k], s: [0.09 * k, 0.085 * k, 0.15 * k], c: b },
    { g: ball(0.5, 9, 5), p: [0, 0.036 * k, -0.062 * k], s: [0.092 * k, 0.07 * k, 0.12 * k], c: a },
    { g: ball(0.5, 8, 5), p: [0, 0.046 * k, 0.094 * k], s: [0.088 * k, 0.09 * k, 0.07 * k], c: a },
    { g: lid(0.046 * k, 0.075 * k), p: [0, 0.084 * k, 0.05 * k], c: INK },
  ];
  for (let i = 0; i < 3; i++) parts.push({ g: lid(0.05 * k, 0.011 * k), p: [0, 0.079 * k, -0.035 * k + i * 0.022 * k], c: CREAM });
  return parts;
}

const SHELF_IN = 0.36;
const SHELF_FORE = 0.3;

/** A pair of rented shoes on a round rubber mat, seen from above. */
export function shoeTrayParts(): Part[] {
  return [
    { g: cyl(0.28, 0.28, 0.026, 22), p: [0, 0.013, 0], c: '#3f3546' },
    { g: flatRing(0.22, 0.245, 22), p: [0, 0.028, 0], c: '#5a4c66' },
    moved(shoeParts(CORAL, CREAM, 0.34), [-0.09, 0.026, 0.0], 0.16),
    moved(shoeParts(CORAL, CREAM, 0.34), [0.09, 0.026, -0.03], -0.1),
  ];
}

/** A house ball in a chrome ring, its three holes up. */
export function ballCupParts(): Part[] {
  return [
    { g: cyl(0.28, 0.28, 0.026, 22), p: [0, 0.013, 0], c: '#3f3546' },
    { g: hoop(0.17, 0.03, 20, 6), p: [0, 0.05, 0], c: CHROME },
    moved(ballParts(0.215, BALLS[3], 4, 16, 11, 0.36, PI * 0.56), [0, 0.215 + 0.03, 0]),
  ];
}

/**
 * On each of the retreat's two posts, the things nearest the camera,
 * something flat and seen from straight above: on the left a pair of
 * two-tone bowling shoes on a mat, on the right a house ball in a ring.
 * Carried on a bracket in toward the board, because the posts stand at
 * the very edge of what a phone shows.
 */
export function BowlingShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const dx = left ? SHELF_IN : -SHELF_IN;
  const geo = useBuilt(() => {
    const piece = fuse(left ? shoeTrayParts() : ballCupParts());
    piece.scale(0.9, 0.9, 0.9);
    piece.translate(dx, 1.3, SHELF_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, SHELF_FORE], 0.03, CHROME, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: CHROME },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  const shine = useBuilt(() => {
    const g = fuse(left ? [{ g: lid(0.001, 0.001), c: '#000000' }] : glintParts(0.215, [0, 0.245, 0]));
    g.scale(0.9, 0.9, 0.9);
    g.translate(dx, 1.3, SHELF_FORE);
    return g;
  }, [left]);
  return (
    <group>
      <Fused geo={geo} rough={0.4} />
      <Shine geo={shine} />
    </group>
  );
}

/* ── the two outer lanes ──────────────────────────────────────────── */

/** How many boards an outer lane has across it. */
export const LANE_BOARDS = 9;
/** A spare ball waits at the end of each ball return's rack, beyond where the lane's own ball comes to rest. */
export const SPARE_Z = RETURN.end + BALL_R * 2 + 0.012;

/**
 * One of the two outer lanes, standing still: the approach, the foul
 * line, boards of maple and pine with a gutter each side, arrows, the
 * dark of the pit beyond the deck, the pinsetter's hood over it with a
 * star on its top, and the ball return on the approach, a little hood
 * and a rack of two rails with a spare ball at the end of it. The
 * pins, the ball, the sweep and the kid are the life's.
 */
export function laneBedParts(side: number): Part[] {
  const parts: Part[] = [];
  const X = side * LANE.x;
  const y0 = GROUND;
  const wide = (LANE.half + LANE.gutter) * 2;
  const run = LANE.foul - LANE.deck;
  // The bed the gutters are cut in, the boards' own bed on it, and a walnut cap along the outside.
  parts.push({ g: box(wide + 0.03, LANE.top * 0.55, run), p: [X, y0 + LANE.top * 0.275, (LANE.foul + LANE.deck) / 2], c: GUTTER });
  parts.push({ g: box(LANE.half * 2, LANE.top, run), p: [X, y0 + LANE.top / 2, (LANE.foul + LANE.deck) / 2], c: MAPLE_DEEP });
  parts.push({ g: box(0.02, LANE.top * 1.3, LANE.foul - LANE.hood), p: [X + side * (wide / 2 + 0.02), y0 + LANE.top * 0.65, (LANE.foul + LANE.hood) / 2], c: WALNUT });
  const bw = (LANE.half * 2) / LANE_BOARDS;
  const pineFrom = HEAD_PIN_Z + 0.42;
  const pineTo = LANE.foul - 1.35;
  const lengths: [number, number, string][] = [
    [LANE.deck, pineFrom, MAPLE],
    [pineFrom, pineTo, PINE],
    [pineTo, LANE.foul, MAPLE],
  ];
  lengths.forEach(([a, b, wood], k) => {
    for (let i = 0; i < LANE_BOARDS; i++) {
      parts.push({ g: lid(bw - 0.004, b - a), p: [X + (i + 0.5) * bw - LANE.half, y0 + LANE.top + 0.002, (a + b) / 2], c: tone(wood, side * 31 + k * 17 + i * 2.3, 0.075) });
    }
  });
  for (const z of [pineFrom, pineTo]) parts.push({ g: lid(LANE.half * 2, 0.012), p: [X, y0 + LANE.top + 0.004, z], c: MAPLE_DEEP });
  // The approach: a little wider than the lane, its own boards, dots for the feet, and the foul line.
  const apW = wide + 0.07;
  const apL = LANE.approach - LANE.foul;
  parts.push({ g: box(apW, LANE.top, apL), p: [X, y0 + LANE.top / 2, LANE.foul + apL / 2], c: MAPLE_DEEP });
  const aw = apW / (LANE_BOARDS + 2);
  for (let i = 0; i < LANE_BOARDS + 2; i++) {
    parts.push({ g: lid(aw - 0.004, apL), p: [X + (i + 0.5) * aw - apW / 2, y0 + LANE.top + 0.002, LANE.foul + apL / 2], c: tone(blend(MAPLE, WALNUT, 0.14), side * 7 + i * 3.1, 0.07) });
  }
  parts.push({ g: lid(apW, 0.03), p: [X, y0 + LANE.top + 0.004, LANE.foul], c: INK });
  for (let k = -2; k <= 2; k++) parts.push(disc(0.013, WALNUT, [X + k * 0.08, y0 + LANE.top + 0.004, LANE.foul + apL * 0.72], 6));
  // The arrows.
  for (let k = -3; k <= 3; k++) {
    parts.push({ g: arrowLid(0.034, 0.15), p: [X + k * (LANE.half / 3.9), y0 + LANE.top + 0.004, LANE.foul - 1.75 + Math.abs(k) * 0.14], c: WALNUT });
  }
  // The pit, and the hood over it: teal, a cream band round it, a dark front the pins and the ball go in under, a chrome lip, a star on top.
  parts.push({ g: lid(wide + 0.03, LANE.deck - LANE.hood + 0.02), p: [X, y0 + 0.004, (LANE.deck + LANE.hood) / 2], c: INK });
  const hoodL = LANE.hood - LANE.hoodEnd;
  const hz = (LANE.hood + LANE.hoodEnd) / 2;
  const hw = wide + 0.09;
  // Open at the front: a back, two sides and a top, so that what goes in under it is hidden by it and not by a painted face.
  parts.push({ g: box(hw, 0.05, hoodL), p: [X, y0 + LANE.hoodTop - 0.025, hz], c: TEAL });
  parts.push({ g: box(hw, LANE.hoodTop, 0.04), p: [X, y0 + LANE.hoodTop / 2, LANE.hoodEnd + 0.02], c: TEAL_DEEP });
  for (const e of [-1, 1]) parts.push({ g: box(0.035, LANE.hoodTop, hoodL), p: [X + e * (hw / 2 - 0.0175), y0 + LANE.hoodTop / 2, hz], c: TEAL_DEEP });
  parts.push({ g: box(hw + 0.01, 0.1, 0.03), p: [X, y0 + LANE.hoodTop - 0.07, LANE.hood + 0.012], c: CREAM });
  parts.push({ g: box(hw + 0.014, 0.022, 0.036), p: [X, y0 + LANE.hoodTop - 0.13, LANE.hood + 0.014], c: CHROME });
  parts.push({ g: lid(hw - 0.07, hoodL - 0.2), p: [X, y0 + 0.006, hz], c: INK });
  parts.push({ g: lid(hw - 0.1, 0.03), p: [X, y0 + LANE.hoodTop + 0.002, LANE.hoodEnd + 0.12], c: CREAM });
  parts.push({ g: starLid(5, 0.15, 0.062), p: [X, y0 + LANE.hoodTop + 0.003, hz - 0.04], c: '#d9b660' });
  // The ball return: a little teal hood the ball comes up out of, two chrome rails to carry it, a stop at their end.
  const rx = X + side * RETURN.dx;
  const hood = new THREE.CylinderGeometry(0.115, 0.115, 0.26, 10, 1, false, PI / 2, PI);
  hood.rotateX(PI / 2);
  parts.push({ g: hood, p: [rx, y0 + RETURN.top - 0.06, RETURN.mouth - 0.2], s: [1, 1.5, 1], c: TEAL });
  const mouth = new THREE.CircleGeometry(0.095, 10, 0, PI);
  parts.push({ g: mouth, p: [rx, y0 + RETURN.top - 0.06, RETURN.mouth - 0.068], s: [1, 1.5, 1], c: INK });
  parts.push({ g: box(0.25, RETURN.top - 0.06, 0.28), p: [rx, y0 + (RETURN.top - 0.06) / 2, RETURN.mouth - 0.2], c: TEAL_DEEP });
  const railEnd = SPARE_Z + BALL_R + 0.03;
  for (const e of [-1, 1]) {
    parts.push(rod([rx + e * 0.06, y0 + RETURN.top - 0.012, RETURN.mouth - 0.08], [rx + e * 0.06, y0 + RETURN.top - 0.012, railEnd], 0.013, CHROME, 0.013, 5));
    parts.push({ g: cyl(0.012, 0.012, RETURN.top, 5), p: [rx + e * 0.06, y0 + RETURN.top / 2, railEnd - 0.03], c: CHROME });
  }
  parts.push({ g: box(0.16, 0.05, 0.02), p: [rx, y0 + RETURN.top + 0.02, railEnd], c: CHROME });
  parts.push({ g: lid(0.2, railEnd - RETURN.mouth + 0.1), p: [rx, y0 + LANE.top + 0.005, (railEnd + RETURN.mouth) / 2], c: '#8f6a44' });
  parts.push(moved(ballParts(BALL_R, side < 0 ? BALLS[4] : BALLS[5], side + 3, 10, 7, 0.4, PI * 0.6), [rx, y0 + RETURN.top + BALL_R, SPARE_Z]));
  return parts;
}

/** The two outer lanes, standing still: one draw call for the pair, and the glint on their spare balls. */
export function LaneBeds() {
  const geo = useBuilt(() => fuse([...laneBedParts(-1), ...laneBedParts(1)]));
  const shine = useBuilt(() =>
    fuse([-1, 1].flatMap((side) => glintParts(BALL_R, [side * (LANE.x + RETURN.dx), GROUND + RETURN.top + BALL_R, SPARE_Z]))),
  );
  return (
    <group>
      <Fused geo={geo} rough={0.45} />
      <Shine geo={shine} />
    </group>
  );
}

/* ── what stands about the alley ──────────────────────────────────── */

/** Props are mounted on the tray's own zero (ThemedArena.tsx); the alley's floor is a hand lower. This stands a piece on the floor. */
function grounded(parts: Part[], yaw = 0): THREE.BufferGeometry {
  const g = fuse(parts);
  if (yaw) g.rotateY(yaw);
  g.translate(0, GROUND, 0);
  return g;
}

/** How many balls a rack of house balls holds on each of its two rails. */
export const HOUSE_BALLS = 4;

/**
 * A rack of house balls: a chrome frame with two pairs of rails, the
 * lower pair set forward of the upper so that from overhead both rows
 * show, four balls on each, no two alike. Its length is along x and
 * its lower row toward +z before it is turned.
 */
export function ballRackParts(seed: number): Part[] {
  const parts: Part[] = [];
  const L = 0.98;
  const r = 0.112;
  const rows: [number, number][] = [
    [0.36, -0.11],
    [0.17, 0.115],
  ];
  for (const e of [-1, 1]) {
    parts.push({ g: box(0.035, 0.5, 0.42), p: [e * (L / 2), 0.25, 0], c: CHROME });
    parts.push({ g: box(0.06, 0.03, 0.46), p: [e * (L / 2), 0.015, 0], c: '#8a9098' });
  }
  rows.forEach(([y, z], row) => {
    for (const o of [-1, 1]) parts.push(rod([-L / 2, y, z + o * 0.065], [L / 2, y, z + o * 0.065], 0.014, CHROME, 0.014, 5));
    for (let i = 0; i < HOUSE_BALLS; i++) {
      const k = row * HOUSE_BALLS + i;
      const hue = pick(BALLS, Math.floor(seed * 3) + k * 3 + row);
      const x = (i - (HOUSE_BALLS - 1) / 2) * (r * 2 + 0.012);
      parts.push(moved(ballParts(r, hue, seed + k * 1.7, 10, 7, 0.25 + jit(seed + k, 8) * 0.4, PI * 0.5 + (jit(seed + k, 9) - 0.5) * 2), [x, y + r + 0.004, z]));
    }
  });
  return parts;
}

export function BallRack({ seed, turn = 0 }: { seed: number; turn?: number }) {
  const geo = useBuilt(() => grounded(ballRackParts(seed), turn), [seed, turn]);
  return <Fused geo={geo} rough={0.35} />;
}

/** How many seats a row has in a strip, and in the band beyond the shoe counter. */
export const SEAT_ROW = { strip: 2, band: 3 } as const;

/**
 * A row of plastic seats, the molded kind bolted to a chrome beam: each
 * a scoop of color with a rolled front edge and a low back, coral,
 * teal and mustard turn about. They face +z before they are turned.
 * From overhead: a row of rounded squares, each with a paler hollow.
 */
export function seatParts(count: number, seed: number): Part[] {
  const parts: Part[] = [];
  const pitch = 0.265;
  const w = (count - 1) * pitch;
  parts.push({ g: box(w + 0.2, 0.035, 0.05), p: [0, 0.17, -0.01], c: CHROME });
  for (const e of [-1, 1]) {
    parts.push({ g: cyl(0.018, 0.018, 0.17, 6), p: [e * (w / 2 + 0.04), 0.085, -0.01], c: CHROME });
    parts.push({ g: box(0.04, 0.02, 0.26), p: [e * (w / 2 + 0.04), 0.01, 0], c: '#8a9098' });
  }
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * pitch;
    const hue = pick(SEATS, i + Math.floor(seed));
    const pale = blend(hue, '#f3ead6', 0.22);
    const deep = blend(hue, '#101018', 0.2);
    // The pan: a shallow scoop, a rolled lip along the front, a paler hollow where it has been sat in.
    parts.push({ g: ball(0.5, 10, 6), p: [x, 0.215, 0.01], s: [0.235, 0.07, 0.24], c: hue });
    parts.push({ g: ball(0.5, 8, 4), p: [x, 0.243, 0.0], s: [0.16, 0.022, 0.15], c: pale });
    parts.push({ g: cyl(0.02, 0.02, 0.2, 6), p: [x, 0.222, 0.12], r: [0, 0, PI / 2], c: deep });
    // The back: leaned, with a slot cut through it.
    parts.push({ g: box(0.225, 0.2, 0.032), p: [x, 0.33, -0.125], r: [-0.32, 0, 0], c: hue });
    parts.push({ g: box(0.11, 0.035, 0.036), p: [x, 0.34, -0.128], r: [-0.32, 0, 0], c: deep });
    parts.push({ g: cyl(0.016, 0.016, 0.225, 6), p: [x, 0.425, -0.157], r: [0, 0, PI / 2], c: pale });
  }
  return parts;
}

export function LaneSeats({ seed, count = SEAT_ROW.band, turn = 0 }: { seed: number; count?: number; turn?: number }) {
  const geo = useBuilt(() => grounded(seatParts(count, seed), turn), [seed, count, turn]);
  return <Fused geo={geo} rough={0.5} />;
}

/** A paper cup with a lid and a straw, standing on the origin. */
function cupParts(hue: string, seed: number): Part[] {
  const lean = jit(seed, 3) * PI * 2;
  return [
    { g: cyl(0.05, 0.038, 0.12, 10), p: [0, 0.06, 0], c: hue },
    { g: cyl(0.051, 0.05, 0.022, 10), p: [0, 0.075, 0], c: CREAM },
    { g: cyl(0.054, 0.054, 0.014, 10), p: [0, 0.126, 0], c: '#efe8d8' },
    rod([0.012, 0.12, 0.008], [0.012 + Math.cos(lean) * 0.035, 0.21, 0.008 + Math.sin(lean) * 0.035], 0.007, '#d9d0bc', 0.007, 4),
  ];
}

/**
 * The snack table: a round table with a pale top and a chrome edge on
 * one fat leg, and on it a pizza on its tray with a slice lifted out
 * onto a paper plate, two cups of soda with straws, and a napkin.
 */
export function snackTableParts(seed: number): Part[] {
  const H = 0.36;
  const R = 0.42;
  const parts: Part[] = [
    { g: cyl(0.2, 0.24, 0.03, 14), p: [0, 0.015, 0], c: '#8a9098' },
    { g: cyl(0.045, 0.045, H - 0.04, 8), p: [0, H / 2, 0], c: CHROME },
    { g: cyl(R, R, 0.035, 26), p: [0, H - 0.0175, 0], c: '#cbbfa6' },
    { g: hoop(R, 0.016, 26, 5), p: [0, H - 0.014, 0], c: CHROME },
  ];
  // The pizza: its tray, the crust, the cheese, rounds of pepperoni; one slice is gone from it.
  const px = -0.08;
  const pz = -0.05;
  const pr = 0.235;
  parts.push({ g: cyl(pr + 0.03, pr + 0.03, 0.01, 22), p: [px, H + 0.005, pz], c: '#9aa0a8' });
  const gone = 0.8;
  const from = 0.25 + jit(seed, 1) * 0.6;
  const pie = (r: number, c: string, y: number): Part => {
    const g = new THREE.CircleGeometry(r, 20, from + gone, PI * 2 - gone);
    g.rotateX(-PI / 2);
    return { g, p: [px, y, pz], c };
  };
  parts.push(pie(pr, '#c98a48', H + 0.014));
  parts.push(pie(pr * 0.88, '#e3b65a', H + 0.018));
  for (let i = 0; i < 9; i++) {
    const a = from + gone + 0.3 + (i / 9) * (PI * 2 - gone - 0.5);
    const d = pr * (i % 2 ? 0.34 : 0.66);
    // CircleGeometry turned to lie flat measures its angle from +x toward -z.
    parts.push(disc(0.03, '#a8483e', [px + Math.cos(a) * d, H + 0.022, pz - Math.sin(a) * d], 7));
  }
  // The slice, on a paper plate at the edge of the table.
  parts.push(disc(0.12, '#e3dbc8', [0.24, H + 0.004, 0.17], 14));
  parts.push(moved(sliceParts(0.2), [0.25, H + 0.008, 0.19], 0.9));
  parts.push(moved(cupParts(CORAL, seed + 1), [0.23, H, -0.2]));
  parts.push(moved(cupParts(TEAL, seed + 2), [-0.2, H, 0.27]));
  parts.push({ g: lid(0.1, 0.1), p: [0.02, H + 0.004, 0.3], r: [0, 0.5, 0], c: '#e9e2d0' });
  return parts;
}

export function SnackTable({ seed }: { seed: number }) {
  const geo = useBuilt(() => grounded(snackTableParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.6} />;
}

/** A plush bear sitting on the origin, facing +z: from overhead a round head with two ears and a pale muzzle, a round belly under it. */
function bearParts(hue: string, size = 1): Part[] {
  const pale = blend(hue, '#f3ead6', 0.5);
  const k = size;
  const parts: Part[] = [
    { g: ball(0.07 * k, 8, 6), p: [0, 0.07 * k, 0], s: [1, 1, 0.9], c: hue },
    { g: ball(0.058 * k, 9, 6), p: [0, 0.165 * k, 0.012 * k], c: hue },
    { g: ball(0.026 * k, 6, 4), p: [0, 0.155 * k, 0.058 * k], c: pale },
    { g: ball(0.04 * k, 6, 4), p: [0, 0.07 * k, 0.05 * k], s: [1, 1, 0.5], c: pale },
  ];
  for (const e of [-1, 1]) {
    parts.push({ g: ball(0.024 * k, 6, 4), p: [e * 0.045 * k, 0.215 * k, 0.005 * k], c: hue });
    parts.push({ g: ball(0.028 * k, 6, 4), p: [e * 0.07 * k, 0.03 * k, 0.05 * k], c: hue });
  }
  return parts;
}

/** A rubber duck on the origin, facing +z: a body, a head, a bill. */
function duckParts(size = 1): Part[] {
  const k = size;
  return [
    { g: ball(0.5, 8, 5), p: [0, 0.04 * k, 0], s: [0.1 * k, 0.08 * k, 0.13 * k], c: '#d9bc4a' },
    { g: ball(0.038 * k, 7, 5), p: [0, 0.1 * k, 0.04 * k], c: '#d9bc4a' },
    { g: ball(0.5, 5, 4), p: [0, 0.095 * k, 0.085 * k], s: [0.04 * k, 0.018 * k, 0.04 * k], c: '#c97a44' },
  ];
}

/**
 * The prize shelf: three steps of shelf, each lower and further forward
 * than the one behind so that from overhead all three show, set out
 * with what the tickets buy: plush bears along the top, bouncy balls
 * and star wands in the middle, rubber ducks and spinning tops along
 * the front. A counter anyone can reach: no glass and no claw.
 */
export function prizeShelfParts(seed: number): Part[] {
  const parts: Part[] = [];
  const W = 1.5;
  const steps: [number, number][] = [
    [0.62, -0.24],
    [0.42, 0.0],
    [0.22, 0.24],
  ];
  steps.forEach(([y, z], k) => {
    parts.push({ g: box(W, y, 0.25), p: [0, y / 2, z], c: k === 1 ? TEAL_DEEP : TEAL });
    parts.push({ g: box(W + 0.02, 0.03, 0.27), p: [0, y, z], c: '#d9cdb4' });
    parts.push({ g: card(W, 0.03), p: [0, y - 0.07, z + 0.127], c: CREAM });
  });
  for (const e of [-1, 1]) parts.push({ g: box(0.04, 0.66, 0.76), p: [e * (W / 2 + 0.02), 0.33, 0], c: WALNUT });
  // A star on the front of each step.
  for (let i = 0; i < 5; i++) parts.push({ g: starShape(4, 0.05, 0.02), p: [(i - 2) * 0.3, 0.1, 0.368], c: '#d9b660' });
  // The top: bears, each its own color.
  const bears = ['#b98a5e', '#c9a0a8', '#8fa6b8', '#d9c9a8', '#a8866a'];
  bears.forEach((hue, i) => parts.push(moved(bearParts(hue, 1.12), [(i - 2) * 0.29, 0.635, -0.24], (jit(seed + i, 1) - 0.5) * 0.5)));
  // The middle: bouncy balls with a band round them, and star wands laid down.
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.24;
    if (i % 3 === 2) {
      parts.push(rod([x - 0.02, 0.445, 0.07], [x + 0.03, 0.445, -0.06], 0.008, '#d9d0bc', 0.008, 4));
      parts.push({ g: starLid(5, 0.05, 0.021), p: [x + 0.035, 0.45, -0.075], c: '#d9b660' });
    } else {
      const hue = pick(BALLS, i * 3 + Math.floor(seed));
      parts.push({ g: ball(0.058, 9, 6), p: [x, 0.493, 0], c: hue });
      parts.push({ g: hoop(0.059, 0.008, 10, 4), p: [x, 0.493, 0], r: [0.5, 0, 0.3], c: CREAM });
    }
  }
  // The front: ducks and tops.
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.24;
    if (i % 2) {
      parts.push(moved(duckParts(1.05), [x, 0.235, 0.24], (jit(seed + i, 2) - 0.5) * 0.9));
    } else {
      parts.push({ g: cyl(0.055, 0.008, 0.07, 10), p: [x, 0.27, 0.24], c: i % 4 ? CORAL : PLUM });
      parts.push({ g: flatRing(0.022, 0.04, 10), p: [x, 0.3065, 0.24], c: CREAM });
      parts.push({ g: cyl(0.008, 0.008, 0.05, 5), p: [x, 0.33, 0.24], c: CHROME });
    }
  }
  return parts;
}

export function PrizeShelf({ seed }: { seed: number }) {
  const geo = useBuilt(() => grounded(prizeShelfParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.7} />;
}

/**
 * The jukebox: a walnut cabinet with a round top, chrome down its
 * sides, three arches of colored tube over a window with a record on
 * its turntable, and a grille of cream bars below. Seen from the
 * front and a little above, which is how the camera sees what stands
 * beyond the shoe counter.
 */
export function jukeboxParts(): Part[] {
  const parts: Part[] = [];
  const W = 0.62;
  const D = 0.36;
  const H = 0.62;
  parts.push({ g: box(W, H, D), p: [0, H / 2, 0], c: WALNUT });
  const crown = new THREE.CylinderGeometry(W / 2, W / 2, D, 16, 1, false, PI / 2, PI);
  crown.rotateX(PI / 2);
  parts.push({ g: crown, p: [0, H, 0], c: WALNUT });
  parts.push({ g: box(W + 0.06, 0.05, D + 0.05), p: [0, 0.025, 0], c: '#4a3122' });
  const face = D / 2 + 0.004;
  // The arches of tube, over the top and down each side.
  const arches: [number, string][] = [
    [W / 2 - 0.035, '#e08a78'],
    [W / 2 - 0.085, '#e6c268'],
    [W / 2 - 0.135, '#58b4ae'],
  ];
  for (const [r, c] of arches) {
    parts.push({ g: new THREE.TorusGeometry(r, 0.02, 4, 12, PI), p: [0, H, face], c });
    for (const e of [-1, 1]) parts.push({ g: box(0.04, H - 0.3, 0.03), p: [e * r, 0.3 + (H - 0.3) / 2, face], c });
  }
  // The window: a record on its turntable, the arm across it.
  parts.push({ g: coin(0.15, 16), p: [0, H - 0.02, face], c: '#23223c' });
  parts.push({ g: coin(0.105, 14), p: [0, H - 0.03, face + 0.002], c: INK });
  parts.push({ g: coin(0.035, 10), p: [0, H - 0.03, face + 0.004], c: CORAL });
  parts.push({ g: card(0.012, 0.13), p: [0.09, H + 0.02, face + 0.005], r: [0, 0, 0.5], c: CHROME });
  // The grille.
  parts.push({ g: card(W - 0.12, 0.22), p: [0, 0.17, face], c: '#3a2a20' });
  for (let i = 0; i < 6; i++) parts.push({ g: card(0.022, 0.2), p: [(i - 2.5) * 0.08, 0.17, face + 0.002], c: '#d9c9a0' });
  parts.push({ g: card(W - 0.1, 0.03), p: [0, 0.3, face + 0.002], c: CHROME });
  // Chrome down the corners, and the top of the round: a strip of it over the crown.
  for (const e of [-1, 1]) parts.push({ g: box(0.03, H, 0.03), p: [e * (W / 2), H / 2, D / 2], c: CHROME });
  const strip = new THREE.CylinderGeometry(W / 2 + 0.006, W / 2 + 0.006, 0.07, 16, 1, true, PI / 2, PI);
  strip.rotateX(PI / 2);
  parts.push({ g: strip, p: [0, H, 0], c: CHROME });
  return parts;
}

export function Jukebox() {
  const geo = useBuilt(() => grounded(jukeboxParts()));
  return <Fused geo={geo} rough={0.5} />;
}
