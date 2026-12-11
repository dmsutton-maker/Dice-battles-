import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { butterflyAt, WING_EDGE, WING_STYLES } from './butterflyWing';

/**
 * The Butterfly dice: a shimmer of wing dust coming off them as they
 * roll, and where one lands two butterflies lift off it, a rose one and
 * an aqua one, flutter up and away, and fade. The free-row die of the
 * season "Wind & Wings" (docs/seasons-3-to-8.md, built 11 Dec 2026).
 *
 * The shell is a dusky wing with butterflies resting on its corners
 * (paintButterfly.ts); this is the part that moves. Dust is a speck, so
 * it comes from the particle pool. A butterfly has a SHAPE, and a soft
 * round dot is not one, so each flying butterfly is two flat wings
 * hinged along its body, painted with the same picture as the ones on
 * the shell (butterflyWing.ts) and beaten up and down. All of them are
 * built once, here, and hidden until a die lands.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the pit a die
 * loses a few grains of dust on the way under and sheds nothing more
 * until it is fished out or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. Dust is shed only while a die is
 * tumbling, less and less as it slows, and pushed out from the shell;
 * the puff where it lands is born low round its foot.
 * The butterflies leave from beside the die, outside its outline, to
 * either side of the way it is travelling, and fly outward; and a
 * butterfly that would come between the camera and the top of a die
 * lying still is not drawn while it would, so nothing can lie over the
 * face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const B = TUNING.butterfly;
const HALF = TUNING.dieSize / 2;

/** The wing picture: one side of a butterfly, in forewing lengths, body at the left edge. */
const WING_SPAN = 1.0;
const WING_FROM = -0.66;
const WING_TO = 1.0;
const WING_TEXELS = 52;
/** How far a flying butterfly's wing tips are from its body, in world units. */
const TIPS = B.wing * 0.95;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges.
 */
const LEAN_FORE = 0.6;
const LEAN_SIDE = 0.2;
/** Another die nearer than this is one a butterfly should not set off toward, in world units. */
const NEIGHBOUR = 3.5;

interface Roost {
  dustDebt: number;
  /** Under the water: nothing shed until it is fished out. */
  sunk: boolean;
  /** Its butterflies have flown this throw: they go once, not at every bounce. */
  flown: boolean;
}

