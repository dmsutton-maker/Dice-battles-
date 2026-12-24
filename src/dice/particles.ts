import * as THREE from 'three';

/**
 * The particle pool the Fire and Ice dice draw with.
 *
 * Moved out of diceFire.ts on 30 Sep 2026 when the Ice dice arrived:
 * one pool, one shader, one set of rules about how each kind of particle
 * moves and fades, so the two skins cannot drift apart in how they cost
 * a phone. See diceFire.ts for why the blending is what it is.
 */

/** The moat's surface, where DiceScene draws it. */
export const WATER_Y = 0.03;

// A plain object rather than a `const enum`: Metro compiles TypeScript
// file by file, and a const enum only works when the compiler can see
// every file at once.
export const Kind = {
  Flame: 0,
  Spark: 1,
  Smoke: 2,
  Steam: 3,
  Drop: 4,
  // The Ice dice's three, 30 Sep 2026.
  Mist: 5,
  Glint: 6,
  Shard: 7,
  // The Neon die's two lights, 20 Oct 2026.
  NeonPink: 8,
  NeonCyan: 9,
  // Season 2 (21 Oct 2026): the Sun dice's motes of light and the flash
  // of a sunburst; the Moon dice's halo and the stardust they trail.
  Mote: 10,
  Flash: 11,
  Halo: 12,
  Stardust: 13,
  // Seasons 2 to 7 (26 Oct 2026) each own a range of numbers, so six
  // seasons built side by side cannot hand two kinds the same number:
  // Season 2 uses 20-29, Season 3 30-39, 4 40-49, 5 50-59, 6 60-69, 7 70-79.
  // Season 1, Sugar & Snow (8 Nov 2026): the Gingerbread dice's crumbs
  // and puff of icing sugar; the Snow Globe dice's flakes (9 Nov 2026;
  // 22 was the Bauble dice's glitter, deleted 8 Nov).
  Crumb: 20,
  Sugar: 21,
  Flake: 22,
  // Rumble & Rain (11 Dec 2026): the Thunder dice's puff of storm cloud,
  // the top of the cloud where the lightning caught it, and the sparks
  // a strike throws off a rolling die.
  Storm: 30,
  StormLit: 31,
  Crackle: 32,
  // Wind & Wings (11 Dec 2026): the Butterfly dice's wing dust.
  WingDust: 55,
  // Rumble & Rain (11 Dec 2026): the Raindrop dice's drop of rain water,
  // and the glint that sits on it.
  Rain: 35,
  RainGlint: 36,
  // Shield & Scale (13 Dec 2026): the Knight dice's fleck of gold, struck
  // off the floor where one lands.
  GoldFleck: 40,
  // Shield & Scale (13 Dec 2026): the Dragon dice's smoke, its charcoal
  // underside and the pale crown that rides on it.
  DragonSmoke: 45,
  DragonPuff: 46,
  // Wind & Wings (13 Dec 2026): the Kite dice's puff of blown dust, where a gust ruffles the floor.
  Gust: 50,
  // Big Top & Boardwalk (13 Dec 2026): the Big Top dice's confetti, three papers: rose, aqua and sky.
  ConfettiRose: 70,
  ConfettiAqua: 71,
  ConfettiSky: 72,
  // Big Top & Boardwalk (13 Dec 2026): the Carousel dice's light bulb in the air, a disc of gold and the
  // warm white heart that sits on it.
  BulbGlow: 75,
  BulbHeart: 76,
  // Reef & Deep (Aug 2027): the Coral dice's rising bubble and the sand
  // they kick up; the Jellyfish dice's drifting glow and the pulse of
  // light a landing sends out.
  Bubble: 80,
  Sand: 81,
  Plankton: 82,
  JellyPulse: 83,
  // Tick & Doodle (Sep 2027): the Clockwork dice's brass spark and the ring a landing ticks out;
  // the Chalk dice's drifting dust and the ring of it a landing throws.
  CogSpark: 84,
  TickRing: 85,
  // (the Chalk dice, continued)
  ChalkDust: 86,
  ChalkRing: 87,
  // Harvest & Haunt (Oct 2027): the Scarecrow dice's loose straw and the ring of it a landing throws;
  // the Ghost dice's drifting wisp and the glow a landing gives off.
  Straw: 88,
  StrawRing: 89,
  // (the Ghost dice, continued)
  Wisp: 90,
  GhostGlow: 91,
  // Frontier & Fortune (Nov 2027): the Nugget dice's gold glint and the ring of mine dust a landing throws;
  // the Sheriff dice's trail dust and the ring of it a landing makes.
  GoldGlint: 92,
  MineDust: 93,
  // (the Sheriff dice, continued)
  TrailDust: 94,
  DustPuff: 95,
  // Fireside & Flurry (Dec 2027): the Knit dice's drifting fluff and the ring of it a landing puffs out;
  // the Snowman dice's falling snow and the ring of frost a landing makes.
  Fluff: 96,
  WoolRing: 97,
  // (the Snowman dice, continued)
  SnowPuff: 98,
  FrostRing: 99,
  // Add each season's kinds ABOVE this comment.
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

/*
  One soft round sprite per particle. The blending is premultiplied, so
  `aGlow` slides a particle between ordinary (smoke, steam: it covers
  what is behind it) and additive (the hot middle of a flame: it lights
  what is behind it). All-additive fire washes out to white over a pale
  floor, and all-ordinary fire looks like orange paper.
*/
const VERTEX = `
  attribute float aSize;
  attribute vec4 aColor;
  attribute float aGlow;
  uniform float uScale;
  varying vec4 vColor;
  varying float vGlow;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(-mv.z, 0.1);
    vColor = aColor;
    vGlow = aGlow;
  }
`;
const FRAGMENT = `
  varying vec4 vColor;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = 1.0 - d * d;
    a *= a;
    float alpha = vColor.a * a;
    gl_FragColor = vec4(vColor.rgb * alpha, alpha * (1.0 - vGlow));
  }
`;
/*
  A pool of PAPER (the Big Top dice's confetti, 13 Dec 2026). As soft
  round dots the confetti read as soap bubbles, so a pool built with
  `'paper'` draws each particle as a small flat strip with a clean edge,
  turned its own way and tipping over as it falls. Nothing in such a
  pool glows, so `aGlow` carries the strip instead: its whole part is
  the turn, in 64ths of a half turn, and its fraction is how much of
  the strip's width faces the camera.
*/
const FRAGMENT_PAPER = `
  varying vec4 vColor;
  varying float vGlow;
  void main() {
    float turn = floor(vGlow) * 0.0490874;
    float tip = fract(vGlow);
    vec2 q = gl_PointCoord - 0.5;
    float c = cos(turn);
    float s = sin(turn);
    vec2 e = abs(vec2(c * q.x + s * q.y, c * q.y - s * q.x)) - vec2(0.33, 0.04 + 0.18 * tip);
    float a = 1.0 - smoothstep(-0.03, 0.03, max(e.x, e.y));
    if (a <= 0.0) discard;
    float alpha = vColor.a * a;
    gl_FragColor = vec4(vColor.rgb * alpha, alpha);
  }
`;
/*
  A pool of LIGHT BULBS (the Carousel dice, 13 Dec 2026). As soft round
  dots the bulbs hung in the air were blurred orbs; a pool built with
  `'bulb'` draws each particle as a round disc that is solid nearly to
  its rim, so a gold disc with a white heart reads as a bulb. `aGlow`
  means what it does for a dot.
*/
const FRAGMENT_BULB = `
  varying vec4 vColor;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float alpha = vColor.a * (1.0 - smoothstep(0.72, 1.0, d));
    gl_FragColor = vec4(vColor.rgb * alpha, alpha * (1.0 - vGlow));
  }
`;
/** Where paper comes to lie: just clear of the floor. */
const PAPER_FLOOR = 0.03;
/** The drag that marks a piece of paper as lying on the floor: it goes nowhere. */
const PAPER_LYING = 1000;

/** Flame colour over its life: white-hot, yellow, orange, red, soot. */
const FLAME_RAMP: readonly (readonly [number, number, number, number])[] = [
  [0, 1, 0.97, 0.8],
  [0.18, 1, 0.8, 0.28],
  [0.45, 1, 0.44, 0.07],
  [0.75, 0.82, 0.17, 0.04],
  [1, 0.3, 0.07, 0.03],
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function rand(lo: number, hi: number): number {
  return lo + Math.random() * (hi - lo);
}

/**
 * A fixed pool of particles, recycled oldest-first.
 *
 * Fixed because it runs every frame on a phone: nothing is allocated
 * after construction, and a burst that asks for more than the pool holds
 * simply reuses the oldest slots rather than growing.
 */
export class ParticlePool {
  readonly points: THREE.Points;
  readonly material: THREE.ShaderMaterial;
  private next = 0;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly age: Float32Array;
  /** Seconds to live; negative means the slot is free. */
  readonly life: Float32Array;
  private readonly s0: Float32Array;
  private readonly s1: Float32Array;
  private readonly lift: Float32Array;
  private readonly drag: Float32Array;
  private readonly kind: Uint8Array;
  private readonly strength: Float32Array;
  private readonly seed: Float32Array;
  private readonly color: Float32Array;
  private readonly size: Float32Array;
  private readonly glow: Float32Array;
  private readonly attrs: THREE.BufferAttribute[];

  /** `sprite` is `'paper'` for a pool of confetti (FRAGMENT_PAPER) and `'bulb'` for one of light bulbs (FRAGMENT_BULB); every other pool is soft round dots. */
  constructor(readonly capacity: number, readonly sprite: 'dot' | 'paper' | 'bulb' = 'dot') {
    const n = capacity;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n).fill(-1);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.lift = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.kind = new Uint8Array(n);
    this.strength = new Float32Array(n);
    this.seed = new Float32Array(n);
    this.color = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.glow = new Float32Array(n);

    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    const color = new THREE.BufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage);
    const size = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    const glow = new THREE.BufferAttribute(this.glow, 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setAttribute('aColor', color);
    geometry.setAttribute('aSize', size);
    geometry.setAttribute('aGlow', glow);
    this.attrs = [position, color, size, glow];

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: sprite === 'paper' ? FRAGMENT_PAPER : sprite === 'bulb' ? FRAGMENT_BULB : FRAGMENT,
      uniforms: { uScale: { value: 400 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.points = new THREE.Points(geometry, this.material);
    // Particles wander far from where the geometry was built; culling
    // them by its bounding sphere would blink the fire out at random.
    this.points.frustumCulled = false;
  }

  spawn(
    kind: Kind,
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number,
    sizeFrom: number, sizeTo: number,
    lift: number, drag: number,
    strength = 1,
  ): void {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    const p = i * 3;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z;
    this.vel[p] = vx; this.vel[p + 1] = vy; this.vel[p + 2] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.s0[i] = sizeFrom;
    this.s1[i] = sizeTo;
    this.lift[i] = lift;
    this.drag[i] = drag;
    this.kind[i] = kind;
    this.strength[i] = strength;
    this.seed[i] = Math.random() * 100;
  }

  /**
   * Hurry out whatever hangs between the camera and a disc lying flat
   * at (x, y, z): every live particle higher than `y` whose line of
   * sight comes down within `radius` of the disc's middle. The camera
   * stands on the +z side of the board, so that line leans away from
   * it by up to `fore` for each unit of height, and to either side by
   * up to `aside`; with both at 0 it is the column straight above.
   * Each particle found is given `within` seconds more at most. For a
   * die at rest, whose top face is the roll (diceButterfly.ts).
   */
  clearOver(x: number, y: number, z: number, radius: number, fore = 0, aside = 0, within = 0.07): void {
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] < 0) continue;
      const p = i * 3;
      const above = this.pos[p + 1] - y;
      if (above <= 0) continue;
      const dz = this.pos[p + 2] - z;
      const across = Math.max(0, Math.abs(this.pos[p] - x) - above * aside);
      const along = dz > 0 ? Math.max(0, dz - above * fore) : -dz;
      if (across * across + along * along < radius * radius) {
        this.life[i] = Math.min(this.life[i], this.age[i] + within);
      }
    }
  }

  /** How many slots are in use — for the tests. */
  alive(): number {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) if (this.life[i] >= 0) n++;
    return n;
  }

  /** Count live particles of one kind — for the tests. */
  aliveOf(kind: Kind): number {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) if (this.life[i] >= 0 && this.kind[i] === kind) n++;
    return n;
  }

  update(dt: number, time: number): void {
    for (let i = 0; i < this.capacity; i++) {
      const c = i * 4;
      if (this.life[i] < 0) {
        this.size[i] = 0;
        this.color[c + 3] = 0;
        continue;
      }
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1) {
        this.life[i] = -1;
        this.size[i] = 0;
        this.color[c + 3] = 0;
        continue;
      }
      const k = this.kind[i];
      const p = i * 3;
      const damp = Math.exp(-this.drag[i] * dt);
      // A little sideways wander, so flames lick rather than rise in a
      // column and smoke curls rather than climbing a pole.
      const wanders =
        k === Kind.Flame || k === Kind.Smoke || k === Kind.Steam || k === Kind.Mist || k === Kind.Mote || k === Kind.Stardust ||
        k === Kind.Sugar || k === Kind.Flake || k === Kind.Bubble || k === Kind.Plankton || k === Kind.SnowPuff || k === Kind.Fluff || k === Kind.TrailDust || k === Kind.Wisp || k === Kind.Straw || k === Kind.ChalkDust ||
        k === Kind.ConfettiRose || k === Kind.ConfettiAqua || k === Kind.ConfettiSky;
      const wx = wanders ? Math.sin(time * 7 + this.seed[i]) * 0.9 * dt : 0;
      const wz = wanders ? Math.cos(time * 5 + this.seed[i]) * 0.5 * dt : 0;
      this.vel[p] = this.vel[p] * damp + wx;
      this.vel[p + 1] = this.vel[p + 1] * damp + this.lift[i] * dt;
      this.vel[p + 2] = this.vel[p + 2] * damp + wz;
      this.pos[p] += this.vel[p] * dt;
      const wasAt = this.pos[p + 1];
      this.pos[p + 1] += this.vel[p + 1] * dt;
      this.pos[p + 2] += this.vel[p + 2] * dt;
      if (this.sprite === 'paper' && wasAt >= PAPER_FLOOR && this.pos[p + 1] < PAPER_FLOOR) {
        // Paper that comes down on the floor lies there, rather than falling through it out of sight.
        this.pos[p + 1] = PAPER_FLOOR;
        this.vel[p] = 0; this.vel[p + 1] = 0; this.vel[p + 2] = 0;
        this.lift[i] = 0;
        this.drag[i] = PAPER_LYING;
      }
      if (
        (k === Kind.Drop && this.pos[p + 1] < WATER_Y) ||
        ((k === Kind.Shard || k === Kind.Crumb) && this.pos[p + 1] < 0.02)
      ) {
        // Back into the pool it came out of, or melted on the stone.
        this.life[i] = -1;
        this.size[i] = 0;
        this.color[c + 3] = 0;
        continue;
      }

      let r: number, g: number, b: number, a: number, glow: number;
      if (k === Kind.Flame) {
        let s = 1;
        while (s < FLAME_RAMP.length - 1 && t > FLAME_RAMP[s][0]) s++;
        const lo = FLAME_RAMP[s - 1];
        const hi = FLAME_RAMP[s];
        const u = Math.min(1, Math.max(0, (t - lo[0]) / (hi[0] - lo[0])));
        r = lerp(lo[1], hi[1], u); g = lerp(lo[2], hi[2], u); b = lerp(lo[3], hi[3], u);
        a = Math.min(1, t / 0.08) * Math.pow(1 - t, 1.1);
        /*
          Mostly COVERING, only a little additive, and only while young.
          The first version was two-thirds additive, as the preview page
          was — and the preview page had dark stone. On the castle's pale
          flagstones orange added to cream is white, and the fire all but
          vanished in the first render of the real arena.
        */
        glow = lerp(0.3, 0, t);
      } else if (k === Kind.Spark) {
        r = 1; g = lerp(0.85, 0.4, t); b = lerp(0.45, 0.1, t);
        a = 1 - t;
        glow = 0.9;
      } else if (k === Kind.Smoke) {
        const v = lerp(0.42, 0.62, t);
        r = v; g = v * 0.97; b = v * 0.95;
        a = Math.min(1, t / 0.15) * (1 - t) * 0.55;
        glow = 0;
      } else if (k === Kind.Steam) {
        const v = lerp(0.98, 0.86, t);
        r = v; g = v; b = Math.min(1, v * 1.02);
        a = Math.min(1, t / 0.1) * Math.pow(1 - t, 1.4) * 0.62;
        glow = 0;
      } else if (k === Kind.Mist) {
        // Cold air: pale blue-white, thin, and it sinks and spreads.
        r = 0.86; g = 0.94; b = 1;
        a = Math.min(1, t / 0.2) * (1 - t) * 0.5;
        glow = 0;
      } else if (k === Kind.Glint) {
        // A sparkle catching the light: in and out, never a smear.
        r = 0.92; g = 0.98; b = 1;
        a = Math.sin(Math.PI * t);
        glow = 0.85;
      } else if (k === Kind.NeonPink || k === Kind.NeonCyan) {
        // Light, not stuff: all additive, bright at once and fading out,
        // so it glows on the dark boards and still shows on pale ones.
        if (k === Kind.NeonPink) {
          r = 1; g = lerp(0.35, 0.2, t); b = lerp(0.8, 0.7, t);
        } else {
          r = lerp(0.3, 0.15, t); g = 0.92; b = 1;
        }
        a = Math.pow(1 - t, 1.3);
        glow = 0.75;
      } else if (k === Kind.Mote) {
        // A mote of sunlight: warm gold, in and out, mostly additive so
        // it glows on a dark board and still shows on a pale one.
        r = 1; g = lerp(0.92, 0.72, t); b = lerp(0.6, 0.25, t);
        a = Math.pow(Math.sin(Math.PI * t), 0.7) * 0.9;
        glow = 0.85;
      } else if (k === Kind.Flash) {
        // The sunburst: white-gold light, brightest at once and gone fast.
        r = 1; g = lerp(0.97, 0.8, t); b = lerp(0.82, 0.4, t);
        a = Math.pow(1 - t, 2);
        glow = 0.9;
      } else if (k === Kind.Halo) {
        // Moonlight round the die: pale silver-blue, faint, all light.
        r = 0.78; g = 0.85; b = 1;
        a = Math.sin(Math.PI * t) * 0.3;
        glow = 0.85;
      } else if (k === Kind.Stardust) {
        // A grain of stardust: silver-white, twinkling as it fades.
        r = 0.9; g = 0.95; b = 1;
        a = (1 - t) * (0.55 + 0.45 * Math.sin(time * 14 + this.seed[i] * 3));
        glow = 0.9;
      } else if (k === Kind.Crumb) {
        // A crumb of gingerbread: baked brown, solid, gone when it lands.
        r = lerp(0.62, 0.45, t); g = lerp(0.38, 0.25, t); b = lerp(0.17, 0.1, t);
        a = 1 - t * t * t;
        glow = 0;
      } else if (k === Kind.Sugar) {
        // Icing sugar: a soft white puff that covers, barely shining.
        r = 1; g = 0.98; b = 0.95;
        a = Math.min(1, t / 0.08) * Math.pow(1 - t, 1.4) * 0.8;
        glow = 0.15;
      } else if (k === Kind.Flake) {
        // A flake of snow-globe snow: white with a breath of blue, soft,
        // in quickly and gone slowly, a little shimmer as it turns.
        r = 0.96; g = 0.98; b = 1;
        a = Math.min(1, t / 0.1) * Math.pow(1 - t, 1.2) * (0.75 + 0.25 * Math.sin(time * 9 + this.seed[i] * 5));
        glow = 0.12;
      } else if (k === Kind.Storm) {
        // The underside of the storm cloud off the Thunder dice: dark
        // slate, covering and not glowing, which is what shows the cloud
        // on a pale floor; darkest when new, paling as it thins.
        r = lerp(0.19, 0.4, t); g = lerp(0.22, 0.44, t); b = lerp(0.31, 0.56, t);
        a = Math.min(1, t / 0.04) * (1 - Math.pow(t, 2.2)) * 0.82;
        glow = 0;
      } else if (k === Kind.StormLit) {
        // The crown of that cloud: a pale GREY with a breath of blue,
        // still covering, which is what shows the cloud on a dark
        // floor. Palest when new, greyer as it thins. (It was nearly
        // white at first, and the cloud was a ring of snowballs.)
        r = lerp(0.7, 0.56, t); g = lerp(0.74, 0.6, t); b = lerp(0.84, 0.7, t);
        a = Math.min(1, t / 0.05) * Math.pow(1 - t, 1.15) * 0.8;
        glow = 0.04;
      } else if (k === Kind.Crackle) {
        // A spark off the Thunder dice: white-hot for an instant, then
        // electric blue. It COVERS, with only a little light of its
        // own: a blue dot shows on a pale floor, where a white one is
        // lost. Never yellow, which is a face.
        const hot = Math.max(0, 1 - t / 0.25);
        r = lerp(0.3, 0.8, hot); g = lerp(0.52, 0.9, hot); b = 1;
        a = Math.pow(1 - t, 0.6);
        glow = 0.3;
      } else if (k === Kind.WingDust) {
        // Wing dust: a grain of rose or of aqua, one or the other by the
        // grain, twinkling as it turns. Mostly covering, so it shows on
        // a pale floor as well as a dark one.
        if (this.seed[i] % 2 < 1) {
          r = 1; g = 0.36; b = 0.66;
        } else {
          r = 0.15; g = 0.72; b = 0.82;
        }
        a = Math.min(1, t / 0.1) * Math.pow(1 - t, 0.8) * (0.7 + 0.3 * Math.sin(time * 15 + this.seed[i] * 7));
        glow = 0.3;
      } else if (k === Kind.Rain) {
        // A drop of rain water off the Raindrop dice: a clear blue, deeper
        // than the sky-blue floor it falls on and well off the Blue face,
        // COVERING and hardly shining, which is what shows it on a pale
        // floor; a little paler as it thins. The glint is its own kind.
        r = lerp(0.16, 0.34, t); g = lerp(0.54, 0.72, t); b = lerp(0.78, 0.92, t);
        a = Math.min(1, t / 0.05) * (1 - t * t * t) * 0.94;
        glow = 0.1;
      } else if (k === Kind.RainGlint) {
        // The shine on a drop: a white a little blue, mostly light, so it
        // glints on a dark floor and still shows against the drop's own
        // blue on a pale one.
        r = 0.94; g = 0.98; b = 1;
        a = Math.min(1, t / 0.06) * Math.pow(1 - t, 0.5);
        glow = 0.55;
      } else if (k === Kind.GoldFleck) {
        // A fleck of gold off the Knight dice: pale gold for an instant,
        // then the antique gold of the belt, darkening as it falls. It
        // COVERS, with only a little light of its own: a gold-brown
        // dot shows on a pale floor, where a bright one is lost. Never
        // the Yellow of a face.
        const hot = Math.max(0, 1 - t / 0.3);
        r = lerp(0.72, 0.98, hot); g = lerp(0.54, 0.9, hot); b = lerp(0.2, 0.66, hot);
        a = Math.pow(1 - t, 0.5);
        glow = 0.3;
      } else if (k === Kind.DragonSmoke) {
        // The underside of a puff of the Dragon dice's smoke: warm
        // charcoal, covering and not glowing, which is what shows the
        // smoke on a pale floor; darkest when new, paling as it thins.
        r = lerp(0.21, 0.45, t); g = lerp(0.2, 0.43, t); b = lerp(0.19, 0.42, t);
        a = Math.min(1, t / 0.05) * (1 - Math.pow(t, 2)) * 0.8;
        glow = 0;
      } else if (k === Kind.DragonPuff) {
        // The crown of that puff: a pale warm grey, still covering,
        // which is what shows the smoke on a dark floor. Smoke, not
        // steam: it is never white.
        r = lerp(0.83, 0.68, t); g = lerp(0.82, 0.67, t); b = lerp(0.8, 0.66, t);
        a = Math.min(1, t / 0.06) * Math.pow(1 - t, 1.2) * 0.78;
        glow = 0.03;
      } else if (k === Kind.Gust) {
        // Dust on a gust of air: a middle grey-blue that covers, so it shows on a pale floor and on a dark one.
        r = 0.6; g = 0.66; b = 0.74;
        a = Math.min(1, t / 0.1) * Math.pow(1 - t, 1.3) * 0.5;
        glow = 0;
      } else if (k === Kind.ConfettiRose || k === Kind.ConfettiAqua || k === Kind.ConfettiSky) {
        // A piece of confetti off the Big Top dice: rose, aqua or sky
        // paper, soft party colors each far from every face. It COVERS
        // and hardly shines, which is what shows it on a pale floor,
        // and it flashes its pale back as it turns over in the air.
        if (k === Kind.ConfettiRose) {
          r = 0.94; g = 0.47; b = 0.66;
        } else if (k === Kind.ConfettiAqua) {
          r = 0.24; g = 0.77; b = 0.75;
        } else {
          r = 0.38; g = 0.66; b = 0.94;
        }
        const turned = 0.5 + 0.5 * Math.sin(time * 13 + this.seed[i] * 7);
        r = lerp(r, 1, turned * 0.22); g = lerp(g, 1, turned * 0.22); b = lerp(b, 1, turned * 0.22);
        a = Math.min(1, t / 0.05) * (1 - t * t * t) * (0.8 + 0.2 * turned);
        glow = 0.06;
        if (this.sprite === 'paper') {
          // A strip of paper (FRAGMENT_PAPER): it spins as it falls and shows its face and its edge by turns; on the
          // floor it lies flat and still. Opaque, since a strip has no soft rim to carry it.
          const lying = this.drag[i] >= PAPER_LYING;
          const spin = this.seed[i] * 0.37 + (lying ? 0 : this.age[i] * (0.4 + (this.seed[i] % 1) * 0.9));
          glow = Math.floor((spin - Math.floor(spin)) * 64) + (lying ? 0.98 : 0.02 + 0.96 * turned);
          a = Math.min(1, t / 0.05) * (1 - t * t * t * t * t * t);
        }
      } else if (k === Kind.BulbGlow) {
        // The body of a light bulb off the Carousel dice: antique gold,
        // COVERING and hardly shining, which is what shows a light on a
        // pale floor, where a white one is lost. Never the Yellow of a
        // face. On at once, and out at the end.
        r = 0.74; g = 0.54; b = 0.17;
        a = Math.min(1, t / 0.04) * (1 - t * t * t) * 0.95;
        glow = 0.04;
      } else if (k === Kind.BulbHeart) {
        // The heart of that bulb: warm white, half light, twinkling to
        // its own time and never off, which is what shows it on a dark
        // floor.
        r = 1; g = 0.97; b = 0.88;
        a = Math.min(1, t / 0.04) * Math.pow(1 - t, 0.6) * (0.72 + 0.28 * Math.sin(time * 17 + this.seed[i] * 5));
        glow = 0.3;
      } else if (k === Kind.Bubble) {
        // A bubble off the coral: pale aqua, thin, in and out as it rises.
        r = 0.78; g = 0.96; b = 1;
        a = Math.sin(Math.PI * t) * 0.6;
        glow = 0.25;
      } else if (k === Kind.Sand) {
        // Sand kicked up from the sea floor: warm, covering, hardly shining.
        r = 0.93; g = 0.82; b = 0.66;
        a = Math.min(1, t / 0.08) * Math.pow(1 - t, 1.4) * 0.8;
        glow = 0;
      } else if (k === Kind.Plankton) {
        // A mote of living light: cool aqua turning to blue, pulsing, mostly light.
        r = lerp(0.5, 0.35, t); g = lerp(0.95, 0.8, t); b = 1;
        a = Math.pow(Math.sin(Math.PI * t), 0.7) * (0.7 + 0.3 * Math.sin(time * 9 + this.seed[i] * 4));
        glow = 0.9;
      } else if (k === Kind.JellyPulse) {
        // The ring of light a landing sends out: soft, wide, gone fast.
        r = 0.6; g = 0.92; b = 1;
        a = Math.pow(1 - t, 1.6) * 0.5;
        glow = 0.8;
      } else if (k === Kind.CogSpark) {
        // A tiny brass spark off a turning cog: gold, quick, fading as it falls.
        r = 1; g = lerp(0.82, 0.6, t); b = lerp(0.4, 0.2, t);
        a = Math.min(1, t / 0.05) * Math.pow(1 - t, 1.2) * 0.9;
        glow = 0.5;
      } else if (k === Kind.TickRing) {
        // The ring a landing ticks out: warm brass, thin, gone fast.
        r = 1; g = 0.8; b = 0.45;
        a = Math.pow(1 - t, 1.8) * 0.5;
        glow = 0.6;
      } else if (k === Kind.ChalkDust) {
        // A puff of chalk dust: white, soft, covering, drifting down.
        r = 0.95; g = 0.95; b = 0.9;
        a = Math.min(1, t / 0.08) * Math.pow(1 - t, 1.2) * 0.7;
        glow = 0;
      } else if (k === Kind.ChalkRing) {
        // A ring of chalk dust thrown out by a landing: pale, wide, gone fast.
        r = 0.95; g = 0.94; b = 0.88;
        a = Math.pow(1 - t, 1.6) * 0.45;
        glow = 0.1;
      } else if (k === Kind.Straw) {
        // A wisp of straw: gold, thin, turning as it drifts down.
        r = 0.93; g = lerp(0.8, 0.7, t); b = lerp(0.42, 0.3, t);
        a = Math.min(1, t / 0.06) * Math.pow(1 - t, 0.9) * 0.9;
        glow = 0;
      } else if (k === Kind.StrawRing) {
        // A ring of straw dust thrown out by a landing: warm, wide, gone fast.
        r = 0.95; g = 0.8; b = 0.45;
        a = Math.pow(1 - t, 1.6) * 0.45;
        glow = 0.1;
      } else if (k === Kind.Wisp) {
        // A friendly wisp: pale blue-white, glowing, rising slowly.
        r = lerp(0.85, 0.6, t); g = lerp(0.92, 0.72, t); b = 1;
        a = Math.pow(Math.sin(Math.PI * t), 0.8) * (0.75 + 0.25 * Math.sin(time * 8 + this.seed[i] * 3));
        glow = 0.85;
      } else if (k === Kind.GhostGlow) {
        // The soft glow a landing gives off: wide, pale, gone fast.
        r = 0.72; g = 0.8; b = 1;
        a = Math.pow(1 - t, 1.6) * 0.5;
        glow = 0.8;
      } else if (k === Kind.GoldGlint) {
        // A glint of gold: a bright spark, quick, twinkling as it falls.
        r = 1; g = lerp(0.9, 0.7, t); b = lerp(0.5, 0.2, t);
        a = Math.min(1, t / 0.05) * Math.pow(1 - t, 1.1) * (0.7 + 0.3 * Math.sin(time * 21 + this.seed[i] * 5));
        glow = 0.7;
      } else if (k === Kind.MineDust) {
        // A ring of mine dust thrown out by a landing: brown, wide, gone fast.
        r = 0.78; g = 0.62; b = 0.42;
        a = Math.pow(1 - t, 1.6) * 0.5;
        glow = 0;
      } else if (k === Kind.TrailDust) {
        // A puff of trail dust: tan, soft, covering, drifting down.
        r = 0.84; g = 0.7; b = 0.5;
        a = Math.min(1, t / 0.08) * Math.pow(1 - t, 1.2) * 0.75;
        glow = 0;
      } else if (k === Kind.DustPuff) {
        // A ring of dust kicked up by a landing: wide, warm, gone fast.
        r = 0.88; g = 0.74; b = 0.52;
        a = Math.pow(1 - t, 1.6) * 0.5;
        glow = 0.05;
      } else if (k === Kind.Fluff) {
        // A bit of wool fluff: soft, cream, floating down.
        r = 0.97; g = 0.93; b = 0.84;
        a = Math.min(1, t / 0.08) * Math.pow(1 - t, 1.1) * 0.8;
        glow = 0;
      } else if (k === Kind.WoolRing) {
        // A ring of fluff puffed out by a landing: wide, soft, gone fast.
        r = 0.97; g = 0.92; b = 0.82;
        a = Math.pow(1 - t, 1.6) * 0.5;
        glow = 0.05;
      } else if (k === Kind.SnowPuff) {
        // A flake of soft snow: white, light, drifting down.
        r = 0.96; g = 0.98; b = 1;
        a = Math.min(1, t / 0.06) * Math.pow(1 - t, 1.0) * 0.85;
        glow = 0.15;
      } else if (k === Kind.FrostRing) {
        // A ring of frost thrown out by a landing: pale blue-white, wide, gone fast.
        r = 0.82; g = 0.92; b = 1;
        a = Math.pow(1 - t, 1.6) * 0.5;
        glow = 0.3;
      } else if (k === Kind.Shard) {
        r = 0.8; g = 0.93; b = 1;
        a = 1 - t * t;
        glow = 0.2;
      } else {
        r = 0.78; g = 0.92; b = 1;
        a = (1 - t) * 0.9;
        glow = 0.1;
      }
      this.color[c] = r;
      this.color[c + 1] = g;
      this.color[c + 2] = b;
      this.color[c + 3] = a * this.strength[i];
      this.glow[i] = glow;
      this.size[i] = lerp(this.s0[i], this.s1[i], t);
    }
    for (const attr of this.attrs) attr.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * A soft round spot, bright in the middle and gone at the rim, for
 * firelight on the floor and the marks a die leaves on it. Built in code because React Native has no
 * canvas, the same way the dice patterns are.
 */
export function radialFalloff(): THREE.DataTexture {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
      const v = Math.round(255 * Math.pow(Math.max(0, 1 - d), 2));
      const i = (y * n + x) * 4;
      // An alphaMap is read from the green channel.
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Exposed for the tests, which check each kind separately. */
export const PARTICLE_KIND = {
  flame: Kind.Flame,
  spark: Kind.Spark,
  smoke: Kind.Smoke,
  steam: Kind.Steam,
  drop: Kind.Drop,
  mist: Kind.Mist,
  glint: Kind.Glint,
  shard: Kind.Shard,
  mote: Kind.Mote,
  flash: Kind.Flash,
  halo: Kind.Halo,
  stardust: Kind.Stardust,
  crumb: Kind.Crumb,
  sugar: Kind.Sugar,
  flake: Kind.Flake,
} as const;

