import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The Coral dice: bubbles streaming off a tumbling die, and a puff of
 * sand and a ring of rising bubbles where one lands. Season 9 of the
 * pass, "Reef & Deep", August 2027.
 *
 * The shell is the reef itself (patterns.ts `coral`); this is the part
 * that moves. A bubble is thin and pale and rises, so it shows on the
 * dark boards and is barely there on a pale one; the sand covers, which
 * is what shows on a pale floor.
 *
 * LOOKS ONLY. Nothing here has a body in the physics world and nothing in
 * settle.ts can see it.
 *
 * NEVER OVER THE TOP FACE AT REST. Things are shed only while a die is
 * tumbling, and the burst where it lands is born low round the foot of the
 * die, so nothing can lie over the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.coral;
const HALF = TUNING.dieSize / 2;

export class DiceCoral implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  readonly sunk: boolean[] = [];
  private readonly debt: number[] = [];
  private readonly touchdown: Touchdown;
  private readonly spot = new THREE.Vector3();

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) {
      this.sunk.push(false);
      this.debt.push(0);
    }
  }

  /** A throw: every die starts again as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
  }

  /** Into the moat: a small farewell, then quiet until it is fished out. */
  sank(i: number, x: number, z: number): void {
    if (this.sunk[i]) return;
    this.sunk[i] = true;
    for (let n = 0; n < 6; n++) {
      this.pool.spawn(Kind.Bubble, x + rand(-0.3, 0.3), WATER_Y + 0.03, z + rand(-0.3, 0.3), 0, rand(0.3, 0.6), 0, 0.8, 0.06, 0.1, 0.8, 1.5);
    }
  }

  fishedOut(i: number): void {
    this.sunk[i] = false;
  }

  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.sunk.length; i++) {
      const d = dice[i];
      if (!d) continue;
      if (!this.sunk[i] && d.moving) {
        this.debt[i] += T.shedRate * dt;
        while (this.debt[i] >= 1) {
          this.debt[i] -= 1;
          // A point on the shell, on one of the six sides, in the die's frame.
          const p = this.spot;
          p.set(rand(-1, 1) * HALF, rand(-1, 1) * HALF, rand(-1, 1) * HALF);
          p.setComponent(Math.floor(Math.random() * 3), (Math.random() < 0.5 ? -1 : 1) * HALF * 1.02);
          p.applyQuaternion(d.quaternion);
          p.x += d.x; p.y += d.y; p.z += d.z;
          if (p.y < 0.05) p.y = 0.05;
          this.pool.spawn(
            Kind.Bubble,
            p.x, p.y, p.z,
            d.vx * 0.2 + rand(-0.3, 0.3), rand(0.3, 0.9), d.vz * 0.2 + rand(-0.3, 0.3),
            rand(0.5, 0.9), rand(0.05, 0.09), rand(0.09, 0.14), 1.4, 0.8,
          );
        }
      } else {
        this.debt[i] = 0;
      }
      const event = this.touchdown.check(i, d);
      if (event && !this.sunk[i]) {
        const strength = event === 'landed' ? 1 : 0.5;
        const grains = Math.round(T.sandCount * strength);
        for (let n = 0; n < grains; n++) {
          const a = Math.random() * Math.PI * 2;
          const r = HALF * rand(0.95, 1.25);
          this.pool.spawn(
            Kind.Sand,
            d.x + Math.cos(a) * r, 0.06, d.z + Math.sin(a) * r,
            Math.cos(a) * rand(0.8, 1.7) * strength, rand(0.3, 0.8), Math.sin(a) * rand(0.8, 1.7) * strength,
            rand(0.5, 0.9), 0.12, 0.3 * strength, 0.2, 2.2,
          );
        }
        if (event !== 'landed') continue;
        for (let n = 0; n < T.ringBubbles; n++) {
          const a = (n / T.ringBubbles) * Math.PI * 2 + rand(-0.3, 0.3);
          this.pool.spawn(
            Kind.Bubble,
            d.x + Math.cos(a) * HALF * 1.15, 0.1, d.z + Math.sin(a) * HALF * 1.15,
            Math.cos(a) * rand(0.3, 0.7), rand(0.7, 1.3), Math.sin(a) * rand(0.3, 0.7),
            rand(0.8, 1.2), 0.07, 0.12, 1.2, 0.8,
          );
        }
      }
    }
    this.pool.update(dt, time);
  }

  dispose(): void {
    this.pool.dispose();
  }
}
