import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { carouselLanded, carouselRolling } from './carouselGlow';

/**
 * The Carousel dice: the ring of light bulbs round each color chases
 * while it rolls, and it leaves a string of lit bulbs hanging in
 * the air along the way it came; where it lands every bulb lights at
 * once and twinkles, and a ring of lights opens out round its foot.
 * The level 20 Free die of the season "Big Top & Boardwalk"
 * (docs/seasons-3-to-8.md), built 13 Dec 2026.
 *
 * The shell is the carousel (paintCarousel.ts) and its bulbs are lit
 * on the shell by the GPU (carouselGlow.ts). All this file tells it is
 * that a die is rolling, every frame one is, and the moment one lands.
 * What this file draws is what LEAVES the die. A shell that chases is
 * not enough by itself: on a tumbling die the size of a fingertip
 * nobody would see it (the Thunder dice found that out), and every
 * other pass die shows something outside its own outline as it rolls.
 *
 * A BULB IN THE AIR is two sprites, each a disc with a clean rim
 * (the pool is built 'bulb': soft dots were blurred orbs): one of antique gold, which
 * COVERS and so shows on a pale board, and a warm white heart on it,
 * which twinkles and shows on a dark one. White alone is lost on pale
 * flagstones. Gold and warm white, never the Yellow of a face.
 *
 * THE STRING is laid by a pen towed behind the die on a short line,
 * measured along the floor, a bulb for every so far the pen is drawn. So the string is evenly
 * spaced however fast the die is thrown, it is always BEHIND the die
 * and never on it, and when a die bounces straight back off a wall the
 * pen stays where it is until the die has gone back past it and takes
 * up the line from the other side: no bulb is ever laid ahead of the
 * die or under it.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the pit the
 * lights go out: a few drift off and that die sheds no more, and calls
 * for no chase, until it is fished out, or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. Nothing is shed by a die that is
 * only sitting there. The string is laid only by a die that is moving,
 * behind it, and each bulb stays where it was hung. The ring is born
 * low, outside the foot of a die that has just come down, and opens
 * outward along the floor. And a bulb hangs in the air where it was
 * left, which may be over the OTHER die, already at rest: whatever is
 * in the camera's line to the top of a die that has stopped, or that
 * has come down and is tumbling to a stop, is gone in five frames
 * (clearOver, as the Raindrop and Dragon dice do it). So nothing lies over the face
 * that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.carousel;
const HALF = TUNING.dieSize / 2;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceButterfly.ts, and held against it by tests/diceCarousel.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** A bulb keeps this far from the middle of the top of a die at rest: the face, and the width of a bulb. */
const BULB_BERTH = HALF * 1.3;

