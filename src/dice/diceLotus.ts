import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import type { ObstaclePlacement } from '../game/obstacles';
import { overMoat, Touchdown } from './groundMarks';
import { rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { LOTUS_ATLAS, lotusAtlas } from './lotusPetal';

/**
 * The Lotus dice: a few lotus petals drifting off behind them as they
 * roll, and where one lands a lotus that blooms open on the floor beside
 * it, lies there a moment and fades. The level 20 Free-row die of the
 * season "Bamboo & Blossom" (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * The shell is the lotus petals round every colour (paintLotus.ts); this
 * is the part that moves. A petal has a SHAPE, and the soft round dot
 * the particle pool draws is not one, so every petal here is a thin
 * strip bent along its length, wearing the petal picture lotusPetal.ts
 * keeps, the same petal that lies round the colours on the shell and in
 * the middle of the shelf card. And a flower that BLOOMS has to open: its
 * petals are hinged at the heart of it, stand up shut like a bud and fall
 * open ring by ring, so they are strips too, and the bend of each is
 * worked out every frame.
 *
 * ALL OF IT IS ONE MESH. Every strip of every drifting petal, every
 * flower and the shadow under each, lives in one buffer that is rewritten
 * as it moves and drawn in one call: a fixed handful, all built once,
 * here, hidden until wanted, and when more are asked for than there are
 * the oldest is used again. Nothing is allocated while the dice roll.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the pit a die
 * leaves three petals floating where it went under and sheds nothing
 * more until it is fished out or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. The face on top is the roll. A flower
 * lies on the floor beside the die and no higher than half the die; the
 * petals kicked up where it lands start low beside it; and a petal that
 * drifted off in the air and would come between the camera and the top
 * of a die that is down is not drawn while it would.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.lotus;
const HALF = TUNING.dieSize / 2;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here and held against
 * cameraFit.ts by tests/diceLotus.test.ts, on every shape of screen.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** From the middle of a drifting petal to either end of it, in world units. */
const PETAL_REACH = T.petalLength * 0.56;
/** How far a flower's open petals reach from its middle, and where its middle lies from the die's. */
const FLOWER_REACH = T.bloomLength * 1.08;
/*
  Beyond the die's corners (0.64 from its middle, whichever way it has
  turned) by the whole of the longest petal, heel and all: at 0.8 of the
  reach from the die's side, as first built, the petals stood up to 0.15
  into the die.
*/
const FLOWER_AWAY = HALF * 1.42 + FLOWER_REACH * 1.12;
/**
 * A die down on the floor this near to the middle of a flower is standing
 * in it, its petals through its sides: the flower goes. Nearer than a
 * flower is ever opened beside its own die, so that one is left alone.
 */
const FLOWER_CROWD = HALF * 1.1 + FLOWER_REACH * 0.55;
/** The floor of the board a petal keeps to, and a flower keeps to, in from the walls. */
const ROOM_X = TUNING.tray.innerWidth / 2 - PETAL_REACH * 1.1;
const ROOM_Z = TUNING.tray.innerDepth / 2 - PETAL_REACH * 1.1;
const FLOWER_ROOM_X = TUNING.tray.innerWidth / 2 - FLOWER_REACH;
const FLOWER_ROOM_Z = TUNING.tray.innerDepth / 2 - FLOWER_REACH;
/** Where a drifting petal leaves a die from: beyond its corners, whichever way it has turned (they reach 0.64). */
const START = HALF * 1.75;
/** How high a petal lying on the floor is drawn: clear of the floor. */
const FLOOR_Y = 0.02;

/** What a petal is doing. */
export const PETAL_IDLE = 0;
/** In the air: drifted off a rolling die, or kicked up where one landed. */
export const PETAL_FLYING = 1;
/** Floating where a die went under. */
export const PETAL_AFLOAT = 2;

/** One drifting petal. Every number it needs is here, so nothing is made while the dice roll. */
export interface Drift {
  mode: number;
  /** The die it came off. */
  die: number;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** How hard it falls, in world units a second each second. */
  fall: number;
  /** Which way it points (about the upright), and how fast that turns. */
  heading: number;
  turn: number;
  /** Its roll about its own length, as it tumbles, and its tilt nose-up. */
  roll: number;
  spin: number;
  pitch: number;
  /** Where it is in its own flutter, and how fast it flutters. */
  flutter: number;
  flutterRate: number;
  /** How deep a pink it is, 0..1: no two are one pink, and a deeper one shows on a pale floor. */
  pink: number;
}

/** One flower, in whatever stage of opening it is. */
export interface Bloom {
  active: boolean;
  /** The die it opened beside. */
  die: number;
  age: number;
  life: number;
  /** Seconds it takes to fade at the end of its life. */
  fade: number;
  x: number;
  z: number;
  heading: number;
}

interface Garden {
  shedDebt: number;
  /** Under the water: nothing shed until it is fished out. */
  sunk: boolean;
}

/** A rectangle of the picture sheet, in texels. */
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A flower is a shadow, eight outer petals, five inner petals and a seed pod. */
const OUTER = 8;
const INNER = 5;
const PER_FLOWER = 1 + OUTER + INNER + 1;
/** The strips of a flower, and which of them are its outer petals (the shadow is the first): for the tests. */
export const FLOWER_STRIPS = PER_FLOWER;
export const FLOWER_OUTER_PETALS = OUTER;

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Fast at the start and slowing: how a bud opens. */
const easeOut = (t: number) => 1 - (1 - clamp(t, 0, 1)) * (1 - clamp(t, 0, 1)) * (1 - clamp(t, 0, 1));

export class DiceLotus implements DieEffect {
  readonly group = new THREE.Group();
  /** Every drifting petal there will ever be. */
  readonly drifts: Drift[] = [];
  /** Every flower there will ever be. */
  readonly blooms: Bloom[] = [];
  readonly gardens: Garden[] = [];
  private readonly touchdown: Touchdown;
  private readonly petalGeometry: THREE.BufferGeometry;
  private readonly petalTexture: THREE.DataTexture;
  private readonly petalMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly mesh: THREE.Mesh;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  /** Each strip: how far along the petal's own frame it runs, and how wide it is for its length. */
  private readonly rowFrom: Float32Array;
  private readonly rowTo: Float32Array;
  private readonly span: Float32Array;
  private readonly flowerBase: number;
  /** Each flower petal's own size and turn, drawn once so no two flowers are alike. */
  private readonly jitter: Float32Array;
  private readonly row = new Float32Array(9);
  private next = 0;
  private nextBloom = 0;
  /** Is anything drawn that must be wiped when it is gone? */
  private dirty = false;

  constructor(dice: number, private readonly moat: ObstaclePlacement | null) {
    this.touchdown = new Touchdown(dice);
    for (let i = 0; i < dice; i++) this.gardens.push({ shedDebt: 0, sunk: false });
    // One spare for each die: the oldest flower of a die is hurried out while the next opens, so nothing pops.
    const slots = dice * (T.blooms + 1);
    this.flowerBase = T.petals;
    const strips = T.petals + slots * PER_FLOWER;
    this.positions = new Float32Array(strips * 6 * 3);
    this.colors = new Float32Array(strips * 6 * 4);
    this.rowFrom = new Float32Array(strips);
    this.rowTo = new Float32Array(strips);
    this.span = new Float32Array(strips);
    this.jitter = new Float32Array(Math.max(1, slots) * (OUTER + INNER) * 3);
    for (let k = 0; k < this.jitter.length; k++) this.jitter[k] = Math.random();

    /*
      Every strip is three rows of two vertices, so it can be bent at the
      middle, and wears one of three pictures on the one sheet: a petal, a
      seed pod, or the shadow under a flower.
    */
    const uvs = new Float32Array(strips * 6 * 2);
    const index = new Uint16Array(strips * 12);
    const { width: W, height: H, petal, pod, shadow } = LOTUS_ATLAS;
    for (let q = 0; q < strips; q++) {
      const flower = q - this.flowerBase;
      const within = flower >= 0 ? flower % PER_FLOWER : -1;
      let r: Rect = petal;
      let from: number = petal.from;
      let to: number = petal.to;
      let span: number = petal.half;
      if (within === 0 || within === PER_FLOWER - 1) {
        // The shadow and the pod are squares, laid flat along their own length.
        r = within === 0 ? shadow : pod;
        from = 0;
        to = 1;
        span = 0.5;
      }
      this.rowFrom[q] = from;
      this.rowTo[q] = to;
      this.span[q] = span;
      for (let row = 0; row < 3; row++) {
        for (let side = 0; side < 2; side++) {
          const v = q * 6 + row * 2 + side;
          uvs[v * 2] = (r.x + (side ? r.w : 0)) / W;
          uvs[v * 2 + 1] = (r.y + (r.h * row) / 2) / H;
        }
      }
      for (let seg = 0; seg < 2; seg++) {
        const a = q * 6 + seg * 2;
        const o = q * 12 + seg * 6;
        index.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], o);
      }
    }
    this.petalGeometry = new THREE.BufferGeometry();
    this.petalGeometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.petalGeometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 4).setUsage(THREE.DynamicDrawUsage));
    this.petalGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.petalGeometry.setIndex(new THREE.BufferAttribute(index, 1));
    /*
      The picture is lotusPetal.ts's, painted once for the whole run of
      the app; the texture here only wraps those bytes, so building this
      effect paints nothing, and disposing of it frees its own.
    */
    this.petalTexture = new THREE.DataTexture(lotusAtlas(), W, H);
    this.petalTexture.magFilter = THREE.LinearFilter;
    this.petalTexture.minFilter = THREE.LinearFilter;
    this.petalTexture.colorSpace = THREE.SRGBColorSpace;
    this.petalTexture.needsUpdate = true;
    this.petalMaterials.push(
      new THREE.MeshBasicMaterial({
        map: this.petalTexture,
        vertexColors: true,
        transparent: true,
        alphaTest: 0.02,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
        // A petal lying on the floor is a hair above it: pulled toward the
        // camera in depth too, so it never flickers through the stone.
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    this.mesh = new THREE.Mesh(this.petalGeometry, this.petalMaterials[0]);
    this.mesh.renderOrder = 11;
    // The strips wander all over the board; culling them by the bounds the geometry was built with would blink them out.
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    for (let k = 0; k < T.petals; k++) {
      this.drifts.push({
        mode: PETAL_IDLE, die: 0, age: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0,
        heading: 0, turn: 0, roll: 0, spin: 0, pitch: 0, flutter: 0, flutterRate: 0, pink: 0,
      });
    }
    for (let k = 0; k < slots; k++) this.blooms.push({ active: false, die: 0, age: 0, life: 1, fade: 0, x: 0, z: 0, heading: 0 });
    this.clear();
  }

  /** A throw: dry again, and whatever lay round the dice from the last one goes. */
  thrown(): void {
    this.touchdown.reset();
    for (const g of this.gardens) {
      g.sunk = false;
      g.shedDebt = 0;
    }
    for (const b of this.blooms) if (b.active) this.hurry(b);
  }

  /** Into the pit: three petals float where it went under, and nothing more. */
  sank(i: number, x: number, z: number): void {
    const g = this.gardens[i];
    if (!g || g.sunk) return;
    g.sunk = true;
    for (const b of this.blooms) if (b.active && b.die === i) this.hurry(b);
    for (let n = 0; n < T.farewell; n++) {
      const a = (n / T.farewell) * Math.PI * 2 + rand(-0.5, 0.5);
      const d = rand(0.2, 0.45);
      const p = this.take(PETAL_AFLOAT, i);
      p.life = rand(0.9, 1.3);
      p.x = x + Math.cos(a) * d;
      p.y = WATER_Y + 0.02 + n * 0.003;
      p.z = z + Math.sin(a) * d;
      p.vx = Math.cos(a) * rand(0.12, 0.3);
      p.vz = Math.sin(a) * rand(0.12, 0.3);
      p.heading = Math.random() * Math.PI * 2;
      p.turn = rand(-1.2, 1.2);
    }
  }

  fishedOut(i: number): void {
    const g = this.gardens[i];
    if (g) g.sunk = false;
  }

  /** A lotus die sinks like any other: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, _time: number, dice: readonly DieSample[], _pointScale?: number): void {
    for (let i = 0; i < this.gardens.length; i++) {
      const g = this.gardens[i];
      const d = dice[i];
      if (!d) continue;
      this.shed(i, g, d, dt);
      const event = this.touchdown.check(i, d);
      if (!event || g.sunk) continue;
      if (event === 'landed') {
        this.kickUp(i, d);
        this.bloomBeside(i, d, dice, true);
      } else {
        this.bloomBeside(i, d, dice, false);
      }
    }
    /*
      NOTHING LEFT UNDER A DIE, WHICHEVER DIE IT IS. A flower opens beside
      the die that landed, clear of the other as it stood then; but that
      die may slide on, or the other roll in afterwards, and stop in the
      flower with petals through its sides and round its colours. A die
      down on the floor that near to a flower hurries it out (what
      pool.clearOver is to the dice that shed specks), and if it is the
      flower's own die, coming to rest opens another beside it.
    */
    for (const b of this.blooms) {
      if (!b.active) continue;
      for (let j = 0; j < dice.length; j++) {
        const d = dice[j];
        if (d.y - HALF < 0.3 && Math.hypot(b.x - d.x, b.z - d.z) < FLOWER_CROWD) this.hurry(b);
      }
    }
    let live = false;
    for (const p of this.drifts) if (p.mode !== PETAL_IDLE) live = true;
    for (const b of this.blooms) if (b.active) live = true;
    if (!live) {
      // The last of it has gone: wipe the buffer once, and then cost nothing.
      if (this.dirty) this.clear();
      return;
    }
    this.dirty = true;
    this.colors.fill(0);
    for (let q = 0; q < this.drifts.length; q++) this.moveDrift(this.drifts[q], q, dt, dice);
    for (let s = 0; s < this.blooms.length; s++) this.moveBloom(this.blooms[s], s, dt);
    (this.petalGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.petalGeometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  /** How many petals can be seen right now: for the tests. */
  showing(mode?: number): number {
    let n = 0;
    for (const p of this.drifts) if (p.mode !== PETAL_IDLE && (mode === undefined || p.mode === mode)) n++;
    return n;
  }

  /** How many strips the one buffer holds, all there will ever be: for the tests. */
  petalStripCount(): number {
    return this.span.length;
  }

  /** How many flowers are out right now: for the tests. */
  flowers(): number {
    let n = 0;
    for (const b of this.blooms) if (b.active) n++;
    return n;
  }

  /** The highest point any strip of this effect is drawn at, over all that can be seen (the flowers' only, if asked): for the tests. */
  highestStrip(flowersOnly = false): number {
    let top = 0;
    for (let q = flowersOnly ? this.flowerBase : 0; q < this.span.length; q++) {
      if (this.colors[q * 24 + 3] <= 0.01) continue;
      for (let v = 0; v < 6; v++) top = Math.max(top, this.positions[(q * 6 + v) * 3 + 1]);
    }
    return top;
  }

  /** Every strip that is drawn now, as the middle of it (the flowers' only, if asked): for the tests. */
  visibleStrips(flowersOnly = false): { x: number; y: number; z: number; q: number }[] {
    const out: { x: number; y: number; z: number; q: number }[] = [];
    for (let q = flowersOnly ? this.flowerBase : 0; q < this.span.length; q++) {
      if (this.colors[q * 24 + 3] <= 0.01) continue;
      let x = 0;
      let y = 0;
      let z = 0;
      for (let v = 0; v < 6; v++) {
        x += this.positions[(q * 6 + v) * 3] / 6;
        y += this.positions[(q * 6 + v) * 3 + 1] / 6;
        z += this.positions[(q * 6 + v) * 3 + 2] / 6;
      }
      out.push({ x, y, z, q });
    }
    return out;
  }

  /** A drifting petal to use: one that is idle, or else the one used longest ago. */
  private take(mode: number, die: number): Drift {
    let p = this.drifts[this.next];
    for (let k = 0; k < this.drifts.length; k++) {
      const at = this.drifts[(this.next + k) % this.drifts.length];
      if (at.mode === PETAL_IDLE) {
        p = at;
        this.next = (this.next + k) % this.drifts.length;
        break;
      }
    }
    this.next = (this.next + 1) % this.drifts.length;
    p.mode = mode;
    p.die = die;
    p.age = 0;
    p.life = 1;
    p.vx = p.vy = p.vz = 0;
    p.fall = 0;
    p.turn = 0;
    p.roll = 0;
    p.spin = 0;
    p.pitch = 0;
    p.flutter = Math.random() * Math.PI * 2;
    p.flutterRate = rand(5, 8);
    p.pink = rand(0.35, 1);
    return p;
  }

  /** A flower is wanted gone: it fades from now, in a quarter of a second. */
  private hurry(b: Bloom): void {
    if (b.age >= b.life - b.fade) return;
    b.fade = 0.25;
    b.life = b.age + b.fade;
  }

  /**
   * Petals off a tumbling die: each leaves from BEHIND it, the side it is
   * travelling away from, and is left hanging there, fluttering, and
   * sinks and fades. A die that is slowing sheds fewer.
   *
   * A die down on the floor sheds low: from its trailing flank, below
   * its middle, and thrown no higher than its top.
   */
  private shed(i: number, g: Garden, d: DieSample, dt: number): void {
    if (g.sunk || !d.moving) {
      g.shedDebt = 0;
      return;
    }
    const speed = Math.hypot(d.vx, d.vy, d.vz);
    g.shedDebt += T.shedRate * Math.min(1, speed / T.shedFullSpeed) * dt;
    while (g.shedDebt >= 1) {
      g.shedDebt -= 1;
      const low = d.y - HALF < T.shedSkirt;
      // The way it is going, on the flat; a die falling straight down sheds to any side.
      const flat = Math.hypot(d.vx, d.vz);
      const back = flat > 0.3 ? Math.atan2(-d.vz, -d.vx) + rand(-0.9, 0.9) : Math.random() * Math.PI * 2;
      const out = HALF * rand(1.5, 1.75);
      const p = this.take(PETAL_FLYING, i);
      p.life = T.shedSeconds * rand(0.8, 1.15);
      p.x = d.x + Math.cos(back) * out;
      p.z = d.z + Math.sin(back) * out;
      p.y = low ? Math.max(0.12, d.y + rand(-0.3, -0.05)) : d.y + rand(-0.3, 0.3);
      // Carried along a little, pushed out behind, and tossed up.
      p.vx = d.vx * 0.2 + Math.cos(back) * rand(0.3, 0.8);
      p.vz = d.vz * 0.2 + Math.sin(back) * rand(0.3, 0.8);
      p.vy = low ? rand(0.2, 0.6) : d.vy * 0.15 + rand(0.3, 1.0);
      p.fall = -1.9;
      p.heading = Math.random() * Math.PI * 2;
      p.turn = rand(1.5, 3.5) * (Math.random() < 0.5 ? -1 : 1);
      p.roll = Math.random() * Math.PI * 2;
      p.spin = rand(3, 7) * (Math.random() < 0.5 ? -1 : 1);
      p.pitch = rand(0.1, 0.5);
    }
  }

  /** Where a die lands: a handful of petals kicked up from round its foot, out and over and down. */
  private kickUp(i: number, d: DieSample): void {
    const first = Math.random() * Math.PI * 2;
    for (let n = 0; n < T.burstCount; n++) {
      const a = first + (n / T.burstCount) * Math.PI * 2 + rand(-0.35, 0.35);
      const p = this.take(PETAL_FLYING, i);
      p.life = rand(0.7, 0.95);
      // From beyond the die's corners, whichever way it has turned.
      p.x = d.x + Math.cos(a) * START;
      p.z = d.z + Math.sin(a) * START;
      p.y = rand(0.1, 0.22);
      // Out from the die, and along with it: a die still sliding does not run its own petals down.
      const push = rand(1.4, 2.3);
      p.vx = d.vx * 0.7 + Math.cos(a) * push;
      p.vz = d.vz * 0.7 + Math.sin(a) * push;
      // No higher than a die: 0.22 and this much rise is under its top, petal and all.
      p.vy = rand(0.9, 1.5);
      p.fall = -5;
      p.heading = Math.random() * Math.PI * 2;
      p.turn = rand(2, 5) * (Math.random() < 0.5 ? -1 : 1);
      p.roll = Math.random() * Math.PI * 2;
      p.spin = rand(6, 11) * (Math.random() < 0.5 ? -1 : 1);
      p.pitch = rand(0.2, 0.6);
    }
  }

  /**
   * A flower beside a die. `landed` is the die touching down, which
   * always opens one; coming to rest opens one only if none lies beside
   * it already, so a die that comes down in one place and slides to
   * another still ends with a flower by its side.
   *
   * It lies on the floor of the board, in from the walls; never over
   * the pit; and never where the other die is standing. Of the places
   * round the die that are left it takes one to the side or toward the
   * camera, where the die does not hide it, and not one behind.
   */
  private bloomBeside(i: number, d: DieSample, dice: readonly DieSample[], landed: boolean): void {
    if (!landed) {
      for (const b of this.blooms) {
        if (b.active && b.die === i && Math.hypot(b.x - d.x, b.z - d.z) < T.bloomKeep && b.age < b.life - b.fade) return;
      }
    }
    // No more than the tuned number of flowers to a die: the oldest of its own is hurried out as the next opens.
    let mine = 0;
    let oldest: Bloom | null = null;
    for (const b of this.blooms) {
      if (!b.active || b.die !== i || b.age >= b.life - b.fade) continue;
      mine++;
      if (!oldest || b.age > oldest.age) oldest = b;
    }
    if (mine >= T.blooms && oldest) this.hurry(oldest);
    let bestScore = -Infinity;
    let bx = d.x;
    let bz = d.z;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + rand(-0.12, 0.12);
      const x = d.x + Math.cos(a) * FLOWER_AWAY;
      const z = d.z + Math.sin(a) * FLOWER_AWAY;
      // Toward the camera (+z) and to the sides is good, away from it is not.
      let score = 1.0 + 0.35 * Math.sin(a) - 0.25 * Math.abs(Math.sin(a) - 0.2) + rand(0, 0.25);
      if (Math.abs(x) > FLOWER_ROOM_X || Math.abs(z) > FLOWER_ROOM_Z) score -= 3;
      if (overMoat(this.moat, x, z, FLOWER_REACH * 0.9)) score -= 4;
      for (let j = 0; j < dice.length; j++) {
        if (j !== i && Math.hypot(x - dice[j].x, z - dice[j].z) < HALF * 1.4 + FLOWER_REACH * 0.9) score -= 2;
      }
      if (score > bestScore) {
        bestScore = score;
        bx = x;
        bz = z;
      }
    }
    // Pushed in by a wall it may now be nearer than the die allows: it is set against the board's inside.
    bx = clamp(bx, -FLOWER_ROOM_X, FLOWER_ROOM_X);
    bz = clamp(bz, -FLOWER_ROOM_Z, FLOWER_ROOM_Z);
    // A free place for it, or else the flower that has been out longest.
    let slot = -1;
    for (let k = 0; k < this.blooms.length; k++) {
      const at = (this.nextBloom + k) % this.blooms.length;
      if (!this.blooms[at].active) {
        slot = at;
        break;
      }
    }
    if (slot < 0) {
      slot = 0;
      for (let k = 1; k < this.blooms.length; k++) if (this.blooms[k].age > this.blooms[slot].age) slot = k;
    }
    this.nextBloom = (slot + 1) % this.blooms.length;
    const b = this.blooms[slot];
    b.active = true;
    b.die = i;
    b.age = 0;
    b.fade = T.bloomFade;
    b.life = T.bloomOpen + T.bloomHold + T.bloomFade;
    b.x = bx;
    b.z = bz;
    b.heading = Math.random() * Math.PI * 2;
    // Fresh numbers for this one's petals, so no two flowers open alike.
    for (let k = 0; k < (OUTER + INNER) * 3; k++) this.jitter[slot * (OUTER + INNER) * 3 + k] = Math.random();
  }

  /** One drifting petal, one frame on: where it is, how it lies, and how much of it shows. */
  private moveDrift(p: Drift, q: number, dt: number, dice: readonly DieSample[]): void {
    if (p.mode === PETAL_IDLE) return;
    p.age += dt;
    const u = p.age / p.life;
    if (u >= 1) {
      p.mode = PETAL_IDLE;
      return;
    }
    let opacity = 1;
    let pitch = 0;
    let roll = 0;
    let bend = 0.3;
    if (p.mode === PETAL_FLYING) {
      const slow = Math.exp(-1.5 * dt);
      p.flutter += p.flutterRate * dt;
      // A petal does not fall straight: it sways from side to side as it comes down.
      p.vx = p.vx * slow + Math.cos(p.flutter) * 0.9 * dt;
      p.vz = p.vz * slow + Math.sin(p.flutter * 0.8) * 0.9 * dt;
      p.vy = p.vy * slow + p.fall * dt;
      p.x = clamp(p.x + p.vx * dt, -ROOM_X, ROOM_X);
      p.z = clamp(p.z + p.vz * dt, -ROOM_Z, ROOM_Z);
      p.y += p.vy * dt;
      // Over the pit there is no floor to lie on: it is gone as it reaches
      // the surface. A falling petal is tipped, so its low end touches the
      // water while its middle is still up to half a petal above it; going
      // by the middle alone left a tipped petal lying across the water for
      // a frame or two (about one throw in eighty over a pit, 15 Dec 2026).
      // And one coming down across the pit's rim would hang over the water,
      // so the rim counts as the pit for half a petal's length.
      if (p.y - PETAL_REACH * 0.5 <= WATER_Y + 0.02 && overMoat(this.moat, p.x, p.z, PETAL_REACH * 0.5)) {
        p.mode = PETAL_IDLE;
        return;
      }
      // Down on the floor it stops, and lies flat while it fades.
      const landed = p.y <= FLOOR_Y + 0.02;
      if (landed) {
        p.y = FLOOR_Y + 0.02;
        p.vx = p.vy = p.vz = 0;
        p.spin *= Math.exp(-14 * dt);
        p.turn *= Math.exp(-8 * dt);
        p.roll -= Math.sin(p.roll) * Math.min(1, 12 * dt);
        p.pitch *= Math.exp(-12 * dt);
      }
      p.heading += p.turn * dt;
      p.roll += p.spin * dt;
      pitch = p.pitch;
      roll = landed ? p.roll : p.roll + Math.sin(p.flutter) * 0.5;
      bend = landed ? 0.15 : 0.35 + 0.25 * Math.sin(p.flutter * 1.3);
      opacity = Math.min(1, p.age / 0.05) * (1 - smoothstep(0.6, 1, u));
    } else {
      // Afloat: drifting apart, turning slowly, going.
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.heading += p.turn * dt;
      bend = 0.12;
      opacity = Math.min(1, p.age / 0.1) * (1 - smoothstep(0.45, 1, u));
    }
    /*
      NOTHING BETWEEN THE CAMERA AND THE TOP OF A DIE THAT IS DOWN.
      Only something HIGHER than a die's top can come between that face
      and a camera above it, so a petal whose every part is below it is
      left alone. The camera stands over the near end of the board (+z)
      looking down and away (cameraFit.ts), so the line of sight past a
      higher petal comes down on the level of the die's top somewhere
      between straight under the petal and further from the camera, by
      up to LEAN_FORE for each unit of height, and to either side by up
      to LEAN_SIDE. Where the nearest of those places is within a petal's
      reach of the die, the petal is not drawn.

      From the moment a die is down on the floor, not only once it has
      stopped: a die is thrown from the camera's end of the board, so the
      petals it shed on its way in are left hanging between the camera
      and the very place it lands.
    */
    if (p.mode === PETAL_FLYING) {
      const tips = p.y + PETAL_REACH;
      for (let i = 0; i < dice.length; i++) {
        const d = dice[i];
        if (d.moving && d.y - HALF > T.shedSkirt) continue;
        const above = tips - (d.y + HALF);
        if (above <= 0) continue;
        const dz = p.z - d.z;
        const across = Math.max(0, Math.abs(p.x - d.x) - above * LEAN_SIDE);
        const along = dz > 0 ? Math.max(0, dz - above * LEAN_FORE) : -dz;
        opacity *= smoothstep(0, 0.2, Math.hypot(across, along) - HALF - PETAL_REACH);
      }
    }
    if (opacity <= 0.01) return;
    // Its own way: heading about the upright, tilt nose-up, roll about its own length.
    const cp = Math.cos(pitch);
    const dx = Math.cos(p.heading);
    const dz2 = Math.sin(p.heading);
    const fx = dx * cp;
    const fy = Math.sin(pitch);
    const fz = dz2 * cp;
    const bx = dz2;
    const bz = -dx;
    // The way it faces before it rolls (forward cross right), and then its right-hand side rolled about its length.
    const nx0 = fy * bz;
    const ny0 = fz * bx - fx * bz;
    const nz0 = -fy * bx;
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const rx = bx * cr + nx0 * sr;
    const ry = ny0 * sr;
    const rz = bz * cr + nz0 * sr;
    const L = T.petalLength;
    const shade = 0.84 + 0.16 * Math.abs(fx * rz - fz * rx);
    this.strip(q, p.x - fx * L * 0.5, p.y - fy * L * 0.5, p.z - fz * L * 0.5, fx, fy, fz, rx, ry, rz, L, bend, shade, opacity, p.pink);
  }

  /** One flower, one frame on: its shadow, its petals ring by ring as far as they have opened, and its heart. */
  private moveBloom(b: Bloom, slot: number, dt: number): void {
    if (!b.active) return;
    b.age += dt;
    if (b.age >= b.life) {
      b.active = false;
      return;
    }
    const opacity = Math.min(1, b.age / 0.08) * (1 - smoothstep(b.life - b.fade, b.life, b.age));
    const base = this.flowerBase + slot * PER_FLOWER;
    const L = T.bloomLength;
    const turned = b.heading + b.age * 0.1;
    // How far the flower has come on, 0 shut, 1 wide: the outer ring first, the heart a beat behind.
    const outerOpen = easeOut(b.age / T.bloomOpen);
    const innerOpen = easeOut((b.age - 0.1) / T.bloomOpen);
    const heartOpen = easeOut((b.age - 0.18) / T.bloomOpen);
    const grow = lerp(0.62, 1, outerOpen);
    // The shadow, flat on the floor, spreading as the flower does.
    const shadowSize = FLOWER_REACH * 2.5 * lerp(0.5, 1, outerOpen);
    this.strip(base, b.x, FLOOR_Y, b.z - shadowSize * 0.5, 0, 0, 1, 1, 0, 0, shadowSize, 0, 1, opacity * smoothstep(0, 0.4, outerOpen));
    const jit = slot * (OUTER + INNER) * 3;
    for (let k = 0; k < OUTER + INNER; k++) {
      const outer = k < OUTER;
      const j = k - (outer ? 0 : OUTER);
      const open = outer ? outerOpen : innerOpen;
      const turn = turned + (outer ? (j / OUTER) * Math.PI * 2 + (this.jitter[jit + k * 3] - 0.5) * 0.35 : ((j + 0.5) / INNER) * Math.PI * 2 + (this.jitter[jit + k * 3] - 0.5) * 0.3);
      const length = L * (outer ? 1 : 0.62) * grow * (0.9 + this.jitter[jit + k * 3 + 1] * 0.2);
      // Stood up and cupped shut, and fallen open, a little cupped still: the heart stays cupped most.
      const pitchA = outer ? lerp(1.5, 0.28, open) : lerp(1.52, 0.78, open);
      const bend = outer ? lerp(0.95, -0.1 + this.jitter[jit + k * 3 + 2] * 0.15, open) : lerp(0.8, 0.45, open);
      const cp = Math.cos(pitchA);
      const sp = Math.sin(pitchA);
      const rdx = Math.cos(turn);
      const rdz = Math.sin(turn);
      const heel = L * (outer ? 0.1 : 0.05) * grow;
      // Its right-hand side is along the ring, and the way it faces is up and in.
      const rx = rdz;
      const rz = -rdx;
      const fx = rdx * cp;
      const fy = sp;
      const fz = rdz * cp;
      // Light from above: a petal faces it more as it lies down, and the heart of the flower is always in it.
      const shade = (outer ? 0.88 : 0.97) + (outer ? 0.12 : 0.03) * cp;
      const q = base + 1 + k;
      this.strip(q, b.x + rdx * heel, FLOOR_Y + 0.012 + (outer ? 0 : 0.03 * heartOpen), b.z + rdz * heel, fx, fy, fz, rx, 0, rz, length, bend, shade, opacity * smoothstep(0, 0.25, open), outer ? 0.15 + this.jitter[jit + k * 3 + 2] * 0.35 : 0.1);
    }
    // The seed pod, flat in the heart of it.
    this.strip(base + PER_FLOWER - 1, b.x, FLOOR_Y + 0.07, b.z - L * 0.17 * grow, 0, 0, 1, 1, 0, 0, L * 0.34 * grow, 0, 1, opacity * smoothstep(0.1, 0.6, heartOpen));
  }

  /**
   * Lay strip `q`: its heel at (ox, oy, oz), pointing along (fx, fy, fz),
   * its right-hand side along (rx, ry, rz), `length` long and bent at the
   * middle by `bend` radians toward the side it faces. `shade` darkens
   * the picture on it and `alpha` fades it.
   */
  private strip(
    q: number,
    ox: number, oy: number, oz: number,
    fx: number, fy: number, fz: number,
    rx: number, ry: number, rz: number,
    length: number, bend: number, shade: number, alpha: number, pink = 0,
  ): void {
    // The way the strip faces: forward cross right.
    const nx = fy * rz - fz * ry;
    const ny = fz * rx - fx * rz;
    const nz = fx * ry - fy * rx;
    const from = this.rowFrom[q];
    const to = this.rowTo[q];
    const mid = (from + to) / 2;
    const half = this.span[q] * length;
    const cb = Math.cos(bend);
    const sb = Math.sin(bend);
    // Row 0 at the heel end, row 1 at the middle, row 2 at the tip, which carries on bent toward the way it faces.
    const c0x = ox + fx * length * from;
    const c0y = oy + fy * length * from;
    const c0z = oz + fz * length * from;
    const c1x = ox + fx * length * mid;
    const c1y = oy + fy * length * mid;
    const c1z = oz + fz * length * mid;
    const run = length * (to - mid);
    const c2x = c1x + (fx * cb + nx * sb) * run;
    const c2y = c1y + (fy * cb + ny * sb) * run;
    const c2z = c1z + (fz * cb + nz * sb) * run;
    const p = this.positions;
    const c = this.colors;
    const v = q * 6;
    const rows = this.row;
    rows[0] = c0x; rows[1] = c0y; rows[2] = c0z;
    rows[3] = c1x; rows[4] = c1y; rows[5] = c1z;
    rows[6] = c2x; rows[7] = c2y; rows[8] = c2z;
    for (let row = 0; row < 3; row++) {
      for (let side = 0; side < 2; side++) {
        const k = (v + row * 2 + side) * 3;
        const s = side ? 1 : -1;
        p[k] = rows[row * 3] + rx * half * s;
        p[k + 1] = rows[row * 3 + 1] + ry * half * s;
        p[k + 2] = rows[row * 3 + 2] + rz * half * s;
        const m = (v + row * 2 + side) * 4;
        // A deeper pink takes a little green and blue out of the white.
        c[m] = shade;
        c[m + 1] = shade * (1 - 0.2 * pink);
        c[m + 2] = shade * (1 - 0.1 * pink);
        c[m + 3] = alpha;
      }
    }
  }

  /** Nothing drawn: every strip is zero size, and clear. */
  private clear(): void {
    this.positions.fill(0);
    this.colors.fill(0);
    (this.petalGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.petalGeometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.dirty = false;
  }

  dispose(): void {
    this.petalGeometry.dispose();
    this.petalTexture.dispose();
    this.petalMaterials.forEach((m) => m.dispose());
  }
}
