import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The event gem dice: Emerald, Obsidian, Tiger's Eye, Labradorite,
 * Turquoise and Garnet (24 Dec 2026). David: new dice should move, as
 * the fire and the fish do. These are polished stones, so what moves is
 * their light: glints thrown off a rolling die in the stone's own
 * color, a burst round the foot where one lands, and a slow trickle of
 * them round the foot of one at rest.
 *
 * One class, six stones. Each has its own color (particles.ts, kinds
 * 80-85) and its own way of moving (TUNING.gems): the emerald's glints
 * float up, the obsidian's are flung out and fall, the turquoise's are
 * big slow bubbles of light, the garnet's rise like embers.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the pit a die
 * sheds nothing until it is fished out, and sheds again on the next throw.
 *
 * NEVER OVER THE TOP FACE AT REST. Glints come off the shell only while
 * a die is tumbling; at rest they are born round the foot, outside the
 * silhouette and below the top, moving outward.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const G = TUNING.gems;
const HALF = TUNING.dieSize / 2;

export type GemId = 'emerald' | 'obsidian' | 'tigereye' | 'labradorite' | 'turquoise' | 'garnet';

const KIND: Record<GemId, number> = {
  emerald: Kind.GemEmerald,
  obsidian: Kind.GemObsidian,
  tigereye: Kind.GemTigerEye,
  labradorite: Kind.GemLabradorite,
  turquoise: Kind.GemTurquoise,
  garnet: Kind.GemGarnet,
};

interface Stone {
  debt: number;
  restDebt: number;
  sunk: boolean;
}

export class DiceGem implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  readonly stones: Stone[] = [];
  private readonly touchdown: Touchdown;
  private readonly spot = new THREE.Vector3();
  private readonly kind: number;

  constructor(dice: number, private readonly gem: GemId) {
    this.kind = KIND[gem];
    this.pool = new ParticlePool(G.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) this.stones.push({ debt: 0, restDebt: 0, sunk: false });
  }

  thrown(): void {
    this.touchdown.reset();
    for (const s of this.stones) s.sunk = false;
  }

  /** Into the pit: a few glints drift off the surface, then nothing until it is fished out. */
  sank(i: number, x: number, z: number): void {
    const s = this.stones[i];
    if (!s || s.sunk) return;
    s.sunk = true;
    for (let n = 0; n < 8; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.1, 0.5);
      this.pool.spawn(
        this.kind as never,
        x + Math.cos(a) * r, WATER_Y + 0.04, z + Math.sin(a) * r,
        Math.cos(a) * rand(0.1, 0.3), 0.05, Math.sin(a) * rand(0.1, 0.3),
        rand(0.8, 1.3), G.size[this.gem], 0.02, 0.3, 1.5,
      );
    }
  }

  fishedOut(i: number): void {
    const s = this.stones[i];
    if (s) s.sunk = false;
  }

  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.stones.length; i++) {
      const s = this.stones[i];
      const d = dice[i];
      if (!d) continue;
      this.shed(s, d, dt);
      this.landing(i, s, d);
    }
    this.pool.update(dt, time);
  }

  /** Glints off a tumbling die, born on the shell; round the foot of one at rest. */
  private shed(s: Stone, d: DieSample, dt: number): void {
    if (s.sunk) {
      s.debt = 0;
      s.restDebt = 0;
      return;
    }
    const gem = this.gem;
    if (d.moving) {
      s.restDebt = 0;
      s.debt += G.rate[gem] * dt;
      while (s.debt >= 1) {
        s.debt -= 1;
        const p = this.spot;
        p.set(rand(-1, 1) * HALF, rand(-1, 1) * HALF, rand(-1, 1) * HALF);
        p.setComponent(Math.floor(Math.random() * 3), (Math.random() < 0.5 ? -1 : 1) * HALF * 1.02);
        p.applyQuaternion(d.quaternion);
        p.x += d.x; p.y += d.y; p.z += d.z;
        if (p.y < 0.05) p.y = 0.05;
        const f = G.flung[gem];
        this.pool.spawn(
          this.kind as never,
          p.x, p.y, p.z,
          d.vx * 0.25 + rand(-f, f), d.vy * 0.15 + rand(-0.1, 0.5), d.vz * 0.25 + rand(-f, f),
          rand(0.7, 1.2) * G.life[gem], G.size[gem] * rand(0.8, 1.2), 0.02, G.lift[gem], 0.8,
        );
      }
      return;
    }
    s.debt = 0;
    s.restDebt += G.restRate[gem] * dt;
    while (s.restDebt >= 1) {
      s.restDebt -= 1;
      const a = Math.random() * Math.PI * 2;
      const r = HALF * rand(1.6, 1.9);
      this.pool.spawn(
        this.kind as never,
        d.x + Math.cos(a) * r, rand(0.05, 0.35), d.z + Math.sin(a) * r,
        Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15,
        G.life[gem], G.size[gem], 0.02, G.lift[gem] * 0.5, 1.2,
      );
    }
  }

  /** Where a die lands: a ring of glints thrown out round its foot. */
  private landing(i: number, s: Stone, d: DieSample): void {
    const event = this.touchdown.check(i, d);
    if (!event || s.sunk) return;
    const strength = event === 'landed' ? 1 : 0.5;
    const n = Math.round(G.burst * strength);
    const gem = this.gem;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rand(-0.2, 0.2);
      const r = HALF * rand(1.05, 1.25);
      this.pool.spawn(
        this.kind as never,
        d.x + Math.cos(a) * r, 0.08, d.z + Math.sin(a) * r,
        Math.cos(a) * rand(0.8, 1.6) * strength, rand(0.4, 1.0), Math.sin(a) * rand(0.8, 1.6) * strength,
        rand(0.5, 0.9) * G.life[gem], G.size[gem] * 1.3, 0.02, G.lift[gem], 1.8,
      );
    }
  }

  dispose(): void {
    this.pool.dispose();
  }
}
