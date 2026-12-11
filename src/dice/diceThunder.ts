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
 * lands. What this file draws is the cloud on the floor: billows that
 * cover rather than glow, each a dark underside with a pale crown, so
 * the cloud shows on a pale board and on a dark one.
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
/**
 * How far a billow's pale crown sits toward the light from the middle
 * of its dark underside, in billow sizes. The light is the same way for
 * every billow: up the board and to the left.
 */
const CROWN_LEAN = 0.09;
/**
 * Numbers kept for each billow between laying its underside and its
 * crown: which way out from the die (x, z), how big, how far out, how
 * fast outward, how fast up, how long it lasts, how high it starts.
 */
const BILLOW = 8;

export class DiceThunder implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** Under the water: no lightning is called for it until it is fished out. */
  readonly sunk: boolean[] = [];
  /** Has come down since it was thrown: a die that then comes to rest has had its flash. */
  private readonly landed: boolean[] = [];
  private readonly touchdown: Touchdown;
  /** One landing's billows, worked out once and laid twice. Built here so a landing allocates nothing. */
  private readonly billows = new Float32Array(T.puffCount * BILLOW);

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) {
      this.sunk.push(false);
      this.landed.push(false);
    }
  }

  /** A throw: every die is out of the water as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
    this.landed.fill(false);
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
        px - size * CROWN_LEAN, WATER_Y + 0.02 + size * 0.2, pz - size * CROWN_LEAN,
        vx, vy, vz,
        life * 0.94, size * 0.8, size * 1.55, 0.1, 1.6,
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
      // Where it comes DOWN: by the time it has come to rest the cloud
      // has gone, and nothing stands between a player and the roll. A
      // die that was slid and never left the floor has no landing, so
      // that one has its flash where it stops.
      const event = this.touchdown.check(i, d);
      if (!event || this.sunk[i]) continue;
      if (event === 'rested' && this.landed[i]) continue;
      this.landed[i] = true;
      thunderLanded();
      this.puff(d);
    }
    this.pool.update(dt, time);
  }

  /**
   * The grey cloud: billows round the foot of the die, rolling outward
   * along the floor and thinning. Each billow is two puffs that travel
   * together, a dark underside and a pale crown riding on it, a little
   * toward the light. ALL the undersides are laid first and all the
   * crowns over them, so the crowns run together into one pale cloud
   * with a scalloped edge and the dark shows round it and under it:
   * laid billow by billow, each dark underside cuts across the crown
   * before it and the cloud falls apart into a heap of balls (it was
   * tried). The dark shows on a pale floor and the pale on a dark one,
   * so the cloud is seen on both. Uneven steps round the die and uneven
   * sizes: a ring of beads all alike is not a cloud. It keeps low: the
   * colours on the sides of the die are not the roll, but nobody should
   * have to look through a cloud at them.
   */
  private puff(d: DieSample): void {
    const b = this.billows;
    let a = Math.random() * Math.PI * 2;
    for (let n = 0; n < T.puffCount; n++) {
      a += ((Math.PI * 2) / T.puffCount) * rand(0.55, 1.45);
      const big = Math.random();
      const size = T.puffSize * (0.56 + big * big * 0.44);
      const k = n * BILLOW;
      b[k] = Math.cos(a);
      b[k + 1] = Math.sin(a);
      b[k + 2] = size;
      b[k + 3] = HALF * rand(1.18, 1.36) + size * 0.2;
      b[k + 4] = rand(0.2, 0.6);
      b[k + 5] = rand(0.04, 0.14);
      b[k + 6] = rand(0.8, 1.15);
      b[k + 7] = rand(0.05, 0.09);
    }
    for (let layer = 0; layer < 2; layer++) {
      for (let n = 0; n < T.puffCount; n++) {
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
            x - size * CROWN_LEAN, b[k + 7] + size * 0.2, z - size * CROWN_LEAN,
            vx, b[k + 5], vz,
            b[k + 6] * 0.94, size * 0.8, size * 1.18, 0.06, 2.4,
          );
        }
      }
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
