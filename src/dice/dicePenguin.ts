import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The Penguin dice: a light frost. A little snow blown off the ice
 * while a die tumbles, with a glint in it now and then; a small puff of
 * snow and a few chips of ice thrown out low where one lands; nothing
 * at all once it is at rest; and a few glints off it when one goes
 * under in the pit. A coin-shop dice of the second shop round (14 Dec
 * 2026), the showpiece of its five, and the only one of them that does
 * anything: kept small on purpose. It makes no new kind of particle:
 * the snow is the Snow Globe's flake, the chips and glints the Ice
 * dice's.
 *
 * The shell is the picture (paintPenguin.ts: penguins on ice floes on
 * a black coat); this is the part that moves.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it.
 *
 * NEVER OVER THE TOP FACE AT REST. Snow comes off a die only while it
 * is tumbling; the puff and the chips are born low round the foot of a
 * landed die, outside its silhouette, and go outward; and a die at
 * rest sheds nothing. And a flake shed in the air hangs a moment where
 * it was left, which may be over the OTHER die, already at rest, or
 * over its own as it stops: whatever is in the camera's line to the
 * top of a die that has stopped is gone in five frames (clearOver, as
 * the Big Top, Raindrop, Dragon and Ice Cream dice do it). So nothing
 * lies over the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.penguin;
const HALF = TUNING.dieSize / 2;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceCircus.ts and diceIceCream.ts, and held against them by
 * tests/shopDiceC.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** Snow keeps this far from the middle of the top of a die at rest: the face, and the width of a flake. */
const SNOW_BERTH = HALF * 1.25;

interface Frost {
  snowDebt: number;
  glintDebt: number;
  /** Under the water: nothing until fished out. */
  sunk: boolean;
}

export class DicePenguin implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  readonly frosts: Frost[] = [];
  private readonly touchdown: Touchdown;
  private readonly spot = new THREE.Vector3();

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) this.frosts.push({ snowDebt: 0, glintDebt: 0, sunk: false });
  }

  /** A throw: dry again as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    for (const f of this.frosts) f.sunk = false;
  }

  /** Into the pit: a few glints off the ice, and nothing more until fished out. */
  sank(i: number, x: number, z: number): void {
    const f = this.frosts[i];
    if (!f || f.sunk) return;
    f.sunk = true;
    for (let n = 0; n < T.farewell; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.05, 0.35);
      this.pool.spawn(
        Kind.Glint,
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.05, 0.2), rand(0.3, 0.6), Math.sin(a) * rand(0.05, 0.2),
        rand(0.5, 0.8), 0.05, 0.02, 0.0, 1.5,
      );
    }
  }

  fishedOut(i: number): void {
    const f = this.frosts[i];
    if (f) f.sunk = false;
  }

  /** A penguin sinks like any other dice; it is the Ice dice that hold one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.frosts.length; i++) {
      const f = this.frosts[i];
      const d = dice[i];
      if (!d) continue;
      this.blow(f, d, dt);
      // Whatever snow is between the camera and the top of a die that has stopped (its own, shed as it came
      // down, or the other die's, hanging where it flew over) is gone before the roll is read.
      if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, SNOW_BERTH, LEAN_FORE, LEAN_SIDE, T.clearSeconds);
      this.puff(i, f, d);
    }
    this.pool.update(dt, time);
  }

  /** Snow off a tumbling die: born just off the shell and left behind it, with a glint among it now and then. */
  private blow(f: Frost, d: DieSample, dt: number): void {
    if (f.sunk || !d.moving) {
      f.snowDebt = 0;
      f.glintDebt = 0;
      return;
    }
    f.snowDebt += T.snowRate * dt;
    f.glintDebt += T.glintRate * dt;
    while (f.snowDebt >= 1 || f.glintDebt >= 1) {
      const glint = f.glintDebt >= 1;
      if (glint) f.glintDebt -= 1;
      else f.snowDebt -= 1;
      // A point just outside the shell, anywhere round the die.
      const p = this.spot;
      p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(HALF * rand(1.05, T.reach));
      p.applyQuaternion(d.quaternion);
      p.x += d.x; p.y += d.y; p.z += d.z;
      if (p.y < 0.05) p.y = 0.05;
      if (glint) {
        this.pool.spawn(Kind.Glint, p.x, p.y, p.z, d.vx * 0.15, d.vy * 0.1 + rand(0, 0.3), d.vz * 0.15, rand(0.3, 0.55), rand(0.07, 0.11), 0.02, 0.0, 1.2);
      } else {
        this.pool.spawn(Kind.Flake, p.x, p.y, p.z, d.vx * 0.25 + rand(-0.3, 0.3), d.vy * 0.15 + rand(-0.2, 0.4), d.vz * 0.25 + rand(-0.3, 0.3), rand(0.5, 0.9), rand(0.07, 0.11) * T.snowSize, 0.05, -1.4, 1.6);
      }
    }
  }

  /** Where a die lands: snow puffed out round its foot, and chips of ice skittering off low. */
  private puff(i: number, f: Frost, d: DieSample): void {
    const event = this.touchdown.check(i, d);
    if (!event || f.sunk) return;
    const strength = event === 'landed' ? 1 : 0.5;
    const snow = Math.round(T.puffCount * strength);
    for (let n = 0; n < snow; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = HALF * rand(1.1, 1.3);
      const out = rand(0.5, 1.3) * strength;
      this.pool.spawn(
        Kind.Flake,
        d.x + Math.cos(a) * r, rand(0.05, HALF * 0.7), d.z + Math.sin(a) * r,
        Math.cos(a) * out, rand(0.3, 0.9) * strength, Math.sin(a) * out,
        rand(0.7, 1.2), rand(0.08, 0.13) * T.snowSize, 0.06, -1.0, 1.5,
      );
    }
    const chips = Math.round(T.chipCount * strength);
    for (let n = 0; n < chips; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = HALF * rand(1.1, 1.25);
      const out = rand(1.2, 2.4) * strength;
      this.pool.spawn(
        Kind.Shard,
        d.x + Math.cos(a) * r, rand(0.06, 0.2), d.z + Math.sin(a) * r,
        Math.cos(a) * out, rand(0.8, 1.8) * strength, Math.sin(a) * out,
        rand(0.5, 0.9), rand(0.07, 0.1) * T.snowSize, 0.05, -7, 0.6,
      );
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