/** One butterfly in the air: two wings on a body that is moved along a path. */
interface Flyer {
  body: THREE.Group;
  left: THREE.Mesh;
  right: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  /** Seconds since it lifted off; negative while it waits on the die. */
  age: number;
  /** Where it left from, and the way it is heading. */
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  /** Its own pace, sway and wing beat, so two never fly in step. */
  pace: number;
  sway: number;
  swayRate: number;
  beat: number;
  phase: number;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** One side of a butterfly as a picture: colour, and how much of each texel is wing. */
function paintWing(style: number): THREE.DataTexture {
  const w = WING_TEXELS;
  const h = Math.round((w * (WING_TO - WING_FROM)) / WING_SPAN);
  const data = new Uint8Array(w * h * 4);
  const px = [0, 0, 0];
  const soft = (0.5 * WING_SPAN) / w;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Outside the wing the colour is the wing's own dark edge, so the
      // soft rim blends into that and never into a pale fringe.
      px[0] = WING_EDGE[0];
      px[1] = WING_EDGE[1];
      px[2] = WING_EDGE[2];
      const cover = butterflyAt(
        ((x + 0.5) / w) * WING_SPAN,
        WING_FROM + ((y + 0.5) / h) * (WING_TO - WING_FROM),
        WING_STYLES[style], soft, true, px, 0, 0,
      );
      const i = (y * w + x) * 4;
      data[i] = Math.round(px[0]);
      data[i + 1] = Math.round(px[1]);
      data[i + 2] = Math.round(px[2]);
      data[i + 3] = Math.round(cover * 255);
    }
  }
  const texture = new THREE.DataTexture(data, w, h);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export class DiceButterfly implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  readonly roosts: Roost[] = [];
  /** Every butterfly there will ever be: `flyers` to a die, in die order. */
  readonly flyers: Flyer[] = [];
  private readonly touchdown: Touchdown;
  private readonly wingGeometry: THREE.PlaneGeometry;
  private readonly wingTextures: THREE.DataTexture[];
  private readonly wingMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly spot = new THREE.Vector3();

  constructor(dice: number) {
    this.pool = new ParticlePool(B.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);
    /*
      ONE WING, drawn flat on the floor with its hinge along the body:
      the body runs along z with the head toward -z, the wing reaches
      out along +x, and turning it about z lifts its tip. The other wing
      is the same one mirrored.
    */
    const wide = B.wing * WING_SPAN;
    const long = B.wing * (WING_TO - WING_FROM);
    this.wingGeometry = new THREE.PlaneGeometry(wide, long);
    this.wingGeometry.translate(wide / 2, (B.wing * (WING_TO + WING_FROM)) / 2, 0);
    this.wingGeometry.rotateX(-Math.PI / 2);
    this.wingTextures = WING_STYLES.map((_, style) => paintWing(style));
    for (let i = 0; i < dice; i++) {
      this.roosts.push({ dustDebt: 0, sunk: false, flown: false });
      for (let k = 0; k < B.flyers; k++) {
        const material = new THREE.MeshBasicMaterial({
          map: this.wingTextures[k % this.wingTextures.length],
          transparent: true,
          opacity: 0,
          alphaTest: 0.02,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const right = new THREE.Mesh(this.wingGeometry, material);
        const left = new THREE.Mesh(this.wingGeometry, material);
        left.scale.x = -1;
        right.renderOrder = 11;
        left.renderOrder = 11;
        const body = new THREE.Group();
        body.rotation.order = 'YXZ';
        body.add(right, left);
        body.visible = false;
        this.group.add(body);
        this.wingMaterials.push(material);
        this.flyers.push({
          body, left, right, material,
          age: -1, x: 0, y: 0, z: 0, dx: 1, dz: 0,
          pace: 1, sway: 0, swayRate: 1, beat: 1, phase: 0,
        });
      }
    }
  }

  /** A throw: dry again, and the butterflies are back on the die to fly once more. */
  thrown(): void {
    this.touchdown.reset();
    for (const r of this.roosts) {
      r.sunk = false;
      r.flown = false;
    }
  }

  /** Into the pit: a few grains of dust float off, and nothing more. */
  sank(i: number, x: number, z: number): void {
    const r = this.roosts[i];
    if (!r || r.sunk) return;
    r.sunk = true;
    for (let n = 0; n < B.farewell; n++) {
      const a = Math.random() * Math.PI * 2;
      const d = rand(0.1, 0.5);
      this.pool.spawn(
        Kind.WingDust,
        x + Math.cos(a) * d, WATER_Y + 0.02, z + Math.sin(a) * d,
        Math.cos(a) * rand(0.1, 0.3), rand(0.1, 0.4), Math.sin(a) * rand(0.1, 0.3),
        rand(0.8, 1.3), 0.1, 0.04, 0.1, 1.6,
      );
    }
  }

  fishedOut(i: number): void {
    const r = this.roosts[i];
    if (r) r.sunk = false;
  }

  /** A butterfly die sinks like any other: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.roosts.length; i++) {
      const r = this.roosts[i];
      const d = dice[i];
      if (!d) continue;
      this.dust(r, d, dt);
      this.landing(i, r, d, dice);
    }
    for (const f of this.flyers) this.fly(f, dt, dice);
    this.pool.update(dt, time);
  }

  /**
   * Wing dust off a tumbling die: born on the shell and pushed out from
   * it, half of it left hanging where it was shed, half carried along a
   * little way, so the die wears a shimmer and trails one. A die that
   * is slowing sheds less and less, so by the time it lies still there
   * is next to none left in the air over it.
   */
  private dust(r: Roost, d: DieSample, dt: number): void {
    if (r.sunk || !d.moving) {
      r.dustDebt = 0;
      return;
    }
    const speed = Math.hypot(d.vx, d.vy, d.vz);
    r.dustDebt += B.dustRate * Math.min(1, speed / B.dustFullSpeed) * dt;
    while (r.dustDebt >= 1) {
      r.dustDebt -= 1;
      // A point on the shell, on one of the six sides, in the die's frame.
      const p = this.spot;
      p.set(rand(-1, 1) * HALF, rand(-1, 1) * HALF, rand(-1, 1) * HALF);
      p.setComponent(Math.floor(Math.random() * 3), (Math.random() < 0.5 ? -1 : 1) * HALF * 1.1);
      p.applyQuaternion(d.quaternion);
      const carried = Math.random() < 0.5 ? 0.45 : 0.06;
      const vx = d.vx * carried + p.x * 1.6 + rand(-0.25, 0.25);
      const vy = d.vy * carried * 0.5 + p.y * 0.8 + rand(-0.1, 0.4);
      const vz = d.vz * carried + p.z * 1.6 + rand(-0.25, 0.25);
      this.pool.spawn(
        Kind.WingDust,
        p.x + d.x, Math.max(0.05, p.y + d.y), p.z + d.z,
        vx, vy, vz,
        rand(0.6, 1.1), rand(0.15, 0.24), 0.06, -0.6, 1.8,
      );
    }
  }

  /** Where a die lands: a puff of dust round its foot, and its butterflies take off. */
  private landing(i: number, r: Roost, d: DieSample, dice: readonly DieSample[]): void {
    const event = this.touchdown.check(i, d);
    if (!event || r.sunk) return;
    const strength = event === 'landed' ? 1 : 0.5;
    const grains = Math.round(B.puffCount * strength);
    for (let n = 0; n < grains; n++) {
      const a = (n / grains) * Math.PI * 2 + rand(-0.2, 0.2);
      const reach = HALF * rand(1.15, 1.35);
      this.pool.spawn(
        Kind.WingDust,
        d.x + Math.cos(a) * reach, rand(0.06, 0.22), d.z + Math.sin(a) * reach,
        Math.cos(a) * rand(0.9, 2.0) * strength, rand(0.2, 0.9), Math.sin(a) * rand(0.9, 2.0) * strength,
        rand(0.6, 1.0), rand(0.11, 0.17), 0.05, -0.3, 2.0,
      );
    }
    if (r.flown) return;
    r.flown = true;
    /*
      Which way they go. A die that is still sliding would run under a
      butterfly that left ahead of it, so they leave to either side of
      the way it is travelling, leaning back. A die that came straight
      down may lie still from this moment, and the camera stands on the
      +z side of the board: its butterflies go off to the left and the
      right of the screen, leaning AWAY from the camera, each by its own
      amount, so neither starts out in front of it. And not toward the
      other die, whose colour is being read too: a butterfly that would
      head for it leans further back until it does not.
    */
    const speed = Math.hypot(d.vx, d.vz);
    const sliding = speed > 0.4;
    const heading = sliding ? Math.atan2(d.vz, d.vx) : Math.PI / 2;
    for (let k = 0; k < B.flyers; k++) {
      const f = this.flyers[i * B.flyers + k];
      const side = k % 2 === 0 ? 1 : -1;
      const own = sliding ? rand(0, 0.14) : rand(0, 0.6);
      for (let lean = 0; lean < 3; lean++) {
        const a = heading + side * (Math.PI / 2 + 0.17 + lean * 0.87 + own) + (k >> 1) * 0.5;
        f.dx = Math.cos(a);
        f.dz = Math.sin(a);
        let toward = false;
        for (let j = 0; j < dice.length; j++) {
          if (j === i) continue;
          const ox = dice[j].x - d.x;
          const oz = dice[j].z - d.z;
          const gap = Math.hypot(ox, oz);
          if (gap < NEIGHBOUR && f.dx * ox + f.dz * oz > gap * 0.7) toward = true;
        }
        if (!toward) break;
      }
      // From the shoulder of the die: beside it, outside its outline, below its top.
      f.x = d.x + f.dx * HALF * 1.45;
      f.z = d.z + f.dz * HALF * 1.45;
      f.y = Math.max(0.2, d.y + HALF * 0.35);
      f.age = 0;
      f.pace = rand(0.9, 1.15);
      f.sway = rand(0.12, 0.22) * side;
      f.swayRate = rand(4.5, 6.5);
      f.beat = rand(0.9, 1.15);
      f.phase = Math.random() * Math.PI * 2;
    }
  }

  /** One butterfly along its path: out and up, weaving, wings beating, fading at the end. */
  private fly(f: Flyer, dt: number, dice: readonly DieSample[]): void {
    if (f.age < 0) return;
    f.age += dt;
    const t = f.age;
    const u = t / B.flightSeconds;
    if (u >= 1) {
      f.age = -1;
      f.body.visible = false;
      f.material.opacity = 0;
      return;
    }
    // It darts off, then settles to its own pace; it climbs fast, then slower.
    const run = B.flightSpeed * f.pace * (t + 0.22 * (1 - Math.exp(-t * 6)));
    const weave = Math.sin(t * f.swayRate + f.phase) * f.sway * Math.min(1, t * 3);
    const beat = t * B.wingBeat * f.beat * Math.PI * 2 + f.phase;
    const x = f.x + f.dx * run - f.dz * weave;
    const z = f.z + f.dz * run + f.dx * weave;
    const y = f.y + B.flightClimb * (1 - Math.exp(-u * 2.2)) + Math.sin(beat) * 0.03;
    f.body.position.set(x, y, z);
    // It heads the way it is going, the weave included, nose a little up, rocking as it beats.
    const turn = Math.cos(t * f.swayRate + f.phase) * f.sway * f.swayRate * Math.min(1, t * 3);
    const hx = f.dx * B.flightSpeed * f.pace - f.dz * turn;
    const hz = f.dz * B.flightSpeed * f.pace + f.dx * turn;
    f.body.rotation.set(0.25, Math.atan2(-hx, -hz), Math.sin(beat * 0.5) * 0.12);
    // The beat: wings from a little below flat to well up, as a butterfly's go.
    const lift = 0.42 + 0.72 * Math.sin(beat);
    f.right.rotation.z = lift;
    f.left.rotation.z = -lift;
    /*
      NOTHING BETWEEN THE CAMERA AND THE TOP OF A DIE THAT LIES STILL.
      That face is the roll. Only something HIGHER than a die's top can
      come between it and the camera, and the camera stands over the
      near end of the board looking down and away (cameraFit.ts: 17
      degrees off straight down at the middle of the board, nothing at
      the near end, some 32 at the far end, up to 10 to either side). So
      a butterfly's line of sight comes down on the level of the die's
      top somewhere between straight under it and well beyond it, away
      from the camera, the further the higher it is. The nearest of
      those places to the die has to be clear of it by a wing: the berth
      is measured to the WING TIPS, not to the body. Inside it the
      butterfly is not drawn; it fades over a quarter of a unit at the
      edge, so one passing by dims and comes back.

      (It does not keep clear of the SIDES of a die. A first version did,
      and hid a butterfly for most of a second whenever its own die
      stopped dead where it landed: they seemed to appear out of the air
      a long way from it.)
    */
    let clear = 1;
    const tips = y + TIPS * 0.9;
    for (let i = 0; i < dice.length; i++) {
      const d = dice[i];
      if (d.moving) continue;
      const above = Math.max(0, tips - d.y - HALF);
      const dz = z - d.z;
      const across = Math.max(0, Math.abs(x - d.x) - above * LEAN_SIDE);
      const along = dz > 0 ? Math.max(0, dz - above * LEAN_FORE) : -dz;
      clear = Math.min(clear, smoothstep(0, 0.25, Math.hypot(across, along) - HALF - TIPS * 0.6));
    }
    const opacity = Math.min(1, t / 0.06) * (1 - smoothstep(0.62, 1, u)) * clear;
    f.material.opacity = opacity;
    f.body.visible = opacity > 0.01;
  }

  dispose(): void {
    this.pool.dispose();
    this.wingGeometry.dispose();
    this.wingTextures.forEach((t) => t.dispose());
    this.wingMaterials.forEach((m) => m.dispose());
  }
}
