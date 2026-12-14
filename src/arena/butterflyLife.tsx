import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RETREAT_POOL, RETREAT_PROPS } from '../game/stations';
import { TUNING } from '../game/tuning';
import { APART, ball, BESIDE, box, butterflyPerches, cyl, fuse, fuseAll, hoop, Part, Perch, ROOF_TOP, useFused, V3, WING_REACH } from './butterflyhouseBoard';
import { Instanced, Placement } from './Instanced';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import { ARENA_THEMES } from './themeData';

/**
 * The Butterfly House's life, Season 5 of the pass, Wind & Wings (built
 * 11 Dec 2026): butterflies of many colours fluttering from flower to
 * flower and sitting on them with their wings slowly opening and
 * closing; a gardener in a straw hat walking the strips with a watering
 * can, stopping at each bed to water it; the light of the roof panes
 * lying on the ground in slanted bands that drift; and, at the
 * retreat, a small fountain bubbling beside a bench, with an orange
 * tree in a white tub behind it.
 *
 * NOTHING IS EVER OVER THE TRAY but light (three faint bands of it lie
 * on the tiles and slide). Every butterfly keeps to one side of
 * the board: its flowers are all beyond the left wall, or all beyond
 * the right, or all behind the far wall, or all in front of the near
 * one, and a straight flight between two places on the same side of a
 * line stays on that side of it. The gardener's path is outside the
 * beds, and he turns round at each near end instead of crossing the
 * retreat (tests/butterflyhouse.test.ts walks both).
 *
 * NO TWO BUTTERFLIES SIT TOGETHER, and none sits with a wing in the
 * glass: the places they land are dealt out, three or four to a round
 * and no place to two rounds, the butterflies go round in pairs half a
 * round apart, and a place lower than the walls' roofs is always a
 * wing's reach out from the wall (butterflyRounds, and butterflyPerches
 * in butterflyhouseBoard.tsx).
 *
 * Everything moves on scenery ticks that allocate nothing
 * (sceneryClock.ts). The butterflies are three instanced draws however
 * many there are, the gardener is three, and everything that stands
 * still is one fused geometry (butterflyhouseBoard.tsx). Nothing here
 * knows about the dice: a butterfly lands because its own clock says so.
 */

