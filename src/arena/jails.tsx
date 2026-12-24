import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { JAIL_SLOTS } from '../game/stations';
import { TUNING } from '../game/tuning';
import { JailKind } from './jailKinds';

/**
 * The jail on every board — twenty of them, one per battlefield.
 *
 * Until the October 2026 redesign every board drew "essentially the same
 * thin dark railing" here (docs/board-redesign.md). The jail is where the
 * prisoners wait, which makes it the score, which makes it one of the
 * things on screen people look at most; it has to say which board you
 * are on as loudly as the walls do.
 *
 * WHERE THINGS MAY GO. Everything is built in pen-local coordinates: the
 * origin is the pen floor directly under the middle of the prisoner row
 * (JAIL_SLOTS), so y 0 is where the figures' feet are and z +0.8 is the
 * back of the tray's far wall. Three rules, all from the camera
 * (cameraFit.ts — nearly straight down, 17 degrees of tilt):
 *
 * - The figures stand at |x| <= 1.8, z 0, and need |x| <= 2.1, |z| <= 0.3
 *   and about 0.9 of height to themselves. A rescue launches them
 *   STRAIGHT UP before it carries them forward (flight.ts eases z and not
 *   y), so nothing may hang over that strip at any height.
 * - Nothing in front of a figure may rise into its line of sight, so the
 *   tall pieces — walls, roofs, lids, shells — stand BEHIND the row
 *   (z < -0.4). Seen from this camera the back of the pen sits above the
 *   figures on screen, not behind them, so a back wall is a backdrop and
 *   never a screen.
 * - Height at the back is capped by the HUD, not by taste: the old bar
 *   tops (1.15 above the floor at z -0.8) are exactly where the camera
 *   fit stops the board below the title. About 1.4 there is the most
 *   the picture has room for, and the further back a piece stands the
 *   less height it gets.
 *
 * tests/arenaShape.test.ts measures the first and the last of these on
 * every design, vertex by vertex, so a new piece cannot quietly break
 * either.
 *
 * Nothing here is collidable. The pen sits outside the tray, behind the
 * far wall, where no die can reach.
 *
 * IDLE LIFE runs from `onBeforeRender` on the platform mesh rather than
 * from useFrame. Every arena module is loaded by the node test suite
 * through arenas.tsx, and '@react-three/fiber/native' cannot load there —
 * the same reason the water is driven by WaterClock from outside the
 * arenas. A render hook also means the animation costs nothing while the
 * board is asleep: no frame, no tick.
 *
 * PERFORMANCE. Each jail is a few dozen simple solids, and drawing them as
 * a few dozen meshes would be a few dozen draw calls on a phone for one
 * piece of scenery. So they are built once, transformed in place and
 * MERGED: one geometry per material per moving part. A jail costs three
 * to eleven draw calls, its geometry is made once per board rather than
 * once per frame, and all of it is disposed when the board changes.
 */

type V3 = readonly [number, number, number];
const ZERO: V3 = [0, 0, 0];
const ONE: V3 = [1, 1, 1];

const PEN = TUNING.prison;
const FLOOR = PEN.platformHeight;
/** The platform is the old one's footprint, so nothing around it moves. */
const PLATFORM_W = PEN.innerWidth + 0.5;
const PLATFORM_D = PEN.depth + 0.4;
const PEN_Z = JAIL_SLOTS[0].z;
/** Seconds, for the idle life. Reading it allocates nothing. */
function seconds(): number {
  return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
}

/* ── building ─────────────────────────────────────────────────────── */

/** How a material looks. `unlit` is for flame and light, never for solids. */
interface Look {
  color: string;
  rough?: number;
  metal?: number;
  glow?: string;
  glowAmount?: number;
  opacity?: number;
  unlit?: boolean;
  twoSided?: boolean;
  /** Only the inside faces: a hollow seen through its open front. */
  inside?: boolean;
}

interface Layer {
  name: string;
  pivot: [number, number, number];
  rotation: [number, number, number];
  parts: Map<string, THREE.BufferGeometry[]>;
}

const scratch = {
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  e: new THREE.Euler(),
  p: new THREE.Vector3(),
  s: new THREE.Vector3(),
};

/**
 * Collects solids, transformed into place, sorted by material and by the
 * moving part they belong to. Build-time only: nothing here runs per frame.
 */
class Kit {
  readonly layers: Layer[] = [];
  private current: Layer;

  constructor() {
    this.current = this.in('base');
  }

  /** Everything added after this belongs to the named part, which can move. */
  in(name: string, pivot: V3 = ZERO, rotation: V3 = ZERO): Layer {
    let layer = this.layers.find((l) => l.name === name);
    if (!layer) {
      layer = { name, pivot: [...pivot], rotation: [...rotation], parts: new Map() };
      this.layers.push(layer);
    }
    this.current = layer;
    return layer;
  }

  put(mat: string, g: THREE.BufferGeometry, pos: V3 = ZERO, rot: V3 = ZERO, scale: V3 = ONE): this {
    const { m, q, e, p, s } = scratch;
    m.compose(p.set(pos[0], pos[1], pos[2]), q.setFromEuler(e.set(rot[0], rot[1], rot[2])), s.set(scale[0], scale[1], scale[2]));
    g.applyMatrix4(m);
    const list = this.current.parts.get(mat);
    if (list) list.push(g);
    else this.current.parts.set(mat, [g]);
    return this;
  }

  box(mat: string, size: V3, pos: V3, rot?: V3): this {
    return this.put(mat, new THREE.BoxGeometry(size[0], size[1], size[2]), pos, rot);
  }

  cyl(mat: string, rTop: number, rBottom: number, h: number, seg: number, pos: V3, rot?: V3): this {
    return this.put(mat, new THREE.CylinderGeometry(rTop, rBottom, h, seg), pos, rot);
  }

  cone(mat: string, r: number, h: number, seg: number, pos: V3, rot?: V3, scale?: V3): this {
    return this.put(mat, new THREE.ConeGeometry(r, h, seg), pos, rot, scale);
  }

  ball(mat: string, r: number, pos: V3, scale?: V3, seg = 8, rot?: V3): this {
    return this.put(mat, new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.75))), pos, rot, scale);
  }

  ring(mat: string, r: number, tube: number, pos: V3, rot?: V3, arc = Math.PI * 2, seg = 12): this {
    return this.put(mat, new THREE.TorusGeometry(r, tube, 5, seg, arc), pos, rot);
  }

  /** A bent rod through the given points: roots, vines, wire. */
  tube(mat: string, points: V3[], r: number, seg = 12): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    return this.put(mat, new THREE.TubeGeometry(curve, seg, r, 4, false));
  }
}

export interface BakedLayer {
  name: string;
  pivot: [number, number, number];
  rotation: [number, number, number];
  meshes: { mat: string; geometry: THREE.BufferGeometry }[];
}

/** One geometry per material per part; the pieces are disposed once merged. */
function bake(kit: Kit): BakedLayer[] {
  return kit.layers.map((layer) => {
    const meshes: BakedLayer['meshes'] = [];
    for (const [mat, list] of layer.parts) {
      if (list.length === 1) {
        meshes.push({ mat, geometry: list[0] });
        continue;
      }
      // Tubes and boxes are indexed, polyhedra are not; mixing the two
      // is the one thing mergeGeometries refuses.
      const indexed = list.every((g) => g.index !== null);
      const source = indexed ? list : list.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(source, false);
      if (merged) {
        meshes.push({ mat, geometry: merged });
        for (const g of new Set([...list, ...source])) g.dispose();
      } else {
        // Never expected — every part here has the same three attributes —
        // but unmerged is still a correct picture, just a dearer one.
        for (const g of list) meshes.push({ mat, geometry: g });
        if (!indexed) for (const g of source) if (!list.includes(g)) g.dispose();
      }
    }
    return { name: layer.name, pivot: layer.pivot, rotation: layer.rotation, meshes };
  });
}

function makeMaterial(l: Look): THREE.Material {
  const opacity = l.opacity ?? 1;
  const transparent = opacity < 1;
  const side = l.twoSided ? THREE.DoubleSide : l.inside ? THREE.BackSide : THREE.FrontSide;
  // A faint field must not hide what is behind it from the depth test;
  // a nearly solid piece of ice should.
  const depthWrite = opacity > 0.5;
  if (l.unlit) {
    return new THREE.MeshBasicMaterial({ color: l.color, toneMapped: false, transparent, opacity, side, depthWrite });
  }
  return new THREE.MeshStandardMaterial({
    color: l.color,
    roughness: l.rough ?? 0.85,
    metalness: l.metal ?? 0,
    emissive: l.glow ?? '#000000',
    emissiveIntensity: l.glowAmount ?? 0,
    transparent,
    opacity,
    side,
    depthWrite,
  });
}

/* ── the twenty designs ───────────────────────────────────────────── */

interface Paint {
  /** The board's own platform colour (themeData `jail.platform`). */
  platform: string;
  /** The board's own dark trim colour (themeData `jail.bars`). */
  bars: string;
}

interface Live {
  mats: Record<string, THREE.Material>;
  layers: Record<string, THREE.Object3D | undefined>;
}

interface Design {
  looks(p: Paint): Record<string, Look>;
  build(k: Kit): void;
  /** Idle life, if any. Mutates what exists; allocates nothing. */
  tick?(t: number, live: Live): void;
}

const PI = Math.PI;

/** n evenly spaced values from a to b inclusive. */
function span(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_v, i) => (n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)));
}

