import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The Big Top dice: a trail of confetti behind a die while it rolls,
 * and a confetti pop where it lands, the way a party popper goes off:
 * up and out from round its foot, then fluttering down. The level 12
 * Gold die of the season "Big Top & Boardwalk"
 * (docs/seasons-3-to-8.md), built 13 Dec 2026.
 *
 * The shell is the tent (paintCircus.ts). What this file draws is what
 * LEAVES the die: the confetti. It is three colors of paper, rose,
 * aqua and sky, dealt in turn so no handful is all one color. They are
 * soft party colors and each is far from every face (the nearest is
 * rose, 46 ΔLab from Red): no red, no yellow, no orange, no green. A
 * piece COVERS rather than glows, so it shows on a pale board as well
 * as a dark one, and it is big enough to be seen on a phone. Each piece
 * is a STRIP OF PAPER, not a soft dot (as dots it read as soap
 * bubbles): the pool is a `'paper'` pool (particles.ts), which draws a
 * flat strip that spins and tips over as it falls, and lays what comes
 * down on the floor flat until it fades.
 *
 * It is SILENT. The plan's drum-roll is "optional" and would be the
 * first sound made for one die; that is the owner's decision.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the pit the
 * party is over: a few pieces drift off and that die sheds no more
 * until it is fished out, or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. Nothing is shed by a die that is
 * only sitting there. The trail is laid only by a die that is moving,
 * BEHIND it, and falls. The pop is born outside the foot of a die that
 * has just come down and flies outward, never inward. And paper hangs
 * in the air where it was thrown, which may be over the OTHER die,
 * already at rest: whatever is in the camera's line to the top of a die
 * that has stopped is gone in five frames (clearOver, as the Raindrop
 * and Dragon dice do it). So nothing lies over the face that is the
 * roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.circus;
const HALF = TUNING.dieSize / 2;
/** The three papers, dealt in turn. */
const PAPER = [Kind.ConfettiRose, Kind.ConfettiAqua, Kind.ConfettiSky] as const;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceButterfly.ts, and held against it by tests/diceCircus.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** Confetti keeps this far from the middle of the top of a die at rest: the face, and the width of a piece. */
const PAPER_BERTH = HALF * 1.25;

