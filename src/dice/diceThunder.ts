import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { thunderLanded, thunderRolling, thunderStruck } from './thunderGlow';

/**
 * The Thunder dice: lightning crackling along their forks while they
 * roll, and at every strike a small bolt that jumps off the die and
 * sparks where it ends; one flash on every fork where a die lands, and
 * a small grey cloud that puffs out round its foot. The level 12 Gold
 * die of the season "Rumble & Rain" (docs/seasons-3-to-8.md), built
 * 11 Dec 2026.
 *
 * The shell is the storm itself (paintThunder.ts) and the lightning is
 * lit on the shell by the GPU (thunderGlow.ts). All this file tells it
 * is that a die is rolling, every frame one is, and the moment one
 * lands. What this file draws is what LEAVES the die: the bolts and
 * their sparks, and the cloud on the floor. A shell that crackles is
 * not enough by itself: on a tumbling die the size of a fingertip
 * nobody saw it, and every other pass die shows something outside its
 * own outline while it rolls.
 *
 * All of it COVERS rather than glows, so it shows on a pale board as
 * well as a dark one: a bolt is white-hot in an electric-blue sheath
 * (white alone is lost on pale flagstones), a spark starts white and
 * turns the same blue, and a billow of the cloud is a dark underside
 * with a pale crown. A bolt is a PICTURE of a bolt on a flat piece
 * and not a string of round sprites, which would not read as one.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the moat the
 * storm blows out: a few puffs drift off across the water and that die
 * calls for no more lightning until it is fished out, or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. Nothing is shed by a die that is
 * only sitting there. A bolt is thrown only by a die that is moving,
 * leaves from its middle outward and downward, so the die itself hides
 * the start of it, and is gone in a seventh of a second; its sparks
 * are born at its far end. The cloud is born low, outside the foot of
 * a die that has just come down, and rolls outward. So nothing can
 * lie over the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.thunder;
const HALF = TUNING.dieSize / 2;
/**
 * Numbers kept for each billow between laying its underside and its
 * crown: which way out from the die (x, z), how big, how far out, how
 * fast outward, how fast up, how long it lasts, how high it starts.
 */
const BILLOW = 8;
/** Billows in the cloud of one landing. */
const BILLOWS = T.puffClumps * T.puffBillows;
/** Bolts a die may have out at once: two forks struck one straight after the other. */
const BOLTS_EACH = 2;

/** The picture of a bolt: texels across, and along from the die to its tip. */
const BOLT_W = 32;
const BOLT_H = 96;
/**
 * The bolt, drawn by hand: its corners from the die (row 0) to its
 * tip, and the one branch it throws on the way. Uneven steps and
 * uneven kinks, as the forks on the shell have; an even zig-zag is a
 * stitch.
 */
const BOLT_MAIN: readonly (readonly [number, number])[] = [[16, 0], [11, 14], [19.5, 25], [12, 43], [21, 53], [14.5, 71], [18.5, 82], [15, 95]];
const BOLT_BRANCH: readonly (readonly [number, number])[] = [[12, 43], [6, 50], [8.5, 58], [5.5, 64]];
/** Its white heart, the white-blue of the plan round it, and the electric blue that sheathes it. */
const BOLT_HOT = [0xf2, 0xf7, 0xff];
const BOLT_LIT = [0xd8, 0xe8, 0xff];
const BOLT_SHEATH = [0x4f, 0x7f, 0xe8];

