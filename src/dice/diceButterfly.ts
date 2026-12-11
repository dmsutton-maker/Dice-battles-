import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import { Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';
import { WING_PICTURE, WING_STYLES, wingPicture } from './butterflyWing';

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
 * hinged along its body, wearing the wing picture butterflyWing.ts
 * keeps, and beaten up and down. All of them are built once, here, and
 * hidden until a die lands.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the pit a die
 * loses a few grains of dust on the way under and sheds nothing more
 * until it is fished out or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. Dust is shed only while a die is
 * tumbling, less and less as it slows; once the die is down on the
 * floor it comes only from round its flanks, low, and does not rise;
 * and whatever dust is still in the air between the camera and the top
 * of a die when it stops is gone within a few frames, before the roll
 * is read. The puff where it lands is born low round its foot.
 * The butterflies leave from beside the die, outside its outline, and
 * fly outward; and a butterfly that would come between the camera and
 * the top of a die lying still is not drawn while it would, so nothing
 * can lie over the face that is the roll.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const B = TUNING.butterfly;
const HALF = TUNING.dieSize / 2;

/** How far a flying butterfly's wing tips are from its body, in world units. */
const TIPS = B.wing * 0.95;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here and held against
 * cameraFit.ts by tests/diceButterfly.test.ts, on every shape of screen.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** Another die nearer than this is one a butterfly should not set off toward, in world units. */
const NEIGHBOUR = 3.5;
/** Dust keeps this far from the middle of the top of a die at rest: the face, and the width of a grain. */
const DUST_BERTH = HALF * 1.25;
/** A butterfly leaves from this far out from the middle of its die: beside it, outside its outline. */
const LEAVE = HALF * 1.45;
/**
 * THE AIR THE BUTTERFLIES KEEP TO: over the floor of the board, a wing's
 * reach in from every wall. The board is only 4.6 wide and its walls are
 * 1.4 high, with battlements, glass or railings on top of that from one
 * battlefield to the next, and a butterfly climbs to about 2: one that
 * flew at a wall was cut in half by it. So none goes near one, at any
 * height.
 */
const ROOM_X = TUNING.tray.innerWidth / 2 - TIPS;
const ROOM_Z = TUNING.tray.innerDepth / 2 - TIPS;
/** A butterfly coming up to the edge of that air turns along it over this last stretch, in world units. */
const EASE = 0.35;
/** The ways a butterfly weighs up before it leaves: every ten degrees. */
const HEADINGS = 36;
/** How far ahead of itself it looks for the other die and for other butterflies: this many steps of LOOK seconds. */
const LOOKS = 14;
const LOOK = 0.1;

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
  /** Seconds until it leaves its die; negative when it is not waiting to. */
  due: number;
  /** Seconds since it lifted off; negative while it is on the die. */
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

/** How far a butterfly has flown along its heading `t` seconds after leaving: it darts off, then settles to its own pace. */
const travelled = (pace: number, t: number) => B.flightSpeed * pace * (t + 0.22 * (1 - Math.exp(-t * 6)));

/** `v` kept within `room` of the middle of the board: untouched until the last EASE of the way, then eased in, never past. */
const held = (v: number, room: number) => {
  const a = Math.abs(v);
  const free = room - EASE;
  return a <= free ? v : Math.sign(v) * (room - EASE * Math.exp(-(a - free) / EASE));
};
/** How much of its speed that way a butterfly keeps there: all of it in the open, less and less up against the edge. */
const kept = (v: number, room: number) => {
  const over = Math.abs(v) - (room - EASE);
  return over <= 0 ? 1 : Math.exp(-over / EASE);
};

/** The difference between two bearings, 0..pi. */
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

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
    const wide = B.wing * WING_PICTURE.span;
    const long = B.wing * (WING_PICTURE.to - WING_PICTURE.from);
    this.wingGeometry = new THREE.PlaneGeometry(wide, long);
    this.wingGeometry.translate(wide / 2, (B.wing * (WING_PICTURE.to + WING_PICTURE.from)) / 2, 0);
    this.wingGeometry.rotateX(-Math.PI / 2);
    /*
      The pictures are butterflyWing.ts's, painted once for the whole run
      of the app; a texture here only wraps those bytes, so building
      this effect paints nothing, and disposing of it frees its own.
    */
    this.wingTextures = WING_STYLES.map((_, style) => {
      const texture = new THREE.DataTexture(wingPicture(style), WING_PICTURE.width, WING_PICTURE.height);
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearFilter;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      return texture;
    });
    for (let i = 0; i < dice; i++) {
      this.roosts.push({ dustDebt: 0, sunk: false, flown: false });
      for (let k = 0; k < B.flyers; k++) {
        // One of each kind to a die; the rose one leaves first off one die
        // and the aqua one off the next, so two dice landing together do
        // not send up two of a kind.
        const material = new THREE.MeshBasicMaterial({
          map: this.wingTextures[(i + k) % this.wingTextures.length],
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
          due: -1, age: -1, x: 0, y: 0, z: 0, dx: 1, dz: 0,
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
    for (const f of this.flyers) f.due = -1;
  }

  /** Into the pit: a few grains of dust float off, and nothing more. */
  sank(i: number, x: number, z: number): void {
    const r = this.roosts[i];
    if (!r || r.sunk) return;
    r.sunk = true;
    for (let k = 0; k < B.flyers; k++) this.flyers[i * B.flyers + k].due = -1;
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
      // Whatever dust is between the camera and the top of a die that has stopped is gone before the roll is read.
      if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, DUST_BERTH, LEAN_FORE, LEAN_SIDE, B.dustClear);
      this.landing(i, r, d);
      // Its butterflies leave one after the other, each when its moment comes.
      for (let k = 0; k < B.flyers; k++) {
        const f = this.flyers[i * B.flyers + k];
        if (f.due < 0) continue;
        f.due -= dt;
        if (f.due > 0) continue;
        f.due = -1;
        if (!r.sunk) this.takeOff(f, i, k, d, dice);
      }
    }
    for (const f of this.flyers) this.fly(f, dt, dice);
    this.pool.update(dt, time);
  }

  /**
   * Wing dust off a tumbling die: born on the shell and pushed out from
   * it, half of it left hanging where it was shed, half carried along a
   * little way, so the die wears a shimmer and trails one. A die that
   * is slowing sheds less and less, and what it sheds does not last as
   * long.
   *
   * DOWN ON THE FLOOR IT SHEDS LOW. The roll is called a twelfth of a
   * second after a die stops, and dust shed in its last second used to
   * be hanging over the face on top when it was: three grains on
   * average, each a quarter of a sticker across. So a die that is
   * within `dustSkirt` of the floor sheds only from round its flanks,
   * below its middle, and that dust drifts out and sinks: none of it
   * is ever as high as the top of the die. A die up in the air sheds
   * from every side, as before, and a real die comes to rest within a
   * die's width of where it came down, half a second later, so some
   * of that is still overhead: update() clears it (clearOver).
   */
  private dust(r: Roost, d: DieSample, dt: number): void {
    if (r.sunk || !d.moving) {
      r.dustDebt = 0;
      return;
    }
    const share = Math.min(1, Math.hypot(d.vx, d.vy, d.vz) / B.dustFullSpeed);
    r.dustDebt += B.dustRate * share * dt;
    const low = d.y - HALF < B.dustSkirt;
    while (r.dustDebt >= 1) {
      r.dustDebt -= 1;
      // A point on the shell, on one of the six sides, in the die's frame.
      const p = this.spot;
      p.set(rand(-1, 1) * HALF, rand(-1, 1) * HALF, rand(-1, 1) * HALF);
      p.setComponent(Math.floor(Math.random() * 3), (Math.random() < 0.5 ? -1 : 1) * HALF * 1.1);
      p.applyQuaternion(d.quaternion);
      const carried = Math.random() < 0.5 ? 0.45 : 0.06;
      let vy = d.vy * carried * 0.5 + p.y * 0.8 + rand(-0.1, 0.4);
      if (low) {
        // Below the die's middle, and out at its flank: a point that was
        // on top is brought down, one that was underneath is brought out.
        if (p.y > 0) p.y = -p.y;
        const out = Math.hypot(p.x, p.z);
        if (out < HALF) {
          const a = out > 0.01 ? Math.atan2(p.z, p.x) : Math.random() * Math.PI * 2;
          p.x = Math.cos(a) * HALF * 1.1;
          p.z = Math.sin(a) * HALF * 1.1;
        }
        vy = Math.min(vy, 0);
      }
      this.pool.spawn(
        Kind.WingDust,
        p.x + d.x, Math.max(0.05, p.y + d.y), p.z + d.z,
        d.vx * carried + p.x * 1.6 + rand(-0.25, 0.25), vy, d.vz * carried + p.z * 1.6 + rand(-0.25, 0.25),
        rand(0.6, 1.1) * (B.dustSlowLife + (1 - B.dustSlowLife) * share), rand(0.15, 0.24), 0.06, -0.6, 1.8,
      );
    }
  }

  /** Where a die lands: a puff of dust round its foot, and its butterflies get ready to go. */
  private landing(i: number, r: Roost, d: DieSample): void {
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
    // The first is off this frame; each one after it a beat later, so they
    // go one after the other and two can leave by the same side of the die.
    for (let k = 0; k < B.flyers; k++) {
      this.flyers[i * B.flyers + k].due = k * B.flyerBeat * rand(0.75, 1.25);
    }
  }

  /**
   * One butterfly leaves its die: WHICH WAY.
   *
   * It weighs up every way round the compass and takes the one with the
   * least against it. In the order they count:
   *
   * - ROOM TO FLY. A die nearly always comes down in the far half of
   *   the board, and as often as not within a die's width of a wall.
   *   The way has to be clear to the edge of the air it keeps to for as
   *   far as it will be seen to go, or it would spend its flight
   *   turning along a wall.
   * - NOT OVER THE OTHER DIE, whose colour is being read too. It would
   *   only be hidden there; passing on the camera's side of it counts
   *   as nearer than it is, because that is where it would hide the
   *   roll from.
   * - NOT WHERE ANOTHER BUTTERFLY IS GOING. Two dice thrown together
   *   come down side by side, and their inner butterflies used to turn
   *   the same way round and fly on top of each other: four read as
   *   three, one of them a clump of wings. It looks ahead along its own
   *   way and along every butterfly already in the air, and keeps
   *   `flyerApart` from where each will be.
   * - NOT AHEAD of a die that is still travelling, which would run
   *   under it, and rather not toward the camera, which stands on the
   *   +z side of the board, where it would start out in front of its
   *   own die. Both give way when the walls leave nowhere else.
   * - and otherwise the way it would LIKE to go: out to its own side of
   *   the way the die is travelling, leaning back; or, off a die that
   *   came straight down, out to its own side of the screen, leaning
   *   away from the camera, each by its own amount.
   */
  private takeOff(f: Flyer, i: number, k: number, d: DieSample, dice: readonly DieSample[]): void {
    const side = k % 2 === 0 ? 1 : -1;
    /*
      Its pace. A die in a corner leaves one way out, and its second
      butterfly has to follow the first down it: so a butterfly is always
      a little slower than the one that left its die before it, and
      falls behind it, where a quicker one would catch it up and fly on
      top of it.
    */
    const before = k > 0 ? this.flyers[i * B.flyers + k - 1] : null;
    f.pace = before && before.age >= 0 ? before.pace * rand(0.84, 0.96) : rand(0.98, 1.15);
    const speed = Math.hypot(d.vx, d.vz);
    const sliding = speed > 0.4;
    const wish = sliding
      ? Math.atan2(d.vz, d.vx) + side * (Math.PI / 2 + 0.17 + rand(0, 0.14))
      : Math.PI / 2 + side * (Math.PI / 2 + rand(0.5, 1.0));
    // It wants room for as far as it flies before it has begun to fade
    // much, and looks out for other butterflies until they have all but gone.
    const need = travelled(f.pace, B.flightSeconds * 0.7);
    const seen = B.flightSeconds * 0.85;
    const turn = (Math.PI * 2) / HEADINGS;
    const first = Math.random() * turn;
    let least = Infinity;
    for (let c = 0; c < HEADINGS; c++) {
      const a = first + c * turn;
      const hx = Math.cos(a);
      const hz = Math.sin(a);
      const off = apart(a, wish);
      let against = off * off * 0.4 + Math.max(0, hz);
      if (sliding) {
        const ahead = Math.max(0, (hx * d.vx + hz * d.vz) / speed);
        against += ahead * ahead * 3 * Math.min(1, speed / 2);
      }
      // Room: how far this way runs before the edge of its air.
      const sx = d.x + hx * LEAVE;
      const sz = d.z + hz * LEAVE;
      const roomX = hx > 0.001 ? (ROOM_X - sx) / hx : hx < -0.001 ? (-ROOM_X - sx) / hx : Infinity;
      const roomZ = hz > 0.001 ? (ROOM_Z - sz) / hz : hz < -0.001 ? (-ROOM_Z - sz) / hz : Infinity;
      const short = Math.max(0, need - Math.min(roomX, roomZ));
      against += short * short * 10;
      // Where it will be, a tenth of a second at a time, against the other
      // die and against every butterfly already in the air.
      for (let j = 0; j < dice.length; j++) {
        if (j === i) continue;
        const o = dice[j];
        const gap = Math.hypot(o.x - d.x, o.z - d.z);
        if (gap >= NEIGHBOUR) continue;
        // Each die's butterflies keep to its own side of the other die:
        // that is what leaves the four of them a lane apiece.
        if (gap > 0.01) against += Math.max(0, (hx * (o.x - d.x) + hz * (o.z - d.z)) / gap) * 2.5;
        let nearest = Infinity;
        for (let n = 0; n < LOOKS; n++) {
          const mine = travelled(f.pace, n * LOOK);
          const oz = held(sz + hz * mine, ROOM_Z) - o.z;
          nearest = Math.min(nearest, Math.hypot(held(sx + hx * mine, ROOM_X) - o.x, oz > 0 ? oz * 0.75 : oz));
        }
        const close = Math.max(0, 1.2 - nearest);
        // A die still in the air will not come down quite where it is now.
        against += close * close * (o.moving && o.y > HALF * 2 ? 8 : 30);
      }
      for (const g of this.flyers) {
        if (g === f || g.age < 0) continue;
        let nearest = Infinity;
        for (let n = 0; n < LOOKS; n++) {
          const t = n * LOOK;
          if (g.age + t > seen) break;
          const mine = travelled(f.pace, t);
          const its = travelled(g.pace, g.age + t);
          nearest = Math.min(nearest, Math.hypot(
            held(sx + hx * mine, ROOM_X) - held(g.x + g.dx * its, ROOM_X),
            held(sz + hz * mine, ROOM_Z) - held(g.z + g.dz * its, ROOM_Z),
          ));
        }
        const close = Math.max(0, B.flyerApart - nearest);
        against += close * close * 20;
      }
      if (against < least) {
        least = against;
        f.dx = hx;
        f.dz = hz;
      }
    }
    // From the shoulder of the die: beside it, outside its outline, below its top.
    f.x = d.x + f.dx * LEAVE;
    f.z = d.z + f.dz * LEAVE;
    f.y = Math.max(0.2, d.y + HALF * 0.35);
    f.age = 0;
    f.sway = rand(0.12, 0.22) * side;
    f.swayRate = rand(4.5, 6.5);
    f.beat = rand(0.9, 1.15);
    f.phase = Math.random() * Math.PI * 2;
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
    // Out along its heading, weaving to either side of it; it climbs fast, then slower.
    const run = travelled(f.pace, t);
    const weave = Math.sin(t * f.swayRate + f.phase) * f.sway * Math.min(1, t * 3);
    const beat = t * B.wingBeat * f.beat * Math.PI * 2 + f.phase;
    const wayX = f.x + f.dx * run - f.dz * weave;
    const wayZ = f.z + f.dz * run + f.dx * weave;
    // Kept over the board: up against the edge of its air it turns along it.
    const x = held(wayX, ROOM_X);
    const z = held(wayZ, ROOM_Z);
    const y = f.y + B.flightClimb * (1 - Math.exp(-u * 2.2)) + Math.sin(beat) * 0.03;
    f.body.position.set(x, y, z);
    // It heads the way it is going, the weave included, nose a little up, rocking as it beats.
    const turn = Math.cos(t * f.swayRate + f.phase) * f.sway * f.swayRate * Math.min(1, t * 3);
    const hx = (f.dx * B.flightSpeed * f.pace - f.dz * turn) * kept(wayX, ROOM_X);
    const hz = (f.dz * B.flightSpeed * f.pace + f.dx * turn) * kept(wayZ, ROOM_Z);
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
