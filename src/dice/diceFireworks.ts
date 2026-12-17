import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { fireworksLanded, fireworksRolling } from './fireworksGlow';

/**
 * The Fireworks dice: a small burst of sparks where one lands. Gold,
 * silver, pink and teal sparks are thrown out low from all round its
 * foot, arc over and are gone in under a second; a dice in the air
 * sheds nothing, a dice at rest sheds nothing, and a few sparks float
 * off when one goes under in the pit. The New Year's dice (14 Dec
 * 2026), a holiday dice and the showpiece of the six: kept small on
 * purpose (a pool of 160, under the Ice Cream's 200). It makes no new
 * kind of particle: gold is the Knight's fleck, silver the Moon's
 * stardust, and pink and teal are each dealt twice over, once as the
 * Neon dice's light and once as the Big Top's rose and aqua paper.
 * The light is what glows on a dark floor; on the castle's pale
 * flagstones light washes out to nothing (the review of 14 Dec 2026
 * found the pink and the teal gone there), and the paper, which
 * COVERS, is what still shows.
 *
 * The shell is the picture (paintFireworks.ts: a black sky lit by
 * glowing bursts, a different sky on every side), and since 15 Dec
 * 2026 it is lit from within: its painted bursts brighten and fade in
 * turn on the GPU (fireworksGlow.ts). All this file tells that is when
 * a dice is tumbling (the round quickens) and when one lands (the
 * finale: every painted burst at its brightest at once, one a throw).
 * The sparks are the part that leaves the dice.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it.
 *
 * NEVER OVER THE TOP FACE AT REST. Sparks are born only where a dice
 * touches down, low round its foot and outside its silhouette, go
 * outward, and never rise as high as the top of a dice. And should
 * one ever be in the camera's line to the top of a dice that has
 * stopped (the other dice's burst, thrown off beside it), it is gone
 * in five frames (clearOver, as the Big Top, Raindrop, Dragon and Ice
 * Cream dice do it). So nothing lies over the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.fireworks;
const HALF = TUNING.dieSize / 2;
/**
 * The four colors of spark, dealt in turn so no burst is all one. Gold
 * comes round twice and covers; the pink and the teal come round once
 * as paper that covers (for a pale floor) and once as light (for a
 * dark one).
 */
const SPARKS = [Kind.GoldFleck, Kind.ConfettiRose, Kind.NeonCyan, Kind.GoldFleck, Kind.ConfettiAqua, Kind.NeonPink, Kind.Stardust] as const;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceCircus.ts and diceIceCream.ts, and held against them by
 * tests/shopDiceF.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** Sparks keep this far from the middle of the top of a dice at rest: the face, and the width of a spark. */
const SPARK_BERTH = HALF * 1.25;

export class DiceFireworks implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** Under the water: nothing until fished out. One flag a dice. */
  readonly sunk: boolean[] = [];
  private readonly touchdown: Touchdown;
  private deal = 0;
  /** The finale has gone off this throw: a second dice coming down only holds it. */
  private flared = false;

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) this.sunk.push(false);
  }

  private spark(): (typeof SPARKS)[number] {
    this.deal = (this.deal + 1) % SPARKS.length;
    return SPARKS[this.deal];
  }

  /** A throw: every dice is out of the pit as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
    this.flared = false;
  }

  /** Into the pit: a few sparks float off, and nothing more until fished out. */
  sank(i: number, x: number, z: number): void {
    if (i >= this.sunk.length || this.sunk[i]) return;
    this.sunk[i] = true;
    for (let n = 0; n < T.farewell; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.1, 0.4);
      this.pool.spawn(
        this.spark(),
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.1, 0.3), rand(0.1, 0.3), Math.sin(a) * rand(0.1, 0.3),
        rand(0.6, 0.9), T.size, T.size * 0.5, 0, 1.8,
      );
    }
  }

  fishedOut(i: number): void {
    if (i < this.sunk.length) this.sunk[i] = false;
  }

  /** It sinks like any other dice; it is the Ice dice that hold one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.sunk.length; i++) {
      const d = dice[i];
      if (!d) continue;
      // The bursts on the shell are lit by the GPU: say a dice is tumbling, and fireworksGlow.ts quickens them.
      if (d.moving && !this.sunk[i]) fireworksRolling();
      // Whatever spark is between the camera and the top of a dice that has stopped is gone before the roll is read.
      if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, SPARK_BERTH, LEAN_FORE, LEAN_SIDE, T.clearSeconds);
      this.burst(i, d);
    }
    this.pool.update(dt, time);
  }

  /**
   * Where a dice lands: sparks thrown out from all round its foot.
   * Each starts outside the dice and leaves it, the push outward always
   * more than the scatter sideways, and the toss upward is too small to
   * lift one as high as the top of a dice.
   */
  private burst(i: number, d: DieSample): void {
    const event = this.touchdown.check(i, d);
    if (!event || this.sunk[i]) return;
    // The finale on the shell: every painted burst at its brightest at once, one a throw.
    fireworksLanded(!this.flared);
    this.flared = true;
    const strength = event === 'landed' ? 1 : 0.5;
    const count = Math.round(T.burstCount * strength);
    const turn = Math.random() * Math.PI * 2;
    for (let n = 0; n < count; n++) {
      const a = turn + ((n + rand(-0.4, 0.4)) / count) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const start = HALF * rand(1.3, 1.55);
      const outward = T.burstSpeed * rand(0.45, 1.3);
      const side = rand(-0.25, 0.25);
      this.pool.spawn(
        this.spark(),
        d.x + cx * start, rand(0.08, 0.22), d.z + cz * start,
        cx * outward - cz * side, T.burstRise * strength * rand(0.3, 1), cz * outward + cx * side,
        T.burstSeconds * rand(0.7, 1.15), T.size * rand(0.85, 1.3), T.size * 0.45, -T.fall, 1.7,
      );
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