/** A fixed scatter in 0..1, so the same board is drawn the same every time. */
function jit(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** The platform the figures stand on; `top` lowers it for the chests. */
function platform(k: Kit, mat = 'platform', top = 0): void {
  k.box(mat, [PLATFORM_W, FLOOR + top, PLATFORM_D], [0, (top - FLOOR) / 2, 0]);
}

function std(mat: THREE.Material): THREE.MeshStandardMaterial {
  return mat as THREE.MeshStandardMaterial;
}

/** A flame's flicker: taller and thinner, shorter and wider, never in step. */
function flicker(o: THREE.Object3D | undefined, t: number, phase: number): void {
  if (!o) return;
  const s = 1 + 0.16 * Math.sin(t * 13 + phase) + 0.07 * Math.sin(t * 31 + phase * 2.3);
  const w = 1 - (s - 1) * 0.45;
  o.scale.set(w, s, w);
}

const DESIGNS: Record<JailKind, Design> = {
  /*
    Castle Courtyard: a gatehouse. Two square towers, a crenellated
    lintel between them, and under it the portcullis — the one shape
    everyone draws for "castle prison", spikes and all.
  */
  portcullis: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      stone: { color: '#a39783', rough: 0.95 },
      coping: { color: '#7f7363', rough: 0.95 },
      iron: { color: p.bars, metal: 0.5, rough: 0.45 },
      gloom: { color: '#2e2a26', rough: 1 },
      passage: { color: '#6e6457', rough: 1 },
    }),
    build(k) {
      platform(k);
      k.box('coping', [PLATFORM_W + 0.04, 0.1, PLATFORM_D + 0.04], [0, -0.05, 0]);
      // The gate passage behind the portcullis: a mid stone, not black,
      // because the bars are dark and have to show against it.
      k.box('passage', [3.7, 0.95, 0.08], [0, 0.475, -0.98]);
      // The lintel sits BEHIND the portcullis; in front, its top face
      // covered the top half of the bars from this camera.
      k.box('stone', [3.9, 0.26, 0.26], [0, 1.08, -0.86]);
      for (const x of span(-1.5, 1.5, 7)) k.box('stone', [0.26, 0.16, 0.26], [x, 1.29, -0.86]);
      for (const s of [-1, 1]) {
        k.box('stone', [0.64, 1.24, 0.56], [s * 2.2, 0.62, -0.68]);
        for (const dx of [-1, 1])
          for (const dz of [-1, 1]) k.box('stone', [0.18, 0.14, 0.17], [s * 2.2 + dx * 0.22, 1.31, -0.68 + dz * 0.19]);
        k.box('gloom', [0.08, 0.34, 0.02], [s * 2.2, 0.78, -0.395]);
        for (const z of [-0.3, 0.05, 0.4]) k.box('iron', [0.05, 1.0, 0.05], [s * 2.2, 0.5, z]);
        k.box('iron', [0.06, 0.06, 0.9], [s * 2.2, 1.0, 0]);
      }
      // Raised a hand's width, so the spikes show.
      for (const x of span(-1.65, 1.65, 12)) {
        k.box('iron', [0.07, 0.86, 0.07], [x, 0.57, -0.68]);
        k.cone('iron', 0.055, 0.14, 4, [x, 0.07, -0.68], [PI, 0, 0]);
      }
      for (const y of [0.3, 0.62, 0.92]) k.box('iron', [3.45, 0.06, 0.07], [0, y, -0.66]);
    },
  },

  /*
    Sunset Castle: the ruin's makeshift jail — a palisade of sharpened
    logs and a plank gate, with a torch either side of it. The torches
    are the board's evening light and they flicker.
  */
  stockade: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      log: { color: '#94673f', rough: 0.9 },
      logDark: { color: p.bars, rough: 0.9 },
      iron: { color: '#3a3436', metal: 0.5, rough: 0.5 },
      flame: { color: '#ff9a3c', unlit: true },
      core: { color: '#ffe3a0', unlit: true },
    }),
    build(k) {
      platform(k);
      span(-2.35, 2.35, 21).forEach((x, i) => {
        if (Math.abs(x) < 0.72) return; // the gate
        const h = 1.02 + 0.14 * jit(i);
        k.cyl('log', 0.1, 0.11, h, 7, [x, h / 2, -0.86]);
        k.cone('log', 0.1, 0.18, 7, [x, h + 0.09, -0.86]);
      });
      for (const s of [-1, 1]) {
        span(-0.62, 0.3, 5).forEach((z, i) => {
          const h = 0.92 + 0.12 * jit(i + s * 10);
          k.cyl('log', 0.1, 0.11, h, 7, [s * 2.35, h / 2, z]);
          k.cone('log', 0.1, 0.18, 7, [s * 2.35, h + 0.09, z]);
        });
        // Rails on the inside, binding the stakes.
        for (const y of [0.3, 0.82]) k.box('logDark', [1.66, 0.08, 0.08], [s * 1.55, y, -0.74]);
        k.box('logDark', [0.08, 0.08, 1.0], [s * 2.25, 0.62, -0.16]);
        // The gate: a post, a leaf of three planks, battens and a brace.
        k.cyl('logDark', 0.13, 0.14, 1.38, 8, [s * 0.82, 0.69, -0.86]);
        for (const n of [0, 1, 2]) k.box('log', [0.2, 1.0, 0.07], [s * (0.12 + 0.22 * n), 0.55, -0.8]);
        for (const y of [0.25, 0.85]) k.box('logDark', [0.64, 0.08, 0.04], [s * 0.33, y, -0.755]);
        k.box('logDark', [0.07, 0.74, 0.04], [s * 0.33, 0.55, -0.755], [0, 0, s * 0.72]);
        k.ring('iron', 0.05, 0.012, [s * 0.07, 0.55, -0.73]);
        // A torch either side of the gate.
        k.cyl('logDark', 0.035, 0.045, 1.0, 6, [s * 1.08, 0.5, -0.64]);
        k.cyl('iron', 0.085, 0.05, 0.12, 8, [s * 1.08, 1.04, -0.64]);
      }
      k.box('logDark', [1.9, 0.16, 0.2], [0, 1.3, -0.86]);
      for (const [name, x] of [['flameL', -1.08], ['flameR', 1.08]] as const) {
        k.in(name, [x, 1.1, -0.64]);
        k.cone('flame', 0.1, 0.32, 7, [0, 0.16, 0]);
        k.cone('core', 0.055, 0.17, 6, [0, 0.1, 0.03]);
      }
      k.in('base');
    },
    tick(t, live) {
      flicker(live.layers.flameL, t, 0);
      flicker(live.layers.flameR, t, 2.1);
    },
  },

  /*
    Jungle Clearing: bamboo poles with their joints showing, lashed to
    two rails with vine, a vine sagging along the top and leaves at the
    corners.
  */
  bambooCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      bamboo: { color: p.bars, rough: 0.6 },
      node: { color: '#7f7030', rough: 0.7 },
      vine: { color: '#4a8a3a', rough: 0.9 },
      leaf: { color: '#3c7a34', rough: 0.85 },
    }),
    build(k) {
      platform(k);
      const pole = (x: number, z: number, h: number) => {
        k.cyl('bamboo', 0.055, 0.06, h, 7, [x, h / 2, z]);
        for (const y of [0.45, 0.92]) k.cyl('node', 0.068, 0.068, 0.04, 7, [x, y, z]);
      };
      span(-2.25, 2.25, 16).forEach((x, i) => {
        pole(x, -0.86, 1.28 + 0.08 * jit(i));
        k.ring('vine', 0.075, 0.022, [x, 1.18, -0.84], [PI / 2, 0, 0], PI * 2, 10);
        if (i % 2 === 0) k.ring('vine', 0.075, 0.022, [x, 0.3, -0.84], [PI / 2, 0, 0], PI * 2, 10);
      });
      for (const s of [-1, 1]) {
        for (const z of [-0.5, -0.15, 0.2]) {
          pole(s * 2.28, z, 1.25);
          k.ring('vine', 0.075, 0.022, [s * 2.28, 1.18, z], [PI / 2, 0, 0], PI * 2, 10);
        }
        for (const y of [0.3, 1.18]) k.cyl('bamboo', 0.045, 0.045, 1.2, 6, [s * 2.22, y, -0.33], [PI / 2, 0, 0]);
        for (const [x, y, z] of [[2.3, 1.28, -0.78], [2.36, 1.2, -0.6], [2.18, 1.3, -0.88]] as const)
          k.ball('leaf', 0.14, [s * x, y, z], [1, 0.32, 0.6], 8, [0, s * 0.6, s * 0.3]);
      }
      for (const y of [0.3, 1.18]) k.cyl('bamboo', 0.045, 0.045, 4.7, 6, [0, y, -0.8], [0, 0, PI / 2]);
      // A vine slung between the knots, sagging between them.
      const sag: V3[] = [];
      for (const x of span(-2.25, 2.25, 11)) sag.push([x, 1.2 - (Math.round((x + 2.25) / 0.45) % 2) * 0.2, -0.76]);
      k.tube('vine', sag, 0.022, 40);
      for (const x of [-1.35, -0.45, 0.9, 1.8]) k.ball('leaf', 0.1, [x, 0.98, -0.74], [1, 0.3, 0.6], 8, [0.6, 0, 0.4]);
    },
  },

  /*
    Space Station: a containment cell. An emitter frame with a pylon at
    each corner, a faint field between them, and the glowing bars of
    the field itself. The field shimmers; the bars pulse.

    There is no field across the front. A tinted pane between the camera
    and the figures would change their colours, and their colours are
    the game.
  */
  forceField: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.5, metal: 0.5 },
      frame: { color: '#3a4052', rough: 0.4, metal: 0.6 },
      field: { color: p.bars, unlit: true, opacity: 0.16, twoSided: true },
      beam: { color: p.bars, unlit: true, opacity: 0.85 },
      lamp: { color: '#ff5fd0', unlit: true },
    }),
    build(k) {
      platform(k);
      k.box('frame', [4.7, 0.12, 0.14], [0, 0.06, -0.86]);
      k.box('frame', [4.7, 0.1, 0.12], [0, 1.24, -0.86]);
      k.put('field', new THREE.PlaneGeometry(4.46, 1.1), [0, 0.65, -0.86]);
      for (const x of span(-1.8, 1.8, 9)) k.box('beam', [0.024, 1.1, 0.024], [x, 0.65, -0.86]);
      for (const y of [0.32, 0.65, 0.98]) k.box('beam', [4.46, 0.022, 0.022], [0, y, -0.86]);
      for (const s of [-1, 1]) {
        k.box('frame', [0.14, 0.12, 1.25], [s * 2.3, 0.06, -0.3]);
        k.box('frame', [0.12, 0.1, 1.25], [s * 2.3, 1.24, -0.3]);
        k.box('frame', [0.2, 1.36, 0.2], [s * 2.3, 0.68, -0.86]);
        k.ball('lamp', 0.07, [s * 2.3, 1.43, -0.86]);
        // The front posts are slim: they stand beside the end figures.
        k.box('frame', [0.11, 1.3, 0.11], [s * 2.3, 0.65, 0.32]);
        k.ball('lamp', 0.06, [s * 2.3, 1.36, 0.32]);
        k.put('field', new THREE.PlaneGeometry(1.0, 1.1), [s * 2.3, 0.65, -0.27], [0, PI / 2, 0]);
        for (const z of [-0.52, -0.27, -0.02]) k.box('beam', [0.024, 1.1, 0.024], [s * 2.3, 0.65, z]);
        for (const y of [0.32, 0.98]) k.box('beam', [0.022, 0.022, 1.0], [s * 2.3, y, -0.27]);
      }
      // A low emitter strip along the open front: the edge of the field.
      k.box('beam', [4.6, 0.03, 0.05], [0, 0.015, 0.95]);
      k.put('field', new THREE.PlaneGeometry(4.6, 0.22), [0, 0.11, 0.95]);
    },
    tick(t, live) {
      const field = live.mats.field;
      if (field) field.opacity = 0.13 + 0.05 * Math.sin(t * 2.7) + 0.025 * Math.sin(t * 9.1);
      const beam = live.mats.beam;
      if (beam) beam.opacity = 0.72 + 0.18 * Math.sin(t * 5.3);
    },
  },

  /*
    Desert Dunes: a pueblo house. A mud wall under a flat roof, the
    roof's timber vigas poking out of the wall, three small windows
    barred with timber, and low mud walls down the sides.
  */
  adobeHut: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 1 },
      adobe: { color: '#c99363', rough: 1 },
      shade: { color: '#a8744a', rough: 1 },
      timber: { color: p.bars, rough: 0.9 },
      gloom: { color: '#3a281b', rough: 1 },
    }),
    build(k) {
      platform(k);
      k.box('adobe', [4.9, 1.15, 0.34], [0, 0.575, -0.86]);
      k.box('adobe', [5.0, 0.14, 0.54], [0, 1.22, -0.77]);
      k.cyl('shade', 0.08, 0.08, 5.0, 6, [0, 1.3, -0.52], [0, 0, PI / 2]);
      for (const x of span(-2.0, 2.0, 9)) k.cyl('timber', 0.05, 0.05, 0.4, 6, [x, 1.05, -0.62], [PI / 2, 0, 0]);
      for (const x of [-1.45, 0, 1.45]) {
        k.box('gloom', [0.62, 0.46, 0.04], [x, 0.62, -0.68]);
        for (const b of span(-0.2, 0.2, 4)) k.cyl('timber', 0.03, 0.03, 0.52, 5, [x + b, 0.62, -0.66]);
        k.box('timber', [0.8, 0.08, 0.09], [x, 0.9, -0.655]);
        k.box('shade', [0.72, 0.05, 0.08], [x, 0.37, -0.66]);
      }
      for (const s of [-1, 1]) {
        k.box('adobe', [0.3, 0.82, 1.15], [s * 2.32, 0.41, -0.35]);
        k.cyl('adobe', 0.15, 0.15, 1.15, 8, [s * 2.32, 0.82, -0.35], [PI / 2, 0, 0]);
      }
    },
  },

  /*
    Autumn Woods: a log cabin, cut away at the front. Logs stacked with
    their pale cut ends showing at the corners, a shingled roof sloping
    off the back, a plank door, and leaves that have fallen on it.
  */
  logCabin: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      log: { color: '#8a5a33', rough: 0.9 },
      cut: { color: '#d0a774', rough: 0.9 },
      roof: { color: '#6a3a26', rough: 0.9 },
      line: { color: p.bars, rough: 0.9 },
      door: { color: '#a8743f', rough: 0.9 },
      leafA: { color: '#d9772b', rough: 0.9 },
      leafB: { color: '#b8442e', rough: 0.9 },
    }),
    build(k) {
      platform(k);
      for (const y of span(0.12, 1.06, 5)) {
        k.cyl('log', 0.12, 0.12, 5.0, 8, [0, y, -0.86], [0, 0, PI / 2]);
        for (const s of [-1, 1]) k.cyl('cut', 0.112, 0.112, 0.02, 8, [s * 2.51, y, -0.86], [0, 0, PI / 2]);
      }
      for (const s of [-1, 1]) {
        for (const y of span(0.235, 0.94, 4)) {
          k.cyl('log', 0.11, 0.11, 1.25, 8, [s * 2.36, y, -0.36], [PI / 2, 0, 0]);
          k.cyl('cut', 0.102, 0.102, 0.02, 8, [s * 2.36, y, 0.28], [PI / 2, 0, 0]);
        }
      }
      // A plank door with a dark frame, not a dark hole.
      k.box('line', [0.66, 0.9, 0.03], [0, 0.45, -0.735]);
      for (const x of span(-0.2, 0.2, 3)) k.box('door', [0.18, 0.82, 0.04], [x, 0.43, -0.72]);
      k.box('line', [0.6, 0.06, 0.05], [0, 0.6, -0.7]);
      // The roof slopes DOWN to the back, ridge forward: from this camera
      // the whole slope shows, and none of it is in front of a figure.
      const slope = Math.atan2(0.36, 0.62);
      k.box('roof', [5.1, 0.08, 0.76], [0, 1.3, -0.81], [-slope, 0, 0]);
      for (const f of [0.3, 0.6]) k.box('line', [5.1, 0.02, 0.03], [0, 1.47 - f * 0.36 + 0.05, -0.5 - f * 0.62], [-slope, 0, 0]);
      k.cyl('log', 0.09, 0.09, 5.15, 8, [0, 1.48, -0.5], [0, 0, PI / 2]);
      [[-1.9, -0.7], [-0.6, -0.85], [0.7, -0.62], [1.6, -0.9], [2.1, -0.7], [-1.2, -0.95]].forEach(([x, z], i) =>
        k.ball(i % 2 ? 'leafA' : 'leafB', 0.09, [x, 1.56 + (z + 0.5) * 0.58, z], [1, 0.25, 0.8], 8, [0, i, 0]),
      );
    },
  },

  /*
    Frozen Lights: an ice frame hung with icicles, snow lying on top of
    it. The ice carries a little of the aurora's glow, rising and
    falling slowly.
  */
  icicleCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      snow: { color: '#eef6fa', rough: 0.85 },
      ice: { color: '#a6e2f2', rough: 0.15, metal: 0.05, glow: '#40c8c0', glowAmount: 0.45, opacity: 0.9 },
      deep: { color: '#6cb6d8', rough: 0.2, glow: '#2f9fc0', glowAmount: 0.35, opacity: 0.92 },
    }),
    build(k) {
      platform(k);
      // Snow only along the rim: a white floor made pale icicles vanish.
      for (const z of [-1, 1]) k.box('snow', [PLATFORM_W + 0.06, 0.08, 0.16], [0, -0.03, z * (PLATFORM_D / 2 - 0.05)]);
      // The beams are ice too, with only a thin crust of snow: a thick
      // white top read as a garden bench, not a cage.
      k.box('ice', [4.75, 0.16, 0.18], [0, 1.25, -0.86]);
      k.box('snow', [4.8, 0.03, 0.1], [0, 1.345, -0.88]);
      span(-2.15, 2.15, 21).forEach((x, i) => {
        const len = 0.4 + 0.55 * (0.5 + 0.5 * Math.sin(i * 1.7)) + 0.12 * jit(i);
        k.cone('ice', 0.075 + 0.03 * jit(i + 40), len, 5, [x, 1.17 - len / 2, -0.86], [PI, 0, 0]);
      });
      for (const s of [-1, 1]) {
        k.box('ice', [0.18, 0.16, 1.2], [s * 2.32, 1.25, -0.3]);
        k.box('snow', [0.1, 0.03, 1.2], [s * 2.34, 1.345, -0.3]);
        for (const z of [-0.86, 0.28]) k.cyl('deep', 0.09, 0.13, 1.25, 6, [s * 2.32, 0.62, z]);
        span(-0.66, 0.1, 4).forEach((z, i) => {
          const len = 0.25 + 0.3 * jit(i + s * 7);
          k.cone('ice', 0.05, len, 5, [s * 2.32, 1.17 - len / 2, z], [PI, 0, 0]);
        });
        // Ice pushing up from the floor in the back corner.
        for (const [dx, h, tilt] of [[0, 0.7, 0.1], [0.18, 0.5, -0.25], [-0.16, 0.42, 0.3]] as const)
          k.cone('deep', 0.08, h, 5, [s * (2.05 + dx), h / 2, -0.66], [0, 0, s * tilt]);
      }
    },
    tick(t, live) {
      const ice = live.mats.ice;
      if (ice) std(ice).emissiveIntensity = 0.28 + 0.1 * Math.sin(t * 1.1);
      const deep = live.mats.deep;
      if (deep) std(deep).emissiveIntensity = 0.24 + 0.08 * Math.sin(t * 1.1 + 1.6);
    },
  },

  /*
    Crystal Cavern: a cage the cave grew. Shards of violet and teal
    crystal stand round the pen leaning outwards, in clusters at the
    corners, glowing and slowly pulsing out of step with each other.
  */
  crystalCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      rock: { color: '#3e3350', rough: 0.95 },
      amethyst: { color: '#b48cff', rough: 0.2, metal: 0.1, glow: '#7a4cff', glowAmount: 0.55, opacity: 0.92 },
      aqua: { color: '#8ae4ea', rough: 0.2, metal: 0.1, glow: '#2fbac6', glowAmount: 0.5, opacity: 0.92 },
    }),
    build(k) {
      platform(k);
      const shard = (mat: string, x: number, z: number, h: number, w: number, tx: number, tz: number, i: number) =>
        k.put(mat, new THREE.OctahedronGeometry(1, 0), [x, h * 0.42, z], [tx, jit(i) * 1.2, tz], [w, h / 2, w]);
      for (const x of span(-2.0, 2.0, 7)) k.put('rock', new THREE.DodecahedronGeometry(0.22, 0), [x, 0.04, -0.9], ZERO, [1.2, 0.6, 0.9]);
      span(-2.2, 2.2, 15).forEach((x, i) => {
        const h = 0.75 + 0.55 * (0.5 + 0.5 * Math.sin(i * 2.3));
        shard(i % 2 ? 'aqua' : 'amethyst', x, -0.84, h, 0.1 + 0.04 * jit(i), -0.15, 0.08 * Math.sin(i), i);
      });
      for (const s of [-1, 1]) {
        [-0.55, -0.2, 0.15].forEach((z, i) =>
          shard(i % 2 ? 'amethyst' : 'aqua', s * 2.3, z, 0.65 + 0.3 * jit(i + s * 5), 0.1, 0, -s * 0.2, i + 20),
        );
        for (const [dx, h, tz] of [[0, 1.35, 0.05], [0.16, 0.95, 0.35], [-0.12, 0.8, -0.3]] as const)
          shard('amethyst', s * (2.22 + dx), -0.86, h, 0.15, -0.1, -s * tz, 30 + dx * 10);
        shard('aqua', s * 2.12, 0.72, 0.45, 0.09, 0.2, -s * 0.25, 44);
      }
    },
    tick(t, live) {
      const a = live.mats.amethyst;
      if (a) std(a).emissiveIntensity = 0.5 + 0.18 * Math.sin(t * 1.6);
      const b = live.mats.aqua;
      if (b) std(b).emissiveIntensity = 0.45 + 0.15 * Math.sin(t * 1.6 + 2);
    },
  },

  /*
    Sky Kingdom: a golden birdcage. Half a dome of gold wire stands
    behind the row, its ribs meeting under a ring at the top — which is
    how a birdcage looks from above, and above is where this camera is.
    The front half is left off so the figures are not seen through wire.
  */
  birdcage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      gold: { color: '#e2b44c', metal: 0.7, rough: 0.3 },
      cloud: { color: '#fbfdff', rough: 1 },
    }),
    build(k) {
      platform(k);
      const cz = -0.36;
      const rx = 2.45;
      const ry = 1.38;
      const rz = 0.62;
      for (const th of span(0, PI, 13)) {
        const pts: V3[] = span(0, PI / 2, 7).map((ph) => [rx * Math.cos(th) * Math.cos(ph), ry * Math.sin(ph), cz - rz * Math.sin(th) * Math.cos(ph)]);
        k.tube('gold', pts, 0.022, 10);
      }
      for (const y of [0.04, 0.42, 0.85, 1.15]) {
        const c = Math.cos(Math.asin(y / ry));
        const pts: V3[] = span(0, PI, 15).map((th) => [rx * c * Math.cos(th), y, cz - rz * c * Math.sin(th)]);
        k.tube('gold', pts, y < 0.1 ? 0.04 : 0.018, 24);
      }
      k.ring('gold', 0.17, 0.035, [0, 1.6, cz], ZERO, PI * 2, 16);
      k.ball('gold', 0.1, [0, 1.4, cz]);
      // A low run of bars along the open front. Anything up to about 1.0
      // here draws BELOW the figures on screen, so it cages them without
      // crossing them — and a birdcage needs its bars.
      for (const x of span(-2.4, 2.4, 25)) k.cyl('gold', 0.016, 0.016, 0.5, 4, [x, 0.25, 0.88]);
      k.box('gold', [4.85, 0.04, 0.04], [0, 0.5, 0.88]);
      // And a swing, hung behind the row.
      for (const x of [-0.28, 0.28]) k.cyl('gold', 0.008, 0.008, 0.62, 4, [x, 1.02, -0.72]);
      k.cyl('gold', 0.02, 0.02, 0.6, 6, [0, 0.71, -0.72], [0, 0, PI / 2]);
      for (const s of [-1, 1]) {
        k.box('gold', [0.06, 0.06, PLATFORM_D + 0.04], [s * (PLATFORM_W / 2 + 0.01), 0.0, 0]);
        for (const [x, y, z, r] of [[2.55, -0.3, -0.6, 0.4], [2.6, -0.42, 0.25, 0.34], [2.3, -0.45, -1.05, 0.36]] as const)
          k.ball('cloud', r, [s * x, y, z], [1, 0.62, 0.8], 10);
      }
      k.box('gold', [PLATFORM_W + 0.04, 0.06, 0.06], [0, 0.0, PLATFORM_D / 2 + 0.01]);
    },
  },

  /*
    Moon Base: an airlock pod. A ribbed white hull curving over the back
    of the pen, a round hatch with a wheel in the middle of it, a
    porthole each side, hazard stripes on the lip and a pair of status
    lights — the red one blinks.
  */
  airlockPod: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.6, metal: 0.3 },
      hull: { color: '#cfd3db', rough: 0.45, metal: 0.35, twoSided: true },
      rib: { color: p.bars, rough: 0.4, metal: 0.5 },
      hazard: { color: '#e0b03c', rough: 0.6 },
      stripe: { color: '#2a2c33', rough: 0.6 },
      glass: { color: '#9fdcff', rough: 0.1, metal: 0.2 },
      go: { color: '#7dffb0', unlit: true },
      stop: { color: '#ff7a6b', unlit: true },
    }),
    build(k) {
      platform(k);
      const cz = -0.35;
      const sy = 1.25;
      const sz = 0.62;
      k.put('hull', new THREE.CylinderGeometry(1, 1, 3.7, 14, 1, true, PI / 2, PI / 2).rotateZ(PI / 2).scale(1, sy, sz), [0, 0, cz]);
      for (const s of [-1, 1]) {
        const phi = s > 0 ? PI : PI * 1.5;
        k.put('hull', new THREE.SphereGeometry(1, 8, 6, phi, PI / 2, 0, PI / 2).scale(0.6, sy, sz), [s * 1.85, 0, cz]);
        k.cyl('glass', 0.13, 0.13, 0.03, 12, [s * 1.2, 0.72, -0.8], [PI / 2, 0, 0]);
        k.ring('rib', 0.15, 0.03, [s * 1.2, 0.72, -0.78], ZERO, PI * 2, 14);
      }
      for (const x of [-1.85, -0.9, 0.9, 1.85])
        k.put('rib', new THREE.TorusGeometry(1, 0.03, 5, 12, PI / 2).rotateY(PI / 2).scale(1, sy, sz), [x, 0, cz]);
      // The hatch, and its wheel.
      k.cyl('rib', 0.36, 0.36, 0.06, 18, [0, 0.55, -0.8], [PI / 2, 0, 0]);
      k.ring('hazard', 0.4, 0.05, [0, 0.55, -0.77], ZERO, PI * 2, 20);
      k.ring('stripe', 0.17, 0.025, [0, 0.55, -0.75], ZERO, PI * 2, 14);
      for (const r of [PI / 4, -PI / 4]) k.box('stripe', [0.36, 0.035, 0.02], [0, 0.55, -0.75], [0, 0, r]);
      span(-2.3, 2.3, 16).forEach((x, i) => k.box(i % 2 ? 'stripe' : 'hazard', [0.29, 0.04, 0.12], [x, 0.0, 0.93]));
      k.ball('go', 0.06, [-1.4, 1.27, cz]);
      k.in('beacon');
      k.ball('stop', 0.06, [1.4, 1.27, cz]);
      k.in('base');
    },
    tick(t, live) {
      const b = live.layers.beacon;
      if (b) b.visible = Math.sin(t * 3.4) > -0.2;
    },
  },

  /*
    Snowy Hollow: an igloo, cut away at the front so the prisoners can
    be seen inside it. Block seams in courses, a thick rim round the
    cut, drifts at its foot and a few snowballs ready.
  */
  igloo: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      snow: { color: '#eef4f9', rough: 0.85 },
      hollow: { color: '#b4cadc', rough: 0.9, inside: true },
      rim: { color: '#fbfdff', rough: 0.8 },
      seam: { color: '#7d9cb8', rough: 0.9 },
      drift: { color: '#eef4f8', rough: 0.9 },
    }),
    build(k) {
      // The floor stays the board's blue-grey: on white, a white igloo
      // was not there at all.
      platform(k);
      // Deep rather than tall: from nearly overhead an igloo is its
      // rings of blocks seen from above, so the dome reaches back well
      // past the platform (a snowbank carries it) and stays low.
      k.box('drift', [PLATFORM_W, FLOOR, 0.6], [0, -FLOOR / 2, -1.28]);
      const cz = -0.45;
      const rx = 2.45;
      const ry = 1.2;
      const rz = 1.15;
      // One dome, two materials: white outside, shaded blue inside, so
      // the hollow the figures stand in reads as a hollow.
      k.put('snow', new THREE.SphereGeometry(1, 20, 8, PI, PI, 0, PI / 2).scale(rx, ry, rz), [0, 0, cz]);
      k.put('hollow', new THREE.SphereGeometry(1, 20, 8, PI, PI, 0, PI / 2).scale(rx, ry, rz), [0, 0, cz]);
      k.tube('rim', span(0, PI, 17).map((a) => [rx * Math.cos(a), ry * Math.sin(a), cz] as V3), 0.09, 32);
      // Courses of blocks: rings, with the joints staggered between them.
      // On the OUTSIDE of the dome: from this camera, nearly overhead,
      // the top of the dome is what shows, far more than its inside.
      const courses = [0, 0.3, 0.58, 0.84, 1.04];
      for (const face of [1.012, 0.985]) courses.forEach((y, ci) => {
        const c = Math.cos(Math.asin(Math.min(0.99, y / ry))) * face;
        if (ci > 0) k.tube('seam', span(0, PI, 15).map((a) => [rx * c * Math.cos(a), y, cz - rz * c * Math.sin(a)] as V3), 0.028, 24);
        if (ci === courses.length - 1) return;
        const y2 = courses[ci + 1];
        const n = 7 - ci;
        for (let j = 0; j < n; j++) {
          const a = (PI * (j + (ci % 2 ? 0.5 : 1))) / (n + (ci % 2 ? 0 : 1));
          const pt = (yy: number): V3 => {
            const cc = Math.cos(Math.asin(Math.min(0.99, yy / ry))) * face;
            return [rx * cc * Math.cos(a), yy, cz - rz * cc * Math.sin(a)];
          };
          k.tube('seam', [pt(y), pt((y + y2) / 2), pt(y2)], 0.024, 3);
        }
      });
      for (const s of [-1, 1]) {
        k.ball('drift', 0.3, [s * 2.45, 0.02, -0.25], [1, 0.45, 1.3], 10);
        for (const [dx, y, dz] of [[0, 0.11, 0], [0.22, 0.11, 0.05], [0.1, 0.3, 0.02]] as const)
          k.ball('rim', 0.11, [s * (1.98 + dx), y, 0.62 + dz], ONE, 8);
      }
    },
  },

  /*
    Volcano Rim: obsidian — black glassy bars, each with a point, two
    cross-bars set slightly askew, and embers glowing at the foot of
    every bar and along the platform's seams. The embers breathe.
  */
  obsidianCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      glass: { color: '#2a2233', metal: 0.3, rough: 0.12 },
      sheen: { color: '#4a3a58', metal: 0.3, rough: 0.2 },
      ember: { color: '#5a1c10', glow: '#ff5a1f', glowAmount: 1.3, rough: 0.8 },
    }),
    build(k) {
      platform(k);
      k.box('ember', [PLATFORM_W + 0.02, 0.03, 0.05], [0, -0.005, PLATFORM_D / 2]);
      k.box('ember', [4.4, 0.04, 0.2], [0, 0.0, -0.72]);
      // Each bar is a knapped blade of volcanic glass: a stretched
      // octahedron, uneven in height and lean, with a splinter at its
      // foot — struck from rock, not forged.
      const bar = (x: number, z: number, h: number, i: number) => {
        const lean = 0.09 * Math.sin(i * 2.1);
        k.put('glass', new THREE.OctahedronGeometry(1, 0), [x, h * 0.48, z], [0, PI / 4 + 0.3 * jit(i), lean], [0.13 + 0.05 * jit(i + 3), h / 2, 0.09]);
        k.put('sheen', new THREE.OctahedronGeometry(1, 0), [x + 0.09, 0.2, z + 0.03], [0, jit(i + 7), -0.35], [0.06, 0.24, 0.05]);
        k.ball('ember', 0.085, [x, 0.03, z + 0.08], [1, 0.5, 1], 6);
      };
      span(-2.2, 2.2, 12).forEach((x, i) => bar(x, -0.84, 0.95 + 0.4 * jit(i), i));
      for (const [y, r] of [[0.32, 0.04], [0.92, -0.035]] as const) k.box('sheen', [4.6, 0.09, 0.08], [0, y, -0.79], [0.1, 0, r]);
      for (const s of [-1, 1]) {
        [-0.5, -0.15, 0.2].forEach((z, i) => bar(s * 2.3, z, 0.8 + 0.2 * jit(i + s * 9), i + 20 + s));
        k.box('sheen', [0.09, 0.1, 1.15], [s * 2.3, 0.85, -0.3], [0.03 * s, 0, 0]);
        k.box('ember', [0.05, 0.03, PLATFORM_D], [s * PLATFORM_W / 2, -0.005, 0]);
      }
    },
    tick(t, live) {
      const e = live.mats.ember;
      if (e) std(e).emissiveIntensity = 1.2 + 0.45 * Math.sin(t * 2.1) + 0.2 * Math.sin(t * 5.3);
    },
  },

  /*
    Sunny Farm: a red chicken coop. A gable end with white trim and a
    round window, a shingled roof, a ramp down from the hatch, straw on
    the floor, chicken wire round the open sides — and a hen on the roof.
  */
  chickenCoop: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      straw: { color: '#e2c46c', rough: 1 },
      red: { color: '#b5443b', rough: 0.8 },
      trim: { color: '#f2ede3', rough: 0.7 },
      roof: { color: '#5e4b40', rough: 0.85 },
      wood: { color: '#9c7448', rough: 0.9 },
      wire: { color: '#d0d5da', metal: 0.4, rough: 0.5 },
      gloom: { color: p.bars, rough: 1 },
      hen: { color: '#f7f3ea', rough: 0.8 },
      comb: { color: '#d2453a', rough: 0.7 },
      beak: { color: '#e8a33a', rough: 0.7 },
    }),
    build(k) {
      platform(k);
      k.box('straw', [4.7, 0.03, 1.8], [0, 0.0, 0]);
      k.box('red', [4.9, 0.95, 0.26], [0, 0.475, -0.87]);
      k.box('trim', [4.96, 0.07, 0.05], [0, 0.95, -0.73]);
      // The gable: a triangular prism, apex up.
      k.put('red', new THREE.CylinderGeometry(1, 1, 0.26, 3).rotateX(-PI / 2).scale(1.386, 0.25, 1), [0, 1.075, -0.87]);
      const pitch = Math.atan2(0.375, 1.2);
      for (const s of [-1, 1]) {
        k.box('trim', [0.07, 0.95, 0.05], [s * 2.42, 0.475, -0.73]);
        k.box('roof', [1.36, 0.06, 0.34], [s * 0.6, 1.17, -0.86], [0, 0, -s * pitch]);
        k.box('trim', [1.32, 0.05, 0.04], [s * 0.6, 1.13, -0.725], [0, 0, -s * pitch]);
        k.box('roof', [1.32, 0.06, 0.4], [s * 1.86, 1.0, -0.92], [0.12, 0, 0]);
        // Chicken wire: a diamond lattice down each open side.
        for (const z of span(-0.7, 0.3, 6))
          for (const r of [0.75, -0.75]) k.box('wire', [0.012, 0.012, 0.3], [s * 2.3, 0.3, z], [r, 0, 0]);
        for (const y of [0.05, 0.58]) k.box('wire', [0.015, 0.015, 1.1], [s * 2.3, y, -0.2]);
        k.box('trim', [0.06, 0.62, 0.06], [s * 2.3, 0.31, 0.3]);
      }
      k.ring('trim', 0.11, 0.028, [0, 1.11, -0.735], ZERO, PI * 2, 16);
      k.cyl('gloom', 0.1, 0.1, 0.02, 14, [0, 1.11, -0.74], [PI / 2, 0, 0]);
      // The hatch with its X brace, and the ramp down from it.
      k.box('wood', [0.42, 0.55, 0.03], [0, 0.3, -0.73]);
      for (const r of [0.65, -0.65]) k.box('trim', [0.05, 0.66, 0.02], [0, 0.3, -0.71], [0, 0, r]);
      k.box('wood', [0.36, 0.03, 0.5], [0, 0.12, -0.48], [0.5, 0, 0]);
      for (const f of [0.25, 0.5, 0.75]) k.box('roof', [0.36, 0.025, 0.03], [0, 0.24 - f * 0.24 + 0.02, -0.7 + f * 0.44]);
      // The hen.
      k.ball('hen', 0.11, [-1.8, 1.12, -0.88], [1.25, 0.9, 0.9], 10);
      k.ball('hen', 0.065, [-1.66, 1.22, -0.85], ONE, 8);
      k.cone('comb', 0.03, 0.06, 5, [-1.66, 1.3, -0.85]);
      k.cone('beak', 0.02, 0.05, 4, [-1.6, 1.22, -0.83], [0, 0, -PI / 2]);
    },
  },

  /*
    Treasure Beach: the prisoners are kept in a treasure chest, standing
    on its gold. A shallow chest on the sand, gold banded, its domed lid
    thrown back to show the red lining, with a heap of coins and gems in
    each back corner.

    The chest is only as deep as the row of figures needs. A lid as
    deep as the whole pen would stand twice as high as anything the
    picture has room for.
  */
  treasureChest: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 1 },
      wood: { color: '#7a4a26', rough: 0.8 },
      gold: { color: '#e3b23c', metal: 0.65, rough: 0.3 },
      coins: { color: '#f2c94c', metal: 0.5, rough: 0.35 },
      velvet: { color: '#8a2534', rough: 0.9 },
      gemA: { color: '#d64a5c', metal: 0.2, rough: 0.2 },
      gemB: { color: '#3fb58a', metal: 0.2, rough: 0.2 },
      gemC: { color: '#4a8fd6', metal: 0.2, rough: 0.2 },
    }),
    build(k) {
      platform(k, 'platform', -0.25);
      for (const z of [-0.5, 0.5]) {
        k.box('wood', [4.9, 0.55, 0.1], [0, 0.025, z]);
        k.box('gold', [4.96, 0.06, 0.13], [0, 0.31, z]);
        for (const x of [-1.62, 1.62]) k.box('gold', [0.1, 0.57, 0.13], [x, 0.025, z]);
      }
      for (const s of [-1, 1]) {
        k.box('wood', [0.1, 0.55, 1.1], [s * 2.4, 0.025, 0]);
        k.box('gold', [0.13, 0.06, 1.1], [s * 2.4, 0.31, 0]);
        k.ball('coins', 0.2, [s * 2.22, 0.0, -0.3], [1, 0.6, 0.85], 10);
        k.put(s > 0 ? 'gemA' : 'gemB', new THREE.OctahedronGeometry(0.07, 0), [s * 2.2, 0.14, -0.3]);
        k.put('gemC', new THREE.OctahedronGeometry(0.06, 0), [s * 2.28, 0.09, -0.16]);
      }
      k.box('coins', [4.7, 0.04, 0.9], [0, -0.02, 0]);
      [0, -0.72, 0.72, -1.44, 1.44].forEach((x, i) => {
        for (const z of [-0.3, 0.3]) k.cyl('coins', 0.07, 0.07, 0.02, 8, [x + 0.05 * jit(i), 0.02, z], [0.3 * jit(i + 3), 0, 0.3]);
      });
      // The lid, hinged along the back of the chest and thrown back.
      k.in('lid', [0, 0.3, -0.5], [-1.85, 0, 0]);
      k.put('wood', new THREE.CylinderGeometry(0.5, 0.5, 4.9, 12, 1, false, 0, PI).rotateZ(PI / 2), [0, 0, 0.5]);
      // The underside is what faces the camera once the lid is back: a
      // wooden frame round a red lining, crossed by the gold straps.
      k.box('velvet', [4.4, 0.02, 0.7], [0, -0.012, 0.5]);
      for (const x of [-1.62, 1.62, -0.55, 0.55]) {
        k.put('gold', new THREE.CylinderGeometry(0.52, 0.52, 0.1, 12, 1, true, 0, PI).rotateZ(PI / 2), [x, 0, 0.5]);
        k.box('gold', [0.1, 0.03, 1.0], [x, -0.02, 0.5]);
      }
      k.box('gold', [4.92, 0.05, 0.05], [0, -0.01, 0.99]);
      k.box('gold', [0.3, 0.05, 0.22], [0, -0.025, 0.9]);
      for (const x of [-2.2, -1.1, 1.1, 2.2]) k.ball('gold', 0.04, [x, -0.03, 0.9], ONE, 6);
      k.in('base');
    },
  },

  /*
    Candy Meadow: a gingerbread house. Gingerbread walls piped with
    icing, a frosted roof dotted with sweets and gumdrops on the ridge,
    warm windows and a door, and a candy cane at each front corner.
  */
  gingerbread: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.6 },
      ginger: { color: '#a9652f', rough: 0.85 },
      dark: { color: '#7a451f', rough: 0.85 },
      icing: { color: '#fbf4ea', rough: 0.55 },
      pink: { color: '#f08fb5', rough: 0.5 },
      mint: { color: '#6fd3a8', rough: 0.5 },
      lemon: { color: '#f3cf5a', rough: 0.5 },
      cane: { color: '#d9485a', rough: 0.4 },
      pane: { color: '#ffd98a', rough: 0.4 },
    }),
    build(k) {
      platform(k);
      for (const z of [-1, 1]) k.box('icing', [PLATFORM_W + 0.04, 0.05, 0.08], [0, -0.02, z * PLATFORM_D / 2]);
      for (const x of span(-2.35, 2.35, 21)) k.ball('icing', 0.08, [x, -0.06, PLATFORM_D / 2 + 0.02], [1, 1.4, 0.6], 8);
      k.box('ginger', [4.9, 0.85, 0.22], [0, 0.425, -0.88]);
      k.cyl('icing', 0.045, 0.045, 4.9, 6, [0, 0.86, -0.77], [0, 0, PI / 2]);
      for (const x of span(-2.3, 2.3, 19)) k.ball('icing', 0.035, [x, 0.08, -0.765], ONE, 6);
      for (const x of [-1.45, 1.45]) {
        k.box('pane', [0.5, 0.4, 0.03], [x, 0.48, -0.765]);
        for (const y of [0.27, 0.69]) k.box('icing', [0.6, 0.05, 0.04], [x, y, -0.75]);
        for (const dx of [-0.28, 0, 0.28]) k.box('icing', [0.05, 0.46, 0.04], [x + dx, 0.48, -0.75]);
      }
      k.box('dark', [0.55, 0.62, 0.03], [0, 0.31, -0.76]);
      k.tube('icing', span(0, PI, 9).map((a) => [0.3 * Math.cos(a), 0.62 + 0.12 * Math.sin(a), -0.745] as V3), 0.03, 12);
      k.ball('mint', 0.05, [0.17, 0.3, -0.74]);
      const slope = Math.atan2(0.39, 0.6);
      k.box('ginger', [5.1, 0.1, 0.76], [0, 1.06, -0.85], [-slope, 0, 0]);
      k.box('icing', [5.12, 0.04, 0.74], [0, 1.115, -0.83], [-slope, 0, 0]);
      for (const x of span(-2.4, 2.4, 17)) k.ball('icing', 0.07, [x, 1.2, -0.53], [1, 1.4, 0.8], 8);
      const sweets = ['pink', 'mint', 'lemon'];
      [0.32, 0.68].forEach((f, row) =>
        span(-2.1 + row * 0.3, 2.1 - row * 0.3, 8 - row).forEach((x, i) =>
          k.ball(sweets[(i + row) % 3], 0.06, [x, 1.25 - f * 0.39 + 0.07, -0.55 - f * 0.6], [1, 0.6, 1], 8),
        ),
      );
      span(-2.0, 2.0, 6).forEach((x, i) => k.ball(sweets[i % 3], 0.1, [x, 1.3, -0.6], [1, 0.9, 1], 10));
      for (const s of [-1, 1]) {
        const x = s * 2.3;
        const z = 0.3;
        k.cyl('icing', 0.06, 0.06, 1.0, 8, [x, 0.5, z]);
        for (const y of [0.12, 0.32, 0.52, 0.72, 0.92]) k.cyl('cane', 0.064, 0.064, 0.07, 8, [x, y, z], [0, 0, 0.35]);
        k.ring('icing', 0.14, 0.06, [x - s * 0.14, 1.0, z], [0, s > 0 ? 0 : PI, 0], PI, 10);
      }
    },
  },

  /*
    Glow Glade: a cage of willow roots, woven — two families of roots
    leaning opposite ways and passing in front of and behind each other
    — with glowing spores caught in the weave and small glowing caps
    at the corners. The glow breathes slowly.
  */
  willowCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 1 },
      root: { color: '#5d4a35', rough: 1 },
      rootLight: { color: '#7b6447', rough: 1 },
      moss: { color: '#3d7a4c', rough: 1 },
      spore: { color: '#c8ffb0', glow: '#8cff9a', glowAmount: 0.9, rough: 0.6 },
    }),
    build(k) {
      platform(k);
      // Weave along a straight edge from a to b (in x or z), at height 0..h.
      const weave = (along: 'x' | 'z', fixed: number, from: number, to: number, n: number, h: number, seed: number) => {
        const step = (to - from) / n;
        for (let i = -1; i <= n; i++) {
          for (const dir of [-1, 1]) {
            const pts: V3[] = [];
            for (let j = 0; j <= 4; j++) {
              const t = j / 4;
              const a = Math.min(to, Math.max(from, from + step * (i + 0.5) + dir * (t - 0.5) * step * 1.6));
              const bulge = 0.05 * Math.sin(t * PI * 3 + (dir > 0 ? 0 : PI) + i);
              pts.push(along === 'x' ? [a, t * h, fixed + bulge] : [fixed + bulge, t * h, a]);
            }
            k.tube((i + dir + seed) % 2 ? 'root' : 'rootLight', pts, 0.034, 8);
          }
        }
      };
      weave('x', -0.86, -2.3, 2.3, 7, 1.2, 0);
      for (const s of [-1, 1]) {
        weave('z', s * 2.3, -0.86, 0.3, 2, 1.0, 1);
        // A braided rim along the top, and a root arching over the corner.
        k.tube('root', [[s * 2.3, 1.0, 0.3], [s * 2.32, 1.12, -0.3], [s * 2.3, 1.2, -0.86], [s * 1.2, 1.22, -0.88], [0, 1.2, -0.86]], 0.05, 20);
        k.tube('rootLight', [[s * 2.4, 0, 0.35], [s * 2.25, 0.9, -0.3], [s * 1.7, 1.42, -0.75], [s * 0.9, 1.3, -0.9]], 0.045, 16);
        for (const [x, z] of [[2.1, 0.62], [2.25, -0.95], [0.6, -1.0]] as const) {
          k.cyl('rootLight', 0.025, 0.035, 0.16, 5, [s * x, 0.08, z]);
          k.ball('spore', 0.08, [s * x, 0.17, z], [1, 0.5, 1], 8);
        }
        for (const z of [-0.9, 0.1]) k.ball('moss', 0.22, [s * 2.4, -0.02, z], [1.1, 0.35, 1.6], 8);
      }
      for (const x of span(-2.0, 2.0, 5)) k.ball('moss', 0.22, [x, -0.02, -0.95], [1.6, 0.35, 0.8], 8);
      [[-1.9, 0.5], [-1.2, 0.95], [-0.5, 0.35], [0.3, 0.8], [1.0, 0.6], [1.7, 1.05], [2.0, 0.3], [-2.3, 0.75], [2.3, 0.55]].forEach(([x, y], i) =>
        k.ball('spore', 0.055, [x, y, Math.abs(x) > 2.2 ? -0.2 - 0.3 * jit(i) : -0.8], ONE, 6),
      );
    },
    tick(t, live) {
      const s = live.mats.spore;
      if (s) std(s).emissiveIntensity = 0.8 + 0.35 * Math.sin(t * 1.4);
    },
  },

  /*
    Pirate Cove: the brig below decks. A planked bulkhead under a heavy
    beam, square iron bars with riveted bands in front of it and down
    the sides, a padlock, deck planks underfoot and a lantern hanging
    from the beam, swinging with the ship.
  */
  brig: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      plank: { color: '#6e4c2f', rough: 0.9 },
      dark: { color: '#46301d', rough: 0.9 },
      seam: { color: p.bars, rough: 0.9 },
      iron: { color: '#35373c', metal: 0.6, rough: 0.4 },
      brass: { color: '#c9a04a', metal: 0.6, rough: 0.35 },
      flame: { color: '#ffc56e', unlit: true },
    }),
    build(k) {
      platform(k);
      for (const z of span(-0.6, 0.6, 5)) k.box('seam', [4.7, 0.012, 0.025], [0, 0.004, z]);
      k.box('plank', [4.9, 1.2, 0.18], [0, 0.6, -0.9]);
      for (const y of [0.3, 0.6, 0.9]) k.box('seam', [4.9, 0.025, 0.02], [0, y, -0.805]);
      k.box('dark', [5.0, 0.18, 0.22], [0, 1.27, -0.82]);
      for (const x of span(-2.1, 2.1, 15)) {
        k.box('iron', [0.06, 1.16, 0.06], [x, 0.58, -0.66]);
        k.ball('iron', 0.03, [x, 0.62, -0.62], ONE, 6);
      }
      for (const y of [0.12, 0.62, 1.1]) k.box('iron', [4.4, 0.07, 0.05], [0, y, -0.64]);
      for (const s of [-1, 1]) {
        k.box('dark', [0.1, 0.55, 0.1], [s * 2.25, 0.98, -0.72], [0, 0, s * 0.6]);
        for (const z of span(-0.5, 0.3, 5)) k.box('iron', [0.06, 1.0, 0.06], [s * 2.3, 0.5, z]);
        for (const y of [0.12, 0.95]) k.box('iron', [0.05, 0.07, 1.2], [s * 2.3, y, -0.25]);
      }
      k.box('brass', [0.06, 0.16, 0.14], [2.36, 0.55, -0.1]);
      k.ring('iron', 0.055, 0.014, [2.36, 0.66, -0.1], [0, PI / 2, 0], PI, 8);
      k.in('lamp', [0, 1.18, -0.55]);
      k.cyl('iron', 0.01, 0.01, 0.16, 4, [0, -0.08, 0]);
      k.cone('brass', 0.1, 0.08, 6, [0, -0.2, 0]);
      k.cyl('flame', 0.065, 0.065, 0.16, 6, [0, -0.32, 0]);
      for (const a of [0, 1, 2, 3]) k.box('brass', [0.015, 0.17, 0.015], [0.07 * Math.cos(a * PI / 2 + PI / 4), -0.32, 0.07 * Math.sin(a * PI / 2 + PI / 4)]);
      k.cyl('brass', 0.09, 0.09, 0.03, 6, [0, -0.415, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.lamp;
      if (l) l.rotation.z = 0.08 * Math.sin(t * 1.3);
    },
  },

  /*
    Coral Reef: a giant clam. The prisoners stand on its mantle inside
    the scalloped lip of the lower shell; the upper shell stands open
    behind them, ribbed outside, lined inside, and a pearl sits at the
    back. The clam breathes — the shell eases open and shut a little.
  */
  giantClam: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      shell: { color: '#f2e2d2', rough: 0.5, twoSided: true },
      rib: { color: '#cfa78f', rough: 0.6 },
      mantle: { color: '#3fa9a8', rough: 0.5, twoSided: true },
      spot: { color: '#8fe6d6', rough: 0.5 },
      pearl: { color: '#f7f2ff', rough: 0.15, metal: 0.25 },
    }),
    build(k) {
      platform(k);
      k.put('mantle', new THREE.CircleGeometry(1, 28).rotateX(-PI / 2).scale(2.36, 1, 0.88), [0, 0.012, 0]);
      span(0, PI * 2, 27).slice(0, 26).forEach((a, i) => {
        k.ball('shell', 0.17, [2.42 * Math.cos(a), 0.04, 0.92 * Math.sin(a)], [1, 0.5, 1], 8, [0, -a, 0]);
        if (i % 2) k.ball('spot', 0.05, [1.9 * Math.cos(a), 0.02, 0.66 * Math.sin(a)], [1, 0.3, 1], 6);
      });
      k.ball('pearl', 0.15, [0, 0.15, -0.62], ONE, 14);
      // The upper shell, built closed over the pen and then swung open on
      // its hinge along the back.
      k.in('lid', [0, 0.06, -0.92], [-1.45, 0, 0]);
      k.put('shell', new THREE.SphereGeometry(1, 22, 6, 0, PI * 2, 0, PI / 2).scale(2.4, 0.38, 0.62), [0, 0, 0.62]);
      // What faces the camera is the INSIDE of the shell, so the ribs are
      // laid just inside its surface and fan out from the hinge, the way
      // a clam's do.
      const inside = (x: number, z: number): V3 => {
        const u = 1 - (x / 2.4) ** 2 - ((z - 0.62) / 0.62) ** 2;
        return [x, 0.38 * Math.sqrt(Math.max(0, u)) * 0.93 - 0.012, z];
      };
      for (const a of span(0.12, PI - 0.12, 11)) {
        const rim: V3 = [2.36 * Math.cos(a), 0, 0.62 + 0.6 * Math.sin(a)];
        k.tube('rib', span(0.04, 1, 6).map((t) => inside(rim[0] * t, rim[2] * t)), 0.03, 8);
      }
      // The giant clam's coloured lip, round the inside of the rim.
      k.tube('mantle', span(0.05, PI - 0.05, 19).map((a) => [2.26 * Math.cos(a), 0.02, 0.62 + 0.56 * Math.sin(a)] as V3), 0.06, 36);
      span(0, PI, 13).forEach((a) => k.ball('shell', 0.13, [2.4 * Math.cos(a), 0.0, 0.62 + 0.62 * Math.sin(a)], [1, 0.5, 1], 8, [0, -a, 0]));
      k.in('base');
    },
    tick(t, live) {
      const lid = live.layers.lid;
      if (lid) lid.rotation.x = -1.45 + 0.06 * Math.sin(t * 1.1);
    },
  },

  /*
    Rooftop City: a fire-escape landing. A brick wall with two lit
    windows and a ladder up it, a slatted steel floor, and a railing of
    thin balusters round the open sides.
  */
  fireEscape: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      steel: { color: p.bars, metal: 0.55, rough: 0.45 },
      brick: { color: '#9c4c3c', rough: 0.95 },
      mortar: { color: '#cbb8a4', rough: 1 },
      frame: { color: '#d9d4cb', rough: 0.7 },
      lit: { color: '#f6cf7e', rough: 0.5 },
    }),
    build(k) {
      platform(k);
      for (const z of span(-0.75, 0.75, 11)) k.box('steel', [4.7, 0.025, 0.06], [0, 0.0, z]);
      k.box('brick', [4.9, 1.32, 0.2], [0, 0.66, -0.9]);
      span(0.22, 1.1, 5).forEach((y, row) => {
        k.box('mortar', [4.9, 0.02, 0.012], [0, y, -0.797]);
        for (const x of span(-2.2 + (row % 2) * 0.22, 2.2, 10)) k.box('mortar', [0.016, 0.22, 0.012], [x, y - 0.11, -0.797]);
      });
      for (const x of [-1.2, 1.2]) {
        k.box('frame', [0.62, 0.56, 0.04], [x, 0.66, -0.79]);
        k.box('lit', [0.5, 0.44, 0.04], [x, 0.66, -0.775]);
        k.box('frame', [0.03, 0.44, 0.05], [x, 0.66, -0.77]);
        k.box('frame', [0.5, 0.03, 0.05], [x, 0.7, -0.77]);
        k.box('frame', [0.7, 0.05, 0.1], [x, 0.36, -0.76]);
      }
      // A ladder up the wall to the roof.
      for (const x of [-2.05, -1.8]) k.box('steel', [0.03, 1.3, 0.03], [x, 0.65, -0.74]);
      for (const y of span(0.15, 1.2, 7)) k.box('steel', [0.25, 0.02, 0.02], [-1.925, y, -0.74]);
      // The railing.
      const rail = (len: number, pos: V3, alongZ: boolean) => {
        for (const y of [0.42, 0.85]) k.box('steel', alongZ ? [0.04, 0.04, len] : [len, 0.04, 0.04], [pos[0], y, pos[2]]);
        for (const a of span(-len / 2, len / 2, Math.round(len / 0.2) + 1))
          k.box('steel', [0.022, 0.85, 0.022], alongZ ? [pos[0], 0.425, pos[2] + a] : [pos[0] + a, 0.425, pos[2]]);
      };
      rail(4.4, [0, 0, 0.86], false);
      for (const s of [-1, 1]) rail(1.66, [s * 2.2, 0, 0.03], true);
    },
  },

  /*
    Toy Room: a painted toy chest, its flat lid propped open and spotted
    with dots, building blocks and a ball tumbling out of the back
    corners. Paint and toys where the beach chest has gold and wood.
  */
  toyChest: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      paint: { color: '#5fb8c4', rough: 0.55 },
      lid: { color: '#f2a65a', rough: 0.55 },
      trim: { color: '#fff2d6', rough: 0.6 },
      dotA: { color: '#f4d35e', rough: 0.5 },
      dotB: { color: '#e86f8a', rough: 0.5 },
      blockR: { color: '#e2574c', rough: 0.55 },
      blockB: { color: '#4a86d4', rough: 0.55 },
      blockY: { color: '#f2c84b', rough: 0.55 },
      blockG: { color: '#4fb36a', rough: 0.55 },
    }),
    build(k) {
      platform(k, 'platform', -0.25);
      for (const z of [-0.5, 0.5]) {
        k.box('paint', [4.9, 0.55, 0.1], [0, 0.025, z]);
        k.box('trim', [4.9, 0.05, 0.14], [0, 0.3, z]);
      }
      for (const s of [-1, 1]) {
        k.box('paint', [0.1, 0.55, 1.1], [s * 2.4, 0.025, 0]);
        for (const z of [-0.5, 0.5]) k.cyl('trim', 0.09, 0.09, 0.62, 10, [s * 2.42, 0.03, z]);
      }
      k.box('trim', [4.7, 0.04, 0.9], [0, -0.02, 0]);
      // Toys in the back corners, clear of the row.
      k.box('blockR', [0.26, 0.26, 0.26], [2.2, 0.13, -0.32], [0, 0.3, 0]);
      k.box('blockB', [0.24, 0.24, 0.24], [2.18, 0.38, -0.3], [0, -0.3, 0]);
      k.box('blockY', [0.24, 0.24, 0.24], [-2.18, 0.12, -0.36], [0, 0.5, 0]);
      k.ball('blockG', 0.17, [-2.2, 0.41, -0.33], ONE, 12);
      k.ring('trim', 0.17, 0.02, [-2.2, 0.41, -0.33], [0.4, 0, 0], PI * 2, 14);
      k.in('lid', [0, 0.3, -0.5], [-1.78, 0, 0]);
      k.box('lid', [4.9, 0.1, 1.02], [0, 0.05, 0.51]);
      k.box('trim', [4.96, 0.04, 0.06], [0, 0.05, 1.0]);
      span(-1.9, 1.9, 6).forEach((x, i) => {
        for (const z of [0.3, 0.72])
          k.cyl((i + (z > 0.5 ? 1 : 0)) % 2 ? 'dotA' : 'dotB', 0.12, 0.12, 0.02, 12, [x + (z > 0.5 ? 0.32 : 0), -0.005, z]);
      });
      k.in('base');
    },
  },

  /*
    Dino Valley, 20 Oct 2026: a cage of dinosaur bones. The bamboo
    cage's footprint exactly — bars along the back and down both sides,
    open at the front — so it stands clear of every figure the same way;
    only the material is new. Every bar is a bone, knobbed at both ends,
    the rails are long bones lashed across them, and a horned skull sits
    on each back corner.
  */
  boneCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      bone: { color: p.bars, rough: 0.65 },
      knob: { color: '#f4ecd6', rough: 0.6 },
      socket: { color: '#3a2e24', rough: 0.9 },
      horn: { color: '#d8c8a2', rough: 0.6 },
      lash: { color: '#6e5a3a', rough: 0.9 },
    }),
    build(k) {
      platform(k);
      const bar = (x: number, z: number, h: number) => {
        k.cyl('bone', 0.04, 0.046, h, 7, [x, h / 2, z]);
        for (const y of [0.04, h]) {
          for (const dx of [-0.035, 0.035]) k.ball('knob', 0.05, [x + dx, y, z], ONE, 8);
        }
      };
      const rail = (len: number, pos: V3, rot: V3, along: 'x' | 'z') => {
        k.cyl('bone', 0.038, 0.038, len, 7, pos, rot);
        for (const s of [-1, 1]) {
          const end: V3 = along === 'x' ? [pos[0] + (s * len) / 2, pos[1], pos[2]] : [pos[0], pos[1], pos[2] + (s * len) / 2];
          k.ball('knob', 0.06, end, ONE, 8);
        }
      };
      span(-2.25, 2.25, 14).forEach((x, i) => bar(x, -0.86, 1.18 + 0.06 * jit(i)));
      for (const y of [0.32, 1.08]) rail(4.6, [0, y, -0.8], [0, 0, PI / 2], 'x');
      for (const s of [-1, 1]) {
        for (const z of [-0.5, -0.15, 0.2]) bar(s * 2.28, z, 1.16);
        for (const y of [0.32, 1.08]) rail(1.15, [s * 2.22, y, -0.33], [PI / 2, 0, 0], 'z');
        // Lashings where the rails cross the corner bars.
        for (const y of [0.32, 1.08]) k.ring('lash', 0.06, 0.016, [s * 2.25, y, -0.84], [PI / 2, 0, 0], PI * 2, 10);
        // A horned skull on the back corner, looking out.
        k.ball('bone', 0.16, [s * 2.25, 1.38, -0.82], [1, 0.75, 1.15], 10);
        k.ball('bone', 0.1, [s * 2.25, 1.32, -0.66], [1, 0.8, 1.2], 8);
        for (const dx of [-0.06, 0.06]) k.ball('socket', 0.04, [s * 2.25 + dx, 1.42, -0.7], ONE, 6);
        for (const dx of [-0.08, 0.08]) k.cyl('horn', 0.005, 0.03, 0.18, 6, [s * 2.25 + dx, 1.52, -0.78], [-0.6, 0, dx * 3]);
      }
    },
  },

  /*
    Sun Temple, season 2 of the pass (21 Oct 2026): a shrine of cut
    sandstone. Pillars along the back carry a carved lintel with a gold
    sun on its face, low walls with a pillar at each end run down the
    sides, and a brazier burns on each back corner. The bamboo cage's
    footprint — bars along the back and down both sides, open at the
    front — so it stands clear of every figure the same way.
  */
  sunShrine: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      stone: { color: '#e8d0a0', rough: 0.9 },
      carved: { color: '#c8a264', rough: 0.9 },
      dark: { color: p.bars, rough: 0.9 },
      gold: { color: '#f0b240', rough: 0.35, metal: 0.5 },
      flame: { color: '#ffb347', unlit: true },
      core: { color: '#fff0b0', unlit: true },
    }),
    build(k) {
      platform(k);
      for (const x of span(-2.0, 2.0, 9)) k.box('carved', [0.02, 0.012, 1.5], [x, 0.004, 0]);
      for (const x of span(-1.6, 1.6, 6)) {
        k.box('stone', [0.16, 1.1, 0.16], [x, 0.55, -0.86]);
        k.box('carved', [0.22, 0.08, 0.22], [x, 1.12, -0.86]);
        k.box('carved', [0.22, 0.06, 0.22], [x, 0.03, -0.86]);
      }
      k.box('stone', [4.0, 0.18, 0.26], [0, 1.25, -0.86]);
      k.box('carved', [4.1, 0.06, 0.3], [0, 1.37, -0.86]);
      // The sun on the lintel's face, eight rays round it.
      k.cyl('gold', 0.2, 0.2, 0.04, 20, [0, 1.25, -0.71], [PI / 2, 0, 0]);
      k.cyl('core', 0.1, 0.1, 0.05, 16, [0, 1.25, -0.71], [PI / 2, 0, 0]);
      for (const a of span(0, PI * 2 - PI / 4, 8)) {
        k.cone('gold', 0.04, 0.12, 4, [Math.cos(a) * 0.28, 1.25 + Math.sin(a) * 0.28, -0.71], [0, 0, a - PI / 2]);
      }
      for (const s of [-1, 1]) {
        k.box('stone', [0.16, 0.6, 1.1], [s * 2.28, 0.3, -0.33]);
        k.box('stone', [0.18, 1.0, 0.18], [s * 2.28, 0.5, 0.2]);
        k.box('stone', [0.2, 1.3, 0.2], [s * 2.28, 0.65, -0.86]);
        k.box('carved', [0.26, 0.06, 0.26], [s * 2.28, 1.33, -0.86]);
        // A brazier on each back corner, burning.
        k.cyl('dark', 0.13, 0.07, 0.12, 8, [s * 2.28, 1.42, -0.86]);
        k.in(`flame${s > 0 ? 'R' : 'L'}`, [s * 2.28, 1.46, -0.86]);
        k.cone('flame', 0.1, 0.24, 7, [0, 0.12, 0]);
        k.cone('core', 0.05, 0.13, 6, [0, 0.065, 0]);
        k.in('base');
      }
    },
    tick(t, live) {
      flicker(live.layers.flameL, t, 0);
      flicker(live.layers.flameR, t, 2.1);
    },
  },

  /*
    Moon Garden, season 2 of the pass: a torii gate at the back of the
    pen — two round lacquered posts, the curved top beam with its
    upturned ends, the tie beam under it — over a bamboo fence that runs
    along the back and down both sides, and three paper lanterns hanging
    from the tie beam, swinging gently.
  */
  toriiGate: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      lacquer: { color: '#9a2f2a', rough: 0.5 },
      dark: { color: p.bars, rough: 0.8 },
      stone: { color: '#8a93a8', rough: 0.95 },
      bamboo: { color: '#8aa36a', rough: 0.8 },
      paper: { color: '#ffe9b0', unlit: true },
    }),
    build(k) {
      platform(k);
      for (const z of span(-0.6, 0.6, 7)) k.box('stone', [4.6, 0.01, 0.02], [0, 0.004, z]);
      for (const s of [-1, 1]) {
        k.cyl('lacquer', 0.09, 0.11, 1.35, 10, [s * 2.1, 0.675, -0.86]);
        k.cyl('dark', 0.14, 0.14, 0.08, 10, [s * 2.1, 0.04, -0.86]);
      }
      k.box('lacquer', [4.9, 0.12, 0.16], [0, 1.36, -0.86]);
      k.box('dark', [5.0, 0.06, 0.2], [0, 1.45, -0.86]);
      for (const s of [-1, 1]) k.box('dark', [0.3, 0.1, 0.2], [s * 2.5, 1.5, -0.86], [0, 0, s * -0.35]);
      k.box('lacquer', [4.4, 0.1, 0.12], [0, 1.1, -0.86]);
      k.box('lacquer', [0.14, 0.2, 0.14], [0, 1.23, -0.86]);
      for (const x of span(-1.9, 1.9, 12)) k.cyl('bamboo', 0.03, 0.03, 0.9, 6, [x, 0.45, -0.8]);
      for (const y of [0.3, 0.75]) k.cyl('bamboo', 0.025, 0.025, 4.0, 6, [0, y, -0.76], [0, 0, PI / 2]);
      for (const s of [-1, 1]) {
        for (const z of span(-0.55, 0.2, 4)) k.cyl('bamboo', 0.03, 0.03, 0.9, 6, [s * 2.28, 0.45, z]);
        for (const y of [0.3, 0.75]) k.cyl('bamboo', 0.025, 0.025, 0.95, 6, [s * 2.24, y, -0.18], [PI / 2, 0, 0]);
      }
      [-1.3, 0, 1.3].forEach((x, i) => {
        k.in(`lantern${i}`, [x, 1.05, -0.86]);
        k.cyl('dark', 0.008, 0.008, 0.12, 4, [0, -0.06, 0]);
        k.cyl('paper', 0.1, 0.1, 0.22, 10, [0, -0.23, 0]);
        // A knob on top rather than a cap: a cap hid the light from this camera.
        k.cyl('dark', 0.04, 0.04, 0.03, 8, [0, -0.11, 0]);
        k.cyl('dark', 0.11, 0.11, 0.02, 10, [0, -0.34, 0]);
        k.in('base');
      });
    },
    tick(t, live) {
      for (let i = 0; i < 3; i++) {
        const l = live.layers[`lantern${i}`];
        if (l) l.rotation.z = 0.07 * Math.sin(t * 1.1 + i * 2.0);
      }
    },
  },

  /*
    Gingerbread Village, Season 1 of the pass, Sugar & Snow (8 Nov
    2026): a biscuit pen. A gingerbread back wall capped with icing and
    studded with gumdrops, and candy-stick bars — cream with brown
    stripes, never red, to stay clear of the Red face — along the back
    and down both sides, open at the front like every pen. A snow-iced
    rail runs along the top of the bars.
  */
  biscuitPen: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.8 },
      ginger: { color: '#9a5a2a', rough: 0.85 },
      dark: { color: '#6e3c14', rough: 0.85 },
      icing: { color: '#fff8f0', rough: 0.55 },
      stick: { color: p.bars, rough: 0.5 },
      stripe: { color: '#7a4418', rough: 0.5 },
      pink: { color: '#f2a4c6', rough: 0.5 },
      mint: { color: '#a6e3cc', rough: 0.5 },
      lemon: { color: '#f5df96', rough: 0.5 },
    }),
    build(k) {
      platform(k);
      // Icing piped round the platform's edge.
      for (const z of [-1, 1]) k.box('icing', [PLATFORM_W + 0.04, 0.04, 0.07], [0, -0.02, (z * PLATFORM_D) / 2]);
      for (const x of span(-2.3, 2.3, 19)) k.ball('icing', 0.07, [x, -0.05, PLATFORM_D / 2 + 0.02], [1, 1.3, 0.6], 8);
      // The back wall: a gingerbread slab, an icing cap, gumdrops along it.
      k.box('ginger', [4.9, 0.95, 0.22], [0, 0.475, -0.88]);
      k.box('dark', [4.9, 0.06, 0.24], [0, 0.03, -0.88]);
      k.box('icing', [5.0, 0.1, 0.3], [0, 0.98, -0.88]);
      for (const x of span(-2.4, 2.4, 13)) k.ball('icing', 0.09, [x, 0.93, -0.74], [1, 0.5, 0.6], 8);
      const sweets = ['pink', 'mint', 'lemon'];
      span(-2.1, 2.1, 8).forEach((x, i) => k.ball(sweets[i % 3], 0.09, [x, 1.08, -0.88], [1, 0.75, 1], 10));
      // An iced window either side and a door in the middle, drawn on the slab.
      for (const x of [-1.5, 1.5]) {
        k.box('icing', [0.55, 0.05, 0.03], [x, 0.3, -0.765]);
        k.box('icing', [0.55, 0.05, 0.03], [x, 0.7, -0.765]);
        for (const dx of [-0.25, 0.25]) k.box('icing', [0.05, 0.45, 0.03], [x + dx, 0.5, -0.765]);
      }
      k.box('dark', [0.5, 0.6, 0.03], [0, 0.3, -0.765]);
      k.tube('icing', span(0, PI, 9).map((a) => [0.28 * Math.cos(a), 0.6 + 0.12 * Math.sin(a), -0.75] as V3), 0.03, 12);
      // Candy-stick bars down both sides, with brown stripes, under an iced rail.
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.3, 4)) {
          k.cyl('stick', 0.05, 0.05, 0.95, 8, [s * 2.3, 0.475, z]);
          for (const y of [0.15, 0.4, 0.65, 0.88]) k.cyl('stripe', 0.052, 0.052, 0.06, 8, [s * 2.3, y, z], [0, 0, 0.3]);
        }
        k.box('icing', [0.14, 0.08, 1.15], [s * 2.3, 0.98, -0.15]);
        for (const z of span(-0.65, 0.35, 5)) k.ball('icing', 0.06, [s * 2.3, 0.98, z], [1, 0.9, 1], 8);
      }
    },
  },

  /*
    Twinkle Market, Season 1 of the pass: a market stall. Four wooden
    posts carry a striped awning (cream and teal) over the pen, with a
    paper lantern hanging from its front edge and swinging; a wooden
    counter runs along the back with parcels on it, and wooden bars run
    down both sides and along the back under the counter.
  */
  marketStall: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      wood: { color: p.bars, rough: 0.85 },
      dark: { color: '#4a3a2e', rough: 0.85 },
      cream: { color: '#f0e6d2', rough: 0.8 },
      teal: { color: '#3a8a8f', rough: 0.8 },
      crimson: { color: '#b84a5c', rough: 0.7 },
      gold: { color: '#e8c25a', rough: 0.4, metal: 0.4 },
      paper: { color: '#ffe2a8', unlit: true },
      snow: { color: '#eef3f8', rough: 0.9 },
    }),
    build(k) {
      platform(k);
      // Posts at the four corners of the pen; the back pair taller.
      for (const s of [-1, 1]) {
        k.cyl('wood', 0.06, 0.07, 1.3, 8, [s * 2.3, 0.65, -0.84]);
        k.cyl('wood', 0.06, 0.07, 1.1, 8, [s * 2.3, 0.55, 0.4]);
      }
      // The counter along the back, parcels on it.
      k.box('wood', [4.75, 0.08, 0.5], [0, 0.55, -0.7]);
      k.box('dark', [4.75, 0.5, 0.06], [0, 0.28, -0.46]);
      const wraps = ['crimson', 'teal', 'cream', 'crimson', 'teal'];
      span(-1.9, 1.9, 5).forEach((x, i) => {
        const h = 0.18 + (i % 2) * 0.08;
        k.box(wraps[i], [0.26, h, 0.26], [x, 0.59 + h / 2, -0.72]);
        k.box('gold', [0.27, h + 0.01, 0.05], [x, 0.59 + h / 2, -0.72]);
        k.box('gold', [0.05, h + 0.01, 0.27], [x, 0.59 + h / 2, -0.72]);
      });
      // The awning: sloping from the back posts to the front, striped, snow on it.
      const slope = Math.atan2(0.2, 1.2);
      span(-2.2, 2.2, 9).forEach((x, i) => k.box(i % 2 ? 'teal' : 'cream', [0.55, 0.05, 1.2], [x, 1.2, -0.22], [slope, 0, 0]));
      k.box('snow', [5.0, 0.05, 0.42], [0, 1.3, -0.58], [slope, 0, 0]);
      // A scalloped front edge.
      for (const x of span(-2.2, 2.2, 9)) k.ball(x % 1 ? 'cream' : 'teal', 0.14, [x, 1.08, 0.4], [1, 0.6, 0.3], 8);
      // Bars: wooden rails along the back under the counter and down both sides.
      for (const y of [0.15, 0.4]) k.cyl('wood', 0.025, 0.025, 4.6, 6, [0, y, -0.84], [0, 0, PI / 2]);
      for (const s of [-1, 1]) {
        for (const z of span(-0.55, 0.2, 4)) k.cyl('wood', 0.03, 0.03, 0.9, 6, [s * 2.3, 0.45, z]);
        for (const y of [0.3, 0.75]) k.cyl('wood', 0.025, 0.025, 1.15, 6, [s * 2.3, y, -0.2], [PI / 2, 0, 0]);
      }
      // The lantern hanging from the front edge, swinging.
      k.in('lantern', [0, 1.06, 0.3]);
      k.cyl('dark', 0.008, 0.008, 0.1, 4, [0, -0.05, 0]);
      k.cyl('paper', 0.09, 0.09, 0.2, 10, [0, -0.21, 0]);
      k.cyl('dark', 0.035, 0.035, 0.03, 8, [0, -0.1, 0]);
      k.cyl('dark', 0.1, 0.1, 0.02, 10, [0, -0.32, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.lantern;
      if (l) l.rotation.z = 0.08 * Math.sin(t * 1.3);
    },
  },

  /*
    Butterfly House, Season 5 of the pass, Wind & Wings (11 Dec 2026): a
    white wire flower stand shaped like a bird cage, the long kind with
    an arched top and a dome in the middle that a Victorian
    conservatory kept its plants on. Seven hoops of white wire arch
    from the back of the pen over to a low scalloped rail at the front,
    one between each pair of figures and never over one, so a rescue
    still lifts straight up. Two shelves of slats step up the back,
    crowded with clay pots of whatever was in flower, no two the same;
    ivy trails off one end and somebody has left a small watering can
    on the other. Petals have fallen from the pots onto the stand. Two
    butterflies sit on it, slowly opening and closing their wings. Sky
    Kingdom's birdcage is gold and half a dome; this one is white, long
    and full of plants.
  */
  flowerStand: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      iron: { color: p.bars, rough: 0.5 },
      clay: { color: '#b8623c', rough: 0.9 },
      leaf: { color: '#4f9a4a', rough: 0.85 },
      pink: { color: '#e88aa8', rough: 0.6 },
      cream: { color: '#fff3dc', rough: 0.6 },
      lilac: { color: '#b9a0e0', rough: 0.6 },
      morpho: { color: '#4fa8e8', rough: 0.4 },
      rose: { color: '#f08ab8', rough: 0.5 },
    }),
    build(k) {
      platform(k);
      // The hoops, in planes between the figures: up the back, over, and
      // down to the front rail.
      const HOOPS = span(-2.16, 2.16, 7);
      const arch: [number, number][] = [
        [-0.92, 0.02], [-0.92, 0.7], [-0.76, 1.02], [-0.4, 1.18], [0.02, 1.19],
        [0.42, 1.04], [0.72, 0.7], [0.86, 0.34], [0.86, 0.02],
      ];
      for (const x of HOOPS) k.tube('iron', arch.map(([z, y]) => [x, y, z] as V3), 0.027, 16);
      // Rails tying them together, behind and in front of the row, never over it.
      k.box('iron', [4.36, 0.03, 0.03], [0, 1.16, -0.46]);
      k.box('iron', [4.36, 0.03, 0.03], [0, 1.02, 0.46]);
      for (const y of [0.03, 0.72]) k.box('iron', [4.36, 0.035, 0.035], [0, y, -0.92]);
      // Wire bars up the back, a hand apart.
      for (const x of span(-1.98, 1.98, 23)) {
        if (HOOPS.some((h) => Math.abs(h - x) < 0.05)) continue;
        k.cyl('iron', 0.011, 0.011, 0.7, 3, [x, 0.37, -0.92]);
      }
      // The front: a low rail and a scallop of wire between each pair of hoops.
      k.box('iron', [4.36, 0.03, 0.03], [0, 0.03, 0.86]);
      for (const x of span(-1.8, 1.8, 6)) k.ring('iron', 0.34, 0.013, [x, 0.03, 0.86], ZERO, PI, 10);
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.55, 4)) k.cyl('iron', 0.011, 0.011, 0.5, 3, [s * 2.16, 0.25, z]);
        k.box('iron', [0.03, 0.03, 1.5], [s * 2.16, 0.5, -0.02]);
      }
      // The dome on the middle of the back, with its ring to hang it by:
      // what makes a long wire stand a bird cage. As wide as the gap
      // between the two middle figures allows, and behind them.
      const dz = -0.58;
      const DOME = 0.33;
      k.ring('iron', DOME, 0.02, [0, 1.17, dz], [PI / 2, 0, 0], PI * 2, 18);
      for (const a of span(0, PI * 2 - PI / 4, 8)) {
        k.tube('iron', span(0, PI / 2, 5).map((ph) => [DOME * Math.cos(a) * Math.cos(ph), 1.17 + 0.23 * Math.sin(ph), dz + DOME * Math.sin(a) * Math.cos(ph)] as V3), 0.015, 6);
      }
      k.ball('iron', 0.042, [0, 1.42, dz]);
      k.ring('iron', 0.05, 0.014, [0, 1.495, dz], ZERO, PI * 2, 10);

      // Two shelves of slats stepping up the back.
      for (const z of [-0.5, -0.57, -0.64]) k.box('iron', [4.2, 0.018, 0.05], [0, 0.33, z]);
      for (const z of [-0.76, -0.83]) k.box('iron', [4.2, 0.018, 0.05], [0, 0.64, z]);
      for (const x of HOOPS) k.box('iron', [0.022, 0.022, 0.4], [x, 0.31, -0.72]);
      // The pots. [x, radius, what grows in it]
      const bloom = ['pink', 'cream', 'lilac'];
      const pot = (x: number, y: number, z: number, r: number, i: number, kind: number) => {
        const h = r * 1.5;
        k.cyl('clay', r, r * 0.72, h, 7, [x, y + h / 2, z]);
        k.cyl('clay', r * 1.1, r * 1.1, r * 0.3, 7, [x, y + h, z]);
        const top = y + h + r * 0.15;
        const c = bloom[i % 3];
        if (kind === 0) {
          // A mound of leaves with flowers sitting in it.
          k.ball('leaf', r * 1.25, [x, top + r * 0.5, z], [1, 0.8, 1], 6);
          for (let f = 0; f < 3; f++) {
            const a = f * 2.1 + i;
            k.ball(c, r * 0.55, [x + Math.cos(a) * r * 0.7, top + r * (0.95 + jit(i * 7 + f) * 0.4), z + Math.sin(a) * r * 0.6], ONE, 5);
          }
        } else if (kind === 1) {
          // A tall one: a head of flowers on a stem, leaves at its foot.
          k.ball('leaf', r * 0.9, [x, top + r * 0.2, z], [1, 0.6, 1], 6);
          k.cyl('leaf', 0.012, 0.012, r * 3.2, 4, [x, top + r * 1.6, z]);
          k.ball(c, r * 0.95, [x, top + r * 3.3, z], [1, 0.85, 1], 6);
          k.ball(c, r * 0.6, [x + r * 0.7, top + r * 2.7, z + r * 0.2], ONE, 5);
        } else if (kind === 2) {
          // A fern: fronds splayed out of the pot.
          for (let f = 0; f < 6; f++) {
            const a = f * 1.05 + i;
            k.cone('leaf', r * 0.4, r * 2.6, 4, [x + Math.cos(a) * r * 0.8, top + r * 0.7, z + Math.sin(a) * r * 0.8], [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], [1, 1, 0.45]);
          }
        } else {
          // Ivy, trailing off the shelf and down.
          k.ball('leaf', r * 1.1, [x, top + r * 0.3, z], [1, 0.6, 1], 6);
          for (const [dx, drop] of [[-0.05, 0.3], [0.04, 0.22], [0.1, 0.14]] as const) {
            k.tube('leaf', [[x + dx, top + r * 0.3, z + r * 0.6], [x + dx * 1.4, top - 0.02, z + r * 1.5], [x + dx * 1.2, top - drop, z + r * 1.7]], 0.014, 6);
            k.ball('leaf', 0.03, [x + dx * 1.2, top - drop, z + r * 1.7], [1, 0.5, 1], 5);
          }
        }
      };
      const lower: [number, number, number][] = [
        [-1.98, 0.085, 3], [-1.62, 0.07, 0], [-1.22, 0.1, 1], [-0.52, 0.09, 0], [-0.2, 0.06, 2],
        [0.34, 0.1, 0], [0.98, 0.075, 1], [1.3, 0.07, 0], [1.62, 0.095, 1],
      ];
      lower.forEach(([x, r, kind], i) => pot(x, 0.34, -0.58 + (jit(i + 3) - 0.5) * 0.06, r, i, kind));
      const upper: [number, number, number][] = [
        [-1.9, 0.08, 0], [-1.5, 0.065, 2], [-1.1, 0.09, 0], [-0.55, 0.07, 1],
        [0.52, 0.08, 0], [1.2, 0.09, 2], [1.7, 0.075, 0], [2.0, 0.06, 3],
      ];
      upper.forEach(([x, r, kind], i) => pot(x, 0.65, -0.8, r, i + 4, kind));
      // The watering can somebody put down on the end of the lower shelf.
      k.cyl('iron', 0.075, 0.08, 0.14, 10, [1.97, 0.41, -0.58]);
      k.cyl('iron', 0.016, 0.022, 0.2, 5, [1.84, 0.45, -0.52], [0.5, 0, 0.95]);
      k.cyl('iron', 0.035, 0.02, 0.03, 8, [1.76, 0.51, -0.475], [0.5, 0, 0.95]);
      k.ring('iron', 0.055, 0.01, [2.04, 0.47, -0.6], [0, 0.45, 0], PI, 8);

      // Petals fallen from the pots, and two leaves, lying on the stand:
      // flat on the floor, where nothing is in a figure's way.
      const fallen: [number, number, string, number][] = [
        [-2.05, -0.3, 'cream', 0.4], [-1.55, 0.52, 'pink', 1.9], [-1.36, 0.68, 'cream', 0.2], [-0.66, 0.45, 'pink', 2.6],
        [0.08, 0.72, 'lilac', 1.1], [0.2, 0.55, 'pink', 0.7], [0.74, -0.34, 'pink', 2.2], [0.92, 0.62, 'cream', 1.5],
        [1.5, 0.47, 'pink', 0.3], [1.96, 0.7, 'lilac', 2.9], [-0.92, 0.74, 'leaf', 0.9], [1.26, 0.76, 'leaf', 2.3],
      ];
      for (const [x, z, mat, turn] of fallen) {
        k.ball(mat, 1, [x, 0.006, z], mat === 'leaf' ? [0.075, 0.006, 0.032] : [0.05, 0.006, 0.036], 5, [0, turn, 0]);
      }

      // The butterflies: wings in their own layer, so they can fold.
      const butterfly = (name: string, wing: string, at: V3, yaw: number) => {
        k.in(name, at, [0, yaw, 0]);
        for (const s of [-1, 1]) {
          k.ball(wing, 1, [s * 0.078, 0.014, -0.022], [0.085, 0.007, 0.062], 6);
          k.ball(wing, 1, [s * 0.06, 0.012, 0.055], [0.06, 0.007, 0.05], 6);
        }
        k.cyl('clay', 0.013, 0.009, 0.17, 5, [0, 0.016, 0.012], [PI / 2, 0, 0]);
        k.in('base');
      };
      // Pink and pale blue, two of the three colours the board allows a
      // butterfly beside the figures (CALM in butterflyLife.tsx), and
      // neither over the figure of its own colour: the pink one is behind
      // the Blue column and the blue one out by Purple and Orange.
      butterfly('flyA', 'rose', [-1.06, 1.185, -0.46], 0.5);
      butterfly('flyB', 'morpho', [1.62, 0.9, -0.59], -0.8);
    },
    tick(t, live) {
      // Seen from above, a wing folding up is a wing growing narrower.
      const a = live.layers.flyA;
      if (a) a.scale.x = 0.3 + 0.7 * Math.abs(Math.sin(t * 0.9));
      const b = live.layers.flyB;
      if (b) b.scale.x = 0.3 + 0.7 * Math.abs(Math.sin(t * 0.7 + 1.3));
    },
  },

  /*
    Lighthouse Point, Season 3 of the pass, Rumble & Rain (11 Dec 2026):
    a giant lobster pot lying along a flat rock. Bent wooden hoops arch
    over the row from a sill at the back to one at the front, one
    between each pair of prisoners and one at each end, so every figure
    stands in a bay of its own with nothing over its head; laths run
    along the hoops and tarred net is laced between them, on the back
    half only, where it is a backdrop. The rock has lumps round its
    edges, sea water lying in its hollows, cracks, barnacles, a strand
    of weed over the back sill and a
    starfish; the pot's float hangs off one end on its line and swings,
    and a crab keeps house by the other, shuffling sideways now and
    then.
  */
  lobsterPot: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      rock: { color: '#5d6368', rough: 0.95 },
      wood: { color: p.bars, rough: 0.9 },
      hoop: { color: '#6a4e34', rough: 0.85 },
      net: { color: '#3a5550', rough: 1 },
      weed: { color: '#5d7a45', rough: 0.9 },
      pale: { color: '#e4e1d2', rough: 0.9 },
      brick: { color: '#9a4a3a', rough: 0.7 },
      shell: { color: '#c47a58', rough: 0.75 },
      pool: { color: '#3d6b78', rough: 0.3 },
    }),
    build(k) {
      platform(k);
      /*
        Sea water left in the hollows of the rock by the last big wave:
        four pools, no two the same shape (the bigger ones are two
        hollows run together), each with a rim of wet stone darker than
        the dry. They lie in the bays between the figures, before or
        behind the row, well clear of where anyone stands.
      */
      const pools: [number, number, number, number, number][] = [
        [0.78, 0.46, 0.17, 0.105, 0.3], [0.64, 0.38, 0.1, 0.085, 1.2],
        [-1.4, -0.38, 0.15, 0.115, -0.5], [-1.51, -0.5, 0.1, 0.075, 0.4],
        [0.03, -0.43, 0.095, 0.07, 0.9], [0.11, -0.5, 0.055, 0.045, 0.2],
        [-0.7, 0.5, 0.085, 0.055, -0.2],
      ];
      for (const [x, z, rx, rz, turn] of pools) {
        k.put('rock', new THREE.CylinderGeometry(1, 1, 0.006, 9), [x, 0.003, z], [0, turn, 0], [rx + 0.04, 1, rz + 0.035]);
        // A hair higher than the cracks, so where one runs into a pool the water covers it.
        k.put('pool', new THREE.CylinderGeometry(1, 1, 0.006, 9), [x + 0.008, 0.01, z - 0.004], [0, turn + 0.4, 0], [rx, 1, rz]);
      }
      /*
        The arch every hoop follows, from the back sill (a 0) over the
        row to the front sill (a pi): a flattened half-oval, tallest a
        little behind the figures.
      */
      const arch = (a: number): [number, number] => [1.16 * Math.pow(Math.sin(a), 0.8), -0.07 - 0.69 * Math.cos(a)];
      const HOOPS = [-2.3, -1.44, -0.72, 0, 0.72, 1.44, 2.3];
      for (const x of HOOPS) {
        k.tube('hoop', span(0, PI, 11).map((a) => [x, arch(a)[0], arch(a)[1]] as V3), 0.03, 20);
      }
      // The sills the hoops stand in, and the laths along the back of the arch.
      k.box('wood', [4.72, 0.07, 0.09], [0, 0.035, -0.76]);
      k.box('wood', [4.72, 0.06, 0.08], [0, 0.03, 0.62]);
      for (const a of [0.34, 0.76, 1.14]) {
        const [y, z] = arch(a);
        k.box('wood', [4.68, 0.024, 0.075], [0, y + 0.02, z - 0.01], [-(PI / 2 - a) * 0.9, 0, 0]);
      }
      // The ends: two uprights and a rail, so the pot is closed at each side.
      for (const s of [-1, 1]) {
        k.box('wood', [0.045, arch(0.62)[0], 0.045], [s * 2.3, arch(0.62)[0] / 2, arch(0.62)[1]]);
        k.box('wood', [0.045, arch(2.2)[0], 0.045], [s * 2.3, arch(2.2)[0] / 2, arch(2.2)[1]]);
        k.box('wood', [0.04, 0.04, 1.16], [s * 2.3, 0.42, -0.08]);
      }
      // The net, laced in diamonds between the hoops up the back.
      const bands: [number, number][] = [[0.02, 0.4], [0.38, 0.77], [0.75, 1.13]];
      for (let h = 0; h + 1 < HOOPS.length; h++) {
        const x0 = HOOPS[h];
        const x1 = HOOPS[h + 1];
        const mid = (x0 + x1) / 2;
        for (const [a0, a1] of bands) {
          for (const [xa, xb] of [[x0, mid], [mid, x1]] as const) {
            for (const flip of [0, 1]) {
              const from = flip ? xb : xa;
              const to = flip ? xa : xb;
              k.tube(
                'net',
                [0, 0.5, 1].map((u) => {
                  const [y, z] = arch(a0 + (a1 - a0) * u);
                  return [from + (to - from) * u, y + 0.005, z + 0.004] as V3;
                }),
                0.011,
                4,
              );
            }
          }
        }
      }
      // The rock: lumps round the back and the sides of the slab, none of them square.
      const lumps: [number, number, number, number, number][] = [
        [-2.38, -0.28, -0.95, 0.34, 0.4], [-1.5, -0.2, -1.04, 0.3, 1.7], [-0.55, -0.34, -1.02, 0.36, 2.9],
        [0.5, -0.22, -1.06, 0.28, 4.1], [1.35, -0.3, -1.0, 0.38, 5.3], [2.3, -0.18, -0.98, 0.3, 0.9],
        [-2.52, -0.3, -0.2, 0.3, 2.2], [-2.5, -0.36, 0.45, 0.26, 3.6], [2.55, -0.26, -0.3, 0.32, 4.7],
        [2.5, -0.38, 0.4, 0.28, 1.3],
      ];
      for (const [x, y, z, r, turn] of lumps) {
        k.put('rock', new THREE.DodecahedronGeometry(r, 0), [x, y, z], [turn * 0.5, turn, turn * 0.8], [1.25, 0.9, 1]);
      }
      // The slab is cracked: three cracks wandering across it, each in short straight runs.
      const cracks: [number, number][][] = [
        [[-2.4, 0.52], [-1.95, 0.44], [-1.5, 0.5], [-1.44, 0.2], [-1.4, -0.3], [-1.2, -0.62]],
        [[0.2, 0.78], [0.02, 0.5], [0.0, 0.1], [-0.04, -0.34], [0.3, -0.6], [0.44, -0.9]],
        [[2.42, -0.5], [1.9, -0.46], [1.47, -0.4], [1.43, 0.05], [1.2, 0.5], [0.8, 0.56]],
      ];
      for (const line of cracks) {
        for (let i = 0; i + 1 < line.length; i++) {
          const [ax, az] = line[i];
          const [bx, bz] = line[i + 1];
          k.box('rock', [Math.hypot(bx - ax, bz - az) + 0.02, 0.012, 0.026], [(ax + bx) / 2, 0.004, (az + bz) / 2], [0, Math.atan2(-(bz - az), bx - ax), 0]);
        }
      }
      // Barnacles on the lumps, in tight little crowds.
      [[-2.44, -0.98], [1.42, -1.06], [2.56, -0.36], [-0.5, -1.08]].forEach(([x, z], n) => {
        for (let i = 0; i < 5; i++) {
          k.ball('pale', 0.022 + jit(n * 9 + i) * 0.014, [x + (jit(n * 5 + i) - 0.5) * 0.2, 0.0 + jit(n * 3 + i) * 0.05, z + (jit(n * 7 + i) - 0.5) * 0.12], [1, 0.7, 1], 5);
        }
      });
      // Weed thrown over the back sill by the last big sea. It hangs beside a
      // hoop, between two figures: straight behind one, this camera drew it
      // growing out of the figure's head.
      const weed: [number, number][] = [[-1.52, 0.05], [-1.4, -0.04], [0.63, 0.04], [0.72, -0.05], [0.8, 0.02]];
      weed.forEach(([x, lean], i) => {
        k.tube('weed', [[x, 0.02, -0.55 + i * 0.01], [x + lean, 0.09, -0.76], [x + lean * 2, 0.03, -0.9], [x + lean * 3, -0.14, -1.0]], 0.022, 8);
      });
      // A starfish on the slab, where the rock runs out past the pot.
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2 + 0.3;
        k.cone('shell', 0.036, 0.13, 5, [-2.36 + Math.cos(a) * 0.07, 0.016, 0.3 + Math.sin(a) * 0.07], [PI / 2, 0, a - PI / 2], [1, 1, 0.5]);
      }
      k.ball('shell', 0.04, [-2.36, 0.016, 0.3], [1, 0.5, 1], 6);

      // The pot's float, on its line from the top of the end hoop.
      k.in('float', [2.3, arch(1.25)[0], arch(1.25)[1]]);
      k.cyl('pale', 0.012, 0.012, 0.42, 4, [0.06, -0.21, 0], [0, 0, 0.28]);
      k.ball('brick', 0.085, [0.13, -0.5, 0], [1, 1.35, 1], 10);
      k.cyl('pale', 0.088, 0.088, 0.05, 10, [0.13, -0.5, 0]);
      k.in('base');

      // The crab.
      k.in('crab', [2.2, 0.03, 0.46]);
      k.ball('shell', 0.075, [0, 0.01, 0], [1.2, 0.5, 0.85], 8);
      for (const s of [-1, 1]) {
        k.ball('shell', 0.034, [s * 0.1, 0.012, 0.075], [1.2, 0.6, 0.8], 6);
        for (let i = 0; i < 3; i++) {
          k.box('shell', [0.075, 0.012, 0.014], [s * 0.115, 0.006, -0.045 + i * 0.035], [0, s * (0.5 - i * 0.35), s * -0.25]);
        }
      }
      k.in('base');
    },
    tick(t, live) {
      const f = live.layers.float;
      if (f) f.rotation.z = 0.12 * Math.sin(t * 1.1) + 0.05 * Math.sin(t * 2.3);
      // A crab goes sideways: a few steps one way, a wait, a few steps back.
      const c = live.layers.crab;
      if (c) c.position.x = 2.2 + 0.1 * Math.sin(t * 0.45) * Math.abs(Math.sin(t * 0.45));
    },
  },

  /*
    Rainforest Falls, Season 3 of the pass, Rumble & Rain (11 Dec 2026):
    a bower of living vines on a slab of mossy rock at the pond's edge.
    An old liana as thick as an arm comes up at each end, with a second
    leaning on it; between each pair of prisoners a thinner vine rises
    at the back with another twined round it, arches over and comes down
    to root again at the front, no two arches the same height, so every
    figure stands in a bay of its own with nothing over its head. Across
    the back the arches are laced together with creepers, in leaf; a
    garland sags from crown to crown with pale flowers on it; tendrils
    curl off the tops; and one loop hangs free at the right-hand end and
    swings. The slab has moss round its edges and in its cracks, and a
    flat stone let into it where each of three arches roots at the front.
  */
  vineCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      liana: { color: '#6b5a3c', rough: 0.95 },
      vine: { color: p.bars, rough: 0.9 },
      leaf: { color: '#3f8f46', rough: 0.8 },
      pale: { color: '#6aa852', rough: 0.8 },
      moss: { color: '#739a44', rough: 1 },
      bloom: { color: '#f8e6ea', rough: 0.6 },
      gold: { color: '#e8c25a', rough: 0.6 },
    }),
    build(k) {
      platform(k);
      // The seven arches: one between each pair of figures and one at each end.
      const GAPS = [-2.3, -1.44, -0.72, 0, 0.72, 1.44, 2.3];
      const CROWN = [1.28, 1.4, 1.2, 1.42, 1.26, 1.36, 1.24];
      /** A leaf: a flattened drop, tilted, hanging by its stalk end. */
      const leaf = (i: number, x: number, y: number, z: number, big = 0.085) =>
        k.ball(i % 3 === 1 ? 'pale' : 'leaf', big * (0.85 + jit(i * 3) * 0.4), [x, y, z], [1, 0.2, 0.64], 6, [0.5 + jit(i) * 0.6, jit(i * 7) * 6.28, 0.3]);
      GAPS.forEach((x, i) => {
        const top = CROWN[i];
        const end = i === 0 || i === GAPS.length - 1;
        const lean = (jit(i * 11) - 0.5) * 0.06;
        // Up the back with a kink in it, over, and down to the front. From
        // the crown forward it keeps dead to the middle of its gap, which
        // is all the room there is between two figures.
        k.tube(
          end ? 'liana' : 'vine',
          [[x + lean, 0, -0.8], [x - lean, top * 0.42, -0.86], [x + lean * 0.5, top * 0.8, -0.78], [x, top, -0.5], [x, top * 0.93, -0.12], [x, top * 0.66, 0.3], [x, top * 0.3, 0.55], [x, 0, 0.64]],
          end ? 0.058 : 0.034,
          22,
        );
        // The one twined round it, up the back.
        k.tube('liana', [[x + 0.06, 0, -0.72], [x - 0.06, top * 0.3, -0.86], [x + 0.06, top * 0.58, -0.74], [x - 0.04, top * 0.84, -0.7], [x + 0.02, top * 0.98, -0.56]], 0.02, 10);
        // Leaves where it goes over, and a tendril curling off four of the tops.
        leaf(i, x - 0.09, top + 0.02, -0.6);
        leaf(i + 20, x + 0.1, top - 0.04, -0.44);
        leaf(i + 40, x + 0.05, top * 0.8, -0.88, 0.1);
        if (i % 2 === 1 || i === 0) k.ring('vine', 0.055, 0.011, [x - 0.03, top + 0.06, -0.62], [0, PI / 2 + i, 0.4], PI * 1.5, 10);
      });
      // The second trunk at each end, leaning on the first, and the roots it has let down.
      for (const s of [-1, 1]) {
        k.tube('liana', [[s * 2.42, 0, -0.36], [s * 2.4, 0.6, -0.56], [s * 2.3, 1.08, -0.78], [s * 2.12, 1.2, -0.9]], 0.046, 14);
        for (const [dx, drop] of [[2.36, 0.62], [2.14, 1.15]] as const) {
          k.tube('liana', [[s * dx, 1.14, -0.9], [s * (dx + 0.02), 1.14 - drop * 0.5, -0.93], [s * dx, 1.14 - drop, -0.91]], 0.012, 5);
        }
      }
      // The lacing across the back: two creepers crossing in each bay.
      for (let i = 0; i + 1 < GAPS.length; i++) {
        const a = GAPS[i];
        const b = GAPS[i + 1];
        const high = 0.86 + jit(i * 5) * 0.26;
        const low = 0.14 + jit(i * 9) * 0.18;
        k.tube('vine', [[a, low, -0.83], [(a + b) / 2, (low + high) / 2 + 0.06, -0.88], [b, high, -0.81]], 0.016, 8);
        k.tube('vine', [[a, high - 0.1, -0.8], [(a + b) / 2, (low + high) / 2 - 0.08, -0.85], [b, low + 0.08, -0.84]], 0.016, 8);
        leaf(i + 60, (a + b) / 2 + 0.06, (low + high) / 2 + 0.1, -0.9, 0.1);
        leaf(i + 70, a + (b - a) * 0.3, low + (high - low) * 0.25, -0.87);
        leaf(i + 80, a + (b - a) * 0.74, high - 0.12, -0.86);
      }
      // The garland, from crown to crown, sagging between them. It passes
      // behind the figures' heads, never over them.
      const swag: V3[] = [];
      GAPS.forEach((x, i) => {
        swag.push([x, CROWN[i] - 0.02, -0.52]);
        if (i + 1 < GAPS.length) {
          const mid = (x + GAPS[i + 1]) / 2;
          const sag = Math.min(CROWN[i], CROWN[i + 1]) - 0.2 - jit(i * 13) * 0.12;
          swag.push([mid, sag, -0.47]);
          leaf(i + 100, mid - 0.12, sag - 0.02, -0.5);
          leaf(i + 110, mid + 0.13, sag + 0.03, -0.48);
          // A flower on four of the six sags: five petals round a gold heart.
          if (i !== 1 && i !== 4) {
            for (let p = 0; p < 5; p++) {
              const turn = (p / 5) * PI * 2 + i;
              k.ball('bloom', 0.04, [mid + Math.cos(turn) * 0.045, sag - 0.07 + Math.sin(turn) * 0.045, -0.44], [1, 0.62, 0.3], 5, [0, 0, turn]);
            }
            k.ball('gold', 0.024, [mid, sag - 0.07, -0.425], ONE, 6);
          }
        }
      });
      k.tube('vine', swag, 0.02, 38);
      // The slab is a rock, not a block: lumps of it stand out round its back
      // and its two ends, none square, so its edge is the edge of a boulder.
      const lumps: [number, number, number, number, number][] = [
        [-2.4, -0.3, -0.92, 0.34, 0.4], [-1.52, -0.22, -1.05, 0.3, 1.7], [-0.6, -0.34, -1.02, 0.36, 2.9], [0.46, -0.24, -1.07, 0.29, 4.1],
        [1.3, -0.32, -1.0, 0.38, 5.3], [2.26, -0.2, -0.97, 0.3, 0.9], [-2.54, -0.32, -0.16, 0.3, 2.2], [-2.5, -0.4, 0.5, 0.27, 3.6],
        [2.56, -0.28, -0.26, 0.32, 4.7], [2.5, -0.4, 0.44, 0.28, 1.3],
      ];
      for (const [x, y, z, r, turn] of lumps) {
        k.put('platform', new THREE.IcosahedronGeometry(r, 0), [x, y, z], [turn * 0.5, turn, turn * 0.8], [1.25, 0.9, 1]);
      }
      // Moss along its back and round its ends, and moss in two cracks.
      for (const x of span(-2.1, 2.1, 6)) k.ball('moss', 0.2, [x + (jit(x * 3 + 50) - 0.5) * 0.3, -0.03, -0.97], [1.5, 0.34, 0.75], 6);
      for (const s of [-1, 1]) {
        k.ball('moss', 0.2, [s * 2.42, -0.03, -0.62], [0.9, 0.34, 1.5], 6);
        k.ball('moss', 0.16, [s * 2.4, -0.03, 0.2], [0.9, 0.34, 1.3], 6);
      }
      const cracks: [number, number][][] = [
        [[-2.44, 0.3], [-2.0, 0.42], [-1.62, 0.36], [-1.42, 0.62], [-1.36, 0.94]],
        [[0.64, 0.96], [0.74, 0.6], [1.08, 0.5], [1.4, 0.56], [1.58, 0.36], [2.44, 0.28]],
      ];
      for (const line of cracks) {
        for (let i = 0; i + 1 < line.length; i++) {
          const [ax, az] = line[i];
          const [bx, bz] = line[i + 1];
          k.box('moss', [Math.hypot(bx - ax, bz - az) + 0.02, 0.012, 0.034], [(ax + bx) / 2, 0.004, (az + bz) / 2], [0, Math.atan2(-(bz - az), bx - ax), 0]);
        }
      }
      // Three flat stones let into the slab at the front, where the arches root.
      for (const [x, z, r, turn] of [[-1.44, 0.7, 0.16, 0.4], [0.02, 0.72, 0.19, 1.3], [1.46, 0.68, 0.15, 2.4]] as const) {
        k.put('liana', new THREE.CylinderGeometry(1, 1.06, 0.03, 7), [x, 0.012, z], [0, turn, 0], [r, 1, r * 0.72]);
      }
      // The top of the slab, which is what the camera sees: moss that has
      // crept in across it in low cushions (thickest at the back and the
      // ends, a few out in the middle where the rain stands), a few leaves
      // and sticks come down on it. All of it lies under 0.05 high, as the
      // floor under a figure's feet may.
      const crept: [number, number, number, number, number][] = [
        [-2.05, -0.58, 0.3, 1.5, 0.4], [-1.12, -0.7, 0.21, 1.9, 1.9], [0.4, -0.62, 0.33, 1.3, 2.8], [1.72, -0.66, 0.25, 1.7, 0.7],
        [2.14, 0.14, 0.2, 1.2, 1.4], [-2.2, 0.3, 0.24, 1.6, 2.6], [-0.56, 0.52, 0.14, 1.4, 0.2], [0.96, 0.46, 0.16, 1.9, 3.4], [-0.1, -0.22, 0.13, 1.6, 1.1],
      ];
      // (The patch of new growth on each cushion and the leaves are flat
      // discs, eight vertices each: the jail's whole budget is 8,000.)
      for (const [x, z, r, long, turn] of crept) {
        k.ball('moss', r, [x, 0, z], [long, 0.13, 1], 6, [0, turn, 0]);
        k.put('pale', new THREE.CircleGeometry(r * 0.5, 6), [x + r * 0.3, r * 0.13 + 0.006, z - r * 0.2], [-PI / 2, 0, turn + 0.6], [long * 0.9, 0.8, 1]);
      }
      for (const [x, z, turn, big] of [[-1.62, 0.5, 0.5, 0.1], [0.62, 0.24, 2.0, 0.085], [1.2, -0.4, 4.1, 0.095], [-0.28, 0.66, 5.3, 0.08], [2.0, 0.6, 1.2, 0.09]] as const) {
        k.put('gold', new THREE.CircleGeometry(big * 0.5, 6), [x, 0.012, z], [-PI / 2, 0, turn], [2.1, 0.8, 1]);
        k.put('leaf', new THREE.CircleGeometry(big, 6), [x + 0.05, 0.016, z + 0.03], [-PI / 2, 0, turn + 1.0], [1.6, 0.7, 1]);
      }
      for (const [x, z, len, turn] of [[-0.9, 0.58, 0.3, 0.4], [1.55, -0.12, 0.26, 2.5], [-1.9, -0.28, 0.22, 1.2]] as const) {
        k.box('liana', [len, 0.016, 0.03], [x, 0.008, z], [0, turn, 0]);
      }

      // The loop that hangs free from the right-hand end, drawn from where it hangs.
      k.in('swing', [2.34, 1.16, -0.46]);
      k.tube('vine', [[0, 0, 0], [0.03, -0.34, 0.03], [0.1, -0.56, 0.06], [0.18, -0.38, 0.09], [0.2, -0.02, 0.1]], 0.018, 14);
      leaf(131, 0.02, -0.3, 0.05);
      leaf(133, 0.17, -0.42, 0.1);
      leaf(134, 0.1, -0.6, 0.07, 0.1);
      k.in('base');
    },
    tick(t, live) {
      const s = live.layers.swing;
      if (s) s.rotation.z = 0.1 * Math.sin(t * 0.9) + 0.04 * Math.sin(t * 2.1);
    },
  },

  /*
    Panda Grove, Season 6 of the pass, Bamboo & Blossom (11 Dec 2026): a
    bamboo cage, and not the jungle's. The jungle's is a row of yellow
    poles tied with vine. This one is a lattice: thin green canes
    crossed on the slant into diamonds and tied with dark rope where
    they cross, between two stout gold posts under a gold rail, the
    canes' tops left sticking up past the rail at whatever length they
    were cut. The sides slope down to a low post at each front corner
    and the front is open. A basket of bamboo shoots stands in the back
    corner, and a bamboo wind chime hangs off an arm at the other end,
    turning in the air.

    The lattice is kept low, lower than the posts: the cub passes
    behind it on its way round (pandaPlace.ts), and is seen over it.
  */
  groveCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      bamboo: { color: p.bars, rough: 0.55 },
      pale: { color: '#b5c070', rough: 0.55 },
      gold: { color: '#d3bf7c', rough: 0.5 },
      rope: { color: '#3b2f26', rough: 1 },
      cut: { color: '#efe8c4', rough: 0.7 },
      moss: { color: '#6f9a5a', rough: 1 },
      shoot: { color: '#8a6a44', rough: 0.9 },
    }),
    build(k) {
      platform(k);
      // The deck: canes laid side by side along the slab, no two the same
      // green, thickness or length, and lashed down across with rope
      // between the figures. All of it lower than a figure's base.
      const deck = [PLATFORM_D / 2 - 0.07, -(PLATFORM_D / 2 - 0.07)];
      const poles = 11;
      for (let i = 0; i < poles; i++) {
        const z = deck[1] + ((deck[0] - deck[1]) * (i + (jit(i + 40) - 0.5) * 0.3)) / (poles - 1);
        const r = 0.05 + jit(i + 60) * 0.012;
        const len = PLATFORM_W - 0.08 - jit(i + 80) * 0.07;
        k.cyl(['bamboo', 'pale', 'gold', 'bamboo', 'pale'][Math.floor(jit(i + 20) * 5)], r, r, len, 6, [(jit(i + 100) - 0.5) * 0.06, -0.012, z], [0, 0, PI / 2]);
      }
      for (const x of [-2.2, 2.19]) {
        k.box('gold', [0.07, 0.014, deck[0] - deck[1] + 0.12], [x, 0.054, 0]);
        for (const z of [-0.5, 0.05, 0.56]) k.box('rope', [0.085, 0.016, 0.028], [x, 0.058, z + (jit(x + z * 9) - 0.5) * 0.1]);
      }
      // A cane's cut end: a pale ring round the dark hollow.
      const cutEnd = (x: number, y: number, z: number, r: number) => {
        k.cyl('cut', r, r, 0.012, 8, [x, y + 0.004, z]);
        k.cyl('rope', r * 0.6, r * 0.6, 0.012, 8, [x, y + 0.009, z]);
      };
      // The four posts: two stout ones at the back, two low ones at the front.
      for (const s of [-1, 1]) {
        k.cyl('gold', 0.078, 0.088, 1.26, 8, [s * 2.3, 0.63, -0.84]);
        cutEnd(s * 2.3, 1.26, -0.84, 0.078);
        for (const y of [0.33, 0.7]) k.cyl('shoot', 0.09, 0.09, 0.018, 8, [s * 2.3, y, -0.84]);
        k.cyl('gold', 0.066, 0.074, 0.6, 8, [s * 2.3, 0.3, 0.62]);
        cutEnd(s * 2.3, 0.6, 0.62, 0.066);
        for (const y of [0.99, 1.06, 0.1]) k.ring('rope', 0.095, 0.022, [s * 2.3, y, -0.84], [PI / 2, 0, 0], PI * 2, 10);
        k.ring('rope', 0.08, 0.02, [s * 2.3, 0.5, 0.62], [PI / 2, 0, 0], PI * 2, 10);
      }
      // The lattice across the back: canes on the slant one way, then the other in front of them.
      const low = 0.07;
      const step = 0.46;
      for (let i = -2; i <= 9; i++) {
        for (const way of [1, -1]) {
          // A cane climbs from its foot at one in one; it starts and stops where a post is in its way.
          const foot = way * (-2.3 + i * step);
          const reach = 0.95 + jit(i * 2 + way) * 0.13;
          const from = Math.max(0, -2.22 - way * foot);
          const to = Math.min(reach, 2.22 - way * foot);
          if (to - from < 0.17) continue;
          const mid = (from + to) / 2;
          k.cyl(way > 0 ? 'bamboo' : 'pale', 0.027, 0.03, (to - from) * Math.SQRT2, 6, [foot + way * mid, low + mid, way > 0 ? -0.865 : -0.805], [0, 0, -way * (PI / 4)]);
        }
      }
      // The rails, top and bottom, and the rope where the canes cross half way up.
      k.cyl('gold', 0.05, 0.05, 4.86, 8, [0, 1.0, -0.835], [0, 0, PI / 2]);
      k.cyl('gold', 0.04, 0.04, 4.6, 8, [0, 0.08, -0.835], [0, 0, PI / 2]);
      for (let i = -4; i <= 4; i++) {
        k.ball('rope', 0.034, [i * step, low + step, -0.79], [1, 1.25, 0.9]);
        if (i % 2 === 0) k.ring('rope', 0.058, 0.015, [i * step + 0.2, 1.0, -0.835], [0, PI / 2, 0], PI * 2, 8);
      }
      // The sides: a rail sloping down to the front post, one along the floor, two uprights and a slanted cane between.
      for (const s of [-1, 1]) {
        k.cyl('gold', 0.04, 0.04, 1.53, 7, [s * 2.3, 0.78, -0.11], [1.85, 0, 0]);
        k.cyl('gold', 0.035, 0.035, 1.46, 7, [s * 2.3, 0.1, -0.11], [PI / 2, 0, 0]);
        k.cyl('bamboo', 0.03, 0.03, 0.82, 6, [s * 2.3, 0.45, -0.36]);
        k.cyl('pale', 0.03, 0.03, 0.66, 6, [s * 2.3, 0.37, 0.14]);
        k.cyl('bamboo', 0.026, 0.026, 0.86, 6, [s * 2.3, 0.44, -0.1], [s > 0 ? 0.62 : -0.62, 0, 0]);
      }
      // Moss on the slab's back corners.
      for (const [x, z, w] of [[-2.05, -0.93, 0.3], [1.5, -0.95, 0.22], [2.32, -0.5, 0.16]] as const) {
        k.ball('moss', 1, [x, 0, z], [w, 0.035, w * 0.6], 8);
      }
      // A basket of shoots in the back corner, behind the last figure.
      k.cyl('gold', 0.15, 0.12, 0.17, 10, [2.02, 0.085, -0.56]);
      k.ring('shoot', 0.15, 0.018, [2.02, 0.17, -0.56], [PI / 2, 0, 0], PI * 2, 12);
      k.ring('shoot', 0.137, 0.012, [2.02, 0.09, -0.56], [PI / 2, 0, 0], PI * 2, 12);
      for (const [x, z, h, lean] of [[1.96, -0.58, 0.2, 0.2], [2.07, -0.52, 0.24, -0.25], [2.04, -0.62, 0.17, 0.1]] as const) {
        k.cone('shoot', 0.045, h, 7, [x, 0.17 + h / 2 - 0.03, z], [lean, 0, lean * 0.6]);
        k.cone('cut', 0.02, h * 0.4, 6, [x + lean * 0.03, 0.17 + h * 0.78 - 0.03, z + lean * 0.03], [lean, 0, lean * 0.6]);
      }
      // The arm the chime hangs from, off the top of the left-hand post.
      k.cyl('gold', 0.028, 0.028, 0.7, 6, [-2.3, 1.2, -0.52], [PI / 2, 0, 0]);
      k.ring('rope', 0.04, 0.012, [-2.3, 1.2, -0.24], [0, 0, 0], PI * 2, 8);
      // The chime: four tubes of different lengths round a wooden clapper.
      k.in('chime', [-2.3, 1.18, -0.24]);
      k.cyl('rope', 0.006, 0.006, 0.1, 4, [0, -0.05, 0]);
      k.cyl('gold', 0.085, 0.085, 0.022, 10, [0, -0.1, 0]);
      [0.3, 0.22, 0.34, 0.26].forEach((len, i) => {
        const a = (i / 4) * PI * 2 + 0.5;
        k.cyl('pale', 0.022, 0.022, len, 6, [Math.cos(a) * 0.052, -0.13 - len / 2, Math.sin(a) * 0.052]);
        k.cyl('cut', 0.023, 0.023, 0.012, 6, [Math.cos(a) * 0.052, -0.125, Math.sin(a) * 0.052]);
      });
      k.cyl('rope', 0.005, 0.005, 0.36, 4, [0, -0.28, 0]);
      k.cyl('rope', 0.034, 0.034, 0.018, 8, [0, -0.3, 0]);
      k.box('cut', [0.06, 0.09, 0.006], [0, -0.5, 0]);
      k.in('base');
    },
    tick(t, live) {
      const c = live.layers.chime;
      if (c) {
        c.rotation.z = 0.09 * Math.sin(t * 1.2);
        c.rotation.x = 0.06 * Math.sin(t * 0.9 + 1);
      }
    },
  },

  /*
    Lotus Pond, Season 6 of the pass, Bamboo & Blossom (built 11 Dec
    2026): a lantern cage on a pier. A cage of slim red-lacquer bars
    across the back, and above them a band of glowing paper in a lattice,
    like the side of a great lantern; four round posts, each ending in a
    gold lotus bud, and a top beam that rises in the middle like the
    ridge of a roof. Three paper lanterns hang from it on short cords,
    each with a gold cap and a tassel, and sway. The sides are low rails
    with a bar or two. The front is open and low, like every pen.
  */
  lanternCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      lacquer: { color: p.bars, rough: 0.4 },
      gold: { color: '#d8ac52', rough: 0.35, metal: 0.45 },
      paper: { color: '#ffdca0', unlit: true },
      lamp: { color: '#f2683c', unlit: true },
    }),
    build(k) {
      platform(k);
      // A lacquered frame round the slab, a hair proud of its top.
      for (const z of [PLATFORM_D / 2 - 0.02, -PLATFORM_D / 2 + 0.02]) k.box('lacquer', [PLATFORM_W + 0.02, 0.082, 0.08], [0, -0.029, z]);
      for (const s of [-1, 1]) k.box('lacquer', [0.08, 0.082, PLATFORM_D], [s * (PLATFORM_W / 2 - 0.02), -0.029, 0]);

      const BZ = -0.84;
      // The ridge of the top beam: low at the ends, rising in the middle.
      const ridge = (x: number) => 1.02 + 0.12 * (1 - (x / 2.3) * (x / 2.3));
      // Four posts, uneven, each ending in a lotus bud: a round base and a gold point.
      const posts: [number, number][] = [[-2.3, 1.1], [-0.78, 0.94], [0.92, 0.98], [2.3, 1.1]];
      for (const [x, h] of posts) {
        k.cyl('lacquer', 0.065, 0.082, h, 10, [x, h / 2, BZ]);
        k.cyl('gold', 0.1, 0.1, 0.05, 10, [x, 0.025, BZ]);
        k.cyl('gold', 0.092, 0.092, 0.028, 10, [x, h - 0.12, BZ]);
        k.ball('gold', 0.075, [x, h + 0.02, BZ], [1, 0.9, 1], 8);
        k.cone('gold', 0.06, 0.17, 8, [x, h + 0.14, BZ]);
      }
      // The beam: short lengths that follow the ridge, a gold line along the top.
      const cuts = span(-2.3, 2.3, 9);
      for (let i = 0; i < cuts.length - 1; i++) {
        const [x0, x1] = [cuts[i], cuts[i + 1]];
        const [y0, y1] = [ridge(x0), ridge(x1)];
        const len = Math.hypot(x1 - x0, y1 - y0);
        const slope = Math.atan2(y1 - y0, x1 - x0);
        k.box('lacquer', [len + 0.01, 0.09, 0.1], [(x0 + x1) / 2, (y0 + y1) / 2, BZ], [0, 0, slope]);
        k.box('gold', [len, 0.012, 0.035], [(x0 + x1) / 2, (y0 + y1) / 2 + 0.05, BZ], [0, 0, slope]);
      }
      // Rails across: one under the paper and one near the floor.
      k.box('lacquer', [4.6, 0.06, 0.07], [0, 0.7, BZ]);
      k.box('lacquer', [4.6, 0.055, 0.07], [0, 0.2, BZ]);
      // The paper: three panels between the posts, each as tall as the beam above it allows, with lattice ribs over it.
      const panels: [number, number][] = [[-2.22, -0.86], [-0.7, 0.84], [1.0, 2.22]];
      panels.forEach(([x0, x1], pi) => {
        const xc = (x0 + x1) / 2;
        const top = ridge(xc) - 0.07;
        k.box('paper', [x1 - x0, top - 0.73, 0.014], [xc, (top + 0.73) / 2, BZ - 0.02]);
        const ribs = 3 + (pi === 1 ? 1 : 0);
        for (let r = 1; r <= ribs; r++) {
          const x = x0 + ((x1 - x0) * (r + (jit(pi * 7 + r) - 0.5) * 0.25)) / (ribs + 1);
          k.box('lacquer', [0.022, top - 0.73, 0.022], [x, (top + 0.73) / 2, BZ + 0.012]);
        }
        k.box('lacquer', [x1 - x0, 0.022, 0.022], [xc, 0.73 + (top - 0.73) * (0.45 + jit(pi + 3) * 0.2), BZ + 0.012]);
      });
      // The bars of the cage below, never two the same distance apart.
      let bx = -2.14;
      for (let i = 0; bx < 2.2; i++) {
        const nearPost = posts.some(([px]) => Math.abs(px - bx) < 0.12);
        if (!nearPost) k.cyl('lacquer', 0.019, 0.021, 0.7 - 0.2, 8, [bx, 0.45, BZ]);
        bx += 0.23 + jit(i + 20) * 0.1;
      }
      // The sides: a rail at the top and the foot, a bar or two between, and a low post at the front.
      for (const s of [-1, 1]) {
        const x = s * 2.3;
        const mid = (BZ + 0.5) / 2;
        k.box('lacquer', [0.06, 0.06, 0.5 - BZ], [x, 0.62, mid]);
        k.box('lacquer', [0.055, 0.055, 0.5 - BZ], [x, 0.2, mid]);
        for (const z of [-0.46, -0.06, 0.28]) k.cyl('lacquer', 0.019, 0.021, 0.45, 8, [x, 0.4, z + s * 0.02]);
        k.cyl('lacquer', 0.058, 0.07, 0.62, 10, [x, 0.31, 0.5]);
        k.ball('gold', 0.07, [x, 0.65, 0.5], [1, 0.9, 1], 8);
        k.cone('gold', 0.045, 0.12, 8, [x, 0.77, 0.5]);
      }
      // Three paper lanterns on cords from the beam, each its own size.
      const hung: [number, number][] = [[-1.5, 0.13], [0.05, 0.17], [1.55, 0.12]];
      hung.forEach(([x, r], i) => {
        const top = ridge(x) - 0.06;
        k.in(`lantern${i}`, [x, top, BZ + 0.15]);
        k.cyl('gold', 0.007, 0.007, 0.1, 4, [0, -0.05, 0]);
        k.cyl('gold', r * 0.55, r * 0.55, 0.03, 10, [0, -0.115, 0]);
        k.ball('lamp', r, [0, -0.115 - r * 1.05, 0], [1, 1.12, 1], 10);
        k.cyl('gold', r * 0.5, r * 0.5, 0.03, 10, [0, -0.115 - r * 2.1, 0]);
        k.cyl('gold', 0.01, 0.01, 0.16, 4, [0, -0.115 - r * 2.1 - 0.09, 0]);
        k.ball('gold', 0.026, [0, -0.115 - r * 2.1 - 0.19, 0], [1, 1.4, 1], 6);
        k.in('base');
      });
    },
    tick(t, live) {
      for (let i = 0; i < 3; i++) {
        const l = live.layers[`lantern${i}`];
        if (l) {
          l.rotation.z = 0.1 * Math.sin(t * 1.1 + i * 2.3);
          l.rotation.x = 0.05 * Math.sin(t * 0.8 + i * 1.4);
        }
      }
    },
  },

  /*
    The Jousting Field, Season 4 of the pass, Shield & Scale (11 Dec
    2026): a pair of wooden stocks, kept comic and gentle. Nobody is in
    them. A long beam of oak lies across the back of the pen between two
    stout posts, six round holes bored along it and a lid on a hinge
    that someone has left unlatched, one end propped up a hand's width,
    a padlock hanging open from its hasp. A string of little navy, cream
    and gold flags is hung between the posts, as at any fair. The deck is
    boards laid across, no two the same width. A bucket of sponges stands
    at the front corner, with one sponge on the deck and one perched on
    the lid, and straw is trodden into the planks. The figures stand in
    front of the beam, never in it.
  */
  woodenStocks: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      deck: { color: '#94744c', rough: 0.95 },
      wood: { color: p.bars, rough: 0.85 },
      iron: { color: '#454a54', metal: 0.5, rough: 0.5 },
      gold: { color: '#c9a23d', rough: 0.4, metal: 0.4 },
      cream: { color: '#efe6cf', rough: 0.8 },
      navy: { color: '#26345f', rough: 0.8 },
      dark: { color: '#241c15', rough: 1 },
      straw: { color: '#d6b45e', rough: 1 },
    }),
    build(k) {
      platform(k);
      // The deck: boards laid across the pen, alternating tones, none the same width or length.
      [-0.88, -0.65, -0.41, -0.17, 0.07, 0.31, 0.55, 0.79].forEach((z, i) => {
        const len = PLATFORM_W - 0.06 - jit(i + 9) * 0.14;
        k.box(i % 2 ? 'deck' : 'platform', [len, 0.03, 0.205 + jit(i + 3) * 0.03], [(jit(i + 20) - 0.5) * 0.1, 0.015, z]);
      });
      // Straw trodden into the boards, flat.
      for (const [x, z, a] of [[-2.15, -0.5, 0.4], [2.1, 0.25, 1.9], [1.4, 0.75, 0.9], [-0.95, 0.62, 2.6]] as const) {
        for (let i = 0; i < 3; i++) k.box('straw', [0.22, 0.012, 0.016], [x + i * 0.03, 0.036, z + i * 0.024], [0, a + i * 0.5, 0]);
      }
      const BZ = -0.84;
      // The two posts: stout, with an iron band round each at three heights, a cap and a gold ball.
      for (const s of [-1, 1]) {
        k.box('wood', [0.34, 0.16, 0.34], [s * 2.3, 0.08, BZ]);
        k.box('wood', [0.26, 0.98, 0.26], [s * 2.3, 0.6, BZ]);
        for (const y of [0.3, 0.62, 0.95]) k.box('iron', [0.285, 0.05, 0.285], [s * 2.3, y, BZ]);
        k.box('wood', [0.32, 0.05, 0.32], [s * 2.3, 1.115, BZ]);
        k.ball('gold', 0.065, [s * 2.3, 1.19, BZ], [1, 1, 1], 8);
      }
      // The fixed beam, and the holes bored along it, dark rings seen from the front.
      k.box('wood', [4.34, 0.24, 0.22], [0, 0.56, BZ]);
      for (const x of [-1.8, -1.08, -0.36, 0.36, 1.08, 1.8]) {
        k.cyl('dark', 0.085, 0.085, 0.228, 12, [x, 0.68, BZ], [PI / 2, 0, 0]);
      }
      k.box('iron', [0.07, 0.26, 0.24], [-2.06, 0.56, BZ]);
      k.box('iron', [0.07, 0.26, 0.24], [2.06, 0.56, BZ]);
      // The lid, hinged at the right-hand post and propped open a hand's width at the other end.
      k.in('lid', [2.17, 0.68, BZ], [0, 0, -0.035]);
      k.box('wood', [4.34, 0.24, 0.22], [-2.17, 0.12, 0]);
      k.box('iron', [0.07, 0.26, 0.24], [-0.11, 0.12, 0]);
      k.box('iron', [0.55, 0.05, 0.235], [-0.3, 0.12, 0]);
      k.box('iron', [0.07, 0.26, 0.24], [-4.23, 0.12, 0]);
      // The hasp at the free end, and the padlock hanging open from it.
      k.box('iron', [0.1, 0.09, 0.05], [-4.23, 0.06, 0.135]);
      k.ring('iron', 0.032, 0.008, [-4.23, -0.02, 0.15], [0, 0, 0], PI * 2, 8);
      k.box('iron', [0.075, 0.095, 0.045], [-4.23, -0.1, 0.15]);
      // A sponge perched on the lid.
      k.ball('straw', 0.07, [-3.3, 0.29, 0.0], [1.35, 0.8, 1.05], 8);
      k.in('base');
      // The bunting: a string from post to post, a little in front of the beam, a flag every hand's width.
      const sag = (x: number) => 1.1 - 0.17 * (1 - (x / 2.3) * (x / 2.3));
      k.tube('dark', [-2.3, -1.15, 0, 1.15, 2.3].map((x) => [x, sag(x), BZ + 0.2] as [number, number, number]), 0.006, 14);
      const flags = ['navy', 'cream', 'gold', 'cream', 'navy', 'gold', 'cream', 'navy', 'gold', 'navy', 'cream'];
      flags.forEach((mat, i) => {
        const x = -2.0 + i * 0.4 + (jit(i + 50) - 0.5) * 0.06;
        k.cone(mat, 0.09, 0.15, 3, [x, sag(x) - 0.085, BZ + 0.2], [PI, jit(i + 70) * 0.5, 0], [1, 1, 0.14]);
      });
      // The bucket of sponges at the front left corner, a quill standing in it.
      k.cyl('wood', 0.145, 0.115, 0.2, 10, [-2.08, 0.13, 0.58]);
      k.cyl('iron', 0.15, 0.15, 0.02, 10, [-2.08, 0.19, 0.58]);
      k.cyl('iron', 0.123, 0.123, 0.02, 10, [-2.08, 0.07, 0.58]);
      k.ball('straw', 0.085, [-2.12, 0.245, 0.56], [1.1, 0.85, 1], 8);
      k.ball('straw', 0.075, [-2.03, 0.255, 0.62], [1, 0.9, 1.1], 8);
      k.cyl('cream', 0.006, 0.006, 0.34, 4, [-2.05, 0.4, 0.55], [0.22, 0, -0.15]);
      k.ball('cream', 0.03, [-2.0, 0.55, 0.52], [0.5, 2.2, 0.25], 6, [0.22, 0, -0.15]);
      // One sponge on the boards beside it.
      k.ball('straw', 0.07, [-1.78, 0.05, 0.74], [1.4, 0.7, 1.1], 8);
    },
  },

  /*
    Dragon's Peak, Season 4 of the pass, Shield & Scale (13 Dec 2026): a
    cage of quartz. Not the cavern's leaning shards: these are bars.
    Six-sided columns of pale quartz stand in a row across the back of
    the pen, a pace apart, each grown to its own height and ending in a
    point, bluer at the root where they come up through a sill of rough
    rock. A gold chain is slung along them and locked in the middle with
    a padlock as big as a fist, which swings; somebody's crown has been
    hung on the tip of one bar and coins lie about the slab. Three
    shorter columns close each end, a leaning cluster stands at each
    back corner, and the front is open and low. The quartz has a light
    of its own that comes and goes slowly.
  */
  quartzCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      rock: { color: '#8d7f8a', rough: 0.95 },
      rockDark: { color: '#5e5364', rough: 0.95 },
      quartz: { color: p.bars, rough: 0.16, metal: 0.05, glow: '#58b0cc', glowAmount: 0.35 },
      root: { color: '#8cc4da', rough: 0.2, metal: 0.05, glow: '#3f8fb0', glowAmount: 0.3 },
      gold: { color: '#f0c445', rough: 0.35, metal: 0.25, glow: '#6a4c08', glowAmount: 0.25 },
      dark: { color: '#3a2c14', rough: 0.8 },
    }),
    build(k) {
      platform(k);
      // The slab's own stone: a few big flat flags let into it, so it is not a plain box.
      for (const [x, z, w, d, i] of [[-1.7, 0.45, 1.3, 0.7, 0], [-0.3, 0.5, 1.2, 0.62, 1], [1.2, 0.42, 1.5, 0.74, 2], [-1.0, -0.3, 1.5, 0.6, 3], [0.7, -0.32, 1.6, 0.56, 4], [2.05, -0.2, 0.7, 0.6, 5]] as const) {
        k.box(i % 2 ? 'rock' : 'rockDark', [w, 0.016, d], [x, 0.008, z], [0, (jit(i + 3) - 0.5) * 0.12, 0]);
      }
      // A column of quartz: its foot at (x, z), leaning `lx` to the side and `lz` back, with a point on it.
      const bar = (x: number, z: number, h: number, r: number, lx: number, lz: number, i: number) => {
        const ux = -Math.sin(lx);
        const uy = Math.cos(lx) * Math.cos(lz);
        const uz = Math.cos(lx) * Math.sin(lz);
        const turn = jit(i + 40) * 1.05;
        const at = (d: number): [number, number, number] => [x + ux * d, uy * d, z + uz * d];
        k.put('quartz', new THREE.CylinderGeometry(r * 0.92, r, h, 6).rotateY(turn), at(h / 2), [lz, 0, lx]);
        k.put('root', new THREE.CylinderGeometry(r * 1.07, r * 1.14, h * 0.3, 6).rotateY(turn), at(h * 0.15), [lz, 0, lx]);
        k.put('quartz', new THREE.ConeGeometry(r * 0.92, r * 2.1, 6).rotateY(turn), at(h + r * 1.05), [lz, 0, lx]);
      };
      const BZ = -0.8;
      // The sill the bars come up through: rough rock along the back, no two lumps alike.
      span(-2.25, 2.25, 13).forEach((x, i) => {
        k.put(i % 3 ? 'rock' : 'rockDark', new THREE.DodecahedronGeometry(0.2, 0), [x + (jit(i) - 0.5) * 0.1, 0.05, BZ - 0.02 + (jit(i + 9) - 0.5) * 0.06], [jit(i + 2) * 3, jit(i + 5) * 3, 0], [1.15, 0.5 + jit(i + 7) * 0.3, 0.85]);
      });
      // The bars: eleven of them, evenly spaced, tall and short by turns and tallest toward the middle.
      const heights = [0.82, 1.02, 0.9, 1.14, 0.98, 1.22, 1.0, 1.16, 0.88, 1.04, 0.84];
      span(-1.98, 1.98, 11).forEach((x, i) => {
        bar(x, BZ, heights[i], 0.078 + jit(i + 20) * 0.016, (jit(i + 11) - 0.5) * 0.09, -0.04 - jit(i + 13) * 0.05, i);
        // A small point beside every other one, where a second crystal has started.
        if (i % 2 === 0) bar(x + 0.15, BZ + 0.05, 0.26 + jit(i + 31) * 0.14, 0.04, -0.3, 0.1, i + 60);
      });
      // Each end: three shorter columns down the side, and a leaning cluster at the back corner.
      for (const s of [-1, 1]) {
        [[-0.42, 0.74], [-0.06, 0.6], [0.3, 0.44]].forEach(([z, h], i) => bar(s * 2.3, z, h, 0.07, -s * 0.07, 0, i + 80 + s));
        bar(s * 2.26, BZ, 1.26, 0.1, -s * 0.06, -0.05, 90 + s);
        bar(s * 2.38, BZ + 0.14, 0.86, 0.075, -s * 0.36, 0.05, 92 + s);
        bar(s * 2.16, BZ - 0.06, 0.66, 0.06, s * 0.3, -0.2, 94 + s);
        // A stub at the open front corner, knee high.
        bar(s * 2.26, 0.72, 0.2, 0.05, -s * 0.25, 0.3, 96 + s);
        k.put('rock', new THREE.DodecahedronGeometry(0.13, 0), [s * 2.28, 0.03, 0.7], [0.4, s, 0], [1.2, 0.55, 1]);
      }
      // The chain, slung along the bars from end to end, sagging between the ones it is hooked on.
      const hooks = [-2.26, -1.19, 0, 1.19, 2.26];
      const chain: [number, number, number][] = [];
      hooks.forEach((x, i) => {
        chain.push([x, 0.74, BZ + 0.11]);
        if (i < hooks.length - 1) chain.push([(x + hooks[i + 1]) / 2, 0.6, BZ + 0.13]);
      });
      k.tube('gold', chain, 0.017, 32);
      // Its links, as beads along it, so that it is a chain and not a wire.
      for (let i = 0; i < 28; i++) {
        const x = -2.2 + (i + 0.5) * (4.4 / 28);
        const seg = Math.min(3, Math.floor((x + 2.26) / 1.13));
        const f = ((x + 2.26) / 1.13 - seg) * 2 - 1;
        k.ball('gold', 0.03, [x, 0.6 + 0.14 * f * f, BZ + 0.125], [1.3, 0.8, 0.8], 6);
      }
      // The crown, hung on the tip of the fourth bar.
      const cx = span(-1.98, 1.98, 11)[3];
      k.put('gold', new THREE.CylinderGeometry(0.115, 0.1, 0.07, 12, 1, true), [cx + 0.01, 1.2, BZ - 0.06], [0.3, 0, 0.2]);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2;
        k.cone('gold', 0.032, 0.085, 4, [cx + 0.01 + Math.cos(a) * 0.108, 1.27 + Math.sin(a) * 0.03, BZ - 0.06 + Math.sin(a) * 0.105]);
      }
      // Coins on the slab, between where the figures stand and at the ends, and a stack of them.
      for (const [x, z, i] of [[-1.44, -0.45, 0], [-0.72, -0.5, 1], [0.02, -0.46, 2], [0.72, -0.52, 3], [1.44, -0.44, 4], [2.2, 0.36, 5], [-2.18, 0.3, 6], [-1.44, 0.62, 7], [0.74, 0.66, 8]] as const) {
        k.cyl('gold', 0.06, 0.06, 0.016, 10, [x + (jit(i + 50) - 0.5) * 0.1, 0.012, z], [0, jit(i) * 3, 0]);
      }
      for (let i = 0; i < 4; i++) k.cyl('gold', 0.06, 0.06, 0.016, 10, [2.14 + (jit(i + 70) - 0.5) * 0.014, 0.012 + i * 0.017, -0.38]);
      // The padlock, hanging from the middle of the chain, and swinging.
      k.in('lock', [0, 0.74, BZ + 0.13]);
      k.ring('gold', 0.05, 0.015, [0, -0.06, 0], [0, 0, 0], PI * 2, 10);
      k.box('gold', [0.17, 0.15, 0.07], [0, -0.19, 0]);
      k.box('dark', [0.03, 0.05, 0.075], [0, -0.2, 0]);
      k.ball('dark', 0.022, [0, -0.17, 0.02], [1, 1, 1.2], 6);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.lock;
      if (l) l.rotation.z = 0.12 * Math.sin(t * 1.1);
      const q = live.mats.quartz;
      if (q) std(q).emissiveIntensity = 0.3 + 0.14 * Math.sin(t * 0.9);
      const r = live.mats.root;
      if (r) std(r).emissiveIntensity = 0.26 + 0.12 * Math.sin(t * 0.9 + 1.4);
    },
  },
  /*
    Kite Hill's jail (Wind & Wings, 13 Dec 2026): a picnic hamper. The
    slab is the hamper itself, pale willow with darker stakes and bands
    woven round its ends, a rolled border round its top and a checked
    cloth spread inside it for the figures to stand on. Its lid stands
    propped open behind them, and the lid is the bars: canes from a rail
    at the hinge to a woven band at the top, plates strapped to the
    inside of it and a knife, fork and spoon between, two buckled straps
    hanging loose and the carrying handle on top. A cord at each end
    holds the lid up. A flask and a bowl of lemons have been left in the
    two ends of the hamper. The lid stirs in the wind.
  */
  picnicBasket: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      cane: { color: p.bars, rough: 0.85 },
      cloth: { color: '#f8f3e4', rough: 0.95 },
      check: { color: '#5fb0a8', rough: 0.95 },
      leather: { color: '#7a4a2e', rough: 0.6 },
      china: { color: '#fbf9f2', rough: 0.4 },
      gold: { color: '#e8c84a', rough: 0.55 },
    }),
    build(k) {
      platform(k);
      // The weave round the two ends and along the back: upright stakes, and bands between them.
      for (const s of [-1, 1]) {
        span(-0.72, 0.72, 9).forEach((z) => k.cyl('cane', 0.024, 0.024, FLOOR - 0.04, 5, [s * (PLATFORM_W / 2 + 0.008), -FLOOR / 2, z]));
        for (let j = 0; j < 6; j++) k.box('cane', [0.024, 0.05, PLATFORM_D - 0.06], [s * (PLATFORM_W / 2 + 0.002), -0.14 - j * 0.18, 0]);
        // The rolled border along each end, and a handle of twisted cane hung on it.
        k.cyl('cane', 0.05, 0.05, PLATFORM_D, 7, [s * (PLATFORM_W / 2 - 0.03), 0.02, 0], [PI / 2, 0, 0]);
        k.ring('cane', 0.2, 0.022, [s * (PLATFORM_W / 2 + 0.03), -0.2, 0], [0, PI / 2, 0], PI, 10);
      }
      k.cyl('cane', 0.05, 0.05, PLATFORM_W, 7, [0, 0.02, -PLATFORM_D / 2 + 0.03], [0, 0, PI / 2]);
      k.box('cane', [PLATFORM_W, 0.04, 0.06], [0, 0.02, PLATFORM_D / 2 - 0.03]);
      // The cloth spread in it: cream, checked. Flat: the figures stand on it.
      k.box('cloth', [PLATFORM_W - 0.2, 0.012, PLATFORM_D - 0.2], [0, 0.006, 0]);
      span(-0.56, 0.56, 5).forEach((z) => k.box('check', [PLATFORM_W - 0.2, 0.004, 0.09], [0, 0.014, z]));
      span(-2.16, 2.16, 13).forEach((x) => k.box('check', [0.09, 0.004, PLATFORM_D - 0.2], [x, 0.017, 0]));
      // What has been left in the two ends of the hamper, behind where the figures stand: a flask, a bowl of lemons.
      k.cyl('check', 0.07, 0.075, 0.26, 10, [-2.2, 0.13, -0.5]);
      k.cyl('china', 0.05, 0.07, 0.07, 10, [-2.2, 0.295, -0.5]);
      k.cyl('china', 0.15, 0.09, 0.08, 12, [2.18, 0.05, -0.5]);
      for (const [x, y, z] of [[2.13, 0.11, -0.47], [2.23, 0.11, -0.5], [2.17, 0.11, -0.56], [2.18, 0.16, -0.5]] as const) k.ball('gold', 0.05, [x, y, z], [1.2, 0.95, 0.95], 7);
      // The cords that hold the lid up, one at each end.
      for (const s of [-1, 1]) k.tube('cane', [[s * 2.36, 0.9, -1.0], [s * 2.39, 0.42, -0.24], [s * 2.4, 0.05, 0.56]], 0.012, 8);

      // The lid, hinged along the back and leaning away: everything from here is measured from the hinge.
      k.in('lid', [0, 0.05, -0.8], [-0.2, 0, 0]);
      const H = 1.0;
      k.cyl('cane', 0.035, 0.035, 4.74, 7, [0, 0.02, 0], [0, 0, PI / 2]);
      for (const s of [-1, 1]) k.cyl('cane', 0.035, 0.035, H, 7, [s * 2.35, H / 2, 0]);
      // The canes: the bars.
      span(-2.06, 2.06, 13).forEach((x) => k.cyl('cane', 0.026, 0.026, H, 6, [x, H / 2, 0]));
      // The woven band along the top, the rolled border on it, and a thinner band half way up.
      k.box('platform', [4.74, 0.16, 0.05], [0, H - 0.06, 0]);
      span(-2.2, 2.2, 23).forEach((x, i) => k.box('cane', [0.035, 0.07, 0.056], [x, H - 0.06 + (i % 2 ? 0.035 : -0.035), 0]));
      k.cyl('cane', 0.04, 0.04, 4.8, 7, [0, H + 0.03, 0], [0, 0, PI / 2]);
      k.box('platform', [4.7, 0.06, 0.04], [0, 0.46, 0]);
      // Strapped to the inside of it: three plates, and a knife, fork and spoon between each two.
      for (const x of [-1.44, 0, 1.44]) {
        k.cyl('china', 0.17, 0.17, 0.02, 16, [x, 0.5, 0.04], [PI / 2, 0, 0]);
        k.ring('check', 0.125, 0.012, [x, 0.5, 0.052], [0, 0, 0], PI * 2, 16);
        k.box('leather', [0.44, 0.04, 0.014], [x, 0.5, 0.062]);
      }
      for (const x of [-0.72, 0.72]) {
        for (const [dx, h] of [[-0.07, 0.3], [0, 0.32], [0.07, 0.28]] as const) k.box('china', [0.022, h, 0.01], [x + dx, 0.5, 0.036]);
        k.ball('china', 0.03, [x + 0.07, 0.65, 0.036], [0.9, 1.3, 0.4], 6);
        k.box('china', [0.05, 0.07, 0.01], [x, 0.66, 0.036]);
        k.box('leather', [0.24, 0.04, 0.014], [x, 0.48, 0.045]);
      }
      // Two straps hanging loose from the top, a buckle on each, and the handle.
      for (const s of [-1, 1]) {
        k.box('leather', [0.07, 0.3, 0.014], [s * 1.9, H - 0.14, 0.045], [0, 0, s * 0.08]);
        k.box('gold', [0.1, 0.06, 0.02], [s * 1.9 - s * 0.012, H - 0.2, 0.05]);
      }
      k.ring('leather', 0.15, 0.022, [0, H + 0.04, 0], [0, 0, 0], PI, 10);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.lid;
      if (l) l.rotation.x = -0.2 + 0.025 * Math.sin(t * 1.2) + 0.01 * Math.sin(t * 2.9);
    },
  },
  /*
    The Big Top, Big Top & Boardwalk (13 Dec 2026): the circus wagon,
    and it is EMPTY, with its door standing open: no animal has ever
    been kept in this one. A painted show wagon seen from the front: a
    plank deck, a dark back wall behind a row of gilded bars, a carved
    raspberry post at each end, a roof board along the top with a
    scalloped gold edge and a cream name board with stars on it, a
    striped roof behind that, and a big spoked wheel at each corner. The
    barred door at the right-hand end has been swung right round on its
    hinges and stirs a little. The figures stand on the deck in front
    of the bars, never behind them.
  */
  circusWagon: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      gold: { color: p.bars, rough: 0.4, metal: 0.25, glow: '#5a4410', glowAmount: 0.25 },
      paint: { color: '#a01e64', rough: 0.6 },
      cream: { color: '#efe6cf', rough: 0.7, twoSided: true },
      dark: { color: '#33233f', rough: 0.95 },
      navy: { color: '#22305a', rough: 0.6, twoSided: true },
    }),
    build(k) {
      platform(k);
      const star = (mat: string, r: number, pos: V3, rot: V3 = ZERO) => {
        const s = new THREE.Shape();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * PI * 2 + PI / 2;
          const q = i % 2 === 0 ? r : r * 0.42;
          if (i === 0) s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
          else s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        }
        k.put(mat, new THREE.ShapeGeometry(s), pos, rot);
      };
      // A gold rail along the front edge of the deck.
      k.box('gold', [PLATFORM_W, 0.05, 0.05], [0, 0.0, PLATFORM_D / 2 - 0.025]);
      // The wagon's sides below the deck: raspberry, a gold line along the top, and a wheel at each corner.
      for (const s of [-1, 1]) {
        k.box('paint', [0.05, FLOOR - 0.06, PLATFORM_D], [s * (PLATFORM_W / 2 + 0.01), -FLOOR / 2, 0]);
        k.box('gold', [0.07, 0.05, PLATFORM_D + 0.02], [s * (PLATFORM_W / 2 + 0.01), -0.025, 0]);
        for (const z of [-0.42, 0.42]) {
          k.ring('gold', 0.4, 0.04, [s * (PLATFORM_W / 2 + 0.1), -0.72, z], [0, PI / 2, 0], PI * 2, 18);
          k.cyl('paint', 0.09, 0.09, 0.09, 10, [s * (PLATFORM_W / 2 + 0.1), -0.72, z], [0, 0, PI / 2]);
          for (let i = 0; i < 4; i++) k.box('paint', [0.04, 0.76, 0.045], [s * (PLATFORM_W / 2 + 0.1), -0.72, z], [(i * PI) / 4, 0, 0]);
        }
      }
      // The back of the wagon: dark inside, a raspberry sill, and the gilded bars in front of it. The right-hand
      // end is the doorway, with no bars across it.
      k.box('dark', [4.56, 1.0, 0.04], [0, 0.55, -0.76]);
      k.box('paint', [4.7, 0.12, 0.12], [0, 0.06, -0.7]);
      k.box('gold', [4.7, 0.03, 0.13], [0, 0.125, -0.7]);
      span(-2.06, 1.06, 10).forEach((x) => k.cyl('gold', 0.03, 0.03, 0.94, 7, [x, 0.59, -0.68]));
      // The doorway's own post, and the two carved posts at the ends, a gold ball on each.
      k.box('paint', [0.1, 1.0, 0.1], [1.3, 0.55, -0.69]);
      for (const s of [-1, 1]) {
        k.box('paint', [0.16, 1.16, 0.16], [s * 2.3, 0.58, -0.7]);
        k.box('gold', [0.2, 0.05, 0.2], [s * 2.3, 0.3, -0.7]);
        k.box('gold', [0.2, 0.05, 0.2], [s * 2.3, 0.9, -0.7]);
        k.ball('gold', 0.085, [s * 2.3, 1.22, -0.7], ONE, 10);
      }
      // The roof board along the top, a scalloped gold edge hanging from it, and the name board with its stars.
      k.box('paint', [4.6, 0.2, 0.1], [0, 1.1, -0.7]);
      k.box('gold', [4.6, 0.03, 0.12], [0, 1.0, -0.7]);
      span(-2.1, 2.1, 15).forEach((x) => k.cone('gold', 0.085, 0.1, 4, [x, 0.95, -0.66], [PI, 0, 0], [1, 1, 0.3]));
      k.box('cream', [1.9, 0.26, 0.05], [0, 1.12, -0.63]);
      k.box('gold', [1.98, 0.34, 0.03], [0, 1.12, -0.65]);
      for (const x of [-0.66, 0, 0.66]) star('navy', x === 0 ? 0.11 : 0.085, [x, 1.12, -0.6]);
      for (const x of [-1.5, 1.5]) star('gold', 0.075, [x, 1.1, -0.645]);
      // The roof, behind: boards of cream and raspberry by turns, so that it is a striped roof from above.
      k.box('cream', [4.7, 0.05, 0.3], [0, 1.215, -0.88]);
      span(-2.0, 2.0, 6).forEach((x) => k.box('paint', [0.4, 0.012, 0.3], [x, 1.246, -0.88]));
      k.box('gold', [4.74, 0.04, 0.04], [0, 1.22, -0.72]);

      // The door, hinged on the right-hand post and swung right round: everything from here is measured from
      // the hinge, the door lying along -x when it is shut.
      k.in('door', [2.24, 0, -0.62], [0, PI / 2 + 0.12, 0]);
      k.box('gold', [0.9, 0.06, 0.05], [-0.45, 0.16, 0]);
      k.box('gold', [0.9, 0.06, 0.05], [-0.45, 0.98, 0]);
      k.box('gold', [0.05, 0.88, 0.05], [-0.9, 0.57, 0]);
      k.box('gold', [0.05, 0.88, 0.05], [-0.02, 0.57, 0]);
      span(-0.72, -0.2, 4).forEach((x) => k.cyl('gold', 0.026, 0.026, 0.8, 7, [x, 0.57, 0]));
      // The latch, and the open padlock hung on it.
      k.box('paint', [0.12, 0.08, 0.07], [-0.9, 0.6, 0]);
      k.ring('gold', 0.04, 0.012, [-0.93, 0.5, 0.03], [0, 0, 0], PI * 1.5, 8);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.door;
      if (l) l.rotation.y = PI / 2 + 0.12 + 0.07 * Math.sin(t * 0.9) + 0.02 * Math.sin(t * 2.3);
    },
  },
  /*
    The Seaside Fair, Big Top & Boardwalk (13 Dec 2026): the coconut
    shy. A fairground stall seen from the front: a striped canvas back
    in cream and coral, a white post at each end, a scalloped awning
    along the top, and a shelf of coconuts on their cups along the back,
    one of them still rocking from the last throw. A tub of wooden
    balls stands at one end of the deck and a ball has rolled to the
    other. The figures stand in front of the coconuts.
  */
  coconutShy: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      coral: { color: p.bars, rough: 0.8, twoSided: true },
      cream: { color: '#f6efdc', rough: 0.8, twoSided: true },
      white: { color: '#f8f5ec', rough: 0.6 },
      wood: { color: '#8a6a48', rough: 0.85 },
      nut: { color: '#6b4a30', rough: 1 },
      straw: { color: '#dcc48c', rough: 0.9 },
    }),
    build(k) {
      platform(k);
      // The canvas back: twelve widths, cream and coral by turns, hung from a rail.
      span(-2.2, 2.2, 12).forEach((x, i) => k.box(i % 2 === 0 ? 'coral' : 'cream', [0.4, 1.02, 0.03], [x, 0.53, -0.78]));
      k.box('white', [4.72, 0.05, 0.06], [0, 1.06, -0.76]);
      // A white post at each end, a ball on it.
      for (const s of [-1, 1]) {
        k.cyl('white', 0.05, 0.055, 1.2, 8, [s * 2.3, 0.6, -0.72]);
        k.ball('straw', 0.07, [s * 2.3, 1.25, -0.72], ONE, 10);
      }
      // The awning: boards of canvas sloping down toward the front, and a scalloped edge hanging from it.
      span(-2.2, 2.2, 12).forEach((x, i) => k.box(i % 2 === 0 ? 'cream' : 'coral', [0.4, 0.03, 0.4], [x, 1.16, -0.6], [0.3, 0, 0]));
      span(-2.3, 2.3, 24).forEach((x, i) => k.cone(i % 2 === 0 ? 'coral' : 'cream', 0.1, 0.11, 4, [x, 1.05, -0.405], [PI, 0, 0], [1, 1, 0.3]));
      // The shelf, and the coconuts on their cups: a stick, a straw cup, a hairy nut with a tuft.
      k.box('wood', [4.5, 0.05, 0.18], [0, 0.4, -0.56]);
      for (const s of [-1, 1]) k.box('wood', [0.06, 0.4, 0.14], [s * 2.1, 0.2, -0.56]);
      const stand = (x: number) => {
        k.cyl('wood', 0.02, 0.028, 0.2, 6, [x, 0.52, -0.56]);
        k.cyl('straw', 0.085, 0.05, 0.07, 10, [x, 0.645, -0.56]);
      };
      const nut = (x: number, y: number, z: number) => {
        k.ball('nut', 0.105, [x, y + 0.1, z], [1, 1.12, 1], 10);
        k.cone('straw', 0.035, 0.06, 6, [x, y + 0.225, z]);
      };
      // They stand between the figures, so each can be seen past them.
      const stands = [-1.44, -0.72, 0, 0.72, 1.44];
      stands.forEach((x, i) => {
        stand(x);
        if (i !== 3) nut(x, 0.67, -0.56);
      });
      // The tub of wooden balls at the right-hand end of the deck, and one that got away.
      k.cyl('wood', 0.13, 0.11, 0.15, 12, [2.2, 0.075, 0.52]);
      k.ring('white', 0.13, 0.012, [2.2, 0.15, 0.52], [PI / 2, 0, 0], PI * 2, 14);
      for (const [x, y, z] of [[2.15, 0.17, 0.5], [2.25, 0.17, 0.55], [2.2, 0.21, 0.49], [2.24, 0.17, 0.46]] as const) k.ball('straw', 0.045, [x, y, z]);
      k.ball('straw', 0.045, [-2.22, 0.045, 0.5]);

      // The coconut that was just hit: it rocks in its cup. Measured from the cup.
      k.in('rock', [0.72, 0.67, -0.56]);
      k.ball('nut', 0.105, [0, 0.1, 0], [1, 1.12, 1], 10);
      k.cone('straw', 0.035, 0.06, 6, [0, 0.225, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.rock;
      // A knock every eight seconds or so, dying away.
      const since = t % 8;
      if (l) l.rotation.z = 0.5 * Math.exp(-since * 0.7) * Math.sin(since * 6);
    },
  },
  /*
    The Speedway, coin shop (14 Dec 2026): the pit garage. A low white
    garage seen from the front: three bays, a coral pillar between each
    and the next, a steel roller door in every bay rolled part of the
    way up with the dark of the garage under it, and a navy fascia along
    the top with a chequered band on it. The middle door rolls slowly up
    and down. A stack of spare tires stands at one end of the apron and
    a tool chest at the other, and the pit lane's line is painted along
    the front. The figures stand on the apron in front of the doors.
  */
  pitGarage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      steel: { color: p.bars, rough: 0.45, metal: 0.3 },
      white: { color: '#f4f1e6', rough: 0.8 },
      coral: { color: '#e2725b', rough: 0.65 },
      navy: { color: '#27375e', rough: 0.7 },
      dark: { color: '#262a34', rough: 1 },
      rubber: { color: '#2d323c', rough: 0.9 },
      teal: { color: '#2f9c95', rough: 0.7 },
      lamp: { color: '#ffd98a', unlit: true },
    }),
    build(k) {
      platform(k);
      // The pit lane's line along the front of the apron: white, a coral dash on it at every bay.
      k.box('white', [PLATFORM_W - 0.1, 0.012, 0.07], [0, 0.006, 0.86]);
      for (const x of [-1.5, 0, 1.5]) k.box('coral', [0.5, 0.014, 0.07], [x, 0.007, 0.86]);
      k.box('white', [PLATFORM_W - 0.1, 0.012, 0.03], [0, 0.006, 0.7]);

      // The garage: its back wall, the dark inside each bay, and the pillars between them.
      k.box('white', [4.74, 1.06, 0.08], [0, 0.53, -0.84]);
      const bays = [-1.5, 0, 1.5];
      for (const x of bays) k.box('dark', [1.26, 0.92, 0.03], [x, 0.46, -0.79]);
      for (const x of [-2.3, -0.75, 0.75, 2.3]) {
        k.box('coral', [0.18, 1.06, 0.14], [x, 0.53, -0.76]);
        k.box('white', [0.2, 0.07, 0.16], [x, 0.3, -0.76]);
      }
      // The fascia along the top, a chequered band on its face: two rows of squares, every other one white.
      k.box('navy', [4.78, 0.2, 0.16], [0, 1.14, -0.76]);
      const SQ = 0.085;
      for (let i = 0; i < 54; i++) {
        const x = (i - 26.5) * SQ;
        k.box('white', [SQ, SQ, 0.012], [x, 1.14 + (i % 2 === 0 ? SQ / 2 : -SQ / 2), -0.676]);
      }
      // The roof behind it: teal sheeting, a white rib every so often, so that it is a ribbed roof from above.
      k.box('teal', [4.82, 0.05, 0.3], [0, 1.23, -0.95]);
      span(-2.2, 2.2, 9).forEach((x) => k.box('white', [0.05, 0.018, 0.3], [x, 1.262, -0.95]));
      // A warning lamp over the middle bay.
      k.cyl('steel', 0.06, 0.07, 0.03, 10, [0, 1.255, -0.74]);
      k.ball('lamp', 0.05, [0, 1.29, -0.74], [1, 0.9, 1], 10);

      // The two outer doors, rolled half way up: slats, and the heavy bottom bar.
      const door = (drop: number, x = 0, y = 0, z = 0) => {
        const n = Math.round(drop / 0.085);
        for (let i = 0; i < n; i++) k.box('steel', [1.24, 0.07, 0.035], [x, y - 0.04 - i * 0.085, z]);
        k.box('white', [1.26, 0.05, 0.05], [x, y - 0.04 - n * 0.085 + 0.01, z + 0.005]);
      };
      door(0.42, -1.5, 1.0, -0.755);
      door(0.6, 1.5, 1.0, -0.755);
      // The spare tires at the left end of the apron: three in a stack, the top one painted white.
      for (let i = 0; i < 3; i++) k.ring(i === 2 ? 'white' : 'rubber', 0.1, 0.05, [-2.26, 0.05 + i * 0.098, 0.52], [PI / 2, 0, 0], PI * 2, 14);
      k.ring('rubber', 0.1, 0.05, [-2.27, 0.05, 0.22], [PI / 2, 0, 0], PI * 2, 14);
      // The tool chest at the right end: coral drawers with steel handles, a white top, a wheel brace left on it.
      k.box('coral', [0.3, 0.3, 0.26], [2.27, 0.17, 0.5]);
      k.box('white', [0.32, 0.03, 0.28], [2.27, 0.335, 0.5]);
      for (const y of [0.1, 0.19, 0.27]) k.box('steel', [0.2, 0.018, 0.012], [2.27, y, 0.636]);
      k.box('steel', [0.2, 0.018, 0.03], [2.27, 0.358, 0.5], [0, 0.5, 0]);
      k.box('steel', [0.03, 0.018, 0.2], [2.27, 0.358, 0.5], [0, 0.5, 0]);
      for (const x of [2.16, 2.38]) k.cyl('rubber', 0.03, 0.03, 0.03, 8, [x, 0.03, 0.56], [PI / 2, 0, 0]);

      // The middle door, which rolls: hung from the top of its bay.
      k.in('door', [0, 1.0, -0.755]);
      door(0.5);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.door;
      // Up, a pause, down, a pause: eleven seconds or so, never a jump.
      if (l) l.scale.y = 1.05 + 0.6 * Math.sin(t * 0.55);
    },
  },
  /*
    The Treehouse, coin shop (14 Dec 2026): the club's cubby. A back
    wall of planks nobody measured, every one its own height and half
    of them painted, under a lean-to eave of teal shingles; a round
    window in the middle; the club's badge on a cream board (an acorn:
    no lettering); jam-jar lanterns hung under the eave; and at the
    right-hand end the plank door, a Z of battens across it, standing
    open and swinging a little on its hinges. A crate of comics and a
    lantern stand at the other end. The figures stand on the boards in
    front of the wall.
  */
  clubCubby: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      wood: { color: '#b98a54', rough: 0.85 },
      bars: { color: p.bars, rough: 0.9 },
      teal: { color: '#5a8f8a', rough: 0.8 },
      barn: { color: '#b5564a', rough: 0.8 },
      cream: { color: '#efe3c2', rough: 0.8 },
      dark: { color: '#2e231b', rough: 1 },
      lamp: { color: '#ffe09a', unlit: true },
    }),
    build(k) {
      platform(k);
      // The edge of the boards along the front, and a rope laid along it.
      k.box('bars', [PLATFORM_W, 0.05, 0.05], [0, -0.03, PLATFORM_D / 2 + 0.02]);
      k.cyl('cream', 0.028, 0.028, PLATFORM_W - 0.3, 6, [0, 0.028, PLATFORM_D / 2 - 0.06], [0, 0, PI / 2]);

      // The back wall: fourteen planks, no two the same height, bare or painted as they came.
      const hues = ['wood', 'teal', 'wood', 'cream', 'bars', 'wood', 'barn', 'wood', 'cream', 'wood', 'teal', 'bars', 'wood', 'barn'];
      const N = hues.length;
      const pw = 4.5 / N;
      for (let i = 0; i < N; i++) {
        const h = 0.86 + jit(i + 900) * 0.16;
        k.box(hues[i], [pw - 0.02, h, 0.06], [-2.25 + (i + 0.5) * pw, h / 2, -0.84], [0, 0, (jit(i + 920) - 0.5) * 0.03]);
      }
      // Two battens across them, and a post at each end.
      for (const y of [0.24, 0.74]) k.box('bars', [4.56, 0.07, 0.03], [0, y, -0.8]);
      for (const x of [-2.32, 2.32]) k.box('bars', [0.11, 1.16, 0.11], [x, 0.58, -0.84]);

      // The eave: three rows of shingles leaning out from the top of the wall, each row a shade of its own.
      const rows = ['teal', 'cream', 'teal'];
      rows.forEach((mat, r) => {
        const n = 16 + (r % 2);
        const w = 4.86 / n;
        for (let i = 0; i < n; i++) {
          if (mat === 'cream' && i % 4 !== 1) continue;
          k.box(mat, [w - 0.015, 0.03, 0.17], [-2.43 + (i + 0.5) * w, 1.19 - r * 0.062 + (mat === 'cream' ? 0.003 : 0), -0.93 + r * 0.14], [0.42, 0, 0]);
        }
        if (mat === 'cream') k.box('teal', [4.86, 0.028, 0.17], [0, 1.19 - r * 0.062, -0.93 + r * 0.14], [0.42, 0, 0]);
      });
      k.box('bars', [4.9, 0.05, 0.05], [0, 1.235, -1.0]);

      // The round window: a cream frame, the dark inside, a cross of glazing bars.
      k.cyl('cream', 0.21, 0.21, 0.03, 18, [0, 0.56, -0.8], [PI / 2, 0, 0]);
      k.cyl('dark', 0.165, 0.165, 0.034, 18, [0, 0.56, -0.799], [PI / 2, 0, 0]);
      k.box('cream', [0.34, 0.025, 0.04], [0, 0.56, -0.796]);
      k.box('cream', [0.025, 0.34, 0.04], [0, 0.56, -0.796]);

      // The club's badge, on a board hung a little crooked: an acorn, its cup dark and its nut honey.
      const badge = (x: number) => {
        k.box('cream', [0.4, 0.4, 0.03], [x, 0.56, -0.795], [0, 0, 0.06]);
        k.ball('wood', 0.1, [x, 0.5, -0.775], [0.82, 1.1, 0.4], 10);
        k.ball('bars', 0.1, [x + 0.004, 0.6, -0.775], [1.0, 0.62, 0.42], 10);
        k.box('bars', [0.025, 0.07, 0.02], [x + 0.01, 0.68, -0.775], [0, 0, -0.3]);
      };
      badge(-1.44);
      badge(1.44);

      // Jam-jar lanterns hung under the eave, between the figures' places.
      for (const x of [-2.16, -0.72, 0.72]) {
        k.box('dark', [0.012, 0.16, 0.012], [x, 0.99, -0.58]);
        k.cyl('lamp', 0.05, 0.05, 0.1, 8, [x, 0.87, -0.58]);
        k.cyl('bars', 0.054, 0.054, 0.025, 8, [x, 0.93, -0.58]);
      }

      // The crate of comics at the left end, a lantern stood on it.
      k.box('wood', [0.32, 0.22, 0.3], [-2.27, 0.11, 0.5], [0, 0.2, 0]);
      k.box('bars', [0.34, 0.03, 0.05], [-2.27, 0.12, 0.655], [0, 0.2, 0]);
      k.box('barn', [0.2, 0.025, 0.24], [-2.29, 0.233, 0.5], [0, 0.5, 0]);
      k.box('teal', [0.19, 0.022, 0.23], [-2.25, 0.256, 0.5], [0, -0.1, 0]);
      k.cyl('lamp', 0.045, 0.045, 0.09, 8, [-2.26, 0.312, 0.5]);
      k.cyl('bars', 0.05, 0.05, 0.022, 8, [-2.26, 0.368, 0.5]);

      // The door, hinged on the right-hand post: it stands open toward the board and swings.
      k.in('door', [2.36, 0, -0.76]);
      const DW = 0.72;
      for (let i = 0; i < 4; i++) k.box(i === 1 ? 'cream' : 'barn', [0.045, 0.9 - (i % 2) * 0.03, DW / 4 - 0.012], [0, 0.47, (i + 0.5) * (DW / 4)]);
      for (const y of [0.16, 0.78]) k.box('bars', [0.065, 0.07, DW], [0, y, DW / 2]);
      k.box('bars', [0.065, 0.07, 0.9], [0, 0.47, DW / 2], [Math.atan2(0.62, DW), 0, 0]);
      // Its top edge, which is what the camera sees: a cap along it, and the latch.
      k.box('cream', [0.07, 0.03, DW], [0, 0.935, DW / 2]);
      k.box('bars', [0.085, 0.05, 0.1], [0, 0.5, DW - 0.07]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.door;
      // Out, and back, and out: never across the figures' end of the boards.
      if (l) l.rotation.y = 0.34 + 0.26 * Math.sin(t * 0.7);
    },
  },
  /*
    The Campsite, coin shop (14 Dec 2026): the family's camper van,
    parked along the back with its side to the board. Teal below and
    cream above with a bright trim between, four lit windows, a sliding
    door, two fat wheels with pale hubs, and a roof rack at the back
    with the bedding rolled up on it. The front half of the roof is a
    pop-top: it lifts slowly on its canvas and settles again. The
    awning is rolled up along the roof's edge in mustard and cream; a
    lantern hangs on a post at each end of the pitch, with the firewood
    at one end and a cooler at the other, and a log lies along the
    front. The figures stand in front of the van.
  */
  camperVan: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      teal: { color: p.bars, rough: 0.5 },
      cream: { color: '#efe4c8', rough: 0.6 },
      glass: { color: '#ffe2a0', unlit: true },
      dark: { color: '#2e3236', rough: 0.9 },
      chrome: { color: '#c9ced2', rough: 0.35, metal: 0.3 },
      wood: { color: '#8a6a48', rough: 0.9 },
      mustard: { color: '#d6a13c', rough: 0.8 },
      lamp: { color: '#ffd98a', unlit: true },
    }),
    build(k) {
      platform(k);
      const Z = -0.76;
      const NEAR = Z + 0.28;
      // The wheels: a fat tire, a cream hub and a bright cap, and the dark of the arch behind each.
      for (const x of [-1.05, 1.0]) {
        k.cyl('dark', 0.21, 0.21, 0.14, 16, [x, 0.21, NEAR - 0.06], [PI / 2, 0, 0]);
        k.cyl('cream', 0.115, 0.115, 0.15, 14, [x, 0.21, NEAR - 0.058], [PI / 2, 0, 0]);
        k.cyl('chrome', 0.05, 0.05, 0.16, 10, [x, 0.21, NEAR - 0.056], [PI / 2, 0, 0]);
      }
      // The body: teal below, a bright trim, cream above, and the roof with its edge turned down.
      k.box('teal', [3.3, 0.44, 0.56], [0, 0.42, Z]);
      k.box('dark', [3.1, 0.08, 0.5], [0, 0.17, Z]);
      k.box('chrome', [3.33, 0.045, 0.585], [0, 0.655, Z]);
      k.box('cream', [3.22, 0.36, 0.54], [0, 0.85, Z]);
      k.box('cream', [3.3, 0.05, 0.6], [0, 1.05, Z]);
      // The nose, at the right: a rounded front, the bumpers, a headlamp.
      k.cyl('teal', 0.28, 0.28, 0.44, 14, [1.63, 0.42, Z]);
      k.cyl('cream', 0.26, 0.26, 0.36, 14, [1.6, 0.85, Z]);
      for (const x of [-1.69, 1.9]) k.box('chrome', [0.07, 0.08, 0.62], [x, 0.25, Z]);
      k.ball('lamp', 0.07, [1.84, 0.5, NEAR - 0.1], [0.6, 1, 1], 10);
      // The windows along the side, lit from inside, a cream frame round each; and the cab's.
      for (const [x, w] of [[-1.25, 0.5], [-0.62, 0.5], [0.42, 0.5], [1.12, 0.46]] as const) {
        k.box('chrome', [w + 0.05, 0.27, 0.012], [x, 0.86, NEAR - 0.004]);
        k.box('glass', [w, 0.22, 0.016], [x, 0.86, NEAR]);
      }
      // The sliding door, between the second window and the third: its seams, its handle, a step under it.
      for (const x of [-0.3, 0.12]) k.box('dark', [0.016, 0.74, 0.012], [x, 0.63, NEAR + 0.002]);
      k.box('cream', [0.38, 0.3, 0.014], [-0.09, 0.44, NEAR + 0.002]);
      k.box('chrome', [0.1, 0.03, 0.03], [0.02, 0.6, NEAR + 0.012]);
      k.box('wood', [0.5, 0.05, 0.16], [-0.09, 0.1, NEAR + 0.07]);
      // The awning, rolled up along the edge of the roof: mustard and cream by turns.
      for (let i = 0; i < 12; i++) k.cyl(i % 2 ? 'cream' : 'mustard', 0.06, 0.06, 0.262, 8, [-1.44 + i * 0.262, 1.045, NEAR + 0.07], [0, 0, PI / 2]);
      // The roof rack over the back half: two rails, the bedding rolled on it and a case.
      for (const z of [Z - 0.2, Z + 0.2]) k.box('wood', [1.4, 0.03, 0.03], [-0.9, 1.1, z]);
      for (const x of [-1.5, -0.9, -0.3]) k.box('wood', [0.03, 0.03, 0.46], [x, 1.1, Z]);
      k.cyl('mustard', 0.09, 0.09, 0.4, 10, [-1.2, 1.2, Z], [PI / 2, 0, 0]);
      k.cyl('teal', 0.085, 0.085, 0.4, 10, [-0.98, 1.195, Z], [PI / 2, 0, 0]);
      k.box('dark', [0.4, 0.13, 0.3], [-0.55, 1.18, Z]);
      k.box('chrome', [0.42, 0.02, 0.04], [-0.55, 1.25, Z]);

      // A post at each end of the pitch, a lantern hung on it.
      for (const s of [-1, 1]) {
        k.cyl('wood', 0.05, 0.06, 0.95, 8, [s * 2.3, 0.475, -0.72]);
        k.box('wood', [0.22, 0.035, 0.035], [s * 2.3 - s * 0.09, 0.9, -0.72]);
        k.cyl('dark', 0.03, 0.06, 0.04, 8, [s * 2.3 - s * 0.17, 0.83, -0.72]);
        k.cyl('lamp', 0.04, 0.062, 0.11, 8, [s * 2.3 - s * 0.17, 0.75, -0.72]);
        k.cyl('dark', 0.062, 0.062, 0.02, 8, [s * 2.3 - s * 0.17, 0.69, -0.72]);
      }
      // The firewood at the left end, and the cooler at the right with a mug on it.
      for (let i = 0; i < 3; i++) k.cyl('wood', 0.07, 0.07, 0.4, 8, [-2.24 + (i - 1) * 0.145, 0.07, 0.4], [PI / 2, 0, 0]);
      for (let i = 0; i < 2; i++) k.cyl('wood', 0.07, 0.07, 0.4, 8, [-2.24 + (i - 0.5) * 0.145, 0.19, 0.4], [PI / 2, 0, 0]);
      for (let i = 0; i < 5; i++) k.cyl('cream', 0.05, 0.05, 0.402, 8, [-2.24 + (i < 3 ? (i - 1) * 0.145 : (i - 3.5) * 0.145), i < 3 ? 0.07 : 0.19, 0.4], [PI / 2, 0, 0]);
      k.box('teal', [0.34, 0.24, 0.26], [2.25, 0.12, 0.42]);
      k.box('cream', [0.36, 0.05, 0.28], [2.25, 0.265, 0.42]);
      k.cyl('mustard', 0.04, 0.035, 0.07, 8, [2.2, 0.325, 0.42]);
      // The log along the front of the pitch.
      k.cyl('wood', 0.055, 0.06, 3.9, 8, [0, 0.055, 0.74], [0, 0, PI / 2]);
      for (const s of [-1, 1]) k.cyl('cream', 0.05, 0.05, 0.012, 8, [s * 1.955, 0.055, 0.74], [0, 0, PI / 2]);

      // The pop-top: the front half of the roof, hinged where it meets the rack, lifting on a skirt of canvas.
      k.in('poptop', [-0.12, 1.085, Z]);
      k.box('mustard', [1.36, 0.3, 0.46], [0.78, -0.17, 0]);
      k.box('cream', [1.56, 0.05, 0.56], [0.8, 0.0, 0]);
      k.box('chrome', [0.5, 0.012, 0.26], [1.0, 0.03, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.poptop;
      // Up, a pause at the top, down: eleven seconds or so, never a jump.
      if (l) l.rotation.z = 0.085 + 0.075 * Math.sin(t * 0.55);
    },
  },
  /*
    Mini Golf, coin shop (14 Dec 2026): the clubhouse kiosk. A little
    weatherboard hut seen from the front: cream boards under a coral
    shingle roof, a wide scorecard hatch in the middle with its
    shutters folded back and a coral and white awning out over it, the
    counter under it with scorecards, a pot of pencils and a bell, a
    rack of putters at one end of the deck with their grips up, a wire
    basket of balls at the other, and a round sign hung from a bracket
    (a flag in a hole: no lettering) that swings a little. The
    figures stand on the deck in front of the hatch.
  */
  clubKiosk: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      board: { color: '#f3ecd8', rough: 0.85 },
      trim: { color: p.bars, rough: 0.7 },
      dark: { color: '#27302d', rough: 1 },
      roof: { color: '#dd735c', rough: 0.8 },
      wood: { color: '#9a6a44', rough: 0.85 },
      steel: { color: '#b9c0c9', rough: 0.4, metal: 0.35 },
      white: { color: '#fbf8ee', rough: 0.45 },
      butter: { color: '#f2cc5c', rough: 0.5 },
    }),
    build(k) {
      platform(k);
      // The edge of the deck: a board along the front, a teal line on it.
      k.box('board', [PLATFORM_W - 0.1, 0.012, 0.09], [0, 0.006, 0.86]);
      k.box('trim', [PLATFORM_W - 0.1, 0.014, 0.03], [0, 0.007, 0.86]);

      // The hut: its back wall of cream weatherboards, a shadow line under each.
      k.box('board', [4.74, 1.0, 0.08], [0, 0.5, -0.84]);
      for (const y of [0.2, 0.4, 0.6, 0.8]) k.box('wood', [4.74, 0.014, 0.012], [0, y, -0.796]);
      for (const x of [-2.3, 2.3]) k.box('trim', [0.14, 1.04, 0.14], [x, 0.52, -0.8]);
      // The hatch: the dark inside, its frame, and the counter under it.
      k.box('dark', [1.9, 0.46, 0.03], [0, 0.62, -0.79]);
      k.box('trim', [2.0, 0.05, 0.05], [0, 0.87, -0.78]);
      for (const x of [-0.97, 0.97]) k.box('trim', [0.05, 0.5, 0.05], [x, 0.62, -0.78]);
      k.box('wood', [2.1, 0.05, 0.24], [0, 0.375, -0.7]);
      // On the counter, between where the figures stand: scorecards, a pot of pencils, a bell.
      for (const [x, turn] of [[-0.72, 0.2], [-0.66, -0.15], [0.74, 0.1]] as const) k.box('white', [0.13, 0.012, 0.18], [x, 0.408, -0.69], [0, turn, 0]);
      k.cyl('trim', 0.04, 0.035, 0.08, 10, [0.66, 0.44, -0.73]);
      for (const [dx, lean] of [[-0.012, 0.2], [0.014, -0.15], [0, 0.05]] as const) k.cyl('butter', 0.007, 0.007, 0.12, 5, [0.66 + dx, 0.5, -0.73], [lean, 0, lean]);
      k.ball('butter', 0.05, [0, 0.41, -0.7], [1, 0.7, 1], 10);
      k.ball('steel', 0.014, [0, 0.45, -0.7]);
      // The shutters, folded back against the wall either side: teal, louvred.
      for (const s of [-1, 1]) {
        k.box('trim', [0.44, 0.5, 0.03], [s * 1.24, 0.62, -0.785]);
        for (const y of [0.46, 0.54, 0.62, 0.7, 0.78]) k.box('board', [0.36, 0.014, 0.012], [s * 1.24, y, -0.767]);
        // A window in the wall beyond each shutter, a box of flowers under it.
        k.box('dark', [0.4, 0.3, 0.03], [s * 1.88, 0.66, -0.79]);
        k.box('white', [0.46, 0.03, 0.04], [s * 1.88, 0.66, -0.776]);
        k.box('white', [0.03, 0.36, 0.04], [s * 1.88, 0.66, -0.776]);
        k.box('wood', [0.48, 0.08, 0.1], [s * 1.88, 0.45, -0.75]);
        for (const dx of [-0.16, -0.05, 0.06, 0.17]) k.ball(dx * s > 0 ? 'roof' : 'butter', 0.04, [s * 1.88 + dx, 0.51, -0.74], [1, 0.7, 1]);
      }
      // The awning over the hatch: coral and white stripes, sloping out and down, a scalloped edge.
      const stripes = 9;
      for (let i = 0; i < stripes; i++) {
        const x = (i - (stripes - 1) / 2) * (2.16 / stripes);
        const mat = i % 2 ? 'white' : 'roof';
        k.box(mat, [2.16 / stripes, 0.02, 0.4], [x, 1.0, -0.6], [0.5, 0, 0]);
        k.cyl(mat, 0.118, 0.118, 0.016, 12, [x, 0.9, -0.425], [PI / 2, 0, 0]);
      }
      // The roof: coral shingles in three courses, a cream ridge, a teal fascia under its edge, a ball for a finial.
      k.box('trim', [4.86, 0.07, 0.05], [0, 1.03, -0.77]);
      for (let row = 0; row < 3; row++) {
        const z = -0.8 - row * 0.085;
        const y = 1.08 + row * 0.035;
        span(-2.31, 2.31, 22).forEach((x, i) => k.box('roof', [0.2, 0.03, 0.11], [x + (row % 2 ? 0.105 : 0), y, z], [0.3, 0, (jit(i + row * 31) - 0.5) * 0.05]));
      }
      k.box('board', [4.9, 0.045, 0.07], [0, 1.2, -1.0]);
      k.ball('white', 0.065, [0, 1.27, -1.0], undefined, 12);
      k.cyl('butter', 0.03, 0.045, 0.03, 8, [0, 1.215, -1.0]);

      // The rack of putters at the left end of the deck: two rails on feet, five putters stood in it, grips up.
      for (const y of [0.16, 0.5]) k.box('wood', [0.07, 0.04, 0.78], [-2.3, y, 0.28]);
      for (const z of [-0.08, 0.64]) k.box('wood', [0.07, 0.54, 0.05], [-2.3, 0.27, z]);
      k.box('wood', [0.2, 0.03, 0.8], [-2.3, 0.015, 0.28]);
      [0.0, 0.14, 0.28, 0.42, 0.56].forEach((z, i) => {
        k.cyl('steel', 0.011, 0.011, 0.6, 6, [-2.24, 0.34, z], [0, 0, 0.1]);
        k.cyl(i % 2 ? 'trim' : 'roof', 0.02, 0.018, 0.2, 8, [-2.278, 0.72, z], [0, 0, 0.1]);
        k.box('dark', [0.1, 0.04, 0.045], [-2.18, 0.045, z]);
      });
      // The basket of balls at the right end: wire hoops, balls heaped in it, two got away.
      k.cyl('steel', 0.17, 0.14, 0.03, 14, [2.24, 0.015, 0.5]);
      for (const y of [0.07, 0.14, 0.2]) k.ring('steel', 0.15 + y * 0.12, 0.01, [2.24, y, 0.5], [PI / 2, 0, 0], PI * 2, 16);
      for (let i = 0; i < 8; i++) k.cyl('steel', 0.006, 0.006, 0.2, 4, [2.24 + Math.cos((i / 8) * PI * 2) * 0.158, 0.1, 0.5 + Math.sin((i / 8) * PI * 2) * 0.158]);
      for (let i = 0; i < 6; i++) k.ball(i % 3 === 1 ? 'butter' : i % 3 === 2 ? 'roof' : 'white', 0.05, [2.24 + Math.cos(i * 1.05) * 0.085, 0.17, 0.5 + Math.sin(i * 1.05) * 0.085], undefined, 10);
      k.ball('white', 0.05, [2.24, 0.23, 0.5], undefined, 10);
      k.ball('white', 0.05, [2.32, 0.05, 0.22], undefined, 10);
      k.ball('butter', 0.05, [2.14, 0.05, 0.78], undefined, 10);

      // The bracket for the sign, out from the right-hand post.
      k.box('trim', [0.04, 0.04, 0.5], [2.3, 1.02, -0.52]);
      // The sign, which swings: hung from the bracket, measured from where it hangs.
      k.in('sign', [2.3, 1.0, -0.36]);
      for (const x of [-0.08, 0.08]) k.cyl('white', 0.007, 0.007, 0.1, 4, [x, -0.05, 0]);
      k.cyl('trim', 0.17, 0.17, 0.03, 18, [0, -0.26, 0], [PI / 2, 0, 0]);
      // A flag in a hole, on both faces of it: a pole, a pennant, a little ring for the cup.
      for (const f of [-1, 1]) {
        k.box('white', [0.022, 0.2, 0.012], [-0.045, -0.25, f * 0.02]);
        k.cone('white', 0.07, 0.14, 3, [0.03, -0.2, f * 0.02], [0, 0, -PI / 2], [1, 1, 0.12]);
        k.box('white', [0.12, 0.02, 0.012], [-0.03, -0.36, f * 0.02]);
      }
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.sign;
      // It swings in the breeze, slowly.
      if (l) l.rotation.z = 0.14 * Math.sin(t * 1.3);
    },
  },
  /*
    The Aquarium (coin shop, 14 Dec 2026): the big viewing window. The
    prisoners stand in front of it the way visitors do. Along the back
    of the pen runs one long tank behind steel posts and two mullions,
    lit from above: pale water over deep, shafts of light slanting
    through it, a bed of sand with heads of coral and tall sea grass,
    and a lamp hood along the top. A friendly octopus bobs in the
    middle pane, peach, two big eyes and a smile, its arms curling;
    it drifts a little from side to side and tips as it goes. At the
    left end of the deck a diver's helmet of brass stands on a plinth,
    and at the right end a treasure chest, open, the tank ornament
    nobody could fit in the tank.
  */
  viewingTank: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      steel: { color: p.bars, rough: 0.4, metal: 0.3 },
      water: { color: '#55c6dc', unlit: true },
      deep: { color: '#17708f', unlit: true },
      sand: { color: '#dccb9c', rough: 0.9 },
      coral: { color: '#e79c9c', rough: 0.8 },
      kelp: { color: '#49a87c', rough: 0.8 },
      brass: { color: '#c8a862', rough: 0.4, metal: 0.4 },
      wood: { color: '#8a5c3e', rough: 0.85 },
      octo: { color: '#f4ab90', unlit: true },
      white: { color: '#fbfdff', unlit: true },
      ink: { color: '#22344a', unlit: true },
    }),
    build(k) {
      platform(k);
      // The edge of the deck: a steel threshold along the front.
      k.box('steel', [PLATFORM_W - 0.1, 0.012, 0.05], [0, 0.006, 0.9]);

      // The tank: deep water below, lit water above, and shafts of the light slanting down into the deep.
      k.box('deep', [4.56, 0.52, 0.06], [0, 0.4, -0.87]);
      k.box('water', [4.56, 0.5, 0.06], [0, 0.89, -0.87]);
      for (const x of [-2.02, -1.0, -0.2, 0.75, 1.72]) k.box('water', [0.15, 0.56, 0.004], [x, 0.4, -0.838], [0, 0, 0.42]);
      // Where the lit water meets the deep is no ruled line: the dark is rocks far off at the back of the tank, humped,
      // no two alike. And a few fish, far off in the light, in silhouette.
      for (const [x, w, h] of [[-2.0, 0.6, 0.2], [-1.4, 0.74, 0.34], [-0.7, 0.56, 0.16], [-0.1, 0.8, 0.26], [0.62, 0.6, 0.38], [1.25, 0.7, 0.2], [1.9, 0.66, 0.3]] as const) {
        k.ball('deep', 0.5, [x, 0.655, -0.834], [w, h, 0.008], 12);
      }
      for (const [x, y, way] of [[-1.92, 1.0, 1], [-1.6, 1.06, 1], [-1.2, 0.96, 1], [1.2, 0.95, -1], [1.72, 1.06, -1], [2.0, 0.99, -1]] as const) {
        k.ball('deep', 0.5, [x, y, -0.838], [0.15, 0.06, 0.006], 8);
        k.box('deep', [0.05, 0.05, 0.003], [x - way * 0.085, y, -0.838], [0, 0, PI / 4]);
      }
      // Its plinth, its posts and mullions, the rail over the glass and the lamp hood on top.
      k.box('steel', [4.8, 0.14, 0.16], [0, 0.07, -0.86]);
      for (const x of [-2.34, 2.34]) k.box('steel', [0.12, 1.2, 0.16], [x, 0.6, -0.86]);
      for (const x of [-1.44, 1.44]) k.box('steel', [0.07, 1.0, 0.03], [x, 0.64, -0.826]);
      k.box('steel', [4.8, 0.08, 0.16], [0, 1.16, -0.86]);
      k.box('steel', [4.9, 0.035, 0.3], [0, 1.215, -0.8]);
      for (const x of span(-2.1, 2.1, 7)) k.box('water', [0.22, 0.012, 0.1], [x, 1.196, -0.72]);
      // The bed: sand heaped along it, coral heads, sea grass.
      k.box('sand', [4.56, 0.09, 0.03], [0, 0.185, -0.83]);
      for (const [x, w] of [[-1.9, 0.5], [-0.75, 0.7], [0.5, 0.6], [1.75, 0.55]] as const) k.ball('sand', 0.5, [x, 0.2, -0.826], [w, 0.16, 0.03], 10);
      for (const [x, r] of [[-2.08, 0.13], [-1.2, 0.1], [-0.95, 0.07], [0.95, 0.12], [2.0, 0.1], [1.2, 0.065]] as const) k.ball('coral', r, [x, 0.24 + r * 0.6, -0.822], [1, 1, 0.22], 10);
      for (const [x, n] of [[-1.72, 3], [-0.5, 2], [0.62, 3], [1.62, 2], [2.18, 2]] as const) {
        for (let i = 0; i < n; i++) {
          const h = 0.3 + jit(x * 10 + i) * 0.34;
          k.box('kelp', [0.045, h, 0.006], [x + (i - (n - 1) / 2) * 0.07, 0.22 + h / 2, -0.823], [0, 0, (jit(x * 20 + i) - 0.5) * 0.36]);
        }
      }

      // The diver's helmet, at the left end of the deck: a brass globe on its collar, a round window in front, one on top and one each side.
      k.cyl('steel', 0.17, 0.19, 0.08, 14, [-2.3, 0.04, 0.36]);
      k.cyl('brass', 0.2, 0.215, 0.07, 16, [-2.3, 0.115, 0.36]);
      k.ball('brass', 0.19, [-2.3, 0.3, 0.36], undefined, 14);
      k.cyl('deep', 0.085, 0.085, 0.03, 14, [-2.3, 0.31, 0.535], [PI / 2 - 0.25, 0, 0]);
      k.ring('brass', 0.09, 0.018, [-2.3, 0.312, 0.545], [-0.25, 0, 0], PI * 2, 14);
      k.cyl('deep', 0.062, 0.062, 0.02, 12, [-2.3, 0.485, 0.36]);
      k.ring('brass', 0.066, 0.014, [-2.3, 0.492, 0.36], [PI / 2, 0, 0], PI * 2, 12);
      for (const s of [-1, 1]) k.cyl('deep', 0.05, 0.05, 0.02, 10, [-2.3 + s * 0.178, 0.33, 0.36], [0, 0, PI / 2]);
      for (let i = 0; i < 8; i++) k.ball('brass', 0.018, [-2.3 + Math.cos((i / 8) * PI * 2) * 0.208, 0.155, 0.36 + Math.sin((i / 8) * PI * 2) * 0.208]);

      // The treasure chest, at the right end: banded in brass, its lid thrown back, heaped with gold.
      k.box('wood', [0.36, 0.2, 0.26], [2.28, 0.1, 0.4]);
      for (const x of [-0.12, 0.12]) k.box('brass', [0.035, 0.21, 0.27], [2.28 + x, 0.1, 0.4]);
      k.box('wood', [0.36, 0.26, 0.06], [2.28, 0.31, 0.25], [-0.35, 0, 0]);
      for (const x of [-0.12, 0.12]) k.box('brass', [0.035, 0.27, 0.07], [2.28 + x, 0.31, 0.25], [-0.35, 0, 0]);
      for (let i = 0; i < 7; i++) k.ball('brass', 0.045, [2.28 + (jit(i) - 0.5) * 0.24, 0.205 + jit(i + 9) * 0.03, 0.4 + (jit(i + 4) - 0.5) * 0.14], [1, 0.45, 1], 8);
      k.box('brass', [0.06, 0.06, 0.02], [2.28, 0.13, 0.535]);

      // The octopus, which bobs: measured from the middle of its head. Flat against the glass, like everything in the tank.
      k.in('octo', [0, 0.78, -0.812]);
      k.ball('octo', 0.25, [0, 0.07, 0], [1, 1.08, 0.14], 14);
      for (const s of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          k.tube('octo', [
            [s * (0.06 + j * 0.06), -0.1, 0],
            [s * (0.2 + j * 0.1), -0.27 - j * 0.015, 0],
            [s * (0.33 + j * 0.12), -0.3 + j * 0.07, 0],
            [s * (0.39 + j * 0.12), -0.19 + j * 0.09, 0],
            [s * (0.34 + j * 0.12), -0.12 + j * 0.1, 0],
          ], 0.036 - j * 0.004, 14);
        }
        k.ball('white', 0.062, [s * 0.095, 0.11, 0.03], [1, 1.1, 0.3], 10);
        k.ball('ink', 0.03, [s * 0.095, 0.1, 0.05], [1, 1.1, 0.3], 8);
      }
      k.ring('ink', 0.05, 0.01, [0, 0.03, 0.04], [0, 0, PI], PI, 8);
      k.in('base');
    },
    tick(t, live) {
      const o = live.layers.octo;
      if (!o) return;
      // Slow: up and down, a little side to side, tipping as it goes.
      o.position.x = 0.4 * Math.sin(t * 0.21);
      o.position.y = 0.78 + 0.06 * Math.sin(t * 0.9);
      o.rotation.z = 0.12 * Math.sin(t * 0.6 + 0.8);
    },
  },
  /*
    The Bakery, coin shop (14 Dec 2026): the big wicker bread basket.
    The pen is the basket itself, seen from the front: a gingham cloth
    laid in the bottom of it for the figures to stand on, a woven back
    with a fat plaited rim, low woven sides, the basket's handle
    arching over the back, baguettes stood up against the weave and
    round loaves lying at their feet, a napkin folded over the rim, and
    the shop's little brass bell hung from the handle, swinging.
  */
  breadBasket: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      wicker: { color: p.bars, rough: 0.9 },
      weave: { color: '#a87c44', rough: 0.9 },
      check: { color: '#ecc3b8', rough: 0.95 },
      cross: { color: '#d07c70', rough: 0.95 },
      crust: { color: '#c98a48', rough: 0.8 },
      bloom: { color: '#f0d9a6', rough: 0.85 },
      brass: { color: '#c9a24e', rough: 0.35, metal: 0.5 },
    }),
    build(k) {
      platform(k);
      const lay = (mat: string, w: number, d: number, x: number, y: number, z: number) => k.put(mat, new THREE.PlaneGeometry(w, d), [x, y, z], [-PI / 2, 0, 0]);
      // The gingham: pale bands one way, pale bands the other, and a deeper square wherever two cross.
      const CELL = 0.2;
      const nx = 24;
      const nz = 8;
      const x0 = -(nx * CELL) / 2;
      const z0 = -0.78;
      for (let j = 0; j < nz; j++) lay('check', nx * CELL, CELL / 2, 0, 0.004, z0 + (j + 0.25) * CELL);
      for (let i = 0; i < nx; i++) {
        lay('check', CELL / 2, nz * CELL, x0 + (i + 0.25) * CELL, 0.005, z0 + (nz * CELL) / 2);
        for (let j = 0; j < nz; j++) lay('cross', CELL / 2, CELL / 2, x0 + (i + 0.25) * CELL, 0.007, z0 + (j + 0.25) * CELL);
      }

      // The back of the basket: wicker, the weave going over and under, a fat plaited rim along its top.
      k.box('wicker', [4.78, 0.62, 0.09], [0, 0.31, -0.87]);
      const cols = 30;
      for (let row = 0; row < 5; row++) {
        for (let i = 0; i < cols; i++) {
          if ((row + i) % 2) continue;
          k.put('weave', new THREE.PlaneGeometry(4.78 / cols - 0.012, 0.106), [-2.39 + ((i + 0.5) * 4.78) / cols, 0.07 + row * 0.12, -0.822]);
        }
      }
      k.cyl('weave', 0.062, 0.062, 4.9, 8, [0, 0.64, -0.87], [0, 0, PI / 2]);
      span(-2.3, 2.3, 24).forEach((x) => k.box('wicker', [0.05, 0.136, 0.136], [x, 0.64, -0.87], [PI / 4, 0, 0.5]));
      // The sides: lower, their own rim; and a low roll of wicker along the front.
      for (const s of [-1, 1]) {
        k.box('wicker', [0.09, 0.34, 1.56], [s * 2.41, 0.17, -0.06]);
        k.cyl('weave', 0.05, 0.05, 1.6, 8, [s * 2.41, 0.36, -0.06], [PI / 2, 0, 0]);
        span(-0.76, 0.64, 8).forEach((z) => k.box('wicker', [0.108, 0.108, 0.045], [s * 2.41, 0.36, z], [0.5, 0, PI / 4]));
        for (let row = 0; row < 3; row++) {
          for (let i = 0; i < 8; i++) {
            if ((row + i) % 2) continue;
            k.put('weave', new THREE.PlaneGeometry(1.56 / 8 - 0.012, 0.09), [s * (2.41 - 0.047), 0.06 + row * 0.105, -0.84 + ((i + 0.5) * 1.56) / 8], [0, -s * PI / 2, 0]);
          }
        }
      }
      k.cyl('weave', 0.04, 0.04, 4.9, 8, [0, 0.04, 0.93], [0, 0, PI / 2]);
      // The handle, arching over the back, bound with cane where it is held.
      k.tube('weave', [[-2.4, 0.6, -0.9], [-2.0, 0.96, -0.95], [-1.1, 1.19, -1.0], [0, 1.26, -1.0], [1.1, 1.19, -1.0], [2.0, 0.96, -0.95], [2.4, 0.6, -0.9]], 0.055, 28);
      span(-0.5, 0.5, 9).forEach((x) => k.ring('wicker', 0.062, 0.014, [x, 1.26 - x * x * 0.07, -1.0], [0, PI / 2, 0], PI * 2, 8));

      // Baguettes stood up against the weave, leaning each its own way, slashed across.
      [-2.02, -1.5, -0.74, 0.74, 1.46, 2.0].forEach((x, i) => {
        const lean = (jit(i + 71) - 0.5) * 0.24;
        const tall = 0.74 + jit(i + 91) * 0.16;
        k.cyl('crust', 0.062, 0.07, tall, 8, [x, tall / 2 + 0.01, -0.68], [0.2, 0, lean]);
        k.ball('crust', 0.062, [x - Math.sin(lean) * tall * 0.5, tall + 0.005, -0.61]);
        for (let j = 0; j < 4; j++) {
          const up = 0.2 + j * ((tall - 0.3) / 3.4);
          k.box('bloom', [0.11, 0.022, 0.02], [x - Math.sin(lean) * (up - tall / 2), up, -0.635 + (up - tall / 2) * 0.2], [0.2, 0, lean + 0.5]);
        }
      });
      // Round loaves lying at their feet, a cross cut in each.
      [-1.76, -0.36, 1.1].forEach((x, i) => {
        k.ball('crust', 0.17, [x, 0.09, -0.56], [1, 0.62, 1], 12);
        k.box('bloom', [0.2, 0.02, 0.03], [x, 0.193, -0.56], [0, 0.5 + i, 0]);
        k.box('bloom', [0.03, 0.02, 0.2], [x, 0.193, -0.56], [0, 0.5 + i, 0]);
      });
      // A napkin folded over the rim in the middle, the same gingham.
      k.box('check', [0.66, 0.3, 0.014], [0, 0.5, -0.812]);
      k.box('check', [0.66, 0.02, 0.2], [0, 0.712, -0.87]);
      for (const y of [0.4, 0.5, 0.6]) k.box('cross', [0.66, 0.04, 0.016], [0, y, -0.811]);
      for (const x of [-0.24, -0.08, 0.08, 0.24]) k.box('cross', [0.05, 0.3, 0.017], [x, 0.5, -0.81]);

      // The bell, which swings: hung from the top of the handle, measured from where it hangs.
      k.in('bell', [0, 1.21, -1.0]);
      k.cyl('weave', 0.008, 0.008, 0.1, 5, [0, -0.05, 0]);
      k.cyl('brass', 0.03, 0.1, 0.12, 12, [0, -0.16, 0]);
      k.ball('brass', 0.034, [0, -0.1, 0], undefined, 10);
      k.ring('brass', 0.1, 0.014, [0, -0.222, 0], [PI / 2, 0, 0], PI * 2, 14);
      k.ball('weave', 0.026, [0, -0.25, 0]);
      k.box('cross', [0.14, 0.03, 0.02], [0, -0.03, 0.01], [0, 0, 0.35]);
      k.box('cross', [0.14, 0.03, 0.02], [0, -0.03, 0.01], [0, 0, -0.35]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.bell;
      // A slow swing from side to side: about five seconds there and back, never a jump.
      if (l) l.rotation.z = 0.2 * Math.sin(t * 1.2);
    },
  },
  /*
    The Train Station, coin shop (14 Dec 2026): the ticket office.
    The pen is the station's own waiting shelter, seen from the front
    and above: a canopy of cream and green striped canvas with a
    scalloped edge, held out over the platform on four green iron
    columns with a curled bracket each side; behind it the slate roof
    of the office with two brick chimneys and, in a little gable in
    the middle, the station clock, plain ticks and no numbers, its
    long hand going round. Under the canopy a long green bench runs
    along the foot of the cream wall, somebody's trunks and a hat box
    left on it; baskets of flowers hang from the canopy's edge, a low
    iron fence closes each end and a band of gold studs marks the
    platform's edge in front.
  */
  ticketOffice: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      wall: { color: '#efe6cf', rough: 0.85 },
      trim: { color: p.bars, rough: 0.6 },
      dark: { color: '#2b3038', rough: 0.8 },
      roof: { color: '#5d6b82', rough: 0.75 },
      brass: { color: '#c9a24e', rough: 0.4, metal: 0.45 },
      brick: { color: '#a8644c', rough: 0.9 },
      face: { color: '#fbf6e8', rough: 0.5 },
      leather: { color: '#a8744a', rough: 0.7 },
      bloom: { color: '#eba9b0', rough: 0.8 },
    }),
    build(k) {
      platform(k);
      // The platform's edge in front: a band of gold studs, as the board itself has.
      k.box('brass', [PLATFORM_W - 0.1, 0.012, 0.09], [0, 0.006, 0.84]);
      span(-2.3, 2.3, 30).forEach((x) => k.cone('brass', 0.03, 0.022, 4, [x, 0.022, 0.84]));

      // The office wall: cream weatherboards, a shadow line under each, a green plinth, a pilaster at each end.
      k.box('wall', [4.74, 0.86, 0.08], [0, 0.43, -0.84]);
      for (const y of [0.3, 0.42, 0.54, 0.66, 0.78]) k.box('platform', [4.74, 0.012, 0.012], [0, y, -0.797]);
      k.box('trim', [4.76, 0.18, 0.1], [0, 0.09, -0.83]);
      for (const x of [-2.3, 2.3]) k.box('trim', [0.14, 0.9, 0.14], [x, 0.45, -0.8]);
      // The two ticket windows and the door between them: dark, framed in green, a brass sill to each window.
      for (const x of [-1.44, 1.44]) {
        k.box('dark', [0.5, 0.36, 0.03], [x, 0.52, -0.79]);
        k.box('trim', [0.58, 0.04, 0.05], [x, 0.72, -0.78]);
        for (const s of [-1, 1]) k.box('trim', [0.04, 0.4, 0.05], [x + s * 0.27, 0.52, -0.78]);
        k.box('brass', [0.6, 0.03, 0.12], [x, 0.325, -0.75]);
        for (const dx of [-0.12, 0, 0.12]) k.cyl('brass', 0.008, 0.008, 0.36, 5, [x + dx, 0.52, -0.772]);
      }
      k.box('trim', [0.5, 0.66, 0.03], [0, 0.4, -0.79]);
      k.box('wall', [0.16, 0.22, 0.012], [-0.11, 0.52, -0.772]);
      k.box('wall', [0.16, 0.22, 0.012], [0.11, 0.52, -0.772]);
      k.ball('brass', 0.028, [0.19, 0.36, -0.765]);

      // The bench along the foot of the wall: green slats on cream iron ends, a leg between.
      for (const z of [-0.7, -0.62, -0.54]) k.box('trim', [4.2, 0.022, 0.065], [0, 0.26, z]);
      k.box('trim', [4.2, 0.07, 0.02], [0, 0.36, -0.745], [-0.2, 0, 0]);
      k.box('trim', [4.2, 0.07, 0.02], [0, 0.45, -0.762], [-0.2, 0, 0]);
      for (const x of [-2.1, -0.72, 0.72, 2.1]) k.box('wall', [0.05, 0.26, 0.24], [x, 0.13, -0.62]);
      // What has been left on it, between where the figures stand: a trunk with its straps, a small case, a hat box.
      k.box('leather', [0.4, 0.17, 0.2], [-0.72, 0.36, -0.62], [0, 0.08, 0]);
      for (const dx of [-0.1, 0.1]) k.box('dark', [0.035, 0.176, 0.206], [-0.72 + dx, 0.36, -0.62], [0, 0.08, 0]);
      k.box('roof', [0.3, 0.12, 0.17], [0.7, 0.335, -0.62], [0, -0.15, 0]);
      k.box('brass', [0.1, 0.02, 0.03], [0.7, 0.405, -0.62], [0, -0.15, 0]);
      k.cyl('bloom', 0.1, 0.1, 0.1, 14, [2.0, 0.325, -0.62]);
      k.cyl('face', 0.106, 0.106, 0.026, 14, [2.0, 0.385, -0.62]);
      k.box('brick', [0.22, 0.01, 0.028], [2.0, 0.4, -0.62], [0, 0.6, 0]);

      // The canopy: stripes of cream and green canvas, sloping out and down, a scalloped edge hanging from the front of it.
      const stripes = 17;
      const cw = 4.86 / stripes;
      for (let i = 0; i < stripes; i++) {
        const x = (i - (stripes - 1) / 2) * cw;
        const mat = i % 2 ? 'trim' : 'wall';
        k.box(mat, [cw, 0.02, 0.5], [x, 0.93, -0.61], [0.25, 0, 0]);
        k.cyl(mat, cw / 2, cw / 2, 0.014, 10, [x, 0.845, -0.368], [PI / 2, 0, 0]);
      }
      // The beam along its front edge, and the four columns that carry it, a curled bracket each side of each.
      k.box('trim', [4.86, 0.04, 0.04], [0, 0.855, -0.39]);
      for (const x of [-2.2, -0.72, 0.72, 2.2]) {
        k.cyl('trim', 0.03, 0.038, 0.84, 8, [x, 0.42, -0.41]);
        k.cyl('trim', 0.055, 0.06, 0.06, 8, [x, 0.03, -0.41]);
        k.cyl('wall', 0.042, 0.042, 0.03, 8, [x, 0.72, -0.41]);
        for (const s of [-1, 1]) k.ring('trim', 0.1, 0.012, [x + s * 0.1, 0.74, -0.41], [0, 0, s > 0 ? PI / 2 : 0], PI / 2, 6);
      }
      // Baskets of flowers hanging from the beam, between the columns.
      for (const x of [-1.44, 0, 1.44]) {
        k.cyl('dark', 0.005, 0.005, 0.12, 4, [x, 0.79, -0.37]);
        k.ball('leather', 0.075, [x, 0.7, -0.37], [1, 0.75, 1], 8);
        for (const [dx, dy, dz] of [[-0.05, 0.05, 0.01], [0.05, 0.045, 0.0], [0, 0.075, -0.02], [0.0, 0.04, 0.05]] as const) k.ball('bloom', 0.04, [x + dx, 0.7 + dy, -0.37 + dz], [1, 0.8, 1], 6);
        k.ball('face', 0.03, [x + 0.02, 0.785, -0.35], [1, 0.8, 1], 6);
      }

      // The roof behind the canopy: slate, two lines of courses across it, a green ridge, a brick chimney toward each end.
      k.box('roof', [4.9, 0.04, 0.3], [0, 1.03, -0.98], [-0.42, 0, 0]);
      for (const z of [-0.93, -1.02]) k.box('dark', [4.9, 0.008, 0.012], [0, 1.03 + (-0.98 - z) * 0.45 + 0.022, z]);
      k.box('trim', [4.9, 0.05, 0.06], [0, 1.1, -1.12]);
      for (const x of [-1.7, 1.7]) {
        k.box('brick', [0.2, 0.3, 0.16], [x, 1.14, -1.04]);
        k.box('wall', [0.24, 0.03, 0.2], [x, 1.3, -1.04]);
        k.cyl('brick', 0.04, 0.045, 0.06, 8, [x - 0.05, 1.34, -1.04]);
        k.cyl('brick', 0.04, 0.045, 0.06, 8, [x + 0.05, 1.34, -1.04]);
      }
      // The clock's gable, in the middle: cream, a green board down each slope, a ball on its point.
      k.cyl('wall', 0.33, 0.33, 0.12, 3, [0, 1.07, -0.9], [-PI / 2, 0, 0]);
      for (const s of [-1, 1]) k.box('trim', [0.6, 0.045, 0.16], [s * 0.148, 1.165, -0.9], [0, 0, -s * (PI / 3)]);
      k.ball('face', 0.04, [0, 1.42, -0.9]);
      // The clock: a pale face in a brass rim, twelve plain ticks, a short hand that stands still.
      k.cyl('face', 0.15, 0.15, 0.02, 20, [0, 1.06, -0.835], [PI / 2, 0, 0]);
      k.ring('brass', 0.15, 0.016, [0, 1.06, -0.826], undefined, PI * 2, 20);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * PI * 2;
        k.box('dark', [0.012, i % 3 === 0 ? 0.04 : 0.024, 0.006], [Math.sin(a) * 0.115, 1.06 + Math.cos(a) * 0.115, -0.823], [0, 0, -a]);
      }
      k.box('dark', [0.02, 0.075, 0.006], [-0.028, 1.085, -0.822], [0, 0, 0.84]);
      k.ball('brass', 0.016, [0, 1.06, -0.818]);

      // A low iron fence at each end of the pen: pickets with cream tips, two rails.
      for (const s of [-1, 1]) {
        for (const y of [0.1, 0.24]) k.box('trim', [0.02, 0.02, 1.2], [s * 2.38, y, 0.2]);
        span(-0.36, 0.76, 9).forEach((z) => {
          k.box('trim', [0.028, 0.3, 0.028], [s * 2.38, 0.15, z]);
          k.cone('wall', 0.03, 0.05, 4, [s * 2.38, 0.325, z]);
        });
      }

      // The clock's long hand, which goes round: measured from the middle of the face.
      k.in('hand', [0, 1.06, -0.82]);
      k.box('dark', [0.016, 0.125, 0.006], [0, 0.05, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.hand;
      // Once round in a minute, clockwise, smoothly: there is no tick to it.
      if (l) l.rotation.z = -t * 0.105;
    },
  },
  /*
    The Skate Park, coin shop (14 Dec 2026): the skate hut.
    The pen is the forecourt of the park's kiosk, where boards and
    helmets are lent out, seen from the front and above: a seafoam
    weatherboard hut along the back with a flat roof of pale steel, a
    wide hatch in the middle of it with a steel shutter rolled half up
    and a wooden counter under, helmets set out on the counter; a rack
    of boards leaned against the wall one side of the hatch and pegs
    of helmets and pads the other; on the roof a giant skateboard on
    its back for a sign, and a big skate wheel on a post that turns
    slowly. A low tube rail closes each end and a painted line marks
    the forecourt's edge in front. No lettering anywhere.
  */
  skateHut: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      wall: { color: '#74b8aa', rough: 0.85 },
      trim: { color: p.bars, rough: 0.6 },
      steel: { color: '#dfe5ea', rough: 0.4, metal: 0.4 },
      wood: { color: '#d2bb92', rough: 0.8 },
      coral: { color: '#d9806c', rough: 0.7 },
      cream: { color: '#f3ead8', rough: 0.8 },
      mustard: { color: '#dcaa42', rough: 0.6 },
    }),
    build(k) {
      platform(k);
      const lay = (mat: string, w: number, d: number, x: number, y: number, z: number, yaw = 0) => k.put(mat, new THREE.PlaneGeometry(w, d), [x, y, z], [-PI / 2, 0, yaw]);
      const face = (mat: string, w: number, hgt: number, x: number, y: number, z: number, roll = 0) => k.put(mat, new THREE.PlaneGeometry(w, hgt), [x, y, z], [0, 0, roll]);
      const star = (r: number) => {
        const shape = new THREE.Shape();
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * PI * 2 + PI / 2;
          const d = i % 2 === 0 ? r : r * 0.46;
          if (i === 0) shape.moveTo(Math.cos(a) * d, Math.sin(a) * d);
          else shape.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        return shape;
      };
      // The forecourt's edge in front: a painted line, coral, and a seafoam one inside it.
      lay('coral', PLATFORM_W - 0.1, 0.07, 0, 0.004, 0.86);
      lay('wall', PLATFORM_W - 0.1, 0.035, 0, 0.004, 0.76);

      // The hut: weatherboards, a shadow line under each, a dark plinth, a post at each end.
      k.box('wall', [4.74, 0.84, 0.08], [0, 0.42, -0.84]);
      for (const y of [0.3, 0.42, 0.54, 0.66, 0.78]) face('trim', 4.74, 0.012, 0, y, -0.797);
      k.box('trim', [4.76, 0.16, 0.1], [0, 0.08, -0.83]);
      for (const x of [-2.3, 2.3]) k.box('trim', [0.12, 0.9, 0.12], [x, 0.45, -0.8]);
      // The hatch: the dark of the hut inside, the shutter rolled half up in its slats under a steel drum, a frame round it.
      face('trim', 1.7, 0.56, 0, 0.56, -0.796);
      for (let i = 0; i < 4; i++) face('steel', 1.66, 0.042, 0, 0.815 - i * 0.056, -0.79);
      k.cyl('steel', 0.06, 0.06, 1.74, 8, [0, 0.86, -0.78], [0, 0, PI / 2]);
      for (const s of [-1, 1]) k.box('cream', [0.05, 0.62, 0.05], [s * 0.87, 0.56, -0.78]);
      // The counter under it, of wood, on two brackets; three helmets set out on it and a little bell.
      k.box('wood', [1.9, 0.04, 0.3], [0, 0.3, -0.66]);
      for (const s of [-1, 1]) k.box('trim', [0.04, 0.16, 0.22], [s * 0.8, 0.2, -0.7]);
      [['coral', -0.62], ['mustard', -0.2], ['cream', 0.22]].forEach(([mat, x]) => {
        k.put(mat as string, new THREE.SphereGeometry(0.11, 10, 5, 0, PI * 2, 0, PI / 2), [x as number, 0.32, -0.64], ZERO, [1, 0.86, 1.12]);
        k.put(mat === 'cream' ? 'coral' : 'cream', new THREE.SphereGeometry(0.113, 5, 5, 0, PI * 2, 0, PI / 2), [x as number, 0.32, -0.64], ZERO, [0.24, 0.87, 1.12]);
      });
      k.cyl('steel', 0.02, 0.05, 0.05, 8, [0.66, 0.345, -0.62]);

      // The rack of boards, left of the hatch: a rail along the wall and six boards leaned back against it,
      // each its own paint with a pale band across it and its wheels showing.
      k.cyl('steel', 0.02, 0.02, 1.26, 6, [-1.62, 0.5, -0.7], [0, 0, PI / 2]);
      ['coral', 'mustard', 'cream', 'wall', 'coral', 'wood'].forEach((mat, i) => {
        const x = -2.14 + i * 0.208;
        const lean = -0.42;
        const turn = (jit(i + 31) - 0.5) * 0.12;
        k.put(mat, new THREE.PlaneGeometry(0.15, 0.56), [x, 0.31, -0.66], [lean, 0, turn]);
        k.put(mat, new THREE.CircleGeometry(0.075, 10, 0, PI), [x - Math.sin(turn) * 0.28, 0.31 + Math.cos(lean) * 0.28, -0.66 + Math.sin(lean) * 0.28], [lean, 0, turn]);
        k.put(mat === 'cream' ? 'coral' : 'cream', new THREE.PlaneGeometry(0.15, 0.06), [x, 0.4, -0.695], [lean, 0, turn]);
        for (const s of [-1, 1]) k.cyl('cream', 0.026, 0.026, 0.03, 6, [x + s * 0.07, 0.13, -0.57], [0, 0, PI / 2]);
      });
      // Right of the hatch: a row of pegs with helmets hung on them, and pairs of knee pads on the shelf under.
      k.box('wood', [1.26, 0.03, 0.16], [1.62, 0.3, -0.72]);
      k.cyl('steel', 0.02, 0.02, 1.26, 6, [1.62, 0.7, -0.76], [0, 0, PI / 2]);
      ['mustard', 'cream', 'coral', 'wood'].forEach((mat, i) => {
        const x = 1.14 + i * 0.32;
        k.put(mat, new THREE.SphereGeometry(0.115, 10, 5, 0, PI * 2, 0, PI / 2), [x, 0.52, -0.73], [0.75, 0, 0], [1, 0.86, 1.1]);
        k.put(mat === 'cream' ? 'coral' : 'cream', new THREE.SphereGeometry(0.118, 5, 5, 0, PI * 2, 0, PI / 2), [x, 0.52, -0.73], [0.75, 0, 0], [0.24, 0.87, 1.1]);
        k.ball('cream', 0.055, [x - 0.07, 0.34, -0.7], [1, 0.7, 1.2]);
        k.ball('cream', 0.055, [x + 0.07, 0.34, -0.7], [1, 0.7, 1.2]);
      });

      // The roof: flat, of pale ribbed steel, a dark fascia along its front edge.
      k.box('steel', [4.9, 0.05, 0.6], [0, 0.89, -0.86]);
      for (let i = 0; i < 16; i++) lay('cream', 0.03, 0.56, -2.3 + i * (4.6 / 15), 0.917, -0.86);
      k.box('trim', [4.92, 0.07, 0.04], [0, 0.875, -0.555]);
      // The sign on the roof: a giant skateboard on its back, its near edge on the roof and its far edge propped up
      // so that it faces the player, two steel trucks across it, four pale wheels and a star on its belly.
      const TILT = -1.1;
      const N: V3 = [0, Math.sin(-TILT), Math.cos(-TILT)];
      const W: V3 = [0, Math.cos(TILT), Math.sin(TILT)];
      const at = (x: number, w: number, n: number): V3 => [x, 1.0 + W[1] * w + N[1] * n, -0.86 + W[2] * w + N[2] * n];
      k.put('coral', new THREE.PlaneGeometry(1.5, 0.36), at(0, 0, 0), [TILT, 0, 0]);
      for (const s of [-1, 1]) {
        k.put('coral', new THREE.CircleGeometry(0.18, 12), at(s * 0.75, 0, 0), [TILT, 0, 0]);
        k.put('mustard', new THREE.PlaneGeometry(0.1, 0.36), at(s * 0.3, 0, 0.004), [TILT, 0, 0]);
        k.box('steel', [0.09, 0.42, 0.06], at(s * 0.54, 0, 0.03), [TILT, 0, 0]);
        for (const e of [-1, 1]) k.cyl('cream', 0.07, 0.07, 0.075, 10, at(s * 0.54, e * 0.2, 0.065), [TILT, 0, 0]);
      }
      k.put('cream', new THREE.ShapeGeometry(star(0.13)), at(0, 0, 0.005), [TILT, 0, 0]);
      for (const s of [-1, 1]) k.cyl('trim', 0.025, 0.025, 0.16, 6, [s * 0.6, 0.97, -1.02]);

      // The tube rail at each end, and a cone by one of them.
      for (const s of [-1, 1]) {
        k.cyl('mustard', 0.022, 0.022, 1.3, 6, [s * 2.36, 0.3, 0.1], [PI / 2, 0, 0]);
        k.cyl('mustard', 0.022, 0.022, 1.3, 6, [s * 2.36, 0.16, 0.1], [PI / 2, 0, 0]);
        for (const z of [-0.5, 0.1, 0.72]) k.cyl('mustard', 0.022, 0.022, 0.3, 6, [s * 2.36, 0.15, z]);
      }

      // The wheel on its post at the corner of the roof, which turns: a tire, a pale hub, a star of spokes.
      k.cyl('trim', 0.025, 0.025, 0.2, 6, [1.95, 0.99, -0.98]);
      k.in('wheel', [1.95, 1.08, -0.96], [-0.5, 0, 0]);
      k.ring('coral', 0.17, 0.05, [0, 0, 0], ZERO, PI * 2, 16);
      k.put('cream', new THREE.CircleGeometry(0.13, 14), [0, 0, 0.012]);
      k.put('coral', new THREE.ShapeGeometry(star(0.11)), [0, 0, 0.02]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.wheel;
      // A slow steady turn: a wheel that has been spun and is taking its time.
      if (l) l.rotation.z = t * 0.5;
    },
  },
  /*
    The Bowling Alley, coin shop (14 Dec 2026): the shoe counter.
    The pen is the space behind the counter where the rented shoes are
    kept: a wall of cubbyholes along the back with a pair of two-tone
    shoes in most of them, a teal band and a cream line along its top,
    more pairs waiting on the shelf above with the can of spray and
    the bell, a low counter at each end with a pair set out on it, a
    chrome foot rail along the front, and a mirror ball over the
    middle of the shelf, turning slowly.
  */
  shoeCounter: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      wood: { color: p.bars, rough: 0.6 },
      hole: { color: '#2a2030', rough: 1 },
      cream: { color: '#e6dcc4', rough: 0.7 },
      teal: { color: '#2c7f82', rough: 0.6 },
      coral: { color: '#c96a5a', rough: 0.6 },
      mustard: { color: '#c29a3c', rough: 0.6 },
      chrome: { color: '#b4bbc4', rough: 0.3, metal: 0.6 },
      mirror: { color: '#e9eef4', rough: 0.22, metal: 0.25 },
    }),
    build(k) {
      platform(k);
      const TOES = ['coral', 'teal', 'mustard'];
      // A pair of shoes with their toes toward +z: a pale saddle, a colored toe cap and heel.
      const pair = (x: number, y: number, z: number, toe: string, size = 1, yaw = 0) => {
        for (const s of [-1, 1]) {
          const sx = x + s * 0.062 * size * Math.cos(yaw);
          const sz = z - s * 0.062 * size * Math.sin(yaw);
          k.ball('cream', 0.5, [sx, y + 0.034 * size, sz], [0.1 * size, 0.07 * size, 0.2 * size], 6, [0, yaw, 0]);
          k.ball(toe, 0.5, [sx + Math.sin(yaw) * 0.07 * size, y + 0.03 * size, sz + Math.cos(yaw) * 0.07 * size], [0.104 * size, 0.062 * size, 0.1 * size], 6, [0, yaw, 0]);
          k.ball(toe, 0.5, [sx - Math.sin(yaw) * 0.075 * size, y + 0.04 * size, sz - Math.cos(yaw) * 0.075 * size], [0.1 * size, 0.08 * size, 0.07 * size], 6, [0, yaw, 0]);
        }
      };
      // The wall of cubbyholes: walnut, three rows of ten, a dark hole to each and a pair of shoes in most.
      const WIDE = 4.78;
      const TALL = 0.98;
      const FRONT = -0.56;
      k.box('wood', [WIDE, TALL, 0.32], [0, TALL / 2, FRONT - 0.16]);
      const cols = 10;
      const cw = WIDE / cols;
      for (let row = 0; row < 3; row++) {
        const y = 0.07 + row * 0.29;
        for (let i = 0; i < cols; i++) {
          const x = -WIDE / 2 + (i + 0.5) * cw;
          k.put('hole', new THREE.PlaneGeometry(cw - 0.07, 0.23), [x, y + 0.115, FRONT + 0.004]);
          if (jit(row * 31 + i * 7 + 3) < 0.2) continue;
          const toe = TOES[(i + row * 2) % 3];
          for (const s of [-1, 1]) {
            k.box('cream', [0.12, 0.085, 0.12], [x + s * 0.085, y + 0.045, FRONT - 0.05]);
            k.ball(toe, 0.5, [x + s * 0.085, y + 0.045, FRONT + 0.03], [0.134, 0.08, 0.1], 6);
          }
        }
      }
      // A teal band along the top of it with a cream line under, and the shelf.
      k.box('teal', [WIDE + 0.04, 0.1, 0.02], [0, TALL - 0.03, FRONT + 0.012]);
      k.box('cream', [WIDE + 0.04, 0.02, 0.024], [0, TALL - 0.095, FRONT + 0.012]);
      k.box('cream', [WIDE + 0.08, 0.03, 0.4], [0, TALL + 0.015, FRONT - 0.15]);
      // On the shelf, seen from above: pairs waiting to go out, the spray, the bell.
      [-2.0, -1.45, -0.72, 0.78, 1.5, 2.02].forEach((x, i) => pair(x, TALL + 0.03, FRONT - 0.15, TOES[i % 3], 1.25, (jit(i + 40) - 0.5) * 0.7));
      k.cyl('chrome', 0.045, 0.045, 0.16, 8, [-1.06, TALL + 0.11, FRONT - 0.2]);
      k.cyl('coral', 0.03, 0.03, 0.05, 8, [-1.06, TALL + 0.21, FRONT - 0.2]);
      k.ball('chrome', 0.07, [1.12, TALL + 0.035, FRONT - 0.14], [1, 0.75, 1], 8);
      k.ball('mustard', 0.016, [1.12, TALL + 0.09, FRONT - 0.14]);
      // The mirror ball's stand: a chrome post up from the shelf.
      k.cyl('chrome', 0.014, 0.014, 0.1, 6, [0, TALL + 0.08, FRONT - 0.16]);
      k.cyl('chrome', 0.06, 0.07, 0.03, 10, [0, TALL + 0.045, FRONT - 0.16]);
      // A low counter at each end, a pale top with a chrome edge, a pair set out on each.
      for (const s of [-1, 1]) {
        k.box('wood', [0.3, 0.4, 1.3], [s * 2.38, 0.2, 0.12]);
        k.box('cream', [0.34, 0.03, 1.34], [s * 2.38, 0.415, 0.12]);
        k.box('chrome', [0.02, 0.034, 1.34], [s * 2.2, 0.415, 0.12]);
        k.box('teal', [0.012, 0.12, 1.3], [s * 2.225, 0.24, 0.12]);
        pair(s * 2.38, 0.43, 0.42, TOES[s < 0 ? 0 : 1], 1.2, s * 0.3);
        pair(s * 2.38, 0.43, -0.12, TOES[s < 0 ? 2 : 0], 1.2, -s * 0.2);
      }
      // The foot rail along the front, on its brackets.
      k.cyl('chrome', 0.03, 0.03, 4.4, 8, [0, 0.07, 0.68], [0, 0, PI / 2]);
      [-2.1, -1.44, -0.72, 0, 0.72, 1.44, 2.1].forEach((x) => k.box('chrome', [0.03, 0.07, 0.05], [x, 0.035, 0.68]));

      // The mirror ball: faceted, every facet its own little mirror.
      k.in('ball', [0, TALL + 0.26, FRONT - 0.16]);
      const facets = new THREE.IcosahedronGeometry(0.135, 1);
      facets.computeVertexNormals();
      k.put('mirror', facets);
      k.ring('chrome', 0.136, 0.008, [0, 0, 0], [PI / 2, 0, 0], PI * 2, 12);
      k.in('base');
    },
    tick(t, live) {
      const b = live.layers.ball;
      if (b) b.rotation.y = t * 0.35;
    },
  },
  /*
    The Arcade, coin shop (14 Dec 2026): the prize counter.
    The pen is the counter where tickets are swapped for prizes, seen
    from the front and above: a back wall with two shelves stepped one
    above and behind the other, so that from overhead both rows show,
    and soft toys sitting along them, round things with ears in pink
    and mint, with a few prize boxes and rings between; a row of lamps
    along the top of the wall that swell and fade by turns; a low
    counter at each end, a cup of tokens on one, and on the other the
    big roll the tickets come off, turning slowly, a strip of them
    hanging down from it. No lettering anywhere.
  */
  prizeCounter: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      back: { color: '#2c3152', rough: 0.85 },
      shelf: { color: p.bars, rough: 0.6 },
      plushA: { color: '#f0a8c6', rough: 0.95 },
      plushB: { color: '#8fd3cc', rough: 0.95 },
      cream: { color: '#ece6d6', rough: 0.9 },
      ticket: { color: '#e3bf78', rough: 0.8 },
      bulbA: { color: '#ffe9b0', unlit: true },
      bulbB: { color: '#ffe9b0', unlit: true },
    }),
    build(k) {
      platform(k);
      // The back wall, a kick board along its foot, and the two shelves, the upper one behind and above the lower.
      k.box('back', [4.78, 1.12, 0.1], [0, 0.56, -0.88]);
      k.box('shelf', [4.78, 0.06, 0.12], [0, 1.15, -0.87]);
      k.box('back', [4.6, 0.42, 0.3], [0, 0.21, -0.66]);
      k.box('shelf', [4.66, 0.045, 0.34], [0, 0.44, -0.65]);
      k.box('back', [4.6, 0.3, 0.16], [0, 0.63, -0.76]);
      k.box('shelf', [4.66, 0.045, 0.2], [0, 0.8, -0.75]);
      // A stripe of shapes along the front of the lower shelf's cupboard: diamonds, never letters.
      span(-2.1, 2.1, 11).forEach((x, i) => k.box(i % 2 ? 'ticket' : 'cream', [0.12, 0.12, 0.01], [x, 0.2, -0.508], [0, 0, PI / 4]));
      // A soft toy: a round body, a round head, two ears, two eyes on top, a pale muzzle.
      const plush = (mat: string, x: number, y: number, z: number, s: number, lean: number) => {
        k.ball(mat, 0.5, [x, y + 0.36 * s, z], [s, s * 0.82, s * 0.9], 7);
        k.ball(mat, 0.5, [x + lean * 0.04, y + 0.86 * s, z + 0.04 * s], [s * 0.8, s * 0.7, s * 0.78], 7);
        k.ball('cream', 0.5, [x + lean * 0.04, y + 0.84 * s, z + 0.37 * s], [s * 0.36, s * 0.26, s * 0.3], 5);
        for (const e of [-1, 1]) {
          k.ball(mat, 0.5, [x + lean * 0.04 + e * 0.32 * s, y + 1.14 * s, z], [s * 0.3, s * 0.3, s * 0.16], 5);
          k.box('back', [0.07 * s, 0.03 * s, 0.07 * s], [x + lean * 0.04 + e * 0.16 * s, y + 1.2 * s, z + 0.24 * s], [0.5, 0, 0]);
        }
      };
      // The lower shelf: seven toys and what is between them.
      span(-2.0, 2.0, 7).forEach((x, i) => plush(i % 2 ? 'plushB' : 'plushA', x + (jit(i + 3) - 0.5) * 0.1, 0.462, -0.64, 0.25 + jit(i + 11) * 0.04, jit(i + 5) - 0.5));
      span(-1.667, 1.667, 6).forEach((x, i) => {
        if (i % 2) k.box(i % 4 === 1 ? 'ticket' : 'cream', [0.15, 0.15, 0.15], [x, 0.54, -0.62], [0, 0.4 + i, 0]);
        else k.ring(i % 4 ? 'ticket' : 'cream', 0.07, 0.024, [x, 0.49, -0.6], [PI / 2, 0, 0], PI * 2, 10);
      });
      // The upper shelf: eight smaller ones.
      span(-2.1, 2.1, 8).forEach((x, i) => plush(i % 2 ? 'plushA' : 'plushB', x + (jit(i + 23) - 0.5) * 0.08, 0.822, -0.76, 0.2 + jit(i + 31) * 0.03, jit(i + 37) - 0.5));
      // The lamps along the top of the wall: every other one is its own set, so the two can swell and fade by turns.
      span(-2.25, 2.25, 16).forEach((x, i) => k.ball(i % 2 ? 'bulbB' : 'bulbA', 0.045, [x, 1.2, -0.84], undefined, 6));

      // A low counter at each end: a dark cupboard under a top of the trim.
      for (const s of [-1, 1]) {
        k.box('back', [0.22, 0.4, 1.3], [s * 2.36, 0.2, -0.05]);
        k.box('shelf', [0.26, 0.04, 1.36], [s * 2.36, 0.42, -0.05]);
      }
      // On the left one, a cup of tokens and three that got out.
      k.cyl('cream', 0.085, 0.07, 0.14, 10, [-2.36, 0.51, -0.2]);
      k.cyl('ticket', 0.075, 0.075, 0.02, 10, [-2.36, 0.585, -0.2]);
      [[-2.36, 0.25, 0.1], [-2.33, 0.38, -0.6], [-2.4, 0.05, 0.9]].forEach(([x, z, r]) => k.cyl('ticket', 0.05, 0.05, 0.012, 9, [x, 0.447, z], [0, r, 0]));
      // On the right one, the stand of the ticket roll, and the strip hanging from it down to the floor.
      for (const s of [-1, 1]) k.box('back', [0.03, 0.22, 0.06], [2.36 + s * 0.085, 0.55, -0.1]);
      k.box('ticket', [0.11, 0.004, 0.3], [2.36, 0.62, 0.1], [0.5, 0, 0]);
      k.box('ticket', [0.11, 0.3, 0.004], [2.36, 0.4, 0.635], [0.06, 0, 0]);
      span(0.3, 0.52, 3).forEach((y) => k.box('back', [0.04, 0.04, 0.006], [2.36, y, 0.646], [0, 0, PI / 4]));

      // The roll, which turns: measured from its axle.
      k.in('roll', [2.36, 0.62, -0.1]);
      k.cyl('ticket', 0.15, 0.15, 0.11, 14, [0, 0, 0], [0, 0, PI / 2]);
      k.cyl('back', 0.04, 0.04, 0.13, 8, [0, 0, 0], [0, 0, PI / 2]);
      // Marks round it, so that its turning can be seen: the edge of every ticket wound on it.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2;
        k.box('back', [0.112, 0.012, 0.022], [0, Math.cos(a) * 0.15, Math.sin(a) * 0.15], [a, 0, 0]);
      }
      k.in('base');
    },
    tick(t, live) {
      const roll = live.layers.roll;
      // The roll pays out slowly: a turn in about half a minute.
      if (roll) roll.rotation.x = t * 0.2;
      // The two sets of lamps swell and fade by turns, never off and never a flash.
      const a = 0.62 + 0.38 * Math.sin(t * 1.5);
      const b = 0.62 - 0.38 * Math.sin(t * 1.5);
      const bulbA = live.mats.bulbA as THREE.MeshBasicMaterial | undefined;
      const bulbB = live.mats.bulbB as THREE.MeshBasicMaterial | undefined;
      if (bulbA) bulbA.color.setRGB(a, a * 0.84, a * 0.44);
      if (bulbB) bulbB.color.setRGB(b, b * 0.84, b * 0.44);
    },
  },
  /*
    The Hedge Maze, coin shop (14 Dec 2026): the garden gazebo.
    The pen is the floor of a lattice summer house at the heart of the
    maze, seen from the front and above: a clipped hedge along the back
    with a screen of cream lattice standing before it between seven
    posts, a ball on every post, roses in cream and blush climbing the
    lattice; over the middle of it the gazebo's dome, verdigris
    copper with cream ribs and a ball on top; a low lattice rail down
    each end, a stone urn of roses at each front corner, and a basket of
    flowers hung from the dome's eave that swings a little.
  */
  gardenGazebo: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      lattice: { color: p.bars, rough: 0.7, twoSided: true },
      hedge: { color: '#2e5c38', rough: 0.95 },
      leaf: { color: '#548c49', rough: 0.95 },
      roof: { color: '#7ea69a', rough: 0.5, metal: 0.25 },
      blush: { color: '#e4ada2', rough: 0.8 },
      stone: { color: '#9d9178', rough: 0.9 },
    }),
    build(k) {
      platform(k);
      const lay = (mat: string, w: number, d: number, x: number, y: number, z: number) => k.put(mat, new THREE.PlaneGeometry(w, d), [x, y, z], [-PI / 2, 0, 0]);
      const face = (mat: string, w: number, hgt: number, x: number, y: number, z: number, roll = 0) => k.put(mat, new THREE.PlaneGeometry(w, hgt), [x, y, z], [0, 0, roll]);
      // The floor: a line of darker stone round the edge of it, and flags marked across.
      lay('stone', PLATFORM_W - 0.1, 0.06, 0, 0.004, 0.88);
      for (const x of span(-2.0, 2.0, 6)) lay('stone', 0.03, 1.5, x + 0.36, 0.004, 0.08);

      // The hedge along the back, rounded along its top.
      k.box('hedge', [4.78, 0.7, 0.16], [0, 0.35, -0.9]);
      k.cyl('leaf', 0.08, 0.08, 4.78, 6, [0, 0.7, -0.9], [0, 0, PI / 2]);
      // The screen: seven posts, a rail top and bottom, and the lattice between, every lath one flat face.
      const SCREEN_Z = -0.79;
      const TOP = 0.86;
      for (const x of span(-2.3, 2.3, 7)) {
        k.box('lattice', [0.07, TOP + 0.04, 0.07], [x, (TOP + 0.04) / 2, SCREEN_Z]);
        k.ball('lattice', 0.055, [x, TOP + 0.09, SCREEN_Z]);
      }
      k.box('lattice', [4.66, 0.05, 0.05], [0, TOP, SCREEN_Z]);
      k.box('lattice', [4.66, 0.05, 0.05], [0, 0.12, SCREEN_Z]);
      const LATH = (TOP - 0.12) * Math.SQRT2;
      for (let i = 0; i < 25; i++) {
        const x = -2.3 + i * (4.6 / 24);
        for (const roll of [-PI / 4, PI / 4]) face('lattice', 0.026, LATH, x, (TOP + 0.12) / 2, SCREEN_Z + (roll > 0 ? 0.03 : 0.032), roll);
      }
      // The rose on the lattice: leaves, then roses in blush and in the cream of the woodwork's own paint.
      for (let i = 0; i < 30; i++) {
        const x = -2.2 + jit(i + 3) * 4.4;
        const y = 0.22 + jit(i + 57) * 0.6;
        if (i % 3 === 0) k.ball('leaf', 0.07, [x, y, SCREEN_Z + 0.05], [1.3, 0.9, 0.5], 6);
        else k.put(i % 3 === 1 ? 'blush' : 'lattice', new THREE.CircleGeometry(0.058, 7), [x, y, SCREEN_Z + 0.07]);
        if (i % 3 === 1) k.put('roof', new THREE.CircleGeometry(0.02, 5), [x, y, SCREEN_Z + 0.074]);
      }

      // The gazebo's dome, over the middle of the screen: copper gone green, cream ribs over it, an eave and a ball on top.
      // (A sixth wider than it was, a little lower and further back: the review of 14 Dec 2026 found it small at 0.5. Its eave still stands clear of the two
      // figures either side of it, and its back edge is as far up the screen as the title band lets a jail go.)
      const DOME: V3 = [0, 0.84, -0.86];
      const DR = 0.58;
      const SQUASH = 0.38;
      k.put('roof', new THREE.SphereGeometry(DR, 16, 6, 0, PI * 2, 0, PI / 2), DOME, ZERO, [1, SQUASH, 1]);
      for (let i = 0; i < 4; i++) k.put('lattice', new THREE.TorusGeometry(DR + 0.004, 0.016, 4, 12, PI), DOME, [0, (i / 4) * PI, 0], [1, SQUASH, 1]);
      k.put('lattice', new THREE.TorusGeometry(DR + 0.01, 0.03, 5, 18), DOME, [PI / 2, 0, 0]);
      k.cyl('lattice', 0.02, 0.03, 0.05, 6, [0, DOME[1] + DR * SQUASH + 0.02, DOME[2]]);
      k.ball('lattice', 0.045, [0, DOME[1] + DR * SQUASH + 0.07, DOME[2]]);
      // Its two front columns, each side of the screen's middle bay.
      for (const s of [-1, 1]) k.cyl('lattice', 0.035, 0.04, DOME[1], 8, [s * 0.5, DOME[1] / 2, -0.68]);

      // A low lattice rail down each end, on three posts.
      for (const s of [-1, 1]) {
        const x = s * 2.36;
        for (const z of [-0.45, 0.1, 0.66]) {
          k.box('lattice', [0.06, 0.4, 0.06], [x, 0.2, z]);
          k.ball('lattice', 0.04, [x, 0.43, z]);
        }
        k.box('lattice', [0.04, 0.04, 1.6], [x, 0.36, -0.06]);
        k.box('lattice', [0.04, 0.04, 1.6], [x, 0.08, -0.06]);
        for (let i = 0; i < 6; i++) {
          for (const roll of [-PI / 4, PI / 4]) k.put('lattice', new THREE.PlaneGeometry(0.024, 0.38), [x + s * 0.004 * (roll > 0 ? 1 : 2), 0.22, -0.72 + i * 0.26], [roll, PI / 2, 0]);
        }
        // The urn of roses at the front corner.
        k.cyl('stone', 0.1, 0.12, 0.05, 8, [s * 2.2, 0.025, 0.82]);
        k.cyl('stone', 0.13, 0.06, 0.2, 10, [s * 2.2, 0.15, 0.82]);
        k.ball('leaf', 0.12, [s * 2.2, 0.27, 0.82], [1, 0.6, 1], 6);
        for (let i = 0; i < 4; i++) {
          const a = i * 1.7 + s;
          k.ball(i % 2 ? 'blush' : 'lattice', 0.045, [s * 2.2 + Math.cos(a) * 0.07, 0.33, 0.82 + Math.sin(a) * 0.07], [1, 0.7, 1], 6);
        }
      }

      // The basket hung from the dome's eave: it swings.
      k.in('basket', [0, 0.87, -0.4]);
      k.cyl('lattice', 0.008, 0.008, 0.2, 4, [0, -0.1, 0]);
      k.put('stone', new THREE.SphereGeometry(0.12, 10, 5, 0, PI * 2, PI / 2, PI / 2), [0, -0.2, 0]);
      k.ball('leaf', 0.115, [0, -0.19, 0], [1, 0.55, 1], 6);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26;
        k.ball(i % 2 ? 'lattice' : 'blush', 0.042, [Math.cos(a) * 0.07, -0.13, Math.sin(a) * 0.07], [1, 0.75, 1], 6);
      }
      k.in('base');
    },
    tick(t, live) {
      const basket = live.layers.basket;
      if (basket) basket.rotation.z = 0.09 * Math.sin(t * 1.25);
    },
  },
  /*
    The Ice Rink, coin shop (14 Dec 2026): the skate rental.
    The pen is the floor in front of the booth where skates are lent
    out, laid with rubber matting, seen from the front and above: a
    wall of plum boards along the back, two rails of pegs across it
    with a skate hung on every peg (cream ones and tan ones, a cuff
    of rose or seafoam on each, the blades all one way), a wooden
    counter under them with a bell, a pair of skates being handed over
    and a mug; a narrow roof over the wall with a striped valance; a
    low bench at each end to lace up on, skates left on one and a
    bobble hat on the other; and at one end of the roof a round sign
    with a skate on it that swings a little from its bracket. No
    lettering anywhere.
  */
  skateRental: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      wall: { color: '#7d679c', rough: 0.85 },
      trim: { color: p.bars, rough: 0.6 },
      wood: { color: '#a98464', rough: 0.8 },
      steel: { color: '#d5dde6', rough: 0.35, metal: 0.4, twoSided: true },
      cream: { color: '#e6dcc8', rough: 0.8, twoSided: true },
      dark: { color: '#b07a52', rough: 0.8, twoSided: true },
      rose: { color: '#b9577a', rough: 0.7, twoSided: true },
      seafoam: { color: '#6fc2b4', rough: 0.7, twoSided: true },
    }),
    build(k) {
      platform(k);
      const lay = (mat: string, w: number, d: number, x: number, y: number, z: number, yaw = 0) => k.put(mat, new THREE.PlaneGeometry(w, d), [x, y, z], [-PI / 2, 0, yaw]);
      const face = (mat: string, w: number, hgt: number, x: number, y: number, z: number, roll = 0) => k.put(mat, new THREE.PlaneGeometry(w, hgt), [x, y, z], [0, 0, roll]);
      const outline = (pts: [number, number][]) => {
        const shape = new THREE.Shape();
        pts.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
        return new THREE.ShapeGeometry(shape);
      };
      /*
        A skate in profile, toe toward +x, measured from under its
        heel: the boot with its tall ankle, a cuff, the sole, two
        stanchions and the blade curled up at the toe. Flat: it is hung
        on a wall or laid on a bench, and one side of it is all that is
        ever seen.
      */
      const skate = (boot: string, cuff: string, at: V3, rot: V3, s: number) => {
        const piece = (mat: string, g: THREE.BufferGeometry, lift: number) => {
          g.translate(0, 0, lift);
          k.put(mat, g, at, rot, [s, s, s]);
        };
        piece(boot, outline([[-0.1, 0], [-0.1, 0.2], [-0.02, 0.21], [0.0, 0.1], [0.12, 0.075], [0.15, 0.03], [0.14, 0]]), 0);
        piece(cuff, new THREE.PlaneGeometry(0.1, 0.04).translate(-0.06, 0.2, 0), 0.002);
        piece('trim', new THREE.PlaneGeometry(0.26, 0.024).translate(0.02, -0.012, 0), 0.001);
        for (const x of [-0.065, 0.085]) piece('steel', new THREE.PlaneGeometry(0.03, 0.04).translate(x, -0.042, 0), 0);
        piece('steel', outline([[-0.13, -0.056], [0.15, -0.056], [0.185, -0.022], [0.195, -0.038], [0.16, -0.08], [-0.13, -0.08]]), 0.001);
      };
      // The matting's edge in front: a rose line, and a seafoam one inside it.
      lay('rose', PLATFORM_W - 0.1, 0.07, 0, 0.004, 0.86);
      lay('seafoam', PLATFORM_W - 0.1, 0.035, 0, 0.004, 0.76);

      // The wall: plum boards, a seam between, a dark plinth, a post at each end.
      k.box('wall', [4.74, 1.0, 0.08], [0, 0.5, -0.84]);
      for (const x of span(-2.07, 2.07, 10)) face('trim', 0.012, 0.9, x, 0.52, -0.797);
      k.box('trim', [4.76, 0.14, 0.1], [0, 0.07, -0.83]);
      for (const x of [-2.3, 2.3]) k.box('trim', [0.12, 1.02, 0.12], [x, 0.51, -0.8]);
      // The two rails of pegs, and a skate hung on every peg, tipped back a little so that it is seen from above.
      const boots = ['cream', 'dark', 'cream', 'dark', 'cream', 'dark', 'dark', 'cream'];
      [0.88, 0.54].forEach((y, row) => {
        k.cyl('steel', 0.014, 0.014, 4.3, 5, [0, y, -0.78], [0, 0, PI / 2]);
        span(-1.9, 1.3, 8).forEach((x, i) => {
          const boot = boots[(i + row * 3) % boots.length];
          skate(boot, (i + row) % 2 ? 'rose' : 'seafoam', [x + row * 0.2, y - 0.2, -0.775 + row * 0.03], [-0.3, 0, (jit(i + row * 20) - 0.5) * 0.2], 1.12);
          k.cyl('steel', 0.012, 0.012, 0.06, 4, [x + row * 0.2 - 0.06, y, -0.76], [PI / 2, 0, 0]);
        });
      });
      // The counter under them, of wood, on a plum front; a bell on it, a pair of skates being handed over, a mug.
      k.box('wood', [3.5, 0.04, 0.26], [-0.3, 0.3, -0.62]);
      k.box('wall', [3.46, 0.28, 0.04], [-0.3, 0.14, -0.5]);
      for (const x of span(-1.8, 1.2, 6)) face('rose', 0.1, 0.1, x, 0.15, -0.478, PI / 4);
      k.put('steel', new THREE.SphereGeometry(0.06, 8, 4, 0, PI * 2, 0, PI / 2), [0.9, 0.32, -0.6]);
      k.ball('trim', 0.016, [0.9, 0.385, -0.6], undefined, 5);
      skate('cream', 'rose', [-0.75, 0.325, -0.56], [-PI / 2, 0, 0.3], 1.1);
      skate('cream', 'rose', [-0.4, 0.33, -0.62], [-PI / 2, 0, -2.6], 1.1);
      k.cyl('seafoam', 0.05, 0.043, 0.075, 8, [0.3, 0.358, -0.6]);
      k.cyl('trim', 0.042, 0.042, 0.004, 8, [0.3, 0.397, -0.6]);

      // The roof: a narrow board over the wall, and a striped valance hanging from its front edge.
      k.box('trim', [4.9, 0.05, 0.36], [0, 1.06, -0.86]);
      span(-2.25, 2.25, 10).forEach((x, i) => lay(i % 2 ? 'rose' : 'wall', 4.5 / 9 - 0.02, 0.3, x, 1.087, -0.86));
      span(-2.3, 2.3, 16).forEach((x, i) => face(i % 2 ? 'rose' : 'cream', 4.6 / 15, 0.1, x, 0.99, -0.678));

      // A low bench at each end, to lace up on: two slats on dark legs. Skates left on one, a bobble hat on the other.
      for (const s of [-1, 1]) {
        for (const dx of [-0.06, 0.06]) k.box('wood', [0.1, 0.03, 1.2], [s * 2.33 + dx, 0.27, 0.05]);
        for (const z of [-0.45, 0.55]) k.box('trim', [0.24, 0.26, 0.05], [s * 2.33, 0.13, z]);
      }
      skate('dark', 'seafoam', [-2.33, 0.29, 0.22], [-PI / 2, 0, PI / 2 + 0.2], 1.0);
      skate('dark', 'seafoam', [-2.3, 0.295, -0.12], [-PI / 2, 0, -PI / 2 + 0.3], 1.0);
      k.put('rose', new THREE.SphereGeometry(0.1, 9, 4, 0, PI * 2, 0, PI / 2), [2.33, 0.305, 0.2]);
      k.cyl('cream', 0.104, 0.108, 0.05, 9, [2.33, 0.31, 0.2]);
      k.ball('cream', 0.042, [2.33, 0.42, 0.2], undefined, 6);

      // The bracket at the right-hand end of the roof, and the sign that swings from it: measured from where it hangs.
      k.box('trim', [0.04, 0.04, 0.3], [1.95, 1.07, -0.62]);
      k.in('sign', [1.95, 1.05, -0.5]);
      k.put('cream', new THREE.CircleGeometry(0.21, 18), [0, -0.27, 0.0], [-0.35, 0, 0]);
      k.put('rose', new THREE.RingGeometry(0.18, 0.21, 18, 1), [0, -0.27, 0.003], [-0.35, 0, 0]);
      for (const x of [-0.08, 0.08]) k.box('cream', [0.012, 0.09, 0.012], [x, -0.04, 0]);
      {
        const pts: [number, number][] = [[-0.1, 0], [-0.1, 0.2], [-0.02, 0.21], [0.0, 0.1], [0.12, 0.075], [0.15, 0.03], [0.14, 0]];
        k.put('rose', outline(pts).translate(-0.02, -0.08, 0), [0, -0.27, 0.006], [-0.35, 0, 0], [0.9, 0.9, 0.9]);
        k.put('rose', outline([[-0.13, -0.05], [0.15, -0.05], [0.185, -0.02], [0.195, -0.036], [0.16, -0.075], [-0.13, -0.075]]).translate(-0.02, -0.08, 0), [0, -0.27, 0.006], [-0.35, 0, 0], [0.9, 0.9, 0.9]);
      }
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.sign;
      // A slow swing, as a sign hangs in a draught: never still, never far.
      if (l) l.rotation.z = 0.1 * Math.sin(t * 1.3);
    },
  },
  /*
    The Swimming Pool, coin shop (14 Dec 2026): the changing cabanas.
    The pen is the duckboard in front of a row of five canvas cabanas,
    seen from the front and above: each a little striped hut with a
    dark doorway, a peaked roof in stripes of its own color with a
    scalloped edge and a ball on its peak. A low bench at each end,
    folded towels on one and a lifebuoy lying on the other, and at
    each front corner a pole with a pennant on it, stirring.
  */
  cabanaRow: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      canvas: { color: '#e6dcc4', rough: 0.8, twoSided: true },
      coral: { color: p.bars, rough: 0.75, twoSided: true },
      mint: { color: '#5fb0a4', rough: 0.75, twoSided: true },
      butter: { color: '#e3c05c', rough: 0.75, twoSided: true },
      shade: { color: '#27405e', rough: 1 },
      deck: { color: '#8f6c48', rough: 0.85 },
      deckPale: { color: '#a98558', rough: 0.9 },
      chrome: { color: '#b4bcc6', rough: 0.3, metal: 0.6 },
    }),
    build(k) {
      platform(k);
      const N = 5;
      const WIDE = 4.7;
      const w = WIDE / N;
      const FRONT = -0.46;
      const BACK = -0.86;
      const EAVE = 0.96;
      const PEAK = 1.28;
      const HUES = ['coral', 'mint', 'butter', 'mint', 'coral'];
      // One flat four-cornered face from its corners, given in order round it.
      const quad = (a: V3, b: V3, c: V3, d: V3) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2));
        g.computeVertexNormals();
        return g;
      };
      for (let i = 0; i < N; i++) {
        const x = -WIDE / 2 + (i + 0.5) * w;
        const hue = HUES[i];
        const half = w / 2 - 0.03;
        // The hut: cream canvas, five stripes of its color down the front, a dark doorway with the flap tied back.
        k.box('canvas', [half * 2, EAVE, FRONT - BACK], [x, EAVE / 2, (FRONT + BACK) / 2]);
        for (let s = 0; s < 5; s++) {
          k.put(hue, new THREE.PlaneGeometry(half * 0.2, EAVE - 0.03), [x - half + half * 0.2 + s * half * 0.4, EAVE / 2, FRONT + 0.004]);
        }
        k.put('shade', new THREE.PlaneGeometry(0.34, 0.68), [x, 0.35, FRONT + 0.008]);
        k.put(hue, new THREE.PlaneGeometry(0.1, 0.68), [x - 0.15, 0.35, FRONT + 0.012], [0, 0, 0.06]);
        // The roof: a ridge from front to back, each slope in four stripes, overhanging the front.
        const z0 = BACK - 0.01;
        const z1 = FRONT + 0.1;
        const over = half + 0.035;
        for (let b = 0; b < 4; b++) {
          const za = z0 + ((z1 - z0) * b) / 4;
          const zb = z0 + ((z1 - z0) * (b + 1)) / 4;
          const mat = b % 2 ? 'canvas' : hue;
          k.put(mat, quad([x - over, EAVE, zb], [x, PEAK, zb], [x, PEAK, za], [x - over, EAVE, za]));
          k.put(mat, quad([x, PEAK, zb], [x + over, EAVE, zb], [x + over, EAVE, za], [x, PEAK, za]));
        }
        // The gable over the door, and the scalloped edge under it.
        const gable = new THREE.BufferGeometry();
        gable.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x - over, EAVE, z1, x + over, EAVE, z1, x, PEAK, z1]), 3));
        gable.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
        gable.computeVertexNormals();
        k.put('canvas', gable);
        for (let s = 0; s < 6; s++) {
          k.put(s % 2 ? 'canvas' : hue, new THREE.CircleGeometry(over / 6, 6, PI, PI), [x - over + (s + 0.5) * (over / 3), EAVE + 0.004, z1 + 0.004]);
        }
        k.ball('butter', 0.04, [x, PEAK + 0.03, z1 - 0.02], ONE, 6);
      }
      // The deck the pen stands on: boards laid along it from the cabanas' doors to the pool's edge, two tones of
      // sun-bleached wood by turns, a gap between each, their ends not quite in line. Flat: figures stand on it.
      for (let i = 0; i < 8; i++) {
        const z = -0.38 + i * 0.158;
        k.box(i % 2 ? 'deckPale' : 'deck', [4.5 + jit(i + 40) * 0.12, 0.022, 0.138], [(jit(i + 50) - 0.5) * 0.06, 0.011, z]);
      }
      // A low bench at each end: towels folded on the left one, a lifebuoy lying on the right.
      for (const s of [-1, 1]) {
        k.box('deck', [0.3, 0.05, 0.86], [s * 2.36, 0.24, 0.02]);
        for (const z of [-0.3, 0.34]) k.box('deck', [0.26, 0.22, 0.05], [s * 2.36, 0.11, z]);
      }
      k.box('mint', [0.24, 0.05, 0.3], [-2.36, 0.29, -0.2]);
      k.box('canvas', [0.22, 0.05, 0.28], [-2.36, 0.34, -0.19], [0, 0.12, 0]);
      k.box('coral', [0.2, 0.05, 0.26], [-2.36, 0.39, -0.2], [0, -0.1, 0]);
      k.cyl('butter', 0.055, 0.055, 0.24, 8, [-2.36, 0.32, 0.22], [0, 0.3, PI / 2]);
      k.ring('canvas', 0.105, 0.04, [2.36, 0.305, 0.04], [PI / 2, 0, 0], PI * 2, 14);
      for (let q = 0; q < 4; q++) k.ring('coral', 0.105, 0.043, [2.36, 0.305, 0.04], [PI / 2, 0, q * (PI / 2) + 0.4], 0.62, 4);
      // A pole at each front corner, and the pennant on it.
      for (const s of [-1, 1]) {
        k.cyl('chrome', 0.018, 0.022, 0.92, 6, [s * 2.38, 0.46, 0.74]);
        k.ball('butter', 0.035, [s * 2.38, 0.94, 0.74], ONE, 6);
      }
      for (const s of [-1, 1]) {
        k.in(s < 0 ? 'flagL' : 'flagR', [s * 2.38, 0.78, 0.74]);
        const flag = new THREE.BufferGeometry();
        flag.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.1, 0, 0, -0.1, 0, -s * 0.34, 0, 0]), 3));
        flag.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
        flag.computeVertexNormals();
        k.put('coral', flag);
      }
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.flagL;
      const r = live.layers.flagR;
      if (l) l.rotation.y = 0.5 + 0.28 * Math.sin(t * 1.5);
      if (r) r.rotation.y = -0.5 - 0.28 * Math.sin(t * 1.5 + 1.3);
    },
  },
  /*
    The Construction Site, coin shop (14 Dec 2026): the site office.
    The pen is the yard in front of a portable cabin, seen from the
    front and above: a long denim cabin of ribbed steel along the back,
    its pale roof ribbed across with a hatch in it, two hard hats and a
    flask left on the roof and a warning lamp on a short mast that
    breathes; in its front a window with the blind half down, a door
    with a pane in it, and a row of hard hats on pegs; a steel stair
    with an ochre handrail at one end and a crate of rolled plans with
    two cones at the other; and duckboards laid along the front of it.
    No lettering anywhere.
  */
  siteOffice: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      cabin: { color: p.bars, rough: 0.6 },
      roof: { color: '#aba695', rough: 0.7 },
      dark: { color: '#2b2e31', rough: 0.8 },
      glass: { color: '#a9d0e2', unlit: true },
      ochre: { color: '#b8862e', rough: 0.6 },
      teal: { color: '#2f8a86', rough: 0.6 },
      rust: { color: '#b85c2c', rough: 0.7 },
      steel: { color: '#98a1a9', rough: 0.35, metal: 0.5 },
      timber: { color: '#a8824e', rough: 0.85 },
      lamp: { color: '#e0a040', unlit: true },
    }),
    build(k) {
      platform(k);
      const WIDE = 4.5;
      const TALL = 0.96;
      const FRONT = -0.5;
      const DEEP = 0.44;
      const MID = FRONT - DEEP / 2;
      // A hard hat, crown up, its peak toward +z.
      const hat = (mat: string, x: number, y: number, z: number, r = 0.11, yaw = 0) => {
        k.put(mat, new THREE.SphereGeometry(r, 10, 5, 0, PI * 2, 0, PI / 2), [x, y + r * 0.1, z], [0, yaw, 0], [1, 0.86, 1.04]);
        k.cyl(mat, r * 1.12, r * 1.16, r * 0.12, 10, [x + Math.sin(yaw) * r * 0.12, y + r * 0.06, z + Math.cos(yaw) * r * 0.12]);
        k.box('roof', [r * 0.2, r * 0.1, r * 1.4], [x, y + r * 0.92, z], [0, yaw, 0]);
      };
      // The cabin: ribbed steel, a dark plinth under it.
      k.box('cabin', [WIDE, TALL, DEEP], [0, TALL / 2, MID]);
      k.box('dark', [WIDE + 0.02, 0.07, DEEP + 0.02], [0, 0.035, MID]);
      for (let i = 0; i <= 22; i++) {
        const x = -WIDE / 2 + 0.05 + (i / 22) * (WIDE - 0.1);
        k.box('cabin', [0.045, TALL - 0.14, 0.014], [x, TALL / 2 + 0.03, FRONT + 0.006]);
      }
      // The roof: a pale sheet a hand wider than the cabin, ribs across it, a gutter along the front.
      k.box('roof', [WIDE + 0.12, 0.05, DEEP + 0.14], [0, TALL + 0.025, MID]);
      for (let i = 0; i < 17; i++) k.box('steel', [0.022, 0.014, DEEP + 0.1], [-WIDE / 2 + 0.1 + (i / 16) * (WIDE - 0.2), TALL + 0.056, MID]);
      k.box('steel', [WIDE + 0.14, 0.03, 0.03], [0, TALL + 0.03, FRONT + 0.075]);
      // On the roof, seen from above: the hatch, two hard hats and a flask somebody left, the lamp on its mast.
      k.box('dark', [0.46, 0.03, 0.3], [-0.72, TALL + 0.07, MID]);
      k.box('steel', [0.4, 0.03, 0.24], [-0.72, TALL + 0.085, MID]);
      k.box('dark', [0.12, 0.02, 0.03], [-0.72, TALL + 0.105, MID + 0.07]);
      hat('ochre', 0.3, TALL + 0.062, MID + 0.02, 0.125, 0.5);
      hat('teal', 0.72, TALL + 0.062, MID - 0.03, 0.125, -0.7);
      k.cyl('rust', 0.038, 0.038, 0.2, 8, [-1.7, TALL + 0.1, MID], [0, 0.6, PI / 2]);
      k.cyl('roof', 0.04, 0.04, 0.05, 8, [-1.615, TALL + 0.1, MID - 0.058], [0, 0.6, PI / 2]);
      k.cyl('steel', 0.022, 0.026, 0.16, 6, [1.75, TALL + 0.13, MID]);
      k.cyl('dark', 0.075, 0.085, 0.04, 10, [1.75, TALL + 0.21, MID]);
      k.put('lamp', new THREE.SphereGeometry(0.07, 10, 6, 0, PI * 2, 0, PI / 2), [1.75, TALL + 0.23, MID]);
      // A vent, and the cable that brings the power in.
      k.box('dark', [0.2, 0.05, 0.2], [-1.25, TALL + 0.075, MID - 0.02]);
      k.tube('dark', [[1.2, TALL + 0.06, MID - 0.1], [1.4, TALL + 0.075, MID + 0.02], [1.75, TALL + 0.06, MID - 0.12], [2.2, TALL + 0.06, MID - 0.02]], 0.012, 10);
      // The front: a window with its blind half down, a door with a pane in it, hats on pegs between.
      const face = FRONT + 0.016;
      k.box('roof', [1.16, 0.46, 0.02], [-1.25, 0.6, face]);
      k.put('glass', new THREE.PlaneGeometry(1.06, 0.36), [-1.25, 0.6, face + 0.012]);
      k.box('roof', [1.06, 0.14, 0.012], [-1.25, 0.71, face + 0.014]);
      for (let i = 0; i < 3; i++) k.box('steel', [1.06, 0.012, 0.014], [-1.25, 0.66 + i * 0.045, face + 0.016]);
      k.box('roof', [0.02, 0.36, 0.014], [-1.25, 0.6, face + 0.016]);
      k.box('ochre', [0.52, 0.82, 0.02], [1.42, 0.45, face]);
      k.put('glass', new THREE.PlaneGeometry(0.26, 0.2), [1.42, 0.66, face + 0.012]);
      k.box('steel', [0.03, 0.09, 0.03], [1.23, 0.44, face + 0.016]);
      k.box('steel', [0.6, 0.025, 0.05], [1.42, 0.035, face + 0.02]);
      k.box('timber', [0.92, 0.04, 0.03], [0.1, 0.74, face]);
      hat('rust', -0.2, 0.6, face + 0.045, 0.1);
      hat('teal', 0.1, 0.6, face + 0.045, 0.1);
      hat('ochre', 0.4, 0.6, face + 0.045, 0.1);
      // The stair at one end: three treads of steel, an ochre handrail on the outside.
      for (let i = 0; i < 3; i++) k.box('steel', [0.36, 0.035, 0.2], [-2.36, 0.3 - i * 0.1, FRONT + 0.14 + i * 0.2]);
      k.box('dark', [0.03, 0.035, 0.66], [-2.2, 0.17, FRONT + 0.34], [0.46, 0, 0]);
      k.tube('ochre', [[-2.53, 0.02, FRONT + 0.66], [-2.53, 0.34, FRONT + 0.66], [-2.53, 0.66, FRONT + 0.06], [-2.53, 0.3, FRONT + 0.06]], 0.016, 8);
      // The other end: a crate of rolled plans, and two cones.
      k.box('timber', [0.34, 0.26, 0.34], [2.34, 0.13, FRONT + 0.22]);
      k.box('dark', [0.28, 0.01, 0.28], [2.34, 0.262, FRONT + 0.22]);
      [[-0.07, -0.06, 0.3], [0.06, -0.04, -0.2], [0.0, 0.07, 0.1], [-0.08, 0.06, -0.4]].forEach(([dx, dz, lean], i) => {
        k.cyl(i % 2 ? 'roof' : 'cabin', 0.04, 0.04, 0.34, 8, [2.34 + dx, 0.3, FRONT + 0.22 + dz], [lean * 0.4, 0, lean * 0.3]);
      });
      for (const [x, z] of [[2.3, 0.26], [2.42, 0.5]]) {
        k.box('dark', [0.15, 0.016, 0.15], [x, 0.008, z]);
        k.cyl('rust', 0.016, 0.058, 0.22, 8, [x, 0.126, z]);
        k.cyl('roof', 0.034, 0.043, 0.05, 8, [x, 0.14, z]);
      }
      // A boot scraper mat in front of the door, and a row of duckboards from the stair along the front of the cabin.
      k.box('dark', [0.5, 0.012, 0.2], [1.42, 0.006, FRONT + 0.14]);
      for (let i = 0; i < 9; i++) {
        if (i === 6) continue;
        k.box('timber', [0.4, 0.014, 0.16], [-1.9 + i * 0.46, 0.007, FRONT + 0.13]);
      }
    },
    tick(t, live) {
      // The lamp breathes: never off, never a flash.
      const lamp = live.mats.lamp as THREE.MeshBasicMaterial | undefined;
      const b = 0.62 + 0.38 * Math.sin(t * 2.1 + 2.4);
      if (lamp) lamp.color.setRGB(0.62 + 0.38 * b, 0.4 + 0.3 * b, 0.12 + 0.1 * b);
    },
  },

  /*
    The Sunken Galleon, Season 9 of the pass, Reef & Deep: the ship's
    brig. A back wall of barnacled planks with a round porthole lit from
    outside, iron bars down both sides and across the top of the sides,
    and a lantern hanging at the front corner, swinging in a bubble of
    light.
  */
  brigCell: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      plank: { color: '#5b4a38', rough: 0.9 },
      dark: { color: '#3c3026', rough: 0.9 },
      iron: { color: p.bars, rough: 0.5, metal: 0.5 },
      crust: { color: '#cfd2c4', rough: 0.95 },
      weed: { color: '#3f8a5e', rough: 0.8 },
      glass: { color: '#bfeee8', unlit: true },
      lamp: { color: '#ffd987', unlit: true },
    }),
    build(k) {
      platform(k);
      // The back wall of planks, a course of crust along the foot.
      k.box('plank', [4.9, 1.1, 0.2], [0, 0.55, -0.78]);
      for (const y of [0.22, 0.5, 0.78]) k.box('dark', [4.9, 0.03, 0.22], [0, y, -0.78]);
      for (const x of span(-2.2, 2.2, 7)) k.ball('crust', 0.07, [x, 0.06, -0.66], [1.2, 0.6, 0.7], 6);
      for (const x of span(-2.1, 2.1, 5)) k.ball('crust', 0.05, [x, 1.02, -0.67], [1, 0.7, 0.7], 6);
      // A round porthole, brass ring and lit glass.
      k.cyl('iron', 0.27, 0.27, 0.06, 14, [0, 0.62, -0.66], [PI / 2, 0, 0]);
      k.cyl('glass', 0.2, 0.2, 0.07, 14, [0, 0.62, -0.65], [PI / 2, 0, 0]);
      // Weed hanging from the top of the wall.
      for (const x of span(-2.0, 2.0, 4)) k.cone('weed', 0.06, 0.34, 5, [x + 0.12, 0.92, -0.66], [PI, 0, 0.1]);
      // Iron bars down both sides, and a rail along their tops.
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.3, 4)) k.cyl('iron', 0.025, 0.025, 1.0, 6, [s * 2.3, 0.5, z]);
        k.box('iron', [0.07, 0.06, 1.0], [s * 2.3, 1.0, -0.15]);
        k.box('iron', [0.07, 0.05, 1.0], [s * 2.3, 0.12, -0.15]);
      }
      // The lantern at the front corner, swinging.
      k.cyl('iron', 0.008, 0.008, 0.18, 4, [-2.3, 1.1, 0.35]);
      k.in('lantern', [-2.3, 1.0, 0.35]);
      k.cyl('lamp', 0.07, 0.07, 0.14, 8, [0, -0.1, 0]);
      k.cyl('iron', 0.09, 0.09, 0.02, 8, [0, -0.19, 0]);
      k.cone('iron', 0.09, 0.07, 8, [0, 0.0, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.lantern;
      if (l) l.rotation.z = 0.1 * Math.sin(t * 1.2);
    },
  },

  /*
    The Kelp Forest, Season 9 of the pass, Reef & Deep: a fisher's net
    pen. Two tall driftwood posts at the back corners, a net hung across
    the back and down both sides, round glass floats along the top rope
    and a lantern fish hanging at the front corner, swinging.
  */
  netPen: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      wood: { color: p.bars, rough: 0.9 },
      rope: { color: '#c9b078', rough: 0.9 },
      float: { color: '#8fe0d0', unlit: true },
      weed: { color: '#4f8f3a', rough: 0.85 },
      fish: { color: '#ffb25a', unlit: true },
    }),
    build(k) {
      platform(k);
      // Driftwood posts, the back pair taller.
      for (const s of [-1, 1]) {
        k.cyl('wood', 0.07, 0.09, 1.35, 7, [s * 2.3, 0.675, -0.78]);
        k.cyl('wood', 0.06, 0.08, 1.0, 7, [s * 2.3, 0.5, 0.4]);
      }
      // The net across the back: ropes up and across.
      for (const x of span(-2.15, 2.15, 14)) k.cyl('rope', 0.012, 0.012, 1.1, 4, [x, 0.55, -0.78]);
      for (const y of [0.25, 0.5, 0.75, 1.0]) k.cyl('rope', 0.012, 0.012, 4.6, 4, [0, y, -0.78], [0, 0, PI / 2]);
      // Down both sides.
      for (const s of [-1, 1]) {
        for (const z of span(-0.7, 0.3, 4)) k.cyl('rope', 0.012, 0.012, 0.9, 4, [s * 2.3, 0.5, z]);
        for (const y of [0.3, 0.6, 0.9]) k.cyl('rope', 0.012, 0.012, 1.1, 4, [s * 2.3, y, -0.2], [PI / 2, 0, 0]);
      }
      // Glass floats along the top rope.
      for (const x of span(-2.0, 2.0, 7)) k.ball('float', 0.09, [x, 1.15, -0.78], [1, 1, 1], 8);
      k.cyl('rope', 0.02, 0.02, 4.6, 4, [0, 1.12, -0.78], [0, 0, PI / 2]);
      // Weed caught in the net.
      for (const x of span(-1.6, 1.6, 3)) k.cone('weed', 0.07, 0.4, 5, [x + 0.15, 0.3, -0.7], [PI, 0, 0.1]);
      // The lantern fish at the front corner.
      k.cyl('rope', 0.008, 0.008, 0.2, 4, [2.3, 1.05, 0.4]);
      k.in('fish', [2.3, 0.9, 0.4]);
      k.ball('fish', 0.09, [0, 0, 0], [1.5, 1, 0.8], 8);
      k.cone('fish', 0.06, 0.1, 4, [-0.15, 0, 0], [0, 0, PI / 2], [1, 1, 0.3]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.fish;
      if (l) l.rotation.z = 0.12 * Math.sin(t * 1.1);
    },
  },

  /*
    The Clock Tower, Season 10 of the pass, Tick & Doodle: a brass cage.
    Brass bars across the back and down both sides, a round clock face
    on the back wall, and a pendulum swinging at the front corner.
  */
  clockCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      brass: { color: p.bars, rough: 0.4, metal: 0.6 },
      oak: { color: '#6a4a2a', rough: 0.85 },
      face: { color: '#efe6cf', rough: 0.7 },
      ink: { color: '#3a2a1c', rough: 0.8 },
      bob: { color: '#d8b060', rough: 0.35, metal: 0.6 },
    }),
    build(k) {
      platform(k);
      // The back wall of oak with the clock face on it.
      k.box('oak', [4.9, 1.1, 0.2], [0, 0.55, -0.78]);
      k.cyl('brass', 0.42, 0.42, 0.06, 20, [0, 0.62, -0.66], [PI / 2, 0, 0]);
      k.cyl('face', 0.36, 0.36, 0.07, 20, [0, 0.62, -0.65], [PI / 2, 0, 0]);
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * PI * 2;
        k.box('ink', [0.03, 0.06, 0.02], [Math.sin(a) * 0.3, 0.62 + Math.cos(a) * 0.3, -0.6], [0, 0, -a]);
      }
      k.box('ink', [0.03, 0.22, 0.02], [0.08, 0.7, -0.59], [0, 0, -0.6]);
      k.box('ink', [0.03, 0.28, 0.02], [-0.05, 0.74, -0.58], [0, 0, 0.3]);
      // Brass bars across the front of the back wall and down both sides.
      for (const x of span(-2.2, 2.2, 12)) k.cyl('brass', 0.02, 0.02, 1.0, 6, [x, 0.5, -0.5]);
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.3, 4)) k.cyl('brass', 0.025, 0.025, 1.0, 6, [s * 2.3, 0.5, z]);
        k.box('brass', [0.07, 0.06, 1.0], [s * 2.3, 1.0, -0.15]);
        k.box('brass', [0.07, 0.05, 1.0], [s * 2.3, 0.12, -0.15]);
      }
      k.box('brass', [4.6, 0.06, 0.07], [0, 1.0, -0.5]);
      // The pendulum at the front corner, swinging.
      k.cyl('brass', 0.008, 0.008, 0.2, 4, [-2.3, 1.1, 0.35]);
      k.in('pend', [-2.3, 1.0, 0.35]);
      k.cyl('brass', 0.012, 0.012, 0.4, 5, [0, -0.2, 0]);
      k.cyl('bob', 0.09, 0.09, 0.03, 12, [0, -0.42, 0], [PI / 2, 0, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.pend;
      if (l) l.rotation.z = 0.35 * Math.sin(t * 2.2);
    },
  },

  /*
    Crayon Valley, Season 10 of the pass, Tick & Doodle: a pencil
    fence. Tall coloured pencils stand side by side across the back and
    down both sides, points up, and a paper star on a string swings at
    the front corner.
  */
  pencilCup: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      y: { color: '#f2d64a', rough: 0.7 },
      r: { color: '#e0524a', rough: 0.7 },
      b: { color: '#4a8ad8', rough: 0.7 },
      g: { color: '#58b858', rough: 0.7 },
      wood: { color: '#e8c48a', rough: 0.8 },
      lead: { color: '#3a3a44', rough: 0.7 },
      star: { color: '#ffe066', unlit: true },
      string: { color: '#c8c0a8', rough: 0.8 },
    }),
    build(k) {
      platform(k);
      const kinds = ['y', 'r', 'b', 'g'];
      // The back row of pencils, each with a sharpened tip.
      span(-2.2, 2.2, 15).forEach((x, i) => {
        const m = kinds[i % 4];
        k.cyl(m, 0.1, 0.1, 1.0, 6, [x, 0.5, -0.78]);
        k.cone('wood', 0.1, 0.18, 6, [x, 1.09, -0.78]);
        k.cone('lead', 0.03, 0.06, 6, [x, 1.21, -0.78]);
      });
      // Down both sides, a shorter row.
      for (const s of [-1, 1]) {
        span(-0.6, 0.3, 4).forEach((z, i) => {
          const m = kinds[(i + (s > 0 ? 2 : 0)) % 4];
          k.cyl(m, 0.08, 0.08, 0.9, 6, [s * 2.3, 0.45, z]);
          k.cone('wood', 0.08, 0.14, 6, [s * 2.3, 0.97, z]);
        });
      }
      // A paper star on a string at the front corner, swinging.
      k.cyl('string', 0.008, 0.008, 0.2, 4, [-2.3, 1.1, 0.35]);
      k.in('star', [-2.3, 1.0, 0.35]);
      k.cone('star', 0.12, 0.2, 5, [0, -0.1, 0], [PI, 0, 0]);
      k.cone('star', 0.12, 0.2, 5, [0, -0.1, 0], [0, 0, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.star;
      if (l) l.rotation.z = 0.14 * Math.sin(t * 1.3);
    },
  },

  /*
    The Pumpkin Patch, Season 11 of the pass, Harvest & Haunt: a corn
    crib. Wooden slats across the back and down both sides, ears of corn
    hung in rows behind them, and a lit jack-o'-lantern swinging at the
    front corner.
  */
  cornCrib: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      slat: { color: '#9a6a3a', rough: 0.9 },
      dark: { color: '#5a3a1e', rough: 0.9 },
      corn: { color: '#e0bc4a', rough: 0.7 },
      husk: { color: '#8aa04a', rough: 0.8 },
      face: { color: '#ffb84a', unlit: true },
      pump: { color: '#e8872a', rough: 0.7 },
      stem: { color: '#5a7a3a', rough: 0.8 },
    }),
    build(k) {
      platform(k);
      // The back wall: boards with gaps, and ears of corn behind.
      for (const x of span(-2.15, 2.15, 6)) k.box('corn', [0.1, 0.3, 0.1], [x + 0.18, 0.5, -0.82]);
      for (const x of span(-2.15, 2.15, 6)) k.cone('husk', 0.06, 0.12, 6, [x + 0.18, 0.34, -0.82], [PI, 0, 0]);
      for (const y of [0.15, 0.4, 0.65, 0.9]) k.box('slat', [4.9, 0.1, 0.12], [0, y, -0.7]);
      for (const x of span(-2.3, 2.3, 5)) k.box('dark', [0.1, 1.1, 0.14], [x, 0.55, -0.7]);
      // Slats down both sides.
      for (const s of [-1, 1]) {
        for (const y of [0.18, 0.45, 0.72, 0.98]) k.box('slat', [0.1, 0.09, 1.0], [s * 2.3, y, -0.15]);
        for (const z of span(-0.6, 0.3, 3)) k.box('dark', [0.1, 1.1, 0.1], [s * 2.3, 0.55, z]);
      }
      // The jack-o'-lantern at the front corner, swinging.
      k.cyl('stem', 0.008, 0.008, 0.2, 4, [-2.3, 1.1, 0.35]);
      k.in('jack', [-2.3, 1.0, 0.35]);
      k.ball('pump', 0.15, [0, -0.12, 0], [1, 0.85, 1], 10);
      k.cyl('stem', 0.025, 0.03, 0.06, 5, [0, 0.0, 0]);
      k.ball('face', 0.03, [-0.05, -0.1, 0.13], [1, 1, 0.5], 6);
      k.ball('face', 0.03, [0.05, -0.1, 0.13], [1, 1, 0.5], 6);
      k.box('face', [0.1, 0.025, 0.02], [0, -0.17, 0.14]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.jack;
      if (l) l.rotation.z = 0.12 * Math.sin(t * 1.2);
    },
  },

  /*
    The Haunted Manor, Season 11 of the pass, Harvest & Haunt: a
    wrought-iron gate. Spiked bars across the back and down both sides,
    a rail along the top, a little bat sitting on the middle of the
    rail, and a candle lantern swinging at the front corner.
  */
  manorGate: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      iron: { color: p.bars, rough: 0.5, metal: 0.4 },
      stone: { color: '#6a5a82', rough: 0.9 },
      bat: { color: '#8a5ac0', rough: 0.7 },
      eye: { color: '#ffe066', unlit: true },
      glass: { color: '#ffcf70', unlit: true },
    }),
    build(k) {
      platform(k);
      // A low stone wall behind, and iron bars standing on it.
      k.box('stone', [4.9, 0.4, 0.2], [0, 0.2, -0.78]);
      for (const x of span(-2.2, 2.2, 13)) {
        k.cyl('iron', 0.025, 0.025, 0.9, 6, [x, 0.85, -0.78]);
        k.cone('iron', 0.04, 0.12, 4, [x, 1.36, -0.78]);
      }
      k.box('iron', [4.7, 0.06, 0.07], [0, 1.0, -0.78]);
      k.box('iron', [4.7, 0.05, 0.07], [0, 0.5, -0.78]);
      // Down both sides.
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.3, 4)) k.cyl('iron', 0.025, 0.025, 1.0, 6, [s * 2.3, 0.5, z]);
        k.box('iron', [0.07, 0.06, 1.0], [s * 2.3, 1.0, -0.15]);
        k.box('iron', [0.07, 0.05, 1.0], [s * 2.3, 0.12, -0.15]);
      }
      // A little bat on the top rail.
      k.ball('bat', 0.09, [0, 1.12, -0.78], [1, 0.9, 1], 8);
      k.ball('bat', 0.16, [0.17, 1.14, -0.78], [1, 0.15, 0.6], 8);
      k.ball('bat', 0.16, [-0.17, 1.14, -0.78], [1, 0.15, 0.6], 8);
      k.ball('eye', 0.02, [0.03, 1.15, -0.7], [1, 1, 1], 5);
      k.ball('eye', 0.02, [-0.03, 1.15, -0.7], [1, 1, 1], 5);
      // The lantern at the front corner, swinging.
      k.cyl('iron', 0.008, 0.008, 0.18, 4, [-2.3, 1.1, 0.35]);
      k.in('lantern', [-2.3, 1.0, 0.35]);
      k.cyl('glass', 0.07, 0.07, 0.14, 8, [0, -0.1, 0]);
      k.cyl('iron', 0.09, 0.09, 0.02, 8, [0, -0.19, 0]);
      k.cone('iron', 0.09, 0.07, 8, [0, 0.0, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.lantern;
      if (l) l.rotation.z = 0.1 * Math.sin(t * 1.2);
    },
  },

  /*
    The Gold Mine, Season 12 of the pass, Frontier & Fortune: a timber
    stockade. Upright logs side by side across the back with a cross
    beam, a shorter run down each side, a pickaxe leaning on the front
    corner post and a lantern swinging beside it.
  */
  mineCell: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      log: { color: '#7a5a36', rough: 0.95 },
      logDeep: { color: '#5a4026', rough: 0.95 },
      rock: { color: '#4a3c30', rough: 0.95 },
      iron: { color: '#6a6a74', rough: 0.5, metal: 0.4 },
      glass: { color: '#ffd070', unlit: true },
    }),
    build(k) {
      platform(k);
      k.box('rock', [4.9, 1.1, 0.2], [0, 0.55, -0.9]);
      span(-2.2, 2.2, 13).forEach((x, i) => {
        const h = 1.0 + (i % 3) * 0.08;
        k.cyl(i % 2 ? 'log' : 'logDeep', 0.1, 0.11, h, 7, [x, h / 2, -0.76]);
      });
      k.box('logDeep', [4.8, 0.09, 0.1], [0, 0.55, -0.66]);
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.3, 4)) k.cyl('log', 0.09, 0.1, 0.9, 7, [s * 2.3, 0.45, z]);
        k.box('logDeep', [0.09, 0.09, 1.0], [s * 2.3, 0.55, -0.15]);
      }
      // A pickaxe leaning on the front post.
      k.cyl('log', 0.018, 0.018, 0.7, 5, [2.3, 0.4, 0.5], [0, 0, 0.25]);
      k.box('iron', [0.3, 0.04, 0.04], [2.37, 0.76, 0.5], [0, 0, 0.25]);
      // The lantern, swinging.
      k.cyl('iron', 0.008, 0.008, 0.18, 4, [-2.3, 1.1, 0.35]);
      k.in('lantern', [-2.3, 1.0, 0.35]);
      k.cyl('glass', 0.07, 0.07, 0.14, 8, [0, -0.1, 0]);
      k.cyl('iron', 0.09, 0.09, 0.02, 8, [0, -0.19, 0]);
      k.cone('iron', 0.09, 0.07, 8, [0, 0.0, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.lantern;
      if (l) l.rotation.z = 0.1 * Math.sin(t * 1.2);
    },
  },

  /*
    Frontier Town, Season 12 of the pass, Frontier & Fortune: a
    sheriff's jail. Iron bars across the back and down both sides, a
    plank wall behind with a silver star on it, and a lantern swinging
    at the front corner.
  */
  sheriffCell: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      plank: { color: '#a07848', rough: 0.9 },
      dark: { color: '#6a4a2a', rough: 0.9 },
      iron: { color: p.bars, rough: 0.5, metal: 0.5 },
      star: { color: '#d8dce0', rough: 0.3, metal: 0.7 },
      glass: { color: '#ffd070', unlit: true },
    }),
    build(k) {
      platform(k);
      k.box('plank', [4.9, 1.1, 0.2], [0, 0.55, -0.82]);
      for (const y of [0.2, 0.45, 0.7, 0.95]) k.box('dark', [4.9, 0.03, 0.22], [0, y, -0.82]);
      // The silver star on the wall: a disc and five points.
      k.cyl('star', 0.12, 0.12, 0.04, 14, [0, 0.62, -0.7], [PI / 2, 0, 0]);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2;
        k.cone('star', 0.07, 0.2, 4, [Math.sin(a) * 0.17, 0.62 + Math.cos(a) * 0.17, -0.7], [0, 0, -a]);
      }
      // Iron bars across the front of the wall and down both sides.
      for (const x of span(-2.2, 2.2, 13)) k.cyl('iron', 0.022, 0.022, 1.0, 6, [x, 0.5, -0.55]);
      k.box('iron', [4.6, 0.06, 0.07], [0, 1.0, -0.55]);
      k.box('iron', [4.6, 0.05, 0.07], [0, 0.12, -0.55]);
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.3, 4)) k.cyl('iron', 0.025, 0.025, 1.0, 6, [s * 2.3, 0.5, z]);
        k.box('iron', [0.07, 0.06, 1.0], [s * 2.3, 1.0, -0.15]);
        k.box('iron', [0.07, 0.05, 1.0], [s * 2.3, 0.12, -0.15]);
      }
      // The lantern, swinging.
      k.cyl('iron', 0.008, 0.008, 0.18, 4, [-2.3, 1.1, 0.35]);
      k.in('lantern', [-2.3, 1.0, 0.35]);
      k.cyl('glass', 0.07, 0.07, 0.14, 8, [0, -0.1, 0]);
      k.cyl('iron', 0.09, 0.09, 0.02, 8, [0, -0.19, 0]);
      k.cone('iron', 0.09, 0.07, 8, [0, 0.0, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.lantern;
      if (l) l.rotation.z = 0.1 * Math.sin(t * 1.2);
    },
  },

  /*
    The Fireside Lodge, Season 13 of the pass, Fireside & Flurry: a gate
    of turned wooden spindles. A log wall behind, a row of spindles
    side by side across the back with a top rail, a shorter run down
    each side, and a woolly stocking swinging at the front corner.
  */
  spindleGate: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.95 },
      wood: { color: '#d8b27a', rough: 0.8 },
      woodDeep: { color: '#8a5a34', rough: 0.9 },
      log: { color: '#6a4326', rough: 0.95 },
      wool: { color: '#b04a3a', rough: 1 },
      cream: { color: '#e8dcc8', rough: 1 },
    }),
    build(k) {
      platform(k);
      k.box('log', [4.9, 1.1, 0.2], [0, 0.55, -0.9]);
      span(-2.2, 2.2, 14).forEach((x, i) => {
        k.cyl(i % 2 ? 'wood' : 'woodDeep', 0.06, 0.06, 0.95, 8, [x, 0.5, -0.76]);
        k.ball('wood', 0.07, [x, 1.0, -0.76]);
      });
      k.box('woodDeep', [4.8, 0.09, 0.1], [0, 1.04, -0.66]);
      k.box('woodDeep', [4.8, 0.09, 0.1], [0, 0.12, -0.66]);
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.3, 4)) k.cyl('wood', 0.055, 0.055, 0.85, 8, [s * 2.3, 0.45, z]);
        k.box('woodDeep', [0.09, 0.09, 1.0], [s * 2.3, 0.95, -0.15]);
      }
      // A woolly stocking, swinging at the front corner.
      k.cyl('wood', 0.008, 0.008, 0.18, 4, [-2.3, 1.1, 0.35]);
      k.in('stocking', [-2.3, 1.0, 0.35]);
      k.box('wool', [0.1, 0.18, 0.07], [0, -0.1, 0]);
      k.box('wool', [0.17, 0.07, 0.07], [0.04, -0.2, 0]);
      k.box('cream', [0.11, 0.04, 0.08], [0, 0.0, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.stocking;
      if (l) l.rotation.z = 0.12 * Math.sin(t * 1.2);
    },
  },

  /*
    The Ski Slope, Season 13 of the pass, Fireside & Flurry: a cage
    made of skis. Upright skis in bright colours side by side across the
    back, a rail along the top, a shorter run down each side and a
    pennant fluttering at the front corner.
  */
  skiRackCage: {
    looks: (p) => ({
      platform: { color: p.platform, rough: 0.9 },
      skiA: { color: '#3a8ad8', rough: 0.45 },
      skiB: { color: '#d84a3a', rough: 0.45 },
      skiC: { color: '#f0a030', rough: 0.45 },
      rail: { color: '#8a8a92', rough: 0.4, metal: 0.4 },
      snow: { color: '#f4f8ff', rough: 0.8 },
      flag: { color: '#d84a3a', rough: 0.8 },
    }),
    build(k) {
      platform(k);
      k.box('snow', [4.9, 1.0, 0.2], [0, 0.5, -0.9]);
      span(-2.2, 2.2, 14).forEach((x, i) => {
        const m = ['skiA', 'skiB', 'skiC'][i % 3];
        k.box(m, [0.1, 1.05 + (i % 2) * 0.05, 0.03], [x, 0.55, -0.76]);
      });
      k.box('rail', [4.8, 0.07, 0.07], [0, 1.1, -0.7]);
      k.box('rail', [4.8, 0.07, 0.07], [0, 0.2, -0.7]);
      for (const s of [-1, 1]) {
        for (const z of span(-0.6, 0.3, 4)) k.box(['skiA', 'skiB'][z > -0.2 ? 0 : 1], [0.03, 0.85, 0.1], [s * 2.3, 0.45, z]);
        k.box('rail', [0.07, 0.07, 1.0], [s * 2.3, 0.95, -0.15]);
      }
      // A pennant on a pole, fluttering at the front corner.
      k.cyl('rail', 0.012, 0.012, 0.5, 5, [2.3, 1.2, 0.45]);
      k.in('pennant', [2.3, 1.38, 0.45]);
      k.box('flag', [0.2, 0.1, 0.01], [0.1, 0, 0]);
      k.in('base');
    },
    tick(t, live) {
      const l = live.layers.pennant;
      if (l) l.rotation.y = 0.35 * Math.sin(t * 2.4);
    },
  },
};

