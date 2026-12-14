import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The Rocket dice: exhaust. A thin trail of amber sparks and a little
 * smoke left behind a die while it tumbles, and where it lands a puff
 * of white exhaust blown out low round its foot with a few sparks
 * skittering off; nothing at all once it is at rest; and a few wisps
 * of steam when one goes under in the pit. A coin-shop dice of the
 * second shop round (14 Dec 2026), the showpiece of its five and the
 * only one of them that does anything: kept small on purpose (a pool
 * of 200, as the Ice Cream's is, under the Penguin's 220). It makes
 * no new kind of particle: a spark is the Knight's fleck of gold,
 * which covers and so shows on a pale floor, and never the Yellow or
 * the Orange of a face; the exhaust is the Fire dice's steam and smoke.
 *
 * The shell is the picture (paintRocket.ts: tin rockets and ringed
 * planets on deep blue); this is the part that moves.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it.
 *
 * NEVER OVER THE TOP FACE AT REST. The trail comes off a die only
 * while it is tumbling; the puff is born low round the foot of a
 * landed die, outside its silhouette, goes outward, and never rises
 * as high as the top of a die; and a die at rest sheds nothing. And a
 * spark or a wisp left in the air hangs a moment where it was left,
 * which may be over the OTHER die, already at rest, or over its own
 * as it stops: whatever is in the camera's line to the top of a die
 * that has stopped is gone in five frames (clearOver, as the Big Top,
 * Raindrop, Dragon and Ice Cream dice do it). So nothing lies over
 * the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.rocket;
const HALF = TUNING.dieSize / 2;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceCircus.ts and diceIceCream.ts, and held against them by
 * tests/shopDiceE.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** Exhaust keeps this far from the middle of the top of a die at rest: the face, and the width of a puff. */
const EXHAUST_BERTH = HALF * 1.3;

interface Engine {
  sparkDebt: number;
  smokeDebt: number;
  /** Under the water: nothing until fished out. */
  sunk: boolean;
}

export class DiceRocket implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  readonly engines: Engine[] = [];
  private readonly touchdown: Touchdown;
  private readonly spot = new THREE.Vector3();

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) this.engines.push({ sparkDebt: 0, smokeDebt: 0, sunk: false });
  }

  /** A throw: every die is out of the pit as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    for (const e of this.engines) e.sunk = false;
  }

  /** Into the pit: a few wisps of steam, and nothing more until fished out. */
  sank(i: number, x: number, z: number): void {
    const e = this.engines[i];
    if (!e || e.sunk) return;
    e.sunk = true;
    for (let n = 0; n < T.farewell; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.05, 0.35);
      this.pool.spawn(
        Kind.Steam,
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.05, 0.2), rand(0.2, 0.5), Math.sin(a) * rand(0.05, 0.2),
        rand(0.6, 0.9), 0.1, 0.24, 0.2, 1.5,
      );
    }
  }

  fishedOut(i: number): void {
    const e = this.engines[i];
    if (e) e.sunk = false;
  }

  /** It sinks like any other dice; it is the Ice dice that hold one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.engines.length; i++) {
      const e = this.engines[i];
      const d = dice[i];
      if (!d) continue;
      this.burn(e, d, dt);
      // Whatever exhaust is between the camera and the top of a die that has stopped (its own, left as it came
      // down, or the other die's, hanging where it flew over) is gone before the roll is read.
      if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, EXHAUST_BERTH, LEAN_FORE, LEAN_SIDE, T.clearSeconds);
      this.touch(i, e, d);
    }
    this.pool.update(dt, time);
  }

  /** The trail of a tumbling die: sparks and a little smoke, born just off the shell and left behind it. */
  private burn(e: Engine, d: DieSample, dt: number): void {
    if (e.sunk || !d.moving) {
      e.sparkDebt = 0;
      e.smokeDebt = 0;
      return;
    }
    e.sparkDebt += T.sparkRate * dt;
    e.smokeDebt += T.smokeRate * dt;
    while (e.sparkDebt >= 1 || e.smokeDebt >= 1) {
      const spark = e.sparkDebt >= 1;
      if (spark) e.sparkDebt -= 1;
      else e.smokeDebt -= 1;
      // A point just outside the shell, anywhere round the die.
      const p = this.spot;
      p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(HALF * rand(1.05, T.reach));
      p.applyQuaternion(d.quaternion);
      p.x += d.x; p.y += d.y; p.z += d.z;
      if (p.y < 0.06) p.y = 0.06;
      if (spark) {
        // Thrown back the way the die came, and falling.
        this.pool.spawn(Kind.GoldFleck, p.x, p.y, p.z, -d.vx * 0.2 + rand(-0.4, 0.4), -d.vy * 0.1 + rand(-0.2, 0.5), -d.vz * 0.2 + rand(-0.4, 0.4), rand(0.35, 0.6), T.sparkSize * rand(0.8, 1.2), T.sparkSize * 0.5, -3.5, 1.2);
      } else {
        this.pool.spawn(Kind.Steam, p.x, p.y, p.z, d.vx * 0.1 + rand(-0.15, 0.15), rand(0, 0.25), d.vz * 0.1 + rand(-0.15, 0.15), rand(0.4, 0.7), 0.1, T.wispSize, 0.2, 1.8);
      }
    }
  }

  /**
   * Where a die lands: exhaust blown out from all round its foot, white
   * over gray so it shows on a pale floor and on a dark one, and a few
   * sparks skittering off low. Each starts outside the die and leaves
   * it, the push outward always more than the scatter sideways, and
   * nothing is thrown as high as the top of a die.
   */
  private touch(i: number, e: Engine, d: DieSample): void {
    const event = this.touchdown.check(i, d);
    if (!event || e.sunk) return;
    const strength = event === 'landed' ? 1 : 0.5;
    const puffs = Math.round(T.puffCount * strength);
    const turn = Math.random() * Math.PI * 2;
    for (let n = 0; n < puffs; n++) {
      const a = turn + ((n + rand(-0.4, 0.4)) / puffs) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const start = HALF * rand(1.45, 1.65);
      const outward = T.puffSpeed * rand(0.7, 1.2) * strength;
      const side = rand(-0.15, 0.15);
      // Every other puff is the gray underside, which is what shows on the castle's pale flagstones.
      this.pool.spawn(
        n % 2 === 0 ? Kind.Steam : Kind.Smoke,
        d.x + cx * start, rand(0.06, 0.18), d.z + cz * start,
        cx * outward - cz * side, rand(0.05, 0.3), cz * outward + cx * side,
        rand(0.6, 1.0), T.puffStart, T.puffSize * rand(0.8, 1.15), 0.15, 2.4,
      );
    }
    const sparks = Math.round(T.sparkCount * strength);
    for (let n = 0; n < sparks; n++) {
      const a = Math.random() * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const start = HALF * rand(1.3, 1.45);
      const outward = rand(1.4, 2.6) * strength;
      const side = rand(-0.2, 0.2);
      this.pool.spawn(
        Kind.GoldFleck,
        d.x + cx * start, rand(0.06, 0.2), d.z + cz * start,
        cx * outward - cz * side, T.sparkRise * strength * rand(0.3, 1), cz * outward + cx * side,
        rand(0.45, 0.8), T.sparkSize * rand(0.9, 1.3), T.sparkSize * 0.5, -T.fall, 0.8,
      );
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
