import * as THREE from 'three';
import { TUNING } from '../game/tuning';
import type { ObstaclePlacement } from '../game/obstacles';
import { overMoat, Touchdown } from './groundMarks';
import { Kind, ParticlePool, rand, WATER_Y } from './particles';
import type { DieEffect, DieSample } from './dieEffect';

/**
 * The Kite dice: three short ribbon tails, teal, coral and sky, tied
 * at one knot and each with two bows in it as a kite's tail has, that
 * stream out behind a die while it rolls and flutter; where it lands a
 * gust of air ruffles the floor round it; and when it comes to rest
 * the ribbons are let go, drop beside it with a little flick, and
 * fade. The level 12 Gold die of the season "Wind & Wings"
 * (docs/seasons-3-to-8.md, built 13 Dec 2026).
 *
 * The shell is the kites (paintKite.ts); this is the part that moves.
 * A ribbon has a SHAPE, and the soft round dot the particle pool draws
 * is not one, so each ribbon here is a real strip of cloth: a short
 * chain of points towed behind the die like a rope, with a band drawn
 * along it: a narrow ribbon with dark hems, two bows and a notched end,
 * painted once. The three are tied at ONE knot and fan out from it, the
 * middle one longest: three strips side by side across the back of a
 * die, each as wide as a finger, read as the arms of a jellyfish. Six strips
 * for two dice, built here, moved in place every frame, nothing made
 * while the dice roll. The gust is a flat picture of curling wind
 * lines on the floor, spun and spread and faded, with a few puffs of
 * blown dust from the pool: the lines have a pale stroke and a dark one
 * beside it and the dust is a middle grey, so both show on a pale
 * floor and on a dark one. Never a light, which would recompile the
 * board.
 *
 * LOOKS ONLY, exactly as the fire is. Nothing here has a body in the
 * physics world and nothing in settle.ts can see it. In the pit a die
 * leaves its three ribbons lying where it went under, drifting apart
 * and fading, and has none until it is fished out or thrown again.
 *
 * NEVER OVER THE TOP FACE AT REST. The face on top is the roll. A die
 * that is only sitting there has no ribbons at all. A ribbon is towed
 * BEHIND its die and streams out straight behind it; from the moment
 * any die is down on the floor, whatever part of any ribbon would come
 * between the camera and that die's top is not drawn (the other die's
 * ribbons too, flying past). Let go, they slide off anything they lie
 * over, fall to the floor beside the die and are gone in under a
 * second. The gust lies flat on the floor and its dust never rises as
 * high as the middle of a die.
 *
 * Pure JavaScript and three.js, so it ships over the air.
 */

const T = TUNING.kite;
const HALF = TUNING.dieSize / 2;
/**
 * The most the battle camera leans, as sideways travel for each unit of
 * height: toward itself (+z) at the far end of the board, and to either
 * side at the board's edges. The effect may not read the camera
 * (tests/fire.test.ts), so these are typed here, the same numbers as in
 * diceButterfly.ts, and held against it by tests/diceKite.test.ts.
 */
export const LEAN_FORE = 0.6;
export const LEAN_SIDE = 0.2;
/** A ribbon keeps this far from the middle of any die that is down: clear of its corners, whichever way it has turned. */
const BERTH = HALF * 1.5;
/** How far from one of its points a ribbon is ever drawn: its flutter, its flick, and half its width. */
const SWING = Math.max(T.flutter, T.flick) * 1.2 + T.ribbonWidth / 2;
/** A die is "down" when its underside is this close to the floor. */
const DOWN = 0.35;
/** A ribbon lying on the floor is drawn this high: just clear of it. */
const FLOOR_Y = 0.035;
/** The gust lies this high. */
const GUST_Y = 0.024;
/** Points along one ribbon, and the length of cloth between two of them. */
const JOINTS = T.ribbonJoints;
const LINK = T.ribbonLength / (JOINTS - 1);

/** The three ribbons: the colors of the kites' panels (paintKite.ts), a shade deeper so they show on a pale floor. */
const RIBBON_COLORS: readonly string[] = ['#3fa298', '#e8806e', '#62aee6'];

