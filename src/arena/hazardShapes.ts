import * as THREE from 'three';
import { MOAT, MOUND } from '../game/obstacles';
import type { MoundKind, ObstacleLook, PitKind } from './obstacleLooks';
import { createPitMaterial, PitMode } from './pitShader';
import { KOI_LENGTH, koiBodyGeometry, koiTailGeometry } from './lotusPlace';
import { fuse } from './fairKit';
import { createPoolWaterMaterial, TUB_WATER } from './swimmingpoolWater';

/**
 * The two traps, drawn as each board's own hazard.
 *
 * Request, 18 Oct 2026: "make sure each trap matches its board name"
 * (docs/board-redesign.md). Until then every bump was the same plain
 * sphere and every pit the same flat square, only recoloured, so the
 * Volcano Rim's lava was an orange tile and the Moon Base's boulder a
 * grey ball.
 *
 * THE PHYSICS DOES NOT CHANGE, and these shapes are built to respect it:
 *
 * - The bump is a cannon sphere of radius MOUND.radius whose centre is
 *   MOUND.buried below the floor. Every piece a die could touch is pushed
 *   down until it sits INSIDE that sphere (`dropToFit` below), so nothing
 *   drawn sticks out where the physics has nothing. Only `crown` pieces
 *   are exempt: ones near the middle of the top, or high above it (a
 *   flag), where a die skidding off the dome never gets.
 * - The pit is a MOAT.size square hole. Its inside is one shader
 *   (pitShader.ts) lying exactly over the hole, and everything else here
 *   sits AROUND it. Nothing hangs over the opening below 0.3, except
 *   `float` pieces lying flat on a pond's surface.
 *
 * tests/hazards.test.ts builds every one of the forty and checks both
 * rules against the real vertices.
 *
 * React Native has no canvas, so there are no painted textures here:
 * pattern comes from per-face colours, from instancing, and from the pit
 * shader. Everything built is listed, and `dispose()` frees all of it.
 */

export interface BuiltHazard {
  group: THREE.Group;
  /** Shader materials that want the shared clock (see water.tsx LIVE). */
  live: THREE.ShaderMaterial[];
  dispose(): void;
}

/** What a piece is allowed to do, read by the tests. */
export interface PieceFlags {
  /** Above the dome's top, near its middle: decoration dice never reach. */
  crown?: boolean;
  /** Lies flat on a pond's surface, over the opening. */
  float?: boolean;
  /** The pit's own surface or shaft, exactly over the hole. */
  surface?: boolean;
}

const R = MOUND.radius;
const C = -MOUND.buried;
/** Just inside the physics sphere, so a fitted piece never pokes out. */
const FIT_R = R * 0.997;
/** Polar angle at which the sphere meets the floor. */
const THETA_FLOOR = Math.acos(-C / R);
/** Radius of the bump where it meets the floor. */
export const MOUND_FOOT = Math.sqrt(R * R - C * C);
/** Height of the bump's top. */
export const MOUND_TOP = R + C;
/** Half the side of the pit's square hole. */
const H = MOAT.size / 2;

/** Height of the dome's surface at horizontal distance r from its middle. */
export function domeHeight(r: number): number {
  return Math.sqrt(Math.max(R * R - r * r, 0)) + C;
}

/** Deterministic random numbers, so a board looks the same every round. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * How far a piece must drop to sit inside the physics sphere, given its
 * vertices already placed in the trap's own space. Exact rather than
 * iterated: lowering a piece leaves each vertex's distance from the
 * axis unchanged, so each vertex has one height it must get under.
 */
function dropToFit(points: THREE.Vector3[]): number {
  let drop = 0;
  for (const v of points) {
    if (v.y <= 0) continue;
    const rr = v.x * v.x + v.z * v.z;
    const ceiling = rr < FIT_R * FIT_R ? Math.sqrt(FIT_R * FIT_R - rr) + C : 0;
    drop = Math.max(drop, v.y - Math.max(ceiling, 0));
  }
  return drop;
}

function verticesOf(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.Vector3[] {
  const pos = geo.getAttribute('position');
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(matrix));
  }
  return out;
}

/** Give every triangle one flat colour, chosen from its centre and normal. */
function paintFaces(
  geo: THREE.BufferGeometry,
  pick: (centre: THREE.Vector3, normal: THREE.Vector3) => THREE.Color,
): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  if (flat !== geo) geo.dispose();
  flat.computeVertexNormals();
  const pos = flat.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    centre.copy(a).add(b).add(c).divideScalar(3);
    normal.copy(c).sub(b).cross(a.clone().sub(b)).normalize();
    const col = pick(centre, normal);
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = col.r;
      colors[(i + k) * 3 + 1] = col.g;
      colors[(i + k) * 3 + 2] = col.b;
    }
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

/** Colour every vertex (smooth blends rather than flat facets). */
function paintVertices(
  geo: THREE.BufferGeometry,
  pick: (p: THREE.Vector3) => THREE.Color,
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const col = pick(p.fromBufferAttribute(pos, i));
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
}

/** Normals pointing straight out from the middle, for soft round shading. */
function smoothNormals(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position');
  const normals = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    normals[i * 3] = v.x;
    normals[i * 3 + 1] = v.y;
    normals[i * 3 + 2] = v.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
}

/**
 * A rock: a polyhedron inscribed in the physics sphere, with its corners
 * pulled inward by a stable random amount. Inscribed means it can never
 * poke outside the sphere; the pulled corners are what make it a rock
 * rather than a ball. Corners shared by several faces move together
 * (keyed by position), so the surface does not tear.
 */
function rockGeometry(seed: number, detail: number, jitter: (r: () => number) => number) {
  const geo = new THREE.IcosahedronGeometry(FIT_R, detail);
  const pos = geo.getAttribute('position');
  const rand = rng(seed);
  const moved = new Map<string, number>();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = moved.get(key);
    if (k === undefined) {
      k = 1 - jitter(rand);
      moved.set(key, k);
    }
    v.multiplyScalar(k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A turned shape (gumdrop, haystack, mushroom cap), kept inside the dome. */
function latheInDome(profile: [number, number][], segments: number, inset = 1) {
  const fit = FIT_R * inset;
  const pts = profile.map(([r, y]) => {
    const limit = Math.sqrt(Math.max(fit * fit - (y - C) * (y - C), 0));
    return new THREE.Vector2(Math.min(r, limit), y);
  });
  // Open at the bottom on purpose: a closing disc on the floor shares its
  // rim vertex with the sides, and the averaged normal there shades the
  // whole foot of the shape as a dark outline.
  return new THREE.LatheGeometry(pts, segments);
}

/**
 * The visible dome itself, from `fromAngle` (0 = the top) down to the
 * floor. `inset` shrinks it about the sphere's centre, leaving a skin
 * for leaves, coins or sugar to sit in: anything scattered on a dome the
 * full size of the physics sphere has to be pushed inside it, which
 * buries it in the dome and hides it.
 */
function domeGeometry(widthSegments = 28, heightSegments = 10, fromAngle = 0, inset = 1) {
  return new THREE.SphereGeometry(
    FIT_R * inset,
    widthSegments,
    heightSegments,
    0,
    Math.PI * 2,
    fromAngle,
    THETA_FLOOR + 0.03 - fromAngle,
  );
}

/** A point on the dome's surface and the way it faces. */
function onDome(r: number, angle: number) {
  const y = domeHeight(r);
  const p = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
  const n = new THREE.Vector3(p.x, p.y - C, p.z).normalize();
  return { p, n };
}

interface Item {
  position: THREE.Vector3;
  /** Which way the item's own +Y points. */
  up?: THREE.Vector3;
  spin?: number;
  scale?: THREE.Vector3 | number;
  color?: THREE.Color | string;
}

const col = (hex: string) => new THREE.Color(hex);
const mixed = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

/** Collects what a trap is made of, so all of it can be freed. */
class Kit {
  group = new THREE.Group();
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  live: THREE.ShaderMaterial[] = [];

  constructor(private readonly mound: boolean) {}

  geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  std(
    color: string,
    o: {
      rough?: number;
      metal?: number;
      emissive?: string;
      glow?: number;
      flat?: boolean;
      painted?: boolean;
      opacity?: number;
      side?: THREE.Side;
    } = {},
  ) {
    const m = new THREE.MeshStandardMaterial({
      color: o.painted ? '#ffffff' : color,
      roughness: o.rough ?? 0.85,
      metalness: o.metal ?? 0,
      flatShading: o.flat ?? false,
      vertexColors: o.painted ?? false,
      side: o.side ?? THREE.FrontSide,
    });
    if (o.emissive) {
      m.emissive = new THREE.Color(o.emissive);
      m.emissiveIntensity = o.glow ?? 1;
    }
    if (o.opacity !== undefined && o.opacity < 1) {
      m.transparent = true;
      m.opacity = o.opacity;
      m.depthWrite = false;
    }
    this.mats.push(m);
    return m;
  }

  /** Unlit: for things that give off light (lamps, flames, glow). */
  basic(color: string, o: { opacity?: number; additive?: boolean; side?: THREE.Side } = {}) {
    const m = new THREE.MeshBasicMaterial({ color, side: o.side ?? THREE.FrontSide });
    if (o.opacity !== undefined || o.additive) {
      m.transparent = true;
      m.opacity = o.opacity ?? 1;
      m.depthWrite = false;
    }
    if (o.additive) m.blending = THREE.AdditiveBlending;
    this.mats.push(m);
    return m;
  }

  shader(m: THREE.ShaderMaterial, live = true) {
    this.mats.push(m);
    if (live) this.live.push(m);
    return m;
  }

  mesh(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    at: [number, number, number] = [0, 0, 0],
    o: { rot?: [number, number, number]; scale?: [number, number, number] | number; flags?: PieceFlags } = {},
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo(geo), mat);
    mesh.position.set(...at);
    if (o.rot) mesh.rotation.set(...o.rot);
    if (o.scale !== undefined) {
      if (typeof o.scale === 'number') mesh.scale.setScalar(o.scale);
      else mesh.scale.set(...o.scale);
    }
    mesh.userData.hazard = o.flags ?? {};
    if (this.mound && !o.flags?.crown) {
      mesh.updateMatrix();
      mesh.position.y -= dropToFit(verticesOf(geo, mesh.matrix));
    }
    mesh.updateMatrix();
    this.group.add(mesh);
    return mesh;
  }

  /** Many copies of one shape in ONE draw call, each with its own colour. */
  scatter(geo: THREE.BufferGeometry, mat: THREE.Material, items: Item[], flags: PieceFlags = {}) {
    const mesh = new THREE.InstancedMesh(this.geo(geo), mat, items.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const spin = new THREE.Quaternion();
    const s = new THREE.Vector3();
    items.forEach((it, i) => {
      q.setFromUnitVectors(UP, it.up ?? UP);
      spin.setFromAxisAngle(UP, it.spin ?? 0);
      q.multiply(spin);
      if (it.scale instanceof THREE.Vector3) s.copy(it.scale);
      else s.setScalar(it.scale ?? 1);
      m.compose(it.position, q, s);
      if (this.mound && !flags.crown) {
        const drop = dropToFit(verticesOf(geo, m));
        if (drop > 0) {
          it.position.y -= drop;
          m.compose(it.position, q, s);
        }
      }
      mesh.setMatrixAt(i, m);
      if (it.color !== undefined) mesh.setColorAt(i, typeof it.color === 'string' ? col(it.color) : it.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.userData.hazard = flags;
    // Instances spread past the one shape's bounds; without this the
    // whole set can be culled when the shape's own box leaves the view.
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  done(): BuiltHazard {
    const { group, live, geos, mats } = this;
    return {
      group,
      live,
      dispose: () => {
        for (const g of geos) g.dispose();
        for (const m of mats) m.dispose();
        group.traverse((o) => {
          if (o instanceof THREE.InstancedMesh) o.dispose();
        });
      },
    };
  }
}

/* ────────────────────────── shared pieces ────────────────────────── */

/** A pennant on a pole, standing on the very top (or on `base`). */
function pennant(kit: Kit, pole: string, flag: string, height = 0.5, size = 1, base = MOUND_TOP - 0.04) {
  kit.mesh(new THREE.CylinderGeometry(0.022, 0.026, height, 6), kit.std(pole, { rough: 0.7 }), [0, base + height / 2, 0], {
    flags: { crown: true },
  });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.26 * size, -0.1 * size, 0, 0, -0.22 * size, 0]), 3),
  );
  tri.computeVertexNormals();
  // Square to the camera, which looks down from in front: turned any
  // further and a flag seen from that high up is a thin line.
  kit.mesh(tri, kit.std(flag, { side: THREE.DoubleSide, rough: 0.8 }), [0.01, base + height - 0.01, 0], {
    rot: [-0.3, -0.15, 0],
    flags: { crown: true },
  });
}

/** Random spots on the dome, between two distances from its middle. */
function domeSpots(seed: number, count: number, rMin: number, rMax: number) {
  const rand = rng(seed);
  return Array.from({ length: count }, () => {
    const r = Math.sqrt(rMin * rMin + rand() * (rMax * rMax - rMin * rMin));
    return { ...onDome(r, rand() * Math.PI * 2), rand };
  });
}

function leafShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.quadraticCurveTo(0.42, -0.05, 0, 0.5);
  s.quadraticCurveTo(-0.42, -0.05, 0, -0.5);
  const g = new THREE.ShapeGeometry(s, 4);
  g.rotateX(-Math.PI / 2);
  return g;
}

function starShape(arms: number, outer: number, inner: number) {
  const s = new THREE.Shape();
  for (let i = 0; i <= arms * 2; i++) {
    const a = (i / (arms * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}

/* ─────────────────────────────── bumps ───────────────────────────── */

type MoundLook = ObstacleLook['mound'];

const MOUNDS: Record<MoundKind, (kit: Kit, look: MoundLook) => void> = {
  // A grassy hill with a little pennant: the castle's own lawn.
  hill: (kit, look) => {
    const rand = rng(11);
    const dome = paintVertices(domeGeometry(28, 10, 0, 0.95), (p) =>
      mixed(look.color, '#4f7a3e', 0.45 - 0.45 * (p.y / R) + rand() * 0.12),
    );
    kit.mesh(dome, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const tufts = domeSpots(12, 30, 0.1, 0.84).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.09 + r() * 0.05, 0.04, 0.07 + r() * 0.04),
      color: r() > 0.5 ? '#6a9a52' : '#a2cf80',
    }));
    kit.scatter(new THREE.SphereGeometry(1, 7, 5), kit.std('#ffffff', { rough: 0.9 }), tufts);
    const flowers = domeSpots(13, 12, 0.15, 0.8).map(({ p, rand: r }, i) => ({
      position: p,
      scale: 1.3 + r() * 0.5,
      color: ['#f4eedf', '#f2b6c8', '#f2d36b'][i % 3],
    }));
    kit.scatter(new THREE.SphereGeometry(0.028, 6, 4), kit.std('#ffffff', { rough: 0.6 }), flowers);
    pennant(kit, '#6b5a48', '#d0503f', 0.8, 2.3);
  },

  // A heap of fallen castle stones with ivy growing over it.
  rubble: (kit, look) => {
    kit.mesh(domeGeometry(20, 8, 0, 0.86), kit.std('#5e554b', { rough: 1 }), [0, C, 0]);
    const rand = rng(21);
    const stones = ['#b0a491', '#9a8e7d', '#c2b6a0', '#8a7f72'];
    for (let i = 0; i < 12; i++) {
      const r = i === 0 ? 0 : 0.2 + rand() * 0.6;
      const { p } = onDome(r, rand() * Math.PI * 2);
      const sx = 0.3 + rand() * 0.16;
      kit.mesh(
        new THREE.BoxGeometry(sx, 0.2 + rand() * 0.08, 0.24 + rand() * 0.1),
        kit.std(stones[i % stones.length], { rough: 0.95, flat: true }),
        [p.x, p.y + 0.02, p.z],
        { rot: [rand() * 0.5 - 0.25, rand() * Math.PI, rand() * 0.5 - 0.25] },
      );
    }
    const ivy = domeSpots(22, 11, 0.1, 0.84).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.13 + r() * 0.06, 0.05, 0.1 + r() * 0.05),
      color: r() > 0.5 ? '#5a8a4c' : '#78a85e',
    }));
    kit.scatter(new THREE.SphereGeometry(1, 7, 5), kit.std('#ffffff', { rough: 0.8 }), ivy);
    void look;
  },

  // A mossy tree stump: bark sides, growth rings on top, moss at its foot.
  stump: (kit, look) => {
    const stumpR = 0.5;
    const top = domeHeight(stumpR) - 0.012;
    const rand = rng(31);
    const moss = paintVertices(domeGeometry(28, 6, Math.asin(stumpR / R) + 0.02), () =>
      mixed(look.color, '#3f5a2c', rand() * 0.5),
    );
    kit.mesh(moss, kit.std('#ffffff', { painted: true, rough: 1 }), [0, C, 0]);
    const bark = paintFaces(new THREE.CylinderGeometry(stumpR - 0.03, stumpR, top, 14, 2, true), (c) => {
      const a = Math.atan2(c.z, c.x);
      return mixed('#5a3f2a', '#3e2b1d', (Math.sin(a * 7) * 0.5 + 0.5) * 0.7);
    });
    kit.mesh(bark, kit.std('#ffffff', { painted: true, rough: 1 }), [0, top / 2, 0]);
    // Growth rings on the cut top, painted ring by ring.
    const rings = paintVertices(new THREE.RingGeometry(0.0, stumpR - 0.03, 20, 8), (p) => {
      const r = Math.hypot(p.x, p.y);
      return mixed('#d6b47a', '#9c7448', (Math.sin(r * 38) * 0.5 + 0.5) * 0.8);
    });
    kit.mesh(rings, kit.std('#ffffff', { painted: true, rough: 0.9 }), [0, top, 0], { rot: [-Math.PI / 2, 0, 0] });
    // A ring of bark lip round the cut top.
    kit.mesh(new THREE.TorusGeometry(stumpR - 0.035, 0.03, 5, 18), kit.std('#4a3322', { rough: 1 }), [0, top - 0.01, 0], {
      rot: [Math.PI / 2, 0, 0],
    });
    // A sapling growing out of it, and a moss cushion on the cut.
    kit.mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.3, 5), kit.std('#6b4f33'), [0.14, top + 0.15, -0.06], {
      flags: { crown: true },
    });
    const leaves = [0, 2.1, 4.2].map((a) => ({
      position: new THREE.Vector3(0.14 + Math.cos(a) * 0.07, top + 0.27 + a * 0.01, -0.06 + Math.sin(a) * 0.07),
      up: new THREE.Vector3(Math.cos(a), 1.4, Math.sin(a)).normalize(),
      spin: a,
      scale: new THREE.Vector3(0.14, 1, 0.14),
      color: '#6fa64a',
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { side: THREE.DoubleSide }), leaves, { crown: true });
    const cushion = domeSpots(33, 10, 0.5, 0.82).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      scale: new THREE.Vector3(0.12 + r() * 0.05, 0.05, 0.12 + r() * 0.05),
      color: r() > 0.5 ? '#4e6f33' : '#6a8f45',
    }));
    kit.scatter(new THREE.SphereGeometry(1, 7, 5), kit.std('#ffffff', { rough: 1 }), cushion);
  },

  // A bulkhead dome in the deck plating, with a blinking beacon on top.
  bulkhead: (kit, look) => {
    const panel = paintFaces(domeGeometry(24, 8, 0, 0.975), (c) => {
      const a = Math.atan2(c.z, c.x);
      const band = Math.floor((a + Math.PI) / (Math.PI / 3)) % 2;
      const ring = c.y > 0.25 ? 1 : 0;
      return mixed(look.color, '#6c7384', (band + ring) % 2 === 0 ? 0 : 0.35);
    });
    kit.mesh(panel, kit.std('#ffffff', { painted: true, rough: look.roughness, metal: look.metalness }), [0, C, 0]);
    // Seams and a heavy base ring.
    for (const y of [0.18, 0.36]) {
      const r = domeHeight(0) > y ? Math.sqrt(FIT_R * FIT_R - (y - C) * (y - C)) : 0;
      kit.mesh(new THREE.TorusGeometry(r - 0.012, 0.014, 4, 32), kit.std('#454c5c', { metal: 0.6, rough: 0.4 }), [0, y, 0], {
        rot: [Math.PI / 2, 0, 0],
      });
    }
    kit.mesh(new THREE.TorusGeometry(MOUND_FOOT - 0.05, 0.05, 6, 32), kit.std('#3b4150', { metal: 0.5, rough: 0.5 }), [0, 0.02, 0], {
      rot: [Math.PI / 2, 0, 0],
    });
    const bolts = Array.from({ length: 16 }, (_, i) => {
      const { p, n } = onDome(0.72, (i / 16) * Math.PI * 2);
      return { position: p, up: n, color: '#2f3442' };
    });
    kit.scatter(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 6), kit.std('#ffffff', { metal: 0.6, rough: 0.4 }), bolts);
    // The beacon: a collar, a lamp that blinks, and a glow on the dome.
    kit.mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.07, 10), kit.std('#3b4150', { metal: 0.6, rough: 0.4 }), [0, MOUND_TOP + 0.01, 0], {
      flags: { crown: true },
    });
    const lamp = kit.shader(blinkMaterial('#ff6a4d', 0.9, false));
    kit.mesh(new THREE.SphereGeometry(0.075, 12, 8), lamp, [0, MOUND_TOP + 0.09, 0], { flags: { crown: true } });
    const halo = kit.shader(blinkMaterial('#ff6a4d', 0.9, true));
    kit.mesh(new THREE.CircleGeometry(0.34, 20), halo, [0, MOUND_TOP + 0.02, 0], {
      rot: [-Math.PI / 2, 0, 0],
      flags: { crown: true },
    });
  },

  // A wind-rippled sand dune with a little cactus on its crest.
  dune: (kit, look) => {
    const geo = domeGeometry(32, 14);
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // Ripples pull the surface IN, never out, so it stays in the sphere.
      const k = 1 - 0.022 * (0.5 + 0.5 * Math.sin(v.x * 15 + v.z * 5));
      v.multiplyScalar(k);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    paintVertices(geo, (p) => mixed(look.color, '#b98c48', 0.5 + 0.5 * Math.sin(p.x * 15 + p.z * 5)));
    kit.mesh(geo, kit.std('#ffffff', { painted: true, rough: 1 }), [0, C, 0]);
    const cactus = kit.std('#4f8a4a', { rough: 0.7 });
    const base = MOUND_TOP - 0.05;
    const g = 1.5;
    kit.mesh(new THREE.CapsuleGeometry(0.075 * g, 0.34 * g, 4, 10), cactus, [0.05, base + 0.24 * g, 0], { flags: { crown: true } });
    kit.mesh(new THREE.CapsuleGeometry(0.05 * g, 0.12 * g, 4, 8), cactus, [0.05 + 0.15 * g, base + 0.3 * g, 0], { flags: { crown: true } });
    kit.mesh(new THREE.CapsuleGeometry(0.045 * g, 0.1 * g, 4, 8), cactus, [0.05 + 0.09 * g, base + 0.22 * g, 0], {
      rot: [0, 0, Math.PI / 2],
      flags: { crown: true },
    });
    kit.mesh(new THREE.CapsuleGeometry(0.045 * g, 0.1 * g, 4, 8), cactus, [0.05 - 0.13 * g, base + 0.36 * g, 0], { flags: { crown: true } });
    kit.mesh(new THREE.CapsuleGeometry(0.04 * g, 0.08 * g, 4, 8), cactus, [0.05 - 0.08 * g, base + 0.3 * g, 0], {
      rot: [0, 0, Math.PI / 2],
      flags: { crown: true },
    });
    kit.mesh(new THREE.SphereGeometry(0.05, 8, 6), kit.std('#f2a3b8', { rough: 0.6 }), [0.05, base + 0.52 * g, 0], {
      flags: { crown: true },
    });
  },

  // A heap of autumn leaves.
  leafPile: (kit, look) => {
    kit.mesh(domeGeometry(20, 8, 0, 0.95), kit.std(mixed(look.color, '#5a3a1e', 0.4).getStyle(), { rough: 1 }), [0, C, 0]);
    const hues = ['#c8502e', '#d9822b', '#e3a83a', '#a8432a', '#b86b2a', '#d4652a'];
    const leaves = domeSpots(41, 70, 0, 0.86).map(({ p, n, rand: r }) => ({
      position: p,
      up: n.clone().add(new THREE.Vector3(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.5)).normalize(),
      spin: r() * Math.PI * 2,
      scale: new THREE.Vector3(0.2 + r() * 0.08, 1, 0.2 + r() * 0.08),
      color: hues[Math.floor(r() * hues.length)],
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { rough: 0.8, side: THREE.DoubleSide }), leaves);
    // A few leaves on top, tumbling off.
    const crown = [0, 1, 2].map((i) => ({
      position: new THREE.Vector3(Math.cos(i * 2.1) * 0.12, MOUND_TOP + 0.03 + i * 0.015, Math.sin(i * 2.1) * 0.12),
      up: new THREE.Vector3(Math.cos(i * 2.1) * 0.6, 1, Math.sin(i * 2.1) * 0.6).normalize(),
      spin: i * 1.3,
      scale: new THREE.Vector3(0.24, 1, 0.24),
      color: hues[i * 2],
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { rough: 0.8, side: THREE.DoubleSide }), crown, { crown: true });
  },

  // A faceted ice boulder with snow lying on its top faces.
  iceBoulder: (kit, look) => {
    const geo = paintFaces(
      rockGeometry(51, 1, (r) => r() * 0.1),
      (c, n) => {
        if (n.y > 0.72) return mixed('#f4f9fc', '#dce9f2', Math.abs(c.x) * 0.3);
        return mixed(look.color, '#6fb2c8', (Math.sin(c.x * 9 + c.z * 4) * 0.5 + 0.5) * 0.6);
      },
    );
    kit.mesh(geo, kit.std('#ffffff', { painted: true, rough: 0.25, metal: 0.05, flat: true, emissive: '#57e8a9', glow: 0.06 }), [
      0,
      C,
      0,
    ]);
    const sparkles = domeSpots(52, 7, 0.2, 0.7).map(({ p }) => ({ position: p, color: '#ffffff' }));
    kit.scatter(new THREE.OctahedronGeometry(0.025), kit.basic('#ffffff'), sparkles);
  },

  // A cluster of glowing crystals growing out of dark rock.
  crystals: (kit, look) => {
    kit.mesh(
      paintFaces(rockGeometry(61, 1, (r) => 0.1 + r() * 0.1), () => mixed(look.color, '#2c2440', 0.5)),
      kit.std('#ffffff', { painted: true, rough: 0.9, flat: true }),
      [0, C, 0],
    );
    const crystal = new THREE.LatheGeometry(
      [new THREE.Vector2(0, -0.1), new THREE.Vector2(1, -0.1), new THREE.Vector2(1, 0.75), new THREE.Vector2(0, 1)],
      6,
    );
    const hues = ['#b98aff', '#8fd8ff', '#d79bff', '#9fb2ff'];
    const mat = kit.std('#ffffff', { rough: 0.2, metal: 0.1, flat: true, emissive: '#8a5ce0', glow: 0.85 });
    const big = [
      { x: 0, z: 0, h: 0.62, w: 0.15, tilt: [0.1, 0.25] },
      { x: 0.14, z: 0.06, h: 0.44, w: 0.12, tilt: [0.7, 0.3] },
      { x: -0.13, z: 0.08, h: 0.4, w: 0.11, tilt: [-0.7, 0.4] },
      { x: 0.02, z: -0.15, h: 0.38, w: 0.11, tilt: [0.15, -0.7] },
      { x: -0.08, z: -0.08, h: 0.3, w: 0.09, tilt: [-0.5, -0.5] },
    ].map((c, i) => ({
      position: new THREE.Vector3(c.x, MOUND_TOP - 0.12, c.z),
      up: new THREE.Vector3(c.tilt[0], 1, c.tilt[1]).normalize(),
      spin: i,
      scale: new THREE.Vector3(c.w, c.h, c.w),
      color: hues[i % hues.length],
    }));
    kit.scatter(crystal, mat, big, { crown: true });
    // Smaller crystals lying along the slope, pointing downhill, so from
    // above they show their length rather than their tips.
    const small = domeSpots(62, 14, 0.3, 0.75).map(({ p, n, rand: r }, i) => {
      const downhill = new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.8).add(n.clone().multiplyScalar(0.6));
      return {
        position: p,
        up: downhill.normalize(),
        spin: r() * 3,
        scale: new THREE.Vector3(0.08 + r() * 0.03, 0.26 + r() * 0.12, 0.08 + r() * 0.03),
        color: hues[i % hues.length],
      };
    });
    kit.scatter(crystal.clone(), mat, small);
  },

  // A big puffy cloud: lumps of cloud, each tucked inside the sphere.
  cloud: (kit, look) => {
    const mat = kit.std('#ffffff', { rough: 1, emissive: '#ffffff', glow: 0.04 });
    const lumps: Item[] = [];
    const rand = rng(71);
    // Lumps whose surfaces touch the inside of the physics sphere: the
    // low ring in the blue-grey of a cloud's underside, the upper ones
    // white, so the light picks out every puff.
    for (const [n, elev0, r0, tint] of [
      [10, 0.6, 0.3, '#c3d4e6'],
      [7, 0.95, 0.3, look.color],
    ] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand() * 0.4;
        const elev = elev0 + rand() * 0.12;
        const r = r0 + rand() * 0.1;
        const dir = new THREE.Vector3(Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev));
        lumps.push({ position: dir.multiplyScalar(FIT_R - r).add(new THREE.Vector3(0, C, 0)), scale: r, color: tint });
      }
    }
    lumps.push({ position: new THREE.Vector3(0, C, 0), scale: FIT_R * 0.9, color: '#dbe7f2' });
    kit.scatter(new THREE.SphereGeometry(1, 16, 10), mat, lumps);
    const puffs = [
      { x: 0, z: 0, y: 0.08, r: 0.22 },
      { x: 0.16, z: 0.05, y: 0.03, r: 0.16 },
      { x: -0.15, z: -0.04, y: 0.02, r: 0.15 },
    ].map((p) => ({ position: new THREE.Vector3(p.x, MOUND_TOP + p.y - 0.05, p.z), scale: p.r, color: '#ffffff' }));
    kit.scatter(new THREE.SphereGeometry(1, 14, 8), mat, puffs, { crown: true });
  },

  // A grey moon boulder pocked with little craters.
  boulder: (kit, look) => {
    const craters = [
      new THREE.Vector3(0.5, 0.75, 0.3),
      new THREE.Vector3(-0.6, 0.6, 0.4),
      new THREE.Vector3(0.1, 0.8, -0.6),
      new THREE.Vector3(-0.2, 0.95, 0.1),
      new THREE.Vector3(0.75, 0.55, -0.3),
    ].map((v) => v.normalize());
    // Painted per corner rather than per face, so the craters come out
    // round instead of as patches of triangles.
    const geo = paintVertices(rockGeometry(81, 7, (r) => r() * 0.03), (c) => {
      const d = c.clone().normalize();
      let shade = 0.12 + Math.sin(c.x * 11 + c.z * 7) * 0.08;
      for (const cr of craters) {
        const ang = d.angleTo(cr);
        // A dark floor, then a bright lip just outside it.
        const floor = 1 - smooth(0.15, 0.24, ang);
        const lip = Math.max(0, 1 - Math.abs(ang - 0.27) / 0.06);
        shade = Math.max(shade, floor * 0.5) - lip * 0.3;
      }
      return shade >= 0 ? mixed(look.color, '#5c606b', shade) : mixed(look.color, '#e4e6ec', -shade * 3);
    });
    // Smooth light over the flat-coloured faces: a boulder, not a gem.
    smoothNormals(geo);
    kit.mesh(geo, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
  },

  // Dino Valley, 20 Oct 2026: a nest of woven twigs with three big
  // speckled dinosaur eggs sitting in it.
  eggNest: (kit, look) => {
    const rand = rng(151);
    const nest = paintVertices(domeGeometry(30, 10, 0, 0.95), (c) => {
      // Twigs woven round and round, light and dark.
      const a = Math.atan2(c.z, c.x);
      const band = Math.sin(a * 9 + c.y * 40) * 0.5 + 0.5;
      return mixed(look.color, '#5a3f22', band * 0.6 + rand() * 0.2);
    });
    kit.mesh(nest, kit.std('#ffffff', { painted: true, rough: 1 }), [0, C, 0]);
    const twigs = domeSpots(152, 46, 0.4, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: new THREE.Vector3(r() - 0.5, 0.15, r() - 0.5).normalize().add(n.clone().multiplyScalar(0.2)).normalize(),
      color: r() > 0.5 ? '#8a6436' : '#6a4a28',
    }));
    kit.scatter(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 3), kit.std('#ffffff', { rough: 1 }), twigs);
    const speck = rng(153);
    const shell = paintVertices(new THREE.SphereGeometry(1, 16, 12), () =>
      speck() > 0.86 ? col('#7a6a4a') : speck() > 0.7 ? col('#c8b48a') : col('#efe4c8'),
    );
    const mat = kit.std('#ffffff', { painted: true, rough: 0.55 });
    for (const [x, z, tilt, spin] of [[-0.14, 0.08, 0.35, 0.4], [0.15, 0.06, -0.3, 1.6], [0.0, -0.15, 0.2, 2.7]] as const) {
      kit.mesh(shell, mat, [x, MOUND_TOP + 0.05, z], { rot: [tilt, spin, tilt * 0.5], scale: [0.13, 0.18, 0.13], flags: { crown: true } });
    }
  },

  /*
    Season 2 of the pass, 21 Oct 2026. The Sun Temple's altar: a dome
    of cut sandstone courses with a gold sun carved on top — a disc, a
    white-hot heart and eight rays — and marigold petals strewn round
    its foot. The sun and its rays are crown pieces, kept within the
    middle of the top where a die skidding off the dome never reaches.
  */
  sunAltar: (kit, look) => {
    const rand = rng(161);
    const stone = paintVertices(domeGeometry(30, 10, 0, 0.95), (c) => {
      const course = Math.floor((c.y + 0.6) / 0.16);
      const a = Math.atan2(c.z, c.x);
      const seam =
        Math.abs(Math.sin(a * 7 + course * 1.3)) < 0.08 || Math.abs(((c.y + 0.6) % 0.16) - 0.01) < 0.012;
      return seam ? mixed(look.color, '#8a6a3a', 0.6) : mixed(look.color, '#f6e6c0', 0.45 + rand() * 0.15 + Math.max(0, c.y) * 0.25);
    });
    kit.mesh(stone, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const gold = kit.std('#f0b240', { rough: 0.35, metal: 0.5, emissive: '#ff9a2a', glow: 0.25 });
    kit.mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 20), gold, [0, MOUND_TOP + 0.01, 0], { flags: { crown: true } });
    kit.mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.07, 16),
      kit.std('#fff0b0', { rough: 0.3, emissive: '#ffd27a', glow: 0.4 }),
      [0, MOUND_TOP + 0.015, 0],
      { flags: { crown: true } },
    );
    const rays = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return {
        position: new THREE.Vector3(Math.cos(a) * 0.3, MOUND_TOP + 0.01, Math.sin(a) * 0.3),
        up: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
        scale: new THREE.Vector3(0.8, 1, 0.5),
      };
    });
    kit.scatter(new THREE.ConeGeometry(0.05, 0.2, 4), gold, rays, { crown: true });
    const petals = domeSpots(162, 16, 0.55, 0.86).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.05 + r() * 0.03, 0.02, 0.035),
      color: r() > 0.5 ? '#f0b240' : '#e07a2a',
    }));
    kit.scatter(new THREE.SphereGeometry(1, 6, 4), kit.std('#ffffff', { rough: 0.7 }), petals);
  },

  /*
    The Moon Garden's bump: a mossy mound with moonflowers open on it
    and a stone lantern standing on top, its window lit. The lantern is
    a crown piece — pedestal, post, firebox, roof and finial all within
    the middle of the top.
  */
  moonLantern: (kit, look) => {
    const rand = rng(171);
    const moss = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#2e4a3a', 0.35 + rand() * 0.3 - Math.max(0, c.y) * 0.3),
    );
    kit.mesh(moss, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const flowers = domeSpots(172, 18, 0.32, 0.86).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      scale: 0.028 + r() * 0.014,
      color: r() > 0.3 ? '#f4f4ff' : '#ffe9b0',
    }));
    kit.scatter(new THREE.SphereGeometry(1, 7, 5), kit.std('#ffffff', { rough: 0.6, emissive: '#8a98d8', glow: 0.5 }), flowers);
    const stone = kit.std('#8a93a8', { rough: 0.95 });
    const top = MOUND_TOP;
    kit.mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.1, 8), stone, [0, top + 0.04, 0], { flags: { crown: true } });
    kit.mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.22, 8), stone, [0, top + 0.2, 0], { flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.26, 0.2, 0.26), kit.std('#6c758c', { rough: 0.9 }), [0, top + 0.41, 0], { flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.28, 0.13, 0.2), kit.basic('#ffe9b0'), [0, top + 0.41, 0], { flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.2, 0.13, 0.28), kit.basic('#ffe9b0'), [0, top + 0.41, 0], { flags: { crown: true } });
    kit.mesh(new THREE.ConeGeometry(0.26, 0.16, 6), stone, [0, top + 0.59, 0], { flags: { crown: true } });
    kit.mesh(new THREE.SphereGeometry(0.05, 8, 6), stone, [0, top + 0.7, 0], { flags: { crown: true } });
    const disc = new THREE.CircleGeometry(0.42, 18);
    disc.rotateX(-Math.PI / 2);
    kit.mesh(disc, kit.basic('#ffd27a', { additive: true, opacity: 0.35 }), [0, top + 0.012, 0], { flags: { crown: true } });
  },

  /*
    Sugar & Snow (8 Nov 2026). The Gingerbread Village's bump: a drift
    of sugar snow, white with a blue shade in its hollows, sparkling
    with sugar crystals, a candy cane leaning out of the top and a
    marshmallow half-buried in it. The cane and the marshmallow are
    crown pieces, within the middle of the top.
  */
  sugarDrift: (kit, look) => {
    const rand = rng(181);
    const snow = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#c6d6e6', Math.max(0, 0.55 - (c.y + C) * 1.1) + rand() * 0.08),
    );
    kit.mesh(snow, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const crystals = domeSpots(182, 70, 0.1, 0.9).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 3,
      scale: 0.5 + r() * 0.7,
      color: '#ffffff',
    }));
    kit.scatter(new THREE.BoxGeometry(0.025, 0.025, 0.025), kit.std('#ffffff', { rough: 0.25, metal: 0.15 }), crystals);
    // The candy cane: cream with crimson bands, hooked over at the top.
    const cream = kit.std('#f4e6d0', { rough: 0.45 });
    const band = kit.std('#b84a5c', { rough: 0.45 });
    const lean = 0.2;
    kit.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8), cream, [0.08, MOUND_TOP + 0.22, 0], { rot: [0, 0, lean], flags: { crown: true } });
    for (const y of [0.06, 0.18, 0.3, 0.42]) {
      kit.mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.04, 8), band, [0.08 - Math.sin(lean) * (y - 0.22), MOUND_TOP + y, 0], {
        rot: [0, 0, lean],
        flags: { crown: true },
      });
    }
    kit.mesh(new THREE.TorusGeometry(0.07, 0.035, 8, 12, Math.PI), cream, [0.08 - Math.sin(lean) * 0.25 - 0.07, MOUND_TOP + 0.47, 0], {
      rot: [0, 0, lean],
      flags: { crown: true },
    });
    // A marshmallow half-buried on the other side.
    kit.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14), kit.std('#fff4f8', { rough: 0.9 }), [-0.16, MOUND_TOP - 0.02, 0.06], {
      rot: [0.3, 0, 0.5],
      flags: { crown: true },
    });
  },

  /*
    The Twinkle Market's bump: a heap of wrapped parcels on a mound of
    snow — crimson, teal and cream boxes with gold ribbon, the ones on
    top crown pieces within the middle, a small one perched on the very
    top with a bow.
  */
  parcelPile: (kit, look) => {
    const rand = rng(191);
    const snow = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#b4c2d8', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.06),
    );
    kit.mesh(snow, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const wraps = ['#b84a5c', '#3a8a8f', '#f0e6d2', '#8a6ab8'];
    const ribbon = kit.std('#e8c25a', { rough: 0.4, metal: 0.4 });
    const boxes = domeSpots(192, 7, 0.3, 0.7).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.12 + r() * 0.08, 0.1 + r() * 0.06, 0.12 + r() * 0.08),
      color: wraps[Math.floor(r() * wraps.length)],
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.6 }), boxes);
    kit.scatter(new THREE.BoxGeometry(1.04, 1.04, 0.22), ribbon, boxes);
    kit.scatter(new THREE.BoxGeometry(0.22, 1.04, 1.04), ribbon, boxes);
    // The top parcel, square on the summit, with a bow.
    const top = MOUND_TOP;
    kit.mesh(new THREE.BoxGeometry(0.26, 0.2, 0.26), kit.std('#b84a5c', { rough: 0.6 }), [0, top + 0.08, 0], { flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.27, 0.21, 0.06), ribbon, [0, top + 0.08, 0], { flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.06, 0.21, 0.27), ribbon, [0, top + 0.08, 0], { flags: { crown: true } });
    for (const sx of [-1, 1]) {
      kit.mesh(new THREE.TorusGeometry(0.045, 0.018, 6, 10), ribbon, [sx * 0.05, top + 0.21, 0], { rot: [0, 0, sx * 0.6], flags: { crown: true } });
    }
    kit.mesh(new THREE.SphereGeometry(0.03, 8, 6), ribbon, [0, top + 0.2, 0], { flags: { crown: true } });
  },

  // A snowman: the dome is his bottom snowball.
  snowman: (kit, look) => {
    const snow = kit.std(look.color, { rough: 0.7 });
    kit.mesh(
      paintVertices(domeGeometry(28, 10), (p) => mixed(look.color, '#b9cfe2', Math.max(0, 0.5 - (p.y + C) * 0.9))),
      kit.std('#ffffff', { painted: true, rough: 0.7 }),
      [0, C, 0],
    );
    const mid = { y: MOUND_TOP + 0.13, r: 0.29 };
    const head = { y: mid.y + 0.4, r: 0.2 };
    const shaded = kit.std('#ffffff', { painted: true, rough: 0.7 });
    const ball = (r: number) => paintVertices(new THREE.SphereGeometry(r, 18, 12), (p) => mixed(look.color, '#a9c3da', Math.max(0, -p.y / r) * 0.8));
    kit.mesh(ball(mid.r), shaded, [0, mid.y, 0], { flags: { crown: true } });
    kit.mesh(ball(head.r), shaded, [0, head.y, 0], { flags: { crown: true } });
    const coal = kit.std('#2b2a30', { rough: 0.9 });
    const coals: Item[] = [
      { position: new THREE.Vector3(-0.075, head.y + 0.06, head.r * 0.86), scale: 1.25 },
      { position: new THREE.Vector3(0.075, head.y + 0.06, head.r * 0.86), scale: 1.25 },
      { position: new THREE.Vector3(0, mid.y + 0.1, mid.r * 0.94), scale: 1.2 },
      { position: new THREE.Vector3(0, mid.y - 0.02, mid.r * 0.99), scale: 1.2 },
    ];
    kit.scatter(new THREE.SphereGeometry(0.03, 8, 6), coal, coals, { crown: true });
    kit.mesh(new THREE.ConeGeometry(0.05, 0.24, 8), kit.std('#f08a3a', { rough: 0.6 }), [0, head.y - 0.01, head.r + 0.1], {
      rot: [Math.PI / 2, 0, 0],
      flags: { crown: true },
    });
    const scarf = kit.std('#c23b4a', { rough: 0.9 });
    kit.mesh(new THREE.TorusGeometry(0.19, 0.05, 8, 18), scarf, [0, mid.y + mid.r - 0.06, 0], {
      rot: [Math.PI / 2, 0, 0],
      flags: { crown: true },
    });
    kit.mesh(new THREE.BoxGeometry(0.09, 0.2, 0.04), scarf, [0.12, mid.y + 0.07, 0.18], {
      rot: [0.25, 0, 0.15],
      flags: { crown: true },
    });
    // A bobble hat, not a top hat: the camera looks down from in front,
    // and anything tall on his head is drawn straight over his face.
    kit.mesh(new THREE.SphereGeometry(head.r * 1.02, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3.4), scarf, [0, head.y + 0.03, -0.06], {
      flags: { crown: true },
    });
    kit.mesh(new THREE.SphereGeometry(0.055, 10, 8), kit.std('#f4eef0', { rough: 1 }), [0, head.y + head.r + 0.03, -0.08], {
      flags: { crown: true },
    });
    const twig = kit.std('#6b4a30');
    kit.mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.2, 5), twig, [0.33, mid.y + 0.08, 0], {
      rot: [0, 0, -1.0],
      flags: { crown: true },
    });
    kit.mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.2, 5), twig, [-0.33, mid.y + 0.08, 0], {
      rot: [0, 0, 1.0],
      flags: { crown: true },
    });
  },

  // A black basalt rock with lava glowing through its cracks, smoking.
  smokingRock: (kit, look) => {
    kit.mesh(new THREE.SphereGeometry(FIT_R * 0.91, 20, 12), kit.basic('#ff7a2e'), [0, C, 0]);
    const rock = paintFaces(
      rockGeometry(91, 4, (r) => (r() > 0.7 ? 0.1 + r() * 0.04 : r() * 0.025)),
      (c) => mixed(look.color, '#241a1c', 0.55 + Math.sin(c.x * 13 + c.z * 9) * 0.25),
    );
    kit.mesh(rock, kit.std('#ffffff', { painted: true, rough: 0.95, flat: true }), [0, C, 0]);
    for (let i = 0; i < 4; i++) {
      const puff = kit.shader(smokeMaterial(0.15 + i / 4));
      kit.mesh(new THREE.SphereGeometry(0.17, 10, 8), puff, [0.04, MOUND_TOP + 0.05, -0.02], { flags: { crown: true } });
    }
  },

  // A haystack: straw streaks, twine bands, a pitchfork stuck in it.
  haystack: (kit, look) => {
    const rand = rng(101);
    const stack = paintFaces(
      latheInDome(
        [
          [0.9, 0],
          [0.88, 0.1],
          [0.82, 0.2],
          [0.7, 0.31],
          [0.52, 0.4],
          [0.3, 0.46],
          [0, 0.48],
        ],
        40,
        0.95,
      ),
      () => mixed('#e3c56f', '#b88f3a', rand()),
    );
    kit.mesh(stack, kit.std('#ffffff', { painted: true, rough: 1 }), [0, 0, 0]);
    const straws = domeSpots(102, 80, 0.05, 0.86).map(({ p, n, rand: r }) => ({
      position: p,
      up: new THREE.Vector3(r() - 0.5, r() * 0.6, r() - 0.5).add(n).normalize(),
      scale: new THREE.Vector3(1, 0.7 + r() * 0.6, 1),
      color: r() > 0.5 ? '#f0d78a' : '#c9a24c',
    }));
    kit.scatter(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 3), kit.std('#ffffff', { rough: 1 }), straws);
    // Pitchfork: handle leaning out of the top, tines buried.
    const wood = kit.std('#8a6340', { rough: 0.8 });
    kit.mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.75, 6), wood, [0.14, MOUND_TOP + 0.3, 0.1], {
      rot: [0.45, 0, -0.4],
      flags: { crown: true },
    });
    kit.mesh(new THREE.BoxGeometry(0.2, 0.035, 0.035), kit.std('#8d9099', { metal: 0.7, rough: 0.4 }), [0.0, MOUND_TOP - 0.02, -0.06], {
      rot: [0.45, 0, -0.4],
      flags: { crown: true },
    });
    const tuft = [0, 1, 2, 3, 4, 5].map((i) => ({
      position: new THREE.Vector3(-0.08 + i * 0.02, MOUND_TOP + 0.02, -0.06),
      up: new THREE.Vector3(Math.cos(i * 1.1) * 0.5, 1, Math.sin(i * 1.1) * 0.5).normalize(),
      color: '#e8cc78',
    }));
    kit.scatter(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 3), kit.std('#ffffff', { rough: 1 }), tuft, { crown: true });
    void look;
  },

  // A sandcastle: tiers, crenellations, a tower and a flag.
  sandcastle: (kit, look) => {
    const sand = kit.std(look.color, { rough: 1 });
    const wet = kit.std(mixed(look.color, '#a8884a', 0.35).getStyle(), { rough: 1 });
    kit.mesh(latheInDome([[0.9, 0], [0.86, 0.04], [0.7, 0.07], [0, 0.07]], 28), wet, [0, 0, 0]);
    const tiers = [
      { r: 0.76, y0: 0.05, y1: 0.14 },
      { r: 0.56, y0: 0.14, y1: 0.29 },
      { r: 0.34, y0: 0.29, y1: 0.42 },
    ];
    for (const t of tiers) {
      kit.mesh(new THREE.CylinderGeometry(t.r * 0.96, t.r, t.y1 - t.y0, 20), sand, [0, (t.y0 + t.y1) / 2, 0]);
    }
    const crenels: Item[] = [];
    for (const [t, n] of [
      [tiers[1], 10],
      [tiers[2], 7],
    ] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        crenels.push({
          position: new THREE.Vector3(Math.cos(a) * (t.r - 0.06), t.y1 + 0.03, Math.sin(a) * (t.r - 0.06)),
          spin: -a,
        });
      }
    }
    kit.scatter(new THREE.BoxGeometry(0.08, 0.07, 0.08), sand, crenels);
    kit.mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.34, 16), sand, [0, 0.57, 0], { flags: { crown: true } });
    const top: Item[] = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return { position: new THREE.Vector3(Math.cos(a) * 0.17, 0.77, Math.sin(a) * 0.17), spin: -a };
    });
    kit.scatter(new THREE.BoxGeometry(0.075, 0.08, 0.075), sand, top, { crown: true });
    pennant(kit, '#f4eedf', '#d8503f', 0.42, 1.6, 0.74);
    const shells = domeSpots(111, 5, 0.6, 0.8).map(({ p, rand: r }) => ({
      position: p,
      scale: new THREE.Vector3(1, 0.5, 1),
      color: r() > 0.5 ? '#f4c7c0' : '#f7ead8',
    }));
    kit.scatter(new THREE.SphereGeometry(0.045, 8, 5), kit.std('#ffffff', { rough: 0.5 }), shells);
  },

  // One big sugared gumdrop.
  gumdrop: (kit, look) => {
    const body = latheInDome(
      [
        [0.9, 0],
        [0.88, 0.06],
        [0.82, 0.17],
        [0.72, 0.28],
        [0.56, 0.38],
        [0.34, 0.45],
        [0, 0.48],
      ],
      36,
      0.95,
    );
    kit.mesh(body, kit.std(look.color, { rough: look.roughness, emissive: look.color, glow: 0.18 }), [0, 0, 0]);
    const sugar = domeSpots(121, 90, 0.05, 0.86).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 3,
      scale: 0.7 + r() * 0.6,
      color: '#fff6fb',
    }));
    kit.scatter(new THREE.BoxGeometry(0.03, 0.03, 0.03), kit.std('#ffffff', { rough: 0.3 }), sugar);
  },

  // A giant toadstool glowing in the dark, on a short stem.
  mushroom: (kit, look) => {
    kit.mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.2, 16), kit.std('#cfe6d4', { rough: 0.8, emissive: '#8ff0d8', glow: 0.25 }), [
      0,
      0.1,
      0,
    ]);
    const cap = latheInDome(
      [
        [0.36, 0.17],
        [0.62, 0.12],
        [0.8, 0.12],
        [0.84, 0.16],
        [0.8, 0.24],
        [0.7, 0.33],
        [0.52, 0.41],
        [0.3, 0.46],
        [0, 0.48],
      ],
      32,
      0.95,
    );
    kit.mesh(cap, kit.std(look.color, { rough: look.roughness, emissive: '#3fcfc0', glow: 0.22, side: THREE.DoubleSide }), [0, 0, 0]);
    const spots = domeSpots(131, 16, 0.08, 0.74).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      scale: new THREE.Vector3(0.07 + r() * 0.05, 0.02, 0.07 + r() * 0.05),
      color: r() > 0.4 ? '#c9fff2' : '#f5d6ff',
    }));
    kit.scatter(new THREE.SphereGeometry(1, 10, 6), kit.basic('#ffffff'), spots);
    const spores = Array.from({ length: 6 }, (_, i) => ({
      position: new THREE.Vector3(Math.cos(i * 1.7) * 0.25, MOUND_TOP + 0.12 + (i % 3) * 0.1, Math.sin(i * 1.7) * 0.25),
      color: '#b8f0e0',
    }));
    kit.scatter(new THREE.SphereGeometry(0.022, 6, 4), kit.basic('#ffffff'), spores, { crown: true });
  },

  // A pile of gold with gems in it, and a barrel standing on top.
  treasure: (kit, look) => {
    const rand = rng(141);
    const heap = paintVertices(domeGeometry(28, 10, 0, 0.94), () => mixed('#e0b04a', '#b88a2a', rand()));
    kit.mesh(heap, kit.std('#ffffff', { painted: true, rough: 0.35, metal: 0.7 }), [0, C, 0]);
    const coins = domeSpots(142, 40, 0.05, 0.86).map(({ p, n, rand: r }) => ({
      position: p,
      up: n.clone().add(new THREE.Vector3(r() - 0.5, 0, r() - 0.5)).normalize(),
      color: r() > 0.5 ? '#f2c95a' : '#d9a845',
    }));
    kit.scatter(new THREE.CylinderGeometry(0.075, 0.075, 0.016, 10), kit.std('#ffffff', { metal: 0.8, rough: 0.3 }), coins);
    const gems = domeSpots(143, 9, 0.2, 0.8).map(({ p, rand: r }, i) => ({
      position: p,
      spin: r() * 3,
      color: ['#d0405a', '#3fb87a', '#4a7ad8'][i % 3],
    }));
    kit.scatter(new THREE.OctahedronGeometry(0.06), kit.std('#ffffff', { rough: 0.15, metal: 0.2, flat: true, emissive: '#402030', glow: 0.4 }), gems);
    const staves = paintFaces(
      new THREE.LatheGeometry(
        [new THREE.Vector2(0, 0), new THREE.Vector2(0.15, 0), new THREE.Vector2(0.18, 0.17), new THREE.Vector2(0.15, 0.34), new THREE.Vector2(0, 0.34)],
        14,
      ),
      (c) => {
        if (c.y > 0.335) return col('#6e4a2a');
        const a = Math.atan2(c.z, c.x);
        return mixed('#9a6a3c', '#6e4a2a', Math.floor(((a + Math.PI) / (Math.PI * 2)) * 14) % 2 ? 0.35 : 0);
      },
    );
    kit.mesh(staves, kit.std('#ffffff', { painted: true, rough: 0.85 }), [0.02, MOUND_TOP - 0.06, -0.04], { flags: { crown: true } });
    for (const y of [0.06, 0.28]) {
      kit.mesh(new THREE.TorusGeometry(0.162, 0.013, 4, 16), kit.std('#4a4a52', { metal: 0.6, rough: 0.5 }), [0.02, MOUND_TOP - 0.06 + y, -0.04], {
        rot: [Math.PI / 2, 0, 0],
        flags: { crown: true },
      });
    }
    void look;
  },

  // A rock on the sea floor with a sea anemone waving on top.
  anemone: (kit, look) => {
    const geo = paintFaces(rockGeometry(151, 1, (r) => r() * 0.12), (c, n) =>
      n.y > 0.6 && Math.sin(c.x * 8) > 0.3 ? col('#c46a8a') : mixed(look.color, '#4a4e6a', 0.3 + Math.sin(c.z * 9) * 0.25),
    );
    kit.mesh(geo, kit.std('#ffffff', { painted: true, rough: 0.9, flat: true }), [0, C, 0]);
    const disc = MOUND_TOP - 0.03;
    kit.mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.1, 18), kit.std('#e06a7e', { rough: 0.6, emissive: '#ff6f91', glow: 0.2 }), [0, disc, 0], {
      flags: { crown: true },
    });
    kit.mesh(new THREE.CircleGeometry(0.07, 12), kit.std('#7a2840'), [0, disc + 0.052, 0], { rot: [-Math.PI / 2, 0, 0], flags: { crown: true } });
    const tentacles: Item[] = [];
    for (const [ring, n, tilt] of [
      [0.24, 18, 0.95],
      [0.17, 13, 0.6],
      [0.1, 8, 0.3],
    ] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 7;
        tentacles.push({
          position: new THREE.Vector3(Math.cos(a) * ring, disc + 0.12, Math.sin(a) * ring),
          up: new THREE.Vector3(Math.cos(a) * tilt, 1, Math.sin(a) * tilt).normalize(),
          scale: new THREE.Vector3(1, 0.9 + (i % 3) * 0.12, 1),
          color: i % 2 ? '#ff9ab4' : '#ffb38a',
        });
      }
    }
    kit.scatter(new THREE.CapsuleGeometry(0.026, 0.16, 3, 6), kit.std('#ffffff', { rough: 0.5, emissive: '#ff6f91', glow: 0.3 }), tentacles, {
      crown: true,
    });
  },

  // A rooftop air conditioner on its concrete pad, fan spinning.
  acUnit: (kit, look) => {
    kit.mesh(latheInDome([[0.9, 0], [0.87, 0.06], [0, 0.06]], 24), kit.std('#6a6e80', { rough: 0.95 }), [0, 0, 0]);
    const half = 0.43;
    const top = domeHeight(half * Math.SQRT2) - 0.01;
    const box = paintFaces(new THREE.BoxGeometry(half * 2, top - 0.06, half * 2, 1, 6, 1), (c, n) => {
      if (Math.abs(n.y) > 0.5) return mixed(look.color, '#ffffff', 0.15);
      // Louvres down every side.
      const band = Math.floor((c.y + 1) * 30) % 2;
      return mixed(look.color, '#3a3d50', band ? 0.55 : 0);
    });
    kit.mesh(box, kit.std('#ffffff', { painted: true, rough: look.roughness, metal: look.metalness }), [0, 0.06 + (top - 0.06) / 2, 0]);
    kit.mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.02, 24), kit.std('#23252f', { rough: 0.8 }), [0, top + 0.005, 0]);
    kit.mesh(new THREE.TorusGeometry(0.3, 0.022, 6, 24), kit.std('#9ca1b8', { metal: 0.6, rough: 0.35 }), [0, top + 0.02, 0], {
      rot: [Math.PI / 2, 0, 0],
    });
    const blades = kit.shader(fanMaterial('#8d92a8'));
    for (let i = 0; i < 3; i++) {
      const g = new THREE.BoxGeometry(0.25, 0.012, 0.09);
      g.translate(0.135, 0, 0);
      g.rotateX(0.35);
      g.rotateY((i / 3) * Math.PI * 2);
      kit.mesh(g, blades, [0, top + 0.03, 0]);
    }
    kit.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), kit.std('#4a4e60', { metal: 0.5 }), [0, top + 0.035, 0]);
    const grille: Item[] = [-0.2, -0.1, 0, 0.1, 0.2].map((x) => ({ position: new THREE.Vector3(x, top + 0.04, 0) }));
    kit.scatter(new THREE.BoxGeometry(0.012, 0.012, 0.58), kit.std('#b4b8c8', { metal: 0.6, rough: 0.4 }), grille);
    kit.mesh(new THREE.SphereGeometry(0.025, 8, 6), kit.basic('#7dffb0'), [half - 0.08, 0.2, half + 0.005]);
  },

  // A beach ball, half sunk in the carpet.
  beachBall: (kit, look) => {
    const gores = ['#e8574a', '#f6f1e6', '#f2c14e', '#f6f1e6', '#4a8fd8', '#f6f1e6'];
    const ball = paintFaces(domeGeometry(48, 14), (c) => {
      const polar = Math.acos(Math.min(c.y / Math.hypot(c.x, c.y, c.z), 1));
      if (polar < 0.2) return col('#f6f1e6');
      const a = Math.atan2(c.z, c.x) + Math.PI;
      return col(gores[Math.floor((a / (Math.PI * 2)) * 6) % 6]);
    });
    kit.mesh(ball, kit.std('#ffffff', { painted: true, rough: 0.3 }), [0, C, 0]);
    kit.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), kit.std('#e8574a', { rough: 0.4 }), [0, MOUND_TOP - 0.005, 0], {
      flags: { crown: true },
    });
    void look;
  },

  /*
    The Butterfly House's bump (Wind & Wings, 11 Dec 2026): a round bed
    of flowers, planted the way a park gardener plants one, in rings.
    A mound of dark soil inside a kerb of clay edging tiles; a ring of
    white round the outside, a ring of pink inside that and a ring of
    lilac near the top, each plant a cushion of leaves with three or
    four flowers on it, and one place in the white ring left bare where
    a plant did not take. On the very top, a crown piece: one big
    dahlia, open to the sky.
  */
  flowerBed: (kit, look) => {
    const rand = rng(401);
    const soil = paintVertices(domeGeometry(28, 10, 0, 0.93), (c) =>
      mixed(look.color, '#8a6648', Math.max(0, (c.y + C) * 0.7) + rand() * 0.14),
    );
    kit.mesh(soil, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // The kerb: clay tiles on edge, every fifth one a little proud.
    const tiles: Item[] = [];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      tiles.push({
        position: new THREE.Vector3(Math.cos(a) * 0.795, 0.035, Math.sin(a) * 0.795),
        spin: -a - Math.PI / 2,
        scale: new THREE.Vector3(0.14, i % 5 === 0 ? 0.082 : 0.07, 0.045),
        color: i % 2 ? '#c26f45' : '#b8623c',
      });
    }
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.9 }), tiles);
    // The rings: [distance from the middle, how many, their colours, their size].
    const rings: [number, number, string[], number][] = [
      [0.665, 19, ['#fff6ea', '#f6ecd8'], 0.056],
      [0.475, 13, ['#e88aa8', '#f2a0b8', '#de7898'], 0.066],
      [0.275, 8, ['#b9a0e0', '#a48cd6'], 0.06],
    ];
    const cushions: Item[] = [];
    const blooms: Item[] = [];
    const hearts: Item[] = [];
    rings.forEach(([r, count, hues, size], ri) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ri * 0.4 + (rand() - 0.5) * 0.16;
        const rr = r + (rand() - 0.5) * 0.05;
        const twist = rand() * 6;
        const n = 3 + Math.floor(rand() * 2);
        const gap = ri === 0 && i === 6;
        const { p, n: up } = onDome(rr, a);
        if (!gap) {
          cushions.push({
            position: p.clone().addScaledVector(up, -0.046),
            up,
            spin: twist,
            scale: new THREE.Vector3(size * 1.55, 0.03, size * 1.55),
            color: rand() > 0.5 ? '#4f9a4a' : '#5fa852',
          });
        }
        for (let j = 0; j < n; j++) {
          const q = onDome(rr + Math.cos(twist + j * 2.1) * size * 0.75, a + (Math.sin(twist + j * 2.1) * size * 0.75) / rr);
          const hue = hues[Math.floor(rand() * hues.length)];
          if (gap) continue;
          blooms.push({
            position: q.p.clone().addScaledVector(q.n, -0.03),
            up: q.n,
            scale: new THREE.Vector3(size * 0.56, 0.028, size * 0.56),
            color: hue,
          });
          hearts.push({ position: q.p.clone().addScaledVector(q.n, -0.012), scale: 0.011, color: '#eec35a' });
        }
      }
    });
    // Round enough to read as cushions of leaves, not eight-sided
    // counters; the flowers on them are a few pixels each and get by on
    // fewer sides (135 of them were a twelfth of the whole board's triangles).
    kit.scatter(new THREE.SphereGeometry(1, 12, 5), kit.std('#ffffff', { rough: 0.85 }), cushions);
    kit.scatter(new THREE.SphereGeometry(1, 8, 4), kit.std('#ffffff', { rough: 0.6 }), blooms);
    kit.scatter(new THREE.SphereGeometry(1, 6, 4), kit.std('#ffffff', { rough: 0.6 }), hearts);
    // The dahlia on the top: a short stem, two leaves, two rounds of petals.
    const top = MOUND_TOP - 0.05;
    const green = kit.std('#4f9a4a', { rough: 0.85 });
    kit.mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.16, 6), green, [0, top + 0.07, 0], { flags: { crown: true } });
    for (const s of [-1, 1]) {
      kit.mesh(new THREE.SphereGeometry(1, 8, 5), green, [s * 0.1, top + 0.05, s * 0.03], {
        rot: [0, s * 0.4, s * -0.35],
        scale: [0.1, 0.012, 0.05],
        flags: { crown: true },
      });
    }
    const petals: Item[] = [];
    for (const [count, reach, tip, hue, y] of [
      [11, 0.135, 0.5, '#f29a7a', 0.15],
      [8, 0.085, 0.85, '#f6b094', 0.168],
    ] as const) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (count === 8 ? 0.3 : 0);
        petals.push({
          position: new THREE.Vector3(Math.cos(a) * reach, top + y, Math.sin(a) * reach),
          up: new THREE.Vector3(-Math.cos(a) * tip, 1, -Math.sin(a) * tip).normalize(),
          spin: -a,
          scale: new THREE.Vector3(reach * 0.62, 0.014, 0.042),
          color: hue,
        });
      }
    }
    kit.scatter(new THREE.SphereGeometry(1, 8, 5), kit.std('#ffffff', { rough: 0.55 }), petals, { crown: true });
    kit.mesh(new THREE.SphereGeometry(0.055, 10, 6), kit.std('#eec35a', { rough: 0.7 }), [0, top + 0.172, 0], {
      scale: [1, 0.6, 1],
      flags: { crown: true },
    });
  },

  /*
    Lighthouse Point's bump (Rumble & Rain, 11 Dec 2026): a coil of
    thick rope. ONE rope, wound from the floor up to the crown in six
    turns that lie against each other, its three strands twisting along
    it and the hollows between the turns in shadow. The end comes up
    out of the middle, whipped with tarred twine, and is tucked back
    into an eye. Everything a die can touch follows the dome: the rope's
    middle runs a rope's thickness inside the sphere.
  */
  ropePile: (kit, look) => {
    const thick = 0.082;
    const turns = 6.3;
    const run = FIT_R - thick * 1.03;
    const from = THETA_FLOOR - 0.045;
    const to = 0.13;
    const along = 300;
    const round = 7;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const polar = from + (to - from) * u;
      const turn = u * turns * Math.PI * 2 + 0.6;
      points.push(new THREE.Vector3(run * Math.sin(polar) * Math.cos(turn), C + run * Math.cos(polar), run * Math.sin(polar) * Math.sin(turn)));
    }
    const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), along, thick, round, false);
    // The lay of the rope: three strands, light and dark, winding along
    // it; darker underneath, where each turn sits in the last one's shadow.
    //
    // And the shape of the PILE, painted in, because the light cannot
    // show it: every turn is a small round thing with its own bright
    // top, so from the game's camera, straight above, six turns lit
    // alike were a rope mat lying flat on the deck. Each turn is as
    // bright as a smooth dome would be where it lies: brightest at the
    // crown, falling away down the sides, and a good deal darker on the
    // side turned from the board's key light (which is over +x and +z).
    const normal = rope.getAttribute('normal');
    const place = rope.getAttribute('position');
    const colors = new Float32Array(normal.count * 3);
    const light = new THREE.Color(look.color);
    const dark = mixed(look.color, '#7a6238', 0.55);
    const umber = new THREE.Color('#7a5526');
    const shade = new THREE.Color();
    const floorUp = -C / R;
    for (let i = 0; i <= along; i++) {
      for (let j = 0; j <= round; j++) {
        const k = i * (round + 1) + j;
        const strand = 0.5 + 0.5 * Math.sin((j / round) * Math.PI * 2 * 3 + i * 1.15);
        // Which way the dome faces here, from the middle of the sphere it is cut from.
        const dx = place.getX(k);
        const dy = place.getY(k) - C;
        const dz = place.getZ(k);
        const far = Math.hypot(dx, dy, dz) || 1;
        const high = smooth(floorUp, 1, dy / far);
        const toLight = (dx * 0.64 + dz * 0.77) / far;
        const pile = (0.5 + 0.5 * high) * (1 + 0.32 * toLight);
        const lit = (0.62 + 0.38 * Math.max(0, normal.getY(k) * 0.6 + 0.4)) * pile;
        // Hemp in shade goes brown, not grey.
        shade
          .copy(dark)
          .lerp(light, smooth(0.25, 0.75, strand))
          .lerp(umber, Math.max(0, Math.min(1, 1 - pile)) * 0.4)
          .multiplyScalar(lit);
        colors[k * 3] = shade.r;
        colors[k * 3 + 1] = shade.g;
        colors[k * 3 + 2] = shade.b;
      }
    }
    rope.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    kit.mesh(rope, kit.std('#ffffff', { painted: true, rough: look.roughness }));
    // What shows between the turns: the dark inside of the coil.
    kit.mesh(domeGeometry(24, 8, 0, 0.86), kit.std('#5e4f36', { rough: 1 }), [0, C, 0]);
    // The end, standing out of the middle: whipped, and tucked into an eye.
    const hemp = kit.std(look.color, { rough: look.roughness });
    const twine = kit.std('#3a3f46', { rough: 0.8 });
    kit.mesh(new THREE.CylinderGeometry(thick * 0.8, thick * 0.86, 0.2, 8), hemp, [0.03, MOUND_TOP + 0.05, -0.02], {
      rot: [0.25, 0, -0.3],
      flags: { crown: true },
    });
    kit.mesh(new THREE.CylinderGeometry(thick * 0.92, thick * 0.92, 0.075, 8), twine, [0.04, MOUND_TOP + 0.085, -0.028], {
      rot: [0.25, 0, -0.3],
      flags: { crown: true },
    });
    kit.mesh(new THREE.TorusGeometry(0.105, thick * 0.6, 6, 16), hemp, [0.1, MOUND_TOP + 0.2, -0.06], {
      rot: [0.5, 0.7, 0.2],
      flags: { crown: true },
    });
  },

  /*
    Rainforest Falls' bump (Rumble & Rain, 11 Dec 2026): a mossy log. A
    big limb came down across a hummock long ago and has sagged over it
    since, so it lies the whole way across: from above, which is where
    this camera is, a log lying over a mound. One end has gone into the
    ground; the other stops short, sawn. It has cracked through in two
    places where it bent. Bark in furrows, moss in patches along its back
    and in cushions on it, a sawn-off stub, a troop of mushrooms and a
    tree frog; fern fronds lie round the foot of the hummock. The log is
    one tube whose middle runs its own thickness inside the sphere, so
    everything a die can touch follows the dome.
  */
  mossyLog: (kit, look) => {
    const rand = rng(457);
    // Which way the log lies across the hummock.
    const lie = 0.52;
    const ax = Math.cos(lie);
    const az = Math.sin(lie);
    // The hummock: moss in two greens, darker at the foot and in the log's shadow.
    const hummock = paintVertices(domeGeometry(30, 10, 0, 0.88), (p) => {
      const high = (p.y + C) / MOUND_TOP;
      const off = Math.abs(-p.x * az + p.z * ax);
      const shadow = 1 - smooth(0.2, 0.42, off);
      const tuft = 0.5 + 0.5 * Math.sin(p.x * 23 + Math.sin(p.z * 19) * 2) * Math.sin(p.z * 17 + 1.3);
      return mixed(look.color, '#365c2c', Math.min(1, 0.16 + Math.max(0, 0.56 - high * 0.6) + shadow * 0.45 + tuft * 0.22 + rand() * 0.05));
    });
    kit.mesh(hummock, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // Its surface: cushions of moss, each its own size and green, so the
    // hummock is a heap of the stuff and not a ball.
    const cushions = domeSpots(461, 34, 0.12, 0.84)
      .filter(({ p }) => Math.abs(-p.x * az + p.z * ax) > 0.27)
      .map(({ p, n, rand: r }) => {
        const big = 0.09 + r() * 0.1;
        return {
          position: p,
          up: n,
          spin: r() * 6,
          scale: new THREE.Vector3(big * (1.1 + r() * 0.4), 0.035 + big * 0.22, big),
          color: mixed(look.color, r() > 0.5 ? '#8bb04f' : '#4c7a36', 0.25 + r() * 0.6),
        };
      });
    kit.scatter(new THREE.SphereGeometry(1, 10, 6), kit.std('#ffffff', { rough: 1 }), cushions);

    // The log, over the top from one side of the dome to the other.
    const thick = 0.21;
    const run = FIT_R - thick * 1.03;
    const from = -(THETA_FLOOR + 0.07);
    const to = THETA_FLOOR - 0.3;
    const along = 72;
    const round = 12;
    const spine: THREE.Vector3[] = [];
    for (let i = 0; i <= 36; i++) {
      const polar = from + ((to - from) * i) / 36;
      spine.push(new THREE.Vector3(run * Math.sin(polar) * ax, C + run * Math.cos(polar), run * Math.sin(polar) * az));
    }
    const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spine), along, thick, round, false);
    const normal = trunk.getAttribute('normal');
    const colors = new Float32Array(normal.count * 3);
    const shade = new THREE.Color();
    const barkLight = new THREE.Color('#8a6c4a');
    const barkDark = new THREE.Color('#57432e');
    const wood = new THREE.Color('#d2b182');
    const rot = new THREE.Color('#33261a');
    const mossA = new THREE.Color('#5f8a3c');
    const mossB = new THREE.Color('#86a94f');
    // Where it has cracked through, as a share of its length.
    const CRACKS = [0.3, 0.66];
    for (let i = 0; i <= along; i++) {
      const u = i / along;
      for (let j = 0; j <= round; j++) {
        const k = i * (round + 1) + j;
        const up = normal.getY(k);
        // Furrows along it, wandering a little.
        const furrow = 0.5 + 0.5 * Math.sin((j / round) * Math.PI * 2 * 5 + Math.sin(u * 23) * 1.4);
        shade.copy(barkDark).lerp(barkLight, smooth(0.2, 0.8, furrow));
        // Moss on its back, in patches of their own shape.
        const patch = 0.5 + 0.5 * Math.sin(u * 31 + j * 0.9) * Math.sin(u * 13 - 1.1 + j * 0.4);
        const green = smooth(0.35, 0.75, up) * smooth(0.36, 0.62, patch);
        shade.lerp(patch > 0.7 ? mossB : mossA, green * 0.92);
        // The cracks: a dark gap, and pale torn wood either side of it.
        for (const crack of CRACKS) {
          const d = Math.abs(u - crack + Math.sin(j * 2.1) * 0.006);
          if (d < 0.011) shade.copy(rot);
          else if (d < 0.03) shade.lerp(wood, 0.75 * (1 - (d - 0.011) / 0.019));
        }
        // The sawn end: pale wood, the bark come away from it.
        if (u > 0.965) shade.copy(wood).multiplyScalar(0.92 + 0.08 * furrow);
        // Darker underneath, where it lies in the wet.
        shade.multiplyScalar(0.72 + 0.28 * smooth(-0.4, 0.5, up));
        colors[k * 3] = shade.r;
        colors[k * 3 + 1] = shade.g;
        colors[k * 3 + 2] = shade.b;
      }
    }
    trunk.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    kit.mesh(trunk, kit.std('#ffffff', { painted: true, rough: 0.95 }));
    // The sawn end's face: rings, on a disc set into the end of the tube.
    const endPolar = to;
    const endAt = new THREE.Vector3(run * Math.sin(endPolar) * ax, C + run * Math.cos(endPolar), run * Math.sin(endPolar) * az);
    const rings = paintVertices(new THREE.CircleGeometry(thick * 0.96, 14), (p) =>
      mixed('#d6b47a', '#9c7448', (Math.sin(Math.hypot(p.x, p.y) * 95) * 0.5 + 0.5) * 0.8),
    );
    rings.lookAt(new THREE.Vector3(Math.cos(endPolar) * ax, -Math.sin(endPolar), Math.cos(endPolar) * az));
    kit.mesh(rings, kit.std('#ffffff', { painted: true, rough: 0.9, side: THREE.DoubleSide }), [endAt.x, endAt.y, endAt.z]);
    // Cushions of moss on its back, clear of the mushrooms and the frog.
    const moss: Item[] = [];
    for (const polar of [-0.78, -0.62, -0.42, 0.34, 0.48]) {
      for (let m = 0; m < 3; m++) {
        const lean = (m - 1) * 0.07 + (rand() - 0.5) * 0.03;
        const p = new THREE.Vector3(FIT_R * Math.sin(polar + lean), FIT_R * Math.cos(polar + lean), 0);
        const across = (rand() - 0.5) * 0.14;
        const n = new THREE.Vector3(p.x * ax - across * az, p.y, p.x * az + across * ax).normalize();
        const big = 0.05 + rand() * 0.04;
        moss.push({
          position: new THREE.Vector3(n.x * FIT_R, C + n.y * FIT_R, n.z * FIT_R),
          up: n,
          scale: new THREE.Vector3(big * 1.3, 0.03 + big * 0.35, big),
          spin: rand() * 3,
          color: rand() > 0.5 ? '#739a44' : '#5f8a3c',
        });
      }
    }
    kit.scatter(new THREE.SphereGeometry(1, 9, 6), kit.std('#ffffff', { rough: 1 }), moss);
    // A branch stub, sawn off, standing out of it.
    kit.mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.13, 7), kit.std('#6f573c', { rough: 0.95 }), [-ax * 0.2 + az * 0.05, MOUND_TOP + 0.02, -az * 0.2 - ax * 0.05], {
      rot: [0.25, 0, 0.3],
      flags: { crown: true },
    });
    kit.mesh(new THREE.CircleGeometry(0.044, 8), kit.std('#d2b182', { rough: 0.9, side: THREE.DoubleSide }), [-ax * 0.2 + az * 0.05 - 0.02, MOUND_TOP + 0.088, -az * 0.2 - ax * 0.05 + 0.016], {
      rot: [-Math.PI / 2 + 0.25, 0, 0.3],
      flags: { crown: true },
    });
    // A troop of mushrooms on the side of the log that faces the player.
    const stalks: Item[] = [];
    const caps: Item[] = [];
    for (const [along, h] of [[-0.14, 0.11], [-0.04, 0.075], [0.07, 0.13], [0.16, 0.06]] as const) {
      const x = ax * along - az * 0.12;
      const z = az * along + ax * 0.12;
      const y = MOUND_TOP - 0.05;
      stalks.push({ position: new THREE.Vector3(x, y + h / 2, z), scale: new THREE.Vector3(0.014, h, 0.014), color: '#f1e9d4' });
      caps.push({ position: new THREE.Vector3(x, y + h, z), scale: new THREE.Vector3(0.04 + h * 0.22, 0.026, 0.04 + h * 0.22), color: h > 0.1 ? '#c9945a' : '#e6c898' });
    }
    kit.scatter(new THREE.CylinderGeometry(1, 1.2, 1, 5), kit.std('#ffffff', { rough: 0.8 }), stalks, { crown: true });
    kit.scatter(new THREE.SphereGeometry(1, 9, 5), kit.std('#ffffff', { rough: 0.7 }), caps, { crown: true });
    // The frog: lime, with its two red eyes on top of its head.
    const fx = ax * 0.2 + az * 0.03;
    const fz = az * 0.2 - ax * 0.03;
    const fy = MOUND_TOP - 0.02;
    kit.scatter(
      new THREE.SphereGeometry(1, 9, 6),
      kit.std('#ffffff', { rough: 0.45 }),
      [
        { position: new THREE.Vector3(fx, fy + 0.028, fz), spin: -lie, scale: new THREE.Vector3(0.062, 0.03, 0.045), color: '#8fce3a' },
        { position: new THREE.Vector3(fx + ax * 0.05, fy + 0.034, fz + az * 0.05), scale: new THREE.Vector3(0.036, 0.026, 0.036), color: '#9bd648' },
        { position: new THREE.Vector3(fx + ax * 0.058 - az * 0.024, fy + 0.058, fz + az * 0.058 + ax * 0.024), scale: 0.015, color: '#e8562a' },
        { position: new THREE.Vector3(fx + ax * 0.058 + az * 0.024, fy + 0.058, fz + az * 0.058 - ax * 0.024), scale: 0.015, color: '#e8562a' },
        { position: new THREE.Vector3(fx - ax * 0.03 - az * 0.05, fy + 0.012, fz - az * 0.03 + ax * 0.05), scale: new THREE.Vector3(0.03, 0.012, 0.022), color: '#f29a3c' },
        { position: new THREE.Vector3(fx - ax * 0.03 + az * 0.05, fy + 0.012, fz - az * 0.03 - ax * 0.05), scale: new THREE.Vector3(0.03, 0.012, 0.022), color: '#f29a3c' },
      ],
      { crown: true },
    );
    // Two small ferns at the foot of the hummock, one each side of the log:
    // four fronds each, fanned out and lying back against the moss.
    const fronds: Item[] = [];
    for (const [bearing, reach] of [[lie + 1.35, 0.66], [lie - 1.9, 0.7]] as const) {
      const { p, n } = onDome(reach, bearing);
      for (let i = 0; i < 4; i++) {
        const fan = (i - 1.5) * 0.55;
        fronds.push({
          position: p.clone(),
          up: n,
          spin: -bearing + Math.PI / 2 + fan,
          scale: new THREE.Vector3(0.1, 1, 0.3 + rand() * 0.08),
          color: i % 2 ? '#2f7a40' : '#3f8f46',
        });
      }
    }
    kit.scatter(leafShape(), kit.std('#ffffff', { side: THREE.DoubleSide, rough: 0.8 }), fronds);
  },

  /*
    Panda Grove's bump (Bamboo & Blossom, 11 Dec 2026): the leaves that
    were raked off the gravel, in a heap. Bamboo leaves, so long and
    narrow, and every age from this morning's green to straw; under
    them last week's, gone brown and packed down. A panda has been at
    it since: the stalk it was eating is lying across the top, bitten
    pale at one end, with two leaves still on it.

    The Autumn Woods' pile is round orange leaves; this one is lances,
    green and straw, and has somebody's lunch on it.
  */
  bambooLeaves: (kit, look) => {
    const rand = rng(641);
    const under = paintVertices(domeGeometry(28, 10, 0, 0.94), (c) =>
      mixed('#8f8a55', '#6c6840', Math.max(0, 0.62 - (c.y + C) * 1.15) + rand() * 0.12),
    );
    kit.mesh(under, kit.std('#ffffff', { painted: true, rough: 1 }), [0, C, 0]);
    const hues = [look.color, look.color, '#c6b878', '#8f9c54', '#d6c890', '#7f8c4a', '#b7bf70', '#9aab5c', '#e0d6a4'];
    const leaves = domeSpots(642, 150, 0, 0.87).map(({ p, n, rand: r }) => ({
      position: p,
      // Lying on the heap, but none of them quite flat to it.
      up: n.clone().add(new THREE.Vector3(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.55)).normalize(),
      spin: r() * Math.PI * 2,
      scale: new THREE.Vector3(0.12 + r() * 0.06, 1, 0.3 + r() * 0.14),
      color: hues[Math.floor(r() * hues.length)],
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { rough: look.roughness, side: THREE.DoubleSide }), leaves);
    // The stalk across the top: two joints, a bitten end, a cut end.
    const lay: [number, number, number] = [0, 0.5, Math.PI / 2 - 0.08];
    // A point `along` the stalk from its middle, the way `lay` turns it.
    const at = (along: number, lift = 0): [number, number, number] => [
      0.02 - Math.cos(0.5) * Math.cos(0.08) * along,
      MOUND_TOP + 0.045 + lift + Math.sin(0.08) * along,
      -0.01 + Math.sin(0.5) * Math.cos(0.08) * along,
    ];
    const cane = kit.std('#8fb055', { rough: 0.5 });
    const joint = kit.std('#5f8a3a', { rough: 0.6 });
    const bitten = kit.std('#ece6c0', { rough: 0.7 });
    kit.mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.46, 8), cane, at(0), { rot: lay, flags: { crown: true } });
    for (const s of [-0.09, 0.1]) kit.mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.016, 8), joint, at(s), { rot: lay, flags: { crown: true } });
    kit.mesh(new THREE.CylinderGeometry(0.03, 0.037, 0.03, 8), bitten, at(0.24), { rot: lay, flags: { crown: true } });
    kit.mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.012, 8), bitten, at(-0.233), { rot: lay, flags: { crown: true } });
    const fresh = [0, 1].map((i) => ({
      position: new THREE.Vector3(...at(-0.16 + i * 0.03, 0.035)),
      up: new THREE.Vector3(i ? 0.5 : -0.4, 1, 0.3).normalize(),
      spin: 2.2 + i * 1.5,
      scale: new THREE.Vector3(0.14, 1, 0.3),
      color: i ? '#6fa64a' : '#86b356',
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { rough: 0.7, side: THREE.DoubleSide }), fresh, { crown: true });
  },

  /*
    Lotus Pond's bump (Bamboo & Blossom, 11 Dec 2026): a heap of stepping
    stones, the round flat ones that are laid across a pond to walk on,
    piled up as they would be before anybody has laid them. Fourteen of
    them in every size, grey and grey-green and one of warm sandstone,
    lying on the mound at the slant of the ground under each, with dark
    moss packed in the gaps and green at the edges of a few. A lotus bud
    stands up out of the crack at the top, and a pink petal has dropped
    on a stone beside it.
  */
  steppingStones: (kit, look) => {
    const rand = rng(641);
    const moss = paintVertices(domeGeometry(28, 10, 0, 0.93), (c) =>
      mixed('#3f5f44', '#2a4438', Math.min(1, Math.max(0, (c.y + C) * 0.5)) + rand() * 0.12),
    );
    kit.mesh(moss, kit.std('#ffffff', { painted: true, rough: 1 }), [0, C, 0]);
    // Stones, packed in by hand: each one is tried at a random place and kept if it does not sit on another.
    const tones = [look.color, '#c9c7b8', '#b4b6a8', '#d6d2c0', '#c4b896', '#a9ad9e', '#bfc0b2'];
    const placed: { x: number; z: number; r: number }[] = [];
    const stones: Item[] = [];
    const caps: Item[] = [];
    // The biggest lies on the very top; the rest get smaller as they are fitted in round it.
    const sizes = [0.27, 0.235, 0.22, 0.21, 0.195, 0.18, 0.165, 0.15, 0.14, 0.13, 0.12, 0.11, 0.1, 0.095, 0.09, 0.085, 0.08];
    for (const r of sizes) {
      for (let tries = 0; tries < 90; tries++) {
        const d = placed.length === 0 ? 0.04 : Math.sqrt(rand()) * (0.84 - r * 0.6);
        const a = rand() * Math.PI * 2;
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r - 0.012)) continue;
        placed.push({ x, z, r });
        const { p, n } = onDome(d, a);
        const flat = 0.3 + rand() * 0.14;
        stones.push({
          position: p.clone().addScaledVector(n, -r * flat * 0.2),
          up: n,
          spin: rand() * 6,
          scale: new THREE.Vector3(r, r * flat, r * (0.86 + rand() * 0.2)),
          color: tones[placed.length === 4 ? 4 : Math.floor(rand() * (tones.length - 1))],
        });
        // Moss at the edge of one in three, on the side away from the light.
        if (rand() > 0.62) {
          caps.push({
            position: p.clone().addScaledVector(n, r * flat * 0.62).add(new THREE.Vector3(-r * 0.38, 0, r * 0.3)),
            up: n,
            spin: rand() * 6,
            scale: new THREE.Vector3(r * 0.5, r * flat * 0.34, r * 0.34),
            color: rand() > 0.5 ? '#5f8a4a' : '#4f7a42',
          });
        }
        break;
      }
    }
    kit.scatter(new THREE.CylinderGeometry(1, 0.88, 1, 11), kit.std('#ffffff', { rough: 0.9 }), stones);
    kit.scatter(new THREE.SphereGeometry(1, 8, 5), kit.std('#ffffff', { rough: 0.95 }), caps);
    // The bud: a stem, a green cup, and pink petals folded together to a point.
    const top = MOUND_TOP - 0.03;
    kit.mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.2, 6), kit.std('#5f8a4a', { rough: 0.8 }), [0.02, top + 0.09, -0.01], {
      rot: [0.12, 0, -0.08],
      flags: { crown: true },
    });
    const petals: Item[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      petals.push({
        position: new THREE.Vector3(0.012 + Math.cos(a) * 0.026, top + 0.245, -0.025 + Math.sin(a) * 0.026),
        up: new THREE.Vector3(-Math.cos(a) * 0.22, 1, -Math.sin(a) * 0.22).normalize(),
        scale: new THREE.Vector3(0.036, 0.1, 0.036),
        color: i % 2 ? '#f2b0c4' : '#f8c8d6',
      });
    }
    kit.scatter(new THREE.ConeGeometry(1, 1, 5), kit.std('#ffffff', { rough: 0.55 }), petals, { crown: true });
    kit.mesh(new THREE.SphereGeometry(0.036, 8, 5), kit.std('#5f8a4a', { rough: 0.8 }), [0.012, top + 0.19, -0.025], { scale: [1, 0.7, 1], flags: { crown: true } });
    // A petal that has come off, lying on a stone.
    const fall = onDome(0.34, 2.4);
    kit.mesh(new THREE.SphereGeometry(1, 8, 5), kit.std('#f4bfce', { rough: 0.6 }), fall.p.clone().addScaledVector(fall.n, 0.012).toArray() as [number, number, number], {
      rot: [0.1, 0.9, 0.1],
      scale: [0.075, 0.008, 0.032],
    });
  },
  /*
    The Jousting Field's hay pile (Shield & Scale, 13 Dec 2026): loose
    hay forked into a heap for the horses, not the farm's neat stack.
    Shaggy all over, darker where it is trodden at the foot, stalks
    sticking out every way; a knight has put his helm down on the top,
    plume and all, and a carrot for his horse beside it.
  */
  hayPile: (kit, look) => {
    const rand = rng(701);
    const heap = paintVertices(domeGeometry(34, 12, 0, 0.94), (c) => {
      const up = Math.min(1, Math.max(0, (c.y + C) / MOUND_TOP));
      return mixed('#a8843a', look.color, 0.25 + up * 0.6 + rand() * 0.25);
    });
    kit.mesh(heap, kit.std('#ffffff', { painted: true, rough: 1 }), [0, C, 0]);
    // Forkfuls: long locks of hay lying down the heap from the top, each a little off the line.
    const locks = domeSpots(702, 90, 0.12, 0.84).map(({ p, n, rand: r }) => {
      const down = new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.9 + r() * 0.5).add(new THREE.Vector3(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.9));
      return {
        position: p.clone().addScaledVector(n, -0.012),
        up: down.addScaledVector(n, 0.25).normalize(),
        spin: r() * 6,
        scale: new THREE.Vector3(0.9 + r() * 0.8, 0.7 + r() * 0.6, 0.5 + r() * 0.5),
        color: mixed('#f0d98c', '#b58c3a', r()),
      };
    });
    kit.scatter(new THREE.BoxGeometry(0.032, 0.34, 0.012), kit.std('#ffffff', { rough: 1 }), locks);
    // Stalks, lying every way across the heap and sticking out of it.
    const straws = domeSpots(703, 380, 0.04, 0.87).map(({ p, n, rand: r }) => ({
      position: p,
      up: new THREE.Vector3(r() - 0.5, r() * 0.2, r() - 0.5).multiplyScalar(3.2).add(n).normalize(),
      spin: r() * 6,
      scale: new THREE.Vector3(1, 0.6 + r() * 0.9, 1),
      color: ['#f6e3a0', '#dcbc60', '#a8843a', '#eed27c', '#c9a44c'][Math.floor(r() * 5)],
    }));
    kit.scatter(new THREE.BoxGeometry(0.009, 0.4, 0.006), kit.std('#ffffff', { rough: 1 }), straws);
    // The helm, set down a little askew: a steel barrel with a rounded top, a dark slit to see through,
    // a brass band round the brow and a navy plume lying back from the crest.
    const top = MOUND_TOP - 0.04;
    const steel = kit.std('#b4bcc6', { rough: 0.3, metal: 0.7 });
    const brass = kit.std('#c9a23d', { rough: 0.4, metal: 0.5 });
    const crown = { flags: { crown: true } };
    const [hx, hz] = [0.02, 0.0];
    kit.mesh(new THREE.CylinderGeometry(0.14, 0.152, 0.2, 16), steel, [hx, top + 0.1, hz], crown);
    kit.mesh(new THREE.SphereGeometry(0.14, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel, [hx, top + 0.2, hz], { ...crown, scale: [1, 0.6, 1] });
    kit.mesh(new THREE.CylinderGeometry(0.146, 0.149, 0.03, 16), brass, [hx, top + 0.178, hz], crown);
    // The slit he sees through: a dark band round the front, and the ridge down the nose.
    kit.mesh(new THREE.CylinderGeometry(0.1475, 0.149, 0.03, 10, 1, true, -0.95, 1.9), kit.std('#20242c', { rough: 0.9, side: THREE.DoubleSide }), [hx, top + 0.128, hz], crown);
    kit.mesh(new THREE.BoxGeometry(0.022, 0.17, 0.02), brass, [hx, top + 0.095, hz + 0.146], crown);
    const plume = kit.std('#8c3a44', { rough: 0.85 });
    kit.mesh(new THREE.SphereGeometry(0.06, 10, 7), plume, [hx, top + 0.31, hz - 0.01], { scale: [0.7, 1.3, 0.9], flags: { crown: true } });
    kit.mesh(new THREE.SphereGeometry(0.056, 10, 7), plume, [hx - 0.02, top + 0.35, hz - 0.09], { rot: [-0.7, 0.2, 0], scale: [0.65, 1.2, 1.5], flags: { crown: true } });
    kit.mesh(new THREE.SphereGeometry(0.046, 8, 6), kit.std('#efe6cf', { rough: 0.85 }), [hx - 0.05, top + 0.33, hz - 0.2], { rot: [-1.2, 0.2, 0], scale: [0.6, 1, 1.5], flags: { crown: true } });
    // The carrot: for the hobby horse.
    const lie = onDome(0.3, 0.9);
    kit.mesh(new THREE.ConeGeometry(0.03, 0.17, 7), kit.std('#d98a3c', { rough: 0.7 }), lie.p.clone().addScaledVector(lie.n, 0.02).toArray() as [number, number, number], { rot: [Math.PI / 2 - 0.3, 0, 1.1] });
    kit.mesh(new THREE.ConeGeometry(0.028, 0.07, 5), kit.std('#5f9a45', { rough: 0.8 }), lie.p.clone().addScaledVector(lie.n, 0.02).add(new THREE.Vector3(0.09, 0.02, 0.045)).toArray() as [number, number, number], { rot: [-Math.PI / 2 + 0.3, 0, 1.1] });
  },

  /*
    Dragon's Peak's bump (Shield & Scale, 13 Dec 2026): the gold heap.
    Not the beach's chest of treasure: this is a dragon's, and a
    dragon keeps coins. A mound of them lying every way up, bright on
    the side the sun is on, a long string of pearls trailing round it
    from the top, a goblet tipped over half way down with the dark of
    its inside showing, a few points of quartz the dragon liked the
    look of, and on the very top a crown, set down crooked.
  */
  goldHeap: (kit, look) => {
    const rand = rng(881);
    const heap = paintVertices(domeGeometry(30, 10, 0, 0.93), (c) => {
      const up = Math.min(1, Math.max(0, (c.y + C) / MOUND_TOP));
      return mixed('#a87a24', look.color, 0.2 + up * 0.5 + rand() * 0.2);
    });
    kit.mesh(heap, kit.std('#ffffff', { painted: true, rough: 0.45, metal: 0.2 }), [0, C, 0]);
    // The coins: thick on the heap, each tipped a little off the slope it lies on.
    const gold = ['#f0c445', '#ffd95e', '#e0ae38', '#ffe27a', '#d6a232'];
    const coins = domeSpots(882, 150, 0.03, 0.87).map(({ p, n, rand: r }) => ({
      position: p,
      up: n.clone().add(new THREE.Vector3(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.9)).normalize(),
      spin: r() * 6,
      scale: 0.85 + r() * 0.4,
      color: gold[Math.floor(r() * gold.length)],
    }));
    kit.scatter(new THREE.CylinderGeometry(0.068, 0.068, 0.016, 10), kit.std('#ffffff', { rough: 0.35, metal: 0.25, emissive: '#6a4c08', glow: 0.22 }), coins);
    // Pearls: one string, from near the top round the heap and down to the floor.
    const pearls = Array.from({ length: 26 }, (_, i) => {
      const r = 0.2 + i * 0.026;
      const a = 0.6 + i * 0.16 + Math.sin(i * 0.7) * 0.08;
      const { p, n } = onDome(Math.min(r, 0.86), a);
      return { position: p.addScaledVector(n, 0.004), scale: 1 };
    });
    kit.scatter(new THREE.SphereGeometry(0.024, 8, 6), kit.std('#f6f0e6', { rough: 0.3 }), pearls);
    // Quartz, three points of it, pushed into the gold.
    const quartz = [[0.5, 3.6], [0.62, 4.3], [0.42, 5.4]].map(([r, a], i) => {
      const { p, n } = onDome(r, a);
      return { position: p, up: n.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.4)).normalize(), spin: i, scale: new THREE.Vector3(0.9, 1 + i * 0.3, 0.9) };
    });
    kit.scatter(new THREE.ConeGeometry(0.05, 0.16, 6), kit.std('#cfe9f2', { rough: 0.18, flat: true, emissive: '#4aa0b8', glow: 0.3 }), quartz);
    // The goblet, on its side half way down, its mouth toward the player.
    const cup = new THREE.LatheGeometry(
      [[0.0, 0], [0.058, 0], [0.05, 0.014], [0.014, 0.022], [0.013, 0.085], [0.03, 0.1], [0.07, 0.19], [0.074, 0.2], [0.06, 0.196], [0.0, 0.12]].map(([r, y]) => new THREE.Vector2(r, y)),
      12,
    );
    const lie = onDome(0.5, 1.2);
    kit.mesh(cup, kit.std('#ffd95e', { rough: 0.35, metal: 0.25, emissive: '#6a4c08', glow: 0.22, side: THREE.DoubleSide }), lie.p.clone().addScaledVector(lie.n, 0.03).toArray() as [number, number, number], { rot: [1.25, 0.2, -0.5] });
    // The crown on the very top, crooked: a band, five points with a pearl on each, jewels round the band.
    const top = MOUND_TOP - 0.03;
    const crown = { flags: { crown: true } };
    const bright = kit.std('#ffd95e', { rough: 0.3, metal: 0.3, emissive: '#6a4c08', glow: 0.25, side: THREE.DoubleSide });
    kit.mesh(new THREE.CylinderGeometry(0.17, 0.155, 0.09, 18, 1, true), bright, [0.01, top + 0.05, 0], { ...crown, rot: [0.1, 0, 0.14] });
    kit.mesh(new THREE.TorusGeometry(0.158, 0.018, 6, 18), bright, [0.006, top + 0.012, 0], { ...crown, rot: [Math.PI / 2 + 0.1, 0.14, 0] });
    const points = Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      return { position: new THREE.Vector3(0.004 + Math.cos(a) * 0.162, top + 0.135 - Math.cos(a) * 0.022 + Math.sin(a) * 0.016, Math.sin(a) * 0.162), scale: 1.25 };
    });
    kit.scatter(new THREE.ConeGeometry(0.042, 0.1, 4), bright, points, { crown: true });
    kit.scatter(new THREE.SphereGeometry(0.026, 8, 6), kit.std('#f6f0e6', { rough: 0.3 }), points.map((q) => ({ position: q.position.clone().setY(q.position.y + 0.078), scale: 1 })), { crown: true });
    const jewels = Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + 0.93;
      return { position: new THREE.Vector3(0.012 + Math.cos(a) * 0.167, top + 0.052 - Math.cos(a) * 0.023 + Math.sin(a) * 0.016, Math.sin(a) * 0.167), color: i % 2 ? '#5ac8d8' : '#d05a78' };
    });
    kit.scatter(new THREE.SphereGeometry(0.024, 8, 6), kit.std('#ffffff', { rough: 0.2, emissive: '#303040', glow: 0.3 }), jewels, { crown: true });
  },
  /*
    Kite Hill's bump (Wind & Wings, 13 Dec 2026): the molehill. A heap
    of fresh earth thrown up through the turf: dark and damp, crumbly
    with clods, the grass it came up through still standing round its
    foot and a daisy or two bent over on it. And the mole itself looking
    out of the top: a velvet head, a pink snout, two big pink digging
    hands on the rim of its hole.
  */
  molehill: (kit, look) => {
    const rand = rng(931);
    const earth = paintVertices(domeGeometry(32, 12, 0, 0.95), (c) => {
      const up = Math.min(1, Math.max(0, (c.y + C) / MOUND_TOP));
      const out = Math.hypot(c.x, c.z);
      // Turf round the foot, earth above it, a paler dry crust toward the top.
      if (out > 0.74 + rand() * 0.06) return mixed('#4f8f40', '#62a24a', rand());
      return mixed('#4a3222', look.color, 0.2 + up * 0.5 + rand() * 0.3);
    });
    kit.mesh(earth, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // Clods, big and small, tumbled down it.
    const browns = ['#6b4a32', '#5a3c28', '#7d5a3e', '#4a3222', '#8a6848'];
    const clods = domeSpots(932, 110, 0.14, 0.76).map(({ p, n, rand: r }) => ({
      position: p.clone().addScaledVector(n, -0.01),
      up: n.clone().add(new THREE.Vector3(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.8)).normalize(),
      spin: r() * 6,
      scale: new THREE.Vector3(0.6 + r() * 0.9, 0.5 + r() * 0.5, 0.6 + r() * 0.9),
      color: browns[Math.floor(r() * browns.length)],
    }));
    kit.scatter(new THREE.IcosahedronGeometry(0.05, 0), kit.std('#ffffff', { rough: 1, flat: true }), clods);
    // Grass standing round the foot of it, leaning out.
    const blades = domeSpots(933, 70, 0.72, 0.85).map(({ p, n, rand: r }) => ({
      position: p,
      up: n.clone().add(new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.5 + r() * 0.6)).normalize(),
      spin: r() * 6,
      scale: new THREE.Vector3(1, 0.7 + r() * 0.7, 1),
      color: ['#5fa048', '#74b456', '#88c064', '#4f8f40'][Math.floor(r() * 4)],
    }));
    kit.scatter(new THREE.ConeGeometry(0.022, 0.16, 4), kit.std('#ffffff', { rough: 1 }), blades);
    // Three daisies it came up under, lying on the earth.
    const daisies = [[0.5, 0.7], [0.56, 2.6], [0.46, 4.4]].map(([r, a]) => {
      const { p, n } = onDome(r, a);
      return { position: p.addScaledVector(n, 0.006), up: n };
    });
    kit.scatter(new THREE.CylinderGeometry(0.06, 0.06, 0.008, 8), kit.std('#fbfaf2', { rough: 0.8 }), daisies);
    kit.scatter(new THREE.SphereGeometry(0.022, 7, 5), kit.std('#ecc94e', { rough: 0.7 }), daisies.map((d) => ({ position: d.position.clone().addScaledVector(d.up, 0.008) })));

    // The mole, looking out of the top toward the player: all of it within a hand of the middle.
    const top = MOUND_TOP - 0.03;
    const crown = { flags: { crown: true } };
    const velvet = kit.std('#4f4347', { rough: 0.95 });
    const pink = kit.std('#eeb0aa', { rough: 0.7 });
    // The hole it has come up through: a dark ring of earth thrown out round it.
    kit.mesh(new THREE.TorusGeometry(0.19, 0.05, 6, 14), kit.std('#3f2a1c', { rough: 1, flat: true }), [0, top + 0.01, 0], { ...crown, rot: [Math.PI / 2, 0, 0] });
    kit.mesh(new THREE.SphereGeometry(0.15, 14, 10), velvet, [0, top + 0.07, -0.01], { ...crown, scale: [1, 0.86, 1.05] });
    // The snout, lifted, with its nose; two bright eyes; the hands on the rim, four claws each.
    kit.mesh(new THREE.ConeGeometry(0.07, 0.15, 10), pink, [0, top + 0.13, 0.12], { ...crown, rot: [1.0, 0, 0] });
    kit.mesh(new THREE.SphereGeometry(0.03, 8, 6), kit.std('#d9788a', { rough: 0.5 }), [0, top + 0.175, 0.185], crown);
    const eye = kit.std('#1c1618', { rough: 0.3 });
    for (const s of [-1, 1]) {
      kit.mesh(new THREE.SphereGeometry(0.02, 7, 5), eye, [s * 0.062, top + 0.165, 0.075], crown);
      kit.mesh(new THREE.SphereGeometry(0.058, 9, 6), pink, [s * 0.17, top + 0.045, 0.1], { ...crown, rot: [0.3, s * 0.4, 0], scale: [1, 0.45, 1.25] });
    }
    const claws = [-1, 1].flatMap((s) =>
      [0, 1, 2, 3].map((i) => ({
        position: new THREE.Vector3(s * (0.135 + i * 0.024), top + 0.04, 0.165 - Math.abs(i - 1.5) * 0.012),
        up: new THREE.Vector3(s * (i - 1.5) * 0.25, -0.15, 1).normalize(),
      })),
    );
    kit.scatter(new THREE.ConeGeometry(0.009, 0.05, 5), kit.std('#f8ece0', { rough: 0.6 }), claws, { crown: true });
  },
  /*
    The Big Top's bump (Big Top & Boardwalk, 13 Dec 2026): the cannon,
    the one the human cannonball is fired from. Its carriage is the
    bump: a round drum painted in raspberry and cream panels with a
    navy band round the foot, a gold star on every cream panel. The
    barrel stands in the top of it, tipped toward the player so that
    the camera looks into its mouth: navy with gold bands, a wheel
    either side, and the cannonball's cream helmet just showing.
  */
  circusCannon: (kit, look) => {
    const panels = 12;
    const drum = paintFaces(domeGeometry(panels * 4, 12, 0, 0.985), (c) => {
      const up = c.y + C;
      if (up < 0.07) return col('#22305a');
      if (up < 0.1) return col('#c9a23d');
      if (up > MOUND_TOP - 0.035) return col('#22305a');
      if (up > MOUND_TOP - 0.06) return col('#c9a23d');
      const k = Math.floor(((Math.atan2(c.z, c.x) + Math.PI) / (Math.PI * 2)) * panels + 1e-4) % panels;
      return col(k % 2 === 0 ? look.color : '#efe6cf');
    });
    kit.mesh(drum, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // A gold star on every cream panel, half way down.
    const starGeo = new THREE.ShapeGeometry(starShape(5, 0.085, 0.036));
    starGeo.rotateX(-Math.PI / 2);
    const stars = Array.from({ length: panels / 2 }, (_, i) => {
      const { p, n } = onDome(0.6, ((i * 2 + 1.5) / panels) * Math.PI * 2 - Math.PI);
      return { position: p.addScaledVector(n, -0.004), up: n, spin: 0 };
    });
    kit.scatter(starGeo, kit.std('#c9a23d', { rough: 0.5, side: THREE.DoubleSide }), stars);

    // The cannon, in the top: everything within a hand of the middle.
    const crown = { flags: { crown: true } };
    const top = MOUND_TOP - 0.02;
    const tilt = 0.6;
    const along = (s: number, lift = 0): [number, number, number] => [0, top + 0.06 + Math.cos(tilt) * s + lift, -0.2 + Math.sin(tilt) * s];
    const barrel = paintFaces(
      new THREE.LatheGeometry(
        // A ring of the profile at every edge of a gold band: a band painted by face across one long facet came
        // out saw-toothed, half of each quad gold and half navy.
        [[0.001, 0], [0.14, 0], [0.175, 0.04], [0.175, 0.12], [0.145, 0.16], [0.1418, 0.27], [0.15, 0.275], [0.15, 0.325], [0.14, 0.33], [0.135, 0.5], [0.172, 0.53], [0.18, 0.62], [0.132, 0.62], [0.126, 0.53]].map(([r, y]) => new THREE.Vector2(r, y)),
        28,
      ),
      (c) => col(c.y < 0.125 || c.y > 0.505 || (c.y > 0.274 && c.y < 0.326) ? '#c9a23d' : '#22305a'),
    );
    kit.mesh(barrel, kit.std('#ffffff', { painted: true, rough: 0.45, metal: 0.15, side: THREE.DoubleSide }), along(0), { ...crown, rot: [tilt, 0, 0] });
    // The dark of the bore, and the cannonball looking out of it: a cream helmet with a raspberry stripe and goggles.
    kit.mesh(new THREE.CylinderGeometry(0.129, 0.129, 0.01, 18), kit.std('#1e1828', { rough: 1 }), along(0.54), { ...crown, rot: [tilt, 0, 0] });
    kit.mesh(new THREE.SphereGeometry(0.105, 16, 12), kit.std('#f6efdc', { rough: 0.4 }), along(0.58), crown);
    kit.mesh(new THREE.SphereGeometry(0.107, 16, 12), kit.std(look.color, { rough: 0.5 }), along(0.58), { ...crown, scale: [0.3, 1.01, 1.01] });
    const goggles = [-1, 1].map((s) => ({ position: new THREE.Vector3(s * 0.045, along(0.58)[1] + 0.045, along(0.58)[2] + 0.085), up: new THREE.Vector3(0, 0.5, 0.86).normalize() }));
    kit.scatter(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), kit.std('#22305a', { rough: 0.3 }), goggles, { crown: true });
    // The trunnion block it sits in, and a wheel either side.
    kit.mesh(new THREE.BoxGeometry(0.5, 0.12, 0.36), kit.std('#8a6440', { rough: 0.8 }), [0, top + 0.04, -0.1], crown);
    const wheels = [-1, 1].map((s) => ({ position: new THREE.Vector3(s * 0.27, top + 0.14, -0.1), up: new THREE.Vector3(s, 0, 0) }));
    const wheel = new THREE.TorusGeometry(0.145, 0.03, 6, 18);
    wheel.rotateX(Math.PI / 2);
    kit.scatter(wheel, kit.std(look.color, { rough: 0.6 }), wheels, { crown: true });
    kit.scatter(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 8), kit.std('#c9a23d', { rough: 0.5 }), wheels.map((w) => ({ position: w.position.clone(), up: w.up })), { crown: true });
    const spokes = wheels.flatMap((w) => [0, 1, 2].map((i) => ({ position: w.position.clone(), up: new THREE.Vector3(0, Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)) })));
    kit.scatter(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 5), kit.std('#c9a23d', { rough: 0.5 }), spokes, { crown: true });
  },
  /*
    The Seaside Fair's bump (Big Top & Boardwalk, 13 Dec 2026): the
    sandcastle. Not Treasure Beach's, which is a keep with tiers and
    battlements: this is what a child makes on a pier with one pail of
    sand. A patted heap, damp and darker round the foot, finger grooves
    raked down it, shells and a starfish pressed into the sides; one
    pail-shaped tower turned out on the top with a paper windmill stuck
    in it; the spade left standing beside the tower and the pail lying
    where it was dropped.
  */
  pailCastle: (kit, look) => {
    const rand = rng(881);
    const heap = paintVertices(domeGeometry(40, 14, 0, 0.95), (c) => {
      const up = Math.min(1, Math.max(0, (c.y + C) / MOUND_TOP));
      // Finger grooves raked down the heap, and the damp at its foot.
      const groove = 0.5 + 0.5 * Math.sin(Math.atan2(c.z, c.x) * 14 + up * 3);
      return mixed('#a98a56', look.color, 0.18 + up * 0.62 + groove * 0.14 + rand() * 0.06);
    });
    kit.mesh(heap, kit.std('#ffffff', { painted: true, rough: 1 }), [0, C, 0]);
    // Shells pressed into the sand: little fans, pale pink, cream and white.
    const fan = new THREE.SphereGeometry(0.055, 9, 5, 0, Math.PI, 0, Math.PI / 2);
    fan.scale(1, 0.5, 1.15);
    const shells = domeSpots(882, 22, 0.32, 0.82).map(({ p, n, rand: r }) => ({
      position: p.clone().addScaledVector(n, -0.004),
      up: n,
      spin: r() * 6,
      scale: 0.75 + r() * 0.6,
      color: ['#f6d9d2', '#fbf3e0', '#f1c9b8', '#ffffff', '#e9d2b0'][Math.floor(r() * 5)],
    }));
    kit.scatter(fan, kit.std('#ffffff', { rough: 0.5 }), shells);
    // Pebbles round the foot.
    const pebbles = domeSpots(883, 16, 0.7, 0.86).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.7 + r() * 0.7, 0.5, 0.6 + r() * 0.6),
      color: ['#9aa4a8', '#c9bfae', '#7f8a8e', '#d9d2c4'][Math.floor(r() * 4)],
    }));
    kit.scatter(new THREE.SphereGeometry(0.04, 7, 5), kit.std('#ffffff', { rough: 0.7 }), pebbles);
    // The starfish, lying on the slope toward the player.
    const lie = onDome(0.5, 1.25);
    const starfish = new THREE.ExtrudeGeometry(starShape(5, 0.13, 0.055), { depth: 0.025, bevelEnabled: false });
    starfish.rotateX(-Math.PI / 2);
    kit.scatter(starfish, kit.std('#e37f76', { rough: 0.8 }), [{ position: lie.p.clone().addScaledVector(lie.n, -0.01), up: lie.n, spin: 0.4 }]);

    // On the top: the one tower turned out of the pail, a doorway scooped in it.
    const top = MOUND_TOP - 0.035;
    const crown = { flags: { crown: true } };
    const sand = kit.std(mixed(look.color, '#fff4d6', 0.25).getStyle(), { rough: 1 });
    kit.mesh(new THREE.CylinderGeometry(0.105, 0.15, 0.2, 18), sand, [-0.02, top + 0.1, -0.03], crown);
    kit.mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.022, 18), sand, [-0.02, top + 0.2, -0.03], crown);
    kit.mesh(new THREE.BoxGeometry(0.06, 0.09, 0.02), kit.std('#8a6e44', { rough: 1 }), [-0.02, top + 0.05, 0.115], crown);
    // The paper windmill: a stick, and four sails turned to face the player.
    const hub: [number, number, number] = [-0.02, top + 0.52, -0.01];
    kit.mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.34, 5), kit.std('#fbf5e6', { rough: 0.7 }), [-0.02, top + 0.36, -0.03], crown);
    const sailColors = ['#e37f76', '#fbf5e6', '#2f8f8a', '#efc45c'];
    const face = new THREE.Vector3(0, 0.62, 0.78).normalize();
    for (let i = 0; i < 4; i++) {
      const sail = new THREE.BufferGeometry();
      sail.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.15, 0, 0.0, 0.075, 0, -0.085]), 3));
      sail.computeVertexNormals();
      const q = new THREE.Quaternion().setFromUnitVectors(UP, face).multiply(new THREE.Quaternion().setFromAxisAngle(UP, (i * Math.PI) / 2 + 0.3));
      sail.applyQuaternion(q);
      kit.mesh(sail, kit.std(sailColors[i], { rough: 0.7, side: THREE.DoubleSide }), hub, crown);
    }
    kit.mesh(new THREE.SphereGeometry(0.02, 8, 6), kit.std('#efc45c', { rough: 0.5 }), hub, crown);
    // The spade, stood in the sand beside the tower, and the pail on its side.
    kit.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), kit.std('#e37f76', { rough: 0.6 }), [0.2, top + 0.13, 0.04], { rot: [0.15, 0, -0.3], flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.075, 0.09, 0.012), kit.std('#e37f76', { rough: 0.6 }), [0.165, top + 0.01, 0.03], { rot: [0.15, 0, -0.3], flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), kit.std('#e37f76', { rough: 0.6 }), [0.243, top + 0.275, 0.05], { rot: [0.15, 0, -0.3], flags: { crown: true } });
    const pail = new THREE.CylinderGeometry(0.085, 0.062, 0.13, 14, 1, true);
    kit.mesh(pail, kit.std('#efc45c', { rough: 0.5, side: THREE.DoubleSide }), [-0.24, top + 0.035, 0.16], { rot: [Math.PI / 2 - 0.25, 0, 0.9], flags: { crown: true } });
    kit.mesh(new THREE.TorusGeometry(0.085, 0.008, 5, 12, Math.PI), kit.std('#fbf5e6', { rough: 0.6 }), [-0.285, top + 0.05, 0.215], { rot: [-0.3, 0.9, 0.2], flags: { crown: true } });
  },
  /*
    The Speedway's bump (coin shop, 14 Dec 2026): a stack of tires. Four
    of them, each smaller than the one under it, so from overhead it is
    four rings one inside another: black rubber at the foot, then one
    painted white and one coral the way a tire barrier is painted, and a
    small black one on top with a traffic cone stood in it. Every tire
    has its tread cut round its shoulder.
  */
  tireStack: (kit, look) => {
    // What shows down between one tire and the next: the dark inside of the stack.
    kit.mesh(domeGeometry(28, 10, 0, 0.9), kit.std('#22262e', { rough: 1 }), [0, C, 0]);
    const tires: [number, number, string, number][] = [
      [0.735, 0.118, look.color, 30],
      [0.54, 0.114, '#f1eee4', 24],
      [0.35, 0.108, '#e2725b', 18],
      [0.165, 0.098, look.color, 12],
    ];
    for (const [r, tube, hue, treads] of tires) {
      // Each sits just inside the sphere the dice bounce off, touching it along its shoulder.
      const y = Math.sqrt((FIT_R - tube - 0.004) ** 2 - r * r) + C;
      const g = new THREE.TorusGeometry(r, tube, 10, treads * 4);
      g.rotateX(Math.PI / 2);
      const dark = hue === look.color;
      const tire = paintFaces(g, (c) => {
        const out = Math.hypot(c.x, c.z) - r;
        // The tread: blocks round the outer shoulder, a groove between each and the next.
        const k = Math.floor(((Math.atan2(c.z, c.x) + Math.PI) / (Math.PI * 2)) * treads * 2 + 1e-4);
        const groove = out > tube * 0.25 && k % 2 === 0;
        // The side wall catches the light a little more than the tread does.
        const wall = Math.abs(out) < tube * 0.55 && c.y > 0;
        return mixed(hue, dark ? '#5a6272' : '#8a8f98', groove ? (dark ? -0.0 : 0.45) : wall ? (dark ? 0.32 : 0.0) : dark ? 0.12 : 0.1);
      });
      kit.mesh(tire, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, y, 0]);
    }
    // The cone, stood in the top tire: a square foot, a coral cone, a white band round it.
    const crown = { flags: { crown: true } };
    const top = MOUND_TOP - 0.05;
    kit.mesh(new THREE.BoxGeometry(0.2, 0.025, 0.2), kit.std('#e2725b', { rough: 0.7 }), [0, top + 0.012, 0], { ...crown, rot: [0, 0.5, 0] });
    kit.mesh(new THREE.CylinderGeometry(0.018, 0.085, 0.3, 14), kit.std('#e2725b', { rough: 0.6 }), [0, top + 0.17, 0], crown);
    kit.mesh(new THREE.CylinderGeometry(0.047, 0.064, 0.075, 14), kit.std('#f6f3ea', { rough: 0.5 }), [0, top + 0.16, 0], crown);
  },
  /*
    The Treehouse's bump (coin shop, 14 Dec 2026): the pile of cushions.
    A patchwork quilt heaped over the lot, its squares in the children's
    faded colours with a darker line of stitching between them; cushions
    and pillows pushed in under its edge all the way round, each plumped
    in the middle; and the club's teddy bear sat on the very top, round
    ears, a cream muzzle, a red-brown bow. From overhead: a quilt with a
    bear in the middle of it.
  */
  cushionPile: (kit, look) => {
    const PATCHES = [look.color, '#c47f72', '#6fa39a', '#d4b05a', '#7f9cc4', '#b98f6a', '#9fb07a'];
    const GRID = 0.3;
    const quilt = paintFaces(domeGeometry(56, 18, 0, 0.95), (c) => {
      // Squares set on the diagonal.
      const u = (c.x + c.z) / GRID + 20.25;
      const v = (c.x - c.z) / GRID + 20.25;
      const iu = Math.floor(u);
      const iv = Math.floor(v);
      const s = Math.sin(iu * 127.1 + iv * 311.7) * 43758.5453;
      const patch = PATCHES[Math.floor((s - Math.floor(s)) * PATCHES.length)];
      const seam = Math.min(u - iu, 1 - (u - iu), v - iv, 1 - (v - iv));
      // Quilted: each square is plump in its middle and stitched down at its edges.
      return seam < 0.09 ? mixed(patch, '#5f4a3a', 0.5) : mixed(patch, '#ffffff', Math.min(seam, 0.5) * 0.14);
    });
    kit.mesh(quilt, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // Cushions pushed in under its edge: square, plump, each a colour of its own, a button in the middle.
    const pillow = new THREE.SphereGeometry(1, 16, 10);
    const pp = pillow.getAttribute('position');
    for (let n = 0; n < pp.count; n++) {
      // Squared off: a sphere whose sides have been pushed out toward a box.
      const x = pp.getX(n);
      const z = pp.getZ(n);
      pp.setXYZ(n, Math.sign(x) * Math.pow(Math.abs(x), 0.5), pp.getY(n) * (1 - 0.35 * Math.max(Math.abs(x), Math.abs(z)) ** 4), Math.sign(z) * Math.pow(Math.abs(z), 0.5));
    }
    pillow.computeVertexNormals();
    const hues = ['#c47f72', '#6fa39a', '#efe3c2', '#d4b05a', '#7f9cc4'];
    const cushions = domeSpots(1203, 8, 0.6, 0.78).map(({ p, n, rand: r }) => ({
      position: p.clone().addScaledVector(n, -0.03),
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.15 + r() * 0.03, 0.06, 0.13 + r() * 0.03),
      color: hues[Math.floor(r() * hues.length)],
    }));
    kit.scatter(pillow, kit.std('#ffffff', { rough: 1 }), cushions);
    kit.scatter(new THREE.SphereGeometry(0.02, 6, 5), kit.std('#5f4a3a', { rough: 0.8 }), cushions.map((c) => ({ position: c.position.clone().addScaledVector(c.up, 0.052), up: c.up })));

    // The bear, sat on top, looking up: one piece.
    const top = MOUND_TOP - 0.03;
    const FUR = '#a8744a';
    const PALE = '#ecd9b4';
    const DARK = '#33261c';
    const BOW = '#a8493f';
    const ball = (r: number) => new THREE.SphereGeometry(r, 10, 8);
    const bear: Parameters<typeof fuse>[0] = [
      { g: ball(0.105), p: [0, top + 0.085, -0.02], s: [1, 0.95, 0.95], c: FUR },
      { g: ball(0.092), p: [0, top + 0.215, 0.01], c: FUR },
      { g: ball(0.042), p: [0, top + 0.215, 0.085], s: [1, 0.8, 0.8], c: PALE },
      { g: ball(0.014), p: [0, top + 0.232, 0.118], c: DARK },
      { g: ball(0.045), p: [0, top + 0.09, 0.07], s: [1.2, 1.3, 0.6], c: PALE },
      { g: ball(0.016), p: [0, top + 0.15, 0.095], c: BOW },
    ];
    for (const sx of [-1, 1]) {
      bear.push(
        { g: ball(0.036), p: [sx * 0.075, top + 0.29, -0.01], c: FUR },
        { g: ball(0.02), p: [sx * 0.075, top + 0.297, 0.012], c: PALE },
        { g: ball(0.04), p: [sx * 0.105, top + 0.1, 0.06], s: [0.85, 0.85, 1.5], c: FUR },
        { g: ball(0.044), p: [sx * 0.07, top + 0.03, 0.1], s: [0.9, 0.8, 1.5], c: FUR },
        { g: ball(0.026), p: [sx * 0.07, top + 0.035, 0.163], c: PALE },
        { g: ball(0.013), p: [sx * 0.034, top + 0.255, 0.085], c: DARK },
        { g: ball(0.03), p: [sx * 0.04, top + 0.15, 0.085], s: [1.3, 0.8, 0.6], c: BOW },
      );
    }
    // Half as big again as it was first built: at phone size the bear was a brown dot. Grown about where it sits.
    const teddy = fuse(bear);
    teddy.translate(0, -top, 0);
    teddy.scale(1.45, 1.45, 1.45);
    teddy.translate(0, top, 0);
    kit.mesh(teddy, kit.std('#ffffff', { painted: true, rough: 1 }), [0, 0, 0], { flags: { crown: true } });
  },
  /*
    The Campsite's bump (coin shop, 14 Dec 2026): the campfire. A hearth
    of trodden earth going to grey ash in the middle, a ring of river
    stones round its foot, split logs laid in to the middle like the
    spokes of a wheel with their inner ends charred, and on top a low
    flame of pale gold (paler and yellower than the Orange face, and up
    where no dice comes to rest), a bed of embers under it. Three sticks
    are stuck in beside the fire with a marshmallow on the end of each,
    and a wisp of smoke goes up.
  */
  fireRing: (kit, look) => {
    const hearth = paintVertices(domeGeometry(32, 12, 0, 0.95), (c) => {
      const r = Math.hypot(c.x, c.z);
      return mixed('#6b5846', '#3a3432', smooth(0.66, 0.2, r)).lerp(col('#4a3e34'), smooth(0.7, 0.86, r) * 0.6);
    });
    kit.mesh(hearth, kit.std('#ffffff', { painted: true, rough: 1 }), [0, C, 0]);
    // The ring of stones: thirteen of them, no two the same size, each lying on the hearth where it meets the floor.
    const rand = rng(1417);
    const stones: Item[] = [];
    for (let i = 0; i < 13; i++) {
      const { p, n } = onDome(0.73 + rand() * 0.04, (i / 13) * Math.PI * 2 + rand() * 0.12);
      stones.push({
        position: p,
        up: n,
        spin: rand() * 6,
        scale: new THREE.Vector3(0.14 + rand() * 0.05, 0.075 + rand() * 0.02, 0.11 + rand() * 0.04),
        color: mixed(look.color, rand() > 0.5 ? '#b9b3a6' : '#6f6c66', rand() * 0.5),
      });
    }
    kit.scatter(new THREE.IcosahedronGeometry(1, 2), kit.std('#ffffff', { rough: look.roughness }), stones);
    // The logs: six, laid like spokes, bark outside and a pale split face up, the end in the fire burnt black.
    const split = new THREE.CylinderGeometry(0.062, 0.07, 0.4, 9);
    split.rotateZ(Math.PI / 2);
    const log = paintFaces(split, (c, n) => {
      if (c.x < -0.12) return col('#2a2422');
      if (c.x > 0.199) return col('#d9c49c');
      return n.y > 0.75 ? col('#b59468') : mixed('#7c5a3e', '#553a28', Math.abs(Math.sin(c.z * 60 + c.x * 9)) * 0.7);
    });
    const logs: Item[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const { p, n } = onDome(0.34, a);
      // The geometry lies along its own x; a spin of -a about the dome's own up turns that to point outward.
      logs.push({ position: p, up: n, spin: -a, scale: 0.94 + rand() * 0.12 });
    }
    kit.scatter(log, kit.std('#ffffff', { painted: true, rough: 0.9, flat: true }), logs);

    // The fire: embers, and a low flame in two golds. All of it over the very middle.
    const crown = { crown: true } as const;
    const top = MOUND_TOP - 0.035;
    kit.mesh(new THREE.CylinderGeometry(0.17, 0.27, 0.045, 18), kit.basic('#ee9548'), [0, top - 0.004, 0], { flags: crown });
    const flames: Item[] = [];
    const hearts: Item[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.12;
      const h = i === 0 ? 1.5 : 0.95 + rand() * 0.35;
      flames.push({ position: new THREE.Vector3(Math.cos(a) * r, top + 0.012 + 0.09 * h, Math.sin(a) * r), scale: new THREE.Vector3(1, h, 1), spin: rand() * 6 });
      hearts.push({ position: new THREE.Vector3(Math.cos(a) * r * 0.8, top + 0.02 + 0.055 * h, Math.sin(a) * r * 0.8), scale: new THREE.Vector3(0.55, h * 0.62, 0.55) });
    }
    kit.scatter(new THREE.ConeGeometry(0.105, 0.18, 7), kit.basic('#f9c46a'), flames, crown);
    kit.scatter(new THREE.ConeGeometry(0.105, 0.18, 7), kit.basic('#fff3cc'), hearts, crown);
    // Three sticks stuck in beside the fire, a marshmallow on the end of each, toasting.
    const sticks: Item[] = [];
    const mallows: Item[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 1.3;
      const foot = new THREE.Vector3(Math.cos(a) * 0.43, top - 0.02, Math.sin(a) * 0.43);
      const tip = new THREE.Vector3(Math.cos(a) * 0.2, top + 0.27, Math.sin(a) * 0.2);
      const way = tip.clone().sub(foot);
      const length = way.length();
      way.normalize();
      sticks.push({ position: foot.clone().add(tip).multiplyScalar(0.5), up: way, scale: new THREE.Vector3(1, length, 1) });
      mallows.push({ position: tip, up: way, color: i === 1 ? '#f1dcb4' : '#fbf6ea' });
    }
    kit.scatter(new THREE.CylinderGeometry(0.009, 0.012, 1, 5), kit.std('#8a6a48', { rough: 0.9 }), sticks, crown);
    kit.scatter(new THREE.CylinderGeometry(0.036, 0.036, 0.062, 10), kit.std('#ffffff', { rough: 0.7 }), mallows, crown);
    // The smoke: two slow puffs, one after the other.
    for (let i = 0; i < 2; i++) {
      const puff = kit.shader(smokeMaterial(0.1 + i / 2));
      kit.mesh(new THREE.SphereGeometry(0.13, 10, 8), puff, [0.03, MOUND_TOP + 0.3, -0.02], { flags: crown });
    }
  },
  /*
    Mini Golf's bump (coin shop, 14 Dec 2026): a giant golf ball. White
    and glossy, dimpled all over in rings (every dimple a shallow dish,
    shaded on the side nearest the sun and bright on the far side, the
    way a hollow is), sat in the cup of a coral tee whose rim shows
    round its foot. From overhead: a white dimpled disc in a coral ring.
  */
  golfBall: (kit, look) => {
    // The ball, a skin's thickness inside the sphere the dice bounce off, so the dimples can lie on it.
    const TEE = 0.15;
    const shell = paintVertices(domeGeometry(56, 20, 0, 0.986), (c) => {
      const y = c.y + C;
      // The tee's cup round the foot: coral, a darker line where the ball sits down into it.
      if (y < TEE) return col(y > TEE - 0.03 ? '#b9573f' : '#e8806a');
      return mixed(look.color, '#cfd6dc', Math.max(0, 0.3 - (y - TEE) * 1.1));
    });
    kit.mesh(shell, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // The dimples: one on the crown and six rings of them below it, each ring set between the last one's.
    const STEP = 0.158;
    const dimples: Item[] = [];
    for (let ring = 0; ring <= 6; ring++) {
      const theta = ring * STEP;
      const r = R * Math.sin(theta);
      if (domeHeight(r) < TEE + 0.07) break;
      const count = ring === 0 ? 1 : Math.round((Math.PI * 2 * Math.sin(theta)) / STEP);
      for (let i = 0; i < count; i++) {
        const { p, n } = onDome(r, ((i + (ring % 2) * 0.5) / count) * Math.PI * 2 + ring * 0.37);
        dimples.push({ position: p, up: n });
      }
    }
    // A dimple: a flat disc lying on the ball, shaded across itself. The key light is off to +x and toward
    // the player, so the side of the hollow nearest it is in shade and the far side catches it.
    const dish = new THREE.CircleGeometry(0.058, 14);
    dish.rotateX(-Math.PI / 2);
    const shaded = paintVertices(dish, (c) => {
      const toward = (c.x * 0.55 + c.z * 0.83) / 0.058;
      return mixed('#9ea8b4', '#fbfaf6', 0.5 - 0.5 * toward);
    });
    kit.scatter(shaded, kit.std('#ffffff', { painted: true, rough: 0.6 }), dimples);
  },
  /*
    The Bakery's bump (coin shop, 14 Dec 2026): a giant round loaf.
    A dome of crust, darker where the oven caught it and floury over
    the top, scored before it went in with an ear of wheat (a cut down
    the middle and four pairs of slashes leaning out from it), every
    cut opened pale in the baking with a dark lip of crust standing up
    along one side of it. It sits in the linen it proved in, a ring of
    cream cloth round its foot. From overhead: a brown round with a
    pale ear of wheat on it.
  */
  domedLoaf: (kit, look) => {
    const LINEN = 0.085;
    // The cuts: where each is, which way it runs, how long. The stalk down the middle, then the grains.
    const cuts: { x: number; z: number; turn: number; half: number }[] = [{ x: 0, z: 0.08, turn: Math.PI / 2, half: 0.42 }];
    for (let k = 0; k < 4; k++) {
      // The tip of the ear is toward the far end of the board: each grain leans out and away from the player.
      for (const s of [-1, 1]) cuts.push({ x: s * 0.23, z: -0.36 + k * 0.21, turn: -s * 0.95, half: 0.15 });
    }
    // How far a point is inside a cut: 1 in the middle of it, 0 outside.
    const inCut = (x: number, z: number) => {
      let best = 0;
      for (const cut of cuts) {
        const dx = x - cut.x;
        const dz = z - cut.z;
        const along = dx * Math.cos(cut.turn) + dz * Math.sin(cut.turn);
        const across = -dx * Math.sin(cut.turn) + dz * Math.cos(cut.turn);
        const width = 0.052 * Math.sqrt(Math.max(0, 1 - (along / cut.half) ** 2));
        if (width > 0) best = Math.max(best, 1 - Math.min(1, Math.abs(across) / width));
      }
      return best;
    };
    const crust = paintFaces(domeGeometry(88, 26, 0, 0.985), (c) => {
      const y = c.y + C;
      if (y < LINEN) return mixed('#efe6d2', '#cfc3a8', y > LINEN - 0.025 ? 0.7 : (Math.sin(Math.atan2(c.z, c.x) * 40) > 0.6 ? 0.35 : 0));
      const cut = inCut(c.x, c.z);
      if (cut > 0.02) return mixed('#a8713a', '#f3dfae', smooth(0.0, 0.45, cut));
      // The crust: golden at the shoulder, darker toward the top where the oven caught it, flour dusted over the top.
      const s = Math.sin(c.x * 91.7 + c.z * 47.3) * 43758.5453;
      const grain = s - Math.floor(s);
      const baked = mixed(look.color, '#7d4722', smooth(0.1, 0.42, y) * 0.8 + grain * 0.12);
      const flour = smooth(0.26, 0.46, y) * (0.3 + 0.5 * (Math.sin(c.x * 23.1) * Math.sin(c.z * 19.7) > -0.2 ? 1 : 0)) * (0.5 + grain * 0.5);
      return baked.lerp(col('#ecdcbc'), flour * 0.5);
    });
    kit.mesh(crust, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // The ear along each cut: a lip of dark crust that lifted as the loaf opened, on the side away from the middle.
    const lips: Item[] = cuts.map((cut, i) => {
      let nx = -Math.sin(cut.turn);
      let nz = Math.cos(cut.turn);
      if (i > 0 && nx * cut.x < 0) {
        nx = -nx;
        nz = -nz;
      }
      const px = cut.x + nx * 0.056;
      const pz = cut.z + nz * 0.056;
      const { p, n } = onDome(Math.hypot(px, pz), Math.atan2(pz, px));
      return { position: p, up: n, spin: -cut.turn, scale: new THREE.Vector3(cut.half * 0.92, 0.016, 0.02), color: i % 2 ? '#7d4520' : '#8a4e24' };
    });
    kit.scatter(new THREE.SphereGeometry(1, 10, 6), kit.std('#ffffff', { rough: 0.7 }), lips);
  },
  /*
    The Aquarium's bump (coin shop, 14 Dec 2026): a giant clam, shut.
    Seen from above, which is how a giant clam is always photographed:
    two thick shells meeting along the top in a deep wavy line, a
    ribbon of turquoise showing between them, and fat ribs running
    down each shell from the peaks of that line, a rib on one shell
    facing a furrow on the other so that they lock like fingers. The
    ribs and the furrows are real relief (the dome is pressed in, never
    out, so nothing leaves the sphere the dice bounce off), with rings
    of growth across them and a skirt of sand and green round the foot.
  */
  clamShell: (kit, look) => {
    const WAVES = 12.5;
    // Where the two shells meet, as z for a given x: a wave that flattens out toward the two ends.
    const seamAt = (x: number) => 0.1 * Math.cos(WAVES * x) * smooth(0.9, 0.55, Math.abs(x));
    const W = 120;
    const HSEG = 34;
    const geo = domeGeometry(W, HSEG);
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    // What each vertex is, kept for the painting: how far from the seam, and how high a rib it is on.
    const gap = new Float32Array(pos.count);
    const ribs = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const s = v.z - seamAt(v.x);
      const rib = 0.5 + 0.5 * Math.cos(WAVES * v.x) * (s < 0 ? -1 : 1);
      const open = smooth(0.0, 0.07, Math.abs(s));
      gap[i] = s;
      ribs[i] = rib;
      // Pressed in: least on a rib, most in a furrow, and deepest of all in the line between the shells.
      v.multiplyScalar(0.925 + 0.072 * rib * (0.3 + 0.7 * open) - (1 - open) * 0.028);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    // A sphere is sewn up one side: give the two edges of the seam the same normals, or it shows as a line.
    const nor = geo.getAttribute('normal');
    for (let j = 0; j <= HSEG; j++) {
      const a = j * (W + 1);
      const b = a + W;
      const nx = nor.getX(a) + nor.getX(b);
      const ny = nor.getY(a) + nor.getY(b);
      const nz = nor.getZ(a) + nor.getZ(b);
      const len = Math.hypot(nx, ny, nz) || 1;
      nor.setXYZ(a, nx / len, ny / len, nz / len);
      nor.setXYZ(b, nx / len, ny / len, nz / len);
    }
    let n = 0;
    const shell = paintVertices(geo, (c) => {
      const i = n++;
      const s = Math.abs(gap[i]);
      const y = c.y + C;
      // The mantle between the shells: turquoise, spotted with a deeper blue.
      if (s < 0.034) return mixed('#35bcc4', '#1f6fa4', 0.5 + 0.5 * Math.sin(c.x * 58));
      // The lips: thick, pale and smooth.
      if (s < 0.082) return mixed('#fffaf0', look.color, smooth(0.034, 0.082, s));
      const growth = 0.5 + 0.5 * Math.sin(s * 46 + Math.sin(c.x * 9) * 0.8);
      const furrow = 1 - ribs[i];
      const base = mixed(look.color, '#ad9a78', furrow * 0.7 + growth * 0.18);
      // Sand and a little green where it sits on the floor.
      return base.lerp(col('#9db49c'), smooth(0.16, 0.02, y) * 0.55);
    });
    kit.mesh(shell, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
  },
  /*
    The Train Station's bump (coin shop, 14 Dec 2026): the luggage
    stack, a heap of travel trunks and suitcases waiting for the
    porter. Eleven trunks lie heaped at their own angles, each its own
    leather or canvas with two straps over it and a handle, on the
    porter's tarpaulin; and on the very top a last small case with a
    round hat box on it, a ribbon tied across with a bow, and a rolled
    umbrella laid beside. From overhead: strapped rectangles heaped
    round one round box.
  */
  trunkStack: (kit, look) => {
    const HUES = [look.color, '#7d4f36', '#3f6f5c', '#34466a', '#d8c9a4', '#8a3f44', '#b98f5a'];
    // Under it all, the porter's tarpaulin thrown over the bottom of the heap: canvas, creased where it is pulled over the corners of what is under it.
    const sheet = paintVertices(domeGeometry(64, 20, 0, 0.93), (c) => {
      const y = c.y + C;
      const a = Math.atan2(c.z, c.x);
      const r = Math.hypot(c.x, c.z);
      const crease = Math.sin(a * 9 + Math.sin(r * 11) * 1.4) * 0.5 + 0.5;
      const fold = Math.sin(a * 23 + r * 7) * 0.5 + 0.5;
      return mixed('#8f7a58', '#6f5e44', crease * 0.5 + fold * 0.15 + smooth(0.16, 0.0, y) * 0.45);
    });
    kit.mesh(sheet, kit.std('#ffffff', { painted: true, rough: 0.95 }), [0, C, 0]);

    // Trunks lying on the heap: one shape, each tinted its own color. White takes the tint; the straps are a darker shade of it.
    const trunk = fuse([
      { g: new THREE.BoxGeometry(1, 0.82, 1), p: [0, -0.09, 0], c: '#ffffff' },
      { g: new THREE.BoxGeometry(1.04, 0.2, 1.05), p: [0, 0.4, 0], c: '#f2f2f2' },
      { g: new THREE.BoxGeometry(0.09, 1.04, 1.08), p: [-0.27, 0, 0], c: '#6f6258' },
      { g: new THREE.BoxGeometry(0.09, 1.04, 1.08), p: [0.27, 0, 0], c: '#6f6258' },
      { g: new THREE.BoxGeometry(0.3, 0.1, 0.12), p: [0, 0.54, 0], c: '#4a4038' },
    ]);
    const spots: [number, number, number, number, number, number][] = [
      // r, angle, width, depth, spin, color: a ring of seven round the foot, a ring of four on its shoulder.
      [0.66, 0.2, 0.42, 0.27, 0.3, 2],
      [0.65, 1.1, 0.38, 0.26, 1.3, 4],
      [0.67, 2.0, 0.42, 0.26, 2.1, 0],
      [0.65, 2.9, 0.36, 0.25, -0.2, 3],
      [0.66, 3.8, 0.42, 0.27, 0.9, 5],
      [0.65, 4.7, 0.38, 0.26, 1.7, 6],
      [0.67, 5.6, 0.4, 0.26, 2.6, 1],
      [0.36, 0.7, 0.4, 0.27, 0.5, 6],
      [0.37, 2.3, 0.38, 0.26, -0.9, 1],
      [0.36, 3.9, 0.4, 0.27, 0.2, 4],
      [0.37, 5.4, 0.38, 0.26, 1.1, 0],
    ];
    const lying: Item[] = spots.map(([r, a, w, d, spin, hue]) => {
      const { p, n } = onDome(r, a);
      return { position: p.addScaledVector(n, 0.012), up: n, spin, scale: new THREE.Vector3(w, 0.1, d), color: HUES[hue] };
    });
    kit.scatter(trunk, kit.std('#ffffff', { painted: true, rough: 0.7 }), lying);

    // On the very top: a small case, a hat box on it, a rolled umbrella beside.
    const top = MOUND_TOP - 0.045;
    const RIBBON = '#8a3f44';
    const crown: Parameters<typeof fuse>[0] = [
      { g: new THREE.BoxGeometry(0.4, 0.1, 0.27), p: [0, top + 0.05, 0], r: [0, 0.3, 0], c: '#34466a' },
      { g: new THREE.BoxGeometry(0.412, 0.024, 0.282), p: [0, top + 0.108, 0], r: [0, 0.3, 0], c: '#3f5480' },
      { g: new THREE.BoxGeometry(0.04, 0.124, 0.29), p: [-0.105, top + 0.06, 0.032], r: [0, 0.3, 0], c: '#d8c9a4' },
      { g: new THREE.BoxGeometry(0.04, 0.124, 0.29), p: [0.105, top + 0.06, -0.032], r: [0, 0.3, 0], c: '#d8c9a4' },
      // The hat box: a pale pink drum, a lid a little wider, a ribbon crossed over it and tied.
      { g: new THREE.CylinderGeometry(0.115, 0.115, 0.1, 20), p: [0.02, top + 0.17, 0.0], c: '#e3bfb2' },
      { g: new THREE.CylinderGeometry(0.124, 0.124, 0.03, 20), p: [0.02, top + 0.225, 0.0], c: '#f0d2c6' },
      // One ribbon across the lid, off the middle, a bow tied in it: two loops and a knot. Never a cross.
      { g: new THREE.BoxGeometry(0.25, 0.008, 0.034), p: [0.02, top + 0.243, 0.035], c: RIBBON },
      { g: new THREE.SphereGeometry(0.03, 8, 6), p: [-0.018, top + 0.252, 0.035], s: [1.3, 0.5, 0.9], c: RIBBON },
      { g: new THREE.SphereGeometry(0.03, 8, 6), p: [0.058, top + 0.252, 0.035], s: [1.3, 0.5, 0.9], c: RIBBON },
      { g: new THREE.SphereGeometry(0.017, 8, 6), p: [0.02, top + 0.256, 0.035], c: '#6f2f36' },
      // The umbrella: rolled, navy, a wooden crook for a handle.
      { g: new THREE.CylinderGeometry(0.022, 0.012, 0.42, 8), p: [-0.1, top + 0.135, 0.13], r: [0, 0, Math.PI / 2 - 0.05], c: '#2a3350' },
      { g: new THREE.TorusGeometry(0.035, 0.011, 5, 10, Math.PI), p: [0.11, top + 0.147, 0.165], r: [Math.PI / 2, 0, -Math.PI / 2], c: '#9a6a3c' },
    ];
    kit.mesh(fuse(crown), kit.std('#ffffff', { painted: true, rough: 0.65 }), [0, 0, 0], { flags: { crown: true } });
  },
  /*
    The Skate Park's bump (coin shop, 14 Dec 2026): a pump bump, the
    rounded mogul of concrete a pump track is made of. A smooth dome a
    shade paler than the floor, with what a park paints on one: a
    coral ring round its shoulder, a seafoam ring above it and three
    pale chevrons over the very top pointing the way the line runs,
    all worn thin along the lines the wheels take over it, and a dark
    foot where it meets the floor. From overhead: a pale round with a
    dark edge, two rings and arrows over the top.
  */
  pumpBump: (kit, look) => {
    const arrows = (x: number, z: number) => {
      // Three chevrons over the top, pointing the way the line runs (toward the far end): above 0 inside one.
      // (They were a star until the review of 14 Dec 2026: a star in two rings on a dome is somebody's shield.)
      if (Math.abs(x) > 0.2) return -1;
      const along = z - Math.abs(x) * 0.85 + 0.03;
      const k = Math.abs(((along / 0.14 + 0.5) % 1 + 1) % 1 - 0.5) * 0.14;
      return Math.abs(along) < 0.2 ? 0.04 - k : -1;
    };
    const dome = paintFaces(domeGeometry(84, 26, 0, 0.985), (c) => {
      const y = c.y + C;
      const r = Math.hypot(c.x, c.z);
      const s = Math.sin(c.x * 71.3 + c.z * 39.7) * 43758.5453;
      const grain = s - Math.floor(s);
      // The lines the wheels take: straight over the top, from the player's end to the far one, and a few across.
      const a = Math.atan2(c.z, c.x);
      const track = Math.max(0, Math.cos(a * 2)) ** 6 * smooth(0.12, 0.3, r);
      const worn = 1 - 0.55 * track - grain * 0.22;
      let out = mixed(look.color, '#8795a5', grain * 0.2 + smooth(0.1, 0.0, y) * 0.6);
      // The foot: a dark line right round where it meets the floor, and a scuffed band above that, so that the
      // bump has an edge from overhead (review, 14 Dec 2026: it melted into the floor).
      // By the dome's own rings of faces, not by distance: the two triangles of a face lie at different
      // distances, and a line drawn by distance comes out as a row of teeth.
      const ring = Math.floor(Math.asin(Math.min(1, r / (FIT_R * 0.985))) / ((THETA_FLOOR + 0.03) / 26));
      if (ring >= 23) out = mixed('#3f374c', '#4a4258', grain);
      else if (ring === 22) out = out.lerp(col('#6f6a80'), 0.55 + grain * 0.2);
      else if (r > 0.6 && r < 0.72) out = out.lerp(col('#d9806c'), 0.9 * worn);
      else if (r > 0.38 && r < 0.47) out = out.lerp(col('#74b8aa'), 0.9 * worn);
      else if (arrows(c.x, c.z) > 0) out = out.lerp(col('#eef1f2'), 0.92 * (1 - grain * 0.2));
      return out;
    });
    kit.mesh(dome, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
  },
  /*
    The Bowling Alley's bump (coin shop, 14 Dec 2026): a giant bowling
    ball, sunk in the carpet to its shoulders. Polished teal with a
    paler swirl marbled through it and darker veins, its three holes
    drilled in the top (two for the fingers side by side, one for the
    thumb toward the player), each with a bevel that catches the light
    on one side, the lamps lying on it in two soft windows, and round
    its foot a pale ring, the cup it sits in, with a dark line where
    the ball goes down into it: that line is what says where the bump
    begins. Painted on the dome and pressed in at the holes, never
    out, so nothing leaves the sphere the dice bounce off.
  */
  giantBowlingBall: (kit, look) => {
    /** How many rings the dome is laid in from its top to the floor, and how many of them, counted up from the floor, are the cup. */
    const RINGS_OF_BALL = 32;
    const CUP_RINGS = 4;
    const holes = [
      { x: -0.125, z: -0.07, r: 0.074 },
      { x: 0.125, z: -0.07, r: 0.074 },
      { x: 0, z: 0.17, r: 0.086 },
    ];
    // How far inside the nearest hole a point is, in units of that hole's radius: under 1 is in it.
    const holeAt = (x: number, z: number) => {
      let best = 9;
      let lit = 0;
      for (const hole of holes) {
        const d = Math.hypot(x - hole.x, z - hole.z) / hole.r;
        if (d < best) {
          best = d;
          // Which side of the hole: the far side of its rim faces the light.
          lit = ((x - hole.x) * 0.5 - (z - hole.z) * 0.86) / (hole.r * (d + 1e-6));
        }
      }
      return { best, lit };
    };
    const geo = domeGeometry(112, RINGS_OF_BALL, 0, 0.99);
    // The holes are real: the dome is pressed in where they are.
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const { best } = holeAt(v.x, v.z);
      if (best < 1.1) pos.setY(i, v.y - 0.032 * smooth(1.1, 0.55, best));
    }
    // The dome is laid in rings from its top to the floor. The cup and the line are whole rings of it, counted
    // from the foot: a color that changed part of the way up a ring would saw-tooth, every other triangle.
    const RINGS = RINGS_OF_BALL;
    const painted = paintFaces(geo, (c) => {
      const y = c.y + C;
      const ring = Math.floor(Math.acos(Math.min(1, c.y / Math.hypot(c.x, c.y, c.z))) / ((THETA_FLOOR + 0.03) / RINGS));
      // The cup: pale, a shade deeper along its top edge; then the dark line where the ball goes down into it.
      if (ring >= RINGS - CUP_RINGS) return col(ring === RINGS - CUP_RINGS ? '#b5ae9e' : '#d6cfbf');
      if (ring === RINGS - CUP_RINGS - 1) return col('#14343a');
      const { best, lit } = holeAt(c.x, c.z);
      if (best < 0.8) return col('#10161c');
      if (best < 1.16) return mixed('#17474e', '#9fd6d0', smooth(-0.4, 0.9, lit));
      // The marbling: a slow swirl of a paler shade wound through the teal, and thin dark veins beside it.
      const w = Math.sin(c.x * 5.2 + Math.sin(c.z * 4.3 + 0.8) * 1.9 + c.z * 2.1 + Math.sin(c.x * 9.0 + c.z * 3.0) * 0.5);
      const shade = mixed(look.color, '#7cc8c0', smooth(0.35, 0.92, w) * 0.85);
      shade.lerp(col('#134a52'), smooth(-0.55, -0.9, w) * 0.75);
      // Darker toward the foot, as a ball is that is lit from above.
      shade.lerp(col('#123c44'), smooth(0.3, 0.09, y) * 0.5);
      // The lamps on it: two soft windows of light on the side the key light is.
      const g1 = Math.hypot((c.x - 0.36) / 0.16, (c.z + 0.34) / 0.085);
      const g2 = Math.hypot((c.x - 0.5) / 0.05, (c.z + 0.16) / 0.07);
      shade.lerp(col('#f3fbf8'), Math.max(smooth(1, 0.45, g1) * 0.8, smooth(1, 0.4, g2) * 0.6));
      return shade;
    });
    kit.mesh(painted, kit.std('#ffffff', { painted: true, rough: look.roughness, metal: look.metalness }), [0, C, 0]);
  },
  /*
    The Arcade's bump (coin shop, 14 Dec 2026): a giant arcade push
    button. A glossy dome of one color, aqua, the cap you press, with
    a paler dish in the top of it and the light lying on it; under it
    a collar of steel and a dark ring let into the carpet, so that it
    has a dark foot all the way round. From overhead: a shiny aqua
    round in a steel ring in a black one.
  */
  pushButton: (kit, look) => {
    const SEG = 26;
    const cap = paintFaces(domeGeometry(84, SEG, 0, 0.985), (c) => {
      const r = Math.hypot(c.x, c.z);
      // By the dome's own rings of faces, never by distance: a line drawn by distance comes out as a row of teeth.
      const ring = Math.floor(Math.asin(Math.min(1, r / (FIT_R * 0.985))) / ((THETA_FLOOR + 0.03) / SEG));
      if (ring >= 23) return col('#14161a');
      if (ring >= 21) return mixed('#23272f', '#2c313b', ring === 21 ? 1 : 0);
      if (ring === 20) return col('#c3cad2');
      if (ring === 19) return col('#7d8894');
      if (ring === 18) return mixed(look.color, '#0c2a30', 0.6);
      // The cap: its own color, a shade deeper toward its edge, a paler dish in the top with a line round it.
      let out = mixed(look.color, '#1f8fa0', smooth(4, 17, ring) * 0.55);
      if (ring === 7) out = mixed(look.color, '#1f8fa0', 0.75);
      else if (ring < 7) out = mixed(look.color, '#9fe6ee', 0.26);
      // The light lying on it, on the side the lamp is: one soft patch, never a hard dot.
      const glint = smooth(0.24, 0.04, Math.hypot(c.x - 0.22, c.z - 0.26));
      return out.lerp(col('#f2fcff'), glint * 0.3);
    });
    kit.mesh(cap, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
  },
  /*
    The Hedge Maze's bump (coin shop, 14 Dec 2026): the sundial. A
    round plinth of stone in two steps, each laid in blocks with a
    joint between and a line of shade under its edge, lichen on it here
    and there; on its top a round bronze dial with twelve plain ticks,
    the four quarters longer, a line round inside them; a bronze
    gnomon standing in the middle of the dial, and its shadow lying
    across the ticks. Round its foot a dark line where the stone goes
    into the paving. From overhead: rings of pale stone round a bronze
    disc with ticks and a pointer. No numerals.
  */
  sundial: (kit, look) => {
    const SEG = 26;
    const AROUND = 84;
    // Where the gnomon's shadow falls: away from the lamp, which is toward +x and the player.
    const SHADE = { x: -0.5, z: -0.866 };
    const dome = paintFaces(domeGeometry(AROUND, SEG, 0, 0.985), (c) => {
      const r = Math.hypot(c.x, c.z);
      const s = Math.sin(c.x * 71.3 + c.z * 39.7) * 43758.5453;
      const grain = s - Math.floor(s);
      // By the dome's own rings and wedges of faces, never by distance: a line drawn by distance comes out as a row of teeth.
      const ring = Math.floor(Math.asin(Math.min(1, r / (FIT_R * 0.985))) / ((THETA_FLOOR + 0.03) / SEG));
      const wedge = Math.floor(((Math.atan2(c.z, c.x) + Math.PI) / (Math.PI * 2)) * AROUND) % AROUND;
      // The foot: a dark line right round where the stone meets the paving.
      if (ring >= 24) return mixed('#3a2b20', '#463528', grain);
      if (ring >= 12) {
        // The two steps of the plinth. The upper one's edge is lit, and there is a line of shade under it.
        const upper = ring <= 17;
        if (ring === 18) return mixed('#6a5f4a', '#5e5440', grain);
        if (ring === 23) return mixed('#7d735c', '#72684f', grain);
        const blocks = upper ? 12 : 14;
        const joint = (wedge + (upper ? 3 : 0)) % (AROUND / blocks) === 0;
        if (joint) return mixed('#7d735c', '#6a5f4a', grain);
        let stone = mixed(look.color, upper ? '#aea286' : '#8c816a', (upper ? 0.35 : 0.6) + grain * 0.2);
        if (ring === 12 || ring === 19) stone = stone.lerp(col('#c6ba9c'), 0.55);
        // Lichen, here and there.
        const patch = Math.sin(c.x * 9.1 + 1.3) * Math.sin(c.z * 8.3 + 0.4);
        if (patch > 0.72 && grain > 0.3) stone = stone.lerp(col('#93a06e'), 0.5);
        return stone;
      }
      // The dial: bronze, a darker rim, twelve ticks with the four quarters longer, a line round inside them.
      if (ring === 11) return col('#6b5630');
      let bronze = mixed('#b08e4e', '#9c7c40', grain * 0.6);
      if (ring === 10) bronze = col('#c8a660');
      const tick = wedge % (AROUND / 12) === 0;
      const quarter = wedge % (AROUND / 4) === 0;
      if (tick && ring >= (quarter ? 5 : 7) && ring <= 9) bronze = col('#4f3f22');
      if (ring === 4) bronze = col('#7d6436');
      if (ring <= 1) bronze = col('#7d6436');
      // The gnomon's shadow: a long dark wedge from the middle out across the ticks.
      const along = c.x * SHADE.x + c.z * SHADE.z;
      const across = Math.abs(c.x * SHADE.z - c.z * SHADE.x);
      if (along > 0.03 && along < 0.42 && across < 0.02 + along * 0.17) bronze = bronze.lerp(col('#3f321c'), 0.7);
      return bronze;
    });
    kit.mesh(dome, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // The gnomon: a thick fin of bronze, low toward the far end and rising toward the player, its sloping edge bright; and a boss at its foot.
    const fin = new THREE.Shape();
    fin.moveTo(-0.24, 0);
    fin.lineTo(0.16, 0);
    fin.lineTo(0.16, 0.25);
    fin.lineTo(-0.24, 0);
    const blade = new THREE.ExtrudeGeometry(fin, { depth: 0.06, bevelEnabled: false });
    blade.translate(0, 0, -0.03);
    blade.rotateY(-Math.PI / 2);
    const gnomon = fuse([
      { g: paintFaces(blade, (_c, n) => (n.y > 0.3 ? col('#dcbc72') : Math.abs(n.x) > 0.5 ? col('#8a6f3a') : col('#6b5630'))) },
      { g: new THREE.CylinderGeometry(0.075, 0.085, 0.022, 14), p: [0, 0.008, 0], c: '#7d6436' },
    ]);
    kit.mesh(gnomon, kit.std('#ffffff', { painted: true, rough: 0.45, metal: 0.35 }), [0, MOUND_TOP - 0.012, 0], { flags: { crown: true } });
  },
  /*
    The Ice Rink's bump (coin shop, 14 Dec 2026): a giant curling
    stone, sunk in the ice to its shoulder. Polished granite, gray with
    dark and pale specks through it, a paler rougher belt round its
    widest part (the striking band, where stones knock), a dark line
    right round its foot where it goes into the ice, and in the middle
    of its top a round plate of teal with the handle standing on it: a
    neck at the back and a grip reaching forward over the plate, a
    steel bolt through the middle. Painted on the dome and stood on its
    very top, so nothing leaves the sphere the dice bounce off. The
    handle is teal because a curling stone's is red or yellow and those
    are faces of the dice.
  */
  curlingStone: (kit, look) => {
    const RINGS = 28;
    const SIDES = 84;
    const HANDLE = '#2fa59c';
    const frac = (v: number) => v - Math.floor(v);
    const dome = paintFaces(domeGeometry(SIDES, RINGS, 0, 0.985), (c) => {
      const r = Math.hypot(c.x, c.z);
      const grain = frac(Math.sin(c.x * 91.3 + c.z * 47.7) * 43758.5453);
      // By the dome's own rings of faces, not by distance: a line drawn by distance comes out as a row of teeth.
      const ring = Math.floor(Math.asin(Math.min(1, r / (FIT_R * 0.985))) / ((THETA_FLOOR + 0.03) / RINGS));
      const speck = frac(Math.sin(c.x * 37.1 - c.z * 71.9 + 2.3) * 24634.6345);
      // The granite: gray, its polish nearly even, a dark crystal here and a pale one there. (The review of
      // 14 Dec 2026: with every triangle its own gray and one in six a hard speck it was confetti close to.
      // Specks by whole facets were tried and made a mirror ball of it; fewer and softer is what reads as stone.)
      let out = mixed(look.color, '#737b8a', 0.1 + grain * 0.16);
      if (speck > 0.93) out = col('#4a4f5e');
      else if (speck < 0.05) out = col('#c2c8d2');
      if (ring >= RINGS - 2) return mixed('#1d2036', '#262a42', grain);
      if (ring === RINGS - 3) return out.lerp(col('#474d62'), 0.6);
      // The striking band: paler and duller, a dark line along each edge of it.
      if (ring >= 17 && ring <= 21) {
        out = mixed('#b3b8c2', '#9da3af', 0.3 + grain * 0.4);
        if (speck > 0.9) out = col('#7e8592');
        if (ring === 17 || ring === 21) out = out.lerp(col('#596070'), 0.55);
        return out;
      }
      // The plate under the handle, and the line round it.
      if (ring <= 7) return mixed(HANDLE, '#268c85', grain * 0.5);
      if (ring === 8) return col('#1c5f5e');
      // The polish: the lamps lying on the stone's shoulder, toward the light.
      const lit = Math.max(0, (c.x * 0.55 - c.z * 0.83) / (r + 1e-6));
      if (ring >= 10 && ring <= 14) out = out.lerp(col('#dfe4ee'), 0.22 * lit * lit);
      return out;
    });
    kit.mesh(dome, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // The handle, on the very top: a neck at the back, the grip reaching forward from it, the bolt.
    const top = MOUND_TOP - 0.012;
    const crown: Parameters<typeof fuse>[0] = [
      { g: new THREE.CylinderGeometry(0.055, 0.07, 0.11, 12), p: [0, top + 0.05, -0.15], c: HANDLE },
      { g: new THREE.SphereGeometry(0.058, 10, 7), p: [0, top + 0.11, -0.15], c: HANDLE },
      { g: new THREE.CylinderGeometry(0.042, 0.05, 0.36, 10), p: [0, top + 0.115, 0.03], r: [Math.PI / 2, 0, 0], c: HANDLE },
      { g: new THREE.SphereGeometry(0.046, 10, 7), p: [0, top + 0.115, 0.21], c: '#268c85' },
      { g: new THREE.CylinderGeometry(0.05, 0.05, 0.016, 10), p: [0, top + 0.012, 0.0], c: '#c9d0da' },
      { g: new THREE.CylinderGeometry(0.022, 0.022, 0.03, 6), p: [0, top + 0.02, 0.0], c: '#5d6676' },
    ];
    kit.mesh(fuse(crown), kit.std('#ffffff', { painted: true, rough: 0.4 }), [0, 0, 0], { flags: { crown: true } });
  },
  /*
    The Swimming Pool's bump (coin shop, 14 Dec 2026): a giant
    inflatable swim ring lying on the tiles with a beach ball sat in
    the middle of it. The ring is fat and glossy, candy stripes of
    coral and cream winding round it; the ball is in six panels,
    cream by turns with mint, butter and sky, a round cap on its top.
    Between the two a groove pressed into the dome, dark; round the
    foot of the ring a dark line where it meets the floor. Painted on
    the dome and pressed in at the groove, never out, so nothing
    leaves the sphere the dice bounce off.
  */
  swimRing: (kit, look) => {
    const COLS = 96;
    const RINGS = 28;
    const geo = domeGeometry(COLS, RINGS, 0, 0.99);
    // The groove between the ball and the ring: three rows of the dome drawn in toward its middle.
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    const step = (THETA_FLOOR + 0.03) / RINGS;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const rowAt = Math.round(Math.acos(Math.min(1, v.y / v.length())) / step);
      const press = rowAt === 12 ? 0.05 : rowAt === 11 || rowAt === 13 ? 0.018 : 0;
      if (press) {
        v.multiplyScalar(1 - press / R);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    const cream = '#ece2ca';
    const panels = ['#7cc4b4', cream, '#e3c668', cream, '#86bfdc', cream];
    const painted = paintFaces(geo, (c) => {
      const ring = Math.floor(Math.acos(Math.min(1, c.y / Math.hypot(c.x, c.y, c.z))) / step);
      const turn = (Math.atan2(c.z, c.x) + Math.PI * 2) % (Math.PI * 2);
      const column = Math.floor((turn / (Math.PI * 2)) * COLS);
      // Which way the light falls: brighter on the side toward it.
      const toward = (c.x * 0.55 - c.z * 0.83) / (Math.hypot(c.x, c.z) + 1e-6);
      if (ring >= 25) return col('#0c1638');
      if (ring >= 13) {
        // The ring: candy stripes winding round it, darker toward the groove and the foot as a fat tube is.
        const stripe = Math.floor((column + (ring - 13)) / 6) % 2 === 0;
        const shade = mixed(stripe ? look.color : cream, '#3a2a3c', (ring <= 13 ? 0.34 : ring === 14 ? 0.12 : ring >= 23 ? 0.3 : 0));
        // The light lying along the top of the tube, on the side toward it.
        if (ring >= 16 && ring <= 17) shade.lerp(col('#fff8ea'), smooth(0.35, 0.95, toward) * 0.55);
        return shade;
      }
      if (ring >= 11) return col('#101a40');
      // The ball: its cap, then six panels.
      if (ring <= 1) return col(look.color);
      const shade = col(panels[Math.floor(column / (COLS / 6)) % 6]);
      shade.lerp(col('#3a2a3c'), ring >= 9 ? 0.22 : 0);
      const glint = Math.hypot((c.x - 0.13) / 0.085, (c.z + 0.17) / 0.05);
      shade.lerp(col('#fffdf2'), smooth(1, 0.4, glint) * 0.7);
      return shade;
    });
    kit.mesh(painted, kit.std('#ffffff', { painted: true, rough: look.roughness, metal: look.metalness }), [0, C, 0]);
  },
  /*
    The Construction Site's bump (coin shop, 14 Dec 2026): a heap of
    sharp sand, tipped off the back of a truck. A warm tan, duller and
    browner than the Yellow face, darker where it is still damp low
    down, grains of gravel and a few bits of brick through it, the
    runs where it has slid, and a dark line right round its foot where
    it lies on the slab. A shovel is stuck in the top of it, its blade
    half buried and its handle leaning toward the player, and beside
    the shovel is a little survey flag on a wire. From overhead: a tan
    round with a dark edge, a shovel and a flag.
  */
  sandHeap: (kit, look) => {
    const SEG = 26;
    const AROUND = 84;
    const geo = domeGeometry(AROUND, SEG, 0, 0.985);
    // It has slid: pressed in a little in runs down its sides, never out.
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const a = Math.atan2(v.z, v.x);
      const r = Math.hypot(v.x, v.z);
      const run = Math.max(0, Math.sin(a * 7 + Math.sin(a * 3) * 1.4)) * smooth(0.2, 0.6, r) * smooth(0.9, 0.7, r);
      pos.setY(i, v.y - 0.022 * run);
    }
    const dome = paintFaces(geo, (c) => {
      const r = Math.hypot(c.x, c.z);
      const s = Math.sin(c.x * 91.3 + c.z * 47.7) * 43758.5453;
      const grain = s - Math.floor(s);
      const s2 = Math.sin(c.x * 37.1 - c.z * 73.9) * 24634.6345;
      const grit = s2 - Math.floor(s2);
      // By the dome's own rings of faces, never by distance: a line drawn by distance comes out as a row of teeth.
      const ring = Math.floor(Math.asin(Math.min(1, r / (FIT_R * 0.985))) / ((THETA_FLOOR + 0.03) / SEG));
      // The foot: a dark line where the sand lies on the slab.
      if (ring >= 24) return mixed('#3f3020', '#4c3a26', grain);
      const a = Math.atan2(c.z, c.x);
      const run = Math.max(0, Math.sin(a * 7 + Math.sin(a * 3) * 1.4));
      // Sand: every grain a little its own, coarse enough to see. (No rings round it: it was drawn with a line of shade
      // a third and two thirds of the way down, and from overhead a round with rings on it is a lid, or a hat.)
      let sand = mixed(look.color, '#b08f58', grain * 0.6);
      if (grain < 0.16) sand = sand.lerp(col('#7d6238'), 0.45);
      // Damp and darker low down, where it wicks the wet off the slab: the edge of the damp wanders up and down round the heap.
      const damp = 15.5 + 3.2 * Math.sin(a * 3 + 0.7) + 2.0 * Math.sin(a * 5 - 1.3) + (grain - 0.5) * 1.6;
      sand = sand.lerp(col('#73582f'), smooth(damp - 1.5, damp + 3.5, ring) * 0.75);
      // The runs where it has slid: a fan of deeper sand down from the shoulder, each with its own paler lip.
      sand = sand.lerp(col('#80643a'), run * smooth(4, 12, ring) * 0.5);
      sand = sand.lerp(col('#bf9f66'), Math.max(0, Math.sin(a * 7 + Math.sin(a * 3) * 1.4 - 1.2)) * smooth(5, 11, ring) * smooth(20, 13, ring) * 0.22);
      // Dry on the very top.
      sand = sand.lerp(col('#b89a62'), smooth(6, 0, ring) * 0.35);
      // Gravel and bits of brick.
      if (grit > 0.95) sand = sand.lerp(col('#6f6658'), 0.55);
      else if (grit < 0.012) sand = sand.lerp(col('#8f4f3a'), 0.6);
      // Lit on the side the lamp is.
      const lit = (c.x * 0.5 - c.z * 0.5) / (r + 0.2);
      return sand.lerp(col('#c7a970'), Math.max(0, lit) * 0.22).lerp(col('#644c2a'), Math.max(0, -lit) * 0.34);
    });
    kit.mesh(dome, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    // The shovel: stuck in near the top, leaning toward the player and a little to the right. Big, so that it is a shovel from overhead.
    const lean: [number, number, number] = [0.8, 0, -0.3];
    const sx = -0.08;
    const sz = -0.16;
    const top = MOUND_TOP - 0.05;
    const timber = kit.std('#a8824e', { rough: 0.8 });
    const steel = kit.std('#a3acb4', { rough: 0.35, metal: 0.5 });
    const at = (d: number): [number, number, number] => {
      // A point `d` up the shovel from where it goes into the sand.
      const e = new THREE.Vector3(0, d, 0).applyEuler(new THREE.Euler(...lean));
      return [sx + e.x, top + e.y, sz + e.z];
    };
    kit.mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.5, 7), timber, at(0.38), { rot: lean, flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.21, 0.26, 0.016), steel, at(0.07), { rot: lean, flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.07, 0.07, 0.04), steel, at(0.2), { rot: lean, flags: { crown: true } });
    kit.mesh(new THREE.TorusGeometry(0.06, 0.02, 5, 10), kit.std('#b85c2c', { rough: 0.7 }), at(0.66), { rot: [lean[0] + Math.PI / 2, lean[1], lean[2]], flags: { crown: true } });
    // The survey flag: a wire and a little square of coral, beside the shovel.
    kit.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.4, 4), steel, [0.2, top + 0.2, -0.05], { rot: [0.08, 0, -0.1], flags: { crown: true } });
    kit.mesh(new THREE.PlaneGeometry(0.2, 0.14), kit.std('#cc6d58', { rough: 0.8, side: THREE.DoubleSide }), [0.31, top + 0.33, -0.04], {
      rot: [-0.75, -0.15, 0],
      flags: { crown: true },
    });
  },

  /*
    The Sunken Galleon's bump: a heap of gold coins and gems on the
    deck, a tipped chest at the top (a crown piece, within the middle),
    a pearl necklace trailing from it.
  */
  treasurePile: (kit, look) => {
    const rand = rng(231);
    const heap = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#8a6420', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.08),
    );
    kit.mesh(heap, kit.std('#ffffff', { painted: true, rough: look.roughness, metal: look.metalness }), [0, C, 0]);
    const coins = domeSpots(232, 64, 0.1, 0.9).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: 0.7 + r() * 0.6,
      color: r() > 0.45 ? '#f2cb62' : '#c99a3a',
    }));
    kit.scatter(new THREE.CylinderGeometry(0.055, 0.055, 0.014, 10), kit.std('#ffffff', { rough: 0.3, metal: 0.55 }), coins);
    const gems = domeSpots(233, 8, 0.2, 0.75).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: 0.8 + r() * 0.5,
      color: ['#e86a8a', '#58b8e8', '#6ad49a', '#f0f0f8'][Math.floor(r() * 4)],
    }));
    kit.scatter(new THREE.OctahedronGeometry(0.05, 0), kit.std('#ffffff', { rough: 0.2, metal: 0.1 }), gems);
    // The tipped chest on the top: a box, a half-round lid thrown back, gold in it.
    const wood = kit.std('#6b4a30', { rough: 0.8 });
    const iron = kit.std('#3a3a3c', { rough: 0.5, metal: 0.5 });
    kit.mesh(new THREE.BoxGeometry(0.24, 0.12, 0.17), wood, [0, MOUND_TOP + 0.04, 0], { rot: [0, 0.4, 0.15], flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.25, 0.03, 0.18), iron, [0, MOUND_TOP + 0.1, 0], { rot: [0, 0.4, 0.15], flags: { crown: true } });
    kit.mesh(new THREE.SphereGeometry(0.08, 8, 6), kit.std('#f2cb62', { rough: 0.3, metal: 0.55 }), [0, MOUND_TOP + 0.12, 0], { scale: [1.3, 0.5, 1], flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.24, 0.02, 0.15), wood, [0.14, MOUND_TOP + 0.13, 0.1], { rot: [0.2, 0.4, -0.9], flags: { crown: true } });
  },

  /*
    The Kelp Forest's bump: a heap of grey rock covered in purple sea
    urchins, kelp growing from the side, an orange starfish on the top
    (a crown piece, within the middle).
  */
  urchinReef: (kit, look) => {
    const rand = rng(251);
    const rock = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#4a5a52', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.12),
    );
    kit.mesh(rock, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const spikes = domeSpots(252, 80, 0.12, 0.9).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.02, 0.08 + r() * 0.05, 0.02),
      color: r() > 0.5 ? '#6a4a8a' : '#4a3a62',
    }));
    kit.scatter(new THREE.ConeGeometry(1, 1, 4), kit.std('#ffffff', { rough: 0.5 }), spikes);
    const bodies = domeSpots(253, 14, 0.2, 0.85).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: 0.9 + r() * 0.5,
      color: '#4a3a62',
    }));
    kit.scatter(new THREE.SphereGeometry(0.06, 8, 6), kit.std('#ffffff', { rough: 0.5 }), bodies);
    // The starfish on the summit.
    const orange = kit.std('#e88a4a', { rough: 0.6 });
    kit.mesh(new THREE.SphereGeometry(0.05, 8, 5), orange, [0, MOUND_TOP + 0.02, 0], { scale: [1, 0.5, 1], flags: { crown: true } });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      kit.mesh(new THREE.ConeGeometry(0.035, 0.16, 5), orange, [Math.cos(a) * 0.09, MOUND_TOP + 0.02, Math.sin(a) * 0.09], { rot: [0, -a, -Math.PI / 2], scale: [1, 1, 0.5], flags: { crown: true } });
    }
  },

  /*
    The Clock Tower's bump: a low heap of loose brass cogs and gears,
    laid on one another in a mound (a crown piece, within the middle),
    with a small bell on the top.
  */
  cogHeap: (kit, look) => {
    const rand = rng(271);
    const base = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#3a2a18', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.1),
    );
    kit.mesh(base, kit.std('#ffffff', { painted: true, rough: look.roughness, metal: 0.3 }), [0, C, 0]);
    const cogs = domeSpots(272, 46, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.1 + r() * 0.08, 0.025, 0.1 + r() * 0.08),
      color: r() > 0.6 ? '#9aa3a8' : r() > 0.4 ? '#b87333' : '#c8a45a',
    }));
    kit.scatter(new THREE.CylinderGeometry(1, 1, 1, 9), kit.std('#ffffff', { rough: 0.45, metal: 0.4 }), cogs);
    const teeth = domeSpots(273, 60, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.05, 0.03, 0.05),
      color: '#e6d6a8',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.4, metal: 0.4 }), teeth);
    const brass = kit.std('#d8b060', { rough: 0.35, metal: 0.5 });
    kit.mesh(new THREE.SphereGeometry(0.08, 10, 6), brass, [0, MOUND_TOP + 0.02, 0], { scale: [1, 0.85, 1], flags: { crown: true } });
    kit.mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.02, 12), brass, [0, MOUND_TOP - 0.01, 0], { flags: { crown: true } });
  },

  /*
    Crayon Valley's bump: a heap of pencil shavings, thin curls of
    yellow, pink and blue piled in a mound, with a pink rubber on the
    top (a crown piece, within the middle).
  */
  shavingHeap: (kit, look) => {
    const rand = rng(291);
    const base = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#e8b83a', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.12),
    );
    kit.mesh(base, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const curls = domeSpots(292, 70, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.14 + r() * 0.08, 0.01, 0.05 + r() * 0.03),
      color: r() > 0.66 ? '#f0a0b4' : r() > 0.4 ? '#8ab8f0' : '#f6dc6a',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.7 }), curls);
    const rolls = domeSpots(293, 18, 0.15, 0.9).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: 1,
      color: r() > 0.5 ? '#e8c48a' : '#f0a0b4',
    }));
    kit.scatter(new THREE.TorusGeometry(0.045, 0.012, 5, 10), kit.std('#ffffff', { rough: 0.7 }), rolls);
    kit.mesh(new THREE.BoxGeometry(0.2, 0.08, 0.12), kit.std('#f0a0b4', { rough: 0.8 }), [0, MOUND_TOP + 0.03, 0], { rot: [0, 0.5, 0], flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.2, 0.084, 0.04), kit.std('#4a8ad8', { rough: 0.8 }), [0, MOUND_TOP + 0.03, 0], { rot: [0, 0.5, 0], flags: { crown: true } });
  },

  /*
    The Pumpkin Patch's bump: a heap of little pumpkins and gourds,
    orange, cream and green, piled in a mound, with a curl of stem on
    the top (a crown piece, within the middle).
  */
  gourdHeap: (kit, look) => {
    const rand = rng(311);
    const base = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#8a4a12', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.1),
    );
    kit.mesh(base, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const gourds = domeSpots(312, 36, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.9 + r() * 0.5, 0.7 + r() * 0.3, 0.9 + r() * 0.5),
      color: r() > 0.7 ? '#f0e0b8' : r() > 0.5 ? '#9ac060' : r() > 0.25 ? '#e8872a' : '#c8661e',
    }));
    kit.scatter(new THREE.SphereGeometry(0.09, 9, 6), kit.std('#ffffff', { rough: 0.6 }), gourds);
    const stems = domeSpots(313, 16, 0.2, 0.9).map(({ p, n, rand: r }) => ({ position: p, up: n, spin: r() * 6, scale: 1, color: '#5a7a3a' }));
    kit.scatter(new THREE.CylinderGeometry(0.014, 0.02, 0.07, 5), kit.std('#ffffff', { rough: 0.8 }), stems);
    const stemMat = kit.std('#5a7a3a', { rough: 0.8 });
    kit.mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.12, 6), stemMat, [0, MOUND_TOP + 0.04, 0], { flags: { crown: true } });
    kit.mesh(new THREE.SphereGeometry(0.03, 6, 5), stemMat, [0.05, MOUND_TOP + 0.1, 0], { flags: { crown: true } });
  },

  /*
    The Haunted Manor's bump: a heap of wrapped sweets in purple,
    orange and green, with a lollipop stuck in the top (a crown piece,
    within the middle).
  */
  treatHeap: (kit, look) => {
    const rand = rng(331);
    const base = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#2e2442', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.1),
    );
    kit.mesh(base, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const sweets = domeSpots(332, 40, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(1.2 + r() * 0.5, 0.8, 0.8),
      color: r() > 0.66 ? '#e8872a' : r() > 0.33 ? '#8ae04a' : '#c07aff',
    }));
    kit.scatter(new THREE.SphereGeometry(0.06, 8, 6), kit.std('#ffffff', { rough: 0.4 }), sweets);
    const twists = domeSpots(333, 40, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.05, 0.012, 0.05),
      color: '#f4ecd8',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.5 }), twists);
    kit.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), kit.std('#f4ecd8', { rough: 0.6 }), [0, MOUND_TOP + 0.05, 0], { flags: { crown: true } });
    kit.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 12), kit.std('#ff6aa8', { rough: 0.3 }), [0, MOUND_TOP + 0.14, 0], { rot: [Math.PI / 2, 0, 0], flags: { crown: true } });
  },

  /*
    The Gold Mine's bump: a heap of broken rock studded with gold
    nuggets, one big nugget on the top (a crown piece, within the
    middle).
  */
  oreHeap: (kit, look) => {
    const rand = rng(351);
    const base = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#3a2e24', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.14),
    );
    kit.mesh(base, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const rocks = domeSpots(352, 40, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.8 + r() * 0.7, 0.6 + r() * 0.5, 0.8 + r() * 0.7),
      color: r() > 0.5 ? '#7a6858' : '#4a3c30',
    }));
    kit.scatter(new THREE.DodecahedronGeometry(0.07, 0), kit.std('#ffffff', { rough: 0.9, flat: true }), rocks);
    const gold = domeSpots(353, 22, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.8 + r() * 0.5, 0.6, 0.8 + r() * 0.5),
      color: r() > 0.5 ? '#e0b030' : '#f6d870',
    }));
    kit.scatter(new THREE.DodecahedronGeometry(0.05, 0), kit.std('#ffffff', { rough: 0.3, metal: 0.5, flat: true }), gold);
    kit.mesh(new THREE.DodecahedronGeometry(0.1, 0), kit.std('#f0c040', { rough: 0.25, metal: 0.6, flat: true }), [0, MOUND_TOP + 0.04, 0], { scale: [1.2, 0.8, 1], flags: { crown: true } });
  },

  /*
    Frontier Town's bump: a heap of tumbleweeds, tangled round balls of
    dry straw piled in a mound, one big one on the top (a crown piece,
    within the middle).
  */
  tumbleHeap: (kit, look) => {
    const rand = rng(371);
    const base = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#8a6a3e', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.12),
    );
    kit.mesh(base, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const balls = domeSpots(372, 30, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: 0.8 + r() * 0.7,
      color: r() > 0.5 ? '#c8a868' : '#a88848',
    }));
    kit.scatter(new THREE.IcosahedronGeometry(0.09, 0), kit.std('#ffffff', { rough: 0.95, flat: true }), balls);
    const twigs = domeSpots(373, 60, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.18 + r() * 0.1, 0.012, 0.012),
      color: '#d8c080',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.9 }), twigs);
    kit.mesh(new THREE.IcosahedronGeometry(0.13, 0), kit.std('#c8a868', { rough: 0.95, flat: true }), [0, MOUND_TOP + 0.04, 0], { flags: { crown: true } });
  },

  /*
    The Fireside Lodge's bump: a heap of cushions and folded blankets in
    red, cream and mustard, a knitted hat with a pompom on the top (a
    crown piece, within the middle).
  */
  blanketHeap: (kit, look) => {
    const rand = rng(381);
    const base = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) => {
      const band = Math.floor((c.y + C) * 9 + c.x * 1.5) % 3;
      const cols = [look.color, '#e8dcc8', '#d8a860'];
      return mixed(cols[(band + 3) % 3], '#5a2a20', Math.max(0, 0.4 - (c.y + C) * 1.0) + rand() * 0.08);
    });
    kit.mesh(base, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const cushions = domeSpots(382, 20, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(1.0 + r() * 0.6, 0.55, 0.9 + r() * 0.5),
      color: ['#5a7a8a', '#d8a860', '#e8dcc8', '#b04a3a'][Math.floor(r() * 4)],
    }));
    kit.scatter(new THREE.BoxGeometry(0.16, 0.06, 0.12), kit.std('#ffffff', { rough: 1, flat: true }), cushions);
    kit.mesh(new THREE.ConeGeometry(0.1, 0.16, 8), kit.std('#5a7a8a', { rough: 1 }), [0, MOUND_TOP + 0.08, 0], { flags: { crown: true } });
    kit.mesh(new THREE.SphereGeometry(0.045, 8, 6), kit.std('#fff4e4', { rough: 1 }), [0, MOUND_TOP + 0.18, 0]);
  },

  /*
    The Ski Slope's bump: a smooth snow mogul, shaded blue low down,
    with a few ski-track grooves over it and a little red flag on the
    top (a crown piece, within the middle).
  */
  mogulBump: (kit, look) => {
    const rand = rng(401);
    const base = paintVertices(domeGeometry(28, 10, 0, 0.95), (c) =>
      mixed(look.color, '#b8d0ec', Math.max(0, 0.5 - (c.y + C) * 1.0) + rand() * 0.05),
    );
    kit.mesh(base, kit.std('#ffffff', { painted: true, rough: look.roughness }), [0, C, 0]);
    const clumps = domeSpots(402, 24, 0.1, 0.95).map(({ p, n, rand: r }) => ({
      position: p,
      up: n,
      spin: r() * 6,
      scale: new THREE.Vector3(0.8 + r() * 0.7, 0.5 + r() * 0.3, 0.8 + r() * 0.7),
      color: r() > 0.5 ? '#ffffff' : '#dbe8f6',
    }));
    kit.scatter(new THREE.DodecahedronGeometry(0.06, 0), kit.std('#ffffff', { rough: 0.8, flat: true }), clumps);
    kit.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5), kit.std('#8a8a92', { rough: 0.5 }), [0, MOUND_TOP + 0.1, 0], { flags: { crown: true } });
    kit.mesh(new THREE.BoxGeometry(0.1, 0.06, 0.01), kit.std('#d84a3a', { rough: 0.8 }), [0.05, MOUND_TOP + 0.17, 0]);
  },
};

/** A lamp that blinks, on the shared clock. */
function blinkMaterial(color: string, rate: number, halo: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uRate: { value: rate } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uRate;
      varying vec2 vUv;
      void main() {
        // On for most of a beat, off briefly: a warning light, not a strobe.
        float beat = fract(uTime * uRate + 0.25);
        float on = 0.3 + 0.7 * smoothstep(0.0, 0.08, beat) * smoothstep(0.62, 0.5, beat);
        ${
          halo
            ? 'float r = length(vUv - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, r)) * 0.55 * on; gl_FragColor = vec4(uColor * a, a);'
            : 'gl_FragColor = vec4(mix(uColor * 0.45, uColor + 0.25, on), 1.0);'
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: halo,
    depthWrite: !halo,
    blending: halo ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

/** One puff of smoke that rises, swells and fades, then starts again. */
function smokeMaterial(phase: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPhase: { value: phase } },
    vertexShader: `
      uniform float uTime;
      uniform float uPhase;
      varying float vLife;
      varying vec3 vNormal2;
      void main() {
        float life = fract(uTime * 0.28 + uPhase);
        vLife = life;
        vNormal2 = normalMatrix * normal;
        vec3 p = position * (0.55 + life * 1.1);
        p += vec3(sin(life * 5.0 + uPhase * 9.0) * 0.06, life * 0.75, cos(life * 4.0) * 0.03);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying float vLife;
      varying vec3 vNormal2;
      void main() {
        float rim = abs(normalize(vNormal2).z);
        float a = smoothstep(0.0, 0.15, vLife) * (1.0 - vLife) * 0.6 * rim * rim;
        gl_FragColor = vec4(vec3(0.62, 0.58, 0.6), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

/** Fan blades turning about their own centre. */
function fanMaterial(color: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } },
    vertexShader: `
      uniform float uTime;
      varying float vShade;
      void main() {
        float a = uTime * 5.0;
        float c = cos(a);
        float s = sin(a);
        vec3 p = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z);
        vShade = 0.75 + 0.25 * normal.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vShade;
      void main() {
        gl_FragColor = vec4(uColor * vShade * 0.8, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function buildMound(look: MoundLook): BuiltHazard {
  const kit = new Kit(true);
  MOUNDS[look.kind](kit, look);
  return kit.done();
}

/* ──────────────────────────────── pits ───────────────────────────── */

type PitLook = ObstacleLook['pit'];

/**
 * Pits whose inside is real moving water (water.tsx's WaterSurface),
 * drawn by the Pit component. Everything else is drawn by the pit
 * shader, here.
 */
export const WATER_PITS: readonly PitKind[] = [
  'moat', 'candlePool', 'lake', 'tidePool', 'puddle', 'spring', 'iceHole', 'moonPond',
  'skatingPond',
  'lilyPool',
  'rockPool',
  'plungePool',
  'brook',
  'koiPond',
  'horseTrough',
  'pierGap',
  // Coin shop (14 Dec 2026): the Campsite's fishing hole.
  'fishingHole',
  // Coin shop (14 Dec 2026): the Aquarium's touch pool.
  'touchPool',
  // Coin shop (14 Dec 2026): the Hedge Maze's wishing well.
  'wishingWell',
  // Coin shop (14 Dec 2026): the Swimming Pool's hot tub.
  'hotTub',
  // New water pits go ABOVE this comment, one line per season.
];

export function isWaterPit(kind: PitKind): boolean {
  return WATER_PITS.includes(kind);
}

const SHADER_PITS: Partial<Record<PitKind, { mode: PitMode; colors: (l: PitLook) => { a: string; b: string; c: string } }>> = {
  brokenDeck: { mode: 'chasm', colors: (l) => ({ a: l.surface, b: l.border?.color ?? l.surface, c: l.edge }) },
  kelpWhirl: { mode: 'whirlpool', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  gearShaft: { mode: 'well', colors: (l) => ({ a: l.surface, b: l.border?.color ?? l.surface, c: l.edge }) },
  paintSpill: { mode: 'chocolate', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  mushPit: { mode: 'mud', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  slimePit: { mode: 'tar', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  mineShaft: { mode: 'chasm', colors: (l) => ({ a: l.surface, b: l.border?.color ?? l.surface, c: l.edge }) },
  sinkhole: { mode: 'quicksand', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  cocoaPool: { mode: 'chocolate', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  iceCrevasse: { mode: 'chasm', colors: (l) => ({ a: l.surface, b: l.border?.color ?? l.surface, c: l.edge }) },
  hatch: { mode: 'stars', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  chasm: { mode: 'chasm', colors: (l) => ({ a: l.surface, b: l.border?.color ?? l.surface, c: l.edge }) },
  cloudGap: { mode: 'skyGap', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  crater: { mode: 'crater', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  lava: { mode: 'lava', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  quicksand: { mode: 'quicksand', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  mud: { mode: 'mud', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  chocolate: { mode: 'chocolate', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  whirlpool: { mode: 'whirlpool', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  frozenPond: { mode: 'ice', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  skylight: { mode: 'skylight', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  cargoHatch: { mode: 'cargo', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  toyBox: { mode: 'toyBox', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  tarPit: { mode: 'tar', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Sun Temple's well: the water, the sandstone of the shaft, the sun's light.
  sunWell: { mode: 'well', colors: (l) => ({ a: l.surface, b: l.border?.color ?? l.surface, c: l.edge }) },
  // The Gingerbread Village's cocoa pond: hot chocolate, drawn as the Candy Meadow's pool is.
  cocoaPond: { mode: 'chocolate', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // Dragon's Peak's treasure hole: the gold, the rock of the shaft, the glint.
  treasureHole: { mode: 'coins', colors: (l) => ({ a: l.surface, b: l.border?.color ?? l.depths, c: l.edge }) },
  // Kite Hill's rabbit hole: the earth of the burrow, the dark at the bottom of it, the white of the rabbit.
  rabbitHole: { mode: 'burrow', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Big Top's trap door: the cream of the crash mat, the dark under the ring, the gold of the star on it.
  trapDoor: { mode: 'trapDoor', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Speedway's pothole: the earth under the road, the tarmac that broke, the rain lying in the bottom.
  pothole: { mode: 'pothole', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Treehouse's hatch: the green of the leaves below, the dark of the tree between them, the hemp of the rope ladder.
  ladderHatch: { mode: 'treeHatch', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // Mini Golf's cup: the felt of the dish, the dark at the bottom of the cup, the white of the cup itself.
  golfCup: { mode: 'golfCup', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Bakery's mixing bowl: the batter, the walnut of the counter it is sunk in, the steel of the bowl.
  mixingBowl: { mode: 'batter', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Train Station's track bed: the ballast, the slate blue brick of the platform's edge, the steel of the rails.
  trackBed: { mode: 'trackBed', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Skate Park's mini bowl: the concrete of the bowl, the blue grey of the floor it is let into, the pale of its coping.
  miniBowl: { mode: 'miniBowl', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Bowling Alley's ball return: the ball waiting in it, the dark rubber the shaft is lined with, the chrome of its rails.
  ballReturn: { mode: 'ballReturn', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Arcade's token chute: the brushed steel of the hopper, the dark of the slot, the gold of the tokens.
  tokenChute: { mode: 'tokenChute', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Ice Rink's hole in the ice: the water where the lamps lie on it, the dark under the ice, the blue white of the sawn sides.
  iceCut: { mode: 'iceCut', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
  // The Construction Site's dig: the puddle at the bottom, the earth it is dug in, the timber it is shored with.
  shoredDig: { mode: 'dig', colors: (l) => ({ a: l.surface, b: l.depths, c: l.edge }) },
};

/** Four boxes round the opening, their inner faces flush with the hole. */
function frame(kit: Kit, width: number, height: number, mat: THREE.Material, y0 = 0, segments = 1) {
  const sides: [number, number, number, number][] = [
    [0, -(H + width / 2), MOAT.size + width * 2, width],
    [0, H + width / 2, MOAT.size + width * 2, width],
    [-(H + width / 2), 0, width, MOAT.size],
    [H + width / 2, 0, width, MOAT.size],
  ];
  return sides.map(([x, z, w, d]) =>
    kit.mesh(new THREE.BoxGeometry(w, height, d, w > d ? segments : 1, 1, d > w ? segments : 1), mat, [x, y0 + height / 2, z]),
  );
}

/** Spots along the outside of the opening, `out` beyond its edge. */
function ringSpots(seed: number, count: number, out: [number, number]) {
  const rand = rng(seed);
  return Array.from({ length: count }, (_, i) => {
    const t = (i + rand() * 0.6) / count;
    const side = Math.floor(t * 4);
    const along = (t * 4 - side) * 2 - 1;
    const o = H + out[0] + rand() * (out[1] - out[0]);
    const s = along * (H + 0.1);
    const p = [
      new THREE.Vector3(s, 0, -o),
      new THREE.Vector3(o, 0, s),
      new THREE.Vector3(-s, 0, o),
      new THREE.Vector3(-o, 0, -s),
    ][side];
    return { p, rand };
  });
}

/**
 * A low lumpy bank of earth, snow or rock round the opening: overlapping
 * flattened lumps, each set back by its own radius so none of them
 * hangs over the hole. `count` is per side.
 */
function lumps(kit: Kit, seed: number, colors: string[], count: number, size: [number, number], height: number) {
  const rand = rng(seed);
  const items: Item[] = [];
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < count; i++) {
      const s = size[0] + rand() * (size[1] - size[0]);
      const along = -H - 0.15 + ((i + 0.5 + (rand() - 0.5) * 0.5) / count) * (MOAT.size + 0.3);
      const o = H + s + 0.01 + rand() * 0.06;
      const p = [new THREE.Vector3(along, 0, -o), new THREE.Vector3(o, 0, along), new THREE.Vector3(-along, 0, o), new THREE.Vector3(-o, 0, -along)][side];
      items.push({
        position: p,
        spin: rand() * 6,
        scale: new THREE.Vector3(s, height * (0.75 + rand() * 0.5), s * (0.8 + rand() * 0.3)),
        color: colors[Math.floor(rand() * colors.length)],
      });
    }
  }
  return kit.scatter(new THREE.IcosahedronGeometry(1, 1), kit.std('#ffffff', { rough: 1, flat: true }), items);
}

function lilyPads(kit: Kit, spots: [number, number][]) {
  const pads = spots.map(([x, z], i) => ({
    position: new THREE.Vector3(x, 0.05, z),
    spin: i * 2.3,
    scale: 0.85 + (i % 3) * 0.15,
    color: i % 2 ? '#5d9a4a' : '#4f8a3f',
  }));
  const pad = new THREE.CircleGeometry(0.17, 14, 0.35, Math.PI * 2 - 0.7);
  pad.rotateX(-Math.PI / 2);
  kit.scatter(pad, kit.std('#ffffff', { rough: 0.6 }), pads, { float: true });
  const flowers = spots.slice(0, 2).map(([x, z]) => ({ position: new THREE.Vector3(x + 0.04, 0.075, z + 0.02), color: '#f2b6c8' }));
  kit.scatter(new THREE.SphereGeometry(0.04, 8, 5), kit.std('#ffffff', { rough: 0.5 }), flowers, { float: true });
}

function cutStone(kit: Kit, seed: number, color: string, height: number) {
  const rand = rng(seed);
  const blocks: Item[] = [];
  const w = 0.24;
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 6; i++) {
      const along = -H - w + (i + 0.5) * ((MOAT.size + w * 2) / 6);
      const o = H + w / 2;
      const p = [new THREE.Vector3(along, 0, -o), new THREE.Vector3(o, 0, along), new THREE.Vector3(-along, 0, o), new THREE.Vector3(-o, 0, -along)][side];
      const h = height * (0.85 + rand() * 0.3);
      blocks.push({
        position: p.setY(h / 2),
        spin: side % 2 ? Math.PI / 2 : 0,
        scale: new THREE.Vector3((MOAT.size + w * 2) / 6 - 0.02, h, w),
        color: mixed(color, '#3a342c', rand() * 0.35),
      });
    }
  }
  kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.95 }), blocks);
}

/** Diagonal stripes (hazard tape, candy stripes) on a box's faces. */
function striped(kit: Kit, a: string, b: string, width: number, rough = 0.6, metal = 0) {
  return (geo: THREE.BufferGeometry, at: [number, number, number]) =>
    kit.mesh(
      paintFaces(geo, (c) => col(Math.floor((c.x + at[0] + c.z + at[2]) / width) % 2 === 0 ? a : b)),
      kit.std('#ffffff', { painted: true, rough, metal }),
      at,
    );
}

function stripedFrame(kit: Kit, width: number, height: number, a: string, b: string, stripe: number) {
  const paint = striped(kit, a, b, stripe);
  const sides: [number, number, number, number][] = [
    [0, -(H + width / 2), MOAT.size + width * 2, width],
    [0, H + width / 2, MOAT.size + width * 2, width],
    [-(H + width / 2), 0, width, MOAT.size],
    [H + width / 2, 0, width, MOAT.size],
  ];
  for (const [x, z, w, d] of sides) {
    paint(new THREE.BoxGeometry(w, height, d, w > d ? 24 : 2, 1, d > w ? 24 : 2), [x, height / 2, z]);
  }
}

const PITS: Record<PitKind, (kit: Kit, look: PitLook) => void> = {
  // The castle moat: cut kerbstones, lily pads.
  moat: (kit, look) => {
    cutStone(kit, 201, look.border?.color ?? '#8a7c66', 0.13);
    lilyPads(kit, [
      [-0.55, -0.5],
      [0.6, 0.45],
      [-0.2, 0.62],
    ]);
  },

  // Sunset reflecting pool: old kerb, tea-lights floating on it.
  candlePool: (kit, look) => {
    cutStone(kit, 211, look.border?.color ?? '#6b5f52', 0.12);
    const spots: [number, number][] = [
      [-0.55, -0.45],
      [0.5, -0.6],
      [0.6, 0.5],
      [-0.45, 0.55],
      [0.05, 0.05],
    ];
    const cups = spots.map(([x, z]) => ({ position: new THREE.Vector3(x, 0.05, z), color: '#f4ead8' }));
    kit.scatter(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14), kit.std('#ffffff', { rough: 0.6 }), cups, { float: true });
    const flames = spots.map(([x, z]) => ({ position: new THREE.Vector3(x, 0.11, z), color: '#ffd27a' }));
    kit.scatter(new THREE.ConeGeometry(0.035, 0.09, 6), kit.basic('#ffffff'), flames, { float: true });
    const glows = spots.map(([x, z]) => ({ position: new THREE.Vector3(x, 0.047, z), color: '#ff9a3c' }));
    const disc = new THREE.CircleGeometry(0.3, 16);
    disc.rotateX(-Math.PI / 2);
    kit.scatter(disc, kit.basic('#ffffff', { additive: true, opacity: 0.6 }), glows, { float: true });
    const ivy = ringSpots(212, 9, [0.12, 0.13]).map(({ p, rand }) => ({
      position: p.setY(0.12),
      scale: new THREE.Vector3(0.08 + rand() * 0.03, 0.03, 0.07),
      color: rand() > 0.5 ? '#4f7a45' : '#5e8a4d',
    }));
    kit.scatter(new THREE.SphereGeometry(1, 6, 4), kit.std('#ffffff', { rough: 0.8 }), ivy);
  },

  // A jungle lake: soft earth bank, reeds and cattails, lily pads.
  lake: (kit, look) => {
    lumps(kit, 221, [look.border?.color ?? '#5c4a2e', '#4a3b24', '#6a5636'], 10, [0.20, 0.30], 0.08);
    lilyPads(kit, [
      [-0.5, -0.55],
      [0.55, 0.35],
      [-0.6, 0.4],
      [0.2, -0.3],
    ]);
    const reeds: Item[] = [];
    for (const [cx, cz] of [
      [-H - 0.12, -H - 0.1],
      [H + 0.12, H + 0.05],
      [-H - 0.1, H + 0.12],
    ]) {
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9;
        reeds.push({
          position: new THREE.Vector3(cx + Math.cos(a) * 0.08, 0.2, cz + Math.sin(a) * 0.08),
          up: new THREE.Vector3(Math.cos(a) * 0.15, 1, Math.sin(a) * 0.15).normalize(),
          scale: new THREE.Vector3(1, 0.8 + (i % 3) * 0.2, 1),
          color: i % 2 ? '#5f7d3f' : '#7a9a4a',
        });
      }
    }
    kit.scatter(new THREE.ConeGeometry(0.035, 0.5, 5), kit.std('#ffffff', { rough: 0.9 }), reeds);
    const heads = reeds.filter((_, i) => i % 3 === 0).map((r) => ({ position: r.position.clone().setY(0.36), color: '#6b4a2e' }));
    kit.scatter(new THREE.CapsuleGeometry(0.04, 0.1, 2, 6), kit.std('#ffffff', { rough: 0.9 }), heads);
  },

  // Space station: an open hatch, hazard-striped coaming, lights.
  hatch: (kit, look) => {
    stripedFrame(kit, 0.24, 0.1, '#f2c230', '#22242c', 0.16);
    const lip = kit.basic(look.edge);
    for (const [x, z, w, d] of [
      [0, -H + 0.012, MOAT.size, 0.024],
      [0, H - 0.012, MOAT.size, 0.024],
      [-H + 0.012, 0, 0.024, MOAT.size],
      [H - 0.012, 0, 0.024, MOAT.size],
    ] as const) {
      kit.mesh(new THREE.BoxGeometry(w, 0.02, d), lip, [x, 0.045, z]);
    }
    const lamps = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sz]) => ({ position: new THREE.Vector3(sx * (H + 0.12), 0.13, sz * (H + 0.12)), color: '#ffb347' }));
    kit.scatter(new THREE.CylinderGeometry(0.06, 0.07, 0.06, 10), kit.basic('#ffffff'), lamps);
    const bolts = ringSpots(231, 20, [0.12, 0.12]).map(({ p }) => ({ position: p.setY(0.105), color: '#4a4f5c' }));
    kit.scatter(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 6), kit.std('#ffffff', { metal: 0.6, rough: 0.4 }), bolts);
    void look;
  },

  // Quicksand: a sinking swirl with damp sand round it.
  quicksand: (kit, look) => {
    const ring = new THREE.RingGeometry(H * Math.SQRT2 * 0.99, H * Math.SQRT2 + 0.35, 4, 1, Math.PI / 4);
    ring.rotateX(-Math.PI / 2);
    kit.mesh(ring, kit.std(mixed(look.surface, '#7a5a30', 0.35).getStyle(), { rough: 1 }), [0, 0.012, 0]);
    frame(kit, 0.12, 0.02, kit.std(mixed(look.surface, '#7a5a30', 0.35).getStyle(), { rough: 1 }), 0.002);
    lumps(kit, 241, [look.surface, mixed(look.surface, '#8a6a3a', 0.2).getStyle()], 6, [0.2, 0.3], 0.04);
  },

  // A rain puddle with leaves floating on it.
  puddle: (kit, look) => {
    lumps(kit, 251, [look.border?.color ?? '#6e4a28', '#5a3c22'], 9, [0.18, 0.28], 0.06);
    const hues = ['#c8502e', '#d9822b', '#e3a83a', '#a8432a'];
    const rand = rng(252);
    const floating = Array.from({ length: 9 }, (_, i) => ({
      position: new THREE.Vector3((rand() * 2 - 1) * 0.75, 0.05, (rand() * 2 - 1) * 0.75),
      spin: rand() * 6,
      scale: new THREE.Vector3(0.22, 1, 0.22),
      color: hues[i % hues.length],
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { rough: 0.6, side: THREE.DoubleSide }), floating, { float: true });
    const fallen = ringSpots(253, 14, [0.1, 0.4]).map(({ p, rand: r }, i) => ({
      position: p.setY(0.015),
      spin: r() * 6,
      scale: new THREE.Vector3(0.2, 1, 0.2),
      color: hues[i % hues.length],
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { rough: 0.8, side: THREE.DoubleSide }), fallen);
  },

  // An ice-fishing hole: a thick collar of broken ice, cracks, a flag.
  iceHole: (kit, look) => {
    const rand = rng(261);
    // Set back by half a slab's diagonal, so none overhangs the hole.
    const slabs = ringSpots(262, 26, [0.2, 0.26]).map(({ p, rand: r }) => ({
      position: p.setY(0.04),
      spin: r() * 6,
      scale: new THREE.Vector3(0.22 + r() * 0.1, 0.08 + r() * 0.05, 0.16 + r() * 0.08),
      color: r() > 0.5 ? '#d6eef5' : '#b4dbe8',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.2, metal: 0.05, flat: true }), slabs);
    const cracks: Item[] = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2 + rand() * 0.3;
      const r = H * 1.35 + 0.25 + rand() * 0.2;
      return {
        position: new THREE.Vector3(Math.cos(a) * r, 0.012, Math.sin(a) * r),
        spin: -a,
        scale: new THREE.Vector3(0.45 + rand() * 0.3, 1, 1),
        color: look.edge,
      };
    });
    const crack = new THREE.PlaneGeometry(1, 0.018);
    crack.rotateX(-Math.PI / 2);
    kit.scatter(crack, kit.basic('#ffffff', { opacity: 0.8 }), cracks);
    // The tip-up: a little flag that pops up when a fish bites.
    kit.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5), kit.std('#6b4a30'), [-H - 0.28, 0.21, H + 0.18]);
    const flag = new THREE.PlaneGeometry(0.16, 0.11);
    kit.mesh(flag, kit.std('#f0803c', { side: THREE.DoubleSide }), [-H - 0.2, 0.37, H + 0.18]);
  },

  // A chasm in the cavern floor, violet light rising, crystals at its lip.
  chasm: (kit, look) => {
    lumps(kit, 271, ['#6a5a86', '#57497a', look.border?.color ?? '#4e4263'], 9, [0.19, 0.28], 0.09);
    const shard = new THREE.LatheGeometry(
      [new THREE.Vector2(0, -0.1), new THREE.Vector2(1, -0.1), new THREE.Vector2(1, 0.75), new THREE.Vector2(0, 1)],
      6,
    );
    const shards: Item[] = [];
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].forEach(([sx, sz], k) => {
      for (let i = 0; i < 3; i++) {
        shards.push({
          position: new THREE.Vector3(sx * (H + 0.16 + i * 0.05), 0, sz * (H + 0.14 + (2 - i) * 0.06)),
          up: new THREE.Vector3(sx * (0.3 + i * 0.2), 1, sz * (0.5 - i * 0.15)).normalize(),
          spin: i + k,
          scale: new THREE.Vector3(0.06, 0.32 - i * 0.07, 0.06),
          color: ['#c98aff', '#8fd8ff', '#e0b0ff'][i],
        });
      }
    });
    kit.scatter(shard, kit.std('#ffffff', { rough: 0.2, flat: true, emissive: look.edge, glow: 0.6 }), shards);
    const glow = new THREE.RingGeometry(H * Math.SQRT2 * 0.99, H * Math.SQRT2 + 0.5, 4, 1, Math.PI / 4);
    glow.rotateX(-Math.PI / 2);
    kit.mesh(glow, kit.basic(look.edge, { additive: true, opacity: 0.18 }), [0, 0.01, 0]);
  },

  // A gap in the clouds: puffs of cloud all round the hole.
  cloudGap: (kit, look) => {
    const items = ringSpots(281, 30, [0.0, 0.0]).map(({ p, rand }) => {
      const r = 0.16 + rand() * 0.12;
      // Pushed out by its own radius, so no puff hangs over the hole.
      const out = p.clone().setY(0);
      if (Math.abs(out.x) > Math.abs(out.z)) out.x += Math.sign(out.x) * r;
      else out.z += Math.sign(out.z) * r;
      return { position: out.setY(r * 0.25), scale: new THREE.Vector3(r, r * 0.75, r), color: rand() > 0.3 ? '#ffffff' : '#e3eef8' };
    });
    kit.scatter(new THREE.SphereGeometry(1, 12, 8), kit.std('#ffffff', { rough: 1, emissive: '#ffffff', glow: 0.2 }), items);
    void look;
  },

  // An impact crater: a raised rim of regolith and thrown-out rocks.
  crater: (kit, look) => {
    const rim = look.border?.color ?? look.surface;
    lumps(kit, 290, [rim, mixed(rim, '#ffffff', 0.2).getStyle(), mixed(rim, '#5c606b', 0.25).getStyle()], 8, [0.26, 0.36], 0.15);
    const rocks = ringSpots(291, 18, [0.35, 0.8]).map(({ p, rand }) => ({
      position: p.setY(0.01),
      spin: rand() * 6,
      scale: 0.035 + rand() * 0.05,
      color: rand() > 0.5 ? '#9a9ea8' : '#7c808b',
    }));
    kit.scatter(new THREE.IcosahedronGeometry(1, 0), kit.std('#ffffff', { rough: 1, flat: true }), rocks);
  },

  // A frozen pond with a snowbank round it.
  frozenPond: (kit, look) => {
    lumps(kit, 301, [look.border?.color ?? '#dae7f0', '#f4f8fb', '#e8f0f6'], 11, [0.20, 0.32], 0.10);
  },

  // A lava pool ringed with basalt, glow spilling on the ground, embers.
  lava: (kit, look) => {
    const glow = new THREE.RingGeometry(H * Math.SQRT2 * 0.99, H * Math.SQRT2 + 0.6, 4, 1, Math.PI / 4);
    glow.rotateX(-Math.PI / 2);
    kit.mesh(glow, kit.basic(look.surface, { additive: true, opacity: 0.3 }), [0, 0.01, 0]);
    lumps(kit, 311, [look.border?.color ?? '#4a3336', '#2e2224', '#3a2a2c'], 10, [0.18, 0.28], 0.10);
    const embers = Array.from({ length: 10 }, (_, i) => ({
      position: new THREE.Vector3(Math.cos(i * 2.4) * 0.7, 0.4 + (i % 4) * 0.13, Math.sin(i * 2.4) * 0.7),
      color: i % 2 ? '#ffd23f' : '#ff8c2e',
    }));
    kit.scatter(new THREE.SphereGeometry(0.018, 5, 4), kit.basic('#ffffff'), embers);
  },

  // A farmyard mud puddle with straw scattered round it.
  mud: (kit, look) => {
    lumps(kit, 321, [look.border?.color ?? '#6e5433', '#5a4428'], 9, [0.18, 0.28], 0.06);
    const straws = ringSpots(322, 20, [0.15, 0.55]).map(({ p, rand }) => ({
      position: p.setY(0.012),
      up: new THREE.Vector3(1, 0.05, 0).normalize(),
      spin: rand() * 6,
      color: rand() > 0.5 ? '#e3c56f' : '#c9a24c',
    }));
    kit.scatter(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 3), kit.std('#ffffff', { rough: 1 }), straws);
  },

  // Dino Valley's tar pit: dark rock round it, and the ribs of something
  // that wandered in long ago arching up beside it — outside the hole,
  // so nothing hangs over where a die falls in.
  tarPit: (kit, look) => {
    lumps(kit, 341, [look.border?.color ?? '#5a4a3a', '#3f342a', '#6e5a40'], 9, [0.18, 0.3], 0.1);
    const bone = kit.std('#e6dcc0', { rough: 0.7 });
    for (const [z, r] of [[-0.35, 0.2], [-0.12, 0.26], [0.12, 0.27], [0.35, 0.21]] as const) {
      kit.mesh(new THREE.TorusGeometry(r, 0.028, 6, 12, Math.PI), bone, [-H - 0.2, 0, z], { rot: [0, Math.PI / 2, 0] });
    }
    kit.mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.95, 7), bone, [-H - 0.2, 0.04, 0], { rot: [Math.PI / 2, 0, 0] });
  },

  /*
    The Sun Temple's well (season 2, 21 Oct 2026): a square well of cut
    sandstone going down to sunlit water (the shader), a kerb of blocks
    round it with a small gold sun on each corner, and marigold petals
    on the stone. Nothing over the opening.
  */
  sunWell: (kit, look) => {
    cutStone(kit, 351, look.border?.color ?? '#c8a264', 0.15);
    const gold = kit.std('#f0b240', { rough: 0.35, metal: 0.5, emissive: '#ff9a2a', glow: 0.2 });
    const suns = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sz]) => ({ position: new THREE.Vector3(sx * (H + 0.12), 0.17, sz * (H + 0.12)), scale: 1 }));
    kit.scatter(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12), gold, suns);
    kit.scatter(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), kit.basic('#fff0b0'), suns);
    const petals = ringSpots(352, 14, [0.3, 0.42]).map(({ p, rand }) => ({
      position: p.setY(0.012),
      spin: rand() * 6,
      scale: new THREE.Vector3(0.05 + rand() * 0.03, 0.015, 0.035),
      color: rand() > 0.5 ? '#f0b240' : '#e07a2a',
    }));
    kit.scatter(new THREE.SphereGeometry(1, 6, 4), kit.std('#ffffff', { rough: 0.7 }), petals);
  },

  /*
    The Moon Garden's pond: a still pool edged with river stones, the
    moon's reflection lying on the water, lotus pads and two open lotus
    flowers floating, and a little stone lantern on the bank.
  */
  moonPond: (kit, look) => {
    lumps(kit, 361, [look.border?.color ?? '#6c758c', '#56688a', '#7f8aa6'], 9, [0.18, 0.28], 0.1);
    const moon = new THREE.CircleGeometry(0.32, 20);
    moon.rotateX(-Math.PI / 2);
    kit.mesh(moon, kit.basic('#f4f0e0', { opacity: 0.55 }), [0.18, 0.052, -0.12], { flags: { float: true } });
    const pad = new THREE.CircleGeometry(0.15, 14, 0.35, Math.PI * 2 - 0.7);
    pad.rotateX(-Math.PI / 2);
    const spots: [number, number][] = [
      [-0.55, 0.5],
      [0.58, 0.52],
      [-0.5, -0.56],
    ];
    const pads = spots.map(([x, z], i) => ({
      position: new THREE.Vector3(x, 0.05, z),
      spin: i * 2.1,
      scale: 0.9 + (i % 2) * 0.2,
      color: i % 2 ? '#3f6a4a' : '#4f7a55',
    }));
    kit.scatter(pad, kit.std('#ffffff', { rough: 0.6 }), pads, { float: true });
    const petals: Item[] = [];
    for (const [x, z] of spots.slice(0, 2)) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        petals.push({
          position: new THREE.Vector3(x + Math.cos(a) * 0.045, 0.085, z + Math.sin(a) * 0.045),
          up: new THREE.Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(),
          color: k % 2 ? '#ffd9e8' : '#fff4f8',
        });
      }
    }
    kit.scatter(new THREE.ConeGeometry(0.035, 0.09, 5), kit.std('#ffffff', { rough: 0.7 }), petals, { float: true });
    const hearts = spots.slice(0, 2).map(([x, z]) => ({ position: new THREE.Vector3(x, 0.08, z), color: '#ffe9b0' }));
    kit.scatter(new THREE.SphereGeometry(0.025, 6, 5), kit.std('#ffffff', { rough: 0.6 }), hearts, { float: true });
    const stone = kit.std('#8a93a8', { rough: 0.95 });
    kit.mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 8), stone, [H + 0.3, 0.08, -H - 0.25]);
    kit.mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), kit.basic('#ffe9b0'), [H + 0.3, 0.22, -H - 0.25]);
    kit.mesh(new THREE.ConeGeometry(0.16, 0.1, 6), stone, [H + 0.3, 0.33, -H - 0.25]);
    void look;
  },

  /*
    The Gingerbread Village's cocoa pond (Sugar & Snow, 8 Nov 2026): hot
    chocolate (the shader) in a kerb of biscuit blocks with icing dripped
    over them, two marshmallows floating on it, a candy cane leaning in
    from the kerb, and a dusting of sugar. Nothing over the opening but
    the marshmallows, which float.
  */
  cocoaPond: (kit, look) => {
    cutStone(kit, 371, look.border?.color ?? '#c98a4b', 0.14);
    const icing = kit.std('#fff8f0', { rough: 0.5 });
    // Set back from the hole by more than a drip's own reach, so none hangs over it.
    const drips = ringSpots(372, 18, [0.14, 0.24]).map(({ p, rand }) => ({
      position: p.setY(0.16),
      scale: new THREE.Vector3(0.04 + rand() * 0.03, 0.03, 0.04 + rand() * 0.03),
    }));
    kit.scatter(new THREE.SphereGeometry(1, 8, 6), icing, drips);
    const mallows = [
      [-0.3, 0.25],
      [0.32, -0.2],
    ].map(([x, z], i) => ({ position: new THREE.Vector3(x, 0.07, z), spin: i * 1.3, color: i ? '#fff4f8' : '#fffaf2' }));
    kit.scatter(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 14), kit.std('#ffffff', { rough: 0.9 }), mallows, { float: true });
    // The candy cane leaning on the kerb.
    const cream = kit.std('#f4e6d0', { rough: 0.45 });
    const crimson = kit.std('#b84a5c', { rough: 0.45 });
    const cx = H + 0.28;
    const cz = -H - 0.1;
    kit.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), cream, [cx, 0.3, cz], { rot: [0, 0, -0.35] });
    for (let k = 0; k < 5; k++) {
      const t = -0.22 + k * 0.11;
      kit.mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.035, 8), crimson, [cx + Math.sin(0.35) * t, 0.3 + Math.cos(0.35) * t, cz], {
        rot: [0, 0, -0.35],
      });
    }
    const sugar = ringSpots(373, 20, [0.05, 0.3]).map(({ p, rand }) => ({
      position: p.setY(0.165),
      scale: 0.5 + rand() * 0.6,
    }));
    kit.scatter(new THREE.BoxGeometry(0.02, 0.02, 0.02), kit.std('#ffffff', { rough: 0.3 }), sugar);
  },

  /*
    The Twinkle Market's skating pond: a hole in the ice, drawn as water
    by the Pit component. Round it, slabs of snowy ice set back from the
    edge, a pair of skates left on the bank, a lantern on a post lighting
    the ice, and a scatter of snow.
  */
  skatingPond: (kit, look) => {
    const slabs = ringSpots(381, 24, [0.2, 0.28]).map(({ p, rand: r }) => ({
      position: p.setY(0.04),
      spin: r() * 6,
      scale: new THREE.Vector3(0.22 + r() * 0.1, 0.08 + r() * 0.04, 0.16 + r() * 0.08),
      color: r() > 0.5 ? '#eaf1f8' : '#d2dfec',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.3, metal: 0.05, flat: true }), slabs);
    // The skates: two boots with blades, side by side on the bank.
    for (const dx of [-0.07, 0.07]) {
      kit.mesh(new THREE.BoxGeometry(0.08, 0.1, 0.16), kit.std('#3a2a26', { rough: 0.7 }), [H + 0.32 + dx, 0.13, H + 0.2]);
      kit.mesh(new THREE.BoxGeometry(0.012, 0.03, 0.18), kit.std('#c8d0dc', { rough: 0.3, metal: 0.6 }), [H + 0.32 + dx, 0.065, H + 0.2]);
      kit.mesh(new THREE.BoxGeometry(0.09, 0.03, 0.09), kit.std('#b84a5c', { rough: 0.8 }), [H + 0.32 + dx, 0.19, H + 0.17]);
    }
    // The lantern post on the far bank.
    const wood = kit.std('#4a3a2e', { rough: 0.9 });
    kit.mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.6, 6), wood, [-H - 0.28, 0.3, -H - 0.22]);
    kit.mesh(new THREE.BoxGeometry(0.12, 0.14, 0.12), kit.basic('#ffe2a8'), [-H - 0.28, 0.66, -H - 0.22]);
    kit.mesh(new THREE.ConeGeometry(0.1, 0.07, 4), wood, [-H - 0.28, 0.76, -H - 0.22]);
    const disc = new THREE.CircleGeometry(0.4, 16);
    disc.rotateX(-Math.PI / 2);
    kit.mesh(disc, kit.basic('#ffd27a', { additive: true, opacity: 0.25 }), [-H - 0.28, 0.012, -H - 0.22]);
    void look;
  },

  // A tide pool: rocks round it, a starfish and a shell on them.
  tidePool: (kit, look) => {
    lumps(kit, 331, ['#a89a84', '#8f8270', '#c2b49a'], 9, [0.20, 0.32], 0.14);
    const star = new THREE.ExtrudeGeometry(starShape(5, 0.17, 0.07), {
      depth: 0.03,
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      bevelSegments: 1,
    });
    star.rotateX(-Math.PI / 2);
    kit.mesh(star, kit.std('#f0804a', { rough: 0.7 }), [-H - 0.3, 0.16, H - 0.3], { rot: [0, 0.4, 0], scale: 1.5 });
    kit.mesh(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), kit.std('#f4d9cc', { rough: 0.5 }), [-H - 0.2, 0.1, H + 0.15], {
      scale: [1, 0.6, 1.2],
    });
    void look;
  },

  // A chocolate fondue pool in a candy-striped rim, marshmallows by it.
  chocolate: (kit, look) => {
    stripedFrame(kit, 0.2, 0.12, look.border?.color ?? '#f2a0c4', '#fff4f8', 0.18);
    const mallows = [
      [-H - 0.25, -H + 0.3],
      [H + 0.26, H - 0.2],
    ].map(([x, z], i) => ({ position: new THREE.Vector3(x, 0.08, z), spin: i, color: i ? '#ffe3ef' : '#fffaf2' }));
    kit.scatter(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 14), kit.std('#ffffff', { rough: 0.9 }), mallows);
    kit.mesh(new THREE.ConeGeometry(0.09, 0.18, 10), kit.std('#e0405e', { rough: 0.5 }), [H + 0.25, 0.09, -H - 0.22], { rot: [Math.PI, 0, 0] });
    kit.mesh(new THREE.ConeGeometry(0.07, 0.05, 6), kit.std('#4f9a4a', { rough: 0.8 }), [H + 0.25, 0.2, -H - 0.22]);
  },

  // A glowing spring: mossy stones, little glowing mushrooms, spores.
  spring: (kit, look) => {
    lumps(kit, 341, [look.border?.color ?? '#33684a', '#2c5a40', '#3d7454'], 9, [0.19, 0.28], 0.09);
    const shrooms = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sz], i) => ({ position: new THREE.Vector3(sx * (H + 0.2), 0.1 + (i % 2) * 0.03, sz * (H + 0.18)), color: '#9ff5e0' }));
    kit.scatter(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 6), kit.std('#d8efe4'), shrooms.map((s) => ({ ...s, position: s.position.clone().setY(0.08) })));
    kit.scatter(new THREE.SphereGeometry(0.09, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), kit.basic('#ffffff'), shrooms);
    const spores = Array.from({ length: 12 }, (_, i) => ({
      position: new THREE.Vector3(Math.cos(i * 2.2) * 0.8, 0.35 + (i % 5) * 0.12, Math.sin(i * 2.2) * 0.8),
      color: i % 3 ? '#b8f0e0' : '#e8ffb0',
    }));
    kit.scatter(new THREE.SphereGeometry(0.02, 5, 4), kit.basic('#ffffff'), spores);
  },

  // A ship's open cargo hatch: wooden coaming, a grating set aside, rope.
  cargoHatch: (kit, look) => {
    frame(kit, 0.18, 0.14, kit.std(look.border?.color ?? '#6e4a2a', { rough: 0.85 }), 0, 6);
    const slats: Item[] = [];
    for (let i = 0; i < 6; i++) {
      slats.push({ position: new THREE.Vector3(-H - 0.55, 0.03, -0.6 + i * 0.24), scale: new THREE.Vector3(0.7, 0.04, 0.1), color: '#9a7048' });
    }
    for (const x of [-H - 0.82, -H - 0.28]) {
      slats.push({ position: new THREE.Vector3(x, 0.05, 0), scale: new THREE.Vector3(0.08, 0.04, 1.42), color: '#7a5634' });
    }
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.85 }), slats);
    kit.mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 16), kit.std('#c9b088', { rough: 1 }), [H + 0.35, 0.05, H + 0.3], { rot: [Math.PI / 2, 0, 0] });
    kit.mesh(new THREE.TorusGeometry(0.09, 0.045, 6, 14), kit.std('#b89c74', { rough: 1 }), [H + 0.35, 0.12, H + 0.3], { rot: [Math.PI / 2, 0, 0] });
  },

  // A whirlpool: rough coral stone round it, bubbles rising.
  whirlpool: (kit, look) => {
    lumps(kit, 351, [look.border?.color ?? '#125460', '#1a6a74', '#c46a8a'], 9, [0.19, 0.28], 0.10);
    const bubbles = Array.from({ length: 10 }, (_, i) => ({
      position: new THREE.Vector3(Math.cos(i * 2.5) * 0.5, 0.35 + (i % 5) * 0.14, Math.sin(i * 2.5) * 0.5),
      scale: 0.6 + (i % 3) * 0.3,
    }));
    kit.scatter(new THREE.SphereGeometry(0.04, 8, 6), kit.std('#cff4fa', { rough: 0.1, opacity: 0.55, emissive: '#3fbccc', glow: 0.3 }), bubbles);
  },

  // An open skylight, warm light coming up, its glass panes propped open.
  skylight: (kit, look) => {
    frame(kit, 0.16, 0.16, kit.std(look.border?.color ?? '#717691', { metal: 0.5, rough: 0.45 }));
    const glass = kit.std('#a9d0ec', { rough: 0.1, metal: 0.2, opacity: 0.6, side: THREE.DoubleSide, emissive: '#3a5878', glow: 0.5 });
    const bar = kit.std('#5a5f78', { metal: 0.5, rough: 0.4 });
    // Hinged along the back and left edges, tipped OUT, away from the hole.
    const back = new THREE.Group();
    back.position.set(0, 0.16, -H - 0.16);
    back.rotation.x = -0.55;
    const left = new THREE.Group();
    left.position.set(-H - 0.16, 0.16, 0);
    left.rotation.z = 0.55;
    kit.group.add(back, left);
    for (const [g, w, d, ox, oz] of [
      [back, MOAT.size, 0.9, 0, -0.45],
      [left, 0.9, MOAT.size, -0.45, 0],
    ] as const) {
      const pane = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(w, 0.02, d)), glass);
      pane.position.set(ox, 0, oz);
      pane.userData.hazard = {};
      g.add(pane);
      const rail = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(w + 0.04, 0.04, d + 0.04)), bar);
      rail.scale.set(w > d ? 1 : 0.06, 1, w > d ? 0.06 : 1);
      rail.position.set(w > d ? ox : ox * 2, 0, w > d ? oz * 2 : oz);
      rail.userData.hazard = {};
      g.add(rail);
    }
    const glow = new THREE.RingGeometry(H * Math.SQRT2 * 0.99, H * Math.SQRT2 + 0.45, 4, 1, Math.PI / 4);
    glow.rotateX(-Math.PI / 2);
    kit.mesh(glow, kit.basic(look.edge, { additive: true, opacity: 0.22 }), [0, 0.01, 0]);
  },

  // An open toy box: painted sides, a trim, and its lid standing up.
  toyBox: (kit, look) => {
    const side = look.border?.color ?? '#9e2f2f';
    frame(kit, 0.16, 0.24, kit.std(side, { rough: 0.6 }));
    frame(kit, 0.2, 0.04, kit.std(look.edge, { rough: 0.5 }), 0.24);
    const lid = new THREE.Group();
    lid.position.set(0, 0.28, -H - 0.18);
    lid.rotation.x = -0.25;
    kit.group.add(lid);
    const board = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(MOAT.size + 0.4, 0.95, 0.08)), kit.std(side, { rough: 0.6 }));
    board.position.set(0, 0.47, -0.04);
    board.userData.hazard = {};
    const trim = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(MOAT.size + 0.44, 0.08, 0.1)), kit.std(look.edge, { rough: 0.5 }));
    trim.position.set(0, 0.92, -0.04);
    trim.userData.hazard = {};
    const star = new THREE.Mesh(kit.geo(new THREE.ShapeGeometry(starShape(5, 0.22, 0.1))), kit.std(look.edge, { rough: 0.5 }));
    star.position.set(0, 0.5, 0.005);
    star.userData.hazard = {};
    lid.add(board, trim, star);
    kit.mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), kit.std('#4a8fd8', { rough: 0.5 }), [H + 0.3, 0.08, H + 0.1], { rot: [0, 0.5, 0] });
    kit.mesh(new THREE.SphereGeometry(0.1, 12, 8), kit.std('#f2c14e', { rough: 0.4 }), [-H - 0.28, 0.1, H + 0.2]);
  },

  /*
    The Butterfly House's lily pool (Wind & Wings, 11 Dec 2026): real
    water, drawn by the Pit component. A formal pool in a coping of
    pale dressed stone, with a squared block at each corner. On the
    water, the giant lily pads a Victorian glasshouse was built to
    show off, each with its rim turned up like a tray, two open water
    lilies, and a frog sitting on the biggest pad. A clay pot of
    papyrus stands at one corner of the coping and a smaller pot at
    the corner opposite. Nothing over the opening but what floats.
  */
  lilyPool: (kit, look) => {
    const rand = rng(411);
    const stone = look.border?.color ?? '#e9e4d6';
    const w = 0.26;
    const coping: Item[] = [];
    for (let side = 0; side < 4; side++) {
      // Not the same number of stones on every side: it was laid by hand.
      const count = side % 2 ? 3 : 4;
      const len = MOAT.size / count;
      for (let i = 0; i < count; i++) {
        const along = -H + (i + 0.5) * len;
        const o = H + w / 2;
        const p = [new THREE.Vector3(along, 0, -o), new THREE.Vector3(o, 0, along), new THREE.Vector3(-along, 0, o), new THREE.Vector3(-o, 0, -along)][side];
        const h = 0.11 + rand() * 0.016;
        coping.push({
          position: p.setY(h / 2),
          spin: side % 2 ? Math.PI / 2 : 0,
          scale: new THREE.Vector3(len - 0.014, h, w),
          color: mixed(stone, '#b9b09a', rand() * 0.32),
        });
      }
    }
    // The corner blocks stand a little proud, with their inner corner exactly on the hole's.
    const block = w + 0.035;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      coping.push({
        position: new THREE.Vector3(sx * (H + block / 2), 0.078, sz * (H + block / 2)),
        scale: new THREE.Vector3(block, 0.156, block),
        color: mixed(stone, '#ffffff', 0.25),
      });
    }
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.9 }), coping);

    // The pads: [x, z, radius]. The first is the frog's.
    const spots: [number, number, number][] = [
      [-0.4, -0.36, 0.37],
      [0.5, 0.44, 0.29],
      [0.5, -0.56, 0.2],
      [-0.54, 0.56, 0.17],
    ];
    const NOTCH = 0.5;
    const disc = new THREE.CircleGeometry(1, 22, NOTCH / 2, Math.PI * 2 - NOTCH);
    disc.rotateX(-Math.PI / 2);
    kit.scatter(
      disc,
      kit.std('#ffffff', { rough: 0.6 }),
      spots.map(([x, z, r], i) => ({ position: new THREE.Vector3(x, 0.05, z), spin: i * 1.9 + 0.4, scale: r, color: i % 2 ? '#5d9a4a' : '#4f8a3f' })),
      { float: true },
    );
    const rim = kit.std('#6fae52', { rough: 0.6 });
    spots.slice(0, 2).forEach(([x, z, r], i) => {
      const ring = new THREE.TorusGeometry(r, 0.016, 5, 24, Math.PI * 2 - NOTCH);
      ring.rotateZ(NOTCH / 2);
      ring.rotateX(-Math.PI / 2);
      kit.mesh(ring, rim, [x, 0.064, z], { rot: [0, i * 1.9 + 0.4, 0], flags: { float: true } });
    });

    // Two water lilies, open: a round of pale petals and a round of pink inside it.
    const petals: Item[] = [];
    const hearts: Item[] = [];
    for (const [x, z, turn] of [[0.22, -0.02, 0.2], [-0.2, 0.52, 1.1]] as const) {
      for (const [count, reach, lean, hue] of [[8, 0.07, 1.1, '#fbe6ee'], [5, 0.035, 0.55, '#f4b8cc']] as const) {
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2 + turn;
          petals.push({
            position: new THREE.Vector3(x + Math.cos(a) * reach, 0.085, z + Math.sin(a) * reach),
            up: new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize(),
            color: hue,
          });
        }
      }
      hearts.push({ position: new THREE.Vector3(x, 0.085, z), color: '#eec35a' });
    }
    kit.scatter(new THREE.ConeGeometry(0.034, 0.1, 5), kit.std('#ffffff', { rough: 0.7 }), petals, { float: true });
    kit.scatter(new THREE.SphereGeometry(0.026, 6, 5), kit.std('#ffffff', { rough: 0.6 }), hearts, { float: true });

    // The frog, on the big pad, looking toward the player.
    const [fx, fz] = [spots[0][0] + 0.06, spots[0][1] + 0.04];
    const frog = kit.std('#74b24c', { rough: 0.6 });
    const ball = () => new THREE.SphereGeometry(1, 10, 7);
    kit.mesh(ball(), frog, [fx, 0.092, fz], { scale: [0.072, 0.042, 0.088], flags: { float: true } });
    kit.mesh(ball(), frog, [fx, 0.105, fz + 0.06], { scale: [0.058, 0.036, 0.05], flags: { float: true } });
    for (const s of [-1, 1]) {
      kit.mesh(ball(), frog, [fx + s * 0.075, 0.066, fz - 0.035], { rot: [0, s * 0.5, 0], scale: [0.04, 0.02, 0.065], flags: { float: true } });
      kit.mesh(ball(), kit.std('#f3ecc8', { rough: 0.4 }), [fx + s * 0.034, 0.134, fz + 0.068], { scale: 0.02, flags: { float: true } });
      kit.mesh(ball(), kit.std('#2a2a22', { rough: 0.4 }), [fx + s * 0.036, 0.138, fz + 0.08], { scale: 0.0095, flags: { float: true } });
    }

    // A pot of papyrus on one corner block, a smaller pot on the block
    // opposite. ON the coping and not beside it: the pool is in a new
    // spot every battle, sometimes hard against a wall, and whatever
    // stood out beyond the kerb would be standing inside the wall.
    const clay = kit.std('#b8623c', { rough: 0.9 });
    const corner = H + block / 2;
    const [px, pz] = [corner, -corner];
    const seat = 0.156;
    kit.mesh(new THREE.CylinderGeometry(0.1, 0.075, 0.16, 10), clay, [px, seat + 0.08, pz]);
    kit.mesh(new THREE.CylinderGeometry(0.112, 0.108, 0.035, 10), clay, [px, seat + 0.165, pz]);
    const stems: Item[] = [];
    const tufts: Item[] = [];
    for (let k = 0; k < 6; k++) {
      // Leaning out and away from the water, never over it.
      const a = -Math.PI / 4 + (k - 2.5) * 0.5;
      const lean = 0.1 + rand() * 0.22;
      const tall = 0.34 + rand() * 0.2;
      const up = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
      const foot = new THREE.Vector3(px + Math.cos(a) * 0.035, seat + 0.17, pz + Math.sin(a) * 0.035);
      stems.push({ position: foot.clone().addScaledVector(up, tall / 2), up, scale: new THREE.Vector3(1, tall, 1), color: '#5f9a4a' });
      tufts.push({ position: foot.clone().addScaledVector(up, tall), up, scale: new THREE.Vector3(0.07, 0.022, 0.07), color: k % 2 ? '#7cbf6a' : '#6bb05a' });
    }
    kit.scatter(new THREE.CylinderGeometry(0.008, 0.01, 1, 5), kit.std('#ffffff', { rough: 0.8 }), stems);
    kit.scatter(new THREE.SphereGeometry(1, 7, 5), kit.std('#ffffff', { rough: 0.8 }), tufts);
    const [qx, qz] = [-corner, corner];
    kit.mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.12, 10), clay, [qx, seat + 0.06, qz]);
    kit.mesh(new THREE.SphereGeometry(1, 8, 6), kit.std('#4f9a4a', { rough: 0.85 }), [qx, seat + 0.15, qz], { scale: [0.085, 0.06, 0.085] });
    kit.mesh(new THREE.SphereGeometry(0.03, 6, 5), kit.std('#e88aa8', { rough: 0.6 }), [qx - 0.03, seat + 0.2, qz + 0.02]);
    kit.mesh(new THREE.SphereGeometry(0.026, 6, 5), kit.std('#fff6ea', { rough: 0.6 }), [qx + 0.02, seat + 0.195, qz - 0.03]);
  },

  /*
    Lighthouse Point's rock pool (Rumble & Rain, 11 Dec 2026): real sea
    water (the Pit component draws it moving) in a ring of wet rock, no
    two lumps alike and nothing cut square. On the water a slow swirl of
    foam turns, on the shared clock. On the rocks: limpets in a huddle,
    a clump of mussels, brown weed flopped over two of the stones, and
    two dark red anemones at the water's edge.
  */
  rockPool: (kit, look) => {
    const stone = look.border?.color ?? '#5f666c';
    lumps(kit, 433, [stone, '#4f565c', '#6d747a', '#565a5e'], 6, [0.15, 0.29], 0.15);
    lumps(kit, 434, ['#484e54', stone], 2, [0.3, 0.38], 0.2);

    // The swirl: two thin arms of foam winding in to the middle, turning slowly.
    const swirl = kit.shader(
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(look.edge) } },
        vertexShader: `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vUv;
          float hash1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vnoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), f.x), mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            float a = atan(p.y, p.x);
            // The arms wind tighter toward the middle, and the whole turns.
            float arm = fract((a * 2.0 + 13.0 * sqrt(r) - uTime * 0.5) / 6.2832);
            float foam = smoothstep(0.0, 0.1, arm) * (1.0 - smoothstep(0.12, 0.42, arm));
            // Broken into flecks, thinning toward the rim and the eye.
            float fleck = smoothstep(0.3, 0.62, vnoise(vec2(a * 2.0 - uTime * 0.5, r * 9.0) * vec2(1.9, 1.0)));
            float body = smoothstep(0.05, 0.16, r) * (1.0 - smoothstep(0.66, 0.98, r));
            float eye = (1.0 - smoothstep(0.0, 0.08, r)) * 0.6;
            float alpha = min(1.0, foam * body * (0.4 + 0.6 * fleck) * 0.95 + eye);
            gl_FragColor = vec4(uColor, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    );
    const sheet = new THREE.PlaneGeometry(MOAT.size - 0.1, MOAT.size - 0.1);
    sheet.rotateX(-Math.PI / 2);
    kit.mesh(sheet, swirl, [0, 0.045, 0], { flags: { float: true } });

    // Limpets, huddled on the rock at one corner.
    const rand = rng(435);
    const limpets: Item[] = [];
    for (let i = 0; i < 9; i++) {
      limpets.push({
        position: new THREE.Vector3(-H - 0.2 + (rand() - 0.5) * 0.3, 0.13 + rand() * 0.04, -H - 0.2 + (rand() - 0.5) * 0.3),
        scale: new THREE.Vector3(0.034 + rand() * 0.02, 0.03, 0.034 + rand() * 0.02),
        color: rand() > 0.5 ? '#d8d3c2' : '#c2bba6',
      });
    }
    kit.scatter(new THREE.ConeGeometry(1, 1, 7), kit.std('#ffffff', { rough: 0.9 }), limpets);
    // Mussels in a clump: small dark blue-black shells, all pointing much the same way.
    const mussels: Item[] = [];
    for (let i = 0; i < 8; i++) {
      mussels.push({
        position: new THREE.Vector3(H + 0.2 + (rand() - 0.5) * 0.22, 0.14 + rand() * 0.03, H - 0.25 + (rand() - 0.5) * 0.34),
        spin: 0.6 + (rand() - 0.5) * 0.7,
        scale: new THREE.Vector3(0.03, 0.022, 0.06),
        color: rand() > 0.4 ? '#2a3040' : '#3b4258',
      });
    }
    kit.scatter(new THREE.SphereGeometry(1, 7, 5), kit.std('#ffffff', { rough: 0.4 }), mussels);
    // Weed flopped over the stones, away from the water.
    const weed = kit.std('#6b6a3a', { rough: 0.8 });
    for (const [x, z, turn] of [
      [-H - 0.26, H - 0.5, 0.3],
      [-H - 0.18, H - 0.2, -0.4],
      [H - 0.55, -H - 0.24, 1.9],
    ] as const) {
      kit.mesh(new THREE.SphereGeometry(1, 7, 5), weed, [x, 0.14, z], { rot: [0, turn, 0], scale: [0.2, 0.035, 0.075] });
      kit.mesh(new THREE.SphereGeometry(1, 6, 4), weed, [x - 0.12 * Math.cos(turn), 0.1, z + 0.12 * Math.sin(turn) + 0.06], { rot: [0, turn + 0.7, 0], scale: [0.13, 0.03, 0.05] });
    }
    // Two beadlet anemones on the rock at the water's edge.
    const anemone = kit.std('#8a3a3c', { rough: 0.5 });
    kit.mesh(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), anemone, [0.3, 0.1, H + 0.17], { scale: [1, 0.8, 1] });
    kit.mesh(new THREE.SphereGeometry(0.045, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), anemone, [0.44, 0.09, H + 0.21], { scale: [1, 0.8, 1] });
  },

  /*
    Rainforest Falls' plunge pool (Rumble & Rain, 11 Dec 2026): real
    water (the Pit component draws it moving) at the foot of a little
    fall of its own. Low wet stones on three sides; on the far side,
    which is the waterfall's side of the board, a step of bigger rocks
    with a sill between them, and the water comes over the sill white,
    down the rock and in. Where it lands the pool is churned up and
    rings go out from it across the water. Moss on the big rocks, a fern
    growing out of the corner, three lily pads out of the falls' way.
  */
  plungePool: (kit, look) => {
    const stone = look.border?.color ?? '#6f756a';
    const tones = [stone, '#5c6258', '#7c8276', '#646a60'];
    const rand = rng(533);
    // The low stones, on the three sides that are not the step: angular,
    // most of them small and a few big, each set back by its own width so
    // none leans out over the water.
    const ring: Item[] = [];
    for (let side = 1; side < 4; side++) {
      let along = -H - 0.12;
      while (along < H + 0.12) {
        const s = 0.1 + rand() * rand() * 0.2;
        along += s * 0.86;
        const o = H + s + 0.012 + rand() * 0.05;
        const p = [new THREE.Vector3(along, 0, -o), new THREE.Vector3(o, 0, along), new THREE.Vector3(-along, 0, o), new THREE.Vector3(-o, 0, -along)][side];
        ring.push({
          position: p.setY(s * 0.18),
          spin: rand() * 6,
          scale: new THREE.Vector3(s, s * (0.5 + rand() * 0.4), s * (0.72 + rand() * 0.28)),
          color: tones[Math.floor(rand() * tones.length)],
        });
        along += s * 0.86;
      }
    }
    kit.scatter(new THREE.DodecahedronGeometry(1, 0), kit.std('#ffffff', { rough: 0.95, flat: true }), ring);
    // The step: [x, how far beyond the hole's edge, how wide, how high]. Each is
    // set back by more than it is wide, so none leans out over the water.
    const step: [number, number, number, number][] = [
      [-0.9, 0.33, 0.29, 0.3], [-0.5, 0.36, 0.27, 0.42], [0.52, 0.37, 0.28, 0.38], [0.92, 0.32, 0.27, 0.27],
      [0.02, 0.56, 0.3, 0.27], [-0.2, 0.86, 0.3, 0.33], [0.34, 0.84, 0.28, 0.3],
    ];
    kit.scatter(
      new THREE.IcosahedronGeometry(1, 1),
      kit.std('#ffffff', { rough: 0.9, flat: true }),
      step.map(([x, out, wide, high], i) => ({
        position: new THREE.Vector3(x, high * 0.28, -(H + out)),
        spin: rand() * 6,
        scale: new THREE.Vector3(wide, high, wide * (0.86 + rand() * 0.14)),
        color: tones[i % tones.length],
      })),
    );
    // Moss on the rocks of the step, in cushions on their backs, away from
    // the water, and on two of the bigger low stones.
    kit.scatter(
      new THREE.SphereGeometry(1, 9, 6),
      kit.std('#ffffff', { rough: 1 }),
      [
        ...step.flatMap(([x, out, wide, high], i) =>
          i === 4
            ? []
            : [0, 1, 2].map((k) => ({
                position: new THREE.Vector3(x + (k - 1) * wide * 0.36 * (i % 2 ? 1 : -1), high * (1.2 - k * 0.06), -(H + out) - 0.06 - (k % 2) * 0.09),
                scale: new THREE.Vector3(wide * (0.34 - k * 0.05), 0.04, wide * (0.28 - k * 0.04)),
                spin: i + k * 1.7,
                color: (i + k) % 3 === 0 ? '#86a94f' : (i + k) % 3 === 1 ? '#739a44' : '#5f8a3c',
              })),
        ),
        ...ring
          .filter((r) => (r.scale as THREE.Vector3).x > 0.2)
          .slice(0, 3)
          .map((r, i) => ({
            position: new THREE.Vector3(r.position.x, r.position.y + (r.scale as THREE.Vector3).y * 0.95, r.position.z + (r.position.z > 0 ? 0.05 : 0)),
            scale: new THREE.Vector3((r.scale as THREE.Vector3).x * 0.5, 0.035, (r.scale as THREE.Vector3).x * 0.4),
            spin: i * 2.1,
            color: i % 2 ? '#739a44' : '#5f8a3c',
          })),
      ],
    );

    // The water coming over the sill, down the rock and in: one strip, white
    // and moving, on the shared clock. Past the hole's edge it only goes down.
    const course: [number, number, number][] = [
      [0.36, -(H + 0.78), 0.13], [0.355, -(H + 0.36), 0.19], [0.31, -(H + 0.22), 0.22],
      [0.09, -(H + 0.05), 0.27], [0.02, -(H + 0.004), 0.28], [-0.03, -(H - 0.012), 0.28], [-0.24, -(H - 0.02), 0.28],
    ];
    const pts: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    let run = 0;
    course.forEach(([y, z, half], i) => {
      if (i > 0) run += Math.hypot(y - course[i - 1][0], z - course[i - 1][1]);
      for (let k = 0; k <= 2; k++) {
        pts.push(0.02 + (k - 1) * half, y + (k === 1 ? 0.015 : 0), z + (k === 1 ? 0.03 : 0));
        uvs.push(k / 2, run);
      }
      if (i > 0) {
        const a = (i - 1) * 3;
        const b = i * 3;
        for (let k = 0; k < 2; k++) idx.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
      }
    });
    const strip = new THREE.BufferGeometry();
    strip.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    strip.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    strip.setIndex(idx);
    strip.computeVertexNormals();
    const GLSL_NOISE = `
      float hash1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), f.x), mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), f.x), f.y);
      }
    `;
    const falling = kit.shader(
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uWater: { value: new THREE.Color(look.surface).lerp(new THREE.Color('#ffffff'), 0.55) }, uFoam: { value: new THREE.Color('#ffffff') } },
        vertexShader: `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uWater;
          uniform vec3 uFoam;
          varying vec2 vUv;
          ${GLSL_NOISE}
          void main() {
            // vUv.y runs down the water's course, in world units.
            float run = vUv.y - uTime * 1.1;
            float a = vnoise(vec2(vUv.x * 7.0, run * 3.2));
            float b = vnoise(vec2(vUv.x * 17.0 + 5.0, run * 6.0 + 3.0));
            float white = smoothstep(0.26, 0.8, a * 0.6 + b * 0.4);
            float side = min(vUv.x, 1.0 - vUv.x);
            gl_FragColor = vec4(mix(uWater, uFoam, white * 0.92), smoothstep(0.0, 0.12 + 0.1 * b, side) * 0.97);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    kit.mesh(strip, falling);

    // Where it lands: white water against the far edge, and rings going out across the pool.
    const churned = kit.shader(
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(look.edge) } },
        vertexShader: `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vUv;
          ${GLSL_NOISE}
          void main() {
            // The plane's v is 1 at the far edge, where the water comes in.
            vec2 p = (vUv - vec2(0.5, 1.0)) * 2.0;
            float r = length(p * vec2(1.0, 1.15));
            float boil = vnoise(p * 7.0 + vec2(0.0, uTime * 1.3));
            float foam = smoothstep(0.52, 0.16, r + (boil - 0.5) * 0.3);
            // Rings going out from it, thinner and fainter as they go.
            float ring = pow(0.5 + 0.5 * sin(r * 17.0 - uTime * 3.4), 6.0) * smoothstep(1.7, 0.5, r) * smoothstep(0.3, 0.55, r);
            float edge = min(min(vUv.x, 1.0 - vUv.x), vUv.y);
            float alpha = min(1.0, foam * 0.95 + ring * 0.5) * smoothstep(0.0, 0.06, edge);
            gl_FragColor = vec4(uColor, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    );
    const sheet = new THREE.PlaneGeometry(MOAT.size - 0.06, MOAT.size - 0.06);
    sheet.rotateX(-Math.PI / 2);
    kit.mesh(sheet, churned, [0, 0.045, 0], { flags: { float: true } });

    lilyPads(kit, [[0.56, 0.52], [-0.5, 0.64], [0.68, 0.02]]);
    // A fern growing out between the stones at the near left corner.
    const fern: Item[] = [];
    for (let i = 0; i < 6; i++) {
      const a = 2.0 + i * 0.5 + rand() * 0.2;
      fern.push({
        position: new THREE.Vector3(-H - 0.36 + Math.cos(a) * 0.1, 0.2, H + 0.36 - Math.sin(a) * 0.1),
        up: new THREE.Vector3(Math.cos(a) * 0.7, 1, -Math.sin(a) * 0.7).normalize(),
        spin: a,
        scale: new THREE.Vector3(0.1, 1, 0.34 + rand() * 0.1),
        color: i % 2 ? '#3f8f46' : '#55a04c',
      });
    }
    kit.scatter(leafShape(), kit.std('#ffffff', { side: THREE.DoubleSide, rough: 0.8 }), fern);
  },

  /*
    Panda Grove's stream (Bamboo & Blossom, 11 Dec 2026): real water
    (the Pit component draws it moving) between smooth river stones.
  */
  brook: (kit, look) => {
    const stone = look.border?.color ?? '#8f948c';
    const rand = rng(611);
    const tones = [stone, '#a9ada3', '#7d827b', '#c4c2b4', '#6a706c', '#b4b0a0', stone];
    // River stones, worn smooth: big ones and small ones turn about along
    // each bank, each set back by its own width so none hangs over the
    // water, and a big one on every corner.
    const stones: Item[] = [];
    const bank = (side: number, along: number, out: number) =>
      [new THREE.Vector3(along, 0, -out), new THREE.Vector3(out, 0, along), new THREE.Vector3(-along, 0, out), new THREE.Vector3(-out, 0, -along)][side];
    for (let side = 0; side < 4; side++) {
      const count = 5 + (side % 2);
      for (let i = 0; i < count; i++) {
        const big = i % 2 === side % 2;
        const r = big ? 0.16 + rand() * 0.07 : 0.085 + rand() * 0.045;
        const along = -H + 0.12 + ((i + 0.5 + (rand() - 0.5) * 0.4) / count) * (MOAT.size - 0.24);
        const tall = r * (0.42 + rand() * 0.16);
        stones.push({
          position: bank(side, along, H + r * 1.06 + 0.012 + rand() * 0.04).setY(tall * 0.35),
          spin: rand() * 6,
          scale: new THREE.Vector3(r, tall, r * (0.74 + rand() * 0.3)),
          color: tones[Math.floor(rand() * tones.length)],
        });
      }
      const r = 0.19 + rand() * 0.05;
      stones.push({
        position: bank(side, H + r * 0.75, H + r * 0.75).setY(r * 0.2),
        spin: rand() * 6,
        scale: new THREE.Vector3(r, r * 0.52, r * 0.86),
        color: tones[side],
      });
    }
    // Pebbles in the gaps, further out.
    for (const { p, rand: r } of ringSpots(612, 22, [0.3, 0.46])) {
      const s = 0.035 + r() * 0.035;
      stones.push({ position: p.setY(s * 0.3), spin: r() * 6, scale: new THREE.Vector3(s, s * 0.6, s * 0.8), color: tones[Math.floor(r() * tones.length)] });
    }
    kit.scatter(new THREE.SphereGeometry(1, 14, 9), kit.std('#ffffff', { rough: 0.38 }), stones);

    // A bamboo spout on the far left corner: a post, and a pipe through
    // it that runs a thread of water onto the stones at the stream's edge.
    const px = -H - 0.36;
    const pz = -H - 0.36;
    const green = kit.std('#8fb055', { rough: 0.5 });
    const joint = kit.std('#5f8a3a', { rough: 0.6 });
    const pale = kit.std('#ece6c0', { rough: 0.7 });
    const dark = kit.std('#2f2a22', { rough: 1 });
    kit.mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.5, 8), green, [px, 0.25, pz]);
    kit.mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.018, 8), joint, [px, 0.2, pz]);
    kit.mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 8), pale, [px, 0.504, pz]);
    kit.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 8), dark, [px, 0.508, pz]);
    // The pipe leans down toward the water's corner and stops short of it.
    const pipe = new THREE.Vector3(1, -0.42, 1).normalize();
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, pipe));
    const lay: [number, number, number] = [turn.x, turn.y, turn.z];
    const along = (d: number): [number, number, number] => [px + pipe.x * d, 0.4 + pipe.y * d, pz + pipe.z * d];
    kit.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.44, 7), green, along(0.1), { rot: lay });
    kit.mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 7), joint, along(0.02), { rot: lay });
    kit.mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.012, 7), pale, along(0.322), { rot: lay });
    kit.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 7), dark, along(0.326), { rot: lay });
    kit.mesh(new THREE.TorusGeometry(0.062, 0.014, 5, 10), dark, [px, 0.4, pz], { rot: [Math.PI / 2, 0, 0] });
    const mouth = along(0.33);
    const water = kit.basic(look.edge, { opacity: 0.85 });
    kit.mesh(new THREE.CylinderGeometry(0.012, 0.016, mouth[1] - 0.09, 5), water, [mouth[0] + 0.01, (mouth[1] + 0.09) / 2, mouth[2] + 0.01]);
    // The flat stone it falls on, wet and dark, and the ring where it lands.
    kit.mesh(new THREE.SphereGeometry(1, 12, 8), kit.std('#5f6662', { rough: 0.15 }), [mouth[0] + 0.01, 0.045, mouth[2] + 0.01], { scale: [0.13, 0.05, 0.11] });
    kit.mesh(new THREE.TorusGeometry(0.035, 0.008, 4, 10), water, [mouth[0] + 0.01, 0.098, mouth[2] + 0.01], { rot: [Math.PI / 2, 0, 0] });

    // Bamboo leaves on the water, come down from upstream.
    const afloat = [
      [0.36, -0.22, 0.6, '#8fb055'],
      [-0.24, 0.42, 2.1, '#b7bf70'],
      [0.5, 0.56, 4.0, '#9aab5c'],
    ] as const;
    kit.scatter(
      leafShape(),
      kit.std('#ffffff', { rough: 0.6, side: THREE.DoubleSide }),
      afloat.map(([x, z, spin, color]) => ({ position: new THREE.Vector3(x, 0.05, z), spin, scale: new THREE.Vector3(0.13, 1, 0.3), color })),
      { float: true },
    );
    // Rushes among the stones at two of the corners.
    const rushes: Item[] = [];
    for (const [cx, cz, n] of [[H + 0.3, -H - 0.24, 6], [-H - 0.26, H + 0.3, 5]] as const) {
      for (let i = 0; i < n; i++) {
        const h = 0.2 + rand() * 0.2;
        rushes.push({
          position: new THREE.Vector3(cx + (rand() - 0.5) * 0.14, h / 2, cz + (rand() - 0.5) * 0.14),
          up: new THREE.Vector3((rand() - 0.5) * 0.5, 1, (rand() - 0.5) * 0.5).normalize(),
          scale: new THREE.Vector3(0.014, h, 0.014),
          color: rand() > 0.5 ? '#7fa24a' : '#9cba60',
        });
      }
    }
    kit.scatter(new THREE.ConeGeometry(1, 1, 4), kit.std('#ffffff', { rough: 0.8 }), rushes);
  },

  /*
    Lotus Pond's pit (Bamboo & Blossom, 11 Dec 2026): a koi pond cut
    into the deck. Real water (the Pit component draws it moving), in a
    frame of red lacquer with a line of gold down the top of it, the
    same lacquer as the rails round the deck, and a gold lotus bud on
    each outside corner. A white koi with red patches and a
    golden one circle on the water, a lily pad with a pink blossom
    floats on it, and a bamboo dipper has been left lying across one
    corner of the frame.
  */
  koiPond: (kit, look) => {
    const lacquer = kit.std('#8f3330', { rough: 0.38 });
    const gold = kit.std('#d8ac52', { rough: 0.35, metal: 0.45 });
    const wood = 0.2;
    frame(kit, wood, 0.1, lacquer);
    // A gold line down the middle of the top of each side.
    const line = 0.026;
    const lines: Item[] = [];
    for (const [x, z, w, d] of [
      [0, -(H + wood / 2), MOAT.size + wood * 2 - 0.1, line],
      [0, H + wood / 2, MOAT.size + wood * 2 - 0.1, line],
      [-(H + wood / 2), 0, line, MOAT.size],
      [H + wood / 2, 0, line, MOAT.size],
    ] as const) {
      lines.push({ position: new THREE.Vector3(x, 0.1, z), scale: new THREE.Vector3(w, 0.006, d) });
    }
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), gold, lines);
    // A lotus bud on each outside corner: a round base and a point. One draw call for each shape.
    const corner = H + wood - 0.035;
    const bases: Item[] = [];
    const points: Item[] = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      bases.push({ position: new THREE.Vector3(sx * corner, 0.12, sz * corner), scale: new THREE.Vector3(1, 0.85, 1) });
      points.push({ position: new THREE.Vector3(sx * corner, 0.21, sz * corner), scale: new THREE.Vector3(1, 1, 1) });
    }
    kit.scatter(new THREE.SphereGeometry(0.062, 10, 7), gold, bases);
    kit.scatter(new THREE.ConeGeometry(0.045, 0.12, 8), gold, points);
    // (Two flat grey stones lay on the boards at two corners until 13 Dec 2026: at phone size they were grey smudges on a clean deck.)
    // The koi, flat on the water.
    const fish = kit.std('#ffffff', { painted: true, rough: 0.5, side: THREE.DoubleSide });
    for (const [kind, x, z, yaw] of [[0, -0.3, -0.18, 0.7], [1, 0.34, 0.34, -2.3]] as const) {
      kit.mesh(koiBodyGeometry(kind), fish, [x, 0.052, z], { rot: [0, yaw, 0], flags: { float: true } });
      const tx = x - Math.sin(yaw) * KOI_LENGTH * 0.5;
      const tz = z - Math.cos(yaw) * KOI_LENGTH * 0.5;
      kit.mesh(koiTailGeometry(kind), fish, [tx, 0.052, tz], { rot: [0, yaw + (kind ? 0.3 : -0.25), 0], flags: { float: true } });
    }
    // A pad with a blossom on it.
    const pad = new THREE.CircleGeometry(0.2, 18, 0.3, Math.PI * 2 - 0.6);
    pad.rotateX(-Math.PI / 2);
    kit.mesh(pad, kit.std('#5d9a4a', { rough: 0.6 }), [0.46, 0.05, -0.5], { rot: [0, 1.4, 0], flags: { float: true } });
    const pad2 = new THREE.CircleGeometry(0.13, 14, 0.3, Math.PI * 2 - 0.6);
    pad2.rotateX(-Math.PI / 2);
    kit.mesh(pad2, kit.std('#4f8a3f', { rough: 0.6 }), [-0.58, 0.05, 0.42], { rot: [0, 3, 0], flags: { float: true } });
    const petals: Item[] = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      petals.push({
        position: new THREE.Vector3(0.46 + 0.03 + Math.cos(a) * 0.055, 0.085, -0.5 + Math.sin(a) * 0.055),
        up: new THREE.Vector3(Math.cos(a) * 0.9, 1, Math.sin(a) * 0.9).normalize(),
        scale: new THREE.Vector3(0.034, 0.075, 0.034),
        color: k % 2 ? '#f2a8bd' : '#f8c6d4',
      });
    }
    kit.scatter(new THREE.ConeGeometry(1, 1, 5), kit.std('#ffffff', { rough: 0.55 }), petals, { float: true });
    kit.mesh(new THREE.SphereGeometry(0.03, 8, 5), kit.std('#f0c14a', { rough: 0.6 }), [0.49, 0.092, -0.5], { scale: [1, 0.7, 1], flags: { float: true } });
    // The dipper: a bamboo handle with a cup on the end, lying across the far right corner of the frame, pointing away from the water.
    const bamboo = kit.std('#b9b46a', { rough: 0.5 });
    const dip = H + wood * 0.5;
    kit.mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), bamboo, [dip + 0.2, 0.125, dip + 0.2], { rot: [Math.PI / 2, 0, -0.78 + Math.PI / 2] });
    kit.mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.07, 10), bamboo, [dip + 0.415, 0.15, dip + 0.415]);
  },
  /*
    The Jousting Field's horse trough (Shield & Scale, 13 Dec 2026): a
    big square trough of oak boards, two boards high, no two the same
    brown, strapped with iron at every corner and pegged to four stout
    posts. A horseshoe is hung on one post for luck, a wooden pail
    stands at another with a brush beside it, and hay has been dropped
    along one side where the horses are fed.
  */
  horseTrough: (kit, look) => {
    const rand = rng(711);
    const oak = look.border?.color ?? '#8a6440';
    const w = 0.17;
    const boards: Item[] = [];
    const irons: Item[] = [];
    const side = (i: number, along: number, out: number, y: number) =>
      [new THREE.Vector3(along, y, -out), new THREE.Vector3(out, y, along), new THREE.Vector3(-along, y, out), new THREE.Vector3(-out, y, -along)][i];
    for (let i = 0; i < 4; i++) {
      // Two courses, the upper one in two lengths with the joint off the middle.
      const joint = (rand() - 0.5) * 0.7;
      const full = MOAT.size + w * 2;
      boards.push({ position: side(i, 0, H + w / 2, 0.045), spin: i % 2 ? Math.PI / 2 : 0, scale: new THREE.Vector3(full, 0.09, w), color: mixed(oak, '#5b432e', 0.25 + rand() * 0.3) });
      for (const [from, to] of [[-full / 2, joint - 0.006], [joint + 0.006, full / 2]] as const) {
        boards.push({
          position: side(i, (from + to) / 2, H + w / 2 + 0.004, 0.133),
          spin: i % 2 ? Math.PI / 2 : 0,
          scale: new THREE.Vector3(to - from, 0.085 + rand() * 0.012, w + 0.008),
          color: mixed(oak, rand() > 0.5 ? '#a98258' : '#6e5136', rand() * 0.45),
        });
      }
      // A plank laid along the top as a rim, a little wider, paler where it is worn.
      boards.push({ position: side(i, 0, H + w / 2 + 0.022, 0.187), spin: i % 2 ? Math.PI / 2 : 0, scale: new THREE.Vector3(full - 0.04, 0.022, w + 0.03), color: mixed('#b08a5e', oak, rand() * 0.5) });
      // An iron strap over each side, a third of the way along.
      for (const at of [-0.62, 0.58]) {
        irons.push({ position: side(i, at + (rand() - 0.5) * 0.1, H + w / 2 + 0.026, 0.19), spin: i % 2 ? Math.PI / 2 : 0, scale: new THREE.Vector3(0.05, 0.03, w + 0.04), color: '#4a4f58' });
      }
    }
    // The four posts the boards are pegged to, standing outside the corners, each cut a little differently.
    const c = H + w + 0.015;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    corners.forEach(([sx, sz], k) => {
      const h = 0.25 + rand() * 0.05;
      boards.push({ position: new THREE.Vector3(sx * c, h / 2, sz * c), spin: (rand() - 0.5) * 0.2, scale: new THREE.Vector3(0.13, h, 0.13), color: mixed('#5b432e', oak, rand() * 0.4) });
      irons.push({ position: new THREE.Vector3(sx * c, h - 0.05, sz * c), scale: new THREE.Vector3(0.142, 0.03, 0.142), color: '#4a4f58' });
      void k;
    });
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.88 }), boards);
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.5, metal: 0.55 }), irons);
    // The horseshoe, lying on the near right post's top with its open end to the board.
    const iron = kit.std('#8d939c', { rough: 0.4, metal: 0.7 });
    kit.mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 14, Math.PI * 1.35), iron, [c + 0.16, 0.03, c - 0.2], { rot: [-Math.PI / 2, 0, 2.2] });
    // The pail at the far left corner, hooped, with a rope handle, and the brush beside it.
    const px = -c - 0.2;
    const pz = -c + 0.3;
    kit.mesh(new THREE.CylinderGeometry(0.12, 0.095, 0.19, 12, 1, true), kit.std('#9a7448', { rough: 0.85, side: THREE.DoubleSide }), [px, 0.095, pz]);
    kit.mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.01, 12), kit.std(look.surface, { rough: 0.15 }), [px, 0.15, pz]);
    kit.mesh(new THREE.TorusGeometry(0.115, 0.012, 5, 14), kit.std('#4a4f58', { rough: 0.5, metal: 0.55 }), [px, 0.15, pz], { rot: [Math.PI / 2, 0, 0] });
    kit.mesh(new THREE.TorusGeometry(0.115, 0.009, 5, 12, Math.PI), kit.std('#cdbf98', { rough: 1 }), [px, 0.19, pz], { rot: [-0.9, 0.5, 0] });
    kit.mesh(new THREE.BoxGeometry(0.2, 0.045, 0.08), kit.std('#6e5136', { rough: 0.8 }), [px + 0.06, 0.03, pz + 0.3], { rot: [0, 0.5, 0] });
    kit.mesh(new THREE.BoxGeometry(0.18, 0.03, 0.065), kit.std('#e8dcb4', { rough: 1 }), [px + 0.06, 0.065, pz + 0.3], { rot: [0, 0.5, 0] });
    // Hay dropped along the right-hand side, flat on the ground.
    const hay: Item[] = [];
    for (let i = 0; i < 26; i++) {
      hay.push({
        position: new THREE.Vector3(H + w + 0.12 + rand() * 0.22, 0.012 + rand() * 0.02, -0.75 + rand() * 1.0),
        up: new THREE.Vector3(rand() - 0.5, 0.12, rand() - 0.5).normalize(),
        spin: rand() * 6,
        scale: new THREE.Vector3(1, 0.5 + rand() * 0.8, 1),
        color: ['#f0d78a', '#d9b85c', '#c39a44'][Math.floor(rand() * 3)],
      });
    }
    kit.scatter(new THREE.BoxGeometry(0.016, 0.3, 0.008), kit.std('#ffffff', { rough: 1 }), hay);
  },

  /*
    Dragon's Peak's pit (Shield & Scale, 13 Dec 2026): the treasure
    hole. A hole in the ledge where the dragon keeps the rest of its
    coins: the shader draws the shaft of rock and the gold lying at the
    bottom of it (pitShader's `coins`). Round the opening, the rock it
    was dug out of, in sharp lumps of no two sizes; coins that missed
    the hole, flat on the slate, and one stack of them; a point or two
    of quartz in the rubble; and a goblet somebody stood on the edge.
    Nothing over the opening.
  */
  treasureHole: (kit, look) => {
    const stone = look.border?.color ?? '#7d7080';
    lumps(kit, 771, [stone, '#8d7f8a', '#6a5e6c', '#a3939c'], 5, [0.09, 0.16], 0.13);
    // Coins on the slate round it, further out than the rubble.
    const gold = ['#f0c445', '#ffd95e', '#e0ae38', '#ffe27a'];
    // Eight, not eighteen: with a coin every hand's width the hole wore a dotted yellow ring.
    const spilled = ringSpots(772, 8, [0.36, 0.56]).map(({ p, rand }) => ({
      position: p.setY(0.01),
      spin: rand() * 6,
      scale: 0.9 + rand() * 0.3,
      color: gold[Math.floor(rand() * gold.length)],
    }));
    // And a few lying on the rubble itself, tipped.
    const perched = ringSpots(773, 4, [0.12, 0.2]).map(({ p, rand }) => ({
      position: p.setY(0.15),
      up: new THREE.Vector3(rand() - 0.5, 1.2, rand() - 0.5).normalize(),
      spin: rand() * 6,
      scale: 0.9 + rand() * 0.2,
      color: gold[Math.floor(rand() * gold.length)],
    }));
    // One stack, six high, at the near right corner.
    const stack = Array.from({ length: 6 }, (_, i) => ({
      position: new THREE.Vector3(H + 0.44 + (i % 2) * 0.008, 0.01 + i * 0.017, H + 0.36 - (i % 3) * 0.006),
      spin: i,
      scale: 1,
      color: gold[i % gold.length],
    }));
    kit.scatter(
      new THREE.CylinderGeometry(0.062, 0.062, 0.016, 10),
      kit.std('#ffffff', { rough: 0.35, metal: 0.25, emissive: '#6a4c08', glow: 0.22 }),
      [...spilled, ...perched, ...stack],
    );
    // Quartz in the rubble, at two corners.
    const points = [[-H - 0.2, -H - 0.16, 0.5], [-H - 0.12, -H - 0.26, -0.3], [H + 0.2, -H - 0.12, 0.4], [-H - 0.22, H + 0.14, -0.5]].map(([x, z, lean], i) => ({
      position: new THREE.Vector3(x, 0.14, z),
      up: new THREE.Vector3(lean, 1, (i % 2 ? -1 : 1) * 0.3).normalize(),
      spin: i,
      scale: new THREE.Vector3(1, 1 + (i % 2) * 0.5, 1),
    }));
    kit.scatter(new THREE.ConeGeometry(0.05, 0.22, 6), kit.std('#cfe9f2', { rough: 0.18, flat: true, emissive: '#4aa0b8', glow: 0.3 }), points);
    // The goblet on the edge, upright, at the far left corner's other side.
    const cup = new THREE.LatheGeometry(
      [[0.0, 0], [0.058, 0], [0.05, 0.014], [0.014, 0.022], [0.013, 0.085], [0.03, 0.1], [0.07, 0.19], [0.074, 0.2], [0.06, 0.196], [0.0, 0.12]].map(([r, y]) => new THREE.Vector2(r, y)),
      12,
    );
    kit.mesh(cup, kit.std('#ffd95e', { rough: 0.35, metal: 0.25, emissive: '#6a4c08', glow: 0.22, side: THREE.DoubleSide }), [H + 0.34, 0.0, -H - 0.3], { scale: 1.15 });
  },
  /*
    Kite Hill's pit (Wind & Wings, 13 Dec 2026): the rabbit hole. A
    burrow in the turf: the earth the rabbits dug out lies in a low bank
    round it with the long grass grown over it, there are carrots
    somebody has left on the bank, and clover along the far side.
    Down the hole (pitShader.ts, 'burrow') a rabbit is looking up.
  */
  rabbitHole: (kit, look) => {
    const earth = look.border?.color ?? '#7a5a3c';
    lumps(kit, 941, [earth, '#6b4a32', '#8a6848', '#5fa048', '#74b456', '#5fa048'], 6, [0.08, 0.15], 0.11);
    // Long grass on the bank, leaning away from the hole.
    const blades = ringSpots(942, 64, [0.12, 0.36]).map(({ p, rand }) => ({
      position: p.clone().setY(0.03 + rand() * 0.05),
      up: new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.35 + rand() * 0.5).add(new THREE.Vector3(0, 1, 0)).normalize(),
      spin: rand() * 6,
      scale: new THREE.Vector3(1, 0.7 + rand() * 0.8, 1),
      color: ['#5fa048', '#74b456', '#88c064', '#4f8f40'][Math.floor(rand() * 4)],
    }));
    kit.scatter(new THREE.ConeGeometry(0.024, 0.2, 4), kit.std('#ffffff', { rough: 1 }), blades);
    // Carrots left on the bank: three whole ones lying together at the near left corner, and one by itself.
    const carrots = [[-H - 0.3, H + 0.3, 0.5], [-H - 0.2, H + 0.36, 0.9], [-H - 0.36, H + 0.2, 0.15], [H + 0.33, -H - 0.2, 2.4]].map(([x, z, turn]) => ({
      position: new THREE.Vector3(x, 0.12, z),
      up: new THREE.Vector3(Math.cos(turn), 0.12, Math.sin(turn)).normalize(),
      scale: 1,
    }));
    kit.scatter(new THREE.ConeGeometry(0.045, 0.26, 8), kit.std('#d9955f', { rough: 0.75 }), carrots);
    // Their green tops, at the thick end.
    const tops = carrots.flatMap((c, i) =>
      [-0.5, 0, 0.5].map((f) => ({
        position: c.position.clone().addScaledVector(c.up, -0.17),
        up: c.up.clone().multiplyScalar(-1).add(new THREE.Vector3(f * c.up.z, 0.35, -f * c.up.x)).normalize(),
        scale: new THREE.Vector3(1, 0.8 + ((i + f) % 1) * 0.3, 1),
      })),
    );
    kit.scatter(new THREE.ConeGeometry(0.02, 0.14, 4), kit.std('#5fa048', { rough: 0.9 }), tops);
    // Clover along the far side: a few round leaves and two pale flower heads.
    const clover = ringSpots(943, 18, [0.3, 0.5]).filter(({ p }) => p.z < -H).map(({ p, rand }) => ({
      position: p.clone().setY(0.012),
      spin: rand() * 6,
      scale: 0.8 + rand() * 0.5,
      color: rand() > 0.5 ? '#4f8f40' : '#62a24a',
    }));
    kit.scatter(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 7), kit.std('#ffffff', { rough: 0.9 }), clover);
    kit.scatter(new THREE.SphereGeometry(0.035, 7, 5), kit.std('#f3c2d4', { rough: 0.8 }), clover.slice(0, 2).map((c) => ({ position: c.position.clone().add(new THREE.Vector3(0.06, 0.06, 0.03)) })));
  },
  /*
    The Big Top's pit (Big Top & Boardwalk, 13 Dec 2026): the trap door
    in the ring. A stout timber frame let into the sawdust, a gold plate
    on each corner and three iron hinges down each side where the two
    leaves hang open below (pitShader.ts, 'trapDoor', which also draws
    the crash mat at the bottom). A puff of confetti has come up out of
    it and settled round the frame, with a paper star or two.
  */
  trapDoor: (kit, look) => {
    const timber = look.border?.color ?? '#8a6440';
    frame(kit, 0.15, 0.06, kit.std(timber, { rough: 0.85 }));
    // A darker board laid along the inner edge of each side, so the frame reads as two timbers.
    frame(kit, 0.05, 0.068, kit.std('#6b4c30', { rough: 0.9 }));
    // Gold plates on the corners, and the hinges.
    const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ position: new THREE.Vector3(sx * (H + 0.08), 0.062, sz * (H + 0.08)) })));
    kit.scatter(new THREE.BoxGeometry(0.15, 0.014, 0.15), kit.std(look.edge, { rough: 0.4, metal: 0.3 }), corners);
    const hinges = [-1, 1].flatMap((sx) => [-0.6, 0, 0.6].map((z) => ({ position: new THREE.Vector3(sx * (H + 0.06), 0.072, z), up: new THREE.Vector3(0, 0, 1) })));
    kit.scatter(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 8), kit.std('#3a3446', { rough: 0.5, metal: 0.4 }), hinges);
    // The confetti: soft colours, none of them a face colour, thickest near the frame.
    const hues = ['#f1e6c8', '#e2b8c8', '#9fd0c8', '#c9a23d', '#c9b0dc', '#f3d98a', '#a01e64'];
    const confetti = ringSpots(951, 54, [0.2, 0.62]).map(({ p, rand }) => ({
      position: p.setY(0.006 + rand() * 0.004),
      spin: rand() * 6,
      scale: new THREE.Vector3(0.7 + rand() * 0.8, 1, 0.5 + rand() * 0.7),
      color: hues[Math.floor(rand() * hues.length)],
    }));
    kit.scatter(new THREE.BoxGeometry(0.05, 0.004, 0.05), kit.std('#ffffff', { rough: 0.8 }), confetti);
    const starGeo = new THREE.ShapeGeometry(starShape(5, 0.07, 0.03));
    starGeo.rotateX(-Math.PI / 2);
    const stars = ringSpots(952, 5, [0.3, 0.5]).map(({ p, rand }) => ({ position: p.setY(0.012), spin: rand() * 6, color: rand() > 0.5 ? '#f3d98a' : '#f1e6c8' }));
    kit.scatter(starGeo, kit.std('#ffffff', { rough: 0.7, side: THREE.DoubleSide }), stars);
  },
  /*
    The Seaside Fair's pit (Big Top & Boardwalk, 13 Dec 2026): the gap
    in the boards, with the sea below (real moving water, in the sea's
    own colours, dark at the edge where the deck shades it). The board
    is laid in herringbone, so what stands round the hole is the
    herringbone's own boards, on the diagonal, each snapped off at its
    own length with the raw wood showing at the break, their ends
    reaching out over the water; two of the pier's joists run across
    under where the boards used to be; somebody has put the pier's
    striped trestle across the far side and hung a lifebelt on a post
    by it; and a child's sandal has been left at the edge.

    The first build laid straight boards down two sides and a trimmer
    across each end, which was a framed pool with a stack of blocks
    beside it. Nothing here is higher than 0.06 over the opening.
  */
  pierGap: (kit, look) => {
    const rand = rng(891);
    const timber = look.border?.color ?? '#8a7458';
    const boards: Item[] = [];
    const breaks: Item[] = [];
    const nails: Item[] = [];
    // A board is 0.275 wide, as the painted ones are (5.5 of the floor's units), and lies at 45 degrees:
    // so a row of them takes 0.39 of the edge each.
    const BW = 0.275;
    const STEP = BW * Math.SQRT2;
    const COUNT = 6;
    // The four sides, each with the way out of the hole and the way its boards run: a pinwheel, so the
    // boards of two sides meet square at every corner, as herringbone does.
    const sides: { nx: number; nz: number; dx: number; dz: number; paint: [string, string] }[] = [
      { nx: 0, nz: -1, dx: 1, dz: -1, paint: ['#35777f', '#306d75'] },
      { nx: 1, nz: 0, dx: 1, dz: 1, paint: ['#2d6770', '#295f68'] },
      { nx: 0, nz: 1, dx: -1, dz: 1, paint: ['#35777f', '#306d75'] },
      { nx: -1, nz: 0, dx: -1, dz: -1, paint: ['#2d6770', '#295f68'] },
    ];
    for (const side of sides) {
      const dx = side.dx * Math.SQRT1_2;
      const dz = side.dz * Math.SQRT1_2;
      // Along the edge, the way the boards lean.
      const tx = side.dx - side.nx;
      const tz = side.dz - side.nz;
      const spin = Math.atan2(-dz, dx);
      for (let i = 0; i < COUNT; i++) {
        // Where this board's middle line crosses the edge of the hole.
        const along = -H - 0.1 + (i + 0.5) * STEP;
        const ex = side.nx * H + tx * along;
        const ez = side.nz * H + tz * along;
        const reach = 0.05 + rand() * rand() * 0.4;
        const back = 0.4 + rand() * 0.05;
        const h = 0.04 + rand() * 0.015;
        const len = reach + back;
        const mid = (back - reach) / 2;
        boards.push({
          position: new THREE.Vector3(ex + dx * mid, h / 2, ez + dz * mid), spin, scale: new THREE.Vector3(len, h, BW - 0.014),
          color: mixed(side.paint[0], side.paint[1], rand()),
        });
        // The break: a sliver of raw wood across the snapped end, skewed, a hair proud of the paint.
        breaks.push({
          position: new THREE.Vector3(ex - dx * (reach - 0.016), h / 2 + 0.002, ez - dz * (reach - 0.016)), spin: spin + (rand() - 0.5) * 0.45,
          scale: new THREE.Vector3(0.045, h, BW - 0.03), color: mixed('#ecd2a4', '#cfae7c', rand()),
        });
        for (const k of [-1, 1]) {
          nails.push({ position: new THREE.Vector3(ex + dx * (back - 0.08) + dz * k * 0.07, h + 0.002, ez + dz * (back - 0.08) - dx * k * 0.07), color: '#27474c' });
        }
      }
    }
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.85 }), boards);
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 1 }), breaks);
    kit.scatter(new THREE.CylinderGeometry(0.014, 0.014, 0.006, 6), kit.std('#ffffff', { rough: 0.4, metal: 0.5 }), nails);

    // The joists the boards were nailed to: two tarred beams across the opening, just clear of the water.
    const joists: Item[] = [-0.42, 0.46].map((z, i) => ({
      position: new THREE.Vector3(0, 0.031, z), scale: new THREE.Vector3(MOAT.size - 0.02, 0.014, 0.13), color: mixed(timber, '#4a3c30', 0.55 + i * 0.12),
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.95 }), joists);

    // The trestle across the far side: two pairs of splayed legs and a striped board on them.
    const tz = -(H + 0.36);
    const legs: Item[] = [];
    for (const x of [-0.72, 0.72]) {
      for (const lean of [-1, 1]) {
        legs.push({ position: new THREE.Vector3(x, 0.14, tz + lean * 0.07), up: new THREE.Vector3(0, 1, -lean * 0.42).normalize(), scale: new THREE.Vector3(1, 1, 1), color: '#f8f5ec' });
      }
    }
    kit.scatter(new THREE.BoxGeometry(0.05, 0.3, 0.03), kit.std('#ffffff', { rough: 0.7 }), legs);
    striped(kit, '#fbf5e6', '#e37f76', 0.2, 0.6)(new THREE.BoxGeometry(1.8, 0.11, 0.035, 36, 2, 1), [0, 0.27, tz]);

    // The lifebelt on its post, at the near right corner, leaned back so that it is a ring from above.
    const px = H + 0.42;
    const pz = H + 0.4;
    kit.mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.32, 8), kit.std('#f8f5ec', { rough: 0.7 }), [px, 0.16, pz]);
    const belt = paintFaces(new THREE.TorusGeometry(0.13, 0.045, 8, 24), (c) => col(Math.floor(((Math.atan2(c.y, c.x) + Math.PI) / (Math.PI * 2)) * 8 + 1e-4) % 2 === 0 ? '#f8f5ec' : '#e37f76'));
    kit.mesh(belt, kit.std('#ffffff', { painted: true, rough: 0.6 }), [px, 0.27, pz + 0.05], { rot: [-1.05, 0, 0] });

    // The sandal: a pink sole with a strap, left at the near left edge.
    kit.mesh(new THREE.BoxGeometry(0.075, 0.016, 0.17), kit.std('#f2a6b8', { rough: 0.8 }), [-(H + 0.3), 0.068, H + 0.3], { rot: [0, 0.5, 0] });
    kit.mesh(new THREE.TorusGeometry(0.036, 0.008, 5, 10, Math.PI), kit.std('#fbf5e6', { rough: 0.7 }), [-(H + 0.3) + 0.02, 0.076, H + 0.3 + 0.035], { rot: [0, 0.5, 0] });
    void look;
  },
  /*
    The Speedway's pit (coin shop, 14 Dec 2026): a pothole. The tarmac
    has broken away round a square hole (pitShader.ts, 'pothole': the
    broken road in layers, bare earth at the bottom with a pipe across
    it, lumps of tarmac and a little rain); the
    roadworks have been put round it: low boards striped coral and
    white, a cone at each corner, and the chunks of tarmac that came out
    of it left lying about.
  */
  pothole: (kit, look) => {
    stripedFrame(kit, 0.17, 0.085, '#e2725b', '#f6f3ea', 0.2);
    // The lined edge of the hole itself, inside the boards.
    frame(kit, 0.035, 0.05, kit.std(look.border?.color ?? '#868c96', { rough: 0.9 }));
    // A cone at each corner: a square foot, the cone, and its white band.
    const at = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.Vector3(sx * (H + 0.12), 0, sz * (H + 0.12))));
    kit.scatter(new THREE.BoxGeometry(0.2, 0.024, 0.2), kit.std('#e2725b', { rough: 0.7 }), at.map((p) => ({ position: p.clone().setY(0.097) })));
    kit.scatter(new THREE.CylinderGeometry(0.018, 0.082, 0.3, 12), kit.std('#e2725b', { rough: 0.6 }), at.map((p) => ({ position: p.clone().setY(0.26) })));
    kit.scatter(new THREE.CylinderGeometry(0.046, 0.062, 0.075, 12), kit.std('#f6f3ea', { rough: 0.5 }), at.map((p) => ({ position: p.clone().setY(0.25) })));
    // The tarmac that came out of it: flat dark chunks, lying on the floor outside the boards.
    const chunks = ringSpots(991, 18, [0.26, 0.6]).map(({ p, rand }) => ({
      position: p.setY(0.012),
      spin: rand() * 6,
      scale: new THREE.Vector3(0.6 + rand() * 0.9, 0.5 + rand() * 0.6, 0.5 + rand() * 0.8),
      color: ['#7d8490', '#959ba6', '#6a717d'][Math.floor(rand() * 3)],
    }));
    kit.scatter(new THREE.DodecahedronGeometry(0.045, 0), kit.std('#ffffff', { rough: 1, flat: true }), chunks);
  },
  /*
    The Treehouse's pit (coin shop, 14 Dec 2026): the hatch in the deck,
    open. What fills the hole is drawn in pitShader.ts ('treeHatch'):
    the boarding under the deck, the two leaves of the hatch hanging
    open from their hinges, the rope ladder going down the far side and
    on down through the oak's leaves. What stands round it here: the
    timber frame the hatch closes on, its iron hinges, the two cleats
    the ladder is tied off to with the rope turned round them, a
    flashlight somebody left at the edge, and the leaves that have blown
    in across the boards.
  */
  ladderHatch: (kit, look) => {
    const timber = look.border?.color ?? '#7a5632';
    const IRON = '#4a4640';
    const hemp = look.edge;
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    const cyl = (r0: number, r1: number, h: number, n = 8) => new THREE.CylinderGeometry(r0, r1, h, n);
    const parts: Parameters<typeof fuse>[0] = [];
    // The frame: a timber along each side, and a paler board along its inner edge, so it reads as two.
    const sides = (width: number, height: number, hue: string) => {
      parts.push({ g: box(MOAT.size + width * 2, height, width), p: [0, height / 2, -(H + width / 2)], c: hue });
      parts.push({ g: box(MOAT.size + width * 2, height, width), p: [0, height / 2, H + width / 2], c: hue });
      parts.push({ g: box(width, height, MOAT.size), p: [-(H + width / 2), height / 2, 0], c: hue });
      parts.push({ g: box(width, height, MOAT.size), p: [H + width / 2, height / 2, 0], c: hue });
    };
    sides(0.14, 0.055, timber);
    sides(0.045, 0.06, '#b98a54');
    // Iron plates on the corners, and three hinges down each side.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) parts.push({ g: box(0.14, 0.012, 0.14), p: [sx * (H + 0.075), 0.058, sz * (H + 0.075)], c: IRON });
      for (const z of [-0.6, 0, 0.6]) parts.push({ g: cyl(0.024, 0.024, 0.2), p: [sx * (H + 0.05), 0.066, z], r: [Math.PI / 2, 0, 0], c: IRON });
    }
    // The cleats on the far side, the ladder's ropes turned round them and going over the edge.
    for (const sx of [-1, 1]) {
      const x = sx * 0.3;
      parts.push({ g: box(0.05, 0.05, 0.2), p: [x, 0.08, -(H + 0.1)], c: IRON });
      const turn = new THREE.TorusGeometry(0.045, 0.017, 6, 12);
      turn.rotateX(Math.PI / 2);
      parts.push({ g: turn, p: [x, 0.082, -(H + 0.1)], c: hemp });
      parts.push({ g: cyl(0.017, 0.017, 0.12, 6), p: [x, 0.07, -(H + 0.068)], r: [Math.PI / 2 - 0.25, 0, 0], c: hemp });
      // The loose end, lying on the deck.
      parts.push({ g: cyl(0.015, 0.015, 0.22, 6), p: [x + sx * 0.08, 0.02, -(H + 0.24)], r: [Math.PI / 2, 0, sx * 0.9], c: hemp });
    }
    // The flashlight, by the near corner: a teal barrel, a wider head, its lens.
    parts.push({ g: cyl(0.03, 0.03, 0.17, 10), p: [H + 0.3, 0.032, H - 0.2], r: [Math.PI / 2, 0, 0.5], c: '#5a8f8a' });
    parts.push({ g: cyl(0.045, 0.032, 0.06, 10), p: [H + 0.3 - Math.sin(0.5) * 0.11, 0.045, H - 0.2 - Math.cos(0.5) * 0.11], r: [Math.PI / 2, 0, 0.5], c: '#c9ccd0' });
    kit.mesh(fuse(parts), kit.std('#ffffff', { painted: true, rough: 0.8 }));
    // Leaves blown in across the boards, lying flat outside the frame.
    const greens = ['#3f8038', '#69a84a', '#86b552', '#b3c058', '#2f6b34'];
    const leaves = ringSpots(1207, 9, [0.22, 0.55]).map(({ p, rand }) => ({
      position: p.setY(0.008 + rand() * 0.004),
      spin: rand() * 6,
      scale: 0.17 + rand() * 0.09,
      color: greens[Math.floor(rand() * greens.length)],
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { rough: 0.8, side: THREE.DoubleSide }), leaves);
  },
  /*
    The Campsite's pit (coin shop, 14 Dec 2026): the fishing hole. Real
    water (WATER_PITS), with smooth river stones laid round it; a
    fishing rod left lying along one bank, its cork handle at the near
    end; the float bobbing on the water with a lily pad or
    two, and a trout under them; and a pail on the bank with a tackle
    box beside it.
  */
  fishingHole: (kit, look) => {
    const stone = look.border?.color ?? '#9a9488';
    lumps(kit, 1423, [stone, '#b9b2a4', '#827c72', '#a79d88'], 8, [0.13, 0.19], 0.085);
    // The rod, along the right-hand bank outside the stones: a long taper, a cork grip, a reel.
    const x = H + 0.3;
    // Cane colored and as thick as a finger: at 0.006 to 0.016 in olive it did not show from the game's camera.
    const rod = new THREE.CylinderGeometry(0.012, 0.026, 1.5, 6);
    rod.rotateX(Math.PI / 2);
    kit.mesh(rod, kit.std('#d2b06a', { rough: 0.5 }), [x, 0.125, -0.12], { rot: [0.012, 0.05, 0] });
    const grip = new THREE.CylinderGeometry(0.024, 0.024, 0.26, 8);
    grip.rotateX(Math.PI / 2);
    kit.mesh(grip, kit.std('#c9a87a', { rough: 0.95 }), [x + 0.04, 0.125, 0.72], { rot: [0, 0.05, 0] });
    // The float on the water, and the trout under it: both lie flat on the pool.
    const float = { float: true } as const;
    kit.mesh(new THREE.SphereGeometry(0.055, 10, 8), kit.std('#fbf6ea', { rough: 0.4 }), [0.32, 0.05, -0.1], { flags: float });
    kit.mesh(new THREE.SphereGeometry(0.04, 10, 8), kit.std('#3f8f9c', { rough: 0.4 }), [0.32, 0.085, -0.1], { flags: float });
    const fish = new THREE.Shape();
    fish.moveTo(-0.2, 0);
    fish.quadraticCurveTo(-0.05, 0.085, 0.1, 0.02);
    fish.lineTo(0.2, 0.075);
    fish.lineTo(0.17, 0);
    fish.lineTo(0.2, -0.075);
    fish.lineTo(0.1, -0.02);
    fish.quadraticCurveTo(-0.05, -0.085, -0.2, 0);
    const trout = new THREE.ShapeGeometry(fish, 8);
    trout.rotateX(-Math.PI / 2);
    kit.mesh(paintFaces(trout, (c) => mixed('#4f6f66', '#93a68e', smooth(-0.05, 0.05, c.z))), kit.std('#ffffff', { painted: true, rough: 0.4, opacity: 0.85 }), [-0.3, 0.035, 0.36], { rot: [0, 0.6, 0], flags: float });
    lilyPads(kit, [[-0.52, -0.5], [0.55, 0.52], [-0.62, 0.05]]);
    // The pail, on the bank at the near left corner, water in it; and the tackle box beside it.
    const px = -(H + 0.42);
    const pz = H + 0.3;
    kit.mesh(new THREE.CylinderGeometry(0.1, 0.078, 0.16, 14, 1, true), kit.std('#c9ced2', { rough: 0.35, metal: 0.35, side: THREE.DoubleSide }), [px, 0.08, pz]);
    kit.mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.01, 14), kit.std(look.surface, { rough: 0.15 }), [px, 0.13, pz]);
    kit.mesh(new THREE.BoxGeometry(0.22, 0.09, 0.14), kit.std('#3f8f9c', { rough: 0.6 }), [px + 0.02, 0.045, pz - 0.36], { rot: [0, 0.3, 0] });
  },
  /*
    Mini Golf's pit (coin shop, 14 Dec 2026): the cup, oversized. What
    fills the hole is drawn in pitShader.ts ('golfCup'): a shallow dish
    of felt running down into a round white cup, a ball at the bottom
    of it. What stands round it here: a cream collar along the edge of
    the dish, the flag on its pole at the far side with a plain coral
    pennant tipped up to be seen, a putter somebody has laid down on
    the green, and three balls that stopped short.
  */
  golfCup: (kit, look) => {
    const cream = look.border?.color ?? '#f3ecd8';
    frame(kit, 0.055, 0.04, kit.std(cream, { rough: 0.7 }));
    // The flag: its socket, the pole, a butter ball on top and the pennant, blown toward the player.
    const poleZ = -(H + 0.1);
    kit.mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.03, 12), kit.std(cream, { rough: 0.7 }), [0, 0.015, poleZ]);
    kit.mesh(new THREE.CylinderGeometry(0.017, 0.02, 1.0, 8), kit.std('#fbf8ee', { rough: 0.5 }), [0, 0.5, poleZ]);
    kit.mesh(new THREE.SphereGeometry(0.035, 8, 6), kit.std('#f2cc5c', { rough: 0.5 }), [0, 1.02, poleZ]);
    const flag = new THREE.Shape();
    flag.moveTo(0, 0);
    flag.lineTo(0.5, -0.17);
    flag.lineTo(0, -0.34);
    const pennant = new THREE.ShapeGeometry(flag);
    pennant.rotateX(-1.1);
    kit.mesh(pennant, kit.std('#e8806a', { rough: 0.8, side: THREE.DoubleSide }), [0.012, 0.99, poleZ + 0.01]);
    // The putter, laid down along the left-hand edge: a steel shaft, a teal grip, a dark head.
    const px = -(H + 0.24);
    kit.mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.0, 6), kit.std('#b9c0c9', { rough: 0.35, metal: 0.4 }), [px, 0.018, 0.0], { rot: [Math.PI / 2, 0, 0.0] });
    kit.mesh(new THREE.CylinderGeometry(0.021, 0.019, 0.3, 8), kit.std('#4aa3b0', { rough: 0.8 }), [px, 0.02, 0.5], { rot: [Math.PI / 2, 0, 0] });
    kit.mesh(new THREE.BoxGeometry(0.17, 0.045, 0.055), kit.std('#2f3430', { rough: 0.5 }), [px + 0.06, 0.023, -0.52]);
    // Three balls that stopped short of the hole, outside the collar.
    // Whites and a pale teal: these lie on the floor the dice land on, so none is near a face color
    // (they were butter and lilac, close to the Yellow and Purple faces, until the review of 14 Dec 2026).
    const balls = [
      { position: new THREE.Vector3(H + 0.2, 0.07, 0.34), color: '#f6f2e6' },
      { position: new THREE.Vector3(H + 0.27, 0.07, -0.42), color: '#fbf8ee' },
      { position: new THREE.Vector3(0.38, 0.07, H + 0.2), color: '#a9d6d8' },
    ];
    kit.scatter(new THREE.SphereGeometry(0.07, 12, 9), kit.std('#ffffff', { rough: 0.35 }), balls);
  },
  /*
    The Bakery's pit (coin shop, 14 Dec 2026): the mixing bowl, sunk in
    the counter. What fills the hole is drawn in pitShader.ts
    ('batter'): the counter cut away round a big steel bowl with a
    rolled rim, and in the bowl a thick batter in a slow swirl, folded
    in ridges that catch the light. What lies round it here: a thin
    brass trim along the edge of the cut, the whisk laid down beside
    it with batter still on its wires, an egg and the two halves of
    the shell of another, and a little flour that missed the bowl.
  */
  mixingBowl: (kit, look) => {
    const brass = kit.std('#c9a24e', { rough: 0.38, metal: 0.5 });
    frame(kit, 0.045, 0.028, brass);
    const steel = kit.std(look.edge, { rough: 0.3, metal: 0.55 });
    // The whisk, laid along the left-hand edge: a wooden handle with a steel collar, six wires bowed out from it.
    const wx = -(H + 0.27);
    kit.mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.46, 10), kit.std('#b98652', { rough: 0.7 }), [wx, 0.04, 0.5], { rot: [Math.PI / 2, 0, 0] });
    kit.mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.07, 10), steel, [wx, 0.04, 0.25], { rot: [Math.PI / 2, 0, 0] });
    kit.mesh(new THREE.SphereGeometry(0.036, 8, 6), kit.std('#8f6238', { rough: 0.7 }), [wx, 0.04, 0.735]);
    for (let i = 0; i < 3; i++) {
      const loop = new THREE.TorusGeometry(0.29, 0.009, 5, 22);
      loop.rotateX(Math.PI / 2);
      kit.mesh(loop, steel, [wx, 0.11, -0.04], { rot: [0, 0, (i / 3) * Math.PI], scale: [0.36, 1, 1] });
    }
    // Batter on the wires, where it was lifted out.
    kit.mesh(new THREE.SphereGeometry(0.06, 8, 6), kit.std(look.surface, { rough: 0.35 }), [wx, 0.1, -0.26], { scale: [1, 0.9, 1.5] });
    kit.mesh(new THREE.SphereGeometry(0.045, 8, 6), kit.std(look.surface, { rough: 0.35 }), [wx + 0.04, 0.012, -0.4], { scale: [1.2, 0.25, 1] });
    // An egg, and the shell of the one before it, beyond the far edge.
    const shell = kit.std('#e6c9a2', { rough: 0.6, side: THREE.DoubleSide });
    kit.mesh(new THREE.SphereGeometry(0.07, 12, 9), shell, [0.42, 0.07, -(H + 0.24)], { scale: [1, 1, 1.3], rot: [0, 0.5, 0] });
    kit.mesh(new THREE.SphereGeometry(0.068, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shell, [0.1, 0.066, -(H + 0.2)], { rot: [0.5, 0, 0.3] });
    kit.mesh(new THREE.SphereGeometry(0.068, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shell, [-0.08, 0.062, -(H + 0.31)], { rot: [-0.4, 0, -0.5] });
    // Flour that missed: a low white drift at the near right corner.
    const flour = kit.std('#f6f0e2', { rough: 1 });
    kit.mesh(new THREE.SphereGeometry(0.2, 10, 6), flour, [H + 0.26, 0.0, H - 0.2], { scale: [0.8, 0.12, 1.3] });
    kit.mesh(new THREE.SphereGeometry(0.11, 8, 5), flour, [H + 0.2, 0.0, H + 0.14], { scale: [1.2, 0.12, 0.8] });
  },
  /*
    The Aquarium's pit (coin shop, 14 Dec 2026): the touch pool, an
    open tank let into the floor. Real water (WATER_PITS) inside a
    thin coping of pale tile, smooth round stones laid along the
    outside of the coping. A ray glides just under the surface, pale
    with a spotted back and a whip of a tail; one starfish lies in the
    water and another has been set down on a stone; there are two
    shells on the rim and a tuft of sea grass in a corner.
  */
  touchPool: (kit, look) => {
    const tile = look.border?.color ?? '#b9b4a6';
    frame(kit, 0.06, 0.04, kit.std('#dfe6e6', { rough: 0.45 }));
    // The stones: smooth, each set back by its own size so none hangs over the water. Fewer along the near side.
    const rand = rng(977);
    const hues = [tile, '#c4c0b2', '#8f9899', '#b3a88e', '#7c8a90', '#a2a8a4'];
    const stones: Item[] = [];
    for (let side = 0; side < 4; side++) {
      const count = side === 2 ? 5 : 7;
      for (let i = 0; i < count; i++) {
        const s = 0.085 + rand() * 0.075;
        const along = -H - 0.1 + ((i + 0.5 + (rand() - 0.5) * 0.4) / count) * (MOAT.size + 0.2);
        const o = H + 0.07 + s + rand() * 0.05;
        const p = [new THREE.Vector3(along, 0, -o), new THREE.Vector3(o, 0, along), new THREE.Vector3(-along, 0, o), new THREE.Vector3(-o, 0, -along)][side];
        stones.push({ position: p.setY(s * 0.3), spin: rand() * 6, scale: new THREE.Vector3(s, s * 0.52, s * (0.75 + rand() * 0.3)), color: hues[Math.floor(rand() * hues.length)] });
      }
    }
    kit.scatter(new THREE.SphereGeometry(1, 12, 8), kit.std('#ffffff', { rough: 0.55 }), stones);
    const float = { float: true } as const;
    // The ray, under the surface: its nose toward the far left corner.
    const wings = new THREE.Shape();
    wings.moveTo(0, 0.4);
    wings.quadraticCurveTo(0.2, 0.34, 0.42, -0.04);
    wings.quadraticCurveTo(0.18, -0.16, 0.035, -0.26);
    wings.lineTo(0.012, -0.72);
    wings.lineTo(-0.012, -0.72);
    wings.lineTo(-0.035, -0.26);
    wings.quadraticCurveTo(-0.18, -0.16, -0.42, -0.04);
    wings.quadraticCurveTo(-0.2, 0.34, 0, 0.4);
    const ray = new THREE.ShapeGeometry(wings, 10);
    ray.rotateX(-Math.PI / 2);
    kit.mesh(
      paintVertices(ray, (c) => mixed('#3d5c72', '#6c8c9e', smooth(0.08, 0.4, Math.hypot(c.x, c.z + 0.05)))),
      kit.std('#ffffff', { painted: true, rough: 0.5, opacity: 0.92, side: THREE.DoubleSide }),
      [0.22, 0.04, 0.1],
      { rot: [0, 0.7, 0], flags: float },
    );
    // Its two eyes, pale, close together behind the nose: the only marks on it.
    const eyes = [-0.07, 0.07].map((x) => ({
      position: new THREE.Vector3(0.22 + x * Math.cos(0.7) - 0.2 * Math.sin(0.7), 0.046, 0.1 - x * Math.sin(0.7) - 0.2 * Math.cos(0.7)),
      color: '#e6eef0',
    }));
    const dot = new THREE.CircleGeometry(0.026, 10);
    dot.rotateX(-Math.PI / 2);
    kit.scatter(dot, kit.std('#ffffff', { rough: 0.6 }), eyes, float);
    // The starfish: fat arms, a low dome. One on the water, one set down on a stone at the near right corner.
    const star = new THREE.ExtrudeGeometry(starShape(5, 0.19, 0.085), { depth: 0.012, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.014, bevelSegments: 2 });
    star.rotateX(-Math.PI / 2);
    kit.mesh(star, kit.std('#e59c8c', { rough: 0.75 }), [-0.5, 0.05, -0.42], { rot: [0, 0.5, 0], flags: float });
    const star2 = new THREE.ExtrudeGeometry(starShape(5, 0.15, 0.07), { depth: 0.012, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.012, bevelSegments: 2 });
    star2.rotateX(-Math.PI / 2);
    kit.mesh(star2, kit.std('#f0dcae', { rough: 0.75 }), [H + 0.3, 0.11, H + 0.16], { rot: [0.1, 1.1, 0.05] });
    // Two shells on the far rim: a fan and a spiral, pale.
    kit.mesh(new THREE.SphereGeometry(0.075, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), kit.std('#f6e6da', { rough: 0.5 }), [-H - 0.34, 0.04, -H + 0.28], { scale: [1, 0.55, 1.25], rot: [0, 0.6, 0] });
    kit.mesh(new THREE.ConeGeometry(0.05, 0.16, 8), kit.std('#f3ead6', { rough: 0.5 }), [-0.25, 0.07, -H - 0.36], { rot: [Math.PI / 2, 0, 1.2] });
    // Sea grass in the near left corner of the water: a few blades lying on it.
    const blades = [0, 1, 2, 3].map((i) => ({
      position: new THREE.Vector3(-0.72 + i * 0.035, 0.045, 0.68 - i * 0.03),
      spin: 0.5 + i * 0.42,
      scale: new THREE.Vector3(0.25 + (i % 2) * 0.08, 1, 0.36),
      color: i % 2 ? '#58b888' : '#3f9a72',
    }));
    kit.scatter(leafShape(), kit.std('#ffffff', { rough: 0.6, side: THREE.DoubleSide }), blades, float);
  },
  /*
    The Train Station's pit (coin shop, 14 Dec 2026): the track bed, a
    length of the line sunk in the platform. What fills the hole is
    drawn in pitShader.ts ('trackBed'): the platform's brick edge going
    down under a stone coping, and at the bottom ballast, sleepers and
    two bright rails. What stands round it here: the coping stones
    along the edge with a band of the platform's gold studs outside
    them, a green iron bollard with a cream ball on it at each corner,
    the porter's hand lamp set down beside it, lit, a short ladder laid
    along the left-hand edge, and a few stones of ballast that have
    been kicked up onto the platform.
  */
  trackBed: (kit, look) => {
    const stone = look.border?.color ?? '#e3d8bd';
    frame(kit, 0.11, 0.045, kit.std(stone, { rough: 0.8 }));
    // The band of studs outside the coping: dull gold, flat on the platform.
    const gold = kit.std('#b2945a', { rough: 0.6 });
    const band = MOAT.size + 0.22 + 0.16;
    for (const s of [-1, 1]) {
      kit.mesh(new THREE.BoxGeometry(band, 0.012, 0.08), gold, [0, 0.006, s * (H + 0.15)]);
      kit.mesh(new THREE.BoxGeometry(0.08, 0.012, band - 0.16), gold, [s * (H + 0.15), 0.006, 0]);
    }
    const studs: Item[] = [];
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 13; k++) {
        const along = -H - 0.1 + ((k + 0.5) / 13) * (MOAT.size + 0.2);
        const o = H + 0.15;
        studs.push({ position: [new THREE.Vector3(along, 0.012, -o), new THREE.Vector3(o, 0.012, along), new THREE.Vector3(-along, 0.012, o), new THREE.Vector3(-o, 0.012, -along)][i] });
      }
    }
    kit.scatter(new THREE.SphereGeometry(0.022, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), kit.std('#d0b06a', { rough: 0.45 }), studs);
    // A bollard at each corner: green iron, a cream ball on top.
    const at = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.Vector3(sx * (H + 0.16), 0, sz * (H + 0.16))));
    kit.scatter(new THREE.CylinderGeometry(0.035, 0.05, 0.2, 10), kit.std('#3f7a62', { rough: 0.6 }), at.map((p) => ({ position: p.clone().setY(0.1) })));
    kit.scatter(new THREE.SphereGeometry(0.046, 10, 8), kit.std('#efe6cf', { rough: 0.5 }), at.map((p) => ({ position: p.clone().setY(0.225) })));
    // The hand lamp, set down beyond the far right corner: a brass body, a lit glass, a ring to carry it by.
    const brass = kit.std('#c9a24e', { rough: 0.38, metal: 0.5 });
    const lx = H - 0.28;
    const lz = -(H + 0.36);
    kit.mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.045, 12), brass, [lx, 0.022, lz]);
    kit.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12), kit.basic('#ffd98a'), [lx, 0.095, lz]);
    kit.mesh(new THREE.ConeGeometry(0.08, 0.06, 12), brass, [lx, 0.175, lz]);
    const ring = new THREE.TorusGeometry(0.045, 0.009, 5, 12);
    kit.mesh(ring, brass, [lx, 0.235, lz], { rot: [0, 0.6, 0] });
    // The ladder, laid flat along the left-hand edge, outside the studs.
    const wood = kit.std('#b08458', { rough: 0.8 });
    const ladX = -(H + 0.36);
    for (const s of [-1, 1]) kit.mesh(new THREE.BoxGeometry(0.03, 0.03, 1.15), wood, [ladX + s * 0.085, 0.015, 0.2]);
    const rungs: Item[] = [];
    for (let i = 0; i < 6; i++) rungs.push({ position: new THREE.Vector3(ladX, 0.022, -0.3 + i * 0.2) });
    kit.scatter(new THREE.BoxGeometry(0.17, 0.02, 0.028), wood, rungs);
    // Ballast kicked up onto the platform.
    const stones = ringSpots(2471, 14, [0.3, 0.62]).map(({ p, rand }) => ({
      position: p.setY(0.012),
      spin: rand() * 6,
      scale: new THREE.Vector3(0.5 + rand() * 0.7, 0.5 + rand() * 0.4, 0.5 + rand() * 0.7),
      color: ['#b5ab98', '#958b7a', '#c4baa6'][Math.floor(rand() * 3)],
    }));
    kit.scatter(new THREE.DodecahedronGeometry(0.035, 0), kit.std('#ffffff', { rough: 1, flat: true }), stones);
  },
  /*
    The Skate Park's pit (coin shop, 14 Dec 2026): the mini bowl,
    drained. What fills the hole is drawn in pitShader.ts
    ('miniBowl'): a round hollow of pale concrete going down under a
    coping of pool blocks and a band of tile, a drain at the bottom
    and somebody's board lying in it on its back. What lies round it
    here: a thin steel trim along the edge of the cut, a cone stood at
    one corner to say the bowl is shut, a helmet set down by another
    and a pair of knee pads.
  */
  miniBowl: (kit, look) => {
    frame(kit, 0.045, 0.024, kit.std(look.edge, { rough: 0.4, metal: 0.35 }));
    // The cone, beyond the far left corner: its foot, the cone, a pale band.
    const cx = -(H + 0.24);
    const cz = -(H + 0.2);
    kit.mesh(new THREE.BoxGeometry(0.2, 0.016, 0.2), kit.std('#c9664c', { rough: 0.7 }), [cx, 0.008, cz], { rot: [0, 0.4, 0] });
    kit.mesh(new THREE.ConeGeometry(0.075, 0.24, 12), kit.std('#e0745a', { rough: 0.65 }), [cx, 0.136, cz]);
    kit.mesh(new THREE.CylinderGeometry(0.034, 0.048, 0.05, 12), kit.std('#f1e8d2', { rough: 0.6 }), [cx, 0.15, cz]);
    // The helmet, by the near right corner: a mustard shell, a pale stripe over it.
    const hx = H + 0.26;
    const hz = H - 0.1;
    kit.mesh(new THREE.SphereGeometry(0.12, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), kit.std('#dcaa42', { rough: 0.45 }), [hx, 0, hz], { scale: [1, 0.86, 1.14], rot: [0, 0.5, 0] });
    kit.mesh(new THREE.SphereGeometry(0.123, 6, 7, 0, Math.PI * 2, 0, Math.PI / 2), kit.std('#f1e8d2', { rough: 0.5 }), [hx, 0, hz], { scale: [0.26, 0.87, 1.14], rot: [0, 0.5, 0] });
    // The knee pads, dropped beside the far edge: two pale caps on dark straps.
    const pad = kit.std('#f3ead8', { rough: 0.7 });
    const strap = kit.std('#3c4049', { rough: 0.9 });
    [[0.3, -(H + 0.22), 0.3], [0.52, -(H + 0.3), -0.5]].forEach(([x, z, turn]) => {
      kit.mesh(new THREE.BoxGeometry(0.17, 0.02, 0.1), strap, [x, 0.01, z], { rot: [0, turn, 0] });
      kit.mesh(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), pad, [x, 0.014, z], { scale: [1, 0.6, 0.85], rot: [0, turn, 0] });
    });
  },
  /*
    The Bowling Alley's pit (coin shop, 14 Dec 2026): the mouth of the
    ball return, the chute the balls come back along under the floor.
    What fills the hole is drawn in pitShader.ts ('ballReturn'): a dark
    lined shaft, two rails along the bottom of it with rollers between
    that turn, the round dark of the tunnel at the far end, and a ball
    waiting on the rollers, a real round one that leans as the camera
    does. What lies round it here: a thin chrome trim along the edge of
    the cut, the low teal hood of the return beyond the far edge with a
    star on it, and two house balls sat in a little chrome cradle
    beside it.
  */
  ballReturn: (kit, look) => {
    const chrome = kit.std(look.edge, { rough: 0.28, metal: 0.6 });
    frame(kit, 0.05, 0.03, chrome);
    // The hood beyond the far edge: half a drum lying along the edge, a cream band over it, a star on its top.
    const teal = kit.std('#2c7f82', { rough: 0.5 });
    const hz = -(H + 0.27);
    const drum = new THREE.CylinderGeometry(0.2, 0.2, 1.3, 14, 1, false, 0, Math.PI);
    drum.rotateZ(Math.PI / 2);
    kit.mesh(drum, teal, [0, 0, hz], { scale: [1, 1.05, 1] });
    const band = new THREE.CylinderGeometry(0.205, 0.205, 0.16, 14, 1, true, 0, Math.PI);
    band.rotateZ(Math.PI / 2);
    const cream = kit.std('#e6dcc4', { rough: 0.6 });
    for (const s of [-1, 1]) kit.mesh(band.clone(), cream, [s * 0.42, 0, hz], { scale: [1, 1.05, 1] });
    band.dispose();
    for (const s of [-1, 1]) {
      const cap = new THREE.CircleGeometry(0.2, 12, 0, Math.PI);
      cap.rotateY((s * Math.PI) / 2);
      kit.mesh(cap, kit.std('#1f5e63', { rough: 0.6, side: THREE.DoubleSide }), [s * 0.65, 0, hz], { scale: [1, 1.05, 1] });
    }
    const star = new THREE.ShapeGeometry(starShape(5, 0.13, 0.055), 1);
    star.rotateX(-Math.PI / 2);
    kit.mesh(star, kit.std('#d9b660', { rough: 0.5, side: THREE.DoubleSide }), [0, 0.213, hz]);
    // Two house balls in a cradle along the right-hand edge, their holes up.
    const bx = H + 0.25;
    for (const s of [-1, 1]) kit.mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), chrome, [bx + s * 0.07, 0.035, 0.1], { rot: [Math.PI / 2, 0, 0] });
    const balls = [
      { position: new THREE.Vector3(bx, 0.155, -0.06), color: '#b8923a' },
      { position: new THREE.Vector3(bx, 0.155, 0.26), color: '#6a4a8c' },
    ];
    kit.scatter(new THREE.SphereGeometry(0.135, 16, 11), kit.std('#ffffff', { rough: 0.25 }), balls);
    const dots: Item[] = [];
    for (const b of balls) {
      for (const [dx, dz] of [[-0.03, -0.035], [0.03, -0.035], [0, 0.03]]) {
        const p = new THREE.Vector3(dx, Math.sqrt(0.135 * 0.135 - dx * dx - dz * dz) + 0.002, dz);
        dots.push({ position: p.clone().add(b.position), up: p.clone().normalize(), scale: new THREE.Vector3(0.019, 0.002, 0.019) });
      }
    }
    kit.scatter(new THREE.CylinderGeometry(1, 1, 1, 8), kit.std('#16161c', { rough: 0.8 }), dots);
  },
  /*
    The Arcade's pit (coin shop, 14 Dec 2026): the token chute, the
    hopper the machines' takings are tipped into. What fills the hole
    is drawn in pitShader.ts ('tokenChute'): four sides of brushed
    steel sloping in to a dark slot along the bottom, a token on its
    edge going down the slot, tokens and a ticket lying on the slopes
    and one token sliding down. What lies round it here: a steel lip
    along the edge of the cut, tokens that missed, two of them
    stacked, and a strip of three tickets somebody dropped.
  */
  tokenChute: (kit, look) => {
    const steel = kit.std(look.border?.color ?? '#b9c0c8', { rough: 0.32, metal: 0.6 });
    frame(kit, 0.06, 0.034, steel);
    // A rivet at each corner of the lip and one in the middle of each side.
    const rivets: Item[] = [];
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]]) {
      rivets.push({ position: new THREE.Vector3(x * (H + 0.03), 0.036, z * (H + 0.03)), scale: new THREE.Vector3(0.016, 0.008, 0.016) });
    }
    kit.scatter(new THREE.SphereGeometry(1, 8, 5), kit.std('#e0e5ea', { rough: 0.3, metal: 0.6 }), rivets);
    // Tokens that missed the hopper: gold rounds lying on the carpet outside the lip, two of them one on the other.
    const rand = rng(2727);
    const golds = [look.edge, '#c99a30', '#e2b84c'];
    const spots: [number, number, number][] = [
      [-(H + 0.2), -0.55, 0], [-(H + 0.34), -0.3, 0], [-(H + 0.17), 0.62, 0], [H + 0.21, -0.7, 0], [H + 0.19, 0.28, 0],
      [H + 0.2, 0.3, 1], [-0.62, -(H + 0.2), 0], [0.2, -(H + 0.3), 0], [0.74, H + 0.2, 0], [-0.3, H + 0.19, 0], [H + 0.36, 0.72, 0],
    ];
    const tokens: Item[] = spots.map(([x, z, up]) => ({
      position: new THREE.Vector3(x + (up ? 0.012 : 0), 0.008 + up * 0.016, z + (up ? -0.01 : 0)),
      spin: rand() * 6,
      scale: new THREE.Vector3(0.062, 0.016, 0.062),
      color: golds[Math.floor(rand() * golds.length)],
    }));
    kit.scatter(new THREE.CylinderGeometry(1, 1, 1, 12), kit.std('#ffffff', { rough: 0.35, metal: 0.45 }), tokens);
    // The diamond struck in each: a darker square turned a quarter, a hair above the gold.
    const marks: Item[] = tokens.map((it) => ({ position: it.position.clone().setY(it.position.y + 0.0085), spin: 0.8, scale: new THREE.Vector3(0.05, 0.002, 0.05) }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#a87a22', { rough: 0.5, metal: 0.3 }), marks);
    // A strip of three tickets beyond the far edge, the last one curled up off the carpet.
    const paper = kit.std('#e3bf78', { rough: 0.85, side: THREE.DoubleSide });
    const ink = kit.std('#a8763a', { rough: 0.85 });
    const tz = -(H + 0.24);
    for (let i = 0; i < 3; i++) {
      const x = -0.42 + i * 0.165;
      const lift = i === 2 ? 0.3 : 0;
      kit.mesh(new THREE.BoxGeometry(0.155, 0.004, 0.1), paper, [x + (i === 2 ? -0.004 : 0), 0.006 + (i === 2 ? 0.022 : 0), tz + i * 0.012], { rot: [0, 0.07, lift] });
      if (i < 2) kit.mesh(new THREE.BoxGeometry(0.04, 0.002, 0.04), ink, [x, 0.0095, tz + i * 0.012], { rot: [0, 0.07 + Math.PI / 4, 0] });
    }
  },
  /*
    The Hedge Maze's pit (coin shop, 14 Dec 2026): the wishing well,
    sunk in the paving. Real water (WATER_PITS) inside two courses of
    cut stone, the upper course laid over the joints of the lower and
    moss in the joints; lily pads lying on the water; a frog sitting on
    the rim, looking in; the well's wooden bucket stood on one corner,
    its rope coiled beside it; and the coins of everybody who has made
    a wish and missed lying on the stones.
  */
  wishingWell: (kit, look) => {
    const stone = look.border?.color ?? '#b3a688';
    const rand = rng(2251);
    const blocks: Item[] = [];
    const moss: Item[] = [];
    const courses = [
      { w: 0.34, h: 0.1, y: 0, count: 5, tint: 0.3 },
      { w: 0.25, h: 0.08, y: 0.1, count: 4, tint: 0.0 },
    ];
    for (const { w, h, y, count, tint } of courses) {
      // Each side reaches from one corner to the hole's other end, so the four of them go round without a gap.
      const len = (MOAT.size + w) / count;
      for (let side = 0; side < 4; side++) {
        for (let i = 0; i < count; i++) {
          const along = -H - w + (i + 0.5) * len;
          const o = H + w / 2;
          const p = [new THREE.Vector3(along, 0, -o), new THREE.Vector3(o, 0, along), new THREE.Vector3(-along, 0, o), new THREE.Vector3(-o, 0, -along)][side];
          const hh = h * (0.92 + rand() * 0.16);
          blocks.push({
            position: p.clone().setY(y + hh / 2),
            spin: side % 2 ? Math.PI / 2 : 0,
            scale: new THREE.Vector3(len - 0.016, hh, w),
            color: mixed(stone, '#6f6652', tint + rand() * 0.3),
          });
          // Moss where two stones of the lower course meet, out on the ledge.
          if (y === 0 && rand() > 0.45) {
            const m = [new THREE.Vector3(along + len / 2, 0, -o - 0.06), new THREE.Vector3(o + 0.06, 0, along + len / 2), new THREE.Vector3(-along - len / 2, 0, o + 0.06), new THREE.Vector3(-o - 0.06, 0, -along - len / 2)][side];
            moss.push({ position: m.setY(h + 0.012), spin: rand() * 6, scale: new THREE.Vector3(0.05 + rand() * 0.04, 0.012, 0.035 + rand() * 0.03), color: rand() > 0.5 ? '#6f8f4e' : '#84a05a' });
          }
        }
      }
    }
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.95 }), blocks);
    kit.scatter(new THREE.SphereGeometry(1, 7, 4), kit.std('#ffffff', { rough: 1 }), moss);
    lilyPads(kit, [[-0.42, -0.36], [0.46, 0.4], [0.38, -0.52]]);

    // The frog, on the rim at the right-hand side, looking in at the water: a round olive back, two
    // big eyes on top of its head, its back legs folded beside it and its front feet on the stone's edge.
    const top = 0.18;
    const FROG = '#7c9a4a';
    const frog = fuse([
      { g: new THREE.SphereGeometry(0.5, 12, 8), p: [0.02, 0.06, 0], s: [0.2, 0.12, 0.17], c: FROG },
      { g: new THREE.SphereGeometry(0.5, 10, 7), p: [-0.075, 0.075, 0], s: [0.13, 0.095, 0.15], c: '#88a654' },
      { g: new THREE.SphereGeometry(0.5, 8, 5), p: [-0.105, 0.05, 0], s: [0.09, 0.04, 0.13], c: '#d9dba6' },
      ...[-1, 1].flatMap((s) => [
        { g: new THREE.SphereGeometry(0.034, 8, 6), p: [-0.085, 0.125, s * 0.05] as [number, number, number], c: '#a9c46a' },
        { g: new THREE.SphereGeometry(0.021, 7, 5), p: [-0.097, 0.137, s * 0.052] as [number, number, number], c: '#f2efd2' },
        { g: new THREE.SphereGeometry(0.011, 6, 4), p: [-0.107, 0.146, s * 0.054] as [number, number, number], c: '#1f2418' },
        { g: new THREE.SphereGeometry(0.5, 8, 5), p: [0.075, 0.035, s * 0.095] as [number, number, number], s: [0.15, 0.065, 0.08] as [number, number, number], r: [0, s * 0.5, 0] as [number, number, number], c: '#6c8a40' },
        { g: new THREE.SphereGeometry(0.5, 6, 4), p: [-0.1, 0.014, s * 0.075] as [number, number, number], s: [0.07, 0.025, 0.05] as [number, number, number], c: '#88a654' },
        { g: new THREE.SphereGeometry(0.018, 5, 4), p: [0.03, 0.118, s * 0.045] as [number, number, number], c: '#5f7c38' },
      ]),
    ]);
    kit.mesh(frog, kit.std('#ffffff', { painted: true, rough: 0.55 }), [H + 0.225, top, 0.28], { scale: 1.35 });

    // The bucket, on the far left corner: staves, two iron hoops, water in it, a rope handle; and the rope coiled beside it.
    const bucket = fuse([
      { g: new THREE.CylinderGeometry(0.115, 0.095, 0.17, 12, 1, true), p: [0, 0.085, 0], c: '#9a7650' },
      { g: new THREE.CircleGeometry(0.105, 12), p: [0, 0.135, 0], r: [-Math.PI / 2, 0, 0], c: '#8fc4cb' },
      { g: new THREE.TorusGeometry(0.113, 0.012, 4, 14), p: [0, 0.13, 0], r: [Math.PI / 2, 0, 0], c: '#3f4743' },
      { g: new THREE.TorusGeometry(0.1, 0.012, 4, 14), p: [0, 0.04, 0], r: [Math.PI / 2, 0, 0], c: '#3f4743' },
      { g: new THREE.TorusGeometry(0.11, 0.011, 4, 10, Math.PI), p: [0, 0.17, 0], r: [0, 0.6, 0], c: '#c9b184' },
      { g: new THREE.TorusGeometry(0.075, 0.02, 5, 12), p: [0.27, 0.02, 0.04], r: [Math.PI / 2, 0, 0], c: '#c9b184' },
      { g: new THREE.TorusGeometry(0.04, 0.019, 5, 10), p: [0.27, 0.05, 0.04], r: [Math.PI / 2, 0, 0], c: '#b89f72' },
    ]);
    kit.mesh(bucket, kit.std('#ffffff', { painted: true, rough: 0.8, side: THREE.DoubleSide }), [-H - 0.14, 0.18, -H - 0.14]);

    // The coins: on the stones, wherever a wish fell short.
    const coins: Item[] = [
      [0.2, -H - 0.295, 0.1],
      [-0.5, H + 0.295, 0.1],
      [0.62, H + 0.12, 0.18],
      [-H - 0.295, 0.35, 0.1],
      [H + 0.295, -0.55, 0.1],
      [-0.1, -H - 0.12, 0.18],
    ].map(([x, z, y], i) => ({ position: new THREE.Vector3(x, y + 0.012, z), scale: new THREE.Vector3(1, 1, 1), color: i % 3 ? '#d9b24a' : '#c9cdc8' }));
    kit.scatter(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 10), kit.std('#ffffff', { rough: 0.35, metal: 0.5 }), coins);
  },
  /*
    The Ice Rink's pit (coin shop, 14 Dec 2026): a hole sawn in the
    ice. What fills the hole is drawn in pitShader.ts ('iceCut'): the
    sawn sides of the ice going down blue white to blue, and dark water
    under them that moves, the lamps lying on it in broken glints and
    three chips of ice adrift. What lies round it here: a lip of frost
    along the cut, the blocks that were sawn out of it stacked beyond
    one corner, the ice saw laid down beside it, shaved snow swept up
    in a ridge along two sides, and a little rose flag on a cane to say keep
    clear.
  */
  iceCut: (kit, look) => {
    frame(kit, 0.055, 0.028, kit.std(look.border?.color ?? look.edge, { rough: 0.45 }));
    // The sawn blocks, beyond the far left corner: two side by side and a third on top, askew.
    const ice = kit.std('#ffffff', { rough: 0.5 });
    const bx = -(H + 0.32);
    const bz = -(H + 0.24);
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), ice, [
      { position: new THREE.Vector3(bx, 0.09, bz), spin: 0.2, scale: new THREE.Vector3(0.34, 0.18, 0.3), color: '#7d9fd0' },
      { position: new THREE.Vector3(bx + 0.4, 0.08, bz - 0.04), spin: -0.15, scale: new THREE.Vector3(0.32, 0.16, 0.28), color: '#8aabd8' },
      { position: new THREE.Vector3(bx + 0.16, 0.25, bz - 0.01), spin: 0.6, scale: new THREE.Vector3(0.3, 0.15, 0.26), color: '#9ab9e0' },
    ]);
    // The saw, laid along the right-hand edge: a long steel blade, its back darker, a wooden grip with a hole for the hand.
    const sx = H + 0.26;
    kit.mesh(new THREE.BoxGeometry(0.1, 0.008, 0.78), kit.std('#c9d2de', { rough: 0.3, metal: 0.5 }), [sx, 0.008, 0.12], { rot: [0, 0.12, 0] });
    kit.mesh(new THREE.BoxGeometry(0.02, 0.012, 0.78), kit.std('#5d6676', { rough: 0.5 }), [sx + 0.045, 0.01, 0.125], { rot: [0, 0.12, 0] });
    const grip = new THREE.TorusGeometry(0.075, 0.024, 6, 12);
    grip.rotateX(Math.PI / 2);
    kit.mesh(grip, kit.std('#a98464', { rough: 0.8 }), [sx - 0.045, 0.026, 0.6], { scale: [1, 1, 1.25] });
    // Shaved snow swept up along the near edge and the left one: one low uneven ridge to each, paler along
    // its crest and blue at its feet, thinning to nothing at each end.
    const pos: number[] = [];
    const hue: number[] = [];
    const ridge = (from: THREE.Vector3, to: THREE.Vector3, out: THREE.Vector3, seed: number) => {
      const rand = rng(seed);
      const N = 18;
      const rows: THREE.Vector3[][] = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const taper = Math.sin(Math.min(1, u * 4) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - u) * 4) * (Math.PI / 2));
        const w = (0.11 + rand() * 0.09) * (0.25 + 0.75 * taper);
        const top = (0.04 + rand() * 0.04) * taper + 0.004;
        const foot = from.clone().lerp(to, u).addScaledVector(out, 0.075 + rand() * 0.025);
        rows.push([foot, foot.clone().addScaledVector(out, w * (0.3 + rand() * 0.3)).setY(top), foot.clone().addScaledVector(out, w)]);
      }
      const tints = [col('#7c96c6'), col('#b1c3e4'), col('#6d86b8')];
      for (let i = 0; i < N; i++) {
        for (let k = 0; k < 2; k++) {
          const quad: [THREE.Vector3, THREE.Color][] = [
            [rows[i][k], tints[k]], [rows[i][k + 1], tints[k + 1]], [rows[i + 1][k + 1], tints[k + 1]],
            [rows[i][k], tints[k]], [rows[i + 1][k + 1], tints[k + 1]], [rows[i + 1][k], tints[k]],
          ];
          for (const [v, c] of quad) {
            pos.push(v.x, v.y, v.z);
            hue.push(c.r, c.g, c.b);
          }
        }
      }
    };
    ridge(new THREE.Vector3(-H - 0.05, 0, H), new THREE.Vector3(H - 0.25, 0, H), new THREE.Vector3(0, 0, 1), 2917);
    ridge(new THREE.Vector3(-H, 0, -H + 0.55), new THREE.Vector3(-H, 0, H + 0.05), new THREE.Vector3(-1, 0, 0), 2918);
    const snow = new THREE.BufferGeometry();
    snow.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    snow.setAttribute('color', new THREE.Float32BufferAttribute(hue, 3));
    snow.computeVertexNormals();
    kit.mesh(snow, kit.std('#ffffff', { painted: true, rough: 1, side: THREE.DoubleSide }));
    // The flag on its cane, beyond the near right corner.
    const fx = H + 0.2;
    const fz = H + 0.2;
    kit.mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.5, 6), kit.std('#a98464', { rough: 0.8 }), [fx, 0.25, fz]);
    const flag = new THREE.BufferGeometry();
    flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, 0, 0.32, 0, 0.26, 0.41, 0.06], 3));
    flag.computeVertexNormals();
    kit.mesh(flag, kit.std('#c2577c', { rough: 0.8, side: THREE.DoubleSide }), [fx, 0, fz], { rot: [0, 0.5, 0] });
    kit.mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.03, 10), kit.std('#5d6676', { rough: 0.6 }), [fx, 0.015, fz]);
  },
  /*
    The Swimming Pool's pit (coin shop, 14 Dec 2026): the hot tub, let
    into the tiles. Real water (WATER_PITS) in a lip of aqua tile and
    a coping of sandstone slabs, and over it the pool's own clear
    water (swimmingpoolWater.ts): a tiled bottom, a bench round the
    sides pale through it, deep in the middle, a fine net of sun and
    white water churning over three jets. Rings of bubbles rise over
    the jets, and a small swim ring in mint and cream floats in a
    corner. On the coping: a chrome grab rail along the far side, a
    folded towel and a pair of flip-flops somebody stepped out of.
  */
  hotTub: (kit, look) => {
    const stone = look.border?.color ?? '#dcd0b4';
    const rand = rng(1433);
    const LIP = 0.04;
    const W = 0.2;
    const parts: Parameters<typeof fuse>[0] = [];
    // The lip of tile round the water, a hair higher than the coping.
    const lip: [number, number, number, number][] = [
      [0, -(H + LIP / 2), MOAT.size + LIP * 2, LIP],
      [0, H + LIP / 2, MOAT.size + LIP * 2, LIP],
      [-(H + LIP / 2), 0, LIP, MOAT.size],
      [H + LIP / 2, 0, LIP, MOAT.size],
    ];
    for (const [x, z, w, d] of lip) parts.push({ g: new THREE.BoxGeometry(w, 0.078, d), p: [x, 0.039, z], c: '#3f93b8' });
    // The coping: five slabs a side, each its own shade of the stone, a joint between them.
    const COUNT = 5;
    const len = (MOAT.size + LIP * 2 + W) / COUNT;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < COUNT; i++) {
        const along = -H - LIP - W + (i + 0.5) * len;
        const o = H + LIP + W / 2;
        const [x, z] = [[along, -o], [o, along], [-along, o], [-o, -along]][side];
        const slab = new THREE.BoxGeometry(side % 2 ? W - 0.012 : len - 0.014, 0.06, side % 2 ? len - 0.014 : W - 0.012);
        parts.push({ g: slab, p: [x, 0.03, z], c: `#${mixed(stone, '#a8946e', rand() * 0.3).getHexString()}` });
      }
    }
    // A folded towel on the near right corner, and the flip-flops beside it.
    parts.push({ g: new THREE.BoxGeometry(0.3, 0.035, 0.2), p: [H - 0.16, 0.078, H + LIP + W / 2], c: '#5fb0a4' });
    parts.push({ g: new THREE.BoxGeometry(0.3, 0.012, 0.05), p: [H - 0.16, 0.1, H + LIP + W / 2], c: '#ece2ca' });
    for (const s of [0, 1]) {
      const flop = new THREE.CylinderGeometry(0.5, 0.5, 0.018, 10);
      parts.push({ g: flop, p: [-H + 0.2 + s * 0.11, 0.07, H + LIP + W / 2 + s * 0.012], r: [0, 0.2 - s * 0.35, 0], s: [0.075, 1, 0.16], c: '#da7e6a' });
    }
    kit.mesh(fuse(parts), kit.std('#ffffff', { painted: true, rough: 0.6 }));
    // The grab rail along the far side, standing on the coping.
    const rail = new THREE.TorusGeometry(0.2, 0.022, 6, 14, Math.PI);
    kit.mesh(rail, kit.std('#c2cad4', { rough: 0.25, metal: 0.7 }), [-0.3, 0.06, -(H + LIP + W / 2)]);
    const float = { float: true } as const;
    // The water: the pool's own (swimmingpoolWater.ts), laid over the shared pond water: clear, a tiled bottom and the bench
    // round its sides showing through, deep in the middle, a fine net of sun, and white water churning over the jets.
    const water = new THREE.PlaneGeometry(MOAT.size + 0.02, MOAT.size + 0.02);
    water.rotateX(-Math.PI / 2);
    kit.mesh(water, kit.shader(createPoolWaterMaterial(TUB_WATER, [MOAT.size + 0.02, MOAT.size + 0.02], { tub: true, flow: 0.05 })), [0, 0.036, 0], { flags: float });
    // Bubbles over the jets: rings of white water, bigger ones and smaller.
    const bubbles: Item[] = [];
    for (const [jx, jz] of [[0.42, 0.38], [-0.1, -0.2], [0.5, -0.45]]) {
      for (let i = 0; i < 7; i++) {
        const a = rand() * Math.PI * 2;
        const d = rand() * 0.2;
        bubbles.push({ position: new THREE.Vector3(jx + Math.cos(a) * d, 0.042 + i * 0.0006, jz + Math.sin(a) * d), scale: 0.028 + rand() * 0.04 });
      }
    }
    const ringGeo = new THREE.RingGeometry(0.6, 1, 10);
    ringGeo.rotateX(-Math.PI / 2);
    kit.scatter(ringGeo, kit.basic('#f4fdff', { opacity: 0.85 }), bubbles, float);
    // The small swim ring afloat in the near left corner.
    const ring = paintFaces(new THREE.TorusGeometry(0.17, 0.058, 8, 24), (c) =>
      col(Math.floor(((Math.atan2(c.y, c.x) + Math.PI) / (Math.PI * 2)) * 8) % 2 ? '#ece2ca' : '#5fb0a4'),
    );
    kit.mesh(ring, kit.std('#ffffff', { painted: true, rough: 0.4 }), [-0.5, 0.085, 0.52], { rot: [-Math.PI / 2, 0, 0], flags: float });
  },
  /*
    The Construction Site's pit (coin shop, 14 Dec 2026): the dig, a
    square excavation. What fills the hole is drawn in pitShader.ts
    ('dig'): four sides shored with upright boards held by two walers,
    a ladder standing against the far side, and at the bottom wet
    earth, a blue water main with a collar on it, a clay drain crossing
    under that, and a puddle that the drips keep ringing. What lies
    round it here: the timber curb along the edge of the cut, the top
    of the ladder standing up beyond the far edge, clods of spoil
    thrown out to the right and the near side, a barrier board of black
    and ochre chevrons on two trestles along the left, and a cone at
    each end of it.
  */
  shoredDig: (kit, look) => {
    const timber = kit.std(look.edge, { rough: 0.85 });
    frame(kit, 0.075, 0.05, timber);
    // A bolt head at every corner of the curb.
    const bolts: Item[] = [];
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      bolts.push({ position: new THREE.Vector3(x * (H + 0.0375), 0.052, z * (H + 0.0375)), scale: new THREE.Vector3(0.02, 0.008, 0.02) });
    }
    const steel = kit.std('#98a1a9', { rough: 0.35, metal: 0.5 });
    kit.scatter(new THREE.CylinderGeometry(1, 1, 1, 6), steel, bolts);
    // The top of the ladder, beyond the far edge: two rails and a rung. The rest of it is in the shader, down the far side.
    const rails: Item[] = [-1, 1].map((s) => ({
      position: new THREE.Vector3(0.36 + s * 0.13, 0.17, -(H + 0.045)),
      scale: new THREE.Vector3(0.022, 0.34, 0.03),
    }));
    rails.push({ position: new THREE.Vector3(0.36, 0.2, -(H + 0.045)), scale: new THREE.Vector3(0.26, 0.022, 0.022) });
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#b8c0c6', { rough: 0.4, metal: 0.4 }), rails);
    // The spoil: clods thrown out to the left and toward the player.
    const rand = rng(3131);
    const clods: Item[] = [];
    for (let i = 0; i < 13; i++) {
      const left = i < 6;
      const along = -0.9 + rand() * 1.8;
      const out = H + 0.14 + rand() * 0.16;
      const s = 0.04 + rand() * 0.045;
      clods.push({
        position: left ? new THREE.Vector3(out, s * 0.3, along) : new THREE.Vector3(along * 0.8 + 0.2, s * 0.3, out),
        spin: rand() * 6,
        scale: new THREE.Vector3(s, s * 0.62, s * (0.8 + rand() * 0.3)),
        color: ['#6d5038', '#573f2c', '#7d5f42'][Math.floor(rand() * 3)],
      });
    }
    kit.scatter(new THREE.IcosahedronGeometry(1, 0), kit.std('#ffffff', { rough: 1, flat: true }), clods);
    // The barrier along the left: a board of chevrons leaned back on two trestles so that the camera sees its face, a cone at each end.
    const bx = -(H + 0.24);
    const board = paintFaces(new THREE.BoxGeometry(0.02, 0.15, 1.36, 1, 1, 12), (c) => col(Math.floor((c.z + 4) / (1.36 / 12)) % 2 === 0 ? '#b8862e' : '#2b2c2e'));
    kit.mesh(board, kit.std('#ffffff', { painted: true, rough: 0.7 }), [bx, 0.15, 0], { rot: [0, 0, 1.05] });
    const legs: Item[] = [];
    for (const z of [-0.5, 0.5]) {
      for (const e of [-1, 1]) legs.push({ position: new THREE.Vector3(bx + e * 0.06, 0.09, z), up: new THREE.Vector3(e * 0.35, 1, 0).normalize(), scale: new THREE.Vector3(0.016, 0.2, 0.016) });
    }
    kit.scatter(new THREE.CylinderGeometry(1, 1, 1, 5), steel, legs);
    const cones = [-0.88, 0.88].map((z) => new THREE.Vector3(bx, 0, z));
    // And one at each corner on the other side, so that the dig is marked off all round and not down one side only.
    cones.push(new THREE.Vector3(-bx, 0, -0.96), new THREE.Vector3(-bx - 0.03, 0, 0.98));
    kit.scatter(new THREE.BoxGeometry(0.14, 0.014, 0.14), kit.std('#3a3530', { rough: 0.9 }), cones.map((p) => ({ position: p.clone().setY(0.007) })));
    kit.scatter(new THREE.CylinderGeometry(0.015, 0.054, 0.22, 10), kit.std('#b85c2c', { rough: 0.7 }), cones.map((p) => ({ position: p.clone().setY(0.124) })));
    kit.scatter(new THREE.CylinderGeometry(0.033, 0.042, 0.05, 10, 1, true), kit.std('#d8cfb8', { rough: 0.7 }), cones.map((p) => ({ position: p.clone().setY(0.14) })));
  },

  /*
    The Sunken Galleon's hole in the deck: the dark of the hold seen
    through it (a shader), splintered planks standing round the edge,
    crusts of barnacle on them, and a coil of rope left beside it.
  */
  brokenDeck: (kit, look) => {
    const wood = look.border?.color ?? '#5a4a38';
    const boards = ringSpots(242, 24, [0.04, 0.2]).map(({ p, rand: r }) => ({
      position: p.setY(0.03),
      spin: r() * 6,
      scale: new THREE.Vector3(0.28 + r() * 0.18, 0.05, 0.07 + r() * 0.04),
      color: r() > 0.5 ? wood : '#7a6850',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.9, flat: true }), boards);
    lumps(kit, 243, ['#cfd2c4', '#b8bcae', '#9fa596'], 2, [0.05, 0.08], 0.06);
    const rope = kit.std('#b89a62', { rough: 0.9 });
    kit.mesh(new THREE.TorusGeometry(0.11, 0.032, 6, 14), rope, [H + 0.3, 0.05, H + 0.15], { rot: [Math.PI / 2, 0, 0] });
    kit.mesh(new THREE.TorusGeometry(0.07, 0.03, 6, 12), rope, [H + 0.3, 0.09, H + 0.15], { rot: [Math.PI / 2, 0, 0] });
  },

  /*
    The Kelp Forest's whirlpool: a swirl in the sand (a shader), kelp
    roots lying out from it, a ring of rounded pebbles and a few shells,
    and a loose blade of kelp being drawn in at one edge.
  */
  kelpWhirl: (kit, look) => {
    lumps(kit, 261, [look.border?.color ?? '#8a8470', '#a39d88', '#6f6a5a'], 3, [0.07, 0.12], 0.07);
    const roots = ringSpots(262, 14, [0.05, 0.3]).map(({ p, rand: r }) => ({
      position: p.setY(0.04),
      spin: r() * 6,
      scale: new THREE.Vector3(0.24 + r() * 0.12, 0.035, 0.05),
      color: r() > 0.5 ? '#4f8f3a' : '#3a6f2a',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.8, flat: true }), roots);
    const shells = ringSpots(263, 5, [0.35, 0.55]).map(({ p, rand: r }) => ({ position: p.setY(0.03), spin: r() * 6, scale: 0.8 + r() * 0.4, color: '#efe2cc' }));
    kit.scatter(new THREE.ConeGeometry(0.05, 0.07, 6), kit.std('#ffffff', { rough: 0.6 }), shells);
    kit.mesh(new THREE.BoxGeometry(0.34, 0.012, 0.07), kit.std('#5a8f3a', { rough: 0.7 }), [H + 0.18, 0.045, H - 0.2], { rot: [0, 0.8, 0] });
  },

  /*
    The Clock Tower's gear shaft: a deep square well, a ring of brass
    cogs lying round its lip and a few loose gear teeth, with a dark
    mouth (a shader) showing a glint of turning brass far down.
  */
  gearShaft: (kit, look) => {
    lumps(kit, 281, [look.border?.color ?? '#c8a45a', '#9a7a3a', '#6a4a2a'], 3, [0.07, 0.12], 0.07);
    const cogs = ringSpots(282, 8, [0.06, 0.34]).map(({ p, rand: r }) => ({
      position: p.setY(0.035),
      spin: r() * 6,
      scale: new THREE.Vector3(0.08 + r() * 0.05, 0.03, 0.08 + r() * 0.05),
      color: r() > 0.5 ? '#c8a45a' : '#9aa3a8',
    }));
    kit.scatter(new THREE.CylinderGeometry(1, 1, 1, 9), kit.std('#ffffff', { rough: 0.45, metal: 0.4 }), cogs);
    const teeth = ringSpots(283, 10, [0.3, 0.55]).map(({ p, rand: r }) => ({ position: p.setY(0.025), spin: r() * 6, scale: 0.7 + r() * 0.5, color: '#b87333' }));
    kit.scatter(new THREE.BoxGeometry(0.06, 0.03, 0.04), kit.std('#ffffff', { rough: 0.45, metal: 0.4 }), teeth);
  },

  /*
    Crayon Valley's paint spill: a glossy pool of purple paint (a
    shader), splashes of it thrown round the edge in other colours, a
    few crayon stubs and a paintbrush lying beside it.
  */
  paintSpill: (kit, look) => {
    lumps(kit, 301, ['#8a3fb8', '#e87aaa', '#4a8ad8'], 3, [0.05, 0.1], 0.03);
    const dabs = ringSpots(302, 12, [0.05, 0.3]).map(({ p, rand: r }) => ({
      position: p.setY(0.02),
      spin: r() * 6,
      scale: new THREE.Vector3(0.07 + r() * 0.07, 0.015, 0.05 + r() * 0.05),
      color: r() > 0.66 ? '#e87aaa' : r() > 0.33 ? '#4a8ad8' : '#f2d64a',
    }));
    kit.scatter(new THREE.CylinderGeometry(1, 1, 1, 10), kit.std('#ffffff', { rough: 0.3 }), dabs);
    const stubs = ringSpots(303, 4, [0.35, 0.55]).map(({ p, rand: r }) => ({ position: p.setY(0.04), spin: r() * 6, scale: 0.9 + r() * 0.3, color: ['#e0524a', '#58b858', '#f0a030', '#9a62c8'][Math.floor(r() * 4)] }));
    kit.scatter(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 7), kit.std('#ffffff', { rough: 0.6 }), stubs);
    kit.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6), kit.std('#c89a5a', { rough: 0.7 }), [H + 0.45, 0.04, H + 0.1], { rot: [0, 0.8, Math.PI / 2] });
    kit.mesh(new THREE.SphereGeometry(0.045, 8, 6), kit.std('#8a3fb8', { rough: 0.4 }), [H + 0.62, 0.04, H - 0.05], { scale: [1.4, 0.7, 0.9] });
  },

  /*
    The Pumpkin Patch's pit: a swirl of orange pumpkin mush in the soil
    (a shader), a ring of seeds and rinds lying round it, and a stem
    sticking up at one edge.
  */
  mushPit: (kit, look) => {
    lumps(kit, 321, [look.border?.color ?? '#6a4326', '#8a5a34', '#5a3a1e'], 3, [0.07, 0.12], 0.07);
    const seeds = ringSpots(322, 14, [0.05, 0.3]).map(({ p, rand: r }) => ({
      position: p.setY(0.03),
      spin: r() * 6,
      scale: new THREE.Vector3(0.05 + r() * 0.03, 0.012, 0.025),
      color: '#f0e0b8',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.6 }), seeds);
    const rinds = ringSpots(323, 6, [0.32, 0.55]).map(({ p, rand: r }) => ({ position: p.setY(0.03), spin: r() * 6, scale: new THREE.Vector3(0.14 + r() * 0.06, 0.03, 0.06), color: r() > 0.5 ? '#e8872a' : '#c8661e' }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.6 }), rinds);
    kit.mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.12, 6), kit.std('#5a7a3a', { rough: 0.8 }), [H + 0.15, 0.06, H - 0.3]);
  },

  /*
    The Haunted Manor's slime pit: a swirl of glowing green slime in the
    floor (a shader), a ring of grey stones round it, bubbles of slime
    on the stones and a few bones of sugar (white candy sticks) lying
    about.
  */
  slimePit: (kit, look) => {
    lumps(kit, 341, [look.border?.color ?? '#6a5a82', '#8a7aa2', '#4a3a62'], 3, [0.07, 0.12], 0.07);
    const bubbles = ringSpots(342, 10, [0.05, 0.3]).map(({ p, rand: r }) => ({
      position: p.setY(0.04),
      spin: r() * 6,
      scale: 0.7 + r() * 0.8,
      color: r() > 0.5 ? '#8aff6a' : '#5ad04a',
    }));
    kit.scatter(new THREE.SphereGeometry(0.04, 8, 6), kit.std('#ffffff', { rough: 0.2 }), bubbles);
    const sticks = ringSpots(343, 5, [0.34, 0.55]).map(({ p, rand: r }) => ({ position: p.setY(0.03), spin: r() * 6, scale: new THREE.Vector3(0.2 + r() * 0.08, 0.025, 0.035), color: '#f4ecd8' }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.6 }), sticks);
  },

  /*
    The Gold Mine's shaft: a square drop (a shader), a frame of timber
    planks round the lip, a few loose stones and a coil of rope lying
    beside it.
  */
  mineShaft: (kit, look) => {
    lumps(kit, 361, [look.border?.color ?? '#7a5a36', '#5a4026', '#4a3c30'], 3, [0.07, 0.12], 0.07);
    const planks = ringSpots(362, 12, [0.05, 0.3]).map(({ p, rand: r }) => ({
      position: p.setY(0.035),
      spin: r() * 6,
      scale: new THREE.Vector3(0.22 + r() * 0.08, 0.03, 0.06),
      color: r() > 0.5 ? '#7a5a36' : '#5a4026',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.9 }), planks);
    const stones = ringSpots(363, 6, [0.34, 0.55]).map(({ p, rand: r }) => ({ position: p.setY(0.04), spin: r() * 6, scale: 0.8 + r() * 0.6, color: '#6a5848' }));
    kit.scatter(new THREE.DodecahedronGeometry(0.05, 0), kit.std('#ffffff', { rough: 0.9, flat: true }), stones);
    kit.mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 12), kit.std('#c9b078', { rough: 0.9 }), [H + 0.3, 0.03, H - 0.25], { rot: [Math.PI / 2, 0, 0] });
  },

  /*
    Frontier Town's sinkhole: a round dark hole in the dust (a shader),
    cracks running out from its edge, loose stones, and a tuft of dry
    grass on the lip.
  */
  sinkhole: (kit, look) => {
    lumps(kit, 381, [look.border?.color ?? '#a07848', '#c8a868', '#8a6a3e'], 3, [0.06, 0.11], 0.06);
    const cracks = ringSpots(382, 9, [0.05, 0.32]).map(({ p, rand: r }) => ({
      position: p.setY(0.025),
      spin: r() * 6,
      scale: new THREE.Vector3(0.2 + r() * 0.12, 0.01, 0.018),
      color: '#5a3a1e',
    }));
    kit.scatter(new THREE.BoxGeometry(1, 1, 1), kit.std('#ffffff', { rough: 0.95 }), cracks);
    const stones = ringSpots(383, 8, [0.34, 0.55]).map(({ p, rand: r }) => ({ position: p.setY(0.035), spin: r() * 6, scale: 0.7 + r() * 0.7, color: '#a08c6c' }));
    kit.scatter(new THREE.DodecahedronGeometry(0.04, 0), kit.std('#ffffff', { rough: 0.95, flat: true }), stones);
    for (let k = 0; k < 6; k++) kit.mesh(new THREE.BoxGeometry(0.012, 0.1, 0.012), kit.std('#c8b060', { rough: 0.9 }), [H + 0.2 + k * 0.012, 0.05, H - 0.3 + k * 0.01], { rot: [0.2 * (k - 3), 0, 0.2 * (k - 2)] });
  },

  /*
    The Fireside Lodge's cocoa pool: hot chocolate (a shader) in a ring
    of hearth stones, marshmallows bobbing round the rim and a few
    cinnamon sticks lying beside it.
  */
  cocoaPool: (kit, look) => {
    lumps(kit, 391, [look.border?.color ?? '#8a8078', '#6a625a', '#a09890'], 3, [0.07, 0.12], 0.07);
    const mallows = ringSpots(392, 10, [0.05, 0.28]).map(({ p, rand: r }) => ({
      position: p.setY(0.035),
      spin: r() * 6,
      scale: 0.9 + r() * 0.3,
      color: r() > 0.3 ? '#fff4e4' : '#f4c8d0',
    }));
    kit.scatter(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), kit.std('#ffffff', { rough: 1 }), mallows);
    const sticks = ringSpots(393, 3, [0.34, 0.5]).map(({ p, rand: r }) => ({ position: p.setY(0.03), spin: r() * 6, scale: new THREE.Vector3(1, 1, 1), color: '#8a4a2a' }));
    kit.scatter(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 5), kit.std('#ffffff', { rough: 0.9 }), sticks);
  },

  /*
    The Ski Slope's crevasse: a deep blue crack (a shader) with a lip
    of lumpy snow and ice, icicles pointing out of the edge and a few
    little flags stuck in the snow to warn people off.
  */
  iceCrevasse: (kit, look) => {
    lumps(kit, 411, ['#f4f8ff', '#dbe8f6', look.border?.color ?? '#b8d4ee'], 3, [0.07, 0.12], 0.07);
    const icicles = ringSpots(412, 12, [0.05, 0.3]).map(({ p, rand: r }) => ({
      position: p.setY(0.05),
      spin: r() * 6,
      scale: 0.8 + r() * 0.6,
      color: r() > 0.5 ? '#cfeaff' : '#a8d4f4',
    }));
    kit.scatter(new THREE.ConeGeometry(0.025, 0.12, 5), kit.std('#ffffff', { rough: 0.2, flat: true }), icicles);
    const flags = ringSpots(413, 3, [0.36, 0.52]).map(({ p, rand: r }) => ({ position: p.setY(0.08), spin: r() * 6, scale: 1, color: '#f07a2a' }));
    kit.scatter(new THREE.BoxGeometry(0.01, 0.16, 0.01), kit.std('#ffffff', { rough: 0.7 }), flags);
  },
};

export function buildPit(look: PitLook): BuiltHazard {
  const kit = new Kit(false);
  const shaded = SHADER_PITS[look.kind];
  if (shaded) {
    const material = kit.shader(createPitMaterial(shaded.mode, shaded.colors(look), H));
    const plane = new THREE.PlaneGeometry(MOAT.size, MOAT.size);
    plane.rotateX(-Math.PI / 2);
    kit.mesh(plane, material, [0, 0.035, 0], { flags: { surface: true } });
  }
  PITS[look.kind](kit, look);
  return kit.done();
}

/* ──────────────────────────── the springs ─────────────────────────── */

/** How long the pit's gulp lasts, in seconds. */
export const GULP_SECONDS = 0.36;

/**
 * The pit's gulp when it swallows a die: a quick pull inward that springs
 * back past rest and settles. A scale factor for the pit's footprint, 1
 * at rest. Damped so it is a twitch rather than a wobble.
 */
export function gulpScale(t: number): number {
  if (t <= 0 || t >= GULP_SECONDS) return 1;
  return 1 - 0.07 * Math.exp(-7 * t) * Math.sin((t * Math.PI * 2) / 0.22);
}

/** How long the bump's squash lasts, in seconds. */
export const BUMP_SECONDS = 0.3;

/**
 * The bump's squash when a die glances off it: its height, as a factor,
 * dipping a few percent and springing back. The width moves the other
 * way by half as much (see DiceScene) so it reads as squash, not shrink.
 */
export function bumpSquash(t: number): number {
  if (t <= 0 || t >= BUMP_SECONDS) return 1;
  return 1 - 0.06 * Math.exp(-9 * t) * Math.sin((t * Math.PI * 2) / 0.2);
}