/** A repeatable 0..1 for butterfly `i`, channel `k`. Never random. */
const jit = (i: number, k: number): number => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** From heading `a` toward heading `b` the short way round. */
const turnToward = (a: number, b: number, t: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

/* ── the retreat's fountain and bench ─────────────────────────────── */

/**
 * Bottom middle of the frame, behind the pads, where the camera still
 * sees it, and clear of the tub that stands behind it (RETREAT_PROPS).
 */
export const FOUNTAIN = { x: 0, z: 7.15, r: 0.42 } as const;
const BENCH = { x: 1.8, z: 7.36 } as const;

/**
 * A plate of cut fruit on a stand, which is how a butterfly house feeds
 * its butterflies: against the left wall, between a bed and the orchid.
 * The plate is at the gardener's chest: under the brim of his hat and
 * over the can in his hand, both of which come past it wider than the
 * gap it stands in (GARDENER, below).
 */
export const FEEDER = { x: -3.0, y: 0.5, z: 1.66, r: 0.18 } as const;

/* ── the gardener's path ──────────────────────────────────────────── */

/**
 * A U round the outside of the tray: down the left strip, across the
 * back between the jail and the far beds, and up the right strip. It
 * stops short of the retreat's posts at both near ends, where the
 * gardener turns round and goes back the way he came.
 */
export const LANE = { x: 3.36, near: 3.5, far: -7.6, r: 0.6 } as const;
const STRAIGHT = LANE.near - (LANE.far + LANE.r);
const QUARTER = (Math.PI / 2) * LANE.r;
const ACROSS = 2 * (LANE.x - LANE.r);
export const LANE_LENGTH = 2 * STRAIGHT + 2 * QUARTER + ACROSS;

/** The point `s` along the path, into `out`; returns the heading when walking forward. */
export function alongLane(s: number, out: THREE.Vector3): number {
  let d = Math.min(Math.max(s, 0), LANE_LENGTH);
  if (d < STRAIGHT) {
    out.set(-LANE.x, 0, LANE.near - d);
    return Math.PI;
  }
  d -= STRAIGHT;
  if (d < QUARTER) {
    const a = d / LANE.r;
    out.set(-LANE.x + LANE.r - Math.cos(a) * LANE.r, 0, LANE.far + LANE.r - Math.sin(a) * LANE.r);
    return Math.PI - a;
  }
  d -= QUARTER;
  if (d < ACROSS) {
    out.set(-LANE.x + LANE.r + d, 0, LANE.far);
    return Math.PI / 2;
  }
  d -= ACROSS;
  if (d < QUARTER) {
    const a = d / LANE.r;
    out.set(LANE.x - LANE.r + Math.sin(a) * LANE.r, 0, LANE.far + LANE.r - Math.cos(a) * LANE.r);
    return Math.PI / 2 - a;
  }
  d -= QUARTER;
  out.set(LANE.x, 0, LANE.far + LANE.r + d);
  return 0;
}

/** Where along the path each bed against a wall is, and which way the gardener faces to water it. */
export function wateringStops(): { s: number; face: number }[] {
  const stops: { s: number; face: number }[] = [];
  for (const p of ARENA_THEMES.butterflyhouse.props) {
    if (p.kind !== 'borderBed' || Math.abs(p.x) > 3.2 || p.z > LANE.near - 0.4) continue;
    if (p.x < 0) stops.push({ s: LANE.near - p.z, face: Math.PI / 2 });
    else stops.push({ s: STRAIGHT + QUARTER + ACROSS + QUARTER + (p.z - (LANE.far + LANE.r)), face: -Math.PI / 2 });
  }
  return stops.sort((a, b) => a.s - b.s);
}

const WALK = 0.42;
const WATER = 6;
const TURN = 2.4;

/** The gardener is drawn this many times the size his parts are written at. */
const MAN = 1.25;
/** His straw hat's brim: how wide it is and how high, before MAN. */
const BRIM = 0.175;
const BRIM_Y = 0.492;
/** How far he leans to either side as he steps. */
const SWAY = 0.035;

/**
 * How much room the gardener takes up, for whatever stands beside his
 * path. He is not a post: the brim of his hat is half as wide again as
 * he is, and it swings a little further with every step.
 *
 * - `hat`: how far the edge of the brim comes from the middle of the
 *   path, sway and all. Anything as high as the brim has to be further
 *   off than this.
 * - `brim`: the underside of the brim at its lowest. Anything lower
 *   than this he passes with his hat over it.
 * - `can`: the top of the can in his hand at its highest, as he walks.
 */
export const GARDENER = {
  hat: BRIM * MAN + SWAY * BRIM_Y * MAN,
  brim: (BRIM_Y - 0.008) * MAN - SWAY * BRIM * MAN,
  can: 0.32 * MAN + 0.03,
} as const;

/** The gardener's day as a list of legs: [seconds it lasts, from, to, kind, facing]. kind 0 walk, 1 water, 2 turn round. */
export function gardenerLegs(): { legs: Float32Array; count: number; total: number } {
  const stops = wateringStops();
  const rows: number[] = [];
  const add = (seconds: number, from: number, to: number, kind: number, face: number) => rows.push(seconds, from, to, kind, face);
  let at = 0;
  add(TURN, 0, 0, 2, 0);
  for (const stop of stops) {
    add((stop.s - at) / WALK, at, stop.s, 0, 0);
    add(WATER, stop.s, stop.s, 1, stop.face);
    at = stop.s;
  }
  add((LANE_LENGTH - at) / WALK, at, LANE_LENGTH, 0, 0);
  add(TURN, LANE_LENGTH, LANE_LENGTH, 2, 0);
  at = LANE_LENGTH;
  // And back again, giving each bed a shorter second drink on the way.
  for (const stop of [...stops].reverse()) {
    add((at - stop.s) / WALK, at, stop.s, 0, 0);
    add(WATER * 0.7, stop.s, stop.s, 1, stop.face);
    at = stop.s;
  }
  add(at / WALK, at, 0, 0, 0);
  let total = 0;
  for (let i = 0; i < rows.length; i += 5) total += rows[i];
  return { legs: Float32Array.from(rows), count: rows.length / 5, total };
}

const G = new THREE.Vector3();
const DROPS = 7;

function Gardener() {
  const body = useRef<THREE.Group | null>(null);
  const can = useRef<THREE.Mesh | null>(null);
  const drops = useRef<THREE.InstancedMesh | null>(null);
  const plan = useMemo(gardenerLegs, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  const tick = useMemo(
    () => (t: number) => {
      const g = body.current;
      if (!g) return;
      let tt = ((t + 4) % plan.total + plan.total) % plan.total;
      let k = 0;
      while (k < plan.count - 1 && tt >= plan.legs[k * 5]) {
        tt -= plan.legs[k * 5];
        k++;
      }
      const seconds = plan.legs[k * 5];
      const from = plan.legs[k * 5 + 1];
      const to = plan.legs[k * 5 + 2];
      const kind = plan.legs[k * 5 + 3];
      const face = plan.legs[k * 5 + 4];
      const u = seconds > 0 ? tt / seconds : 0;
      const s = from + (to - from) * u;
      const forward = alongLane(s, G);
      // Which way he was last walking: the leg before a stop says.
      let back = to < from;
      if (kind !== 0) {
        const prev = k > 0 ? k - 1 : plan.count - 1;
        back = plan.legs[prev * 5 + 2] < plan.legs[prev * 5 + 1];
      }
      const walking = forward + (back ? Math.PI : 0);
      let heading = walking;
      let pour = 0;
      if (kind === 1) {
        const turned = smooth(0, 0.8, tt) * smooth(seconds, seconds - 0.8, tt);
        heading = turnToward(walking, face, turned);
        pour = smooth(1.0, 1.7, tt) * smooth(seconds - 1.0, seconds - 1.7, tt);
      } else if (kind === 2) {
        heading = turnToward(walking, walking + Math.PI - 0.001, smooth(0.2, seconds - 0.2, tt));
      }
      const step = kind === 0 ? s * 9 : 0;
      g.position.set(G.x, Math.abs(Math.sin(step)) * 0.018, G.z);
      g.rotation.set(0, heading, Math.sin(step) * SWAY);
      if (can.current) can.current.rotation.x = pour * 0.75;
      const m = drops.current;
      if (m) {
        for (let i = 0; i < DROPS; i++) {
          const v = (t * 1.1 + i / DROPS) % 1;
          o.position.set(0.1 + Math.sin(i * 2.4) * 0.012 * v, 0.31 - 0.17 * v * v, 0.34 + 0.13 * v);
          o.scale.setScalar(pour * (0.012 + 0.004 * (i % 2)));
          o.updateMatrix();
          m.setMatrixAt(i, o.matrix);
        }
        m.instanceMatrix.needsUpdate = true;
      }
    },
    [plan, o],
  );
  useSceneryTick(tick);
  // In place from the first frame, not at the origin until the first tick.
  useLayoutEffect(() => tick(0), [tick]);
  // Everything he is made of that does not move against the rest of him
  // is one geometry, and the can in his hand another: three draws with
  // the water, not sixteen.
  const figure = useFused(() => {
    const SHIRT = '#f1ead8';
    const APRON = '#4f8463';
    return fuse([
      // Boots and trousers.
      { g: box(0.055, 0.14, 0.07), p: [-0.045, 0.07, 0], c: '#5a4a3a' },
      { g: box(0.055, 0.14, 0.07), p: [0.045, 0.07, 0], c: '#5a4a3a' },
      // A cream shirt and a long green apron with a bib.
      { g: new THREE.CapsuleGeometry(0.085, 0.14, 4, 10), p: [0, 0.25, 0], c: SHIRT },
      { g: box(0.13, 0.24, 0.05), p: [0, 0.21, 0.062], c: APRON },
      { g: box(0.08, 0.07, 0.035), p: [0, 0.34, 0.07], c: APRON },
      { g: ball(0.068, 10, 8), p: [0, 0.44, 0], c: '#e8c4a0' },
      // The straw hat: the widest thing on him, which is what the camera sees.
      { g: cyl(BRIM - 0.01, BRIM, 0.016, 16), p: [0, BRIM_Y, 0], c: '#e6cb86' },
      { g: cyl(0.075, 0.088, 0.065, 12), p: [0, 0.53, 0], c: '#dcbd72' },
      { g: cyl(0.091, 0.091, 0.02, 12), p: [0, 0.508, 0], c: '#7a4a5c' },
      // One arm at his side, the other out in front with the can.
      { g: new THREE.CapsuleGeometry(0.026, 0.13, 3, 6), p: [-0.105, 0.25, 0], r: [0, 0, 0.12], c: SHIRT },
      { g: new THREE.CapsuleGeometry(0.026, 0.14, 3, 6), p: [0.1, 0.31, 0.09], r: [1.25, 0, 0], c: SHIRT },
    ]);
  }, []);
  const tin = useFused(
    () =>
      fuse([
        { g: cyl(0.055, 0.06, 0.1, 10), c: '#a9b8b4' },
        { g: cyl(0.011, 0.017, 0.15, 6), p: [0, 0.03, 0.09], r: [1.05, 0, 0], c: '#a9b8b4' },
        { g: cyl(0.032, 0.012, 0.026, 8), p: [0, 0.068, 0.155], r: [1.05, 0, 0], c: '#8fa09c' },
        { g: hoop(0.045, 0.007, 10, Math.PI), p: [0, 0.05, 0], r: [0, Math.PI / 2, 0], c: '#8fa09c' },
      ]),
    [],
  );
  return (
    <group ref={body} scale={MAN}>
      <mesh geometry={figure}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.9} />
      </mesh>
      <mesh ref={can} geometry={tin} position={[0.1, 0.27, 0.2]}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.45} metalness={0.45} />
      </mesh>
      <instancedMesh ref={drops} args={[undefined, undefined, DROPS]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 5]} />
        <meshBasicMaterial color="#d8f1fb" />
      </instancedMesh>
    </group>
  );
}