/** What a ribbon is doing. */
export const RIBBON_OFF = 0;
/** Towed behind its die. */
export const RIBBON_STREAMING = 1;
/** Let go where the die came to rest: falling, flicking, fading. */
export const RIBBON_SETTLING = 2;
/** Lying where a die went under. */
export const RIBBON_AFLOAT = 3;

/** One ribbon. Every number it needs is here, so nothing is made while the dice roll. */
export interface Ribbon {
  die: number;
  /** Which of its die's three: 0, 1 or 2. */
  index: number;
  mode: number;
  /** Seconds in this mode. */
  age: number;
  /** How much of it shows, 0 to 1, all along. */
  show: number;
  /** Its points, x y z each, from the die outward. */
  points: Float32Array;
  /** How much of it shows at each point: 0 where it would hide the top of a die. */
  clear: Float32Array;
  /** Its own beat, so no two flutter together. */
  beat: number;
  /** The length of cloth between two of its points: the middle ribbon is the longest. */
  link: number;
  /** How hard it is drawn aside from straight behind its die, and to which side: nothing for the middle one. */
  fan: number;
  /** Afloat: the way it drifts. */
  driftX: number;
  driftZ: number;
  mesh: THREE.Mesh;
  position: THREE.BufferAttribute;
  color: THREE.BufferAttribute;
}

interface Flyer {
  /** Under the water: no ribbons until fished out. */
  sunk: boolean;
  /** Which way it is heading on the flat, a unit vector: the ribbons are towed from the other side. */
  headX: number;
  headZ: number;
}

/** One gust on the floor: waiting, then spreading and fading. */
interface Gust {
  on: boolean;
  wait: number;
  age: number;
  x: number;
  z: number;
  reach: number;
  spin: number;
  turn: number;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** How much of the strip's width the ribbon itself takes: the rest is room for its bows. */
const BAND = 0.38;
/** Where along a ribbon its two bows are tied, how far each wing reaches along it, and how much of the width its knot takes. */
const BOWS: readonly number[] = [0.33, 0.66];
const BOW_REACH = 0.062;
const BOW_KNOT = 0.16;

/**
 * The cloth of a ribbon, in greys: the strip's own color comes from
 * its points. A KITE'S TAIL: a narrow ribbon down the middle of the
 * strip with dark hems and the light along one side, two bows tied in
 * it (each two wings widening from a dark knot to the full width of
 * the strip, with a dark edge), and the end cut in a swallowtail.
 * `along` runs 0 at the die to 1 at the free end, `across` 0 to 1.
 */
export function ribbonClothAt(along: number, across: number): { shade: number; a: number } {
  const off = Math.abs(across - 0.5) * 2;
  // The bows first: they lie over the ribbon.
  for (let n = 0; n < BOWS.length; n++) {
    const s = Math.abs(along - BOWS[n]);
    if (s > BOW_REACH) continue;
    const wide = BOW_KNOT + (1 - BOW_KNOT) * (s / BOW_REACH);
    if (off > wide) continue;
    // The knot, the outer edge of each wing, and its slanting sides, are dark; a wing is lit on the same side as the ribbon.
    const edge = s < BOW_REACH * 0.2 || s > BOW_REACH * 0.84 || off > wide - 0.2;
    return { shade: edge ? 0.4 : across < 0.5 ? 1 : 0.84, a: 1 };
  }
  if (off > BAND) return { shade: 0.42, a: 0 };
  const edge = off / BAND;
  let shade = edge > 0.6 ? 0.42 : across < 0.5 ? 1 : 0.86;
  if (Math.abs(((along * 4) % 1) - 0.5) < 0.07) shade *= 0.8;
  const notch = along > 0.9 && edge < ((along - 0.9) / 0.1) * 0.6 ? 0 : 1;
  return { shade, a: notch };
}

function paintRibbon(): THREE.DataTexture {
  const w = 128;
  const h = 16;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const { shade, a } = ribbonClothAt((x + 0.5) / w, (y + 0.5) / h);
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(shade * 255);
      data[i + 3] = Math.round(a * 255);
    }
  }
  const texture = new THREE.DataTexture(data, w, h);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The gust, as one painted square: seven curling strokes of wind round
 * an empty middle, each a pale line with a dark one just outside it,
 * so one of them shows whatever the floor is. `r` is 0 in the middle
 * and 1 at the edge of the square, `turn` the angle round it.
 */
