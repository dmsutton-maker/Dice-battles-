import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { thunderLanded, thunderRolling } from './thunderGlow';

/**
 * The Thunder dice: lightning crackling along their forks while they
 * roll, one flash on every fork where one lands, and a small grey
 * cloud that puffs out round its foot. The level 12 Gold die of the
 * season "Rumble & Rain" (docs/seasons-3-to-8.md), built 11 Dec 2026.
 *
 * The shell is the storm itself (paintThunder.ts) and the lightning is
 * lit on the shell by the GPU (thunderGlow.ts). All this file tells it
 * is that a die is rolling, every frame one is, and the moment one
 * lands. What this file draws is the cloud on the floor: puffs that
 * cover rather than glow, dark ones and a few pale ones, so the cloud
 * shows on a pale board and on a dark one.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the moat the
 * storm blows out: a few puffs drift off across the water and that die
 * calls for no more lightning until it is fished out, or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. Nothing is shed by a die that is
 * only sitting there. The cloud is born low, outside the foot of a
 * die that has just come down, and rolls outward, so nothing can lie
 * over the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.thunder;
const HALF = TUNING.dieSize / 2;

export class DiceThunder implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** Under the water: no lightning is called for it until it is fished out. */
  readonly sunk: boolean[] = [];
  private readonly touchdown: Touchdown;

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) this.sunk.push(false);
  }

  /** A throw: every die is out of the water as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
  }

  /** Into the moat: the storm blows out. A few puffs drift off across the water. */
  sank(i: number, x: number, z: number): void {
    if (i >= this.sunk.length || this.sunk[i]) return;
    this.sunk[i] = true;
    for (let n = 0; n < T.sinkPuffs; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.1, 0.45);
      this.pool.spawn(
        Kind.Storm,
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.15, 0.4), rand(0.05, 0.2), Math.sin(a) * rand(0.15, 0.4),
        rand(0.8, 1.3), 0.14, 0.34, 0.1, 1.6,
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
    for (let i = 0; i < this.sunk.length; i++) {
      const d = dice[i];
      if (!d) continue;
      // The lightning is on the shell: say a die is tumbling, and thunderGlow.ts lights it.
      if (d.moving && !this.sunk[i]) thunderRolling();
      // Only where it comes DOWN: by the time it has come to rest the
      // cloud has gone, and nothing stands between a player and the roll.
      if (this.touchdown.check(i, d) !== 'landed' || this.sunk[i]) continue;
      thunderLanded();
      this.puff(d);
    }
    this.pool.update(dt, time);
  }

  /**
   * The grey cloud: a ring of dark puffs round the foot of the die,
   * rolling outward along the floor and thinning, with a few pale ones
   * riding on them where the flash caught the top of the cloud. Dark
   * shows on a pale floor and pale on a dark one, so between them it is
   * seen on both. It keeps low: the colours on the sides of the die are
   * not the roll, but nobody should have to look through a cloud at them.
   */
  private puff(d: DieSample): void {
    for (let n = 0; n < T.puffCount; n++) {
      const a = ((n + Math.random()) / T.puffCount) * Math.PI * 2;
      const r = HALF * rand(1.15, 1.45);
      const speed = rand(0.3, 0.9);
      this.pool.spawn(
        Kind.Storm,
        d.x + Math.cos(a) * r, rand(0.05, 0.1), d.z + Math.sin(a) * r,
        Math.cos(a) * speed, rand(0.05, 0.2), Math.sin(a) * speed,
        rand(0.7, 1.05), rand(0.36, 0.44), rand(0.58, 0.72), 0.08, 2.4,
      );
    }
    for (let n = 0; n < T.puffLit; n++) {
      const a = ((n + Math.random()) / T.puffLit) * Math.PI * 2;
      const r = HALF * rand(1.2, 1.5);
      const speed = rand(0.3, 0.8);
      this.pool.spawn(
        Kind.StormLit,
        d.x + Math.cos(a) * r, rand(0.1, 0.18), d.z + Math.sin(a) * r,
        Math.cos(a) * speed, rand(0.1, 0.3), Math.sin(a) * speed,
        rand(0.55, 0.85), rand(0.26, 0.34), rand(0.46, 0.58), 0.12, 2.4,
      );
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