/* ── the butterflies ──────────────────────────────────────────────── */

/**
 * [wing, its dark edge, how long the wing is, how deep]. Soft colours,
 * and none of them a die's face colour. One wing is drawn (wingShapes);
 * stretched or shortened it is eight kinds of butterfly: the big broad
 * blue one, the long narrow-winged ones, the small round white.
 */
export const SPECIES: [string, string, number, number][] = [
  ['#ee9a48', '#2a2228', 1.0, 1.0],
  ['#48a8f0', '#1f2a3a', 1.12, 1.12],
  ['#f6e27a', '#3a3028', 0.95, 1.16],
  ['#f08ab8', '#5a2a48', 0.9, 0.9],
  ['#ffffff', '#6a6e6e', 0.84, 0.96],
  ['#b99af0', '#3a2a5a', 1.0, 0.85],
  ['#8fe08a', '#243a2a', 1.2, 0.78],
  ['#f6a23c', '#2a2228', 1.14, 0.8],
];

/**
 * Behind the far wall and in front of the near one stand the coloured
 * figures, in the jail and on the pads. Only the white, the pink and the
 * pale blue butterflies fly there, so none can be taken for a figure.
 */
export const CALM = [4, 3, 1] as const;

export { WING_REACH };

/** Which side of the board a butterfly keeps to. */
type Side = 'left' | 'right' | 'far' | 'near';

const { innerDepth, wallThickness } = TUNING.tray;
const OUT_Z = innerDepth / 2 + wallThickness;

/**
 * How near the middle of the board a butterfly's body may come: a
 * wing's reach and a little outside the inner faces of the walls, so
 * that no wing is ever over the floor. `low` is how near it may come to
 * a long wall once it is down beside the glass (`eave` and below)
 * instead of above the roof (ROOF_TOP and above).
 */
const KEEP = { side: 2.625, far: -4.98, near: 4.925, low: BESIDE, eave: ROOF_TOP - 0.25 } as const;

const onSide = (p: Perch, side: Side): boolean =>
  side === 'left' ? p[0] <= -KEEP.side : side === 'right' ? p[0] >= KEEP.side : side === 'far' ? p[2] <= KEEP.far : p[2] >= KEEP.near;

/**
 * Every place a butterfly may land: the board's own (butterflyPerches)
 * and the two that belong to this file, which are the best of them. A
 * half orange on the plate of fruit, the path side of it; and the rim
 * of the fountain's upper bowl, the side the camera sees. (Not the lily
 * pads on the retreat's pool: the way to them is through the figure on
 * the end pad.) Then anything closer than APART to a place already on
 * the list is left off it, so two butterflies sitting are never on top
 * of one another.
 */
export function landingPlaces(): Perch[] {
  const all: Perch[] = [
    ...butterflyPerches(),
    [Math.min(FEEDER.x - 0.07, -BESIDE), FEEDER.y + 0.05, FEEDER.z - 0.04],
    [FOUNTAIN.x + 0.06, 0.455, FOUNTAIN.z - 0.165],
  ];
  const out: Perch[] = [];
  for (const p of all) {
    if (out.every((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) >= APART)) out.push(p);
  }
  return out;
}

/** One butterfly's round: the flowers it visits, in order, and how long each rest and flight lasts. */
export interface Round {
  side: Side;
  stops: Perch[];
  rest: number[];
  fly: number[];
  /** The way it faces while sitting on stop j: the way it flew in. */
  facing: number[];
  period: number;
  offset: number;
  size: number;
  species: number;
}

export const BUTTERFLIES = 22;
/** They go about in pairs: eleven rounds, two butterflies on each. */
export const ROUNDS = BUTTERFLIES / 2;

/** The outline of the drawn wing, as points, lying flat with its root at the origin. */
export function wingOutline(): THREE.Vector2[] {
  return wingShapes().edge.getPoints(12);
}

