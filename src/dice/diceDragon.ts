import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { dragonLanded, dragonRolling } from './dragonGlow';

/**
 * The Dragon dice: two thin wisps of smoke trailing behind a die while
 * it rolls, as if from a sleepy dragon's nostrils, and where it lands
 * a smoke ring that puffs out round its foot while one shimmer ripples
 * over its scales from corner to corner. The level 20 FREE die of the
 * season "Shield & Scale" (docs/seasons-3-to-8.md), built 13 Dec 2026.
 *
 * SMOKE, NEVER FIRE. The dragon is a friendly one, and the Fire dice
 * are the ones that burn: nothing here glows, nothing is red, orange
 * or yellow, and there is no spark.
 *
 * The shell is the dragon's hide (paintDragon.ts) and its colour is
 * turned on the GPU (dragonGlow.ts). All this file tells it is that a
 * die is rolling, every frame one is, and the moment one lands. What
 * this file draws is what LEAVES the die: the wisps and the ring.
 *
 * All of it COVERS rather than glows, so it shows on a pale board as
 * well as a dark one: every puff is two sprites that travel together,
 * a charcoal underside and a pale crown riding on it, a little toward
 * the light. The dark shows on pale flagstones and the pale on a dark
 * lawn.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the moat the
 * smoke goes out: a few puffs drift off across the water and that die
 * breathes no more until it is fished out, or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. Nothing is shed by a die that is
 * only sitting there. The wisps are laid only by a die that is moving,
 * BEHIND it and beside it, and are gone in half a second. The
 * ring is born low, outside the foot of a die that has just come down,
 * and rolls outward. And a wisp hangs where it was left, which may be
 * in the air over the OTHER die, already at rest: whatever smoke is in
 * the camera's line to the top of a die that has stopped is gone in
 * five frames (clearOver, as the Raindrop and Butterfly dice do it).
 * So nothing lies over the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.dragon;
const HALF = TUNING.dieSize / 2;
/**
 * Numbers kept for each puff of the ring between laying its underside
 * and its crown: which way out from the die (x, z), how big, how fast
 * outward, how long it lasts, how high it starts.
 */
const PUFF = 6;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceButterfly.ts, and held against it by tests/diceDragon.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** Smoke keeps this far from the middle of the top of a die at rest: the face, and the width of a puff. */
const SMOKE_BERTH = HALF * 1.25;