export function gustAt(r: number, turn: number): { rgb: [number, number, number]; a: number } {
  const strokes = 7;
  const cell = (Math.PI * 2) / strokes;
  // Each stroke curls outward as it goes round: a comma, not an arc.
  const swept = turn - (r - 0.6) * 2.2;
  const k = Math.round(swept / cell);
  const t = (swept - k * cell) / (cell / 2);
  const mid = (((k % 2) + 2) % 2 === 0 ? 0.6 : 0.8) + t * 0.05;
  const body = Math.pow(Math.max(0, 1 - t * t), 0.7);
  const light = Math.exp(-(((r - mid) / 0.03) ** 2)) * body;
  const dark = Math.exp(-(((r - mid - 0.055) / 0.035) ** 2)) * body;
  const edge = r > 0.93 ? Math.max(0, (1 - r) / 0.07) : 1;
  const aLight = light * 0.92 * edge;
  const aDark = dark * 0.6 * edge;
  const w = aLight + aDark || 1;
  return {
    rgb: [(0.96 * aLight + 0.2 * aDark) / w, (0.98 * aLight + 0.26 * aDark) / w, (1 * aLight + 0.36 * aDark) / w],
    a: 1 - (1 - aLight) * (1 - aDark),
  };
}

function paintGust(): THREE.DataTexture {
  const size = 96;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - size / 2;
      const dy = y + 0.5 - size / 2;
      const { rgb, a } = gustAt(Math.hypot(dx, dy) / (size / 2), Math.atan2(dy, dx));
      const i = (y * size + x) * 4;
      data[i] = Math.round(rgb[0] * 255);
      data[i + 1] = Math.round(rgb[1] * 255);
      data[i + 2] = Math.round(rgb[2] * 255);
      data[i + 3] = Math.round(a * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export class DiceKite implements DieEffect {
  readonly group = new THREE.Group();
  readonly pool: ParticlePool;
  /** Every ribbon there will ever be: three to a die. */
  readonly ribbons: Ribbon[] = [];
  readonly flyers: Flyer[] = [];
  readonly gusts: Gust[] = [];
  private readonly touchdown: Touchdown;
  private readonly ribbonGeometries: THREE.BufferGeometry[] = [];
  private readonly ribbonTexture: THREE.DataTexture;
  private readonly ribbonMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly gustGeometry: THREE.PlaneGeometry;
  private readonly gustTexture: THREE.DataTexture;
  private readonly gustMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly gustMeshes: THREE.Mesh[] = [];

  constructor(dice: number, private readonly moat: ObstaclePlacement | null = null) {
    this.pool = new ParticlePool(T.particles);
    this.pool.points.renderOrder = 11;
    this.group.add(this.pool.points);
    this.touchdown = new Touchdown(dice);

    this.ribbonTexture = paintRibbon();
    // One material for every ribbon: each fades point by point, through its own colors.
    const cloth = new THREE.MeshBasicMaterial({
      map: this.ribbonTexture,
      vertexColors: true,
      transparent: true,
      alphaTest: 0.02,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.ribbonMaterials.push(cloth);
    const tint = new THREE.Color();
    const middle = (T.ribbons - 1) / 2;
    for (let i = 0; i < dice; i++) {
      this.flyers.push({ sunk: false, headX: 0, headZ: -1 });
      for (let n = 0; n < T.ribbons; n++) {
        /*
          A strip: two corners to a point, a band of triangles between
          them. Its picture runs from the die (u = 0) to the notched
          end (u = 1).
        */
        const geometry = new THREE.BufferGeometry();
        const position = new THREE.BufferAttribute(new Float32Array(JOINTS * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
        const color = new THREE.BufferAttribute(new Float32Array(JOINTS * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage);
        const uv = new Float32Array(JOINTS * 2 * 2);
        const index: number[] = [];
        tint.set(RIBBON_COLORS[n % RIBBON_COLORS.length]);
        for (let k = 0; k < JOINTS; k++) {
          uv[k * 4] = uv[k * 4 + 2] = k / (JOINTS - 1);
          uv[k * 4 + 1] = 0;
          uv[k * 4 + 3] = 1;
          for (let side = 0; side < 2; side++) color.setXYZW(k * 2 + side, tint.r, tint.g, tint.b, 0);
          if (k < JOINTS - 1) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
        }
        geometry.setAttribute('position', position);
        geometry.setAttribute('color', color);
        geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geometry.setIndex(index);
        const mesh = new THREE.Mesh(geometry, cloth);
        // It is towed far from where it was built: culling it by its first bounds would blink it out.
        mesh.frustumCulled = false;
        mesh.renderOrder = 11;
        mesh.visible = false;
        this.group.add(mesh);
        this.ribbonGeometries.push(geometry);
        this.ribbons.push({
          die: i, index: n, mode: RIBBON_OFF, age: 0, show: 0,
          points: new Float32Array(JOINTS * 3), clear: new Float32Array(JOINTS).fill(1),
          beat: n * 2.1 + i * 3.7, driftX: 0, driftZ: 0,
          link: LINK * (n === middle ? 1 : T.ribbonShorter),
          fan: (n - middle) * T.ribbonFan,
          mesh, position, color,
        });
      }
    }

    this.gustGeometry = new THREE.PlaneGeometry(1, 1);
    this.gustTexture = paintGust();
    for (let i = 0; i < dice * 2; i++) {
      const material = new THREE.MeshBasicMaterial({
        map: this.gustTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
        // The floor is a flat plane at nearly the same height: pulled
        // toward the camera in depth, so it never flickers through it.
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.gustGeometry, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = GUST_Y;
      mesh.renderOrder = 9;
      mesh.visible = false;
      this.group.add(mesh);
      this.gustMeshes.push(mesh);
      this.gustMaterials.push(material);
      this.gusts.push({ on: false, wait: 0, age: 0, x: 0, z: 0, reach: 1, spin: 0, turn: 0 });
    }
  }

  /** A throw: every die is out of the pit as it leaves the hand, and whatever lay round it from the last one goes. */
  thrown(): void {
    this.touchdown.reset();
    for (const f of this.flyers) f.sunk = false;
    for (const r of this.ribbons) if (r.mode !== RIBBON_STREAMING) this.put(r, RIBBON_OFF);
  }

  /** Into the pit: its three ribbons are left lying where it went under, and it has none until it is fished out. */
  sank(i: number, x: number, z: number): void {
    const f = this.flyers[i];
    if (!f || f.sunk) return;
    f.sunk = true;
    const first = Math.random() * Math.PI * 2;
    for (const r of this.ribbons) {
      if (r.die !== i) continue;
      this.put(r, RIBBON_AFLOAT);
      const a = first + (r.index / T.ribbons) * Math.PI * 2 + rand(-0.4, 0.4);
      r.driftX = Math.cos(a) * rand(0.15, 0.3);
      r.driftZ = Math.sin(a) * rand(0.15, 0.3);
      // Laid out straight from where it went under, short of its whole length: a ribbon on water is slack.
      for (let k = 0; k < JOINTS; k++) {
        const out = 0.16 + k * LINK * 0.55;
        r.points[k * 3] = x + Math.cos(a) * out;
        r.points[k * 3 + 1] = WATER_Y + 0.02;
        r.points[k * 3 + 2] = z + Math.sin(a) * out;
        r.clear[k] = 1;
      }
    }
  }

  fishedOut(i: number): void {
    const f = this.flyers[i];
    if (f) f.sunk = false;
  }

  /** A kite die sinks like any other: it is the ice that holds one. */
  heldAt(): number | null {
    return null;
  }

  update(dt: number, time: number, dice: readonly DieSample[], pointScale: number): void {
    this.pool.material.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.flyers.length; i++) {
      const f = this.flyers[i];
      const d = dice[i];
      if (!d) continue;
      /*
        Which way it is going on the flat. A die that is hardly moving
        keeps the heading it had. The heading TURNS toward the way the
        die is going, a share of the angle each frame, so the knot
        swings round the side of the die: blending the two directions
        instead stalls when a die bounces straight back off a wall
        (the blend of a direction and its opposite is the direction it
        started with), and left the ribbons tied in FRONT of the die
        for half a second or for good.
      */
      const flat = Math.hypot(d.vx, d.vz);
      if (flat > 0.4) {
        const tx = d.vx / flat;
        const tz = d.vz / flat;
        const turn = Math.atan2(f.headX * tz - f.headZ * tx, f.headX * tx + f.headZ * tz) * Math.min(1, T.ribbonTurn * dt);
        const c = Math.cos(turn);
        const n = Math.sin(turn);
        const hx = f.headX * c - f.headZ * n;
        const hz = f.headX * n + f.headZ * c;
        const len = Math.hypot(hx, hz) || 1;
        f.headX = hx / len;
        f.headZ = hz / len;
      }
      // Whatever dust is between the camera and the top of a die that has stopped is gone before the roll is read.
      if (!d.moving) this.pool.clearOver(d.x, d.y + HALF, d.z, HALF * 1.25, LEAN_FORE, LEAN_SIDE, T.dustClear);
      const event = this.touchdown.check(i, d);
      if (event === 'landed' && !f.sunk) this.gust(i, d);
      for (const r of this.ribbons) {
        if (r.die !== i) continue;
        if (f.sunk) continue;
        if (d.moving && r.mode !== RIBBON_STREAMING) {
          // Rolling (again): the ribbons are picked up where they are, or start from the die.
          const fresh = r.mode === RIBBON_OFF;
          this.put(r, RIBBON_STREAMING);
          if (fresh) this.gather(r, f, d);
        } else if (!d.moving && r.mode === RIBBON_STREAMING) {
          // Stopped: they are let go.
          this.put(r, RIBBON_SETTLING);
        }
      }
    }
    for (const r of this.ribbons) this.fly(r, dt, time, dice);
    this.blow(dt);
    this.pool.update(dt, time);
  }

  /** How many ribbons can be seen right now, in one mode or in any: for the tests. */
  showing(mode?: number): number {
    let n = 0;
    for (const r of this.ribbons) if (r.mode !== RIBBON_OFF && r.show > 0.01 && (mode === undefined || r.mode === mode)) n++;
    return n;
  }

  private put(r: Ribbon, mode: number): void {
    r.mode = mode;
    r.age = 0;
    if (mode === RIBBON_OFF) {
      r.show = 0;
      r.mesh.visible = false;
    }
  }

  /** Where a ribbon is tied: behind its die, the three at all but one knot, level with its middle (lower once it is down). */
  private tie(r: Ribbon, f: Flyer, d: DieSample, out: Float32Array, at: number): void {
    const aside = (r.index - (T.ribbons - 1) / 2) * T.ribbonSpread * HALF;
    out[at] = d.x - f.headX * HALF * T.ribbonBehind - f.headZ * aside;
    out[at + 2] = d.z - f.headZ * HALF * T.ribbonBehind + f.headX * aside;
    const low = d.y - HALF < DOWN;
    out[at + 1] = low ? Math.max(0.08, d.y - HALF * 0.35) : d.y;
  }

  /** A ribbon starting afresh: all of it at the knot, to be drawn out as the die goes. */
  private gather(r: Ribbon, f: Flyer, d: DieSample): void {
    this.tie(r, f, d, r.points, 0);
    for (let k = 1; k < JOINTS; k++) {
      r.points[k * 3] = r.points[0];
      r.points[k * 3 + 1] = r.points[1];
      r.points[k * 3 + 2] = r.points[2];
    }
    r.clear.fill(1);
    r.show = 0;
  }

  /** One ribbon, one frame on: its points, then the strip drawn along them. */
  private fly(r: Ribbon, dt: number, time: number, dice: readonly DieSample[]): void {
    if (r.mode === RIBBON_OFF) return;
    r.age += dt;
    const p = r.points;
    let flick = 0;
    if (r.mode === RIBBON_STREAMING) {
      const d = dice[r.die];
      this.tie(r, this.flyers[r.die], d, p, 0);
      r.show = Math.min(1, r.show + dt / 0.1);
    } else if (r.mode === RIBBON_SETTLING) {
      if (r.age >= T.settleSeconds) {
        this.put(r, RIBBON_OFF);
        return;
      }
      r.show = 1 - smoothstep(T.settleSeconds * 0.45, T.settleSeconds, r.age);
      // The flick: one hump that runs down it from the knot to the end as it is let go.
      flick = 1;
    } else {
      // Afloat: drifting off, slack, fading.
      if (r.age >= T.floatSeconds) {
        this.put(r, RIBBON_OFF);
        return;
      }
      r.show = Math.min(1, r.age / 0.1) * (1 - smoothstep(T.floatSeconds * 0.4, T.floatSeconds, r.age));
      for (let k = 0; k < JOINTS; k++) {
        p[k * 3] += r.driftX * dt;
        p[k * 3 + 2] += r.driftZ * dt;
      }
    }

    if (r.mode !== RIBBON_AFLOAT) {
      /*
        Straight out behind its die, and drawn aside by its own share
        of the fan. The faster the die goes the more its own wind
        streams the three together; as it slows they spread.
      */
      const f = this.flyers[r.die];
      const headX = f.headX + f.headZ * r.fan;
      const headZ = f.headZ - f.headX * r.fan;
      const link = r.link;
      const low = dice[r.die].y - HALF < DOWN;
      // How far toward streaming straight out a towed ribbon comes this frame: the more once its die is down.
      const stream = 1 - Math.exp(-(low ? T.ribbonStream * 1.8 : T.ribbonStream) * dt);
      for (let k = 0; k < JOINTS; k++) {
        const at = k * 3;
        const floor = FLOOR_Y + k * 0.0015;
        if (r.mode === RIBBON_STREAMING && k === 0) {
          // The knot stays where it is tied.
        } else if (r.mode === RIBBON_STREAMING) {
          /*
            THE WIND OF ITS OWN GOING. Each point is drawn toward the
            place one link behind the point before it, back the way
            the die came and a little lower (down on the floor, once
            the die is): so a ribbon streams out straight behind its
            die however the die got there, and one that has dropped
            straight down is laid out behind it, not heaped beside it.
          */
          p[at] += (p[at - 3] - headX * link - p[at]) * stream;
          p[at + 2] += (p[at - 1] - headZ * link - p[at + 2]) * stream;
          p[at + 1] = Math.max(floor, p[at + 1] + ((low ? floor : p[at - 2] - T.ribbonSag * link) - p[at + 1]) * stream);
        } else {
          // Let go, it falls as far as the floor.
          p[at + 1] = Math.max(floor, p[at + 1] - T.settleFall * dt);
        }
        // Towed like a rope: each point is pulled after the one before, and no further.
        if (k > 0) {
          const dx = p[at] - p[at - 3];
          const dy = p[at + 1] - p[at - 2];
          const dz = p[at + 2] - p[at - 1];
          const len = Math.hypot(dx, dy, dz);
          if (len > link) {
            const s = link / len;
            p[at] = p[at - 3] + dx * s;
            p[at + 1] = Math.max(FLOOR_Y + k * 0.0015, p[at - 2] + dy * s);
            p[at + 2] = p[at - 1] + dz * s;
          }
        }
        /*
          KEPT OFF EVERY DIE THAT IS DOWN. Whatever of the cloth is
          between the camera and the top of a die on the floor is not
          drawn (the camera stands over the +z end of the board, so its
          line of sight leans by up to LEAN_FORE for each unit of
          height). And once it is let go it slides off: a point that
          would lie over a die is moved out to its side.
        */
        let clear = 1;
        for (let j = 0; j < dice.length; j++) {
          const d = dice[j];
          if (d.y - HALF > DOWN) continue;
          const ox = p[at] - d.x;
          const oz = p[at + 2] - d.z;
          const off = Math.hypot(ox, oz);
          // Let go, it slides off; while it is towed it is only hidden, or it would heap up against the die.
          if (off < BERTH && r.mode === RIBBON_SETTLING) {
            if (off > 1e-4) {
              p[at] = d.x + (ox / off) * BERTH;
              p[at + 2] = d.z + (oz / off) * BERTH;
            } else {
              p[at] = d.x - f.headX * BERTH;
              p[at + 2] = d.z - f.headZ * BERTH;
            }
          }
          // The strip is drawn round this point: as far to either side as it flutters and is wide, and as far above.
          const above = p[at + 1] + SWING - (d.y + HALF);
          if (above > 0) {
            const dz = p[at + 2] - d.z;
            const across = Math.max(0, Math.abs(p[at] - d.x) - above * LEAN_SIDE);
            const along = dz > 0 ? Math.max(0, dz - above * LEAN_FORE) : -dz;
            clear = Math.min(clear, smoothstep(0, 0.15, Math.hypot(across, along) - HALF - SWING));
          }
        }
        // Hidden at once, shown again gently.
        r.clear[k] = clear < r.clear[k] ? clear : Math.min(clear, r.clear[k] + dt / 0.12);
      }
    }
    this.draw(r, time, flick);
  }

  /**
   * The strip along a ribbon's points. Each point is given its flutter,
   * a wave that runs down the ribbon and grows toward its free end, and
   * the band is laid across it, twisting a little as it goes: the camera
   * is overhead, so the band lies mostly flat and shows its whole width.
   */
  private draw(r: Ribbon, time: number, flick: number): void {
    const p = r.points;
    const pos = r.position;
    const col = r.color;
    const streaming = r.mode === RIBBON_STREAMING;
    const wave = streaming ? T.flutter : r.mode === RIBBON_SETTLING ? T.flutter * 0.35 * (1 - r.age / T.settleSeconds) : T.flutter * 0.25;
    // The first point lies square across the way its die is heading.
    let sideX = -this.flyers[r.die].headZ;
    let sideZ = this.flyers[r.die].headX;
    let drawn = 0;
    for (let k = 0; k < JOINTS; k++) {
      const at = k * 3;
      const a = Math.max(0, k - 1) * 3;
      const b = Math.min(JOINTS - 1, k + 1) * 3;
      let tx = p[b] - p[a];
      let tz = p[b + 2] - p[a + 2];
      const run = Math.hypot(tx, tz);
      /*
        Across the ribbon, on the flat. It turns no faster than the
        cloth runs: a stretch that hangs straight down, or is heaped,
        has no direction of its own and keeps the last one, and a
        stretch that doubles back keeps the same edge on the same side,
        so the band is never pinched into a bow.
      */
      if (run > 1e-4) {
        tx /= run;
        tz /= run;
        const flip = -tz * sideX + tx * sideZ < 0 ? -1 : 1;
        const sure = k === 0 ? 1 : Math.min(1, run / (LINK * 1.2));
        const nx = sideX + (-tz * flip - sideX) * sure;
        const nz = sideZ + (tx * flip - sideZ) * sure;
        const len = Math.hypot(nx, nz);
        if (len > 1e-4) {
          sideX = nx / len;
          sideZ = nz / len;
        }
      }
      const along = k / (JOINTS - 1);
      const phase = time * T.flutterRate * (0.9 + 0.08 * r.index) - k * 0.95 + r.beat;
      let swing = Math.sin(phase) * wave * along;
      let lift = Math.cos(phase * 1.3) * wave * 0.45 * along;
      if (flick > 0) {
        // One hump travelling outward: where it is on the ribbon, and how tall.
        const where = (r.age / T.flickSeconds) * 1.3 - 0.15;
        const hump = Math.exp(-(((along - where) / 0.22) ** 2));
        swing += hump * T.flick * (r.index === 1 ? -1 : 1);
        lift += hump * T.flick * 0.6;
      }
      const x = p[at] + sideX * swing;
      const y = Math.max(FLOOR_Y, p[at + 1] + lift);
      const z = p[at + 2] + sideZ * swing;
      // The band turns over a little as the wave passes, never as far as edge on.
      const twist = Math.sin(phase * 0.6 + 1.1) * 0.75 * (streaming ? 1 : 0.3);
      const half = (T.ribbonWidth / 2) * (1 - 0.2 * along);
      const wx = sideX * Math.cos(twist) * half;
      const wy = Math.sin(twist) * half;
      const wz = sideZ * Math.cos(twist) * half;
      pos.setXYZ(k * 2, x - wx, Math.max(FLOOR_Y, y - wy), z - wz);
      pos.setXYZ(k * 2 + 1, x + wx, Math.max(FLOOR_Y, y + wy), z + wz);
      const shows = r.show * r.clear[k];
      col.setW(k * 2, shows);
      col.setW(k * 2 + 1, shows);
      drawn = Math.max(drawn, shows);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    r.mesh.visible = drawn > 0.01;
  }

  /** Where a die lands: the gust. Two rings of curling wind lines on the floor, turning opposite ways, and blown dust. */
  private gust(i: number, d: DieSample): void {
    if (overMoat(this.moat, d.x, d.z)) return;
    const way = Math.random() < 0.5 ? -1 : 1;
    for (let layer = 0; layer < 2; layer++) {
      const g = this.gusts[i * 2 + layer];
      g.on = true;
      g.wait = layer * T.gustBeat;
      g.age = 0;
      g.x = d.x;
      g.z = d.z;
      g.reach = T.gustReach * (layer === 0 ? 1 : 0.72);
      g.spin = way * (layer === 0 ? 1 : -1) * T.gustSpin;
      g.turn = Math.random() * Math.PI * 2;
      this.gustMeshes[i * 2 + layer].visible = false;
    }
    // Dust blown out along the floor, curling the way the wind turns. Low: never as high as a die.
    const first = Math.random() * Math.PI * 2;
    for (let n = 0; n < T.gustDust; n++) {
      const a = first + (n / T.gustDust) * Math.PI * 2 + rand(-0.2, 0.2);
      const out = HALF * rand(1.25, 1.5);
      const speed = rand(1.6, 2.6);
      const size = rand(0.09, 0.14);
      this.pool.spawn(
        Kind.Gust,
        d.x + Math.cos(a) * out, rand(0.05, 0.12), d.z + Math.sin(a) * out,
        Math.cos(a) * speed - Math.sin(a) * way * 0.8, rand(0, 0.25), Math.sin(a) * speed + Math.cos(a) * way * 0.8,
        rand(0.35, 0.55), size, size * 2, 0, 3.2,
      );
    }
  }

  /** The gusts: wait, then leap outward and slow, turning, fading as they go. */
  private blow(dt: number): void {
    for (let i = 0; i < this.gusts.length; i++) {
      const g = this.gusts[i];
      if (!g.on) continue;
      const mesh = this.gustMeshes[i];
      if (g.wait > 0) {
        g.wait -= dt;
        if (g.wait > 0) continue;
        g.age = Math.max(0, -g.wait);
      } else {
        g.age += dt;
      }
      const e = g.age / T.gustSeconds;
      if (e >= 1) {
        g.on = false;
        mesh.visible = false;
        continue;
      }
      const ease = 1 - (1 - e) * (1 - e);
      // The strokes are painted at about 0.7 of the square's half width: they start just outside the die.
      const radius = HALF * 1.9 + (g.reach - HALF * 1.9) * ease;
      const side = (radius / 0.7) * 2;
      mesh.position.set(g.x, GUST_Y, g.z);
      mesh.scale.set(side, side, 1);
      mesh.rotation.z = g.turn + g.spin * ease;
      mesh.visible = true;
      this.gustMaterials[i].opacity = Math.min(1, g.age / 0.04) * Math.pow(1 - e, 1.2);
    }
  }

  dispose(): void {
    this.pool.dispose();
    this.ribbonGeometries.forEach((g) => g.dispose());
    this.ribbonTexture.dispose();
    this.ribbonMaterials.forEach((m) => m.dispose());
    this.gustGeometry.dispose();
    this.gustTexture.dispose();
    this.gustMaterials.forEach((m) => m.dispose());
  }
}