/**
 * Every butterfly's round, worked out once from hashes of its number.
 *
 * NO TWO EVER SIT IN THE SAME PLACE. The first version let each pick
 * its own flowers from its side of the board, and half the time two or
 * three were sitting on one point, fused into one thing with six wings.
 * Now the landing places are dealt out like cards: each of the eleven
 * rounds is three or four places that no other round has. Two
 * butterflies of different kinds share each round, and the second
 * flies it exactly half a round behind the first, so when one is
 * sitting, its partner is on another of their flowers or in the air.
 * (Half a round is always longer than the longest rest on it: a rest is
 * 9 seconds at most, and the other two rests and three flights come to
 * 14 at least.) Eleven rounds want thirty-eight places; sixty-six, for
 * twenty-two butterflies each with flowers of its own, the board does
 * not have, not without lining them up along the roof like sparrows.
 */
export function butterflyRounds(): Round[] {
  const all = landingPlaces();
  const sides: Side[] = ['left', 'right', 'left', 'right', 'far', 'left', 'right', 'near', 'left', 'right', 'far'];
  const outline = wingOutline();
  const taken = new Set<Perch>();
  const dealt: Perch[][] = sides.map(() => []);
  /**
   * The places on one side of the board, shuffled by hash and dealt
   * round its rounds a card at a time, the ones for which `later` is
   * true going to the bottom of the pack.
   */
  const deal = (side: Side, later: (p: Perch) => boolean) => {
    const mine = sides.map((_, c) => c).filter((c) => sides[c] === side);
    const pack = all
      .filter((p) => !taken.has(p) && onSide(p, side))
      .map((p, k) => ({ p, key: jit(mine[0], 100 + k) + (later(p) ? 1 : 0) }))
      .sort((a, b) => a.key - b.key)
      .map((o) => o.p);
    let turn = 0;
    for (const p of pack) {
      // The next of this side's rounds that still wants a place: three for one round, four for the next.
      let c = -1;
      for (let k = 0; k < mine.length && c < 0; k++) {
        const next = mine[(turn + k) % mine.length];
        if (dealt[next].length < 3 + (next % 2)) c = next;
      }
      if (c < 0) break;
      dealt[c].push(p);
      taken.add(p);
      turn = mine.indexOf(c) + 1;
    }
  };
  // The two ends first, and for them a place a long side could also use
  // comes last: behind the far wall and in front of the near one there
  // are enough that no long side can reach.
  const shared = (p: Perch): boolean => Math.abs(p[0]) >= KEEP.side;
  deal('far', shared);
  deal('near', shared);
  // Then the long sides, flowers before roof: the finials and the
  // clipped box balls are dealt last, so every round has flowers on it
  // and none is spent wholly on the ridge.
  const roof = (p: Perch): boolean => p[1] > ROOF_TOP && Math.abs(p[0]) < BESIDE;
  deal('left', roof);
  deal('right', roof);
  const rounds: Round[] = [];
  let calm = 0;
  let wild = 0;
  for (let i = 0; i < BUTTERFLIES; i++) {
    const c = i % ROUNDS;
    const second = i >= ROUNDS;
    const side = sides[c];
    // Counted separately, so every kind flies somewhere along the long
    // walls; and the second of a pair is never the kind the first is.
    const species =
      side === 'far' || side === 'near'
        ? CALM[(calm++ + (second ? 1 : 0)) % CALM.length]
        : (wild++ + (second ? 3 : 0)) % SPECIES.length;
    const stops = dealt[c];
    const n = stops.length;
    const rest: number[] = [];
    const fly: number[] = [];
    const facing: number[] = [];
    let period = 0;
    for (let j = 0; j < n; j++) {
      const a = stops[j];
      const b = stops[(j + 1) % n];
      const from = stops[(j + n - 1) % n];
      // By the round's number, not the butterfly's: the two of a pair keep the same time.
      rest.push(3.5 + jit(c, 20 + j) * 5.5);
      fly.push(Math.max(2.4, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.8));
      facing.push(Math.atan2(a[0] - from[0], a[2] - from[2]));
      period += rest[j] + fly[j];
    }
    // No two the same size, and none so big that any part of its wing
    // is further than WING_REACH from its body: measured round the
    // outline, since the tip of the fore wing is further off than the
    // wing is long.
    const [, , long, deep] = SPECIES[species];
    let furthest = 0;
    for (const o of outline) furthest = Math.max(furthest, Math.hypot(o.x * long, o.y * deep));
    const size = Math.min(1 + jit(i, 10) * 0.45, WING_REACH / furthest);
    rounds.push({ side, stops, rest, fly, facing, period, offset: jit(c, 9) * period + (second ? period / 2 : 0), size, species });
  }
  return rounds;
}

/**
 * Where butterfly `r` is at second `t` of its round, into `out`; returns
 * 0 while it sits, and otherwise how far through a flight it is (0 to 1).
 * `leg` receives the stop it is at or has just left.
 */
const LEG = { j: 0 };
/** How far out from the line of its two flowers a butterfly swings in the middle of a flight. */
const BOW = 0.32;
export function butterflyAt(r: Round, i: number, t: number, out: THREE.Vector3): number {
  let tt = ((t + r.offset) % r.period + r.period) % r.period;
  const n = r.stops.length;
  let j = 0;
  for (; j < n; j++) {
    if (tt < r.rest[j]) {
      const p = r.stops[j];
      out.set(p[0], p[1], p[2]);
      LEG.j = j;
      return 0;
    }
    tt -= r.rest[j];
    if (tt < r.fly[j]) break;
    tt -= r.fly[j];
  }
  if (j === n) j = n - 1;
  LEG.j = j;
  const a = r.stops[j];
  const b = r.stops[(j + 1) % n];
  const u = Math.min(0.9999, Math.max(0.0001, tt / r.fly[j]));
  const e = u * u * (3 - 2 * u);
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dz) || 1;
  // Up and over, with the dither a butterfly flies with: side to side
  // and up and down, fading to nothing as it comes in to land.
  const open = Math.sin(Math.PI * u);
  const side = Math.sin(tt * 2.3 + i * 1.7) * 0.2 * open;
  const hop = Math.sin(tt * 5.1 + i) * 0.07 * open;
  let x = a[0] + dx * e + (-dz / len) * side;
  let z = a[2] + dz * e + (dx / len) * side;
  const y = a[1] + (b[1] - a[1]) * e + open * (0.3 + len * 0.05) + hop;
  // The places on one side of the board lie almost in a line along it,
  // and a straight flight from one to another goes through whoever is
  // sitting between them. So every flight swings out, away from the
  // board, and passes them on the outside.
  const bow = BOW * open;
  if (r.side === 'left') x -= bow;
  else if (r.side === 'right') x += bow;
  else if (r.side === 'far') z -= bow;
  else z += bow;
  if (r.side === 'far') z = Math.min(z, KEEP.far);
  else if (r.side === 'near') z = Math.max(z, KEEP.near);
  else {
    // Above the roof a butterfly may be over the wall's top. Coming down
    // past the eave it swings out round the glass, not through it, and
    // while it is low beside a wall it keeps a wing's reach off it.
    const low = smooth(ROOF_TOP, KEEP.eave, y) * smooth(OUT_Z + 0.75, OUT_Z + 0.45, Math.abs(z));
    const keep = KEEP.side + (KEEP.low - KEEP.side) * low;
    x = r.side === 'left' ? Math.min(x, -keep) : Math.max(x, keep);
  }
  out.set(x, y, z);
  return u;
}

