import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The Ice Cream dice: sprinkles. A few shaken off while a die tumbles,
 * and a scatter of them thrown out low round its foot where it lands,
 * which lie on the floor a moment and fade; nothing at all once it is
 * at rest; and a few floating off when one goes under in the pit. A
 * coin-shop dice of the second shop round (14 Dec 2026), the showpiece
 * of its five and the only one of them that does anything: kept small
 * on purpose (a pool of 200, under the Penguin's 220). It makes no new
 * kind of particle: a sprinkle is the Big Top's strip of paper, small,
 * in its rose, aqua and sky, soft colors each far from every face.
 *
 * The shell is the picture (paintIceCream.ts: cones of three scoops on
 * parlor blue); this is the part that moves.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it.
 *
 * NEVER OVER THE TOP FACE AT REST. Sprinkles come off a die only while
 * it is tumbling; the scatter is born low round the foot of a landed
 * die, outside its silhouette, goes outward, and never rises as high
 * as the top of a die; and a die at rest sheds nothing. And a sprinkle
 * shaken off in the air hangs a moment where it was left, which may be
 * over the OTHER die, already at rest, or over its own as it stops:
 * whatever is in the camera's line to the top of a die that has
 * stopped is gone in five frames (clearOver, as the Big Top, Raindrop
 * and Dragon dice do it). So nothing lies over the face that is the
 * roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.icecream;
const HALF = TUNING.dieSize / 2;
/** The three colors of sprinkle, dealt in turn so no handful is all one. */
const SPRINKLES = [Kind.ConfettiRose, Kind.ConfettiAqua, Kind.ConfettiSky] as const;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceCircus.ts and diceButterfly.ts, and held against them by
 * tests/shopDiceD.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** Sprinkles keep this far from the middle of the top of a die at rest: the face, and the width of a sprinkle. */
const SPRINKLE_BERTH = HALF * 1.25;

interface Shaker {
  debt: number;
  /** Under the water: nothing until fished out. */
  sunk: boolean;
}

export class DiceIceCream implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  readonly shakers: Shaker[] = [];
  private readonly touchdown: Touchdown;
  private readonly spot = new THREE.Vector3();
  private deal = 0;

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles, 'paper');
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) this.shakers.push({ debt: 0, sunk: false });
  }

  private sprinkle(): (typeof SPRINKLES)[number] {
    this.deal = (this.deal + 1) % SPRINKLES.length;
    return SPRINKLES[this.deal];
  }

  /** A throw: every die is out of the pit as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    for (const s of this.shakers) s.sunk = false;
  }

  /** Into the pit: a few sprinkles float off, and nothing more until fished out. */
  sank(i: number, x: number, z: number): void {
    const s = this.shakers[i];
    if (!s || s.sunk) return;
    s.sunk = true;
    for (let n = 0; n < T.farewell; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.1, 0.4);
      this.pool.spawn(
        this.sprinkle(),
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.1, 0.3), 0, Math.sin(a) * rand(0.1, 0.3),
        rand(0.7, 1.1), T.size, T.size * 0.8, 0, 1.8,
      );
    }
  }

  fishedOut(i: number): void {
    const s = this.shakers[i];
    if (s) s.sunk = false;
  }

  /** It sinks like any other dice; it is the Ice dice that hold one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.shakers.length; i++) {
      const s = this.shakers[i];
      const d = dice[i];
      if (!d) continue;
      this.shake(s, d, dt);
      // Whatever sprinkle is between the camera and the top of a die that has stopped (its own, shaken off as it
      // came down, or the other die's, hanging where it flew over) is gone before the roll is read.
      if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, SPRINKLE_BERTH, LEAN_FORE, LEAN_SIDE, T.clearSeconds);
      this.scatter(i, s, d);
    }
    this.pool.update(dt, time);
  }

  /** Sprinkles off a tumbling die: born just off the shell, left behind it, and falling. */
  private shake(s: Shaker, d: DieSample, dt: number): void {
    if (s.sunk || !d.moving) {
      s.debt = 0;
      return;
    }
    s.debt += T.shakeRate * dt;
    while (s.debt >= 1) {
      s.debt -= 1;
      const p = this.spot;
      p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(HALF * rand(1.1, T.reach));
      p.applyQuaternion(d.quaternion);
      p.x += d.x; p.y += d.y; p.z += d.z;
      if (p.y < 0.07) p.y = 0.07;
      this.pool.spawn(
        this.sprinkle(), p.x, p.y, p.z,
        d.vx * 0.2 + rand(-0.3, 0.3), d.vy * 0.1 + rand(-0.1, 0.5), d.vz * 0.2 + rand(-0.3, 0.3),
        rand(0.45, 0.75), T.size * rand(0.85, 1.15), T.size * 0.75, -T.fall, 1.8,
      );
    }
  }

  /**
   * Where a die lands: a handful of sprinkles thrown out from all round
   * its foot. Each starts outside the die and leaves it, the push
   * outward always more than the scatter sideways, and the toss upward
   * is too small to lift one as high as the top of a die.
   */
  private scatter(i: number, s: Shaker, d: DieSample): void {
    const event = this.touchdown.check(i, d);
    if (!event || s.sunk) return;
    const strength = event === 'landed' ? 1 : 0.5;
    const count = Math.round(T.scatterCount * strength);
    const turn = Math.random() * Math.PI * 2;
    for (let n = 0; n < count; n++) {
      const a = turn + ((n + rand(-0.4, 0.4)) / count) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const start = HALF * rand(1.3, 1.55);
      const outward = T.scatterSpeed * rand(0.5, 1.3);
      const side = rand(-0.25, 0.25);
      this.pool.spawn(
        this.sprinkle(),
        d.x + cx * start, rand(0.07, 0.2), d.z + cz * start,
        cx * outward - cz * side, T.scatterRise * strength * rand(0.3, 1), cz * outward + cx * side,
        T.scatterSeconds * rand(0.75, 1.15), T.size * rand(0.9, 1.3), T.size * 0.8, -T.fall, 1.6,
      );
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
