import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { trialLanded } from './trialGlow';

/** TRIAL — mist while rolling, glints where it lands. Existing kinds only. */
const T = TUNING.trialdie;
const HALF = TUNING.dieSize / 2;

export class DiceTrial implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  readonly sunk: boolean[] = [];
  private readonly debt: number[] = [];
  private readonly touchdown: Touchdown;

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

  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
  }

  sank(i: number, x: number, z: number): void {
    if (this.sunk[i]) return;
    this.sunk[i] = true;
    for (let n = 0; n < 6; n++) this.pool.spawn(Kind.Glint, x + rand(-0.3, 0.3), WATER_Y + 0.02, z + rand(-0.3, 0.3), 0, rand(0.3, 0.6), 0, 0.6, 0.04, 0.02, 0, 1.5);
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
        this.debt[i] += T.mistRate * dt;
        while (this.debt[i] >= 1) {
          this.debt[i] -= 1;
          this.pool.spawn(Kind.Mist, d.x, Math.max(0.05, d.y), d.z, d.vx * 0.2, 0.1, d.vz * 0.2, 0.6, 0.2, 0.5, 0.2, 1.5);
        }
      } else {
        this.debt[i] = 0;
      }
      const event = this.touchdown.check(i, d);
      if (event === 'landed' && !this.sunk[i]) {
        trialLanded();
        for (let n = 0; n < T.glints; n++) {
          const a = (n / T.glints) * Math.PI * 2;
          this.pool.spawn(Kind.Glint, d.x + Math.cos(a) * HALF * 1.1, 0.08, d.z + Math.sin(a) * HALF * 1.1, Math.cos(a) * 1.4, 0.4, Math.sin(a) * 1.4, 0.5, 0.08, 0.03, 0, 2);
        }
      }
    }
    this.pool.update(dt, time);
  }

  dispose(): void {
    this.pool.dispose();
  }
}
