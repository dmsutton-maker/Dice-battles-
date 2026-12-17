import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { knightFlashed, knightLanded, knightRolling } from './knightGlow';

/**
 * The Knight dice: polished steel that catches the light in flashes
 * while they roll, each flash with a glint that stands off the die for
 * a moment; where a die lands, a small spark of gold struck off the
 * floor at its foot, and a shine that runs once round its gold belt.
 * The level 12 Gold die of the season "Shield & Scale"
 * (docs/seasons-3-to-8.md), built 13 Dec 2026.
 *
 * The shell is the armor itself (paintKnight.ts) and the light on it
 * is lit on the shell by the GPU (knightGlow.ts). All this file tells
 * it is that a die is rolling, every frame one is, and the moment one
 * lands. What this file draws is what shows OUTSIDE the die: the
 * glints and the spark. A shell that flashes is not enough by itself:
 * on a tumbling die the size of a fingertip nobody would see it, and
 * every other pass die shows something outside its own outline while
 * it rolls.
 *
 * A glint is a PICTURE of a glint, a four-pointed star on a flat
 * piece, and not a round sprite, which is a dot and reads as nothing.
 * It COVERS rather than glows, so it shows on a pale board as well as
 * a dark one: the steel glint is a white heart in a steel-blue sheath
 * (white alone is lost on pale flagstones), and the gold spark a pale
 * gold heart in dark antique gold, well short of the Yellow face. The
 * flecks thrown off with the spark are the same gold.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the moat a few
 * flecks of gold drift off across the water and that die calls for no
 * more light until it is fished out, or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. Nothing is shed by a die that is
 * only sitting there. A glint is stood only off a die that is moving
 * and is put out the moment that die stops, whatever is left of it.
 * The spark and its flecks are born low, at one spot outside the foot
 * of a die that has just come down, and fly outward. So nothing can
 * lie over the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.knight;
const HALF = TUNING.dieSize / 2;
/** Steel glints a die may have out at once: two flashes one straight after the other. */
const GLINTS_EACH = 2;
/** The pieces a die owns: its steel glints, and one gold spark after them. */
const EACH = GLINTS_EACH + 1;

/** The picture of a glint: texels across. */
const STAR = 48;
/** The steel glint: a white heart, and the steel-blue that sheathes it. */
const STEEL_HEART = [0xf7, 0xfa, 0xfc];
const STEEL_SHEATH = [0x6f, 0x8f, 0xc4];
/** The gold spark: pale gold, in the antique gold of the belt. */
const GOLD_HEART = [0xf4, 0xe3, 0xae];
const GOLD_SHEATH = [0x8a, 0x6a, 0x26];

/**
 * A four-pointed star, painted once: two long thin rays crossed, two
 * short ones between them, a round heart where they meet, and a sheath
 * of color round all of it so it has an edge on a pale floor.
 * See-through everywhere else, and at the sides of the piece, so the
 * piece itself has no edge to see.
 */