export class DiceCircus implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** In the pit: no confetti from it until it is fished out. */
  readonly sunk: boolean[] = [];
  /** Has come down since it was thrown: it has had its pop, and a bounce brings no more. */
  private readonly landed: boolean[] = [];
  private readonly touchdown: Touchdown;
  /** Where each die was when it last shed, how much it is owed, and which way it was last heading. */
  private readonly lastX: Float32Array;
  private readonly lastZ: Float32Array;
  private readonly owed: Float32Array;
  private readonly headX: Float32Array;
  private readonly headZ: Float32Array;
  private readonly fresh: boolean[] = [];
  /** Which paper is dealt next. */
  private deal = 0;

  constructor(dice: number) {
    this.pool = new ParticlePool(T.particles, 'paper');
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    this.lastX = new Float32Array(dice);
    this.lastZ = new Float32Array(dice);
    this.owed = new Float32Array(dice);
    this.headX = new Float32Array(dice).fill(1);
    this.headZ = new Float32Array(dice);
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
  }

  /** Into the pit: the party is over. A few pieces drift off where it went under. */
  sank(i: number, x: number, z: number): void {
    if (i >= this.sunk.length || this.sunk[i]) return;
    this.sunk[i] = true;
    for (let n = 0; n < T.sinkPieces; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.12, 0.5);
      const size = T.trailSize * rand(0.85, 1.1);
      this.pool.spawn(
        this.paper(),
        x + Math.cos(a) * r, WATER_Y + 0.02, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.12, 0.35), 0, Math.sin(a) * rand(0.12, 0.35),
        rand(0.8, 1.3), size, size * 0.8, 0, 1.8,
      );
    }
  }

  fishedOut(i: number): void {
    if (i < this.sunk.length) this.sunk[i] = false;
  }

  /** A Big Top die sinks like any other die: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.sunk.length; i++) {
      const d = dice[i];
      if (!d) continue;
      if (d.moving && !this.sunk[i]) {
        this.trail(i, d, dt);
      } else {
        this.fresh[i] = true;
        // Whatever paper is between the camera and the top of a die that has stopped (its own pop, or the other
        // die's trail, hanging where it flew over) is gone before the roll is read.
        if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, PAPER_BERTH, LEAN_FORE, LEAN_SIDE, T.clearSeconds);
      }
      // Where it FIRST comes down, once a throw: a bounce is not a second
      // pop. A die that was slid and never left the floor has no landing,
      // so that one has a small pop where it stops, kept below its top.
      const event = this.touchdown.check(i, d);
      if (!event || this.sunk[i] || this.landed[i]) continue;
      this.landed[i] = true;
      this.pop(d, event === 'landed' ? 1 : T.popAtRest);
    }
    this.pool.update(dt, time);
  }

  /** The next paper: rose, aqua, sky, and round again. */
  private paper(): Kind {
    this.deal = (this.deal + 1) % PAPER.length;
    return PAPER[this.deal];
  }

  /**
   * The trail. Paper is shed BY DISTANCE: a piece for every so far the
   * die has gone, so the trail is as thick however fast the die is
   * thrown; a die that tumbles on the spot sheds a slow few as well.
   * Each piece is left behind the die, somewhere across its width,
   * with a little of a toss, and flutters down.
   */
  private trail(i: number, d: DieSample, dt: number): void {
    if (this.fresh[i]) {
      this.fresh[i] = false;
      this.lastX[i] = d.x;
      this.lastZ[i] = d.z;
      this.owed[i] = 0;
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
    this.owed[i] += went / T.trailGap + dt * T.trailIdleRate;
    const hx = this.headX[i];
    const hz = this.headZ[i];
    const count = Math.min(T.trailMostAFrame, Math.floor(this.owed[i]));
    for (let n = 0; n < count; n++) {
      // How far back along this frame's step the piece belongs, and where across the die's width.
      const back = HALF * T.trailBehind + (went * n) / count + rand(0, 0.12);
      const out = rand(-1, 1) * HALF * T.trailSpread;
      const x = d.x - hx * back - hz * out;
      const z = d.z - hz * back + hx * out;
      // A die down on the floor sheds low: none of its paper is ever as high as its top.
      const y = Math.max(0.07, d.y + rand(-0.75, 0.45) * HALF);
      const size = T.trailSize * rand(0.8, 1.2);
      // Tossed a little: sideways, and up or down. Never forward, where the die is going.
      this.pool.spawn(
        this.paper(),
        x, y, z,
        -hx * rand(0, 0.5) - hz * rand(-0.55, 0.55), rand(-0.1, 0.9), -hz * rand(0, 0.5) + hx * rand(-0.55, 0.55),
        T.trailSeconds * rand(0.8, 1.2), size, size * 0.75, -T.flutterFall, 2.4,
      );
    }
    this.owed[i] -= count;
    if (this.owed[i] > 1) this.owed[i] = 1;
  }

  /**
   * The pop: a handful of paper thrown up and out from all round the
   * foot of the die, like a party popper going off under it. Every piece
   * starts outside the die and leaves it; the push outward is always
   * more than the scatter sideways, so none comes back over the top.
   * `strength` is 1 for a landing; a die that only slid to a stop has a
   * smaller one that stays below its top.
   */
  private pop(d: DieSample, strength: number): void {
    const count = Math.round(T.popCount * (0.5 + 0.5 * strength));
    const turn = Math.random() * Math.PI * 2;
    for (let n = 0; n < count; n++) {
      const a = turn + ((n + rand(-0.4, 0.4)) / count) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const start = HALF * T.popStart * rand(1, 1.25);
      // Two throws in one handful: most of it up and out, the rest low and wide along the floor.
      const high = n % 3 !== 0;
      const outward = T.popSpeed * (high ? rand(0.55, 1) : rand(1, 1.5));
      const rise = T.popRise * strength * (high ? rand(0.6, 1) : rand(0.15, 0.4));
      const side = rand(-0.3, 0.3);
      const size = T.popSize * rand(0.8, 1.2);
      this.pool.spawn(
        this.paper(),
        d.x + cx * start, rand(0.07, 0.2), d.z + cz * start,
        cx * outward - cz * side, rise, cz * outward + cx * side,
        T.popSeconds * rand(0.75, 1.15), size, size * 0.75, -T.popFall, 1.5,
      );
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
