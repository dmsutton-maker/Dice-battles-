import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import type { ObstaclePlacement } from '../game/obstacles';
import { overMoat, Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The Raindrop dice: a fine spray of drops flicked off them as they
 * roll, and where one lands a ring of ripples spreads out on the floor
 * round it, a crown of small drops is thrown out low (no glint on
 * those: they are beside the stickers), and two big
 * drops bounce up and come down again. The free-row die of the season
 * "Rumble & Rain" (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * The shell is a rain-streaked window pane with beads of water on it
 * (paintRaindrop.ts); this is the part that moves. A drop is a speck,
 * so it comes from the particle pool: a blue body with a white glint on
 * it, two particles that fly together. A ripple is a ring lying flat on
 * the floor, so it is a few flat squares painted once with a ring on
 * them and spread and faded in turn, the way the Sun's pool of light and
 * the scorch marks are: never a light, which would recompile the board.
 * A drop is mostly COVERING and the ring has a dark line beside its
 * light one, because white on a pale flagstone floor is not there at all.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. Over the pit a
 * die throws up a few drops on the way under and sheds nothing more
 * until it is fished out or thrown again, and no ring is laid on the pit.
 *
 * NEVER OVER THE TOP FACE AT REST. Spray comes only off a tumbling die,
 * less and less as it slows, and a die within a die's width of the floor
 * sheds only from round its flanks, below its middle; whatever is still
 * overhead when a die stops is gone within a few frames, before the roll
 * is read (clearOver). The crown and the big drops are born outside the
 * die's outline, lean outward, and never climb as high as its top.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.raindrop;
const HALF = TUNING.dieSize / 2;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceButterfly.ts, and held against it by tests/diceRaindrop.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** Spray keeps this far from the middle of the top of a die at rest: the face, and the width of a drop. */
const SPRAY_BERTH = HALF * 1.25;
/** A drop is spent when it comes down to this height. */
const FLOOR = 0.03;
/** A ripple lies this high, just clear of the floor. */
const RIPPLE_Y = 0.024;

interface Wet {
  sprayDebt: number;
  /** Under the water: no spray until fished out. */
  sunk: boolean;
}

/** One ring of ripples on the floor: waiting, then spreading and fading. */
interface Ring {
  on: boolean;
  wait: number;
  age: number;
  x: number;
  z: number;
  r0: number;
  r1: number;
  life: number;
}

/** A big drop that is to leave the floor at (x, z) when its wait is over. */
interface Hop {
  on: boolean;
  wait: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  size: number;
  /** How many more times it bounces after this hop. */
  bounces: number;
}

/**
 * A ring of ripple as one painted square: a bright line on the inside
 * and a dark one beside it, so that one of them shows whatever the floor
 * is (white alone is lost on pale flagstones, dark alone on a dark
 * garden). `r` is 0 in the middle and 1 at the edge of the square.
 */
export function rippleAt(r: number): { rgb: [number, number, number]; a: number } {
  const light = Math.exp(-(((r - 0.7) / 0.05) ** 2));
  const dark = Math.exp(-(((r - 0.8) / 0.06) ** 2));
  const edge = r > 0.94 ? Math.max(0, (1 - r) / 0.06) : 1;
  const aLight = light * 0.95 * edge;
  const aDark = dark * 0.85 * edge;
  const a = 1 - (1 - aLight) * (1 - aDark);
  const w = aLight + aDark || 1;
  return {
    rgb: [(0.92 * aLight + 0.09 * aDark) / w, (0.985 * aLight + 0.33 * aDark) / w, (1 * aLight + 0.52 * aDark) / w],
    a,
  };
}

function paintRipple(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const { rgb, a } = rippleAt(r);
      const i = (y * size + x) * 4;
      data[i] = Math.round(rgb[0] * 255);
      data[i + 1] = Math.round(rgb[1] * 255);
      data[i + 2] = Math.round(rgb[2] * 255);
      data[i + 3] = Math.round(a * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Seconds for a drop thrown up at `vy` from height `y` to come back down to the floor. */
function flight(vy: number, y: number): number {
  return (vy + Math.sqrt(vy * vy + 2 * T.gravity * Math.max(0, y - FLOOR))) / T.gravity;
}

export class DiceRaindrop implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  readonly wets: Wet[] = [];
  readonly rings: Ring[] = [];
  readonly hops: Hop[] = [];
  private readonly touchdown: Touchdown;
  private readonly ringMeshes: THREE.Mesh[] = [];
  private readonly ringMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly ringGeometry: THREE.PlaneGeometry;
  private readonly ringTexture: THREE.DataTexture;
  private nextRing = 0;
  private nextHop = 0;
  private readonly spot = new THREE.Vector3();

  constructor(dice: number, private readonly moat: ObstaclePlacement | null = null) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    this.ringGeometry = new THREE.PlaneGeometry(1, 1);
    this.ringTexture = paintRipple();
    for (let i = 0; i < T.rings; i++) {
      const material = new THREE.MeshBasicMaterial({
        map: this.ringTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
        // The floor is a flat plane at nearly the same height: pull the
        // ring toward the camera in depth rather than in space, so it
        // never flickers through the stone.
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.ringGeometry, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = RIPPLE_Y;
      mesh.renderOrder = 9;
      mesh.visible = false;
      this.group.add(mesh);
      this.ringMeshes.push(mesh);
      this.ringMaterials.push(material);
      this.rings.push({ on: false, wait: 0, age: 0, x: 0, z: 0, r0: 0, r1: 0, life: 1 });
    }
    for (let i = 0; i < dice * T.hops * 2 + 2; i++) {
      this.hops.push({ on: false, wait: 0, x: 0, z: 0, vx: 0, vz: 0, vy: 0, size: 0, bounces: 0 });
    }
    for (let i = 0; i < dice; i++) this.wets.push({ sprayDebt: 0, sunk: false });
  }

  /** A throw: every die is wet again as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    for (const w of this.wets) w.sunk = false;
  }

  /** Into the pit: a few drops thrown up, and no more spray until fished out. */
  sank(i: number, x: number, z: number): void {
    const w = this.wets[i];
    if (!w || w.sunk) return;
    w.sunk = true;
    for (let n = 0; n < T.farewell; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.05, 0.3);
      const vy = rand(1.1, 2.1);
      this.drop(
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.1, 0.45), vy, Math.sin(a) * rand(0.1, 0.45),
        flight(vy, WATER_Y + 0.02), rand(0.11, 0.16),
      );
    }
  }

  fishedOut(i: number): void {
    const w = this.wets[i];
    if (w) w.sunk = false;
  }

  /** A raindrop die sinks like any other: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.wets.length; i++) {
      const w = this.wets[i];
      const d = dice[i];
      if (!d) continue;
      this.spray(w, d, dt);
      // Whatever spray is between the camera and the top of a die that has stopped is gone before the roll is read.
      if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, SPRAY_BERTH, LEAN_FORE, LEAN_SIDE, T.sprayClear);
      this.landing(i, w, d);
    }
    this.bounce(dt);
    this.spread(dt);
    this.pool.update(dt, time);
  }

  /**
   * A drop with no glint on it: the body alone. The crown is thrown out
   * round the foot of a die, right beside its color stickers, and a ring
   * of white specks there for half a second is in the way of reading them.
   */
  private dull(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number): void {
    if (life < 0.05) return;
    this.pool.spawn(Kind.Rain, x, y, z, vx, vy, vz, life, size, size * 0.8, -T.gravity, 0);
  }

  /** One drop of water: a blue body and the glint on it, flying together. `life` is how long it flies. */
  private drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number): void {
    if (life < 0.05) return;
    this.dull(x, y, z, vx, vy, vz, life, size);
    this.pool.spawn(Kind.RainGlint, x - size * 0.16, y + size * 0.2, z - size * 0.1, vx, vy, vz, life, size * 0.46, size * 0.3, -T.gravity, 0);
  }

  /**
   * Spray off a tumbling die: born on the shell and flicked out from it,
   * a share of the die's own motion carried along, so it wears a fine
   * mist of drops and trails one. A die that is slowing sheds less and
   * less. Down on the floor it sheds only from round its flanks, below
   * its middle, so none of it is ever as high as the top of the die.
   */
  private spray(w: Wet, d: DieSample, dt: number): void {
    if (w.sunk || !d.moving) {
      w.sprayDebt = 0;
      return;
    }
    const share = Math.min(1, Math.hypot(d.vx, d.vy, d.vz) / T.sprayFullSpeed);
    w.sprayDebt += T.sprayRate * share * dt;
    const low = d.y - HALF < T.sprayLow;
    while (w.sprayDebt >= 1) {
      w.sprayDebt -= 1;
      // A point on the shell, on one of the six sides, in the die's frame.
      const p = this.spot;
      p.set(rand(-1, 1) * HALF, rand(-1, 1) * HALF, rand(-1, 1) * HALF);
      p.setComponent(Math.floor(Math.random() * 3), (Math.random() < 0.5 ? -1 : 1) * HALF * 1.1);
      p.applyQuaternion(d.quaternion);
      if (low) {
        // Below the die's middle, and out at its flank.
        if (p.y > 0) p.y = -p.y;
        const out = Math.hypot(p.x, p.z);
        if (out < HALF) {
          const a = out > 0.01 ? Math.atan2(p.z, p.x) : Math.random() * Math.PI * 2;
          p.x = Math.cos(a) * HALF * 1.1;
          p.z = Math.sin(a) * HALF * 1.1;
        }
      }
      const len = p.length() || 1;
      const kick = T.sprayKick * rand(0.6, 1.4);
      const vy = d.vy * 0.3 + (p.y / len) * kick + (low ? rand(0, 0.3) : rand(0, 0.7));
      const y = Math.max(0.06, p.y + d.y);
      this.drop(
        p.x + d.x, y, p.z + d.z,
        d.vx * 0.5 + (p.x / len) * kick + rand(-0.25, 0.25), vy, d.vz * 0.5 + (p.z / len) * kick + rand(-0.25, 0.25),
        Math.min(rand(0.7, 1.2) * T.sprayLife, flight(vy, y)), rand(0.16, 0.24),
      );
    }
  }

  /** Where a die lands: ripples spread, a crown of drops is thrown out low, and two big drops bounce up. */
  private landing(i: number, w: Wet, d: DieSample): void {
    const event = this.touchdown.check(i, d);
    if (!event || w.sunk || overMoat(this.moat, d.x, d.z)) return;
    const strength = event === 'landed' ? 1 : 0.5;
    const rings = event === 'landed' ? T.ripples : 1;
    for (let k = 0; k < rings; k++) this.ripple(d.x, d.z, HALF * 1.15, T.rippleReach, T.rippleSeconds, k * T.rippleBeat);
    const crown = Math.round(T.crown * strength);
    for (let n = 0; n < crown; n++) {
      const a = (n / crown) * Math.PI * 2 + rand(-0.2, 0.2);
      const reach = HALF * rand(1.15, 1.3);
      const vy = rand(0.7, 1.3) * strength;
      const y = rand(0.05, 0.16);
      this.dull(
        d.x + Math.cos(a) * reach, y, d.z + Math.sin(a) * reach,
        Math.cos(a) * rand(0.7, 1.6), vy, Math.sin(a) * rand(0.7, 1.6),
        Math.min(0.6, flight(vy, y)), rand(0.1, 0.15),
      );
    }
    if (event !== 'landed') return;
    // Two big drops, off opposite sides of the die, each a beat apart.
    const a0 = Math.random() * Math.PI * 2;
    for (let k = 0; k < T.hops; k++) {
      const a = a0 + k * Math.PI + rand(-0.7, 0.7);
      const reach = HALF * 1.3;
      const out = rand(0.5, 0.9);
      this.queueHop(
        0.06 + 0.08 * k,
        d.x + Math.cos(a) * reach, d.z + Math.sin(a) * reach,
        Math.cos(a) * out, Math.sin(a) * out, T.hopSpeed * rand(0.9, 1.15), T.hopSize, 1,
      );
    }
  }

  private ripple(x: number, z: number, r0: number, r1: number, life: number, wait: number): void {
    const slot = this.nextRing;
    const ring = this.rings[slot];
    this.nextRing = (this.nextRing + 1) % this.rings.length;
    ring.on = true;
    ring.wait = wait;
    ring.age = 0;
    ring.x = x;
    ring.z = z;
    ring.r0 = r0;
    ring.r1 = r1;
    ring.life = life;
    this.ringMeshes[slot].visible = false;
  }

  private queueHop(wait: number, x: number, z: number, vx: number, vz: number, vy: number, size: number, bounces: number): void {
    const hop = this.hops[this.nextHop];
    this.nextHop = (this.nextHop + 1) % this.hops.length;
    hop.on = true;
    hop.wait = wait;
    hop.x = x;
    hop.z = z;
    hop.vx = vx;
    hop.vz = vz;
    hop.vy = vy;
    hop.size = size;
    hop.bounces = bounces;
  }

  /** The big drops: up off the floor, down again, and a small ring and a smaller hop where one comes down. */
  private bounce(dt: number): void {
    for (const h of this.hops) {
      if (!h.on) continue;
      h.wait -= dt;
      if (h.wait > 0) continue;
      h.on = false;
      const t = flight(h.vy, FLOOR + 0.03);
      this.drop(h.x, FLOOR + 0.03, h.z, h.vx, h.vy, h.vz, t, h.size);
      // Where it comes down.
      const x = h.x + h.vx * t;
      const z = h.z + h.vz * t;
      if (overMoat(this.moat, x, z, 0.1)) continue;
      this.ripple(x, z, 0.06, 0.34, 0.5, t);
      if (h.bounces > 0) this.queueHop(t, x, z, h.vx * 0.7, h.vz * 0.7, h.vy * 0.5, h.size * 0.72, h.bounces - 1);
    }
  }

  /** The rings: wait, then spread quickly and slow down, fading as they go. */
  private spread(dt: number): void {
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      if (!ring.on) continue;
      const mesh = this.ringMeshes[i];
      if (ring.wait > 0) {
        ring.wait -= dt;
        if (ring.wait > 0) continue;
        ring.age = Math.max(0, -ring.wait);
      } else {
        ring.age += dt;
      }
      const e = ring.age / ring.life;
      if (e >= 1) {
        ring.on = false;
        mesh.visible = false;
        continue;
      }
      // Ease out: it leaps away from the die and slows as it spreads.
      const radius = ring.r0 + (ring.r1 - ring.r0) * (1 - (1 - e) * (1 - e));
      // The painted ring is at 0.75 of the square's half width.
      const side = (radius / 0.75) * 2;
      mesh.position.set(ring.x, RIPPLE_Y, ring.z);
      mesh.scale.set(side, side, 1);
      mesh.visible = true;
      this.ringMaterials[i].opacity = Math.min(1, ring.age / 0.05) * Math.pow(1 - e, 1.1);
    }
  }

  dispose(): void {
    this.pool.dispose();
    this.ringGeometry.dispose();
    this.ringTexture.dispose();
    this.ringMaterials.forEach((m) => m.dispose());
  }
}