/** One wing, lying flat, its root on the body: the dark outline, and the two coloured panels let into it. */
function wingShapes(): { edge: THREE.Shape; panels: THREE.Shape[] } {
  const edge = new THREE.Shape();
  edge.moveTo(0.012, 0.045);
  edge.bezierCurveTo(0.05, 0.13, 0.13, 0.165, 0.178, 0.132);
  edge.bezierCurveTo(0.192, 0.09, 0.166, 0.04, 0.122, 0.012);
  edge.bezierCurveTo(0.152, -0.01, 0.152, -0.07, 0.116, -0.11);
  edge.bezierCurveTo(0.086, -0.14, 0.04, -0.122, 0.02, -0.076);
  edge.lineTo(0.012, -0.05);
  edge.lineTo(0.012, 0.045);
  const fore = new THREE.Shape();
  fore.moveTo(0.03, 0.052);
  fore.bezierCurveTo(0.06, 0.112, 0.12, 0.138, 0.156, 0.12);
  fore.bezierCurveTo(0.166, 0.09, 0.146, 0.052, 0.106, 0.031);
  fore.bezierCurveTo(0.08, 0.025, 0.05, 0.03, 0.03, 0.052);
  const hind = new THREE.Shape();
  hind.moveTo(0.03, 0.006);
  hind.bezierCurveTo(0.07, 0.02, 0.11, 0.01, 0.126, -0.025);
  hind.bezierCurveTo(0.131, -0.06, 0.11, -0.09, 0.096, -0.1);
  hind.bezierCurveTo(0.07, -0.116, 0.045, -0.1, 0.035, -0.07);
  hind.lineTo(0.03, 0.006);
  return { edge, panels: [fore, hind] };
}

const A = new THREE.Vector3();
const B = new THREE.Vector3();

function Butterflies() {
  const edges = useRef<THREE.InstancedMesh | null>(null);
  const panels = useRef<THREE.InstancedMesh | null>(null);
  const bodies = useRef<THREE.InstancedMesh | null>(null);
  const rounds = useMemo(butterflyRounds, []);
  const { edgeGeo, panelGeo } = useMemo(() => {
    const shapes = wingShapes();
    // Shapes are drawn in x (out along the wing) and y (toward the
    // head); laid flat, the head points down +z, the way a heading turns.
    const edgeGeo = new THREE.ShapeGeometry(shapes.edge, 5);
    edgeGeo.rotateX(Math.PI / 2);
    // The panels sit a hair above the outline AND a hair below it: the
    // left wing is the right one turned over, so its underside is up.
    const top = new THREE.ShapeGeometry(shapes.panels, 5);
    // The hind wing a shade deeper than the fore wing, whatever the colour.
    const drawn = top.attributes.position;
    const deep = new Float32Array(drawn.count * 3);
    for (let k = 0; k < drawn.count; k++) deep.fill(drawn.getY(k) > 0.0225 ? 1 : 0.78, k * 3, k * 3 + 3);
    top.setAttribute('color', new THREE.BufferAttribute(deep, 3));
    top.rotateX(Math.PI / 2);
    const under = top.clone();
    top.translate(0, 0.004, 0);
    under.translate(0, -0.004, 0);
    const panelGeo = mergeGeometries([top, under], false) ?? top;
    if (panelGeo !== top) top.dispose();
    under.dispose();
    return { edgeGeo, panelGeo };
  }, []);
  // Made by hand, so freed by hand.
  useEffect(
    () => () => {
      edgeGeo.dispose();
      panelGeo.dispose();
    },
    [edgeGeo, panelGeo],
  );
  const { edgeHue, panelHue } = useMemo(() => {
    const edgeHue = new Float32Array(BUTTERFLIES * 2 * 3);
    const panelHue = new Float32Array(BUTTERFLIES * 2 * 3);
    const c = new THREE.Color();
    rounds.forEach((r, i) => {
      for (const w of [0, 1]) {
        c.set(SPECIES[r.species][1]).toArray(edgeHue, (i * 2 + w) * 3);
        c.set(SPECIES[r.species][0]).toArray(panelHue, (i * 2 + w) * 3);
      }
    });
    return { edgeHue, panelHue };
  }, [rounds]);
  const o = useMemo(() => {
    const obj = new THREE.Object3D();
    // Turn to the heading first, then lift the wing about the body.
    obj.rotation.order = 'YXZ';
    return obj;
  }, []);
  const tick = useMemo(
    () => (t: number) => {
      const e = edges.current;
      const p = panels.current;
      const b = bodies.current;
      if (!e || !p || !b) return;
      for (let i = 0; i < BUTTERFLIES; i++) {
        const r = rounds[i];
        const u = butterflyAt(r, i, t, A);
        const j = LEG.j;
        let heading = r.facing[j];
        let lift: number;
        if (u === 0) {
          // Sitting: wings fanning slowly, wide open for a moment, then up.
          lift = 0.12 + 0.62 * (0.5 + 0.5 * Math.sin(t * 1.5 + i * 2.1));
        } else {
          butterflyAt(r, i, t + 0.08, B);
          const flight = Math.atan2(B.x - A.x, B.z - A.z);
          heading = turnToward(r.facing[j], flight, smooth(0, 0.14, u));
          lift = 0.2 + 0.85 * Math.abs(Math.sin(t * 7.5 + i * 1.3));
        }
        const s = r.size;
        const kind = SPECIES[r.species];
        o.position.copy(A);
        // Out along the wing, up, and toward the head.
        o.scale.set(s * kind[2], s, s * kind[3]);
        o.rotation.set(0, heading, lift);
        o.updateMatrix();
        e.setMatrixAt(i * 2, o.matrix);
        p.setMatrixAt(i * 2, o.matrix);
        o.rotation.set(0, heading, Math.PI - lift);
        o.updateMatrix();
        e.setMatrixAt(i * 2 + 1, o.matrix);
        p.setMatrixAt(i * 2 + 1, o.matrix);
        o.scale.setScalar(s);
        o.rotation.set(Math.PI / 2, heading, 0);
        o.updateMatrix();
        b.setMatrixAt(i, o.matrix);
      }
      e.instanceMatrix.needsUpdate = true;
      p.instanceMatrix.needsUpdate = true;
      b.instanceMatrix.needsUpdate = true;
    },
    [rounds, o],
  );
  useSceneryTick(tick);
  // In place from the first frame: an instanced mesh whose matrices are
  // never written draws every copy at the origin.
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <instancedMesh ref={edges} args={[edgeGeo, undefined, BUTTERFLIES * 2]} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.8} side={THREE.DoubleSide} />
        <instancedBufferAttribute attach="instanceColor" args={[edgeHue, 3]} />
      </instancedMesh>
      <instancedMesh ref={panels} args={[panelGeo, undefined, BUTTERFLIES * 2]} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.55} side={THREE.DoubleSide} />
        <instancedBufferAttribute attach="instanceColor" args={[panelHue, 3]} />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[undefined, undefined, BUTTERFLIES]} frustumCulled={false}>
        <capsuleGeometry args={[0.014, 0.11, 3, 6]} />
        <meshStandardMaterial color="#2a2228" roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

