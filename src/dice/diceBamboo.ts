import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import type { ObstaclePlacement } from '../game/obstacles';
import { overMoat, Touchdown } from './groundMarks';
import { rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { LEAF_PICTURE, leafPicture } from './bambooLeaf';

/**
 * The Bamboo dice: a few bamboo leaves spinning off behind them as they
 * roll, a handful kicked up where one lands, and where one comes to
 * rest a ring of leaves that settles on the floor round it, lies there
 * a moment and fades. The level 12 Gold die of the season "Bamboo &
 * Blossom" (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * The shell is the canes (paintBamboo.ts); this is the part that moves.
 * A leaf has a SHAPE, and the soft round dot the particle pool draws is
 * not one, so every leaf here is a small flat cut-out wearing the leaf
 * picture bambooLeaf.ts keeps, the same leaf that lies across the canes
 * on the shell. There is a fixed handful of them, all built once, here,
 * and hidden until wanted; when more are asked for than there are, the
 * oldest is used again.
 *
 * (The plan also gave the landing a soft woody "tok". No die has a
 * sound of its own and an effect may not reach the audio, so the dice
 * are silent: that is David's to decide.)
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the pit a die
 * leaves three leaves floating where it went under and sheds nothing
 * more until it is fished out or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. The face on top is the roll. The
 * ring lies flat on the floor, outside the die; the leaves that settle
 * into it start beside the die, below its top, and so do the ones
 * kicked up where it lands: nothing lower than the top of a die can
 * come between that face and a camera above it. Only a leaf that spun
 * off in the air can be higher, and one of those that would come
 * between the camera and the top of a die lying still is not drawn
 * while it would.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const B = TUNING.bamboo;
const HALF = TUNING.dieSize / 2;
/** No two leaves are quite one size: each is this much smaller or bigger than the tuned length, at most. */
const SIZE_SPREAD = 0.14;
/** From the middle of the biggest leaf to either end of it, in world units. */
const REACH = (B.leafLength / 2) * (1 + SIZE_SPREAD);
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here and held against
 * cameraFit.ts by tests/diceBamboo.test.ts, on every shape of screen.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/**
 * THE FLOOR THE LEAVES KEEP TO: inside the walls of the board, by the
 * length of a leaf, so that none is ever drawn half through a wall. A
 * die as often as not comes to rest within its own width of one.
 */
const ROOM_X = TUNING.tray.innerWidth / 2 - REACH * 1.1;
const ROOM_Z = TUNING.tray.innerDepth / 2 - REACH * 1.1;
/** Where a leaf leaves a die on the floor from: beyond its corners, whichever way it has turned (they reach 0.64). */
const START = HALF * 1.5;
/** How high a leaf lying on the floor is drawn: clear of the floor, and each a hair above the last. */
const FLOOR_Y = 0.02;

/** What a leaf is doing. */
export const LEAF_IDLE = 0;
/** In the air: spun off a rolling die, or kicked up where one landed. */
export const LEAF_FLYING = 1;
/** On its way down into the ring round a die at rest, and then lying in it. */
export const LEAF_RING = 2;
/** Floating where a die went under. */
export const LEAF_AFLOAT = 3;
const IDLE = LEAF_IDLE;
const FLYING = LEAF_FLYING;
const RING = LEAF_RING;
const AFLOAT = LEAF_AFLOAT;

/** One leaf. Every number it needs is here, so nothing is made while the dice roll. */
export interface Leaf {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  mode: number;
  /** The die it came off. */
  die: number;
  age: number;
  life: number;
  /** Seconds it takes to fade at the end of its life. */
  fade: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** How hard it falls, in world units a second each second. */
  fall: number;
  /** Which way it points (about the upright), and how fast that turns. */
  heading: number;
  turn: number;
  /** Its spin about its own length, and its tilt nose-up. */
  roll: number;
  spin: number;
  pitch: number;
  /** The ring: where it started from, where it comes to lie, and how long it takes. */
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  toHeading: number;
  settle: number;
  /** Its own rocking as it comes down, so no two fall alike. */
  rock: number;
}

interface Grove {
  shedDebt: number;
  /** Under the water: nothing shed until it is fished out. */
  sunk: boolean;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export class DiceBamboo implements DieEffect {
  readonly group = new THREE.Group();
  /** Every leaf there will ever be. */
  readonly leaves: Leaf[] = [];
  readonly groves: Grove[] = [];
  private readonly touchdown: Touchdown;
  private readonly leafGeometry: THREE.PlaneGeometry;
  private readonly leafTexture: THREE.DataTexture;
  private readonly leafMaterials: THREE.MeshBasicMaterial[] = [];
  private next = 0;

  constructor(dice: number, private readonly moat: ObstaclePlacement | null) {
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) this.groves.push({ shedDebt: 0, sunk: false });
    /*
      ONE LEAF, lying flat with its tip toward -z and its middle at the
      origin, so it turns and spins about its own middle. It is arched a
      little along its length, as a dry leaf is: lying on the floor it
      touches at its heel and its tip.
    */
    const { half, from, to } = LEAF_PICTURE;
    const L = B.leafLength;
    this.leafGeometry = new THREE.PlaneGeometry(half * 2 * L, (to - from) * L, 1, 4);
    this.leafGeometry.translate(0, ((to + from) / 2 - 0.5) * L, 0);
    this.leafGeometry.rotateX(-Math.PI / 2);
    const at = this.leafGeometry.attributes.position;
    for (let k = 0; k < at.count; k++) {
      const along = at.getZ(k) / (L / 2);
      at.setY(k, 0.07 * L * (1 - Math.min(1, along * along)));
    }
    /*
      The picture is bambooLeaf.ts's, painted once for the whole run of
      the app; the texture here only wraps those bytes, so building this
      effect paints nothing, and disposing of it frees its own.
    */
    this.leafTexture = new THREE.DataTexture(leafPicture(), LEAF_PICTURE.width, LEAF_PICTURE.height);
    this.leafTexture.magFilter = THREE.LinearFilter;
    this.leafTexture.minFilter = THREE.LinearFilter;
    this.leafTexture.colorSpace = THREE.SRGBColorSpace;
    this.leafTexture.needsUpdate = true;
    for (let k = 0; k < B.leaves; k++) {
      // A material each, because each leaf fades on its own clock.
      const material = new THREE.MeshBasicMaterial({
        map: this.leafTexture,
        transparent: true,
        opacity: 0,
        alphaTest: 0.02,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
        // A leaf lying on the floor is a hair above it: pulled toward the
        // camera in depth too, so it never flickers through the stone.
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.leafGeometry, material);
      mesh.rotation.order = 'YXZ';
      mesh.renderOrder = 11;
      mesh.visible = false;
      this.group.add(mesh);
      this.leafMaterials.push(material);
      this.leaves.push({
        mesh, material, mode: IDLE, die: 0, age: 0, life: 0, fade: 0,
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0,
        heading: 0, turn: 0, roll: 0, spin: 0, pitch: 0,
        fromX: 0, fromY: 0, fromZ: 0, toX: 0, toY: 0, toZ: 0, toHeading: 0, settle: 1, rock: 0,
      });
    }
  }

  /** A throw: dry again, and whatever lay round the dice from the last one goes. */
  thrown(): void {
    this.touchdown.reset();
    for (const g of this.groves) {
      g.sunk = false;
      g.shedDebt = 0;
    }
    for (const leaf of this.leaves) if (leaf.mode === RING) this.hurry(leaf);
  }

  /** Into the pit: three leaves float where it went under, and nothing more. */
  sank(i: number, x: number, z: number): void {
    const g = this.groves[i];
    if (!g || g.sunk) return;
    g.sunk = true;
    for (const leaf of this.leaves) if (leaf.mode === RING && leaf.die === i) this.hurry(leaf);
    for (let n = 0; n < B.farewell; n++) {
      const a = (n / B.farewell) * Math.PI * 2 + rand(-0.5, 0.5);
      const d = rand(0.2, 0.45);
      const leaf = this.take(AFLOAT, i);
      leaf.life = rand(0.9, 1.3);
      leaf.x = x + Math.cos(a) * d;
      leaf.y = WATER_Y + 0.02 + n * 0.003;
      leaf.z = z + Math.sin(a) * d;
      leaf.vx = Math.cos(a) * rand(0.12, 0.3);
      leaf.vy = 0;
      leaf.vz = Math.sin(a) * rand(0.12, 0.3);
      leaf.heading = Math.random() * Math.PI * 2;
      leaf.turn = rand(-1.2, 1.2);
    }
  }

  fishedOut(i: number): void {
    const g = this.groves[i];
    if (g) g.sunk = false;
  }

  /** A bamboo die sinks like any other: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, _time: number, dice: readonly DieSample[], _pointScale?: number): void {
    for (let i = 0; i < this.groves.length; i++) {
      const g = this.groves[i];
      const d = dice[i];
      if (!d) continue;
      this.shed(i, g, d, dt);
      const event = this.touchdown.check(i, d);
      if (!event || g.sunk) continue;
      if (event === 'landed') this.kickUp(i, d);
      else this.settleRound(i, d, dice);
    }
    for (const leaf of this.leaves) this.move(leaf, dt, dice);
  }

  /** How many leaves can be seen right now: for the tests. */
  showing(mode?: number): number {
    let n = 0;
    for (const leaf of this.leaves) if (leaf.mode !== IDLE && (mode === undefined || leaf.mode === mode)) n++;
    return n;
  }

  /** A leaf to use: one that is idle, or else the one used longest ago. */
  private take(mode: number, die: number): Leaf {
    let leaf = this.leaves[this.next];
    for (let k = 0; k < this.leaves.length; k++) {
      const at = this.leaves[(this.next + k) % this.leaves.length];
      if (at.mode === IDLE) {
        leaf = at;
        this.next = (this.next + k) % this.leaves.length;
        break;
      }
    }
    this.next = (this.next + 1) % this.leaves.length;
    leaf.mode = mode;
    leaf.die = die;
    leaf.age = 0;
    leaf.life = 1;
    leaf.vx = leaf.vy = leaf.vz = 0;
    leaf.fall = 0;
    leaf.turn = 0;
    leaf.roll = 0;
    leaf.spin = 0;
    leaf.pitch = 0;
    leaf.mesh.renderOrder = mode === FLYING ? 11 : 9;
    // Its own size, and its own green: fresher, yellower or deeper, so a ring is not one leaf eight times.
    leaf.mesh.scale.setScalar(1 + rand(-SIZE_SPREAD, SIZE_SPREAD));
    const yellow = Math.random();
    const deep = rand(0.78, 1);
    leaf.material.color.setRGB(deep, deep * (1 - 0.05 * yellow), deep * (1 - 0.45 * yellow));
    return leaf;
  }

  /** A leaf of a ring is wanted gone: it fades from now, in a quarter of a second. */
  private hurry(leaf: Leaf): void {
    if (leaf.age >= leaf.life - leaf.fade) return;
    leaf.fade = 0.25;
    leaf.life = leaf.age + leaf.fade;
  }

  /**
   * Leaves off a tumbling die: each leaves from BEHIND it, the side it
   * is travelling away from, is left hanging there spinning, and sinks
   * and fades. A die that is slowing sheds fewer.
   *
   * A die down on the floor sheds low: from its trailing flank, below
   * its middle, and thrown no higher than its top.
   */
  private shed(i: number, g: Grove, d: DieSample, dt: number): void {
    if (g.sunk || !d.moving) {
      g.shedDebt = 0;
      return;
    }
    const speed = Math.hypot(d.vx, d.vy, d.vz);
    g.shedDebt += B.shedRate * Math.min(1, speed / B.shedFullSpeed) * dt;
    while (g.shedDebt >= 1) {
      g.shedDebt -= 1;
      const low = d.y - HALF < B.shedSkirt;
      // The way it is going, on the flat; a die falling straight down sheds to any side.
      const flat = Math.hypot(d.vx, d.vz);
      const back = flat > 0.3 ? Math.atan2(-d.vz, -d.vx) + rand(-0.9, 0.9) : Math.random() * Math.PI * 2;
      const out = HALF * rand(1.5, 1.75);
      const leaf = this.take(FLYING, i);
      leaf.life = B.shedSeconds * rand(0.8, 1.15);
      leaf.x = d.x + Math.cos(back) * out;
      leaf.z = d.z + Math.sin(back) * out;
      leaf.y = low ? Math.max(0.12, d.y + rand(-0.3, -0.05)) : d.y + rand(-0.3, 0.3);
      // Carried along a little, pushed out behind, and tossed up.
      leaf.vx = d.vx * 0.22 + Math.cos(back) * rand(0.3, 0.9);
      leaf.vz = d.vz * 0.22 + Math.sin(back) * rand(0.3, 0.9);
      leaf.vy = low ? rand(0.2, 0.7) : d.vy * 0.15 + rand(0.4, 1.3);
      leaf.fall = -3.4;
      leaf.heading = Math.random() * Math.PI * 2;
      leaf.turn = rand(2.5, 5) * (Math.random() < 0.5 ? -1 : 1);
      leaf.roll = Math.random() * Math.PI * 2;
      leaf.spin = rand(9, 15) * (Math.random() < 0.5 ? -1 : 1);
      leaf.pitch = rand(0.2, 0.7);
    }
  }

  /** Where a die lands: a handful of leaves kicked up from round its foot, out and over and down. */
  private kickUp(i: number, d: DieSample): void {
    const first = Math.random() * Math.PI * 2;
    for (let n = 0; n < B.burstCount; n++) {
      const a = first + (n / B.burstCount) * Math.PI * 2 + rand(-0.35, 0.35);
      const leaf = this.take(FLYING, i);
      leaf.life = rand(0.6, 0.8);
      // From beyond the die's corners, whichever way it has turned.
      leaf.x = d.x + Math.cos(a) * START;
      leaf.z = d.z + Math.sin(a) * START;
      leaf.y = rand(0.1, 0.22);
      // Out from the die, and along with it: a die still sliding does not run its own leaves down.
      const push = rand(1.3, 2.3);
      leaf.vx = d.vx * 0.7 + Math.cos(a) * push;
      leaf.vz = d.vz * 0.7 + Math.sin(a) * push;
      // No higher than a die: 0.22 and this much rise is under its top, leaf and all.
      leaf.vy = rand(1.3, 2.0);
      leaf.fall = -6.5;
      // Side on to the die as it leaves, so neither end of it starts inside.
      leaf.heading = Math.PI - a;
      leaf.turn = rand(3, 6) * (Math.random() < 0.5 ? -1 : 1);
      leaf.roll = Math.random() * Math.PI * 2;
      leaf.spin = rand(10, 16) * (Math.random() < 0.5 ? -1 : 1);
      leaf.pitch = rand(0.2, 0.6);
    }
  }

  /**
   * Where a die comes to rest: the ring. Leaves leave its flanks all
   * the way round, swing out and down, rocking, and come to lie flat
   * on the floor in a ring round it, each roughly along the ring and
   * no two alike. They lie there a moment and fade.
   *
   * Each keeps to the floor of the board, in from the walls; none is
   * laid over the pit; and none where the other die is standing.
   */
  private settleRound(i: number, d: DieSample, dice: readonly DieSample[]): void {
    // One ring to a die: if it is knocked and comes to rest again, the old one goes.
    for (const leaf of this.leaves) if (leaf.mode === RING && leaf.die === i) this.hurry(leaf);
    const first = Math.random() * Math.PI * 2;
    const way = Math.random() < 0.5 ? -1 : 1;
    for (let n = 0; n < B.ringCount; n++) {
      const a = first + ((n + rand(-0.3, 0.3)) / B.ringCount) * Math.PI * 2;
      const r = HALF * rand(B.ringNear, B.ringFar);
      const toX = clamp(d.x + Math.cos(a) * r, -ROOM_X, ROOM_X);
      const toZ = clamp(d.z + Math.sin(a) * r, -ROOM_Z, ROOM_Z);
      // Pushed in by a wall it may now be under its own die: then it is left out.
      if (Math.hypot(toX - d.x, toZ - d.z) < HALF * 1.15) continue;
      if (overMoat(this.moat, toX, toZ, REACH)) continue;
      let taken = false;
      for (let j = 0; j < dice.length; j++) {
        if (j !== i && Math.hypot(toX - dice[j].x, toZ - dice[j].z) < HALF * 1.5 + REACH * 0.5) taken = true;
      }
      if (taken) continue;
      const leaf = this.take(RING, i);
      leaf.settle = B.ringSettle * rand(0.75, 1.25);
      leaf.fade = B.ringFade;
      leaf.life = leaf.settle + B.ringHold * rand(0.9, 1.1) + leaf.fade;
      // It leaves the die's flank a little way back round the ring, and swings on round as it comes down.
      const from = a - way * rand(0.5, 0.9);
      leaf.fromX = clamp(d.x + Math.cos(from) * START, -ROOM_X, ROOM_X);
      leaf.fromZ = clamp(d.z + Math.sin(from) * START, -ROOM_Z, ROOM_Z);
      leaf.fromY = rand(0.3, 0.5);
      leaf.toX = toX;
      leaf.toZ = toZ;
      leaf.toY = FLOOR_Y + n * 0.003;
      // Lying along the ring, the way it swung in, give or take.
      leaf.toHeading = Math.PI - a + (way > 0 ? 0 : Math.PI) + rand(-0.6, 0.6);
      leaf.rock = rand(0.7, 1.2) * (Math.random() < 0.5 ? -1 : 1);
      leaf.x = leaf.fromX;
      leaf.y = leaf.fromY;
      leaf.z = leaf.fromZ;
    }
  }

  /** One leaf, one frame on: where it is, how it lies, and how much of it shows. */
  private move(leaf: Leaf, dt: number, dice: readonly DieSample[]): void {
    if (leaf.mode === IDLE) return;
    leaf.age += dt;
    const u = leaf.age / leaf.life;
    if (u >= 1) {
      leaf.mode = IDLE;
      leaf.mesh.visible = false;
      leaf.material.opacity = 0;
      return;
    }
    let opacity = 1;
    let pitch = 0;
    let roll = 0;
    if (leaf.mode === FLYING) {
      const slow = Math.exp(-1.7 * dt);
      leaf.vx *= slow;
      leaf.vz *= slow;
      leaf.vy = leaf.vy * slow + leaf.fall * dt;
      leaf.x = clamp(leaf.x + leaf.vx * dt, -ROOM_X, ROOM_X);
      leaf.z = clamp(leaf.z + leaf.vz * dt, -ROOM_Z, ROOM_Z);
      leaf.y += leaf.vy * dt;
      // Over the pit there is no floor to lie on: it is gone as it reaches the surface.
      if (leaf.y <= WATER_Y + 0.02 && overMoat(this.moat, leaf.x, leaf.z, 0)) {
        leaf.mode = IDLE;
        leaf.mesh.visible = false;
        leaf.material.opacity = 0;
        return;
      }
      // Down on the floor it stops, and lies flat while it fades.
      const landed = leaf.y <= FLOOR_Y + 0.02;
      if (landed) {
        leaf.y = FLOOR_Y + 0.02;
        leaf.vx = leaf.vy = leaf.vz = 0;
        leaf.spin *= Math.exp(-14 * dt);
        leaf.turn *= Math.exp(-8 * dt);
        leaf.roll -= Math.sin(leaf.roll) * Math.min(1, 12 * dt);
        leaf.pitch *= Math.exp(-12 * dt);
      }
      leaf.heading += leaf.turn * dt;
      leaf.roll += leaf.spin * dt;
      pitch = leaf.pitch;
      roll = leaf.roll;
      opacity = Math.min(1, leaf.age / 0.05) * (1 - smoothstep(0.6, 1, u));
    } else if (leaf.mode === RING) {
      const p = Math.min(1, leaf.age / leaf.settle);
      // Out quickly and then slowing; down a little later, the way a leaf sideslips.
      const out = 1 - (1 - p) * (1 - p);
      const down = p * p * (3 - 2 * p);
      leaf.x = leaf.fromX + (leaf.toX - leaf.fromX) * out;
      leaf.z = leaf.fromZ + (leaf.toZ - leaf.fromZ) * out;
      leaf.y = leaf.fromY + (leaf.toY - leaf.fromY) * down;
      const swing = (1 - p) * (1 - p);
      leaf.heading = leaf.toHeading + leaf.rock * 1.1 * swing;
      roll = Math.sin(p * Math.PI * 3) * leaf.rock * 0.9 * (1 - p);
      pitch = 0.5 * swing;
      opacity = Math.min(1, leaf.age / 0.07) * (1 - smoothstep(leaf.life - leaf.fade, leaf.life, leaf.age));
    } else {
      // Afloat: drifting apart, turning slowly, going.
      leaf.x += leaf.vx * dt;
      leaf.z += leaf.vz * dt;
      leaf.heading += leaf.turn * dt;
      opacity = Math.min(1, leaf.age / 0.1) * (1 - smoothstep(0.45, 1, u));
    }
    /*
      NOTHING BETWEEN THE CAMERA AND THE TOP OF A DIE THAT IS DOWN.
      Only something HIGHER than a die's top can come between that face
      and a camera above it, so a leaf whose every part is below it is
      left alone. The camera stands over the near end of the board (+z)
      looking down and away (cameraFit.ts), so the line of sight past a
      higher leaf comes down on the level of the die's top somewhere
      between straight under the leaf and further from the camera, by
      up to LEAN_FORE for each unit of height, and to either side by up
      to LEAN_SIDE. Where the nearest of those places is within a leaf's
      reach of the die, the leaf is not drawn.

      From the moment a die is down on the floor, not only once it has
      stopped: a die is thrown from the camera's end of the board, so
      the leaves it shed on its way in are left hanging between the
      camera and the very place it lands.
    */
    if (leaf.mode === FLYING) {
      const tips = leaf.y + REACH;
      for (let i = 0; i < dice.length; i++) {
        const d = dice[i];
        if (d.moving && d.y - HALF > B.shedSkirt) continue;
        const above = tips - (d.y + HALF);
        if (above <= 0) continue;
        const dz = leaf.z - d.z;
        const across = Math.max(0, Math.abs(leaf.x - d.x) - above * LEAN_SIDE);
        const along = dz > 0 ? Math.max(0, dz - above * LEAN_FORE) : -dz;
        opacity *= smoothstep(0, 0.2, Math.hypot(across, along) - HALF - REACH);
      }
    }
    leaf.material.opacity = opacity;
    leaf.mesh.visible = opacity > 0.01;
    leaf.mesh.position.set(leaf.x, leaf.y, leaf.z);
    leaf.mesh.rotation.set(pitch, leaf.heading, roll);
  }

  dispose(): void {
    this.leafGeometry.dispose();
    this.leafTexture.dispose();
    this.leafMaterials.forEach((m) => m.dispose());
  }
}