export class DiceDragon implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** Under the water: no smoke from it until it is fished out. */
  readonly sunk: boolean[] = [];
  /** Has come down since it was thrown: it has had its ring and its ripple, and a bounce brings no more. */
  private readonly landed: boolean[] = [];
  /** A die of this throw has already set the ripple off. */
  private rippled = false;
  private readonly touchdown: Touchdown;
  /** Where each die was when it last laid smoke, how far it has to go before the next, and which way it was last heading. */
  private readonly lastX: Float32Array;
  private readonly lastZ: Float32Array;
  private readonly owed: Float32Array;
  /** How far each die has come since it was thrown: what the wisps waver by. */
  private readonly far: Float32Array;
  private readonly headX: Float32Array;
  private readonly headZ: Float32Array;
  private readonly fresh: boolean[] = [];
  /** One ring's puffs, worked out once and laid twice. Built here so a landing allocates nothing. */
  private readonly ring = new Float32Array(T.ringPuffs * PUFF);

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    this.lastX = new Float32Array(dice);
    this.lastZ = new Float32Array(dice);
    this.owed = new Float32Array(dice);
    this.far = new Float32Array(dice);
    this.headX = new Float32Array(dice).fill(1);
    this.headZ = new Float32Array(dice);
    for (let i = 0; i < dice; i++) {
      this.sunk.push(false);
      this.landed.push(false);
      this.fresh.push(true);
    }
  }

  /** A throw: every die is out of the water as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
    this.landed.fill(false);
    this.fresh.fill(true);
    this.rippled = false;
  }

  /** Into the moat: the smoke goes out. A few puffs drift off across the water. */
  sank(i: number, x: number, z: number): void {
    if (i >= this.sunk.length || this.sunk[i]) return;
    this.sunk[i] = true;
    for (let n = 0; n < T.sinkPuffs; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.1, 0.45);
      const size = rand(0.16, 0.24);
      this.puff(
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.15, 0.4), rand(0.1, 0.3), Math.sin(a) * rand(0.15, 0.4),
        rand(0.8, 1.2), size, size * 1.8, 0.12, 1.6,
      );
    }
  }

  fishedOut(i: number): void {
    if (i < this.sunk.length) this.sunk[i] = false;
  }

  /** A Dragon die sinks like any other die: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.sunk.length; i++) {
      const d = dice[i];
      if (!d) continue;
      if (d.moving && !this.sunk[i]) {
        // The colour of the hide is on the shell: say a die is tumbling, and dragonGlow.ts quickens it.
        dragonRolling();
        this.wisps(i, d, dt);
      } else {
        this.fresh[i] = true;
        // Whatever smoke is between the camera and the top of a die that has stopped (the other die's wisps, hanging
        // where it flew over) is gone before the roll is read.
        if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, SMOKE_BERTH, LEAN_FORE, LEAN_SIDE, T.wispClear);
      }
      // Where it FIRST comes down, once a throw: a bounce is not a second
      // landing, and by the time the die has come to rest the ring has
      // gone, so nothing stands between a player and the roll. A die
      // that was slid and never left the floor has no landing, so that
      // one has its ring where it stops.
      const event = this.touchdown.check(i, d);
      if (!event || this.sunk[i] || this.landed[i]) continue;
      this.landed[i] = true;
      dragonLanded(!this.rippled);
      this.rippled = true;
      this.smokeRing(d);
    }
    this.pool.update(dt, time);
  }

  /** One puff of smoke: its charcoal underside, and its pale crown on it, a little toward the light. */
  private puff(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number, from: number, to: number, lift: number, drag: number,
  ): void {
    this.pool.spawn(Kind.DragonSmoke, x, y, z, vx, vy, vz, life, from, to, lift, drag);
    this.pool.spawn(
      Kind.DragonPuff,
      x - from * T.crownLean, y + from * 0.22, z - from * T.crownLean,
      vx, vy, vz,
      life * 0.92, from * 0.8, to * 0.8, lift, drag,
    );
  }

  /**
   * The two wisps. They leave from two places a little apart, one each
   * side of the way the die is heading, like a pair of nostrils, and
   * are laid BY DISTANCE: a puff for every so far the die has gone, so
   * a wisp is an even thread however fast the die is thrown, and two
   * threads side by side however it tumbles. A die that turns on the
   * spot breathes a slow puff from each as well. Each puff hangs where
   * it was left, swells, curls a little and thins away.
   */
  private wisps(i: number, d: DieSample, dt: number): void {
    if (this.fresh[i]) {
      this.fresh[i] = false;
      this.lastX[i] = d.x;
      this.lastZ[i] = d.z;
      this.owed[i] = 0;
      this.far[i] = Math.random() * 6;
    }
    const mx = d.x - this.lastX[i];
    const mz = d.z - this.lastZ[i];
    const went = Math.hypot(mx, mz);
    if (went > 1e-4) {
      this.headX[i] = mx / went;
      this.headZ[i] = mz / went;
    }
    this.lastX[i] = d.x;
    this.lastZ[i] = d.z;
    this.far[i] += went;
    // What it is owed: so much for the way it has come, and a little
    // for the time, so a die spinning where it stands still breathes.
    this.owed[i] += went / T.wispGap + dt * T.wispIdleRate;
    const hx = this.headX[i];
    const hz = this.headZ[i];
    const count = Math.min(T.wispMostAFrame, Math.floor(this.owed[i]));
    for (let n = 0; n < count; n++) {
      // How far back along this frame's step the puff belongs.
      const back = (went * n) / count;
      for (let side = -1; side <= 1; side += 2) {
        // A wisp wavers as it is laid, each its own way: a thread of
        // smoke, not a ruled line.
        const out = side * HALF * T.wispApart + Math.sin((this.far[i] - back) * T.wispWaver + side * 1.3) * T.wispSway;
        const x = d.x - hx * (HALF * T.wispBehind + back) - hz * out;
        const z = d.z - hz * (HALF * T.wispBehind + back) + hx * out;
        const y = Math.max(0.06, d.y - HALF * 0.15 + rand(-0.03, 0.03));
        const size = T.wispSize * rand(0.8, 1.15);
        // It curls outward from between the two as it goes, a little, and rises.
        this.puff(
          x, y, z,
          -hz * side * rand(0.05, 0.22) + rand(-0.06, 0.06), rand(0.08, 0.3), hx * side * rand(0.05, 0.22) + rand(-0.06, 0.06),
          T.wispSeconds * rand(0.8, 1.15), size, size * 2.1, 0.25, 1.4,
        );
      }
    }
    this.owed[i] -= count;
    if (this.owed[i] > 1) this.owed[i] = 1;
  }

  /**
   * The smoke ring: one ring of smoke round the foot of the die, that
   * rolls outward along the floor, swelling and thinning. Its puffs are
   * evenly spaced and close enough to run together, and they all leave
   * at one speed, so it stays ONE ring with a hole in the middle and
   * the die in the hole, the way a blown smoke ring does: uneven
   * puffs at uneven speeds were a cloud, and the Thunder dice have the
   * cloud. A puff is two sprites, a charcoal underside and a pale crown
   * riding on it; ALL the undersides are laid first and all the crowns
   * over them, so the crowns run together into one pale ring with the
   * dark showing round it. It keeps low: the colours on the sides of
   * the die are not the roll, but nobody should have to look through
   * smoke at them.
   */
  private smokeRing(d: DieSample): void {
    const r = this.ring;
    const turn = Math.random() * Math.PI * 2;
    for (let n = 0; n < T.ringPuffs; n++) {
      const a = turn + ((n + rand(-0.18, 0.18)) / T.ringPuffs) * Math.PI * 2;
      const k = n * PUFF;
      r[k] = Math.cos(a);
      r[k + 1] = Math.sin(a);
      r[k + 2] = T.ringSize * rand(0.88, 1.08);
      r[k + 3] = T.ringSpeed * rand(0.94, 1.06);
      r[k + 4] = T.ringSeconds * rand(0.9, 1.08);
      r[k + 5] = rand(0.07, 0.1);
    }
    const start = HALF * T.ringStart;
    for (let layer = 0; layer < 2; layer++) {
      for (let n = 0; n < T.ringPuffs; n++) {
        const k = n * PUFF;
        const size = r[k + 2];
        const x = d.x + r[k] * start;
        const z = d.z + r[k + 1] * start;
        const vx = r[k] * r[k + 3];
        const vz = r[k + 1] * r[k + 3];
        if (layer === 0) {
          this.pool.spawn(Kind.DragonSmoke, x, r[k + 5], z, vx, 0.05, vz, r[k + 4], size, size * 1.7, 0.05, 2.1);
        } else {
          this.pool.spawn(
            Kind.DragonPuff,
            x - size * T.crownLean, r[k + 5] + size * 0.22, z - size * T.crownLean,
            vx, 0.05, vz,
            r[k + 4] * 0.92, size * 0.8, size * 1.36, 0.05, 2.1,
          );
        }
      }
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