/* ── the light of the roof ────────────────────────────────────────── */

const BANDS = 14;
/** The last three lie on the board's own floor. */
const ON_FLOOR = 11;
export const FLOOR_BANDS = BANDS - ON_FLOOR;
/** How far a band on the floor is turned from lying straight across it. */
export const FLOOR_SLANT = 0.42;
const DIM = new THREE.Color();

/**
 * Band `k` of the light on the board's floor at second `t`: where its
 * middle is (x, z) and how long and wide it is, into `out`; returns how
 * bright it is, 0 to 0.14. It slides toward the player, fading in at
 * the far end of its run and out at the near end. (It was 0.45 until
 * 13 Dec 2026: on the tiles that was three pale patches, and the floor
 * read as faded and blotchy. Now it is a glimmer and no more.)
 */
export function floorLight(k: number, t: number, out: THREE.Vector4): number {
  const i = ON_FLOOR + k;
  const z = ((((k * 2.4 + jit(i, 5) * 0.8 + t * 0.045) % 7.2) + 7.2) % 7.2) - 3.6;
  out.set((k - 1) * 0.42 + (jit(i, 6) - 0.5) * 0.3, z, 2.5 - k * 0.25, 0.5 + jit(i, 7) * 0.2);
  return 0.14 * smooth(-3.6, -2.7, z) * smooth(3.6, 2.7, z);
}
const F = new THREE.Vector4();

/**
 * The light falling through the roof panes: slanted bands of pale light
 * lying on the ground in the strips and the far band, and three lying
 * across the tiles of the board itself, all drifting slowly as the sun
 * moves. Flat additive sprites a finger's width above the ground, one
 * instanced draw. The three on the board are light and nothing else:
 * fainter than the rest, under the dice, never touching a wall, and
 * each fades in at the far end of the floor and out at the near end
 * instead of arriving or leaving at an edge.
 */
function LightBands() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < BANDS; i++) {
        const across = i >= 8;
        let bright = 1;
        if (i >= ON_FLOOR) {
          // On the tiles, sliding toward the player.
          bright = floorLight(i - ON_FLOOR, t, F);
          o.position.set(F.x, 0.016, F.y);
          o.rotation.set(-Math.PI / 2, 0, FLOOR_SLANT);
          o.scale.set(F.z, F.w, 1);
        } else if (across) {
          // Beyond the far wall, sliding sideways.
          const x = ((((i - 8) * 3.1 + jit(i, 1) + t * 0.05) % 8.4) + 8.4) % 8.4 - 4.2;
          o.position.set(x, 0.016, -7.75 - (i - 8) * 0.75);
          o.rotation.set(-Math.PI / 2, 0, 0.5);
          o.scale.set(1.5, 0.4, 1);
        } else {
          // Beside a long wall, sliding along it.
          const left = i % 2 === 0;
          const z = (((Math.floor(i / 2) * 3.6 + jit(i, 2) * 1.5 + t * 0.06) % 14.2) + 14.2) % 14.2 - 8.9;
          o.position.set((left ? -1 : 1) * (3.62 + jit(i, 3) * 0.12), 0.016, z);
          o.rotation.set(-Math.PI / 2, 0, left ? 0.42 : -0.42);
          o.scale.set(1.25, 0.36 + jit(i, 4) * 0.1, 1);
        }
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        // Additive, so a darker tint is simply less light.
        m.setColorAt(i, DIM.setScalar(bright));
      }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    },
    [o],
  );
  useSceneryTick(tick);
  // In place from the first frame, not at the origin until the first tick.
  useLayoutEffect(() => tick(0), [tick]);
  // Through the app-wide cache: the scene is remounted every round, and a
  // texture built per mount leaves its GPU copy behind (textureCache.ts).
  const glow = useMemo(
    () =>
      cachedTexture('butterflyhouse:roof-light', () => {
        const w = 32;
        const h = 16;
        const data = new Uint8Array(w * h * 4);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const ex = Math.min(x, w - 1 - x) / 5;
            const ey = Math.min(y, h - 1 - y) / 3.5;
            const a = Math.min(1, ex) * Math.min(1, ey);
            const k = (y * w + x) * 4;
            data[k] = data[k + 1] = data[k + 2] = 255;
            data[k + 3] = Math.round(a * a * 255);
          }
        }
        const tex = new THREE.DataTexture(data, w, h);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        return tex;
      }),
    [],
  );
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, BANDS]} frustumCulled={false} renderOrder={1}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color="#fff6cf" map={glow} transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
}