export class DiceCarousel implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** In the pit: no lights from it until it is fished out. */
  readonly sunk: boolean[] = [];
  /** Has come down since it was thrown: it has had its ring, and a bounce brings no more. */
  private readonly landed: boolean[] = [];
  /** A die of this throw has already lit every bulb. */
  private flared = false;
  private readonly touchdown: Touchdown;
  /** The pen each die tows: where it is, and how far it has been drawn since it last hung a bulb. */
  private readonly penX: Float32Array;
  private readonly penY: Float32Array;
  private readonly penZ: Float32Array;
  private readonly drawn: Float32Array;
  private readonly fresh: boolean[] = [];

  constructor(dice: number) {
    // Bulbs, not soft dots: a disc with a clean rim (particles.ts, FRAGMENT_BULB).
    this.pool = new ParticlePool(T.particles, 'bulb');
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    this.penX = new Float32Array(dice);
    this.penY = new Float32Array(dice);
    this.penZ = new Float32Array(dice);
    this.drawn = new Float32Array(dice);
    for (let i = 0; i < dice; i++) {
      this.sunk.push(false);
      this.landed.push(false);
      this.fresh.push(true);
    }
  }

  /** A throw: every die is out of the pit as it leaves the hand. */
  thrown(): void {
    this.touchdown.reset();
    this.sunk.fill(false);
    this.landed.fill(false);
    this.fresh.fill(true);
    this.flared = false;
  }

  /** Into the pit: the lights go out. A few drift off where it went under. */
  sank(i: number, x: number, z: number): void {
    if (i >= this.sunk.length || this.sunk[i]) return;
    this.sunk[i] = true;
    for (let n = 0; n < T.sinkBulbs; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.15, 0.5);
      this.bulb(
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.12, 0.3), 0, Math.sin(a) * rand(0.12, 0.3),
        rand(0.7, 1.1), T.bulbSize * 0.9, 1.6,
      );
    }
  }

  fishedOut(i: number): void {
    if (i < this.sunk.length) this.sunk[i] = false;
  }

  /** A Carousel die sinks like any other die: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.sunk.length; i++) {
      const d = dice[i];
      if (!d) continue;
      if (d.moving && !this.sunk[i]) {
        // The chase is on the shell: say a die is tumbling, and carouselGlow.ts runs it.
        carouselRolling();
        this.string(i, d);
      } else {
        this.fresh[i] = true;
      }
      // Whatever bulb hangs between the camera and the top of a die that has stopped, or that is down on the
      // floor and tumbling to a stop (its own string, hung as it came in, or the other die's, hung where it flew
      // over) is gone before the roll is read.
      if (!d.moving || this.landed[i]) this.pool.clearOver(d.x, d.y + HALF, d.z, BULB_BERTH, LEAN_FORE, LEAN_SIDE, T.clearSeconds);
      // Where it FIRST comes down, once a throw: a bounce is not a second
      // landing. A die that was slid and never left the floor has no
      // landing, so that one lights up where it stops.
      const event = this.touchdown.check(i, d);
      if (!event || this.sunk[i] || this.landed[i]) continue;
      this.landed[i] = true;
      carouselLanded(!this.flared);
      this.flared = true;
      this.ring(d, event === 'landed' ? 1 : T.ringAtRest);
    }
    this.pool.update(dt, time);
  }

  /** One bulb in the air: the gold disc first, and its warm white heart over it. */
  private bulb(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, drag: number): void {
    this.pool.spawn(Kind.BulbGlow, x, y, z, vx, vy, vz, life, size, size * 0.8, 0, drag);
    this.pool.spawn(Kind.BulbHeart, x, y, z, vx, vy, vz, life, size * T.heartShare, size * T.heartShare * 0.7, 0, drag);
  }

  /**
   * The string of lights. Each die tows a pen on a line `trailLine`
   * long: when the die is further from the pen than that, the pen is
   * drawn straight toward the die until the line is just taut again,
   * and it hangs a bulb for every `trailGap` it is drawn. A pen is
   * never pushed, so a die that turns straight back passes over its
   * pen without it hanging anything; and the line is measured along
   * the floor, so a die falling straight down hangs nothing over
   * itself.
   */
  private string(i: number, d: DieSample): void {
    if (this.fresh[i]) {
      this.fresh[i] = false;
      this.penX[i] = d.x;
      this.penY[i] = d.y;
      this.penZ[i] = d.z;
      this.drawn[i] = 0;
    }
    const line = HALF * T.trailLine;
    const mx = d.x - this.penX[i];
    const my = d.y - this.penY[i];
    const mz = d.z - this.penZ[i];
    // The line is measured ALONG THE FLOOR: a die that drops straight down draws nothing after it, so no bulb is
    // ever hung in the air above a die. The pen climbs and falls with the die as it is drawn.
    const far = Math.hypot(mx, mz);
    if (far <= line) return;
    const pull = far - line;
    const ux = mx / far;
    const uy = my / far;
    const uz = mz / far;
    // Bulbs are hung along this frame's pull, each at its own place, not all at the end of it.
    let owed = this.drawn[i] + pull;
    let hung = 0;
    while (owed >= T.trailGap && hung < T.trailMostAFrame) {
      owed -= T.trailGap;
      const back = pull - owed;
      // Never lower than a bulb's own width off the floor.
      const y = Math.max(T.bulbSize * 0.5, this.penY[i] + uy * back);
      this.bulb(this.penX[i] + ux * back, y, this.penZ[i] + uz * back, 0, 0, 0, T.trailSeconds, T.bulbSize, 0);
      hung++;
    }
    this.drawn[i] = Math.min(owed, T.trailGap);
    this.penX[i] += ux * pull;
    this.penY[i] += uy * pull;
    this.penZ[i] += uz * pull;
  }

  /**
   * The ring: lights all round the foot of the die, lit at once, that
   * open outward along the floor and twinkle out. Evenly spaced, like
   * the bulbs on the die. Every one starts outside the die, low, and
   * leaves it; none has any push but outward, so none comes back over
   * the top. `strength` is 1 for a landing; a die that only slid to a
   * stop has a smaller ring.
   */
  private ring(d: DieSample, strength: number): void {
    const count = Math.round(T.ringCount * (0.5 + 0.5 * strength));
    const turn = Math.random() * Math.PI * 2;
    for (let n = 0; n < count; n++) {
      const a = turn + (n / count) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const start = HALF * T.ringStart;
      const speed = T.ringSpeed * (0.6 + 0.4 * strength);
      this.bulb(d.x + cx * start, T.ringHeight, d.z + cz * start, cx * speed, 0, cz * speed, T.ringSeconds * rand(0.85, 1.1), T.ringSize, T.ringDrag);
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