/* ── the component ────────────────────────────────────────────────── */

/**
 * A jail's solids, merged, in pen-local space (see the top of this file),
 * each part with the pivot and rotation it is drawn at. The component
 * draws exactly this; the test suite measures it — that nothing stands
 * where a figure stands or rises into the HUD.
 */
export function buildJail(kind: JailKind): BakedLayer[] {
  const kit = new Kit();
  DESIGNS[kind].build(kit);
  return bake(kit);
}

/** Where pen-local (0, 0, 0) is in the world. */
export const JAIL_ORIGIN = { y: FLOOR, z: PEN_Z } as const;

/**
 * The jail for one board, at the shared pen position behind the far wall.
 *
 * `platform` and `bars` are the board's own jail colours (themeData's
 * `jail` field, or the bespoke arena's palette); each design decides what
 * they paint, so a theme repainted in themeData repaints its jail too.
 */
export function Jail({ kind, platform: platformColor, bars }: { kind: JailKind } & Paint) {
  const design = DESIGNS[kind];
  const baked = useMemo(() => buildJail(kind), [kind]);
  const mats = useMemo(() => {
    const out: Record<string, THREE.Material> = {};
    for (const [name, look] of Object.entries(design.looks({ platform: platformColor, bars }))) out[name] = makeMaterial(look);
    return out;
  }, [design, platformColor, bars]);

  useEffect(() => () => baked.forEach((l) => l.meshes.forEach((m) => m.geometry.dispose())), [baked]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  const live = useRef<Live>({ mats, layers: {} });
  live.current.mats = mats;
  // Hung on ONE mesh, the platform, which is always in view: three.js
  // calls it once per drawn frame, just before drawing that mesh.
  const tick = useMemo(() => {
    const run = design.tick;
    return run ? () => run(seconds(), live.current) : null;
  }, [design]);

  return (
    <group position={[0, FLOOR, PEN_Z]}>
      {baked.map((layer) => (
        <group
          key={layer.name}
          position={layer.pivot}
          rotation={layer.rotation}
          ref={(g) => {
            live.current.layers[layer.name] = g ?? undefined;
          }}
        >
          {layer.meshes.map((m, i) => (
            <mesh
              key={`${m.mat}-${i}`}
              geometry={m.geometry}
              material={mats[m.mat]}
              ref={
                tick && layer.name === 'base' && m.mat === 'platform'
                  ? (mesh: THREE.Mesh | null) => {
                      if (mesh) mesh.onBeforeRender = tick;
                    }
                  : undefined
              }
            />
          ))}
        </group>
      ))}
    </group>
  );
}
