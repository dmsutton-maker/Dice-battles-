import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The Clockwork dice: tiny brass sparks flicking off a tumbling die as
 * its cogs turn, and a ring that ticks out across the floor where one
 * lands, with a few sparks thrown up from it. Season 10 of the pass,
 * "Tick & Doodle", September 2027.
 *
 * The shell is brass plate with cogs on it (patterns.ts `clockwork`);
 * this is the part that moves.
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

const T = TUNING.clockwork;
const HALF = TUNING.dieSize / 2;

export class DiceClockwork implements DieEffect {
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
    for (let n = 0; n < 7; n++) {
      this.pool.spawn(Kind.CogSpark, x + rand(-0.3, 0.3), WATER_Y + 0.03, z + rand(-0.3, 0.3), 0, rand(0.2, 0.5), 0, 0.9, 0.06, 0.02, 0.2, 1.5);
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
            Kind.CogSpark,
            p.x, p.y, p.z,
            d.vx * 0.2 + rand(-0.25, 0.25), rand(-0.1, 0.4), d.vz * 0.2 + rand(-0.25, 0.25),
            rand(0.6, 1.1), rand(0.05, 0.08), 0.02, 0.2, 1.4,
          );
        }
      } else {
        this.debt[i] = 0;
      }
      const event = this.touchdown.check(i, d);
      if (event && !this.sunk[i]) {
        const strength = event === 'landed' ? 1 : 0.5;
        this.pool.spawn(Kind.TickRing, d.x, 0.04, d.z, 0, 0, 0, 0.7, HALF * 1.6, HALF * (strength > 0.9 ? 4.2 : 3), 0, 0);
        const motes = Math.round(T.moteCount * strength);
        for (let n = 0; n < motes; n++) {
          const a = (n / Math.max(1, motes)) * Math.PI * 2 + rand(-0.4, 0.4);
          this.pool.spawn(
            Kind.CogSpark,
            d.x + Math.cos(a) * HALF * 1.2, 0.08, d.z + Math.sin(a) * HALF * 1.2,
            Math.cos(a) * rand(0.2, 0.6), rand(0.4, 0.9), Math.sin(a) * rand(0.2, 0.6),
            rand(0.8, 1.3), 0.07, 0.025, 0.3, 1.2,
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