/* ── what stands still ────────────────────────────────────────────── */

const STONE = ['#b9c9a2', '#c6d2ae', '#adc098'];

/**
 * The gardener's path, the retreat's fountain and bench, an orange tree
 * in each of the retreat's two tubs, and a few lily pads on the
 * retreat's pool. The path is flagstones laid by eye along
 * the lane he walks: no two the same size, some set crooked, and a gap
 * here and there where the planting has grown over one.
 */
function Garden() {
  const flags = useMemo(() => {
    const items: Placement[] = [];
    const at = new THREE.Vector3();
    let s = 0.2;
    let k = 0;
    while (s < LANE_LENGTH - 0.1) {
      const heading = alongLane(s, at);
      const wide = 0.17 + jit(k, 31) * 0.07;
      if (jit(k, 32) > 0.1) {
        const off = (jit(k, 33) - 0.5) * 0.12;
        items.push({
          position: [at.x + Math.cos(heading) * off, 0.012, at.z - Math.sin(heading) * off],
          rotation: [0, heading + (jit(k, 34) - 0.5) * 0.9, 0],
          scale: [wide, 0.024, 0.13 + jit(k, 35) * 0.06],
          color: STONE[Math.floor(jit(k, 36) * STONE.length)],
        });
      }
      s += wide * 1.55 + 0.1 + jit(k, 37) * 0.1;
      k++;
    }
    return items;
  }, []);
  const jet = useRef<THREE.Mesh | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const m = jet.current;
      if (!m) return;
      const lift = 1 + 0.22 * Math.sin(t * 3.1) + 0.1 * Math.sin(t * 7.3);
      m.scale.set(1.08 - (lift - 1) * 0.3, lift, 1.08 - (lift - 1) * 0.3);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const water = ARENA_THEMES.butterflyhouse.retreat.pool;
  // Everything here that stands still is one geometry: the fountain, the
  // bench, the feeder, the two tubs and the lily pads.
  const still = useFused(() => {
    const PALE = '#e2dccb';
    const CREAM = '#f1ede2';
    const WHITE = '#f4f6f2';
    const SLAT = '#4f8463';
    // The fountain: an eight-sided basin, the shape of the floor's tiles,
    // a stem and a shallow upper bowl. A flat side faces the player.
    const fountain = fuse(
      [
        { g: cyl(FOUNTAIN.r - 0.03, FOUNTAIN.r, 0.14, 8), p: [0, 0.07, 0], c: PALE },
        { g: hoop(0.375, 0.032, 8), p: [0, 0.14, 0], r: [Math.PI / 2, 0, 0], c: CREAM },
        { g: cyl(0.045, 0.075, 0.24, 10), p: [0, 0.25, 0], c: PALE },
        { g: cyl(0.19, 0.07, 0.08, 16), p: [0, 0.4, 0], c: CREAM },
      ],
      [FOUNTAIN.x, 0, FOUNTAIN.z],
      [0, Math.PI / 8, 0],
    );
    // The bench: green slats on white iron ends, turned a little toward the fountain.
    const seat: Part[] = [];
    for (const z of [-0.14, -0.05, 0.04, 0.13]) seat.push({ g: box(0.92, 0.022, 0.07), p: [0, 0.25, z], c: SLAT });
    seat.push({ g: box(0.92, 0.07, 0.022), p: [0, 0.34, 0.2], r: [-0.3, 0, 0], c: SLAT });
    seat.push({ g: box(0.92, 0.07, 0.022), p: [0, 0.45, 0.235], r: [-0.3, 0, 0], c: SLAT });
    for (const x of [-0.44, 0.44]) {
      seat.push({ g: box(0.035, 0.25, 0.36), p: [x, 0.125, 0.02], c: WHITE });
      seat.push({ g: box(0.035, 0.3, 0.035), p: [x, 0.36, 0.2], r: [-0.3, 0, 0], c: WHITE });
      seat.push({ g: hoop(0.1, 0.016, 10, Math.PI), p: [x, 0.34, -0.02], r: [0, Math.PI / 2, 0], c: WHITE });
    }
    const bench = fuse(seat, [BENCH.x, 0, BENCH.z], [0, -0.32, 0]);
    // The feeder: a white plate on an iron stand, halves of orange and a slice of melon on it.
    const plate: Part[] = [
      { g: cyl(0.09, 0.11, 0.024, 10), p: [0, 0.012, 0], c: WHITE },
      { g: cyl(0.018, 0.024, FEEDER.y, 6), p: [0, FEEDER.y / 2, 0], c: WHITE },
      { g: cyl(FEEDER.r, FEEDER.r * 0.6, 0.03, 18), p: [0, FEEDER.y - 0.012, 0], c: '#fbfaf4' },
      { g: hoop(FEEDER.r - 0.008, 0.01, 20), p: [0, FEEDER.y + 0.004, 0], r: [Math.PI / 2, 0, 0], c: '#dfe6e2' },
      { g: cyl(0.07, 0.07, 0.03, 10, Math.PI), p: [-0.045, FEEDER.y + 0.018, 0.085], r: [0, 0.7, 0], c: '#f08a9a' },
      { g: cyl(0.078, 0.078, 0.024, 10, Math.PI), p: [-0.045, FEEDER.y + 0.016, 0.085], r: [0, 0.7, 0], c: '#6fae52' },
    ];
    const up = new THREE.Vector3();
    const lean = new THREE.Euler();
    for (const [x, z, r, tip] of [
      [-0.07, -0.05, 0.062, 0.2],
      [0.055, 0.07, 0.055, -0.3],
      [0.06, -0.075, 0.045, 0.1],
    ] as const) {
      // Half an orange, lying a little crooked, its cut face up.
      lean.set(tip * 0.4, 0, tip);
      up.set(0, 0.016, 0).applyEuler(lean);
      plate.push({ g: cyl(r, r * 0.92, 0.03, 12), p: [x, FEEDER.y + 0.016, z], r: [tip * 0.4, 0, tip], c: '#f0a450' });
      plate.push({ g: cyl(r * 0.82, r * 0.82, 0.004, 12), p: [x + up.x, FEEDER.y + 0.016 + up.y, z + up.z], r: [tip * 0.4, 0, tip], c: '#f9cf8a' });
    }
    const feeder = fuse(plate, [FEEDER.x, 0, FEEDER.z]);
    // The retreat's two boxes (ThemedArena draws them, in the white of
    // the posts) are the square white tubs an orangery keeps its trees
    // in: corner posts with a ball on each, a rail round the top and the
    // bottom, and a small clipped orange tree in fruit.
    const tubs = RETREAT_PROPS.map(([x, z], i) => {
      const tub: Part[] = [{ g: box(0.44, 0.02, 0.44), p: [0, 0.515, 0], c: '#4a382c' }];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          tub.push({ g: box(0.07, 0.6, 0.07), p: [sx * 0.25, 0.3, sz * 0.25], c: WHITE });
          tub.push({ g: ball(0.05, 8, 6), p: [sx * 0.25, 0.64, sz * 0.25], c: WHITE });
        }
        for (const y of [0.085, 0.45]) {
          tub.push({ g: box(0.44, 0.06, 0.03), p: [0, y, sx * 0.258], c: '#dde3da' });
          tub.push({ g: box(0.03, 0.06, 0.44), p: [sx * 0.258, y, 0], c: '#dde3da' });
        }
      }
      // The tree: a stem with a lean, a clipped head, lighter where the
      // new growth is, and the oranges where the sun gets at them.
      const head: V3 = [0.02 - i * 0.03, 1.02 + i * 0.05, 0.01];
      const size = 0.23 + i * 0.02;
      tub.push({ g: cyl(0.024, 0.034, 0.42, 6), p: [head[0] / 2, 0.72, 0], r: [0, 0, -head[0] * 0.5], c: '#7a5a3c' });
      tub.push({ g: ball(size, 12, 9), p: head, s: [1, 0.88, 1], c: '#3f8442' });
      for (let k = 0; k < 6; k++) {
        const a = k * 1.05 + i * 0.6;
        const tilt = 0.5 + jit(k + i * 9, 61) * 0.7;
        tub.push({
          g: ball(size * 0.5, 7, 5),
          p: [head[0] + Math.sin(tilt) * Math.cos(a) * size * 0.66, head[1] + Math.cos(tilt) * size * 0.6, head[2] + Math.sin(tilt) * Math.sin(a) * size * 0.66],
          c: k % 2 ? '#4f9a4a' : '#5fa852',
        });
      }
      for (let k = 0; k < 7; k++) {
        const a = k * 2.4 + i * 1.3;
        const tilt = 0.25 + jit(k + i * 5, 62) * 1.05;
        tub.push({
          g: ball(0.042, 7, 5),
          p: [head[0] + Math.sin(tilt) * Math.cos(a) * size, head[1] + Math.cos(tilt) * size * 0.9, head[2] + Math.sin(tilt) * Math.sin(a) * size],
          c: '#f0a04a',
        });
      }
      return fuse(tub, [x, 0, z], [0, i * 0.5, 0]);
    });
    // Lily pads on the part of the retreat's pool the camera sees, and one bud.
    const pads: Part[] = (
      [
        [0.62, -0.52, 0.2, 0.6],
        [0.3, -0.82, 0.15, 2.4],
        [0.88, -0.2, 0.13, 4.1],
      ] as const
    ).map(([dx, dz, r, turn], k) => ({
      g: new THREE.CircleGeometry(r, 16, 0.3, Math.PI * 2 - 0.6),
      p: [RETREAT_POOL[0] + dx, 0.2, RETREAT_POOL[1] + dz],
      r: [-Math.PI / 2, 0, turn],
      c: k % 2 ? '#5d9a4a' : '#4f8a3f',
    }));
    pads.push({ g: ball(0.05, 8, 6), p: [RETREAT_POOL[0] + 0.5, 0.225, RETREAT_POOL[1] - 0.62], c: '#f4b8cc' });
    return fuseAll([fountain, bench, feeder, ...tubs, fuse(pads)]);
  }, []);
  // The water in the fountain's two bowls, and the drops falling from the upper one.
  const pools = useFused(
    () =>
      fuse(
        [
          { g: cyl(0.345, 0.345, 0.01, 8), p: [0, 0.143, 0], c: '#ffffff' },
          { g: cyl(0.165, 0.165, 0.01, 16), p: [0, 0.438, 0], c: '#ffffff' },
        ],
        [FOUNTAIN.x, 0, FOUNTAIN.z],
        [0, Math.PI / 8, 0],
      ),
    [],
  );
  const spray = useFused(
    () =>
      fuse(
        [0, 1, 2, 3].map((k) => ({
          g: ball(0.018, 6, 5),
          p: [Math.cos(k * 1.571 + 0.5) * 0.24, 0.2, Math.sin(k * 1.571 + 0.5) * 0.24] as V3,
          c: '#ffffff',
        })),
        [FOUNTAIN.x, 0, FOUNTAIN.z],
      ),
    [],
  );
  return (
    <group>
      <Instanced items={flags}>
        <cylinderGeometry args={[1, 1, 1, 7]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} />
      </Instanced>
      <mesh geometry={still}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.8} />
      </mesh>
      <mesh geometry={pools}>
        <meshStandardMaterial color={water} roughness={0.08} />
      </mesh>
      <mesh geometry={spray}>
        <meshBasicMaterial color="#eaf9ff" />
      </mesh>
      <mesh ref={jet} position={[FOUNTAIN.x, 0.47, FOUNTAIN.z]}>
        <sphereGeometry args={[0.04, 10, 8]} />
        <meshBasicMaterial color="#eaf9ff" />
      </mesh>
    </group>
  );
}

export function ButterflyLife() {
  return (
    <group>
      <Garden />
      <LightBands />
      <Gardener />
      <Butterflies />
    </group>
  );
}