/** How far a point is from a line of corners. */
function toLine(line: readonly (readonly [number, number])[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const ex = line[i][0] - ax;
    const ey = line[i][1] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
    best = Math.min(best, Math.hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return best;
}

/** The bolt's picture, painted once: thick where it leaves the die, a point at its tip, see-through round it. */
function paintBolt(): THREE.DataTexture {
  const data = new Uint8Array(BOLT_W * BOLT_H * 4);
  const ramp = (from: number, to: number, v: number) => Math.max(0, Math.min(1, (v - from) / (to - from)));
  for (let y = 0; y < BOLT_H; y++) {
    const along = y / (BOLT_H - 1);
    for (let x = 0; x < BOLT_W; x++) {
      // How far outside the edge of the line this texel is (under nought, inside it).
      const main = toLine(BOLT_MAIN, x + 0.5, y + 0.5) - (3 - 1.9 * along);
      const branch = toLine(BOLT_BRANCH, x + 0.5, y + 0.5) - 1;
      const out = Math.min(main, branch);
      const heart = ramp(0.6, -0.5, out);
      // The sheath is SOLID blue for two texels and then thins: a line
      // of blue round the white is what a pale floor shows. Only hard
      // against the heart does it pale toward it.
      const sheath = ramp(5.5, 2, out);
      const paled = ramp(1.4, 0.2, out) * 0.55;
      // Nothing at the sides of the picture, so the piece it is on has no edge to see.
      const inside = ramp(0.5, 3, Math.min(x + 0.5, BOLT_W - x - 0.5));
      // The die end is at the TOP of the piece, which is the last row of a texture.
      const i = ((BOLT_H - 1 - y) * BOLT_W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const lit = BOLT_SHEATH[c] + (BOLT_LIT[c] - BOLT_SHEATH[c]) * paled;
        data[i + c] = Math.round(lit + (BOLT_HOT[c] - lit) * heart);
      }
      data[i + 3] = Math.round(Math.max(heart, sheath * sheath * 0.95) * inside * 255);
    }
  }
  const texture = new THREE.DataTexture(data, BOLT_W, BOLT_H);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export class DiceThunder implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** Under the water: no lightning is called for it until it is fished out. */
  readonly sunk: boolean[] = [];
  /** Has come down since it was thrown: it has had its flash and its cloud, and a bounce brings no more. */
  private readonly landed: boolean[] = [];
  /** A die of this throw has already set the flash off. */
  private flashed = false;
  /** How many strikes had begun when this last looked (thunderGlow.ts counts them). */
  private strikes = thunderStruck();
  private readonly touchdown: Touchdown;
  /** One landing's billows, worked out once and laid twice. Built here so a landing allocates nothing. */
  private readonly billows = new Float32Array(BILLOWS * BILLOW);
  /** The bolts: a few flat pieces sharing one shape and one picture, all built here and shown when wanted. */
  private readonly boltGeometry: THREE.PlaneGeometry;
  private readonly boltTexture: THREE.DataTexture;
  private readonly boltMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly bolts: THREE.Mesh[] = [];
  /** How long each bolt has been out, in seconds (under nought: it is not), and which die threw it. */
  private readonly boltAge: Float32Array;
  private readonly boltDie: Uint8Array;
  private nextBolt = 0;
  /** A bolt's three axes, worked out here so that throwing one allocates nothing. */
  private readonly across = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly facing = new THREE.Vector3();

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) {
      this.sunk.push(false);
      this.landed.push(false);
    }
    // One unit square with the die's end of the bolt at its origin and
    // its tip one unit down: each bolt's own matrix stretches it out.
    this.boltGeometry = new THREE.PlaneGeometry(1, 1);
    this.boltGeometry.translate(0, -0.5, 0);
    this.boltTexture = paintBolt();
    const count = dice * BOLTS_EACH;
    this.boltAge = new Float32Array(count).fill(-1);
    this.boltDie = new Uint8Array(count);
    for (let k = 0; k < count; k++) {
      const material = new THREE.MeshBasicMaterial({
        map: this.boltTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.boltGeometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 11;
      this.group.add(mesh);
      this.boltMaterials.push(material);
      this.bolts.push(mesh);
    }
  }

  /** A throw: every die is out of the water as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
    this.landed.fill(false);
    this.flashed = false;
  }

  /** Into the moat: the storm blows out. A few puffs drift off across the water. */
  sank(i: number, x: number, z: number): void {
    if (i >= this.sunk.length || this.sunk[i]) return;
    this.sunk[i] = true;
    for (let n = 0; n < T.sinkPuffs; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.1, 0.45);
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      const vx = Math.cos(a) * rand(0.15, 0.4);
      const vy = rand(0.05, 0.2);
      const vz = Math.sin(a) * rand(0.15, 0.4);
      const life = rand(0.8, 1.3);
      const size = rand(0.16, 0.26);
      // A small billow of the same cloud: the dark underside, and its pale crown on it.
      this.pool.spawn(Kind.Storm, px, WATER_Y + 0.02, pz, vx, vy, vz, life, size, size * 1.9, 0.1, 1.6);
      this.pool.spawn(
        Kind.StormLit,
        px - size * T.crownLean, WATER_Y + 0.02 + size * 0.2, pz - size * T.crownLean,
        vx, vy, vz,
        life * 0.94, size * 0.94, size * 1.78, 0.1, 1.6,
      );
    }
  }

  fishedOut(i: number): void {
    if (i < this.sunk.length) this.sunk[i] = false;
  }

  /** A Thunder die sinks like any other die: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    // Has a fork been struck since the last frame? The shell lights it;
    // every die that is tumbling throws a bolt on the same beat.
    const strikes = thunderStruck();
    const struck = strikes !== this.strikes;
    this.strikes = strikes;
    for (let i = 0; i < this.sunk.length; i++) {
      const d = dice[i];
      if (!d) continue;
      if (d.moving && !this.sunk[i]) {
        // The lightning is on the shell: say a die is tumbling, and thunderGlow.ts lights it.
        thunderRolling();
        if (struck) this.bolt(i, d);
      }
      // Where it FIRST comes down, once a throw: a bounce is not a second
      // landing, and by the time the die has come to rest the cloud has
      // gone, so nothing stands between a player and the roll. A die
      // that was slid and never left the floor has no landing, so that
      // one has its flash where it stops.
      const event = this.touchdown.check(i, d);
      if (!event || this.sunk[i] || this.landed[i]) continue;
      this.landed[i] = true;
      thunderLanded(!this.flashed);
      this.flashed = true;
      this.puff(d);
    }
    // The bolts that are out go with their die, flicker once, and fade.
    for (let k = 0; k < this.bolts.length; k++) {
      if (this.boltAge[k] < 0) continue;
      this.boltAge[k] += dt;
      const t = this.boltAge[k] / T.boltSeconds;
      const from = dice[this.boltDie[k]];
      if (t >= 1 || !from) {
        this.boltAge[k] = -1;
        this.bolts[k].visible = false;
        continue;
      }
      this.boltMaterials[k].opacity = t < 0.3 ? 1 : t < 0.45 ? 0.45 : t < 0.65 ? 0.95 : ((1 - t) / 0.35) * 0.95;
      this.bolts[k].matrix.setPosition(from.x, from.y, from.z);
      this.bolts[k].matrixWorldNeedsUpdate = true;
    }
    this.pool.update(dt, time);
  }

  /**
   * A strike throws one bolt off the die: out of its middle, away to
   * one side and down toward the floor, with a few sparks where it
   * ends. The piece it is painted on lies flat across the way it
   * runs, so the camera, which looks down on the board, sees it face
   * on; and it starts inside the die, which hides the start of it, so
   * the bolt comes OUT of the die wherever the die is turned.
   */
  private bolt(i: number, d: DieSample): void {
    const k = this.nextBolt;
    this.nextBolt = (k + 1) % this.bolts.length;
    const a = Math.random() * Math.PI * 2;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    const run = T.boltLength * rand(0.72, 1);
    // Down toward the floor as it goes, and never through it.
    const drop = Math.max(0, Math.min(d.y - 0.05, run * T.boltDip * rand(0.5, 1.5)));
    // One way round or the other, so two bolts are not one picture twice.
    const wide = T.boltWidth * (run / T.boltLength) * (Math.random() < 0.5 ? -1 : 1);
    this.across.set(-uz * wide, 0, ux * wide);
    this.along.set(-ux * run, drop, -uz * run);
    this.facing.crossVectors(this.across, this.along).normalize();
    const mesh = this.bolts[k];
    mesh.matrix.makeBasis(this.across, this.along, this.facing).setPosition(d.x, d.y, d.z);
    mesh.matrixWorldNeedsUpdate = true;
    mesh.visible = true;
    this.boltMaterials[k].opacity = 1;
    this.boltAge[k] = 0;
    this.boltDie[k] = i;
    // Scattered round the tip, not all on it: four sparks on one spot
    // are a white bead on the end of a pin.
    for (let n = 0; n < T.sparks; n++) {
      const size = T.sparkSize * rand(0.5, 1);
      this.pool.spawn(
        Kind.Crackle,
        d.x + ux * run + rand(-0.09, 0.09), d.y - drop + rand(0, 0.08), d.z + uz * run + rand(-0.09, 0.09),
        ux * rand(0.3, 1.8) + rand(-1.1, 1.1), rand(0.3, 1.7), uz * rand(0.3, 1.8) + rand(-1.1, 1.1),
        rand(0.18, 0.34), size, size * 0.3, -4, 2.5,
      );
    }
  }

  /**
   * The grey cloud: a few small puffs squeezed out from under the die,
   * rolling outward along the floor and thinning. A puff is one big
   * billow with smaller ones at its shoulders, and a billow is two
   * sprites that travel together, a dark underside and a pale crown
   * riding on it, a little toward the light. ALL the undersides are
   * laid first and all the crowns over them, so the crowns of a puff
   * run together into one pale cloud with a scalloped edge and the
   * dark shows round it and under it: laid billow by billow, each dark
   * underside cuts across the crown before it and the cloud falls
   * apart into a heap of balls (it was tried). The dark shows on a
   * pale floor and the pale on a dark one, so the cloud is seen on
   * both. Puffs, with floor between them, and not a ring: sixteen
   * billows spaced round the die were a ring of beads. It keeps low:
   * the colours on the sides of the die are not the roll, but nobody
   * should have to look through a cloud at them.
   */
  private puff(d: DieSample): void {
    const b = this.billows;
    let a = Math.random() * Math.PI * 2;
    for (let c = 0; c < T.puffClumps; c++) {
      a += ((Math.PI * 2) / T.puffClumps) * rand(0.8, 1.2);
      const speed = rand(0.4, 0.62);
      for (let n = 0; n < T.puffBillows; n++) {
        // The first is the body of the puff; the rest sit at its
        // shoulders, to one side and the other, smaller as they go.
        const step = Math.ceil(n / 2);
        const at = a + (n === 0 ? 0 : (n % 2 ? 1 : -1) * step * rand(0.24, 0.34));
        const size = T.puffSize * (n === 0 ? rand(0.86, 1) : rand(0.5, 0.7) / (1 + (step - 1) * 0.3));
        const k = (c * T.puffBillows + n) * BILLOW;
        b[k] = Math.cos(at);
        b[k + 1] = Math.sin(at);
        b[k + 2] = size;
        b[k + 3] = HALF * rand(1.2, 1.3) + size * 0.2;
        b[k + 4] = speed * (n === 0 ? 1 : rand(0.6, 0.85));
        b[k + 5] = rand(0.04, 0.12);
        b[k + 6] = rand(0.75, 1.05);
        b[k + 7] = rand(0.05, 0.09);
      }
    }
    for (let layer = 0; layer < 2; layer++) {
      for (let n = 0; n < BILLOWS; n++) {
        const k = n * BILLOW;
        const size = b[k + 2];
        const x = d.x + b[k] * b[k + 3];
        const z = d.z + b[k + 1] * b[k + 3];
        const vx = b[k] * b[k + 4];
        const vz = b[k + 1] * b[k + 4];
        if (layer === 0) {
          this.pool.spawn(Kind.Storm, x, b[k + 7], z, vx, b[k + 5], vz, b[k + 6], size, size * 1.4, 0.06, 2.4);
        } else {
          this.pool.spawn(
            Kind.StormLit,
            x - size * T.crownLean, b[k + 7] + size * 0.2, z - size * T.crownLean,
            vx, b[k + 5], vz,
            b[k + 6] * 0.94, size * 0.94, size * 1.32, 0.06, 2.4,
          );
        }
      }
    }
  }

  dispose(): void {
    this.pool.dispose();
    this.boltGeometry.dispose();
    this.boltTexture.dispose();
    this.boltMaterials.forEach((m) => m.dispose());
  }
}