function paintStar(heart: readonly number[], sheath: readonly number[]): THREE.DataTexture {
  const data = new Uint8Array(STAR * STAR * 4);
  const ramp = (from: number, to: number, v: number) => Math.max(0, Math.min(1, (v - from) / (to - from)));
  /** How much of a ray along x a point is on: thick at the heart, a point at its end. */
  const ray = (along: number, across: number, reach: number, thick: number) => {
    const a = Math.abs(along) / reach;
    if (a >= 1) return 0;
    // Never thinner than a texel and a half of the picture, or the ray
    // breaks into dots; it fades toward its end instead.
    return ramp(1, 0, Math.abs(across) / (thick * (1 - a) * (1 - a) + 0.05)) * Math.sqrt(1 - a);
  };
  for (let y = 0; y < STAR; y++) {
    for (let x = 0; x < STAR; x++) {
      const px = ((x + 0.5) / STAR) * 2 - 1;
      const py = ((y + 0.5) / STAR) * 2 - 1;
      const dx = (px + py) * Math.SQRT1_2;
      const dy = (px - py) * Math.SQRT1_2;
      const shape = (grow: number) =>
        Math.max(
          ray(px, py, 0.96, 0.085 * grow),
          ray(py, px, 0.96, 0.085 * grow),
          ray(dx, dy, 0.46, 0.06 * grow),
          ray(dy, dx, 0.46, 0.06 * grow),
          ramp(0.2 * grow, 0.07 * grow, Math.hypot(px, py)),
        );
      const core = shape(1);
      const round = shape(2.3);
      const i = (y * STAR + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(sheath[c] + (heart[c] - sheath[c]) * ramp(0.25, 0.7, core));
      data[i + 3] = Math.round(Math.max(core, round * 0.9) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, STAR, STAR);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export class DiceKnight implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** Under the water: no light is called for it until it is fished out. */
  readonly sunk: boolean[] = [];
  /** Has come down since it was thrown: it has had its spark and its shine, and a bounce brings no more. */
  private readonly landed: boolean[] = [];
  /** A die of this throw has already set the shine off. */
  private shone = false;
  /** How many flashes had begun when this last looked (knightGlow.ts counts them). */
  private flashes = knightFlashed();
  private readonly touchdown: Touchdown;
  /** The glints: a few flat pieces sharing one shape and two pictures, all built here and shown when wanted. */
  private readonly starGeometry: THREE.PlaneGeometry;
  private readonly steelTexture: THREE.DataTexture;
  private readonly goldTexture: THREE.DataTexture;
  private readonly starMaterials: THREE.MeshBasicMaterial[] = [];
  readonly stars: THREE.Mesh[] = [];
  /** How long each piece has been out, in seconds (under nought: it is not), and where it stands from its die. */
  private readonly starAge: Float32Array;
  private readonly starOff: Float32Array;
  private readonly starTurn: Float32Array;
  private readonly nextGlint: Uint8Array;

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) {
      this.sunk.push(false);
      this.landed.push(false);
    }
    // One unit square lying flat: the camera looks down on the board,
    // so a piece that lies flat is seen face on.
    this.starGeometry = new THREE.PlaneGeometry(1, 1);
    this.starGeometry.rotateX(-Math.PI / 2);
    this.steelTexture = paintStar(STEEL_HEART, STEEL_SHEATH);
    this.goldTexture = paintStar(GOLD_HEART, GOLD_SHEATH);
    const count = dice * EACH;
    this.starAge = new Float32Array(count).fill(-1);
    this.starOff = new Float32Array(count * 3);
    this.starTurn = new Float32Array(count);
    this.nextGlint = new Uint8Array(dice);
    for (let k = 0; k < count; k++) {
      const material = new THREE.MeshBasicMaterial({
        map: k % EACH === GLINTS_EACH ? this.goldTexture : this.steelTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.starGeometry, material);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 11;
      this.group.add(mesh);
      this.starMaterials.push(material);
      this.stars.push(mesh);
    }
  }

  /** A throw: every die is out of the water as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
    this.landed.fill(false);
    this.shone = false;
  }

  /** Into the moat: a few flecks of gold drift off across the water. */
  sank(i: number, x: number, z: number): void {
    if (i >= this.sunk.length || this.sunk[i]) return;
    this.sunk[i] = true;
    for (let k = 0; k < EACH; k++) this.put(i * EACH + k);
    for (let n = 0; n < T.sinkFlecks; n++) {
      const a = Math.random() * Math.PI * 2;
      // A ring round where the die went in, not on top of it: under
      // half a die from the middle a fleck is hidden by the die itself
      // for as long as any of it is still above the water.
      const r = rand(0.4, 0.8);
      // Bigger than a fleck off the floor and slower to go: these lie on
      // the water and drift, and at the old size nobody saw them.
      const size = T.fleckSize * rand(1.5, 2.1);
      this.pool.spawn(
        Kind.GoldFleck,
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.1, 0.35), rand(0.05, 0.2), Math.sin(a) * rand(0.1, 0.35),
        rand(0.9, 1.4), size, size * 0.6, 0.1, 1.5,
      );
    }
  }

  fishedOut(i: number): void {
    if (i < this.sunk.length) this.sunk[i] = false;
  }

  /** A Knight die sinks like any other die: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    // Has the steel caught the light since the last frame? The shell
    // shows the streak; every die that is tumbling stands a glint off
    // itself on the same beat.
    const flashes = knightFlashed();
    const flashed = flashes !== this.flashes;
    this.flashes = flashes;
    for (let i = 0; i < this.sunk.length; i++) {
      const d = dice[i];
      if (!d) continue;
      if (d.moving && !this.sunk[i]) {
        // The light is on the shell: say a die is tumbling, and knightGlow.ts lights it.
        knightRolling();
        if (flashed) this.glint(i);
      } else {
        // A die that has stopped keeps no glint: nothing stands over the roll.
        for (let k = 0; k < GLINTS_EACH; k++) this.put(i * EACH + k);
      }
      // Where it FIRST comes down, once a throw: a bounce is not a
      // second landing. A die that was slid and never left the floor
      // has no landing, so that one has its spark where it stops.
      const event = this.touchdown.check(i, d);
      if (!event || this.sunk[i] || this.landed[i]) continue;
      this.landed[i] = true;
      knightLanded(!this.shone);
      this.shone = true;
      this.spark(i, d);
    }
    // The pieces that are out: a glint goes with its die, a spark stays
    // where it was struck; each swells, turns a little, and is gone.
    for (let k = 0; k < this.stars.length; k++) {
      if (this.starAge[k] < 0) continue;
      const gold = k % EACH === GLINTS_EACH;
      this.starAge[k] += dt;
      const t = this.starAge[k] / (gold ? T.sparkSeconds : T.glintSeconds);
      const from = dice[Math.floor(k / EACH)];
      if (t >= 1 || !from) {
        this.put(k);
        continue;
      }
      const mesh = this.stars[k];
      // Up fast, held, and away: a flash and not a fade.
      const swell = t < 0.25 ? 0.35 + (t / 0.25) * 0.65 : 1 - Math.max(0, t - 0.55) * 1.1;
      const size = (gold ? T.sparkSize : T.glintSize) * swell;
      mesh.scale.set(size, 1, size);
      mesh.rotation.y = this.starTurn[k] + t * 0.7;
      this.starMaterials[k].opacity = t < 0.12 ? t / 0.12 : t < 0.6 ? 1 : (1 - t) / 0.4;
      const o = k * 3;
      if (gold) mesh.position.set(this.starOff[o], this.starOff[o + 1], this.starOff[o + 2]);
      else mesh.position.set(from.x + this.starOff[o], from.y + this.starOff[o + 1], from.z + this.starOff[o + 2]);
    }
    this.pool.update(dt, time);
  }

  /** Put a piece away. */
  private put(k: number): void {
    if (this.starAge[k] < 0) return;
    this.starAge[k] = -1;
    this.stars[k].visible = false;
    this.starMaterials[k].opacity = 0;
  }

  /**
   * The steel catches the light: a glint stands off the die for a
   * moment, at one of its shoulders and a little above it. Its white
   * heart is kept out past the die's corner (a corner is 1.41 halves
   * from the middle, seen from above), so only a thin ray ever crosses
   * a face: at 1.15 halves the heart sat on a sticker and whitened the
   * color under it (13 Dec 2026, the review's roll picture).
   */
  private glint(i: number): void {
    const k = i * EACH + this.nextGlint[i];
    this.nextGlint[i] = (this.nextGlint[i] + 1) % GLINTS_EACH;
    const a = Math.random() * Math.PI * 2;
    const out = HALF * rand(1.42, 1.6);
    const o = k * 3;
    this.starOff[o] = Math.cos(a) * out;
    this.starOff[o + 1] = HALF * rand(0.9, 1.2);
    this.starOff[o + 2] = Math.sin(a) * out;
    this.starTurn[k] = rand(-0.5, 0.5);
    this.starAge[k] = 0;
    this.stars[k].visible = true;
  }

  /**
   * Where a die comes down: a small spark of gold, struck off the
   * floor at ONE spot at its foot the way steel strikes a spark off
   * stone, and a few flecks of gold that fly out from that spot, away
   * from the die, and fall.
   */
  private spark(i: number, d: DieSample): void {
    const k = i * EACH + GLINTS_EACH;
    const a = Math.random() * Math.PI * 2;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    const out = HALF * 1.35;
    const o = k * 3;
    this.starOff[o] = d.x + ux * out;
    this.starOff[o + 1] = 0.07;
    this.starOff[o + 2] = d.z + uz * out;
    this.starTurn[k] = rand(-0.5, 0.5);
    this.starAge[k] = 0;
    this.stars[k].visible = true;
    for (let n = 0; n < T.flecks; n++) {
      // A fan, away from the die: never back over it.
      const b = a + rand(-0.9, 0.9);
      const speed = rand(0.9, 2.6);
      const size = T.fleckSize * rand(0.6, 1);
      this.pool.spawn(
        Kind.GoldFleck,
        d.x + ux * out + rand(-0.05, 0.05), rand(0.05, 0.14), d.z + uz * out + rand(-0.05, 0.05),
        Math.cos(b) * speed, rand(1.2, 2.9), Math.sin(b) * speed,
        rand(0.32, 0.6), size, size * 0.4, -7.5, 1.2,
      );
    }
  }

  dispose(): void {
    this.pool.dispose();
    this.starGeometry.dispose();
    this.steelTexture.dispose();
    this.goldTexture.dispose();
    this.starMaterials.forEach((m) => m.dispose());
  }
}
